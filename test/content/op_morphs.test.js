// test/content/op_morphs.test.js — the 自选 operator kit of 莫菲丝 (char_4152_morphs, 6★ 塑灵术师; kit
// server/sim/content/kits/ops/op-morphs.js) and of her summon 卡尔顿 (token_10073_morphs_ghost), fielded the production way (a DIY
// slot + its `diy` pick) in every form: tiers 5 / 6, normal (E2 Lv1, skill rank 4, no module) and elite (E2 Lv60, rank 7) with
// no module or SOC-X 低语时光 at stage 1 (tier 5) / 3 (tier 6). Numbers from data/backups.json; the fidelity checklist of
// kits/README.md.
// Run: node --test test/content/op_morphs.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, enemyRec, chessRec, checkInvariants } from '../helpers/battleHarness.js';
import { KITTED_CHARS, KITS } from '../../server/sim/content/kits/index.js';
import { diyPool, validateDiyPicks } from '../../shared/diy.js';
import { hasGeneratedData } from '../../server/sim/simdata.js';
import { realPickMatch } from '../helpers/diyPickMatch.js';
import { shotEnds } from '../../shared/shotFlight.js';
import { UF } from '../../shared/constants.js';
import { flagsOf } from '../../server/sim/snapshot.js';
import { ACT3_ON_BASE_FIELD } from '../helpers/seasonPieces.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}.json`, import.meta.url), 'utf8'));
const CHESS = load('chess');
const BACKUPS = load('backups');
const MOR = 'char_4152_morphs';
const GHOST = 'token_10073_morphs_ghost';
const FORMS = BACKUPS.units[MOR].forms;
const SLOT = { 5: 'chess_char_5_diy1_a', 6: 'chess_char_6_diy1_a' };
const X = 'uniequip_002_morphs';
const S1 = 'skchr_morphs_1', S2 = 'skchr_morphs_2', S3 = 'skchr_morphs_3';
const statusOf = (tier, elite) => (elite ? (tier === 5 ? '2/60/7/1' : '2/60/7/3') : '2/1/4/0');
const formOf = (tier, elite) => FORMS[statusOf(tier, elite)];
const skillOf = (tier, elite, id) => formOf(tier, elite).skills.find((s) => s.skillId === id);
const modOf = (tier, mod) => (mod ? formOf(tier, true).modules.find((m) => m.uniEquipId === mod) : null);
const ghostOf = (tier, elite) => BACKUPS.tokens[GHOST].variants[`${MOR}@${statusOf(tier, elite)}`];
const approx = (a, b, msg, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${msg}: ${a} vs ${b}`);
const ENEMIES = {
  enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e9, speed: 0, mass: 0 }),
  enemy_res: enemyRec({ key: 'enemy_res', hp: 1e9, speed: 0, mass: 0, res: 50 }),
  enemy_weak: enemyRec({ key: 'enemy_weak', hp: 100, speed: 0, mass: 0 }),
  enemy_mid: enemyRec({ key: 'enemy_mid', hp: 20000, speed: 0, mass: 0 }),
};
const FORMS_ALL = [[5, false, null], [6, false, null], [5, true, null], [5, true, X], [6, true, null], [6, true, X]];
const label = ([tier, elite, mod]) => `T${tier} ${elite ? 'elite' : 'normal'} ${mod ?? 'none'}`;

/** 莫菲丝 as uid 1 at (10, 3) facing RIGHT: her range is rows 9–11 × cols 3–5 and (10, 6). */
function field({ tier = 6, elite = true, mod = null, skill = 0, seed = 5 } = {}) {
  const h = makeBattle({
    defs: { enemies: ENEMIES }, timeLimit: 900, autoFinish: false, seed,
    flags: { dpPerSec: 0, dpMax: 999 }, hooks: ['damaged', 'skillStart', 'death', 'statusApplied'], captureNoisy: true,
    units: [{ uid: 1, diy: { slot: SLOT[tier], charId: MOR, skillIndex: skill, uniEquipId: mod }, elite, row: 10, col: 3 }],
  });
  h.step();
  return { h, u: h.unit(1) };
}
const ghosts = (u) => (u.mem.morphs?.ghosts ?? []).filter((s) => s.alive);
const stackedOf = (u) => ghosts(u).filter((s) => s.mem.morphsStacked);
function done(h) {
  checkInvariants(h.b);
  assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
}
/** Knock an enemy out at `pos` (credited to nobody: anyone's kill counts). */
function killAt(h, pos) {
  const e = h.spawn('enemy_weak', { pos });
  h.step();
  h.b.kill(e, null);
  return e;
}
/** Fix the battle's dice: every roll `v`, every pick the first. */
function dice(h, v) {
  h.b.rng = Object.assign(() => v, { pick: (/** @type {unknown[]} */ a) => a[0] });
}
const byTag = (h, src, tag) => h.hooksOf('damaged').filter((c) => c.source === src && c.dmg.tags?.includes(tag));
/** The kit's fx events of `kind` (their records). */
const fxOf = (h, kind) => h.eventsOf('fx').filter((e) => e[1] === kind).map((e) => e[4]);

test('莫菲丝 in every 自选 form: her kit (all three skills authored), stats + module attributes, her range, blocks 1, ranged arts that hit air, 维多利亚, the data triggers; offered as a pick', () => {
  assert.equal(typeof KITS[MOR], 'function');
  for (const f of FORMS_ALL) {
    const [tier, elite, mod] = f;
    for (const skill of [0, 1, 2]) {
      const { h, u } = field({ tier, elite, mod, skill });
      const form = formOf(tier, elite), m = elite ? modOf(tier, mod) : null;
      assert.deepEqual([u.def.charId, u.def.diyFor, u.skill.id, !!u.kit.generic, u.kit.skillSource], [MOR, SLOT[tier], form.skills[skill].skillId, false, 'skills'], label(f));
      assert.deepEqual([u.base.maxHp, u.base.atk, u.base.def], [form.stats.maxHp + (m?.attr.maxHp ?? 0), form.stats.atk + (m?.attr.atk ?? 0), form.stats.def + (m?.attr.def ?? 0)], `${label(f)}: stats`);
      assert.deepEqual([u.s.blockCnt, u.profile.attack, u.profile.canHitFly, u.profile.dmgType, u.base.bat], [1, 'ranged', true, 'arts', 1.6], `${label(f)}: 塑灵术师`);
      assert.deepEqual(u.liveRangeGrid, form.rangeGrid, `${label(f)}: range`);
      assert.deepEqual(u.def.bonds, ['victoriaShip'], `${label(f)}: bonds`);
      assert.equal(u.skill.rule, form.skills[skill].trigger.rule, `${label(f)}: the data's trigger`);
      if (skill === 0) assert.equal(u.skill.maxCharges, 2, `${label(f)}: S1 charges twice`);
      done(h);
    }
  }
  assert.deepEqual(formOf(6, true).skills.map((s) => s.trigger.rule), ['DEFAULT', 'DEFAULT', 'DEFAULT']);
  assert.equal(formOf(6, true).skills[2].trigger.customRangeGrid?.length, 16, 'S3: its 3-21 box');
  assert.deepEqual([modOf(5, X).attr, modOf(6, X).attr], [{ maxHp: 100, atk: 40 }, { maxHp: 180, atk: 60 }]);
  const data = { chess: CHESS, backups: BACKUPS };
  assert.ok(KITTED_CHARS.includes(MOR));
  for (const t of [5, 6]) assert.ok(diyPool(t, { data, kitted: KITTED_CHARS }).includes(MOR), `tier ${t}`);
  assert.deepEqual(validateDiyPicks({ [SLOT[6]]: { charId: MOR, skillIndex: 2, uniEquipId: X } }, { data, kitted: KITTED_CHARS }),
    { ok: true, picks: { [SLOT[6]]: { charId: MOR, skillIndex: 2, uniEquipId: X } } });
});

