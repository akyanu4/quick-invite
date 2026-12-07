// GET /api/looks          → { looks: [{ id, name, thumb, kind, event, look, scenes, seconds }] }  the published cinematic looks
// GET /api/looks?effects=1 → { effects: [{ id, recipe }] }  published data-defined text effects
// GET /api/looks?id=…     → { look: { id, name, recipe, doc } }  one look: its recipe (rebuilt with the customer's details)
//                           and its sample pages (the moving preview)
// Only compositions the admin published that carry a generator recipe; drafts and archived ones are never shown.

import { HttpError, fail, json, one, q } from './_lib/hd.js';

const cache = (data) => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=60, s-maxage=60' } });

export async function GET(request) {
  try {
    if (new URL(request.url).searchParams.get('effects')) // published text effects (data-defined), loaded by every page at start
      return cache({ effects: await q(`SELECT id, recipe FROM fx_effects WHERE status = 'published' ORDER BY name LIMIT 300`) });
    const id = (new URL(request.url).searchParams.get('id') || '').slice(0, 40);
    if (id) {
      const c = await one(`SELECT id, name, doc FROM fx_compositions WHERE id = $1 AND status = 'published' AND doc ? 'recipe'`, [id]);
      if (!c) throw new HttpError(404, 'This look is not available.');
      const { recipe, ...doc } = c.doc;
      return cache({ look: { id: c.id, name: c.name, recipe, doc } });
    }
    const rows = await q(`SELECT id, name, thumb, doc->'recipe'->>'kind' AS kind, doc->'recipe'->>'event' AS event, doc->'recipe'->>'look' AS look,
        jsonb_array_length(doc->'pages') AS scenes, doc->'recipe'->>'seconds' AS seconds
      FROM fx_compositions WHERE status = 'published' AND doc ? 'recipe' ORDER BY updated_at DESC LIMIT 200`);
    return cache({ looks: rows.map((r) => ({ ...r, seconds: r.seconds ? Math.round(+r.seconds) : null })) });
  } catch (e) { return fail(e); }
}
