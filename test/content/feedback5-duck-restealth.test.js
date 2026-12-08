// test/content/feedback5-duck-restealth.test.js — the 鸭爵 strategy's swapped-in 流泪小子 (spawn tag 'duck',
// content/bands/meta.js duckReplace) hides again 0 s after a block ends, as the same enemy anywhere else: the official
// client's 隐匿 toggle (its prefab's AdvancedCompoundToggleChecker `_restoreDelay` 0, data/enemies.json `stealth`,
// tools/local-extract/enemy_stealth.py). From the owner's decision of 2026-10-07 (GitHub #214) until 2026-12-08 the swap's
// copy waited 1 s; withdrawn once the client confirmed the official time (docs/rules/sim.md 「은신이 돌아오는 시간」).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, chessRec, checkInvariants } from '../helpers/battleHarness.js';
import * as enemiesMod from '../../server/sim/content/enemies.js';
import { duckReplace } from '../../server/sim/content/bands/meta.js';
import { enemyStealthed } from '../../server/sim/targeting.js';

const E = JSON.parse(readFileSync(new URL('../../data/enemies.json', import.meta.url), 'utf8'));
const BANDS = JSON.parse(readFileSync(new URL('../../data/bands.json', import.meta.url), 'utf8'));
const DOG = 'enemy_2034_sythef_2';
const BIG = [];
for (let dr = -4; dr <= 4; dr++) for (let dc = -12; dc <= 12; dc++) BIG.push([dr, dc]);
const WALL = chessRec({ id: 'w1', profession: 'TANK', stats: { atk: 0, maxHp: 1e7, def: 0, blockCnt: 1 }, rangeGrid: [[0, 0]], skill: null });
const GUN = chessRec({ id: 'gun', profession: 'SNIPER', projectile: 'none', stats: { atk: 400, maxHp: 1e7, bat: 1, blockCnt: 0 }, rangeGrid: BIG, skill: null });

function arena(o = {}) {
  return makeBattle({
    content: 'generic', extraContent: [enemiesMod], seed: 7, autoFinish: false, timeLimit: 600,
    defs: { chess: { w1: WALL, gun: GUN } }, kits: { w1: () => ({ trait: { noAttack: true } }) }, ...o,
  });
}

test('the 鸭爵 swap\'s 流泪小子 hides again the moment its strike frees it (its stunned blocker lets go): the official 0 s', () => {
  const h = arena({ units: [{ chessId: 'w1', row: 9, col: 6 }] });
  h.step();
  const e = h.spawn(DOG, { routeIndex: 0, tag: 'duck', bounty: { coins: 1, ownerPlayerId: 'p1' } });
  assert.equal(e.findBuff('ab:stealth').data.stealthRestore, 0);
  assert.ok(enemyStealthed(e), '隐匿 on its way');
  assert.ok(h.runUntil(() => e.stats.attacks >= 1, 60), 'it strikes its blocker');
  assert.equal(e.blockedBy, null, 'the stunned wall let it go');
  h.step();
  assert.equal(enemyStealthed(e), true, '隐匿 again at once');
  checkInvariants(h.b);
});

test('its restore time is its prefab\'s (data `stealth`): 流泪小子 and its act2 copy 0 s, tagged or not; a talent bb `<node>.delay` (a stage override) takes its place', () => {
  for (const key of [DOG, 'enemy_2034_sythef']) assert.deepEqual(E[key].stealth, { node: 'Combat', delay: 0 }, key);
  const h = arena({ units: [{ chessId: 'w1', row: 9, col: 6 }] });
  h.step();
  for (const [key, tag] of [[DOG, 'duck'], [DOG, null], ['enemy_2034_sythef', null]]) {
    const e = h.spawn(key, { pos: [10, 8], routeIndex: 0, tag, mods: { speedMul: 0 } });
    assert.equal(e.findBuff('ab:stealth').data.stealthRestore, 0, `${key} ${tag}`);
  }
  h.b.enemyOverrides = { [DOG]: { talents: { bb: { 'Combat.delay': 2 } } } };
  const o = h.spawn(DOG, { pos: [10, 9], routeIndex: 0, mods: { speedMul: 0 } });
  assert.equal(o.findBuff('ab:stealth').data.stealthRestore, 2, 'the blackboard\'s `delay` first (the checker\'s LoadData)');
});

test('the band\'s own swap (duckReplace) tags the copy, and the battle it builds gives that copy the official 0 s', () => {
  const p = BANDS.band_ducklord.params;
  assert.ok(p.enemylist.split(',').includes(DOG));
  const spawns = [{ time: 2, enemyKey: 'enemy_1007_slime', routeIndex: 0, count: 4, interval: 3 }];
  const ctx = { gd: { enemy: (k) => E[k] }, rng: { int: () => 1, shuffle: (a) => a.slice(), pick: (a) => (a.includes(DOG) ? DOG : a[0]) } };
  const out = duckReplace(ctx, spawns, p, 'p1');
  assert.equal(out.length, 1);
  assert.equal(out[0].enemyKey, DOG);
  assert.equal(out[0].tag, 'duck');
  const h = arena({
    enemies: spawns.map((s) => ({ key: s.enemyKey, time: s.time, route: s.routeIndex, count: s.count ?? 1, interval: s.interval ?? 0, tag: s.tag ?? null, bounty: s.bounty ?? null })),
  });
  assert.ok(h.runUntil(() => h.b.enemies.some((x) => x.defId === DOG), 30), 'the copy spawns');
  const dog = h.b.enemies.find((x) => x.defId === DOG);
  assert.equal(dog.tag, 'duck');
  assert.equal(dog.findBuff('ab:stealth').data.stealthRestore, 0);
});
