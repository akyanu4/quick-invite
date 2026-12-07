// ───────────────────────────── Composition generator (Effects Playground) ─────────────────────────────
// Builds compositions automatically from reusable parts instead of by hand:
//   background (a design in one of its colour variants) × typography set × entrance style × particles × light ×
//   camera move × transition.
// Only parts that suit the chosen look are combined (12s-looks). Every composition is checked like a customer design
// (layout, overlaps, contrast against the real pixels, reading time); one that still fails after the automatic fixes
// is rejected with its reason, never saved. Rule-based and repeatable: the same choices and number give the same
// compositions. No paid AI.

const GEN_EVENTS = ['wedding', 'nikah', 'walima', 'engagement', 'mehndi', 'reception'];
const GEN = { kind: 'story', len: 'short', look: '', ev: 'wedding', n: 12, seed: 1, result: '' }; // the generator's choices survive the page redraw

/** The parts the generator can use for a look and occasion. */
function genParts(look, event) {
  const fits = (kind, id) => lookMatch(itemLook({ kind, id }), look);
  const bgs = [];
  for (const t of TEMPLATES) {
    if (!isLive(t) || isStory(t.id) || t.film || !tplFormats(t).includes('story')) continue;
    if (event && !t.events.includes(event)) continue;
    if (look && templateLook(t) !== look) continue;
    const n = Math.max(1, (t.variants || []).length);
    for (let v = 0; v < n; v++) bgs.push({ tpl: t.id, variant: v, name: t.name + (t.variants?.[v]?.name ? ` · ${t.variants[v].name}` : '') });
  }
  return {
    bgs,
    treatments: Object.keys(TREATMENTS).filter((id) => fits('treatment', id)),
    styles: Object.keys(MOTION_STYLES).filter((id) => fits('style', id)),
    particles: Object.keys(PARTICLE_KINDS).filter((id) => fits('particle', id)),
    atmos: Object.keys(ATMOS).filter((id) => !ATMOS[id].over || id === 'flare'),
    cameras: Object.keys(CAMERA_PRESETS),
    transitions: Object.keys(TRANSITIONS).filter((id) => fits('transition', id)),
  };
}
// pale metals (silver, crystal, pearl) wash out on a light card: there only warm materials, or the design's own lettering
const PALE_TREATMENTS = ['midnight_silver', 'crystal_modern', 'pearl_elegance'];
function bgIsLight(b) { try { const p = paletteOf(tplById(b.tpl), b.variant); return relLum(hexToRgb(p.bg || '#ffffff')) > 0.5; } catch { return false; } }
const genCount = (p) => p.bgs.length * Math.max(1, p.treatments.length) * Math.max(1, p.styles.length) * Math.max(1, p.particles.length) * Math.max(1, p.cameras.length) * Math.max(1, p.transitions.length);

/** n recipes, spread over the parts so neighbours differ (each dimension steps through its own list). */
function genRecipes(parts, n, seed = 1) {
  const R = rng(seed * 7919 + 17), pick = (l, i, k) => l[(Math.floor(R() * l.length) + i * k) % l.length];
  // designs take turns (a design with three colour variants must not crowd out the others); the variant is picked inside
  const designs = [...new Set(parts.bgs.map((b) => b.tpl))], off = Math.floor(R() * designs.length);
  const out = [], seen = new Set();
  for (let i = 0, tries = 0; out.length < n && tries < n * 20; i++, tries++) {
    const tid = designs[(off + i) % designs.length], vs = parts.bgs.filter((b) => b.tpl === tid);
    const r = {
      bg: vs[Math.floor(R() * vs.length)],
      treatment: null,
      style: pick(parts.styles, i, 3),
      particles: [pick(parts.particles, i, 5)],
      atmos: [pick(parts.atmos, i, 2)],
      camera: pick(parts.cameras, i, 4),
      transition: pick(parts.transitions, i, 7),
      intensity: [0.8, 1, 1.2][i % 3],
    };
    const tr = bgIsLight(r.bg) ? parts.treatments.filter((t) => !PALE_TREATMENTS.includes(t)) : parts.treatments;
    r.treatment = tr.length && R() < 0.85 ? pick(tr, i, 1) : null; // sometimes the design's own lettering
    if (R() < 0.35 && parts.particles.length > 1) { const p2 = pick(parts.particles, i + 1, 3); if (p2 !== r.particles[0]) r.particles.push(p2); }
    const key = [r.bg.tpl, r.bg.variant, r.treatment, r.style, r.particles.join('+'), r.camera, r.transition].join('|');
    if (seen.has(key)) continue;
    seen.add(key); out.push(r);
  }
  return out;
}

