// ───────────────────────────── Layers (M3) ─────────────────────────────
// The editor's layer list: order by dragging (stacking, and for lines in the layout their order from the top),
// rename, show/hide, lock, duplicate, delete; Ctrl/Shift-click or the boxes to choose several, then act on all of
// them at once (show/hide, lock, move their timing together, stagger, same entrance). The timeline moves every chosen
// layer when one entrance is dragged. Undo covers every change.

const LY = { multi: new Set(), anchor: null, drag: null };
const layerName = (el) => el.label || (el.type === 'text' ? (el.text.split('\n')[0] || '(empty line)').slice(0, 40) : roleName(el));
const layerChosen = () => S.scene.elements.filter((e) => LY.multi.has(e.id));
function layersReset() { LY.multi.clear(); LY.anchor = null; }

/** Entrance start of a layer in seconds (its own setting, or where the plan puts it). */
function layerStart(el) {
  if (el.fxOpt?.start != null) return +el.fxOpt.start;
  try { const sc = buildProjectPlan([S.scene], 'reveal', 1).scenes[0]; return sc.t0.get(el.id) ?? 0; } catch { return 0; }
}
function setLayerStart(el, t) { el.fxOpt = { ...(el.fxOpt || {}), start: Math.max(0, Math.round(t * 20) / 20) }; }

