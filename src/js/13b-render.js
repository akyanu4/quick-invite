// ───────────────────────────── render mode (HD video on the rendering PC) ─────────────────────────────
// Opened as index.html?render=1 by the render worker (headless Chrome). It draws the SAME plan with the SAME
// drawFrame as the editor preview, but one frame at a time on a fixed clock instead of recording in real time:
//   • fonts come from media/fonts (local OFL copies), never from Google Fonts
//   • every video background/decoration is paused and seeked to the exact frame time before drawing
//   • music is rendered offline to a WAV, so it is identical on every run
// The worker drives it through window.QI_RENDER (load → frame(i) … → audio()).

const RENDER = { on: /[?&]render=1(&|$)/.test(location.search), plan: null, cv: null, ctx: null, fps: 30, total: 0, music: 'pad', musicUrl: '' };

async function loadLocalFonts() {
  const list = await (await fetch('media/fonts/fonts.json')).json();
  const failed = [];
  await Promise.all(list.faces.map(async (f) => {
    try {
      const face = new FontFace(f.family, `url(media/fonts/${encodeURI(f.file)})`, f.unicodeRange ? { weight: f.weight, unicodeRange: f.unicodeRange } : { weight: f.weight });
      await face.load();
      document.fonts.add(face);
    } catch { failed.push(f.family); }
  }));
  return failed;
}

function waitImage(im) {
  return im.complete && im.naturalWidth ? Promise.resolve() : new Promise((res) => { im.addEventListener('load', res, { once: true }); im.addEventListener('error', res, { once: true }); setTimeout(res, 15000); });
}

/** Loads one invitation (all its pages) and prepares the plan. Returns its length and its check results. */
async function renderLoad(manifest) {
  if (!manifest || !Array.isArray(manifest.pages) || !manifest.pages.length) throw new Error('The manifest has no pages.');
  await STORIES.ready; // story designs are registered once their data has loaded
  const pages = manifest.pages.map((p) => ({ ...p, media: p.media || {}, assets: p.assets || {} }));
  for (const p of pages) if (!TEMPLATES.some((t) => t.id === p.template)) throw new Error(`Unknown template: ${p.template}`);
  RENDER.fps = clamp(+manifest.fps || 30, 1, 60);
  RENDER.music = manifest.music === 'none' || manifest.music === 'file' || MUSIC[manifest.music] ? manifest.music : 'pad';
  RENDER.musicUrl = typeof manifest.musicUrl === 'string' ? manifest.musicUrl : '';
  RENDER.musicOpts = { start: +manifest.musicStart || 0, vol: +manifest.musicVol || 1 };
  registerFx(manifest.effects); // data-defined effects this invitation uses: drawn from its own copy

  const fontFailures = await loadLocalFonts();
  await loadFonts();
  S.pages = tidyStoryPages(pages); S.page = 0; S.scene = pages[0];

  // everything a frame can draw must be loaded before frame 0
  const arts = [...new Set(pages.map((p) => tplById(p.template).art).filter(Boolean))];
  await Promise.all(arts.map((a) => waitImage(artImage(a))));
  await Promise.all(pages.map((p) => loadSceneImages(p)));
  for (const p of pages) await prepareMedia(p);
  await Promise.all(pages.flatMap((p) => Object.values(p.media).filter((m) => m.kind === 'video').map((m) => captureFrames(m.src, frameKey(m), m.from ?? null, m.until ?? null))));
  for (const v of MEDIA.videos.values()) { v.loop = false; v.autoplay = false; v.pause(); }
  bgCache.clear();
  // a page whose words can't fit at a readable size continues on a second page (fonts and pictures are ready now)
  { const split = splitFullPages(pages); if (split.length !== pages.length) { pages.splice(0, pages.length, ...split); S.pages = pages; S.scene = pages[0]; } }

  // the order's own shop card (logo, name, phone), or ours for older orders
  const card = manifest.endCard && typeof manifest.endCard === 'object' ? { ...manifest.endCard, lead: manifest.endCard.lead || SHOP.lead } : { logo: SHOP.logo, w: 887, h: 632, lead: SHOP.lead };
  if (manifest.endCard !== false && card.logo) await imageReady(card.logo);
  let plan = withEndCard(buildProjectPlan(pages, manifest.mode === 'reveal' ? 'reveal' : 'story', clamp(+manifest.pace || 1, 0.6, 1.6)), manifest.endCard !== false, card);
  await syncVideos(videoTargets(plan, 0), true);
  const check = checkPlan(plan);
  const { W, H } = FORMATS[plan.format];
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.id = 'render-canvas';
  document.body.replaceChildren(cv);
  Object.assign(RENDER, { plan, cv, ctx: cv.getContext('2d'), total: plan.total });
  let seen = [], fixedPages = [];
  if (manifest.inspect !== false) { // the rendered frames themselves; fixable pages are fixed here too
    const build = () => withEndCard(buildProjectPlan(pages, manifest.mode === 'reveal' ? 'reveal' : 'story', clamp(+manifest.pace || 1, 0.6, 1.6)), manifest.endCard !== false, card);
    const r = await inspectAndFix(build);
    if (r.fixed.length) { plan = r.plan; Object.assign(RENDER, { plan, total: plan.total }); await syncVideos(videoTargets(plan, 0), true); }
    seen = r.seen; fixedPages = r.fixed.map((p) => pages.indexOf(p) + 1);
  }
  const critical = [...check.scenes.flatMap((s) => s.critical.map((m) => `${s.name}: ${m}`)), ...seen.filter((r) => r.level === 'critical').map((r) => r.msg)];
  return {
    width: W, height: H, fps: RENDER.fps, seconds: plan.total, frames: Math.ceil(plan.total * RENDER.fps),
    ok: !critical.length, critical, inspection: seen, panelAdded: fixedPages,
    warnings: [...check.scenes.flatMap((s) => s.warn.map((m) => `${s.name}: ${m}`)), ...seen.filter((r) => r.level === 'warn').map((r) => r.msg)],
    scenes: check.scenes.map((s) => ({ name: s.name, seconds: +s.dur.toFixed(2), score: s.score })),
    // where each page sits in the video, and whether its picture should be moving (for the check after encoding)
    spans: plan.scenes.map((sc) => ({ start: +sc.start.toFixed(3), dur: +sc.dur.toFixed(3), moving: !!(hasVideo(sc.sub) || sc.sub.bg?.kind === 'film') })),
    fontFailures, fontsMissing: [...fontState.failed],
  };
}

