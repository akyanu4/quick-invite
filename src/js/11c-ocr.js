// ───────────────────────── read a card on the device (no AI key) ─────────────────────────
// Tesseract (served from /vendor/tess) reads the words; parseCardLines() sorts them into the same
// card shape /api/read-card returns. Names in script fonts often can't be read, so they're flagged for typing.

let tessWorker = null;
function loadScript(src) {
  return new Promise((ok, no) => {
    if ([...document.scripts].some((s) => s.src.endsWith(src))) return ok();
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('The card reader could not be loaded. Check your internet and try again.'));
    document.head.appendChild(s);
  });
}
async function getTess(onStatus) {
  if (tessWorker) return tessWorker;
  onStatus && onStatus('Getting the reader ready (first time only)…');
  await loadScript('/vendor/tess/tesseract.min.js');
  const base = new URL('/vendor/tess/', location.href).href;
  tessWorker = await window.Tesseract.createWorker('eng', 1, {
    workerPath: base + 'worker.min.js', corePath: base, langPath: base.replace(/\/$/, ''), gzip: true, workerBlobURL: false,
  });
  return tessWorker;
}

/** Grey, light-on-dark turned dark-on-light, stretched contrast, long side 2000px: reads much better. */
async function ocrPrep(dataUrl) {
  const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = dataUrl; });
  const k = 2000 / Math.max(img.width, img.height);
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height), px = d.data, n = px.length / 4;
  const lum = new Uint8Array(n), hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) { const v = Math.round(0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]); lum[i] = v; hist[v]++; }
  const at = (q) => { let s = 0; for (let v = 0; v < 256; v++) { s += hist[v]; if (s >= q * n) return v; } return 255; };
  const inv = at(0.5) < 128, lo = at(0.01), hi = at(0.99), span = Math.max(1, hi - lo);
  for (let i = 0; i < n; i++) {
    let v = Math.min(255, Math.max(0, ((lum[i] - lo) * 255) / span));
    if (inv) v = 255 - v;
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v;
  }
  g.putImageData(d, 0, 0);
  return c;
}

/** Reads every photo; returns lines top to bottom: { text, h (line height px), conf }. */
async function readOnDevice(photos, onStatus) {
  const w = await getTess(onStatus);
  const all = [];
  for (let i = 0; i < photos.length; i++) {
    onStatus && onStatus(photos.length > 1 ? `Reading card ${i + 1} of ${photos.length}…` : 'Reading your card…');
    const { data } = await w.recognize(await ocrPrep(photos[i]), {}, { blocks: true });
    for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) {
      all.push({ text: l.text.trim(), h: l.bbox.y1 - l.bbox.y0, conf: l.confidence, card: i });
    }
  }
  return all;
}

