// Text entrance effects defined as data (M4). One validator for the server (saving, orders) and the page (the build
// copies this file into the studio with "export" removed), so both always agree on what a good recipe is.
//
// Recipe: {
//   name: 'Rise and blur by letter',
//   unit: 'line' | 'word' | 'char',          what moves on its own
//   order: 'forward' | 'random' | 'center' | 'all',   who goes first (word/char)
//   overlap: 0.05–1,                          share of the run one unit takes (small = crisp one-by-one)
//   dur: { base: 0.3–4, per: 0–0.3, max: 0.5–5 }   seconds: base + per × units, at most max
//   tracks: [{ prop, from, to, ease, start: 0–1, end: 0–1 }]  each property over part of a unit's run
// }
// kind: 'entrance' (default) | 'exit' | 'hold' (while on screen) | 'preset' (a page look: particles, light, camera…)
//   entrance: every track ends at its neutral value (opacity 1, x/y 0, scale 1, rotate 0, blur 0, glow any)
//   exit:     every track starts at its neutral value, and the words end gone (opacity to 0)
//   hold:     the whole line, a gentle loop (period 1.5–12 s) from rest to a small change and back; small limits keep
//             the words readable (no blur or fading, ≤ 5 px, size 0.97–1.03, ≤ 2°, glow ≤ 20)

export const FX_PROPS = {
  opacity: { min: 0, max: 1, neutral: 1, label: 'Opacity' },
  y: { min: -240, max: 240, neutral: 0, label: 'Move up/down (px)' },
  x: { min: -240, max: 240, neutral: 0, label: 'Move left/right (px)' },
  scale: { min: 0.05, max: 3, neutral: 1, label: 'Size' },
  rotate: { min: -180, max: 180, neutral: 0, label: 'Rotate (degrees)' },
  blur: { min: 0, max: 40, neutral: 0, label: 'Blur (px)' },
  glow: { min: 0, max: 40, neutral: null, label: 'Glow (line only)' },
};
export const FX_EASES = ['linear', 'easeIn', 'easeOut', 'easeInOut', 'back', 'elastic'];
const UNITS = ['line', 'word', 'char'], ORDERS = ['forward', 'random', 'center', 'all'];

/** Returns { ok: true, recipe } (a clean copy) or { ok: false, reason }. */
const HOLD_LIMITS = { y: [-5, 5], x: [-5, 5], scale: [0.97, 1.03], rotate: [-2, 2], glow: [0, 20] }; // the studio rule: words being read move ≤ 5 px and stay fully visible
const PRESET_NAME = /^[a-z0-9_]{2,40}$/;

