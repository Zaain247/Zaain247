// Real account creation. Uses Node's built-in crypto for both password
// hashing (scrypt) and signing tokens (HMAC) — no extra dependencies
// beyond @neondatabase/serverless, to keep deploy risk as low as possible.

import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

function hashPassword(password){
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return salt + ':' + hash;
}

function signToken(payload){
  const secret = process.env.JWT_SECRET;
  const header = Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');
  const body = Buffer.from(JSON.stringify({...payload, exp: Math.floor(Date.now()/1000) + 60*60*24*30})).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(header+'.'+body).digest('base64url');
  return header+'.'+body+'.'+sig;
}

export default async (req) => {
  if (req.method !== 'POST') return new Response(JSON.stringify({error:'POST only'}), {status:405});

  if (!process.env.DATABASE_URL) {
    return new Response(JSON.stringify({
      error: 'not_configured',
      message: 'No database connected yet. Provision Netlify Database, then redeploy.'
    }), {status:200, headers:{'Content-Type':'application/json'}});
  }
  if (!process.env.JWT_SECRET) {
    return new Response(JSON.stringify({
      error: 'not_configured',
      message: 'JWT_SECRET isn\u2019t set. Add it as an environment variable, then redeploy.'
    }), {status:200, headers:{'Content-Type':'application/json'}});
  }

  let body;
  try { body = await req.json(); } catch(err) { return new Response(JSON.stringify({error:'bad_request'}), {status:400}); }
  const email = (body.email||'').trim().toLowerCase();
  const password = body.password||'';
  if (!email.includes('@')) return new Response(JSON.stringify({error:'invalid_email'}), {status:200});
  if (password.length < 8) return new Response(JSON.stringify({error:'weak_password', message:'Password needs to be at least 8 characters'}), {status:200});

  const sql = neon(process.env.DATABASE_URL);
  try{
    const existing = await sql`SELECT id FROM users WHERE email = ${email}`;
    if (existing.length) return new Response(JSON.stringify({error:'exists', message:'An account with that email already exists'}), {status:200});

    const passwordHash = hashPassword(password);
    const [user] = await sql`INSERT INTO users (email, password_hash) VALUES (${email}, ${passwordHash}) RETURNING id`;
    const trialEnds = new Date(Date.now() + 7*24*60*60*1000).toISOString();
    await sql`INSERT INTO subscriptions (user_id, status, trial_ends_at) VALUES (${user.id}, 'trialing', ${trialEnds})`;

    const token = signToken({ sub: user.id, email });
    return new Response(JSON.stringify({ token, email }), {status:200, headers:{'Content-Type':'application/json'}});
  }catch(err){
    return new Response(JSON.stringify({error:'db_error', message:String(err)}), {status:200});
  }
};
