// 卫戍协议：规程's bond effects (server/sim/content/bonds/nation/ and general/, their act3 templates) on that season's
// bonds.json, the 临时层数 of 乌萨斯 through the battle result and the match's settle (乌啾 / 折桠 convert some), and the
// default season left as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { DataSource, getDefaultSource } from '../../server/sim/simdata.js';
import { ACT3, ACT3_ON_BASE_FIELD } from '../helpers/seasonPieces.js';
import { regulationBb, abnormalCount } from '../../server/sim/content/bonds/regulation.js';
import { bondBb as coreBb } from '../../server/sim/content/bonds/core.js';
import { makeMatch, legalTileFor, clearPieces } from '../match/harness.js';
import { PHASE } from '../../shared/constants.js';
import { COLS } from '../../server/sim/constants.js';
import { itemGrants } from '../../server/sim/content/items/battle.js';
import { abOf } from '../../server/sim/content/enemies.js';
import { battleStore } from '../../server/sim/content/support/index.js';
import { SAND_SLOW_FX, SAND_BIND_FX } from '../../server/sim/content/bonds/nation/sargon.js';
import { SK1_TAG } from '../../server/sim/content/bonds/nation/lethania.js';
import { bondEffectReplacements } from '../../server/sim/content/bonds/dispatch.js';
import { spawnWalker } from '../../server/sim/content/bonds/walker.js';

