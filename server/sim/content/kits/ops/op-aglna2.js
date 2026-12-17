// server/sim/content/kits/ops/op-aglna2.js — 予愿安洁莉娜 (char_1015_aglna2) 自选 operator kit: 6★ 巡空者 (特种), an
// owned-6★ pick of the tier-5 and tier-6 自选 slots (no module); every skill, both talents, the trait at every form, and
// the kit of her S3 marker “一会儿见！” (token_10071_aglna2_agairp). Kit contract and the 自选 rules: ../README.md ("How
// to add an operator (自选)").
//
// Forms (data/backups.json units.char_1015_aglna2): normal = E2 Lv1, skills at rank 4; elite = E2 Lv60, rank 7 — the
// owner's decision of 2026-10-05; she has no module. Full potential (the owner's decision of 2026-10-07). Sources: character_table /
// skill_table / token_table (zh_CN, as built into backups.json), PRTS 予愿安洁莉娜 / “一会儿见！” (备注), 分支特性信息 §巡空者,
// gamedata_const (ba.liftoff / ba.levitate / ba.groundbind / ba.airprotect / ba.weightless), and the client's battle data
// (charpack char_1015_aglna2: modes, MassLossAura, the trait / talent buffs; skills skchr_aglna2_1–3; projectiles
// projectile_chr_aglna2_s2_fly / _s3_fly; buff templates aglna2_tr, aglna2_t_1[self], aglna2_t_1[enemy], aglna2_t_2,
// aglna2_s_2[*], aglna2_s_3[*]).
// - Trait (巡空者) "起飞后能够阻挡2个飞行敌人" (aglna2_tr: block mode WALK in her default mode, FLY in every skill mode):
//   melee physical, hits air units (分支特性信息 "攻击可对空"), blocks 2. On the ground she blocks ground enemies only (the
//   profession's permanent blockFly is removed, as 蒂比's kit does); airborne (起飞, flags `liftoff` + `blockFly`: every
//   skill below while it runs) she blocks flyers only and no ground enemy selects her (对地规避: aglna2_t_1[motion_target]
//   MOTION_TARGET_FREE). Taking off releases the ground enemies she blocked, landing the flyers.
// - T1 飘浮大地之上 "攻击额外造成相当于攻击力25%的法术伤害，攻击重量较轻（小于等于3）的敌人时则额外造成相当于攻击力35%的法术伤害；
//   处于起飞状态时使攻击范围内的敌人失重" (full potential: 30% / 45%; bb atk_scale_lo / atk_scale_hi / mass_level): every damage
//   instance she outputs that is no additional (ADDITION) or continuous damage (备注 "可于任何来源于予愿安洁莉娜的、附加伤害以外的伤害的输出伤害时触发";
//   aglna2_t_1[self] ON_OUTPUT_MODIFIER) adds ATK × atk_scale_hi arts on a target whose current weight (失重 included) is at
//   most mass_level, else × atk_scale_lo — also when that hit is dodged or absorbed (an output, [ASSUMED]: the hooks
//   `damaged` and `dodge`), never on a target with no HP left. While she is airborne every selectable enemy of her attack
//   range (ground and air: MassLossAura targetMotion 3) is 失重 (weight −1 level; 同名效果不可叠加: none of hers while
//   another 失重 holds it), gone when it leaves the range or she lands (备注 "此天赋的失重效果仅判断自身是否能够阻挡飞行敌人").
// - T2 天穹间的舞步 "在场时，所有处于起飞状态的友方干员攻击力+13%且阻挡时每秒回复8%的最大生命值" (full potential: +18% / 10%;
//   bb atk, hp_recovery_per_sec_by_max_hp_ratio): every 0.2 s (the client ability `_interval`) each allied operator in the air
//   block mode (起飞: flag `liftoff`, her included) gets ATK +atk and, while it blocks, 生命回复速度 +ratio × max HP
//   (hpRegenRatio — 备注 "生命回复的效果为增加“生命回复速度（百分比）”属性，不受治疗加成和禁疗影响": no heal, 禁疗 does not stop it).
// - S1 极速送达 (被动 ON_DEPLOY, 56 s): a timed deployment skill (activateOnDeploy, trigger NEVER): she takes off at each
//   deployment for its duration — range 3-6, ATK +atk, attacks 2 targets (attack@max_target) — and lands when it ends
//   (aglna2_s_1[switch_mode] → S1_Landing: its 1 s clip in the air, no attack — FLY_CLIP below; the S2 / S3 landings too).
// - S2 重力自定义 (MANUAL, 22 s, data DEFAULT on its 3-10 — docs/rules/sim.md 「스킬 범위 발동」): she takes off at the cast — a 吟唱 skill has no begin clip: the client's `BasicSkill.OnBeforeSkillStart` runs `ChantBeforeSkill.StartChant` (its Skill_2_Takeoff_Begin / _Loop / _End over the chant) in place of `PlayBeginAnimation`, so Skill_2_Begin never plays (tools/local-extract/skill_cast.py) —; for chant_duration (2.5) s she glides
//   (吟唱: no attack, 无敌, the control statuses refused — 备注 "持有无敌、不可阻挡、晕眩/冻结/小睡/沉睡免疫，一减状态抵抗率×0")
//   while a sweep released from her tile along her direction (备注 "宽3.0×厚1.3、飞行速度6.0的弹道…终点位于前方至多4.0格"; it
//   goes through walls and stops at the last tile a flyer can cross) hits each selectable enemy once — her model rides it out
//   and is back within the 吟唱 (shared/aglnaGlide.js aglGlideBack), her tile and position unchanged (备注 "期间模型向前方移动（不改变所在地块及中心坐标）"): an air unit 缚地 buff_duration_ground_bound s, any other 浮空
//   buff_duration_levitate s (aglna2_s_2[enemy]: CheckMotionMode FLY; halved on weight > 3 by both terms). The 22 s,
//   ATK +atk and the attack interval change (a flat base_attack_time s) run from the cast (the client's
//   `_buffsWhenStartChant` carries them); range 3-10, attacks turn arts and hit attack@max_target targets. `mass_level`
//   (10) has no text and no node uses it here [unused — open question].
// - S3 酸橙的心事 (MANUAL, 30 / 31 bullets, data DEFAULT on its 3-9): she takes off; ATK +atk; 对空庇护
//   (damage_resistance: physical / arts damage whose source is an air unit ×(1 − ratio) — aglna2_s_3[damage_reduce]);
//   range 3-9 and the 8 tiles around her (attack@attack_range_id x-4); each attack hits at most attack@max_walk_target
//   ground enemies and fills up to attack@max_target with flyers (her two selectors: ground ≤ 3, air) for attack@atk_scale
//   × ATK physical; every flyer of her range moves ×(1 − move_speed) (备注 "对飞行单位的减速效果无视其可选性"). The move (备注;
//   aglna2_s_3[mode], every 0.1 s): blocking nothing, with an unblocked flyer she can block inside the ORIGINAL 3-9 — of
//   her deployment tile and direction —, she flies to its tile (not a start / end tile, any deploy type but not
//   impassable, empty or holding her marker): the client carries her body on projectile_chr_aglna2_s3_fly (a follower
//   facing its travel; [move_mode] puts her in the S3Move mode — Move clip, fly trail), which re-selects its tile every
//   0.1 s (`_selectorRefreshInterval`, TileSelectAbility) — so it follows a moving flyer — at 2.4 tiles/s (StrightForward
//   `_speed` [ASSUMED constant]), meanwhile 无敌, 禁疗, disarmed, blocking nothing and refusing control statuses
//   (aglna2_s_3[fly_passive]), and lands there by a 【移动】 with no drop-in (the client respawns her where it ends:
//   Battle.moveRedeploy inPlace — a new deployment, the skill and its bullets kept); a tile taken meanwhile sends her to
//   the next flyer's, else back to her own [ASSUMED]; her attack range stays the original 3-9 — anchored on her
//   deployment tile (extra range keys) — plus the 8 tiles around her (备注 "不影响攻击范围"; the client's located-range
//   abilities). Off her deployment tile, “一会儿见！” marks it (备注 "每次移动后若不位于初始位置且初始位置不存在标志物…部署一个").
//   When the skill ends she flies back there (the flight's Comback movement, 2 tiles/s, airborne and 无敌 on the way) and
//   lands by a 【移动】 (the marker leaves then) unless she is knocked out.
// - “一会儿见！” (its kit below): 无敌, 孤立, 不可选中 by enemies, blocks nothing, no attack (PRTS 备注; token_aglna2_passive).
//   It is the skill's placeholder (skchr_aglna2_3 `_placeholderTokenKey`), not a player's summon: no owner shows it, so the
//   data does not mark it placeable (tools/build-data.mjs summonRecord, 0.2.0 WE2 — until then the prep handed a piece out
//   with S3 and this kit used it as the marker) and the skill summons it each time.

