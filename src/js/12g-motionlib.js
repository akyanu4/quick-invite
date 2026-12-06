// ───────────────────────────── Motion library page (#motion) ─────────────────────────────
// Every effect in the library playing on a real design, filtered by kind, with buttons that put it on the open
// invitation. Previews draw only while on screen, about 24 times a second, from one shared loop.

const ML = { filter: 'style', look: '', cards: [], raf: 0, seen: new Set() };
const ML_KINDS = [['preset', 'Presets (50)'], ['style', 'Motion styles'], ['transition', 'Transitions'], ['particle', 'Particles'], ['atmos', 'Atmosphere'], ['camera', 'Camera'], ['treatment', 'Typography sets'], ['material', 'Letter materials'], ['text', 'Text entrances'], ['hold', 'While it is read'], ['exit', 'Text exits'], ['pic', 'Pictures'], ['loop', 'Picture loops'], ['object', 'Page animations']];

/** A sample page for a preview: a real design, with the effect on it. */
function mlPage(item) {
  const tid = item.kind === 'pic' || item.kind === 'loop' ? 'royal_nizami' : item.kind === 'style' ? ({ nikah: 'nikah_arch', modern_luxury: 'modern_luxury', mughal: 'mughal_royal', minimal_floral: 'floral_blush', emerald_gold: 'emerald_lantern', ivory_champagne: 'walima_champagne', contemporary: 'royal_marigold' }[item.id] || 'royal_nizami') : ({ modern: 'modern_luxury', classic: 'walima_champagne' }[itemLook(item) === 'any' ? ML.look : itemLook(item)] || 'royal_nizami'); // shown on a design of its own look
  const p = makeScene('wedding', tid, 'story');
  p.motionStyle = item.kind === 'style' ? item.id : 'royal_nizami';
  if (item.kind === 'style') applyMotionStyle(p, item.id);
  else p.objects = [];
  if (item.kind === 'text') p.fx = item.id;
  if (item.kind === 'hold') { p.fxHold = item.id; p.fx = 'elegant_fade'; }
  if (item.kind === 'exit') p.fxOut = item.id;
  if (item.kind === 'pic') { p.picFx = item.id; p.picLoop = 'none'; }
  if (item.kind === 'loop') p.picLoop = item.id;
  if (item.kind === 'object') p.objects = [{ id: item.id, amount: 'medium' }];
  if (item.kind === 'material') p.elements.filter((e) => e.type === 'text' && ['names', 'heading', 'venue', 'arabic'].includes(e.role)).forEach((e) => (e.material = item.id));
  if (item.kind === 'treatment') applyTreatment(p, item.id);
  if (item.kind === 'particle') p.particles = [{ kind: item.id }];
  if (item.kind === 'atmos') p.atmos = [{ kind: item.id, intensity: 1 }];
  if (item.kind === 'camera') p.camera = { preset: { id: item.id, intensity: 1.6 } };
  if (item.kind === 'preset') applyPreset(p, item.id);
  if (item.kind === 'transition') p.transition = { id: item.id, dur: 1.4 };
  // pictures need a picture: the design's monogram, set larger
  if ((item.kind === 'pic' || item.kind === 'loop') && !p.elements.some((e) => e.type === 'decor')) p.elements.unshift(newDecorEl('monogram', true));
  return p;
}

function mlPlan(item, page = null) {
  let p = mlPage(item);
  if (page) { // the person's own page with the effect on it (a copy: nothing changes until they drop it)
    p = clone(page); p.objects = (p.objects || []).slice();
    if (item.kind === 'text') { p.fx = item.id; p.elements.forEach((e) => (e.fx = null)); }
    else mlApply(item, [p]);
    if (item.kind === 'style') applyMotionStyle(p, item.id);
  }
  // exits and transitions need a next page to leave for (a transition shows a different design next)
  const next = item.kind === 'transition' ? makeScene('wedding', p.template === 'walima_champagne' ? 'royal_nizami' : 'walima_champagne', p.format) : clone(p);
  const plan = buildProjectPlan(item.kind === 'exit' || item.kind === 'transition' || item.kind === 'preset' ? [p, next] : [p], 'reveal', 1);
  const sc = plan.scenes[0];
  const range = item.kind === 'transition' || item.kind === 'preset' ? [Math.max(0, sc.dur - 2.4), sc.dur + 0.6] : item.kind === 'exit' ? [Math.max(0, sc.dur - 2.6), sc.dur + 0.15] : item.kind === 'hold' || item.kind === 'loop' || item.kind === 'object' ? [sc.lastIn - 0.5, sc.lastIn + 5] : [Math.max(0, Math.min(...[...sc.t0.values()].filter((x) => x != null), sc.lastIn) - 0.3), Math.min(sc.dur - 0.8, sc.lastIn + 1.6)];
  return { plan, range };
}

