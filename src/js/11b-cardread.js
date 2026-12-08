// ───────────────────────────── read a printed card ─────────────────────────────
// Photo(s) of a printed card → /api/read-card (Claude fills in a form, like the Quick Invitations worker)
// → a review form → one page per function, in a design chosen for the occasion.

const CARD_TPL = {
  wedding: 'royal_nizami', nikah: 'nikah_arch', walima: 'walima_champagne', engagement: 'engagement_rings',
  birthday: 'birthday_confetti', anniversary: 'anniversary_laurel', babyshower: 'baby_clouds',
  housewarming: 'house_sage', corporate: 'corporate_navy', custom: 'minimal_ivory',
};
const COUPLE_EVENTS = ['wedding', 'nikah', 'walima', 'engagement'];
const CR = { photos: [], card: null, mode: 'new', ai: null, useAI: (() => { try { return localStorage.getItem('qi.cardAI') !== '0'; } catch { return false; } })(), quality: 'accurate', promo: (() => { try { return localStorage.getItem('qi.promo') || ''; } catch { return ''; } })() }; // ai: Claude reading available on this site? // mode: 'new' project, or 'fill' the open one

/** A phone photo shrunk to a sensible size for reading (long side 1600px, JPEG). */
async function cardPhotoData(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error(`“${file.name}” could not be opened. Use a JPG or PNG photo.`); }
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.86);
}

/** mode: 'new' | 'fill' | 'quick', or 'use' with onUse(card): the details go to onUse (a cinematic look, the Playground's
 *  "Try with a card"); there, "Type my details instead" opens an empty form for the event given. */
function openCardReader(mode = 'new', onUse = null, event = 'wedding', label = '') {
  CR.mode = mode; CR.card = null; CR.onUse = onUse; CR.useEvent = event; CR.useLabel = label;
  cardStep('pick');
  crRefreshFree();
  openModal('m-card');
}

/** A random id for this phone (kept on it), so free AI readings are counted per phone and not per Wi-Fi. */
function crDevice() {
  try { let d = localStorage.getItem('qi.device'); if (!/^[a-f0-9]{24}$/.test(d || '')) { d = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('qi.device', d); } return d; } catch { return null; }
}
/** A customer signed in with Google (for the free AI readings), kept on this phone. */
const CUST_KEY = 'quickinvite.customer.v1';
const custSession = () => { try { return JSON.parse(localStorage.getItem(CUST_KEY) || 'null'); } catch { return null; } };
/** Signed in as the studio or a shop (no monthly limit), or as a customer (free readings counted on the account). */
const crAuth = () => {
  const a = typeof adminToken === 'function' && adminToken(); if (a) return { authorization: 'Bearer ' + a };
  const sh = typeof shopAuth === 'function' ? shopAuth() : {}; if (sh.authorization) return sh;
  const c = custSession(); return c?.token ? { authorization: 'Bearer ' + c.token } : {};
};
function crRefreshFree() {
  const d = crDevice();
  fetch('/api/read-card' + (d ? '?device=' + d : ''), { headers: crAuth() }).then((r) => (r.ok ? r.json() : { ai: false })).catch(() => ({ ai: false }))
    .then((x) => {
      CR.ai = !!x.ai; CR.signin = !!x.signin; CR.account = x.account || null;
      CR.free = x.unlimited ? { unlimited: true } : x.free || null;
      if (CR.signin && !x.account && custSession()) { try { localStorage.removeItem(CUST_KEY); } catch {} } // expired: sign in again
      if (CR.redrawAI) CR.redrawAI();
    });
}
/** Google's own sign-in button, in el. On success the free readings are counted on the customer's account. */
async function crGoogleButton(el) {
  try {
    if (!CR.googleId) CR.googleId = (await (await fetch('/api/account')).json()).google;
    if (!CR.googleId) { el.innerHTML = '<p class="muted cr-small">Sign-in is being set up. Please use a promo code for now.</p>'; return; }
    if (!window.google?.accounts?.id) await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.onload = ok; sc.onerror = () => no(new Error('Google sign-in could not load. Check your connection.')); document.head.appendChild(sc); });
    google.accounts.id.initialize({ client_id: CR.googleId, callback: async (r) => {
      const res = await fetch('/api/account?op=google', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ credential: r.credential }) }).catch(() => null);
      const j = res ? await res.json().catch(() => ({})) : {};
      if (!res || !res.ok) return toast(!res ? 'No connection. Try again.' : j.error || 'Sign-in failed. Try again.', 'bad');
      try { localStorage.setItem(CUST_KEY, JSON.stringify({ token: j.token, email: j.email, name: j.name })); } catch {}
      toast(`Signed in as ${j.email}.`); crRefreshFree(); if (window.acctRender) acctRender(); if (CR.afterSignin) { const f = CR.afterSignin; CR.afterSignin = null; f(); }
    } });
    el.innerHTML = ''; google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', width: Math.min(320, el.clientWidth || 300) });
  } catch (e) { el.innerHTML = `<p class="cr-err">${esc(e.message)}</p>`; }
}
const crNeedsSignin = () => CR.signin && !CR.account && !CR.promo && !CR.free?.unlimited;
/** What the AI line says under "Read with AI". */
function crFreeText() {
  if (CR.promo || CR.free?.unlimited) return 'Better for names in fancy script lettering. Takes 10–20 seconds.';
  if (crNeedsSignin()) return `Sign in with Google to get ${CR.free?.limit || 10} free AI readings a month. Better for names in script lettering.`;
  if (!CR.free) return 'Better for names in fancy script lettering. Takes 10–20 seconds.';
  return CR.free.left > 0 ? `${CR.free.left} of ${CR.free.limit} free AI readings left this month. Better for names in script lettering.`
    : `You've used this month's ${CR.free.limit} free AI readings. Enter a promo code, or untick to read on this device.`;
}
const crCanAI = () => !!CR.promo || CR.free?.unlimited || (!crNeedsSignin() && (!CR.free || CR.free.left > 0));

