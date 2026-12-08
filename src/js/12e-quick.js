// ───────────────────────────── quick video: design → card photo → checked → HD ─────────────────────────────
// For animated designs: pick the design, upload the printed card, the words are read and placed on every page,
// every page is checked (layout, then the rendered frames) and fixed where it can be. Pages that still need a
// person are listed with a button that opens them; when nothing is left, one button sends the HD video.

const Q = { tid: null, ev: 'wedding', running: false };

/** Starts the quick video for an animated design. */
function quickVideo(tid, ev = 'wedding') {
  Q.tid = tid; Q.ev = ev;
  openCardReader('quick');
}

/** Checks every page of the open project and fixes what it can, then shows what's left. */
async function quickCheck() {
  if (Q.running) return;
  Q.running = true;
  const body = $('#m-quick-body');
  const say = (t) => { body.innerHTML = `<div class="quick-busy"><div class="spinner"></div><p>${esc(t)}</p></div>`; };
  openModal('m-quick');
  try {
    say('Placing your text on every page…');
    for (const p of S.pages) { tidyStoryPage(p); try { autoFix(p, 3); } catch {} layoutScene(p); resolveColors(p); }
    say('Loading the backgrounds…');
    await Promise.all(S.pages.map((p) => loadSceneImages(p)));
    for (const p of S.pages) await prepareMedia(p);
    await Promise.all(S.pages.flatMap((p) => Object.values(p.media || {}).filter((m) => m.kind === 'video').map((m) => captureFrames(m.src, frameKey(m), m.from ?? null, m.until ?? null))));
    { const split = splitFullPages(S.pages); if (split.length !== S.pages.length) { S.pages = split; S.page = 0; S.scene = split[0]; renderPagesBar(); } }
    say('Looking at every page of the video…');
    const build = () => withEndCard(buildProjectPlan(S.pages, 'story', 1), true);
    const r = await inspectAndFix(build);
    const check = checkPlan(r.plan);
    // what is left, per page
    const pages = S.pages.map((p, i) => ({ i, p, problems: [], fixed: r.fixed.includes(p) }));
    check.scenes.forEach((s) => { const pg = pages.find((x) => x.p === s.page); if (pg) pg.problems.push(...s.critical); });
    r.seen.filter((x) => x.level === 'critical').forEach((x) => { const pg = pages.find((y) => y.p === x.pageRef); if (pg) pg.problems.push(`“${x.text}” can't be read well on the picture.`); });
    S.dirty = true; refresh();
    quickResults(pages, r.plan);
  } catch (e) {
    body.innerHTML = `<p class="gate bad">The check could not finish: ${esc(e.message)}</p>`;
  } finally { Q.running = false; }
}

function quickResults(pages, plan) {
  let thumbPlan = null; try { thumbPlan = buildProjectPlan(S.pages, 'story', 1); } catch {} // the finished pages, for the thumbnails
  const body = $('#m-quick-body');
  const left = pages.filter((x) => x.problems.length);
  const fixed = pages.filter((x) => x.fixed && !x.problems.length);
  body.innerHTML = '';
  body.appendChild(h(left.length
    ? `<p class="gate bad">${left.length === 1 ? 'One page needs' : `${left.length} pages need`} your review before the video can be made.</p>`
    : `<p class="gate">${icon('check', 18)} Every page is ready${fixed.length ? ` (${fixed.length === 1 ? 'one page' : `${fixed.length} pages`} got a soft panel behind the words so they read clearly)` : ''}. ${Math.round(plan.total)} seconds with your shop card at the end.</p>`));
  const grid = h(`<div class="quick-grid"></div>`);
  for (const x of pages) {
    const cell = h(`<div class="quick-page ${x.problems.length ? 'bad' : ''}"><canvas></canvas><span>${x.problems.length ? icon('alert', 14) : icon('check', 14)} Page ${x.i + 1}</span></div>`);
    const cv = $('canvas', cell); const { W, H } = FORMATS[x.p.format]; const k = 96 / W; cv.width = 96; cv.height = Math.round(H * k);
    // the moment this page's words are all on screen (a still drawing would leave out words that animate in)
    const sc = thumbPlan?.scenes.find((s) => s.page === x.p);
    const thumb = () => { try { if (sc) drawFrame(cv.getContext('2d'), thumbPlan, Math.min(sc.start + sc.dur - 0.8, sc.start + sc.lastIn + 0.4), k); else paint(cv.getContext('2d'), x.p, { scale: k }); } catch {} };
    thumb(); [300, 800, 1600].forEach((ms) => setTimeout(() => cv.isConnected && thumb(), ms)); // again once backgrounds settle
    if (x.problems.length) {
      cell.title = x.problems.join('\n');
      cell.onclick = () => { closeModal('m-quick'); switchPage(x.i); setTab('check'); toast(`Page ${x.i + 1}: ${x.problems[0]}`); };
    } else cell.onclick = () => { closeModal('m-quick'); switchPage(x.i); };
    grid.appendChild(cell);
  }
  body.appendChild(grid);
  if (left.length) {
    const list = h(`<div class="quick-list"></div>`);
    for (const x of left) {
      const row = h(`<div class="issue critical">${icon('alert', 16)}<span><b>Page ${x.i + 1}</b>: ${esc(x.problems[0])}${x.problems.length > 1 ? ` (+${x.problems.length - 1} more)` : ''}<br><button class="btn ghost sm" style="margin-top:6px">Open page ${x.i + 1}</button></span></div>`);
      $('button', row).onclick = () => { closeModal('m-quick'); switchPage(x.i); setTab('check'); };
      list.appendChild(row);
    }
    body.appendChild(list);
    body.appendChild(h(`<p class="note">Change the wording, move a line or use the Text size slider, then press <b>Check & make video</b> again.</p>`));
  }
  const acts = h(`<div class="quick-acts"><button class="btn ghost" data-q="watch">${icon('play', 16)}Watch the video</button><button class="btn primary" data-q="hd" ${left.length ? 'disabled' : ''}>${icon('crown', 16)}Generate HD video</button></div>`);
  $('[data-q=watch]', acts).onclick = () => { closeModal('m-quick'); openVideo(); };
  $('[data-q=hd]', acts).onclick = () => { closeModal('m-quick'); openVideo(); setTimeout(() => { hdForm($('#v-hd-box')); $('#v-hd-box').scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 400); };
  body.appendChild(acts);
}
