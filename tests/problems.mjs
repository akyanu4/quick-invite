// The admin's Problems tab (tests/run.mjs section 16). Checks: an error on a customer's page is reported once, repeats
// are counted (not repeated), noise is skipped, reports from one connection are capped, the admin summary shows new
// problems, opening the tab marks them seen, and they can be cleared.
import { spawn } from 'node:child_process';
import { join } from 'node:path';

export async function problemsFlow(root, port, chromium, exe) {
  const res = []; const ok = (c, m) => res.push((c ? 'ok   ' : 'FAIL ') + m);
  const srv = spawn(process.execPath, [join(root, 'tools/dev-server.mjs'), String(port)], { env: { ...process.env, PGLITE_DIR: 'memory', SESSION_SECRET: 'session-secret-0123456789abcdef', ADMIN_PASSWORD: 'admin-pass-123456', DEV_TRUST_FORWARDED: '1' }, stdio: process.env.DBG ? 'inherit' : 'ignore' });
  const B = `http://127.0.0.1:${port}`;
  const b = await chromium.launch({ executablePath: exe });
  const call = async (path, body, token, ip = '10.1.1.1') => { const r = await fetch(B + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); return [r.status, await r.json().catch(() => ({}))]; };
  try {
    for (let i = 0; i < 40; i++) { try { if ((await fetch(B + '/')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const [, lg] = await call('/api/admin?op=login', { password: 'admin-pass-123456' }); const T = lg.token;
    let [, s] = await call('/api/admin?op=summary', null, T); ok(s.problems?.new === 0, 'no problems to start with');
    // a page error, thrown twice, plus browser noise
    const p = await b.newPage(); await p.goto(B + '/#home'); await p.waitForFunction(() => window.QI);
    await p.evaluate(() => { setTimeout(() => { throw new Error('Test boom in the editor'); }); setTimeout(() => { throw new Error('Test boom in the editor'); }, 20); setTimeout(() => { throw new Error('ResizeObserver loop limit exceeded'); }, 40); });
    await p.waitForTimeout(1500);
    let [, l] = await call('/api/admin?op=problems', null, T);
    const boom = l.problems.filter((x) => /Test boom/.test(x.message));
    ok(boom.length === 1 && boom[0].source === 'page' && boom[0].n === 1, `a page error is reported once per visit (${boom.map((x) => x.n)})`);
    ok(!l.problems.some((x) => /ResizeObserver/.test(x.message)), 'browser noise is not reported');
    // the same message from another visit is counted, not repeated
    await call('/api/problems', { message: boom[0].message, where: boom[0].place, detail: 'x' }, null, '10.2.2.2');
    [, l] = await call('/api/admin?op=problems', null, T);
    ok(l.problems.filter((x) => /Test boom/.test(x.message)).length >= 1 && l.problems.some((x) => /Test boom/.test(x.message) && x.n >= 2), 'the same problem again is counted');
    // one connection: at most 30 an hour
    for (let i = 0; i < 35; i++) await call('/api/problems', { message: 'flood ' + i }, null, '10.3.3.3');
    [, l] = await call('/api/admin?op=problems', null, T);
    ok(l.problems.filter((x) => /^flood /.test(x.message)).length === 30, 'one connection can report at most 30 an hour');
    [, s] = await call('/api/admin?op=summary', null, T); ok(s.problems.new >= 31, `the summary counts new problems (${s.problems.new})`);
    // the admin screen: the alert, the tab, seen, clear
    const a = await b.newPage(); await a.goto(B + '/#admin'); await a.waitForSelector('#ad-pass'); await a.fill('#ad-pass', 'admin-pass-123456'); await a.click('#ad-go');
    await a.waitForSelector('.adm-tabs'); ok(await a.locator('text=new problem').count() > 0, 'the admin screen shows an alert for new problems');
    await a.click('[data-t=problems]'); await a.waitForSelector('.prob'); await a.waitForTimeout(800);
    [, s] = await call('/api/admin?op=summary', null, T); ok(s.problems.new === 0, 'opening the Problems tab marks them seen');
    const key = l.problems[0].key; await call('/api/admin?op=problems-clear', { key }, T);
    [, l] = await call('/api/admin?op=problems', null, T); ok(!l.problems.some((x) => x.key === key), 'a problem can be cleared');
    let [st] = await call('/api/admin?op=problems', null, null); ok(st === 401, 'the list needs the admin sign-in');
    await call('/api/admin?op=problems-clear', { all: true }, T); [, l] = await call('/api/admin?op=problems', null, T); ok(!l.problems.length, 'clear all empties the list');
  } catch (e) { ok(false, 'problems flow: ' + e.message); }
  await b.close(); srv.kill();
  return res;
}
