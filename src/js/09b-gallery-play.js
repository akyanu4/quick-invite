// ───────────────────────────── animated designs play inside their gallery card ─────────────────────────────
// Tap (or hover with a mouse) an animated design's picture and the whole story plays right there, through the same
// video code as the HD video, with its sample wording. One card plays at a time; tap again to stop.

const GP = { card: null, raf: 0, hoverT: 0 };

function galleryStop() {
  cancelAnimationFrame(GP.raf);
  if (GP.card) { GP.card.classList.remove('playing', 'loading'); GP.card = null; }
  try { nudgeVideos(new Map()); } catch {}
  for (const [key, v] of MEDIA.videos) if (!v.paused && !key.includes('|')) v.pause();
}

async function galleryPlay(card, tid) {
  if (GP.card === card) { galleryStop(); return; }
  galleryStop();
  GP.card = card; card.classList.add('playing', 'loading');
  const cv = $('canvas', card);
  try {
    await STORIES.ready;
    const pages = storyPages(tid);
    await Promise.all(pages.map((p) => loadSceneImages(p)));
    for (const p of pages) { await prepareMedia(p); layoutScene(p); resolveColors(p); }
    if (GP.card !== card) return; // another card was tapped meanwhile
    const plan = buildProjectPlan(pages, 'reveal', 1);
    const { W, H } = FORMATS.story;
    const k = Math.min(1, (cv.getBoundingClientRect().width * (window.devicePixelRatio || 1) * 1.2) / W) || 0.25;
    cv.width = Math.round(W * k); cv.height = Math.round(H * k);
    card.classList.remove('loading');
    const t0 = performance.now(), ctx = cv.getContext('2d');
    const step = () => {
      if (GP.card !== card || !cv.isConnected) { if (GP.card === card) galleryStop(); return; }
      const T = ((performance.now() - t0) / 1000) % Math.max(1, plan.total);
      try { nudgeVideos(videoTargets(plan, T)); drawFrame(ctx, plan, T, k); } catch {}
      GP.raf = requestAnimationFrame(step);
    };
    step();
  } catch (e) {
    galleryStop(); toast(`This preview could not play: ${e.message}`);
  }
}

/** Wires an animated design's card: tap to play or stop, hover to play with a mouse. */
function galleryPlayable(el, tid) {
  const pic = $('.pic', el);
  pic.classList.add('can-play');
  pic.insertAdjacentHTML('beforeend', `<span class="play-badge" aria-hidden="true">${icon('play', 22)}</span><span class="play-wait"><span class="spinner"></span></span>`);
  pic.setAttribute('aria-label', 'Play this animated design');
  pic.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') GP.hoverT = setTimeout(() => { if (GP.card !== pic) galleryPlay(pic, tid); }, 350); });
  pic.addEventListener('pointerleave', (e) => { clearTimeout(GP.hoverT); if (e.pointerType === 'mouse' && GP.card === pic) galleryStop(); });
  return () => { clearTimeout(GP.hoverT); galleryPlay(pic, tid); };
}
