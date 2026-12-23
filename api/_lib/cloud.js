// Storage of the HD videos (and customers' songs): usage, list, delete, and the automatic clean-up.
// New files go to Cloudflare R2 when R2_* is set in Vercel (see r2.js); without it, to Cloudinary (CLOUDINARY_URL,
// cloudinary://key:secret@cloud). Older Cloudinary files keep working and are cleaned up by the same rules while
// CLOUDINARY_URL is still set. Ids: a Cloudinary public id ('quick-invite/hd/x'), or 'r2:' + the R2 key ('r2:quick-invite/hd/x.mp4').
// Only the HD folder (HD_CLOUDINARY_FOLDER, default quick-invite/hd) is ever listed or deleted: anything else in the
// Cloudinary account (other apps, other folders) is never touched.
//
// Rules (owner, 2026-12-07):
//   customer videos   kept 30 days after they were made, then deleted (the order page says until when)
//   Playground renders a composition keeps only its newest MP4; older ones are deleted when a new one is made
//   re-made orders    the earlier video is deleted when the order is re-made
//   leftovers         files in the folder that no order points to are deleted once they are a day old

import { one, q } from './hd.js';
import { createHash, randomBytes } from 'node:crypto';
import { presign, r2Delete, r2Key, r2List, r2Ready, r2Url } from './r2.js';

export const KEEP_DAYS = process.env.HD_KEEP_DAYS != null ? +process.env.HD_KEEP_DAYS : 30; // HD_KEEP_DAYS: only the tests change it
const FOLDER = (process.env.HD_CLOUDINARY_FOLDER || 'quick-invite/hd').replace(/^\/+|\/+$/g, '');
// files this studio's worker made: <folder>/<order id>-<16 hex>; nothing else in the folder is ever deleted
const bare = (id) => (id.startsWith('r2:') ? id.slice(3).replace(/\.[a-z0-9]{2,4}$/i, '') : id);
export const ours = (id) => typeof id === 'string' && bare(id).startsWith(FOLDER + '/') && /\/hd_[A-Za-z0-9_-]+-[0-9a-f]{16}$/.test(bare(id));

function creds() {
  const m = /^cloudinary:\/\/(\d+):([^@]+)@(.+)$/.exec((process.env.CLOUDINARY_URL || '').trim());
  return m ? { key: m[1], secret: m[2], cloud: m[3] } : null;
}
export const cloudReady = () => !!creds();
export const storageReady = () => r2Ready() || cloudReady();
export const storeName = () => (r2Ready() ? 'Cloudflare R2' : 'Cloudinary');
export { r2Ready };

/** R2: a one-hour upload link for a finished video (the rendering PC sends the MP4 straight to R2). */
export function r2VideoUpload(jobId) {
  const key = `${FOLDER}/${jobId}-${randomBytes(8).toString('hex')}.mp4`;
  return { put: presign('PUT', key, { expires: 3600 }), url: r2Url(key), type: 'video/mp4' };
}
/** R2: a ten-minute upload link for a customer's song, for exactly this id ('r2:<key>'). */
export const SONG_EXT = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'audio/webm' };
export function r2SongUpload(id) {
  const key = id.slice(3), ext = key.split('.').pop();
  return { put: presign('PUT', key, { expires: 600 }), url: r2Url(key), type: SONG_EXT[ext] || 'application/octet-stream' };
}

/** A one-time signed upload for a customer's song: the browser sends the file straight to Cloudinary (not through
 *  Vercel, which limits request size). Only this exact id can be uploaded with it. */
export function signUpload(publicId) {
  const c = creds(); if (!c) throw new Error('CLOUDINARY_URL is not set in Vercel.');
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHash('sha1').update(`public_id=${publicId}&timestamp=${timestamp}${c.secret}`).digest('hex');
  return { url: `${process.env.CLOUDINARY_API_BASE || 'https://api.cloudinary.com'}/v1_1/${c.cloud}/video/upload`, api_key: c.key, timestamp, public_id: publicId, signature };
}
export const songId = (orderId) => `${FOLDER}/${orderId}-m-${randomBytes(8).toString('hex')}`;

