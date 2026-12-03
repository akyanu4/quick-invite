// ───────────────────────── design review (#review) ─────────────────────────
// New designs wait here (status 'review') before they join the public gallery. For each one: the full card,
// a phone preview, fonts, palette, colour versions, sizes, live layout checks with sample and long wording,
// a short video preview, and Approve / Needs changes. Decisions stay on this device; "Copy summary" hands them on.

const RV = { filter: 'waiting', col: '', long: false };
const LONG_WORDS = {
  names: 'Syeda Mehrunnisa Fatima Zahra Hussaini\n&\nMohammed Abdul Raheem Siddiqui Qadri',
  message: 'request the honour of your gracious presence with family and friends at the auspicious celebration of the marriage of their beloved children',
  venue: 'Shadan Grand Convention & Function Palace',
  address: 'Plot No. 22, Road No. 3, Near Jubilee Hills Check Post, Banjara Hills, Hyderabad, Telangana 500034',
};
const reviewGet = () => { try { return JSON.parse(localStorage.getItem('qi.review') || '{}'); } catch { return {}; } };
const reviewSet = (o) => { try { localStorage.setItem('qi.review', JSON.stringify(o)); } catch {} };

function reviewScene(t, fmt, variant = 0, long = RV.long) {
  const ev = t.events.includes('wedding') ? 'wedding' : t.events[0];
  const s = makeScene(ev, t.id, fmt); s.variant = variant;
  if (long) for (const e of s.elements) if (LONG_WORDS[e.role]) e.text = LONG_WORDS[e.role];
  return s;
}
function drawInto(cv, s, width) {
  const { W, H } = FORMATS[s.format], dpr = Math.min(2, devicePixelRatio || 1), k = (width * dpr) / W;
  cv.width = Math.round(W * k); cv.height = Math.round(H * k); cv.style.width = width + 'px';
  paint(cv.getContext('2d'), s, { scale: k });
}

function renderReview() {
  const state = reviewGet();
  const pending = TEMPLATES.filter((t) => t.status === 'review' || state[t.id]);
  const stateOf = (t) => (state[t.id] && state[t.id].state) || 'waiting';
  const counts = { waiting: 0, approved: 0, changes: 0 };
  pending.forEach((t) => counts[stateOf(t)]++);
  $('#rv-counts').innerHTML = `<b>${pending.length}</b> designs · ${counts.waiting} waiting · ${counts.approved} approved · ${counts.changes} need changes`;
  const cols = [...new Set(pending.map((t) => t.collection))];
  $('#rv-col').innerHTML = '<option value="">All collections</option>' + cols.map((c) => `<option ${c === RV.col ? 'selected' : ''}>${esc(c)}</option>`).join('');
  $$('#rv-filter button').forEach((b) => b.classList.toggle('on', b.dataset.f === RV.filter));
  $('#rv-long').checked = RV.long;
  const list = pending.filter((t) => (RV.filter === 'all' || stateOf(t) === RV.filter) && (!RV.col || t.collection === RV.col));
  const box = $('#rv-list'); box.innerHTML = '';
  if (!list.length) box.appendChild(h(`<p class="muted rv-empty">Nothing here. ${RV.filter === 'waiting' ? 'Every design has been reviewed.' : ''}</p>`));
  list.forEach((t) => box.appendChild(reviewCard(t, state)));
}

