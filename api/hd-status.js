// GET /api/hd-status?id=…&t=…  — where an HD video order is: waiting, being made (with %), ready (with link) or failed.

import { HttpError, fail, json, one, payConfig, sha256, upiLink } from './_lib/hd.js';
import { KEEP_DAYS } from './_lib/cloud.js';

export async function GET(request) {
  try {
    const u = new URL(request.url);
    const id = (u.searchParams.get('id') || '').slice(0, 40), t = (u.searchParams.get('t') || '').slice(0, 64);
    if (!id || !t) throw new HttpError(400, 'Missing order number.');
    const j = await one(
      `SELECT id, token_hash, status, progress, video_url, video_deleted_at, seconds, error, created_at, finished_at, price, pay_status, pay_note, promo_code,
         (SELECT count(*)::int FROM hd_jobs p WHERE p.status = 'PENDING' AND p.pay_status = 'paid' AND p.created_at < hd_jobs.created_at) AS ahead,
         (SELECT max(seen_at) FROM hd_workers) AS worker_seen
       FROM hd_jobs WHERE id = $1`, [id]);
    if (!j || !j.token_hash.split(' ').includes(sha256(t))) throw new HttpError(404, 'Order not found.');
    const seen = j.worker_seen ? new Date(j.worker_seen).getTime() : 0;
    return json({
      id: j.id,
      status: j.status,
      progress: j.progress,
      ahead: j.status === 'PENDING' ? j.ahead : 0,
      video_url: j.status === 'COMPLETED' && !j.video_deleted_at ? j.video_url : null,
      // finished videos are kept 30 days (storage rule), then removed
      keep_until: j.status === 'COMPLETED' && j.finished_at ? new Date(new Date(j.finished_at).getTime() + KEEP_DAYS * 86400_000).toISOString() : null,
      removed: !!j.video_deleted_at,
      seconds: j.seconds,
      error: j.status === 'FAILED' ? j.error : null,
      // the rendering PC checks in at least every few minutes while it is on
      worker_online: Date.now() - seen < 20 * 60_000,
      // payment: unpaid → (UTR sent) submitted → paid (made) | rejected (with a note)
      price: j.price, pay_status: j.pay_status, pay_note: j.pay_status === 'rejected' ? j.pay_note : null, promo_code: j.promo_code,
      upi: j.pay_status !== 'paid' && payConfig().vpa ? { vpa: payConfig().vpa, payee: payConfig().payee, link: upiLink(j) } : null,
      rzp: j.pay_status !== 'paid' && payConfig().rzp ? true : null, // pay online (Razorpay)
    });
  } catch (e) {
    return fail(e);
  }
}
