// Side by side: the imported Quick Invitations text rules (legacy) and our own rules, on the same read cards and the
// same animated designs. Measures what the user sees: critical problems after the rendered-frame check, pages that
// needed a soft panel, relations left inside names, lines that start below a readable size, how much the same kind of
// line changes size from design to design, and how far lines drift off the centre of their block.
//   node tests/text-rules.mjs [--all]    (default: every 4th design)
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import(join(root, 'worker/node_modules/playwright-core/index.mjs'));
const chrome = process.env.CHROME || ['/usr/bin/google-chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync);
const all = process.argv.includes('--all');
const shots = process.argv.includes('--shots');

// cards as readers really return them: clean, misread on device, all capitals, crowded
const CARDS = {
  clean: { event: 'wedding', hosts: 'Mr. & Mrs. Mohammed Abdul Rahman', message: 'request the pleasure of your company at the marriage of their son', groom_name: 'Mohammed Faisal Rahman', groom_parents: 'S/o Mr. & Mrs. Mohammed Abdul Rahman', bride_name: 'Ayesha Siddiqua', bride_parents: 'D/o Mr. & Mrs. Syed Hameed Ali', host_side: 'groom', note: '', functions: [
    { name: 'Nikah', date: 'Friday, 12th February 2027', time: 'after Asr', venue: 'Masjid-e-Noor', address: 'Tolichowki, Hyderabad' },
    { name: 'Valima', date: 'Sunday, 14th February 2027', time: '8:30 pm', venue: 'Pearl Palace Function Hall', address: 'Mehdipatnam, Hyderabad' }] },
  misread: { event: 'wedding', hosts: 'MR. & MRS. MOHAMMED ABDUL RAHMAN', message: 'request the pleasure of your company at the marriage of their son', groom_name: 'MOHAMMED FAISAL RAHMAN', groom_parents: '', bride_name: 'Ayesha Siddiqua DJfo Mr. & Mrs. Syed Hameed Ali', bride_parents: '', host_side: 'groom', note: 'With best compliments from: The Rahman family', functions: [
    { name: 'VALIMA', date: 'SUNDAY, 14TH FEBRUARY 2027', time: '8.30 P.M.', venue: 'PEARL PALACE FUNCTION HALL, MEHDIPATNAM, HYDERABAD', address: '' },
    { name: 'NIKAH', date: 'FRIDAY, 12TH FEBRUARY 2027 (3RD SHABAN 1448 HIJRI)', time: 'AFTER ASR', venue: 'MASJID-E-NOOR', address: 'NEAR CLOCK TOWER, TOLICHOWKI, HYDERABAD' }] },
  long: { event: 'wedding', hosts: 'Janab Alhaj Mohammed Abdul Rahman Siddiqui Sahab & Family', message: 'With the blessings of Almighty Allah, we cordially request the honour of your gracious presence at the auspicious marriage of our beloved son', groom_name: 'Syed Mohammed Faisal Rahman Siddiqui', groom_parents: 'S/o Janab Mohammed Abdul Rahman Siddiqui Sahab', bride_name: 'Syeda Ayesha Siddiqua Fatima Hussaini', bride_parents: 'D/o Janab Syed Hameed Ali Hussaini Sahab', host_side: 'groom', note: 'With best compliments from all relatives and friends of the Siddiqui and Hussaini families', functions: [
    { name: 'Nikah Ceremony', date: 'Friday, 12th February 2027 (3rd Shaban 1448 Hijri)', time: 'After Isha, Dinner follows', venue: 'King Palace Function Hall & Convention Centre', address: 'Plot No. 12, Chandrayangutta Flyover, Hashamabad, Barkas Road, Hyderabad 500005' }] },
};

const port = 8900 + Math.floor(Math.random() * 90);
const server = spawn(process.execPath, [join(root, 'tools/dev-server.mjs'), String(port)], { env: { ...process.env, PGLITE_DIR: 'memory', WORKER_SECRET: 'test-secret-0123456789abcdef' }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
const base = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ executablePath: chrome });
const ids = JSON.parse(readFileSync(join(root, 'media/qi/stories.json'), 'utf8')).stories.map((s) => s.id).filter((id) => id !== 'qs_fc_story_ivory');
const pick = all ? ids : ids.filter((_, i) => i % 4 === 0);
const rows = []; // { rules, card, id, critical, panels, leaks, small, sizes: {role: [px]}, drift }
if (shots) mkdirSync('/home/claude/out/rules', { recursive: true });

async function one(rules, cardKey, id) {
  const pg = await browser.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.goto(`${base}/index.html?render=1`); await pg.waitForFunction(() => window.QI_RENDER_READY);
  const pages = await pg.evaluate(async ({ id, card, legacy }) => {
    await QI.STORIES.ready; QI.TEXT_RULES.legacy = legacy;
    const sc = QI.storyFromCard(card);
    return QI.storyPages(id, sc.fields, sc.events).map((p) => JSON.parse(JSON.stringify(p, (k, v) => (k.startsWith('_') ? undefined : v))));
  }, { id, card: CARDS[cardKey], legacy: rules === 'legacy' });
  const info = await pg.evaluate((p) => QI_RENDER.load({ pages: p, mode: 'story', endCard: false }), pages);
  const m = await pg.evaluate(() => {
    const out = { leaks: 0, small: 0, sizes: {}, drift: [] };
    for (const p of QI.S.pages) {
      QI.layoutScene(p);
      const texts = p.elements.filter((e) => e.type === 'text' && e._L && e._ink && e.text.trim());
      if (!texts.length) continue;
      const cx = texts.reduce((a, e) => a + e._box.x + e._box.w / 2, 0) / texts.length;
      for (const e of texts) {
        if (e.role === 'names' && /\b[DSW]\s*[\/J|l]\s*f?\s*[oO0]\b|daughter of|son of/i.test(e.text)) out.leaks++;
        const px = Math.max(...e._L.lines.map((l) => l.size || 0));
        if (px && px < 30) out.small++;
        (out.sizes[e.role] ||= []).push(Math.round(px));
        if (e.align !== 'left' && e.align !== 'right') for (const l of e._L.lines) out.drift.push(Math.abs(e._ink.x + e._ink.w / 2 - cx));
      }
    }
    return out;
  });
  if (shots) {
    const shotsDir = '/home/claude/out/rules';
    await pg.evaluate(() => { document.body.innerHTML = ''; });
    const pngs = await pg.evaluate(() => QI.S.pages.map((p) => { const c = document.createElement('canvas'); c.width = 360; c.height = 640; return QI.renderToCanvas(p, 360).toDataURL('image/png'); }));
    pngs.forEach((d, i) => writeFileSync(`${shotsDir}/${id}_${cardKey}_${rules}_${i + 1}.png`, Buffer.from(d.split(',')[1], 'base64')));
  }
  await pg.close();
  return { rules, card: cardKey, id, critical: info.critical.length, critMsg: info.critical, panels: info.panelAdded.length, errs: errs.length, ...m };
}

try {
  const jobs = [];
  for (const id of pick) for (const card of Object.keys(CARDS)) for (const rules of ['legacy', 'ours']) jobs.push([rules, card, id]);
  const lanes = 3; let next = 0;
  await Promise.all(Array.from({ length: lanes }, async () => { while (next < jobs.length) { const j = jobs[next++]; try { rows.push(await one(...j)); } catch (e) { rows.push({ rules: j[0], card: j[1], id: j[2], fail: String(e).slice(0, 200) }); } } }));
} finally { await browser.close(); server.kill(); }

const sum = (rules) => {
  const r = rows.filter((x) => x.rules === rules && !x.fail);
  const sizes = {}; r.forEach((x) => Object.entries(x.sizes).forEach(([k, v]) => (sizes[k] ||= []).push(...v)));
  const spread = (v) => { if (v.length < 2) return 0; const m = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) / m; };
  const drift = r.flatMap((x) => x.drift);
  return {
    runs: r.length, failedRuns: rows.filter((x) => x.rules === rules && x.fail).length,
    critical: r.reduce((a, x) => a + x.critical, 0), designsWithCritical: r.filter((x) => x.critical).length,
    panels: r.reduce((a, x) => a + x.panels, 0), nameLeaks: r.reduce((a, x) => a + x.leaks, 0), tooSmall: r.reduce((a, x) => a + x.small, 0),
    sizeSpread: Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, `${Math.round(spread(v) * 100)}%`])),
    driftPx: drift.length ? Math.round(drift.reduce((a, b) => a + b, 0) / drift.length * 10) / 10 : 0,
  };
};
const report = { designs: pick.length, cards: Object.keys(CARDS), legacy: sum('legacy'), ours: sum('ours'), problems: rows.filter((x) => x.fail || x.critical || x.leaks).map((x) => `${x.rules} ${x.card} ${x.id}: ${x.fail || `${x.leaks} name leaks; ${(x.critMsg || []).join(' | ')}`}`) };
writeFileSync('/home/claude/out/text-rules-report.json', JSON.stringify({ report, rows }, null, 1));
console.log(JSON.stringify(report, null, 1));
