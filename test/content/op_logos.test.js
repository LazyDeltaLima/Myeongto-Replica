// test/content/op_logos.test.js — the 自选 operator kit of 逻各斯 (char_4133_logos, 6★ 中坚术师; kit
// server/sim/content/kits/ops/op-logos.js), fielded the production way (a DIY slot + its `diy` pick, simdata getDiy) in
// every form: tiers 5 / 6, normal (E2 Lv1, skill rank 4, no module) and elite (E2 Lv60, rank 7) with no module, CCR-Δ
// “来自河谷的笔盒” or CCR-Y “《语义范式百科》” at stage 1 (tier 5) / 3 (tier 6). Every number is read back from
// data/backups.json (the form of that slot status); the fidelity checklist of kits/README.md item by item.
// Run: node --test test/content/op_logos.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, enemyRec, checkInvariants, castNow } from '../helpers/battleHarness.js';
import { KITTED_CHARS, KITS } from '../../server/sim/content/kits/index.js';
import { diyPool, validateDiyPicks } from '../../shared/diy.js';
import { REACH } from '../../server/sim/projectiles.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}.json`, import.meta.url), 'utf8'));
const CHESS = load('chess');
const BACKUPS = load('backups');
const LOGOS = 'char_4133_logos';
const FORMS = BACKUPS.units[LOGOS].forms;
const SLOT = { 5: 'chess_char_5_diy1_a', 6: 'chess_char_6_diy1_a' };
const CCRD = 'uniequip_002_logos', CCRY = 'uniequip_003_logos';
const S1 = 'skchr_logos_1', S2 = 'skchr_logos_2', S3 = 'skchr_logos_3';
const formOf = (tier, elite) => FORMS[elite ? (tier === 5 ? '2/60/7/1' : '2/60/7/3') : '2/1/4/0'];
const skillOf = (tier, elite, id) => formOf(tier, elite).skills.find((s) => s.skillId === id);
const modOf = (tier, mod) => (mod ? formOf(tier, true).modules.find((m) => m.uniEquipId === mod) : null);
/** The talent bb of a form with a module's changes (stage 2+ rewrites 语汇演化). */
const talentOf = (tier, elite, mod, i) => {
  const m = elite ? modOf(tier, mod) : null;
  return m?.talentChanges.find((t) => t.talentIndex === i)?.bb ?? formOf(tier, elite).talents.find((t) => t.index === i).bb;
};
const approx = (a, b, msg, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${msg}: ${a} vs ${b}`);
const dummy = (key, o = {}) => enemyRec({ key, hp: 1e9, speed: 0, mass: 0, ...o });
const ENEMIES = {
  enemy_dummy: dummy('enemy_dummy'), enemy_fly: dummy('enemy_fly', { motion: 'FLY' }), enemy_elite: dummy('enemy_elite', { rank: 'ELITE' }),
  enemy_boss: dummy('enemy_boss', { rank: 'BOSS' }), enemy_low: dummy('enemy_low', { hp: 300 }),
  enemy_gun: dummy('enemy_gun', { atk: 100, range: 3, bat: 1, applyWay: 'RANGED' }),
};
const FORMS_ALL = [[5, false, null], [6, false, null], ...[5, 6].flatMap((t) => [null, CCRD, CCRY].map((m) => [t, true, m]))];
const label = ([tier, elite, mod]) => `T${tier} ${elite ? 'elite' : 'normal'} ${mod ?? 'none'}`;

/** A battle with 逻各斯 as uid 1 at (row, col) facing RIGHT. */
function field({ tier = 5, elite = false, mod = null, skill = 0, row = 10, col = 5, others = [], seed = 5, setup } = {}) {
  const h = makeBattle({
    defs: { enemies: ENEMIES }, timeLimit: 900, autoFinish: false, seed, setup,
    flags: { dpPerSec: 0 }, hooks: ['damaged', 'skillStart', 'skillEnd', 'statusApplied', 'attack', 'elementBurst'], captureNoisy: true,
    units: [{ uid: 1, diy: { slot: SLOT[tier], charId: LOGOS, skillIndex: skill, uniEquipId: mod }, elite, row, col }, ...others],
  });
  h.step();
  return { h, u: h.unit(1) };
}
const atkHits = (h, u) => h.hooksOf('damaged').filter((c) => c.source === u && c.dmg?.isAttack);
const tagged = (h, u, tag) => h.hooksOf('damaged').filter((c) => c.source === u && (c.dmg?.tags || []).includes(tag));
function done(h) {
  checkInvariants(h.b);
  assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
}
/** Start the skill now (SP filled, no enemy needed) — through its begin clip (skills.js _beginCast). */
function cast(h, u) { u.skill.gainSp(999); assert.ok(castNow(u.skill, 'test')); h.runUntil(() => !u.skill._begin && !u.skill._spell, 2); }

test('逻各斯 in every 自选 form: his operator kit (all three skills authored), stats + module attributes, 3-1 range, ranged arts that hits air units, targetable by ground enemies, 空 bond, no 特质', () => {
  assert.equal(typeof KITS[LOGOS], 'function');
  for (const f of FORMS_ALL) {
    const [tier, elite, mod] = f;
    for (const skill of [0, 1, 2]) {
      const { h, u } = field({ tier, elite, mod, skill });
      const form = formOf(tier, elite), m = elite ? modOf(tier, mod) : null;
      assert.deepEqual([u.def.charId, u.def.diyFor, u.skill.id, !!u.kit.generic, u.kit.skillSource], [LOGOS, SLOT[tier], form.skills[skill].skillId, false, 'skills'], label(f));
      assert.deepEqual([u.base.maxHp, u.base.atk, u.base.def, u.base.res], [form.stats.maxHp + (m?.attr.maxHp ?? 0), form.stats.atk + (m?.attr.atk ?? 0), form.stats.def, form.stats.res + (m?.attr.res ?? 0)], `${label(f)}: stats`);
      assert.deepEqual([u.s.blockCnt, u.profile.attack, u.profile.dmgType, u.profile.canHitFly, u.base.bat], [1, 'ranged', 'arts', true, 1.6], `${label(f)}: 中坚术师`);
      assert.deepEqual(u.liveRangeGrid, form.rangeGrid, `${label(f)}: 3-1`);
      assert.deepEqual([u.def.bonds, u.def.raw.garrisonIds], [['emptyShip'], []], `${label(f)}: bonds / 特质`);
      assert.ok(!u.s.flags.liftoff && !u.s.flags.camou && !u.s.flags.stealth, `${label(f)}: ground enemies target him`);
      done(h);
    }
  }
  // the numbers of the forms (zh_CN, full potential): E2 Lv1 1297 / 583, E2 Lv60 1540 / 659; CCR-Δ +100 / +36 → +170 / +67 HP / ATK,
  // CCR-Y +35 / +5 → +60 / +5 ATK / RES
  assert.deepEqual([FORMS['2/1/4/0'].stats.maxHp, FORMS['2/1/4/0'].stats.atk, FORMS['2/60/7/1'].stats.maxHp, FORMS['2/60/7/1'].stats.atk], [1297, 583, 1540, 659]);
  assert.deepEqual([modOf(5, CCRD).attr, modOf(6, CCRD).attr, modOf(5, CCRY).attr, modOf(6, CCRY).attr], [{ maxHp: 100, atk: 36 }, { maxHp: 170, atk: 67 }, { atk: 35, res: 5 }, { atk: 60, res: 5 }]);
});

test('a 自选 pick: 逻各斯 is offered at tiers 5 and 6 (he has a kit) and a roster with him passes validateDiyPicks', () => {
  const data = { chess: CHESS, backups: BACKUPS };
  assert.ok(KITTED_CHARS.includes(LOGOS));
  for (const t of [5, 6]) assert.ok(diyPool(t, { data, kitted: KITTED_CHARS }).includes(LOGOS), `tier ${t}`);
  assert.deepEqual(validateDiyPicks({ [SLOT[6]]: { charId: LOGOS, skillIndex: 2, uniEquipId: CCRY } }, { data, kitted: KITTED_CHARS }),
    { ok: true, picks: { [SLOT[6]]: { charId: LOGOS, skillIndex: 2, uniEquipId: CCRY } } });
});

test('S1 殁亡 (AUTO): 74 / 68 SP from 0, cast at full SP with no enemy needed; then for good the 3-3 range and ATK +40 % / +70 %', () => {
  for (const [tier, elite] of [[5, false], [6, true]]) {
    const sk = skillOf(tier, elite, S1);
    const { h, u } = field({ tier, elite, skill: 0 });
    assert.deepEqual([u.skill.rule, u.skill.kind, u.skill.spCost, sk.initSp, sk.bb.atk, sk.rangeId], ['SP_FULL', 'toggle', elite ? 68 : 74, 0, elite ? 0.7 : 0.4, '3-3'], `T${tier}`);
    h.run(sk.spCost - 1);
    assert.equal(u.skill.activations, 0, `T${tier}: not before its SP is full`);
    assert.ok(h.runUntil(() => u.skill.active, 3), `T${tier}: cast at full SP, no enemy on the field`);
    assert.deepEqual(u.liveRangeGrid, sk.rangeGrid, `T${tier}: 3-3 while on`);
    approx(u.s.atk, u.base.atk * (1 + sk.bb.atk), `T${tier}: ATK`);
    h.run(200);
    assert.ok(u.skill.active, `T${tier}: 持续时间无限`);
    assert.deepEqual(u.liveRangeGrid, sk.rangeGrid, `T${tier}: still 3-3`);
    done(h);
  }
});

test('S1 殁亡 execution: an enemy of his range under 90 % / 120 % of his ATK falls at once (9999999 无来源 true damage, no dodge), then a shot from it gives a random enemy of the range arts damage equal to the HP it had left; one try only on a survivor, which sends nothing; air units too', () => {
  for (const [tier, elite] of [[5, false], [6, true]]) {
    const sk = skillOf(tier, elite, S1);
    let guard = null;
    const { h, u } = field({ tier, elite, skill: 0, setup: (b) => b.on('fatal', (c) => { if (c.unit === guard) c.prevented = true; }) });
    cast(h, u);
    const thr = sk.bb['attack@kill_atk_scale'] * u.s.atk;
    assert.equal(sk.bb['attack@kill_damage'], 9999999);
    const big = h.spawn('enemy_dummy', { pos: [11, 8] });   // a 3-3 tile outside the 3-1 (the toggle's range counts)
    const low = h.spawn('enemy_fly', { pos: [10, 7] });
    const hp0 = thr * 0.6;
    low.hp = hp0;
    const high = h.spawn('enemy_dummy', { pos: [9, 6] });
    h.step();
    assert.ok(!low.alive, `T${tier}: the flyer under the threshold fell`);
    const kill = h.hooksOf('damaged').find((c) => c.target === low && (c.dmg?.tags || []).includes('execute'));
    assert.ok(kill && kill.source === null && kill.credit === u && kill.type === 'true' && kill.dmg.sourceless && !kill.dmg.canDodge, `T${tier}: 无来源 true, credited to him`);
    assert.equal(low.removeReason, 'killed');
    assert.ok(h.runUntil(() => tagged(h, u, 'logosPerish').length > 0, 3), `T${tier}: the follow-up shot lands`);
    const follow = tagged(h, u, 'logosPerish');
    assert.equal(follow.length, 1, `T${tier}: one follow-up`);
    assert.ok([big, high].includes(follow[0].target) && follow[0].type === 'arts', `T${tier}: on another enemy of his range`);
    // + 剜魂具辞's +atk_addition when his attacks marked that enemy while the shot flew (备注: T2 applies)
    const t2 = follow[0].target.findBuff('logos:soulRend') ? talentOf(tier, elite, null, 1).atk_addition : 0;
    approx(follow[0].amount, hp0 + t2, `T${tier}: the HP the fallen one had left`);
    assert.ok(![big, high].some((e) => h.hooksOf('damaged').some((c) => c.target === e && (c.dmg?.tags || []).includes('execute'))), `T${tier}: above the threshold: no execution`);
    // an enemy that falls under the threshold while on his range is executed then (the aura checks every tick)
    high.hp = thr * 0.9;
    h.step();
    assert.ok(!high.alive, `T${tier}: executed once under the threshold`);
    h.run(3);
    const sent = tagged(h, u, 'logosPerish').length;
    // a survivor (不死) is never tried again
    guard = h.spawn('enemy_dummy', { pos: [10, 6] });
    guard.hp = thr * 0.5;
    h.step();
    const tries = () => h.hooksOf('damaged').filter((c) => c.target === guard && (c.dmg?.tags || []).includes('execute')).length;
    assert.equal(tries(), 1, `T${tier}: tried once`);
    assert.ok(guard.alive && guard.hp <= 1 + 1e-9, `T${tier}: held at 1 HP`);
    h.run(3);
    assert.equal(tries(), 1, `T${tier}: never again`);
    assert.equal(tagged(h, u, 'logosPerish').length, sent, `T${tier}: a survivor sends no follow-up (CheckUnitAlive → IfNot)`);
    done(h);
  }
});

test('S2 提喻 (MANUAL, data DEFAULT): 20 s, RES +40 / +50; locks one target with a hit every 0.5 s whatever the attack speed, 35 %→105 % / 50 %→150 % of ATK and its speed down to 40 % over 10 hits; a stun breaks the lock', () => {
  for (const [tier, elite] of [[5, false], [6, true]]) {
    const sk = skillOf(tier, elite, S2);
    const b = sk.bb;
    const { h, u } = field({ tier, elite, skill: 1, seed: 7 });
    assert.deepEqual([u.skill.rule, u.skill.kind, sk.duration, b.magic_resistance, b['attack@cooldown'], b['attack@atk_scale_base'], b['attack@atk_scale_delta'], b['attack@move_speed'], b['attack@max_stack_cnt']],
      ['DEFAULT', 'duration', 20, elite ? 50 : 40, 0.5, elite ? 0.5 : 0.35, elite ? 0.1 : 0.07, -0.06, 10], `T${tier}`);
    const e = h.spawn('enemy_dummy', { pos: [10, 7] });
    h.b.addBuff(u, { key: 'test:aspd', mods: { aspd: 300 } });   // the lock ignores the attack speed
    const res0 = u.s.res;
    cast(h, u);
    approx(u.s.res, res0 + b.magic_resistance, `T${tier}: RES`);
    const n0 = atkHits(h, u).length;
    h.run(6.02);
    const hits = atkHits(h, u).slice(n0);
    assert.ok(hits.length >= 12 && hits.length <= 13, `T${tier}: ${hits.length} hits in 6 s (one per 0.5 s)`);
    for (let i = 1; i < hits.length; i++) approx(hits[i].t - hits[i - 1].t, 0.5, `T${tier}: cadence`, 0.07);
    hits.forEach((c, i) => {
      assert.equal(c.target, e, `T${tier}: the locked target`);
      // + 剜魂具辞's 165 (the first hit marks it already); the target's RES 0
      approx(c.amount, u.s.atk * (b['attack@atk_scale_base'] + b['attack@atk_scale_delta'] * Math.min(10, i)) + 165, `T${tier}: hit ${i}`, 1e-4);
    });
    assert.ok(Math.abs(hits[10].amount - (u.s.atk * b['attack@atk_scale_base'] * 3 + 165)) < 1e-3 * hits[10].amount, `T${tier}: 3× after 5 s`);
    approx(e.findBuff(`logos:lockSlow:${u.id}`).mods.moveMul, 0.4, `T${tier}: 40 % speed`);
    // a stun breaks it: the slow goes, the next hits start over
    h.b.applyStatus(u, 'stun', { duration: 1, source: e });
    h.step();
    assert.equal(e.findBuff(`logos:lockSlow:${u.id}`), null, `T${tier}: slow gone with the lock`);
    const n1 = atkHits(h, u).length;
    h.run(1.6);
    const after = atkHits(h, u).slice(n1);
    approx(after[0].amount, u.s.atk * b['attack@atk_scale_base'] + 165, `T${tier}: reset`, 1e-4);
    // beam: the hit lands as the attack is made (no bolt in flight)
    const atks = h.hooksOf('attack').filter((c) => c.attacker === u);
    assert.ok(Math.abs(atks[atks.length - 1].t - after[after.length - 1].t) < 1e-9, `T${tier}: instant`);
    h.runUntil(() => !u.skill.active, 25);
    approx(u.s.res, res0, `T${tier}: RES back`);
    done(h);
  }
});

test('S2 提喻 keeps its lock while another enemy comes first in the order, and locks anew when its target leaves the field', () => {
  const { h, u } = field({ tier: 6, elite: true, skill: 1 });
  const a = h.spawn('enemy_dummy', { pos: [10, 8] });
  cast(h, u);
  h.run(1.1);
  assert.ok(atkHits(h, u).every((c) => c.target === a));
  h.spawn('enemy_dummy', { pos: [10, 6], routeIndex: 0 });   // nearer the goal: first in the order
  const n0 = atkHits(h, u).length;
  h.run(1.6);
  assert.ok(atkHits(h, u).slice(n0).every((c) => c.target === a), 'still the locked one');
  h.b.kill(a, null);
  const n1 = atkHits(h, u).length;
  h.run(1.1);
  const next = atkHits(h, u).slice(n1);
  assert.ok(next.length >= 2 && next.every((c) => c.target !== a));
  approx(next[0].amount, u.s.atk * 0.5 + 165, 'a new lock starts at the base scale', 1e-4);
  done(h);
});

test('S3 延异视阈 (MANUAL, data DEFAULT with its 3-4 as the trigger box): cast with an enemy on the 3-4 only, 30 s, ATK +160 % / +220 %, 3 targets at once', () => {
  for (const [tier, elite] of [[5, false], [6, true]]) {
    const sk = skillOf(tier, elite, S3);
    const { h, u } = field({ tier, elite, skill: 2 });
    assert.deepEqual([u.skill.rule, sk.rangeId, sk.duration, sk.bb.atk, sk.bb['attack@max_target'], sk.bb.projectile_move_scale], ['DEFAULT', '3-4', 30, elite ? 2.2 : 1.6, 3, 0.05], `T${tier}`);
    assert.deepEqual(u.skill.triggerGrid, sk.rangeGrid, `T${tier}: the trigger grid is the 3-4`);
    u.skill.gainSp(999);
    h.run(1);
    assert.equal(u.skill.activations, 0, `T${tier}: no enemy`);
    const far = h.spawn('enemy_dummy', { pos: [12, 6] });   // dRow +2: the 3-4 only
    assert.ok(h.runUntil(() => u.skill.active, 1), `T${tier}: cast for an enemy outside his own range`);
    assert.deepEqual(u.liveRangeGrid, sk.rangeGrid, `T${tier}: 3-4 while on`);
    approx(u.s.atk, u.base.atk * (1 + sk.bb.atk), `T${tier}: ATK`);
    const more = [h.spawn('enemy_dummy', { pos: [10, 6] }), h.spawn('enemy_fly', { pos: [9, 7] }), h.spawn('enemy_dummy', { pos: [11, 8] })];
    const a0 = h.hooksOf('attack').filter((c) => c.attacker === u).length;
    h.run(5);
    const atks = h.hooksOf('attack').filter((c) => c.attacker === u).slice(a0);
    assert.ok(atks.length >= 2 && atks.every((c) => c.targets.length === 3), `T${tier}: 3 targets per attack`);
    assert.ok(atks.every((c) => c.targets.every((e) => [far, ...more].includes(e))));
    h.runUntil(() => !u.skill.active, 40);
    assert.deepEqual(u.liveRangeGrid, formOf(tier, elite).rangeGrid, `T${tier}: back to 3-1`);
    done(h);
  }
});

test('S3 延异视阈: enemy shots on his range fly at 5 % of their speed (back once they leave it) and are cleared when the skill ends — not when he is disarmed then', () => {
  for (const disarm of [false, true]) {
    const { h, u } = field({ tier: 6, elite: true, skill: 2 });
    h.spawn('enemy_gun', { pos: [10, 7] });
    h.run(1.5);
    cast(h, u);
    h.run(0.2);
    h.run(3);
    const shots = h.b.projectiles.list.filter((p) => p.source && p.source.side === 'enemy');
    assert.ok(shots.length >= 2, `${shots.length} enemy shots held`);
    for (const p of shots) { approx(p.moveScale, 0.05, 'slowed to 0.05×'); approx(p.speed, 10, 'its own speed kept'); }
    if (disarm) h.b.applyStatus(u, 'disarm', { duration: 40, source: null });
    h.runUntil(() => u.skill.timeLeft < 0.5, 40);
    for (const g of h.enemies()) h.b.applyStatus(g, 'stun', { duration: 99, source: null });   // no new shot
    const held = h.b.projectiles.list.filter((p) => p.source && p.source.side === 'enemy').length;
    assert.ok(held >= 1, `${held} shots in the air as it ends`);
    h.runUntil(() => !u.skill.active, 2);
    h.step();
    // (until the end a held shot still reaches him at its 5 % speed — one a second from the gun 2 tiles away)
    const taken = u.stats.taken;
    const left = h.b.projectiles.list.filter((p) => p.source && p.source.side === 'enemy');
    if (!disarm) {
      assert.equal(left.length, 0, 'cleared');
      h.run(5);
      assert.equal(u.stats.taken, taken, 'none of the held shots hit him');
    } else {
      assert.ok(left.length > 0 && left.every((p) => p.moveScale === 1), 'disarmed: kept, at full speed again');
    }
    done(h);
  }
});

test('S3 延异视阈: a held shot lives at the same 5 % as it flies (the client\'s Projectile.OnTick), so after a long hold it still flies the rest of its way', () => {
  const { h, u } = field({ tier: 6, elite: true, skill: 2 });
  const gun = h.spawn('enemy_gun', { pos: [10, 7] });
  h.b.applyStatus(gun, 'stun', { duration: 99, source: null });   // only the two shots below
  cast(h, u);
  h.step();
  const hits = [];
  const homing = h.b.addProjectile({ from: { x: 7, y: 10 }, target: u, speed: 0.25, source: gun, onHit: () => hits.push(h.b.time) });
  const straight = h.b.addProjectile({ from: { x: 7, y: 10 }, dir: { x: 1, y: 0 }, speed: 0.25, maxAge: 4, source: gun, onExpire: () => hits.push(-h.b.time) });
  h.run(12);
  for (const p of [homing, straight]) {
    assert.equal(p.moveScale, 0.05, 'held');
    approx(p.age, 12 * 0.05, 'its life runs at the move scale', 0.05);
  }
  assert.equal(hits.length, 0, 'neither ended while held, 12 s past the straight one\'s 4 s of life');
  h.b.applyStatus(u, 'disarm', { duration: 40, source: null });
  u.skill.end('test');   // disarmed: kept, at full speed again
  const left = (homing.x - u.x - REACH) / homing.speed, life = straight.maxAge - straight.age, t0 = h.b.time;
  assert.ok(left > 3 && life > 3, `${left} s of flight and ${life} s of life left`);
  h.run(Math.min(left, life) - 0.5);
  assert.equal(hits.length, 0, 'still in the air well after 1 s');
  h.run(Math.abs(left - life) + 1);
  assert.equal(hits.length, 2, 'both end');
  approx(hits.find((t) => t > 0) - t0, left, 'the homing shot lands after the flight it had left', 0.05);
  approx(-hits.find((t) => t < 0) - t0, life, 'the straight shot ends after the life it had left', 0.05);
  done(h);
});

test('S3 延异视阈 tells the view each shot it changes (fx shotSlow): slowed once as it comes on the range, cleared or released as the skill ends', () => {
  for (const disarm of [false, true]) {
    const { h, u } = field({ tier: 6, elite: true, skill: 2 });
    const gun = h.spawn('enemy_gun', { pos: [10, 7] });
    h.run(1.5);
    const seen = () => h.eventsOf('fx').filter((x) => x[1] === 'shotSlow').map((x) => x[4]);
    cast(h, u);
    h.run(3.2);
    const slowed = seen().filter((o) => o.rate != null);
    const held = h.b.projectiles.list.filter((p) => p.source === gun);
    assert.ok(held.length >= 2, `${held.length} shots held`);
    assert.ok(slowed.length >= held.length, `${slowed.length} events for ${held.length} shots`);
    assert.ok(slowed.every((o) => o.rate === 0.05 && o.from === gun.id && o.tgt === u.id && o.id === u.id), JSON.stringify(slowed[0]));
    const n = slowed.length;
    h.run(0.2);
    assert.ok(seen().filter((o) => o.rate != null).length - n <= 1, 'a shot already slowed is not told again each tick');
    if (disarm) h.b.applyStatus(u, 'disarm', { duration: 40, source: null });
    h.runUntil(() => u.skill.timeLeft < 0.5, 40);
    for (const g of h.enemies()) h.b.applyStatus(g, 'stun', { duration: 99, source: null });   // no new shot
    h.runUntil(() => !u.skill.active, 2);
    h.step();
    const all = seen();
    if (!disarm) assert.ok(all.some((o) => o.clear === 1 && o.from === gun.id), 'the clearing end names the shots it removes');
    else {
      assert.ok(!all.some((o) => o.clear), 'disarmed: nothing is removed');
      assert.ok(all.some((o) => o.rate === 1 && o.from === gun.id), 'disarmed: the shots are back at full speed');
    }
    done(h);
  }
});

test('S3 延异视阈 slows the shot a self-destructing 枯朽之种 leaves (its 自毁 is its normal attack) and clears it when the skill ends', () => {
  const { h, u } = field({ tier: 6, elite: true, skill: 2 });
  cast(h, u);
  const seed = h.spawn('enemy_1269_nhfly', { pos: [10, 7], routeIndex: 2 });
  h.b.addBuff(seed, { key: 'test:hp', mods: { hpFlat: 1e9 } });
  seed.hp = seed.s.maxHp;   // it lives to the end of its wind-up (逻各斯 may target it until then — an enemy like any other)
  assert.ok(h.runUntil(() => h.b.projectiles.list.some((p) => p.source === seed), 2), 'the seed attacks');
  const shot = h.b.projectiles.list.find((p) => p.source === seed);
  assert.ok(!seed.alive, 'the seed dies as its attack ends — nothing left to target while the shot flies');
  const attacksAtLaunch = h.hooksOf('attack').length;
  const dummyTarget = h.spawn('enemy_dummy', { pos: [10, 8], routeIndex: 2 });
  h.step();
  approx(shot.moveScale, 0.05, 'Logos S3 slows the seed\'s shot');
  h.run(2);
  const attacks = h.hooksOf('attack').slice(attacksAtLaunch).filter((c) => c.attacker === u);
  assert.ok(attacks.length > 0 && attacks.some((c) => c.targets.includes(dummyTarget)), 'Logos keeps attacking another enemy');
  assert.ok(h.b.projectiles.list.includes(shot) && u.stats.taken === 0, 'the slowed shot remains in flight');
  u.skill.end('test');
  assert.ok(!h.b.projectiles.list.includes(shot), 'S3 clears the seed\'s shot');
  h.run(3);
  assert.equal(u.stats.taken, 0, 'the cleared shot never lands');
  done(h);
});

test('T1 语汇演化: 40 % per attacked target for an extra 65 % ATK arts hit on a random enemy of his range + 停顿 0.8 s; CCR-Δ stage 3: 60 % and 60 % ATK 元素伤害 on a target in its 凋亡 burst; CCR-Y stage 3: one roll at 70 % for two shots (logos_t_1 `emit_count`)', () => {
  for (const f of [[5, false, null], [5, true, CCRD], [6, true, CCRD], [6, true, CCRY]]) {
    const [tier, elite, mod] = f;
    const t = talentOf(tier, elite, mod, 0);
    const { h, u } = field({ tier, elite, mod, skill: 0, seed: 21 });
    h.b.addBuff(u, { key: 'test:aspd', mods: { aspd: 500 } });
    const es = [h.spawn('enemy_dummy', { pos: [10, 7] }), h.spawn('enemy_fly', { pos: [11, 6] })];
    const emit = t.emit_count ?? 1;
    // one roll, then `emit` shots fired in the same step (logos_t_1: a Dice before the node's emission loop; each is born after its
    // own wait — the test below), each from a random one of his SPECIAL_0–5 (MountPointType 5, 6, 8–11; the node's
    // `_mountPointGroup` RANDOM) over the sim's flight
    const shots = [];
    let split = 0, points = 0;
    const int = h.b.rng.int;
    h.b.rng.int = function (n) { if (n === 6) points++; return int.call(this, n); };   // (his six points: one draw per shot fired)
    for (let i = 0, n = Math.round(50 / h.TICK); i < n; i++) {
      const at = h.events.length, was = points;
      h.step();
      if ((points - was) % emit) split++;
      shots.push(...h.events.slice(at).filter((x) => x[0] === 'fx' && x[1] === 'kitHit' && x[4]?.k === 'logos:t1shot').map((x) => x[4]));
    }
    assert.ok(points >= shots.length && points - shots.length <= 4 * emit && !split, `${label(f)}: ${emit} shot(s) per roll (${points} fired, ${shots.length} born)`);
    assert.ok(shots.every((x) => [5, 6, 8, 9, 10, 11].includes(x.mount) && x.flight > 0) && new Set(shots.map((x) => x.mount)).size === 6,
      `${label(f)}: each shot from a random one of SPECIAL_0–5, with its flight`);
    const attacks = h.hooksOf('attack').filter((c) => c.attacker === u).reduce((n, c) => n + c.targets.length, 0);
    const extra = tagged(h, u, 'logosLexicon').filter((c) => c.type === 'arts');
    const ratio = extra.length / (attacks * emit);
    assert.ok(attacks > 150 && Math.abs(ratio - t.prob) < 0.08, `${label(f)}: ${extra.length} / ${attacks}×${emit} ≈ ${t.prob}`);
    for (const c of extra.slice(0, 6)) {
      assert.ok(es.includes(c.target), `${label(f)}: an enemy of his range (air too)`);
      const marked = h.hooksOf('damaged').some((d) => d.source === u && d.target === c.target && d.dmg?.isAttack && d.t <= c.t && c.t - d.t <= 5);
      approx(c.amount, u.s.atk * t.atk_scale + (marked ? 165 : 0), `${label(f)}: ${t.atk_scale * 100} % ATK (+ 剜魂具辞 on a marked one)`, 1e-4);
    }
    const slug = h.hooksOf('statusApplied').filter((c) => c.source === u && c.status === 'sluggish');
    assert.ok(slug.length >= extra.length * 0.95 && slug.every((c) => Math.abs(c.duration - t.sluggish) < 1e-9), `${label(f)}: 停顿 ${t.sluggish} s`);
    const elem = tagged(h, u, 'logosLexicon').filter((c) => c.type === 'elemental');
    if (t.element_atk_scale) {
      assert.ok(elem.length > 0, `${label(f)}: 元素伤害 during the 凋亡 bursts (his own CCR-Δ fills them)`);
      for (const c of elem) {
        approx(c.amount, u.s.atk * t.element_atk_scale, `${label(f)}: ${t.element_atk_scale * 100} % ATK 元素伤害`, 1e-4);
        assert.ok(h.hooksOf('elementBurst').some((b) => b.target === c.target && b.element === 'apoptosis' && b.t <= c.t && c.t - b.t < 15), 'in its 凋亡 burst');
      }
    } else assert.equal(elem.length, 0, `${label(f)}: no 元素伤害`);
    done(h);
  }
  // the module texts
  assert.match(modOf(6, CCRD).talentChanges.find((t) => t.talentIndex === 0).desc, /60%几率.*凋亡损伤爆发期间则同时造成相当于攻击力60%的元素伤害/);
  assert.match(modOf(6, CCRY).talentChanges.find((t) => t.talentIndex === 0).desc, /两个随机目标造成相当于攻击力70%/);
  assert.equal(modOf(5, CCRD).talentChanges.find((t) => t.talentIndex === 0), undefined, 'stage 1: the talent unchanged');
});

test('T1 语汇演化: each shot is born 0–0.3 s after it is fired (projectile_chr_logos_t `_randomDelayToBorn`), drawn after its point, with the ATK and the point of the launch; 殁亡\'s follow-up at once', () => {
  assert.equal(BACKUPS.units[LOGOS].shot.emits.logos_t_1.born, 0.3);
  assert.equal(BACKUPS.units[LOGOS].shot.emits['logos_s_1[kill]'].born, undefined, 'projectile_chr_logos_s1_2 has no wait');
  const bornOf = (h, k) => h.events.filter((x) => x[0] === 'fx' && x[1] === 'kitHit' && x[4]?.k === k);
  /** One attack whose roll hits, its wait drawn as `draw` s: { steps from the strike to the birth, its amount, h … }. */
  const shoot = (draw, onFired = () => {}) => {
    const { h, u } = field({ skill: 1 });
    const e = h.spawn('enemy_dummy', { pos: [10, 7] });
    const order = [], { int, range } = h.b.rng;
    h.b.rng.chance = () => true;
    h.b.rng.int = function (n) { if (n === 6) order.push('point'); return int.call(this, n); };
    h.b.rng.range = function (a, b) { if (a === 0 && b === 0.3) { order.push('wait'); return draw; } return range.call(this, a, b); };
    assert.ok(h.runUntil(() => order.length > 0, 10), 'an attack fires the shot');
    assert.deepEqual(order, ['point', 'wait']);
    const atk = u.s.atk;
    let steps = 0;
    onFired(h, u, e);
    while (!bornOf(h, 'logos:t1shot').length && steps < 30) { h.step(); steps++; }
    return { h, u, e, atk, steps };
  };
  // the frames of a battle coroutine: round(wait ÷ tick), at least one
  for (const [draw, want] of [[0.001, 1], [0.1, 3], [0.2, 6], [0.2999, 9]]) assert.equal(shoot(draw).steps, want, `a wait of ${draw} s`);
  // 殁亡's kill fires it in his own turn: that step's coroutine turn counts already, so a wait of one frame is over in it — the birth
  // shows before the units of the next step, and it flies in that step (docs/rules/sim.md 「전투 코루틴 차례」)
  for (const [draw, want] of [[0.001, 1], [0.1, 3]]) {
    const { h, u } = field({ tier: 6, elite: true, skill: 0 });
    cast(h, u);
    h.b.applyStatus(u, 'disarm', { duration: 999, source: null });
    const { range } = h.b.rng;
    h.b.rng.chance = () => true;
    h.b.rng.range = function (a, b) { return a === 0 && b === 0.3 ? draw : range.call(this, a, b); };
    h.spawn('enemy_dummy', { pos: [9, 7] });
    h.spawn('enemy_dummy', { pos: [10, 7] }).hp = 1;
    const step = { logosExecute: 0, 'logos:s1shot': 0, 'logos:t1shot': 0 };   // the step each comes in
    for (let i = 1; i <= 90 && !step['logos:t1shot']; i++) {
      const at = h.events.length;
      h.step();
      for (const x of h.events.slice(at)) {
        const k = x[0] !== 'fx' ? '' : x[1] === 'kitHit' ? x[4]?.k : x[1];
        if (step[k] === 0) step[k] = i;
      }
    }
    assert.ok(step.logosExecute > 0 && step['logos:s1shot'] === step.logosExecute, 'the kill, its follow-up at once');
    assert.equal(step['logos:t1shot'] - step.logosExecute, want, `殁亡's kill, a wait of ${draw} s`);
  }
  // the ATK is the launch's; his fall does not stop it
  const lost = shoot(0.2, (h, u) => { h.b.addBuff(u, { key: 'test:atk', mods: { atkPct: 5 } }); h.step(); h.b.kill(u); });
  assert.ok(!lost.u.alive);
  assert.equal(bornOf(lost.h, 'logos:t1shot').length, 1);
  assert.ok(lost.h.runUntil(() => tagged(lost.h, lost.u, 'logosLexicon').length > 0, 3));
  const t = talentOf(5, false, null, 0);
  assert.ok(tagged(lost.h, lost.u, 'logosLexicon')[0].amount < lost.atk * (t.atk_scale + 0.01) + 170, 'the ATK of the launch');
  // the enemy falls before the birth: the shot is still seen and heard leaving, and hits nobody
  const gone = shoot(0.2, (h, u, e) => { e.hp = 1; h.b.dealDamage(u, e, { amount: 1e6, type: 'true', sourceless: true, canDodge: false }); });
  assert.ok(!gone.e.alive);
  gone.h.run(2);
  assert.equal(bornOf(gone.h, 'logos:t1shot').length, 1);
  assert.equal(tagged(gone.h, gone.u, 'logosLexicon').length, 0);
  done(gone.h);
});

