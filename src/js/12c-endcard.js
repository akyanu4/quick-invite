// ───────────────────────────── shop card: the last page of every video ─────────────────────────────
// "Video invitation by" + the shop's logo (with its phone number), on an ivory card with a thin gold frame, like the
// Quick Invitations end card. Added to the preview, the browser recording and HD videos; the Video window can turn it
// off for one video. Change SHOP to change the card.

const SHOP = {
  name: 'MS Video World Digitals',
  phone: '9700760610',
  logo: 'lib:brand/ms_video_world.png', // 887 x 632, transparent (3D logo, white backdrop removed)
  logoRatio: 887 / 632,
  lead: 'Video invitation by',
  seconds: 4.5,
};

// ── the user's own shop card: their logo (backdrop removed automatically), name and phone ──
const SHOP_KEY = 'quickinvite.shop.v1';
/** The shop card in use: the user's own if they set one up, otherwise ours. */
function shopCard() {
  let mine = null;
  try { mine = JSON.parse(localStorage.getItem(SHOP_KEY) || 'null'); } catch {}
  return mine && (mine.logo || mine.name) ? { ...mine, lead: mine.lead || SHOP.lead } : { logo: SHOP.logo, w: 887, h: 632, name: '', phone: '', lead: SHOP.lead };
}
function saveShopCard(card) { try { card ? localStorage.setItem(SHOP_KEY, JSON.stringify(card)) : localStorage.removeItem(SHOP_KEY); } catch { toast('Could not save the shop card on this device.', 'bad'); } shopCardSync(card); }

/**
 * A logo picture with its plain backdrop (white, black or any one colour) taken away, so it sits on the card
 * without a box: the backdrop colour is read from the corners, then removed from the edges inwards (and from
 * enclosed spots of the exact same colour, such as the inside of an O), with soft edges. Trimmed, at most 900 px.
 */
async function cleanLogo(file) {
  const url = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(file); });
  const im = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = url; });
  if (!im) throw new Error('That file is not a picture we can read.');
  const k = Math.min(1, 1200 / Math.max(im.naturalWidth, im.naturalHeight));
  const W = Math.round(im.naturalWidth * k), H = Math.round(im.naturalHeight * k);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(im, 0, 0, W, H);
  const img = c.getImageData(0, 0, W, H), d = img.data;
  // the backdrop: the four corners agree and are solid
  const at = (x, y) => (y * W + x) * 4;
  const corners = [at(1, 1), at(W - 2, 1), at(1, H - 2), at(W - 2, H - 2)];
  const solid = corners.every((i) => d[i + 3] > 240);
  const ref = [0, 1, 2].map((ch) => Math.round(corners.reduce((a, i) => a + d[i + ch], 0) / 4));
  const agree = corners.every((i) => Math.max(...[0, 1, 2].map((ch) => Math.abs(d[i + ch] - ref[ch]))) < 24);
  if (solid && agree) {
    const dist = new Uint8Array(W * H);
    for (let p = 0; p < W * H; p++) dist[p] = Math.max(Math.abs(d[p * 4] - ref[0]), Math.abs(d[p * 4 + 1] - ref[1]), Math.abs(d[p * 4 + 2] - ref[2]));
    const bg = new Uint8Array(W * H), stack = [];
    for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
    for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
    while (stack.length) {
      const p = stack.pop();
      if (bg[p] || dist[p] > 40) continue;
      bg[p] = 1; const x = p % W;
      if (x > 0) stack.push(p - 1); if (x < W - 1) stack.push(p + 1); if (p >= W) stack.push(p - W); if (p < W * (H - 1)) stack.push(p + W);
    }
    // enclosed spots of the very same colour (inside letters) go too
    // on a light backdrop, enclosed spots of the very same colour (inside letters) go too; on a dark one they may be
    // part of the logo (a black lens, black lettering), so only the backdrop reached from the edges is removed
    if (ref[0] * 0.299 + ref[1] * 0.587 + ref[2] * 0.114 > 200) for (let p = 0; p < W * H; p++) if (!bg[p] && dist[p] <= 10) bg[p] = 2;
    for (let p = 0; p < W * H; p++) {
      if (!bg[p]) continue;
      const a = Math.max(0, Math.min(1, (dist[p] - 8) / 32));
      if (a <= 0) { d[p * 4 + 3] = 0; continue; }
      // take the backdrop colour out of the soft edge so it doesn't leave a pale or dark rim
      for (let ch = 0; ch < 3; ch++) d[p * 4 + ch] = Math.max(0, Math.min(255, Math.round((d[p * 4 + ch] - ref[ch] * (1 - a)) / a)));
      d[p * 4 + 3] = Math.round(a * 255);
    }
    c.putImageData(img, 0, 0);
  }
  // trim to the logo itself
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[at(x, y) + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) throw new Error('The logo looks empty after removing its background. Try a picture with a darker logo.');
  const s = Math.min(1, 900 / Math.max(x1 - x0 + 1, y1 - y0 + 1));
  const out = document.createElement('canvas'); out.width = Math.round((x1 - x0 + 1) * s); out.height = Math.round((y1 - y0 + 1) * s);
  out.getContext('2d').drawImage(cv, x0, y0, x1 - x0 + 1, y1 - y0 + 1, 0, 0, out.width, out.height);
  return { logo: out.toDataURL('image/png'), w: out.width, h: out.height, cleaned: solid && agree };
}

