// ───────────────────────────── typography system ─────────────────────────────
// One library for every template. Weights stay light/regular/medium on purpose (no bold display type).
const FONTS = {
  'Cormorant Garamond': { kind: 'serif', weights: [300, 400, 500, 600], label: 'Cormorant Garamond' },
  'Playfair Display': { kind: 'serif', weights: [400, 500, 600], label: 'Playfair Display' },
  'Cinzel': { kind: 'serif', weights: [400, 500, 600], label: 'Cinzel', caps: true },
  'EB Garamond': { kind: 'serif', weights: [400, 500, 600], label: 'EB Garamond' },
  'Libre Baskerville': { kind: 'serif', weights: [400], label: 'Libre Baskerville' },
  'Bodoni Moda': { kind: 'serif', weights: [400, 500], label: 'Bodoni Moda' },
  'Italiana': { kind: 'serif', weights: [400], label: 'Italiana', caps: true },
  'Lora': { kind: 'serif', weights: [400, 500, 600], label: 'Lora' },
  'Pinyon Script': { kind: 'script', weights: [400], label: 'Pinyon Script' },
  'Great Vibes': { kind: 'script', weights: [400], label: 'Great Vibes' },
  'Allura': { kind: 'script', weights: [400], label: 'Allura' },
  'Alex Brush': { kind: 'script', weights: [400], label: 'Alex Brush' },
  'Montserrat': { kind: 'sans', weights: [300, 400, 500], label: 'Montserrat' },
  'Lato': { kind: 'sans', weights: [300, 400], label: 'Lato' },
  'Poppins': { kind: 'sans', weights: [300, 400], label: 'Poppins' },
  'Open Sans': { kind: 'sans', weights: [400], label: 'Open Sans' },
  'Amiri': { kind: 'arabic', weights: [400], label: 'Amiri (Arabic)', arabic: true },
  'Noto Naskh Arabic': { kind: 'arabic', weights: [400], label: 'Noto Naskh Arabic', arabic: true },
  'Noto Nastaliq Urdu': { kind: 'arabic', weights: [400], label: 'Noto Nastaliq Urdu', arabic: true, tall: true },
  'Gulzar': { kind: 'arabic', weights: [400], label: 'Gulzar (Urdu Nastaliq)', arabic: true, tall: true },
  'Scheherazade New': { kind: 'arabic', weights: [400, 500], label: 'Scheherazade New', arabic: true },
  'Aref Ruqaa': { kind: 'arabic', weights: [400], label: 'Aref Ruqaa (calligraphic)', arabic: true },
  'Reem Kufi': { kind: 'arabic', weights: [400, 500], label: 'Reem Kufi (Kufic)', arabic: true },
};
const FONT_GROUPS = [['serif', 'Elegant serif'], ['script', 'Script (names only)'], ['sans', 'Clean sans'], ['arabic', 'Urdu & Arabic']];

/** Ready-made pairings from the project's typography brief. */
const PAIRINGS = {
  royal: { label: 'Royal', display: 'Cormorant Garamond', script: 'Pinyon Script', body: 'Montserrat' },
  modern: { label: 'Modern', display: 'Playfair Display', script: 'Playfair Display', body: 'Montserrat', serifBody: 'Lora' },
  traditional: { label: 'Traditional', display: 'Cinzel', script: 'Great Vibes', body: 'EB Garamond' },
  urdu: { label: 'Urdu traditional', display: 'Cormorant Garamond', script: 'Pinyon Script', body: 'Cormorant Garamond', urdu: 'Noto Nastaliq Urdu' },
  classic: { label: 'Classic', display: 'Libre Baskerville', script: 'Allura', body: 'Lato' },
  soft: { label: 'Soft', display: 'Lora', script: 'Alex Brush', body: 'Lato' },
};

const FONTS_CSS = 'https://fonts.googleapis.com/css2?family=Alex+Brush&family=Allura&family=Amiri&family=Cinzel:wght@400;500;600&family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;1,400&family=EB+Garamond:wght@400;500;600&family=Great+Vibes&family=Lato:wght@300;400&family=Libre+Baskerville&family=Lora:wght@400;500;600&family=Montserrat:wght@300;400;500&family=Noto+Naskh+Arabic&family=Noto+Nastaliq+Urdu&family=Open+Sans&family=Pinyon+Script&family=Playfair+Display:wght@400;500;600&family=Poppins:wght@300;400&family=Bodoni+Moda:wght@400;500&family=Italiana&family=Gulzar&family=Scheherazade+New:wght@400;500&family=Aref+Ruqaa&family=Reem+Kufi:wght@400;500&display=swap';

const fontState = { ready: false, failed: new Set() };

/** Load every face the canvas uses; the canvas cannot draw a web font that the page has not loaded. */
async function loadFonts() {
  const jobs = [];
  for (const [fam, f] of Object.entries(FONTS)) {
    for (const w of f.weights) {
      const sample = f.arabic ? 'بسم الله' : 'Aa';
      jobs.push(document.fonts.load(`${w} 40px "${fam}"`, sample).then((list) => { if (!list.length) fontState.failed.add(fam); }).catch(() => fontState.failed.add(fam)));
    }
  }
  await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 9000))]);
  fontState.ready = true;
}

function fontLoaded(fam, weight = 400) {
  try { return document.fonts.check(`${weight} 40px "${fam}"`) && !fontState.failed.has(fam); } catch { return false; }
}

function fontStack(fam) {
  const f = FONTS[fam];
  const fb = !f ? 'serif' : f.kind === 'sans' ? 'sans-serif' : f.kind === 'arabic' ? 'serif' : 'serif';
  return `"${fam}", ${fb}`;
}
