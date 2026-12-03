// ───────────────────────── painted designs (AI-painted, text-free artwork + live text) ─────────────────────────
// Each picture has a blank panel; `area` is that panel's safe text box as fractions of the picture.
// The picture is fitted to every size by covering it (a little is trimmed from the edges), and the
// text box moves with it. Text, date block, monogram and every check stay live.

const ART = new Map(); // src -> Image
function artImage(src) {
  let im = ART.get(src);
  if (!im) {
    im = new Image(); im.decoding = 'async'; im.src = src;
    im.onload = () => { if (typeof bgCache !== 'undefined') bgCache.clear(); if (typeof S !== 'undefined' && S.view === 'editor' && S.scene && tplById(S.scene.template).art === src && typeof refresh === 'function') refresh({ noHist: true }); };
    ART.set(src, im);
  }
  return im;
}
const artReady = (t) => !t.art || (artImage(t.art).complete && artImage(t.art).naturalWidth > 0);
/** Where the picture lands on a W×H canvas (cover fit, centred). */
function artFit(W, H, iw = 1024, ih = 1536) { const k = Math.max(W / iw, H / ih); return { k, x: (W - iw * k) / 2, y: (H - ih * k) / 2, w: iw * k, h: ih * k }; }

function painted(cfg) {
  return {
    collection: 'Islamic & Nikah', premium: true, status: 'review', formats: ['card', 'story', 'post'], painted: true,
    variants: [{ name: 'Original', p: {} }],
    ...cfg,
    art: `media/art/${cfg.file}.jpg`,
    paint(c, W, H, p) {
      const im = artImage(this.art), f = artFit(W, H);
      if (im.complete && im.naturalWidth) c.drawImage(im, f.x, f.y, f.w, f.h);
      else { O.fillBg(c, W, H, p.bg, p.bg2); c.fillStyle = p.panel || '#F3ECE0'; const a = this.area; c.fillRect(f.x + a[0] * f.w, f.y + a[1] * f.h, (a[2] - a[0]) * f.w, (a[3] - a[1]) * f.h); }
    },
    column(W, H) { const f = artFit(W, H), a = this.area; return { x: f.x + a[0] * f.w, y: f.y + a[1] * f.h, w: (a[2] - a[0]) * f.w, h: (a[3] - a[1]) * f.h }; },
    keepOut: () => [],
  };
}

