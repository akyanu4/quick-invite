// ───────────────────────────── Card photos: shapes, frames, smart crop, couple pairs, position ─────────────────────────────
// A photo element: { type: 'photo', asset, asset2?, shape, size, frame, auto, focus: {x, y}, zoom, focus2, zoom2 }.
// focus is the point of the picture (0..1) kept in the middle of the frame; it is found automatically where the
// people are (skin tones, weighted to the upper part, where faces are) and can be dragged in the Photo tab.
// asset2 makes a couple pair: two frames side by side with a small ornament between them.

const PHOTO_SHAPES = { circle: 'Circle', oval: 'Oval', arch: 'Arch', mughal: 'Mughal arch', scallop: 'Scalloped', rect: 'Rounded' };
const PHOTO_FRAMES = { gold: 'Thin gold', double: 'Double gold', ornate: 'Ornate', white: 'White border', none: 'None' };
const PAIR_GAP = 0.16; // gap between the two frames of a pair, as a share of one frame's width

const frameOf = (el) => (el.frame === false ? 'none' : el.frame === true || el.frame == null ? 'gold' : el.frame);
function photoOne(el) { const s = el.size || 320; return el.shape === 'arch' || el.shape === 'mughal' ? { w: s, h: s * 1.25 } : el.shape === 'oval' ? { w: s * 0.8, h: s } : el.shape === 'rect' ? { w: s * 1.3, h: s } : { w: s, h: s }; }
/** The whole element: one frame, or two side by side for a couple pair. */
function photoBox(el) { const o = photoOne(el); if (!el.asset2) return o; const pw = el.shape === 'rect' ? o.w * 0.78 : o.w; return { w: pw * 2 + pw * PAIR_GAP, h: el.shape === 'rect' ? o.h * 0.9 : o.h, one: { w: pw, h: el.shape === 'rect' ? o.h * 0.9 : o.h } }; }

function photoPath(c, shape, x, y, w, h) {
  c.beginPath();
  if (shape === 'arch') { O.roundArchPath(c, x, y, w, h); c.closePath(); }
  else if (shape === 'mughal') { mughalArchPath(c, x + w / 2, y + h, w, h, 5, 0.06); c.closePath(); }
  else if (shape === 'rect') { const r = Math.min(w, h) * 0.06; c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }
  else if (shape === 'scallop') {
    const cx = x + w / 2, cy = y + h / 2, R = Math.min(w, h) / 2, n = 16;
    for (let i = 0; i <= n * 8; i++) { const a = (i / (n * 8)) * Math.PI * 2, r = R * (0.93 + 0.07 * Math.abs(Math.cos((a * n) / 2))); i ? c.lineTo(cx + Math.cos(a) * r * (w / 2 / R), cy + Math.sin(a) * r * (h / 2 / R)) : c.moveTo(cx + r * (w / 2 / R), cy); }
    c.closePath();
  } else c.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
}

/** Where the people are: the skin-coloured part of the picture, weighted towards its top (faces). Cached per image. */
const FOCUS = new Map();
function photoFocus(im) {
  if (!im) return { x: 0.5, y: 0.42 };
  const key = im.src.length > 200 ? im.src.slice(0, 120) + im.src.length + im.src.slice(-60) : im.src;
  if (FOCUS.has(key)) return FOCUS.get(key);
  const n = 64, k = n / Math.max(im.naturalWidth, im.naturalHeight), w = Math.max(4, Math.round(im.naturalWidth * k)), hh = Math.max(4, Math.round(im.naturalHeight * k));
  let out = { x: 0.5, y: 0.42 };
  try {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = hh; const x = cv.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0, w, hh); const d = x.getImageData(0, 0, w, hh).data;
    let sx = 0, sy = 0, sw = 0, top = hh;
    const rows = new Array(hh).fill(0);
    for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) {
      const p = (j * w + i) * 4, r = d[p], g = d[p + 1], b = d[p + 2];
      const cb = 128 - 0.169 * r - 0.331 * g + 0.5 * b, cr = 128 + 0.5 * r - 0.419 * g - 0.081 * b, yy = 0.299 * r + 0.587 * g + 0.114 * b;
      if (yy > 45 && cr > 135 && cr < 180 && cb > 80 && cb < 130 && r > g && r > b) { rows[j]++; sx += i; sy += j; sw++; }
    }
    if (sw > w * hh * 0.015) {
      for (let j = 0; j < hh; j++) if (rows[j] > w * 0.04) { top = j; break; } // the first row with real skin: the top of the faces
      const cxp = sx / sw / w, cyp = sy / sw / hh, faceY = Math.min(cyp, (top + hh * 0.12) / hh);
      out = { x: clamp(cxp, 0.15, 0.85), y: clamp(faceY * 0.7 + cyp * 0.3, 0.12, 0.8) };
    }
  } catch { /* a picture from another site can't be read; keep the default */ }
  FOCUS.set(key, out);
  return out;
}

