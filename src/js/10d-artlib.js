// ───────────────────────────── Art library: calligraphy, washes, illustrations, sketches, ornaments ─────────────────────────────
// media/artlib/index.json (tools/import_art.py). A piece becomes a media element on the page:
//   flow    calligraphy: in the text flow at the top, recoloured to the design (el.tint 'auto' or a colour)
//   behind  washes: the whole page, under everything
//   free    illustrations, sketches, ornaments: placed in the clear part of the card, draggable
// Pictures are 'lib:' files, so HD orders carry them as they are (no upload).

const ART_CATS = [['calligraphy', 'Calligraphy'], ['washes', 'Washes'], ['illustrations', 'Illustrations'], ['sketches', 'Sketches'], ['ornaments', 'Ornaments']];
const ARTLIB = { items: null, cat: 'calligraphy', q: '' };
async function loadArtLib() {
  if (ARTLIB.items) return ARTLIB.items;
  try { const r = await fetch('media/artlib/index.json', { cache: 'no-cache' }); ARTLIB.items = r.ok ? (await r.json()).items || [] : []; } catch { ARTLIB.items = []; }
  return ARTLIB.items;
}

// recoloured copies of mask pictures (white calligraphy), cached by picture, colour and size
const TINTS = new Map();
function tintedArt(src, color, w, h) {
  const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h)), key = `${src.src || src.currentSrc}|${color}|${W}x${H}`;
  let cv = TINTS.get(key);
  if (!cv) {
    if (TINTS.size > 60) TINTS.clear();
    cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
    x.drawImage(src, 0, 0, W, H); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, W, H);
    TINTS.set(key, cv);
  }
  return cv;
}
const artColor = (scene, el) => (el.tint && el.tint !== 'auto' ? el.tint : decorColor(scene, { color: 'auto' }));

/** Draws a media element that is a recolourable mask (calligraphy), fitted inside its box. */
function drawTintedMedia(c, scene, el, src, b) {
  const sw = src.naturalWidth || src.videoWidth, sh = src.naturalHeight || src.videoHeight; if (!sw) return;
  const k = Math.min(b.w / sw, b.h / sh), w = sw * k, h = sh * k, m = c.getTransform(), px = Math.hypot(m.a, m.b) || 1;
  c.drawImage(tintedArt(src, artColor(scene, el), w * px, h * px), b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h);
}

// the phrase each calligraphy piece shows (without vowel marks), to find the same words typed on the page
const ARABIC_KEYS = { calligraphy_bismillah: /بسم\s*[اٱ]?لله/, calligraphy_barakallah: /بارك\s*[اٱ]?لله/, calligraphy_inshaallah: /شا?ء?\s*[اٱ]?لله|ان\s*شاء/, calligraphy_allah_medallion: /^\s*[اٱ]?لله\s*$/, calligraphy_azwaja: /ازواجا|أزواجا/ };
function addArt(s, it) {
  const { W, H } = FORMATS[s.format];
  const id = addLibraryMedia(s, { file: it.file, kind: 'image', name: it.name, w: it.w, h: it.h });
  let el;
  if (it.place === 'behind') {
    s.elements = s.elements.filter((e) => !(e.type === 'media' && e.behind && e.wash)); // one wash at a time
    el = { id: uid('m'), type: 'media', media: id, x: 0, y: 0, w: W, h: H, scale: 1, auto: false, behind: true, wash: true, locked: true };
    s.elements.unshift(el);
  } else if (it.place === 'flow') {
    const bw = Math.min(W * (it.w / it.h > 2.2 ? 0.6 : 0.3), 620), bh = bw * (it.h / it.w);
    el = { id: uid('m'), type: 'media', media: id, x: (W - bw) / 2, y: 0, w: bw, h: bh, scale: 1, auto: true, inFlow: true, tint: 'auto' };
    // a typed Bismillah (or the same phrase) on the page is replaced by the calligraphy, not shown twice
    const same = s.elements.find((e) => e.type === 'text' && !e.hidden && (e.role === 'arabic' || /[\u0600-\u06FF]/.test(e.text)) && ARABIC_KEYS[it.id]?.test(e.text.replace(/[\u064B-\u065F\u0670]/g, '')));
    const first = same ? s.elements.indexOf(same) : s.elements.findIndex((e) => e.auto && !e.hidden && (e.type === 'text' || e.inFlow));
    s.elements.splice(Math.max(0, first), 0, el);
    if (same) { same.hidden = true; el.replaced = same.id; }
  } else {
    el = newMediaEl(s, id, W); el.w = Math.min(W * 0.45, 480); el.h = el.w * (it.h / it.w);
    placeClear(s, el); s.elements.push(el);
  }
  if (it.tint && !el.tint) el.tint = 'auto';
  return el;
}

