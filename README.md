# Quick Invite Studio

Design elegant invitations in the browser in a few minutes: wedding, Nikah, Walima, engagement,
birthday, anniversary, baby shower, housewarming, corporate and other events. Strong on Hyderabadi /
South Asian wedding styles.

- 15 templates × 3 colour versions, drawn in code (arches, jaali, florals, lanterns, skylines)
- Live editor: text, date/time pickers, photos, fonts, size, colour, alignment, spacing, drag/resize, decorations, undo/redo
- Layout validation on every edit (overlaps, bounds, decorations, alignment, readable sizes, contrast against the real pixels,
  clipping, spacing, long names, safe margins), a 100-point score and one-tap fixes; critical problems block export
- AI assistant (`/api/assist`, Claude) with a built-in rule-based fallback
- Read a printed card (`/api/read-card`, Claude vision): upload up to 4 card photos, check the details it read, and get one page per function (same reading rules as the Quick Invitations worker). Without an API key, cards are read on the device instead (Tesseract, served from /vendor/tess): free and private, but names in script fonts usually need typing
- Export PNG, JPG, print-ready 5×7 PDF, and a multi-scene video (MP4 where the browser supports it, otherwise WebM)
- Share to WhatsApp / Instagram / Facebook through the phone's share sheet
- **Pages**: an invitation can have several pages, each with its own text, background or animation, decorations and
  length. The video plays them in order with cross-fades; the PDF has one page per page.
- Projects are saved in the visitor's browser (localStorage)
- **Animations and images**: MP4/WebM loops as animated backgrounds or decorations, PNG (transparent) or JPG decorations.
  They play live in the editor and in video exports; picture/PDF exports use the current frame. Contrast is checked on
  6 frames across each loop. Visitors can upload their own (videos are kept in the browser's IndexedDB).
- **Video invitations** page (`#videos`) runs the full Quick Invitations app (quickinvitations.vercel.app) inside
  the site: same designs, sorting, story designs, card upload, ordering, payment and downloads. Visitors stay on Quick Invite.

Turning a **printed card photo** into a video is done by the separate Quick Invitations app
(https://quickinvitations.vercel.app, its own repo), shown inside the Video invitations page.

## Structure

```
src/index.html      page shell (icons as ${'name'} placeholders)
src/styles.css      design system
src/js/01-util.js … 14-main.js
  02-fonts          typography library and pairings
  03-ornaments      drawn motifs
  04-templates      templates, palettes, text columns, keep-out zones
  05-content        events, text roles, sample wording, scene model
  05b-media         MP4/PNG media: library, uploads (IndexedDB), live video frames, frame sampling
  06-render         layout engine + canvas renderer (preview, exports and video share it)
  07-validate       layout checks, QA score, auto-fix
  08-store          saved projects, undo history
  09-pages          home, events, gallery, projects
  09b-library       Video invitations page (Quick Invitations app inside the site)
  10-editor         editor and tabs
  10b-pagesbar      pages: add, copy, reorder, delete, page length
  11-assistant      AI assistant + fallback
  11b-cardread      card photo → review form → pages
  11c-ocr           on-device card reading (Tesseract) + sorting lines into details
  12-video          scenes, animation, music, recording
  13-export         PNG/JPG/PDF and sharing
media/              built-in animations and images + library.json (copied to dist/media by the build)
api/assist.js       Vercel Function: Claude suggestions
api/read-card.js    Vercel Function: reads card photos with Claude (save_card tool)
build.mjs           inlines everything into dist/index.html
```

## Run locally

```
npm run dev        # builds and serves dist/ on http://localhost:3000
```

The AI route only runs on Vercel (or `vercel dev`); locally the studio uses its built-in assistant.

## Deploy on Vercel

1. Push this folder to a new GitHub repo and import it in Vercel (no framework preset; `vercel.json` sets the build).
2. Settings → Environment Variables: `ANTHROPIC_API_KEY` (and optionally `INVITE_AI_MODEL` for card reading, default claude-sonnet-5-5, and `INVITE_AI_MODEL_FAST`, default claude-haiku-5-5). Without the key, cards are read on the device. AI card reading also needs a promo code: set `AI_PROMO_CODES` (comma separated, case doesn't matter) — codes are never stored in this repo.
3. Deploy. The site is `dist/index.html`; the assistant is `/api/assist`.

## Notes

- Fonts load from Google Fonts (all OFL licensed).
- Video is recorded in real time in the visitor's browser; keep the tab open while it records.

## Adding built-in animations

1. Copy the files into `media/` (keep MP4 loops short, 1080 px wide or less, ideally under 10 MB each).
2. List each one in `media/library.json`:
   `{ "file": "petals.mp4", "name": "Falling petals", "kind": "video", "use": "background" }`
   (`kind`: `video` or `image`; `use`: `background`, `decor` or `any`).
   Optional: `"text": [x0, y0, x1, y1]` (fractions of the picture where wording may go, so it never covers people),
   `"tone": "light"|"dark"`, `"poster": "posters/name.jpg"`, `"short": true` (clear space fits only a few lines).
3. Commit and push; Vercel redeploys and every visitor sees them in the pickers.

The current library (from the AI-made set): 34 illustrated/animated backgrounds (17 animated MP4 loops, 720×1280,
re-encoded without sound) and 10 transparent decorations (couples, doors, lantern, arch, rose corner, mehndi hand).

## Design library (100 new designs, in batches)

- New designs live in `src/js/04b-<collection>.js` (batch 1: `04b-royal-indian.js`); shared new ornaments in `src/js/03b-ornaments-royal.js`.
- A design can set its own `fonts` (display / script / body), per-line `roles` styling, its own `divider`, the `formats` it was checked for (`card`, `story`, `post` 4:5, `square` 1:1), a `collection`, `colors` tags and a `layout` description.
- New designs start with `status: 'review'`: they appear only on the review page (`/#review`), not in the gallery, editor list or AI suggestions. Approve them there, press **Copy summary**, and switch approved designs to `status: 'live'` (or remove the line).
- `TEMPLATES.md` is the inventory, generated from the code with validation results.