/** Draws one picture into a frame, keeping its focus point in view (cover fit, then zoom). */
function drawCover(c, im, x, y, w, h, focus, zoom = 1) {
  const k = Math.max(w / im.naturalWidth, h / im.naturalHeight) * Math.max(1, zoom || 1), dw = im.naturalWidth * k, dh = im.naturalHeight * k;
  const f = focus || photoFocus(im);
  const ox = clamp(x + w / 2 - f.x * dw, x + w - dw, x), oy = clamp(y + h / 2 - f.y * dh, y + h - dh, y);
  c.drawImage(im, ox, oy, dw, dh);
}

function drawPhotoFrame(c, scene, el, x, y, w, h) {
  const fr = frameOf(el); if (fr === 'none') return;
  const col = decorColor(scene, el), u = Math.max(w, h) / 320;
  c.save();
  if (fr === 'white') {
    c.shadowColor = 'rgba(0,0,0,0.25)'; c.shadowBlur = 14 * u; c.shadowOffsetY = 4 * u;
    photoPath(c, el.shape, x, y, w, h); c.strokeStyle = '#FFFDF8'; c.lineWidth = 14 * u; c.stroke();
  } else {
    photoPath(c, el.shape, x, y, w, h); c.strokeStyle = col; c.lineWidth = (fr === 'gold' ? 5 : 3.5) * u; c.stroke();
    if (fr === 'double' || fr === 'ornate') { const g = 11 * u; photoPath(c, el.shape, x - g, y - g, w + g * 2, h + g * 2); c.lineWidth = 2 * u; c.stroke(); }
    if (fr === 'ornate') { // small beads around the frame and a jewel at the top
      const g = 11 * u; c.fillStyle = col;
      for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; c.beginPath(); c.arc(x + w / 2 + Math.cos(a) * (w / 2 + g + 7 * u), y + h / 2 + Math.sin(a) * (h / 2 + g + 7 * u), (i % 3 ? 1.8 : 3) * u, 0, Math.PI * 2); c.fill(); }
      c.save(); c.translate(x + w / 2, y - g - 8 * u); c.rotate(Math.PI / 4); c.fillRect(-6 * u, -6 * u, 12 * u, 12 * u); c.restore();
    }
  }
  c.restore();
}

