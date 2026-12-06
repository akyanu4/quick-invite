// ───────────────────────────── Effects Factory, phase 3: particles, atmosphere, camera presets, objects ─────────────────────────────
// Particles: page.particles = [{ kind, count, speed, dir, size: [min, max], opacity, spin, gravity, wind, turbulence,
//   depth, glow, life, area: [x0, y0, x1, y1] (fractions), start, end, layer: 'under' | 'over' }]. Missing values come
//   from the kind's defaults. Every particle's position is computed from its age alone (no simulation state), so any
//   frame can be drawn on its own: the editor, the preview and the HD worker draw exactly the same picture.
// Quality: PARTICLE_QUALITY.level 'low' | 'medium' | 'high' scales counts (the HD worker uses high).
// Atmosphere: page.atmos = [{ kind, intensity }]: fog, haze, rays, flare, dof, shadows, glow, gradient, vignette.
// Camera presets: page.camera.preset = { id, intensity }, evaluated against the page's real length.

const PARTICLE_QUALITY = { level: 'high', k: { low: 0.4, medium: 0.7, high: 1 } };

// sprites, drawn once per kind and colour
const PSPR = new Map();
function pSprite(key, size, draw) {
  const id = `${key}|${size}`; let cv = PSPR.get(id);
  if (!cv) { cv = document.createElement('canvas'); cv.width = cv.height = size; draw(cv.getContext('2d'), size); PSPR.set(id, cv); }
  return cv;
}
const glowDot = (col) => (x, s) => { const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(0.25, `rgba(${col},0.75)`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(0, 0, s, s); };
const softDisc = (col, edge = 0.7) => (x, s) => { const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, `rgba(${col},0.9)`); g.addColorStop(edge, `rgba(${col},0.55)`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(0, 0, s, s); };
const starShape = (col) => (x, s) => { const c = s / 2; glowDot(col)(x, s); x.fillStyle = `rgba(${col},1)`; x.beginPath(); x.moveTo(c, 0); x.quadraticCurveTo(c, c, s, c); x.quadraticCurveTo(c, c, c, s); x.quadraticCurveTo(c, c, 0, c); x.quadraticCurveTo(c, c, c, 0); x.fill(); };
const petalShape = (a, b) => (x, s) => { x.translate(s / 2, s / 2); const g = x.createRadialGradient(-s * 0.08, -s * 0.08, 1, 0, 0, s * 0.42); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.beginPath(); x.moveTo(0, -s * 0.42); x.bezierCurveTo(s * 0.4, -s * 0.36, s * 0.42, s * 0.2, 0, s * 0.42); x.bezierCurveTo(-s * 0.34, s * 0.24, -s * 0.36, -s * 0.3, 0, -s * 0.42); x.fill(); };
const bokehShape = (col) => (x, s) => { const c = s / 2; x.fillStyle = `rgba(${col},0.35)`; x.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; x.lineTo(c + Math.cos(a) * c * 0.92, c + Math.sin(a) * c * 0.92); } x.fill(); x.strokeStyle = `rgba(${col},0.55)`; x.lineWidth = s * 0.04; x.stroke(); };
const bubbleShape = (x, s) => { const c = s / 2; x.strokeStyle = 'rgba(255,246,220,0.85)'; x.lineWidth = s * 0.08; x.beginPath(); x.arc(c, c, c * 0.8, 0, Math.PI * 2); x.stroke(); x.fillStyle = 'rgba(255,255,255,0.9)'; x.beginPath(); x.arc(c * 0.7, c * 0.65, c * 0.18, 0, Math.PI * 2); x.fill(); };

