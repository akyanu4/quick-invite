// ───────────────────────────── Data-defined text effects (M4) ─────────────────────────────
// A recipe (checked by checkFxRecipe, shared with the server) becomes an ordinary entry of TEXT_FX, drawn by the same
// animator as the built-in letter and word effects; so the editor, the previews and the HD render draw it the same.
// Published effects load at start for everyone; an order carries the recipes it uses (manifest.effects), so the PC
// never depends on the database to draw them.

const FXLIB = { loaded: null, ids: new Set() };
const FX_EASE = {
  linear: (t) => t, easeIn: (t) => t * t * t, easeOut, easeInOut,
  back: (t) => { const c = 1.70158; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; }, // a little overshoot
  elastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
};
/** The values of every property at progress q (0–1) of one unit's run. */
function fxRecipeAt(rec, q) {
  const v = {};
  for (const t of rec.tracks) {
    const k = clamp((q - t.start) / (t.end - t.start), 0, 1), e = (FX_EASE[t.ease] || easeOut)(k);
    v[t.prop] = t.from + (t.to - t.from) * e;
  }
  const out = { a: v.opacity != null ? clamp(v.opacity, 0, 1) : 1 };
  if (v.y) out.dy = v.y; if (v.x) out.dx = v.x;
  if (v.scale != null && v.scale !== 1) out.s = Math.max(0.01, v.scale);
  if (v.rotate) out.rot = (v.rotate * Math.PI) / 180;
  if (v.blur > 0.05) out.blur = v.blur;
  if (v.glow > 0.05) out.glow = { color: null, s: v.glow };
  return out;
}
/** Turns a checked recipe into a TEXT_FX entry. */
function compileFxRecipe(rec) {
  const units = (el) => (rec.unit === 'word' ? wordCount(el) : rec.unit === 'char' ? charCount(el) : 1);
  const dur = (el) => clamp(rec.dur.base + rec.dur.per * units(el), 0.3, Math.max(rec.dur.base, rec.dur.max));
  const anim = rec.unit === 'line'
    ? (p) => (p >= 1 ? { a: 1 } : fxRecipeAt(rec, p))
    : animator({ words: rec.unit === 'word', order: rec.order === 'forward' ? undefined : rec.order, win: rec.overlap, each: (q) => fxRecipeAt(rec, q) });
  return { name: rec.name, adobe: rec.unit !== 'line', custom: true, recipe: rec, dur, anim };
}
/** An exit: the same tracks, from the words in place to gone; letters or words leave one after another. */
function compileExitRecipe(rec) {
  const win = rec.overlap, ord = (info) => {
    const by = rec.unit === 'word' ? [info.w, info.nw] : [info.i, info.n];
    let o = by[1] > 1 ? by[0] / (by[1] - 1) : 0;
    if (rec.order === 'random') o = hash01(by[0] + 7);
    if (rec.order === 'center') o = info.nl > 1 ? Math.abs(info.j - (info.nl - 1) / 2) / ((info.nl - 1) / 2) : 0;
    return rec.order === 'all' ? 0 : o;
  };
  const anim = (e) => {
    if (e <= 0) return { a: 1 };
    if (e >= 1) return { a: 0 };
    if (rec.unit === 'line') return fxRecipeAt(rec, e);
    return { a: 1, chars: { fallbackA: 1 - e, fn: (info) => fxRecipeAt(rec, rec.order === 'all' ? e : clamp((e - ord(info) * (1 - win)) / win, 0, 1)) } };
  };
  return { name: rec.name, custom: true, recipe: rec, anim };
}
/** While on screen: from rest to the change and back, once per period, for as long as the line is shown. */
function compileHoldRecipe(rec) {
  return { name: rec.name, desc: 'Made in the Effect designer', custom: true, recipe: rec, anim: (t) => {
    const ph = (t % rec.period) / rec.period, k = ph < 0.5 ? ph * 2 : (1 - ph) * 2; // there and back
    const v = fxRecipeAt(rec, k); delete v.a; return v;
  } };
}
/** A preset (a page look) in the same shape as the built-in PRESETS; parts and light the page doesn't know are left out. */
function compilePresetRecipe(rec) {
  return { name: rec.name, style: MOTION_STYLES[rec.style] ? rec.style : null, treatment: TREATMENTS[rec.treatment] ? rec.treatment : null,
    parts: rec.parts.filter(([k]) => PARTICLE_KINDS[k]), atmos: rec.atmos.filter(([k]) => ATMOS[k]),
    camera: CAMERA_PRESETS[rec.camera] ? rec.camera : 'drift', transition: TRANSITIONS[rec.transition] ? rec.transition : 'premium_fade', tags: 'custom', custom: true, recipe: rec };
}
/** Adds recipes { id: recipe } to the right registry (entrances, exits, while on screen, presets); recipes that don't
 *  pass the check are skipped (with a note in the console). */
