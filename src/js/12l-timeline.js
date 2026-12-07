// ───────────────────────────── Effects Factory, phase 1: the timeline ─────────────────────────────
// A panel under the editor (toolbar → Timeline): one track for the camera and one per layer (top of the list = drawn
// last = in front). Each track shows the layer's entrance (gold), its time on screen, the exit (rose) and its
// keyframes (diamonds). Drag the playhead to scrub: the editor canvas shows that exact frame, through the same
// code as the HD video. Drag an entrance bar to move when it starts. The right side edits the selected layer:
// effect controls (start, delay, speed, intensity, direction) and keyframes at the playhead.

const TL = { open: false, T: 0, playing: false, raf: 0, sel: null, plan: null, t0: 0 };
const TL_PX = 90; // pixels per second

function tlPlan() { TL.plan = buildProjectPlan([S.scene], 'reveal', 1); return TL.plan; }
const tlLayers = () => S.scene.elements.slice().reverse(); // front first

function openTimeline() {
  TL.open = !TL.open;
  let p = $('#timeline');
  if (!TL.open) { p?.remove(); document.body.classList.remove('tl-open'); cancelAnimationFrame(TL.raf); TL.playing = false; fitStage(); return; }
  if (!p) { p = h(`<section id="timeline" aria-label="Timeline"></section>`); document.body.appendChild(p); }
  document.body.classList.add('tl-open');
  TL.sel = S.sel ? S.sel : 'camera'; TL.T = 0;
  fitStage(); // the card shrinks to sit above the timeline
  renderTimeline();
}

function tlFrame() { // the exact frame at the playhead on the editor canvas
  const cv = $('#cv'); if (!cv || !TL.plan) return;
  const { W } = FORMATS[S.scene.format];
  try { nudgeVideos(videoTargets(TL.plan, TL.T)); drawFrame(cv.getContext('2d'), TL.plan, TL.T, cv.width / W); } catch {}
  const ph = $('#tl-head'); if (ph) ph.style.left = `${TL.T * TL_PX}px`;
  const tt = $('#tl-time'); if (tt) tt.textContent = `${TL.T.toFixed(2)} s / ${TL.plan.total.toFixed(1)} s`;
}

