/** Ease out with a small overshoot past 1, then settle (growing flowers). */
const easeOutBack = (p, k = 1.3) => 1 + (k + 1) * (p - 1) ** 3 + k * (p - 1) ** 2;
// ───────────────────────────── motion library ─────────────────────────────
// One library for every way something moves in a video, used by the automatic builders (quick video, card
// reader, new projects) and by people in the Motion tab and the Motion library page.
//   text entrances  TEXT_FX (12d)       how a line arrives
//   text emphasis   HOLD_FX             a quiet life while it is read (names only by default)
//   text exits      EXIT_FX             how the words leave before the next page
//   pictures        PIC_FX / PIC_LOOP   calligraphy, illustrations, photos, dividers: arrive, then breathe or float
//   page animations OBJ_FX (12d)        petals, lights, lanterns, doves… behind the words
//   motion styles   MOTION_STYLES       a designer's set of the above for a look (Royal Nizami, Nikah, …)
// Rules every effect keeps: the words are complete and still by the time they must be read; nothing moves more
// than a few pixels while text is on screen; no flashing, bouncing or spinning; objects stay behind the words.

// ── text emphasis while the words are read ──
const HOLD_FX = {
  none: { name: 'None', anim: () => null },
  breathe: { name: 'Breathing glow', desc: 'A soft glow that rises and settles', anim: (t) => ({ glow: { color: null, s: 5 + 5 * (0.5 + 0.5 * Math.sin(t * 1.6)) } }) },
  shimmer: { name: 'Gold shimmer', desc: 'A light passes over the line every few seconds', anim: (t) => { const k = (t % 4.2) / 1.3; return k < 1 ? { sweep: k } : null; } },
  float: { name: 'Gentle float', desc: 'The line drifts up and down by a few pixels', anim: (t) => ({ dy: Math.sin(t * 1.1) * 3 }) },
  glint: { name: 'Sparkle glint', desc: 'A sparkle of light travels along the line every few seconds', anim: (t) => { const k = (t % 3.6) / 1.4; return k < 1 ? { glint: k } : null; } },
};

// ── text exits (the last part of a page, before the next one) ──
const EXIT_FX = {
  fade: { name: 'Fade out', anim: (e) => ({ a: 1 - e }) },
  rise_out: { name: 'Rise and fade', anim: (e) => ({ a: 1 - e, dy: -e * 16 }) },
  blur_out: { name: 'Blur away', anim: (e) => ({ a: 1 - e, blur: e * 9 }) },
  scale_out: { name: 'Soft zoom out', anim: (e) => ({ a: 1 - e, s: 1 + 0.035 * e }) },
  sink: { name: 'Settle down', anim: (e) => ({ a: 1 - e, dy: e * 12 }) },
  scatter_out: { name: 'Scattered blur-out', anim: (e) => (e <= 0 ? { a: 1 } : { a: 1, chars: { fallbackA: 1 - e, fn(f) {
    const q = clamp((e - hash01(f.i + 11) * 0.6) / 0.4, 0, 1), dir = hash01(f.i + 5) > 0.5 ? 1 : -1, k = easeIn3(q);
    return { a: 1 - q, dx: dir * k * 80, sx: 1 + k * 0.9, mb: k * 90, mbDir: -dir };
  } } }) },
};
const easeIn3 = (x) => x * x * x;

