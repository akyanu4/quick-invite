// ───────────────────────────── animated stories (from Quick Invitations) ─────────────────────────────
// Each story is a run of pages: Bismillah, invitation, couple, groom, bride, one page per event, save the date,
// closing. Every page plays its own painted video background from a set point, keeps its words in the part of the
// picture meant for them, waits for the background's own moment (doors opening…) and brings words in with a soft
// blur, like Quick Invitations. Data: media/qi/stories.json (tools/import_qi_stories.py). Everything stays editable.

const STORIES = { data: null, ready: null };
// Stories that still need a fix wait on the review page (#review) instead of the gallery. fc_story_ivory was checked
// on 2026-12-06 (groom page clear of the faces through the whole page) and is in the gallery again.
const STORY_REVIEW = new Set([]);

const QI_SHORT_SKIP = /^(mohammed|mohammad|muhammad|mohd\.?|md\.?|syed|syeda|sayed|sayyed|mir|mirza|shaik|shaikh|sheikh|mr\.?|mrs\.?|miss|ms\.?|dr\.?|hafiz|hafiza|janab|mohtarma)$/i;

function storyTemplate(s) {
  const area = s.posterArea || [0.15, 0.2, 0.85, 0.6];
  return {
    id: s.id, name: s.name, collection: 'Animated Stories', style: 'Animated story', status: STORY_REVIEW.has(s.source) ? 'review' : 'live', premium: true,
    layout: `${s.scenes.length - 1 + (s.events ? 1 : 0)}+ animated scenes, one per event`, story: s, formats: ['story'],
    // painted frame designs (tools/painted_frames.py) carry their own occasions, colours and look
    events: s.occasions || ['wedding', 'nikah', 'walima', 'engagement'], colors: s.colors || ['ivory', 'gold'], blurb: s.description, ...(s.look ? { look: s.look } : {}),
    fonts: s.fonts, art: 'media/' + s.poster, tags: s.tags || [],
    variants: [{ name: 'Original', p: {} }],
    p: { bg: '#1C1712', bg2: '#120E0B', panel: '#EDE3D9', light: '#FFFFFF', dark: '#151510', ...s.palette },
    // sizes at 1080 px wide; a phone shows the video about a third of that, so 34 px reads like 12 px on screen
    roles: {
      date: { block: false, min: 42 }, pre: { min: 34 }, time: { min: 34 }, address: { min: 34 }, note: { min: 38 },
      message: { min: 40 }, venue: { min: 46, weight: 600 }, heading: { min: 46 }, names: { min: 84 },
    },
    paint(c, W, H, p) {
      const im = artImage(this.art), f = artFit(W, H, 540, 960);
      if (im.complete && im.naturalWidth) c.drawImage(im, f.x, f.y, f.w, f.h); else O.fillBg(c, W, H, p.bg, p.bg2);
    },
    column(W, H) { const f = artFit(W, H, 540, 960); return { x: f.x + area[0] * f.w, y: f.y + area[1] * f.h, w: (area[2] - area[0]) * f.w, h: (area[3] - area[1]) * f.h }; },
    keepOut: () => [],
  };
}

// each video invitation's permanent number (QIV0001…), from media/qi/codes.json (tools/assign_codes.mjs)
const CODES = { map: {}, prefix: 'QIV' };
const designCode = (t) => (t && CODES.map[t.id]) || '';
/** The numbers a typed search can mean: QIV0012 or qiv12 → that video design, QIL3 → that look, QIC7 → that card
 *  design, a plain 12 → any of them; [] for anything else */
