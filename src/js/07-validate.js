// ───────────────────────────── layout validation + QA score ─────────────────────────────
// Ten layout checks from the brief, scored on the project's 100-point scale.
// Critical problems (overlapping text, clipped names, unreadable dates, broken Urdu) block export.

const CATS = {
  typography: { label: 'Typography', max: 20 },
  positioning: { label: 'Text positioning', max: 20 },
  background: { label: 'Background compatibility', max: 20 },
  readability: { label: 'Readability', max: 15 },
  animation: { label: 'Animation', max: 15 },
  consistency: { label: 'Visual consistency', max: 10 },
};
const CHECKS = [
  'No text overlaps', 'Inside the invitation', 'Clear of decorations', 'Names and headings aligned', 'Readable font sizes',
  'Enough contrast', 'Nothing clipped', 'Even spacing', 'Long names fit', 'Inside safe margins',
];

const roleName = (el) => (el.type === 'text' ? (ROLES[el.role] || ROLES.custom).label : el.type === 'photo' ? 'Photo' : el.type === 'media' ? (S.scene?.media?.[el.media]?.kind === 'video' ? 'Animation' : S.scene?.media?.[el.media]?.src?.startsWith('lib:artlib/') ? S.scene.media[el.media].name : 'Image') : (DECOR[el.kind] || {}).label || 'Decoration');

