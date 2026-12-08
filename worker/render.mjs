// Renders a Quick Invite Studio design to an HD MP4 (H.264 1080×1920 30 fps, AAC, yuv420p, faststart).
//
// How: opens the built studio (../dist) in headless Chrome with ?render=1, which draws the SAME frames as the
// editor preview one at a time on a fixed clock; each frame is piped into FFmpeg. Nothing is recorded in real time.
//
// CLI:
//   node render.mjs --manifest design.json --out invite.mp4
//   node render.mjs --sample royal_nizami --event wedding --format story --out sample.mp4   (sample wording)
// Testing: --profile (where the time goes) --max-frames 150 (short run) --gpu (let Chrome use the graphics chip)
// Options: --dist <dir> --chrome <path> --ffmpeg <path> --crf 20 --maxrate 3.5M --preset medium --quality 0.95 --force
// --maxrate keeps a ~35 s video near 15 MB so WhatsApp sends it without re-compressing much.
//
// The browser recording in the studio (Video → Record) is a separate option and is not changed by this.

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, createReadStream, utimesSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav' };

/**
 * Chrome seeks slowly in normal MP4s (it decodes from the previous keyframe every time). For rendering, each
 * library video is converted once into a copy where every frame is a keyframe, kept in worker/cache/.
 * The studio still asks for media/bg/x.mp4; the local server hands it the fast copy.
 */
async function seekableCopies(dist, srcs, ffmpeg, cacheDir, hdDir) {
  const map = new Map();
  mkdirSync(cacheDir, { recursive: true });
  let trims = {};
  try { trims = JSON.parse(readFileSync(join(dist, 'media', 'qi', 'bg-trims.json'), 'utf8')); } catch {}
  for (const src of srcs) {
    const rel = src.slice(4).replace(/\\/g, '/');
    let file = normalize(join(dist, 'media', rel));
    if (!file.startsWith(join(dist, 'media') + sep) || !existsSync(file)) continue;
    // story backgrounds: the site has 540x960 phone copies; HD uses the 1080x1920 original on this PC, cut the same way
    let cut = null, hd = false;
    const m = /^qi\/bg\/([\w-]+)\.mp4$/.exec(rel);
    if (m && trims[m[1]] && hdDir) {
      const orig = join(hdDir, m[1], 'background.mp4');
      if (existsSync(orig)) { file = orig; cut = trims[m[1]]; hd = true; }
    }
    // our own painted designs ship their full-size copy with the site (media/qi/bg-hd), same timeline as the preview
    const own = m && normalize(join(dist, 'media', 'qi', 'bg-hd', m[1] + '.mp4'));
    if (!hd && own && existsSync(own)) { file = own; hd = true; }
    const st = statSync(file);
    const key = createHash('sha1').update(`${rel}|${file}|${st.size}|${st.mtimeMs}|${cut}`).digest('hex').slice(0, 16);
    const out = join(cacheDir, `${key}.mp4`);
    if (!existsSync(out)) {
      const tmp = out + '.part.mp4';
      const range = cut ? ['-ss', String(cut[0]), '-to', String(cut[1])] : [];
      // a keyframe every few frames: quick to step through frame by frame, and much smaller than all keyframes
      await run(ffmpeg, ['-y', '-v', 'error', ...range, '-i', file, '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', hd ? '17' : '14', '-g', hd ? '4' : '1', '-pix_fmt', 'yuv420p', tmp]);
      renameSync(tmp, out);
    } else {
      try { const now = new Date(); utimesSync(out, now, now); } catch {} // last used: the cache keeps what is used most recently
    }
    map.set('/media/' + rel, out);
  }
  pruneCache(cacheDir, new Set(map.values()));
  return map;
}

/**
 * Keeps worker/cache under HD_CACHE_GB (default 6 GB): the copies used longest ago go first; the ones this
 * order needs are never removed. Half-written leftovers of an interrupted conversion are cleared after an hour.
 */