function registerFx(map) {
  let n = 0;
  for (const [id, raw] of Object.entries(map || {})) {
    if (!/^cx_/.test(id)) continue;
    const c = checkFxRecipe(raw); if (!c.ok) { console.warn('effect', id, 'skipped:', c.reason); continue; }
    const r = c.recipe;
    if (r.kind === 'exit') EXIT_FX[id] = compileExitRecipe(r);
    else if (r.kind === 'hold') HOLD_FX[id] = compileHoldRecipe(r);
    else if (r.kind === 'preset') PRESETS[id] = compilePresetRecipe(r);
    else TEXT_FX[id] = compileFxRecipe(r);
    FXLIB.ids.add(id); n++;
  }
  return n;
}
/** Published effects, once per page load (quietly nothing when offline). */
function loadFxLib() {
  FXLIB.loaded ||= fetch('/api/looks?effects=1').then((r) => (r.ok ? r.json() : { effects: [] }))
    .then((j) => registerFx(Object.fromEntries((j.effects || []).map((e) => [e.id, e.recipe])))).catch(() => 0);
  return FXLIB.loaded;
}
/** An invitation's own copies of the effects it uses (orders, saved projects): registered before it is drawn. */
function fxRecipesOf(pages) {
  const out = {};
  const known = (v) => (TEXT_FX[v] || EXIT_FX[v] || HOLD_FX[v])?.recipe;
  for (const p of pages || []) for (const v of [p.fx, p.fxOut, p.fxHold, ...(p.elements || []).flatMap((e) => [e.fx, e.fxOut, e.fxHold])]) if (typeof v === 'string' && known(v)) out[v] = known(v);
  return out;
}

// ── the Effect designer (Playground, admin) ──
// A recipe is edited as a few rows (property, from, to, easing, start, end) with a live preview; saving checks it with
// the same rules as the server; Publish offers it in every effect list (editor, Layers, Motion library), to customers too.
const FXD = { list: [], edit: null, raf: 0 };
const FXD_START = { name: 'Rise and settle by letter', unit: 'char', order: 'forward', overlap: 0.35, dur: { base: 0.8, per: 0.04, max: 2.8 },
  tracks: [{ prop: 'opacity', from: 0, to: 1, ease: 'easeOut', start: 0, end: 0.6 }, { prop: 'y', from: 34, to: 0, ease: 'back', start: 0, end: 1 }, { prop: 'blur', from: 8, to: 0, ease: 'easeOut', start: 0, end: 0.7 }] };
