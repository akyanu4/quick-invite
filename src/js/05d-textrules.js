// ───────────────────────────── text rules (our own) ─────────────────────────────
// Two jobs, written for this Studio rather than copied from Quick Invitations:
//  1. tidyCard(): cleans what a card reader returns before anyone sees it (relations misread as "DJfo", a parent's
//     name stuck to the bride's, ALL-CAPS names, a Hijri date crammed into the date, the hall and its address in
//     one line, functions out of order or read twice).
//  2. storyFlowRules(): turns a story page's flow (imported from Quick Invitations) into our own text lines, one
//     clear role per line, with sizes from one hierarchy instead of each design's pixel sizes.
// Quick Invitations' rules were the reference; these are the places they caused drift and overlaps here:
//  - every design carried its own pixel sizes (a nickname bigger than the message, "INVITED BY" hosts from 60 to
//    120 px), so the same line jumped size from design to design and page to page;
//  - "S/O", "MRS & MR." and the father's name were three stacked lines, the father's name in the hall-name style;
//  - "Ayaan with Sara" was one line at name size, so "with" was as large as the names;
//  - the invitation message was cut in half by character count and then wrapped again, giving ragged lines;
//  - long addresses and messages were forced into capitals, which made them wrap into more lines.

const TEXT_RULES = { legacy: false }; // legacy: true draws stories with the imported rules (side-by-side tests only)

// ── 1. cleaning a read card ──
const REL_RX = /(^|[\s,(])([DSWdsw])\s*[\/\\|Jjl1I]\s*[fF]?\s*[oO0](?=[\s.,:)]|$)\.?/g;
const fixRelations = (s) => String(s || '').replace(REL_RX, (m, pre, k) => `${pre}${k.toUpperCase()}/o`);
const SPLIT_REL = /\s+(?:([DSW])\/o|(daughter|son|wife)\s+of)\s+/i;
// only a couple's honorifics ("Mr. & Mrs.") become the small line above the name; "Janab" stays with the name
const HONOR_RX = /^\s*((?:mr|mrs|ms|dr|janab|alhaj|al-haj|haji|hajji|begum)\.?\s*(?:&|and)\s*(?:mr|mrs|ms|dr|begum)\.?)\s+/i;
const SMALL_WORDS = /^(of|and|the|at|in|with|to|on|for|a|an|e|ul|un|al|bin|binte|bint)$/i;

/** 'SYED HAMEED ALI' -> 'Syed Hameed Ali'; initials ('S.A.'), 'Md.' and mixed case the card already used stay. */
function smartCase(s) {
  s = String(s || '').trim();
  if (!s || s !== s.toUpperCase() || !/[A-Z]{3}/.test(s)) return s;
  return s.toLowerCase().split(/(\s+|-)/).map((w, i) => {
    if (/^\s+$|^-$/.test(w)) return w;
    if (/^([a-z]\.){1,3}$/i.test(w)) return w.toUpperCase();           // initials
    if (/\d/.test(w)) return w.replace(/(am|pm)$/, (m) => m.toUpperCase());
    if (i && SMALL_WORDS.test(w)) return w;
    if (/^(ii|iii|iv|vi|vii|viii|ix)$/.test(w)) return w.toUpperCase();
    return w[0].toUpperCase() + w.slice(1);
  }).join('');
}
const tidyLine = (s) => fixRelations(String(s || '')).replace(/[‘’]/g, "'").replace(/\s+/g, ' ').replace(/\s+([,.;:)])/g, '$1').replace(/^[\s,;:·\-–]+|[\s,;:·\-–]+$/g, '').trim();
const tidyTime = (s) => tidyLine(s).replace(/\b(\d{1,2})\s*[.:]\s*(\d{2})\s*([ap])\.?\s*m(?:\.|\b)/gi, (m, h, mm, a) => `${h}:${mm} ${a.toUpperCase()}M`)
  .replace(/\b(\d{1,2})\s*([ap])\.?\s*m(?:\.|\b)/gi, (m, h, a) => `${h} ${a.toUpperCase()}M`)
  .replace(/^(after|before|from|at)\b/i, (m) => m[0].toUpperCase() + m.slice(1).toLowerCase())
  .replace(/\b(fajr|zuhr|zohar|asr|maghrib|isha|juma|jumma)\b/gi, (m) => m[0].toUpperCase() + m.slice(1).toLowerCase());
