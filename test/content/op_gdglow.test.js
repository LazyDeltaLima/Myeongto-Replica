// test/content/op_gdglow.test.js — the 自选 operator kit of 澄闪 (char_377_gdglow, 6★ 驭械术师; kit
// server/sim/content/kits/ops/op-gdglow.js), fielded the production way (a DIY slot + its `diy` pick, simdata getDiy) in every
// form: tiers 5 / 6, normal (E2 Lv1, skill rank 4, no module) and elite (E2 Lv60, rank 7) with no module, FUN-X “辛劳之翼” or
// FUN-Y 梦想终将实现 at stage 1 (tier 5) / 3 (tier 6). Numbers from data/backups.json; the fidelity checklist of kits/README.md.
// Run: node --test test/content/op_gdglow.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { KITTED_CHARS, KITS } from '../../server/sim/content/kits/index.js';
import { diyPool, validateDiyPicks } from '../../shared/diy.js';
import { BLAST_RADIUS, BLAST_DELAY, BLAST_LAND, DRONE_TAG, BLAST_TAG } from '../../server/sim/content/kits/ops/op-gdglow.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}.json`, import.meta.url), 'utf8'));
const CHESS = load('chess');
const BACKUPS = load('backups');
const GD = 'char_377_gdglow';
const FORMS = BACKUPS.units[GD].forms;
const SLOT = { 5: 'chess_char_5_diy1_a', 6: 'chess_char_6_diy1_a' };
const FX = 'uniequip_002_gdglow', FY = 'uniequip_003_gdglow';
const S1 = 'skchr_gdglow_1', S2 = 'skchr_gdglow_2', S3 = 'skchr_gdglow_3';
const formOf = (tier, elite) => FORMS[elite ? (tier === 5 ? '2/60/7/1' : '2/60/7/3') : '2/1/4/0'];
const skillOf = (tier, elite, id) => formOf(tier, elite).skills.find((s) => s.skillId === id);
const modOf = (tier, mod) => (mod ? formOf(tier, true).modules.find((m) => m.uniEquipId === mod) : null);
const talentOf = (tier, elite, mod, i) => modOf(tier, elite ? mod : null)?.talentChanges?.find((t) => t.talentIndex === i) ?? formOf(tier, elite).talents.find((t) => t.index === i);
const traitOf = (tier, elite, mod) => (elite && mod ? modOf(tier, mod).traitOverride : formOf(tier, elite).trait);
const approx = (a, b, msg, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${msg}: ${a} vs ${b}`);
const dummy = (key, o = {}) => enemyRec({ key, hp: 1e9, speed: 0, mass: 0, ...o });
const ENEMIES = { enemy_dummy: dummy('enemy_dummy'), enemy_fly: dummy('enemy_fly', { motion: 'FLY' }), enemy_res: dummy('enemy_res', { res: 50 }), enemy_weak: dummy('enemy_weak', { hp: 10 }) };
const FORMS_ALL = [[5, false, null], [6, false, null], ...[5, 6].flatMap((t) => [null, FX, FY].map((m) => [t, true, m]))];
const label = ([tier, elite, mod]) => `T${tier} ${elite ? 'elite' : 'normal'} ${mod ?? 'none'}`;

/** 澄闪 as uid 1 at (row, col) facing RIGHT. */
function field({ tier = 5, elite = false, mod = null, skill = 0, row = 10, col = 4, others = [], seed = 5 } = {}) {
  const h = makeBattle({
    defs: { enemies: ENEMIES }, timeLimit: 900, autoFinish: false, seed,
    flags: { dpPerSec: 0, dpMax: 999 }, hooks: ['damaged', 'skillStart', 'skillEnd', 'statusApplied', 'attack'], captureNoisy: true,
    units: [{ uid: 1, diy: { slot: SLOT[tier], charId: GD, skillIndex: skill, uniEquipId: mod }, elite, row, col }, ...others],
  });
  h.step();
  return { h, u: h.unit(1) };
}
function done(h) {
  checkInvariants(h.b);
  assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
}
const mine = (h, u) => h.hooksOf('damaged').filter((c) => c.source === u);
const droneHits = (h, u, e = null) => mine(h, u).filter((c) => c.dmg.tags?.includes(DRONE_TAG) && (!e || c.target === e));

test('澄闪 in every 自选 form: her kit (all three skills authored), the form\'s stats + module attributes, 3-1, 驭械术师 (ranged arts, hits air, blocks 1; the trait ramp of the form — FUN-X init 0.35, FUN-Y cap 1.2), ground-targetable; S1 DEFAULT, S2 at full SP (AUTO on herself), S3 GDGLOW_SKILL_2; 精准导流 18 (FUN-Y stage 3 23)', () => {
  assert.equal(typeof KITS[GD], 'function');
  for (const f of FORMS_ALL) {
    const [tier, elite, mod] = f;
    for (const skill of [0, 1, 2]) {
      const { h, u } = field({ tier, elite, mod, skill });
      const form = formOf(tier, elite), m = elite ? modOf(tier, mod) : null, sk = form.skills[skill];
      assert.deepEqual([u.def.charId, u.def.diyFor, u.skill.id, !!u.kit.generic, u.kit.skillSource], [GD, SLOT[tier], sk.skillId, false, 'skills'], label(f));
      assert.deepEqual([u.base.maxHp, u.base.atk, u.base.def, u.base.aspd], [form.stats.maxHp + (m?.attr.maxHp ?? 0), form.stats.atk + (m?.attr.atk ?? 0), form.stats.def + (m?.attr.def ?? 0), 100 + (m?.attr.aspd ?? 0)], `${label(f)}: stats`);
      assert.deepEqual([u.s.blockCnt, u.profile.attack, u.profile.canHitFly, u.profile.dmgType, u.profile.sub, u.base.bat], [1, 'ranged', true, 'arts', 'funnel', 1.3], `${label(f)}: 驭械术师`);
      const tb = traitOf(tier, elite, mod).bb;
      assert.deepEqual(u.profile.funnel, { init: tb.init_atk_scale, delta: tb.delta_atk_scale, max: tb.max_atk_scale }, `${label(f)}: the trait ramp`);
      assert.deepEqual(u.liveRangeGrid, form.rangeGrid, `${label(f)}: 3-1`);
      assert.ok(!u.s.flags.liftoff && !u.s.flags.camou && !u.s.flags.stealth, `${label(f)}: ground enemies target her`);
      assert.deepEqual([u.skill.rule, u.skill.kind], [[sk.trigger.rule, 'SP_FULL', 'GDGLOW_SKILL_2'][skill], ['duration', 'toggle', 'duration'][skill]], `${label(f)}: S${skill + 1}`);
      assert.equal(u.s.resIgnoreFlat, talentOf(tier, elite, mod, 1).bb.magic_resist_penetrate_fixed, `${label(f)}: 精准导流`);
      done(h);
    }
  }
  assert.deepEqual([skillOf(5, false, S1).trigger.rule, skillOf(5, false, S2).trigger.rule, skillOf(5, false, S2).skillType], ['DEFAULT', 'DEFAULT', 'AUTO']);
  assert.deepEqual([modOf(5, FX).attr, modOf(6, FX).attr, modOf(5, FY).attr, modOf(6, FY).attr], [{ maxHp: 90, atk: 22 }, { maxHp: 125, atk: 38 }, { atk: 30, aspd: 5 }, { atk: 45, aspd: 7 }]);
  assert.deepEqual([talentOf(6, true, FY, 1).bb.magic_resist_penetrate_fixed, talentOf(6, true, FX, 0).bb['attack@atk_scale_2'], talentOf(5, true, FX, 0).bb['attack@atk_scale_2']], [23, 3.75, 3.15]);
});

test('a 自选 pick: 澄闪 is offered at tiers 5 and 6 and a roster with her passes validateDiyPicks', () => {
  const data = { chess: CHESS, backups: BACKUPS };
  assert.ok(KITTED_CHARS.includes(GD));
  for (const t of [5, 6]) assert.ok(diyPool(t, { data, kitted: KITTED_CHARS }).includes(GD), `tier ${t}`);
  assert.deepEqual(validateDiyPicks({ [SLOT[6]]: { charId: GD, skillIndex: 2, uniEquipId: FY } }, { data, kitted: KITTED_CHARS }),
    { ok: true, picks: { [SLOT[6]]: { charId: GD, skillIndex: 2, uniEquipId: FY } } });
});

test('her normal attack (no skill): a body hit and one drone addition — init, +delta per hit on the same target, up to the cap (FUN-X from 0.35, FUN-Y to 1.2); 精准导流 lowers the RES of both', () => {
  for (const f of FORMS_ALL) {
    const [tier, elite, mod] = f;
    const { h, u } = field({ tier, elite, mod, skill: 2 });
    const e = h.spawn('enemy_res', { pos: [10, 6] });
    h.run(12);
    const hits = mine(h, u).filter((c) => c.target === e && c.dmg.isAttack);
    const drones = mine(h, u).filter((c) => c.target === e && c.dmg.tags.includes('funnel'));
    assert.ok(hits.length >= 8, `${label(f)}: ${hits.length} attacks`);
    assert.equal(drones.length, hits.length, `${label(f)}: one addition per body hit`);
    const tb = traitOf(tier, elite, mod).bb, pen = talentOf(tier, elite, mod, 1).bb.magic_resist_penetrate_fixed;
    hits.slice(0, 8).forEach((c, i) => {
      const ramp = Math.min(tb.max_atk_scale, tb.init_atk_scale + i * tb.delta_atk_scale);
      approx(c.amount, u.s.atk * (1 - (50 - pen) / 100), `${label(f)}: body attack ${i + 1}`);
      approx(drones[i].amount, c.amount * ramp, `${label(f)}: drone at ${ramp}`);
      assert.equal(drones[i].dmg.attackId, c.dmg.attackId, 'same attack action');
      assert.equal(c.type, 'arts');
    });
    done(h);
  }
});

test('S1 火花四溅 (DEFAULT: on her attack with an enemy in range): 25 s, ATK +atk, ASPD +aspd, her own shot without the drone addition; 2 drones lock her first target (in range or not afterwards) and hit it every attack interval — each its own ramp, arts 技能伤害 — and, once it falls, go out again (under 缴械 on their own); 缴械 stops nothing', () => {
  for (const f of [[5, false, null], [6, true, FX]]) {
    const [tier, elite, mod] = f;
    const sk = skillOf(tier, elite, S1);
    assert.deepEqual([sk.duration, sk.bb.atk, sk.bb.attack_speed, sk.bb['attack@cnt']], [25, elite ? 0.32 : 0.26, elite ? 38 : 29, 1], label(f));
    const { h, u } = field({ tier, elite, mod, skill: 0 });
    u.skill.gainSp(999);
    h.run(1);
    assert.equal(u.skill.activations, 0, `${label(f)}: no enemy, no cast`);
    const a = h.spawn('enemy_dummy', { pos: [10, 6] });
    assert.ok(h.runUntil(() => u.skill.active, 3), `${label(f)}: cast as she is about to attack`);
    const t0 = h.b.time;
    approx(u.s.aspd, u.base.aspd + sk.bb.attack_speed, `${label(f)}: ASPD +${sk.bb.attack_speed}`);
    h.b.applyStatus(u, 'disarm', { duration: 30, source: u, force: true });
    h.run(3);
    const hits = droneHits(h, u, a);
    assert.ok(hits.length >= 4, `${label(f)}: drone hits while 缴械 (${hits.length})`);
    assert.ok(hits.every((c) => c.dmg.isSkill && !c.dmg.isAttack && c.type === 'arts'), `${label(f)}: arts 技能伤害, no normal attack`);
    const f0 = u.profile.funnel;
    approx(hits[0].amount, u.s.atk * f0.init, `${label(f)}: the first at init`);
    approx(hits[1].amount, u.s.atk * f0.init, `${label(f)}: the second drone too`);
    approx(hits[2].amount, u.s.atk * (f0.init + f0.delta), `${label(f)}: +delta`);
    approx(hits[2].t - hits[0].t, u.s.interval, `${label(f)}: one hit per attack interval each`, 0.05);
    // (the Default swing the DEFAULT trigger cast from still lands with its addition: the S1 buff's switch_mode_restart_fsm
    // does not cut an operator's running swing here yet — a bundle line of its own)
    const swing0 = mine(h, u).find((c) => c.dmg.isAttack && c.t > t0)?.dmg.attackId;
    assert.equal(mine(h, u).filter((c) => c.dmg.tags?.includes('funnel') && c.t > t0 && c.dmg.attackId !== swing0).length, 0, `${label(f)}: no trait drone addition (OverrideTrait)`);
    // locked: the enemy walks out of her range — still hit
    a.x = 12; a.y = 12;
    const n1 = droneHits(h, u, a).length;
    h.run(2);
    assert.ok(droneHits(h, u, a).length > n1, `${label(f)}: kept out of range`);
    // it falls: the drones go out on b — under 缴械 on their own selector, her attack cooldown being ready (a drone attack
    // is a hit or 信标的愤怒's blast in its place)
    const b = h.spawn('enemy_dummy', { pos: [11, 5] });
    h.b.kill(a, null);
    h.run(1.5);
    const onB = mine(h, u).filter((c) => c.target === b && (c.dmg.tags?.includes(DRONE_TAG) || c.dmg.tags?.includes(BLAST_TAG)));
    assert.ok(onB.length >= 2, `${label(f)}: the next first target`);
    h.runUntil(() => !u.skill.active, 25);
    approx(h.b.time - t0, 25, `${label(f)}: 25 s`, 0.01);
    assert.equal(u.mem.gdDrones, null, `${label(f)}: the drones back`);
    done(h);
  }
});

test('S2 电流翻涌 (AUTO, at full SP — no enemy needed): on for good, range 3-18, ATK +atk, 2 drones on an enemy of the 3-18 outside her 3-1, and her own shot on it (arts, no drone addition)', () => {
  for (const f of [[5, false, null], [6, true, FY]]) {
    const [tier, elite, mod] = f;
    const sk = skillOf(tier, elite, S2);
    assert.deepEqual([sk.duration, sk.bb.atk, sk.bb['attack@cnt'], sk.rangeId, sk.initSp, sk.spCost], [-1, elite ? 0.45 : 0.32, 1, '3-18', 0, elite ? 70 : 75], label(f));
    const { h, u } = field({ tier, elite, mod, skill: 1 });
    h.run(sk.spCost - 0.5);
    assert.equal(u.skill.activations, 0, `${label(f)}: not before its SP is full`);
    assert.ok(h.runUntil(() => u.skill.active, 1), `${label(f)}: on at full SP with no enemy`);
    assert.deepEqual(u.liveRangeGrid, sk.rangeGrid, `${label(f)}: 3-18`);
    // (12,4) = [2, 0]: in the 3-18, not in the 3-1
    const e = h.spawn('enemy_fly', { pos: [12, 4] });
    h.run(3);
    const hits = droneHits(h, u, e);
    assert.ok(hits.length >= 4, `${label(f)}: the drones on it (${hits.length})`);
    approx(hits[0].amount, u.s.atk * u.profile.funnel.init, `${label(f)}: ATK +${sk.bb.atk * 100} % (live ATK)`);
    // the S2 mode's attack fires projectile_chr_gdglow_s2 (arts, atk_scale 1) — she attacks on; OverrideTrait: no addition
    const body = mine(h, u).filter((c) => c.target === e && c.dmg.isAttack);
    assert.ok(body.length >= 2, `${label(f)}: her own shots (${body.length})`);
    assert.ok(body.every((c) => c.type === 'arts' && !c.dmg.tags?.includes('funnel')), `${label(f)}: arts, no drone addition`);
    approx(body[0].amount, u.s.atk, `${label(f)}: ATK × 1`);
    h.run(200);
    assert.ok(u.skill.active, `${label(f)}: 持续时间无限`);
    done(h);
  }
});

test('S3 澄净闪耀 (GDGLOW_SKILL_2: an enemy anywhere): 30 s, no attack of her own, the whole field, ATK +atk, 3 drones, each hit 0.5 s 停顿', () => {
  for (const f of [[5, false, null], [6, true, FY]]) {
    const [tier, elite, mod] = f;
    const sk = skillOf(tier, elite, S3);
    assert.deepEqual([sk.duration, sk.bb.atk, sk.bb['attack@cnt'], sk.bb['attack@sluggish']], [30, elite ? 0.55 : 0.4, 2, 0.5], label(f));
    const { h, u } = field({ tier, elite, mod, skill: 2 });
    u.skill.gainSp(999);
    h.run(1);
    assert.equal(u.skill.activations, 0, `${label(f)}: no enemy, no cast`);
    const e = h.spawn('enemy_dummy', { pos: [12, 10] }); // far out of her 3-1
    assert.ok(h.runUntil(() => u.skill.active, 1), `${label(f)}: cast with an enemy anywhere`);
    const t0 = h.b.time;
    h.run(0.2);
    assert.equal(u.mem.gdDrones.length, 3, `${label(f)}: 3 drones`);
    h.run(3);
    const hits = droneHits(h, u, e);
    assert.ok(hits.length >= 6, `${label(f)}: hit across the field (${hits.length})`);
    const sl = h.hooksOf('statusApplied').filter((c) => c.source === u && c.status === 'sluggish' && c.target === e);
    assert.ok(sl.length >= hits.length - 1, `${label(f)}: 停顿 per hit`);
    approx(sl[0].duration, 0.5, `${label(f)}: 0.5 s`);
    assert.equal(h.hooksOf('attack').filter((c) => c.attacker === u && c.t > t0).length, 0, `${label(f)}: 停止攻击`);
    h.runUntil(() => !u.skill.active, 30);
    approx(h.b.time - t0, 30, `${label(f)}: 30 s`, 0.01);
    done(h);
  }
});

test('T1 信标的愤怒: per drone 1.5 % × its stacks (from 1, +1 per miss, sure at 40): ~10 % of the drone attacks; the blast — atk_scale_2 × ATK arts within 1.1 of the target (air too), no ramp (FUN-X stage 3 375 %), 停顿 under S3 — sends the drone back and restarts its count; reset at a deployment', () => {
  for (const f of [[5, false, null], [6, true, FX]]) {
    const [tier, elite, mod] = f;
    const tb = talentOf(tier, elite, mod, 0).bb;
    assert.deepEqual([tb['attack@prob'], tb['attack@atk_scale_2'], tb['attack@max_stack_cnt']], [0.015, elite && mod === FX && tier === 6 ? 3.75 : 3.15, 40], label(f));
    // a sure blast: both drones past the cap
    const { h, u } = field({ tier, elite, mod, skill: 2 });
    const e = h.spawn('enemy_dummy', { pos: [10, 6] }), near = h.spawn('enemy_fly', { pos: [11, 6] }), far = h.spawn('enemy_dummy', { pos: [10, 8] });
    u.mem.gdStacks = [41, 41, 41];
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => mine(h, u).some((c) => c.dmg.tags?.includes(BLAST_TAG)), 3), `${label(f)}: blast`);
    const blast = mine(h, u).filter((c) => c.dmg.tags?.includes(BLAST_TAG));
    const hitT = new Set(blast.map((c) => c.target));
    assert.ok(hitT.has(e) && hitT.has(near) && !hitT.has(far), `${label(f)}: within ${BLAST_RADIUS} of the target (air too), not 2 tiles away`);
    for (const c of blast) {
      approx(c.amount, u.s.atk * tb['attack@atk_scale_2'], `${label(f)}: ${tb['attack@atk_scale_2'] * 100} % ATK, no ramp`);
      assert.deepEqual([c.type, c.dmg.isSkill], ['arts', true]);
    }
    assert.ok(h.hooksOf('statusApplied').some((c) => c.source === u && c.status === 'sluggish' && c.target === far) === false, 'no 停顿 outside');
    assert.ok(h.hooksOf('statusApplied').some((c) => c.source === u && c.status === 'sluggish' && c.target === near), `${label(f)}: S3's 停顿 on the blast`);
    assert.ok(u.mem.gdStacks.slice(0, 3).some((k) => k <= 2), `${label(f)}: a count restarted`);
    h.b.retreat(u);
    h.b.redeploy(u, { free: true });
    assert.deepEqual(u.mem.gdStacks, [], `${label(f)}: reset at a deployment`);
    done(h);
  }
  // the macro rate: ~10 % of the drone attacks (the pseudo-random distribution's 1 / 9.91)
  const { h, u } = field({ tier: 6, elite: true, mod: FY, skill: 1 });
  h.spawn('enemy_dummy', { pos: [10, 6] });
  u.skill.gainSp(999);
  h.run(600);
  const b = new Set(mine(h, u).filter((c) => c.dmg.tags?.includes(BLAST_TAG)).map((c) => c.t)).size, n = droneHits(h, u).length + b;
  assert.ok(n > 800, `${n} drone attacks`);
  assert.ok(b / n > 0.08 && b / n < 0.125, `${b} / ${n} blasts ≈ 10 %`);
  done(h);
});

