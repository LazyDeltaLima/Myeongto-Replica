// test/sim/rampage-ally.test.js — 狂躁 (CN ElementType ANGER) on an operator: the client's ep_break_anger_char
// (constants.js ELEMENT.rampage.ally, damage.js rampageAlly; docs/rules/sim.md 「오퍼레이터의 광조 폭발」), the
// burst query and end hook a 「自身处于元素爆发状态时」 talent reads (damage.js burstElementOf, `elementBurstEnd`), and the
// `takeDamage` hook that sees the calculated damage before a DamageScale cuts it (镜匠 S2's conversion).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec, enemyRec } from '../helpers/battleHarness.js';
import { ELEMENT } from '../../server/sim/constants.js';
import { burstElementOf } from '../../server/sim/damage.js';

const R = ELEMENT.rampage.ally;
const close = (a, b, eps = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${msg} ${a} ≈ ${b}`);
const unitRec = (id, o = {}) => chessRec({ id, profession: 'TANK', stats: { atk: o.atk ?? 0, maxHp: 1e7, def: o.def ?? 0, res: 0, blockCnt: 3 }, rangeGrid: [[0, 0], [0, 1]], skill: null });
const dummy = () => enemyRec({ key: 'enemy_dummy', hp: 1e9, speed: 0 });
/** A wall that never attacks (t_wall) and one that does (t_hit), the dummy enemy in reach of the latter only when asked. */
const arena = (o = {}) => makeBattle({
  content: 'none', seed: 5, autoFinish: false, timeLimit: 600, captureNoisy: true, hooks: ['damaged', 'attack', 'elementBurst', 'elementBurstEnd'],
  defs: { chess: { t_wall: unitRec('t_wall', o), t_hit: unitRec('t_hit', { atk: 10 }) }, enemies: { enemy_dummy: dummy() } },
  kits: { t_wall: () => ({ trait: { noAttack: true } }) },
  ...o,
});
const ticksOn = (h, u) => h.hooksOf('damaged').filter((c) => c.target === u && c.dmg && c.dmg.tags && c.dmg.tags.includes('burst'));

test('狂躁 burst on an operator (CN ep_break_anger_char): 15 s, ASPD +50, 无来源 true 100 every second; gauges reset after', () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const w = h.unit('t_wall');
  assert.equal(w.elem.rampage, 0, 'operators hold a 狂躁 gauge');
  const aspd0 = w.s.aspd, hp0 = w.hp;
  h.b.dealDamage(null, w, { type: 'element', element: 'rampage', amount: 600 });
  close(w.elem.rampage, 600, 1e-9, 'fills like any element');
  assert.equal(burstElementOf(w), null, 'no burst yet');
  h.b.dealDamage(null, w, { type: 'element', element: 'rampage', amount: 400 });
  const lock = w.buffs.find((b) => b.key === 'rampageBurst');
  assert.ok(lock && lock.flags.burstLock, 'the 爆发冷却 runs');
  assert.equal(lock.duration, R.duration);
  assert.equal(burstElementOf(w), 'rampage', 'the query names the bursting element');
  assert.equal(w.s.aspd, aspd0 + R.aspd, 'ASPD +50');
  h.run(0.95);
  assert.equal(ticksOn(h, w).length, 0, 'the first second waits a whole interval');
  h.run(15);
  const got = ticksOn(h, w);
  assert.deepEqual(got.map((c) => Math.round(c.amount)), Array(15).fill(R.dps), 'no ability cast: 100 each second');
  assert.ok(got.every((c) => c.dmg.type === 'true' && c.dmg.sourceless && c.dmg.element === 'rampage'), '无来源 true damage');
  close(hp0 - w.hp, 15 * R.dps, 1e-9, 'HP lost');
  assert.ok(!w.buffs.includes(lock), 'the burst ended');
  assert.equal(w.s.aspd, aspd0, 'ASPD back');
  assert.equal(w.elem.rampage, 0, 'gauges empty again');
  assert.equal(burstElementOf(w), null, 'the query clears');
  const ends = h.hooksOf('elementBurstEnd').filter((c) => c.target === w);
  assert.equal(ends.length, 1, 'elementBurstEnd once');
  assert.equal(ends[0].element, 'rampage');
  assert.deepEqual(h.b.errors, []);
});

test('狂躁 on an operator: each attack / skill ability cast adds 50 to the per-second damage, once per ability, up to 600', () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }, { chessId: 't_hit', row: 9, col: 7 }] });
  h.step();
  const w = h.unit('t_wall'), other = h.unit('t_hit');
  const base = h.b._hooks.attack?.length ?? 0;
  h.b.dealDamage(null, w, { type: 'element', element: 'rampage', amount: 1000 });
  const lock = /** @type {{ data: { value: number } }} */ (w.buffs.find((b) => b.key === 'rampageBurst'));
  assert.equal(lock.data.value, R.dps);
  const attack = (x = {}) => h.b.emit('attack', { attacker: w, targets: [], isSkill: false, ...x });
  attack(); attack({ isSkill: true });
  assert.equal(lock.data.value, R.dps + 2 * R.dpsAdd, 'two attack abilities');
  attack({ spell: 1 });
  assert.equal(lock.data.value, R.dps + 2 * R.dpsAdd, 'a later spell of the same ability is no new one ([mark])');
  h.b.emit('attack', { attacker: other, targets: [], isSkill: false });
  assert.equal(lock.data.value, R.dps + 2 * R.dpsAdd, 'another unit\'s attack');
  h.b.emit('skillStart', { unit: w, skill: { cast: { mode: 'replace' } }, reason: 'test' });
  assert.equal(lock.data.value, R.dps + 2 * R.dpsAdd, 'a replace cast counts as its attack');
  h.b.emit('skillStart', { unit: w, skill: { cast: null }, reason: 'test' });
  assert.equal(lock.data.value, R.dps + 3 * R.dpsAdd, 'a skill cast');
  h.run(1.01);
  assert.equal(Math.round(ticksOn(h, w).at(-1).amount), R.dps + 3 * R.dpsAdd, 'the next second deals the raised value');
  for (let i = 0; i < 20; i++) attack();
  assert.equal(lock.data.value, R.dpsMax, 'capped at 600');
  h.run(15);
  assert.equal(Math.round(ticksOn(h, w).at(-1).amount), R.dpsMax);
  assert.equal(h.b._hooks.attack?.length ?? 0, base, 'the counters leave with the burst');
  // the next burst starts again from 100
  h.b.dealDamage(null, w, { type: 'element', element: 'rampage', amount: 1000 });
  assert.equal(/** @type {{ data: { value: number } }} */ (w.buffs.find((b) => b.key === 'rampageBurst')).data.value, R.dps);
  assert.deepEqual(h.b.errors, []);
});

test('狂躁 on an attacking operator: its real normal attacks raise the burst damage (ai.js performAttack → attack)', () => {
  const h = arena({ units: [{ chessId: 't_hit', row: 9, col: 5 }], enemies: [{ key: 'enemy_dummy', pos: [9, 5] }] });
  h.step();
  const u = h.unit('t_hit');
  assert.ok(h.runUntil(() => h.hooksOf('attack').some((c) => c.attacker === u), 10), 'it attacks');
  h.b.dealDamage(null, u, { type: 'element', element: 'rampage', amount: 1000 });
  const lock = /** @type {{ data: { value: number } }} */ (u.buffs.find((b) => b.key === 'rampageBurst'));
  const n0 = h.hooksOf('attack').filter((c) => c.attacker === u).length;
  h.run(5);
  const n = h.hooksOf('attack').filter((c) => c.attacker === u).length - n0;
  assert.ok(n >= 2, `${n} attacks in 5 s`);
  assert.equal(lock.data.value, Math.min(R.dpsMax, R.dps + n * R.dpsAdd), 'one step per attack');
  assert.deepEqual(h.b.errors, []);
});

test('takeDamage sees the calculated damage (after DEF) before a cut: a 镜匠 S2-style conversion fills 狂躁 from it', () => {
  for (const def of [0, 200]) {
    const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], def });
    h.step();
    const w = h.unit('t_wall');
    const seen = [];
    h.b.on('takeDamage', (c) => {
      if (c.target !== w || (c.dmg.type !== 'phys' && c.dmg.type !== 'arts')) return;
      seen.push(c.amount);
      h.b.dealDamage(w, w, { type: 'element', element: 'rampage', amount: c.amount * 0.15 });
      c.amount *= 0.7;
    });
    const hp0 = w.hp;
    h.b.dealDamage(null, w, { amount: 1000, type: 'phys' });
    const calc = 1000 - def;
    assert.deepEqual(seen, [calc], `DEF ${def}: the value after DEF`);
    close(w.elem.rampage, calc * 0.15, 1e-9, `DEF ${def}: 狂躁 from the value before the cut`);
    close(hp0 - w.hp, calc * 0.7, 1e-9, `DEF ${def}: HP takes the cut value`);
    assert.deepEqual(h.b.errors, []);
  }
});
