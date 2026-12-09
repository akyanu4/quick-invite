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
  { // look numbers: given on publishing, one each, never changed by a later save, archive or re-publish
    const code1 = j.look.code;
    [, j] = await call('/api/admin?op=comp-save', { name: 'Second look', doc: { pages: [page], mode: 'story', recipe } }, A); const lid2 = j.id;
    await call('/api/admin?op=comp-status', { id: lid2, status: 'published' }, A);
    const [, a] = await call(`/api/looks?id=${lid2}`); const code2 = a.look.code;
    await call('/api/admin?op=comp-status', { id: lid2, status: 'archived' }, A); await call('/api/admin?op=comp-status', { id: lid2, status: 'published' }, A);
    const [, b] = await call(`/api/looks?id=${lid2}`); const [, all] = await call('/api/looks');
    ok(/^QIL\d{4}$/.test(code1 || '') && /^QIL\d{4}$/.test(code2 || '') && code1 !== code2 && +code2.slice(3) === +code1.slice(3) + 1 && b.look.code === code2 && all.looks.find((l) => l.id === lid)?.code === code1,
      `published looks are numbered (${code1}, ${code2}): one each, the next free one, kept through archive and re-publish`);
    await call('/api/admin?op=comp-status', { id: lid2, status: 'archived' }, A);
  }
  [s, j] = await call('/api/admin?op=comp-save', { id: lid, name: 'Marble look', version: 1, doc: { pages: [page], mode: 'story' } }, A);
  [s, j] = await call(`/api/admin?op=comp-get&id=${lid}`, null, A); ok(same(j.comp.doc.recipe, recipe) && j.comp.doc.pages.length === 1, 'a save from the editor keeps the recipe');
  [s, j] = await call('/api/admin?op=comp-save', { name: 'Bad recipe', doc: { pages: [page], recipe: 'x'.repeat(10) } }, A);
  [s, j] = await call(`/api/admin?op=comp-get&id=${j.id}`, null, A); ok(!('recipe' in j.comp.doc), 'a recipe must be an object');
  await call('/api/admin?op=comp-status', { id: lid, status: 'archived' }, A);
  [s, j] = await call(`/api/looks?id=${lid}`); const [, j2] = await call('/api/looks');
  ok(s === 404 && !j2.looks.some((l) => l.id === lid), 'archived: gone from the customer gallery');

  // M4: data-defined effects
  const claim = async () => (await worker('claim', {})).job || null, done = async (jb) => { if (jb) await worker('complete', { id: jb.id, video_url: 'https://example.com/x.mp4', seconds: 1 }); };
  const good = { name: 'Rise by letter', unit: 'char', overlap: 0.3, dur: { base: 0.8, per: 0.04, max: 2.6 }, tracks: [{ prop: 'opacity', from: 0, to: 1 }, { prop: 'y', from: 30, to: 0, ease: 'back' }] };
  [s, j] = await call('/api/admin?op=fx-save', { recipe: { ...good, tracks: [{ prop: 'y', from: 0, to: 40 }] } }, A); ok(s === 400 && /in place/.test(j.error), 'an effect that leaves the words out of place is refused, with the reason');
  [s, j] = await call('/api/admin?op=fx-save', { recipe: { ...good, tracks: [{ prop: 'glow', from: 20, to: 0 }, { prop: 'opacity', from: 0, to: 1 }] } }, A); ok(s === 400 && /whole lines/.test(j.error), 'glow by letter is refused (whole lines only)');
  [s, j] = await call('/api/admin?op=fx-save', { recipe: { ...good, tracks: [{ prop: 'warp', from: 0, to: 1 }] } }, A); ok(s === 400 && /unknown property/i.test(j.error), 'an unknown property is refused');
  [s, j] = await call('/api/admin?op=fx-save', { recipe: good }, A); const fxid = j.id;
  ok(s === 200 && /^cx_/.test(fxid) && j.recipe.order === 'forward' && j.recipe.tracks[1].ease === 'back', 'a good effect is saved as a draft');
  [s, j] = await call('/api/looks?effects=1'); ok(!j.effects.some((e) => e.id === fxid), 'customers do not get draft effects');
  const usesFx = { ...page, elements: page.elements.map((e, i) => (i === 0 ? { ...e, fx: fxid } : e)) };
  [s, j] = await call('/api/admin?op=comp-save', { name: 'Uses fx', doc: { pages: [usesFx] } }, A); const fxc = j.id;
  [s, j] = await call('/api/admin?op=comp-render', { id: fxc }, A); let job2 = null; for (let i = 0; i < 6 && !job2?.manifest?.effects; i++) { job2 = await claim(); if (job2 && !job2.manifest?.effects) await done(job2); }
  ok(job2?.manifest?.effects?.[fxid]?.name === 'Rise by letter', 'a Playground render carries the draft effect it uses');
  await done(job2);
  [s, j] = await call('/api/admin?op=fx-status', { id: fxid, status: 'published' }, A);
  [s, j] = await call('/api/looks?effects=1'); ok(j.effects.some((e) => e.id === fxid && e.recipe.unit === 'char'), 'published: every page loads it');
  [s, j] = await call('/api/hd-order', { name: 'Fx', phone: '9876544444', manifest: { pages: [usesFx], mode: 'reveal', effects: { [fxid]: { name: 'tampered', unit: 'line', tracks: [] } } } });
  if (j.pay_status !== 'paid') await call('/api/admin?op=payment', { id: j.id, approve: true }, A);
  let job3 = null; for (let i = 0; i < 6 && job3?.id !== j.id; i++) { job3 = await claim(); if (job3 && job3.id !== j.id) await done(job3); }
  ok(job3?.manifest?.effects?.[fxid]?.name === 'Rise by letter', 'a customer order carries the published recipe, never one sent by the browser');
  await done(job3);
  // exits, while-on-screen loops and presets (item 7)
  [s, j] = await call('/api/admin?op=fx-save', { recipe: { name: 'Lift away', kind: 'exit', unit: 'word', tracks: [{ prop: 'y', from: 0, to: -20 }] } }, A); ok(s === 400 && /gone/.test(j.error), 'an exit that leaves the words on screen is refused');
  [s, j] = await call('/api/admin?op=fx-save', { recipe: { name: 'Lift away', kind: 'exit', unit: 'word', tracks: [{ prop: 'opacity', from: 1, to: 0 }, { prop: 'y', from: 0, to: -20 }] } }, A); const exid = j.id; ok(s === 200 && j.recipe.kind === 'exit', 'a good exit is saved');
  [s, j] = await call('/api/admin?op=fx-save', { recipe: { name: 'Wobble', kind: 'hold', tracks: [{ prop: 'y', from: 0, to: -30 }] } }, A); ok(s === 400 && /easy to read/.test(j.error), 'a loop that moves the words too far is refused');
  [s, j] = await call('/api/admin?op=fx-save', { recipe: { name: 'Bob', kind: 'hold', period: 3, tracks: [{ prop: 'y', from: 0, to: -4, ease: 'easeInOut' }] } }, A); const hoid = j.id; ok(s === 200 && j.recipe.period === 3, 'a gentle loop is saved');
  [s, j] = await call('/api/admin?op=fx-save', { recipe: { name: 'My gold', kind: 'preset', parts: [['gold_dust', 50]], atmos: [['rays', 0.7]], camera: 'drift', transition: 'premium_fade' } }, A); ok(s === 200 && j.recipe.kind === 'preset' && j.recipe.parts[0][1] === 50, 'a page look is saved as a preset');
  const usesEx = { ...page, fxOut: exid, elements: page.elements.map((e, i) => (i === 0 ? { ...e, fxHold: hoid } : e)) };
  [s, j] = await call('/api/admin?op=comp-save', { name: 'Uses exit', doc: { pages: [usesEx, page] } }, A);
  [s, j] = await call('/api/admin?op=comp-render', { id: j.id }, A); let job4 = null; for (let i = 0; i < 6 && !job4?.manifest?.effects?.[exid]; i++) { job4 = await claim(); if (job4 && !job4.manifest?.effects?.[exid]) await done(job4); }
  ok(job4?.manifest?.effects?.[exid]?.kind === 'exit' && job4.manifest.effects[hoid]?.kind === 'hold', 'a render carries the exit and the loop its pages use');
  await done(job4);
  // premium looks: their own customer price
  [s, j] = await call('/api/admin?op=comp-save', { name: 'Premium look', doc: { pages: [page], mode: 'reveal', recipe: { kind: 'card', v: 1, event: 'wedding' } } }, A); const pl = j.id;
  await call('/api/admin?op=comp-status', { id: pl, status: 'published' }, A);
  [s, j] = await call('/api/admin?op=comp-price', { id: pl, price: 20000 }, A); ok(s === 400, 'a price above ₹10,000 is refused');
  [s, j] = await call('/api/admin?op=comp-price', { id: pl, price: 349 }, A); ok(j.price === 349, 'the admin sets ₹349 for a look');
  [s, j] = await call('/api/looks'); const pv = j.looks.find((l) => l.id === pl); ok(pv?.price === 349 && pv.premium === true && j.standard === 200, 'customers see ₹349 on that look (standard ₹200)');
  [s, j] = await call(`/api/looks?id=${pl}`); ok(j.look.price === 349, '…and in its window');
  [s, j] = await call('/api/hd-order', { name: 'Look', phone: '9876555555', manifest: { pages: [page], mode: 'reveal', lookId: pl } }); ok(j.price === 349, `an order made from the look costs ₹${j.price}`);
  [s, j] = await call('/api/hd-order', { name: 'Plain', phone: '9876566666', manifest: { pages: [page], mode: 'reveal', pace: 1.2 } }); ok(j.price === 200, 'an order without a look costs the standard ₹200');
  [s, j] = await call('/api/hd-order', { name: 'Fake', phone: '9876577777', manifest: { pages: [page], mode: 'reveal', pace: 1.3, lookId: 'fx_doesnotexist' } }); ok(j.price === 200, 'an unknown or unpublished look gives the standard price');
  await call('/api/admin?op=comp-price', { id: pl, price: null }, A); [s, j] = await call('/api/looks'); ok(j.looks.find((l) => l.id === pl)?.price === 200, 'cleared: back to the standard price');
  return res;
}
