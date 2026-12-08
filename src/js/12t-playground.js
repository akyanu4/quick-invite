// ───────────────────────────── Effects Playground (admin only) ─────────────────────────────
// #playground lists the studio's compositions (server: api/admin op=comp-*). A composition is a project ({ pages,
// mode, pace }) kept apart from the customer designs. It opens in the full editor in "composition mode", where Save
// goes to the server (earlier saves are kept) and Render MP4 puts it in the HD queue (paid, price 0, source
// 'playground'); the PC worker makes it like any order. The quick preview and the MP4 come from the same pages and the
// same drawing code; Compare plays them side by side.

const PG = { filter: 'draft', timer: 0, open: {} };
const pgAuth = () => ({ authorization: 'Bearer ' + adminToken() });
const PG_STATES = [['draft', 'Drafts'], ['published', 'Published'], ['archived', 'Archived'], ['', 'All']];
const pgMode = (doc) => (doc?.mode === 'story' ? 'story' : 'reveal');
const when = (t) => (t ? new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '');

/** The admin sign-in form; calls after() once signed in. */
function adminSignIn(box, after) {
  box.innerHTML = `<div class="acct-form"><p class="muted">The Effects Playground is for the studio. Sign in with the admin password.</p><label class="field"><span>Admin password</span><input id="pg-pass" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false"></label><label class="check-row" style="margin:-4px 0 10px"><input type="checkbox" id="pg-show"><span>Show the password</span></label><button class="btn primary block" id="pg-go">Sign in</button></div>`;
  const go = async () => { try { const j = await api('/api/admin?op=login', { password: $('#pg-pass').value }); sessionStorage.setItem(ACC.adminKey, j.token); after(); } catch (err) { toast(err.message, 'bad'); } };
  $('#pg-go').onclick = go; $('#pg-pass').onkeydown = (e) => { if (e.key === 'Enter') go(); }; // braces: returning false from onkeydown would cancel every other key
  $('#pg-show').onchange = (e) => { $('#pg-pass').type = e.target.checked ? 'text' : 'password'; $('#pg-pass').focus(); };
  setTimeout(() => $('#pg-pass')?.focus(), 50);
}
async function pgCall(path, body) {
  try { return await api(path, body, pgAuth()); }
  catch (e) { if (e.status === 401) { sessionStorage.removeItem(ACC.adminKey); toast('Your admin sign-in has ended. Please sign in again.', 'bad'); if (S.view === 'playground') renderPlayground(); } throw e; }
}

