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
  const tabs = [['payments', `Payments to check (${d.payments.length})`], ['orders', 'HD orders'], ['shops', `Shops${pend ? ` (${pend} new)` : ''}`], ['promos', 'Promo codes'], ['storage', 'Storage'], ['problems', `Problems${d.problems?.new || d.problems?.failed ? ` (${(d.problems.new || 0) + (d.problems.failed || 0)})` : ''}`]];
  const probAlert = (d.problems?.new || 0) + (d.problems?.failed || 0);
  box.innerHTML = `<div class="adm-head"><div class="adm-stat"><b>₹${d.money.month}</b><span>paid in the last 30 days (${d.money.month_n} video${d.money.month_n === 1 ? '' : 's'})</span></div>
    <div class="adm-stat"><b class="${seen < 20 ? 'ok' : 'bad'}">${seen < 20 ? 'On' : 'Off'}</b><span>rendering PC${d.worker_seen ? ', last seen ' + when(d.worker_seen) : ''}</span></div>
    <a class="btn primary sm" href="#playground">Effects Playground</a><button class="btn ghost sm" id="adm-out">Sign out</button></div>
    ${quiet ? `<div class="gate bad" style="margin:0 0 12px">${icon('alert', 16)} <b>${d.waiting.n} paid video${d.waiting.n === 1 ? ' is' : 's are'} waiting</b> (the oldest for ${waitMin} min) and the rendering PC hasn't checked in for ${quietMin === Infinity ? 'a long time' : quietMin + ' min'}. Check that the PC is on, awake and online, and that the HD worker window is running.</div>` : ''}
    ${probAlert && ADM.tab !== 'problems' ? `<div class="gate bad" style="margin:0 0 12px">${icon('alert', 16)} <b>${d.problems.failed ? `${d.problems.failed} video${d.problems.failed === 1 ? '' : 's'} failed in the last day` : ''}${d.problems.failed && d.problems.new ? ' and ' : ''}${d.problems.new ? `${d.problems.new} new problem${d.problems.new === 1 ? '' : 's'}` : ''}.</b> <button class="link" data-t="problems">See Problems</button></div>` : ''}
    <details class="adm-pcs"><summary>Rendering PC${(d.workers || []).length > 1 ? 's' : ''}: ${(d.workers || []).length ? (d.workers || []).map((w) => esc(w.id)).join(', ') : 'none yet'}</summary>${(d.workers || []).map((w) => { const m = (Date.now() - new Date(w.seen_at)) / 60000, i = w.info || {}; return `<div class="pg-row"><span><b>${esc(w.id)}</b> · ${m < 20 ? '<b style="color:var(--ok)">on</b>' : '<b style="color:var(--danger)">quiet</b>'} · last seen ${when(w.seen_at)}${i.version ? ` · code ${esc(i.version)}` : ''}${i.started ? ` · running since ${when(i.started)}` : ''}${i.freeGB != null ? ` · ${i.freeGB} GB free` : ''}${i.cpus ? ` · ${i.cpus} CPUs` : ''}${w.job ? `<br>Making “${esc(w.job.name)}” · ${w.job.progress}% · started ${when(w.job.started_at)}` : ''}</span></div>`; }).join('')}<p class="note">An idle PC checks in about every ${(d.workers?.[0]?.info?.idleMinutes) || 15} minutes; during and just after an order every few seconds.</p></details>
    <div class="fx-tags adm-tabs">${tabs.map(([k, n]) => `<button data-t="${k}" class="${ADM.tab === k ? 'on' : ''}">${n}</button>`).join('')}</div><div id="adm-body"></div>`;
  $$('[data-t]', box).forEach((b) => (b.onclick = () => { ADM.tab = b.dataset.t; renderAdmin(); }));
  $('#adm-out').onclick = () => { sessionStorage.removeItem(ACC.adminKey); renderAdmin(); };
  const body = $('#adm-body');
  const payTxt = (o) => ({ unpaid: 'Not paid', submitted: 'UTR sent', paid: 'Paid', rejected: 'Rejected' }[o.pay_status] || o.pay_status);
  const stTxt = (o) => ({ PENDING: o.pay_status === 'paid' ? 'In the queue' : 'Waiting for payment', PROCESSING: `Being made ${o.progress}%`, COMPLETED: 'Ready', FAILED: 'Failed' }[o.status] || o.status);
  if (ADM.tab === 'payments') {
    body.innerHTML = d.payments.length ? d.payments.map((o) => `<div class="adm-pay"><div><b>₹${o.price}</b> · ${esc(o.name)} · ${esc(o.phone)}<br><span class="muted">UTR <b class="mono">${esc(o.utr)}</b>${o.promo_code ? ' · code ' + esc(o.promo_code) : ''} · ${when(o.created_at)} · ${o.pages} page(s)</span>${admDesign(o)}</div>
      <div class="adm-btns"><button class="btn primary sm" data-ok="${esc(o.id)}">${icon('check', 14)}Received</button><button class="btn ghost sm" data-no="${esc(o.id)}">Not received</button></div></div>`).join('')
      : `<p class="muted">Nothing to check. Customers' UPI transaction IDs appear here; check each one in your bank or UPI app, then press Received.</p>`;
    $$('[data-ok]', body).forEach((b) => (b.onclick = () => act('payment', { id: b.dataset.ok, approve: true }, 'Marked as paid. The PC makes it next.')));
    $$('[data-no]', body).forEach((b) => (b.onclick = () => { const note = prompt('Message for the customer:', 'Payment not found. Check the transaction ID and send it again.'); if (note !== null) act('payment', { id: b.dataset.no, approve: false, note }, 'The customer will see your message.'); }));
  } else if (ADM.tab === 'orders') {
    body.innerHTML = `<div class="acct-table"><table><thead><tr><th>Date</th><th>Customer</th><th>Price</th><th>Payment</th><th>Video</th><th></th></tr></thead><tbody>${d.orders.map((o) => `<tr>
      <td>${when(o.created_at)}</td><td>${esc(o.name)}<br><small class="muted">${o.source === 'playground' ? 'Effects Playground' : esc(o.phone) + (o.shop_id ? ' · shop' : '')}</small>${admDesign(o)}</td><td>₹${o.price}</td><td>${payTxt(o)}${o.utr ? `<br><small class="mono">${esc(o.utr)}</small>` : ''}</td>
      <td>${stTxt(o)}${o.made_in ? `<br><small class="muted">made in ${o.made_in >= 60 ? Math.floor(o.made_in / 60) + ' min ' : ''}${o.made_in % 60} s${o.attempts > 1 ? ` · ${o.attempts} attempts` : ''}</small>` : ''}${o.error ? `<br><small class="muted">${esc(o.error)}</small>` : ''}</td>
      <td>${o.video_url ? `<a href="${esc(o.video_url)}" target="_blank" rel="noopener">Open</a> ` : ''}${['COMPLETED', 'FAILED'].includes(o.status) ? `<button class="btn ghost sm" data-remake="${esc(o.id)}">Make again</button>` : ''}${o.status === 'PENDING' ? `<button class="btn ghost sm" data-cancel="${esc(o.id)}">Cancel</button>` : ''}${o.pay_status === 'unpaid' && o.status === 'PENDING' ? `<button class="btn ghost sm" data-free="${esc(o.id)}">Mark paid</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
    $$('[data-remake]', body).forEach((b) => (b.onclick = () => confirm('Make this video again? The current video (if any) is deleted from storage and a new one is made.') && act('order', { id: b.dataset.remake, action: 'remake' }, 'Back in the queue.')));
    $$('[data-cancel]', body).forEach((b) => (b.onclick = () => confirm('Cancel this order? It will not be made.') && act('order', { id: b.dataset.cancel, action: 'cancel' }, 'Cancelled.')));
    $$('[data-free]', body).forEach((b) => (b.onclick = () => confirm('Mark as paid (cash, or free)? The PC makes it next.') && act('payment', { id: b.dataset.free, approve: true }, 'Marked as paid.')));
  } else if (ADM.tab === 'shops') {
    body.innerHTML = d.shops.length ? `<div class="acct-table"><table><thead><tr><th>Shop</th><th>Owner</th><th>City</th><th>Registered</th><th>Status</th><th></th></tr></thead><tbody>${d.shops.map((s) => `<tr>
      <td><b>${esc(s.shop_name)}</b>${s.has_card ? ' <small class="muted">· card</small>' : ''}</td><td>${esc(s.name)}<br><small class="muted">${esc(s.phone)}</small></td><td>${esc(s.city)}</td><td>${when(s.created_at)}</td><td>${esc(s.status)}</td>
      <td>${s.status !== 'approved' ? `<button class="btn primary sm" data-sok="${esc(s.id)}">Approve</button>` : ''}${s.status !== 'rejected' ? ` <button class="btn ghost sm" data-sno="${esc(s.id)}">${s.status === 'approved' ? 'Remove approval' : 'Reject'}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted">No shops yet. Shops register on the “For shops” page.</p>';
    $$('[data-sok]', body).forEach((b) => (b.onclick = () => act('shop', { id: b.dataset.sok, approve: true }, 'Approved.')));
    $$('[data-sno]', body).forEach((b) => (b.onclick = () => act('shop', { id: b.dataset.sno, approve: false }, 'Done.')));
  } else if (ADM.tab === 'problems') {
    admProblems(body, A, when);
  } else if (ADM.tab === 'storage') {
    admStorage(body, A);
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

// ── Storage: the HD videos in R2 (older ones may still be in Cloudinary) ──
// Usage of the plan, every stored video with what it belongs to, delete chosen ones, and the automatic rules
// (customer videos 30 days, Playground keeps the newest render per composition, leftovers removed).
const mb = (b) => (b >= 1e9 ? (b / 1e9).toFixed(2) + ' GB' : (b / 1e6).toFixed(1) + ' MB');
async function admStorage(body, A) {
  body.innerHTML = '<p class="muted">Reading your storage…</p>';
  let d;
  try { d = await api('/api/admin?op=storage', null, A); } catch (e) { body.innerHTML = `<p class="gate bad">${esc(e.message)}</p>`; return; }
  if (!d.configured) {
    body.innerHTML = `<div class="gate"><b>Connect Cloudflare R2 to see and manage storage.</b><p>In Vercel, open the project → Settings → Environment Variables, add <span class="mono">R2_ACCOUNT_ID</span>, <span class="mono">R2_ACCESS_KEY_ID</span>, <span class="mono">R2_SECRET_ACCESS_KEY</span>, <span class="mono">R2_BUCKET</span> and <span class="mono">R2_PUBLIC_URL</span> (the same values as Quick Invitations' worker uses), then redeploy. Keep them secret: don't paste them anywhere else.</p></div>`;
    return;
  }
  const u = d.usage || {}, kinds = { customer: 'Customer video', playground: 'Playground render', leftover: 'Not linked to any order', song: "Customer's song (until the video is made)", other: 'Not made by the studio' };
  const sel = new Set(), list = d.videos;
  const cap = u.storageLimit || (u.credits?.limit ? null : null);
  const bar = u.credits ? `<div class="stor-bar"><i style="width:${Math.min(100, u.credits.pct || 0)}%"></i></div><p><b>${(u.credits.pct || 0).toFixed(1)}%</b> of your plan's monthly credits used (${u.credits.used?.toFixed?.(2) ?? u.credits.used} of ${u.credits.limit}). Storage counts towards them, as do views and downloads.</p>`
    : u.storage != null ? `<div class="stor-bar"><i style="width:${cap ? Math.min(100, (100 * u.storage) / cap) : 0}%"></i></div><p><b>${mb(u.storage)}</b> stored${cap ? ` of ${mb(cap)}${u.store === 'r2' ? " (R2's free amount, for the whole bucket)" : ''}` : ''}.</p>` : '';
  const draw = () => {
    const chosen = list.filter((v) => sel.has(v.id)), free = chosen.reduce((t, v) => t + v.bytes, 0);
    body.innerHTML = `<div class="stor-head">${u.error ? `<p class="gate bad">Usage could not be read: ${esc(u.error)}</p>` : bar}
        <p>HD videos: <b>${list.length}</b> files, <b>${mb(d.total)}</b>${u.storage != null ? ` (the whole ${esc(d.store)} ${u.store === 'r2' ? 'bucket' : 'account'} stores ${mb(u.storage)})` : ''}.</p>
        <p class="note">Automatic rules: customer videos are kept ${d.keep_days} days after they are made, then deleted (customers see the date on their order); a composition keeps only its newest Playground render; re-making an order deletes its earlier video; files no order points to are deleted after a day. Last run: ${d.last_cleanup ? when(d.last_cleanup) : 'not yet'}.</p>
        ${d.to_move ? `<p class="gate"><b>${d.to_move} file${d.to_move === 1 ? '' : 's'} that orders use ${d.to_move === 1 ? 'is' : 'are'} still in Cloudinary.</b> Copying moves them to R2 and points the orders at the copy; the Cloudinary copy is kept until you delete it here (it then shows as not linked).
          <br><button class="btn primary sm" id="st-move">Copy them to R2</button></p>` : ''}
        <div class="adm-btns"><button class="btn ghost sm" id="st-run">Run the clean-up now</button>
        <button class="btn primary sm" id="st-del" ${chosen.length ? '' : 'disabled'}>Delete ${chosen.length || ''} selected${chosen.length ? ` (${mb(free)})` : ''}</button>
        <button class="btn ghost sm" id="st-old">Select Playground renders that aren't the newest</button></div></div>
      ${list.length ? `<div class="acct-table"><table><thead><tr><th></th><th>Made</th><th>What</th><th>Size</th><th>Kept until</th><th></th></tr></thead><tbody>${list.map((v) => `<tr>
        <td>${v.deletable ? `<input type="checkbox" data-v="${esc(v.id)}" ${sel.has(v.id) ? 'checked' : ''}>` : ''}</td><td>${when(v.created_at)}</td>
        <td>${v.order ? esc(v.order.name) : ''}<br><small class="muted">${kinds[v.kind]}${d.old_cloudinary && v.store === 'Cloudinary' ? ' · still in Cloudinary' : ''}${v.kind === 'playground' ? (v.order.newest ? ' · newest' : ' · older render') : ''}${v.seconds ? ` · ${Math.round(v.seconds)} s` : ''}</small></td>
        <td>${mb(v.bytes)}</td><td>${v.order?.expires ? new Date(v.order.expires).toLocaleDateString() : v.kind === 'leftover' ? 'next clean-up' : v.kind === 'song' ? 'until the video is made' : v.kind === 'playground' ? (v.order.newest ? 'until a newer render' : 'next clean-up') : '—'}</td>
        <td><a href="${esc(v.url)}" target="_blank" rel="noopener">Open</a></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No HD videos stored.</p>'}`;
    $$('[data-v]', body).forEach((c) => (c.onchange = () => { c.checked ? sel.add(c.dataset.v) : sel.delete(c.dataset.v); draw(); }));
    $('#st-old').onclick = () => { list.filter((v) => v.kind === 'playground' && !v.order.newest).forEach((v) => sel.add(v.id)); draw(); };
    $('#st-del').onclick = async () => {
      const cust = chosen.filter((v) => v.kind === 'customer').length;
      if (!confirm(`Delete ${chosen.length} video${chosen.length === 1 ? '' : 's'} (${mb(free)}) from storage? This cannot be undone.${cust ? `\n\n${cust} of them ${cust === 1 ? 'is a customer video' : 'are customer videos'}: those customers will no longer be able to download ${cust === 1 ? 'it' : 'them'}.` : ''}`)) return;
      try { const r = await api('/api/admin?op=storage-delete', { ids: [...sel] }, A); toast(`Deleted ${r.deleted} video${r.deleted === 1 ? '' : 's'}.`); admStorage(body, A); } catch (e) { toast(e.message, 'bad'); }
    };
    const mv = $('#st-move');
    if (mv) mv.onclick = async () => {
      mv.disabled = true; let total = 0, bad = [];
      try {
        for (let round = 0; round < 40; round++) {
          mv.textContent = `Copying… ${total} done`;
          const r = await api('/api/admin?op=storage-move', {}, A); total += r.moved; bad = r.failed;
          if (!r.left || (!r.moved && r.failed.length)) break;
        }
        toast(`Copied ${total} file${total === 1 ? '' : 's'} to R2.${bad.length ? ` ${bad.length} could not be copied: ${bad[0].error}` : ''}`, bad.length ? 'bad' : undefined);
      } catch (e) { toast(e.message, 'bad'); }
      admStorage(body, A);
    };
    $('#st-run').onclick = async (e) => {
      e.currentTarget.disabled = true;
      try { const r = await api('/api/admin?op=storage-cleanup', {}, A); const n = (r.customer || 0) + (r.playground || 0) + (r.leftover || 0);
        toast(n ? `Clean-up deleted ${n}: ${r.customer} customer video(s) older than ${d.keep_days} days, ${r.playground} older Playground render(s), ${r.leftover} leftover(s).` : 'Nothing to clean up.'); admStorage(body, A); }
      catch (err) { toast(err.message, 'bad'); }
    };
  };
  draw();
}

/** The Problems tab: videos that failed, and errors from the server, customers' phones and the AI card reader. */
async function admProblems(body, A, when) {
  body.innerHTML = '<p class="muted">Loading…</p>';
  let d; try { d = await api('/api/admin?op=problems', null, A); } catch (e) { body.innerHTML = `<p class="gate bad">${esc(e.message)}</p>`; return; }
  const SRC = { server: 'Server', page: "Customer's phone", ai: 'AI card reading' };
  body.innerHTML = `<h3>Videos that failed (last 7 days)</h3>
    ${d.failed.length ? d.failed.map((f) => `<div class="pg-row"><span><b>${esc(f.name || f.id)}</b> · ${f.source === 'playground' ? 'Effects Playground' : esc(f.phone || '')} · ${when(f.finished_at || f.created_at)}${f.attempts > 1 ? ` · ${f.attempts} attempts` : ''}<br><small class="muted">${esc(f.error || '')}</small></span></div>`).join('') + '<p class="note">Use “Make again” in HD orders once the cause is fixed; the customer\'s order link shows the new video.</p>' : '<p class="muted">None.</p>'}
    <h3 style="margin-top:18px">Errors (last 30 days)</h3>
    ${d.problems.length ? `<div class="adm-btns" style="margin-bottom:8px"><button class="btn ghost sm" data-clear-all>Clear all</button></div>` + d.problems.map((p) => `<details class="pg-row prob${p.seen ? '' : ' new'}"><summary><b>${esc(SRC[p.source] || p.source)}</b>${p.seen ? '' : ' <b class="prob-new">new</b>'} · ${esc(p.message)}<br><small class="muted">${p.n} time${p.n === 1 ? '' : 's'} · last ${when(p.last_at)}${p.n > 1 ? ` · first ${when(p.first_at)}` : ''}${p.place ? ' · ' + esc(p.place) : ''}</small></summary>${p.detail ? `<pre class="prob-detail">${esc(p.detail)}</pre>` : ''}<button class="btn ghost sm" data-clear="${esc(p.key)}">Clear</button></details>`).join('')
      : '<p class="muted">No errors. Server errors, errors on customers\' phones and card-reading failures appear here.</p>'}`;
  $$('[data-clear]', body).forEach((b) => (b.onclick = async () => { await api('/api/admin?op=problems-clear', { key: b.dataset.clear }, A).catch(() => {}); b.closest('details').remove(); }));
  const all = $('[data-clear-all]', body); if (all) all.onclick = () => confirm('Clear every error in the list?') && api('/api/admin?op=problems-clear', { all: true }, A).then(() => renderAdmin());
  if (d.problems.some((p) => !p.seen)) api('/api/admin?op=problems-seen', {}, A).catch(() => {}); // looked at: no longer new
}

/** The design an order was made from: its number (video invitations) and name */
function admDesign(o) {
  const t = o.template && tplById(o.template); if (!t) return '';
  return `<br><small class="muted">${designCode(t) ? `<b class="mono">${designCode(t)}</b> · ` : ''}${esc(t.name)}</small>`;
}
