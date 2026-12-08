#!/usr/bin/env python3
"""Imports the Quick Invitations story designs into Quick Invite Studio.

Reads (never writes) a checkout of akyanu4/invite-app-worker and writes into media/qi/:
  stories.json      every story: its scenes, each scene's background + start point, text box, text items, art
  bg/<name>.mp4     phone-size copies (540x960) of the painted video backgrounds, for the editor and preview.
                    HD renders on the rendering PC use the 1080x1920 originals from C:\\invite_worker\\templates.
  art/*.png         calligraphy (coloured in each scene's ink) and illustrations (scaled to the size used)
  posters/*.jpg     one still per story for the gallery

Usage:  python3 tools/import_qi_stories.py <path to invite-app-worker/worker> [story names…]
"""
import glob, hashlib, io, json, os, re, subprocess, sys
import numpy as np
from pathlib import Path
from PIL import Image

QI = Path(sys.argv[1] if len(sys.argv) > 1 else "../invite-app-worker/worker").resolve()
ONLY = set(sys.argv[2:])
OUT = Path(os.environ.get("QI_OUT") or Path(__file__).resolve().parent.parent / "media" / "qi")  # QI_OUT: import into another folder (to merge one design)
FPS = 30000 / 1001
W, H = 1080, 1920

# Quick Invitations font files -> Studio families (all already in the Studio's font library)
FONT = {
    "GreatVibes": "Great Vibes", "PinyonScript": "Pinyon Script", "Allura": "Allura", "AlexBrush": "Alex Brush",
    "Cinzel": "Cinzel", "CormorantGaramond": "Cormorant Garamond", "Playfair": "Playfair Display", "EBGaramond": "EB Garamond",
    "LibreBaskerville": "Libre Baskerville", "Lora": "Lora", "Montserrat": "Montserrat", "Lato": "Lato",
}
FALLBACK = {"script": "Great Vibes", "caps": "Cinzel", "serif": "Playfair Display"}
FONT_KEY = {"script": "script", "caps": "display", "serif": "serifBody"}
# base sizes of the Studio roles (src/js/05-content.js ROLES), to turn QI pixel sizes into a scale
ROLE_SIZE = {"pre": 28, "heading": 44, "message": 36, "names": 120, "date": 42, "time": 28, "venue": 40, "address": 28, "note": 26}

# which Studio role each Quick Invitations field becomes
ROLE = {
    "bismillah_line1": "message", "bismillah_line2": "message",
    "invite_label": "pre", "invite_hosts": "heading", "invite_line1": "message", "invite_line2": "message",
    "couple_title": "pre", "groom_short": "names", "couple_joiner": "names", "bride_short": "names", "couple_line": "pre",
    "groom_label": "pre", "groom_name": "names", "groom_nickname": "note", "groom_relation": "time", "groom_parents_label": "time", "groom_father": "venue",
    "bride_label": "pre", "bride_name": "names", "bride_nickname": "note", "bride_relation": "time", "bride_parents_label": "time", "bride_father": "venue",
    "title": "heading", "date": "date", "time": "time", "venue": "venue", "address1": "address", "address2": "address",
    "save_line1": "message", "save_title": "heading", "save_days": "time", "save_dates": "date",
    "closing_line": "message", "compliments_label": "pre", "compliments": "note",
    "dua_title": "heading", "dua_text": "message",
}
# fields that read as one block in the Studio (one element, lines kept)
JOIN = [("groom_short", "couple_joiner", "bride_short"), ("bismillah_line1", "bismillah_line2"),
        ("invite_line1", "invite_line2"), ("address1", "address2")]


def font_family(path, key):
    stem = Path(path or "").stem.split("-")[0]
    return FONT.get(stem, FALLBACK[key])


def hexc(rgb):
    return "#%02X%02X%02X" % tuple(int(v) for v in rgb[:3])


def palette(ink):
    if not ink:
        return None
    return {"accent": hexc(ink["script"]), "ink": hexc(ink["serif"]), "muted": hexc(ink["caps"]), "line": hexc(ink["art"])}


def bg_name(ref, own):
    """'../il_floral_arch/background.mp4' -> 'il_floral_arch'; 'background.mp4' -> the template's own folder."""
    if not ref:
        return own
    parts = Path(ref).parts
    return parts[-2] if len(parts) >= 2 and parts[-2] != ".." else own


