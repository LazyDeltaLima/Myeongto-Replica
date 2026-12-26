// test/content/op_bgsnow.test.js — the 自选 operator kit of 鸿雪 (char_4055_bgsnow, 6★ 重射手; kit
// server/sim/content/kits/ops/op-bgsnow.js) and of her summon “打字机” (token_10026_bgsnow_subbow), fielded the production
// way (a DIY slot + its `diy` pick, simdata getDiy; the typewriter as the placed hand piece of her player) in every form:
// tiers 5 / 6, normal (E2 Lv1, skill rank 4, no module) and elite (E2 Lv60, rank 7) with no module, ARC-Y “打字机色带” or
// ARC-X “仪式感” at stage 1 (tier 5) / 3 (tier 6). Numbers from data/backups.json; the fidelity checklist of kits/README.md.
// Run: node --test test/content/op_bgsnow.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { makeBattle, enemyRec, checkInvariants, castNow } from '../helpers/battleHarness.js';
import { KITTED_CHARS, KITS } from '../../server/sim/content/kits/index.js';
import { diyPool, validateDiyPicks } from '../../shared/diy.js';
import { opShot } from '../../server/sim/ai.js';
import { unitInfo } from '../../server/sim/snapshot.js';
import { shotKeyOf, shotFlightOf } from '../../public/js/render/fx/projectiles.js';
import { shotEnds } from '../../shared/shotFlight.js';
import { createFxLayer } from '../../public/js/render/fxgame.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}.json`, import.meta.url), 'utf8'));
const CHESS = load('chess');
const BACKUPS = load('backups');
const SNOW = 'char_4055_bgsnow';
const TOK = 'token_10026_bgsnow_subbow';
const FORMS = BACKUPS.units[SNOW].forms;
const TOKREC = BACKUPS.tokens[TOK];
const SLOT = { 5: 'chess_char_5_diy1_a', 6: 'chess_char_6_diy1_a' };
const Y = 'uniequip_002_bgsnow', X = 'uniequip_003_bgsnow';
const S1 = 'skchr_bgsnow_1', S2 = 'skchr_bgsnow_2', S3 = 'skchr_bgsnow_3';
const statusOf = (tier, elite) => (elite ? (tier === 5 ? '2/60/7/1' : '2/60/7/3') : '2/1/4/0');
const formOf = (tier, elite) => FORMS[statusOf(tier, elite)];
const skillOf = (tier, elite, id) => formOf(tier, elite).skills.find((s) => s.skillId === id);
const modOf = (tier, mod) => (mod ? formOf(tier, true).modules.find((m) => m.uniEquipId === mod) : null);
/** The typewriter's variant of a form, with the pick's skill / module (getDiyToken). */
const tokOf = (tier, elite, skill, mod) => {
  let v = TOKREC.variants[`${SNOW}@${statusOf(tier, elite)}`];
  if (v.bySkill?.[skill]) v = { ...v, ...v.bySkill[skill] };
  if (mod && v.byModule?.[mod]) v = { ...v, ...v.byModule[mod] };
  return v;
};
const approx = (a, b, msg, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${msg}: ${a} vs ${b}`);
const dummy = (key, o = {}) => enemyRec({ key, hp: 1e9, speed: 0, mass: 0, ...o });
const ENEMIES = { enemy_dummy: dummy('enemy_dummy'), enemy_fly: dummy('enemy_fly', { motion: 'FLY' }) };
const FORMS_ALL = [[5, false, null], [6, false, null], ...[5, 6].flatMap((t) => [null, Y, X].map((m) => [t, true, m]))];

/** 鸿雪 as uid 1 at (10, 5) facing RIGHT; `tok` = the typewriter piece's tile (uid 2) or null. */
function field({ tier = 5, elite = false, mod = null, skill = 0, tok = null, tokDir = null, tokFirst = false, seed = 5, others = [] } = {}) {
  const op = { uid: 1, diy: { slot: SLOT[tier], charId: SNOW, skillIndex: skill, uniEquipId: mod }, elite, row: 10, col: 5 };
  const piece = tok ? [{ uid: 2, kind: 'token', tokenId: TOK, ownerUid: 1, row: tok[0], col: tok[1], ...(tokDir ? { dir: tokDir } : {}) }] : [];
  const h = makeBattle({
    defs: { enemies: ENEMIES }, timeLimit: 900, autoFinish: false, seed,
    flags: { dpPerSec: 0, dpMax: 999 }, hooks: ['damaged', 'skillStart', 'skillEnd', 'statusApplied', 'death', 'deploy', 'attack', 'dodge'], captureNoisy: true,
    units: tokFirst ? [...piece, op, ...others] : [op, ...piece, ...others],
  });
  h.step();
  return { h, u: h.unit(1), t: h.b.allyUnits.find((a) => a.kind === 'token' && a.defId === TOK) ?? null };
}
const from = (h, src) => h.hooksOf('damaged').filter((c) => c.source === src);
function done(h) {
  checkInvariants(h.b);
  assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
}
const label = ([tier, elite, mod]) => `T${tier} ${elite ? 'elite' : 'normal'} ${mod ?? 'none'}`;

test('鸿雪 in every 自选 form: her kit, the form\'s stats + module attributes, 3-6, ranged physical, hits air, blocks 1, ground-targetable, the data triggers; offered as a pick', () => {
  assert.equal(typeof KITS[SNOW], 'function');
  for (const f of FORMS_ALL) {
    const [tier, elite, mod] = f;
    for (const skill of [0, 1, 2]) {
      const { h, u } = field({ tier, elite, mod, skill });
      const form = formOf(tier, elite), m = elite ? modOf(tier, mod) : null;
      assert.deepEqual([u.def.charId, u.def.diyFor, u.skill.id, !!u.kit.generic, u.kit.skillSource], [SNOW, SLOT[tier], form.skills[skill].skillId, false, 'skills'], label(f));
      assert.deepEqual([u.base.maxHp, u.base.atk, u.base.def, u.base.respawnTime],
        [form.stats.maxHp + (m?.attr.maxHp ?? 0), form.stats.atk + (m?.attr.atk ?? 0), form.stats.def + (m?.attr.def ?? 0), form.stats.respawnTime + (m?.attr.respawnTime ?? 0)], `${label(f)}: stats`);
      assert.deepEqual([u.s.blockCnt, u.profile.attack, u.profile.canHitFly, u.profile.dmgType, u.base.bat], [1, 'ranged', true, 'phys', 1.6], `${label(f)}: 重射手`);
      assert.deepEqual(u.liveRangeGrid, form.rangeGrid, `${label(f)}: 3-6`);
      assert.equal(u.skill.rule, skill === 0 ? 'SP_FULL' : form.skills[skill].trigger.rule, `${label(f)}: the data's trigger (S1 AUTO: at full SP)`);
      assert.ok(!u.s.flags.liftoff && !u.s.flags.camou && !u.s.flags.stealth, `${label(f)}: ground enemies target her`);
      done(h);
    }
  }
  assert.deepEqual(formOf(6, true).skills.map((s) => s.trigger.rule), ['DEFAULT', 'DEFAULT', 'DEFAULT']);
  // MANUAL S2 / S3: no row of their own → DEFAULT on their 3-1 box (_DefaultTriggerSkill)
  assert.deepEqual(formOf(6, true).skills.slice(1).map((s) => s.trigger.customRangeGrid), [formOf(6, true).skills[1].rangeGrid, formOf(6, true).skills[2].rangeGrid]);
  assert.deepEqual([modOf(5, Y).attr, modOf(6, Y).attr, modOf(5, X).attr, modOf(6, X).attr],
    [{ maxHp: 130, atk: 55 }, { maxHp: 170, atk: 75 }, { atk: 80, def: 10, respawnTime: -25 }, { atk: 120, def: 16, respawnTime: -25 }]);
  const data = { chess: CHESS, backups: BACKUPS };
  assert.ok(KITTED_CHARS.includes(SNOW) && [5, 6].every((t) => diyPool(t, { data, kitted: KITTED_CHARS }).includes(SNOW)));
  assert.equal(validateDiyPicks({ [SLOT[5]]: { charId: SNOW, skillIndex: 1, uniEquipId: X } }, { data, kitted: KITTED_CHARS }).ok, true);
});