function cardStep(step) {
  const body = $('#m-card-body');
  body.innerHTML = '';
  if (step === 'pick') return cardPick(body);
  if (step === 'reading') {
    body.appendChild(h(`<div class="cr-reading"><div class="spin" aria-hidden="true"></div><h2 class="cr-status" aria-live="polite">Reading your card…</h2><p class="muted">${aiOn() ? 'This takes about 10–20 seconds. Names, dates and places are copied exactly as printed.' : 'Reading happens on this device. It takes a few seconds per photo.'}</p></div>`));
    return;
  }
  if (step === 'review') return cardReview(body);
}

function cardPick(body) {
  body.appendChild(h(`<div><h2 id="m-card-title">Read my printed card</h2><p class="muted">Add a clear, straight photo of your card. If the Nikah and Walima are on separate cards, add both (up to 4). We fill in the details for you to check.</p></div>`));
  const drop = h(`<label class="drop cr-drop">${icon('photo', 28)}<b>Add card photos</b><span>JPG or PNG · tap to choose</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden></label>`);
  const inp = $('input', drop);
  const thumbs = h(`<div class="cr-thumbs"></div>`);
  const err = h(`<p class="cr-err" role="alert" hidden></p>`);
  const aiBox = h(`<div class="cr-ai"><label class="check-row"><input type="checkbox"><span><b>Read with AI</b><small></small></span></label>
    <div class="cr-signin"><div class="cr-gbtn"></div></div><p class="cr-account muted cr-small"></p>
    <details class="cr-promo"><summary>Have a promo code?</summary><label class="field"><span>Promo code</span><div class="cr-promo-row"><input type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Enter your code"><button class="btn ghost">Apply</button></div></label><p class="cr-promo-msg" role="status"></p></details>
    <div class="cr-promo-ok">${icon('check', 16)}<span>Promo code applied</span><button class="link">Change</button></div>
    <div class="seg cr-speed" role="group" aria-label="AI reading"><button data-q="accurate">Most accurate</button><button data-q="approximate">Faster</button></div></div>`);
  const aiIn = $('.check-row input', aiBox), speed = $('.cr-speed', aiBox);
  const promo = $('.cr-promo', aiBox), promoIn = $('.cr-promo input', aiBox), promoMsg = $('.cr-promo-msg', aiBox), promoOkRow = $('.cr-promo-ok', aiBox);
  const applyCode = async () => {
    const code = promoIn.value.trim();
    if (!code) { promoMsg.textContent = 'Enter your promo code.'; return; }
    promoMsg.textContent = 'Checking…';
    const res = await fetch('/api/read-card', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ check: true, code }) }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (res && res.ok && data.ok) { CR.promo = code; try { localStorage.setItem('qi.promo', code); } catch {} promoMsg.textContent = ''; drawAI(); }
    else promoMsg.textContent = !res ? 'No connection. Try again.' : data.error || "That promo code isn't valid.";
  };
  $('.cr-promo button', aiBox).onclick = (e) => { e.preventDefault(); applyCode(); };
  promoIn.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); applyCode(); } };
  $('.cr-promo-ok button', aiBox).onclick = () => { CR.promo = ''; try { localStorage.removeItem('qi.promo'); } catch {} drawAI(); promoIn.focus(); };
  const drawAI = () => {
    aiIn.checked = aiOn(); aiIn.disabled = CR.ai === false;
    $('small', aiBox).textContent = CR.ai === false ? "AI reading isn't switched on for this site yet." : crFreeText();
    promo.hidden = !aiOn() || !!CR.promo; promoOkRow.hidden = !aiOn() || !CR.promo;
    if (aiOn() && !CR.promo && !crCanAI() && !crNeedsSignin()) promo.open = true;
    const sign = $('.cr-signin', aiBox), acct = $('.cr-account', aiBox);
    // shown whether or not "Read with AI" is ticked: signing in is how people get the free readings
    sign.hidden = CR.ai !== true || !crNeedsSignin();
    if (!sign.hidden && !sign.dataset.ready) { sign.dataset.ready = '1'; crGoogleButton($('.cr-gbtn', sign)); }
    acct.hidden = CR.ai !== true || (!CR.account && !CR.free?.unlimited);
    if (CR.free?.unlimited && !CR.account) acct.textContent = typeof adminToken === 'function' && adminToken() ? 'Signed in as the studio: AI readings have no limit.' : 'Signed in as a shop: AI readings have no limit.';
    if (CR.account) { acct.innerHTML = `Signed in as ${esc(CR.account.email)} · <button class="link">Sign out</button>`; $('button', acct).onclick = () => { try { localStorage.removeItem(CUST_KEY); } catch {} try { google.accounts.id.disableAutoSelect(); } catch {} CR.account = null; crRefreshFree(); if (window.acctRender) acctRender(); }; }
    speed.hidden = !aiOn() || !crCanAI();
    go.disabled = !CR.photos.length || (aiOn() && !crCanAI());
    $$('button', speed).forEach((b) => b.classList.toggle('on', b.dataset.q === CR.quality));
    const n = $('.cr-how', body); if (n) n.textContent = howText();
  };
  CR.redrawAI = () => { if (aiBox.isConnected) drawAI(); };
  aiIn.onchange = () => { CR.useAI = aiIn.checked; try { localStorage.setItem('qi.cardAI', CR.useAI ? '1' : '0'); } catch {} drawAI(); if (aiOn() && !crCanAI()) promoIn.focus(); };
  CR.focusPromo = () => { if (!CR.promo) { promo.open = true; promoIn.focus(); } };
  $$('button', speed).forEach((b) => (b.onclick = () => { CR.quality = b.dataset.q; drawAI(); }));
  const go = h(`<button class="btn primary lg block">${icon('wand', 18)}Read my card</button>`);
  const typeInstead = h(`<button class="btn ghost block">Type the details myself</button>`);
  const show = () => {
    thumbs.innerHTML = '';
    CR.photos.forEach((p, i) => {
      const t = h(`<div class="cr-thumb"><img alt="Card photo ${i + 1}"><button class="icon-btn" aria-label="Remove photo ${i + 1}">${icon('close', 16)}</button></div>`);
      $('img', t).src = p;
      $('button', t).onclick = () => { CR.photos.splice(i, 1); show(); };
      thumbs.appendChild(t);
    });
    go.disabled = !CR.photos.length || (aiOn() && !crCanAI());
    drop.hidden = CR.photos.length >= 4;
  };
  inp.onchange = async () => {
    err.hidden = true;
    for (const f of [...inp.files].slice(0, 4 - CR.photos.length)) {
      try { CR.photos.push(await cardPhotoData(f)); } catch (e) { err.textContent = e.message; err.hidden = false; }
    }
    inp.value = ''; show();
  };
  go.onclick = () => runRead(aiOn(), 'pick');
  typeInstead.onclick = () => {
    closeModal('m-card');
    if (CR.mode === 'new') { S.gal.event = ''; go_('events'); }
    if (CR.mode === 'quick' || CR.mode === 'use') { // an empty form, filled in by hand: the same form a read card gives,
      // so names, dates and venues go onto every page of an animated design at once
      openModal('m-card');
      CR.card = { typed: true, event: (CR.mode === 'quick' ? Q.ev : CR.useEvent) || 'wedding', groom_name: '', bride_name: '', groom_parents: '', bride_parents: '', hosts: '', message: '', note: '', functions: [] };
      cardStep('review');
    }
  };
  body.append(drop, thumbs, err, aiBox, go, typeInstead, h(`<p class="muted cr-small cr-how">${howText()}</p>`));
  drawAI();
  show();
}
const go_ = (v) => go(v);
const aiOn = () => CR.ai === true && CR.useAI;
const howText = () => (aiOn() ? 'Photos are sent to our AI only to read the words, and are not kept.' : 'Your photos are read on this device and are not uploaded.');

