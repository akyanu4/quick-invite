// ───────────────────────────── video invitations (inside the app) ─────────────────────────────
// The Video invitations page runs the whole Quick Invitations app in a frame, so designs, sorting,
// story designs, filters, card upload, ordering, payment and "Your videos" are exactly the same,
// and visitors never leave Quick Invite. The frame is created once and kept, so switching to the
// studio and back does not lose an order in progress.
const QI_APP = 'https://quickinvitations.vercel.app/';

function showVideoApp() {
  const f = $('#maker-frame');
  if (!f.dataset.src) { f.dataset.src = QI_APP; f.src = QI_APP; }
  const a = $('#side-a'), b = $('#side-b');
  if (!a.dataset.done) { a.dataset.done = b.dataset.done = '1'; queueThumb(a, 'nikah_arch', 'nikah', 0, 220); queueThumb(b, 'royal_nizami', 'wedding', 0, 220); }
}
$('#maker-frame').addEventListener('load', () => { if ($('#maker-frame').dataset.src) $('#maker-loading').hidden = true; });