def run(cmd):
    subprocess.run(cmd, check=True, capture_output=True)


USES = {}  # background name -> [(from, until), …] over every story; each background is trimmed to what is used


def preview_bg(name):
    """Only notes the background's length here; the trimmed phone copy is made once every story is read."""
    src = QI / "templates" / name / "background.mp4"
    if not src.exists():
        return None
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(src)],
                               capture_output=True, text=True).stdout.strip() or 0)
    return {"file": f"qi/bg/{name}.mp4", "hd": name, "duration": round(dur, 3)}


def encode_trimmed(trims):
    """540x960, 24 fps, keyframe each second: small enough for phones, quick to seek. Only the used part."""
    for name, (a, b) in trims.items():
        dst = OUT / "bg" / f"{name}.mp4"
        dst.parent.mkdir(parents=True, exist_ok=True)
        run(["ffmpeg", "-v", "error", "-y", "-ss", f"{a:.3f}", "-to", f"{b:.3f}", "-i", str(QI / "templates" / name / "background.mp4"),
             "-an", "-vf", "scale=540:960:flags=lanczos,fps=24", "-c:v", "libx264", "-preset", "slow", "-crf", "31", "-g", "24",
             "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(dst)])


def busy_map(name, start, dur):
    """How busy each part of the picture is while the page plays: mean edge strength over 3 frames, at 1/4 size."""
    acc = None
    for k in (0.25, 0.55, 0.85):
        png = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{start + dur * k:.2f}", "-i", str(QI / "templates" / name / "background.mp4"),
                              "-frames:v", "1", "-vf", "scale=270:480,format=gray", "-f", "image2pipe", "-vcodec", "png", "-"], capture_output=True).stdout
        if not png:
            continue
        g = np.asarray(Image.open(io.BytesIO(png)).convert("L"), np.float32)
        e = np.abs(np.diff(g, axis=0, append=g[-1:])) + np.abs(np.diff(g, axis=1, append=g[:, -1:]))
        acc = e if acc is None else acc + e
    return acc


def calm_shift(busy, x0, y0, x1, y1, lo, hi):
    """Moves the text box up or down (within lo..hi, full-size px) to where the picture is calmest.
    Small moves are preferred: the original place is a good start, ornament under the words is what we avoid."""
    if busy is None:
        return 0
    q = 4.0
    xa, xb = int(max(0, x0) / q), int(min(W, x1) / q)
    best, best_s = None, 0
    for s in range(-280, 281, 20):
        a, b = y0 + s, y1 + s
        if a < lo or b > hi:
            continue
        box = busy[int(a / q):int(b / q), xa:xb]
        if box.size == 0:
            continue
        # rows weigh more in the middle, where most words sit; distance costs a little
        score = float(box.mean()) + abs(s) * 0.004
        if best is None or score < best:
            best, best_s = score, s
    return best_s


def calm_band(busy, x0, x1, need, lo, hi, centre):
    """The calmest horizontal band of height `need` between lo and hi (full-size px), judged row by row over the
    text's width. Ornament, chandeliers and busy scenery count against a band; staying near the design's own place
    breaks ties. Returns (top, bottom)."""
    if busy is None or hi - lo <= need:
        return lo, hi, None
    q = 4.0
    xa, xb = int(max(0, x0) / q), int(min(W, x1) / q)
    rows = busy[:, xa:xb].mean(axis=1)
    best, best_a = None, lo
    for a in range(int(lo), int(hi - need) + 1, 10):
        seg = rows[int(a / q):int((a + need) / q)]
        if seg.size == 0:
            continue
        # the worst stretch inside the band matters as much as the average (one chandelier row spoils a title)
        score = float(seg.mean()) + 0.5 * float(np.percentile(seg, 90)) + abs((a + need / 2) - centre) * 0.003
        if best is None or score < best:
            best, best_a = score, a
    return best_a, best_a + need, best


