// /api/hd-pay — paying for an HD video (pay first, then it is made). The order's key (t) is needed for every call.
// GET  ?op=config                                   → { on, prices, payee }
// POST ?op=promo  { id, t, code }                   → { price, pay_status }   (100% codes make it free at once)
// POST ?op=utr    { id, t, utr }                    → { pay_status: 'submitted' }  (the admin checks it, then it is made)
// Razorpay (when its keys are set): the payment confirms itself
// POST ?op=rzp-order  { id, t }            → { key, order_id, amount, currency, name, description }  opens Checkout
// POST ?op=rzp-verify { id, t, razorpay_order_id, razorpay_payment_id, razorpay_signature } → { pay_status: 'paid' }
// POST ?op=rzp-hook   (Razorpay's webhook, signed with RAZORPAY_WEBHOOK_SECRET) → marks paid if the page was closed
// The customer's own song (orders with music 'file'): the order waits for it (30 minutes at most, then built-in music)
// POST ?op=song-sign  { id, t, ext }   → R2: { put, url, type } (PUT the file to put)  ·  Cloudinary: { url, api_key, timestamp, public_id, signature }
// POST ?op=song-done  { id, t, url }   → { ok }   the uploaded song's link; the order can now be made
// POST ?op=song-skip  { id, t }        → { ok }   use the built-in music instead (upload failed or given up)

import { createHmac, timingSafeEqual } from 'node:crypto';
import { HttpError, fail, json, one, payConfig, q, readJson, sha256, str, upiLink } from './_lib/hd.js';
import { SONG_EXT, publicId, r2Ready, r2SongUpload, signUpload, songId } from './_lib/cloud.js';
import { r2Delete, r2Head } from './_lib/r2.js';

async function order(id, t) {
  const o = await one('SELECT id, token_hash, price, pay_status FROM hd_jobs WHERE id = $1', [str(id, 40)]);
  if (!o || !o.token_hash.split(' ').includes(sha256(str(t, 64)))) throw new HttpError(404, 'Order not found.');
  return o;
}

export async function GET(request) {
  try {
    const u = new URL(request.url);
    if (u.searchParams.get('op') === 'qr') { // the UPI QR code of one order, to scan with a phone
      const o = await order(u.searchParams.get('id'), u.searchParams.get('t'));
      if (!payConfig().vpa || o.pay_status === 'paid') throw new HttpError(404, 'Nothing to pay.');
      const full = await one('SELECT id, price FROM hd_jobs WHERE id = $1', [o.id]);
      const QR = (await import('qrcode')).default;
      const png = await QR.toBuffer(upiLink(full), { width: 480, margin: 1, color: { dark: '#1F2A24', light: '#FFFFFF' } });
      return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png', 'cache-control': 'no-store' } });
    }
    const c = payConfig();
    // the studio's public details for the policy and contact pages (set in Vercel: STUDIO_EMAIL, STUDIO_PHONE, STUDIO_ADDRESS)
    const env = (k) => (process.env[k] || '').trim();
    return json({ on: c.on, online: !!c.rzp, prices: c.prices, payee: c.payee, contact: { email: env('STUDIO_EMAIL'), phone: env('STUDIO_PHONE'), address: env('STUDIO_ADDRESS') } });
  } catch (e) { return fail(e); }
}

