"""Copies the Quick Invitations art library into the Studio (the source repo is only read).

    python3 tools/import_art.py [path/to/invite-app-worker]

Writes media/artlib/<category>/<id>.webp and media/artlib/index.json:
  calligraphy  white masks, recoloured in the editor to the design's colour (tint: true), kept sharp (lossless)
  washes       full-page colour veils that sit behind everything (place: behind)
  illustrations, sketches  cut-out scenes (place: free, put in the clear part of the card)
  ornaments    the Studio's own decor pictures (media/decor), listed too
"""
import json, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
QI = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / 'akyanu4' / 'invite-app-worker'
ART = QI / 'worker' / 'art'
OUT = ROOT / 'media' / 'artlib'

NAMES = {
    'allah_medallion': ('Allah medallion', 'allah name medallion islamic'), 'azwaja': ('Wa khalaqna kum azwaja', 'quran verse pairs nikah'),
    'barakallah': ('Barakallahu lakuma', 'blessing dua nikah'), 'bismillah': ('Bismillah', 'bismillah opening islamic'), 'inshaallah': ('In sha Allah', 'inshallah islamic'),
    'haldi': ('Haldi yellow', 'haldi turmeric yellow'), 'ivory_top': ('Ivory glow at the top', 'ivory light top'), 'mehndi': ('Mehndi green', 'mehndi henna green'),
    'night_top': ('Night sky at the top', 'night dark top'), 'nikah': ('Nikah lilac', 'nikah soft lilac'), 'walima': ('Walima blue', 'walima valima blue night'),
    'baraat_dancers': ('Baraat dancers', 'baraat dance groom'), 'blue_roses_pop_0': ('Blue roses (left)', 'flowers roses blue corner'), 'blue_roses_pop_1': ('Blue roses (right)', 'flowers roses blue corner'),
    'couple_chairs': ('Couple on chairs', 'couple stage reception'), 'couple_nikah': ('Nikah couple', 'couple nikah bride groom'), 'couple_red': ('Couple in red', 'couple bride red'),
    'couple_suit': ('Couple, groom in suit', 'couple reception suit'), 'couple_valima': ('Walima couple', 'couple walima valima'), 'dholak_women': ('Dholak night', 'dholak mehndi women songs'),
    'nikah_family': ('Nikah with family', 'family nikah'), 'sage_reception': ('Reception (sage)', 'reception couple sage'), 'sage_sofa': ('Couple on sofa (sage)', 'couple sofa sage'),
    'sage_walk': ('Couple walking (sage)', 'couple walk sage'), 'stage_family': ('Family on stage', 'family stage reception'), 'valima_hugs': ('Walima greetings', 'walima valima hugs family'),
}


def name_of(stem):
    base = stem[3:] if stem.startswith('sk_') else stem
    n, tags = NAMES.get(base, (base.replace('_', ' ').capitalize(), base.replace('_', ' ')))
    return n, tags


def save(im, dst, max_side, lossless=False):
    im = im.convert('RGBA')
    k = min(1, max_side / max(im.size))
    if k < 1:
        im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    bbox = im.getchannel('A').getbbox()  # trim empty margins so the art sits where it is placed
    if bbox and bbox != (0, 0, im.width, im.height):
        im = im.crop(bbox)
    dst.parent.mkdir(parents=True, exist_ok=True)
    im.save(dst, 'WEBP', lossless=lossless, quality=82, method=6)
    return im.size


def main():
    items = []
    for cat, folder, max_side, extra in [
        ('calligraphy', 'calligraphy', 1200, {'tint': True, 'place': 'flow'}),
        ('washes', 'washes', 1080, {'place': 'behind'}),
        ('illustrations', 'illustrations', 900, {'place': 'free'}),
    ]:
        for f in sorted((ART / folder).glob('*.png')):
            stem = f.stem
            c = 'sketches' if cat == 'illustrations' and stem.startswith('sk_') else cat
            im = Image.open(f)
            if cat == 'washes':  # a full-page veil keeps its page size (no trimming)
                dst = OUT / c / f'{stem}.webp'; dst.parent.mkdir(parents=True, exist_ok=True)
                im.convert('RGBA').resize((540, 960), Image.LANCZOS).save(dst, 'WEBP', quality=80, method=6); w, h = 540, 960
            else:
                w, h = save(im, OUT / c / f'{stem}.webp', max_side, lossless=(cat == 'calligraphy'))
            n, tags = name_of(stem)
            items.append({'id': f'{c}_{stem}', 'cat': c, 'name': n + (' (sketch)' if c == 'sketches' else ''), 'tags': tags, 'file': f'artlib/{c}/{stem}.webp', 'w': w, 'h': h, **extra})
    # the Studio's own ornament pictures
    for f in sorted((ROOT / 'media' / 'decor').glob('*.webp')):
        im = Image.open(f)
        items.append({'id': f'ornaments_{f.stem}', 'cat': 'ornaments', 'name': f.stem.replace('_', ' ').capitalize(), 'tags': f.stem.replace('_', ' '), 'file': f'decor/{f.name}', 'w': im.width, 'h': im.height, 'place': 'free'})
    (OUT / 'index.json').write_text(json.dumps({'_help': 'Art library for the editor (tools/import_art.py). tint: recoloured to the design. place: flow (above the words), behind (full page), free (clear part of the card).', 'items': items}, indent=1))
    size = sum(p.stat().st_size for p in OUT.rglob('*.webp'))
    print(f'{len(items)} pieces, {size / 1e6:.1f} MB of pictures in {OUT}')


if __name__ == '__main__':
    main()
