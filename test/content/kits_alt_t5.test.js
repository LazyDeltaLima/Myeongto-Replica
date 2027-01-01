// Tier 5 alternate skills & modules (DESIGN §16 operator loadouts; the `skills` maps of the tier-5 kits, server/sim/content/kits/ops/).
// Every selectable non-default skill of every visible tier-5 chess runs a real battle — normal (Lv4) and elite (Lv7) —
// through the harness with its loadout (`skillIndex` / `moduleId` on the board entry, as a BattleSpec carries them),
// and its signature effect is asserted with numbers from that skill's own blackboard (data/chess.json skills[]).
// Non-default modules are checked where the module changes behaviour (REA-Y, PRI-Y, AFT-Y, FOR-Y, GUA-Y, PUM-Y, FGT-X,
// DEC-X/DEC-Y, SPC-Y, 'none').
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec, chessRec, castNow } from '../helpers/battleHarness.js';
import { getDefaultSource } from '../../server/sim/simdata.js';
import { COLS } from '../../server/sim/constants.js';
import { kitCoverage } from '../../tools/kit-coverage.mjs';
import { done } from '../helpers/opKit.js';

const ds = getDefaultSource();
const raw = (id) => ds.rawChess(id);
/** SkillRecord `skillId` of chess `id` (its level's bb / duration / grid). */
const rec = (id, skillId) => {
  const r = raw(id).skills.find((s) => s.skillId === skillId);
  assert.ok(r, `${id} has ${skillId}`);
  return r;
};
const approx = (a, b, msg = '', rel = 1e-6) => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), `${msg} ${a} ≈ ${b}`);
const dummy = (key, o = {}) => enemyRec({ key, hp: 1e7, speed: 0, ...o });
const ally = (id, o = {}) => chessRec({ id, skill: null, ...o, stats: { maxHp: 10000, atk: 0, def: 0, blockCnt: 0, respawnTime: 5, ...(o.stats || {}) } });
const HOOKS = ['damaged', 'heal', 'hit', 'skillStart', 'skillEnd', 'statusApplied', 'ammoUsed', 'attack', 'death', 'deploy', 'kill'];
/** Battle + one tick (the spawns of t = 0 exist afterwards). */
const run = (o) => makeBattle({ seed: 7, autoFinish: false, timeLimit: 400, hooks: HOOKS, captureNoisy: true, ...o }).step();
/** No more casts (a silence buff): lets a test watch the end of an effect without a recast. */
const mute = (h, u) => h.b.addBuff(u, { key: 'test:mute', flags: { silence: true } });
/** Board entry of chess `id` carrying skill `skillId` (+ extra fields: module, tile). */
const entry = (id, skillId, o = {}) => ({ chessId: id, skillIndex: rec(id, skillId).index, ...o });
/** The unit of chess `id`, asserted to run the selected skill with its hand-authored spec. */
function sel(h, id, skillId) {
  const u = h.unit(id);
  assert.ok(u, `${id} on the board`);
  assert.equal(u.skill.id, skillId, `${id} carries ${skillId}`);
  assert.equal(u.kit.skillSource, 'skills', `${id} ${skillId}: hand-authored spec`);
  return u;
}
const bbOf = (u) => u.def.skill.bb;
const tal = (u, i) => (u.def.raw.talents || []).find((t) => t.index === i)?.bb ?? {};
const dealt = (h, u, f = () => true) => h.hooksOf('damaged').filter((c) => c.source === u && f(c));
/** `tagged` of 无来源 damage: `u` has the credit alone. */
const creditedTag = (h, u, tag, target = null) => h.hooksOf('damaged').filter((c) => c.credit === u && (c.dmg?.tags || []).includes(tag) && (!target || c.target === target));
const tagged = (h, u, tag, target = null) => dealt(h, u, (c) => (c.dmg?.tags || []).includes(tag) && (!target || c.target === target));
const heals = (h, u, f = () => true) => h.hooksOf('heal').filter((c) => c.source === u && f(c));
const attacks = (h, u, f = () => true) => h.hooksOf('attack').filter((c) => c.attacker === u && f(c));
const statuses = (h, key, f = () => true) => h.hooksOf('statusApplied').filter((c) => c.status === key && f(c));
/** Events strictly inside the (first) run of u's skill. */
const during = (h, u, list) => {
  const s0 = h.hooksOf('skillStart').find((c) => c.unit === u)?.t ?? Infinity, s1 = h.hooksOf('skillEnd').find((c) => c.unit === u)?.t ?? Infinity;
  return list.filter((c) => c.t > s0 + 1e-9 && c.t < s1 - 1e-9);
};
const pair = (n) => [`chess_char_5_${n}_a`, `chess_char_5_${n}_b`];
/** Fill SP and run until the skill has been cast. */
function cast(h, u, max = 15) {
  u.skill.gainSp(1000);
  // (a ReplacementSkill — 引星棘刺 S1 — goes out as the unit's next attack: until its strike; a begin clip: until the
  // skill starts as it ends — skills.js _beginCast)
  assert.ok(h.runUntil(() => u.skill.activations > 0 && !u.skill.replacing && !u.skill._begin && !u.skill._spell, max), `${u.defId} ${u.skill.id} cast`);
}

// =================================================================================================================
// coverage

test('tier 5: every selectable skill of every visible chess has a hand-authored spec (normal + elite)', () => {
  const rep = kitCoverage({ tier: 5 });
  assert.equal(rep.summary.chess, 19);
  assert.equal(rep.summary.covered, rep.summary.skills, rep.chess.flatMap((r) => r.skills.filter((s) => !s.covered).map((s) => `${r.name} S${s.index + 1}`)).join(', '));
  assert.equal(rep.summary.chessFullyCovered, rep.summary.chess);
});

// =================================================================================================================
// 圣约送葬人

test('圣约送葬人 S1 遗嘱执行: 8-round ammo (+1 Laterano: himself), skill range, ATK +, ignores def_penetrate_fixed DEF', () => {
  for (const id of pair('01')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy'), enemy_armour: dummy('enemy_armour', { def: 400 }) } },
      units: [entry(id, 'skchr_excu2_1', { row: 10, col: 4 })], enemies: [{ key: 'enemy_dummy', pos: [10, 5] }, { key: 'enemy_armour', pos: [10, 6] }],
    });
    const u = sel(h, id, 'skchr_excu2_1');
    const bb = bbOf(u);
    h.step();
    const atk0 = u.s.atk;
    const e = h.enemy('enemy_armour');
    assert.ok(!u.rangeKeySet.has(10 * COLS + 6), 'the base range does not reach 2 tiles ahead');
    cast(h, u);
    assert.equal(u.skill.kind, 'ammo');
    assert.equal(u.skill.ammoLeft + h.hooksOf('ammoUsed').filter((c) => c.unit === u).length, bb['attack@trigger_time'] + 1, 'ammo + 铳弹共感 (he is Laterano)');
    approx(u.s.atk, atk0 * (1 + bb.atk), id);
    assert.equal(u.s.defIgnoreFlat, bb.def_penetrate_fixed);
    assert.ok(u.rangeKeySet.has(10 * COLS + 6), 'the skill range does');
    assert.ok(h.runUntil(() => dealt(h, u, (c) => c.target === e && c.dmg.isAttack).length > 0, 5));
    const d = dealt(h, u, (c) => c.target === e && c.dmg.isAttack)[0];
    approx(d.amount, u.s.atk - (400 - bb.def_penetrate_fixed), `${id} DEF 400 − ${bb.def_penetrate_fixed}`);
    done(h);
  }
});

test('圣约送葬人 S3 圣约决裁: BAT +0.5 s, ATK + and +attack@atk per bullet, reaper heal ×2, the end hits every attacked enemy for 200 %', () => {
  for (const id of pair('01')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_excu2_3', { row: 10, col: 4 })],
      enemies: [{ key: 'enemy_dummy', pos: [10, 5] }, { key: 'enemy_dummy', pos: [11, 5] }],
    });
    const u = sel(h, id, 'skchr_excu2_3');
    const bb = bbOf(u);
    h.step();
    const atk0 = u.s.atk, iv0 = u.s.interval, heal0 = u.profile.selfHeal;
    cast(h, u);
    approx(u.s.atk, atk0 * (1 + bb.atk + bb['attack@atk'] * (u.findBuff('excu2:verdict')?.stacks ?? 0)), 'ATK');
    approx(u.s.interval, iv0 * (u.base.bat + bb.base_attack_time) / u.base.bat, 'BAT +0.5 s');
    assert.equal(u.profile.selfHeal, heal0 * bb.trait_ratio, 'trait heal ×2');
    assert.ok(h.runUntil(() => h.hooksOf('ammoUsed').filter((c) => c.unit === u).length >= 3, 20));
    const spent = h.hooksOf('ammoUsed').filter((c) => c.unit === u).length;
    assert.equal(u.findBuff('excu2:verdict').stacks, spent);
    approx(u.s.atk, atk0 * (1 + bb.atk + bb['attack@atk'] * spent), 'per-bullet ATK');
    let endAtk = 0;
    h.b.on('ammoUsed', (c) => { if (c.unit === u && c.left <= 0) endAtk = u.s.atk; }, { priority: -50 });
    assert.ok(h.runUntil(() => !u.skill.active, 60));
    const fin = tagged(h, u, 'verdict');
    assert.equal(new Set(fin.map((c) => c.target)).size, 2, 'both attacked enemies');
    for (const c of fin) approx(c.amount, endAtk * bb['attack@final_atk_scale'], 'final 200 %');
    assert.equal(u.profile.selfHeal, heal0, 'heal restored');
    assert.equal(u.findBuff('excu2:verdict'), null, 'stacks reset');
    done(h);
  }
});

test('圣约送葬人 module REA-Y (已知悉): ASPD +12 with ≥ 2 enemies in range (the default REA-X has no such rider)', () => {
  for (const [moduleId, want] of [['uniequip_003_excu2', 12], ['uniequip_002_excu2', 0]]) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [{ chessId: 'chess_char_5_01_b', row: 10, col: 4, moduleId }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 5] }],
    });
    const u = h.unit('chess_char_5_01_b');
    h.run(0.5);
    assert.equal(u.s.aspd, u.base.aspd, 'one enemy');
    h.spawn('enemy_dummy', { pos: [11, 5] });
    h.run(0.5);
    assert.equal(u.s.aspd, u.base.aspd + want, moduleId);
    done(h);
  }
});

test('圣约送葬人 heals 50 per enemy hit with REA-Y or no module, 60 with REA-X (the REA-Y line\'s 12 is its ASPD, GitHub #400)', () => {
  for (const [moduleId, want] of [['uniequip_003_excu2', 50], ['uniequip_002_excu2', 60], ['none', 50]]) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [{ chessId: 'chess_char_5_01_b', row: 10, col: 4, moduleId }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 5] }],
    });
    const u = h.unit('chess_char_5_01_b');
    assert.equal(u.profile.selfHeal, want, moduleId);
    done(h);
  }
});

// =================================================================================================================
// 缇缇

test('缇缇 S1 缓蚀: ATK +, each attack sleeps the target attack@sleep s with attack@prob', () => {
  for (const id of pair('02')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_titi_1', { row: 10, col: 4 })], enemies: [{ key: 'enemy_dummy', pos: [10, 6] }],
    });
    const u = sel(h, id, 'skchr_titi_1');
    const bb = bbOf(u);
    h.step();
    const atk0 = u.s.atk;
    cast(h, u);
    approx(u.s.atk, atk0 * (1 + bb.atk));
    assert.ok(h.runUntil(() => !u.skill.active, 40));
    const n = attacks(h, u, (c) => c.isSkill).length;
    const slept = statuses(h, 'sleep', (c) => c.source === u);
    assert.ok(slept.length > 0 && slept.length < n, `${slept.length} sleeps in ${n} attacks`);
    for (const c of slept) approx(c.duration, bb['attack@sleep']);
    done(h);
  }
});

test('缇缇 S2 封护: no attacks; she and the lowest-HP op in range sleep (invulnerable) until the end; enemies around them sleep; T1 ×talent_scale', () => {
  for (const id of pair('02')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') }, chess: { t_hurt: ally('t_hurt'), t_fine: ally('t_fine') } },
      units: [entry(id, 'skchr_titi_2', { row: 10, col: 4 }), { chessId: 't_hurt', row: 10, col: 6 }, { chessId: 't_fine', row: 11, col: 5 }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 7] }, { key: 'enemy_dummy', pos: [12, 8] }],
    });
    const u = sel(h, id, 'skchr_titi_2');
    const bb = bbOf(u), t0 = tal(u, 0);
    const hurt = h.unit('t_hurt'), fine = h.unit('t_fine');
    const [near, far] = h.b.enemies;
    h.step();
    hurt.hp = hurt.s.maxHp * 0.3;
    fine.hp = fine.s.maxHp * 0.6;
    const atk0 = u.s.atk;
    cast(h, u);
    approx(u.s.atk, atk0 * (1 + bb.atk));
    assert.ok(u.findBuff('titi:ward') && u.s.flags.sleep, 'she sleeps');
    assert.ok(hurt.findBuff('titi:ward') && hurt.s.flags.sleep, 'the lowest-HP op sleeps');
    assert.ok(!fine.findBuff('titi:ward'));
    h.b.dealDamage(null, hurt, { amount: 1e9, type: 'true' });
    assert.ok(hurt.alive, 'asleep = invulnerable');
    h.run(1.2);
    assert.ok(near.s.flags.sleep, 'the enemy next to the ward sleeps');
    assert.ok(!far.s.flags.sleep, 'an enemy far away does not');
    const dream = tagged(h, u, 'titiDream', near);
    assert.ok(dream.length > 0);
    approx(dream.at(-1).amount, u.s.atk * t0.damage_atk_scale * bb.talent_scale, 'T1 ×talent_scale');
    assert.ok(h.runUntil(() => !u.skill.active, 30));
    assert.equal(during(h, u, attacks(h, u)).length, 0, 'no attacks during the skill');
    // …and every 凝固的时光 tick healed a 咒愈师 ally: the official trait buff (`titi_tr`) is ON_AFTER_OUTPUT_DAMAGE, so
    // the heal follows ANY damage she deals. The sim ran the trait from the attack path only and she does not attack at
    // all while this skill runs, so those ticks healed nothing (the same hook gap that left 隐德来希 S2 without heals).
    const dreams = during(h, u, dealt(h, u, (c) => (c.dmg?.tags || []).includes('titiDream')));
    const incHeals = during(h, u, heals(h, u, (c) => (c.opts?.tags || []).includes('incantation')));
    assert.ok(dreams.length > 0, `${dreams.length} 凝固的时光 ticks`);
    assert.equal(incHeals.length, dreams.length, 'one trait heal per tick');
    for (const c of incHeals) {
      approx(c.amount, dreams[0].amount * u.profile.healRatio, 'heal = 50 % of the tick');
      assert.ok([hurt, fine, u].includes(c.target), 'on an ally in her range');
    }
    assert.ok(!u.findBuff('titi:ward') && !hurt.findBuff('titi:ward'), 'both wake at the end');
    done(h);
  }
});

// upstream #906: the S2 skill prefab's GlobalUnique selector sorts HP_RATIO_ASC_HATRED_DES (공식 클라에서 확인) — at the same
// HP ratio the higher 仇恨值 wins: the higher taunt level, then the latest deployed (targeting.js aggroCmp). Until
// 2026-11-07 a tie took the lowest unit id (the earliest deployed).
test('缇缇 S2 封护: an HP-ratio tie goes to the higher 仇恨值 — the latest deployed, a higher taunt first', () => {
  for (const taunt of [0, 1]) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') }, chess: { t_one: ally('t_one'), t_two: ally('t_two') } },
      units: [entry('chess_char_5_02_a', 'skchr_titi_2', { row: 10, col: 4 }), { chessId: 't_one', row: 10, col: 6 }, { chessId: 't_two', row: 11, col: 5 }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 7] }],
    });
    const u = sel(h, 'chess_char_5_02_a', 'skchr_titi_2');
    const [early, late] = [h.unit('t_one'), h.unit('t_two')].sort((a, b) => a.deploySeq - b.deploySeq);
    assert.ok(late.deploySeq > early.deploySeq);
    if (taunt) h.b.addBuff(early, { key: 'test:taunt', persist: true, mods: { taunt } });
    h.step();
    early.hp = early.s.maxHp * 0.5;
    late.hp = late.s.maxHp * 0.5;
    cast(h, u);
    const want = taunt ? early : late;
    assert.equal([early, late].filter((a) => a.findBuff('titi:ward')).length, 1, 'one ward besides her');
    assert.ok(want.findBuff('titi:ward'), taunt ? 'the higher taunt sleeps' : 'the latest deployed sleeps');
    done(h);
  }
});

// =================================================================================================================
// 烛煌

