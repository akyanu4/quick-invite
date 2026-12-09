#!/usr/bin/env node
// Gives every video invitation (animated story and cinematic film) a permanent number: QIV0001, QIV0002, …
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
const used = Object.values(reg.codes).map((c) => +c.slice(reg.prefix.length));
let next = (used.length ? Math.max(...used) : 0) + 1; const added = [];
for (const id of [...new Set([...films, ...stories])]) {
  if (reg.codes[id]) continue;
  reg.codes[id] = reg.prefix + String(next++).padStart(4, '0'); added.push(`${reg.codes[id]} ${id}`);
}
writeFileSync(file, JSON.stringify(reg, null, 1) + '\n');
console.log(added.length ? `numbered ${added.length}:\n` + added.join('\n') : 'every video invitation already has its number');
