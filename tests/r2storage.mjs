// R2 storage (tests/run.mjs section 12b): a stand-in R2 that checks every presigned request the way S3 does
// (Signature V4, region auto, expiry), plus a stand-in Cloudinary holding older videos. Real orders go through the
// real server. Checks: the PC sends the MP4 straight to R2 with a link from the API, customers' songs go to R2,
// storage page, re-make and clean-up delete in R2, Cloudinary copies are left alone while R2 is on, and the copy
// of still-linked Cloudinary videos to R2 (orders re-pointed, nothing deleted).
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createHash, createHmac } from 'node:crypto';

const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const hmac = (k, s) => createHmac('sha256', k).update(s).digest();
const body = (req) => new Promise((r) => { const b = []; req.on('data', (c) => b.push(c)); req.on('end', () => r(Buffer.concat(b))); });

export async function r2Flow(root, port, manifest) {
  const res = []; const ok = (c, m) => res.push((c ? 'ok   ' : 'FAIL ') + m);
  const hex = () => [...Array(16)].map(() => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
  // ── the stand-in R2: bucket "qi" ──
  const objs = new Map(); // key → { data, type, at }
  const r2 = createServer(async (req, rq) => {
    const cors = { 'access-control-allow-origin': '*' };
    const u = new URL(req.url, 'http://x'), data = await body(req);
    if (u.pathname.startsWith('/pub/')) { // the public address
      const o = objs.get(u.pathname.slice(5).split('/').map(decodeURIComponent).join('/'));
      rq.writeHead(o ? 200 : 404, { ...cors, 'content-type': o?.type || 'text/plain' }); return rq.end(o ? o.data : 'no');
    }
    const p = Object.fromEntries(u.searchParams), sig = p['X-Amz-Signature']; delete p['X-Amz-Signature'];
    const cq = Object.keys(p).sort().map((k) => `${enc(k)}=${enc(p[k])}`).join('&');
    const amz = p['X-Amz-Date'] || '', day = amz.slice(0, 8);
    const canonical = [req.method, u.pathname, cq, `host:${req.headers.host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
    const sts = ['AWS4-HMAC-SHA256', amz, `${day}/auto/s3/aws4_request`, createHash('sha256').update(canonical).digest('hex')].join('\n');
    const want = hmac(hmac(hmac(hmac(hmac('AWS4r2-secret', day), 'auto'), 's3'), 'aws4_request'), sts).toString('hex');
    const t = Date.parse(amz.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, '$1-$2-$3T$4:$5:$6Z'));
    if (sig !== want || p['X-Amz-Credential'] !== `r2-key/${day}/auto/s3/aws4_request` || !(Date.now() < t + +p['X-Amz-Expires'] * 1000)) {
      rq.writeHead(403, cors); return rq.end('<Error><Code>SignatureDoesNotMatch</Code><Message>bad signature</Message></Error>');
    }
    if (!u.pathname.startsWith('/qi/')) { rq.writeHead(404); return rq.end(); }
    const key = u.pathname.slice(4).split('/').map(decodeURIComponent).join('/');
    if (req.method === 'PUT') { objs.set(key, { data, type: req.headers['content-type'], at: new Date() }); rq.writeHead(200, cors); return rq.end(); }
    if (req.method === 'DELETE') { objs.delete(key); rq.writeHead(204); return rq.end(); }
    if (req.method === 'HEAD') { const o = objs.get(key); rq.writeHead(o ? 200 : 404, o ? { 'content-length': o.data.length, 'content-type': o.type } : {}); return rq.end(); }
    if (req.method === 'GET' && !key && p['list-type'] === '2') {
      const list = [...objs].filter(([k]) => k.startsWith(p.prefix || '')).sort(([a], [b]) => a.localeCompare(b));
      const from = +(p['continuation-token'] || 0), page = list.slice(from, from + 2); // two a page, so paging is tested
      const more = from + 2 < list.length;
      rq.writeHead(200, { 'content-type': 'application/xml' });
      return rq.end(`<?xml version="1.0"?><ListBucketResult>${page.map(([k, o]) => `<Contents><Key>${k.replace(/&/g, '&amp;')}</Key><LastModified>${o.at.toISOString()}</LastModified><Size>${o.data.length}</Size></Contents>`).join('')}<IsTruncated>${more}</IsTruncated>${more ? `<NextContinuationToken>${from + 2}</NextContinuationToken>` : ''}</ListBucketResult>`);
    }
    rq.writeHead(400); rq.end();
  });
  // ── the stand-in Cloudinary with older videos ──
  const cfiles = new Map(); // public id → { data, created_at }
  const cl = createServer(async (req, rq) => {
    const u = new URL(req.url, 'http://x'), send = (code, j) => { rq.writeHead(code, { 'content-type': 'application/json' }); rq.end(JSON.stringify(j)); };
    const m = /^\/demo\/video\/upload\/v1\/(.+)\.[a-z0-9]+$/.exec(u.pathname);
    if (m) { const f = cfiles.get(m[1]); rq.writeHead(f ? 200 : 404, { 'content-type': 'video/mp4' }); return rq.end(f ? f.data : ''); }
    if (u.pathname === '/v1_1/demo/resources/video/upload' && req.method === 'GET')
      return send(200, { resources: [...cfiles].filter(([id]) => id.startsWith(u.searchParams.get('prefix') || '')).map(([id, f]) => ({ public_id: id, bytes: f.data.length, created_at: f.created_at, secure_url: `http://127.0.0.1:${port + 2}/demo/video/upload/v1/${id}.mp4` })) });
    if (u.pathname === '/v1_1/demo/resources/video/upload' && req.method === 'DELETE') { u.searchParams.getAll('public_ids[]').forEach((id) => cfiles.delete(id)); return send(200, {}); }
    send(404, {});
  });
  await new Promise((r) => r2.listen(port + 1, '127.0.0.1', r));
  await new Promise((r) => cl.listen(port + 2, '127.0.0.1', r));
  const srv = spawn(process.execPath, [join(root, 'tools/dev-server.mjs'), String(port)], { env: { ...process.env, PGLITE_DIR: 'memory', WORKER_SECRET: 'test-secret-0123456789abcdef', SESSION_SECRET: 'session-secret-0123456789abcdef', ADMIN_PASSWORD: 'admin-pass-123456',
    R2_ACCOUNT_ID: 'acct', R2_ACCESS_KEY_ID: 'r2-key', R2_SECRET_ACCESS_KEY: 'r2-secret', R2_BUCKET: 'qi', R2_PUBLIC_URL: `http://127.0.0.1:${port + 1}/pub`, R2_ENDPOINT: `http://127.0.0.1:${port + 1}`,
    CLOUDINARY_URL: 'cloudinary://123456:sekret@demo', CLOUDINARY_API_BASE: `http://127.0.0.1:${port + 2}`, HD_KEEP_DAYS: '0', HD_AUTO_CLEANUP: '0' }, stdio: process.env.DBG ? 'inherit' : 'ignore' });
  const B = `http://127.0.0.1:${port}`, W = 'test-secret-0123456789abcdef';
  const call = async (path, b, token) => { const r = await fetch(B + path, { method: b ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: b ? JSON.stringify(b) : undefined }); return [r.status, await r.json().catch(() => ({}))]; };
  const keyOf = (url) => url.split('/pub/')[1];
  const make = async (worker = 'pc1') => { // the PC as worker.mjs does it: link from the API, PUT, complete
    const [, c] = await call('/api/hd-worker?op=claim', { worker }, W); if (!c.job) return null;
    const [, l] = await call('/api/hd-worker?op=upload-url', { worker, id: c.job.id }, W);
    const put = await fetch(l.put, { method: 'PUT', headers: { 'content-type': l.type }, body: new Uint8Array(3000) });
    await call('/api/hd-worker?op=complete', { worker, id: c.job.id, video_url: l.url, seconds: 30 }, W);
    return { job: c.job.id, link: l, put: put.status, key: keyOf(l.url) };
  };
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(B + '/api/hd-pay?op=config'); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
    let [s, j] = await call('/api/admin?op=login', { password: 'admin-pass-123456' }); const A = j.token;
    // an older order whose video is in Cloudinary, before the move
    const [, old] = await call('/api/hd-order', { name: 'Older', phone: '9876500000', manifest: { ...manifest, pace: 1.1 } });
    { const [, c] = await call('/api/hd-worker?op=claim', { worker: 'pc0' }, W); const id = `quick-invite/hd/${c.job.id}-${hex()}`; cfiles.set(id, { data: Buffer.from('old cloudinary video bytes'), created_at: new Date(Date.now() - 3 * 86400_000).toISOString() });
      await call('/api/hd-worker?op=complete', { worker: 'pc0', id: c.job.id, video_url: `http://127.0.0.1:${port + 2}/demo/video/upload/v1/${id}.mp4`, seconds: 20 }, W); old.cid = id; }
    cfiles.set('quick-invite/hd/hd_cl-leftover-0123456789abcdef', { data: Buffer.from('x'), created_at: new Date(Date.now() - 5 * 86400_000).toISOString() });
    // the PC: upload link, straight PUT to R2
    const [, o] = await call('/api/hd-order', { name: 'Ayesha', phone: '9876543210', manifest });
    const v1 = await make();
    ok(v1.link.put && /^quick-invite\/hd\/hd_[A-Za-z0-9_-]+-[0-9a-f]{16}\.mp4$/.test(v1.key) && v1.put === 200 && objs.has(v1.key), 'the PC gets a one-time R2 link from the API and the MP4 lands in the HD folder');
    const forged = new URL(v1.link.put); forged.pathname = forged.pathname.replace(/[^/]+$/, 'hd_sneaky-0123456789abcdef.mp4');
    ok((await fetch(forged, { method: 'PUT', body: 'x' })).status === 403, 'the link uploads only that one file');
    [s, j] = await call('/api/hd-worker?op=upload-url', { worker: 'pc9', id: v1.job }, W); ok(s === 409, 'only the PC working on the order gets an upload link');
    [s, j] = await call(`/api/hd-status?id=${o.id}&t=${o.token}`); ok(j.video_url === v1.link.url && (await fetch(j.video_url)).status === 200, 'the customer gets the R2 address and it plays');
    // the storage page
    [s, j] = await call('/api/admin?op=storage', null, A);
    const row = (id) => j.videos.find((v) => v.id === id);
    ok(s === 200 && j.store === 'Cloudflare R2' && j.usage.store === 'r2' && j.usage.storage >= 3000, 'storage: R2 named, the bucket\'s size read');
    ok(row('r2:' + v1.key)?.kind === 'customer' && row('r2:' + v1.key).deletable && row('r2:' + v1.key).store === 'R2' && row(old.cid)?.kind === 'customer', 'storage: R2 and older Cloudinary videos listed with their orders');
    ok(j.to_move === 1, 'storage: says how many linked files are still in Cloudinary');
    // copy to R2
    [s, j] = await call('/api/admin?op=storage-move', {}, A);
    [, j] = await call(`/api/hd-status?id=${old.id}&t=${old.token}`);
    const moved = keyOf(j.video_url || '');
    ok(moved === old.cid + '.mp4' && objs.get(moved)?.data.toString() === 'old cloudinary video bytes', 'copy: the Cloudinary video is copied to R2 under the same name and the order points to it');
    ok(cfiles.has(old.cid), 'copy: the Cloudinary copy is not deleted');
    [, j] = await call('/api/admin?op=storage', null, A); ok(j.to_move === 0 && row && j.videos.find((v) => v.id === old.cid)?.kind === 'leftover', 'copy: nothing left to move; the old copy shows as not linked');
    // songs
    const pay = (op, so, b) => call('/api/hd-pay?op=' + op, { id: so.id, t: so.token, ...b });
    const [, so] = await call('/api/hd-order', { name: 'Song', phone: '9876511111', manifest: { ...manifest, pace: 1.3, music: 'file' } });
    [s, j] = await pay('song-sign', so, { ext: 'exe' }); ok(s === 400, 'a song that is not a sound file is refused');
    const sg = (await pay('song-sign', so, { ext: 'mp3' }))[1];
    ok(sg.put && sg.type === 'audio/mpeg' && keyOf(sg.url).startsWith(`quick-invite/hd/${so.id}-m-`), 'the server gives one R2 upload link for this order\'s song');
    [s, j] = await pay('song-done', so, { url: sg.url }); ok(s === 400, 'a song that did not arrive is not attached');
    await fetch(sg.put, { method: 'PUT', headers: { 'content-type': sg.type }, body: new Uint8Array(2000) });
    [s, j] = await pay('song-done', so, { url: sg.url }); ok(j.ok, 'the uploaded song is attached');
    [, j] = await call('/api/hd-worker?op=claim', { worker: 'pc2' }, W); ok(j.job?.id === so.id && j.job.manifest.musicUrl === sg.url, 'the PC gets the R2 song');
    [, j] = await call('/api/admin?op=storage', null, A); ok(j.videos.find((v) => v.id === 'r2:' + keyOf(sg.url))?.kind === 'song', 'the song is listed as the customer\'s song');
    // re-make deletes in R2; clean-up
    [s, j] = await call('/api/admin?op=order', { id: o.id, action: 'remake' }, A); ok(!objs.has(v1.key), 're-making an order deletes its earlier R2 video');
    const v2 = await make('pc3');
    objs.set('quick-invite/hd/hd_r2gone-0123456789abcdef.mp4', { data: Buffer.from('x'), type: 'video/mp4', at: new Date(Date.now() - 2 * 86400_000) });
    objs.set('other-app/hd_x-0123456789abcdef.mp4', { data: Buffer.from('x'), type: 'video/mp4', at: new Date(Date.now() - 9 * 86400_000) });
    [s, j] = await call('/api/admin?op=storage-cleanup', {}, A);
    ok(!objs.has(v2.key) && !objs.has(moved), 'clean-up: R2 customer videos past the keeping time are deleted');
    ok(!objs.has('quick-invite/hd/hd_r2gone-0123456789abcdef.mp4') && objs.has('other-app/hd_x-0123456789abcdef.mp4') && objs.has(keyOf(sg.url)), 'clean-up: old R2 leftovers deleted; other apps\' files and waiting songs kept');
    ok(cfiles.has(old.cid) && cfiles.has('quick-invite/hd/hd_cl-leftover-0123456789abcdef'), 'clean-up: with R2 on, Cloudinary copies are left for the owner to delete');
    [s, j] = await call('/api/admin?op=storage-delete', { ids: [old.cid] }, A); ok(j.deleted === 1 && !cfiles.has(old.cid), 'the owner can still delete an old Cloudinary copy');
  } finally { srv.kill(); r2.close(); cl.close(); }
  return res;
}
