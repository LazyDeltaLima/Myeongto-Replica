// test/sim/collider-splash.test.js — the splash of an attack and the circle selectors of six operators' skills are a 2D
// physics overlap with the enemies' colliders: an enemy 0.05 beyond the circle is hit, one 0.15 beyond is not
// (docs/rules/sim.md 「원 충돌체로 고르는 스플래시」).
// Run: node --test test/sim/collider-splash.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, checkInvariants } from '../helpers/battleHarness.js';
import { dummy, block, dmgOn } from '../helpers/opKit.js';
import { field, done, cast } from '../helpers/seasonPieces.js';

const WHY = 'the circle selects by the enemies\' colliders (docs/rules/sim.md 「원 충돌체로 고르는 스플래시」)';
const DUSK = 'chess_char_5_12_a', PEPE = 'chess_char_6_06_a', ULPIA = 'chess_char_5_05_a', GLADY = 'chess_char_4_12_a';
const ROW = 10, COL = 4;

const battle = (chessId, skillIndex) => {
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy: dummy('dummy') } }, flags: { dpPerSec: 0, dpMax: 999 },
    hooks: ['damaged'], captureNoisy: true, units: [{ uid: 1, chessId, row: ROW, col: COL, dir: 'RIGHT', skillIndex }] });
  h.step();
  return { h, u: h.unit(1) };
};
/** The main target `m` columns ahead, one enemy 0.05 beyond the circle `r` around it, on its row, and one 0.15 beyond, above it. */
const around = (h, m, r) => {
  const main = h.spawn('dummy', { pos: [ROW, COL + m] });
  const inside = h.spawn('dummy', { pos: [ROW, COL + m + r + 0.05] }), out = h.spawn('dummy', { pos: [ROW + r + 0.15, COL + m] });
  return { main, inside, out };
};
const isSplash = (c) => c.dmg?.isSplash;

for (const [name, chessId, skillIndex, skill, r, m] of [
  ['夕 attack', DUSK, 0, false, 1.1, 2], ['夕 S1', DUSK, 0, true, 1.7, 2], ['夕 S3', DUSK, 2, true, 1.7, 2],
  ['佩佩 attack', PEPE, 0, false, 1.0, 1], ['佩佩 S1', PEPE, 0, true, 1.0, 1],
]) {
  test(`${name}: the ${r} splash touches the colliders`, () => {
    const { h, u } = battle(chessId, skillIndex);
    u.skill.locked = true;
    const { main, inside, out } = around(h, m, r);
    h.b.on('beforeAttack', (c) => { if (c.attacker === u) c.targets = [main]; });
    if (skill) { u.skill.locked = false; cast(u); }
    h.runUntil(() => dmgOn(h, main).some((c) => c.dmg?.isAttack && (!skill || skillIndex > 0 || c.dmg.isSkill)), 10);
    assert.ok(dmgOn(h, inside).some(isSplash), `0.05 beyond: ${WHY}`);
    assert.ok(!dmgOn(h, out).some(isSplash), '0.15 beyond: out');
    done(h);
  });
}

test('佩佩 S3: the splash takes the enemies she blocks too, wherever they stand (BlockedOrAdvancedSelector)', () => {
  const hit = (/** @type {boolean} */ blocked) => {
    const { h, u } = battle(PEPE, 2);
    const main = h.spawn('dummy', { pos: [ROW, COL + 1] }), other = h.spawn('dummy', { pos: [ROW, COL - (blocked ? 0.5 : 0.9)] });   // over 1.1 from the main target; 0.9 from her is too far to block
    if (blocked) block(h, u, other);
    h.b.on('beforeAttack', (c) => { if (c.attacker === u) c.targets = [main]; });
    cast(u);
    h.runUntil(() => dmgOn(h, main).some((c) => c.dmg?.isSkill), 10);
    return dmgOn(h, other).some(isSplash);
  };
  assert.equal(hit(true), true);
  assert.equal(hit(false), false);
});

test('复奏 attack and S1: the splash and the talent\'s count touch the colliders', () => {
  for (const [skill, r] of [[false, 1.1], [true, 1.7]]) {
    const { h, u } = field('chess_char_2_07_a', { skill: 0 });
    u.skill.locked = true;
    const main = h.spawn('enemy_dummy', { pos: [ROW, 6] });
    const inside = h.spawn('enemy_dummy', { pos: [ROW, 6 + r + 0.05] }), out = h.spawn('enemy_dummy', { pos: [ROW + r + 0.15, 6] });
    h.b.on('beforeAttack', (c) => { if (c.attacker === u) c.targets = [main]; });
    if (skill) { u.skill.locked = false; cast(u); }
    h.runUntil(() => dmgOn(h, main).some((c) => c.dmg?.isAttack && (!skill || c.dmg.isSkill)), 10);
    assert.ok(dmgOn(h, inside).some(isSplash), `${r}, 0.05 beyond: ${WHY}`);
    assert.ok(!dmgOn(h, out).some(isSplash), `${r}, 0.15 beyond: out`);
    done(h);
  }
});

test('乌尔比安 S1: the net\'s 0.8 circle touches the colliders', () => {
  for (const [d, caught] of [[0.85, true], [0.95, false]]) {
    const { h, u } = battle(ULPIA, 0);
    const main = h.spawn('dummy', { pos: [ROW, COL + 3] }), side = h.spawn('dummy', { pos: [ROW + d, COL + 3] });
    cast(u);
    h.run(3);
    assert.ok(dmgOn(h, main).length > 0, 'the target');
    assert.equal(dmgOn(h, side).length > 0, caught, `${d}: ${WHY}`);
    checkInvariants(h.b);
  }
});

test('歌蕾蒂娅 S3: the tornado\'s 1.5 circle touches the colliders', () => {
  for (const [d, pulsed] of [[1.55, true], [1.65, false]]) {
    const { h, u } = battle(GLADY, 2);
    const main = h.spawn('dummy', { pos: [ROW, COL + 3] }), side = h.spawn('dummy', { pos: [ROW, COL + 3 - d] });   // (it forms on the farthest)
    const hit = (e) => dmgOn(h, e).some((c) => c.dmg?.tags?.includes('tornado'));
    h.step();
    cast(u);
    h.runUntil(() => hit(main), 5);
    assert.ok(hit(main), 'the target');
    assert.equal(hit(side), pulsed, `${d}: ${WHY}`);
    checkInvariants(h.b);
  }
});
