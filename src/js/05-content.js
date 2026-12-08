// ───────────────────────────── events, roles and the scene model ─────────────────────────────

/** Text roles: base style at 1080px width. fontKey picks from the template's pairing. */
const ROLES = {
  arabic: { label: 'Bismillah / Arabic', fontKey: 'arabic', size: 52, weight: 400, colorKey: 'accent', lh: 1.7, min: 30 },
  pre: { label: 'Opening line', fontKey: 'body', size: 28, weight: 400, colorKey: 'muted', ls: 3, upper: true, lh: 1.4, min: 24 },
  heading: { label: 'Event title', fontKey: 'display', size: 44, weight: 500, colorKey: 'accent', ls: 4, upper: true, lh: 1.25, min: 30 },
  message: { label: 'Invitation message', fontKey: 'serifBody', size: 36, weight: 400, colorKey: 'ink', lh: 1.42, min: 28 },
  names: { label: 'Names', fontKey: 'script', size: 120, weight: 400, colorKey: 'accent', lh: 1.12, min: 60 },
  date: { label: 'Date', fontKey: 'display', size: 42, weight: 500, colorKey: 'ink', lh: 1.3, min: 30 },
  time: { label: 'Time', fontKey: 'body', size: 28, weight: 400, colorKey: 'muted', ls: 2.5, upper: true, lh: 1.4, min: 24 },
  venue: { label: 'Venue', fontKey: 'display', size: 46, weight: 600, colorKey: 'accent', lh: 1.25, min: 34 }, // the hall: a heading of its own
  address: { label: 'Address', fontKey: 'body', size: 28, weight: 300, colorKey: 'ink', lh: 1.45, min: 24 },
  note: { label: 'RSVP / note', fontKey: 'body', size: 26, weight: 400, colorKey: 'muted', lh: 1.45, min: 24 },
  custom: { label: 'Text', fontKey: 'serifBody', size: 34, weight: 400, colorKey: 'ink', lh: 1.4, min: 26 },
};
/** Space above each role (px), multiplied by the project's spacing setting. */
const GAP = { arabic: 0, pre: 34, heading: 30, message: 34, names: 30, date: 40, time: 12, venue: 34, address: 10, note: 34, custom: 30, divider: 28, photo: 0 };

const EVENTS = [
  { id: 'wedding', label: 'Wedding', icon: 'rings' },
  { id: 'nikah', label: 'Nikah', icon: 'crescent' },
  { id: 'walima', label: 'Walima', icon: 'dish' },
  { id: 'engagement', label: 'Engagement', icon: 'ring' },
  { id: 'birthday', label: 'Birthday', icon: 'cake' },
  { id: 'anniversary', label: 'Anniversary', icon: 'heart' },
  { id: 'babyshower', label: 'Baby shower', icon: 'baby' },
  { id: 'housewarming', label: 'Housewarming', icon: 'home' },
  { id: 'corporate', label: 'Corporate', icon: 'brief' },
  { id: 'custom', label: 'Other event', icon: 'spark' },
];
const eventById = (id) => EVENTS.find((e) => e.id === id) || EVENTS[EVENTS.length - 1];

const BISMILLAH = 'بِسْمِ ٱللَّٰهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

/** Realistic sample wording per event, in stacking order. Dates use the details form format. */
const SAMPLES = {
  wedding: [
    ['pre', 'Together with their families'],
    ['names', 'Ayesha Fatima\n&\nMohammed Faraz Ali'],
    ['message', 'request the honour of your presence at the celebration of their marriage'],
    ['divider'],
    ['date', 'Saturday, 13 February 2027'],
    ['time', '7:30 PM onwards'],
    ['venue', 'Falaknuma Gardens'],
    ['address', 'Engine Bowli, Falaknuma, Hyderabad'],
    ['note', 'Dinner to follow · With best compliments from the Ali family'],
  ],
  nikah: [
    ['arabic', BISMILLAH],
    ['heading', 'Nikah Ceremony'],
    ['message', 'We solicit your gracious presence and blessings at the Nikah of'],
    ['names', 'Zainab Begum\n&\nSyed Imran Hussain'],
    ['divider'],
    ['date', 'Friday, 12 February 2027'],
    ['time', 'After Asr · 5:30 PM'],
    ['venue', 'Royal Palace Function Hall'],
    ['address', 'Road No. 10, Banjara Hills, Hyderabad'],
  ],
  walima: [
    ['heading', 'Dawat-e-Walima'],
    ['message', 'The pleasure of your company is requested at the Walima reception of'],
    ['names', 'Syed Imran Hussain\n&\nZainab Begum'],
    ['divider'],
    ['date', 'Sunday, 14 February 2027'],
    ['time', '8:00 PM onwards'],
    ['venue', 'Classic Gardens'],
    ['address', 'Paradise Circle, Secunderabad'],
    ['note', 'With best compliments from the Hussain family'],
  ],
  engagement: [
    ['pre', 'Save the date'],
    ['names', 'Sana Mirza\n&\nArif Qureshi'],
    ['message', 'are delighted to announce their engagement and invite you to celebrate with them'],
    ['divider'],
    ['date', 'Sunday, 10 January 2027'],
    ['time', '6:00 PM'],
    ['venue', 'The Golkonda Hotel'],
    ['address', 'Masab Tank, Hyderabad'],
  ],
  birthday: [
    ['pre', "You're invited to"],
    ['names', "Inaaya's 5th Birthday"],
    ['message', 'Join us for cake, games and lots of fun as our little princess turns five'],
    ['date', 'Saturday, 6 March 2027'],
    ['time', '4:00 PM to 7:00 PM'],
    ['venue', 'Fun Zone Party Hall'],
    ['address', 'Tolichowki, Hyderabad'],
    ['note', 'RSVP to the Khan family'],
  ],
  anniversary: [
    ['heading', '25th Wedding Anniversary'],
    ['names', 'Rashid & Nasreen'],
    ['message', 'Twenty-five years of love, laughter and togetherness. Please join us as we celebrate'],
    ['divider'],
    ['date', 'Saturday, 20 March 2027'],
    ['time', '7:00 PM'],
    ['venue', 'Taj Deccan'],
    ['address', 'Road No. 1, Banjara Hills, Hyderabad'],
  ],
  babyshower: [
    ['heading', 'Baby Shower'],
    ['message', 'Please join us for a baby shower honouring'],
    ['names', 'Mehwish Ahmed'],
    ['date', 'Sunday, 7 February 2027'],
    ['time', '11:00 AM'],
    ['venue', 'The Ahmed residence'],
    ['address', 'Mehdipatnam, Hyderabad'],
    ['note', 'Hosted with love by her mother and sisters'],
  ],
  housewarming: [
    ['heading', 'Housewarming'],
    ['names', 'The Qureshi Family'],
    ['message', 'We have moved into our new home and would love you to join us for dinner and duas'],
    ['date', 'Friday, 22 January 2027'],
    ['time', 'After Maghrib · 7:00 PM'],
    ['address', 'Flat 402, Lakeview Residency, Tolichowki, Hyderabad'],
  ],
  corporate: [
    ['pre', 'Deccan Textiles Pvt. Ltd.'],
    ['heading', 'Annual Partners Evening'],
    ['message', 'cordially invites you to an evening of recognition, conversation and dinner'],
    ['date', 'Thursday, 28 January 2027'],
    ['time', '7:00 PM · Business formal'],
    ['venue', 'Hotel Marigold'],
    ['address', 'Greenlands, Begumpet, Hyderabad'],
    ['note', 'Kindly confirm by 20 January'],
  ],
  custom: [
    ['heading', 'Eid Milan'],
    ['names', 'Family Get-together'],
    ['message', 'Join us to celebrate Eid with family and friends over dinner'],
    ['date', 'Sunday, 21 March 2027'],
    ['time', '8:00 PM'],
    ['venue', 'The Siddiqui residence'],
    ['address', 'Malakpet, Hyderabad'],
  ],
};

