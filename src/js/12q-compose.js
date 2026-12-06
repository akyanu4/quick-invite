// ───────────────────────────── Effects Factory, phase 7: describe a look ─────────────────────────────
// "royal night with fireflies, slow and subtle" → a preset, its intensity and transition length, and any particles or
// light the words ask for. Rule-based and deterministic: the same words always give the same video, nothing is
// sent anywhere and nothing costs money. composeLook(text) returns the plan; applyComposed(page, plan) applies it.

const LOOK_WORDS = {
  // words that point at presets (each word adds weight to the presets named)
  royal: ['royal_gold', 'mughal_royal', 'nizami_night', 'burgundy_gold', 'kohinoor', 'palace_courtyard'], regal: ['royal_gold', 'mughal_royal'],
  mughal: ['mughal_royal', 'palace_courtyard', 'heritage_haveli'], nizami: ['nizami_night', 'royal_gold'], palace: ['palace_courtyard', 'mughal_royal'], haveli: ['heritage_haveli'],
  nikah: ['moonlit_nikah', 'dua_moment', 'sufi_evening'], islamic: ['moonlit_nikah', 'arabian_nights'], dua: ['dua_moment'], sufi: ['sufi_evening'], arabian: ['arabian_nights'],
  walima: ['walima_evening', 'pearl_elegance'], valima: ['walima_evening'], mehndi: ['mehndi_green'], mehendi: ['mehndi_green'], haldi: ['haldi_sunshine'], sangeet: ['sangeet_lights'], baraat: ['baraat_fireworks'], engagement: ['rose_gold_dream', 'crystal_ball'], reception: ['crystal_ball', 'velvet_night'], anniversary: ['silver_jubilee', 'starlit_promise'], jubilee: ['silver_jubilee'],
  modern: ['modern_minimal', 'midnight_luxury', 'editorial', 'crystal_ball'], minimal: ['modern_minimal', 'blush_minimal', 'champagne_minimal'], minimalist: ['modern_minimal', 'blush_minimal'], clean: ['modern_minimal', 'champagne_minimal'], editorial: ['editorial'], contemporary: ['editorial', 'modern_minimal'],
  romantic: ['floral_romance', 'rose_garden', 'rose_gold_dream', 'starlit_promise'], romance: ['floral_romance', 'vintage_romance'], love: ['floral_romance', 'starlit_promise'], dreamy: ['opal_dream', 'enchanted_garden'], magical: ['enchanted_garden', 'arabian_nights'], fairy: ['enchanted_garden'],
  vintage: ['vintage_romance', 'cinema_classic', 'heritage_haveli'], classic: ['cinema_classic', 'pearl_elegance', 'frame_story'], cinematic: ['cinema_classic', 'golden_hour', 'midnight_luxury'], film: ['cinema_classic'], retro: ['cinema_classic', 'vintage_romance'],
  festive: ['marigold_festival', 'confetti_party', 'baraat_fireworks'], party: ['confetti_party', 'sangeet_lights'], celebration: ['confetti_party', 'baraat_fireworks'], fun: ['confetti_party', 'flip_book'], bright: ['haldi_sunshine', 'marigold_festival'],
  elegant: ['pearl_elegance', 'ivory_arch', 'walima_evening'], luxury: ['midnight_luxury', 'crystal_ball', 'velvet_night'], luxurious: ['midnight_luxury', 'velvet_night'], grand: ['palace_courtyard', 'mughal_royal'], soft: ['pearl_elegance', 'blush_minimal', 'garden_dawn'], calm: ['dua_moment', 'champagne_minimal'], peaceful: ['dua_moment', 'garden_dawn'],
  // colours
  gold: ['royal_gold', 'golden_hour', 'emerald_jewel'], golden: ['golden_hour', 'royal_gold'], emerald: ['emerald_jewel', 'lantern_night'], green: ['emerald_jewel', 'mehndi_green'], burgundy: ['burgundy_gold'], maroon: ['burgundy_gold'], red: ['burgundy_gold', 'rose_garden'],
  pearl: ['pearl_elegance', 'pearl_crystal'], ivory: ['ivory_arch', 'pearl_elegance'], white: ['pearl_elegance', 'snowfall'], champagne: ['champagne_toast', 'champagne_minimal'], blush: ['blush_minimal'], pink: ['rose_gold_dream', 'blush_minimal'], rose: ['rose_garden', 'rose_gold_dream'],
  blue: ['midnight_blue_gold', 'midnight_luxury'], navy: ['midnight_blue_gold'], silver: ['silver_jubilee', 'midnight_luxury'], yellow: ['haldi_sunshine'], orange: ['marigold_festival', 'saffron_temple'], saffron: ['saffron_temple'], purple: ['opal_dream', 'velvet_night'], black: ['velvet_night', 'midnight_luxury'], crystal: ['crystal_ball', 'pearl_crystal'], diamond: ['kohinoor', 'crystal_ball'],
  // time and place
  night: ['nizami_night', 'midnight_luxury', 'lantern_night', 'starlit_promise'], evening: ['walima_evening', 'sufi_evening'], moon: ['moonlit_nikah'], moonlit: ['moonlit_nikah'], dawn: ['garden_dawn'], morning: ['garden_dawn', 'haldi_sunshine'], sunset: ['golden_hour'], sunshine: ['haldi_sunshine'],
  garden: ['garden_dawn', 'persian_garden', 'enchanted_garden', 'rose_garden'], winter: ['snowfall'], rain: ['monsoon'], monsoon: ['monsoon'], lantern: ['lantern_night'], lanterns: ['lantern_night'], frame: ['frame_story'], arch: ['ivory_arch', 'palace_courtyard'],
};
// words that ask for particles or light (added on top of the preset)
const LOOK_PARTS = { petals: 'rose_petals', petal: 'rose_petals', roses: 'rose_petals', flowers: 'flower_petals', jasmine: 'flower_petals', stars: 'stars', starry: 'stars', fireflies: 'fireflies', snow: 'snow', snowfall: 'snow', sparkle: 'sparkles', sparkles: 'sparkles', glitter: 'sparkles', orbs: 'orbs', bubbles: 'champagne', confetti: 'confetti', dust: 'gold_dust', bokeh: 'bokeh', pollen: 'pollen', magic: 'magic' };
const LOOK_ATMOS = { fog: 'fog', mist: 'fog', misty: 'fog', smoke: 'fog', haze: 'haze', hazy: 'haze', rays: 'rays', sunbeams: 'rays', beams: 'rays', flare: 'flare', glow: 'glow', glowing: 'glow', vignette: 'vignette', shadows: 'shadows', blur: 'dof', dreamy: 'dof' };
const LOOK_CAMERA = { zoom: 'zoom_in', 'push-in': 'push_in', push: 'push_in', dolly: 'dolly_in', pan: 'pan_right', drift: 'drift', floating: 'drift', orbit: 'orbit', rise: 'rise', rising: 'rise', still: null, static: null };
const LOOK_TRANS = { curtain: 'curtain', curtains: 'curtain', door: 'palace_door', doors: 'palace_door', wipe: 'gold_wipe', dissolve: 'cross_dissolve', iris: 'iris', page: 'page_turn', turn: 'page_turn', flip: 'flip3d', circle: 'circle', sweep: 'light_sweep' };

