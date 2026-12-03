// ───────────────────────────── layout engine + renderer ─────────────────────────────
// One renderer draws the editor preview, the exports and every video frame, so they always match.

const imgCache = new Map();
function getImage(src) {
  if (!src) return null;
  let im = imgCache.get(src);
  if (!im) { im = new Image(); im.decoding = 'async'; im.src = src; imgCache.set(src, im); }
  return im.complete && im.naturalWidth ? im : null;
}
function loadSceneImages(scene) {
  const srcs = Object.values(scene.assets || {});
  return Promise.all(srcs.map((s) => new Promise((res) => { const im = new Image(); im.onload = im.onerror = () => { imgCache.set(s, im); res(); }; im.src = s; })));
}

const pairingOf = (scene) => {
  if (scene.pairing) return PAIRINGS[scene.pairing] || PAIRINGS.royal;
  const t = tplById(scene.template);
  return t.fonts ? { label: 'Design', ...t.fonts } : PAIRINGS[t.pairing] || PAIRINGS.royal;
};
const CONNECTOR = /^(&|and|weds|with|×)$/i;
const connFont = (scene) => { const p = pairingOf(scene); return FONTS[p.display]?.kind === 'serif' ? p.display : 'Cormorant Garamond'; };

function resolveFont(scene, el) {
  if (el.type !== 'text') return null;
  const hasArabic = ARABIC_RE.test(el.text);
  if (hasArabic) {
    if (el.font && FONTS[el.font]?.arabic) return el.font;
    return el.role === 'arabic' || /[ً-ْٰ]/.test(el.text) ? 'Amiri' : 'Noto Nastaliq Urdu';
  }
  if (el.font && !FONTS[el.font]?.arabic) return el.font;
  const p = pairingOf(scene);
  const k = el.fontKey === 'arabic' ? 'display' : el.fontKey;
  const fam = k === 'serifBody' ? p.serifBody || p.display : p[k] || p.display;
  return FONTS[fam]?.arabic ? p.display : fam;
}

function baseSize(scene, el, fam) {
  const r = roleOf(scene.template, el.role);
  let s = r.size;
  const kind = FONTS[fam]?.kind;
  if (el.role === 'names' && kind !== 'script') s *= 0.72;
  if (el.role !== 'names' && kind === 'script') s *= 1.35; // scripts read small at the same size
  if (fam === 'Cinzel' && el.upper) s *= 0.92;
  return s * (el.scale || 1);
}

function setFont(c, fam, weight, size, ls, rtl) {
  c.font = `${weight} ${size}px ${fontStack(fam)}`;
  c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.direction = rtl ? 'rtl' : 'ltr';
  if ('letterSpacing' in c) c.letterSpacing = `${ls || 0}px`;
}
/** Ink width: script swashes often reach past the advance width, so use the real glyph bounds. */
function measure(c, s) { const m = c.measureText(s); return Math.max(m.width, (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || 0)); }
function wrapWords(c, words, maxW) {
  const rows = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (!cur || measure(c, t) <= maxW) cur = t; else { rows.push(cur); cur = w; } }
  rows.push(cur); return rows;
}