export async function POST(request) {
  try {
    const op = new URL(request.url).searchParams.get('op');
    if (op === 'rzp-hook') return rzpHook(request);
    const x = await readJson(request, 10_000);
    const o = await order(x.id, x.t);
    if (op === 'song-sign' || op === 'song-done' || op === 'song-skip') { // paid or not: the song comes with the order
      const j = await one('SELECT waiting_audio, audio_id FROM hd_jobs WHERE id = $1', [o.id]);
      if (!j.waiting_audio) throw new HttpError(409, 'This order is not waiting for a song.');
      if (op === 'song-sign') {
        if (r2Ready()) { // straight to R2 with a ten-minute link for this one file
          const ext = String(x.ext || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          if (!SONG_EXT[ext]) throw new HttpError(400, 'Please choose an MP3, M4A, AAC, WAV or OGG song.');
          const pid = j.audio_id?.startsWith('r2:') && j.audio_id.endsWith('.' + ext) ? j.audio_id : `r2:${songId(o.id)}.${ext}`;
          if (pid !== j.audio_id) await q('UPDATE hd_jobs SET audio_id = $2 WHERE id = $1', [o.id, pid]);
          return json(r2SongUpload(pid));
        }
        const pid = j.audio_id && !j.audio_id.startsWith('r2:') ? j.audio_id : songId(o.id);
        if (pid !== j.audio_id) await q('UPDATE hd_jobs SET audio_id = $2 WHERE id = $1', [o.id, pid]);
        return json(signUpload(pid));
      }
      if (op === 'song-done') {
        const url = str(x.url, 600);
        if (!j.audio_id || publicId(url) !== j.audio_id) throw new HttpError(400, 'This is not the song uploaded for this order.');
        if (j.audio_id.startsWith('r2:')) { // an upload link cannot limit the size, so it is checked here
          const h = await r2Head(j.audio_id.slice(3));
          if (!h) throw new HttpError(400, 'The song did not arrive. Please try again.');
          if (h.bytes > 40e6) { await r2Delete(j.audio_id.slice(3)).catch(() => {}); throw new HttpError(400, 'The song is bigger than 40 MB.'); }
        }
        await q(`UPDATE hd_jobs SET music_url = $2, waiting_audio = false, manifest = manifest || jsonb_build_object('musicUrl', $2::text) WHERE id = $1`, [o.id, url]);
        return json({ ok: true });
      }
      await q(`UPDATE hd_jobs SET waiting_audio = false, manifest = (manifest - 'musicStart' - 'musicVol') || '{"music":"pad"}'::jsonb WHERE id = $1`, [o.id]);
      return json({ ok: true });
    }
    if (o.pay_status === 'paid') return json({ price: o.price, pay_status: 'paid' });
    if (op === 'rzp-order') {
      const c = payConfig(); if (!c.rzp) throw new HttpError(404, 'Online payment is not switched on.');
      if (!(o.price > 0)) throw new HttpError(400, 'Nothing to pay.');
      const r = await fetch(`${c.rzp.api}/v1/orders`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Basic ' + Buffer.from(`${c.rzp.keyId}:${c.rzp.secret}`).toString('base64') },
        body: JSON.stringify({ amount: o.price * 100, currency: 'INR', receipt: o.id, notes: { order: o.id } }), signal: AbortSignal.timeout(15000) });
      const ro = await r.json().catch(() => ({}));
      if (!r.ok || !ro.id) throw new HttpError(502, 'The payment could not be started. Please try again, or pay by UPI below.');
      await q('UPDATE hd_jobs SET rzp_order_id = $2 WHERE id = $1', [o.id, ro.id]);
      return json({ key: c.rzp.keyId, order_id: ro.id, amount: ro.amount, currency: 'INR', name: c.payee, description: 'HD video invitation' });
    }
    if (op === 'rzp-verify') {
      const c = payConfig(); if (!c.rzp) throw new HttpError(404, 'Online payment is not switched on.');
      const j = await one('SELECT rzp_order_id FROM hd_jobs WHERE id = $1', [o.id]);
      const oid = str(x.razorpay_order_id, 60), pid = str(x.razorpay_payment_id, 60), sig = str(x.razorpay_signature, 128);
      if (!j.rzp_order_id || oid !== j.rzp_order_id) throw new HttpError(400, 'This payment is not for this order.');
      if (!sameHex(createHmac('sha256', c.rzp.secret).update(`${oid}|${pid}`).digest('hex'), sig)) throw new HttpError(400, 'The payment could not be confirmed. If money was taken, it is confirmed automatically within a few minutes.');
      await markPaid(o.id, pid);
      return json({ price: o.price, pay_status: 'paid' });
    }
    if (op === 'promo') {
      const code = str(x.code, 40).toUpperCase();
      const p = await one('SELECT * FROM studio_promos WHERE code = $1', [code]);
      if (!p || !p.active || (p.expires_at && new Date(p.expires_at) < new Date())) throw new HttpError(400, 'This promo code is not valid or has expired.');
      const claimed = await one('UPDATE studio_promos SET used = used + 1 WHERE code = $1 AND (max_uses IS NULL OR used < max_uses) RETURNING discount_pct', [code]);
      if (!claimed) throw new HttpError(400, 'This promo code has been fully used.');
      const price = Math.max(0, Math.round((o.price * (100 - claimed.discount_pct)) / 100));
      const r = await one(`UPDATE hd_jobs SET price = $2, promo_code = $3, pay_note = NULL,
          pay_status = CASE WHEN $2 = 0 THEN 'paid' ELSE pay_status END, paid_at = CASE WHEN $2 = 0 THEN now() ELSE paid_at END
        WHERE id = $1 RETURNING price, pay_status`, [o.id, price, code]);
      return json(r);
    }
    if (op === 'utr') {
      const utr = str(x.utr, 30).replace(/\s/g, '');
      if (!/^[A-Za-z0-9]{8,22}$/.test(utr)) throw new HttpError(400, 'Enter the UPI transaction ID (UTR) from your payment app, usually 12 digits.');
      const dup = await one(`SELECT id FROM hd_jobs WHERE utr = $1 AND id <> $2 AND pay_status IN ('submitted','paid')`, [utr, o.id]);
      if (dup) throw new HttpError(409, 'This transaction ID was already used for another video.');
      await q(`UPDATE hd_jobs SET utr = $2, pay_status = 'submitted', pay_note = NULL WHERE id = $1`, [o.id, utr]);
      return json({ price: o.price, pay_status: 'submitted' });
    }
    throw new HttpError(400, 'Unknown request.');
  } catch (e) { return fail(e); }
}