/** How far a frame reaches outside its shape (as a share of the frame's size), so it stays inside the layout box. */
const FRAME_REACH = { none: 0, gold: 0.01, white: 0.03, double: 0.045, ornate: 0.085 };
function drawPhotoCard(c, scene, el, b0) {
  const p = scenePalette(scene), r = FRAME_REACH[frameOf(el)] || 0, ins = Math.min(b0.w, b0.h) * r;
  const b = { x: b0.x + ins, y: b0.y + ins * (frameOf(el) === 'ornate' ? 1.6 : 1), w: b0.w - ins * 2, h: b0.h - ins * (frameOf(el) === 'ornate' ? 2.6 : 2) };
  const one = (asset, focus, zoom, x, y, w, h) => {
    const im = getImage(scene.assets[asset]);
    c.save(); photoPath(c, el.shape, x, y, w, h); c.clip();
    if (im) drawCover(c, im, x, y, w, h, focus, zoom); else { c.fillStyle = rgba(p.ink || '#888', 0.15); c.fillRect(x, y, w, h); }
    c.restore();
    drawPhotoFrame(c, scene, el, x, y, w, h);
  };
  if (!el.asset2) { one(el.asset, el.focus, el.zoom, b.x, b.y, b.w, b.h); return; }
  const pb = photoBox(el), k = b.w / pb.w, ow = pb.one.w * k, oh = pb.one.h * k;
  one(el.asset, el.focus, el.zoom, b.x, b.y, ow, oh);
  one(el.asset2, el.focus2, el.zoom2, b.x + b.w - ow, b.y, ow, oh);
  // a small ornament between the two: a diamond with dots
  const cx = b.x + b.w / 2, cy = b.y + oh / 2, s = ow * 0.05; c.save(); c.fillStyle = decorColor(scene, el);
  c.translate(cx, cy); c.rotate(Math.PI / 4); c.fillRect(-s, -s, s * 2, s * 2); c.rotate(-Math.PI / 4);
  for (const d of [-1, 1]) { c.beginPath(); c.arc(0, d * s * 2.6, s * 0.45, 0, Math.PI * 2); c.fill(); }
  c.restore();
}

/** A small editor: drag the picture inside its frame, zoom, or put it back to the automatic crop. */
function cropEditor(body, el, which) {
  const s = S.scene, key = which === 2 ? 'asset2' : 'asset', fk = which === 2 ? 'focus2' : 'focus', zk = which === 2 ? 'zoom2' : 'zoom';
  const im = getImage(s.assets[el[key]]); if (!im) return;
  const one = photoOne(el), W = 150, H = Math.round((W * one.h) / one.w);
  const box = h(`<div class="crop-ed"><canvas width="${W * 2}" height="${H * 2}" style="width:${W}px;height:${H}px"></canvas><div><b>${which === 2 ? 'Second photo' : el.asset2 ? 'First photo' : 'Framing'}</b><p class="note">Drag the picture to choose what shows in the frame.</p><label class="field"><span>Zoom</span><input type="range" min="1" max="3" step="0.02"></label><button class="btn ghost">Automatic</button></div></div>`);
  const cv = $('canvas', box), x = cv.getContext('2d');
  const draw = () => { x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, W, H); x.save(); photoPath(x, el.shape, 1, 1, W - 2, H - 2); x.clip(); drawCover(x, im, 1, 1, W - 2, H - 2, el[fk], el[zk]); x.restore(); photoPath(x, el.shape, 1, 1, W - 2, H - 2); x.strokeStyle = 'rgba(176,141,76,.9)'; x.lineWidth = 1.5; x.stroke(); };
  draw();
  let drag = null;
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, f: { ...(el[fk] || photoFocus(im)) } }; });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const z = Math.max(1, el[zk] || 1), k = Math.max(W / im.naturalWidth, H / im.naturalHeight) * z, dw = im.naturalWidth * k, dh = im.naturalHeight * k;
    el[fk] = { x: clamp(drag.f.x - (e.clientX - drag.x) / dw, 0, 1), y: clamp(drag.f.y - (e.clientY - drag.y) / dh, 0, 1) };
    draw(); refresh({ noHist: true });
  });
  cv.addEventListener('pointerup', () => { if (drag) { drag = null; refresh(); } });
  const zr = $('input', box); zr.value = el[zk] || 1;
  zr.oninput = () => { el[zk] = +zr.value; draw(); refresh({ noHist: true }); }; zr.onchange = () => refresh();
  $('.btn', box).onclick = () => { delete el[fk]; delete el[zk]; zr.value = 1; draw(); refresh(); };
  body.appendChild(box);
}

