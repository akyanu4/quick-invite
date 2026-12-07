# Effects Factory — Roadmap

Each milestone is independently testable. The next one starts only after the current one passes its acceptance tests.
Effort is working time for one engineer (this session's pace), not calendar time.

## Already delivered (Phases 1–8, Dec 2026)
Keyframes and timeline, 14 letter materials and 6 typography sets, 15 particle kinds, 9 atmosphere effects, 14 camera
moves, 31 transitions, 50 presets, Effects panel (simple/advanced), describe-a-look, MP4 check with retry, card photos,
art library, looks. See `EFFECTS_FACTORY_HISTORY.md` and `EFFECTS_FACTORY_PROGRESS.md`.

## M1 — Effects Playground (smallest working MVP) — effort: 1 day
**Scope:** admin-only page to create, save, open, delete and render compositions; the editor opens a composition with
Save and Render MP4. Every editing ability comes from the existing editor.
**Files:** `api/_lib/hd.js`, `api/admin.js`, `src/js/12t-playground.js` (new), `src/js/09-pages.js`, `src/index.html`,
`src/styles.css`, `tests/playground.mjs` (new), `tests/run.mjs`.
**Depends on:** admin sign-in, HD queue, render worker (all live).
**Acceptance:**
1. Create a composition (size, background) from #playground.
2. Add a background, several text layers, decorative objects; apply text effects and particles; change timing; add keyframes.
3. Preview it.
4. Save; reload the browser; open it: everything is as saved.
5. Render MP4: a paid, free-of-charge job enters the queue; the worker renders it; the MP4 passes `qcVideo`.
6. Not reachable without the admin password (server refuses; page asks to sign in).
7. Existing customer flows unaffected (`npm test` sections 1–10 still pass).
**Automated tests:** API (create/list/get/save/version conflict/delete/render, admin only); UI script doing 1–4 in the
real editor; render of the saved composition with `worker/render.mjs` + `qcVideo`.
**Demo:** a 2-page composition MP4.

## Order agreed with the owner (2026-12-06)

| Order | Milestone | Priority |
|---|---|---|
| M1 | Effects Playground (+ automatic composition generator) | Now |
| M2 | Composition duplication and versioning | High (largely delivered inside M1: duplicate, versions kept, restore) |
| M3 | Layer management and advanced editing | High |
| M4 | Data-driven effects library | High |
| M5 | Premium design creation and publishing | High |
| M6 | Windows worker as a reliable service | Critical before scaling |
| M7 | Customer premium design access | Commercial launch |

Goal: an internal engine that produces thousands of combinations from reusable assets and effects (backgrounds ×
typography × entrances × particles × light × camera × transitions), each checked automatically, rather than
thousands of hand-made templates.

## Earlier milestone notes (scope details, renumbered above)

## M2 — Feature flag for customer-facing effects — effort: 2 hours
`EFFECTS_PUBLIC` setting; when off, customers don't see the Effects panel, drag tiles or Motion library; the admin and
Playground always do. Acceptance: both states tested; HD renders of pages with effects still render either way.

## M3 — Composition tools for designers — effort: 1–2 days
Duplicate composition, rename, versions (keep last 10 saves, restore), thumbnails in the list, export/import JSON,
"Save as template" (a composition becomes a gallery design, draft until approved on #review).
Acceptance: each action round-trips through the server and renders.

## M4 — Layer panel and multi-select timing — effort: 2 days
Layer list with reorder (z-order), lock, hide, rename; select several layers and shift or stagger their timing
together in the Timeline; snap to other layers' starts and ends. Acceptance: z-order and timing survive save and render.

## M5 — Effect authoring (data-defined effects) — effort: 3 days
New text effects and presets defined as data (keyframe recipes: property, from, to, ease, per-character stagger)
saved in the database and loaded at start, so the studio adds effects without code. Acceptance: a recipe made in the
Playground draws identically in preview and MP4; bad recipes are refused with a reason.

## M6 — Render farm readiness — effort: 1–2 days
Worker as a Windows service (starts with Windows, restarts on failure), a second worker supported, render progress and
logs in #admin, render time per job recorded. Acceptance: worker survives a restart; two workers never take the same job.

## M7 — Customer-facing premium tier — effort: 2 days
Playground compositions published as premium designs (price per design), shown in the gallery with their look.
Acceptance: a customer can order an HD video of a published composition and pay for it.

**Total after M1:** about 2–2.5 weeks of work for M2–M7.