/** Reads the photos with Claude (useAI) or on the device, then shows the review. from: the step to go back to on failure. */
async function runRead(useAI, from) {
  const keep = CR.card;
  cardStep('reading');
  const status = (t) => { const el = $('#m-card .cr-status'); if (el) el.textContent = t; };
  const fail = (msg) => {
    if (from === 'review' && keep) { CR.card = keep; cardStep('review'); toast(msg); return; }
    cardStep('pick');
    const m = $('#m-card-body .cr-err'); m.textContent = msg; m.hidden = false;
  };
  try {
    let card = null;
    if (useAI) {
      status('Reading your card with AI…');
      const res = await fetch('/api/read-card', { method: 'POST', headers: { 'content-type': 'application/json', ...crAuth() }, body: JSON.stringify({ images: CR.photos, quality: CR.quality, code: CR.promo || undefined, device: crDevice() }) }).catch(() => null);
      if (!res) return fail('No connection. Check your internet and try again.');
      const data = await res.json().catch(() => ({}));
      if (data.free) CR.free = data.free;
      if (res.ok && data.card) card = data.card;
      else if (data.code === 'free_used') return fail(data.error);
      else if (data.code === 'signin') { CR.account = null; try { localStorage.removeItem(CUST_KEY); } catch {} crRefreshFree(); return fail(data.error); }
      else if (data.code === 'bad_promo') { CR.promo = ''; try { localStorage.removeItem('qi.promo'); } catch {} return fail(`${data.error || "That promo code isn't valid."} Enter a valid code, or untick “Read with AI”.`); }
      else if (data.code === 'no_key') { CR.ai = false; return fail("AI reading isn't switched on for this site yet. Untick “Read with AI” to read on this device."); }
      else return fail(data.error || "We couldn't read this card. Try a clearer photo, or type your details instead.");
    } else {
      card = parseCardLines(await readOnDevice(CR.photos, status));
      if (!card.functions.length && !card.hosts && !card.message && !card.person_name && !card.groom_name) {
        return fail("We couldn't read the words on this card. Try a straight photo in good light, without glare, or type your details instead.");
      }
    }
    CR.card = TEXT_RULES.legacy ? card : tidyCard(card);
    cardStep('review');
  } catch (e) {
    fail(/fetch|network/i.test(e.message) ? 'No connection. Check your internet and try again.' : e.message);
  }
}