async function fxDesigner(box) {
  const panel = h(`<details class="pg-new fxd" ${FXD.open ? 'open' : ''}><summary><b>${icon('wand', 16)} Effect designer</b> <span class="muted">· text entrances made from settings, no code</span></summary><div class="fxd-body"><p class="muted">Loading…</p></div></details>`);
  const gen = $('.pg-gen', box) || box.firstElementChild; gen ? gen.after(panel) : box.prepend(panel);
  panel.ontoggle = () => { FXD.open = panel.open; };
  try { FXD.list = (await pgCall('/api/admin?op=fx-list')).effects || []; } catch (e) { $('.fxd-body', panel).innerHTML = `<p class="gate bad">${esc(e.message)}</p>`; return; }
  registerFx(Object.fromEntries(FXD.list.filter((x) => x.status !== 'archived').map((x) => [x.id, x.recipe]))); // drafts too, for this session
  fxdDraw(panel);
}
function fxdDraw(panel) {
  const body = $('.fxd-body', panel), e = FXD.edit;
  const st = { draft: 'Draft', published: 'Published', archived: 'Archived' };
  body.innerHTML = `<div class="fxd-list">${FXD.list.length ? FXD.list.map((x) => `<div class="pg-row"><span><b>${esc(x.name)}</b> <span class="pg-st ${x.status}">${st[x.status]}</span> <small class="muted">${fxdKindName(x.recipe)}${x.recipe.kind === 'preset' ? ` · ${[...x.recipe.parts.map((q) => q[0]), ...x.recipe.atmos.map((q) => q[0]), x.recipe.camera, x.recipe.transition].join(', ')}` : ` · ${x.recipe.kind === 'hold' ? 'loop every ' + x.recipe.period + ' s' : x.recipe.unit === 'char' ? 'by letter' : x.recipe.unit === 'word' ? 'by word' : 'whole line'} · ${x.recipe.tracks.map((t) => t.prop).join(', ')}`}</small></span>
      <span>${x.recipe.kind === 'preset' ? '' : `<button class="btn ghost sm" data-fe="${esc(x.id)}">Edit</button>`}${x.status !== 'published' ? `<button class="btn ghost sm" data-fs="published" data-id="${esc(x.id)}">Publish</button>` : `<button class="btn ghost sm" data-fs="draft" data-id="${esc(x.id)}">Back to draft</button>`}${x.status !== 'archived' ? `<button class="btn ghost sm" data-fs="archived" data-id="${esc(x.id)}">Archive</button>` : ''}</span></div>`).join('') : '<p class="muted">No effects yet. Start one below.</p>'}</div>
    ${e ? '' : '<button class="btn primary sm" id="fxd-new">New effect</button> <span class="muted" style="font-size:12.5px">Presets: open a composition in the editor, set its particles, light, camera and transition, then Motion → “Save as a preset”.</span>'}<div class="fxd-edit"></div>`;
  $('#fxd-new')?.addEventListener('click', () => { FXD.edit = { id: null, recipe: JSON.parse(JSON.stringify(FXD_START)) }; fxdDraw(panel); });
  $$('[data-fe]', body).forEach((b) => (b.onclick = () => { const x = FXD.list.find((y) => y.id === b.dataset.fe); FXD.edit = { id: x.id, recipe: JSON.parse(JSON.stringify(x.recipe)) }; fxdDraw(panel); }));
  $$('[data-fs]', body).forEach((b) => (b.onclick = async () => {
    try { await pgCall('/api/admin?op=fx-status', { id: b.dataset.id, status: b.dataset.fs }); toast(b.dataset.fs === 'published' ? 'Published: it is now in every effect list, for customers too.' : 'Done.'); FXD.list = (await pgCall('/api/admin?op=fx-list')).effects || []; fxdDraw(panel); }
    catch (err) { toast(err.message, 'bad'); }
  }));
  if (e) fxdForm($('.fxd-edit', body), panel);
}
function fxdForm(box, panel) {
  const r = FXD.edit.recipe;
  const opt = (list, v) => list.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join('');
  box.innerHTML = `<div class="fxd-grid"><div class="fxd-form">
      <div class="fxd-row3"><label class="field"><span>Name</span><input data-k="name" maxlength="60" value="${esc(r.name)}"></label>
        <label class="field"><span>Type</span><select data-k="kind">${opt([['entrance', 'Entrance (words arrive)'], ['exit', 'Exit (words leave)'], ['hold', 'While on screen (a gentle loop)']], r.kind || 'entrance')}</select></label>
        <label class="field" ${r.kind === 'hold' ? '' : 'hidden'}><span>Loop every (s)</span><input type="number" data-k="period" min="1.5" max="12" step="0.5" value="${r.period ?? 4}"></label></div>
      <div class="fxd-row3" ${r.kind === 'hold' ? 'hidden' : ''}><label class="field"><span>What moves</span><select data-k="unit">${opt([['char', 'Each letter'], ['word', 'Each word'], ['line', 'The whole line']], r.unit)}</select></label>
        <label class="field"><span>Order</span><select data-k="order">${opt([['forward', 'First to last'], ['random', 'Random'], ['center', 'From the centre'], ['all', 'All at once']], r.order)}</select></label>
        <label class="field"><span>Overlap <small>(small = one by one)</small></span><input type="number" data-k="overlap" min="0.05" max="1" step="0.05" value="${r.overlap}"></label></div>
      <div class="fxd-row3" ${r.kind === 'hold' ? 'hidden' : ''}><label class="field"><span>Duration (s)</span><input type="number" data-d="base" min="0.3" max="4" step="0.1" value="${r.dur.base}"></label>
        <label class="field"><span>+ per letter/word</span><input type="number" data-d="per" min="0" max="0.3" step="0.01" value="${r.dur.per}"></label>
        <label class="field"><span>At most (s)</span><input type="number" data-d="max" min="0.5" max="5" step="0.1" value="${r.dur.max}"></label></div>
      <table class="fxd-tracks"><thead><tr><th>Property</th><th>From</th><th>To</th><th>Easing</th><th>Start</th><th>End</th><th></th></tr></thead><tbody>${r.tracks.map((t, i) => `<tr data-i="${i}">
        <td><select data-t="prop">${opt(Object.entries(FX_PROPS).map(([k, p]) => [k, p.label]), t.prop)}</select></td>
        <td><input type="number" data-t="from" step="any" value="${t.from}"></td><td><input type="number" data-t="to" step="any" value="${t.to}"></td>
        <td><select data-t="ease">${opt(FX_EASES.map((x) => [x, x]), t.ease)}</select></td>
        <td><input type="number" data-t="start" min="0" max="1" step="0.05" value="${t.start}"></td><td><input type="number" data-t="end" min="0" max="1" step="0.05" value="${t.end}"></td>
        <td><button class="btn ghost sm" data-del="${i}">✕</button></td></tr>`).join('')}</tbody></table>
      <button class="btn ghost sm" id="fxd-add">+ Add a property</button>
      <p class="note">${r.kind === 'hold' ? 'Each property goes from its rest value (From) to To and back once per loop; small changes only, so the words stay easy to read.' : r.kind === 'exit' ? 'Start and End are the share of each letter\'s (or word\'s) run, 0 to 1. An exit starts with the words in place and ends with them gone (opacity 0).' : 'Start and End are the share of each letter\'s (or word\'s) run, 0 to 1. An entrance must end with the words in place: opacity 1, no movement, size 1, no blur.'}</p>
      <div class="fxd-msg"></div>
      <div class="pg-btns"><button class="btn primary sm" id="fxd-save">${FXD.edit.id ? 'Save changes' : 'Save as draft'}</button><button class="btn ghost sm" id="fxd-cancel">Close</button></div>
    </div>
    <div class="fxd-prev"><canvas width="360" height="640"></canvas><button class="btn ghost sm" id="fxd-replay">${icon('play', 14)}Replay</button></div></div>`;
  const read = () => {
    r.name = $('[data-k=name]', box).value; r.kind = $('[data-k=kind]', box).value; r.period = +$('[data-k=period]', box).value; r.unit = $('[data-k=unit]', box).value; r.order = $('[data-k=order]', box).value; r.overlap = +$('[data-k=overlap]', box).value;
    for (const k of ['base', 'per', 'max']) r.dur[k] = +$(`[data-d=${k}]`, box).value;
    r.tracks = $$('.fxd-tracks tbody tr', box).map((tr) => ({ prop: $('[data-t=prop]', tr).value, from: +$('[data-t=from]', tr).value, to: +$('[data-t=to]', tr).value, ease: $('[data-t=ease]', tr).value, start: +$('[data-t=start]', tr).value, end: +$('[data-t=end]', tr).value }));
  };
  const check = () => { read(); const c = checkFxRecipe(r); $('.fxd-msg', box).innerHTML = c.ok ? `<span class="pg-ok">${icon('check', 14)} Ready: ${r.kind === 'exit' ? 'starts with the words in place and ends with them gone' : r.kind === 'hold' ? 'a gentle loop that keeps the words readable' : 'ends with the words in place'}.</span>` : `<span class="pg-bad">${esc(c.reason)}</span>`; if (c.ok) { fxdPreviewReg(c.recipe); fxdPlay(box, c.recipe.kind); } return c; };
  $('[data-k=kind]', box).addEventListener('change', () => { read(); const k = r.kind; // a sensible start for the new type
    if (k === 'exit') r.tracks = [{ prop: 'opacity', from: 1, to: 0, ease: 'easeIn', start: 0.2, end: 1 }, { prop: 'y', from: 0, to: -24, ease: 'easeIn', start: 0, end: 1 }];
    if (k === 'hold') r.tracks = [{ prop: 'y', from: 0, to: -5, ease: 'easeInOut', start: 0, end: 1 }, { prop: 'glow', from: 0, to: 10, ease: 'easeInOut', start: 0, end: 1 }];
    if (k === 'entrance') r.tracks = JSON.parse(JSON.stringify(FXD_START.tracks));
    fxdForm(box, panel); });
  box.oninput = box.onchange = (ev) => { if (ev.target.matches('[data-k=kind]')) return; if (ev.target.matches('[data-t=prop]')) { const p = FX_PROPS[ev.target.value], tr = ev.target.closest('tr'); if (p.neutral != null) $('[data-t=to]', tr).value = p.neutral; } check(); };
  $('#fxd-add', box).onclick = () => { read(); r.tracks.push({ prop: Object.keys(FX_PROPS).find((k) => !r.tracks.some((t) => t.prop === k)) || 'opacity', from: 0, to: 0, ease: 'easeOut', start: 0, end: 1 }); const last = r.tracks[r.tracks.length - 1]; last.to = FX_PROPS[last.prop].neutral ?? 0; fxdForm(box, panel); };
  $$('[data-del]', box).forEach((b) => (b.onclick = () => { read(); r.tracks.splice(+b.dataset.del, 1); fxdForm(box, panel); }));
  $('#fxd-cancel', box).onclick = () => { cancelAnimationFrame(FXD.raf); fxdPreviewClear(); FXD.edit = null; fxdDraw(panel); };
  $('#fxd-replay', box).onclick = () => fxdPlay(box, r.kind);
  $('#fxd-save', box).onclick = async () => {
    const c = check(); if (!c.ok) return toast(c.reason, 'bad');
    try { const j = await pgCall('/api/admin?op=fx-save', { id: FXD.edit.id, recipe: c.recipe }); registerFx({ [j.id]: j.recipe }); fxdPreviewClear(); FXD.edit.id = j.id; FXD.list = (await pgCall('/api/admin?op=fx-list')).effects || []; toast('Saved. Publish it to offer it in every effect list.'); fxdDraw(panel); }
    catch (err) { toast(err.message, 'bad'); }
  };
  check();
}
const fxdKindName = (r) => ({ exit: 'Exit', hold: 'While on screen', preset: 'Preset' }[r.kind] || 'Entrance');
function fxdPreviewReg(rec) { fxdPreviewClear(); if (rec.kind === 'exit') EXIT_FX.cx_preview = compileExitRecipe(rec); else if (rec.kind === 'hold') HOLD_FX.cx_preview = compileHoldRecipe(rec); else TEXT_FX.cx_preview = compileFxRecipe(rec); }
function fxdPreviewClear() { delete TEXT_FX.cx_preview; delete EXIT_FX.cx_preview; delete HOLD_FX.cx_preview; }
/** The preview: a card whose lines all use the effect: an entrance from the start, an exit as the page leaves, a
 *  loop while the words are shown. */
