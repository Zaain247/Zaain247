// Shared event storage, via Netlify Blobs — bundled free with every
// Netlify site, no extra account or API key needed (unlike Resend/Stripe).
// This is what makes a guest's RSVP link work from their own phone:
// event data now lives here, not just in the planner's browser.
//
// GET  ?code=ABCDE          -> { found: true, data: "...json..." } or { found: false }
// POST { code, data }       -> writes the event JSON under that code

import { getStore } from '@netlify/blobs';

export default async (req) => {
  let store;
  try {
    store = getStore('zaain247-demos');
  } catch (err) {
    return new Response(JSON.stringify({
      error: 'store_unavailable',
      message: 'Could not reach shared storage: ' + String(err)
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  if (req.method === 'GET') {
    const url = new URL(req.url);
    const code = url.searchParams.get('code');
    if (!code) return new Response(JSON.stringify({ error: 'missing_code' }), { status: 400 });
    try {
      const data = await store.get(code);
      if (data === null) {
        return new Response(JSON.stringify({ found: false }), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
      }
      return new Response(JSON.stringify({ found: true, data }), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    } catch (err) {
      return new Response(JSON.stringify({ error: 'read_failed', message: String(err) }), { status: 200 });
    }
  }

  if (req.method === 'POST') {
    let body;
    try { body = await req.json(); } catch (err) {
      return new Response(JSON.stringify({ error: 'bad_request' }), { status: 400 });
    }
    const { code, data } = body;
    if (!code || !data) return new Response(JSON.stringify({ error: 'missing_fields' }), { status: 400 });
    try {
      await store.set(code, data);
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    } catch (err) {
      return new Response(JSON.stringify({ error: 'write_failed', message: String(err) }), { status: 200 });
    }
  }

  return new Response(JSON.stringify({ error: 'method_not_allowed' }), { status: 405 });
};
