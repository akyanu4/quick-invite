// ───────────────────────── ornaments for the Royal Indian collection ─────────────────────────
// All drawn in code (original artwork, sharp at any size). Palaces and arches are generic, not real buildings.

/** Metallic foil: a gradient that reads as gold leaf rather than flat yellow. */
O.foil = (c, x0, y0, x1, y1, base, k = 1) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  const hi = mix(base, '#FFF4D6', 0.5 * k), lo = mix(base, '#3A2608', 0.28 * k);
  g.addColorStop(0, lo); g.addColorStop(0.22, base); g.addColorStop(0.42, hi); g.addColorStop(0.58, base);
  g.addColorStop(0.8, lo); g.addColorStop(1, mix(base, '#FFF4D6', 0.25 * k));
  return g;
};

/** The same colour with no opacity: gradients fade to this so they never pass through grey. */
const clearOf = (col) => (col.startsWith('#') ? rgba(col, 0) : col.replace(/rgba?\(([^,]+),([^,]+),([^,)]+)(,[^)]*)?\)/, 'rgba($1,$2,$3,0)'));

/** Fine floating gold dust (seeded so every render matches). */
O.dust = (c, rect, color, n, seed, maxR = 2.2) => {
  const R = rng(seed);
  c.save();
  for (let i = 0; i < n; i++) {
    const x = rect.x + R() * rect.w, y = rect.y + R() * rect.h, r = 0.5 + R() * maxR;
    c.fillStyle = rgba(color, 0.25 + R() * 0.55); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  c.restore();
};

/** Onion dome with finial, standing on (cx, baseY). */
O.domePath = (c, cx, baseY, w, h) => {
  c.moveTo(cx - w / 2, baseY);
  c.bezierCurveTo(cx - w * 0.66, baseY - h * 0.42, cx - w * 0.22, baseY - h * 0.74, cx, baseY - h);
  c.bezierCurveTo(cx + w * 0.22, baseY - h * 0.74, cx + w * 0.66, baseY - h * 0.42, cx + w / 2, baseY);
  c.closePath();
};
O.finial = (c, cx, topY, s) => {
  c.beginPath(); c.rect(cx - s * 0.06, topY - s, s * 0.12, s); c.fill();
  c.beginPath(); c.arc(cx, topY - s * 0.45, s * 0.16, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(cx, topY - s * 1.45); c.lineTo(cx + s * 0.1, topY - s); c.lineTo(cx - s * 0.1, topY - s); c.closePath(); c.fill();
};

/** Chhatri: small domed pavilion on four slim pillars. */
O.chhatri = (c, cx, baseY, w, fill) => {
  c.save(); c.fillStyle = fill;
  const ph = w * 0.7, roofY = baseY - ph;
  c.fillRect(cx - w * 0.55, baseY - w * 0.08, w * 1.1, w * 0.08);
  for (const px of [-0.42, -0.14, 0.14, 0.42]) c.fillRect(cx + px * w - w * 0.035, roofY, w * 0.07, ph);
  c.fillRect(cx - w * 0.6, roofY - w * 0.08, w * 1.2, w * 0.1);
  c.beginPath(); O.domePath(c, cx, roofY - w * 0.08, w * 0.9, w * 0.62); c.fill();
  O.finial(c, cx, roofY - w * 0.08 - w * 0.62, w * 0.28);
  c.restore();
};

/** Pointed arch window path (for cut-outs). */
O.pointedPath = (c, x, y, w, h) => {
  const sy = y + w * 0.62;
  c.moveTo(x, y + h); c.lineTo(x, sy);
  c.quadraticCurveTo(x, y + w * 0.12, x + w / 2, y);
  c.quadraticCurveTo(x + w, y + w * 0.12, x + w, sy);
  c.lineTo(x + w, y + h); c.closePath();
};

/**
 * Generic Rajput-Mughal palace facade silhouette centred on cx, standing on baseY.
 * fill: colour or gradient; win: window glow colour (null = no windows).
 */
O.palace = (c, cx, baseY, w, h, fill, win) => {
  c.save(); c.fillStyle = fill;
  const u = w / 100;
  // plinth and terraces
  c.fillRect(cx - 50 * u, baseY - 6 * u, 100 * u, 6 * u);
  c.fillRect(cx - 46 * u, baseY - 26 * u, 92 * u, 20 * u);
  // side wings and central block
  c.fillRect(cx - 44 * u, baseY - 44 * u, 26 * u, 20 * u);
  c.fillRect(cx + 18 * u, baseY - 44 * u, 26 * u, 20 * u);
  c.fillRect(cx - 18 * u, baseY - 58 * u, 36 * u, 34 * u);
  // parapets
  for (const [x0, x1, yy] of [[-45, -17, 44], [17, 45, 44], [-19, 19, 58]]) c.fillRect(cx + x0 * u, baseY - yy * u - 2 * u, (x1 - x0) * u, 2.4 * u);
  // domes
  c.beginPath(); O.domePath(c, cx, baseY - 60 * u, 22 * u, 24 * u); c.fill();
  O.finial(c, cx, baseY - 84 * u, 7 * u);
  for (const s of [-1, 1]) {
    c.beginPath(); O.domePath(c, cx + s * 31 * u, baseY - 46 * u, 12 * u, 12 * u); c.fill();
    O.finial(c, cx + s * 31 * u, baseY - 58 * u, 4 * u);
  }
  c.restore();
  for (const s of [-1, 1]) { O.chhatri(c, cx + s * 41 * u, baseY - 46 * u, 6 * u, fill); O.chhatri(c, cx + s * 21 * u, baseY - 60 * u, 5 * u, fill); }
  // tall corner towers
  c.save(); c.fillStyle = fill;
  for (const s of [-1, 1]) {
    c.fillRect(cx + s * 48 * u - 2 * u, baseY - 52 * u, 4 * u, 46 * u);
    c.beginPath(); O.domePath(c, cx + s * 48 * u, baseY - 52 * u, 5.4 * u, 6 * u); c.fill();
  }
  c.restore();
  if (win) {
    c.save(); c.fillStyle = win;
    const row = (y0, hh, xs, ww) => { for (const x of xs) { c.beginPath(); O.pointedPath(c, cx + x * u - ww * u / 2, baseY - y0 * u, ww * u, hh * u); c.fill(); } };
    row(22, 12, [-40, -32, -24, -8, 8, 24, 32, 40], 4.2);
    row(40, 10, [-38, -31, -24, 24, 31, 38], 3.4);
    row(53, 18, [-10, 10], 5); row(55, 22, [0], 8);
    c.restore();
  }
};

/** Multifoil (cusped) Mughal arch outline: sides from the bottom, scalloped pointed top. y is the apex. */
O.cuspedArchPath = (c, x, y, w, h, lobes = 6) => {
  const rho = w * 0.65, rise = Math.sqrt(rho * rho - (rho - w / 2) ** 2), sy = y + rise;
  const lc = { x: x + rho, y: sy }, a0 = Math.PI, a1 = Math.atan2(y - sy, x + w / 2 - lc.x) + Math.PI * 2;
  const pts = [];
  for (let i = 0; i <= lobes; i++) { const a = a0 + ((a1 - a0) * i) / lobes; pts.push([lc.x + rho * Math.cos(a), lc.y + rho * Math.sin(a)]); }
  const cx = x + w / 2, mid = { x: cx, y: sy + rise * 0.2 };
  const bulge = (p, q) => { // control point pushed away from the arch centre: lobes bulge outward
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, dx = mx - mid.x, dy = my - mid.y, d = Math.hypot(dx, dy) || 1, k = Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.55;
    return [mx + (dx / d) * k, my + (dy / d) * k];
  };
  c.beginPath(); c.moveTo(x, y + h); c.lineTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < lobes; i++) { const q = bulge(pts[i], pts[i + 1]); c.quadraticCurveTo(q[0], q[1], pts[i + 1][0], pts[i + 1][1]); }
  const rp = pts.map(([px, py]) => [2 * cx - px, py]).reverse();
  for (let i = 0; i < lobes; i++) { const q = bulge(rp[i], rp[i + 1]); c.quadraticCurveTo(q[0], q[1], rp[i + 1][0], rp[i + 1][1]); }
  c.lineTo(x + w, y + h);
  return { springY: sy };
};

/** Layered medallion (petal rings, star and dotted halo). */
O.medallion = (c, cx, cy, r, color, lw = 1.6) => {
  c.save(); c.strokeStyle = color; c.fillStyle = color; c.lineWidth = lw; c.translate(cx, cy);
  for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r, r * 0.022, 0, Math.PI * 2); c.fill(); }
  c.beginPath(); c.arc(0, 0, r * 0.92, 0, Math.PI * 2); c.stroke();
  for (let i = 0; i < 16; i++) {
    c.save(); c.rotate((i / 16) * Math.PI * 2); c.beginPath();
    c.moveTo(0, -r * 0.5); c.quadraticCurveTo(r * 0.13, -r * 0.7, 0, -r * 0.88); c.quadraticCurveTo(-r * 0.13, -r * 0.7, 0, -r * 0.5); c.stroke(); c.restore();
  }
  c.beginPath(); c.arc(0, 0, r * 0.48, 0, Math.PI * 2); c.stroke();
  for (let i = 0; i < 8; i++) {
    c.save(); c.rotate((i / 8) * Math.PI * 2 + Math.PI / 8); c.beginPath();
    c.moveTo(0, 0); c.quadraticCurveTo(r * 0.16, -r * 0.22, 0, -r * 0.44); c.quadraticCurveTo(-r * 0.16, -r * 0.22, 0, 0); c.stroke(); c.restore();
  }
  O.star8(c, 0, 0, r * 0.16, color, true);
  c.restore();
};

