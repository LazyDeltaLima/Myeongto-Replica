// test/render/standin-fx.test.js — the 补位 stand-ins' official effects: in the pool of the extraction tools (char_modes.py
// pool_char_ids) and drawn from the events of their kits. docs/rules/fx.md 「예비 오퍼레이터의 이펙트」.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { NO_DATA, withLayer } from '../helpers/fxDryLayer.js';

const RULE = 'docs/rules/fx.md 「예비 오퍼레이터의 이펙트」';
const FX = 'public/assets/local/fx/';
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const files = ['data/backups.json', ...readdirSync('data/seasons').map((s) => `data/seasons/${s}/backups.json`).filter((f) => existsSync(f))];
const STANDINS = [...new Set(files.flatMap((f) => Object.entries(json(f).units || {}).filter(([, u]) => u.standsIn).map(([id]) => id)))].sort();

test('every stand-in of every season has its attack modes read from the client', () => {
  assert.ok(STANDINS.includes('char_608_acpion') && STANDINS.length >= 17, STANDINS.join());
  const modes = json('tools/assets/local-char-modes.json');
  assert.deepEqual(STANDINS.filter((id) => !modes[id]), [], `run tools/local-extract/char_modes.py (${RULE})`);
});

test('every effect a stand-in\'s binding names is extracted into its own bundle', { skip: NO_DATA }, () => {
  const modes = json(`${FX}modes.json`), { bundles } = json(`${FX}index.json`);
  const missing = [];
  let n = 0;
  const picks = json('data/backups.json').diy.operators;   // (a 선발 pick may stand in too: its effects are its own business)
  for (const id of STANDINS.filter((x) => !picks[x])) {
    const m = modes[id], b = id.replace(/^char_\d+_/, '');
    const names = new Set([m?.cast, m?.hit, m?.trail, (m?.skills || []).map((s) => [s.cast, s.castLoop, s.buff, s.target, s.targetBuff, s.hitGroups?.g])].flat(9).filter((x) => typeof x === 'string'));
    for (const x of names) { n++; if (!bundles[b]?.includes(x)) missing.push(`${b}/${x}`); }
  }
  assert.ok(n > 60, `${n} names`);
  assert.deepEqual(missing, [], `fx_extract.py --bundle <code> (a shared one: --pack) — ${RULE}`);
});

test('郁金香 S3: the n-th slash plays the n-th of her skill\'s hits; S1 her attack\'s hit', { skip: NO_DATA }, () => withLayer(async ({ layer, unit, take }) => {
  const s1 = unit(1, 'ally', 'char_608_acpion', 0, 0), s3 = unit(2, 'ally', 'char_608_acpion', 0, 2), foe = unit(3, 'enemy', 'enemy_1007_slime', 1);
  const views = new Map([s1, s3, foe].map((v) => [v.id, v]));
  const strike = (v, i) => {
    layer.onEvent(['fx', 'slash', v.x, v.y, { id: v.id, n: 1, i }], views);
    layer.onEvent(['dmg', 3, 100, 'phys', 0, v.id], views);
    return take();
  };
  for (const i of [0, 1, 7]) assert.deepEqual(strike(s3, i), [`acpion_skill_03_hit_0${i + 1}`], `slash ${i}`);
  assert.deepEqual(strike(s1, 0), ['acpion_attack_01_hit']);
}));
