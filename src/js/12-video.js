// ───────────────────────────── video invitations ─────────────────────────────
// A video is a list of scenes built from the same invitation. Every scene is laid out and
// validated by the same engine, then animated gently: fade + a short rise in, a fade out.

const RISE = 26, FADE_IN = 1.1, FADE_OUT = 0.7, VIDEO_FADE_SKIP = 0.5;
const GROUPS = [
  { name: 'Opening', roles: ['arabic', 'pre', 'heading'] },
  { name: 'The couple', roles: ['message', 'names'], photos: true },
  { name: 'When & where', roles: ['date', 'time', 'venue', 'address', 'note'], dividers: true },
];

function words(el) { return el.type === 'text' ? el.text.split(/\s+/).filter(Boolean).length : 0; }

function buildPlan(scene, mode = 'story', pace = 1) {
  const scenes = [];
  const mk = (name, keep, final) => {
    const sub = clone(clean(scene));
    sub.assets = scene.assets;
    for (const el of sub.elements) {
      const inGroup = keep(el);
      el.hidden = el.hidden || !inGroup;
      if (!final && inGroup && (el.type === 'text' || el.type === 'photo' || el.inFlow)) { el.auto = true; if (el.type === 'text') el.scale = (el.scale || 1) * 1.2; }
    }
    if (!final && sub.elements.filter((e) => !e.hidden && e.type === 'decor' && e.inFlow).length && !sub.elements.some((e) => !e.hidden && e.type === 'text')) return;
    if (!scene.pictureOnly && !sub.elements.some((e) => !e.hidden && e.type === 'text' && e.text.trim())) return;
    autoFixSilently(sub, final);
    const vis = sub.elements.filter((e) => !e.hidden && !e._absorbed && e._box); // a time inside a date block appears with the date
    const order = vis.filter((e) => (e.type !== 'decor' || e.inFlow) && e.type !== 'media').sort((a, b) => a._box.y - b._box.y);
    const free = vis.filter((e) => (e.type === 'decor' && !e.inFlow) || e.type === 'media');
    let step = (final && mode === 'story' ? 0.3 : 0.55) * pace;
    if (scene.preset && order.length > 6) step = Math.min(step, (3.6 * pace) / order.length); // preset pages: the whole card arrives in ~3.6 s
    // a page can hold its words back while its background plays (doors opening, a couple walking in)
    const delay = Math.max(0, +scene.textDelay || 0) + objectsHold(scene);
    const t0 = new Map();
    free.forEach((e) => t0.set(e.id, 0.2));
    order.forEach((e, i) => { const o = optOf(e); t0.set(e.id, o.start != null ? Math.max(0, +o.start) : 0.45 + delay + i * step + Math.max(0, +o.delay || 0)); });
    // the last entrance to finish (each at its own start, length and speed)
    const lastIn = Math.max(0.45 + delay + FADE_IN, ...order.map((e) => t0.get(e.id) + (e.type === 'text' ? fxDur(fxOf(scene, e), e) : FADE_IN) / Math.max(0.2, optOf(e).speed)));
    // reading time ~3 words/s; the full card repeats what earlier scenes showed, so it holds for a fixed time
    const read = (final && mode === 'story' ? 4.5 : clamp(sub.elements.filter((e) => !e.hidden).reduce((s, e) => s + words(e), 0) / 3, 2, 7)) * pace;
    const trD = transitionDur(sub, final); // a page's own transition takes its time from the end, not from the reading
    const dur = Math.max(3.4, lastIn + read + (final ? 1.2 : 0) + FADE_OUT + trD);
    scenes.push({ name, sub, t0, dur, lastIn, read, final, reveal: scene.reveal === 'blur' ? 'blur' : 'rise' });
  };
  if (mode === 'story') {
    for (const g of GROUPS) mk(g.name, (el) => (el.type === 'text' ? g.roles.includes(el.role) : el.type === 'media' ? true : el.type === 'photo' ? !!g.photos : el.type === 'decor' && el.inFlow && g.dividers && el.kind === 'divider'), false);
    // drop dividers that ended up first/last in a group (they only make sense between lines)
  }
  mk('Full invitation', () => true, true);
  // a picture with only a little clear space can't hold every line at once: close on the key details instead
  if (mode === 'story' && scenes.length > 1) {
    const last = scenes[scenes.length - 1];
    if (validateScene(last.sub, { fonts: false }).critical.length) {
      scenes.pop();
      mk('Closing', (el) => (el.type === 'text' ? ['names', 'date', 'venue'].includes(el.role) : el.type === 'media'), false);
      const c = scenes[scenes.length - 1]; if (c && c.name === 'Closing') { c.final = true; c.dur += 1.2; }
    }
  }
  let t = 0; for (const s of scenes) { s.start = t; t += s.dur; }
  return { scenes, total: t, mode, pace, format: scene.format };
}