test('S1 抑扬格 (AUTO, attack SP 29 / 25, cast at full SP): after that many attacks ATK +35 % / +50 % until she leaves the field, every attack meanwhile 30 % to deal ×145 % / ×160 %', () => {
  for (const [tier, elite] of [[5, false], [6, true]]) {
    const sk = skillOf(tier, elite, S1);
    assert.deepEqual([sk.spCost, sk.bb.atk, sk.bb.prob, sk.bb.atk_scale], elite ? [25, 0.5, 0.3, 1.6] : [29, 0.35, 0.3, 1.45], `T${tier}`);
    const { h, u } = field({ tier, elite, skill: 0, seed: 12 });
    assert.deepEqual([u.skill.kind, u.skill.rule, u.skill.spType], ['toggle', 'SP_FULL', 'attack'], `T${tier}`);
    h.spawn('enemy_dummy', { pos: [11, 6] });
    assert.ok(h.runUntil(() => u.skill.active, 60), `T${tier}: cast`);
    const before = from(h, u);
    assert.equal(before.length, sk.spCost, `T${tier}: after ${sk.spCost} attacks`);
    assert.ok(before.every((c) => Math.abs(c.amount - u.base.atk) < 1e-6), `T${tier}: plain before it`);
    approx(u.s.atk, u.base.atk * (1 + sk.bb.atk), `T${tier}: ATK`);
    h.run(500);
    assert.ok(u.skill.active, `T${tier}: 持续时间无限`);
    const after = from(h, u).slice(before.length);
    const atk = u.base.atk * (1 + sk.bb.atk);
    for (const c of after) assert.ok([atk, atk * sk.bb.atk_scale].some((v) => Math.abs(c.amount - v) < 1e-6), `T${tier}: ${c.amount}`);
    const r = after.filter((c) => c.amount > atk + 1e-6).length / after.length;
    assert.ok(Math.abs(r - sk.bb.prob) < 0.06, `T${tier}: ${r}`);
    h.b.retreat(u);
    assert.ok(!u.skill.active, `T${tier}: ends when she leaves`);
    done(h);
  }
});