function reviewCard(t, state) {
  const st = state[t.id] || { state: 'waiting', note: '' };
  const f = t.fonts || PAIRINGS[t.pairing];
  const pal = paletteOf(t, 0);
  const sw = ['bg', 'bg2', 'line', 'accent', 'ink'].filter((k) => typeof pal[k] === 'string' && pal[k].startsWith('#')).map((k) => `<span class="rv-sw" style="background:${pal[k]}" title="${k} ${pal[k]}"></span>`).join('');
  const el = h(`<article class="rv-card rv-${st.state}" id="rv-${t.id}">
    <div class="rv-pics">
      <div class="rv-main"><canvas aria-label="${esc(t.name)} card preview"></canvas></div>
      <div class="rv-phone"><div class="rv-notch"></div><canvas aria-label="${esc(t.name)} on a phone"></canvas><span>Phone (9:16)</span></div>
    </div>
    <div class="rv-info">
      <div class="rv-head"><div><p class="rv-col">${esc(t.collection || '')}</p><h2>${esc(t.name)}</h2><p class="muted">${esc(t.blurb)}</p></div><span class="rv-state">${{ waiting: 'Waiting', approved: 'Approved', changes: 'Needs changes' }[st.state]}</span></div>
      <dl class="kv">
        <dt>Layout</dt><dd>${esc(t.layout || t.style)}</dd>
        <dt>Fonts</dt><dd><span style="font-family:'${f.display}'">${esc(f.display)}</span> · <span style="font-family:'${f.script}';font-size:1.25em">${esc(f.script)}</span> · <span style="font-family:'${f.body}'">${esc(f.body)}</span></dd>
        <dt>Palette</dt><dd class="rv-pal">${sw}</dd>
        <dt>Suits</dt><dd>${t.events.map((e) => esc(eventById(e).label)).join(', ')}</dd>
        <dt>Sizes</dt><dd>${tplFormats(t).map((x) => esc(FORMATS[x].label)).join(' · ')}</dd>
      </dl>
      <div class="rv-vars"></div>
      <div class="rv-checks"><p class="field-label">Layout checks</p><div class="rv-grid"></div></div>
      <div class="rv-acts">
        <button class="btn ghost sm" data-a="video">${icon('play', 16)}Video preview</button>
        <button class="btn ghost sm" data-a="edit">${icon('wand', 16)}Open in editor</button>
      </div>
      <div class="rv-video" hidden><canvas></canvas></div>
      <label class="field rv-note"><span>Notes for changes</span><textarea rows="2" placeholder="e.g. make the names larger"></textarea></label>
      <div class="rv-decide">
        <button class="btn ghost" data-d="changes">Needs changes</button>
        <button class="btn primary" data-d="approved">${icon('check', 18)}Approve</button>
      </div>
    </div>
  </article>`);
  let variant = 0;
  const main = $('.rv-main canvas', el), phone = $('.rv-phone canvas', el);
  const mainFmt = tplFormats(t).includes('card') ? 'card' : tplFormats(t)[0];
  const draw = () => {
    if (!artReady(t)) { setTimeout(draw, 150); return; } // painted design: wait for its picture
    const s1 = reviewScene(t, mainFmt, variant), s2 = reviewScene(t, 'story', variant);
    if (RV.long) { autoFix(s1, 4); autoFix(s2, 4); }
    drawInto(main, s1, 340);
    if (tplFormats(t).includes('story')) drawInto(phone, s2, 170); else $('.rv-phone', el).hidden = true;
  };
  // colour versions
  const vars = $('.rv-vars', el);
  t.variants.forEach((v, i) => {
    const p = paletteOf(t, i);
    const b = h(`<button class="sw-label"><span class="sw ${i === 0 ? 'on' : ''}" style="background:linear-gradient(135deg, ${p.bg} 55%, ${p.line || p.accent} 55%)"></span>${esc(v.name)}</button>`);
    b.onclick = () => { variant = i; $$('.sw', vars).forEach((x, j) => x.classList.toggle('on', j === i)); draw(); };
    vars.appendChild(b);
  });
  // layout checks: every size × sample and long wording, scored after "Fix all"
  const grid = $('.rv-grid', el);
  const rows = [];
  for (const fmt of tplFormats(t)) for (const long of [false, true]) {
    const s = reviewScene(t, fmt, 0, long); const r0 = validateScene(s); const r = long ? autoFix(s, 4) : r0;
    const sizeNote = s.format !== fmt ? ` → moved to ${FORMATS[s.format].label}` : '';
    rows.push({ label: `${FORMATS[fmt].label} · ${long ? 'long wording' : 'sample'}`, score: r.score, crit: r.critical.length, note: (r.critical[0] || r.issues.find((i) => i.sev === 'warn') || {}).msg || '', sizeNote });
  }
  grid.innerHTML = rows.map((r) => `<div class="rv-row ${r.crit ? 'bad' : r.score >= 90 ? 'ok' : 'warn'}"><span>${esc(r.label)}${esc(r.sizeNote)}</span><b>${r.score}</b><small>${esc(r.note)}</small></div>`).join('');
  // video preview: the real video plan, played in a small canvas
  let raf = 0;
  $('[data-a=video]', el).onclick = () => {
    const wrap = $('.rv-video', el), cv = $('canvas', wrap);
    if (!wrap.hidden) { wrap.hidden = true; cancelAnimationFrame(raf); return; }
    wrap.hidden = false;
    const fmt = tplFormats(t).includes('story') ? 'story' : mainFmt;
    const plan = buildPlan(reviewScene(t, fmt, variant), 'story');
    const { W, H } = FORMATS[fmt], dpr = Math.min(2, devicePixelRatio || 1), k = (200 * dpr) / W;
    cv.width = Math.round(W * k); cv.height = Math.round(H * k); cv.style.width = '200px';
    const g = cv.getContext('2d'), t0 = performance.now();
    const tick = () => {
      if (!cv.isConnected || wrap.hidden) return;
      const T = ((performance.now() - t0) / 1000) % plan.total;
      g.setTransform(1, 0, 0, 1, 0, 0); drawFrame(g, plan, T, k);
      raf = requestAnimationFrame(tick);
    };
    tick();
  };
  $('[data-a=edit]', el).onclick = () => startProject(t.events.includes('wedding') ? 'wedding' : t.events[0], t.id, variant);
  const note = $('textarea', el); note.value = st.note || '';
  note.oninput = () => { const all = reviewGet(); all[t.id] = { ...(all[t.id] || { state: 'waiting' }), note: note.value }; reviewSet(all); };
  $$('[data-d]', el).forEach((b) => (b.onclick = () => {
    const all = reviewGet(); all[t.id] = { state: b.dataset.d, note: note.value }; reviewSet(all);
    if (b.dataset.d === 'changes' && !note.value.trim()) { note.focus(); toast('Add a note saying what to change.'); }
    renderReview();
  }));
  // previews draw when they scroll near the screen
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((en) => { if (en.some((x) => x.isIntersecting)) { io.disconnect(); draw(); } }, { rootMargin: '400px 0px' });
    io.observe(el);
  } else draw();
  return el;
}

