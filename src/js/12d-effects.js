// ───────────────────────────── effects library: text effects + object animations ─────────────────────────────
// One registry for every design. A page chooses a text effect (page.fx; a line may override it with el.fx) and up
// to three object animations (page.objects = [{ id, amount }]). Everything is a pure function of time, so the
// editor preview, the browser recording and the HD render draw exactly the same frames.
// Style rules (project brief): graceful, slow, readable — no bouncing, flashing, spinning or heavy glitter.

const FX_DEFAULT = 'rise';

/** p: entrance progress 0..1 · t: seconds since the line started · el: the text element. Returns drawing hints. */
const TEXT_FX = {
  rise: { name: 'Gentle Rise', dur: 1.1, anim: (p) => { const e = easeOut(p); return { a: e, dy: (1 - e) * 26 }; } },
  elegant_fade: { name: 'Elegant Fade', dur: 1.6, anim: (p) => ({ a: easeInOut(p) }) },
  golden_reveal: { name: 'Golden Reveal', dur: 1.7, anim: (p) => { const e = easeOut(p); return { a: e, dy: (1 - e) * 10, glow: { color: 'rgba(232,196,106,0.95)', s: 26 - 16 * e } }; } },
  royal_zoom: { name: 'Royal Zoom', dur: 1.6, anim: (p) => { const e = easeOut(p); return { a: e, s: 1.1 - 0.1 * e }; } },
  letter_reveal: { name: 'Letter Reveal', dur: (el) => clamp(charCount(el) * 0.045, 0.9, 2.6), anim: (p) => ({ a: Math.min(1, p * 5), mask: p < 1 ? { p, soft: 0.035 } : null }) },
  signature: { name: 'Signature Writing', dur: (el) => clamp(charCount(el) * 0.085, 1.4, 3.2), anim: (p) => ({ a: Math.min(1, p * 6), mask: p < 1 ? { p: easeInOut(p), soft: 0.14 } : null, glow: { color: null, s: 5 } }) },
  light_sweep: { name: 'Light Sweep', dur: 2.4, anim: (p) => ({ a: easeOut(Math.min(1, p / 0.42)), sweep: p > 0.32 && p < 1 ? (p - 0.32) / 0.68 : null }) },
  blur: { name: 'Blur Reveal', dur: 1.1, anim: (p) => { const e = easeOut(p); return { a: e, dy: (1 - e) * 9, blur: (1 - e) * 14 }; } },
  mask_reveal: { name: 'Mask Reveal', dur: 1.3, anim: (p) => { const e = easeOut(p); return { a: Math.min(1, p * 3), clip: p < 1 ? { kind: 'rise', p: e } : null }; } },
  glow_pulse: { name: 'Glow Pulse', dur: 1.2, anim: (p, t) => { const e = easeOut(p); return { a: e, glow: { color: null, s: (6 + 7 * (0.5 + 0.5 * Math.sin(t * 2.1))) * e } }; } },
  flip3d: { name: '3D Flip', dur: 1.3, anim: (p) => { const e = easeOut(p); return { a: Math.min(1, p * 2.2), sy: Math.max(0.03, e) }; } },
  stroke_draw: { name: 'Stroke Draw', dur: (el) => clamp(charCount(el) * 0.07, 1.6, 3), anim: (p) => (p < 1 ? { a: 1, mask: { p: Math.min(1, p / 0.6), soft: 0.08, stroke: true }, fillA: easeInOut(clamp((p - 0.6) / 0.4, 0, 1)) } : { a: 1 }) },
  dissolve: { name: 'Dissolve', dur: 1.7, anim: (p) => (p < 1 ? { a: 1, dissolve: easeInOut(p) } : { a: 1 }) },
  curtain_reveal: { name: 'Curtain Reveal', dur: 1.4, anim: (p) => { const e = easeInOut(p); return { a: Math.min(1, p * 3), clip: p < 1 ? { kind: 'center', p: e } : null }; } },
  floating: { name: 'Floating Text', dur: 1.3, anim: (p, t) => { const e = easeOut(p); return { a: e, dy: (1 - e) * 14 + Math.sin(t * 1.05) * 3.5 * Math.min(1, t / 1.3) }; } },
  gold_emboss: { name: 'Gold Emboss', dur: 1.4, anim: (p) => { const e = easeOut(p); return { a: e, dy: (1 - e) * 8, emboss: e }; } },
  word_reveal: { name: 'Word Reveal', dur: (el) => clamp(wordCount(el) * 0.3, 0.9, 3), anim: (p) => ({ a: Math.min(1, p * 5), mask: p < 1 ? { p, soft: 0.015, words: true } : null }) },
  slide_reveal: { name: 'Slide Reveal', dur: 1.3, anim: (p, t, el) => { const e = easeOut(p); return { a: e, dx: (1 - e) * (el && el._L && el._L.rtl ? 46 : -46) }; } },
  scale_fade: { name: 'Scale Fade', dur: 1.3, anim: (p) => { const e = easeOut(p); return { a: e, s: 0.9 + 0.1 * e }; } },
  sparkle_reveal: { name: 'Sparkle Reveal', dur: 1.5, anim: (p, t) => { const e = easeOut(p); return { a: e, dy: (1 - e) * 8, sparkle: t < 3.2 ? t : null }; } },
  soft_glow: { name: 'Soft Glow', dur: 1.5, anim: (p) => { const e = easeOut(p); return { a: e, dy: (1 - e) * 8, glow: { color: null, s: 13 * e } }; } },
};
// ── Adobe-style animators: letters or words arrive one after another, each with its own motion ──
// order: who goes first; win: how much of the run one letter takes (small = crisp sequence); each(e, info) → letter.
const hash01 = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function animator(spec) {
  return (p, t, el) => {
    if (p >= 1) return { a: 1 }; // finished: the line is drawn whole again (exact kerning, ready to read)
    const win = spec.win ?? 0.35;
    return { a: 1, chars: { fallbackA: easeOut(p), fn(info) {
      const by = spec.words ? [info.w, info.nw] : [info.i, info.n];
      let ord = by[1] > 1 ? by[0] / (by[1] - 1) : 0;
      if (spec.order === 'random') ord = hash01(by[0] + 7);
      if (spec.order === 'center') ord = info.nl > 1 ? Math.abs(info.j - (info.nl - 1) / 2) / ((info.nl - 1) / 2) : 0;
      if (spec.order === 'all') ord = 0;
      const q = spec.order === 'all' ? p : clamp((p - ord * (1 - win)) / win, 0, 1);
      return spec.each(q, info);
    } } };
  };
}
const charDur = (base, per, max = 3) => (el) => clamp(base + charCount(el) * per, 1.1, max);
Object.assign(TEXT_FX, {
  fade_up_chars: { name: 'Fade Up Characters', adobe: true, dur: charDur(0.7, 0.04), anim: animator({ each: (q) => { const e = easeOut(q); return { a: e, dy: (1 - e) * 20 }; } }) },
  typewriter: { name: 'Typewriter', adobe: true, dur: charDur(0.5, 0.06, 3.2), anim: animator({ win: 0.02, each: (q) => ({ a: q > 0 ? 1 : 0 }) }) },
  blur_chars: { name: 'Blur by Character', adobe: true, dur: charDur(0.8, 0.04), anim: animator({ win: 0.45, each: (q) => { const e = easeOut(q); return { a: e, blur: (1 - e) * 10 }; } }) },
  drop_chars: { name: 'Drop In Characters', adobe: true, dur: charDur(0.8, 0.04), anim: animator({ each: (q) => { const e = easeOut(q); return { a: Math.min(1, q * 2.5), dy: -(1 - e) * 46 }; } }) },
  scale_chars: { name: 'Scale Up Characters', adobe: true, dur: charDur(0.8, 0.035), anim: animator({ each: (q) => { const e = easeOut(q); return { a: Math.min(1, q * 2), s: 0.35 + 0.65 * e }; } }) },
  rotate_chars: { name: 'Rotate In Characters', adobe: true, dur: charDur(0.8, 0.04), anim: animator({ each: (q) => { const e = easeOut(q); return { a: e, rot: -(1 - e) * 0.55, dy: (1 - e) * 12 }; } }) },
  random_fade: { name: 'Random Fade Up', adobe: true, dur: charDur(1, 0.03), anim: animator({ order: 'random', win: 0.3, each: (q) => { const e = easeOut(q); return { a: e, dy: (1 - e) * 10 }; } }) },
  raining: { name: 'Raining Characters', adobe: true, dur: charDur(1, 0.035), anim: animator({ order: 'random', win: 0.4, each: (q) => { const e = easeOut(q); return { a: Math.min(1, q * 2), dy: -(1 - e) * 70 }; } }) },
  center_out: { name: 'Fade from Centre', adobe: true, dur: charDur(0.9, 0.03), anim: animator({ order: 'center', win: 0.45, each: (q) => { const e = easeOut(q); return { a: e, s: 0.8 + 0.2 * e }; } }) },
  tracking_in: { name: 'Tracking In', adobe: true, dur: 1.8, anim: animator({ order: 'all', each: (q, f) => { const e = easeInOut(q); return { a: Math.min(1, q * 1.8), dx: (f.j - (f.nl - 1) / 2) * (1 - e) * 16 }; } }) },
  fade_words: { name: 'Fade In by Word', adobe: true, dur: (el) => clamp(0.8 + wordCount(el) * 0.22, 1.1, 3), anim: animator({ words: true, win: 0.45, each: (q) => ({ a: easeInOut(q) }) }) },
  slide_up_words: { name: 'Slide Up by Word', adobe: true, dur: (el) => clamp(0.8 + wordCount(el) * 0.22, 1.1, 3), anim: animator({ words: true, win: 0.4, each: (q) => { const e = easeOut(q); return { a: e, dy: (1 - e) * 30 }; } }) },
  blur_words: { name: 'Blur by Word', adobe: true, dur: (el) => clamp(0.8 + wordCount(el) * 0.22, 1.1, 3), anim: animator({ words: true, win: 0.45, each: (q) => { const e = easeOut(q); return { a: e, blur: (1 - e) * 12, s: 1.06 - 0.06 * e }; } }) },
  scatter_blur: { name: 'Scattered Blur-In', adobe: true, dur: charDur(1.1, 0.03, 2.8), anim: animator({ order: 'random', win: 0.32, each: (q, f) => { const e = easeOut(q), dir = hash01(f.i + 3) > 0.5 ? 1 : -1; return { a: Math.min(1, q * 1.6), dx: dir * (1 - e) * 70, sx: 1 + (1 - e) * 0.9, mb: (1 - e) * 90, mbDir: dir }; } }) },
  wave_in: { name: 'Wave In', adobe: true, dur: charDur(0.9, 0.04), anim: animator({ win: 0.3, each: (q) => { const e = easeOut(q); return { a: Math.min(1, q * 2), dy: (1 - e) * 26 - Math.sin(e * Math.PI) * 5 }; } }) },
});