test('S2 点题 (MANUAL, 2 charges, DEFAULT on its 3-1 box): an enemy 3 tiles ahead (3-1, not 3-6) casts it and is struck at once: atk_scale × ATK as a 普通伤害 attack, then twice as 持续伤害 (not dodgeable); her card range stays 3-6', () => {
  for (const [tier, elite] of [[5, false], [6, true]]) {
    const sk = skillOf(tier, elite, S2);
    assert.deepEqual([sk.bb.atk_scale, sk.bb.respawn_time, sk.maxChargeTime, sk.spCost, sk.initSp], elite ? [2, 0.6, 2, 10, 6] : [1.8, 0.65, 2, 11, 3], `T${tier}`);
    const { h, u } = field({ tier, elite, skill: 1, seed: 3 });
    assert.deepEqual([u.skill.kind, u.skill.rule, u.skill.maxCharges], ['charges', 'DEFAULT', 2], `T${tier}`);
    u.skill.gainSp(999);
    h.run(1);
    assert.equal(u.skill.activations, 0, `T${tier}: nobody in range`);
    const e = h.spawn('enemy_dummy', { pos: [10, 8] });
    h.b.addBuff(e, { key: 'test:dodge', mods: { dodgePhys: 1 } });
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 1), `T${tier}: cast for the enemy on 3-1`);
    const tc = h.b.time;
    assert.deepEqual(u.liveRangeGrid, formOf(tier, elite).rangeGrid, `T${tier}: the card keeps 3-6`);
    h.run(1.5);
    const atk = h.hooksOf('attack').filter((c) => c.attacker === u);
    // 立即: the cast's own ability (skill cast data: a 'state' cast playing Skill_2) attacks at the clip's OnAttack
    assert.deepEqual([sk.cast?.mode, sk.cast?.clip], ['state', 'Skill_2'], `T${tier}: cast`);
    approx(atk[0].t, tc + sk.cast.hit, `T${tier}: 立即 — at Skill_2's OnAttack`, 0.05);
    assert.equal(atk[0].isSkill, true);
    const dodged = h.hooksOf('dodge').filter((c) => c.source === u);
    const hits = from(h, u);
    assert.equal(dodged.length, 1, `T${tier}: the 普通伤害 hit can be dodged (a dodge enemy)`);
    assert.equal(hits.length, 2, `T${tier}: the two 持续伤害 hits cannot`);
    for (const c of hits) {
      approx(c.amount, u.s.atk * sk.bb.atk_scale, `T${tier}: ×${sk.bb.atk_scale}`);
      assert.deepEqual([c.dmg.isAttack, c.dmg.canDodge, c.dmg.tags.includes('dot'), c.type], [false, false, true, 'phys']);
    }
    assert.equal(u.skill.charges, 1, `T${tier}: one of two charges spent`);
    h.b.removeBuff(e, 'test:dodge');
    const n0 = from(h, u).length;
    h.run(3.5);
    const second = from(h, u).slice(n0).filter((c) => c.dmg.isSkill);
    assert.deepEqual(second.map((c) => [c.dmg.isAttack, c.dmg.tags.includes('dot')]), [[true, false], [false, true], [false, true]], `T${tier}: the second charge 3 s later: 普通 then 2 × 持续`);
    done(h);
  }
});

test('S3 锐笔速写 (MANUAL, DEFAULT on its 3-1 box): an enemy only on [0,3] casts it; range 3-1 (and back), interval 1.6 − 0.6 s, ×155 % / 170 % off her line, ×185 % / 215 % on the 正前方3格', () => {
  for (const [tier, elite] of [[5, false], [6, true]]) {
    const sk = skillOf(tier, elite, S3);
    assert.deepEqual([sk.duration, sk.bb.base_attack_time, sk.bb.atk_scale, sk.bb['bgsnow_s_3[atk_up].atk_scale'], sk.rangeId], elite ? [27, -0.6, 1.7, 2.15, '3-1'] : [26, -0.6, 1.55, 1.85, '3-1'], `T${tier}`);
    const { h, u } = field({ tier, elite, skill: 2, seed: 7 });
    assert.deepEqual([u.skill.kind, u.skill.rule], ['duration', 'DEFAULT']);
    u.skill.gainSp(999);
    const far = h.spawn('enemy_dummy', { pos: [10, 8] });
    assert.ok(h.runUntil(() => u.skill.active, 1), `T${tier}: cast for [0,3] (outside 3-6)`);
    assert.deepEqual(u.liveRangeGrid, sk.rangeGrid, `T${tier}: 3-1 while it runs`);
    approx(u.s.interval, 1.0, `T${tier}: interval`);
    const side = h.spawn('enemy_dummy', { pos: [11, 7] });
    h.b.kill(far, null);
    const front = h.spawn('enemy_dummy', { pos: [10, 7] });
    h.run(8);
    const onFront = from(h, u).filter((c) => c.dmg.isAttack && c.target === front);
    h.b.kill(front, null);
    h.run(4);
    const onSide2 = from(h, u).filter((c) => c.dmg.isAttack && c.target === side);
    assert.ok(onFront.length > 3 && onSide2.length > 1, `T${tier}: both struck (${onFront.length} / ${onSide2.length})`);
    for (const c of onFront) approx(c.amount, u.base.atk * sk.bb['bgsnow_s_3[atk_up].atk_scale'], `T${tier}: 正前方3格`);
    for (const c of onSide2) approx(c.amount, u.base.atk * sk.bb.atk_scale, `T${tier}: off the line`);
    u.skill.timeLeft -= 999;
    h.step(2);
    assert.deepEqual(u.liveRangeGrid, formOf(tier, elite).rangeGrid, `T${tier}: back to 3-6`);
    approx(u.s.interval, 1.6, `T${tier}: interval back`);
    done(h);
  }
});

