// ───────────────────────────── cinematic looks (customers) ─────────────────────────────
// Looks the admin generated, checked and published in the Effects Playground. A customer picks one, reads their
// printed card (or types the details), and the look's recipe is built again with their details: the same story or
// background, typography, particles, light, camera moves and transitions, the same checks. The look itself is fixed;
// only the wording is theirs. Then the usual editor check, payment and HD video.

const LK = { list: null, loading: null };
const COUPLE_EVS = ['wedding', 'nikah', 'walima', 'engagement', 'mehndi', 'reception'];

function cineLooks() {
  if (LK.list) return Promise.resolve(LK.list);
  LK.loading ||= fetch('/api/looks').then((r) => (r.ok ? r.json() : { looks: [] })).then((j) => (LK.list = j.looks || [])).catch(() => (LK.list = []));
  return LK.loading;
}
const lookFits = (l, ev) => !ev || l.event === ev || (l.kind === 'story' && COUPLE_EVS.includes(ev) && COUPLE_EVS.includes(l.event));
const lookTitle = (l) => String(l.name || '').replace(/\s*·\s*short$/i, '');
// looks of one story (or background design) are one card; their flavors are chosen inside
const lookGroup = (l) => lookTitle(l).split(' · ')[0].trim();
const lookFlavor = (l) => lookTitle(l).split(' · ').slice(1).join(' · ') || 'Original';

/** The "Cinematic looks" row at the top of the gallery (hidden when nothing is published for this occasion). */
async function cineLooksRow(box, ev, look, codes = []) {
  if (!box) return;
  const all = await cineLooks();
  // a typed number shows that look (with the other styles of its design), whatever the occasion
  const hit = codes.length ? all.filter((l) => codes.includes(l.code)).map(lookGroup) : null;
  const list = hit ? all.filter((l) => hit.includes(lookGroup(l))) : all.filter((l) => lookFits(l, ev) && (!look || !l.look || l.look === look));
  box.hidden = !list.length;
  const groups = []; for (const l of list) { const g = groups.find((x) => lookGroup(x[0]) === lookGroup(l)); g ? g.push(l) : groups.push([l]); }
  if (!list.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="cine-head"><h2>${icon('video', 20)}Cinematic looks</h2><p class="muted">Ready-made moving invitations. Pick one and add your card: names, dates and venues are placed for you.</p></div>
    <div class="cine-row">${groups.map((g) => { const l = g[0]; return `<button class="cine-card" data-look="${esc(l.id)}"><span class="cine-img">${l.thumb ? `<img alt="" src="${esc(l.thumb)}" loading="lazy">` : ''}<span class="cine-play">${icon('play', 18)}</span>${g.length > 1 ? `<span class="cine-n">${g.length} styles</span>` : ''}</span>
      <b>${esc(lookGroup(l))}</b><small>${l.code ? `<span class="code">${esc(l.code)}</span> · ` : ''}${l.kind === 'story' ? `Story · ${l.scenes} scenes${l.seconds ? ` · about ${l.seconds} s` : ''}` : 'Animated card'}${g.some((x) => x.premium) ? ` · <b class="cine-price">from ₹${Math.min(...g.map((x) => x.price))}</b>` : ''}</small></button>`; }).join('')}</div>`;
  $$('[data-look]', box).forEach((b) => (b.onclick = () => openLook(b.dataset.look, ev, groups.find((g) => g[0].id === b.dataset.look))));
}

/** A look's moving preview, and the way in: add my card. */
async function openLook(id, ev, siblings = null) {
  let look;
  try { const r = await fetch(`/api/looks?id=${encodeURIComponent(id)}`); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'This look is not available.'); look = j.look; }
  catch (e) { toast(e.message, 'bad'); return; }
  const { W, H } = FORMATS[look.doc.pages[0].format];
  const chips = siblings && siblings.length > 1 ? `<div class="fx-tags cine-flavors">${siblings.map((l) => `<button data-fl="${esc(l.id)}" class="${l.id === id ? 'on' : ''}">${esc(lookFlavor(l))}${l.code ? ` <small class="code">${esc(l.code)}</small>` : ''}</button>`).join('')}</div>` : '';
  const m = pgModal(siblings?.length > 1 ? lookGroup(siblings[0]) : lookTitle(look), `${chips}${look.code ? `<p class="muted look-code">Look number <b class="code">${esc(look.code)}</b></p>` : ''}<p class="muted">The sample shows the look; your own names, dates and venues go in its place. The design, motion and effects stay as you see them.</p>
    <div class="pg-stage"><canvas></canvas></div><div class="cine-go"><button class="btn primary lg block" data-go>${icon('photo', 18)}Add my card details</button>
    <p class="note">Read your printed card from a photo, or type the details. You check everything before paying.${look.price ? ` HD video of this look: <b>₹${look.price}</b>.` : ''}</p></div>`);
  const cv = $('canvas', m); cv.width = Math.round((640 * W) / H); cv.height = 640; cv.style.width = Math.round((360 * W) / H) + 'px'; cv.style.height = '360px';
  let ctl;
  const pl = pgPlayer(cv, look.doc, { onTime: (T, tot) => ctl.set(T, tot), onEnd: () => ctl.label(false) });
  ctl = pgControls(() => { if (pl.st.playing) { pl.pause(); ctl.label(false); } else { pl.play(); ctl.label(true); } }, (k) => pl.seek(k * pl.total()), { now: () => pl.st.T, total: pl.total, starts: pl.starts });
  $('.pg-stage', m).after(ctl.el);
  m.addEventListener('closing', () => pl.pause());
  pl.ready.then(() => { pl.play(); ctl.label(true); });
  $$('[data-fl]', m).forEach((b) => (b.onclick = () => { if (b.dataset.fl === id) return; pl.pause(); $('.close', m).click(); openLook(b.dataset.fl, ev, siblings); }));
  $('[data-go]', m).onclick = () => {
    pl.pause(); $('.close', m).click();
    openCardReader('use', (card) => useLook(look, card), ev || look.recipe.event || 'wedding', 'Make my invitation');
  };
}

/** Builds the look with the customer's details and opens it like any invitation, then runs the usual check. */
async function useLook(look, card) {
  const busy = pgModal('Making your invitation', '<div class="quick-busy"><div class="spinner"></div><p>Placing your details in every scene and checking them…</p></div>');
  try {
    const r = await recipeBuild(look.recipe, card);
    busy.remove();
    const pages = r.pages.map((p) => ({ ...p, media: p.media || {}, assets: p.assets || {}, lookId: look.id })); // the look (and its price) stays with the invitation
    S.comp = null; S.event = card.event || look.recipe.event || S.event;
    S.pages = pages; S.page = 0; S.scene = pages[0]; S.sel = null; S.tab = 'details'; S.dirty = true;
    S.hist.reset(projectState());
    go('editor');
    setTimeout(quickCheck, 500); // the customer check: placement, readability over the picture, reading time
  } catch (e) { busy.remove(); toast(e.message || 'This look could not be made with these details.', 'bad'); }
}