/** Hanging chandelier (jhoomar) from topY, total height h. */
O.jhoomar = (c, cx, topY, h, color, glow) => {
  c.save();
  if (glow) { const g = c.createRadialGradient(cx, topY + h * 0.62, 0, cx, topY + h * 0.62, h * 0.9); g.addColorStop(0, glow); g.addColorStop(1, clearOf(glow)); c.fillStyle = g; c.fillRect(cx - h, topY, h * 2, h * 1.6); }
  c.strokeStyle = color; c.fillStyle = color; c.lineWidth = Math.max(1, h * 0.006);
  const chainEnd = topY + h * 0.3;
  c.beginPath(); c.moveTo(cx, topY); c.lineTo(cx, chainEnd); c.stroke();
  for (let y = topY + h * 0.03; y < chainEnd; y += h * 0.035) { c.beginPath(); c.ellipse(cx, y, h * 0.006, h * 0.012, 0, 0, Math.PI * 2); c.stroke(); }
  const tiers = [[0.36, 0.16, 10], [0.5, 0.24, 14], [0.64, 0.3, 18]];
  // crown
  c.beginPath(); c.ellipse(cx, chainEnd, h * 0.06, h * 0.015, 0, 0, Math.PI * 2); c.stroke();
  for (const [ty, rw, n] of tiers) {
    const y = topY + h * ty;
    c.beginPath(); c.moveTo(cx, chainEnd); c.lineTo(cx - h * rw, y); c.moveTo(cx, chainEnd); c.lineTo(cx + h * rw, y); c.stroke();
    c.beginPath(); c.ellipse(cx, y, h * rw, h * rw * 0.18, 0, 0, Math.PI * 2); c.stroke();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, px = cx + Math.cos(a) * h * rw, py = y + Math.sin(a) * h * rw * 0.18;
      const len = h * (0.05 + 0.03 * Math.abs(Math.sin(a)));
      c.globalAlpha = Math.sin(a) > 0 ? 1 : 0.55;
      c.beginPath(); c.moveTo(px, py); c.lineTo(px, py + len * 0.6); c.stroke();
      c.beginPath(); c.moveTo(px, py + len * 0.6); c.quadraticCurveTo(px + h * 0.012, py + len * 0.85, px, py + len); c.quadraticCurveTo(px - h * 0.012, py + len * 0.85, px, py + len * 0.6); c.fill();
    }
    c.globalAlpha = 1;
  }
  // central drop
  const dy = topY + h * 0.64;
  c.beginPath(); c.moveTo(cx, dy); c.lineTo(cx, dy + h * 0.18); c.stroke();
  for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(cx, dy + h * (0.05 + i * 0.045), h * (0.012 - i * 0.002), 0, Math.PI * 2); c.fill(); }
  c.beginPath(); c.moveTo(cx, dy + h * 0.2); c.quadraticCurveTo(cx + h * 0.03, dy + h * 0.27, cx, dy + h * 0.33); c.quadraticCurveTo(cx - h * 0.03, dy + h * 0.27, cx, dy + h * 0.2); c.fill();
  c.restore();
};