// GdglowHitBehaviour.DealHitTarget (checked against the official client): the roll comes before the hit, and a blast takes
// the hit's place — no drone damage, no ramp step. MultiFunnelTrait.SetFunnelAtkScale: one ramp record per drone across its
// locks (same target: +delta, else init), cleared at a deployment; the mode's first drone carries the trait's ramp.
// docs/rules/diy.md 「선발 추가 나란투야·골든글로우·네크라스·이프리트」.
test('信标的愤怒 replaces the drone\'s hit; each drone keeps its ramp across its locks, the first one the trait\'s (MultiFunnelTrait)', () => {
  // a sure blast on every drone's first attack: no drone hit at all by then
  {
    const { h, u } = field({ tier: 6, elite: true, mod: FY, skill: 2 });
    h.spawn('enemy_dummy', { pos: [10, 6] });
    u.mem.gdStacks = [41, 41, 41];
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => mine(h, u).some((c) => c.dmg.tags?.includes(BLAST_TAG)), 3), 'blast');
    const tb = mine(h, u).find((c) => c.dmg.tags?.includes(BLAST_TAG)).t;
    assert.equal(droneHits(h, u).filter((c) => c.t <= tb + 1e-9).length, 0, 'the blast is that attack: no drone hit with it (GdglowHitBehaviour.DealHitTarget)');
    done(h);
  }
  // the first drone takes the trait's ramp on the same target and gives it back; a blasted drone re-locks the same enemy at its own ramp
  {
    const { h, u } = field({ tier: 6, elite: true, mod: FY, skill: 2, seed: 7 });
    const e = h.spawn('enemy_dummy', { pos: [10, 6] });
    const fn = u.profile.funnel;
    u.trait.funnelTarget = e.id;
    u.trait.funnelScale = fn.init + 2 * fn.delta;
    u.mem.gdStacks = [-1e9, -1e9, -1e9]; // no blast until the test asks for one
    u.skill.gainSp(999);
    // (the Default swing the cast came from lands its addition before the drones go out with her first S3 cast: s)
    let s = u.trait.funnelScale;
    assert.ok(h.runUntil(() => { if (!droneHits(h, u, e).length) s = u.trait.funnelScale; return droneHits(h, u, e).length >= 3; }, 3), 'three drones on it');
    const first = droneHits(h, u, e).slice(0, 3).map((c) => c.amount / u.s.atk);
    assert.ok(s >= fn.init + 2 * fn.delta - 1e-9, `the trait's ramp then (${s})`);
    approx(first[0], Math.min(fn.max, s + fn.delta), 'drone 1 goes on from the trait\'s ramp');
    approx(first[1], fn.init, 'drone 2 from init');
    approx(first[2], fn.init, 'drone 3 from init');
    h.run(1.5);
    const r1 = u.mem.funnelRamp.d[1].ramp;
    assert.ok(r1 > fn.init, 'drone 2 has climbed');
    u.mem.gdStacks[1] = 41;
    // (its roll: the explode event; the damage lands 11 ticks later, by when her next cast may have sent the drone out again)
    const booms = () => h.eventsOf('fx').filter((x) => x[1] === 'explode' && x[4]?.skill === 'gdglow:blast').length;
    const nb = booms();
    assert.ok(h.runUntil(() => booms() > nb, 3), 'drone 2 blasts');
    approx(u.mem.funnelRamp.d[1].ramp, r1, 'the blast is no ramp step', 1e-6);
    u.mem.gdStacks[1] = -1e9;
    const nh = droneHits(h, u, e).length;
    h.runUntil(() => droneHits(h, u, e).length > nh + 3, 3);
    const after = droneHits(h, u, e).slice(nh).map((c) => c.amount / u.s.atk);
    assert.ok(after.some((x) => Math.abs(x - Math.min(fn.max, r1 + fn.delta)) < 1e-6), `drone 2 back on the same enemy goes on from its ramp (${after})`);
    assert.ok(!after.some((x) => Math.abs(x - fn.init) < 1e-6), 'no drone back at init on the same enemy');
    const r0 = u.mem.funnelRamp.d[0].ramp;
    h.runUntil(() => !u.skill.active, 40);
    approx(u.trait.funnelScale, r0 >= fn.max ? fn.max : u.mem.funnelRamp.d[0].ramp, 'drone 1 gives its ramp back to the trait');
    assert.equal(u.trait.funnelTarget, e.id);
    h.b.retreat(u);
    h.b.redeploy(u, { free: true });
    u.mem.gdStacks = [-1e9, -1e9, -1e9];
    const n2 = droneHits(h, u, e).length;
    u.skill.gainSp(999);
    let s2 = u.trait.funnelScale;
    assert.ok(h.runUntil(() => { if (droneHits(h, u, e).length <= n2) s2 = u.trait.funnelScale; return droneHits(h, u, e).length >= n2 + 3; }, 3), 'drones again');
    const again = droneHits(h, u, e).slice(n2, n2 + 3).map((c) => c.amount / u.s.atk);
    // (the trait's ramp is the new deployment's: at most the one Default swing the cast came from — s2)
    assert.ok(!(s2 > fn.init + 1e-9), `the trait cleared at a deployment (${s2})`);
    approx(again[0], s2 == null ? fn.init : Math.min(fn.max, s2 + fn.delta), 'drone 1 from the new trait ramp');
    assert.ok(again.slice(1).every((x) => Math.abs(x - fn.init) < 1e-6), `every drone record cleared at a deployment: from init (${again})`);
    done(h);
  }
});

