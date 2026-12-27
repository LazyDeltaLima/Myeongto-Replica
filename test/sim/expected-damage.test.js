// test/sim/expected-damage.test.js — a red number is a hit ≥ 1.5 × the damage the client expects of it, and that depends on the
// function that made the damage (damage.js expectedOf; docs/rules/ui.md 「전투 화면 UI」 ④).
// Run: node --test test/sim/expected-damage.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, enemyRec, castNow } from '../helpers/battleHarness.js';

const RULE = 'docs/rules/ui.md 「전투 화면 UI」 ④ 예상 피해';
const DEFS = { enemies: { wall: enemyRec({ key: 'wall', hp: 1e8, def: 200, res: 50, atk: 0, speed: 0, motion: 'WALK' }) } };
const field = (/** @type {object} */ unit) => makeBattle({ autoFinish: false, timeLimit: 60, defs: DEFS, units: [{ uid: 'op', row: 10, col: 3, ...unit }] });

/** The flag of one hit of 能天使 (`make(atk)`) on a target that takes `taken` × the damage. */
function flag(make, taken = 1) {
  const h = field({ chessId: 'chess_char_5_01_a' });
  h.step();
  const u = h.unit('op'), e = h.spawn('wall', { pos: [3, 10] });
  if (taken !== 1) h.b.addBuff(e, { key: 'test:taken', persist: true, mods: { dmgTakenMul: taken } });
  h.b.dealDamage(u, e, { type: 'arts', ...make(u.s.atk) });
  const ev = h.eventsOf('dmg').filter((x) => x[1] === e.id).at(-1);
  assert.ok(ev, 'it landed');
  return ev[4] || 0;
}

test('a hit of the source\'s ATK: the skill multiplier is not expected, a DoT is no exception', () => {
  assert.equal(flag((atk) => ({ amount: atk * 1.4 })), 0);
  assert.equal(flag((atk) => ({ amount: atk * 1.6 })), 1);
  assert.equal(flag((atk) => ({ amount: atk * 1.6, tags: ['dot'] })), 1);
  assert.equal(flag((atk) => ({ amount: atk }), 1.6), 1);
});

test('a hit of the ATK its shot was fired with: that ATK as it is, DEF / RES not looked at', () => {
  const shot = (/** @type {number} */ k) => (/** @type {number} */ atk) => ({ amount: atk * k, expect: { cached: atk } });
  assert.equal(flag(shot(2.8)), 0, '2.8 × through 50 RES is 1.4 × the ATK');
  assert.equal(flag(shot(3.2)), 1);
});

test('a hit of a value handed to the node: only what comes after the calculation counts', () => {
  for (const how of [{ noCalc: true }, { sourceless: true }, { expect: 'own' }]) {
    assert.equal(flag((atk) => ({ amount: atk * 9, ...how })), 0, JSON.stringify(how));
    assert.equal(flag((atk) => ({ amount: atk * 0.1, ...how }), 1.6), 1, JSON.stringify(how));
  }
});

test('every operator whose shots carry the ATK they were fired with (`cached`, _useCachedAtkOnly) deals them so', () => {
  const read = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8'));
  const bad = [], ran = [];
  const all = [
    ...Object.entries(read('backups.json').units).map(([charId, rec]) => ({ charId, rec, unit: { diy: { slot: 'chess_char_6_diy1_a', charId }, elite: true } })),
    ...Object.entries(read('chess.json')).filter(([, c]) => c.charId).map(([chessId, rec]) => ({ charId: rec.charId, rec, unit: { chessId } })),
  ];
  for (const { charId, rec, unit } of all) {
    for (const skillIndex of [0, 1, 2]) {
      const shot = rec.shot?.skills?.[skillIndex] ?? rec.shot?.base;
      if (!shot?.cached) continue;
      /** @type {ReturnType<typeof makeBattle>} */
      let h;
      try { h = field(unit.diy ? { ...unit, diy: { ...unit.diy, skillIndex } } : { ...unit, skillIndex }); } catch { continue; }
      h.step();
      const u = h.unit('op');
      if (!u?.alive) continue;
      h.spawn('wall', { pos: [10, 5] });
      h.step();   // (a targeted cast needs the enemy on the field)
      let n = 0;
      h.b.on('hit', (c) => { if (c.source === u && c.dmg.expect?.cached > 0) n++; }, { priority: -400, calc: true });
      h.b.on('damaged', (c) => { if (c.dmg?.sourceless && c.dmg.expect?.cached > 0) n++; });
      for (let t = 0; t < 12 && !n; t++) { if (u.skill && !u.skill.active) { u.skill.sp = u.skill.spCost; castNow(u.skill); } h.run(1); }
      ran.push(`${charId} S${skillIndex + 1}`);
      if (!n) bad.push(`${charId} S${skillIndex + 1} ${shot.key}`);
    }
  }
  assert.deepEqual(bad, [], `its hits say no \`expect: { cached }\` — ${RULE}`);
  assert.ok(ran.length >= 8 && ran.some((x) => x.startsWith('char_4226_veen')), `ran ${ran}`);
});
