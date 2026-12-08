// Free AI card readings (tests/run.mjs section 14): a stand-in for the AI service answers like the real one.
// Checks: 10 free readings per phone per month, 30 per connection, failed readings given back, a promo code, a signed-in
// shop and the admin read without limit, and the count shown before reading.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { join } from 'node:path';

export async function aiReadsFlow(root, port) {
  const res = []; const ok = (c, m) => res.push((c ? 'ok   ' : 'FAIL ') + m);
  let failNext = 0, calls = 0;
  const ai = createServer((req, rq) => {
    let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
      calls++; rq.writeHead(failNext ? 500 : 200, { 'content-type': 'application/json' });
      if (failNext) { failNext--; return rq.end('{"error":{"message":"overloaded"}}'); }
      rq.end(JSON.stringify({ content: [{ type: 'tool_use', name: 'save_card', input: { event: 'nikah', groom_name: 'Faraz', functions: [{ name: 'Nikah', date: 'Friday, 12 February 2027', venue: 'Masjid-e-Noor' }] } }] }));
    });
  });
  await new Promise((r) => ai.listen(port + 1, '127.0.0.1', r));
  const srv = spawn(process.execPath, [join(root, 'tools/dev-server.mjs'), String(port)], { env: { ...process.env, PGLITE_DIR: 'memory', SESSION_SECRET: 'session-secret-0123456789abcdef', ADMIN_PASSWORD: 'admin-pass-123456',
    ANTHROPIC_API_KEY: 'test-key', ANTHROPIC_API_BASE: `http://127.0.0.1:${port + 1}`, AI_PROMO_CODES: 'FAMILY24', AI_FREE_PER_IP: '12', AI_BURST: '1000', DEV_TRUST_FORWARDED: '1' }, stdio: process.env.DBG ? 'inherit' : 'ignore' });
  const B = `http://127.0.0.1:${port}`;
  const img = 'data:image/jpeg;base64,' + Buffer.from('fake image bytes').toString('base64');
  const read = async (device, ip, extra = {}, token) => {
    const r = await fetch(B + '/api/read-card', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify({ images: [img], device, ...extra }) });
    return [r.status, await r.json().catch(() => ({}))];
  };
  const left = async (device, ip, token) => (await (await fetch(`${B}/api/read-card?device=${device}`, { headers: { 'x-forwarded-for': ip, ...(token ? { authorization: 'Bearer ' + token } : {}) } })).json());
  try {
    for (let i = 0; i < 40; i++) { try { if ((await fetch(B + '/api/read-card')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const A = 'a'.repeat(24), Bd = 'b'.repeat(24);
    let g = await left(A, '10.0.0.1'); ok(g.ai && g.free?.left === 10 && g.free.limit === 10, `a new phone has 10 free readings (${JSON.stringify(g.free)})`);
    let [s, j] = await read(A, '10.0.0.1'); ok(s === 200 && j.card?.groom_name === 'Faraz' && j.free?.left === 9, 'a free reading works without a code and counts one');
    failNext = 3; [s, j] = await read(A, '10.0.0.1'); g = await left(A, '10.0.0.1'); ok(s === 422 && g.free.left === 9, 'a failed reading is given back');
    g = await left(A, '10.0.0.1'); // the rest of this phone's readings, each from its own connection
    for (let i = g.free.left; i > 0; i--) await read(A, '10.0.1.1');
    [s, j] = await read(A, '10.0.2.1'); ok(s === 403 && j.code === 'free_used' && /10 free/.test(j.error), 'the 11th reading on that phone is refused, even from another connection');
    const c0 = calls; [s, j] = await read(A, '10.0.2.2', { code: 'family24' }); ok(s === 200 && calls > c0, 'a promo code still reads after the free ones are used');
    [s, j] = await read(A, '10.0.2.3', { code: 'WRONG' }); ok(s === 403 && j.code === 'bad_promo', 'a wrong promo code is refused');
    // one connection (12 here; 30 on the site): shared by every phone on it, 4 phones x 4 readings
    const st = []; for (let p = 1; p <= 4; p++) for (let i = 0; i < 4; i++) st.push((await read(String(p).repeat(24), '10.9.9.9'))[0]);
    ok(st.filter((x) => x === 200).length === 12 && st.slice(12).every((x) => x === 403), `one connection's monthly limit is shared by its phones (${st.join()})`);
    // signed in: no limit
    const [, adm] = await (async () => { const r = await fetch(B + '/api/admin?op=login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'admin-pass-123456' }) }); return [r.status, await r.json()]; })();
    g = await left(A, '10.0.3.1', adm.token); ok(g.unlimited === true, 'the admin sees no limit');
    [s] = await read(A, '10.0.3.1', {}, adm.token); ok(s === 200, 'the admin reads after the phone has used its free readings');
    g = await left(Bd, '10.0.4.1'); ok(g.free.left === 10, 'another phone still has its own 10');
  } catch (e) { ok(false, 'AI readings flow: ' + e.message); }
  srv.kill(); ai.close();
  return res;
}