// The blast projectile (projectile_chr_gdglow_funnel_s12_3…_6 / _s3_4…_7, checked against the official client): AttachToTarget
// sets it on the target's spot (no follow), `_immediatelyReach` in its first tick (the step after the roll), then
// `_delayAfterReached` `_delayTime` 0.32 s as a coroutine of round(0.32 × 30) = 10 fixed frames whose first is counted in that
// same step — the stop in the coroutine pass of the 10th step after the roll, i.e. 11 ticks; HitBehaviour
// `_onlyCheckHitWhenStop` with a 1.1 circle — the damage lands as it stops, on whoever is within 1.1 of that spot then, and
// without `_stopWhenSourceInvalid` it lands after she left too, with her ATK as it lands (AdvancedApplyDamage reads the source). docs/rules/diy.md 「선발 추가 나란투야·골든글로우·네크라스·이프리트」.
test('信标的愤怒\'s blast lands 11 ticks after the roll (its projectile stops 0.32 s after it reached the spot), on the enemies within 1.1 of the target\'s spot then — after she left too, with her ATK without buffs', () => {
  assert.equal(BLAST_DELAY, 0.32);
  approx(BLAST_LAND, 11 / 30, 'the stop: the step after the roll + 10 fixed frames, after the units (here the 11th step\'s timers)');
  const { h, u } = field({ tier: 6, elite: true, mod: FY, skill: 2 });
  const e = h.spawn('enemy_dummy', { pos: [10, 6] });
  const blastFx = () => h.eventsOf('fx').filter((x) => x[1] === 'explode' && x[4]?.skill === 'gdglow:blast');
  const blasts = () => mine(h, u).filter((c) => c.dmg.tags?.includes(BLAST_TAG));
  u.mem.gdStacks = [41, 41, 41];
  u.skill.gainSp(999);
  assert.ok(h.runUntil(() => blastFx().length > 0, 3), 'a blast');
  const t0 = h.b.time, buffed = u.s.atk;
  const boom = blastFx()[0][4].k;
  assert.ok(Array.isArray(boom) && boom.length === 1 && boom[0][0] === 'gdglow:boom3' && boom[0][1] === BLAST_LAND, 'its STOP sound rides the event, BLAST_LAND later');
  u.mem.gdStacks = [-1e9, -1e9, -1e9]; // no other blast
  assert.equal(blasts().length, 0, 'no blast damage as it is rolled: its effects only');
  // during the 0.32 s: the target walks off the spot, another enemy comes onto it, she leaves the field
  const ex = e.x, ey = e.y;
  e.x += 3;
  const late = h.spawn('enemy_dummy', { pos: [10, 7] });
  late.x = ex + 0.5; late.y = ey;
  h.b.retreat(u);
  assert.ok(h.runUntil(() => blasts().length > 0, 1), 'it lands');
  const dt = h.b.time - t0;
  assert.ok(Math.abs(dt - BLAST_LAND) < 1e-9, `11 ticks later (${dt})`);
  const hit = blasts();
  assert.ok(hit.every((c) => c.target === late), 'the spot is where the target stood: the newcomer within 1.1, not the target that walked off');
  const tb = talentOf(6, true, FY, 0).bb;
  for (const c of hit) {
    approx(c.amount, u.base.atk * (u.cultMul?.atk ?? 1) * tb['attack@atk_scale_2'], 'her ATK without buffs once she left');
    assert.ok(c.amount < buffed * tb['attack@atk_scale_2'], 'not the S3 ATK');
  }
  assert.ok(h.hooksOf('statusApplied').some((c) => c.source === u && c.status === 'sluggish' && c.target === late), 'S3\'s 停顿 as it lands');
  done(h);
});