function fxdPlay(box, kind = 'entrance') {
  const cv = $('.fxd-prev canvas', box); if (!cv) return;
  cancelAnimationFrame(FXD.raf);
  const t = TEMPLATES.find((x) => x.id === 'royal_nizami') || TEMPLATES[0], mk = () => { const s = makeScene('wedding', t.id, 'story'); s.objects = []; s.particles = []; delete s.transition; return s; };
  const s = mk();
  if (kind === 'entrance') { s.fx = 'cx_preview'; for (const el of s.elements) if (el.type === 'text') el.fx = 'cx_preview'; }
  if (kind === 'exit') s.fxOut = 'cx_preview';
  if (kind === 'hold') for (const el of s.elements) if (el.type === 'text') el.fxHold = 'cx_preview';
  layoutScene(s);
  const plan = kind === 'exit' ? buildProjectPlan([s, mk()], 'story', 1) : buildPlan(s, 'reveal', 1), { W } = FORMATS.story, k = cv.width / W;
  const sc0 = plan.scenes[0], from = kind === 'exit' ? Math.max(0, sc0.start + sc0.dur - FADE_OUT - 1.2) : kind === 'hold' ? Math.min(plan.total - 6, 2.5) : 0;
  const to = kind === 'exit' ? sc0.start + sc0.dur : Math.min(plan.total, from + 7), t0 = performance.now();
  const step = () => { if (!cv.isConnected) return; const T = Math.min(to, from + (performance.now() - t0) / 1000); drawFrame(cv.getContext('2d'), plan, T, k); if (T < to) FXD.raf = requestAnimationFrame(step); };
  step();
}