function validateScene(scene, opts = {}) {
  layoutScene(scene); resolveColors(scene);
  const { W, H } = FORMATS[scene.format];
  const t = tplById(scene.template);
  const safe = safeRect(scene.format);
  const issues = [];
  const add = (check, cat, sev, msg, els, fix, fixLabel) => issues.push({ check, cat, sev, msg, els: els.map((e) => e.id), fix, fixLabel });
  const texts = scene.elements.filter((e) => e.type === 'text' && !e.hidden && e._ink && e.text.trim());
  const others = scene.elements.filter((e) => e.type !== 'text' && !e.hidden && e._box);
  const toFlow = (els) => () => els.forEach((e) => { e.auto = true; e.align = 'auto'; });
  const important = (e) => ['names', 'date', 'heading', 'arabic', 'venue'].includes(e.role);
  // when the wording is too much for the space (a picture with little clear space, or a long invitation),
  // the real fix is to move the details onto their own page; that is only possible inside the editor
  const canSplit = !opts.noSplit && typeof S !== 'undefined' && S.pages && S.pages.includes(scene) && texts.length > 2;
  const split = () => splitToNewPage(scene);
  const tooFull = scene._fit.overflow || texts.some((e) => e._L.fs < (e._L.block ? roleOf(scene.template, 'time') : roleOf(scene.template, e.role)).min - 1.2);

  // 1 text overlaps
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], b = texts[j], ov = overlapArea(a._ink, b._ink);
    if (ov > Math.min(a._ink.w * a._ink.h, b._ink.w * b._ink.h) * 0.01 + 40)
      add(0, 'positioning', 'critical', `${roleName(a)} and ${roleName(b)} overlap.`, [a, b], toFlow([a, b].filter((e) => !e.auto).length ? [a, b].filter((e) => !e.auto) : [a, b]), 'Re-arrange');
  }
  photoIssues(scene, add);
  // 2 outside the invitation
  for (const e of texts) {
    const i = e._ink;
    if (i.x < 0 || i.y < 0 || i.x + i.w > W || i.y + i.h > H) add(1, 'positioning', 'critical', `${roleName(e)} goes outside the invitation.`, [e], toFlow([e]), 'Bring back inside');
  }
  // 3 clear of decorations (template ornaments, photos, added decorations)
  // a picture background replaces the template's ornaments, so its own text area matters instead
  const area = bgTextArea(scene, !!scene._fit?.full); // the box the layout actually used
  const keep = area ? [] : (t.keepOut(W, H) || []).map((k) => ({ ...k, tpl: true }));
  if (area) for (const e of texts) {
    const i = e._ink, out = i.x < area.x - 12 || i.y < area.y - 12 || i.x + i.w > area.x + area.w + 12 || i.y + i.h > area.y + area.h + 12;
    if (out) add(2, 'positioning', important(e) ? 'critical' : 'warn', `${roleName(e)} covers the people or scenery in the picture.`, [e], e.auto ? (canSplit ? split : null) : toFlow([e]), e.auto ? 'Split into 2 pages' : 'Move into the clear space');
  }
  for (const e of texts) {
    for (const k of keep) if (overlapArea(e._ink, k) > 120) add(2, 'positioning', important(e) ? 'critical' : 'warn', `${roleName(e)} covers the ${k.label}.`, [e], e.auto ? () => { e.scale = (e.scale || 1) * 0.92; scene.spacing = Math.max(0.6, (scene.spacing || 1) - 0.1); } : toFlow([e]), 'Move clear');
    for (const o of others) {
      if (o.type === 'decor' && o.inFlow) continue;
      if (o.behind) continue; // a soft light or wash behind the words is what they sit on (the contrast check covers it)
      // words on a picture (calligraphy, an illustration, a photo) can't be read: always critical; on a decoration, only for key lines
      const solid = o.type === 'media' || o.type === 'photo';
      // a painted ornament counts only where it is painted (its outline), not its whole box
      const pic = o.type === 'decor' && DECOR[o.kind]?.solidOverlap ? DECOR[o.kind].solidOverlap(o._box, e._ink) : null;
      if ((pic ?? overlapArea(e._ink, o._box)) > 120) add(2, 'positioning', solid || important(e) ? 'critical' : 'warn', `${roleName(e)} overlaps the ${roleName(o).toLowerCase()}.`, [e, o], () => { if (!e.auto) toFlow([e])(); else if (o.type === 'decor' && DECOR[o.kind]?.picture) { e.scale = (e.scale || 1) * 0.92; } /* a painted ornament is part of the background: never moved, the words give way */ else { o.auto = false; o.x = clamp(o.x, safe.x, safe.x + safe.w - o._box.w); o.y = e._ink.y + e._ink.h + 30 > H - o._box.h ? Math.max(safe.y, e._ink.y - o._box.h - 30) : e._ink.y + e._ink.h + 30; } }, 'Separate');
    }
  }
  // pictures on pictures (calligraphy, illustrations, photos): one would hide the other
  const solids = others.filter((o) => (o.type === 'media' || o.type === 'photo') && !o.behind && o._box);
  for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++) {
    const a = solids[i]._box, b = solids[j]._box;
    if (overlapArea(a, b) > 0.08 * Math.min(a.w * a.h, b.w * b.h)) add(2, 'positioning', 'critical', `Two pictures overlap (${roleName(solids[i]).toLowerCase()} and ${roleName(solids[j]).toLowerCase()}).`, [solids[i], solids[j]], () => { solids[j].auto = true; solids[j].inFlow = true; }, 'Stack them');
  }
  // 4 names and headings aligned
  const colR = scene._fit.col, cx = colR.x + colR.w / 2;
  for (const e of texts) {
    if (!important(e) || e.auto) continue;
    if (alignOf(scene, e) === 'center' && Math.abs(e._ink.x + e._ink.w / 2 - cx) > 14 && Math.abs(e._ink.x + e._ink.w / 2 - W / 2) > 14)
      add(3, 'positioning', 'warn', `${roleName(e)} is ${Math.round(Math.abs(e._ink.x + e._ink.w / 2 - W / 2))}px off centre.`, [e], () => { e.x = W / 2 - e._box.w / 2; }, 'Centre it');
  }
  // 5 readable sizes (phones show a 1080px card at ~380pt, so roles have minimums)
  for (const e of texts) {
    const r = e._L.block ? { ...roleOf(scene.template, 'time'), label: 'Date' } : roleOf(scene.template, e.role);
    if (e._L.fs < r.min - 1.2) add(4, 'readability', e.role === 'date' || e.role === 'names' ? 'critical' : 'warn', `${roleName(e)} is ${Math.round(e._L.fs)}px; ${r.min}px is the smallest that reads on a phone.`, [e], canSplit && e.auto && (scene._fit.overflow || bgTextArea(scene)) ? split : () => { e.scale = (e.scale || 1) * (r.min / e._L.fs) * 1.02; if (scene._fit.overflow) scene.spacing = Math.max(0.6, (scene.spacing || 1) - 0.15); }, canSplit && e.auto && (scene._fit.overflow || bgTextArea(scene)) ? 'Split into 2 pages' : 'Enlarge');
  }
  // 6 contrast against the real pixels under the text
  for (const e of texts) {
    const need = needContrast(e);
    if (e._contrast < need) {
      const sev = e._contrast < 2.2 && important(e) ? 'critical' : 'warn';
      add(5, 'background', sev, `${roleName(e)} contrast is ${e._contrast.toFixed(1)}:1 (needs ${need}:1).`, [e], () => { if (e.color !== 'auto') e.color = 'auto'; else if (!e.panel) e.panel = true; else e.panelA = Math.min(0.32, (e.panelA || 0) + 0.12); },
        e.color !== 'auto' ? 'Pick readable colour' : !e.panel ? 'Add soft panel' : (e.panelA || 0) < 0.32 ? 'Make panel stronger' : null);
      if (e.panel && (e.panelA || 0) >= 0.32 && issues.length) issues[issues.length - 1].fix = null; // nothing stronger left: say so instead of offering a button that does nothing
    }
  }
  // 7 clipping: the auto stack did not fit even at minimum sizes
  if (scene._fit.overflow) {
    const flow = texts.filter((e) => e.auto);
    add(6, 'readability', 'critical', `The text doesn't fit the design (${Math.round(scene._fit.total - scene._fit.col.h)}px too tall). Shorten the message or use the taller 9:16 size.`, flow,
      canSplit && (bgTextArea(scene) || ((scene.spacing || 1) <= 0.7 && scene.format === 'story')) ? split
        : () => { if ((scene.spacing || 1) > 0.7) scene.spacing = Math.max(0.6, (scene.spacing || 1) - 0.2); else if (scene.format !== 'story' && tplFormats(tplById(scene.template)).includes('story') && !bgTextArea(scene)) { for (const pg of (S.pages && S.pages.includes(scene) ? S.pages : [scene])) { pg.format = 'story'; pg.elements.forEach((e) => { if (e.type === 'text') { e.panel = false; e.panelA = 0; } }); } } else flow.filter((e) => ['message', 'note', 'address'].includes(e.role)).forEach((e) => (e.scale = (e.scale || 1) * 0.92)); },
      canSplit && (bgTextArea(scene) || ((scene.spacing || 1) <= 0.7 && scene.format === 'story')) ? 'Split into 2 pages' : (scene.spacing || 1) > 0.7 ? 'Tighten spacing' : scene.format !== 'story' && tplFormats(tplById(scene.template)).includes('story') && !bgTextArea(scene) ? 'Switch to 9:16' : 'Reduce details');
  }
  for (const e of texts) {
    if (e.role !== 'names' && FONTS[e._L.fam]?.kind === 'script' && e.text.split(/\s+/).length > 9)
      add(6, 'typography', 'warn', `${roleName(e)} uses a script font for a long passage; scripts are for names and short phrases.`, [e], () => { e.font = null; e.fontKey = 'serifBody'; }, 'Use serif');
  }
  // 8 spacing: neighbours too close
  const byY = [...texts].sort((a, b) => a._ink.y - b._ink.y);
  for (let i = 1; i < byY.length; i++) {
    const a = byY[i - 1], b = byY[i];
    const gap = b._ink.y - (a._ink.y + a._ink.h);
    const hOverlap = Math.min(a._ink.x + a._ink.w, b._ink.x + b._ink.w) - Math.max(a._ink.x, b._ink.x);
    if (hOverlap > 0 && gap >= -1 && gap < 6) add(7, 'positioning', 'warn', `${roleName(a)} and ${roleName(b)} are crowded together.`, [a, b], toFlow([a, b]), 'Even out');
  }
  // 9 long names
  for (const e of texts.filter((x) => x.role === 'names')) {
    if (e._L.shrunk < 0.66) add(8, 'readability', 'warn', `The names were reduced to ${Math.round(e._L.shrunk * 100)}% to fit. Put each name on its own line, or shorten them.`, [e], () => { if (!e.text.includes('\n') && /\s(&|and|weds)\s/i.test(e.text)) e.text = e.text.replace(/\s+(&|and|weds)\s+/i, '\n$1\n'); else e.scale = (e.scale || 1) * 0.95; }, 'Split names');
    if (e._L.lines.length > 5) add(8, 'readability', 'warn', 'The names wrap onto many lines.', [e], null);
  }
  // 10 safe margins
  for (const e of texts) {
    const i = e._ink;
    const sy = area ? Math.min(safe.y, H * 0.045) : safe.y, sb = area ? Math.max(safe.y + safe.h, H * 0.955) : safe.y + safe.h; // same margins as the layout
    if (i.x < safe.x - 1 || i.y < sy - 1 || i.x + i.w > safe.x + safe.w + 1 || i.y + i.h > sb + 1)
      if (!issues.some((x) => x.check === 1 && x.els.includes(e.id))) add(9, 'positioning', 'warn', `${roleName(e)} is too close to the edge${scene.format === 'story' ? ' (phone buttons cover the edges of a story)' : ''}.`, [e], toFlow([e]), 'Move inside');
  }
  // typography: fonts actually loaded, weights within the system
  if (opts.fonts !== false) {
    const seen = new Set();
    for (const e of texts) {
      const key = e._L.fam + e._L.weight;
      if (seen.has(key)) continue; seen.add(key);
      if (!fontLoaded(e._L.fam, e._L.weight)) {
        const ar = e._L.rtl;
        add(-1, 'typography', ar ? 'critical' : 'warn', ar ? `The Urdu/Arabic font (${e._L.fam}) has not loaded, so letters could show disconnected.` : `${e._L.fam} has not loaded yet; a fallback font would be used.`, [e], () => loadFonts().then(() => window.studioRefresh && window.studioRefresh()), 'Load fonts');
      }
    }
  }
  for (const e of texts) if (e.weight > 600) add(-1, 'typography', 'warn', `${roleName(e)} is too heavy; the system uses light to medium weights.`, [e], () => (e.weight = 400), 'Lighten');
  // consistency
  const fams = new Set(texts.map((e) => e._L.fam).filter((f) => !FONTS[f]?.arabic));
  if (fams.size > 4) add(-1, 'consistency', 'warn', `${fams.size} different fonts are used; 2 or 3 look more refined.`, texts, () => texts.forEach((e) => (e.font = null)), 'Use pairing');
  const aligns = new Set(texts.filter((e) => !e.auto || e.align !== 'auto').map((e) => alignOf(scene, e)));
  if (aligns.size > 1) add(-1, 'consistency', 'info', 'Text uses mixed alignments.', texts, null);
  // animation (checked against the video plan when one is given)
  if (opts.video) for (const w of opts.video) add(-1, 'animation', w.sev, w.msg, w.els || [], null);

  // score
  const lost = {};
  for (const i of issues) lost[i.cat] = (lost[i.cat] || 0) + (i.sev === 'critical' ? 10 : i.sev === 'warn' ? 4 : 0);
  const cats = Object.fromEntries(Object.entries(CATS).map(([k, c]) => [k, { ...c, score: Math.max(0, c.max - (lost[k] || 0)) }]));
  const score = Object.values(cats).reduce((s, c) => s + c.score, 0);
  const critical = issues.filter((i) => i.sev === 'critical');
  const failed = new Set(issues.filter((i) => i.check >= 0 && i.sev !== 'info').map((i) => i.check));
  return { score, cats, issues, critical, checks: CHECKS.map((label, i) => ({ label, ok: !failed.has(i) })), ok: !critical.length && score >= 90 };
}

/** Applies every suggested fix, re-checking after each round. */
function autoFix(scene, rounds = 5) {
  const before = JSON.stringify(clean(scene));
  let r = validateScene(scene); const start = r; let splitEver = false;
  for (let k = 0; k < rounds && r.issues.some((i) => i.fix && i.sev !== 'info'); k++) {
    const done = new Set();
    let didSplit = false;
    for (const i of r.issues) {
      if (!i.fix || i.sev === 'info') continue;
      if (i.fixLabel === 'Split into 2 pages') { if (didSplit) continue; didSplit = splitEver = true; }
      const key = i.check + ':' + i.els.join(',');
      if (done.has(key)) continue; done.add(key);
      try { i.fix(); } catch (e) { console.warn(e); }
    }
    r = validateScene(scene);
  }
  // never leave the design worse than it was
  // (a split added a page, so it is kept even if this page's own score barely moved)
  if (!splitEver && (r.critical.length > start.critical.length || (r.critical.length === start.critical.length && r.score < start.score))) {
    const old = JSON.parse(before); for (const k of Object.keys(scene)) if (!k.startsWith('_')) delete scene[k]; Object.assign(scene, old);
    r = validateScene(scene);
  }
  return r;
}