test('卡尔顿一箩筐: a knock-out on her range makes a 卡尔顿 on its tile 0.1 s later; off her range nothing; up to 4, then a stack at once (block +1, healed; the one on the tile); a stacked one strikes twice and survives one knock-out (stack lost, healed); they leave with her', () => {
  for (const [tier, elite] of [[5, false], [6, true]]) {
    const t0 = formOf(tier, elite).talents[0].bb;
    assert.deepEqual([t0.max_token_cnt, t0.block_cnt, t0.spawn_prob, t0.spawn_prob_morphs], [4, 1, 0.68, 1], `T${tier}`);
    const v = ghostOf(tier, elite);
    const { h, u } = field({ tier, elite, skill: 0 });
    killAt(h, [10, 5]);
    assert.equal(ghosts(u).length, 0, `T${tier}: not at once`);
    h.run(0.11);
    const [a] = ghosts(u);
    assert.ok(a, `T${tier}: one 0.1 s later`);
    assert.deepEqual([a.tileR, a.tileC, a.dir, a.defId], [10, 5, u.dir, GHOST], `T${tier}: on the kill tile, facing as she does`);
    assert.deepEqual([a.base.maxHp, a.base.atk, a.base.def, a.s.blockCnt, a.profile.dmgType, a.profile.attack, a.profile.canHitFly, !!a.profile.hitSleep],
      [v.stats.maxHp, v.stats.atk, v.stats.def, 1, 'arts', 'melee', false, true], `T${tier}: the token's stats, arts melee, ground only, sleepers too`);
    assert.ok(a.s.flags.noHeal, `T${tier}: 禁疗`);
    killAt(h, [10, 8]);
    h.run(0.2);
    assert.equal(ghosts(u).length, 1, `T${tier}: off her range — nothing`);
    for (const p of [[9, 4], [11, 4], [10, 4]]) { killAt(h, p); h.run(0.2); }
    assert.equal(ghosts(u).length, 4, `T${tier}: four`);
    const [, b, c] = ghosts(u);
    b.hp = b.s.maxHp * 0.3;
    c.hp = c.s.maxHp * 0.5;
    killAt(h, [c.tileR, c.tileC]);
    assert.deepEqual(stackedOf(u), [c], `T${tier}: at the cap the one on the fallen enemy's tile stacks at once, not the lowest-HP one`);
    assert.deepEqual([c.hp, c.s.blockCnt, ghosts(u).length], [c.s.maxHp, 2, 4], `T${tier}: healed, block 2`);
    // morphs_t_1[upgrade]: its PlayAudio morphs_upgrade, the kit's `k` (docs/rules/audio.md 「키트가 사건에 싣는 소리 키」)
    assert.deepEqual(fxOf(h, 'grow').filter((o) => o.id === c.id).map((o) => o.k), ['morphs:upgrade'], `T${tier}: the stack sounds`);
    // the stacked one's extra strike: its target takes a second ATK × 1 arts hit per normal attack
    const e = h.spawn('enemy_dummy', { pos: [c.tileR, c.tileC] });
    h.run(3);
    const combo = byTag(h, c, 'morphs:combo').filter((x) => x.target === e);
    assert.ok(combo.length >= 1, `T${tier}: the extra strike`);
    approx(combo[0].amount, c.s.atk, `T${tier}: ATK × 1 arts`);
    // the stack takes a knock-out
    h.b.dealDamage(e, c, { amount: 1e7, type: 'true' });
    assert.ok(c.alive, `T${tier}: survived`);
    assert.deepEqual([c.hp, c.s.blockCnt, !!c.mem.morphsStacked], [c.s.maxHp, 1, false], `T${tier}: stack lost, healed`);
    h.b.retreat(u, { reason: 'retreat' });
    h.step();
    assert.equal(ghosts(u).length, 0, `T${tier}: they leave with her`);
    done(h);
  }
});