const close = (a, b, eps = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} expected ${b}, got ${a}`);
const op = (id, bonds, extra = {}) => chessRec({
  id, bonds, profession: 'WARRIOR', skill: null, ...extra,
  stats: { atk: 1000, maxHp: 10000, def: 0, blockCnt: 2, ...(extra.stats || {}) },
});
const bondOn = (count, layers = 0, thresholds = [3, 6]) => ({ count, active: count >= thresholds[0], tier: thresholds.filter((t) => count >= t).length, layers });
const dummy = enemyRec({ key: 'e_dummy', hp: 1e9, speed: 0, def: 0, res: 0 });
const tagged = (h, tag) => h.hooksOf('damaged').filter((c) => c.dmg && c.dmg.tags && c.dmg.tags.includes(tag));
const bbOf = (bondId) => ACT3.bonds[bondId].bb;
/** The numbers of an effects.json record (a direction a strategy switches to), its buffs' blackboards merged. */
const effectBb = (effectId) => Object.assign({}, ...ACT3.effects[effectId].buffs.map((b) => b.bb || {}));

/** A battle on 规程's data: `list` = [[chessId, bonds, extra?]] placed row-major on rows 10–11 from col 3. */
function fight(list, bonds, { enemies = [{ key: 'e_dummy', count: 3, interval: 0 }], defs = {}, units = null, seed = 3, ...rest } = {}) {
  const chess = {};
  for (const [id, b, extra] of list) chess[id] = op(id, b, extra);
  const data = new DataSource({ ...ACT3, chess: { ...ACT3.chess, ...chess, ...(defs.chess || {}) }, enemies: { ...ACT3.enemies, e_dummy: dummy, ...(defs.enemies || {}) } }, getDefaultSource());
  const h = makeBattle({
    data, seed, bonds, enemies, autoFinish: false, timeLimit: 300, captureNoisy: true,
    hooks: ['damaged', 'death', 'statusApplied', 'deploy', 'layerGain'],
    units: units ?? list.map(([id], i) => ({ chessId: id, row: 10 + Math.floor(i / 7), col: 3 + (i % 7) })),
    ...rest,
  });
  h.step(2);
  return h;
}
const ids = (prefix, n) => Array.from({ length: n }, (_, i) => `${prefix}${i}_a`);

test('规程 bonds: the templates are the season\'s own; the default season\'s 炎 / 奥术 are untouched', () => {
  assert.ok(regulationBb('yanShip', 'act3autochess_bond_eff_yan', { data: { all: ACT3 } }));
  assert.equal(regulationBb('yanShip', 'act3autochess_bond_eff_yan', null), null, 'the default season has no act3 炎');
  assert.ok(coreBb('sargonShip', undefined, { data: { all: ACT3 } }), '萨尔贡 base: core knows the act3 key');
  assert.ok(coreBb('kjeragShip', undefined, { data: { all: ACT3 } }), '谢拉格 base: core knows the act3 key');
  assert.equal(coreBb('yanShip', undefined, { data: { all: ACT3 } }), null, 'core runs no 炎 of 规程');
});

test('规程 炎: ATK +(0.23 + 0.009L); 6: every non-附加 damage adds ATK × 6 % of a random element; enemies leave a 爆发冷却 faster', () => {
  const bb = bbOf('yanShip');
  const L = 50;
  const list = ids('y', 6).map((id) => [id, ['yanShip']]);
  {
    const h = fight(list.slice(0, 3), { yanShip: bondOn(3, L) });
    close(h.unit('y0_a').s.atk, 1000 * (1 + bb.atk_base + bb.atk_per_stack * L));
    const e = h.enemies()[0];
    h.b.dealDamage(h.unit('y0_a'), e, { amount: 100, type: 'phys' });
    assert.equal(tagged(h, 'bond:yan').length, 0, 'no element rider below 6');
  }
  const h = fight(list, { yanShip: bondOn(6, L) });
  const y0 = h.unit('y0_a'), e = h.enemies()[0];
  const seen = new Set();
  // the gauges emptied after each hit: no burst (its 爆发冷却 would lock every gauge and hide the later rolls)
  for (let i = 0; i < 40; i++) { h.b.dealDamage(y0, e, { amount: 1, type: 'phys' }); for (const k in e.elem) e.elem[k] = 0; }
  const riders = tagged(h, 'bond:yan');
  for (const c of riders) seen.add(c.dmg.element);
  assert.equal(riders.length, 40, 'every roll of the five (狂躁 included) fills a gauge');
  assert.ok(['neural', 'erosion', 'burn', 'apoptosis', 'rampage'].every((x) => seen.has(x)), [...seen].join());
  const want = y0.s.atk * (bb.ex_atk_scale_base + bb.ex_atk_scale_per_stack * L);
  // the element hit's `amount` is the gauge gain (× the enemy's intake, 1 here)
  for (const c of riders.slice(0, 3)) close(c.amount, want, 1e-6);
  const before = riders.length;
  h.b.dealDamage(y0, e, { amount: 1, type: 'phys', tags: ['addition'] });
  assert.equal(tagged(h, 'bond:yan').length, before, 'an 附加 damage adds none');
  // the 爆发冷却 runs (1 + 0.4 + 0.003 L)× faster
  const lock = e.buffs.find((b) => b.flags && b.flags.burstLock) ?? h.b.addBuff(e, { key: 'burnBurst', duration: 10, flags: { burstLock: true } });
  const t0 = lock.timeLeft;
  h.run(1);
  const v = bb.ep_break_recover_speed_base + bb.ep_break_recover_speed_per_stack * L;
  close(t0 - lock.timeLeft, 1 + v, 0.08, 'one second of cooldown');
  checkInvariants(h.b);
  assert.deepEqual(h.b.errors, []);
});

test('狂躁 burst on an enemy (CN ep_break_anger_enemy): 15 s, ASPD +20, 元素伤害 160 + 130·n in its n-th second', () => {
  const h = fight(ids('y', 1).map((id) => [id, ['yanShip']]), { yanShip: bondOn(1, 0) });
  const y0 = h.unit('y0_a'), e = h.enemies()[0];
  assert.equal(y0.elem.rampage, 0, 'operators hold the gauge too (their burst: test/sim/rampage-ally.test.js)');
  const aspd0 = e.s.aspd, hp0 = e.hp;
  h.b.dealDamage(y0, e, { amount: 1000, type: 'element', element: 'rampage' });
  const lock = e.buffs.find((b) => b.key === 'rampageBurst');
  assert.ok(lock && lock.flags.burstLock, 'the 爆发冷却 runs');
  assert.equal(lock.duration, 15);
  assert.equal(e.s.aspd, aspd0 + 20, 'ASPD +20 for the burst');
  const ticks = () => h.hooksOf('damaged').filter((c) => c.target === e && c.dmg && c.dmg.tags && c.dmg.tags.includes('burst'));
  h.run(0.95);
  assert.equal(ticks().length, 0, 'the first second waits a whole interval');
  h.run(15);
  const got = ticks();
  assert.deepEqual(got.map((c) => Math.round(c.amount)), Array.from({ length: 15 }, (_, i) => 160 + 130 * (i + 1)), 'up to 2110 at the 15th second');
  assert.ok(got.every((c) => c.dmg.type === 'elemental' && c.dmg.sourceless && c.dmg.element === 'rampage'), '无来源 元素伤害');
  close(hp0 - e.hp, 15 * 160 + 130 * 120, 1e-6, 'HP lost');
  assert.ok(!e.buffs.includes(lock), 'the burst ended');
  assert.equal(e.s.aspd, aspd0, 'ASPD back');
  assert.equal(e.elem.rampage, 0, 'gauges empty again');
  checkInvariants(h.b);
  assert.deepEqual(h.b.errors, []);
});

test('规程 boss fields stack IN_BATTLE layers (bossRounds.js flags: seasons.js bossLayerGains): 乌萨斯 临时层数 and a fixed gain, live; off where gains are off', () => {
  const bb = bbOf('ursusShip');
  const list = ids('u', 3).map((id) => [id, ['ursusShip']]);
  for (const [kind, on] of [['boss', true], ['hidden', true], ['boss', false], ['unite', false]]) {
    const h = fight(list, { ursusShip: bondOn(3, 10) }, { kind, flags: { layerGainsEnabled: on } });
    const u0 = h.unit('u0_a');
    const e = h.enemies()[0];
    h.b.dealDamage(u0, e, { amount: 2e9, type: 'true' });
    assert.ok(!e.alive, kind);
    const add = on ? bb.temp_bond_stack_cnt : 0;
    assert.equal(h.b.tempLayerGainsOf('p1').ursusShip, add || undefined, `${kind} ${on}: 临时层数`);
    assert.equal(h.b.addLayers('p1', 'ursusShip', 3, 'garrison'), on ? 3 : 0, `${kind} ${on}: a fixed gain`);
    const total = add + (on ? 3 : 0);
    assert.equal(h.b.getPlayer('p1').bonds.ursusShip.layers, 10 + total, `${kind} ${on}: live layers`);
    h.step(2);
    close(u0.s.atk, 1000 * (1 + bb.atk_base + bb.atk_per_stack * (10 + total)), 1e-6, `${kind} ${on}: the bonus follows them`);
    assert.deepEqual(h.b.errors, []);
  }
});

test('规程 乌萨斯: ATK / HP +(base + per·L); a member\'s knock-out → 临时层数 +2 (6: +4), live, and kept apart in the result', () => {
  const bb = bbOf('ursusShip');
  const list = ids('u', 6).map((id) => [id, ['ursusShip']]);
  for (const six of [false, true]) {
    const h = fight(six ? list : list.slice(0, 3), { ursusShip: bondOn(six ? 6 : 3, 10) });
    const u0 = h.unit('u0_a');
    close(u0.s.atk, 1000 * (1 + bb.atk_base + bb.atk_per_stack * 10));
    close(u0.s.maxHp, 10000 * (1 + bb.hp_base + bb.hp_per_stack * 10));
    const e = h.enemies()[0];
    h.b.dealDamage(u0, e, { amount: 2e9, type: 'true' });
    assert.ok(!e.alive);
    const add = six ? bb['temp_bond_stack_cnt[power]'] : bb.temp_bond_stack_cnt;
    assert.equal(h.b.getPlayer('p1').bonds.ursusShip.layers, 10 + add, 'live layers');
    const pp = h.b._pp('p1');
    assert.equal(pp.tempLayerGains?.ursusShip, add, 'the result keeps them as 临时层数');
    assert.equal(pp.layerGains.ursusShip, undefined, 'not a fixed gain');
    h.step(2);
    close(u0.s.atk, 1000 * (1 + bb.atk_base + bb.atk_per_stack * (10 + add)), 1e-6, 'the bonus follows them');
    // an enemy knocked out by no member gives none
    h.b.dealDamage(null, h.enemies()[0], { amount: 2e9, type: 'true', sourceless: true });
    assert.equal(h.b.getPlayer('p1').bonds.ursusShip.layers, 10 + add);
    assert.deepEqual(h.b.errors, []);
  }
});

test('规程 乌萨斯: a member\'s knock-out of an ally (not a member) gains the 临时层数 too — no side filter (rules/sim.md 「우르수스」)', () => {
  // maintainer report 2026-11-22 (CN play): “暴躁铁皮” made 乌萨斯 by 变形同构体 + 乌萨斯呼吸器 gains them for the allies its S1 knocks out
  const bb = bbOf('ursusShip');
  const list = [...ids('u', 3).map((id) => [id, ['ursusShip']]), ['x0_a', []]];
  const h = fight(list, { ursusShip: bondOn(3, 10) });
  const x0 = h.unit('x0_a');
  h.b.dealDamage(h.unit('u0_a'), x0, { amount: 2e9, type: 'true' });
  assert.ok(!x0.alive);
  assert.equal(h.b.tempLayerGainsOf('p1').ursusShip, bb.temp_bond_stack_cnt, 'an ally knocked out by a member counts');
  assert.deepEqual(h.b.errors, []);
});

test('规程 乌萨斯 6: the cut part of a hit is lost over 10 s and stops with its source; blocked enemies take ATK × (0.5 + 0.0025L) arts per second', () => {
  const bb = bbOf('ursusShip');
  const L = 100;
  const list = ids('u', 6).map((id) => [id, ['ursusShip']]);
  const walker = enemyRec({ key: 'e_walk', hp: 1e9, speed: 1, atk: 0 });
  const h = fight(list, { ursusShip: bondOn(6, L) }, {
    enemies: [{ key: 'e_walk', route: 0 }, { key: 'e_dummy', count: 2 }], defs: { enemies: { e_walk: walker } },
    units: list.map(([id], i) => ({ chessId: id, row: i === 0 ? 9 : 12, col: i === 0 ? 5 : 2 + i })),
  });
  const u0 = h.unit('u0_a'), u1 = h.unit('u1_a');
  const f = bb.damage_one_minus_base + bb.damage_one_minus_per_stack * L;
  const src = h.enemies().find((x) => x.defId === 'enemy_e_dummy');
  assert.ok(src);
  const hp0 = u1.hp;
  h.b.dealDamage(src, u1, { amount: 1000, type: 'phys' });
  close(hp0 - u1.hp, 1000 * (1 - f), 1e-6, 'the hit is cut');
  h.run(3.05);
  close(hp0 - u1.hp, 1000 * (1 - f) + 3 * (1000 * f) / 10, 1e-6, 'three seconds of the loss');
  // a 真实 hit is not cut
  const hp1 = u1.hp;
  h.b.dealDamage(src, u1, { amount: 100, type: 'true' });
  h.step();
  close(hp1 - u1.hp, 100 + 0, 1e-6, '真实 is not cut (no loss tick in this step)');
  // the source knocked out: no more loss
  h.b.dealDamage(null, src, { amount: 2e9, type: 'true', sourceless: true });
  const hp2 = u1.hp;
  h.run(3);
  close(u1.hp, hp2, 1e-6, 'stopped with its source');
  // block damage
  assert.ok(h.runUntil(() => u0.blocking.length > 0, 30), 'blocked');
  h.run(3.05);
  const blk = tagged(h, 'bond:ursus').filter((c) => c.source === u0);
  assert.ok(blk.length >= 2, `per second while blocking: ${blk.length}`);
  close(blk[0].amount, u0.s.atk * (bb.atk_scale_base + bb.atk_scale_per_stack * L), 1e-6);
  assert.equal(blk[0].dmg.type, 'arts');
  assert.deepEqual(h.b.errors, []);
});

test('规程 伊比利亚: each hit stacks a per-member 持续法术伤害 (≤ 10, 0.2 s gate); 6: ×2, −4 % speed a hit, 20 % bounce of 300 % ATK', () => {
  const bb = bbOf('iberiaShip');
  const L = 40;
  const k = bb.dot_atk_scale_base + bb.dot_atk_scale_per_stack * L;
  const list = ids('i', 6).map((id) => [id, ['iberiaShip']]);
  {
    const h = fight(list.slice(0, 3), { iberiaShip: bondOn(3, L) });
    const i0 = h.unit('i0_a'), e = h.enemies()[0];
    h.b.dealDamage(i0, e, { amount: 1, type: 'phys' });
    h.b.dealDamage(i0, e, { amount: 1, type: 'phys' }); // inside the 0.2 s gate: no second stack
    h.run(0.25);
    h.b.dealDamage(i0, e, { amount: 1, type: 'phys' });
    h.run(1);
    const ticks = tagged(h, 'bond:iberia:dot');
    assert.equal(ticks.length, 1, 'the first tick one second after the first stack');
    close(ticks[0].amount, 2 * k * i0.s.atk, 1e-6, 'two stacks');
    assert.equal(ticks[0].dmg.type, 'arts');
    for (let i = 0; i < 15; i++) { h.run(0.21); h.b.dealDamage(i0, e, { amount: 1, type: 'phys' }); }
    h.run(1);
    const last = tagged(h, 'bond:iberia:dot').at(-1);
    close(last.amount, 10 * k * i0.s.atk, 1e-6, 'at most 10 stacks');
    assert.ok(!e.findBuff('bond:iberia:slow'), 'no slow below 6');
    h.b.dealDamage(i0, e, { amount: 1, type: 'phys', tags: ['addition'] });
    assert.deepEqual(h.b.errors, []);
  }
  {
    // [enemy][dot]: a living member's tick skips the modifier events (no dodge), a gone one's is a NoSourceDamage of the ATK
    // its last tick had, which the enemy can dodge; none without a tick before
    const h = fight(list.slice(0, 3), { iberiaShip: bondOn(3, L) }, { enemies: [{ key: 'e_dummy', count: 2, interval: 0 }] });
    const i0 = h.unit('i0_a'), i1 = h.unit('i1_a'), [e, e2] = h.enemies();
    const dodge = h.b.addBuff(e, { key: 'test:dodge', mods: { dodgeArts: 1 } });
    let dodged = 0;
    h.b.on('dodge', (c) => { if (c.dmg.tags?.includes('bond:iberia:dot')) dodged++; });
    const ticks = (t) => tagged(h, 'bond:iberia:dot').filter((c) => c.target === t).length;
    h.b.dealDamage(i0, e2, { amount: 1, type: 'element', element: 'burn' });
    h.run(1.1);
    assert.equal(ticks(e2), 0, 'an element\'s 损伤 is no damage');
    h.b.dealDamage(i0, e, { amount: 1, type: 'elemental', element: 'burn' });   // 元素伤害 stacks it too
    h.run(1.1);
    assert.deepEqual([ticks(e), dodged], [1, 0], 'its source stands: no dodge');
    h.b.dealDamage(i1, e2, { amount: 1, type: 'phys' });
    for (const u of [i0, i1]) h.b.retreat(u, { reason: 'retreat' });
    h.run(1);
    assert.deepEqual([ticks(e), dodged], [1, 1], 'its source left: dodged');
    h.b.removeBuff(e, dodge);
    h.run(2);
    assert.ok(ticks(e) >= 2, 'its cached ATK');
    assert.equal(ticks(e2), 0, 'a source gone before the first tick left no ATK');
    assert.deepEqual(h.b.errors, []);
  }
  const h = fight(list, { iberiaShip: bondOn(6, L) }, { enemies: [{ key: 'e_dummy', count: 6, interval: 0 }] });
  const i0 = h.unit('i0_a'), e = h.enemies()[0];
  for (let i = 0; i < 30; i++) { h.b.dealDamage(i0, e, { amount: 1, type: 'phys' }); h.run(0.21); }
  const slow = e.findBuff('bond:iberia:slow');
  assert.ok(slow, 'slowed');
  close(e.s.moveMul ?? slow.mods.moveMul, 1 - 0.04 * 20, 1e-6, '−80 % at most');
  const tick = tagged(h, 'bond:iberia:dot').filter((c) => c.target === e).at(-1);
  close(tick.amount, 2 * 10 * k * i0.s.atk, 1e-6, '×2 at 6');
  const bounces = tagged(h, 'bond:iberia:bounce');
  assert.ok(bounces.length >= 2 && bounces.length <= 15, `≈ 20 % of 30 hits bounce: ${bounces.length}`);
  for (const b of bounces) { assert.ok(b.target !== e); close(b.amount, 3 * i0.s.atk, 1e-6); assert.ok(b.dmg.isSplash); }
  assert.deepEqual(h.b.errors, []);
});

test('规程 叙拉古 (裁度\'s direction since 2026-12-02): deployment ASPD; 6: 65 % of attacks give one random status for 1.5 + 0.003L s; two statuses → 1400 + 12L true around each second', () => {
  assert.equal(ACT3.bonds.siracusaShip.effectId, 'bondeffect_siracusa', 'the season\'s own direction is the default season\'s since the tables of 2026-12-02');
  assert.equal(bondEffectReplacements(ACT3.bands.band_siracusa).get('bondeffect_siracusa'), 'bondeffect_siracusa_2', '裁度 switches it to _2');
  const bb = effectBb('bondeffect_siracusa_2');
  const L = 100;
  const list = ids('s', 6).map((id) => [id, ['siracusaShip']]);
  const h = fight(list, { siracusaShip: bondOn(6, L) }, { enemies: [{ key: 'e_dummy', count: 4, interval: 0 }], bandId: 'band_siracusa' });
  const s0 = h.unit('s0_a'), e = h.enemies()[0];
  assert.ok(s0.findBuff('bond:siracusa'), 'the deployment buff');
  close(s0.s.aspd - 100, bb.base_attack_speed + bb.attack_speed_per_stack * L, 1e-6);
  for (let i = 0; i < 40; i++) { h.b.dealDamage(s0, e, { amount: 1, type: 'phys', isAttack: true }); h.run(0.21); }
  const st = h.hooksOf('statusApplied').filter((c) => c.source === s0);
  assert.ok(st.length >= 16 && st.length <= 36, `≈ ${bb.prob * 100} % of 40: ${st.length}`);
  const dur = bb.ab_buff_duration_base + bb.ab_buff_duration_per_stack * L;
  assert.ok(st.every((c) => ['stun', 'fear', 'attract', 'cold', 'freeze', 'palsy', 'groundbind'].includes(c.status)), st.map((c) => c.status).join());
  assert.ok(st.some((c) => Math.abs(c.duration - dur) < 1e-6));
  // two statuses at once → the true pulse on it and around it, sourceless
  const e2 = h.enemies()[1];
  h.b.applyStatus(e2, 'stun', { duration: 5 });
  h.b.applyStatus(e2, 'groundbind', { duration: 5 });
  assert.equal(abnormalCount(e2), 2);
  const n0 = tagged(h, 'bond:siracusa').filter((c) => c.target === e2).length;
  h.run(1.05);
  const pulses = tagged(h, 'bond:siracusa').filter((c) => c.target === e2).slice(n0);
  assert.ok(pulses.length >= 1);
  close(pulses[0].amount, bb.damage_value_base + bb.damage_value_per_stack * L, 1e-6);
  assert.ok(pulses[0].dmg.sourceless && pulses[0].dmg.type === 'true');
  assert.deepEqual(h.b.errors, []);
});

test('规程 卡西米尔 6: for 30 s after the deployment or a skill, a member\'s non-附加 damage adds 55 % ATK true (65 % before 2026-12-02); not after', () => {
  const list = ids('k', 6).map((id) => [id, ['kazimierzShip']]);
  const h = fight(list, { kazimierzShip: bondOn(6, 0) });
  const k0 = h.unit('k0_a'), e = h.enemies()[0];
  h.b.dealDamage(k0, e, { amount: 1, type: 'phys' });
  const x = tagged(h, 'bond:kazimierz');
  assert.equal(x.length, 1);
  assert.equal(bbOf('kazimierzShip').ex_atk_scale_base, 0.55);
  close(x[0].amount, 0.55 * k0.s.atk, 1e-6);
  assert.equal(x[0].dmg.type, 'true');
  h.b.dealDamage(k0, e, { amount: 1, type: 'phys', tags: ['addition'] });
  assert.equal(tagged(h, 'bond:kazimierz').length, 1, 'not on an 附加 damage (its own included)');
  h.run(30.1);
  h.b.dealDamage(k0, e, { amount: 1, type: 'phys' });
  assert.equal(tagged(h, 'bond:kazimierz').length, 1, 'over after 30 s');
  h.b.emit('skillSucceed', { unit: k0, skill: k0.skill, reason: 'test' });
  h.b.dealDamage(k0, e, { amount: 1, type: 'phys' });
  assert.equal(tagged(h, 'bond:kazimierz').length, 2, 'a skill opens it again');
  // the field's deployments: 6 × 20 % ≤ 50 % at 0 layers
  close(k0.s.atk, 1000 * 1.5, 1e-6);
  assert.deepEqual(h.b.errors, []);
});

// ---- 卡西米尔 6: the 整备区 switch ([switch] AutoChessMarkSwitchWithHand RIGHT · ORIGINAL · MELEE)

/** Six 卡西米尔 members on the board (k0 a ranged one) and a 整备区 of `hand` ([[chessId, slot, bonds, extra?]]). */
function switchFight(hand, { count = 6, layers = 0 } = {}) {
  const board = ids('k', 6).map((id, i) => [id, ['kazimierzShip'], i === 0 ? { profession: 'SNIPER' } : undefined]);
  const benched = hand.map(([id, , bonds, extra]) => [id, bonds, extra]);
  return fight([...board, ...benched], { kazimierzShip: bondOn(count, layers) }, {
    units: board.map(([id], i) => ({ chessId: id, row: 10, col: 3 + i })),
    reserve: hand.map(([id, slot]) => ({ chessId: id, slot })),
  });
}

test('规程 卡西米尔 6: a ground member knocked out leaves and the rightmost 卡西米尔 ground operator of the 整备区 comes in on its tile', () => {
  const h = switchFight([
    ['h1_a', 1, ['kazimierzShip']],
    ['h7_a', 7, ['kazimierzShip']],
    ['h8_a', 8, ['kazimierzShip'], { profession: 'CASTER' }], // ranged: never the one
    ['h9_a', 9, ['sargonShip']],                               // no 卡西米尔
  ]);
  const b = h.b;
  const reserve = b.allyUnits.filter((u) => u.reserve);
  assert.deepEqual(reserve.map((u) => u.defId), ['h7_a', 'h1_a'], 'the candidates, rightmost first');
  assert.ok(reserve.every((u) => !u.alive && !u.deployed && u.deploySeq === 0), 'off the field at the start');
  const k1 = h.unit('k1_a');
  const [r, c] = [k1.tileR, k1.tileC];
  const atk0 = k1.s.atk;
  b.kill(k1);
  const h7 = reserve[0];
  assert.ok(k1.removed && !b.isDown(k1), '离场: no body, no redeploy');
  assert.ok(h7.alive && h7.deployed, 'h7 fielded');
  assert.deepEqual([h7.tileR, h7.tileC, h7.homeR, h7.homeC], [r, c, r, c], 'on the tile k1 lay on');
  assert.equal(h7.dir, k1.dir);
  assert.ok(h.hooksOf('deploy').some((x) => x.unit === h7 && x.initial === false), 'a deployment (the 卡西米尔 count sees it)');
  close(h7.s.atk, atk0, 1e-6, 'the field\'s deployments raise its ATK too:');
  // a fielded candidate is a member: [ex_damage] from its deployment, and its own switch
  const e = h.enemies()[0];
  b.dealDamage(h7, e, { amount: 1, type: 'phys' });
  assert.equal(tagged(h, 'bond:kazimierz').filter((x) => x.source === h7).length, 1, '[ex_damage] on the fielded one');
  b.kill(h7);
  const h1 = reserve[1];
  assert.ok(h1.alive && h1.tileR === r && h1.tileC === c, 'the next candidate takes the tile again');
  // no candidate left: a knock-out lies down as usual; a ranged member never switches
  const k2 = h.unit('k2_a');
  b.kill(k2);
  assert.ok(!k2.removed && b.isDown(k2), 'no candidate: knocked out as usual');
  b.kill(h1);
  assert.ok(b.isDown(h1));
  assert.equal(b.players[0].bonds.kazimierzShip.count, 6, 'the bond state is the battle\'s input');
  assert.deepEqual(b.errors, []);
});

test('规程 卡西米尔 6: the member switched out off its tile gives its board home to the one fielded', () => {
  // [추정·CN] docs/rules/sim.md 「울피아누스 S3의 【이동】은 반드시 일어난다」 다른 말의 처음 칸: the switch's position
  // bookkeeping is CN-only; the EN in-battle switch node rewrites each piece's board position to its new tile
  const h = switchFight([['h7_a', 7, ['kazimierzShip']]]);
  const b = h.b;
  const k1 = h.unit('k1_a'), k2 = h.unit('k2_a');
  const [hr, hc] = [k1.homeR, k1.homeC];
  h.step();
  assert.ok(b.relocate(k1, hr - 1, hc), 'k1 stands off its home');
  assert.ok(b.isReservedTile(hr, hc, null, k2), 'its home is refused to another card while k1 is on the field');
  b.kill(k1);
  const h7 = b.allyUnits.find((u) => u.reserve);
  assert.ok(k1.removed && h7.alive, 'switched');
  assert.deepEqual([h7.homeR, h7.homeC], [hr, hc], 'h7 came in on the tile k1 lay on: its board position, wherever it fell');
  assert.ok(b.relocate(h7, hr - 1, hc + 1), 'h7 stands off the tile it came in on');
  assert.ok(b.isReservedTile(hr, hc, null, k2), 'that tile is h7\'s home now: refused to another card');
  assert.ok(!b.isReservedTile(hr, hc, null, h7), '... not to its own');
  assert.deepEqual(b.errors, []);
});

test('规程 卡西米尔 6: no switch for a ranged member, a retreat, at 5 members, or for the default season\'s 卡西米尔', () => {
  {
    const h = switchFight([['h7_a', 7, ['kazimierzShip']]]);
    const [k0] = [h.unit('k0_a')];
    h.b.kill(k0);
    assert.ok(h.b.isDown(k0), 'a ranged member lies down');
    const k1 = h.unit('k1_a');
    h.b.retreat(k1);
    assert.ok(!k1.removed, 'a retreat is no knock-out');
    const h7 = h.b.allyUnits.find((u) => u.reserve);
    assert.ok(!h7.deployed, 'still in the 整备区');
    h.run(5);
    const res = h.b.result();
    assert.ok(!res.perPlayer.p1.unitsEnd.some((u) => u.defId === 'h7_a'), 'an unfielded candidate is no unit of the result');
    assert.ok(!res.perPlayer.p1.unitStats.some((u) => u.defId === 'h7_a'));
    assert.deepEqual(h.b.errors, []);
  }
  {
    const h = switchFight([['h7_a', 7, ['kazimierzShip']]], { count: 5 });
    assert.equal(h.b.allyUnits.filter((u) => u.reserve).length, 0, 'no candidates below 6');
    const k1 = h.unit('k1_a');
    h.b.kill(k1);
    assert.ok(h.b.isDown(k1));
  }
  {
    // the default season's 卡西米尔 (act2 template) has no switch
    const board = ids('k', 6).map((id) => [id, ['kazimierzShip']]);
    const chess = Object.fromEntries([...board, ['h7_a', ['kazimierzShip']]].map(([id, b]) => [id, op(id, b)]));
    const data = new DataSource({ chess: { ...chess }, enemies: { e_dummy: dummy } }, getDefaultSource());
    const h = makeBattle({ data, bonds: { kazimierzShip: bondOn(6, 0) }, enemies: [{ key: 'e_dummy', count: 1, interval: 0 }], autoFinish: false,
      units: board.map(([id], i) => ({ chessId: id, row: 10, col: 3 + i })), reserve: [{ chessId: 'h7_a', slot: 7 }] });
    h.step(2);
    assert.equal(h.b.allyUnits.filter((u) => u.reserve).length, 0);
    assert.deepEqual(h.b.errors, []);
  }
});

test('规程 卡西米尔 6 (real match): the 整备区\'s 卡西米尔 ground operators travel in the battle input and one takes a knocked-out member\'s tile', () => {
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 5, data: ACT3_ON_BASE_FIELD, season: 'act3autochess' }).start();
  h.toPrep(3, { band: 'band_amiya' });
  const m = h.m, ps = h.ps('p_0');
  clearPieces(ps);
  ps.level = Math.max(ps.level, 6);
  const pool = Object.values(ACT3.chess).filter((c) => c.visible && !c.isGolden && c.bonds.includes('kazimierzShip'));
  const ground = pool.filter((c) => c.position === 'MELEE');
  const onBoard = [...ground.slice(0, 1), ...pool.filter((c) => c !== ground[0]).slice(0, 5)];
  const benched = ground.filter((c) => !onBoard.includes(c)).slice(0, 2);
  assert.equal(benched.length, 2, 'two ground 卡西米尔 operators for the 整备区');
  const used = new Set();
  for (const c of onBoard) {
    const piece = ps.acquireChess(c.chessId, { source: 'buy' });
    const [row, col] = legalTileFor(m, ps, c.chessId, used);
    used.add(`${row},${col}`);
    assert.equal(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row, col }, dir: 'RIGHT' }).ok, true, c.chessId);
  }
  const slots = [];
  for (const c of benched) {
    const piece = ps.acquireChess(c.chessId, { source: 'buy' });
    slots.push([ps.hand.indexOf(piece), c.chessId]);
  }
  // two more in the hand that never travel: a ranged 卡西米尔 operator and another bond's ground operator
  const ranged = pool.find((c) => c.position !== 'MELEE');
  const other = Object.values(ACT3.chess).find((c) => c.visible && !c.isGolden && c.position === 'MELEE' && !c.bonds.includes('kazimierzShip') && !c.bonds.includes('maniShip'));
  for (const c of [ranged, other]) ps.acquireChess(c.chessId, { source: 'buy' });
  ps.recompute();
  assert.ok(ps.bonds.kazimierzShip.count >= 6, `卡西米尔 ${ps.bonds.kazimierzShip.count}`);
  const input = ps.battleInput();
  // (a new piece takes the rightmost free slot: board.js freeSlot, index 9 the rightmost)
  assert.deepEqual(input.reserve.map((u) => [u.slot, u.chessId]), [...slots].sort((a, x) => a[0] - x[0]), 'the hand\'s 卡西米尔 ground operators with their slots');
  assert.ok(input.reserve.every((u) => Number.isInteger(u.skillIndex)), 'with their loadout');
  const battles = [];
  const newBattle = m.newBattle.bind(m);
  m.newBattle = (opts, o) => {
    const b = newBattle(opts, o);
    if (o?.preview) return b;
    battles.push(b);
    // knock out the ground member once the deployment is done
    b.after(3, () => { const k = b.allyUnits.find((u) => u.ownerId === 'p_0' && u.defId === onBoard[0].chessId && u.alive); if (k) { b._kzTile = [k.tileR, k.tileC]; b.kill(k); } });
    return b;
  };
  h.drive(() => m.round === 4 || h.ended != null);
  const b = battles.find((x) => x.players.some((p) => p.playerId === 'p_0'));
  assert.ok(b, 'the round\'s battle');
  const reserve = b.allyUnits.filter((u) => u.reserve);
  const right = [...slots].sort((a, x) => x[0] - a[0]).map(([, id]) => id);
  assert.deepEqual(reserve.map((u) => u.defId), right, 'the candidates, rightmost first');
  assert.ok(b._kzTile, 'the member was knocked out');
  assert.ok(reserve[0].deploySeq > 0 && reserve[0].homeR === b._kzTile[0] && reserve[0].homeC === b._kzTile[1], 'the rightmost one came in on its tile');
  assert.ok(b.result().perPlayer.p_0.unitsEnd.some((u) => u.uid === reserve[0].uid), 'and is a unit of the result');
  assert.equal(b.errorCount, 0);
  assert.equal(m.errorCount, 0);
  m.dispose?.();
});

// ---- 洛洛's 维多利亚 _2 / 歌蕾蒂娅's 阿戈尔 _2 (the strategies switch the bond to its other direction)

const HAMMER = 'chess_item_1_01_e_a'; // 维式重锤: ATK +15 %

test('洛洛\'s 维多利亚 6 (_2): a member\'s skill lends its equipment to the 3×3 for 30 + 0.1L s; a cast while it runs only refills the time; its knock-out ends it', () => {
  const vic = ids('v', 6);
  const list = [...vic.map((id) => [id, ['victoriaShip']]), ['t0_a', ['sargonShip']], ['t1_a', ['sargonShip']], ['t2_a', ['sargonShip']]];
  const units = [
    ...vic.map((id, i) => ({ chessId: id, row: 10, col: 3 + 2 * i, ...(i < 2 ? { items: [HAMMER] } : {}) })),
    { chessId: 't0_a', row: 11, col: 4 }, // beside v0 (10, 3) diagonally
    { chessId: 't1_a', row: 12, col: 3 }, // two rows away: outside the 3×3
  ];
  const h = fight(list, { victoriaShip: bondOn(6, 50) }, { bandId: 'band_victoria', units });
  const b = h.b;
  const [v0, v1, t0, t1] = [h.unit('v0_a'), h.unit('v1_a'), h.unit('t0_a'), h.unit('t1_a')];
  close(t0.s.atk, 1000, 1e-6, 'before the cast:');
  b.emit('skillSucceed', { unit: v0 });
  close(t0.s.atk, 1150, 1e-6, 'the hammer lent:');
  close(t1.s.atk, 1000, 1e-6, 'outside the 3×3:');
  assert.deepEqual(itemGrants(b, t0).map((g) => [g.id, g.lent]), [[HAMMER, true]]);
  assert.ok(!itemGrants(b, h.unit('v1_a')).some((g) => g.lent), 'v1 (two tiles away) gets nothing');
  // EXTEND: 20 s on, a second cast refills 35 s; an operator that came near meanwhile is not reached
  h.run(20);
  b.emit('skillSucceed', { unit: v0 });
  h.run(34);
  close(t0.s.atk, 1150, 1e-6, 'refilled at 20 s, still lent at 54 s:');
  h.run(1.2);
  close(t0.s.atk, 1000, 1e-6, 'over 35 s after the second cast:');
  // the lender's knock-out takes the loan back at once; a member without equipment lends nothing
  b.emit('skillSucceed', { unit: v0 });
  close(t0.s.atk, 1150);
  b.kill(v0);
  close(t0.s.atk, 1000, 1e-6, 'its knock-out ends the loan:');
  b.emit('skillSucceed', { unit: h.unit('v2_a') });
  assert.ok(!b.allyUnits.some((u) => itemGrants(b, u).some((g) => g.lent)), 'no equipment, no loan');
  // the damage scale of both directions: equipped members only
  assert.ok(v1.buffs.some((x) => x.key === 'bond:victoria'));
  assert.ok(!h.unit('v2_a').buffs.some((x) => x.key === 'bond:victoria'));
  assert.ok(!v1.buffs.some((x) => x.key === 'bond:victoria:atk'), 'no equipment ATK: that is the season\'s 6');
  assert.deepEqual(b.errors, []);
});

test('维多利亚 6: without 洛洛 the season\'s equipment ATK and no loan; 洛洛 at 5 members lends nothing', () => {
  const vic = ids('v', 6);
  const list = [...vic.map((id) => [id, ['victoriaShip']]), ['t0_a', ['sargonShip']]];
  const units = [...vic.map((id, i) => ({ chessId: id, row: 10, col: 3 + 2 * i, items: [HAMMER] })), { chessId: 't0_a', row: 11, col: 4 }];
  const own = fight(list, { victoriaShip: bondOn(6, 50) }, { units });
  own.b.emit('skillSucceed', { unit: own.unit('v0_a') });
  close(own.unit('t0_a').s.atk, 1000, 1e-6, 'the season\'s direction lends nothing:');
  assert.ok(own.unit('v0_a').buffs.some((x) => x.key === 'bond:victoria:atk'), 'its equipment ATK');
  const five = fight(list, { victoriaShip: bondOn(5, 50) }, { bandId: 'band_victoria', units });
  five.b.emit('skillSucceed', { unit: five.unit('v0_a') });
  close(five.unit('t0_a').s.atk, 1000, 1e-6, '5 members:');
});

/** Six 阿戈尔 members (e0 a ranged one) spaced so only e1 devours (f0 in front of it), and a 整备区 of `hand`. */
function egirFight(hand, { count = 6, bandId = 'band_egir' } = {}) {
  const board = ids('e', 6).map((id, i) => [id, ['egirShip'], i === 0 ? { profession: 'SNIPER' } : undefined]);
  const benched = hand.map(([id, , bonds, extra]) => [id, bonds, extra]);
  const tiles = [[10, 3], [10, 5], [10, 8], [12, 3], [12, 5], [12, 8]];
  return fight([...board, ['f0_a', ['sargonShip']], ...benched], { egirShip: bondOn(count, 0) }, {
    bandId,
    units: [...board.map(([id], i) => ({ chessId: id, row: tiles[i][0], col: tiles[i][1], dir: 'RIGHT' })), { chessId: 'f0_a', row: 10, col: 6, dir: 'RIGHT' }],
    reserve: hand.map(([id, slot]) => ({ chessId: id, slot })),
  });
}

test('歌蕾蒂娅\'s 阿戈尔 6 (_2): a member\'s first knock-out calls the 整备区\'s rightmost 阿戈尔 of its deploy class onto its tile, with its devour gains; at most 3', () => {
  const h = egirFight([
    ['h1_a', 1, ['egirShip']],
    ['h7_a', 7, ['egirShip']],
    ['h8_a', 8, ['egirShip'], { profession: 'CASTER' }],
    ['h9_a', 9, ['sargonShip']], // no 阿戈尔
  ]);
  const b = h.b;
  const reserve = b.allyUnits.filter((u) => u.reserve);
  assert.deepEqual(reserve.map((u) => u.defId), ['h8_a', 'h7_a', 'h1_a'], 'every 阿戈尔 of the 整备区, any class, rightmost first');
  const e1 = h.unit('e1_a');
  close(e1.s.atk, 2000, 1e-6, 'e1 devoured f0 (base ATK 1000, 最终加算):');
  assert.equal(e1.s.blockCnt, 4);
  const [r, c] = [e1.tileR, e1.tileC];
  b.kill(e1);
  const h7 = h.unit('h7_a');
  assert.ok(e1.removed && !b.isDown(e1), 'the member leaves: no body');
  assert.ok(h7.alive && h7.deployed && h7.tileR === r && h7.tileC === c && h7.dir === e1.dir, 'h7 (melee, as e1) on its tile; h8 is ranged');
  close(h7.s.atk, 2000, 1e-6, 'with e1\'s devour gains:');
  assert.equal(h7.s.blockCnt, 4);
  b.kill(h.unit('e0_a'));
  const h8 = h.unit('h8_a');
  assert.ok(h8.alive && h8.deployed, 'the ranged member calls the ranged one');
  b.kill(h7);
  const h1 = h.unit('h1_a');
  assert.ok(h1.alive && h1.deployed && h1.tileR === r && h1.tileC === c, 'a newcomer\'s own first knock-out calls again');
  close(h1.s.atk, 2000, 1e-6, 'the gains passed on again:');
  const e2 = h.unit('e2_a');
  b.kill(e2);
  assert.ok(!e2.removed && b.isDown(e2), 'at most 3: knocked out as usual');
  assert.equal(b.players[0].bonds.egirShip.count, 6, 'the bond state is the battle\'s input');
  assert.deepEqual(b.errors, []);
});

test('阿戈尔 6 (_2): the devour\'s knock-outs call at once, in knock-out order (the official client; by the board scan 2026-11-12 – 2026-11-13)', () => {
  // m1 (12,3) marks first (left, then top) and knocks b (12,4) out; m2 (10,3) then knocks a (10,4) out. One melee
  // candidate: it comes for b, the first knocked out — the board scan (bottom first) gave it to a
  const low = { stats: { maxHp: 3000 } };
  const list = [['m1_a', ['egirShip']], ['m2_a', ['egirShip']], ['a_a', ['egirShip'], low], ['b_a', ['egirShip'], low],
    ['s1_a', ['egirShip']], ['s2_a', ['egirShip']], ['h7_a', ['egirShip']]];
  const at = { m1_a: [12, 3], b_a: [12, 4], m2_a: [10, 3], a_a: [10, 4], s1_a: [12, 7], s2_a: [10, 8] };
  const h = fight(list, { egirShip: bondOn(6, 0) }, {
    bandId: 'band_egir',
    units: Object.entries(at).map(([chessId, [row, col]]) => ({ chessId, row, col, dir: 'RIGHT' })),
    reserve: [{ chessId: 'h7_a', slot: 7 }],
  });
  const [a, b, h7] = ['a_a', 'b_a', 'h7_a'].map((id) => h.unit(id));
  assert.deepEqual(h.hooksOf('death').filter((c) => c.reason === 'killed').map((c) => c.unit.defId), ['b_a', 'a_a'], 'b first');
  assert.ok(h7.alive && h7.tileR === 12 && h7.tileC === 4, 'the candidate on b\'s tile');
  assert.ok(b.removed && !a.removed && h.b.isDown(a), 'a lies down');
  assert.deepEqual(h.b.errors, []);
});

test('阿戈尔 6 (_2): no candidate of the class or a retreat calls nobody; no candidates at 5 members or without 歌蕾蒂娅 (the season\'s revive)', () => {
  {
    const h = egirFight([['h1_a', 1, ['egirShip']], ['h2_a', 2, ['egirShip']]]);
    const e3 = h.unit('e3_a');
    // a first knock-out with no fitting candidate spends it: the ranged e0 finds none
    h.b.kill(h.unit('e0_a'));
    assert.ok(h.b.isDown(h.unit('e0_a')), 'no ranged candidate: lies down');
    h.b.retreat(e3);
    assert.ok(!e3.removed && !h.unit('h2_a').deployed, 'a retreat is no knock-out');
    assert.deepEqual(h.b.errors, []);
  }
  {
    const h = egirFight([['h7_a', 7, ['egirShip']]], { count: 5 });
    assert.equal(h.b.allyUnits.filter((u) => u.reserve).length, 0, 'no candidates below 6');
  }
  {
    const h = egirFight([['h7_a', 7, ['egirShip']]], { bandId: null });
    assert.equal(h.b.allyUnits.filter((u) => u.reserve).length, 0, 'the season\'s direction calls nobody');
    const e1 = h.unit('e1_a');
    h.b.kill(e1);
    assert.ok(e1.alive && !e1.removed, 'its 6: the free revive in place');
    assert.deepEqual(h.b.errors, []);
  }
});

test('歌蕾蒂娅\'s 阿戈尔 6 (real match): the 整备区\'s 阿戈尔 of any class travel in the battle input, not without her', () => {
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 5, data: ACT3_ON_BASE_FIELD, season: 'act3autochess' }).start();
  h.toPrep(3, { band: 'band_egir' });
  const m = h.m, ps = h.ps('p_0');
  assert.equal(ps.bandId, 'band_egir');
  clearPieces(ps);
  ps.level = Math.max(ps.level, 6);
  const pool = Object.values(ACT3.chess).filter((c) => c.visible && !c.isGolden && c.bonds.includes('egirShip'));
  const onBoard = pool.slice(0, 6);
  const melee = pool.filter((c) => !onBoard.includes(c) && c.position === 'MELEE');
  const ranged = pool.filter((c) => !onBoard.includes(c) && c.position !== 'MELEE');
  assert.ok(melee.length && ranged.length, '阿戈尔 of both classes for the 整备区');
  const used = new Set();
  for (const c of onBoard) {
    const piece = ps.acquireChess(c.chessId, { source: 'buy' });
    const [row, col] = legalTileFor(m, ps, c.chessId, used);
    used.add(`${row},${col}`);
    assert.equal(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row, col }, dir: 'RIGHT' }).ok, true, c.chessId);
  }
  const slots = [];
  for (const c of [melee[0], ranged[0]]) {
    const piece = ps.acquireChess(c.chessId, { source: 'buy' });
    slots.push([ps.hand.indexOf(piece), c.chessId]);
  }
  const other = Object.values(ACT3.chess).find((c) => c.visible && !c.isGolden && !c.bonds.includes('egirShip') && !c.bonds.includes('maniShip'));
  ps.acquireChess(other.chessId, { source: 'buy' });
  ps.recompute();
  assert.ok(ps.bonds.egirShip.count >= 6, `阿戈尔 ${ps.bonds.egirShip.count}`);
  assert.deepEqual(ps.battleInput().reserve.map((u) => [u.slot, u.chessId]), [...slots].sort((a, x) => a[0] - x[0]), 'both 阿戈尔, not the other piece');
  ps.bandId = 'band_amiya';
  assert.deepEqual(ps.battleInput().reserve ?? [], [], 'another strategy: the season\'s 阿戈尔 asks for no 整备区 operators');
  m.dispose?.();
});

test('规程 奥术: each non-附加 damage adds ATK × (0.2 + 0.004L) arts; 3: an enemy loses 1 RES a hit, down to −(30 + 0.05L)', () => {
  const bb = bbOf('arcaneShip');
  const L = 100;
  const res = enemyRec({ key: 'e_res', hp: 1e9, speed: 0, def: 0, res: 100 });
  const h = fight(ids('a', 3).map((id) => [id, ['arcaneShip']]), { arcaneShip: bondOn(3, L, [2, 3]) }, { enemies: [{ key: 'e_res' }], defs: { enemies: { e_res: res } } });
  const a0 = h.unit('a0_a'), e = h.enemies()[0];
  h.b.dealDamage(a0, e, { amount: 1, type: 'phys' });
  const x = tagged(h, 'bond:arcane');
  assert.equal(x.length, 1);
  assert.equal(x[0].dmg.type, 'arts');
  const floor = bb.magic_res_max_base + bb.magic_res_max_per_stack * L;
  for (let i = 0; i < 60; i++) h.b.dealDamage(a0, e, { amount: 1, type: 'phys', tags: ['addition'] });
  h.step();
  close(e.s.res, 100 + floor, 1e-6, `RES floor ${floor}`);
  assert.equal(tagged(h, 'bond:arcane').length, 1, 'no rider on 附加 damage');
  assert.deepEqual(h.b.errors, []);
});

test('规程 奥术 at 3: the RES cut and what cancels a hit — the enemy\'s own passive comes before it, a later barrier or evasion and the 限伤 after', () => {
  const at3 = (key, kind = undefined) => {
    const h = fight(ids('a', 3).map((id) => [id, ['arcaneShip']]), { arcaneShip: bondOn(3, 0, [2, 3]) }, { enemies: [{ key }], ...(kind ? { kind } : {}) });
    const e = h.enemies()[0], cut = () => -(e.findBuff('bond:arcane:res')?.mods.resFlat ?? 0);
    const hit = (amount = 1, type = 'arts') => { const n = cut(); h.b.dealDamage(h.unit('a0_a'), e, { amount, type, tags: ['addition'] }); return cut() - n; };
    return { h, e, hit };
  };
  {
    const { h, e, hit } = at3('enemy_1007_slime');
    assert.equal(hit(), 1, 'a landed hit');
    h.b.addBuff(e, { key: 'test:shield', shield: 1e6 });
    assert.equal(hit(), 1, 'a shield it gained later takes it whole');
    abOf(h.b, e).hitShield = 1;   // 假想敌：再生's aura
    assert.equal(hit(), 1, 'a hit shield an aura gave it');
    assert.equal(e.mem.ab.hitShield, 0);
    h.b.addBuff(e, { key: 'test:evade', mods: { dodgePhys: 1, dodgeArts: 1 } });
    assert.equal(hit(), 0, 'its own evasion');
    h.b.addBuff(e, { key: 'test:evade2', mods: { dodgePhys: 1 }, data: { later: true } });
    assert.equal(hit(), 0, 'a later evasion of the other damage type');
    assert.equal(hit(1, 'phys'), 1, 'a later evasion');
    h.b.addBuff(e, { key: 'test:inv', flags: { invulnerable: true } });
    assert.equal(hit(), 0, '无敌: cancelled before its buffs');
    assert.deepEqual(h.b.errors, []);
  }
  {
    const { e, hit } = at3('enemy_1249_lysdb_2');
    assert.ok(e.mem.ab.bornShield > 0);
    assert.equal(hit(), 0, 'its talent\'s own block');
    assert.equal(hit(), 1, 'spent');
  }
  { const { hit } = at3('enemy_1509_mousek'); assert.equal(hit(), 0, 'the barrier it is born with'); }
  { const { hit } = at3('enemy_1511_mdrock'); assert.equal(hit(), 1, 'the barrier its passive creates at the first tick'); }
  {
    const { h, e, hit } = at3('enemy_9020_actrpc');
    for (let i = 0; !e.findBuff('boss:springShield') && i < 5; i++) h.step();
    let n = 0;
    while (e.findBuff('boss:springShield') && n < 100) { assert.equal(hit(), 0, 'its first shield'); n++; }
    assert.ok(n > 0);
    for (let i = 0; !e.findBuff('boss:springShield') && i < 30 * 120; i++) h.step();
    assert.equal(hit(), 1, 'the shield it regenerated');
    assert.deepEqual(h.b.errors, []);
  }
  {
    const { h, e, hit } = at3('e_dummy', 'boss');
    e.isBoss = true;
    const hp = e.hp;
    assert.equal(hit(1e6, 'true'), 1, 'a hit the 限伤 cancels');
    assert.equal(e.hp, hp);
    assert.deepEqual(h.b.errors, []);
  }
});

test('规程 伊比利亚: the hits its target cancels, and whose damage it is — a later barrier or evasion and the 限伤 stack the dot; a 无来源 one only with its original source; a fallen member nothing', () => {
  const at = (key, kind = undefined) => {
    const h = fight(ids('i', 3).map((id) => [id, ['iberiaShip']]), { iberiaShip: bondOn(3, 0) }, { enemies: [{ key }], ...(kind ? { kind } : {}) });
    const e = h.enemies()[0], u = h.unit('i0_a');
    // did this hit stack it: the [enemy_cd] and the stacks are the store's
    const st = battleStore(h.b, 'bond:iberia');
    const stacks = () => st.dots.get(`${e.id}|${u.id}`)?.stacks ?? 0;
    const hit = (o = {}) => { const n = stacks(); st.cd.clear(); h.b.dealDamage(u, e, { amount: 1, type: 'arts', ...o }); return stacks() - n; };
    return { h, e, u, hit };
  };
  {
    const { h, e, u, hit } = at('enemy_1007_slime');
    assert.equal(hit(), 1, 'a landed hit');
    h.b.addBuff(e, { key: 'test:shield', shield: 1e6 });
    assert.equal(hit(), 1, 'a shield it gained later takes it whole');
    abOf(h.b, e).hitShield = 1;
    assert.equal(hit(), 1, 'a hit shield an aura gave it');
    h.b.addBuff(e, { key: 'test:evade', mods: { dodgePhys: 1, dodgeArts: 1 } });
    assert.equal(hit(), 0, 'its own evasion');
    h.b.addBuff(e, { key: 'test:evade2', mods: { dodgeArts: 1 }, data: { later: true } });
    assert.equal(hit(), 1, 'a later evasion');
    const inv = h.b.addBuff(e, { key: 'test:inv', flags: { invulnerable: true } });
    assert.equal(hit(), 0, '无敌: cancelled before its buffs');
    h.b.removeBuff(e, inv);
    assert.equal(hit({ sourceless: true, canDodge: false }), 0, '无来源');
    assert.equal(hit({ sourceless: true, canDodge: false, originalSource: true }), 1, '无来源 that keeps its original source');
    h.b.retreat(u, { reason: 'retreat' });
    assert.equal(hit({ canDodge: false }), 0, 'its member gone');
    assert.deepEqual(h.b.errors, []);
  }
  { const { hit } = at('enemy_1249_lysdb_2'); assert.equal(hit(), 0, 'its talent\'s own block'); assert.equal(hit(), 1, 'spent'); }
  {
    const { h, e, hit } = at('e_dummy', 'boss');
    e.isBoss = true;
    assert.equal(hit({ amount: 1e6, type: 'true' }), 1, 'a hit the 限伤 cancels');
    assert.deepEqual(h.b.errors, []);
  }
});

test('规程 奥术 at 3: the rider of a hit meets the RES the hit left', () => {
  const res = enemyRec({ key: 'e_res', hp: 1e9, speed: 0, def: 0, res: 50 });
  const h = fight(ids('a', 3).map((id) => [id, ['arcaneShip']]), { arcaneShip: bondOn(3, 0, [2, 3]) }, { enemies: [{ key: 'e_res' }], defs: { enemies: { e_res: res } } });
  const a0 = h.unit('a0_a');
  h.b.dealDamage(a0, h.enemies()[0], { amount: 1, type: 'phys' });
  close(tagged(h, 'bond:arcane')[0].amount, a0.s.atk * bbOf('arcaneShip').atk_base * (1 - 0.49), 1e-6);
});

test('规程 奥术 3: the 隐匿 of enemies in a member\'s attack range is off (not at 2, not out of range)', () => {
  const run = (n, inRange = true) => {
    const h = fight(ids('a', n).map((id) => [id, ['arcaneShip']]), { arcaneShip: bondOn(n, 0, [2, 3]) }, { enemies: [] });
    const a0 = h.unit('a0_a');
    const key = inRange ? [...a0.rangeKeys][0] : 0;
    const e = h.spawn('e_dummy', { pos: [Math.floor(key / COLS), key % COLS] });
    h.b.applyStatus(e, 'stealth', { duration: 30 });
    h.run(0.5);
    assert.deepEqual(h.b.errors, []);
    return !!e.s.flags.reveal;
  };
  assert.equal(run(3), true, '3 members: revealed');
  assert.equal(run(2), false, '2 members: still hidden');
  assert.equal(run(3, false), false, 'out of every range: still hidden');
});

test('规程 聚合: allies in a member\'s range regenerate ATK × (0.16 + 0.0012L) HP a second; 3: 庇护 0.15 + 0.0008L', () => {
  const bb = bbOf('docShip');
  const L = 50;
  const list = [['d0_a', ['docShip'], { rangeGrid: [[0, 0], [0, 1]] }], ['d1_a', ['docShip']], ['d2_a', ['docShip']], ['x_a', ['preciShip']]];
  const h = fight(list, { docShip: bondOn(3, L, [2, 3]) }, { units: [{ chessId: 'd0_a', row: 10, col: 3 }, { chessId: 'x_a', row: 10, col: 4 }, { chessId: 'd1_a', row: 12, col: 8 }, { chessId: 'd2_a', row: 12, col: 10 }] });
  const x = h.unit('x_a');
  const d0 = h.unit('d0_a');
  h.b.dealDamage(null, x, { amount: 5000, type: 'true', sourceless: true });
  const hp0 = x.hp;
  h.run(1);
  close(x.hp - hp0, d0.s.atk * (bb.heal_base + bb.heal_per_stack * L), 2, 'one second of regeneration');
  close(x.findBuff('protect')?.data?.value ?? 0, bb.damage_res_base + bb.damage_res_per_stack * L, 1e-6, '庇护');
  assert.deepEqual(h.b.errors, []);
});

test('规程 聚合: a walking ally and a 孤立 ally of the range regenerate too (aura validator without advanced options — docs/rules/diy.md 「걷는 아군은 직업 마스크에 걸린다」)', () => {
  const list = [['d0_a', ['docShip'], { rangeGrid: [[0, 0], [0, 1]] }], ['d1_a', ['docShip']], ['d2_a', ['docShip']], ['x_a', ['preciShip']]];
  const h = fight(list, { docShip: bondOn(3, 50, [2, 3]) }, { units: [{ chessId: 'd0_a', row: 10, col: 3 }, { chessId: 'x_a', row: 10, col: 4 }, { chessId: 'd1_a', row: 12, col: 8 }, { chessId: 'd2_a', row: 12, col: 10 }] });
  const x = h.unit('x_a');
  h.b.addBuff(x, { key: 'test:isolated', duration: 99, flags: { isolated: true } });
  const w = spawnWalker(h.b, h.b.players[0].playerId, 'e_dummy', 10, 4);
  assert.ok(w && w.walks, 'the walker');
  h.run(1);
  assert.ok(x.s.flags.isolated && x.findBuff('bond:doc:regen'), 'the 孤立 ally regenerates');
  assert.ok(w.findBuff('bond:doc:regen'), 'the walking ally regenerates');
  assert.deepEqual(h.b.errors, []);
});

test('规程 聚合: a summon of entity category TRAP_OR_ITEM in the range gets nothing — the category check comes before the advanced options (docs/rules/sim.md 「치료 금지와 孤立」 고무 불릿)', () => {
  const list = [['d0_a', ['docShip'], { rangeGrid: [[0, 0], [0, 1], [0, 2]] }], ['d1_a', ['docShip']], ['d2_a', ['docShip']], ['x_a', ['preciShip']]];
  const h = fight(list, { docShip: bondOn(3, 50, [2, 3]) }, { units: [{ chessId: 'd0_a', row: 10, col: 3 }, { chessId: 'x_a', row: 10, col: 4 }, { chessId: 'd1_a', row: 12, col: 8 }, { chessId: 'd2_a', row: 12, col: 10 }] });
  const d0 = h.unit('d0_a'), x = h.unit('x_a');
  // '타자기' (酒神's summon): category 2 in its data, no 禁疗 / 孤立 of its own
  const t = h.b.spawnToken(d0, 'token_10054_phatm2_encdool', 10, 5, { anySource: true });
  assert.ok(t && t.alive && t.s.flags.trapCategory === true && !t.s.flags.isolated, `'타자기' holds trapCategory from its data`);
  assert.ok(d0.rangeKeySet.has(t.tileR * COLS + t.tileC), 'it stands in the member\'s range');
  h.run(1);
  assert.ok(x.findBuff('bond:doc:regen'), 'the operator of the range regenerates');
  assert.equal(t.findBuff('bond:doc:regen'), null, `'타자기' does not: the aura's validator takes category 1 DEFAULT (Battle.allySelectable)`);
  assert.equal(t.findBuff('protect'), null, `nor 庇护`);
  assert.deepEqual(h.b.errors, []);
});