/** Peacock feather: shaft from (x, y) at angle ang (radians, 0 = up), length len. */
O.feather = (c, x, y, len, ang, col) => {
  c.save(); c.translate(x, y); c.rotate(ang); c.lineCap = 'round';
  const eyeY = -len * 0.86;
  // barbs
  for (let i = 6; i < 60; i++) {
    const t = i / 60, sy = -len * t, spread = len * 0.2 * Math.sin(Math.PI * Math.min(1, t * 1.05)) * (0.55 + 0.45 * t);
    c.strokeStyle = rgba(i % 3 ? col.barb : col.barb2 || col.barb, 0.5 + 0.35 * t); c.lineWidth = Math.max(0.8, len * 0.0035);
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, sy); c.quadraticCurveTo(s * spread * 0.55, sy - len * 0.03, s * spread, sy - len * 0.085); c.stroke(); }
  }
  // shaft
  c.strokeStyle = col.shaft; c.lineWidth = Math.max(1, len * 0.007);
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(len * 0.015, -len * 0.5, 0, eyeY); c.stroke();
  // eye
  const e = (rx, ry, fill, oy = 0) => { c.fillStyle = fill; c.beginPath(); c.ellipse(0, eyeY + oy, rx, ry, 0, 0, Math.PI * 2); c.fill(); };
  e(len * 0.12, len * 0.15, col.eye1);
  e(len * 0.085, len * 0.11, col.eye2, len * 0.012);
  e(len * 0.058, len * 0.074, col.eye3, len * 0.02);
  c.fillStyle = col.eye4 || col.eye3; c.beginPath();
  const hy = eyeY + len * 0.03;
  c.moveTo(0, hy + len * 0.035); c.bezierCurveTo(len * 0.05, hy, len * 0.03, hy - len * 0.05, 0, hy - len * 0.025);
  c.bezierCurveTo(-len * 0.03, hy - len * 0.05, -len * 0.05, hy, 0, hy + len * 0.035); c.fill();
  c.restore();
};