/** One editable field bound to an object key. */
function crField(obj, key, label, opts = {}) {
  const f = h(`<label class="field"><span>${esc(label)}</span>${opts.long ? '<textarea rows="2"></textarea>' : '<input type="text">'}${opts.hint ? `<small>${esc(opts.hint)}</small>` : ''}</label>`);
  const i = $('input,textarea', f);
  i.value = obj[key] || ''; i.dir = 'auto';
  if (!i.value && opts.flag) f.classList.add('cr-empty');
  i.oninput = () => { obj[key] = i.value; f.classList.toggle('cr-empty', !i.value && !!opts.flag); };
  return f;
}

function cardReview(body) {
  const c = CR.card;
  if (!c.functions.length) c.functions.push({ name: '', date: '', time: '', venue: '', address: '' });
  const typed = !!c.typed; // filled in by hand: no photo, nothing "not found"
  body.appendChild(h(typed ? `<div><h2 id="m-card-title">Your details</h2><p class="muted">Type the wording as it should appear. Leave a field empty to skip it.</p></div>`
    : `<div><h2 id="m-card-title">Check the details</h2><p class="muted">This is what we read from your card. Correct anything that's wrong. Fields we couldn't find are marked; leave them empty to skip them.</p></div>`));
  if (c.onDevice) {
    const warn = h(`<div class="cr-warn">${icon('alert', 18)}<span>Read on this device. Please check every line against your card. Names in fancy script lettering often can't be read, so type them in if they're missing.</span></div>`);
    if (CR.ai) {
      const again = h(`<button class="btn ghost sm">${icon('wand', 16)}Try AI reading</button>`);
      again.onclick = () => {
        CR.useAI = true; try { localStorage.setItem('qi.cardAI', '1'); } catch {}
        if (CR.promo) runRead(true, 'review');
        else { cardStep('pick'); setTimeout(() => CR.focusPromo && CR.focusPromo(), 50); }
      };
      warn.appendChild(again);
    }
    body.appendChild(warn);
  }
  const wrap = h(`<div class="cr-review ${typed ? 'cr-typed' : ''}"></div>`);
  const form = h(`<div class="cr-form"></div>`);
  if (typed) wrap.append(form); else wrap.append(cardViewer(CR.photos), form);
  if (typed) wrap.classList.add('cr-noflag');
  body.appendChild(wrap);

  const ev = h(`<label class="field"><span>Occasion</span><select>${EVENTS.map((e) => `<option value="${e.id}">${esc(e.label)}</option>`).join('')}</select></label>`);
  const sel = $('select', ev); sel.value = c.event;
  const bis = h(`<label class="check-row"><input type="checkbox"> Start with Bismillah (Arabic)</label>`);
  $('input', bis).checked = !!c.bismillah;
  $('input', bis).onchange = (e) => { c.bismillah = e.target.checked; };
  const people = h(`<div></div>`);
  const drawPeople = () => {
    people.innerHTML = '';
    if (COUPLE_EVENTS.includes(c.event)) {
      people.append(
        h(`<h3 class="cr-h">The couple</h3>`),
        h(`<div class="two"></div>`),
        h(`<div class="two"></div>`),
      );
      const [r1, r2] = $$('.two', people);
      r1.append(crField(c, 'groom_name', "Groom's name", { flag: true }), crField(c, 'bride_name', "Bride's name", { flag: !!c.onDevice, hint: 'Leave empty if not printed' }));
      r2.append(crField(c, 'groom_parents', "Groom's parents", { hint: 'e.g. S/O Mr. Saleem Khan' }), crField(c, 'bride_parents', "Bride's parents", { hint: 'e.g. D/O Mr. Imran Hussain' }));
      const side = h(`<label class="field"><span>Name first</span><select><option value="groom">Groom's name first</option><option value="bride">Bride's name first</option></select></label>`);
      $('select', side).value = c.host_side; $('select', side).onchange = (e) => { c.host_side = e.target.value; };
      people.appendChild(side);
    } else {
      people.append(h(`<h3 class="cr-h">Who it's for</h3>`), crField(c, 'person_name', 'Name or title', { flag: true, hint: "e.g. Inaaya's 5th Birthday" }));
    }
  };
  sel.onchange = () => { c.event = sel.value; drawPeople(); };
  drawPeople();

  const fnBox = h(`<div></div>`);
  const drawFns = () => {
    fnBox.innerHTML = '';
    fnBox.appendChild(h(`<h3 class="cr-h">${c.functions.length > 1 ? `Functions · each becomes its own page` : 'Date and place'}</h3>`));
    c.functions.forEach((f, i) => {
      const box = h(`<fieldset class="cr-fn"><legend>${c.functions.length > 1 ? `Page ${i + 1}` : ''}</legend></fieldset>`);
      box.append(crField(f, 'name', 'Function', { hint: c.functions.length > 1 ? 'e.g. Nikah, Walima, Mehndi' : 'Optional title, e.g. Nikah Ceremony' }),
        h(`<div class="two"></div>`), h(`<div class="two"></div>`));
      const [a, b] = $$('.two', box);
      a.append(crField(f, 'date', 'Date', { flag: true }), crField(f, 'time', 'Time', { flag: true }));
      b.append(crField(f, 'venue', 'Venue', { flag: true }), crField(f, 'address', 'Address', { long: true }));
      if (c.functions.length > 1) {
        const rm = h(`<button class="btn ghost sm">${icon('trash', 16)}Remove this function</button>`);
        rm.onclick = () => { c.functions.splice(i, 1); drawFns(); };
        box.appendChild(rm);
      }
      fnBox.appendChild(box);
    });
    const add = h(`<button class="btn ghost sm">${icon('plus', 16)}Add a function</button>`);
    add.onclick = () => { c.functions.push({ name: '', date: '', time: '', venue: '', address: '' }); drawFns(); };
    fnBox.appendChild(add);
  };
  drawFns();

  form.append(ev, bis,
    h(`<h3 class="cr-h">Wording</h3>`),
    crField(c, 'hosts', 'Invited by', { hint: 'e.g. Mrs & Mr. Mohammed Saleem Khan' }),
    crField(c, 'message', 'Invitation line', { long: true }),
    people, fnBox, crField(c, 'note', 'Closing line', { hint: 'e.g. With best compliments from…' }));

  const actions = h(`<div class="cr-actions"></div>`);
  const back = h(`<button class="btn ghost">${icon('back', 18)}${CR.card?.typed ? 'Back' : 'Photos'}</button>`);
  back.onclick = () => cardStep('pick');
  const make = h(`<button class="btn primary lg">${icon('wand', 18)}${CR.mode === 'fill' ? 'Use these details' : CR.mode === 'quick' ? 'Place my text and check' : CR.mode === 'use' ? esc(CR.useLabel || 'Use these details') : 'Create my invitation'}</button>`);
  make.onclick = () => {
    if (CR.mode === 'use') { closeModal('m-card'); CR.photos = []; CR.onUse?.(c); return; }
    if (CR.mode === 'fill') confirmBox('Replace the wording on every page with these details? Your design stays, and you can undo.', 'Replace wording', () => { closeModal('m-card'); applyCard(c, S.scene); });
    else if (CR.mode === 'quick') { closeModal('m-card'); applyCard(c, null, Q.tid); setTimeout(quickCheck, 600); }
    else { closeModal('m-card'); applyCard(c, null); }
  };
  actions.append(back, make);
  body.appendChild(actions);
}