test('烛煌 S1 炙手之援: the highest-max-HP op in range carries a fire aura: atk_scale × ATK arts/s + element_multiplier 灼燃 for 20 s', () => {
  for (const id of pair('03')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') }, chess: { t_big: ally('t_big', { stats: { maxHp: 30000 } }), t_small: ally('t_small') } },
      units: [entry(id, 'skchr_blaze2_1', { row: 10, col: 3 }), { chessId: 't_big', row: 10, col: 5 }, { chessId: 't_small', row: 11, col: 4 }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 6] }],
    });
    const u = sel(h, id, 'skchr_blaze2_1');
    const bb = bbOf(u);
    const big = h.unit('t_big'), small = h.unit('t_small');
    h.step();
    cast(h, u);
    h.strike(u);
    const aura = big.findBuff(`blaze2:aid:${u.id}`);
    assert.ok(aura, 'on the highest max HP op');
    approx(aura.timeLeft, bb.max_duration, 'duration', 0.02);
    assert.ok(!small.findBuff(`blaze2:aid:${u.id}`));
    const e = h.b.enemies[0];
    assert.ok(h.runUntil(() => tagged(h, u, 'blazeAid', e).length >= 4, 5));
    const arts = tagged(h, u, 'blazeAid', e).filter((c) => c.type === 'arts');
    const burn = tagged(h, u, 'blazeAid', e).filter((c) => c.type === 'element');
    approx(arts[0].amount, u.s.atk * bb.atk_scale, 'arts');
    approx(burn[0].amount, arts[0].amount * bb.element_multiplier, '灼燃损伤');
    mute(h, u);
    h.run(bb.max_duration);
    assert.equal(big.findBuff(`blaze2:aid:${u.id}`), null, 'ends');
    done(h);
  }
});

test('烛煌 S2 沸血燎原: BAT +0.9 s, ATK +, 3 targets, −5 % max HP per attack, burning tiles slow −50 % and burn per second', () => {
  for (const id of pair('03')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_blaze2_2', { row: 10, col: 4 })],
      enemies: [{ key: 'enemy_dummy', pos: [10, 5] }, { key: 'enemy_dummy', pos: [9, 5] }, { key: 'enemy_dummy', pos: [11, 5] }, { key: 'enemy_dummy', pos: [10, 6] }],
    });
    const u = sel(h, id, 'skchr_blaze2_2');
    const bb = bbOf(u);
    h.step();
    const atk0 = u.s.atk, iv0 = u.s.interval;
    cast(h, u);
    approx(u.s.atk, atk0 * (1 + bb.atk));
    approx(u.s.interval, iv0 * (u.base.bat + bb.base_attack_time) / u.base.bat, 'BAT +0.9 s');
    assert.ok(h.runUntil(() => attacks(h, u, (c) => c.isSkill).length > 0, 5));
    const a = attacks(h, u, (c) => c.isSkill)[0];
    assert.equal(a.targets.length, bb['attack@max_target']);
    approx(u.hp, u.s.maxHp * (1 - attacks(h, u, (c) => c.isSkill).length * bb['attack@hp_ratio']), 'HP loss per attack', 1e-3);
    const e = a.targets[0];
    h.run(1.3);
    const g = e.findBuff(`blaze2:ground:${u.id}`);
    assert.ok(g, 'standing on a burning tile');
    approx(g.mods.movePct, bb.move_speed);
    const ground = tagged(h, u, 'blazeGround', e);
    const arts = ground.find((c) => c.type === 'arts'), burn = ground.find((c) => c.type === 'element');
    approx(arts.amount, u.s.atk * bb.atk_scale, 'ground arts');
    approx(burn.amount, arts.amount * bb.element_damage_scale, 'ground 灼燃');
    assert.ok(h.runUntil(() => !u.skill.active, 60));
    h.run(0.6);
    assert.equal(e.findBuff(`blaze2:ground:${u.id}`), null, 'the tiles go out with the skill');
    done(h);
  }
});

// blaze2_s_2[on_tile] has one override key and no independentCharacterSource: two of them burn and slow an enemy once
test('烛煌 S2 ×2: one burning-tile buff is on an enemy at a time — its slow and its damage once', () => {
  const [id] = pair('03');
  const h = run({
    defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
    units: [entry(id, 'skchr_blaze2_2', { row: 10, col: 4 }), entry(id, 'skchr_blaze2_2', { row: 9, col: 4 })],
    enemies: [{ key: 'enemy_dummy', pos: [10, 5] }],
  });
  const us = h.allies().filter((x) => x.defId === id);
  assert.equal(us.length, 2);
  h.step();
  for (const u of us) cast(h, u);
  const e = h.enemies()[0], raw = e.base.moveSpeed * e.base.moveRate, bb = bbOf(us[0]);
  assert.ok(h.runUntil(() => us.every((u) => e.findBuff(`blaze2:ground:${u.id}`)), 8), 'on both burning tiles');
  approx(e.s.moveSpeed, Math.max(raw * (1 + bb.move_speed), raw > 0 ? 0.1 : 0), 'slowed once');
  const ticks = () => us.map((u) => tagged(h, u, 'blazeGround', e).filter((c) => c.type === 'arts').length);
  const n0 = ticks();
  h.run(3.05);
  const n = ticks().map((x, i) => x - n0[i]);
  assert.ok(n.includes(0) && Math.max(...n) >= 2, `one of the two burns it (${n})`);
  done(h);
});

// official: the burning tile's BuffToEnemyTileListener validates the enemy (TargetValidator, advanced options, TARGET_FREE
// refused) before blaze2_s_2[on_tile] — docs/rules/sim.md 「阿利斯泰尔 王权号令 장비 줍기」 놓인 장비의 이상 플래그
test('real match path: 烛煌 S2 burning tiles spare a piece of 王权号令 lying on them, the enemy she hit there burns', async () => {
  const { makeMatch, give, legalTileFor, clearPieces, specOf, battleOf } = await import('../match/harness.js');
  const { checkLoadout } = await import('../../shared/protocol.js');
  const { terrainAt } = await import('../../server/sim/content/devices.js');
  const id = 'chess_char_5_03_a';
  const loadout = checkLoadout({ [id]: { skill: rec(id, 'skchr_blaze2_2').index } }, (x) => ds.rawChess(x)).loadout;
  assert.ok(loadout, 'S2 is a legal loadout');
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true, loadout }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
  h.toPrep(4);
  const m = h.m, ps = h.ps('p_0');
  clearPieces(ps);
  give(m, ps, id, 'board', legalTileFor(m, ps, id));
  const spec = specOf(m, ps);
  const b = battleOf(m, spec);
  b.start();
  m.dispose?.();
  const u = b.allyUnits.find((x) => x.def?.charId === 'char_1040_blaze2');
  assert.ok(u, '烛煌 on the field');
  assert.equal(u.skill?.id, 'skchr_blaze2_2');
  b.step();
  // a pinned slime and a piece on the same plain low tiles of her range (no field terrain: 深水区 hurts on its own): she
  // hits the slime, its tile burns under the piece too
  const low = (u.rangeKeys || []).map((k) => [Math.floor(k / COLS), k % COLS])
    .filter(([r, c]) => b.grid.inRect(r, c) && b.grid.isLow(r, c) && !b.unitAt(r, c) && !terrainAt(b, r, c));
  assert.ok(low.length >= 2, 'low tiles in her range');
  const pin = (/** @type {number[]} */ t) => ({ motion: 'WALK', start: t, end: t, steps: [{ t: 'wait', s: 999 }] });
  const pieces = [], slimes = [];
  for (const t of low.slice(0, 3)) {
    pieces.push(b.spawnEnemy('enemy_10029_vtshld', { pos: t, route: pin(t), tag: 'part', countInTotal: false }));
    slimes.push(b.spawnEnemy('enemy_1007_slime', { pos: t, route: pin(t), mods: { speedMul: 0, atkMul: 0, hpMul: 1e3 } }));
  }
  u.skill.gainSp(1000);
  let burnt = false;
  while (b.time < 15 && !b.finished) {
    b.step();
    burnt ||= slimes.some((x) => x?.findBuff(`blaze2:ground:${u.id}`));
    for (const q of pieces) assert.equal(q?.findBuff(`blaze2:ground:${u.id}`) ?? null, null, 'no piece is slowed by a burning tile: op-blaze2.js burnTiles must skip an untargetable enemy (docs/rules/sim.md 놓인 장비의 이상 플래그)');
    b.drainEvents();
  }
  assert.ok(u.skill.activations > 0, 'S2 cast');
  assert.ok(burnt, 'a slime stood on a burning tile');
  assert.ok(pieces.every((q) => q && q.alive && q.stats.taken === 0), 'no piece took burning-tile damage: op-blaze2.js burnTiles must skip an untargetable enemy (docs/rules/sim.md 놓인 장비의 이상 플래그)');
  assert.deepEqual(b.errors, [], 'no handler error');
});

test('烛煌 / 妮芙 module PRI-Y: SP +0.2/s while an enemy in range is in an element burst, and no ×1.1 burst damage', () => {
  for (const [id, moduleId] of [['chess_char_5_03_b', 'uniequip_003_blaze2'], ['chess_char_5_22_b', 'uniequip_003_nymph']]) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [{ chessId: id, row: 10, col: 4, moduleId }], enemies: [{ key: 'enemy_dummy', pos: [10, 6] }],
    });
    const u = h.unit(id);
    const e = h.b.enemies[0];
    h.run(0.5);
    assert.equal(u.s.spRecovery, u.base.spRecovery, 'no burst yet');
    h.b.dealDamage(null, e, { type: 'element', element: 'burn', amount: 5000 });
    h.run(0.5);
    approx(u.s.spRecovery, u.base.spRecovery + tal(u, -1).sp_recovery_per_sec, moduleId);
    approx(h.b.dealDamage(u, e, { amount: 1000, type: 'true' }), 1000, 'PRI-Y: no damage bonus');
    done(h);
  }
});

// =================================================================================================================
// 乌尔比安

test('乌尔比安 S1 必须促成的接触: the anchor flies to the farthest enemy, then hits and drags up to 2 around it, atk_scale × ATK phys each', () => {
  for (const id of pair('05')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_ulpia_1', { row: 10, col: 3 })],
      enemies: [{ key: 'enemy_dummy', pos: [10, 4] }, { key: 'enemy_dummy', pos: [10, 6] }, { key: 'enemy_dummy', pos: [10, 5.3] }, { key: 'enemy_dummy', pos: [9, 9] }],
    });
    const u = sel(h, id, 'skchr_ulpia_1');
    const bb = bbOf(u);
    const [front, far, side, away] = h.b.enemies;
    h.step();
    cast(h, u);
    assert.equal(tagged(h, u, 'anchorPull').length, 0, 'the anchor leaves at the OnAttack frame of Skill_1_Begin');
    h.run(u.skill.castTiming().strike + 0.05);
    assert.equal(tagged(h, u, 'anchorPull').length, 0, 'the anchor is in the air (10 tiles / s)');
    h.run(0.3);
    const pulled = tagged(h, u, 'anchorPull');
    assert.equal(pulled.length, bb.max_target, 'max_target enemies');
    assert.deepEqual(new Set(pulled.map((c) => c.target)), new Set([far, side]), 'the farthest enemy and the one within 0.8 tiles of it (the one before him stands 2 away)');
    for (const c of pulled) approx(c.amount, u.s.atk * bb.atk_scale, 'atk_scale');
    h.run(1.3);   // the net's pull
    assert.ok(far.x < 6 - 0.5 && side.x < 5.3 - 0.3, `dragged towards him (${far.x}, ${side.x})`);
    assert.equal(away.x, 9);
    assert.equal(front.x, 4);
    done(h);
  }
});

const ULPIA_S1_RULE = 'docs/rules/sim.md 「끌어당김은 시간에 걸친다」 날아가는 작살·닻';

test('乌尔比安 S1: the anchor the screen draws is the one on its follow target, ended as that anchor stops (SnsantSkill2ProjectileEffectBehaviour, docs/rules/fx.md 「다른 필드 투사체」)', () => {
  for (const id of pair('05')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_ulpia_1', { row: 10, col: 3 })],
      enemies: [{ key: 'enemy_dummy', pos: [10, 4] }, { key: 'enemy_dummy', pos: [10, 6] }, { key: 'enemy_dummy', pos: [10, 5.3] }],
    });
    const u = sel(h, id, 'skchr_ulpia_1');
    const [, far, side] = h.b.enemies;   // (the one before him in his range, as the first test: caught are the other two)
    h.step();
    h.events.splice(0);
    cast(h, u);
    let anchor = null, stop = null;
    const stops = [];
    for (let i = 0; i < 120; i++) {
      h.step();
      for (const e of h.events.splice(0)) {
        if (e[0] !== 'fx' || e[4]?.id !== u.id) continue;
        if (e[1] === 'anchor') anchor = e[4];
        if (e[1] === 'kitHit' && e[4].k === 'ulpia:s1stop') stops.push(h.b.time);
        if (e[1] === 'netStop') { assert.equal(stop, null, 'one netStop'); stop = { t: h.b.time, sideHeld: !!side.pulled, farHeld: !!far.pulled }; }
      }
    }
    assert.ok(anchor, "the 'anchor' event");
    assert.deepEqual(anchor.foes.slice().sort(), [far.id, side.id].sort(), 'the enemies caught');
    assert.ok(anchor.br > 0.6 && anchor.br < 0.7, 'the block range its follow target is picked by');
    assert.equal(stops.length, 2, 'each anchor still stops with its sound');
    // (its follow target: the nearer of those caught, none in his block range as they leave — NetCatcherProjectile.GetEffectFollowTarget)
    assert.ok(stop && stops.includes(stop.t), `netStop with the stop of an anchor: ${stop?.t} in ${stops}`);
    assert.ok(!stop.sideHeld && stop.farHeld, `it is the anchor on the nearer enemy that stopped, the other still pulling: ${JSON.stringify(stop)}`);
    done(h);
  }
});

test('乌尔比安 S1: the caught enemies are chosen as the cast starts — the target fallen before the throw, the anchor still catches the other where it stood', () => {
  for (const id of pair('05')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_ulpia_1', { row: 10, col: 3 })],
      enemies: [{ key: 'enemy_dummy', pos: [10, 4] }, { key: 'enemy_dummy', pos: [10, 6] }, { key: 'enemy_dummy', pos: [10, 5.3] }],
    });
    const u = sel(h, id, 'skchr_ulpia_1');
    const [front, far, side] = h.b.enemies;
    h.step();
    cast(h, u);
    assert.deepEqual(u.mem.ulpiaNet.foes.map((e) => e.id).sort(), [far.id, side.id].sort(), 'caught as the cast starts');
    h.b.kill(far, null);
    // a third enemy within 0.8 of the fallen target after the cast began is not caught: nobody is chosen again
    const late = h.spawn('enemy_dummy', { pos: [10, 5.8] });
    h.run(u.skill.castTiming().strike + 0.4);
    const pulled = tagged(h, u, 'anchorPull');
    assert.deepEqual(pulled.map((c) => c.target.id), [side.id], `the other caught enemy still gets its anchor (AbilityStandard.DoCastOnTargets: each one alive; ${ULPIA_S1_RULE})`);
    assert.equal(tagged(h, u, 'anchorPull', late).length, 0, `chosen once, as the cast starts (_selectTargetTiming 0; ${ULPIA_S1_RULE})`);
    const anchor = h.eventsOf('fx').filter((e) => e[1] === 'anchor').at(-1);
    assert.ok(anchor && anchor[2] === 6 && anchor[3] === 10, `it flies to where the fallen target stood (${JSON.stringify(anchor)})`);
    h.run(1.3);
    assert.ok(side.x < 5.3 - 0.3, `dragged towards him (${side.x})`);
    assert.equal(front.x, 4);
    done(h);
  }
});

test('乌尔比安 S1: the enemies he blocks are caught first, wherever they stand around the target', () => {
  for (const id of pair('05')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_ulpia_1', { row: 10, col: 3 })],
      enemies: [{ key: 'enemy_dummy', pos: [10.5, 3.2] }, { key: 'enemy_dummy', pos: [9.5, 3.2] }, { key: 'enemy_dummy', pos: [10.5, 3.8] }],
    });
    const u = sel(h, id, 'skchr_ulpia_1');
    const bb = bbOf(u);
    const [a, b, c] = h.b.enemies;
    // he blocks a and b (1 tile apart: outside the anchor's 0.8 of each other); c stands 0.6 from a, beyond his block reach
    h.step();
    assert.deepEqual(u.blocking.map((e) => e.id).sort(), [a.id, b.id].sort(), 'he blocks a and b');
    assert.equal(c.blockedBy, null);
    cast(h, u);
    assert.equal(bb.max_target, 2);
    assert.deepEqual(u.mem.ulpiaNet.foes.map((e) => e.id).sort(), [a.id, b.id].sort(), `BlockedOrAdvancedSelector: the blocked ones first, then the circle (${ULPIA_S1_RULE})`);
    h.run(u.skill.castTiming().strike + 0.3);
    assert.deepEqual(tagged(h, u, 'anchorPull').map((x) => x.target.id).sort(), [a.id, b.id].sort(), 'both anchored');
    done(h);
  }
});

test('乌尔比安 S2 必须维系的界限: never ends; ATK +, max HP +, block +1; T1 heals ×talent_scale', () => {
  for (const id of pair('05')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_ulpia_2', { row: 10, col: 3 })], enemies: [{ key: 'enemy_dummy', pos: [10, 4] }],
    });
    const u = sel(h, id, 'skchr_ulpia_2');
    const bb = bbOf(u), t0 = tal(u, 0);
    h.step();
    const atk0 = u.s.atk, hp0 = u.s.maxHp, blk0 = u.s.blockCnt;
    h.b.dealDamage(null, u, { amount: 10, type: 'true' });
    const before = heals(h, u, (c) => c.target === u).at(-1).amount;
    approx(before, t0.value1 * u.s.healingTakenMul, 'T1 before (× CRU-X healing on the elite)');
    cast(h, u);
    assert.equal(u.skill.kind, 'toggle');
    approx(u.s.atk, atk0 * (1 + bb.atk));
    approx(u.s.maxHp, hp0 * (1 + bb.max_hp));
    assert.equal(u.s.blockCnt, blk0 + bb.block_cnt);
    h.b.dealDamage(null, u, { amount: 10, type: 'true' });
    approx(heals(h, u, (c) => c.target === u).at(-1).amount, t0.value1 * bb.talent_scale * u.s.healingTakenMul, 'T1 ×talent_scale');
    h.run(120);
    assert.ok(u.skill.active, 'duration unlimited');
    done(h);
  }
});

