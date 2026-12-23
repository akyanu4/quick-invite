// ───────────────────────────── Terms, privacy, refunds, contact ─────────────────────────────
// Plain pages a payment gateway asks for before it switches on. The studio's name, prices and contact details come
// from the server's settings (Vercel: UPI_NAME, PRICE_*, STUDIO_EMAIL, STUDIO_PHONE, STUDIO_ADDRESS), so they are
// never written into the code. The wording is a sensible starting point, not legal advice: the owner reviews it.
const LEGAL = { cfg: null };
async function renderLegal(page) {
  const box = $('#legal-body'); if (!box) return;
  LEGAL.cfg ||= await fetch('/api/hd-pay?op=config').then((r) => r.json()).catch(() => ({}));
  const c = LEGAL.cfg, name = esc(c.payee || 'Quick Invite Studio'), ct = c.contact || {}, price = c.prices?.customer ?? 200, site = esc(location.host);
  const contactLines = [ct.email && `Email: <a href="mailto:${esc(ct.email)}">${esc(ct.email)}</a>`, ct.phone && `Phone / WhatsApp: <a href="tel:${esc(ct.phone)}">${esc(ct.phone)}</a>`, ct.address && `Address: ${esc(ct.address)}`].filter(Boolean);
  const contact = contactLines.length ? contactLines.join('<br>') : '<span class="muted">Contact details are being added.</span>';
  const tabs = [['terms', 'Terms'], ['privacy', 'Privacy'], ['refunds', 'Refunds & cancellation'], ['contact', 'Contact']];
  const P = {
    terms: `<h1>Terms of use</h1><p class="muted">These terms apply to ${site}, run by ${name}.</p>
      <h3>What we offer</h3><p>Designs for digital invitations, a free editor and previews, and HD video invitations made on our studio computer for a fee (currently ₹${price} per video unless another price is shown when you order).</p>
      <h3>Your content</h3><p>You are responsible for the names, photos, wording and music you add, and for having the right to use them. Don't upload anything unlawful or that belongs to someone else without permission. We may refuse or remove such content.</p>
      <h3>Orders</h3><p>An HD video is made after it is paid for. You check the preview before ordering; the HD video matches it. Finished videos stay available to download for 30 days, then they are deleted to free space: please download yours.</p>
      <h3>Our designs</h3><p>The designs, effects and software remain ours. You may share the invitations you make for your own events.</p>
      <h3>Availability</h3><p>We work to keep the service running, but it may sometimes be unavailable. Our responsibility for any order is limited to the amount paid for it.</p>
      <h3>Changes</h3><p>We may update these terms; the version on this page applies. Questions: see Contact.</p>`,
    privacy: `<h1>Privacy</h1>
      <h3>What we collect</h3><p>When you order an HD video: your name, mobile number, the invitation's content (wording, photos, music you add) and payment details needed to confirm payment. If you read a printed card with the AI reader, the card's photo is processed to read its wording.</p>
      <h3>Signing in with Google</h3><p>To use the free AI card readings you sign in with Google. We keep only your email address, your name and Google's account number, to count your free readings each month. We don't get your Google password or anything else from your account.</p>
      <h3>Drafts on another phone</h3><p>If you choose “Continue on another phone”, that invitation draft is kept on our server so you can open it from your private link. Anyone with the link can open it. You can delete the online copy at any time from the same window; drafts not changed or opened for 90 days are deleted.</p>
      <h3>What we don't collect</h3><p>Designs you only edit and preview, without choosing to continue on another phone, stay in your browser. To count free AI card readings we keep a random number for your phone and a scrambled form of your connection's address, for the current month only. We don't sell your information and don't use it for advertising.</p>
      <h3>How it is used</h3><p>To make and deliver your video, confirm your payment and help you if something goes wrong. Payments are handled by our payment provider; we never see or store card numbers.</p>
      <h3>Storage and deletion</h3><p>Finished videos and their music are deleted 30 days after they are made (music sooner). Order records are kept for our accounts. To have your details removed, contact us.</p>
      <h3>Services we use</h3><p>Hosting (Vercel), a database (Neon), video storage (Cloudflare R2) and payments (Razorpay or UPI).</p>`,
    refunds: `<h1>Refunds &amp; cancellation</h1>
      <h3>Before your video is made</h3><p>If you paid and want to cancel before your HD video is made, contact us with your order link: we refund the full amount.</p>
      <h3>If something goes wrong</h3><p>If the video can't be made, or the HD video doesn't match the preview you approved, we make it again or refund you in full, as you prefer.</p>
      <h3>After it is delivered</h3><p>Because each video is made to order from your own content, we don't refund a delivered video that matches its preview. Changes to wording after delivery are a new order (promo codes may be offered for corrections).</p>
      <h3>How refunds are paid</h3><p>To the same account or card used to pay, usually within 5–7 working days after we approve it.</p>`,
    contact: `<h1>Contact</h1><p>${name}</p><p>${contact}</p><p class="muted">For an order, please include its order link (on your HD video, press “Order link”).</p>`,
  };
  box.innerHTML = `<div class="fx-tags legal-tabs">${tabs.map(([k, n]) => `<a href="#legal/${k}" class="${k === page ? 'on' : ''}">${n}</a>`).join('')}</div>${P[page] || P.terms}`;
}