TEMPLATES.push(
  painted({
    id: 'emerald_arch_nikah', file: 'emerald_arch_nikah', name: 'Emerald Arch', style: 'Painted Mughal arch', layout: 'Ivory arch panel in an emerald and gold jaali wall',
    colors: ['emerald', 'gold', 'ivory'], events: ['nikah', 'wedding', 'walima', 'engagement'],
    fonts: { display: 'Cinzel', script: 'Great Vibes', body: 'Cormorant Garamond', serifBody: 'Cormorant Garamond' },
    roles: { date: { block: 'stack' }, pre: { ls: 3, size: 25, weight: 500 }, message: { size: 34 }, names: { size: 118 }, address: { size: 27, weight: 500 }, note: { size: 25, weight: 500 }, time: { weight: 500 } },
    blurb: 'Ivory arch in an emerald wall of gold jaali, with glowing lanterns and jasmine.',
    area: [0.255, 0.205, 0.745, 0.745],
    p: { bg: '#123A2C', bg2: '#0A231A', panel: '#E4D9CB', line: '#A57E36', ink: '#2E2A20', accent: '#1E4A36', muted: '#5E5440', light: '#FFFFFF', dark: '#151510' },
  }),
  painted({
    id: 'ivory_jasmine_arch', file: 'ivory_jasmine_arch', name: 'Ivory Jasmine Arch', style: 'Painted marble arch', layout: 'Marble arch with roses, jasmine and lanterns',
    colors: ['ivory', 'gold', 'white'], events: ['nikah', 'wedding', 'walima', 'engagement', 'anniversary'],
    fonts: { display: 'Cormorant Garamond', script: 'Pinyon Script', body: 'Montserrat', serifBody: 'Cormorant Garamond' },
    roles: { date: { block: true }, pre: { ls: 4, size: 25 }, heading: { ls: 5 }, message: { size: 36 }, names: { size: 112 }, time: { size: 25 }, address: { size: 26, weight: 400 }, note: { size: 26 } },
    blurb: 'A white marble arch dressed in cream roses and jasmine, lanterns glowing either side.',
    area: [0.27, 0.2, 0.73, 0.755],
    p: { bg: '#EFE6DA', bg2: '#E2D6C6', panel: '#EDE3D9', line: '#A9803A', ink: '#33291E', accent: '#7A5A22', muted: '#6A5A44', light: '#FFFFFF', dark: '#1E1912' },
  }),
  painted({
    id: 'black_velvet_roses', file: 'black_velvet_roses', name: 'Velvet Rose & Lantern', style: 'Painted black and gold', layout: 'Ivory card on black velvet with roses and a lantern',
    colors: ['black', 'gold', 'burgundy', 'ivory'], events: ['wedding', 'nikah', 'walima', 'engagement', 'anniversary'], monogram: true,
    fonts: { display: 'Cinzel', script: 'Great Vibes', body: 'EB Garamond', serifBody: 'EB Garamond' },
    roles: { date: { block: 'stack' }, pre: { ls: 3, size: 24 }, message: { size: 31, upper: true, ls: 1.5, fontKey: 'display', lh: 1.45 }, names: { size: 118 }, venue: { ls: 2 }, address: { size: 26, weight: 400, upper: true, ls: 1 }, note: { fontKey: 'script', size: 32 } },
    blurb: 'Black velvet, deep red and gold roses and a candle lantern around an ivory card.',
    area: [0.24, 0.205, 0.79, 0.765],
    p: { bg: '#141010', bg2: '#070505', panel: '#DDD0BF', line: '#9C7430', ink: '#2A2018', accent: '#6E5118', muted: '#5A4A36', light: '#FFFFFF', dark: '#120D0A' },
  }),
  painted({
    id: 'midnight_octagon', file: 'midnight_octagon', name: 'Midnight Octagon', style: 'Painted night palace', layout: 'Octagon card under a crescent moon',
    colors: ['navy', 'gold', 'red', 'ivory'], events: ['nikah', 'walima', 'wedding', 'engagement'],
    fonts: { display: 'Playfair Display', script: 'Allura', body: 'Lato', serifBody: 'Playfair Display' },
    roles: { date: { block: 'stack' }, pre: { ls: 3, size: 23 }, message: { size: 31 }, names: { size: 124 }, heading: { weight: 400, ls: 3 }, time: { size: 24 }, address: { size: 25 }, note: { size: 24 } },
    blurb: 'A gold octagon frame in a starry night, red roses, candle lanterns and a palace on the water.',
    area: [0.225, 0.215, 0.775, 0.71],
    p: { bg: '#0E1430', bg2: '#060A1C', panel: '#EDE1D2', line: '#A57E36', ink: '#23263A', accent: '#1E2C5A', muted: '#55556A', light: '#FFFFFF', dark: '#0A0C18' },
  }),
  painted({
    id: 'watercolour_lanterns', file: 'watercolour_lanterns', name: 'Watercolour Lanterns', style: 'Painted watercolour', layout: 'Deckled paper with blush florals and lanterns',
    colors: ['pink', 'purple', 'ivory', 'gold'], events: ['nikah', 'walima', 'wedding', 'engagement', 'babyshower', 'anniversary'],
    fonts: { display: 'Lora', script: 'Alex Brush', body: 'Lato', serifBody: 'Lora' },
    roles: { date: { block: false }, pre: { ls: 3, size: 24 }, message: { size: 32 }, names: { size: 128 }, time: { size: 25 }, address: { size: 26 }, note: { size: 25 }, heading: { ls: 4, weight: 400 } },
    blurb: 'Hand-deckled paper with blush roses, lilac blossom, gold flecks and two lanterns.',
    area: [0.21, 0.13, 0.79, 0.79],
    p: { bg: '#F1E7E0', bg2: '#E6D8CE', panel: '#EFE5DB', line: '#B08A54', ink: '#3A2E2E', accent: '#7E3F52', muted: '#6E5A5A', light: '#FFFFFF', dark: '#211818' },
  }),
  painted({
    id: 'pearl_crescent', file: 'pearl_crescent', name: 'Pearl Crescent', style: 'Painted pearl and gold', layout: 'White panel under a hanging gold crescent',
    colors: ['white', 'ivory', 'gold'], events: ['nikah', 'walima', 'wedding', 'engagement'], monogram: true,
    fonts: { display: 'Cormorant Garamond', script: 'Pinyon Script', body: 'Montserrat', serifBody: 'Cormorant Garamond' },
    roles: { date: { block: true }, pre: { ls: 4, size: 25 }, heading: { ls: 6, weight: 500 }, message: { size: 35 }, time: { size: 25 }, address: { size: 26, weight: 400 }, note: { size: 27 } },
    blurb: 'Pearl-white panel with gold geometric corners, a hanging crescent and white blossom.',
    area: [0.25, 0.222, 0.75, 0.758],
    p: { bg: '#F3EEE8', bg2: '#E8E0D6', panel: '#F2EDE7', line: '#AE8A48', ink: '#2F2A22', accent: '#80612A', muted: '#6A5E4A', light: '#FFFFFF', dark: '#1C1914' },
  }),
);
for (const t of TEMPLATES) if (t.art) artImage(t.art); // start loading the pictures