// =================================================================================================================
// 隐德来希

test('隐德来希 S1 玫影觅迹: the next attack hits twice at atk_scale × ATK', () => {
  for (const id of pair('06')) {
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [entry(id, 'skchr_etlchi_1', { row: 10, col: 4 })], enemies: [{ key: 'enemy_dummy', pos: [10, 5] }] });
    const u = sel(h, id, 'skchr_etlchi_1');
    const bb = bbOf(u);
    h.step();
    cast(h, u);
    assert.ok(h.runUntil(() => dealt(h, u, (c) => c.dmg.isSkill && c.dmg.isAttack).length >= 2, 5));
    const hits = dealt(h, u, (c) => c.dmg.isSkill && c.dmg.isAttack);
    assert.equal(new Set(hits.map((c) => c.dmg.attackId)).size, 1, 'one attack');
    assert.equal(hits.length, 2, 'two hits');
    for (const c of hits) approx(c.amount, u.s.atk * bb.atk_scale);
    done(h);
  }
});

test('隐德来希 S2 绯红壁合: no attacks; blood sickles on her and on the ground ally with enemies around cut every 0.5 s', () => {
  for (const id of pair('06')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') }, chess: { t_g: ally('t_g'), t_idle: ally('t_idle') } },
      units: [entry(id, 'skchr_etlchi_2', { row: 10, col: 4 }), { chessId: 't_g', row: 12, col: 7 }, { chessId: 't_idle', row: 10, col: 3 }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 5] }, { key: 'enemy_dummy', pos: [12, 8] }, { key: 'enemy_dummy', pos: [9, 9] }],
    });
    const u = sel(h, id, 'skchr_etlchi_2');
    const bb = bbOf(u);
    const [mine, other, none] = h.b.enemies;
    h.step();
    cast(h, u);
    assert.deepEqual(u.mem.sickles.map((a) => a.defId), [u.defId, 't_g']);
    assert.ok(h.runUntil(() => !u.skill.active, 30));
    assert.equal(during(h, u, attacks(h, u)).length, 0, 'no attacks');
    for (const e of [mine, other]) {
      const cuts = tagged(h, u, 'bloodSickle', e);
      assert.ok(Math.abs(cuts.length - rec(id, 'skchr_etlchi_2').duration / bb.interval) <= 1, `${cuts.length} cuts`);
      approx(cuts[0].amount, u.s.atk * bb.atk_scale);
    }
    assert.equal(tagged(h, u, 'bloodSickle', none).length, 0);
    done(h);
  }
});

test('隐德来希 S2 绯红壁合: every 血镰 cut heals the 收割者 trait (每攻击到一个敌人回复自身50生命)', () => {
  for (const id of pair('06')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_etlchi_2', { row: 10, col: 4 })],
      enemies: [{ key: 'enemy_dummy', pos: [10, 5] }],
    });
    const u = sel(h, id, 'skchr_etlchi_2');
    h.step();
    cast(h, u);
    u.hp = u.s.maxHp * 0.4; // wounded (and above 重盈's 25 %), so every heal shows
    const hp0 = u.hp, t0 = h.b.time;
    h.run(3);
    const cuts = tagged(h, u, 'bloodSickle').filter((c) => c.t > t0 + 1e-9);
    const healed = heals(h, u, (c) => c.target === u && c.t > t0 + 1e-9);
    assert.ok(cuts.length >= 5, `${cuts.length} cuts`);
    assert.equal(healed.length, cuts.length, 'one trait heal per cut (the trait fires on every damage she outputs)');
    for (const c of healed) approx(c.amount, u.profile.selfHeal, 'per-hit heal = the trait 生命值');
    approx(u.hp - hp0, healed.length * u.profile.selfHeal, 'HP restored');
    done(h);
  }
});

test('隐德来希 S2 绯红壁合: the 收割者 heal is capped by the block count per cut (最大生效数等于阻挡数)', () => {
  const h = run({
    defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
    units: [entry('chess_char_5_06_a', 'skchr_etlchi_2', { row: 10, col: 4 })],
    enemies: [{ key: 'enemy_dummy', pos: [10, 5] }, { key: 'enemy_dummy', pos: [9, 4] }, { key: 'enemy_dummy', pos: [11, 4] }],
  });
  const u = sel(h, 'chess_char_5_06_a', 'skchr_etlchi_2');
  h.step();
  cast(h, u);
  u.hp = u.s.maxHp * 0.4;
  const hp0 = u.hp, t0 = h.b.time;
  h.run(3);
  const cuts = tagged(h, u, 'bloodSickle').filter((c) => c.t > t0 + 1e-9);
  const healed = heals(h, u, (c) => c.target === u && c.t > t0 + 1e-9);
  const ticks = cuts.length / 3; // three enemies stand in the sickle's ring
  assert.ok(ticks >= 5 && Number.isInteger(ticks), `${cuts.length} cuts over ${ticks} ticks`);
  assert.equal(healed.length, ticks * Math.max(1, u.s.blockCnt), `${healed.length} heals (阻挡数 ${u.s.blockCnt})`);
  for (const c of healed) approx(c.amount, u.profile.selfHeal, 'per-hit heal');
  approx(u.hp - hp0, healed.length * u.profile.selfHeal, 'HP restored');
  done(h);
});

test('隐德来希 module REA-Y (玫瑰色故事集): ASPD +12 with ≥ 2 enemies in range', () => {
  const h = run({
    defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
    units: [{ chessId: 'chess_char_5_06_b', row: 10, col: 4, moduleId: 'uniequip_003_etlchi' }],
    enemies: [{ key: 'enemy_dummy', pos: [10, 5] }],
  });
  const u = h.unit('chess_char_5_06_b');
  h.run(0.5);
  assert.equal(u.s.aspd, u.base.aspd);
  h.spawn('enemy_dummy', { pos: [11, 5] });
  h.run(0.5);
  assert.equal(u.s.aspd, u.base.aspd + u.def.traitBb.attack_speed);
  assert.equal(u.profile.selfHeal, u.def.traitBb.value, 'reaper heal back to 50');
  done(h);
});

// =================================================================================================================
// 史尔特尔

test('史尔特尔 S1 烈焰魔剑: next attack atk_scale × ATK; a kill refills the SP at once', () => {
  for (const id of pair('07')) {
    const h = run({
      defs: { enemies: { enemy_weak: dummy('enemy_weak', { hp: 100 }), enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_surtr_1', { row: 10, col: 4 })],
    });
    const u = sel(h, id, 'skchr_surtr_1');
    const bb = bbOf(u);
    u.skill.gainSp(1000);
    const w = h.spawn('enemy_weak', { pos: [10, 5] });
    assert.ok(h.runUntil(() => !w.alive, 5), 'the skill hit kills');
    assert.equal(u.skill.activations, 1);
    assert.ok(dealt(h, u, (c) => c.target === w)[0].dmg.isSkill, 'by the skill');
    assert.ok(u.skill.ready, 'SP refilled');
    const e = h.spawn('enemy_dummy', { pos: [10, 5] });
    assert.ok(h.runUntil(() => dealt(h, u, (c) => c.target === e && c.dmg.isSkill).length > 0, 5), 'next attack is the skill again');
    approx(dealt(h, u, (c) => c.target === e && c.dmg.isSkill)[0].amount, u.s.atk * bb.atk_scale);
    assert.ok(!u.skill.ready, 'no kill: no refill');
    done(h);
  }
});

test('史尔特尔 S2 熔核巨影: ATK +, range +1, 2 targets; a lone target takes ×critical atk_scale', () => {
  for (const id of pair('07')) {
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [entry(id, 'skchr_surtr_2', { row: 10, col: 4 })], enemies: [{ key: 'enemy_dummy', pos: [10, 5] }] });
    const u = sel(h, id, 'skchr_surtr_2');
    const bb = bbOf(u);
    h.step();
    const atk0 = u.s.atk;
    cast(h, u);
    approx(u.s.atk, atk0 * (1 + bb.atk));
    assert.ok(u.rangeKeySet.has(10 * COLS + 6), 'range +1');
    assert.equal(h.b.effectiveProfile(u).maxTargets, bb['attack@max_target']);
    const [e1] = h.b.enemies;
    assert.ok(h.runUntil(() => dealt(h, u, (c) => c.dmg.isSkill && c.dmg.isAttack).length > 0, 5));
    approx(dealt(h, u, (c) => c.dmg.isSkill && c.dmg.isAttack)[0].amount, u.s.atk * bb['attack@surtr_s_2[critical].atk_scale'], 'lone target');
    const e2 = h.spawn('enemy_dummy', { pos: [10, 6] });
    const k = dealt(h, u).length;
    assert.ok(h.runUntil(() => dealt(h, u, (c) => c.target === e2 && c.dmg.isAttack).length > 0, 5));
    for (const c of dealt(h, u).slice(k).filter((c) => c.dmg.isAttack)) approx(c.amount, u.s.atk, 'two targets: plain ATK');
    assert.ok(e1.alive);
    done(h);
  }
});

test('史尔特尔 module AFT-Y (旅游必需品): blocked enemies are 法术脆弱 +10 %; no ASPD +8 unblocking', () => {
  const h = run({
    defs: { enemies: { enemy_walk: enemyRec({ key: 'enemy_walk', hp: 1e7, speed: 1 }) } },
    units: [{ chessId: 'chess_char_5_07_b', row: 9, col: 5, moduleId: 'uniequip_003_surtr' }], enemies: [{ key: 'enemy_walk', route: 0 }],
  });
  const u = h.unit('chess_char_5_07_b');
  h.run(0.5);
  assert.equal(u.s.aspd, u.base.aspd, 'no AFT-X rider');
  const e = h.b.enemies[0];
  assert.ok(h.runUntil(() => e.blockedBy === u, 20));
  h.run(0.5);
  const f = e.buffs.find((b) => (b.status ?? b.key) === 'artsFragile');
  assert.ok(f, '法术脆弱');
  approx(e.s.artsTakenMul, u.def.traitBb.damage_scale);
  done(h);
});

// =================================================================================================================
// 号角

test('号角 S1 照明榴弹 (自动触发 ⇒ DEFAULT): the next ranged shot deals atk_scale × ATK, splashes projectile_range and lights the impact', () => {
  for (const id of pair('08')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_horn_1', { row: 10, col: 2 })],
      enemies: [{ key: 'enemy_dummy', pos: [10, 6] }, { key: 'enemy_dummy', pos: [11.6, 6] }],
    });
    const u = sel(h, id, 'skchr_horn_1');
    const bb = bbOf(u);
    const [e1, e2] = h.b.enemies;
    h.step();
    u.skill.gainSp(1000);
    assert.equal(u.skill.rule, 'DEFAULT', 'an AUTO skill takes no 技能策略 (the 重装 row is for MANUAL skills)');
    assert.ok(h.runUntil(() => dealt(h, u, (c) => c.dmg.isSkill && c.target === e1).length > 0, 5), 'her next shot, no hit needed');
    u.skill.charges = 0; // (no further flare in the window below: it would light the targets again)
    u.skill.spCostMul = 1000;
    approx(dealt(h, u, (c) => c.dmg.isSkill && c.target === e1)[0].amount, u.s.atk * bb.atk_scale, 'atk_scale');
    assert.ok(dealt(h, u, (c) => c.dmg.isSkill && c.target === e2).length > 0, `the splash reaches 1.6 tiles (${bb.projectile_range})`);
    h.run(0.5);
    assert.ok(e1.findBuff('reveal') && e2.findBuff('reveal'), 'lit');
    h.run(bb.projectile_delay_time + 0.5);
    assert.ok(!e1.findBuff('reveal'), 'the light fades');
    done(h);
  }
});

test('号角 S2 暴风号令: cast with an enemy in range (the 重装 row TAKE_DAMAGE); 10 rounds of attack@s2.atk_scale × ATK splash; the second half adds magic_atk_scale × ATK arts (过载)', () => {
  for (const id of pair('08')) {
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [entry(id, 'skchr_horn_2', { row: 10, col: 2 })], enemies: [{ key: 'enemy_dummy', pos: [10, 6] }] });
    const u = sel(h, id, 'skchr_horn_2');
    const bb = bbOf(u);
    const e = h.b.enemies[0];
    h.step();
    // the official 重装 row TAKE_DAMAGE (maintainer decision 2026-10-28): cast with an enemy in range, at the 0.2 s pass
    assert.equal(u.skill.rule, 'TAKE_DAMAGE');
    u.skill.gainSp(1000);
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 3), 'cast with the enemy in range');
    assert.equal(h.hooksOf('skillStart').find((c) => c.unit === u).reason, 'TAKE_DAMAGE');
    assert.ok(!h.hooksOf('damaged').some((c) => c.target === u), 'no hit needed');
    assert.equal(u.skill.kind, 'ammo');
    assert.equal(u.skill.ammoLeft + h.hooksOf('ammoUsed').filter((c) => c.unit === u).length, bb['attack@s2.trigger_time']);
    assert.ok(h.runUntil(() => !u.skill.active, 60));
    h.run(1);
    const shots = dealt(h, u, (c) => c.dmg.isSkill && c.dmg.isAttack && c.target === e && c.type === 'phys');
    assert.equal(shots.length, bb['attack@s2.trigger_time']);
    for (const c of shots) approx(c.amount, u.s.atk * bb['attack@s2.atk_scale']);
    const over = tagged(h, u, 'hornOverload', e);
    assert.equal(over.length, bb['attack@s2.trigger_time'] / 2, 'second half');
    for (const c of over) approx(c.amount, u.s.atk * bb['attack@s2.magic_atk_scale']);
    assert.ok(over[0].t > shots[bb['attack@s2.trigger_time'] / 2 - 1].t, 'after the first half');
    done(h);
  }
});

test('号角 S2 过载 counts the activation\'s bullets (extra ones included) and lasts to the end (official BasicSkill overload)', () => {
  const id = 'chess_char_5_08_a';
  const shotsOf = (refill) => {
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [entry(id, 'skchr_horn_2', { row: 10, col: 2 })], enemies: [{ key: 'enemy_dummy', pos: [10, 6] }] });
    const u = sel(h, id, 'skchr_horn_2');
    const n = bbOf(u)['attack@s2.trigger_time'];
    // 拉特兰's extra bullets at the start: the total is n + 2
    h.b.on('skillStart', (c) => { if (c.unit === u) u.skill.addAmmo(2); });
    // a refill while overloaded lifts the bullets left above half: the skill stays overloaded
    if (refill) h.b.on('ammoUsed', (c) => { if (c.unit === u && c.left === 2 && !u.mem.refilled) { u.mem.refilled = true; u.skill.addAmmo(n); } });
    cast(h, u);
    assert.ok(h.runUntil(() => !u.skill.active, 90));
    h.run(1);
    const e = h.b.enemies[0];
    const shots = dealt(h, u, (c) => c.dmg.isSkill && c.dmg.isAttack && c.target === e && c.type === 'phys');
    const over = tagged(h, u, 'hornOverload', e);
    const fx = h.eventsOf('fx').filter((f) => f[1] === 'overload' && f[4].id === u.id);
    done(h);
    return { n, shots: shots.length, over: over.length, fx: fx.length, firstOver: shots.findIndex((s) => s.t >= over[0].t - 1e-9) };
  };
  const a = shotsOf(false);
  assert.equal(a.shots, a.n + 2);
  assert.equal(a.over, (a.n + 2) / 2, 'half of n + 2 bullets: from shot n / 2 + 2');
  assert.equal(a.fx, 1);
  const b = shotsOf(true);
  assert.equal(b.shots, 2 * a.n + 2);
  assert.equal(b.over, b.shots - (a.n + 2) / 2, 'every shot after the overload, the refilled ones too');
  assert.equal(b.fx, 1, 'overloads once');
});

test('号角 module FOR-Y (旧日新装): ASPD +10 while not blocking; no ×1.1 vs blocked', () => {
  const h = run({
    defs: { enemies: { enemy_walk: enemyRec({ key: 'enemy_walk', hp: 1e7, speed: 1 }) } },
    units: [{ chessId: 'chess_char_5_08_b', row: 9, col: 5, moduleId: 'uniequip_003_horn' }], enemies: [{ key: 'enemy_walk', route: 0, time: 3 }],
  });
  const u = h.unit('chess_char_5_08_b');
  h.run(0.5);
  assert.equal(u.s.aspd, u.base.aspd + tal(u, -1).attack_speed);
  assert.ok(!u.profile.calcMul, 'no FOR-X blocked bonus');
  assert.ok(h.runUntil(() => u.blocking.length > 0, 30));
  h.run(0.5);
  assert.equal(u.s.aspd, u.base.aspd, 'blocking');
  done(h);
});

// =================================================================================================================
// 铃兰

