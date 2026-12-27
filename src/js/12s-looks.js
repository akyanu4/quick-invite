// ───────────────────────────── Looks: Modern, Classic, Traditional ─────────────────────────────
// One place that says which designs, styles and effects are modern, classic or traditional, so customers can
// filter by look. 'any' means it suits every look (a plain fade, a camera move); 'any' items show under every filter.
// A template can set its own `look`; otherwise LOOK_TPL or its style decides.

const LOOKS = [['modern', 'Modern', 'Clean, minimal, cinematic'], ['classic', 'Classic', 'Ivory, pearl, florals, timeless'], ['traditional', 'Traditional', 'Royal, Mughal, Nizami, Nikah, festive']];
const lookName = (k) => (LOOKS.find((l) => l[0] === k) || [k, 'Any look'])[1];

const LOOK_TPL = {
  modern: ['modern_luxury', 'minimal_ivory', 'corporate_navy', 'birthday_confetti', 'baby_clouds', 'house_sage', 'black_velvet_roses', 'qs_mi_story_marble', 'qs_il_reception_suit'],
  classic: ['floral_blush', 'walima_champagne', 'engagement_rings', 'anniversary_laurel', 'champagne_luxury', 'ivory_jasmine_arch', 'pearl_crescent', 'watercolour_lanterns', 'vintage_royal', 'peacock_elegance',
    'qs_il_blush_florals', 'qs_il_ivory_frame', 'qs_fc_vintage_garden', 'qs_fc_story_ivory', 'qs_vt_story_family', 'qs_sk_story_classic', 'qs_sk_story_colour', 'qs_sk_story_family', 'qs_bl_lily_story', 'qs_bl_lily_studio',
    'qs_il_floral_arch', 'qs_il_story_garden', 'qs_il_rose_courtyard', 'qs_il_sage_arch', 'qs_il_story_sagearch', 'qs_il_couple_chairs', 'qs_fc_family', 'qs_bw_blue_roses'],
};
function templateLook(t) {
  if (t.look) return t.look;
  for (const [k, ids] of Object.entries(LOOK_TPL)) if (ids.includes(t.id)) return k;
  return 'traditional';
}

// effects: listed ids are modern or classic or traditional; everything else suits any look
const LOOK_FX = {
  text: {
    modern: ['tracking_in', 'slide_up_words', 'blur_words', 'fade_words', 'scatter_blur', 'mask_reveal', 'slide_reveal', 'scale_fade', 'typewriter', 'blur_chars', 'drop_chars', 'scale_chars', 'rotate_chars', 'random_fade', 'raining', 'center_out', 'wave_in', 'flip3d', 'cinematic_fade', 'soft_focus', 'word_reveal', 'dissolve', 'fade_up_chars', 'blur'],
    classic: ['elegant_fade', 'letter_reveal', 'signature', 'stroke_draw', 'soft_glow', 'glow_pulse', 'floating', 'slow_reveal'],
    traditional: ['golden_reveal', 'royal_zoom', 'gold_emboss', 'sparkle_reveal', 'curtain_reveal', 'light_sweep'],
  },
  exit: { modern: ['scatter_out', 'letter_dissolve', 'mask_collapse', 'zoom_exit', 'sweep_out'], classic: ['glow_out'], traditional: ['particle_dissolve'] },
  hold: { traditional: ['shimmer', 'glint'] },
  pic: { modern: ['blur', 'unveil'], classic: ['bloom', 'glow_in'], traditional: ['ink'] },
  object: {
    modern: ['bokeh', 'light_rays', 'geometric'],
    classic: ['rose_petals', 'close_petals', 'glitter_wave', 'glitter_fountain', 'glitter_fountain_soft', 'roses_opening', 'flower_bloom', 'floral_border', 'floral_corners', 'doves', 'butterflies', 'candles', 'ribbons', 'clouds'],
    traditional: ['jasmine', 'crescent_moon', 'lanterns', 'mughal_arch', 'jharokha', 'curtains', 'marigold', 'diyas', 'mandala', 'chandeliers', 'fountain', 'gold_particles', 'glitter_swirl'],
  },
  style: { modern: ['modern_luxury', 'contemporary', 'cinematic', 'floral_blur'], classic: ['minimal_floral', 'ivory_champagne'], traditional: ['royal_nizami', 'nikah', 'mughal', 'emerald_gold'] },
  particle: { modern: ['bokeh', 'orbs', 'confetti', 'champagne', 'magic', 'sparkles'], classic: ['rose_petals', 'flower_petals', 'pollen', 'snow'], traditional: ['gold_dust', 'fireflies'] },
  transition: {
    modern: ['push', 'zoom_through', 'flip3d', 'gradient_wipe', 'blur', 'iris', 'circle', 'lens_flare', 'mask_reveal', 'silhouette', 'shadow_reveal', 'soft_focus'],
    classic: ['cross_dissolve', 'floral', 'petal_wipe', 'page_turn', 'frame', 'premium_fade', 'fabric', 'bokeh', 'bloom'],
    traditional: ['gold_wipe', 'palace_door', 'arch', 'curtain', 'gold_dust', 'gold_particle_dissolve', 'radial_light', 'light_sweep', 'smoke', 'particle'],
  },
  material: { modern: ['crystal', 'glass', 'neon', 'edge_glow', 'gradient_metal', 'extruded', 'silver_emboss'], classic: ['pearl', 'champagne', 'rose_gold', 'embossed'], traditional: ['gold_foil', 'metallic_gold', 'illuminated'] },
  treatment: { modern: ['crystal_modern', 'midnight_silver'], classic: ['pearl_elegance', 'rose_romance'], traditional: ['royal_gold', 'illuminated'] },
};
const PRESET_LOOK = { modern: 'modern', classic: 'classic', romantic: 'classic', vintage: 'classic', royal: 'traditional', festive: 'traditional' };

/** The look of a library item ({ kind, id }): 'modern' | 'classic' | 'traditional' | 'any'. */
function itemLook(item) {
  if (item.kind === 'preset') return PRESET_LOOK[PRESETS[item.id]?.tags] || 'any';
  const m = LOOK_FX[item.kind]; if (!m) return 'any';
  for (const [k, ids] of Object.entries(m)) if (ids.includes(item.id)) return k;
  return 'any';
}
const lookMatch = (look, want) => !want || look === want || look === 'any';
const lookBadge = (look) => (look && look !== 'any' ? `<span class="look-badge ${look}">${lookName(look)}</span>` : '');

/** Look chips: All, Modern, Classic, Traditional. onPick(key). */
function lookChips(cur, onPick, counts) {
  const row = h(`<div class="fx-tags look-chips" role="group" aria-label="Look"></div>`);
  for (const [k, n] of [['', 'All looks'], ...LOOKS]) {
    const b = h(`<button class="${cur === k ? 'on' : ''}" aria-pressed="${cur === k}">${n}${counts && k ? ` <small>${counts[k] ?? 0}</small>` : ''}</button>`);
    b.onclick = () => onPick(k);
    row.appendChild(b);
  }
  return row;
}