import { num, talentBb, skillRec, batMod, up, installAura, toggleBuff, thrownShot, onDamagedOrVoid } from '../shared/tier1.js';
import { absoluteRangeKeys, canTargetEnemy, sortEnemyTargets } from '../../../targeting.js';
import { bodyInRange } from '../../../body.js';
import { hasHp } from '../../../damage.js';
import { RESIST_STATUSES } from '../../../buffs.js';
import { TICK, COLS } from '../../../constants.js';
import { hypot } from '../../../detmath.js';
import { holdTakeOff, landAfter } from '../shared/liftoff.js';
import { aglGlideBack } from '../../../../../shared/aglnaGlide.js';
/** @import { KitFns, KitChess, KitSpec, DmgRec } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { Dir } from '../../../dir.js' */

const S1 = 'skchr_aglna2_1';
const S2 = 'skchr_aglna2_2';
const S3 = 'skchr_aglna2_3';
/** “一会儿见！”, the marker of her deployment tile while S3 has moved her off it. */
export const MARKER = 'token_10071_aglna2_agairp';
/** 起飞 (ba.liftoff): air block mode + 对地规避 (as 蒂比's kit). */
const LIFTOFF = Object.freeze({ liftoff: true, blockFly: true });
/** range x-4: her tile and the eight around it (S3 attack@attack_range_id). */
const X4 = Object.freeze([[1, -1], [1, 0], [1, 1], [0, -1], [0, 0], [0, 1], [-1, -1], [-1, 0], [-1, 1]]);
const ANY = Object.freeze({ canHitFly: true });
/** S2's sweep (PRTS 备注; projectile_chr_aglna2_s2_fly `_speed` 6, `_distanceMax` 4). */
/** S2's glide (her prefab ability's projectile): its record in the piece's shot.throws (tools/build-data.mjs opShot) holds its `_speed`. */
const GLIDE = 'projectile_chr_aglna2_s2_fly';
const GLIDE_DIST = 4, GLIDE_HALF_WIDTH = 1.5, GLIDE_HALF_THICK = 0.65;
/** S3's flight speed out to a flyer (projectile_chr_aglna2_s3_fly movements StrightForward / TurnTarget: `_speed` 2.4,
 *  `_useDynamicSpeed` off) and back home (Comback: `_speed` 2.0) [ASSUMED: constant — the movements' speed curves
 *  (≈0.8–1.06) and the sideways / height arcs are not modelled]. */
const MOVE_SPEED = 2.4, RETURN_SPEED = 2;
/** S3's move check and the flight's re-selection of its tile (aglna2_s_3[move_mode] `triggerInterval` / the flight's
 *  `_selectorRefreshInterval`, both 0.1). */