/** One marigold bloom: ruffled petal rings. */
O.marigold = (c, x, y, r, col, dark, seed = 1) => {
  const R = rng(seed);
  c.save(); c.translate(x, y);
  for (let ring = 0; ring < 3; ring++) {
    const rr = r * (1 - ring * 0.28), n = 14 - ring * 3;
    c.fillStyle = ring % 2 ? col : mix(col, dark, 0.35);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + R() * 0.3 + ring;
      c.beginPath(); c.ellipse(Math.cos(a) * rr * 0.55, Math.sin(a) * rr * 0.55, rr * 0.42, rr * 0.3, a, 0, Math.PI * 2); c.fill();
    }
  }
  c.fillStyle = mix(dark, '#000000', 0.2); c.beginPath(); c.arc(0, 0, r * 0.14, 0, Math.PI * 2); c.fill();
  c.restore();
};

/** A string of marigolds hanging from (x, y), length len; every few blooms a small leaf pair. */
O.garland = (c, x, y, len, r, col, dark, leaf, seed = 3) => {
  c.save(); c.strokeStyle = rgba(dark, 0.6); c.lineWidth = Math.max(1, r * 0.08);
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + len); c.stroke();
  let i = 0;
  for (let yy = y + r; yy < y + len - r * 0.5; yy += r * 1.55) {
    if (i % 5 === 4 && leaf) { O.leaf(c, x, yy, r * 1.4, Math.PI * 0.85, leaf); O.leaf(c, x, yy, r * 1.4, Math.PI * 0.15, leaf); }
    else O.marigold(c, x, yy, r, i % 3 === 1 ? mix(col, '#FFD34D', 0.5) : col, dark, seed + i);
    i++;
  }
  // tassel bloom
  O.marigold(c, x, y + len, r * 1.25, col, dark, seed + 99);
  c.restore();
};

