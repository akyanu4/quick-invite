# Effects Factory — Progress

| Milestone | Status | Evidence |
|---|---|---|
| Phases 1–8 (engine, effects, UI, checks) | Done (Dec 2026) | `npm test` sections 1–10; rendered MP4s (presets, composed look, photo pair, art) |
| M1 Effects Playground | Built and tested locally; **waiting for the production run on the desktop worker** (acceptance 12–13) | see M1 below |
| M2 Feature flag | Not started | |
| M3 Composition tools | Not started | |
| M4 Layer panel and multi-select timing | Not started | |
| M5 Effect authoring | Not started | |
| M6 Worker as a reliable Windows service | Built and tested here; needs the one-time install on the PC | see M6 below |
| M7 Premium tier | Not started | |

## Log
- 2026-12-06: audit against the master plan (see ARCHITECTURE §1); roadmap M1–M7; docs moved to `docs/effects-factory/`.

## M1 — Effects Playground (2026-12-06)

### What was built
- `#playground` (admin only; linked from #admin): new composition (name, description, background design, occasion,
  size), list by state (Drafts / Published / Archived / All), Open in editor, Quick preview, Render MP4, Duplicate,
  Publish / Back to draft / Archive / Restore, Delete (archived only), earlier versions with Restore, renders with
  status, attempts, failure log, Play, Compare with preview, Download.
- Composition mode in the editor: a bar with name, description, how it plays (as designed / story), Save draft
  (to the server, never to My invitations), Quick preview, Render MP4, Back to Playground. Ctrl+S and the save icon
  save the composition.
- Quick preview and Compare use `buildProjectPlan` + `drawFrame`, the same plan and drawing as the HD render; Compare
  plays the live preview and the MP4 side by side with one play button and one time slider.

### Database migrations (automatic, `CREATE … IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS`, additive only)
- `fx_compositions` (id, name, description, status draft|published|archived, doc JSONB, thumb, version, created_at, updated_at)
- `fx_composition_versions` (comp_id, version, name, description, doc, saved_at) — every replaced version is kept
- `hd_jobs`: `source` ('customer' default | 'playground'), `comp_id`, `comp_version`, `fail_log` JSONB (every failed
  attempt: time, attempt, worker, error), index on (comp_id, created_at)

### API changes (`api/admin.js`, admin token required)
GET `comp-list`, `comp-get`, `comp-versions`, `comp-renders`; POST `comp-save` (optimistic version check, 409 on a stale
save, keeps the replaced version), `comp-duplicate`, `comp-status`, `comp-restore`, `comp-delete` (archived only),
`comp-render` (one active render per composition version). `api/hd-worker.js`: failures appended to `fail_log`,
including PCs that stop reporting. Customer endpoints unchanged.

### Reliability (existing queue, reused)
Retries: 3 attempts; no double processing: `FOR UPDATE SKIP LOCKED`; interrupted jobs: back in the queue after 3
minutes without a heartbeat; worker offline: jobs and compositions wait in the database; failures: every attempt in
`fail_log`; a render keeps its own copy of the composition, so later edits never change a job in the queue.

### Files
New: `src/js/12t-playground.js`, `tests/playground.mjs`. Changed: `api/_lib/hd.js`, `api/admin.js`, `api/hd-worker.js`,
`src/js/09-pages.js`, `src/js/10-editor.js`, `src/js/12r-accounts.js`, `src/js/14-main.js`, `src/index.html`,
`src/styles.css`, `tests/run.mjs`.

### Test results (actual)
- `npm test`: all sections pass, including section 11 (22 Playground API checks: admin only, exact round trip,
  versions kept, stale save refused, duplicate, states, queue, no double claim, retry, failure log, admin orders list).
- UI walkthrough in the real editor (local server): 1 sign in · 2 create · 3 background colour · 4 extra text lines
  · 5 gold-foil material + Tracking In, Typewriter entrances · 6 art ornament + golden dust · 7 start at 2.5 s in the
  Timeline + scale keyframes · 8 save (v1) · 9 browser reload + reopen: settings identical · 10 quick preview plays
  (16.1 s) · 11 render queued and shown under Renders.
