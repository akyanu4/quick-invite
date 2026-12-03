// ───────────────────────────── AI invitation assistant ─────────────────────────────
// Asks the server (/api/assist → Claude) first. If that is unavailable, a built-in assistant
// reads the request for occasion, colours and style and answers from the template library.

const AI = { last: null, busy: false, prompt: '' };
const AI_EXAMPLES = [
  'Royal emerald green and gold Muslim wedding invitation with elegant floral borders',
  'Simple ivory Nikah card with Urdu Bismillah',
  'Modern navy and gold engagement, minimal',
  'Cute pastel baby shower',
  'Formal corporate dinner invitation',
];

const TPL_TAGS = {
  royal_nizami: 'royal nizami mughal arch gold emerald luxury hyderabad skyline palace grand muslim islamic',
  mughal_royal: 'royal mughal jaali lattice arch burgundy gold palace grand rich heritage',
  traditional_indian: 'traditional indian paisley heritage maroon border rich classic desi',
  modern_luxury: 'modern luxury contemporary minimal navy black gold sleek chic elegant',
  minimal_ivory: 'minimal minimalist simple clean ivory cream understated elegant classic',
  floral_blush: 'floral flowers roses blush pink pastel romantic garden soft feminine',
  emerald_lantern: 'islamic muslim lantern lanterns crescent moon night eid emerald festive',
  nikah_arch: 'islamic muslim nikah arch bismillah urdu arabic emerald ivory religious',
  walima_champagne: 'champagne ivory skyline warm classic walima reception hyderabad',
  engagement_rings: 'rings engagement elegant ivory champagne sage leaves delicate',
  birthday_confetti: 'birthday party confetti balloons fun kids cute colourful cheerful',
  anniversary_laurel: 'anniversary laurel royal blue crest classic jubilee',
  baby_clouds: 'baby shower clouds stars pastel cute soft newborn',
  house_sage: 'housewarming home house new sage green earthy',
  corporate_navy: 'corporate business formal office company professional navy clean',
};
const COLOR_WORDS = {
  emerald: '#0F4A3A', green: '#0F4A3A', teal: '#145A5A', sage: '#9DB39A', mint: '#BFE3D3',
  gold: '#C9A45C', golden: '#C9A45C', champagne: '#EFE3CF', ivory: '#F8F4EC', cream: '#FBF3E4', white: '#FAFAF7', pearl: '#F3F1EC',
  blue: '#18295A', navy: '#121B33', 'royal blue': '#18295A', midnight: '#101A36',
  burgundy: '#4E1224', maroon: '#7A1F24', red: '#7A1F24', wine: '#4E1224',
  rose: '#D9A3A0', pink: '#F1C9CF', blush: '#F6E6E3', peach: '#F7D9C8',
  purple: '#4B2A5A', plum: '#2E1733', lavender: '#E5DDEC', lilac: '#F2ECF8', black: '#151515', onyx: '#1B1B1D', magenta: '#7E1F4F', terracotta: '#C27A5A',
};
const EVENT_WORDS = [
  ['nikah', /\bnikah|nikkah\b/], ['walima', /walima|valima|reception/], ['engagement', /engage|mangni|ring ceremony|save the date/],
  ['birthday', /birthday|bday|turns \d|party for (my|our) (son|daughter)/], ['anniversary', /anniversar|jubilee/], ['babyshower', /baby ?shower|godh bharai|newborn/],
  ['housewarming', /house ?warming|new home|griha/], ['corporate', /corporate|office|company|business|conference|launch|seminar/],
  ['custom', /\beid\b|iftar|aqiqah|milad|get.?together|graduation/], ['wedding', /wedding|shaadi|shadi|marriage|barat|baraat/],
];