const charCount = (el) => (el && el.text ? el.text.replace(/\s+/g, '').length : 10);
const wordCount = (el) => (el && el.text ? el.text.split(/\s+/).filter(Boolean).length : 3);
function fxOf(scene, el) {
  const id = (el && el.fx) || scene.fx || styleFx(scene, el) || (scene.reveal === 'blur' ? 'blur' : FX_DEFAULT);
  return TEXT_FX[id] ? id : FX_DEFAULT;
}
const fxDur = (id, el) => { const d = TEXT_FX[id].dur; return typeof d === 'function' ? d(el) : d; };

// ── drawing helpers for effects that need the words on their own layer ──
const FX_LAYERS = new Map(); // "w×h" -> { cv, mask }
function fxLayer(c) {
  const w = c.canvas.width, h = c.canvas.height, key = w + 'x' + h;
  let L = FX_LAYERS.get(key);
  if (!L) {
    const mk = () => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; };
    L = { cv: mk(), mask: mk() };
    if (FX_LAYERS.size > 4) FX_LAYERS.clear();
    FX_LAYERS.set(key, L);
  }
  return L;
}
let FX_NOISE = null;
function fxNoise() {
  if (FX_NOISE) return FX_NOISE;
  const R = rng(4242), n = 64; FX_NOISE = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) FX_NOISE[i] = R();
  return FX_NOISE;
}

/** Lines of a laid-out text element as rectangles (canvas units), for masks and sweeps. */
function fxLines(el) {
  const L = el._L, b = el._box;
  if (!L) return [];
  return L.lines.filter((ln) => !ln.parts).map((ln) => {
    const top = b.y + L.padTop + ln.top;
    return { x: ln.x + ln.left, y: top - ln.size * 0.55, w: Math.max(4, ln.w), h: ln.size * 1.9, words: ln.text.split(/\s+/).filter(Boolean), text: ln.text };
  });
}

/**
 * Draws a text element with an effect that needs its own layer: reveal masks (letters, words, signature, stroke),
 * a light sweep or a dissolve. The element is drawn on a spare canvas with the same transform, shaped there and
 * copied back. Arabic and Urdu lines are revealed from the right, by a continuous mask, so joined letters stay joined.
 */
function drawTextFx(c, scene, el, an) {
  const { cv, mask } = fxLayer(c);
  const x = cv.getContext('2d');
  const m = c.getTransform();
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height);
  x.setTransform(m); x.globalAlpha = 1; x.filter = 'none';
  if (an.mask && an.mask.stroke) x.__fxStroke = true;
  drawText(x, scene, el);
  x.__fxStroke = false;
  const lines = fxLines(el), rtl = el._L && el._L.rtl;
  if (an.mask) {
    const mk = mask.getContext('2d');
    mk.setTransform(1, 0, 0, 1, 0, 0); mk.clearRect(0, 0, mask.width, mask.height); mk.setTransform(m);
    const total = lines.reduce((s, l) => s + l.w, 0) || 1;
    let left = an.mask.p * total;
    for (const l of lines) {
      let edge = Math.max(0, Math.min(l.w, left)); left -= l.w;
      if (an.mask.words && edge > 0 && edge < l.w) { // step to whole words (estimated by letters)
        const chars = l.text.length || 1; let acc = 0, snap = 0;
        for (const w of l.words) { acc += w.length + 1; const pos = (acc / chars) * l.w; if (pos <= edge + 1) snap = Math.min(l.w, pos); }
        edge = snap;
      }
      if (edge <= 0) continue;
      const soft = Math.max(2, an.mask.soft * total);
      const x0 = rtl ? l.x + l.w - edge : l.x, x1 = rtl ? l.x + l.w : l.x + edge;
      const g = rtl ? mk.createLinearGradient(x0 + soft, 0, x0, 0) : mk.createLinearGradient(x1 - soft, 0, x1, 0);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      mk.fillStyle = edge >= l.w ? '#000' : g;
      mk.fillRect(rtl ? x0 : l.x - 4, l.y, rtl ? l.x + l.w - x0 + 4 : x1 - l.x + 4, l.h);
    }
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(mask, 0, 0); x.globalCompositeOperation = 'source-over';
  }
  if (an.dissolve != null) {
    const n = 64, noise = fxNoise(), id = new ImageData(n, n), p = an.dissolve * 1.35;
    for (let i = 0; i < n * n; i++) id.data[i * 4 + 3] = Math.round(clamp((p - noise[i]) / 0.35, 0, 1) * 255);
    const nc = document.createElement('canvas'); nc.width = nc.height = n; nc.getContext('2d').putImageData(id, 0, 0);
    const i = el._ink || el._box;
    x.setTransform(m); x.globalCompositeOperation = 'destination-in'; x.imageSmoothingEnabled = true;
    x.drawImage(nc, i.x - 20, i.y - 20, i.w + 40, i.h + 40);
    x.globalCompositeOperation = 'source-over';
  }
  if (an.sweep != null) {
    const i = el._ink || el._box, band = Math.max(60, i.h * 0.9), pos = i.x - band + (i.w + band * 2) * an.sweep;
    x.setTransform(m); x.globalCompositeOperation = 'source-atop';
    const g = x.createLinearGradient(pos - band, i.y, pos + band, i.y + i.h * 0.6);
    // on a light card a white band would wash the words out: there the light reads as a deeper gold glint
    const onLight = (el._bgLum ?? 0.3) > 0.62, col = onLight ? '150,92,12' : '255,250,232';
    g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(0.5, `rgba(${col},${onLight ? 0.5 : 0.85})`); g.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = g; x.fillRect(i.x - 10, i.y - 10, i.w + 20, i.h + 20);
    x.globalCompositeOperation = 'source-over';
  }
  // Stroke Draw: the outline gives way as the letters fill in, so they never look bold
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); if (an.fillA > 0) c.globalAlpha *= 1 - an.fillA; c.drawImage(cv, 0, 0); c.restore();
  if (an.fillA > 0) { c.save(); c.globalAlpha *= an.fillA; drawText(c, scene, el); c.restore(); }
}

