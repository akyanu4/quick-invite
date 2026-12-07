// ───────────────────────────── film: Royal Mughal Palace ─────────────────────────────
// Creative concept: an invitation into a Mughal palace at night, from darkness to a fully lit palace.
//   1 Opening     darkness; a golden light rises inside a great arch, dust drifts in the beam, the camera pushes in
//   2 Doors       carved doors swing open, light pours out across the marble, petals drift past the lens
//   3 Hall        a bloom of light into the durbar hall: chandeliers sway, lanterns glow, the camera glides —
//                 the couple's names (and then each family, as the camera turns left and right)
//   4 Courtyard   dusk in the palace garden: a long reflecting pool, fountains, cypresses — one shot per function
//   5 Finale      the camera pulls back to the whole palace under the stars; its arches light up one by one,
//                 the closing words appear, and the film fades out on a warm glow
// Colour: night plum and indigo, sandstone and marble, antique gold. Type: Cinzel labels, Pinyon Script names,
// Cormorant Garamond for reading. Every word comes from the person's details.

const MG = { night: '#07060B', plum: '#1B1220', stone: '#C9A27A', marble: '#EFE6D6', gold: '#D9B26A', goldDark: '#8C6A2E', rose: '#9C2F45', wood: '#3A2112' };

// ── scene 1: the great arch in the dark ──
function mgArchWall(x, lit) {
  const top = x.createLinearGradient(0, -300, 0, 1500);
  top.addColorStop(0, lit ? '#2B1A1E' : '#050408'); top.addColorStop(1, lit ? '#6A4A3A' : '#120C14');
  x.fillStyle = top; x.fillRect(-200, -300, 1480, 1800);
  // rectangular frame (pishtaq) with a gold border
  x.strokeStyle = lit ? MG.gold : '#2A2028'; x.lineWidth = 10; x.strokeRect(170, 250, 740, 1260);
  x.lineWidth = 3; x.strokeRect(195, 275, 690, 1210);
  // side arches with lattice screens
  for (const cx of [-80, 1160]) {
    x.beginPath(); mughalArchPath(x, cx, 1500, 300, 760); x.fillStyle = lit ? '#3A2420' : '#0A070C'; x.fill();
    x.save(); x.beginPath(); mughalArchPath(x, cx, 1500, 300, 760); x.clip(); jali(x, cx - 150, 740, 300, 760, 46, lit ? '#E8C890' : '#3A2C30', lit ? 0.6 : 0.3); x.restore();
    x.beginPath(); mughalArchPath(x, cx, 1500, 300, 760); x.strokeStyle = lit ? MG.gold : '#2A2028'; x.lineWidth = 6; x.stroke();
  }
  // the great arch: a deep recess
  x.beginPath(); mughalArchPath(x, 540, 1500, 600, 1150); x.fillStyle = lit ? '#4A2A22' : '#0B080D'; x.fill();
  x.save(); x.beginPath(); mughalArchPath(x, 540, 1500, 600, 1150); x.clip();
  const rec = x.createRadialGradient(540, 900, 50, 540, 900, 700); rec.addColorStop(0, lit ? '#D9A866' : '#140E12'); rec.addColorStop(1, lit ? '#3A2018' : '#08060A');
  x.fillStyle = rec; x.fillRect(200, 300, 700, 1300);
  jali(x, 300, 420, 480, 520, 60, lit ? '#FFE2A8' : '#2A2026', lit ? 0.45 : 0.15);
  x.restore();
  for (const [w, h, lw] of [[600, 1150, 9], [560, 1110, 3]]) { x.beginPath(); mughalArchPath(x, 540, 1500, w, h); x.strokeStyle = lit ? MG.gold : '#2E242C'; x.lineWidth = lw; x.stroke(); }
  // spandrel flowers (pietra dura)
  for (const [sx, sy] of [[260, 420], [820, 420]]) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2; x.fillStyle = lit ? (i % 2 ? MG.rose : '#2F6B54') : '#1C151A';
    x.beginPath(); x.ellipse(sx + Math.cos(a) * 20, sy + Math.sin(a) * 20, 14, 7, a, 0, Math.PI * 2); x.fill();
  }
  // marble floor
  const fl = x.createLinearGradient(0, 1500, 0, 2200); fl.addColorStop(0, lit ? '#5A4434' : '#0E0A0E'); fl.addColorStop(1, lit ? '#1E140F' : '#030204');
  x.fillStyle = fl; x.fillRect(-200, 1500, 1480, 800);
  x.strokeStyle = lit ? 'rgba(239,230,214,0.18)' : 'rgba(80,60,70,0.12)'; x.lineWidth = 2;
  for (let i = -8; i <= 8; i++) { x.beginPath(); x.moveTo(540 + i * 40, 1500); x.lineTo(540 + i * 260, 2200); x.stroke(); }
  for (let y = 1540, s = 30; y < 2200; s *= 1.25, y += s) { x.beginPath(); x.moveTo(-200, y); x.lineTo(1280, y); x.stroke(); }
}
function mgOpening(c, u, k, dur) {
  const cam = filmCamAt(u, dur, { z: 1.0, cy: 900 }, { z: 1.17, cy: 900, y: 20 });
  const rev = easeInOut(clamp((u - 0.4) / 3.4, 0, 1));
  filmDepth(c, cam, 0.6, () => {
    putLayer(c, filmLayer('mg_wall_dark', k, (x) => mgArchWall(x, false)));
    if (rev > 0) { c.save(); c.globalAlpha = rev; putLayer(c, filmLayer('mg_wall_lit', k, (x) => mgArchWall(x, true))); c.restore(); }
    // the light reaches outward from the arch's heart: everything beyond its edge stays in darkness
    const r = 120 + 1100 * rev;
    const dk = c.createRadialGradient(540, 900, r * 0.35, 540, 950, r);
    dk.addColorStop(0, 'rgba(5,4,8,0)'); dk.addColorStop(1, `rgba(5,4,8,${0.55 + 0.4 * (1 - rev)})`);
    c.fillStyle = dk; c.fillRect(-300, -300, 1680, 2520);
    // the golden glow itself
    c.save(); c.globalCompositeOperation = 'lighter';
    const gl = c.createRadialGradient(540, 860, 0, 540, 860, 520);
    const a = 0.12 + 0.5 * easeOut(clamp(u / 2.2, 0, 1)) * (0.92 + 0.08 * Math.sin(u * 2.1));
    gl.addColorStop(0, `rgba(255,214,150,${a})`); gl.addColorStop(1, 'rgba(255,170,90,0)');
    c.fillStyle = gl; c.beginPath(); c.arc(540, 860, 520, 0, Math.PI * 2); c.fill(); c.restore();
    rays(c, 540, 640, 1500, 0.9, 14, 'rgba(255,214,150,A)', 0.11 * rev, u, 5);
    dust(c, u, 140, { x: 160, y: 380, w: 760, h: 1300 }, { x: () => 540, w: (y) => 120 + (y - 380) * 0.32 }, 11);
  });
}

