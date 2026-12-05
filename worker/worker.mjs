// HD video worker for the rendering PC. Takes orders from the studio's API, renders them, uploads the MP4,
// and reports back. Runs alongside the Quick Invitations Python worker at lower priority, so that one always wins.
//
//   node worker.mjs            (reads worker/.env — see .env.example)
//   node worker.mjs --once     (take at most one order, then exit; for testing)
//
// Safety: only outbound HTTPS, no open ports; the API decides which PC owns a job; a job this PC stops working on
// (crash, power cut) goes back to the queue after 3 minutes without heartbeats.

import { existsSync, mkdirSync, readFileSync, appendFileSync, statSync, copyFileSync, statfsSync, unlinkSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderVideo } from './render.mjs';

const here = dirname(fileURLToPath(import.meta.url));

// ── settings ──
function loadEnv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
loadEnv(join(here, '.env'));
const C = {
  api: (process.env.QI_API_URL || '').replace(/\/+$/, ''),
  secret: process.env.WORKER_SECRET || '',
  id: process.env.WORKER_ID || os.hostname(),
  storage: process.env.HD_STORAGE || 'cloudinary',
  cloudinary: process.env.CLOUDINARY_URL || '',
  cloudFolder: (process.env.HD_CLOUDINARY_FOLDER || 'quick-invite/hd').replace(/^\/+|\/+$/g, ''),
  localDir: process.env.HD_LOCAL_DIR || join(here, 'local-videos'),
  localBase: (process.env.HD_LOCAL_BASE_URL || '').replace(/\/+$/, ''),
  busyPoll: +(process.env.HD_BUSY_POLL_SECONDS || 10) * 1000,
  idlePoll: +(process.env.HD_IDLE_POLL_SECONDS || 900) * 1000,
  minFreeGB: +(process.env.HD_MIN_FREE_GB || 5),
  chrome: process.env.CHROME_PATH || undefined,
  ffmpeg: process.env.FFMPEG_PATH || undefined,
  ffprobe: process.env.FFPROBE_PATH || undefined,
  out: process.env.HD_OUT_DIR || join(here, 'output'),
};
const once = process.argv.includes('--once');

// ── logging ──
mkdirSync(join(here, 'logs'), { recursive: true });
const logFile = join(here, 'logs', 'worker.log');
function log(...a) {
  const line = `${new Date().toISOString()} ${a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')}`;
  console.log(line);
  try {
    if (existsSync(logFile) && statSync(logFile).size > 5 * 1048576) { copyFileSync(logFile, logFile + '.1'); unlinkSync(logFile); }
    appendFileSync(logFile, line + '\n');
  } catch {}
}

// ── API ──
async function api(op, body, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(`${C.api}/api/hd-worker?op=${op}`, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${C.secret}` },
        body: JSON.stringify({ worker: C.id, ...body }), signal: AbortSignal.timeout(30000),
      });
      const j = await r.json().catch(() => ({}));
      if (r.status === 409) return { conflict: true, ...j };
      if (!r.ok) throw new Error(`API ${op} ${r.status}: ${j.error || r.statusText}`);
      return j;
    } catch (e) {
      if (i >= tries || /401|403/.test(String(e.message))) throw e;
      await sleep(2000 * i * i);
    }
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── storage ──
async function uploadCloudinary(file, jobId) {
  const m = /^cloudinary:\/\/(\d+):([^@]+)@(.+)$/.exec(C.cloudinary);
  if (!m) throw new Error('CLOUDINARY_URL is missing or not in the form cloudinary://key:secret@cloud');
  const [, key, secret, cloud] = m;
  // a random part in the name, so links cannot be guessed from the order number
  const publicId = `${C.cloudFolder}/${jobId}-${createHash('sha256').update(jobId + Math.random()).digest('hex').slice(0, 16)}`;
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHash('sha1').update(`public_id=${publicId}&timestamp=${timestamp}${secret}`).digest('hex');
  const form = new FormData();
  form.set('file', new Blob([readFileSync(file)], { type: 'video/mp4' }), 'video.mp4');
  form.set('api_key', key); form.set('timestamp', String(timestamp)); form.set('public_id', publicId); form.set('signature', signature);
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/video/upload`, { method: 'POST', body: form, signal: AbortSignal.timeout(300000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.secure_url) throw new Error(`Cloudinary upload failed (${r.status}): ${j.error?.message || r.statusText}`);
      return j.secure_url;
    } catch (e) {
      if (i >= 3) { e.retryable = true; throw e; }
      log('upload failed, trying again:', e.message);
      await sleep(5000 * i);
    }
  }
}
function uploadLocal(file, jobId) {
  mkdirSync(C.localDir, { recursive: true });
  const name = `${jobId}-${createHash('sha256').update(jobId + Math.random()).digest('hex').slice(0, 12)}.mp4`;
  copyFileSync(file, join(C.localDir, name));
  return `${C.localBase}/hd-videos/${name}`;
}

