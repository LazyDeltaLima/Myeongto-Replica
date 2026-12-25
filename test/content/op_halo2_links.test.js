// test/content/op_halo2_links.test.js — 溯光星源 (char_1047_halo2) S3 并流连锁: the locks are LinkEnemy's (LockTargetAbility, every
// 0.1 s, attack or none) and a link's damage is the buff halo2_s_3_link_damage's (docs/rules/sim.md 「아스트젠 더 라이트체이서 S3의
// 잠금과 연결 피해」).
// Run: node --test test/content/op_halo2_links.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';

const RULE = 'docs/rules/sim.md 「아스트젠 더 라이트체이서 S3의 잠금과 연결 피해」';
const ID = 'chess_char_6_16_a';
const dummy = enemyRec({ key: 'dummy', hp: 1e8, speed: 0, def: 0, res: 50, atk: 0, mass: 0 });
const linked = (d) => d.tags.includes('halo2:linkDamage');

/** Her S3 on with `n` enemies in front of her; every damage recorded. */
function cast(n = 3) {
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 },
    units: [{ chessId: ID, row: 10, col: 4 }] });
  h.step();
  const u = h.unit(ID), foes = Array.from({ length: n }, (_, i) => h.spawn('dummy', { pos: [10, 5 + i] }));
  assert.equal(u.skill.id, 'skchr_halo2_3');
  const hits = [];
  h.b.on('damaged', (c) => { if (c.target.side === 'enemy') hits.push({ t: h.b.tickCount, target: c.target, source: c.source, credit: c.credit, amount: c.amount, dmg: c.dmg }); });
  h.step();
  u.skill.gainSp(u.skill.spCost * u.skill.maxCharges, 'init');
  if (!u.skill.active) u.skill.activate('test');
  assert.ok(h.runUntil(() => u.skill.active, 3));
  return { h, u, foes, hits, locks: () => u.mem.haloLocks };
}

test('S3 locks its enemies before any attack, attacks only those and lets go of one out of her range', () => {
  const { h, u, foes, hits, locks } = cast(3);
  const n = u.def.skill.bb['attack@max_target'];
  hits.length = 0;
  assert.ok(h.runUntil(() => locks().length === n, 1), `locked: ${RULE}`);
  assert.equal(hits.filter((x) => x.source === u && x.dmg.isAttack).length, 0, `before her first hit of the skill: ${RULE}`);
  const fx = () => h.eventsOf('fx').filter((e) => e[1] === 'link').map((e) => e[4]);
  assert.deepEqual(fx().at(-1).ids, locks().map((e) => e.id));
  assert.equal(fx().at(-1).k.length, n, 'the buff sounds on each');
  const evs = h.events.filter((e) => (e[0] === 'skill' && e[1] === u.id) || (e[0] === 'fx' && e[1] === 'link'));
  assert.equal(evs[0][0], 'skill', 'the skill\'s start first: the renderer drops the locks\' effects it held before one (fxgame.js dropHeld)');
  const held = locks().slice(), free = foes.find((e) => !held.includes(e));
  h.run(3);
  const struck = new Set(hits.filter((x) => x.source === u && x.dmg.isAttack).map((x) => x.target));
  assert.deepEqual([...struck].sort((a, b) => a.id - b.id), held.sort((a, b) => a.id - b.id), `her attack selects the locked only: ${RULE}`);
  // a locked one leaves the range: let go within 0.1 s, the free one takes the place
  held[0].x = 17; held[0].y = 1;
  h.run(0.15);
  assert.ok(!locks().includes(held[0]) && locks().includes(free), RULE);
  // two gone: one lock left, told to the renderer (the line hides)
  free.x = 17; free.y = 1;
  h.run(0.15);
  assert.deepEqual(fx().at(-1).ids, [held[1].id]);
  checkInvariants(h.b);
});

test('S3 link damage: arts damage of any source, on the others\' next buff tick, sourceless, each of several, never passed on', () => {
  const { h, u, hits, locks } = cast(2);
  assert.ok(h.runUntil(() => locks().length === 2, 1));
  h.b.on('beforeAttack', (c) => { if (c.attacker === u) c.targets = []; });   // (her own shots aside)
  h.run(2);
  const [a, b] = locks(), share = u.def.skill.bb['attack@atk_share'];
  hits.length = 0;
  h.b.dealDamage(null, a, { amount: 1000, type: 'arts' });
  h.b.dealDamage(null, a, { amount: 400, type: 'arts' });
  h.b.dealDamage(null, a, { amount: 500, type: 'phys' });
  assert.equal(hits.filter((x) => linked(x.dmg)).length, 0, `not within the hit: ${RULE}`);
  h.step();
  const got = hits.filter((x) => linked(x.dmg));
  assert.equal(got.length, 2, `one for each arts damage: ${RULE}`);
  assert.ok(got.every((x) => x.target === b && x.source === null && x.credit === u), RULE);
  // the attack value before RES, then b's own RES and 脆弱
  got.forEach((x, i) => assert.ok(Math.abs(x.amount - [1000, 400][i] * share * 0.5 * b.s.dmgTakenMul) < 1e-6, `${x.amount}`));
  h.run(0.5);
  assert.equal(hits.filter((x) => linked(x.dmg)).length, 2, `a link's damage is not passed on: ${RULE}`);
  checkInvariants(h.b);
});