async function renderPlayground() {
  const box = $('#pg-box');
  if (!adminToken()) return adminSignIn(box, renderPlayground);
  let comps;
  try { ({ comps } = await pgCall('/api/admin?op=comp-list')); } catch (e) { if (adminToken()) box.innerHTML = `<p class="gate bad">${esc(e.message)}</p>`; return; }
  const live = TEMPLATES.filter((t) => isLive(t) && !isStory(t.id));
  const count = (s) => comps.filter((c) => !s || c.status === s).length;
  const list = comps.filter((c) => !PG.filter || c.status === PG.filter);
  box.innerHTML = `<details class="pg-new"><summary><b>${icon('plus', 16)} New composition by hand</b></summary>
      <div class="pg-form">
        <label class="field"><span>Name</span><input id="pg-name" maxlength="120" placeholder="e.g. Midnight gold reveal"></label>
        <label class="field pg-wide"><span>Description</span><input id="pg-desc" maxlength="600" placeholder="What it is for, which effects it shows"></label>
        <label class="field"><span>Background design</span><select id="pg-tpl">${live.map((t) => `<option value="${t.id}">${esc(t.name)} · ${lookName(templateLook(t))}</option>`).join('')}</select></label>
        <label class="field"><span>Occasion</span><select id="pg-ev">${EVENTS.map((e) => `<option value="${e.id}">${esc(e.label)}</option>`).join('')}</select></label>
        <label class="field"><span>Size</span><select id="pg-fmt"><option value="story">Phone video 9:16 (renders as HD MP4)</option><option value="card">Card 5:7</option><option value="square">Square</option></select></label>
        <button class="btn primary" id="pg-create">Create and open in the editor</button>
      </div>
      <p class="note">The editor's own tools do the work: text layers and styles (Text tab), decorations and art (Decor tab), text effects, particles, light, camera and transitions (Motion tab), timing and keyframes (Timeline). Compositions never appear in the customer gallery.</p>
    </details>
    <div class="fx-tags pg-states">${PG_STATES.map(([k, n]) => `<button data-st="${k}" class="${PG.filter === k ? 'on' : ''}">${n} <small>${count(k)}</small></button>`).join('')}</div>
    ${comps.some((c) => !c.has_recipe && c.status !== 'archived') ? `<div class="pg-addrec"><button class="btn ghost sm" id="pg-addrec">${icon('wand', 14)}Add recipes to older compositions</button><span class="muted"> ${comps.filter((c) => !c.has_recipe && c.status !== 'archived').length} without a recipe: generated ones get theirs back from their scenes, so they can be tried with a card and offered to customers.</span></div>` : ''}
    <div class="pg-list">${list.length ? pgGroups(list) : `<p class="muted">No ${PG.filter ? PG_STATES.find((s) => s[0] === PG.filter)[1].toLowerCase() : 'compositions'} yet.</p>`}</div>`;
  $$('[data-st]', box).forEach((b) => (b.onclick = () => { PG.filter = b.dataset.st; renderPlayground(); }));
  $('#pg-create').onclick = () => {
    const tid = $('#pg-tpl').value, t = tplById(tid), ev = t.events.includes($('#pg-ev').value) ? $('#pg-ev').value : t.events[0];
    const s = makeScene(ev, tid, $('#pg-fmt').value);
    S.pages = [autoMotion(s)]; S.page = 0; S.scene = s; S.sel = null; S.tab = 'design'; S.dirty = true;
    S.comp = { id: null, name: $('#pg-name').value.trim() || `${t.name} composition`, description: $('#pg-desc').value.trim(), version: 0, status: 'draft', mode: 'reveal' };
    S.hist.reset(projectState()); go('editor');
  };
  for (const card of $$('.pg-card', box)) pgWire(card, comps.find((c) => c.id === card.dataset.id));
  // a group shows one flavor at a time: its chips switch which composition is shown
  for (const g of $$('.pg-group', box)) $$('[data-flavor]', g).forEach((b) => (b.onclick = () => {
    PG.flavor[g.dataset.group] = b.dataset.flavor;
    $$('[data-flavor]', g).forEach((x) => x.classList.toggle('on', x === b));
    $$('.pg-card', g).forEach((c) => (c.hidden = c.dataset.id !== b.dataset.flavor));
  }));
  $('#pg-addrec')?.addEventListener('click', (e) => pgAddRecipes(e.currentTarget, comps.filter((c) => !c.has_recipe && c.status !== 'archived')));
  genPanel(box);
  fxDesigner(box); // M4: text entrances as data
  pgPoll();
}