test('规程 聚合: the aura covers the member\'s own range grown by its 攻击距离 — a skill blackboard\'s extend too — never a running skill\'s range or extra tiles (docs/rules/diy.md 「걷는 아군은 직업 마스크에 걸린다」 늘지 않는 범위 상자)', () => {
  const run = (skill, setup) => {
    const list = [['d0_a', ['docShip'], { rangeGrid: [[0, 0], [0, 1]], skill: { durationType: 'NONE', duration: 30, ...skill } }], ['d1_a', ['docShip']], ['d2_a', ['docShip']], ['x_a', ['preciShip']]];
    const h = fight(list, { docShip: bondOn(3, 50, [2, 3]) }, { units: [{ chessId: 'd0_a', row: 10, col: 3 }, { chessId: 'x_a', row: 10, col: 5 }, { chessId: 'd1_a', row: 12, col: 8 }, { chessId: 'd2_a', row: 12, col: 10 }] });
    const d0 = h.unit('d0_a'), x = h.unit('x_a');
    setup(h, d0, x);
    h.run(0.5);
    assert.deepEqual(h.b.errors, []);
    return { on: !!x.findBuff('bond:doc:regen'), seen: d0.rangeKeySet.has(x.tileR * COLS + x.tileC) };
  };
  const cast = (h, d0) => { d0.skill.gainSp(99); d0.skill.activate(); assert.ok(d0.skill.active, 'the skill runs'); };
  assert.deepEqual(run({}, () => {}), { on: false, seen: false }, 'two tiles ahead: out of the range');
  assert.deepEqual(run({ rangeGrid: [[0, 0], [0, 1], [0, 2]] }, cast), { on: false, seen: true }, 'a running skill\'s range is not the aura\'s');
  assert.deepEqual(run({}, (h, d0, x) => h.b.setExtraRange(d0, [x.tileR * COLS + x.tileC])), { on: false, seen: true }, 'nor a kit\'s extra tiles');
  assert.deepEqual(run({ bb: { ability_range_forward_extend: 1 } }, cast), { on: true, seen: true }, 'the skill\'s 攻击距离 +1 (an attribute) grows it');
  assert.deepEqual(run({}, (h, d0) => h.b.addBuff(d0, { key: 'test:ext', duration: 99, mods: { rangeExtend: 1 } })), { on: true, seen: true }, 'a 攻击距离 buff grows it');
});

