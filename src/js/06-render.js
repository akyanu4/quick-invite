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
  const caps = el.upper || (/[A-Z]{2}/.test(el.text) && el.text === el.text.toUpperCase());
  const p = pairingOf(scene);
  const readable = (f) => (caps && FONTS[f]?.kind === 'script' ? (FONTS[p.display]?.kind === 'script' ? 'Cormorant Garamond' : p.display) : f);
  if (el.font && !FONTS[el.font]?.arabic) return readable(el.font);
  const k = el.fontKey === 'arabic' ? 'display' : el.fontKey;
  let fam = k === 'serifBody' ? p.serifBody || p.display : p[k] || p.display;
  fam = readable(fam); // capital letters in a script font can't be read: they take the design's serif
  return FONTS[fam]?.arabic ? p.display : fam;
}

const PHONE_FLOOR = { pre: 31, heading: 46, message: 42, date: 44, time: 31, venue: 42, address: 32, note: 31, custom: 38 };
function baseSize(scene, el, fam) {
  const r = roleOf(scene.template, el.role);
  let s = r.size;
  const kind = FONTS[fam]?.kind;
  if (el.role === 'names' && kind !== 'script') s *= 0.72;
  if (el.role !== 'names' && kind === 'script') s *= 1.35; // scripts read small at the same size
  if (fam === 'Cinzel' && el.upper) s *= 0.92;
  // 9:16 videos are watched on a phone: small lines never start below a readable size
  if (scene.format === 'story' && PHONE_FLOOR[el.role]) s = Math.max(s, PHONE_FLOOR[el.role] * (kind === 'script' && el.role !== 'names' ? 1.3 : 1));
  return s * (el.scale || 1);
}

function setFont(c, fam, weight, size, ls, rtl) {
  c.font = `${weight} ${size}px ${fontStack(fam)}`;
  c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.direction = rtl ? 'rtl' : 'ltr';
  if ('letterSpacing' in c) c.letterSpacing = `${ls || 0}px`;
}
/** Ink width: script swashes often reach past the advance width, so use the real glyph bounds. */
function measure(c, s) { const m = c.measureText(s); return Math.max(m.width, (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || 0)); }
function wrapWords(c, words, maxW, sep = ' ') {
  const rows = []; let cur = '';
  for (const w of words) { const t = cur ? cur + sep + w : w; if (!cur || measure(c, t) <= maxW) cur = t; else { rows.push(cur); cur = w; } }
  rows.push(cur); return rows;
}

