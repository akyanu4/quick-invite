"""Sage Pavilion background: ivory paper with a thick emerald cusped arch in the top 10%
and a floral jaali (interlocking-circle four-petal flowers) filling the space above it.
  python3 tools/painted/draw_sage_arch.py [out.png]"""
import sys, math
import cairocffi as cairo, numpy as np
from PIL import Image, ImageFilter
W, H = 1080, 1920; T = int(H * 0.10)
INK, DARK, SHINE = (0x1E, 0x55, 0x46), (0x17, 0x47, 0x3A), (0x6F, 0xB5, 0x98)
rgb = lambda c: [v / 255 for v in c]

def paper():
    rng = np.random.default_rng(7)
    n = rng.normal(0, 1, (H // 2, W // 2)).astype(np.float32)
    g = np.array(Image.fromarray(((n * 20) + 128).clip(0, 255).astype(np.uint8)).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.2)), np.float32) - 128
    base = np.array([250, 247, 240], np.float32)[None, None, :] + g[..., None] * 0.09
    yy, xx = np.mgrid[0:H, 0:W]; vig = 1 - 0.035 * (((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
    return (base * vig[..., None]).clip(0, 255).astype(np.uint8)

def half():
    pts = [(0, T), (26, T), (26, T - 22)]; x0 = 26
    for x1, ym, ytop in [(150, T - 30, T - 70), (300, T - 70, T - 110), (450, T - 110, T - 150)]:
        pts.append(('c', (x0 + 10, ytop + 10), (x1 - 40, ytop - 8), (x1 - 10, ym))); x0 = x1 - 10
    pts.append(('c', (500, T - 150), (530, T - 170), (540, T - 182)))
    return pts

def arch(c):
    P = half(); m = lambda p: (W - p[0], p[1])
    c.move_to(*P[0])
    for p in P[1:]:
        c.curve_to(*p[1], *p[2], *p[3]) if p[0] == 'c' else c.line_to(*p)
    for i in range(len(P) - 1, 0, -1):
        p, prev = P[i], P[i - 1]; pp = prev[3] if prev[0] == 'c' else prev
        c.curve_to(*m(p[2]), *m(p[1]), *m(pp)) if p[0] == 'c' else c.line_to(*m(pp))

def jaali(c, s=46):
    # circles on a square grid and on its centres: their overlaps read as four-petal flowers
    r = s / 2
    c.set_source_rgb(*rgb(INK)); c.set_line_width(2.6)
    for j in range(-1, int(T / s) + 3):
        for i in range(-1, int(W / s) + 3):
            for ox, oy in ((0, 0), (0.5, 0.5)):
                c.new_sub_path(); c.arc((i + ox) * s, (j + oy) * s, r, 0, 2 * math.pi)
    c.stroke()
    # a small bud where the petals meet
    for j in range(-1, int(T / s) + 3):
        for i in range(-1, int(W / s) + 3):
            for ox, oy in ((0.5, 0), (0, 0.5)):
                c.new_sub_path(); c.arc((i + ox) * s, (j + oy) * s, 3.2, 0, 2 * math.pi)
    c.fill()

def draw(out):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(surf)
    c.save(); arch(c); c.line_to(W, 0); c.line_to(0, 0); c.close_path(); c.clip(); jaali(c); c.restore()
    c.new_path(); arch(c); c.set_line_join(cairo.LINE_JOIN_ROUND); c.set_line_cap(cairo.LINE_CAP_ROUND)
    c.set_source_rgb(*rgb(DARK)); c.set_line_width(12); c.stroke_preserve()
    c.set_source_rgb(*rgb(SHINE)); c.set_line_width(2.6); c.stroke()
    c.set_source_rgb(*rgb(DARK)); c.rectangle(0, 0, W, 7); c.fill()
    a = np.frombuffer(surf.get_data(), np.uint8).reshape(H, W, 4).astype(np.float32)
    al = a[..., 3:4] / 255; col = a[..., [2, 1, 0]] / np.maximum(al, 1e-6)
    Image.fromarray((paper() * (1 - al) + col * al).clip(0, 255).astype(np.uint8)).save(out)

if __name__ == "__main__":
    draw(sys.argv[1] if len(sys.argv) > 1 else "tools/painted/il_sage_pavilion.png")
