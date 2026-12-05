// ───────────────────────────── shop card: the last page of every video ─────────────────────────────
// "Video invitation by" + the shop's logo (with its phone number), on an ivory card with a thin gold frame, like the
// Quick Invitations end card. Added to the preview, the browser recording and HD videos; the Video window can turn it
// off for one video. Change SHOP to change the card.

const SHOP = {
  name: 'MS Video World Digitals',
  phone: '9700760610',
  logo: 'lib:brand/ms_video_world.png', // 900 x 642, transparent
  logoRatio: 900 / 642,
  lead: 'Video invitation by',
  seconds: 4.5,
};

/** The shop card as a page, sized for the video's format. */
function endCardPage(format) {
  const { W, H } = FORMATS[format] || FORMATS.story;
  const p = makeScene('custom', 'minimal_ivory', format);
  p.name = 'Shop card'; p.endCard = true;
  p.bg = { kind: 'color', color: '#FBF7EF', asset: null, dim: 0 };
  const id = 'md_shop';
  p.media = { [id]: { kind: 'image', src: SHOP.logo, name: SHOP.name, w: 900, h: 642 } };
  const lw = Math.min(W * 0.8, 880), lh = lw / SHOP.logoRatio;
  const ly = (H - lh) / 2 + H * 0.04;
  const lead = newTextEl('pre', SHOP.lead);
  styleForTemplate(lead, 'minimal_ivory');
  Object.assign(lead, { auto: false, x: W * 0.1, w: W * 0.8, y: ly - H * 0.075, scale: 1.45, align: 'center' });
  p.elements = [lead, { id: uid('m'), type: 'media', media: id, x: (W - lw) / 2, y: ly, w: lw, h: lh, scale: 1, auto: false }];
  p.dur = SHOP.seconds;
  return p;
}

/** Adds the shop card as the last scene of a plan (on unless turned off). */
function withEndCard(plan, on = true) {
  if (!on || !plan || !plan.scenes.length) return plan;
  const page = endCardPage(plan.format);
  const sc = buildPlan(page, 'reveal', plan.pace || 1).scenes[0];
  if (!sc) return plan;
  sc.name = 'Shop card'; sc.final = true; sc.endCard = true;
  sc.dur = Math.max(SHOP.seconds, Math.min(sc.dur, SHOP.seconds + 1));
  sc.start = plan.total;
  plan.scenes.push(sc);
  plan.total += sc.dur;
  return plan;
}