function pgCard(c) {
  const st = { draft: 'Draft', published: 'Published', archived: 'Archived' }[c.status] || c.status;
  return `<div class="pg-card" data-id="${esc(c.id)}">
    <div class="pg-thumb">${c.thumb ? `<img alt="" src="${esc(c.thumb)}">` : ''}</div>
    <div class="pg-meta"><div><b>${esc(c.name)}</b> <span class="pg-st ${c.status}">${st}</span></div>
      ${c.description ? `<p class="pg-desc">${esc(c.description)}</p>` : ''}
      <span class="muted">${c.pages} page${c.pages === 1 ? '' : 's'} · ${esc(c.format || '')} · version ${c.version} · saved ${when(c.updated_at)}${c.renders ? ` · ${c.renders} render${c.renders === 1 ? '' : 's'}` : ''}</span>
      <div class="pg-acts">
        <button class="btn primary sm" data-a="open">Open in editor</button>
        <button class="btn ghost sm" data-a="preview">${icon('play', 14)}Quick preview</button>
        <button class="btn ghost sm" data-a="render">${icon('video', 14)}Render MP4</button>
        ${c.has_recipe ? `<button class="btn ghost sm" data-a="try">${icon('photo', 14)}Try with a card</button>` : ''}
        <button class="btn ghost sm" data-a="dup">Duplicate</button>
        ${c.status === 'draft' ? `<button class="btn ghost sm" data-a="publish">${c.has_recipe ? 'Publish to customers' : 'Publish'}</button>` : ''}
        ${c.status === 'published' ? '<button class="btn ghost sm" data-a="draft">Back to draft</button>' : ''}
        ${c.status !== 'archived' ? '<button class="btn ghost sm" data-a="archive">Archive</button>' : '<button class="btn ghost sm" data-a="draft">Restore as draft</button><button class="btn ghost sm" data-a="delete">Delete</button>'}
      </div>
      ${c.has_recipe ? `<span class="pg-recipe">${c.status === 'published' ? `${icon('check', 14)} Customers can pick this look and add their own details.` : `Recipe saved: publish it to let customers use this look with their own details.`}</span>` : `<span class="pg-recipe muted">No recipe (made by hand or before recipes were saved): it can't be offered to customers.</span>`}
      ${c.has_recipe ? `<div class="pg-price"><label>Customer price <span class="pg-rupee">₹</span><input type="number" min="0" max="10000" step="1" placeholder="standard" value="${c.price ?? ''}" data-price></label><button class="btn ghost sm" data-a="price">Save price</button><small class="muted">Empty = the standard price. Shops always pay their shop price.</small></div>` : ''}
      <div class="pg-try" hidden></div>
      <details class="pg-sub" data-sub="renders" ${PG.open[c.id + 'r'] ? 'open' : ''}><summary>Renders</summary><div class="pg-renders"><p class="muted">Loading…</p></div></details>
      <details class="pg-sub" data-sub="versions" ${PG.open[c.id + 'v'] ? 'open' : ''}><summary>Earlier versions</summary><div class="pg-versions"><p class="muted">Loading…</p></div></details>
    </div></div>`;
}

function pgWire(card, c) {
  const id = c.id, act = (a) => $(`[data-a=${a}]`, card);
  act('open').onclick = () => openComposition(id);
  act('preview').onclick = async () => { const { comp } = await pgCall(`/api/admin?op=comp-get&id=${encodeURIComponent(id)}`); pgPreview(comp.doc, comp.name); };
  act('render').onclick = (e) => renderComposition(id, e.currentTarget);
  act('try')?.addEventListener('click', () => pgTry(card, c));
  act('price')?.addEventListener('click', async () => {
    const v = $('[data-price]', card).value.trim();
    try { const j = await pgCall('/api/admin?op=comp-price', { id, price: v === '' ? null : +v }); c.price = j.price; toast(j.price == null ? 'Standard price.' : `Customers pay ₹${j.price} for this look.`); } catch (e) { toast(e.message, 'bad'); }
  });
  act('dup').onclick = async () => { try { await pgCall('/api/admin?op=comp-duplicate', { id }); toast('Copied as a new draft.'); PG.filter = 'draft'; renderPlayground(); } catch (err) { toast(err.message, 'bad'); } };
  const setState = (status, msg) => async () => { try { await pgCall('/api/admin?op=comp-status', { id, status }); toast(msg); renderPlayground(); } catch (err) { toast(err.message, 'bad'); } };
  act('publish')?.addEventListener('click', setState('published', c.has_recipe ? 'Published: customers now see this look in the gallery under Cinematic looks.' : 'Published. (Without a recipe it is not offered to customers.)'));
  act('draft')?.addEventListener('click', setState('draft', 'Back to drafts.'));
  act('archive')?.addEventListener('click', setState('archived', 'Archived.'));
  act('delete')?.addEventListener('click', () => confirmBox(`Delete “${c.name}” and all its versions? This can't be undone. Rendered videos stay in the HD orders list.`, 'Delete', async () => { try { await pgCall('/api/admin?op=comp-delete', { id }); toast('Deleted.'); renderPlayground(); } catch (err) { toast(err.message, 'bad'); } }));
  for (const d of $$('details.pg-sub', card)) {
    const key = id + d.dataset.sub[0];
    const load = () => (d.dataset.sub === 'renders' ? pgLoadRenders(card, id) : pgLoadVersions(card, id));
    d.addEventListener('toggle', () => { PG.open[key] = d.open; if (d.open) load(); });
    if (d.open) load();
  }
}

async function pgLoadVersions(card, id) {
  const el = $('.pg-versions', card);
  try {
    const { versions } = await pgCall(`/api/admin?op=comp-versions&id=${encodeURIComponent(id)}`);
    el.innerHTML = versions.length ? versions.map((v) => `<div class="pg-row"><span>Version ${v.version} · ${esc(v.name)} · ${v.pages} page${v.pages === 1 ? '' : 's'} · ${when(v.saved_at)}</span><button class="btn ghost sm" data-v="${v.version}">Restore</button></div>`).join('') : '<p class="muted">No earlier versions yet. Each save keeps the one before it.</p>';
    $$('[data-v]', el).forEach((b) => (b.onclick = () => confirmBox(`Restore version ${b.dataset.v}? It becomes the newest version; the current one is kept too.`, 'Restore', async () => { try { const r = await pgCall('/api/admin?op=comp-restore', { id, version: +b.dataset.v }); toast(`Restored as version ${r.version}.`); renderPlayground(); } catch (err) { toast(err.message, 'bad'); } })));
  } catch (e) { el.innerHTML = `<p class="gate bad">${esc(e.message)}</p>`; }
}

