// Real login — verifies against the scrypt hash created at signup.

import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

function verifyPassword(password, stored){
  const [salt, hash] = stored.split(':');
  const check = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(hash, 'hex'), b = Buffer.from(check, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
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
  if (!process.env.DATABASE_URL || !process.env.JWT_SECRET) {
    return new Response(JSON.stringify({error:'not_configured', message:'Database or JWT_SECRET not set up yet.'}), {status:200});
  }

  let body;
  try { body = await req.json(); } catch(err) { return new Response(JSON.stringify({error:'bad_request'}), {status:400}); }
  const email = (body.email||'').trim().toLowerCase();
  const password = body.password||'';

  const sql = neon(process.env.DATABASE_URL);
  try{
    const rows = await sql`SELECT id, password_hash FROM users WHERE email = ${email}`;
    if (!rows.length || !verifyPassword(password, rows[0].password_hash)) {
      return new Response(JSON.stringify({error:'invalid_credentials', message:'Email or password is incorrect'}), {status:200});
    }
    const token = signToken({ sub: rows[0].id, email });
    return new Response(JSON.stringify({ token, email }), {status:200, headers:{'Content-Type':'application/json'}});
  }catch(err){
    return new Response(JSON.stringify({error:'db_error', message:String(err)}), {status:200});
  }
};