function reviewSummary() {
  const all = reviewGet();
  const pick = (st) => Object.entries(all).filter(([, v]) => v.state === st);
  const name = (id) => tplById(id).name;
  const ap = pick('approved'), ch = pick('changes');
  const waiting = TEMPLATES.filter((t) => t.status === 'review' && !(all[t.id] && all[t.id].state !== 'waiting'));
  return [
    `Design review (${new Date().toLocaleDateString()})`,
    `Approved (${ap.length}): ${ap.map(([id]) => name(id)).join(', ') || 'none'}`,
    `Needs changes (${ch.length}):${ch.length ? '\n' + ch.map(([id, v]) => `- ${name(id)}: ${v.note || '(no note)'}`).join('\n') : ' none'}`,
    `Still waiting (${waiting.length}): ${waiting.map((t) => t.name).join(', ') || 'none'}`,
  ].join('\n');
}

function initReview() {
  $$('#rv-filter button').forEach((b) => (b.onclick = () => { RV.filter = b.dataset.f; renderReview(); }));
  $('#rv-col').onchange = (e) => { RV.col = e.target.value; renderReview(); };
  $('#rv-long').onchange = (e) => { RV.long = e.target.checked; renderReview(); };
  $('#rv-copy').onclick = async () => {
    const text = reviewSummary();
    try { await navigator.clipboard.writeText(text); toast('Summary copied. Paste it into the chat with Claude.'); }
    catch { $('#rv-summary').hidden = false; $('#rv-summary textarea').value = text; $('#rv-summary textarea').select(); }
  };
}