/**
 * The video for the whole invitation. One page: the automatic story (or a single reveal).
 * Several pages: each page is one scene, shown as the person arranged it, with its own
 * background or animation and its own length; backgrounds cross-fade between pages.
 */
function buildProjectPlan(pages, mode, pace) {
  if (pages.length < 2) { const one = buildPlan(pages[0], mode, pace); one.scenes.forEach((s) => (s.page = pages[0])); return one; }
  const scenes = [];
  pages.forEach((pg, i) => {
    const sc = buildPlan(pg, 'reveal', pace).scenes[0];
    if (!sc) return;
    sc.name = `Page ${i + 1}`; sc.page = pg;
    sc.final = i === pages.length - 1;
    // a set length is kept, but a page never ends before its words were on screen long enough to read
    if (pg.dur) sc.dur = Math.max(pg.dur, sc.lastIn + sc.read + FADE_OUT + transitionDur(sc.sub, sc.final)); // a scene's own transition adds its time
    else if (!sc.final) sc.dur = Math.min(sc.dur, 14 + transitionDur(sc.sub, sc.final));
    scenes.push(sc);
  });
  let t = 0; for (const s of scenes) { s.start = t; t += s.dur; }
  return { scenes, total: t, mode: 'pages', pace, format: pages[0].format };
}

/** Scenes are fixed before animating so nothing moves or reflows during playback. */
function autoFixSilently(sub, final) {
  let r = validateScene(sub, { fonts: false });
  if (!final && r.issues.some((i) => i.fix && i.sev !== 'info')) r = autoFix(sub, 3);
  layoutScene(sub); resolveColors(sub);
  return r;
}

/** Animation QA: every scene's own layout check + entrance headroom + reading time. */
function checkPlan(plan) {
  const out = []; let critical = 0;
  for (const sc of plan.scenes) {
    const r = validateScene(sc.sub, { fonts: false });
    layoutScene(sc.sub); resolveColors(sc.sub);
    const safe = safeRect(sc.sub.format);
    const warn = r.issues.filter((i) => i.sev === 'warn').map((i) => i.msg); // the layout check's warnings travel with the report
    for (const e of sc.sub.elements) {
      if (e.hidden || e.type !== 'text' || !e._ink) continue;
      if (e._ink.y + e._ink.h + RISE > safe.y + safe.h + 40) warn.push(`${roleName(e)} could touch the edge while rising in`);
    }
    const words_ = sc.sub.elements.filter((e) => !e.hidden).reduce((s, e) => s + words(e), 0);
    const holdOk = sc.dur - sc.lastIn - FADE_OUT - transitionDur(sc.sub, sc.final) >= (sc.final && plan.mode === 'story' ? 3.5 : Math.min(words_ / 3.4, 6));
    if (!holdOk) warn.push('not enough reading time');
    critical += r.critical.length;
    out.push({ name: sc.name, score: r.score, critical: r.critical.map((i) => i.msg), warn, dur: sc.dur });
  }
  return { scenes: out, critical, ok: critical === 0 };
}