test('ARC-Y 打字机色带 trait: ×105 % and no dodge on her straight line ahead (stages 1 and 3) — 点题\'s 持续伤害 hits too; off the line it dodges; ARC-X / no module nothing', () => {
  for (const f of FORMS_ALL) {
    const [tier, elite, mod] = f;
    const y = elite && mod === Y;
    const { h, u } = field({ tier, elite, mod, skill: 1, seed: 3 });
    u.skill.charges = 0; u.skill.sp = 0;
    h.b.addBuff(u, { key: 'test:noSp', flags: { noSp: true } });
    const front = h.spawn('enemy_dummy', { pos: [10, 7] });
    const side = h.spawn('enemy_dummy', { pos: [11, 7] });
    for (const e of [front, side]) h.b.addBuff(e, { key: 'test:dodge', mods: { dodgePhys: 1 } });
    h.run(12);
    const onFront = from(h, u).filter((c) => c.target === front);
    if (y) {
      assert.ok(onFront.length > 4, `${label(f)}: the front enemy is hit`);
      for (const c of onFront) approx(c.amount, u.s.atk * 1.05, `${label(f)}: ×1.05`);
      // 点题 on the front enemy: all three hits ×1.05
      h.b.removeBuff(u, 'test:noSp');
      u.skill.addCharge(1);
      const n0 = from(h, u).length;
      h.run(1.5); // (mid-swing of her attack loop: the cast's attack follows that swing — 立即 itself is the S2 test's)
      const s2 = from(h, u).slice(n0).filter((c) => c.dmg.isSkill);
      assert.equal(s2.length, 3, `${label(f)}: 点题's three hits land`);
      for (const c of s2) approx(c.amount, u.s.atk * skillOf(tier, true, S2).bb.atk_scale * 1.05, `${label(f)}: 点题 ×1.05`);
      h.b.kill(front, null);
      h.run(6);
      assert.ok(h.hooksOf('dodge').filter((c) => c.source === u && c.target === side).length > 2, `${label(f)}: off the line it dodges`);
    } else {
      assert.equal(onFront.length, 0, `${label(f)}: every attack dodged`);
    }
    done(h);
  }
});

test('“打字机”: her placed piece runs its kit (not the generic one) — the variant\'s stats (ARC-Y stage 3 stronger), untargetable, 3-2, blocks 0, hits air; deploys with the board, leaves after 25 s, back on its tile after 40 s (S2: ×65 % / ×60 %) for 5 DP, never while 鸿雪 is down', () => {
  for (const f of FORMS_ALL) {
    const [tier, elite, mod] = f;
    for (const skill of [0, 1, 2]) {
      const v = tokOf(tier, elite, skill, elite ? mod : null);
      const { h, t } = field({ tier, elite, mod, skill, tok: [12, 3], tokFirst: skill === 1 });
      assert.ok(t && t.alive && t.deployed, `${label(f)} S${skill + 1}: deployed with the board`);
      assert.deepEqual([!!t.kit.generic, t.skill.id, t.base.atk, t.base.maxHp, t.base.respawnTime, t.base.cost], [false, v.skill.skillId, v.stats.atk, v.stats.maxHp, 40, 5], `${label(f)} S${skill + 1}`);
      assert.deepEqual([!!t.s.flags.untargetable, t.s.blockCnt, t.profile.canHitFly, t.profile.attack, t.liveRangeGrid], [true, 0, true, 'ranged', [[0, 0], [0, 1], [0, 2], [0, 3]]], `${label(f)} S${skill + 1}: 不会受到攻击`);
      done(h);
    }
  }
  assert.deepEqual([tokOf(5, false, 0).stats.atk, tokOf(5, true, 0).stats.atk, tokOf(6, true, 0, Y).stats.atk, tokOf(5, true, 0, Y).stats.atk], [666, 799, 869, 799]);
  // life and redeploys (S1: 40 s; S2: ×respawn_time)
  for (const [tier, elite, skill, mul] of [[5, false, 0, 1], [5, false, 1, 0.65], [6, true, 1, 0.6]]) {
    const { h, u, t } = field({ tier, elite, skill, tok: [12, 3] });
    h.b.players[0].dp = 20;
    assert.ok(h.runUntil(() => !t.alive, 26));
    approx(h.b.time, 25, `T${tier} S${skill + 1}: 25 s`, 0.05);
    assert.equal(h.hooksOf('death').find((c) => c.unit === t).reason, 'expired');
    assert.ok(h.runUntil(() => t.alive, 60));
    approx(h.b.time, 25 + 40 * mul, `T${tier} S${skill + 1}: back after ${40 * mul} s`, 0.3);
    assert.deepEqual([t.tileR, t.tileC, h.b.players[0].dp], [12, 3, 15], `T${tier} S${skill + 1}: on its tile, 5 DP`);
    assert.ok(u.alive);
    done(h);
  }
  // 鸿雪 down: the typewriter waits for her
  const { h, u, t } = field({ tier: 5, elite: false, skill: 0, tok: [12, 3] });
  h.b.players[0].dp = 0;
  h.run(10);
  h.b.kill(u, null);
  h.run(60);
  assert.ok(!t.alive, 'not while 鸿雪 is down');
  h.b.players[0].dp = u.cardCost + 5;
  assert.ok(h.runUntil(() => u.alive, 30), '鸿雪 back');
  assert.ok(h.runUntil(() => t.alive, 1), 'then the typewriter');
  done(h);
});

