// Motion check: renders a story design as real video (the HD renderer, 30 fps) and measures flicker — pixels that
// brighten then darken (or the reverse) on consecutive frames, a blink rather than motion. The frame check
// (inspectPlan) looks at still moments only; this watches the video.
//
//   node tools/motion_check.mjs qs_fl_ivory_rose [bismillah,invite,couple,event]
//
// Prints flicker per second and the worst moments, and fails (exit 1) when any second blinks above the limit.
// Needs Chrome and Python with OpenCV (the same as tools/painted_frames.py).
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [id, pageList] = process.argv.slice(2);
if (!id) { console.error('usage: node tools/motion_check.mjs <story id> [page ids, comma separated]'); process.exit(2); }
const want = pageList ? pageList.split(',') : null;
const LIMIT = 0.5;
let changes = []; // % of the picture blinking, averaged over a second

const { chromium } = await import(path.join(root, 'worker/node_modules/playwright-core/index.mjs'));
const port = 9800 + Math.floor(Math.random() * 100), B = 'http://127.0.0.1:' + port;
const srv = spawn(process.execPath, [path.join(root, 'tools/dev-server.mjs'), String(port)], { env: { ...process.env, PGLITE_DIR: 'memory' }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'motion-'));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const r = await b.newPage(); await r.setViewportSize({ width: 1080, height: 1920 });
  await r.goto(B + '/index.html?render=1'); await r.waitForFunction(() => window.QI_RENDER_READY);
  await r.evaluate(async ([id, want]) => {
    await QI.STORIES.ready;
    const pages = QI.storyPages(id).filter((p) => !want || want.includes(p.story?.id));
    await window.QI_RENDER.load({ pages: JSON.parse(JSON.stringify(pages)), fps: 30, music: 'none', endCard: false });
  }, [id, want]);
  const total = await r.evaluate(() => { const s = window.QI_RENDER_PLAN().scenes; return s[s.length - 1].start + s[s.length - 1].dur; });
  // page changes: their sweeps and rings move fast on purpose, so they are reported apart and do not fail the check
  changes = await r.evaluate(() => window.QI_RENDER_PLAN().scenes.slice(1).map((s) => [s.start - (s.lead || 0) - 0.4, s.start + 0.4]));
  for (let n = 0; n < Math.round(total * 30); n++) {
    const b64 = await r.evaluate(([n]) => window.QI_RENDER.frame(n, 0.8), [n]);
    fs.writeFileSync(path.join(dir, `f${String(n).padStart(5, '0')}.jpg`), Buffer.from(b64, 'base64'));
  }
} finally { await b.close(); srv.kill(); }

const py = `
import cv2, glob, numpy as np, sys, json
fs = [cv2.cvtColor(cv2.resize(cv2.imread(p), (270, 480), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY).astype(np.int16) for p in sorted(glob.glob(sys.argv[1] + '/f*.jpg'))]
d = np.diff(np.array(fs), axis=0)
alt = (((d[:-1] > 10) & (d[1:] < -10)) | ((d[:-1] < -10) & (d[1:] > 10))).mean(axis=(1, 2)) * 100
per = [round(float(alt[i:i + 30].mean()), 3) for i in range(0, len(alt), 30)]
worst = [[round((i + 1) / 30, 2), round(float(alt[i]), 2)] for i in np.argsort(alt)[-5:][::-1]]
print(json.dumps({'seconds': len(fs) / 30, 'mean': round(float(alt.mean()), 3), 'perSecond': per, 'worst': worst}))
`;
const res = JSON.parse(execFileSync('python3', ['-c', py, dir]).toString());
if (process.env.MOTION_KEEP) console.log('frames kept in', dir); else fs.rmSync(dir, { recursive: true, force: true });
const inChange = (sec) => changes.some(([a, b]) => sec + 1 > a && sec < b);
const over = res.perSecond.map((v, i) => [i, v]).filter(([, v]) => v > LIMIT);
const bad = over.filter(([i]) => !inChange(i)), sweeps = over.filter(([i]) => inChange(i));
if (sweeps.length) console.log(`page changes with fast sweeps (not counted): ${sweeps.map(([i, v]) => `${i}s ${v}%`).join(', ')}`);
console.log(`${id}: ${res.seconds.toFixed(1)} s, flicker ${res.mean}% on average; worst frames (s, %) ${JSON.stringify(res.worst)}`);
console.log(bad.length ? `FLICKER above ${LIMIT}% in seconds: ${bad.map(([i, v]) => `${i}s ${v}%`).join(', ')}` : 'no flicker above the limit');
process.exit(bad.length ? 1 : 0);