test('T1 语汇演化 also rolls when 殁亡 fells an enemy (备注 "可触发第一天赋") and works while he is disarmed', () => {
  const { h, u } = field({ tier: 6, elite: true, skill: 0, seed: 3 });
  cast(h, u);
  h.b.applyStatus(u, 'disarm', { duration: 999, source: null });
  const thr = 1.2 * u.s.atk;
  h.spawn('enemy_dummy', { pos: [9, 7] });   // what the shots land on
  let rolls = 0;
  for (let i = 0; i < 80; i++) {   // (80 draws: the 20–60 % band is ±3.6 σ of 40 %)
    const low = h.spawn('enemy_dummy', { pos: [10, 7] });
    low.hp = thr * 0.5;
    h.step();
    rolls++;
    assert.ok(h.runUntil(() => tagged(h, u, 'logosPerish').length === rolls, 3), `follow-up ${rolls}`);
  }
  h.run(2);
  assert.equal(atkHits(h, u).length, 0, 'disarmed: no attack');
  assert.equal(tagged(h, u, 'logosPerish').length, rolls);
  const extra = tagged(h, u, 'logosLexicon');
  assert.ok(extra.length > rolls * 0.2 && extra.length < rolls * 0.6, `${extra.length} / ${rolls} ≈ 40 %`);
  done(h);
});

