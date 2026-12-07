// Makes the Quick Invitations app's finished videos smaller, in place, on the rendering PC (owner, 2026-12-07).
// Each video in invites/final/ is downloaded, re-encoded (H.264, quality-based, at most 1,600 kbps, AAC 128k: no visible
// difference, about a quarter of the size) and uploaded back under the SAME name with overwrite + CDN invalidation,
// so the app's links keep working. Safe by design:
//   - skips videos already at or below 2,200 kbps, and keeps the original when the new one isn't at least 30% smaller
//   - checks the new file's length matches before replacing anything
//   - after replacing, checks that the app's original link now serves the new file
//   - remembers what is done (logs/shrink-state.json): stop any time, run again to continue
// Costs: each download counts as Cloudinary bandwidth (about its size), once.
//
// Usage (from the worker folder; reads CLOUDINARY_URL from .env like the HD worker):
//   node tools/shrink-videos.mjs --dry-run            list what it would do, change nothing
//   node tools/shrink-videos.mjs --limit 50           shrink up to 50 videos, oldest first
//   node tools/shrink-videos.mjs --hours 6 --threads 2   stop after 6 hours; leave CPU for the HD worker
//   node tools/shrink-videos.mjs --restore invites/final/inv_xxx   put one original back (from the PC's copy)
//   node tools/shrink-videos.mjs --restore all                      put every original back
// Every original is kept on this PC first (logs/shrink-originals/), so nothing is lost: delete that folder only once
// you are happy with the smaller videos.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true; };
const DRY = !!arg('dry-run', false), LIMIT = +arg('limit', 1e9), HOURS = +arg('hours', 1e6), THREADS = String(arg('threads', '0'));
const PREFIX = arg('prefix', 'invites/final/'), MAXRATE = arg('maxrate', '1600k'), CRF = arg('crf', '22');
const SKIP_KBPS = +arg('skip-below-kbps', 2200), MIN_SAVING = 0.3;
// .env (KEY=value lines) for CLOUDINARY_URL
for (const f of [join(root, '.env'), join(root, '..', '.env')]) if (existsSync(f)) for (const line of readFileSync(f, 'utf8').split(/\r?\n/)) { const m = /^\s*([A-Z_]+)\s*=\s*(.*)\s*$/.exec(line); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, ''); }
const m = /^cloudinary:\/\/(\d+):([^@]+)@(.+)$/.exec((process.env.CLOUDINARY_URL || '').trim());
if (!m) { console.error('CLOUDINARY_URL is missing (worker/.env).'); process.exit(2); }
const [, KEY, SECRET, CLOUD] = m, API = process.env.CLOUDINARY_API_BASE || 'https://api.cloudinary.com';
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg', FFPROBE = process.env.FFPROBE_PATH || FFMPEG.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1');
const auth = 'Basic ' + Buffer.from(`${KEY}:${SECRET}`).toString('base64');
const stateFile = join(root, 'logs', 'shrink-state.json'); mkdirSync(dirname(stateFile), { recursive: true });
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : { done: {} };
const save = () => writeFileSync(stateFile, JSON.stringify(state, null, 1));
const keepDir = join(root, 'logs', 'shrink-originals'); mkdirSync(keepDir, { recursive: true });
const keptFile = (id) => join(keepDir, id.replace(/[^A-Za-z0-9_-]+/g, '_') + '.mp4');
const log = (...a) => { const s = `${new Date().toISOString()} ${a.join(' ')}`; console.log(s); try { writeFileSync(join(root, 'logs', 'shrink.log'), s + '\n', { flag: 'a' }); } catch {} };
const run = (cmd, args) => new Promise((ok, no) => { const p = spawn(cmd, args, { windowsHide: true }); let out = '', err = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d)); p.on('error', no); p.on('close', (c) => (c === 0 ? ok(out) : no(new Error(err.slice(-400) || `${cmd} ended with ${c}`)))); });
const probe = async (f) => { const j = JSON.parse(await run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration,bit_rate', '-of', 'json', f])); return { seconds: +j.format.duration, kbps: Math.round(+j.format.bit_rate / 1000) }; };

async function list() {
  const out = []; let cursor = '';
  for (let page = 0; page < 40; page++) {
    const r = await fetch(`${API}/v1_1/${CLOUD}/resources/video/upload?prefix=${encodeURIComponent(PREFIX)}&max_results=500${cursor ? '&next_cursor=' + cursor : ''}`, { headers: { authorization: auth } });
    const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || `list: ${r.status}`);
    out.push(...(j.resources || [])); if (!j.next_cursor) break; cursor = encodeURIComponent(j.next_cursor);
  }
  return out.sort((a, b) => a.created_at.localeCompare(b.created_at)); // oldest first
}
async function upload(file, publicId) {
  const timestamp = Math.floor(Date.now() / 1000), params = { invalidate: 'true', overwrite: 'true', public_id: publicId, timestamp: String(timestamp) };
  const toSign = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  const form = new FormData();
  for (const [k, v] of Object.entries(params)) form.set(k, v);
  form.set('api_key', KEY); form.set('signature', createHash('sha1').update(toSign + SECRET).digest('hex'));
  form.set('file', new Blob([readFileSync(file)], { type: 'video/mp4' }), 'video.mp4');
  const r = await fetch(`${API}/v1_1/${CLOUD}/video/upload`, { method: 'POST', body: form, signal: AbortSignal.timeout(600000) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || `upload: ${r.status}`); return j;
}

// put originals back from the PC's copies
const RESTORE = arg('restore', null);
if (RESTORE) {
  const ids = RESTORE === 'all' ? Object.keys(state.done).filter((id) => state.done[id].to) : [RESTORE];
  for (const id of ids) {
    const f = keptFile(id);
    if (!existsSync(f)) { log(`no saved original for ${id}`); continue; }
    try { const up = await upload(f, id); delete state.done[id]; save(); log(`restored ${id} (${(up.bytes / 1048576).toFixed(1)} MB)`); }
    catch (e) { log(`could not restore ${id}: ${e.message}`); }
  }
  process.exit(0);
}

const started = Date.now(), all = await list(), todo = all.filter((r) => !state.done[r.public_id]);
log(`${all.length} videos in ${PREFIX}; ${todo.length} not looked at yet${DRY ? ' (dry run: nothing is changed)' : ''}`);
let shrunk = 0, saved = 0, looked = 0;
for (const r of todo) {
  if (looked >= LIMIT || Date.now() - started > HOURS * 3600_000) { log('stopping here (limit or time); run again to continue'); break; }
  looked++;
  const work = join(tmpdir(), 'qi-shrink'); mkdirSync(work, { recursive: true });
  const src = join(work, 'in.mp4'), dst = join(work, 'out.mp4');
  try {
    if (DRY) { log(`would look at ${r.public_id} (${(r.bytes / 1048576).toFixed(1)} MB, ${r.created_at.slice(0, 10)})`); continue; }
    const res = await fetch(r.secure_url); if (!res.ok) throw new Error(`download ${res.status}`);
    writeFileSync(src, Buffer.from(await res.arrayBuffer()));
    const a = await probe(src);
    if (a.kbps <= SKIP_KBPS) { state.done[r.public_id] = { skipped: `already ${a.kbps} kbps` }; save(); log(`skip ${r.public_id}: already ${a.kbps} kbps`); continue; }
    await run(FFMPEG, ['-v', 'error', '-y', '-i', src, '-map', '0:v:0', '-map', '0:a?', '-c:v', 'libx264', '-preset', 'medium', '-crf', CRF, '-maxrate', MAXRATE, '-bufsize', `${parseInt(MAXRATE) * 2}k`,
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', ...(THREADS !== '0' ? ['-threads', THREADS] : []), dst]);
    const b = await probe(dst), nb = statSync(dst).size;
    if (Math.abs(b.seconds - a.seconds) > 0.25) throw new Error(`length changed (${a.seconds.toFixed(2)} → ${b.seconds.toFixed(2)} s): original kept`);
    if (nb > r.bytes * (1 - MIN_SAVING)) { state.done[r.public_id] = { skipped: 'saving under 30%' }; save(); log(`keep ${r.public_id}: only ${Math.round((1 - nb / r.bytes) * 100)}% smaller`); continue; }
    writeFileSync(keptFile(r.public_id), readFileSync(src)); // the original stays on this PC: --restore puts it back
    const up = await upload(dst, r.public_id);
    // the app's own link (with the old version number) must now serve the new file
    const head = await fetch(r.secure_url, { method: 'HEAD' }).catch(() => null), served = +head?.headers.get('content-length') || 0;
    state.done[r.public_id] = { from: r.bytes, to: up.bytes, kbps: [a.kbps, b.kbps], at: new Date().toISOString(), oldLinkServesNew: served === up.bytes };
    save(); shrunk++; saved += r.bytes - up.bytes;
    log(`shrunk ${r.public_id}: ${(r.bytes / 1048576).toFixed(1)} → ${(up.bytes / 1048576).toFixed(1)} MB (${a.kbps} → ${b.kbps} kbps)${served === up.bytes ? '' : ' · note: the old link still served the old size (CDN), it updates shortly'}`);
  } catch (e) { log(`error on ${r.public_id}: ${e.message} (left as it was)`); }
  finally { for (const f of [src, dst]) rmSync(f, { force: true }); }
}
log(`done: ${shrunk} videos smaller, ${(saved / 1073741824).toFixed(2)} GB saved this run`);