test('“打字机”\'s skill is the copy of hers, free once per deployment: S1 ATK +35 % / +50 % for good with the 30 % proc, S2 three hits of ×180 % / ×200 % (普通 + 2 × 持续), S3 4-1 + interval −0.6 s + ×185 % / ×215 % until it leaves', () => {
  for (const [tier, elite] of [[5, false], [6, true]]) {
    for (const skill of [0, 1, 2]) {
      const v = tokOf(tier, elite, skill, null);
      const tb = v.skill.bb;
      const { h, t } = field({ tier, elite, skill, tok: [11, 5], seed: 4 });
      h.spawn('enemy_dummy', { pos: [11, 7] });
      assert.deepEqual([t.skill.rule, t.skill.spCost, t.skill.charges], ['DEFAULT', 0, 1], `T${tier} S${skill + 1}: free, ready`);
      // the copies' cast records (tools/build-data.mjs tokenVariant; docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 소환물의
      // 스킬): all three switch to the Skill state; the S1 / S3 copies are buff casts, the S2 copy an attack timed as one
      const k = t.skill.cast;
      assert.deepEqual([k?.mode, k?.time, k?.clip, k?.need?.[0]?.sel ?? null], skill === 1 ? ['state', 0, 'Attack', 'range'] : ['state', null, null, null], `T${tier} S${skill + 1}: its cast record`);
      assert.ok(h.runUntil(() => t.skill.activations === 1 && !t.skill._spell, 1), `T${tier} S${skill + 1}: cast at its first attack`);
      if (skill === 0) {
        approx(t.s.atk, t.base.atk * (1 + tb.atk), `T${tier}: S1 copy ATK`);
        h.run(20);
        assert.ok(t.skill.active, `T${tier}: S1 copy stays`);
        const hits = from(h, t);
        const atk = t.base.atk * (1 + tb.atk);
        assert.ok(hits.some((c) => Math.abs(c.amount - atk * tb.atk_scale) < 1e-6) && hits.some((c) => Math.abs(c.amount - atk) < 1e-6), `T${tier}: S1 copy procs ×${tb.atk_scale}`);
      } else if (skill === 1) {
        h.run(0.5);
        const s2 = from(h, t).filter((c) => c.dmg.isSkill);
        assert.deepEqual(s2.map((c) => [c.dmg.isAttack, c.dmg.tags.includes('dot')]), [[true, false], [false, true], [false, true]], `T${tier}: S2 copy`);
        for (const c of s2) approx(c.amount, t.base.atk * tb.atk_scale, `T${tier}: S2 copy ×${tb.atk_scale}`);
      } else {
        assert.deepEqual(t.liveRangeGrid, [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], `T${tier}: S3 copy 4-1`);
        approx(t.s.interval, 1.0, `T${tier}: S3 copy interval`);
        h.run(3);
        for (const c of from(h, t).filter((x) => x.dmg.isSkill)) approx(c.amount, t.base.atk * tb['attack@atk_scale'], `T${tier}: S3 copy ×${tb['attack@atk_scale']}`);
        // no time of its own (subbow_s_3[switch_mode] INFINITY): past the table's `duration`, off only as the typewriter leaves
        // (docs/rules/diy.md 「소환물의 SP 0 수동 스킬은 배치마다 한 번」)
        assert.ok(h.runUntil(() => !t.skill.active, 30), `T${tier}: S3 copy ends`);
        assert.ok(!t.alive && h.b.time > v.skill.duration + 4, `T${tier}: S3 copy past ${v.skill.duration} s, until it leaves at 25 s (${h.b.time})`);
      }
      h.run(24);
      // all three copies once per deployment: the S2 copy's recast after each block (the client before the 2026-12-02 fix)
      // is withdrawn (docs/rules/diy.md 「소환물의 SP 0 수동 스킬은 배치마다 한 번」)
      assert.equal(t.skill.activations, 1, `T${tier} S${skill + 1}: once per deployment`);
      done(h);
    }
  }
});

test('“打字机”\'s S2 copy attack flies projectile_chr_bgsnow_subbow_s2 by its skill shot record (muzzle → hit point at 10); its normal attacks fly projectile_chr_bgsnow_subbow by its own record (docs/rules/sim.md 「투사체의 출발·도착 점」)', () => {
  const rec = TOKREC.skillShots?.sktok_bgsnow_2, base = TOKREC.shot?.base;
  assert.ok(rec?.from?.F && rec.speed === 10 && rec.mp === 2 && rec.clip === 'Attack', 'its skill shot record (tools/build-data.mjs tokenSkillShots)');
  assert.ok(base?.key === 'projectile_chr_bgsnow_subbow' && base.from?.F && base.speed === 10 && base.clip === 'Attack', 'its normal attack\'s record (tools/build-data.mjs tokenShot)');
  for (const skill of [1, 0]) {
    const { h, t } = field({ tier: 6, elite: true, skill, tok: [11, 5], seed: 4 });
    const shots = [];
    const add = h.b.addProjectile.bind(h.b);
    h.b.addProjectile = (p) => { if (p.source === t) shots.push({ speed: p.speed, ends: p.ends, key: opShot(t)?.key, skill: !!t.skill?.attackOverride() }); return add(p); };
    h.spawn('enemy_dummy', { pos: [11, 7] });
    h.run(4);
    assert.ok(shots.length >= 2, `S${skill + 1} copy: it shot (${shots.length})`);
    const own = shots.filter((s) => s.key === rec.key);
    if (skill === 1) {
      assert.equal(own.length, 1, 'S2 copy: one shot by its record (its cast attack)');
      assert.ok(own[0].skill && own[0].speed === rec.speed && own[0].ends && shots.filter((x) => x.skill).length === 1, 'S2 copy: the cast\'s attack is that shot, the only one');
    } else assert.equal(own.length, 0, 'S1 copy: no attack of it reads the S2 record');
    // the others: its own normal attack's record — from its muzzle at 10 (before: the arrow kind's speed, unit to unit)
    const plain = shots.filter((s) => !s.skill);
    assert.ok(plain.length >= 1 && plain.every((s) => s.key === base.key && s.speed === base.speed && s.ends), `S${skill + 1} copy: its normal attacks fly by its own record`);
    done(h);
  }
});