test('T2 剜魂具辞: each of his attack hits gives the target RES −10 and +165 on every arts damage it takes for 5 s — the hit itself included, other casters\' arts too; one instance per enemy', () => {
  for (const [tier, elite, mod] of [[5, false, null], [6, true, CCRY]]) {
    const t = talentOf(tier, elite, mod, 1);
    assert.deepEqual(t, { duration: 5, magic_resistance: -10, atk_addition: 165 });
    const { h, u } = field({ tier, elite, mod, skill: 0, seed: 9 });
    const e = h.spawn('enemy_dummy', { pos: [10, 7] });
    e.base.res = 30; e.markDirty();
    const first = () => atkHits(h, u)[0];
    assert.ok(h.runUntil(() => !!first(), 4));
    const c = first();
    approx(c.amount, (u.s.atk + 165) * (1 - 0.2), `T${tier}: (ATK + 165) × (1 − (30 − 10) %) on the very hit`, 1e-4);
    const mark = e.findBuff('logos:soulRend');
    assert.ok(mark && Math.abs(mark.mods.resFlat + 10) < 1e-9 && mark.data.value === 165);
    approx(e.s.res, 20, `T${tier}: RES −10`);
    // another source's arts damage gets the 165 too; physical does not
    approx(h.b.dealDamage(null, e, { amount: 1000, type: 'arts', canDodge: false }), (1000 + 165) * 0.8, 'arts +165');
    approx(h.b.dealDamage(null, e, { amount: 1000, type: 'phys', canDodge: false }), 1000, 'phys unchanged');
    // it lapses 5 s after his last hit
    h.b.applyStatus(u, 'stun', { duration: 20, source: null });
    h.run(5.2);
    assert.equal(e.findBuff('logos:soulRend'), null, `T${tier}: gone after 5 s`);
    approx(e.s.res, 30, `T${tier}: RES back`);
    done(h);
  }
});

