// ───────────────────────────── Effects Factory, phase 1: keyframes, effect controls, camera ─────────────────────────────
// The composition is the page: its elements are the layers (array order = layer order; hidden, locked, group), and
// the page data is what the HD worker renders, so everything here travels with the design.
//
// Per layer (element):
//   fxOpt: { start, delay, speed, intensity, dir }   controls on whatever effects the layer has (library or style):
//          start  seconds on the page when its entrance begins (overrides the automatic order)
//          delay  extra seconds after its automatic start   speed  1 = normal, 2 = twice as fast
//          intensity  0..2, how far things move/blur/stretch   dir  1 or -1, flips sideways movement
//   keys:  { x, y, s, sx, sy, rot, a, blur, ls }: [{ t, v, e }]   keyframes on the page clock (seconds)
//          x/y px offsets, s/sx/sy scale, rot degrees, a opacity 0..1, blur px, ls tracking px per letter;
//          e: easing INTO this key (a name in EASES or a cubic-bezier [x1, y1, x2, y2])
// Per page: camera: { keys: { z, x, y } }   zoom and pan of the background through the page.
// Keyframes add to the effects (an entrance still plays; keys then move the settled layer), like an After Effects
// layer with both an animation preset and its own keyframes.

const EASES = {
  linear: (x) => x,
  easeIn: (x) => x * x * x,
  easeOut: (x) => 1 - Math.pow(1 - x, 3),
  easeInOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  smooth: (x) => x * x * (3 - 2 * x),
  hold: (x) => (x < 1 ? 0 : 1),
};
/** Cubic-bezier easing (CSS style), solved by bisection on x. */
function bezierEase([x1, y1, x2, y2]) {
  const B = (t, a, b) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
  return (x) => { let lo = 0, hi = 1; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (B(m, x1, x2) < x) lo = m; else hi = m; } return B((lo + hi) / 2, y1, y2); };
}
const easeFn = (e) => (Array.isArray(e) ? bezierEase(e) : EASES[e] || EASES.easeInOut);

const KEY_PROPS = {
  x: { label: 'Position X', unit: 'px', def: 0, step: 2 }, y: { label: 'Position Y', unit: 'px', def: 0, step: 2 },
  s: { label: 'Scale', unit: '×', def: 1, step: 0.02 }, rot: { label: 'Rotation', unit: '°', def: 0, step: 1 },
  a: { label: 'Opacity', unit: '', def: 1, step: 0.05, min: 0, max: 1 }, blur: { label: 'Blur', unit: 'px', def: 0, step: 1, min: 0 },
  ls: { label: 'Tracking', unit: 'px', def: 0, step: 1 }, sx: { label: 'Scale X', unit: '×', def: 1, step: 0.02 }, sy: { label: 'Scale Y', unit: '×', def: 1, step: 0.02 },
};
const CAM_PROPS = { z: { label: 'Camera zoom', unit: '×', def: 1, step: 0.01 }, x: { label: 'Camera pan X', unit: 'px', def: 0, step: 4 }, y: { label: 'Camera pan Y', unit: 'px', def: 0, step: 4 } };

/** Value of one keyframed property at time t (before the first key: its value; after the last: its value). */
function keyAt(list, t, def) {
  if (!list || !list.length) return def;
  if (t <= list[0].t) return list[0].v;
  for (let i = 1; i < list.length; i++) {
    const b = list[i]; if (t > b.t) continue;
    const a = list[i - 1], k = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
    return a.v + (b.v - a.v) * easeFn(b.e)(clamp(k, 0, 1));
  }
  return list[list.length - 1].v;
}
function keysAt(keys, t, props) {
  if (!keys) return null;
  const out = {}; let any = false;
  for (const [p, def] of Object.entries(props)) if (keys[p] && keys[p].length) { out[p] = keyAt(keys[p], t, def.def); any = true; }
  return any ? out : null;
}
/** Sets (or replaces) a key at time t. */
function setKey(obj, prop, t, v, e = 'easeInOut') {
  obj.keys = obj.keys || {};
  const list = (obj.keys[prop] = obj.keys[prop] || []);
  const near = list.find((k) => Math.abs(k.t - t) < 0.02);
  if (near) { near.v = v; near.e = e; } else list.push({ t: Math.round(t * 100) / 100, v, e });
  list.sort((a, b) => a.t - b.t);
}

/** Effect controls: scales how far an effect moves, blurs and stretches; flips its sideways direction. */
function scaleAnim(an, k, dir) {
  if (!an || (k === 1 && dir === 1)) return an;
  const o = { ...an };
  if (o.dx) o.dx *= k * dir; if (o.dy) o.dy *= k; if (o.blur) o.blur *= k; if (o.rot) o.rot *= k * dir;
  if (o.s != null && o.s !== 1) o.s = 1 + (o.s - 1) * k; if (o.sy != null && o.sy !== 1) o.sy = 1 + (o.sy - 1) * k;
  if (o.chars) { const f = o.chars.fn; o.chars = { ...o.chars, fn: (info) => scaleAnim(f(info), k, dir) }; }
  if (o.sx != null && o.sx !== 1) o.sx = 1 + (o.sx - 1) * k; if (o.mb) o.mb *= k; if (o.mbDir) o.mbDir *= dir;
  return o;
}
const optOf = (el) => ({ start: null, delay: 0, speed: 1, intensity: 1, dir: 1, ...(el.fxOpt || {}) });

/** Keyframes on top of the effect animation (offsets add, scales and opacity multiply). */
function applyKeys(an, el, u) {
  const k = keysAt(el.keys, u, KEY_PROPS); if (!k) return an;
  const o = { ...an };
  if (k.x) o.dx = (o.dx || 0) + k.x; if (k.y) o.dy = (o.dy || 0) + k.y;
  if (k.s != null) o.s = (o.s ?? 1) * k.s; if (k.sx != null) o.sx = (o.sx ?? 1) * k.sx; if (k.sy != null) o.sy = (o.sy ?? 1) * k.sy;
  if (k.rot) o.rot = (o.rot || 0) + (k.rot * Math.PI) / 180;
  if (k.a != null) o.a = (o.a ?? 1) * clamp(k.a, 0, 1);
  if (k.blur) o.blur = Math.max(o.blur || 0, k.blur);
  if (k.ls && el.type === 'text' && !o.chars) { // tracking: letters spread from the centre of each line
    const ls = k.ls; o.chars = { fallbackA: 1, fn: (f) => ({ a: 1, dx: (f.j - (f.nl - 1) / 2) * ls }) };
  }
  // non-uniform scale on a whole picture/line: renderScene takes s and sy
  if (o.sx != null && el.type !== 'text') { o.s = (o.s ?? 1) * o.sx; o.sy = (o.sy ?? 1) / (o.sx || 1); }
  return o;
}
/** The page camera at time u (zoom and pan of the background). */
const cameraAt = (scene, u) => keysAt(scene.camera?.keys, u, CAM_PROPS);
