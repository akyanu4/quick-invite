// ───────────────────────────── Effects Factory, phase 6: the effects panel in the Motion tab ─────────────────────────────
// Simple: pick a complete look (preset), set how strong it is and how long the change to the next page takes.
// Advanced: every particle system, light effect, camera move and transition with all its controls.
// Everything edits the page's own fields (particles, atmos, camera.preset, transition), so the editor, the
// preview, the share video and the HD worker draw the same thing.

const FXUI = { mode: (() => { try { return localStorage.getItem('qi-fx-mode') || 'simple'; } catch { return 'simple'; } })(), tag: '' };
const PRESET_TAGS = [['', 'All'], ['royal', 'Royal'], ['classic', 'Classic'], ['modern', 'Modern'], ['romantic', 'Romantic'], ['festive', 'Festive'], ['vintage', 'Vintage']]; // moods inside a look
const AREAS = { all: ['Whole page', [0, 0, 1, 1]], top: ['Top', [0, 0, 1, 0.35]], bottom: ['Bottom', [0, 0.65, 1, 1]], sides: ['Sides', [0, 0, 1, 1]], centre: ['Around the words', [0.15, 0.25, 0.85, 0.75]] };

function fxRange(label, min, max, step, val, fmt, on) {
  const r = h(`<label class="field fx-r"><span>${esc(label)} <small></small></span><input type="range" min="${min}" max="${max}" step="${step}"></label>`);
  const inp = $('input', r), sm = $('small', r);
  inp.value = val; sm.textContent = fmt(+val);
  inp.oninput = () => { sm.textContent = fmt(+inp.value); on(+inp.value, false); };
  inp.onchange = () => on(+inp.value, true);
  return r;
}

/** Plays the page's last seconds and the change into the next page in a small canvas. */
function fxPlayTransition(cv, s) {
  const i = S.pages.indexOf(s), next = S.pages[i + 1] || makeScene(s.event || 'wedding', s.template === 'walima_champagne' ? 'royal_nizami' : 'walima_champagne', s.format);
  const plan = buildProjectPlan([s, next], 'reveal', 1), sc = plan.scenes[0], k = cv.width / FORMATS[s.format].W;
  const a = Math.max(0, sc.dur - transitionDur(sc.sub, false) - 1.2), b = Math.min(plan.total, sc.dur + 1.5), t0 = performance.now();
  cancelAnimationFrame(E.fxPrev || 0);
  const step = () => { if (!cv.isConnected) return; const T = Math.min(b, a + (performance.now() - t0) / 1000); nudgeVideos(videoTargets(plan, T)); drawFrame(cv.getContext('2d'), plan, T, k); if (T < b) E.fxPrev = requestAnimationFrame(step); };
  step();
}

