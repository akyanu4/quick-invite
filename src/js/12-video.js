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
      const inGroup = keep(el) || (el.type === 'decor' && !el.inFlow && !!DECOR[el.kind]?.picture); // painted ornaments are part of the background: on every step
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
    // calligraphy waits with the words (it is part of them): on a page that holds its words back while the
    // background plays (a card unfolding), it would otherwise float over the moving picture from the start
    free.forEach((e) => t0.set(e.id, e.inFlow || e.story === 'art' ? 0.2 + delay : 0.2));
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
  linkOrnaments(scenes);
  return { scenes, total: t, mode, pace, format: scene.format };
}

/** Painted ornaments that stay where they are from one step or page to the next (a frame of roses, urns, lanterns)
 *  are part of the background: they neither leave nor arrive again at the change, so the card never goes blank
 *  around an animation that keeps playing (a glitter fountain). Marks each scene's ornaments held in and held out. */
const ornKey = (e) => `${e.kind}|${Math.round(e.x)}|${Math.round(e.y)}|${Math.round(e.w)}`;
const isPainted = (e) => e.type === 'decor' && !e.inFlow && !e.hidden && !!DECOR[e.kind]?.picture;
function linkOrnaments(scenes) {
  const keys = scenes.map((sc) => new Set(sc.sub.elements.filter(isPainted).map(ornKey)));
  scenes.forEach((sc, i) => { sc.ornIn = i ? keys[i - 1] : null; sc.ornOut = i < scenes.length - 1 ? keys[i + 1] : null; });
}

/**
 * The video for the whole invitation. One page: the automatic story (or a single reveal).
 * Several pages: each page is one scene, shown as the person arranged it, with its own
 * background or animation and its own length; backgrounds cross-fade between pages.
 */
