// test/content/op_rosesa.test.js — 瑰盐 (char_4163_rosesa) of 卫戍协议：规程 (kit server/sim/content/kits/ops/op-rosesa.js;
// docs/rules/sim.md 「어스스피릿 S2와 로즈솔트 S1」). Her y-2 at (10, 4) facing RIGHT covers rows 9–11, columns 3–6.
// Run: node --test test/content/op_rosesa.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec } from '../helpers/battleHarness.js';
import { ACT3, pieceRec, done, fill, cast, begun, bbOf, realMatch } from '../helpers/seasonPieces.js';

const A = 'chess_char_2_19_a', B = 'chess_char_2_19_b', ROSE = 'char_4163_rosesa', S1 = 'skchr_rosesa_1', S2 = 'skchr_rosesa_2';
const near = (a, b, msg, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${msg}: ${a} vs ${b}`);
const MATE = chessRec({ id: 'mate_a', profession: 'WARRIOR', stats: { maxHp: 1e5, def: 0, res: 0, atk: 0 }, skill: null });

/** 瑰盐 pieces (`roses`: [id, skill, row, col]) from uid 1 and four mates (uids 11–14) in her range. */
function ward(roses) {
  const chess = { mate_a: MATE };
  for (const [id, skill] of roses) chess[id] = pieceRec(id, skill);
  const h = makeBattle({
    defs: { chess }, seed: 5, autoFinish: false, timeLimit: 900, hooks: ['heal'], captureNoisy: true,
    units: [...roses.map(([id, , row, col], i) => ({ uid: i + 1, chessId: id, row, col })), ...[[10, 5], [9, 5], [11, 5], [9, 6]].map(([row, col], i) => ({ uid: 11 + i, chessId: 'mate_a', row, col }))],
  });
  h.step();
  h.run(0.3);
  return { h, u: h.unit(1), mates: [11, 12, 13, 14].map((i) => h.unit(i)) };
}

test('S1: the next heal is heal_scale × ATK on each of her three targets, then plain heals again; the talent\'s healing counts', () => {
  for (const id of [A, B]) {
    const { h, u, mates } = ward([[id, 0, 10, 4]]);
    assert.deepEqual([u.skill.id, u.kit.skillSource, u.skill.maxCharges ?? 1], [S1, 'skills', 1]);
    const up = ACT3.chess[id].talents[0].bb.heal_scale, scale = bbOf(id, S1).heal_scale;
    u.skill.gainSp(-1e3, 'test');
    for (const a of mates) a.hp = a.s.maxHp / 2;
    fill(u);
    h.run(9);
    const amounts = h.hooksOf('heal').filter((c) => c.source === u).map((c) => c.amount / (u.s.atk * up));
    assert.ok(amounts.length >= 6 && amounts.length % 3 === 0, `three at a time: ${amounts.length}`);
    const big = amounts.filter((x) => x > 1.01);
    assert.ok(big.length >= 3 && big.length % 3 === 0 && big.length < amounts.length, `${id}: skill heals ${big.length} of ${amounts.length}`);
    big.forEach((x) => near(x, scale, `${id}: heal_scale`));
    amounts.filter((x) => x <= 1.01).forEach((x) => near(x, 1, `${id}: a plain heal`));
    done(h);
  }
});

test('S1 does not put damage off; S2 does: its share comes as HP loss over final_duration s, two of her each their own, none on a 孤立 ally', () => {
  const hit = (roses, isolated = false) => {
    const { h, mates } = ward(roses);
    const t = mates[0];
    if (isolated) h.b.addBuff(t, { key: 't:isolated', flags: { isolated: true }, persist: true });
    roses.forEach(([, skill], i) => { if (skill === 1) { cast(h.unit(i + 1)); begun(h, h.unit(i + 1)); } });
    for (const m of [...mates, ...roses.map((_, i) => h.unit(i + 1))]) m.hp = m.s.maxHp;
    let lost = 0;
    const lose = h.b.loseHp;
    h.b.loseHp = function (x, n, ...rest) { if (x === t) lost += n; return lose.call(this, x, n, ...rest); };
    const foe = h.spawn('enemy_1007_slime', { pos: [2, 2] });
    const dealt = h.b.dealDamage(foe, t, { amount: 1000, type: 'arts' });
    h.run(6);
    done(h);
    return [dealt, lost];
  };
  const s = bbOf(A, S2)['attack@damage_scale'], s2 = bbOf(B, S2)['attack@damage_scale'];
  assert.deepEqual(hit([[A, 0, 10, 4]]), [1000, 0], 'S1');
  const one = hit([[A, 1, 10, 4]]);
  near(one[0], 1000 * s, 'S2: the hit');
  near(one[1], 1000 * (1 - s), 'S2: the rest');
  const two = hit([[A, 1, 10, 4], [B, 1, 11, 4]]);
  near(two[0], 1000 * s * s2, 'two: the hit');
  near(two[0] + two[1], 1000, 'two: nothing of it is lost');
  assert.deepEqual(hit([[A, 1, 10, 4]], true), [1000, 0], '孤立');
});

test('the talent\'s healing leaves with her at once', () => {
  const { h, u, mates } = ward([[A, 1, 10, 4]]);
  const up = ACT3.chess[A].talents[0].bb.heal_scale;
  near(mates[0].s.healingTakenMul, up, 'in range');
  h.b.kill(u);
  near(mates[0].s.healingTakenMul, 1, 'gone');
  done(h);
});

test('real match path: 瑰盐 with S1 picked in the loadout fights with it', async () => {
  const u = await realMatch(A, ROSE, { skill: 0 });
  assert.deepEqual([u.skill.id, u.kit.skillSource], [S1, 'skills']);
});