function codesOf(q) {
  const m = String(q || '').trim().toUpperCase().replace(/\s+/g, '').match(/^(QIV|QIL|QIC)?0*(\d{1,4})$/);
  if (!m) return [];
  const n = m[2].padStart(4, '0');
  return m[1] ? [m[1] + n] : [CODES.prefix + n, 'QIL' + n, 'QIC' + n];
}
function loadStories() {
  const codes = fetch('media/qi/codes.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((c) => { if (c?.codes) { CODES.map = c.codes; CODES.prefix = c.prefix || 'QIV'; } }).catch(() => {});
  return Promise.all([fetch('media/qi/stories.json', { cache: 'no-cache' }), codes])
    .then(([r]) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d || !Array.isArray(d.stories)) return null;
      STORIES.data = d;
      if (!COLLECTIONS.includes('Animated Stories')) COLLECTIONS.unshift('Animated Stories');
      // first in the gallery: the animated stories are the headline designs
      TEMPLATES.unshift(...d.stories.filter((s) => !TEMPLATES.some((t) => t.id === s.id)).map(storyTemplate));
      // cinematic films (12i, 12j) come first of all
      TEMPLATES.unshift(...FILM_STORIES.filter((s) => !TEMPLATES.some((t) => t.id === s.id)).map(filmTemplate));
      return d;
    })
    .catch(() => null);
}
STORIES.ready = loadStories();

/** A film is a story whose backgrounds are drawn scenes; its thumbnail is a still from the hall. */
function filmTemplate(s) {
  const t = storyTemplate(s);
  t.collection = 'Cinematic Films'; t.style = 'Cinematic film'; t.art = null; t.film = s.film;
  t.paint = (c, W, H) => {
    const sd = s.scenes.find((x) => x.id === 'couple') || s.scenes[0];
    if (sd.video) { // films on painted videos: their poster frame
      const im = artImage(`media/qi/posters/${sd.video.hd}.jpg`), f = artFit(W, H, 540, 960);
      if (im.complete && im.naturalWidth) c.drawImage(im, f.x, f.y, f.w, f.h); else O.fillBg(c, W, H, '#2A1C18', '#120C0A');
      return;
    }
    drawFilmBackground(c, { format: 'story', bg: { kind: 'film', film: s.film, scene: sd.scene || 'hall' }, dur: 6 }, 4);
  };
  return t;
}

const STORY_FLOOR = { pre: 36, time: 36, address: 36, note: 40, message: 40, date: 50, venue: 62, heading: 58, names: 100 };
const isStory = (tid) => !!tplById(tid)?.story && tplById(tid).id === tid;

/** The details a story needs, from the sample wording, the story's own defaults and anything given. */
const LABEL_OF = { invite_label: 'invite_hosts', compliments_label: 'compliments' };
function storyFields(t, given = {}) {
  // a birthday (or any occasion but a wedding) brings its own sample wording; weddings share the common one
  const base = t.story.sample ? { ...t.story.sample } : { ...(STORIES.data?.sample?.fields || {}) };
  return { ...(t.story.defaults || {}), ...base, ...given };
}
const shortName = (full) => {
  const w = String(full || '').replace(/\(.*?\)/g, ' ').trim().split(/\s+/).filter(Boolean);
  return w.find((x) => !QI_SHORT_SKIP.test(x)) || w[0] || '';
};