// ---- sorting read lines into card details ----
const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const RX = {
  bis: /bismillah|bismil|in the name of allah|hir ?rahman/i,
  date: new RegExp(`\\b(${MONTHS})\\b|\\b(mon|tues|wednes|thurs|fri|satur|sun)day\\b|\\b\\d{1,2}[./-]\\d{1,2}[./-]\\d{2,4}\\b`, 'i'),
  time: /\b\d{1,2}([:.]\d{2})?\s*(a\.?m\.?|p\.?m\.?)|\b(after|before)\s+(fajr|zuhr|zohar|asr|maghrib|isha|juma|jumma)\b|\bonwards\b|\bnoon\b|\bdinner follows\b/i,
  fn: /^(the\s+)?(nikah|nikkah|walima|valima|mehndi|mehendi|haldi|sangeet|manjha|sanchaq|sachaq|reception|baraat|barat|engagement|mangni|dinner|lunch|jumagi|chauthi|wedding|shaadi|marriage|aqeeqah|aqiqa)(\s+(ceremony|dinner|lunch|reception|function|party))?$/i,
  venue: /\b(hall|halls|garden|gardens|palace|masjid|mosque|function|convention|centre|center|hotel|banquet|residence|lawns?|club|resort|farm|farms|mahal|manzil|plaza|marriott|novotel|taj|itc|hyatt|venue)\b/i,
  addr: /\b(road|rd|street|st|nagar|colony|x ?roads|cross|hills|near|opp|plot|h\.? ?no|lane|hyderabad|secunderabad|telangana|bangalore|bengaluru|mumbai|chennai|delhi|pune|layout|phase|sector|block|circle|chowk|bazar|bazaar)\b|\b\d{6}\b/i,
  parents: /^(s\/o|d\/o|w\/o|son of|daughter of|grand ?son of|grand ?daughter of)\b/i,
  hosts: /^(mr|mrs|janab|jb|alhaj|al-haj|haji|hajji|dr|late|begum|syed|mohd)\b.*(\b(mr|mrs|khan|sahab|saheb|family|hussain|ali|ahmed|rahman|siddiqui|begum)\b)|\bfamily$/i,
  msg: /\b(request|requests|pleasure|cordially|invite|invites|invited|solicit|presence|honou?r|company|join us|together with|celebrate|grace the occasion|auspicious|wedding of|marriage of|nikah of|walima of|of their (son|daughter)|you'?re invited)\b/i,
  note: /\b(compliments|rsvp|regards|awaiting|no gifts|best wishes|contact|r\.s\.v\.p)\b|\b\d{5}\s?\d{5}\b/i,
  join: /^(&|and|with|weds|wed)$/i,
  blessing: /\b(blessings? of|almighty|inshallah|insha ?allah)\b/i,
};
const titleCase = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/\b[a-z]/g, (m) => m.toUpperCase()).replace(/\b(Of|And|The|At|In|With|To)\b/g, (m) => m.toLowerCase()).replace(/^\w/, (m) => m.toUpperCase()).replace(/\b(Ii|Iii|Iv|Vi|Vii|Viii|Ix)\b/g, (m) => m.toUpperCase()) : s);
const cleanLine = (t) => t.replace(/^\$\/[oO0]/, 'S/O').replace(/\s*[|¦]\s*/g, ' · ').replace(/\s+/g, ' ').replace(/^[^\w&'"(]+|[^\w&.)'"!]+$/g, '').trim();
const looksLikeWords = (t) => {
  const letters = (t.match(/[a-z]/gi) || []).length;
  if (!t.length) return false;
  if (RX.join.test(t) || ((RX.date.test(t) || RX.time.test(t)) && letters >= 2)) return true; // dates and times are mostly digits
  return letters >= 3 && letters / t.replace(/\s/g, '').length > 0.6;
};

function parseCardLines(raw) {
  const tallest = Math.max(0, ...raw.filter((l) => l.conf >= 40).map((l) => l.h));
  const lines = raw.map((l, i) => ({ ...l, i, text: cleanLine(l.text) }))
    .filter((l) => l.text && looksLikeWords(l.text) && (l.conf >= 55 || (l.conf >= 40 && (RX.join.test(l.text) ||
      // big display lines (names) read with less certainty but are still worth showing for checking
      (l.h >= tallest * 0.6 && /^[A-Za-z][A-Za-z'’. -]{3,}$/.test(l.text))))));
  const card = { event: 'custom', bismillah: false, hosts: '', message: '', groom_name: '', groom_parents: '', bride_name: '', bride_parents: '', person_name: '', host_side: 'groom', functions: [], note: '', onDevice: true };
  const all = lines.map((l) => l.text).join(' \n ').toLowerCase();
  const ev = [['nikah', /nikk?ah/], ['walima', /wal[ie]ma|valima/], ['engagement', /engagement|mangni/], ['birthday', /birthday|b'day/], ['anniversary', /anniversary/],
    ['babyshower', /baby shower|godh bharai/], ['housewarming', /house ?warming|griha pravesh|new home/], ['corporate', /conference|launch|summit|annual day|meet-?up|seminar/],
    ['wedding', /wedding|marriage|shaadi|reception|s\/o|d\/o/]].find(([, r]) => r.test(all));
  if (ev) card.event = ev[0];
  if (/nikk?ah/.test(all) && /wal[ie]ma|valima/.test(all)) card.event = 'wedding';
  if (/(wedding|marriage|nikk?ah|walima|valima) of (their|our) (beloved )?daughter|their daughter/.test(all)) card.host_side = 'bride';
  if (card.event === 'custom' && /(their|our) (beloved )?(son|daughter)|grand ?(son|daughter)|s\/o|d\/o/.test(all)) card.event = 'wedding';
  if (/\b(wedding|marriage|shaadi)\b/.test(all) && /reception|mehndi|sangeet|haldi/.test(all)) card.event = 'wedding';

  let fn = null, lastVenue = false, seenHosts = false, seenFn = false;
  const msg = [], names = [], notes = [];
  const newFn = () => (fn = { name: '', date: '', time: '', venue: '', address: '' }, card.functions.push(fn), fn);
  for (const l of lines) {
    const t = l.text;
    if (RX.bis.test(t)) { card.bismillah = true; continue; }
    if (RX.note.test(t)) { notes.push(t); lastVenue = false; continue; }
    if (RX.fn.test(t) && t.split(' ').length <= 4) {
      if (!fn || fn.name || fn.date || fn.venue) newFn();
      fn.name = titleCase(t.replace(/^the\s+/i, '')); seenFn = true; lastVenue = false; continue;
    }
    // a date line may also hold the time ("Saturday, 13 February 2027 · 7:30 PM")
    if (RX.date.test(t) && !RX.msg.test(t)) {
      if (!fn || fn.date) newFn();
      // split off the time wherever it starts ("… 2027 7:30 PM", "… 2027 · After Isha")
      const tm = t.match(/(?:\s+[·\-–,]\s*|\s+at\s+|\s+)((?:\d{1,2}([:.]\d{2})?\s*(?:a\.?m|p\.?m)|(?:after|before)\s+\w+|from\s+\d).*)$/i);
      if (tm && RX.date.test(t.slice(0, tm.index))) { fn.date = t.slice(0, tm.index).replace(/[\s,·]+$/, ''); fn.time = tm[1].trim(); }
      else fn.date = t;
      seenFn = true; lastVenue = false; continue;
    }
    if (RX.time.test(t) && t.length < 50) { if (!fn) newFn(); fn.time = fn.time ? `${fn.time} · ${t}` : t; seenFn = true; continue; }
    if (RX.parents.test(t)) {
      const k = /^(d\/o|daughter|grand ?daughter)/i.test(t) ? 'bride_parents' : 'groom_parents';
      card[k] = card[k] ? `${card[k]} · ${t}` : t; continue;
    }
    if (seenFn && (RX.venue.test(t) || lastVenue || RX.addr.test(t))) {
      if (!fn) newFn();
      if (!fn.venue && RX.venue.test(t) && !lastVenue) {
        const [v, ...rest] = t.split(/,\s*/);
        fn.venue = titleCase(v); if (rest.length) fn.address = rest.join(', ');
        lastVenue = true; continue;
      }
      if (fn.venue || RX.addr.test(t)) { fn.address = fn.address ? `${fn.address}, ${t}` : t; lastVenue = true; continue; }
    }
    lastVenue = false;
    if (RX.blessing.test(t) && !seenHosts) continue;
    if (!seenHosts && !names.length && RX.hosts.test(t) && !RX.msg.test(t)) { card.hosts = t; seenHosts = true; continue; }
    if (RX.msg.test(t) || /^(of|at|to|on)\s+(their|the|our)\b/i.test(t)) { msg.push(t); continue; }
    if (!seenFn) names.push(l);
  }
  card.message = msg.join(' ').slice(0, 160);
  card.note = notes.join(' · ').slice(0, 160);
  // names: the remaining lines before the first function, split at "&" / "with"
  const couple = ['wedding', 'nikah', 'walima', 'engagement'].includes(card.event);
  if (couple) {
    let groups = [[]];
    for (const l of names) { if (RX.join.test(l.text)) groups.push([]); else groups[groups.length - 1].push(l); }
    // no "&" read between two big full names: they are still two people
    if (groups.length === 1) {
      const big = groups[0].filter((l) => l.h >= tallest * 0.7 && l.text.trim().split(/\s+/).length >= 2);
      if (big.length === 2) groups = big.map((l) => [l]);
    }
    const pick = (g) => (g.length ? titleCase(g.sort((a, b) => b.h - a.h).slice(0, 2).sort((a, b) => a.i - b.i).map((l) => l.text).join(' ')) : '');
    const [a, b] = [pick(groups[0] || []), pick(groups[1] || [])];
    const first = card.host_side === 'bride' ? 'bride' : 'groom', second = first === 'bride' ? 'groom' : 'bride';
    card[first + '_name'] = a; card[second + '_name'] = b;
  } else {
    const big = names.filter((l) => l.h >= Math.max(...names.map((x) => x.h), 0) * 0.6);
    card.person_name = titleCase(big.map((l) => l.text).join(' ')).slice(0, 80);
  }
  // the same function read from two cards
  // the same function read from two cards: same date and the same (or a missing) name → one entry
  const out = [];
  for (const f of card.functions) {
    if (!Object.values(f).some(Boolean)) continue;
    const twin = out.find((g) => f.date && g.date.toLowerCase() === f.date.toLowerCase() && (!f.name || !g.name || f.name.toLowerCase() === g.name.toLowerCase()) && (!f.venue || !g.venue || f.venue.toLowerCase() === g.venue.toLowerCase()));
    if (twin) { for (const k of Object.keys(f)) if (!twin[k] && f[k]) twin[k] = f[k]; } else out.push(f);
  }
  card.functions = out;
  return card;
}
