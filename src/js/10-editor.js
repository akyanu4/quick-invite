// ───────────────────────────── invitation editor ─────────────────────────────
const E = { cv: null, ctx: null, scale: 1, disp: { w: 0, h: 0 }, ro: null, drag: null };

function enterEditor() {
  E.cv = $('#cv'); E.ctx = E.cv.getContext('2d');
  if (!E.ro) { E.ro = new ResizeObserver(() => fitStage()); E.ro.observe($('#stage')); }
  renderPagesBar();
  fitStage();
  setTab(S.tab);
}

function fitStage() {
  if (!S.scene || S.view !== 'editor') return;
  const st = $('#stage');
  const { W, H } = FORMATS[S.scene.format];
  const pad = window.innerWidth <= 900 ? 20 : 48;
  const aw = st.clientWidth - pad, ah = st.clientHeight - pad - ($('#pages-bar')?.offsetHeight || 0);
  if (aw <= 0 || ah <= 0) return;
  const k = Math.min(aw / W, ah / H);
  E.disp = { w: Math.floor(W * k), h: Math.floor(H * k) };
  const inner = $('#stage-inner');
  inner.style.width = E.disp.w + 'px'; inner.style.height = E.disp.h + 'px';
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  E.scale = Math.min(1, (E.disp.w * dpr) / W);
  E.cv.width = Math.round(W * E.scale); E.cv.height = Math.round(H * E.scale);
  refresh({ noHist: true });
}

/** Redraw + re-validate. Called after every change. */
function refresh(o = {}) {
  const s = S.scene;
  if (!s || !E.ctx) return;
  S.report = validateScene(s);
  renderScene(E.ctx, s, { scale: E.scale });
  drawOverlay();
  updateScore();
  if (S.tab === 'check' && !o.keepTab) renderTab();
  if (!o.noHist) { S.dirty = true; pushHist(); autosave(); }
  if (hasVideo(s) && !E.live) E.live = requestAnimationFrame(liveLoop);
}
/** Keeps animations playing on the editor canvas; layout and checks only rerun on edits. */
function liveLoop() {
  if (S.view !== 'editor' || !S.scene || !hasVideo(S.scene)) { E.live = 0; return; }
  if (!E.drag) renderScene(E.ctx, S.scene, { scale: E.scale });
  E.live = requestAnimationFrame(liveLoop);
}
window.studioRefresh = () => { bgCache.clear(); refresh({ noHist: true }); };
const pushHist = debounce(() => { S.hist.push(projectState()); updateUndo(); renderPagesBar(); }, 350);
const autosave = debounce(() => saveNow(true), 2500);
function saveNow(quiet) {
  if (!S.scene) return;
  if (S.comp) return saveComposition(quiet); // a Playground composition saves to the server, never to My invitations
  const r = saveProject(S.pages);
  S.dirty = false;
  if (r) cloudAfterSave(S.pages);
  if (!quiet) toast(r === 'partial' ? 'Saved, but photos were too large to keep in this browser.' : r ? 'Saved to My invitations.' : 'Could not save: this browser\'s storage is full.', r === true ? '' : 'bad');
}
function updateUndo() {
  const u = $('[data-act=undo]'), r = $('[data-act=redo]');
  if (u) u.disabled = !S.hist.canUndo; if (r) r.disabled = !S.hist.canRedo;
}
function restore(snap) {
  if (!snap) return;
  S.pages = snap.pages; S.page = clamp(snap.page || 0, 0, S.pages.length - 1); S.scene = S.pages[S.page];
  if (S.sel && !S.scene.elements.find((e) => e.id === S.sel)) S.sel = null;
  bgCache.clear(); fitStage(); renderTab(); updateUndo(); renderPagesBar();
}

function updateScore() {
  const r = S.report, p = $('#score-pill');
  if (!r || !p) return;
  p.className = 'score-pill ' + (r.critical.length ? 'bad' : r.score >= 90 ? 'ok' : 'warn');
  p.innerHTML = (r.critical.length ? icon('alert', 16) : icon('shield', 16)) + r.score;
  p.title = r.critical.length ? `${r.critical.length} problem(s) to fix before sharing` : `Layout score ${r.score}/100`;
  const step = S.tab === 'details' ? 'details' : 'design';
  $$('.stepper li[data-step]').forEach((li) => { li.classList.toggle('on', li.dataset.step === step); li.classList.toggle('done', li.dataset.step === 'details' && step !== 'details'); });
}

// ── overlay boxes for selecting, dragging and resizing ──
function drawOverlay() {
  const ov = $('#overlay'); const s = S.scene;
  const k = E.disp.w / FORMATS[s.format].W;
  const bad = new Set((S.report?.issues || []).filter((i) => i.sev === 'critical').flatMap((i) => i.els));
  const keep = new Set();
  for (const el of s.elements) {
    if (el.hidden || !el._box) continue;
    const r = el.type === 'text' && el._ink ? { x: el._ink.x - 10, y: el._box.y - 4, w: el._ink.w + 20, h: el._box.h + 8 } : el._box;
    let d = ov.querySelector(`[data-id="${el.id}"]`);
    if (!d) {
      d = document.createElement('div'); d.className = 'ob'; d.dataset.id = el.id; d.tabIndex = -1;
      d.innerHTML = '<span class="tag"></span><span class="h se" data-h="se"></span>' + (el.type === 'text' ? '<span class="h e" data-h="e"></span>' : '');
      d.addEventListener('pointerdown', onPointerDown);
      d.addEventListener('dblclick', () => { S.sel = el.id; setTab('details', el.id); });
      ov.appendChild(d);
    }
    keep.add(el.id);
    Object.assign(d.style, { left: r.x * k + 'px', top: r.y * k + 'px', width: r.w * k + 'px', height: r.h * k + 'px' });
    d.classList.toggle('sel', S.sel === el.id);
    d.classList.toggle('multi', LY.multi.has(el.id) && S.sel !== el.id); // chosen with others (Layers)
    d.classList.toggle('bad', bad.has(el.id));
    $('.tag', d).textContent = roleName(el) + (el.auto ? '' : ' · free');
  }
  for (const d of [...ov.children]) if (d.dataset.id && !keep.has(d.dataset.id)) d.remove();
  let g = $('.guide', ov); if (!g) { g = document.createElement('div'); g.className = 'guide'; ov.appendChild(g); }
}