// ── pictures (calligraphy, illustrations, photos, dividers) ──
const PIC_FX = {
  fade: { name: 'Fade in', dur: 0.9, anim: (p) => ({ a: easeOut(p) }) },
  rise: { name: 'Rise in', dur: 1, anim: (p) => { const e = easeOut(p); return { a: e, dy: (1 - e) * 24 }; } },
  bloom: { name: 'Bloom', dur: 1.4, anim: (p) => { const e = easeOut(p); return { a: e, s: 0.86 + 0.14 * e }; } },
  unveil: { name: 'Unveil', dur: 1.5, anim: (p) => { const e = easeInOut(p); return { a: Math.min(1, p * 3), clip: p < 1 ? { kind: 'center', p: e } : null }; } },
  descend: { name: 'Descend', dur: 1.3, anim: (p) => { const e = easeOut(p); return { a: e, dy: -(1 - e) * 28 }; } },
  blur: { name: 'Focus in', dur: 1.2, anim: (p) => { const e = easeOut(p); return { a: e, blur: (1 - e) * 12 }; } },
  ink: { name: 'Ink splash reveal', dur: 1.6, anim: (p) => ({ a: Math.min(1, p * 4), clip: p < 1 ? { kind: 'ink', p: easeOut(p), seed: 3 } : null }) },
  glow_in: { name: 'Glow in', dur: 1.6, anim: (p) => { const e = easeOut(p); return { a: e, glow: { color: 'rgba(232,196,106,0.9)', s: 30 * (1 - e) + 4 } }; } },
  // story entrances (lanterns, corner flowers and the couple, as in painted reels)
  still: { name: 'Still (already there)', dur: 0.01, anim: () => ({ a: 1 }) }, // bottom urns and flowers: never move
  drop: { name: 'Drop from top', dur: 1.6, anim: (p) => { const e = easeOut(Math.min(1, p * 1.25)); return { a: Math.min(1, p * 4), dy: -(1 - e) * 520, rot: Math.sin(p * Math.PI * 3) * 0.09 * (1 - p), pivot: 'top' }; } },
  // (easeOutBack: a gentle overshoot)
  // corner flowers opening out from their corner, a touch past full size then settling
  grow_tl: { name: 'Grow from top-left corner', dur: 1.7, anim: (p) => { const e = easeOutBack(p); return { a: Math.min(1, p * 3), s: 0.45 + 0.55 * e, ox: 0.05, oy: 0.05 }; } },
  grow_tr: { name: 'Grow from top-right corner', dur: 1.7, anim: (p) => { const e = easeOutBack(p); return { a: Math.min(1, p * 3), s: 0.45 + 0.55 * e, ox: 0.95, oy: 0.05 }; } },
  slide_left: { name: 'Slide in from left', dur: 1.5, anim: (p) => { const e = easeOut(p); return { a: Math.min(1, p * 2.2), dx: -(1 - e) * 380 }; } },
  slide_right: { name: 'Slide in from right', dur: 1.5, anim: (p) => { const e = easeOut(p); return { a: Math.min(1, p * 2.2), dx: (1 - e) * 380 }; } },
  rise_up: { name: 'Rise up', dur: 1.5, anim: (p) => { const e = easeOut(p); return { a: Math.min(1, p * 2), dy: (1 - e) * 280 }; } },
  soft_zoom: { name: 'Soft zoom', dur: 1.6, anim: (p) => { const e = easeOut(p); return { a: e, s: 0.72 + 0.28 * e }; } },
};
const PIC_LOOP = {
  none: { name: 'Still', anim: () => null },
  breathe: { name: 'Breathe', anim: (t) => ({ s: 1 + 0.014 * Math.sin(t * 1.05) }) },
  float: { name: 'Float', anim: (t) => ({ dy: Math.sin(t * 0.85) * 5 }) },
  sway: { name: 'Sway', anim: (t) => ({ rot: Math.sin(t * 0.7) * 0.012 }) },
  swing: { name: 'Swing', anim: (t) => ({ rot: Math.sin(t * 1.25) * 0.038 + Math.sin(t * 0.53) * 0.01, pivot: 'top' }) }, // hangs from its top (lanterns)
  glow: { name: 'Glow', anim: (t) => ({ glow: { color: 'rgba(232,196,106,0.75)', s: 8 + 8 * (0.5 + 0.5 * Math.sin(t * 1.3)) } }) },
};