test('规程 维多利亚 / 阿戈尔: the same templates with the season\'s numbers (equipment ATK 0.4 + 0.4; 阿戈尔\'s revive at 6)', () => {
  const vb = coreBb('victoriaShip', undefined, { data: { all: ACT3 } });
  assert.equal(vb.atk_normal_equip, 0.4);
  assert.equal(vb.atk_golden_equip, 0.4);
  const eb = coreBb('egirShip', undefined, { data: { all: ACT3 } });
  assert.equal(eb.power_bond_char_cnt, 6);
});

test('规程 临时层数 (real match): the battle\'s 乌萨斯 temp layers lapse at the settle; 乌啾 turns 1 per 乌萨斯 on the board, 折桠 2, into fixed ones', () => {
  const TRAITS = { chess_char_3_03_a: 3, chess_char_1_01_a: 2 };
  for (const trait of [null, 'chess_char_3_03_a', 'chess_char_1_01_a']) {
    const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 5, data: ACT3_ON_BASE_FIELD, season: 'act3autochess' }).start();
    h.toPrep(3, { band: 'band_amiya' });
    const m = h.m, ps = h.ps('p_0');
    clearPieces(ps);
    const ursus = Object.values(ACT3.chess).filter((c) => c.visible && !c.isGolden && c.bonds.includes('ursusShip') && !TRAITS[c.chessId]);
    const lineup = [trait ?? ursus[2].chessId, ursus[0].chessId, ursus[1].chessId];
    const used = new Set();
    for (const id of lineup) {
      const piece = ps.acquireChess(id, { source: 'buy' });
      const [row, col] = legalTileFor(m, ps, id, used);
      used.add(`${row},${col}`);
      assert.equal(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row, col }, dir: 'RIGHT' }).ok, true);
    }
    ps.recompute();
    assert.ok(ps.bonds.ursusShip.active, '乌萨斯 active');
    const before = ps.layers.ursusShip || 0;
    // the battle's result, as a finished combat leaves it (Match._finishCombat), then the settle
    m.phase = PHASE.COMBAT;
    m.lastResults.set('p_0', { killed: 0, total: 0, leaked: [], perfect: true, layerGains: { ursusShip: 1 }, tempLayerGains: { ursusShip: 10 }, coins: 0, damageDealt: 0, unitsEnd: [], unitStats: [] });
    m.settle(null, null);
    const want = before + 1 + (trait ? TRAITS[trait] : 0);
    assert.equal(ps.layers.ursusShip, want, `${trait ?? 'no trait'}: 1 fixed + the converted ones; the other temp layers lapse`);
    assert.equal(ps.tempLayers, null);
    assert.equal(m.errorCount, 0);
    m.dispose?.();
  }
});

