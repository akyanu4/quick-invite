// POST /api/problems { where, message, detail } — an error on a customer's phone, for the admin's Problems tab.
// At most 30 reports an hour from one connection; the page itself sends at most a few per visit.
import { HttpError, clientIp, fail, json, logProblem, one, q, readJson, sha256 } from './_lib/hd.js';

export async function POST(request) {
  try {
    const x = await readJson(request, 8000);
    const ip = sha256('qi-problem|' + clientIp(request)).slice(0, 32);
    const r = await one(`SELECT count(*)::int AS n FROM studio_problem_posts WHERE ip = $1 AND at > now() - interval '1 hour'`, [ip]);
    if (r.n >= 30) return json({ ok: true, ignored: true });
    await q('INSERT INTO studio_problem_posts (ip) VALUES ($1)', [ip]);
    if (Math.random() < 0.05) await q(`DELETE FROM studio_problem_posts WHERE at < now() - interval '1 day'`);
    if (typeof x.message !== 'string' || !x.message.trim()) throw new HttpError(400, 'Nothing to report.');
    await logProblem('page', String(x.where || ''), x.message, String(x.detail || ''));
    return json({ ok: true });
  } catch (e) { return fail(e); }
}
