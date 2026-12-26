// test/content/attack_multiplier.test.js — a 'hit' handler scales `dmg.amount` for an attack multiplier (the client's
// ON_CALCULATE_DAMAGE AtkScaleUp) and `dmg.mul` for a damage multiplier (DamageScale and the like, after DEF / RES); what hands
// the attack value on reads `amount` (docs/rules/sim.md 「공격 배율과 피해 배율」).
// Run: node --test test/content/attack_multiplier.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, chessRec, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { absorbArts } from '../../server/sim/content/enemies/helpers.js';

const RULE = 'docs/rules/sim.md 「공격 배율과 피해 배율」';

/** An operator that never attacks on its own and a probe enemy; the probe's damage recorded. */
function field(items = []) {
  const h = makeBattle({
    autoFinish: false,
    defs: {
      chess: { op: chessRec({ id: 'op', stats: { maxHp: 10000, atk: 500 }, skill: null }) },
      enemies: { probe: enemyRec({ key: 'probe', hp: 1e7, def: 0, res: 0, atk: 0, speed: 0 }) },
    },
    units: [{ uid: 'op', chessId: 'op', row: 10, col: 3, items }],
  });
  h.step();
  const b = h.b, u = h.unit('op'), e = h.spawn('probe', { pos: [10, 7] }), got = [];
  u.atkCd = 999;
  b.on('damaged', (c) => { if (c.target === e) got.push(c); });
  return { h, b, u, e, got };
}

test('the attack value handed on is the one after every attack multiplier of the calculation, without the damage multipliers', () => {
  const { b, u, e, got } = field(['chess_item_5_09_e_a', 'chess_item_6_01_e_a']);   // 天马之枪 with 天马之盔: 30 %
  b.on('hit', (c) => { if (c.source === u) c.dmg.amount *= 2; });
  b.on('hit', (c) => { if (c.source === u) c.dmg.amount += 100; }, { priority: -50 });   // (as 逻各斯's addition)
  b.on('hit', (c) => { if (c.source === u) c.dmg.mul *= 3; });
  assert.equal(b.dealDamage(u, e, { amount: 1000, type: 'arts' }), 2100 * 3);
  assert.equal(got.find((c) => c.dmg.tags.includes('item:pegasus'))?.amount, 2100 * 0.3, RULE);
  checkInvariants(b);
});

test('an arts barrier cuts the damage, not its attack value', () => {
  const { b, u, e } = field();
  let left = 300;
  const seen = [];
  b.on('hit', (c) => { left -= absorbArts(c, left); }, { priority: -500 });
  b.on('takeDamage', (c) => { seen.push(c.dmg.amount); });
  b.addBuff(e, { key: 'test:res', persist: true, mods: { resFlat: 50 } });
  assert.ok(Math.abs(b.dealDamage(u, e, { amount: 1000, type: 'arts' }) - 200) < 1e-9);
  assert.deepEqual([left, seen], [0, [1000]], RULE);
});

test('red numbers: an attack multiplier of the calculation is not in the expected damage, the multiplier of the hit itself is', () => {
  const flag = (mult, amount = 1000) => {
    const { h, b, u, e } = field();
    if (mult) b.on('hit', (c) => { c.dmg.amount *= mult; });
    b.dealDamage(u, e, { amount, type: 'phys' });
    return h.eventsOf('dmg').at(-1)[4];
  };
  assert.deepEqual([flag(1.6), flag(1.4), flag(0, 3000)], [1, 0, 0]);
});

/** A kit of the season's data that never attacks on its own, and a probe enemy with DEF; `hit` deals it one damage. */
function kit(chessId, { rng = null, dist = 2, unit = {}, chess = undefined } = {}) {
  const h = makeBattle({
    autoFinish: false, timeLimit: 60,
    defs: { enemies: { probe: enemyRec({ key: 'probe', hp: 1e8, def: 300, res: 0, atk: 0, speed: 0 }) }, ...(chess ? { chess } : null) },
    units: [{ uid: 'op', chessId, row: 10, col: 3, ...unit }],
  });
  h.step();
  const b = h.b, u = h.unit('op'), e = h.spawn('probe', { pos: [10, 3 + dist] }), handed = [];
  u.atkCd = 999;
  u.atkSearchAt = 999;
  e.s.massLevel = 0;
  if (rng) b.rng.chance = rng;
  b.on('takeDamage', (c) => { if (c.target === e) handed.push(c.dmg.amount); });
  const hit = (o = {}) => { handed.length = 0; return b.dealDamage(u, e, { amount: 1000, type: 'phys', ...o }); };
  return { h, b, u, e, handed, hit };
}
const near = (a, x, msg) => assert.ok(Math.abs(a - x) < 1e-6 * Math.max(1, x), `${msg}: ${a} ≈ ${x} (${RULE})`);