function animFor(sc, u) {
  return (el) => {
    const an = animForEl(sc, u, el);
    return an ? applyKeys(an, el, u) : an;
  };
}
/** One layer's animation from its effects, with its effect controls (speed, intensity, direction). */
function animForEl(sc, u, el) {
  {
    const s = sc.t0.get(el.id);
    if (s == null) return el.keys ? { a: 1 } : { a: 1, dy: 0 };
    const o = optOf(el), sp = Math.max(0.2, +o.speed || 1), K = clamp(+o.intensity ?? 1, 0, 3), D = o.dir < 0 ? -1 : 1;
    const outStart = sc.dur - FADE_OUT, t = (u - s) * sp;
    // the exit from the motion library (the whole page leaves together; the last page stays)
    const ex = !sc.isLast && u > outStart ? EXIT_FX[EXIT_FX[el.fxOut] ? el.fxOut : exitFx(sc.sub)].anim(easeInOut(clamp((u - outStart) / FADE_OUT, 0, 1))) : null;
    if (el.type === 'text') { // entrance from the library, then a quiet emphasis while it is read
      const id = fxOf(sc.sub, el), d = fxDur(id, el);
      let an = TEXT_FX[id].anim(clamp(t / d, 0, 1), Math.max(0, t), el);
      if (t >= d) an = mergeAnim(an, HOLD_FX[holdFx(sc.sub, el)].anim(t - d));
      an = scaleAnim(mergeAnim(an, ex), K, D);
      an.a = (an.a ?? 1) * (t < 0 ? 0 : 1);
      return an;
    }
    // pictures and dividers: their own entrance, then a slow loop
    const pf = PIC_FX[picFx(sc.sub, el)];
    let an = pf.anim(clamp(t / pf.dur, 0, 1), Math.max(0, t));
    if (t >= pf.dur && el.type === 'media') an = mergeAnim(an, PIC_LOOP[picLoop(sc.sub, el)].anim(t - pf.dur));
    an = scaleAnim(mergeAnim(an, ex), K, D);
    an.a = (an.a ?? 1) * (t < 0 ? 0 : 1);
    return an;
  }
}

