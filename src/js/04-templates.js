// ───────────────────────────── template library ─────────────────────────────
// Each template = palette (+ colour versions) + painter + text column + keep-out zones + font pairing.
// The column is where the layout engine may place text; keep-outs are decorations text must not cover.
// Sizes are in canvas pixels (canvas is 1080 wide) and scale with the format's height where needed.

const FORMATS = {
  card: { id: 'card', label: 'Card 5×7', W: 1080, H: 1512, pdf: [360, 504] },
  story: { id: 'story', label: 'Story 9:16', W: 1080, H: 1920, pdf: [288, 512] },
  post: { id: 'post', label: 'Post 4:5', W: 1080, H: 1350, pdf: [288, 360] },
  square: { id: 'square', label: 'Square 1:1', W: 1080, H: 1080, pdf: [360, 360] },
};
const FORMAT_HINT = { card: 'print & WhatsApp', story: 'status & video', post: 'Instagram post', square: 'square post' };
/** Sizes a design was drawn and checked for (older designs: card and story). */
const tplFormats = (t) => t.formats || ['card', 'story'];

/** Safe area: margins every text element must stay inside (story leaves room for phone UI overlays). */
function safeRect(fmt) {
  const { W, H } = FORMATS[fmt];
  if (fmt === 'story') return { x: W * 0.07, y: H * 0.085, w: W * 0.86, h: H * 0.81 };
  if (fmt === 'square') return { x: W * 0.06, y: H * 0.06, w: W * 0.88, h: H * 0.88 };
  return { x: W * 0.065, y: H * 0.05, w: W * 0.87, h: H * 0.9 };
}

const col = (W, H, x0, y0, x1, y1) => ({ x: W * x0, y: H * y0, w: W * (x1 - x0), h: H * (y1 - y0) });

