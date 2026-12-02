// ───────────────────────────── ready-made video invitations ─────────────────────────────
// Embeds the Quick Invitations design library (same page the MS Video World site embeds).
// Videos stream from Quick Invitations; nothing is hosted here.
const LIBRARY = {
  origin: 'https://quickinvitations.vercel.app',
  // WhatsApp number (with country code, digits only) that "Order on WhatsApp" opens. Empty = no order button.
  wa: '',
  name: 'Quick Invite',
  accent: '0F4A3A',
};
let libFrame = null;

function showLibrary() {
  if (libFrame) return;
  const box = $('#library');
  const q = new URLSearchParams({ name: LIBRARY.name, accent: LIBRARY.accent });
  if (LIBRARY.wa) q.set('wa', LIBRARY.wa);
  libFrame = document.createElement('iframe');
  libFrame.src = `${LIBRARY.origin}/library.html?${q}`;
  libFrame.title = 'Ready-made video invitation designs';
  libFrame.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture');
  libFrame.allowFullscreen = true;
  libFrame.addEventListener('load', () => { const st = $('#library-state'); if (st) st.remove(); });
  box.appendChild(libFrame);
}

/** Pause any playing video when the visitor leaves the page. */
function stopLibrary() {
  if (libFrame && libFrame.contentWindow) { try { libFrame.contentWindow.postMessage({ type: 'qi-library-stop' }, LIBRARY.origin); } catch {} }
}

window.addEventListener('message', (e) => {
  if (!libFrame || e.origin !== LIBRARY.origin || e.source !== libFrame.contentWindow) return;
  const d = e.data;
  if (d && d.type === 'qi-library-height' && d.h > 0) libFrame.style.height = Math.min(d.h, 20000) + 'px';
});