const sameHex = (a, b) => { try { const x = Buffer.from(a, 'hex'), y = Buffer.from(String(b), 'hex'); return x.length === y.length && x.length > 0 && timingSafeEqual(x, y); } catch { return false; } };
async function markPaid(id, paymentId) {
  await q(`UPDATE hd_jobs SET pay_status = 'paid', paid_at = coalesce(paid_at, now()), utr = $2, pay_note = NULL WHERE id = $1 AND pay_status <> 'paid'`, [id, 'rzp:' + paymentId]);
}
/** Razorpay's webhook (payment.captured / order.paid): the backstop when the customer closed the page before it confirmed. */
async function rzpHook(request) {
  try {
    const c = payConfig(); if (!c.rzp?.webhookSecret) throw new HttpError(404, 'Not switched on.');
    const raw = await request.text();
    if (raw.length > 100_000 || !sameHex(createHmac('sha256', c.rzp.webhookSecret).update(raw).digest('hex'), request.headers.get('x-razorpay-signature'))) throw new HttpError(400, 'Bad signature.');
    const ev = JSON.parse(raw), pay = ev?.payload?.payment?.entity, ord = ev?.payload?.order?.entity;
    const oid = pay?.order_id || ord?.id;
    if (!['payment.captured', 'order.paid'].includes(ev.event) || !oid) return json({ ok: true, ignored: true });
    const j = await one('SELECT id, price FROM hd_jobs WHERE rzp_order_id = $1', [oid]);
    if (!j) return json({ ok: true, ignored: true });
    if (pay && pay.amount !== j.price * 100) throw new HttpError(400, 'Amount does not match.');
    await markPaid(j.id, pay?.id || 'order-' + oid);
    return json({ ok: true });
  } catch (e) { return fail(e); }
}