function buildProjectPlan(pages, mode, pace) {
  assignVideoLanes(pages); // consecutive pages on the same part of a video: their own players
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
  linkOrnaments(scenes);
  // a page's picture (camera, video, particles, light) starts moving when the transition into it begins: `lead` s
  // before the page; its words keep their own timing (they never appear half-way through an entrance)
  scenes.forEach((s, i) => { const prev = scenes[i - 1], tr = prev?.sub.transition; s.lead = tr && TRANSITIONS[tr.id] ? clamp(+tr.dur || 1.1, 0.4, 3) : 0; });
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
    const pfId = picFx(sc.sub, el), pf = PIC_FX[pfId];
    // a painted ornament that was already there on the step before stays (no second entrance), and one that is
    // still there on the next step doesn't leave; its loop runs on the video's clock so a swing never jumps
    // what drops in (roses, lanterns) drops again on every change; the frame, urns and pavilion hold
    const held = isPainted(el) && !['drop', 'grow_tl', 'grow_tr'].includes(pfId) ? ornKey(el) : null, heldIn = held && sc.ornIn?.has(held), heldOut = held && sc.ornOut?.has(held);
    let an = heldIn ? { a: 1 } : pf.anim(clamp(t / pf.dur, 0, 1), Math.max(0, t));
    // the loop: photos and videos always; ornaments only when one is chosen for them (a lantern's swing)
    if ((heldIn || t >= pf.dur) && (el.type === 'media' || (el.type === 'decor' && PIC_LOOP[el.fxLoop]))) an = mergeAnim(an, PIC_LOOP[picLoop(sc.sub, el)].anim(held ? (sc.start || 0) + u : t - pf.dur));
    an = scaleAnim(mergeAnim(an, heldOut ? null : ex), K, D);
    an.a = (an.a ?? 1) * (t < 0 && !heldIn ? 0 : 1);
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
  const u = T - sc.start, pu = u + (sc.lead || 0); // u: the words' clock; pu: the picture's (started with the transition in)
  const { W, H } = FORMATS[plan.format];
  const p = scenePalette(sc.sub);
  const still = sc.sub.motion === 'video'; // story pages (videos and films): the background is the motion
  const ck = cameraAt(sc.sub, pu), cp = cameraPresetAt(sc.sub, pu, sc.dur + (sc.lead || 0));
  const cam = ck || cp ? { z: (ck?.z ?? 1) * (cp?.z ?? 1), x: (ck?.x || 0) + (cp?.x || 0), y: (ck?.y || 0) + (cp?.y || 0), blur: cp?.blur || 0 } : null;
  const zoom = (still ? 1 : 1 + 0.035 * clamp(T / plan.total, 0, 1)) * (cam?.z ?? 1);
  renderScene(c, sc.sub, { scale, zoom, pan: cam ? [cam.x || 0, cam.y || 0] : null, camBlur: cam?.blur || 0, time: pu, dur: sc.dur + (sc.lead || 0), only: plan._only, anim: animFor(sc, u), under: still || (sc.sub.objects || []).length ? null : (cx) => particles(cx, plan, T, p.line || p.accent || '#C9A45C', W, H) });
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
/** A page's picture clock that slows to a stop at `hold` seconds (over SETTLE s, no jolt); no hold: unchanged. */
const SETTLE = 1.4;
function settle(u, hold) {
  if (hold == null || u <= hold - SETTLE / 2) return u;
  const s = hold - SETTLE / 2, x = Math.min(u - s, SETTLE);
  return s + x - (x * x) / (2 * SETTLE);
}
/** How fast the picture clock runs at u (1 before settling, 0 once stopped). */
function settleSpeed(u, hold) {
  if (hold == null || u <= hold - SETTLE / 2) return 1;
  return Math.max(0, 1 - (u - (hold - SETTLE / 2)) / SETTLE);
}
function videoTargets(plan, T) {
  const out = new Map();
  const scs = plan.scenes;
  let i = scs.findIndex((s) => T < s.start + s.dur); if (i < 0) i = scs.length - 1;
  const add = (sc, next = false) => {
    const u = T - sc.start + (sc.lead || 0); // the picture's clock: a page's video starts with the transition into it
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
      // speed 1: the clip plays at its own pace and stops on its last frame (a card that settles, then the words);
      // otherwise a short clip is slowed to fill its page
      const seg = m.until != null ? m.until - from : Infinity, rate = m.speed === 1 ? 1 : seg < sc.dur ? Math.max(0.5, seg / sc.dur) : 1;
      // past the end of its part (a part shorter than the page even at half speed): it holds its last frame
      // hold: the picture eases to a stop that many seconds into the page (drifting dust settles while the words show)
      const end = Math.min(d, m.until ?? d) - 0.04, raw = from + settle(Math.max(0, u), m.hold) * rate;
      // while it settles the player slows with the clock, and once it has stopped it holds its frame (a player left at
      // full speed was pulled back every 0.3 s: a jump, over and over)
      const sp = settleSpeed(Math.max(0, u), m.hold);
      if (m.from != null) out.set(key, { t: clamp(raw, 0, end), exact: true, waiting: u < 0, held: raw >= end || sp < 0.12, rate: rate * Math.max(sp, 0.12) });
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
  // every player stands still in the HD render: one left playing (a second copy of a part, for the next page)
  // ran on between frames and was pulled back each frame: frames out of order, a flicker at page changes
  for (const v of MEDIA.videos.values()) if (!v.paused) v.pause();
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
/** Paused at T: every background video shows its frame for T and stays still (after a jump on the timeline). */
function holdVideosAt(targets) {
  for (const [key, v] of MEDIA.videos) if (key.includes('|') && !v.paused) v.pause();
  for (const [key, { t, exact }] of targets) {
    if (!exact) continue;
    const v = MEDIA.videos.get(key); if (!v) continue;
    if (!v.paused) v.pause();
    if (Math.abs(t - v.currentTime) > 0.02) { try { v.currentTime = t; } catch {} }
  }
}

function nudgeVideos(targets) {
  let ready = true;
  for (const [key, v] of MEDIA.videos) if (key.includes('|') && !targets.has(key) && !v.paused) v.pause();
  for (const [key, { t, exact: pinned, waiting, held, rate = 1 }] of targets) {
    if (!pinned) continue;
    const v = MEDIA.videos.get(key); if (!v) continue;
    if (Math.abs(v.playbackRate - rate) > 0.01) v.playbackRate = rate;
    const ahead = t - v.currentTime;
    if (held) { // the end of this page's part of the video: stay on its last frame (before, it played on into the next
      // part and was pulled back every 0.3 s: a stutter in the last second of the page)
      if (!v.paused) v.pause();
      if (Math.abs(ahead) > 0.06 && !v.seeking) { try { v.currentTime = t; } catch {} }
      continue;
    }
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

// ── music: built-in tracks (synthesised here, the same in the preview, the browser recording and the HD render),
// or the person's own song (from a chosen start point, at a chosen volume) ──
const MUSIC = {
  pad: { name: 'Soft strings', level: 0.22 },
  piano: { name: 'Gentle piano', level: 0.42 },
  festive: { name: 'Festive rhythm', level: 0.28 },
  ambient: { name: 'Dreamy ambient', level: 0.26 },
};
const musicKind = (k) => (k === 'upload' || k === 'file' ? 'upload' : MUSIC[k] ? k : 'pad');
/** Starts the soundtrack at the context's current time for dur seconds; returns a stop function.
 *  opts: { start (s into the song), vol (0.1–1) } for an own song. */
function startMusic(actx, dest, kind, buffer, dur, opts = {}) {
  kind = musicKind(kind);
  const now = actx.currentTime + 0.05, own = kind === 'upload';
  const level = own ? 0.9 * clamp(+opts.vol || 1, 0.1, 1) : MUSIC[kind].level;
  const master = actx.createGain(); master.gain.setValueAtTime(0, now);
  master.gain.linearRampToValueAtTime(level, now + (own ? 1 : 1.5));
  master.gain.setValueAtTime(level, now + Math.max(1.6, dur - 2));
  master.gain.linearRampToValueAtTime(0, now + dur);
  master.connect(dest);
  const nodes = [], hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const tone = (type, m, st, len, peak, attack = 0.02, to = master, det = 0) => { // one note with an envelope
    const o = actx.createOscillator(); o.type = type; o.frequency.value = hz(m); o.detune.value = det;
    const g = actx.createGain(); g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(peak, st + attack); g.gain.exponentialRampToValueAtTime(0.0004, st + len);
    o.connect(g); g.connect(to); o.start(st); o.stop(st + len + 0.05); nodes.push(o);
  };
  if (own && buffer) {
    const src = actx.createBufferSource(); src.buffer = buffer;
    const from = clamp(+opts.start || 0, 0, Math.max(0, buffer.duration - 1));
    src.loop = true; src.loopStart = from; src.loopEnd = buffer.duration; // a song shorter than the video goes round from the start point
    src.connect(master); src.start(now, from); src.stop(now + dur + 0.1); nodes.push(src);
  } else if (kind === 'pad') {
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.connect(master);
    const chords = [[62, 66, 69, 74], [59, 62, 66, 71], [55, 59, 62, 67], [57, 61, 64, 69]]; // D, Bm, G, A
    for (let t = 0, n = 0; t < dur; t += 4, n++) {
      const ch = chords[n % 4];
      for (const m of ch) for (const det of [-4, 4]) {
        const o = actx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(m - 12); o.detune.value = det;
        const g = actx.createGain(); const st = now + t;
        g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(0.05, st + 1.4); g.gain.linearRampToValueAtTime(0.0, st + 4.8);
        o.connect(g); g.connect(lp); o.start(st); o.stop(st + 5); nodes.push(o);
      }
      for (let k = 0; k < 4; k++) tone('sine', ch[k % ch.length] + 12, now + t + k, 1.6, 0.035); // a quiet bell arpeggio
    }
  } else if (kind === 'piano') {
    // I–vi–IV–V in D at 72 bpm: a low root, broken chords in eighths, a slow melody on top
    const beat = 60 / 72, bar = beat * 4;
    const prog = [[50, [62, 66, 69]], [47, [59, 62, 66]], [43, [55, 59, 62]], [45, [57, 61, 64]]];
    const tune = [74, 73, 71, 69, 71, 74, 76, 73];
    for (let t = 0, n = 0; t < dur; t += bar, n++) {
      const [root, ch] = prog[n % 4];
      tone('triangle', root, now + t, bar * 0.95, 0.09, 0.01);
      for (let k = 0; k < 8; k++) tone('triangle', ch[[0, 1, 2, 1, 0, 1, 2, 1][k]] + (k > 3 ? 12 : 0), now + t + (k * beat) / 2, 1.4, 0.045, 0.008);
      tone('sine', tune[n % tune.length], now + t, bar * 0.9, 0.06, 0.01);
      if (n % 2) tone('sine', tune[(n + 3) % tune.length], now + t + beat * 2, bar * 0.45, 0.045, 0.01);
    }
  } else if (kind === 'festive') {
    // a dholak-like beat (low drum, a bright tap) with a plucked pentatonic tune, 100 bpm
    const beat = 0.6, noise = actx.createBuffer(1, Math.round(actx.sampleRate * 0.25), actx.sampleRate), nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = ((i * 7919) % 2003) / 1001.5 - 1; // fixed "noise": the same every time
    const drum = (st, f0, peak) => { const o = actx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f0, st); o.frequency.exponentialRampToValueAtTime(f0 * 0.45, st + 0.18);
      const g = actx.createGain(); g.gain.setValueAtTime(peak, st); g.gain.exponentialRampToValueAtTime(0.0005, st + 0.3); o.connect(g); g.connect(master); o.start(st); o.stop(st + 0.32); nodes.push(o); };
    const tap = (st, peak) => { const b = actx.createBufferSource(); b.buffer = noise; const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 1.2;
      const g = actx.createGain(); g.gain.setValueAtTime(peak, st); g.gain.exponentialRampToValueAtTime(0.0005, st + 0.09); b.connect(f); f.connect(g); g.connect(master); b.start(st); b.stop(st + 0.1); nodes.push(b); };
    const pent = [62, 64, 66, 69, 71, 74, 76, 78], lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.connect(master);
    const phrase = [0, 2, 3, 4, 3, 2, 1, 0, 2, 4, 5, 4, 3, 2, 3, -1];
    for (let t = 0, n = 0; t < dur; t += beat * 4, n++) {
      for (let k = 0; k < 8; k++) { const st = now + t + (k * beat) / 2; if ([0, 3, 4].includes(k)) drum(st, 110, 0.5); if ([2, 6].includes(k)) tap(st, 0.18); if ([5, 7].includes(k)) tap(st, 0.09); }
      for (let k = 0; k < 4; k++) { const i = phrase[(n * 4 + k) % phrase.length]; if (i >= 0) tone('sawtooth', pent[i], now + t + k * beat, 0.7, 0.05, 0.005, lp); }
      if (n % 2 === 0) tone('triangle', 50, now + t, beat * 3.6, 0.08, 0.02);
    }
  } else if (kind === 'ambient') {
    // slow open fifths that swell and fade, a filter that drifts, a few high bells
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(700, now); lp.connect(master);
    for (let t = 0; t < dur; t += 8) lp.frequency.linearRampToValueAtTime(t % 16 ? 700 : 1600, now + t + 8);
    const roots = [50, 45, 47, 43];
    for (let t = 0, n = 0; t < dur; t += 8, n++) {
      for (const [m, det] of [[roots[n % 4], -6], [roots[n % 4] + 7, 5], [roots[n % 4] + 12, -3], [roots[n % 4] + 16, 4]]) {
        const o = actx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(m); o.detune.value = det;
        const g = actx.createGain(), st = now + t; g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(0.07, st + 3.5); g.gain.linearRampToValueAtTime(0, st + 10);
        o.connect(g); g.connect(lp); o.start(st); o.stop(st + 10.1); nodes.push(o);
      }
      for (const [k, i] of [[1.5, 0], [4.5, 1], [6, 2]]) tone('sine', [86, 81, 83, 79][(n + i) % 4], now + t + k, 3, 0.03, 0.01);
    }
  }
  return () => { try { master.gain.cancelScheduledValues(actx.currentTime); master.gain.setValueAtTime(0, actx.currentTime); nodes.forEach((n) => { try { n.stop(); } catch {} }); master.disconnect(); } catch {} };
}

const V = { endCard: true, plan: null, mode: 'story', pace: 1, music: 'pad', buffer: null, musicFile: null, musicStart: 0, musicVol: 1, playing: false, t: 0, raf: 0, actx: null, stopMusic: null, blobUrl: null };

function openVideo() {
  tidyStoryPages(S.pages);
  if (!S.scene) return;
  openModal('m-video');
  $('#v-result').innerHTML = '';
  $$('#v-mode button').forEach((b) => { b.classList.toggle('on', b.dataset.mode === V.mode); b.onclick = () => { V.mode = b.dataset.mode; $$('#v-mode button').forEach((x) => x.classList.toggle('on', x === b)); rebuildVideo(); }; });
  $$('#v-pace button').forEach((b) => { b.classList.toggle('on', +b.dataset.pace === V.pace); b.onclick = () => { V.pace = +b.dataset.pace; $$('#v-pace button').forEach((x) => x.classList.toggle('on', x === b)); rebuildVideo(); }; });
  const ms = $('#v-music'), replay = () => { if (V.playing) { pauseVideo(); playVideo(); } };
  const own = () => { // start point and volume of an own song
    const box = $('#v-own'); box.hidden = V.music !== 'upload' || !V.buffer; if (box.hidden) return;
    const max = Math.max(0, Math.floor(V.buffer.duration - 5)), fmt = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
    box.innerHTML = `<label class="field"><span>Start the song at <b id="v-st">${fmt(V.musicStart)}</b> <small class="muted">of ${fmt(V.buffer.duration)}</small></span><input type="range" id="v-start" min="0" max="${max}" step="1" value="${Math.min(V.musicStart, max)}"></label>
      <label class="field"><span>Volume <b id="v-vl">${Math.round(V.musicVol * 100)}%</b></span><input type="range" id="v-vol" min="10" max="100" step="5" value="${Math.round(V.musicVol * 100)}"></label>
      <p class="note">It fades in at the start and out at the end, in the preview and in the HD video. Use music you have the right to share.</p>`;
    $('#v-start').oninput = (e) => { V.musicStart = +e.target.value; $('#v-st').textContent = fmt(V.musicStart); };
    $('#v-vol').oninput = (e) => { V.musicVol = +e.target.value / 100; $('#v-vl').textContent = e.target.value + '%'; };
    $('#v-start').onchange = replay; $('#v-vol').onchange = replay;
  };
  const fill = () => {
    ms.innerHTML = `<option value="none">No music</option>${Object.entries(MUSIC).map(([k, m]) => `<option value="${k}">${m.name} (built in)</option>`).join('')}${V.musicFile ? `<option value="upload">My song: ${esc(V.musicFile.name.slice(0, 40))}</option>` : ''}<option value="pick">Upload your own song…</option>`;
    ms.value = V.music; own();
  };
  ms.onchange = () => { if (ms.value === 'pick') { ms.value = V.music; $('#v-music-file').click(); } else { V.music = ms.value; own(); replay(); } };
  $('#v-music-file').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (f.size > 15 * 1024 * 1024) return toast('That song is larger than 15 MB. Use a smaller file (an MP3 works best).', 'bad');
    try { V.actx = V.actx || new AudioContext(); V.buffer = await V.actx.decodeAudioData(await f.arrayBuffer()); V.musicFile = f; V.music = 'upload'; V.musicStart = 0; V.musicVol = 1; toast(`Music: ${f.name}`); fill(); replay(); }
    catch { toast('That audio file could not be read.', 'bad'); }
  };
  fill();
  $('#v-play').onclick = () => (V.playing ? pauseVideo() : playVideo());
  // jumping: tap or drag the bar; previous / next page; 5 seconds back / forward; ← → and space on a keyboard
  const bar = $('#v-seek');
  const at = (e) => { const r = bar.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * V.plan.total; };
  bar.onpointerdown = (e) => {
    if (!V.plan) return; e.preventDefault(); bar.setPointerCapture(e.pointerId);
    const was = V.playing; if (was) pauseVideo(); vSeek(at(e));
    bar.onpointermove = (ev) => vSeek(at(ev));
    bar.onpointerup = bar.onpointercancel = () => { bar.onpointermove = bar.onpointerup = bar.onpointercancel = null; if (was) playVideo(); };
  };
  bar.onkeydown = (e) => { if (e.key === 'Home') { e.preventDefault(); vSeek(0); } if (e.key === 'End') { e.preventDefault(); vSeek(V.plan.total); } };
  $('#v-prev').onclick = () => vPage(-1); $('#v-next').onclick = () => vPage(1);
  $('#v-back5').onclick = () => vSeek(V.t - 5); $('#v-fwd5').onclick = () => vSeek(V.t + 5);
  if (!V.keys) { V.keys = true; document.addEventListener('keydown', (e) => {
    const m = $('#m-video'); if (!m || m.hidden || !V.plan || e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); vSeek(V.t - 5); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); vSeek(V.t + 5); }
    else if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); V.playing ? pauseVideo() : playVideo(); }
  }); }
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
  drawFrame(cv.getContext('2d'), V.plan, V.t, k); updateVBar(); vMarks();
  const q = checkPlan(V.plan);
  V.check = q;
  const score = Math.round(q.scenes.reduce((s, x) => s + x.score, 0) / q.scenes.length);
  $('#v-checks').innerHTML = `<p class="note" style="margin-top:12px"><b>${S.pages.length > 1 ? S.pages.length + ' pages' : q.scenes.length + ' scene' + (q.scenes.length > 1 ? 's' : '')} · ${fmtTime(V.plan.total)}</b> · average layout score ${score}</p>` + q.scenes.map((s) => `<div class="issue ${s.critical.length ? 'critical' : s.warn.length ? 'warn' : 'info'}" style="grid-template-columns:auto 1fr auto">${icon(s.critical.length || s.warn.length ? 'alert' : 'check', 16)}<span><b>${esc(s.name)}</b> · ${s.dur.toFixed(1)}s${s.critical.length ? '<br>' + s.critical.map(esc).join('<br>') : ''}${s.warn.length ? '<br>' + s.warn.map(esc).join('<br>') : ''}</span><b>${s.score}</b></div>`).join('');
  $('#v-record').disabled = !q.ok;
  $('#v-hd').disabled = !q.ok;
  if (!q.ok) $('#v-checks').insertAdjacentHTML('beforeend', '<p class="note">Fix the problems above in the editor (Check tab) to enable the video.</p>');
}