test('re-summon: a 卡尔顿 knocked out comes back on its tile with 68 %; her S1 knocking it out ⇒ always; a stacked one knocked out (no damage) counts twice', () => {
  const { h, u } = field({ skill: 1 });
  killAt(h, [10, 5]);
  h.run(0.2);
  let [a] = ghosts(u);
  dice(h, 0.99);
  h.b.kill(a, null);
  h.run(0.3);
  assert.equal(ghosts(u).length, 0, 'a roll of 0.99 > 0.68: gone');
  killAt(h, [10, 5]);
  h.run(0.2);
  [a] = ghosts(u);
  dice(h, 0.5);
  h.b.kill(a, null);
  h.run(0.3);
  assert.equal(ghosts(u).length, 1, 'a roll of 0.5 < 0.68: back');
  assert.deepEqual([ghosts(u)[0].tileR, ghosts(u)[0].tileC], [10, 5], 'on its tile');
  // a stacked one knocked out by a kill (no damage to cancel): two re-summons
  [a] = ghosts(u);
  for (const p of [[9, 4], [11, 4], [10, 4]]) { killAt(h, p); h.run(0.2); }
  killAt(h, [9, 5]);
  const s = stackedOf(u)[0];
  assert.ok(s);
  h.b.kill(s, null);
  h.run(0.3);
  assert.equal(ghosts(u).length, 4, 'one re-made, one stacking another');
  assert.equal(stackedOf(u).length, 1);
  done(h);
});

