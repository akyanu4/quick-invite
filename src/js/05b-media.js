// ───────────────────────────── animations and images (MP4 + PNG) ─────────────────────────────
// Media used on a card lives in scene.media: { id: { kind: 'video'|'image', src, name } }.
//   src 'lib:<file>'  built-in library file, served from /media/<file> (see media/library.json)
//   src 'idb:<id>'    a visitor's own upload, kept in this browser's IndexedDB (videos are too big for localStorage)
//   src 'data:...'    a visitor's own PNG/JPG, stored inside the project
// Videos play live in the editor and in video exports. For the readability check, a few frames of
// each video are captured so contrast is judged across the whole loop, not one moment.

const MEDIA = { lib: null, urls: new Map(), videos: new Map(), frames: new Map(), capturing: new Map(), images: new Map(), sampleFrame: -1 };
const FRAME_SAMPLES = 6;

function mediaUrl(src) {
  if (!src) return null;
  if (src.startsWith('lib:')) return 'media/' + src.slice(4).replace(/[^\w.\-/]/g, '').replace(/\.\.+/g, '.');
  if (src.startsWith('idb:')) return MEDIA.urls.get(src) || null;
  return src;
}

// ── IndexedDB for uploaded files ──
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('quickinvite-media', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function idbPut(key, blob) { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('files', 'readwrite'); t.objectStore('files').put(blob, key); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
async function idbGet(key) { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('files'); const q = t.objectStore('files').get(key); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); }); }

/** Makes every media item of a scene usable: loads uploads from IndexedDB, starts videos, captures frames. */
async function prepareMedia(scene) {
  if (typeof fxImagesReady === 'function') await fxImagesReady(scene); // pictures an effect draws (roses opening)
  const jobs = [];
  for (const m of Object.values(scene.media || {})) {
    if (m.src.startsWith('idb:') && !MEDIA.urls.has(m.src)) {
      jobs.push(idbGet(m.src.slice(4)).then((b) => { if (b) MEDIA.urls.set(m.src, URL.createObjectURL(b)); }).catch(() => {}));
    }
  }
  await Promise.all(jobs);
  await Promise.all(Object.values(scene.media || {}).map((m) => (m.kind === 'video' ? videoReady(m.src, videoKey(m), m.from ?? null) : imageReady(m.src))));
  for (const m of Object.values(scene.media || {})) if (m.kind === 'video') captureFrames(m.src, frameKey(m), m.from ?? null, m.until ?? null);
}

