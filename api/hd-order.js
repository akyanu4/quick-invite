// POST /api/hd-order — queue an HD video of a studio design for the rendering PC.
// Body: { name, phone, manifest: { pages, mode, pace, music } }  →  { id, token, status }
// The token is shown only once; /api/hd-status needs it, so only the person who ordered can see the video link.

import { HttpError, LIMITS, checkManifest, clientIp, fail, json, normName, normPhone, one, q, randomId, readJson, sha256 } from './_lib/hd.js';
import { randomBytes } from 'node:crypto';

export async function POST(request) {
  try {
    const body = await readJson(request, LIMITS.bodyBytes);
    const name = normName(body.name), phone = normPhone(body.phone);
    const manifest = checkManifest(body.manifest);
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

    const id = randomId('hd'), token = randomBytes(18).toString('base64url');
    await q(
      `INSERT INTO hd_jobs (id, token_hash, name, phone, manifest, manifest_hash, ip) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, sha256(token), name, phone, JSON.stringify(manifest), mhash, ip]);
    return json({ id, token, status: 'PENDING' }, 201);
  } catch (e) {
    return fail(e);
  }
}