/** One page of a story from its scene definition and the details. Returns null when the page would be empty. */
function storyPage(t, sd, fields, ev) {
  const p = makeScene(ev || (t.story.sample && t.story.occasions?.[0]) || 'wedding', t.id, 'story');
  p.name = sd.id === 'events' ? fields.title || 'Event' : ({ bismillah: 'Bismillah', invite: 'Invitation', couple: 'The couple', groom: 'The groom', bride: 'The bride', save: 'Save the date', closing: 'Closing', dua: 'Dua', details: 'The details' }[sd.id] || sd.id);
  p.story = { id: sd.id };
  const bgId = 'bg_' + sd.id;
  if (sd.film) { // a film scene: drawn, or on one of the existing painted videos
    p.media = sd.video ? { [bgId]: { kind: 'video', src: 'lib:' + sd.video.file, name: t.name, w: 540, h: 960, text: sd.area, textFull: sd.areaFull, tone: sd.tone || 'light', from: sd.video.from, until: sd.video.until, hd: sd.video.hd } } : {};
    p.bg = { kind: 'film', film: sd.film, scene: sd.scene, ...(sd.video ? { media: bgId } : {}) };
  }
  else {
    p.media = {
      [bgId]: { kind: 'video', src: 'lib:' + sd.bg.file, name: t.name, w: 540, h: 960, text: sd.area, textFull: sd.areaFull, tone: 'light', from: sd.bg.from, until: sd.bg.until, hold: sd.bg.hold, speed: sd.bg.speed, hd: sd.bg.hd },
    };
    p.bg = { kind: 'video', media: bgId, dim: 0, frame: false };
  }
  p.dur = sd.dur; p.textDelay = sd.delay; p.reveal = sd.reveal; p.motion = 'video';
  if (sd.palette) p.palette = sd.palette;
  const els = [];
  const legacy = TEXT_RULES.legacy;
  for (let it of storyFlowRules(sd.flow)) {
    if (it.kind === 'divider') { if (els.length && els[els.length - 1].type !== 'decor') els.push(newDecorEl('divider', true)); continue; }
    const text = it.keys.map((k) => String(fields[k] ?? '').trim()).filter(Boolean).join(it.join || '\n');
    if (!text) continue;
    // a heading line ("INVITED BY", "WITH BEST COMPLIMENTS FROM") goes with the line it introduces: none without it
    if (it.keys.every((k) => LABEL_OF[k]) && it.keys.every((k) => !String(fields[LABEL_OF[k]] ?? '').trim())) continue;
    if (it.joiner && !els.some((e) => e.type === 'text' && e.role === 'names')) continue; // "with" needs a name before it
    // a line meant for a few words (the families in script) that turns out long is set as readable text instead
    const long = it.longRole && text.length > 40;
    const el = newTextEl(long ? it.longRole : it.role, text);
    styleForTemplate(el, t.id);
    el.fontKey = long ? ROLES[it.longRole].fontKey : it.fontKey;
    // capitals only for short lines: a long address or message in capitals wraps into more lines
    el.upper = !!it.upper && (legacy || text.split('\n').every((l) => l.length <= CAPS_MAX));
    if (it.weight) el.weight = it.weight;
    if (it.role === 'date') el.block = false;
    // a second date line (the Hijri date) is quieter than the date itself: it becomes a small line of its own
    if (!legacy && it.role === 'date' && text.includes('\n')) {
      const [d1, ...more] = text.split('\n'); el.text = d1; el.upper = !!it.upper && d1.length <= CAPS_MAX;
      it = { ...it, _extra: newTextEl('time', more.join(' ')) };
    }
    if (it.role === 'venue') el.weight = 600; // the hall name reads as a heading: larger, semi-bold, in the accent colour
    // the size from one hierarchy (legacy: Quick Invitations' pixel size), through the Studio's own font rules
    const probe = { ...el, scale: 1 };
    const fam = resolveFont(p, probe);
    el.scale = it.size ? Math.max(0.45, Math.min(2.6, (long ? STORY_SIZE.message : it.size) / baseSize(p, probe, fam))) : 1;
    if (legacy && it.role === 'venue') el.scale *= 1.2;
    // never start a line small: it must read on a phone screen (the layout still shrinks only down to the role minimum)
    const floor = STORY_FLOOR[it.role] || 36, eff = baseSize(p, el, fam);
    if (eff < floor) el.scale *= floor / eff;
    els.push(el);
    if (it._extra) { const x = it._extra; styleForTemplate(x, t.id); x.upper = false; const fx = resolveFont(p, { ...x, scale: 1 }); x.scale = STORY_SIZE.time / baseSize(p, { ...x, scale: 1 }, fx); els.push(x); }
  }
  while (els.length && els[els.length - 1].type === 'decor') els.pop();
  if (sd.pictureOnly) p.pictureOnly = true; // the words are painted into the video
  else if (!els.some((e) => e.type === 'text')) return null;
  const under = [];
  for (const pic of sd.pictures || []) {
    const id = uid('md');
    const behind = pic.kind === 'wash' || pic.kind === 'pop';
    p.media[id] = { kind: 'image', src: 'lib:' + pic.file, name: pic.kind === 'art' ? 'Calligraphy' : behind ? 'Soft light' : 'Illustration', w: pic.w, h: pic.h };
    // calligraphy and pictures sit fully inside the frame (the text area steps around them)
    const { W: FW, H: FH } = FORMATS.story, py = behind ? pic.y : clamp(pic.y, FH * 0.045, FH - pic.h - FH * 0.045), px = behind ? pic.x : clamp(pic.x, 0, FW - pic.w);
    const el = { id: uid('m'), type: 'media', media: id, x: px, y: py, w: pic.w, h: pic.h, scale: 1, auto: false, story: pic.kind };
    if (behind) { el.behind = true; under.push(el); continue; }
    // calligraphy inside the words' area joins the text block (above or below the words), so the two never collide
    const A = sd.area && { x: sd.area[0] * FW, y: sd.area[1] * FH, w: (sd.area[2] - sd.area[0]) * FW, h: (sd.area[3] - sd.area[1]) * FH };
    // every piece of calligraphy on a page with words joins the stack (a roundel and a Bismillah never sit on each other)
    const hasArt2 = (sd.pictures || []).filter((q) => q.kind === 'art').length > 1;
    if (pic.kind === 'art' && A && (hasArt2 || overlapArea(A, { x: px, y: py, w: pic.w, h: pic.h }) > 0.3 * pic.w * pic.h)) {
      Object.assign(el, { auto: true, inFlow: true });
      const firstText = els.findIndex((e) => e.type === 'text');
      if (py + pic.h / 2 < A.y + A.h / 2) els.splice(Math.max(0, firstText), 0, el); else els.push(el);
    } else els.push(el);
  }
  // calligraphy that joined the words needs room of its own: the area grows upward by its height (never past the top margin)
  const artH = els.filter((e) => e.type === 'media' && e.inFlow).reduce((a, e) => a + e.h + 30, 0);
  if (artH) {
    // a design can set areaTop: the highest the words may climb (the inside of a board drawn on the picture)
    const top = Math.max(0.045, sd.areaTop ?? 0);
    const m = p.media[bgId], FH = FORMATS.story.H, grow = (t) => t && [t[0], Math.max(top, Math.min(t[1], t[3] - (t[3] - t[1]) - artH / FH)), t[2], t[3]];
    m.text = grow(m.text); m.textFull = grow(m.textFull);
  }
  if (sd.valign) p.valign = sd.valign; // words from the top of their area, not centred
  // painted ornaments a design places on this page (roses, lanterns, a pavilion, the couple), drawn under the words in
  // their order; when / unless (page title patterns) pick a pose per event: the Nikah chairs, the Walima sofa
  const title = String(fields.title || '');
  const orns = (sd.ornaments || []).filter((o) => DECOR[o.kind] && (!o.when || new RegExp(o.when, 'i').test(title)) && !(o.unless && new RegExp(o.unless, 'i').test(title)))
    .map((o) => ({ id: uid('d'), type: 'decor', kind: o.kind, color: 'auto', x: o.x, y: o.y, w: o.w, h: (o.w * DECOR[o.kind].h) / DECOR[o.kind].w, scale: 1, auto: false, inFlow: false,
      ...(o.fx ? { fx: o.fx } : {}), ...(o.loop ? { fxLoop: o.loop } : {}), ...(o.behind ? { behind: true } : {}), ...(o.clear === false ? { keepClear: false } : {}), ...(o.alpha != null ? { alpha: o.alpha } : {}) }));
  els.unshift(...under); // drawn first, under the words
  els.unshift(...orns);
  p.elements = els;
  if (sd.speed > 1) for (const e of els) if (e.type === 'text') e.fxOpt = { ...(e.fxOpt || {}), speed: sd.speed }; // a short cut: lines arrive faster, reading time unchanged
  const mo = t.story.motion; // a design's own motion: a style, its picks per kind of line, its own page animations
  if (mo && MOTION_STYLES[mo.style]) {
    applyMotionStyle(p, mo.style);
    if (mo.objects) p.objects = mo.objects.map(([oid, amount]) => ({ id: oid, amount }));
    if (sd.objects) p.objects = sd.objects.map((o) => ({ amount: 'medium', ...o })); // this page's own (a calendar, glitter fountains from its urns)
    for (const e of els) if (e.type === 'text' && mo.text?.[e.role] && TEXT_FX[mo.text[e.role]]) e.fx = mo.text[e.role];
    if (mo.hold) for (const e of els) if (e.type === 'text' && mo.hold[e.role]) e.fxHold = mo.hold[e.role];
    if (mo.exit && EXIT_FX[mo.exit]) p.fxOut = mo.exit; // the words leave the page
    if (mo.pic && PIC_FX[mo.pic]) p.picFx = mo.pic; // the calligraphy arrives
    if (mo.picLoop && PIC_LOOP[mo.picLoop]) p.picLoop = mo.picLoop; // and moves gently while it is read
    if (mo.weights) for (const e of els) if (e.type === 'text' && mo.weights[e.role] && e.role !== 'venue') e.weight = mo.weights[e.role]; // a light supporting font (Montserrat Light)
    return tidyStoryPage(p);
  }
  return autoMotion(tidyStoryPage(p));
}

