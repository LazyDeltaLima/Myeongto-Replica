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
  h.b.emit('skillStart', { unit: w, skill: { cast: null }, reason: 'test' });
  h.b.emit('skillSucceed', { unit: w, skill: { cast: null }, reason: 'test' });
  assert.equal(lock.data.value, R.dps + 2 * R.dpsAdd, 'the SP spent is no ability start');
  h.b.emit('skillCast', { unit: w, skill: { cast: null }, reason: 'test' });
  assert.equal(lock.data.value, R.dps + 3 * R.dpsAdd, 'a skill ability\'s cast');
  w.atkCastSkill = true;
  attack({ isSkill: true });
  w.atkCastSkill = false;
  assert.equal(lock.data.value, R.dps + 3 * R.dpsAdd, 'the attack of a cast that goes out as the attack is that same ability');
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

// One break state per unit (docs/rules/sim.md 「한 유닛의 원소 폭발은 한 번에 하나 — 효과가 붙는 동안만 열림」): the client attaches
// a burst's buffs (burn's arts / erosion's phys hit at ON_BUFF_START) before it sets the state, so element damage those hits
// cause on the unit can burst a second element inside the first; the hook phase and everything after stay locked.
/** t_wall with a 镜匠 S2-style conversion: each phys / arts hit it takes gives it `el` 元素损伤 of the value. */
const converting = (el) => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const w = h.unit('t_wall');
  h.b.on('takeDamage', (c) => { if (c.target === w && (c.dmg.type === 'phys' || c.dmg.type === 'arts')) h.b.dealDamage(w, w, { type: 'element', element: el, amount: c.amount }); });
  return { h, w };
};
const bursts = (h, u) => h.hooksOf('elementBurst').filter((c) => c.target === u).map((c) => c.element);
const ends = (h, u) => h.hooksOf('elementBurstEnd').filter((c) => c.target === u).map((c) => c.element);
const B = ELEMENT.burn.ally, E = ELEMENT.erosion.ally;

test('two bursts at once: a burn / erosion burst\'s own hit, converted into 狂躁 on the unit, bursts 狂躁 inside it', () => {
  for (const [el, cfg] of [['burn', B], ['erosion', E]]) {
    const { h, w } = converting('rampage');
    w.elem.rampage = 900;
    h.b.dealDamage(null, w, { type: 'element', element: el, amount: 1e4 });
    assert.deepEqual(bursts(h, w), [el, 'rampage'], `${el}: the 狂躁 burst runs inside the ${el} one`);
    assert.ok(w.buffs.some((b) => b.key === `${el}Burst`) && w.buffs.some((b) => b.key === 'rampageBurst'), `${el}: both bursts' effects run`);
    assert.equal(burstElementOf(w), 'rampage', `${el}: the break element is the last to burst (the client's recoveryType)`);
    h.b.dealDamage(null, w, { type: 'element', element: 'neural', amount: 1e4 });
    assert.equal(w.elem.neural, 0, `${el}: locked once the effects are on`);
    h.run(cfg.duration + 0.2);
    assert.deepEqual(ends(h, w), ['rampage'], `${el}: the state ends once, with the first lock to run out (the recoveryType: 狂躁)`);
    assert.ok(w.buffs.some((b) => b.key === 'rampageBurst'), `${el}: 狂躁's own effects keep their 15 s`);
    assert.equal(burstElementOf(w), null, `${el}: no burst state in the gap (IsTargetInEPBreakRecovery false)`);
    h.run(R.duration - cfg.duration);
    assert.deepEqual(ends(h, w), ['rampage'], `${el}: no second end`);
    assert.equal(burstElementOf(w), null, `${el}: over`);
    for (const k of Object.keys(w.elem)) assert.equal(w.elem[k], 0, `${el}: ${k} reset`);
    assert.deepEqual(h.b.errors, []);
  }
});