test('铃兰 S1 全力以赴: ATK +, ASPD + for the duration; S2 儿时的舞乐: toggle ATK +, 2 targets', () => {
  for (const id of pair('10')) {
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [entry(id, 'skchr_lisa_1', { row: 10, col: 4 })], enemies: [{ key: 'enemy_dummy', pos: [10, 5] }] });
    const u = sel(h, id, 'skchr_lisa_1');
    const bb = bbOf(u);
    h.step();
    const atk0 = u.s.atk, aspd0 = u.s.aspd;
    cast(h, u);
    approx(u.s.atk, atk0 * (1 + bb.atk));
    assert.equal(u.s.aspd, aspd0 + bb.attack_speed);
    h.run(rec(id, 'skchr_lisa_1').duration + 0.5);
    assert.equal(u.s.aspd, aspd0, 'ends');
    done(h);

    const g = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [entry(id, 'skchr_lisa_2', { row: 10, col: 4 })], enemies: [{ key: 'enemy_dummy', pos: [10, 5] }, { key: 'enemy_dummy', pos: [10, 6] }] });
    const v = sel(g, id, 'skchr_lisa_2');
    const b2 = bbOf(v);
    g.step();
    const a0 = v.s.atk;
    cast(g, v);
    assert.equal(v.skill.kind, 'toggle');
    approx(v.s.atk, a0 * (1 + b2.atk));
    assert.ok(g.runUntil(() => attacks(g, v, (c) => c.isSkill).length > 0, 5));
    assert.equal(attacks(g, v, (c) => c.isSkill)[0].targets.length, b2['attack@max_target']);
    g.run(200);
    assert.ok(v.skill.active, 'duration unlimited');
    done(g);
  }
});

test('铃兰 module DEC-Y (孩子们): longer 停顿 (1.2 s) and no SP rider', () => {
  const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [{ chessId: 'chess_char_5_10_b', row: 10, col: 4, moduleId: 'uniequip_003_lisa' }], enemies: [{ key: 'enemy_dummy', pos: [10, 5] }] });
  const u = h.unit('chess_char_5_10_b');
  assert.ok(h.runUntil(() => statuses(h, 'sluggish', (c) => c.source === u).length > 0, 5));
  approx(statuses(h, 'sluggish', (c) => c.source === u)[0].duration, u.def.traitBb.sluggish);
  assert.equal(u.findBuff('lisa:module'), null);
  done(h);
});

// =================================================================================================================
// 塞雷娅

test('塞雷娅 S1 急救 (自动触发, at her attack: an ally of the area at ≤ half HP): that attack heals the lowest such ally for heal_scale × ATK instead', () => {
  for (const id of pair('11')) {
    // PRTS 备注 "此技能仅在周围有符合血量条件的友方单位时可触发，触发时会替换当次攻击"; "血量小于等于一半" (PRTS 修正)
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') }, chess: { t_low: ally('t_low'), t_mid: ally('t_mid') } },
      units: [entry(id, 'skchr_demkni_1', { row: 10, col: 4 }), { chessId: 't_low', row: 11, col: 3 }, { chessId: 't_mid', row: 9, col: 4 }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 4] }],
    });
    const u = sel(h, id, 'skchr_demkni_1');
    const bb = bbOf(u), tb = u.def.traitBb;
    const low = h.unit('t_low'), mid = h.unit('t_mid');
    const e = h.b.enemies[0];
    h.step();
    low.hp = low.s.maxHp * 0.3;
    mid.hp = mid.s.maxHp * 0.45;
    u.skill.gainSp(1000);
    assert.ok(h.runUntil(() => heals(h, u, (c) => c.target === low).length > 0, 10));
    const first = heals(h, u, (c) => c.target === low)[0];
    assert.ok(first.amount > 0 && heals(h, u)[0] === first, 'the first heal goes to the lowest ratio');
    approx(first.amount, u.s.atk * bb.heal_scale * (tb.heal_scale && tb.hp_ratio != null ? tb.heal_scale : 1), 'heal_scale (× GUA-X below 50 % on the elite)', 1e-3);
    const start = h.hooksOf('skillStart').find((x) => x.unit === u);
    assert.equal(start.reason, 'DEFAULT');
    assert.equal(dealt(h, u, (c) => c.target === e && c.t === start.t).length, 0, 'the heal replaced the attack of that moment');
    assert.ok(heals(h, u).every((c) => c.t >= start.t), 'only skill heals: she has no heal of her own');
    done(h);
  }
});

test('塞雷娅 S3 钙质化: allies in the area heal attack@heal_scale × ATK/s; enemies there take arts ×damage_scale and move −60 %', () => {
  for (const id of pair('11')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy', { atk: 100, bat: 1 }) }, chess: { t_a: ally('t_a') } }, // 重装: TAKE_DAMAGE
      units: [entry(id, 'skchr_demkni_3', { row: 10, col: 4 }), { chessId: 't_a', row: 10, col: 6 }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 4] }, { key: 'enemy_dummy', pos: [9, 6] }, { key: 'enemy_dummy', pos: [12, 9] }],
    });
    const u = sel(h, id, 'skchr_demkni_3');
    const bb = bbOf(u);
    const a = h.unit('t_a');
    const [e1, e2, out] = h.b.enemies;
    h.step();
    a.hp = a.s.maxHp * 0.6;
    cast(h, u);
    h.run(1.2);
    for (const e of [e1, e2]) {
      const b = e.findBuff('saria:calcify');
      assert.ok(b, 'debuffed in the area');
      approx(e.s.artsTakenMul, bb['demkni_s_3.damage_scale']);
      approx(b.mods.moveMul, 1 + bb['demkni_s_3.move_speed']);
    }
    assert.equal(out.findBuff('saria:calcify'), null, 'outside the area');
    const hh = heals(h, u, (c) => c.target === a);
    assert.ok(hh.length >= 1);
    approx(hh[0].amount, u.s.atk * bb['attack@heal_scale']);
    done(h);
  }
});

// docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 SP 지급 「사리아 정신 회복」: the SP goes with the heal modifier, whatever it
// restores, and her heals go to the allies taken as the cast starts
test('塞雷娅 精神回复 gives its SP with every heal she sends, also one that restores nothing: S2 and S3 heal the allies taken at the cast', () => {
  const sp = (id) => chessRec({ id, stats: { maxHp: 10000, atk: 0, def: 0, blockCnt: 0, respawnTime: 5 }, skill: { spCost: 100, initSp: 0 } });
  const defs = { chess: { t_a: sp('t_a'), t_b: sp('t_b'), t_c: sp('t_c') } };
  const others = [{ chessId: 't_a', row: 10, col: 5 }, { chessId: 't_b', row: 11, col: 4 }, { chessId: 't_c', row: 9, col: 4 }];
  const gains = (h, x) => h.hooksOf('spGain').filter((c) => c.unit === x && c.reason === 'talent');
  for (const id of pair('11')) {
    // S2: `a` is healed by someone else before the strike, `b` turns 禁疗 before it, `c` is hurt only after the cast
    const h = run({ defs, units: [{ chessId: id, row: 10, col: 4 }, ...others], hooks: [...HOOKS, 'spGain'] });
    const u = h.unit(id), a = h.unit('t_a'), b = h.unit('t_b'), c = h.unit('t_c');
    assert.equal(u.skill.id, 'skchr_demkni_2');
    const t1 = tal(u, 1);
    assert.ok(t1.sp > 0);
    a.hp = b.hp = 5000;
    assert.ok(h.runUntil(() => u.skill.activations > 0 && !u.skill._spell, 12));
    a.hp = a.s.maxHp;
    h.b.addBuff(b, { key: 'test:noheal', flags: { noHeal: true } });
    c.hp = 5000;
    h.run(u.skill.castTiming().strike + 0.1);
    assert.equal(heals(h, u, (x) => x.target === a).length, 1, 'S2: the ally taken at the cast is healed though it is full by then');
    assert.equal(gains(h, a).length, 1, 'S2: +SP with a heal that restores nothing');
    assert.equal(gains(h, a)[0].amount, t1.sp);
    assert.equal(b.hp, 5000, '禁疗 refuses the heal');
    assert.equal(gains(h, b).length, 1, 'S2: +SP with a heal the target\'s 禁疗 refuses');
    assert.equal(c.hp, 5000, 'S2: an ally hurt after the cast started is not one of its targets');
    assert.equal(gains(h, c).length, 0);
    done(h);
    // S3: the pulse takes the injured allies, heals them 1 s later, then takes the injured allies again
    const g = run({ defs, units: [entry(id, 'skchr_demkni_3', { row: 10, col: 4 }), ...others], hooks: [...HOOKS, 'spGain'] });
    const v = sel(g, id, 'skchr_demkni_3'), a3 = g.unit('t_a'), c3 = g.unit('t_c');
    a3.hp = 5000;
    v.skill.gainSp(1000);
    castNow(v.skill, 'test');
    assert.ok(v.skill.active);
    const t0 = g.b.time;
    g.run(0.5);
    a3.hp = a3.s.maxHp;
    c3.hp = 5000;
    g.run(0.7);
    assert.equal(heals(g, v, (x) => x.target === a3).length, 1, 'S3: the ally taken 1 s ago is healed though it is full by then');
    assert.equal(gains(g, a3).length, 1, 'S3: +SP with a heal that restores nothing');
    assert.equal(c3.hp, 5000, 'S3: an ally hurt during the cast waits for the next one');
    g.run(1);
    const hc = heals(g, v, (x) => x.target === c3);
    assert.equal(hc.length, 1);
    approx(hc[0].t - t0, 2, 'S3: the next cast starts as the first heal lands', 0.04);
    assert.equal(gains(g, c3).length, 1);
    assert.equal(heals(g, v, (x) => x.target === a3).length, 1, 'S3: a full ally is not taken again');
    done(g);
  }
});

test('塞雷娅 module GUA-Y (科技新星): damage taken −15 %; the S2 auto-cast only runs for S2', () => {
  const h = run({ units: [{ chessId: 'chess_char_5_11_b', row: 10, col: 4, moduleId: 'uniequip_003_demkni' }] });
  const u = h.unit('chess_char_5_11_b');
  h.step();
  approx(h.b.dealDamage(null, u, { amount: 1000, type: 'true' }), 1000 * (1 - u.def.traitBb.damage_resistance));
  done(h);
  const g = run({ defs: { chess: { t_a: ally('t_a') } }, units: [entry('chess_char_5_11_a', 'skchr_demkni_3', { row: 10, col: 4 }), { chessId: 't_a', row: 10, col: 5 }] });
  const v = g.unit('chess_char_5_11_a');
  g.step();
  g.unit('t_a').hp = 1000;
  v.skill.gainSp(1000);
  g.run(2);
  assert.equal(v.skill.activations, 0, 'S3 is not cast by the S2 injured-ally rule (no enemy in range)');
  done(g);
});

// =================================================================================================================
// 夕

test('夕 S2 泼墨淋漓: skill range, ATK/ASPD +, one hit on every enemy in range (no splash), ×damage_scale below half HP', () => {
  for (const id of pair('12')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_dusk_2', { row: 10, col: 3 })],
      enemies: [{ key: 'enemy_dummy', pos: [10, 6] }, { key: 'enemy_dummy', pos: [9, 4] }, { key: 'enemy_dummy', pos: [11, 5] }],
    });
    const u = sel(h, id, 'skchr_dusk_2');
    const bb = bbOf(u);
    const [far, e2, low] = h.b.enemies;
    h.step();
    low.hp = low.s.maxHp * 0.4;
    const atk0 = u.s.atk, aspd0 = u.s.aspd;
    cast(h, u);
    approx(u.s.atk, atk0 * (1 + bb.atk));
    assert.equal(u.s.aspd, aspd0 + bb.attack_speed);
    assert.ok(h.runUntil(() => attacks(h, u, (c) => c.isSkill).length > 0, 5));
    h.run(1);
    const first = dealt(h, u, (c) => c.dmg.isSkill && c.dmg.isAttack);
    const id0 = first[0].dmg.attackId;
    const one = first.filter((c) => c.dmg.attackId === id0);
    assert.deepEqual(new Set(one.map((c) => c.target)), new Set([far, e2, low]), 'every enemy in range (col 6 = skill range)');
    assert.equal(one.length, 3, 'one hit each, no splash');
    approx(one.find((c) => c.target === far).amount, u.s.atk);
    approx(one.find((c) => c.target === low).amount, u.s.atk * bb.damage_scale, 'below half HP');
    done(h);
  }
});

test('夕 S3 写意胜形: BAT +0.4 s, ATK +, splash 1.7; every attack summons 小自在 on the target\'s tile — the one standing there is refreshed (full HP, 25 s), the others stay', () => {
  for (const id of pair('12')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_dusk_3', { row: 10, col: 3 })],
      enemies: [{ key: 'enemy_dummy', pos: [10, 5] }, { key: 'enemy_dummy', pos: [11.4, 5] }],
    });
    const u = sel(h, id, 'skchr_dusk_3');
    const bb = bbOf(u), t1 = tal(u, 1);
    const [e1, e2] = h.b.enemies;
    const atk0 = u.s.atk, iv0 = u.s.interval;
    cast(h, u);
    approx(u.s.atk, atk0 * (1 + bb.atk));
    approx(u.s.interval, iv0 * (u.base.bat + bb.base_attack_time) / u.base.bat, 'BAT +0.4 s');
    assert.ok(h.runUntil(() => dealt(h, u, (c) => c.dmg.isSkill && c.dmg.isSplash && c.target === e2).length > 0, 8), 'splash 1.7 reaches 1.4 tiles');
    const toks = () => h.b.allyUnits.filter((x) => x.kind === 'token' && x.alive && x.defId === 'token_10015_dusk_drgn');
    h.b.kill(e2, null); // (the unblocked one, attacked first: it has a 小自在 of its own by now)
    const tk = toks().find((x) => x.tileR === 10 && x.tileC === 5);
    assert.ok(tk, 'one on the first target\'s tile');
    tk.hp = 100;
    const before = tk.mem.duskUntil;
    assert.ok(h.runUntil(() => tk.mem.duskUntil > before, 8), 'an attack on its tile refreshes it');
    approx(tk.mem.duskUntil - h.b.time, t1['attack@tokenduration'], '25 s anew', 0.2);
    assert.equal(tk.hp, tk.s.maxHp, 'full HP, whatever its 禁疗 (dusk_token_overlay)');
    // the target leaves: the next attack lands on another tile → a second 小自在 there, the first stays on its own time
    // (the official spawn checks no deploy limit: docs/rules/sim.md 「죽음인 퇴장과 조용한 퇴장」)
    h.b.kill(e1, null);
    const e3 = h.spawn('enemy_dummy', { pos: [9, 6] });
    assert.ok(h.runUntil(() => toks().some((x) => x.tileR === 9 && x.tileC === 6), 8), 'another one on the new target');
    assert.ok(tk.alive && e3.alive && tk.tileR === 10 && tk.tileC === 5);
    mute(h, u);
    assert.ok(h.runUntil(() => !u.skill.active, 70));
    const until = tk.mem.duskUntil;
    h.run(until - h.b.time + 0.2);
    assert.equal(tk.alive, false, 'expires 25 s after the last refresh');
    done(h);
  }
});

test('夕 S3 写意胜形: unblocked enemies first (the blocked one is attacked only without another choice)', () => {
  const h = run({
    defs: { enemies: { enemy_walk: enemyRec({ key: 'enemy_walk', hp: 1e7, speed: 1 }), enemy_dummy: dummy('enemy_dummy') }, chess: { t_block: ally('t_block', { stats: { blockCnt: 1 } }) } },
    // (the blocker at col 4: the walker stops 0.71 tile in front of it — block radius, user playtest #5 — on col 5,
    // inside 夕's 3-column range)
    units: [entry('chess_char_5_12_a', 'skchr_dusk_3', { row: 10, col: 3 }), { chessId: 't_block', row: 9, col: 4 }],
    enemies: [{ key: 'enemy_walk', route: 0 }, { key: 'enemy_dummy', pos: [10, 6] }],
  });
  const u = h.unit('chess_char_5_12_a');
  const [walker, free] = h.b.enemies;
  assert.ok(h.runUntil(() => walker.blockedBy != null, 20), 'blocked by t_block');
  const k = attacks(h, u).length;
  assert.ok(h.runUntil(() => attacks(h, u).length > k, 8));
  assert.equal(attacks(h, u)[k].targets[0], walker, 'default order: the blocked walker is nearer the goal');
  cast(h, u);
  assert.ok(h.runUntil(() => attacks(h, u, (c) => c.isSkill).length > 0, 8));
  assert.equal(attacks(h, u, (c) => c.isSkill)[0].targets[0], free, 'S3: the unblocked enemy');
  // (the 小自在 summoned on its tile blocks it from then on)
  done(h);
});

test('夕 modules: SPC-Y (终夜无寐) −8 cost and no range +1; no module: no range +1 either', () => {
  for (const moduleId of ['uniequip_003_dusk', 'none']) {
    const h = run({ units: [{ chessId: 'chess_char_5_12_b', row: 10, col: 4, moduleId }] });
    const u = h.unit('chess_char_5_12_b');
    h.step();
    assert.equal(u.s.rangeExtend, 0, moduleId);
    if (moduleId !== 'none') assert.equal(u.base.cost, raw('chess_char_5_12_b').statsBase.cost - 8);
    done(h);
  }
});

// =================================================================================================================
// 归溟幽灵鲨