function imageReady(src) {
  const url = mediaUrl(src); if (!url) return Promise.resolve(null);
  let im = MEDIA.images.get(src);
  if (im && im.complete) return Promise.resolve(im);
  im = new Image(); MEDIA.images.set(src, im);
  return new Promise((res) => { im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
}
function getMediaImage(src) { const im = MEDIA.images.get(src); if (!im) imageReady(src); return im && im.complete && im.naturalWidth ? im : null; }

/** Media items with a start point (`from`, seconds) get their own player, keyed "file|start". Two pages in a row that
 *  use the same part get two players (lane 0 and 1), so the next page's player already waits on its first frame
 *  instead of jumping back from the end of the part at the change (a visible cut and a pause). */
const frameKey = (m) => (m && m.from != null ? `${m.src}|${m.from}` : m ? m.src : ''); // sample frames: shared by lanes
const videoKey = (m) => frameKey(m) + (m && m.lane ? '#' + m.lane : '');
/** Alternates lanes for consecutive pages that use the same part of the same video (idempotent). */
function assignVideoLanes(pages) {
  let prev = new Map();
  for (const p of pages) {
    const cur = new Map();
    for (const m of Object.values(p.media || {})) {
      if (m.kind !== 'video' || m.from == null) continue;
      const k = frameKey(m), lane = prev.has(k) ? 1 - prev.get(k) : 0;
      if (lane) m.lane = lane; else delete m.lane;
      cur.set(k, lane);
    }
    prev = cur;
  }
  return pages;
}
function getVideo(src, key = src, from = null) {
  let v = MEDIA.videos.get(key);
  if (!v) {
    const url = mediaUrl(src); if (!url) return null;
    v = document.createElement('video');
    Object.assign(v, { muted: true, loop: true, playsInline: true, autoplay: true, preload: 'auto' });
    v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    if (from != null) v.addEventListener('loadedmetadata', () => { try { if (v.currentTime < from) v.currentTime = from; } catch {} }, { once: true });
    v.src = url; MEDIA.videos.set(key, v);
    v.play().catch(() => {});
  }
  return v;
}
function videoReady(src, key = src, from = null) {
  const v = getVideo(src, key, from); if (!v) return Promise.resolve(null);
  if (v.readyState >= 2) return Promise.resolve(v);
  return new Promise((res) => { const done = () => res(v); v.addEventListener('loadeddata', done, { once: true }); v.addEventListener('error', () => res(null), { once: true }); setTimeout(done, 8000); });
}

/** A few evenly spaced frames, small, for contrast checks and still previews. */
function captureFrames(src, key = src, from = null, until = null) {
  // a capture already running: wait for it (asking twice used to return nothing, so colours were judged on black)
  if (MEDIA.capturing.has(key)) return MEDIA.capturing.get(key);
  if (MEDIA.frames.get(key)) return Promise.resolve(MEDIA.frames.get(key));
  const job = captureFramesNow(src, key, from, until).finally(() => MEDIA.capturing.delete(key));
  MEDIA.capturing.set(key, job);
  return job;
}
async function captureFramesNow(src, key, from, until) {
  MEDIA.frames.set(key, null);
  const url = mediaUrl(src); if (!url) return null;
  const v = document.createElement('video'); Object.assign(v, { muted: true, playsInline: true, preload: 'auto', src: url });
  try {
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; setTimeout(rej, 10000); });
    const out = [], d = v.duration && isFinite(v.duration) ? v.duration : 1;
    const a = from != null ? Math.min(from, d - 0.1) : 0, b = from != null ? Math.min(d, until != null ? until : d) : d;
    for (let i = 0; i < FRAME_SAMPLES; i++) {
      v.currentTime = Math.min(d - 0.05, a + ((b - a) * (i + 0.5)) / FRAME_SAMPLES);
      await new Promise((res) => { v.onseeked = res; setTimeout(res, 1500); });
      const k = Math.min(1, 360 / Math.max(v.videoWidth, v.videoHeight));
      const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(v.videoWidth * k)); cv.height = Math.max(1, Math.round(v.videoHeight * k));
      cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
      out.push(cv);
    }
    MEDIA.frames.set(key, out);
    if (window.studioRefresh) window.studioRefresh();
    return out;
  } catch { MEDIA.frames.delete(key); return null; }
}

/** The picture to draw for a video right now: a captured frame while sampling, else the live frame. */
function videoSource(src, key = src, from = null, fkey = key) {
  const fr = MEDIA.frames.get(fkey);
  if (MEDIA.sampleFrame >= 0 && fr) return fr[MEDIA.sampleFrame % fr.length];
  const v = getVideo(src, key, from);
  // a page that starts partway into a video (after the doors open) never shows the video's first frames:
  // until the player has reached the page's own part, a frame captured from that part stands in
  const early = from != null && v && v.currentTime < from - 0.25;
  if (v && v.readyState >= 2 && !(early && fr)) return v;
  return fr ? fr[0] : early ? null : v && v.readyState >= 2 ? v : null;
}
const srcSize = (s) => (s instanceof HTMLVideoElement ? [s.videoWidth, s.videoHeight] : s instanceof HTMLImageElement ? [s.naturalWidth, s.naturalHeight] : [s.width, s.height]);

function drawFit(c, source, b, cover) {
  const [w, h] = srcSize(source); if (!w || !h) return;
  const k = cover ? Math.max(b.w / w, b.h / h) : Math.min(b.w / w, b.h / h);
  c.save(); c.beginPath(); c.rect(b.x, b.y, b.w, b.h); c.clip();
  c.drawImage(source, b.x + (b.w - w * k) / 2, b.y + (b.h - h * k) / 2, w * k, h * k);
  c.restore();
}

function mediaSource(scene, id) {
  const m = scene.media?.[id]; if (!m) return null;
  return m.kind === 'video' ? videoSource(m.src, videoKey(m), m.from ?? null, frameKey(m)) : getMediaImage(m.src);
}