function layersPanel(body) {
  const s = S.scene;
  for (const id of [...LY.multi]) if (!s.elements.some((e) => e.id === id)) LY.multi.delete(id);
  const many = LY.multi.size > 1;
  body.appendChild(h(`<div class="ly-head"><h3>Layers</h3><small class="muted">Drag to reorder · double-click to rename · Ctrl/Shift-click to choose several</small></div>`));
  const ul = h(`<ul class="elist ly-list"></ul>`);
  // top of the list = drawn last (in front)? No: the list follows the design's order, first = top of the card
  s.elements.forEach((el, i) => {
    const on = S.sel === el.id || LY.multi.has(el.id);
    const li = h(`<li class="ly-item ${on ? 'on' : ''} ${el.hidden ? 'ly-off' : ''}" draggable="true" data-i="${i}">
      <input type="checkbox" class="ly-pick" ${LY.multi.has(el.id) ? 'checked' : ''} aria-label="Choose">
      <span class="ly-grip" title="Drag to reorder">⋮⋮</span>
      <span class="t"><span class="ly-name">${esc(layerName(el))}</span><br><small>${esc(roleName(el))}${el.auto ? '' : ' · placed freely'}${el.locked ? ' · locked' : ''}${el.fxOpt?.start != null ? ` · in at ${(+el.fxOpt.start).toFixed(2)} s` : ''}</small></span></li>`);
    const mk = (ic, label, fn, txt) => { const b = h(`<button class="icon-btn" aria-label="${label}" title="${label}">${txt || icon(ic, 17)}</button>`); b.onclick = (e) => { e.stopPropagation(); fn(); }; li.appendChild(b); };
    mk('eye', el.hidden ? 'Show' : 'Hide', () => { el.hidden = !el.hidden; refresh(); renderTab(); }, el.hidden ? '○' : null);
    mk('lock', el.locked ? 'Unlock' : 'Lock (can\'t be moved on the card)', () => { el.locked = !el.locked; refresh(); renderTab(); }, el.locked ? '🔒' : '🔓');
    mk('edit', 'Rename', () => renameLayer(li, el), '✎');
    mk('copy', 'Duplicate', () => layerDuplicate([el]), '⧉');
    mk('trash', 'Delete', () => layerDelete([el]), '✕');
    $('.ly-pick', li).onclick = (e) => { e.stopPropagation(); e.target.checked ? LY.multi.add(el.id) : LY.multi.delete(el.id); if (!LY.multi.size) S.sel = el.id; LY.anchor = i; drawOverlay(); renderTab(); };
    li.onclick = (e) => {
      if (e.detail === 2 && !e.shiftKey && !e.ctrlKey && !e.metaKey) return renameLayer(li, el); // double-click: rename
      if (e.shiftKey && LY.anchor != null) { const [a, b] = [Math.min(LY.anchor, i), Math.max(LY.anchor, i)]; for (let k = a; k <= b; k++) LY.multi.add(s.elements[k].id); }
      else if (e.ctrlKey || e.metaKey) { LY.multi.has(el.id) ? LY.multi.delete(el.id) : LY.multi.add(el.id); if (S.sel && S.sel !== el.id) LY.multi.add(S.sel); LY.anchor = i; }
      else { LY.multi.clear(); LY.anchor = i; }
      S.sel = el.id; drawOverlay(); renderTab();
    };

    // drag to reorder
    li.addEventListener('dragstart', (e) => { LY.drag = i; li.classList.add('ly-dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(i)); } catch {} });
    li.addEventListener('dragend', () => { LY.drag = null; li.classList.remove('ly-dragging'); });
    li.addEventListener('dragover', (e) => { if (LY.drag == null) return; e.preventDefault(); const r = li.getBoundingClientRect(); li.classList.toggle('ly-above', e.clientY < r.top + r.height / 2); li.classList.toggle('ly-below', e.clientY >= r.top + r.height / 2); });
    li.addEventListener('dragleave', () => li.classList.remove('ly-above', 'ly-below'));
    li.addEventListener('drop', (e) => {
      e.preventDefault(); const from = LY.drag; if (from == null) return;
      const r = li.getBoundingClientRect(); let to = i + (e.clientY >= r.top + r.height / 2 ? 1 : 0);
      layerMove(from, to);
    });
    ul.appendChild(li);
  });
  body.appendChild(ul);
  if (many) body.appendChild(layerGroupBar());
}

/** Renames a layer in place (Enter keeps, Escape cancels; an empty name goes back to the automatic one). */
function renameLayer(li, el) {
  const nm = $('.ly-name', li); if (!nm) return;
  const inp = h(`<input class="ly-rename" maxlength="60" value="${esc(layerName(el))}">`); nm.replaceWith(inp); inp.focus(); inp.select();
  li.draggable = false; inp.onclick = (e) => e.stopPropagation();
  let over = false;
  const done = (save) => { if (over) return; over = true;
    if (save) { const v = inp.value.trim(), auto = el.type === 'text' ? el.text.split('\n')[0] : roleName(el); if (v && v !== auto) el.label = v; else delete el.label; refresh(); }
    renderTab(); };
  inp.onkeydown = (k) => { k.stopPropagation(); if (k.key === 'Enter') done(true); if (k.key === 'Escape') done(false); };
  inp.onblur = () => done(true);
}

/** Moves the layer at index from to the place before index to (to may be length). */
function layerMove(from, to) {
  const a = S.scene.elements; if (from === to || from + 1 === to) return;
  const [el] = a.splice(from, 1); a.splice(to > from ? to - 1 : to, 0, el);
  refresh(); renderTab();
}
function layerDuplicate(list) {
  const a = S.scene.elements, made = [];
  for (const el of list) {
    const c = JSON.parse(JSON.stringify(el, (k, v) => (k.startsWith('_') ? undefined : v)));
    c.id = uid(); if (c.label) c.label += ' copy';
    if (!c.auto && c.x != null) { c.x += 0.03; c.y += 0.03; } // placed freely: a little offset so both show
    a.splice(a.indexOf(el) + 1, 0, c); made.push(c.id);
  }
  LY.multi = new Set(made.length > 1 ? made : []); S.sel = made[made.length - 1];
  refresh(); renderTab(); toast(made.length > 1 ? `${made.length} layers duplicated.` : 'Layer duplicated.');
}
function layerDelete(list) {
  const ids = new Set(list.map((e) => e.id));
  S.scene.elements = S.scene.elements.filter((e) => !ids.has(e.id));
  if (ids.has(S.sel)) S.sel = null; layersReset();
  refresh(); renderTab(); toast(`${ids.size === 1 ? 'Layer' : ids.size + ' layers'} deleted. Undo brings ${ids.size === 1 ? 'it' : 'them'} back.`);
}

/** Actions for several chosen layers at once. */
function layerGroupBar() {
  const list = layerChosen(), n = list.length;
  const bar = h(`<div class="ly-group"><b>${n} layers chosen</b>
    <div class="ly-row"><button class="btn ghost sm" data-g="hide">${list.every((e) => e.hidden) ? 'Show' : 'Hide'} all</button><button class="btn ghost sm" data-g="lock">${list.every((e) => e.locked) ? 'Unlock' : 'Lock'} all</button>
      <button class="btn ghost sm" data-g="dup">Duplicate</button><button class="btn ghost sm" data-g="del">Delete</button></div>
    <div class="ly-row"><span>Timing</span><button class="btn ghost sm" data-g="earlier">− 0.25 s</button><button class="btn ghost sm" data-g="later">+ 0.25 s</button>
      <button class="btn ghost sm" data-g="together">Together</button><button class="btn ghost sm" data-g="stagger">One after another</button></div>
    <div class="ly-row"><span>Entrance</span><select data-g="fx"><option value="">Choose an entrance for all…</option>${Object.entries(TEXT_FX).map(([k, f]) => `<option value="${k}">${esc(f.name || k)}</option>`).join('')}</select></div>
    <button class="btn ghost sm" data-g="clear">Clear the choice</button></div>`);
  const go = (fn, msg) => { fn(); refresh(); renderTab(); if (msg) toast(msg); };
  $('[data-g=hide]', bar).onclick = () => { const v = !list.every((e) => e.hidden); go(() => list.forEach((e) => (e.hidden = v))); };
  $('[data-g=lock]', bar).onclick = () => { const v = !list.every((e) => e.locked); go(() => list.forEach((e) => (e.locked = v))); };
  $('[data-g=dup]', bar).onclick = () => layerDuplicate(list);
  $('[data-g=del]', bar).onclick = () => layerDelete(list);
  const shift = (d) => go(() => list.forEach((e) => setLayerStart(e, layerStart(e) + d)), `Moved ${d < 0 ? 'earlier' : 'later'} by 0.25 s.`);
  $('[data-g=earlier]', bar).onclick = () => shift(-0.25);
  $('[data-g=later]', bar).onclick = () => shift(0.25);
  $('[data-g=together]', bar).onclick = () => { const t = Math.min(...list.map(layerStart)); go(() => list.forEach((e) => setLayerStart(e, t)), `All come in together at ${t.toFixed(2)} s.`); };
  $('[data-g=stagger]', bar).onclick = () => { const t = Math.min(...list.map(layerStart)); go(() => list.forEach((e, k) => setLayerStart(e, t + k * 0.35)), 'One after another, 0.35 s apart (in list order).'); };
  $('[data-g=fx]', bar).onchange = (e) => { const fx = e.target.value; if (!fx) return; go(() => list.filter((x) => x.type === 'text').forEach((x) => (x.fx = fx)), `${TEXT_FX[fx]?.name || fx} on ${list.filter((x) => x.type === 'text').length} text layer(s).`); };
  $('[data-g=clear]', bar).onclick = () => { layersReset(); renderTab(); drawOverlay(); };
  return bar;
}