function fmtTime(s) { s = Math.max(0, s); return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }
function updateVBar() { $('#v-prog').style.width = (V.t / V.plan.total) * 100 + '%'; const sk = $('#v-seek'); if (sk) { sk.setAttribute('aria-valuenow', Math.round(V.t)); sk.setAttribute('aria-valuemax', Math.round(V.plan.total)); sk.setAttribute('aria-valuetext', `${fmtTime(V.t)} of ${fmtTime(V.plan.total)}`); } $('#v-time').textContent = `${fmtTime(V.t)} / ${fmtTime(V.plan.total)}`; $('#v-play').innerHTML = icon(V.playing ? 'pause' : 'play'); }

function playVideo() {
  if (V.recording) return;
  if (V.t >= V.plan.total - 0.05) V.t = 0;
  V.playing = true;
  try {
    if (V.music !== 'none') { V.actx = V.actx || new AudioContext(); V.actx.resume(); V.stopMusic = startMusic(V.actx, V.actx.destination, V.music, V.buffer, V.plan.total - V.t, { start: V.musicStart + V.t, vol: V.musicVol }); }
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
/** Jump the preview to T (seconds). While playing it carries on from there (music too); while paused it shows that
 *  moment, redrawn a few times as the background videos land on their frame. */
function vSeek(T) {
  if (!V.plan || V.recording) return;
  const was = V.playing; if (was) pauseVideo();
  V.t = clamp(T, 0, V.plan.total - 0.01);
  const ctx = $('#vcv').getContext('2d');
  clearTimeout(V.seekRedraw);
  if (was) { nudgeVideos(videoTargets(V.plan, V.t)); return playVideo(); }
  holdVideosAt(videoTargets(V.plan, V.t)); drawFrame(ctx, V.plan, V.t, V.k); updateVBar();
  let n = 0; const again = () => { if (V.playing || !V.plan) return; drawFrame(ctx, V.plan, V.t, V.k); if (++n < 8) V.seekRedraw = setTimeout(again, 120); };
  V.seekRedraw = setTimeout(again, 120);
}
/** Where each page starts (for previous / next page and the marks on the bar). */
const vPageStarts = () => (V.plan?.scenes || []).map((s) => s.start);
function vPage(dir) {
  const st = vPageStarts(); if (!st.length) return;
  if (dir < 0) { const i = st.findLastIndex((s) => s < V.t - 1); vSeek(i >= 0 ? st[i] : 0); } // within the first second of a page: the page before
  else { const n = st.find((s) => s > V.t + 0.05); vSeek(n ?? V.plan.total - 0.01); }
}
function vMarks() {
  const m = $('#v-marks'); if (!m || !V.plan) return;
  m.innerHTML = vPageStarts().slice(1).map((s) => `<b style="left:${(s / V.plan.total) * 100}%"></b>`).join('');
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
    stop = startMusic(actx, dest, music, buffer, plan.total, { start: V.musicStart, vol: V.musicVol });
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
  // recording shares the background videos with the preview: no playing or jumping until it's done
  const lock = (on) => { V.recording = on; ['#v-play', '#v-prev', '#v-back5', '#v-fwd5', '#v-next'].forEach((q) => { const b = $(q); if (b) b.disabled = on; }); $('#v-seek')?.classList.toggle('off', on); };
  lock(true);
  const out = $('#v-result'); out.innerHTML = `<p class="note">Recording ${fmtTime(V.plan.total)} of video in real time. Keep this tab open… <b id="v-pct">0%</b></p>`;
  try {
    const { blob, ext } = await renderVideoBlob(V.plan, V.music, V.buffer, (p) => { const e = $('#v-pct'); if (e) e.textContent = Math.min(100, Math.round(p * 100)) + '%'; });
    const name = `${slug(projectTitle(S.pages))}-invitation.${ext}`;
    showResult(out, blob, name, 'video', ext === 'webm' ? 'This browser records WebM, not MP4. WhatsApp on Android and most computers play it; for iPhone, open the studio in Safari to get an MP4.' : '');
  } catch (e) {
    console.error(e); out.innerHTML = `<p class="gate bad">${esc(e.message || 'The video could not be recorded.')}</p>`;
  }
  btn.disabled = false; lock(false);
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
if (typeof window !== 'undefined') (window.QI_DEBUG ||= {}).videoTargets = videoTargets; // for checks and tests
