// ───────────────────────────── HD video (made on the studio's rendering PC) ─────────────────────────────
// A second way to get the video, next to "Create video file" (in-browser recording, unchanged).
// The design is sent to /api/hd-order; the rendering PC draws it frame by frame with this same code and returns an
// MP4 (H.264, 1080×1920). Orders are remembered in this browser so people can close the page and come back.

const HD = { key: 'quickinvite.hd.v1', timer: 0, busy: false };

function hdOrders() { try { return JSON.parse(localStorage.getItem(HD.key) || '[]'); } catch { return []; } }
function hdSave(list) { try { localStorage.setItem(HD.key, JSON.stringify(list.slice(0, 12))); } catch {} hdBadge(); }
/** The count on "My videos": videos still being made, queued or waiting for payment (finished and failed ones don't count). */
function hdBadge() {
  const n = hdOrders().filter((o) => o.status !== 'COMPLETED' && o.status !== 'FAILED' && o.status !== 'CANCELLED').length;
  for (const b of document.querySelectorAll('[data-hd-badge]')) { b.hidden = !n; b.textContent = n || ''; b.title = n ? `${n} video${n > 1 ? 's' : ''} on the way` : ''; }
}
document.addEventListener('DOMContentLoaded', hdBadge); setTimeout(hdBadge, 0);
// once when the site opens: the latest state of unfinished orders, so the count is right on any page
setTimeout(async () => {
  const open = hdOrders().filter((o) => !['COMPLETED', 'FAILED', 'CANCELLED'].includes(o.status)); if (!open.length) return;
  const list = hdOrders();
  await Promise.all(open.map(async (o) => {
    try {
      const r = await fetch(`/api/hd-status?id=${encodeURIComponent(o.id)}&t=${encodeURIComponent(o.token)}`); const j = await r.json();
      const x = list.find((y) => y.id === o.id); if (!x) return;
      if (r.status === 404) Object.assign(x, { status: 'FAILED', error: 'This order was not found.' });
      else if (r.ok) Object.assign(x, { status: j.status, progress: j.progress, video_url: j.video_url, pay_status: j.pay_status || 'paid', worker_online: j.worker_online });
    } catch {}
  }));
  hdSave(list);
}, 1500);
window.addEventListener('storage', (e) => { if (e.key === HD.key) hdBadge(); });

function hdManifest() {
  return { pages: S.pages.map(clean), mode: S.pages.length > 1 ? 'story' : V.mode, pace: V.pace, music: V.music === 'upload' && V.musicFile ? 'file' : V.music === 'upload' ? 'pad' : V.music, ...(V.music === 'upload' && V.musicFile ? { musicStart: V.musicStart, musicVol: V.musicVol } : {}), endCard: V.endCard !== false ? shopCard() : false, effects: fxRecipesOf(S.pages), ...(S.pages[0]?.lookId ? { lookId: S.pages[0].lookId } : {}) };
}

/** Wires the HD part of the Video window. Called each time the window opens. */
function hdInit() {
  const box = $('#v-hd-box'), btn = $('#v-hd');
  btn.onclick = () => hdForm(box);
  hdRenderList();
  hdPoll();
  $('#m-video').addEventListener('closed', () => { clearTimeout(HD.timer); HD.timer = 0; }, { once: true });
}

