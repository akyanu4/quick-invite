// ───────────────────────── Collection 1: Royal Indian (batch 1 of the 100-design library) ─────────────────────────
// Each design has its own layout idea, artwork, fonts and palette. New designs start with status 'review'
// (shown only on the review page) until they are approved.

const ROYAL_FORMATS = ['card', 'story', 'post', 'square'];

TEMPLATES.push(
  // 1 ── Royal Gold Palace: night sky, gold-leaf palace along the bottom with its reflection; text above.
  {
    id: 'royal_gold_palace', name: 'Royal Gold Palace', collection: 'Royal Indian', style: 'Royal palace', layout: 'Text above a palace skyline',
    colors: ['gold', 'purple', 'black'], events: ['wedding', 'engagement', 'walima', 'anniversary'], premium: true, status: 'live',
    fonts: { display: 'Cinzel', script: 'Great Vibes', body: 'Cormorant Garamond', serifBody: 'Cormorant Garamond' },
    roles: { pre: { ls: 5, weight: 500 }, names: { size: 126 }, message: { size: 38 }, address: { weight: 400, size: 30 }, time: { weight: 500 }, note: { weight: 500, size: 28 } },
    formats: ['card', 'story', 'post'], pairing: 'traditional',
    blurb: 'A gold-leaf palace glowing along the bottom of a deep night sky.',
    p: { bg: '#1E1024', bg2: '#0B060E', glow: 'rgba(222,184,104,0.16)', line: '#D4AF5A', ink: '#F5EBD6', accent: '#E4C67F', muted: '#D3C4A2', light: '#FFF8EA', dark: '#120A10', win: 'rgba(255,214,140,0.9)' },
    variants: [{ name: 'Aubergine', p: {} }, { name: 'Midnight', p: { bg: '#0F1733', bg2: '#060A19' } }, { name: 'Emerald night', p: { bg: '#0C2A22', bg2: '#04140F' } }],
    geo(W, H) { const pw = Math.min(W * 0.72, (H * (H > W * 1.5 ? 0.34 : 0.29)) / 0.9), ph = pw * 0.9, base = H - Math.max(W * 0.075, H * 0.06) - pw * 0.05; return { pw, ph, base }; },
    paint(c, W, H, p) {
      const g = this.geo(W, H);
      O.fillBg(c, W, H, p.bg, p.bg2);
      const top = c.createRadialGradient(W / 2, g.base - g.ph * 0.6, 0, W / 2, g.base - g.ph * 0.6, W * 0.75);
      top.addColorStop(0, p.glow); top.addColorStop(1, clearOf(p.glow)); c.fillStyle = top; c.fillRect(0, 0, W, H);
      O.dust(c, { x: W * 0.05, y: H * 0.03, w: W * 0.9, h: g.base - g.ph - H * 0.03 }, p.line, Math.round(H / 9), 11, 1.8);
      // reflection, then the palace
      c.save(); c.beginPath(); c.rect(0, g.base, W, H - g.base); c.clip(); c.translate(0, g.base * 2); c.scale(1, -1); c.globalAlpha = 0.16;
      O.palace(c, W / 2, g.base, g.pw, 0, p.line, null); c.restore();
      const rg = c.createLinearGradient(0, g.base, 0, H); rg.addColorStop(0, rgba(p.bg2, 0)); rg.addColorStop(1, rgba(p.bg2, 0.9)); c.fillStyle = rg; c.fillRect(0, g.base, W, H - g.base);
      O.palace(c, W / 2, g.base, g.pw, 0, O.foil(c, 0, g.base - g.ph, 0, g.base, p.line, 0.9), p.win);
      c.save(); c.strokeStyle = rgba(p.line, 0.7); c.lineWidth = 1.5; c.beginPath(); c.moveTo(W * 0.08, g.base + 1); c.lineTo(W * 0.92, g.base + 1); c.stroke(); c.restore();
      O.frame(c, W, H, W * 0.035, rgba(p.line, 0.85), 2, 10);
      for (const r of [0, 1, 2, 3]) { const x = r === 0 || r === 3 ? W * 0.058 : W * 0.942, y = r < 2 ? W * 0.058 : H - W * 0.058; O.bracket(c, x, y, W * 0.08, r, p.line, 1.6); }
    },
    column(W, H) { const g = this.geo(W, H); const y0 = H * (H > W * 1.5 ? 0.09 : 0.075); return { x: W * 0.14, y: y0, w: W * 0.72, h: g.base - g.ph * 1.02 - y0 }; },
    keepOut(W, H) { const g = this.geo(W, H); return [{ x: W / 2 - g.pw / 2, y: g.base - g.ph * 0.97, w: g.pw, h: g.ph * 0.97 + 8, label: 'palace' }]; },
  },

  // 2 ── Ivory Maharaja: ivory paper, a tall cusped Mughal arch in gold with pavilions on its shoulders.
  {
    id: 'ivory_maharaja', name: 'Ivory Maharaja', collection: 'Royal Indian', style: 'Royal ivory', layout: 'Text inside a cusped arch',
    colors: ['ivory', 'gold'], events: ['wedding', 'nikah', 'walima', 'engagement', 'anniversary'], premium: true, status: 'live',
    fonts: { display: 'Cormorant Garamond', script: 'Pinyon Script', body: 'Montserrat', serifBody: 'Cormorant Garamond' },
    roles: { heading: { ls: 6, weight: 500 }, pre: { ls: 4, size: 24, weight: 400 }, time: { size: 24, ls: 3 }, address: { size: 26 }, note: { size: 24 }, message: { size: 38 } },
    formats: ['card', 'story', 'post'], pairing: 'royal',
    blurb: 'A tall gold cusped arch on ivory, with little domed pavilions on its shoulders.',
    p: { bg: '#FBF6EC', bg2: '#F2E8D6', panel: '#F7EEDC', line: '#C2A15E', ink: '#3A2E22', accent: '#8E6A2C', muted: '#76664F', light: '#FFFFFF', dark: '#221A12' },
    variants: [{ name: 'Ivory gold', p: {} }, { name: 'Rose ivory', p: { bg: '#FBF2EF', bg2: '#F3E3DE', panel: '#F8EAE5', line: '#C28C7A', accent: '#8C4A3C' } }, { name: 'Sage ivory', p: { bg: '#F5F5EC', bg2: '#E8EADB', panel: '#EFF0E2', line: '#A39A62', accent: '#5D6A3A' } }],
    geo(W, H) { const aw = Math.min(W * 0.78, H * 0.6), ax = (W - aw) / 2, ay = H * 0.08 + aw * 0.14, ab = H - H * 0.06; return { aw, ax, ay, ab, rise: Math.sqrt((aw * 0.65) ** 2 - (aw * 0.15) ** 2) }; },
    paint(c, W, H, p) {
      const g = this.geo(W, H);
      O.fillBg(c, W, H, p.bg, p.bg2); O.grain(c, W, H, '#7A5A30', 0.04, 17);
      c.save(); c.fillStyle = p.panel; O.cuspedArchPath(c, g.ax, g.ay, g.aw, g.ab - g.ay, 7); c.closePath(); c.fill(); c.restore();
      c.save(); c.strokeStyle = p.line; c.lineWidth = 3; O.cuspedArchPath(c, g.ax, g.ay, g.aw, g.ab - g.ay, 7); c.stroke();
      c.lineWidth = 1.2; O.cuspedArchPath(c, g.ax + 16, g.ay + 18, g.aw - 32, g.ab - g.ay - 18, 7); c.stroke(); c.restore();
      c.save(); c.strokeStyle = p.line; c.lineWidth = 3; c.beginPath(); c.moveTo(g.ax - W * 0.03, g.ab); c.lineTo(g.ax + g.aw + W * 0.03, g.ab); c.stroke(); c.restore();
      const shoulder = g.ay + g.rise * 0.98;
      for (const s of [-1, 1]) O.chhatri(c, W / 2 + s * (g.aw / 2 + W * 0.0), shoulder - 4, W * 0.085, O.foil(c, 0, shoulder - W * 0.15, 0, shoulder, p.line));
      O.chhatri(c, W / 2, g.ay - 6, W * 0.07, O.foil(c, 0, g.ay - W * 0.12, 0, g.ay, p.line));
      O.filigree(c, g.ax + 30, g.ab - H * 0.035, g.aw - 60, H * 0.022, p.line, 1.4);
      for (const s of [-1, 1]) O.mughalPlant(c, W / 2 + s * (g.aw / 2 + W * 0.055), g.ab - 4, Math.min(H * 0.22, W * 0.26), mix(p.line, '#4A5A30', 0.45), mix(p.line, '#9A3A3A', 0.45));
    },
    column(W, H) { const g = this.geo(W, H); const y0 = g.ay + g.rise * 0.42; return { x: g.ax + g.aw * 0.13, y: y0, w: g.aw * 0.74, h: g.ab - H * 0.055 - y0 }; },
    keepOut(W, H) { const g = this.geo(W, H); return [{ x: W / 2 - W * 0.06, y: g.ay - W * 0.13, w: W * 0.12, h: W * 0.13, label: 'pavilion' }, { x: g.ax + 30, y: g.ab - H * 0.05, w: g.aw - 60, h: H * 0.03, label: 'filigree' }]; },
  },

  // 3 ── Antique Gold Heritage: aged parchment, a large gold medallion crest, filigree brackets and bands.
  {
    id: 'antique_gold_heritage', name: 'Antique Gold Heritage', collection: 'Royal Indian', style: 'Heritage parchment', layout: 'Medallion crest over the text',
    colors: ['gold', 'beige', 'ivory'], events: ['wedding', 'walima', 'engagement', 'anniversary', 'custom'], premium: false, status: 'live',
    fonts: { display: 'EB Garamond', script: 'Alex Brush', body: 'EB Garamond', serifBody: 'EB Garamond' },
    roles: { pre: { upper: false, ls: 1, size: 30, fontKey: 'serifBody' }, time: { upper: false, ls: 1, size: 30 }, heading: { ls: 5 }, names: { size: 124 }, address: { weight: 400, size: 29 }, note: { size: 27 } },
    formats: ROYAL_FORMATS, pairing: 'traditional',
    blurb: 'Aged parchment with a gold medallion crest and engraved filigree.',
    p: { bg: '#EFE1BF', bg2: '#DCC495', edge: '#6B4A1E', line: '#9C7426', ink: '#3B2A14', accent: '#7A4E14', muted: '#6A5132', light: '#FFF9EC', dark: '#24180A' },
    variants: [{ name: 'Parchment', p: {} }, { name: 'Rosewood', p: { bg: '#EED9C9', bg2: '#D9B9A4', edge: '#5E2A20', line: '#94603E', accent: '#7A3424', ink: '#3A2018' } }, { name: 'Celadon', p: { bg: '#E4E6CF', bg2: '#C9CDAA', edge: '#3F4A2A', line: '#7E7A3A', accent: '#4E5A26', ink: '#2C3020' } }],
    geo(W, H) { const r = Math.min(W * 0.13, H * 0.085); return { r, my: H * 0.06 + r * 1.05 }; },
    paint(c, W, H, p) {
      const g = this.geo(W, H);
      O.fillBg(c, W, H, p.bg, p.bg2); O.grain(c, W, H, p.edge, 0.06, 23);
      c.save(); c.globalAlpha = 0.05; O.hatch(c, { x: 0, y: 0, w: W, h: H }, p.edge, 7); c.restore();
      O.vignette(c, W, H, p.edge, 0.55);
      O.frame(c, W, H, W * 0.04, p.line, 2.4, 9);
      for (const r of [0, 1, 2, 3]) { const x = r === 0 || r === 3 ? W * 0.065 : W * 0.935, y = r < 2 ? W * 0.065 : H - W * 0.065; O.bracket(c, x, y, W * 0.12, r, p.line, 1.8); }
      c.save(); c.globalAlpha = 0.9; O.medallion(c, W / 2, g.my, g.r, p.line, 1.8); c.restore();
      // filigree bands either side of the crest and along the bottom
      O.filigree(c, W * 0.12, g.my, (W / 2 - g.r * 1.2) - W * 0.12, H * 0.02, p.line, 1.2);
      O.filigree(c, W / 2 + g.r * 1.2, g.my, (W * 0.88) - (W / 2 + g.r * 1.2), H * 0.02, p.line, 1.2);
      O.filigree(c, W * 0.22, H - H * 0.065, W * 0.56, H * 0.02, p.line, 1.2);
    },
    column(W, H) { const g = this.geo(W, H); const y0 = g.my + g.r * 1.25; return { x: W * 0.14, y: y0, w: W * 0.72, h: H - H * 0.095 - y0 }; },
    keepOut(W, H) { const g = this.geo(W, H); return [{ x: W * 0.12, y: g.my - g.r * 1.08, w: W * 0.76, h: g.r * 2.16, label: 'medallion' }, { x: W * 0.2, y: H - H * 0.085, w: W * 0.6, h: H * 0.04, label: 'filigree' }]; },
    divider(c, cx, cy, w, col) { O.divider(c, cx, cy, w * 0.8, col, 1.6); c.save(); c.globalAlpha = 0.9; O.star8(c, cx, cy, w * 0.018, col, false, 1.2); c.restore(); },
  },

  // 4 ── Royal Burgundy: burgundy velvet, gold damask side panels between gold rules; text in the clear centre.
  {
    id: 'royal_burgundy', name: 'Royal Burgundy', collection: 'Royal Indian', style: 'Velvet & damask', layout: 'Centre column between damask panels',
    colors: ['burgundy', 'gold', 'red'], events: ['wedding', 'engagement', 'walima', 'anniversary', 'nikah'], premium: true, status: 'live',
    fonts: { display: 'Playfair Display', script: 'Great Vibes', body: 'Lato', serifBody: 'Playfair Display' },
    roles: { pre: { ls: 4, size: 24 }, heading: { ls: 3, weight: 400 }, message: { size: 34 }, date: { weight: 400 }, venue: { weight: 400 }, time: { size: 25 }, address: { weight: 400, size: 26 }, note: { size: 24 } },
    formats: ROYAL_FORMATS, pairing: 'modern',
    blurb: 'Burgundy velvet with gold damask panels down both sides.',
    p: { bg: '#651429', bg2: '#3A0715', glow: 'rgba(255,200,150,0.12)', line: '#CFA55A', ink: '#F8EDE0', accent: '#E8C886', muted: '#E0C9B4', light: '#FFFFFF', dark: '#1E070C' },
    variants: [{ name: 'Burgundy', p: {} }, { name: 'Royal blue', p: { bg: '#1A2C66', bg2: '#0C163A' } }, { name: 'Bottle green', p: { bg: '#11432F', bg2: '#062417' } }],
    geo(W, H) { const side = W * 0.13; return { side }; },
    paint(c, W, H, p) {
      const { side } = this.geo(W, H);
      O.fillBg(c, W, H, p.bg, p.bg2, p.glow);
      // velvet sheen
      const sh = c.createLinearGradient(0, 0, W, H); sh.addColorStop(0, 'rgba(255,255,255,0.05)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.18)'); c.fillStyle = sh; c.fillRect(0, 0, W, H);
      for (const x of [0, W - side]) {
        c.save(); c.fillStyle = rgba('#000000', 0.18); c.fillRect(x, 0, side, H); c.globalAlpha = 0.42; O.damask(c, { x, y: 0, w: side, h: H }, side * 0.9, p.line); c.restore();
      }
      c.save(); c.strokeStyle = p.line;
      for (const x of [side, W - side]) { c.lineWidth = 2.5; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); c.lineWidth = 1; for (const d of [-8, 8]) { c.beginPath(); c.moveTo(x + d, 0); c.lineTo(x + d, H); c.stroke(); } }
      c.restore();
      O.vignette(c, W, H, '#000000', 0.32);
      const top = H * 0.07, bot = H - H * 0.07;
      O.rosette(c, W / 2, top + W * 0.02, W * 0.035, p.line);
      for (const s of [-1, 1]) { c.save(); c.strokeStyle = rgba(p.line, 0.8); c.lineWidth = 1.2; c.beginPath(); c.moveTo(W / 2 + s * W * 0.07, top + W * 0.02); c.lineTo(W / 2 + s * W * 0.25, top + W * 0.02); c.stroke(); c.restore(); }
      for (const s of [-1, 1]) O.paisley(c, W / 2 + s * W * 0.06, bot - W * 0.01, W * 0.05, s > 0 ? Math.PI * 0.15 : Math.PI * 0.85, p.line, 1.6);
      O.dust(c, { x: side + 20, y: 0, w: W - side * 2 - 40, h: H }, p.line, Math.round(H / 30), 31, 1.4);
    },
    column(W, H) { const { side } = this.geo(W, H); const y0 = H * 0.07 + W * 0.09; return { x: side + W * 0.05, y: y0, w: W - side * 2 - W * 0.1, h: H - H * 0.07 - W * 0.07 - y0 }; },
    keepOut(W, H) { return [{ x: W * 0.4, y: H * 0.07 - W * 0.02, w: W * 0.2, h: W * 0.08, label: 'rosette' }, { x: W * 0.4, y: H - H * 0.07 - W * 0.06, w: W * 0.2, h: W * 0.07, label: 'paisley' }]; },
  },

  // 5 ── Mughal Garden: marble-inlay side panels of flowering plants, cypress trees and a fountain basin.
  {
    id: 'mughal_garden', name: 'Mughal Garden', collection: 'Royal Indian', style: 'Mughal garden', layout: 'Inlay panels framing the text',
    colors: ['ivory', 'green', 'pink'], events: ['wedding', 'walima', 'nikah', 'engagement', 'anniversary'], premium: false, status: 'live',
    fonts: { display: 'Cormorant Garamond', script: 'Allura', body: 'Lato', serifBody: 'Lora' },
    roles: { names: { size: 128 }, pre: { ls: 3, size: 25 }, message: { size: 33 }, time: { size: 25 }, address: { size: 26, weight: 400 }, note: { size: 24 }, heading: { weight: 500, ls: 4 } },
    formats: ROYAL_FORMATS, pairing: 'soft',
    blurb: 'White marble with inlaid Mughal flowers, cypress trees and a fountain.',
    p: { bg: '#F6F4EA', bg2: '#E9E7D6', stone: '#EFEBDD', line: '#9A8A5A', stem: '#4E6B4A', bloom: '#B84A5C', tree: '#3F6450', ink: '#2F3328', accent: '#6B3242', muted: '#5E5E4C', light: '#FFFFFF', dark: '#1F2219' },
    variants: [{ name: 'Marble', p: {} }, { name: 'Sandstone', p: { bg: '#F3E6D6', bg2: '#E6D0B6', stone: '#EEDCC6', line: '#9A6A44', accent: '#7A3A2C' } }, { name: 'Moonlit', p: { bg: '#1E2A26', bg2: '#101814', stone: '#25332E', line: '#B9A66C', stem: '#7FA585', bloom: '#E38A9A', tree: '#5E8A72', ink: '#EEEBDD', accent: '#E9B9C2', muted: '#C6C3B1', dark: '#0A0F0C' } }],
    geo(W, H) { const pw = W * 0.14, px = W * 0.055; const fh = Math.min(H * 0.13, W * 0.16); return { pw, px, fh }; },
    paint(c, W, H, p) {
      const g = this.geo(W, H);
      O.fillBg(c, W, H, p.bg, p.bg2); O.grain(c, W, H, '#5A5A40', 0.03, 41);
      // marble veins
      const R = rng(9); c.save(); c.strokeStyle = rgba(p.line, 0.08); c.lineWidth = 1.2;
      for (let i = 0; i < 9; i++) { c.beginPath(); let x = R() * W, y = R() * H; c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (R() - 0.3) * W * 0.25; y += (R() - 0.5) * H * 0.12; c.lineTo(x, y); } c.stroke(); }
      c.restore();
      O.frame(c, W, H, W * 0.03, p.line, 1.6, 8);
      const top = W * 0.065, bot = H - W * 0.065 - g.fh;
      for (const x of [g.px, W - g.px - g.pw]) {
        c.save(); c.fillStyle = p.stone; c.fillRect(x, top, g.pw, bot - top); c.strokeStyle = p.line; c.lineWidth = 1.5; c.strokeRect(x, top, g.pw, bot - top); c.strokeRect(x + 6, top + 6, g.pw - 12, bot - top - 12); c.restore();
        const n = Math.max(2, Math.round((bot - top) / (g.pw * 2.3))), cell = (bot - top) / n;
        for (let i = 0; i < n; i++) O.mughalPlant(c, x + g.pw / 2, top + cell * (i + 1) - cell * 0.1, cell * 0.78, p.stem, p.bloom, i + 1);
      }
      // fountain basin and cypress pair along the bottom
      const by = H - W * 0.06;
      c.save(); c.fillStyle = rgba(p.stem, 0.15); c.beginPath(); c.ellipse(W / 2, by - g.fh * 0.18, W * 0.16, g.fh * 0.14, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = p.line; c.lineWidth = 1.5; c.stroke();
      c.strokeStyle = rgba(p.line, 0.7); c.lineWidth = 1.4;
      for (const s of [-1, 0, 1]) { c.beginPath(); c.moveTo(W / 2, by - g.fh * 0.25); c.quadraticCurveTo(W / 2 + s * W * 0.04, by - g.fh * 0.95, W / 2 + s * W * 0.08, by - g.fh * 0.3); c.stroke(); }
      c.restore();
      for (const s of [-1, 1]) for (const k of [0.27, 0.36]) O.cypress(c, W / 2 + s * W * k, by, g.fh * (k === 0.27 ? 0.95 : 0.8), g.fh * 0.22, p.tree, rgba('#FFFFFF', 0.12));
      c.save(); c.strokeStyle = p.line; c.lineWidth = 1.5; c.beginPath(); c.moveTo(W * 0.2, by); c.lineTo(W * 0.8, by); c.stroke(); c.restore();
    },
    column(W, H) { const g = this.geo(W, H); const x0 = g.px + g.pw + W * 0.045, y0 = W * 0.1; return { x: x0, y: y0, w: W - x0 * 2, h: H - W * 0.065 - g.fh * 1.08 - y0 }; },
    keepOut(W, H) { const g = this.geo(W, H); return [{ x: W * 0.2, y: H - W * 0.06 - g.fh, w: W * 0.6, h: g.fh, label: 'garden' }]; },
  },

  // 6 ── Champagne Luxury: champagne silk, a crystal chandelier hanging from the top; names in spaced capitals.
  {
    id: 'champagne_luxury', name: 'Champagne Luxury', collection: 'Royal Indian', style: 'Champagne luxury', layout: 'Chandelier above, airy text below',
    colors: ['champagne', 'gold', 'ivory'], events: ['wedding', 'walima', 'engagement', 'anniversary', 'corporate'], premium: true, status: 'live',
    fonts: { display: 'Cormorant Garamond', script: 'Pinyon Script', body: 'Montserrat', serifBody: 'Cormorant Garamond' },
    roles: { names: { fontKey: 'display', size: 120, weight: 400, upper: true, ls: 7, lh: 1.25 }, pre: { ls: 5, size: 25, weight: 400 }, heading: { ls: 7, weight: 400 }, date: { weight: 400, ls: 1 }, time: { size: 25, ls: 4, weight: 400 }, address: { size: 26, weight: 300 }, note: { size: 25, weight: 400 }, message: { size: 36, weight: 400 } },
    formats: ROYAL_FORMATS, pairing: 'royal',
    blurb: 'Champagne silk, a crystal chandelier and names set in airy capitals.',
    p: { bg: '#F5EAD7', bg2: '#E7D3B4', line: '#B8955A', ink: '#3A2F22', accent: '#8A6630', muted: '#76654D', light: '#FFFFFF', dark: '#221A10', glow: 'rgba(255,240,200,0.7)' },
    variants: [{ name: 'Champagne', p: {} }, { name: 'Blush', p: { bg: '#F5E3DC', bg2: '#E7C9BE', line: '#B98872', accent: '#8C5444' } }, { name: 'Pearl', p: { bg: '#F1EFEA', bg2: '#DEDAD2', line: '#A39C8C', accent: '#5E5648', ink: '#2E2B26' } }],
    geo(W, H) { const jh = Math.min(H * (H / W < 1.2 ? 0.2 : 0.26), W * 0.38); return { jh, top: W * 0.05 }; }, // square: a smaller chandelier leaves room for the words
    paint(c, W, H, p) {
      const g = this.geo(W, H);
      O.fillBg(c, W, H, p.bg, p.bg2);
      const s = c.createLinearGradient(0, 0, W, H * 0.6); s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(0.45, 'rgba(255,255,255,0.35)'); s.addColorStop(0.55, 'rgba(255,255,255,0.05)'); s.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = s; c.fillRect(0, 0, W, H);
      O.grain(c, W, H, '#6A5030', 0.035, 51);
      c.save(); c.strokeStyle = p.line; c.lineWidth = 1.2; c.strokeRect(W * 0.05, W * 0.05, W * 0.9, H - W * 0.1); c.strokeRect(W * 0.065, W * 0.065, W * 0.87, H - W * 0.13); c.restore();
      O.jhoomar(c, W / 2, g.top, g.jh, p.line, p.glow);
      O.sparkle(c, W / 2, H - W * 0.11, W * 0.016, p.line);
      for (const sgn of [-1, 1]) { c.save(); c.strokeStyle = rgba(p.line, 0.8); c.lineWidth = 1; c.beginPath(); c.moveTo(W / 2 + sgn * W * 0.04, H - W * 0.11); c.lineTo(W / 2 + sgn * W * 0.2, H - W * 0.11); c.stroke(); c.restore(); }
    },
    column(W, H) { const g = this.geo(W, H); const y0 = g.top + g.jh * 1.02; return { x: W * 0.13, y: y0, w: W * 0.74, h: H - W * 0.14 - y0 }; },
    keepOut(W, H) { const g = this.geo(W, H); return [{ x: W / 2 - g.jh * 0.32, y: g.top, w: g.jh * 0.64, h: g.jh * 0.98, label: 'chandelier' }]; },
    divider(c, cx, cy, w, col) { c.save(); c.strokeStyle = col; c.lineWidth = 1; c.beginPath(); c.moveTo(cx - w * 0.3, cy); c.lineTo(cx - w * 0.04, cy); c.moveTo(cx + w * 0.04, cy); c.lineTo(cx + w * 0.3, cy); c.stroke(); c.restore(); O.sparkle(c, cx, cy, w * 0.022, col); },
  },

  // 7 ── Peacock Elegance: peacock-blue silk, feathers fanning in from the right; text set left.
  {
    id: 'peacock_elegance', name: 'Peacock Elegance', collection: 'Royal Indian', style: 'Peacock', layout: 'Left-aligned text, feathers on the right',
    colors: ['teal', 'blue', 'green', 'gold'], events: ['wedding', 'engagement', 'anniversary', 'birthday', 'custom'], premium: true, status: 'live', align: 'left',
    fonts: { display: 'Playfair Display', script: 'Allura', body: 'Montserrat', serifBody: 'Playfair Display' },
    roles: { names: { size: 124, lh: 1.05 }, pre: { ls: 4, size: 23 }, message: { size: 32 }, date: { weight: 400 }, venue: { weight: 400 }, time: { size: 23 }, address: { size: 25 }, note: { size: 23 }, heading: { weight: 400, ls: 4 } },
    formats: ROYAL_FORMATS, pairing: 'modern',
    blurb: 'Peacock-blue silk with gold-edged feathers sweeping in from the right.',
    p: { bg: '#0D4250', bg2: '#062630', glow: 'rgba(120,220,210,0.12)', line: '#D2B064', ink: '#EEF3EE', accent: '#E3C77E', muted: '#B8D0CB', light: '#FFFFFF', dark: '#04161B',
      f: { shaft: '#D2B064', barb: '#2F9C7E', barb2: '#6FC0A0', eye1: '#D2B064', eye2: '#1F8A9A', eye3: '#173F86', eye4: '#08173A' } },
    variants: [{ name: 'Peacock', p: {} }, { name: 'Royal blue', p: { bg: '#14306A', bg2: '#0A1A3E' } }, { name: 'Emerald', p: { bg: '#0D3B2A', bg2: '#05201A' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2, p.glow);
      const sh = c.createLinearGradient(W, 0, 0, H); sh.addColorStop(0, 'rgba(255,255,255,0.07)'); sh.addColorStop(0.6, 'rgba(255,255,255,0)'); c.fillStyle = sh; c.fillRect(0, 0, W, H);
      const L = Math.min(H * 0.5, W * 0.6);
      const fan = [[-0.64, 0.95], [-0.46, 1.05], [-0.28, 0.92], [-0.1, 1], [0.08, 0.82]];
      for (const [a, k] of fan) O.feather(c, W * 1.03, H * 1.01, L * k, a, p.f);
      const L2 = Math.min(H * 0.3, W * 0.4);
      for (const [a, k] of [[-1.9, 0.9], [-2.2, 1], [-2.5, 0.8]]) O.feather(c, W * 1.02, -H * 0.01, L2 * k, a, p.f);
      O.vignette(c, W, H, '#000000', 0.3);
      c.save(); c.strokeStyle = p.line; c.lineWidth = 1.6; c.beginPath(); c.moveTo(W * 0.06, H * 0.06); c.lineTo(W * 0.06, H * 0.94); c.stroke();
      c.lineWidth = 1; c.beginPath(); c.moveTo(W * 0.075, H * 0.08); c.lineTo(W * 0.075, H * 0.92); c.stroke(); c.restore();
      for (const y of [H * 0.06, H * 0.94]) O.rosette(c, W * 0.06, y, W * 0.016, p.line);
    },
    column: (W, H) => ({ x: W * 0.12, y: Math.max(H * 0.1, Math.min(W, H) * 0.24), w: W * 0.47, h: H * 0.9 - Math.max(H * 0.1, Math.min(W, H) * 0.24) }),
    keepOut: (W, H) => { const L = Math.min(H * 0.5, W * 0.6); return [{ x: W * 1.03 - L * 0.74, y: H * 1.01 - L * 1.05, w: L * 0.74, h: L * 1.05, label: 'feathers' }, { x: W * 0.72, y: 0, w: W * 0.28, h: Math.min(H * 0.3, W * 0.4) * 0.9, label: 'feathers' }]; },
    divider(c, cx, cy, w, col) { const x0 = cx - w / 2; c.save(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x0, cy); c.lineTo(x0 + w * 0.42, cy); c.stroke(); c.beginPath(); c.ellipse(x0 + w * 0.47, cy, w * 0.03, w * 0.018, 0, 0, Math.PI * 2); c.fill(); c.restore(); },
  },

  // 8 ── Royal Marigold: cream card hung with marigold garlands (a swag across the top, strands down the sides).
  {
    id: 'royal_marigold', name: 'Royal Marigold', collection: 'Royal Indian', style: 'Festive marigold', layout: 'Garland curtain with a maroon base band',
    colors: ['orange', 'maroon', 'ivory'], events: ['wedding', 'engagement', 'birthday', 'housewarming', 'custom'], premium: false, status: 'live',
    fonts: { display: 'Cinzel', script: 'Great Vibes', body: 'Lora', serifBody: 'Lora' },
    roles: { names: { size: 122 }, pre: { ls: 4, size: 27, fontKey: 'display' }, message: { size: 32 }, time: { size: 27, fontKey: 'display', ls: 2 }, address: { size: 26, weight: 400 }, note: { size: 24 }, heading: { ls: 4 } },
    formats: ROYAL_FORMATS, pairing: 'traditional',
    blurb: 'Marigold garlands hung across warm cream, above a maroon and gold border.',
    p: { bg: '#FFF8E8', bg2: '#FBEBCB', band: '#6E1424', line: '#C99A3A', flower: '#F28C1E', flowerDark: '#B5480B', leaf: '#3F7D3A', ink: '#3E2414', accent: '#8A1E2C', muted: '#7A5234', light: '#FFFFFF', dark: '#2A140A' },
    variants: [{ name: 'Cream', p: {} }, { name: 'Maroon', p: { bg: '#6A1222', bg2: '#420A15', band: '#2A060C', ink: '#FCEEDC', accent: '#F6C46A', muted: '#EBCFB4', line: '#E0B45A' } }, { name: 'Haldi yellow', p: { bg: '#FFF3C4', bg2: '#FBE08A', band: '#7A2E0E', accent: '#7A2E0E' } }],
    geo(W, H) { const r = W * 0.024, band = Math.min(H * 0.07, W * 0.09), sag = Math.min(H * 0.07, W * 0.09); return { r, band, sag }; },
    paint(c, W, H, p) {
      const g = this.geo(W, H);
      O.fillBg(c, W, H, p.bg, p.bg2); O.grain(c, W, H, '#7A4A10', 0.035, 61);
      // maroon base band with gold filigree
      c.fillStyle = p.band; c.fillRect(0, H - g.band, W, g.band);
      O.filigree(c, W * 0.04, H - g.band / 2, W * 0.92, g.band * 0.42, p.line, 1.5);
      c.save(); c.strokeStyle = p.line; c.lineWidth = 2; c.beginPath(); c.moveTo(0, H - g.band - 4); c.lineTo(W, H - g.band - 4); c.stroke(); c.restore();
      // side strands of varying length, then the swag across the top
      const strands = [[0.04, 0.55], [0.1, 0.38], [0.16, 0.22], [0.84, 0.22], [0.9, 0.38], [0.96, 0.55]];
      strands.forEach(([x, k], i) => O.garland(c, W * x, -g.r, (H - g.band) * k, g.r, p.flower, p.flowerDark, p.leaf, 10 + i * 7));
      O.swag(c, W * 0.16, W * 0.84, g.r * 0.6, g.sag, g.r * 1.05, p.flower, p.flowerDark, 77);
      O.swag(c, W * 0.04, W * 0.16, g.r * 0.6, g.sag * 0.35, g.r * 0.9, p.flower, p.flowerDark, 91);
      O.swag(c, W * 0.84, W * 0.96, g.r * 0.6, g.sag * 0.35, g.r * 0.9, p.flower, p.flowerDark, 93);
    },
    column(W, H) { const g = this.geo(W, H); const y0 = g.sag + g.r * 3.4; return { x: W * 0.22, y: y0, w: W * 0.56, h: H - g.band - H * 0.035 - y0 }; },
    keepOut(W, H) { const g = this.geo(W, H); return [{ x: W * 0.14, y: 0, w: W * 0.72, h: g.sag + g.r * 2.2, label: 'garland' }, { x: 0, y: 0, w: W * 0.2, h: (H - g.band) * 0.58, label: 'garland' }, { x: W * 0.8, y: 0, w: W * 0.2, h: (H - g.band) * 0.58, label: 'garland' }]; },
    divider(c, cx, cy, w, col, p) { c.save(); c.strokeStyle = col; c.lineWidth = 1.4; c.beginPath(); c.moveTo(cx - w * 0.34, cy); c.lineTo(cx - w * 0.06, cy); c.moveTo(cx + w * 0.06, cy); c.lineTo(cx + w * 0.34, cy); c.stroke(); c.restore(); O.marigold(c, cx, cy, w * 0.035, p.flower || '#F28C1E', p.flowerDark || '#B5480B', 4); },
  },

  // 9 ── Palace Arch: a window onto a moonlit palace at dusk, set in a gold ogee arch; text below.
  {
    id: 'palace_arch', name: 'Palace Arch', collection: 'Royal Indian', style: 'Palace at dusk', layout: 'Arched window scene above the text',
    colors: ['navy', 'gold', 'peach'], events: ['wedding', 'walima', 'nikah', 'engagement', 'anniversary'], premium: true, status: 'live',
    fonts: { display: 'Cinzel', script: 'Pinyon Script', body: 'Lato', serifBody: 'Cormorant Garamond' },
    roles: { names: { size: 118 }, pre: { ls: 4, size: 23 }, message: { size: 34 }, time: { size: 24 }, address: { size: 25 }, note: { size: 23 }, heading: { ls: 5 } },
    formats: ['card', 'story', 'post'], pairing: 'traditional',
    blurb: 'A gold arched window onto a moonlit palace at dusk.',
    p: { bg: '#121D40', bg2: '#080F26', line: '#D4B06A', sky1: '#22336E', sky2: '#E6A97A', far: '#1A2246', ink: '#F2ECDF', accent: '#E3C27E', muted: '#C9C2B0', light: '#FFFFFF', dark: '#0A0F1C', moon: '#FBEFD2' },
    variants: [{ name: 'Dusk', p: {} }, { name: 'Rose dawn', p: { bg: '#3A1730', bg2: '#22091C', sky1: '#5A2C5E', sky2: '#F2B39A', far: '#2E1430' } }, { name: 'Emerald night', p: { bg: '#0D2E28', bg2: '#061A16', sky1: '#1B4A4A', sky2: '#D9B98A', far: '#0E2A26' } }],
    geo(W, H) { const ah = H * (H > W * 1.5 ? 0.37 : 0.33), aw = Math.min(W * 0.56, ah * 0.78), ax = (W - aw) / 2, ay = H * 0.065; return { ah, aw, ax, ay }; },
    paint(c, W, H, p) {
      const g = this.geo(W, H);
      O.fillBg(c, W, H, p.bg, p.bg2);
      c.save(); c.globalAlpha = 0.06; O.jaali(c, { x: 0, y: 0, w: W, h: H }, 110, p.line, 1.1); c.restore();
      O.vignette(c, W, H, '#000000', 0.4);
      // window scene
      c.save(); O.archPath(c, g.ax, g.ay, g.aw, g.ah, 0.42); c.closePath(); c.clip();
      const sky = c.createLinearGradient(0, g.ay, 0, g.ay + g.ah); sky.addColorStop(0, p.sky1); sky.addColorStop(0.75, p.sky2); sky.addColorStop(1, mix(p.sky2, '#FFFFFF', 0.2)); c.fillStyle = sky; c.fillRect(g.ax, g.ay, g.aw, g.ah);
      O.dust(c, { x: g.ax, y: g.ay, w: g.aw, h: g.ah * 0.45 }, '#FFFFFF', 40, 71, 1.3);
      O.moon(c, g.ax + g.aw * 0.68, g.ay + g.ah * 0.3, g.aw * 0.075, p.moon, 'rgba(255,240,210,0.35)');
      O.palace(c, W / 2, g.ay + g.ah * 0.9, g.aw * 0.86, 0, p.far, 'rgba(255,205,130,0.85)');
      c.fillStyle = mix(p.far, '#000000', 0.2); c.fillRect(g.ax, g.ay + g.ah * 0.9, g.aw, g.ah * 0.1);
      c.restore();
      c.save(); c.strokeStyle = p.line; c.lineWidth = 4; O.archPath(c, g.ax, g.ay, g.aw, g.ah, 0.42); c.closePath(); c.stroke();
      c.lineWidth = 1.4; O.archPath(c, g.ax - 14, g.ay - 18, g.aw + 28, g.ah + 18, 0.42); c.stroke(); c.restore();
      c.save(); c.strokeStyle = p.line; c.lineWidth = 2; c.beginPath(); c.moveTo(g.ax - W * 0.06, g.ay + g.ah); c.lineTo(g.ax + g.aw + W * 0.06, g.ay + g.ah); c.stroke(); c.restore();
      O.frame(c, W, H, W * 0.035, rgba(p.line, 0.8), 1.6, 8);
      O.divider(c, W / 2, H - H * 0.055, W * 0.3, p.line, 1.4);
    },
    column(W, H) { const g = this.geo(W, H); const y0 = g.ay + g.ah + H * 0.03; return { x: W * 0.12, y: y0, w: W * 0.76, h: H - H * 0.075 - y0 }; },
    keepOut(W, H) { const g = this.geo(W, H); return [{ x: g.ax - 20, y: g.ay - 20, w: g.aw + 40, h: g.ah + 26, label: 'arch window' }]; },
  },

  // 10 ── Vintage Royal: engraved sepia print, crown crest and an oval cartouche framing the names.
  {
    id: 'vintage_royal', name: 'Vintage Royal', collection: 'Royal Indian', style: 'Vintage engraving', layout: 'Engraved frame under a crown crest',
    colors: ['beige', 'gold', 'ivory'], events: ['wedding', 'anniversary', 'engagement', 'walima', 'corporate'], premium: false, status: 'live',
    fonts: { display: 'Libre Baskerville', script: 'Alex Brush', body: 'Libre Baskerville', serifBody: 'Libre Baskerville' },
    roles: { names: { size: 118 }, pre: { size: 25, ls: 3 }, heading: { size: 36, ls: 4, weight: 400 }, message: { size: 30 }, date: { size: 36, weight: 400 }, time: { size: 25, ls: 2 }, venue: { size: 34, weight: 400 }, address: { size: 25, weight: 400 }, note: { size: 25 } },
    formats: ROYAL_FORMATS, pairing: 'classic',
    blurb: 'An engraved sepia print with hatched borders and a crown in a laurel wreath.',
    p: { bg: '#F2E8D2', bg2: '#E3D2AE', line: '#7A5A30', ink: '#3A2A18', accent: '#6E3A1A', muted: '#6A5638', light: '#FFFBF0', dark: '#21170C', gem: '#9A3A2A' },
    variants: [{ name: 'Sepia', p: {} }, { name: 'Ink blue', p: { bg: '#EDEBE3', bg2: '#DAD6C8', line: '#34466A', ink: '#1E2A40', accent: '#2C3F66', muted: '#4E5A6E', gem: '#8A2A2A' } }, { name: 'Oxblood', p: { bg: '#F1E3D6', bg2: '#E0C9B4', line: '#6E2A22', ink: '#3A1A14', accent: '#6E1E18', muted: '#6A4A3E' } }],
    geo(W, H) { const cs = Math.min(W * 0.16, H * 0.09), cy = H * 0.07 + cs * 0.45; const ry = Math.min(H * 0.17, W * 0.2), rx = W * 0.36; return { cs, cy, rx, ry }; },
    paint(c, W, H, p) {
      const g = this.geo(W, H);
      O.fillBg(c, W, H, p.bg, p.bg2); O.grain(c, W, H, p.line, 0.05, 71);
      // engraved border: hatched margin between two frames
      const m = W * 0.045, m2 = W * 0.075;
      c.save(); c.beginPath(); c.rect(m, m, W - m * 2, H - m * 2); c.rect(m2, m2, W - m2 * 2, H - m2 * 2); c.clip('evenodd'); c.globalAlpha = 0.35; O.hatch(c, { x: 0, y: 0, w: W, h: H }, p.line, 5, -0.785); c.restore();
      c.save(); c.strokeStyle = p.line; c.lineWidth = 2; c.strokeRect(m, m, W - m * 2, H - m * 2); c.lineWidth = 1.2; c.strokeRect(m2, m2, W - m2 * 2, H - m2 * 2); c.restore();
      for (const r of [0, 1, 2, 3]) { const x = r === 0 || r === 3 ? m2 + 6 : W - m2 - 6, y = r < 2 ? m2 + 6 : H - m2 - 6; O.bracket(c, x, y, W * 0.1, r, p.line, 1.5); }
      O.crown(c, W / 2, g.cy, g.cs, p.line, p.gem);
      O.laurel(c, W / 2, g.cy + g.cs * 0.05, g.cs * 1.1, p.line);
    },
    column(W, H) { const g = this.geo(W, H); const y0 = g.cy + g.cs * 1.3; return { x: W * 0.15, y: y0, w: W * 0.7, h: H - W * 0.1 - y0 }; },
    keepOut(W, H) { const g = this.geo(W, H); return [{ x: W / 2 - g.cs * 1.25, y: g.cy - g.cs * 1.15, w: g.cs * 2.5, h: g.cs * 2.35, label: 'crest' }]; },
    divider(c, cx, cy, w, col) { c.save(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.2; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx + s * w * 0.06, cy); c.lineTo(cx + s * w * 0.36, cy); c.stroke(); c.beginPath(); c.arc(cx + s * w * 0.38, cy, 2.5, 0, Math.PI * 2); c.fill(); } O.star8(c, cx, cy, w * 0.02, col, false, 1.2); c.restore(); },
  },
);