test('归溟幽灵鲨 S1 生存的技巧: swaps HP ratios with the lowest-ratio other op around her; ATK +', () => {
  for (const id of pair('13')) {
    const h = run({
      defs: { chess: { t_low: ally('t_low'), t_mid: ally('t_mid'), t_far: ally('t_far') }, enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_ghost2_1', { row: 10, col: 4 }), { chessId: 't_low', row: 11, col: 4 }, { chessId: 't_mid', row: 9, col: 3 }, { chessId: 't_far', row: 12, col: 8 }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 5] }],
    });
    const u = sel(h, id, 'skchr_ghost2_1');
    const bb = bbOf(u);
    const low = h.unit('t_low'), mid = h.unit('t_mid'), far = h.unit('t_far');
    h.step();
    low.hp = low.s.maxHp * 0.2; mid.hp = mid.s.maxHp * 0.5; far.hp = far.s.maxHp * 0.1;
    u.hp = u.s.maxHp * 0.9;
    const atk0 = u.s.atk;
    cast(h, u);
    approx(u.hpRatio, 0.2, 'she takes 20 %', 1e-3);
    approx(low.hpRatio, 0.9, 'it takes 90 %', 1e-3);
    approx(mid.hpRatio, 0.5);
    approx(far.hpRatio, 0.1, 'outside the area');
    approx(u.s.atk, atk0 * (1 + bb.atk));
    done(h);
  }
});

test('归溟幽灵鲨 S3 生存的重压: ATK/HP +, BAT +1 s, hits all blocked; enemies at ≥ her HP ratio take +atk_scale_ex, else she loses 3 %', () => {
  for (const id of pair('13')) {
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [entry(id, 'skchr_ghost2_3', { row: 10, col: 4 })], enemies: [{ key: 'enemy_dummy', pos: [10, 5] }] });
    const u = sel(h, id, 'skchr_ghost2_3');
    const bb = bbOf(u);
    const e = h.b.enemies[0];
    h.step();
    const atk0 = u.s.atk, iv0 = u.s.interval;
    cast(h, u);
    approx(u.s.atk, atk0 * (1 + bb.atk));
    approx(u.s.maxHp, u.base.maxHp * (1 + tal(u, 1).max_hp + bb.max_hp), 'max HP + (with her own 阿戈尔的深邃)');
    approx(u.s.interval, iv0 * (u.base.bat + bb.base_attack_time) / u.base.bat);
    assert.equal(h.b.effectiveProfile(u).hitAllBlocked, true);
    assert.ok(h.runUntil(() => tagged(h, u, 'ghost2Weight', e).length > 0, 5), 'full-HP enemy: extra hit');
    approx(tagged(h, u, 'ghost2Weight', e)[0].amount, u.s.atk * bb['attack@atk_scale_ex']);
    e.hp = e.s.maxHp * 0.05;
    const n = tagged(h, u, 'ghost2Weight').length;
    const k = attacks(h, u).length;
    const hpBefore = u.hp;
    assert.ok(h.runUntil(() => attacks(h, u).length > k, 5));
    approx(u.hp, hpBefore - u.s.maxHp * bb['attack@hp_ratio'], 'HP loss', 1e-3);
    assert.equal(tagged(h, u, 'ghost2Weight').length, n, 'no extra hit');
    done(h);
  }
});

test('归溟幽灵鲨 S1/S3: the S2 "HP never below 1" guard does not run under other skills; module PUM-Y substitute HP +20 %', () => {
  const h = run({ units: [entry('chess_char_5_13_a', 'skchr_ghost2_3', { row: 10, col: 4 })], defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, enemies: [{ key: 'enemy_dummy', pos: [10, 5] }] });
  const u = h.unit('chess_char_5_13_a');
  h.step();
  cast(h, u);
  h.b.dealDamage(null, u, { amount: 1e9, type: 'true' });
  assert.ok(u.trait.doll, 'lethal damage during S3 → substitute (trait), not a 1-HP guard');
  done(h);
  const hx = run({ units: [{ chessId: 'chess_char_5_13_b', row: 10, col: 4 }] });
  const hy = run({ units: [{ chessId: 'chess_char_5_13_b', row: 10, col: 4, moduleId: 'uniequip_003_ghost2' }] });
  const x = hx.unit('chess_char_5_13_b'), y = hy.unit('chess_char_5_13_b');
  hx.step(); hy.step();
  for (const [g, v] of [[hx, x], [hy, y]]) { g.b.dealDamage(null, v, { amount: 1e9, type: 'true' }); g.run(2.1); assert.ok(v.trait.doll && !v.trait.dollSwitching); }
  const t2 = tal(y, 1).max_hp;
  approx(y.s.maxHp / y.base.maxHp, (x.s.maxHp / x.base.maxHp) * (1 + t2 + y.def.traitBb.max_hp) / (1 + t2), 'PUM-Y +20 % substitute HP', 1e-3);
  assert.ok(!(y.findBuff('trait:standin').mods.atkPct > 0), 'no PUM-X ATK');
  approx(y.hpRatio, 1, 'full');
  done(hx); done(hy);
});

// =================================================================================================================
// 凛御银灰

test('凛御银灰 S1 周旋的谋略: +10 DP; the waiting op nearest to the eye (cost 16) gets −5 cost and a 50 % max-HP barrier on redeploy', () => {
  for (const id of pair('14')) {
    const h = run({
      defs: { chess: { t_guard: ally('t_guard', { profession: 'WARRIOR', stats: { cost: 20, respawnTime: 999 } }), t_cheap: ally('t_cheap', { stats: { cost: 8, respawnTime: 999 } }) }, enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_svash2_1', { row: 10, col: 4 }), { chessId: 't_guard', row: 12, col: 3 }, { chessId: 't_cheap', row: 12, col: 5 }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 5] }], flags: { dpPerSec: 0 },
    });
    const u = sel(h, id, 'skchr_svash2_1');
    const bb = bbOf(u);
    const g = h.unit('t_guard'), c = h.unit('t_cheap');
    h.step();
    assert.equal(u.mem.eyeCost, 16, 'the S1 eye');
    for (const a of [g, c]) h.b.dealDamage(null, a, { amount: 1e9, type: 'true' });
    const dp0 = h.b.getPlayer(u.ownerId).dp;
    cast(h, u);
    h.strike(u);
    assert.equal(h.b.getPlayer(u.ownerId).dp, dp0, 'periodic_cost: its trigger is a frame after the strike');
    h.step();
    assert.equal(h.b.getPlayer(u.ownerId).dp, Math.min(h.b.flags.dpMax, dp0 + bb.cost), '+cost DP');
    assert.equal(g.cardCost, 30 - bb['svash2_s_1[deck].cost'], 'right of the eye, guard: 20 × 1.5 for its knock-out, the cut after it');
    assert.equal(c.cardCost, 12);
    h.b.redeploy(g);
    const bar = g.findBuff('svash2:barrier');
    assert.ok(bar, 'barrier');
    assert.ok(h.eventsOf('status').some((e) => e[1] === g.id && e[2] === 'svash2:barrier' && e[3] === 1 && e[4] === u.id), 'sent with him as its source: drawn in his skin');
    approx(g.s.shield ?? bar.shield, u.s.maxHp * bb['svash2_s_1[deck].shield']);
    // (묶음 S11) the 屏障 card runs the template `shield` (BlockDamage `_useDynamicVar`): a hit it takes whole is blocked with
    // the deck's `effect` — fx 'parry' `whole`
    h.b.dealDamage(null, g, { amount: 1, type: 'phys' });
    h.step();
    assert.ok(h.eventsOf('fx').some((e) => e[1] === 'parry' && e[4].id === g.id && e[4].buff === 'svash2:barrier' && e[4].whole === 1), 'its block effect');
    assert.deepEqual([g.base.cost, g.cardCost], [20, 30], 'the cut applied to that redeploy');
    done(h);
  }
});

test('凛御银灰 S1 周旋的谋略 (AUTO): fires as soon as SP is full — no enemy, no attack needed (like 伺夜 S1; playtest #6 review)', () => {
  for (const id of pair('14')) {
    const h = run({ units: [entry(id, 'skchr_svash2_1', { row: 10, col: 4 })], flags: { dpPerSec: 0 } });
    const u = sel(h, id, 'skchr_svash2_1');
    assert.equal(u.skill.rule, 'SP_FULL');
    const due = h.b.time + (u.skill.spCost - u.skill.sp) / u.s.spRecovery;   // 精锐 talents start her with more SP
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 60), `${id}: cast with no enemy on the field`);
    const st = h.hooksOf('skillStart').find((c) => c.unit === u);
    assert.ok(Math.abs(st.t - due) <= 0.05, `${id}: at full SP (${st.t} vs ${due})`);
    done(h);
  }
});