const WORDING = {
  wedding: [
    { label: 'Formal', pre: 'Together with their families', message: 'request the honour of your presence at the celebration of their marriage' },
    { label: 'With blessings', arabic: BISMILLAH, pre: '', message: 'With the blessings of Almighty Allah, we cordially invite you to the wedding of' },
    { label: 'Warm', pre: 'With joy in our hearts', message: 'we invite you to share in our happiness as we begin our life together' },
  ],
  nikah: [
    { label: 'Traditional', arabic: BISMILLAH, heading: 'Nikah Ceremony', message: 'We solicit your gracious presence and blessings at the Nikah of' },
    { label: 'With duas', arabic: BISMILLAH, heading: 'Nikah', message: 'By the grace of Allah, the Nikah of our beloved children will take place. Your presence and duas are requested.' },
    { label: 'Simple', heading: 'Nikah Ceremony', message: 'Kindly join us for the Nikah of' },
  ],
  walima: [
    { label: 'Formal', heading: 'Dawat-e-Walima', message: 'The pleasure of your company is requested at the Walima reception of' },
    { label: 'Warm', heading: 'Walima Dinner', message: 'Please join us for dinner in celebration of the marriage of' },
    { label: 'With blessings', arabic: BISMILLAH, heading: 'Walima', message: 'With gratitude to Allah, we invite you to the Walima of' },
  ],
  engagement: [
    { label: 'Announcement', pre: 'Save the date', message: 'are delighted to announce their engagement and invite you to celebrate with them' },
    { label: 'Family', pre: 'Two families, one celebration', message: 'Please join us for the engagement ceremony of' },
    { label: 'Short', pre: "We're engaged", message: 'Come celebrate with us' },
  ],
  birthday: [
    { label: 'Kids party', pre: "You're invited to", message: 'Join us for cake, games and lots of fun' },
    { label: 'Elegant', pre: 'Please join us to celebrate', message: 'an evening of dinner, music and good company' },
    { label: 'Milestone', pre: 'Celebrating', message: 'Join us as we mark this special milestone with family and friends' },
  ],
  anniversary: [
    { label: 'Classic', heading: 'Wedding Anniversary', message: 'Please join us as we celebrate years of love, laughter and togetherness' },
    { label: 'Hosted by children', heading: 'Anniversary Celebration', message: 'Their children invite you to celebrate the anniversary of their beloved parents' },
  ],
  babyshower: [
    { label: 'Sweet', heading: 'Baby Shower', message: 'Please join us for a baby shower honouring' },
    { label: 'Family', heading: 'A little one is on the way', message: 'Join us to shower the mother-to-be with love and blessings' },
  ],
  housewarming: [
    { label: 'Warm', heading: 'Housewarming', message: 'We have moved into our new home and would love you to join us for dinner and duas' },
    { label: 'Simple', heading: 'Our New Home', message: 'Please join us for a small get-together at our new home' },
  ],
  corporate: [
    { label: 'Formal', heading: 'Annual Partners Evening', message: 'cordially invites you to an evening of recognition, conversation and dinner' },
    { label: 'Launch', heading: 'Product Launch', message: 'invites you to the launch of our new collection, followed by high tea' },
  ],
  custom: [
    { label: 'Eid', heading: 'Eid Milan', message: 'Join us to celebrate Eid with family and friends over dinner' },
    { label: 'Get-together', heading: 'Family Get-together', message: 'Please join us for an evening of food, laughter and good company' },
  ],
};

function nearestVariant(t, hex) {
  let best = 0, bd = Infinity;
  t.variants.forEach((v, i) => {
    const p = paletteOf(t, i);
    for (const c of [p.bg, p.accent, p.band, p.arch].filter(Boolean)) {
      const a = hexToRgb(c), b = hexToRgb(hex);
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (d < bd) { bd = d; best = i; }
    }
  });
  return { variant: best, dist: bd };
}