function storyEventDef(t, title) {
  const ev = t.story.events; if (!ev) return null;
  const tl = String(title || '').toLowerCase();
  return ev.variants.find((v) => v.match.split('|').some((k) => k && tl.includes(k))) || ev.base;
}

/** All pages of a story. events: [{ title, date, time, venue, address1, address2 }]. */
function storyPages(tid, given = {}, events = null) {
  const t = tplById(tid);
  const fields = storyFields(t, given);
  const evs = events && events.length ? events : STORIES.data?.sample?.events || [];
  const pages = [];
  for (const sd of t.story.scenes) {
    if (sd.id === 'events') {
      for (const e of evs) {
        const def = storyEventDef(t, e.title);
        const pg = def && storyPage(t, { ...def, id: 'events' }, { ...fields, ...e }, /walima|valima/i.test(e.title || '') ? 'walima' : /nikah/i.test(e.title || '') ? 'nikah' : 'wedding');
        if (pg) pages.push(...splitWhenFull(pg));
      }
      continue;
    }
    const pg = storyPage(t, sd, fields);
    if (pg) pages.push(...splitWhenFull(pg));
  }
  // a design's own motion, page by page: camera moves and transitions take turns from its lists
  const mo = t.story.motion;
  if (mo) pages.forEach((p, i) => {
    if (mo.cams?.length) p.camera = { ...(p.camera || {}), preset: { id: mo.cams[i % mo.cams.length], intensity: mo.camIntensity ?? 0.5 } };
    if (mo.transitions?.length && i < pages.length - 1) p.transition = { id: mo.transitions[i % mo.transitions.length], dur: mo.transitionDur ?? 1.1 };
  });
  return pages;
}

