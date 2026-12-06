# Effects Factory — Tests

Run everything: `npm test` (starts a dev server with an in-memory database and headless Chrome).

| Section | What it proves |
|---|---|
| 1 | Every regular design lays out without critical problems in every size |
| 2 | Animated designs: layout + rendered-frame inspection |
| 3 | HD order manifest keeps every page field; oversized effects refused |
| 4 | Card text rules |
| 5, 5b | Motion library: every effect settles, draws and is distinct; materials and typography sets |
| 6 | Keyframes and effect controls |
| 7 | 15 particle kinds draw and are deterministic; 9 light effects; 14 camera moves; 31 transitions never go dark; 50 presets keep the words and the reading time; describe-a-look is repeatable |
| 8 | Card photos: smart crop finds the person; all shapes, single and pair, clear of the words |
| 9 | Art library: every piece loads; calligraphy replaces a typed Bismillah; no overlaps |
| 10 | Payments off = free as before; 24 checks with payments on |
| 11 | Effects Playground (M1): 22 API checks — admin only, exact round trip, versions kept, stale save refused, duplicate, states, render queue, no double claim, retry, failure log |

Rendered-video checks (manual command, also used for milestone acceptance):
`node worker/render.mjs --manifest file.json --out file.mp4` → the MP4 check (`qcVideo`) runs automatically and the
result is printed ("video check: passed").

Regression check (done before releasing engine changes): page timings and frames of all stories and designs compared
with the previous version (`/home/claude/regress.mjs`, `regress_px.mjs` during development).

M1 acceptance walkthrough (development script `/home/claude/m1_ui.mjs`, real editor, local server) and real-worker run
(`QI_API_URL=… HD_STORAGE=local node worker/worker.mjs`): see PROGRESS, M1.
