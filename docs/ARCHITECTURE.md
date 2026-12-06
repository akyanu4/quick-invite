# Quick Invite Studio — Architecture (scanned 2026-12-04, commit 3376d7b)

Read this instead of re-scanning the repo. Update it when the architecture changes.

## 1. Shape of the app

- Static single-page app. `build.mjs` concatenates `src/js/*.js` (sorted by filename) into one IIFE and inlines it with `src/styles.css` into `dist/index.html`. `media/` is copied to `dist/media/`; Tesseract files to `dist/vendor/tess/`.
- Vercel: no framework (`vercel.json`), `npm run build`, output `dist/`. Vercel Functions in `api/` are plain JS (`export async function POST(request)`), returning `Response`.
- No database, no accounts, no server storage. Projects live in `localStorage` (`quickinvite.projects.v1`), uploaded videos in IndexedDB (`quickinvite-media`), photos as downscaled data URLs inside the project.
- `#videos` page embeds the separate Quick Invitations app (quickinvitations.vercel.app) in an iframe (`09b-library.js`).

## 2. Modules (`src/js`)

| File | Role |
|---|---|
| 01-util | `$`, `$$`, `clamp`, `rng`, easing, toasts, modals |
| 02-fonts | `FONTS` library (serif/script/sans/arabic), `PAIRINGS`, `loadFonts()` waits on `document.fonts.load` (9 s cap), `fontLoaded()`. Fonts come from Google Fonts (`<link>` in `src/index.html`) |
| 03-ornaments, 03b-ornaments-royal | Motifs drawn in code (`O.*`): arches, jaali, florals, lanterns, frames, skylines |
| 04-templates, 04b-royal-indian, 04c-painted | `TEMPLATES` (id, events, `premium`, `status`, pairing, palettes/variants, keep-out zones), `FORMATS` (card 1080×1512, story 1080×1920, post, square). Painted designs = AI picture (`ART` map, `artReady`) + text box `area` |
| 05-content | `ROLES` (arabic, pre, heading, message, names, date, time, venue, address, note…; size/min/line-height), `SAMPLES`, `makeScene(event, template, format)`, `applyTemplate`, `newTextEl` |
| 05b-media | `MEDIA` (videos, images, frames), `lib:`/`idb:`/`data:` sources, `prepareMedia(scene)`, `captureFrames` (6 frames for contrast), `videoSource`, `drawFit` |
| 06-render | Layout engine (`layoutText`, `layoutScene`, wrapping, shrink-to-fit to role minimum, RTL), `drawBackground` (cached by `bgKey`), `drawText`, `resolveColors` (contrast against real pixels), `renderScene`, `renderToCanvas` |
| 07-validate | `validateScene` → issues (critical/warn/info) with fixes: overlap, out of bounds, covers subject/keep-out, below min size, contrast, overflow ("doesn't fit"), fonts not loaded (critical for Arabic). 100-point score; `autoFix` |
| 08-store | Saved projects + undo history |
| 09-pages, 09b, 09c-review | Router (`#home #events #templates #videos #projects #editor #review`), gallery thumbnails, review gallery for new designs |
| 10-editor, 10b-pagesbar | Editor tabs, drag/resize, pages (add/copy/reorder, page length 4–14 s or Auto) |
| 11-assistant, 11b-cardread, 11c-ocr | AI assistant (`/api/assist`), card reading (`/api/read-card`, Claude vision; or Tesseract on device) → review form → one page per function |
| 12-video | `buildPlan` (story mode: groups of roles appear one by one, then the full card), `buildProjectPlan` (multi-page), timing (~3 words/s reading, min 2 s, max 7 s, fade in 1.1 s, fade out 0.7 s, rise 26 px), `checkPlan` (layout + edge-while-rising + reading time), **`drawFrame(ctx, plan, T, scale)`**, `startMusic` (WebAudio pad or uploaded file), `renderVideoBlob` (MediaRecorder, real time, WebM or MP4) |
| 13-export | PNG/JPG/PDF, share sheet |
| 14-main | Event wiring, `main()`, and `window.QI` test hooks (drawFrame, buildProjectPlan, makeScene, prepareMedia, validateScene, autoFix, …) |

## 3. Video pipeline today

