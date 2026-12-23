// /api/admin — the owner's screen: payments to check, HD orders, shops and promo codes. Password: ADMIN_PASSWORD.
// POST ?op=login { password }                    → { token }
// GET  ?op=summary                               → { payments, orders, shops, promos, worker, problems: { new, day, failed } }
// GET  ?op=problems                              → { problems, failed }   logged problems (30 days), failed videos (7 days)
// POST ?op=problems-seen | problems-clear { key? , all? }
// POST ?op=payment { id, approve, note? }        → approve: paid (the PC makes it); reject: the customer sees the note
// POST ?op=order   { id, action: 'remake' | 'cancel' }
// POST ?op=shop    { id, approve }
// POST ?op=promo   { code, discount_pct, max_uses?, expires_at?, note? } (create or update)
// POST ?op=promo-active { code, active }
// Effects Playground (compositions):
// Compositions are kept apart from the customer designs: they never appear in the gallery or the customer editor.
// GET  ?op=comp-list                              → { comps: [{ id, name, description, status, version, pages, format, thumb, updated_at, renders }] }
// GET  ?op=comp-get&id=                           → { comp: { id, name, description, status, version, doc, updated_at } }
// GET  ?op=comp-versions&id=                      → { versions: [{ version, name, saved_at, pages }] }   (earlier saves)
// GET  ?op=comp-renders&id=                       → { renders: [...] }   this composition's HD renders, newest first
// POST ?op=comp-save { id?, name, description?, doc, version?, thumb? } → { id, version }  (409 when saved elsewhere since)
//      the version being replaced is kept in fx_composition_versions
// POST ?op=comp-duplicate { id }                  → { id }   a new draft copy
// POST ?op=comp-status { id, status }             draft | published | archived
// POST ?op=comp-restore { id, version }           the earlier version becomes a new save (nothing is lost)
// POST ?op=comp-delete { id }                     only archived compositions can be deleted
// POST ?op=comp-render { id, mode?, music? }      → { id, token }  an HD job (paid, price 0, source 'playground')

import { HttpError, LIMITS, attachEffects, checkManifest, clientIp, fail, json, loginGuard, loginResult, one, q, randomId, readJson, requireAdmin, safeEqual, sha256, signToken, str, giveLookCodes } from './_lib/hd.js';
import { checkFxRecipe } from './_lib/fxrecipe.js';
import { KEEP_DAYS, moveToR2, accountOverview, purge, videoInfo, cleanup, cloudReady, deleteVideoOf, deleteVideos, listVideos, ours, publicId, storageReady, storeName, usage } from './_lib/cloud.js';
import { randomBytes } from 'node:crypto';

/** A composition document: { pages: [...] } within the HD limits (pages, size). Rendering checks it in full. */
function checkDoc(doc) {
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.pages) || !doc.pages.length) throw new HttpError(400, 'The composition has no pages.');
  if (doc.pages.length > LIMITS.pages) throw new HttpError(400, `A composition can have 1 to ${LIMITS.pages} pages.`);
  if (doc.pages.some((p) => !p || typeof p !== 'object' || !Array.isArray(p.elements))) throw new HttpError(400, 'A page of the composition is broken.');
  const out = { pages: doc.pages, mode: doc.mode === 'story' ? 'story' : 'reveal', pace: Math.min(1.6, Math.max(0.6, +doc.pace || 1)), music: typeof doc.music === 'string' ? doc.music.slice(0, 20) : 'pad' };
  // the generator's recipe (what it combined): customers' versions of a published look are built from it
  if (doc.recipe && typeof doc.recipe === 'object' && !Array.isArray(doc.recipe) && JSON.stringify(doc.recipe).length < 8000) out.recipe = doc.recipe;
  return out;
}

const orderView = (o) => ({ id: o.id, source: o.source, made_in: o.started_at && o.finished_at && o.status === 'COMPLETED' ? Math.round((new Date(o.finished_at) - new Date(o.started_at)) / 1000) : null, attempts: o.attempts, name: o.name, phone: o.phone, status: o.status, progress: o.progress, price: o.price, pay_status: o.pay_status, utr: o.utr, promo_code: o.promo_code, pay_note: o.pay_note,
  video_url: o.video_url, seconds: o.seconds, error: o.error, shop_id: o.shop_id, pages: o.pages, template: o.template || null, created_at: o.created_at, finished_at: o.finished_at });