- Real worker program (`worker/worker.mjs`, local storage) took both Playground jobs from the queue: 16.2 s and 16.1 s
  MP4s, H.264 1080×1920 30 fps + AAC, "checked" (black/frozen check passed), made in 187–188 s here; frames show
  the background, ornament, particles, the 2.5 s start and the gold-foil line. Compare view: preview and MP4 in
  step at 7.1 s.
- Found and fixed during the walkthrough: the Playground bar broke the editor grid (canvas covered the toolbar).

### Remaining for acceptance
Production run: ADMIN_PASSWORD and SESSION_SECRET set in Vercel; the desktop worker running the latest version; a
composition rendered by the desktop worker and checked visually (acceptance 12–13).

### M1 addition: automatic composition generator (2026-12-06)
- Playground → "Generate compositions automatically": look (Modern, Classic, Traditional, Mixed), occasion, how many,
  batch. Shows how many combinations are possible (e.g. wedding, mixed: 371,560; Nikah, mixed: 187,768).
- Each composition: a design in one of its colour variants, a typography set (or the design's own lettering), an
  entrance style, 1–2 particle kinds, light, a camera move, a transition, a strength; designs take turns.
- Checked like a customer design (layout check without font-loading noise, then the rendered-pixel check with
  materials and particles); rejected ones are listed with their reason; saved ones say how they were checked.
- Results: 12 Nikah compositions generated, checked and saved in 8 s in the real Playground; 72 test builds across
  looks and occasions, all passing after the pale-metal rule; `npm test` section 7 checks the generator.
- Found and fixed: the first version let silver/crystal lettering onto light cards (readable but washed out),
  rotated colour variants instead of designs, and scored down every composition when web fonts were still loading.

### Cinematic story generator (2026-12-06)
- Playground → Generate → Make: Cinematic stories. A story's scene sequence and painted video footage (59 sequences:
  57 animated stories + films) gets one treatment across its scenes: typography set, particle family, light, a camera
  move per scene (push-in, drift, dolly, parallax, rise, zoom, focus pull) and transitions between scenes. Short
  (Bismillah, invitation, couple, first event, closing; about 55–60 s) or full.
- Possible stories: about 8.4 million for Nikah, mixed looks.
- Checks: layout per scene, reading time per scene, readability over the moving picture (rendered-pixel check).
- Results: 9 test stories (3 per look) built and checked in 2–6 s each; 6 Nikah stories generated in the real
  Playground in 36 s (1 rejected: a title unreadable over its footage). Rendered MP4 of a generated story:
  1080×1920 H.264, 56.3 s, 5 scenes all scoring 100, video check passed, no warnings.
- Found and fixed: scenes with a fixed footage length lost reading time to their transition (now the transition adds
  its time; stories without transitions unchanged); the generator read the reading-time warnings from the wrong field.

## M6 — Windows worker as a reliable service (2026-12-06)
- `worker/worker.mjs`: the supervisor now starts the worker again after any crash (10 s, doubling after repeated
  crashes, up to 5 minutes; back to 10 s after 10 minutes of normal running), not only after updates; crashes are
  logged and the order in hand goes back to the queue; one worker per folder (`logs/worker.lock`, refreshed every
  minute, ignored when older than 3 minutes); the code version and start time are reported to the server.
- `worker/windows/`: `Start HD worker.cmd` (update, build, run; starts again after a minute if it ends),
  `Install autostart.cmd` (Startup-folder shortcut, no admin rights; optional: no sleep while plugged in; optional:
  start now), `Remove autostart.cmd`.
- Admin page: each PC with on/quiet, last seen, code version, running since, free disk, CPUs, the order it is making;
  "made in" time and attempts per order; a warning when paid videos wait and the PC hasn't checked in for 20 minutes.
- Tests: crash-restart back-off seen (10 s, 20 s, 40 s); a second copy refused (exit 3); admin panel with a working
  PC and with a quiet PC; `npm test` all sections pass.
- Remaining: run `Install autostart.cmd` once on the PC (after closing the current worker window).
- Known trade-off: an idle PC checks in every 15 minutes (so the free database can sleep), so a new order can wait
  up to 15 minutes before rendering starts.

