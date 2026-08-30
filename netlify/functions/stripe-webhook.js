// Stripe calls this when a subscription starts, changes, or ends — this is
// what turns a real payment into a real 'active' row in the database.
// Signature verification is done by hand (Stripe's documented v1 scheme)
// rather than importing the full stripe SDK, to keep this dependency-light.
//
// Setup: Stripe Dashboard -> Developers -> Webhooks -> Add endpoint
//   URL: https://<your-site>.netlify.app/.netlify/functions/stripe-webhook
//   Events: checkout.session.completed, customer.subscription.updated, customer.subscription.deleted
// Copy the signing secret into Netlify as STRIPE_WEBHOOK_SECRET.
//
// Important: the "Subscribe now" button must redirect to your Stripe link
// with ?client_reference_id=<userId> appended, so this webhook knows which
// account to update. That wiring happens on the frontend, not here.

import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

function verifyStripeSignature(payload, sigHeader, secret){
  const parts = Object.fromEntries(sigHeader.split(',').map(p => p.split('=')));
  const signedPayload = parts.t + '.' + payload;
  const expected = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(parts.v1 || '');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export default async (req) => {
  if (req.method !== 'POST') return new Response('POST only', {status:405});
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !process.env.DATABASE_URL) {
    return new Response(JSON.stringify({error:'not_configured'}), {status:200});
  }

  const rawBody = await req.text();
  const sigHeader = req.headers.get('stripe-signature') || '';
  let valid = false;
  try{ valid = verifyStripeSignature(rawBody, sigHeader, secret); }catch(err){ valid = false; }
  if (!valid) return new Response(JSON.stringify({error:'invalid_signature'}), {status:400});

  const event = JSON.parse(rawBody);
  const sql = neon(process.env.DATABASE_URL);

  try{
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      const userId = session.client_reference_id;
      if (userId) {
        await sql`UPDATE subscriptions SET status = 'active',
          stripe_subscription_id = ${session.subscription},
          updated_at = now() WHERE user_id = ${userId}`;
        await sql`UPDATE users SET stripe_customer_id = ${session.customer} WHERE id = ${userId}`;
      }
    }
    if (event.type === 'customer.subscription.updated') {
      const sub = event.data.object;
      const periodEnd = sub.current_period_end ? new Date(sub.current_period_end*1000).toISOString() : null;
      await sql`UPDATE subscriptions SET status = ${sub.status},
        current_period_end = ${periodEnd}, updated_at = now()
        WHERE stripe_subscription_id = ${sub.id}`;
    }
    if (event.type === 'customer.subscription.deleted') {
      const sub = event.data.object;
      await sql`UPDATE subscriptions SET status = 'canceled', updated_at = now()
        WHERE stripe_subscription_id = ${sub.id}`;
    }
  }catch(err){
    // Still return 200 so Stripe doesn't hammer retries while we investigate —
    // but log-worthy: this means a real payment event didn't get recorded.
    return new Response(JSON.stringify({received:true, warning:String(err)}), {status:200});
  }

  return new Response(JSON.stringify({received:true}), {status:200, headers:{'Content-Type':'application/json'}});
};