function pruneCache(cacheDir, keep) {
  const limit = Math.max(1, +(process.env.HD_CACHE_GB || 6)) * 1024 ** 3;
  let files = [];
  try {
    for (const f of readdirSync(cacheDir)) {
      const p = join(cacheDir, f), st = statSync(p);
      if (f.endsWith('.part.mp4')) { if (Date.now() - st.mtimeMs > 3600e3) try { unlinkSync(p); } catch {} continue; }
      if (f.endsWith('.mp4')) files.push({ p, size: st.size, t: st.mtimeMs });
    }
  } catch { return; }
  let total = files.reduce((a, f) => a + f.size, 0);
  for (const f of files.sort((a, b) => a.t - b.t)) {
    if (total <= limit) break;
    if (keep.has(f.p)) continue;
    try { unlinkSync(f.p); total -= f.size; } catch {}
  }
}

/** Where the Quick Invitations worker keeps its full-size backgrounds (story HD renders use them). */
function hdTemplatesDir(given) {
  for (const d of [given, process.env.QI_TEMPLATES_DIR, 'C:\\invite_worker\\templates']) if (d && existsSync(d)) return d;
  return null;
}

function libVideos(manifest) {
  const set = new Set();
  for (const p of manifest.pages || []) for (const m of Object.values(p.media || {})) if (m.kind === 'video' && typeof m.src === 'string' && m.src.startsWith('lib:')) set.add(m.src);
  return [...set];
}

/** Serves the built studio on 127.0.0.1 only. Supports Range requests, which Chrome needs to seek in videos. */
function serveDir(root, swap = new Map()) {
  root = resolve(root);
  const server = createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = swap.get(p) || normalize(join(root, p));
    if ((!swap.has(p) && !file.startsWith(root + sep)) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); return res.end(); }
    const size = statSync(file).size, type = TYPES[extname(file).toLowerCase()] || 'application/octet-stream';
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (m) {
      const start = m[1] ? +m[1] : 0, end = m[2] ? Math.min(+m[2], size - 1) : size - 1;
      res.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 });
      return createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': size });
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, url: `http://127.0.0.1:${server.address().port}/` })));
}