async function pgLoadRenders(card, id) {
  const el = $('.pg-renders', card);
  try {
    const { renders } = await pgCall(`/api/admin?op=comp-renders&id=${encodeURIComponent(id)}`);
    card.dataset.busy = renders.some((r) => r.status === 'PENDING' || r.status === 'PROCESSING') ? '1' : '';
    if (!renders.length) { el.innerHTML = '<p class="muted">Not rendered yet.</p>'; return; }
    el.innerHTML = renders.map((r) => {
      const st = r.status === 'COMPLETED' ? `Ready · ${(+r.seconds || 0).toFixed(1)} s · made ${when(r.finished_at)}`
        : r.status === 'FAILED' ? `Failed: ${esc(r.error || '')}`
        : r.status === 'PROCESSING' ? `Being made on the PC · ${r.progress || 0}% (attempt ${r.attempts})`
        : `Waiting in the queue${r.ahead ? ` · ${r.ahead} ahead` : ''}`;
      const fails = (r.fail_log || []).length ? `<details class="pg-fails"><summary>${r.fail_log.length} problem${r.fail_log.length === 1 ? '' : 's'} on the way</summary>${r.fail_log.map((f) => `<div>${when(f.at)} · attempt ${f.attempt}${f.worker ? ' · ' + esc(f.worker) : ''}: ${esc(f.error)}</div>`).join('')}</details>` : '';
      return `<div class="pg-row ${r.status === 'FAILED' ? 'bad' : ''}"><span>Version ${r.comp_version} · started ${when(r.created_at)}<br><b>${st}</b>${fails}</span>
        ${r.video_url ? `<span class="pg-btns"><button class="btn primary sm" data-play="${esc(r.video_url)}">${icon('play', 14)}Play</button><button class="btn ghost sm" data-cmp="${esc(r.video_url)}" data-ver="${r.comp_version}">Compare with preview</button><a class="btn ghost sm" href="${esc(r.video_url.replace('/upload/', '/upload/fl_attachment/'))}" download>Download</a></span>` : ''}</div>`;
    }).join('');
    $$('[data-play]', el).forEach((b) => (b.onclick = () => pgPlayMp4(b.dataset.play)));
    $$('[data-cmp]', el).forEach((b) => (b.onclick = async () => { const { comp } = await pgCall(`/api/admin?op=comp-get&id=${encodeURIComponent(id)}`); pgCompare(comp, b.dataset.cmp, +b.dataset.ver); }));
  } catch (e) { el.innerHTML = `<p class="gate bad">${esc(e.message)}</p>`; }
}

/** Polls the renders of compositions with a render waiting or being made (every 8 s while the page is open). */
function pgPoll() {
  clearTimeout(PG.timer);
  PG.timer = setTimeout(() => {
    if (S.view !== 'playground') return;
    for (const card of $$('.pg-card')) if (card.dataset.busy === '1') { const d = $('details[data-sub=renders]', card); if (d && !d.open) { d.open = true; } else pgLoadRenders(card, card.dataset.id); }
    pgPoll();
  }, 8000);
}

async function openComposition(id) {
  try {
    const { comp } = await pgCall(`/api/admin?op=comp-get&id=${encodeURIComponent(id)}`);
    const pages = comp.doc.pages.map((p) => ({ ...p, media: p.media || {}, assets: p.assets || {} }));
    S.pages = pages; S.page = 0; S.scene = pages[0]; S.sel = null; S.tab = 'design'; S.dirty = false;
    S.comp = { id: comp.id, name: comp.name, description: comp.description || '', version: comp.version, status: comp.status, mode: pgMode(comp.doc) };
    S.hist.reset(projectState());
    await Promise.all(pages.flatMap((p) => [loadSceneImages(p), prepareMedia(p)])); bgCache.clear();
    go('editor');
  } catch (e) { toast(e.message, 'bad'); }
}