test('his kit moments for the official effects: S2\'s lock on / off (logos_s_2[lock]), S1\'s follow-up from the executed enemy, S3\'s clearing end shots or not, T2\'s debuff shown', () => {
  const kit = (h, k) => h.eventsOf('fx').filter((x) => x[1] === 'kitHit' && x[4]?.k === k).map((x) => x[4]);
  {
    const { h, u } = field({ tier: 6, elite: true, skill: 1, seed: 7 });
    const e = h.spawn('enemy_dummy', { pos: [10, 7] });
    cast(h, u);
    h.run(2);
    assert.deepEqual(kit(h, 'logos:lock').map((o) => [o.src, o.id, o.on]), [[u.id, e.id, 1]], 'one lock on the target');
    h.b.applyStatus(u, 'stun', { duration: 1, source: e });
    h.step();
    assert.deepEqual(kit(h, 'logos:lock').map((o) => o.on), [1, 0], 'a stun ends it');
    h.run(1.6);
    assert.deepEqual(kit(h, 'logos:lock').map((o) => o.on), [1, 0, 1], 'locked anew');
    // T2: the debuff reaches the renderer ('status' by its key), still no status of the catalogue
    const st = h.eventsOf('status').filter((x) => x[1] === e.id && x[2] === 'logos:soulRend');
    assert.equal(st[0]?.[3], 1, 'shown');
    assert.equal(e.findBuff('logos:soulRend').status ?? null, null);
    done(h);
  }
  {
    const { h, u } = field({ tier: 6, elite: true, skill: 0, seed: 3 });
    const low = h.spawn('enemy_low', { pos: [10, 7] }), far = h.spawn('enemy_dummy', { pos: [10, 6] });
    cast(h, u);
    assert.ok(h.runUntil(() => kit(h, 'logos:s1shot').length > 0, 0.5), 'the follow-up shot leaves');
    const t0 = h.b.time;
    assert.ok(!low.alive, 'executed');
    const s1 = kit(h, 'logos:s1shot');
    assert.equal(s1.length, 1);
    assert.deepEqual([s1[0].src, s1[0].from], [u.id, low.id], 'leaves the executed enemy');
    assert.equal(s1[0].target, far.id, 'for the enemy still standing');
    // the view flies it over the sim's flight (render/fxgame.js planShots), so its hit effect lands with the damage
    assert.ok(s1[0].flight > 0 && h.runUntil(() => tagged(h, u, 'logosPerish').length > 0, 3), 'a flight, then the hit');
    assert.ok(Math.abs(h.b.time - t0 - s1[0].flight) <= 2 * h.b.dt + 1e-9, `lands after its flight: ${h.b.time - t0} vs ${s1[0].flight}`);
    done(h);
  }
  {
    const { h, u } = field({ tier: 6, elite: true, skill: 2 });
    h.spawn('enemy_dummy', { pos: [10, 7] });
    cast(h, u);
    h.runUntil(() => !u.skill.active, 40);
    h.step();
    const end = h.eventsOf('fx').filter((x) => x[1] === 'bulletClear');
    assert.deepEqual(end.map((x) => [x[4].id, x[4].n]), [[u.id, 0]], 'the S3_End cast with no shot to clear');
    done(h);
  }
});