function renderTimeline() {
  const p = $('#timeline'); if (!p) return;
  const plan = tlPlan(), sc = plan.scenes[0], dur = plan.total, widthPx = Math.ceil(dur * TL_PX) + 40;
  p.innerHTML = '';
  const bar = h(`<div class="tl-bar"><button class="btn ghost sm" data-k="play">${icon('play', 14)}Play</button><span id="tl-time"></span><span class="tl-hint">Drag the playhead to scrub · drag a gold bar to move an entrance · ◆ adds a keyframe at the playhead</span><button class="icon-btn" data-k="close" aria-label="Close timeline">${icon('close', 16)}</button></div>`);
  $('[data-k=close]', bar).onclick = openTimeline;
  $('[data-k=play]', bar).onclick = () => tlPlay();
  p.appendChild(bar);
  const wrap = h(`<div class="tl-wrap"><div class="tl-tracks"><div class="tl-names"></div><div class="tl-lanes"><div class="tl-ruler"></div><div class="tl-rows"></div><div id="tl-head"></div></div></div><div class="tl-props"></div></div>`);
  p.appendChild(wrap);
  const names = $('.tl-names', wrap), lanes = $('.tl-lanes', wrap), rows = $('.tl-rows', wrap), ruler = $('.tl-ruler', wrap);
  lanes.style.width = `${widthPx}px`;
  for (let s = 0; s <= dur; s += 1) ruler.appendChild(h(`<span style="left:${s * TL_PX}px">${s}s</span>`));
  names.appendChild(h(`<div class="tl-name tl-ruler-pad"></div>`));
  // scrub: click or drag on the ruler/lanes background
  const scrub = (ev) => { const r = lanes.getBoundingClientRect(); TL.T = clamp((ev.clientX - r.left) / TL_PX, 0, dur - 0.001); tlFrame(); renderProps(); };
  ruler.addEventListener('pointerdown', (ev) => { scrub(ev); const mv = (e) => scrub(e); window.addEventListener('pointermove', mv); window.addEventListener('pointerup', () => window.removeEventListener('pointermove', mv), { once: true }); });
  // tracks
  const track = (id, label, el) => {
    const nm = h(`<div class="tl-name ${TL.sel === id ? 'on' : ''}"><span>${esc(label)}</span></div>`);
    if (el) {
      const eye = h(`<button class="tl-ic ${el.hidden ? 'off' : ''}" title="Show or hide">${el.hidden ? '○' : '●'}</button>`), lock = h(`<button class="tl-ic ${el.locked ? 'on' : ''}" title="Lock (can't be moved on the card)">${el.locked ? '🔒' : '🔓'}</button>`);
      eye.onclick = (e) => { e.stopPropagation(); el.hidden = !el.hidden; S.dirty = true; renderTimeline(); tlFrame(); };
      lock.onclick = (e) => { e.stopPropagation(); el.locked = !el.locked; S.dirty = true; renderTimeline(); };
      nm.prepend(lock); nm.prepend(eye);
    }
    nm.onclick = (e) => { // Ctrl/Shift-click: choose several layers (their entrances then move together)
      if (el && (e.ctrlKey || e.metaKey || e.shiftKey)) { if (S.sel && S.sel !== el.id && S.scene.elements.some((x) => x.id === S.sel)) LY.multi.add(S.sel); LY.multi.has(el.id) ? LY.multi.delete(el.id) : LY.multi.add(el.id); }
      else LY.multi.clear();
      TL.sel = id; if (el) S.sel = el.id; renderTimeline();
    };
    if (el && LY.multi.has(el.id)) nm.classList.add('multi');
    if (el?.label) $('span', nm).textContent = el.label.slice(0, 22);
    names.appendChild(nm);
    const row = h(`<div class="tl-row ${TL.sel === id ? 'on' : ''}"></div>`);
    rows.appendChild(row);
    return row;
  };
  // the camera
  const camRow = track('camera', 'Camera', null);
  for (const [prop, list] of Object.entries(S.scene.camera?.keys || {})) for (const k of list || []) camRow.appendChild(h(`<i class="tl-key" style="left:${k.t * TL_PX}px" title="${CAM_PROPS[prop]?.label} ${k.v} at ${k.t}s"></i>`));
  // the layers (their entrance starts and ends are snap points for dragging)
  const edges = [];
  for (const el of tlLayers()) {
    const label = el.type === 'text' ? (el.text.split('\n')[0] || '(empty line)').slice(0, 22) : el.type === 'media' ? 'Picture' : el.type === 'photo' ? 'Photo' : el.kind || el.type;
    const row = track(el.id, label, el);
    const s = sc.t0.get(el.id);
    if (s != null && !el.hidden) {
      const o = optOf(el), d = (el.type === 'text' ? fxDur(fxOf(S.scene, el), el) : FADE_IN) / Math.max(0.2, o.speed);
      edges.push({ id: el.id, s, e: s + d });
      const ent = h(`<div class="tl-ent" style="left:${s * TL_PX}px;width:${Math.max(8, d * TL_PX)}px" title="Entrance: drag to move (snaps to other layers; hold Alt to move freely)"></div>`);
      row.appendChild(h(`<div class="tl-on" style="left:${(s + d) * TL_PX}px;width:${Math.max(0, (sc.dur - FADE_OUT - s - d) * TL_PX)}px"></div>`));
      row.appendChild(h(`<div class="tl-out" style="left:${(sc.dur - FADE_OUT) * TL_PX}px;width:${FADE_OUT * TL_PX}px" title="Exit"></div>`));
      row.appendChild(ent);
      ent.addEventListener('pointerdown', (ev) => { // drag the entrance to a new start time
        ev.preventDefault(); ev.stopPropagation(); TL.sel = el.id; S.sel = el.id;
        const x0 = ev.clientX, s0 = s;
        // the chosen layers move together, each keeping its own offset
        const group = LY.multi.has(el.id) ? S.scene.elements.filter((x) => LY.multi.has(x.id) && x !== el) : [];
        const g0 = new Map(group.map((x) => [x, sc.t0.get(x.id) ?? layerStart(x)]));
        // snap points: other layers' entrance starts and ends, the start, and the playhead (within 8 px; Alt: none)
        const own = new Set([el.id, ...group.map((x) => x.id)]), dEl = (edges.find((x) => x.id === el.id)?.e ?? s0) - s0;
        const pts = [0, TL.T, ...edges.filter((x) => !own.has(x.id)).flatMap((x) => [x.s, x.e])];
        let guide = $('.tl-snap', lanes); if (!guide) { guide = h('<div class="tl-snap" hidden></div>'); lanes.appendChild(guide); }
        const mv = (e) => {
          let d = Math.max(-Math.min(s0, ...g0.values()), (e.clientX - x0) / TL_PX);
          guide.hidden = true;
          if (!e.altKey) {
            let best = null;
            for (const p of pts) for (const off of [0, dEl]) { const nd = p - off - s0, gap = Math.abs(nd - d) * TL_PX; if (gap <= 8 && (!best || gap < best.gap)) best = { nd, gap, at: p }; }
            if (best && s0 + best.nd >= 0) { d = best.nd; guide.hidden = false; guide.style.left = `${best.at * TL_PX}px`; }
          }
          const ns = s0 + d;
          ent.style.left = `${ns * TL_PX}px`; el.fxOpt = { ...(el.fxOpt || {}), start: Math.round(ns * 20) / 20 };
          for (const [x, t] of g0) setLayerStart(x, t + d);
        };
        const up = () => { window.removeEventListener('pointermove', mv); guide.hidden = true; S.dirty = true; renderTimeline(); tlFrame(); };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up, { once: true });
      });
    }
    for (const [prop, list] of Object.entries(el.keys || {})) for (const k of list || []) row.appendChild(h(`<i class="tl-key" style="left:${k.t * TL_PX}px" title="${KEY_PROPS[prop]?.label} ${k.v} at ${k.t}s"></i>`));
  }
  renderProps();
  tlFrame();
}