/** Saves the open composition. Returns true when saved. The version it replaces is kept on the server. */
async function saveComposition(quiet) {
  if (!S.comp) return false;
  let thumb = null; try { thumb = renderToCanvas(S.pages[0], 200).toDataURL('image/jpeg', 0.7); } catch {}
  try {
    const j = await pgCall('/api/admin?op=comp-save', { id: S.comp.id, name: S.comp.name, description: S.comp.description, version: S.comp.version, thumb, doc: { pages: S.pages.map(clean), mode: S.comp.mode } });
    S.comp.id = j.id; S.comp.version = j.version; S.dirty = false;
    if (!quiet) toast(`Saved “${S.comp.name}” (version ${j.version}).`);
    pgBar();
    return true;
  } catch (e) { if (e.status !== 401) toast(e.message, 'bad'); return false; }
}

async function renderComposition(id, btn) {
  if (btn) btn.disabled = true;
  try {
    await pgCall('/api/admin?op=comp-render', { id });
    toast('Sent to the rendering PC. Its progress is under “Renders”.');
    if (S.view === 'playground') { PG.open[id + 'r'] = true; renderPlayground(); }
  } catch (e) { toast(e.message, 'bad'); }
  finally { if (btn) btn.disabled = false; }
}

// ── quick preview, MP4 player and side-by-side compare ──
function pgModal(title, inner, wide) {
  const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  m.innerHTML = `<div class="sheet ${wide ? 'wide' : ''} pg-sheet"><button class="icon-btn close" aria-label="Close">${icon('close')}</button><h2>${esc(title)}</h2>${inner}</div>`;
  document.body.appendChild(m);
  const close = () => { m.dispatchEvent(new Event('closing')); m.remove(); };
  $('.close', m).onclick = close; m.onclick = (e) => { if (e.target === m) close(); };
  return m;
}
/** Plays a composition's pages with the same plan and drawing code as the HD render, at low resolution. */
function pgPlayer(cv, doc, opts = {}) {
  const pages = assignVideoLanes(doc.pages.map((p) => ({ ...p, media: Object.fromEntries(Object.entries(p.media || {}).map(([k, m]) => [k, { ...m }])), assets: p.assets || {} })));
  const st = { pages, plan: null, T: 0, playing: false, raf: 0, t0: 0, ready: false };
  const build = () => { st.plan = buildProjectPlan(st.pages, pgMode(doc), doc.pace || 1); };
  const draw = () => { if (!st.plan) return; const { W } = FORMATS[st.pages[0].format]; nudgeVideos(videoTargets(st.plan, st.T)); drawFrame(cv.getContext('2d'), st.plan, st.T, cv.width / W); opts.onTime?.(st.T, st.plan.total); };
  // like the editor's player: while a background the viewer sees is still loading, the clock waits (up to 4 s), so the
  // words never run ahead of the picture and the video does not jump to catch up
  let last = 0, held = 0;
  const loop = (now) => {
    if (!st.playing || !cv.isConnected) return;
    if (last) { const ok = nudgeVideos(videoTargets(st.plan, st.T)); if (!ok && held < 4000) { st.t0 += now - last; held += now - last; } else if (ok) held = 0; }
    last = now;
    st.T = Math.min(st.plan.total, (now - st.t0) / 1000); draw();
    if (st.T >= st.plan.total) { st.playing = false; opts.onEnd?.(); return; }
    st.raf = requestAnimationFrame(loop);
  };
  const api_ = {
    st, ready: Promise.all(pages.flatMap((p) => [loadSceneImages(p), prepareMedia(p)])).then(() => { build(); st.ready = true; draw(); }),
    play() { if (!st.plan) return; if (st.T >= st.plan.total) st.T = 0; st.playing = true; last = 0; held = 0; st.t0 = performance.now() - st.T * 1000; st.raf = requestAnimationFrame(loop); },
    pause() { st.playing = false; cancelAnimationFrame(st.raf); },
    seek(T) { st.T = Math.max(0, Math.min(st.plan?.total || 0, T)); if (st.playing) st.t0 = performance.now() - st.T * 1000; draw(); },
    total: () => st.plan?.total || 0,
    starts: () => (st.plan?.scenes || []).map((s) => s.start),
  };
  return api_;
}
/** Play, a time slider and, given a player (nav: now(), total(), starts()), previous / next page and 5 s back / forward. */
function pgControls(onPlay, onSeek, nav) {
  const c = h(`<div class="pg-ctl"><button class="btn primary sm" data-pp>${icon('play', 14)}Play</button><input type="range" min="0" max="1000" value="0" aria-label="Time"><span class="pg-time">0.0 s</span>
    ${nav ? '<span class="pg-jump"><button class="btn ghost sm" data-j="prev" title="Previous page">⏮</button><button class="btn ghost sm" data-j="-5" title="Back 5 seconds">↺ 5s</button><button class="btn ghost sm" data-j="5" title="Forward 5 seconds">5s ↻</button><button class="btn ghost sm" data-j="next" title="Next page">⏭</button></span>' : ''}</div>`);
  const btn = $('[data-pp]', c), r = $('input', c), t = $('.pg-time', c);
  btn.onclick = () => onPlay(btn); r.oninput = () => onSeek(+r.value / 1000);
  if (nav) $$('[data-j]', c).forEach((b) => (b.onclick = () => {
    const tot = nav.total(); if (!tot) return;
    const T = nav.now(), st = nav.starts(), j = b.dataset.j;
    let to = j === 'prev' ? (st.filter((s) => s < T - 1).pop() ?? 0) : j === 'next' ? (st.find((s) => s > T + 0.05) ?? tot) : T + +j;
    onSeek(clamp(to, 0, tot - 0.01) / tot);
  }));
  return { el: c, set(T, total) { r.value = total ? Math.round((T / total) * 1000) : 0; t.textContent = `${T.toFixed(1)} / ${total.toFixed(1)} s`; }, label(playing) { btn.innerHTML = playing ? `${icon('pause', 14)}Pause` : `${icon('play', 14)}Play`; } };
}
function pgPreview(doc, name) {
  const { W, H } = FORMATS[doc.pages[0].format];
  const m = pgModal(`Quick preview · ${name}`, `<p class="muted">Low resolution, drawn live by the same code as the HD video.</p><div class="pg-stage"><canvas width="${Math.round((360 * W) / H)}" height="360"></canvas></div>`);
  const cv = $('canvas', m); cv.width = Math.round((640 * W) / H); cv.height = 640; cv.style.width = Math.round((360 * W) / H) + 'px'; cv.style.height = '360px';
  let ctl;
  const pl = pgPlayer(cv, doc, { onTime: (T, tot) => ctl.set(T, tot), onEnd: () => ctl.label(false) });
  ctl = pgControls(() => { if (pl.st.playing) { pl.pause(); ctl.label(false); } else { pl.play(); ctl.label(true); } }, (k) => pl.seek(k * pl.total()), { now: () => pl.st.T, total: pl.total, starts: pl.starts });
  $('.pg-sheet', m).appendChild(ctl.el);
  m.addEventListener('closing', () => pl.pause());
  pl.ready.then(() => { pl.play(); ctl.label(true); });
}
function pgPlayMp4(url) {
  const m = pgModal('HD video', `<div class="pg-stage"><video src="${esc(url)}" controls autoplay playsinline style="height:min(70vh,640px)"></video></div><p><a class="btn ghost sm" href="${esc(url.replace('/upload/', '/upload/fl_attachment/'))}" download>Download the MP4</a></p>`);
  m.addEventListener('closing', () => $('video', m)?.pause());
}
/** The quick preview and the rendered MP4 side by side, one play button and one time slider for both. */
function pgCompare(comp, url, ver) {
  const doc = comp.doc, { W, H } = FORMATS[doc.pages[0].format], h0 = 520, w0 = Math.round((h0 * W) / H);
  const m = pgModal(`Preview and HD video · ${comp.name}`, `${ver !== comp.version ? `<p class="gate bad" style="margin:0 0 8px">The video was made from version ${ver}; the preview shows version ${comp.version}. Differences may be edits since then.</p>` : ''}
    <div class="pg-cmp"><figure><figcaption>Quick preview (live, low resolution)</figcaption><canvas width="${w0}" height="${h0}" style="width:${w0}px;height:${h0}px"></canvas></figure>
    <figure><figcaption>HD video from the rendering PC</figcaption><video src="${esc(url)}" playsinline preload="auto" style="width:${w0}px;height:${h0}px"></video></figure></div>`, true);
  const cv = $('canvas', m), v = $('video', m);
  let ctl;
  const pl = pgPlayer(cv, doc, { onTime: (T, tot) => ctl.set(T, Math.max(tot, v.duration || 0)) });
  ctl = pgControls(() => {
    if (pl.st.playing) { pl.pause(); v.pause(); ctl.label(false); return; }
    v.currentTime = pl.st.T; pl.play(); v.play().catch(() => {}); ctl.label(true);
  }, (k) => { const T = k * Math.max(pl.total(), v.duration || 0); pl.seek(T); v.currentTime = T; }, { now: () => pl.st.T, total: () => Math.max(pl.total(), v.duration || 0), starts: pl.starts });
  // keep the two in step: the video's clock leads while playing
  v.addEventListener('timeupdate', () => { if (pl.st.playing && Math.abs(v.currentTime - pl.st.T) > 0.25) pl.seek(v.currentTime); });
  v.addEventListener('ended', () => { pl.pause(); ctl.label(false); });
  $('.pg-sheet', m).appendChild(ctl.el);
  m.addEventListener('closing', () => { pl.pause(); v.pause(); });
}