const MOVE_CHECK = 0.1;
/** The move starts only once her attack cooldown is this far along (skchr_aglna2_3's respawn cast skill
 *  `_attackCooldownProgress` 0.85, next to its `_availableValidator`) [ASSUMED: a gate on `Ability.cooldownProgress` — the
 *  class is CN-only and unchecked]: a swing is never cut by a take-off. */
const MOVE_ATTACK_PROGRESS = 0.85;
/** In flight (aglna2_s_3[move_mode] FORCE_DISARMED + the S3Move mode's aglna2_s_3[fly_passive]): 无敌, disarmed, 禁疗,
 *  blocking nothing, airborne (also on the way home after the skill), drawn on her Move clip (snapshot animOf). */
const FLIGHT_FLAGS = Object.freeze({ disarm: true, invulnerable: true, noHeal: true, noBlock: true, liftoff: true, kitMove: true });
/** T2's refresh (the client ability `_interval` 0.2). */
const DANCE_IV = 0.2;
const CHANT_KEY = 'aglna2:chant';
const MOVE_KEY = 'aglna2:move';
const TAG_EXTRA = 'aglna2:extra';

/** @param {KitChess} chess @param {string} id */
const bbOf = (chess, id) => skillRec(chess, id)?.bb ?? {};
/** @param {Unit} unit @param {string} id */
const skillOn = (unit, id) => !!(unit.skill && unit.skill.active && unit.skill.id === id);
/** @param {number} r @param {number} c */
const keyOf = (r, c) => `${r},${c}`;

/** @param {Battle} battle @param {Unit} unit @param {number[][] | null} [cells] */
function takeOff(battle, unit, cells = null) {
  battle.releaseBlocked(unit);   // 起飞 "不阻挡地面敌人": the ground enemies she held walk on
  battle.fx('takeoff', { x: unit.x, y: unit.y, id: unit.id, ...(cells ? { cells } : null) });
}
/**
 * S3's edge line: skchr_aglna2_3/Toggle/BlockToggle (attached by the Toggle wrapper as the skill starts, detached as it
 * ends) holds a RangeLineEffectEmitter, aglna2_skill_03_range_line_01 along the outline of her attack range — on from the
 * ability's attach to its detach, the block toggle itself only switching its [blocked] / [unblocked] buffs (official
 * client). Her range tiles [x, y] ride on S3's 'takeoff' and on each landing ('aglnaFlight' off), events she sends anyway,
 * and on a 'field' whenever her range tiles change between them (the kit's syncEdge; render/fx/kitofficial.js 'takeoff' /
 * 'aglnaFlight' / 'field'; the render ends the line with the skill).
 * @param {Unit} unit
 */
const edgeCells = (unit) => (unit.rangeKeys ?? []).map((k) => [k % COLS, Math.floor(k / COLS)]);
/** @param {Battle} battle @param {Unit} unit */
function land(battle, unit) { battle.releaseBlocked(unit); }   // the flyers she held
/**
 * Skill_1_End, Skill_2_End, Skill_3_End, Skill_3_Begin and Start_2 are all this long (data/assets.json `animations`; test/content/op_aglna2.test.js):
 * the attack abilities of her modes S1_Landing / S2_Landing / S3_Landing, S3_TakeOff and S1_TakeOff (`_timeMode` 1) — no attack while they
 * play, airborne through a landing (shared/liftoff.js). S1's take-off (S1_TakeOff: Skill_1_Begin = Start_2) comes after the born state.
 */
export const FLY_CLIP = 1;
const LAND_KEY = 'aglna2:landing';
/** The landing clip after a skill's end `reason` (shared/liftoff.js). @param {Battle} battle @param {Unit} unit @param {string} reason */
function landClip(battle, unit, reason) { landAfter(battle, unit, FLY_CLIP, { key: LAND_KEY, reason, onLanded: () => land(battle, unit) }); }

/** “一会儿见！”'s kit: 无敌, 孤立, not selectable by enemies, no attack, no skill (its 不可阻挡: the data's `abnormal`). @returns {KitSpec} */
function markerKit() {
  return {
    skill: null,
    trait: { noAttack: true },
    install(battle, t) {
      // (its 不可阻挡 is the data's `abnormal`, token_aglna2_passive)
      battle.addBuff(t, { key: 'trait:aglna2:marker', flags: { invulnerable: true, untargetable: true, isolated: true, noHeal: true }, persist: true, allowDead: true });
    },
  };
}

/** How far S2's sweep goes: along the tiles a flyer can cross, at most GLIDE_DIST ahead (not her own), to the centre of
 *  the last one (PRTS 备注; projectile_chr_aglna2_s2_fly reach component `_distanceMax` 4, `_ignoreInitialTile`). */
/** @param {Battle} battle @param {Unit} unit */
function glideDist(battle, unit) {
  const [fr, fc] = unit.fwd;
  let n = 0;
  while (n < GLIDE_DIST && battle.grid.flyPassable(unit.tileR + fr * (n + 1), unit.tileC + fc * (n + 1))) n++;
  return n;
}