function onPointerDown(ev) {
  const d = ev.currentTarget, id = d.dataset.id, el = S.scene.elements.find((e) => e.id === id);
  if (!el) return;
  if (ev.ctrlKey || ev.metaKey || ev.shiftKey) { // several layers: Ctrl/Shift-click on the card adds or removes one
    ev.preventDefault(); if (S.sel && S.sel !== id) LY.multi.add(S.sel);
    LY.multi.has(id) ? LY.multi.delete(id) : LY.multi.add(id); S.sel = id; drawOverlay(); if (S.tab === 'text') renderTab(); return;
  }
  if (!LY.multi.has(id)) LY.multi.clear();
  if (el.locked) { S.sel = id; drawOverlay(); toast('This layer is locked: unlock it in Layers or the timeline to move it.'); return; }
  ev.preventDefault();
  const wasSel = S.sel === id;
  S.sel = id;
  const k = E.disp.w / FORMATS[S.scene.format].W;
  const handle = ev.target.dataset.h || null;
  E.drag = { id, el, handle, sx: ev.clientX, sy: ev.clientY, moved: false, k, start: { x: el._box.x, y: el._box.y, w: el._box.w, h: el._box.h, scale: el.scale || 1, size: el.size || 320 }, wasSel };
  d.setPointerCapture(ev.pointerId);
  d.addEventListener('pointermove', onPointerMove);
  d.addEventListener('pointerup', onPointerUp, { once: true });
  d.addEventListener('pointercancel', onPointerUp, { once: true });
  drawOverlay();
}
function onPointerMove(ev) {
  const g = E.drag; if (!g) return;
  const dx = (ev.clientX - g.sx) / g.k, dy = (ev.clientY - g.sy) / g.k;
  if (!g.moved && Math.hypot(dx, dy) * g.k < 4) return;
  if (!g.moved) { g.moved = true; if (g.el.auto) { g.el.auto = false; g.el.x = g.start.x; g.el.y = g.start.y; if (g.el.type === 'text') g.el.w = g.start.w; } }
  const el = g.el, { W } = FORMATS[S.scene.format];
  const guide = $('#overlay .guide');
  if (!g.handle) {
    let nx = g.start.x + dx, ny = g.start.y + dy;
    const cxOff = el.type === 'text' && el._ink ? el._ink.x + el._ink.w / 2 - el._box.x : g.start.w / 2;
    const snap = Math.abs(nx + cxOff - W / 2) < 12;
    if (snap) nx = W / 2 - cxOff;
    guide.classList.toggle('on', snap);
    el.x = nx; el.y = ny;
  } else if (g.handle === 'se') {
    const f = clamp((g.start.h + dy) / g.start.h, 0.3, 3);
    if (el.type === 'text') el.scale = clamp(g.start.scale * f, 0.4, 2.4);
    else if (el.type === 'photo') el.size = clamp(g.start.size * f, 120, 900);
    else el.scale = clamp(g.start.scale * f, 0.3, 3);
  } else if (g.handle === 'e') {
    el.w = clamp(g.start.w + dx, 120, W);
  }
  layoutScene(S.scene); resolveColors(S.scene);
  renderScene(E.ctx, S.scene, { scale: E.scale });
  drawOverlay();
}
function onPointerUp(ev) {
  const g = E.drag; E.drag = null;
  ev.currentTarget.removeEventListener('pointermove', onPointerMove);
  $('#overlay .guide')?.classList.remove('on');
  if (!g) return;
  if (g.moved) { refresh(); if (S.tab === 'text') renderTab(); }
  else { setTab(g.el.type === 'photo' ? 'photo' : 'text'); refresh({ noHist: true }); }
}

function selEl() { return S.scene?.elements.find((e) => e.id === S.sel) || null; }

