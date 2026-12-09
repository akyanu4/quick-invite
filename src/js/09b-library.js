// ───────────────────────────── video invitations ─────────────────────────────
// The Studio's own animated designs and cinematic films, by occasion. (Until Dec 2026 this page ran the
// Quick Invitations app in a frame; that app is now only a link at the bottom, opening in its own tab, until its
// designs are brought into the Studio.)
const VID = { event: '', code: '' };

function showVideoApp() {
  const chips = $('#vid-events');
  if (!chips.dataset.done) {
    chips.dataset.done = '1';
    for (const e of [{ id: '', label: 'All', icon: 'grid' }, ...EVENTS]) {
      const b = document.createElement('button'); b.className = 'chip'; b.dataset.ev = e.id; b.innerHTML = icon(e.icon, 18) + esc(e.label);
      b.onclick = () => { VID.event = e.id; showVideoApp(); };
      chips.appendChild(b);
    }
  }
  $$('#vid-events .chip').forEach((b) => { b.classList.toggle('on', b.dataset.ev === VID.event); b.setAttribute('aria-pressed', b.dataset.ev === VID.event); });
  const ev = VID.event;
  cineLooksRow($('#vid-cine'), ev);
  const grid = $('#vid-grid'); grid.innerHTML = '';
  // a design number typed in the search box (QIV0012, qiv12, 12) shows that design, whatever the occasion
  const want = codeOf(VID.code);
  const find = $('#vid-find');
  if (find && !find.dataset.done) {
    find.dataset.done = '1';
    find.addEventListener('input', () => { VID.code = find.value; showVideoApp(); });
  }
  const list = want ? TEMPLATES.filter((t) => isLive(t) && isStory(t.id) && designCode(t) === want)
    : TEMPLATES.filter((t) => isLive(t) && isStory(t.id) && (!ev || t.events.includes(ev)));
  for (const t of list) grid.appendChild(tplCard(t, ev));
  $('#vid-empty').hidden = !!list.length;
  $('#vid-empty').textContent = want ? `No video invitation numbered ${want}.` : 'No animated designs for this occasion yet. Try another one.';
}