def settle_time(name, start, dur, box):
    """Seconds after the page starts when big movement in the text area (doors, curtains, a zoom) has finished.
    Small movement (falling petals, twinkling lights) doesn't count. 0 when the area is calm from the start."""
    win = max(0.0, min(8.0, dur - 3.0))
    if win < 0.4:
        return 0.0
    w, h = 108, 192
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{start:.2f}", "-t", f"{win:.2f}", "-i", str(QI / "templates" / name / "background.mp4"),
                          "-vf", f"fps=5,scale={w}:{h},format=gray", "-f", "rawvideo", "-"], capture_output=True).stdout
    n = len(raw) // (w * h)
    if n < 2:
        return 0.0
    fr = np.frombuffer(raw[: n * w * h], np.uint8).reshape(n, h, w).astype(np.float32)
    x0, y0, x1, y1 = [int(v) for v in (box[0] * w, box[1] * h, box[2] * w, box[3] * h)]
    reg = fr[:, max(0, y0):max(y0 + 1, y1), max(0, x0):max(x0 + 1, x1)]
    # share of the text area that changes clearly in 0.2 s: doors and curtains sweep a large part of it,
    # a pair of doves or falling petals only a small part
    share = (np.abs(np.diff(reg, axis=0)) > 18).mean(axis=(1, 2))
    moving = np.where(share > 0.12)[0]
    return 0.0 if moving.size == 0 else round(float(moving[-1] + 1) * 0.2 + 0.3, 2)


def trim_busy(busy, x0, x1, y0, y1, max_cut=0.35):
    """Pulls the top and bottom of a text box in past busy rows (a canopy, an arch pattern), so words that grow
    to fill the box stay on calm background. At most `max_cut` of the box is taken from each side."""
    if busy is None:
        return y0, y1
    q = 4.0
    xa, xb = int(max(0, x0) / q), int(min(W, x1) / q)
    rows = np.percentile(busy[:, xa:xb], 67, axis=1)
    inside = rows[int(y0 / q):int(y1 / q)]
    if inside.size < 8:
        return y0, y1
    thr = max(float(np.percentile(inside, 50)) * 1.6, 6.0)
    h = y1 - y0
    b = y1
    while b - q * 6 > y1 - h * max_cut and float(rows[int(b / q) - 6:int(b / q)].mean()) > thr:
        b -= q
    t = y0
    while t + q * 6 < y0 + h * max_cut and float(rows[int(t / q):int(t / q) + 6].mean()) > thr:
        t += q
    return t, b


def extend_calm(busy, x0, x1, y0, y1, lo, hi, max_grow=0.45):
    """Pushes the band's bottom down (and top up) row by row while the picture stays as calm as inside the band.
    Each side may add at most `max_grow` x the band's height."""
    if busy is None:
        return y0, y1
    q = 4.0
    xa, xb = int(max(0, x0) / q), int(min(W, x1) / q)
    # a row counts as busy when a third of the text's width is busy: scattered stars and petals don't stop
    # the growth, people, fireworks, flowers and chandeliers do
    rows = np.percentile(busy[:, xa:xb], 67, axis=1)
    inside = rows[int(y0 / q):int(y1 / q)]
    if inside.size == 0:
        return y0, y1
    thr = max(float(np.percentile(inside, 75)) * 1.2, 5.0)
    win = 6  # 24 px: one busy stripe stops the growth
    h = y1 - y0
    b = y1
    while b + q * win < min(hi, y1 + h * max_grow) and float(rows[int(b / q):int(b / q) + win].mean()) <= thr:
        b += q
    t = y0
    while t - q * win > max(lo, y0 - h * max_grow) and float(rows[int(t / q) - win:int(t / q)].mean()) <= thr:
        t -= q
    # keep a little air between the words and whatever stopped them
    if b > y1: b = max(y1, b - 24)
    if t < y0: t = min(y0, t + 24)
    return t, b


def art_file(src, kind, height, color):
    """Calligraphy masks are coloured in the scene's ink; illustrations are scaled to the height used (x1.25 for HD)."""
    path = QI / "art" / src
    if not path.exists():
        return None, None
    im = Image.open(path).convert("RGBA")
    target_h = max(8, min(im.height, int(height * 1.25)))
    k = target_h / im.height
    im = im.resize((max(1, int(im.width * k)), target_h), Image.LANCZOS)
    if kind in ("wash", "pop"):
        name = f"{Path(src).stem}_{target_h}.png"
    elif kind == "art":
        r, g, b = (int(color[1:3], 16), int(color[3:5], 16), int(color[5:7], 16))
        alpha = im.split()[-1]
        im = Image.new("RGBA", im.size, (r, g, b, 0)); im.putalpha(alpha)
        name = f"{Path(src).stem}_{color[1:].lower()}_{target_h}.png"
    else:
        name = f"{Path(src).stem}_{target_h}.png"
    dst = OUT / "art" / name
    if not dst.exists():
        dst.parent.mkdir(parents=True, exist_ok=True)
        im.save(dst, optimize=True)
    return f"qi/art/{name}", im.width / im.height