test('S1 群星高高挂: 2 charges; her ATK × 500 % arts on every enemy of her range (sleepers too) and on every 卡尔顿; those it knocks out always come back; each 卡尔顿 knocked out adds +15 % to the next cast (≤ 5)', () => {
  for (const [tier, elite] of [[5, false], [6, true]]) {
    const sk = skillOf(tier, elite, S1);
    assert.deepEqual([sk.bb.max_stack_cnt, sk.bb.extra_atk_scale, sk.maxChargeTime], [5, 0.15, 2], `T${tier}`);
    const { h, u } = field({ tier, elite, skill: 0 });
    killAt(h, [10, 5]);
    h.run(0.2);
    const e = h.spawn('enemy_dummy', { pos: [11, 5] });
    const far = h.spawn('enemy_dummy', { pos: [12, 8] });
    h.spawn('enemy_dummy', { pos: [9, 4] });   // an awake one: the DEFAULT trigger takes no sleeper
    h.step();
    h.b.applyStatus(e, 'sleep', { duration: 30, source: null });
    dice(h, 0.99);   // no chance re-summons: only hers
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => byTag(h, u, 'morphs:s1').length > 0, 4), `T${tier}: cast`);
    const first = byTag(h, u, 'morphs:s1');
    const onE = first.find((x) => x.target === e);
    assert.ok(onE, `T${tier}: the sleeper hit`);
    approx(onE.amount, u.s.atk * sk.bb.base_atk_scale, `T${tier}: ${sk.bb.base_atk_scale * 100} % (no stars)`, 1e-3);
    assert.ok(!first.some((x) => x.target === far), `T${tier}: off her range untouched`);
    assert.ok(first.some((x) => x.target.defId === GHOST), `T${tier}: her 卡尔顿 hit`);
    // each hit carries the moment of skchr_morphs_1's `_hitEffects` (render/fx/kitofficial.js hit)
    assert.ok(h.eventsOf('dmg').some((x) => JSON.stringify(x).includes('"skchr_morphs_1"')), `T${tier}: the S1 hit moment`);
    h.run(0.3);
    assert.equal(ghosts(u).length, 1, `T${tier}: knocked out by her S1 — always back`);
    assert.equal(u.mem.morphs.stars, 1, `T${tier}: one star`);
    const n0 = byTag(h, u, 'morphs:s1').length;
    assert.ok(h.runUntil(() => byTag(h, u, 'morphs:s1').length > n0, 4), `T${tier}: the second charge`);
    const second = byTag(h, u, 'morphs:s1').slice(n0).find((x) => x.target === e);
    approx(second.amount, u.s.atk * sk.bb.base_atk_scale * (1 + sk.bb.extra_atk_scale), `T${tier}: +15 % per star`, 1e-3);
    done(h);
  }
});

test('S1 群星高高挂 takes its targets as the cast starts (`_selectTargetTiming` 0): one walking out before the strike is hit, one coming in is not; with none left it strikes all the same (`_allowNoTarget`)', () => {
  const { h, u } = field({ skill: 0 });
  const e = h.spawn('enemy_dummy', { pos: [10, 5] });
  h.step();
  u.skill.gainSp(999);
  assert.ok(u.skill.activate('test'));
  e.x = 9;
  const late = h.spawn('enemy_dummy', { pos: [11, 5] });
  h.run(u.skill.castTiming().strike + 0.1);
  assert.deepEqual(byTag(h, u, 'morphs:s1').map((x) => x.target.id), [e.id], 'docs/rules/sim.md 「타격 때 대상 없음」: the ones of the cast start');
  late.alive = false;
  e.alive = false;
  h.run(4);
  u.skill.gainSp(999);
  u.mem.morphs.stars = 3;
  const n = fxOf(h, 'aoe').length;
  assert.ok(u.skill.activate('test'));
  const until = u.skillStateUntil;
  h.run(u.skill.castTiming().strike + 0.1);
  assert.deepEqual([u.mem.morphs.stars, fxOf(h, 'aoe').length - n, u.skillStateUntil], [0, 1, until], 'nobody: the stars spent, the cast goes on');
  done(h);
});