/** The bar shown in the editor in composition mode: name, description, how it plays, Save, Preview, Render, back. */
function pgBar() {
  let bar = $('#pg-bar');
  document.body.classList.toggle('pg-mode', !!S.comp && S.view === 'editor');
  if (!S.comp || S.view !== 'editor') { if (bar) bar.hidden = true; return; }
  if (!bar) { bar = h(`<div id="pg-bar" class="pg-bar"></div>`); $('#v-editor .etool').prepend(bar); } // a full-width strip inside the toolbar row (the editor is a grid)
  bar.hidden = false;
  bar.innerHTML = `<span class="pg-tag">Effects Playground</span>
    <input class="pg-title" maxlength="120" aria-label="Composition name" placeholder="Name">
    <input class="pg-dsc" maxlength="600" aria-label="Description" placeholder="Description">
    <select class="pg-mode" aria-label="How it plays"><option value="reveal">Plays as designed</option><option value="story">Story: one group of lines at a time</option></select>
    <span class="muted pg-ver">${S.comp.id ? 'version ' + S.comp.version : 'not saved yet'}</span>
    <button class="btn ghost sm" data-pg="save">${icon('save', 14)}Save draft</button>
    <button class="btn ghost sm" data-pg="preview">${icon('play', 14)}Quick preview</button>
    <button class="btn primary sm" data-pg="render">${icon('video', 14)}Render MP4</button>
    <button class="btn ghost sm" data-pg="back">Back to Playground</button>`;
  const t = $('.pg-title', bar); t.value = S.comp.name; t.oninput = () => { S.comp.name = t.value; S.dirty = true; };
  const d = $('.pg-dsc', bar); d.value = S.comp.description || ''; d.oninput = () => { S.comp.description = d.value; S.dirty = true; };
  const md = $('.pg-mode', bar); md.value = S.comp.mode || 'reveal'; md.onchange = () => { S.comp.mode = md.value; S.dirty = true; };
  $('[data-pg=save]', bar).onclick = () => saveComposition(false);
  $('[data-pg=preview]', bar).onclick = () => pgPreview({ pages: S.pages.map(clean), mode: S.comp.mode }, S.comp.name);
  $('[data-pg=render]', bar).onclick = async (e) => {
    if (S.pages.some((p) => p.format !== 'story')) return toast('Only the phone video size (9:16) renders as an HD MP4. Change the size in the Design tab first.', 'bad');
    if ((S.dirty || !S.comp.id) && !(await saveComposition(true))) return;
    await renderComposition(S.comp.id, e.currentTarget);
  };
  $('[data-pg=back]', bar).onclick = async () => { if ((S.dirty || !S.comp.id) && !(await saveComposition(true))) return; S.comp = null; go('playground'); };
}