const COLS = `id, source, started_at, attempts, name, phone, status, progress, price, pay_status, utr, promo_code, pay_note, video_url, seconds, error, shop_id, jsonb_array_length(manifest->'pages') AS pages, manifest->'pages'->0->>'template' AS template, created_at, finished_at`;

export async function GET(request) {
  try {
    requireAdmin(request);
    const u = new URL(request.url), op = u.searchParams.get('op');
    const cid = str(u.searchParams.get('id'), 40);
    if (op === 'comp-list') {
      const rows = await q(`SELECT c.id, c.name, c.description, c.status, c.version, c.thumb, c.updated_at, jsonb_array_length(c.doc->'pages') AS pages, c.doc->'pages'->0->>'format' AS format, (c.doc ? 'recipe') AS has_recipe, c.price, c.doc->'recipe'->>'kind' AS recipe_kind,
          (SELECT count(*)::int FROM hd_jobs j WHERE j.comp_id = c.id) AS renders,
          (SELECT j.status FROM hd_jobs j WHERE j.comp_id = c.id ORDER BY j.created_at DESC LIMIT 1) AS last_render
        FROM fx_compositions c ORDER BY c.updated_at DESC LIMIT 300`);
      return json({ comps: rows });
    }
    if (op === 'comp-get') {
      const c = await one('SELECT id, name, description, status, version, doc, updated_at FROM fx_compositions WHERE id = $1', [cid]);
      if (!c) throw new HttpError(404, 'Composition not found.');
      return json({ comp: c });
    }
    if (op === 'comp-versions') {
      return json({ versions: await q(`SELECT version, name, saved_at, jsonb_array_length(doc->'pages') AS pages FROM fx_composition_versions WHERE comp_id = $1 ORDER BY version DESC LIMIT 50`, [cid]) });
    }
    if (op === 'comp-renders') {
      return json({ renders: await q(`SELECT id, status, progress, attempts, error, fail_log, video_url, seconds, comp_version, created_at, started_at, finished_at,
          (SELECT count(*)::int FROM hd_jobs p WHERE p.status = 'PENDING' AND p.pay_status = 'paid' AND p.created_at < hd_jobs.created_at) AS ahead
        FROM hd_jobs WHERE comp_id = $1 ORDER BY created_at DESC LIMIT 20`, [cid]) });
    }
    if (op === 'fx-list') return json({ effects: await q(`SELECT id, name, recipe, status, updated_at FROM fx_effects ORDER BY CASE status WHEN 'archived' THEN 1 ELSE 0 END, updated_at DESC LIMIT 300`) });
    if (op === 'storage-info') { const ids = String(new URL(request.url).searchParams.get('ids') || '').split(',').filter(Boolean); return json({ videos: await videoInfo(ids) }); } // read-only
    if (op === 'storage-account') { if (!cloudReady()) throw new HttpError(503, 'CLOUDINARY_URL is not set.'); return json(await accountOverview()); } // read-only
    if (op === 'problems') { // the Problems tab: logged problems (30 days) and videos that failed (7 days)
      const [list, failed] = await Promise.all([
        q(`SELECT key, source, place, message, detail, n, first_at, last_at, seen FROM studio_problems WHERE last_at > now() - interval '30 days' ORDER BY last_at DESC LIMIT 200`),
        q(`SELECT id, name, phone, source, error, fail_log, attempts, created_at, finished_at FROM hd_jobs WHERE status = 'FAILED' AND coalesce(finished_at, created_at) > now() - interval '7 days' ORDER BY coalesce(finished_at, created_at) DESC LIMIT 50`),
      ]);
      return json({ problems: list, failed });
    }
    if (op === 'storage') {
      // the HD videos stored in R2 (and older ones still in Cloudinary), each with what it belongs to, and the usage
      if (!storageReady()) return json({ configured: false, keep_days: KEEP_DAYS });
      const [u, files, jobs] = await Promise.all([usage().catch((e) => ({ error: e.message })), listVideos(),
        q(`SELECT j.id, j.source, j.name, j.comp_id, j.comp_version, j.video_url, j.finished_at, j.seconds, c.name AS comp_name,
             row_number() OVER (PARTITION BY j.comp_id ORDER BY j.finished_at DESC) AS newest
           FROM hd_jobs j LEFT JOIN fx_compositions c ON c.id = j.comp_id WHERE j.video_url IS NOT NULL AND j.video_deleted_at IS NULL`)]);
      const byId = new Map(jobs.map((j) => [publicId(j.video_url), j]));
      const songs = new Map((await q(`SELECT id, name, status, music_url FROM hd_jobs WHERE music_url IS NOT NULL`)).map((j) => [publicId(j.music_url), j]));
      const videos = files.map((f) => {
        const sg = songs.get(f.id);
        if (sg) return { id: f.id, url: f.url, bytes: f.bytes, seconds: f.seconds, created_at: f.created_at, kind: ['PENDING', 'PROCESSING'].includes(sg.status) ? 'song' : 'leftover', deletable: ours(f.id), order: { id: sg.id, name: `${sg.name} · their song`, expires: null } };
        const j = byId.get(f.id), kind = j ? (j.source === 'playground' ? 'playground' : 'customer') : ours(f.id) ? 'leftover' : 'other';
        return { id: f.id, url: f.url, bytes: f.bytes, seconds: f.seconds ?? j?.seconds ?? null, created_at: f.created_at, kind, deletable: ours(f.id), store: f.id.startsWith('r2:') ? 'R2' : 'Cloudinary',
          order: j ? { id: j.id, name: j.source === 'playground' ? `${j.comp_name || 'Composition'} · v${j.comp_version}` : j.name, finished_at: j.finished_at, newest: j.source === 'playground' ? +j.newest === 1 : null,
            expires: j.source === 'playground' ? null : new Date(new Date(j.finished_at).getTime() + KEEP_DAYS * 86400_000).toISOString() } : null };
      }).sort((a, b) => b.created_at.localeCompare(a.created_at));
      const last = await one(`SELECT value FROM studio_settings WHERE key = 'last_cleanup'`);
      const left = (await q(`SELECT video_url AS u FROM hd_jobs WHERE video_url IS NOT NULL AND video_deleted_at IS NULL UNION ALL SELECT music_url FROM hd_jobs WHERE music_url IS NOT NULL AND status IN ('PENDING', 'PROCESSING')`))
        .filter((r) => { const id = publicId(r.u); return id && !id.startsWith('r2:'); }).length;
      return json({ configured: true, store: storeName(), to_move: storeName() === 'Cloudflare R2' ? left : 0, old_cloudinary: cloudReady() && storeName() !== 'Cloudinary', keep_days: KEEP_DAYS, usage: u, videos, total: videos.reduce((t, v) => t + (v.bytes || 0), 0), last_cleanup: last?.value || null });
    }
    if (op !== 'summary') throw new HttpError(400, 'Unknown request.');
    try { await cleanup(); } catch {} // the storage rules, at most every 6 hours
    const [payments, orders, shops, promos, worker, money] = await Promise.all([
      q(`SELECT ${COLS} FROM hd_jobs WHERE pay_status = 'submitted' ORDER BY created_at`),
      q(`SELECT ${COLS} FROM hd_jobs ORDER BY created_at DESC LIMIT 60`),
      q(`SELECT id, phone, name, shop_name, city, status, created_at, (card IS NOT NULL) AS has_card FROM studio_shops ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 200`),
      q('SELECT * FROM studio_promos ORDER BY created_at DESC LIMIT 200'),
      q('SELECT id, seen_at, info FROM hd_workers ORDER BY seen_at DESC LIMIT 10'),
      one(`SELECT coalesce(sum(price) FILTER (WHERE pay_status = 'paid' AND paid_at > now() - interval '30 days'), 0)::int AS month,
             count(*) FILTER (WHERE pay_status = 'paid' AND paid_at > now() - interval '30 days')::int AS month_n FROM hd_jobs`),
    ]);
    // waiting paid orders, and what each PC is doing (for the "PC has gone quiet" warning)
    const waiting = await one(`SELECT count(*)::int AS n, min(coalesce(paid_at, created_at)) AS oldest FROM hd_jobs WHERE status = 'PENDING' AND pay_status = 'paid'`);
    const busy = await q(`SELECT worker_id, id, name, progress, started_at FROM hd_jobs WHERE status = 'PROCESSING'`);
    const workers = worker.map((w) => ({ id: w.id, seen_at: w.seen_at, info: w.info || {}, job: busy.find((b) => b.worker_id === w.id) || null }));
    // new problems since the admin last looked, and videos that failed in the last day
    const probs = await one(`SELECT count(*) FILTER (WHERE NOT seen)::int AS new, coalesce(sum(n) FILTER (WHERE last_at > now() - interval '24 hours'), 0)::int AS day,
      (SELECT count(*)::int FROM hd_jobs WHERE status = 'FAILED' AND coalesce(finished_at, created_at) > now() - interval '24 hours') AS failed FROM studio_problems`);
    return json({ payments: payments.map(orderView), orders: orders.map(orderView), shops, promos, worker_seen: workers[0]?.seen_at || null, workers, waiting, money, problems: probs });
  } catch (e) { return fail(e); }
}

