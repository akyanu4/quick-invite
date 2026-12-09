// ───────────────────────────── the Sign in button (top right) ─────────────────────────────
// Customers sign in with Google for their free AI card readings. Signed out: "Sign in". Signed in: their first name;
// tapping it shows the email, the free readings left this month and Sign out. The same session as the card reader.

function acctRender() {
  const b = $('#acct-btn'); if (!b) return;
  const c = custSession();
  const first = c ? String(c.name || c.email || '').split(/[\s@]/)[0] : '';
  b.innerHTML = c ? `<span class="acct-dot" aria-hidden="true">${esc((first[0] || '?').toUpperCase())}</span><span class="hide-xs">${esc(first)}</span>` : 'Sign in';
  b.setAttribute('aria-label', c ? `Account: ${c.email}` : 'Sign in');
  b.title = c ? c.email : 'Sign in with Google for free AI card readings';
}
window.acctRender = acctRender;

async function acctOpen() {
  const c = custSession();
  const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', c ? 'Your account' : 'Sign in');
  m.innerHTML = `<div class="sheet acct-sheet"><button class="icon-btn acct-x" aria-label="Close">${icon('close', 18)}</button><div class="acct-body"></div></div>`;
  document.body.appendChild(m);
  const close = () => { m.remove(); CR.afterSignin = null; };
  $('.acct-x', m).onclick = close; m.onclick = (e) => { if (e.target === m) close(); };
  const body = $('.acct-body', m);
  if (!c) {
    body.innerHTML = `<h2>Sign in</h2><p class="muted">Sign in with your Google account to get <b>10 free AI card readings</b> every month. We keep only your email and name.</p><div class="acct-gbtn"></div><p class="muted cr-small">By signing in you agree to our <a href="#legal/terms">terms</a> and <a href="#legal/privacy">privacy policy</a>.</p>`;
    CR.afterSignin = () => m.remove(); // signed in: stay on this page (the toast says who)
    crGoogleButton($('.acct-gbtn', body));
    return;
  }
  body.innerHTML = `<h2>${esc(c.name || 'Your account')}</h2><p class="muted">${esc(c.email)}</p><p class="acct-free muted">Checking your free AI readings…</p>
    <div class="acct-actions"><a class="btn primary" href="#orders" data-myvid>${icon('video', 16)}My videos</a><button class="btn ghost" data-out>Sign out</button></div>`;
  $('[data-myvid]', body).onclick = () => close();
  $('[data-out]', body).onclick = () => { try { localStorage.removeItem(CUST_KEY); } catch {} try { google.accounts.id.disableAutoSelect(); } catch {} CR.account = null; close(); acctRender(); crRefreshFree(); toast('Signed out.'); };
  try {
    const r = await fetch('/api/account?op=me', { headers: { authorization: 'Bearer ' + c.token } });
    if (r.status === 401) { try { localStorage.removeItem(CUST_KEY); } catch {} acctRender(); close(); toast('Please sign in again.'); return acctOpen(); }
    const j = await r.json(); const f = j.free;
    $('.acct-free', body).textContent = f ? `${f.left} of ${f.limit} free AI card readings left this month.` : '';
  } catch { $('.acct-free', body).textContent = ''; }
}
document.addEventListener('click', (e) => { if (e.target.closest('#acct-btn')) acctOpen(); });
document.addEventListener('DOMContentLoaded', acctRender);
setTimeout(acctRender, 0);
