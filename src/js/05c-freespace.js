// ───────────────────────────── free space on the customer's own pictures ─────────────────────────────
// When someone uploads a background (a photo, a painting, an MP4), find where words can go: the calmest tall,
// centred band of the picture as the card shows it. A scattering of stars or petals is fine; faces, people,
// flowers and busy scenery stop it. The result is stored like a library picture's text area, so the layout,
// the checks and the HD worker all use it.

/** Draws a picture or video frame as the card crops it (cover fit) into a small canvas and returns its busy map. */
function busyOfFrame(src, cw, ch) {
  const [iw, ih] = srcSize(src);
  if (!iw || !ih) return null;
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const c = cv.getContext('2d', { willReadFrequently: true });
  const k = Math.max(cw / iw, ch / ih);
  c.drawImage(src, (cw - iw * k) / 2, (ch - ih * k) / 2, iw * k, ih * k);
  const d = c.getImageData(0, 0, cw, ch).data;
  const g = new Float32Array(cw * ch), lum = new Float32Array(cw * ch);
  for (let i = 0; i < cw * ch; i++) { lum[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; }
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const i = y * cw + x, r = x < cw - 1 ? lum[i + 1] : lum[i], b = y < ch - 1 ? lum[i + cw] : lum[i];
    g[i] = Math.abs(r - lum[i]) + Math.abs(b - lum[i]);
  }
  // a little blur: one busy pixel is a star, a busy patch is a face
  const out = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < ch && xx >= 0 && xx < cw) { s += g[yy * cw + xx]; n++; } }
    out[y * cw + x] = s / n;
  }
  return { busy: out, lum };
}

const pct = (arr, p) => { const a = Float32Array.from(arr).sort(); return a.length ? a[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))] : 0; };

/**
 * The clear area on a busy map, in card fractions [x0, y0, x1, y1], or null when the picture has no usable space.
 * Tries a few widths, centred and to either side (a couple on one side leaves room on the other).
 */
function calmArea(map, cw, ch) {
  const { busy } = map;
  const all = [];
  for (let y = Math.round(ch * 0.05); y < ch * 0.95; y++) for (let x = Math.round(cw * 0.08); x < cw * 0.92; x++) all.push(busy[y * cw + x]);
  const thr = Math.max(5, pct(all, 0.35) * 1.6);
  let best = null;
  for (const wf of [0.8, 0.68, 0.56]) for (const cx of [0.5, 0.38, 0.62]) {
    const x0 = Math.round(cw * (cx - wf / 2)), x1 = Math.round(cw * (cx + wf / 2));
    if (x0 < cw * 0.06 || x1 > cw * 0.94) continue;
    const rows = [];
    for (let y = 0; y < ch; y++) { const r = []; for (let x = x0; x < x1; x++) r.push(busy[y * cw + x]); rows.push(pct(r, 0.67)); }
    // the longest run of calm rows (two busy rows in a row end it), inside the top and bottom margins
    let s = null, bad = 0;
    const lo = Math.round(ch * 0.05), hi = Math.round(ch * 0.95);
    for (let y = lo; y <= hi; y++) {
      const ok = y < hi && rows[y] <= thr;
      if (ok) { if (s == null) s = y; bad = 0; continue; }
      if (s != null && y < hi && ++bad < 2) continue;
      if (s != null) {
        const e = y - bad, h = e - s;
        let m = 0; for (let k = s; k < e; k++) m += rows[k]; m /= Math.max(1, h);
        const score = h * (x1 - x0) * (1.2 - m / (thr * 2)) * (cx === 0.5 ? 1.08 : 1); // centred reads best: a small bonus
        if (h >= ch * 0.28 && (!best || score > best.score)) best = { score, x0, x1, y0: s, y1: e };
      }
      s = null; bad = 0;
    }
  }
  if (!best) return null;
  // a little air between the words and whatever stopped them
  const py = ch * 0.025, px = cw * 0.02;
  return [(best.x0 + px) / cw, (best.y0 + py) / ch, (best.x1 - px) / cw, (best.y1 - py) / ch];
}

/** Grabs a few frames of a video (or the picture itself) for the busy map. */
async function framesOf(media) {
  if (media.kind === 'image') { const im = await imageReady(media.src); return im ? [im] : []; }
  const url = mediaUrl(media.src); if (!url) return [];
  const v = document.createElement('video'); Object.assign(v, { muted: true, playsInline: true, preload: 'auto', crossOrigin: 'anonymous', src: url });
  await new Promise((r) => { v.onloadeddata = r; v.onerror = r; setTimeout(r, 6000); });
  if (!v.videoWidth) return [];
  const out = [];
  for (const f of [0.15, 0.5, 0.85]) {
    await new Promise((r) => { v.onseeked = r; v.currentTime = (v.duration || 1) * f; setTimeout(r, 3000); });
    const cv = document.createElement('canvas'); cv.width = v.videoWidth; cv.height = v.videoHeight;
    cv.getContext('2d').drawImage(v, 0, 0); out.push(cv);
  }
  v.removeAttribute('src'); v.load();
  return out;
}

/**
 * Finds the text area of an uploaded background for the scene's format and stores it on the media item
 * (text: fractions of the picture, tone: light or dark). Returns true when clear space was found.
 */
async function findFreeSpace(scene, media) {
  try {
    const frames = await framesOf(media);
    if (!frames.length) return false;
    const [iw, ih] = srcSize(frames[0]);
    media.w = media.w || iw; media.h = media.h || ih;
    const { W, H } = FORMATS[scene.format];
    const cw = 108, ch = Math.round((108 * H) / W);
    let acc = null, lum = null;
    for (const f of frames) {
      const m = busyOfFrame(f, cw, ch); if (!m) continue;
      if (!acc) { acc = m.busy; lum = m.lum; } else for (let i = 0; i < acc.length; i++) acc[i] = Math.max(acc[i], m.busy[i]); // busy in any frame counts
    }
    if (!acc) return false;
    const a = calmArea({ busy: acc }, cw, ch);
    if (!a) { delete media.text; return false; }
    // card fractions -> picture fractions (the card shows the picture cover-fitted, centred)
    const k = Math.max(W / iw, H / ih), ox = (W - iw * k) / 2, oy = (H - ih * k) / 2;
    const toX = (fx) => clamp((fx * W - ox) / (iw * k), 0, 1), toY = (fy) => clamp((fy * H - oy) / (ih * k), 0, 1);
    media.text = [toX(a[0]), toY(a[1]), toX(a[2]), toY(a[3])].map((v) => +v.toFixed(4));
    let L = 0, n = 0;
    for (let y = Math.round(a[1] * ch); y < a[3] * ch; y++) for (let x = Math.round(a[0] * cw); x < a[2] * cw; x++) { L += lum[y * cw + x]; n++; }
    media.tone = L / Math.max(1, n) > 140 ? 'light' : 'dark';
    media.textFor = scene.format;
    return true;
  } catch { return false; }
}