// The gap after two nested bursts (docs/rules/sim.md, same section): the first cooldown's end turns the break state off;
// the other burst's recovery tween keeps rewriting every gauge at the start of each tick (gaugeMax × its time left ÷
// its duration), so only element damage of one tick past what is left bursts the unit anew — and that new state ends
// when the old tween does.
test('the gap after two bursts: open, the gauges follow the later tween, one tick\'s damage past it bursts anew', () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const w = h.unit('t_wall');
  let convert = true;
  h.b.on('takeDamage', (c) => { if (convert && c.target === w && (c.dmg.type === 'phys' || c.dmg.type === 'arts')) h.b.dealDamage(w, w, { type: 'element', element: 'rampage', amount: c.amount }); });
  w.elem.rampage = 900;
  h.b.dealDamage(null, w, { type: 'element', element: 'burn', amount: 1e4 });
  convert = false;
  assert.deepEqual(bursts(h, w), ['burn', 'rampage']);
  const rb = w.buffs.find((b) => b.key === 'rampageBurst');
  h.run(B.duration + 0.5);
  assert.deepEqual(ends(h, w), ['rampage']);
  assert.ok(w.buffs.includes(rb), '狂躁 effects run on');
  assert.equal(w.s.flags.burstLock, undefined, 'the lock is off');
  assert.equal(burstElementOf(w), null);
  const want = () => w.gaugeMax * rb.timeLeft / rb.duration;
  for (const k of Object.keys(w.elem)) close(w.elem[k], want(), 0.01, `${k} follows the tween`);
  // less than what is left: it lands, then the next tick's rewrite wipes it
  h.b.dealDamage(null, w, { type: 'element', element: 'neural', amount: 100 });
  close(w.elem.neural, want() + 100, 0.01, 'a hit fills in the gap');
  h.step();
  close(w.elem.neural, want(), 0.01, 'rewritten at the next tick');
  assert.deepEqual(bursts(h, w), ['burn', 'rampage']);
  // past what is left within one tick: a new burst, a new state
  h.b.dealDamage(null, w, { type: 'element', element: 'erosion', amount: w.gaugeMax - w.elem.erosion + 1 });
  assert.deepEqual(bursts(h, w), ['burn', 'rampage', 'erosion']);
  assert.equal(burstElementOf(w), 'erosion');
  h.b.dealDamage(null, w, { type: 'element', element: 'neural', amount: 1e4 });
  assert.deepEqual(bursts(h, w), ['burn', 'rampage', 'erosion'], 'locked again');
  // the old 狂躁 tween ends that new state too (its completion turns the state off), its own lock opens into a gap
  const eb = w.buffs.find((b) => b.key === 'erosionBurst');
  h.run(rb.timeLeft + 0.2);
  assert.ok(!w.buffs.includes(rb));
  assert.deepEqual(ends(h, w), ['rampage', 'erosion'], 'the new state ends with the old tween');
  assert.ok(w.buffs.includes(eb), '侵蚀 effects keep their time');
  assert.equal(burstElementOf(w), null);
  close(w.elem.burn, w.gaugeMax * eb.timeLeft / eb.duration, 0.01, 'the 侵蚀 tween rewrites now');
  h.run(eb.timeLeft + 0.2);
  assert.deepEqual(ends(h, w), ['rampage', 'erosion'], 'no end hook from a tween with no state on');
  for (const k of Object.keys(w.elem)) assert.equal(w.elem[k], 0, `${k} reset`);
  h.b.dealDamage(null, w, { type: 'element', element: 'neural', amount: 100 });
  h.run(1);
  assert.equal(w.elem.neural, 100, 'no tween left: gauges keep what they take');
  assert.deepEqual(h.b.errors, []);
});

test('one burst at a time otherwise: the hook phase is locked, the same element never re-bursts, no hit → no second burst', () => {
  // a handler of the burst hook (the client's ON_EP_BREAK_START, which runs with the state set) cannot fill another gauge
  {
    const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
    h.step();
    const w = h.unit('t_wall');
    h.b.on('elementBurst', (c) => { if (c.target === w) h.b.dealDamage(null, w, { type: 'element', element: 'neural', amount: 1e4 }); });
    h.b.dealDamage(null, w, { type: 'element', element: 'burn', amount: 1e4 });
    assert.deepEqual(bursts(h, w), ['burn']);
    assert.equal(w.elem.neural, 0, 'refused in the hook phase');
  }
  // the burst's hit converted into the same element: no recursion
  {
    const { h, w } = converting('burn');
    h.b.dealDamage(null, w, { type: 'element', element: 'burn', amount: 1e4 });
    assert.deepEqual(bursts(h, w), ['burn']);
    assert.deepEqual(h.b.errors, []);
  }
  // 狂躁 and 凋亡 hit only later (each second, under the lock): nothing bursts inside them
  for (const el of ['rampage', 'apoptosis']) {
    const { h, w } = converting('burn');
    w.elem.burn = 999;
    h.b.dealDamage(null, w, { type: 'element', element: el, amount: 1e4 });
    h.run(3);
    assert.deepEqual(bursts(h, w), [el], `${el}: no burn burst from its per-second hits`);
    close(w.elem.burn, 999, 1e-9, `${el}: the burn gauge held`);
  }
});