/** Little four-point sparkles twinkling around a line while it arrives (Sparkle Reveal). */
function drawSparkles(c, el, t, color) {
  const i = el._ink || el._box, R = rng(17 + Math.round(i.x + i.y));
  for (let k = 0; k < 8; k++) {
    const sx = i.x + R() * i.w, sy = i.y + (R() < 0.5 ? -0.12 : 1.06) * i.h * R() + R() * i.h * 0.2, ph = R() * 1.6;
    const life = clamp((t - ph) / 0.9, 0, 1); if (life <= 0 || life >= 1) continue;
    const a = Math.sin(life * Math.PI), r = (5 + R() * 7) * a;
    c.save(); c.globalAlpha *= a * 0.9; O.sparkle(c, sx, sy, r, color); c.restore();
  }
}

// ───────────── object animations (layers drawn with the background, under the words) ─────────────
// env: { W, H, u (seconds on this page), p (page colours), amount (0.6 light · 1 medium · 1.5 rich), seed }
const AMOUNTS = { light: 0.6, medium: 1, rich: 1.5 };
/** A reusable quarter-size canvas for glows. */
const glowCanvas = (W, H) => { const G = (glowCanvas.c ||= document.createElement('canvas')); const w = Math.ceil(W / 4), h = Math.ceil(H / 4); if (G.width !== w || G.height !== h) { G.width = w; G.height = h; } return G; };
/**
 * Points of a calligraphic heart round (hx, hy), about r across its middle: the classic heart curve, tilted a little,
 * written from the bottom point round to it again, then on into a small curl to the lower right.
 * pts.closeAt: where the closed heart ends (for its fill); pts.spark: a point off its upper right shoulder.
 */