test('CCR-Δ “来自河谷的笔盒” (stages 1 and 3): 8 % of every arts damage he deals as 凋亡 损伤; none without it', () => {
  for (const f of [[5, false, null], [5, true, null], [5, true, CCRD], [6, true, CCRD], [6, true, CCRY]]) {
    const [tier, elite, mod] = f;
    const { h, u } = field({ tier, elite, mod, skill: 0, seed: 4 });
    const e = h.spawn('enemy_dummy', { pos: [10, 7] });
    h.run(4);
    const arts = h.hooksOf('damaged').filter((c) => c.source === u && c.target === e && c.type === 'arts');
    const fills = h.hooksOf('damaged').filter((c) => c.source === u && c.target === e && c.type === 'element');
    assert.ok(arts.length > 0);
    if (elite && mod === CCRD) {
      assert.equal(u.def.raw.talents.find((t) => t.index === -1).bb.ep_damage_ratio, 0.08);
      assert.equal(fills.length, arts.length, `${label(f)}: one fill per arts hit`);
      fills.forEach((c, i) => {
        assert.equal(c.dmg.element, 'apoptosis');
        approx(c.amount, arts[i].amount * 0.08, `${label(f)}: 8 %`);
      });
    } else assert.equal(fills.length, 0, `${label(f)}: no 凋亡`);
    done(h);
  }
});

