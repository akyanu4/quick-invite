// ───────────────────────────── Effects Factory, phase 2: luxury typography ─────────────────────────────
// Materials: how a line's letters are filled (gold foil, metallic gold, rose gold, champagne, silver, pearl,
// crystal, glass, neon, edge glow, embossed, extruded, illuminated calligraphy). Set per line (el.material) or by a
// typography treatment for the whole page. Each material has a version for dark pictures and one for light pictures,
// chosen from what is really behind the line (el._bgLum), so a pale material never sits on a pale card.
// Also: the remaining entrances and exits of the effects list, and per-layer exits (el.fxOut).

const foilPattern = (() => { let pat = null; return (c) => {
  if (pat) return pat;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
  let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) { const g = Math.round(90 + R() * 165); x.fillStyle = `rgba(${g},${g},${g},${0.25 + R() * 0.6})`; x.fillRect(R() * 64, R() * 64, 1 + R() * 2.2, 1 + R() * 1.2); }
  for (let i = 0; i < 6; i++) { x.strokeStyle = `rgba(255,255,255,${0.2 + R() * 0.3})`; x.beginPath(); x.moveTo(R() * 64, R() * 64); x.lineTo(R() * 64, R() * 64); x.stroke(); }
  pat = c.createPattern(cv, 'repeat'); return pat;
}; })();

// stops: colours top → bottom of the letters (metal catches light in bands); light: the version for light pictures
const MATERIALS = {
  gold_foil: { name: 'Gold Foil', stops: ['#8A6A2A', '#F3DE9A', '#B98B32', '#FBEBB0', '#9C7631'], light: ['#6B4E17', '#C9A24A', '#7E5A1C', '#D8B35A', '#5E4413'], foil: 0.4, edge: ['rgba(60,40,10,0.55)', 0.012], tag: 'royal' },
  metallic_gold: { name: 'Metallic Gold', stops: ['#6E4F18', '#FFF1B8', '#C2902F', '#7B5A1E', '#F5D78A'], light: ['#5A3F10', '#C9A04A', '#8A6420', '#4E360C', '#B88A35'], sheen: 0.35, edge: ['rgba(60,40,10,0.5)', 0.01], tag: 'royal' },
  rose_gold: { name: 'Rose Gold', stops: ['#B76E79', '#F7D1C9', '#C98B84', '#F1C3B5', '#A9646B'], light: ['#8E4C55', '#C98B84', '#9A5A60', '#B87A72', '#7E4048'], sheen: 0.3, tag: 'romantic' },
  champagne: { name: 'Champagne Gold', stops: ['#C9B08A', '#FFF4DE', '#D8C3A0', '#F6E7C8'], light: ['#6E5634', '#94784E', '#5E4628', '#86683C'], sheen: 0.25, tag: 'classic' },
  silver_emboss: { name: 'Silver Embossed', stops: ['#8E959C', '#FFFFFF', '#B8BEC4', '#6F767D', '#E6EAEE'], light: ['#4E555C', '#9AA2AA', '#5E656C', '#3E454C'], emboss: 0.9, tag: 'modern' },
  pearl: { name: 'Pearl', stops: ['#EDE6F2', '#FFFFFF', '#F3E9E2', '#E2EAF4', '#FFFDF8'], light: ['#5E5468', '#857A92', '#6E625C', '#56627A'], glow: ['rgba(255,255,255,0.6)', 10], tag: 'classic' },
  crystal: { name: 'Crystal', stops: ['#E8F4FF', '#FFFFFF', '#CFE6FA', '#FFFFFF'], light: ['#4A7FA8', '#7FB0D8', '#3E6E96', '#6A9CC4'], edge: ['rgba(255,255,255,0.95)', 0.02], glow: ['rgba(180,220,255,0.7)', 12], tag: 'modern' },
  glass: { name: 'Glass', stops: ['rgba(255,255,255,0.55)', 'rgba(255,255,255,0.18)', 'rgba(255,255,255,0.4)'], light: ['rgba(30,40,50,0.8)', 'rgba(30,40,50,0.55)', 'rgba(30,40,50,0.75)'], edge: ['rgba(255,255,255,0.9)', 0.016], sheen: 0.45, tag: 'modern' },
  neon: { name: 'Subtle Neon Glow', stops: ['#FFF3DA', '#FFE2A8'], light: ['#8A5A10', '#A86E14'], glow: ['rgba(255,196,90,0.95)', 22], tag: 'modern' },
  edge_glow: { name: 'Golden Edge Glow', stops: null, glow: ['rgba(232,196,106,0.95)', 16], edge: ['rgba(255,226,150,0.9)', 0.01], tag: 'royal' },
  embossed: { name: 'Embossed', stops: null, emboss: 1, tag: 'classic' },
  gradient_metal: { name: 'Gradient Metallic', stops: 'accent', sheen: 0.3, tag: 'modern' },
  extruded: { name: 'Luxury 3D Extruded', stops: ['#F7E3A6', '#D9B25E', '#B48A3A'], light: ['#B48A3A', '#8C6A2A', '#6E5020'], depth: 0.9, depthCol: '#5E4413', tag: 'royal' },
  illuminated: { name: 'Illuminated Calligraphy', stops: ['#FFF0C0', '#E8C46A', '#FFF6D8', '#C99A3C'], light: ['#8A6420', '#B8862E', '#6E4E18', '#A87A28'], glow: ['rgba(255,210,120,0.85)', 18], foil: 0.25, tag: 'royal' },
};

