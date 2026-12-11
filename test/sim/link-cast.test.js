// A cast that waits for its projectiles (server/sim/linkcast.js, docs/rules/sim.md 「투사체를 기다리는 시전」): 崖心 S2, 歌蕾蒂娅 S1 / S2
// and 乌尔比安 S1 hold until their harpoons / anchors are gone, then for the end clip; a cut cast stops them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { TICK } from '../../server/sim/constants.js';

const RULE = 'docs/rules/sim.md 「투사체를 기다리는 시전」';
const near = (a, b, msg) => assert.ok(Math.abs(a - b) <= 3 * TICK, `${msg}: ${a} ≈ ${b} (${RULE})`);

/** One operator with skill `index` charged and the enemies `at` ([row, col]). */
function field(chessId, index, at, { mass = 1 } = {}) {
  const h = makeBattle({
    seed: 7, autoFinish: false, timeLimit: 400, hooks: ['damaged', 'statusApplied', 'attack'], captureNoisy: true,
    defs: { enemies: { e: enemyRec({ key: 'e', hp: 1e7, speed: 0, massLevel: mass }) } },
    units: [{ chessId, row: 10, col: 4, carryState: { sp: 999 }, skillIndex: index }],
    enemies: at.map((pos) => ({ key: 'e', pos })),
  });
  const stuns = (e) => h.hooksOf('statusApplied').filter((c) => c.status === 'stun' && c.target === e).length;
  return { h, u: h.unit(chessId), stuns };
}

/** Runs to the cast's start and to the step its projectiles are gone in: the two times. */
function follow(h, u) {
  assert.ok(h.runUntil(() => u.linkCast, 8), `the cast waits for its projectiles (${RULE})`);
  const from = h.battle.time;
  assert.ok(h.runUntil(() => u.linkCast.shots.length > 0, 3), 'it fires');
  assert.ok(h.runUntil(() => !u.linkCast, 5), 'and lets go');
  return { from, gone: h.battle.time };
}

test('崖心 S2 stays in the Skill state until the last harpoon lets go, then for her end clip', () => {
  const { h, u } = field('chess_char_2_03_a', 1, [[10, 7], [10, 6]]);
  const { from, gone } = follow(h, u);
  near(gone - from, u.skill.castTiming().strike + 0.3 + 1, 'the begin clip to its OnAttack, the flight, a pull of 1 s');
  near(u.skillStateUntil - gone, u.skill.cast.link.end, 'the end clip');
  assert.ok(u.skill.nextCastAt >= u.skillStateUntil - 1e-9 && Number.isFinite(u.skill.nextCastAt));
  const offs = h.eventsOf('skill').filter((e) => e[1] === u.id && e[2] === 0);
  assert.equal(offs.length, 1, 'the view turns the skill off, which plays the end clip, once: as they are gone');
});

test('崖心 S2 cut by a stun: the harpoon stops where it is and stuns its enemy (`_extraBuffsInTheEnd`), and the cast is over', () => {
  for (const flying of [true, false]) {
    const { h, u, stuns } = field('chess_char_2_03_a', 1, [[10, 7]]);
    assert.ok(h.runUntil(() => u.linkCast?.shots.length === (flying ? 1 : 2), 8));
    const e = h.enemies()[0];
    if (!flying) h.run(0.2);
    assert.equal(stuns(e), 0);
    h.battle.applyStatus(u, 'stun', { duration: 1 });
    h.run(2 * TICK);
    assert.equal(stuns(e), 1, flying ? 'in flight' : 'while it pulls');
    assert.equal(u.linkCast, null);
    if (flying) assert.equal(h.hooksOf('damaged').filter((c) => c.source === u && c.target === e).length, 0, 'the stopped harpoon deals nothing');
    assert.ok(!e.pulled?.list.length, 'nothing pulls it on (it slides out its speed)');
  }
});

test('a silence stops the harpoon too, but the cast ends with its end clip', () => {
  const { h, u } = field('chess_char_2_03_a', 1, [[10, 7]]);
  assert.ok(h.runUntil(() => u.linkCast?.shots.length === 2, 8));
  h.battle.addBuff(u, { key: 'test:silence', duration: 5, flags: { silence: true } });
  h.run(3 * TICK);
  assert.equal(u.linkCast, null);
  near(u.skillStateUntil - h.battle.time, u.skill.cast.link.end, 'the end clip');
});

test('her fall stops the harpoon, and the enemy it was at is stunned', () => {
  const { h, u, stuns } = field('chess_char_2_03_a', 1, [[10, 7]]);
  assert.ok(h.runUntil(() => u.linkCast?.shots.length === 1, 8));
  h.battle.kill(u, null);
  h.run(2 * TICK);
  assert.equal(stuns(h.enemies()[0]), 1);
});

test('乌尔比安 S1: the anchor holds him for its flight and its pull, then the end clip', () => {
  // (an enemy in his attack range for the automatic cast, the farther one for the anchor)
  const { h, u } = field('chess_char_5_05_a', 0, [[10, 5], [10, 7]], { mass: 3 });   // (3: 中力 moves it a little, for half of the 1.3 s)
  const { from, gone } = follow(h, u);
  near(gone - from, u.skill.castTiming().strike + 0.25 + 0.65, 'the flight and the pull');
  near(u.skillStateUntil - gone, u.skill.cast.link.end, 'the end clip');
});

test('歌蕾蒂娅 S1 and S2: the next attack waits for the harpoon of the last', () => {
  for (const index of [0, 1]) {
    const { h, u } = field('chess_char_4_12_a', index, [[10, 6]]);
    const { from, gone } = follow(h, u);
    assert.ok(gone - from > 1.2, `S${index + 1}: its harpoon pulls for 1 s`);
    assert.ok(u.castLeft > 0.5 && u.castLeft <= 1 + 1e-9, `S${index + 1}: the end clip, 1 s at most (${u.castLeft})`);
    const n = h.hooksOf('attack').length;
    h.run(u.castLeft - 2 * TICK);
    assert.equal(h.hooksOf('attack').length, n, `S${index + 1}`);
    assert.ok(h.runUntil(() => h.hooksOf('attack').length > n, 4), `S${index + 1}: attacks on`);
  }
});