function particles(c, plan, T, color, W, H) {
  const R = rng(99);
  c.save(); c.fillStyle = color;
  for (let i = 0; i < 26; i++) {
    const x0 = R() * W, sp = 12 + R() * 22, ph = R() * 1000, r = 1.4 + R() * 2.2;
    const y = H - ((ph + T * sp) % (H + 40)) + 20;
    const x = x0 + Math.sin((T + ph) * 0.4) * 14;
    c.globalAlpha = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(T * 1.3 + ph));
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

function drawFrame(c, plan, T, scale) {
  const scs = plan.scenes;
  let i = scs.findIndex((s) => T < s.start + s.dur); if (i < 0) i = scs.length - 1;
  const sc = scs[i]; sc.isLast = i === scs.length - 1;
  const u = T - sc.start;
  const { W, H } = FORMATS[plan.format];
  const p = scenePalette(sc.sub);
  const still = sc.sub.motion === 'video'; // story pages (videos and films): the background is the motion
  const ck = cameraAt(sc.sub, u), cp = cameraPresetAt(sc.sub, u, sc.dur);
  const cam = ck || cp ? { z: (ck?.z ?? 1) * (cp?.z ?? 1), x: (ck?.x || 0) + (cp?.x || 0), y: (ck?.y || 0) + (cp?.y || 0), blur: cp?.blur || 0 } : null;
  const zoom = (still ? 1 : 1 + 0.035 * clamp(T / plan.total, 0, 1)) * (cam?.z ?? 1);
  renderScene(c, sc.sub, { scale, zoom, pan: cam ? [cam.x || 0, cam.y || 0] : null, camBlur: cam?.blur || 0, time: u, dur: sc.dur, only: plan._only, anim: animFor(sc, u), under: still || (sc.sub.objects || []).length ? null : (cx) => particles(cx, plan, T, p.line || p.accent || '#C9A45C', W, H) });
  // a page's own transition into the next (12o); otherwise pages with a different background cross-fade
  const nx = scs[i + 1], XF = FADE_OUT;
  if (nx && drawTransition(c, plan, sc, nx, u, scale)) { if (T < 0.5) { c.save(); c.setTransform(scale, 0, 0, scale, 0, 0); c.globalAlpha = 1 - T / 0.5; c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.restore(); } return; }
  const mediaOf = (s) => { const m = s.sub.media?.[s.sub.bg.media]; return m ? videoKey(m) : ''; };
  if (nx && u > sc.dur - XF && bgKey(nx.sub, 1) + mediaOf(nx) !== bgKey(sc.sub, 1) + mediaOf(sc)) {
    c.save(); c.setTransform(scale, 0, 0, scale, 0, 0); c.globalAlpha = easeInOut((u - (sc.dur - XF)) / XF);
    c.translate(W / 2, H / 2); c.scale(zoom, zoom); c.translate(-W / 2, -H / 2);
    drawBackground(c, nx.sub, scale, 0); c.restore();
  }
  // gentle fade from and to the plain background at the very start/end
  if (T < 0.5) { c.save(); c.setTransform(scale, 0, 0, scale, 0, 0); c.globalAlpha = 1 - T / 0.5; c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.restore(); }
}

// ── video clock: the frame of each background video that belongs to moment T of the invitation ──
// Pages whose background has a start point ("from") show from + time-on-page, holding the last frame at the end;
// other videos loop from the start of the invitation, as before. Preview and recording follow this loosely,
// the HD render exactly (render mode waits until every video is on the right frame).
function videoTargets(plan, T) {
  const out = new Map();
  const scs = plan.scenes;
  let i = scs.findIndex((s) => T < s.start + s.dur); if (i < 0) i = scs.length - 1;
  const add = (sc, next = false) => {
    const u = T - sc.start;
    for (const m of Object.values(sc.sub.media || {})) {
      if (m.kind !== 'video') continue;
      const key = videoKey(m), v = MEDIA.videos.get(key);
      if (next && out.has(key)) continue; // the same video on the page on screen: that page keeps it until it ends
      const d = v && isFinite(v.duration) ? v.duration : 0;
      if (!d) continue;
      // a page longer than its part of the video plays that part slowly, so it never runs into the next part
      // (painted story videos have dark transitions between their parts)
      // a video's first part opens with ~0.4 s of fade from black: pages start after it (no dark dip between pages)
      const from = m.from === 0 ? VIDEO_FADE_SKIP : m.from;
      const seg = m.until != null ? m.until - from : Infinity, rate = seg < sc.dur ? Math.max(0.5, seg / sc.dur) : 1;
      if (m.from != null) out.set(key, { t: clamp(from + Math.max(0, u) * rate, 0, Math.min(d, m.until ?? d) - 0.04), exact: true, waiting: u < 0, rate });
      else if (!out.has(key)) out.set(key, { t: T % d, exact: false });
    }
  };
  add(scs[i]);
  // the next page: fading in during the last moments, and waiting on its first frame for a little before that
  if (scs[i + 1] && T - scs[i].start > scs[i].dur - FADE_OUT - 1.5) add(scs[i + 1], true);
  return out;
}
/** HD render: seek every video to its exact frame and wait for it. */
async function syncVideos(targets, exact) {
  if (!exact) return nudgeVideos(targets);
  const jobs = [];
  for (const [key, { t }] of targets) {
    const v = MEDIA.videos.get(key); if (!v) continue;
    if (Math.abs(v.currentTime - t) < 0.0005 && v.readyState >= 2) continue;
    jobs.push(new Promise((res) => { const done = () => { clearTimeout(tm); res(); }; const tm = setTimeout(done, 5000); v.addEventListener('seeked', done, { once: true }); v.currentTime = t; }));
  }
  await Promise.all(jobs);
  return true;
}
/**
 * Preview and browser recording: only the page on screen plays its background; a page about to come waits paused
 * on its first frame; every other story background is paused (ten playing at once made phones stutter, so doors
 * opened late). Returns false while a background the viewer sees is still loading or catching up: the caller then
 * holds its clock, so words never run ahead of the picture (a door opening, a couple walking in).
 */
function nudgeVideos(targets) {
  let ready = true;
  for (const [key, v] of MEDIA.videos) if (key.includes('|') && !targets.has(key) && !v.paused) v.pause();
  for (const [key, { t, exact: pinned, waiting, rate = 1 }] of targets) {
    if (!pinned) continue;
    const v = MEDIA.videos.get(key); if (!v) continue;
    if (Math.abs(v.playbackRate - rate) > 0.01) v.playbackRate = rate;
    const ahead = t - v.currentTime;
    if (waiting) { // the next page: paused on its first frame, ready to go
      if (!v.paused) v.pause();
      if (Math.abs(ahead) > 0.04 && !v.seeking) { try { v.currentTime = t; } catch {} }
      continue;
    }
    if (Math.abs(ahead) > 0.3 && !v.seeking) { try { v.currentTime = t; } catch {} }
    if (v.paused && t < (v.duration || Infinity) - 0.06) v.play().catch(() => {});
    if (v.seeking || v.readyState < 3 || Math.abs(ahead) > 0.6) ready = false;
  }
  return ready;
}

// ── music: a soft built-in pad, or the person's own file ──
function startMusic(actx, dest, kind, buffer, dur) {
  const now = actx.currentTime + 0.05;
  const master = actx.createGain(); master.gain.setValueAtTime(0, now);
  master.gain.linearRampToValueAtTime(kind === 'upload' ? 0.9 : 0.22, now + 1.5);
  master.gain.setValueAtTime(kind === 'upload' ? 0.9 : 0.22, now + Math.max(1.6, dur - 2));
  master.gain.linearRampToValueAtTime(0, now + dur);
  master.connect(dest);
  const nodes = [];
  if (kind === 'upload' && buffer) {
    const src = actx.createBufferSource(); src.buffer = buffer; src.loop = true; src.connect(master); src.start(now); src.stop(now + dur + 0.1); nodes.push(src);
  } else if (kind === 'pad') {
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.connect(master);
    const chords = [[62, 66, 69, 74], [59, 62, 66, 71], [55, 59, 62, 67], [57, 61, 64, 69]]; // D, Bm, G, A
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const len = 4;
    for (let t = 0, n = 0; t < dur; t += len, n++) {
      const ch = chords[n % 4];
      for (const m of ch) for (const det of [-4, 4]) {
        const o = actx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(m - 12); o.detune.value = det;
        const g = actx.createGain(); const st = now + t;
        g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(0.05, st + 1.4); g.gain.linearRampToValueAtTime(0.0, st + len + 0.8);
        o.connect(g); g.connect(lp); o.start(st); o.stop(st + len + 1); nodes.push(o);
      }
      for (let k = 0; k < 4; k++) { // a quiet bell arpeggio on top
        const o = actx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(ch[k % ch.length] + 12);
        const g = actx.createGain(); const st = now + t + k * 1;
        g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(0.035, st + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, st + 1.6);
        o.connect(g); g.connect(master); o.start(st); o.stop(st + 1.7); nodes.push(o);
      }
    }
  }
  return () => { try { master.gain.cancelScheduledValues(actx.currentTime); master.gain.setValueAtTime(0, actx.currentTime); nodes.forEach((n) => { try { n.stop(); } catch {} }); master.disconnect(); } catch {} };
}

const V = { endCard: true, plan: null, mode: 'story', pace: 1, music: 'pad', buffer: null, playing: false, t: 0, raf: 0, actx: null, stopMusic: null, blobUrl: null };

function openVideo() {
  tidyStoryPages(S.pages);
  if (!S.scene) return;
  openModal('m-video');
  $('#v-result').innerHTML = '';
  $$('#v-mode button').forEach((b) => { b.classList.toggle('on', b.dataset.mode === V.mode); b.onclick = () => { V.mode = b.dataset.mode; $$('#v-mode button').forEach((x) => x.classList.toggle('on', x === b)); rebuildVideo(); }; });
  $$('#v-pace button').forEach((b) => { b.classList.toggle('on', +b.dataset.pace === V.pace); b.onclick = () => { V.pace = +b.dataset.pace; $$('#v-pace button').forEach((x) => x.classList.toggle('on', x === b)); rebuildVideo(); }; });
  const ms = $('#v-music'); ms.value = V.music;
  ms.onchange = () => { if (ms.value === 'upload') $('#v-music-file').click(); else V.music = ms.value; };
  $('#v-music-file').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) { ms.value = V.music; return; }
    try { V.actx = V.actx || new AudioContext(); V.buffer = await V.actx.decodeAudioData(await f.arrayBuffer()); V.music = 'upload'; toast(`Music: ${f.name}`); }
    catch { toast('That audio file could not be read.', 'bad'); ms.value = V.music; }
  };
  $('#v-play').onclick = () => (V.playing ? pauseVideo() : playVideo());
  const ec = $('#v-end'); ec.checked = V.endCard !== false; ec.onchange = () => { V.endCard = ec.checked; rebuildVideo(); };
  imageReady(shopCard().logo); shopCardUI();
  $('#v-record').onclick = recordVideo;
  hdInit();
  $('#m-video').addEventListener('closed', () => pauseVideo(), { once: true });
  rebuildVideo();
}