// kinds: defaults (speed px/s, dir degrees: 90 = down, -90 = up) and how one particle is drawn
const PARTICLE_KINDS = {
  gold_dust: { name: 'Golden dust', count: 110, speed: 14, dir: -90, size: [3, 8], gravity: 0, wind: 4, turbulence: 14, life: 9, glow: true, sprite: () => pSprite('gold', 32, glowDot('255,214,140')), twinkle: 1 },
  rose_petals: { name: 'Rose petals', count: 18, speed: 70, dir: 90, size: [28, 48], gravity: 6, wind: 10, turbulence: 30, life: 12, spin: 1, flip: true, sprite: () => pSprite('rose', 64, petalShape('#E8798D', '#8E1F38')) },
  flower_petals: { name: 'Flower petals', count: 18, speed: 55, dir: 90, size: [24, 40], gravity: 4, wind: 14, turbulence: 28, life: 13, spin: 1, flip: true, sprite: () => pSprite('white', 64, petalShape('#FFFFFF', '#F2D9DE')) },
  stars: { name: 'Floating stars', count: 50, speed: 4, dir: -90, size: [8, 18], gravity: 0, wind: 0, turbulence: 6, life: 14, twinkle: 2, glow: true, sprite: () => pSprite('star', 48, starShape('255,248,225')) },
  fireflies: { name: 'Fireflies', count: 34, speed: 10, dir: -80, size: [10, 18], gravity: 0, wind: 0, turbulence: 40, life: 10, blink: true, glow: true, sprite: () => pSprite('ffly', 48, glowDot('255,240,160')) },
  snow: { name: 'Snow-like particles', count: 110, speed: 40, dir: 90, size: [3, 9], gravity: 0, wind: 8, turbulence: 20, life: 14, sprite: () => pSprite('snow', 32, softDisc('255,255,255')) },
  sparkles: { name: 'Sparkles', count: 40, speed: 0, dir: 0, size: [12, 30], gravity: 0, wind: 0, turbulence: 0, life: 1.6, burst: true, glow: true, sprite: () => pSprite('spark', 64, starShape('255,240,200')) },
  orbs: { name: 'Glowing orbs', count: 12, speed: 8, dir: -90, size: [40, 110], gravity: 0, wind: 3, turbulence: 26, life: 16, glow: true, sprite: () => pSprite('orb', 128, softDisc('255,214,160', 0.4)), alpha: 0.45 },
  champagne: { name: 'Champagne bubbles', count: 60, speed: 60, dir: -90, size: [5, 14], gravity: -8, wind: 0, turbulence: 10, life: 7, sprite: () => pSprite('bub', 48, bubbleShape) },
  magic: { name: 'Magical light', count: 60, speed: 22, dir: -70, size: [4, 12], gravity: 0, wind: 6, turbulence: 30, life: 6, glow: true, twinkle: 3, sprite: () => pSprite('magic', 48, glowDot('214,196,255')) },
  pollen: { name: 'Floating pollen', count: 80, speed: 9, dir: 20, size: [2, 4], gravity: 0, wind: 6, turbulence: 22, life: 12, sprite: () => pSprite('pollen', 16, softDisc('255,232,150')) },
  confetti: { name: 'Golden confetti', count: 70, speed: 120, dir: 90, size: [8, 16], gravity: 20, wind: 10, turbulence: 30, life: 8, spin: 3, confetti: true },
  atmosphere: { name: 'Soft atmospheric particles', count: 26, speed: 6, dir: 0, size: [60, 160], gravity: 0, wind: 4, turbulence: 18, life: 20, sprite: () => pSprite('atmo', 128, softDisc('255,240,220', 0.2)), alpha: 0.16 },
  light_rays: { name: 'Light ray motes', count: 40, speed: 30, dir: 70, size: [3, 7], gravity: 0, wind: 0, turbulence: 6, life: 5, glow: true, streak: true, sprite: () => pSprite('ray', 32, glowDot('255,236,190')) },
  bokeh: { name: 'Bokeh', count: 22, speed: 6, dir: -90, size: [40, 120], gravity: 0, wind: 2, turbulence: 14, life: 18, sprite: () => pSprite('bokeh', 128, bokehShape('255,214,160')), alpha: 0.5 },
};
const pHash = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