test('碰碰撞圆舞曲: a 卡尔顿 knocked out rushes at an enemy on the x-1 around it — her ATK × 14 % / 19 % arts every 0.1 s for 0.5 s; her 卡尔顿\'s damage and those ticks give 穿透 stacks: her damage ignores 1 / 1.2 RES each (≤ 18)', () => {
  for (const [tier, elite, mod] of [[5, false, null], [6, true, X]]) {
    const t1 = { ...formOf(tier, elite).talents[1].bb, ...(mod ? modOf(tier, mod).talentChanges[0].bb : {}) };
    const { h, u } = field({ tier, elite, mod, skill: 1 });
    killAt(h, [10, 5]);
    h.run(0.2);
    const [a] = ghosts(u);
    const e = h.spawn('enemy_res', { pos: [11, 5] });
    h.step();
    dice(h, 0.99);
    const at = { x: e.x, y: e.y };   // (where the enemy stands as the rush leaves)
    h.b.kill(a, null);
    h.run(1);
    const ticks = byTag(h, u, 'morphs:t2').filter((x) => x.target === e);
    assert.equal(ticks.length, 5, `T${tier}: 5 ticks`);
    // projectile_chr_morphs_ghost_dead: its flight from the fallen 卡尔顿 (BORN sound), its HIT sound as it lands — by its
    // record (data shot.emits.morphs_t_2: FOOT of the 卡尔顿, MountPointType 0, TRACE 3) to the enemy's hit point
    const rec = Object.values(u.def.shot.emits).find((r) => r.key === 'projectile_chr_morphs_ghost_dead');
    assert.deepEqual([rec.speed, rec.start, rec.points.map((p) => [p.mount, p.mp])], [3, 'BUFF_OWNER', [['FOOT', 0]]], `T${tier}: its record`);
    const rush = fxOf(h, 'kitHit').filter((o) => o.k === 'morphs:rush');
    assert.deepEqual(rush.map((o) => [o.src, o.from, o.tgt, o.mount]), [[u.id, a.id, e.id, 0]], `T${tier}: the rush leaves`);
    const { to } = shotEnds(null, a, { ...at, hitAt: e.def?.hitAt, mode: e.mode ?? null });
    approx(rush[0].flight, Math.hypot(at.x + to[0] - a.x, at.y + to[1] - a.y) / rec.speed, `T${tier}: root → the enemy's hit point at its speed`, 1e-9);
    assert.deepEqual(fxOf(h, 'kitHit').filter((o) => o.k === 'morphs:rushHit').map((o) => o.id), [e.id], `T${tier}: and lands`);
    const pen = (k) => Math.min(k * t1.pen_per_stack, 50);
    // tick k (0-based) runs with k stacks (each tick adds one after its damage)
    ticks.forEach((x, k) => approx(x.amount, u.s.atk * t1.damage_scale * (1 - (50 - pen(k)) / 100), `T${tier}: tick ${k}`, 1e-3));
    assert.equal(u.mem.morphs.pen.get(e), 5, `T${tier}: 5 stacks`);
    done(h);
  }
});