function hdForm(box) {
  if (!V.check?.ok) { toast('Fix the problems shown above first (Check tab in the editor).', 'bad'); return; }
  const usesOwnVideo = S.pages.some((p) => Object.values(p.media || {}).some((m) => m.src.startsWith('idb:')));
  if (usesOwnVideo) { box.innerHTML = `<p class="gate bad">Your own uploaded animations can't be made in HD yet. Please choose an animation from the library, or use "Create video file".</p>`; return; }
  // HD videos are phone-screen size (9:16, 1080×1920), the size WhatsApp shows full screen
  if (S.pages.some((p) => p.format !== 'story')) {
    const ok = S.pages.every((p) => tplFormats(tplById(p.template)).includes('story'));
    box.innerHTML = ok
      ? `<p class="gate">HD videos are made in phone size (Story 9:16), so they fill the screen on WhatsApp. Your design is ${esc(FORMATS[S.scene.format].label)}.</p><button class="btn primary block" id="hd-story">Switch to Story 9:16 and check it</button>`
      : `<p class="gate bad">This design has no phone-size (9:16) version, so it can't be made in HD. Use "Create video file", or pick another design.</p>`;
    const b = $('#hd-story');
    if (b) b.onclick = () => {
      for (const pg of S.pages) { pg.format = 'story'; pg.elements.forEach((e) => { if (e.type === 'text') e.auto = true; }); }
      if (typeof fitStage === 'function') fitStage();
      refresh(); rebuildVideo(); box.innerHTML = '';
      toast(V.check?.ok ? 'Switched to Story 9:16. Play the preview, then press "Get HD video" again.' : 'Switched to Story 9:16. Fix the problems shown, then press "Get HD video" again.');
    };
    return;
  }
  const me = (() => { try { return JSON.parse(localStorage.getItem('quickinvite.hd.me') || '{}'); } catch { return {}; } })();
  box.innerHTML = `<div class="hd-form">
    <p class="note" style="margin-top:12px">${icon('crown', 16)} <b>HD video</b>: a sharp MP4 made on our studio computer, the same as the preview. It usually takes a few minutes. You can close this page and come back here to download it.${V.music === 'upload' && V.musicFile ? '<br>Your song is sent with the order and used in the HD video.' : ''}</p>
    <label class="field"><span>Your name</span><input type="text" id="hd-name" maxlength="60" autocomplete="name" value="${esc(me.name || '')}"></label>
    <label class="field"><span>Mobile number</span><input type="text" id="hd-phone" inputmode="tel" maxlength="20" autocomplete="tel" placeholder="+91 98765 43210" value="${esc(me.phone || '')}"></label>
    <button class="btn primary block" id="hd-send">${icon('video', 18)}Send for HD video</button>
  </div>`;
  $('#hd-send').onclick = () => hdSend(box);
}