// ── motion styles: what a designer would choose for each look ──
// text: entrance per role (default for the rest); hold: emphasis per role; objects: page animations on painted
// cards; onVideo: on pages whose background already moves (animated stories), kept light.
const MOTION_STYLES = {
  royal_nizami: { name: 'Royal Nizami', desc: 'Gold arrives with warmth: names revealed in gold, a slow shimmer, gold dust.', text: { default: 'rise', pre: 'elegant_fade', names: 'golden_reveal', venue: 'gold_emboss', heading: 'royal_zoom' }, hold: { names: 'shimmer' }, out: 'rise_out', pic: 'bloom', loop: 'breathe', objects: [['gold_particles', 'light'], ['light_rays', 'light']], onVideo: [['gold_particles', 'light']] },
  nikah: { name: 'Traditional Nikah', desc: 'Calm and respectful: names written by hand, a crescent and quiet stars.', text: { default: 'elegant_fade', names: 'signature', arabic: 'elegant_fade' }, hold: { names: 'breathe' }, out: 'fade', pic: 'unveil', loop: 'float', objects: [['crescent_moon', 'medium'], ['stars', 'light']], onVideo: [] },
  modern_luxury: { name: 'Modern Luxury', desc: 'Clean and cinematic: focus pulls, soft zooms, bokeh light.', text: { default: 'blur', names: 'scale_fade', pre: 'mask_reveal' }, hold: {}, out: 'blur_out', pic: 'blur', loop: 'none', objects: [['bokeh', 'light']], onVideo: [] },
  mughal: { name: 'Mughal Royal', desc: 'Grand and symmetrical: curtain reveals, a light sweep, lanterns.', text: { default: 'rise', names: 'curtain_reveal', heading: 'light_sweep' }, hold: { names: 'shimmer' }, out: 'fade', pic: 'unveil', loop: 'breathe', objects: [['lanterns', 'light'], ['jharokha', 'medium']], onVideo: [] },
  minimal_floral: { name: 'Minimal Floral', desc: 'Light and airy: letters appear one by one, a few drifting petals.', text: { default: 'elegant_fade', names: 'letter_reveal' }, hold: {}, out: 'fade', pic: 'bloom', loop: 'sway', objects: [['rose_petals', 'light']], onVideo: [['rose_petals', 'light']] },
  emerald_gold: { name: 'Emerald & Gold', desc: 'Rich and festive: light sweeps across gold names, glowing geometry.', text: { default: 'rise', names: 'light_sweep', venue: 'golden_reveal' }, hold: { names: 'shimmer' }, out: 'rise_out', pic: 'glow_in', loop: 'glow', objects: [['gold_particles', 'medium'], ['geometric', 'light']], onVideo: [['gold_particles', 'light']] },
  ivory_champagne: { name: 'Ivory & Champagne', desc: 'Soft and romantic: a warm glow, handwritten names, jasmine.', text: { default: 'soft_glow', names: 'signature' }, hold: { names: 'breathe' }, out: 'blur_out', pic: 'rise', loop: 'float', objects: [['bokeh', 'light'], ['jasmine', 'light']], onVideo: [] },
  cinematic: { name: 'Cinematic Title', desc: 'Film titles: letters drift up, gold names revealed through light, words blur away between scenes.', text: { default: 'blur_words', pre: 'tracking_in', names: 'golden_reveal', heading: 'mask_reveal', date: 'fade_up_chars', time: 'fade_up_chars', venue: 'golden_reveal', address: 'fade_words' }, hold: { names: 'shimmer' }, out: 'blur_out', pic: 'blur', loop: 'none', objects: [], onVideo: [] },
  floral_blur: { name: 'Scattered Blur', desc: 'Letters fly in sideways from a blur and snap into place, pictures bloom out of ink, a sparkle glints on the names.', text: { default: 'scatter_blur', pre: 'blur', message: 'blur_words', arabic: 'elegant_fade' }, hold: { names: 'glint', heading: 'glint' }, out: 'scatter_out', pic: 'ink', loop: 'float', objects: [['rose_petals', 'light']], onVideo: [] },
  contemporary: { name: 'Contemporary Indian', desc: 'Lively but graceful: words step in, marigolds fall, doves fly past.', text: { default: 'slide_reveal', names: 'word_reveal', date: 'scale_fade' }, hold: { names: 'float' }, out: 'rise_out', pic: 'rise', loop: 'float', objects: [['marigold', 'light'], ['doves', 'light']], onVideo: [['marigold', 'light']] },
};

/** The style a design gets when nobody has chosen one: from its own description (story tags, style, palette). */
function autoMotionStyle(scene) {
  const t = tplById(scene.template) || {};
  const words = `${t.id} ${t.name} ${t.style || ''} ${(t.tags || t.story?.tags || []).join(' ')} ${scene.event || ''}`.toLowerCase();
  if (t.film) return 'cinematic';
  if (/nikah|islamic|crescent|noor|moon/.test(words)) return 'nikah';
  if (/emerald|peacock|lantern night/.test(words)) return 'emerald_gold';
  if (/mughal|jharokha|courtyard|palace arch|doors/.test(words)) return 'mughal';
  if (/champagne|ivory|pearl|marble/.test(words)) return 'ivory_champagne';
  if (/haldi|mehndi|sangeet|baraat|marigold|colourful|dholki|festive/.test(words)) return 'contemporary';
  if (/floral|blush|lily|rose|jasmine|minimal|sage|garden/.test(words)) return 'minimal_floral';
  if (/modern|luxe|midnight|corporate|velvet/.test(words)) return 'modern_luxury';
  return 'royal_nizami';
}
const styleOf = (scene) => MOTION_STYLES[scene.motionStyle] || MOTION_STYLES[autoMotionStyle(scene)];

/** Entrance for a line: the line's own choice, the page's choice, then the style's choice for that kind of line. */
function styleFx(scene, el) {
  const st = styleOf(scene);
  const id = (el && st.text[el.role]) || st.text.default;
  return TEXT_FX[id] ? id : null;
}
function holdFx(scene, el) {
  const id = el.fxHold ?? scene.fxHold ?? styleOf(scene).hold[el.role] ?? 'none';
  return HOLD_FX[id] ? id : 'none';
}
const exitFx = (scene) => (EXIT_FX[scene.fxOut] ? scene.fxOut : EXIT_FX[styleOf(scene).out] ? styleOf(scene).out : 'fade');
const picFx = (scene, el) => (PIC_FX[el.fx] ? el.fx : PIC_FX[scene.picFx] ? scene.picFx : styleOf(scene).pic);
const picLoop = (scene, el) => (PIC_LOOP[el.fxLoop] ? el.fxLoop : PIC_LOOP[scene.picLoop] ? scene.picLoop : styleOf(scene).loop);

