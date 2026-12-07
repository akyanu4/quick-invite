// Cloudinary storage rules (tests/run.mjs section 12): a stand-in Cloudinary answers the same API, and real orders go
// through the real server. Checks: the admin list and kinds, Playground keeps only the newest render, re-making an
// order deletes its old video, the clean-up (customer videos after the keeping time, old leftovers), files the studio
// did not make are never deleted, and the customer sees until when the video is kept, then that it was removed.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { join } from 'node:path';

export async function storageFlow(root, port, manifest) {
  const res = []; const ok = (c, m) => res.push((c ? 'ok   ' : 'FAIL ') + m);
  // ── the stand-in Cloudinary ──
  const files = new Map(), deleted = [];
  const add = (id, ageDays = 0, bytes = 5_000_000) => files.set(id, { bytes, created_at: new Date(Date.now() - ageDays * 86400_000).toISOString(), duration: 30 });
  const hex = () => [...Array(16)].map(() => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
  const cl = createServer((req, rq) => {
    const u = new URL(req.url, 'http://x'), send = (code, j) => { rq.writeHead(code, { 'content-type': 'application/json' }); rq.end(JSON.stringify(j)); };
    if (req.headers.authorization !== 'Basic ' + Buffer.from('123456:sekret').toString('base64')) return send(401, { error: { message: 'bad key' } });
    if (u.pathname === '/v1_1/demo/usage') return send(200, { plan: 'Free', storage: { usage: [...files.values()].reduce((t, f) => t + f.bytes, 0) }, credits: { usage: 3.1, limit: 25, used_percent: 12.4 } });
    if (u.pathname === '/v1_1/demo/resources/video/upload' && req.method === 'GET') {
      const pre = u.searchParams.get('prefix') || '';
      return send(200, { resources: [...files].filter(([id]) => id.startsWith(pre)).map(([id, f]) => ({ public_id: id, bytes: f.bytes, duration: f.duration, created_at: f.created_at, secure_url: `https://res.cloudinary.com/demo/video/upload/v1/${id}.mp4` })) });
    }
    if (u.pathname === '/v1_1/demo/resources/video/upload' && req.method === 'DELETE') {
      const ids = u.searchParams.getAll('public_ids[]'); ids.forEach((id) => { files.delete(id); deleted.push(id); }); return send(200, { deleted: Object.fromEntries(ids.map((i) => [i, 'deleted'])) });
    }
    send(404, { error: { message: 'not here' } });
  });
  await new Promise((r) => cl.listen(port + 1, '127.0.0.1', r));
  const srv = spawn(process.execPath, [join(root, 'tools/dev-server.mjs'), String(port)], { env: { ...process.env, PGLITE_DIR: 'memory', WORKER_SECRET: 'test-secret-0123456789abcdef', SESSION_SECRET: 'session-secret-0123456789abcdef', ADMIN_PASSWORD: 'admin-pass-123456',
    CLOUDINARY_URL: 'cloudinary://123456:sekret@demo', CLOUDINARY_API_BASE: `http://127.0.0.1:${port + 1}`, HD_KEEP_DAYS: '0', HD_AUTO_CLEANUP: '0' }, stdio: process.env.DBG ? 'inherit' : 'ignore' });
  const B = `http://127.0.0.1:${port}`;
  const call = async (path, body, token) => { const r = await fetch(B + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); return [r.status, await r.json().catch(() => ({}))]; };
  const W = 'test-secret-0123456789abcdef';
  const make = async () => { // the PC: take the next order, "upload" its video, report it done
    const [, c] = await call('/api/hd-worker?op=claim', { worker: 'pc1' }, W); if (!c.job) return null;
    const id = `quick-invite/hd/${c.job.id}-${hex()}`; add(id);
    await call('/api/hd-worker?op=complete', { worker: 'pc1', id: c.job.id, video_url: `https://res.cloudinary.com/demo/video/upload/v1/${id}.mp4`, seconds: 30 }, W);
    return { job: c.job.id, file: id };
  };
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(B + '/api/hd-pay?op=config'); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
    let [s, j] = await call('/api/admin?op=login', { password: 'admin-pass-123456' }); const A = j.token;
    add('quick-invite/hd/hd_gone-0123456789abcdef', 2); add('quick-invite/hd/hd_fresh-fedcba9876543210', 0); add('quick-invite/hd/someone-elses-video', 5); add('other-app/hd_x-0123456789abcdef', 5);
    // a customer order and its video
    const [, o] = await call('/api/hd-order', { name: 'Ayesha', phone: '9876543210', manifest }); const v1 = await make();
    [s, j] = await call(`/api/hd-status?id=${o.id}&t=${o.token}`); ok(j.video_url && j.keep_until && !j.removed, 'the customer sees the video and until when it is kept');
    // Playground: two renders of one composition, only the newest stays
    [s, j] = await call('/api/admin?op=comp-save', { name: 'Gold', doc: { pages: [manifest.pages[0]] } }, A); const cid = j.id;
    await call('/api/admin?op=comp-render', { id: cid }, A); const p1 = await make();
    await call('/api/admin?op=comp-save', { id: cid, name: 'Gold', version: 1, doc: { pages: [manifest.pages[0]] } }, A);
    await call('/api/admin?op=comp-render', { id: cid }, A); const p2 = await make();
    ok(!files.has(p1.file) && files.has(p2.file), 'a new Playground render deletes the older one of that composition');
    // the admin list
    [s, j] = await call('/api/admin?op=storage', null, A);
    const kind = (id) => j.videos.find((v) => v.id === id)?.kind;
    ok(s === 200 && j.configured && j.usage.credits.pct === 12.4, 'storage: usage read from Cloudinary');
    ok(kind(v1.file) === 'customer' && kind(p2.file) === 'playground' && kind('quick-invite/hd/hd_gone-0123456789abcdef') === 'leftover' && kind('quick-invite/hd/someone-elses-video') === 'other', 'storage: each video with what it belongs to');
    ok(!j.videos.some((v) => v.id.startsWith('other-app/')), 'storage: only the HD folder is listed');
    ok(j.videos.find((v) => v.id === 'quick-invite/hd/someone-elses-video')?.deletable === false, 'a file the studio did not make cannot be selected for deleting');
    [s, j] = await call('/api/admin?op=storage-delete', { ids: ['quick-invite/hd/someone-elses-video', 'other-app/hd_x-0123456789abcdef'] }, A);
    ok(s === 400 && files.has('quick-invite/hd/someone-elses-video') && files.has('other-app/hd_x-0123456789abcdef'), 'deleting files the studio did not make is refused');
    // re-making the order deletes its video; the new one replaces it
    [s, j] = await call('/api/admin?op=order', { id: o.id, action: 're'+'make' }, A); if (process.env.DBG) console.log('remake', s, j); ok(!files.has(v1.file), 're-making an order deletes its earlier video');
    const v2 = await make(); ok(v2 && files.has(v2.file), 'the re-made video is stored'); if (!v2) return res;
    // the clean-up (keeping time 0 days in this test): customer video, old leftover; not the fresh leftover, the newest render, or other files
    [s, j] = await call('/api/admin?op=storage-cleanup', {}, A);
    ok(j.customer === 1 && !files.has(v2.file), 'clean-up: customer videos past the keeping time are deleted');
    ok(!files.has('quick-invite/hd/hd_gone-0123456789abcdef') && files.has('quick-invite/hd/hd_fresh-fedcba9876543210'), 'clean-up: leftovers a day old are deleted, newer ones kept');
    ok(files.has(p2.file) && files.has('quick-invite/hd/someone-elses-video') && files.has('other-app/hd_x-0123456789abcdef'), 'clean-up: the newest render and files the studio did not make are kept');
    [s, j] = await call(`/api/hd-status?id=${o.id}&t=${o.token}`); ok(j.removed && !j.video_url, 'the customer sees that the video was removed');
    // chosen videos
    [s, j] = await call('/api/admin?op=storage-delete', { ids: [p2.file] }, A); ok(j.deleted === 1 && !files.has(p2.file), 'the admin deletes a chosen video');
    [s, j] = await call('/api/admin?op=storage', null); ok(s === 401, 'storage needs the admin');
  } finally { srv.kill(); cl.close(); }
  return res;
}