function localAssist(prompt, scene) {
  const q = ' ' + prompt.toLowerCase() + ' ';
  let ev = scene?.event || 'wedding';
  for (const [id, re] of EVENT_WORDS) if (re.test(q)) { ev = id; break; }
  const islamic = /muslim|islamic|nikah|walima|bismillah|urdu|arabic|eid|nizami/.test(q) || ['nikah', 'walima'].includes(ev);
  const colors = Object.keys(COLOR_WORDS).filter((w) => new RegExp(`\\b${w}\\b`).test(q));
  const words = q.split(/[^a-z]+/).filter((w) => w.length > 2);
  const ranked = TEMPLATES.filter(isLive).map((t) => {
    let sc = t.events.includes(ev) ? 4 : 0, why = [];
    const tags = TPL_TAGS[t.id] || '';
    const tagSet = new Set(tags.split(' '));
    for (const w of words) if (tagSet.has(w)) { sc += 2; why.push(w); }
    if (islamic && /islamic|muslim|nikah/.test(tags)) sc += 2;
    let variant = 0;
    const main = colors.find((c) => !['gold', 'golden'].includes(c));
    if (main) { const nv = nearestVariant(t, COLOR_WORDS[main]); if (nv.dist < 120) { sc += 3 - nv.dist / 60; variant = nv.variant; why.push(main); } }
    return { id: t.id, variant, score: sc, why: [...new Set(why)] };
  }).sort((a, b) => b.score - a.score).slice(0, 3);
  let pairing = 'royal';
  if (/urdu|arabic|bismillah/.test(q)) pairing = 'urdu';
  else if (/royal|nizami|regal|grand/.test(q)) pairing = 'royal';
  else if (/modern|contemporary|minimal|sleek/.test(q)) pairing = 'modern';
  else if (/traditional|mughal|heritage|classic/.test(q)) pairing = 'traditional';
  else if (/floral|soft|cute|baby|pastel|kids/.test(q)) pairing = 'soft';
  else if (/corporate|business|formal/.test(q)) pairing = 'classic';
  else pairing = tplById(ranked[0].id).pairing;
  const wording = (WORDING[ev] || WORDING.custom).slice().sort((a, b) => (islamic ? (b.arabic ? 1 : 0) - (a.arabic ? 1 : 0) : 0));
  const top = tplById(ranked[0].id), pal = paletteOf(top, ranked[0].variant);
  const tips = [];
  tips.push(`Keep the names as the largest line in ${PAIRINGS[pairing].script}; set dates and venue in ${PAIRINGS[pairing].body || PAIRINGS[pairing].display} so they read at a glance.`);
  if (/floral|flower/.test(q) && !/floral/.test(TPL_TAGS[top.id])) tips.push('For floral borders, add “Floral spray” from Decor and place it in a corner; the check will warn if it touches text.');
  if (/photo|picture/.test(q)) tips.push('Add your photo from the Photo tab; an arch shape suits Mughal and Nizami designs.');
  if (scene) { const n = scene.elements.find((e) => e.role === 'names'); if (n && n.text.replace(/\n/g, ' ').length > 28 && !n.text.includes('\n')) tips.push('Your names are long: put each name on its own line with “&” between, so they stay large.'); }
  tips.push(top.align === 'left' ? 'This design is left aligned; keep every line left aligned for a crisp business look.' : 'A centred, symmetrical layout suits this style; avoid placing text over the arch or ornaments.');
  return {
    source: 'local', event: ev,
    summary: `${eventById(ev).label} · ${colors.length ? colors.join(', ') : 'theme colours'} · ${PAIRINGS[pairing].label.toLowerCase()} typography`,
    templates: ranked.map((r) => ({ id: r.id, variant: r.variant, why: r.why.length ? 'Matches: ' + r.why.slice(0, 4).join(', ') : tplById(r.id).blurb })),
    pairing, colors: [pal.bg, pal.accent, pal.line, pal.ink].filter(Boolean), wording, tips,
  };
}