/** S2's sweep from (x0, y0) along `fwd`: each selectable enemy once — an air unit 缚地 `gb` s, any other 浮空 `lev` s. @param {Battle} battle @param {Unit} unit @param {number} speed @param {number} lev @param {number} gb @param {number} [chant] */
function glide(battle, unit, speed, lev, gb, chant = 0) {
  const [fr, fc] = unit.fwd;
  const x0 = unit.x, y0 = unit.y, t0 = battle.time;
  const dist = glideDist(battle, unit);
  const hit = new Set();
  const sweep = () => {
    const lead = Math.min(dist, (battle.time - t0) * speed);
    for (const e of battle.enemies) {
      if (hit.has(e) || !canTargetEnemy(unit, e, ANY)) continue;
      const dx = e.x - x0, dy = e.y - y0;
      const along = dx * fc + dy * fr, side = Math.abs(dx * fr - dy * fc);
      if (side > GLIDE_HALF_WIDTH + 1e-9 || along < -GLIDE_HALF_THICK - 1e-9 || along > lead + GLIDE_HALF_THICK + 1e-9) continue;
      hit.add(e);
      // (`k`: aglna2_s_2[enemy]'s CreateBuff audioSignal …[ground_bound] / …[levitate]; one already held sends no new 'status')
      if (e.isFlying) battle.applyStatus(e, 'groundbind', { duration: gb, source: unit, k: 'aglna2:groundbind' });
      else battle.applyStatus(e, 'levitate', { duration: lev, source: unit, k: 'aglna2:levitate' });
    }
    return lead >= dist;
  };
  // `chant`: how long her glide (the S2 吟唱) lasts. Her model rides the sweep out to (tx, ty) and is back on her tile as its
  // take-off clip ends, within the 吟唱 (shared/aglnaGlide.js) — her tile and position stay (备注 "期间模型向前方移动（不改变所在地块及中心坐标）"): render/units.js glide plays
  // it, render/fxgame.js the official glide trail and its end (aglna2_s_2[flying] / [chant_end])
  // `k`: the sweep's BORN, then Skill_2_Begin (ChantWithProjectileBeforeSkill `_afterEndAnim`) as her model is back home —
  // the moment the view plays that clip (shared/aglnaGlide.js aglGlideBack; until 2026-12-17 the 吟唱's end, `chant` s on):
  // its AudioWhenPlayAnimation signal [추정·CN: at the clip's start, the return as the end clip ends — the class is CN-only]
  battle.fx('dash', { x: x0, y: y0, id: unit.id, tx: x0 + fc * dist, ty: y0 + fr * dist, t: dist / speed, chant, k: ['aglna2:s2fly', ['aglna2:s2begin', aglGlideBack(dist / speed, chant)]] });
  if (sweep()) return;
  battle.every(TICK, (b, sched) => { if (sweep()) sched.cancel(); });
}

/**
 * S3's state for one activation (her deployment tile and direction, the activation, the marker) and a flight under way
 * (out to a flyer's tile or back home: its tile, speed, whether home, the next check, its heading).
 * @typedef {{ r0: number, c0: number, dir0: Dir, act: number, marker: Unit | null }} Aglna2St
 * @typedef {{ r: number, c: number, speed: number, home: boolean, next: number, vx: number, vy: number }} Aglna2Flight
 */

