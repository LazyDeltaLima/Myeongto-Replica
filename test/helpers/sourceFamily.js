// test/helpers/sourceFamily.js — product source as text, for the tests that pin a rule by its wording.
//
//   import { familySource, kitSources } from '../helpers/sourceFamily.js';
//   const SRC = familySource('public/js/render/fxgame.js');         // the file, then every file of its family folder
//   for (const { file, name, text } of kitSources()) …               // every kit file, at any depth
//
// A pinned sentence says "this rule's code is there", not "in this very file": a big file that is being split keeps its
// pieces in one folder, and the tests read the file and the folder as one text. A piece moved there breaks no assertion, and
// a "this name is gone" assertion still looks at the code that left. A piece moved elsewhere is not read: its folder goes into
// FAMILY. Moved code also loses an indent level, so a pattern over a line break is written `\n\s*`, never with counted spaces,
// and a whole function is cut out by blockOf().

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** A file that is being split → the folder that holds its pieces (the folder may not exist yet). @type {Readonly<Record<string, string>>} */
const FAMILY = Object.freeze({
  'public/js/render/fxgame.js': 'public/js/render/fx/game',
  'public/js/render/app.js': 'public/js/render/app',
  'public/js/screens/game.js': 'public/js/screens/game',
  'public/js/screens/loadout.js': 'public/js/screens/loadout',
});

/**
 * Every .js file below a folder, at any depth, in path order.
 * @param {string} dir from the repository root
 * @returns {{ file: string, name: string, text: string }[]} the path from the repository root, the file name, the source
 */
export function sourcesUnder(dir) {
  return readdirSync(path.join(ROOT, dir), { recursive: true }).map((f) => String(f).replaceAll('\\', '/'))
    .filter((f) => f.endsWith('.js')).sort()
    .map((f) => ({ file: `${dir}/${f}`, name: path.posix.basename(f), text: readFileSync(path.join(ROOT, dir, f), 'utf8') }));
}

/**
 * Every operator kit file (kits/index.js, kits/ops/, kits/shared/ and whatever folder comes below them), for a sweep over
 * the kits' code: a kit split into a folder, or its common part moved to shared/, stays in the sweep.
 */
export function kitSources() {
  const kits = sourcesUnder('server/sim/content/kits');
  if (kits.length < 230) throw new Error(`only ${kits.length} kit files read: where did server/sim/content/kits go?`);
  return kits;
}

/**
 * The source of a split file and of its pieces, as one text: the file first.
 * @param {string} file from the repository root, one of FAMILY
 */
export function familySource(file) {
  const dir = FAMILY[file];
  if (!dir) throw new Error(`${file} has no family folder: list it in FAMILY (test/helpers/sourceFamily.js)`);
  const pieces = existsSync(path.join(ROOT, dir)) ? sourcesUnder(dir) : [];
  return [readFileSync(path.join(ROOT, file), 'utf8'), ...pieces.map((p) => p.text)].join('\n');
}

/**
 * The text of a function (or of a method, by its head) in a source, without its `export`, up to the brace that closes it at
 * its own indent: the same code whether it stands inside a closure or at a module's top level.
 * @param {string} src
 * @param {string} head the start of its first line without the indent, e.g. `function stepCasts(`
 */
export function blockOf(src, head) {
  const m = new RegExp(`^([ \\t]*)(?:export )?(${head.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.*)$`, 'm').exec(src);
  if (!m) throw new Error(`not in the source: ${head}`);
  const [whole, indent, first] = m;
  if (first.includes('{') && first.split('{').length === first.split('}').length) return first;   // a one-line function
  const from = m.index + whole.length, end = src.indexOf(`\n${indent}}`, from);
  if (end < 0) throw new Error(`no closing brace at its indent: ${head}`);
  return first + src.slice(from, end + indent.length + 2);
}
