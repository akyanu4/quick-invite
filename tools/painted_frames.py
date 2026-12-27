#!/usr/bin/env python3
"""Painted frame designs: a still painting (a decorated frame with a plain panel in the middle) becomes an animated
video design for the Studio.

Rules, so a new painting needs no hand-set numbers:
  * the words' area is MEASURED: the largest calm rectangle (low local detail, no edges) near the middle of the
    painting, pulled in a little so words keep clear of the frame line;
  * the motion lives only on the decoration: the border sways gently (wind), highlights on pearls, crystals and
    metal twinkle, a soft light sweep crosses the border, warm light sources (lanterns, candles) flicker and cool
    ones (the moon) glow; the plain panel stays still, so the words sit on a quiet surface.

  python3 tools/painted_frames.py measure IMAGE [OUT.png]       draws what it measured
  python3 tools/painted_frames.py build CONFIG.json             videos, posters and the story entries
"""
import json, math, os, subprocess, sys
from pathlib import Path
import cv2
import numpy as np

W, H, FPS = 1080, 1920, 30


def load(path):
    im = cv2.imread(str(path), cv2.IMREAD_COLOR)
    if im is None:
        raise SystemExit(f"can't read {path}")
    return cv2.resize(im, (W, H), interpolation=cv2.INTER_LANCZOS4)


def detail_map(im, scale=3):
    """Local detail at 1/scale size: luminance spread in a small window plus edge strength (0..255)."""
    small = cv2.resize(im, (W // scale, H // scale), interpolation=cv2.INTER_AREA)
    g = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32)
    mu = cv2.blur(g, (9, 9)); sd = np.sqrt(np.maximum(0, cv2.blur(g * g, (9, 9)) - mu * mu))
    ed = cv2.blur(cv2.Canny(small, 40, 110).astype(np.float32), (9, 9))
    return sd * 2.2 + ed * 0.35


def max_rect(mask, wide=1.5):
    """The best all-true axis-aligned rectangle in a boolean matrix (histogram method): x0, y0, x1, y1. Words need
    width more than height, so a rectangle scores width**wide x height (inside an oval glow: wider and shorter)."""
    h, w = mask.shape; heights = np.zeros(w, int); best = (0, 0, 0, 0, 0)
    for y in range(h):
        heights = np.where(mask[y], heights + 1, 0); st = []
        for x in range(w + 1):
            cur = heights[x] if x < w else 0
            while st and heights[st[-1]] >= cur:
                top = st.pop(); hh = heights[top]; left = st[-1] + 1 if st else 0; area = hh * (x - left) ** wide
                if area > best[0]: best = (area, left, y - hh + 1, x, y + 1)
            st.append(x)
    return best[1:]


def measure(im, calm_below=9.0):
    """The plain panel: its rectangle (fractions of the frame), the words' area inside it, and its tone."""
    scale = 3; d = detail_map(im, scale)
    calm = d < calm_below
    # only the middle can be the panel: borders that happen to be plain (a wall, the sky) are not the words' place
    hh, ww = calm.shape; edge = np.zeros_like(calm); edge[int(hh * .06):int(hh * .94), int(ww * .08):int(ww * .92)] = True
    calm &= edge
    calm = cv2.morphologyEx(calm.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)).astype(bool)
    x0, y0, x1, y1 = max_rect(calm)
    px = [x0 * scale / W, y0 * scale / H, x1 * scale / W, y1 * scale / H]
    # the words keep clear of the frame line: 7% of the panel's width at the sides, 5% of its height top and bottom
    mx, my = (px[2] - px[0]) * 0.07, (px[3] - px[1]) * 0.05
    area = [round(px[0] + mx, 4), round(px[1] + my, 4), round(px[2] - mx, 4), round(px[3] - my, 4)]
    roi = im[int(px[1] * H):int(px[3] * H), int(px[0] * W):int(px[2] * W)]
    lum = float(cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY).mean()) / 255
    return {"panel": [round(v, 4) for v in px], "area": area, "tone": "light" if lum > 0.5 else "dark", "lum": round(lum, 3), "detail": d, "scale": scale}


