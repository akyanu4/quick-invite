// Effects Playground API checks (tests/run.mjs section 11), against a dev server with ADMIN_PASSWORD and SESSION_SECRET.
// the same values whatever the key order (Postgres JSONB stores keys in its own order)
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

export async function playgroundFlow(B, page) {
  const res = [], ok = (c, m) => res.push((c ? 'ok   ' : 'FAIL ') + m);
  const call = async (path, body, token) => { const r = await fetch(B + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); return [r.status, await r.json().catch(() => ({}))]; };
  const W = { 'content-type': 'application/json', authorization: 'Bearer test-secret-0123456789abcdef' };
  const worker = async (op, body) => (await fetch(B + '/api/hd-worker?op=' + op, { method: 'POST', headers: W, body: JSON.stringify({ worker: 'pc-test', ...body }) })).json();

  let [s, j] = await call('/api/admin?op=comp-list'); ok(s === 401, 'compositions need the admin sign-in');
  [s, j] = await call('/api/shop?op=signup', { phone: '9555500001', password: 'shoppass1', name: 'X', shop_name: 'Y' });
  [s, j] = await call('/api/admin?op=comp-list', null, j.token); ok(s === 401, 'a shop cannot open the Playground');
  [s, j] = await call('/api/admin?op=login', { password: 'admin-pass-123456' }); const A = j.token;

  const doc1 = { pages: [page], mode: 'reveal' };
  [s, j] = await call('/api/admin?op=comp-save', { name: 'Gold reveal', description: 'Test', doc: doc1 }, A); const id = j.id;
  ok(s === 201 && j.version === 1, 'create a composition (draft, version 1)');
  [s, j] = await call(`/api/admin?op=comp-get&id=${id}`, null, A);
  ok(j.comp && j.comp.status === 'draft' && j.comp.description === 'Test' && same(j.comp.doc.pages[0], page), 'open it again: every setting comes back exactly');
  const page2 = { ...page, particles: [{ kind: 'gold_dust', count: 60 }], dur: 9 };
  [s, j] = await call('/api/admin?op=comp-save', { id, name: 'Gold reveal', version: 1, doc: { pages: [page2], mode: 'reveal' } }, A); ok(j.version === 2, 'save again: version 2');
  [s, j] = await call('/api/admin?op=comp-save', { id, name: 'Stale tab', version: 1, doc: doc1 }, A); ok(s === 409, 'a save from an older copy is refused, not lost');
  [s, j] = await call(`/api/admin?op=comp-versions&id=${id}`, null, A); ok(j.versions.length === 1 && j.versions[0].version === 1, 'version 1 is kept');
  [s, j] = await call('/api/admin?op=comp-restore', { id, version: 1 }, A); ok(j.version === 3, 'restoring version 1 makes version 3; nothing lost');
  [s, j] = await call(`/api/admin?op=comp-versions&id=${id}`, null, A); ok(j.versions.length === 2, 'versions 1 and 2 are both kept');
  [s, j] = await call('/api/admin?op=comp-duplicate', { id }, A); const copy = j.id;
  [s, j] = await call(`/api/admin?op=comp-get&id=${copy}`, null, A); ok(j.comp?.name === 'Gold reveal (copy)' && j.comp.status === 'draft', 'duplicate: a new draft copy');
  [s, j] = await call('/api/admin?op=comp-status', { id, status: 'published' }, A); [s, j] = await call('/api/admin?op=comp-list', null, A);
  ok(j.comps.find((c) => c.id === id)?.status === 'published', 'publish');
  [s, j] = await call('/api/admin?op=comp-delete', { id: copy }, A); ok(s === 400, 'a draft cannot be deleted before it is archived');
  await call('/api/admin?op=comp-status', { id: copy, status: 'archived' }, A); [s, j] = await call('/api/admin?op=comp-delete', { id: copy }, A); ok(j.ok, 'archive, then delete');

  // rendering through the normal queue
  [s, j] = await call('/api/admin?op=comp-render', { id }, A); const job = j; ok(s === 201 && j.id && j.token, 'render: an HD job is queued');
  [s, j] = await call('/api/admin?op=comp-render', { id }, A); ok(s === 409, 'the same version is not queued twice');
  // older paid orders from earlier tests are ahead in the queue (oldest first): finish those first
  let c = await worker('claim', {});
  while (c.job && c.job.id !== job.id) { await worker('complete', { id: c.job.id, video_url: 'https://example.com/x.mp4', seconds: 1 }); c = await worker('claim', {}); }
  ok(c.job?.id === job.id && c.job.manifest.pages.length === 1 && c.job.manifest.mode === 'reveal', 'the worker gets it with the saved composition');
  const c2 = await worker('claim', {}); ok(!c2.job, 'no second worker gets the same job');
  await worker('fail', { id: job.id, error: 'Chrome crashed', retry: true });
  [s, j] = await call(`/api/admin?op=comp-renders&id=${id}`, null, A); ok(j.renders[0].status === 'PENDING' && j.renders[0].fail_log.length === 1 && j.renders[0].fail_log[0].error === 'Chrome crashed', 'a failure is recorded and the job is retried');
  c = await worker('claim', {}); ok(c.job?.id === job.id && c.job.attempt === 2, 'second attempt');
  await worker('complete', { id: job.id, video_url: 'https://res.cloudinary.com/x/video/upload/v1/test.mp4', seconds: 12.5 });
  [s, j] = await call(`/api/admin?op=comp-renders&id=${id}`, null, A); ok(j.renders[0].status === 'COMPLETED' && j.renders[0].comp_version === 3, 'finished: the render shows the video and which version it was made from');
  [s, j] = await call(`/api/hd-status?id=${job.id}&t=${job.token}`); ok(j.status === 'COMPLETED' && j.video_url, 'the render status is readable with its key');
  [s, j] = await call('/api/admin?op=summary', null, A); ok(j.orders.some((o) => o.id === job.id && o.source === 'playground' && o.price === 0), 'it shows in the admin orders as a Playground render, free');

  // M5: recipes and published cinematic looks
  const recipe = { kind: 'story', v: 1, event: 'wedding', look: 'modern', short: true, seconds: 58, story: 'qs_mi_story_marble', name: 'Marble Inlay Story', treatment: null, particles: ['champagne'], atmos: ['haze'], cams: ['push_in', 'drift', 'rise'], transitions: ['soft_fade', 'mask_reveal'], intensity: 1 };
  [s, j] = await call('/api/admin?op=comp-save', { name: 'Marble look', doc: { pages: [page, page], mode: 'story', recipe } }, A); const lid = j.id;
  [s, j] = await call('/api/admin?op=comp-list', null, A); const row = j.comps.find((c) => c.id === lid);
  ok(row?.has_recipe === true && row.recipe_kind === 'story' && j.comps.find((c) => c.id === id)?.has_recipe === false, 'a generated composition keeps its recipe; a hand-made one has none');
  [s, j] = await call('/api/looks'); ok(s === 200 && !j.looks.some((l) => l.id === lid || l.id === id), 'customers see no drafts, and no published composition without a recipe');
  await call('/api/admin?op=comp-status', { id: lid, status: 'published' }, A);
  [s, j] = await call('/api/looks'); const pub = j.looks.find((l) => l.id === lid);
  ok(pub && pub.kind === 'story' && pub.event === 'wedding' && pub.scenes === 2 && pub.seconds === 58 && !('doc' in pub), 'published: the look is listed for customers (name, kind, scenes, length)');
  [s, j] = await call(`/api/looks?id=${lid}`); ok(s === 200 && same(j.look.recipe, recipe) && j.look.doc.pages.length === 2 && !('recipe' in j.look.doc), 'one look: its recipe and sample pages');
  [s, j] = await call('/api/admin?op=comp-save', { id: lid, name: 'Marble look', version: 1, doc: { pages: [page], mode: 'story' } }, A);
  [s, j] = await call(`/api/admin?op=comp-get&id=${lid}`, null, A); ok(same(j.comp.doc.recipe, recipe) && j.comp.doc.pages.length === 1, 'a save from the editor keeps the recipe');
  [s, j] = await call('/api/admin?op=comp-save', { name: 'Bad recipe', doc: { pages: [page], recipe: 'x'.repeat(10) } }, A);
  [s, j] = await call(`/api/admin?op=comp-get&id=${j.id}`, null, A); ok(!('recipe' in j.comp.doc), 'a recipe must be an object');
  await call('/api/admin?op=comp-status', { id: lid, status: 'archived' }, A);
  [s, j] = await call(`/api/looks?id=${lid}`); const [, j2] = await call('/api/looks');
  ok(s === 404 && !j2.looks.some((l) => l.id === lid), 'archived: gone from the customer gallery');
  return res;
}
