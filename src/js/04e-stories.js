// ───────────────────────────── animated stories (from Quick Invitations) ─────────────────────────────
// Each story is a run of pages: Bismillah, invitation, couple, groom, bride, one page per event, save the date,
// closing. Every page plays its own painted video background from a set point, keeps its words in the part of the
// picture meant for them, waits for the background's own moment (doors opening…) and brings words in with a soft
// blur, like Quick Invitations. Data: media/qi/stories.json (tools/import_qi_stories.py). Everything stays editable.

const STORIES = { data: null, ready: null };
// Stories that still need a fix wait on the review page (#review) instead of the gallery. fc_story_ivory: on the groom
// page the parents' line crosses the painted couple's heads (a face in the background, which the checks cannot see).
const STORY_REVIEW = new Set(['fc_story_ivory']);

const QI_SHORT_SKIP = /^(mohammed|mohammad|muhammad|mohd\.?|md\.?|syed|syeda|sayed|sayyed|mir|mirza|shaik|shaikh|sheikh|mr\.?|mrs\.?|miss|ms\.?|dr\.?|hafiz|hafiza|janab|mohtarma)$/i;

function storyTemplate(s) {
  const area = s.posterArea || [0.15, 0.2, 0.85, 0.6];
  return {
    id: s.id, name: s.name, collection: 'Animated Stories', style: 'Animated story', status: STORY_REVIEW.has(s.source) ? 'review' : 'live', premium: true,
    layout: `${s.scenes.length - 1 + (s.events ? 1 : 0)}+ animated scenes, one per event`, story: s, formats: ['story'],
    events: ['wedding', 'nikah', 'walima', 'engagement'], colors: ['ivory', 'gold'], blurb: s.description,
    fonts: s.fonts, art: 'media/' + s.poster,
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

function loadStories() {
  return fetch('media/qi/stories.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d || !Array.isArray(d.stories)) return null;
      STORIES.data = d;
      if (!COLLECTIONS.includes('Animated Stories')) COLLECTIONS.unshift('Animated Stories');
      // first in the gallery: the animated stories are the headline designs
      TEMPLATES.unshift(...d.stories.filter((s) => !TEMPLATES.some((t) => t.id === s.id)).map(storyTemplate));
      return d;
    })
    .catch(() => null);
}
STORIES.ready = loadStories();

const STORY_FLOOR = { pre: 36, time: 36, address: 36, note: 40, message: 40, date: 50, venue: 62, heading: 58, names: 100 };
const isStory = (tid) => !!tplById(tid)?.story && tplById(tid).id === tid;

/** The details a story needs, from the sample wording, the story's own defaults and anything given. */
function storyFields(t, given = {}) {
  const base = { ...(STORIES.data?.sample?.fields || {}) };
  return { ...(t.story.defaults || {}), ...base, ...given };
}
const shortName = (full) => {
  const w = String(full || '').replace(/\(.*?\)/g, ' ').trim().split(/\s+/).filter(Boolean);
  return w.find((x) => !QI_SHORT_SKIP.test(x)) || w[0] || '';
};

/** One page of a story from its scene definition and the details. Returns null when the page would be empty. */
function storyPage(t, sd, fields, ev) {
  const p = makeScene(ev || 'wedding', t.id, 'story');
  p.name = sd.id === 'events' ? fields.title || 'Event' : ({ bismillah: 'Bismillah', invite: 'Invitation', couple: 'The couple', groom: 'The groom', bride: 'The bride', save: 'Save the date', closing: 'Closing', dua: 'Dua' }[sd.id] || sd.id);
  p.story = { id: sd.id };
  const bgId = 'bg_' + sd.id;
  p.media = {
    [bgId]: { kind: 'video', src: 'lib:' + sd.bg.file, name: t.name, w: 540, h: 960, text: sd.area, textFull: sd.areaFull, tone: 'light', from: sd.bg.from, until: sd.bg.until, hd: sd.bg.hd },
  };
  p.bg = { kind: 'video', media: bgId, dim: 0, frame: false };
  p.dur = sd.dur; p.textDelay = sd.delay; p.reveal = sd.reveal; p.motion = 'video';
  if (sd.palette) p.palette = sd.palette;
  const els = [];
  for (const it of sd.flow) {
    if (it.kind === 'divider') { if (els.length && els[els.length - 1].type !== 'decor') els.push(newDecorEl('divider', true)); continue; }
    const text = it.keys.map((k) => String(fields[k] ?? '').trim()).filter(Boolean).join('\n');
    if (!text) continue;
    const el = newTextEl(it.role, text);
    styleForTemplate(el, t.id);
    el.fontKey = it.fontKey; el.upper = !!it.upper;
    if (it.role === 'date') el.block = false;
    if (it.role === 'venue') el.weight = 600; // the hall name reads as a heading: larger, semi-bold, in the accent colour
    // Quick Invitations' pixel size, through the Studio's own font rules (scripts, capitals) so it lands the same
    const probe = { ...el, scale: 1 };
    const fam = resolveFont(p, probe);
    el.scale = it.size ? Math.max(0.45, Math.min(2.6, it.size / baseSize(p, probe, fam))) : 1;
    if (it.role === 'venue') el.scale *= 1.2;
    // never start a line small: it must read on a phone screen (the layout still shrinks only down to the role minimum)
    const floor = STORY_FLOOR[it.role] || 36, eff = baseSize(p, el, fam);
    if (eff < floor) el.scale *= floor / eff;
    els.push(el);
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
    const m = p.media[bgId], FH = FORMATS.story.H, grow = (t) => t && [t[0], Math.max(0.045, Math.min(t[1], t[3] - (t[3] - t[1]) - artH / FH)), t[2], t[3]];
    m.text = grow(m.text); m.textFull = grow(m.textFull);
  }
  els.unshift(...under); // drawn first, under the words
  p.elements = els;
  return p;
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
        if (pg) pages.push(pg);
      }
      continue;
    }
    const pg = storyPage(t, sd, fields);
    if (pg) pages.push(pg);
  }
  return pages;
}

/** Story details from a read card (11b-cardread), so "Read my card" fills a whole story. */
function storyFromCard(c) {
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