// The skill modes' attack is MultiFunnelRemoteAttack (checked against the official client): a drone that is not out goes out
// with her next attack (DoCastOnTargets), on its target — S3's mode attack, with no projectile and no clip, strikes the whole
// attack time after it is cast; while she cannot attack, a free drone that is not restoring goes out on its own selector once
// her attack cooldown is ready (OnTick → CastDirectly). A drone out hits every attack interval less one frame
// (MultiFunnelHitBehaviour.Init). docs/rules/diy.md 「선발 추가 나란투야·골든글로우·네크라스·이프리트」.
test('the skill drones go out with her attacks (MultiFunnelRemoteAttack): S3\'s cast releases them an attack interval in, S1\'s free drone waits for her next shot — or, while she is stunned, goes out on its own; a drone hits every attack interval less one frame', () => {
  {
    const { h, u } = field({ tier: 6, elite: true, mod: FY, skill: 2 });
    const e = h.spawn('enemy_dummy', { pos: [12, 10] });
    u.mem.gdStacks = [-1e9, -1e9, -1e9];
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => u.skill.active, 1), 'S3 on');
    const t0 = h.b.time, iv = u.s.interval;
    assert.ok(h.runUntil(() => droneHits(h, u, e).length >= 9, 6), 'S3 drones');
    const hits = droneHits(h, u, e);
    assert.ok(hits[0].t - t0 > iv - 1e-9 && hits[0].t - t0 < iv + 0.1, `released by her first S3 cast, an attack interval in (${hits[0].t - t0} vs ${iv})`);
    assert.equal(hits.filter((c) => c.t === hits[0].t).length, 3, 'all three with that cast');
    const gap = hits[3].t - hits[0].t;
    assert.ok(gap < iv - 1e-9 && gap > iv - 2.5 / 30, `every attack interval less one frame (${gap} vs ${iv})`);
    done(h);
  }
  {
    const { h, u } = field({ tier: 5, skill: 0 });
    const a = h.spawn('enemy_dummy', { pos: [10, 6] });
    u.mem.gdStacks = [-1e9, -1e9];
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => droneHits(h, u, a).length >= 2, 4), 'S1 drones out');
    const b = h.spawn('enemy_dummy', { pos: [10, 7] });
    a.x = 12; a.y = 12; // out of her range: her shots go to b, the drones stay on a
    h.run(0.5);
    const tk = h.b.time;
    h.b.kill(a, null);
    assert.ok(h.runUntil(() => droneHits(h, u, b).length > 0, 4), 'the drones on b');
    const shot = h.hooksOf('attack').find((c) => c.attacker === u && c.t >= tk - 1e-9);
    assert.ok(shot && droneHits(h, u, b)[0].t > shot.t - 1e-9, 'not before her next shot after a fell');
    assert.ok(Math.abs(droneHits(h, u, b)[0].t - shot.t - 2 / 30) < 1e-6, 'with that shot: the funnel ability casts a step later, its projectile hits in its first turn (shared/funnel.js droneOut)');
    // stunned: a free drone goes out on its own selector, her attack cooldown being ready
    const c = h.spawn('enemy_dummy', { pos: [10, 6] });
    h.b.applyStatus(u, 'stun', { duration: 6, source: u, force: true });
    h.run(0.2);
    const ts = h.b.time;
    h.b.kill(b, null);
    assert.ok(h.runUntil(() => droneHits(h, u, c).some((x) => x.t > ts), 3), 'out on c while she is stunned');
    assert.ok(!h.hooksOf('attack').some((x) => x.attacker === u && x.t > ts), 'no shot of hers meanwhile');
    done(h);
  }
});