/** Builds and checks one composition. Returns { page, name, description, score } or { rejected: reason }.
 *  Two checks: the layout check (overlaps, sizes, colours) and the rendered-pixel check used before every HD video,
 *  which sees letter materials and particles as drawn; a faint material goes back to the design's colour first. */
async function genBuild(r, event, pre = null) {
  const s = pre || makeScene(event, r.bg.tpl, 'story'); s.variant = r.bg.variant;
  const rejected = (msg) => ({ rejected: msg, page: s }); // the page goes back too: a customer's own details are never refused
  applyMotionStyle(s, r.style);
  if (r.treatment) applyTreatment(s, r.treatment);
  s.particles = r.particles.map((kind) => ({ kind, count: Math.round(PARTICLE_KINDS[kind].count * r.intensity), opacity: Math.min(1, 0.6 + 0.4 * r.intensity) }));
  s.atmos = r.atmos.map((kind) => ({ kind, intensity: Math.min(1.4, 0.8 * r.intensity) }));
  s.camera = { preset: { id: r.camera, intensity: r.intensity } };
  s.transition = { id: r.transition, dur: 1.2 };
  s.objects = []; // particles and light take over from the old page animations
  // the customer design checks: layout, overlaps, contrast; automatic fixes first
  autoFix(s);
  let v = validateScene(s);
  if (v.issues.some((i) => i.sev === 'critical' && /faint|hardly|contrast/i.test(i.msg)) && r.treatment) {
    for (const el of s.elements) if (el.type === 'text') { el.material = null; } // a letter material must never cost readability
    autoFix(s); v = validateScene(s);
  }
  // judged on real problems; whether a web font has finished loading depends on the browser, not the composition
  const real = v.issues.filter((i) => !/font/i.test(i.msg));
  const crit = real.filter((i) => i.sev === 'critical');
  if (crit.length) return rejected(crit[0].msg);
  const warns = real.filter((i) => i.sev === 'warn');
  if (warns.length > 2) return rejected(`${warns.length} layout warnings, e.g. ${warns[0].msg}`);
  const plan = buildProjectPlan([s], 'reveal', 1), chk = checkPlan(plan);
  const late = (chk.scenes[0]?.warn || []).find((m) => /reading time/i.test(m));
  if (late) return rejected(late);
  // the rendered-pixel check (as before an HD render): words readable over the real picture, particles and materials included
  await loadSceneImages(s);
  const ins = await inspectAndFix(() => buildProjectPlan([s], 'reveal', 1));
  const bad = ins.seen.find((x) => x.level === 'critical');
  if (bad) return rejected(`${bad.name || 'a line'}: ${bad.msg}`);
  if (ins.fixed.length) v = validateScene(s);
  // if every letter material went back to the design's colour, the name and description say so
  const treat = r.treatment && s.elements.some((e) => e.type === 'text' && e.material) ? r.treatment : null;
  if (r.treatment && !treat) s.treatment = null;
  const nm = (o, id) => (o[id]?.name || id);
  const name = `${r.bg.name} · ${treat ? nm(TREATMENTS, treat) : nm(MOTION_STYLES, r.style)}`;
  const description = [
    `Background: ${r.bg.name}`, treat ? `Typography: ${nm(TREATMENTS, treat)}` : r.treatment ? `Typography: the design's own (${nm(TREATMENTS, r.treatment)} was too faint here)` : `Typography: the design's own`, `Entrances: ${nm(MOTION_STYLES, r.style)}`,
    `Particles: ${r.particles.map((k) => nm(PARTICLE_KINDS, k)).join(' + ')}`, `Light: ${r.atmos.map((k) => nm(ATMOS, k)).join(', ')}`,
    `Camera: ${nm(CAMERA_PRESETS, r.camera)}`, `Transition: ${nm(TRANSITIONS, r.transition)}`, `Strength ${Math.round(r.intensity * 100)}%`, `Checked: ${warns.length ? warns.length + ' small layout warning' + (warns.length > 1 ? 's' : '') : 'no layout problems'}, readable over the picture`,
  ].filter(Boolean).join(' · ');
  return { page: s, name, description, score: v.score };
}

