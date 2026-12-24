// test/content/kits_refund_no_target.test.js — a skill whose prefab has CastSkill `_recoverSpIfNoTarget` gives its cost back
// when its ability ends for want of a target before its first spell, as a forced SP modifier: the cast still running does
// not hold it (docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 SP 지급). 承曦格雷伊 S2: test/content/op_greyy2.test.js.
// Run: node --test test/content/kits_refund_no_target.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';

const WHY = 'the cost is back at the strike (CastSkill `_recoverSpIfNoTarget`, a forced refund — docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 SP 지급)';
const dummy = enemyRec({ key: 'dummy', hp: 1e8, speed: 0, def: 0, atk: 0 });
const battle = (units) => {
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 }, hooks: ['damaged'], units });
  h.step();
  return h;
};
const fill = (u) => u.skill.gainSp(u.skill.spCost * u.skill.maxCharges, 'init');
const held = (u) => [u.skill.charges, u.skill.sp];
/** the time of the cast's strike and a step more, short of what the natural recovery could give back */
const toStrike = (h, u) => h.run(u.skill.cast.hit + 0.1);

test('异客 S3 and 乌尔比安 S1: the target down before the strike, nothing leaves and the cost comes back', () => {
  for (const [chessId, skillIndex, sid] of [['chess_char_6_05_a', 2, 'skchr_pasngr_3'], ['chess_char_5_05_b', 0, 'skchr_ulpia_1']]) {
    const h = battle([{ uid: 1, chessId, row: 10, col: 5, skillIndex }]);
    const u = h.unit(1), e = h.spawn('dummy', { pos: [10, 7] });
    h.step();
    assert.equal(u.skill.id, sid);
    fill(u);
    const full = held(u);
    assert.ok(u.skill.activate('test'), `${sid}: cast`);
    assert.notDeepEqual(held(u), full, `${sid}: the cast spends`);
    assert.ok(u.skill.cast.hit > 0 && u.skill.cast.hit + 0.1 < u.skill.spCost, `${sid}: a strike sooner than the recovery`);
    e.alive = false;
    toStrike(h, u);
    assert.deepEqual(held(u), full, `${sid}: ${WHY}`);
    h.run(3);
    assert.equal(h.hooksOf('damaged').filter((c) => c.source === u).length, 0, `${sid}: nothing hit`);
    checkInvariants(h.b);
  }
});

test('冻河 S1 and S2: nobody left to take the effect at the strike, the cost comes back', () => {
  for (const [skillIndex, sid] of [[0, 'skchr_tocka_1'], [1, 'skchr_tocka_2']]) {
    const h = battle([{ uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId: 'char_4244_tocka', skillIndex }, row: 10, col: 5 }]);
    const u = h.unit(1);
    assert.equal(u.skill.id, sid);
    // alone, the first cast lands on herself; holding that effect she is no target of the next
    fill(u);
    assert.ok(u.skill.activate('test'), `${sid}: the first cast`);
    h.run(u.skill.cast.dur + 0.5);
    fill(u);
    const full = held(u);
    assert.ok(u.skill.activate('test'), `${sid}: the second cast`);
    assert.notDeepEqual(held(u), full, `${sid}: the cast spends`);
    assert.ok(u.skill.cast.hit + 0.1 < u.skill.spCost, `${sid}: a strike sooner than the recovery`);
    toStrike(h, u);
    assert.deepEqual(held(u), full, `${sid}: ${WHY}`);
    checkInvariants(h.b);
  }
});