/** @type {KitFns} */
export default {
  char_1015_aglna2: (bb, chess, def) => {
    const glideSpeed = Number(thrownShot(def, 'char_1015_aglna2', GLIDE).speed);
    const t0 = talentBb(chess, 0);   // atk_scale_lo / atk_scale_hi / mass_level
    const t1 = talentBb(chess, 1);   // atk / hp_recovery_per_sec_by_max_hp_ratio
    const b1 = bbOf(chess, S1), b2 = bbOf(chess, S2), b3 = bbOf(chess, S3);
    const r1 = skillRec(chess, S1), r2 = skillRec(chess, S2), r3 = skillRec(chess, S3);
    const g39 = (r3?.rangeGrid ?? []).map((p) => [p[0], p[1]]);
    const seen = new Set(g39.map(([r, c]) => keyOf(r, c)));
    const g39x4 = [...g39, ...X4.filter(([r, c]) => !seen.has(keyOf(r, c))).map((p) => [p[0], p[1]])];
    const maxT3 = Math.max(1, Math.floor(num(b3['attack@max_target'], 4)));
    const maxWalk3 = Math.max(0, Math.floor(num(b3['attack@max_walk_target'], maxT3)));
    // S3's running range: the original 3-9 with the eight tiles around her; once she has moved, the eight around her and
    // the 3-9 of her deployment tile (extra range keys) — a per-unit object Battle._refreshRange reads
    /** @type {{ rangeGrid: ReadonlyArray<ReadonlyArray<number>>, maxTargets: number }} */
    const s3Targeting = { rangeGrid: g39x4, maxTargets: maxT3 };
    // S3's per-activation state: her deployment tile / direction, the marker
    /** @type {Aglna2St | null} */
    let st = null;
    // the flight under way — out to a flyer's tile (S3) or back home (after it): { r, c, speed, home, next }
    /** @type {Aglna2Flight | null} */
    let flight = null;
    // the range tiles S3's edge line shows (the `rangeKeys` array last sent and its keys) — null outside S3
    /** @type {{ keys: ReadonlyArray<number>, set: Set<number> } | null} */
    let edge = null;

    /** The cells of S3's edge line now (edgeCells), remembered as shown. @param {Unit} unit */
    function edgeOut(unit) {
      const keys = unit.rangeKeys ?? [];
      edge = { keys, set: new Set(keys) };
      return edgeCells(unit);
    }
    /**
     * S3's edge line follows every change of her attack range (the client's RangeLineEffectHandler redraws on
     * OnCharacterAttackRangeUpdate): between a take-off and a landing, which carry the cells themselves, a change of her
     * range tiles (a range buff coming or going) sends 'field' { id, cells }. A reference check first: the engine replaces
     * the array on every rebuild.
     * @param {Battle} battle @param {Unit} unit
     */
    function syncEdge(battle, unit) {
      const keys = unit.rangeKeys ?? [];
      if (!edge || edge.keys === keys) return;
      const was = edge.set;
      if (keys.length === was.size && keys.every((k) => was.has(k))) { edge.keys = keys; return; }
      battle.fx('field', { x: unit.x, y: unit.y, id: unit.id, cells: edgeOut(unit) });
    }

    /** The original 3-9 of her deployment tile (S3 "原技能范围"), grown by her permanent rangeExtend. @param {Unit} unit */
    const keys39 = (unit) => absoluteRangeKeys(g39, /** @type {Aglna2St} */ (st).r0, /** @type {Aglna2St} */ (st).c0, /** @type {Aglna2St} */ (st).dir0, unit.s.baseRangeExtend || 0);
    /** @param {Unit} unit */
    const atHome = (unit) => !!st && unit.tileR === st.r0 && unit.tileC === st.c0;
    /** May she (blocking nothing) block flyer `e` once there: unblocked, no 无法被阻挡 state, room for its weight. @param {Unit} unit @param {Unit} e */
    const blockable = (unit, e) => !e.blockedBy && !e.s.flags.unblockable && !e.s.flags.levitate && !e.s.flags.fear && !e.s.flags.attract
      && (e.blockWeight ?? 1) <= unit.s.blockCnt;
    /** A tile her S3 may take: on the field, not impassable, no start / end tile, not hers, empty or her marker's. @param {Battle} battle @param {Unit} unit @param {number} r @param {number} c */
    function tileOk(battle, unit, r, c) {
      if (!battle.grid.inRect(r, c) || (r === unit.tileR && c === unit.tileC)) return false;
      const tile = battle.grid.tile(r, c);
      if (tile.pass === 'NONE' || tile.special) return false;
      if (battle.downOn(r, c)) return false;
      const occ = battle.unitAt(r, c);
      return !occ || !occ.alive || (!!st && occ === st.marker);
    }
    /** The flyer (and its tile) her S3 should fly to now, or null. @param {Battle} battle @param {Unit} unit */
    function moveTarget(battle, unit) {
      const cands = battle.enemiesInKeys(keys39(unit), unit, ANY).filter((e) => e.isFlying && blockable(unit, e));
      sortEnemyTargets(battle, unit, cands, null);
      for (const e of cands) {
        const r = Math.round(e.y), c = Math.round(e.x);
        if (tileOk(battle, unit, r, c)) return { e, r, c };
      }
      return null;
    }
    /** @param {Battle} battle @param {Unit} unit */
    function placeMarker(battle, unit) {
      if (!st || (st.marker && st.marker.alive)) return;
      st.marker = battle.spawnToken(unit, MARKER, st.r0, st.c0, { kit: markerKit() });
      // its look is its effect alone (render/fxgame.js 'summon' → token_aglna2_agairp_01; spawnToken itself announces nothing)
      if (st.marker) battle.fx('summon', { x: st.marker.x, y: st.marker.y, id: st.marker.id, token: MARKER });
    }
    /** @param {Battle} battle */
    function dropMarker(battle) {
      const m = st && st.marker;
      // a death: the sound table has an ON_UNIT_DEAD bank of the marker's own (a_bat_arngmkdpr), which only a death plays
      if (m && m.alive) battle.retreat(m, { reason: 'expired', permanent: true, dying: true });
      if (st) st.marker = null;
    }
    /** Her S3 range for where she stands: the 3-9 ∪ x-4 at home; away, the x-4 here + the anchored 3-9 (extra keys). @param {Battle} battle @param {Unit} unit */
    function anchorRange(battle, unit) {
      if (!st || atHome(unit)) {
        s3Targeting.rangeGrid = g39x4;
        battle.setExtraRange(unit, null);
      } else {
        s3Targeting.rangeGrid = X4;
        battle.setExtraRange(unit, keys39(unit), { show: true });   // (the detail card shows it too)
      }
    }
    /** A 【移动】 of S3 onto (r, c) where her flight ended (no drop-in: she lands there); the marker follows the 备注. @param {Battle} battle @param {Unit} unit @param {number} r @param {number} c */
    function moveTo(battle, unit, r, c) {
      const home = r === /** @type {Aglna2St} */ (st).r0 && c === /** @type {Aglna2St} */ (st).c0;
      if (home) dropMarker(battle);
      if (!battle.moveRedeploy(unit, r, c, { inPlace: true })) return false;
      if (!home) placeMarker(battle, unit);
      anchorRange(battle, unit);
      return true;
    }
    /** Her body takes off along the flight (the client carries her on projectile_chr_aglna2_s3_fly: `_faceToMoveDirection`). @param {Battle} battle @param {Unit} unit @param {number} r @param {number} c @param {boolean} home */
    function fly(battle, unit, r, c, home) {
      battle.releaseBlocked(unit);
      if (!unit.findBuff(MOVE_KEY)) battle.addBuff(unit, { key: MOVE_KEY, flags: FLIGHT_FLAGS, tags: ['skill'] });
      const was = !!flight;
      flight = { r, c, speed: home ? RETURN_SPEED : MOVE_SPEED, home, next: battle.time + MOVE_CHECK, vx: c - unit.x, vy: r - unit.y };
      // the render's official flight effects (S3Move's aglna2_skill_03_fly_trail_01, [move_eff_l / _r]) while it lasts
      // (`signal`: the way home opens on Skill_3_Restart_Begin — CN client, [ASSUMED] the Comback flight's start clip)
      if (!was) battle.fx('aglnaFlight', { x: unit.x, y: unit.y, id: unit.id, on: 1, tx: c, ty: r, ...(home ? { signal: 'comeback' } : null),
        k: home ? 'aglna2:restart' : 'aglna2:s3fly' }); // the flight's BORN; home: Skill_3_Restart_Begin [추정·CN: the same projectile]
    }
    /** @param {Battle} battle @param {Unit} unit */
    function stopFlight(battle, unit) {
      flight = null;
      battle.removeBuff(unit, MOVE_KEY);
      // (S3 still on: her range where she landed — the edge line follows it, edgeCells)
      const cells = skillOn(unit, S3) && unit.alive && unit.deployed ? edgeOut(unit) : null;
      battle.fx('aglnaFlight', { x: unit.x, y: unit.y, id: unit.id, on: 0, dir: unit.dir, ...(cells ? { cells } : null) });
    }
    /** The deployment direction after a move (备注 "改变部署方向为与最近一次移动方向接近一致，不影响攻击范围"). @param {Aglna2Flight} f */
    const travelDir = (f) => (Math.abs(f.vy) > Math.abs(f.vx) ? (f.vy > 0 ? 'UP' : 'DOWN') : (f.vx < 0 ? 'LEFT' : 'RIGHT'));
    /** Back onto her tile without a 【移动】 (a flight that found nowhere to land, a knock-out, a withdrawal). @param {Unit} unit */
    function snapBack(unit) { unit.x = unit.tileC; unit.y = unit.tileR; }
    /** The flight reached (flight.r, flight.c). @param {Battle} battle @param {Unit} unit */
    function arrive(battle, unit) {
      const f = /** @type {Aglna2Flight} */ (flight);
      if (f.home) {
        if (f.r !== unit.tileR || f.c !== unit.tileC) {
          dropMarker(battle);
          const dir0 = unit.dir;
          unit.dir = st ? st.dir0 : dir0;   // home in her deployment direction (the skill's located dir)
          if (!battle.moveRedeploy(unit, f.r, f.c, { inPlace: true })) { unit.dir = dir0; snapBack(unit); }
        }
        stopFlight(battle, unit);
        st = null;
        // home after S3 (not cast again on the way): its landing clip (S3_Landing)
        if (!skillOn(unit, S3)) landClip(battle, unit, 'duration');
        return;
      }
      if (f.r === unit.tileR && f.c === unit.tileC) { stopFlight(battle, unit); return; }   // turned back to her own tile
      if (tileOk(battle, unit, f.r, f.c)) {
        const dir0 = unit.dir;
        unit.dir = f.r === /** @type {Aglna2St} */ (st).r0 && f.c === /** @type {Aglna2St} */ (st).c0 ? /** @type {Aglna2St} */ (st).dir0 : travelDir(f);
        if (!moveTo(battle, unit, f.r, f.c)) { unit.dir = dir0; snapBack(unit); }
        stopFlight(battle, unit);
        return;
      }
      // the tile was taken meanwhile: the next flyer's, else back to her own (备注 "若已不存在满足条件的目标格，会转而选择当前
      // 实际所在位置为目标")
      const now = moveTarget(battle, unit);
      if (now) { f.r = now.r; f.c = now.c; } else { f.r = unit.tileR; f.c = unit.tileC; }
    }
    /** One tick of the flight: the tile re-selected every MOVE_CHECK s (out only), her body moved toward it. @param {Battle} battle @param {Unit} unit */
    function stepFlight(battle, unit) {
      const f = flight;
      if (!f) return;
      if (!unit.alive || !unit.deployed) { flight = null; return; }
      if (!f.home && battle.time + 1e-9 >= f.next) {
        f.next += MOVE_CHECK;
        // no tile left that meets the move's conditions: back to the tile she stands on (备注)
        const now = moveTarget(battle, unit);
        if (now) { f.r = now.r; f.c = now.c; } else { f.r = unit.tileR; f.c = unit.tileC; }
      }
      const dx = f.c - unit.x, dy = f.r - unit.y, d = hypot(dx, dy), step = f.speed * TICK;
      if (d > 1e-9) { f.vx = dx; f.vy = dy; }
      if (d > step + 1e-9) { unit.x += dx / d * step; unit.y += dy / d * step; return; }
      unit.x = f.c; unit.y = f.r;
      arrive(battle, unit);
    }

    return {
      // `deployK`: her Born clip (AudioWhenPlayAnimation aglna2_born) beside the deploy sound
      trait: { deployK: 'aglna2:born', blockFly: false },   // the profession's permanent air block: only while airborne here
      skills: {
        [S1]: {
          kind: 'duration', activateOnDeploy: true, spCost: 0, spType: 'none', trigger: 'NEVER',
          mods: { atkPct: num(b1.atk) }, flags: LIFTOFF,
          // the take-off plays Skill_1_Begin, whose AudioWhenPlayAnimation is aglna2_born [추정·CN: at the cast — the S1 mode turns
          // Born into it]
          startK: 'aglna2:born',
          targeting: { rangeGrid: r1?.rangeGrid ?? null, maxTargets: Math.max(1, Math.floor(num(b1['attack@max_target'], 1))) },
          onStart({ battle, unit, reason }) {
            takeOff(battle, unit);
            // S1_TakeOff is her mode from the deployment (skchr_aglna2_1 `_defaultModeIndex` 5): the born state plays her own
            // Born clip (the mode keeps it, `_excludeAnimKeys` Born) and the mode's attack, the take-off clip, runs after it;
            // airborne from the start (aglna2_tr: FLY in every mode but Default)
            const wait = reason === 'deploy' ? battle.flags.bornTime : Math.max(0, (unit.bornUntil ?? -Infinity) - battle.time);
            holdTakeOff(battle, unit, FLY_CLIP, { wait });   // S1_TakeOff: Skill_1_Begin (Start_2)
          },
          onEnd({ battle, unit, reason }) { landClip(battle, unit, reason); },
        },
        [S2]: {
          kind: 'duration',
          mods: { atkPct: num(b2.atk), batPct: batMod(b2.base_attack_time, chess) }, flags: LIFTOFF,
          targeting: { rangeGrid: r2?.rangeGrid ?? null, maxTargets: Math.max(1, Math.floor(num(b2['attack@max_target'], 1))) },
          attack: { dmgType: 'arts' },
          onStart({ battle, unit }) {
            takeOff(battle, unit);
            const chant = num(b2.chant_duration);
            if (chant > 0) battle.addBuff(unit, { key: CHANT_KEY, duration: chant, flags: { disarm: true, invulnerable: true }, tags: ['skill'] });
            glide(battle, unit, glideSpeed, num(b2.buff_duration_levitate), num(b2.buff_duration_ground_bound), chant);
          },
          onEnd({ battle, unit, reason }) { battle.removeBuff(unit, CHANT_KEY); landClip(battle, unit, reason); },
        },
        [S3]: {
          kind: 'ammo',
          ammo: Math.max(1, Math.floor(num(b3['attack@trigger_time'], 1))),
          mods: { atkPct: num(b3.atk) }, flags: LIFTOFF,
          targeting: s3Targeting,
          attack: { atkScale: num(b3['attack@atk_scale'], 1) },
          onStart({ battle, unit, skill }) {
            takeOff(battle, unit, edgeOut(unit));   // (the skill's range is on: _applyMods came first)
            holdTakeOff(battle, unit, FLY_CLIP);   // S3_TakeOff: Skill_3_Begin
            // (a return flight still under way: she is put down where it was going at once)
            if (flight) { unit.x = flight.c; unit.y = flight.r; if (flight.home) arrive(battle, unit); else { stopFlight(battle, unit); snapBack(unit); } }
            st = { r0: unit.tileR, c0: unit.tileC, dir0: unit.dir, act: skill.activations, marker: null };
            s3Targeting.rangeGrid = g39x4;
          },
          onEnd({ battle, unit, reason }) {
            edge = null;
            s3Targeting.rangeGrid = g39x4;
            battle.setExtraRange(unit, null);
            // back to her deployment tile (备注 "技能结束时若位于初始位置则降落；否则执行一次以初始位置为目标的返回移动"): a flight
            // home (the client's Comback movement, 2 tiles/s) and a 【移动】 there; the marker leaves as she lands, her landing clip after it (arrive)
            const away = !!st && (!atHome(unit) || !!flight);
            if (reason !== 'death' && away && unit.alive && unit.deployed) {
              land(battle, unit);
              fly(battle, unit, /** @type {Aglna2St} */ (st).r0, /** @type {Aglna2St} */ (st).c0, true);
              return;
            }
            if (flight) { stopFlight(battle, unit); snapBack(unit); }
            dropMarker(battle);
            st = null;
            landClip(battle, unit, reason);
          },
        },
      },
      talents: [
        { install(battle, unit) { // 飘浮大地之上: the arts addition on every output of hers; 失重 in her range while airborne
          battle.removeBuff(unit, 'trait:skywalker');   // (the profession's permanent blockFly)
          const hi = num(t0.atk_scale_hi), lo = num(t0.atk_scale_lo), mass = num(t0.mass_level, 3);
          // aglna2_t_1[self] (official client): FilterDamageModifer drops attack type ADDITION (附加伤害: a bond's, an item's,
          // this talent's own — 'addition' / 'item') and IS_CONTINUOUS ('dot'), and its own damage is AdvancedApplyDamage
          // attackType ADDITION, so no other ON_OUTPUT rider (奥术, 卡西米尔, 叙拉古, 伊比利亚骨刺刀 …) answers it. Both
          // halves keep a rider and this talent from re-triggering each other (docs/rules/diy.md 「안젤리나 더 멜로우 위시」)
          /** @param {Unit | null | undefined} target @param {DmgRec | null | undefined} dmg */
          const extra = (target, dmg) => {
            if (!up(unit) || !target || target.side !== 'enemy' || !target.alive || !hasHp(target) || !dmg) return;
            if (dmg.type === 'element' || dmg.type === 'elemental') return;
            if (dmg.tags && (dmg.tags.includes('addition') || dmg.tags.includes('item') || dmg.tags.includes('dot'))) return;
            const s = target.weight <= mass ? hi : lo;
            if (s > 0) battle.dealDamage(unit, target, { amount: unit.s.atk * s, type: 'arts', tags: ['talent', TAG_EXTRA, 'addition'] });
          };
          // ON_OUTPUT_MODIFIER runs before the target's cancel (Entity.ApplyModifier): a dodged, blocked or 限伤 hit deals it
          // too; on a 无敌 / 沉睡 target its own damage is cancelled as well, with nothing after it
          onDamagedOrVoid(battle, unit, (ctx) => { if (ctx.source === unit && ctx.type !== 'element') extra(ctx.target, ctx.dmg); }, { invulnerable: false });
          // 失重 (同名效果不可叠加) on every selectable enemy of her range while she is airborne
          const myKey = `aglna2:weightless:${unit.id}`;
          battle.on('tick', () => {
            const on = up(unit) && !!unit.s.flags.liftoff;
            const inRange = on ? new Set(battle.enemiesInKeys(unit.rangeKeys, unit, ANY)) : null;
            for (const e of battle.enemies) {
              const mine = /** @type {BuffRec | null} */ (e.findBuff(myKey));
              const want = on && e.alive && /** @type {Set<Unit>} */ (inRange).has(e) && !/** @type {BuffRec[]} */ (e.buffs).some((b) => b.status === 'weightless' && b.key !== myKey);
              if (want && !mine) battle.addBuff(e, { key: myKey, status: 'weightless', visible: true, mods: { massFlat: -1 }, source: unit });
              else if (!want && mine) battle.removeBuff(e, mine);
            }
          }, { owner: unit });
        } },
        { install(battle, unit) { // 天穹间的舞步: airborne allied operators ATK +atk, and 生命回复速度 while they block
          const atk = num(t1.atk), regen = num(t1.hp_recovery_per_sec_by_max_hp_ratio);
          if (!(atk > 0) && !(regen > 0)) return;
          installAura(battle, unit, {
            key: 'talent:aglna2:dance', value: atk, interval: DANCE_IV,
            select: (a) => a.kind === 'op' && !!a.s.flags.liftoff,
            mods: (a) => (regen > 0 && a.blocking.length > 0 ? { atkPct: atk, hpRegenRatio: regen } : { atkPct: atk }),
          });
        } },
      ],
      install(battle, unit) {
        const sid = unit.skill?.id;
        // the 吟唱 (S2) and the flight (S3) refuse every control status (一减状态抵抗率×0)
        battle.on('beforeStatus', (ctx) => {
          if (ctx.target !== unit || !RESIST_STATUSES.has(ctx.status) || (ctx.source && ctx.source.side === 'ally')) return;
          if (unit.findBuff(CHANT_KEY) || unit.findBuff(MOVE_KEY)) ctx.cancel = true;
        }, { owner: unit });
        if (sid !== S3) return;
        const dr = num(b3.damage_resistance), slow = -num(b3.move_speed);
        const aspdB = num(b3['aglna2_s_3[blocked].attack_speed']), aspdU = num(b3['aglna2_s_3[unblocked].attack_speed']);
        if (aspdB) toggleBuff(battle, unit, 'skill:aglna2:blocked', () => skillOn(unit, S3) && unit.blocking.length > 0, { aspd: aspdB });
        if (aspdU) toggleBuff(battle, unit, 'skill:aglna2:unblocked', () => skillOn(unit, S3) && unit.blocking.length === 0, { aspd: aspdU });
        // 对空庇护: physical / arts damage from an air unit ×(1 − damage_resistance)
        if (dr > 0) {
          battle.on('hit', (ctx) => {
            const s = ctx.source, d = ctx.dmg;
            if (ctx.target !== unit || !skillOn(unit, S3) || !s || !s.isFlying || !d || (d.type !== 'phys' && d.type !== 'arts')) return;
            if (d.tags && d.tags.includes('dot')) return;
            d.mul = (d.mul ?? 1) * (1 - dr);
          }, { owner: unit });
        }
        // at most attack@max_walk_target ground targets, flyers up to attack@max_target
        battle.on('beforeAttack', (ctx) => {
          if (ctx.attacker !== unit || !skillOn(unit, S3)) return;
          const prof = ctx.profile || unit.profile;
          const cands = battle.enemiesInKeys(unit.rangeKeys, unit, prof);
          for (const e of battle.blockedTargets(unit, prof)) if (!cands.includes(e)) cands.push(e);
          if (!cands.length) return;
          sortEnemyTargets(battle, unit, cands, prof.priority);
          let g = 0;
          const out = [];
          for (const e of cands) {
            if (out.length >= maxT3) break;
            if (!e.isFlying) { if (g >= maxWalk3) continue; g++; }
            out.push(e);
          }
          if (out.length) ctx.targets = out;
        }, { owner: unit });
        battle.on('tick', () => {
          if (!skillOn(unit, S3) || !up(unit)) return;
          if (!flight) syncEdge(battle, unit);   // (in flight the line stays as it was: see docs/rules/fx.md)
          // the flyers of her range move ×(1 − move_speed), selectable or not
          if (slow > 0) {
            const keys = unit.rangeKeySet;
            for (const e of battle.enemies) {
              if (!e.alive || e.hidden || !e.isFlying || !keys || !bodyInRange(e, keys)) continue;
              battle.applyStrongest(e, 'aglna2:airSlow', { duration: MOVE_CHECK * 2, value: slow, mods: (v) => ({ moveMul: 1 - v }), source: unit });
            }
          }
        }, { owner: unit });
        // the move (every MOVE_CHECK s): fly to a blockable flyer of the original 3-9 while she blocks nothing — her body
        // flies there (projectile_chr_aglna2_s3_fly carries her), following the flyer's tile, and lands on it
        battle.every(MOVE_CHECK, () => {
          if (!st || !skillOn(unit, S3) || !up(unit) || flight || !unit.canAct || unit.blocking.length) return;
          if (unit.swing || unit.atkCd > (1 - MOVE_ATTACK_PROGRESS) * unit.s.interval + 1e-9) return;   // her attack first
          if (/** @type {number} */ (unit.skillStateUntil) > battle.time + 1e-9) return;   // (the take-off mode S3_TakeOff first: the move is the S3 mode's)
          // just landed by a 【移动】 (a new unit): its own first tick comes first and searches for the flyer under her (Battle
          // ._blockSearchDue: the ticker restarts at 0) — the move is her new skill's, which ticks after that search (lifecycle.js
          // _tickAlly: the search, then BasicSkill.Tick). Before it she still blocks nothing and would fly on to another
          // flyer's tile, again and again (issue #34) [ASSUMED·CN: the tick order of the CN-only MoveLikeRespawnByProjectileBehaviour]
          if (unit.blockSearchTick === 0) return;
          const tgt = moveTarget(battle, unit);
          if (tgt) fly(battle, unit, tgt.r, tgt.c, false);
        }, { owner: unit });
        battle.on('tick', () => stepFlight(battle, unit), { owner: unit });
        // knocked out / withdrawn: the flight stops, the marker leaves and the anchored range is dropped (S3's onEnd runs
        // before the removal finishes; this covers a removal with no skill end)
        battle.on('death', (ctx) => {
          if (ctx.unit !== unit) return;
          if (flight) { stopFlight(battle, unit); snapBack(unit); }
          dropMarker(battle);
          st = null;
          edge = null;
          battle.setExtraRange(unit, null);
        }, { owner: unit });
      },
    };
  },
};
