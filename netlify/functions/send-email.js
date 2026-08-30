// Real bulk email sending, via Resend (https://resend.com).
// The API key lives only here, server-side, as a Netlify environment
// variable — it is never sent to the browser, so it's safe to use for
// real customers, not just testing.
//
// Setup (see README.md for the full walkthrough):
//   1. Create a free Resend account and get an API key
//   2. In Netlify: Site configuration -> Environment variables, add:
//        RESEND_API_KEY = re_xxxxxxxx
//        FROM_EMAIL     = onboarding@resend.dev   (or your verified domain)
//   3. Redeploy — this function then sends for real.
//
// Each guest can carry a personal rsvp_link — the message template can
// use {{name}} and {{rsvp_link}} and both are filled in per recipient.

function renderHtml(message, guest) {
  const firstName = (guest.name || '').split(' ')[0];
  const filled = message
    .replace(/\{\{name\}\}/g, firstName)
    .replace(/\{\{rsvp_link\}\}/g, guest.rsvp_link || '');
  return `<div style="font-family:Georgia,serif;font-size:16px;line-height:1.6;color:#221C2E;max-width:520px">
    ${filled.replace(/\n/g, '<br>')}
  </div>`;
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export default async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'POST only' }), { status: 405 });
  }

  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.FROM_EMAIL || 'onboarding@resend.dev';

  if (!apiKey) {
    return new Response(JSON.stringify({
      error: 'not_configured',
      message: 'Email isn\u2019t connected yet. Add RESEND_API_KEY in Netlify\u2019s environment variables, then redeploy.'
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  let body;
  try { body = await req.json(); } catch (err) {
    return new Response(JSON.stringify({ error: 'bad_request' }), { status: 400 });
  }

  const { guests, subject, message, eventName } = body;
  if (!Array.isArray(guests) || !guests.length || !subject || !message) {
    return new Response(JSON.stringify({ error: 'missing_fields' }), { status: 400 });
  }

  const withEmail = guests.filter(g => g && g.email);
  let sent = 0;
  const failed = [];

  // Resend's batch endpoint allows up to 100 emails per call — chunk larger guest lists.
  const batches = chunk(withEmail, 100).map(group =>
    group.map(g => ({
      from: `${eventName || 'ZAAIN247'} <${fromEmail}>`,
      to: [g.email],
      subject,
      html: renderHtml(message, g)
    }))
  );

  for (const batch of batches) {
    try {
      const res = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(batch)
      });
      const data = await res.json();
      if (!res.ok) {
        failed.push(data.message || 'Resend rejected a batch');
      } else {
        sent += batch.length;
      }
    } catch (err) {
      failed.push(String(err));
    }
  }

  return new Response(JSON.stringify({
    sent,
    missingEmail: guests.length - withEmail.length,
    failed
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