/** The lines of one page, in stacking order. */
function cardRows(c, fn, i, n) {
  const rows = [];
  const couple = COUPLE_EVENTS.includes(c.event);
  if (c.bismillah) rows.push(['arabic', BISMILLAH]);
  if (c.hosts) rows.push(['pre', c.hosts]);
  if (fn.name) rows.push(['heading', fn.name]);
  if (c.message && (i === 0 || n === 1)) rows.push(['message', c.message]);
  if (couple) {
    const first = c.host_side === 'bride' ? ['bride', 'groom'] : ['groom', 'bride'];
    const names = first.map((k) => c[k + '_name']).filter(Boolean);
    if (names.length) rows.push(['names', names.join('\n&\n')]);
    // a parents line whose own name isn't printed reads as the card does: "with D/O Mr. …"
    const parents = first.map((k, j) => {
      const par = c[k + '_parents'];
      if (!par) return '';
      return !c[k + '_name'] && j === 1 && names.length && !/^(with|&)\b/i.test(par) ? `with ${par}` : par;
    }).filter(Boolean);
    if (parents.length) rows.push(['custom', parents.join('\n'), { scale: 0.78 }]);
  } else if (c.person_name) rows.push(['names', c.person_name]);
  rows.push(['divider']);
  if (fn.date) rows.push(['date', fn.date]);
  if (fn.time) rows.push(['time', fn.time]);
  if (fn.venue) rows.push(['venue', fn.venue]);
  if (fn.address) rows.push(['address', fn.address]);
  if (c.note && i === n - 1) rows.push(['note', c.note]);
  if (rows[rows.length - 1][0] === 'divider') rows.pop();
  return rows;
}

