// ───────────────────────────── Effects Factory, phase 4: transitions and presets ─────────────────────────────
// Transitions: page.transition = { id, dur } is how this page hands over to the next. During its last `dur` seconds
// the current frame (cur) and the next page's first frame (nxt) are combined in pixel space by TRANSITIONS[id].
// Pages without one keep the old behaviour (a dissolve when the backgrounds differ). Deterministic: p 0..1 only.
//
// Presets: a designer's combination of motion style, typography set, particles, atmosphere, camera and transition,
// with intensity (0.3..1.6) and duration (seconds per page transition / scene pace). applyPreset(page, id, opts).

const TCV = { cur: null, nxt: null };
function tcanvas(name, w, h) { let cv = TCV[name]; if (!cv || cv.width !== w || cv.height !== h) { cv = TCV[name] = document.createElement('canvas'); cv.width = w; cv.height = h; } return cv; }
const glowEdge = (c, x0, y0, x1, y1, w, a) => { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(255,226,160,0)'); g.addColorStop(0.5, `rgba(255,236,190,${a})`); g.addColorStop(1, 'rgba(255,226,160,0)'); return g; };
function maskDraw(c, nxt, path) { c.save(); c.beginPath(); path(); c.clip(); c.drawImage(nxt, 0, 0); c.restore(); }
function blobsPath(c, W, H, p, n, seed, shape) { // growing soft-edged shapes covering the frame
  for (let i = 0; i < n; i++) {
    const h1 = pHash(i, seed), h2 = pHash(i, seed + 1), h3 = pHash(i, seed + 2), q = clamp((p - h3 * 0.5) / 0.5, 0, 1); if (q <= 0) continue;
    const x = W * h1, y = H * h2, r = Math.max(W, H) * 0.32 * easeOut(q);
    if (shape === 'petal') { c.moveTo(x, y - r); c.bezierCurveTo(x + r, y - r * 0.8, x + r * 0.9, y + r * 0.5, x, y + r); c.bezierCurveTo(x - r * 0.8, y + r * 0.5, x - r * 0.9, y - r * 0.8, x, y - r); }
    else { c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI * 2); }
  }
}
function sparkleBurst(c, W, H, p, col = '255,230,170', n = 90) {
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) { const q = clamp((p - pHash(i, 5) * 0.6) / 0.4, 0, 1); if (q <= 0 || q >= 1) continue; const x = W * pHash(i, 6), y = H * pHash(i, 7) - q * H * 0.05, r = W * (0.004 + 0.006 * pHash(i, 8)); const g = c.createRadialGradient(x, y, 0, x, y, r * 3); g.addColorStop(0, `rgba(${col},${Math.sin(q * Math.PI)})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 3, 0, Math.PI * 2); c.fill(); }
  c.restore();
}

// (c: destination, already holding the current frame; cur: copy of the current frame; nxt: next page; p 0..1; W/H px)
const TRANSITIONS = {
  cross_dissolve: { name: 'Cinematic Cross Dissolve', f: (c, cur, nxt, p) => { c.globalAlpha = easeInOut(p); c.drawImage(nxt, 0, 0); } },
  gold_wipe: { name: 'Golden Light Wipe', f: (c, cur, nxt, p, W, H) => { const x = W * 1.2 * easeInOut(p) - W * 0.1; maskDraw(c, nxt, () => c.rect(0, 0, x, H)); c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = glowEdge(c, x - W * 0.08, 0, x + W * 0.08, 0, W, 0.9); c.fillRect(x - W * 0.08, 0, W * 0.16, H); c.restore(); } },
  particle: { name: 'Particle Transition', f: (c, cur, nxt, p, W, H) => { maskDraw(c, nxt, () => blobsPath(c, W, H, p, 40, 11)); sparkleBurst(c, W, H, p); } },
  floral: { name: 'Floral Reveal', f: (c, cur, nxt, p, W, H) => { maskDraw(c, nxt, () => blobsPath(c, W, H, p, 22, 21, 'petal')); } },
  curtain: { name: 'Curtain Opening', f: (c, cur, nxt, p, W, H) => { const e = easeInOut(p), d = (W / 2) * e; c.drawImage(nxt, 0, 0); c.drawImage(cur, 0, 0, W / 2, H, -d, 0, W / 2, H); c.drawImage(cur, W / 2, 0, W / 2, H, W / 2 + d, 0, W / 2, H); } },
  palace_door: { name: 'Palace Door Opening', f: (c, cur, nxt, p, W, H) => { const e = easeInOut(p), sx = Math.max(0.001, 1 - e); c.drawImage(nxt, 0, 0); c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.sin(e * Math.PI) * 0.6; filmGlow(c, W / 2, H * 0.45, W * 0.6, 0.9); c.restore(); c.drawImage(cur, 0, 0, W / 2, H, 0, 0, (W / 2) * sx, H); c.drawImage(cur, W / 2, 0, W / 2, H, W - (W / 2) * sx, 0, (W / 2) * sx, H); c.fillStyle = `rgba(0,0,0,${0.4 * e})`; c.fillRect(0, 0, (W / 2) * sx, H); c.fillRect(W - (W / 2) * sx, 0, (W / 2) * sx, H); } },
  mask_reveal: { name: 'Elegant Mask Reveal', f: (c, cur, nxt, p, W, H) => { const e = easeInOut(p); maskDraw(c, nxt, () => c.rect(0, H * (1 - e), W, H * e)); } },
  radial_light: { name: 'Radial Light Reveal', f: (c, cur, nxt, p, W, H) => { const r = Math.hypot(W, H) * 0.55 * easeInOut(p); maskDraw(c, nxt, () => c.arc(W / 2, H / 2, Math.max(1, r), 0, Math.PI * 2)); c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = `rgba(255,226,170,${0.8 * Math.sin(p * Math.PI)})`; c.lineWidth = W * 0.03; c.filter = `blur(${Math.round(W * 0.012)}px)`; c.beginPath(); c.arc(W / 2, H / 2, Math.max(1, r), 0, Math.PI * 2); c.stroke(); c.restore(); } },
  blur: { name: 'Blur Transition', f: (c, cur, nxt, p, W, H) => { c.clearRect(0, 0, W, H); c.filter = `blur(${Math.round(W * 0.02 * Math.sin(p * Math.PI))}px)`; c.drawImage(cur, 0, 0); c.globalAlpha = easeInOut(p); c.drawImage(nxt, 0, 0); c.filter = 'none'; } },
  lens_flare: { name: 'Lens Flare Transition', f: (c, cur, nxt, p, W, H) => { c.globalAlpha = easeInOut(p); c.drawImage(nxt, 0, 0); c.globalAlpha = 1; const x = W * (-0.2 + 1.4 * p); filmGlow(c, x, H * 0.3, W * 0.5, 0.8 * Math.sin(p * Math.PI), '255,236,200'); filmGlow(c, W - x, H * 0.7, W * 0.12, 0.4 * Math.sin(p * Math.PI), '180,220,255'); } },
  smoke: { name: 'Smoke Transition', f: (c, cur, nxt, p, W, H) => { const spr = pSprite('fog', 256, softDisc('235,232,240', 0.15)); maskDraw(c, nxt, () => blobsPath(c, W, H, p, 26, 31)); c.save(); c.globalAlpha = 0.5 * Math.sin(p * Math.PI); for (let i = 0; i < 12; i++) { const s = W * (0.5 + pHash(i, 3) * 0.6); c.drawImage(spr, W * pHash(i, 1) - s / 2 + p * W * 0.1, H * pHash(i, 2) - s / 2, s, s); } c.restore(); } },
  gold_dust: { name: 'Gold Dust Transition', f: (c, cur, nxt, p, W, H) => { c.globalAlpha = easeInOut(p); c.drawImage(nxt, 0, 0); c.globalAlpha = 1; sparkleBurst(c, W, H, p, '255,214,140', 160); } },
  zoom_through: { name: 'Zoom Through', f: (c, cur, nxt, p, W, H) => { const e = easeInOut(p); c.clearRect(0, 0, W, H); const z1 = 1 + 0.35 * e, z2 = 1.25 - 0.25 * e; c.save(); c.translate(W / 2, H / 2); c.scale(z1, z1); c.translate(-W / 2, -H / 2); c.globalAlpha = 1 - e; c.drawImage(cur, 0, 0); c.restore(); c.save(); c.translate(W / 2, H / 2); c.scale(z2, z2); c.translate(-W / 2, -H / 2); c.globalAlpha = e; c.drawImage(nxt, 0, 0); c.restore(); } },
  flip3d: { name: '3D Flip Transition', f: (c, cur, nxt, p, W, H) => { const e = easeInOut(p), img = e < 0.5 ? cur : nxt, k = Math.max(0.06, Math.abs(Math.cos(e * Math.PI))); c.clearRect(0, 0, W, H); c.save(); c.filter = `blur(${Math.round(W * 0.02)}px) brightness(0.55)`; c.drawImage(e < 0.5 ? nxt : cur, 0, 0); c.restore(); c.save(); c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = W * 0.04; c.drawImage(img, (W * (1 - k)) / 2, H * 0.03 * (1 - k), W * k, H * (1 - 0.06 * (1 - k))); c.restore(); } },
  circle: { name: 'Circular Reveal', f: (c, cur, nxt, p, W, H) => { maskDraw(c, nxt, () => c.arc(W / 2, H / 2, Math.max(1, Math.hypot(W, H) * 0.52 * easeInOut(p)), 0, Math.PI * 2)); } },
  page_turn: { name: 'Elegant Page Turn', f: (c, cur, nxt, p, W, H) => { const e = easeInOut(p), x = W * (1.3 - 1.6 * e); maskDraw(c, nxt, () => { c.moveTo(x, 0); c.lineTo(W * 2, 0); c.lineTo(W * 2, H); c.lineTo(x - W * 0.3, H); c.closePath(); }); c.save(); const g = c.createLinearGradient(x - W * 0.15, 0, x + W * 0.05, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.8, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0.2)'); c.fillStyle = g; c.beginPath(); c.moveTo(x - W * 0.15, 0); c.lineTo(x + W * 0.05, 0); c.lineTo(x - W * 0.25, H); c.lineTo(x - W * 0.45, H); c.fill(); c.restore(); } },
  fabric: { name: 'Fabric Reveal', f: (c, cur, nxt, p, W, H) => { const e = easeInOut(p); maskDraw(c, nxt, () => { c.moveTo(0, 0); for (let i = 0; i <= 30; i++) { const y = (H * i) / 30; c.lineTo(W * 1.2 * e - W * 0.1 + Math.sin(i * 0.7 + p * 6) * W * 0.04, y); } c.lineTo(0, H); c.closePath(); }); } },
  light_sweep: { name: 'Light Sweep', f: (c, cur, nxt, p, W, H) => { const x = -W * 0.3 + W * 1.6 * easeInOut(p); maskDraw(c, nxt, () => c.rect(0, 0, x, H)); c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = glowEdge(c, x - W * 0.3, 0, x + W * 0.3, 0, W, 0.95); c.fillRect(x - W * 0.3, 0, W * 0.6, H); c.restore(); } },
  bokeh: { name: 'Bokeh Transition', f: (c, cur, nxt, p, W, H) => { maskDraw(c, nxt, () => blobsPath(c, W, H, p, 34, 41)); const spr = pSprite('bokeh', 128, bokehShape('255,214,160')); c.save(); c.globalAlpha = Math.sin(p * Math.PI); for (let i = 0; i < 18; i++) { const s = W * (0.08 + pHash(i, 9) * 0.14); c.drawImage(spr, W * pHash(i, 7) - s / 2, H * pHash(i, 8) - s / 2, s, s); } c.restore(); } },
  arch: { name: 'Architectural Reveal', f: (c, cur, nxt, p, W, H) => { const e = easeInOut(p); maskDraw(c, nxt, () => mughalArchPath(c, W / 2, H * 1.05, W * 1.6 * e + 2, H * 1.3 * e + 2)); } },
  petal_wipe: { name: 'Flower Petal Wipe', f: (c, cur, nxt, p, W, H) => { const x = W * 1.2 * easeInOut(p) - W * 0.1; maskDraw(c, nxt, () => c.rect(0, 0, x, H)); const spr = pSprite('rose', 64, petalShape('#E8798D', '#8E1F38')); for (let i = 0; i < 26; i++) { const s = W * (0.03 + pHash(i, 4) * 0.04), y = H * pHash(i, 5), xx = x + (pHash(i, 6) - 0.5) * W * 0.1; c.save(); c.translate(xx, y); c.rotate(i + p * 4); c.drawImage(spr, -s / 2, -s / 2, s, s); c.restore(); } } },
  frame: { name: 'Ornamental Frame Reveal', f: (c, cur, nxt, p, W, H) => { const e = easeInOut(p), w = W * 1.1 * e, h = H * 1.1 * e; maskDraw(c, nxt, () => c.roundRect((W - w) / 2, (H - h) / 2, Math.max(1, w), Math.max(1, h), W * 0.05)); c.save(); c.strokeStyle = `rgba(232,196,106,${Math.sin(p * Math.PI)})`; c.lineWidth = W * 0.008; c.beginPath(); c.roundRect((W - w) / 2, (H - h) / 2, Math.max(1, w), Math.max(1, h), W * 0.05); c.stroke(); c.restore(); } },
  soft_focus: { name: 'Soft Focus Transition', f: (c, cur, nxt, p, W, H) => { const b = Math.round(W * 0.012 * Math.sin(p * Math.PI)); c.clearRect(0, 0, W, H); c.filter = `blur(${b}px)`; c.globalAlpha = 1; c.drawImage(cur, 0, 0); c.globalAlpha = easeInOut(p); c.drawImage(nxt, 0, 0); c.filter = 'none'; } },
  gradient_wipe: { name: 'Gradient Wipe', f: (c, cur, nxt, p, W, H) => { const L = tcanvas('gw', W, H), x = L.getContext('2d'); x.clearRect(0, 0, W, H); x.drawImage(nxt, 0, 0); x.globalCompositeOperation = 'destination-in'; const y = H * (1.4 * easeInOut(p) - 0.2); const g = x.createLinearGradient(0, y - H * 0.2, 0, y + H * 0.2); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; c.drawImage(L, 0, 0); } },
  silhouette: { name: 'Silhouette Reveal', f: (c, cur, nxt, p, W, H) => { c.fillStyle = `rgba(12,8,10,${0.6 * Math.sin(Math.min(1, p * 1.6) * Math.PI / 2)})`; c.fillRect(0, 0, W, H); c.globalAlpha = clamp((p - 0.35) / 0.65, 0, 1); c.drawImage(nxt, 0, 0); } },
  shadow_reveal: { name: 'Shadow Reveal', f: (c, cur, nxt, p, W, H) => { const x = W * 1.4 * easeInOut(p) - W * 0.2; maskDraw(c, nxt, () => c.rect(0, 0, x, H)); const g = c.createLinearGradient(x - W * 0.25, 0, x + W * 0.05, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.85, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - W * 0.25, 0, W * 0.3, H); } },
  iris: { name: 'Iris Reveal', f: (c, cur, nxt, p, W, H) => { const R = Math.hypot(W, H) * 0.55, e = easeInOut(p); c.clearRect(0, 0, W, H); c.save(); c.filter = `brightness(${(0.45 + 0.55 * e).toFixed(2)})`; c.drawImage(nxt, 0, 0); c.restore(); const r = Math.max(1, R * (1 - e)); c.save(); c.beginPath(); c.arc(W / 2, H / 2, r, 0, Math.PI * 2); c.clip(); c.drawImage(cur, 0, 0); c.restore(); c.save(); c.strokeStyle = `rgba(232,196,106,${0.8 * Math.sin(p * Math.PI)})`; c.lineWidth = W * 0.006; c.beginPath(); c.arc(W / 2, H / 2, r, 0, Math.PI * 2); c.stroke(); c.restore(); } },
  gold_particle_dissolve: { name: 'Golden Particle Dissolve', f: (c, cur, nxt, p, W, H) => { maskDraw(c, nxt, () => { const n = 16, cw = W / n, ch = H / Math.round(n * H / W); for (let i = 0; i < n; i++) for (let j = 0; j < Math.round(n * H / W); j++) if (pHash(i * 97 + j, 3) < p) c.rect(i * cw, j * ch, cw + 1, ch + 1); }); sparkleBurst(c, W, H, p, '255,214,140', 120); } },
  push: { name: 'Cinematic Push', f: (c, cur, nxt, p, W, H) => { const e = easeInOut(p); c.clearRect(0, 0, W, H); c.drawImage(cur, 0, -H * e); c.drawImage(nxt, 0, H * (1 - e)); } },
  premium_fade: { name: 'Premium Fade', f: (c, cur, nxt, p, W, H) => { const a = Math.sin(p * Math.PI) * 0.85; if (p > 0.5) c.drawImage(nxt, 0, 0); c.fillStyle = `rgba(252,244,228,${a})`; c.fillRect(0, 0, W, H); } },
  bloom: { name: 'Warm Bloom', f: (c, cur, nxt, p, W, H) => { if (p > 0.5) c.drawImage(nxt, 0, 0); c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.sin(p * Math.PI); const g = c.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H / 2, H * 0.75); g.addColorStop(0, 'rgba(255,236,190,1)'); g.addColorStop(1, 'rgba(200,140,70,0.6)'); c.fillStyle = g; c.fillRect(0, 0, W, H); c.restore(); } },
};

/** Seconds a page's own transition takes at its end (0 for the last page or none). */
function transitionDur(sub, final) { const tr = sub?.transition; return !final && tr && TRANSITIONS[tr.id] ? clamp(+tr.dur || 1.1, 0.4, 3) : 0; }

/** Applies a page's transition into the next page (called by drawFrame in the last part of a page). */
function drawTransition(c, plan, sc, nx, u, scale) {
  const tr = sc.sub.transition; const d = tr && TRANSITIONS[tr.id]; if (!d || !nx) return false;
  const dur = clamp(+tr.dur || 1.1, 0.4, 3), start = sc.dur - dur; if (u < start) return false;
  const p = clamp((u - start) / dur, 0, 1), cv = c.canvas, W = cv.width, H = cv.height;
  const cur = tcanvas('cur', W, H), nxt = tcanvas('nxt', W, H);
  const cx = cur.getContext('2d'); cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, W, H); cx.drawImage(cv, 0, 0);
  // the next page's picture, before its words. With `lead` (set by buildProjectPlan) it already moves: its clock runs
  // from the start of the transition, so at the hand-over it is exactly where the page itself continues
  const pt = nx.lead ? clamp(u - start, 0, nx.lead) : 0;
  const moving = nx.lead || nx.sub.bg?.kind === 'video' || nx.sub.bg?.kind === 'film' || hasVideo(nx.sub);
  if (moving || TCV.nxtFor !== nx || TCV.nxtW !== W) {
    const nxc = nxt.getContext('2d'); nxc.setTransform(1, 0, 0, 1, 0, 0); nxc.clearRect(0, 0, W, H);
    // framed exactly as its own first frame will be (camera move, overall slow zoom, particles), so nothing jumps
    // when the transition hands over: before, the camera and the slow zoom switched on in one frame
    const still = nx.sub.motion === 'video', ck = cameraAt(nx.sub, pt), cp = cameraPresetAt(nx.sub, pt, nx.dur + (nx.lead || 0));
    const cam = ck || cp ? { z: (ck?.z ?? 1) * (cp?.z ?? 1), x: (ck?.x || 0) + (cp?.x || 0), y: (ck?.y || 0) + (cp?.y || 0), blur: cp?.blur || 0 } : null;
    const zoom = (still ? 1 : 1 + 0.035 * clamp(nx.start / plan.total, 0, 1)) * (cam?.z ?? 1);
    const { W: FW, H: FH } = FORMATS[plan.format], pal = scenePalette(nx.sub);
    renderScene(nxc, nx.sub, { scale, zoom, pan: cam ? [cam.x || 0, cam.y || 0] : null, camBlur: cam?.blur || 0, time: pt, dur: nx.dur + (nx.lead || 0), only: plan._only, anim: () => ({ a: 0 }), noObjects: false,
      under: still || (nx.sub.objects || []).length ? null : (cx) => particles(cx, plan, nx.start, pal.line || pal.accent || '#C9A45C', FW, FH) });
    TCV.nxtFor = nx; TCV.nxtW = W;
  }
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
  d.f(c, cur, nxt, p, W, H);
  c.restore();
  return true;
}

// ── presets: 50 combinations ──
// [id, name, motion style, typography set, particles [[kind, count?]], atmosphere [[kind, intensity]], camera, transition, tags]
const P_ = (id, name, style, treatment, parts, atmos, camera, transition, tags) => [id, { name, style, treatment, parts, atmos, camera, transition, tags }];
const PRESETS = Object.fromEntries([
  P_('royal_gold', 'Royal Gold', 'royal_nizami', 'royal_gold', [['gold_dust']], [['rays', 0.8], ['vignette', 0.6]], 'dolly_in', 'gold_wipe', 'royal'),
  P_('mughal_royal', 'Mughal Royal', 'mughal', 'royal_gold', [['gold_dust']], [['rays', 0.7], ['glow', 0.8]], 'push_in', 'palace_door', 'royal'),
  P_('pearl_elegance', 'Pearl Elegance', 'ivory_champagne', 'pearl_elegance', [['bokeh'], ['flower_petals', 8]], [['haze', 0.6]], 'zoom_in', 'premium_fade', 'classic'),
  P_('midnight_luxury', 'Midnight Luxury', 'modern_luxury', 'midnight_silver', [['stars']], [['vignette', 0.8], ['flare', 0.7]], 'zoom_in', 'light_sweep', 'modern'),
  P_('floral_romance', 'Floral Romance', 'minimal_floral', 'rose_romance', [['rose_petals']], [['dof', 0.7]], 'drift', 'floral', 'romantic'),
  P_('nizami_night', 'Nizami Night', 'royal_nizami', 'illuminated', [['fireflies'], ['gold_dust', 60]], [['glow', 0.8], ['vignette', 0.7]], 'parallax', 'radial_light', 'royal'),
  P_('emerald_jewel', 'Emerald Jewel', 'emerald_gold', 'royal_gold', [['gold_dust'], ['sparkles', 20]], [['rays', 0.6]], 'push_in', 'gold_particle_dissolve', 'royal'),
  P_('champagne_toast', 'Champagne Toast', 'ivory_champagne', 'pearl_elegance', [['champagne']], [['haze', 0.5]], 'tilt_up', 'gold_dust', 'classic'),
  P_('moonlit_nikah', 'Moonlit Nikah', 'nikah', 'illuminated', [['stars'], ['fireflies', 20]], [['glow', 0.6]], 'rise', 'iris', 'royal'),
  P_('garden_dawn', 'Garden at Dawn', 'minimal_floral', 'pearl_elegance', [['pollen'], ['flower_petals', 10]], [['rays', 0.6], ['haze', 0.5]], 'pan_right', 'soft_focus', 'romantic'),
  P_('crystal_ball', 'Crystal Ballroom', 'modern_luxury', 'crystal_modern', [['sparkles'], ['bokeh', 14]], [['flare', 0.6]], 'orbit', 'bokeh', 'modern'),
  P_('rose_gold_dream', 'Rose Gold Dream', 'ivory_champagne', 'rose_romance', [['bokeh'], ['rose_petals', 10]], [['dof', 0.6]], 'zoom_in', 'floral', 'romantic'),
  P_('marigold_festival', 'Marigold Festival', 'contemporary', 'royal_gold', [['confetti', 40]], [['glow', 0.7]], 'dolly_in', 'petal_wipe', 'festive'),
  P_('sangeet_lights', 'Sangeet Lights', 'contemporary', 'crystal_modern', [['bokeh'], ['magic']], [['gradient', 0.8]], 'drift', 'lens_flare', 'festive'),
  P_('mehndi_green', 'Mehndi Green', 'contemporary', 'royal_gold', [['pollen'], ['rose_petals', 8]], [['haze', 0.4]], 'pan_left', 'fabric', 'festive'),
  P_('haldi_sunshine', 'Haldi Sunshine', 'contemporary', 'royal_gold', [['flower_petals'], ['gold_dust', 60]], [['rays', 0.9]], 'tilt_down', 'light_sweep', 'festive'),
  P_('walima_evening', 'Walima Evening', 'ivory_champagne', 'pearl_elegance', [['bokeh'], ['fireflies', 16]], [['glow', 0.6], ['vignette', 0.5]], 'parallax', 'cross_dissolve', 'classic'),
  P_('palace_courtyard', 'Grand Palace Courtyard', 'mughal', 'royal_gold', [['gold_dust'], ['atmosphere']], [['fog', 0.6], ['rays', 0.7]], 'dolly_in', 'arch', 'royal'),
  P_('persian_garden', 'Persian Garden', 'minimal_floral', 'illuminated', [['pollen'], ['flower_petals', 12]], [['haze', 0.5], ['glow', 0.5]], 'pan_right', 'floral', 'royal'),
  P_('arabian_nights', 'Arabian Nights', 'nikah', 'illuminated', [['stars'], ['magic', 40]], [['vignette', 0.8], ['glow', 0.6]], 'orbit', 'smoke', 'royal'),
  P_('modern_minimal', 'Modern Minimalist Luxury', 'modern_luxury', 'midnight_silver', [], [['vignette', 0.4]], 'zoom_in', 'mask_reveal', 'modern'),
  P_('midnight_blue_gold', 'Midnight Blue & Gold', 'modern_luxury', 'royal_gold', [['stars'], ['gold_dust', 50]], [['flare', 0.6], ['vignette', 0.7]], 'push_in', 'gold_wipe', 'modern'),
  P_('burgundy_gold', 'Royal Burgundy & Gold', 'royal_nizami', 'royal_gold', [['gold_dust'], ['rose_petals', 8]], [['glow', 0.7], ['vignette', 0.7]], 'dolly_in', 'curtain', 'royal'),
  P_('pearl_crystal', 'Pearl & Crystal', 'ivory_champagne', 'crystal_modern', [['sparkles'], ['bokeh', 12]], [['haze', 0.4]], 'zoom_in', 'radial_light', 'classic'),
  P_('vintage_romance', 'Vintage Cinematic Romance', 'minimal_floral', 'rose_romance', [['atmosphere'], ['pollen', 40]], [['vignette', 0.9], ['shadows', 0.6]], 'drift', 'page_turn', 'vintage'),
  P_('editorial', 'Contemporary Editorial', 'modern_luxury', 'crystal_modern', [], [['gradient', 0.6]], 'pan_left', 'push', 'modern'),
  P_('enchanted_garden', 'Enchanted Garden', 'minimal_floral', 'pearl_elegance', [['fireflies'], ['magic', 30], ['flower_petals', 8]], [['fog', 0.5], ['glow', 0.6]], 'rise', 'floral', 'romantic'),
  P_('golden_hour', 'Golden Hour', 'royal_nizami', 'royal_gold', [['light_rays'], ['gold_dust', 60]], [['rays', 1], ['haze', 0.6]], 'pan_right', 'bloom', 'royal'),
  P_('silver_jubilee', 'Silver Jubilee', 'modern_luxury', 'midnight_silver', [['sparkles'], ['snow', 50]], [['vignette', 0.6]], 'zoom_out', 'circle', 'modern'),
  P_('snowfall', 'Winter Snowfall', 'ivory_champagne', 'pearl_elegance', [['snow']], [['fog', 0.4]], 'tilt_down', 'soft_focus', 'classic'),
  P_('confetti_party', 'Confetti Celebration', 'contemporary', 'crystal_modern', [['confetti']], [['gradient', 0.7]], 'push_in', 'zoom_through', 'festive'),
  P_('lantern_night', 'Lantern Night', 'emerald_gold', 'illuminated', [['fireflies'], ['orbs']], [['glow', 0.7], ['vignette', 0.6]], 'parallax', 'radial_light', 'royal'),
  P_('rose_garden', 'Rose Garden Walk', 'minimal_floral', 'rose_romance', [['rose_petals'], ['pollen', 30]], [['dof', 0.5]], 'pan_left', 'petal_wipe', 'romantic'),
  P_('ivory_arch', 'Ivory Arch', 'ivory_champagne', 'pearl_elegance', [['bokeh', 12]], [['rays', 0.5]], 'push_in', 'arch', 'classic'),
  P_('dua_moment', 'Dua Moment', 'nikah', 'pearl_elegance', [['stars', 30]], [['glow', 0.5]], 'zoom_in', 'premium_fade', 'classic'),
  P_('baraat_fireworks', 'Baraat Fireworks', 'contemporary', 'royal_gold', [['sparkles'], ['confetti', 30]], [['flare', 0.7]], 'dolly_in', 'lens_flare', 'festive'),
  P_('jasmine_breeze', 'Jasmine Breeze', 'minimal_floral', 'pearl_elegance', [['flower_petals'], ['atmosphere', 14]], [['haze', 0.4]], 'drift', 'smoke', 'romantic'),
  P_('velvet_night', 'Velvet Night', 'modern_luxury', 'royal_gold', [['bokeh'], ['gold_dust', 40]], [['vignette', 1], ['shadows', 0.5]], 'orbit', 'silhouette', 'modern'),
  P_('heritage_haveli', 'Heritage Haveli', 'mughal', 'illuminated', [['atmosphere'], ['gold_dust', 50]], [['shadows', 0.6], ['rays', 0.6]], 'pan_right', 'shadow_reveal', 'vintage'),
  P_('sufi_evening', 'Sufi Evening', 'nikah', 'illuminated', [['magic', 40], ['fireflies', 20]], [['glow', 0.7], ['fog', 0.4]], 'rise', 'smoke', 'royal'),
  P_('blush_minimal', 'Blush Minimal', 'minimal_floral', 'rose_romance', [], [['haze', 0.3]], 'zoom_in', 'gradient_wipe', 'modern'),
  P_('opal_dream', 'Opal Dream', 'ivory_champagne', 'crystal_modern', [['magic', 30], ['bokeh', 10]], [['gradient', 0.6]], 'parallax', 'blur', 'modern'),
  P_('kohinoor', 'Kohinoor Sparkle', 'royal_nizami', 'crystal_modern', [['sparkles'], ['gold_dust', 50]], [['flare', 0.8]], 'push_in', 'gold_particle_dissolve', 'royal'),
  P_('monsoon', 'Monsoon Romance', 'minimal_floral', 'pearl_elegance', [['atmosphere'], ['snow', 30]], [['fog', 0.6], ['vignette', 0.5]], 'tilt_down', 'fabric', 'romantic'),
  P_('cinema_classic', 'Classic Cinema', 'modern_luxury', 'midnight_silver', [['atmosphere', 10]], [['vignette', 1], ['flare', 0.5]], 'dolly_in', 'iris', 'vintage'),
  P_('saffron_temple', 'Saffron Glow', 'contemporary', 'royal_gold', [['light_rays'], ['flower_petals', 10]], [['rays', 0.8], ['glow', 0.6]], 'rise', 'bloom', 'festive'),
  P_('starlit_promise', 'Starlit Promise', 'nikah', 'midnight_silver', [['stars'], ['sparkles', 16]], [['vignette', 0.7]], 'orbit', 'circle', 'romantic'),
  P_('champagne_minimal', 'Champagne Minimal', 'ivory_champagne', 'pearl_elegance', [['champagne', 30]], [], 'zoom_out', 'mask_reveal', 'modern'),
  P_('frame_story', 'Framed Story', 'royal_nizami', 'royal_gold', [['gold_dust', 60]], [['vignette', 0.5]], 'zoom_in', 'frame', 'classic'),
  P_('flip_book', 'Memory Flip', 'contemporary', 'rose_romance', [['bokeh', 12]], [['gradient', 0.5]], 'drift', 'flip3d', 'modern'),
]);

/** Puts a preset on a page. intensity 0.3..1.6 scales particles, atmosphere and camera; duration = transition seconds. */
function applyPreset(page, id, { intensity = 1, duration = 1.2 } = {}) {
  const pr = PRESETS[id]; if (!pr) return page;
  const I = clamp(+intensity || 1, 0.3, 1.6);
  if (MOTION_STYLES[pr.style]) applyMotionStyle(page, pr.style);
  if (pr.treatment) applyTreatment(page, pr.treatment);
  page.particles = pr.parts.map(([kind, count]) => ({ kind, count: Math.round((count ?? PARTICLE_KINDS[kind].count) * I), opacity: Math.min(1, 0.6 + 0.4 * I) }));
  page.atmos = pr.atmos.map(([kind, k]) => ({ kind, intensity: Math.min(1.6, k * I) }));
  page.camera = { ...(page.camera || {}), preset: { id: pr.camera, intensity: I } };
  page.transition = { id: pr.transition, dur: clamp(+duration || 1.2, 0.4, 3) };
  page.preset = { id, intensity: I, duration };
  page.objects = (page.bg?.kind === 'video' || page.bg?.kind === 'film') ? [] : page.objects; // particles take over from the old page animations
  return page;
}
