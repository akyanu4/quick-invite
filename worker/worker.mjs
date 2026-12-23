// HD video worker for the rendering PC. Takes orders from the studio's API, renders them, uploads the MP4,
// and reports back. Runs alongside the Quick Invitations Python worker at lower priority, so that one always wins.
//
//   node worker.mjs            (reads worker/.env — see .env.example)
//   node worker.mjs --once     (take at most one order, then exit; for testing)
//
// With AUTO_UPDATE=1 in worker/.env it keeps itself up to date: between orders (never during one) it fetches the
// latest code, fast-forwards, rebuilds the studio and, if the worker's own files changed, restarts itself.
//
// Safety: only outbound HTTPS, no open ports; the API decides which PC owns a job; a job this PC stops working on
// (crash, power cut) goes back to the queue after 3 minutes without heartbeats.
//
// Staying up: the first process supervises the worker and starts it again after an update AND after any crash
// (waiting 10 s, then longer after repeated crashes, up to 5 minutes). Only one worker runs per folder (a lock file).
// worker/windows/ has the scripts that start it with Windows (see worker/README.md).

import { existsSync, mkdirSync, readFileSync, appendFileSync, statSync, copyFileSync, statfsSync, unlinkSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderChecked } from './render.mjs';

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
  storage: process.env.HD_STORAGE || 'r2', // r2 (falls back to Cloudinary when the Studio has no R2) or local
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
  autoUpdate: /^(1|true|yes|on)$/i.test(process.env.AUTO_UPDATE || ''),
  updateEvery: Math.max(5, +(process.env.HD_UPDATE_CHECK_MINUTES || 30)) * 60000,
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
/** R2: the API gives a one-hour upload link (the R2 keys stay in Vercel); { none } means R2 is not set up there. */
async function uploadR2(file, jobId) {
  const link = await api('upload-url', { id: jobId });
  if (link.conflict) throw Object.assign(new Error('This order is no longer assigned to this PC.'), { stopped: true });
  if (link.none) return null;
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(link.put, { method: 'PUT', headers: { 'content-type': link.type || 'video/mp4' }, body: readFileSync(file), signal: AbortSignal.timeout(600000) });
      if (!r.ok) throw new Error(`R2 upload failed (${r.status}): ${(await r.text().catch(() => '')).slice(0, 200)}`);
      return link.url;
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
    const r = await renderChecked(job.manifest, out,
      { chrome: C.chrome, ffmpeg: C.ffmpeg, ffprobe: C.ffprobe, hdTemplates: process.env.QI_TEMPLATES_DIR, shouldStop: () => current.stop || stopping, log: (m) => log('order', job.id, m) },
      (d, t) => { pct = Math.min(95, Math.floor((d / t) * 95)); });
    pct = 96; await beat();
    if (current.stop) throw Object.assign(new Error('Stopped'), { stopped: true });
    // R2 when the Studio has it set up; Cloudinary only as the fallback
    const url = C.storage === 'local' ? uploadLocal(out, job.id) : (await uploadR2(out, job.id)) || (await uploadCloudinary(out, job.id));
    const done = await api('complete', { id: job.id, video_url: url, seconds: r.probe.seconds });
    if (done.conflict) log('order', job.id, 'finished but no longer assigned to this PC; result discarded');
    else log('ready', job.id, `checked, ${r.probe.seconds.toFixed(1)} s video, ${(r.probe.bytes / 1048576).toFixed(1)} MB, made in ${((Date.now() - t0) / 1000).toFixed(0)} s`, url);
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

// ── self-update (opt-in) ──
const RESTART = 75; // exit code that asks the supervisor to start the new version
const STARTED = new Date().toISOString();
let VERSION = '';
/** git, found on PATH or in Git for Windows' usual folders (a window started from the Startup folder may not have it on PATH). */
function gitExe() {
  if (process.platform !== 'win32') return 'git';
  const dirs = [...(process.env.PATH || '').split(';'), process.env.ProgramFiles && join(process.env.ProgramFiles, 'Git', 'cmd'), process.env['ProgramFiles(x86)'] && join(process.env['ProgramFiles(x86)'], 'Git', 'cmd'),
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs', 'Git', 'cmd'), 'C:\\Program Files\\Git\\cmd'];
  for (const d of dirs) { if (!d) continue; const f = join(d.replace(/^"|"$/g, ''), 'git.exe'); if (existsSync(f)) return f; }
  return 'git';
}
const GIT = gitExe();
function codeVersion() { // the code's commit, shown on the admin page
  return new Promise((ok) => { const p = spawn(GIT, ['rev-parse', '--short', 'HEAD'], { cwd: join(here, '..'), windowsHide: true }); let o = ''; p.stdout.on('data', (d) => (o += d)); p.on('error', () => ok('')); p.on('close', () => ok(o.trim())); });
}
let nextUpdateCheck = 0;
function run(cmd, args, cwd) {
  return new Promise((res, rej) => {
    const win = process.platform === 'win32' && /\.cmd$/i.test(cmd);
    const p = spawn(cmd, args, { cwd, shell: win, windowsHide: true });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d));
    p.on('error', rej);
    p.on('close', (code) => { if (code === 0) return res(out); const lines = (err || out).trim().split(/\r?\n/); rej(new Error(`${cmd} ${args[0]} failed: ${(lines.find((l) => /error/i.test(l)) || lines.slice(-1)[0] || '').trim()}`)); });
  });
}
/** 'restart' when the worker should restart to run new code of its own, 'updated' when the studio was updated
 *  (orders may have arrived meanwhile: they are asked for at once), false otherwise. Never runs during an order. */