/** Swag of marigolds between two points, sagging by sag. */
O.swag = (c, x0, x1, y, sag, r, col, dark, seed = 5) => {
  const n = Math.max(4, Math.round(Math.abs(x1 - x0) / (r * 1.45)));
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = x0 + (x1 - x0) * t, yy = y + sag * 4 * t * (1 - t);
    O.marigold(c, x, yy, r, i % 3 === 1 ? mix(col, '#FFD34D', 0.5) : col, dark, seed + i);
  }
};

/** Cypress tree (Mughal garden), flame shaped. */
O.cypress = (c, x, baseY, h, w, col, line) => {
  c.save(); c.fillStyle = col;
  c.beginPath(); c.moveTo(x, baseY - h);
  c.bezierCurveTo(x + w * 0.55, baseY - h * 0.7, x + w * 0.6, baseY - h * 0.25, x + w * 0.12, baseY - h * 0.04);
  c.lineTo(x - w * 0.12, baseY - h * 0.04);
  c.bezierCurveTo(x - w * 0.6, baseY - h * 0.25, x - w * 0.55, baseY - h * 0.7, x, baseY - h); c.fill();
  c.fillRect(x - w * 0.05, baseY - h * 0.05, w * 0.1, h * 0.05);
  if (line) {
    c.strokeStyle = line; c.lineWidth = Math.max(1, w * 0.02);
    for (let i = 1; i < 9; i++) { const yy = baseY - h * (i / 10), ww = w * 0.42 * Math.sin(Math.PI * (i / 10)) ; c.beginPath(); c.moveTo(x - ww * 0.5, yy + h * 0.02); c.quadraticCurveTo(x, yy - h * 0.02, x + ww * 0.5, yy + h * 0.02); c.stroke(); }
  }
  c.restore();
};