const HIJRI_RX = /hijri|\b1[34]\d\d\b|\bAH\b|raj+ab|sha'?ban|ramadh?an|shawwal|muharram|safar|rabi|jumad|zil|dhul|zul/i;

/** Date: one clean line; a Hijri date in brackets goes on a second, quieter line. */
function tidyDate(s) {
  const lines = String(s || '').split('\n');
  if (lines.length > 1) return lines.map((l) => tidyLine(l)).filter(Boolean).join('\n'); // already tidied
  let d = tidyLine(s);
  const m = d.match(/\(([^)]*)\)/);
  let hijri = '';
  if (m && HIJRI_RX.test(m[1])) { hijri = m[1].trim(); d = d.replace(m[0], ' ').replace(/\s+/g, ' ').replace(/[\s,]+$/, '').trim(); }
  d = d === d.toUpperCase() && /[A-Z]{3}/.test(d) ? smartCase(d) : d;
  return hijri ? `${d}\n${smartCase(hijri)}` : d;
}

/** Cleans one card (the shape both the AI reader and the on-device reader return). Never invents words. */
function tidyCard(card) {
  if (!card) return card;
  const c = { ...card, functions: (card.functions || []).map((f) => ({ ...f })) };
  for (const k of ['hosts', 'message', 'note', 'groom_name', 'bride_name', 'person_name', 'groom_parents', 'bride_parents']) if (k in c) c[k] = tidyLine(c[k]);
  // a parent's name read into the person's own name: "Ayesha Siddiqua D/o Mr. & Mrs. Syed Hameed Ali"
  for (const who of ['groom', 'bride']) {
    const n = c[who + '_name'] || '', m = n.match(SPLIT_REL);
    if (m) {
      c[who + '_name'] = n.slice(0, m.index).trim();
      const rest = n.slice(m.index + m[0].length).trim();
      const rel = (m[1] || m[2] || '').toLowerCase();
      const side = rel === 'd' || rel === 'daughter' ? 'bride' : rel === 's' || rel === 'son' ? 'groom' : who;
      if (rest && !c[side + '_parents']) c[side + '_parents'] = rest;
    }
    c[who + '_name'] = smartCase(c[who + '_name'] || '');
  }
  if (c.person_name) c.person_name = smartCase(c.person_name);
  // the order the functions happen in; the same function read twice (two cards) is one
  const out = [];
  for (const f of c.functions) {
    f.name = smartCase(tidyLine(f.name)); f.date = tidyDate(f.date); f.time = tidyTime(f.time);
    f.venue = tidyLine(f.venue); f.address = tidyLine(f.address);
    if (!f.address && /,/.test(f.venue)) { const [v, ...r] = f.venue.split(/,\s*/); f.venue = v; f.address = r.join(', '); }
    f.venue = smartCase(f.venue); f.address = smartCase(f.address);
    if (!Object.values(f).some((v) => String(v).trim())) continue;
    const key = (x) => `${x.name}|${x.date}`.toLowerCase();
    const twin = out.find((g) => key(g) === key(f) || (f.date && g.date === f.date && f.venue && g.venue.toLowerCase() === f.venue.toLowerCase()));
    if (twin) { for (const k of Object.keys(f)) if (!twin[k] && f[k]) twin[k] = f[k]; } else out.push(f);
  }
  const when = (f) => { const t = Date.parse(String(f.date || '').split('\n')[0].replace(/(\d)(st|nd|rd|th)\b/gi, '$1').replace(/^[a-z]+,?\s+/i, '')); return Number.isFinite(t) ? t : null; };
  if (out.length > 1 && out.every((f) => when(f) !== null)) out.sort((a, b) => when(a) - when(b));
  c.functions = out;
  return c;
}

