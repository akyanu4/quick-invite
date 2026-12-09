#!/usr/bin/env node
// Gives every design a permanent number: video invitations (animated stories and cinematic films) QIV0001, QIV0002, …,
// card designs QIC0001, QIC0002, … (published cinematic looks are numbered QIL… by the server when published).
// media/qi/codes.json is the register: a number, once given, never changes or moves to another design, even if the
// design is re-imported, rebuilt or hidden. New designs get the next free number. Run after adding designs:
//   node tools/assign_codes.mjs
// (tests/run.mjs fails while a live video invitation has no number.)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = join(root, 'media', 'qi', 'codes.json');
const reg = (() => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return { prefix: 'QIV', codes: {} }; } })();
const films = readdirSync(join(root, 'src', 'js')).filter((f) => /^12[ij]-film/.test(f))
  .flatMap((f) => [...readFileSync(join(root, 'src', 'js', f), 'utf8').matchAll(/\bid: '(film_[a-z0-9_]+)'/g)].map((m) => m[1]));
const stories = JSON.parse(readFileSync(join(root, 'media', 'qi', 'stories.json'), 'utf8')).stories.map((s) => s.id);
// card designs: every template in the card design files, in the order they are listed there
const cards = ['04-templates.js', '04b-royal-indian.js', '04c-painted.js']
  .flatMap((f) => [...readFileSync(join(root, 'src', 'js', f), 'utf8').matchAll(/^\s*\{?\s*id: '([a-z0-9_]+)'/gm)].map((m) => m[1]));
const added = [];
const give = (ids, prefix) => {
  const used = Object.values(reg.codes).filter((c) => c.startsWith(prefix)).map((c) => +c.slice(prefix.length));
  let next = (used.length ? Math.max(...used) : 0) + 1;
  for (const id of [...new Set(ids)]) {
    if (reg.codes[id]) continue;
    reg.codes[id] = prefix + String(next++).padStart(4, '0'); added.push(`${reg.codes[id]} ${id}`);
  }
};
give([...films, ...stories], reg.prefix);
give(cards, 'QIC');
writeFileSync(file, JSON.stringify(reg, null, 1) + '\n');
console.log(added.length ? `numbered ${added.length}:\n` + added.join('\n') : 'every design already has its number');
