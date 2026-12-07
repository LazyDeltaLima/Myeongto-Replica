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

// The `_attack` pointer and the later modes (2026-12-07): every mode's records are the abilities its pointers name.
const WHY2 = 'attack_timing.py enemy_mode_abilities must follow every mode\'s `_attack` and `_combat` pointers (mode_pointers) — docs/rules/sim.md 「일반 공격 타이밍」 「한 모드의 공격·저지 능력」';

test('a `Body/Combat` that `_attack` points at too is the `attack` record, in the first mode and the later ones (泥岩, 清明, 锏 …)', () => {
  for (const id of ['enemy_1209_sfden', 'enemy_1223_dmech', 'enemy_2004_balloon', 'enemy_1525_blkswb', 'enemy_2016_csphtm', 'enemy_1511_mdrock']) {
    const row = TIMING[id];
    assert.ok(row?.attack, `${id}: an \`attack\` record (${WHY2})`);
    assert.ok(!('combat' in row), `${id}: no separate \`combat\` — one ability, one cooldown (${WHY2})`);
  }
  for (const m of ['Tier 1', 'Tier 2', 'Tier 3', 'Tier 4', 'Tier 5']) {
    const r = TIMING.enemy_1511_mdrock.modes?.[m];
    assert.ok(r?.attack && !('combat' in r), `泥岩 ${m}: its one ability is the \`attack\` record (${WHY2})`);
  }
});

test('暴鸰: its `_attack` MockCombat and its clip-less `_combat` EmptyCombat (`empty`), named by no `Body/Attack`', () => {
  const row = TIMING.enemy_1040_bombd;
  assert.equal(row.attack?.anim, 'Attack', `its \`_attack\` is Body/MockCombat (${WHY2})`);
  assert.equal(row.combat?.anim, '', `its \`_combat\` is Body/EmptyCombat (${WHY2})`);
  assert.equal(row.combat?.empty, 1, `EmptyCombat is an EmptyAnimatedAbility (${WHY2})`);
});

test('the later modes: 逐火 embers\' Prop `_combat` is an empty swing, 水遁忍者 M1 has no blocked swing, 守墓石像 Stone attaches none', () => {
  for (const id of ['enemy_1288_duskls', 'enemy_1288_duskls_2', 'enemy_1292_duskld']) {
    const r = TIMING[id].modes?.Prop;
    assert.equal(r?.combat?.anim, 'Idle_2', `${id} Prop: its \`_combat\` Body/Empty, its key renamed by the mode's hooker (${WHY2})`);
    assert.equal(r?.combat?.empty, 1, `${id} Prop: an EmptyAnimatedAbility (${WHY2})`);
  }
  const m1 = TIMING.enemy_10116_ymgtop.modes?.M1;
  assert.ok(m1 && 'combat' in m1 && m1.combat === null, `水遁忍者 M1: \`combat\` null — its \`_combat\` is an EmptyAbility (${WHY2})`);
  assert.deepEqual(TIMING.enemy_1172_dugago.modes?.Stone, {}, `守墓石像 Stone: both pointers empty (${WHY2})`);
  let n = 0;
  for (const f of FILES) {
    const all = read(f).enemies ?? read(f);
    if (!all.enemy_10116_ymgtop) continue;
    n++;
    assert.equal(all.enemy_10116_ymgtop.attackAnim?.modes?.M1, null, `${f}: 水遁忍者 (melee) makes no swing in M1 (tools/build-data.mjs meleePick)`);
    assert.equal(all.enemy_1172_dugago.attackAnim?.modes?.Stone, null, `${f}: 守墓石像 attacks not in Stone`);
    assert.equal(all.enemy_1288_duskls.attackAnim?.modes?.Prop?.empty, 1, `${f}: the ember's Prop swing is empty`);
  }
  assert.ok(n > 0, '水遁忍者 is in the data');
});

test('the sim: an EmptyAnimatedAbility\'s swing (`attackAnim…empty`) plays its clip and deals nothing (ai.js enemyStrike)', async () => {
  const { makeBattle, enemyRec, chessRec } = await import('../helpers/battleHarness.js');
  const run = (/** @type {boolean} */ empty) => {
    const rec = { ...enemyRec({ key: 'enemy_em', hp: 1e9, atk: 100, bat: 2, speed: 0 }), attackAnim: { clip: 'Attack', dur: 1, hit: 0.4, ...(empty ? { empty: 1 } : null) } };
    const h = makeBattle({
      defs: { chess: { t_wall: chessRec({ id: 't_wall', stats: { maxHp: 1e9, atk: 0, def: 0 }, skill: null }) }, enemies: { enemy_em: rec } },
      units: [{ chessId: 't_wall', row: 10, col: 6 }], enemies: [{ key: 'enemy_em', pos: [10, 6] }],
      content: 'none', autoFinish: false, timeLimit: 30, hooks: ['attack'], captureNoisy: true,
    });
    let swung = false;
    h.step();
    const e = h.enemy('enemy_em');
    h.runUntil(() => { swung ||= !!e.swing; return false; }, 5);
    const n = h.hooksOf('attack').filter((c) => c.attacker === e).length;
    assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
    return { swung, n };
  };
  const real = run(false), empty = run(true);
  assert.ok(real.swung && real.n > 0, 'the control enemy strikes its blocker');
  assert.ok(empty.swung, 'the empty ability still swings (its clip plays, the enemy stands)');
  assert.equal(empty.n, 0, 'an EmptyAnimatedAbility deals nothing — docs/rules/sim.md 「일반 공격 타이밍」 「한 모드의 공격·저지 능력」');
});