/** Wraps and fits one text element into maxW. Long words and long names shrink instead of clipping. */
function layoutText(c, scene, el, maxW, fitScale = 1) {
  const fam = resolveFont(scene, el);
  const isAr = ARABIC_RE.test(el.text);
  const fm = FONTS[fam] || {};
  const r = ROLES[el.role] || ROLES.custom;
  const weight = fm.weights ? (fm.weights.includes(el.weight) ? el.weight : fm.weights.reduce((a, b) => (Math.abs(b - el.weight) < Math.abs(a - el.weight) ? b : a))) : el.weight;
  const ls = isAr ? 0 : el.ls || 0;
  const lhMul = fm.tall ? Math.max(el.lh, 2.0) : isAr ? Math.max(el.lh, 1.6) : el.lh;
  let fs = baseSize(scene, el, fam) * fitScale;
  const raw = el.upper && !isAr ? el.text.toUpperCase() : el.text;
  const paras = raw.split('\n').map((s) => s.trim()).filter((s, i, a) => s || a.length === 1);
  let lines = [], shrunk = 1;
  for (let pass = 0; pass < 4; pass++) {
    lines = [];
    let worst = 1;
    for (const para of paras) {
      const conn = el.role === 'names' && CONNECTOR.test(para);
      const size = conn ? fs * 0.42 : fs;
      setFont(c, conn ? connFont(scene) : fam, conn ? 400 : weight, size, ls, isAr);
      const whole = measure(c, para);
      if (el.role === 'names' && !conn && whole > maxW && whole * 0.7 <= maxW && (size * maxW) / whole >= r.min * 1.15) { worst = Math.min(worst, maxW / whole); lines.push({ text: para, size, w: whole }); continue; }
      const words = para.split(/\s+/);
      for (const w of words) { const ww = measure(c, w); if (ww > maxW) worst = Math.min(worst, maxW / ww); }
      let rows = wrapWords(c, words, maxW);
      // balance multi-line paragraphs so no line ends with a lonely word
      if (rows.length > 1 && el.role !== 'names') {
        let lo = maxW * 0.45, hi = maxW;
        for (let k = 0; k < 12; k++) { const mid = (lo + hi) / 2; if (wrapWords(c, words, mid).length > rows.length) lo = mid; else hi = mid; }
        rows = wrapWords(c, words, Math.min(maxW, hi + 1));
      }
      for (const r of rows) lines.push({ text: r, size, w: measure(c, r), conn });
    }
    if (worst >= 0.999) break;
    fs *= worst * 0.985; shrunk *= worst * 0.985;
  }
  // real glyph metrics per line: the baseline sits where the font expects it, and the block grows
  // if a swash or a Nastaliq descender reaches outside its line
  let sum = 0, maxLine = 0, inkTop = Infinity, inkBot = -Infinity;
  for (const ln of lines) {
    setFont(c, ln.conn ? connFont(scene) : fam, ln.conn ? 400 : weight, ln.size, ls, isAr);
    const m = c.measureText(ln.text);
    const fA = m.fontBoundingBoxAscent ?? ln.size * 0.8, fD = m.fontBoundingBoxDescent ?? ln.size * 0.2;
    ln.left = m.actualBoundingBoxLeft || 0;
    ln.w = Math.max(1, (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || m.width));
    ln.lh = ln.size * (ln.conn ? 1.2 : lhMul);
    ln.base = (ln.lh - (fA + fD)) / 2 + fA;
    ln.top = sum;
    inkTop = Math.min(inkTop, sum + ln.base - (m.actualBoundingBoxAscent ?? fA));
    inkBot = Math.max(inkBot, sum + ln.base + (m.actualBoundingBoxDescent ?? fD));
    sum += ln.lh; maxLine = Math.max(maxLine, ln.w);
  }
  const padTop = Math.max(0, -inkTop), padBot = Math.max(0, inkBot - sum);
  const h = padTop + sum + padBot;
  return { fam, weight, ls, fs, lines, h, w: maxLine, rtl: isAr, shrunk, minOk: fs >= r.min * 0.999, padTop, inkTop: inkTop + padTop, inkH: inkBot - inkTop };
}

function alignOf(scene, el) {
  if (el.align && el.align !== 'auto') return el.align;
  return tplById(scene.template).align || 'center';
}

function elHeight(scene, el, L) {
  if (el.type === 'text') return L.h;
  if (el.type === 'decor') return el.h * (el.scale || 1);
  if (el.type === 'photo') return photoSize(el).h;
  return 0;
}
function photoSize(el) { const s = el.size || 320; return el.shape === 'arch' ? { w: s, h: s * 1.25 } : el.shape === 'rect' ? { w: s * 1.3, h: s } : { w: s, h: s }; }

const measureCanvas = document.createElement('canvas').getContext('2d');

/**
 * Places every element. Auto elements stack inside the template's text column, centred vertically;
 * when they don't fit, fonts and gaps shrink together (never below each role's readable minimum).
 */