/** "Try with a card": reads or types a real card, rebuilds this composition's recipe with it, runs the same checks
 *  and shows the result here; it can be previewed and kept as a separate draft. The composition itself is unchanged. */
async function pgTry(card, c) {
  const box = $('.pg-try', card);
  let comp;
  try { ({ comp } = await pgCall(`/api/admin?op=comp-get&id=${encodeURIComponent(c.id)}`)); } catch (e) { toast(e.message, 'bad'); return; }
  const rec = comp.doc.recipe;
  openCardReader('use', async (details) => {
    box.hidden = false; box.innerHTML = '<p class="muted">Building this look with the card and checking every scene…</p>';
    try {
      const r = await recipeBuild(rec, details);
      const who = [details.bride_name, details.groom_name].filter(Boolean).map((n) => shortName(n)).join(' & ') || details.hosts || 'a card';
      const doc = { pages: r.pages.map(clean), mode: r.mode, recipe: rec };
      box.innerHTML = `<p><b>With ${esc(who)}:</b> ${r.pages.length} scene${r.pages.length === 1 ? '' : 's'}, ${Math.round(r.seconds)} s. ${r.problems.length ? `<span class="pg-bad">${r.problems.length} problem${r.problems.length === 1 ? '' : 's'} found:</span>` : '<span class="pg-ok">Passed every check.</span>'}</p>
        ${r.problems.length ? `<ul class="pg-rej">${r.problems.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="note">A customer with these details would still get the video; the editor's check shows them what to shorten.</p>` : ''}
        <div class="pg-btns"><button class="btn primary sm" data-t="play">${icon('play', 14)}Preview</button><button class="btn ghost sm" data-t="keep">Keep as a test draft</button><button class="btn ghost sm" data-t="close">Close</button></div>`;
      $('[data-t=play]', box).onclick = () => pgPreview(doc, `${comp.name} · ${who}`);
      $('[data-t=close]', box).onclick = () => { box.hidden = true; };
      $('[data-t=keep]', box).onclick = async (e) => {
        e.currentTarget.disabled = true;
        let thumb = null; try { thumb = renderToCanvas(r.pages[Math.min(2, r.pages.length - 1)], 200).toDataURL('image/jpeg', 0.7); } catch {}
        try { await pgCall('/api/admin?op=comp-save', { name: `${comp.name} · test: ${who}`.slice(0, 120), description: `Try with a card: ${comp.name}, with ${who}. ${r.problems.length ? 'Problems: ' + r.problems.join('; ') : 'Passed every check.'}`, thumb, doc }); toast('Kept as a new draft.'); PG.filter = 'draft'; renderPlayground(); }
        catch (err) { toast(err.message, 'bad'); }
      };
    } catch (e) { box.innerHTML = `<p class="gate bad">${esc(e.message)}</p>`; }
  }, rec.event || 'wedding', 'Build this look with these details');
}

/** Gives older generated compositions their recipe, read back from their scenes (saved as a new version, nothing lost).
 *  Compositions made by hand have no recipe to read and are left as they are. */
async function pgAddRecipes(btn, todo) {
  btn.disabled = true; let added = 0, skipped = 0;
  for (const [i, c] of todo.entries()) {
    btn.textContent = `Adding recipes… ${i + 1} of ${todo.length}`;
    try {
      const { comp } = await pgCall(`/api/admin?op=comp-get&id=${encodeURIComponent(c.id)}`);
      const rec = recipeFromDoc(comp.doc, comp.description);
      if (!rec) { skipped++; continue; }
      await pgCall('/api/admin?op=comp-save', { id: comp.id, name: comp.name, description: comp.description, version: comp.version, doc: { ...comp.doc, recipe: rec } });
      added++;
    } catch { skipped++; }
  }
  toast(`Recipes added to ${added} composition${added === 1 ? '' : 's'}${skipped ? `; ${skipped} made by hand (or not readable) left as they are` : ''}.`);
  renderPlayground();
}

// ── grouping: one entry per story (or background design), its flavors inside ──
// Generated names are "<story or design> · <flavor>[ · short]"; compositions sharing the first part are one group.
const pgGroupKey = (c) => String(c.name || '').split(' · ')[0].trim() || c.name;
const pgFlavorName = (c) => String(c.name || '').split(' · ').slice(1).join(' · ') || 'Original';
function pgGroups(list) {
  PG.flavor ||= {};
  const groups = new Map();
  for (const c of list) { const k = pgGroupKey(c); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
  return [...groups].map(([k, items]) => {
    if (items.length === 1) return pgCard(items[0]);
    const pick = items.some((c) => c.id === PG.flavor[k]) ? PG.flavor[k] : items[0].id;
    return `<div class="pg-group" data-group="${esc(k)}">
      <div class="pg-ghead"><div class="pg-gthumbs">${items.slice(0, 5).map((c) => (c.thumb ? `<img alt="" src="${esc(c.thumb)}">` : '<span></span>')).join('')}</div>
        <div><b>${esc(k)}</b> <span class="muted">· ${items.length} flavors${items.some((c) => c.has_recipe) ? '' : ''}</span>
        <div class="fx-tags pg-flavors">${items.map((c) => `<button data-flavor="${esc(c.id)}" class="${c.id === pick ? 'on' : ''}">${esc(pgFlavorName(c))}${c.status === 'published' ? ' ✓' : ''}</button>`).join('')}</div></div></div>
      ${items.map((c) => pgCard(c).replace('<div class="pg-card"', `<div class="pg-card"${c.id === pick ? '' : ' hidden'}`)).join('')}
    </div>`;
  }).join('');
}