/**
 * Inspects the rendered frames and fixes what it can: a page with words that can't be read on its picture gets a
 * soft panel behind them (the same page is used by the preview, so what the customer sees is what is delivered),
 * then the frames are looked at again. Returns the final plan, the findings, and the pages it changed.
 */
async function inspectAndFix(build) {
  let plan = build(), seen = await inspectPlan(plan);
  const fixed = [];
  // first: a faint line wearing a letter material goes back to the design's own colour (materials can be too pale)
  const mats = seen.filter((r) => r.level !== 'ok' && r.elRef?.material && /hardly be seen|faint/.test(r.msg || '')); // a material must never cost readability
  if (mats.length) {
    for (const r of mats) { r.elRef.material = null; r.elRef.matFixed = true; if (!fixed.includes(r.pageRef)) fixed.push(r.pageRef); }
    plan = build(); seen = await inspectPlan(plan);
  }
  // calligraphy with its own place, on a drawing or a border: it joins the words, right above the first line (or below
  // the last when it sat under them), with the same gap as between lines. The block then stays inside the design's
  // text area (never higher) and the step below moves it, calligraphy included, into clear space.
  const lone = seen.filter((r) => r.level === 'critical' && r.elRef && isArt(r.elRef) && !r.elRef.inFlow && r.pageRef && /busy/.test(r.msg || ''));
  if (lone.length) {
    for (const r of lone) {
      const e = r.elRef, pg = r.pageRef, { col, ink } = r.where || {};
      const above = !col || !ink || ink.y + ink.h / 2 < col.y + col.h / 2;
      e._preJoin = { auto: e.auto, inFlow: e.inFlow, x: e.x, y: e.y, at: pg.elements.indexOf(e) };
      pg.elements.splice(pg.elements.indexOf(e), 1);
      const texts = pg.elements.map((x, i) => [x, i]).filter(([x]) => x.type === 'text' && !x.hidden && x.auto);
      pg.elements.splice(above ? (texts[0]?.[1] ?? 0) : (texts.length ? texts[texts.length - 1][1] + 1 : pg.elements.length), 0, e);
      Object.assign(e, { auto: true, inFlow: true, joined: true });
      // the words make room for it; the block never spreads past where they ended (or began), onto the picture
      const { words } = r.where || {};
      if (col && words) {
        if (above) pg.clearBottom = Math.max(pg.clearBottom || 0, col.y + col.h - words.bottom - 8);
        else pg.clearTop = Math.max(pg.clearTop || 0, words.top - col.y - 8);
      }
      if (!fixed.includes(pg)) fixed.push(pg);
    }
    plan = build(); seen = await inspectPlan(plan);
  }
  // calligraphy on a border: the words' block keeps clear of that edge (one step = 3.5% of the height, three at most),
  // so the whole block moves into the clear space and fits itself there; a panel is only the last resort
  for (let round = 0; round < 3; round++) {
    const arts = seen.filter((r) => r.level === 'critical' && r.elRef && isArt(r.elRef) && /busy/.test(r.msg || ''));
    const pages = [...new Set(arts.map((r) => r.pageRef))].filter((p) => (p.clearSteps || 0) < 3);
    if (!pages.length) break;
    const step = FORMATS[plan.format].H * 0.035;
    for (const pg of pages) {
      const { col, ink: art } = arts.find((r) => r.pageRef === pg).where || {};
      const atTop = !col || !art || art.y + art.h / 2 < col.y + col.h / 2;
      if (atTop) pg.clearTop = (pg.clearTop || 0) + step; else pg.clearBottom = (pg.clearBottom || 0) + step;
      pg.clearSteps = (pg.clearSteps || 0) + 1;
      if (!fixed.includes(pg)) fixed.push(pg);
    }
    plan = build(); seen = await inspectPlan(plan);
  }
  // a fix must never squeeze the words past the room they have (they can't shrink below a readable size, so they
  // would spill onto the picture): take back the steps one at a time, then the join
  const unjoin = (pg) => {
    for (const e of pg.elements.filter((x) => x.joined && x._preJoin)) { // back to its own place
      const o = e._preJoin; pg.elements.splice(pg.elements.indexOf(e), 1); pg.elements.splice(Math.min(o.at, pg.elements.length), 0, e);
      Object.assign(e, { auto: o.auto, inFlow: o.inFlow, x: o.x, y: o.y }); delete e.joined; delete e._preJoin;
    }
  };
  for (let round = 0; round < 5; round++) {
    const over = fixed.filter((pg) => (pg.clearSteps || pg.elements.some((x) => x.joined)) && plan.scenes.some((sc) => sc.page === pg && sc.sub._fit?.overflow));
    if (!over.length) break;
    const step = FORMATS[plan.format].H * 0.035;
    for (const pg of over) {
      if (pg.clearSteps) { pg.clearSteps--; if (pg.clearTop) pg.clearTop = Math.max(0, pg.clearTop - step); else pg.clearBottom = Math.max(0, (pg.clearBottom || 0) - step); }
      else { unjoin(pg); delete pg.clearTop; delete pg.clearBottom; }
    }
    plan = build(); seen = await inspectPlan(plan);
  }
  // moving the words did not clear it (the calligraphy has its own place, it does not move with them): undo the move
  const stuck = [...new Set(seen.filter((r) => r.level === 'critical' && r.elRef && isArt(r.elRef) && (r.pageRef?.clearSteps || r.elRef.joined)).map((r) => r.pageRef))];
  if (stuck.length) {
    for (const pg of stuck) {
      delete pg.clearTop; delete pg.clearBottom; delete pg.clearSteps; // (also the room the words made for joined calligraphy)
      unjoin(pg);
      if (fixed.includes(pg)) fixed.splice(fixed.indexOf(pg), 1);
    }
    plan = build(); seen = await inspectPlan(plan);
  }
  // lines whose ends run onto decoration at the sides (garlands, leaves, an arch narrowing): drawn narrower so they
  // stay in the calm space, as Quick Invitations does: a one-line heading or name gets letters a tenth smaller (at
  // most a fifth), a paragraph is wrapped a tenth tighter at its own size. A page that would then no longer fit goes
  // back as it was (the panel step below helps it instead).
  const undoNarrow = (e) => { if ('_scale0' in e) { if (e._scale0 == null) delete e.scale; else e.scale = e._scale0; } delete e._scale0; delete e.narrowW; delete e.narrowSteps; };
  for (let round = 0; round < 2; round++) {
    const ends = seen.filter((r) => r.ends && r.elRef && !isArt(r.elRef) && !r.elRef.noNarrow && (r.elRef.narrowSteps || 0) < 2);
    if (!ends.length) break;
    for (const r of ends) {
      const e = r.elRef; if (!('_scale0' in e)) e._scale0 = e.scale ?? null;
      if (r.rows > 1) { e.narrowW = Math.round(r.inkW * 0.9); e._rows0 = e._rows0 || r.rows; } else e.scale = +(((e.scale || 1) * 0.9)).toFixed(3);
      e.narrowSteps = (e.narrowSteps || 0) + 1;
      if (r.pageRef && !fixed.includes(r.pageRef)) fixed.push(r.pageRef);
    }
    plan = build();
    // a paragraph tightened onto more lines (a lonely last word, a taller block reaching the decoration below) is
    // worse, not better: it keeps its width (Quick Invitations: a line with too little room keeps its size)
    let more = false;
    for (const sc of plan.scenes) for (const el of sc.sub.elements || []) {
      const e = sc.page?.elements?.find((x) => x.id === el.id);
      if (e?.narrowW && el._L && el._L.lines.length > (e._rows0 || 1)) { undoNarrow(e); e.noNarrow = true; delete e._rows0; more = true; }
    }
    if (more) plan = build();
    seen = await inspectPlan(plan);
    const spilled = plan.scenes.filter((sc) => sc.sub._fit?.overflow && sc.page?.elements?.some((e) => e.narrowSteps));
    if (spilled.length) { for (const sc of spilled) for (const e of sc.page.elements) if (e.narrowSteps) undoNarrow(e); plan = build(); seen = await inspectPlan(plan); break; }
  }
  // words that can hardly be seen: first their own colour, made deeper or lighter in its family (asked for by a higher
  // contrast target the colour picker then meets), and only if that is not enough, a panel
  for (let round = 0; round < 2; round++) {
    const faint = seen.filter((r) => r.level === 'critical' && r.elRef && !isArt(r.elRef) && /hardly be seen/.test(r.msg || '') && (r.elRef.color || 'auto') === 'auto' && (r.elRef.minContrast || 0) < 7);
    if (!faint.length) break;
    for (const r of faint) { r.elRef.minContrast = Math.min(7, (r.elRef.minContrast || 4.5) + 1.5); if (r.pageRef && !fixed.includes(r.pageRef)) fixed.push(r.pageRef); }
    plan = build(); seen = await inspectPlan(plan);
  }
  for (let round = 0; round < 2; round++) { // a soft panel, then a firmer one
    const now = [];
    for (const r of seen) if (r.level === 'critical' && r.pageRef && !(r.elRef && isArt(r.elRef)) && (r.pageRef.panel || 0) < 2 && !now.includes(r.pageRef)) { r.pageRef.panel = (r.pageRef.panel || 0) + 1; now.push(r.pageRef); if (!fixed.includes(r.pageRef)) fixed.push(r.pageRef); }
    if (!now.length) break;
    plan = build(); seen = await inspectPlan(plan);
  }
  // calligraphy the fixes could not clear is the design's own placement (a fixed picture over a drawing): it is
  // reported for the design to be corrected, but never stops a customer's video
  for (const r of seen) if (r.level === 'critical' && r.elRef && isArt(r.elRef)) { r.level = 'warn'; r.msg = r.msg.replace(/\.$/, '') + ' — a design issue, left as designed.'; }
  return { plan, seen, fixed };
}