test('kits: an attack multiplier of the calculation is before DEF and in the attack value handed on (瑕光 T2, 歌蕾蒂娅 T2, 百炼嘉维尔 CEN-X, 风笛 T1)', () => {
  const cases = [
    ['chess_char_3_12_a', (k) => { k.b.applyStatus(k.e, 'sleep', { duration: 30, source: k.u }); }, (u) => u.def.talents[1].bb.atk_scale, { ignoreSleep: true }],
    ['chess_char_4_12_a', () => {}, (u) => u.def.talents[1].bb.atk_scale, {}],
    ['chess_char_4_23_b', (k) => { k.e.blockedBy = k.u; }, (u) => u.def.traitBb.atk_scale, {}],
    ['chess_char_4_07_a', () => {}, (u) => u.def.talents[0].bb.atk_scale, {}, () => true],
  ];
  for (const [id, prepare, scaleOf, opts, rng] of cases) {
    const k = kit(id, { rng });
    prepare(k);
    const sc = scaleOf(k.u);
    assert.ok(sc > 1, id);
    // an attack, and a damage of the unit that is none (an added damage of an item): the graphs filter neither
    for (const isAttack of [true, false]) {
      near(k.hit({ ...opts, isAttack }), 1000 * sc - 300, `${id} isAttack ${isAttack}`);
      near(k.handed[0], 1000 * sc, `${id} handed on`);
    }
    k.hit({ ...opts, noCalc: true });
    near(k.handed[0], 1000, `${id}: not a damage calculated without the source's event`);
    k.e.blockedBy = null;
    checkInvariants(k.b);
  }
});

test('歌蕾蒂娅 T2: the S3 tornado too, not the module\'s drag damage', () => {
  const k = kit('chess_char_4_12_b');
  k.hit({ type: 'arts', isSkill: true, tags: ['skill', 'tornado'] });
  near(k.handed[0], 1000 * k.u.def.talents[1].bb.atk_scale, 'tornado');
  k.hit({ type: 'arts', isSkill: true, tags: ['drag'] });
  near(k.handed[0], 1000, 'drag');
});

test('风笛 T1: a boosted added damage splashes her own attack\'s value, not its own', () => {
  const k = kit('chess_char_4_07_a', { rng: () => true, dist: 1 }), other = k.h.spawn('probe', { pos: [10, 4] }), got = [];
  k.b.on('takeDamage', (c) => { if (c.target === other) got.push(c.dmg.amount); });
  k.h.step();   // (both on their tiles)
  got.length = 0;
  k.hit({ amount: 77 });
  assert.equal(got.length, 1);
  near(got[0], k.u.s.atk * k.u.def.talents[0].bb.atk_scale, 'splash');
});

test('kits: a damage multiplier is after DEF, on every damage of the unit (阿罗玛 T1, 远牙 ARC-X distance)', () => {
  const a = kit('chess_char_4_10_a');
  near(a.hit(), (1000 - 300) * a.u.def.talents[0].bb.damage_scale, 'first damage on an enemy, no attack');
  near(a.handed[0], 1000, 'the attack value stays');
  assert.ok(a.e.findBuff('levitate'), 'levitated');
  near(a.hit(), 700, 'once');
  const f = kit('chess_char_4_20_b', { dist: 5 }), m = f.u.def.traitBb;
  near(f.hit(), 700 * (1 + m.damage_scale), 'max_dist and beyond');
});

test('寒芒克洛丝 T1: before DEF; in a skill every damage calculated from her rolls and counts for S2, outside one only the T.1 arrow', () => {
  const k = kit('chess_char_4_06_a', { rng: () => true }), sc = k.u.def.talents[0].bb.atk_scale;
  near(k.hit({ isAttack: true }), 700, 'a plain arrow');
  near(k.hit({ isAttack: true, signal: 'T.1' }), 1000 * sc - 300, 'T.1');
  near(k.handed[0], 1000 * sc, 'handed on');
  k.u.skill.active = true;
  for (const isAttack of [true, false]) near(k.hit({ isAttack }), 1000 * sc - 300, `in a skill, isAttack ${isAttack}`);
  near(k.hit({ noCalc: true }), 700, 'noCalc');
  k.u.skill.active = false;
});

test('佩佩 HAM-X: the attack\'s scale before DEF, on what is added to the attack too', () => {
  const k = kit('chess_char_6_06_b'), sc = k.u.def.traitBb.atk_scale_e;
  near(k.hit({ isAttack: true }), 700, 'too few enemies');
  k.u.mem.pepeBoost = true;
  for (const isAttack of [true, false]) near(k.hit({ isAttack }), 1000 * sc - 300, `isAttack ${isAttack}`);
  near(k.hit({ noCalc: true }), 700, 'noCalc');
});

