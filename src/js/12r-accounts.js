// ───────────────────────────── Shop accounts (#shop) and the owner's admin screen (#admin) ─────────────────────────────
// Shops sign in with phone + password (api/shop). Once the studio approves them they pay the shop price and their
// end card (logo, name, phone) goes on every HD video they order. The admin screen (api/admin) checks payments,
// approves shops, makes promo codes and can make an HD video again.

const ACC = { shopKey: 'quickinvite.shopacct.v1', adminKey: 'quickinvite.admin.v1' };
const shopSession = () => { try { return JSON.parse(localStorage.getItem(ACC.shopKey) || 'null'); } catch { return null; } };
const shopAuth = () => { const s = shopSession(); return s?.token ? { authorization: 'Bearer ' + s.token } : {}; };
const adminToken = () => { try { return sessionStorage.getItem(ACC.adminKey) || ''; } catch { return ''; } };

async function api(path, body, auth = {}) {
  const r = await fetch(path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...auth }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Something went wrong. Please try again.'); e.status = r.status; throw e; }
  return j;
}

// the shop's end card lives in its account; this device keeps a copy (used by previews and browser recordings)
function shopCardSync(card) { // called by saveShopCard (12c)
  if (shopSession()?.token) api('/api/shop?op=card', { card: card || null }, shopAuth()).catch(() => toast('The card is saved on this device; it could not be saved to your shop account.', 'bad'));
}