test('S2 闹钟静悄悄: ATK / ASPD up, 4 targets, cap +3; her damage may put its target to sleep (20 %, 3.5 s); a sleeper falls into a 噩梦 (a 卡尔顿 queued on its tile), hit first; waking at 40 % max HP blasts around it for her ATK × 300 %', () => {
  const sk = skillOf(6, true, S2);
  assert.deepEqual([sk.bb.atk, sk.bb.attack_speed, sk.bb['attack@max_target'], sk.bb['attack@sleep_prob'], sk.bb['attack@sleep'], sk.bb['attack@wake_atk_scale'], sk.bb['talent@skill_token_cnt_add']],
    [1.77, 66, 4, 0.2, 3.5, 3, 3]);
  const { h, u } = field({ skill: 1 });
  const e = h.spawn('enemy_mid', { pos: [10, 5] });
  const n = h.spawn('enemy_dummy', { pos: [10, 6] });
  h.step();
  u.skill.gainSp(999);
  assert.ok(h.runUntil(() => u.skill.active, 3), 'cast');
  const atk0 = u.base.atk;
  assert.ok(u.s.atk > atk0 * 2.5, 'ATK +177 %');
  assert.equal(u.skill.spec.attack.maxTargets, 4);
  dice(h, 0);   // every damage puts to sleep
  h.run(1);
  assert.ok(e.s.flags.nightmare && !e.s.flags.sleep, 'asleep ⇒ a 噩梦 in place of the sleep');
  assert.equal(flagsOf(e) & (UF.SLEEP | UF.STUNNED), 0, 'the view is told of no sleep and no stun …');
  assert.ok(h.eventsOf('status').some((x) => x[1] === e.id && x[2] === 'nightmare' && x[3] === 1), '… only of the 噩梦 (render/fxstatus.js STATUS_FX)');
  assert.ok(fxOf(h, 'sleep').some((o) => o.id === e.id && o.src === u.id), "her 'sleep' names her (render/fx/kitofficial.js KIT_NO_STAND_IN)");
  assert.equal(fxOf(h, 'kitHit').filter((o) => o.k === 'morphs:nightmare' && o.id === e.id).length, 1, 'the 噩梦 sounds morphs_nightmare_start once');
  h.run(0.3);
  assert.ok(ghosts(u).some((g) => g.tileR === 10 && g.tileC === 6) || ghosts(u).some((g) => g.tileR === 10 && g.tileC === 5), 'a 卡尔顿 on a 噩梦\'s tile');
  // waking: damage ≥ 40 % of its max HP since
  const wakeAt = byTag(h, u, 'morphs:wake').length;
  h.b.dealDamage(u, e, { amount: e.s.maxHp * 0.5, type: 'true' });
  assert.ok(e.alive && !e.s.flags.nightmare && !e.s.flags.stun, 'woke');
  assert.equal(byTag(h, u, 'morphs:wake').length, wakeAt,
    'no blast yet: it is the listener\'s finish, after the 0.01 s wake_burst ends (docs/rules/sim.md 「버프 끝 표시와 다음 버프 검사」)');
  h.step();
  const blast = byTag(h, u, 'morphs:wake').slice(wakeAt);
  assert.ok(blast.length >= 1, 'the blast at the enemy\'s next buff tick');
  assert.deepEqual(fxOf(h, 'aoe').filter((o) => o.skill === 'morphs:wake').map((o) => [o.tgt, o.k]), [[e.id, 'morphs:wake']], 'the wake names its enemy and sounds');
  done(h);
});

test('噩梦: 无法行动 alone — anyone hits it, it can be blocked, no sleep lands; 6 s whatever the sleep, no blast when it runs out; anyone\'s 40 % of the max HP wakes it with the blast', () => {
  const { h, u } = field({ skill: 1 });
  const e = h.spawn('enemy_mid', { pos: [10, 5] });
  h.step();
  u.skill.gainSp(999);
  assert.ok(h.runUntil(() => u.skill.active, 3), 'cast');
  dice(h, 0.99);   // no roll of hers comes up
  u.base.atk = 0; u.markDirty();   // (her own shots must not wake it)
  h.b.applyStatus(e, 'sleep', { duration: 1, source: null });
  h.run(0.2);
  assert.deepEqual([!!e.s.flags.sleep, !!e.s.flags.nightmare, e.canAct, !!e.s.flags.noBlock], [false, true, false, false], 'the sleep became a 噩梦');
  assert.equal(h.b.applyStatus(e, 'sleep', { duration: 5, source: null }), false, 'immune to sleep meanwhile');
  const hp = e.hp;
  h.b.dealDamage(null, e, { amount: 100, type: 'true' });
  approx(hp - e.hp, 100, 'no 无敌: anyone\'s damage lands');
  h.run(5.6);
  assert.ok(e.s.flags.nightmare, 'still on 5.8 s after a 1 s sleep');
  h.run(0.4);
  assert.ok(!e.s.flags.nightmare && e.canAct, 'over after 6 s');
  assert.equal(fxOf(h, 'aoe').filter((o) => o.skill === 'morphs:wake').length, 0, 'run out: no blast');
  h.b.applyStatus(e, 'sleep', { duration: 1, source: null });
  h.run(0.2);
  h.b.dealDamage(null, e, { amount: e.s.maxHp * 0.39, type: 'true' });
  assert.ok(e.s.flags.nightmare, '39 %: asleep on');
  h.b.dealDamage(null, e, { amount: e.s.maxHp * 0.02, type: 'true' });
  assert.ok(!e.s.flags.nightmare, 'woken by damage that is not hers');
  h.step();
  assert.deepEqual(fxOf(h, 'aoe').filter((o) => o.skill === 'morphs:wake').map((o) => o.tgt), [e.id], 'the wake');
  done(h);
});