function rebuildVideo() {
  pauseVideo();
  V.plan = withEndCard(buildProjectPlan(S.pages, V.mode, V.pace), V.endCard !== false);
  $('#v-mode').closest('.field').hidden = S.pages.length > 1;
  const cv = $('#vcv'), { W, H } = FORMATS[S.scene.format];
  const k = Math.min(1, (420 * Math.min(2, devicePixelRatio || 1)) / W);
  cv.width = Math.round(W * k); cv.height = Math.round(H * k); V.k = k;
  V.t = Math.min(V.plan.total - 0.01, V.plan.scenes[0].lastIn + 0.2);
  drawFrame(cv.getContext('2d'), V.plan, V.t, k); updateVBar();
  const q = checkPlan(V.plan);
  V.check = q;
  const score = Math.round(q.scenes.reduce((s, x) => s + x.score, 0) / q.scenes.length);
  $('#v-checks').innerHTML = `<p class="note" style="margin-top:12px"><b>${S.pages.length > 1 ? S.pages.length + ' pages' : q.scenes.length + ' scene' + (q.scenes.length > 1 ? 's' : '')} · ${fmtTime(V.plan.total)}</b> · average layout score ${score}</p>` + q.scenes.map((s) => `<div class="issue ${s.critical.length ? 'critical' : s.warn.length ? 'warn' : 'info'}" style="grid-template-columns:auto 1fr auto">${icon(s.critical.length || s.warn.length ? 'alert' : 'check', 16)}<span><b>${esc(s.name)}</b> · ${s.dur.toFixed(1)}s${s.critical.length ? '<br>' + s.critical.map(esc).join('<br>') : ''}${s.warn.length ? '<br>' + s.warn.map(esc).join('<br>') : ''}</span><b>${s.score}</b></div>`).join('');
  $('#v-record').disabled = !q.ok;
  $('#v-hd').disabled = !q.ok;
  if (!q.ok) $('#v-checks').insertAdjacentHTML('beforeend', '<p class="note">Fix the problems above in the editor (Check tab) to enable the video.</p>');
}