/** Draws one particle system at page time u. Deterministic: position from age only. */
function drawParticles(c, sys, u, W, H) {
  const d = PARTICLE_KINDS[sys.kind]; if (!d) return;
  const o = { ...d, ...sys }, n = Math.min(400, Math.max(0, Math.round((+o.count || d.count) * (PARTICLE_QUALITY.k[PARTICLE_QUALITY.level] || 1))));
  if (!Array.isArray(o.size) || o.size.length < 2) o.size = d.size; o.size = [clamp(+o.size[0] || 1, 0.5, 300), clamp(+o.size[1] || 1, 0.5, 300)];
  const [ax0, ay0, ax1, ay1] = o.area || [0, 0, 1, 1], AX = ax0 * W, AY = ay0 * H, AW = (ax1 - ax0) * W, AH = (ay1 - ay0) * H;
  const t = u - (o.start || 0); if (t < 0 || (o.end != null && u > o.end)) return;
  const fadeIn = Math.min(1, t / 0.8), fadeOut = o.end != null ? Math.min(1, (o.end - u) / 0.8) : 1;
  const rad = ((o.dir ?? 90) * Math.PI) / 180, vx = Math.cos(rad) * o.speed + (o.wind || 0), vy = Math.sin(rad) * o.speed;
  const spr = o.sprite ? o.sprite() : null, life = Math.max(0.5, o.life || 10);
  c.save(); if (o.glow && !o.over) c.globalCompositeOperation = 'lighter';
  const base = (o.opacity ?? 1) * (d.alpha ?? 1) * fadeIn * fadeOut;
  for (let i = 0; i < n; i++) {
    const h1 = pHash(i, 1), h2 = pHash(i, 2), h3 = pHash(i, 3), h4 = pHash(i, 4);
    const age = (t + h1 * life) % life, k = age / life;
    const depth = o.depth ? 0.5 + h4 * o.depth : 1, size = (o.size[0] + (o.size[1] - o.size[0]) * h2) * depth;
    let x = AX + h3 * AW + vx * age * depth + Math.sin(age * 0.9 + i) * (o.turbulence || 0);
    let y = AY + h2 * AH + vy * age * depth + 0.5 * (o.gravity || 0) * age * age + Math.cos(age * 0.7 + i * 2) * (o.turbulence || 0) * 0.6;
    // particles that travel wrap around the emission area, so it never empties
    if (o.speed || o.gravity) { const wx = AW + 200, wy = AH + 200; x = AX - 100 + ((((x - AX + 100) % wx) + wx) % wx); y = AY - 100 + ((((y - AY + 100) % wy) + wy) % wy); }
    let a = base * Math.min(1, k / 0.12, (1 - k) / 0.12);
    if (o.twinkle) a *= 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(u * 2.2 * o.twinkle + i * 1.7));
    if (o.blink) a *= Math.max(0, Math.sin(u * 1.6 + i * 2.1));
    if (o.burst) { const q = k; a = base * Math.sin(q * Math.PI); }
    if (a < 0.01) continue;
    c.globalAlpha = a;
    if (o.confetti) {
      c.save(); c.translate(x, y); c.rotate(age * (o.spin || 1) + i); c.scale(1, Math.cos(age * 4 + i));
      c.fillStyle = ['#E8C46A', '#F6E1A0', '#C9993A', '#FFF2C8'][i % 4]; c.fillRect(-size / 2, -size * 0.3, size, size * 0.6); c.restore(); continue;
    }
    if (!spr) continue;
    if (o.spin || o.flip || o.streak) {
      c.save(); c.translate(x, y);
      if (o.spin) c.rotate(age * (o.spin || 1) * (h4 > 0.5 ? 1 : -1) + i);
      if (o.flip) c.scale(1, 0.4 + 0.6 * Math.abs(Math.sin(age * 1.6 + i)));
      if (o.streak) { c.rotate(rad); c.scale(3, 0.6); }
      c.drawImage(spr, -size / 2, -size / 2, size, size); c.restore();
    } else c.drawImage(spr, x - size / 2, y - size / 2, size, size);
  }
  c.restore();
}

