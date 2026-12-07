// POST /api/hd-order — queue an HD video of a studio design for the rendering PC.
// Body: { name, phone, manifest: { pages, mode, pace, music } }  →  { id, token, status }
// The token is shown only once; /api/hd-status needs it, so only the person who ordered can see the video link.

import { attachEffects, HttpError, LIMITS, checkManifest, clientIp, currentShop, fail, json, normName, normPhone, one, payConfig, q, randomId, readJson, sha256 } from './_lib/hd.js';
import { cloudReady } from './_lib/cloud.js';
import { randomBytes } from 'node:crypto';

export async function POST(request) {
  try {
    const body = await readJson(request, LIMITS.bodyBytes);
    const name = normName(body.name), phone = normPhone(body.phone);
    const manifest = await attachEffects(checkManifest(body.manifest));
    const ip = clientIp(request);
    const mhash = sha256(JSON.stringify(manifest));

    // the same design ordered again within 10 minutes: hand back the existing order instead of making it twice
    const dup = await one(
      `SELECT id FROM hd_jobs WHERE phone = $1 AND manifest_hash = $2 AND status IN ('PENDING','PROCESSING','COMPLETED')
       AND created_at > now() - interval '10 minutes' ORDER BY created_at DESC LIMIT 1`, [phone, mhash]);
    if (dup) {
      const token = randomBytes(18).toString('base64url');
      // keep the earlier key working too (same person pressing twice, or on a second phone); at most 4 keys per order
      await q(`UPDATE hd_jobs SET token_hash = array_to_string((string_to_array(token_hash, ' ') || $2::text)[greatest(1, array_length(string_to_array(token_hash, ' '), 1) - 2):], ' ') WHERE id = $1`, [dup.id, sha256(token)]);
      return json({ id: dup.id, token, duplicate: true });
    }
    const open = await one(`SELECT count(*)::int AS n FROM hd_jobs WHERE phone = $1 AND status IN ('PENDING','PROCESSING')`, [phone]);
    if (open.n >= LIMITS.openPerPhone) throw new HttpError(429, `You already have ${open.n} videos being made. Please wait for one to finish.`);
    const recent = await one(`SELECT count(*)::int AS n FROM hd_jobs WHERE ip = $1 AND created_at > now() - interval '1 hour'`, [ip]);
    if (recent.n >= LIMITS.perIpPerHour) throw new HttpError(429, 'Too many videos ordered from here in the last hour. Please try again later.');

    // price: an approved shop pays the shop price; payments off (no UPI ID set) = free, as before
    const pay = payConfig(), shop = await currentShop(request).catch(() => null);
    // a published look may have its own customer price (shops keep their flat price)
    const look = manifest.lookId ? await one(`SELECT price FROM fx_compositions WHERE id = $1 AND status = 'published' AND doc ? 'recipe'`, [manifest.lookId]) : null;
    const price = !pay.on ? 0 : shop && shop.status === 'approved' ? pay.prices.shop : look?.price != null ? look.price : pay.prices.customer;
    // an approved shop's own end card goes on its videos (unless the video turned the card off)
    if (shop && shop.status === 'approved' && shop.card && manifest.endCard !== false) manifest.endCard = shop.card;
    if (manifest.music === 'file' && !cloudReady()) { manifest.music = 'pad'; delete manifest.musicStart; delete manifest.musicVol; } // nowhere to keep the song
    const id = randomId('hd'), token = randomBytes(18).toString('base64url');
    await q(
      `INSERT INTO hd_jobs (id, token_hash, name, phone, manifest, manifest_hash, ip, price, pay_status, shop_id, paid_at, waiting_audio)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CASE WHEN $9 = 'paid' THEN now() END, $11)`,
      [id, sha256(token), name, phone, JSON.stringify(manifest), mhash, ip, price, price > 0 ? 'unpaid' : 'paid', shop?.id || null, manifest.music === 'file']);
    if (look) await q('UPDATE hd_jobs SET look_id = $2 WHERE id = $1', [id, manifest.lookId]);
    return json({ id, token, status: 'PENDING', price, pay_status: price > 0 ? 'unpaid' : 'paid', song: manifest.music === 'file' }, 201);
  } catch (e) {
    return fail(e);
  }
}