function fmtTime(s) { s = Math.max(0, s); return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }
function updateVBar() { $('#v-prog').style.width = (V.t / V.plan.total) * 100 + '%'; $('#v-time').textContent = `${fmtTime(V.t)} / ${fmtTime(V.plan.total)}`; $('#v-play').innerHTML = icon(V.playing ? 'pause' : 'play'); }

function playVideo() {
  if (V.t >= V.plan.total - 0.05) V.t = 0;
  V.playing = true;
  try {
    if (V.music !== 'none') { V.actx = V.actx || new AudioContext(); V.actx.resume(); V.stopMusic = startMusic(V.actx, V.actx.destination, V.music, V.buffer, V.plan.total - V.t); }
  } catch {}
  let t0 = performance.now() - V.t * 1000, last = performance.now(), held = 0;
  const ctx = $('#vcv').getContext('2d');
  const tick = () => {
    if (!V.playing) return;
    const now = performance.now();
    const ok = nudgeVideos(videoTargets(V.plan, V.t));
    if (!ok && held < 4000) { t0 += now - last; held += now - last; } else if (ok) held = 0;
    last = now;
    V.t = (now - t0) / 1000;
    if (V.t >= V.plan.total) { V.t = V.plan.total; drawFrame(ctx, V.plan, V.t - 0.001, V.k); pauseVideo(); return; }
    drawFrame(ctx, V.plan, V.t, V.k); updateVBar();
    V.raf = requestAnimationFrame(tick);
  };
  tick(); updateVBar();
}
function pauseVideo() { V.playing = false; cancelAnimationFrame(V.raf); if (V.stopMusic) { V.stopMusic(); V.stopMusic = null; } if (V.plan && $('#v-play')) updateVBar(); }

