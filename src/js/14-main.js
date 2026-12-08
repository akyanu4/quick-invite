// ───────────────────────────── start-up and wiring ─────────────────────────────
function bind() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act;
    if (act === 'create') { S.gal.event = ''; go('events'); return; }
    if (act === 'read-card') { e.preventDefault(); openCardReader('new'); return; }
    if (act === 'ai-home') { startProject('wedding', 'royal_nizami', 0); S.tab = 'ai'; setTimeout(() => setTab('ai'), 50); return; }
    editorAction(act);
  });
  $$('[data-close]').forEach((b) => (b.onclick = () => closeModal(b.closest('.modal').id)));
  $$('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) closeModal(m.id); }));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const m = $$('.modal').find((x) => !x.hidden); if (m) { if (m.id) closeModal(m.id); else $('.close', m)?.click(); } } }); // windows made on the fly (previews) have no id
  $$('#tabs [role=tab]').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
  $('#stage').addEventListener('pointerdown', (e) => { if (e.target.id === 'stage' || e.target.id === 'cv') { S.sel = null; drawOverlay(); if (S.tab === 'text') renderTab(); } });
  $('#gal-search').addEventListener('input', debounce((e) => { S.gal.q = e.target.value; renderGallery(); }, 200));
  $('#gal-style').onchange = (e) => { S.gal.style = e.target.value; renderGallery(); };
  $('#gal-col').onchange = (e) => { S.gal.col = e.target.value; renderGallery(); };
  $('#gal-colour').onchange = (e) => { S.gal.colour = e.target.value; renderGallery(); };
  $('#gal-price').onchange = (e) => { S.gal.price = e.target.value; renderGallery(); };
  $('#home-search').addEventListener('keydown', (e) => { if (e.key === 'Enter') { S.gal.q = e.target.value; S.gal.event = ''; go('templates'); } });
  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', () => { if (S.view === 'editor' && S.dirty) saveNow(true); });
}

async function main() {
  bind();
  initReview();
  route();
  await Promise.all([loadFonts(), loadFxLib()]); // published data-defined effects join the effect lists
  await STORIES.ready;
  bgCache.clear();
  route();
  if (S.view === 'editor') window.studioRefresh();
}

// test hooks for automated QA
window.QI = { inspectPlan, inspectAndFix, saveNow, storeGet, cloudOf, cloudSave, captureFrames, FXLIB, registerFx, compileFxRecipe, checkFxRecipe, fxRecipeAt, loadFxLib, fxRecipesOf, LY, layerMove, layerStart, layerDuplicate, layerDelete, layerName, assignVideoLanes, frameKey, recipeBuild, recipeFromDoc, cineLooks, openLook, useLook, pgTry, genStoryParts, genStoryRecipes, genStoryBuild, genStoryCount, genParts, genRecipes, genBuild, genCount, renderPlayground, openComposition, saveComposition, pgPreview, openProject, LOOKS, templateLook, itemLook, loadArtLib, addArt, openArtLibrary, photoFocus, PHOTO_SHAPES, PHOTO_FRAMES, composeLook, applyComposed, TRANSITIONS, PRESETS, applyPreset, PARTICLE_KINDS, ATMOS, CAMERA_PRESETS, PARTICLE_QUALITY, drawParticles, MATERIALS, TREATMENTS, applyTreatment, openTimeline, TL, setKey, keyAt, EASES, optOf, videoTargets, dropFx, MOTION_STYLES, HOLD_FX, EXIT_FX, PIC_FX, PIC_LOOP, motionCatalog, applyMotionStyle, autoMotionStyle, autoMotion, mlApply, tidyStoryPage, TEXT_RULES, tidyCard, splitParents, storyFlowRules, quickVideo, quickCheck, shopCard, endCardPage2: endCardPage, cleanLogo, hdManifest, MEDIA, videoSource, videoKey, findFreeSpace, bgTextArea, addUploadedMedia, TEXT_FX, OBJ_FX, fxDur, withEndCard, endCardPage, storyPages, storyFromCard, STORIES, isStory, O, artReady, ART, newDecorEl, parseDate, initialsOf, TEMPLATES, FORMATS, tplFormats, paletteOf, isLive, roleOf, S, TEMPLATES, EVENTS, FORMATS, makeScene, applyTemplate, validateScene, autoFix, layoutScene, renderToCanvas, buildPlan, buildProjectPlan, checkPlan, addPage, switchPage, drawFrame, localAssist, makePdf, underlaySample, layoutScene2: layoutScene, resolveColors, startProject, newTextEl, openCardReader, applyCard, cardRows, readOnDevice, parseCardLines, prepareMedia, fontState, fontLoaded, setTab, refresh, go };
if (RENDER.on) startRenderMode(); else main();