// ── tabs ──
function setTab(tab, focusId) {
  S.tab = tab;
  $$('#tabs [role=tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === tab));
  renderTab(focusId);
  updateScore();
}
function renderTab(focusId) {
  const body = $('#tab-body'); if (!body || !S.scene) return;
  const fn = { details: tabDetails, text: tabText, design: tabDesign, photo: tabPhoto, decor: tabDecor, motion: tabMotion, ai: tabAI, check: tabCheck }[S.tab];
  // redrawing the same tab keeps its scroll position, so the panel doesn't jump
  const keep = body.dataset.tab === S.tab ? body.scrollTop : 0;
  body.innerHTML = ''; fn(body); body.dataset.tab = S.tab;
  if (keep) body.scrollTop = keep;
  if (focusId) { const f = body.querySelector(`[data-el="${focusId}"]`); if (f) { f.focus(); f.scrollIntoView({ block: 'center' }); } }
}

function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

function tabDetails(body) {
  const s = S.scene;
  body.appendChild(h(`<div><h3>Your details</h3><p class="note">Type your own wording. The layout adjusts as you type and long names shrink or wrap to stay inside the card.</p></div>`));
  const fromCard = h(`<button class="btn ghost block cr-fill">${icon('photo', 18)}Fill in from a photo of my card</button>`);
  fromCard.onclick = () => openCardReader('fill');
  body.appendChild(fromCard);
  // date & time helpers write nicely formatted text into the date/time lines
  const dateEl = s.elements.find((e) => e.role === 'date'), timeEl = s.elements.find((e) => e.role === 'time');
  if (dateEl || timeEl) {
    const row = h(`<div class="two"><label class="field"><span>Pick a date</span><input type="date"></label><label class="field"><span>Pick a time</span><input type="time"></label></div>`);
    const [di, ti] = $$('input', row);
    di.onchange = () => {
      if (!di.value) return;
      const d = new Date(di.value + 'T12:00:00');
      const txt = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(/^(\w+) /, '$1, ');
      if (dateEl) { dateEl.text = txt; refresh(); renderTab(); }
    };
    ti.onchange = () => {
      if (!ti.value || !timeEl) return;
      const [hh, mm] = ti.value.split(':').map(Number);
      const t = `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
      const rest = timeEl.text.replace(/^\s*\d{1,2}:\d{2}\s*(AM|PM)?/i, '').trim();
      timeEl.text = rest && !/^\d/.test(rest) ? `${t} ${rest}` : t; refresh(); renderTab();
    };
    body.appendChild(row);
    if (dateEl) {
      const ds = h(`<div class="field"><span>Date style</span><div class="seg fmt-seg"><button data-b="0">One line</button><button data-b="1">Block <small>MONTH | 13 | TIME</small></button><button data-b="stack">Block <small>DAY | MONTH 13 YEAR | TIME</small></button></div></div>`);
      const cur = dateEl.block === 'stack' ? 'stack' : dateEl.block ? '1' : '0';
      $$('button', ds).forEach((b) => { b.classList.toggle('on', b.dataset.b === cur); b.onclick = () => {
        dateEl.block = b.dataset.b === 'stack' ? 'stack' : b.dataset.b === '1';
        if (dateEl.block && !parseDate(dateEl.text)) toast('Pick a date above so the block can read the day and month.');
        refresh(); renderTab();
      }; });
      body.appendChild(ds);
    }
  }
  for (const el of s.elements) {
    if (el.type !== 'text') continue;
    const r = ROLES[el.role] || ROLES.custom;
    const long = ['message', 'names', 'address', 'note', 'custom'].includes(el.role) || el.text.length > 40;
    const f = h(`<label class="field"><span>${esc(r.label)}${el.hidden ? ' (hidden)' : ''}</span>${long ? '<textarea rows="2"></textarea>' : '<input type="text">'}${el.role === 'names' ? '<small>Put each name on its own line. A line with just “&” is drawn smaller.</small>' : ''}${ARABIC_RE.test(el.text) ? '<small>Urdu and Arabic are set right-to-left in a proper Nastaliq/Naskh font automatically.</small>' : ''}</label>`);
    const inp = $('input,textarea', f);
    inp.value = el.text; inp.dataset.el = el.id;
    if (ARABIC_RE.test(el.text)) inp.dir = 'auto';
    inp.addEventListener('input', () => { el.text = inp.value; refresh(); });
    inp.addEventListener('focus', () => { S.sel = el.id; drawOverlay(); });
    body.appendChild(f);
  }
  const add = h(`<button class="btn ghost block">${icon('plus', 18)}Add another line</button>`);
  add.onclick = () => { const el = newTextEl('custom', 'Your text'); s.elements.push(el); S.sel = el.id; refresh(); renderTab(el.id); };
  body.appendChild(add);
  const next = h(`<button class="btn primary block">Next: customise the design</button>`);
  next.onclick = () => setTab('design');
  body.appendChild(next);
}

function colorSwatches(el, onPick) {
  const p = paletteOf(tplById(S.scene.template), S.scene.variant);
  const cols = [...new Set([p.ink, p.accent, p.muted, p.line, p.light, p.dark].filter(Boolean))];
  const wrap = h(`<div class="swatches"></div>`);
  const auto = h(`<button class="sw auto ${el.color === 'auto' ? 'on' : ''}" title="Automatic: picks a readable colour from the theme" aria-label="Automatic colour"></button>`);
  auto.onclick = () => onPick('auto'); wrap.appendChild(auto);
  for (const c of cols) { const b = h(`<button class="sw ${el.color === c ? 'on' : ''}" style="background:${c}" aria-label="Colour ${c}"></button>`); b.onclick = () => onPick(c); wrap.appendChild(b); }
  const custom = h(`<label class="sw" style="background:${el.color !== 'auto' ? el.color : '#ffffff'};display:grid;place-items:center" title="Custom colour">${icon('plus', 16)}<input type="color" style="position:absolute;opacity:0;inset:0;cursor:pointer" aria-label="Custom colour"></label>`);
  $('input', custom).value = el.color !== 'auto' ? el.color : '#c9a45c';
  $('input', custom).oninput = (e) => onPick(e.target.value);
  wrap.appendChild(custom);
  return wrap;
}

function tabText(body) {
  const s = S.scene;
  layersPanel(body); // 12w: order, rename, hide, lock, duplicate, delete, several at once
  const el = selEl();
  if (!el) { body.appendChild(h(`<p class="note">Tap any text or decoration on the card, or choose it above, to change its style.</p>`)); return; }
  body.appendChild(h(`<h3>${esc(roleName(el))}</h3>`));
  const commit = () => { refresh(); };
  if (el.type === 'text') {
    const fam = resolveFont(s, el);
    const fsel = h(`<label class="field"><span>Font</span><select></select><small>Script fonts are best kept to names and short phrases.</small></label>`);
    const sel = $('select', fsel);
    sel.innerHTML = `<option value="">Design default (${esc(fam)})</option>` + FONT_GROUPS.map(([g, lbl]) => `<optgroup label="${lbl}">${Object.entries(FONTS).filter(([, f]) => f.kind === g).map(([n, f]) => `<option value="${esc(n)}" ${el.font === n ? 'selected' : ''}>${esc(f.label)}</option>`).join('')}</optgroup>`).join('');
    sel.onchange = () => { el.font = sel.value || null; const f = FONTS[el.font]; if (f && !f.weights.includes(el.weight)) el.weight = f.weights[Math.min(1, f.weights.length - 1)]; commit(); renderTab(); };
    body.appendChild(fsel);
    const size = h(`<label class="field"><span>Size <small>${Math.round(el._L?.fs || 0)}px</small></span><input type="range" min="0.5" max="2" step="0.02"></label>`);
    $('input', size).value = el.scale || 1;
    $('input', size).oninput = (e) => { el.scale = +e.target.value; commit(); $('small', size).textContent = Math.round(el._L.fs) + 'px'; };
    body.appendChild(size);
    const ws = FONTS[fam]?.weights || [400];
    if (ws.length > 1) {
      const wseg = h(`<div class="field"><span>Weight</span><div class="seg">${ws.map((w) => `<button data-w="${w}" class="${el._L?.weight === w ? 'on' : ''}">${w === 300 ? 'Light' : w === 400 ? 'Regular' : 'Medium'}</button>`).join('')}</div></div>`);
      $$('button', wseg).forEach((b) => (b.onclick = () => { el.weight = +b.dataset.w; commit(); renderTab(); }));
      body.appendChild(wseg);
    }
    const cf = h(`<div class="field"><span>Colour</span></div>`);
    cf.appendChild(colorSwatches(el, (c) => { el.color = c; commit(); renderTab(); }));
    if (el._contrast) cf.appendChild(h(`<small>Contrast ${el._contrast.toFixed(1)}:1 ${el._contrast >= needContrast(el) ? '· readable' : '· too low'}</small>`));
    body.appendChild(cf);
    const al = alignOf(s, el);
    const aseg = h(`<div class="field"><span>Alignment</span><div class="seg"><button data-a="left" aria-label="Left">${icon('al-left', 18)}</button><button data-a="center" aria-label="Centre">${icon('al-center', 18)}</button><button data-a="right" aria-label="Right">${icon('al-right', 18)}</button></div></div>`);
    $$('button', aseg).forEach((b) => { b.classList.toggle('on', b.dataset.a === al); b.onclick = () => { el.align = b.dataset.a; commit(); renderTab(); }; });
    body.appendChild(aseg);
    const sp = h(`<div class="two"><label class="field"><span>Letter spacing</span><input type="range" min="0" max="14" step="0.5"></label><label class="field"><span>Line spacing</span><input type="range" min="1" max="2.2" step="0.02"></label></div>`);
    const [lsI, lhI] = $$('input', sp); lsI.value = el.ls || 0; lhI.value = el.lh;
    lsI.oninput = () => { el.ls = +lsI.value; commit(); }; lhI.oninput = () => { el.lh = +lhI.value; commit(); };
    body.appendChild(sp);
    const toggles = h(`<div class="field"><span>Options</span><div class="seg"><button data-t="upper">Capitals</button><button data-t="panel">Soft panel</button><button data-t="depth">Depth shadow</button><button data-t="auto">Auto position</button></div></div>`);
    $$('button', toggles).forEach((b) => {
      const k = b.dataset.t; b.classList.toggle('on', !!el[k]);
      b.onclick = () => { el[k] = k === 'depth' ? (el.depth ? 0 : 0.6) : !el[k]; if (k === 'auto' && el.auto) el.align = 'auto'; commit(); renderTab(); };
    });
    body.appendChild(toggles);
    const mat = h(`<label class="field"><span>Letters</span><select><option value="">Plain colour</option>${Object.entries(MATERIALS).map(([id, m]) => `<option value="${id}" ${el.material === id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>`);
    $('select', mat).onchange = (e) => { el.material = e.target.value || null; commit(); };
    body.appendChild(mat);
    if (!el.auto) {
      const wr = h(`<label class="field"><span>Text box width</span><input type="range" min="160" max="1000" step="2"></label>`);
      $('input', wr).value = el.w; $('input', wr).oninput = (e) => { el.w = +e.target.value; commit(); };
      body.appendChild(wr);
    }
  } else if (el.type === 'decor') {
    if (el.kind === 'monogram') {
      const mi = h(`<label class="field"><span>Initials</span><input type="text" maxlength="9" placeholder="${esc(initialsOf(S.scene, { text: '' }) || 'A | F')}"><small>Leave empty to take them from the names. Use | between two initials.</small></label>`);
      $('input', mi).value = el.text || ''; $('input', mi).oninput = (e) => { el.text = e.target.value; commit(); };
      body.appendChild(mi);
    }
    const cf = h(`<div class="field"><span>Colour</span></div>`); cf.appendChild(colorSwatches(el, (c) => { el.color = c; commit(); renderTab(); })); body.appendChild(cf);
    const sz = h(`<label class="field"><span>Size</span><input type="range" min="0.3" max="2.5" step="0.02"></label>`);
    $('input', sz).value = el.scale || 1; $('input', sz).oninput = (e) => { el.scale = +e.target.value; commit(); }; body.appendChild(sz);
    const fl = h(`<div class="field"><span>Placement</span><div class="seg"><button data-f="1">In the text flow</button><button data-f="0">Free</button></div></div>`);
    $$('button', fl).forEach((b) => { b.classList.toggle('on', (b.dataset.f === '1') === !!el.inFlow); b.onclick = () => { el.inFlow = b.dataset.f === '1'; el.auto = el.inFlow; commit(); renderTab(); }; });
    body.appendChild(fl);
  } else if (el.type === 'photo') { photoControls(body, el); }
  else if (el.type === 'media' && (el.tint || el.wash || S.scene.media[el.media]?.src?.startsWith('lib:artlib/'))) artControls(body, el, commit);
  const row = h(`<div class="two" style="margin-top:6px"><button class="btn ghost">${icon('copy', 18)}Duplicate</button><button class="btn ghost">${icon('trash', 18)}Delete</button></div>`);
  const [dup, del] = $$('button', row);
  dup.onclick = () => { const c = clone(el); c.id = uid(el.type[0]); if (!c.auto) { c.x += 30; c.y += 30; } s.elements.splice(s.elements.indexOf(el) + 1, 0, c); S.sel = c.id; commit(); renderTab(); };
  del.onclick = () => { s.elements = s.elements.filter((x) => x !== el); if (el.replaced) { const t = s.elements.find((x) => x.id === el.replaced); if (t) t.hidden = false; } S.sel = null; commit(); renderTab(); toast('Deleted. Undo brings it back.'); };
  body.appendChild(row);
}

function tabDesign(body) {
  const s = S.scene, t = tplById(s.template);
  body.appendChild(h(`<h3>Design</h3>`));
  const thumbs = h(`<div class="thumbs"></div>`);
  const order = TEMPLATES.filter((x) => isLive(x) || x.id === s.template).sort((a, b) => (b.events.includes(s.event) ? 1 : 0) - (a.events.includes(s.event) ? 1 : 0));
  for (const tt of order) {
    const b = h(`<button class="${tt.id === s.template ? 'on' : ''}" title="${esc(tt.name)}" aria-label="${esc(tt.name)}"><canvas></canvas></button>`);
    queueThumb($('canvas', b), tt.id, s.event, 0, 90);
    b.onclick = () => { applyTemplate(s, tt.id, 0); bgCache.clear(); refresh(); renderTab(); };
    thumbs.appendChild(b);
  }
  body.appendChild(thumbs);
  body.appendChild(h(`<h3>Colour version</h3>`));
  const vs = h(`<div class="swatches"></div>`);
  t.variants.forEach((v, i) => {
    const pal = paletteOf(t, i);
    const b = h(`<button class="sw-label"><span class="sw ${i === s.variant && s.bg.kind === 'template' ? 'on' : ''}" style="background:linear-gradient(135deg, ${pal.bg} 55%, ${pal.line || pal.accent} 55%)"></span>${esc(v.name)}</button>`);
    b.onclick = () => { s.variant = i; s.bg.kind = 'template'; s.elements.forEach((e) => (e.color = 'auto')); refresh(); renderTab(); };
    vs.appendChild(b);
  });
  body.appendChild(vs);
  const fmts = tplFormats(t);
  const fmt = h(`<div class="field" style="margin-top:14px"><span>Size${S.pages.length > 1 ? ' (all pages)' : ''}</span><div class="seg fmt-seg">${fmts.map((f) => `<button data-f="${f}">${esc(FORMATS[f].label)} <small>(${FORMAT_HINT[f]})</small></button>`).join('')}</div></div>`);
  $$('button', fmt).forEach((b) => { b.classList.toggle('on', b.dataset.f === s.format); b.onclick = () => { for (const pg of S.pages) { pg.format = b.dataset.f; pg.elements.forEach((e) => { if (e.type === 'text') e.auto = true; }); } fitStage(); refresh(); renderTab(); }; });
  body.appendChild(fmt);
  const pairs = h(`<div class="field"><span>Font pairing</span><div class="chips" style="flex-wrap:wrap"></div></div>`);
  const cur = s.pairing || (t.fonts ? '' : t.pairing);
  if (t.fonts) {
    const b = h(`<button class="chip ${!s.pairing ? 'on' : ''}" style="min-height:40px">This design's fonts</button>`);
    b.title = `${t.fonts.display} + ${t.fonts.script} + ${t.fonts.body}`;
    b.onclick = () => { s.pairing = null; s.elements.forEach((e) => { if (e.type === 'text') { e.font = null; styleForTemplate(e, s.template); } }); refresh(); renderTab(); };
    $('.chips', pairs).appendChild(b);
  }
  for (const [k, p] of Object.entries(PAIRINGS)) {
    const b = h(`<button class="chip ${k === cur ? 'on' : ''}" style="min-height:40px">${esc(p.label)}</button>`);
    b.title = `${p.display} + ${p.script} + ${p.body}`;
    b.onclick = () => { s.pairing = k; s.elements.forEach((e) => { if (e.type === 'text') e.font = null; }); refresh(); renderTab(); };
    $('.chips', pairs).appendChild(b);
  }
  body.appendChild(pairs);
  const sp = h(`<label class="field"><span>Spacing between lines of the invitation</span><input type="range" min="0.6" max="1.5" step="0.02"></label>`);
  $('input', sp).value = s.spacing ?? 1; $('input', sp).oninput = (e) => { s.spacing = +e.target.value; refresh(); };
  body.appendChild(sp);
  // Auto: words grow to fill the free space; moving the slider sets the size by hand
  const ts = h(`<div class="field"><span>Text size <b></b></span><div style="display:flex;gap:8px;align-items:center"><input type="range" min="0.7" max="1.6" step="0.05" style="flex:1"><button class="chip">Auto</button></div></div>`);
  const tsShow = () => { $('b', ts).textContent = s.textSize == null ? '· Auto (fills the space)' : Math.round(s.textSize * 100) + '%'; $('button', ts).classList.toggle('on', s.textSize == null); };
  $('input', ts).value = s.textSize ?? (s._fit?.f || 1); tsShow();
  $('input', ts).oninput = (e) => { s.textSize = +e.target.value; tsShow(); refresh(); };
  $('button', ts).onclick = () => { s.textSize = null; refresh(); $('input', ts).value = s._fit?.f || 1; tsShow(); };
  body.appendChild(ts);
  if (S.pages.length > 1) {
    const all = h(`<button class="btn block">Use this text size on every page</button>`);
    all.onclick = () => { for (const pg of S.pages) pg.textSize = s.textSize ?? null; refresh(); toast('Text size set on all pages.'); };
    body.appendChild(all);
  }
  body.appendChild(h(`<h3>Background</h3>`));
  const bgs = h(`<div class="seg"><button data-k="template">Design</button><button data-k="color">Colour</button><button data-k="image">Photo</button><button data-k="video">Illustrated</button></div>`);
  $$('button', bgs).forEach((b) => { b.classList.toggle('on', b.dataset.k === s.bg.kind); b.onclick = () => {
    if (b.dataset.k === 'image' && !s.bg.asset) return pickBgImage();
    if (b.dataset.k === 'video' && (!s.bg.media || s.bg.kind === 'video')) return pickBgVideo(); // tapping it again opens the picker
    s.bg.kind = b.dataset.k; s.elements.forEach((e) => (e.color = 'auto')); refresh(); renderTab(); }; });
  body.appendChild(bgs);
  if (s.bg.kind === 'color') {
    const cs = h(`<div class="swatches" style="margin-top:12px"></div>`);
    for (const c of ['#F8F4EC', '#F3E9D4', '#F6E7E5', '#E8EEE5', '#0F4A3A', '#18295A', '#4E1224', '#1B1B1D']) { const b = h(`<button class="sw ${s.bg.color === c ? 'on' : ''}" style="background:${c}" aria-label="${c}"></button>`); b.onclick = () => { s.bg.color = c; s.elements.forEach((e) => (e.color = 'auto')); refresh(); renderTab(); }; cs.appendChild(b); }
    const ci = h(`<label class="sw" style="display:grid;place-items:center;position:relative">${icon('plus', 16)}<input type="color" style="position:absolute;inset:0;opacity:0" aria-label="Custom background colour"></label>`);
    $('input', ci).value = s.bg.color; $('input', ci).oninput = (e) => { s.bg.color = e.target.value; refresh(); };
    cs.appendChild(ci); body.appendChild(cs);
  }
  if (s.bg.kind === 'image') {
    const dim = h(`<label class="field" style="margin-top:12px"><span>Darken photo for readability</span><input type="range" min="0" max="0.75" step="0.01"></label>`);
    $('input', dim).value = s.bg.dim; $('input', dim).oninput = (e) => { s.bg.dim = +e.target.value; refresh(); };
    body.appendChild(dim);
    const ch = h(`<button class="btn ghost block">${icon('photo', 18)}Choose another photo</button>`); ch.onclick = pickBgImage; body.appendChild(ch);
  }
  if (s.bg.kind === 'video') {
    const dim = h(`<label class="field" style="margin-top:12px"><span>Darken picture for readability</span><input type="range" min="0" max="0.75" step="0.01"></label>`);
    $('input', dim).value = s.bg.dim ?? 0.25; $('input', dim).oninput = (e) => { s.bg.dim = +e.target.value; refresh(); };
    body.appendChild(dim);
    const fr = h(`<div class="field"><span>Gold frame</span><div class="seg"><button data-v="1">On</button><button data-v="0">Off</button></div></div>`);
    $$('button', fr).forEach((b) => { b.classList.toggle('on', (b.dataset.v === '1') === (s.bg.frame !== false)); b.onclick = () => { s.bg.frame = b.dataset.v === '1'; refresh(); renderTab(); }; });
    body.appendChild(fr);
    const ch = h(`<button class="btn ghost block">${icon('video', 18)}Choose another picture</button>`); ch.onclick = pickBgVideo; body.appendChild(ch);
    body.appendChild(h(`<p class="note">Your wording sits in the clear space of the picture. For animations, colour and contrast are checked at several moments so text stays readable while it moves.</p>`));
  }
  const addp = h(`<button class="btn ghost block">${icon('plus', 18)}Add another page</button>`); addp.onclick = addPage; body.appendChild(addp);
  const next = h(`<button class="btn primary block">${icon('eye', 18)}Preview</button>`); next.onclick = openPreview; body.appendChild(next);
}

/** Puts a new decoration where it covers the least text: tries corners and the top and bottom bands at a few sizes. */
function placeClear(s, el) {
  layoutScene(s);
  const { W, H } = FORMATS[s.format], safe = safeRect(s.format);
  const inks = s.elements.filter((e) => e.type === 'text' && !e.hidden && e._ink).map((e) => e._ink);
  const keep = tplById(s.template).keepOut(W, H) || [];
  const ratio = el.h / el.w;
  let best = null;
  for (const f of [1, 0.75, 0.55, 0.4]) {
    const w = el.w * f, h = w * ratio;
    const spots = [[(W - w) / 2, safe.y], [(W - w) / 2, safe.y + safe.h - h], [safe.x, safe.y], [safe.x + safe.w - w, safe.y], [safe.x, safe.y + safe.h - h], [safe.x + safe.w - w, safe.y + safe.h - h]];
    for (const [x, y] of spots) {
      const r = { x, y, w, h };
      const cost = inks.reduce((a, i) => a + overlapArea(r, i), 0) * 10 + keep.reduce((a, k) => a + overlapArea(r, k), 0) + (1 - f) * 2000;
      if (!best || cost < best.cost) best = { cost, x, y, w, h };
    }
    if (best && best.cost < 2000 * (1 - f) + 1) break;
  }
  Object.assign(el, { x: best.x, y: best.y, w: best.w, h: best.h });
}

function pickBgVideo() {
  pickMedia('background', (id) => {
    const s = S.scene, m = s.media[id] || {};
    // library pictures carry their own frame and leave clear space for text, so start without dimming
    s.bg = { ...s.bg, kind: 'video', media: id, dim: m.text ? (m.tone === 'dark' ? 0.12 : 0) : 0.25, frame: !m.text };
    s.elements.forEach((e) => { if (e.type === 'text') { e.auto = true; e.align = 'auto'; } });
    s.elements.forEach((e) => (e.color = 'auto')); refresh(); renderTab();
  });
}

/** Library + upload picker. use: 'background' or 'decor'. */
async function pickMedia(use, onPick) {
  const lib = (await loadLibrary()).filter((it) => !it.use || it.use === use || it.use === 'any');
  const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  m.innerHTML = `<div class="sheet wide"><button class="icon-btn close" aria-label="Close">${icon('close')}</button>
    <h2>${use === 'background' ? 'Illustrated and animated backgrounds' : 'Images and animations'}</h2>
    <p class="muted">${use === 'background' ? 'Your wording is placed in the clear space of each picture, never over the people. Pictures marked “Short wording” fit a few lines, ideal for video scenes.' : 'Choose a decoration to place on the card, or upload your own PNG or MP4.'}</p>
    <button class="btn ghost" data-up>${icon('plus', 18)}Upload your own ${use === 'background' ? 'picture or MP4' : 'PNG or MP4'}</button>
    <div class="media-grid">${lib.length ? '' : '<p class="muted">No built-in ones yet. Upload your own above.</p>'}</div></div>`;
  document.body.appendChild(m);
  const close = () => { m.querySelectorAll('video').forEach((v) => v.pause()); m.remove(); };
  $('.close', m).onclick = close; m.onclick = (e) => { if (e.target === m) close(); };
  const grid = $('.media-grid', m);
  for (const it of lib) {
    const b = document.createElement('button'); b.className = 'media-item'; b.title = it.name || it.file;
    const url = mediaUrl('lib:' + it.file);
    b.innerHTML = `<img alt="" loading="lazy">${it.kind === 'video' ? `<i class="anim-badge">${icon('play', 12)}Animated</i>` : ''}${it.short ? '<i class="anim-badge short">Short wording</i>' : ''}<span>${esc(it.name || it.file)}</span>`;
    b.firstElementChild.src = it.poster ? mediaUrl('lib:' + it.poster) : url;
    if (it.kind === 'video') { // play on hover/focus only, so the grid stays light on phones
      let v = null;
      const on = () => { if (v) return; v = document.createElement('video'); Object.assign(v, { muted: true, loop: true, playsInline: true, autoplay: true, src: url }); b.replaceChild(v, b.firstElementChild); };
      b.addEventListener('mouseenter', on); b.addEventListener('focus', on);
    }
    b.onclick = async () => { const id = addLibraryMedia(S.scene, it); close(); toast('Loading…'); await prepareMedia(S.scene); onPick(id); };
    grid.appendChild(b);
  }
  $('[data-up]', m).onclick = () => pickFile(use === 'background' ? 'image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime' : 'image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm', async (f) => {
    try {
      const id = await addUploadedMedia(S.scene, f); close();
      // a background of their own: find its clear space so the words go there, not over faces or flowers
      if (use === 'background') { toast('Finding the clear space in your picture…'); const ok = await findFreeSpace(S.scene, S.scene.media[id]); toast(ok ? 'Your words are placed in the clear part of the picture.' : 'No large clear area found: the picture is dimmed a little behind the words.'); }
      onPick(id);
    } catch (e) { toast(e.message, 'bad'); }
  });
}

function pickFile(accept, cb) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = accept;
  i.onchange = () => i.files[0] && cb(i.files[0]);
  i.click();
}
function pickBgImage() {
  pickFile('image/*', async (f) => {
    try {
      const url = await fileToDataURL(f, 1600); const id = uid('a');
      const probe = { kind: 'image', src: url };
      toast('Finding the clear space in your photo…');
      const ok = await findFreeSpace(S.scene, probe);
      S.scene.assets[id] = url;
      // with clear space found the photo needs little dimming; without, keep the usual veil behind the words
      S.scene.bg = { ...S.scene.bg, kind: 'image', asset: id, text: ok ? probe.text : null, iw: probe.w, ih: probe.h, tone: probe.tone, dim: ok ? (probe.tone === 'dark' ? 0.18 : 0.1) : 0.35 };
      S.scene.elements.forEach((e) => { if (e.type === 'text') { e.auto = true; e.align = 'auto'; } });
      await loadSceneImages(S.scene); S.scene.elements.forEach((e) => (e.color = 'auto'));
      refresh(); renderTab();
    } catch (e) { toast(e.message, 'bad'); }
  });
}

function tabPhoto(body) {
  const s = S.scene;
  body.appendChild(h(`<h3>Photos</h3>`));
  const drop = h(`<button class="drop" style="width:100%">${icon('photo', 28)}<b>Add a photo</b><span>JPG or PNG. It is framed around the people in it and kept clear of the words.</span></button>`);
  drop.onclick = () => pickFile('image/*', async (f) => {
    try {
      const url = await fileToDataURL(f, 1200), id = uid('a');
      s.assets[id] = url; await loadSceneImages(s);
      const el = { id: uid('p'), type: 'photo', asset: id, shape: 'circle', size: 300, frame: 'gold', auto: true, x: 0, y: 0, color: 'auto' };
      const ni = s.elements.findIndex((e) => e.role === 'names');
      s.elements.splice(Math.max(0, ni), 0, el); S.sel = el.id;
      refresh(); renderTab();
    } catch (e) { toast(e.message, 'bad'); }
  });
  body.appendChild(drop);
  const photos = s.elements.filter((e) => e.type === 'photo');
  for (const el of photos) {
    body.appendChild(h(`<h3>Photo ${photos.indexOf(el) + 1}</h3>`));
    photoControls(body, el);
    const del = h(`<button class="btn ghost block">${icon('trash', 18)}Remove photo</button>`);
    del.onclick = () => { s.elements = s.elements.filter((x) => x !== el); delete s.assets[el.asset]; if (el.asset2) delete s.assets[el.asset2]; refresh(); renderTab(); };
    body.appendChild(del);
  }
  body.appendChild(h(`<p class="note">Photos stay on your device. To use a photo as the whole background, choose Design → Background → Your photo.</p>`));
}

function tabDecor(body) {
  const s = S.scene;
  const art = h(`<button class="btn primary block" style="margin-top:0">${icon('wand', 18)}Art library: calligraphy, washes, illustrations</button>`);
  art.onclick = () => openArtLibrary();
  body.appendChild(art);
  body.appendChild(h(`<h3>Images and animations</h3>`));
  const addMedia = h(`<button class="btn block" style="margin-top:0">${icon('video', 18)}Add a PNG or animation</button>`);
  addMedia.onclick = () => pickMedia('decor', (id) => {
    const { W } = FORMATS[s.format], safe = safeRect(s.format);
    const el = newMediaEl(s, id, W); placeClear(s, el); s.elements.push(el); S.sel = el.id; refresh(); setTab('text');
  });
  body.appendChild(addMedia);
  body.appendChild(h(`<h3>Decorations</h3>`));
  body.appendChild(h(`<p class="note">Dividers join the text flow; other ornaments can be dragged anywhere. The layout check warns if one covers your words.</p>`));
  const g = h(`<div class="decor-grid"></div>`);
  for (const [k, d] of Object.entries(DECOR)) {
    const b = h(`<button><canvas width="120" height="100"></canvas>${esc(d.label)}</button>`);
    const c = $('canvas', b).getContext('2d');
    const k2 = Math.min(110 / d.w, 90 / d.h);
    c.save(); c.translate(60 - (d.w * k2) / 2, 50 - (d.h * k2) / 2); c.scale(k2, k2);
    if (k === 'monogram') drawMonogram(c, s, null, { x: 0, y: 0, w: d.w, h: d.h }, '#B08D4C'); else d.draw(c, { x: 0, y: 0, w: d.w, h: d.h }, '#B08D4C'); c.restore();
    if (d.img) { const im = new Image(); im.onload = () => { const cv = $('canvas', b), cx = cv.getContext('2d'); cx.clearRect(0, 0, cv.width, cv.height); cx.save(); cx.translate(60 - (d.w * k2) / 2, 50 - (d.h * k2) / 2); cx.scale(k2, k2); d.draw(cx, { x: 0, y: 0, w: d.w, h: d.h }); cx.restore(); }; im.src = d.img; } // painted: redraw once loaded
    b.onclick = () => {
      const inFlow = k === 'divider' || k === 'monogram';
      const el = newDecorEl(k, inFlow);
      if (k === 'monogram') { // sits at the top of the wording, after any Bismillah
        const first = s.elements.findIndex((e) => e.type === 'text' && !e.hidden && e.role !== 'arabic');
        s.elements.splice(first >= 0 ? first : 0, 0, el);
      } else if (!inFlow) {
        const { W } = FORMATS[s.format], safe = safeRect(s.format);
        el.x = W / 2 - el.w / 2; el.y = safe.y + 10;
        s.elements.push(el);
      } else {
        const si = s.elements.findIndex((e) => e.id === S.sel);
        s.elements.splice(si >= 0 ? si + 1 : s.elements.length, 0, el);
      }
      S.sel = el.id; refresh(); setTab('text');
    };
    g.appendChild(b);
  }
  body.appendChild(g);
}

/** Motion: the text-effects library and the object animations, with a live preview of the page. */
/** Put an animation on a page (from a tap or a drop on the picture). */
function addAnimation(s, id) {
  s.objects = s.objects || [];
  if (s.objects.some((x) => x.id === id)) { toast(`${OBJ_FX[id].name} is already on this page`); return; }
  if (s.objects.length >= 3) { toast('Up to 3 animations on a page. Remove one first.'); return; }
  s.objects.push({ id, amount: 'medium' }); s.motionAuto = false; refresh(); if (S.tab === 'motion') renderTab(); toast(`${OBJ_FX[id].name} added`);
}
function stageDrop() {
  const st = $('#stage'); if (!st || st.dataset.drop) return; st.dataset.drop = '1';
  st.addEventListener('dragover', (ev) => { if ([...ev.dataTransfer.types].includes('text/qi-anim')) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; st.classList.add('drop-over'); } });
  st.addEventListener('dragleave', () => st.classList.remove('drop-over'));
  st.addEventListener('drop', (ev) => { const id = ev.dataTransfer.getData('text/qi-anim'); st.classList.remove('drop-ready', 'drop-over'); if (id && OBJ_FX[id] && S.scene) { ev.preventDefault(); addAnimation(S.scene, id); } });
}
function tabMotion(body) {
  stageDrop();
  const s = S.scene, el = selEl(), line = el && el.type === 'text' ? el : null;
  const pv = h(`<div class="fx-preview"><canvas></canvas><button class="btn">${icon('video', 16)}Play this page</button></div>`);
  body.appendChild(pv);
  const cv = $('canvas', pv), { W, H } = FORMATS[s.format], k = Math.min(260 / W, 300 / H);
  cv.width = Math.round(W * k); cv.height = Math.round(H * k);
  const play = () => {
    cancelAnimationFrame(E.fxPrev || 0);
    const plan = buildProjectPlan([s], 'reveal', 1), sc = plan.scenes[0], end = Math.min(plan.total, sc.lastIn + 1.2), t0 = performance.now();
    const step = () => {
      if (!cv.isConnected) return;
      const T = Math.min(end, (performance.now() - t0) / 1000);
      nudgeVideos(videoTargets(plan, T)); drawFrame(cv.getContext('2d'), plan, T, k);
      if (T < end) E.fxPrev = requestAnimationFrame(step);
    };
    step();
  };
  $('button', pv).onclick = play;
  setTimeout(play, 60);

  dragTiles(body);
  if (!line) effectsPanel(body, s, refresh, renderTab);

  // motion style: a designer's set of entrances, emphasis, exits, picture and page animations
  if (!line) {
    const auto = autoMotionStyle(s), curSt = s.motionStyle || auto;
    body.appendChild(h(`<h3>Motion style</h3>`));
    body.appendChild(h(`<p class="note">${s.motionAuto || !s.motionStyle ? `Chosen for this design: <b>${esc(MOTION_STYLES[auto].name)}</b>. ` : ''}A style sets how the words arrive and leave, how the names stay alive, and the animations on the page. <a href="#motion">See them all playing</a>.</p>`));
    const mg = h(`<div class="ms-grid"></div>`);
    for (const [id, st] of Object.entries(MOTION_STYLES)) {
      const b = h(`<button class="${curSt === id ? 'on' : ''}"><b>${esc(st.name)}</b>${esc(st.desc.split(':')[0])}</button>`);
      b.onclick = () => { applyMotionStyle(s, id); refresh(); renderTab(); };
      mg.appendChild(b);
    }
    body.appendChild(mg);
    if (S.pages.length > 1) {
      const all = h(`<button class="btn block">Use “${esc(MOTION_STYLES[curSt].name)}” on every page</button>`);
      all.onclick = () => { for (const pg of S.pages) applyMotionStyle(pg, curSt); refresh(); renderTab(); toast('Motion style set on every page.'); };
      body.appendChild(all);
    }
  }

  // text effect for the page (or for the selected line)
  const cur = line ? line.fx || '' : s.fx || '';
  body.appendChild(h(`<h3>${line ? 'Effect for the selected line' : 'Text effect for this page'}</h3>`));
  if (line) body.appendChild(h(`<p class="note">“${esc(line.text.split('\n')[0].slice(0, 40))}” · pick “Same as page” to follow the page.</p>`));
  const g = h(`<div class="fx-grid"></div>`);
  const opts = [['', line ? 'Same as page' : 'From the style'], ...Object.entries(TEXT_FX).map(([id, f]) => [id, f.name])];
  for (const [id, name] of opts) {
    const b = h(`<button class="${cur === id ? 'on' : ''}">${esc(name)}</button>`);
    b.onclick = () => { if (line) line.fx = id || null; else s.fx = id || null; refresh(); renderTab(); };
    g.appendChild(b);
  }
  body.appendChild(g);
  if (!line && S.pages.length > 1) {
    const all = h(`<button class="btn block">Use “${esc(TEXT_FX[s.fx || 'rise'].name)}” on every page</button>`);
    all.onclick = () => { for (const pg of S.pages) pg.fx = s.fx || null; refresh(); toast('Text effect set on all pages.'); };
    body.appendChild(all);
  }
  if (!line) body.appendChild(h(`<p class="note">Select a line on the card to give it its own effect, for example Signature Writing on the names.</p>`));

  // while it is read, and how the words leave
  const pick = (title, note, lib, cur, set) => {
    body.appendChild(h(`<h3>${title}</h3>`)); if (note) body.appendChild(h(`<p class="note">${note}</p>`));
    const gg = h(`<div class="fx-grid"></div>`);
    for (const [id, f] of [['', 'From the style'], ...Object.entries(lib).map(([k, v]) => [k, v.name])]) {
      const b = h(`<button class="${(cur || '') === id ? 'on' : ''}">${esc(f)}</button>`);
      b.onclick = () => { set(id || null); s.motionAuto = false; refresh(); renderTab(); };
      gg.appendChild(b);
    }
    body.appendChild(gg);
  };
  if (line) pick('While it is read', 'A quiet movement after the line has arrived. Keep it to the names.', HOLD_FX, line.fxHold, (v) => { line.fxHold = v; });
  else {
    pick('While it is read', 'For the whole page. Styles use this on the names only.', HOLD_FX, s.fxHold, (v) => { s.fxHold = v; });
    pick('How the words leave', 'Before the next page starts. The last page stays.', EXIT_FX, s.fxOut, (v) => { s.fxOut = v; });
    if (s.elements.some((e) => e.type === 'media' || (e.type === 'decor' && e.inFlow))) {
      pick('Pictures arrive', 'Calligraphy, illustrations, photos and dividers.', PIC_FX, s.picFx, (v) => { s.picFx = v; });
      pick('Pictures after they arrive', '', PIC_LOOP, s.picLoop, (v) => { s.picLoop = v; });
    }
  }

  // object animations
  body.appendChild(h(`<h3>Animations on the page</h3>`));
  body.appendChild(h(`<p class="note">Up to 3. Tap one, or drag it onto the picture. They move behind your words; curtains open before the text appears.</p>`));
  s.objects = s.objects || [];
  const og = h(`<div class="fx-grid"></div>`);
  for (const [id, o] of Object.entries(OBJ_FX)) {
    const on = s.objects.find((x) => x.id === id);
    const b = h(`<button class="${on ? 'on' : ''}" draggable="true" title="Tap, or drag onto the picture">${esc(o.name)}</button>`);
    b.onclick = () => { if (on) { s.objects = s.objects.filter((x) => x.id !== id); s.motionAuto = false; refresh(); renderTab(); } else addAnimation(s, id); };
    b.addEventListener('dragstart', (ev) => { ev.dataTransfer.setData('text/qi-anim', id); ev.dataTransfer.effectAllowed = 'copy'; $('#stage')?.classList.add('drop-ready'); });
    b.addEventListener('dragend', () => $('#stage')?.classList.remove('drop-ready', 'drop-over'));
    og.appendChild(b);
  }
  body.appendChild(og);
  for (const o of s.objects) {
    const row = h(`<div class="field"><span>${esc(OBJ_FX[o.id]?.name || o.id)}</span><div class="seg">${['light', 'medium', 'rich'].map((a) => `<button data-a="${a}" class="${(o.amount || 'medium') === a ? 'on' : ''}">${a[0].toUpperCase() + a.slice(1)}</button>`).join('')}</div></div>`);
    $$('button', row).forEach((b) => (b.onclick = () => { o.amount = b.dataset.a; refresh(); renderTab(); }));
    body.appendChild(row);
  }
  // the same animations on every page (a story's pages each keep their own list otherwise)
  if (s.objects.length && S.pages.length > 1) {
    const all = h(`<button class="btn ghost block">Use these animations on every page</button>`);
    all.onclick = () => {
      for (const pg of S.pages) if (pg !== s) { pg.objects = s.objects.map((o) => ({ ...o })); pg.motionAuto = false; }
      S.dirty = true; refresh(); renderTab(); toast(`Added to all ${S.pages.length} pages`);
    };
    body.appendChild(all);
  }
}

function tabCheck(body) {
  const r = S.report; if (!r) return;
  const col = r.critical.length ? 'var(--danger)' : r.score >= 90 ? 'var(--ok)' : 'var(--warn)';
  body.appendChild(h(`<div class="scorebox"><div class="ring" style="--v:${r.score};--c:${col}"><b>${r.score}</b></div><div><b style="font-size:17px">${r.critical.length ? 'Needs fixing before sharing' : r.score >= 90 ? 'Ready to share' : 'Good, with suggestions'}</b><p class="muted" style="margin:4px 0 0;font-size:14px">${r.critical.length ? `${r.critical.length} critical problem${r.critical.length > 1 ? 's' : ''} block export.` : 'Checked against the actual pixels of this design.'}</p></div></div>`));
  const fixable = r.issues.filter((i) => i.fix && i.sev !== 'info');
  if (fixable.length) {
    const b = h(`<button class="btn primary block" style="margin-top:0">${icon('wand', 18)}Fix ${fixable.length > 1 ? 'all ' + fixable.length + ' issues' : 'it'} automatically</button>`);
    b.onclick = () => { const before = r.score; const res = autoFix(S.scene); refresh(); renderTab(); toast(`Layout score ${before} → ${res.score}`); };
    body.appendChild(b);
  }
  const ul = h(`<ul class="checks"></ul>`);
  for (const c of r.checks) ul.appendChild(h(`<li class="${c.ok ? '' : 'no'}">${icon(c.ok ? 'check' : 'alert', 16)}${esc(c.label)}</li>`));
  body.appendChild(h(`<h3>Layout checks</h3>`)); body.appendChild(ul);
  if (r.issues.length) {
    body.appendChild(h(`<h3>Details</h3>`));
    for (const i of r.issues) {
      const d = h(`<div class="issue ${i.sev}">${icon(i.sev === 'critical' ? 'alert' : i.sev === 'warn' ? 'alert' : 'check', 18)}<span>${esc(i.msg)}</span></div>`);
      if (i.fix) { const b = h(`<button class="btn ghost">${esc(i.fixLabel || 'Fix')}</button>`); b.onclick = () => { i.fix(); refresh(); renderTab(); }; d.appendChild(b); }
      d.addEventListener('mouseenter', () => { S.sel = i.els[0] || S.sel; drawOverlay(); });
      body.appendChild(d);
    }
  }
  const cats = h(`<div class="cats"></div>`);
  for (const c of Object.values(r.cats)) cats.appendChild(h(`<div class="cat"><span>${esc(c.label)}</span><b>${c.score}/${c.max}</b><div class="bar"><i style="width:${(c.score / c.max) * 100}%"></i></div></div>`));
  body.appendChild(h(`<h3>Quality score</h3>`)); body.appendChild(cats);
  body.appendChild(h(`<p class="note">Animation is scored again when you make a video, against every scene of it.</p>`));
}

function openPreview() {
  const s = S.scene; const { W, H } = FORMATS[s.format];
  const cv = $('#pcv'); const k = Math.min(1, (Math.min(window.innerHeight - 140, 900) * (window.devicePixelRatio || 1)) / H);
  cv.width = Math.round(W * k); cv.height = Math.round(H * k);
  paint(cv.getContext('2d'), s, { scale: k });
  $$('.stepper li[data-step]').forEach((li) => li.classList.toggle('on', li.dataset.step === 'preview'));
  openModal('m-preview');
  // the page plays as it will in the video: moving background, text effects and animations, on a loop
  const play = () => {
    cancelAnimationFrame(E.prevLoop || 0);
    const plan = buildProjectPlan([s], 'reveal', 1), t0 = performance.now();
    const step = () => {
      if ($('#m-preview').hidden || !cv.isConnected) return; // the editor keeps playing the same page's video
      const T = ((performance.now() - t0) / 1000) % Math.max(1, plan.total);
      nudgeVideos(videoTargets(plan, T)); drawFrame(cv.getContext('2d'), plan, T, k);
      E.prevLoop = requestAnimationFrame(step);
    };
    step();
  };
  $('#p-replay').onclick = play;
  play();
}

// toolbar + keys
function editorAction(act) {
  if (act === 'undo') restore(S.hist.undo());
  if (act === 'redo') restore(S.hist.redo());
  if (act === 'save') saveNow(false);
  if (act === 'cloud') cloudShareOpen();
  if (act === 'check') setTab('check');
  if (act === 'preview') openPreview();
  if (act === 'export') { closeModal('m-preview'); openExport(); }
  if (act === 'video') openVideo();
  if (act === 'timeline') openTimeline();
  if (act === 'quick') quickCheck();
  if (act === 'leave') { if (S.comp) { $('[data-pg=back]')?.click(); return; } saveNow(true); go(S.gal.event || S.event ? 'templates' : 'home'); }
}
document.addEventListener('keydown', (e) => {
  if (S.view !== 'editor' || $('.modal:not([hidden])')) return;
  const tag = (e.target.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); editorAction(e.shiftKey ? 'redo' : 'undo'); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); editorAction('redo'); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveNow(false); return; }
  const el = selEl(); if (!el || typing) return;
  const step = e.shiftKey ? 20 : 4;
  const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
  if (mv) { e.preventDefault(); if (el.auto) { el.auto = false; } el.x += mv[0]; el.y += mv[1]; refresh(); }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (LY.multi.size > 1) return layerDelete(layerChosen()); S.scene.elements = S.scene.elements.filter((x) => x !== el); S.sel = null; refresh(); renderTab(); }
  if (e.key === 'Escape') { S.sel = null; drawOverlay(); }
});
