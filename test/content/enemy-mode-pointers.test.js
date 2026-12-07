// test/content/enemy-mode-pointers.test.js — an enemy mode's blocked attack is the ability its `UnitMode._combat` points at
// (`Unit.get_combat`; `Unit.hasAttack` / `hasCombat` = whether `_attack` / `_combat` is set), not the one named
// `Body/Combat` (docs/rules/sim.md 「일반 공격 타이밍」 「한 모드의 공격·저지 능력」). tools/local-extract/attack_timing.py
// mode_pointers follows the pointer for the first mode's `combat`: one ability in both fields is one record (`attack`); an
// ability only `_combat` names is the `combat` record and no `attack`. Until then the names decided: 深池逐火战士 kept its
// `_combat` as an attack, 妖怪 timed its block on a `Body/Combat` its mode never attaches.
// Run: node --test test/content/enemy-mode-pointers.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (f) => JSON.parse(readFileSync(path.join(ROOT, f), 'utf8'));
const TIMING = read('tools/assets/local-attack-timing.json').enemies;
const FILES = ['data/enemies.json', ...readdirSync(path.join(ROOT, 'data/seasons')).map((s) => `data/seasons/${s}/enemies.json`)]
  .filter((f) => existsSync(path.join(ROOT, f)));
const WHY = 'attack_timing.py enemy_mode_abilities must follow the mode\'s `_combat` pointer (mode_pointers) — docs/rules/sim.md 「일반 공격 타이밍」 「한 모드의 공격·저지 능력」';

test('an enemy whose first mode has only a `_combat` ability: a `combat` record and no `attack` (深池逐火战士 / 精锐战士 / 护卫)', () => {
  for (const id of ['enemy_1288_duskls', 'enemy_1288_duskls_2', 'enemy_1292_duskld']) {
    const row = TIMING[id];
    assert.ok(row, `${id}: a timing row`);
    assert.equal(row.combat?.anim, 'Attack', `${id}: its \`_combat\` is Body/Attack (${WHY})`);
    assert.equal(row.attack, undefined, `${id}: its mode has no \`_attack\` (${WHY})`);
  }
});

test('an enemy whose `_combat` is an EmptyAnimatedAbility beside an unattached Body/Combat: that clip-less ability (妖怪, 御4, 寒霜, 护障)', () => {
  for (const id of ['enemy_1005_yokai', 'enemy_1017_defdrn', 'enemy_1042_frostd', 'enemy_1355_mrfly', 'enemy_1355_mrfly_2']) {
    const row = TIMING[id];
    assert.ok(row, `${id}: a timing row`);
    assert.equal(row.combat?.anim, '', `${id}: its \`_combat\` is Body/EmptyCombat, not Body/Combat (${WHY})`);
    assert.equal(row.combat?.max, -1, `${id}: that ability's _maxAnimScale (${WHY})`);
  }
  let n = 0;
  for (const f of FILES) {
    const yokai = (read(f).enemies ?? read(f)).enemy_1005_yokai;
    if (!yokai) continue;
    n++;
    assert.equal(yokai.attackAnim?.max, -1, `${f}: 妖怪's attackAnim is timed by its EmptyCombat (${WHY})`);
  }
  assert.ok(n > 0, '妖怪 is in the data');
});
