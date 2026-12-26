// A timed skill's buffs come with its buff ability's spell, a frame after the cast (docs/rules/sim.md 「지속형 스킬의 버프는 주문에 붙는다」;
// skills.js _awaitSpell).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle } from '../helpers/battleHarness.js';
import { TICK } from '../../server/sim/constants.js';

const WHY = 'docs/rules/sim.md 「지속형 스킬의 버프는 주문에 붙는다」';
const DUMMY = { stats: { maxHp: 1e9, atk: 0, def: 0, res: 0, moveSpeed: 0, attackInterval: 1 } };

function board(unit, opts = {}) {
  const h = makeBattle({ ...opts, timeLimit: 200, autoFinish: false, units: [{ uid: 1, row: 10, col: 3, ...unit }], enemies: [], defs: { dummy: DUMMY } });
  h.step();
  const u = h.unit(1), log = [];
  for (const k of ['skillCast', 'skillSucceed', 'skillStart', 'skillEnd']) h.b.on(k, (c) => { if (c.unit === u) log.push([k, h.b.tickCount, c.reason]); });
  return { h, b: h.b, u, log };
}
/** The tick of the first `k` in the log. */
const at = (log, k) => log.find((x) => x[0] === k)?.[1];
const S3 = { chessId: 'chess_char_3_01_a', skillIndex: 1 };   // (a 'state' cast with no begin clip: its buffs' ability is the root's)

test('cast in the coroutine turn: the cast\'s events at once, the mods and the time from the next turn', () => {
  const { h, b, u, log } = board({ chessId: 'chess_char_2_07_a', skillIndex: 0 });
  assert.equal(u.skill.cast.buff, 1, 'the data');
  const atk0 = u.s.atk;
  let cast = 0;
  b.after(0, () => { assert.ok(u.skill.activate('test', { free: true })); cast = b.tickCount; }, { late: true });
  h.step();
  assert.deepEqual([at(log, 'skillCast'), at(log, 'skillSucceed'), at(log, 'skillStart')], [cast, cast, undefined], WHY);
  assert.ok(u.skill.running && u.skill.inUse && !u.skill.active, 'cast, not on yet');
  assert.equal(u.s.atk, atk0, `no ATK before the spell — ${WHY}`);
  assert.equal(u.skill.activate('test', { free: true }), false, 'no second cast meanwhile');
  assert.equal(u.skill.gainSp(5), 0, 'its SP is held');
  h.step();
  assert.equal(at(log, 'skillStart'), cast + 1, WHY);
  assert.ok(u.skill.active, 'on with the spell');
  assert.ok(Math.abs(u.skill.timeLeft - u.skill.duration) < 1e-9, 'its whole time still to run');
  h.step();
  assert.ok(u.s.atk > atk0, 'its mods');
  h.runUntil(() => !u.skill.active, u.skill.duration + 1);
  assert.equal(at(log, 'skillEnd'), cast + 1 + Math.round(u.skill.duration / TICK), `the time runs from the spell — ${WHY}`);
});

test('a stun between the cast and its spell loses a Skill-state cast, not one outside that state', () => {
  const run = (unit) => {
    const { h, b, u, log } = board(unit);
    b.after(0, () => { assert.ok(u.skill.activate('test', { free: true })); b.applyStatus(u, 'stun', { duration: 1 }); }, { late: true });
    h.step(3);
    return { mode: u.skill.cast.mode, on: u.skill.active, end: log.find((x) => x[0] === 'skillEnd')?.[2] };
  };
  assert.deepEqual(run(S3), { mode: 'state', on: false, end: 'interrupted' }, WHY);
  assert.deepEqual(run({ chessId: 'chess_char_2_07_a' }), { mode: 'free', on: true, end: undefined }, WHY);
  // (古米 S2: its root group does not interrupt the ability it is casting — data `cast.carry`)
  assert.deepEqual(run({ chessId: 'chess_char_1_10_a', skillIndex: 1 }), { mode: 'state', on: true, end: undefined }, WHY);
});

test('新约能天使 S1 waits its pre-delay of 0.3 s', () => {
  const { h, b, u, log } = board({ diy: { slot: 'chess_char_5_diy1_a', charId: 'char_1041_angel2', skillIndex: 0, uniEquipId: null } }, { season: 'act3autochess' });
  assert.equal(u.skill.cast.buff, 9);
  let cast = 0;
  b.after(0, () => { assert.ok(u.skill.activate('test', { free: true })); cast = b.tickCount; }, { late: true });
  h.step(12);
  assert.equal(at(log, 'skillStart'), cast + 9, WHY);
});

test('仇白 S2: her range is the mode\'s, on once the clip of the sword has ended', () => {
  const { h, u } = board({ chessId: 'chess_char_6_15_a', skillIndex: 1 });
  const own = u.rangeKeys.length;
  assert.ok(u.skill.activate('test', { free: true }));
  h.step(3);
  assert.ok(u.skill.active && u.skill._castStage, 'in the clip');
  assert.equal(u.rangeKeys.length, own, WHY);
  h.castDone(u);
  assert.notEqual(u.rangeKeys.length, own, 'the skill range');
});

test('赤刃明霄陈 S3: the 剑气 as Skill_3_Begin ends, the S3 mode and its 20 s three frames later', () => {
  const { h, b, u, log } = board({ diy: { slot: 5, charId: 'char_1050_chen3', skillIndex: 2 }, elite: true }, { captureNoisy: true });
  let cast = 0, qi = 0;
  b.after(0, () => { u.skill.gainSp(999); assert.ok(u.skill.activate('test')); cast = b.tickCount; }, { late: true });
  for (let i = 0; i < 40; i++) {
    h.step();
    if (!qi && h.eventsOf('fx').some((e) => e[1] === 'chen3Qi')) qi = b.tickCount - 1;
  }
  assert.deepEqual([at(log, 'skillCast'), at(log, 'skillStart')], [cast + 13, cast + 16], WHY);
  assert.ok(qi > cast + 13 && qi <= cast + 15, `the 剑气 before the mode (${qi - cast})`);
  h.runUntil(() => !u.skill.active, u.skill.duration + 1);
  assert.equal(at(log, 'skillEnd'), cast + 16 + Math.round(u.skill.duration / TICK), WHY);
});