export async function POST(request) {
  try {
    const op = new URL(request.url).searchParams.get('op');
    const x = await readJson(request, op === 'comp-save' ? LIMITS.bodyBytes : op === 'storage-delete' ? 60_000 : 10_000);
    if (op === 'login') {
      const pw = (process.env.ADMIN_PASSWORD || '').trim(); // a value pasted with a space or line break still works
      if (pw.length < 12) throw new HttpError(503, 'The admin screen is not switched on yet (ADMIN_PASSWORD is not set).');
      const key = 'admin:' + clientIp(request); await loginGuard(key);
      const ok = safeEqual(String(x.password || '').trim().slice(0, 200), pw); await loginResult(key, ok);
      if (!ok) throw new HttpError(401, 'Wrong admin password.');
      return json({ token: signToken({ sub: 'admin', role: 'admin' }, 14) });
    }
    requireAdmin(request);
    if (op === 'problems-seen') { await q('UPDATE studio_problems SET seen = true WHERE NOT seen'); return json({ ok: true }); }
    if (op === 'problems-clear') { await q(x.all ? 'DELETE FROM studio_problems' : 'DELETE FROM studio_problems WHERE key = $1', x.all ? [] : [str(x.key, 40)]); return json({ ok: true }); }
    if (op === 'payment') {
      const id = str(x.id, 40);
      if (x.approve) await q(`UPDATE hd_jobs SET pay_status = 'paid', pay_note = NULL, paid_at = now() WHERE id = $1 AND pay_status IN ('submitted','unpaid','rejected')`, [id]);
      else await q(`UPDATE hd_jobs SET pay_status = 'rejected', pay_note = $2 WHERE id = $1 AND pay_status <> 'paid'`, [id, str(x.note, 200) || 'Payment not found. Check the transaction ID and send it again.']);
      return json({ ok: true });
    }
    if (op === 'order') {
      const id = str(x.id, 40);
      if (x.action === 'remake') { const o = await one('SELECT video_url FROM hd_jobs WHERE id = $1', [id]); if (o?.video_url) await deleteVideoOf(o.video_url, 'the order was re-made'); }
      if (x.action === 'remake') await q(`UPDATE hd_jobs SET status = 'PENDING', video_deleted_at = NULL, video_deleted_why = NULL, attempts = 0, progress = 0, worker_id = NULL, video_url = NULL, error = NULL, created_at = now() WHERE id = $1 AND status IN ('COMPLETED','FAILED')`, [id]);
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
    const xid = str(x.id, 40);
    if (op === 'comp-save') {
      const doc = checkDoc(x.doc), name = str(x.name, 120) || 'Untitled composition', desc = str(x.description, 600);
      const thumb = typeof x.thumb === 'string' && x.thumb.startsWith('data:image/') && x.thumb.length < 120_000 ? x.thumb : null;
      if (!xid) {
        const id = randomId('fx');
        await q('INSERT INTO fx_compositions (id, name, description, doc, thumb) VALUES ($1, $2, $3, $4, $5)', [id, name, desc, JSON.stringify(doc), thumb]);
        return json({ id, version: 1 }, 201);
      }
      // keep the version being replaced, then replace it (only if nobody saved in between)
      const kept = await one(`INSERT INTO fx_composition_versions (comp_id, version, name, description, doc, saved_at)
          SELECT id, version, name, description, doc, updated_at FROM fx_compositions WHERE id = $1 AND version = $2
        ON CONFLICT (comp_id, version) DO NOTHING RETURNING version`, [xid, +x.version || 0]);
      // a save from the editor keeps the composition's recipe
      const r = await one(`UPDATE fx_compositions SET name = $2, description = $3,
          doc = CASE WHEN $4::jsonb ? 'recipe' OR NOT (fx_compositions.doc ? 'recipe') THEN $4::jsonb ELSE $4::jsonb || jsonb_build_object('recipe', fx_compositions.doc->'recipe') END, thumb = coalesce($5, thumb), version = version + 1, updated_at = now()
        WHERE id = $1 AND version = $6 RETURNING version`, [xid, name, desc, JSON.stringify(doc), thumb, +x.version || 0]);
      if (!r) {
        if (kept) await q('DELETE FROM fx_composition_versions WHERE comp_id = $1 AND version = $2', [xid, kept.version]);
        const cur = await one('SELECT version FROM fx_compositions WHERE id = $1', [xid]);
        throw new HttpError(cur ? 409 : 404, cur ? 'This composition was saved somewhere else since you opened it. Open it again to get the latest version.' : 'Composition not found.');
      }
      return json({ id: xid, version: r.version });
    }
    if (op === 'comp-duplicate') {
      const id = randomId('fx');
      const r = await one(`INSERT INTO fx_compositions (id, name, description, doc, thumb, status)
          SELECT $2, left(name || ' (copy)', 120), description, doc, thumb, 'draft' FROM fx_compositions WHERE id = $1 RETURNING id`, [xid, id]);
      if (!r) throw new HttpError(404, 'Composition not found.');
      return json({ id }, 201);
    }
    if (op === 'comp-price') { // a look's own customer price in rupees; null = the standard price
      const p = x.price === null || x.price === '' ? null : Math.round(+x.price);
      if (p !== null && !(p >= 0 && p <= 10000)) throw new HttpError(400, 'Use a price from ₹0 to ₹10,000, or leave it empty for the standard price.');
      const r = await one('UPDATE fx_compositions SET price = $2 WHERE id = $1 RETURNING id', [xid, p]);
      if (!r) throw new HttpError(404, 'Composition not found.');
      return json({ ok: true, price: p });
    }
    if (op === 'comp-status') {
      if (!['draft', 'published', 'archived'].includes(x.status)) throw new HttpError(400, 'Unknown state.');
      const r = await one('UPDATE fx_compositions SET status = $2 WHERE id = $1 RETURNING id', [xid, x.status]);
      if (!r) throw new HttpError(404, 'Composition not found.');
      if (x.status === 'published') await giveLookCodes(); // its number, given once
      return json({ ok: true });
    }
    if (op === 'comp-restore') {
      const v = await one('SELECT name, description, doc FROM fx_composition_versions WHERE comp_id = $1 AND version = $2', [xid, +x.version || 0]);
      if (!v) throw new HttpError(404, 'That version is not kept.');
      await q(`INSERT INTO fx_composition_versions (comp_id, version, name, description, doc, saved_at)
        SELECT id, version, name, description, doc, updated_at FROM fx_compositions WHERE id = $1 ON CONFLICT (comp_id, version) DO NOTHING`, [xid]);
      const r = await one(`UPDATE fx_compositions SET name = $2, description = $3, doc = $4, version = version + 1, updated_at = now() WHERE id = $1 RETURNING version`, [xid, v.name, v.description, JSON.stringify(v.doc)]);
      return json({ id: xid, version: r.version });
    }
    if (op === 'comp-delete') {
      const c = await one('SELECT status FROM fx_compositions WHERE id = $1', [xid]);
      if (!c) throw new HttpError(404, 'Composition not found.');
      if (c.status !== 'archived') throw new HttpError(400, 'Archive a composition before deleting it.');
      await q('DELETE FROM fx_composition_versions WHERE comp_id = $1', [xid]); await q('DELETE FROM fx_compositions WHERE id = $1', [xid]);
      return json({ ok: true });
    }
    if (op === 'comp-render') {
      const c = await one('SELECT id, name, doc, version FROM fx_compositions WHERE id = $1', [xid]);
      if (!c) throw new HttpError(404, 'Composition not found.');
      const manifest = await attachEffects(checkManifest({ ...c.doc, mode: ['story', 'reveal'].includes(x.mode) ? x.mode : c.doc.mode, music: x.music || c.doc.music, endCard: false }), { drafts: true });
      const id = randomId('hd'), token = randomBytes(18).toString('base64url');
      // the same composition version already waiting or being made: don't queue it twice
      const busy = await one(`SELECT id FROM hd_jobs WHERE comp_id = $1 AND comp_version = $2 AND status IN ('PENDING','PROCESSING')`, [c.id, c.version]);
      if (busy) throw new HttpError(409, 'This version is already being rendered. Its progress is in the list below.');
      await q(`INSERT INTO hd_jobs (id, token_hash, name, phone, manifest, manifest_hash, ip, price, pay_status, paid_at, source, comp_id, comp_version)
        VALUES ($1, $2, $3, '0000000000', $4, $5, $6, 0, 'paid', now(), 'playground', $7, $8)`,
        [id, sha256(token), ('Playground: ' + c.name).slice(0, 80), JSON.stringify(manifest), sha256(JSON.stringify(manifest)), clientIp(request), c.id, c.version]);
      return json({ id, token }, 201);
    }
    if (op === 'fx-save') { // a new effect, or a new recipe for one (checked: a bad recipe is refused with its reason)
      const c = checkFxRecipe(x.recipe); if (!c.ok) throw new HttpError(400, c.reason);
      const id = /^cx_[A-Za-z0-9_-]{6,20}$/.test(x.id || '') ? x.id : 'cx_' + randomBytes(6).toString('base64url');
      await q(`INSERT INTO fx_effects (id, name, recipe) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET name = $2, recipe = $3, updated_at = now()`, [id, c.recipe.name, JSON.stringify(c.recipe)]);
      return json({ ok: true, id, recipe: c.recipe });
    }
    if (op === 'fx-status') {
      if (!['draft', 'published', 'archived'].includes(x.status)) throw new HttpError(400, 'Unknown state.');
      const r = await one(`UPDATE fx_effects SET status = $2, updated_at = now() WHERE id = $1 RETURNING id`, [str(x.id, 40), x.status]);
      if (!r) throw new HttpError(404, 'Effect not found.');
      return json({ ok: true });
    }
    if (op === 'storage-delete') { // chosen videos (only files this studio made; deleting cannot be undone)
      const ids = Array.isArray(x.ids) ? x.ids.slice(0, 500).filter(ours) : [];
      if (!ids.length) throw new HttpError(400, 'Nothing to delete.');
      return json({ ok: true, deleted: await deleteVideos(ids, 'deleted by the studio') });
    }
    if (op === 'storage-purge') { // approved groups only; dryRun (default) only counts
      if (!cloudReady()) throw new HttpError(503, 'CLOUDINARY_URL is not set.');
      return json(await purge(str(x.group, 40), { olderThanDays: Math.max(0, Math.min(3650, +x.olderThanDays || 0)), dryRun: x.dryRun !== false }));
    }
    if (op === 'storage-move') return json({ ok: true, ...(await moveToR2()) }); // copies only; nothing deleted
    if (op === 'storage-cleanup') return json({ ok: true, ...(await cleanup({ force: true })) });
    if (op === 'promo-active') { await q('UPDATE studio_promos SET active = $2 WHERE code = $1', [str(x.code, 40), !!x.active]); return json({ ok: true }); }
    throw new HttpError(400, 'Unknown request.');
  } catch (e) { return fail(e); }
}
