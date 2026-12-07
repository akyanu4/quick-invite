// ───────────────────────────── pages ─────────────────────────────
// An invitation can have several pages. Each page is a full scene (own text, background,
// animation, decorations); all pages share the card size. A video plays the pages in order.

const projectState = () => ({ pages: S.pages, page: S.page });
const PAGE_LENGTHS = [['', 'Auto'], ['4', '4 s'], ['6', '6 s'], ['8', '8 s'], ['10', '10 s'], ['14', '14 s']];

function switchPage(i) {
  if (i === S.page || !S.pages[i]) return;
  S.page = i; S.scene = S.pages[i]; S.sel = null; layersReset();
  fitStage(); renderTab(); renderPagesBar();
}

function addPage() {
  const cur = S.scene;
  const p = clone(clean(cur));
  p.id = uid('p'); p.dur = null;
  p.elements.forEach((e) => (e.id = uid(e.type[0])));
  S.pages.splice(S.page + 1, 0, p);
  S.page += 1; S.scene = p; S.sel = null;
  fitStage(); refresh(); renderTab(); renderPagesBar(); // stay on the tool tab the person is using
  toast(`Page ${S.page + 1} added as a copy. Change its text and background.`);
}

function deletePage() {
  if (S.pages.length < 2) return;
  confirmBox(`Delete page ${S.page + 1}? Undo brings it back.`, 'Delete page', () => {
    const id0 = S.pages[0].id;
    S.pages.splice(S.page, 1);
    S.pages[0].id = id0; // the first page's id is the project's id, so it stays the same
    S.page = Math.min(S.page, S.pages.length - 1); S.scene = S.pages[S.page]; S.sel = null;
    fitStage(); refresh(); renderTab(); renderPagesBar();
  });
}

function movePage(d) {
  const i = S.page, j = i + d;
  if (j < 0 || j >= S.pages.length) return;
  // the project id travels with position 0
  const id0 = S.pages[0].id;
  [S.pages[i], S.pages[j]] = [S.pages[j], S.pages[i]];
  if (S.pages[0].id !== id0) { const other = S.pages.find((p) => p.id === id0); const t = S.pages[0].id; S.pages[0].id = id0; other.id = t; }
  S.page = j; S.scene = S.pages[j];
  refresh(); renderPagesBar();
}

const pageThumbs = new Map();
function renderPagesBar() {
  const bar = $('#pages-bar'); if (!bar || !S.scene) return;
  const multi = S.pages.length > 1;
  bar.innerHTML = '';
  const strip = document.createElement('div'); strip.className = 'pstrip scroll';
  S.pages.forEach((pg, i) => {
    const b = document.createElement('button');
    b.className = 'pthumb' + (i === S.page ? ' on' : '');
    b.setAttribute('aria-label', `Page ${i + 1}`); b.setAttribute('aria-current', i === S.page);
    const cv = document.createElement('canvas'); b.appendChild(cv);
    const n = document.createElement('span'); n.textContent = i + 1; b.appendChild(n);
    try { layoutScene(pg); resolveColors(pg); const { W, H } = FORMATS[pg.format]; const k = 120 / W; cv.width = 120; cv.height = Math.round(H * k); renderScene(cv.getContext('2d'), pg, { scale: k }); } catch {}
    b.onclick = () => switchPage(i);
    strip.appendChild(b);
  });
  const add = document.createElement('button'); add.className = 'padd'; add.innerHTML = icon('plus', 20) + '<span>Add page</span>'; add.setAttribute('aria-label', 'Add a page');
  add.title = 'Add another page: each page can have its own text and animation';
  add.onclick = addPage; strip.appendChild(add);
  bar.appendChild(strip);
  if (!multi) {
    const hint = document.createElement('span'); hint.className = 'phint';
    hint.textContent = 'Add pages for a multi-page video, each with its own text and animation';
    bar.appendChild(hint);
  }
  if (multi) {
    const tools = document.createElement('div'); tools.className = 'ptools';
    tools.innerHTML = `<b>Page ${S.page + 1} of ${S.pages.length}</b>
      <label>Length <select aria-label="Page length in the video">${PAGE_LENGTHS.map(([v, l]) => `<option value="${v}" ${String(S.scene.dur || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <button class="icon-btn" data-p="left" aria-label="Move page earlier" ${S.page === 0 ? 'disabled' : ''}>${icon('back', 18)}</button>
      <button class="icon-btn" data-p="right" aria-label="Move page later" style="transform:scaleX(-1)" ${S.page === S.pages.length - 1 ? 'disabled' : ''}>${icon('back', 18)}</button>
      <button class="icon-btn" data-p="del" aria-label="Delete page">${icon('trash', 18)}</button>`;
    $('select', tools).onchange = (e) => { S.scene.dur = e.target.value ? +e.target.value : null; refresh({ keepTab: true }); };
    $('[data-p=left]', tools).onclick = () => movePage(-1);
    $('[data-p=right]', tools).onclick = () => movePage(1);
    $('[data-p=del]', tools).onclick = deletePage;
    bar.appendChild(tools);
  }
}

/**
 * Moves the details (date, time, venue, address, note) of an overfull page onto a new page right after it,
 * with the same background. If the page has no details, the second half of its lines moves instead.
 */
function splitToNewPage(scene) {
  const i = S.pages.indexOf(scene);
  if (i < 0) return false;
  const vis = scene.elements.map((e, k) => [e, k]).filter(([e]) => e.type === 'text' && !e.hidden && e.text.trim());
  if (vis.length < 2) return false;
  const later = new Set(['date', 'time', 'venue', 'address', 'note']);
  let move = vis.filter(([e]) => later.has(e.role)).map(([, k]) => k);
  if (!move.length || move.length === vis.length) move = vis.slice(Math.ceil(vis.length / 2)).map(([, k]) => k);
  const moving = new Set(move);
  const p2 = clone(clean(scene)); p2.id = uid('p'); p2.dur = null;
  p2.elements.forEach((e, k) => {
    e.id = uid(e.type[0]);
    if (e.type === 'text') e.hidden = e.hidden || !moving.has(k);
    if (e.type === 'photo' || (e.type === 'decor' && e.inFlow)) e.hidden = true;
  });
  const lastKept = Math.max(...vis.filter(([, k]) => !moving.has(k)).map(([, k]) => k));
  scene.elements.forEach((e, k) => {
    if (moving.has(k)) e.hidden = true;
    if (e.type === 'decor' && e.inFlow && k > lastKept) e.hidden = true; // no divider left dangling at the end
  });
  S.pages.splice(i + 1, 0, p2);
  try { autoFix(p2, 3); } catch {}
  setTimeout(() => { renderPagesBar(); toast(`Moved the details to a new page ${i + 2}. Both pages play in the video.`); }, 0);
  return true;
}