const TEMPLATES = [
  {
    id: 'royal_nizami', name: 'Royal Nizami', style: 'Royal', events: ['wedding', 'nikah', 'walima', 'engagement'], premium: true, pairing: 'royal',
    blurb: 'Emerald and antique gold, Mughal arch and a quiet skyline.',
    p: { bg: '#0F3D2F', bg2: '#08261D', glow: 'rgba(214,180,106,0.16)', line: '#C9A45C', soft: '#C9A45C', ink: '#F4ECDD', accent: '#DDBD74', muted: '#CDBF9F', light: '#FBF6EC', dark: '#1E1A14' },
    variants: [{ name: 'Emerald', p: {} }, { name: 'Royal blue', p: { bg: '#18295A', bg2: '#0D1838' } }, { name: 'Burgundy', p: { bg: '#4E1224', bg2: '#2E0814' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2, p.glow);
      c.save(); c.globalAlpha = 0.07; O.jaali(c, { x: 0, y: 0, w: W, h: H }, 120, p.soft, 1.2); c.restore();
      O.vignette(c, W, H, '#000000', 0.35);
      O.skyline(c, W, H * 0.965, H * 0.07, rgba('#000000', 0.28));
      c.save(); c.strokeStyle = rgba(p.line, 0.55); c.lineWidth = 1.5; c.beginPath(); c.moveTo(W * 0.05, H * 0.965); c.lineTo(W * 0.95, H * 0.965); c.stroke(); c.restore();
      O.frame(c, W, H, W * 0.035, p.line, 3, 14);
      for (const [x, y, r] of [[W * 0.06, W * 0.06, 0], [W * 0.94, W * 0.06, 1], [W * 0.94, H - W * 0.06, 2], [W * 0.06, H - W * 0.06, 3]]) O.corner(c, x, y, W * 0.11, r, p.line);
      c.save(); c.strokeStyle = p.line; c.lineWidth = 2.5; O.archPath(c, W * 0.13, H * 0.085, W * 0.74, H * 0.86, 0.2); c.stroke();
      c.lineWidth = 1; c.strokeStyle = rgba(p.line, 0.6); O.archPath(c, W * 0.15, H * 0.1, W * 0.7, H * 0.845, 0.2); c.stroke(); c.restore();
      O.rosette(c, W / 2, H * 0.165, W * 0.04, p.line);
    },
    column: (W, H) => col(W, H, 0.19, 0.215, 0.81, 0.865),
    keepOut: (W, H) => [{ x: W * 0.44, y: H * 0.125, w: W * 0.12, h: H * 0.08, label: 'rosette' }, { x: 0, y: H * 0.885, w: W, h: H * 0.115, label: 'skyline' }],
  },
  {
    id: 'mughal_royal', name: 'Mughal Courtyard', style: 'Royal Mughal', events: ['wedding', 'walima', 'engagement', 'anniversary'], premium: true, pairing: 'traditional',
    blurb: 'Gold jaali lattice around an ivory arch panel.',
    p: { bg: '#5A1426', bg2: '#360A16', glow: 'rgba(255,214,150,0.10)', line: '#C9A05A', soft: '#D9B26E', panel: '#F7EFE1', ink: '#3A2622', accent: '#7A1E30', muted: '#8A6A4A', light: '#FBF6EC', dark: '#2A1A16' },
    variants: [{ name: 'Burgundy', p: {} }, { name: 'Emerald', p: { bg: '#0F4436', bg2: '#082A21', accent: '#0F4A3A' } }, { name: 'Midnight', p: { bg: '#141C3A', bg2: '#0A0F22', accent: '#1F2D5C' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2, p.glow);
      c.save(); c.globalAlpha = 0.22; O.jaali(c, { x: 0, y: 0, w: W, h: H }, 96, p.soft, 1.3); c.restore();
      O.vignette(c, W, H, '#000000', 0.4);
      const ax = W * 0.12, ay = H * 0.07, aw = W * 0.76, ah = H * 0.86;
      c.save(); c.shadowColor = 'rgba(0,0,0,0.35)'; c.shadowBlur = 40; c.fillStyle = p.panel; O.archPath(c, ax, ay, aw, ah, 0.26); c.closePath(); c.fill(); c.restore();
      c.save(); c.strokeStyle = p.line; c.lineWidth = 4; O.archPath(c, ax, ay, aw, ah, 0.26); c.closePath(); c.stroke();
      c.lineWidth = 1.4; O.archPath(c, ax + 18, ay + 22, aw - 36, ah - 40, 0.26); c.closePath(); c.stroke(); c.restore();
      c.save(); O.archPath(c, ax + 18, ay + 22, aw - 36, ah - 40, 0.26); c.closePath(); c.clip(); c.globalAlpha = 0.08; O.jaali(c, { x: ax, y: ay, w: aw, h: H * 0.2 }, 70, p.line, 1); c.restore();
      O.rosette(c, W / 2, H * 0.19, W * 0.045, p.line);
      for (const s of [-1, 1]) O.paisley(c, W / 2 + s * W * 0.3, H * 0.9, W * 0.06, s * 0.5, p.line, 2);
    },
    column: (W, H) => col(W, H, 0.2, 0.25, 0.8, 0.885),
    keepOut: (W, H) => [{ x: W * 0.43, y: H * 0.145, w: W * 0.14, h: H * 0.09, label: 'rosette' }],
  },
  {
    id: 'traditional_indian', name: 'Paisley Heritage', style: 'Traditional Indian', events: ['wedding', 'engagement', 'walima', 'custom'], premium: false, pairing: 'traditional',
    blurb: 'Ivory card inside a rich paisley border.',
    p: { bg: '#FBF3E4', bg2: '#F5E8D2', band: '#7A1F24', line: '#C9A05A', ink: '#3F2A20', accent: '#7A1F24', muted: '#8A6448', light: '#FFFFFF', dark: '#2A1A14' },
    variants: [{ name: 'Maroon', p: {} }, { name: 'Teal', p: { band: '#145A5A', accent: '#145A5A' } }, { name: 'Magenta', p: { band: '#7E1F4F', accent: '#7E1F4F' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2);
      O.grain(c, W, H, '#7A5A3A', 0.05, 11);
      const b = W * 0.075;
      c.fillStyle = p.band; c.fillRect(0, 0, W, b); c.fillRect(0, H - b, W, b); c.fillRect(0, 0, b, H); c.fillRect(W - b, 0, b, H);
      const step = W * 0.09;
      for (let x = b * 1.6; x < W - b; x += step) { O.paisley(c, x, b / 2, b * 0.62, Math.PI / 2, p.line, 1.6); O.paisley(c, x, H - b / 2, b * 0.62, -Math.PI / 2, p.line, 1.6); }
      for (let y = b * 1.6; y < H - b; y += step) { O.paisley(c, b / 2, y, b * 0.62, 0, p.line, 1.6); O.paisley(c, W - b / 2, y, b * 0.62, Math.PI, p.line, 1.6); }
      for (const [x, y] of [[b / 2, b / 2], [W - b / 2, b / 2], [W - b / 2, H - b / 2], [b / 2, H - b / 2]]) O.rosette(c, x, y, b * 0.32, p.line);
      O.frame(c, W, H, b + 16, p.line, 2.5, 10);
      O.divider(c, W / 2, H * 0.115, W * 0.42, p.line, 2);
      O.divider(c, W / 2, H * 0.89, W * 0.42, p.line, 2);
    },
    column: (W, H) => col(W, H, 0.17, 0.145, 0.83, 0.865),
    keepOut: (W, H) => [{ x: W * 0.29, y: H * 0.1, w: W * 0.42, h: H * 0.03, label: 'divider' }, { x: W * 0.29, y: H * 0.875, w: W * 0.42, h: H * 0.03, label: 'divider' }],
  },
  {
    id: 'modern_luxury', name: 'Midnight Luxe', style: 'Modern luxury', events: ['wedding', 'engagement', 'anniversary', 'corporate', 'birthday'], premium: true, pairing: 'modern',
    blurb: 'Deep navy, fine gold rules and generous space.',
    p: { bg: '#121B33', bg2: '#0A1022', glow: 'rgba(212,183,120,0.13)', line: '#CDAE72', ink: '#F1EADB', accent: '#D8BC84', muted: '#B9B2A2', light: '#FFFFFF', dark: '#151515' },
    variants: [{ name: 'Navy', p: {} }, { name: 'Onyx', p: { bg: '#1B1B1D', bg2: '#0E0E10' } }, { name: 'Plum', p: { bg: '#2E1733', bg2: '#190B1C' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2, p.glow);
      O.grain(c, W, H, '#FFFFFF', 0.03, 4);
      c.save(); c.strokeStyle = p.line; c.lineWidth = 1.6; c.strokeRect(W * 0.06, W * 0.06, W * 0.88, H - W * 0.12); c.restore();
      c.save(); c.strokeStyle = rgba(p.line, 0.5); c.lineWidth = 1.2;
      c.beginPath(); c.arc(W / 2, H * 0.11, W * 0.07, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(W / 2, H * 0.11, W * 0.055, 0, Math.PI * 2); c.stroke(); c.restore();
      O.sparkle(c, W / 2, H * 0.11, W * 0.028, p.line);
      for (const s of [-1, 1]) { c.save(); c.strokeStyle = rgba(p.line, 0.6); c.lineWidth = 1.2; c.beginPath(); c.moveTo(W / 2 + s * W * 0.1, H * 0.11); c.lineTo(W / 2 + s * W * 0.3, H * 0.11); c.stroke(); c.restore(); }
      O.divider(c, W / 2, H * 0.915, W * 0.3, rgba(p.line, 0.9), 1.4);
    },
    column: (W, H) => col(W, H, 0.15, 0.175, 0.85, 0.885),
    keepOut: (W, H) => [{ x: W * 0.42, y: H * 0.11 - W * 0.08, w: W * 0.16, h: W * 0.16, label: 'monogram ring' }],
  },
  {
    id: 'minimal_ivory', name: 'Ivory Minimal', style: 'Minimalist', events: ['wedding', 'nikah', 'walima', 'engagement', 'anniversary', 'corporate', 'custom', 'housewarming'], premium: false, pairing: 'royal',
    blurb: 'Ivory paper, champagne hairlines, nothing extra.',
    p: { bg: '#F8F4EC', bg2: '#F2ECE0', line: '#B89B68', ink: '#2E2A25', accent: '#8C6A36', muted: '#6E655A', light: '#FFFFFF', dark: '#1E1B18' },
    variants: [{ name: 'Ivory', p: {} }, { name: 'Sage', p: { bg: '#EEF1EA', bg2: '#E4E9DF', line: '#8DA07E', accent: '#4F6A47' } }, { name: 'Blush', p: { bg: '#F7EEEA', bg2: '#F1E3DE', line: '#C4978E', accent: '#8C4F55' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2);
      O.grain(c, W, H, '#6A5A40', 0.04, 21);
      c.save(); c.strokeStyle = p.line; c.lineWidth = 1.4; c.strokeRect(W * 0.055, W * 0.055, W * 0.89, H - W * 0.11); c.restore();
      O.sparkle(c, W / 2, H * 0.085, W * 0.018, p.line);
      O.sparkle(c, W / 2, H - H * 0.085, W * 0.018, p.line);
    },
    column: (W, H) => col(W, H, 0.14, 0.12, 0.86, 0.88),
    keepOut: () => [],
  },
  {
    id: 'floral_blush', name: 'Blush Garden', style: 'Floral', events: ['wedding', 'engagement', 'babyshower', 'birthday', 'anniversary'], premium: false, pairing: 'soft',
    blurb: 'Muted rose blooms in opposite corners.',
    p: { bg: '#F7E9E5', bg2: '#F1DCD7', line: '#C49488', flower: '#D9A3A0', flowerDark: '#8E4B54', leaf: '#7E9A7C', bud: '#E8C8A8', ink: '#463335', accent: '#7E3B46', muted: '#7A6062', light: '#FFFFFF', dark: '#2A1C1E' },
    variants: [{ name: 'Blush', p: {} }, { name: 'Ivory', p: { bg: '#FAF6EF', bg2: '#F3ECE0' } }, { name: 'Lavender', p: { bg: '#EFE9F3', bg2: '#E5DDEC', flower: '#B9A3CF', flowerDark: '#5E4A7A', accent: '#5E3F73' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2);
      O.grain(c, W, H, '#8A5A5A', 0.04, 31);
      c.save(); c.strokeStyle = p.line; c.lineWidth = 1.5; c.strokeRect(W * 0.05, W * 0.05, W * 0.9, H - W * 0.1); c.restore();
      O.cluster(c, W * 0.12, W * 0.12, W * 0.42, p, 0.6, 3);
      O.cluster(c, W * 0.88, H - W * 0.12, W * 0.42, p, 0.6 + Math.PI, 8);
      O.cluster(c, W * 0.93, W * 0.2, W * 0.18, p, 2.2, 15);
    },
    column: (W, H) => col(W, H, 0.15, Math.max(0.17, (W * 0.31) / H), 0.85, Math.min(0.85, 1 - (W * 0.31) / H)),
    keepOut: (W, H) => [{ x: 0, y: 0, w: W * 0.33, h: W * 0.3, label: 'flowers' }, { x: W * 0.67, y: H - W * 0.3, w: W * 0.33, h: W * 0.3, label: 'flowers' }, { x: W * 0.84, y: W * 0.12, w: W * 0.16, h: W * 0.16, label: 'flowers' }],
  },
  {
    id: 'emerald_lantern', name: 'Lantern Night', style: 'Islamic wedding', events: ['wedding', 'nikah', 'walima', 'custom'], premium: true, pairing: 'traditional',
    blurb: 'Hanging lanterns and a crescent over deep emerald.',
    p: { bg: '#0C3F38', bg2: '#062620', glow: 'rgba(255,205,130,0.14)', line: '#D2AE66', ink: '#F3EBDA', accent: '#E0C07A', muted: '#C9BFA5', light: '#FFFFFF', dark: '#14120E' },
    variants: [{ name: 'Emerald', p: {} }, { name: 'Midnight', p: { bg: '#101A36', bg2: '#080D1F' } }, { name: 'Plum', p: { bg: '#331A3A', bg2: '#1C0D21' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2, p.glow);
      O.vignette(c, W, H, '#000000', 0.38);
      const R = rng(41); c.fillStyle = rgba(p.line, 0.5);
      for (let i = 0; i < 60; i++) { const x = R() * W, y = R() * H * 0.25; c.beginPath(); c.arc(x, y, 1 + R() * 1.6, 0, Math.PI * 2); c.fill(); }
      const glow = 'rgba(255,200,120,0.28)';
      for (const [x, y, s] of [[0.1, 0.07, 0.09], [0.24, 0.13, 0.11], [0.76, 0.12, 0.11], [0.9, 0.06, 0.09]]) O.lantern(c, W * x, H * y, W * s, p.line, glow, 2);
      O.crescent(c, W / 2, H * 0.08, W * 0.035, p.line);
      O.frame(c, W, H, W * 0.03, rgba(p.line, 0.8), 2, 10);
      O.skyline(c, W, H * 0.97, H * 0.055, rgba('#000000', 0.3));
    },
    column: (W, H) => col(W, H, 0.15, Math.max(0.245, (H * 0.13 + W * 0.2) / H), 0.85, 0.89),
    keepOut: (W, H) => [{ x: W * 0.15, y: 0, w: W * 0.18, h: H * 0.13 + W * 0.18, label: 'lantern' }, { x: W * 0.67, y: 0, w: W * 0.18, h: H * 0.12 + W * 0.18, label: 'lantern' }, { x: 0, y: 0, w: W * 0.15, h: H * 0.07 + W * 0.15, label: 'lantern' }, { x: W * 0.85, y: 0, w: W * 0.15, h: H * 0.06 + W * 0.15, label: 'lantern' }],
  },
  {
    id: 'nikah_arch', name: 'Nikah Arch', style: 'Islamic wedding', events: ['nikah', 'wedding', 'walima'], premium: false, pairing: 'urdu',
    blurb: 'An emerald arch with Bismillah, set on ivory.',
    p: { bg: '#F7F1E6', bg2: '#EFE6D5', arch: '#0F4A3A', line: '#C9A45C', ink: '#F4ECDC', accent: '#E2C27E', muted: '#CFC3A6', light: '#FFFFFF', dark: '#1B1A16', outer: '#0F4A3A' },
    variants: [{ name: 'Emerald', p: {} }, { name: 'Rose', p: { arch: '#7A2E3E', outer: '#7A2E3E' } }, { name: 'Royal blue', p: { arch: '#1D2F66', outer: '#1D2F66' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2);
      O.grain(c, W, H, '#6A5A40', 0.04, 51);
      const ax = W * 0.09, ay = H * 0.06, aw = W * 0.82, ah = H * 0.885;
      c.save(); c.shadowColor = 'rgba(0,0,0,0.25)'; c.shadowBlur = 30; c.shadowOffsetY = 8; c.fillStyle = p.arch; O.archPath(c, ax, ay, aw, ah, 0.24); c.closePath(); c.fill(); c.restore();
      c.save(); O.archPath(c, ax, ay, aw, ah, 0.24); c.closePath(); c.clip();
      const g = c.createRadialGradient(W / 2, H * 0.35, 0, W / 2, H * 0.35, H * 0.6); g.addColorStop(0, 'rgba(255,230,170,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0.12)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.globalAlpha = 0.1; O.jaali(c, { x: ax, y: ay, w: aw, h: H * 0.16 }, 64, p.line, 1); c.restore();
      c.save(); c.strokeStyle = p.line; c.lineWidth = 3; O.archPath(c, ax + 14, ay + 18, aw - 28, ah - 32, 0.24); c.closePath(); c.stroke(); c.restore();
      O.flower(c, W * 0.045, H * 0.5, W * 0.03, 6, p.outer, p.line); O.flower(c, W * 0.955, H * 0.5, W * 0.03, 6, p.outer, p.line);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) O.leaf(c, W / 2 + s * W * 0.465, H * (0.42 + i * 0.05), W * 0.035, s > 0 ? Math.PI / 2 : -Math.PI / 2, rgba(p.outer, 0.7));
    },
    column: (W, H) => col(W, H, 0.17, 0.17, 0.83, 0.905),
    keepOut: () => [],
  },
  {
    id: 'walima_champagne', name: 'Champagne Skyline', style: 'Ivory & champagne', events: ['walima', 'wedding', 'anniversary', 'corporate'], premium: false, pairing: 'classic',
    blurb: 'Warm champagne with a soft skyline at the foot.',
    p: { bg: '#F1E6D3', bg2: '#E3D0B0', line: '#A8875A', sky: '#C9AD7C', ink: '#3A2A1C', accent: '#6E4A1E', muted: '#6F5A44', light: '#FFFFFF', dark: '#2A1E14' },
    variants: [{ name: 'Champagne', p: {} }, { name: 'Pearl', p: { bg: '#F3F1EC', bg2: '#E4E0D7', sky: '#C2BBA8' } }, { name: 'Rose gold', p: { bg: '#F1DFD7', bg2: '#E3C6BA', sky: '#C99A8A', accent: '#7A3F33' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2, 'rgba(255,255,255,0.35)');
      O.grain(c, W, H, '#5A4020', 0.05, 61);
      O.skyline(c, W, H * 0.95, H * 0.075, rgba(p.sky, 0.55));
      O.frame(c, W, H, W * 0.04, p.line, 2.4, 12);
      O.rosette(c, W / 2, H * 0.1, W * 0.04, p.line);
      for (const [x, y, r] of [[W * 0.07, W * 0.07, 0], [W * 0.93, W * 0.07, 1], [W * 0.93, H - W * 0.07, 2], [W * 0.07, H - W * 0.07, 3]]) O.corner(c, x, y, W * 0.08, r, p.line, 1.8);
    },
    column: (W, H) => col(W, H, 0.14, 0.155, 0.86, 0.85),
    keepOut: (W, H) => [{ x: W * 0.43, y: H * 0.1 - W * 0.06, w: W * 0.14, h: W * 0.12, label: 'rosette' }, { x: 0, y: H * 0.86, w: W, h: H * 0.14, label: 'skyline' }],
  },
  {
    id: 'engagement_rings', name: 'Two Rings', style: 'Elegant engagement', events: ['engagement', 'anniversary', 'wedding'], premium: false, pairing: 'royal',
    blurb: 'Fine ring linework and leafy sprigs on warm ivory.',
    p: { bg: '#FAF5EE', bg2: '#F1E8DA', line: '#B08D57', leaf: '#8FA58A', ink: '#3A3330', accent: '#8A6533', muted: '#6E645A', light: '#FFFFFF', dark: '#1E1B18' },
    variants: [{ name: 'Champagne', p: {} }, { name: 'Sage', p: { bg: '#EEF2EC', bg2: '#E1E8DD', accent: '#4E6A4A' } }, { name: 'Rose', p: { bg: '#F8ECE9', bg2: '#EFDCD7', accent: '#8A4752', line: '#B98A86' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2);
      O.grain(c, W, H, '#6A5A40', 0.04, 71);
      O.rings(c, W / 2, H * 0.12, W * 0.06, p.line, 2.6);
      O.vine(c, [[W * 0.06, H * 0.97], [W * 0.18, H * 0.9], [W * 0.3, H * 0.94], [W * 0.38, H * 0.97]], p.line, p.leaf, 1.6, 3);
      O.vine(c, [[W * 0.94, H * 0.97], [W * 0.82, H * 0.9], [W * 0.7, H * 0.94], [W * 0.62, H * 0.97]], p.line, p.leaf, 1.6, 9);
      c.save(); c.strokeStyle = rgba(p.line, 0.7); c.lineWidth = 1.2; c.strokeRect(W * 0.045, W * 0.045, W * 0.91, H - W * 0.09); c.restore();
    },
    column: (W, H) => col(W, H, 0.14, 0.2, 0.86, 0.86),
    keepOut: (W, H) => [{ x: W * 0.36, y: H * 0.12 - W * 0.13, w: W * 0.28, h: W * 0.2, label: 'rings' }, { x: 0, y: H * 0.88, w: W * 0.42, h: H * 0.12, label: 'vine' }, { x: W * 0.58, y: H * 0.88, w: W * 0.42, h: H * 0.12, label: 'vine' }],
  },
  {
    id: 'birthday_confetti', name: 'Confetti Party', style: 'Birthday', events: ['birthday', 'babyshower', 'custom'], premium: false, pairing: 'modern',
    blurb: 'Cheerful confetti and balloons, calm text area.',
    p: { bg: '#FFF8EE', bg2: '#FBEEDC', line: '#E2B65C', c1: '#E58C9A', c2: '#7CC3B4', c3: '#F2C35B', c4: '#8FA6E0', ink: '#2E3646', accent: '#B5475C', muted: '#5E6576', light: '#FFFFFF', dark: '#1E222C' },
    variants: [{ name: 'Cream', p: {} }, { name: 'Mint', p: { bg: '#ECF7F2', bg2: '#DDEFE7', accent: '#2F7A6A' } }, { name: 'Lilac', p: { bg: '#F4EEFA', bg2: '#E8DDF3', accent: '#6A4A9A' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2);
      O.confetti(c, W, H, [p.c1, p.c2, p.c3, p.c4], 5, { x: W * 0.12, y: H * 0.2, w: W * 0.76, h: H * 0.7 });
      O.balloon(c, W * 0.13, H * 0.1, W * 0.06, p.c1, p.muted); O.balloon(c, W * 0.22, H * 0.075, W * 0.05, p.c3, p.muted);
      O.balloon(c, W * 0.86, H * 0.095, W * 0.06, p.c2, p.muted); O.balloon(c, W * 0.77, H * 0.07, W * 0.045, p.c4, p.muted);
    },
    column: (W, H) => col(W, H, 0.13, 0.215, 0.87, 0.9),
    keepOut: (W, H) => [{ x: W * 0.05, y: 0, w: W * 0.24, h: H * 0.2, label: 'balloons' }, { x: W * 0.71, y: 0, w: W * 0.24, h: H * 0.2, label: 'balloons' }],
  },
  {
    id: 'anniversary_laurel', name: 'Royal Laurel', style: 'Anniversary', events: ['anniversary', 'engagement', 'corporate', 'walima'], premium: true, pairing: 'royal',
    blurb: 'Royal blue with a gold laurel crest.',
    p: { bg: '#1A2D60', bg2: '#0E1B40', glow: 'rgba(230,200,140,0.14)', line: '#D1B072', ink: '#F2ECDF', accent: '#DCBF85', muted: '#BDB7A8', light: '#FFFFFF', dark: '#141414' },
    variants: [{ name: 'Royal blue', p: {} }, { name: 'Emerald', p: { bg: '#0F3D2F', bg2: '#08261D' } }, { name: 'Burgundy', p: { bg: '#4E1224', bg2: '#2E0814' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2, p.glow);
      O.vignette(c, W, H, '#000000', 0.3);
      O.frame(c, W, H, W * 0.045, p.line, 2.2, 12);
      O.laurel(c, W / 2, H * 0.125, W * 0.085, p.line, 1.8);
      O.star8(c, W / 2, H * 0.125, W * 0.022, p.line, true);
      O.divider(c, W / 2, H * 0.93, W * 0.34, p.line, 1.6);
    },
    column: (W, H) => col(W, H, 0.14, 0.215, 0.86, 0.9),
    keepOut: (W, H) => [{ x: W * 0.39, y: H * 0.125 - W * 0.11, w: W * 0.22, h: W * 0.2, label: 'laurel' }],
  },
  {
    id: 'baby_clouds', name: 'Little Clouds', style: 'Baby shower', events: ['babyshower', 'birthday'], premium: false, pairing: 'soft',
    blurb: 'Pastel sky, soft clouds and tiny stars.',
    p: { bg: '#FCEFEA', bg2: '#E9EFF7', cloud: '#FFFFFF', star: '#E8C47A', ink: '#463F52', accent: '#A14E63', muted: '#6C6478', light: '#FFFFFF', dark: '#28232E' },
    variants: [{ name: 'Blush sky', p: {} }, { name: 'Mint', p: { bg: '#EAF6F0', bg2: '#E6EEF7', accent: '#2F6E5E' } }, { name: 'Sky', p: { bg: '#E8F0FA', bg2: '#F5EEF5', accent: '#3A5A8C' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2);
      for (const [x, y, s] of [[0.04, 0.12, 0.3], [0.68, 0.06, 0.26], [0.72, 0.93, 0.3], [0.02, 0.9, 0.22]]) O.cloud(c, W * x, H * y, W * s, rgba(p.cloud, 0.9));
      const R = rng(81);
      for (let i = 0; i < 16; i++) { const x = R() * W, y = R() < 0.5 ? R() * H * 0.16 : H * (0.86 + R() * 0.12); O.sparkle(c, x, y, 8 + R() * 10, rgba(p.star, 0.85)); }
      O.crescent(c, W * 0.5, H * 0.085, W * 0.032, p.star);
    },
    column: (W, H) => col(W, H, 0.13, 0.17, 0.87, 0.84),
    keepOut: (W, H) => [{ x: 0, y: H * 0.04, w: W * 0.34, h: H * 0.11, label: 'cloud' }, { x: W * 0.66, y: 0, w: W * 0.34, h: H * 0.11, label: 'cloud' }],
  },
  {
    id: 'house_sage', name: 'New Home', style: 'Housewarming', events: ['housewarming', 'custom'], premium: false, pairing: 'soft',
    blurb: 'Sage green with a simple home line drawing.',
    p: { bg: '#E8EEE5', bg2: '#DCE5D8', line: '#3F5B4A', leaf: '#6F8C72', ink: '#2C3A31', accent: '#3F5B4A', muted: '#5D6B61', light: '#FFFFFF', dark: '#1B241E' },
    variants: [{ name: 'Sage', p: {} }, { name: 'Terracotta', p: { bg: '#F5E8DE', bg2: '#ECD8C8', line: '#9A4E32', accent: '#8A4128', leaf: '#A6775A' } }, { name: 'Sand', p: { bg: '#F4EEE2', bg2: '#E9DFCC', line: '#6E5A3A', accent: '#5E4A2A' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2);
      O.grain(c, W, H, '#3A4A3A', 0.04, 91);
      O.house(c, W / 2, H * 0.185, W * 0.2, p.line, 2.4);
      O.vine(c, [[W * 0.04, H * 0.3], [W * 0.05, H * 0.5], [W * 0.035, H * 0.7], [W * 0.05, H * 0.9]], p.line, p.leaf, 1.6, 13);
      O.vine(c, [[W * 0.96, H * 0.3], [W * 0.95, H * 0.5], [W * 0.965, H * 0.7], [W * 0.95, H * 0.9]], p.line, p.leaf, 1.6, 17);
    },
    column: (W, H) => col(W, H, 0.13, 0.23, 0.87, 0.9),
    keepOut: (W, H) => [{ x: W * 0.32, y: H * 0.185 - W * 0.2, w: W * 0.36, h: W * 0.21, label: 'house' }],
  },
  {
    id: 'corporate_navy', name: 'Executive', style: 'Corporate', events: ['corporate', 'custom'], premium: false, pairing: 'classic', align: 'left',
    blurb: 'Crisp white, navy type, one gold rule, left aligned.',
    p: { bg: '#FBFAF7', bg2: '#F3F1EC', band: '#172540', line: '#B8955A', ink: '#1E2638', accent: '#172540', muted: '#5A6070', light: '#FFFFFF', dark: '#141821' },
    variants: [{ name: 'Navy', p: {} }, { name: 'Charcoal', p: { band: '#2B2B2E', accent: '#2B2B2E' } }, { name: 'Forest', p: { band: '#1F4034', accent: '#1F4034' } }],
    paint(c, W, H, p) {
      O.fillBg(c, W, H, p.bg, p.bg2);
      c.fillStyle = p.band; c.fillRect(0, 0, W * 0.045, H);
      c.fillStyle = p.line; c.fillRect(W * 0.045, 0, 4, H);
      c.save(); c.strokeStyle = rgba(p.band, 0.12); c.lineWidth = 1;
      for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(W * 1.02, H * 0.02, W * (0.18 + i * 0.05), 0, Math.PI * 2); c.stroke(); }
      c.restore();
    },
    column: (W, H) => col(W, H, 0.13, 0.12, 0.86, 0.9),
    keepOut: (W, H) => [{ x: 0, y: 0, w: W * 0.06, h: H, label: 'side band' }],
  },
];

const tplById = (id) => TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];
/** A text role as this design styles it: the design may change size, spacing, capitals, weight, font slot or colour. */
function roleOf(templateId, role) {
  const t = tplById(templateId);
  return { ...(ROLES[role] || ROLES.custom), ...((t.roles || {})[role] || {}) };
}
/** Gives a text line this design's own styling (used when a design is first made or switched to). */
function styleForTemplate(el, templateId) {
  if (el.type !== 'text') return;
  const r = roleOf(templateId, el.role);
  el.fontKey = r.fontKey; el.weight = r.weight; el.ls = r.ls || 0; el.lh = r.lh; el.upper = !!r.upper;
  if (el.role === 'date') el.block = r.block || false;
}
/** Design status: 'live' (in the gallery) or 'review' (only on the review page until approved). */
const isLive = (t) => (t.status || 'live') === 'live';
function paletteOf(t, variant = 0) { return { ...t.p, ...((t.variants[variant] || {}).p || {}) }; }

// ── catalog: collections and colour tags (new designs set these themselves) ──
const COLLECTIONS = ['Royal Indian', 'Islamic & Nikah', 'Hyderabadi Heritage', 'Minimalist Luxury', 'Floral Romance', 'Modern Cinematic', 'Traditional Indian', 'Destination', 'Engagement & Celebrations', 'Contemporary Editorial', 'Family & Events'];
const COLOURS = ['gold', 'ivory', 'champagne', 'emerald', 'green', 'burgundy', 'red', 'maroon', 'pink', 'peach', 'purple', 'blue', 'navy', 'teal', 'black', 'white', 'beige', 'orange'];
const CLASSIC_TAGS = {
  royal_nizami: ['Hyderabadi Heritage', 'emerald gold'], mughal_royal: ['Royal Indian', 'burgundy gold ivory'], traditional_indian: ['Traditional Indian', 'maroon ivory gold'],
  modern_luxury: ['Modern Cinematic', 'navy gold'], minimal_ivory: ['Minimalist Luxury', 'ivory champagne'], floral_blush: ['Floral Romance', 'pink'],
  emerald_lantern: ['Islamic & Nikah', 'emerald gold'], nikah_arch: ['Islamic & Nikah', 'emerald gold ivory'], walima_champagne: ['Hyderabadi Heritage', 'champagne ivory'],
  engagement_rings: ['Engagement & Celebrations', 'ivory gold'], birthday_confetti: ['Family & Events', 'pink white'], anniversary_laurel: ['Engagement & Celebrations', 'navy gold'],
  baby_clouds: ['Family & Events', 'blue white'], house_sage: ['Family & Events', 'green beige'], corporate_navy: ['Family & Events', 'navy white'],
};
for (const t of TEMPLATES) if (CLASSIC_TAGS[t.id]) { t.collection = t.collection || CLASSIC_TAGS[t.id][0]; t.colors = t.colors || CLASSIC_TAGS[t.id][1].split(' '); }