function freeGB(dir) {
  try { const s = statfsSync(dir); return (s.bavail * s.bsize) / 1e9; } catch { return Infinity; }
}

// ── one job ──
let current = null, stopping = false;
async function doJob(job) {
  const out = join(C.out, `${job.id}.mp4`);
  current = { id: job.id, stop: false };
  let lastBeat = Date.now(), pct = 0;
  const beat = async () => {
    lastBeat = Date.now();
    const r = await api('heartbeat', { id: job.id, progress: pct }, 2).catch((e) => { log('heartbeat failed:', e.message); return {}; });
    if (r.stop) { log('order', job.id, 'was taken away from this PC; stopping'); current.stop = true; }
  };
  const timer = setInterval(() => { if (Date.now() - lastBeat >= 25000) beat(); }, 5000);
  const t0 = Date.now();
  log('order', job.id, `attempt ${job.attempt}`, `${job.manifest.pages.length} page(s)`);
  try {
    const r = await renderVideo(job.manifest, out,
      { chrome: C.chrome, ffmpeg: C.ffmpeg, ffprobe: C.ffprobe, hdTemplates: process.env.QI_TEMPLATES_DIR, shouldStop: () => current.stop || stopping },
      (d, t) => { pct = Math.min(95, Math.floor((d / t) * 95)); });
    pct = 96; await beat();
    if (current.stop) throw Object.assign(new Error('Stopped'), { stopped: true });
    const url = C.storage === 'local' ? uploadLocal(out, job.id) : await uploadCloudinary(out, job.id);
    const done = await api('complete', { id: job.id, video_url: url, seconds: r.probe.seconds });
    if (done.conflict) log('order', job.id, 'finished but no longer assigned to this PC; result discarded');
    else log('ready', job.id, `${r.probe.seconds.toFixed(1)} s video, ${(r.probe.bytes / 1048576).toFixed(1)} MB, made in ${((Date.now() - t0) / 1000).toFixed(0)} s`, url);
  } catch (e) {
    if (stopping) return; // shutdown() already handed the order back
    if (e.stopped) { log('stopped', job.id); return; }
    const design = e.designProblem || /Unknown template|manifest has no pages/.test(e.message);
    const retry = !design; // network, upload, Chrome or FFmpeg trouble: let it try again (up to 3 times in total)
    log('FAILED', job.id, design ? '(design problem, not retried)' : '(will be retried)', e.message);
    await api('fail', { id: job.id, error: design ? e.message : 'The video could not be made this time; it will be tried again.', retry })
      .catch((x) => log('could not report the failure:', x.message));
  } finally {
    clearInterval(timer);
    rmSync(out, { force: true });
    current = null;
  }
}

// ── main loop ──
async function main() {
  if (!C.api) throw new Error('Set QI_API_URL in worker/.env (for example https://quick-invite.vercel.app).');
  if (C.secret.length < 24) throw new Error('Set WORKER_SECRET in worker/.env (the same long random value as in Vercel).');
  mkdirSync(C.out, { recursive: true });
  // lower priority than everything else on the PC, including the Quick Invitations worker; Chrome and FFmpeg inherit it
  try { os.setPriority(process.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
  log(`HD worker "${C.id}" taking orders from ${C.api} (storage: ${C.storage})`);
  let busyUntil = 0;
  while (!stopping) {
    if (freeGB(C.out) < C.minFreeGB) { log(`less than ${C.minFreeGB} GB free on disk; waiting`); await sleep(C.idlePoll); continue; }
    let job = null;
    try {
      job = (await api('claim', { info: { node: process.version, platform: process.platform, cpus: os.cpus().length, freeGB: +freeGB(C.out).toFixed(1) } })).job;
    } catch (e) {
      log('server not reachable:', e.message);
      if (once) throw e;
      await sleep(60000); continue;
    }
    if (job) { await doJob(job); busyUntil = Date.now() + 5 * 60000; if (once) break; continue; }
    if (once) { log('no orders waiting'); break; }
    // idle: ask rarely so the free database can sleep; ask often for 5 minutes after an order (more tend to follow)
    await sleep(Date.now() < busyUntil ? C.busyPoll : C.idlePoll);
  }
}

async function shutdown(sig) {
  if (stopping) return;
  stopping = true;
  log(`${sig}: stopping`);
  if (current) {
    const id = current.id;
    await api('fail', { id, error: 'The rendering PC was restarted; the video will be made again.', retry: true, released: true }, 1).catch(() => {});
    log('order', id, 'returned to the queue');
  }
  setTimeout(() => process.exit(0), 1500);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGBREAK', () => shutdown('SIGBREAK'));

main().then(() => process.exit(0)).catch((e) => { log('worker stopped:', e.message); process.exit(1); });