test('where a 卡尔顿 goes: the fallen enemy\'s tile taken ⇒ a tile with a ground enemy, else the nearest to one; the rush reaches two tiles straight (x-1), not a (2, 1) offset', () => {
  const { h, u } = field({ skill: 0 });
  const e = h.spawn('enemy_dummy', { pos: [9, 5] });
  h.step();
  killAt(h, [10, 5]); h.run(0.2);
  killAt(h, [10, 5]); h.run(0.2);
  assert.deepEqual(ghosts(u).map((g) => [g.tileR, g.tileC]), [[10, 5], [9, 5]], 'its tile, then the one with an enemy');
  killAt(h, [10, 5]); h.run(0.2);
  const third = ghosts(u)[2];
  assert.equal(Math.hypot(third.tileR - e.y, third.tileC - e.x), 1, 'then the nearest to the enemy');
  h.b.retreat(e, { reason: 'retreat' });
  dice(h, 0.99);
  const [a] = ghosts(u);
  const straight = h.spawn('enemy_dummy', { pos: [10, 7] }), knight = h.spawn('enemy_dummy', { pos: [11, 7] });
  h.step();
  h.b.kill(a, null);
  h.run(2);
  assert.ok(byTag(h, u, 'morphs:t2').some((x) => x.target === straight), 'two tiles away');
  assert.ok(!byTag(h, u, 'morphs:t2').some((x) => x.target === knight), 'the (1, 2) offset is off the diamond');
  done(h);
});

test('必定重生: the S3 transfer knocking a 卡尔顿 out always brings it back; taking its stack does not', () => {
  const { h, u } = field({ skill: 2 });
  killAt(h, [10, 5]);
  h.run(0.2);
  const [a] = ghosts(u);
  dice(h, 0.9);   // above 0.68 and S3's 0.25
  h.b.dealDamage(u, a, { amount: 1e7, type: 'true', sourceless: true, tags: ['morphs:transfer'] });
  h.run(0.3);
  assert.equal(ghosts(u).length, 1, 'knocked out by her (the killer): back');
  const [b] = ghosts(u);
  assert.ok(b !== a);
  for (const p of [[9, 4], [11, 4], [10, 4]]) { killAt(h, p); h.run(0.2); }
  killAt(h, [b.tileR, b.tileC]);
  assert.deepEqual(stackedOf(u), [b]);
  h.b.dealDamage(u, b, { amount: 1e7, type: 'true', sourceless: true, tags: ['morphs:transfer'] });
  h.run(0.3);
  assert.deepEqual([b.alive, stackedOf(u).length], [true, 0], 'the stack lost to a sourceless hit: the 68 % roll, failed');
  h.b.dealDamage(u, b, { amount: 1, type: 'true' });
  done(h);
});

test('S3 美梦无尽时: 3-21, ATK +130 %, 2 targets × 200 % and 105 % on the others and her 卡尔顿 around each; 4 卡尔顿 at once and the cap +2; 90 % of the physical / arts damage she takes goes to the lowest-HP 卡尔顿 as pure', () => {
  const sk = skillOf(6, true, S3);
  assert.deepEqual([sk.bb.atk, sk.bb['attack@atk_scale'], sk.bb['attack@splash_atk_scale'], sk.bb.spawn_cnt_start, sk.bb['talent@skill_token_cnt_add'], sk.bb.damage_ghost_scale, sk.bb.damage_morphs_resistance],
    [1.3, 2, 1.05, 4, 2, 0.9, 0.9]);
  const { h, u } = field({ skill: 2 });
  const e = h.spawn('enemy_dummy', { pos: [10, 5] });
  h.step();
  u.skill.gainSp(999);
  assert.ok(h.runUntil(() => u.skill.active, 3), 'cast');
  h.run(0.6);
  assert.equal(ghosts(u).length, 4, 'four at once');
  assert.deepEqual(u.liveRangeGrid, sk.rangeGrid, '3-21');
  // the cap is 6 now
  for (const p of [[9, 5], [11, 5]]) { killAt(h, p); h.run(0.2); }
  assert.equal(ghosts(u).length, 6, 'cap 4 + 2');
  h.run(3);
  const main = h.hooksOf('damaged').filter((x) => x.source === u && x.target === e && x.dmg.isAttack);
  assert.ok(main.length >= 1, 'her attack');
  // the transfer
  // her splash has hurt the 卡尔顿 near the target by now (her model's attack clip times the shots): go below them all
  const low = ghosts(u)[0];
  low.hp = Math.min(100, ...ghosts(u).map((g) => g.hp)) / 2;
  const hp0 = u.hp;
  h.b.dealDamage(e, u, { amount: 1000, type: 'true' });
  approx(hp0 - u.hp, 1000, 'true damage stays hers (only physical / arts move)', 1e-3);
  const hp1 = u.hp;
  h.b.dealDamage(e, u, { amount: 1000, type: 'arts' });
  const taken = hp1 - u.hp;
  const tr = byTag(h, null, 'morphs:transfer');
  assert.ok(tr.length >= 1 && tr.at(-1).target === low, 'to the lowest-HP 卡尔顿');
  approx(tr.at(-1).dmg.amount, 9 * taken, 'she takes 10 %, it 90 %', 1e-3);
  done(h);
});

