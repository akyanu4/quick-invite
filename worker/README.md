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

## Run it as the HD worker (takes orders from the studio)

1. Copy `worker\.env.example` to `worker\.env` and fill in `QI_API_URL`, `WORKER_SECRET` (same value as in Vercel)
   (same value as in Vercel). Videos go to Cloudflare R2 (`quick-invite/hd` folder): the R2 keys are only in Vercel,
   and the PC gets a one-time upload link for each video, so nothing about R2 goes in this file. `CLOUDINARY_URL` is
   only needed if the studio has no R2 set up (then videos go to Cloudinary as before).
2. Test one order: `node worker.mjs --once`
3. Keep it running: `node worker.mjs` (Ctrl+C hands the current order back to the queue). To start it with Windows and
   restart it after a crash, install it as a service with NSSM:
   ```
   nssm install QuickInviteHD "C:\Program Files\nodejs\node.exe" "C:\invitation-renderer\quick-invite\worker\worker.mjs"
   nssm set QuickInviteHD AppDirectory "C:\invitation-renderer\quick-invite\worker"
   nssm set QuickInviteHD AppExit Default Restart
   nssm start QuickInviteHD
   ```
It runs at lower priority than everything else (the Quick Invitations worker always wins the CPU), checks for orders
every 15 minutes when idle and every 10 seconds for 5 minutes after an order. Logs: `worker\logs\worker.log`.

## Keep it up to date by itself (optional)

Add `AUTO_UPDATE=1` to `worker/.env`. Between orders (never during one) the worker checks for a new version every
30 minutes (`HD_UPDATE_CHECK_MINUTES`), downloads it, rebuilds the studio and restarts itself when its own files
changed. If the new version does not build, it goes back to the one that worked and keeps making videos. If files in
the folder were edited by hand, it does not update and says so in the log. Without `AUTO_UPDATE=1`, update by hand:
`git pull`, `npm.cmd run build`, restart the worker.

## Start it with Windows and keep it running (recommended)
1. Close any HD worker window that is open now (only one worker may run on a PC).
2. Double-click `worker\windows\Install autostart.cmd` once. It puts a shortcut in your Windows Startup folder (no
   admin rights needed), offers to stop the PC from sleeping while plugged in, and offers to start the worker now.
3. From then on the worker starts, minimised, whenever you sign in to Windows. `Start HD worker.cmd` updates the
   code, builds the studio and runs the worker; if the worker ends it starts it again after a minute.
4. Inside, the worker restarts itself after updates and after crashes (10 s, then longer after repeated crashes, up
   to 5 minutes); an order it was making goes back to the queue. A lock file (`logs\worker.lock`) stops a second copy.
5. To stop it starting with Windows: `worker\windows\Remove autostart.cmd`.

The admin page (#admin) shows the PC: on or off, last seen, code version, free disk, and warns when paid videos are
waiting and the PC has not checked in. A second PC can run a worker too (its own WORKER_ID, same WORKER_SECRET); two
workers never take the same order.

Note: the Startup folder starts programs when someone signs in. If the PC restarts and nobody signs in, set Windows to
sign in automatically, or sign in once after a restart.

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

## Tested (Dec 2026, cloud test machine)

- Order from the studio's "Get HD video" button → queued → claimed → rendered → uploaded → "HD video ready" with Download/WhatsApp, no page errors.
- Worker killed mid-render (power cut): the order goes back to the queue when heartbeats stop (3 min) and is made on the next run.
- Worker stopped with Ctrl+C: the order is handed back at once and the restart does not use up one of its 3 attempts.
- Duplicate order of the same design within 10 minutes returns the same order; a second PC cannot complete another PC's order;
  requests without the worker secret are refused; links to outside files and non-9:16 designs are refused.
- The studio's own "Create video file" recording still works unchanged.

## Known limits (pilot)

- Uploaded user videos/photos stored only in a visitor's browser (IndexedDB) cannot be rendered on the PC until uploads go to cloud storage (Day 2).
- The `anim_doves_roses` background: the flying doves cross the text area mid-video. Its text box needs narrowing or it should not be used for long wording.

## Making the Quick Invitations videos smaller (one-off, in place)
`worker\windows\Shrink Quick Invitations videos.cmd` (or `node tools/shrink-videos.mjs`) re-encodes the app's finished
videos in `invites/final/` to at most 1,600 kbps (no visible difference, about a quarter of the size) and uploads each
back under the same name, so the app's links keep working. It skips videos that are already small or wouldn't shrink
by 30%, checks the length before replacing, remembers what is done (`logs/shrink-state.json`), and stops after 8 hours
(run again to continue). `--dry-run` lists what it would do; `--limit N` does N videos. Each download counts once as
Cloudinary bandwidth (about the video's size). Every original is kept on the PC first (`logs/shrink-originals/`);
`--restore <id>` or `--restore all` puts originals back. `Shrink - try 3 videos first.cmd` does the 3 oldest only,
to compare before doing the rest.