// ── atmosphere ──
const ATMOS = {
  fog: { name: 'Animated fog', draw(c, u, W, H, k) {
    const spr = pSprite('fog', 256, softDisc('235,232,240', 0.15));
    c.save(); c.globalAlpha = 0.22 * k;
    for (let i = 0; i < 14; i++) { const y = H * (0.55 + pHash(i, 9) * 0.5), s = W * (0.6 + pHash(i, 8) * 0.7), x = ((pHash(i, 7) * (W + s) + u * (10 + pHash(i, 6) * 18)) % (W + s)) - s / 2; c.drawImage(spr, x - s / 2, y - s * 0.25, s, s * 0.5); }
    c.restore();
  } },
  haze: { name: 'Atmospheric haze', draw(c, u, W, H, k) { const g = c.createLinearGradient(0, H * 0.35, 0, H); g.addColorStop(0, 'rgba(255,226,190,0)'); g.addColorStop(1, `rgba(255,220,180,${0.3 * k})`); c.fillStyle = g; c.fillRect(0, 0, W, H); } },
  rays: { name: 'Volumetric light', draw(c, u, W, H, k) { rays(c, W * 0.5, -H * 0.05, H * 1.2, 0.9, 14, 'rgba(255,226,180,A)', 0.09 * k, u, 4); } },
  flare: { name: 'Lens flare', over: true, draw(c, u, W, H, k) {
    const p = (u % 12) / 12, x = W * (-0.2 + 1.4 * p), y = H * 0.06, cx = W / 2, cy = H * 0.2, a = 0.42 * k * Math.sin(p * Math.PI); // high in the frame, away from the words
    if (a < 0.02) return;
    c.save(); c.globalCompositeOperation = 'lighter';
    filmGlow(c, x, y, W * 0.22, a * 0.8, '255,236,200');
    for (const [f, r, col] of [[0.35, 0.05, '255,200,150'], [0.7, 0.03, '180,220,255'], [1.25, 0.07, '255,220,170'], [1.6, 0.025, '220,190,255']]) filmGlow(c, x + (cx - x) * f * 2, y + (cy - y) * f * 2, W * r, a * 0.5, col);
    c.restore();
  } },
  dof: { name: 'Depth of field', draw(c, u, W, H, k) { // the top and bottom of the picture softly out of focus
    const cv = c.canvas, m = c.getTransform(); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.filter = `blur(${Math.round(6 * k * m.a)}px)`;
    for (const [y0, h] of [[0, 0.16], [0.84, 0.16]]) { c.save(); c.beginPath(); c.rect(0, cv.height * y0, cv.width, cv.height * h); c.clip(); c.drawImage(cv, 0, 0); c.restore(); }
    c.restore();
  } },
  shadows: { name: 'Moving shadows', draw(c, u, W, H, k) { const x = W * (((u * 0.04) % 1.6) - 0.3); const g = c.createLinearGradient(x - W * 0.3, 0, x + W * 0.3, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, `rgba(0,0,0,${0.16 * k})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); } },
  glow: { name: 'Environmental glow', draw(c, u, W, H, k) { filmGlow(c, W / 2, H * 0.45, W * 0.75, 0.16 * k * (0.85 + 0.15 * Math.sin(u * 0.8))); } },
  gradient: { name: 'Gradient movement', draw(c, u, W, H, k) { const a = u * 0.15, g = c.createLinearGradient(W / 2 + Math.cos(a) * W, H / 2 + Math.sin(a) * H, W / 2 - Math.cos(a) * W, H / 2 - Math.sin(a) * H); g.addColorStop(0, `rgba(255,190,140,${0.14 * k})`); g.addColorStop(1, `rgba(140,170,255,${0.1 * k})`); c.save(); c.globalCompositeOperation = 'soft-light'; c.fillStyle = g; c.fillRect(0, 0, W, H); c.restore(); } },
  vignette: { name: 'Cinematic vignette', draw(c, u, W, H, k) { const g = c.createRadialGradient(W / 2, H * 0.47, W * 0.35, W / 2, H / 2, H * 0.68); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.5 * k})`); c.fillStyle = g; c.fillRect(0, 0, W, H); } },
};
function drawAtmos(c, scene, u, layer) {
  const { W, H } = FORMATS[scene.format];
  for (const a of (Array.isArray(scene.atmos) ? scene.atmos : []).slice(0, 6)) { const d = ATMOS[a.kind]; if (d && !!d.over === (layer === 'over')) { c.save(); d.draw(c, u, W, H, a.intensity ?? 1); c.restore(); } }
}