/** Story details from a read card (11b-cardread), so "Read my card" fills a whole story. */
function storyFromCard(c) {
  if (!TEXT_RULES.legacy) return storyFromCardRules(c);
  const strip = (s) => String(s || '').replace(/^\s*(s\s*\/\s*o|d\s*\/\s*o|son of|daughter of)\s*/i, '').trim();
  const f = {};
  if (c.groom_name) { f.groom_name = c.groom_name; f.groom_short = shortName(c.groom_name); }
  if (c.bride_name) { f.bride_name = c.bride_name; f.bride_short = shortName(c.bride_name); }
  if (c.groom_parents) f.groom_father = strip(c.groom_parents);
  if (c.bride_parents) f.bride_father = strip(c.bride_parents);
  if (c.hosts) f.invite_hosts = c.hosts;
  if (c.message) { const m = String(c.message).trim(); const cut = m.length > 44 ? m.lastIndexOf(' ', Math.ceil(m.length / 2)) : -1; f.invite_line1 = cut > 0 ? m.slice(0, cut) : m; f.invite_line2 = cut > 0 ? m.slice(cut + 1) : ''; }
  if (c.note) f.compliments = String(c.note).replace(/^\s*with\s+(best\s+)?compliments\s+(from)?\s*:?\s*/i, '').trim();
  for (const k of ['groom_nickname', 'bride_nickname', 'save_days', 'save_dates']) f[k] = '';
  const events = (c.functions || []).filter((fn) => Object.values(fn).some((v) => String(v).trim())).map((fn) => {
    const [a1, ...rest] = String(fn.address || '').split(/,\s*(?=[^,]+$)/);
    return { title: fn.name || 'Wedding', date: fn.date || '', time: fn.time || '', venue: fn.venue || '', address1: a1 || '', address2: rest.join(', ') };
  });
  if (events.length) { f.save_dates = events.map((e) => e.date).filter(Boolean).join(' & '); }
  return { fields: f, events };
}