/** Which occasion a function's own name points to (a Walima page in a Nikah card, say). */
function fnEvent(c, fn) {
  const n = (fn.name || '').toLowerCase();
  if (/nikah|nikkah|aqd/.test(n)) return 'nikah';
  if (/wal[ie]ma|valima/.test(n)) return 'walima';
  if (/engage|mangni|ring/.test(n)) return 'engagement';
  return c.event;
}

function applyCard(c, base, designId = null) {
  const fns = c.functions.filter((f) => Object.values(f).some((v) => String(v).trim()));
  if (!fns.length) fns.push({ name: '', date: '', time: '', venue: '', address: '' });
  const tid = base ? base.template : designId || CARD_TPL[c.event] || 'minimal_ivory';
  // a story design: the card fills the whole story, one event page per function on the card
  const sc = isStory(tid) ? storyFromCard(c) : null;
  const pages = sc ? storyPages(tid, sc.fields, sc.events) : fns.map((fn, i) => {
    const p = makeScene(fnEvent(c, fn), tid, base ? base.format : 'card');
    if (base) {
      p.variant = base.variant; p.pairing = base.pairing; p.spacing = base.spacing; p.bg = clone(base.bg);
      p.media = clone(base.media || {}); p.assets = base.assets;
      // keep the person's own decorations and photos on every page
      for (const el of base.elements) if (el.type !== 'text' && !(el.type === 'decor' && el.inFlow)) p.elements.push({ ...clone(el), id: uid(el.type[0]) });
    }
    const txt = cardRows(c, fn, i, fns.length).map(([role, text, extra]) => {
      if (role === 'divider') return newDecorEl('divider', true);
      return Object.assign(newTextEl(role, text), extra || {});
    });
    p.elements = base ? [...txt, ...p.elements.filter((e) => e.type !== 'text' && !(e.type === 'decor' && e.inFlow))] : txt;
    return p;
  });
  // a story: the pages other than the functions take the card's occasion (they default to wedding)
  if (sc && c.event) for (const pg of pages) if (pg.story?.id !== 'events') pg.event = c.event;
  if (!base) pages.forEach(autoMotion);
  S.pages = pages; S.page = 0; S.scene = pages[0]; S.sel = null; S.tab = 'details'; S.dirty = true;
  for (const p of [...pages]) { try { autoFix(p, 3); } catch {} }
  S.scene = S.pages[0];
  if (base) { bgCache.clear(); fitStage(); refresh(); renderTab(); renderPagesBar(); }
  else { S.hist.reset(projectState()); go('editor'); }
  CR.photos = [];
  setTimeout(() => toast(S.pages.length > 1 ? `Made ${S.pages.length} pages from your card. Check each page.` : 'Filled in from your card. Check the wording.'), 300);
}