export function checkFxRecipe(r) {
  const bad = (reason) => ({ ok: false, reason });
  if (!r || typeof r !== 'object' || Array.isArray(r)) return bad('The recipe is empty.');
  const name = String(r.name || '').trim().slice(0, 60);
  if (name.length < 2) return bad('Give the effect a name.');
  const kind = ['entrance', 'exit', 'hold', 'preset'].includes(r.kind || 'entrance') ? r.kind || 'entrance' : null;
  if (!kind) return bad('Unknown type of effect.');
  if (kind === 'preset') return checkPreset(r, name);
  const unit = kind === 'hold' ? 'line' : UNITS.includes(r.unit) ? r.unit : null; if (!unit) return bad('Choose what moves: the whole line, each word or each letter.');
  const order = ORDERS.includes(r.order || 'forward') ? r.order || 'forward' : null; if (!order) return bad('Unknown order.');
  const num = (v, lo, hi, what) => { const n = +v; if (!Number.isFinite(n) || n < lo || n > hi) throw new Error(`${what} must be between ${lo} and ${hi}.`); return Math.round(n * 1000) / 1000; };
  try {
    const overlap = num(r.overlap ?? 0.4, 0.05, 1, 'Overlap');
    const d = r.dur || {}, dur = { base: num(d.base ?? 1, 0.3, 4, 'Duration'), per: num(d.per ?? 0, 0, 0.3, 'Time per word/letter'), max: num(d.max ?? 3, 0.5, 5, 'Longest duration') };
    if (dur.max < dur.base) return bad('The longest duration must be at least the base duration.');
    if (!Array.isArray(r.tracks) || !r.tracks.length) return bad('Add at least one property that changes.');
    if (r.tracks.length > 8) return bad('Use at most 8 properties.');
    const tracks = [];
    for (const [i, t] of r.tracks.entries()) {
      const p = FX_PROPS[t?.prop]; if (!p) return bad(`Row ${i + 1}: unknown property “${t?.prop}”.`);
      if (t.prop === 'glow' && unit !== 'line') return bad('Glow works on whole lines only: choose “the whole line”, or remove the glow.');
      const from = num(t.from, p.min, p.max, `${p.label} (from)`), to = num(t.to, p.min, p.max, `${p.label} (to)`);
      const start = num(t.start ?? 0, 0, 1, 'Start'), end = num(t.end ?? 1, 0, 1, 'End');
      if (end <= start) return bad(`Row ${i + 1}: the end must come after the start.`);
      const ease = FX_EASES.includes(t.ease) ? t.ease : 'easeOut';
      if (kind === 'entrance' && p.neutral != null && Math.abs(to - p.neutral) > 1e-6) return bad(`An entrance must end with the words in place and readable: ${p.label.toLowerCase()} has to end at ${p.neutral}, not ${to}.`);
      if (kind === 'exit' && p.neutral != null && Math.abs(from - p.neutral) > 1e-6) return bad(`An exit must start with the words in place: ${p.label.toLowerCase()} has to start at ${p.neutral}, not ${from}.`);
      if (kind === 'hold') {
        const lim = HOLD_LIMITS[t.prop]; if (!lim) return bad(`${p.label} can't be used while the words are on screen (it would make them hard to read).`);
        if (p.neutral != null && Math.abs(from - p.neutral) > 1e-6) return bad(`While on screen, ${p.label.toLowerCase()} starts from its rest value ${p.neutral}.`);
        if (to < lim[0] || to > lim[1]) return bad(`While on screen, keep ${p.label.toLowerCase()} between ${lim[0]} and ${lim[1]} so the words stay easy to read.`);
      }
      tracks.push({ prop: t.prop, from, to, ease, start, end });
    }
    if (kind === 'exit' && !tracks.some((t) => t.prop === 'opacity' && t.to === 0)) return bad('An exit must end with the words gone: fade the opacity to 0.');
    if (kind === 'hold') {
      const period = num(r.period ?? 4, 1.5, 12, 'The loop length');
      if (new Set(tracks.map((t) => t.prop)).size !== tracks.length) return bad('Each property can appear only once.');
      return { ok: true, recipe: { name, kind, unit: 'line', order: 'all', overlap: 1, dur, period, tracks } };
    }
    if (kind === 'entrance' && !tracks.some((t) => t.prop === 'opacity' || (t.prop === 'scale' && t.from < 0.3) || (t.prop === 'blur' && t.from >= 8) || Math.abs(t.from) >= 30))
      return bad('Nothing makes the words arrive: fade the opacity in, or move, blur or grow them from somewhere.');
    if (new Set(tracks.map((t) => t.prop)).size !== tracks.length) return bad('Each property can appear only once.');
    return { ok: true, recipe: { name, kind, unit, order: unit === 'line' ? 'all' : order, overlap, dur, tracks } };
  } catch (e) { return bad(e.message); }
}

/** A page look saved as a preset: ids are checked for shape here; the page skips any it doesn't know. */
function checkPreset(r, name) {
  const bad = (reason) => ({ ok: false, reason });
  const id = (v) => typeof v === 'string' && PRESET_NAME.test(v);
  const parts = Array.isArray(r.parts) ? r.parts.slice(0, 4) : [], atmos = Array.isArray(r.atmos) ? r.atmos.slice(0, 6) : [];
  if (!parts.every((p) => Array.isArray(p) && id(p[0]) && (p[1] == null || (+p[1] >= 1 && +p[1] <= 400)))) return bad('Particles: unknown or too many.');
  if (!atmos.every((a) => Array.isArray(a) && id(a[0]) && +a[1] >= 0 && +a[1] <= 2)) return bad('Light effects: unknown or too strong.');
  if (!id(r.camera) || !id(r.transition)) return bad('A preset needs a camera move and a transition.');
  if ((r.style != null && !id(r.style)) || (r.treatment != null && !id(r.treatment))) return bad('Unknown motion style or typography.');
  if (!parts.length && !atmos.length) return bad('A preset needs at least particles or a light effect.');
  return { ok: true, recipe: { name, kind: 'preset', parts: parts.map(([k, c]) => (c == null ? [k] : [k, Math.round(+c)])), atmos: atmos.map(([k, v]) => [k, Math.round(+v * 100) / 100]),
    camera: r.camera, transition: r.transition, style: r.style ?? null, treatment: r.treatment ?? null, tags: 'custom' } };
}