/** Right side: the selected track's settings and keyframes at the playhead. */
function renderProps() {
  const box = $('#timeline .tl-props'); if (!box) return;
  box.innerHTML = '';
  const isCam = TL.sel === 'camera', el = isCam ? null : S.scene.elements.find((e) => e.id === TL.sel);
  if (!isCam && !el) { box.appendChild(h(`<p class="note">Choose a track.</p>`)); return; }
  const target = isCam ? (S.scene.camera = S.scene.camera || {}) : el, props = isCam ? CAM_PROPS : KEY_PROPS;
  box.appendChild(h(`<b>${isCam ? 'Camera' : 'Layer'}</b>`));
  if (!isCam) {
    const o = optOf(el), sc = TL.plan.scenes[0];
    const f = h(`<div class="tl-opts">
      <label>Starts at <input type="number" step="0.05" min="0" data-o="start" value="${o.start ?? ''}" placeholder="${(sc.t0.get(el.id) ?? 0).toFixed(2)}"> s</label>
      <label>Delay <input type="number" step="0.05" data-o="delay" value="${o.delay}"> s</label>
      <label>Speed <input type="number" step="0.1" min="0.2" max="4" data-o="speed" value="${o.speed}">×</label>
      <label>Intensity <input type="number" step="0.1" min="0" max="3" data-o="intensity" value="${o.intensity}">×</label>
      <label>Direction <select data-o="dir"><option value="1" ${o.dir > 0 ? 'selected' : ''}>As designed</option><option value="-1" ${o.dir < 0 ? 'selected' : ''}>Flipped</option></select></label>
    </div>`);
    $$('[data-o]', f).forEach((inp) => { inp.onchange = () => {
      const k = inp.dataset.o, v = inp.value === '' ? null : +inp.value;
      el.fxOpt = { ...(el.fxOpt || {}), [k]: v }; if (k === 'start' && v == null) delete el.fxOpt.start;
      S.dirty = true; renderTimeline();
    }; });
    box.appendChild(f);
  }
  box.appendChild(h(`<div class="tl-sub">Keyframes at ${TL.T.toFixed(2)} s</div>`));
  const kt = h(`<div class="tl-keys"></div>`);
  const ease = h(`<label class="tl-ease">Easing into a new key <select>${Object.keys(EASES).map((e) => `<option ${e === (TL.ease || 'easeInOut') ? 'selected' : ''}>${e}</option>`).join('')}</select></label>`);
  $('select', ease).onchange = (e) => { TL.ease = e.target.value; };
  for (const [p, d] of Object.entries(props)) {
    if (!isCam && el.type !== 'text' && p === 'ls') continue;
    const cur = keyAt(target.keys?.[p], TL.T, d.def), n = target.keys?.[p]?.length || 0;
    const row = h(`<div class="tl-k"><span>${esc(d.label)}</span><input type="number" step="${d.step}" value="${+cur.toFixed(3)}"><button class="tl-dia ${n ? 'has' : ''}" title="Set a keyframe here">◆</button><small>${n ? `${n} key${n > 1 ? 's' : ''}` : ''}</small>${n ? '<button class="tl-clear" title="Remove this property\'s keyframes">✕</button>' : ''}</div>`);
    const inp = $('input', row);
    const put = () => { let v = +inp.value; if (d.min != null) v = Math.max(d.min, v); if (d.max != null) v = Math.min(d.max, v); setKey(target, p, TL.T, v, TL.ease || 'easeInOut'); S.dirty = true; renderTimeline(); };
    $('.tl-dia', row).onclick = put; inp.onchange = () => { if (n) put(); };
    $('.tl-clear', row)?.addEventListener('click', () => { delete target.keys[p]; S.dirty = true; renderTimeline(); });
    kt.appendChild(row);
  }
  box.appendChild(kt); box.appendChild(ease);
}

function tlPlay() {
  if (TL.playing) { TL.playing = false; cancelAnimationFrame(TL.raf); return; }
  TL.playing = true; const start = performance.now() - TL.T * 1000;
  const step = (now) => {
    if (!TL.playing || !TL.open) return;
    TL.T = ((now - start) / 1000) % TL.plan.total; tlFrame();
    TL.raf = requestAnimationFrame(step);
  };
  TL.raf = requestAnimationFrame(step);
}