`openVideo` → `buildProjectPlan(S.pages, mode, pace)` → `checkPlan` (record disabled if any critical) → `renderVideoBlob` plays `drawFrame` with `performance.now()` into `canvas.captureStream(30)` + MediaRecorder. Tab must stay open; output WebM on most browsers.

What `drawFrame` depends on besides `T`:
1. Live `<video>` elements (`MEDIA.videos`, autoplay + loop) for video backgrounds/decorations.
2. Image loading (`ART` painted pictures, media images) and `bgCache` keyed on `artReady`.
3. Web fonts loaded from Google Fonts.
4. Music is real-time WebAudio, not part of `drawFrame`.
Particles use a fixed seed (`rng(99)`), so they are deterministic.

## 4. Quick Invitations (separate repo `akyanu4/invite-app-worker`, must stay untouched)

- Expo/React Native web app on Vercel, single function router `app/server/routes.ts`, Neon Postgres (raw SQL, tables created in `app/server/db.ts`), scrypt + HMAC tokens, `WORKER_SECRET` worker auth, `orders` queue claimed with `FOR UPDATE SKIP LOCKED`, 20-min stuck recovery, UPI/UTR + promo codes, admin screen (payments, held videos, shops, promos).
- Python worker (`worker/worker.py` ~3,800 lines + `openings.py` ~1,500): Pillow text PNGs + FFmpeg, auto placement in calm areas, quality pass, card reading, field/event rules, shop end card. Runs on Windows at `C:\invite_worker` as a Scheduled Task; uploads to Cloudinary.
- Designs: 62 `templates/*/template.json` (scenes → slots with x/y/size/font/in/dur/reveal), ~270 variations in `mixes.json`, 88 `background.mp4` (~1.1 GB), art library ~195 MB (calligraphy, washes, illustrations, flow clips, openings). Reveals used: blur, ink, grow; transitions: fade, cut.

## 5. Direction agreed (Dec 2026)

Studio becomes the product. HD videos are rendered on the Windows PC by running the Studio's own code in headless Chrome, frame by frame, into FFmpeg (H.264, 1080×1920, 30 fps, AAC, yuv420p, faststart). Quick Invitations keeps running unchanged until the Studio is ready; its designs, art and rules are copied/ported later.

Pilot (2 days): render mode + local renderer (Day 1); "Get HD video" order table + worker loop + 8–10 painted backgrounds (Day 2). Deferred: accounts, payments, admin, rule port, full template conversion, openings, effects library, Windows service hardening.

## 6. Added in Dec 2026 (HD videos + animated stories)

- **Render mode** `src/js/13b-render.js` (`?render=1`, `window.QI_RENDER`): frame-stepped drawing with local fonts (`media/fonts`), exact video seeking, offline audio. **Worker** `worker/render.mjs` (Chrome + FFmpeg → H.264 1080×1920, yuv420p BT.709, size capped ~15 MB) and `worker/worker.mjs` (order loop, heartbeats, Cloudinary upload, low priority). HD orders: `api/hd-order|hd-status|hd-worker`, table `hd_jobs` in its own Neon DB (`quick-invite-hd`). Browser recording ("Create video file") unchanged.
- **Animated stories** `src/js/04e-stories.js` + `media/qi/` from `tools/import_qi_stories.py` (reads invite-app-worker read-only). A story = pages (bismillah, invite, couple, groom, bride, one per event by keyword, save, dua, closing). Page fields: `bg.from/until` (start point; own player keyed `src|from`), `textDelay`, `reveal: 'blur'`, `palette`, `motion: 'video'`, `dur`. Washes/pop-ups are `behind` media (drawn first, not overlap-checked). Text box per page: design slots / `fit_box`, moved to the calmest part of the frames unless the design fixes it. Phone copies 540×960 trimmed (`bg-trims.json`); HD uses `C:\invite_worker\templates\<name>\background.mp4` cut the same way.
- Engine: `videoTargets()/syncVideos()` video clock shared by preview, recording and HD; `scenePalette()`; script names get wider word gaps; layout/checks use the design's role minimums (`roleOf`).
- Review queue: `fc_story_ivory` (groom page text crosses painted faces).
- Shop end card `src/js/12c-endcard.js` (MS Video World Digitals, 9700760610) closes every video; checkbox in the video panel, `endCard` in HD manifests.

## 7. Added 5 Dec 2026 (effects, fonts, text sizing, worker upkeep)

