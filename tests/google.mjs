// Google sign-in for the free AI readings (tests/run.mjs section 14b). A stand-in Google key list and a stand-in AI
// service. Checks: sign-in is required once switched on, forged / wrong-site / expired / unverified tokens are refused,
// a good one signs in, the 10 free readings follow the account (not the phone), each account has its own 10.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { generateKeyPairSync, createSign } from 'node:crypto';

export async function googleFlow(root, port) {
  const res = []; const ok = (c, m) => res.push((c ? 'ok   ' : 'FAIL ') + m);
  const CID = 'test-client.apps.googleusercontent.com';
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const token = (claims, key = privateKey, kid = 'k1') => {
    const h = b64({ alg: 'RS256', kid, typ: 'JWT' }), now = Math.floor(Date.now() / 1000);
    const body = b64({ iss: 'https://accounts.google.com', aud: CID, sub: '1001', email: 'faraz@example.com', email_verified: true, name: 'Faraz', iat: now, exp: now + 3600, ...claims });
    const sg = createSign('RSA-SHA256'); sg.update(h + '.' + body); return `${h}.${body}.${sg.sign(key).toString('base64url')}`;
  };
  const stand = createServer((req, rq) => {
    let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
      rq.writeHead(200, { 'content-type': 'application/json' });
      if (req.url.startsWith('/certs')) return rq.end(JSON.stringify({ keys: [jwk] }));
      rq.end(JSON.stringify({ content: [{ type: 'tool_use', name: 'save_card', input: { event: 'nikah', groom_name: 'Faraz', functions: [{ name: 'Nikah', date: '12 Feb 2027' }] } }] }));
    });
  });
  await new Promise((r) => stand.listen(port + 1, '127.0.0.1', r));
  const srv = spawn(process.execPath, [join(root, 'tools/dev-server.mjs'), String(port)], { env: { ...process.env, PGLITE_DIR: 'memory', SESSION_SECRET: 'session-secret-0123456789abcdef', ADMIN_PASSWORD: 'admin-pass-123456', DEV_TRUST_FORWARDED: '1', AI_BURST: '1000',
    ANTHROPIC_API_KEY: 'test-key', ANTHROPIC_API_BASE: `http://127.0.0.1:${port + 1}`, GOOGLE_CLIENT_ID: CID, GOOGLE_JWKS_URL: `http://127.0.0.1:${port + 1}/certs` }, stdio: process.env.DBG ? 'inherit' : 'ignore' });
  const B = `http://127.0.0.1:${port}`;
  const call = async (path, body, tok, ip = '10.5.5.5') => { const r = await fetch(B + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); return [r.status, await r.json().catch(() => ({}))]; };
  const img = 'data:image/jpeg;base64,' + Buffer.from('fake').toString('base64');
  try {
    for (let i = 0; i < 40; i++) { try { if ((await fetch(B + '/api/account')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    let [s, j] = await call('/api/account'); ok(j.google === CID, 'the page gets the Google sign-in key');
    [s, j] = await call('/api/read-card?device=' + 'a'.repeat(24)); ok(j.signin === true && j.free?.left === null, 'signed out: the reader asks to sign in');
    [s, j] = await call('/api/read-card', { images: [img], device: 'a'.repeat(24) }); ok(s === 401 && j.code === 'signin', 'reading without signing in is refused');
    [s, j] = await call('/api/read-card', { images: [img], code: 'NOPE' }); ok(s === 403, 'a wrong promo code is still refused');
    const bad = [['forged (another key)', token({}, other.privateKey)], ['for another site', token({ aud: 'someone-else' })], ['expired', token({ exp: Math.floor(Date.now() / 1000) - 10 })], ['unverified email', token({ email_verified: false })], ['wrong issuer', token({ iss: 'https://evil.example' })], ['unknown key id', token({}, privateKey, 'k9')], ['not a token', 'abc.def']];
    for (const [what, t] of bad) { [s] = await call('/api/account?op=google', { credential: t }); ok(s === 401, `a ${what} Google token is refused (${s})`); }
    [s, j] = await call('/api/account?op=google', { credential: token({}) }); const T = j.token; ok(s === 200 && T && j.email === 'faraz@example.com', 'a good Google token signs in');
    [s, j] = await call('/api/account?op=google', { credential: token({ name: 'Faraz Ali' }) }); ok(s === 200 && j.token, 'signing in again finds the same account');
    [s, j] = await call('/api/read-card?device=' + 'a'.repeat(24), null, T); ok(j.account?.email === 'faraz@example.com' && j.free.left === 10, 'signed in: 10 free readings');
    for (let i = 0; i < 10; i++) [s, j] = await call('/api/read-card', { images: [img], device: 'b'.repeat(24) }, T, `10.6.0.${i}`);
    ok(s === 200 && j.free?.left === 0, 'ten readings on the account');
    [s, j] = await call('/api/read-card', { images: [img], device: 'c'.repeat(24) }, T, '10.7.0.1'); ok(s === 403 && j.code === 'free_used', 'the 11th is refused, from any phone or connection');
    [s, j] = await call('/api/account?op=me', null, T); ok(j.email === 'faraz@example.com' && j.free.left === 0, 'the account shows what is left');
    [, j] = await call('/api/account?op=google', { credential: token({ sub: '2002', email: 'ayesha@example.com' }) }); const T2 = j.token;
    [s, j] = await call('/api/read-card', { images: [img], device: 'c'.repeat(24) }, T2, '10.8.0.1'); ok(s === 200 && j.free.left === 9, 'another account has its own 10');
    [s] = await call('/api/read-card', { images: [img], code: 'NOPE' }, T2); ok(s === 403, 'signed in, a wrong promo code is still refused');
  } catch (e) { ok(false, 'google flow: ' + e.message); }
  srv.kill(); stand.close();
  return res;
}
