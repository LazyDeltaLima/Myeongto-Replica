// test/content/attack_multiplier.test.js — a 'hit' handler scales `dmg.amount` for an attack multiplier (the client's
// ON_CALCULATE_DAMAGE AtkScaleUp) and `dmg.mul` for a damage multiplier (DamageScale and the like, after DEF / RES); what hands
// the attack value on reads `amount` (docs/rules/sim.md 「공격 배율과 피해 배율」).
// Run: node --test test/content/attack_multiplier.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { absorbArts } from '../../server/sim/content/enemies/helpers.js';

const RULE = 'docs/rules/sim.md 「공격 배율과 피해 배율」';

/** An operator that never attacks on its own and a probe enemy; the probe's damage recorded. */
function field(items = []) {
  const h = makeBattle({
    autoFinish: false,
    defs: {
      chess: { op: chessRec({ id: 'op', stats: { maxHp: 10000, atk: 500 }, skill: null }) },
      enemies: { probe: enemyRec({ key: 'probe', hp: 1e7, def: 0, res: 0, atk: 0, speed: 0 }) },
    },
    units: [{ uid: 'op', chessId: 'op', row: 10, col: 3, items }],
  });
  h.step();
  const b = h.b, u = h.unit('op'), e = h.spawn('probe', { pos: [10, 7] }), got = [];
  u.atkCd = 999;
  b.on('damaged', (c) => { if (c.target === e) got.push(c); });
  return { h, b, u, e, got };
}

test('the attack value handed on is the one after every attack multiplier of the calculation, without the damage multipliers', () => {
  const { b, u, e, got } = field(['chess_item_5_09_e_a', 'chess_item_6_01_e_a']);   // 天马之枪 with 天马之盔: 30 %
  b.on('hit', (c) => { if (c.source === u) c.dmg.amount *= 2; });
  b.on('hit', (c) => { if (c.source === u) c.dmg.amount += 100; }, { priority: -50 });   // (as 逻各斯's addition)
  b.on('hit', (c) => { if (c.source === u) c.dmg.mul *= 3; });
  assert.equal(b.dealDamage(u, e, { amount: 1000, type: 'arts' }), 2100 * 3);
  assert.equal(got.find((c) => c.dmg.tags.includes('item:pegasus'))?.amount, 2100 * 0.3, RULE);
  checkInvariants(b);
});

test('an arts barrier cuts the damage, not its attack value', () => {
  const { b, u, e } = field();
  let left = 300;
  const seen = [];
  b.on('hit', (c) => { left -= absorbArts(c, left); }, { priority: -500 });
  b.on('takeDamage', (c) => { seen.push(c.dmg.amount); });
  b.addBuff(e, { key: 'test:res', persist: true, mods: { resFlat: 50 } });
  assert.ok(Math.abs(b.dealDamage(u, e, { amount: 1000, type: 'arts' }) - 200) < 1e-9);
  assert.deepEqual([left, seen], [0, [1000]], RULE);
});

test('red numbers: an attack multiplier of the calculation is not in the expected damage, the multiplier of the hit itself is', () => {
  const flag = (mult, amount = 1000) => {
    const { h, b, u, e } = field();
    if (mult) b.on('hit', (c) => { c.dmg.amount *= mult; });
    b.dealDamage(u, e, { amount, type: 'phys' });
    return h.eventsOf('dmg').at(-1)[4];
  };
  assert.deepEqual([flag(1.6), flag(1.4), flag(0, 3000)], [1, 0, 0]);
});