/** The shop card as a page, sized for the video's format. */
function endCardPage(format, card = shopCard()) {
  const { W, H } = FORMATS[format] || FORMATS.story;
  const p = makeScene('custom', 'minimal_ivory', format);
  p.name = 'Shop card'; p.endCard = true;
  p.bg = { kind: 'color', color: '#FBF7EF', asset: null, dim: 0 };
  const els = [];
  const lead = newTextEl('pre', card.lead || SHOP.lead);
  styleForTemplate(lead, 'minimal_ivory');
  els.push(lead);
  let y, lh = 0, lw = 0;
  if (card.logo) {
    const id = 'md_shop', ratio = (card.w || 887) / (card.h || 632);
    p.media = { [id]: { kind: 'image', src: card.logo, name: card.name || SHOP.name, w: card.w || 887, h: card.h || 632 } };
    lw = Math.min(W * 0.8, 880, (H * 0.36) * ratio); lh = lw / ratio;
    y = (H - lh) / 2 + H * 0.02;
    els.push({ id: uid('m'), type: 'media', media: id, x: (W - lw) / 2, y, w: lw, h: lh, scale: 1, auto: false });
  } else y = H * 0.44;
  Object.assign(lead, { auto: false, x: W * 0.1, w: W * 0.8, y: y - H * 0.075, scale: 1.45, align: 'center' });
  // the shop's name (when there is no logo, or the logo doesn't carry it) and phone under the logo
  let ty = y + lh + H * 0.03;
  for (const [role, text, sc] of [['venue', card.logo ? '' : card.name, 1.25], ['date', card.phone, 1.25]]) {
    if (!text) continue;
    const el = newTextEl(role, text); styleForTemplate(el, 'minimal_ivory');
    Object.assign(el, { auto: false, x: W * 0.08, w: W * 0.84, y: ty, scale: sc, align: 'center', block: false });
    els.push(el); ty += H * 0.06;
  }
  p.elements = els;
  p.dur = SHOP.seconds;
  return p;
}

/** Adds the shop card as the last scene of a plan (on unless turned off). `card` overrides the shop card in use. */
function withEndCard(plan, on = true, card = null) {
  if (!on || !plan || !plan.scenes.length) return plan;
  const page = endCardPage(plan.format, card || shopCard());
  const sc = buildPlan(page, 'reveal', plan.pace || 1).scenes[0];
  if (!sc) return plan;
  sc.name = 'Shop card'; sc.final = true; sc.endCard = true;
  sc.dur = Math.max(SHOP.seconds, Math.min(sc.dur, 7.5)); // long enough to read the name and phone number, still short
  sc.start = plan.total;
  plan.scenes.push(sc);
  plan.total += sc.dur;
  return plan;
}

/** The shop card settings in the Video window: upload a logo (its backdrop is removed), name, phone, first line. */
function shopCardUI() {
  const box = $('#v-shopcard'); if (!box) return;
  let mine = null; try { mine = JSON.parse(localStorage.getItem(SHOP_KEY) || 'null'); } catch {}
  const card = shopCard();
  $('#v-end-name').textContent = mine ? `(${mine.name || 'your logo'})` : '(MS Video World)';
  box.innerHTML = '';
  const row = h(`<div class="shop-row"><div class="shop-logo"></div><div class="shop-btns"><label class="btn sm">${icon('photo', 14)}Upload your logo<input type="file" accept="image/png,image/jpeg,image/webp" hidden></label>${mine ? '<button class="btn ghost sm" data-reset>Use MS Video World card</button>' : ''}</div></div>`);
  if (card.logo) { const im = new Image(); im.src = mediaUrl(card.logo) || card.logo; im.alt = 'Shop logo'; $('.shop-logo', row).appendChild(im); }
  else $('.shop-logo', row).textContent = 'No logo';
  box.appendChild(row);
  const save = (patch) => { const next = { ...(mine || {}), ...patch }; saveShopCard(next); mine = next; rebuildVideo(); shopCardUI(); };
  $('input[type=file]', row).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      toast('Removing the logo background…');
      const r = await cleanLogo(f);
      save({ logo: r.logo, w: r.w, h: r.h });
      toast(r.cleaned ? 'Logo added. Its background was removed.' : 'Logo added (it already had a clear background).');
    } catch (err) { toast(err.message, 'bad'); }
  };
  const rs = $('[data-reset]', row); if (rs) rs.onclick = () => { saveShopCard(null); rebuildVideo(); shopCardUI(); toast('Back to the MS Video World card.'); };
  if (mine) {
    const f = h(`<div class="shop-fields"><label class="field"><span>Shop name (shown when there is no logo)</span><input data-k="name" maxlength="60"></label><label class="field"><span>Phone</span><input data-k="phone" maxlength="40" inputmode="tel"></label><label class="field"><span>First line</span><input data-k="lead" maxlength="60" placeholder="${esc(SHOP.lead)}"></label></div>`);
    $$('input', f).forEach((inp) => { inp.value = mine[inp.dataset.k] || ''; inp.onchange = () => save({ [inp.dataset.k]: inp.value.trim() }); });
    box.appendChild(f);
  }
}