test('规程 谢拉格: every 100 layers pay one 谢拉格不融冰 while the bond is active (bond_layer_added_reward_equip, the 维多利亚 payout)', () => {
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 5, data: ACT3_ON_BASE_FIELD, season: 'act3autochess' }).start();
  h.toPrep(3, { band: 'band_amiya' });
  const m = h.m, ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.temp.fill(null); ps.recompute();
  const ice = ACT3.choices.pools.pool_equip_kjeragbond2.items[0];
  assert.equal(ACT3.items[ice].name, '谢拉格不融冰');
  const ices = () => [...ps.hand, ...ps.temp].filter((p) => p && p.kind === 'item' && p.id.replace(/_[ab]$/, '') === ice.replace(/_a$/, ''))
    .reduce((n, p) => n + (/_b$/.test(p.id) ? 2 : 1), 0);
  ps.addLayers('kjeragShip', 120);
  assert.equal(ices(), 0, 'inactive: none');
  const used = new Set();
  for (const c of Object.values(ACT3.chess).filter((c) => c.visible && !c.isGolden && c.bonds.includes('kjeragShip')).slice(0, 3)) {
    const piece = ps.acquireChess(c.chessId, { source: 'buy' });
    const [row, col] = legalTileFor(m, ps, c.chessId, used);
    used.add(`${row},${col}`);
    assert.equal(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row, col }, dir: 'RIGHT' }).ok, true);
  }
  assert.ok(ps.bonds.kjeragShip.active);
  m.dispatch(ps, 'onPrepStart', { round: m.round });
  assert.equal(ices(), 1, 'the milestone of 100, once active');
  ps.addLayers('kjeragShip', 70);
  assert.equal(ices(), 1);
  ps.addLayers('kjeragShip', 10); // 200
  assert.equal(ices(), 2);
  assert.equal(ps.counters['bond:kjerag:reward'], 2);
  assert.equal(m.errorCount, 0);
  m.dispose?.();
});