test('伺夜 S2\'s gifted bite is before DEF; the DEF ignore: hers on enemies her pack blocks, the pack\'s on enemies anybody blocks', () => {
  // (without her 특질, which turns physical damage into arts)
  const id = 'chess_char_3_19_a', chess = { [id]: { ...JSON.parse(readFileSync(new URL('../../data/chess.json', import.meta.url), 'utf8'))[id], garrisonIds: [] } };
  const k = kit(id, { chess, unit: { skillIndex: 1 } }), w = k.u.trait.reinforcement, pen = k.u.def.talents[1].bb.def_penetrate_fixed;
  assert.ok(w?.alive && pen > 0, 'the pack stands');
  const by = (src, blocker, o = {}) => { k.e.blockedBy = blocker; const d = k.b.dealDamage(src, k.e, { amount: 1000, type: 'phys', ...o }); k.e.blockedBy = null; return d; };
  near(by(k.u, w), 700 + pen, 'hers, no attack');
  near(by(k.u, k.u), 700, 'hers, blocked by another');
  near(by(w, k.u), 700 + pen, 'the pack\'s, blocked by another');
  near(by(w, null), 700, 'the pack\'s, unblocked');
  near(by(w, w, { noCalc: true }), 700, 'noCalc');
  assert.equal(k.u.skill.id, 'skchr_vigil_2');
  w.mem.vigilGiftOn = { scale: 2, dp: 0, hr: 0, paid: true };
  near(by(w, null, { isAttack: true }), 2000 - 300, 'the gifted bite');
  near(by(w, null), 700, 'its Attack only');
});

/** An operator only a pick fields (`diy`), at the tier-6 elite form. */
function pick(charId, skillIndex, uniEquipId) {
  const h = makeBattle({
    autoFinish: false, timeLimit: 60,
    defs: { enemies: { probe: enemyRec({ key: 'probe', hp: 1e8, def: 300, res: 0, atk: 0, speed: 0 }) } },
    units: [{ uid: 'op', diy: { slot: 'chess_char_6_diy1_a', charId, skillIndex, uniEquipId }, elite: true, row: 10, col: 3 }],
  });
  h.step();
  const b = h.b, u = h.unit('op'), e = h.spawn('probe', { pos: [10, 8] }), handed = [];
  u.atkCd = 999;
  u.atkSearchAt = 999;
  b.on('takeDamage', (c) => { if (c.target === e) handed.push(c.dmg.amount); });
  return { h, b, u, e, handed, hit: (o = {}) => { handed.length = 0; return b.dealDamage(u, e, { amount: 1000, type: 'phys', ...o }); } };
}

test('止颂 DRE-X and S3: ×atk_scale on every damage calculated from him on a blocked enemy, whoever blocks it', () => {
  const k = pick('char_4011_lessng', 2, 'uniequip_002_lessng'), sc = k.u.def.traitBb.atk_scale;
  near(k.hit(), 700, 'unblocked');
  k.e.blockedBy = k.u;
  for (const isAttack of [true, false]) near(k.hit({ isAttack }), 1000 * sc - 300, `isAttack ${isAttack}`);
  near(k.handed[0], 1000 * sc, 'handed on');
  near(k.hit({ noCalc: true }), 700, 'noCalc');
  k.b.addBuff(k.u, { key: 'skill:lessng:oath' });
  near(k.hit(), 1000 * sc * k.u.def.skill.bb['lessng_s3[atk_scale].atk_scale'] - 300, 'S3');
  k.e.blockedBy = null;
});

test('斥罪 S1: the charged strike\'s scale is on every damage calculated from her while the mark is on', () => {
  const k = pick('char_4065_judge', 0, null), sc = k.u.def.skill.bb['judge_s_1_enhance_checker.atk_scale'];
  near(k.hit(), 700, 'no mark');
  k.b.addBuff(k.u, { key: 'skill:judge:charged' });
  near(k.hit(), 1000 * sc - 300, 'an added damage');
  near(k.hit({ noCalc: true }), 700, 'noCalc');
});

test('an attack multiplier of the calculation runs on a hit an invulnerable target cancels too (what reads the attack value there sees it)', () => {
  const cases = [
    [kit('chess_char_4_06_a', { rng: () => false }), () => {}, (u) => u.def.talents[0].bb.atk_scale, { isAttack: true, signal: 'T.1' }],
    [kit('chess_char_6_06_b'), (k) => { k.u.mem.pepeBoost = true; }, (u) => u.def.traitBb.atk_scale_e, {}],
    [pick('char_4011_lessng', 0, 'uniequip_002_lessng'), (k) => { k.e.blockedBy = k.u; }, (u) => u.def.traitBb.atk_scale, {}],
    [pick('char_4065_judge', 0, null), (k) => { k.b.addBuff(k.u, { key: 'skill:judge:charged' }); }, (u) => u.def.skill.bb['judge_s_1_enhance_checker.atk_scale'], {}],
  ];
  for (const [k, prepare, scaleOf, opts] of cases) {
    prepare(k);
    k.e.s.flags.invulnerable = true;
    const seen = [];
    k.b.on('hit', (c) => { seen.push(c.dmg.amount); }, { priority: -1000, calc: true });
    assert.equal(k.hit(opts), 0, 'cancelled');
    near(seen[0], 1000 * scaleOf(k.u), k.u.def.charId);
    k.e.blockedBy = null;
  }
});