async function maybeUpdate() {
  if (!C.autoUpdate || current || Date.now() < nextUpdateCheck) return false;
  nextUpdateCheck = Date.now() + C.updateEvery;
  const root = join(here, '..');
  const git = (...a) => run(GIT, a, root);
  let head = null;
  try {
    if ((await git('status', '--porcelain', '--untracked-files=no')).trim()) { log('auto-update skipped: files in the code folder were changed by hand'); return false; }
    await git('fetch', '--quiet', 'origin');
    head = (await git('rev-parse', 'HEAD')).trim();
    const up = (await git('rev-parse', '@{u}')).trim();
    if (head === up) return false;
    const changed = (await git('diff', '--name-only', head, up)).split(/\r?\n/).filter(Boolean);
    await git('merge', '--ff-only', '--quiet', '@{u}');
    log(`auto-update: ${head.slice(0, 7)} -> ${up.slice(0, 7)} (${changed.length} files)`);
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    if (changed.some((f) => f === 'worker/package-lock.json' || f === 'worker/package.json')) await run(npm, ['ci', '--no-audit', '--no-fund'], join(root, 'worker'));
    const t0 = Date.now();
    try {
      await run(process.execPath, ['build.mjs'], root);
    } catch (e) { // keep making videos with the version that worked
      log('auto-update: the new version did not build; going back to', head.slice(0, 7), '-', e.message);
      await git('reset', '--keep', head); await run(process.execPath, ['build.mjs'], root).catch(() => {});
      nextUpdateCheck = Date.now() + 6 * C.updateEvery; return false;
    }
    const secs = Math.round((Date.now() - t0) / 1000);
    log(`auto-update: studio rebuilt in ${secs} s${secs > 120 ? ' (slow: was the PC asleep or very busy?)' : ''}`);
    return changed.some((f) => f.startsWith('worker/')) ? 'restart' : 'updated';
  } catch (e) {
    log('auto-update failed (still running the current version):', e.message);
    return false;
  }
}

