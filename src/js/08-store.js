// ───────────────────────────── projects + undo history ─────────────────────────────
// Projects live in this browser (localStorage). Photos are stored downscaled so several projects fit.

const STORE_KEY = 'quickinvite.projects.v1';
const mem = { projects: null };

function storeGet() {
  if (mem.projects) return mem.projects;
  try { mem.projects = JSON.parse(localStorage.getItem(STORE_KEY) || '[]'); } catch { mem.projects = []; }
  return mem.projects;
}
function storeWrite() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(mem.projects)); return true; }
  catch (e) { console.warn('save failed', e); return false; }
}
function clean(scene) {
  return JSON.parse(JSON.stringify(scene, (k, v) => (k.startsWith('_') ? undefined : v)));
}
function saveProject(scene) {
  const list = storeGet();
  scene.updated = Date.now();
  let thumb = '';
  try { thumb = renderToCanvas(scene, 240).toDataURL('image/jpeg', 0.72); } catch {}
  const rec = { id: scene.id, title: sceneTitle(scene), event: scene.event, template: scene.template, updated: scene.updated, thumb, scene: clean(scene) };
  const i = list.findIndex((p) => p.id === scene.id);
  if (i >= 0) list[i] = rec; else list.unshift(rec);
  list.sort((a, b) => b.updated - a.updated);
  if (storeWrite()) return true;
  // out of space: drop photos from the saved copy rather than lose the words
  rec.scene.assets = {}; rec.scene.elements = rec.scene.elements.filter((e) => e.type !== 'photo');
  if (rec.scene.bg.kind === 'image') rec.scene.bg.kind = 'template';
  return storeWrite() ? 'partial' : false;
}
function deleteProject(id) { mem.projects = storeGet().filter((p) => p.id !== id); storeWrite(); }
function loadProject(id) { const p = storeGet().find((x) => x.id === id); return p ? clone(p.scene) : null; }

/** Downscale an uploaded photo to at most `max` px and return a JPEG data URL. */
function fileToDataURL(file, max = 1400) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onerror = () => rej(new Error('Could not read the file.'));
    fr.onload = () => {
      const im = new Image();
      im.onerror = () => rej(new Error('That file is not a picture this browser can open.'));
      im.onload = () => {
        const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
        const cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        res(cv.toDataURL('image/jpeg', 0.86));
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

class History {
  constructor() { this.stack = []; this.i = -1; }
  reset(scene) { this.stack = [JSON.stringify(clean(scene))]; this.i = 0; }
  push(scene) {
    const s = JSON.stringify(clean(scene));
    if (this.stack[this.i] === s) return;
    this.stack = this.stack.slice(0, this.i + 1); this.stack.push(s);
    if (this.stack.length > 80) this.stack.shift(); this.i = this.stack.length - 1;
  }
  undo() { if (this.i > 0) return JSON.parse(this.stack[--this.i]); return null; }
  redo() { if (this.i < this.stack.length - 1) return JSON.parse(this.stack[++this.i]); return null; }
  get canUndo() { return this.i > 0; }
  get canRedo() { return this.i < this.stack.length - 1; }
}