async function openArtLibrary() {
  const items = await loadArtLib(), s = S.scene;
  const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  m.innerHTML = `<div class="sheet wide art-sheet"><button class="icon-btn close" aria-label="Close">${icon('close')}</button>
    <h2>Art library</h2><p class="muted">Calligraphy takes your design's colour. Washes go behind everything; illustrations go in the clear part of the card and can be dragged.</p>
    <div class="art-bar"><div class="fx-tags art-cats"></div><input class="art-q" type="search" placeholder="Search: bismillah, couple, mehndi…"></div>
    <div class="art-grid"></div></div>`;
  document.body.appendChild(m);
  const close = () => m.remove();
  $('.close', m).onclick = close; m.onclick = (e) => { if (e.target === m) close(); };
  const cats = $('.art-cats', m), grid = $('.art-grid', m), q = $('.art-q', m); q.value = ARTLIB.q;
  const p = scenePalette(s), bgCol = p.bg || p.paper || (p.light && relLum(hexToRgb(p.light)) > 0.5 ? p.light : '#1E2A24'), tint = decorColor(s, { color: 'auto' });
  const show = () => {
    cats.replaceChildren(...ART_CATS.map(([k, n]) => { const b = h(`<button class="${ARTLIB.cat === k && !ARTLIB.q ? 'on' : ''}">${n} <small>${items.filter((i) => i.cat === k).length}</small></button>`); b.onclick = () => { ARTLIB.cat = k; ARTLIB.q = ''; q.value = ''; show(); }; return b; }));
    const words = ARTLIB.q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = words.length ? items.filter((i) => words.every((w) => (i.name + ' ' + i.tags + ' ' + i.cat).toLowerCase().includes(w))) : items.filter((i) => i.cat === ARTLIB.cat);
    grid.replaceChildren();
    if (!list.length) grid.appendChild(h(`<p class="muted">Nothing found. Try another word.</p>`));
    for (const it of list) {
      const b = h(`<button class="art-item ${it.cat}"><canvas width="240" height="180"></canvas><span>${esc(it.name)}</span></button>`);
      const cv = $('canvas', b), x = cv.getContext('2d');
      x.fillStyle = it.tint ? bgCol : '#F4EEE4'; x.fillRect(0, 0, 240, 180);
      const im = new Image(); im.onload = () => {
        const k = Math.min(220 / im.width, 160 / im.height), w = im.width * k, hh = im.height * k;
        if (it.tint) x.drawImage(tintedArt(im, tint, w, hh), 120 - w / 2, 90 - hh / 2);
        else x.drawImage(im, 120 - w / 2, 90 - hh / 2, w, hh);
      };
      im.src = mediaUrl('lib:' + it.file);
      b.onclick = async () => {
        const el = addArt(s, it); close(); await prepareMedia(s); S.sel = el.id; refresh(); setTab('text');
        toast(el.replaced ? 'The calligraphy replaces the typed line (hidden, not deleted: delete the calligraphy to bring it back).' : it.place === 'behind' ? 'Wash added behind the page.' : it.place === 'flow' ? 'Added above the words, in your design colour.' : 'Added in the clear part of the card. Drag to move it.');
      };
      grid.appendChild(b);
    }
  };
  q.oninput = () => { ARTLIB.q = q.value; show(); };
  show();
}

/** Controls for a selected art piece: colour for calligraphy, size, place. */
function artControls(body, el, commit) {
  const s = S.scene;
  if (el.tint) {
    const p = paletteOf(tplById(s.template), s.variant);
    const cols = [...new Set([p.accent, p.ink, p.line, p.muted, '#C9A45C', '#7A1F2B', '#1F5A43', '#FFFFFF'].filter(Boolean))];
    const f = h(`<div class="field"><span>Colour</span><div class="swatches"></div></div>`), sw = $('.swatches', f);
    const auto = h(`<button class="sw auto ${el.tint === 'auto' ? 'on' : ''}" title="The design's colour"></button>`); auto.onclick = () => { el.tint = 'auto'; commit(); renderTab(); }; sw.appendChild(auto);
    for (const c of cols) { const b = h(`<button class="sw ${el.tint === c ? 'on' : ''}" style="background:${c}"></button>`); b.onclick = () => { el.tint = c; commit(); renderTab(); }; sw.appendChild(b); }
    body.appendChild(f);
  }
  if (el.wash) { body.appendChild(h(`<p class="note">A wash covers the whole page behind everything. Delete it to remove it.</p>`)); return; }
  const sz = h(`<label class="field"><span>Size</span><input type="range" min="0.4" max="2" step="0.02"></label>`);
  $('input', sz).value = el.scale || 1; $('input', sz).oninput = (e) => { el.scale = +e.target.value; commit(); }; body.appendChild(sz);
  const fl = h(`<div class="field"><span>Placement</span><div class="seg"><button data-f="1">With the words</button><button data-f="0">Free</button></div></div>`);
  $$('button', fl).forEach((b) => { b.classList.toggle('on', (b.dataset.f === '1') === !!el.inFlow); b.onclick = () => { el.inFlow = b.dataset.f === '1'; el.auto = el.inFlow; if (!el.inFlow) placeClear(s, el); commit(); renderTab(); }; });
  body.appendChild(fl);
}