// ── main loop ──
async function main() {
  if (!C.api) throw new Error('Set QI_API_URL in worker/.env (for example https://quick-invite.vercel.app).');
  if (C.secret.length < 24) throw new Error('Set WORKER_SECRET in worker/.env (the same long random value as in Vercel).');
  mkdirSync(C.out, { recursive: true });
  // lower priority than everything else on the PC, including the Quick Invitations worker; Chrome and FFmpeg inherit it
  try { os.setPriority(process.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
  VERSION = await codeVersion();
  log(`HD worker "${C.id}" taking orders from ${C.api} (storage: ${C.storage})${C.autoUpdate ? ', auto-update on' : ''}${VERSION ? ', version ' + VERSION : ''}`);
  let busyUntil = 0;
  while (!stopping) {
    if (freeGB(C.out) < C.minFreeGB) { log(`less than ${C.minFreeGB} GB free on disk; waiting`); await sleep(C.idlePoll); continue; }
    let job = null;
    try {
      job = (await api('claim', { info: { node: process.version, platform: process.platform, cpus: os.cpus().length, freeGB: +freeGB(C.out).toFixed(1), version: VERSION, started: STARTED, idleMinutes: Math.round(C.idlePoll / 60000) } })).job;
    } catch (e) {
      log('server not reachable:', e.message);
      if (once) throw e;
      await sleep(60000); continue;
    }
    if (job) { await doJob(job); busyUntil = Date.now() + 5 * 60000; if (once) break; continue; }
    if (once) { log('no orders waiting'); break; }
    const up = await maybeUpdate();
    if (up === 'restart') { log('restarting with the new version'); return RESTART; }
    if (up === 'updated') continue; // an update can take a while: ask for orders again straight away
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

// A crash in the worker: log it, hand its order back to the queue, end with code 1 (the supervisor starts it again).
async function crashed(what, e) {
  log(`worker crashed (${what}):`, e?.stack || e?.message || String(e));
  if (current) await api('fail', { id: current.id, error: 'The rendering PC had a problem; the video will be made again.', retry: true, released: true }, 1).catch(() => {});
  process.exit(1);
}

// One worker per folder: a second copy (started twice, or by Windows and by hand) leaves at once.
const LOCK = join(here, 'logs', 'worker.lock');
function takeLock() {
  mkdirSync(dirname(LOCK), { recursive: true });
  // the running supervisor refreshes the lock every minute: an old lock (power cut, crash) is ignored, even if Windows
  // has given its process number to another program since
  try { const pid = +readFileSync(LOCK, 'utf8'), fresh = Date.now() - statSync(LOCK).mtimeMs < 3 * 60_000; if (fresh && pid && pid !== process.pid) { process.kill(pid, 0); return false; } } catch { /* no lock, an old one, or its process is gone */ }
  writeFileSync(LOCK, String(process.pid));
  setInterval(() => { try { writeFileSync(LOCK, String(process.pid)); } catch {} }, 60_000).unref();
  return true;
}

// The first process only supervises: it runs the worker as a child and starts it again after a self-update or a crash.
// Ctrl+C reaches both; the child returns its order to the queue, then the supervisor exits with it.
if (process.env.QI_WORKER_CHILD === '1' || once) {
  process.on('unhandledRejection', (e) => crashed('unhandled promise', e));
  process.on('uncaughtException', (e) => crashed('exception', e));
  main().then((code) => process.exit(code || 0)).catch((e) => { log('worker stopped:', e.message); process.exit(1); });
} else if (!takeLock()) {
  log('another HD worker is already running from this folder; this one is not started');
  process.exit(3); // the start script stops here instead of trying again
} else {
  let ch = null, quitting = false, delay = 10_000, startedAt = 0;
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) {
    process.removeAllListeners(sig);
    process.on(sig, () => {
      quitting = true;
      if (!ch) return process.exit(0);
      // in a console Ctrl+C reaches the worker by itself; otherwise (a service stopping) pass the signal on.
      // Windows has no signals, so give the worker a few seconds to return its order before ending it.
      if (process.platform === 'win32') setTimeout(() => ch && ch.kill(), 5000); else ch.kill(sig);
    });
  }
  const release = () => { try { if (+readFileSync(LOCK, 'utf8') === process.pid) unlinkSync(LOCK); } catch {} };
  const start = () => {
    startedAt = Date.now();
    ch = spawn(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, QI_WORKER_CHILD: '1' } });
    ch.on('exit', (code) => {
      ch = null;
      if (quitting) { release(); return process.exit(code ?? 0); }
      if (code === RESTART) { delay = 10_000; return start(); }
      // any other end is a crash or a stop the worker didn't choose: start again, waiting longer after repeated crashes
      if (Date.now() - startedAt > 10 * 60_000) delay = 10_000; // it had been running fine: a fresh start
      log(`worker ended (code ${code}); starting it again in ${Math.round(delay / 1000)} s`);
      setTimeout(start, delay); delay = Math.min(delay * 2, 5 * 60_000);
    });
  };
  process.on('exit', release);
  start();
}