// ── looking at the rendered video before it is delivered ──
// For every page, at the moment all its words are showing, the frame is drawn twice: complete, and without the words.
// Per line of text: how much the words change the picture (low = hard to read) and how busy the picture is right
// under them (high = words on faces, flowers or patterns). Thresholds were set on the approved designs.
const INSPECT = { minVis: 6, warnVis: 9, maxBusy: 20, warnBusy: 12 };
function regionStats(full, bare, W, box) {
  const x0 = Math.max(0, Math.floor(box.x)), y0 = Math.max(0, Math.floor(box.y)), x1 = Math.min(W - 1, Math.ceil(box.x + box.w)), y1 = Math.min(full.height - 1, Math.ceil(box.y + box.h));
  if (x1 - x0 < 4 || y1 - y0 < 4) return null;
  const a = full.data, b = bare.data; let vis = 0, n = 0;
  const L = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const i = (y * W + x) * 4; vis += Math.abs(L(a, i) - L(b, i)); n++; }
  // busyness: how much the bare picture varies in 12 px cells (faces, flowers, patterns), not pixel noise
  const g = 12, cells = [];
  for (let y = y0; y + g <= y1; y += g) for (let x = x0; x + g <= x1; x += g) {
    let s = 0, s2 = 0, m = 0;
    for (let yy = y; yy < y + g; yy += 3) for (let xx = x; xx < x + g; xx += 3) { const v = L(b, (yy * W + xx) * 4); s += v; s2 += v * v; m++; }
    cells.push(Math.sqrt(Math.max(0, s2 / m - (s / m) ** 2)));
  }
  cells.sort((p, q) => p - q);
  const busy = cells.length ? cells[Math.floor(cells.length * 0.75)] : 0; // the busier quarter of the line's area
  const edge = cells.length ? cells[Math.floor(cells.length * 0.95)] : 0; // a line that only clips a border or ornament
  return { vis: vis / n, busy, edge };
}
// When on a page: every element is checked at each moment it is fully on screen (once it has arrived, when all
// have arrived, and just before the page leaves), so words or calligraphy over a background that is still moving
// (a card unfolding, doors opening) are seen too, not only the settled frame. The worst moment counts.
// Calligraphy (Arabic, Urdu, a medallion) is checked like words: drawn as a picture, it is still something to read.
function regionInk(full, bare, W, box) { // calligraphy: the contrast of its strokes, not of its empty margins
  const x0 = Math.max(0, Math.floor(box.x)), y0 = Math.max(0, Math.floor(box.y)), x1 = Math.min(W - 1, Math.ceil(box.x + box.w)), y1 = Math.min(full.height - 1, Math.ceil(box.y + box.h));
  if (x1 - x0 < 4 || y1 - y0 < 4) return null;
  const a = full.data, b = bare.data, L = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2], ds = [];
  for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const i = (y * W + x) * 4; const d = Math.abs(L(a, i) - L(b, i)) + (Math.abs(a[i] - b[i]) + Math.abs(a[i + 2] - b[i + 2])) / 4; if (d > 3) ds.push(d); }
  if (ds.length < 20) return 0;
  ds.sort((p, q) => p - q);
  return ds[Math.floor(ds.length * 0.9)]; // the strongest strokes: low means gold on gold
}
const INSPECT_ART = { minInk: 28, warnInk: 40 };
// Decoration by colour as well as by detail (Quick Invitations' rule): soft pale roses and leaves have gentle edges, so
// the detail measure alone calls them calm. The page's paper colour is the typical colour of its text area without the
// words; a spot far from it with something drawn there (not a plain glow or gradient) counts as decoration.
const DECO = { far: 60, edge: 7, endFrac: 0.3 };
function paperColour(bare, W, col) {
  if (!col) return null;
  const rs = [], gs = [], bs = [], d = bare.data;
  for (let y = Math.max(0, col.y | 0); y < Math.min(bare.height, col.y + col.h); y += 9) for (let x = Math.max(0, col.x | 0); x < Math.min(W, col.x + col.w); x += 9) { const i = (y * W + x) * 4; rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]); }
  if (!rs.length) return null;
  const med = (a) => a.sort((p, q) => p - q)[a.length >> 1];
  return [med(rs), med(gs), med(bs)];
}
function regionDeco(bare, W, box, paper) {
  if (!paper) return 0;
  const d = bare.data, x0 = Math.max(0, Math.floor(box.x)), y0 = Math.max(0, Math.floor(box.y)), x1 = Math.min(W - 4, Math.ceil(box.x + box.w)), y1 = Math.min(bare.height - 4, Math.ceil(box.y + box.h));
  let hit = 0, n = 0;
  for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) {
    const i = (y * W + x) * 4, far = Math.hypot(d[i] - paper[0], d[i + 1] - paper[1], d[i + 2] - paper[2]);
    const j = i + 12, k = i + W * 12, L = (q) => 0.299 * d[q] + 0.587 * d[q + 1] + 0.114 * d[q + 2];
    const edge = Math.max(Math.abs(L(i) - L(j)), Math.abs(L(i) - L(k)));
    n++; if (far > DECO.far && edge > DECO.edge) hit++;
  }
  return n ? hit / n : 0;
}
const isArt = (el) => el.type === 'media' && el.story === 'art' && !el.behind;
function inspectMoments(sc) {
  const els = sc.sub.elements.filter((el) => !el.hidden && sc.t0.has(el.id) && ((el.type === 'text' && el._ink && el.text.trim()) || (isArt(el) && el._ink)));
  const arrive = new Map(els.map((el) => [el.id, sc.t0.get(el.id) + (el.type === 'text' ? fxDur(fxOf(sc.sub, el), el) / Math.max(0.2, optOf(el).speed) : FADE_IN)]));
  const end = sc.dur - FADE_OUT - transitionDur(sc.sub, sc.final) - 0.15;
  const settled = Math.min(end, sc.lastIn + 0.35);
  const first = Math.min(settled, ...[...arrive.values()].map((t) => t + 0.1));
  const times = [...new Set([first, settled, end].filter((t) => t > 0).map((t) => +t.toFixed(2)))].sort((p, q) => p - q);
  return { els, arrive, times };
}
async function inspectPlan(plan) {
  const { W, H } = FORMATS[plan.format];
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d', { willReadFrequently: true });
  const out = [], rank = { ok: 0, warn: 1, critical: 2 };
  for (const sc of plan.scenes) {
    if (sc.endCard) continue;
    const { els, arrive, times } = inspectMoments(sc);
    const worst = new Map();
    for (const tt of times) {
      const T = sc.start + tt;
      await syncVideos(videoTargets(plan, T), true);
      drawFrame(c, plan, T, 1); const full = c.getImageData(0, 0, W, H);
      plan._only = new Set(); drawFrame(c, plan, T, 1); plan._only = null; const bare = c.getImageData(0, 0, W, H);
      const paper = paperColour(bare, W, sc.sub._fit?.col);
      for (const el of els) {
        if (arrive.get(el.id) > tt + 0.05) continue; // not fully on screen yet
        const art = isArt(el), st = regionStats(full, bare, W, el._ink); if (!st) continue;
        const label = art ? 'the calligraphy' : `“${el.text.split('\n')[0].slice(0, 28)}”`, what = `${sc.name}: ${label}`;
        const r = { page: sc.name, text: art ? 'calligraphy' : el.text.split('\n')[0].slice(0, 40), at: +tt.toFixed(1), vis: +st.vis.toFixed(1), busy: +st.busy.toFixed(1), edge: +st.edge.toFixed(1), level: 'ok' };
        if (art) {
          const ink = regionInk(full, bare, W, el._ink); r.ink = +ink.toFixed(1);
          if (ink < INSPECT_ART.minInk) { r.level = 'critical'; r.msg = `${what} can hardly be seen against the picture.`; }
          else if (st.busy > INSPECT.maxBusy) { r.level = 'critical'; r.msg = `${what} sits on a very busy part of the picture (a border or pattern).`; }
          else if (ink < INSPECT_ART.warnInk) { r.level = 'warn'; r.msg = `${what} is faint against the picture.`; }
          else if (st.busy > INSPECT.warnBusy) { r.level = 'warn'; r.msg = `${what} sits on a busy part of the picture.`; }
        } else if (st.vis < INSPECT.minVis) { r.level = 'critical'; r.msg = `${what} can hardly be seen against the picture.`; }
        else if (st.busy > INSPECT.maxBusy) { r.level = 'critical'; r.msg = `${what} sits on a very busy part of the picture.`; }
        else if (st.vis < INSPECT.warnVis) { r.level = 'warn'; r.msg = `${what} is faint against the picture.`; }
        else if (st.busy > INSPECT.warnBusy) { r.level = 'warn'; r.msg = `${what} sits on a busy part of the picture.`; }
        // the ends of a line are where flowers and borders creep in: each end (its outer eighth, plus a little air
        // beyond it) is measured on its own, as Quick Invitations does; a busy end with a calm middle is fixed by
        // narrowing that line (see inspectAndFix), not by a panel
        if (!art && el._ink.w > 120) {
          const i = el._ink, ew = Math.max(40, i.w * 0.12), air = 24;
          const L = regionStats(full, bare, W, { x: i.x - air, y: i.y, w: ew + air, h: i.h }), R = regionStats(full, bare, W, { x: i.x + i.w - ew, y: i.y, w: ew + air, h: i.h });
          const endBusy = Math.max(L?.busy || 0, R?.busy || 0);
          const lb = { x: i.x - air, y: i.y, w: ew + air, h: i.h }, rb = { x: i.x + i.w - ew, y: i.y, w: ew + air, h: i.h };
          const endDeco = Math.max(regionDeco(bare, W, lb, paper), regionDeco(bare, W, rb, paper)), midDeco = regionDeco(bare, W, { x: i.x + ew, y: i.y, w: Math.max(1, i.w - 2 * ew), h: i.h }, paper);
          r.endDeco = +endDeco.toFixed(2);
          if ((endBusy > INSPECT.maxBusy || (endDeco > DECO.endFrac && midDeco < DECO.endFrac / 2)) && st.busy <= INSPECT.maxBusy) {
            r.ends = true; r.endBusy = +endBusy.toFixed(1); r.rows = el._L?.lines?.length || 1; r.inkW = Math.round(i.w);
            if (r.level === 'ok') { r.level = 'warn'; r.msg = `${what}: its ends run onto the decoration.`; }
          }
        }
        if (r.msg && tt < sc.lastIn) r.msg = r.msg.replace(/\.$/, ` (at ${r.at} s, while the background is still moving).`);
        const prev = worst.get(el.id);
        if (!prev || rank[r.level] > rank[prev.level] || (rank[r.level] === rank[prev.level] && (r.busy - prev.busy) > 2)) {
          Object.defineProperty(r, 'pageRef', { value: sc.page, enumerable: false }); // not sent back, used to fix the page
          Object.defineProperty(r, 'elRef', { value: (sc.page.elements || []).find((e) => e.id === el.id) || null, enumerable: false });
          const tx = sc.sub.elements.filter((x) => x.type === 'text' && !x.hidden && x._ink && x.text.trim());
          const words = tx.length ? { top: Math.min(...tx.map((x) => x._ink.y)), bottom: Math.max(...tx.map((x) => x._ink.y + x._ink.h)) } : null;
          Object.defineProperty(r, 'where', { value: { col: sc.sub._fit?.col || null, ink: { ...el._ink }, words }, enumerable: false });
          worst.set(el.id, r);
        }
      }
    }
    out.push(...worst.values());
  }
  await syncVideos(videoTargets(plan, 0), true);
  return out;
}

