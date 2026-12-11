// When an official projectile reaches and stops (docs/rules/sim.md 「투사체가 닿고 멈추는 때」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { REACH, waitTurns, lifeTurns, stopSteps, attachStopTime, attachTurns, attachShot, attachPulses } from '../../server/sim/projectiles.js';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';

test('the turns of a projectile\'s times: the client\'s tick is just under 1/30 s', () => {
  assert.deepEqual([0, 0.05, 0.1, 0.3, 1.1].map(waitTurns), [0, 2, 3, 9, 33]);
  assert.deepEqual([0.3, 0.8, 1.2].map(lifeTurns), [10, 25, 37]);
  assert.deepEqual([0.01, 0.15, 0.32, 0.6, 3, 12].map(stopSteps), [1, 5, 10, 18, 90, 360]);
  assert.equal(Math.round(attachStopTime(3) * 30), 91);
  assert.equal(attachTurns({ delay: 0 }), 1, 'an instant one reaches in the step after it is fired');
  assert.equal(attachTurns({ delay: 0.1, life: 5 }), 4);
  assert.equal(attachTurns({ land: 0.6, life: 1 }), 19, 'a stop after its reach');
  assert.equal(attachTurns({ land: 1.2, life: 1.2 }), 37, 'the end of its life');
});

test('a flying shot lands in the turn that brings it within 0.1 of its point; `wait` and `turns` count its own turns', () => {
  const h = makeBattle({ defs: { enemies: { e_d: enemyRec({ key: 'e_d', hp: 1e9, speed: 0 }) } }, units: [], enemies: [], autoFinish: false, timeLimit: 30 });
  h.step();
  const steps = (/** @type {Record<string, unknown>} */ o) => {
    let at = null;
    const n0 = h.b.tickCount;
    h.b.addProjectile({ from: { x: 2, y: 10 }, to: { x: 5, y: 10 }, speed: 11, ...o, onHit: () => { at = h.b.tickCount - n0 + 1; } });
    for (let i = 0; i < 60 && at == null; i++) h.step();
    return at;
  };
  // 11 tiles / s: 8 turns fly 2.933 of the 3 tiles, 0.067 short (within REACH) — the 9th would pass it
  assert.ok(3 - 8 * 11 / 30 < REACH);
  assert.equal(steps({}), 8);
  assert.equal(steps({ wait: 2 }), 10);
  assert.equal(steps({ turns: 4 }), 4);
});

test('attachShot / attachPulses: one hit in its turn; a timer over whole periods from the reach, until the stop', () => {
  const h = makeBattle({ defs: { enemies: { e_d: enemyRec({ key: 'e_d', hp: 1e9, speed: 0 }) } }, units: [{ chessId: 'chess_char_1_18_b', row: 10, col: 3 }], enemies: [], autoFinish: false, timeLimit: 60 });
  h.step();
  const u = h.unit('chess_char_1_18_b'), n0 = h.b.tickCount, log = /** @type {Record<string, number[]>} */ ({ reach: [], leave: [], storm: [], eps: [] });
  const note = (/** @type {string} */ k) => { log[k].push(h.b.tickCount - n0 + 1); };
  attachShot(h.b, u, { x: 4, y: 10 }, null, () => note('reach'));
  attachShot(h.b, u, { x: 4, y: 10 }, null, () => note('leave'), { turns: lifeTurns(0.1) });   // projectile_chr_dminon_withdraw: the end of 0.1 s
  attachPulses(h.b, u, { x: 4, y: 10 }, null, { every: 0.5, wait: true, turns: 1 + stopSteps(4.3) }, () => note('storm'));
  attachPulses(h.b, u, { x: 4, y: 10 }, null, { every: 0.5, wait: true, eps: true, turns: 1 + stopSteps(4.3) }, () => note('eps'));   // `_ignoreSmallEps`: 异客 S3
  h.run(6);
  assert.deepEqual(log, { reach: [1], leave: [4], storm: [16, 32, 48, 64, 80, 96, 112, 128], eps: [15, 30, 45, 60, 75, 90, 105, 120] });
});

test('引星棘刺 S2: the unit drifts and grows for `remaining_time` s from its reach; 心相 only keeps it longer', () => {
  const h = makeBattle({ units: [{ chessId: 'chess_char_5_15_b', skillIndex: 1, row: 10, col: 3 }, { chessId: 'chess_char_1_18_b', row: 11, col: 3 }], autoFinish: false, timeLimit: 60 });
  const u = h.unit('chess_char_5_15_b');
  h.step();
  const bb = u.def.skill.bb;
  u.skill.gainSp(1000);
  assert.ok(u.skill.activate('test'));
  assert.ok(h.runUntil(() => u.mem.zones?.length, 8));
  const z = u.mem.zones[0];
  assert.ok(z.dur > bb.remaining_time + 1, `心相: ${z.dur} s`);
  const x0 = z.x;
  h.events.length = 0;
  h.run(z.dur - 0.5);
  assert.ok(Math.abs(Math.abs(z.x - x0) - bb.projectile_move_speed * bb.remaining_time) < 0.02, `drifted ${z.x - x0}`);
  const r = Math.max(...h.events.filter((e) => e[0] === 'fx' && e[1] === 'zone' && e[4].key === z.key).map((e) => e[4].r));
  assert.ok(Math.abs(r - bb.projectile_range * (1 + bb.value * bb.remaining_time)) < 0.02, `radius ${r}`);
});