function effectsPanel(body, s, refresh, renderTab) {
  const changed = (redraw = true) => { s.motionAuto = false; refresh(); if (redraw) renderTab(); };
  body.appendChild(h(`<h3>Effects</h3>`));
  const mode = h(`<div class="seg" style="margin-bottom:8px"><button data-m="simple">Simple</button><button data-m="advanced">Advanced</button></div>`);
  $$('button', mode).forEach((b) => { b.classList.toggle('on', b.dataset.m === FXUI.mode); b.onclick = () => { FXUI.mode = b.dataset.m; try { localStorage.setItem('qi-fx-mode', FXUI.mode); } catch {} renderTab(); }; });
  body.appendChild(mode);
  const trBtn = h(`<button class="btn block">${icon('play', 16)}Play the change to the next page</button>`);
  trBtn.onclick = () => { const cv = $('.fx-prev canvas', body); if (cv) { fxPlayTransition(cv, s); cv.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } };

  if (FXUI.mode === 'simple') {
    body.appendChild(h(`<p class="note">A look sets the lettering, particles, light, camera and the change to the next page together. Your words don't change.</p>`));
    // describe it in your own words (rule-based: the same words always give the same look)
    const ds = h(`<div class="fx-describe"><input type="text" placeholder="Describe the look, e.g. royal night with fireflies, slow" maxlength="160"><button class="btn primary">${icon('wand', 16)}Make it</button></div>`);
    const inp = $('input', ds); inp.value = FXUI.described || '';
    const go = (all) => { const plan = composeLook(inp.value); FXUI.described = inp.value; FXUI.why = plan.why; for (const pg of all ? S.pages : [s]) applyComposed(pg, plan); changed(); };
    $('button', ds).onclick = () => go(false); inp.onkeydown = (e) => { if (e.key === 'Enter') go(false); };
    body.appendChild(ds);
    if (FXUI.why && s.preset?.described) {
      body.appendChild(h(`<p class="note fx-why">${esc(FXUI.why)}</p>`));
      if (S.pages.length > 1) { const all = h(`<button class="btn block">Use this look on every page</button>`); all.onclick = () => { go(true); toast('Look set on every page.'); }; body.appendChild(all); }
    }
    body.appendChild(lookChips(FXUI.look || '', (k) => { FXUI.look = k; FXUI.tag = ''; renderTab(); }));
    const g = h(`<div class="ms-grid fx-presets"></div>`), cur = s.preset?.id;
    for (const [id, pr] of Object.entries(PRESETS)) {
      if (FXUI.look && PRESET_LOOK[pr.tags] !== FXUI.look) continue;
      const b = h(`<button class="${cur === id ? 'on' : ''}"><b>${esc(pr.name)}</b>${lookBadge(PRESET_LOOK[pr.tags])}${esc(TRANSITIONS[pr.transition].name)} · ${esc(CAMERA_PRESETS[pr.camera].name.toLowerCase())}</button>`);
      b.onclick = () => { applyPreset(s, id, { intensity: s.preset?.intensity ?? 1, duration: s.preset?.duration ?? 1.2 }); changed(); };
      g.appendChild(b);
    }
    body.appendChild(g);
    // studio only: this page's particles, light, camera move, transition, motion style and typography as a new preset
    if (adminToken()) {
      const save = h(`<button class="btn ghost block">${icon('plus', 16)}Save this page's look as a preset</button>`);
      save.onclick = async () => {
        const name = (prompt('Name for the preset:', '') || '').trim(); if (!name) return;
        const recipe = { name, kind: 'preset', parts: (s.particles || []).map((x) => [x.kind, x.count]), atmos: (s.atmos || []).map((x) => [x.kind, x.intensity ?? 1]),
          camera: s.camera?.preset?.id || 'drift', transition: s.transition?.id || 'premium_fade', style: s.motionStyle || null, treatment: s.treatment || null };
        try {
          const r = await fetch('/api/admin?op=fx-save', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + adminToken() }, body: JSON.stringify({ recipe }) });
          const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Could not save.');
          registerFx({ [j.id]: j.recipe }); toast('Saved as a draft preset. Publish it in the Playground → Effect designer to offer it to everyone.'); renderTab();
        } catch (e) { toast(e.message, 'bad'); }
      };
      body.appendChild(save);
    }
    if (cur) {
      const again = (I, D) => applyPreset(s, cur, { intensity: I, duration: D });
      body.appendChild(fxRange('Intensity', 0.3, 1.6, 0.05, s.preset.intensity ?? 1, (v) => (v < 0.7 ? 'subtle' : v < 1.2 ? 'balanced' : 'rich') + ` (${Math.round(v * 100)}%)`, (v, end) => { again(v, s.preset.duration ?? 1.2); changed(end); }));
      body.appendChild(fxRange('Change to the next page', 0.4, 3, 0.1, s.preset.duration ?? 1.2, (v) => v.toFixed(1) + ' s', (v, end) => { again(s.preset.intensity ?? 1, v); changed(end); }));
      body.appendChild(trBtn);
      const off = h(`<button class="btn ghost block">Remove this look</button>`);
      off.onclick = () => { delete s.preset; s.particles = []; s.atmos = []; if (s.camera) delete s.camera.preset; delete s.transition; changed(); };
      body.appendChild(off);
      if (S.pages.length > 1) {
        const all = h(`<button class="btn block">Use “${esc(PRESETS[cur].name)}” on every page</button>`);
        all.onclick = () => { for (const pg of S.pages) applyPreset(pg, cur, { intensity: s.preset.intensity, duration: s.preset.duration }); changed(); toast('Look set on every page.'); };
        body.appendChild(all);
      }
    }
    return;
  }

  // ── advanced ──
  // particles
  s.particles = Array.isArray(s.particles) ? s.particles : [];
  body.appendChild(h(`<h4 class="fx-h">Particles <small>up to 4 on a page</small></h4>`));
  s.particles.forEach((p, i) => {
    const d = PARTICLE_KINDS[p.kind] || PARTICLE_KINDS.gold_dust, v = (k, def) => p[k] ?? def;
    const card = h(`<details class="fx-card" ${i === s.particles.length - 1 ? 'open' : ''}><summary><b>${esc(d.name)}</b><button class="x" title="Remove">✕</button></summary><div class="fx-body"></div></details>`);
    $('.x', card).onclick = (e) => { e.preventDefault(); s.particles.splice(i, 1); changed(); };
    const fb = $('.fx-body', card), set = (k) => (val, end) => { p[k] = val; changed(end); };
    const kind = h(`<label class="field"><span>Kind</span><select>${Object.entries(PARTICLE_KINDS).map(([k, x]) => `<option value="${k}" ${k === p.kind ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`);
    $('select', kind).onchange = (e) => { s.particles[i] = { kind: e.target.value, layer: p.layer, start: p.start, end: p.end }; changed(); };
    fb.appendChild(kind);
    const seg = (label, key, opts, def) => { const r = h(`<div class="field"><span>${label}</span><div class="seg">${opts.map(([a, n]) => `<button data-a="${a}" class="${String(p[key] ?? def) === a ? 'on' : ''}">${n}</button>`).join('')}</div></div>`); $$('button', r).forEach((b) => (b.onclick = () => { p[key] = b.dataset.a === 'true' ? true : b.dataset.a === 'false' ? false : b.dataset.a; changed(); })); fb.appendChild(r); };
    seg('Where', 'layer', [['under', 'Behind the words'], ['over', 'In front']], 'under');
    const area = Object.entries(AREAS).find(([, a]) => JSON.stringify(a[1]) === JSON.stringify(p.area || [0, 0, 1, 1]))?.[0] || 'all';
    const ar = h(`<label class="field"><span>Emission area</span><select>${Object.entries(AREAS).map(([k, a]) => `<option value="${k}" ${k === area ? 'selected' : ''}>${a[0]}</option>`).join('')}</select></label>`);
    $('select', ar).onchange = (e) => { p.area = AREAS[e.target.value][1]; changed(); }; fb.appendChild(ar);
    const two = h(`<div class="two"></div>`); fb.appendChild(two);
    const add = (el) => two.appendChild(el);
    add(fxRange('Count', 1, 400, 1, v('count', d.count), (x) => String(x), set('count')));
    add(fxRange('Opacity', 0.05, 1, 0.05, v('opacity', 1), (x) => Math.round(x * 100) + '%', set('opacity')));
    add(fxRange('Speed', 0, 300, 1, v('speed', d.speed), (x) => x + ' px/s', set('speed')));
    add(fxRange('Direction', -180, 180, 5, v('dir', d.dir), (x) => (x === 90 ? 'down' : x === -90 ? 'up' : x + '°'), set('dir')));
    add(fxRange('Smallest', 1, 200, 1, (p.size || d.size)[0], (x) => x + ' px', (x, end) => { p.size = [x, Math.max(x, (p.size || d.size)[1])]; changed(end); }));
    add(fxRange('Largest', 1, 200, 1, (p.size || d.size)[1], (x) => x + ' px', (x, end) => { p.size = [Math.min(x, (p.size || d.size)[0]), x]; changed(end); }));
    add(fxRange('Gravity', -60, 60, 1, v('gravity', d.gravity || 0), (x) => String(x), set('gravity')));
    add(fxRange('Wind', -60, 60, 1, v('wind', d.wind || 0), (x) => String(x), set('wind')));
    add(fxRange('Turbulence', 0, 80, 1, v('turbulence', d.turbulence || 0), (x) => String(x), set('turbulence')));
    add(fxRange('Rotation', 0, 6, 0.1, v('spin', d.spin || 0), (x) => x.toFixed(1), set('spin')));
    add(fxRange('Depth', 0, 1.5, 0.05, v('depth', d.depth || 0), (x) => (x ? x.toFixed(2) : 'flat'), set('depth')));
    add(fxRange('Lifetime', 0.5, 30, 0.5, v('life', d.life), (x) => x + ' s', set('life')));
    add(fxRange('Starts at', 0, 20, 0.1, v('start', 0), (x) => x.toFixed(1) + ' s', set('start')));
    add(fxRange('Ends at', 0, 30, 0.5, v('end', 30), (x) => (x >= 30 ? 'page end' : x.toFixed(1) + ' s'), (x, end) => { p.end = x >= 30 ? null : x; changed(end); }));
    seg('Glow', 'glow', [['true', 'On'], ['false', 'Off']], String(!!d.glow));
    body.appendChild(card);
  });
  if (s.particles.length < 4) {
    const addp = h(`<label class="field"><span>Add particles</span><select><option value="">Choose…</option>${Object.entries(PARTICLE_KINDS).map(([k, x]) => `<option value="${k}">${esc(x.name)}</option>`).join('')}</select></label>`);
    $('select', addp).onchange = (e) => { if (e.target.value) { s.particles.push({ kind: e.target.value }); changed(); } };
    body.appendChild(addp);
  }
  const q = h(`<div class="field"><span>Preview quality <small>(the HD video always uses high)</small></span><div class="seg">${['low', 'medium', 'high'].map((a) => `<button data-a="${a}" class="${PARTICLE_QUALITY.level === a ? 'on' : ''}">${a[0].toUpperCase() + a.slice(1)}</button>`).join('')}</div></div>`);
  $$('button', q).forEach((b) => (b.onclick = () => { PARTICLE_QUALITY.level = b.dataset.a; changed(); }));
  body.appendChild(q);

  // light and air
  s.atmos = Array.isArray(s.atmos) ? s.atmos : [];
  body.appendChild(h(`<h4 class="fx-h">Light and air</h4>`));
  const ag = h(`<div class="fx-grid"></div>`);
  for (const [id, a] of Object.entries(ATMOS)) {
    const on = s.atmos.find((x) => x.kind === id);
    const b = h(`<button class="${on ? 'on' : ''}">${esc(a.name)}</button>`);
    b.onclick = () => { s.atmos = on ? s.atmos.filter((x) => x !== on) : [...s.atmos, { kind: id, intensity: 1 }].slice(-6); changed(); };
    ag.appendChild(b);
  }
  body.appendChild(ag);
  for (const a of s.atmos) body.appendChild(fxRange(ATMOS[a.kind]?.name || a.kind, 0.1, 1.6, 0.05, a.intensity ?? 1, (x) => Math.round(x * 100) + '%', (x, end) => { a.intensity = x; changed(end); }));

  // camera
  body.appendChild(h(`<h4 class="fx-h">Camera</h4>`));
  const cp = s.camera?.preset;
  const cam = h(`<label class="field"><span>Movement</span><select><option value="">Still (or keys from the Timeline)</option>${Object.entries(CAMERA_PRESETS).map(([k, x]) => `<option value="${k}" ${cp?.id === k ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`);
  $('select', cam).onchange = (e) => { s.camera = s.camera || {}; if (e.target.value) s.camera.preset = { id: e.target.value, intensity: cp?.intensity ?? 1 }; else delete s.camera.preset; changed(); };
  body.appendChild(cam);
  if (cp) body.appendChild(fxRange('Camera intensity', 0.2, 2, 0.05, cp.intensity ?? 1, (x) => Math.round(x * 100) + '%', (x, end) => { cp.intensity = x; changed(end); }));
  if (s.camera?.keys) body.appendChild(h(`<p class="note">This page also has camera keys in the Timeline; both are used together.</p>`));

  // transition
  body.appendChild(h(`<h4 class="fx-h">Change to the next page</h4>`));
  const tr = s.transition;
  const ts = h(`<label class="field"><span>Transition</span><select><option value="">Automatic (dissolve when the picture changes)</option>${Object.entries(TRANSITIONS).map(([k, x]) => `<option value="${k}" ${tr?.id === k ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`);
  $('select', ts).onchange = (e) => { if (e.target.value) s.transition = { id: e.target.value, dur: tr?.dur ?? 1.2 }; else delete s.transition; changed(); };
  body.appendChild(ts);
  if (tr) { body.appendChild(fxRange('Duration', 0.4, 3, 0.1, tr.dur ?? 1.2, (x) => x.toFixed(1) + ' s', (x, end) => { tr.dur = x; changed(end); })); body.appendChild(trBtn); }
  if (S.pages.indexOf(s) === S.pages.length - 1 && tr) body.appendChild(h(`<p class="note">This is the last page, so its transition plays only if pages are added after it.</p>`));
}