function layoutScene(scene) {
  const fmt = FORMATS[scene.format];
  const { W, H } = fmt;
  const t = tplById(scene.template);
  const c = measureCanvas;
  const safe = safeRect(scene.format);
  let colR = bgTextArea(scene) || t.column(W, H);
  // never let the column leave the safe area
  const x0 = Math.max(colR.x, safe.x), y0 = Math.max(colR.y, safe.y);
  colR = { x: x0, y: y0, w: Math.min(colR.x + colR.w, safe.x + safe.w) - x0, h: Math.min(colR.y + colR.h, safe.y + safe.h) - y0 };
  const flow = scene.elements.filter((e) => e.auto && !e.hidden && (e.type === 'text' || e.type === 'photo' || (e.type === 'decor' && e.inFlow)));
  let f = 1, g = scene.spacing ?? 1, total = 0, items = [];
  for (let iter = 0; iter < 10; iter++) {
    items = flow.map((el) => {
      const L = el.type === 'text' ? layoutText(c, scene, el, colR.w, f) : null;
      // a font may not shrink below its readable minimum; the validator reports overflow instead
      if (L && !L.minOk && f < 1) { const r = ROLES[el.role] || ROLES.custom; const base = baseSize(scene, el, L.fam); const fmin = Math.min(1, r.min / base); return { el, L: layoutText(c, scene, el, colR.w, Math.max(f, fmin)) }; }
      return { el, L };
    });
    total = items.reduce((s, it, i) => s + (i ? (GAP[it.el.type === 'decor' ? 'divider' : it.el.type === 'photo' ? 'photo' : it.el.role] ?? 30) * g + (it.el.type === 'photo' || items[i - 1].el.type === 'photo' ? 36 * g : 0) : 0) + elHeight(scene, it.el, it.L) * (it.el.type === 'text' ? 1 : f), 0);
    if (total <= colR.h) break;
    const k = Math.pow(colR.h / total, 0.85);
    f *= Math.max(0.75, k); g = Math.max(0.45, g * Math.max(0.7, k));
  }
  scene._fit = { f, g, overflow: total > colR.h + 1, col: colR, total };
  let y = colR.y + Math.max(0, (colR.h - total) / 2);
  items.forEach((it, i) => {
    const el = it.el;
    if (i) y += (GAP[el.type === 'decor' ? 'divider' : el.type === 'photo' ? 'photo' : el.role] ?? 30) * g + (el.type === 'photo' || items[i - 1].el.type === 'photo' ? 36 * g : 0);
    if (el.type === 'text') {
      el._L = it.L; el._box = { x: colR.x, y, w: colR.w, h: it.L.h };
      el.x = colR.x; el.y = y; el.w = colR.w;
    } else {
      const k = el.type === 'decor' ? (el.scale || 1) * f : f;
      const ps0 = el.type === 'photo' ? photoSize(el) : { w: el.w, h: el.h };
      const ps = { w: ps0.w * k, h: ps0.h * k };
      const w = Math.min(ps.w, colR.w), h = ps.h * (w / ps.w);
      const al = alignOf(scene, el);
      const x = al === 'left' ? colR.x : al === 'right' ? colR.x + colR.w - w : colR.x + (colR.w - w) / 2;
      el._box = { x, y, w, h }; el.x = x; el.y = y;
      y += h; return;
    }
    y += it.L.h;
  });
  // manually placed elements
  for (const el of scene.elements) {
    if (flow.includes(el) || el.hidden) continue;
    if (el.type === 'text') {
      const L = layoutText(c, scene, el, el.w || colR.w, 1);
      el._L = L; el._box = { x: el.x, y: el.y, w: el.w || colR.w, h: L.h };
    } else if (el.type === 'photo') { const ps = photoSize(el); el._box = { x: el.x, y: el.y, w: ps.w, h: ps.h }; }
    else { const k = el.scale || 1; el._box = { x: el.x, y: el.y, w: el.w * k, h: el.h * k }; }
  }
  // ink boxes: where the letters actually are (used for overlap and contrast checks)
  for (const el of scene.elements) {
    if (el.hidden || !el._box) continue;
    if (el.type !== 'text') { el._ink = { ...el._box }; continue; }
    const L = el._L, b = el._box, al = L.rtl && alignOf(scene, el) === 'left' ? 'right' : alignOf(scene, el);
    let minX = Infinity, maxX = -Infinity;
    for (const ln of L.lines) {
      const lx = al === 'left' ? b.x : al === 'right' ? b.x + b.w - ln.w : b.x + (b.w - ln.w) / 2;
      ln.x = lx; minX = Math.min(minX, lx); maxX = Math.max(maxX, lx + ln.w);
    }
    el._ink = { x: minX, y: b.y + L.inkTop, w: Math.max(0, maxX - minX), h: Math.max(0, L.inkH) };
  }
  return scene;
}