test('“打字机”\'s S2 copy attack in the view: its UnitInfo names its skill (`skillId`, only a summon whose data has that skill\'s shot) and the view flies projectile_chr_bgsnow_subbow_s2 while the skill is on, its own one otherwise (render/fx/speeds.js opShot as ai.js tokenSkillShot)', () => {
  for (const skill of [1, 0]) {
    const { h, t } = field({ tier: 6, elite: true, skill, tok: [11, 5], seed: 4 });
    const info = unitInfo(t);
    assert.equal(info.skillId, skill === 1 ? 'sktok_bgsnow_2' : undefined, `S${skill + 1} copy: its UnitInfo skillId`);
    const ctx = { lookupDef: () => TOKREC };
    const view = (on) => ({ info, _fxSkillOn: on, x: 0, y: 0 });
    assert.equal(shotKeyOf(ctx, view(true)), skill === 1 ? 'projectile_chr_bgsnow_subbow_s2' : TOKREC.shot.base.key, `S${skill + 1} copy, skill on`);
    assert.equal(shotKeyOf(ctx, view(false)), TOKREC.shot.base.key, `S${skill + 1} copy, skill off`);
    done(h);
  }
});

test('“打字机”\'s S3 copy ends with her S3 (its time, or her leaving the field): bgsnow_s_3[atk_up] ON_BUFF_FINISH finishes subbow_s_3[switch_mode] on her tokens; not cast again', () => {
  for (const leave of [false, true]) {
    const { h, u, t } = field({ tier: 6, elite: true, skill: 2, tok: [11, 5], seed: 4 });
    h.spawn('enemy_dummy', { pos: [11, 7] });
    assert.ok(h.runUntil(() => t.skill.active, 1), 'the copy runs');
    assert.ok(castNow(u.skill, 'test', { free: true }) && h.runUntil(() => u.skill.active, 3), 'her S3 runs');
    h.run(1);
    assert.ok(t.skill.active, 'her S3 starting leaves the copy alone');
    if (leave) h.b.kill(u, null);
    else u.skill.timeLeft = 0.5;
    assert.ok(h.runUntil(() => !u.skill.active, 2), 'her S3 ends');
    assert.ok(!t.skill.active && t.alive === !leave, `${leave ? 'her leaving: the typewriter leaves with her' : 'its time: the copy ends with it, the typewriter stays'}`);
    if (leave) { done(h); continue; }
    assert.deepEqual(t.liveRangeGrid, TOKREC.rangeGrid, 'its own range back');
    h.run(5);
    assert.ok(!t.skill.active && t.skill.activations === 1, 'not cast again (ability cooldown INFINITY)');
    done(h);
  }
});

test('“打字机”\'s prefab modes (docs/rules/sim.md 「투사체의 출발·도착 점」 소환물의 일반 공격 탄): deployed facing down it is in Default[D] (bgsnow_subbow_direction); its S3 copy switches it to S3 / S3[D] (bgsnow_subbow_s3[switch]), whose attacks fly projectile_chr_bgsnow_subbow_s3, and back as it ends — each switch drops the attack it counted for (SwitchMode)', () => {
  const m = TOKREC.shot?.modes ?? {};
  assert.ok(m.S3?.key === 'projectile_chr_bgsnow_subbow_s3' && m.S3.clip === 'Attack' && m['S3[D]']?.key === m.S3.key && m['Default[D]']?.key === TOKREC.shot.base.key,
    'the S3 mode\'s shot in the data although its attack record is the Default one (tools/build-data.mjs tokenShot: every mode of its row)');
  for (const down of [false, true]) {
    const D = (x) => (down ? `${x}[D]` : x);
    const { h, u, t } = field({ tier: 6, elite: true, skill: 2, tok: down ? [11, 7] : [11, 5], tokDir: down ? 'DOWN' : null, seed: 4 });
    assert.equal(t.mode, down ? 'Default[D]' : null, `deployed ${down ? 'facing down: Default[D]' : 'facing right: Default'}`);
    const shots = [];
    const add = h.b.addProjectile.bind(h.b);
    h.b.addProjectile = (p) => { if (p.source === t) shots.push({ key: opShot(t)?.key, mode: t.mode }); return add(p); };
    h.spawn('enemy_dummy', { pos: down ? [9, 7] : [11, 7] });
    assert.ok(h.runUntil(() => t.skill.active, 1), 'the copy runs');
    assert.equal(t.mode, D('S3'), 'its S3 copy: S3');
    shots.length = 0;
    h.run(3);
    assert.ok(shots.length >= 1 && shots.every((x) => x.mode === D('S3') && x.key === m.S3.key), `its attacks meanwhile fly the S3 projectile (${JSON.stringify(shots)})`);
    assert.ok(castNow(u.skill, 'test', { free: true }) && h.runUntil(() => u.skill.active, 3), 'her S3 runs');
    u.skill.timeLeft = 0.5;
    assert.ok(h.runUntil(() => !t.skill.active, 2), 'her S3 ends: the copy with it');
    assert.equal(t.mode, down ? 'Default[D]' : null, 'back to its Default mode');
    assert.equal(opShot(t)?.key, TOKREC.shot.base.key, 'its normal attack\'s projectile again');
    done(h);
  }
});