function composeLook(text) {
  const words = String(text || '').toLowerCase().replace(/[^a-z\- ]+/g, ' ').split(/\s+/).filter(Boolean);
  const score = {}; const why = [];
  for (const w of words) (LOOK_WORDS[w] || []).forEach((id, i) => { score[id] = (score[id] || 0) + (3 - Math.min(2, i) * 0.5); });
  // the preset's own name and tag count too ("festive", "royal gold")
  for (const [id, pr] of Object.entries(PRESETS)) {
    const nm = pr.name.toLowerCase();
    for (const w of words) { if (w.length > 3 && nm.includes(w)) score[id] = (score[id] || 0) + 2; if (pr.tags === w) score[id] = (score[id] || 0) + 1; }
  }
  // highest score wins; ties go to the order of the library (stable, so the result never changes)
  const order = Object.keys(PRESETS);
  const best = Object.entries(score).sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0]))[0];
  const preset = best ? best[0] : 'royal_gold';
  why.push(best ? `“${PRESETS[preset].name}” fits ${words.filter((w) => (LOOK_WORDS[w] || []).includes(preset) || PRESETS[preset].name.toLowerCase().includes(w) && w.length > 3).map((w) => `“${w}”`).join(', ') || 'the description'}` : 'Nothing matched, so the classic Royal Gold look');
  // strength and pace
  let intensity = 1, duration = 1.2;
  const has = (...l) => l.some((w) => words.includes(w));
  if (has('subtle', 'gentle', 'light', 'soft', 'minimal', 'simple', 'calm', 'quiet', 'understated')) intensity = 0.65;
  if (has('rich', 'dramatic', 'grand', 'lavish', 'bold', 'lots', 'heavy', 'opulent')) intensity = 1.35;
  if (has('slow', 'slowly', 'graceful', 'cinematic', 'leisurely')) duration = 1.8;
  if (has('quick', 'fast', 'snappy', 'short', 'energetic')) duration = 0.7;
  if (intensity !== 1) why.push(intensity < 1 ? 'kept subtle' : 'made richer');
  if (duration !== 1.2) why.push(duration > 1.2 ? 'slower changes between pages' : 'quicker changes between pages');
  const parts = [...new Set(words.map((w) => LOOK_PARTS[w]).filter(Boolean))].slice(0, 2);
  const atmos = [...new Set(words.map((w) => LOOK_ATMOS[w]).filter(Boolean))].slice(0, 3);
  const camW = words.find((w) => w in LOOK_CAMERA), camera = camW !== undefined ? LOOK_CAMERA[camW] : undefined;
  const trW = words.find((w) => LOOK_TRANS[w]), transition = trW ? LOOK_TRANS[trW] : null;
  if (parts.length) why.push('with ' + parts.map((k) => PARTICLE_KINDS[k].name.toLowerCase()).join(' and '));
  if (atmos.length) why.push('and ' + atmos.map((k) => ATMOS[k].name.toLowerCase()).join(', '));
  if (camera !== undefined) why.push(camera ? CAMERA_PRESETS[camera].name.toLowerCase() : 'a still camera');
  if (transition) why.push(TRANSITIONS[transition].name.toLowerCase() + ' between pages');
  return { preset, intensity, duration, parts, atmos, camera, transition, why: why.join('; ') + '.' };
}

function applyComposed(page, plan) {
  applyPreset(page, plan.preset, { intensity: plan.intensity, duration: plan.duration });
  for (const k of plan.parts) if (!page.particles.some((p) => p.kind === k)) page.particles.push({ kind: k, count: Math.round(PARTICLE_KINDS[k].count * plan.intensity) });
  page.particles = page.particles.slice(-4);
  for (const k of plan.atmos) if (!page.atmos.some((a) => a.kind === k)) page.atmos.push({ kind: k, intensity: plan.intensity });
  page.atmos = page.atmos.slice(-6);
  if (plan.camera !== undefined) { if (plan.camera) page.camera.preset = { id: plan.camera, intensity: plan.intensity }; else delete page.camera.preset; }
  if (plan.transition) page.transition = { id: plan.transition, dur: plan.duration };
  page.preset.described = true;
  return page;
}
