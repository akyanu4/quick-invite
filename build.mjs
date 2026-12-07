// Builds Quick Invite Studio into one self-contained page: dist/index.html
// Usage:  npm run build   (writes dist/index.html)
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, 'src');
const html = readFileSync(join(src, 'index.html'), 'utf8');
const css = readFileSync(join(src, 'styles.css'), 'utf8');
const files = readdirSync(join(src, 'js')).filter((f) => f.endsWith('.js')).sort();
// shared with the server: plain modules from api/_lib, included without their "export" words
const shared = ['fxrecipe.js'].map((f) => `// ==== api/_lib/${f} (shared) ====\n` + readFileSync(join(here, 'api', '_lib', f), 'utf8').replace(/^export /gm, ''));
const js = [...shared, ...files.map((f) => `// ==== ${f} ====\n` + readFileSync(join(src, 'js', f), 'utf8'))].join('\n');
if (/<\/script/i.test(js)) throw new Error('JS must not contain a closing script tag');

const icon = (n) => `<svg class="ic" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const out = html
  .replace('/*@@CSS@@*/', () => css)
  .replace(/\$\{'([a-z-]+)'\}/g, (_, n) => icon(n))
  .replace('/*@@JS@@*/', () => `(() => {\n'use strict';\n${js}\n})();`);

const target = process.argv[2] || join(here, 'dist', 'index.html');
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, out);
// built-in animations and images (media/library.json + files) are served next to the page
// the on-device card reader (Tesseract, Apache-2.0) is served from our own site, loaded only when someone reads a card
const tess = join(dirname(target), 'vendor', 'tess'), nm = join(here, 'node_modules');
if (existsSync(join(nm, 'tesseract.js'))) {
  mkdirSync(tess, { recursive: true });
  for (const [from, to] of [
    ['tesseract.js/dist/tesseract.min.js', 'tesseract.min.js'], ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
    ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
    ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
    ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
  ]) cpSync(join(nm, from), join(tess, to));
} else console.warn('note: run npm install to include the on-device card reader');
if (existsSync(join(here, 'media'))) cpSync(join(here, 'media'), join(dirname(target), 'media'), { recursive: true });
console.log(`studio.html: ${(out.length / 1024).toFixed(0)} KB from ${files.length} modules -> ${target}`);