- **Effects library** `src/js/12d-effects.js`: `TEXT_FX` (21 text entrances, page-wide `scene.fx` or per line `el.fx`; RTL-aware masks) and `OBJ_FX` (15 page animations in `scene.objects`, max 3, amount light/medium/rich; curtains hold the text via `objectsHold`). Editor **Motion** tab with live preview. Effect length extends `lastIn`, so reading time grows with it.
- **Fonts**: Bodoni Moda, Italiana, Gulzar, Scheherazade New, Aref Ruqaa, Reem Kufi; all faces local in `media/fonts` (woff2 with per-script `unicodeRange`) for HD.
- **Text sizing** (`layoutScene`): grows words into free space (target ~80% of the area, max 1.45x; short lines keep their row count, names may wrap; fixed pictures are obstacles), shrinks gaps before letters, `PHONE_FLOOR` minimum sizes on 9:16, `scene.textSize` slider (null = Auto). Fixed pictures at the top/bottom of the area shorten it.
- **Free space**: story import `extend_calm` grows auto-placed areas over calm background (67th-percentile row busyness, max +45% per side; designer `fit_box` areas untouched). Customer uploads: `src/js/05c-freespace.js` measures the picture/video in the browser and stores `media.text` / `bg.text`.
- **Checks**: text on a picture (media/photo) is critical; layout warnings travel into the HD report.
- **Worker**: optional `AUTO_UPDATE=1` (fast-forward between orders, rollback on failed build, supervisor restart); `HD_CACHE_GB` cache limit (LRU).
- **55 animated designs** (every multi-page Quick Invitations design; `wedding_journey` skipped, unreadable). Import also measures `settle_time` (share of the text area still changing): words wait for doors, curtains and camera moves. `trim_busy` keeps the text box on calm rows; `areaFull` is the designer's whole box, used by `layoutScene` only when the wording doesn't fit the calm part (`_fit.full`, and the checks use the same box). Calligraphy inside the text area joins the text flow (`inFlow` media). A page whose video hasn't reached its start point shows a captured frame from its own part (`videoSource`).


## 8. Text rules (our own)
`src/js/05d-textrules.js`. Quick Invitations' rules are only a reference; side-by-side test: `node tests/text-rules.mjs --all`.
- `tidyCard()` cleans every read card before review: relations misread ("DJfo" → "D/o") and taken out of names into the
  parents' line, ALL-CAPS made readable, Hijri date on its own quieter line, hall split from its address, times written
  one way, functions in date order, duplicates merged. Running it twice changes nothing.
- `storyFlowRules()` gives each story line one role and one size from a single hierarchy (`STORY_SIZE`), instead of
  each design's pixel sizes: names large with "with" small, "S/O MR. & MRS." one quiet line above the father's name,
  the message kept whole (the layout wraps it evenly), no capitals on lines over 30 characters, long family lines set
  as readable text, not script.
- A card never shows the sample family: personal lines start empty; the sending side's parents come from the hosts.
- `splitFullPages()`: a story page whose words can't fit at a readable size continues on a second page with the same
  picture (in the quick check and in HD rendering, after fonts and pictures load).
- Result on all 56 animated designs × 3 test cards: imported rules 39 critical problems and 56 names with a relation
  in them; ours 0 and 0, and half as many pages needing a soft panel.

## 9. Motion library (one library for automatic and manual video building)
- `12d-effects.js`: `TEXT_FX` — 21 line entrances plus 14 Adobe-style animators (`animator()`: Fade Up Characters,
  Typewriter, Blur by Character, Drop In / Scale Up / Rotate In Characters, Random Fade Up, Raining Characters, Fade
  from Centre, Tracking In, Fade In / Slide Up / Blur by Word, Wave In), drawn letter by letter in `drawText`
  (`c.__fxChars`); joined scripts (Urdu, Arabic) are never cut apart, they fade whole. `OBJ_FX` — 19 page
  animations (new: falling marigolds, doves, diyas, butterflies); they keep a soft clear zone around the words.
- `12f-motion.js`: `HOLD_FX` (while it is read), `EXIT_FX` (words leave), `PIC_FX` + `PIC_LOOP` (calligraphy,
  illustrations, photos, dividers), `MOTION_STYLES` (8 looks: Royal Nizami, Traditional Nikah, Modern Luxury,
  Mughal Royal, Minimal Floral, Emerald & Gold, Ivory & Champagne, Contemporary Indian). `autoMotionStyle()` picks
  one from the design; `autoMotion()` puts it on new pages (projects, card reader, stories, quick video) and follows
  a design change. Order of choice: the line's own effect → the page's → the style's for that kind of line.
