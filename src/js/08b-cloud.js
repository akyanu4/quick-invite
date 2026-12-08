// ───────────────────────────── Continue on another phone (drafts kept on the server) ─────────────────────────────
// Projects live in this browser. When the customer asks to "Continue on another phone", the draft is sent to
// /api/drafts and they get a private link (#draft/<id>/<key>); from then on each save here also updates that copy.
// Opening the link on another phone brings the draft into that phone's "My invitations" and keeps them linked.
// Videos uploaded from a phone (idb:) stay on that phone; the other phone is told to add them again.

const CLOUD = { pushing: new Map() };
const cloudOf = (id) => storeGet().find((p) => p.id === id)?.cloud || null;
const draftLink = (c) => `${location.origin}${location.pathname}#draft/${c.id}/${c.key}`;
function setCloud(id, cloud) {
  const r = storeGet().find((p) => p.id === id); if (!r) return;
  if (cloud) r.cloud = cloud; else delete r.cloud;
  storeWrite();
}

/** Sends the draft (all pages) to the server; creates it the first time. Returns the cloud record. */
async function cloudSave(pages) {
  const first = pages[0], c = cloudOf(first.id);
  const res = await fetch('/api/drafts?op=save', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...(c ? { id: c.id, key: c.key } : {}), title: projectTitle(pages), pages: pages.map(clean) }) }).catch(() => null);
  const j = res ? await res.json().catch(() => ({})) : {};
  if (!res || !res.ok) {
    if (res && res.status === 404 && c) setCloud(first.id, null); // deleted or expired on the server: no longer linked
    throw new Error(!res ? 'No connection. Your draft is still saved on this phone.' : j.error || 'Could not save online.');
  }
  const out = { id: j.id, key: j.key, saved: j.saved };
  setCloud(first.id, out);
  return out;
}

/** After each save: a linked draft is updated online too (quietly, a few seconds later). */
function cloudAfterSave(pages) {
  const id = pages[0]?.id; if (!id || !cloudOf(id)) return;
  clearTimeout(CLOUD.pushing.get(id));
  CLOUD.pushing.set(id, setTimeout(() => cloudSave(pages).then(() => { const s = $('.cloud-state'); if (s) s.textContent = 'Saved online just now.'; }).catch((e) => console.warn('draft online', e.message)), 4000));
}

/** The "Continue on another phone" window for the open invitation. */
async function cloudShareOpen() {
  if (!S.pages?.length) return;
  saveNow(true);
  const m = document.createElement('div'); m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  m.innerHTML = `<div class="sheet cloud-sheet"><h2>Continue on another phone</h2><div class="cloud-body"><p class="muted">Saving your invitation online…</p></div><div class="cloud-actions"><button class="btn ghost" data-x>Close</button></div></div>`;
  document.body.appendChild(m);
  $('[data-x]', m).onclick = () => m.remove();
  const body = $('.cloud-body', m);
  try {
    const c = await cloudSave(S.pages), link = draftLink(c);
    const vids = S.pages.some((p) => Object.values(p.media || {}).some((x) => String(x.src || '').startsWith('idb:')));
    body.innerHTML = `<p>Open this private link on your other phone. Changes you save on either phone are kept online for ${90} days after the last change.</p>
      <label class="field"><span>Your private link</span><input type="text" readonly value="${esc(link)}"></label>
      <div class="cloud-row"><button class="btn primary" data-copy>${icon('copy', 16)}Copy link</button>${navigator.share ? `<button class="btn ghost" data-share>${icon('share', 16)}Send…</button>` : ''}
        <a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('My invitation draft: ' + link)}">WhatsApp</a></div>
      <p class="muted cloud-state">Saved online just now.</p>
      ${vids ? '<p class="note">Videos you uploaded stay on this phone; on the other phone, add them again.</p>' : ''}
      <p class="muted cr-small">Anyone with the link can open and change this draft, so send it only to yourself or people you trust.</p>
      <button class="link" data-stop>Stop keeping it online</button>`;
    $('input', body).onclick = (e) => e.target.select();
    $('[data-copy]', body).onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Link copied.'); } catch { $('input', body).select(); } };
    if ($('[data-share]', body)) $('[data-share]', body).onclick = () => navigator.share({ title: 'My invitation draft', url: link }).catch(() => {});
    $('[data-stop]', body).onclick = () => confirmBox('Delete the online copy? The link will stop working. This phone keeps its copy.', 'Delete online copy', async () => {
      const r = await fetch('/api/drafts?op=delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: c.id, key: c.key }) }).catch(() => null);
      if (r && (r.ok || r.status === 404)) { setCloud(S.pages[0].id, null); m.remove(); toast('The online copy was deleted.'); } else toast('Could not delete it now. Try again.', 'bad');
    });
  } catch (e) { body.innerHTML = `<p class="cr-err" role="alert">${esc(e.message)}</p>`; }
}

/** #draft/<id>/<key>: someone opening a draft link: bring it into this phone's invitations and open it. */
async function cloudOpenLink(hash) {
  const m = /^#draft\/(dr_[A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)$/.exec(hash || ''); if (!m) return false;
  const [, id, key] = m;
  history.replaceState(null, '', location.pathname + '#projects');
  toast('Opening your draft…');
  const res = await fetch(`/api/drafts?id=${encodeURIComponent(id)}&key=${encodeURIComponent(key)}`).catch(() => null);
  const j = res ? await res.json().catch(() => ({})) : {};
  if (!res || !res.ok) { toast(!res ? 'No connection. Try the link again.' : j.error || 'That draft could not be opened.', 'bad'); go('projects'); return true; }
  const pages = j.pages, pid = pages[0].id, local = storeGet().find((p) => p.id === pid);
  // this phone has it already and changed it since the online copy: keep this phone's (and say so)
  if (local && local.updated > new Date(j.saved).getTime() + 2000) toast('This phone has newer changes, so its copy was kept.');
  else { saveProject(clone(pages)); }
  setCloud(pid, { id, key, saved: j.saved });
  openProject(pid);
  const missing = pages.some((p) => Object.values(p.media || {}).some((x) => String(x.src || '').startsWith('idb:')));
  if (missing) setTimeout(() => toast('Videos uploaded on the other phone are not here: add them again in the Media tab.'), 1500);
  return true;
}
