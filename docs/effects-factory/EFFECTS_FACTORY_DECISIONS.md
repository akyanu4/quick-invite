# Effects Factory — Decisions

| # | Date | Decision | Why |
|---|---|---|---|
| D1 | 2026-12-06 | Build on the real stack (static SPA, Vercel Functions, Neon plain SQL, Cloudinary, PC worker), not Next.js/Prisma/R2 | The master plan named a stack the repository doesn't use. Migrating would rewrite ~11,000 working lines for no gain to customers. |
| D2 | 2026-12 | Keep Cloudinary, not R2 | Owner's choice; already working with the worker. |
| D3 | 2026-12 | No paid AI in effects; "describe a look" is rule-based | Owner's choice; keeps cost at zero and renders deterministic. |
| D4 | 2026-12 | One renderer: the app's own drawing code in headless Chrome | Preview and MP4 can never disagree; no second engine to keep in step. |
| D5 | 2026-12 | A composition is a project (`pages[]`); its JSON is the render manifest | Save, preview and render share one format; no conversion step that could lose settings. |
| D6 | 2026-12-06 | Effects already released to customers stay on; new Effects Factory tools (Playground, compositions, authoring) are admin only. An `EFFECTS_PUBLIC` switch (M2) can hide the customer effects | The plan asks for admin-only access, but these effects shipped earlier, passed tests and rendered videos; removing them would take features away from customers. The owner can switch them off. |
| D7 | 2026-12-06 | Playground renders go through the normal HD queue as paid jobs with price 0 and `source = 'playground'` | One queue, one worker, the same MP4 check; the admin page shows them with other orders. |
| D8 | 2026-12-06 | Compositions are saved with a version number; a save with an old version is refused | Two admin tabs can't silently overwrite each other. |
| D9 | 2026-12 | Fonts are Google Fonts (SIL Open Font License) bundled for rendering; art is the owner's Quick Invitations art | Licensing: OFL allows bundling and use in videos. |
