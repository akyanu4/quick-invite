// ───────────────────────────── render mode (HD video on the rendering PC) ─────────────────────────────
// Opened as index.html?render=1 by the render worker (headless Chrome). It draws the SAME plan with the SAME
// drawFrame as the editor preview, but one frame at a time on a fixed clock instead of recording in real time:
//   • fonts come from media/fonts (local OFL copies), never from Google Fonts
//   • every video background/decoration is paused and seeked to the exact frame time before drawing
//   • music is rendered offline to a WAV, so it is identical on every run
// The worker drives it through window.QI_RENDER (load → frame(i) … → audio()).

const RENDER = { on: /[?&]render=1(&|$)/.test(location.search), plan: null, cv: null, ctx: null, fps: 30, total: 0, music: 'pad', musicUrl: '' };

async function loadLocalFonts() {
  const list = await (await fetch('media/fonts/fonts.json')).json();
  const failed = [];
  await Promise.all(list.faces.map(async (f) => {
    try {
      const face = new FontFace(f.family, `url(media/fonts/${encodeURI(f.file)})`, f.unicodeRange ? { weight: f.weight, unicodeRange: f.unicodeRange } : { weight: f.weight });
      await face.load();
      document.fonts.add(face);
    } catch { failed.push(f.family); }
  }));
  return failed;
}

function waitImage(im) {
  return im.complete && im.naturalWidth ? Promise.resolve() : new Promise((res) => { im.addEventListener('load', res, { once: true }); im.addEventListener('error', res, { once: true }); setTimeout(res, 15000); });
}

/** Loads one invitation (all its pages) and prepares the plan. Returns its length and its check results. */
async function renderLoad(manifest) {
  if (!manifest || !Array.isArray(manifest.pages) || !manifest.pages.length) throw new Error('The manifest has no pages.');
  await STORIES.ready; // story designs are registered once their data has loaded
  const pages = manifest.pages.map((p) => ({ ...p, media: p.media || {}, assets: p.assets || {} }));
  for (const p of pages) if (!TEMPLATES.some((t) => t.id === p.template)) throw new Error(`Unknown template: ${p.template}`);
  RENDER.fps = clamp(+manifest.fps || 30, 1, 60);
  RENDER.music = ['pad', 'none', 'file'].includes(manifest.music) ? manifest.music : 'pad';
  RENDER.musicUrl = typeof manifest.musicUrl === 'string' ? manifest.musicUrl : '';

  const fontFailures = await loadLocalFonts();
  await loadFonts();
  S.pages = pages; S.page = 0; S.scene = pages[0];

  // everything a frame can draw must be loaded before frame 0
  const arts = [...new Set(pages.map((p) => tplById(p.template).art).filter(Boolean))];
  await Promise.all(arts.map((a) => waitImage(artImage(a))));
  await Promise.all(pages.map((p) => loadSceneImages(p)));
  for (const p of pages) await prepareMedia(p);
  await Promise.all(pages.flatMap((p) => Object.values(p.media).filter((m) => m.kind === 'video').map((m) => captureFrames(m.src, videoKey(m), m.from ?? null, m.until ?? null))));
  for (const v of MEDIA.videos.values()) { v.loop = false; v.autoplay = false; v.pause(); }
  bgCache.clear();

  // the order's own shop card (logo, name, phone), or ours for older orders
  const card = manifest.endCard && typeof manifest.endCard === 'object' ? { ...manifest.endCard, lead: manifest.endCard.lead || SHOP.lead } : { logo: SHOP.logo, w: 887, h: 632, lead: SHOP.lead };
  if (manifest.endCard !== false && card.logo) await imageReady(card.logo);
  const plan = withEndCard(buildProjectPlan(pages, manifest.mode === 'reveal' ? 'reveal' : 'story', clamp(+manifest.pace || 1, 0.6, 1.6)), manifest.endCard !== false, card);
  await syncVideos(videoTargets(plan, 0), true);
  const check = checkPlan(plan);
  const { W, H } = FORMATS[plan.format];
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.id = 'render-canvas';
  document.body.replaceChildren(cv);
  Object.assign(RENDER, { plan, cv, ctx: cv.getContext('2d'), total: plan.total });
  return {
    width: W, height: H, fps: RENDER.fps, seconds: plan.total, frames: Math.ceil(plan.total * RENDER.fps),
    ok: check.ok, critical: check.scenes.flatMap((s) => s.critical.map((m) => `${s.name}: ${m}`)),
    warnings: check.scenes.flatMap((s) => s.warn.map((m) => `${s.name}: ${m}`)),
    scenes: check.scenes.map((s) => ({ name: s.name, seconds: +s.dur.toFixed(2), score: s.score })),
    fontFailures, fontsMissing: [...fontState.failed],
  };
}

/** Draws frame i and returns it as JPEG (base64, no prefix). Quality 0.95 is visually lossless before H.264. */
async function renderFrame(i, quality = 0.95) {
  const T = Math.min(i / RENDER.fps, RENDER.total - 0.001);
  await syncVideos(videoTargets(RENDER.plan, T), true);
  drawFrame(RENDER.ctx, RENDER.plan, T, 1);
  return RENDER.cv.toDataURL('image/jpeg', quality).slice('data:image/jpeg;base64,'.length);
}

function wavBase64(buf) {
  const ch = buf.numberOfChannels, n = buf.length, rate = buf.sampleRate, bytes = 44 + n * ch * 2;
  const dv = new DataView(new ArrayBuffer(bytes));
  const s = (o, t) => [...t].forEach((c, k) => dv.setUint8(o + k, c.charCodeAt(0)));
  s(0, 'RIFF'); dv.setUint32(4, bytes - 8, true); s(8, 'WAVE'); s(12, 'fmt '); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, rate, true); dv.setUint32(28, rate * ch * 2, true);
  dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); s(36, 'data'); dv.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { dv.setInt16(o, Math.max(-1, Math.min(1, data[c][i])) * 0x7fff, true); o += 2; }
  const u8 = new Uint8Array(dv.buffer); let bin = '';
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** The soundtrack for the whole video as a WAV (base64), or null for a silent video. */
async function renderAudio() {
  if (RENDER.music === 'none') return null;
  const rate = 48000, len = Math.ceil((RENDER.total + 0.2) * rate);
  const octx = new OfflineAudioContext(2, len, rate);
  let buffer = null;
  if (RENDER.music === 'file') {
    if (!RENDER.musicUrl) return null;
    buffer = await octx.decodeAudioData(await (await fetch(RENDER.musicUrl)).arrayBuffer());
  }
  startMusic(octx, octx.destination, RENDER.music === 'file' ? 'upload' : 'pad', buffer, RENDER.total);
  return wavBase64(await octx.startRendering());
}

function startRenderMode() {
  document.querySelectorAll('link[href*="fonts.googleapis"], link[href*="fonts.gstatic"]').forEach((l) => l.remove());
  document.body.classList.add('render-mode');
  window.QI_RENDER = { load: renderLoad, frame: renderFrame, audio: renderAudio, version: 1 };
  window.QI_RENDER_READY = true;
}
