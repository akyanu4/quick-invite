// Shared helpers for HD video orders (not a route: Vercel ignores files under api/_lib).
// Database: Neon Postgres via DATABASE_URL (or POSTGRES_URL). Local tests: PGLITE_DIR=memory (or a folder).
// Only the table hd_jobs (and hd_workers) is used, so it can live in its own database or next to other apps' tables.

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export function fail(e) {
  if (e instanceof HttpError) return json({ error: e.message }, e.status);
  console.error(e);
  return json({ error: 'Something went wrong on the server. Please try again.' }, 500);
}

export async function readJson(request, maxBytes) {
  const len = +(request.headers.get('content-length') || 0);
  if (len > maxBytes) throw new HttpError(413, 'The design is too large to send. Remove a photo or use smaller photos.');
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, 'The design is too large to send. Remove a photo or use smaller photos.');
  try { return JSON.parse(text); } catch { throw new HttpError(400, 'The request was not valid JSON.'); }
}

export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
export const randomId = (prefix, n = 9) => `${prefix}_${randomBytes(n).toString('base64url')}`;
export function safeEqual(a, b) {
  const x = createHash('sha256').update(String(a)).digest(), y = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(x, y);
}
export const clientIp = (request) => (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';

// ── database ──
let runner = null, migrated = null;
async function getRunner() {
  if (runner) return runner;
  if (process.env.PGLITE_DIR) {
    const { PGlite } = await import('@electric-sql/pglite');
    const db = process.env.PGLITE_DIR === 'memory' ? new PGlite() : new PGlite(process.env.PGLITE_DIR);
    runner = async (text, params) => (await db.query(text, params || [])).rows;
  } else {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw new HttpError(503, 'HD videos are not switched on yet. Please use "Create video file" for now.');
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(url);
    runner = async (text, params) => sql.query(text, params || []);
  }
  return runner;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS hd_jobs (
     id TEXT PRIMARY KEY,
     token_hash TEXT NOT NULL,
     name TEXT NOT NULL,
     phone TEXT NOT NULL,
     manifest JSONB NOT NULL,
     manifest_hash TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'PENDING',
     progress INTEGER NOT NULL DEFAULT 0,
     attempts INTEGER NOT NULL DEFAULT 0,
     worker_id TEXT,
     heartbeat_at TIMESTAMPTZ,
     video_url TEXT,
     seconds REAL,
     error TEXT,
     ip TEXT NOT NULL DEFAULT '',
     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
     started_at TIMESTAMPTZ,
     finished_at TIMESTAMPTZ)`,
  `CREATE INDEX IF NOT EXISTS hd_jobs_queue_idx ON hd_jobs (status, created_at)`,
  `CREATE INDEX IF NOT EXISTS hd_jobs_phone_idx ON hd_jobs (phone, created_at)`,
  `CREATE TABLE IF NOT EXISTS hd_workers (id TEXT PRIMARY KEY, seen_at TIMESTAMPTZ NOT NULL DEFAULT now(), info JSONB)`,
];

export async function q(text, params = []) {
  const run = await getRunner();
  if (!migrated) migrated = (async () => { for (const s of SCHEMA) await run(s); })().catch((e) => { migrated = null; throw e; });
  await migrated;
  return run(text, params);
}
export const one = async (text, params) => (await q(text, params))[0] || null;

// ── limits ──
export const LIMITS = {
  bodyBytes: 4_000_000,        // Vercel accepts ~4.5 MB per request
  pages: 14,                   // animated stories: 9-10 pages, one more per extra event
  elementsPerPage: 60,
  textChars: 600,
  photoBytes: 1_500_000,       // one photo (data URL)
  openPerPhone: 3,
  perIpPerHour: 12,
  maxAttempts: 3,
  leaseSeconds: +(process.env.HD_LEASE_SECONDS || 180), // no heartbeat for this long = the PC stopped; job goes back to the queue
};

const STR = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const LIB = /^lib:[\w\-/.]+$/;
const DATA_IMG = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** Checks a design sent by a browser. Never trusted as-is: shape, sizes and every file reference are checked. */
export function checkManifest(m) {
  if (!m || typeof m !== 'object' || !Array.isArray(m.pages)) throw new HttpError(400, 'The design is missing.');
  if (!m.pages.length || m.pages.length > LIMITS.pages) throw new HttpError(400, `A video can have 1 to ${LIMITS.pages} pages.`);
  const pages = m.pages.map((p, i) => {
    if (!p || typeof p !== 'object') throw new HttpError(400, `Page ${i + 1} is empty.`);
    if (typeof p.template !== 'string' || !/^[a-z0-9_]{1,60}$/.test(p.template)) throw new HttpError(400, `Page ${i + 1} has an unknown design.`);
    if (p.format !== 'story') throw new HttpError(400, 'HD videos are made in phone size. Switch the design to Story 9:16 first.');
    if (!Array.isArray(p.elements) || p.elements.length > LIMITS.elementsPerPage) throw new HttpError(400, `Page ${i + 1} has too many items.`);
    // effects: a few systems per page, counts the renderer can draw in time (the renderer clamps again)
    if (p.particles != null && (!Array.isArray(p.particles) || p.particles.length > 4 || p.particles.some((s) => !s || typeof s !== 'object' || +s.count > 400))) throw new HttpError(400, `Page ${i + 1} has too many particle effects.`);
    if (p.atmos != null && (!Array.isArray(p.atmos) || p.atmos.length > 6)) throw new HttpError(400, `Page ${i + 1} has too many light effects.`);
    for (const e of p.elements) {
      if (!e || typeof e !== 'object') throw new HttpError(400, `Page ${i + 1} has a broken item.`);
      if (e.text != null && (typeof e.text !== 'string' || e.text.length > LIMITS.textChars)) throw new HttpError(400, `A line on page ${i + 1} is too long.`);
    }
    for (const md of Object.values(p.media || {})) {
      if (!md || typeof md.src !== 'string') throw new HttpError(400, `Page ${i + 1} has a broken animation or image.`);
      if (md.src.startsWith('idb:')) throw new HttpError(400, 'Your own uploaded animations cannot be made in HD yet. Please pick one from the library.');
      if (!(LIB.test(md.src) && !md.src.includes('..')) && !(DATA_IMG.test(md.src) && md.src.length <= LIMITS.photoBytes * 1.4)) throw new HttpError(400, `Page ${i + 1} uses a file that cannot be made in HD.`);
    }
    for (const a of Object.values(p.assets || {})) {
      if (typeof a !== 'string' || !DATA_IMG.test(a) || a.length > LIMITS.photoBytes * 1.4) throw new HttpError(400, `A photo on page ${i + 1} is too large or not a picture.`);
    }
    return p;
  });
  return {
    pages,
    mode: m.mode === 'reveal' ? 'reveal' : 'story',
    pace: Math.min(1.6, Math.max(0.6, +m.pace || 1)),
    music: m.music === 'none' ? 'none' : 'pad',
    endCard: shopCardOf(m.endCard), // the shop card at the end (on unless turned off)
  };
}

/** The shop card of an order: false (off), true (ours) or the user's own (a PNG logo and a few short lines). */
function shopCardOf(v) {
  if (v === false) return false;
  if (!v || typeof v !== 'object') return true;
  const txt = (x, n) => String(x || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  const logo = typeof v.logo === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(v.logo) && v.logo.length < 1_500_000 ? v.logo : v.logo === 'lib:brand/ms_video_world.png' ? v.logo : '';
  if (!logo && !txt(v.name, 60)) return true;
  return { logo, w: Math.max(1, Math.min(4000, +v.w || 887)), h: Math.max(1, Math.min(4000, +v.h || 632)), name: txt(v.name, 60), phone: txt(v.phone, 40), lead: txt(v.lead, 60) };
}

export function normPhone(v) {
  const p = STR(v, 24).replace(/[^\d+]/g, '');
  if (p.replace(/\D/g, '').length < 10 || p.replace(/\D/g, '').length > 15) throw new HttpError(400, 'Enter a valid mobile number.');
  return p;
}
export function normName(v) {
  const n = STR(v, 60);
  if (!n) throw new HttpError(400, 'Enter your name.');
  return n;
}

export function requireWorker(request) {
  const secret = process.env.WORKER_SECRET;
  if (!secret || secret.length < 24) throw new HttpError(503, 'Worker access is not configured.');
  const h = request.headers.get('authorization') || '';
  if (!h.startsWith('Bearer ') || !safeEqual(h.slice(7), secret)) throw new HttpError(401, 'Not the rendering PC.');
}