// ── scene 2: the doors ──
function mgDoor(x, w, h, mirror) {
  const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#2A170C'); g.addColorStop(0.5, '#4A2B16'); g.addColorStop(1, '#2A170C');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = '#C9A45C'; x.lineWidth = 4;
  const cols = 2, rows = 5, pw = (w - 60) / cols, ph = (h - 80) / rows;
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const px = 30 + q * pw, py = 40 + r * ph;
    x.strokeRect(px + 8, py + 8, pw - 16, ph - 16);
    x.save(); x.globalAlpha = 0.55; x.beginPath(); x.ellipse(px + pw / 2, py + ph / 2, pw * 0.22, ph * 0.22, 0, 0, Math.PI * 2); x.stroke(); x.restore();
    x.fillStyle = '#E2C27A'; // studs
    for (const [sx, sy] of [[px + 8, py + 8], [px + pw - 8, py + 8], [px + 8, py + ph - 8], [px + pw - 8, py + ph - 8]]) { x.beginPath(); x.arc(sx, sy, 6, 0, Math.PI * 2); x.fill(); }
  }
  x.fillStyle = '#E2C27A'; x.beginPath(); x.arc(mirror ? 22 : w - 22, h * 0.55, 14, 0, Math.PI * 2); x.fill(); // ring handle
  x.strokeStyle = '#E2C27A'; x.lineWidth = 4; x.beginPath(); x.arc(mirror ? 22 : w - 22, h * 0.55 + 26, 20, 0, Math.PI * 2); x.stroke();
}
const MG_DOOR = { cx: 540, base: 1330, w: 720, h: 1120 };
function mgDoorFrame(x) {
  const { cx, base, w, h } = MG_DOOR;
  const wall = x.createLinearGradient(0, -300, 0, 2300); wall.addColorStop(0, '#120C12'); wall.addColorStop(0.6, '#2A1C1E'); wall.addColorStop(1, '#0A0709');
  x.fillStyle = wall; x.fillRect(-200, -300, 1480, 2600);
  // a deep frame of the arch, then a hole where the light (and the doors) are drawn each frame
  x.fillStyle = '#3C2A22'; x.fillRect(cx - w / 2 - 80, base - h - 70, w + 160, h + 70);
  x.strokeStyle = MG.gold; x.lineWidth = 8; x.strokeRect(cx - w / 2 - 80, base - h - 70, w + 160, h + 70);
  x.lineWidth = 3; x.strokeRect(cx - w / 2 - 58, base - h - 48, w + 116, h + 48);
  // a band of floral inlay along the frame
  x.fillStyle = MG.rose;
  for (let i = 0; i < 26; i++) { const t = i / 25, px = cx - w / 2 - 69 + t * (w + 138); x.beginPath(); x.arc(px, base - h - 59, 5, 0, Math.PI * 2); x.fill(); }
  for (const [sx, sy] of [[cx - w / 2 + 40, base - h + 120], [cx + w / 2 - 40, base - h + 120]]) for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2; x.fillStyle = i % 2 ? MG.rose : '#2F6B54'; x.beginPath(); x.ellipse(sx + Math.cos(a) * 26, sy + Math.sin(a) * 26, 18, 8, a, 0, Math.PI * 2); x.fill();
  }
  x.globalCompositeOperation = 'destination-out'; x.beginPath(); mughalArchPath(x, cx, base, w, h); x.fill(); x.globalCompositeOperation = 'source-over';
  x.beginPath(); mughalArchPath(x, cx, base, w, h); x.strokeStyle = MG.gold; x.lineWidth = 10; x.stroke();
  // steps and floor
  const fl = x.createLinearGradient(0, base, 0, 2300); fl.addColorStop(0, '#3A2C26'); fl.addColorStop(1, '#0B0808');
  x.fillStyle = fl; x.fillRect(-200, base, 1480, 1000);
  x.fillStyle = 'rgba(239,230,214,0.16)'; x.fillRect(cx - w / 2 - 120, base, w + 240, 18); x.fillRect(cx - w / 2 - 180, base + 46, w + 360, 14);
  x.strokeStyle = 'rgba(239,230,214,0.1)'; x.lineWidth = 2;
  for (let i = -9; i <= 9; i++) { x.beginPath(); x.moveTo(cx + i * 46, base + 70); x.lineTo(cx + i * 230, 2300); x.stroke(); }
}
function mgDoorsScene(c, u, k, dur) {
  const { cx, base, w, h } = MG_DOOR;
  const cam = filmCamAt(u, dur, { z: 1.05, cy: 960 }, { z: 1.12, cy: 960, y: -10 });
  const open = easeInOut(clamp((u - 0.7) / 2.8, 0, 1)), th = open * 1.32;
  filmDepth(c, cam, 0.5, () => {
    // the light beyond the doors
    c.save(); c.beginPath(); mughalArchPath(c, cx, base, w, h); c.clip();
    const beyond = c.createRadialGradient(cx, base - h * 0.45, 30, cx, base - h * 0.4, h * 0.8);
    beyond.addColorStop(0, '#FFE6B8'); beyond.addColorStop(0.45, '#F2B86E'); beyond.addColorStop(1, '#8A4E26');
    c.fillStyle = beyond; c.fillRect(cx - w / 2, base - h, w, h);
    // the far garden, glimpsed: cypress silhouettes in the haze
    // the far courtyard, glimpsed: a row of arches in the haze
    c.fillStyle = 'rgba(150,90,45,0.28)';
    for (let i = -3; i <= 3; i++) { c.beginPath(); mughalArchPath(c, cx + i * 92, base - h * 0.12, 60, 170, 3, 0.05); c.fill(); }
    // two doors, swinging away from us on their hinges (drawn in strips for perspective)
    const dh = h, dw = w / 2, src = filmLayer('mg_door_l', k * 0.6, (x) => { x.translate(-FILM_W * FILM_M, -FILM_H * FILM_M); mgDoor(x, dw, dh, false); });
    const srcR = filmLayer('mg_door_r', k * 0.6, (x) => { x.translate(-FILM_W * FILM_M, -FILM_H * FILM_M); mgDoor(x, dw, dh, true); });
    const N = 36, sk = 0.6 * k; // pixels per film unit in the door sprites
    for (const side of [-1, 1]) {
      const img = side < 0 ? src : srcR, hinge = side < 0 ? cx - dw : cx + dw;
      for (let i = 0; i < N; i++) {
        const d0 = i / N, d1 = (i + 1) / N; // distance from the hinge
        const x0 = hinge - side * d0 * dw * Math.cos(th), x1 = hinge - side * d1 * dw * Math.cos(th);
        const s = 1 / (1 + d0 * Math.sin(th) * 0.55), hh = dh * s, yy = base - dh + (dh - hh) * 0.55;
        const sx = side < 0 ? d0 * dw : (1 - d1) * dw;
        const dx = Math.min(x0, x1), ww = Math.abs(x1 - x0) + 0.8;
        c.drawImage(img, sx * sk, 0, (dw / N) * sk, dh * sk, dx, yy, ww, hh);
        if (th > 0.01) { c.fillStyle = `rgba(10,5,2,${(0.55 * Math.sin(th) * (0.4 + d0 * 0.6)).toFixed(3)})`; c.fillRect(dx, yy, ww, hh); }
      }
    }
    // before they open: a thin line of light at the seam
    if (open < 0.3) { c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(255,220,160,${0.8 * (1 - open / 0.3)})`; c.fillRect(cx - 3, base - h * 0.92, 6, h * 0.92); c.restore(); }
    c.restore();
    putLayer(c, filmLayer('mg_doorframe', k, mgDoorFrame));
    // light spilling across the floor and through the air
    c.save(); c.globalCompositeOperation = 'lighter';
    const pool = c.createRadialGradient(cx, base + 10, 10, cx, base + 60, 300);
    pool.addColorStop(0, `rgba(255,200,130,${0.32 * open})`); pool.addColorStop(1, 'rgba(255,190,110,0)');
    c.fillStyle = pool; c.beginPath(); c.moveTo(cx - w * 0.32, base); c.lineTo(cx + w * 0.32, base); c.lineTo(cx + 420, base + 320); c.lineTo(cx - 420, base + 320); c.fill();
    c.restore();
    rays(c, cx, base - h * 0.6, 760, 0.9, 16, 'rgba(255,214,150,A)', 0.11 * open, u, 9);
    // the floor in front falls into shadow, where the words appear
    const sh = c.createLinearGradient(0, base + 40, 0, base + 420); sh.addColorStop(0, 'rgba(6,4,6,0)'); sh.addColorStop(1, 'rgba(6,4,6,0.78)');
    c.fillStyle = sh; c.fillRect(-200, base + 40, 1480, 1000);
    dust(c, u, 120 * open, { x: cx - 420, y: base - h * 0.6, w: 840, h: 1200 }, { x: () => cx, w: (y) => 80 + Math.max(0, y - (base - h * 0.6)) * 0.4 }, 17);
  });
  // rose petals drifting past the lens (in front of everything, kept off the middle where the words go)
  if (u > 2) { c.save(); c.globalAlpha = Math.min(1, (u - 2) / 1.2); filmDepth(c, cam, 1, () => { petals(c, u - 2, 7, 0.95, 21, true); petals(c, u - 2, 8, 0.5, 23, true); }); c.restore(); }
}

// ── scene 3: the durbar hall (names, and each family) ──
function mgHallBack(x) {
  const wall = x.createLinearGradient(0, -300, 0, 1500); wall.addColorStop(0, '#1A0D14'); wall.addColorStop(1, '#3A1E24');
  x.fillStyle = wall; x.fillRect(-200, -300, 1480, 1800);
  // the great central arch (dark inside, so the names read in gold) and lit niches either side
  x.beginPath(); mughalArchPath(x, 540, 1450, 640, 1180); x.fillStyle = '#0D070B'; x.fill();
  x.save(); x.beginPath(); mughalArchPath(x, 540, 1450, 640, 1180); x.clip();
  const deep = x.createRadialGradient(540, 980, 40, 540, 980, 640); deep.addColorStop(0, '#24121A'); deep.addColorStop(1, '#09050A');
  x.fillStyle = deep; x.fillRect(200, 250, 700, 1250); x.restore();
  for (const [w, lw] of [[640, 8], [604, 2.5]]) { x.beginPath(); mughalArchPath(x, 540, 1450, w, 1180 - (640 - w)); x.strokeStyle = MG.gold; x.lineWidth = lw; x.stroke(); }
  for (const cx of [60, 1020]) {
    x.beginPath(); mughalArchPath(x, cx, 1400, 280, 700); x.fillStyle = '#2C1418'; x.fill();
    const lamp = x.createRadialGradient(cx, 1100, 5, cx, 1100, 220); lamp.addColorStop(0, 'rgba(255,200,120,0.9)'); lamp.addColorStop(1, 'rgba(255,170,90,0)');
    x.save(); x.beginPath(); mughalArchPath(x, cx, 1400, 280, 700); x.clip(); x.fillStyle = lamp; x.fillRect(cx - 160, 700, 320, 720);
    jali(x, cx - 140, 720, 280, 300, 40, '#F2D49A', 0.5); x.restore();
    x.beginPath(); mughalArchPath(x, cx, 1400, 280, 700); x.strokeStyle = MG.gold; x.lineWidth = 5; x.stroke();
  }
  // a band of gold work along the top
  x.strokeStyle = 'rgba(217,178,106,0.6)'; x.lineWidth = 3;
  for (let i = 0; i < 30; i++) { const px = -100 + i * 45; x.beginPath(); x.arc(px, 190, 16, Math.PI, 0); x.stroke(); }
  // marble floor with inlay
  const fl = x.createLinearGradient(0, 1450, 0, 2300); fl.addColorStop(0, '#6B5444'); fl.addColorStop(1, '#1C1410');
  x.fillStyle = fl; x.fillRect(-200, 1450, 1480, 900);
  x.strokeStyle = 'rgba(239,230,214,0.15)'; x.lineWidth = 2;
  for (let i = -10; i <= 10; i++) { x.beginPath(); x.moveTo(540 + i * 50, 1450); x.lineTo(540 + i * 260, 2300); x.stroke(); }
  for (let y = 1480, s = 26; y < 2300; s *= 1.22, y += s) { x.beginPath(); x.moveTo(-200, y); x.lineTo(1280, y); x.stroke(); }
}
function mgHallMid(x) {
  for (const px of [150, 930]) pillar(x, px, 220, 1600, 120, '#D8BFA0', '#6A4F3C', MG.gold);
  // garlands of marigold and rose, in swags from pillar to pillar
  for (const [x0, x1, y0, sag, col] of [[150, 930, 250, 140, '#E8892A'], [150, 930, 280, 190, '#B23A52']]) {
    for (let i = 0; i <= 60; i++) {
      const t = i / 60, px = x0 + (x1 - x0) * t, py = y0 + Math.sin(t * Math.PI) * sag;
      x.fillStyle = i % 3 ? col : '#F6E7B0'; x.beginPath(); x.arc(px, py, 9, 0, Math.PI * 2); x.fill();
    }
  }
  for (const px of [150, 930]) for (let i = 0; i < 14; i++) { x.fillStyle = i % 2 ? '#E8892A' : '#F6E7B0'; x.beginPath(); x.arc(px + (px < 540 ? 70 : -70), 270 + i * 22, 8, 0, Math.PI * 2); x.fill(); } // hanging strings
}
function mgHall(cam0, cam1) {
  return (c, u, k, dur) => {
    const cam = filmCamAt(u, dur, cam0, cam1);
    filmDepth(c, cam, 0.25, () => putLayer(c, filmLayer('mg_hall_back', k, mgHallBack)));
    filmDepth(c, cam, 0.25, () => dust(c, u, 60, { x: -100, y: 600, w: 1280, h: 900 }, { x: (y) => (y < 0 ? 0 : 60), w: () => 260 }, 29));
    filmDepth(c, cam, 0.55, () => putLayer(c, filmLayer('mg_hall_mid', k, mgHallMid)));
    filmDepth(c, cam, 1, () => {
      chandelier(c, 250, -80, 330, 104, u, 0.3, 'rgba(255,214,150,A)');
      chandelier(c, 830, -80, 350, 104, u, 1.9, 'rgba(255,214,150,A)');
      chandelier(c, 540, -80, 250, 120, u, 1.1, 'rgba(255,220,160,A)');
      lantern(c, 70, 520, 140, 56, u, 0.4); lantern(c, 1010, 520, 160, 56, u, 2.2);
      petals(c, u, 5, 0.9, 41, true);
    });
  };
}

// ── scene 4: the courtyard at dusk (one shot per function) ──
function mgSky(x, night) {
  const g = x.createLinearGradient(0, -300, 0, night ? 1100 : 1300);
  if (night) { g.addColorStop(0, '#03040C'); g.addColorStop(0.6, '#111433'); g.addColorStop(1, '#2A1F3C'); }
  else { g.addColorStop(0, '#0B0D2A'); g.addColorStop(0.55, '#2E2346'); g.addColorStop(0.85, '#7A4152'); g.addColorStop(1, '#D08A5C'); }
  x.fillStyle = g; x.fillRect(-200, -300, 1480, night ? 1500 : 1700);
  const R = FR(night ? 77 : 55);
  for (let i = 0; i < (night ? 260 : 90); i++) { const sx = -150 + R() * 1380, sy = -250 + R() * (night ? 1100 : 700), r = R() * 1.6 + 0.3; x.fillStyle = `rgba(255,248,230,${0.25 + R() * 0.6})`; x.beginPath(); x.arc(sx, sy, r, 0, Math.PI * 2); x.fill(); }
}
function mgArcade(x) {
  x.translate(0, 200);
  const y0 = 860, y1 = 1060;
  x.fillStyle = '#2A1A24'; x.fillRect(-200, y0, 1480, y1 - y0 + 10);
  // central gateway with a dome, and small pavilions (chhatris)
  x.beginPath(); x.moveTo(420, y0); x.lineTo(420, 760); x.lineTo(660, 760); x.lineTo(660, y0); x.fill();
  x.beginPath(); x.moveTo(440, 760); x.bezierCurveTo(440, 640, 520, 640, 540, 600); x.bezierCurveTo(560, 640, 640, 640, 640, 760); x.fill();
  x.fillRect(537, 560, 6, 44);
  for (const px of [-60, 180, 900, 1140]) { x.fillRect(px - 50, y0 - 60, 100, 60); x.beginPath(); x.arc(px, y0 - 60, 50, Math.PI, 0); x.fill(); }
  // lit arches along the arcade
  for (let i = 0; i < 26; i++) {
    const px = -180 + i * 56; if (px > 400 && px < 680) continue;
    x.fillStyle = `rgba(255,${180 + (i % 3) * 15},110,0.6)`; x.beginPath(); mughalArchPath(x, px, y1 - 24, 22, 70, 3, 0.05); x.fill();
  }
  x.fillStyle = 'rgba(255,200,120,0.9)'; x.beginPath(); mughalArchPath(x, 540, y0 + 10, 120, 200, 5, 0.07); x.fill();
}
const MG_POOL = { top: 1280, bottom: 2120, topW: 150, bottomW: 760 };
function mgGarden(x) {
  // stone walk and the pool's edge
  const ground = x.createLinearGradient(0, 1260, 0, 2300); ground.addColorStop(0, '#4A3A40'); ground.addColorStop(1, '#1A1216');
  x.fillStyle = ground; x.fillRect(-200, 1260, 1480, 1100);
  const { top, bottom, topW, bottomW } = MG_POOL;
  x.fillStyle = '#D9C7A8'; x.beginPath(); x.moveTo(540 - topW / 2 - 14, top); x.lineTo(540 + topW / 2 + 14, top); x.lineTo(540 + bottomW / 2 + 60, bottom + 200); x.lineTo(540 - bottomW / 2 - 60, bottom + 200); x.fill();
  // cypress avenue: big near the camera, small towards the gate
  for (let i = 0; i < 6; i++) {
    const t = i / 5, y = 1060 + (1 - t) * 0, sc = 0.35 + (1 - t) * 1.5;
    for (const side of [-1, 1]) {
      const px = 540 + side * (110 + (1 - t) * 420), base = 1270 + (1 - t) * 620, hh = 240 * sc, ww = 44 * sc;
      x.fillStyle = '#0E1C16'; x.beginPath(); x.moveTo(px, base - hh); x.bezierCurveTo(px + ww, base - hh * 0.6, px + ww * 0.8, base - hh * 0.15, px, base); x.bezierCurveTo(px - ww * 0.8, base - hh * 0.15, px - ww, base - hh * 0.6, px, base - hh); x.fill();
      x.fillStyle = 'rgba(255,190,120,0.12)'; x.beginPath(); x.ellipse(px + side * -ww * 0.3, base - hh * 0.45, ww * 0.35, hh * 0.35, 0, 0, Math.PI * 2); x.fill();
    }
  }
}
function mgCourtyard(cam0, cam1) {
  return (c, u, k, dur) => {
    const cam = filmCamAt(u, dur, cam0, cam1);
    filmDepth(c, cam, 0.05, () => putLayer(c, filmLayer('mg_sky_dusk', k, (x) => mgSky(x, false))));
    filmDepth(c, cam, 0.25, () => putLayer(c, filmLayer('mg_arcade', k, mgArcade)));
    filmDepth(c, cam, 0.7, () => {
      putLayer(c, filmLayer('mg_garden', k, mgGarden));
      const { top, bottom, topW, bottomW } = MG_POOL;
      c.save(); c.beginPath(); c.moveTo(540 - topW / 2, top); c.lineTo(540 + topW / 2, top); c.lineTo(540 + bottomW / 2, bottom); c.lineTo(540 - bottomW / 2, bottom); c.closePath(); c.clip();
      const wat = c.createLinearGradient(0, top, 0, bottom); wat.addColorStop(0, '#C9885C'); wat.addColorStop(0.3, '#4A3048'); wat.addColorStop(1, '#0C1424');
      c.fillStyle = wat; c.fillRect(0, top, FILM_W, bottom - top);
      // the gate's reflection, broken by ripples
      for (let y = top; y < bottom; y += 6) {
        const d = (y - top) / (bottom - top), off = Math.sin(y * 0.09 + u * 2.4) * (2 + d * 10);
        c.fillStyle = `rgba(255,200,120,${(0.5 * (1 - d)).toFixed(3)})`; c.fillRect(540 - 50 - d * 40 + off, y, 100 + d * 80, 3);
      }
      c.restore();
      // fountains down the middle of the pool: arcs of droplets, small in the distance
      c.save(); c.globalCompositeOperation = 'lighter';
      for (let j = 0; j < 5; j++) {
        const d = j / 4, fy = top + 60 + Math.pow(d, 1.6) * (bottom - top - 160), sc = 0.3 + d * 1.1, R = FR(90 + j);
        for (let i = 0; i < 46; i++) {
          const life = 1.3, ph = R(), tt = ((u + ph * life) % life) / life, ang = (R() - 0.5) * 0.7, v = 260 * sc;
          const px = 540 + Math.sin(ang) * v * tt, py = fy - (Math.cos(ang) * v * tt - 0.5 * 420 * sc * tt * tt);
          c.fillStyle = `rgba(230,240,255,${(0.6 * (1 - tt)).toFixed(3)})`; c.beginPath(); c.arc(px, py, 1.6 * sc + 0.6, 0, Math.PI * 2); c.fill();
        }
        const glow = c.createRadialGradient(540, fy, 0, 540, fy, 50 * sc); glow.addColorStop(0, 'rgba(200,220,255,0.3)'); glow.addColorStop(1, 'rgba(200,220,255,0)');
        c.fillStyle = glow; c.beginPath(); c.arc(540, fy, 50 * sc, 0, Math.PI * 2); c.fill();
      }
      // floating diyas along both edges
      for (let i = 0; i < 6; i++) {
        const d = i / 5, y = top + 40 + Math.pow(d, 1.5) * (bottom - top - 80), half = (topW + (bottomW - topW) * ((y - top) / (bottom - top))) / 2 - 24 - d * 20;
        for (const side of [-1, 1]) {
          const px = 540 + side * half, fl = 0.8 + 0.2 * Math.sin(u * 8 + i * 1.7 + side);
          const gg = c.createRadialGradient(px, y, 0, px, y, 30 + d * 50); gg.addColorStop(0, `rgba(255,190,100,${0.7 * fl})`); gg.addColorStop(1, 'rgba(255,190,100,0)');
          c.fillStyle = gg; c.beginPath(); c.arc(px, y, 30 + d * 50, 0, Math.PI * 2); c.fill();
        }
      }
      c.restore();
    });
    // twinkling stars and the first fireflies in the cypresses
    filmDepth(c, cam, 0.05, () => { const R = FR(5); c.save(); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 40; i++) { const sx = R() * 1080, sy = R() * 500, tw = 0.5 + 0.5 * Math.sin(u * (1 + R() * 2) + i); c.fillStyle = `rgba(255,250,235,${(0.6 * tw).toFixed(2)})`; c.beginPath(); c.arc(sx, sy, 1.8, 0, Math.PI * 2); c.fill(); } c.restore(); });
  };
}

// ── scene 5: the palace under the stars ──
function mgPalace(x, lit) {
  x.translate(0, 150); // the palace sits low, the sky above it is for the words
  let S = '#1A1424';
  if (lit) { S = x.createLinearGradient(0, 480, 0, 1350); S.addColorStop(0, '#F3E6CF'); S.addColorStop(0.55, '#E2C49A'); S.addColorStop(1, '#A8744A'); }
  const E = lit ? '#6A4A36' : '#120E1A';
  const body = (fill) => {
    x.fillStyle = fill;
    x.fillRect(60, 1240, 960, 110); // plinth
    x.fillRect(250, 900, 580, 340); // main hall
    x.beginPath(); x.moveTo(330, 900); x.bezierCurveTo(300, 760, 420, 640, 540, 560); x.bezierCurveTo(660, 640, 780, 760, 750, 900); x.fill(); // onion dome
    x.fillRect(470, 880, 140, 30); x.fillRect(536, 480, 8, 90); x.beginPath(); x.arc(540, 478, 10, 0, Math.PI * 2); x.fill();
    for (const px of [300, 780]) { x.fillRect(px - 45, 840, 90, 60); x.beginPath(); x.arc(px, 840, 45, Math.PI, 0); x.fill(); x.fillRect(px - 2, 770, 4, 28); }
    for (const px of [120, 960]) { // minarets
      x.fillRect(px - 26, 640, 52, 600);
      for (const yy of [820, 1000]) x.fillRect(px - 36, yy, 72, 14);
      x.fillRect(px - 34, 620, 68, 22); x.beginPath(); x.arc(px, 620, 32, Math.PI, 0); x.fill(); x.fillRect(px - 2, 560, 4, 30);
    }
  };
  body(S);
  if (lit) { // shading: the dome's roundness, the hall's edges
    const dg = x.createLinearGradient(330, 0, 750, 0); dg.addColorStop(0, 'rgba(90,60,50,0.35)'); dg.addColorStop(0.45, 'rgba(255,255,255,0)'); dg.addColorStop(1, 'rgba(90,60,50,0.4)');
    x.fillStyle = dg; x.beginPath(); x.moveTo(330, 900); x.bezierCurveTo(300, 760, 420, 640, 540, 560); x.bezierCurveTo(660, 640, 780, 760, 750, 900); x.fill();
  }
  // iwans: the great arch and smaller arches (dark recesses that light up later)
  x.fillStyle = E;
  x.beginPath(); mughalArchPath(x, 540, 1240, 190, 300, 5, 0.06); x.fill();
  for (const px of [340, 740]) for (const yy of [1080, 1240]) { x.beginPath(); mughalArchPath(x, px, yy, 90, 140, 3, 0.05); x.fill(); }
  x.strokeStyle = lit ? 'rgba(140,106,46,0.7)' : 'rgba(60,45,70,0.6)'; x.lineWidth = 3; x.strokeRect(250, 900, 580, 340);
}
const MG_WINDOWS = [[540, 1390, 190, 300, 5], [340, 1230, 90, 140, 3], [740, 1230, 90, 140, 3], [340, 1390, 90, 140, 3], [740, 1390, 90, 140, 3]];
function mgGardenFront(x) {
  const g = x.createLinearGradient(0, 1490, 0, 2300); g.addColorStop(0, '#120E18'); g.addColorStop(1, '#050408');
  x.fillStyle = g; x.fillRect(-200, 1490, 1480, 900);
  x.fillStyle = '#0A0F0C';
  for (const [px, hh, ww] of [[-30, 900, 110], [1110, 900, 110], [150, 520, 60], [930, 520, 60]]) {
    const base = 2150; x.beginPath(); x.moveTo(px, base - hh); x.bezierCurveTo(px + ww, base - hh * 0.6, px + ww * 0.8, base - hh * 0.15, px, base); x.bezierCurveTo(px - ww * 0.8, base - hh * 0.15, px - ww, base - hh * 0.6, px, base - hh); x.fill();
  }
  x.fillStyle = '#0D1410'; x.fillRect(-200, 1700, 1480, 600);
}
function mgFinale(c, u, k, dur) {
  const cam = filmCamAt(u, dur, { z: 1.18, cy: 1000, y: 30 }, { z: 1.0, cy: 1000 }, easeOut);
  filmDepth(c, cam, 0.05, () => {
    putLayer(c, filmLayer('mg_sky_night', k, (x) => mgSky(x, true)));
    // a crescent moon
    c.save(); c.fillStyle = '#F6EED8'; c.beginPath(); c.arc(870, 720, 34, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#0B0C1E'; c.beginPath(); c.arc(883, 711, 31, 0, Math.PI * 2); c.fill(); c.restore();
  });
  const wash = easeInOut(clamp((u - 1.2) / 3, 0, 1));
  filmDepth(c, cam, 0.35, () => {
    putLayer(c, filmLayer('mg_palace_dark', k, (x) => mgPalace(x, false)));
    if (wash > 0) { c.save(); c.globalAlpha = 0.85 * wash; putLayer(c, filmLayer('mg_palace_lit', k, (x) => mgPalace(x, true))); c.restore(); }
    // arches light up one by one, then the whole palace is washed in warm light from below
    c.save(); c.globalCompositeOperation = 'lighter';
    MG_WINDOWS.forEach(([x0, base, w, h, lobes], i) => {
      const a = easeOut(clamp((u - 0.6 - i * 0.35) / 0.8, 0, 1)); if (!a) return;
      c.fillStyle = `rgba(255,196,110,${0.85 * a})`; c.beginPath(); mughalArchPath(c, x0, base, w, h, lobes, 0.06); c.fill();
    });
    const up = c.createLinearGradient(0, 1500, 0, 650); up.addColorStop(0, `rgba(255,190,110,${0.35 * wash})`); up.addColorStop(1, 'rgba(255,190,110,0)');
    c.fillStyle = up; c.fillRect(0, 650, 1080, 850);
    c.restore();
  });
  filmDepth(c, cam, 1, () => {
    putLayer(c, filmLayer('mg_garden_front', k, mgGardenFront));
    // fireflies in the garden (below the words)
    const R = FR(61); c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 46; i++) {
      const bx = R() * 1080, by = 1500 + R() * 420, ph = R() * 6, x = bx + Math.sin(u * 0.4 + ph) * 40, y = by + Math.sin(u * 0.6 + ph * 2) * 26, b = Math.max(0, Math.sin(u * 1.6 + ph * 3));
      const g = c.createRadialGradient(x, y, 0, x, y, 12); g.addColorStop(0, `rgba(255,240,170,${0.9 * b})`); g.addColorStop(1, 'rgba(255,240,170,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, 12, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  });
  // the closing glow before the fade
  if (u > dur - 2.2) filmBloom(c, 0.35 * Math.sin(clamp((u - (dur - 2.2)) / 2.2, 0, 1) * Math.PI));
}

FILMS.mughal = {
  scenes: {
    opening: { draw: mgOpening, dur: 5, area: [0.1, 0.72, 0.9, 0.9], still: 4.6, tin: 'dark', vignette: 0.6 },
    doors: { draw: mgDoorsScene, dur: 7.5, area: [0.08, 0.72, 0.92, 0.94], still: 6, tout: 'bloom', vignette: 0.5 },
    hall: { draw: mgHall({ z: 1.03, cy: 960, x: -36 }, { z: 1.09, cy: 960, x: 36 }), dur: 6.5, area: [0.23, 0.38, 0.77, 0.72], still: 4, tin: 'bloom', vignette: 0.45 },
    hall_left: { draw: mgHall({ z: 1.1, cy: 960, x: 80 }, { z: 1.15, cy: 960, x: 50 }), dur: 6, area: [0.23, 0.36, 0.77, 0.74], still: 4, vignette: 0.45 },
    hall_right: { draw: mgHall({ z: 1.1, cy: 960, x: -80 }, { z: 1.15, cy: 960, x: -50 }), dur: 6, area: [0.23, 0.36, 0.77, 0.74], still: 4, tout: 'dark', vignette: 0.45 },
    courtyard: { draw: mgCourtyard({ z: 1.02, cy: 1300 }, { z: 1.1, cy: 1300, y: -24 }), dur: 7.5, area: [0.08, 0.06, 0.92, 0.38], still: 5, tin: 'dark', vignette: 0.4 },
    finale: { draw: mgFinale, dur: 8, area: [0.08, 0.06, 0.92, 0.32], still: 5.5, tout: 'dark', vignette: 0.4 },
  },
};

// the film as a story: one page per scene, the person's details in each, one courtyard shot per function
const FILM_STORIES = [{
  id: 'film_mughal_palace', source: 'film', film: 'mughal', name: 'Royal Mughal Palace (cinematic film)',
  description: 'A short film: golden light in a dark palace, carved doors opening, a chandelier-lit hall, a fountain courtyard at dusk, and the palace lighting up under the stars.',
  tags: ['mughal', 'palace', 'royal', 'film', 'cinematic'],
  fonts: { display: 'Cinzel', script: 'Pinyon Script', body: 'Cormorant Garamond', serifBody: 'Cormorant Garamond' },
  palette: { accent: '#E6C47E', ink: '#F4EBDA', muted: '#D9C7A8', line: '#C9A45C' },
  posterArea: [0.23, 0.38, 0.77, 0.72], defaults: { bismillah_arabic: BISMILLAH },
  scenes: [
    { id: 'bismillah', scene: 'opening', delay: 2.6, reveal: 'rise', flow: [{ kind: 'text', keys: ['bismillah_arabic'], role: 'arabic', fontKey: 'arabic', size: 86 }, { kind: 'text', keys: ['bismillah_line1'], role: 'heading', fontKey: 'script', size: 84 }, { kind: 'text', keys: ['bismillah_line2'], role: 'message', fontKey: 'serifBody', size: 44 }] },
    { id: 'invite', scene: 'doors', delay: 3.5, reveal: 'rise', flow: [{ kind: 'text', keys: ['invite_label'], role: 'pre', fontKey: 'display', upper: true, size: 38 }, { kind: 'text', keys: ['invite_hosts'], role: 'heading', fontKey: 'display', upper: false, size: 64 }, { kind: 'text', keys: ['invite_line1', 'invite_line2'], role: 'message', fontKey: 'serifBody', size: 48 }] },
    { id: 'couple', scene: 'hall', delay: 1.1, reveal: 'rise', flow: [{ kind: 'text', keys: ['couple_title'], role: 'pre', fontKey: 'display', upper: true, size: 38 }, { kind: 'text', keys: ['groom_short', 'couple_joiner', 'bride_short'], role: 'names', fontKey: 'script', size: 150 }, { kind: 'text', keys: ['couple_line'], role: 'pre', fontKey: 'display', upper: true, size: 34 }] },
    { id: 'groom', scene: 'hall_left', delay: 0.8, reveal: 'rise', flow: [{ kind: 'text', keys: ['groom_label'], role: 'pre', fontKey: 'display', upper: true, size: 38 }, { kind: 'text', keys: ['groom_name'], role: 'names', fontKey: 'script', size: 118 }, { kind: 'text', keys: ['groom_relation'], role: 'pre', fontKey: 'display', upper: true, size: 36 }, { kind: 'text', keys: ['groom_parents_label'], role: 'pre', fontKey: 'display', upper: true, size: 36 }, { kind: 'text', keys: ['groom_father'], role: 'heading', fontKey: 'serifBody', size: 64 }] },
    { id: 'bride', scene: 'hall_right', delay: 0.8, reveal: 'rise', flow: [{ kind: 'text', keys: ['bride_label'], role: 'pre', fontKey: 'display', upper: true, size: 38 }, { kind: 'text', keys: ['bride_name'], role: 'names', fontKey: 'script', size: 118 }, { kind: 'text', keys: ['bride_relation'], role: 'pre', fontKey: 'display', upper: true, size: 36 }, { kind: 'text', keys: ['bride_parents_label'], role: 'pre', fontKey: 'display', upper: true, size: 36 }, { kind: 'text', keys: ['bride_father'], role: 'heading', fontKey: 'serifBody', size: 64 }] },
    { id: 'events' },
    { id: 'closing', scene: 'finale', delay: 1.6, reveal: 'rise', flow: [{ kind: 'text', keys: ['closing_line'], role: 'message', fontKey: 'serifBody', size: 50 }, { kind: 'text', keys: ['compliments_label'], role: 'pre', fontKey: 'display', upper: true, size: 34 }, { kind: 'text', keys: ['compliments'], role: 'names', fontKey: 'script', size: 84 }] },
  ],
  events: { base: { id: 'event', scene: 'courtyard', delay: 1.1, reveal: 'rise', flow: [{ kind: 'text', keys: ['title'], role: 'heading', fontKey: 'script', size: 110 }, { kind: 'text', keys: ['date'], role: 'date', fontKey: 'display', upper: true, size: 60 }, { kind: 'text', keys: ['time'], role: 'time', fontKey: 'display', upper: true, size: 44 }, { kind: 'divider' }, { kind: 'text', keys: ['venue'], role: 'venue', fontKey: 'display', upper: true, size: 66 }, { kind: 'text', keys: ['address1', 'address2'], role: 'address', fontKey: 'serifBody', size: 40 }] }, variants: [] },
}];
// fill in each scene's length, picture area and the film it belongs to, so the story code needs nothing new
for (const s of FILM_STORIES) {
  const fill = (sd) => { const fs = FILMS[s.film].scenes[sd.scene]; Object.assign(sd, { film: s.film, dur: fs.dur, area: fs.area, areaFull: fs.area, palette: null, pictures: [], cut: false }); };
  s.scenes.filter((sd) => sd.scene).forEach(fill); fill(s.events.base);
}

// ── the same film on the existing painted backgrounds: their artwork, our camera, light, particles and words ──
// Opening   moonlit arch, emerging from darkness as a golden light rises; dust in the beam; the camera pushes in
// Doors     the royal doors swing open; light pours through, petals drift past the lens
// Hall      the chandelier hall: a slow glide, light catching the gold, petals; the groom and bride from either side
// Courtyard the Mughal courtyard with lanterns: fireflies and a slow dolly, one shot per function
// Finale    the palace at night: the camera pulls back, fireflies, a last warm glow and a fade to black
const mgv = (file, from, until) => ({ file: `qi/bg/${file}.mp4`, hd: file, from, until });
FILMS.mughal_live = {
  scenes: {
    opening: { dur: 6, area: [0.1574, 0.3, 0.8426, 0.72], still: 5, vignette: 0.45, video: mgv('il_moonlit_arch', 32.032, 38.038),
      draw: filmOnVideo({ z: 1.0 }, { z: 1.07, y: 10 }, (c, u) => {
        const rev = easeInOut(clamp((u - 0.3) / 2.6, 0, 1));
        filmDarkReveal(c, 540, 820, 160 + 1300 * rev, 0.55 + 0.4 * (1 - rev));
        filmGlow(c, 540, 760, 560, 0.18 + 0.32 * (1 - rev) * Math.min(1, u / 0.8));
        rays(c, 540, 520, 1300, 0.8, 12, 'rgba(255,214,150,A)', 0.09 * Math.min(1, u / 1.5), u, 5);
        dust(c, u, 110, { x: 180, y: 360, w: 720, h: 1200 }, { x: () => 540, w: (y) => 140 + (y - 360) * 0.3 }, 11);
      }) },
    doors: { dur: 11, area: [0.1852, 0.2339, 0.8148, 0.4109], still: 8, tout: 'bloom', vignette: 0.35, video: mgv('il_royal_doors', 0, 11.011),
      draw: filmOnVideo({ z: 1.0 }, { z: 1.06 }, (c, u) => {
        const open = easeInOut(clamp((u - 2.2) / 2.4, 0, 1));
        rays(c, 540, 820, 1200, 0.9, 14, 'rgba(255,226,180,A)', 0.08 * open, u, 9);
        filmGlow(c, 540, 900, 520, 0.12 * open, '255,236,200');
        if (u > 3.2) { c.save(); c.globalAlpha = Math.min(1, (u - 3.2) / 1.2); petals(c, u - 3.2, 7, 0.95, 21, true); petals(c, u - 3.2, 9, 0.5, 23, true); c.restore(); }
      }) },
    hall: { dur: 8, area: [0.2407, 0.2891, 0.7593, 0.5268], still: 5, tin: 'bloom', vignette: 0.35, video: mgv('il_valima_hall', 0, 8.008),
      draw: filmOnVideo({ z: 1.02, x: -24 }, { z: 1.06, x: 24 }, (c, u) => {
        lightSweep(c, u, 2.4, 3.2, 0.16);
        dust(c, u, 70, { x: 80, y: 80, w: 920, h: 700 }, null, 29, '255,236,200');
        petals(c, u, 5, 0.9, 41, true);
      }) },
    hall_left: { dur: 7, area: [0.2407, 0.2661, 0.7593, 0.6227], still: 4.5, vignette: 0.35, video: mgv('il_valima_hall', 0, 7.007),
      draw: filmOnVideo({ z: 1.07, x: 50 }, { z: 1.07, x: 18 }, (c, u) => { dust(c, u, 60, { x: 80, y: 80, w: 920, h: 700 }, null, 31, '255,236,200'); petals(c, u, 4, 0.9, 43, true); }) },
    hall_right: { dur: 7, area: [0.2407, 0.2661, 0.7593, 0.6227], still: 4.5, vignette: 0.35, video: mgv('il_valima_hall', 0, 7.007),
      draw: filmOnVideo({ z: 1.07, x: -50 }, { z: 1.07, x: -18 }, (c, u) => { dust(c, u, 60, { x: 80, y: 80, w: 920, h: 700 }, null, 33, '255,236,200'); petals(c, u, 4, 0.9, 47, true); }) },
    courtyard: { dur: 10, area: [0.1574, 0.3943, 0.8426, 0.8021], still: 6, vignette: 0.3, video: mgv('il_mughal_courtyard', 0, 10.01),
      draw: filmOnVideo({ z: 1.0, cy: 700 }, { z: 1.05, cy: 700, y: -14 }, (c, u) => {
        fireflies(c, u, 26, { x: 40, y: 1560, w: 1000, h: 320 }, 71);
        for (const [lx, ly] of [[150, 470], [930, 470]]) filmGlow(c, lx, ly, 120, 0.16 + 0.06 * Math.sin(u * 6 + lx), '255,190,110');
      }) },
    finale: { dur: 9, area: [0.1574, 0.3755, 0.8426, 0.7229], still: 6, tout: 'dark', vignette: 0.35, video: mgv('il_moonlit_arch', 33.367, 42.376),
      draw: filmOnVideo({ z: 1.1, cy: 900 }, { z: 1.0, cy: 900 }, (c, u, k, dur) => {
        rays(c, 540, 520, 1300, 0.8, 12, 'rgba(255,214,150,A)', 0.07, u, 5);
        dust(c, u, 70, { x: 180, y: 360, w: 720, h: 1200 }, null, 13);
        if (u > dur - 2.4) filmBloom(c, 0.3 * Math.sin(clamp((u - (dur - 2.4)) / 2.4, 0, 1) * Math.PI));
      }, easeOut) },
  },
};
// the main film: the drawn version stays as "Mughal Night Palace"
FILM_STORIES[0].name = 'Mughal Night Palace (drawn film)';
FILM_STORIES.unshift({
  ...JSON.parse(JSON.stringify({ ...FILM_STORIES[0], scenes: undefined, events: undefined })),
  id: 'film_mughal_royal', film: 'mughal_live', name: 'Royal Mughal Palace (cinematic film)',
  description: 'A short film on painted palace scenes: darkness giving way to golden light, the royal doors opening, the chandelier hall, the lantern courtyard, and the palace at night.',
  posterArea: [0.2407, 0.2891, 0.7593, 0.5268],
  // the painted scenes are ivory marble, not night: deep maroon and antique bronze read on them (pale gold did not)
  palette: { accent: '#7A1F2B', ink: '#3A2414', muted: '#5C3F28', line: '#9A7436' },
  scenes: JSON.parse(JSON.stringify(FILM_STORIES[0].scenes)).map((sd) => ({ ...sd, film: 'mughal_live' })),
  events: { base: { ...JSON.parse(JSON.stringify(FILM_STORIES[0].events.base)), film: 'mughal_live' }, variants: [] },
});
{
  const s = FILM_STORIES[0];
  const fill = (sd) => { const fs = FILMS.mughal_live.scenes[sd.scene]; Object.assign(sd, { film: 'mughal_live', dur: fs.dur, area: fs.area, areaFull: fs.area, video: fs.video }); };
  s.scenes.filter((sd) => sd.scene).forEach(fill); fill(s.events.base);
  // the moment each painted scene is ready for words (doors open at about 4.6 s)
  s.scenes.find((sd) => sd.id === 'invite').delay = 4.9;
}
// the short cut (about 40–55 s, for a WhatsApp status or a quick share): the same painted film, the two family
// pages left out, each shot a little tighter. The doors still open fully before the words; every page keeps at
// least 4 s of reading time after its last line arrives.
{
  const full = FILM_STORIES[0];
  const TIGHT = { bismillah: [5.5, 2.2], invite: [10, 4.9], couple: [7, 1], closing: [7.5, 1.4] }; // [length, words at]
  const short = JSON.parse(JSON.stringify(full));
  Object.assign(short, { id: 'film_mughal_royal_short', name: 'Royal Mughal Palace (short film)',
    description: 'The Royal Mughal film in under a minute: golden light, the royal doors, the couple in the chandelier hall, one courtyard shot per function and the palace at night.' });
  short.scenes = short.scenes.filter((sd) => sd.id === 'events' || TIGHT[sd.id]);
  for (const sd of short.scenes) if (TIGHT[sd.id]) Object.assign(sd, { dur: TIGHT[sd.id][0], delay: TIGHT[sd.id][1], speed: 1.6 });
  Object.assign(short.events.base, { dur: 8, delay: 0.8, speed: 1.6 });
  FILM_STORIES.splice(1, 0, short);
}