/** Stylised Mughal flowering plant (as in palace inlay): stem, paired leaves, cup bloom, two buds. */
O.mughalPlant = (c, x, baseY, h, stem, bloom, seed = 1) => {
  c.save(); c.strokeStyle = stem; c.fillStyle = stem; c.lineWidth = Math.max(1.2, h * 0.012); c.lineCap = 'round';
  c.beginPath(); c.moveTo(x, baseY); c.quadraticCurveTo(x + h * 0.03, baseY - h * 0.5, x, baseY - h * 0.78); c.stroke();
  for (const [t, len] of [[0.12, 0.26], [0.3, 0.22], [0.48, 0.17]]) {
    O.leaf(c, x, baseY - h * t, h * len, -Math.PI * 0.82, stem); O.leaf(c, x, baseY - h * t, h * len, -Math.PI * 0.18, stem);
  }
  for (const s of [-1, 1]) {
    c.beginPath(); c.moveTo(x, baseY - h * 0.55); c.quadraticCurveTo(x + s * h * 0.14, baseY - h * 0.62, x + s * h * 0.17, baseY - h * 0.72); c.stroke();
    c.fillStyle = bloom; c.beginPath(); c.ellipse(x + s * h * 0.17, baseY - h * 0.75, h * 0.03, h * 0.05, s * 0.3, 0, Math.PI * 2); c.fill();
  }
  // cup bloom (tulip-like)
  const by = baseY - h * 0.8;
  c.fillStyle = bloom;
  c.beginPath(); c.moveTo(x, by + h * 0.02);
  c.bezierCurveTo(x - h * 0.16, by - h * 0.02, x - h * 0.13, by - h * 0.16, x - h * 0.07, by - h * 0.2);
  c.quadraticCurveTo(x - h * 0.04, by - h * 0.1, x, by - h * 0.2);
  c.quadraticCurveTo(x + h * 0.04, by - h * 0.1, x + h * 0.07, by - h * 0.2);
  c.bezierCurveTo(x + h * 0.13, by - h * 0.16, x + h * 0.16, by - h * 0.02, x, by + h * 0.02); c.fill();
  c.fillStyle = mix(bloom, '#000000', 0.25);
  c.beginPath(); c.ellipse(x, by - h * 0.06, h * 0.022, h * 0.07, 0, 0, Math.PI * 2); c.fill();
  c.restore();
};

/** Damask wallpaper: symmetric fleur motifs on offset rows. */
O.damask = (c, rect, cell, color) => {
  c.save(); c.beginPath(); c.rect(rect.x, rect.y, rect.w, rect.h); c.clip(); c.fillStyle = color; c.strokeStyle = color; c.lineWidth = Math.max(1, cell * 0.012);
  let row = 0;
  for (let y = rect.y - cell; y < rect.y + rect.h + cell; y += cell * 0.75, row++) {
    for (let x = rect.x - cell + (row % 2 ? cell / 2 : 0); x < rect.x + rect.w + cell; x += cell) {
      c.save(); c.translate(x, y);
      for (const s of [-1, 1]) {
        c.beginPath(); c.moveTo(0, cell * 0.28);
        c.bezierCurveTo(s * cell * 0.3, cell * 0.2, s * cell * 0.3, -cell * 0.12, s * cell * 0.1, -cell * 0.08);
        c.bezierCurveTo(s * cell * 0.02, -cell * 0.05, s * cell * 0.06, cell * 0.06, s * cell * 0.14, cell * 0.04); c.stroke();
        O.leaf(c, 0, -cell * 0.06, cell * 0.2, -Math.PI / 2 + s * 0.5, color);
      }
      c.beginPath(); c.moveTo(0, -cell * 0.32); c.lineTo(cell * 0.05, -cell * 0.22); c.lineTo(0, -cell * 0.12); c.lineTo(-cell * 0.05, -cell * 0.22); c.closePath(); c.fill();
      c.beginPath(); c.arc(0, cell * 0.32, cell * 0.035, 0, Math.PI * 2); c.fill();
      c.restore();
    }
  }
  c.restore();
};

