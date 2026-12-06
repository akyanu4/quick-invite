# Effects Factory — architecture and phased plan

Goal: an After Effects-style, configuration-driven motion system for invitation videos, built on what already
works (the page = a composition, its elements = layers, the page JSON = what the HD worker renders). No new
rendering engine, no new dependencies, no paid APIs. Every effect renders through the same canvas code in the
editor preview, the browser preview and the HD worker (Chrome + FFmpeg on the Windows PC).

## Why not Remotion / GSAP / Three.js
- The renderer already draws every frame on a canvas and the worker already encodes WhatsApp-ready H.264.
  Remotion would replace a working pipeline (and needs a React rewrite of every design).
- GSAP's value is tweening DOM/JS objects; our timeline needs deterministic frame-by-frame evaluation, which the
  keyframe engine (12k) does in a few hundred lines.
- WebGL/Three.js: kept for later, only where canvas 2D cannot do a look (true 3D extrusion, refraction).

## Composition schema (stored in the page)
- `page.elements[]` layers, array order = layer order. Per layer: `hidden`, `locked`, `group`,
  `fx` (entrance), `fxHold` (while read), `fxOpt { start, delay, speed, intensity, dir }`,
  `keys { x, y, s, sx, sy, rot, a, blur, ls }: [{ t, v, e }]`, `depth` (depth shadow).
- Page: `motionStyle`, `fx`, `fxHold`, `fxOut`, `picFx`, `picLoop`, `objects[]` (page animations),
  `camera.keys { z, x, y }`, `bg` (incl. `kind: 'film'` scenes), `dur`, `textDelay`.
- Phase 3–7 page fields: `particles[]` (≤4: `{ kind, count ≤400, speed, dir, size:[min,max], opacity, spin, gravity,
  wind, turbulence, depth, glow, life, area:[x0,y0,x1,y1], start, end, layer:'under'|'over' }`), `atmos[]` (≤6:
  `{ kind, intensity }`), `camera.preset { id, intensity }`, `transition { id, dur }`, `preset { id, intensity,
  duration, described? }`. Particles are computed from their age only, so any frame draws on its own.
- A page's transition takes its own time at the end of the page (`transitionDur`); reading time is unchanged.
- Evaluation per frame (12-video `animFor`): effect animation → effect controls (speed/intensity/direction) →
  hold → exit → keyframes on top; camera keys move the background. Same in preview and HD.

## Phases
| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation: layers, keyframe engine (easing incl. cubic-bezier), effect controls on every effect, camera track, timeline panel with scrubbing, visibility, lock | **Done**, tested in a real MP4 |
| 2 | Typography: 14 materials, 6 typography sets, per-line metal fills, the remaining exits | **Done** (12m), tested in a real MP4 |
| 3 | Particles: 15 kinds with every control and low/medium/high quality; 9 atmosphere effects; 14 camera presets; 7 more page objects (candles, ribbons, clouds, rotating ornament, curtains, chandeliers, fountain) | **Done** (12n), tested in a real MP4 |
| 4 | 31 page transitions (no black midpoints; the next page's picture cached unless it moves); 50 presets with intensity and duration | **Done** (12o), tested in a real MP4 |
| 5 | Worker: HD orders keep every field; limits on effects (api/_lib/hd.js and the renderer) | **Done** |
| 6 | Effects panel in the Motion tab: Simple (looks by tag, intensity, transition length, play the change) and Advanced (every particle control, light, camera, transition, preview quality) | **Done** (12p) |
| 7 | Describe a look: rule-based composer, deterministic, no paid AI (12q). QC: frame inspection + auto-fix (a faint material line returns to the design colour, then a panel); MP4 check after encoding (black stretches, frozen moving pictures) with one immediate re-render, then the order is handed back | **Done**, tested |
| 8 | Regression: 88 designs keep identical page timings and frames vs before phase 3; `npm test` section 7 | **Done**; speed below |

### Speed (this sandbox, software drawing, 1080×1920)
A page that moves is redrawn in full every frame (~160–330 ms here); still pages are cached. Particles add ~10–30 ms,
atmosphere and camera < 10 ms, a transition frame about one normal frame. The PC worker with `--gpu` is faster;
run `node render.mjs --manifest x.json --out x.mp4 --profile` there to see where the time goes.

## The 40-effect list → implemented ids
Entrances: Cinematic Fade In `cinematic_fade` · Elegant Slow Reveal `slow_reveal` · Letter-by-Letter `letter_reveal` ·
Word-by-Word `word_reveal`/`fade_words` · Character Stagger `fade_up_chars` · Gold Shimmer `golden_reveal` · Mask
`mask_reveal` · Blur-to-Sharp `blur` · Light Sweep `light_sweep` · 3D Flip `flip3d` · Rotating Letter `rotate_chars` ·
Cinematic Tracking `tracking_in` · Floating `floating` · Elegant Rise `rise` · Soft Focus `soft_focus`.
Typography (materials): gold_foil, metallic_gold, rose_gold, champagne, silver_emboss, pearl, crystal, neon,
edge_glow, embossed, depth (Elegant Shadow Depth, Text tab), gradient_metal, glass, extruded, illuminated.
Exits: Elegant Fade Out `fade` · Letter Dissolve `letter_dissolve` · Particle Dissolve `particle_dissolve` · Floating
Exit `rise_out` · Blur Exit `blur_out` · Light Sweep Exit `sweep_out` · Mask Collapse `mask_collapse` · Cinematic Zoom
Exit `zoom_exit` · Character Scatter `scatter_out` · Soft Glow Disappearance `glow_out`.

## Font pairings (all OFL, in media/fonts for the HD worker)
Royal: Cormorant Garamond + Pinyon Script + Montserrat Light · Modern: Playfair Display + Lora + Montserrat Light ·
Traditional: Cinzel + EB Garamond + Great Vibes · Urdu: Noto Nastaliq Urdu (or Gulzar) + Cormorant Garamond ·
Arabic greetings: Amiri or Noto Naskh Arabic. Arabic/Urdu are shaped by the browser's text engine (never split into
letters by animators; they fade whole).