function hasVideo(scene) {
  if (!scene?.media) return false;
  const used = new Set(scene.elements.filter((e) => e.type === 'media' && !e.hidden).map((e) => e.media));
  if ((scene.bg.kind === 'video' || scene.bg.kind === 'film') && scene.bg.media) used.add(scene.bg.media);
  return [...used].some((id) => scene.media[id]?.kind === 'video');
}

function newMediaEl(scene, id, W) {
  const src = mediaSource(scene, id);
  const [w, h] = src ? srcSize(src) : [1, 1];
  const bw = Math.min(W * 0.4, 420), bh = bw * (h / w || 1);
  return { id: uid('m'), type: 'media', media: id, x: (W - bw) / 2, y: 0, w: bw, h: bh, scale: 1, auto: false };
}

// ── built-in library ──
async function loadLibrary() {
  if (MEDIA.lib) return MEDIA.lib;
  try { const r = await fetch('media/library.json', { cache: 'no-cache' }); MEDIA.lib = r.ok ? (await r.json()).items || [] : []; }
  catch { MEDIA.lib = []; }
  return MEDIA.lib;
}

/** Adds a file the visitor picked. PNGs keep their transparency; videos go to IndexedDB. */
async function addUploadedMedia(scene, file) {
  const id = uid('md');
  if (/^video\//.test(file.type) || /\.(mp4|webm|mov)$/i.test(file.name)) {
    if (file.size > 60 * 1024 * 1024) throw new Error('That video is over 60 MB. Please use a shorter or smaller loop.');
    const src = 'idb:' + id;
    try { await idbPut(id, file); } catch { /* still usable for this visit */ }
    MEDIA.urls.set(src, URL.createObjectURL(file));
    scene.media[id] = { kind: 'video', src, name: file.name };
  } else if (/^image\//.test(file.type)) {
    const png = file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/gif';
    const url = await new Promise((res, rej) => {
      const fr = new FileReader(); fr.onerror = () => rej(new Error('Could not read the file.'));
      fr.onload = () => { const im = new Image(); im.onerror = () => rej(new Error('That picture could not be opened.')); im.onload = () => {
        const k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight));
        const cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        res(png ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.88));
      }; im.src = fr.result; };
      fr.readAsDataURL(file);
    });
    scene.media[id] = { kind: 'image', src: url, name: file.name };
  } else throw new Error('Please choose an MP4 video or a PNG/JPG picture.');
  await prepareMedia(scene);
  return id;
}
function addLibraryMedia(scene, item) {
  const existing = Object.entries(scene.media).find(([, m]) => m.src === 'lib:' + item.file);
  if (existing) return existing[0];
  const id = uid('md');
  scene.media[id] = { kind: item.kind === 'image' ? 'image' : 'video', src: 'lib:' + item.file, name: item.name || item.file, w: item.w, h: item.h, text: item.text, tone: item.tone };
  return id;
}

/** Where text may go on a picture background (keeps words off people and scenery), in card pixels. */
function bgTextArea(scene, full = false) {
  if (scene.bg.kind === 'image' && scene.bg.text && scene.bg.iw) return areaOn(scene, scene.bg.iw, scene.bg.ih, scene.bg.text); // their own photo
  if (scene.bg.kind === 'film') return filmTextArea(scene);
  if (scene.bg.kind !== 'video') return null;
  const m = scene.media?.[scene.bg.media];
  if (!m || !m.text || !m.w || !m.h) return null;
  if (full) return m.textFull ? areaOn(scene, m.w, m.h, m.textFull) : null;
  return areaOn(scene, m.w, m.h, m.text);
}
/** A text area given in fractions of a picture, on the card that shows the picture cover-fitted. */
function areaOn(scene, mw, mh, t) {
  const { W, H } = FORMATS[scene.format];
  const k = Math.max(W / mw, H / mh), ox = (W - mw * k) / 2, oy = (H - mh * k) / 2;
  const [x0, y0, x1, y1] = t;
  return { x: ox + x0 * mw * k, y: oy + y0 * mh * k, w: (x1 - x0) * mw * k, h: (y1 - y0) * mh * k };
}