/** "Mr. & Mrs. Syed Hameed Ali" -> { label: 'MR. & MRS.', name: 'Syed Hameed Ali' }. */
function splitParents(s) {
  const t = tidyLine(String(s || '').replace(/^\s*(s\/o|d\/o|w\/o|son of|daughter of|wife of)\s*/i, ''));
  const m = t.match(HONOR_RX);
  return m ? { label: m[1].toUpperCase().replace(/\s+/g, ' '), name: smartCase(t.slice(m[0].length)) } : { label: '', name: smartCase(t) };
}

// ── 2. a story page's lines ──
// One hierarchy for every 9:16 story (pixels at 1080 × 1920 before the layout grows or shrinks the whole block).
// the hall's name reads as a heading: a third bigger than the date, time and address under it (Quick Invitations' rule)
const STORY_SIZE = { names: 150, fullName: 118, joiner: 62, family: 84, hosts: 72, heading: 84, bigTitle: 112, pre: 38, message: 48, date: 60, time: 44, venue: 80, address: 40, note: 44, families: 78 };
const CAPS_MAX = 30; // a line longer than this is never forced into capitals

/** Our own lines for one flow (from stories.json). Returns [{ role, keys, join, size, fontKey, upper }]. */
function storyFlowRules(flow) {
  if (TEXT_RULES.legacy) return flow;
  const out = [];
  const add = (it, o) => out.push({ kind: 'text', fontKey: it.fontKey, upper: !!it.upper, join: '\n', ...o });
  for (let i = 0; i < flow.length; i++) {
    const it = flow[i];
    if (it.kind === 'divider' || !it.keys) { out.push(it); continue; }
    const k0 = it.keys[0];
    if (k0 === 'groom_short' || (k0 === 'bride_short' && it.keys.length > 1)) { // "Ayaan with Sara": names large, "with" small
      const [a, j, b] = it.keys;
      add(it, { role: 'names', keys: [a], size: STORY_SIZE.names });
      if (j) add(it, { role: 'message', keys: [j], size: STORY_SIZE.joiner, upper: false, joiner: true });
      if (b) add(it, { role: 'names', keys: [b], size: STORY_SIZE.names });
      continue;
    }
    if (/_relation$/.test(k0)) { // "S/O" a quiet line; "MR. & MRS." its own quiet line under it; then the father's name
      add(it, { role: 'pre', keys: [k0], size: STORY_SIZE.pre, upper: true });
      continue;
    }
    if (/_parents_label$/.test(k0)) { add(it, { role: 'pre', keys: it.keys, size: STORY_SIZE.pre }); continue; }
    if (/_father$/.test(k0)) { add(it, { role: 'heading', keys: it.keys, size: STORY_SIZE.family, weight: 500 }); continue; }
    if (k0 === 'invite_line1') { add(it, { role: 'message', keys: it.keys, join: ' ', size: STORY_SIZE.message, upper: false }); continue; }
    if (k0 === 'invite_hosts') { add(it, { role: 'heading', keys: it.keys, size: STORY_SIZE.hosts }); continue; }
    if (/_name$/.test(k0)) { add(it, { role: 'names', keys: it.keys, size: STORY_SIZE.fullName }); continue; }
    if (/_nickname$/.test(k0)) { add(it, { role: 'note', keys: it.keys, size: STORY_SIZE.note, upper: false }); continue; }
    if (k0 === 'save_title') { add(it, { role: 'heading', keys: it.keys, size: STORY_SIZE.bigTitle }); continue; }
    if (k0 === 'compliments') { add(it, { role: 'names', keys: it.keys, size: STORY_SIZE.families, longRole: 'message' }); continue; }
    if (k0 === 'address1') { add(it, { role: 'address', keys: it.keys, size: STORY_SIZE.address, upper: false }); continue; }
    const size = STORY_SIZE[it.role] || it.size || 44;
    add(it, { role: it.role, keys: it.keys, size, upper: it.upper && it.role !== 'message' && it.role !== 'address' });
  }
  return out;
}