/** Sets up the letters' fill for a material (called by drawText). Returns the passes to add after the fill. */
function materialFill(c, el, col) {
  const m = MATERIALS[el.material]; if (!m) return null;
  const i = el._ink || el._box; if (!i) return null;
  const onLight = (el._bgLum ?? 0.3) > 0.62;
  let stops = onLight && m.light ? m.light : m.stops;
  if (stops === 'accent') stops = [mix(col, '#000000', 0.35), mix(col, '#ffffff', 0.55), col, mix(col, '#000000', 0.25)];
  // the metal catches light the same way on every line: the gradient runs over each line, not the whole block
  const lineFill = stops ? (y0, h) => { const g = c.createLinearGradient(0, y0, 0, y0 + Math.max(1, h)); stops.forEach((s, k) => g.addColorStop(k / (stops.length - 1), s)); return g; } : null;
  if (m.glow && !onLight) { c.shadowColor = m.glow[0]; c.shadowBlur = m.glow[1] * (Math.hypot(c.getTransform().a, c.getTransform().b) || 1); c.shadowOffsetY = 0; }
  return { m, onLight, lineFill };
}

// ── the rest of the effects list ──
Object.assign(TEXT_FX, {
  cinematic_fade: { name: 'Cinematic Fade In', dur: 2.2, anim: (p) => { const e = easeInOut(p); return { a: e, s: 1.04 - 0.04 * e, blur: (1 - e) * 4 }; } },
  slow_reveal: { name: 'Elegant Slow Reveal', dur: 2.8, anim: (p) => { const e = easeInOut(p); return { a: Math.min(1, p * 2), clip: p < 1 ? { kind: 'rise', p: e } : null, dy: (1 - e) * 6 }; } },
  soft_focus: { name: 'Soft Focus Reveal', dur: 2, anim: (p) => { const e = easeOut(p); return { a: e, blur: (1 - e) * 14, glow: { color: null, s: 18 * (1 - e) + 0.1 } }; } },
});
Object.assign(EXIT_FX, {
  letter_dissolve: { name: 'Letter Dissolve', anim: (e) => (e <= 0 ? { a: 1 } : { a: 1, chars: { fallbackA: 1 - e, fn: (f) => ({ a: 1 - clamp((e - hash01(f.i + 21) * 0.65) / 0.35, 0, 1) }) } }) },
  particle_dissolve: { name: 'Particle Dissolve', anim: (e) => (e <= 0 ? { a: 1 } : { a: 1, dust: e, chars: { fallbackA: 1 - e, fn: (f) => { const q = clamp((e - hash01(f.i + 31) * 0.55) / 0.45, 0, 1); return { a: 1 - q, dy: -q * 10, blur: q * 4 }; } } }) },
  sweep_out: { name: 'Light Sweep Exit', anim: (e) => ({ sweep: Math.min(1, e * 1.6), a: 1 - Math.max(0, (e - 0.45) / 0.55) }) },
  mask_collapse: { name: 'Mask Collapse', anim: (e) => ({ a: e > 0.98 ? 0 : 1, clip: e > 0 ? { kind: 'center', p: 1 - easeInOut(e) } : null }) },
  zoom_exit: { name: 'Cinematic Zoom Exit', anim: (e) => ({ a: 1 - e, s: 1 + 0.13 * e, blur: e * 6 }) },
  glow_out: { name: 'Soft Glow Disappearance', anim: (e) => ({ a: 1 - e * e, glow: { color: null, s: 4 + 26 * e } }) },
});
EXIT_FX.rise_out.name = 'Floating Exit (rise and fade)';