def scene_def(tpl, own, sc, look_over=None, bg_over=None, extra_slots=(), ev_fit=None):
    look = dict(sc.get("look") or {})
    if look_over:
        look.update({k: v for k, v in look_over.items() if v is not None})
    dy = look.get("text_dy", tpl.get("text_dy", 0)) or 0
    mtw = look.get("max_text_width") or tpl.get("max_text_width") or 860
    ink = look.get("ink_colors") or tpl.get("ink_colors")
    pal = palette(ink)
    art_color = pal["line"] if pal else "#A57E36"
    slots = list(sc.get("slots", [])) + list(extra_slots)
    name = bg_name(bg_over or sc.get("background_override") or tpl.get("background"), own)
    bg = preview_bg(name)
    if not bg:
        return None
    start = (sc.get("bg_from") or 0) / FPS
    dur = (sc["end_frame"] - sc["start_frame"]) / FPS
    USES.setdefault(name, []).append((start, min(bg["duration"], start + dur + 3.5)))  # +3.5 s: a page may run longer to be readable
    # text, dividers and calligraphy move together by the scene's text offset; pictures keep their place
    texts = [s for s in slots if "text" in s and re.search(r"\{(\w+)\}", s["text"]) and "{monogram}" not in s["text"]]
    if not texts:
        if slots:
            return None
        # a page whose words are painted into the video itself (Blue Lily's Bismillah, welcome, closing)
        return {"id": sc["id"], "dur": round(dur, 3),
                "bg": {"file": bg["file"], "hd": bg["hd"], "from": round(start, 3), "until": round(min(bg["duration"], start + dur), 3)},
                "area": [0.1, 0.3, 0.9, 0.7], "areaFull": [0.1, 0.3, 0.9, 0.7], "delay": 0, "reveal": "rise",
                "palette": pal, "flow": [], "pictures": [], "cut": sc.get("transition_in") == "cut", "pictureOnly": True}
    flow, seen = [], set()
    for s in sorted([s for s in slots if "text" in s or s.get("type") == "divider"], key=lambda s: s["y"]):
        if s.get("type") == "divider":
            if flow and flow[-1]["kind"] != "divider":
                flow.append({"kind": "divider"})
            continue
        m = re.search(r"\{(\w+)\}", s.get("text", ""))
        if not m or m.group(1) == "monogram" or m.group(1) in seen:
            continue
        key = m.group(1)
        group = next((g for g in JOIN if key in g), (key,))
        seen.update(group)
        role = ROLE.get(key) or {"script": "names", "caps": "pre", "serif": "message"}[s.get("font", "serif")]
        fkey = FONT_KEY.get(s.get("font", "serif"), "serifBody")
        size = s.get("size", ROLE_SIZE.get(role, 34))
        # size: Quick Invitations' pixel size; the Studio turns it into a scale with its own font rules
        flow.append({"kind": "text", "keys": list(group), "role": role, "fontKey": fkey, "upper": s.get("font") == "caps", "size": size})
    while flow and flow[-1]["kind"] == "divider":
        flow.pop()
    while flow and flow[0]["kind"] == "divider":
        flow.pop(0)
    # the box the words live in: where Quick Invitations put them, a little roomier
    ys = [(s["y"] + dy - s.get("size", 40) * 0.75, s["y"] + dy + s.get("size", 40) * 0.75) for s in texts]
    y0, y1 = min(a for a, _ in ys) - 30, max(b for _, b in ys) + 30
    pics = []
    for s in slots:
        if s.get("type") not in ("art", "image") or not s.get("src"):
            continue
        # a wash (soft light behind the words) or a pop-up decoration is part of what the words sit on, not in their way
        kind = "wash" if s.get("wash") or s["src"].startswith("washes/") else "pop" if s.get("pop") else s["type"]
        cy = s["y"] + (dy if s["type"] == "art" else 0)
        f, ratio = art_file(s["src"], kind, s.get("size", 200), art_color)
        if not f:
            continue
        h = s.get("size", 200)
        w = h * ratio
        if s.get("max_width") and w > s["max_width"]:
            w = s["max_width"]; h = w / ratio
        pics.append({"file": f, "kind": kind, "x": round(s["x"] - w / 2, 1), "y": round(cy - h / 2, 1), "w": round(w, 1), "h": round(h, 1)})
        # keep the words off a picture below or above the text block
        if kind == "image":
            top, bot = cy - h / 2, cy + h / 2
            if top > (y0 + y1) / 2:
                y1 = min(y1, top - 20)
            elif bot < (y0 + y1) / 2:
                y0 = max(y0, bot + 20)
    x0, x1 = 540 - mtw / 2 - 20, 540 + mtw / 2 + 20
    fit = (look_over or {}).get("fit_box") if look_over else None
    fit = fit or ev_fit or sc.get("fit_box")
    if fit:  # the design's own band for the words
        y0, y1 = float(fit[0]), float(fit[1])
        if sc.get("sized_for_phone"):  # pages made for phones: a little more room so the words stay large
            pad = (y1 - y0) * 0.15
            y0, y1 = y0 - pad, y1 + pad
    # background-aware: slide the words (and the calligraphy that goes with them) to the calmest part of the picture
    lo, hi = 0.06 * H, 0.94 * H
    for pc in pics:
        if pc["kind"] != "image":  # washes, pop-ups and calligraphy do not push the words around
            continue
        if pc["y"] > (y0 + y1) / 2:
            hi = min(hi, pc["y"] - 16)
        else:
            lo = max(lo, pc["y"] + pc["h"] + 16)
    placed = fit or sc.get("auto_place") is False
    shift = 0
    busy = None
    if not placed:
        busy = busy_map(name, (sc.get("bg_from") or 0) / FPS, dur)
        need = max(260.0, (y1 - y0) - 60)  # the words' own height (without the box's padding)
        # a slightly shorter band (smaller words, never below the readable minimum) beats words over a chandelier
        typical = float(busy[:, int(max(0, x0) / 4):int(min(W, x1) / 4)].mean()) if busy is not None else 0
        best = None
        for frac in (1.0, 0.85, 0.72):
            t, b, sc_ = calm_band(busy, x0, x1, need * frac, lo, max(hi, lo + need * frac), (y0 + y1) / 2)
            if sc_ is None:
                best = best or (t, b); break
            sc_ += (1 - frac) * typical * 1.2
            if best is None or sc_ < best[2]:
                best = (t, b, sc_)
        top, bot = best[0], best[1]
        shift = (top - 30) - y0
        y0, y1 = top - 30, bot + 30
        y0, y1 = max(lo, y0), min(max(hi, lo + need), y1)
    for pc in pics:
        if pc["kind"] == "art":
            pc["y"] = round(pc["y"] + shift, 1)
    # grow the area over calm background (open sky, plain plaster) so the words can be large;
    # it stops at the first busy rows (fireworks, chandeliers, people) and at pictures
    # (pages whose box the designer drew by hand keep it: painted faces on a dark picture can look 'calm')
    if busy is None:
        busy = busy_map(name, (sc.get("bg_from") or 0) / FPS, dur)
    fy0, fy1 = y0, y1  # the full box: used when the wording doesn't fit in the calm part
    y0, y1 = trim_busy(busy, x0, x1, y0, y1)
    if not fit:
        y0, y1 = extend_calm(busy, x0, x1, y0, y1, lo, hi)
    area = [round(max(0.04, x0 / W), 4), round(max(0.03, y0 / H), 4), round(min(0.96, x1 / W), 4), round(min(0.97, y1 / H), 4)]
    area_full = [area[0], round(max(0.03, min(y0, fy0) / H), 4), area[2], round(min(0.97, max(y1, fy1) / H), 4)]
    first_in = min((s.get("in", 0) for s in texts), default=0) / FPS
    # the words wait until doors, curtains and other big movement behind them have finished
    try:
        settle = settle_time(name, start, dur, (area[0], area[1], area[2], area[3]))
    except Exception:
        settle = 0.0
    # big movement behind the words: they come in as soon as it settles (not earlier, and not much later);
    # a calm page keeps the design's own timing
    if settle > 0:
        first_in = settle + 0.3
    reveal = sc.get("reveal") or tpl.get("text_reveal", "rise")
    return {
        "id": sc["id"], "dur": round(dur, 3),
        "bg": {"file": bg["file"], "hd": bg["hd"], "from": round(start, 3), "until": round(min(bg["duration"], start + dur), 3)},
        "area": area, "areaFull": area_full, "delay": round(max(0.0, first_in - 0.3), 2), "reveal": "blur" if reveal == "blur" else "rise",
        "palette": pal, "flow": flow, "pictures": pics, "cut": sc.get("transition_in") == "cut",
    }