/** Twisted rope line between two points (for gold rope borders). */
O.rope = (c, x0, y0, x1, y1, color, thick) => {
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.floor(len / (thick * 0.9)), ux = (x1 - x0) / len, uy = (y1 - y0) / len;
  c.save(); c.strokeStyle = color; c.lineWidth = Math.max(1, thick * 0.32); c.lineCap = 'round';
  for (let i = 0; i <= n; i++) {
    const px = x0 + ux * i * thick * 0.9, py = y0 + uy * i * thick * 0.9;
    c.beginPath(); c.moveTo(px - uy * thick * 0.5 - ux * thick * 0.3, py + ux * thick * 0.5 - uy * thick * 0.3);
    c.lineTo(px + uy * thick * 0.5 + ux * thick * 0.3, py - ux * thick * 0.5 + uy * thick * 0.3); c.stroke();
  }
  c.restore();
};
O.ropeRect = (c, x, y, w, h, color, thick) => {
  O.rope(c, x, y, x + w, y, color, thick); O.rope(c, x + w, y, x + w, y + h, color, thick);
  O.rope(c, x + w, y + h, x, y + h, color, thick); O.rope(c, x, y + h, x, y, color, thick);
};

/** Horizontal filigree band of S-scrolls. */
O.filigree = (c, x, y, w, h, color, lw = 1.4) => {
  c.save(); c.strokeStyle = color; c.fillStyle = color; c.lineWidth = lw; c.lineCap = 'round';
  const step = h * 1.6, n = Math.floor(w / step), x0 = x + (w - n * step) / 2;
  for (let i = 0; i < n; i++) {
    const cx = x0 + i * step + step / 2, s = i % 2 ? 1 : -1;
    c.beginPath(); c.moveTo(cx - step / 2, y);
    c.bezierCurveTo(cx - step * 0.3, y - s * h * 0.5, cx - step * 0.05, y - s * h * 0.5, cx, y);
    c.bezierCurveTo(cx + step * 0.05, y + s * h * 0.5, cx + step * 0.3, y + s * h * 0.5, cx + step / 2, y); c.stroke();
    c.beginPath(); c.arc(cx - step * 0.18, y - s * h * 0.18, h * 0.12, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(cx + step * 0.18, y + s * h * 0.18, h * 0.12, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(cx, y, lw * 1.3, 0, Math.PI * 2); c.fill();
  }
  c.restore();
};

/** Royal crown crest (generic, no heraldry). */
O.crown = (c, cx, cy, s, color, gem) => {
  c.save(); c.fillStyle = color; c.strokeStyle = color; c.lineWidth = Math.max(1.2, s * 0.03);
  c.beginPath(); c.moveTo(cx - s * 0.5, cy + s * 0.22);
  c.lineTo(cx - s * 0.56, cy - s * 0.18); c.lineTo(cx - s * 0.3, cy + s * 0.02); c.lineTo(cx - s * 0.16, cy - s * 0.3);
  c.lineTo(cx, cy - s * 0.04); c.lineTo(cx + s * 0.16, cy - s * 0.3); c.lineTo(cx + s * 0.3, cy + s * 0.02);
  c.lineTo(cx + s * 0.56, cy - s * 0.18); c.lineTo(cx + s * 0.5, cy + s * 0.22); c.closePath(); c.fill();
  c.fillRect(cx - s * 0.52, cy + s * 0.26, s * 1.04, s * 0.1);
  for (const [px, py, r] of [[-0.56, -0.24, 0.06], [-0.16, -0.36, 0.06], [0.16, -0.36, 0.06], [0.56, -0.24, 0.06], [0, -0.12, 0.05]]) { c.beginPath(); c.arc(cx + px * s, cy + py * s, r * s, 0, Math.PI * 2); c.fill(); }
  if (gem) { c.fillStyle = gem; for (const px of [-0.3, 0, 0.3]) { c.beginPath(); c.arc(cx + px * s, cy + s * 0.31, s * 0.035, 0, Math.PI * 2); c.fill(); } }
  c.restore();
};

/** Engraved oval cartouche with beaded ring and scroll tips at top and bottom. */
O.cartouche = (c, cx, cy, rx, ry, color, lw = 2) => {
  c.save(); c.strokeStyle = color; c.fillStyle = color; c.lineWidth = lw;
  c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); c.stroke();
  c.lineWidth = lw * 0.5; c.beginPath(); c.ellipse(cx, cy, rx - lw * 6, ry - lw * 6, 0, 0, Math.PI * 2); c.stroke();
  const n = 72;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; c.beginPath(); c.arc(cx + Math.cos(a) * (rx - lw * 3), cy + Math.sin(a) * (ry - lw * 3), lw * 0.7, 0, Math.PI * 2); c.fill(); }
  for (const s of [-1, 1]) {
    const y = cy + s * ry;
    c.lineWidth = lw;
    for (const d of [-1, 1]) { c.beginPath(); c.moveTo(cx, y); c.bezierCurveTo(cx + d * rx * 0.12, y + s * ry * 0.02, cx + d * rx * 0.2, y - s * ry * 0.06, cx + d * rx * 0.14, y - s * ry * 0.1); c.stroke(); c.beginPath(); c.arc(cx + d * rx * 0.14, y - s * ry * 0.1 + s * lw * 2, lw * 2.2, 0, Math.PI * 2); c.stroke(); }
    c.beginPath(); c.arc(cx, y, lw * 3, 0, Math.PI * 2); c.fill();
  }
  c.restore();
};