test('“打字机”\'s prefab mode in the view: each of its \'atk\' events names the mode whose shot record it flies (10th field, ai.js tokenShotMode — none in Default), and the view flies that record (render/fx/speeds.js opShot, fx/projectiles.js shotFlightOf) as the sim does — facing down from the Attack_Down muzzle (docs/rules/sim.md 「투사체의 출발·도착 점」 소환물의 일반 공격 탄)', () => {
  for (const down of [false, true]) {
    const D = (x) => (down ? `${x}[D]` : x);
    const { h, u, t } = field({ tier: 6, elite: true, skill: 2, tok: down ? [11, 7] : [11, 5], tokDir: down ? 'DOWN' : null, seed: 4 });
    const foe = h.spawn('enemy_dummy', { pos: down ? [9, 7] : [11, 7] });
    const ctx = { lookupDef: () => TOKREC };
    const info = unitInfo(t);
    /** the view of the typewriter as render/fxgame.js keeps it after the 'atk' event `e` */
    const view = (e) => ({ info, x: t.x, y: t.y, dir: t.dir, face: t.face ?? null, _fxSkillOn: !!t.skill?.active, _fxShotMode: typeof e[9] === 'string' ? e[9] : null });
    const seen = new Set();
    const check = (want, label) => {
      const atks = h.eventsOf('atk').filter((e) => e[1] === t.id && !seen.has(e));
      for (const e of atks) seen.add(e);
      assert.ok(atks.length >= 1, `${label}: it attacks`);
      for (const e of atks) {
        assert.equal(e[9] ?? null, want, `${label}: the 'atk' 10th field`);
        const rec = want ? TOKREC.shot.modes[want] : TOKREC.shot.base;
        assert.equal(shotKeyOf(ctx, view(e)), rec.key, `${label}: the view's projectile`);
        const sim = shotEnds(rec, { x: t.x, y: t.y, dir: t.dir, face: t.face ?? null }, { x: foe.x, y: foe.y, dir: null, face: null, hitAt: null });
        approx(shotFlightOf(ctx, view(e), { x: foe.x, y: foe.y, isEnemy: true, info: null }),
          Math.hypot(foe.x + sim.to[0] - t.x - sim.from[0], foe.y + sim.to[1] - t.y - sim.from[1]), `${label}: the view's flight is the record's muzzle → hit point`);
      }
    };
    assert.ok(h.runUntil(() => t.skill.active, 3), 'the copy runs');
    for (const e of h.eventsOf('atk')) seen.add(e);   // (an attack before its copy: its Default mode's)
    h.run(3);
    check(D('S3'), `${down ? 'down' : 'right'}, its S3 copy`);
    assert.ok(castNow(u.skill, 'test', { free: true }) && h.runUntil(() => u.skill.active, 3), 'her S3 runs');
    u.skill.timeLeft = 0.5;
    assert.ok(h.runUntil(() => !t.skill.active, 2), 'her S3 ends: the copy with it');
    for (const e of h.eventsOf('atk')) seen.add(e);   // (its attacks while the copy ran)
    h.run(3);
    check(down ? 'Default[D]' : null, `${down ? 'down' : 'right'}, after its copy`);
    done(h);
  }
});

const FX = new URL('../../public/assets/local/fx/', import.meta.url);
const NO_FX = !existsSync(new URL('modes.json', FX)) && 'no extracted effects';
/**
 * The effect prefabs render/fxgame.js starts for the typewriter's swing + attack events `evs` (the sim's) on `foe`, its skill
 * on or off (the trace, as test/render/shared-skill-fx.test.js).
 */
async function typewriterFx(t, foe, evs, skillOn) {
  const fxJson = (f) => JSON.parse(readFileSync(new URL(f, FX), 'utf8'));
  const files = { '/assets/local/fx/index.json': fxJson('index.json'), '/assets/local/fx/modes.json': fxJson('modes.json'),
    '/assets/local/fx/enemy-index.json': { bundles: {} }, '/assets/local/fx/enemy-modes.json': { $fx: {} } };
  const settle = () => new Promise((r) => setTimeout(r, 10));
  const fetch0 = globalThis.fetch;
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  try {
    const seen = [];
    const layer = createFxLayer({ host: null, above: null, quality: () => 'high', dry: true, trace: (p) => seen.push(p),
      unitDef: (info) => (info?.side === 'enemy' ? null : TOKREC) });
    await settle();
    const views = new Map([[t.id, { id: t.id, x: t.x, y: t.y, dir: t.dir, alive: true, info: unitInfo(t) }],
      [foe.id, { id: foe.id, x: foe.x, y: foe.y, z: 0, alive: true, info: { id: foe.id, side: 'enemy', defId: 'enemy_dummy' } }]]);
    layer.onEvent(['deploy', t.id], views); layer.update(0.1, null); await settle();
    if (skillOn) { layer.onEvent(['skill', t.id, 1], views); layer.update(0.1, null); await settle(); }
    seen.length = 0;
    for (const e of evs) { layer.onEvent(e, views); layer.update(0.3, null); }
    layer.update(0.8, null);
    return [...new Set(seen.filter((p) => !/^skill(Start|Buff)$/.test(p.kind || '')).flatMap((p) => p.names || []))].sort();
  } finally { globalThis.fetch = fetch0; }
}