async function askAssistant(prompt, scene) {
  const catalog = TEMPLATES.filter(isLive).map((t) => ({ id: t.id, name: t.name, style: t.style, events: t.events, variants: t.variants.map((v) => v.name), blurb: t.blurb }));
  try {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 15000);
    const res = await fetch('/api/assist', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt, event: scene?.event, catalog, pairings: Object.keys(PAIRINGS), current: scene ? { template: scene.template, texts: scene.elements.filter((e) => e.type === 'text').map((e) => ({ role: e.role, text: e.text })) } : null }), signal: ctl.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('assist ' + res.status);
    const j = await res.json();
    const tpls = (j.templates || []).filter((x) => TEMPLATES.some((t) => t.id === x.id)).slice(0, 3);
    if (!tpls.length) throw new Error('no templates');
    return {
      source: 'ai', event: EVENTS.some((e) => e.id === j.event) ? j.event : scene?.event || 'wedding', summary: String(j.summary || '').slice(0, 200),
      templates: tpls.map((x) => ({ id: x.id, variant: clamp(+x.variant || 0, 0, tplById(x.id).variants.length - 1), why: String(x.why || '').slice(0, 160) })),
      pairing: PAIRINGS[j.pairing] ? j.pairing : tplById(tpls[0].id).pairing,
      colors: (j.colors || []).filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 5),
      wording: (j.wording || []).slice(0, 3).map((w) => ({ label: String(w.label || 'Option').slice(0, 30), arabic: w.arabic ? String(w.arabic).slice(0, 80) : undefined, pre: w.pre != null ? String(w.pre).slice(0, 80) : undefined, heading: w.heading ? String(w.heading).slice(0, 60) : undefined, message: String(w.message || '').slice(0, 260) })),
      tips: (j.tips || []).slice(0, 4).map((t) => String(t).slice(0, 220)),
    };
  } catch (e) {
    return localAssist(prompt, scene);
  }
}

function applyWording(scene, w) {
  const set = (role, text, beforeRole) => {
    if (text == null) return;
    let el = scene.elements.find((e) => e.role === role);
    if (!text) { if (el) el.hidden = true; return; }
    if (!el) { el = newTextEl(role, text); const i = scene.elements.findIndex((e) => e.role === beforeRole); scene.elements.splice(i >= 0 ? i : 0, 0, el); }
    el.text = text; el.hidden = false;
  };
  set('arabic', w.arabic, 'pre'); set('pre', w.pre, 'names'); set('heading', w.heading, 'message'); set('message', w.message, 'names');
  if (!w.arabic) { const a = scene.elements.find((e) => e.role === 'arabic'); if (a) a.hidden = true; }
  // a message that leads into the names ("…the wedding of") must come before them
  const mi = scene.elements.findIndex((e) => e.role === 'message'), ni = scene.elements.findIndex((e) => e.role === 'names');
  if (mi > ni && ni >= 0 && /\bof\s*$/i.test(scene.elements[mi].text)) { const [m] = scene.elements.splice(mi, 1); scene.elements.splice(ni, 0, m); }
}

function tabAI(body) {
  body.appendChild(h(`<div><h3>AI invitation assistant</h3><p class="note">Describe the invitation you want. You'll get design, colour, font and wording suggestions; your names, dates and venue stay as they are.</p></div>`));
  const f = h(`<label class="field"><span>Describe it</span><textarea rows="3" placeholder="e.g. ${esc(AI_EXAMPLES[0])}"></textarea></label>`);
  const ta = $('textarea', f); ta.value = AI.prompt;
  ta.oninput = () => (AI.prompt = ta.value);
  body.appendChild(f);
  const ex = h(`<div class="chips" style="flex-wrap:wrap;margin-bottom:10px"></div>`);
  for (const e of AI_EXAMPLES.slice(0, 4)) { const b = h(`<button class="chip" style="min-height:36px;font-size:13px;white-space:normal;text-align:left;flex:1 1 auto;max-width:100%">${esc(e)}</button>`); b.onclick = () => { ta.value = AI.prompt = e; go_(); }; ex.appendChild(b); }
  body.appendChild(ex);
  const btn = h(`<button class="btn primary block">${icon('wand', 18)}Get suggestions</button>`);
  const out = h(`<div></div>`);
  const go_ = async () => {
    if (!AI.prompt.trim()) { ta.focus(); return toast('Describe the invitation first.'); }
    btn.disabled = true; btn.innerHTML = 'Thinking…';
    AI.last = await askAssistant(AI.prompt.trim(), S.scene);
    btn.disabled = false; btn.innerHTML = icon('wand', 18) + 'Get suggestions';
    showAI(out);
  };
  btn.onclick = go_;
  body.appendChild(btn); body.appendChild(out);
  if (AI.last) showAI(out);
}

