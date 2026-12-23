// POST /api/hd-worker?op=claim|heartbeat|complete|fail — only for the rendering PC (Authorization: Bearer WORKER_SECRET).
//
// claim      { worker, info? }                  → { job: { id, manifest } | null }
// heartbeat  { worker, id, progress }           → { ok } or { stop: true } if the order was taken away / finished
// complete   { worker, id, video_url, seconds } → { ok }
// fail       { worker, id, error, retry, released? } → { ok, status }   (released: the PC was restarted; does not use up an attempt)
// upload-url { worker, id }                    → { put, url, type } a one-hour link to send the MP4 straight to R2, or { none: true } (no R2: the PC uses Cloudinary)
//
// A job whose PC stops sending heartbeats for 3 minutes goes back to the queue; after 3 attempts it is marked failed.
// Only the PC that claimed a job can complete or fail it.

import { HttpError, LIMITS, fail, json, one, q, readJson, requireWorker } from './_lib/hd.js';
import { cleanup, deleteVideoOf, r2Ready, r2VideoUpload } from './_lib/cloud.js';

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export async function POST(request) {
  try {
    requireWorker(request);
    const op = new URL(request.url).searchParams.get('op');
    const x = await readJson(request, 20_000);
    const worker = str(x.worker, 60);
    if (!worker) throw new HttpError(400, 'Missing worker name.');

    if (op === 'claim') {
      await q(
        `INSERT INTO hd_workers (id, seen_at, info) VALUES ($1, now(), $2)
         ON CONFLICT (id) DO UPDATE SET seen_at = now(), info = COALESCE($2, hd_workers.info)`,
        [worker, x.info ? JSON.stringify(x.info) : null]);
      // abandoned jobs (PC switched off or crashed mid-render)
      await q(
        `UPDATE hd_jobs SET status = 'FAILED', error = 'The video could not be finished after several tries.', finished_at = now(),
           fail_log = fail_log || jsonb_build_object('at', now(), 'attempt', attempts, 'worker', worker_id, 'error', 'The PC stopped reporting (switched off or crashed).')
         WHERE status = 'PROCESSING' AND heartbeat_at < now() - make_interval(secs => $1) AND attempts >= $2`,
        [LIMITS.leaseSeconds, LIMITS.maxAttempts]);
      await q(
        `UPDATE hd_jobs SET status = 'PENDING', progress = 0,
           fail_log = fail_log || jsonb_build_object('at', now(), 'attempt', attempts, 'worker', worker_id, 'error', 'The PC stopped reporting; back in the queue.'), worker_id = NULL
         WHERE status = 'PROCESSING' AND heartbeat_at < now() - make_interval(secs => $1)`,
        [LIMITS.leaseSeconds]);
      const job = await one(
        `UPDATE hd_jobs SET status = 'PROCESSING', worker_id = $1, attempts = attempts + 1, progress = 0,
           heartbeat_at = now(), started_at = now(), error = NULL
         WHERE id = (SELECT id FROM hd_jobs WHERE status = 'PENDING' AND pay_status = 'paid' AND (NOT waiting_audio OR created_at < now() - interval '30 minutes') ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
         RETURNING id, manifest, attempts`, [worker]);
      return json({ job: job ? { id: job.id, manifest: typeof job.manifest === 'string' ? JSON.parse(job.manifest) : job.manifest, attempt: job.attempts } : null });
    }

    const id = str(x.id, 40);
    if (!id) throw new HttpError(400, 'Missing order id.');

    if (op === 'heartbeat') {
      const p = Math.max(0, Math.min(99, Math.round(+x.progress || 0)));
      const r = await one(
        `UPDATE hd_jobs SET heartbeat_at = now(), progress = $3 WHERE id = $1 AND worker_id = $2 AND status = 'PROCESSING' RETURNING id`,
        [id, worker, p]);
      await q('UPDATE hd_workers SET seen_at = now() WHERE id = $1', [worker]);
      return json(r ? { ok: true } : { stop: true });
    }

    if (op === 'upload-url') {
      const r = await one(`SELECT id FROM hd_jobs WHERE id = $1 AND worker_id = $2 AND status = 'PROCESSING'`, [id, worker]);
      if (!r) throw new HttpError(409, 'This order is no longer assigned to this PC.');
      return json(r2Ready() ? r2VideoUpload(id) : { none: true });
    }

    if (op === 'complete') {
      const url = str(x.video_url, 600);
      if (!/^https?:\/\//.test(url)) throw new HttpError(400, 'Missing video link.');
      const r = await one(
        `UPDATE hd_jobs SET status = 'COMPLETED', progress = 100, video_url = $3, seconds = $4, finished_at = now(), error = NULL
         WHERE id = $1 AND worker_id = $2 AND status = 'PROCESSING' RETURNING id`,
        [id, worker, url, Number.isFinite(+x.seconds) ? +x.seconds : null]);
      if (!r) throw new HttpError(409, 'This order is no longer assigned to this PC.');
      // storage rules: a composition keeps only its newest Playground render; the 30-day clean-up (at most every 6 h)
      try {
        const old = await q(`SELECT o.video_url FROM hd_jobs o JOIN hd_jobs n ON n.id = $1 AND n.source = 'playground' AND o.comp_id = n.comp_id
            WHERE o.id <> n.id AND o.source = 'playground' AND o.video_url IS NOT NULL AND o.video_deleted_at IS NULL`, [id]);
        for (const o of old) await deleteVideoOf(o.video_url, 'a newer render replaced it');
        await cleanup();
      } catch {}
      return json({ ok: true });
    }

    if (op === 'fail') {
      const msg = str(x.error, 480) || 'The video could not be made.';
      const r = await one(
        `UPDATE hd_jobs SET
           status = CASE WHEN $4 AND attempts < $5 THEN 'PENDING' ELSE 'FAILED' END,
           worker_id = CASE WHEN $4 AND attempts < $5 THEN NULL ELSE worker_id END,
           progress = 0, error = $3, finished_at = CASE WHEN $4 AND attempts < $5 THEN NULL ELSE now() END,
           fail_log = fail_log || jsonb_build_object('at', now(), 'attempt', attempts, 'worker', $2::text, 'error', $3::text, 'released', $6::boolean),
           attempts = CASE WHEN $6 THEN greatest(0, attempts - 1) ELSE attempts END
         WHERE id = $1 AND worker_id = $2 AND status = 'PROCESSING' RETURNING status`,
        [id, worker, msg, x.retry === true, LIMITS.maxAttempts, x.released === true]);
      if (!r) throw new HttpError(409, 'This order is no longer assigned to this PC.');
      return json({ ok: true, status: r.status });
    }

    throw new HttpError(404, 'Unknown operation.');
  } catch (e) {
    return fail(e);
  }
}