/** Our own rules: a tidied card, parents split into their honorific and name, the message kept whole. */
function storyFromCardRules(card) {
  const c = tidyCard(card);
  // nothing about the sample family may show on a real card: every personal line starts empty
  const f = Object.fromEntries(['groom_name', 'groom_short', 'groom_nickname', 'groom_father', 'groom_parents_label', 'bride_name', 'bride_short', 'bride_nickname',
    'bride_father', 'bride_parents_label', 'invite_hosts', 'compliments', 'save_days', 'save_dates'].map((k) => [k, '']));
  for (const who of ['groom', 'bride']) {
    const n = c[who + '_name'];
    if (n) { f[who + '_name'] = n; f[who + '_short'] = shortName(n); }
    if (c[who + '_parents']) {
      const pr = splitParents(c[who + '_parents']);
      f[who + '_father'] = pr.name;
      f[who + '_parents_label'] = pr.label; // '' when the card names no "Mr. & Mrs.": never the sample's wording
    }
  }
  if (c.hosts) f.invite_hosts = c.hosts;
  if (c.message) { f.invite_line1 = c.message; f.invite_line2 = ''; }
  // the hosts are the sending side's parents: when that side's parents aren't named, they come from the hosts
  const side = c.host_side === 'bride' ? 'bride' : 'groom';
  if (c.hosts && !f[side + '_father']) { const pr = splitParents(c.hosts); if (pr.label) { f[side + '_father'] = pr.name; f[side + '_parents_label'] = pr.label; } }
  if (!c.message) f.invite_line2 = side === 'bride' ? 'at the wedding of their daughter' : 'at the wedding of their son';
  if (c.note) f.compliments = String(c.note).replace(/^\s*with\s+(best\s+)?compliments\s+(from)?\s*:?\s*/i, '').trim();
  // a couple card with one name only: no "with" hanging on its own
  if (!f.groom_short || !f.bride_short) f.couple_joiner = '';
  const events = (c.functions || []).map((fn) => {
    const parts = String(fn.address || '').split(/,\s*/).filter(Boolean);
    // the city on its own line when the address is long enough to need two
    const a2 = parts.length > 1 && String(fn.address).length > 28 ? parts.pop() : '';
    return { title: fn.name || 'Wedding', date: fn.date || '', time: fn.time || '', venue: fn.venue || '', address1: parts.join(', '), address2: a2 };
  });
  if (events.length) Object.assign(f, saveFromEvents(events));
  return { fields: f, events };
}

const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
/**
 * The save-the-date made from the functions when the card has none of its own (Quick Invitations' rule): their names
 * over one short line of dates, "Nikah & Valima" over "9th & 11th December 2026" ("30th November & 2nd December
 * 2026" across two months), and "Save the Date" for a single function. Dates that can't be read are joined as given.
 */