/** A solo 规程 match at PREP R3 with an empty board and `n` visible `bondId` operators placed (the bond active). */
function prepWithBond(bondId, n, seed = 5) {
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed, data: ACT3_ON_BASE_FIELD, season: 'act3autochess' }).start();
  h.toPrep(3, { band: 'band_amiya' });
  const m = h.m, ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.temp.fill(null); ps.recompute();
  const used = new Set();
  for (const c of Object.values(ACT3.chess).filter((c) => c.visible && !c.isGolden && c.bonds.includes(bondId)).slice(0, n)) {
    const piece = ps.acquireChess(c.chessId, { source: 'buy' });
    const [row, col] = legalTileFor(m, ps, c.chessId, used);
    used.add(`${row},${col}`);
    assert.equal(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row, col }, dir: 'RIGHT' }).ok, true);
  }
  return { h, m, ps };
}

test('规程 远见: the first 80 layers take 1 off the 远见 operators\' price, the first 150 one more — still 远见 only (bond_goods_disc_tier2)', () => {
  const { m, ps } = prepWithBond('visiShip', 2);
  assert.ok(ps.bonds.visiShip.active);
  const pick = (pred) => Object.values(ACT3.chess).find((c) => c.visible && !c.isGolden && pred(c) && m.gd.chessPrice(c.chessId) >= 3).chessId;
  const visi = pick((c) => c.bonds.includes('visiShip')), other = pick((c) => !c.bonds.includes('visiShip'));
  const price = (id) => ps.priceOf({ kind: 'chess', id, basePrice: m.gd.chessPrice(id) });
  const base = [price(visi), price(other)];
  ps.addLayers('visiShip', 79);
  assert.deepEqual([price(visi), price(other)], base, '79 layers: none');
  ps.addLayers('visiShip', 1);
  assert.deepEqual([price(visi), price(other)], [base[0] - 1, base[1]], '80: −1 for 远见');
  ps.addLayers('visiShip', 70);
  assert.deepEqual([price(visi), price(other)], [base[0] - 2, base[1]], '150: −2 for 远见, the others as they were');
  assert.equal(ps.counters['bondaddon:visi:tier2'], 2);
  assert.equal(m.errorCount, 0);
  m.dispose?.();
});

test('规程 奇迹: from the first 100 layers every shop roll draws its rightmost operator card at the 调度中心\'s level, the others as usual (bond_layer_shop_same_tier)', () => {
  const opTiers = (m, ps) => ps.shop.slots.filter((s) => s && s.kind === 'chess' && !s.sold).map((s) => m.gd.tierOf(s.id));
  const run = (layers) => {
    const { m, ps } = prepWithBond('miraShip', 2, 7);
    assert.ok(ps.bonds.miraShip.active);
    ps.shop.level = 5;
    ps.addLayers('miraShip', layers);
    let rightmost = 0, elsewhere = 0;
    for (let i = 0; i < 40; i++) {
      ps.funds = 99;
      assert.equal(ps.refresh().ok, true);
      const t = opTiers(m, ps);
      if (t[t.length - 1] === 5) rightmost++;
      if (t.slice(0, -1).includes(5)) elsewhere++;
    }
    assert.equal(m.errorCount, 0);
    m.dispose?.();
    return { rightmost, elsewhere };
  };
  assert.ok(run(99).rightmost < 40, 'below 100 layers the rightmost card is any tier');
  const on = run(100);
  assert.equal(on.rightmost, 40, 'from 100 layers the rightmost card is always tier 5');
  assert.ok(on.elsewhere > 0, 'the other cards are drawn as usual: tier 5 shows there too at times');

  // the round start's roll: the rightmost card drawn anew; a frozen shop keeps its cards
  const { h, m, ps } = prepWithBond('miraShip', 2, 7);
  ps.shop.level = 5;
  ps.addLayers('miraShip', 100);
  m.dispatch(ps, 'onPrepStart', { round: m.round });
  for (let r = 0; r < 6; r++) {
    ps.startRound(m.round);
    m.dispatch(ps, 'onRoundStart', { round: m.round, shopFresh: ps._shopFresh });
    const t = opTiers(m, ps);
    assert.equal(t[t.length - 1], 5, `round start ${r}: ${t}`);
  }
  ps.shop.frozen = true;
  for (const s of ps.shop.slots) if (s) s.frozen = true;
  ps.shop.slots[ps.shop.slots.length - 1] = { ...ps.shop.slots[ps.shop.slots.length - 1], id: Object.values(ACT3.chess).find((c) => c.visible && !c.isGolden && !c.isDiy && c.tier === 1).chessId };
  ps.startRound(m.round);
  m.dispatch(ps, 'onRoundStart', { round: m.round, shopFresh: ps._shopFresh });
  assert.equal(opTiers(m, ps).at(-1), 1, 'a frozen card stays');
  assert.equal(m.errorCount, 0);
  void h;
  m.dispose?.();
});

test('规程 奇迹 100 + 雅拉 人才锁定: the 指令\'s card one tier up is the rightmost, 奇迹\'s card of the 调度中心\'s level left of it; level 6: both tier 6', () => {
  for (const [level, want] of [[3, [3, 4]], [5, [5, 6]], [6, [6, 6]]]) {
    for (let k = 0; k < 8; k++) {
      const { m, ps } = prepWithBond('miraShip', 2, 7 + k);
      ps.addLayers('miraShip', 100);
      ps.shop.level = level;
      ps.bandId = 'band_support'; ps.funds = 30; ps.ready = false;
      assert.deepEqual(m.handle('p_0', { t: 'g.bandSkill' }), { ok: true });
      const t = ps.shop.slots.filter((s) => s && s.kind === 'chess' && !s.sold).map((s) => m.gd.tierOf(s.id));
      assert.deepEqual(t.slice(-2), want, `level ${level}, seed ${7 + k}: ${t}`);
      assert.equal(m.errorCount, 0);
      m.dispose?.();
    }
  }
});

test('规程 萨尔贡 6: a member\'s skill start lays 流沙 on the nearest ground tile of its range — 迟钝 (×2 in a casting member\'s range), 束缚 + arts every 5 s, 1 s arts while casting', () => {
  const pre = 'act3autochess_bond_eff_sargon_power[tile_buff]';
  const bb = Object.assign({}, ...ACT3.bonds.sargonShip.buffs.map((b) => b.bb));
  const L = 100;
  const run = (n) => {
    const h = fight(ids('s', n).map((id) => [id, ['sargonShip']]), { sargonShip: bondOn(n, L, [3, 6]) }, { enemies: [] });
    const s0 = h.unit('s0_a');
    h.b.emit('skillCast', { unit: s0, skill: null, reason: 'test' });
    const walk = [...s0.rangeKeys].filter((k) => h.b.grid.walkable(Math.floor(k / COLS), k % COLS));
    const k = walk.sort((a, b) => Math.hypot(Math.floor(a / COLS) - s0.tileR, (a % COLS) - s0.tileC) - Math.hypot(Math.floor(b / COLS) - s0.tileR, (b % COLS) - s0.tileC))[0];
    const e = h.spawn('e_dummy', { pos: [Math.floor(k / COLS), k % COLS] });
    h.step();
    return { h, s0, e, pid: h.b.players[0].playerId };
  };
  const slow = Math.min(bb[`${pre}[slow].slow_max`], bb[`${pre}[slow].slow_base`] + bb[`${pre}[slow].slow_per_stack`] * L);
  const { h, s0, e, pid } = run(6);
  const buff = () => e.findBuff(`bond:sargon:sand:${pid}`);
  close(buff()?.mods.moveMul, 1 - 2 * slow, 1e-9, '迟钝 ×2 while the member casts');
  h.run(1.05);
  const second = tagged(h, 'bond:sargon:sand');
  close(second.at(-1)?.amount, bb[`${pre}[mag_damage_2].magic_damage_base`] + bb[`${pre}[mag_damage_2].magic_damage_per_stack`] * L, 1e-6, '1 s arts while casting');
  h.b.emit('skillEnd', { unit: s0, skill: null, reason: 'test' });
  h.step();
  close(buff()?.mods.moveMul, 1 - slow, 1e-9, '迟钝 once the skill ends');
  const before = tagged(h, 'bond:sargon:sand').length;
  h.run(4);
  const hits = tagged(h, 'bond:sargon:sand').slice(before);
  assert.equal(hits.length, 1, 'no 1 s ticks after the skill; one 5 s hit');
  close(hits[0].amount, bb[`${pre}[mag_damage].magic_damage_base`] + bb[`${pre}[mag_damage].magic_damage_per_stack`] * L, 1e-6, '5 s arts');
  assert.equal(hits[0].dmg.type, 'arts');
  assert.ok(e.s.flags.bind, '束缚');
  // (2026-11-14) the client buffs that carry the effects ride the statuses (render/fxstatus.js HINT_FX): 迟钝 → common_slow_01
  // over the head, 束缚 → common_unmovable_01 at the feet
  const st = h.eventsOf('status').filter((x) => x[1] === e.id && x[3] === 1);
  assert.deepEqual(st.find((x) => x[2] === 'slow')?.[5], { fx: SAND_SLOW_FX }, '迟钝 names [tile_buff][slow_down][internal]');
  assert.deepEqual(st.find((x) => x[2] === 'bind')?.[5], { fx: SAND_BIND_FX }, '束缚 names [tile_buff][unmovable]');
  e.x += 3;
  h.run(0.4);
  assert.equal(buff(), null, 'off the 流沙: ends');
  assert.deepEqual(h.b.errors, []);
  const five = run(5);
  assert.equal(five.e.findBuff(`bond:sargon:sand:${five.pid}`), null, '5 members: no 流沙');
});

test('规程 莱塔尼亚: an enemy knocked down summons a walking “一个小节” on the nearest ground tile (ATK +(0.3 + 0.01L), 禁疗, −15 % max HP a second (10 % before 2026-12-02), ≤ 10); no 乐部 below 6', () => {
  const bb = Object.assign({}, ...ACT3.bonds.lethaniaShip.buffs.map((b) => b.bb));
  const L = 40;
  const h = fight(ids('l', 3).map((id) => [id, ['lethaniaShip']]), { lethaniaShip: bondOn(3, L) }, { enemies: [] });
  const walkers = () => h.b.allyUnits.filter((u) => u.walks && u.alive);
  const e = h.spawn('e_dummy', { pos: [9, 9] });
  e.x = 9.3;
  h.b.kill(e, null);
  assert.equal(walkers().length, 1, 'one summon as the enemy falls');
  const w = walkers()[0];
  assert.equal(w.defId, 'enemy_9025_aclts');
  assert.equal(w.kind, 'token');
  assert.equal(w.ownerId, h.b.players[0].playerId);
  assert.deepEqual([w.tileR, w.tileC], [9, 9], 'the tile it fell on');
  const rec = ACT3.enemies.enemy_9025_aclts;
  close(w.s.atk, rec.stats.atk * (1 + bb.atk_base + bb.atk_per_stack * L), 1e-6, 'ATK');
  close(w.s.maxHp, rec.stats.maxHp, 1e-6, 'HP');
  assert.ok(w.s.flags.noHeal, '禁疗');
  assert.equal(h.b._occ[w.tileR * COLS + w.tileC] === w, false, 'it holds no tile');
  const bleed = rec.talents.bb['Bleeding.hp_ratio'];
  assert.equal(bleed, 0.15);
  h.run(1.01);
  close(w.hp, rec.stats.maxHp * (1 - bleed), 1, `−${bleed * 100} % after 1 s`);
  // it walks to the nearest enemy and blocks it
  // (speed 0.7 × the move scale 0.5 tiles a second; the trace looks for a target once a second)
  const t = h.spawn('e_dummy', { pos: [9, 7] });
  const d0 = Math.abs(w.x - t.x);
  h.run(2.5);
  assert.ok(Math.abs(w.x - t.x) < d0 - 0.4, `walks toward the enemy: ${d0} → ${Math.abs(w.x - t.x)}`);
  assert.ok(w.moving, 'walking');
  h.run(2.5);
  assert.equal(t.blockedBy, w, 'blocks the enemy it reached');
  assert.ok(!w.moving, 'stands while it blocks');
  h.run(4.1);
  assert.equal(w.alive, false, 'its HP runs out in 1 ÷ 0.15 s');
  // the cap: 10 live summons for the player below 6
  for (let i = 0; i < 14; i++) { const x = h.spawn('e_dummy', { pos: [9 + (i % 2), 4 + (i % 8)] }); h.b.kill(x, null); }
  assert.equal(walkers().length, 10, 'at most 10');
  assert.ok(walkers().every((u) => u.defId === 'enemy_9025_aclts'), 'no 乐部 below 6');
  // a member's knock-out summons nothing below 6
  const n = walkers().length;
  h.b.kill(h.unit('l0_a'), null);
  assert.equal(walkers().length, n);
  assert.deepEqual(h.b.errors, []);
});