test('CCR-Y “《语义范式百科》” (stages 1 and 3): +1 SP per normal-attack hit on an elite or leader enemy (none on a normal one, none while a skill runs); none without it', () => {
  for (const f of [[5, true, CCRY], [6, true, CCRY], [6, true, CCRD], [6, false, null]]) {
    const [tier, elite, mod] = f;
    const y = elite && mod === CCRY;
    if (y) assert.deepEqual(modOf(tier, CCRY).traitOverride.bb, { sp: 1 });
    for (const key of ['enemy_dummy', 'enemy_elite', 'enemy_boss']) {
      const { h, u } = field({ tier, elite, mod, skill: 0, seed: 2 });
      const e = h.spawn(key, { pos: [10, 7] });
      h.b.applyStatus(u, 'disarm', { duration: 3, source: null });
      h.run(3.1);
      const sp0 = u.skill.sp, t0 = h.b.time;
      h.run(5);
      const hits = [...atkHits(h, u), ...tagged(h, u, 'logosLexicon')].filter((c) => c.target === e && c.t >= t0 - 1e-9).length;
      const gain = u.skill.sp - sp0 - 5;   // 5 s of natural SP
      const want = y && key !== 'enemy_dummy' ? hits : 0;
      approx(gain, want, `${label(f)} ${key}: ${hits} hits`, 1e-6);
      done(h);
    }
  }
});