async function hdSend(box) {
  if (HD.busy) return;
  const name = $('#hd-name').value.trim(), phone = $('#hd-phone').value.trim();
  if (!name) return toast('Enter your name.', 'bad');
  if (phone.replace(/\D/g, '').length < 10) return toast('Enter a valid mobile number.', 'bad');
  HD.busy = true; $('#hd-send').disabled = true;
  try {
    const r = await fetch('/api/hd-order', { method: 'POST', headers: { 'content-type': 'application/json', ...shopAuth() }, body: JSON.stringify({ name, phone, manifest: hdManifest() }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'The order could not be sent. Please try again.');
    try { localStorage.setItem('quickinvite.hd.me', JSON.stringify({ name, phone })); } catch {}
    const list = hdOrders().filter((o) => o.id !== j.id);
    // a story's first page is the Bismillah: name the order after the couple instead
    const named = S.pages.flatMap((p) => p.elements).find((e) => e.type === 'text' && e.role === 'names' && e.text.trim());
    const title = named ? named.text.replace(/\s*\n\s*/g, ' ').trim() : sceneTitle(S.pages[0]);
    list.unshift({ id: j.id, token: j.token, title, at: Date.now(), status: 'PENDING', price: j.price, pay_status: j.pay_status || 'paid' });
    hdSave(list);
    if (j.song && !j.duplicate) await hdSendSong(j);
    box.innerHTML = '';
    toast(j.duplicate ? 'This video was already ordered. Showing it below.' : j.pay_status === 'unpaid' ? `Order placed. Pay ₹${j.price} below and your video is made right after.` : 'Sent. Your HD video is in the queue.');
    hdRenderList(); hdPoll(true);
  } catch (e) {
    toast(e.message, 'bad');
    const b = $('#hd-send'); if (b) b.disabled = false;
  } finally { HD.busy = false; }
}

/** Paying for an order: UPI app button (phones), QR code (computers), the UTR box and a promo code box. */
function hdPayBox(o) {
  const qr = `/api/hd-pay?op=qr&id=${encodeURIComponent(o.id)}&t=${encodeURIComponent(o.token)}`;
  const rejected = o.pay_status === 'rejected' ? `<p class="gate bad" style="margin:8px 0">${esc(o.pay_note || 'The payment could not be found.')} Check the transaction ID and send it again.</p>` : '';
  // online payment (Razorpay) first when it is switched on; the manual UPI way stays below it
  const online = o.rzp ? `<div class="hd-online"><button class="btn primary" data-rzp>${icon('crown', 16)}Pay ₹${o.price} online</button><small class="muted">UPI apps, cards or net banking. Your video starts as soon as it's paid.</small></div>` : '';
  const manual = o.upi ? `<div class="hd-pay-grid"><img alt="UPI QR code to pay ₹${o.price}" src="${qr}" loading="lazy">
    <div><p style="margin:0 0 6px"><b style="font-size:18px">Pay ₹${o.price}</b>${o.promo_code ? ` <small class="muted">(code ${esc(o.promo_code)})</small>` : ''}<br><small class="muted">to ${esc(o.upi?.payee || 'the studio')} · ${esc(o.upi?.vpa || '')}</small></p>
    ${o.upi?.link ? `<a class="btn primary sm" href="${esc(o.upi.link)}">Pay with a UPI app</a>` : ''}
    <p class="muted" style="font-size:12.5px;margin:6px 0 0">On a computer, scan the code with any UPI app (GPay, PhonePe, Paytm).</p></div></div>
    <label class="field" style="margin-top:10px"><span>After paying, enter the UPI transaction ID (UTR)</span><div class="hd-inrow"><input type="text" inputmode="numeric" maxlength="22" placeholder="12-digit UTR" data-utr><button class="btn primary sm" data-utr-send>Send</button></div></label>` : '';
  return `<div class="hd-pay" data-pay="${esc(o.id)}">${rejected}${online}${online && manual ? `<details class="hd-manual"><summary>Or pay by UPI and send the transaction ID</summary>${manual}</details>` : manual}
    <details class="hd-promo"><summary>Have a promo code?</summary><div class="hd-inrow"><input type="text" maxlength="40" placeholder="CODE" data-code style="text-transform:uppercase"><button class="btn sm" data-code-send>Apply</button></div></details>
  </div>`;
}
async function hdPayCall(id, op, val, btn) {
  const o = hdOrders().find((x) => x.id === id); if (!o) return;
  btn.disabled = true;
  try {
    const r = await fetch(`/api/hd-pay?op=${op}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, t: o.token, [op === 'utr' ? 'utr' : 'code']: val }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Please try again.');
    const list = hdOrders(), x = list.find((y) => y.id === id); Object.assign(x, { price: j.price ?? x.price, pay_status: j.pay_status, pay_note: null }); hdSave(list);
    toast(j.pay_status === 'paid' ? 'Paid. Your video is in the queue.' : op === 'utr' ? 'Thank you. The payment is being checked; your video starts right after.' : `Code applied: now ₹${j.price}.`);
    hdRenderList(); hdPoll(true);
  } catch (e) { toast(e.message, 'bad'); } finally { btn.disabled = false; }
}

function hdRow(o) {
  // every order carries a small "order link" button: the way to open it on another phone
  const link = `<button class="hd-linkbtn" data-hd-link="${esc(o.id)}" title="Open this order on any phone">${icon('share', 13)} Order link</button>`;
  return hdRowBody(o).replace(/<\/span><\/div>$/, ` ${link}</span></div>`);
}
function hdRowBody(o) {
  const t = `<b>${esc(o.title || 'Invitation')}</b>`;
  if (o.status === 'PENDING' && (o.pay_status === 'unpaid' || o.pay_status === 'rejected')) return `<div class="issue info hd-row" style="grid-template-columns:auto 1fr">${icon('crown', 16)}<span>${t} · waiting for payment${hdPayBox(o)}</span></div>`;
  if (o.status === 'PENDING' && o.pay_status === 'submitted') return `<div class="issue info hd-row" style="grid-template-columns:auto 1fr">${icon('check', 16)}<span>${t} · payment sent, being checked. Your video starts as soon as it is confirmed (usually within an hour, 9 am to 10 pm).</span></div>`;
  if (o.status === 'COMPLETED' && o.video_url) {
    return `<div class="issue info hd-row" style="grid-template-columns:auto 1fr">${icon('check', 16)}<span>${t} · HD video ready${o.seconds ? ` (${Math.round(o.seconds)} s)` : ''}
      <span class="share-row" style="margin-top:8px"><button class="btn primary sm" data-hd-dl="${esc(o.id)}">${icon('download', 16)}Download</button>
      <button class="btn ghost sm" data-hd-wa="${esc(o.id)}">${icon('whatsapp', 16)}WhatsApp</button>
      <a class="btn ghost sm" href="${esc(o.video_url)}" target="_blank" rel="noopener">${icon('play', 16)}Open</a></span>
      ${o.keep_until ? `<small class="muted" style="display:block;margin-top:6px">Download it to keep it: the video stays here until ${new Date(o.keep_until).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}.</small>` : ''}</span></div>`;
  }
  if (o.status === 'COMPLETED' && o.removed) return `<div class="issue info hd-row" style="grid-template-columns:auto 1fr">${icon('clock', 16)}<span>${t} · this HD video was removed ${o.keep_until ? 'after 30 days' : ''} to free space. If you still need it, contact the studio.</span></div>`;
  if (o.status === 'FAILED') return `<div class="issue critical hd-row" style="grid-template-columns:auto 1fr">${icon('alert', 16)}<span>${t} · could not be made.${o.error ? '<br>' + esc(o.error) : ''}</span></div>`;
  if (o.status === 'PROCESSING') {
    return `<div class="issue warn hd-row" style="grid-template-columns:auto 1fr">${icon('video', 16)}<span>${t} · being made… ${o.progress || 0}%
      <span style="display:block;height:6px;border-radius:3px;background:var(--line);margin-top:6px;overflow:hidden"><i style="display:block;height:100%;width:${o.progress || 0}%;background:var(--emerald)"></i></span></span></div>`;
  }
  const where = o.ahead ? `${o.ahead} video${o.ahead > 1 ? 's' : ''} ahead of yours` : 'next in line';
  const off = o.worker_online === false ? '<br>The studio computer is off right now; your video starts as soon as it is back on. It will not be lost.' : '';
  return `<div class="issue info hd-row" style="grid-template-columns:auto 1fr">${icon('video', 16)}<span>${t} · in the queue (${where})${off}</span></div>`;
}

function hdRenderList() {
  // the Video window's list and the "My HD videos" page show the same orders
  for (const el of [$('#v-hd-list'), $('#orders-list')]) {
    if (!el) continue;
    // never redraw under someone typing a transaction ID or a code; keep what they typed across redraws
    if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') continue;
    const typed = {}; $$('[data-pay]', el).forEach((b) => (typed[b.dataset.pay] = { utr: $('[data-utr]', b)?.value || '', code: $('[data-code]', b)?.value || '' }));
    const list = hdOrders(), page = el.id === 'orders-list';
    el.innerHTML = list.length ? `${page ? '' : `<p class="muted" style="font-size:13px;margin:14px 0 6px"><b>Your HD videos</b> · <a href="#orders">all of them</a></p>`}` + list.map(hdRow).join('')
      : page ? '<p class="muted">No HD videos on this phone yet. Open a video invitation, press <b>Video</b>, then <b>HD video</b>. If you ordered on another phone, open its order link here.</p>' : '';
    $$('[data-hd-dl]', el).forEach((b) => (b.onclick = () => hdDownload(b.dataset.hdDl, b)));
    $$('[data-hd-wa]', el).forEach((b) => (b.onclick = () => hdShare(b.dataset.hdWa, b)));
    $$('[data-hd-link]', el).forEach((b) => (b.onclick = () => hdCopyLink(b.dataset.hdLink)));
    $$('[data-pay]', el).forEach((box) => {
      const id = box.dataset.pay;
      if (typed[id]) { const u = $('[data-utr]', box), c = $('[data-code]', box); if (u) u.value = typed[id].utr; if (c) c.value = typed[id].code; }
      $('[data-utr-send]', box)?.addEventListener('click', (e) => { const v = $('[data-utr]', box).value.replace(/\s/g, ''); if (v.length < 8) return toast('Enter the transaction ID from your payment app (usually 12 digits).', 'bad'); hdPayCall(id, 'utr', v, e.currentTarget); });
      $('[data-code-send]', box)?.addEventListener('click', (e) => { const v = $('[data-code]', box).value.trim(); if (v) hdPayCall(id, 'promo', v, e.currentTarget); });
      $('[data-rzp]', box)?.addEventListener('click', (e) => hdPayOnline(id, e.currentTarget));
    });
  }
}

/** Online payment through Razorpay's own checkout window (loaded only when someone pays). */
function loadRzp() {
  if (window.Razorpay) return Promise.resolve();
  return (HD.rzpLoad ||= new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'https://checkout.razorpay.com/v1/checkout.js'; sc.onload = ok; sc.onerror = () => { HD.rzpLoad = null; no(new Error('The payment window could not load. Check your connection, or pay by UPI below.')); }; document.head.appendChild(sc); }));
}
async function hdPayOnline(id, btn) {
  const o = hdOrders().find((x) => x.id === id); if (!o) return;
  const call = async (op, body) => { const r = await fetch('/api/hd-pay?op=' + op, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, t: o.token, ...body }) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Please try again.'); return j; };
  btn.disabled = true;
  try {
    const [ord] = await Promise.all([call('rzp-order'), loadRzp()]);
    let me = {}; try { me = JSON.parse(localStorage.getItem('quickinvite.hd.me') || '{}'); } catch {}
    await new Promise((done) => {
      const rz = new window.Razorpay({ key: ord.key, order_id: ord.order_id, amount: ord.amount, currency: ord.currency, name: ord.name, description: ord.description,
        prefill: { name: me.name || '', contact: me.phone || '' }, theme: { color: '#1F5F4A' },
        handler: async (resp) => {
          try { await call('rzp-verify', resp); const list = hdOrders(), x = list.find((y) => y.id === id); Object.assign(x, { pay_status: 'paid', pay_note: null }); hdSave(list); toast('Paid. Your video is in the queue.'); }
          catch (e) { toast(e.message, 'bad'); }
          hdRenderList(); hdPoll(true); done();
        },
        modal: { ondismiss: done } });
      rz.on('payment.failed', (r) => toast(r?.error?.description || 'The payment did not go through. Please try again.', 'bad'));
      rz.open();
    });
  } catch (e) { toast(e.message, 'bad'); } finally { btn.disabled = false; }
}

/** The order's own link: opens it on any phone ("My HD videos"), to pay, follow and download it there. */
const hdLinkOf = (o) => `${location.origin}${location.pathname}#order/${encodeURIComponent(o.id)}/${encodeURIComponent(o.token)}`;
async function hdCopyLink(id) {
  const o = hdOrders().find((x) => x.id === id); if (!o) return;
  const url = hdLinkOf(o);
  try { if (navigator.share) await navigator.share({ title: o.title || 'My HD video', url }); else { await navigator.clipboard.writeText(url); toast('Link copied. Keep it to open this video on any phone.'); } }
  catch { try { await navigator.clipboard.writeText(url); toast('Link copied.'); } catch { prompt('Your order link:', url); } }
}
/** #order/<id>/<key>: adds that order to this phone's list and shows "My HD videos". */
function hdOpenLink(hash) {
  const m = /^#order\/([^/]+)\/([^/]+)$/.exec(hash || ''); if (!m) return false;
  const id = decodeURIComponent(m[1]), token = decodeURIComponent(m[2]), list = hdOrders();
  if (!list.some((o) => o.id === id)) { list.unshift({ id, token, title: 'HD video', at: Date.now(), status: 'PENDING', pay_status: 'paid' }); hdSave(list); }
  history.replaceState(null, '', '#orders'); return true;
}

async function hdFetchBlob(o, btn) {
  btn.disabled = true;
  try { const r = await fetch(o.video_url); if (!r.ok) throw 0; return await r.blob(); }
  catch { return null; } finally { btn.disabled = false; }
}
async function hdDownload(id, btn) {
  const o = hdOrders().find((x) => x.id === id); if (!o) return;
  const blob = await hdFetchBlob(o, btn);
  const name = `${slug(o.title)}-invitation-hd.mp4`;
  if (!blob || !downloadBlob(new Blob([blob], { type: 'video/mp4' }), name)) window.open(o.video_url, '_blank', 'noopener');
}
async function hdShare(id, btn) {
  const o = hdOrders().find((x) => x.id === id); if (!o) return;
  const blob = await hdFetchBlob(o, btn);
  if (blob) {
    const file = new File([blob], `${slug(o.title)}-invitation-hd.mp4`, { type: 'video/mp4' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: o.title }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  }
  window.open('https://wa.me/?text=' + encodeURIComponent(`${o.title || 'Our invitation'}\n${o.video_url}`), '_blank', 'noopener');
}

/** Asks the server about unfinished orders: every 8 s while the Video window is open. */
async function hdPoll(now = false) {
  clearTimeout(HD.timer);
  const open = hdOrders().filter((o) => !['COMPLETED', 'FAILED'].includes(o.status));
  if (!open.length || ($('#m-video').hidden && S.view !== 'orders')) return; // the Video window or the My HD videos page
  if (!now) {
    const list = hdOrders();
    await Promise.all(open.map(async (o) => {
      try {
        const r = await fetch(`/api/hd-status?id=${encodeURIComponent(o.id)}&t=${encodeURIComponent(o.token)}`);
        const j = await r.json();
        const x = list.find((y) => y.id === o.id);
        if (r.status === 404) { x.status = 'FAILED'; x.error = 'This order was not found.'; return; }
        if (r.ok) Object.assign(x, { status: j.status, progress: j.progress, ahead: j.ahead, video_url: j.video_url, keep_until: j.keep_until, removed: j.removed, seconds: j.seconds, error: j.error, worker_online: j.worker_online,
          price: j.price ?? x.price, pay_status: j.pay_status || 'paid', pay_note: j.pay_note, promo_code: j.promo_code, upi: j.upi, rzp: j.rzp });
      } catch {}
    }));
    hdSave(list);
    hdRenderList();
  }
  HD.timer = setTimeout(() => hdPoll(), now ? 1500 : 8000);
}

/** The customer's own song goes with the order: signed by the server, sent straight to storage (R2, or Cloudinary), then confirmed.
 *  If it can't be sent, the order is made with the built-in music (and the customer is told). */
async function hdSendSong(order) {
  const call = async (op, body) => { const r = await fetch('/api/hd-pay?op=' + op, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: order.id, t: order.token, ...body }) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'failed'); return j; };
  const b = $('#hd-send'); if (b) b.textContent = 'Sending your song…';
  try {
    const ext = (/\.([a-z0-9]{2,4})$/i.exec(V.musicFile.name || '') || [, ''])[1].toLowerCase() || ({ 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/wav': 'wav', 'audio/ogg': 'ogg' })[V.musicFile.type] || 'mp3';
    const sg = await call('song-sign', { ext });
    let url;
    if (sg.put) { // R2: the file goes up as it is
      const up = await fetch(sg.put, { method: 'PUT', headers: { 'content-type': sg.type }, body: V.musicFile });
      if (!up.ok) throw new Error('upload failed'); url = sg.url;
    } else {
      const f = new FormData(); f.set('file', V.musicFile); f.set('api_key', sg.api_key); f.set('timestamp', String(sg.timestamp)); f.set('public_id', sg.public_id); f.set('signature', sg.signature);
      const up = await fetch(sg.url, { method: 'POST', body: f }); const uj = await up.json().catch(() => ({}));
      if (!up.ok || !uj.secure_url) throw new Error(uj.error?.message || 'upload failed'); url = uj.secure_url;
    }
    await call('song-done', { url });
  } catch {
    try { await call('song-skip'); } catch {}
    toast('Your song could not be sent, so the HD video uses the built-in music.', 'bad');
  }
}
