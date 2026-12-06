// ───────────────────────────── drag an effect onto the page ─────────────────────────────
// Tiles in the Motion tab: drag one onto a line, a picture or the empty page, like dropping an animation preset onto
// a layer. Works with a mouse and a finger (pointer events, not HTML drag). Tapping a tile then tapping the page
// does the same on small screens. Where it lands:
//   text effects  → the line dropped on, or every line of the page when dropped on the background
//   picture ones  → the picture dropped on, or every picture of the page
//   styles, exits, page animations → the whole page

const DF = { armed: null, ghost: null, over: null };

function dropTargetAt(x, y) {
  const hit = document.elementsFromPoint(x, y);
  const box = hit.find((n) => n.dataset && n.dataset.id && n.closest && n.closest('#overlay'));
  if (box) return { el: S.scene.elements.find((e) => e.id === box.dataset.id), node: box };
  if (hit.some((n) => n.id === 'cv' || n.id === 'overlay' || (n.closest && n.closest('#overlay')))) return { el: null, node: $('#overlay') };
  return null;
}

/** Applies a library item where it was dropped. Returns what to tell the person. */
function dropFx(item, el) {
  const s = S.scene;
  const isPic = el && (el.type === 'media' || el.type === 'photo' || el.type === 'decor');
  if (item.kind === 'text' || item.kind === 'hold') {
    if (isPic) return `${item.name} is for words. Drop it on a line, or on the page for every line.`;
    if (el) { if (item.kind === 'text') el.fx = item.id; else el.fxHold = item.id; s.motionAuto = false; return `${item.name} on “${el.text.split('\n')[0].slice(0, 30)}”.`; }
    mlApply(item, [s]); return `${item.name} on every line of this page.`;
  }
  if (item.kind === 'pic' || item.kind === 'loop') {
    if (el && el.type === 'text') return `${item.name} is for pictures. Drop it on a picture, or on the page.`;
    if (el) { if (item.kind === 'pic') el.fx = item.id; else el.fxLoop = item.id; s.motionAuto = false; return `${item.name} on this picture.`; }
    mlApply(item, [s]); return `${item.name} on every picture of this page.`;
  }
  mlApply(item, [s]);
  return `${item.name} on this page.`;
}

function dragTiles(body) {
  body.appendChild(h(`<h3>Drag onto the page</h3>`));
  body.appendChild(h(`<p class="note">Drag an effect onto a line, a picture or the background. Or tap one, then tap where it should go.</p>`));
  const groups = [['text', 'Text: Adobe-style', (x) => TEXT_FX[x.id]?.adobe], ['text', 'Text: elegant', (x) => !TEXT_FX[x.id]?.adobe], ['hold', 'While it is read'], ['pic', 'Pictures'], ['loop', 'Picture loops'], ['object', 'Page animations'], ['exit', 'Words leave'], ['style', 'Whole styles']];
  const cat = motionCatalog();
  for (const [kind, title, keep] of groups) {
    const items = cat.filter((x) => x.kind === kind && (!keep || keep(x)));
    if (!items.length) continue;
    const det = h(`<details class="df-group" ${kind === 'text' && title.includes('Adobe') ? 'open' : ''}><summary>${esc(title)} <span class="muted">${items.length}</span></summary><div class="df-tiles"></div></details>`);
    const wrap = $('.df-tiles', det);
    for (const item of items) {
      const tile = h(`<button class="df-tile" data-k="${kind}">${esc(item.name)}</button>`);
      tile.addEventListener('pointerdown', (ev) => dragStart(ev, item, tile));
      wrap.appendChild(tile);
    }
    body.appendChild(det);
  }
}

function dragStart(ev, item, tile) {
  ev.preventDefault();
  const sx = ev.clientX, sy = ev.clientY; let moved = false;
  const move = (e) => {
    if (!moved && Math.hypot(e.clientX - sx, e.clientY - sy) < 6) return;
    if (!moved) { moved = true; DF.ghost = h(`<div class="df-ghost">${esc(item.name)}</div>`); document.body.appendChild(DF.ghost); }
    DF.ghost.style.transform = `translate(${e.clientX + 12}px, ${e.clientY + 12}px)`;
    const t = dropTargetAt(e.clientX, e.clientY);
    if (DF.over && DF.over !== t?.node) DF.over.classList.remove('df-over');
    DF.over = t?.node || null; if (DF.over) DF.over.classList.add('df-over');
  };
  const up = (e) => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
    DF.ghost?.remove(); DF.ghost = null; DF.over?.classList.remove('df-over'); DF.over = null;
    if (!moved) { armTile(item, tile); return; } // a tap: pick it, then tap the page
    const t = dropTargetAt(e.clientX, e.clientY);
    if (t) finishDrop(item, t.el);
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
}

function armTile(item, tile) {
  $$('.df-tile.armed').forEach((x) => x.classList.remove('armed'));
  if (DF.armed && DF.armed.id === item.id && DF.armed.kind === item.kind) { DF.armed = null; return; }
  DF.armed = item; tile.classList.add('armed');
  toast(`Now tap a line, a picture or the page for ${item.name}.`);
  const once = (e) => {
    const t = dropTargetAt(e.clientX, e.clientY);
    if (!t) { if (!e.target.closest('.df-tile')) { DF.armed = null; $$('.df-tile.armed').forEach((x) => x.classList.remove('armed')); } return; }
    e.preventDefault(); e.stopPropagation();
    window.removeEventListener('pointerdown', once, true);
    const it = DF.armed; DF.armed = null;
    if (it) finishDrop(it, t.el);
  };
  window.addEventListener('pointerdown', once, true);
}

function finishDrop(item, el) {
  const msg = dropFx(item, el);
  if (el) S.sel = el.id;
  S.dirty = true; refresh(); renderTab(); toast(msg);
}