function saveFromEvents(events) {
  const out = {}, dated = events.filter((e) => String(e.date || '').trim());
  out.save_title = events.length > 1 ? 'Save the Dates' : 'Save the Date';
  // the functions' names, short ("Nikah Ceremony" -> "Nikah"), when they fit one line
  const names = [...new Set(events.map((e) => String(e.title || '').replace(/\s+(ceremony|function|reception|party|night)$/i, '').trim()).filter(Boolean))];
  const joined = names.length > 1 ? names.slice(0, -1).join(', ') + ' & ' + names[names.length - 1] : names[0] || '';
  out.save_days = names.length && names.length <= 3 && joined.length <= 28 ? joined : '';
  const ds = dated.map((e) => parseDate(String(e.date).split('\n')[0]));
  if (ds.length && ds.every(Boolean) && ds.every((d) => d.year === ds[0].year)) {
    const parts = ds.map((d) => ({ day: ordinal(+d.day), month: d.month }));
    // days of the same month share it: "30th November, 2nd & 4th December 2026"
    const groups = [];
    for (const x of parts) { const g = groups[groups.length - 1]; if (g && g.month === x.month) g.days.push(x.day); else groups.push({ month: x.month, days: [x.day] }); }
    const amp = (xs) => (xs.length > 1 ? xs.slice(0, -1).join(', ') + ' & ' + xs[xs.length - 1] : xs[0]);
    const strs = groups.map((g) => `${amp(g.days)} ${g.month}`);
    out.save_dates = (strs.length > 1 ? strs.slice(0, -1).join(', ') + ', ' + strs[strs.length - 1] : strs[0]) + (ds[0].year ? ` ${ds[0].year}` : '');
  } else out.save_dates = dated.map((e) => String(e.date).split('\n')[0]).join(' & ');
  return out;
}

/** Every page that can't hold its words is split (stories only; other pages are left as they are). */
function splitFullPages(pages) {
  return pages.flatMap((p) => (p.story && p.format === 'story' ? splitWhenFull(p) : [p]));
}

/** A page whose words don't fit even at their smallest readable size becomes two pages with the same picture,
 *  split between lines (never inside one), so nothing is squeezed below a size a phone can read. */
function splitWhenFull(p) {
  if (TEXT_RULES.legacy) return [p];
  try { layoutScene(p); } catch { return [p]; }
  if (!p._fit?.overflow) return [p];
  const flow = p.elements.filter((e) => !e.behind && (e.type === 'text' || e.inFlow || (e.type === 'decor' && e.inFlow)));
  const texts = flow.filter((e) => e.type === 'text');
  if (texts.length < 2) return [p];
  const hOf = (e) => (e._box ? e._box.h : 0);
  const total = flow.reduce((a, e) => a + hOf(e), 0);
  let acc = 0, cut = 1;
  for (let i = 0; i < flow.length; i++) { acc += hOf(flow[i]); if (acc >= total / 2) { cut = Math.max(1, Math.min(flow.length - 1, i + 1)); break; } }
  while (cut < flow.length && flow[cut].type === 'decor') cut++; // a divider never starts a page
  const firstHalf = new Set(flow.slice(0, cut)), secondHalf = new Set(flow.slice(cut));
  if (!secondHalf.size || ![...secondHalf].some((e) => e.type === 'text')) return [p];
  const strip = (pg) => JSON.parse(JSON.stringify(pg, (k, v) => (k.startsWith('_') ? undefined : v)));
  const a = strip(p), b = strip(p);
  const keep = (pg, set) => { pg.elements = pg.elements.filter((e, i) => p.elements[i].behind || set.has(p.elements[i]) || !flow.includes(p.elements[i])); };
  keep(a, firstHalf); keep(b, secondHalf);
  while (b.elements.length && b.elements[0].type === 'decor' && !b.elements[0].behind) b.elements.shift();
  b.id = uid('p'); b.elements.forEach((e) => (e.id = uid(e.type[0])));
  b.name = `${p.name} (continued)`;
  return [a, ...splitWhenFull(b)];
}
