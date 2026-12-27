// ───────────────────────────── ornament library ─────────────────────────────
// Every motif is drawn in code, so templates stay sharp at any size and carry no third-party artwork.
// Motifs are kept to florals, arches, jaali, lanterns, geometry and skylines (no religious idols or torans).

const O = {};

O.fillBg = (c, W, H, top, bottom, glow) => {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top); g.addColorStop(1, bottom || top);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  if (glow) {
    const r = c.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, Math.max(W, H) * 0.62);
    r.addColorStop(0, glow); r.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = r; c.fillRect(0, 0, W, H);
  }
};

O.vignette = (c, W, H, color, a = 0.35) => {
  const r = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, rgba(color, a));
  c.fillStyle = r; c.fillRect(0, 0, W, H);
};

/** Fine paper grain, very subtle. */
O.grain = (c, W, H, color, a = 0.05, seed = 7) => {
  const R = rng(seed); c.fillStyle = rgba(color, a);
  const n = Math.round((W * H) / 900);
  for (let i = 0; i < n; i++) c.fillRect(R() * W, R() * H, 1.4, 1.4);
};

O.frame = (c, W, H, inset, color, lw = 3, gap = 12) => {
  c.save(); c.strokeStyle = color; c.lineWidth = lw;
  c.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
  if (gap) { c.lineWidth = Math.max(1, lw / 2.5); c.strokeRect(inset + gap, inset + gap, W - (inset + gap) * 2, H - (inset + gap) * 2); }
  c.restore();
};

/** Curling corner flourish; rot = 0 top-left, 1 top-right, 2 bottom-right, 3 bottom-left. */
O.corner = (c, x, y, s, rot, color, lw = 2.2) => {
  c.save(); c.translate(x, y); c.rotate((rot * Math.PI) / 2); c.strokeStyle = color; c.fillStyle = color; c.lineWidth = lw; c.lineCap = 'round';
  c.beginPath(); c.moveTo(0, s); c.bezierCurveTo(0, s * 0.35, s * 0.35, 0, s, 0); c.stroke();
  c.beginPath(); c.moveTo(s * 0.18, s * 0.72); c.bezierCurveTo(s * 0.2, s * 0.38, s * 0.38, s * 0.2, s * 0.72, s * 0.18); c.stroke();
  for (const [px, py, r] of [[s * 0.22, s * 0.22, s * 0.055], [s, 0, s * 0.03], [0, s, s * 0.03]]) { c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill(); }
  O.leaf(c, s * 0.42, s * 0.42, s * 0.22, Math.PI / 4, color, true);
  c.restore();
};

O.leaf = (c, x, y, len, ang, color, fill = true) => {
  c.save(); c.translate(x, y); c.rotate(ang); c.beginPath();
  c.moveTo(0, 0); c.quadraticCurveTo(len * 0.5, -len * 0.32, len, 0); c.quadraticCurveTo(len * 0.5, len * 0.32, 0, 0);
  if (fill) { c.fillStyle = color; c.fill(); } else { c.strokeStyle = color; c.stroke(); }
  c.restore();
};

O.flower = (c, x, y, r, petals, color, center, rot = 0) => {
  c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = color;
  for (let i = 0; i < petals; i++) {
    c.save(); c.rotate((i / petals) * Math.PI * 2); c.beginPath();
    c.ellipse(0, -r * 0.55, r * 0.32, r * 0.55, 0, 0, Math.PI * 2); c.fill(); c.restore();
  }
  c.fillStyle = center; c.beginPath(); c.arc(0, 0, r * 0.24, 0, Math.PI * 2); c.fill();
  c.restore();
};