test('规程 莱塔尼亚 6: “一个乐部” at 0.3 + 0.001L (its aura: members ASPD +20 for each 乐部 — acltm[atk-spd] derived buffs; after 3 attacks its Sk1 cast shoots twice), up to 20 summons, a member knocked down summons too', () => {
  const bb = Object.assign({}, ...ACT3.bonds.lethaniaShip.buffs.map((b) => b.bb));
  const L = 200;
  // (its −15 % max HP a second taken away here: since 2026-12-02 a 乐部 falls before its Sk1 cast, which this test casts)
  const acltm = ACT3.enemies.enemy_9026_acltm;
  const lasting = { ...acltm, talents: { ...acltm.talents, bb: { ...acltm.talents.bb, 'Bleeding.hp_ratio': 0 } } };
  const h = fight(ids('l', 6).map((id) => [id, ['lethaniaShip']]), { lethaniaShip: bondOn(6, L) }, { enemies: [], seed: 7, defs: { enemies: { enemy_9026_acltm: lasting } } });
  const walkers = () => h.b.allyUnits.filter((u) => u.walks && u.alive);
  const l1 = h.unit('l1_a');
  const aspd0 = l1.s.aspd;
  for (let i = 0; i < 24; i++) { const x = h.spawn('e_dummy', { pos: [9, 4 + (i % 8)] }); h.b.kill(x, null); }
  assert.equal(walkers().length, 20, 'at most 20 at 6');
  const big = walkers().filter((u) => u.defId === 'enemy_9026_acltm').length;
  const p = Math.min(bb.big_prob_max, bb.big_prob_base + bb.big_prob_per_stack * L);
  assert.ok(big >= 3 && big <= 14, `≈ ${p * 20} of 20 are 乐部: ${big}`);
  close(l1.s.aspd, aspd0 + 20 * big, 1e-9, `members ASPD +20 for each of the ${big} 乐部 (docs/rules/sim.md 「규정 맹약」 라이타니엔)`);
  h.b.kill(walkers().find((u) => u.defId === 'enemy_9026_acltm'), null);
  close(l1.s.aspd, aspd0 + 20 * (big - 1), 1e-9, 'one 乐部 down: its +20 ends with it');
  // a member knocked down summons one too
  for (const u of walkers()) h.b.kill(u, null);
  close(h.unit('l1_a').s.aspd, aspd0, 1e-9, 'the aura ends with the last 乐部');
  h.b.kill(h.unit('l0_a'), null);
  assert.equal(walkers().length, 1, 'a member\'s knock-out summons');
  // a 乐部's Sk1: its 3 attacks fill the SP (INCREASE_WHEN_ATTACK, 3), the next attack slot casts the skill in place of the
  // attack — its clip Skill over 1.167 s (`_timeMode` 1), a projectile_enemy_acltm_sk shot at each OnAttack frame (0.533 /
  // 0.767 s), ATK × 1 each — and the main attack waits its whole interval from the cast's end (docs/rules/sim.md 「규정 맹약」)
  for (const u of walkers()) h.b.kill(u, null);
  let m = null;
  for (let i = 0; i < 60 && !m; i++) { const x = h.spawn('e_dummy', { pos: [9, 9] }); h.b.kill(x, null); m = walkers().find((u) => u.defId === 'enemy_9026_acltm') ?? null; for (const u of walkers()) if (u !== m) h.b.kill(u, null); }
  assert.ok(m, 'a 乐部');
  /** @type {{ kind: string, t: number, o: Record<string, unknown> }[]} */
  const fx = [];
  const fx0 = h.b.fx.bind(h.b);
  h.b.fx = (kind, o) => { const p = fx0(kind, o); if (o && o.id === m.id) fx.push({ kind, t: h.b.time, o: p ?? o }); return p; };
  const target = h.spawn('e_dummy', { pos: [9, 10] });
  const atk0 = m.stats.attacks;
  const hits = () => h.hooksOf('damaged').filter((c) => c.source === m && c.target === target && !(c.dmg?.tags || []).includes('hpLoss'));
  h.run(16);
  const cast = fx.filter((f) => f.kind === 'enemySkill');
  assert.equal(cast.length, 1, `one Sk1 cast: ${cast.map((f) => f.t)}`);
  const c0 = cast[0];
  assert.equal(c0.o.ability, 'Sk1');
  close(Number(c0.o.len), acltm.skillCast.sk1.dur, 1e-9, 'its clip over the cast\'s 1.167 s');
  assert.equal(c0.o.tgt, target.id, 'on the attack\'s target');
  assert.equal(m.stats.attacks - atk0, 4, 'three attacks before the cast, one after it: the cast is no attack');
  const plain = hits().filter((c) => !c.dmg.tags?.includes(SK1_TAG)), sk = hits().filter((c) => c.dmg.tags?.includes(SK1_TAG));
  assert.equal(sk.length, 2, `two Sk1 shots: ${sk.map((c) => c.t)}`);
  const shots = fx.filter((f) => f.kind === 'enemyShot').map((f) => f.t - c0.t);
  assert.deepEqual(fx.filter((f) => f.kind === 'enemyShot').map((f) => f.o.key), ['projectile_enemy_acltm_sk', 'projectile_enemy_acltm_sk']);
  assert.equal(shots.length, 2);
  close(shots[0], 0.533, 0.034, `the first shot at the clip's first OnAttack: ${shots}`);
  close(shots[1], 0.767, 0.034, `the second at its second: ${shots}`);
  for (const c of sk) close(c.amount, m.s.atk, 1e-6, 'ATK × 1');
  assert.ok(plain.slice(0, 3).every((c) => c.t < c0.t), 'three plain attacks before it');
  const after = plain.filter((c) => c.t > c0.t)[0];
  assert.ok(after, 'an attack after it');
  // (its shot flies 0.1 s; its swing's strike is Attack's 0.633 s in)
  close(after.t - c0.t, acltm.skillCast.sk1.dur + m.s.interval + 0.633 + 0.1, 0.1, `the next attack a whole interval after the cast: ${after.t - c0.t}`);
  assert.deepEqual(h.b.errors, []);
});

test('规程 莱塔尼亚 6: a stun cuts “一个乐部”\'s Sk1 cast — no shot after it, its clip stops, the main attack waits its interval from the cut', () => {
  const acltm = ACT3.enemies.enemy_9026_acltm;
  const lasting = { ...acltm, talents: { ...acltm.talents, bb: { ...acltm.talents.bb, 'Bleeding.hp_ratio': 0 } } };
  const h = fight(ids('l', 6).map((id) => [id, ['lethaniaShip']]), { lethaniaShip: bondOn(6, 200) }, { enemies: [], seed: 7, defs: { enemies: { enemy_9026_acltm: lasting } } });
  const walkers = () => h.b.allyUnits.filter((u) => u.walks && u.alive);
  let m = null;
  for (let i = 0; i < 60 && !m; i++) { const x = h.spawn('e_dummy', { pos: [9, 9] }); h.b.kill(x, null); m = walkers().find((u) => u.defId === 'enemy_9026_acltm') ?? null; for (const u of walkers()) if (u !== m) h.b.kill(u, null); }
  assert.ok(m, 'a 乐部');
  /** @type {{ kind: string, t: number }[]} */
  const fx = [];
  const fx0 = h.b.fx.bind(h.b);
  h.b.fx = (kind, o) => { const p = fx0(kind, o); if (o && o.id === m.id) fx.push({ kind, t: h.b.time }); return p; };
  h.spawn('e_dummy', { pos: [9, 10] });
  h.runUntil(() => fx.some((f) => f.kind === 'enemySkill'), 20);
  const c0 = h.b.time;
  h.run(0.6);   // (past the first shot at 0.533 s)
  h.b.applyStatus(m, 'stun', { duration: 0.5 });
  h.run(0.1);
  assert.ok(fx.some((f) => f.kind === 'enemySkillEnd' && f.t > c0), 'the cut stops its clip');
  const cut = h.b.time;
  h.run(1);
  assert.equal(fx.filter((f) => f.kind === 'enemyShot' && f.t > c0).length, 1, 'the second shot is cut');
  close(m.atkCd, m.s.interval - (h.b.time - cut), 0.1, 'the main attack restarts its interval at the cut');
  assert.deepEqual(h.b.errors, []);
});

test('规程 莱塔尼亚 6: “一个乐部” neither shoots nor walks to a flying enemy (its prefab\'s attack and trace selectors are WALK_ONLY — docs/rules/sim.md 「적 비행 유닛 공격 전수 조사」 우리 편 소환물)', () => {
  const fly = enemyRec({ key: 'e_fly_still', hp: 1e9, speed: 0, def: 0, res: 0, motion: 'FLY' });
  const ground = enemyRec({ key: 'e_ground_still', hp: 1e9, speed: 0, def: 0, res: 0 });
  const h = fight(ids('l', 6).map((id) => [id, ['lethaniaShip']]), { lethaniaShip: bondOn(6, 200) }, { enemies: [], seed: 7, defs: { enemies: { e_fly_still: fly, e_ground_still: ground } } });
  const walkers = () => h.b.allyUnits.filter((u) => u.walks && u.alive);
  let m = null;
  for (let i = 0; i < 60 && !m; i++) { const x = h.spawn('e_dummy', { pos: [9, 9] }); h.b.kill(x, null); m = walkers().find((u) => u.defId === 'enemy_9026_acltm') ?? null; for (const u of walkers()) if (u !== m) h.b.kill(u, null); }
  assert.ok(m, 'a 乐部');
  const f = h.spawn('e_fly_still', { pos: [9, 10] });
  assert.ok(f.isFlying, 'the flier flies');
  const x0 = m.x, y0 = m.y;
  h.run(4);
  const on = (t) => h.hooksOf('damaged').filter((c) => c.source === m && c.target === t && !(c.dmg?.tags || []).includes('hpLoss')).length;
  assert.equal(on(f), 0, 'no shot at the flier within its 2.4 range');
  assert.equal(m.mem.walk.target, null, 'the trace takes no flier');
  assert.ok(Math.abs(m.x - x0) + Math.abs(m.y - y0) < 1e-9, 'it stands');
  const g = h.spawn('e_ground_still', { pos: [9, 11] });
  h.run(4);
  assert.ok(on(g) >= 1, 'a ground enemy is shot');
  assert.equal(on(f), 0);
  assert.deepEqual(h.b.errors, []);
});

test('规程 莱塔尼亚 (real match): the round\'s knocked-down enemies bring the bond\'s walking summons onto the player\'s field', () => {
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  // the default season's field (ACT3_ON_BASE_FIELD) with the two summons' records of 规程's enemy table
  const summonRecs = { enemy_9025_aclts: ACT3.enemies.enemy_9025_aclts, enemy_9026_acltm: ACT3.enemies.enemy_9026_acltm };
  const data = { ...ACT3_ON_BASE_FIELD, enemies: { ...ACT3_ON_BASE_FIELD.enemies, ...summonRecs } };
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 5, data, season: 'act3autochess' }).start();
  h.toPrep(3, { band: 'band_amiya' });
  const m = h.m, ps = h.ps('p_0');
  clearPieces(ps);
  const pool = Object.values(ACT3.chess).filter((c) => c.visible && !c.isGolden && c.bonds.includes('lethaniaShip'));
  const used = new Set();
  for (const c of pool.slice(0, 3)) {
    const piece = ps.acquireChess(c.chessId, { source: 'buy' });
    const [row, col] = legalTileFor(m, ps, c.chessId, used);
    used.add(`${row},${col}`);
    assert.equal(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row, col }, dir: 'RIGHT' }).ok, true);
  }
  ps.recompute();
  assert.ok(ps.bonds.lethaniaShip.active, '莱塔尼亚 active');
  const battles = [];
  const newBattle = m.newBattle.bind(m);
  m.newBattle = (opts, o) => { const b = newBattle(opts, o); if (!o?.preview) battles.push(b); return b; };
  h.drive(() => m.round === 4 || h.ended != null);
  const b = battles.find((x) => x.players.some((p) => p.playerId === 'p_0'));
  assert.ok(b, 'the round\'s battle');
  const summons = b.allyUnits.filter((u) => u.walks);
  assert.ok(b.killed > 0, 'enemies knocked down');
  assert.ok(summons.length > 0, `walking summons: ${summons.length} for ${b.killed} knock-downs`);
  assert.ok(summons.every((u) => u.ownerId === 'p_0' && u.defId === 'enemy_9025_aclts'), '一个小节 of the player (3 members: no 乐部)');
  assert.equal(b.errorCount, 0);
  assert.equal(m.errorCount, 0);
  m.dispose?.();
});

// ---- 谢拉格 6: “不眠雪山” (bonds/giant.js) — 耶拉's direction (bondeffect_kjerag_2) since the tables of 2026-12-02: the
// season's own is the default season's wind, the strategy band_kjerag2 switches it to the giant

const GIANT = 'enemy_9024_acsgnt';
const kjeragOps = (n) => ids('k', n).map((id) => [id, ['kjeragShip'], { stats: { blockCnt: 0 } }]);
const still = enemyRec({ key: 'e_still', hp: 1e9, speed: 0, def: 0, res: 0 });
const stillFly = enemyRec({ key: 'e_still_fly', hp: 1e9, speed: 0, def: 0, res: 0, motion: 'FLY' });
const giantFight = (n, L, extra = {}) => fight(kjeragOps(n), { kjeragShip: bondOn(n, L) }, { enemies: [], defs: { enemies: { e_still: still, e_still_fly: stillFly } }, bandId: 'band_kjerag2', ...extra });
const giantOf = (h) => h.b.allyUnits.find((u) => u.walks && u.defId === GIANT) ?? null;
const skillCost = (rec, key) => rec.skills.find((x) => x.prefabKey === key).spCost;
const dealt2 = (h, src, t, t0) => h.hooksOf('damaged').filter((c) => c.source === src && c.target === t && c.t >= t0).map((c) => c.amount);
const dealt = (h, src, t) => h.hooksOf('damaged').filter((c) => c.source === src && c.target === t).map((c) => c.amount);