function calHeartPath(hx, hy, r) {
  const k = (r * 1.95) / 32, tilt = -0.12, cs = Math.cos(tilt), sn = Math.sin(tilt), pts = [];
  const put = (x, y) => pts.push([hx + (x * cs - y * sn) * k, hy + (x * sn + y * cs) * k]);
  const N = 120;
  for (let i = 0; i <= N; i++) { // t from π (bottom point) round to 3π; shifted so the heart's middle is on the day
    const t = Math.PI + (2 * Math.PI * i) / N, st = Math.sin(t);
    put(16 * st * st * st, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) - 3.5);
  }
  pts.closeAt = pts.length;
  // the flourish: past the bottom point, a small loop curling out to the right and back up
  for (let i = 1; i <= 30; i++) {
    const f = i / 30;
    put(8 * f - 2.6 * Math.sin(2 * Math.PI * f), 13.5 + 2.3 * (1 - Math.cos(2 * Math.PI * f)) - 2.5 * f);
  }
  const sx = 15.5, sy = -15; pts.spark = [hx + (sx * cs - sy * sn) * k, hy + (sx * sn + sy * cs) * k];
  return pts;
}
/** Pictures an effect draws (loaded once; null until all are ready, so a frame never shows half of them). */
const FX_IMG = new Map();
function fxImages(srcs) {
  const out = srcs.map((src) => { let im = FX_IMG.get(src); if (!im) { im = new Image(); im.decoding = 'async'; im.src = src; FX_IMG.set(src, im); } return im; });
  return out.every((im) => im.complete && im.naturalWidth) ? out : null;
}
/** A reusable square scratch canvas. */
/** Waits until the pictures of a page's effects are loaded (before an HD frame is drawn). */
function fxImagesReady(scene) {
  const srcs = [...(scene.objects || []).flatMap((o) => OBJ_FX[o.id]?.images || []),
    ...(scene.elements || []).filter((e) => e.type === 'decor' && DECOR[e.kind]?.img && !e.hidden).map((e) => DECOR[e.kind].img)]; // painted ornaments
  if (!srcs.length) return Promise.resolve();
  const uniq = [...new Set(srcs)]; // the same picture can appear more than once on a page (four lanterns)
  fxImages(uniq); return Promise.all(uniq.map((src) => { const im = FX_IMG.get(src); return im.complete ? null : new Promise((r) => { im.addEventListener('load', r, { once: true }); im.addEventListener('error', r, { once: true }); }); }));
}
const fxScratch = (n) => { const T = (fxScratch.c ||= document.createElement('canvas')); if (T.width !== n) { T.width = n; T.height = n; } return T; };
const hash1 = (n) => { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
/** A pair of glitter fountains (see glitter_fountain); q: rate, life (s), up/upVar (launch speed, card heights a second), lean (inward), spread. */
function glitterFountain(c, e, q) {
    const sc = e.W / 1080, life = q.life, rate = Math.round(q.rate * e.amount), grav = e.H * 0.42;
    const from = e.o?.from || [[0.14, 0.79], [0.86, 0.79]];
    const gold = e.light ? ['#D9A23A', '#B9852A', '#F0C25A', '#9C6E22', '#E8B84E'] : ['#FFE7A3', '#F2C55C', '#FFF6D8', '#FFFFFF', '#FFD580'];
    const fadeIn = Math.min(1, e.u / 0.8), now = Math.floor(e.u * rate), pts = [];
    from.forEach(([fx, fy], s) => {
      const side = fx < 0.5 ? 1 : -1, x0 = e.W * fx, y0 = e.H * fy;
      for (let j = 0; j < rate * life; j++) {
        const id = now - j, te = id / rate, age = e.u - te; if (te < 0) break;
        const k0 = id * 2 + s, h1 = hash1(k0 + e.seed * 5.7), h2 = hash1(k0 * 1.3 + 2.9), h3 = hash1(k0 * 2.1 + 7.7), h4 = hash1(k0 * 0.9 + 4.4);
        // bursts: a shower that swells and dies away, then a pause while it falls, then the next (q.period, q.burst s)
        if (q.period) { const ph = (te % q.period) / q.burst; if (ph > 1 || hash1(k0 * 3.3 + 1.1) > Math.sin(Math.PI * ph) ** 0.6) continue; }
        // launch: mostly up, leaning in towards the middle of the card, a little spread
        const vy = -e.H * (q.up + q.upVar * h1), vx = side * e.W * (q.lean * (0.15 + 0.85 * h2)) + (h3 - 0.5) * e.W * q.spread;
        const x = x0 + (h4 - 0.5) * e.W * 0.05 + vx * age + Math.sin(age * 3 + h3 * 9) * 6 * sc;
        const y = y0 + vy * age + 0.5 * grav * age * age;
        const k = Math.pow(1 - age / life, 0.8) * (0.55 + 0.45 * Math.sin(e.u * (7 + h2 * 7) + h3 * 30)) * fadeIn * Math.min(1, age / 0.12);
        if (k > 0.03) pts.push([x, y, k, (2 + h2 * h2 * 6) * sc * (1.3 - 0.5 * age / life), id + s, h1 > 0.95 && age < life * 0.7]);
      }
    });
    if (!pts.length) return;
    const G = glowCanvas(e.W, e.H), g = G.getContext('2d'); g.clearRect(0, 0, G.width, G.height); g.fillStyle = e.light ? '#F2C55C' : '#FFE9A8';
    for (const [x, y, k, r] of pts) { g.globalAlpha = k * 0.3; g.beginPath(); g.arc(x / 4, y / 4, Math.max(0.8, r * 0.9), 0, Math.PI * 2); g.fill(); }
    c.save(); c.globalCompositeOperation = e.light ? 'multiply' : 'screen'; c.filter = `blur(${Math.round(7 * sc)}px)`; c.globalAlpha = e.light ? 0.25 : 0.65; c.drawImage(G, 0, 0, e.W, e.H); c.filter = 'none';
    c.globalCompositeOperation = e.light ? 'source-over' : 'lighter';
    for (const [x, y, k, r, id, star] of pts) {
      c.globalAlpha = k; c.fillStyle = gold[id % 5]; c.beginPath(); c.arc(x, y, Math.max(0.7, r * 0.85), 0, Math.PI * 2); c.fill();
      if (star) O.sparkle(c, x, y, r * (e.light ? 5 : 4.5), e.light ? '#F7D27A' : '#FFFFFF');
    }
    c.restore();
  }
const OBJ_FX = {
  // two fountains of gold glitter rising from the urns in the bottom corners: sparkles burst up and in, arc over,
  // twinkle and drift back down, a steady stream for the whole page (o.from: [[x, y], …] as card fractions)
  glitter_fountain: { name: 'Glitter fountain', draw: (c, e) => glitterFountain(c, e, { rate: 700, life: 2.6, up: 0.30, upVar: 0.22, lean: 0.20, spread: 0.06, period: 4, burst: 1.8 }) },
  // the same, softer: straight up, lower and lighter
  glitter_fountain_soft: { name: 'Glitter fountain (soft)', draw: (c, e) => glitterFountain(c, e, { rate: 380, life: 2.2, up: 0.25, upVar: 0.08, lean: 0, spread: 0.16, period: 3.4, burst: 1.3 }) },
  // a month calendar for the page's date (the first date in its words), faded in, then a red heart drawn round the day
  // (o.box: [x0, y0, x1, y1] card fractions; o.ink, o.heart colours). Nothing is drawn when the page has no date.
  calendar: { name: 'Save-the-date calendar', draw(c, e) {
    const els = (e.scene?.elements || []).filter((x) => x.type === 'text' && !x.hidden && x.text);
    let d = null, src = ''; for (const x of els) { d = parseDate(x.text); if (d) { src = x.text; break; } }
    const mi = d ? MONTH_NAMES.indexOf(d.month) : -1; if (mi < 0) return;
    const year = +d.year || new Date().getFullYear();
    // every day named with that date ("12th & 14th Feb"): each gets a heart, one after the other
    const marked = [...new Set([+d.day, ...[...src.replace(/\b(19|20)\d{2}\b/g, '').matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\b(?!\s*[:.]\d)/g)].map((m) => +m[1])])].filter((n) => n >= 1 && n <= 31).slice(0, 4);
    const u = e.u - Math.max(0, +e.o?.delay || 0); // starts after the page's words (o.delay s)
    const [x0, y0, x1, y1] = e.o?.box || [0.14, 0.36, 0.86, 0.56];
    const X = e.W * x0, Y = e.H * y0, BW = e.W * (x1 - x0), BH = e.H * (y1 - y0), sc = e.W / 1080;
    const ink = e.o?.ink || e.p.ink || '#2F4F4A', fade = easeOut(clamp((u - 0.2) / 1.1, 0, 1)); if (fade <= 0) return;
    const first = (new Date(year, mi, 1).getDay() + 6) % 7, days = new Date(year, mi + 1, 0).getDate(), rows = Math.ceil((first + days) / 7);
    const head = BH * 0.2, cw = BW / 7, ch = (BH - head * 1.6) / rows;
    c.save(); c.globalAlpha *= fade; c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `600 ${Math.round(head * 0.62)}px "Cormorant Garamond", serif`;
    c.fillText(`${MONTH_NAMES[mi].toUpperCase()} ${year}`, X + BW / 2, Y + head * 0.45);
    c.font = `600 ${Math.round(ch * 0.34)}px "Montserrat", sans-serif`;
    ['M', 'TU', 'W', 'TH', 'F', 'SA', 'SU'].forEach((w, i) => c.fillText(w, X + cw * (i + 0.5), Y + head * 1.2));
    c.font = `500 ${Math.round(ch * 0.42)}px "Cormorant Garamond", serif`;
    const at = new Map();
    for (let n = 1; n <= days; n++) {
      const k = first + n - 1, cx = X + cw * ((k % 7) + 0.5), cy = Y + head * 1.6 + ch * (Math.floor(k / 7) + 0.5);
      c.fillText(String(n), cx, cy); at.set(n, [cx, cy]);
    }
    // the hearts: a calligraphic heart written round each day, after the grid has settled: one pen stroke, thick and
    // thin like a slanted nib, from the bottom point round and on into a small curling flourish; then a soft blush
    // fills it and a little sparkle twinkles on its shoulder
    const col = e.o?.heart || '#B3263A';
    marked.forEach((dn, i) => {
      const t0 = 1.6 + i * 1.1, q = easeInOut(clamp((u - t0) / 1.3, 0, 1)), [hx, hy] = at.get(dn) || [0, 0];
      if (q <= 0 || !hx) return;
      const pts = calHeartPath(hx, hy, Math.min(cw, ch) * 0.62), n = Math.max(2, Math.round(pts.length * q));
      const done = clamp((u - t0 - 1.3) / 0.6, 0, 1);
      if (done > 0) { // the blush inside the heart (its closed part only)
        c.save(); c.globalAlpha = 0.16 * done; c.fillStyle = col; c.beginPath();
        pts.slice(0, pts.closeAt).forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.fill(); c.restore();
      }
      c.fillStyle = col;
      const nib = -0.55, W = 4.6 * sc; // nib angle (radians) and widest stroke
      for (let k = 1; k < n; k++) {
        const [x0, y0] = pts[k - 1], [x1, y1] = pts[k], a = Math.atan2(y1 - y0, x1 - x0);
        // thin where the pen moves along its nib, broad across it; the very ends taper
        const end = Math.min(1, k / 6, (pts.length - k) / 10);
        const w = W * (0.28 + 0.72 * Math.abs(Math.sin(a - nib))) * (0.45 + 0.55 * end);
        c.beginPath(); c.arc(x1, y1, w / 2, 0, Math.PI * 2); c.fill();
        c.lineWidth = w; c.strokeStyle = col; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      }
      if (done > 0) { // a four-point sparkle on the heart's upper right, twinkling
        const [sx, sy] = pts.spark, tw = done * (0.75 + 0.25 * Math.sin((u - t0) * 5)), R = 11 * sc * tw;
        c.save(); c.globalAlpha = done; c.fillStyle = '#C9A24A'; c.beginPath();
        for (let k = 0; k < 8; k++) { const rr = k % 2 ? R * 0.22 : R, aa = (k * Math.PI) / 4; k ? c.lineTo(sx + Math.cos(aa) * rr, sy + Math.sin(aa) * rr) : c.moveTo(sx + rr, sy); }
        c.fill(); c.restore();
      }
    });
    c.restore();
  } },
  // a ribbon of gold glitter orbiting the card: a glowing head sheds sparkles that stay where they fell, twinkle and
  // fade (each one is fixed by the moment it was shed, so the trail stays put while the head moves on)
  glitter_swirl: { name: 'Glitter swirl', draw(c, e) {
    const cx = e.W * 0.5, cy = e.H * 0.53, rx = e.W * 0.56, ry = e.H * 0.27, tilt = -0.2, ct = Math.cos(tilt), st = Math.sin(tilt);
    const w = (Math.PI * 2) / 6.5, life = 4.2, rate = Math.round(1100 * e.amount), now = Math.floor(e.u * rate), sc = e.W / 1080;
    const at = (th, rad) => { const x = Math.cos(th) * rx * rad, y = Math.sin(th) * ry * rad; return [cx + x * ct - y * st, cy + x * st + y * ct]; };
    const fadeIn = Math.min(1, e.u / 1.2), gold = e.light ? ['#B9852A', '#D4A23E', '#8E6420'] : ['#FFE7A3', '#F2C55C', '#FFF6D8'];
    c.save(); if (!e.light) c.globalCompositeOperation = 'lighter';
    for (let j = 0; j < rate * life; j++) {
      const id = now - j, te = id / rate, age = e.u - te; if (te < 0) break;
      const h1 = hash1(id + e.seed * 7.3), h2 = hash1(id * 1.7 + 3.1), h3 = hash1(id * 2.3 + 9.4);
      const [x, y] = at(te * w + (h2 - 0.5) * 0.05, 1 + (h1 - 0.5) * (0.15 + age * 0.08));
      const k = Math.pow(1 - age / life, 0.85) * (0.55 + 0.45 * Math.sin(e.u * (6 + h2 * 6) + h3 * 20)) * fadeIn;
      if (k <= 0.02) continue;
      const r = (1.3 + h2 * h2 * 4.2) * sc * (1.6 - 0.7 * age / life);
      c.globalAlpha = k * (e.light ? 0.85 : 1); c.fillStyle = gold[id % 3];
      c.beginPath(); c.arc(x + (h3 - 0.5) * 14 * sc, y + age * age * 16 * sc, Math.max(0.7, r), 0, Math.PI * 2); c.fill();
      if (h1 > 0.955 && age < life * 0.75) O.sparkle(c, x, y, r * 5.5, gold[2]);
    }
    // the head: a soft glow where the ribbon is drawn from
    const [hx, hy] = at(e.u * w, 1), hr = e.W * 0.08, g = c.createRadialGradient(hx, hy, 0, hx, hy, hr);
    g.addColorStop(0, e.light ? 'rgba(200,150,60,0.55)' : 'rgba(255,244,205,0.95)'); g.addColorStop(1, 'rgba(255,220,140,0)');
    c.globalAlpha = fadeIn; c.fillStyle = g; c.beginPath(); c.arc(hx, hy, hr, 0, Math.PI * 2); c.fill();
    c.restore();
  } },
  // a wave of gold glitter sweeping across the card: the head zig-zags from side to side on its way down, shedding a
  // broad ribbon of sparkles that stay where they fell, glitter and settle; a pass at the start of the page, and
  // another every 14 s on long pages
  glitter_wave: { name: 'Glitter wave', draw(c, e) {
    const sc = e.W / 1080, pass = 3.4, every = 14, life = 3.4, rate = Math.round(1500 * e.amount);
    const path = (q) => [e.W * (0.5 + 0.44 * Math.sin(q * Math.PI * 2 * 1.6 - 1.2)), e.H * (0.14 + 0.7 * q)];
    const gold = e.light ? ['#E3AE45', '#FFF8E2', '#C9922E', '#FFFFFF', '#F6D27A'] : ['#FFE7A3', '#F2C55C', '#FFF6D8', '#FFFFFF', '#FFD580'];
    const t0 = Math.max(0, Math.floor((e.u - 0.3) / every)) * every + 0.3; // the start of the latest pass
    const pts = [], heads = [];
    for (const start of [t0 - every, t0]) {
      if (start < 0 || e.u < start) continue;
      const now = Math.min(e.u, start + pass), n = Math.floor((now - start) * rate);
      for (let j = 0; j <= n; j++) {
        const id = Math.round(start * 1000) + j, te = start + j / rate, age = e.u - te; if (age > life) continue;
        const h1 = hash1(id + e.seed * 3.1), h2 = hash1(id * 1.9 + 5.3), h3 = hash1(id * 2.7 + 1.7), h4 = hash1(id * 0.7 + 8.1);
        const q = (te - start) / pass, [px, py] = path(q), [qx, qy] = path(Math.min(1, q + 0.002));
        const dx = qx - px, dy = qy - py, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
        // a broad ribbon of a few strands, widening as it settles
        const strand = (Math.floor(h4 * 3) - 1) * e.H * 0.03, off = strand + (h1 - 0.5) * e.H * (0.035 + age * 0.012);
        const x = px + nx * off + (h3 - 0.5) * 18 * sc, y = py + ny * off + age * age * 10 * sc;
        const k = Math.pow(1 - age / life, 0.9) * (0.55 + 0.45 * Math.sin(e.u * (7 + h2 * 7) + h3 * 30));
        if (k > 0.03) pts.push([x, y, k, (1.4 + h2 * h2 * 4.8) * sc * (1.5 - 0.6 * age / life), id, h1 > 0.955 && age < life * 0.75]);
      }
      if (e.u < start + pass) heads.push(path((e.u - start) / pass));
    }
    if (!pts.length) return;
    // the glow: every sparkle, blurred together at quarter size and brightened onto the picture
    const G = glowCanvas(e.W, e.H), g = G.getContext('2d'); g.clearRect(0, 0, G.width, G.height); g.fillStyle = e.light ? '#FFE9A6' : '#FFE9A8';
    for (const [x, y, k, r] of pts) { g.globalAlpha = k * 0.32; g.beginPath(); g.arc(x / 4, y / 4, Math.max(0.8, r * 0.9), 0, Math.PI * 2); g.fill(); }
    c.save(); c.globalCompositeOperation = 'screen'; c.filter = `blur(${Math.round(7 * sc)}px)`; c.globalAlpha = e.light ? 0.7 : 0.7; c.drawImage(G, 0, 0, e.W, e.H); c.filter = 'none';
    // the sparkles themselves, crisp
    c.globalCompositeOperation = e.light ? 'source-over' : 'lighter';
    for (const [x, y, k, r, id, star] of pts) {
      c.globalAlpha = k; c.fillStyle = gold[id % 5]; c.beginPath(); c.arc(x, y, Math.max(0.7, r * 0.85), 0, Math.PI * 2); c.fill();
      if (star) O.sparkle(c, x, y, r * (e.light ? 6 : 4.5), '#FFFFFF');
    }
    for (const [hx, hy] of heads) {
      const hr = e.W * 0.11, hg = c.createRadialGradient(hx, hy, 0, hx, hy, hr);
      hg.addColorStop(0, 'rgba(255,246,210,0.95)'); hg.addColorStop(0.4, 'rgba(255,224,140,0.45)'); hg.addColorStop(1, 'rgba(255,220,140,0)');
      c.globalCompositeOperation = 'screen'; c.globalAlpha = 1; c.fillStyle = hg; c.beginPath(); c.arc(hx, hy, hr, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  } },
  // real blush roses (photographs cut from our own designs) at two corners: each grows and turns into place while its
  // petals are revealed from the heart outward, as if opening; then they breathe gently
  roses_opening: { name: 'Roses opening', images: ['media/qi/fx/rose_blush_a.png', 'media/qi/fx/rose_blush_b.png'], draw(c, e) {
    const imgs = fxImages(OBJ_FX.roses_opening.images); if (!imgs) return;
    const sc = e.W / 1080, open = (d) => clamp((e.u - 0.2 - d) / 2.6, 0, 1);
    const roses = [[0.08, 0.06, 0.17, 0, 0], [0.27, 0.02, 0.11, 0.35, 1], [-0.02, 0.2, 0.1, 0.6, 1], [0.92, 0.94, 0.17, 0.2, 1], [0.73, 0.98, 0.11, 0.5, 0], [1.02, 0.8, 0.1, 0.75, 0]];
    const leaf = (x, y, L, a) => {
      c.save(); c.translate(x, y); c.rotate(a); const g = c.createLinearGradient(0, -L * 0.3, 0, L * 0.3); g.addColorStop(0, '#8FB27A'); g.addColorStop(1, '#4E7A45');
      c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * 0.5, -L * 0.3, L, 0); c.quadraticCurveTo(L * 0.5, L * 0.3, 0, 0); c.fill();
      c.strokeStyle = 'rgba(40,70,35,0.45)'; c.lineWidth = 1.2 * sc; c.beginPath(); c.moveTo(0, 0); c.lineTo(L * 0.92, 0); c.stroke(); c.restore();
    };
    const T = fxScratch(512);
    for (const [fx, fy, fr, d, which] of roses) {
      const k = open(d); if (k <= 0) continue;
      const grow = 1 - Math.pow(1 - k, 3), x = e.W * fx, y = e.H * fy, R = e.W * fr * (0.35 + 0.65 * grow) * (1 + 0.012 * Math.sin(e.u * 1.2 + d * 9));
      c.save(); c.globalAlpha *= Math.min(1, k * 3);
      // the rose, its petals revealed from the heart outward (a soft-edged disc that widens as it opens)
      const im = imgs[which], t = T.getContext('2d'); t.clearRect(0, 0, 512, 512); t.globalCompositeOperation = 'source-over'; t.drawImage(im, 0, 0, 512, 512);
      const rr = 256 * (0.35 + 1.2 * grow), m = t.createRadialGradient(256, 256, rr * 0.72, 256, 256, rr);
      m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)'); t.globalCompositeOperation = 'destination-in'; t.fillStyle = m; t.fillRect(0, 0, 512, 512);
      c.translate(x, y); c.rotate((1 - grow) * -0.6 + d); c.shadowColor = 'rgba(40,10,20,0.4)'; c.shadowBlur = 14 * sc; c.shadowOffsetY = 5 * sc;
      c.drawImage(T, -R, -R, R * 2, R * 2); c.restore();
    }
  } },
  // a few large, soft rose petals close to the camera, kept to the sides so they never cross the names
  close_petals: { name: 'Close rose petals', draw(c, e) {
    const R = rng(e.seed + 41), n = Math.max(3, Math.round(6 * e.amount));
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : 0, fx = side ? 0.84 + R() * 0.2 : -0.04 + R() * 0.2, sp = 60 + R() * 70, ph = R(), near = R();
      const sz = e.W * (0.05 + near * 0.055), blur = Math.round(sz * (near > 0.65 ? 0.05 : 0));
      const y = ((ph * (e.H + 600) + e.u * sp * (0.8 + near * 0.6)) % (e.H + 600)) - 300, x = e.W * fx + Math.sin(e.u * 0.6 + ph * 9) * e.W * 0.035;
      c.save(); c.translate(x, y); c.rotate(e.u * (0.4 + R() * 0.5) + ph * 6);
      c.scale(1, 0.55 + 0.4 * Math.abs(Math.sin(e.u * 0.9 + ph * 5))); if (blur) c.filter = `blur(${blur}px)`;
      // a rose petal: a broad top with a soft notch, a pointed base, a crimson body with a lighter curled lip
      c.scale(0.78, 1);
      const g = c.createLinearGradient(0, -sz, 0, sz); g.addColorStop(0, '#E8506A'); g.addColorStop(0.45, '#C4153C'); g.addColorStop(1, '#7E0624');
      c.fillStyle = g; c.globalAlpha *= 0.96;
      c.beginPath(); c.moveTo(0, sz);
      c.bezierCurveTo(sz * 0.95, sz * 0.35, sz * 1.05, -sz * 0.7, sz * 0.35, -sz * 0.95);
      c.quadraticCurveTo(sz * 0.12, -sz * 1.0, 0, -sz * 0.84);
      c.quadraticCurveTo(-sz * 0.12, -sz * 1.0, -sz * 0.35, -sz * 0.95);
      c.bezierCurveTo(-sz * 1.05, -sz * 0.7, -sz * 0.95, sz * 0.35, 0, sz); c.fill();
      const hl = c.createRadialGradient(-sz * 0.35, -sz * 0.45, 0, -sz * 0.35, -sz * 0.45, sz * 0.75);
      hl.addColorStop(0, 'rgba(255,190,200,0.55)'); hl.addColorStop(1, 'rgba(255,190,200,0)'); c.fillStyle = hl; c.fill();
      c.globalAlpha *= 0.5; c.strokeStyle = '#FF9AAC'; c.lineWidth = sz * 0.05; c.beginPath(); c.moveTo(-sz * 0.7, -sz * 0.6); c.quadraticCurveTo(0, -sz * 1.02, sz * 0.7, -sz * 0.6); c.stroke();
      c.restore();
    }
  } },
  rose_petals: { name: 'Rose petals', draw(c, e) {
    const R = rng(e.seed), n = Math.round(16 * e.amount);
    for (let i = 0; i < n; i++) {
      const x0 = R() * e.W, sp = 55 + R() * 70, ph = R(), rs = 0.6 + R() * 0.8, sz = 20 + R() * 16;
      const y = ((ph * (e.H + 140) + e.u * sp) % (e.H + 140)) - 70, x = x0 + Math.sin(e.u * 0.8 + ph * 7) * 38;
      c.save(); c.translate(x, y); c.rotate(e.u * rs + ph * 6); c.scale(1, 0.55 + 0.35 * Math.abs(Math.sin(e.u * 1.3 + ph * 5)));
      const g = c.createRadialGradient(-sz * 0.3, -sz * 0.2, 1, 0, 0, sz); g.addColorStop(0, '#F6C9CF'); g.addColorStop(1, i % 3 ? '#E28C98' : '#C85C6E');
      c.fillStyle = g; c.globalAlpha *= 0.88; c.beginPath(); c.moveTo(0, -sz); c.bezierCurveTo(sz, -sz * 0.6, sz * 0.8, sz * 0.7, 0, sz); c.bezierCurveTo(-sz * 0.8, sz * 0.7, -sz, -sz * 0.6, 0, -sz); c.fill(); c.restore();
    }
  } },
  jasmine: { name: 'Jasmine petals', draw(c, e) {
    const R = rng(e.seed + 1), n = Math.round(12 * e.amount);
    for (let i = 0; i < n; i++) {
      const x0 = R() * e.W, sp = 35 + R() * 40, ph = R(), r = 13 + R() * 8;
      const y = ((ph * (e.H + 100) + e.u * sp) % (e.H + 100)) - 50, x = x0 + Math.sin(e.u * 0.6 + ph * 9) * 30;
      c.save(); c.globalAlpha *= 0.92; O.flower(c, x, y, r, 5, '#FFFDF6', '#F0D98A', e.u * (0.4 + R() * 0.5) + ph * 6); c.restore();
    }
  } },
  flower_bloom: { name: 'Flower bloom', draw(c, e) {
    const k = easeOut(clamp(e.u / 1.8, 0, 1)) * (1 + 0.025 * Math.sin(e.u * 1.4)), s = e.W * 0.34 * k;
    if (s < 2) return;
    const pal = { leaf: '#6E8B5A', flower: e.p.flower || '#E3A3A9', flowerDark: e.p.flowerDark || '#B95A6A', bud: '#F3D8A8' };
    c.save(); c.globalAlpha *= Math.min(1, e.u / 0.8);
    O.cluster(c, e.W * 0.1, e.H - e.W * 0.12, s, pal, 0.5, e.seed % 9 + 2); O.cluster(c, e.W * 0.9, e.H - e.W * 0.12, s, pal, -0.5 + Math.PI, e.seed % 9 + 5);
    c.restore();
  } },
  floral_border: { name: 'Floral border', draw(c, e) {
    const k = clamp(e.u / 2.6, 0, 1), m = e.W * 0.06, col = e.p.line || '#B8955A', leaf = '#7C935F';
    const path = [[m, e.H - m], [m, e.H * 0.75], [m, e.H * 0.5], [m, e.H * 0.25], [m, m], [e.W * 0.3, m], [e.W * 0.5, m], [e.W * 0.7, m], [e.W - m, m], [e.W - m, e.H * 0.25], [e.W - m, e.H * 0.5], [e.W - m, e.H * 0.75], [e.W - m, e.H - m]];
    const n = Math.max(2, Math.round(path.length * k));
    c.save(); c.globalAlpha *= 0.95; O.vine(c, path.slice(0, n), col, leaf, 4, 11); c.restore();
  } },
  crescent_moon: { name: 'Crescent moon', draw(c, e) {
    const r = e.W * 0.06, x = e.W * 0.8, y = e.H * 0.1 + Math.sin(e.u * 0.7) * 6, a = Math.min(1, e.u / 1.2);
    c.save(); c.globalAlpha *= a;
    const g = c.createRadialGradient(x, y, r * 0.6, x, y, r * 3); g.addColorStop(0, `rgba(255,236,180,${0.3 + 0.1 * Math.sin(e.u * 1.3)})`); g.addColorStop(1, 'rgba(255,236,180,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 3, 0, Math.PI * 2); c.fill();
    O.crescent(c, x, y, r, '#F3DC9C'); c.restore();
  } },
  stars: { name: 'Twinkling stars', draw(c, e) {
    const R = rng(e.seed + 3), n = Math.round(26 * e.amount);
    for (let i = 0; i < n; i++) {
      const x = R() * e.W, y = R() * e.H * 0.45, ph = R() * 6, r = 4 + R() * 8;
      const a = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(e.u * (1.2 + R()) + ph));
      c.save(); c.globalAlpha *= a * Math.min(1, e.u / 1); O.sparkle(c, x, y, r, '#FFF6D8'); c.restore();
    }
  } },
  gold_particles: { name: 'Gold particles', draw(c, e) {
    const R = rng(e.seed + 5), n = Math.round(34 * e.amount);
    for (let i = 0; i < n; i++) {
      const x0 = R() * e.W, sp = 14 + R() * 26, ph = R() * 1000, r = (e.light ? 2.4 : 1.6) + R() * 3;
      const y = e.H - ((ph + e.u * sp) % (e.H + 40)) + 20, x = x0 + Math.sin((e.u + ph) * 0.45) * 16;
      const tw = 0.5 + 0.5 * Math.sin(e.u * 2 + ph);
      c.save(); c.globalAlpha *= (e.light ? 0.45 : 0.25) + 0.5 * tw; c.fillStyle = e.light ? (i % 4 ? '#C08E2E' : '#E2B85A') : (i % 4 ? '#E6C26A' : '#FFF0C0');
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      if (tw > 0.9 && i % 5 === 0) O.sparkle(c, x, y, r * 3.2, e.light ? '#D8A845' : '#FFF4CF');
      c.restore();
    }
  } },
  bokeh: { name: 'Bokeh lights', draw(c, e) {
    const R = rng(e.seed + 7), n = Math.round(12 * e.amount);
    for (let i = 0; i < n; i++) {
      const x = (R() * e.W + e.u * (6 + R() * 10)) % (e.W + 120) - 60, y = R() * e.H + Math.sin(e.u * 0.3 + i) * 20, r = 24 + R() * 46;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      const col = e.light ? (i % 2 ? '214,168,92' : '226,150,160') : (i % 2 ? '255,236,190' : '255,214,214'), k = e.light ? 0.32 : 0.22;
      g.addColorStop(0, `rgba(${col},${k})`); g.addColorStop(0.7, `rgba(${col},${k * 0.55})`); g.addColorStop(1, `rgba(${col},0)`);
      c.save(); c.globalAlpha *= 0.6 + 0.4 * Math.sin(e.u * 0.9 + i); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.restore();
    }
  } },
  light_rays: { name: 'Light rays', draw(c, e) {
    c.save(); c.globalCompositeOperation = e.light ? 'source-over' : 'lighter'; c.globalAlpha *= (e.light ? 0.5 : 0.6) * Math.min(1, e.u / 1.5);
    c.filter = `blur(${Math.round(e.W * 0.018)}px)`;
    for (let i = 0; i < 5; i++) {
      const ang = 0.5 + i * 0.17 + Math.sin(e.u * 0.25 + i) * 0.035, len = e.H * 1.25, w = 40 + i * 14;
      c.save(); c.translate(-e.W * 0.08, -e.H * 0.05); c.rotate(ang);
      const g = c.createLinearGradient(0, 0, len, 0); g.addColorStop(0, 'rgba(255,240,200,0.35)'); g.addColorStop(1, 'rgba(255,240,200,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.lineTo(len, -w); c.lineTo(len, w); c.closePath(); c.fill(); c.restore();
    }
    c.restore();
  } },
  lanterns: { name: 'Hanging lanterns', draw(c, e) {
    const xs = [0.16, 0.5, 0.84], hs = [0.14, 0.08, 0.16];
    xs.forEach((fx, i) => {
      const ang = Math.sin(e.u * 1.1 + i * 1.7) * 0.05, x = e.W * fx, y = e.H * hs[i], s = e.W * 0.045;
      c.save(); c.translate(x, 0); c.rotate(ang); c.translate(-x, 0); c.globalAlpha *= Math.min(1, e.u / 1);
      O.lantern(c, x, y, s, e.p.line || '#C9A45C', `rgba(255,214,140,${0.45 + 0.12 * Math.sin(e.u * 2.3 + i)})`); c.restore();
    });
  } },
  mughal_arch: { name: 'Mughal arch', draw(c, e) {
    const k = easeInOut(clamp(e.u / 2.4, 0, 1)), w = e.W * 0.84, h = e.H * 0.8, x = (e.W - w) / 2, y = e.H * 0.1;
    c.save(); c.strokeStyle = e.p.line || '#B8955A'; c.lineWidth = 3; c.globalAlpha *= 0.9;
    c.setLineDash([4000 * k, 4000]); O.archPath(c, x, y, w, h); c.stroke(); c.restore();
  } },
  jharokha: { name: 'Jharokha corners', draw(c, e) {
    const k = easeOut(clamp(e.u / 1.6, 0, 1)), s = e.W * 0.22 * k, m = e.W * 0.06, col = e.light ? mix(e.p.line || '#B8955A', '#000000', 0.2) : e.p.line || '#D8BC84';
    if (s < 1) return;
    c.save(); c.globalAlpha *= k;
    const lw = Math.max(2.5, e.W * 0.004);
    O.bracket(c, m, m, s, 0, col, lw); O.bracket(c, e.W - m, m, s, Math.PI / 2, col, lw); O.bracket(c, e.W - m, e.H - m, s, Math.PI, col, lw); O.bracket(c, m, e.H - m, s, -Math.PI / 2, col, lw);
    c.restore();
  } },
  geometric: { name: 'Islamic geometry', draw(c, e) {
    c.save(); c.globalAlpha *= 0.13 * Math.min(1, e.u / 1.5); c.translate(e.W / 2, e.H * 0.22); c.rotate(e.u * 0.05);
    for (let k = 0; k < 3; k++) O.star8(c, 0, 0, e.W * (0.18 + k * 0.12), e.p.line || '#B8955A', false, 2);
    c.restore();
  } },
  curtains: { name: 'Opening curtains', over: true, holdText: 1.1, draw(c, e) {
    const k = easeInOut(clamp(e.u / 1.8, 0, 1)); if (k >= 1) return;
    const col = e.p.curtain || '#7A1E2C', half = e.W / 2, open = half * k;
    for (const side of [-1, 1]) {
      c.save(); const x0 = side < 0 ? -open : half + open;
      const g = c.createLinearGradient(x0, 0, x0 + half, 0);
      for (let f = 0; f <= 8; f++) g.addColorStop(f / 8, f % 2 ? col : mix(col, '#000000', 0.28));
      c.fillStyle = g; c.fillRect(x0, 0, half, e.H);
      c.fillStyle = e.p.line || '#C9A45C'; c.fillRect(side < 0 ? x0 + half - 8 : x0, 0, 8, e.H); // gold trim on the inner edge
      c.restore();
    }
  } },
  floral_corners: { name: 'Floral corners', draw(c, e) {
    const pal = { leaf: '#6E8B5A', flower: e.p.flower || '#E9B0B5', flowerDark: e.p.flowerDark || '#B65A68', bud: '#F3D8A8' }, s = e.W * 0.3;
    c.save(); c.globalAlpha *= Math.min(1, e.u / 1.2);
    O.cluster(c, e.W * 0.08, e.W * 0.08, s, pal, 0.7 + Math.sin(e.u * 0.8) * 0.03, 4);
    O.cluster(c, e.W * 0.92, e.H - e.W * 0.08, s, pal, 0.7 + Math.PI + Math.sin(e.u * 0.8 + 1) * 0.03, 9);
    c.restore();
  } },
};