function newTextEl(role, text) {
  const r = ROLES[role] || ROLES.custom;
  return { id: uid('t'), type: 'text', role, text, fontKey: r.fontKey, font: null, scale: 1, weight: r.weight, color: 'auto', align: 'auto', ls: r.ls || 0, lh: r.lh, upper: !!r.upper, auto: true, x: 0, y: 0, w: 0, panel: false };
}
function newDecorEl(kind, inFlow = false) {
  const d = DECOR[kind];
  return { id: uid('d'), type: 'decor', kind, inFlow, color: 'auto', w: d.w, h: d.h, x: 0, y: 0, auto: inFlow, scale: 1 };
}

function makeScene(eventId, templateId, format = 'card') {
  const t = tplById(templateId);
  const rows = SAMPLES[eventId] || SAMPLES.custom;
  const els = rows.map(([role, text]) => (role === 'divider' ? newDecorEl('divider', true) : newTextEl(role, text)));
  els.forEach((e) => styleForTemplate(e, t.id));
  if (t.monogram) { const i = els.findIndex((e) => e.type === 'text' && e.role !== 'arabic'); els.splice(Math.max(0, i), 0, newDecorEl('monogram', true)); }
  if (!tplFormats(t).includes(format)) format = tplFormats(t)[0];
  return {
    v: 1, id: uid('p'), name: '', event: eventId, template: t.id, variant: 0, format,
    pairing: null, spacing: 1, bg: { kind: 'template', color: '#F8F4EC', asset: null, dim: 0.35 },
    elements: els, assets: {}, media: {}, created: Date.now(), updated: Date.now(),
  };
}

/** Change design while keeping every word and photo the person entered. */
function applyTemplate(scene, templateId, variant = 0) {
  scene.template = templateId; scene.variant = variant; scene.pairing = null;
  const fm = tplFormats(tplById(templateId)); if (!fm.includes(scene.format)) scene.format = fm.includes('story') && scene.format !== 'card' ? 'story' : fm[0];
  if (scene.bg.kind !== 'image') scene.bg.kind = 'template';
  for (const el of scene.elements) if (el.type === 'text') { el.font = null; el.color = 'auto'; el.align = 'auto'; el.auto = true; el.panel = false; styleForTemplate(el, templateId); }
    else { el.color = 'auto'; if (el.type === 'decor' && el.inFlow) el.auto = true; }
  if (scene.motionAuto) autoMotion(scene); // a style picked for the old design follows the new one
}

/** An invitation's name in My invitations: the couple when a page has their names (a story opens with Bismillah). */
function projectTitle(pages) {
  const first = pages[0];
  if (!first.story && (first.name || first.elements.some((e) => e.role === 'names'))) return sceneTitle(first); // a story's pages are named Bismillah, Invitation…
  for (const p of pages) {
    const names = p.elements.filter((e) => e.type === 'text' && e.role === 'names').map((e) => e.text.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
    if (names.length) return names.slice(0, 2).join(' & ');
  }
  return sceneTitle(first);
}
function sceneTitle(scene) {
  const n = scene.elements.find((e) => e.role === 'names');
  const h = scene.elements.find((e) => e.role === 'heading');
  const who = n ? n.text.replace(/\s*\n\s*/g, ' ').trim() : '';
  return scene.name || who || (h && h.text) || eventById(scene.event).label;
}