test('规程 谢拉格 6: “不眠雪山” comes at the battle start next to the last 谢拉格 operator — ATK / HP by ⌊L ÷ stackStep⌋ (1; 3 before 2026-12-02), 禁疗, no freeze; none at 5 or without 耶拉', () => {
  assert.equal(ACT3.bonds.kjeragShip.effectId, 'bondeffect_kjerag', 'the season\'s own direction is the default season\'s wind since 2026-12-02');
  assert.equal(bondEffectReplacements(ACT3.bands.band_kjerag2).get('bondeffect_kjerag'), 'bondeffect_kjerag_2', '耶拉 switches it to the giant');
  const rec = ACT3.enemies[GIANT], tal = rec.talents.bb;
  assert.deepEqual([tal['BondBuff.stackStep'], tal['BondBuff.base_atk'], tal['BondBuff.attack_per_stack'], tal['BondBuff.base_max_hp'], tal['BondBuff.max_hp_per_stack']], [1, 0.5, 0.01, 0, 0.02]);
  const L = 92, n = Math.floor(L / 1);
  const h = giantFight(6, L);
  const gs = h.b.allyUnits.filter((u) => u.walks);
  assert.equal(gs.length, 1, 'one giant');
  const g = gs[0];
  assert.equal(g.defId, GIANT);
  assert.equal(g.ownerId, h.b.players[0].playerId);
  const last = h.unit('k5_a');
  assert.deepEqual([g.tileR, g.tileC], [last.tileR, last.tileC], 'on the last operator\'s own (ground) tile');
  close(g.s.atk, rec.stats.atk * (1 + 0.5 + 0.01 * n), 1e-6, 'ATK');
  close(g.s.maxHp, rec.stats.maxHp * (1 + 0.02 * n), 1e-6, 'max HP');
  close(g.hp, g.s.maxHp, 1e-6, 'full HP');
  assert.equal(g.mode, 'Giant');
  assert.equal(g.form, 'Giant');
  assert.equal(g.s.blockCnt, 0, '覆雪苏醒 blocks nothing');
  assert.ok(g.s.flags.noHeal, '禁疗');
  assert.equal(h.b.applyStatus(g, 'freeze', { duration: 5, source: null }), false, 'frozen immune');
  assert.deepEqual(h.b.errors, []);
  const h5 = giantFight(5, L);
  assert.equal(giantOf(h5), null, 'none at 5');
  assert.deepEqual(h5.b.errors, []);
  const own = giantFight(6, L, { bandId: null });
  assert.equal(giantOf(own), null, 'the season\'s own direction brings no giant');
  assert.deepEqual(own.b.errors, []);
});

test('规程 谢拉格 6: 覆雪苏醒 shoots ground and air within 2.4; the shot hits every ground enemy within 1.1 of the one it reaches', () => {
  const h = giantFight(6, 0);
  const g = giantOf(h);
  // the giant on (10, 8): the target 2 tiles right; one ground enemy and one flier beside it, out of the giant's range
  const a = h.spawn('e_still', { pos: [10, 10] });
  const b = h.spawn('e_still', { pos: [10, 11] }); b.x = 10.9;
  const f = h.spawn('e_still_fly', { pos: [10, 11] }); f.x = 10.6;
  const c = h.spawn('e_still', { pos: [8, 10] });   // (kept on the lanes: it stands at row 8.5)
  h.run(3.5);
  const da = dealt(h, g, a);
  assert.ok(da.length >= 1, 'the target');
  assert.deepEqual(dealt(h, g, b), da, 'the ground enemy within 1.1 of it, the same damage');
  assert.deepEqual(dealt(h, g, f), [], 'not the flier beside it');
  assert.deepEqual(dealt(h, g, c), [], 'not one 1.5 away from it');
  // a flier is a target of its own
  const h2 = giantFight(6, 0);
  const g2 = giantOf(h2);
  const f2 = h2.spawn('e_still_fly', { pos: [9, 9] });
  h2.run(3.5);
  assert.ok(dealt(h2, g2, f2).length >= 1, 'air');
  assert.equal(g2.mode, 'Giant', 'a flier never makes it sit down');
  assert.deepEqual([...h.b.errors, ...h2.b.errors], []);
});

test('规程 谢拉格 6: 覆雪坐定 — a blockable ground enemy within 0.8 → 1 s → it stands and blocks 5 (3 before 2026-12-02), splashes ATK × 1 within 1.5, ×3.5 on a frozen enemy (the freeze ends); 5 s without attacking → 1 s → 覆雪苏醒', () => {
  const rec = ACT3.enemies[GIANT], tal = rec.talents.bb;
  assert.deepEqual([tal['BlockEnemy.block_cnt'], tal['BlockEnemy.attack@ability_range_radius'], tal['FrozenBreak.atk_scale'], tal['SwitchMode.interval']], [5, 1.5, 3.5, 5]);
  const h = giantFight(6, 0);
  const g = giantOf(h);
  g.mem.giant.sp = -100;   // (no 【神迹之声】 in this test: at 14 SP since 2026-12-02 it would come 4 s in)
  const x0 = g.x;
  const e = h.spawn('e_still', { pos: [10, 9] }); e.x = x0 + 0.6;
  const s = h.spawn('e_still', { pos: [10, 9] }); s.x = x0 + 1.8;   // 1.2 from e
  // the switch waits for a swing it is in, then plays A_Change (1 s)
  h.runUntil(() => g.mem.giant.cast === 'snowy', 3);
  const castAt = h.b.time;
  h.runUntil(() => g.mode === 'SnowyMountain', 2);
  close(h.b.time - castAt, 1, 0.05, 'A_Change');
  const t0 = h.b.time;
  const since = (t) => dealt2(h, g, t, t0);
  assert.equal(g.form, 'SnowyMountain');
  assert.equal(g.s.blockCnt, 5);
  h.run(0.2);
  assert.equal(e.blockedBy, g, 'blocks the enemy beside it');
  h.run(3);
  assert.equal(g.x, x0, 'stands');
  const de = since(e), ds = since(s);
  assert.ok(de.length >= 1, 'attacks the one it blocks');
  assert.deepEqual(ds, de, 'splash ATK × 1 within 1.5');
  // a frozen enemy takes ×3.5 and is no longer frozen
  const n = de.length;
  h.b.applyStatus(e, 'freeze', { duration: 20, source: null });
  assert.ok(e.s.flags.freeze);
  const values = [];
  h.b.on('takeDamage', (c) => { if (c.source === g && c.target === e) values.push(c.dmg.amount / g.s.atk); });
  h.runUntil(() => since(e).length > n, 5);
  const hit = since(e).at(-1), splash = since(s).at(-1);
  close(hit, splash * 3.5, 1e-6, '×3.5 on the frozen one');
  close(values[0], 3.5, 1e-6, 'its attack value (AtkScaleUp: docs/rules/sim.md 「공격 배율과 피해 배율」)');
  assert.ok(!e.s.flags.freeze, 'its freeze ends');
  // the view's signals: the switch's start (its change clip) and PowerAttack's cast
  const fx = (kind) => h.events.filter((x) => x[0] === 'fx' && x[1] === kind && x[4]?.id === g.id).map((x) => x[4]);
  assert.ok(fx('phase').some((x) => x.form === 'SnowyMountain'), 'phase → SnowyMountain');
  // a swing that starts on a frozen enemy within 1.1 is PowerAttack (that swing was begun before the freeze: not)
  assert.equal(fx('enemySkill').length, 0);
  h.b.applyStatus(e, 'freeze', { duration: 20, source: null });
  const m = since(e).length;
  h.runUntil(() => since(e).length > m, 5);
  assert.deepEqual(fx('enemySkill').map((x) => x.ability), ['PowerAttack'], 'PowerAttack on the frozen one');
  // it stands while it blocks nothing: the other one, 1.8 away, is attacked from where it is
  h.b.kill(e, null);
  h.run(4);   // (between its swings, every 3 s, a walker walks for a second)
  assert.equal(g.mode, 'SnowyMountain', 'attacking keeps it seated');
  assert.equal(g.x, x0, 'it does not walk to the one it attacks');
  // the enemies gone: 5 s after its last attack it switches back (B_Change, 1 s)
  const lastAt = Math.max(...h.hooksOf('damaged').filter((c) => c.source === g).map((c) => c.t));
  h.b.kill(s, null);
  h.runUntil(() => g.mode === 'Giant', 10);
  assert.ok(h.b.time - lastAt > 5.5 && h.b.time - lastAt < 6.8, `5 s + the 1 s clip after the last hit (${h.b.time - lastAt})`);
  assert.equal(g.s.blockCnt, 0);
  assert.deepEqual(h.b.errors, []);
});

test('规程 谢拉格 6: 【神迹之声】 at 14 SP (18 before 2026-12-02; 10 at the start, 1 a second) in 覆雪坐定 — every enemy within 1.5 诱导 to its tile while it stops attacking, until the cast ends or it falls', () => {
  const rec = ACT3.enemies[GIANT];
  assert.deepEqual([rec.sp.initSp, rec.sp.maxSp, skillCost(rec, 'Attract')], [10, 18, 14]);
  const h = giantFight(6, 0);
  const g = giantOf(h);
  const e = h.spawn('e_still', { pos: [10, 9] }); e.x = g.x + 0.6;
  const p = h.spawn('e_still', { pos: [9, 9] }); p.x = g.x + 0.6;   // 1.17 away: pulled
  h.runUntil(() => g.mem.giant.cast === 'attract', 12);
  assert.ok(h.b.time >= 4 - 1e-6 && h.b.time < 6, `4 s of SP after it came, then the end of a swing (${h.b.time})`);
  const pulled = h.hooksOf('statusApplied').filter((c) => c.status === 'attract' && c.source === g).map((c) => c.target);
  assert.ok(pulled.includes(p), '诱导');
  assert.ok(g.s.flags.disarm, 'stops attacking');
  const n = dealt(h, g, e).length;
  h.run(2);
  assert.equal(dealt(h, g, e).length, n, 'no attack while it casts');
  h.b.kill(g, null);
  assert.ok(!p.s.flags.attract, 'its fall ends the 诱导');
  assert.deepEqual(h.b.errors, []);
});

test('规程 谢拉格 6 (real match): six 谢拉格 operators of a 耶拉 holder bring “不眠雪山” onto the player\'s field as the battle starts', () => {
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  // the default season's field (ACT3_ON_BASE_FIELD) with the giant's record of 规程's enemy table
  const data = { ...ACT3_ON_BASE_FIELD, enemies: { ...ACT3_ON_BASE_FIELD.enemies, [GIANT]: ACT3.enemies[GIANT] } };
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 5, data, season: 'act3autochess' }).start();
  h.toPrep(3, { band: 'band_kjerag2' });
  const m = h.m, ps = h.ps('p_0');
  clearPieces(ps);
  ps.level = Math.max(ps.level, 6);
  const pool = Object.values(ACT3.chess).filter((c) => c.visible && !c.isGolden && c.bonds.includes('kjeragShip'));
  const used = new Set();
  for (const c of pool.slice(0, 6)) {
    const piece = ps.acquireChess(c.chessId, { source: 'buy' });
    const [row, col] = legalTileFor(m, ps, c.chessId, used);
    used.add(`${row},${col}`);
    assert.equal(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row, col }, dir: 'RIGHT' }).ok, true, c.chessId);
  }
  ps.recompute();
  assert.ok(ps.bonds.kjeragShip.count >= 6, `谢拉格 ${ps.bonds.kjeragShip.count}`);
  const battles = [];
  const newBattle = m.newBattle.bind(m);
  m.newBattle = (opts, o) => { const b = newBattle(opts, o); if (!o?.preview) battles.push(b); return b; };
  h.drive(() => m.round === 4 || h.ended != null);
  const b = battles.find((x) => x.players.some((p) => p.playerId === 'p_0'));
  assert.ok(b, 'the round\'s battle');
  const giants = b.allyUnits.filter((u) => u.walks && u.defId === GIANT);
  assert.equal(giants.length, 1);
  assert.equal(giants[0].ownerId, 'p_0');
  assert.equal(b.errorCount, 0);
  assert.equal(m.errorCount, 0);
  m.dispose?.();
});

test('规程 炎 / 卡西米尔 / 叙拉古 6, 奥术: 元素伤害 sets them off, an element\'s 损伤 and a hit a shield took whole do not (ON_AFTER_OUTPUT_DAMAGE, no `_filterDamageType` — docs/rules/sim.md 「규정 맹약」)', () => {
  const sira = { bandId: 'band_siracusa' };
  for (const [bond, count, tag, extra] of [['yanShip', 6, 'bond:yan'], ['kazimierzShip', 6, 'bond:kazimierz'], ['arcaneShip', 3, 'bond:arcane'], ['siracusaShip', 6, null, sira]]) {
    const h = fight(ids('m', count).map((id) => [id, [bond]]), { [bond]: bondOn(count, 50, bond === 'arcaneShip' ? [2, 3] : undefined) }, extra);
    const u = h.unit('m0_a'), e = h.enemies()[0];
    h.b.rng = Object.assign(() => 0, h.b.rng, { chance: () => true });
    const n = () => (tag ? tagged(h, tag) : h.hooksOf('statusApplied').filter((c) => c.source === u)).length;
    const deal = (dmg) => { const was = n(); h.run(0.25); h.b.dealDamage(u, e, { amount: 1, isAttack: true, ...dmg }); return n() - was; };
    assert.equal(deal({ type: 'elemental', element: 'burn' }), 1, `${bond}: 元素伤害`);
    assert.equal(deal({ type: 'element', element: 'burn' }), 0, `${bond}: 损伤`);
    const shield = h.b.addBuff(e, { key: 'test:shield', shield: 1e6 });
    assert.equal(deal({ type: 'phys' }), 0, `${bond}: a shield took it whole`);
    h.b.removeBuff(e, shield);
    assert.equal(deal({ type: 'phys' }), 1, `${bond}: 物理`);
    assert.deepEqual(h.b.errors, []);
  }
});