/** Draws a page's object animations: the layer under the words ('under') or over everything ('over'). */
// more page animations for the motion library (12f): each stays at the edges or behind the words, moves slowly
Object.assign(OBJ_FX, {
  marigold: { name: 'Falling marigolds', draw(c, e) {
    const R = rng(e.seed + 11), n = Math.round(10 * e.amount);
    for (let i = 0; i < n; i++) {
      // marigolds fall near the sides, so the middle (where the words are) stays clear
      const side = i % 2 ? R() * 0.22 : 0.78 + R() * 0.22, x0 = side * e.W, sp = 45 + R() * 45, ph = R(), r = 15 + R() * 10;
      const y = ((ph * (e.H + 120) + e.u * sp) % (e.H + 120)) - 60, x = x0 + Math.sin(e.u * 0.7 + ph * 8) * 22;
      c.save(); c.translate(x, y); c.rotate(e.u * (0.5 + R() * 0.5) + ph * 6); c.globalAlpha *= 0.95;
      for (let k = 0; k < 3; k++) { // three rings of ruffled petals
        const rr = r * (1 - k * 0.28), col = ['#E8892A', '#F2A33A', '#FBC04E'][k];
        c.fillStyle = col; c.beginPath();
        for (let j = 0; j <= 24; j++) { const ang = (j / 24) * Math.PI * 2, w = rr * (0.85 + 0.15 * Math.sin(j * 3 + k)); c.lineTo(Math.cos(ang) * w, Math.sin(ang) * w); }
        c.fill();
      }
      c.restore();
    }
  } },
  doves: { name: 'Doves flying', draw(c, e) {
    const n = Math.max(1, Math.round(3 * e.amount)), col = e.light ? 'rgba(255,255,255,0.95)' : 'rgba(250,246,236,0.95)', edge = e.light ? 'rgba(120,110,100,0.35)' : 'rgba(0,0,0,0.25)';
    for (let i = 0; i < n; i++) {
      const per = 14 + i * 3, k = ((e.u + i * 4.3) % per) / per; // each dove crosses the top of the page, then returns later
      const x = -80 + k * (e.W + 160), y = e.H * (0.07 + i * 0.045) + Math.sin(k * Math.PI * 2) * 22, s = e.W * (0.032 - i * 0.004);
      const flap = Math.sin(e.u * 7 + i * 2);
      c.save(); c.translate(x, y); c.globalAlpha *= Math.min(1, e.u / 1) * Math.min(1, Math.sin(k * Math.PI) * 3);
      c.fillStyle = col; c.strokeStyle = edge; c.lineWidth = 1.2;
      c.beginPath(); c.ellipse(0, 0, s * 1.1, s * 0.42, -0.1, 0, Math.PI * 2); c.fill(); c.stroke(); // body
      c.beginPath(); c.arc(s * 1.05, -s * 0.18, s * 0.3, 0, Math.PI * 2); c.fill(); c.stroke(); // head
      for (const side of [-1, 1]) { // wings, beating
        c.beginPath(); c.moveTo(-s * 0.2, -s * 0.1);
        c.quadraticCurveTo(-s * 0.5, -s * (0.6 + 1.4 * flap * side * 0.5 + 0.6), -s * 1.4, -s * (0.4 + flap * side * 0.9));
        c.quadraticCurveTo(-s * 0.6, -s * 0.1, s * 0.3, -s * 0.05); c.fill(); c.stroke();
      }
      c.beginPath(); c.moveTo(-s * 1, 0); c.lineTo(-s * 1.7, -s * 0.25); c.lineTo(-s * 1.65, s * 0.2); c.closePath(); c.fill(); // tail
      c.restore();
    }
  } },
  diyas: { name: 'Glowing diyas', draw(c, e) {
    const xs = [0.12, 0.3, 0.7, 0.88].slice(0, Math.max(2, Math.round(4 * Math.min(1, e.amount)))), y = e.H * 0.955, s = e.W * 0.045;
    xs.forEach((fx, i) => {
      const x = e.W * fx, fl = 0.85 + 0.15 * Math.sin(e.u * 9 + i * 2.3) * Math.sin(e.u * 5.3 + i);
      c.save(); c.globalAlpha *= Math.min(1, e.u / 1);
      const g = c.createRadialGradient(x, y - s * 1.2, 0, x, y - s * 1.2, s * 4); g.addColorStop(0, `rgba(255,190,90,${0.38 * fl})`); g.addColorStop(1, 'rgba(255,190,90,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y - s * 1.2, s * 4, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#9C5A2C'; c.beginPath(); c.ellipse(x, y, s * 1.2, s * 0.45, 0, 0, Math.PI); c.fill(); // clay lamp
      c.fillStyle = '#C47A3E'; c.beginPath(); c.ellipse(x, y, s * 1.2, s * 0.18, 0, 0, Math.PI * 2); c.fill();
      const fg = c.createLinearGradient(x, y - s * 1.6 * fl, x, y); fg.addColorStop(0, '#FFF6C8'); fg.addColorStop(0.5, '#FFC24A'); fg.addColorStop(1, '#E8641E');
      c.fillStyle = fg; c.beginPath(); c.moveTo(x, y - s * 1.6 * fl); c.quadraticCurveTo(x + s * 0.42, y - s * 0.5, x, y - s * 0.12); c.quadraticCurveTo(x - s * 0.42, y - s * 0.5, x, y - s * 1.6 * fl); c.fill();
      c.restore();
    });
  } },
  butterflies: { name: 'Butterflies', draw(c, e) {
    const R = rng(e.seed + 13), n = Math.max(1, Math.round(3 * e.amount)), cols = ['#E8A6B8', '#B9C8F0', '#F2CF7A'];
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 0.12 : 0.88, bx = e.W * side, by = e.H * (0.25 + R() * 0.55), ph = R() * 6;
      const x = bx + Math.sin(e.u * 0.5 + ph) * e.W * 0.07, y = by + Math.sin(e.u * 0.8 + ph * 2) * e.H * 0.04, s = e.W * 0.026, f = Math.abs(Math.sin(e.u * 6 + ph));
      c.save(); c.translate(x, y); c.rotate(Math.sin(e.u * 0.5 + ph) * 0.3); c.globalAlpha *= 0.9 * Math.min(1, e.u / 1);
      c.fillStyle = cols[i % 3];
      for (const sd of [-1, 1]) { c.save(); c.scale(sd * (0.25 + 0.75 * f), 1); c.beginPath(); c.ellipse(s * 0.75, -s * 0.4, s * 0.8, s * 0.55, -0.5, 0, Math.PI * 2); c.ellipse(s * 0.55, s * 0.45, s * 0.5, s * 0.38, 0.5, 0, Math.PI * 2); c.fill(); c.restore(); }
      c.fillStyle = 'rgba(60,40,40,0.7)'; c.fillRect(-s * 0.07, -s * 0.7, s * 0.14, s * 1.4);
      c.restore();
    }
  } },
});