# Hand adjustments, checked against rendered frames, kept here so a re-import keeps them.
# Emerald Mughal Doors: the card unfolds into a wide screen, so the design's own text box and the
# Arabic blessings sat on the gold border; the words and calligraphy now stay inside the green panel.
FIXES = {
    "mg_emerald_doors": {
        "bismillah": {"delay": 2.9, "area": [0.34, 0.53, 0.66, 0.70], "areaFull": [0.34, 0.53, 0.66, 0.71], "art_scale": {"bismillah": 0.7, "allah_medallion": 0.6},
                      "sizes": {"bismillah_line1": 44}},
        "closing": {"delay": 2.9, "area": [0.325, 0.455, 0.675, 0.725], "areaFull": [0.325, 0.40, 0.675, 0.735], "art_scale": {"barakallah": 0.82},
                    "art_to_area": ["barakallah"], "sizes": {"compliments": 84, "compliments_label": 34}},
        # every page on the arch card: long text may grow only to the bottom of the green panel, not onto the border
        "bg:mg_frame_emerald": {"areaFull_bottom": 0.765},
    },
}


def apply_fixes(own, sc):
    by_bg = FIXES.get(own, {}).get("bg:" + str((sc.get("bg") or {}).get("hd")))
    if by_bg and sc.get("areaFull"):
        sc["areaFull"][3] = min(sc["areaFull"][3], by_bg["areaFull_bottom"])
    f = FIXES.get(own, {}).get(sc.get("id"))
    if not f:
        return sc
    if "delay" in f:  # words and calligraphy wait until the card has finished unfolding
        sc["delay"] = max(sc.get("delay", 0), f["delay"])
    for k in ("area", "areaFull"):
        if k in f:
            sc[k] = list(f[k])
    for pic in sc.get("pictures", []):
        for name, k in f.get("art_scale", {}).items():
            if name in pic["file"]:
                cx = pic["x"] + pic["w"] / 2
                pic["w"], pic["h"] = round(pic["w"] * k, 1), round(pic["h"] * k, 1)
                pic["x"] = round(cx - pic["w"] / 2, 1)
        if any(n in pic["file"] for n in f.get("art_to_area", ())):
            pic["y"] = round(sc["area"][1] * H, 1)  # inside the words' area: it joins the text block
    for it in sc.get("flow", []):
        if it.get("keys") and it["keys"][0] in f.get("sizes", {}):
            it["size"] = f["sizes"][it["keys"][0]]
    return sc