test('逻各斯 through the real match path (seats[].diy → Match board → battleInput → BattleSpec → createBattleFromSpec): his kit, his attack marks its target with 剜魂具辞', async () => {
  const { makeMatch } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const T6 = SLOT[6];
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true, diy: { [T6]: { charId: LOGOS, skillIndex: 0, uniEquipId: null } } }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
  h.toPrep(1);
  h.setStage('act2autochess_m04');
  const m = h.m, ps = h.ps('p_0');
  ps.initDiyStock?.(new Set());
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const t = ps.acquireChess(T6, { source: 'buy' });
  assert.ok(t, 'the piece');
  assert.ok(m.handle('p_0', { t: 'g.move', uid: t.uid, to: { area: 'board', row: 10, col: 7 }, dir: 'RIGHT' }).ok, 'on a ranged tile, facing the spawn');
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'lp', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  b.start();
  while (b.waveT0 == null) b.step();
  const u = b.allyUnits.find((x) => x.kind === 'op' && x.def.charId === LOGOS);
  assert.ok(u && !u.kit.generic && u.skill.id === S1, 'his kit, S1');
  let marked = null;
  b.on('damaged', (c) => { if (c.source === u && c.dmg?.isAttack && c.target.findBuff('logos:soulRend')) marked = c.target; });
  for (let i = 0; i < 30 * 90 && !marked && !b.finished; i++) b.step();
  assert.ok(marked, 'T2: the attacked enemy holds 剜魂具辞');
  assert.equal(b.errors.length, 0, JSON.stringify(b.errors[0]));
});

