// The whole point of Phase 1: trial and subscription status, checked here
// against the database — not trusted from whatever the browser claims.
// This closes the "clear your browser storage to reset the trial" gap.

import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

function verifyToken(token){
  const secret = process.env.JWT_SECRET;
  const [header, body, sig] = (token||'').split('.');
  if (!header || !body || !sig) return null;
  const expected = crypto.createHmac('sha256', secret).update(header+'.'+body).digest('base64url');
  if (expected !== sig) return null;
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
  if (payload.exp && payload.exp < Math.floor(Date.now()/1000)) return null;
  return payload;
}

export default async (req) => {
  if (!process.env.DATABASE_URL || !process.env.JWT_SECRET) {
    return new Response(JSON.stringify({error:'not_configured'}), {status:200});
  }
  const auth = req.headers.get('authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '');
  const payload = verifyToken(token);
  if (!payload) return new Response(JSON.stringify({error:'invalid_token'}), {status:200});

  const sql = neon(process.env.DATABASE_URL);
  try{
    const rows = await sql`SELECT status, trial_ends_at, current_period_end FROM subscriptions WHERE user_id = ${payload.sub}`;
    if (!rows.length) return new Response(JSON.stringify({error:'no_subscription'}), {status:200});
    const s = rows[0];
    let trialDaysLeft = 0;
    if (s.status === 'trialing' && s.trial_ends_at) {
      trialDaysLeft = Math.max(0, Math.ceil((new Date(s.trial_ends_at) - new Date()) / 86400000));
    }
    return new Response(JSON.stringify({
      email: payload.email,
      status: s.status,
      trialDaysLeft,
      subscribed: s.status === 'active',
      expired: s.status === 'trialing' && trialDaysLeft <= 0
    }), {status:200, headers:{'Content-Type':'application/json'}});
  }catch(err){
    return new Response(JSON.stringify({error:'db_error', message:String(err)}), {status:200});
  }
};