def convert(tdir):
    tpl = json.loads((tdir / "template.json").read_text(encoding="utf-8"))
    own = tdir.name
    fonts = tpl.get("fonts", {})
    fam = {k: font_family(fonts.get(k), k) for k in ("script", "caps", "serif")}
    scenes, events = [], None
    for sc in tpl["scenes"]:
        if sc.get("repeat") == "events":
            base = apply_fixes(own, scene_def(tpl, own, sc) or {}) or None
            if not base:
                continue
            variants = []
            for kw, ev in (sc.get("event_backgrounds") or {}).items():
                v = scene_def(tpl, own, sc, look_over=ev.get("look"), bg_over=ev.get("background"), extra_slots=ev.get("slots", ()), ev_fit=ev.get("fit_box"))
                if v:
                    variants.append({"match": kw, **apply_fixes(own, v)})
            events = {"base": base, "variants": variants}
            scenes.append({"id": "events"})
            continue
        d = scene_def(tpl, own, sc)
        if d:
            scenes.append(apply_fixes(own, d))
    if not events or len([s for s in scenes if s.get("id") != "events"]) < 5:
        return None
    pal = palette(tpl.get("ink_colors")) or {"accent": "#7A2E34", "ink": "#3A2A20", "muted": "#68482A", "line": "#A57E36"}
    # gallery still: the couple scene's background a little after its start
    cpl = next((s for s in scenes if s.get("id") == "couple"), None) or next(s for s in scenes if s.get("bg"))
    poster = OUT / "posters" / f"{own}.jpg"
    if not poster.exists():
        poster.parent.mkdir(parents=True, exist_ok=True)
        run(["ffmpeg", "-v", "error", "-y", "-ss", f"{cpl['bg']['from'] + 1.5:.2f}", "-i", str(QI / "templates" / cpl["bg"]["hd"] / "background.mp4"),
             "-frames:v", "1", "-vf", "scale=540:960", "-q:v", "4", str(poster)])
    return {
        "id": "qs_" + own, "source": own, "name": tpl.get("title", own), "description": tpl.get("description", ""),
        "tags": tpl.get("tags", []), "fonts": {"display": fam["caps"], "script": fam["script"], "body": fam["caps"], "serifBody": fam["serif"]},
        "palette": pal, "poster": f"qi/posters/{own}.jpg", "posterArea": cpl["area"],
        "defaults": tpl.get("defaults", {}), "scenes": scenes, "events": events,
    }


