# Switching on HD videos (Quick Invite Studio)

Nothing here touches Quick Invitations (quickinvitations.vercel.app) or its database.

## 1. Database (Neon, free)
Create a **new** Neon database for the studio (Vercel → quick-invite project → Storage → Create Database → Neon, or neon.tech).
A separate database keeps Quick Invitations' free hours untouched. The app creates its own tables (`hd_jobs`, `hd_workers`) on first use.
Vercel adds `DATABASE_URL` to the project automatically when the database is connected.

## 2. Vercel environment variables (quick-invite project → Settings → Environment Variables)
- `DATABASE_URL` — from step 1 (automatic if connected through Vercel)
- `WORKER_SECRET` — a long random value (at least 24 characters). The same value goes into the PC's `worker/.env`.

## 3. Deploy
Merge branch `hd-render` into `main` (or deploy it). Until steps 1–2 are done, the "Get HD video" button only shows
"HD videos are not switched on yet"; everything else in the studio works as before.

## 4. Rendering PC
Follow `worker/README.md`: install Node, Chrome, FFmpeg; `npm ci` + `npm run build`; `worker\.env` with
`QI_API_URL` (the studio's address), `WORKER_SECRET` (videos go to R2 through upload links from the studio: set
`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL` in Vercel; the bucket needs this
CORS policy: uploads (PUT) only from the studio, reads from anywhere, because the PC's render page at 127.0.0.1 loads
customers' songs from the bucket:
`[{"AllowedOrigins":["https://quick-invite.vercel.app"],"AllowedMethods":["PUT","GET","HEAD"],"AllowedHeaders":["content-type"],"MaxAgeSeconds":3600},{"AllowedOrigins":["*"],"AllowedMethods":["GET","HEAD"],"MaxAgeSeconds":3600}]`); test with `node worker.mjs --once`; then NSSM.

## 5. Check
Open the studio on a phone → a design → Video → Get HD video → switch to 9:16 if asked → send. The PC log should show
the order within 15 minutes (sooner if it just made one), and the phone shows "HD video ready".