test('“打字机”\'s S1 copy (sktok_bgsnow_1, a buff — no mode, no shot of its own) in the view: its attacks are those of the mode it holds, Default / Default[D] as the sim\'s, not the −1 stand-ins; its S2 copy keeps its own shot (render/fxgame.js modeNow tokenBuffSkill; docs/rules/sim.md 「투사체의 출발·도착 점」 소환물의 일반 공격 탄)', { skip: NO_FX }, async () => {
  const bind = JSON.parse(readFileSync(new URL('modes.json', FX), 'utf8'))[TOK];
  for (const [skill, down] of [[0, false], [0, true], [1, false]]) {
    const why = `S${skill + 1} copy, ${down ? 'down' : 'right'}`;
    const { h, t } = field({ tier: 6, elite: true, skill, tok: down ? [11, 7] : [11, 5], tokDir: down ? 'DOWN' : null, seed: 4 });
    const foe = h.spawn('enemy_dummy', { pos: down ? [9, 7] : [11, 7] });
    assert.ok(h.runUntil(() => t.skill.active, 3), `${why}: the copy runs`);
    assert.equal(unitInfo(t).skillIndex, skill, `${why}: its view's skill index`);
    const mode = t.mode ?? 'Default';
    assert.equal(mode, down ? 'Default[D]' : 'Default', `${why}: the sim's prefab mode`);
    const n0 = (h.eventsOf('atk'), h.events.length);   // (eventsOf drains the battle's events first)
    const after = (kind, i0, id) => h.eventsOf(kind).find((e) => e[1] === id && h.events.indexOf(e) >= i0);
    assert.ok(h.runUntil(() => after('atk', n0, t.id), 4), `${why}: it attacks`);
    const a0 = h.events.indexOf(/** @type {unknown[]} */ (after('atk', n0, t.id)));
    assert.ok(h.runUntil(() => after('dmg', a0, foe.id), 2), `${why}: its shot lands`);
    const own = (e) => (e[0] === 'swing' || e[0] === 'atk') && e[1] === t.id;
    const span = h.events.slice(n0, h.events.indexOf(/** @type {unknown[]} */ (after('dmg', a0, foe.id))) + 1);
    const evs = span.slice(span.findIndex(own)).filter((e) => own(e) || (e[0] === 'dmg' && e[1] === foe.id));   // (from its swing: earlier shots' hits left out)
    const on = await typewriterFx(t, foe, evs, true), off = await typewriterFx(t, foe, evs, false);
    if (skill === 1) assert.ok(on.includes('token_bgsnow_subbow_skill_02_hit_01') && !on.includes(bind.cast[0][0]), `${why}: its own attack (${on.join(' + ')})`);
    else {
      assert.deepEqual(on, off, `${why}: the attack effects with the copy on = without it`);
      const cast = bind.cast[bind.modes.indexOf(mode)][0];
      assert.ok(on.includes(cast), `${why}: the ${mode} mode's cast ${cast} (${on.join(' + ')})`);
    }
    done(h);
  }
});

test('弱点速记: every damage of the typewriter cuts the target\'s DEF 20 % for 5 s, 25 % on one of the 4 tiles next to 鸿雪 (not diagonal); ARC-X stage 3: 30 % / 35 % and the 8 tiles; 鸿雪 down ⇒ the base cut', () => {
  for (const f of FORMS_ALL) {
    const [tier, elite, mod] = f;
    const x3 = tier === 6 && elite && mod === X;
    const tal = tokOf(tier, elite, 2, elite ? mod : null).talents.find((x) => x && x.bb.duration);
    const c1 = -tal.bb['bgsnow_token[def_down]_1.def'], c2 = -tal.bb['bgsnow_token[def_down]_2.def'];
    assert.deepEqual([c1, c2, tal.bb.duration], x3 ? [0.3, 0.35, 5] : [0.2, 0.25, 5], label(f));
    for (const [tile, near] of [[[11, 5], true], [[11, 4], x3], [[12, 3], false]]) {
      const { h, u, t } = field({ tier, elite, mod, skill: 0, tok: tile, seed: 2 });
      h.spawn('enemy_dummy', { pos: [tile[0], tile[1] + 2] });
      h.run(4);
      const cuts = h.hooksOf('statusApplied').filter((c) => c.source === t && c.status === 'defDown');
      assert.ok(cuts.length >= 2, `${label(f)} ${tile}: cuts`);
      for (const c of cuts) assert.deepEqual([c.value, c.duration], [near ? c2 : c1, 5], `${label(f)} ${tile}: ${near ? 'near' : 'apart'}`);
      done(h);
    }
  }
});

test('鸿雪 through the real match path (seats[].diy → Match board → battleInput → BattleSpec → createBattleFromSpec): her kit, her shots land on the wave', async () => {
  const { makeMatch } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const T6 = SLOT[6];
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true, diy: { [T6]: { charId: SNOW, skillIndex: 0, uniEquipId: null } } }];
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
  const hits = [];
  b.on('damaged', (c) => { if (c.source?.def?.charId === SNOW && c.dmg?.isAttack) hits.push({ type: c.type }); });
  b.start();
  while (b.waveT0 == null) b.step();
  const u = b.allyUnits.find((x) => x.kind === 'op' && x.def.charId === SNOW);
  assert.ok(u && !u.kit.generic && u.skill.id === S1, 'her kit, S1');
  for (let i = 0; i < 30 * 90 && !hits.length && !b.finished; i++) b.step();
  assert.ok(hits.length && hits.every((x) => x.type === 'phys'), 'her attacks: physical');
  assert.equal(b.errors.length, 0, JSON.stringify(b.errors[0]));
});