## M1 closed on the real PC (2026-12-06)
- Generated composition "Pearl Crescent · Rose Romance" rendered by the Windows worker on DESKTOP-JBBI8TJ:
  1080×1920, 16.8 s, 5.2 MB, made in 85 s, passed the worker's video check; frames inspected (names, date and
  lines sharp and readable). Order hd__Om1jhM44Q-4.
- Found on the way and fixed: the video check called plain `ffmpeg` (37e3cb3); the worker could not find `git` when
  started from the Startup folder (04b20ff). A worker window closed during a claim left an order "being made" until
  the next claim; the existing stale-order recovery handed it back once a worker started.

## M5 — recipes and cinematic looks for customers (2026-12-06)
- Generator: every story and card is saved with its recipe (`doc.recipe`: kind, event, look, short, seconds, and what
  was combined). `recipeBuild(recipe, card)` builds it again with a read or typed card: stories get the card's names,
  parents, hosts and every function; card looks give one page per function; same layout, reading-time and
  rendered-pixel checks; problems are returned with the pages.
- API: `comp-save` keeps an object `recipe` (< 8 KB) and an editor save keeps the stored one; `comp-list` gives
  `has_recipe`/`recipe_kind`. New public `GET /api/looks` (published compositions with a recipe) and
  `GET /api/looks?id=` (recipe + sample pages for the moving preview); cached 60 s.
- Playground: "Try with a card" (read a photo or type the details) builds the look with them and shows scenes, length,
  problems, a preview, and "Keep as a test draft"; "Publish to customers" on compositions with a recipe; a line on
  each composition says whether customers can use it.
- Customers: "Cinematic looks" row at the top of the gallery (by occasion and look); a look opens with its moving
  preview and "Add my card details" (photo or typed); their invitation opens in the editor and goes through the
  usual check, payment and HD video.
- Fixed on the way: "INVITED BY" / "WITH BEST COMPLIMENTS FROM" no longer show without the line they introduce (also
  in "Quick video from my card"); the typed-details form no longer shows an empty photo or "not found" marks; Escape
  closes preview windows without a script error.
- Tests: section 7 (recipe with a real card: wording in, sample couple out, no empty headings, effects kept, one page
  per function for card looks) and section 11 (7 recipe/looks API checks; 29 in all). Browser run: generate → try with
  a typed card (passed) → publish → customer gallery → look preview → typed details → 5-scene invitation, check passed.
- Note: compositions generated before this change have no recipe; generate new ones to publish them to customers.

## Recipes for older compositions; text fills the open space (2026-12-07)
- Playground: "Add recipes to older compositions" reads each generated composition's recipe back from its scenes
  (`recipeFromDoc`: story or background, typography, motion style, particles, light, camera moves, transitions,
  strength) and saves it as a new version; compositions made by hand are left as they are. Tested: story and card
  recipes read back identical to the originals; a rebuilt story works with a new card.
- Owner's rule "text covers ~80% of the open space": words now grow whenever they fill less than 80% of the text
  area (was 74%) and up to 86% (was 82%). Measured on 48 generated scenes (stories and cards): median 93%, 47 of 48 at
  80% or more; the last (a closing scene, 73%) has every line at full width, where one more step wraps them all.

## Smooth hand-over between scenes (2026-12-07)
- Owner: "the effects while changing card have a little jerk". Cause: during a transition the next scene was drawn
  without its camera move and without the overall slow zoom; both switched on in the frame the transition ended.
- Fix (`drawTransition`, 12o): the next scene is drawn exactly as its own first frame (camera at its start, slow zoom,
  particles). Same code in the preview and the HD render.
- Measured on 16 scene changes (8 generated looks × 3-event cards): difference between the last transition frame and
  the next scene's first frame, against ordinary consecutive frames. Before: 16 of 16 jumped (≈3.4 vs 0.5). After: 0
  (≈0.0–0.2).

## Storage management (Cloudinary) (2026-12-07)
- `api/_lib/cloud.js`: usage, list (HD folder only), delete (studio-made files only), and the clean-up (rules in D17);
  runs at most every 6 h, from the admin page and after each finished video; "Run the clean-up now" forces it.