function renderMotionLib() {
  const box = $('#ml-grid'), bar = $('#ml-filter');
  bar.innerHTML = '';
  for (const [k, label] of ML_KINDS) {
    const b = h(`<button class="${ML.filter === k ? 'on' : ''}">${label}</button>`);
    b.onclick = () => { ML.filter = k; renderMotionLib(); };
    bar.appendChild(b);
  }
  // look filter, with how many of this kind each look has (items for any look count everywhere)
  const ofKind = motionCatalog().filter((x) => x.kind === ML.filter), counts = {};
  for (const [k] of LOOKS) counts[k] = ofKind.filter((x) => lookMatch(itemLook(x), k)).length;
  const lk = $('#ml-look'); if (lk) lk.replaceChildren(lookChips(ML.look, (k) => { ML.look = k; renderMotionLib(); }, counts));
  cancelAnimationFrame(ML.raf); box.innerHTML = ''; ML.cards = [];
  const io = new IntersectionObserver((es) => es.forEach((en) => (en.isIntersecting ? ML.seen.add(en.target) : ML.seen.delete(en.target))));
  const items = ofKind.filter((x) => lookMatch(itemLook(x), ML.look));
  for (const item of items) {
    const card = h(`<div class="ml-card"><canvas width="180" height="320"></canvas><div class="ml-info"><b>${esc(item.name)}</b>${lookBadge(itemLook(item))}${item.desc ? `<p>${esc(item.desc)}</p>` : ''}<div class="ml-acts"></div></div></div>`);
    const acts = $('.ml-acts', card);
    if (S.scene) {
      const one = h(`<button class="btn ghost sm">Use on this page</button>`), all = h(`<button class="btn primary sm">Use on every page</button>`);
      one.onclick = () => { mlApply(item, [S.scene]); toast(`${item.name} is on this page.`); };
      all.onclick = () => { mlApply(item, S.pages); toast(`${item.name} is on every page.`); };
      acts.append(one, all);
    } else {
      const start = h(`<button class="btn ghost sm">Start an invitation</button>`); start.onclick = () => go('templates'); acts.append(start);
    }
    box.appendChild(card);
    const cv = $('canvas', card);
    ML.cards.push({ cv, item, built: null });
    io.observe(cv);
  }
  const t0 = performance.now(); let last = 0;
  const loop = (now) => {
    if (S.view !== 'motion') return;
    ML.raf = requestAnimationFrame(loop);
    if (now - last < 40) return; last = now;
    for (const c of ML.cards) {
      if (!ML.seen.has(c.cv)) continue;
      try {
        c.built = c.built || mlPlan(c.item);
        const [a, b] = c.built.range, T = a + (((now - t0) / 1000) % (b - a + 0.8));
        drawFrame(c.cv.getContext('2d'), c.built.plan, Math.min(T, b), 180 / 1080);
      } catch (e) { c.cv.title = e.message; }
    }
  };
  ML.raf = requestAnimationFrame(loop);
}

/** Puts a library item on pages. Line-level choices (a line's own effect) are left as they are. */
function mlApply(item, pages) {
  for (const p of pages) {
    if (item.kind === 'style') applyMotionStyle(p, item.id);
    if (item.kind === 'text') p.fx = item.id;
    if (item.kind === 'hold') p.fxHold = item.id;
    if (item.kind === 'exit') p.fxOut = item.id;
    if (item.kind === 'pic') p.picFx = item.id;
    if (item.kind === 'loop') p.picLoop = item.id;
    if (item.kind === 'material') p.elements.filter((e) => e.type === 'text' && ['names', 'heading', 'venue', 'arabic'].includes(e.role)).forEach((e) => (e.material = item.id));
    if (item.kind === 'treatment') applyTreatment(p, item.id);
    if (item.kind === 'particle') { p.particles = (p.particles || []).filter((x) => x.kind !== item.id); p.particles.push({ kind: item.id }); if (p.particles.length > 3) p.particles.shift(); }
    if (item.kind === 'atmos') { p.atmos = (p.atmos || []).filter((x) => x.kind !== item.id); p.atmos.push({ kind: item.id, intensity: 1 }); }
    if (item.kind === 'camera') p.camera = { ...(p.camera || {}), preset: { id: item.id, intensity: 1 } };
    if (item.kind === 'transition') p.transition = { id: item.id, dur: 1.2 };
    if (item.kind === 'preset') applyPreset(p, item.id);
    if (item.kind === 'object') {
      p.objects = p.objects || [];
      if (!p.objects.some((o) => o.id === item.id)) { if (p.objects.length >= 3) p.objects.shift(); p.objects.push({ id: item.id, amount: 'medium' }); }
    }
    p.motionAuto = false;
  }
  S.dirty = true;
}