test('S3 「干员部署在卡尔顿所在位置时会将其击倒」 cannot come up here: no 卡尔顿 is made on an operator\'s home tile nor on the tile a knocked-out operator lies on — the only tiles an operator comes back to (docs/rules/diy.md 「선발 추가 모피어스」)', () => {
  const post = chessRec({ id: 'post', skill: null, stats: { maxHp: 1000, atk: 0, def: 0, blockCnt: 1, cost: 99, respawnTime: 300 } });
  const h = makeBattle({
    defs: { enemies: ENEMIES, chess: { post } }, timeLimit: 900, autoFinish: false, seed: 5,
    flags: { dpPerSec: 0, dpMax: 999 }, hooks: ['death'], captureNoisy: true,
    units: [{ uid: 1, diy: { slot: SLOT[6], charId: MOR, skillIndex: 2, uniEquipId: X }, elite: true, row: 10, col: 3 },
      { uid: 2, chessId: 'post', row: 10, col: 5 }, { uid: 3, chessId: 'post', row: 9, col: 5 }],
  });
  h.step();
  const u = h.unit(1), down = h.unit(2), away = h.unit(3);
  h.b.kill(down, null);
  h.step();
  assert.ok(h.b.isDown(down) && h.b.downOn(10, 5), 'a knocked-out operator lies on (10, 5)');
  h.b.retreat(away, { reason: 'retreat' });
  h.step();
  assert.ok(!away.alive && !away.removed, 'the other one is off the field, its home (9, 5) waiting for it');
  for (let i = 0; i < 3; i++) {
    for (const p of [[10, 5], [9, 5]]) { killAt(h, p); h.run(0.3); }
  }
  assert.ok(ghosts(u).length >= 1, 'her 卡尔顿 came');
  for (const s of ghosts(u)) {
    assert.ok(!(s.tileR === 10 && s.tileC === 5) && !(s.tileR === 9 && s.tileC === 5), `no 卡尔顿 on (${s.tileR}, ${s.tileC})`);
  }
  done(h);
});

// the real match path (CONTRIBUTING §6): seats[].diy → the Match's DIY slot → board → battleInput → BattleSpec →
// createBattleFromSpec, once per season (盟约 m04; 规程 on that field with its band step and 确定自选编队)
const REAL = { skip: !hasGeneratedData() };
for (const [name, o] of [['盟约', {}], ['规程', { data: ACT3_ON_BASE_FIELD, season: 'act3autochess', band: 'band_amiya' }]]) {
  test(`real match path (${name}): her pick fights with each skill, the skill is cast, her 卡尔顿 come on knock-outs — no handler error`, REAL, async () => {
    let summoned = 0;
    for (let skillIndex = 0; skillIndex < 3; skillIndex++) {
      const label = `S${skillIndex + 1} (${name})`;
      const { u, b, casts } = await realPickMatch(MOR, skillIndex, { ...o, slot: 'chess_char_6_diy1_b', uniEquipId: X, secs: 120 });
      assert.equal(u.skill.id, [S1, S2, S3][skillIndex], label);
      assert.ok(casts >= 1, `${label}: cast`);
      assert.equal(u.s.blockCnt, 1, `${label}: blocks 1`);
      summoned += b.allyUnits.filter((t) => t.defId === GHOST && t.ownerUnit === u).length;
      assert.equal(b.errors.length, 0, `${label}: ${JSON.stringify(b.errors[0])}`);
    }
    assert.ok(summoned >= 1, `${name}: a 卡尔顿 was summoned`);
  });
}