- Admin → Storage tab: plan usage bar, every HD video with what it belongs to (customer, Playground newest/older,
  not linked, not made by the studio), size, kept-until date, open, select and delete (with a warning for customer
  videos), "select older Playground renders", run the clean-up now. "Make again" warns that the old video is deleted.
- Customers: the order page says until when the video is kept, and that it was removed after 30 days.
- DB: `hd_jobs.video_deleted_at`, `video_deleted_why`; `studio_settings` (last clean-up).
- Tests: section 12 (15 checks) against a stand-in Cloudinary: usage, kinds, newest render kept, re-make deletes,
  30-day and leftover clean-up, other files never deleted (refused when asked), customer sees kept-until and removed,
  admin only.
- Needs: `CLOUDINARY_URL` in Vercel (same value as the PC's .env). Without it the Storage tab says how to connect.

## Grouped looks; music choices and the customer's own song in HD (2026-12-07)
- Grouping: Playground shows one entry per story/design with its flavors as chips (one composition shown at a time,
  ✓ = published); the customer gallery shows one card per story ("3 styles") and the look window has style chips.
- Music: built-in tracks Soft strings, Gentle piano, Festive rhythm, Dreamy ambient (synthesised with Web Audio; the
  same in preview, browser recording and HD). Own song: start point and volume sliders, fade in/out.
- Own song in HD: the order carries music 'file' + start + volume; the order waits (`waiting_audio`) while the
  browser uploads the song straight to Cloudinary with a one-time signature from `/api/hd-pay?op=song-sign` (only that
  id: `<folder>/<order>-m-<hex>`), then `song-done` attaches the link to the manifest; `song-skip` (or 30 minutes)
  makes it with the built-in music. Songs are kept until the video is made, then cleaned up as leftovers.
- Measured in real HD renders: none = silent; the four tracks have sound at similar loudness; a test song that changes
  pitch at 10 s gave 880 Hz when started at 0:12 and 440 Hz at 0:00; volume 30% gave 30% of the level; an order whose
  song never arrived gets Soft strings.
- Tests: section 12 +12 checks (song waits, signs only its id, wrong link refused, PC gets song/start/volume, listed
  as the customer's song, kept by the clean-up, skip → built-in, built-in choice reaches the PC).

## Video stories: no stutter at the end of a scene, no cut at the change (2026-12-07)
- Owner: "the quick preview videos still have jerks". Two causes, both in painted-video stories:
  1. A scene longer than its part of the video (even at half speed) reached the end of the part early; the players let
     the video run on into the next part and pulled it back every 0.3 s: a stutter in the scene's last second. Now
     `videoTargets` marks it `held` and `nudgeVideos` pauses on the last frame.
  2. Two scenes in a row on the same part of the same video shared one player (243 such changes in the 59 stories):
     at the change it jumped from the end of the part back to its start (a cut and a pause), in previews and HD. Now
     `assignVideoLanes` gives them alternating players (`videoKey` + `#1`); sample frames stay shared (`frameKey`).
- Quick preview / look preview player: holds its clock while a visible background is loading (as the editor's).
- Measured, Quick preview of a generated story: worst video drift 0.31 s with repeated snaps → 0.04 s; first 0.4 s of
  each new scene: video in place in 69/69 frames (worst 0.03 s). HD render of the same story: at the scene change
  between two scenes on one part, frame difference 0.79 (transition frames around it 0.6–1.1): no jump.

## M3 — Layer management (2026-12-07)
- `src/js/12w-layers.js`: the editor's Layers list (Text tab): drag to reorder (stacking, and for lines in the layout
  their order from the top), rename (✎ or double-click; empty name = automatic), show/hide, lock, duplicate (own ids,
  free layers offset a little), delete (undo brings back). Ctrl-click, Shift-click (range) or the boxes choose several;
  then: hide/show all, lock/unlock all, duplicate, delete, timing −/+0.25 s (offsets kept), together, one after
  another (0.35 s apart), one entrance for all text layers. Ctrl/Shift-click on the card adds/removes a layer; chosen
  layers get a dashed outline; Delete key deletes all chosen.
- Timeline: Ctrl/Shift-click layer names to choose several; dragging one entrance moves all chosen, each keeping its
  offset (never before 0 s); custom names shown.
- Tests: browser run of 15 checks (rename, drag reorder, range/added choice, stagger, later, together, entrance for
  all, hide/show, lock, duplicate, delete, undo, timeline group drag); suite section 7b.

## M4 — Data-driven effects library (2026-12-07)
- Text entrance effects defined as data: `{ name, unit: line|word|char, order, overlap, dur: {base, per, max},
  tracks: [{ prop: opacity|y|x|scale|rotate|blur|glow, from, to, ease, start, end }] }`.
- One validator `api/_lib/fxrecipe.js` for server and page (the build copies it in): refuses with a reason any recipe
  that leaves the words out of place or unreadable at the end, unknown properties, glow by letter, bad ranges,
  nothing that makes the words arrive.
- `src/js/12x-fxlib.js`: compiles a recipe into an ordinary TEXT_FX entry on the same letter/word animator as the
  built-in effects; published effects load at start (`/api/looks?effects=1`) and join every effect list (editor,
  Layers "entrance for all", Motion library); the HD render registers the order's own copies (`manifest.effects`).
- Server: `fx_effects` table; admin `fx-list`, `fx-save` (checked), `fx-status` (draft/published/archived);
  `attachEffects()` puts the recipes an invitation uses into its manifest: published only for customer orders (what
  the browser sends is replaced), drafts allowed for Playground renders.
- Playground → Effect designer: list, new/edit, rows of properties, live preview, save as draft, publish, archive.
- Tests: section 11 +8 (refusals with reasons, draft not public, Playground render carries the draft, published loads
  everywhere, customer order carries the published recipe and never the browser's). Preview vs MP4: the same moment
  mid-animation shows the same letters arrived in both.

## M7 — Commercial launch: online payment, order links, policy pages (2026-12-07)
- Razorpay (on when `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set; manual UPI stays as a fallback when
  `UPI_VPA` is set): `rzp-order` makes a Razorpay order for the order's price (receipt = our order id), the page opens
  Razorpay Checkout (loaded only when paying), `rzp-verify` checks the HMAC signature (order_id|payment_id) and marks it
  paid; `rzp-hook` (signed with `RAZORPAY_WEBHOOK_SECRET`) marks it paid on `payment.captured`/`order.paid` if the
  page was closed, refusing wrong signatures and amounts. The payment id shows in the admin as `rzp:pay_…`.
- Order links: every order has "Order link" (`#order/<id>/<key>`): opens it on any phone in the new "My HD videos"
  page (`#orders`), to pay, follow and download it; that page polls like the Video window.
- Policy pages (`#legal/terms|privacy|refunds|contact`) with the studio's name and contact from settings
  (`UPI_NAME`, `STUDIO_EMAIL`, `STUDIO_PHONE`, `STUDIO_ADDRESS`); footer links on every page. Wording is a starting
  point for the owner to review, not legal advice.
- Tests: section 13 (17 checks) with a stand-in Razorpay.
- Owner to do: Razorpay account and KYC, keys and webhook secret in Vercel, webhook URL
  `https://quick-invite.vercel.app/api/hd-pay?op=rzp-hook` (events payment.captured, order.paid), contact details.

## Item 7 — Effect designer, part two (done)
- Recipe `kind`: `entrance` (default), `exit`, `hold`, `preset`; one validator (`api/_lib/fxrecipe.js`) for server and page.
- Exit: tracks start at rest and the words end gone (opacity → 0); by line, word or letter, in any order. Compiled into `EXIT_FX`.
- While on screen (`hold`): whole line, a loop of 1.5–12 s from rest to a small change and back. Studio rule kept: ≤ 5 px, size 0.97–1.03, ≤ 2°, glow ≤ 20, no blur or fading. Compiled into `HOLD_FX`.
- Presets: the editor's Motion tab (admin only) saves a page's particles, light, camera move, transition, motion style and typography as a draft preset; published presets appear for every customer beside the built-in ones. Unknown particle or light kinds are dropped on load.
- Renders carry the exit and loop recipes their pages use (`fxOut`, `fxHold`), like entrances.
- Tests: 51 Playground checks; motion library checks include designer recipes; frames inspected.