// ── camera presets (zoom/pan/blur over the page's real length) ──
const CAMERA_PRESETS = {
  zoom_in: { name: 'Slow cinematic zoom-in', f: (k) => ({ z: 1 + 0.08 * k }) },
  zoom_out: { name: 'Slow zoom-out', f: (k) => ({ z: 1.08 - 0.08 * k }) },
  dolly_in: { name: 'Dolly-in', f: (k) => ({ z: 1 + 0.12 * k, y: -30 * k }) },
  dolly_out: { name: 'Dolly-out', f: (k) => ({ z: 1.12 - 0.12 * k, y: -30 * (1 - k) }) },
  pan_left: { name: 'Pan left', f: (k) => ({ z: 1.08, x: 50 - 100 * k }) },
  pan_right: { name: 'Pan right', f: (k) => ({ z: 1.08, x: -50 + 100 * k }) },
  tilt_up: { name: 'Tilt up', f: (k) => ({ z: 1.08, y: -60 + 120 * k }) },
  tilt_down: { name: 'Tilt down', f: (k) => ({ z: 1.08, y: 60 - 120 * k }) },
  parallax: { name: 'Parallax drift', f: (k) => ({ z: 1.05 + 0.04 * k, x: -30 + 60 * k, y: 10 - 20 * k }) },
  push_in: { name: 'Cinematic push-in', ease: 'easeOut', f: (k) => ({ z: 1 + 0.15 * k }) },
  orbit: { name: 'Orbital movement', f: (k) => ({ z: 1.08 + 0.02 * Math.sin(k * Math.PI), x: 50 * Math.cos(k * Math.PI), y: 18 * Math.sin(k * Math.PI) }) },
  drift: { name: 'Smooth scene drift', f: (k) => ({ z: 1.04, x: 18 * Math.sin(k * 5), y: 12 * Math.cos(k * 4) }) },
  focus_pull: { name: 'Focus pull', ease: 'easeOut', f: (k) => ({ z: 1.02 + 0.02 * k, blur: 8 * (1 - k) }) },
  rise: { name: 'Crane rise', f: (k) => ({ z: 1.1, y: 70 - 140 * k }) },
};
function cameraPresetAt(scene, u, dur) {
  const p = scene.camera?.preset; const d = p && CAMERA_PRESETS[p.id]; if (!d) return null;
  const k = easeFn(d.ease || 'easeInOut')(clamp(u / Math.max(1, dur || 8), 0, 1)), I = p.intensity ?? 1, v = d.f(k);
  return { z: 1 + ((v.z ?? 1) - 1) * I, x: (v.x || 0) * I, y: (v.y || 0) * I, blur: (v.blur || 0) * I };
}