function showAI(out) {
  const r = AI.last, s = S.scene; out.innerHTML = '';
  out.appendChild(h(`<p class="note" style="margin-top:16px"><b>${esc(r.summary)}</b><br>${r.source === 'ai' ? 'Suggested by Claude.' : 'Suggested by the built-in assistant (the AI service is not connected here).'}</p>`));
  out.appendChild(h(`<h3>Designs</h3>`));
  const g = h(`<div class="thumbs" style="grid-template-columns:repeat(3,1fr)"></div>`);
  for (const t of r.templates) {
    const b = h(`<button title="${esc(tplById(t.id).name)}: ${esc(t.why)}"><canvas></canvas></button>`);
    queueThumb($('canvas', b), t.id, s.event, t.variant, 120);
    b.onclick = () => { applyTemplate(s, t.id, t.variant); s.pairing = r.pairing; bgCache.clear(); refresh(); toast(`Applied ${tplById(t.id).name} (${tplById(t.id).variants[t.variant].name})`); };
    g.appendChild(b);
  }
  out.appendChild(g);
  out.appendChild(h(`<p class="muted" style="font-size:13px">${r.templates.map((t) => `<b>${esc(tplById(t.id).name)}</b>: ${esc(t.why)}`).join('<br>')}</p>`));
  if (r.colors.length) out.appendChild(h(`<div><h3>Colours</h3><div class="swatches">${r.colors.map((c) => `<span class="sw" style="background:${c};cursor:default" title="${c}"></span>`).join('')}</div></div>`));
  const pr = PAIRINGS[r.pairing];
  const pb = h(`<div><h3>Fonts</h3><p style="margin:0 0 8px"><span style="font-family:'${pr.script}';font-size:28px">${esc(pr.script)}</span> for names, <span style="font-family:'${pr.display}';font-size:18px">${esc(pr.display)}</span> for headings, <span style="font-family:'${pr.body}'">${esc(pr.body)}</span> for details.</p><button class="btn ghost">Use these fonts</button></div>`);
  $('button', pb).onclick = () => { s.pairing = r.pairing; s.elements.forEach((e) => { if (e.type === 'text') e.font = null; }); refresh(); toast('Fonts applied.'); };
  out.appendChild(pb);
  out.appendChild(h(`<h3>Wording</h3>`));
  for (const w of r.wording) {
    const d = h(`<div class="issue info" style="grid-template-columns:1fr auto"><span>${w.arabic ? `<span dir="rtl" style="font-family:Amiri;font-size:18px">${esc(w.arabic)}</span><br>` : ''}${w.pre ? `<small class="muted">${esc(w.pre)}</small><br>` : ''}${w.heading ? `<b>${esc(w.heading)}</b><br>` : ''}${esc(w.message)}</span><button class="btn ghost">Use</button></div>`);
    $('button', d).onclick = () => { applyWording(s, w); refresh(); toast(`“${w.label}” wording applied.`); };
    out.appendChild(d);
  }
  if (r.tips.length) out.appendChild(h(`<div><h3>Layout suggestions</h3><ul style="padding-left:18px;margin:0;font-size:14px">${r.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`));
  const all = h(`<button class="btn primary block">Apply the top suggestion</button>`);
  all.onclick = () => { const t = r.templates[0]; applyTemplate(s, t.id, t.variant); s.pairing = r.pairing; if (r.wording[0]) applyWording(s, r.wording[0]); bgCache.clear(); autoFix(s); refresh(); toast('Applied and checked.'); };
  out.appendChild(all);
}