// ───── background (cached) ─────
const bgCache = new Map();
function bgKey(scene, scale) { const b = scene.bg; return [scene.template, scene.variant, scene.format, b.kind, b.color, b.asset, b.dim, scale].join('|'); }
function drawBackground(c, scene, scale) {
  if (scene.bg.kind === 'video') return drawVideoBackground(c, scene);
  const key = bgKey(scene, scale);
  let cv = bgCache.get(key);
  if (!cv) {
    const { W, H } = FORMATS[scene.format];
    cv = document.createElement('canvas'); cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
    const x = cv.getContext('2d'); x.scale(scale, scale);
    const t = tplById(scene.template), p = paletteOf(t, scene.variant);
    if (scene.bg.kind === 'color') {
      O.fillBg(x, W, H, scene.bg.color, mix(scene.bg.color, '#000000', 0.08));
      x.save(); x.strokeStyle = p.line || '#B89B68'; x.lineWidth = 1.5; x.strokeRect(W * 0.05, W * 0.05, W * 0.9, H - W * 0.1); x.restore();
    } else if (scene.bg.kind === 'image' && getImage(scene.assets[scene.bg.asset])) {
      const im = getImage(scene.assets[scene.bg.asset]);
      const k = Math.max(W / im.naturalWidth, H / im.naturalHeight);
      x.drawImage(im, (W - im.naturalWidth * k) / 2, (H - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k);
      x.fillStyle = `rgba(0,0,0,${scene.bg.dim ?? 0.35})`; x.fillRect(0, 0, W, H);
      O.frame(x, W, H, W * 0.04, p.line || '#D8BC84', 2, 10);
    } else {
      t.paint(x, W, H, p);
    }
    if (bgCache.size > 40) bgCache.delete(bgCache.keys().next().value);
    if (scene.bg.kind !== 'image' || getImage(scene.assets[scene.bg.asset])) bgCache.set(key, cv);
  }
  c.drawImage(cv, 0, 0, cv.width / scale, cv.height / scale);
}

/** Animated background: the video fills the card (never cached), then a soft dim and a fine frame. */
function drawVideoBackground(c, scene) {
  const { W, H } = FORMATS[scene.format];
  const p = paletteOf(tplById(scene.template), scene.variant);
  c.fillStyle = p.bg || '#111'; c.fillRect(0, 0, W, H);
  const src = mediaSource(scene, scene.bg.media);
  if (src) drawFit(c, src, { x: 0, y: 0, w: W, h: H }, true);
  if (scene.bg.dim) { c.fillStyle = `rgba(0,0,0,${scene.bg.dim})`; c.fillRect(0, 0, W, H); }
  if (scene.bg.frame !== false) O.frame(c, W, H, W * 0.04, p.line || '#D8BC84', 2, 10);
}

function decorColor(scene, el) {
  if (el.color && el.color !== 'auto') return el.color;
  const p = paletteOf(tplById(scene.template), scene.variant);
  return p.line || p.accent;
}

function drawPhoto(c, scene, el, b) {
  const im = getImage(scene.assets[el.asset]);
  const p = paletteOf(tplById(scene.template), scene.variant);
  c.save();
  const path = () => {
    c.beginPath();
    if (el.shape === 'arch') { O.roundArchPath(c, b.x, b.y, b.w, b.h); c.closePath(); }
    else if (el.shape === 'rect') { const r = 18; c.roundRect ? c.roundRect(b.x, b.y, b.w, b.h, r) : c.rect(b.x, b.y, b.w, b.h); }
    else c.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, Math.PI * 2);
  };
  path(); c.save(); c.clip();
  if (im) {
    const k = Math.max(b.w / im.naturalWidth, b.h / im.naturalHeight);
    c.drawImage(im, b.x + (b.w - im.naturalWidth * k) / 2, b.y + (b.h - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k);
  } else { c.fillStyle = rgba(p.ink || '#888', 0.15); c.fillRect(b.x, b.y, b.w, b.h); }
  c.restore();
  if (el.frame !== false) { path(); c.strokeStyle = decorColor(scene, el); c.lineWidth = 5; c.stroke(); }
  c.restore();
}

function drawText(c, scene, el) {
  const L = el._L, b = el._box;
  if (!L) return;
  const col = el._color || '#000';
  if (el.panel && el._ink) {
    const i = el._ink, pad = 22;
    c.save(); c.fillStyle = el._panelColor || 'rgba(255,255,255,0.75)';
    c.beginPath(); c.roundRect ? c.roundRect(i.x - pad, i.y - pad * 0.7, i.w + pad * 2, i.h + pad * 1.4, 16) : c.rect(i.x - pad, i.y - pad * 0.7, i.w + pad * 2, i.h + pad * 1.4); c.fill(); c.restore();
  }
  c.save();
  c.fillStyle = col;
  if (el._shadow) { c.shadowColor = el._shadow; c.shadowBlur = 10; c.shadowOffsetY = 1; }
  for (const ln of L.lines) {
    setFont(c, ln.conn ? connFont(scene) : L.fam, ln.conn ? 400 : L.weight, ln.size, L.ls, L.rtl);
    c.fillText(ln.text, ln.x + ln.left, b.y + L.padTop + ln.top + ln.base);
  }
  c.restore();
}

// ───── auto colour: sample what is actually under each text block ─────
const sampleCv = document.createElement('canvas');
let sampleKey = '', sampleData = null;
const SAMPLE_SCALE = 0.25;
function underlaySample(scene) {
  const { W, H } = FORMATS[scene.format];
  const vids = hasVideo(scene);
  // things laid out in the text flow (dividers, photos placed with the text) never sit under the words,
  // so leaving them out keeps this cache valid while someone types (a video background samples 6 frames)
  const under = scene.elements.filter((e) => e.type !== 'text' && !e.hidden && e._box && !(e.auto && (e.type === 'photo' || e.inFlow)));
  const key = bgKey(scene, SAMPLE_SCALE) + JSON.stringify(under.map((e) => [e.id, e._box, e.color, e.kind, e.shape, e.asset, e.media])) + (vids ? JSON.stringify(Object.values(scene.media).map((m) => [m.src, !!MEDIA.frames.get(m.src)])) : '');
  if (key === sampleKey && sampleData) return sampleData;
  sampleCv.width = Math.round(W * SAMPLE_SCALE); sampleCv.height = Math.round(H * SAMPLE_SCALE);
  const c = sampleCv.getContext('2d', { willReadFrequently: true });
  // with animation, judge contrast on several frames across the loop
  const n = vids ? FRAME_SAMPLES : 1, out = [];
  for (let k = 0; k < n; k++) {
    MEDIA.sampleFrame = vids ? k : -1;
    c.setTransform(SAMPLE_SCALE, 0, 0, SAMPLE_SCALE, 0, 0);
    drawBackground(c, scene, SAMPLE_SCALE);
    for (const el of under) drawNonText(c, scene, el, el._box);
    out.push({ data: c.getImageData(0, 0, sampleCv.width, sampleCv.height), w: sampleCv.width, h: sampleCv.height });
  }
  MEDIA.sampleFrame = -1;
  sampleData = out; sampleKey = key;
  return sampleData;
}
function lumsIn(sample, r) {
  const k = SAMPLE_SCALE, out = [];
  const x0 = clamp(Math.floor(r.x * k), 0, sample.w - 1), x1 = clamp(Math.ceil((r.x + r.w) * k), 0, sample.w - 1);
  const y0 = clamp(Math.floor(r.y * k), 0, sample.h - 1), y1 = clamp(Math.ceil((r.y + r.h) * k), 0, sample.h - 1);
  const d = sample.data.data;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = (y * sample.w + x) * 4; out.push(relLum([d[i], d[i + 1], d[i + 2]])); }
  return out;
}
/** Worst-case contrast (10th percentile) of a colour against the background pixels under it. */
function worstContrast(lums, hex, panel) {
  if (!lums.length) return 21;
  const tl = relLum(hexToRgb(hex));
  const cs = lums.map((l) => contrastL(tl, panel ? lerp(l, panel.l, panel.a) : l)).sort((a, b) => a - b);
  return cs[Math.floor(cs.length * 0.1)];
}
const needContrast = (el) => (el._L && el._L.fs >= 44 ? 3 : 4.5);