/** The generator panel on the Playground page. */
function genPanel(box) {
  const det = h(`<details class="pg-new pg-gen" open><summary><b>${icon('wand', 16)} Generate compositions automatically</b></summary>
    <p class="muted">The engine combines backgrounds, typography, entrances, particles, light, camera moves and transitions that suit the look you choose, checks each one like a customer design, and saves the good ones as drafts. Same choices, same results.</p>
    <div class="pg-form">
      <label class="field"><span>Make</span><select id="gen-kind"><option value="story">Cinematic stories (several scenes)</option><option value="card">Single cards</option></select></label>
      <label class="field" id="gen-len-f"><span>Story length</span><select id="gen-len"><option value="short">Short: 5 key scenes (about 55 s)</option><option value="full">Full story (all scenes)</option></select></label>
      <label class="field"><span>Look</span><select id="gen-look"><option value="">Mixed</option>${LOOKS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
      <label class="field"><span>Occasion</span><select id="gen-ev">${GEN_EVENTS.map((e) => `<option value="${e}">${esc(EVENTS.find((x) => x.id === e)?.label || e)}</option>`).join('')}</select></label>
      <label class="field"><span>How many</span><select id="gen-n"><option>6</option><option selected>12</option><option>24</option></select></label>
      <label class="field"><span>Batch</span><input id="gen-seed" type="number" min="1" max="999" value="1" title="Another batch number gives other combinations"></label>
      <button class="btn primary" id="gen-go">${icon('wand', 16)}Generate</button>
    </div>
    <p class="note" id="gen-count"></p><div id="gen-out"></div></details>`);
  box.prepend(det);
  const count = () => {
    const look = $('#gen-look').value, ev = $('#gen-ev').value;
    $('#gen-len-f').hidden = $('#gen-kind').value !== 'story';
    if ($('#gen-kind').value === 'story') {
      const ps = (look ? [look] : LOOKS.map((l) => l[0])).map((k) => genStoryParts(k, ev)), n = ps.reduce((a, p) => a + p.stories.length, 0);
      $('#gen-count').textContent = `Possible stories for this choice: ${ps.reduce((a, p) => a + genStoryCount(p), 0).toLocaleString()} (${n} story sequences with painted video scenes, each with its own typography, particles, light, camera moves and transitions).`;
      return;
    }
    const parts = look ? genParts(look, ev) : null;
    const all = look ? genCount(parts) : LOOKS.reduce((a, [k]) => a + genCount(genParts(k, ev)), 0);
    const p = parts || genParts('', ev);
    $('#gen-count').textContent = `Possible combinations for this choice: ${all.toLocaleString()} (${p.bgs.length} backgrounds, ${p.treatments.length} typography sets, ${p.styles.length} entrance styles, ${p.particles.length} particle kinds, ${p.cameras.length} camera moves, ${p.transitions.length} transitions).`;
  };
  $('#gen-kind').value = GEN.kind; $('#gen-len').value = GEN.len;
  $('#gen-look').value = GEN.look; $('#gen-ev').value = GEN.ev; $('#gen-n').value = String(GEN.n); $('#gen-seed').value = GEN.seed;
  if (GEN.result) $('#gen-out').innerHTML = GEN.result;
  $('#gen-look').onchange = count; $('#gen-ev').onchange = count; $('#gen-kind').onchange = count; count();
  $('#gen-go').onclick = async (e) => {
    const btn = e.currentTarget, look = $('#gen-look').value, ev = $('#gen-ev').value, n = +$('#gen-n').value, seed = +$('#gen-seed').value || 1;
    const kind = $('#gen-kind').value, len = $('#gen-len').value;
    Object.assign(GEN, { kind, len, look, ev, n, seed: seed + 1, result: '' }); // next time: the next batch, so Generate again makes new ones
    const out = $('#gen-out'); btn.disabled = true;
    const looks = look ? [look] : LOOKS.map((l) => l[0]);
    let made = 0; const rejected = [];
    try {
      out.innerHTML = '<p class="muted">Loading fonts…</p>'; await loadFonts().catch(() => {});
      if (kind === 'story') {
        const want = Math.min(n, 12);
        const per = looks.map((lk) => ({ lk, recipes: genStoryRecipes(genStoryParts(lk, ev), want * 2, seed) }));
        for (let i = 0; made < want && per.some((p) => p.recipes.length); i++) {
          const p = per[i % per.length], r = p.recipes.shift(); if (!r) continue;
          out.innerHTML = `<p class="muted">Building and checking story ${made + rejected.length + 1} (each scene is checked over its moving picture)… ${made} saved, ${rejected.length} rejected</p>`;
          await new Promise((res) => setTimeout(res, 0));
          const g = await genStoryBuild(r, len === 'short');
          if (g.rejected) { rejected.push(`${r.name}: ${g.rejected}`); continue; }
          let thumb = null; try { thumb = renderToCanvas(g.pages[Math.min(2, g.pages.length - 1)], 200).toDataURL('image/jpeg', 0.7); } catch {}
          await pgCall('/api/admin?op=comp-save', { name: g.name, description: g.description, thumb, doc: { pages: g.pages.map(clean), mode: 'story', recipe: { kind: 'story', v: 1, event: ev, look: p.lk, short: len === 'short', seconds: Math.round(g.seconds), ...r } } });
          made++;
        }
      }
      for (const [li, lk] of (kind === 'story' ? [] : looks).entries()) {
        const parts = genParts(lk, ev); if (!parts.bgs.length) { rejected.push(`${lookName(lk)}: no ${lk} design for this occasion`); continue; }
        const want = Math.ceil(n / looks.length) + (li === 0 ? n - Math.ceil(n / looks.length) * looks.length : 0);
        const recipes = genRecipes(parts, Math.max(1, want) * 3, seed + li * 101); // extra recipes: some are rejected
        let got = 0;
        for (const r of recipes) {
          if (got >= want) break;
          out.innerHTML = `<p class="muted">Building and checking… ${made} saved, ${rejected.length} rejected</p>`;
          await new Promise((res) => setTimeout(res, 0));
          const g = await genBuild(r, ev);
          if (g.rejected) { rejected.push(`${r.bg.name}: ${g.rejected}`); continue; }
          let thumb = null; try { thumb = renderToCanvas(g.page, 200).toDataURL('image/jpeg', 0.7); } catch {}
          await pgCall('/api/admin?op=comp-save', { name: g.name, description: g.description, thumb, doc: { pages: [clean(g.page)], mode: 'reveal', recipe: { kind: 'card', v: 1, event: ev, look: lk, ...r } } });
          made++; got++;
        }
      }
      toast(`${made} ${kind === 'story' ? 'stories' : 'compositions'} made and saved as drafts.`);
      GEN.result = `<p><b>${made} saved as drafts.</b> ${rejected.length ? `${rejected.length} rejected by the checks:` : ''}</p>${rejected.length ? `<details><summary>Why they were rejected</summary><ul class="pg-rej">${rejected.slice(0, 40).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}<p class="note">Batch ${seed} done; Generate again makes batch ${seed + 1}.</p>`;
      PG.filter = 'draft'; await renderPlayground();
    } catch (err) { toast(err.message, 'bad'); out.innerHTML = ''; }
    finally { btn.disabled = false; }
  };
}

// ── cinematic stories ──
// A story's scene sequence and painted video footage (Bismillah, invitation, couple, groom, bride, events, save the
// date, dua, closing), given one cinematic treatment across all its scenes: a typography set, a particle family,
// light, a camera move per scene and transitions between scenes. The whole story is checked (reading time per scene,
// layout, words readable over the moving picture) before it is saved.
const STORY_CAMS = ['push_in', 'drift', 'dolly_in', 'parallax', 'rise', 'zoom_in', 'focus_pull'];
const SHORT_SCENES = ['bismillah', 'invite', 'couple', 'events', 'closing'];

function genStoryParts(look, event) {
  const fits = (kind, id) => lookMatch(itemLook({ kind, id }), look);
  const stories = TEMPLATES.filter((t) => isLive(t) && isStory(t.id) && (!look || templateLook(t) === look) && (!event || !t.events || t.events.includes(event)));
  return {
    stories,
    treatments: Object.keys(TREATMENTS).filter((id) => fits('treatment', id)),
    particles: Object.keys(PARTICLE_KINDS).filter((id) => fits('particle', id) && !['confetti', 'snow'].includes(id)),
    atmos: ['vignette', 'glow', 'haze', 'rays', 'dof'],
    transitions: Object.keys(TRANSITIONS).filter((id) => fits('transition', id) && !['flip3d', 'push'].includes(id)),
  };
}
const genStoryCount = (p) => p.stories.length * (p.treatments.length + 1) * p.particles.length * p.atmos.length * 21 /* camera sequences */ * p.transitions.length * Math.max(1, p.transitions.length - 1);

function genStoryRecipes(parts, n, seed = 1) {
  const R = rng(seed * 4099 + 29), pick = (l, i, k) => l[(Math.floor(R() * l.length) + i * k) % l.length];
  const off = Math.floor(R() * Math.max(1, parts.stories.length)), out = [], seen = new Set();
  for (let i = 0, tries = 0; out.length < n && tries < n * 20 && parts.stories.length; i++, tries++) {
    const story = parts.stories[(off + i) % parts.stories.length];
    const t1 = pick(parts.transitions, i, 3); let t2 = pick(parts.transitions, i + 1, 5); if (t2 === t1) t2 = parts.transitions[(parts.transitions.indexOf(t1) + 1) % parts.transitions.length];
    const c0 = Math.floor(R() * STORY_CAMS.length);
    const r = {
      story: story.id, name: story.name,
      treatment: R() < 0.75 && parts.treatments.length ? pick(parts.treatments, i, 1) : null,
      particles: [pick(parts.particles, i, 5)], atmos: [pick(parts.atmos, i, 2)],
      cams: [STORY_CAMS[c0], STORY_CAMS[(c0 + 2) % STORY_CAMS.length], STORY_CAMS[(c0 + 4) % STORY_CAMS.length]],
      transitions: [t1, t2], intensity: [0.8, 1, 1.15][i % 3],
    };
    const key = [r.story, r.treatment, r.particles[0], r.cams[0], t1, t2].join('|');
    if (seen.has(key)) continue;
    seen.add(key); out.push(r);
  }
  return out;
}

/** Builds and checks one cinematic story. Returns { pages, name, description, seconds } or { rejected }. */
async function genStoryBuild(r, short, details = null) {
  let pages = details ? storyPages(r.story, details.fields, details.events) : storyPages(r.story);
  // the short cut keeps one page per key scene; with real details every event on the card stays
  if (short) { const kept = new Set(); pages = pages.filter((p) => { const id = p.story?.id; if (!SHORT_SCENES.includes(id) || (kept.has(id) && !(details && id === 'events'))) return false; kept.add(id); return true; }); }
  if (pages.length < 2) return { rejected: 'too few scenes' };
  const rejected = (msg) => ({ rejected: msg, pages });
  const last = pages.length - 1;
  pages.forEach((p, i) => {
    if (r.treatment) applyTreatment(p, r.treatment);
    p.particles = r.particles.map((kind) => ({ kind, count: Math.round(PARTICLE_KINDS[kind].count * r.intensity * 0.8), opacity: Math.min(1, 0.55 + 0.4 * r.intensity) }));
    p.atmos = r.atmos.map((kind) => ({ kind, intensity: Math.min(1.2, 0.7 * r.intensity) }));
    p.camera = { ...(p.camera || {}), preset: { id: r.cams[i % r.cams.length], intensity: 0.7 * r.intensity } };
    if (i < last) p.transition = { id: r.transitions[i % r.transitions.length], dur: 1.1 }; else delete p.transition;
  });
  // layout per scene (font loading aside), then reading time for the whole story
  for (const p of pages) {
    const crit = validateScene(p).issues.find((x) => x.sev === 'critical' && !/font/i.test(x.msg));
    if (crit) return rejected(`${p.name}: ${crit.msg}`);
  }
  const build = () => buildProjectPlan(pages, 'story', 1);
  const late = checkPlan(build()).scenes.flatMap((s) => (s.warn || []).filter((m) => /reading time/i.test(m)).map((m) => `${s.name}: ${m}`))[0];
  if (late) return rejected(late);
  // words readable over the real moving picture, materials and particles drawn (the check used before HD videos)
  await Promise.all(pages.flatMap((p) => [loadSceneImages(p), prepareMedia(p)]));
  const ins = await inspectAndFix(build);
  const bad = ins.seen.find((x) => x.level === 'critical');
  if (bad) return rejected(/^Page \d/.test(bad.msg || '') ? bad.msg : `${bad.page || bad.name || 'a scene'}: ${bad.msg}`);
  const treat = r.treatment && pages.some((p) => p.elements.some((e) => e.type === 'text' && e.material)) ? r.treatment : null;
  const nm = (o, id) => o[id]?.name || id, seconds = build().total;
  const name = `${r.name} · ${treat ? nm(TREATMENTS, treat) : nm(PARTICLE_KINDS, r.particles[0])}${short ? ' · short' : ''}`;
  const description = [`Story: ${r.name}, ${pages.length} scenes, ${Math.round(seconds)} s`, treat ? `Typography: ${nm(TREATMENTS, treat)}` : r.treatment ? `Typography: the story's own (${nm(TREATMENTS, r.treatment)} was too faint here)` : `Typography: the story's own`,
    `Particles: ${r.particles.map((k) => nm(PARTICLE_KINDS, k)).join(' + ')}`, `Light: ${r.atmos.map((k) => nm(ATMOS, k)).join(', ')}`, `Camera: ${r.cams.map((k) => nm(CAMERA_PRESETS, k)).join(' → ')}`,
    `Transitions: ${r.transitions.map((k) => nm(TRANSITIONS, k)).join(' / ')}`, `Checked: reading time, layout and readability over the moving picture${ins.fixed.length ? ' (automatic fixes applied)' : ''}`].join(' · ');
  return { pages, name, description, seconds };
}

// ── recipes: a generated look rebuilt with someone's own details ──
// A recipe is what the generator combined (story or background, typography, entrances, particles, light, camera,
// transitions, strength). It is saved with each generated composition; a published look is its recipe, so a
// customer's card goes through exactly the same build and checks as the sample did.

/** Builds a recipe with a read or typed card. Returns { pages, mode, problems: [..] } (problems: what the checks
 *  found; the pages are still returned, so a customer is never refused because of their own wording). */
async function recipeBuild(rec, card) {
  await loadFonts().catch(() => {});
  if (rec.kind === 'story') {
    const g = await genStoryBuild(rec, rec.short, card ? storyFromCard(card) : null);
    if (!g.pages) throw new Error(g.rejected || 'This look could not be built.');
    return { pages: g.pages, mode: 'story', problems: g.rejected ? [g.rejected] : [], seconds: g.seconds ?? buildProjectPlan(g.pages, 'story', 1).total };
  }
  const fns = (card?.functions || []).filter((f) => Object.values(f).some((v) => String(v).trim()));
  const parts = card ? (fns.length ? fns : [{ name: '', date: '', time: '', venue: '', address: '' }]) : [null];
  const pages = [], problems = [];
  for (const [i, fn] of parts.entries()) {
    let pre = null;
    if (card) {
      pre = makeScene(fnEvent(card, fn), rec.bg.tpl, 'story');
      pre.elements = cardRows(card, fn, i, parts.length).map(([role, text, extra]) => (role === 'divider' ? newDecorEl('divider', true) : Object.assign(newTextEl(role, text), extra || {})));
      autoMotion(pre);
    }
    const g = await genBuild(rec, card ? fnEvent(card, fn) : rec.event, pre);
    pages.push(g.page);
    if (g.rejected) problems.push(parts.length > 1 ? `${fn?.name || 'Page ' + (i + 1)}: ${g.rejected}` : g.rejected);
  }
  return { pages, mode: pages.length > 1 ? 'story' : 'reveal', problems, seconds: buildProjectPlan(pages, pages.length > 1 ? 'story' : 'reveal', 1).total };
}

/** The recipe of a composition generated before recipes were saved, read back from its pages (every scene keeps its
 *  story or background, typography, motion style, particles, light, camera move and transition). Null when the pages
 *  were not made by the generator (made by hand: no camera preset or particles on every page). */
function recipeFromDoc(doc, description = '') {
  const pages = doc?.pages || [];
  if (!pages.length || !pages.every((p) => p.camera?.preset?.id && Array.isArray(p.particles) && p.particles.length)) return null;
  const p0 = pages[0], kinds = (list) => (list || []).map((x) => x.kind).filter(Boolean);
  if (p0.story && isStory(p0.template)) {
    const ids = pages.map((p) => p.story?.id), short = pages.length <= 6 && ids.every((id) => SHORT_SCENES.includes(id));
    const intensity = Math.round(((p0.camera.preset.intensity || 0.7) / 0.7) * 10) / 10;
    return { kind: 'story', v: 1, event: p0.event || 'wedding', look: tplById(p0.template) ? templateLook(tplById(p0.template)) : null, short, seconds: Math.round(buildProjectPlan(pages, 'story', 1).total),
      story: p0.template, name: tplById(p0.template)?.name || p0.template, treatment: p0.treatment || null, particles: kinds(p0.particles), atmos: kinds(p0.atmos),
      cams: pages.map((p) => p.camera.preset.id), transitions: pages.slice(0, -1).map((p) => p.transition?.id).filter(Boolean), intensity };
  }
  if (pages.length !== 1 || !p0.motionStyle || !p0.transition?.id) return null;
  const bgName = (/Background: ([^·]+·[^·]+?) ·/.exec(description) || [])[1]?.trim() || tplById(p0.template)?.name || p0.template;
  return { kind: 'card', v: 1, event: p0.event || 'wedding', look: tplById(p0.template) ? templateLook(tplById(p0.template)) : null, bg: { tpl: p0.template, variant: p0.variant || 0, name: bgName },
    treatment: p0.treatment || null, style: p0.motionStyle, particles: kinds(p0.particles), atmos: kinds(p0.atmos), camera: p0.camera.preset.id,
    transition: p0.transition.id, intensity: p0.camera.preset.intensity || 1 };
}