/** Particle dissolve: light specks lifting off the line as it goes. */
function drawDust(c, ink, e, light) {
  c.save(); c.globalCompositeOperation = light ? 'source-over' : 'lighter';
  for (let k = 0; k < 70; k++) {
    const h1 = hash01(k + 3), h2 = hash01(k + 77), h3 = hash01(k + 151), q = clamp((e - h1 * 0.5) / 0.5, 0, 1); if (q <= 0 || q >= 1) continue;
    const x = ink.x + h2 * ink.w + (h3 - 0.5) * 60 * q, y = ink.y + h3 * ink.h - q * (40 + 80 * h2), r = 1.2 + h1 * 2.4;
    c.fillStyle = light ? `rgba(150,110,40,${(1 - q) * 0.8})` : `rgba(255,232,170,${(1 - q) * 0.9})`;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

// ── typography treatments: what a designer would give each kind of line, as sets ──
// role → { material, fx (entrance), hold, out }; parents/families are the heading role; greetings the arabic role
const TREATMENTS = {
  royal_gold: { name: 'Royal Gold', names: { material: 'gold_foil', fx: 'golden_reveal', hold: 'shimmer' }, heading: { material: 'metallic_gold', fx: 'mask_reveal' }, venue: { material: 'metallic_gold', fx: 'light_sweep' }, date: { material: 'champagne', fx: 'fade_up_chars' }, arabic: { material: 'illuminated', fx: 'cinematic_fade' }, pre: { fx: 'tracking_in' }, message: { fx: 'blur_words' }, out: 'sweep_out' },
  pearl_elegance: { name: 'Pearl Elegance', names: { material: 'pearl', fx: 'soft_focus', hold: 'breathe' }, heading: { material: 'champagne', fx: 'cinematic_fade' }, venue: { material: 'champagne', fx: 'slow_reveal' }, date: { material: 'pearl', fx: 'fade_words' }, arabic: { material: 'pearl', fx: 'cinematic_fade' }, pre: { fx: 'elegant_fade' }, message: { fx: 'fade_words' }, out: 'glow_out' },
  midnight_silver: { name: 'Midnight Silver', names: { material: 'silver_emboss', fx: 'tracking_in', hold: 'glint' }, heading: { material: 'silver_emboss', fx: 'mask_reveal' }, venue: { material: 'crystal', fx: 'light_sweep' }, date: { material: 'silver_emboss', fx: 'fade_up_chars' }, arabic: { material: 'crystal', fx: 'cinematic_fade' }, pre: { fx: 'tracking_in' }, message: { fx: 'blur_words' }, out: 'zoom_exit' },
  rose_romance: { name: 'Rose Romance', names: { material: 'rose_gold', fx: 'signature', hold: 'breathe' }, heading: { material: 'rose_gold', fx: 'slow_reveal' }, venue: { material: 'rose_gold', fx: 'golden_reveal' }, date: { material: 'champagne', fx: 'fade_words' }, arabic: { material: 'rose_gold', fx: 'cinematic_fade' }, pre: { fx: 'elegant_fade' }, message: { fx: 'fade_words' }, out: 'letter_dissolve' },
  crystal_modern: { name: 'Crystal Modern', names: { material: 'crystal', fx: 'scale_chars', hold: 'glint' }, heading: { material: 'glass', fx: 'blur_chars' }, venue: { material: 'neon', fx: 'mask_reveal' }, date: { material: 'crystal', fx: 'slide_up_words' }, arabic: { material: 'crystal', fx: 'cinematic_fade' }, pre: { fx: 'tracking_in' }, message: { fx: 'blur_words' }, out: 'particle_dissolve' },
  illuminated: { name: 'Illuminated Manuscript', names: { material: 'illuminated', fx: 'signature', hold: 'shimmer' }, heading: { material: 'extruded', fx: 'golden_reveal' }, venue: { material: 'illuminated', fx: 'light_sweep' }, date: { material: 'gold_foil', fx: 'fade_up_chars' }, arabic: { material: 'illuminated', fx: 'slow_reveal' }, pre: { fx: 'elegant_fade' }, message: { fx: 'fade_words' }, out: 'particle_dissolve' },
};
/** Puts a treatment on every line of a page (lines given their own look by hand afterwards keep it). */
function applyTreatment(page, id) {
  const t = TREATMENTS[id]; if (!t) return page;
  page.treatment = id; page.fxOut = t.out || page.fxOut;
  for (const el of page.elements) {
    if (el.type !== 'text') continue;
    const r = t[el.role] || (el.role === 'time' ? t.date : el.role === 'address' || el.role === 'note' ? t.message : null);
    el.material = r?.material || null; el.fx = r?.fx || el.fx || null; el.fxHold = r?.hold || null;
  }
  page.motionAuto = false;
  return page;
}