function resolveColors(scene) {
  const sample = underlaySample(scene);
  const p = paletteOf(tplById(scene.template), scene.variant);
  for (const el of scene.elements) {
    if (el.type !== 'text' || el.hidden || !el._ink) continue;
    let lums = sample.flatMap((smp) => lumsIn(smp, el._ink)); // every sampled frame counts
    if (lums.length > 1600) { const st = lums.length / 1600; lums = Array.from({ length: 1600 }, (_, i) => lums[Math.floor(i * st)]); } // an even subsample keeps typing fast
    const avg = lums.reduce((a, b) => a + b, 0) / (lums.length || 1);
    // panel strength: soft by default, stronger each time the check asks for more (busy, bright pictures)
    const pa = el.panelA || 0;
    const panel = el.panel ? { l: avg > 0.35 ? 1 : 0.02, a: avg > 0.35 ? 0.72 + pa : 0.6 + pa } : null;
    if (panel) panel.a = Math.min(0.92, panel.a);
    el._panelColor = panel ? (panel.l > 0.5 ? `rgba(255,255,255,${panel.a})` : `rgba(10,10,10,${panel.a})`) : null;
    const need = needContrast(el);
    const role = roleOf(scene.template, el.role);
    let chosen;
    if (el.color && el.color !== 'auto') chosen = el.color;
    else {
      const prefs = [p[role.colorKey], p.ink, p.accent, p.muted, p.light, p.dark].filter(Boolean);
      chosen = prefs.find((h) => worstContrast(lums, h, panel) >= need) || prefs.reduce((a, b) => (worstContrast(lums, b, panel) > worstContrast(lums, a, panel) ? b : a));
    }
    el._color = chosen;
    el._contrast = worstContrast(lums, chosen, panel);
    el._bgLum = avg;
    // a whisper of shadow on busy photo backgrounds only
    el._shadow = (scene.bg.kind === 'image' || scene.bg.kind === 'video') && !el.panel ? (relLum(hexToRgb(chosen)) > 0.5 ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.5)') : null;
  }
}

