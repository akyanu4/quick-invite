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
| D10 | 2026-12-06 | Compositions play "as designed" by default (each line at its own time, keyframes as set); "story" (one group at a time) is a choice per composition | Authoring needs to see exactly the timing it set. |
| D11 | 2026-12-06 | "Published" marks a composition as finished inside the studio only; showing it to customers is M7 | Nothing unfinished reaches customers. |
| D12 | 2026-12-06 | A render keeps its own copy of the composition; one active render per composition version | Editing never changes a job already queued; pressing Render twice doesn't queue it twice. |
| D13 | 2026-12-06 | Compositions are generated automatically by a rule-based combination engine (`12u-generator.js`), not drawn by hand and not by paid AI | Owner's direction: the advantage is an engine producing thousands of checked combinations from reusable parts. Rule-based keeps it free and repeatable (same choices and batch → same compositions). |
| D14 | 2026-12-06 | Generated compositions pass the customer layout check and the rendered-pixel check; pale metal lettering (silver, crystal, pearl) is never paired with a light background; a faint material goes back to the design's colour, and the name says so | Quality before quantity: nothing unreadable is saved. |
| D15 | 2026-12-06 | A generated composition keeps its recipe (what the generator combined). Publishing a composition **with a recipe** offers it to customers as a "Cinematic look" (this supersedes D11 for those; compositions without a recipe stay studio-only) | Owner: customers pick a look and add their own card; the admin publishes a look once, not per order. |
| D16 | 2026-12-06 | A published look is fixed: a customer's version is the recipe built again with their details, through the same checks. Edits made to the sample in the editor are not carried to customers (the recipe is) | Every customer video is one the admin approved; a customer's own wording never breaks the look. A customer is never refused for their wording: problems are shown in the usual check. |