// IBattleRandom.DicePRD (checked against the official client): the k-th roll since the last blast hits with k × prob and the
// max_stack_cnt-th (40th) is sure; SetFunnelAtkScale: the mode's first drone is the first whose hit came — a blast is none.
test('信标的愤怒 is sure on the 40th roll (DicePRD), and a drone blasting on its first attack leaves the trait\'s ramp to the next drone that hits', () => {
  const { h, u } = field({ tier: 6, elite: true, mod: FY, skill: 2, seed: 7 });
  const e = h.spawn('enemy_dummy', { pos: [10, 6] });
  const fn = u.profile.funnel;
  u.trait.funnelTarget = e.id;
  u.trait.funnelScale = fn.init + 2 * fn.delta;
  u.mem.gdStacks = [40, -1e9, -1e9];
  h.b.rng.chance = () => false; // no roll hits: only the sure one blasts
  u.skill.gainSp(999);
  let s = u.trait.funnelScale;
  assert.ok(h.runUntil(() => { if (!droneHits(h, u, e).length) s = u.trait.funnelScale; return droneHits(h, u, e).length >= 2; }, 3), 'drones 2 and 3 hit');
  assert.ok(h.eventsOf('fx').some((x) => x[1] === 'explode' && x[4]?.skill === 'gdglow:blast'), 'drone 1 blasts on its 40th roll');
  const first = droneHits(h, u, e).slice(0, 2).map((c) => c.amount / u.s.atk);
  approx(first[0], Math.min(fn.max, s + fn.delta), 'drone 2, the first to hit, goes on from the trait\'s ramp');
  approx(first[1], fn.init, 'drone 3 from init');
  assert.deepEqual([u.mem.funnelRamp.first, u.mem.gdStacks[0]], [1, 1], 'drone 2 is the mode\'s first; drone 1\'s count restarts');
  done(h);
});
