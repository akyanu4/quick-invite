// /api/admin — the owner's screen: payments to check, HD orders, shops and promo codes. Password: ADMIN_PASSWORD.
// POST ?op=login { password }                    → { token }
// GET  ?op=summary                               → { payments, orders, shops, promos, worker }
// POST ?op=payment { id, approve, note? }        → approve: paid (the PC makes it); reject: the customer sees the note
// POST ?op=order   { id, action: 'remake' | 'cancel' }
// POST ?op=shop    { id, approve }
// POST ?op=promo   { code, discount_pct, max_uses?, expires_at?, note? } (create or update)
// POST ?op=promo-active { code, active }

import { HttpError, clientIp, fail, json, loginGuard, loginResult, one, q, readJson, requireAdmin, safeEqual, signToken, str } from './_lib/hd.js';

const orderView = (o) => ({ id: o.id, name: o.name, phone: o.phone, status: o.status, progress: o.progress, price: o.price, pay_status: o.pay_status, utr: o.utr, promo_code: o.promo_code, pay_note: o.pay_note,
  video_url: o.video_url, seconds: o.seconds, error: o.error, shop_id: o.shop_id, pages: o.pages, created_at: o.created_at, finished_at: o.finished_at });
const COLS = `id, name, phone, status, progress, price, pay_status, utr, promo_code, pay_note, video_url, seconds, error, shop_id, jsonb_array_length(manifest->'pages') AS pages, created_at, finished_at`;

export async function GET(request) {
  try {
    requireAdmin(request);
    const op = new URL(request.url).searchParams.get('op');
    if (op !== 'summary') throw new HttpError(400, 'Unknown request.');
    const [payments, orders, shops, promos, worker, money] = await Promise.all([
      q(`SELECT ${COLS} FROM hd_jobs WHERE pay_status = 'submitted' ORDER BY created_at`),
      q(`SELECT ${COLS} FROM hd_jobs ORDER BY created_at DESC LIMIT 60`),
      q(`SELECT id, phone, name, shop_name, city, status, created_at, (card IS NOT NULL) AS has_card FROM studio_shops ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 200`),
      q('SELECT * FROM studio_promos ORDER BY created_at DESC LIMIT 200'),
      one('SELECT max(seen_at) AS seen FROM hd_workers'),
      one(`SELECT coalesce(sum(price) FILTER (WHERE pay_status = 'paid' AND paid_at > now() - interval '30 days'), 0)::int AS month,
             count(*) FILTER (WHERE pay_status = 'paid' AND paid_at > now() - interval '30 days')::int AS month_n FROM hd_jobs`),
    ]);
    return json({ payments: payments.map(orderView), orders: orders.map(orderView), shops, promos, worker_seen: worker?.seen || null, money });
  } catch (e) { return fail(e); }
}

export async function POST(request) {
  try {
    const op = new URL(request.url).searchParams.get('op');
    const x = await readJson(request, 10_000);
    if (op === 'login') {
      const pw = process.env.ADMIN_PASSWORD || '';
      if (pw.length < 12) throw new HttpError(503, 'The admin screen is not switched on yet (ADMIN_PASSWORD is not set).');
      const key = 'admin:' + clientIp(request); await loginGuard(key);
      const ok = safeEqual(str(x.password, 200), pw); await loginResult(key, ok);
      if (!ok) throw new HttpError(401, 'Wrong admin password.');
      return json({ token: signToken({ sub: 'admin', role: 'admin' }, 14) });
    }
    requireAdmin(request);
    if (op === 'payment') {
      const id = str(x.id, 40);
      if (x.approve) await q(`UPDATE hd_jobs SET pay_status = 'paid', pay_note = NULL, paid_at = now() WHERE id = $1 AND pay_status IN ('submitted','unpaid','rejected')`, [id]);
      else await q(`UPDATE hd_jobs SET pay_status = 'rejected', pay_note = $2 WHERE id = $1 AND pay_status <> 'paid'`, [id, str(x.note, 200) || 'Payment not found. Check the transaction ID and send it again.']);
      return json({ ok: true });
    }
    if (op === 'order') {
      const id = str(x.id, 40);
      if (x.action === 'remake') await q(`UPDATE hd_jobs SET status = 'PENDING', attempts = 0, progress = 0, worker_id = NULL, video_url = NULL, error = NULL, created_at = now() WHERE id = $1 AND status IN ('COMPLETED','FAILED')`, [id]);
      else if (x.action === 'cancel') await q(`UPDATE hd_jobs SET status = 'FAILED', error = 'Cancelled by the studio.', finished_at = now() WHERE id = $1 AND status = 'PENDING'`, [id]);
      else throw new HttpError(400, 'Unknown action.');
      return json({ ok: true });
    }
    if (op === 'shop') { await q('UPDATE studio_shops SET status = $2 WHERE id = $1', [str(x.id, 40), x.approve ? 'approved' : 'rejected']); return json({ ok: true }); }
    if (op === 'promo') {
      const code = str(x.code, 40).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (code.length < 3) throw new HttpError(400, 'Use at least 3 letters or numbers for the code.');
      const pct = Math.min(100, Math.max(1, Math.round(+x.discount_pct || 100)));
      const maxUses = +x.max_uses > 0 ? Math.round(+x.max_uses) : null, expires = /^\d{4}-\d{2}-\d{2}/.test(str(x.expires_at, 30)) ? str(x.expires_at, 30) : null;
      await q(`INSERT INTO studio_promos (code, discount_pct, max_uses, expires_at, note) VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT (code) DO UPDATE SET discount_pct = $2, max_uses = $3, expires_at = $4, note = $5, active = true`, [code, pct, maxUses, expires, str(x.note, 120)]);
      return json({ ok: true });
    }
    if (op === 'promo-active') { await q('UPDATE studio_promos SET active = $2 WHERE code = $1', [str(x.code, 40), !!x.active]); return json({ ok: true }); }
    throw new HttpError(400, 'Unknown request.');
  } catch (e) { return fail(e); }
}