test('凛御银灰 S3 变革已至: skill range, line attacks bird_atk_scale × ATK + 脆弱, DP 5/6 then +1 per 2 s, first cast swaps waiting costs', () => {
  for (const id of pair('14')) {
    const h = run({
      defs: { chess: { t_hi: ally('t_hi', { profession: 'CASTER', stats: { cost: 30, respawnTime: 999 } }), t_lo: ally('t_lo', { stats: { cost: 6, respawnTime: 999 } }) }, enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_svash2_3', { row: 10, col: 3 }), { chessId: 't_hi', row: 12, col: 3 }, { chessId: 't_lo', row: 12, col: 5 }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 4] }, { key: 'enemy_dummy', pos: [10, 6] }, { key: 'enemy_dummy', pos: [9, 5] }], flags: { dpPerSec: 0 },
    });
    const u = sel(h, id, 'skchr_svash2_3');
    const bb = bbOf(u);
    const [e1, e2, e3] = h.b.enemies;
    const hi = h.unit('t_hi'), lo = h.unit('t_lo');
    h.step();
    assert.equal(u.mem.eyeCost, 19, 'the S3 eye');
    for (const a of [hi, lo]) h.b.dealDamage(null, a, { amount: 1e9, type: 'true' });
    h.b.getPlayer(u.ownerId).dp = 0;
    cast(h, u);
    const t0 = h.b.time;
    assert.equal(h.b.getPlayer(u.ownerId).dp, bb['svash2_s_3[start_cost].cost']);
    assert.deepEqual([hi.cardCost, lo.cardCost], [9, 45], 'their own costs swapped, each × 1.5 for its knock-out');
    assert.ok(u.rangeKeySet.has(10 * COLS + 6), 'skill range');
    assert.ok(h.runUntil(() => dealt(h, u, (c) => c.dmg.isAttack && c.target === e2).length > 0, 5));
    const hit = dealt(h, u, (c) => c.dmg.isAttack);
    const aid = hit.find((c) => c.target === e2).dmg.attackId;
    assert.deepEqual(new Set(hit.filter((c) => c.dmg.attackId === aid).map((c) => c.target)), new Set([e1, e2]), 'the bird\'s way only (0.8 to each side)');
    for (const c of hit.filter((c) => c.dmg.attackId === aid)) approx(c.amount, u.s.atk * bb.bird_atk_scale * bb.damage_scale);   // (its 脆弱 is on first: active_buffs_first.test.js)
    assert.ok(!hit.some((c) => c.target === e3 && c.dmg.attackId === aid));
    const f = e2.buffs.find((b) => (b.status ?? b.key) === 'fragile');
    assert.ok(f, '脆弱');
    approx(e2.s.dmgTakenMul, bb.damage_scale);
    h.run(Math.max(0, t0 + 4.1 - h.b.time));
    assert.equal(h.b.getPlayer(u.ownerId).dp, bb['svash2_s_3[start_cost].cost'] + 2 * bb['svash2_s_3[cost].cost'], '+1 per 2 s');
    // second cast: no second swap
    h.run(60);
    cast(h, u);
    assert.deepEqual([hi.cardCost, lo.cardCost], [9, 45], 'first activation only');
    h.b.redeploy(hi);
    assert.deepEqual([hi.base.cost, hi.cardCost], [30, 45], 'the swap ends with that deployment (svash2_s_3[deck_build])');
    done(h);
  }
});

test('凛御银灰 S3 变革已至 hits flying enemies (PRTS 备注 "可对空"): cast with only flyers in the skill range, the line includes them', () => {
  for (const id of pair('14')) {
    const h = run({
      defs: { enemies: { enemy_fly: dummy('enemy_fly', { motion: 'FLY' }) } },
      units: [entry(id, 'skchr_svash2_3', { row: 10, col: 3 })],
      enemies: [{ key: 'enemy_fly', pos: [10, 4] }, { key: 'enemy_fly', pos: [10, 6] }],
    });
    const u = sel(h, id, 'skchr_svash2_3');
    const [f1, f2] = h.b.enemies;
    assert.ok(f1.isFlying && f2.isFlying);
    u.skill.gainSp(1000);
    assert.ok(h.runUntil(() => u.skill.activations > 0 && !u.skill._spell, 2), `${id}: flyers alone set S3 off`);
    assert.ok(h.runUntil(() => dealt(h, u, (c) => c.dmg.isAttack).length > 0, 5), `${id}: S3 attacks a flyer`);
    const hit = dealt(h, u, (c) => c.dmg.isAttack);
    const aid = hit[0].dmg.attackId;
    h.run(0.4);   // the bird's flight
    const all = dealt(h, u, (c) => c.dmg.isAttack && c.dmg.attackId === aid);
    assert.deepEqual(all.map((c) => c.target), [f1, f2], `${id}: both flyers, each once, as the bird passes`);
    assert.ok(all[1].t > all[0].t + 0.1, `${id}: the farther one later`);
    done(h);
  }
});

test('凛御银灰 S3 变革已至 协同攻击: an operator deployed during the skill sends his bird at his attack interval with his ATK, and breaks 隐匿 around it', () => {
  for (const id of pair('14')) {
    const h = run({
      defs: {
        chess: Object.fromEntries(['t_a', 't_b'].map((k) => [k, ally(k, { stats: { cost: 20, respawnTime: 999, atk: 1 } })])),
        enemies: { enemy_dummy: dummy('enemy_dummy') },
      },
      units: [entry(id, 'skchr_svash2_3', { row: 10, col: 3 }), { chessId: 't_a', row: 12, col: 3 }, { chessId: 't_b', row: 12, col: 2 }],
      enemies: [{ key: 'enemy_dummy', pos: [12, 4] }, { key: 'enemy_dummy', pos: [12, 5] }], flags: { dpPerSec: 0 },
    });
    const u = sel(h, id, 'skchr_svash2_3');
    const bb = bbOf(u);
    const [a, b] = ['t_a', 't_b'].map((k) => h.unit(k));
    const [e1, e2] = h.b.enemies;
    const down = (x) => h.b.dealDamage(null, x, { amount: 1e9, type: 'true' });
    const birds = (t0) => dealt(h, u, (x) => x.dmg.isAttack && x.t > t0 + 1e-9);
    const up = (x) => { h.b.redeploy(x); assert.ok(x.alive && x.deployed, `${id}: ${x.defId} stands again`); };
    const start = () => { assert.ok(castNow(u.skill, 'test', { free: true }) && h.runUntil(() => u.skill.active && !u.skill._begin && !u.skill._spell, 5), `${id}: S3 on`); };
    h.step();
    for (const x of [a, b]) down(x);
    // the swap still to come (two wait for it here): only the first one deployed
    start();
    assert.ok(u.mem.svashSwapped, 'swapped');
    h.run(0.5);
    assert.equal(birds(0).length, 0, 'no enemy in his own range');
    up(a);
    const t0 = h.b.time;
    h.b.applyStatus(e2, 'stealth', { duration: 30 });
    h.run(0.3);
    assert.ok(e2.findBuff('reveal') || e2.buffs.some((x) => x.status === 'reveal'), `${id}: the aura around the operator`);
    h.run(3.2);
    const first = birds(t0);
    assert.ok(first.length >= 4, `${id}: birds (${first.length} hits)`);
    assert.deepEqual(new Set(first.map((x) => x.target)), new Set([e1, e2]), 'every enemy on its way');
    for (const x of first) approx(x.amount, u.s.atk * bb.bird_atk_scale * bb.damage_scale);   // (the first hit too: its 脆弱 is on before the damage)
    const on1 = first.filter((x) => x.target === e1).map((x) => x.t);
    assert.ok(on1[0] - t0 > 1.0 && on1[0] - t0 < 1.3, `${id}: the first one 1 s after it stands (${on1[0] - t0})`);
    assert.ok(Math.abs(on1[1] - on1[0] - u.s.interval) < 0.08, `${id}: then his attack interval (${on1[1] - on1[0]} vs ${u.s.interval})`);
    // what the view draws and sounds (docs/rules/sim.md 「凛御银灰 S3 变革已至의 새」): the bird held on it, each send from it, each hit
    const jfx = () => h.eventsOf('fx').filter((e) => e[1] === 'svashBird' && e[4].id === u.id).map((e) => e[4]);
    assert.deepEqual(jfx().filter((o) => o.on != null).map((o) => [o.ally, o.on, o.k ?? null]), [[a.id, 1, 'svash2:s3born']], `${id}: the bird on it`);
    const sends = jfx().filter((o) => o.send);
    assert.ok(sends.length >= 2 && sends.every((o) => o.ally === a.id && o.dx > 0.9 && o.k === 'svash2:s3allyborn'), `${id}: each send, from it to the right`);
    const hitEv = h.eventsOf('dmg').filter((e) => e[5] === u.id && Array.isArray(e[8]) && e[8].some((m) => m[0] === 'projectile_chr_svash2_s3_bird'));
    assert.equal(hitEv.length, first.length, `${id}: each hit names the projectile`);
    assert.ok(hitEv.every((e) => e[9] === 'svash2:s3allyhit'), `${id}: and sounds its HIT`);
    down(a);
    h.step();
    assert.deepEqual(jfx().filter((o) => o.on != null).map((o) => [o.ally, o.on]), [[a.id, 1], [a.id, 0]], `${id}: it leaves with the operator`);
    const t1 = h.b.time;
    up(b);
    h.run(4);
    assert.equal(birds(t1 + 0.35).length, 0, `${id}: the first one only`);
    // the swap used: the next one deployed whenever nobody has it
    down(b);
    u.skill.end('test');
    h.run(1);
    start();
    up(b);
    h.run(2);
    const t2 = h.b.time;
    assert.ok(birds(t2 - 1).length > 0, `${id}: second activation`);
    down(b);
    h.run(1);
    const t3 = h.b.time;
    up(a);
    h.run(2);
    assert.ok(birds(t3).length > 0, `${id}: nobody had it: the next one`);
    u.skill.end('test');
    assert.deepEqual(jfx().filter((o) => o.on != null).at(-1), { ally: a.id, on: 0, id: u.id }, `${id}: and with the skill`);
    h.run(0.5);
    const t4 = h.b.time;
    h.run(3);
    assert.equal(birds(t4).length, 0, `${id}: gone with the skill`);
    done(h);
  }
});

// =================================================================================================================
// 引星棘刺

const GUARD = 'thorns2_s_1[buff]';   // (op-thorn2.js: S1's buff on an ally)

test('引星棘刺 S1 度算浪波: an alchemy unit on the lowest-HP ally: DEF +def and 生命回复速度 hp ratio × ATK/s on the 3×3 around it (+3 s 心相)', () => {
  for (const id of pair('15')) {
    const h = run({
      defs: { chess: { t_low: ally('t_low', { stats: { def: 100 } }), t_near: ally('t_near', { stats: { def: 100 } }), t_far: ally('t_far', { stats: { def: 100 } }) }, enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_thorn2_1', { row: 10, col: 3 }), { chessId: 't_low', row: 10, col: 5 }, { chessId: 't_near', row: 11, col: 6 }, { chessId: 't_far', row: 12, col: 9 }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 4] }],
    });
    const u = sel(h, id, 'skchr_thorn2_1');
    const bb = bbOf(u), t0 = tal(u, 0);
    const low = h.unit('t_low'), near = h.unit('t_near'), far = h.unit('t_far');
    h.step();
    low.hp = low.s.maxHp * 0.3; near.hp = near.s.maxHp * 0.8; far.hp = far.s.maxHp * 0.8;
    cast(h, u);
    assert.ok(h.runUntil(() => u.mem.zones?.length, 1), 'its unit reaches');
    const z = u.mem.zones.at(-1);
    assert.deepEqual([z.type, z.r, z.c], ['guard', 10, 5], 'on the lowest-HP ally');
    approx(z.dur, bb.projectile_delay_time + t0.projectile_extend, '+3 s: another op in her range');
    h.run(1.1);
    for (const a of [low, near]) assert.equal(a.s.def, 100 + bb.def, a.defId);
    assert.equal(far.s.def, 100);
    // 生命回复速度 (an hpRegen buff per unit, like 锡人 S2), not a heal of hers
    for (const a of [low, near]) approx(a.buffs.find((b) => b.key === GUARD)?.mods.hpRegen, u.s.atk * bb.hp_recovery_per_sec_ratio, a.defId);
    assert.equal(far.buffs.some((b) => b.key === GUARD), false);
    // the client's buff by its key, with her as its source: the view draws its effect on the ally, in her skin
    const shown = (a) => h.eventsOf('status').filter((e) => e[1] === a.id && e[2] === GUARD).map((e) => e.slice(3));
    for (const a of [low, near]) assert.deepEqual(shown(a), [[1, u.id]], `${a.defId}: shown`);
    assert.deepEqual(shown(far), []);
    assert.equal(heals(h, u, () => true).length, 0);
    mute(h, u);
    h.run(z.dur);
    assert.ok(!u.mem.zones.includes(z), 'expired');
    assert.equal(low.s.def, 100, 'no DEF bonus afterwards');
    for (const a of [low, near]) assert.deepEqual(shown(a).at(-1), [0], `${a.defId}: its effect ends with the unit`);
    done(h);
  }
});

test('引星棘刺 S1 度算浪波: two alchemy units on one ally add their DEF (PRTS 备注 「效果均可叠加」, GitHub #388)', () => {
  // two 引星棘刺 (a normal and an elite: +60 and +75) throw at the same lowest-HP ally; one shared buff key used to let the
  // last unit's DEF replace the other's (+75 instead of +135) while both heals already landed
  const [na, el] = pair('15');
  const h = run({
    defs: { chess: { t_low: ally('t_low', { stats: { def: 100 } }) } },
    units: [entry(na, 'skchr_thorn2_1', { row: 10, col: 3 }), entry(el, 'skchr_thorn2_1', { row: 11, col: 3 }), { chessId: 't_low', row: 10, col: 5 }],
    enemies: [],
  });
  const a = sel(h, na, 'skchr_thorn2_1'), b = sel(h, el, 'skchr_thorn2_1');
  const low = h.unit('t_low');
  h.step();
  low.hp = low.s.maxHp * 0.3;
  for (const u of [a, b]) u.skill.gainSp(1000);
  h.runUntil(() => [a, b].every((u) => (u.mem.zones || []).some((z) => z.type === 'guard')), 10);
  h.run(1.1);
  const [za, zb] = [a, b].map((u) => u.mem.zones.find((z) => z.type === 'guard'));
  assert.deepEqual([za.r, za.c, zb.r, zb.c], [10, 5, 10, 5], 'both on the lowest-HP ally');
  assert.equal(low.s.def, 100 + bbOf(a).def + bbOf(b).def, '+60 +75');
  assert.ok(low.hp > low.s.maxHp * 0.3, 'and they restore its HP');
  // one unit runs out: the other's DEF stays
  mute(h, a); mute(h, b);
  assert.ok(h.runUntil(() => !a.mem.zones.includes(za), za.dur), 'it runs out');
  h.step();
  assert.ok(!a.mem.zones.includes(za) && b.mem.zones.includes(zb), 'the elite\'s unit (7 s) outlasts the normal one (6 s)');
  assert.equal(low.s.def, 100 + bbOf(b).def, 'its DEF stays alone');
  const last = () => h.eventsOf('status').filter((e) => e[1] === low.id && e[2] === GUARD).at(-1).slice(3);
  assert.equal(last()[0], 1, 'the effect goes on by the other unit');
  h.run(zb.dur);
  assert.equal(low.s.def, 100, 'no DEF bonus afterwards');
  assert.deepEqual(last(), [0], 'and ends with the last one');
  done(h);
});

test('引星棘刺 S1 度算浪波: at an HP-ratio tie the unit goes to the latest deployed ally (PRTS 备注 「优先选择生命比例最低>最晚部署的我方单位」)', () => {
  for (const id of pair('15')) {
    const h = run({
      defs: { chess: { t_first: ally('t_first'), t_last: ally('t_last') } },
      // t_first stands nearer to her, t_last deploys after it (until 0.2.2 a tie went to more blocking, then the nearer)
      units: [entry(id, 'skchr_thorn2_1', { row: 10, col: 3 }), { chessId: 't_first', row: 11, col: 4 }, { chessId: 't_last', row: 9, col: 5 }],
      enemies: [],
    });
    const u = sel(h, id, 'skchr_thorn2_1');
    const first = h.unit('t_first'), last = h.unit('t_last');
    h.step();
    assert.ok(last.deploySeq > first.deploySeq, 't_last is the later deployment');
    first.hp = first.s.maxHp * 0.5; last.hp = last.s.maxHp * 0.5;
    cast(h, u);
    h.runUntil(() => u.mem.zones?.length, 1);
    const z = u.mem.zones.find((x) => x.type === 'guard');
    assert.deepEqual([z.r, z.c], [9, 5], 'the latest deployed of the two at 50 %');
    // the lowest ratio still comes first
    last.hp = last.s.maxHp; first.hp = first.s.maxHp * 0.4;
    const n0 = u.skill.activations;
    u.skill.gainSp(1000);
    assert.ok(h.runUntil(() => u.skill.activations > n0 && !u.skill.replacing, 15), 'cast again');
    h.run(0.5);   // its unit reaches
    const z2 = u.mem.zones.filter((x) => x.type === 'guard').at(-1);
    assert.deepEqual([z2.r, z2.c], [11, 4], 'a lower ratio beats a later deployment');
    done(h);
  }
});

test('引星棘刺 S1 度算浪波 (AUTO): fires as soon as its SP is full, no enemy needed (GitHub #124)', () => {
  for (const id of pair('15')) {
    const h = run({
      defs: { chess: { t_low: ally('t_low') } },
      units: [entry(id, 'skchr_thorn2_1', { row: 10, col: 3 }), { chessId: 't_low', row: 10, col: 5 }],
      enemies: [],
    });
    const u = sel(h, id, 'skchr_thorn2_1');
    h.step();
    assert.equal(h.b.enemies.length, 0, 'no enemy on the field');
    const need = u.skill.spCost - u.skill.sp;
    // (the cast goes out as her next attack — a ReplacementSkill: within one attack interval and its strike)
    h.run(need + u.s.interval + 1);
    assert.ok((u.mem.zones || []).some((z) => z.type === 'guard'), `cast within ${need.toFixed(1)} s of SP filling + her next attack, no enemy around`);
    done(h);
  }
});

test('引星棘刺 S3 “我的海疆”: passive skill range; one area over the 3 lowest-block ops\' tiles, pushed out 0.325, from 0.5 s after the strike for projectile_delay_time s — debuff (不叠加) and one burn per second, ramping to the max after 15 s; the enemies blocked by an ally in it too', () => {
  for (const id of pair('15')) {
    const h = run({
      defs: {
        chess: { t_a: ally('t_a'), t_b: ally('t_b'), t_c: ally('t_c'), t_d: ally('t_d', { stats: { blockCnt: 3 } }), t_e: ally('t_e', { stats: { blockCnt: 3 } }) },
        enemies: { enemy_dummy: dummy('enemy_dummy', { atk: 100, def: 100 }), enemy_res: dummy('enemy_res', { res: 50 }) },
      },
      // t_a / t_b / t_c (no blocking) get the units: the triangle (x, y) (4, 9) – (4, 12) – (7, 10); t_d stands 0.32 off its
      // upper edge (its 0.25 collider in the pushed-out area), t_e outside it, both blocking 3 (not picked)
      units: [entry(id, 'skchr_thorn2_3', { row: 10, col: 3 }), { chessId: 't_a', row: 9, col: 4 }, { chessId: 't_b', row: 12, col: 4 },
        { chessId: 't_c', row: 10, col: 7 }, { chessId: 't_d', row: 9, col: 5 }, { chessId: 't_e', row: 9, col: 9 }],
      enemies: [
        { key: 'enemy_dummy', pos: [10, 5] },      // inside
        { key: 'enemy_dummy', pos: [11.5, 3.6] },  // 0.4 left of the edge x = 4: its 0.1 collider reaches the 0.325 push
        { key: 'enemy_dummy', pos: [11.5, 3.45] }, // 0.55 left: outside
        { key: 'enemy_dummy', pos: [8.2, 5] },     // outside, blocked by t_d (held 0.5 above it: 0.79 off the edge)
        { key: 'enemy_dummy', pos: [8.2, 9] },     // outside, blocked by t_e (outside the area)
        { key: 'enemy_res', pos: [10.4, 6] },      // inside
      ],
    });
    const u = sel(h, id, 'skchr_thorn2_3');
    const bb = bbOf(u);
    const [eIn, eEdge, eOut, eBlk, eBlkOut, er] = h.b.enemies;
    h.step();
    assert.ok(u.rangeKeySet.has(10 * COLS + 7) && u.baseRangeKeys.includes(10 * COLS + 7), 'passive: the skill range is her range (and trigger range)');
    cast(h, u);
    h.strike(u);
    const seas = u.mem.zones.filter((z) => z.type === 'sea');
    assert.equal(seas.length, 1, 'one area per cast');
    assert.deepEqual(seas[0].anchors.map((a) => a.defId).sort(), ['t_a', 't_b', 't_c'], 'the 3 lowest block counts');
    assert.equal(seas[0].area.poly.length, 6, 'a triangle, each edge pushed out (corners cut)');
    // the screen: Thorn2S3Renderer's line through the hull (resultForEffect) as it reaches, for its time; each thrown unit's
    // reach effects until it stops: it reaches at 0.5 s (projectile_chr_thorn2_s3 `_lifeTime`) and lives projectile_delay_time
    // more (`EnsureLifeTime`), stopping as the area ends (`_clearReachedEffectWhenStop`)
    const line = h.eventsOf('fx').filter((x) => x[1] === 'seaArea');
    assert.equal(line.length, 1, 'one area line per cast');
    assert.deepEqual(line[0][4].pts, [[4, 9], [7, 10], [4, 12]], 'through the operators\' tiles, not the pushed-out edges');
    assert.equal(line[0][4].delay, 0.5, 'laid as the area reaches');
    assert.equal(line[0][4].duration, seas[0].dur, 'for the area\'s time');
    const thrown = h.eventsOf('fx').filter((x) => x[1] === 'zone' && x[4].thrown);
    assert.equal(thrown.length, 3, 'a unit thrown at each operator');
    for (const t of thrown) approx(t[4].life, 0.5 + seas[0].dur, 'its reach effects end as the thrown unit stops, with the area');
    assert.equal(line[0][4].link, undefined, 'no special unit: no link');
    h.run(0.4);
    assert.equal(creditedTag(h, u, 'mySea').length, 0, 'nothing before the area reaches (AttachToTarget _delayToStart 0.5)');
    assert.equal(eIn.findBuff('thorn2:sea'), null, 'no debuff before it reaches');
    h.run(0.4);
    assert.ok(eIn.findBuff('thorn2:sea'), 'inside');
    approx(eIn.s.atk, 100 * (1 + bb.atk));
    approx(eIn.s.def, 100 * (1 + bb.def));
    approx(er.s.res, 50 * (1 + bb.magic_resistance), 'RES −%');
    const first = creditedTag(h, u, 'mySea', eIn);
    assert.equal(first.length, 1, 'one burn: one area (the units do not each burn)');
    approx(first[0].amount, u.s.atk * bb.atk_scale, 'first burn');
    assert.equal(creditedTag(h, u, 'mySea', eEdge).length, 1, 'a collider touching the pushed-out edge');
    assert.equal(creditedTag(h, u, 'mySea', eOut).length, 0, 'past the push');
    assert.ok(eBlk.blockedBy === h.unit('t_d') && eBlkOut.blockedBy === h.unit('t_e'), 'both held by their blockers');
    assert.equal(creditedTag(h, u, 'mySea', eBlk).length, 1, 'blocked by an ally in the area (SelectorHitBehaviourWithAllyBlockedEnemy)');
    assert.equal(creditedTag(h, u, 'mySea', eBlkOut).length, 0, 'blocked by an ally outside it');
    mute(h, u);
    h.run(bb.max_stack_cnt * bb.interval);
    approx(eIn.s.atk, 100 * (1 + bb.max_atk), 'max ATK cut');
    approx(eIn.s.def, 100 * (1 + bb.max_def), 'max DEF cut');
    approx(er.s.res, 50 * (1 + bb.max_magic_resistance), 'max RES cut');
    approx(creditedTag(h, u, 'mySea', eIn).at(-1).amount, u.s.atk * bb.max_atk_scale, 'max scale');
    const turns = creditedTag(h, u, 'mySea', eIn).map((c) => Math.round(c.t * 30));
    assert.deepEqual([...new Set(turns.slice(1).map((t, i) => t - turns[i]))], [30], '30 steps apart (`_ignoreSmallEps`)');
    assert.equal(creditedTag(h, u, 'mySea', eIn).length, bb.max_stack_cnt + 1, 'one burn per interval');
    // projectile_delay_time (+ 心相's extension: t_a… stand in her range) from the reach, 0.5 s after the strike
    const dur = seas[0].dur;
    assert.ok(dur >= bb.projectile_delay_time, 'its time');
    h.run(0.5 + dur - 0.8 - bb.max_stack_cnt * bb.interval - 0.4);
    assert.ok(eIn.findBuff('thorn2:sea'), 'still on before projectile_delay_time s after the reach');
    h.run(1);
    assert.equal(eIn.findBuff('thorn2:sea'), null, 'expired');
    done(h);
  }
});

test('引星棘刺 S3: three tiles in a row are a 0.325-wide line (the middle one drops out)', () => {
  for (const id of pair('15')) {
    const h = run({
      defs: { chess: { t_a: ally('t_a'), t_b: ally('t_b') }, enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [entry(id, 'skchr_thorn2_3', { row: 10, col: 3 }), { chessId: 't_a', row: 10, col: 5 }, { chessId: 't_b', row: 10, col: 7 }],
      enemies: [{ key: 'enemy_dummy', pos: [10.25, 6] }, { key: 'enemy_dummy', pos: [10.3, 6] }],
    });
    const u = sel(h, id, 'skchr_thorn2_3');
    const [eNear, eOff] = h.b.enemies;
    cast(h, u);
    h.strike(u);
    const z = u.mem.zones.find((x) => x.type === 'sea');
    assert.equal(z.anchors.length, 3, 'her and both operators');
    assert.equal(z.area.poly.length, 4, 'a rectangle along the line');
    const line = h.eventsOf('fx').filter((x) => x[1] === 'seaArea');
    assert.deepEqual(line.map((x) => x[4].pts), [[[3, 10], [7, 10]]], 'the line from end to end (the middle tile dropped)');
    h.run(1);
    assert.equal(creditedTag(h, u, 'mySea', eNear).length, 1, '0.25 off the line: the collider (0.1) reaches its half width 0.1625');
    assert.equal(creditedTag(h, u, 'mySea', eOff).length, 0, '0.3 off the line: outside');
    done(h);
  }
});

test('引星棘刺 S3: her tile alone is a point — the enemies touching it and those she blocks (a reused projectile\'s box; docs/rules/sim.md 「스킬 프리팹의 대상 트리거」)', () => {
  for (const id of pair('15')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      // no other operator in her range: the area is her tile (x, y) (3, 10). She blocks 1: the first enemy, held 0.5 off her;
      // the second stands on her tile's centre, unblocked; the third neither
      units: [entry(id, 'skchr_thorn2_3', { row: 10, col: 3 })],
      enemies: [{ key: 'enemy_dummy', pos: [10.05, 3] }, { key: 'enemy_dummy', pos: [10, 3.02] }, { key: 'enemy_dummy', pos: [11.6, 3] }],
    });
    const u = sel(h, id, 'skchr_thorn2_3');
    const [eBlk, eOn, eOff] = h.b.enemies;
    cast(h, u);
    h.strike(u);
    const z = u.mem.zones.find((x) => x.type === 'sea');
    assert.deepEqual(z.area.point, [3, 10], 'one tile: the point');
    assert.equal(h.eventsOf('fx').filter((x) => x[1] === 'seaArea').length, 0, 'no line for one tile');
    h.run(1);
    assert.ok(eBlk.blockedBy === u && eOn.blockedBy !== u && eOff.blockedBy !== u, 'she blocks the first only');
    assert.ok(Math.hypot(eBlk.x - u.x, eBlk.y - u.y) > 0.35, 'held off the point (its 0.1 collider does not touch it)');
    assert.ok(Math.hypot(eOn.x - u.x, eOn.y - u.y) <= 0.1, 'the second stands on her tile\'s centre');
    assert.equal(creditedTag(h, u, 'mySea', eOn).length, 1, 'its 0.1 collider touches the point');
    assert.equal(creditedTag(h, u, 'mySea', eBlk).length, 1, 'blocked by her (her 0.25 collider touches the point)');
    assert.equal(creditedTag(h, u, 'mySea', eOff).length, 0, 'neither on the point nor blocked by her');
    done(h);
  }
});

// =================================================================================================================
// 山

test('山 S1 左勾扫拳: next attack atk_scale × ATK on 2 enemies (×1.6 巨力重拳 crits allowed)', () => {
  for (const id of pair('17')) {
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [entry(id, 'skchr_f12yin_1', { row: 10, col: 4 })], enemies: [{ key: 'enemy_dummy', pos: [10, 5] }, { key: 'enemy_dummy', pos: [10, 4] }] });
    const u = sel(h, id, 'skchr_f12yin_1');
    const bb = bbOf(u), t0 = tal(u, 0);
    h.step();
    cast(h, u);
    assert.ok(h.runUntil(() => attacks(h, u, (c) => c.isSkill).length > 0, 5));
    const a = attacks(h, u, (c) => c.isSkill)[0];
    assert.equal(a.targets.length, bb.max_target);
    for (const c of dealt(h, u, (c) => c.dmg.isSkill)) {
      const r = c.amount / (u.s.atk * bb.atk_scale);
      assert.ok(Math.abs(r - 1) < 1e-6 || Math.abs(r - t0.atk_scale) < 1e-6, `×${r}`);
    }
    done(h);
  }
});

