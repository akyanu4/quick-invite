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
  mask_reveal: { name: 'Mask Reveal', dur: 1.3, anim: (p) => { const e = easeOut(p); return { a: Math.min(1, p * 3), clip: { kind: 'rise', p: e } }; } },
  glow_pulse: { name: 'Glow Pulse', dur: 1.2, anim: (p, t) => { const e = easeOut(p); return { a: e, glow: { color: null, s: (6 + 7 * (0.5 + 0.5 * Math.sin(t * 2.1))) * e } }; } },
  flip3d: { name: '3D Flip', dur: 1.3, anim: (p) => { const e = easeOut(p); return { a: Math.min(1, p * 2.2), sy: Math.max(0.03, e) }; } },
  stroke_draw: { name: 'Stroke Draw', dur: (el) => clamp(charCount(el) * 0.07, 1.6, 3), anim: (p) => (p < 1 ? { a: 1, mask: { p: Math.min(1, p / 0.6), soft: 0.08, stroke: true }, fillA: easeInOut(clamp((p - 0.6) / 0.4, 0, 1)) } : { a: 1 }) },
  dissolve: { name: 'Dissolve', dur: 1.7, anim: (p) => (p < 1 ? { a: 1, dissolve: easeInOut(p) } : { a: 1 }) },
  curtain_reveal: { name: 'Curtain Reveal', dur: 1.4, anim: (p) => { const e = easeInOut(p); return { a: Math.min(1, p * 3), clip: { kind: 'center', p: e } }; } },
  floating: { name: 'Floating Text', dur: 1.3, anim: (p, t) => { const e = easeOut(p); return { a: e, dy: (1 - e) * 14 + Math.sin(t * 1.05) * 3.5 * Math.min(1, t / 1.3) }; } },
  gold_emboss: { name: 'Gold Emboss', dur: 1.4, anim: (p) => { const e = easeOut(p); return { a: e, dy: (1 - e) * 8, emboss: e }; } },
  word_reveal: { name: 'Word Reveal', dur: (el) => clamp(wordCount(el) * 0.3, 0.9, 3), anim: (p) => ({ a: Math.min(1, p * 5), mask: p < 1 ? { p, soft: 0.015, words: true } : null }) },
  slide_reveal: { name: 'Slide Reveal', dur: 1.3, anim: (p, t, el) => { const e = easeOut(p); return { a: e, dx: (1 - e) * (el && el._L && el._L.rtl ? 46 : -46) }; } },
  scale_fade: { name: 'Scale Fade', dur: 1.3, anim: (p) => { const e = easeOut(p); return { a: e, s: 0.9 + 0.1 * e }; } },
  sparkle_reveal: { name: 'Sparkle Reveal', dur: 1.5, anim: (p, t) => { const e = easeOut(p); return { a: e, dy: (1 - e) * 8, sparkle: t < 3.2 ? t : null }; } },
  soft_glow: { name: 'Soft Glow', dur: 1.5, anim: (p) => { const e = easeOut(p); return { a: e, dy: (1 - e) * 8, glow: { color: null, s: 13 * e } }; } },
};
const charCount = (el) => (el && el.text ? el.text.replace(/\s+/g, '').length : 10);
const wordCount = (el) => (el && el.text ? el.text.split(/\s+/).filter(Boolean).length : 3);
function fxOf(scene, el) {
  const id = (el && el.fx) || scene.fx || (scene.reveal === 'blur' ? 'blur' : FX_DEFAULT);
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
    g.addColorStop(0, 'rgba(255,248,225,0)'); g.addColorStop(0.5, 'rgba(255,250,232,0.85)'); g.addColorStop(1, 'rgba(255,248,225,0)');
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
const OBJ_FX = {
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
function drawObjects(c, scene, u, layer) {
  const list = (scene.objects || []).filter((o) => OBJ_FX[o.id] && !!OBJ_FX[o.id].over === (layer === 'over'));
  if (!list.length) return;
  const { W, H } = FORMATS[scene.format];
  const p = scenePalette(scene);
  const lums = scene.elements.filter((e) => e.type === 'text' && e._bgLum != null).map((e) => e._bgLum);
  const light = lums.length ? lums.reduce((a, b) => a + b, 0) / lums.length > 0.5 : relLum(hexToRgb(p.bg || '#ffffff')) > 0.5;
  for (const o of list) {
    c.save();
    OBJ_FX[o.id].draw(c, { W, H, u: Math.max(0, u), p, light, amount: AMOUNTS[o.amount] || 1, seed: 31 + (o.seed || 0) });
    c.restore();
  }
}
/** Extra wait before the words when an object needs the stage first (curtains opening). */
const objectsHold = (scene) => Math.max(0, ...(scene.objects || []).map((o) => (OBJ_FX[o.id] && OBJ_FX[o.id].holdText) || 0));
