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
- Evaluation per frame (12-video `animFor`): effect animation → effect controls (speed/intensity/direction) →
  hold → exit → keyframes on top; camera keys move the background. Same in preview and HD.

## Phases
| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation: layers, keyframe engine (easing incl. cubic-bezier), effect controls on every effect, camera track, timeline panel with scrubbing, visibility, lock | **Done**, tested in a real MP4 |
| 2 | Typography: material looks (gold foil, metallic, rose gold, champagne, silver, pearl, crystal, glass, neon, edge glow, illuminated calligraphy), the missing entrances/exits of the 40 list, special treatments per role (names, date, venue, parents, greetings, Arabic/Urdu) | Partly: 41 entrances, 6 exits, gold emboss, depth shadow |
| 3 | Particles engine with controls (count, speed, direction, size, gravity, wind, turbulence, depth, glow, lifetime, emission area, start/end, quality profiles); objects; atmosphere (fog, haze, flare, DOF); camera presets | Partly: 19 page animations, film engine pieces |
| 4 | Transitions (30) between pages and inside a page; 50 presets (styles) with intensity and duration | Partly: 11 motion styles, dissolve + zoom-through + bloom |
| 5 | Worker integration | Already shared: pages carry everything |
| 6 | Effects Factory UI: library left, canvas centre, properties right, multi-track timeline bottom; simple/advanced mode | Partly: Motion tab, drag tiles, live previews, timeline |
| 7 | AI-assisted composition (describe a look → presets, layers, timing; deterministic render) and QC (vision checks on frames, auto-fix, re-render) | QC exists (layout + frame inspection + black-frame scan); AI later |
| 8 | Test and optimise: render times on the PC, file sizes, regression tests | Ongoing (`npm test`) |
