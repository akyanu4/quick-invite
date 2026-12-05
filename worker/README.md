# HD video renderer (rendering PC)

Makes a WhatsApp-ready MP4 from a Quick Invite Studio design: H.264, 1080×1920, 30 fps, AAC audio, yuv420p,
fast start, ~15 MB for 35 s. It opens the studio in headless Chrome with `?render=1` and draws every frame with the
same code as the editor preview (checked pixel-identical), then FFmpeg encodes them. Nothing is recorded in real time.

The studio's own **Video → Record** (in-browser recording) is unchanged; this is an extra, higher-quality option.

## One-time setup on Windows

1. Install **Node.js 20+** (nodejs.org, LTS), **Google Chrome**, and **FFmpeg** (`winget install Gyan.FFmpeg`).
   Open a new PowerShell and check: `node -v`, `ffmpeg -version`.
2. Get the code: `git clone https://github.com/akyanu4/quick-invite C:\invitation-renderer\quick-invite`
   (this branch: `git checkout hd-render`).
3. Build the studio and install the worker:
   ```
   cd C:\invitation-renderer\quick-invite
   npm ci
   npm run build
   cd worker
   npm ci
   ```

Chrome is found automatically (Chrome or Edge in the usual folders); otherwise pass `--chrome "C:\path\chrome.exe"`.

## Try it

```
node render.mjs --sample royal_nizami --event wedding --out C:\invitation-renderer\test.mp4
node render.mjs --sample emerald_arch_nikah --event nikah --urdu --out C:\invitation-renderer\nikah.mp4
node render.mjs --sample minimal_ivory --event nikah --video bg/anim_doves_roses.mp4 --out C:\invitation-renderer\video.mp4
node render.mjs --manifest design.json --out invite.mp4
```

It prints the size, codec, length, file size, render speed and each scene's layout score. A design with a critical
layout problem (text outside the card, overlapping names, unreadable date, Urdu font missing) is refused unless
`--force` is given. The finished file is checked with ffprobe before it is reported as done.

Options: `--crf 20` `--maxrate 3.5M` `--preset medium` `--quality 0.95` `--chrome <path>` `--ffmpeg <path>` `--dist <built studio>`.

## Manifest

```json
{ "pages": [ /* the project's pages, as the studio saves them */ ], "mode": "story", "pace": 1, "music": "pad" }
```
`mode`: `story` (lines appear group by group, then the full card) or `reveal`. `music`: `pad`, `none`, or `file` with `musicUrl`.

## Speed (measured in the cloud test machine, Dec 2026)

| Design | 35 s video |
|---|---|
| Drawn in code or painted picture | 36–46 s |
| Moving video background | ~110 s |

Video backgrounds are converted once into an every-frame-a-keyframe copy (`worker/cache/`) so Chrome can jump to any
frame; that conversion happens on first use. Expect a home i5 without a graphics card to be 1.5–2× slower. Measure there first.

## Known limits (pilot)

- Poppins and Open Sans are not bundled yet (designs using them fall back to a similar font in HD).
- Uploaded user videos/photos stored only in a visitor's browser (IndexedDB) cannot be rendered on the PC until uploads go to cloud storage (Day 2).
- The `anim_doves_roses` background: the flying doves cross the text area mid-video. Its text box needs narrowing or it should not be used for long wording.