function pickMime() {
  const c = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return c.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}

/** Records the plan in real time from a full-resolution canvas. */
async function renderVideoBlob(plan, music, buffer, onProgress) {
  const { W, H } = FORMATS[plan.format];
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  drawFrame(ctx, plan, 0, 1);
  const mime = pickMime();
  if (!mime || !cv.captureStream) throw new Error('This browser cannot record video. Try Chrome on Android or a computer, or Safari 17+ on iPhone.');
  // restart every animation so the video always begins at the start of each loop
  for (const v of MEDIA.videos.values()) { try { v.currentTime = 0; v.play(); } catch {} }
  const stream = cv.captureStream(30);
  let actx, stop;
  if (music !== 'none') {
    actx = new AudioContext(); await actx.resume();
    const dest = actx.createMediaStreamDestination();
    stop = startMusic(actx, dest, music, buffer, plan.total);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  }
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((res) => (rec.onstop = res));
  rec.start(250);
  let t0 = performance.now(), last = t0, held = 0;
  await new Promise((res) => {
    const tick = () => {
      const now = performance.now();
      const ok = nudgeVideos(videoTargets(plan, Math.min((now - t0) / 1000, plan.total - 0.001)));
      if (!ok && held < 4000) { t0 += now - last; held += now - last; } else if (ok) held = 0;
      last = now;
      const T = (now - t0) / 1000;
      drawFrame(ctx, plan, Math.min(T, plan.total - 0.001), 1);
      onProgress && onProgress(T / plan.total);
      if (T >= plan.total + 0.15) return res();
      requestAnimationFrame(tick);
    };
    tick();
  });
  rec.stop(); await done;
  stream.getTracks().forEach((t) => t.stop());
  if (stop) stop(); if (actx) actx.close();
  const type = mime.split(';')[0];
  return { blob: new Blob(chunks, { type }), ext: type === 'video/mp4' ? 'mp4' : 'webm' };
}

async function recordVideo() {
  if (!V.check?.ok) return;
  pauseVideo();
  const btn = $('#v-record'); btn.disabled = true;
  const out = $('#v-result'); out.innerHTML = `<p class="note">Recording ${fmtTime(V.plan.total)} of video in real time. Keep this tab open… <b id="v-pct">0%</b></p>`;
  try {
    const { blob, ext } = await renderVideoBlob(V.plan, V.music, V.buffer, (p) => { const e = $('#v-pct'); if (e) e.textContent = Math.min(100, Math.round(p * 100)) + '%'; });
    const name = `${slug(sceneTitle(S.pages[0]))}-invitation.${ext}`;
    showResult(out, blob, name, 'video', ext === 'webm' ? 'This browser records WebM, not MP4. WhatsApp on Android and most computers play it; for iPhone, open the studio in Safari to get an MP4.' : '');
  } catch (e) {
    console.error(e); out.innerHTML = `<p class="gate bad">${esc(e.message || 'The video could not be recorded.')}</p>`;
  }
  btn.disabled = false;
}

/** Short reveal used by Preview. */
function playReveal(cv, scene, k) {
  const plan = buildPlan(scene, 'reveal', 0.8);
  const ctx = cv.getContext('2d'), t0 = performance.now();
  const end = Math.min(plan.total, plan.scenes[0].lastIn + 1);
  const tick = () => {
    const T = (performance.now() - t0) / 1000;
    if ($('#m-preview').hidden) return;
    drawFrame(ctx, plan, Math.min(T, end), k);
    if (T < end) requestAnimationFrame(tick);
  };
  tick();
}
