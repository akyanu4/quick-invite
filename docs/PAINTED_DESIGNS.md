# Adding a painted or cinematic floral design

Painted and floral video designs (Rose Petal Ribbons, Nizami Candlelight, Ivory Rose Elegance, Golden Floral Palace,
Fairy-Light Rose Canopy and the others) are made by one tool, `tools/painted_frames.py`, from a still painting or an
AI-animated video. A new design is one entry in `tools/painted/designs.json` and one command. Nothing is placed by hand:
the tool measures where the words go and keeps that place calm.

## 1. Make the picture

Generate a 9:16 portrait picture (1080 x 1920 or larger) of a decorated frame with a large plain centre. Good prompt
habits, learned the hard way:

- Describe the plain centre in words ("a large smooth plain panel, completely empty"), **never with numbers or
  percentages**: image generators then draw rulers and guide lines into the picture.
- End with: *No text, no letters, no people, no watermark, no lines or rulers.*
- To animate it in a video tool: *Slow, gentle cinematic motion ... The camera stays almost still. The plain panel in
  the centre stays completely clear: nothing moves across it, no sparkle trails.*

## 2. Add the entry

Put the file in `tools/painted/` and add an entry to `tools/painted/designs.json`:

| Field | What it is |
|---|---|
| `id` | `pf_…` (painting), `pv_…` / `fl_…` (video); the design is `qs_<id>` |
| `image` or `video` | the still painting (animated by the tool) or the animated video |
| `intro` | optional wordless opening shot from another video: `{id, video, from, dur}` |
| `name`, `description` | as customers see them |
| `look`, `occasions`, `colors` | where it is listed (look: classic, modern, traditional …) |
| `fonts` | `display` (headings, venue, date, address), `script` (names, families), `body`, `serifBody` (message) |
| `palette` | `accent`, `ink`, `muted`, `line`: words' colours for the panel's tone (dark words on a light panel) |
| `art` | colour of the Arabic calligraphy (it is recoloured from the gold originals) |
| `motion` | style, entrance per kind of line, holds, exit, calligraphy motion, camera moves, transitions (see below) |
| `sway_zones` | paintings only: which parts are soft (garlands, drapes) so the wind moves them; default: the whole border |

`motion` example (Rose Petal Ribbons):

```json
{"style": "ivory_champagne", "objects": [],
 "text": {"names": "signature", "venue": "golden_reveal", "date": "scale_fade", "message": "fade_words"},
 "hold": {"names": "breathe", "venue": "glint"}, "weights": {"message": 300},
 "exit": "blur_out", "pic": "glow_in", "picLoop": "glow",
 "cams": ["push_in", "drift", "zoom_in"], "camIntensity": 0.5, "transitions": ["petal_wipe", "bloom", "soft_focus"]}
```

`objects: []` adds no particles of its own (use it when the video already has petals or sparkle).

## 3. Build, number, check

```
python3 tools/painted_frames.py build tools/painted/designs.json <id>   # videos, poster, calligraphy, story entry
node tools/assign_codes.mjs                                            # its permanent number (QIV…)
node build.mjs && node tests/run.mjs
```

Then render it with sample names through the HD renderer and look at the pages; the frame check prints any finding.
Commit `tools/painted`, `media/qi` (stories.json, codes.json, bg, bg-hd, posters, art).

## What the tool does by itself

- **Measures the words' place**: on the median of frames spread over the clip (whatever drifts is gone), with small
  bright specks removed (they are removed from the panel later too); the largest calm rectangle near the middle,
  favouring width (words need width); the calm threshold is relaxed a step at a time for a glow full of fine sparkle.
- **No calm place at all** (a curtain of fairy lights): a soft frosted veil behind the words' area.
- **Keeps the panel calm**: inside it, glitter and sparkle trails are taken out frame by frame (petals stay); if the
  panel is still busy (dense bokeh), the dust keeps drifting but is softened behind the words (`dust_in_panel`, 0.65 by default).
- **Pause** (`pause_at`, `page_extra`, `text_delay`): the background eases to a stop that many seconds into each page, the words arrive as it settles and the page runs longer so they stay up on the still picture.
- **Easel** (`veil_style: "easel"`, `wood_bgr`, `canvas_bgr`, `easel_frame`, `gold_bgr`, `easel_roses`, `easel_roses_scale`, `veil_bottom_in`): a walnut easel holding a linen canvas in a gilded frame stands in front of the picture; `easel_roses` (a box of the picture) cuts flowers from the picture itself and lays them on two corners of the frame; the words sit on the canvas, clear of the roses.
- **Board** (`veil_style: "board"`, `veil_box`, `veil_top_in`): for a background with no calm place, an ivory board with a gold frame stands in front of it and holds the words and pictures (instead of the frosted veil).
- **Deepens a mid-tone dark panel** so light words read at 4.5:1.
- **Paintings**: sparkle on pearls, crystals and metal; a light sweep; lamps flicker only in dark scenes; a round cool
  light (the moon) glows; the wind sways the soft parts.
- **Extends** an 8-second clip to about 15 seconds with a dissolve; previews ≤ 1 Mbit/s, HD copies ≤ 4.5 Mbit/s in
  `media/qi/bg-hd` (the PC worker uses them for HD orders).
- **Records the tone** of each scene (light or dark), so colours chosen before the frames are sampled are right.

## Before a video is made

The frame check (`inspectAndFix`, in `src/js/13b-render.js`) looks at every page when its first line arrives, when all
have, and before it leaves: contrast, busy picture under words and calligraphy, names too small, text that does not
fit. It moves calligraphy and the words' block clear of borders, adds a soft panel only as a last resort, and stops an
HD order only for words that cannot be read.

### A picture with its own place for the words

When the video already has a blank canvas, sign or card (for example an easel), give its position by hand instead of
letting the tool measure: `panel` (the blank surface, fractions of the 1080×1920 frame), `area` (where the words may go,
clear of any flowers or ribbon over the surface), optional `area_full` (a wider space for crowded pages; by default the
same as `area`) and `tone`. No veil is laid, and calligraphy never climbs above the surface.

### Check the motion before going live

The frame check looks at still moments. Before a design goes live, also watch it as video:

    node tools/motion_check.mjs qs_<design id>

It renders the story with the HD renderer and fails when any second blinks (pixels flipping brighter and darker on
consecutive frames) above 0.5% of the picture. Page-change sweeps are listed apart and don't fail it.

### A story cut from several clips (`shots`)

A design with `clips` (name → file) and `shots` builds one story from several clips, one shot per page: `scene` (the
wedding page it carries, or `intro` with `pictureOnly`), `bg` (a clip name, or another design's finished background),
`from`/`until`, `dur`, `panel` (where the blank card sits once it has settled), `delay` (when the words arrive) and
`speed: 1` (play the clip at its own pace and hold its last frame, for a card that opens or slides in). Example:
`cs_amethyst` (Amethyst Card Reveal).