// ── more objects (page animations) ──
Object.assign(OBJ_FX, {
  candles: { name: 'Flickering candles', draw(c, e) {
    const n = Math.max(3, Math.round(5 * e.amount)), y = e.H * 0.965;
    for (let i = 0; i < n; i++) {
      const x = e.W * (0.08 + (0.84 * i) / (n - 1)), h = e.W * (0.05 + 0.03 * ((i * 7) % 3)), w = e.W * 0.022, fl = 0.85 + 0.15 * Math.sin(e.u * 11 + i * 2.7) * Math.sin(e.u * 6.3 + i);
      c.save(); c.globalAlpha *= Math.min(1, e.u / 1);
      filmGlow(c, x, y - h - w * 1.6, w * 6, 0.35 * fl, '255,190,110');
      const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0); g.addColorStop(0, '#E9DCC4'); g.addColorStop(0.5, '#FFF8EA'); g.addColorStop(1, '#D9C8A8');
      c.fillStyle = g; c.fillRect(x - w / 2, y - h, w, h);
      const fg = c.createLinearGradient(x, y - h - w * 2.6 * fl, x, y - h); fg.addColorStop(0, '#FFF6C8'); fg.addColorStop(0.6, '#FFB84A'); fg.addColorStop(1, '#E8641E');
      c.fillStyle = fg; c.beginPath(); c.moveTo(x, y - h - w * 2.6 * fl); c.quadraticCurveTo(x + w * 0.55, y - h - w * 0.8, x, y - h); c.quadraticCurveTo(x - w * 0.55, y - h - w * 0.8, x, y - h - w * 2.6 * fl); c.fill();
      c.restore();
    }
  } },
  ribbons: { name: 'Flowing ribbons', draw(c, e) {
    for (let r = 0; r < 2; r++) {
      c.save(); c.globalAlpha *= 0.55 * Math.min(1, e.u / 1.2); c.strokeStyle = r ? 'rgba(217,178,94,0.8)' : 'rgba(178,58,82,0.6)'; c.lineWidth = e.W * 0.012; c.lineCap = 'round';
      c.beginPath();
      for (let i = 0; i <= 40; i++) { const t = i / 40, x = e.W * t, y = e.H * (0.06 + r * 0.03) + Math.sin(t * 7 + e.u * 1.4 + r * 2) * e.H * 0.018 * (1 + t); i ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.stroke(); c.restore();
    }
  } },
  clouds: { name: 'Moving clouds', draw(c, e) {
    const spr = pSprite('cloud', 256, softDisc('255,255,255', 0.35));
    c.save(); c.globalAlpha *= 0.32 * Math.min(1, e.u / 1.5);
    for (let i = 0; i < 9; i++) { const s = e.W * (0.4 + pHash(i, 3) * 0.4), y = e.H * (0.02 + pHash(i, 4) * 0.18), x = ((pHash(i, 5) * (e.W + s) + e.u * (8 + pHash(i, 6) * 10)) % (e.W + s)) - s / 2; c.drawImage(spr, x - s / 2, y - s * 0.18, s, s * 0.36); }
    c.restore();
  } },
  mandala: { name: 'Rotating ornament', draw(c, e) {
    const cx = e.W / 2, cy = e.H * 0.46, R = e.W * 0.42;
    c.save(); c.globalAlpha *= 0.12 * Math.min(1, e.u / 1.5); c.translate(cx, cy); c.rotate(e.u * 0.05);
    c.strokeStyle = e.light ? '#8C6A2E' : '#E8C46A'; c.lineWidth = 2;
    for (let ring = 1; ring <= 3; ring++) { c.beginPath(); c.arc(0, 0, R * ring / 3, 0, Math.PI * 2); c.stroke(); for (let i = 0; i < 12 * ring; i++) { const a = (i / (12 * ring)) * Math.PI * 2; c.beginPath(); c.ellipse(Math.cos(a) * R * (ring - 0.5) / 3, Math.sin(a) * R * (ring - 0.5) / 3, R * 0.05, R * 0.015, a, 0, Math.PI * 2); c.stroke(); } }
    c.restore();
  } },
  curtains: { name: 'Flowing curtains', draw(c, e) {
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? 0 : e.W, w = e.W * 0.16, sway = Math.sin(e.u * 0.9 + side) * e.W * 0.012;
      c.save(); c.globalAlpha *= Math.min(1, e.u / 1);
      const g = c.createLinearGradient(x0, 0, x0 - side * w, 0); g.addColorStop(0, '#5E0F22'); g.addColorStop(0.5, '#8E1F38'); g.addColorStop(1, 'rgba(94,15,34,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(x0, 0);
      for (let i = 0; i <= 24; i++) { const t = i / 24, y = e.H * t; c.lineTo(x0 - side * (w * (0.55 + 0.45 * Math.sin(t * Math.PI * 0.9)) + sway * t + Math.sin(t * 18 + e.u) * 6), y); }
      c.lineTo(x0, e.H); c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = 3; for (let f = 1; f < 4; f++) { c.beginPath(); c.moveTo(x0 - side * w * f * 0.2, 0); c.quadraticCurveTo(x0 - side * (w * f * 0.2 + sway), e.H * 0.5, x0 - side * w * f * 0.22, e.H); c.stroke(); }
      c.restore();
    }
  } },
  chandeliers: { name: 'Moving chandeliers', draw(c, e) { const s = e.W / 1080; c.save(); c.scale(s, s); chandelier(c, 270, -70, 220, 80, e.u, 0.3, 'rgba(255,214,150,A)'); chandelier(c, 810, -70, 240, 80, e.u, 1.9, 'rgba(255,214,150,A)'); c.restore(); } },
  fountain: { name: 'Water fountain', draw(c, e) {
    const cx = e.W / 2, by = e.H * 0.95; c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 90; i++) { const life = 1.4, tt = ((e.u + pHash(i, 1) * life) % life) / life, ang = (pHash(i, 2) - 0.5) * 0.8, v = e.H * 0.22; const x = cx + Math.sin(ang) * v * tt, y = by - (Math.cos(ang) * v * tt * 1.6 - 0.5 * v * 1.6 * tt * tt); c.fillStyle = `rgba(220,235,255,${(0.7 * (1 - tt)).toFixed(3)})`; c.beginPath(); c.arc(x, y, 2.2, 0, Math.PI * 2); c.fill(); }
    c.restore();
  } },
});