// ── 3. a finished story page (also older projects and HD orders made before these rules) ──
const HONOR_PAIR = /^\s*[.,·\-–]*\s*(mr|mrs|ms|dr|janab|alhaj|haji|begum)\.?\s*(&|and)\s*(mr|mrs|ms|dr|begum)\.?(\s|$)/i;
/** Fixes what reads wrong on a page whatever the design: "Mrs. & Mr." on its own line above the name (never said
 *  twice), stray dots at the start of a line, and "INVITED BY" set under the hosts' names. */
function tidyStoryPage(p) {
  if (!p || !p.story || TEXT_RULES.legacy) return p;
  const texts = () => p.elements.filter((e) => e.type === 'text');
  for (const e of texts()) e.text = e.text.replace(/^[\s.,·\-–]+(?=\S)/, '');
  // a label that introduces names comes before them
  const lab = texts().find((e) => /^invited by$/i.test(e.text.trim()));
  if (lab) {
    const i = p.elements.indexOf(lab), host = p.elements.slice(0, i).reverse().find((e) => e.type === 'text');
    if (host && (host.role === 'heading' || host.role === 'names')) { p.elements.splice(i, 1); p.elements.splice(p.elements.indexOf(host), 0, lab); }
  }
  // Rule: "Mrs. & Mr." goes on its own short line and the name on the next, so the name can be set larger.
  // When the page already has an honorific line above the name (the design's "MRS & MR.", or "S/O MRS & MR."),
  // that line carries the card's own wording and the name keeps only the name.
  const HONOR_ONLY = /^\s*(?:([SDW]\/O)\s+)?(mr|mrs|ms|dr|janab|alhaj|haji|begum)\.?\s*(&|and)\s*(mr|mrs|ms|dr|begum)\.?\s*$/i;
  for (const e of texts()) {
    if (!['heading', 'venue', 'names', 'note', 'message'].includes(e.role)) continue;
    const m = e.text.match(HONOR_PAIR);
    const rest = m ? e.text.slice(m[0].length).trim() : '';
    if (!m || !rest) continue;
    const honor = m[0].replace(/^[\s.,·\-–]+/, '').trim().toUpperCase();
    const sc0 = e.scale || 1;
    // the name alone is shorter, so it gets larger (the layout still shrinks the whole block if space runs out)
    e.scale = (e.scale || 1) * Math.min(1.35, Math.sqrt(e.text.length / Math.max(1, rest.length)) * 1.08);
    e.text = rest;
    const i = p.elements.indexOf(e);
    const before = p.elements.slice(0, i).reverse().find((x) => x.type === 'text');
    const lab = before && before.text.match(HONOR_ONLY);
    if (lab) {
      if (!lab[1]) { before.text = honor; continue; }
      // an older "S/O MRS & MR." line: "S/O" stays, the honorific goes on its own line under it
      before.text = lab[1].toUpperCase();
      const hl = newTextEl('pre', honor); styleForTemplate(hl, p.template);
      Object.assign(hl, { upper: true, fontKey: before.fontKey, scale: before.scale });
      p.elements.splice(p.elements.indexOf(e), 0, hl);
      continue;
    }
    const line = newTextEl('pre', honor);
    styleForTemplate(line, p.template); line.upper = true;
    if (before && before.role === 'pre') { line.fontKey = before.fontKey; line.scale = before.scale; }
    p.elements.splice(i, 0, line);
    // only when it really makes the name larger: on a page with little room the extra line can make it smaller
    try {
      const big = () => { layoutScene(p); return e._L ? Math.max(...e._L.lines.map((l) => l.size)) * Math.min(1, (p._fit?.col?.h || 1) / Math.max(1, p._fit?.total || 1)) : 0; };
      const split = big(), sc = e.scale;
      p.elements.splice(p.elements.indexOf(line), 1); e.text = m[0].replace(/^[\s.,·\-–]+/, '').trim() + ' ' + rest; e.scale = sc0;
      const joined = big();
      if (split >= joined) { e.text = rest; e.scale = sc; p.elements.splice(p.elements.indexOf(e), 0, line); }
    } catch {}
  }
  return p;
}
const tidyStoryPages = (pages) => { pages.forEach(tidyStoryPage); return assignVideoLanes(pages); };