function photoControls(body, el) {
  const s = S.scene;
  const sg = (label, map, cur, on) => {
    const r = h(`<div class="field"><span>${label}</span><div class="chips">${Object.entries(map).map(([k, n]) => `<button data-v="${k}" class="${cur === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>`);
    $$('button', r).forEach((b) => (b.onclick = () => { on(b.dataset.v); refresh(); renderTab(); }));
    body.appendChild(r);
  };
  sg('Shape', PHOTO_SHAPES, el.shape || 'circle', (v) => (el.shape = v));
  sg('Frame', PHOTO_FRAMES, frameOf(el), (v) => (el.frame = v));
  const sz = h(`<label class="field"><span>Size</span><input type="range" min="140" max="760" step="2"></label>`);
  $('input', sz).value = el.size || 320; $('input', sz).oninput = (e) => { el.size = +e.target.value; refresh({ noHist: true }); }; $('input', sz).onchange = () => refresh();
  body.appendChild(sz);
  cropEditor(body, el, 1);
  if (el.asset2) {
    cropEditor(body, el, 2);
    const sw = h(`<button class="btn ghost block">Swap the two photos</button>`);
    sw.onclick = () => { [el.asset, el.asset2] = [el.asset2, el.asset]; [el.focus, el.focus2] = [el.focus2, el.focus]; [el.zoom, el.zoom2] = [el.zoom2, el.zoom]; refresh(); renderTab(); };
    body.appendChild(sw);
    const rm = h(`<button class="btn ghost block">Keep only the first photo</button>`);
    rm.onclick = () => { delete s.assets[el.asset2]; delete el.asset2; delete el.focus2; delete el.zoom2; refresh(); renderTab(); };
    body.appendChild(rm);
  } else {
    const add2 = h(`<button class="btn block">${icon('photo', 16)}Add a second photo beside it (couple)</button>`);
    add2.onclick = () => pickFile('image/*', async (f) => { try { const url = await fileToDataURL(f, 1200), id = uid('a'); s.assets[id] = url; await loadSceneImages(s); el.asset2 = id; if (el.shape === 'rect') el.shape = 'arch'; refresh(); renderTab(); } catch (e) { toast(e.message, 'bad'); } });
    body.appendChild(add2);
  }
  // where it sits: in the text flow (never overlaps the words) at one of three places, or free
  const flow = s.elements.filter((e) => e.auto && !e.hidden && e !== el && (e.type === 'text' || e.inFlow));
  const names = s.elements.find((e) => e.role === 'names');
  const pos = !el.auto ? 'free' : s.elements.indexOf(el) < s.elements.indexOf(flow[0]) ? 'top' : names && s.elements.indexOf(el) > s.elements.indexOf(names) ? 'below' : 'above';
  sg('Position', { above: 'Above the names', top: 'At the top', below: 'Below the names', free: 'Free (drag it)' }, pos, (v) => {
    if (v === 'free') { el.auto = false; return; }
    el.auto = true; s.elements = s.elements.filter((e) => e !== el);
    const at = v === 'top' ? s.elements.indexOf(flow[0]) : names ? s.elements.indexOf(names) + (v === 'below' ? 1 : 0) : 0;
    s.elements.splice(Math.max(0, at), 0, el);
  });
}

/** Photo checks for the layout report: a picture shown much larger than it is will look soft in the HD video. */
function photoIssues(scene, add) {
  for (const el of scene.elements) {
    if (el.type !== 'photo' || el.hidden || !el._box) continue;
    for (const a of [el.asset, el.asset2].filter(Boolean)) {
      const im = getImage(scene.assets[a]); if (!im) continue;
      const pb = photoBox(el), one = el.asset2 ? pb.one : pb, k = el._box.w / pb.w;
      const need = Math.max((one.w * k) / im.naturalWidth, (one.h * k) / im.naturalHeight) * Math.max(1, (a === el.asset2 ? el.zoom2 : el.zoom) || 1);
      if (need > 1.25) add(3, 'readability', 'warn', `${el.asset2 ? (a === el.asset ? 'The first photo' : 'The second photo') : 'The photo'} is small (${im.naturalWidth}×${im.naturalHeight}) and will look soft in the HD video. Use a larger picture.`, [el]);
    }
  }
}
