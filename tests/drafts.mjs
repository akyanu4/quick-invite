// Continue on another phone (tests/run.mjs section 15): two separate browsers stand in for two phones.
// Checks: the link is made and works on the other phone, changes on either phone reach the online copy, a wrong key
// is refused, deleting the online copy stops the link, and the draft API refuses bad drafts.
import { spawn } from 'node:child_process';
import { join } from 'node:path';

export async function draftsFlow(root, port, chromium, exe) {
  const res = []; const ok = (c, m) => res.push((c ? 'ok   ' : 'FAIL ') + m);
  const srv = spawn(process.execPath, [join(root, 'tools/dev-server.mjs'), String(port)], { env: { ...process.env, PGLITE_DIR: 'memory' }, stdio: process.env.DBG ? 'inherit' : 'ignore' });
  const B = `http://127.0.0.1:${port}`;
  const b = await chromium.launch({ executablePath: exe });
  try {
    for (let i = 0; i < 40; i++) { try { if ((await fetch(B + '/')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
    const phone = async () => { const c = await b.newContext({ viewport: { width: 412, height: 860 } }); await c.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: B }); const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e))); return { p, errs }; };
    const A = await phone();
    await A.p.goto(B + '/#home'); await A.p.waitForFunction(() => window.QI);
    // phone A: a new invitation with a name typed in
    await A.p.evaluate(() => { QI.startProject('nikah', QI.TEMPLATES.find((t) => t.events.includes('nikah')).id, 0); });
    await A.p.waitForFunction(() => QI.S.scene);
    await A.p.evaluate(() => { const el = QI.S.scene.elements.find((e) => e.type === 'text' && e.role !== 'arabic'); el.text = 'Faraz & Ayesha'; QI.saveNow(true); });
    await A.p.click('[data-act=cloud]');
    await A.p.waitForSelector('.cloud-body input[readonly]', { timeout: 15000 });
    const link = await A.p.inputValue('.cloud-body input[readonly]');
    ok(/#draft\/dr_[A-Za-z0-9_-]+\/[A-Za-z0-9_-]{20,}$/.test(link), 'the editor makes a private draft link');
    const [, id, key] = link.match(/#draft\/([^/]+)\/(.+)$/);
    // phone B opens it
    const Bp = await phone();
    await Bp.p.goto(link.replace(/^https?:\/\/[^/]+/, B)); await Bp.p.waitForFunction(() => window.QI && QI.S.scene, null, { timeout: 15000 });
    const namesB = await Bp.p.evaluate(() => QI.S.scene.elements.find((e) => e.type === 'text' && e.role !== 'arabic').text);
    ok(namesB === 'Faraz & Ayesha', `the other phone opens the same invitation (${namesB})`);
    ok(await Bp.p.evaluate(() => !!QI.storeGet()[0]?.cloud), 'the other phone keeps it linked in My invitations');
    // phone B changes it; the online copy follows (a few seconds after the save)
    await Bp.p.evaluate(() => { QI.S.scene.elements.find((e) => e.type === 'text' && e.role !== 'arabic').text = 'Faraz & Ayesha Fatima'; QI.saveNow(true); });
    let online = null; for (let i = 0; i < 20; i++) { await new Promise((r) => setTimeout(r, 500)); online = await (await fetch(`${B}/api/drafts?id=${id}&key=${key}`)).json(); if (JSON.stringify(online.pages).includes('Ayesha Fatima')) break; }
    ok(JSON.stringify(online.pages).includes('Ayesha Fatima'), 'a change saved on the other phone reaches the online copy');
    // phone A opens the link again and gets the change
    await A.p.goto(link.replace(/^https?:\/\/[^/]+/, B)); await A.p.waitForTimeout(500); await A.p.reload(); await A.p.goto(link.replace(/^https?:\/\/[^/]+/, B));
    await A.p.waitForFunction(() => QI.S.scene?.elements.find((e) => e.type === 'text' && e.role !== 'arabic')?.text.includes('Fatima'), null, { timeout: 15000 }).catch(() => {});
    ok(await A.p.evaluate(() => QI.S.scene.elements.find((e) => e.type === 'text' && e.role !== 'arabic').text === 'Faraz & Ayesha Fatima'), 'opening the link again on the first phone brings the change back');
    // the API
    let r = await fetch(`${B}/api/drafts?id=${id}&key=${key.slice(0, -2)}xx`); ok(r.status === 404, 'a wrong key is refused');
    r = await fetch(`${B}/api/drafts?op=save`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'x', pages: [] }) }); ok(r.status === 400, 'an empty draft is refused');
    r = await fetch(`${B}/api/drafts?op=save`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, key: 'k'.repeat(32), title: 'x', pages: [{ elements: [] }] }) }); ok(r.status === 404, 'saving over someone else\'s draft without its key is refused');
    r = await fetch(`${B}/api/drafts?op=delete`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, key }) }); ok(r.ok, 'the online copy can be deleted with its key');
    r = await fetch(`${B}/api/drafts?id=${id}&key=${key}`); ok(r.status === 404, 'after deleting, the link no longer opens');
    ok(!A.errs.length && !Bp.errs.length, `no page errors (${[...A.errs, ...Bp.errs].join(' | ')})`);
  } catch (e) { ok(false, 'drafts flow: ' + e.message); }
  await b.close(); srv.kill();
  return res;
}