/** Puts a style on a page: its page animations (lighter where the background already moves); people can change
 *  any part afterwards. Manual choices on lines (el.fx) are kept. */
function applyMotionStyle(page, id) {
  const st = MOTION_STYLES[id]; if (!st) return page;
  page.motionStyle = id; page.motionAuto = false; page.fx = null; page.fxOut = null; page.fxHold = null; page.picFx = null; page.picLoop = null;
  const moving = page.bg && (page.bg.kind === 'video' || page.bg.kind === 'film');
  page.objects = (moving ? st.onVideo : st.objects).map(([oid, amount]) => ({ id: oid, amount }));
  return page;
}
/** New pages get the style of their design, with its page animations. Pages someone already styled keep theirs. */
function autoMotion(page) {
  if (!page || (page.motionStyle && !page.motionAuto) || (!page.motionAuto && ((page.objects && page.objects.length) || page.fx))) return page;
  applyMotionStyle(page, autoMotionStyle(page)); page.motionAuto = true;
  return page;
}

/** Combines an entrance (or exit) with a hold or loop animation. */
function mergeAnim(a, b) {
  if (!b) return a;
  const o = { ...a };
  if (b.a != null) o.a = (o.a ?? 1) * b.a;
  if (b.dy) o.dy = (o.dy || 0) + b.dy;
  if (b.dx) o.dx = (o.dx || 0) + b.dx;
  if (b.s) o.s = (o.s || 1) * b.s;
  if (b.rot) o.rot = (o.rot || 0) + b.rot;
  if (b.pivot) o.pivot = b.pivot;
  if (b.ox != null) { o.ox = b.ox; o.oy = b.oy; }
  if (b.blur) o.blur = Math.max(o.blur || 0, b.blur);
  if (b.glow && !o.glow) o.glow = b.glow;
  if (b.sweep != null && o.sweep == null && !o.mask) o.sweep = b.sweep;
  if (b.glint != null) o.glint = b.glint;
  if (b.dust != null) o.dust = b.dust;
  if (b.clip && !o.clip) o.clip = b.clip;
  if (b.chars && !o.chars) o.chars = b.chars;
  return o;
}

/** Every effect in the library with what it is for, for the Motion tab, the library page and the tests. */
function motionCatalog() {
  const L = [];
  for (const [id, f] of Object.entries(TEXT_FX)) L.push({ kind: 'text', id, name: f.name });
  for (const [id, f] of Object.entries(HOLD_FX)) if (id !== 'none') L.push({ kind: 'hold', id, name: f.name, desc: f.desc });
  for (const [id, f] of Object.entries(EXIT_FX)) L.push({ kind: 'exit', id, name: f.name });
  for (const [id, f] of Object.entries(PIC_FX)) L.push({ kind: 'pic', id, name: f.name });
  for (const [id, f] of Object.entries(PIC_LOOP)) if (id !== 'none') L.push({ kind: 'loop', id, name: f.name });
  for (const [id, f] of Object.entries(OBJ_FX)) L.push({ kind: 'object', id, name: f.name });
  for (const [id, f] of Object.entries(MOTION_STYLES)) L.push({ kind: 'style', id, name: f.name, desc: f.desc });
  for (const [id, f] of Object.entries(PARTICLE_KINDS)) L.push({ kind: 'particle', id, name: f.name, desc: 'A particle system on the page, behind the words.' });
  for (const [id, f] of Object.entries(ATMOS)) L.push({ kind: 'atmos', id, name: f.name, desc: 'Light and air over the picture.' });
  for (const [id, f] of Object.entries(CAMERA_PRESETS)) L.push({ kind: 'camera', id, name: f.name, desc: 'How the camera moves over the page.' });
  for (const [id, f] of Object.entries(TRANSITIONS)) L.push({ kind: 'transition', id, name: f.name, desc: 'How this page hands over to the next.' });
  for (const [id, f] of Object.entries(PRESETS)) L.push({ kind: 'preset', id, name: f.name, desc: `A complete look (${f.tags}): text, typography, particles, light, camera and transition.` });
  for (const [id, f] of Object.entries(MATERIALS)) L.push({ kind: 'material', id, name: f.name, desc: 'How the letters are filled. Drop it on a line.' });
  for (const [id, f] of Object.entries(TREATMENTS)) L.push({ kind: 'treatment', id, name: f.name, desc: 'A look for every kind of line on the page: names, headings, date, venue, greetings.' });
  return L;
}