def main():
    cats = json.loads((QI / "categories.json").read_text(encoding="utf-8"))["categories"]
    cat = next((c for c in (cats if isinstance(cats, list) else cats.values()) if isinstance(c, dict) and c.get("id") == "marriage"), None) \
        or (cats.get("marriage") if isinstance(cats, dict) else None)
    stories = []
    # every multi-page wedding design (8 pages each); single-scene ones and broken files are skipped
    for tj in sorted(glob.glob(str(QI / "templates" / "*" / "template.json"))):
        tdir = Path(tj).parent
        if ONLY and tdir.name not in ONLY:
            continue
        try:
            t = json.loads(Path(tj).read_text(encoding="utf-8"))
            if len(t.get("scenes", [])) < 5:
                continue
            s = convert(tdir)
        except Exception as e:  # a design whose file this tool can't read is left out, not half-converted
            print("skip " + tdir.name + f"  (could not read: {e})")
            continue
        print(("ok  " if s else "skip") + " " + tdir.name + (f"  ({len(s['scenes'])} scenes, {len(s['events']['variants'])} event looks)" if s else ""))
        if s:
            stories.append(s)
    # trim every background to the part the stories use, and shift each scene's start point to match
    trims = {n: (max(0.0, min(a for a, _ in u) - 0.3), max(b for _, b in u) + 0.3) for n, u in USES.items()}
    prev = json.loads((OUT / "bg-trims.json").read_text()) if (OUT / "bg-trims.json").exists() else {}
    for p in ((OUT / "bg").glob("*.mp4") if (OUT / "bg").exists() else []):
        if p.stem not in trims or [round(x, 3) for x in trims[p.stem]] != prev.get(p.stem):
            p.unlink()  # gone or cut differently: make it again
    encode_trimmed({n: t for n, t in trims.items() if not (OUT / "bg" / f"{n}.mp4").exists()})
    def shift(sd):
        a = trims[sd["bg"]["hd"]][0]
        sd["bg"]["from"] = round(sd["bg"]["from"] - a, 3); sd["bg"]["until"] = round(sd["bg"]["until"] - a, 3)
    for st in stories:
        for sd in st["scenes"]:
            if sd.get("bg"):
                shift(sd)
        shift(st["events"]["base"])
        for v in st["events"]["variants"]:
            shift(v)
    # the rendering PC cuts the same part out of its 1080x1920 originals (worker/render.mjs)
    (OUT / "bg-trims.json").write_text(json.dumps({n: [round(a, 3), round(b, 3)] for n, (a, b) in sorted(trims.items())}, indent=1), encoding="utf-8")
    out = {"version": 1, "fps": round(FPS, 5), "source": "akyanu4/invite-app-worker",
           "sample": {"fields": {**(cat or {}).get("defaults", {}), **(cat or {}).get("sample", {}).get("fields", {})},
                      "events": (cat or {}).get("sample", {}).get("events", [])},
           "stories": stories}
    (OUT / "stories.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    size = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file())
    print(f"{len(stories)} stories -> {OUT} ({size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