/** Soft rose made of layered arcs. */
O.rose = (c, x, y, r, color, dark) => {
  c.save(); c.translate(x, y);
  for (let i = 0; i < 5; i++) {
    const rr = r * (1 - i * 0.17);
    c.fillStyle = mix(color, dark, i * 0.16);
    c.beginPath(); c.arc(0, 0, rr, 0, Math.PI * 2); c.fill();
    c.strokeStyle = rgba(dark, 0.35); c.lineWidth = r * 0.04;
    c.beginPath(); c.arc(rr * 0.12 * (i % 2 ? 1 : -1), -rr * 0.08, rr * 0.82, Math.PI * (0.9 + i * 0.13), Math.PI * (1.9 + i * 0.13)); c.stroke();
  }
  c.restore();
};

O.cluster = (c, x, y, s, pal, rot = 0, seed = 3) => {
  const R = rng(seed);
  c.save(); c.translate(x, y); c.rotate(rot);
  for (let i = 0; i < 9; i++) O.leaf(c, (R() - 0.5) * s * 0.9, (R() - 0.5) * s * 0.5, s * (0.28 + R() * 0.2), R() * Math.PI * 2, i % 2 ? pal.leaf : mix(pal.leaf, '#000000', 0.15));
  O.rose(c, 0, 0, s * 0.22, pal.flower, pal.flowerDark);
  O.rose(c, s * 0.3, s * 0.12, s * 0.15, mix(pal.flower, '#ffffff', 0.25), pal.flowerDark);
  O.rose(c, -s * 0.28, s * 0.1, s * 0.13, mix(pal.flower, '#ffffff', 0.4), pal.flowerDark);
  for (let i = 0; i < 6; i++) { c.fillStyle = pal.bud; c.beginPath(); c.arc((R() - 0.5) * s * 0.95, (R() - 0.5) * s * 0.55, s * 0.025 + R() * s * 0.02, 0, Math.PI * 2); c.fill(); }
  c.restore();
};

/** Mughal (ogee) arch outline as a path. */
O.archPath = (c, x, y, w, h, shoulder = 0.42) => {
  const cx = x + w / 2, sy = y + h * shoulder;
  c.beginPath();
  c.moveTo(x, y + h); c.lineTo(x, sy);
  c.bezierCurveTo(x, sy - h * 0.16, cx - w * 0.36, sy - h * 0.2, cx - w * 0.12, y + h * 0.08);
  c.quadraticCurveTo(cx - w * 0.02, y + h * 0.02, cx, y);
  c.quadraticCurveTo(cx + w * 0.02, y + h * 0.02, cx + w * 0.12, y + h * 0.08);
  c.bezierCurveTo(cx + w * 0.36, sy - h * 0.2, x + w, sy - h * 0.16, x + w, sy);
  c.lineTo(x + w, y + h);
};

O.roundArchPath = (c, x, y, w, h) => {
  const r = w / 2;
  c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + r); c.arc(x + r, y + r, r, Math.PI, 0); c.lineTo(x + w, y + h);
};

/** Islamic geometric lattice (overlapping squares make 8-point stars). */
O.jaali = (c, rect, cell, color, lw = 1.4) => {
  c.save(); c.beginPath(); c.rect(rect.x, rect.y, rect.w, rect.h); c.clip();
  c.strokeStyle = color; c.lineWidth = lw;
  for (let y = rect.y - cell; y < rect.y + rect.h + cell; y += cell) {
    for (let x = rect.x - cell; x < rect.x + rect.w + cell; x += cell) {
      O.star8(c, x + cell / 2, y + cell / 2, cell * 0.36, color, false, lw);
    }
  }
  c.restore();
};

O.star8 = (c, x, y, r, color, fill = true, lw = 2) => {
  c.save(); c.translate(x, y);
  for (const a of [0, Math.PI / 4]) {
    c.save(); c.rotate(a); c.beginPath(); c.rect(-r * 0.707, -r * 0.707, r * 1.414, r * 1.414);
    if (fill) { c.fillStyle = color; c.fill(); } else { c.strokeStyle = color; c.lineWidth = lw; c.stroke(); }
    c.restore();
  }
  c.restore();
};

