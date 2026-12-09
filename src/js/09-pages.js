// ───────────────────────────── app state, routing, home, events, gallery, projects ─────────────────────────────
const S = {
  view: 'home', event: '', scene: null, pages: [], page: 0, sel: null, tab: 'details', hist: new History(), report: null,
  gal: { event: '', style: '', price: '', q: '', col: '', colour: '', look: '' }, dirty: false,
};

const VIEWS = ['home', 'events', 'templates', 'videos', 'projects', 'editor', 'review', 'motion', 'shop', 'admin', 'playground', 'orders', 'legal'];
function go(name) {
  if (typeof galleryStop === 'function') galleryStop(); if (location.hash !== '#' + name) location.hash = name; else route(); }
function route() {
  hdOpenLink(location.hash); // #order/<id>/<key>: someone opening an order link
  if (/^#draft\//.test(location.hash)) { cloudOpenLink(location.hash); return; } // #draft/<id>/<key>: a draft from another phone
  let v = (location.hash || '#home').slice(1);
  const legal = /^legal\/(terms|privacy|refunds|contact)$/.exec(v); if (legal) v = 'legal';
  if (!VIEWS.includes(v)) v = 'home';
  if (v === 'editor' && !S.scene) v = 'home';
  if (S.view === 'editor' && v !== 'editor' && S.dirty) saveNow(true);
  S.view = v;
  for (const n of VIEWS) $('#v-' + n).hidden = n !== v;
  document.body.classList.toggle('editing', v === 'editor');
  document.body.classList.toggle('in-videos', v === 'videos');
  $$('.nav a').forEach((a) => a.classList.toggle('on', a.dataset.nav === v));
  if (v === 'home') renderHome();
  if (v === 'events') renderEvents();
  if (v === 'templates') renderGallery();
  if (v === 'projects') renderProjects();
  if (v === 'review') renderReview();
  if (v === 'motion') renderMotionLib();
  if (v === 'shop') renderShop();
  if (v === 'admin') renderAdmin();
  if (v === 'playground') renderPlayground();
  if (v === 'orders') { hdRenderList(); hdPoll(true); }
  if (v === 'legal') renderLegal(legal ? legal[1] : 'terms');
  pgBar();
  if (v === 'videos') showVideoApp();
  if (v === 'editor') enterEditor();
  if (v !== 'editor') window.scrollTo(0, 0);
}

// ── thumbnails: rendered from the real templates with realistic sample wording ──
const thumbQueue = [];
let thumbBusy = false;
function sampleScene(tid, event, variant = 0, format = 'card') {
  const t = tplById(tid);
  const ev = event && t.events.includes(event) ? event : t.events[0];
  const s = makeScene(ev, tid, format); s.variant = variant;
  return s;
}
function queueThumb(canvas, tid, event, variant = 0, width = 300, format = 'card') {
  thumbQueue.push({ canvas, tid, event, variant, width, format });
  if (!thumbBusy) pumpThumbs();
}
// gallery previews are drawn only when they scroll near the screen (100+ designs)
const thumbSeen = 'IntersectionObserver' in window ? new IntersectionObserver((list) => {
  for (const en of list) if (en.isIntersecting) { thumbSeen.unobserve(en.target); const j = en.target._thumb; if (j) queueThumb(en.target, ...j); }
}, { rootMargin: '600px 0px' }) : null;
function lazyThumb(canvas, ...args) {
  if (!thumbSeen) return queueThumb(canvas, ...args);
  canvas._thumb = args; thumbSeen.observe(canvas);
}
function pumpThumbs() {
  thumbBusy = true;
  if (!fontState.ready) { setTimeout(pumpThumbs, 120); return; } // canvas can't draw web fonts before they load
  const job = thumbQueue.shift();
  if (!job) { thumbBusy = false; return; }
  if (!artReady(tplById(job.tid))) { // painted design: wait for its picture
    if ((job.tries = (job.tries || 0) + 1) < 200) { thumbQueue.push(job); setTimeout(pumpThumbs, thumbQueue.length > 1 ? 0 : 100); return; }
  }
  if (job.canvas.isConnected) {
    const s = sampleScene(job.tid, job.event, job.variant, job.format || 'card');
    const { W, H } = FORMATS[s.format];
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const scale = (job.width * dpr) / W;
    job.canvas.width = Math.round(W * scale); job.canvas.height = Math.round(H * scale);
    try { paint(job.canvas.getContext('2d'), s, { scale }); } catch (e) { console.error(e); }
  }
  setTimeout(pumpThumbs, 0);
}

function tplCard(t, event) {
  const ev = event && t.events.includes(event) ? event : t.events[0];
  const el = document.createElement('article');
  el.className = 'tcard';
  el.innerHTML = `<div class="pic" role="button" tabindex="0" aria-label="Preview ${esc(t.name)}"><canvas></canvas><span class="badge ${t.premium ? 'premium' : ''}">${t.premium ? icon('crown', 13) + 'Premium' : 'Free'}</span>${lookBadge(templateLook(t))}</div>
    <div class="meta"><b>${esc(t.name)}</b><span>${designCode(t) ? `<span class="code" title="Design number">${designCode(t)}</span> · ` : ''}${esc(t.collection || t.style)} · ${t.variants.length} colour${t.variants.length === 1 ? "" : "s"}</span></div>
    <div class="acts">${isStory(t.id) ? `<button class="btn ghost" data-a="custom">Customise</button><button class="btn primary" data-a="quick">${icon('video', 16)}Quick video</button>` : `<button class="btn ghost" data-a="preview">${icon('eye', 16)}Preview</button><button class="btn primary" data-a="custom">Customise</button>`}</div>`;
  lazyThumb($('canvas', el), t.id, ev, 0, 260);
  // animated designs play right in the card; other designs open their preview
  const open = isStory(t.id) ? galleryPlayable(el, t.id) : () => openTemplate(t.id, ev);
  $('.pic', el).addEventListener('click', open);
  $('.pic', el).addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  $('[data-a=preview]', el)?.addEventListener('click', open);
  $('[data-a=quick]', el)?.addEventListener('click', () => quickVideo(t.id, ev));
  $('[data-a=custom]', el).addEventListener('click', () => startProject(ev, t.id, 0));
  return el;
}

function renderHome() {
  const heroes = [['hero-a', 'royal_nizami', 'wedding'], ['hero-b', 'nikah_arch', 'nikah'], ['hero-c', 'floral_blush', 'engagement']];
  for (const [id, tid, ev] of heroes) { const c = $('#' + id); if (!c.width || c.width === 300) queueThumb(c, tid, ev, 0, 360); }
  const chips = $('#home-events'); chips.innerHTML = '';
  for (const e of EVENTS) {
    const b = document.createElement('button'); b.className = 'chip'; b.innerHTML = icon(e.icon, 18) + esc(e.label);
    b.onclick = () => { S.event = e.id; S.gal.event = e.id; go('templates'); };
    chips.appendChild(b);
  }
  const feat = $('#home-featured'); feat.innerHTML = '';
  ['royal_nizami', 'nikah_arch', 'mughal_royal', 'emerald_lantern', 'floral_blush', 'modern_luxury', 'walima_champagne', 'birthday_confetti'].forEach((id) => feat.appendChild(tplCard(tplById(id), '')));
  const list = storeGet();
  $('#home-projects-band').hidden = !list.length;
  fillProjects($('#home-projects'), list.slice(0, 6));
}

function renderEvents() {
  const g = $('#event-grid'); g.innerHTML = '';
  const pick = { wedding: 'royal_nizami', nikah: 'nikah_arch', walima: 'walima_champagne', engagement: 'engagement_rings', birthday: 'birthday_confetti', anniversary: 'anniversary_laurel', babyshower: 'baby_clouds', housewarming: 'house_sage', corporate: 'corporate_navy', custom: 'emerald_lantern' };
  for (const e of EVENTS) {
    const b = document.createElement('button'); b.className = 'etile';
    b.innerHTML = `<canvas></canvas><span class="lbl">${icon(e.icon)}${esc(e.label)}</span>`;
    const cv = $('canvas', b);
    // a crop of a real sample card for this occasion
    const s = sampleScene(pick[e.id], e.id);
    setTimeout(() => {
      const full = renderToCanvas(s, 340);
      cv.width = full.width; cv.height = Math.round(full.width * 760 / 1080);
      cv.getContext('2d').drawImage(full, 0, -full.height * 0.18);
    }, 0);
    b.onclick = () => { S.event = e.id; S.gal.event = e.id; go('templates'); };
    g.appendChild(b);
  }
}

function renderGallery() {
  const ev = S.gal.event;
  $('#gal-step').hidden = !ev;
  $('#gal-title').textContent = ev ? `${eventById(ev).label} card designs` : 'All card designs';
  const chips = $('#gal-events'); chips.innerHTML = '';
  for (const e of [{ id: '', label: 'All', icon: 'grid' }, ...EVENTS]) {
    const b = document.createElement('button'); b.className = 'chip' + (S.gal.event === e.id ? ' on' : '');
    b.innerHTML = icon(e.icon, 18) + esc(e.label); b.setAttribute('aria-pressed', S.gal.event === e.id);
    b.onclick = () => { S.gal.event = e.id; S.event = e.id || S.event; renderGallery(); };
    chips.appendChild(b);
  }
  // card designs only: animated designs and cinematic films have their own page, Video invitations
  const live = TEMPLATES.filter((t) => isLive(t) && !isStory(t.id));
  const styles = [...new Set(live.map((t) => t.style))];
  const sel = $('#gal-style');
  sel.innerHTML = '<option value="">All styles</option>' + styles.map((s) => `<option ${s === S.gal.style ? 'selected' : ''}>${esc(s)}</option>`).join('');
  const cols = COLLECTIONS.filter((c) => live.some((t) => t.collection === c));
  $('#gal-col').innerHTML = '<option value="">All collections</option>' + cols.map((c) => `<option ${c === S.gal.col ? 'selected' : ''}>${esc(c)}</option>`).join('');
  const colours = COLOURS.filter((c) => live.some((t) => (t.colors || []).includes(c)));
  $('#gal-colour').innerHTML = '<option value="">Any colour</option>' + colours.map((c) => `<option value="${c}" ${c === S.gal.colour ? 'selected' : ''}>${esc(c[0].toUpperCase() + c.slice(1))}</option>`).join('');
  $('#gal-price').value = S.gal.price;
  const counts = {}; for (const t of live) if (!ev || t.events.includes(ev)) counts[templateLook(t)] = (counts[templateLook(t)] || 0) + 1;
  $('#gal-look').replaceChildren(lookChips(S.gal.look, (k) => { S.gal.look = k; renderGallery(); }, counts));
  $('#gal-search').value = S.gal.q;
  const q = S.gal.q.trim().toLowerCase();
  // a design number (QIC0007, qic7, 7) shows that card design, whatever the other filters say
  const want = codesOf(q).filter((c) => c.startsWith('QIC'));
  const list = want.length ? live.filter((t) => want.includes(designCode(t))) : live.filter((t) => (!ev || t.events.includes(ev)) && (!S.gal.look || templateLook(t) === S.gal.look) && (!S.gal.style || t.style === S.gal.style) && (!S.gal.price || (S.gal.price === 'premium') === !!t.premium)
    && (!S.gal.col || t.collection === S.gal.col) && (!S.gal.colour || (t.colors || []).includes(S.gal.colour))
    && (!q || [t.name, t.style, t.blurb, t.collection, lookName(templateLook(t)), ...(t.colors || []), ...t.events, ...t.variants.map((v) => v.name)].join(' ').toLowerCase().includes(q)));
  const vb = $('#gal-cine'); vb.hidden = false;
  vb.innerHTML = `<a class="vid-banner" href="#videos">${icon('video', 22)}<span><b>Want a video invitation?</b> Animated designs and cinematic films, with your details on every page, are in Video invitations.</span><span class="vid-go">See video invitations ›</span></a>`;
  $('a', vb).onclick = () => { VID.event = ev || ''; };
  const g = $('#gal-grid'); g.innerHTML = '';
  list.forEach((t) => g.appendChild(tplCard(t, ev)));
  $('#gal-empty').hidden = !!list.length;
}

function fillProjects(root, list) {
  root.innerHTML = '';
  for (const p of list) {
    const d = document.createElement('div'); d.className = 'pcard';
    d.innerHTML = `<img alt="" src="${esc(p.thumb)}"><div class="meta"><b>${esc(p.title)}</b><span>${esc(eventById(p.event).label)}${p.pageCount > 1 ? ' · ' + p.pageCount + ' pages' : ''} · ${new Date(p.updated).toLocaleDateString()}${p.cloud ? ' · also online' : ''}</span></div><button class="icon-btn del" aria-label="Delete ${esc(p.title)}">${icon('trash', 18)}</button>`;
    $('img', d).onclick = () => openProject(p.id);
    $('.del', d).onclick = () => confirmBox(`Delete “${p.title}”? This can't be undone.`, 'Delete', () => { deleteProject(p.id); route(); });
    root.appendChild(d);
  }
}
function renderProjects() { const l = storeGet(); fillProjects($('#proj-grid'), l); $('#proj-empty').hidden = !!l.length; }

// ── template preview dialog ──
function openTemplate(tid, ev) {
  const t = tplById(tid); let variant = 0;
  $('#m-tpl-title').textContent = t.name;
  $('#m-tpl-blurb').textContent = t.blurb;
  const p = t.fonts || PAIRINGS[t.pairing];
  $('#m-tpl-meta').innerHTML = `<dl class="kv">${t.collection ? `<dt>Collection</dt><dd>${esc(t.collection)}</dd>` : ''}<dt>Look</dt><dd>${lookName(templateLook(t))}</dd><dt>Style</dt><dd>${esc(t.style)}</dd><dt>Fonts</dt><dd>${esc(p.display)} · ${esc(p.script)} · ${esc(p.body)}</dd><dt>Suits</dt><dd>${t.events.map((e) => esc(eventById(e).label)).join(', ')}</dd><dt>Price</dt><dd>${t.premium ? 'Premium' : 'Free'}</dd></dl>`;
  const draw = () => {
    const s = sampleScene(tid, ev, variant);
    const cv = $('#tpl-big'); const W = 1080, scale = 520 * Math.min(2, devicePixelRatio || 1) / W;
    cv.width = Math.round(W * scale); cv.height = Math.round(FORMATS.card.H * scale);
    paint(cv.getContext('2d'), s, { scale });
  };
  const vs = $('#m-tpl-vars'); vs.innerHTML = '';
  t.variants.forEach((v, i) => {
    const pal = paletteOf(t, i);
    const b = document.createElement('button'); b.className = 'sw-label';
    b.innerHTML = `<span class="sw ${i === 0 ? 'on' : ''}" style="background:linear-gradient(135deg, ${pal.bg} 55%, ${pal.line || pal.accent} 55%)"></span>${esc(v.name)}`;
    b.onclick = () => { variant = i; $$('.sw', vs).forEach((x, j) => x.classList.toggle('on', j === i)); draw(); };
    vs.appendChild(b);
  });
  $('#m-tpl-go').onclick = () => { closeModal('m-tpl'); startProject(ev, tid, variant); };
  // animated designs: straight from the printed card to a checked HD video
  let qb = $('#m-tpl-quick');
  if (!qb) { qb = h(`<button class="btn ghost lg block" id="m-tpl-quick" style="margin-top:8px">${icon('video', 18)}Quick video from my card photo</button>`); $('#m-tpl-go').after(qb); }
  qb.hidden = !isStory(tid);
  qb.onclick = () => { closeModal('m-tpl'); quickVideo(tid, ev); };
  openModal('m-tpl'); draw();
}

function startProject(ev, tid, variant) {
  // an animated story is a whole run of pages (Bismillah, invitation, couple, … one page per event)
  const story = isStory(tid) ? storyPages(tid) : null;
  const s = story ? story[0] : makeScene(ev || tplById(tid).events[0], tid, 'card');
  s.variant = variant || 0;
  S.comp = null;
  S.pages = (story || [s]).map(autoMotion); S.page = 0; S.scene = s; S.sel = null; S.tab = 'details'; S.dirty = true;
  if (story) S.pages.forEach((p) => prepareMedia(p).then(() => { if (S.view === 'editor' && typeof window.studioRefresh === 'function') window.studioRefresh(); }));
  S.hist.reset(projectState());
  go('editor');
}
function openProject(id) {
  const pages = loadProject(id);
  if (!pages) return toast('That invitation could not be opened.', 'bad');
  S.comp = null;
  // projects saved before motion styles never had one chosen: give them their design's style and page animations
  // (pages with their own page animations or effects keep them; autoMotion leaves those alone)
  pages.forEach((p) => { p.media = p.media || {}; if (p.motionStyle == null && p.motionAuto == null) autoMotion(p); });
  S.pages = tidyStoryPages(pages); S.page = 0; S.scene = pages[0]; S.sel = null; S.tab = 'details'; S.dirty = false;
  S.hist.reset(projectState());
  Promise.all(pages.flatMap((p) => [loadSceneImages(p), prepareMedia(p)])).then(() => { bgCache.clear(); go('editor'); });
}

// ── dialogs ──
let lastFocus = null;
function openModal(id) { lastFocus = document.activeElement; const m = $('#' + id); m.hidden = false; setTimeout(() => ($('[data-close]', m) || m).focus(), 30); }
function closeModal(id) { const m = $('#' + id); m.hidden = true; m.dispatchEvent(new Event('closed')); if (lastFocus && lastFocus.focus) lastFocus.focus(); }
function confirmBox(msg, okLabel, onOk) {
  const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'alertdialog');
  m.innerHTML = `<div class="sheet"><p style="font-size:17px">${esc(msg)}</p><div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn ghost" data-x>Cancel</button><button class="btn primary" data-ok>${esc(okLabel)}</button></div></div>`;
  document.body.appendChild(m);
  $('[data-x]', m).onclick = () => m.remove();
  $('[data-ok]', m).onclick = () => { m.remove(); onOk(); };
  $('[data-ok]', m).focus();
}