test('山 S3 震地碎岩击: BAT +0.7 s, ATK +, double hits on up to 3 enemies, pushes them; 巨力重拳 chance → talent@prob', () => {
  for (const id of pair('17')) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy', { mass: 0 }) } },
      units: [entry(id, 'skchr_f12yin_3', { row: 10, col: 5 })],
      enemies: [{ key: 'enemy_dummy', pos: [10, 6] }, { key: 'enemy_dummy', pos: [9, 5] }, { key: 'enemy_dummy', pos: [11, 5] }, { key: 'enemy_dummy', pos: [10, 4] }],
    });
    const u = sel(h, id, 'skchr_f12yin_3');
    const bb = bbOf(u), t0 = tal(u, 0);
    h.step();
    const probs = [];
    const chance = h.b.rng.chance.bind(h.b.rng);
    h.b.rng.chance = (p) => { probs.push(p); return chance(p); };
    h.run(2);
    const atk0 = u.s.atk, iv0 = u.s.interval;
    assert.ok(probs.includes(t0.prob), 'plain chance before');
    probs.length = 0;
    const pos0 = h.b.enemies.map((e) => [e.x, e.y]);
    cast(h, u);
    approx(u.s.atk, atk0 * (1 + bb.atk));
    approx(u.s.interval, iv0 * (u.base.bat + bb.base_attack_time) / u.base.bat);
    assert.ok(h.runUntil(() => attacks(h, u, (c) => c.isSkill).length > 0, 5));
    const a = attacks(h, u, (c) => c.isSkill)[0];
    assert.equal(a.targets.length, bb['attack@max_target']);
    for (const t of a.targets) assert.equal(dealt(h, u, (c) => c.target === t && c.dmg.isSkill).length, 2, 'double hit');
    h.run(0.5);
    const moved = h.b.enemies.filter((e, i) => Math.hypot(e.x - pos0[i][0], e.y - pos0[i][1]) > 0.1);   // (the one below stops at the wall, 0.2 on)
    assert.equal(moved.length, bb['attack@max_target'], 'pushed');
    assert.ok(probs.length && probs.every((p) => p === bb['talent@prob']), `talent@prob ${probs}`);
    done(h);
  }
});

test('山 module FGT-X (夜深人静): an own 15 % physical dodge on top of 强壮肉体; no ASPD rider', () => {
  const h = run({ units: [{ chessId: 'chess_char_5_17_b', row: 10, col: 4, moduleId: 'uniequip_003_f12yin' }] });
  const u = h.unit('chess_char_5_17_b');
  h.step();
  approx(u.s.dodgePhys, 1 - (1 - tal(u, 1).prob) * (1 - u.def.traitBb.prob));
  assert.equal(u.s.aspd, u.base.aspd);
  done(h);
});

// =================================================================================================================
// 玛恩纳

test('玛恩纳 S1 未声张的怒火 (SEARCH): cast once an enemy is inside his initial range, not before; attacks attack@atk_scale × ATK (×1.1 游侠), DEF +', () => {
  for (const id of pair('19')) {
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [entry(id, 'skchr_mlynar_1', { row: 10, col: 3 })], enemies: [{ key: 'enemy_dummy', pos: [12, 9] }] });
    const u = sel(h, id, 'skchr_mlynar_1');
    const bb = bbOf(u), t0 = tal(u, 0);
    h.step();
    const def0 = u.s.def;
    // research 03 Addendum C1 (BWIKI): "解放者/阵法术师子职业干员 技能1，初始攻击范围内出现敌人后自动释放"
    u.skill.gainSp(1000);
    h.run(2);
    assert.equal(u.skill.activations, 0, `${id}: an enemy elsewhere on the field does not trigger SEARCH`);
    const e = h.spawn('enemy_dummy', { pos: [10, 4] });
    assert.ok(h.runUntil(() => u.skill.activations > 0 && !u.skill._spell, 1), `${id}: cast once an enemy is in range`);
    assert.ok(h.runUntil(() => u.skill.active, 1), `${id}: started after its begin clip (skills.js _beginCast)`);
    assert.equal(h.hooksOf('skillStart').find((c) => c.unit === u).reason, 'SEARCH');
    approx(u.s.def, def0 * (1 + bb.def));
    assert.ok(h.runUntil(() => dealt(h, u, (c) => c.target === e && c.dmg.isAttack).length > 0, 5));
    approx(dealt(h, u, (c) => c.target === e && c.dmg.isAttack)[0].amount, u.s.atk * bb['attack@atk_scale'] * t0.atk_scale_base);
    done(h);
  }
});

test('玛恩纳 S2 未宽解的悲哀: skill range, BAT +0.3 s, double hits at attack@atk_scale; a kill keeps the trait ramp at the end', () => {
  for (const id of pair('19')) {
    for (const kill of [true, false]) {
      const h = run({
        defs: { enemies: { enemy_dummy: dummy('enemy_dummy'), enemy_weak: dummy('enemy_weak', { hp: 10 }) } },
        units: [entry(id, 'skchr_mlynar_2', { row: 10, col: 3 })], enemies: [{ key: 'enemy_dummy', pos: [10, 4] }],
      });
      const u = sel(h, id, 'skchr_mlynar_2');
      const bb = bbOf(u), t0 = tal(u, 0);
      h.run(10);
      const iv0 = u.s.interval;
      cast(h, u);
      const ramp = u.trait.ramp;
      assert.ok(ramp > 0);
      approx(u.s.interval, iv0 * (u.base.bat + bb.base_attack_time) / u.base.bat);
      assert.ok(u.rangeKeySet.has(10 * COLS + 5), 'skill range (2 ahead)');
      assert.ok(h.runUntil(() => dealt(h, u, (c) => c.dmg.isAttack).length >= 2, 5));
      const hits = dealt(h, u, (c) => c.dmg.isAttack);
      assert.equal(hits.filter((c) => c.dmg.attackId === hits[0].dmg.attackId).length, 2, '二连击');
      approx(hits[0].amount, u.s.atk * bb['attack@atk_scale'] * t0.atk_scale_base);
      if (kill) { const e = h.b.enemies[0]; e.hp = 1; assert.ok(h.runUntil(() => !e.alive, 5), 'killed during the skill'); }
      assert.ok(h.runUntil(() => !u.skill.active, 30));
      if (kill) approx(u.trait.ramp, ramp, 'kept'); else assert.equal(u.trait.ramp, 0, 'reset');
      done(h);
    }
  }
});

// =================================================================================================================
// 安洁莉娜

test('安洁莉娜 S1 秘杖·速充模式: she attacks without the skill (attack SP), then ATK +', () => {
  for (const id of pair('20')) {
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [entry(id, 'skchr_aglina_1', { row: 10, col: 4 })], enemies: [{ key: 'enemy_dummy', pos: [10, 5] }] });
    const u = sel(h, id, 'skchr_aglina_1');
    const bb = bbOf(u);
    h.step();
    assert.ok(h.runUntil(() => dealt(h, u, (c) => c.dmg.isAttack && !c.dmg.isSkill).length > 0, 5), 'plain attacks off-skill');
    const atk0 = u.s.atk;
    assert.ok(h.runUntil(() => u.skill.active, 60), 'attack SP fills');
    approx(u.s.atk, atk0 * (1 + bb.atk));
    done(h);
  }
});

test('安洁莉娜 S2 秘杖·微粒模式 (SEARCH): no attack off-skill; interval ×base_attack_time, each attack damage_scale × ATK arts', () => {
  for (const id of pair('20')) {
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [entry(id, 'skchr_aglina_2', { row: 10, col: 4 })], enemies: [{ key: 'enemy_dummy', pos: [10, 5] }] });
    const u = sel(h, id, 'skchr_aglina_2');
    const bb = bbOf(u);
    h.run(2);
    assert.equal(dealt(h, u).length, 0, 'no attack off-skill');
    const iv0 = u.s.interval;
    cast(h, u);
    approx(u.s.interval, iv0 * bb.base_attack_time, '极大幅度缩短');
    assert.ok(h.runUntil(() => dealt(h, u, (c) => c.dmg.isAttack).length >= 5, 5));
    approx(dealt(h, u, (c) => c.dmg.isAttack)[0].amount, u.s.atk * bb.damage_scale);
    done(h);
  }
});

test('安洁莉娜 module DEC-X (实验用反重力模块): SP +0.2/s with an enemy in range', () => {
  const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [{ chessId: 'chess_char_5_20_b', row: 10, col: 4, moduleId: 'uniequip_003_aglina' }] });
  const u = h.unit('chess_char_5_20_b');
  h.run(0.5);
  assert.equal(u.s.spRecovery, u.base.spRecovery);
  h.spawn('enemy_dummy', { pos: [10, 5] });
  h.run(0.5);
  approx(u.s.spRecovery, u.base.spRecovery + tal(u, -1).sp_recovery_per_sec);
  done(h);
});

// =================================================================================================================
// 寒檀

test('寒檀 S1 迅捷打击·γ型: ATK +, ASPD + for the duration', () => {
  for (const id of pair('21')) {
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [entry(id, 'skcom_quickattack[3]', { row: 10, col: 4 })], enemies: [{ key: 'enemy_dummy', pos: [10, 5] }] });
    const u = sel(h, id, 'skcom_quickattack[3]');
    const bb = bbOf(u);
    h.step();
    const atk0 = u.s.atk, aspd0 = u.s.aspd;
    cast(h, u);
    approx(u.s.atk, atk0 * (1 + bb.atk));
    assert.equal(u.s.aspd, aspd0 + bb.attack_speed);
    h.run(rec(id, 'skcom_quickattack[3]').duration + 0.5);
    assert.equal(u.s.aspd, aspd0);
    done(h);
  }
});

// =================================================================================================================
// 妮芙

test('妮芙 S1 笞心击: ATK +; attacks add 10 % 凋亡 and, on a bursting target, extra_ep_damage_scale × ATK elemental', () => {
  for (const id of pair('22')) {
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [entry(id, 'skchr_nymph_1', { row: 10, col: 4 })], enemies: [{ key: 'enemy_dummy', pos: [10, 6] }] });
    const u = sel(h, id, 'skchr_nymph_1');
    const bb = bbOf(u), tb = u.def.traitBb;
    const e = h.b.enemies[0];
    h.step();
    const atk0 = u.s.atk;
    cast(h, u);
    approx(u.s.atk, atk0 * (1 + bb.atk));
    assert.ok(h.runUntil(() => during(h, u, dealt(h, u, (c) => c.dmg.isAttack && c.type === 'arts')).length > 0, 5));
    const hit = during(h, u, dealt(h, u, (c) => c.dmg.isAttack && c.type === 'arts'))[0];
    const ep = dealt(h, u, (c) => c.type === 'element' && c.t === hit.t);
    assert.ok(ep.length > 0, '凋亡损伤');
    approx(ep[0].amount, hit.amount * bb['attack@ep_damage_ratio']);
    assert.equal(tagged(h, u, 'nymphLash').length, 0, 'no burst yet');
    h.b.dealDamage(null, e, { type: 'element', element: 'apoptosis', amount: 5000 });
    assert.ok(h.runUntil(() => tagged(h, u, 'nymphLash', e).length > 0, 5));
    approx(tagged(h, u, 'nymphLash', e)[0].amount, u.s.atk * bb['attack@extra_ep_damage_scale'] * (tb.damage_scale ?? 1), 'extra (× PRI-X on the elite)');
    done(h);
  }
});

test('妮芙 S1 笞心击: the hit that sets the burst off has no extra damage (its buffs come before its damage), the next one does', () => {
  for (const id of pair('22')) {
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [entry(id, 'skchr_nymph_1', { row: 10, col: 4 })], enemies: [{ key: 'enemy_dummy', pos: [10, 6] }] });
    const u = sel(h, id, 'skchr_nymph_1');
    const e = h.b.enemies[0];
    h.step();
    // the burst comes with the first skill hit, as a hit whose 凋亡损伤 fills the gauge
    h.b.on('damaged', (c) => {
      if (c.source === u && c.target === e && c.dmg?.isAttack && c.type === 'arts' && !e.findBuff('apoptosisBurst')) h.b.dealDamage(null, e, { type: 'element', element: 'apoptosis', amount: 5000 });
    }, { priority: 50 });
    cast(h, u);
    const hits = () => during(h, u, dealt(h, u, (c) => c.dmg.isAttack && c.type === 'arts'));
    assert.ok(h.runUntil(() => hits().length >= 1, 5));
    assert.ok(e.findBuff('apoptosisBurst'), `${id}: burst from the first hit`);
    assert.equal(tagged(h, u, 'nymphLash', e).length, 0, `${id}: not on the hit that set it off`);
    assert.ok(h.runUntil(() => hits().length >= 2, 5));
    assert.equal(tagged(h, u, 'nymphLash', e).length, 1, `${id}: on the next hit`);
    done(h);
  }
});

test('妮芙 S3 心防溃决: skill range, ATK/ASPD +, 2 targets; attacks on a bursting target are elemental damage', () => {
  for (const id of pair('22')) {
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy', { res: 50 }) } }, units: [entry(id, 'skchr_nymph_3', { row: 10, col: 3 })], enemies: [{ key: 'enemy_dummy', pos: [10, 6] }, { key: 'enemy_dummy', pos: [9, 5] }] });
    const u = sel(h, id, 'skchr_nymph_3');
    const bb = bbOf(u), tb = u.def.traitBb;
    const [e1, e2] = h.b.enemies;
    h.step();
    h.b.dealDamage(null, e1, { type: 'element', element: 'apoptosis', amount: 5000 });
    const aspd0 = u.s.aspd;
    cast(h, u);
    approx(u.s.atk, u.base.atk * (1 + bb.atk + (u.findBuff('nymph:key')?.stacks ?? 0) * tal(u, 1).atk), 'ATK + (with the 窥心钥 stack of that burst)');
    assert.equal(u.s.aspd, aspd0 + bb.attack_speed);
    assert.ok(u.rangeKeySet.has(10 * COLS + 6), 'skill range');
    assert.ok(h.runUntil(() => attacks(h, u, (c) => c.isSkill).length > 0, 5));
    h.run(1);
    assert.equal(attacks(h, u, (c) => c.isSkill)[0].targets.length, bb['attack@max_target']);
    const b1 = dealt(h, u, (c) => c.target === e1 && c.dmg.isAttack && c.dmg.isSkill)[0];
    assert.equal(b1.type, 'elemental', 'burst target: elemental');
    const n2 = dealt(h, u, (c) => c.target === e2 && c.dmg.attackId === b1.dmg.attackId)[0];
    assert.equal(n2.type, 'arts');
    approx(b1.amount, 2 * n2.amount * bb['attack@split_atk_scale'] * (tb.damage_scale ?? 1), 'elemental ignores RES 50 (× PRI-X on the elite)');
    done(h);
  }
});