/** Rosette: 8-point star with petal ring, used as a centre medallion. */
O.rosette = (c, x, y, r, color, inner) => {
  c.save(); c.strokeStyle = color; c.lineWidth = Math.max(1.2, r * 0.05);
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
  O.star8(c, x, y, r * 0.78, color, false, Math.max(1.2, r * 0.045));
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; c.fillStyle = color; c.beginPath(); c.arc(x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 1.12, r * 0.045, 0, Math.PI * 2); c.fill(); }
  O.star8(c, x, y, r * 0.3, inner || color, true);
  c.restore();
};

O.divider = (c, cx, y, w, color, lw = 2) => {
  c.save(); c.strokeStyle = color; c.fillStyle = color; c.lineWidth = lw;
  const d = w * 0.035;
  c.beginPath(); c.moveTo(cx - w / 2, y); c.lineTo(cx - d * 2.2, y); c.moveTo(cx + d * 2.2, y); c.lineTo(cx + w / 2, y); c.stroke();
  c.beginPath(); c.moveTo(cx, y - d); c.lineTo(cx + d, y); c.lineTo(cx, y + d); c.lineTo(cx - d, y); c.closePath(); c.fill();
  for (const s of [-1, 1]) { c.beginPath(); c.arc(cx + s * d * 1.7, y, d * 0.3, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(cx + s * w / 2, y, d * 0.28, 0, Math.PI * 2); c.fill(); }
  c.restore();
};

O.paisley = (c, x, y, s, rot, color, lw = 2) => {
  c.save(); c.translate(x, y); c.rotate(rot); c.strokeStyle = color; c.fillStyle = color; c.lineWidth = lw;
  c.beginPath(); c.moveTo(0, s * 0.5);
  c.bezierCurveTo(-s * 0.55, s * 0.45, -s * 0.5, -s * 0.3, 0, -s * 0.3);
  c.bezierCurveTo(s * 0.3, -s * 0.3, s * 0.35, -s * 0.6, s * 0.15, -s * 0.75);
  c.bezierCurveTo(s * 0.6, -s * 0.5, s * 0.55, s * 0.5, 0, s * 0.5); c.stroke();
  c.beginPath(); c.arc(-s * 0.02, s * 0.12, s * 0.16, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.arc(-s * 0.02, s * 0.12, s * 0.06, 0, Math.PI * 2); c.fill();
  c.restore();
};

O.laurel = (c, cx, cy, r, color, lw = 2) => {
  c.save(); c.strokeStyle = color; c.lineWidth = lw;
  for (const s of [-1, 1]) {
    c.beginPath(); c.arc(cx, cy, r, Math.PI / 2 + s * 0.25, Math.PI / 2 + s * 2.2, s < 0); c.stroke();
    for (let i = 0; i < 9; i++) {
      const a = Math.PI / 2 + s * (0.35 + i * 0.21), px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      O.leaf(c, px, py, r * 0.2, a + s * 1.1 + (s > 0 ? 0 : Math.PI), color, true);
    }
  }
  c.restore();
};

O.crescent = (c, x, y, r, color) => {
  c.save();
  c.beginPath(); c.rect(x - r * 2, y - r * 2, r * 4, r * 4); c.arc(x + r * 0.38, y - r * 0.18, r * 0.86, 0, Math.PI * 2, true);
  c.clip('evenodd');
  c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  c.restore();
  O.sparkle(c, x + r * 0.75, y - r * 0.05, r * 0.32, color);
};

O.sparkle = (c, x, y, r, color) => {
  c.save(); c.fillStyle = color; c.beginPath();
  c.moveTo(x, y - r); c.quadraticCurveTo(x + r * 0.15, y - r * 0.15, x + r, y); c.quadraticCurveTo(x + r * 0.15, y + r * 0.15, x, y + r);
  c.quadraticCurveTo(x - r * 0.15, y + r * 0.15, x - r, y); c.quadraticCurveTo(x - r * 0.15, y - r * 0.15, x, y - r); c.fill(); c.restore();
};

O.lantern = (c, x, y, s, color, glow, lw = 2) => {
  c.save(); c.strokeStyle = color; c.fillStyle = color; c.lineWidth = lw;
  c.beginPath(); c.moveTo(x, 0); c.lineTo(x, y); c.stroke();
  if (glow) { const g = c.createRadialGradient(x, y + s * 0.75, 0, x, y + s * 0.75, s * 1.1); g.addColorStop(0, glow); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - s * 1.2, y - s * 0.2, s * 2.4, s * 2.2); c.fillStyle = color; }
  c.beginPath(); c.arc(x, y + s * 0.08, s * 0.08, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.moveTo(x - s * 0.18, y + s * 0.18); c.lineTo(x + s * 0.18, y + s * 0.18); c.lineTo(x + s * 0.32, y + s * 0.4); c.lineTo(x - s * 0.32, y + s * 0.4); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(x - s * 0.32, y + s * 0.4); c.bezierCurveTo(x - s * 0.48, y + s * 0.75, x - s * 0.4, y + s * 1.1, x - s * 0.22, y + s * 1.22);
  c.lineTo(x + s * 0.22, y + s * 1.22); c.bezierCurveTo(x + s * 0.4, y + s * 1.1, x + s * 0.48, y + s * 0.75, x + s * 0.32, y + s * 0.4); c.stroke();
  for (const dx of [-0.16, 0, 0.16]) { c.beginPath(); c.moveTo(x + dx * s, y + s * 0.42); c.lineTo(x + dx * s * 1.2, y + s * 1.2); c.stroke(); }
  c.beginPath(); c.moveTo(x - s * 0.22, y + s * 1.22); c.lineTo(x, y + s * 1.45); c.lineTo(x + s * 0.22, y + s * 1.22); c.fill();
  c.beginPath(); c.moveTo(x, y + s * 1.45); c.lineTo(x, y + s * 1.62); c.stroke();
  c.restore();
};

/** Generic domes-and-minarets skyline (not a specific monument). */
O.skyline = (c, W, baseY, h, color) => {
  c.save(); c.fillStyle = color; c.beginPath(); c.moveTo(0, baseY);
  const dome = (cx, w, hh) => { c.lineTo(cx - w / 2, baseY - hh * 0.45); c.bezierCurveTo(cx - w / 2, baseY - hh * 0.95, cx - w * 0.1, baseY - hh * 0.95, cx, baseY - hh * 1.12); c.bezierCurveTo(cx + w * 0.1, baseY - hh * 0.95, cx + w / 2, baseY - hh * 0.95, cx + w / 2, baseY - hh * 0.45); };
  const minar = (cx, w, hh) => { c.lineTo(cx - w / 2, baseY - hh); c.lineTo(cx, baseY - hh - w * 1.4); c.lineTo(cx + w / 2, baseY - hh); };
  minar(W * 0.08, W * 0.025, h * 1.25); dome(W * 0.2, W * 0.12, h * 0.75); minar(W * 0.32, W * 0.02, h * 1.0);
  dome(W * 0.5, W * 0.22, h * 1.05); minar(W * 0.68, W * 0.02, h * 1.0); dome(W * 0.8, W * 0.12, h * 0.75); minar(W * 0.92, W * 0.025, h * 1.25);
  c.lineTo(W, baseY - h * 0.3); c.lineTo(W, baseY + 4); c.lineTo(0, baseY + 4); c.closePath(); c.fill(); c.restore();
};

O.confetti = (c, W, H, colors, seed, avoid) => {
  const R = rng(seed);
  for (let i = 0; i < 90; i++) {
    const x = R() * W, y = R() * H;
    if (avoid && x > avoid.x && x < avoid.x + avoid.w && y > avoid.y && y < avoid.y + avoid.h) continue;
    c.save(); c.translate(x, y); c.rotate(R() * Math.PI); c.fillStyle = colors[i % colors.length]; c.globalAlpha = 0.75;
    if (i % 3) c.fillRect(-W * 0.006, -W * 0.012, W * 0.012, W * 0.024); else { c.beginPath(); c.arc(0, 0, W * 0.008, 0, Math.PI * 2); c.fill(); }
    c.restore();
  }
};

O.balloon = (c, x, y, r, color, line) => {
  c.save();
  c.strokeStyle = line; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y + r * 1.25);
  c.bezierCurveTo(x - r * 0.3, y + r * 1.9, x + r * 0.3, y + r * 2.4, x, y + r * 3.2); c.stroke();
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.2);
  g.addColorStop(0, mix(color, '#ffffff', 0.45)); g.addColorStop(1, color);
  c.fillStyle = g; c.beginPath(); c.ellipse(x, y, r, r * 1.2, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(x - r * 0.12, y + r * 1.25); c.lineTo(x + r * 0.12, y + r * 1.25); c.lineTo(x, y + r * 1.12); c.fill();
  c.restore();
};

O.rings = (c, x, y, r, color, lw = 3) => {
  c.save(); c.strokeStyle = color; c.lineWidth = lw;
  c.beginPath(); c.arc(x - r * 0.42, y, r, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.arc(x + r * 0.42, y, r, 0, Math.PI * 2); c.stroke();
  c.fillStyle = color; c.beginPath(); const dy = y - r; c.moveTo(x - r * 0.42, dy - r * 0.05); c.lineTo(x - r * 0.42 - r * 0.2, dy - r * 0.25); c.lineTo(x - r * 0.42, dy - r * 0.42); c.lineTo(x - r * 0.42 + r * 0.2, dy - r * 0.25); c.closePath(); c.fill();
  c.restore();
};

O.cloud = (c, x, y, s, color) => {
  c.save(); c.fillStyle = color; c.beginPath();
  c.arc(x, y, s * 0.3, Math.PI * 0.5, Math.PI * 1.5); c.arc(x + s * 0.32, y - s * 0.22, s * 0.36, Math.PI, Math.PI * 1.95);
  c.arc(x + s * 0.72, y - s * 0.05, s * 0.3, Math.PI * 1.3, Math.PI * 0.5); c.closePath(); c.fill(); c.restore();
};

O.house = (c, cx, baseY, s, color, lw = 3) => {
  c.save(); c.strokeStyle = color; c.lineWidth = lw; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(cx - s * 0.5, baseY); c.lineTo(cx - s * 0.5, baseY - s * 0.55); c.lineTo(cx, baseY - s * 0.95); c.lineTo(cx + s * 0.5, baseY - s * 0.55); c.lineTo(cx + s * 0.5, baseY); c.stroke();
  O.roundArchPath(c, cx - s * 0.12, baseY - s * 0.38, s * 0.24, s * 0.38); c.stroke();
  c.beginPath(); c.moveTo(cx - s * 0.75, baseY); c.lineTo(cx + s * 0.75, baseY); c.stroke();
  O.leaf(c, cx + s * 0.55, baseY, s * 0.18, -1.2, color); O.leaf(c, cx + s * 0.6, baseY, s * 0.16, -0.6, color);
  O.leaf(c, cx - s * 0.55, baseY, s * 0.18, -1.9, color); O.leaf(c, cx - s * 0.6, baseY, s * 0.16, -2.5, color);
  c.restore();
};

O.vine = (c, pts, color, leafColor, lw = 2, seed = 5) => {
  const R = rng(seed);
  c.save(); c.strokeStyle = color; c.lineWidth = lw; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; c.quadraticCurveTo((x0 + x1) / 2 + (R() - 0.5) * 30, (y0 + y1) / 2 + (R() - 0.5) * 30, x1, y1); }
  c.stroke();
  for (let i = 1; i < pts.length; i++) { const [x, y] = pts[i]; O.leaf(c, x, y, 26 + R() * 14, R() * Math.PI * 2, leafColor); }
  c.restore();
};

/** Decorations a user can add from the Decor tab. Each draws inside a w×h box. */
const DECOR = {
  monogram: { label: 'Initials monogram', w: 230, h: 230, draw: () => {} }, // drawn by drawMonogram (needs the names)
  divider: { label: 'Divider', w: 520, h: 40, draw: (c, b, col) => O.divider(c, b.x + b.w / 2, b.y + b.h / 2, b.w, col, 2) },
  rosette: { label: 'Rosette', w: 150, h: 150, draw: (c, b, col) => O.rosette(c, b.x + b.w / 2, b.y + b.h / 2, b.w * 0.4, col) },
  crescent: { label: 'Crescent & star', w: 140, h: 140, draw: (c, b, col) => O.crescent(c, b.x + b.w * 0.45, b.y + b.h / 2, b.w * 0.36, col) },
  floral: { label: 'Floral spray', w: 300, h: 200, draw: (c, b, col) => O.cluster(c, b.x + b.w / 2, b.y + b.h / 2, b.w * 0.8, { leaf: mix(col, '#2f5d46', 0.6), flower: mix(col, '#c98b8b', 0.5), flowerDark: '#7a3c44', bud: col }, 0, 9) },
  laurel: { label: 'Laurel wreath', w: 220, h: 220, draw: (c, b, col) => O.laurel(c, b.x + b.w / 2, b.y + b.h / 2, b.w * 0.4, col, 2) },
  lantern: { label: 'Lantern', w: 110, h: 260, draw: (c, b, col) => { c.save(); c.translate(0, b.y); c.beginPath(); c.rect(b.x, 0, b.w, b.h); c.clip(); O.lantern(c, b.x + b.w / 2, b.h * 0.2, b.w * 0.9, col, null, 2); c.restore(); } },
  rings: { label: 'Rings', w: 200, h: 170, draw: (c, b, col) => O.rings(c, b.x + b.w / 2, b.y + b.h * 0.62, b.w * 0.25, col, 3) },
  sparkle: { label: 'Sparkle', w: 90, h: 90, draw: (c, b, col) => { O.sparkle(c, b.x + b.w * 0.45, b.y + b.h * 0.5, b.w * 0.42, col); O.sparkle(c, b.x + b.w * 0.85, b.y + b.h * 0.2, b.w * 0.14, col); } },
  paisley: { label: 'Paisley', w: 140, h: 180, draw: (c, b, col) => O.paisley(c, b.x + b.w / 2, b.y + b.h / 2, b.h * 0.8, 0.3, col, 2) },
};
// Painted ornaments: pictures (cut out, see media/qi/ornaments) that can be placed anywhere like the drawn ones.
// Each keeps its own colours. Loaded on first use; an HD frame waits for them (fxImagesReady).
const PIC_ORNAMENTS = {
  orn_corner_roses: ['Corner roses (left)', 'corner_roses', 430, 450],
  orn_corner_roses_r: ['Corner roses (right)', 'corner_roses', 430, 450, true],
  orn_lantern: ['Brass lantern', 'lantern', 150, 535],
  orn_urn: ['Rose urn (left)', 'urn', 300, 515],
  orn_urn_r: ['Rose urn (right)', 'urn', 300, 515, true],
  orn_rose_row: ['Rose border', 'rose_row', 1080, 252],
  orn_jaali_arch: ['Jaali arch', 'arch_grill', 1080, 1920],
  orn_pavilion: ['Marble pavilion', 'pavilion', 640, 820],
  // a faceless bride and groom (sage lehenga, ivory sherwani) in five poses, for painted stories
  orn_couple_walk: ['Couple walking away', 'couple_walk', 552, 881],
  orn_couple_chair: ['Couple: bride standing, groom seated', 'couple_chair', 628, 844],
  orn_couple_nikah: ['Couple: Nikah chairs and rose arch', 'couple_nikah', 815, 802],
  orn_couple_walima: ['Couple: Walima sofa', 'couple_walima', 893, 715],
  orn_couple_front: ['Couple standing together', 'couple_front', 597, 899],
};
/**
 * Where a painted ornament really is: for each of 96 columns of its picture, the first and last row with paint
 * (alpha > 40), read once. A corner of roses is a diagonal, so its box claims open space the flowers never reach;
 * the text area and the overlap check use this outline instead. null until the picture has loaded (then the box is used).
 */
const ORN_PROFILE = new Map(), PROFILE_COLS = 96;
function ornProfile(src) {
  if (ORN_PROFILE.has(src)) return ORN_PROFILE.get(src);
  const im = typeof fxImages === 'function' ? fxImages([src])?.[0] : null; if (!im) return null;
  const rows = 192, cv = document.createElement('canvas'); cv.width = PROFILE_COLS; cv.height = rows;
  const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, PROFILE_COLS, rows);
  const a = x.getImageData(0, 0, PROFILE_COLS, rows).data, top = new Float32Array(PROFILE_COLS).fill(-1), bot = new Float32Array(PROFILE_COLS).fill(-1);
  for (let c = 0; c < PROFILE_COLS; c++) for (let r = 0; r < rows; r++) if (a[(r * PROFILE_COLS + c) * 4 + 3] > 40) { if (top[c] < 0) top[c] = r / rows; bot[c] = (r + 1) / rows; }
  const p = { top, bot }; ORN_PROFILE.set(src, p); return p;
}
/** The painted part of ornament box b between x0 and x1: { top, bot } in frame pixels, false if nothing is painted there, null if unknown. */
function ornSolid(src, flip, b, x0, x1) {
  const p = ornProfile(src); if (!p) return null;
  let top = Infinity, bot = -Infinity;
  for (let c = 0; c < PROFILE_COLS; c++) {
    const cx0 = b.x + (b.w * (flip ? PROFILE_COLS - 1 - c : c)) / PROFILE_COLS, cx1 = cx0 + b.w / PROFILE_COLS;
    if (cx1 <= x0 || cx0 >= x1 || p.top[c] < 0) continue;
    top = Math.min(top, b.y + p.top[c] * b.h); bot = Math.max(bot, b.y + p.bot[c] * b.h);
  }
  return top === Infinity ? false : { top, bot };
}
/** Painted area of ornament box b inside rectangle r (column by column), or null if the picture isn't loaded. */
function ornSolidOverlap(src, flip, b, r) {
  const p = ornProfile(src); if (!p) return null;
  let area = 0;
  for (let c = 0; c < PROFILE_COLS; c++) {
    if (p.top[c] < 0) continue;
    const cx0 = b.x + (b.w * (flip ? PROFILE_COLS - 1 - c : c)) / PROFILE_COLS, cx1 = cx0 + b.w / PROFILE_COLS;
    const w = Math.min(cx1, r.x + r.w) - Math.max(cx0, r.x); if (w <= 0) continue;
    const h = Math.min(b.y + p.bot[c] * b.h, r.y + r.h) - Math.max(b.y + p.top[c] * b.h, r.y); if (h > 0) area += w * h;
  }
  return area;
}
for (const [k, [label, file, w, h, flip]] of Object.entries(PIC_ORNAMENTS)) {
  const img = `media/qi/ornaments/${file}.png`;
  DECOR[k] = { label, w, h, img, picture: true,
    solid: (b, x0, x1) => ornSolid(img, flip, b, x0, x1), solidOverlap: (b, r) => ornSolidOverlap(img, flip, b, r), draw(c, b) {
    const im = typeof fxImages === 'function' ? fxImages([img])?.[0] : null; if (!im) return;
    c.save(); if (flip) { c.translate(b.x * 2 + b.w, 0); c.scale(-1, 1); }
    c.drawImage(im, b.x, b.y, b.w, b.h); c.restore();
  } };
}