function findChrome(given) {
  const list = [given, process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Google\\Chrome\\Application\\chrome.exe'),
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  const hit = list.find((p) => p && existsSync(p));
  if (!hit) throw new Error('Chrome or Edge was not found. Install Google Chrome or pass --chrome "C:\\path\\to\\chrome.exe".');
  return hit;
}

/**
 * Finds ffmpeg/ffprobe the same way the Quick Invitations worker's setup does, so nothing has to be added to PATH:
 * FFMPEG_PATH / FFMPEG_DIR, FFMPEG_DIR in C:\\invite_worker\\.env, its tools\\ffmpeg copy, PATH, winget and common folders.
 */
export function findTool(name, given) {
  const exe = process.platform === 'win32' ? name + '.exe' : name;
  const tryDir = (d) => (d && existsSync(join(d, exe)) ? join(d, exe) : null);
  if (given && existsSync(given)) return given;
  const envDir = process.env.FFMPEG_DIR || readEnvValue(join(here, '.env'), 'FFMPEG_DIR') || readEnvValue('C:\\invite_worker\\.env', 'FFMPEG_DIR');
  const found = tryDir(envDir) || findIn('C:\\invite_worker\\tools\\ffmpeg', exe, 4);
  if (found) return found;
  for (const d of (process.env.PATH || '').split(process.platform === 'win32' ? ';' : ':')) { const f = tryDir(d.replace(/^"|"$/g, '')); if (f) return f; }
  const roots = [process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Microsoft\\WinGet\\Links'), process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Microsoft\\WinGet\\Packages'),
    process.env.ProgramFiles && join(process.env.ProgramFiles, 'WinGet\\Packages'), 'C:\\ffmpeg', process.env.ProgramFiles && join(process.env.ProgramFiles, 'ffmpeg'), 'C:\\ProgramData\\chocolatey\\bin'];
  for (const r of roots) { const f = findIn(r, exe, 5); if (f) return f; }
  return null;
}
function readEnvValue(file, key) {
  try { const m = new RegExp(`^\\s*${key}\\s*=\\s*(.+?)\\s*$`, 'm').exec(readFileSync(file, 'utf8')); return m ? m[1].replace(/^["']|["']$/g, '') : null; } catch { return null; }
}
function findIn(dir, exe, depth) {
  if (!dir || depth < 0 || !existsSync(dir)) return null;
  let list; try { list = readdirSync(dir, { withFileTypes: true }); } catch { return null; }
  const hit = list.find((e) => e.name.toLowerCase() === exe.toLowerCase() && (e.isFile() || e.isSymbolicLink()));
  if (hit) return join(dir, hit.name);
  for (const e of list) if (e.isDirectory()) { const f = findIn(join(dir, e.name), exe, depth - 1); if (f) return f; }
  return null;
}

function run(cmd, args) {
  return new Promise((ok, fail) => {
    const p = spawn(cmd, args, { windowsHide: true });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d));
    p.on('error', fail);
    p.on('close', (code) => (code === 0 ? ok(out) : fail(new Error(`${cmd} exited with ${code}: ${err.slice(-1500)}`))));
  });
}

/** Checks the finished file is what WhatsApp needs. Throws with the reason if not. */
export async function probeVideo(file, want, ffprobe = 'ffprobe') {
  const j = JSON.parse(await run(ffprobe, ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', file]));
  const v = j.streams.find((s) => s.codec_type === 'video'), a = j.streams.find((s) => s.codec_type === 'audio');
  const dur = +j.format.duration, problems = [];
  if (!v || v.codec_name !== 'h264') problems.push(`video codec is ${v?.codec_name}, not h264`);
  if (v && (v.width !== want.width || v.height !== want.height)) problems.push(`size is ${v.width}×${v.height}, not ${want.width}×${want.height}`);
  if (v && v.pix_fmt !== 'yuv420p') problems.push(`pixel format is ${v.pix_fmt}, not yuv420p`);
  if (want.audio && (!a || a.codec_name !== 'aac')) problems.push('no AAC audio track');
  if (Math.abs(dur - want.seconds) > 0.35) problems.push(`length is ${dur.toFixed(2)} s, expected ${want.seconds.toFixed(2)} s`);
  if (problems.length) throw new Error('The rendered video failed its checks: ' + problems.join('; '));
  return { seconds: dur, width: v.width, height: v.height, codec: v.codec_name, pix_fmt: v.pix_fmt, audio: a?.codec_name || null, bytes: +j.format.size };
}

/**
 * Looks at the finished MP4: black stretches (outside the opening fade-in) and a frozen picture on pages whose
 * background should be moving (a video or film). Still pages are meant to hold still, so they are not checked.
 * Returns { ok, problems: [..] }.
 */
export async function qcVideo(file, spans = [], ffmpeg = 'ffmpeg') {
  const err = await new Promise((ok, fail) => {
    const p = spawn(ffmpeg, ['-hide_banner', '-nostats', '-i', file, '-vf', 'blackdetect=d=0.25:pix_th=0.06,freezedetect=n=-55dB:d=1.2', '-an', '-f', 'null', '-'], { windowsHide: true });
    let e = ''; p.stderr.on('data', (d) => (e += d)); p.on('error', fail); p.on('close', () => ok(e));
  });
  const problems = [];
  for (const m of err.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)) {
    const a = +m[1], b = +m[2];
    if (b <= 1.5) continue; // the opening fade-in
    problems.push(`black picture from ${a.toFixed(1)} s to ${b.toFixed(1)} s`);
  }
  const fs = [...err.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => +m[1]), fe = [...err.matchAll(/freeze_end: ([\d.]+)/g)].map((m) => +m[1]);
  fs.forEach((a, i) => {
    const b = fe[i] ?? Infinity;
    for (const s of spans) {
      if (!s.moving) continue;
      const x0 = Math.max(a, s.start + 0.6), x1 = Math.min(b, s.start + s.dur - 0.6); // a page's own edges may hold
      if (x1 - x0 >= 1.2) { problems.push(`the moving picture stops from ${x0.toFixed(1)} s to ${x1.toFixed(1)} s`); break; }
    }
  });
  return { ok: !problems.length, problems };
}

/**
 * Renders, then checks the MP4 (qcVideo). A failed check renders once more straight away; if it fails again the
 * error is marked so the worker hands the order back for another try.
 */
export async function renderChecked(manifest, outFile, opts = {}, onProgress = () => {}) {
  for (let attempt = 1; ; attempt++) {
    const r = await renderVideo(manifest, outFile, opts, onProgress);
    const qc = await qcVideo(outFile, r.spans, findTool('ffmpeg', opts.ffmpeg) || 'ffmpeg'); // the same ffmpeg the render found, not just PATH
    r.qc = qc;
    if (qc.ok || opts.noQc) return r;
    if (attempt >= 2) throw Object.assign(new Error('The finished video failed its check: ' + qc.problems.join('; ')), { qcFailed: true, qc });
    if (opts.log) opts.log('video check failed (' + qc.problems.join('; ') + '); rendering again');
  }
}

/**
 * Renders one design. manifest = { pages: [scene…], mode: 'story'|'reveal', pace, music: 'pad'|'none'|'file', musicUrl? }
 * or { sample: { template, event, format, urdu } } for sample wording. onProgress(done, total) is called as frames finish.
 */
export async function renderVideo(manifest, outFile, opts = {}, onProgress = () => {}) {
  const dist = resolve(opts.dist || join(here, '..', 'dist'));
  if (!existsSync(join(dist, 'index.html'))) throw new Error(`Built studio not found in ${dist}. Run "npm run build" in the studio folder first.`);
  const ffmpeg = findTool('ffmpeg', opts.ffmpeg), ffprobe = findTool('ffprobe', opts.ffprobe);
  if (!ffmpeg || !ffprobe) throw new Error('FFmpeg was not found. Install it with:  winget install Gyan.FFmpeg  (then open a new window), or set FFMPEG_DIR=C:\\path\\to\\ffmpeg\\bin in worker\\.env.');
  const crf = String(opts.crf ?? 20), preset = opts.preset || 'medium', maxrate = opts.maxrate || '3.5M', quality = +(opts.quality ?? 0.95);
  const work = mkdtempSync(join(tmpdir(), 'qi-render-'));
  const swap = new Map();
  const { server, url } = await serveDir(dist, swap);
  const gpuArgs = opts.gpu ? ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-accelerated-2d-canvas', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] : [];
  const browser = await chromium.launch({ executablePath: findChrome(opts.chrome), args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-gpu-vsync', ...gpuArgs] });
  const t0 = Date.now();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(url + 'index.html?render=1', { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.QI_RENDER_READY === true, null, { timeout: 30000 });

    if (manifest.sample) manifest = { ...manifest, pages: await page.evaluate(buildSample, manifest.sample) };
    const hdDir = hdTemplatesDir(opts.hdTemplates);
    for (const [k, v] of await seekableCopies(dist, libVideos(manifest), ffmpeg, opts.cache || join(here, 'cache'), hdDir)) swap.set(k, v);
    const info = await page.evaluate((m) => window.QI_RENDER.load(m), manifest);
    const fullSeconds = info.seconds;
    if (opts.maxFrames && +opts.maxFrames < info.frames) { info.frames = +opts.maxFrames; info.seconds = info.frames / info.fps; }
    const prof = { inPage: 0, roundTrip: 0, ffWait: 0, frames: 0 };
    if (!info.ok && !opts.force) { const e = new Error('The design has problems that must be fixed first:\n- ' + info.critical.join('\n- ')); e.designProblem = true; throw e; }
    const audio = manifest.music === 'none' ? null : await page.evaluate(() => window.QI_RENDER.audio());
    const wav = audio ? join(work, 'music.wav') : null;
    if (audio) writeFileSync(wav, Buffer.from(audio, 'base64'));

    const args = ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(info.fps), '-c:v', 'mjpeg', '-i', 'pipe:0'];
    if (wav) args.push('-i', wav);
    // Canvas frames arrive as full-range JPEG (BT.601). Convert to standard limited-range BT.709 video and tag it, so every
    // FFmpeg version writes yuv420p (not yuvj420p) and phones/WhatsApp show the same colours as the editor.
    args.push('-vf', 'scale=in_range=full:out_range=limited:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
      '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709');
    // long videos (stories run 80-100 s) get a lower cap so the file stays near 15 MB, which WhatsApp sends well
    const capK = Math.max(900, Math.min(parseInt(maxrate) * (/M$/i.test(maxrate) ? 1000 : 1), Math.floor((15 * 8192) / Math.max(1, info.seconds)) - 170));
    args.push('-c:v', 'libx264', '-preset', preset, '-crf', crf, '-maxrate', `${capK}k`, '-bufsize', `${capK * 2}k`, '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-r', String(info.fps));
    if (wav) args.push('-c:a', 'aac', '-b:a', '160k', '-ar', '48000');
    args.push('-t', info.seconds.toFixed(3), '-movflags', '+faststart', outFile);
    const ff = spawn(ffmpeg, args, { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
    let ffErr = '';
    ff.stderr.on('data', (d) => (ffErr += d));
    let ffFailed = null;
    const ffDone = new Promise((ok, fail) => { ff.on('error', fail); ff.on('close', (c) => (c === 0 ? ok() : fail(new Error('FFmpeg failed: ' + ffErr.slice(-1500))))); });
    ffDone.catch((e) => { ffFailed = e; });
    ff.stdin.on('error', () => {}); // FFmpeg closed its input early; the reason comes from ffDone

    for (let i = 0; i < info.frames; i++) {
      const t1 = performance.now();
      const [b64, tPage] = await page.evaluate(async ([n, q]) => { const t = performance.now(); const b = await window.QI_RENDER.frame(n, q); return [b, performance.now() - t]; }, [i, quality]);
      const t2 = performance.now();
      if (ffFailed) throw ffFailed;
      if (!ff.stdin.write(Buffer.from(b64, 'base64'))) await new Promise((ok) => { ff.stdin.once('drain', ok); ffDone.catch(ok); });
      prof.inPage += tPage; prof.roundTrip += t2 - t1; prof.ffWait += performance.now() - t2; prof.frames++;
      onProgress(i + 1, info.frames);
      if (opts.shouldStop && opts.shouldStop()) { ff.kill(); const e = new Error('Stopped'); e.stopped = true; throw e; }
    }
    ff.stdin.end();
    const tEnd = performance.now();
    await ffDone;
    prof.ffTail = performance.now() - tEnd;
    if (opts.profile) {
      // how long the JPEG step alone takes, and whether Chrome draws with the graphics chip or in software
      prof.jpeg = await page.evaluate(async (q) => { const c = document.querySelector('#render-canvas'); const t = performance.now(); for (let k = 0; k < 5; k++) c.toDataURL('image/jpeg', q); return (performance.now() - t) / 5; }, quality);
      prof.gpu = await page.evaluate(() => { try { const g = document.createElement('canvas').getContext('webgl'); const x = g && g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : (g ? 'WebGL without renderer info' : 'no WebGL'); } catch (e) { return 'unknown'; } });
    }
    if (errors.length) throw new Error('The studio page reported errors: ' + errors.join(' | '));
    const probe = await probeVideo(outFile, { width: info.width, height: info.height, seconds: info.seconds, audio: !!wav }, ffprobe);
    return { ...info, fullSeconds, probe, prof, renderSeconds: (Date.now() - t0) / 1000 };
  } finally {
    await browser.close().catch(() => {});
    server.close();
    rmSync(work, { recursive: true, force: true });
  }
}

/** Runs inside the page: a design with the template's sample wording (for tests and benchmarks). */
async function buildSample({ template, event, format, urdu, video, story }) {
  const Q = window.QI;
  await Q.STORIES.ready;
  if (story) return Q.storyPages(template).map((p) => JSON.parse(JSON.stringify(p, (k, v) => (k.startsWith('_') ? undefined : v))));
  const s = Q.makeScene(event || 'wedding', template, format || 'story');
  if (urdu) {
    const el = Q.newTextEl('note', 'آپ کی تشریف آوری ہمارے لئے باعثِ مسرت ہوگی');
    s.elements.push(el);
  }
  if (video) {
    const id = 'md_sample';
    s.media = { [id]: { kind: 'video', src: 'lib:' + video.file, name: video.name, w: video.w, h: video.h, text: video.text, tone: video.tone } };
    s.bg = { ...s.bg, kind: 'video', media: id, dim: video.text ? (video.tone === 'dark' ? 0.12 : 0) : 0.25, frame: !video.text };
  }
  return [JSON.parse(JSON.stringify(s, (k, v) => (k.startsWith('_') ? undefined : v)))];
}

// ── command line ──
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const a = process.argv.slice(2), opt = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); opt[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true; }
  if (!opt.out || (!opt.manifest && !opt.sample)) {
    console.log('Usage: node render.mjs --manifest design.json --out invite.mp4\n       node render.mjs --sample qs_il_story_family --story --out story.mp4   (an animated story with sample wording)\n       node render.mjs --sample <templateId> [--event wedding] [--format story] [--urdu] [--video bg/anim_doves_roses.mp4] --out sample.mp4');
    process.exit(2);
  }
  let manifest;
  if (opt.manifest) manifest = JSON.parse(readFileSync(opt.manifest, 'utf8'));
  else {
    let video = null;
    if (opt.video) {
      const lib = JSON.parse(readFileSync(join(resolve(opt.dist || join(here, '..', 'dist')), 'media', 'library.json'), 'utf8'));
      video = lib.items.find((x) => x.file === opt.video);
      if (!video) { console.error('Not in media/library.json:', opt.video); process.exit(2); }
    }
    manifest = { sample: { template: opt.sample, event: opt.event, format: opt.format, urdu: !!opt.urdu, video, story: !!opt.story }, mode: opt.mode || 'story', music: opt.music || 'pad' };
  }
  let last = 0;
  renderChecked(manifest, resolve(opt.out), { ...opt, noQc: !!opt['no-qc'], log: (m) => console.log('  ' + m), force: !!opt.force, gpu: !!opt.gpu, profile: !!opt.profile, maxFrames: opt['max-frames'], hdTemplates: opt['hd-templates'] }, (d, t) => {
    const pct = Math.floor((d / t) * 100);
    if (pct >= last + 10 || d === t) { last = pct; process.stdout.write(`  ${pct}% (${d}/${t} frames)\n`); }
  }).then((r) => {
    console.log(`Done: ${opt.out}\n  ${r.probe.width}×${r.probe.height} ${r.probe.codec} ${r.probe.pix_fmt}, audio ${r.probe.audio || 'none'}, ${r.probe.seconds.toFixed(2)} s, ${(r.probe.bytes / 1048576).toFixed(1)} MB`);
    console.log(`  rendered in ${r.renderSeconds.toFixed(0)} s (${(r.frames / r.renderSeconds).toFixed(1)} frames/s)`);
    console.log(`  scenes: ${r.scenes.map((s) => `${s.name} ${s.seconds}s (score ${s.score})`).join(', ')}`);
    console.log(`  video check: ${r.qc ? (r.qc.ok ? 'passed (no black stretches, moving pictures keep moving)' : 'FAILED: ' + r.qc.problems.join('; ')) : 'skipped'}`);
    if (r.warnings.length) console.log('  warnings:\n   - ' + r.warnings.join('\n   - '));
    if (r.fontsMissing.length) console.log('  fonts not available:', r.fontsMissing.join(', '));
    if (opt.profile) {
      const p = r.prof, n = p.frames || 1, ms = (x) => (x / n).toFixed(0).padStart(4) + ' ms';
      console.log('\n  Where the time goes, per frame:');
      console.log(`    drawing + JPEG in Chrome     ${ms(p.inPage)}   (JPEG alone ~${p.jpeg.toFixed(0)} ms)`);
      console.log(`    handing frame to the worker  ${ms(p.roundTrip - p.inPage)}`);
      console.log(`    waiting for FFmpeg           ${ms(p.ffWait)}`);
      console.log(`    FFmpeg finishing             ${(p.ffTail / 1000).toFixed(1)} s`);
      console.log(`    Chrome graphics              ${p.gpu}`);
      if (opt['max-frames']) console.log(`  A full ${r.fullSeconds.toFixed(1)} s video at this speed: about ${Math.round((r.renderSeconds / r.frames) * r.fullSeconds * r.fps)} s`);
    }
  }).catch((e) => { console.error('Render failed:', e.message); process.exit(1); });
}