test('延异视阈 leaves a shot it may not slow or wipe alone (a harpoon, no main effect): the data and the skill', () => {
  const data = JSON.parse(readFileSync(new URL('../../tools/assets/local-enemy-projectiles.json', import.meta.url), 'utf8')).projectiles;
  assert.equal(data.projectile_enemy_achunt_ray.adjust, 0, 'a harpoon');
  assert.equal(data.projectile_enemy_achunt_ray.elim, 0);
  assert.equal(data.projectile_enemy_stmgun.adjust, 0, 'a parabola with no main effect');
  assert.equal(data.projectile_enemy_rockman.adjust, undefined, 'a tracing shot with its main effect');
  const { h, u } = field({ tier: 6, elite: true, skill: 2 });
  const g = h.spawn('enemy_gun', { pos: [10, 7] });
  h.b.applyStatus(g, 'stun', { duration: 99, source: null });
  cast(h, u);
  h.run(0.2);
  const far = { x: u.x + 1.4, y: u.y };
  const free = h.b.addProjectile({ from: far, target: u, speed: 0.01, source: g, maxAge: 99 });
  const fixed = h.b.addProjectile({ from: far, target: u, speed: 0.01, source: g, maxAge: 99, fixed: true, noWipe: true });
  h.step();
  approx(free.moveScale, skillOf(6, true, S3).bb.projectile_move_scale, 'an ordinary shot is slowed');
  approx(fixed.moveScale, 1, 'this one is not');
  h.runUntil(() => !u.skill.active, 40);
  h.step();
  assert.ok(!h.b.projectiles.list.includes(free), 'an ordinary shot is wiped');
  assert.ok(h.b.projectiles.list.includes(fixed), 'this one stays');
  done(h);
});

test('two 延异视阈 on one shot multiply their scales; one ending leaves the other', () => {
  const scale = skillOf(6, true, S3).bb.projectile_move_scale, scale5 = skillOf(5, false, S3).bb.projectile_move_scale;
  const { h, u } = field({ tier: 6, elite: true, skill: 2, others: [{ uid: 2, diy: { slot: SLOT[5], charId: LOGOS, skillIndex: 2, uniEquipId: null }, elite: false, row: 10, col: 6 }] });
  const u2 = h.unit(2);
  const g = h.spawn('enemy_gun', { pos: [10, 7] });
  h.b.applyStatus(g, 'stun', { duration: 99, source: null });
  cast(h, u);
  cast(h, u2);
  h.run(0.2);
  const shot = h.b.addProjectile({ from: { x: u.x + 1.2, y: u.y }, target: u, speed: 0.01, source: g, maxAge: 99 });
  h.step();
  approx(shot.moveScale, scale * scale5, 'both hold it');
  h.b.applyStatus(u2, 'disarm', { duration: 9, source: null });   // (no wipe as it ends)
  u2.skill.end('test');
  h.step();
  approx(shot.moveScale, scale, 'the other still does');
  done(h);
});