async function api(path, { method = 'GET', timeout = 20000 } = {}) {
  const c = creds(); if (!c) throw new Error('CLOUDINARY_URL is not set in Vercel.');
  // CLOUDINARY_API_BASE is only set by the tests (a stand-in Cloudinary)
  const r = await fetch(`${process.env.CLOUDINARY_API_BASE || 'https://api.cloudinary.com'}/v1_1/${c.cloud}${path}`, { method, headers: { authorization: 'Basic ' + Buffer.from(`${c.key}:${c.secret}`).toString('base64') }, signal: AbortSignal.timeout(timeout) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || `Cloudinary answered ${r.status}`);
  return j;
}

/** The Cloudinary id of a video from its delivery link (…/video/upload/v123/quick-invite/hd/x.mp4 → quick-invite/hd/x). */
export function publicId(url) {
  const k = r2Key(url); if (k) return k.startsWith(FOLDER + '/') ? 'r2:' + k : null;
  const m = /\/video\/upload\/(?:[^/]*,[^/]*\/)?(?:v\d+\/)?(.+?)\.[a-z0-9]+(?:\?.*)?$/i.exec(String(url || ''));
  return m && m[1].startsWith(FOLDER + '/') ? m[1] : null;
}

/** Account usage: storage and the plan's credits (whatever this plan reports). */
export async function usage() {
  if (r2Ready()) { // the whole bucket (other apps' files too), against R2's free 10 GB
    const all = await r2List('', { maxPages: 30 });
    return { plan: 'Cloudflare R2', store: 'r2', storage: all.reduce((t, o) => t + o.bytes, 0), storageLimit: 10e9, partial: !!all.partial, at: new Date().toISOString() };
  }
  const u = await api('/usage');
  const credits = u.credits ? { used: u.credits.usage, limit: u.credits.limit, pct: u.credits.used_percent } : null;
  return { plan: u.plan || '', storage: u.storage?.usage ?? null, storageLimit: u.storage?.limit ?? null, bandwidth: u.bandwidth?.usage ?? null, credits, at: u.last_updated || null };
}

/** Every video in the HD folder: { id, bytes, seconds, created_at, url }. */
export async function listVideos() {
  const out = [];
  if (r2Ready()) for (const o of await r2List(FOLDER + '/')) out.push({ id: 'r2:' + o.key, bytes: o.bytes, seconds: null, created_at: o.created_at, url: r2Url(o.key) });
  if (cloudReady()) {
    try { out.push(...(await cloudList())); }
    catch (e) { if (!r2Ready()) throw e; } // Cloudinary over its plan: R2 still works
  }
  return out;
}
async function cloudList() {
  const out = []; let cursor = '';
  for (let page = 0; page < 20; page++) {
    const j = await api(`/resources/video/upload?prefix=${encodeURIComponent(FOLDER + '/')}&max_results=500${cursor ? '&next_cursor=' + cursor : ''}`);
    for (const r of j.resources || []) out.push({ id: r.public_id, bytes: r.bytes, seconds: r.duration ?? null, created_at: r.created_at, url: r.secure_url });
    if (!j.next_cursor) break; cursor = encodeURIComponent(j.next_cursor);
  }
  return out;
}

/** Deletes videos by id (only inside the HD folder) and marks the orders that pointed to them. Returns how many. */
export async function deleteVideos(ids, reason = 'deleted') {
  const ok = [...new Set(ids)].filter(ours);
  for (const id of ok.filter((x) => x.startsWith('r2:'))) await r2Delete(id.slice(3));
  const cl = ok.filter((x) => !x.startsWith('r2:'));
  for (let i = 0; i < cl.length; i += 100) {
    const part = cl.slice(i, i + 100);
    await api(`/resources/video/upload?${part.map((id) => 'public_ids[]=' + encodeURIComponent(id)).join('&')}&invalidate=true`, { method: 'DELETE' });
  }
  if (ok.length) {
    const rows = await q(`SELECT id, video_url FROM hd_jobs WHERE video_url IS NOT NULL AND video_deleted_at IS NULL`);
    const gone = rows.filter((r) => ok.includes(publicId(r.video_url))).map((r) => r.id);
    if (gone.length) await q(`UPDATE hd_jobs SET video_deleted_at = now(), video_deleted_why = $2 WHERE id = ANY($1)`, [gone, reason]);
  }
  return ok.length;
}

/** Deletes the video of one order (re-made order, replaced Playground render); quietly does nothing without the key. */
export async function deleteVideoOf(url, reason) {
  const id = publicId(url); if (!id || !(id.startsWith('r2:') ? r2Ready() : cloudReady())) return 0;
  try { return await deleteVideos([id], reason); } catch { return 0; }
}

/** The automatic clean-up; runs at most every 6 hours (or now, when forced). Returns what it deleted. */
export async function cleanup({ force = false } = {}) {
  if (!storageReady()) return { skipped: 'no key' };
  if (!force && process.env.HD_AUTO_CLEANUP === '0') return { skipped: 'off' }; // only the tests turn it off
  if (!force) {
    const last = await one(`SELECT value FROM studio_settings WHERE key = 'last_cleanup'`);
    if (last && Date.now() - new Date(last.value).getTime() < 6 * 3600_000) return { skipped: 'recent' };
  }
  await q(`INSERT INTO studio_settings (key, value) VALUES ('last_cleanup', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [new Date().toISOString()]);
  const del = { customer: [], playground: [], leftover: [] };
  // customer videos older than the keeping time
  for (const r of await q(`SELECT video_url FROM hd_jobs WHERE status = 'COMPLETED' AND source <> 'playground' AND video_url IS NOT NULL AND video_deleted_at IS NULL AND finished_at < now() - ($1 || ' days')::interval`, [String(KEEP_DAYS)]))
    { const id = publicId(r.video_url); if (id) del.customer.push(id); }
  // Playground: only the newest finished render of each composition
  for (const r of await q(`SELECT video_url FROM (SELECT video_url, row_number() OVER (PARTITION BY comp_id ORDER BY finished_at DESC) AS n FROM hd_jobs
      WHERE source = 'playground' AND status = 'COMPLETED' AND video_url IS NOT NULL AND video_deleted_at IS NULL) x WHERE n > 1`))
    { const id = publicId(r.video_url); if (id) del.playground.push(id); }
  // leftovers: files no order points to, a day old or more
  const linked = new Set([
    ...(await q(`SELECT video_url FROM hd_jobs WHERE video_url IS NOT NULL AND video_deleted_at IS NULL`)).map((r) => publicId(r.video_url)),
    // a customer's song is needed until the video is made
    ...(await q(`SELECT music_url FROM hd_jobs WHERE music_url IS NOT NULL AND status IN ('PENDING', 'PROCESSING')`)).map((r) => publicId(r.music_url)),
  ].filter(Boolean));
  // with R2 on, only R2 files are tidied this way: the Cloudinary copies of moved videos stay until the owner deletes them
  for (const v of await listVideos()) if (!(r2Ready() && !v.id.startsWith('r2:')) && !linked.has(v.id) && Date.now() - new Date(v.created_at).getTime() > 86400_000) del.leftover.push(v.id);
  await deleteVideos(del.customer, 'kept 30 days'); await deleteVideos(del.playground, 'a newer render replaced it'); await deleteVideos(del.leftover, 'not linked to an order');
  return { customer: del.customer.length, playground: del.playground.length, leftover: del.leftover.length };
}

/** Copies the videos (and waiting songs) that orders still link in Cloudinary to R2, then points the orders at the
 *  R2 copy. Nothing is deleted. Works for about `seconds`, then returns what is left (call again to go on). */
export async function moveToR2({ seconds = 45 } = {}) {
  if (!r2Ready()) throw new Error('R2 is not set up in Vercel.');
  const t0 = Date.now(), moved = [], failed = [];
  const rows = await q(`SELECT id, 'video_url' AS col, video_url AS url FROM hd_jobs WHERE video_url IS NOT NULL AND video_deleted_at IS NULL
    UNION ALL SELECT id, 'music_url', music_url FROM hd_jobs WHERE music_url IS NOT NULL AND status IN ('PENDING', 'PROCESSING')`);
  const todo = rows.filter((r) => { const id = publicId(r.url); return id && !id.startsWith('r2:'); });
  for (const r of todo) {
    if (Date.now() - t0 > seconds * 1000) break;
    try {
      const ext = (/\.([a-z0-9]{2,4})(?:\?.*)?$/i.exec(r.url) || [, 'mp4'])[1].toLowerCase();
      const key = `${publicId(r.url)}.${ext}`; // the same name as in Cloudinary
      const got = await fetch(r.url, { signal: AbortSignal.timeout(120000) });
      if (!got.ok) throw new Error(`Cloudinary answered ${got.status}`);
      const body = Buffer.from(await got.arrayBuffer());
      const put = await fetch(presign('PUT', key), { method: 'PUT', headers: { 'content-type': got.headers.get('content-type') || (r.col === 'music_url' ? SONG_EXT[ext] || 'audio/mpeg' : 'video/mp4') }, body, signal: AbortSignal.timeout(120000) });
      if (!put.ok) throw new Error(`R2 answered ${put.status}`);
      const url = r2Url(key);
      if (r.col === 'video_url') await q(`UPDATE hd_jobs SET video_url = $2 WHERE id = $1 AND video_url = $3`, [r.id, url, r.url]);
      else await q(`UPDATE hd_jobs SET music_url = $2, manifest = manifest || jsonb_build_object('musicUrl', $2::text) WHERE id = $1 AND music_url = $3`, [r.id, url, r.url]);
      moved.push({ order: r.id, bytes: body.length });
    } catch (e) { failed.push({ order: r.id, error: e.message }); }
  }
  return { moved: moved.length, bytes: moved.reduce((t, m) => t + m.bytes, 0), failed, left: todo.length - moved.length - failed.length };
}

/** Read-only: the whole account's files totalled by top folder and type (images, videos, other), largest first, with
 *  the biggest files. Used to see what fills the plan; nothing here deletes. */
export async function accountOverview() {
  const groups = new Map(), big = []; let files = 0, bytes = 0, partial = false;
  for (const type of ['image', 'video', 'raw']) {
    let cursor = '';
    for (let page = 0; page < 30; page++) {
      const j = await api(`/resources/${type}?max_results=500${cursor ? '&next_cursor=' + cursor : ''}`);
      for (const r of j.resources || []) {
        const top = r.public_id.includes('/') ? r.public_id.split('/')[0] : r.asset_folder?.split('/')[0] || '(no folder)';
        const k = `${top}|${type}`, g = groups.get(k) || { folder: top, type, files: 0, bytes: 0, newest: '', oldest: '9' };
        g.files++; g.bytes += r.bytes || 0; if (r.created_at > g.newest) g.newest = r.created_at; if (r.created_at < g.oldest) g.oldest = r.created_at;
        groups.set(k, g); files++; bytes += r.bytes || 0;
        big.push({ id: r.public_id, type, bytes: r.bytes || 0, created_at: r.created_at });
        if (big.length > 60) { big.sort((a, b) => b.bytes - a.bytes); big.length = 30; }
      }
      if (!j.next_cursor) break; cursor = encodeURIComponent(j.next_cursor);
      if (page === 29) partial = true;
    }
  }
  big.sort((a, b) => b.bytes - a.bytes);
  return { files, bytes, partial, groups: [...groups.values()].sort((a, b) => b.bytes - a.bytes), biggest: big.slice(0, 25) };
}

/** Deletes whole groups of files the owner approved (2026-12-07): the Quick Invitations app's videos older than N
 *  days ('invites/'), and Cloudinary's demo files ('samples/' and the loose demo images). Only these groups; dryRun
 *  counts without deleting. Returns { files, bytes, ids (first few) }. */
const PURGE = {
  'invites-videos': { type: 'video', prefix: 'invites/' },
  'samples': { types: ['image', 'video'], prefix: 'samples/' },
  'demo-loose': { type: 'image', prefix: '', loose: true }, // demo images Cloudinary puts at the top level of a new account
};
export async function purge(group, { olderThanDays = 0, dryRun = true } = {}) {
  const g = PURGE[group]; if (!g) throw new Error('Unknown group.');
  const cut = Date.now() - olderThanDays * 86400_000, chosen = [];
  for (const type of g.types || [g.type]) {
    let cursor = '';
    for (let page = 0; page < 30; page++) {
      const j = await api(`/resources/${type}/upload?max_results=500${g.prefix ? '&prefix=' + encodeURIComponent(g.prefix) : ''}${cursor ? '&next_cursor=' + cursor : ''}`);
      for (const r of j.resources || []) {
        if (g.loose && r.public_id.includes('/')) continue; // top-level files only
        if (g.prefix && !r.public_id.startsWith(g.prefix)) continue;
        if (olderThanDays && new Date(r.created_at).getTime() >= cut) continue;
        chosen.push({ type, id: r.public_id, bytes: r.bytes || 0 });
      }
      if (!j.next_cursor) break; cursor = encodeURIComponent(j.next_cursor);
    }
  }
  const bytes = chosen.reduce((t, r) => t + r.bytes, 0);
  if (!dryRun) for (const type of new Set(chosen.map((r) => r.type))) {
    const ids = chosen.filter((r) => r.type === type).map((r) => r.id);
    for (let i = 0; i < ids.length; i += 100) await api(`/resources/${type}/upload?${ids.slice(i, i + 100).map((id) => 'public_ids[]=' + encodeURIComponent(id)).join('&')}`, { method: 'DELETE', timeout: 60000 });
  }
  return { group, files: chosen.length, bytes, deleted: !dryRun, sample: chosen.slice(0, 8).map((r) => r.id) };
}

/** Read-only: length, size, resolution and bitrate of a few videos (to judge how much re-encoding would save). */
export async function videoInfo(ids) {
  const out = [];
  for (const id of ids.slice(0, 12)) {
    try { const r = await api(`/resources/video/upload/${id.split('/').map(encodeURIComponent).join('/')}`); out.push({ id, bytes: r.bytes, seconds: r.duration, w: r.width, h: r.height, kbps: r.bit_rate ? Math.round(r.bit_rate / 1000) : null, fps: r.frame_rate, codec: r.video?.codec, audio: r.audio?.codec || null }); }
    catch (e) { out.push({ id, error: e.message }); }
  }
  return out;
}