function drawObjects(c, scene, u, layer) {
  const list = (scene.objects || []).filter((o) => OBJ_FX[o.id] && !!OBJ_FX[o.id].over === (layer === 'over'));
  const parts = (Array.isArray(scene.particles) ? scene.particles.slice(0, 4) : []).filter((s) => PARTICLE_KINDS[s.kind] && (s.layer === 'over') === (layer === 'over'));
  if ((scene.atmos || []).length) drawAtmos(c, scene, Math.max(0, u), layer);
  if (!list.length && !parts.length) return;
  const { W, H } = FORMATS[scene.format];
  const p = scenePalette(scene);
  const lums = scene.elements.filter((e) => e.type === 'text' && e._bgLum != null).map((e) => e._bgLum);
  const light = lums.length ? lums.reduce((a, b) => a + b, 0) / lums.length > 0.5 : relLum(hexToRgb(p.bg || '#ffffff')) > 0.5;
  // animations behind the words keep clear of them: drawn on their own layer, with a soft hole where the text is
  const ink = layer === 'under' ? scene.elements.filter((e) => e.type === 'text' && !e.hidden && e._ink && e.text.trim()).map((e) => e._ink) : [];
  const target = ink.length ? fxObjLayer(c) : null, x = target ? target.getContext('2d') : c;
  if (target) { const m = c.getTransform(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, target.width, target.height); x.setTransform(m); x.globalAlpha = c.globalAlpha; }
  for (const o of list) {
    x.save();
    OBJ_FX[o.id].draw(x, { W, H, u: Math.max(0, u), p, light, amount: AMOUNTS[o.amount] || 1, seed: 31 + (o.seed || 0), o, scene });
    x.restore();
  }
  for (const s of parts) drawParticles(x, s, Math.max(0, u), W, H);
  if (target) {
    x.save(); x.globalCompositeOperation = 'destination-out'; x.filter = `blur(${Math.round(28 * c.getTransform().a)}px)`; x.fillStyle = '#000';
    for (const i of ink) x.fillRect(i.x - 26, i.y - 18, i.w + 52, i.h + 36);
    x.restore();
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.drawImage(target, 0, 0); c.restore();
  }
}
const FX_OBJ = new Map();
function fxObjLayer(c) {
  const k = `${c.canvas.width}x${c.canvas.height}`;
  if (!FX_OBJ.has(k)) { const cv = document.createElement('canvas'); cv.width = c.canvas.width; cv.height = c.canvas.height; FX_OBJ.set(k, cv); }
  return FX_OBJ.get(k);
}
/** Extra wait before the words when an object needs the stage first (curtains opening). */
const objectsHold = (scene) => Math.max(0, ...(scene.objects || []).map((o) => (OBJ_FX[o.id] && OBJ_FX[o.id].holdText) || 0));
if (typeof window !== 'undefined') Object.assign((window.QI_DEBUG ||= {}), { OBJ_FX, DECOR, fxImages }); // for checks and tests
