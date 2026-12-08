// Customer accounts: Google sign-in, for the free AI card readings (10 a month per account).
// GET  /api/account                        → { google: clientId | null }   the Google sign-in key (public)
// POST /api/account?op=google { credential } → { token, email, name }     Google's ID token, checked here
// GET  /api/account?op=me (Bearer)          → { email, name, free: { left, limit } }
//
// Google Cloud project: quick-invite-517101 (published, email + name only). GOOGLE_CLIENT_ID is set in Vercel.
// The ID token is verified with Google's published keys (RS256), and its audience, issuer, expiry and verified
// email are checked. Only the email, name and Google account number are kept.

import { createPublicKey, createVerify } from 'node:crypto';
import { HttpError, fail, json, one, q, randomId, readJson, readToken, signToken } from './_lib/hd.js';

const clientId = () => (process.env.GOOGLE_CLIENT_ID || '').trim() || null;
const JWKS_URL = () => process.env.GOOGLE_JWKS_URL || 'https://www.googleapis.com/oauth2/v3/certs';
let keys = { at: 0, list: [] };

async function googleKeys(force = false) {
  if (!force && keys.list.length && Date.now() - keys.at < 3600_000) return keys.list;
  const r = await fetch(JWKS_URL()); if (!r.ok) throw new HttpError(502, "Couldn't reach Google. Please try again.");
  keys = { at: Date.now(), list: (await r.json()).keys || [] };
  return keys.list;
}

/** Checks a Google ID token; returns its claims. Throws a 401 HttpError when it isn't valid for this site. */
export async function verifyGoogle(credential) {
  const bad = () => new HttpError(401, 'Google sign-in could not be checked. Please try again.');
  const parts = String(credential || '').split('.'); if (parts.length !== 3) throw bad();
  let head, body; try { head = JSON.parse(Buffer.from(parts[0], 'base64url')); body = JSON.parse(Buffer.from(parts[1], 'base64url')); } catch { throw bad(); }
  if (head.alg !== 'RS256' || !head.kid) throw bad();
  let jwk = (await googleKeys()).find((k) => k.kid === head.kid);
  if (!jwk) jwk = (await googleKeys(true)).find((k) => k.kid === head.kid); // Google rotates its keys
  if (!jwk) throw bad();
  const v = createVerify('RSA-SHA256'); v.update(parts[0] + '.' + parts[1]);
  if (!v.verify(createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(parts[2], 'base64url'))) throw bad();
  const now = Date.now() / 1000;
  if (body.aud !== clientId() || !['accounts.google.com', 'https://accounts.google.com'].includes(body.iss) || !(body.exp > now) || (body.iat && body.iat > now + 300)) throw bad();
  if (!body.sub || !body.email || body.email_verified === false || body.email_verified === 'false') throw new HttpError(401, 'Your Google account email is not verified.');
  return body;
}

/** The signed-in customer for a request (role customer), or null. */
export async function currentCustomer(request) {
  const t = readToken(request); if (!t || t.role !== 'customer') return null;
  return one('SELECT id, email, name FROM studio_customers WHERE id = $1', [t.sub]);
}

export async function GET(request) {
  try {
    const op = new URL(request.url).searchParams.get('op');
    if (op === 'me') {
      const c = await currentCustomer(request); if (!c) throw new HttpError(401, 'Please sign in.');
      const { freeLeftFor } = await import('./read-card.js');
      return json({ email: c.email, name: c.name, free: await freeLeftFor(request, null, c) });
    }
    return json({ google: clientId() }, 200);
  } catch (e) { return fail(e); }
}

export async function POST(request) {
  try {
    const op = new URL(request.url).searchParams.get('op');
    if (op !== 'google') throw new HttpError(400, 'Unknown request.');
    if (!clientId()) throw new HttpError(503, 'Google sign-in is not switched on yet.');
    const x = await readJson(request, 6000);
    const g = await verifyGoogle(x.credential);
    const email = String(g.email).toLowerCase().slice(0, 200), name = String(g.name || g.given_name || '').slice(0, 100);
    let c = await one('SELECT id FROM studio_customers WHERE google_sub = $1', [String(g.sub)]);
    if (c) await q('UPDATE studio_customers SET email = $2, name = $3, seen_at = now() WHERE id = $1', [c.id, email, name]);
    else { c = { id: randomId('cu', 9) }; await q('INSERT INTO studio_customers (id, google_sub, email, name) VALUES ($1, $2, $3, $4)', [c.id, String(g.sub), email, name]); }
    return json({ token: signToken({ sub: c.id, role: 'customer' }, 60), email, name });
  } catch (e) { return fail(e); }
}