// ── shop page ──
async function renderShop() {
  const box = $('#shop-box'), ses = shopSession();
  if (!ses?.token) return shopSignIn(box);
  box.innerHTML = `<p class="muted">Loading…</p>`;
  try {
    const [{ shop }, { orders }] = await Promise.all([api('/api/shop?op=me', null, shopAuth()), api('/api/shop?op=orders', null, shopAuth())]);
    localStorage.setItem(ACC.shopKey, JSON.stringify({ ...ses, shop }));
    if (shop.card) { try { localStorage.setItem(SHOP_KEY, JSON.stringify(shop.card)); } catch {} }
    const cfg = await api('/api/hd-pay?op=config').catch(() => ({ on: false, prices: {} }));
    const badge = { pending: ['warn', 'Waiting for approval', 'The studio will approve your shop soon. Until then videos are at the customer price.'], approved: ['info', 'Approved', cfg.on ? `You pay ₹${cfg.prices.shop} for each HD video, and your card is added at the end.` : 'Your card is added at the end of every HD video.'], rejected: ['critical', 'Not approved', 'Please contact the studio.'] }[shop.status] || ['info', shop.status, ''];
    const st = (o) => (o.status === 'COMPLETED' ? 'Ready' : o.status === 'FAILED' ? 'Could not be made' : o.pay_status === 'unpaid' ? 'Waiting for payment' : o.pay_status === 'submitted' ? 'Payment being checked' : o.status === 'PROCESSING' ? `Being made ${o.progress}%` : 'In the queue');
    box.innerHTML = `<div class="acct-card"><div><h2 style="margin:0">${esc(shop.shop_name)}</h2><p class="muted" style="margin:4px 0">${esc(shop.name)} · ${esc(shop.phone)}${shop.city ? ' · ' + esc(shop.city) : ''}</p></div>
      <div class="issue ${badge[0]}">${icon(shop.status === 'approved' ? 'check' : 'alert', 16)}<span><b>${badge[1]}</b><br>${esc(badge[2])}</span></div></div>
      <h3>Your end card</h3><p class="muted">Upload your logo and phone number in the Video window of any design (“Card at the end”). It is saved to your shop and used on every HD video you order.</p>
      ${shop.card ? `<div class="shop-row"><div class="shop-logo">${shop.card.logo ? `<img alt="Your logo" src="${esc(mediaUrl(shop.card.logo) || shop.card.logo)}">` : esc(shop.card.name || '')}</div><div><b>${esc(shop.card.name || '')}</b><br><span class="muted">${esc(shop.card.phone || '')}</span></div></div>` : '<p class="note">No card yet.</p>'}
      <h3>Your HD videos</h3>
      ${orders.length ? `<div class="acct-table"><table><thead><tr><th>Date</th><th>Name</th><th>Price</th><th>Status</th><th></th></tr></thead><tbody>${orders.map((o) => `<tr><td>${new Date(o.created_at).toLocaleDateString()}</td><td>${esc(o.name)}</td><td>₹${o.price}</td><td>${st(o)}</td><td>${o.video_url ? `<a href="${esc(o.video_url)}" target="_blank" rel="noopener">Open</a>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">None yet. Make a design, then press “Get HD video” in the Video window.</p>'}
      <button class="btn ghost" id="shop-out">Sign out</button>`;
    $('#shop-out').onclick = () => { localStorage.removeItem(ACC.shopKey); renderShop(); toast('Signed out.'); };
  } catch (e) {
    if (e.status === 401) { localStorage.removeItem(ACC.shopKey); return shopSignIn(box); }
    box.innerHTML = `<p class="gate bad">${esc(e.message)}</p>`;
  }
}

function shopSignIn(box, mode = 'login') {
  box.innerHTML = `<div class="acct-form">
    <div class="seg" style="margin-bottom:12px"><button data-m="login" class="${mode === 'login' ? 'on' : ''}">Sign in</button><button data-m="signup" class="${mode === 'signup' ? 'on' : ''}">Register your shop</button></div>
    ${mode === 'signup' ? `<label class="field"><span>Your name</span><input id="sa-name" maxlength="80" autocomplete="name"></label>
    <label class="field"><span>Shop name</span><input id="sa-shop" maxlength="120" autocomplete="organization"></label>
    <label class="field"><span>City</span><input id="sa-city" maxlength="80"></label>` : ''}
    <label class="field"><span>Mobile number</span><input id="sa-phone" inputmode="tel" maxlength="20" autocomplete="tel" placeholder="+91 98765 43210"></label>
    <label class="field"><span>Password</span><input id="sa-pass" type="password" maxlength="100" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}"><small>${mode === 'signup' ? 'At least 8 characters.' : ''}</small></label>
    <button class="btn primary block" id="sa-go">${mode === 'signup' ? 'Register' : 'Sign in'}</button>
    <p class="note">Shops get a lower price for each HD video once approved, and their own card at the end of every video. Customers don't need an account.</p></div>`;
  $$('[data-m]', box).forEach((b) => (b.onclick = () => shopSignIn(box, b.dataset.m)));
  $('#sa-go').onclick = async (e) => {
    const v = (id) => ($('#' + id)?.value || '').trim(), btn = e.currentTarget; btn.disabled = true;
    try {
      const j = mode === 'signup'
        ? await api('/api/shop?op=signup', { name: v('sa-name'), shop_name: v('sa-shop'), city: v('sa-city'), phone: v('sa-phone'), password: $('#sa-pass').value })
        : await api('/api/shop?op=login', { phone: v('sa-phone'), password: $('#sa-pass').value });
      localStorage.setItem(ACC.shopKey, JSON.stringify({ token: j.token, shop: j.shop }));
      toast(mode === 'signup' ? 'Registered. The studio will approve your shop soon.' : 'Signed in.');
      renderShop();
    } catch (err) { toast(err.message, 'bad'); btn.disabled = false; }
  };
}

// ── admin screen ──
const ADM = { tab: 'payments' };
async function renderAdmin() {
  const box = $('#admin-box');
  if (!adminToken()) {
    box.innerHTML = `<div class="acct-form"><label class="field"><span>Admin password</span><input id="ad-pass" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false"></label><label class="check-row" style="margin:-4px 0 10px"><input type="checkbox" id="ad-show"><span>Show the password</span></label><button class="btn primary block" id="ad-go">Sign in</button></div>`;
    const go = async (e) => { try { const j = await api('/api/admin?op=login', { password: $('#ad-pass').value }); sessionStorage.setItem(ACC.adminKey, j.token); renderAdmin(); } catch (err) { toast(err.message, 'bad'); } };
    $('#ad-go').onclick = go; $('#ad-pass').onkeydown = (e) => { if (e.key === 'Enter') go(); }; // braces: returning false from onkeydown would cancel every other key
    $('#ad-show').onchange = (e) => { $('#ad-pass').type = e.target.checked ? 'text' : 'password'; $('#ad-pass').focus(); };
    return;
  }
  const A = { authorization: 'Bearer ' + adminToken() };
  let d;
  try { d = await api('/api/admin?op=summary', null, A); }
  catch (e) { if (e.status === 401) { sessionStorage.removeItem(ACC.adminKey); return renderAdmin(); } box.innerHTML = `<p class="gate bad">${esc(e.message)}</p>`; return; }
  const act = async (op, body, msg) => { try { await api('/api/admin?op=' + op, body, A); if (msg) toast(msg); renderAdmin(); } catch (e) { toast(e.message, 'bad'); } };
  const when = (t) => (t ? new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '');
  const seen = d.worker_seen ? (Date.now() - new Date(d.worker_seen)) / 60000 : Infinity;
  const quietMin = Math.round(seen), waitMin = d.waiting?.oldest ? Math.round((Date.now() - new Date(d.waiting.oldest)) / 60000) : 0;
  // the PC asks for work every few minutes while idle (every 15 by default): quiet for longer with videos waiting = a problem
  const quiet = d.waiting?.n > 0 && seen > 20;
  const pend = d.shops.filter((s) => s.status === 'pending').length;
  const tabs = [['payments', `Payments to check (${d.payments.length})`], ['orders', 'HD orders'], ['shops', `Shops${pend ? ` (${pend} new)` : ''}`], ['promos', 'Promo codes']];
  box.innerHTML = `<div class="adm-head"><div class="adm-stat"><b>₹${d.money.month}</b><span>paid in the last 30 days (${d.money.month_n} video${d.money.month_n === 1 ? '' : 's'})</span></div>
    <div class="adm-stat"><b class="${seen < 20 ? 'ok' : 'bad'}">${seen < 20 ? 'On' : 'Off'}</b><span>rendering PC${d.worker_seen ? ', last seen ' + when(d.worker_seen) : ''}</span></div>
    <a class="btn primary sm" href="#playground">Effects Playground</a><button class="btn ghost sm" id="adm-out">Sign out</button></div>
    ${quiet ? `<div class="gate bad" style="margin:0 0 12px">${icon('alert', 16)} <b>${d.waiting.n} paid video${d.waiting.n === 1 ? ' is' : 's are'} waiting</b> (the oldest for ${waitMin} min) and the rendering PC hasn't checked in for ${quietMin === Infinity ? 'a long time' : quietMin + ' min'}. Check that the PC is on, awake and online, and that the HD worker window is running.</div>` : ''}
    <details class="adm-pcs"><summary>Rendering PC${(d.workers || []).length > 1 ? 's' : ''}: ${(d.workers || []).length ? (d.workers || []).map((w) => esc(w.id)).join(', ') : 'none yet'}</summary>${(d.workers || []).map((w) => { const m = (Date.now() - new Date(w.seen_at)) / 60000, i = w.info || {}; return `<div class="pg-row"><span><b>${esc(w.id)}</b> · ${m < 20 ? '<b style="color:var(--ok)">on</b>' : '<b style="color:var(--danger)">quiet</b>'} · last seen ${when(w.seen_at)}${i.version ? ` · code ${esc(i.version)}` : ''}${i.started ? ` · running since ${when(i.started)}` : ''}${i.freeGB != null ? ` · ${i.freeGB} GB free` : ''}${i.cpus ? ` · ${i.cpus} CPUs` : ''}${w.job ? `<br>Making “${esc(w.job.name)}” · ${w.job.progress}% · started ${when(w.job.started_at)}` : ''}</span></div>`; }).join('')}<p class="note">An idle PC checks in about every ${(d.workers?.[0]?.info?.idleMinutes) || 15} minutes; during and just after an order every few seconds.</p></details>
    <div class="fx-tags adm-tabs">${tabs.map(([k, n]) => `<button data-t="${k}" class="${ADM.tab === k ? 'on' : ''}">${n}</button>`).join('')}</div><div id="adm-body"></div>`;
  $$('[data-t]', box).forEach((b) => (b.onclick = () => { ADM.tab = b.dataset.t; renderAdmin(); }));
  $('#adm-out').onclick = () => { sessionStorage.removeItem(ACC.adminKey); renderAdmin(); };
  const body = $('#adm-body');
  const payTxt = (o) => ({ unpaid: 'Not paid', submitted: 'UTR sent', paid: 'Paid', rejected: 'Rejected' }[o.pay_status] || o.pay_status);
  const stTxt = (o) => ({ PENDING: o.pay_status === 'paid' ? 'In the queue' : 'Waiting for payment', PROCESSING: `Being made ${o.progress}%`, COMPLETED: 'Ready', FAILED: 'Failed' }[o.status] || o.status);
  if (ADM.tab === 'payments') {
    body.innerHTML = d.payments.length ? d.payments.map((o) => `<div class="adm-pay"><div><b>₹${o.price}</b> · ${esc(o.name)} · ${esc(o.phone)}<br><span class="muted">UTR <b class="mono">${esc(o.utr)}</b>${o.promo_code ? ' · code ' + esc(o.promo_code) : ''} · ${when(o.created_at)} · ${o.pages} page(s)</span></div>
      <div class="adm-btns"><button class="btn primary sm" data-ok="${esc(o.id)}">${icon('check', 14)}Received</button><button class="btn ghost sm" data-no="${esc(o.id)}">Not received</button></div></div>`).join('')
      : `<p class="muted">Nothing to check. Customers' UPI transaction IDs appear here; check each one in your bank or UPI app, then press Received.</p>`;
    $$('[data-ok]', body).forEach((b) => (b.onclick = () => act('payment', { id: b.dataset.ok, approve: true }, 'Marked as paid. The PC makes it next.')));
    $$('[data-no]', body).forEach((b) => (b.onclick = () => { const note = prompt('Message for the customer:', 'Payment not found. Check the transaction ID and send it again.'); if (note !== null) act('payment', { id: b.dataset.no, approve: false, note }, 'The customer will see your message.'); }));
  } else if (ADM.tab === 'orders') {
    body.innerHTML = `<div class="acct-table"><table><thead><tr><th>Date</th><th>Customer</th><th>Price</th><th>Payment</th><th>Video</th><th></th></tr></thead><tbody>${d.orders.map((o) => `<tr>
      <td>${when(o.created_at)}</td><td>${esc(o.name)}<br><small class="muted">${o.source === 'playground' ? 'Effects Playground' : esc(o.phone) + (o.shop_id ? ' · shop' : '')}</small></td><td>₹${o.price}</td><td>${payTxt(o)}${o.utr ? `<br><small class="mono">${esc(o.utr)}</small>` : ''}</td>
      <td>${stTxt(o)}${o.made_in ? `<br><small class="muted">made in ${o.made_in >= 60 ? Math.floor(o.made_in / 60) + ' min ' : ''}${o.made_in % 60} s${o.attempts > 1 ? ` · ${o.attempts} attempts` : ''}</small>` : ''}${o.error ? `<br><small class="muted">${esc(o.error)}</small>` : ''}</td>
      <td>${o.video_url ? `<a href="${esc(o.video_url)}" target="_blank" rel="noopener">Open</a> ` : ''}${['COMPLETED', 'FAILED'].includes(o.status) ? `<button class="btn ghost sm" data-remake="${esc(o.id)}">Make again</button>` : ''}${o.status === 'PENDING' ? `<button class="btn ghost sm" data-cancel="${esc(o.id)}">Cancel</button>` : ''}${o.pay_status === 'unpaid' && o.status === 'PENDING' ? `<button class="btn ghost sm" data-free="${esc(o.id)}">Mark paid</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
    $$('[data-remake]', body).forEach((b) => (b.onclick = () => act('order', { id: b.dataset.remake, action: 'remake' }, 'Back in the queue.')));
    $$('[data-cancel]', body).forEach((b) => (b.onclick = () => confirm('Cancel this order? It will not be made.') && act('order', { id: b.dataset.cancel, action: 'cancel' }, 'Cancelled.')));
    $$('[data-free]', body).forEach((b) => (b.onclick = () => confirm('Mark as paid (cash, or free)? The PC makes it next.') && act('payment', { id: b.dataset.free, approve: true }, 'Marked as paid.')));
  } else if (ADM.tab === 'shops') {
    body.innerHTML = d.shops.length ? `<div class="acct-table"><table><thead><tr><th>Shop</th><th>Owner</th><th>City</th><th>Registered</th><th>Status</th><th></th></tr></thead><tbody>${d.shops.map((s) => `<tr>
      <td><b>${esc(s.shop_name)}</b>${s.has_card ? ' <small class="muted">· card</small>' : ''}</td><td>${esc(s.name)}<br><small class="muted">${esc(s.phone)}</small></td><td>${esc(s.city)}</td><td>${when(s.created_at)}</td><td>${esc(s.status)}</td>
      <td>${s.status !== 'approved' ? `<button class="btn primary sm" data-sok="${esc(s.id)}">Approve</button>` : ''}${s.status !== 'rejected' ? ` <button class="btn ghost sm" data-sno="${esc(s.id)}">${s.status === 'approved' ? 'Remove approval' : 'Reject'}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted">No shops yet. Shops register on the “For shops” page.</p>';
    $$('[data-sok]', body).forEach((b) => (b.onclick = () => act('shop', { id: b.dataset.sok, approve: true }, 'Approved.')));
    $$('[data-sno]', body).forEach((b) => (b.onclick = () => act('shop', { id: b.dataset.sno, approve: false }, 'Done.')));
  } else {
    body.innerHTML = `<div class="adm-promo"><input id="pc-code" placeholder="CODE" maxlength="40" style="text-transform:uppercase"><input id="pc-pct" type="number" min="1" max="100" value="100" title="Discount %"><span>% off</span>
      <input id="pc-max" type="number" min="1" placeholder="Uses (any)"><input id="pc-exp" type="date" title="Expires"><input id="pc-note" placeholder="Note" maxlength="120"><button class="btn primary sm" id="pc-add">Save code</button></div>
      ${d.promos.length ? `<div class="acct-table"><table><thead><tr><th>Code</th><th>Discount</th><th>Used</th><th>Expires</th><th>Note</th><th></th></tr></thead><tbody>${d.promos.map((p) => `<tr class="${p.active ? '' : 'off'}">
        <td class="mono"><b>${esc(p.code)}</b></td><td>${p.discount_pct}%</td><td>${p.used}${p.max_uses ? ' / ' + p.max_uses : ''}</td><td>${p.expires_at ? new Date(p.expires_at).toLocaleDateString() : '—'}</td><td>${esc(p.note)}</td>
        <td><button class="btn ghost sm" data-pa="${esc(p.code)}" data-on="${p.active ? 0 : 1}">${p.active ? 'Turn off' : 'Turn on'}</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No codes yet.</p>'}`;
    $('#pc-add').onclick = () => act('promo', { code: $('#pc-code').value, discount_pct: +$('#pc-pct').value, max_uses: +$('#pc-max').value || null, expires_at: $('#pc-exp').value, note: $('#pc-note').value }, 'Code saved.');
    $$('[data-pa]', body).forEach((b) => (b.onclick = () => act('promo-active', { code: b.dataset.pa, active: b.dataset.on === '1' })));
  }
}