def draw_measure(im, m, out):
    v = im.copy()
    P = m["panel"]; A = m["area"]
    cv2.rectangle(v, (int(P[0] * W), int(P[1] * H)), (int(P[2] * W), int(P[3] * H)), (0, 200, 0), 6)
    cv2.rectangle(v, (int(A[0] * W), int(A[1] * H)), (int(A[2] * W), int(A[3] * H)), (0, 0, 255), 4)
    cv2.imwrite(str(out), cv2.resize(v, (W // 2, H // 2)))



# ── motion ──
def border_weight(m, grow=0.02, soft=70):
    """1 on the decoration, 0 on the plain panel (and a margin around it, so the frame line stays straight)."""
    P = m["panel"]; w = np.ones((H, W), np.float32)
    x0, y0, x1, y1 = int((P[0] - grow) * W), int((P[1] - grow) * H), int((P[2] + grow) * W), int((P[3] + grow) * H)
    w[max(0, y0):y1, max(0, x0):x1] = 0
    return cv2.GaussianBlur(w, (0, 0), soft)


def smooth_field(seed, cell=220):
    rng = np.random.default_rng(seed)
    f = rng.random((H // cell + 3, W // cell + 3)).astype(np.float32)
    return cv2.resize(f, (W, H), interpolation=cv2.INTER_CUBIC)


def find_glints(im, wb, n=110, seed=1):
    """Highlights on pearls, crystals and metal: small, very bright local peaks on the decoration."""
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32)
    top = cv2.GaussianBlur(g, (0, 0), 2) - cv2.GaussianBlur(g, (0, 0), 9)  # small bright spots, not bright areas
    top[wb < 0.6] = 0
    peaks = (top == cv2.dilate(top, np.ones((25, 25), np.uint8))) & (top > np.percentile(top[wb >= 0.6], 99.3)) & (g > 200)
    ys, xs = np.nonzero(peaks)
    order = np.argsort(-top[ys, xs])[: n]
    rng = np.random.default_rng(seed)
    return [(int(xs[i]), int(ys[i]), rng.uniform(0, 6.283), rng.uniform(2.2, 4.8), rng.uniform(16, 34)) for i in order]


def star(size):
    s = int(size * 2) | 1; c = s // 2; y, x = np.mgrid[:s, :s].astype(np.float32) - c
    r = np.hypot(x, y)
    core = np.exp(-(r / (size * 0.12)) ** 2)
    rays = np.exp(-(np.abs(x) / 1.4) ** 2) * np.exp(-(np.abs(y) / (size * 0.55)) ** 2) + np.exp(-(np.abs(y) / 1.4) ** 2) * np.exp(-(np.abs(x) / (size * 0.55)) ** 2)
    diag = (np.exp(-((x - y) / 1.6) ** 2) + np.exp(-((x + y) / 1.6) ** 2)) * np.exp(-(r / (size * 0.28)) ** 2) * 0.45
    return np.clip(core + rays * 0.85 + diag, 0, 1)


def light_sources(im, wb):
    """Warm lights (lanterns, candles) that flicker and cool round lights (the moon) that glow, on the decoration."""
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    hgt = hsv[..., 2] > 235
    warm = (hgt & (hsv[..., 0] >= 8) & (hsv[..., 0] <= 32) & (hsv[..., 1] > 60) & (wb > 0.5)).astype(np.uint8)
    cool = (hgt & (hsv[..., 1] < 40) & (wb > 0.5)).astype(np.uint8)
    val = hsv[..., 2].astype(np.float32)
    def blobs(mask, amin, amax, round_only=False):
        n, lab, st, _ = cv2.connectedComponentsWithStats(mask, 8); out = np.zeros(mask.shape, np.float32)
        for i in range(1, n):
            a = st[i, cv2.CC_STAT_AREA]; w, h = st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]
            if not (amin <= a <= amax and (not round_only or (0.7 < w / max(1, h) < 1.4 and a > 0.55 * w * h))): continue
            # a light glows against darker surroundings (a flower's yellow centre on white petals does not)
            blob = (lab == i).astype(np.uint8); ring = cv2.dilate(blob, np.ones((41, 41), np.uint8)) - cv2.dilate(blob, np.ones((9, 9), np.uint8))
            if val[ring > 0].mean() < val[blob > 0].mean() - 70: out[blob > 0] = 1
        return out
    warmm = cv2.GaussianBlur(blobs(warm, 30, 9000), (0, 0), 18)
    coolm = cv2.GaussianBlur(blobs(cool, 1500, 60000, True), (0, 0), 28)
    # lamps read as lamps only in a night or dark scene; in a bright pastel painting a warm bright spot is a highlight
    # on a flower or on gold, and the twinkles already cover it
    if val[wb > 0.5].mean() > 150: warmm = warmm * 0
    return warmm, coolm


def render(im, m, cfg, out_hd, out_small, seconds=16.0):
    rng = np.random.default_rng(cfg.get("seed", 7))
    wb = border_weight(m)
    # what the wind moves: the whole decoration (flowers and ribbons all round), or only the soft zones the design
    # names (garlands, drapes) so stone and metal stay still; a hanging strand swings more toward its free end
    zw = wb.copy()
    if cfg.get("sway_zones"):
        zw = np.zeros((H, W), np.float32)
        for z in cfg["sway_zones"]:
            x0, y0, x1, y1 = [int(v * (W if i % 2 == 0 else H)) for i, v in enumerate(z["box"])]
            k = np.ones((y1 - y0, x1 - x0), np.float32)
            if z.get("hang"): k *= np.linspace(0.15, 1.0, y1 - y0, dtype=np.float32)[:, None]
            zw[y0:y1, x0:x1] = np.maximum(zw[y0:y1, x0:x1], k)
        zw = cv2.GaussianBlur(zw, (0, 0), 25) * wb
    sway = cfg.get("sway", 1.0) * 4.0  # pixels at 1080 wide: enough to feel alive, too little to bend the frame
    f1, f2 = smooth_field(cfg.get("seed", 7)) * 6.283, smooth_field(cfg.get("seed", 7) + 1) * 6.283
    gx, gy = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
    glints = find_glints(im, wb, n=cfg.get("glints", 110), seed=cfg.get("seed", 7))
    tint = np.array(cfg.get("glint_bgr", [235, 245, 255]), np.float32) / 255
    stars = {}
    warmm, coolm = light_sources(im, wb)
    diag = (gx * 0.55 + gy * 0.85) / (W * 0.55 + H * 0.85)
    base = im.astype(np.float32)
    # a dark-toned panel that is only mid-dark (light words reach under 4.5:1 on it) is deepened, the panel alone,
    # until light words read well; the decoration keeps its own colours
    if m["tone"] == "dark" and m["lum"] > 0.38:
        k = 0.38 / m["lum"]; panel = (1 - wb)[..., None]
        base = base * (1 - panel * (1 - k))
    frames = int(seconds * FPS)
    enc = lambda out, size, crf: subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-vf", f"scale={size[0]}:{size[1]}:flags=lanczos", "-c:v", "libx264", "-preset", "medium", "-crf", str(crf), *(["-maxrate", "1000k", "-bufsize", "2000k"] if size[0] < W else ["-maxrate", "4500k", "-bufsize", "9000k"]), "-pix_fmt", "yuv420p", "-movflags", "+faststart", out + ".part.mp4"], stdin=subprocess.PIPE)
    ph, ps = enc(out_hd, (W, H), 21), enc(out_small, (540, 960), 24)
    still = None
    for k in range(frames):
        t = k / FPS
        # wind: a slow wave through the decoration (two periods that both divide the loop: it plays seamlessly)
        a = 2 * math.pi * t / (seconds / 2); b = 2 * math.pi * t / (seconds / 3)
        dx = sway * zw * (np.sin(a + f1) * 0.7 + np.sin(b + f2) * 0.3)
        dy = sway * 0.55 * zw * np.cos(a * 1.0 + f2)
        fr = cv2.remap(base, gx + dx, gy + dy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        # light sweep across the decoration, once per loop
        c = -0.25 + 1.5 * ((t / seconds) % 1.0)
        band = np.exp(-((diag - c) / 0.07) ** 2) * wb * cfg.get("sweep", 0.16)
        fr = fr + (255 - fr) * band[..., None]
        # lanterns flicker, the moon breathes
        if warmm.any():
            fl = 0.10 * (math.sin(t * 7.1) * 0.5 + math.sin(t * 12.7 + 1) * 0.3 + math.sin(t * 3.3) * 0.2)
            fr = fr + (255 - fr) * (warmm * (0.18 + fl))[..., None] * np.array([0.55, 0.8, 1.0], np.float32)
        if coolm.any():
            fr = fr + (255 - fr) * (coolm * (0.10 + 0.08 * math.sin(2 * math.pi * t / (seconds / 2))))[..., None]
        # twinkles on the highlights
        for (x, y, ph0, per, size) in glints:
            v = max(0.0, math.sin(2 * math.pi * t / (seconds / round(seconds / per)) + ph0)) ** 8
            if v < 0.02: continue
            sz = int(size); st = stars.get(sz)
            if st is None: st = stars[sz] = star(sz)
            sh = st.shape[0] // 2; x0, y0 = int(x + dx[y, x]) - sh, int(y + dy[y, x]) - sh
            x1, y1 = x0 + st.shape[1], y0 + st.shape[0]
            if x0 < 0 or y0 < 0 or x1 > W or y1 > H: continue
            reg = fr[y0:y1, x0:x1]; al = (st * v)[..., None]
            fr[y0:y1, x0:x1] = reg + (255 * tint - reg) * al
        out = np.clip(fr, 0, 255).astype(np.uint8)
        if k == int(FPS * 2): still = out
        ph.stdin.write(out.tobytes()); ps.stdin.write(out.tobytes())
    for p, o in ((ph, out_hd), (ps, out_small)):
        p.stdin.close(); p.wait()
        if p.returncode: raise SystemExit(f"ffmpeg failed for {o}")
        os.replace(o + ".part.mp4", o)
    return still, len(glints), bool(warmm.any()), bool(coolm.any())


def render_video(src, cfg, out_hd, out_small, fade=1.0):
    """A painting already animated elsewhere (an image-to-video tool): measured on its first frame (before anything
    drifts across the panel), its panel deepened when light words need it, and extended with a soft dissolve back
    to its start so a long page never runs out of picture. Returns (first frame, measure, seconds)."""
    cap = cv2.VideoCapture(str(src)); fps = cap.get(cv2.CAP_PROP_FPS) or 24; frames = []
    while True:
        ok, f = cap.read()
        if not ok: break
        frames.append(cv2.resize(f, (W, H), interpolation=cv2.INTER_LANCZOS4))
    # measured on the median of frames spread over the clip: whatever drifts or twinkles (petals, sparkle) is gone from
    # it, so a petal crossing the panel in one frame does not make the panel look busy
    pick = frames[:: max(1, len(frames) // 16)][:16]
    still = np.median(np.stack(pick), axis=0).astype(np.uint8)
    # what the words will sit on: small bright specks that never move away (a glow full of glitter) are taken out of
    # the panel by the calming below, so they are taken out here too before measuring
    still = cv2.morphologyEx(still, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (19, 19)))
    # too small for words at the strict threshold: fine sparkle (a glow full of glitter) is allowed, a step at a time;
    # a really busy background (a curtain of fairy lights) still fails and gets the veil below
    for th in (9.0, 12.0, 15.0, 18.0):
        m = measure(still, th); P = m["panel"]
        if (P[2] - P[0]) * (P[3] - P[1]) >= 0.15: break
    if cfg.get("panel"):
        # the picture has its own place for the words (a blank canvas, a sign): given by hand, never veiled
        Pb = cfg["panel"]; ar = cfg.get("area") or [Pb[0] + 0.06 * (Pb[2] - Pb[0]), Pb[1] + 0.05 * (Pb[3] - Pb[1]), Pb[2] - 0.06 * (Pb[2] - Pb[0]), Pb[3] - 0.05 * (Pb[3] - Pb[1])]
        m = dict(m, panel=[round(v, 4) for v in Pb], area=[round(v, 4) for v in ar], tone=cfg.get("tone", m["tone"]))
    wb = border_weight(m)
    # the words' panel stays calm: inside it, tiny bright dots (glitter, sparkle trails) are taken out frame by frame
    # (what changed since the first frame, with every speck smaller than a petal removed); petals still drift across
    # the calm zone reaches a little past the panel: headings and calligraphy sit at its very top
    orig = frames
    f0 = frames[0].astype(np.int16); pw = (1 - border_weight(m, grow=0.10, soft=40))[..., None]
    calm = []
    ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (27, 27))  # glitter dots are up to ~20 px at 1080, petals 40+
    busy = []
    for f in frames:
        d = np.abs(f.astype(np.int16) - f0).max(axis=2).astype(np.uint8)
        moved = (d > 22).astype(np.uint8)
        # a petal is one solid shape and survives an opening; a sparkle trail is many small dots with gaps and does not
        solid = cv2.dilate(cv2.morphologyEx(moved, cv2.MORPH_OPEN, ker), np.ones((5, 5), np.uint8))
        keep = cv2.GaussianBlur(solid.astype(np.float32), (0, 0), 2)[..., None]
        quiet = f * keep + f0 * (1 - keep)
        calm.append((f * (1 - pw) + quiet * pw).astype(np.uint8))
        busy.append(float((solid * (pw[..., 0] > 0.5)).sum()) / max(1.0, float((pw[..., 0] > 0.5).sum())))
    frames = calm
    # still busy after that (golden dust, dense bokeh, not a few petals): the dust keeps drifting through the panel,
    # softened behind the words (the calm picture underneath, with the moving dust at part strength)
    if np.mean(busy) > cfg.get("still_above", 0.04):
        sp = still.astype(np.float32); k = cfg.get("dust_in_panel", 0.65)
        frames = [(f * (1 - pw) + (sp * (1 - k) + o.astype(np.float32) * k) * pw).astype(np.uint8) for f, o in zip(frames, orig)]
        m = dict(m, stilled=True)
    # no plain panel to speak of (a curtain of fairy lights, a busy garden): a soft frosted veil is laid behind the
    # words' area, the background blurred and lightened there with fading edges, so the words read and the picture
    # still shows through
    P = m["panel"]
    if not cfg.get("panel") and (P[2] - P[0]) * (P[3] - P[1]) < cfg.get("veil_below", 0.15):  # the same size the measuring accepts
        box = cfg.get("veil_box", [0.14, 0.27, 0.86, 0.8])
        top_in = cfg.get("veil_top_in", 0.06)  # a board leaves room at its top for a medallion above the words
        m = dict(m, panel=box, area=[round(box[0] + 0.07 * (box[2] - box[0]), 4), round(box[1] + top_in * (box[3] - box[1]), 4), round(box[2] - 0.07 * (box[2] - box[0]), 4), round(box[3] - cfg.get("veil_bottom_in", 0.06) * (box[3] - box[1]), 4)], veil=True)
        vm = np.zeros((H, W), np.float32); x0, y0, x1, y1 = int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)
        tint = np.array(cfg.get("veil_bgr", [250, 246, 244]), np.float32); a = cfg.get("veil", 0.55)
        out = []
        if cfg.get("veil_style") == "easel":
            ecol, eal, esh = easel_layer(box, dict(cfg, _still=frames[0]))
            for f in frames:
                ff = f.astype(np.float32) * (1 - esh)
                out.append(np.clip(ff * (1 - eal) + ecol * eal, 0, 255).astype(np.uint8))
        elif cfg.get("veil_style") == "board":
            # a welcome board standing in front of the curtain: ivory card with rounded corners, a soft shadow on the
            # curtain behind it, a thin gold double frame; the words and pictures sit on it
            ss = 3; bw, bh = (x1 - x0) * ss, (y1 - y0) * ss; r = int(0.06 * (x1 - x0)) * ss
            def rrect(img, a, b, c, d, rad, col, th=-1):
                if th < 0:
                    cv2.rectangle(img, (a + rad, b), (c - rad, d), col, -1); cv2.rectangle(img, (a, b + rad), (c, d - rad), col, -1)
                    for cx, cy in ((a + rad, b + rad), (c - rad, b + rad), (a + rad, d - rad), (c - rad, d - rad)): cv2.circle(img, (cx, cy), rad, col, -1, cv2.LINE_AA)
                else:
                    for (p1, p2) in (((a + rad, b), (c - rad, b)), ((a + rad, d), (c - rad, d)), ((a, b + rad), (a, d - rad)), ((c, b + rad), (c, d - rad))): cv2.line(img, p1, p2, col, th, cv2.LINE_AA)
                    for cx, cy, an in ((a + rad, b + rad, 180), (c - rad, b + rad, 270), (a + rad, d - rad, 90), (c - rad, d - rad, 0)): cv2.ellipse(img, (cx, cy), (rad, rad), an, 0, 90, col, th, cv2.LINE_AA)
            alpha = np.zeros((bh, bw), np.uint8); rrect(alpha, 0, 0, bw - 1, bh - 1, r, 255)
            yy = np.linspace(0, 1, bh)[:, None]; card = np.zeros((bh, bw, 3), np.float32)
            top, bot = np.array(cfg.get("board_bgr", [238, 246, 251]), np.float32), np.array(cfg.get("board_bgr2", [222, 234, 244]), np.float32)
            card[:] = (top * (1 - yy[..., None]) + bot * yy[..., None]).reshape(bh, 1, 3) if False else (top[None, None] * (1 - yy[..., None]) + bot[None, None] * yy[..., None])
            gold = tuple(int(v) for v in cfg.get("board_line_bgr", [92, 150, 196]))
            ci = card.copy(); g1 = int(0.035 * (x1 - x0)) * ss; g2 = g1 + 5 * ss
            rrect(ci, g1, g1, bw - 1 - g1, bh - 1 - g1, max(4, r - g1), gold, 3 * ss)
            rrect(ci, g2, g2, bw - 1 - g2, bh - 1 - g2, max(4, r - g2), gold, 1 * ss)
            card = cv2.resize(ci, (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA)
            ba = cv2.resize(alpha, (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA).astype(np.float32)[..., None] / 255
            sh = np.zeros((H, W), np.float32); sh[y0 + 14:y1 + 14, x0 + 6:x1 + 6] = ba[..., 0]; sh = cv2.GaussianBlur(sh, (0, 0), 22)[..., None] * 0.45
            for f in frames:
                ff = f.astype(np.float32) * (1 - sh)
                reg = ff[y0:y1, x0:x1]; ff[y0:y1, x0:x1] = reg * (1 - ba) + card * ba
                out.append(np.clip(ff, 0, 255).astype(np.uint8))
        elif cfg.get("veil_style") == "shade":
            # a soft shadow instead of a frosted box: a wide oval that deepens the picture toward the veil colour,
            # with no edge to see; the bright specks inside (fairy lights) are dimmed and softened so light words read
            cv2.ellipse(vm, ((x0 + x1) // 2, (y0 + y1) // 2), ((x1 - x0) // 2, (y1 - y0) // 2), 0, 0, 360, 1.0, -1)
            vm = cv2.GaussianBlur(vm, (0, 0), 0.09 * W); vm = np.clip(vm / vm.max(), 0, 1)[..., None]
            for f in frames:
                ff = f.astype(np.float32); soft = cv2.GaussianBlur(ff, (0, 0), 6)
                calm = np.minimum(ff, soft + 18) * 0.5 + soft * 0.5
                shaded = calm * (1 - a) + tint * a
                out.append(np.clip(ff * (1 - vm) + shaded * vm, 0, 255).astype(np.uint8))
        else:
            cv2.rectangle(vm, (x0, y0), (x1, y1), 1.0, -1); vm = cv2.GaussianBlur(vm, (0, 0), 38)[..., None]
            for f in frames:
                soft = cv2.GaussianBlur(f, (0, 0), 22).astype(np.float32)
                veiled = soft * (1 - a) + tint * a
                out.append((f * (1 - vm) + veiled * vm).astype(np.uint8))
        frames = out
        lum = float(cv2.cvtColor(frames[0][y0:y1, x0:x1], cv2.COLOR_BGR2GRAY).mean()) / 255
        m["lum"], m["tone"] = round(lum, 3), "light" if lum > 0.5 else "dark"
    if m["tone"] == "dark" and m["lum"] > 0.34:  # as for paintings, a little deeper: drifting petals lighten it at times
        k = 0.34 / m["lum"]; mul = (1 - (1 - wb) * (1 - k))[..., None].astype(np.float32)
        frames = [np.clip(f.astype(np.float32) * mul, 0, 255).astype(np.uint8) for f in frames]
    n = len(frames); x = max(1, int(round(fade * fps)))
    seq = frames[: n - x] + [cv2.addWeighted(frames[n - x + j], 1 - (j + 1) / (x + 1), frames[j], (j + 1) / (x + 1), 0) for j in range(x)] + frames[x:]
    enc = lambda out, size, crf: subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", f"{fps:.3f}", "-i", "-",
        "-vf", f"fps={FPS},scale={size[0]}:{size[1]}:flags=lanczos", "-c:v", "libx264", "-preset", "medium", "-crf", str(crf), *(["-maxrate", "1000k", "-bufsize", "2000k"] if size[0] < W else ["-maxrate", "4500k", "-bufsize", "9000k"]), "-pix_fmt", "yuv420p", "-movflags", "+faststart", out + ".part.mp4"], stdin=subprocess.PIPE)
    ph, ps = enc(out_hd, (W, H), 21), enc(out_small, (540, 960), 24)
    for f in seq: ph.stdin.write(f.tobytes()); ps.stdin.write(f.tobytes())
    for pr, o in ((ph, out_hd), (ps, out_small)):
        pr.stdin.close(); pr.wait()
        if pr.returncode: raise SystemExit(f"ffmpeg failed for {o}")
        os.replace(o + ".part.mp4", o)
    return frames[0], m, len(seq) / fps


def render_clip(src, start, dur, out_hd, out_small):
    """A wordless opening shot: a stretch of another video, at the Studio's sizes and frame rate."""
    for out, size, crf, rate in ((out_hd, "1080:1920", 21, "4500k"), (out_small, "540:960", 24, "1000k")):
        r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(start), "-t", str(dur), "-i", str(src), "-an", "-vf", f"fps={FPS},scale={size}:flags=lanczos",
                            "-c:v", "libx264", "-preset", "medium", "-crf", str(crf), "-maxrate", rate, "-bufsize", "9000k", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out + ".part.mp4"])
        if r.returncode: raise SystemExit(f"ffmpeg failed for {out}")
        os.replace(out + ".part.mp4", out)


# ── the Studio's story entries ──
ROOT = Path(__file__).resolve().parent.parent
QI = ROOT / "media" / "qi"
SECONDS = 16.0
# scene order and lengths (each fits inside the 16 s video); the words' layout per scene comes from a story already
# in the Studio (its flows: lines, roles, fonts and sizes), so every story reads the same way
SCENES = [("bismillah", 8.0), ("invite", 9.0), ("couple", 8.0), ("groom", 8.0), ("bride", 8.0), ("events", 10.0), ("save", 8.0), ("closing", 9.0)]
FLOWS_FROM = "qs_mg_emerald_doors"

# Occasions other than weddings: their own pages, wording and sample details (a design picks one with "occasion").
# Keys are the story's own fields; the editor edits each page's lines like any other story.
def _t(keys, role, font, size, upper=False):
    return {"kind": "text", "keys": keys if isinstance(keys, list) else [keys], "role": role, "fontKey": font, "upper": upper, "size": size}
OCCASIONS = {
    "birthday": {
        "occasions": ["birthday"],
        "scenes": [
            ("invite", 9.0, [_t("pre", "pre", "body", 50, True), _t("person", "names", "script", 150), _t("age", "heading", "display", 80, True), {"kind": "divider"}, _t("message", "message", "serifBody", 50)]),
            ("details", 9.0, [_t("day", "heading", "script", 96), _t("date", "date", "display", 74, True), _t("time", "time", "display", 54, True), {"kind": "divider"}, _t("venue", "venue", "display", 66, True), _t("address", "address", "body", 46, True)]),
            ("closing", 8.0, [_t("closing", "names", "script", 120), _t("note", "note", "serifBody", 52)]),
        ],
        "sample": {"pre": "You're invited to", "person": "Inaaya's", "age": "5th Birthday", "message": "Join us for cake, games and lots of fun as our little princess turns five",
                   "day": "Party time", "date": "Saturday, 6 March 2027", "time": "4:00 PM to 7:00 PM", "venue": "Fun Zone Party Hall", "address": "Tolichowki, Hyderabad",
                   "closing": "See you there!", "note": "RSVP to the Khan family"},
    },
}
ART_WIDTH = {"allah_medallion": 230, "bismillah": 520, "azwaja": 420, "barakallah": 400}


def recolour_art(name, hexcol):
    """A gold calligraphy picture in the design's own colour: same shape (its alpha), new ink."""
    src = QI / "art" / name
    tag = hexcol.lstrip("#").lower(); parts = name.rsplit("_", 2)
    out = QI / "art" / f"{parts[0]}_{tag}_{parts[2]}"
    if not out.exists():
        a = cv2.imread(str(src), cv2.IMREAD_UNCHANGED)
        r, g, b = int(tag[0:2], 16), int(tag[2:4], 16), int(tag[4:6], 16)
        col = np.zeros_like(a); col[..., 0], col[..., 1], col[..., 2], col[..., 3] = b, g, r, a[..., 3]
        cv2.imwrite(str(out), col)
    return "qi/art/" + out.name


def easel_layer(box, cfg):
    """A wooden painting easel holding a blank canvas, drawn once at the frame size: colour, alpha and the shadow it
    casts on the picture behind. box: the canvas (fractions of the frame)."""
    ss = 2; w, h = W * ss, H * ss
    col = np.zeros((h, w, 3), np.float32); al = np.zeros((h, w), np.float32)
    x0, y0, x1, y1 = [int(v * s_) for v, s_ in zip(box, (w, h, w, h))]
    cx = (x0 + x1) // 2; rng = np.random.default_rng(7)
    wood = np.array(cfg.get("wood_bgr", [52, 96, 150]), np.float32)
    # wood grain: streaks along the length, a light edge on one side and a shaded edge on the other
    def plank(p0, p1, wd, shade=1.0):
        (ax, ay), (bx, by) = p0, p1; d = np.array([bx - ax, by - ay], np.float32); L = float(np.hypot(*d)); d /= L; n = np.array([-d[1], d[0]])
        poly = np.array([[ax + n[0] * wd / 2, ay + n[1] * wd / 2], [bx + n[0] * wd / 2, by + n[1] * wd / 2], [bx - n[0] * wd / 2, by - n[1] * wd / 2], [ax - n[0] * wd / 2, ay - n[1] * wd / 2]], np.int32)
        m = np.zeros((h, w), np.uint8); cv2.fillConvexPoly(m, poly, 255, cv2.LINE_AA)
        ys, xs = np.nonzero(m); along = (xs - ax) * d[0] + (ys - ay) * d[1]; across = ((xs - ax) * n[0] + (ys - ay) * n[1]) / (wd / 2)
        k = rng.uniform(0, 6.28, 4)
        grain = 0.10 * np.sin(across * 9 + np.sin(along / 90 + k[0]) * 1.5 + k[1]) + 0.05 * np.sin(across * 23 + along / 400 + k[2])
        lit = 1 + 0.22 * (-across) - 0.18 * across ** 4
        c = wood[None] * ((lit + grain) * shade)[:, None]
        a = m[ys, xs] / 255.0
        col[ys, xs] = col[ys, xs] * (1 - a[:, None]) + c * a[:, None]; al[ys, xs] = np.maximum(al[ys, xs], a)
    top = y0 - int(0.05 * h); foot = int(0.995 * h)
    lw = int(0.024 * w)
    plank((cx, y0 + int(0.2 * (y1 - y0))), (cx, foot), lw * 0.9, 0.72)                     # the back leg, in shadow
    plank((cx - int(0.06 * w), top), (x0 + int(0.02 * w), foot), lw)                         # front legs, splayed
    plank((cx + int(0.06 * w), top), (x1 - int(0.02 * w), foot), lw)
    plank((cx, top - int(0.03 * h)), (cx, y0 + int(0.03 * h)), lw * 0.9, 0.95)                # the mast above the canvas
    # the canvas: linen, a fine weave, darker sides for its depth, sitting in front of the legs
    canvas = np.array(cfg.get("canvas_bgr", [232, 242, 248]), np.float32)
    weave = (rng.normal(0, 1, (y1 - y0, x1 - x0)) * 2.2 + np.sin(np.arange(x1 - x0) / 2.2)[None] * 1.2 + np.sin(np.arange(y1 - y0) / 2.2)[:, None] * 1.2).astype(np.float32)
    yy = np.linspace(0, 1, y1 - y0)[:, None]; xx = np.linspace(0, 1, x1 - x0)[None]
    light = 1.02 - 0.05 * yy - 0.03 * np.abs(xx - 0.4)
    cv_ = canvas[None, None] * light[..., None] + weave[..., None]
    dep = int(0.012 * w)
    side = np.zeros((h, w), np.uint8); cv2.fillConvexPoly(side, np.array([[x1, y0 + dep], [x1 + dep, y0 + 2 * dep], [x1 + dep, y1 + dep], [x0 + dep, y1 + dep], [x0, y1]], np.int32), 255)
    col[side > 0] = canvas * 0.72; al[side > 0] = 1
    col[y0:y1, x0:x1] = cv_; al[y0:y1, x0:x1] = 1
    # the ledge the canvas rests on, and the clamp holding its top
    lh = int(0.022 * h); lx0, lx1 = x0 - int(0.03 * w), x1 + int(0.03 * w)
    plank((lx0, y1 + dep + lh // 2), (lx1, y1 + dep + lh // 2), lh, 1.05)
    plank((cx - int(0.05 * w), y0 - int(0.006 * h)), (cx + int(0.05 * w), y0 - int(0.006 * h)), int(0.016 * h), 1.0)
    if cfg.get("easel_frame"):
        # a gilded frame round the canvas: a rounded bevel (light on its crest, deep in its hollows), a raised lip,
        # and a row of small beads along its inner edge
        fw = int(cfg.get("easel_frame", 0.04) * w); fx0, fy0, fx1, fy1 = x0 - fw, y0 - fw, x1 + fw, y1 + fw
        gold = np.array(cfg.get("gold_bgr", [62, 150, 212]), np.float32)
        yy, xx = np.mgrid[fy0:fy1, fx0:fx1]
        d = np.minimum.reduce([xx - fx0, fx1 - 1 - xx, yy - fy0, fy1 - 1 - yy]).astype(np.float32) / fw  # 0 outside edge .. 1 inner edge
        ring = d < 1
        prof = 0.62 + 0.45 * np.sin(np.pi * np.clip(d, 0, 1)) ** 0.7
        prof += 0.38 * np.exp(-((d - 0.33) / 0.07) ** 2) + 0.28 * np.exp(-((d - 0.8) / 0.05) ** 2)   # two crests catch the light
        prof -= 0.18 * np.exp(-((d - 0.6) / 0.06) ** 2)                                                # a groove between them
        tl = ((xx - fx0) / (fx1 - fx0) + (yy - fy0) / (fy1 - fy0)) / 2; prof *= 1.12 - 0.3 * tl  # lit from the top left
        prof += rng.normal(0, 0.03, prof.shape)
        c = np.clip(gold[None, None] * prof[..., None], 0, 255)
        col[fy0:fy1, fx0:fx1][ring] = c[ring]; al[fy0:fy1, fx0:fx1][ring] = 1
        # corner rosettes
        for (px, py) in ((fx0 + fw // 2, fy0 + fw // 2), (fx1 - fw // 2, fy0 + fw // 2), (fx0 + fw // 2, fy1 - fw // 2), (fx1 - fw // 2, fy1 - fw // 2)):
            cv2.circle(col, (px, py), int(fw * 0.42), tuple(float(v) for v in gold * 0.7), -1, cv2.LINE_AA)
            cv2.circle(col, (px, py), int(fw * 0.32), tuple(float(v) for v in np.clip(gold * 1.4, 0, 255)), -1, cv2.LINE_AA)
            cv2.circle(col, (px, py), int(fw * 0.14), tuple(float(v) for v in gold * 0.8), -1, cv2.LINE_AA)
        plank((fx0 - int(0.02 * w), fy1 + lh // 2), (fx1 + int(0.02 * w), fy1 + lh // 2), lh, 1.05)   # the ledge under the frame
    col = cv2.resize(col, (W, H), interpolation=cv2.INTER_AREA); al = cv2.resize(al, (W, H), interpolation=cv2.INTER_AREA)
    if cfg.get("easel_roses"):
        # rose clusters cut from the picture's own garland (whatever is not the blue curtain), laid on two corners
        src = cfg["_still"]; rx0, ry0, rx1, ry1 = [int(v * s_) for v, s_ in zip(cfg["easel_roses"], (W, H, W, H))]
        patch = src[ry0:ry1, rx0:rx1].astype(np.float32); b, g, r = patch[..., 0], patch[..., 1], patch[..., 2]
        v = patch.max(2); pink = (r - g > 22) & (v > 55); white = (patch.min(2) > 135) & ((b - r) < 14); leaf = (g > r + 4) & (g >= b) & (v > 38)
        m = (pink | white | leaf).astype(np.uint8) * 255
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
        n, lab, st, _ = cv2.connectedComponentsWithStats(m); keep = np.zeros_like(m)
        for i in range(1, n):
            if st[i, cv2.CC_STAT_AREA] > 0.02 * m.size: keep[lab == i] = 255
        ov = np.zeros(keep.shape, np.float32); hh, ww = keep.shape
        cv2.ellipse(ov, (ww // 2, hh // 2), (int(ww * 0.5), int(hh * 0.5)), 0, 0, 360, 1.0, -1); ov = cv2.GaussianBlur(ov, (0, 0), 0.06 * ww)
        m = cv2.GaussianBlur(keep.astype(np.float32) / 255, (0, 0), 1.6) * ov
        k = cfg.get("easel_roses_scale", 0.62)
        patch = cv2.resize(patch, None, fx=k, fy=k, interpolation=cv2.INTER_AREA); m = cv2.resize(m, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        ph, pw_ = m.shape; fwp = int(cfg.get("easel_frame", 0.04) * W)
        X0, Y0, X1, Y1 = [int(v * s_) for v, s_ in zip(box, (W, H, W, H))]
        for (px, py, flip) in ((X0 - fwp - int(0.4 * pw_), Y0 - fwp - int(0.55 * ph), False), (X1 + fwp - int(0.6 * pw_), Y1 + fwp - int(0.45 * ph), True)):
            pp, mm = (patch[:, ::-1], m[:, ::-1]) if flip else (patch, m)
            if flip: pp, mm = pp[::-1], mm[::-1]
            ya, xa = max(0, py), max(0, px); yb, xb = min(H, py + ph), min(W, px + pw_)
            sub_p, sub_m = pp[ya - py:yb - py, xa - px:xb - px], mm[ya - py:yb - py, xa - px:xb - px][..., None]
            col[ya:yb, xa:xb] = col[ya:yb, xa:xb] * (1 - sub_m) + sub_p * sub_m; al[ya:yb, xa:xb] = np.maximum(al[ya:yb, xa:xb], sub_m[..., 0])
    sh = cv2.GaussianBlur(np.roll(np.roll(al, 18, 0), 12, 1), (0, 0), 22) * 0.55
    return col, al[..., None], sh[..., None]


def scene_entry(d, m, sid, dur, i, src_scene, seconds=None):
    pal = d["palette"]; area = list(m["area"])
    P = m["panel"]; full = [round(P[0] + 0.03 * (P[2] - P[0]), 4), round(P[1] + 0.02 * (P[3] - P[1]), 4), round(P[2] - 0.03 * (P[2] - P[0]), 4), round(P[3] - 0.02 * (P[3] - P[1]), 4)]
    if d.get("panel"): full = d.get("area_full") or list(m["area"])  # a hand-set canvas: crowded pages get no wider space (flowers sit round it)
    start = round(((i * 3.0) % max(0.01, (seconds or SECONDS) - dur - 0.1)), 3)
    pics = []
    for pic in src_scene.get("pictures", []):
        f = Path(pic["file"]).name
        if pic.get("kind") != "art": continue
        # calligraphy at a size that reads on a phone, by its width on the 1080 px frame
        want = next((v for pre, v in ART_WIDTH.items() if f.startswith(pre)), pic["w"])
        k = want / pic["w"]; w = round(pic["w"] * k, 1); h = round(pic["h"] * k, 1)
        # inside the words' area, so it joins the words (right above them) instead of sitting on the decoration
        pics.append({"file": recolour_art(f, d["art"]), "kind": "art", "x": round(W / 2 - w / 2, 1), "y": round(area[1] * H, 1), "w": w, "h": h})
    bg = {"file": f"qi/bg/{d['id']}.mp4", "hd": d["id"], "from": start, "until": round(start + dur, 3)}
    # pause_at: the background (its drifting dust) settles to a stop this many seconds into each page, and the page
    # is longer by page_extra so the words stay up a while on the still picture
    if d.get("pause_at"):
        bg["hold"] = d["pause_at"]; dur = round(dur + d.get("page_extra", 0), 3)
    # painted ornaments and page animations: the design's own for every page, plus each page's (the couple's pose,
    # a calendar); a page can also set its own words' area (text-heavy pages over a faded pavilion)
    orns = [*d.get("ornaments", []), *d.get("scene_ornaments", {}).get(sid, [])]
    objs = d.get("scene_objects", {}).get(sid, d.get("objects"))
    area = d.get("scene_area", {}).get(sid, area); full = d.get("scene_area_full", {}).get(sid, full)
    if sid in d.get("scene_dur", {}): dur = d["scene_dur"][sid]
    return {"id": sid if sid != "events" else "event", "dur": dur, "bg": bg, **({"ornaments": orns} if orns else {}), **({"objects": objs} if objs else {}),
            **({"areaTop": round(P[1] + 0.06 * (P[3] - P[1]), 4)} if d.get("veil_style") in ("board", "easel") or d.get("panel") else {}),
            **({"valign": d["valign"]} if d.get("valign") else {}),
            "area": area, "areaFull": full, "tone": m["tone"], "delay": d.get("text_delay", 0.6), "reveal": "rise", "palette": pal, "flow": src_scene["flow"], "pictures": pics, "cut": False}


def build_shots(d, base_dir, data, ref, ref_sc):
    """A story cut from several clips (a card on velvet, the card opening, sliding into its frame, a close-up): each
    page names its own clip, the stretch it plays, where the blank card sits and when the words may arrive (once the
    card has stopped moving). Clips are encoded once at the Studio's sizes; a page may also borrow another design's
    finished background (its "bg")."""
    for name, f in d.get("clips", {}).items():
        if not (QI / "bg" / f"{name}.mp4").exists() or d.get("rebuild"):
            render_clip(base_dir / f, 0, 60, str(QI / "bg-hd" / f"{name}.mp4"), str(QI / "bg" / f"{name}.mp4"))
    pal = d["palette"]; scenes = []; events = None; first_area = None
    for sh in d["shots"]:
        sid, P = sh["scene"], sh.get("panel", [0.1, 0.3, 0.9, 0.7])
        ins = sh.get("inset", [0.07, 0.06])
        area = sh.get("area") or [round(P[0] + ins[0] * (P[2] - P[0]), 4), round(P[1] + ins[1] * (P[3] - P[1]), 4), round(P[2] - ins[0] * (P[2] - P[0]), 4), round(P[3] - ins[1] * (P[3] - P[1]), 4)]
        bg = {"file": f"qi/bg/{sh['bg']}.mp4", "hd": sh["bg"], "from": sh.get("from", 0.0), "until": sh.get("until", sh.get("from", 0.0) + sh["dur"])}
        if sh.get("hold") is not None: bg["hold"] = sh["hold"]
        if sh.get("speed"): bg["speed"] = sh["speed"]
        e = {"id": sid if sid != "events" else "event", "dur": sh["dur"], "bg": bg, "area": area, "areaFull": list(area), "areaTop": round(P[1] + 0.03 * (P[3] - P[1]), 4),
             "tone": sh.get("tone", "light"), "delay": sh.get("delay", 0.6), "reveal": "rise", "palette": pal, "cut": False}
        if sh.get("pictureOnly"):
            e.update(pictureOnly=True, flow=[], pictures=[], tone="dark", delay=0)
        else:
            src = ref_sc[sid]; e["flow"] = src["flow"]; first_area = first_area or area
            e["pictures"] = [p for p in scene_entry(d, {"area": area, "panel": P, "tone": e["tone"]}, sid, sh["dur"], 0, src)["pictures"]]
        if sid == "events": events = {"base": e, "variants": []}; scenes.append({"id": "events"})
        else: scenes.append(e)
    # poster: the card at rest in the page that shows the invitation
    ps = next((sh for sh in d["shots"] if sh.get("poster")), d["shots"][0])
    cap = cv2.VideoCapture(str(QI / "bg-hd" / f"{ps['bg']}.mp4")); cap.set(cv2.CAP_PROP_POS_MSEC, ps.get("poster_at", 7.5) * 1000); ok, fr = cap.read()
    if ok: cv2.imwrite(str(QI / "posters" / f"{d['id']}.jpg"), cv2.resize(fr, (540, 960), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 86])
    story = {"id": "qs_" + d["id"], "source": d["id"], "name": d["name"], "description": d["description"], "tags": ["painted", "cinematic", *d.get("colors", [])],
             "fonts": d["fonts"], "palette": pal, "poster": f"qi/posters/{d['id']}.jpg", "posterArea": first_area, "defaults": ref.get("defaults", {}),
             "scenes": scenes, "events": events, "look": d.get("look"), "occasions": d.get("occasions"), "colors": d.get("colors"), "painted": True,
             **({"motion": d["motion"]} if d.get("motion") else {})}
    data["stories"] = [s for s in data["stories"] if s["id"] != story["id"]] + [story]
    print(f"ok {d['id']}: {len(scenes)} pages from {len(set(sh['bg'] for sh in d['shots']))} backgrounds, {sum(sh['dur'] for sh in d['shots']):.1f} s")


def build(cfg_path):
    cfg = json.loads(Path(cfg_path).read_text(encoding="utf-8")); base_dir = Path(cfg_path).parent
    data = json.loads((QI / "stories.json").read_text(encoding="utf-8"))
    ref = next(s for s in data["stories"] if s["id"] == FLOWS_FROM)
    ref_sc = {s["id"]: s for s in ref["scenes"]}; ref_sc["events"] = ref["events"]["base"]
    (QI / "bg-hd").mkdir(exist_ok=True)
    only = set(sys.argv[3:])
    for d in cfg["designs"]:
        if only and d["id"] not in only: continue
        if d.get("shots"):
            build_shots(d, base_dir, data, ref, ref_sc); continue
        if d.get("video"):
            still, m, secs = render_video(base_dir / d["video"], d, str(QI / "bg-hd" / f"{d['id']}.mp4"), str(QI / "bg" / f"{d['id']}.mp4"))
            n, warm, cool = 0, False, False
        else:
            im = load(base_dir / d["image"]); m = measure(im); secs = SECONDS
            if d.get("panel"):  # the picture's own blank card, given by hand (as for videos)
                Pb = d["panel"]; ar = d.get("area") or [Pb[0] + 0.06 * (Pb[2] - Pb[0]), Pb[1] + 0.05 * (Pb[3] - Pb[1]), Pb[2] - 0.06 * (Pb[2] - Pb[0]), Pb[3] - 0.05 * (Pb[3] - Pb[1])]
                m = dict(m, panel=[round(v, 4) for v in Pb], area=[round(v, 4) for v in ar], tone=d.get("tone", m["tone"]))
            still, n, warm, cool = render(im, m, d, str(QI / "bg-hd" / f"{d['id']}.mp4"), str(QI / "bg" / f"{d['id']}.mp4"), SECONDS)
        cv2.imwrite(str(QI / "posters" / f"{d['id']}.jpg"), cv2.resize(still, (540, 960), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 86])
        scenes = []
        if d.get("intro"):  # a wordless opening shot before the story (the tulip opening)
            it = d["intro"]; name = it["id"]
            if not (QI / "bg" / f"{name}.mp4").exists() or it.get("rebuild"):
                render_clip(base_dir / it["video"], it.get("from", 0), it["dur"], str(QI / "bg-hd" / f"{name}.mp4"), str(QI / "bg" / f"{name}.mp4"))
            scenes.append({"id": "intro", "dur": it["dur"], "bg": {"file": f"qi/bg/{name}.mp4", "hd": name, "from": 0.0, "until": it["dur"]},
                           "area": [0.1, 0.3, 0.9, 0.7], "areaFull": [0.1, 0.3, 0.9, 0.7], "tone": "dark", "delay": 0, "reveal": "rise", "cut": False, "pictureOnly": True, "flow": [], "pictures": []})
        occ = OCCASIONS.get(d.get("occasion")); events = None
        if occ:
            for i, (sid, dur, flow) in enumerate(occ["scenes"]):
                scenes.append(scene_entry(d, m, sid, dur, i, {"flow": flow, "pictures": []}, secs))
        else:
            for i, (sid, dur) in enumerate(SCENES):
                e = scene_entry(d, m, sid, dur, i, ref_sc[sid], secs)
                scenes.append({"id": "events"} if sid == "events" else e)
                if sid == "events": events = {"base": e, "variants": []}
        story = {"id": "qs_" + d["id"], "source": d["id"], "name": d["name"], "description": d["description"], "tags": ["painted", *d.get("colors", [])],
                 "fonts": d["fonts"], "palette": d["palette"], "poster": f"qi/posters/{d['id']}.jpg", "posterArea": m["area"], "defaults": ref.get("defaults", {}),
                 "scenes": scenes, "events": events, "look": d.get("look"), "occasions": d.get("occasions") or (occ or {}).get("occasions"), "colors": d.get("colors"), "painted": True,
                 **({"sample": dict(occ["sample"], **d.get("sample", {}))} if occ else {}),
                 **({"motion": d["motion"]} if d.get("motion") else {})}
        data["stories"] = [s for s in data["stories"] if s["id"] != story["id"]] + [story]
        print(f"ok {d['id']}: {secs:.1f} s{' (veil)' if m.get('veil') else ''}{' (dust softened in the panel)' if m.get('stilled') else ''}, panel {m['panel']} area {m['area']} ({m['tone']}), {n} sparkles, lanterns {warm}, moon {cool}")
    (QI / "stories.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

if __name__ == "__main__":
    if sys.argv[1] == "measure":
        im = load(sys.argv[2]); m = measure(im)
        print(json.dumps({k: v for k, v in m.items() if k not in ("detail", "scale")}))
        if len(sys.argv) > 3: draw_measure(im, m, sys.argv[3])
    elif sys.argv[1] == "build":
        build(sys.argv[2])