/** The card photo beside the fields: zoom with buttons, wheel, pinch or double-tap; drag to move. */
function cardViewer(photos) {
  const box = h(`<div class="cr-photos">
    <div class="cr-view" tabindex="0" aria-label="Your card photo. Use plus and minus to zoom, drag to move."><img alt="Your card" draggable="false"></div>
    <div class="cr-zoom">
      <button class="icon-btn" data-z="out" aria-label="Zoom out"><svg width="18" height="18" viewBox="0 0 24 24"><path d="M5 12h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
      <span class="cr-pct" aria-live="polite">100%</span>
      <button class="icon-btn" data-z="in" aria-label="Zoom in">${icon('plus', 18)}</button>
      <button class="btn ghost sm" data-z="fit">Fit</button>
    </div>
    <div class="cr-pick"></div>
  </div>`);
  const view = $('.cr-view', box), img = $('img', view), pct = $('.cr-pct', box);
  let z = 1, x = 0, y = 0; // zoom and offset (px, relative to the fitted picture)
  const clampPan = () => {
    const w = view.clientWidth, hh = view.clientHeight;
    const fw = img.clientWidth * z, fh = img.clientHeight * z;
    const mx = Math.max(0, (fw - w) / 2), my = Math.max(0, (fh - hh) / 2);
    x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
  };
  const draw = () => {
    clampPan();
    img.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
    pct.textContent = `${Math.round(z * 100)}%`;
    view.classList.toggle('zoomed', z > 1.01);
  };
  /** Zoom to nz, keeping the point (cx, cy) in the view where it is. */
  const zoomAt = (nz, cx, cy) => {
    nz = Math.max(1, Math.min(6, nz));
    const r = view.getBoundingClientRect();
    const px = (cx ?? r.left + r.width / 2) - (r.left + r.width / 2), py = (cy ?? r.top + r.height / 2) - (r.top + r.height / 2);
    x = px - ((px - x) * nz) / z; y = py - ((py - y) * nz) / z; z = nz;
    draw();
  };
  $$('[data-z]', box).forEach((b) => (b.onclick = () => {
    if (b.dataset.z === 'fit') { z = 1; x = y = 0; draw(); } else zoomAt(z * (b.dataset.z === 'in' ? 1.5 : 1 / 1.5));
  }));
  view.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(z * Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY); }, { passive: false });
  let touchZoomAt = 0;
  view.addEventListener('dblclick', (e) => { if (Date.now() - touchZoomAt > 600) zoomAt(z > 1.5 ? 1 : 2.5, e.clientX, e.clientY); });
  view.onkeydown = (e) => {
    const k = { '+': 1.5, '=': 1.5, '-': 1 / 1.5 }[e.key];
    if (k) { e.preventDefault(); zoomAt(z * k); }
    const d = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
    if (d && z > 1) { e.preventDefault(); x += d[0]; y += d[1]; draw(); }
  };
  // drag to move, two fingers to pinch
  const pts = new Map(); let pinch = null, lastTap = 0;
  view.onpointerdown = (e) => {
    try { view.setPointerCapture(e.pointerId); } catch {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z }; }
    if (e.pointerType === 'touch' && pts.size === 1) {
      const now = Date.now();
      if (now - lastTap < 300) { zoomAt(z > 1.5 ? 1 : 2.5, e.clientX, e.clientY); touchZoomAt = now; lastTap = 0; } else lastTap = now;
    }
  };
  view.onpointermove = (e) => {
    const p = pts.get(e.pointerId); if (!p) return;
    if (pts.size === 2 && pinch) {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...pts.values()];
      zoomAt(pinch.z * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d), (a.x + b.x) / 2, (a.y + b.y) / 2);
      return;
    }
    x += e.clientX - p.x; y += e.clientY - p.y; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); draw();
  };
  view.onpointerup = view.onpointercancel = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
  // several cards: small buttons to switch between them
  const pick = $('.cr-pick', box);
  const show = (i) => {
    img.src = photos[i]; z = 1; x = y = 0; draw();
    $$('button', pick).forEach((b, j) => b.classList.toggle('on', j === i));
  };
  if (photos.length > 1) photos.forEach((p, i) => {
    const b = h(`<button aria-label="Card ${i + 1}"><img alt=""></button>`); $('img', b).src = p; b.onclick = () => show(i); pick.appendChild(b);
  });
  img.onload = draw;
  show(0);
  return box;
}