/** Wraps and fits one text element into maxW. Long words and long names shrink instead of clipping. */
function layoutText(c, scene, el, maxW, fitScale = 1) {
  if (el.role === 'date' && el.block) { const B = layoutDateBlock(c, scene, el, maxW, fitScale); if (B) return B; }
  const fam = resolveFont(scene, el);
  const isAr = ARABIC_RE.test(el.text);
  const fm = FONTS[fam] || {};
  const r = roleOf(scene.template, el.role); // a design may ask for larger minimum sizes (video stories)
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
    for (let para of paras) {
      const conn = el.role === 'names' && CONNECTOR.test(para);
      const size = conn ? fs * 0.42 : fs;
      setFont(c, conn ? connFont(scene) : fam, conn ? 400 : weight, size, ls, isAr);
      // script fonts have a hair-thin space ("MohammedAyaan"): their words get a wider gap, as in Quick Invitations
      const sep = fm.kind === 'script' && !conn && !isAr ? '\u2002' : ' ';
      if (sep !== ' ') para = para.split(/\s+/).join(sep);
      const whole = measure(c, para);
      if (el.role === 'names' && !conn && !scene._growing && whole > maxW && whole * 0.7 <= maxW && (size * maxW) / whole >= r.min * 1.15) { worst = Math.min(worst, maxW / whole); lines.push({ text: para, size, w: whole }); continue; }
      const words = para.split(/\s+/);
      for (const w of words) { const ww = measure(c, w); if (ww > maxW) worst = Math.min(worst, maxW / ww); }
      let rows = wrapWords(c, words, maxW, sep);
      // balance multi-line paragraphs so no line ends with a lonely word
      if (rows.length > 1 && el.role !== 'names') {
        let lo = maxW * 0.45, hi = maxW;
        for (let k = 0; k < 12; k++) { const mid = (lo + hi) / 2; if (wrapWords(c, words, mid, sep).length > rows.length) lo = mid; else hi = mid; }
        rows = wrapWords(c, words, Math.min(maxW, hi + 1), sep);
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
  if (el.type === 'decor' || el.type === 'media') return el.h * (el.scale || 1);
  if (el.type === 'photo') return photoSize(el).h;
  return 0;
}
function photoSize(el) { const b = photoBox(el); return { w: b.w, h: b.h }; } // shapes and couple pairs: 10c-photo

const measureCanvas = document.createElement('canvas').getContext('2d');

/**
 * Places every element. Auto elements stack inside the template's text column, centred vertically;
 * when they don't fit, fonts and gaps shrink together (never below each role's readable minimum).
 */
/** How much a picture in the text block shrinks when the words must: calligraphy gives way before the words do. */
// pictures in the words' block shrink faster than the words when space is short; calligraphy the frame check moved into the block keeps at least 75% (it is read)
const picK = (el, f) => (el.type === 'media' ? Math.max(el.story === 'art' && el.joined ? 0.75 : 0.45, Math.pow(Math.min(f, 1), 1.8)) : Math.min(f, 1));
/** A soft rounded panel behind the page's words: dark under light text, light under dark text, edges blurred. */
function drawTextPanel(c, scene) {
  const ts = scene.elements.filter((e) => e.type === 'text' && !e.hidden && e._ink && e.text.trim());
  if (!ts.length) return;
  const x0 = Math.min(...ts.map((e) => e._ink.x)), y0 = Math.min(...ts.map((e) => e._ink.y));
  const x1 = Math.max(...ts.map((e) => e._ink.x + e._ink.w)), y1 = Math.max(...ts.map((e) => e._ink.y + e._ink.h));
  const { W } = FORMATS[scene.format], pad = W * 0.045;
  const light = ts.filter((e) => e._color && relLum(hexToRgb(e._color)) > 0.45).length > ts.length / 2;
  c.save();
  c.filter = `blur(${Math.round(W * 0.02)}px)`;
  const strong = scene.panel >= 2; // a second, firmer step when the first one wasn't enough
  c.fillStyle = light ? `rgba(12,10,20,${strong ? 0.66 : 0.46})` : `rgba(255,251,242,${strong ? 0.86 : 0.7})`;
  const x = Math.max(0, x0 - pad), y = y0 - pad, w = Math.min(W, x1 + pad) - x, h = y1 - y0 + pad * 2, r = pad;
  c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); c.fill();
  c.restore();
}
function layoutScene(scene) {
  scene._ornClear = true;
  layoutIn(scene, null);
  // painted ornaments (roses, lanterns, a pavilion, urns) are kept clear when the words fit between them at a readable
  // size; when they don't, the words use the whole area (and may run over a faded pavilion marked behind)
  // (shrinking a little is better than running over the couple, so only a real overflow gives up the clear space)
  if (scene._fit.ornCut && scene._fit.overflow) { scene._ornClear = false; layoutIn(scene, null); }
  // the calm part of the picture is tried first; if the wording doesn't fit there, the design's whole box
  // the designer's whole box when the wording doesn't fit, or would have to shrink a lot, in the calm part
  if (scene._fit.overflow || scene._fit.f < 0.85) {
    const full = bgTextArea(scene, true), calm = scene._fit;
    if (full && full.h > calm.col.h + 20) { layoutIn(scene, full); scene._fit.full = true; if (!scene._fit.overflow && scene._fit.f < calm.f && !calm.overflow) { layoutIn(scene, null); } }
  }
  return scene;
}
function layoutIn(scene, area) {
  const fmt = FORMATS[scene.format];
  const { W, H } = fmt;
  const t = tplById(scene.template);
  const c = measureCanvas;
  const safe = safeRect(scene.format);
  let colR = area || bgTextArea(scene) || t.column(W, H);
  // never let the column leave the safe area
  // a picture's own text area was drawn for that picture: a smaller top and bottom margin is enough there
  const own = !!bgTextArea(scene), sy = own ? Math.min(safe.y, H * 0.045) : safe.y, sb = own ? Math.max(safe.y + safe.h, H * 0.955) : safe.y + safe.h;
  const x0 = Math.max(colR.x, safe.x), y0 = Math.max(colR.y, sy);
  colR = { x: x0, y: y0, w: Math.min(colR.x + colR.w, safe.x + safe.w) - x0, h: Math.min(colR.y + colR.h, sb) - y0 };
  // set by the frame check (13b inspectAndFix): calligraphy landed on a border, so the block keeps clear of that edge
  if (scene.clearTop || scene.clearBottom) {
    // each side at most 35%, the words keep at least 40% of the area; when both press, the bottom limit holds
    // (it keeps the words off the picture below them) and the top step gives way
    const bot = Math.min(Math.max(0, scene.clearBottom || 0), colR.h * 0.35);
    const top = Math.max(0, Math.min(scene.clearTop || 0, colR.h * 0.35, colR.h * 0.6 - bot));
    colR = { ...colR, y: colR.y + top, h: colR.h - top - bot };
  }
  // painted ornaments at the top (corner roses, lanterns) and bottom (pavilion, couple, urns) that reach into the middle
  // of the text area shorten it, so the words sit in the open space between them (layoutScene undoes this if they don't fit)
  let ornCut = false;
  if (scene._ornClear !== false) {
    const band = { x: colR.x + colR.w * 0.2, w: colR.w * 0.6 }; // ornaments only at the far edges don't push the words
    let top = colR.y, bot = colR.y + colR.h;
    for (const e of scene.elements) {
      if (e.hidden || e.type !== 'decor' || e.inFlow || e.keepClear === false || !DECOR[e.kind]?.picture || !e.w) continue;
      const o = { x: e.x, y: e.y, w: e.w * (e.scale || 1), h: (e.h || e.w * DECOR[e.kind].h / DECOR[e.kind].w) * (e.scale || 1) };
      if (o.h > H * 0.8 || o.x + o.w <= band.x || o.x >= band.x + band.w) continue; // a full-card frame (jaali arch) is the background itself
      // its real outline within the band (roses in a corner reach far less into the middle than their box)
      const s = DECOR[e.kind].solid?.(o, band.x, band.x + band.w); if (s === false) continue;
      const oTop = s ? s.top : o.y, oBot = s ? s.bot : o.y + o.h, mid = o.y + o.h / 2;
      if (mid < H * 0.45) top = Math.max(top, oBot + 20); else bot = Math.min(bot, oTop - 20);
    }
    if (bot - top > H * 0.12 && (top > colR.y || bot < colR.y + colR.h)) { colR = { ...colR, y: top, h: bot - top }; ornCut = true; }
  }
  // a fixed picture at the top or bottom of the text area (calligraphy, a monogram) shortens it, so words start clear of it
  for (const e of scene.elements) {
    if (e.hidden || e.behind || e.auto || (e.type !== 'media' && e.type !== 'photo') || !e.w || !e.h) continue;
    const o = { x: e.x, y: e.y, w: e.w * (e.scale || 1), h: e.h * (e.scale || 1) };
    if (o.x + o.w <= colR.x || o.x >= colR.x + colR.w || o.y + o.h <= colR.y || o.y >= colR.y + colR.h) continue;
    const mid = o.y + o.h / 2, gap = 24;
    if (mid < colR.y + colR.h * 0.4) { const ny = o.y + o.h + gap; if (colR.y + colR.h - ny > colR.h * 0.45) { colR.h -= ny - colR.y; colR.y = ny; } }
    else if (mid > colR.y + colR.h * 0.6) { const nb = o.y - gap; if (nb - colR.y > colR.h * 0.45) colR.h = nb - colR.y; }
  }
  // a date shown as a block carries the time inside it, so the time line steps out of the layout
  for (const e of scene.elements) e._absorbed = false;
  const blockDate = scene.elements.find((e) => e.role === 'date' && e.block && !e.hidden && parseDate(e.text));
  const timeEl = blockDate && scene.elements.find((e) => e.role === 'time' && !e.hidden && e.text.trim());
  if (timeEl) { timeEl._absorbed = true; timeEl._L = timeEl._box = timeEl._ink = null; }
  const flow = scene.elements.filter((e) => e.auto && !e.hidden && !e._absorbed && (e.type === 'text' || e.type === 'photo' || ((e.type === 'decor' || e.type === 'media') && e.inFlow)));
  const size = clamp(+scene.textSize || 1, 0.7, 1.6); // the Design tab's Text size slider
  let f = size, g = scene.spacing ?? 1, total = 0, items = [];
  let rows = null; // while growing, each line keeps the number of rows it had at its normal size
  // names may take an extra row each ("Syed Imran / Hussain"); sentences may re-wrap freely;
  // short lines (Bismillah, the title, the date) keep their row count
  const FREE = new Set(['message', 'note', 'address', 'custom']);
  const rowCap = (el) => rows.get(el) + (FREE.has(el.role) ? 1 : el.role === 'names' ? el.text.split('\n').filter((x) => !CONNECTOR.test(x.trim())).length : el.role === 'pre' || el.role === 'heading' || el.role === 'venue' ? 1 : 0);
  const place = () => {
    items = flow.map((el) => {
      // while growing, names grow from the size they really had (often shrunk to keep one line)
      let L = el.type === 'text' ? layoutText(c, scene, el, Math.min(colR.w, el.narrowW || Infinity), rows && rows.nf.has(el) ? (rows.nf.get(el) * f) / rows.f : f) : null;
      if (L && rows && el.role !== 'names' && L.lines.length > rowCap(el)) {
        let lo = rows.f, hi = f; // largest size that still fits on the same number of rows
        const cap = rowCap(el);
        for (let k = 0; k < 7; k++) { const mid = (lo + hi) / 2; if (layoutText(c, scene, el, Math.min(colR.w, el.narrowW || Infinity), mid).lines.length > cap) hi = mid; else lo = mid; }
        L = layoutText(c, scene, el, Math.min(colR.w, el.narrowW || Infinity), lo);
      }
      // a font may not shrink below its readable minimum; the validator reports overflow instead
      if (L && !L.minOk && f < 1) { const r = roleOf(scene.template, el.role); const base = baseSize(scene, el, L.fam); const fmin = Math.min(1, r.min / base); return { el, L: layoutText(c, scene, el, Math.min(colR.w, el.narrowW || Infinity), Math.max(f, fmin)) }; }
      return { el, L };
    });
    total = items.reduce((s, it, i) => s + (i ? (GAP[it.el.type === 'decor' ? 'divider' : it.el.type === 'photo' ? 'photo' : it.el.role] ?? 30) * g + (it.el.type === 'photo' || items[i - 1].el.type === 'photo' ? 36 * g : 0) : 0) + elHeight(scene, it.el, it.L) * (it.el.type === 'text' ? 1 : picK(it.el, f)), 0);
  };
  let grew = false;
  for (let iter = 0; iter < 18; iter++) {
    place();
    if (total <= colR.h) {
      // room to spare: words grow into the free space (owner's rule: they cover at least ~80% of it; at most 1.45x),
      // so a page with a few lines never sits small in a big empty arch
      if (iter === 0 && scene.fill !== false && scene.textSize == null && total < colR.h * 0.8) { // a size set by hand is kept
        const f0 = f, g0 = g;
        rows = new Map(items.filter((it) => it.L).map((it) => [it.el, it.L.lines.length])); rows.f = f0; rows.nf = new Map();
        for (const it of items) if (it.L && it.el.role === 'names') rows.nf.set(it.el, (f0 * Math.max(...it.L.lines.filter((l) => !l.conn).map((l) => l.size))) / (baseSize(scene, it.el, it.L.fam) * f0));
        scene._growing = true;
        // fixed pictures in the text area (calligraphy, a monogram): the growing block must not reach them
        const fixed = scene.elements.filter((e) => !flow.includes(e) && !e.hidden && !e.behind && e.type !== 'text' && e.type !== 'decor' && e.w && e.h)
          .map((e) => ({ x: e.x, y: e.y, w: e.w * (e.scale || 1), h: e.h * (e.scale || 1) }));
        const hits = () => { const y = colR.y + (scene.valign === 'top' ? 0 : Math.max(0, (colR.h - total) / 2)), r = { x: colR.x, y, w: colR.w, h: total }; return fixed.reduce((a, o) => a + overlapArea(r, o), 0); };
        const hit0 = hits();
        // largest size whose page still uses at most ~86% of the text area: up to 1.45x, and 1.9x on animated
        // stories and films, whose painted free space is large
        let lo = f0, hi = size * (scene.story ? 1.9 : 1.45);
        for (let k = 0; k < 7; k++) {
          const mid = (lo + hi) / 2;
          f = mid; g = g0 * Math.min(1.3, Math.sqrt(mid / f0)); place();
          if (total <= colR.h * 0.86 && hits() <= hit0 + 1) lo = mid; else hi = mid;
        }
        f = lo; g = g0 * Math.min(1.3, Math.sqrt(lo / f0)); place();
        if (total > colR.h) { f = f0; g = g0; rows = null; scene._growing = false; place(); }
        scene._growing = false;
        grew = f > f0;
      }
      break;
    }
    const k = Math.pow(colR.h / total, 0.85);
    // tighten the gaps between sections first; the letters shrink only once the gaps are snug
    if (g > (scene.spacing ?? 1) * 0.62) {
      // shrink the gaps by just what is needed (gap space is the total minus the lines themselves)
      const lines = items.reduce((s, it) => s + elHeight(scene, it.el, it.L) * (it.el.type === 'text' ? 1 : Math.min(f, 1)), 0);
      const gaps = Math.max(1, total - lines), need = total - colR.h + 2;
      g = Math.max((scene.spacing ?? 1) * 0.62, g * Math.max(0.5, 1 - need / gaps));
      continue;
    }
    f *= Math.max(0.75, k); g = Math.max(0.45, g * Math.max(0.85, k));
  }
  scene._fit = { f, g, grew, overflow: total > colR.h + 1, col: colR, total, ornCut };
  // centred in the column, or from its top when the design asks (valign 'top': words high under a small arch)
  let y = colR.y + (scene.valign === 'top' ? 0 : Math.max(0, (colR.h - total) / 2));
  items.forEach((it, i) => {
    const el = it.el;
    if (i) y += (GAP[el.type === 'decor' ? 'divider' : el.type === 'photo' ? 'photo' : el.role] ?? 30) * g + (el.type === 'photo' || items[i - 1].el.type === 'photo' ? 36 * g : 0);
    if (el.type === 'text') {
      el._L = it.L; el._box = { x: colR.x, y, w: colR.w, h: it.L.h };
      el.x = colR.x; el.y = y; el.w = colR.w;
    } else {
      const k = (el.type === 'decor' || el.type === 'media' ? el.scale || 1 : 1) * picK(el, f);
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
    if (flow.includes(el) || el.hidden || el._absorbed) continue;
    if (el.type === 'text') {
      const L = layoutText(c, scene, el, el.w || colR.w, 1);
      el._L = L; el._box = { x: el.x, y: el.y, w: el.w || colR.w, h: L.h };
    } else if (el.type === 'photo') { const ps = photoSize(el); el._box = { x: el.x, y: el.y, w: ps.w, h: ps.h }; }
    else { const k = el.scale || 1; el._box = { x: el.x, y: el.y, w: el.w * k, h: el.h * k }; }
  }
  // ink boxes: where the letters actually are (used for overlap and contrast checks)
  for (const el of scene.elements) {
    if (el.hidden || el._absorbed || !el._box) continue;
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
function bgKey(scene, scale) { const b = scene.bg; return [scene.template, scene.variant, scene.format, b.kind, b.color, b.asset, b.dim, b.film, b.scene, scale, artReady(tplById(scene.template)) ? 1 : 0].join('|'); }
function drawBackground(c, scene, scale, time, dur) {
  if (scene.bg.kind === 'video') return drawVideoBackground(c, scene);
  if (scene.bg.kind === 'film') return drawFilmBackground(c, scene, time, dur); // drawn every frame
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
    if ((scene.bg.kind !== 'image' || getImage(scene.assets[scene.bg.asset])) && (scene.bg.kind !== 'template' || artReady(tplById(scene.template)))) bgCache.set(key, cv);
  }
  c.drawImage(cv, 0, 0, cv.width / scale, cv.height / scale);
}

/** Animated background: the video fills the card (never cached), then a soft dim and a fine frame. */
function drawVideoBackground(c, scene) {
  const { W, H } = FORMATS[scene.format];
  const p = scenePalette(scene);
  c.fillStyle = p.bg || '#111'; c.fillRect(0, 0, W, H);
  const src = mediaSource(scene, scene.bg.media);
  if (src) drawFit(c, src, { x: 0, y: 0, w: W, h: H }, true);
  if (scene.bg.dim) { c.fillStyle = `rgba(0,0,0,${scene.bg.dim})`; c.fillRect(0, 0, W, H); }
  if (scene.bg.frame !== false) O.frame(c, W, H, W * 0.04, p.line || '#D8BC84', 2, 10);
}

function decorColor(scene, el) {
  if (el.color && el.color !== 'auto') return el.color;
  const p = scenePalette(scene);
  return p.line || p.accent;
}

function drawPhoto(c, scene, el, b) { drawPhotoCard(c, scene, el, b); }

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
  const MAT = materialFill(c, el, col); // a material (gold foil, pearl…): its fill and glow (12m)
  // effects (12d-effects.js): a soft glow, an embossed edge, or the outline only (Stroke Draw)
  const k = Math.hypot(c.getTransform().a, c.getTransform().b) || 1;
  if (c.__fxGlow && c.__fxGlow.s > 0.2) {
    c.shadowColor = c.__fxGlow.color || (relLum(hexToRgb(col.startsWith('#') ? col : '#000000')) > 0.5 ? 'rgba(255,231,168,0.9)' : 'rgba(255,255,255,0.92)');
    c.shadowBlur = c.__fxGlow.s * k; c.shadowOffsetY = 0;
  }
  const stroke = !!c.__fxStroke;
  if (stroke) { c.strokeStyle = col; c.lineJoin = 'round'; }
  // Adobe-style animators (12d): each letter or word with its own fade, offset, turn, size and blur
  const fc = c.__fxChars;
  const nChars = fc ? L.lines.reduce((a, ln) => a + (ln.parts ? 0 : [...ln.text].filter((ch) => ch.trim()).length), 0) : 0;
  const nWords = fc ? L.lines.reduce((a, ln) => a + (ln.parts ? 0 : ln.text.split(/\s+/).filter(Boolean).length), 0) : 0;
  let strokeOnly = false; // material edges: the same pass, outlines only
  const pass = (fill, ox, oy, styler = null) => {
    let gi = 0, gw = 0;
    for (const ln of L.lines) {
      if (styler && !ln.parts) c.fillStyle = styler(b.y + L.padTop + ln.top + ln.base - ln.size * 0.78, ln.size * 0.95);
      if (ln.parts) { // date block: several runs of type and two hairline rules
        for (const pt of ln.parts) {
          if (pt.rule) { c.save(); c.globalAlpha *= 0.65; c.fillRect(ln.x + pt.dx + ox, b.y + pt.dy + oy, Math.max(1, pt.w), pt.h); c.restore(); continue; }
          setFont(c, pt.fam, pt.weight, pt.size, pt.ls, false);
          if (stroke || strokeOnly) { if (!strokeOnly) c.lineWidth = Math.max(1, pt.size * 0.014); c.strokeText(pt.text, ln.x + pt.dx + ox, b.y + pt.dy + oy); } else c.fillText(pt.text, ln.x + pt.dx + ox, b.y + pt.dy + oy);
        }
        continue;
      }
      setFont(c, ln.conn ? connFont(scene) : L.fam, ln.conn ? 400 : L.weight, ln.size, L.ls, L.rtl);
      if (fc && !stroke && !strokeOnly) {
        if (L.rtl || ln.conn) { c.save(); c.globalAlpha *= fc.fallbackA; c.fillText(ln.text, ln.x + ln.left + ox, b.y + L.padTop + ln.top + ln.base + oy); c.restore(); continue; } // joined scripts are never cut apart
        const chars = [...ln.text], y0 = b.y + L.padTop + ln.top + ln.base + oy, x0 = ln.x + ln.left + ox;
        const nl = chars.filter((ch) => ch.trim()).length; let prefix = '', j = 0, inWord = false;
        for (const ch of chars) {
          const cx = x0 + c.measureText(prefix).width; prefix += ch;
          if (!ch.trim()) { if (inWord) gw++; inWord = false; continue; }
          inWord = true;
          const t = fc.fn({ i: gi, n: nChars, w: gw, nw: nWords, j, nl });
          gi++; j++;
          if (!t || t.a <= 0.003) continue;
          const cw = c.measureText(ch).width, mid = ln.size * 0.32;
          c.save(); c.globalAlpha *= t.a ?? 1;
          c.translate(cx + cw / 2 + (t.dx || 0), y0 - mid + (t.dy || 0));
          if (t.rot) c.rotate(t.rot);
          if (t.s != null && t.s !== 1) c.scale(t.s, t.s);
          if (t.sx != null && t.sx !== 1) c.scale(t.sx, 1);
          if (t.blur > 0.3) c.filter = `blur(${(t.blur * k).toFixed(2)}px)`;
          if (t.mb > 1) { // motion blur: fading copies along the way the letter travels
            const n = 6, a0 = c.globalAlpha;
            for (let g = n; g >= 1; g--) { c.globalAlpha = a0 * (0.5 / n) * (n - g + 1) / 1.2; c.fillText(ch, -cw / 2 - (t.mbDir || 1) * (t.mb * g) / n, mid); }
            c.globalAlpha = a0;
          }
          c.fillText(ch, -cw / 2, mid); c.restore();
        }
        if (inWord) gw++;
        continue;
      }
      if (stroke || strokeOnly) { if (!strokeOnly) c.lineWidth = Math.max(1, ln.size * 0.014); c.strokeText(ln.text, ln.x + ln.left + ox, b.y + L.padTop + ln.top + ln.base + oy); }
      else c.fillText(ln.text, ln.x + ln.left + ox, b.y + L.padTop + ln.top + ln.base + oy);
    }
  };
  const embossK = Math.max(c.__fxEmboss || 0, MAT?.m.emboss || 0);
  if (embossK > 0 && !stroke) { // Gold Emboss: a light edge above-left, a soft shade below-right
    const e = embossK, ga = c.globalAlpha, keep = c.fillStyle;
    c.save(); c.shadowColor = 'transparent'; c.fillStyle = 'rgba(255,250,230,0.75)'; c.globalAlpha = ga * e; pass(true, -1.6, -1.6);
    c.fillStyle = 'rgba(40,24,8,0.35)'; pass(true, 1.8, 2.2); c.restore(); c.fillStyle = keep;
  }
  const depthK = el.depth || MAT?.m.depth || 0;
  if (depthK && !stroke) { // depth: stacked copies down and to the right, in a deeper shade of the text colour
    const keep = c.fillStyle;
    c.save(); c.shadowColor = 'transparent'; const n = Math.round(4 + 6 * depthK), dk = MAT?.m.depthCol || (col.startsWith('#') ? mix(col, '#000000', 0.55) : 'rgba(0,0,0,0.5)');
    for (let i = n; i >= 1; i--) { c.globalAlpha = (c.globalAlpha || 1) * 0.9; c.fillStyle = dk; pass(true, i * 0.9, i * 0.9); }
    c.restore(); c.fillStyle = keep;
  }
  pass(true, 0, 0, MAT && MAT.lineFill && !stroke ? MAT.lineFill : null);
  if (MAT && !stroke) {
    const m = MAT.m, i = el._ink || el._box;
    c.shadowColor = 'transparent';
    if (m.foil) { c.save(); c.globalCompositeOperation = 'overlay'; c.globalAlpha *= m.foil; c.fillStyle = foilPattern(c); pass(true, 0, 0); c.restore(); }
    if (m.sheen && i) { // a band of light across the top half of the letters
      c.save(); c.globalCompositeOperation = MAT.onLight ? 'soft-light' : 'screen'; c.globalAlpha *= m.sheen;
      pass(true, 0, 0, (y0, hh) => { const g = c.createLinearGradient(0, y0, 0, y0 + hh); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.45, 'rgba(255,255,255,0.15)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); return g; }); c.restore();
    }
    if (m.edge) { c.save(); c.strokeStyle = MAT.onLight && m.edge[0].includes('255,255,255') ? 'rgba(40,40,40,0.5)' : m.edge[0]; c.lineWidth = Math.max(0.8, (L.lines[0]?.size || 40) * m.edge[1]); c.lineJoin = 'round'; strokeOnly = true; pass(false, 0, 0); strokeOnly = false; c.restore(); }
  }
  c.restore();
}
/** A spreading ink blot mask (several soft-edged blobs that grow and merge), as a clip path. */
function inkBlots(c, x, y, w, h, p, seed) {
  let s = seed * 9301 + 49297; const R = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const blobs = Array.from({ length: 7 }, () => ({ cx: x + w * (0.2 + R() * 0.6), cy: y + h * (0.2 + R() * 0.6), d: R() * 0.35, r: 0.55 + R() * 0.5 }));
  c.beginPath();
  for (const b of blobs) {
    const q = clamp((p - b.d) / (1 - b.d), 0, 1); if (q <= 0) continue;
    const rr = Math.max(w, h) * b.r * easeOut(q), N = 22;
    for (let j = 0; j <= N; j++) { const a = (j / N) * Math.PI * 2, wob = 1 + 0.16 * Math.sin(a * 5 + b.d * 40) + 0.08 * Math.sin(a * 11 + b.r * 30); const px = b.cx + Math.cos(a) * rr * wob, py = b.cy + Math.sin(a) * rr * wob; j ? c.lineTo(px, py) : c.moveTo(px, py); }
    c.closePath();
  }
  if (p >= 1) { c.rect(x - 1e4, y - 1e4, 2e4, 2e4); }
}
/** A four-point sparkle travelling along a line (k: 0..1 across the line). */
function drawGlint(c, ink, k, onLight) {
  const x = ink.x + ink.w * k, y = ink.y + ink.h * (0.35 + 0.2 * Math.sin(k * Math.PI)), s = Math.max(10, ink.h * 0.45) * Math.sin(k * Math.PI);
  if (s <= 1) return;
  c.save(); c.globalCompositeOperation = onLight ? 'source-over' : 'lighter';
  const col = onLight ? 'rgba(255,255,255,0.95)' : 'rgba(255,246,214,0.95)';
  const g = c.createRadialGradient(x, y, 0, x, y, s * 0.9); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.beginPath(); c.arc(x, y, s * 0.9, 0, Math.PI * 2); c.fill();
  c.fillStyle = col; c.beginPath();
  c.moveTo(x, y - s); c.quadraticCurveTo(x, y, x + s * 0.16, y); c.quadraticCurveTo(x, y, x, y + s); c.quadraticCurveTo(x, y, x - s * 0.16, y); c.quadraticCurveTo(x, y, x, y - s); c.fill();
  c.beginPath(); c.moveTo(x - s * 0.6, y); c.quadraticCurveTo(x, y, x, y - s * 0.1); c.quadraticCurveTo(x, y, x + s * 0.6, y); c.quadraticCurveTo(x, y, x, y + s * 0.1); c.quadraticCurveTo(x, y, x - s * 0.6, y); c.fill();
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
  const key = bgKey(scene, SAMPLE_SCALE) + JSON.stringify(under.map((e) => [e.id, e._box, e.color, e.kind, e.shape, e.asset, e.media])) + (vids ? JSON.stringify(Object.values(scene.media).map((m) => [frameKey(m), !!MEDIA.frames.get(frameKey(m))])) : '');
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
  // a video whose frames aren't captured yet draws nothing here (black), which would pick white words for an ivory
  // picture: until its frames arrive (a refresh follows), colours are judged on the tone the video declares
  const waiting = vids ? Object.values(scene.media || {}).filter((m) => m.kind === 'video' && !MEDIA.frames.get(frameKey(m))) : [];
  if (waiting.length) out.guess = waiting.some((m) => m.tone === 'light') ? 0.82 : waiting.some((m) => m.tone === 'dark') ? 0.05 : null;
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
const needContrast = (el) => Math.max(el._L && el._L.fs >= 44 ? 3 : 4.5, el.minContrast || 0); // minContrast: the frame check asks for more

/**
 * The line's own colour made darker (on a light picture) or lighter toward ivory (on a dark one), in small steps,
 * until it reads: a burgundy name stays burgundy rather than turning ivory or brown, and no box is needed. It first
 * pushes the way the colour already differs from the picture, then the other way; null if no step reads.
 * (Quick Invitations' rule; the Studio used to jump to another palette colour, then a panel.)
 */
function familyInk(hex, lums, panel, need) {
  if (!hex || !lums.length) return null;
  const c = hexToRgb(hex), ivory = [250, 242, 226], bg = lums.reduce((a, b) => a + b, 0) / lums.length;
  const toHex = (v) => '#' + v.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
  const darkerFirst = relLum(c) < bg;
  for (const darker of [darkerFirst, !darkerFirst]) {
    for (const t of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) {
      const cand = toHex(darker ? c.map((v) => v * (1 - t)) : c.map((v, i) => v + (ivory[i] - v) * t));
      if (worstContrast(lums, cand, panel) >= need) return cand;
    }
  }
  return null;
}

function resolveColors(scene) {
  const sample = underlaySample(scene);
  const p = scenePalette(scene);
  for (const el of scene.elements) {
    if (el.type !== 'text' || el.hidden || !el._ink) continue;
    let lums = sample.guess != null ? [sample.guess] : sample.flatMap((smp) => lumsIn(smp, el._ink)); // every sampled frame counts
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
      // the role's own colour if it reads; else another of the design's own colours that reads (the designer's chosen
      // alternative, e.g. ivory on a dark picture); only when none does, the role's colour deepened or lightened in its
      // own family (Quick Invitations' rule), and the panel the checks add is the last resort
      const prefs = [p[role.colorKey], p.ink, p.accent, p.muted, p.light, p.dark].filter(Boolean);
      const own = prefs[0];
      // the family colour aims well above the minimum: the picture under the words is estimated from one still, and a
      // video's real frames can be brighter or busier (strings of lights), so a colour that only just passes may not
      const margin = ['video', 'film'].includes(scene.bg?.kind) ? 1.4 : 1.3;
      const pal = prefs.find((h) => worstContrast(lums, h, panel) >= need);
      const fam = pal ? null : familyInk(own, lums, panel, need * margin);
      el._family = !!fam; // (for the checks: the line's colour was deepened or lightened in its own family)
      chosen = pal || fam || prefs.reduce((a, b) => (worstContrast(lums, b, panel) > worstContrast(lums, a, panel) ? b : a));
    }
    el._color = chosen;
    el._contrast = worstContrast(lums, chosen, panel);
    el._bgLum = avg;
    // a whisper of shadow on busy photo backgrounds only
    el._shadow = (scene.bg.kind === 'image' || scene.bg.kind === 'video' || scene.bg.kind === 'film') && !el.panel ? (relLum(hexToRgb(chosen)) > 0.5 ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.5)') : null;
  }
}

function drawNonText(c, scene, el, b) {
  if (el.type === 'photo') drawPhoto(c, scene, el, b);
  else if (el.type === 'decor') {
    const t = tplById(scene.template);
    if (el.kind === 'monogram') drawMonogram(c, scene, el, b, decorColor(scene, el));
    else if (el.kind === 'divider' && t.divider) t.divider(c, b.x + b.w / 2, b.y + b.h / 2, b.w, decorColor(scene, el), paletteOf(t, scene.variant));
    else { const d = DECOR[el.kind]; if (d) { c.save(); if (el.alpha != null) c.globalAlpha *= clamp(+el.alpha, 0, 1); d.draw(c, b, decorColor(scene, el)); c.restore(); } } // alpha: a faded pavilion behind the words
  }
  else if (el.type === 'media') { const src = mediaSource(scene, el.media); if (src) { if (el.tint && src.naturalWidth) drawTintedMedia(c, scene, el, src, b); else drawFit(c, src, b, !!el.wash); } }
}

/**
 * Draws a scene. opts.scale: pixels per canvas unit. opts.anim(el) -> {a, dy} for video frames.
 * opts.zoom: slow background push for video.
 */
/** The template's colours, with a page's own colours on top (story scenes carry their own inks). */
function scenePalette(scene) { return { ...paletteOf(tplById(scene.template), scene.variant), ...(scene.palette || {}) }; }

function renderScene(c, scene, opts = {}) {
  const scale = opts.scale || 1;
  const { W, H } = FORMATS[scene.format];
  c.save();
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.clearRect(0, 0, W, H);
  if ((opts.zoom && opts.zoom !== 1) || opts.pan || opts.camBlur) { c.save(); if (opts.camBlur > 0.3) c.filter = `blur(${(opts.camBlur * scale).toFixed(2)}px)`; c.translate(W / 2 + (opts.pan?.[0] || 0), H / 2 + (opts.pan?.[1] || 0)); c.scale(opts.zoom || 1, opts.zoom || 1); c.translate(-W / 2, -H / 2); drawBackground(c, scene, scale, opts.time, opts.dur); c.restore(); }
  else drawBackground(c, scene, scale, opts.time, opts.dur);
  if (opts.under) opts.under(c);
  // a soft panel behind the words where the picture is too busy to read on (set by the frame inspection)
  if (scene.panel && !opts.noPanel) drawTextPanel(c, scene);
  // object animations (petals, lanterns, light rays…) sit on the background, under the words
  if (!opts.noObjects) drawObjects(c, scene, opts.time ?? 2.5, 'under');
  for (const el of scene.elements) {
    if (el.hidden || !el._box || (opts.only && !opts.only.has(el.id))) continue;
    const an = opts.anim ? opts.anim(el) : null;
    if (an && an.a <= 0.001) continue;
    c.save();
    if (an) {
      c.globalAlpha = an.a; c.translate(an.dx || 0, an.dy || 0);
      if (an.blur > 0.3) c.filter = `blur(${(an.blur * scale).toFixed(2)}px)`;
      const i = el._ink || el._box;
      if (an.rot) { const cx = i.x + i.w / 2, cy = an.pivot === 'top' ? i.y : i.y + i.h / 2; c.translate(cx, cy); c.rotate(an.rot); c.translate(-cx, -cy); }
      if (an.glow && el.type !== 'text') { c.shadowColor = an.glow.color || 'rgba(232,196,106,0.8)'; c.shadowBlur = an.glow.s * scale; }
      // ox/oy: the point a picture scales from (corner flowers grow from their corner)
      if ((an.s && an.s !== 1) || (an.sy && an.sy !== 1)) { const cx = i.x + i.w * (an.ox ?? 0.5), cy = i.y + i.h * (an.oy ?? 0.5); c.translate(cx, cy); c.scale(an.s || 1, (an.s || 1) * (an.sy || 1)); c.translate(-cx, -cy); }
      if (an.clip) {
        const pad = 14, w = i.w + pad * 2, h = i.h + pad * 2;
        c.beginPath();
        if (an.clip.kind === 'center') c.rect(i.x - pad + (w * (1 - an.clip.p)) / 2, i.y - pad, w * an.clip.p, h);
        else if (an.clip.kind === 'ink') inkBlots(c, i.x - pad, i.y - pad, w, h, an.clip.p, an.clip.seed || 3);
        else { c.rect(i.x - pad, i.y - pad - 30, w, h + 30); c.clip(); c.beginPath(); c.rect(-1e5, -1e5, 2e5, 2e5); c.translate(0, (1 - an.clip.p) * h * 0.9); }
        c.clip();
      }
    }
    if (el.type === 'text') {
      if (an && (an.mask || an.sweep != null || an.dissolve != null)) drawTextFx(c, scene, el, an);
      else { c.__fxGlow = an && an.glow; c.__fxEmboss = an && an.emboss; c.__fxChars = an && an.chars; drawText(c, scene, el); c.__fxGlow = null; c.__fxEmboss = 0; c.__fxChars = null; }
      if (an && an.glint != null && el._ink) drawGlint(c, el._ink, an.glint, (el._bgLum ?? 0.5) > 0.5);
      if (an && an.dust != null && el._ink) drawDust(c, el._ink, an.dust, (el._bgLum ?? 0.5) > 0.6);
      if (an && an.sparkle != null) drawSparkles(c, el, an.sparkle, (el._bgLum ?? 0.5) > 0.5 ? '#C99A3C' : '#FFF1C4'); // gold on light cards, pale on dark
    } else drawNonText(c, scene, el, el._box);
    c.restore();
  }
  if (!opts.noObjects) drawObjects(c, scene, opts.time ?? 2.5, 'over');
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


// ───── date block: MONTH | 13 | TIME, with WEEKDAY · YEAR below ─────
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Reads a typed date ("Saturday, 13 February 2027", "13/02/2027", "Feb 13, 2027"); null if it can't. */
function parseDate(text) {
  const t = String(text || '');
  let month = -1, day = null;
  const mm = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?/i);
  if (mm) month = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(mm[1].toLowerCase());
  const year = (t.match(/\b(19|20)\d{2}\b/) || [])[0] || '';
  const num = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b(?!\s*[:.]\d)/);
  if (mm && num) day = +num[1];
  if (!mm) { const d = t.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/); if (d) { day = +d[1]; month = +d[2] - 1; } }
  if (month < 0 || !day || day > 31) return null;
  const wd = (t.match(/\b(mon|tues|wednes|thurs|fri|satur|sun)day\b/i) || [])[0] || '';
  return { day: String(day), month: MONTH_NAMES[month], year, weekday: wd };
}
function layoutDateBlock(c, scene, el, maxW, fitScale) {
  const d = parseDate(el.text);
  if (!d) return null;
  const p = pairingOf(scene), r = roleOf(scene.template, 'date');
  const dispFam = p.display, labFam = p.body, labW = FONTS[labFam]?.weights?.includes(400) ? 400 : 300;
  const timeEl = scene.elements.find((e) => e.role === 'time' && !e.hidden && e.text.trim());
  // style 'stack' (as on many luxury cards): WEEKDAY | MONTH / 29 / YEAR | TIME; default: MONTH | 29 | TIME, WEEKDAY · YEAR below
  const stack = el.block === 'stack';
  const left = stack ? (d.weekday || d.month).toUpperCase() : d.month.toUpperCase(), right = timeEl ? timeEl.text.toUpperCase().replace(/^(\d)/, 'AT $1') : '';
  const bottom = stack ? '' : [d.weekday.toUpperCase(), d.year].filter(Boolean).join(' · ');
  const above = stack && d.weekday ? d.month.toUpperCase() : '', below = stack ? d.year : '';
  const base = r.size * (el.scale || 1) * fitScale;
  /** A side label longer than the day number wraps onto two lines (split near the middle at a space or "·"). */
  const split = (txt, maxw) => {
    if (!txt || measure(c, txt) <= maxw) return [txt].filter(Boolean);
    const words = txt.split(' '); let best = null;
    for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' ').replace(/\s*·$/, ''), b = words.slice(i).join(' ').replace(/^·\s*/, ''); const w = Math.max(measure(c, a), measure(c, b)); if (!best || w < best.w) best = { a, b, w }; }
    return best ? [best.a, best.b] : [txt];
  };
  let k = 1, out = null;
  for (let pass = 0; pass < 8 && !out; pass++) {
    const big = base * 2.3 * k, lab = Math.max(ROLES.time.min, base * 0.6 * k), ls = lab * 0.14, gap = lab * 0.95;
    setFont(c, dispFam, 400, big, 0); const md = c.measureText(d.day), wd = measure(c, d.day);
    const asc = md.actualBoundingBoxAscent || big * 0.72, desc = md.actualBoundingBoxDescent || 0;
    setFont(c, labFam, labW, lab, ls);
    const L = split(left, big * 1.7), R = split(right, big * 1.7);
    const wl = Math.max(0, ...L.map((x) => measure(c, x))), wr = Math.max(0, ...R.map((x) => measure(c, x))), wb = bottom ? measure(c, bottom) : 0;
    const wa = above ? measure(c, above) : 0, wbl = below ? measure(c, below) : 0, wc = Math.max(wd, wa, wbl);
    const side = Math.max(wl, wr), total = side * 2 + gap * 4 + wc;
    if (total > maxW && pass < 7) { k *= Math.max(0.6, (maxW / total) * 0.99); continue; }
    const labAsc = c.measureText('M').actualBoundingBoxAscent || lab * 0.7, llh = lab * 1.45;
    const topPad = above ? labAsc + lab * 0.55 : 0, botPad = below ? lab * 0.5 + labAsc : 0;
    const dayBase = topPad + asc, mid = dayBase - asc / 2, ruleH = asc * 1.08 + topPad + botPad, ruleY = mid - (asc * 1.08) / 2 - topPad;
    const parts = [];
    const stackLines = (lines, xOf) => { const h0 = (lines.length - 1) * llh; lines.forEach((t, i) => parts.push({ text: t, fam: labFam, weight: labW, size: lab, ls, dx: xOf(measure(c, t)), dy: mid - h0 / 2 + i * llh + labAsc / 2 })); };
    stackLines(L, (w) => side - w);
    parts.push({ rule: true, dx: side + gap, dy: ruleY, w: Math.max(1, lab * 0.06), h: ruleH });
    const cx0 = side + gap * 2;
    parts.push({ text: d.day, fam: dispFam, weight: 400, size: big, ls: 0, dx: cx0 + (wc - wd) / 2, dy: dayBase });
    if (above) parts.push({ text: above, fam: labFam, weight: labW, size: lab, ls, dx: cx0 + (wc - wa) / 2, dy: labAsc });
    if (below) parts.push({ text: below, fam: labFam, weight: labW, size: lab, ls, dx: cx0 + (wc - wbl) / 2, dy: dayBase + desc + lab * 0.5 + labAsc });
    parts.push({ rule: true, dx: side + gap * 3 + wc, dy: ruleY, w: Math.max(1, lab * 0.06), h: ruleH });
    stackLines(R, () => side + gap * 4 + wc);
    let h = Math.max(dayBase + desc + botPad, mid + ((Math.max(L.length, R.length) - 1) * llh) / 2 + lab * 0.4);
    if (bottom) { const bb = h + lab * 0.85 + labAsc; parts.push({ text: bottom, fam: labFam, weight: labW, size: lab, ls, dx: (total - wb) / 2, dy: bb }); h = bb + lab * 0.3; }
    out = { fam: labFam, weight: labW, ls, fs: lab, lines: [{ text: [left, d.day, right, bottom].join(' '), parts, w: total, left: 0, top: 0, base: 0, size: lab }], h, w: total, rtl: false, shrunk: k, minOk: lab >= ROLES.time.min * 0.999, padTop: 0, inkTop: 0, inkH: h, block: true };
  }
  return out;
}

// ───── monogram: the couple's initials in a ring ─────
const NAME_PREFIX = /^(syed|syeda|sayed|mohammed|mohammad|muhammad|mohd|md|sheikh|shaikh|mir|mirza|hafiz|hafiza|dr|mr|mrs|ms|miss)\.?$/i;
function initialsOf(scene, el) {
  if (el && el.text && el.text.trim()) return el.text.trim().slice(0, 5);
  const n = scene.elements.find((e) => e.role === 'names' && !e.hidden);
  if (!n) return '';
  const people = n.text.split(/\n|\s+&\s+|\s+and\s+|\s+weds\s+/i).map((s) => s.trim()).filter((s) => s && !/^(&|and|weds|with)$/i.test(s));
  const ini = people.slice(0, 2).map((p) => { const w = p.split(/\s+/).filter((x) => !NAME_PREFIX.test(x)); return ((w[0] || p)[0] || '').toUpperCase(); });
  return ini.join(' | ');
}
function drawMonogram(c, scene, el, b, col) {
  const s = Math.min(b.w, b.h), cx = b.x + b.w / 2, cy = b.y + b.h / 2, r = s * 0.42;
  c.save(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = Math.max(1.2, s * 0.008);
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
  c.lineWidth = Math.max(1, s * 0.004); c.beginPath(); c.arc(cx, cy, r * 0.9, 0, Math.PI * 2); c.stroke();
  O.laurel(c, cx, cy + r * 0.04, r * 1.02, col, Math.max(1, s * 0.005));
  const text = initialsOf(scene, el), fam = pairingOf(scene).display;
  const parts = text.split('|').map((x) => x.trim()).filter(Boolean);
  let size = r * 0.62;
  setFont(c, fam, 400, size, 0);
  const wOf = () => parts.reduce((a, p) => a + measure(c, p), 0) + (parts.length > 1 ? size * 0.7 : 0);
  if (wOf() > r * 1.5) { size *= (r * 1.5) / wOf(); setFont(c, fam, 400, size, 0); }
  const m = c.measureText('M'), asc = m.actualBoundingBoxAscent || size * 0.7, base = cy + asc / 2;
  if (parts.length > 1) {
    const w0 = measure(c, parts[0]), gap = size * 0.35;
    c.fillText(parts[0], cx - gap - w0, base); c.fillText(parts[1], cx + gap, base);
    c.fillRect(cx - Math.max(0.6, s * 0.003), cy - asc * 0.75, Math.max(1.2, s * 0.006), asc * 1.5);
  } else if (parts.length) { const w = measure(c, parts[0]); c.fillText(parts[0], cx - w / 2, base); }
  c.restore();
}