/** Draws frame i and returns it as JPEG (base64, no prefix). Quality 0.95 is visually lossless before H.264. */
async function renderFrame(i, quality = 0.95) {
  const T = Math.min(i / RENDER.fps, RENDER.total - 0.001);
  await syncVideos(videoTargets(RENDER.plan, T), true);
  drawFrame(RENDER.ctx, RENDER.plan, T, 1);
  return RENDER.cv.toDataURL('image/jpeg', quality).slice('data:image/jpeg;base64,'.length);
}

function wavBase64(buf) {
  const ch = buf.numberOfChannels, n = buf.length, rate = buf.sampleRate, bytes = 44 + n * ch * 2;
  const dv = new DataView(new ArrayBuffer(bytes));
  const s = (o, t) => [...t].forEach((c, k) => dv.setUint8(o + k, c.charCodeAt(0)));
  s(0, 'RIFF'); dv.setUint32(4, bytes - 8, true); s(8, 'WAVE'); s(12, 'fmt '); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, rate, true); dv.setUint32(28, rate * ch * 2, true);
  dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); s(36, 'data'); dv.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { dv.setInt16(o, Math.max(-1, Math.min(1, data[c][i])) * 0x7fff, true); o += 2; }
  const u8 = new Uint8Array(dv.buffer); let bin = '';
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** The soundtrack for the whole video as a WAV (base64), or null for a silent video. */
async function renderAudio() {
  if (RENDER.music === 'none') return null;
  const rate = 48000, len = Math.ceil((RENDER.total + 0.2) * rate);
  const octx = new OfflineAudioContext(2, len, rate);
  let buffer = null;
  let kind = RENDER.music;
  if (kind === 'file') { // the customer's own song; if it never arrived, the built-in music instead of silence
    if (RENDER.musicUrl) buffer = await octx.decodeAudioData(await (await fetch(RENDER.musicUrl)).arrayBuffer());
    else kind = 'pad';
  }
  startMusic(octx, octx.destination, kind === 'file' ? 'upload' : kind, buffer, RENDER.total, RENDER.musicOpts);
  return wavBase64(await octx.startRendering());
}

function startRenderMode() {
  document.querySelectorAll('link[href*="fonts.googleapis"], link[href*="fonts.gstatic"]').forEach((l) => l.remove());
  document.body.classList.add('render-mode');
  window.QI_RENDER = { load: renderLoad, frame: renderFrame, audio: renderAudio, version: 1 };
  window.QI_RENDER_PLAN = () => RENDER.plan;
  window.QI_RENDER_READY = true;
}