/** Engraving-style hatching inside a rectangle (vintage print texture). */
O.hatch = (c, rect, color, gap, ang = -0.6) => {
  c.save(); c.beginPath(); c.rect(rect.x, rect.y, rect.w, rect.h); c.clip(); c.strokeStyle = color; c.lineWidth = 1;
  const d = rect.w + rect.h;
  c.translate(rect.x + rect.w / 2, rect.y + rect.h / 2); c.rotate(ang);
  for (let x = -d; x < d; x += gap) { c.beginPath(); c.moveTo(x, -d); c.lineTo(x, d); c.stroke(); }
  c.restore();
};

/** Soft full moon with halo. */
O.moon = (c, x, y, r, color, halo) => {
  c.save();
  if (halo) { const g = c.createRadialGradient(x, y, r * 0.8, x, y, r * 3.2); g.addColorStop(0, halo); g.addColorStop(1, clearOf(halo)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 3.2, 0, Math.PI * 2); c.fill(); }
  const g2 = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r); g2.addColorStop(0, mix(color, '#FFFFFF', 0.5)); g2.addColorStop(1, color);
  c.fillStyle = g2; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  c.restore();
};

/** Corner bracket of filigree scrolls; rot 0 top-left … 3 bottom-left. */
O.bracket = (c, x, y, s, rot, color, lw = 1.8) => {
  c.save(); c.translate(x, y); c.rotate((rot * Math.PI) / 2); c.strokeStyle = color; c.fillStyle = color; c.lineWidth = lw; c.lineCap = 'round';
  c.beginPath(); c.moveTo(0, s); c.lineTo(0, s * 0.18); c.quadraticCurveTo(0, 0, s * 0.18, 0); c.lineTo(s, 0); c.stroke();
  c.beginPath(); c.moveTo(s * 0.12, s * 0.75); c.lineTo(s * 0.12, s * 0.28); c.quadraticCurveTo(s * 0.12, s * 0.12, s * 0.28, s * 0.12); c.lineTo(s * 0.75, s * 0.12); c.stroke();
  for (const [ax, ay, d] of [[s, 0, 1], [0, s, -1]]) {
    c.save(); c.translate(ax, ay); if (d < 0) c.rotate(Math.PI / 2);
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(s * 0.12, -s * 0.02, s * 0.16, s * 0.1, s * 0.08, s * 0.14); c.stroke();
    c.beginPath(); c.arc(s * 0.06, s * 0.1, s * 0.03, 0, Math.PI * 2); c.fill(); c.restore();
  }
  O.leaf(c, s * 0.3, s * 0.3, s * 0.2, Math.PI / 4, color);
  c.beginPath(); c.arc(s * 0.06, s * 0.06, s * 0.035, 0, Math.PI * 2); c.fill();
  c.restore();
};