function drawNonText(c, scene, el, b) {
  if (el.type === 'photo') drawPhoto(c, scene, el, b);
  else if (el.type === 'decor') {
    const t = tplById(scene.template);
    if (el.kind === 'divider' && t.divider) t.divider(c, b.x + b.w / 2, b.y + b.h / 2, b.w, decorColor(scene, el), paletteOf(t, scene.variant));
    else { const d = DECOR[el.kind]; if (d) d.draw(c, b, decorColor(scene, el)); }
  }
  else if (el.type === 'media') { const src = mediaSource(scene, el.media); if (src) drawFit(c, src, b, false); }
}

/**
 * Draws a scene. opts.scale: pixels per canvas unit. opts.anim(el) -> {a, dy} for video frames.
 * opts.zoom: slow background push for video.
 */
function renderScene(c, scene, opts = {}) {
  const scale = opts.scale || 1;
  const { W, H } = FORMATS[scene.format];
  c.save();
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.clearRect(0, 0, W, H);
  if (opts.zoom && opts.zoom !== 1) { c.save(); c.translate(W / 2, H / 2); c.scale(opts.zoom, opts.zoom); c.translate(-W / 2, -H / 2); drawBackground(c, scene, scale); c.restore(); }
  else drawBackground(c, scene, scale);
  if (opts.under) opts.under(c);
  for (const el of scene.elements) {
    if (el.hidden || !el._box || (opts.only && !opts.only.has(el.id))) continue;
    const an = opts.anim ? opts.anim(el) : null;
    if (an && an.a <= 0.001) continue;
    c.save();
    if (an) { c.globalAlpha = an.a; c.translate(0, an.dy || 0); }
    if (el.type === 'text') drawText(c, scene, el); else drawNonText(c, scene, el, el._box);
    c.restore();
  }
  if (opts.over) opts.over(c);
  c.restore();
}

/** Layout + colour + draw, the normal path. */
function paint(c, scene, opts) { layoutScene(scene); resolveColors(scene); renderScene(c, scene, opts); }

function renderToCanvas(scene, width) {
  const { W, H } = FORMATS[scene.format];
  const scale = width / W;
  const cv = document.createElement('canvas'); cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
  paint(cv.getContext('2d'), scene, { scale });
  return cv;
}