- `12g-motionlib.js`: **Motion library** page (`#motion`) with every item playing on a real design, and buttons to
  use it on the open invitation. `12h-dragfx.js`: tiles in the editor's Motion tab to **drag onto a line, a picture
  or the page** (mouse or finger; tap-then-tap also works).
- Tests (`npm test` §5): every item settles before it must be read, never moves words more than a few pixels while
  they are read, and draws through the same video code as the HD renderer.

## 10. Cinematic films (background kind 'film')
- `12i-film.js`: the film engine. A film is a story whose pages have `bg: { kind: 'film', film, scene, media? }`.
  `drawFilmBackground(c, scene, u, pageDur)` draws the scene at time u: cached layers moved by a camera with parallax
  (`filmLayer`, `filmCamAt`, `filmDepth`), light (`rays`, `filmGlow`, `filmDarkReveal`, `lightSweep`), particles
  (`dust`, `petals`, `fireflies`), objects that move on their own (`chandelier`, `lantern`, doors), and transitions
  drawn into the picture (`tin`/`tout`: warm bloom or dip to dark). `filmOnVideo()` runs a scene on one of the
  existing painted videos (camera on the video, our light/particles over it); text areas are the video's own.
- `12j-film-mughal.js`: **Royal Mughal Palace** (on painted videos: moonlit arch, royal doors, chandelier hall,
  lantern courtyard, palace at night) and **Mughal Night Palace** (fully drawn). Creative concept and scene list at
  the top of the file. Words come only from the person's details, through the same text rules, layout and checks.
- Same pipeline as every design: Motion style "Cinematic Title" is chosen automatically; the HD worker renders it.
  Tested as a real MP4 (`node worker/render.mjs --sample film_mughal_royal --story --out film.mp4`): 1080x1920
  H.264 + AAC, every scene scored 100. Paid AI video was not used (owner's choice); scenes can later take Veo clips
  as their video without code changes.
- Two pages in a row on the same video: the page on screen keeps the video until it ends (`videoTargets`).

## 11. Scattered Blur look (from a customer's reference video)
- Text entrance `scatter_blur` (Scattered Blur-In): letters in random order, each starting stretched sideways with a
  horizontal motion blur (fading copies along its path, `t.sx`/`t.mb` in drawText) and snapping sharp into place.
- Exit `scatter_out`: the same, in reverse. Emphasis `glint`: a sparkle travelling along the line (`drawGlint`).
- Picture entrance `ink`: revealed through spreading ink blots (`inkBlots` clip). Text option `depth`: a stacked
  shadow under the letters (Text tab → Options → Depth shadow).
- Motion style `floral_blur` ("Scattered Blur") puts these together.

## 12. Card photos, art library, payments (Dec 2026)
- **Card photos** (`10c-photo.js`): smart crop on the people (skin tones, weighted to faces), drag/zoom framing,
  couple pairs (`asset2`), shapes circle/oval/arch/Mughal arch/scalloped/rounded, frames gold/double/ornate/white/none,
  position above/top/below the names or free; size check for soft photos.
- **Art library** (`10d-artlib.js`, `media/artlib/` from `tools/import_art.py`, read-only copy of Quick Invitations art):
  calligraphy recoloured to the design (`el.tint`) and placed above the words (replaces a typed Bismillah), washes behind
  the page (`el.wash`), illustrations/sketches/ornaments in the clear part of the card.
- **Payments, shops, admin** (`api/hd-pay.js`, `api/shop.js`, `api/admin.js`, `12r-accounts.js`): pay first, then
  made (the worker claims only `pay_status = 'paid'`); UPI link + QR, UTR, promo codes (`studio_promos`); shops
  (`studio_shops`, approval, shop price, end card saved to the account); `#admin` for payments, orders, shops, codes.
  Settings (Vercel): `UPI_VPA` (turns payments on), `UPI_NAME`, `PRICE_CUSTOMER` (200), `PRICE_SHOP` (50),
  `SESSION_SECRET` (≥24 characters, sign-in), `ADMIN_PASSWORD` (≥12 characters). Separate from Quick Invitations.
