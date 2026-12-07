// Cloudinary storage rules (tests/run.mjs section 12): a stand-in Cloudinary answers the same API, and real orders go
// through the real server. Checks: the admin list and kinds, Playground keeps only the newest render, re-making an
// order deletes its old video, the clean-up (customer videos after the keeping time, old leftovers), files the studio
// did not make are never deleted, and the customer sees until when the video is kept, then that it was removed.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { createHash } from 'node:crypto';

export async function storageFlow(root, port, manifest) {
  const res = []; const ok = (c, m) => res.push((c ? 'ok   ' : 'FAIL ') + m);
  // ── the stand-in Cloudinary ──
  const files = new Map(), deleted = [];
  const add = (id, ageDays = 0, bytes = 5_000_000) => files.set(id, { bytes, created_at: new Date(Date.now() - ageDays * 86400_000).toISOString(), duration: 30 });
  const hex = () => [...Array(16)].map(() => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
  const cl = createServer(async (req, rq) => {
    const u = new URL(req.url, 'http://x'), send = (code, j) => { rq.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); rq.end(JSON.stringify(j)); };
    if (u.pathname === '/v1_1/demo/video/upload' && req.method === 'POST') { // a signed upload, as Cloudinary checks it
      const f = await new Request('http://x', { method: 'POST', headers: req.headers, body: Readable.toWeb(req), duplex: 'half' }).formData();
      const sig = createHash('sha1').update(`public_id=${f.get('public_id')}&timestamp=${f.get('timestamp')}sekret`).digest('hex');
      if (f.get('signature') !== sig || f.get('api_key') !== '123456') return send(401, { error: { message: 'Invalid Signature' } });
      const file = f.get('file'); files.set(f.get('public_id'), { bytes: file.size, created_at: new Date().toISOString(), duration: 30 });
      return send(200, { public_id: f.get('public_id'), secure_url: `https://res.cloudinary.com/demo/video/upload/v1/${f.get('public_id')}.mp3` });
    }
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
    // ── the customer's own song ──
    const pay = (op, o, body) => call('/api/hd-pay?op=' + op, { id: o.id, t: o.token, ...body });
    let [, so] = await call('/api/hd-order', { name: 'Song', phone: '9876511111', manifest: { ...manifest, pace: 1.3, music: 'file', musicStart: 42, musicVol: 0.6 } });
    ok(so.song === true, 'an order with an own song says the song should follow');
    [, j] = await call('/api/hd-worker?op=claim', { worker: 'pc1' }, W); ok(!j.job, 'the PC does not start it while the song is still coming');
    [s, j] = await pay('song-done', so, { url: 'https://res.cloudinary.com/demo/video/upload/v1/quick-invite/hd/hd_other-0123456789abcdef.mp3' }); ok(s === 400, 'a link that is not this order\'s upload is refused');
    const sg = (await pay('song-sign', so))[1];
    ok(sg.public_id?.startsWith('quick-invite/hd/' + so.id + '-m-') && sg.signature, 'the server signs one upload for this order');
    const fd = new FormData(); fd.set('file', new Blob([new Uint8Array(2000)], { type: 'audio/mpeg' }), 'song.mp3'); fd.set('api_key', sg.api_key); fd.set('timestamp', String(sg.timestamp)); fd.set('public_id', sg.public_id); fd.set('signature', sg.signature);
    const up = await (await fetch(sg.url, { method: 'POST', body: fd })).json();
    fd.set('public_id', 'quick-invite/hd/hd_sneaky-0123456789abcdef'); const bad = await fetch(sg.url, { method: 'POST', body: fd });
    ok(up.secure_url && bad.status === 401, 'the signature uploads only that song, nothing else');
    [s, j] = await pay('song-done', so, { url: up.secure_url }); ok(j.ok, 'the uploaded song is attached');
    [, j] = await call('/api/hd-worker?op=claim', { worker: 'pc1' }, W);
    ok(j.job?.id === so.id && j.job.manifest.music === 'file' && j.job.manifest.musicUrl === up.secure_url && j.job.manifest.musicStart === 42 && j.job.manifest.musicVol === 0.6, 'the PC gets the order with the song, its start point and volume');
    [s, j] = await call('/api/admin?op=storage', null, A); ok(j.videos.find((v) => v.id === sg.public_id)?.kind === 'song', 'the song is listed as the customer\'s song until the video is made');
    [, j] = await call('/api/admin?op=storage-cleanup', {}, A); ok(files.has(sg.public_id), 'the clean-up keeps a song whose video is not made yet');
    // a song that cannot be sent: built-in music instead
    let [, so2] = await call('/api/hd-order', { name: 'Song2', phone: '9876522222', manifest: { ...manifest, pace: 1.4, music: 'file' } });
    [s, j] = await pay('song-skip', so2); [, j] = await call('/api/hd-worker?op=claim', { worker: 'pc2' }, W);
    ok(j.job?.id === so2.id && j.job.manifest.music === 'pad' && !j.job.manifest.musicUrl, 'if the song cannot be sent, the order is made with the built-in music');
    [s, j] = await pay('song-sign', so2); ok(s === 409, 'no upload once the order is no longer waiting for a song');
    [, j] = await call('/api/hd-order', { name: 'Piano', phone: '9876533333', manifest: { ...manifest, pace: 0.9, music: 'piano' } });
    [, j] = await call('/api/hd-worker?op=claim', { worker: 'pc3' }, W); ok(j.job?.manifest.music === 'piano', 'a built-in track choice reaches the PC');
  } finally { srv.kill(); cl.close(); }
  return res;
}