// =================================================================================================================
// 录武官

test('录武官 S1 触类旁通 (charges): the next heal restores heal_scale × ATK to 2 allies', () => {
  for (const id of pair('23')) {
    const h = run({
      defs: { chess: { t_a: ally('t_a'), t_b: ally('t_b') } },
      units: [entry(id, 'skchr_reckpr_1', { row: 10, col: 3 }), { chessId: 't_a', row: 10, col: 4 }, { chessId: 't_b', row: 10, col: 5 }],
    });
    const u = sel(h, id, 'skchr_reckpr_1');
    const bb = bbOf(u);
    const a = h.unit('t_a'), b = h.unit('t_b');
    h.step();
    assert.equal(u.skill.maxCharges, rec(id, 'skchr_reckpr_1').maxChargeTime);
    a.hp = a.s.maxHp * 0.6; b.hp = b.s.maxHp * 0.7;
    u.skill.gainSp(1000);
    assert.ok(h.runUntil(() => attacks(h, u, (c) => c.isSkill).length > 0, 5));
    const at = attacks(h, u, (c) => c.isSkill)[0];
    assert.equal(at.targets.length, bb.max_target);
    // the heals land as the shots reach them (projectile_chr_reckpr TRACE 10, ai.js opShot), at the skill's scale
    assert.ok(h.runUntil(() => [a, b].every((t) => heals(h, u, (c) => c.target === t).length > 0), 2));
    for (const t of [a, b]) approx(heals(h, u, (c) => c.target === t)[0].amount, u.s.atk * bb.heal_scale, t.defId);
    done(h);
  }
});

// =================================================================================================================
// modules: 'none' on the chess whose only module is the default one; default-skill machinery under other skills

test('module "none": 缇缇 heals 50 % (not 60 %), 乌尔比安 no healing ×1.2, 引星棘刺 no SP while a unit is out, 玛恩纳 no +100 % at deploy, 寒檀 full cost, 录武官 no ×1.15', () => {
  const h = run({
    defs: { enemies: { enemy_dummy: dummy('enemy_dummy') }, chess: { t_a: ally('t_a') } },
    units: [
      { chessId: 'chess_char_5_02_b', row: 9, col: 3, moduleId: 'none' }, { chessId: 'chess_char_5_05_b', row: 9, col: 4, moduleId: 'none' },
      { chessId: 'chess_char_5_15_b', row: 10, col: 3, moduleId: 'none' }, { chessId: 'chess_char_5_19_b', row: 10, col: 4, moduleId: 'none' },
      { chessId: 'chess_char_5_21_b', row: 11, col: 3, moduleId: 'none' }, { chessId: 'chess_char_5_23_b', row: 11, col: 4, moduleId: 'none' },
      { chessId: 't_a', row: 12, col: 9 },
    ],
    enemies: [{ key: 'enemy_dummy', pos: [10, 5] }],
  });
  const titi = h.unit('chess_char_5_02_b'), ulpia = h.unit('chess_char_5_05_b'), thorn = h.unit('chess_char_5_15_b');
  const mly = h.unit('chess_char_5_19_b'), sntlla = h.unit('chess_char_5_21_b'), reck = h.unit('chess_char_5_23_b');
  assert.equal(titi.profile.healRatio, 0.5);
  assert.equal(ulpia.s.healingTakenMul, 1);
  assert.equal(mly.trait.ramp, 0, 'no init_atk');
  assert.equal(sntlla.base.cost, raw('chess_char_5_21_b').statsBase.cost);
  const a = h.unit('t_a');
  a.hp = 3000;
  approx(h.b.heal(reck, a, 100), 100, 'no PHY-X');
  thorn.skill.gainSp(1000);
  assert.ok(h.runUntil(() => (thorn.mem.zones || []).length > 0, 5));
  h.run(0.5);
  assert.equal(thorn.findBuff('thorn2:module'), null, 'no ALC-X');
  done(h);
});

// thorn2_s2_damage / thorn2_s3_enemy_buff: NoSourceDamage MAGICAL, `_attackType` BUFF, `_setOriginalSource` (docs/rules/sim.md
// 「쏜즈 더 로드스타의 지속 피해는 무출처」)
test('引星棘刺 S2 / S3: the damage over time has no source — her damage bonus and penetration do not count, the kill stays hers — and keeps her as its original source', () => {
  for (const [skill, tag] of [['skchr_thorn2_2', 'alchemy'], ['skchr_thorn2_3', 'mySea']]) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy', { res: 50 }) }, chess: { t_a: ally('t_a') } },
      units: [entry('chess_char_5_15_a', skill, { row: 10, col: 3 }), { chessId: 't_a', row: 10, col: 4 }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 4] }],
    });
    const u = sel(h, 'chess_char_5_15_a', skill), e = h.enemies()[0], bb = bbOf(u);
    h.b.addBuff(u, { key: 'test:bonus', mods: { dmgDealtMul: 2, resIgnorePct: 1 } });
    cast(h, u);
    const ticks = () => creditedTag(h, u, tag, e);
    assert.ok(h.runUntil(() => ticks().length > 0, 5), `${skill}: a tick`);
    const [c] = ticks();
    assert.equal(c.source, null, `${skill}: no source`);
    assert.ok(c.dmg.originalSource && c.dmg.tags.includes('dot'), `${skill}: its original source, 持续伤害`);
    approx(c.amount, u.s.atk * bb.atk_scale * (1 - e.s.res / 100), `${skill}: her bonus and penetration do not count`);
    assert.ok(h.eventsOf('dmg').some((x) => x[5] === u.id || x[6] === u.id), `${skill}: the event still names her`);
    e.hp = 1;
    assert.ok(h.runUntil(() => !e.alive, 3));
    assert.ok(h.hooksOf('kill').some((k) => k.victim === e && k.killer === u), `${skill}: the kill is hers`);
    done(h);
  }
});

test('引星棘刺 S2: each enemy has its own 1 s timer, the first tick a fresh random 0–1 s after its entry; the healing cut, the regeneration and the ticks are on exactly while inside, one per unit', () => {
  // thorn2_s_2: AssignRandomValueToBB first_trigger_interval = Range(thorn2_autochess_delay_min 0, _max 1); thorn2_s2_heal `disableOverride`
  const id = 'chess_char_5_15_a';
  const h = run({
    defs: { enemies: { g: dummy('g') }, chess: { t_a: ally('t_a') } },
    units: [entry(id, 'skchr_thorn2_2', { row: 10, col: 3 }), { chessId: 't_a', row: 11, col: 5 }],
    enemies: [0, 1, 2, 3].map(() => ({ key: 'g', pos: [10, 5] })),
  });
  const u = sel(h, id, 'skchr_thorn2_2'), a = h.unit('t_a'), es = h.enemies(), bb = bbOf(u);
  for (const e of es) h.b.addBuff(e, { key: 'test:regen', mods: { hpRegen: 100 } });
  cast(h, u);
  assert.ok(h.runUntil(() => u.mem.zones?.length, 2), 'it reaches');
  mute(h, u);
  const z = u.mem.zones[0], t0 = h.b.time - h.b.dt;
  h.step();
  for (const e of es) {
    approx(e.s.healingTakenMul, bb.heal_scale, 'healing cut in the step after the reach');
    approx(e.s.hpRegen, 100 * (1 + bb.hp_recovery_per_sec), 'HP regeneration cut (HP_RECOVERY_PER_SEC FINAL_SCALER)');
  }
  approx(a.s.hpRegen, u.s.atk * bb.hp_recovery_per_sec_ratio_chr, 'the ally regenerates');
  h.run(2.5);
  const ticks = es.map((e) => creditedTag(h, u, 'alchemy', e).map((c) => c.t - t0));
  const first = ticks.map((t) => t[0]);
  assert.ok(first.every((t) => t >= 0 && t <= 1 + 3 * h.b.dt), `within 0–1 s: ${first}`);
  assert.ok(new Set(first.map((t) => Math.round(t / h.b.dt))).size > 1, `each its own draw: ${first}`);
  for (const t of ticks) approx(t[1] - t[0], 1, 'then every 1 s');
  // out and in again
  const e = es[0];
  e.x = 12;
  h.step(); h.step();
  assert.equal(e.s.healingTakenMul, 1, 'gone as it leaves');
  approx(e.s.hpRegen, 100);
  // a second unit on them: the cuts multiply
  h.b.removeBuff(u, 'test:mute');
  u.skill.gainSp(1000);
  assert.ok(h.runUntil(() => u.mem.zones.length === 2, 15), 'a second unit');
  h.step();
  approx(es[1].s.healingTakenMul, bb.heal_scale ** 2, 'one cut per unit');
  mute(h, u);
  assert.ok(h.runUntil(() => !u.mem.zones.length, 30), 'both stop');
  h.step();
  approx(es[1].s.healingTakenMul, 1, 'all let go');
  approx(a.s.hpRegen, 0);
  assert.ok(z.x > 5, 'it drifted away from her');
  done(h);
});

test('default-skill machinery stays with the default skill: 圣约送葬人 S1 never dodges, 缇缇 S1 has no sleep guard, 玛恩纳 S1 adds no Kazimierz mark', () => {
  const h = run({
    defs: { enemies: { enemy_hitter: dummy('enemy_hitter', { atk: 300, bat: 0.5 }) }, chess: { t_a: ally('t_a'), t_kaz: ally('t_kaz', { bonds: ['kazimierzShip'], stats: { atk: 500 } }) } },
    units: [entry('chess_char_5_01_a', 'skchr_excu2_1', { row: 9, col: 5 }), entry('chess_char_5_02_a', 'skchr_titi_1', { row: 10, col: 3 }), { chessId: 't_a', row: 10, col: 4 },
      entry('chess_char_5_19_a', 'skchr_mlynar_1', { row: 12, col: 5 }), { chessId: 't_kaz', row: 12, col: 4 }],
    enemies: [{ key: 'enemy_hitter', pos: [9, 5] }, { key: 'enemy_hitter', pos: [12, 5] }],
  });
  const ex = h.unit('chess_char_5_01_a'), ti = h.unit('chess_char_5_02_a'), ml = h.unit('chess_char_5_19_a');
  for (const u of [ex, ti, ml]) u.skill.gainSp(1000);
  // (缇缇 S1 starts after its begin clip — skills.js _beginCast — and its sleep can catch 圣约送葬人's enemy before his
  // first attack: he casts as it wakes)
  assert.ok(h.runUntil(() => ex.skill.activations > 0 && ti.skill.activations > 0 && ml.skill.activations > 0 && !ml.skill._spell, 6));
  assert.equal(h.hooksOf('dodge')?.length ?? 0, 0);
  assert.equal(h.eventsOf('fx').filter((e) => e[1] === 'dodge' && e[4]?.id === ex.id).length, 0, 'no S2 dodge');
  const a = h.unit('t_a');
  h.b.dealDamage(null, a, { amount: 1e9, type: 'true' });
  assert.ok(!a.alive, 'no S3 sleep guard');
  assert.equal(tagged(h, ml, 'mlynarMark').length, 0, 'no S3 mark');
  done(h);
});

// =================================================================================================================
// adversarial review regressions

test('号角 S1 / 塞雷娅 S1 (自动触发, elite: 2 charges): hits never arm them; a cast "next attack" still waiting never spends the other charge', () => {
  // 号角 S1: the data rule DEFAULT — each charge is cast with one of her attacks (hits taken do nothing)
  {
    const id = 'chess_char_5_08_b';
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } }, units: [entry(id, 'skchr_horn_1', { row: 10, col: 2 })], enemies: [{ key: 'enemy_dummy', pos: [10, 6] }] });
    const u = sel(h, id, 'skchr_horn_1');
    const e = h.b.enemies[0];
    const starts = () => h.hooksOf('skillStart').filter((c) => c.unit === u);
    h.step();
    u.atkCd = 3;
    u.skill.gainSp(1000);
    assert.equal(u.skill.charges, 2, `${id}: 2 charges`);
    for (let i = 0; i < 3; i++) h.b.dealDamage(e, u, { amount: 10, type: 'phys' });
    assert.equal(starts().length, 0, 'hits do not arm it');
    assert.ok(h.runUntil(() => starts().length >= 2, 15), 'both charges are cast');
    // (cast as a swing starts; its attack strikes at the clip's damage frame)
    assert.ok(h.runUntil(() => h.hooksOf('attack').filter((c) => c.attacker === u && c.isSkill).length >= 2, 5));
    const shots = h.hooksOf('attack').filter((c) => c.attacker === u && c.isSkill);
    assert.equal(new Set(shots.slice(0, 2).map((c) => c.t)).size, 2, 'one charge per attack');
    done(h);
  }
  // 塞雷娅 S1: DEFAULT + an ally of the area at ≤ half HP — a charge is cast (技力 spent) the moment one is there and its
  // heal replaces her next attack; while it waits the other charge is not spent
  {
    const id = 'chess_char_5_11_b';
    const h = run({ defs: { enemies: { enemy_dummy: dummy('enemy_dummy') }, chess: { t_low: ally('t_low'), t_low2: ally('t_low2') } },
      units: [entry(id, 'skchr_demkni_1', { row: 10, col: 4 }), { chessId: 't_low', row: 11, col: 4 }, { chessId: 't_low2', row: 9, col: 4 }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 4] }] });
    const u = sel(h, id, 'skchr_demkni_1');
    const e = h.b.enemies[0];
    const starts = () => h.hooksOf('skillStart').filter((c) => c.unit === u).length;
    h.step();
    u.atkCd = 2;
    u.skill.gainSp(1000);
    assert.equal(u.skill.charges, 2, `${id}: 2 charges`);
    for (let i = 0; i < 3; i++) h.b.dealDamage(e, u, { amount: 10, type: 'phys' });
    h.step();
    assert.equal(starts(), 0, 'hits do not arm it');
    h.unit('t_low').hp = h.unit('t_low').s.maxHp * 0.3;
    h.unit('t_low2').hp = h.unit('t_low2').s.maxHp * 0.3;
    h.run(1);
    assert.equal(starts(), 1, 'the injured allies cast one charge at once');
    assert.ok(u.skill.pending, 'its heal waits for her attack');
    assert.equal(u.skill.charges, 1, 'the second charge stays stored');
    // (the heal lands at the clip's damage frame of her next swing)
    assert.ok(h.runUntil(() => heals(h, u).length >= 1, 3));
    assert.ok(h.runUntil(() => starts() === 2, 5), 'then the other charge, for the other ally');
    assert.ok(h.runUntil(() => heals(h, u).length >= 2, 3));
    assert.equal(heals(h, u).length, 2);
    assert.notEqual(heals(h, u)[0].target, heals(h, u)[1].target);
    assert.ok(!u.skill.pending);
    mute(h, u);
    u.skill.gainSp(1000);
    h.unit('t_low').hp = h.unit('t_low').s.maxHp * 0.3;
    h.run(3);
    assert.equal(starts(), 2, `${id}: silenced`);
    done(h);
  }
});

test('圣约送葬人 module REA-Y: the reaper heal stays the base 50 per enemy hit (the module trait "value" 12 is display-only: the ASPD text); REA-X 60, none 50', () => {
  for (const [moduleId, want] of [['uniequip_003_excu2', 50], ['uniequip_002_excu2', 60], ['none', 50]]) {
    const h = run({
      defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
      units: [{ chessId: 'chess_char_5_01_b', row: 10, col: 4, moduleId }], enemies: [{ key: 'enemy_dummy', pos: [10, 5] }],
    });
    const u = h.unit('chess_char_5_01_b');
    assert.equal(u.profile.selfHeal, want, moduleId);
    mute(h, u);
    u.hp = u.s.maxHp / 2;
    assert.ok(h.runUntil(() => heals(h, u, (c) => c.target === u).length > 0, 5), moduleId);
    approx(heals(h, u, (c) => c.target === u)[0].amount, want, `${moduleId}: one enemy hit`);
    done(h);
  }
});

test('号角 ISW-A (号角特限证章) and 凛御银灰 CSR-X (邀约): only their stats in this mode — the trait is 集成战略\'s, the cost cut a deployment cost', () => {
  for (const [id, moduleId] of [['chess_char_5_08_b', 'uniequip_004_horn'], ['chess_char_5_14_b', 'uniequip_002_svash2']]) {
    const m = raw(id).modules.find((x) => x.uniEquipId === moduleId);
    assert.ok(m, `${id}: ${moduleId} is a choice`);
    const plainDef = ds.getChess(id, { moduleId: 'none' }), def = ds.getChess(id, { moduleId });
    assert.equal(def.stats.maxHp, plainDef.stats.maxHp + m.attr.maxHp, `${moduleId}: HP + attr`);
    assert.equal(def.stats.atk, plainDef.stats.atk + m.attr.atk, `${moduleId}: ATK + attr`);
    assert.equal(def.stats.def, plainDef.stats.def + (m.attr.def ?? 0), `${moduleId}: DEF + attr`);
    const h = run({
      defs: { enemies: { enemy_walk: enemyRec({ key: 'enemy_walk', hp: 1e7, speed: 1 }) } },
      units: [{ chessId: id, row: 9, col: 5, moduleId, carryState: { sp: 999 } }], enemies: [{ key: 'enemy_walk', route: 0, time: 1 }],
    });
    const u = h.unit(id);
    h.run(20);
    assert.equal(u.s.aspd, u.base.aspd, `${moduleId}: no FOR-Y ASPD`);
    assert.ok(!u.profile.calcMul, `${moduleId}: no FOR-X blocked bonus`);
    assert.ok(dealt(h, u).length > 0, `${moduleId}: fights`);
    done(h);
  }
});
