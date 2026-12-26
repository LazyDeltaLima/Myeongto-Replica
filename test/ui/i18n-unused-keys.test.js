// Every UI text of public/i18n/en.json is one the code uses. `tools/i18n.mjs check` cannot say so: a key that a complete
// pack has counts as known there, so the complete packs keep each other's dead keys alive.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanSource } from '../../tools/i18n.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (/** @type {string} */ p) => readFileSync(path.join(ROOT, p), 'utf8');

/** Keys whose text comes from the data files, not from the code. */
const FROM_DATA = { 入门协议: 'data/config.json: a mode\'s name' };

test('public/i18n/en.json has no text the code no longer has', async () => {
  const used = new Set();
  const sources = [];
  for (const root of ['public/js', 'shared', 'server']) {
    for (const f of /** @type {string[]} */ (readdirSync(path.join(ROOT, root), { recursive: true }))) {
      if (!/\.m?js$/.test(f) || /(^|\/)(vendor|dev|assets)\//.test(f)) continue;
      const src = read(`${root}/${f}`);
      if (!/[一-鿿]/.test(src)) continue;
      sources.push(src);
      for (const m of (await scanSource(src, `${root}/${f}`)).msgids) used.add(m.msgid);
    }
  }
  const all = sources.join('\n');
  // a text that reaches t() through a variable or a table: quoted somewhere in the code
  const quoted = (/** @type {string} */ k) => ['\'', '"', '`'].some((q) => all.includes(`${q}${k}${q}`));
  const keys = Object.keys(JSON.parse(read('public/i18n/en.json'))).filter((k) => !k.startsWith('_'));
  assert.ok(sources.length > 200 && keys.length > 2000, `${sources.length} files, ${keys.length} keys`);
  const dead = keys.filter((k) => !used.has(k) && !quoted(k.replace(/^[\w-]+::/, '')));
  assert.deepEqual(dead.filter((k) => !(k in FROM_DATA)), [],
    'delete the key from public/i18n/ (en, ja, zh-TW, ko/ui.json, then node tools/i18n/build-ko-pack.mjs --offline); '
    + 'docs/rules/ui.md 「안 쓰는 번역 키」');
  assert.deepEqual(Object.keys(FROM_DATA).filter((k) => !dead.includes(k)), [], 'a listed key that the code has, or that is gone: drop it from the list');
});
