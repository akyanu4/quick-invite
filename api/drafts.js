// Drafts kept on the server so a customer can carry on from another phone ("Continue on another phone").
// Only drafts the customer chose to send are kept. Whoever has the link (id + key) can open and change the draft;
// the key itself is never stored, only its hash. Drafts nobody has touched for DRAFT_KEEP_DAYS (90) are deleted.
//
// POST ?op=save   { id?, key?, title, pages }  → { id, key, saved }   (no id: a new draft and a new key)
// GET  ?op=load&id=…&key=…                     → { title, pages, saved }
// POST ?op=delete { id, key }                  → { ok }

import { HttpError, LIMITS, clientIp, fail, json, one, q, randomId, readJson, sha256 } from './_lib/hd.js';
import { randomBytes } from 'node:crypto';

const KEEP_DAYS = () => Math.max(7, +(process.env.DRAFT_KEEP_DAYS || 90));
const SAVES_PER_HOUR = 240; // per connection: an editor saves at most every few seconds while someone types

const idOk = (v) => typeof v === 'string' && /^dr_[A-Za-z0-9_-]{8,20}$/.test(v);
const keyOk = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{20,64}$/.test(v);

async function find(id, key) {
  if (!idOk(id) || !keyOk(key)) throw new HttpError(404, 'This draft link is not valid.');
  const d = await one('SELECT * FROM studio_drafts WHERE id = $1', [id]);
  if (!d || d.key_hash !== sha256(key)) throw new HttpError(404, 'This draft was not found. It may have been deleted, or kept longer than ' + KEEP_DAYS() + ' days without changes.');
  return d;
}

function checkPages(pages) {
  if (!Array.isArray(pages) || !pages.length) throw new HttpError(400, 'The draft is empty.');
  if (pages.length > LIMITS.pages) throw new HttpError(400, `A draft can have at most ${LIMITS.pages} pages.`);
  for (const p of pages) {
    if (!p || typeof p !== 'object' || Array.isArray(p) || !Array.isArray(p.elements)) throw new HttpError(400, 'The draft is not valid.');
    if (p.elements.length > LIMITS.elementsPerPage) throw new HttpError(400, 'A page has too many items.');
  }
}

export async function GET(request) {
  try {
    const u = new URL(request.url);
    const d = await find(u.searchParams.get('id'), u.searchParams.get('key'));
    await q('UPDATE studio_drafts SET opened_at = now() WHERE id = $1', [d.id]);
    return json({ id: d.id, title: d.title, pages: d.pages, saved: d.updated_at });
  } catch (e) { return fail(e); }
}

export async function POST(request) {
  try {
    const op = new URL(request.url).searchParams.get('op') || 'save';
    const x = await readJson(request, LIMITS.bodyBytes);
    if (op === 'delete') { const d = await find(x.id, x.key); await q('DELETE FROM studio_drafts WHERE id = $1', [d.id]); return json({ ok: true }); }
    if (op !== 'save') throw new HttpError(400, 'Unknown request.');
    checkPages(x.pages);
    const ip = sha256('qi-draft|' + clientIp(request)).slice(0, 32);
    const recent = await one(`SELECT count(*)::int AS n FROM studio_draft_saves WHERE ip = $1 AND at > now() - interval '1 hour'`, [ip]);
    if (recent.n >= SAVES_PER_HOUR) throw new HttpError(429, 'Too many saves from here. Please wait a little.');
    await q('INSERT INTO studio_draft_saves (ip) VALUES ($1)', [ip]);
    const title = String(x.title || 'My invitation').slice(0, 80), body = JSON.stringify(x.pages);
    let id = x.id, key = x.key;
    if (id || key) {
      await find(id, key);
      await q('UPDATE studio_drafts SET title = $2, pages = $3::jsonb, bytes = $4, updated_at = now() WHERE id = $1', [id, title, body, body.length]);
    } else {
      id = randomId('dr', 9); key = randomBytes(24).toString('base64url');
      await q('INSERT INTO studio_drafts (id, key_hash, title, pages, bytes) VALUES ($1, $2, $3, $4::jsonb, $5)', [id, sha256(key), title, body, body.length]);
    }
    // now and then: forget drafts nobody has touched for the keeping time, and old save counts
    if (Math.random() < 0.05) {
      await q(`DELETE FROM studio_drafts WHERE greatest(updated_at, coalesce(opened_at, updated_at)) < now() - make_interval(days => $1)`, [KEEP_DAYS()]);
      await q(`DELETE FROM studio_draft_saves WHERE at < now() - interval '1 day'`);
    }
    return json({ id, key, saved: new Date().toISOString(), keepDays: KEEP_DAYS() });
  } catch (e) { return fail(e); }
}
