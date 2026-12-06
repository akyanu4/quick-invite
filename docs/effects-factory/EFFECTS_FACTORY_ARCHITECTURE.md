# Effects Factory — Architecture

Audited 2026-12-06 against the real repository (commit 1631124). The master plan assumed Next.js, Prisma and Cloudflare
R2; none of these are in the code. This document describes what is actually there and how the Effects Factory sits on it.

## 1. The stack as it is

| Part | What it is | Where |
|---|---|---|
| App | Static single-page app: 48 plain JS modules (~9,800 lines) concatenated by `build.mjs` into `dist/index.html` | `src/js/*.js`, `src/styles.css`, `src/index.html` |
| Server | Vercel Functions, plain JS (`export async function GET/POST(request)`) | `api/*.js`, shared code `api/_lib/hd.js` |
| Database | Neon Postgres, plain SQL, tables created on first use (`CREATE TABLE IF NOT EXISTS`); PGlite in memory for local runs and tests | `api/_lib/hd.js` (SCHEMA) |
| Accounts and roles | Customers: no account. Shops: phone + scrypt password, HMAC-signed token, approved by the admin. Admin: `ADMIN_PASSWORD`, 14-day token | `api/shop.js`, `api/admin.js`, `src/js/12r-accounts.js` |
| Rendering | The owner's Windows PC: headless Chrome draws each frame with the app's own code (`?render=1`), FFmpeg encodes H.264 1080×1920, MP4 checked (black/frozen) and uploaded to Cloudinary | `src/js/13b-render.js`, `worker/render.mjs`, `worker/worker.mjs` |
| Storage | Cloudinary (finished videos); pictures and fonts ship with the app (`media/`) | `worker/worker.mjs` |
| Queue | `hd_jobs` claimed with `FOR UPDATE SKIP LOCKED`; only paid jobs | `api/hd-worker.js` |
| AI | Card reading only (`api/read-card.js`, Claude vision, promo-code gated). Effects use no paid AI (decision D3) | |
| Tests | `npm test`: headless Chrome against a local dev server with an in-memory database, 10 sections | `tests/run.mjs`, `tests/payments.mjs` |

**Why it matters:** the same drawing code runs in the editor, the in-app preview, the browser recording and the HD
render. An effect that draws in the editor draws identically in the MP4. There is no second renderer to keep in step.

## 2. The composition model (already in place)

A composition is a project: `pages[]`. A page is the composition's scene; its elements are the layers. The page JSON is
also the HD render manifest, so whatever is saved can be rendered without conversion.

```
page = {
  format, template, variant, bg { kind: design|image|video|film, ... },          // background
  elements[] = text | photo | media | decor  {                                   // layers
    id, role, text, x, y, w, scale, color, material, fx, fxHold, fxOut,          // text, effects
    fxOpt { start, delay, speed, intensity, ... },                               // timing and effect controls
    keys { prop: [{ t, v, ease }] },                                             // keyframes (12k-keys)
    locked, hidden, auto }
  objects[]   decorative page animations (OBJ_FX)
  particles[] { kind, count, speed, dir, size, gravity, wind, turbulence, depth, glow, life, area, start, end, layer }
  atmos[]     { kind, intensity }
  camera      { keys, preset { id, intensity } }
  transition  { id, dur }      preset { id, intensity, duration }      motionStyle, dur, textDelay
}
```

Determinism: every effect is a function of time only (no per-frame state, fixed seeds), so the worker can render any
frame in any order and get the same picture as the preview.

## 3. Engines and where they live

| Engine | Module | Notes |
|---|---|---|
| Layout | `06-render` | wraps, shrinks to role minimums, keeps clear of keep-out areas |
| Timeline | `12-video` (`buildPlan`, `buildProjectPlan`, `drawFrame`) | entrance times, reading time, page length, transitions |
| Keyframes | `12k-keys` (`keyAt`, `setKey`, `applyKeys`, `cameraAt`), easing incl. cubic-bezier | |
| Timeline UI | `12l-timeline` | tracks, drag entrance bars, keyframe diamonds |
| Text effects | `12d-effects` (TEXT_FX), `12m-typography` (materials, treatments, per-character animator) | 39 entrances, 4 holds, 12 exits, 14 materials |
| Particles | `12n-particles` | 15 kinds, all controls, quality profiles |
| Atmosphere, camera | `12n-particles` | 9 light effects, 14 camera moves |
| Transitions, presets | `12o-transitions` | 31 transitions, 50 presets |
| Objects | `12d-effects` (OBJ_FX) | 25 page animations |
| Films | `12i-film`, `12j-film-mughal` | painted video scenes with drawn parts |
| Looks | `12s-looks` | Modern / Classic / Traditional for designs and effects |
| Composer | `12q-compose` | rule-based "describe a look" |
| Editor UI | `10-editor`, `12p-effectsui`, `12h-dragfx`, `12g-motionlib` | Motion tab, Effects panel, drag tiles, library |
| Quality checks | `07-validate`, `13b-render` (frame inspection, auto-fix), `worker/render.mjs` (`qcVideo`) | |

## 4. What the Effects Playground adds (milestone M1)

The editor already does most of what the Playground needs; what it lacks is a place for the studio to keep
compositions on the server and render them without the customer flow (payment, name and phone).

```
#playground (admin only)                    api/admin.js (admin token)
  list / new / open / delete   ───────────►  op=comp-list | comp-get | comp-save | comp-delete
  open → the editor, in composition mode       table fx_compositions (id, name, doc JSONB, version, updated_at)
  Save                         ───────────►  op=comp-save (optimistic version check)
  Render MP4                   ───────────►  op=comp-render → hd_jobs row (paid, price 0, source 'playground')
  render status (polls)        ◄───────────  /api/hd-status (same as customer orders) → PC worker → Cloudinary MP4
```

Folder and file changes for M1:

| File | Change |
|---|---|
| `api/_lib/hd.js` | table `fx_compositions`; `hd_jobs.source` column |
| `api/admin.js` | composition operations and render |
| `src/js/12t-playground.js` (new) | the #playground page; composition mode in the editor (Save, Render, back to the list) |
| `src/index.html`, `src/js/09-pages.js` | the `#playground` view, reached from the admin screen |
| `tests/playground.mjs` (new), `tests/run.mjs` | section 11 |

## 5. Access and feature flags

- The Playground and compositions are admin only (server checks the admin token on every call; the page shows the
  admin sign-in otherwise).
- Effects already released to customers in the editor (Effects panel, looks, motion library) stay on; see decision D6.
  `EFFECTS_PUBLIC=0` in Vercel hides the Effects panel and the Motion library from customers if wanted (M2).

## 6. Testing strategy

- Unit-level checks run in headless Chrome against the real modules (`window.QI` hooks): every effect draws, is
  deterministic, never goes dark, keeps the words.
- API checks run against the dev server with an in-memory database (`PGLITE_DIR=memory`).
- Rendered-video checks: `worker/render.mjs --manifest` produces a real MP4; `qcVideo` checks black and frozen frames;
  frames are extracted with FFmpeg and inspected.
- Regression: page timings and frames of the 88 stories and designs compared with the previous version.
