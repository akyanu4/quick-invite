// Shared helpers for HD video orders (not a route: Vercel ignores files under api/_lib).
// Database: Neon Postgres via DATABASE_URL (or POSTGRES_URL). Local tests: PGLITE_DIR=memory (or a folder).
// Only the table hd_jobs (and hd_workers) is used, so it can live in its own database or next to other apps' tables.

import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export async function fail(e) {
  if (e instanceof HttpError) return json({ error: e.message }, e.status);
  console.error(e);
  await logProblem('server', String(e?.stack || '').split('\n').find((l) => /\/api\//.test(l))?.trim().slice(0, 160) || 'api', String(e?.message || e)).catch(() => {});
  return json({ error: 'Something went wrong on the server. Please try again.' }, 500);
}

/** The problem log for the admin's Problems tab: the same problem is counted, not repeated. source: server | page | ai */
export async function logProblem(source, where, message, detail = '') {
  const msg = String(message || '').slice(0, 300), at = String(where || '').slice(0, 200);
  const key = sha256(`${source}|${at}|${msg.replace(/\d{3,}/g, '#')}`).slice(0, 32);
  await q(`INSERT INTO studio_problems (key, source, place, message, detail) VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (key) DO UPDATE SET n = studio_problems.n + 1, last_at = now(), detail = EXCLUDED.detail, seen = false`, [key, source, at, msg, String(detail || '').slice(0, 1500)]);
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
  // payments (pay first, then it is made). Orders from before payments count as paid; new orders set it themselves.
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS pay_status TEXT NOT NULL DEFAULT 'paid'`,
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS video_deleted_at TIMESTAMPTZ`,
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS waiting_audio BOOLEAN NOT NULL DEFAULT false`, // the customer's song is still uploading
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS audio_id TEXT`, // where the song may be uploaded (Cloudinary id)
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS music_url TEXT`, // the MP4 was removed from Cloudinary (storage rules)
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS video_deleted_why TEXT`,
  `CREATE TABLE IF NOT EXISTS studio_settings (key TEXT PRIMARY KEY, value TEXT)`,
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS rzp_order_id TEXT`,
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS look_id TEXT`, // the Razorpay order this HD order is paid through
  // text entrance effects defined as data (M4): draft → published (offered everywhere) → archived
  `CREATE TABLE IF NOT EXISTS fx_effects (id TEXT PRIMARY KEY, name TEXT NOT NULL, recipe JSONB NOT NULL, status TEXT NOT NULL DEFAULT 'draft',
     created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`, // unpaid | submitted | paid | rejected
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS price INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS utr TEXT`,
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS promo_code TEXT`,
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS pay_note TEXT`,
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS shop_id TEXT`,
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ`,
  `CREATE INDEX IF NOT EXISTS hd_jobs_pay_idx ON hd_jobs (pay_status, created_at)`,
  // shops: sign in for the shop price and their own end card; approved by the admin
  `CREATE TABLE IF NOT EXISTS studio_shops (
     id TEXT PRIMARY KEY,
     phone TEXT UNIQUE NOT NULL,
     name TEXT NOT NULL,
     shop_name TEXT NOT NULL,
     city TEXT NOT NULL DEFAULT '',
     pass_hash TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'pending',
     card JSONB,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS studio_promos (
     code TEXT PRIMARY KEY,
     discount_pct INTEGER NOT NULL DEFAULT 100,
     max_uses INTEGER,
     used INTEGER NOT NULL DEFAULT 0,
     expires_at TIMESTAMPTZ,
     active BOOLEAN NOT NULL DEFAULT true,
     note TEXT NOT NULL DEFAULT '',
     created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS studio_logins (key TEXT PRIMARY KEY, fails INTEGER NOT NULL DEFAULT 0, until TIMESTAMPTZ)`,
  // free AI card readings counted per month, per phone and per connection (keys are hashes, not the IP itself)
  // drafts a customer sent to carry on from another phone (api/drafts.js); the key is kept only as a hash
  `CREATE TABLE IF NOT EXISTS studio_drafts (id TEXT PRIMARY KEY, key_hash TEXT NOT NULL, title TEXT, pages JSONB NOT NULL, bytes INTEGER, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), opened_at TIMESTAMPTZ)`,
  `CREATE TABLE IF NOT EXISTS studio_draft_saves (ip TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE INDEX IF NOT EXISTS studio_draft_saves_idx ON studio_draft_saves (ip, at)`,
  // problems for the admin (server errors, errors on customers' phones, AI reading failures), counted by kind
  `CREATE TABLE IF NOT EXISTS studio_problems (key TEXT PRIMARY KEY, source TEXT NOT NULL, place TEXT, message TEXT, detail TEXT, n INTEGER NOT NULL DEFAULT 1, first_at TIMESTAMPTZ NOT NULL DEFAULT now(), last_at TIMESTAMPTZ NOT NULL DEFAULT now(), seen BOOLEAN NOT NULL DEFAULT false)`,
  `CREATE TABLE IF NOT EXISTS studio_problem_posts (ip TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  // customers who signed in with Google (for the free AI readings): only email, name and Google's account number
  `CREATE TABLE IF NOT EXISTS studio_customers (id TEXT PRIMARY KEY, google_sub TEXT UNIQUE NOT NULL, email TEXT, name TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), seen_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS studio_ai_uses (month TEXT NOT NULL, key TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (month, key))`,
  // Effects Playground (admin): saved compositions; a composition is a project ({ pages }), rendered like an order
  `CREATE TABLE IF NOT EXISTS fx_compositions (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     doc JSONB NOT NULL,
     thumb TEXT,
     version INTEGER NOT NULL DEFAULT 1,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
     updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'customer'`, // customer | playground
  `ALTER TABLE fx_compositions ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE fx_compositions ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'draft'`, // draft | published | archived
  `ALTER TABLE fx_compositions ADD COLUMN IF NOT EXISTS price INTEGER`, // a published look's own customer price (null: standard)
  // a published look's permanent number (QIL0001…), given when it is first published and never changed or reused
  `ALTER TABLE fx_compositions ADD COLUMN IF NOT EXISTS code TEXT`,
  `CREATE UNIQUE INDEX IF NOT EXISTS fx_compositions_code ON fx_compositions (code) WHERE code IS NOT NULL`,
  // every earlier save of a composition is kept (restore from the Playground)
  `CREATE TABLE IF NOT EXISTS fx_composition_versions (
     comp_id TEXT NOT NULL,
     version INTEGER NOT NULL,
     name TEXT NOT NULL,
     description TEXT NOT NULL DEFAULT '',
     doc JSONB NOT NULL,
     saved_at TIMESTAMPTZ NOT NULL,
     PRIMARY KEY (comp_id, version))`,
  // a Playground render remembers which composition and version it was made from
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS comp_id TEXT`,
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS comp_version INTEGER`,
  `CREATE INDEX IF NOT EXISTS hd_jobs_comp_idx ON hd_jobs (comp_id, created_at)`,
  // every failed attempt, not only the last one: [{ at, attempt, worker, error }]
  `ALTER TABLE hd_jobs ADD COLUMN IF NOT EXISTS fail_log JSONB NOT NULL DEFAULT '[]'::jsonb`,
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
    // built-in track, none, or the customer's own song ('file': uploaded after the order; its link is added by the server)
    music: ['none', 'pad', 'piano', 'festive', 'ambient', 'file'].includes(m.music) ? m.music : 'pad',
    ...(m.music === 'file' ? { musicStart: Math.min(3600, Math.max(0, +m.musicStart || 0)), musicVol: Math.min(1, Math.max(0.1, +m.musicVol || 1)) } : {}),
    endCard: shopCardOf(m.endCard), // the shop card at the end (on unless turned off)
    ...(typeof m.lookId === 'string' && /^fx_[A-Za-z0-9_-]{4,30}$/.test(m.lookId) ? { lookId: m.lookId } : {}), // made from a published look (its price)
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

// ── payments, shops and admin ──
const envv = (k, d = '') => (process.env[k] || '').trim() || d;
/** Payments are on once a UPI ID is set (UPI_VPA). Until then HD videos stay free, as before. */
export function payConfig() {
  const vpa = envv('UPI_VPA');
  // Razorpay (automatic: UPI, cards, net banking): on when both keys are set in Vercel; manual UPI stays as a fallback
  const rzpId = envv('RAZORPAY_KEY_ID'), rzpSecret = envv('RAZORPAY_KEY_SECRET');
  const rzp = rzpId && rzpSecret ? { keyId: rzpId, secret: rzpSecret, webhookSecret: envv('RAZORPAY_WEBHOOK_SECRET'), api: envv('RAZORPAY_API_BASE', 'https://api.razorpay.com') } : null;
  return { on: !!vpa || !!rzp, vpa, rzp, payee: envv('UPI_NAME', 'Quick Invite Studio'), prices: { customer: Math.max(0, +envv('PRICE_CUSTOMER', '200') || 0), shop: Math.max(0, +envv('PRICE_SHOP', '50') || 0) } };
}
export function upiLink(order) {
  const c = payConfig();
  return `upi://pay?pa=${encodeURIComponent(c.vpa)}&pn=${encodeURIComponent(c.payee)}&am=${order.price}.00&cu=INR&tn=${encodeURIComponent('HD video ' + order.id.slice(-8))}`;
}

export function hashPassword(p) { const salt = randomBytes(16); return `scrypt$${salt.toString('base64')}$${scryptSync(p, salt, 32).toString('base64')}`; }
export function checkPassword(p, stored) {
  const [, s, h] = String(stored || '').split('$'); if (!s || !h) return false;
  const want = Buffer.from(h, 'base64'); return timingSafeEqual(want, scryptSync(p, Buffer.from(s, 'base64'), want.length));
}
function sessionSecret() {
  const s = envv('SESSION_SECRET');
  if (s.length < 24) throw new HttpError(503, 'Sign-in is not switched on yet (SESSION_SECRET is not set).');
  return s;
}
export function signToken(claims, days = 60) {
  const body = Buffer.from(JSON.stringify({ ...claims, exp: Date.now() + days * 86400_000 })).toString('base64url');
  return `${body}.${createHmac('sha256', sessionSecret()).update(body).digest('base64url')}`;
}
export function readToken(request) {
  const h = request.headers.get('authorization') || '', t = h.startsWith('Bearer ') ? h.slice(7) : '';
  const [body, mac] = t.split('.'); if (!body || !mac || !envv('SESSION_SECRET')) return null;
  if (!safeEqual(createHmac('sha256', sessionSecret()).update(body).digest('base64url'), mac)) return null;
  try { const c = JSON.parse(Buffer.from(body, 'base64url').toString()); return c.exp > Date.now() ? c : null; } catch { return null; }
}
export async function currentShop(request) {
  const t = readToken(request); if (!t || t.role !== 'shop') return null;
  return one('SELECT * FROM studio_shops WHERE id = $1', [t.sub]);
}
export function requireAdmin(request) {
  const t = readToken(request); if (!t || t.role !== 'admin') throw new HttpError(401, 'Admin sign-in required.');
}
/** Slows down password guessing: 5 wrong tries lock that phone (or the admin login) for 15 minutes. */
export async function loginGuard(key) {
  const r = await one('SELECT fails, until FROM studio_logins WHERE key = $1', [key]);
  if (r?.until && new Date(r.until) > new Date()) throw new HttpError(429, 'Too many wrong passwords. Try again in 15 minutes.');
}
export async function loginResult(key, ok) {
  if (ok) { await q('DELETE FROM studio_logins WHERE key = $1', [key]); return; }
  await q(`UPDATE studio_logins SET fails = 0, until = NULL WHERE key = $1 AND until IS NOT NULL AND until < now()`, [key]); // an old lock is over
  await q(`INSERT INTO studio_logins (key, fails) VALUES ($1, 1) ON CONFLICT (key) DO UPDATE SET fails = studio_logins.fails + 1,
    until = CASE WHEN studio_logins.fails + 1 >= 5 THEN now() + interval '15 minutes' ELSE NULL END`, [key]);
}
export const publicShop = (u) => u && ({ id: u.id, phone: u.phone, name: u.name, shop_name: u.shop_name, city: u.city, status: u.status, card: u.card || null, created_at: u.created_at });
export { STR as str, shopCardOf };

/** The data-defined effects (ids "cx_…") an invitation uses, attached to its manifest so the PC draws exactly what was
 *  previewed. Customers' orders get published ones only; Playground renders may use drafts. */
export async function attachEffects(manifest, { drafts = false } = {}) {
  const ids = new Set();
  for (const p of manifest.pages || []) {
    for (const v of [p.fx, p.fxOut, p.fxHold]) if (typeof v === 'string' && v.startsWith('cx_')) ids.add(v);
    for (const e of p.elements || []) for (const v of [e.fx, e.fxOut, e.fxHold]) if (typeof v === 'string' && v.startsWith('cx_')) ids.add(v);
  }
  delete manifest.effects;
  if (!ids.size) return manifest;
  const rows = await q(`SELECT id, recipe FROM fx_effects WHERE id = ANY($1) AND status ${drafts ? "<> 'archived'" : "= 'published'"}`, [[...ids].slice(0, 40)]);
  if (rows.length) manifest.effects = Object.fromEntries(rows.map((r) => [r.id, r.recipe]));
  return manifest;
}

/** Gives each published look that has no number yet the next free one (QIL0001…), oldest first. Numbers stay with their
 *  look for good, even if it is later archived. Two requests at once: the unique index lets only one win; the other
 *  simply finds the numbers already given. */
export async function giveLookCodes() {
  try {
    await q(`UPDATE fx_compositions c SET code = 'QIL' || lpad(s.n::text, 4, '0')
      FROM (SELECT id, (SELECT COALESCE(max(substr(code, 4)::int), 0) FROM fx_compositions WHERE code LIKE 'QIL%')
                     + row_number() OVER (ORDER BY updated_at, id) AS n
              FROM fx_compositions WHERE status = 'published' AND doc ? 'recipe' AND code IS NULL) s
      WHERE c.id = s.id`);
  } catch {}
}
