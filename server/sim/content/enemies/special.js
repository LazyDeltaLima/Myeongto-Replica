// server/sim/content/enemies/special.js — SPECIAL 特异 kits (prisoners, 穿刺手, 暴虐兵长, 镜卫, chimeras, 圣杯, the act-2 specials
// …) and their part of KITS (split from content/enemies.js).

import { ALLY_COLLIDER_RADIUS, TICK } from '../../constants.js';
import { canTargetAlly, areaSelectable, trigFirst } from '../../targeting.js';
import { colliderInCircle } from '../../body.js';
import { periodicDamage, hitFx } from '../../damage.js';
import {
  stOf, T, elem, hurt, shoot, targetsNear, allTargets, areaAllies, areaAlliesInTiles, byPriority,
  stayRoute, spawnChildren, expose, auraBuff, watchDeaths, onTerrain, mode, setForm, atCastEvent, castLength, castClip, atMultiHits, NO_TARGET,
  attachPulses,
} from './helpers.js';
import { lifeTurns } from '../../projectiles.js';
import {
  BUFF_OF, runWhenHit, taunt, maxTargets, ep, spSkill, spSkillHit, blockerOnly, reachTargets, lowHpBuff, deathBoom, setFloat, float,
  reborn, frontGuard, faceMove, unbalanced, skill, kitEp, kitPrisoner, kitStun3, talentShotSpot, boomLife,
} from './archetypes.js';
import { hypot, roundHalfEven } from '../../detmath.js';
import { enemyShot, shotSpeed, enemyCastStand, enemyAttackFrom, enemyEnds } from '../../ai.js';
/** @import { Battle } from '../../Battle.js' */
/** @import { Unit } from '../../units.js' */
/** @import { AttackProfile } from '../../ai.js' */
/** @import { AbState, AbSkill, AbList, AbFn, AbKit, EnemyAbility, EnemyKit } from '../enemies.js' */
/** @import { BuffTick } from './helpers.js' */
/** @import { BuffRec } from '../bonds/shared.js' */

// ---------------------------------------------------------------------------------------------------------------
// constants (numbers that exist nowhere in the data)

/** 孽罪奇美拉 污染模式 aura (PRTS 天赋 "自身半径1.2范围内的所有单位…每0.5秒受到50真实持续伤害（同类效果取最高）"): radius,
 *  damage period (s). */
const CHIMERA_AURA_RADIUS = 1.2, CHIMERA_AURA_EVERY = 0.5;
/** “帝国的甲胄” (prefab enemy_10027_vtsk, projectile_enemy_vtsk_s): the barrage projectile's `_interval`. */
const VTSK_BARRAGE_EVERY = 0.5333;

/** 萨卡兹枯朽前锋 / 辟路前锋 / “灵幛”: the period of their mode checks (공식 클라에서 확인 2026-11-20 — each mode's talent buff
 *  enemy_lrsldr / enemy_lrnazg[switchMode][toOrig] / [toDefault], `triggerInterval` 0.5, the first one a period after its
 *  mode attaches). */
const ORIGINIUM_CHECK = 0.5;
const CHIMERA_KEYS = new Set(['enemy_1425_lrcmra', 'enemy_1425_lrcmra_2']);

/** 自行炮 Cannon (PRTS 高准度伦蒂尼姆城防自行炮 技能 "以攻击范围内生命上限最高的我方单位为中心，生成9格的炮击区域，6s内每0.5s对炮击
 *  区域中生命比例最高的我方单位进行攻击…(最多进行10次攻击)"; 공식 클라에서 확인 — projectile_enemy_stmgun_s: SelectorHitBehaviour
 *  `_interval` 0.5 / `_waitFirstPeriod`, `_maxHitNum` 10, life 6 s): shot interval (s), shot cap; and the delay of each shot's
 *  damage — the hit puts the ability's active buff enemy_stmgun_s[damage] on the ally it picked, whose one trigger
 *  (`triggerInterval` 0.2, `waitFirstTriggerInterval`) deals it. */
const CANNON_EVERY = 0.5, CANNON_SHOTS = 10, CANNON_DAMAGE_DELAY = 0.2;

const CANNON_IMMUNE = Object.freeze(['stun', 'freeze', 'cold', 'levitate', 'sleep']);

/** Radius of 骸骨拷打者's "周围" death sensing when its talent has no Attack.range_radius [ASSUMED]. */
const TORTURER_RADIUS = 1;

/** Barrel zone radius of 咸鳞汁推荐者 [ASSUMED]. */
const BARREL_RADIUS = 1.5;
/** 水遁忍者's spin effect: s into the spin (its Talents/RotateEffect `timer_threshold` 0.5 at `timer_addition` 0.1 per 0.1 s). */
const SPIN_FX_AFTER = 0.5;

/** 伊利昂的木驮兽 / “越长尘” passengers (client prefabs `Talents/bus` / `Talents/Bus`, a DurbusAbility): the boarding circle
 *  (its Selector's CircleRange CircleCollider2D, radius in tiles — both prefabs 0.5) and the 驮兽's drop-off scatter
 *  (`_randomOffsetBound`, ± per axis). The stacked −20 % per passenger reaches 0 at 5; the engine's 移动速度 floor
 *  (constants.js MOVE_SPEED_MIN) keeps it at 0.1. */
const BUS_RADIUS = 0.5, BUS_DROP_SCATTER = 0.2;

// ---------------------------------------------------------------------------------------------------------------
// kits

/** 萨卡兹枯朽前锋 / 辟路前锋: arts attacks in the prefab's mode Originium (its Combat `_damageType` MAGICAL, Default's PHYSICAL;
 *  공식 클라에서 확인 2026-11-20 — until then by the tile under it as each hit landed).
 * @returns {EnemyAbility} */
function infectionArts() {
  return { hitOut(c, b, e) { if (c.dmg.isAttack && e.mode === 'Originium') c.dmg.type = 'arts'; }, ...originiumMode() };
}

/**
 * Whether unit `u` counts as on 源石 for these modes and selectors (공식 클라에서 확인 2026-11-20: they check for any of the
 * buffs `buff_originum[tile]` — a 源石污染区 tile — `enemy_lrcmra[originum][mark]` and `enemy_bigstorm[mark]`, the last not in
 * this mode): an infection tile, or the aura of a 孽罪 / 渎罪奇美拉 in its mode Originium (its `OrigAura`, an AuraAbility of
 * radius CHIMERA_AURA_RADIUS on ground units of both sides, hands out that mark — an operator there holds `ab:originium`).
 * @param {Battle} b @param {Unit} u
 */
function onOriginium(b, u) {
  if (onTerrain(b, u, 'infection')) return true;
  if (u.side === 'ally') return !!u.findBuff('ab:originium');
  if (u.isFlying) return false;
  for (const o of b.enemiesInRadius(u.x, u.y, CHIMERA_AURA_RADIUS, true)) if (o !== u && CHIMERA_KEYS.has(o.defId) && o.mode === 'Originium') return true;
  return false;
}

/**
 * 萨卡兹枯朽前锋 / 辟路前锋 / “灵幛”: the prefab's mode Originium while it is on 源石 (onOriginium), the first one off it: each
 * mode's talent buff (enemy_lrsldr / enemy_lrnazg[switchMode][toOrig] in Default, [toDefault] in Originium) checks every
 * ORIGINIUM_CHECK s from the moment its mode attached and switches with a state-machine restart (ai.js enemyMode). Until
 * 2026-11-20 every 0.25 s [추정].
 * @returns {EnemyAbility}
 */
function originiumMode() {
  return {
    spawn(b, e, a) { a.next = b.time + ORIGINIUM_CHECK; },
    tick(b, e, /** @type {EnemyAbility & { next?: number | null }} */ a) {
      if (a.next == null || b.time + 1e-9 < a.next) return;
      a.next += ORIGINIUM_CHECK;
      mode(b, e, onOriginium(b, e) ? 'Originium' : null);
    },
  };
}

/** @type {AbKit} */
function kitChimera(ab) {
  const dmg = T(ab, 'OrigAura.damage') ?? 0, spr = T(ab, 'OrigAura.sp_recover_ratio') ?? 0;
  const activate = (/** @type {Battle} */ b, /** @type {Unit} */ e, /** @type {EnemyAbility} */ a) => {
    if (a.on || !onTerrain(b, e, 'infection')) return;
    a.on = true;
    e.mem.ab.atkType = 'arts';
    mode(b, e, 'Originium');   // enemy_lrcmra[switchMode] SwitchMode 1: its attack Attack_2
    setForm(b, e, 'Originium');   // Skills/triggerAnim's Skill, then the *_2 clips (render/units.js FORMS)
    b.fx('telegraph', { x: e.x, y: e.y, r: CHIMERA_AURA_RADIUS, kind: 'chimera', id: e.id });
  };
  return [{
    hitOut(c, b, e, a) { if (c.dmg.isAttack && !a.on) { activate(b, e, a); if (a.on) c.dmg.type = 'arts'; } },
    iv: 0.25,
    tick(b, e, /** @type {EnemyAbility & { acc?: number }} */ a) {
      activate(b, e, a);
      if (!a.on) return;
      a.acc = (a.acc ?? 0) + 0.25;
      const pulse = a.acc >= CHIMERA_AURA_EVERY - 1e-9;
      if (pulse) a.acc -= CHIMERA_AURA_EVERY;
      // its OrigAura's TargetValidator: ground units only (`targetMotion` 1) — never the 炎佑 dragon (until 2026-11-20 it was)
      for (const u of b.alliesInRadius(e.x, e.y, CHIMERA_AURA_RADIUS)) {
        if (u.isFlying) continue;
        auraBuff(b, u, 'ab:originium', 0.25, { spRecoveryMul: Math.max(0, 1 + spr) }, null, true);
        // PRTS "持续视为受到源石污染区影响…每0.5秒受到50真实持续伤害": a damage instance (受击回复, the 重装 trigger), not a
        // 流失 — 无来源 like the 源石污染区 terrain it stands for [ASSUMED], the chimera keeps the credit; "同类效果取最高": one
        // tick per unit per period however many chimeras reach it (`mem.chimeraAt`; every chimera's is 50). A terrain
        // effect, not an area selection: 隐匿 allies inside are reached too ("所有单位" [ASSUMED], DESIGN §22.12)
        if (!pulse || !(dmg > 0) || b.time - (u.mem.chimeraAt ?? -Infinity) < CHIMERA_AURA_EVERY - 1e-6) continue;
        u.mem.chimeraAt = b.time;
        b.dealDamage(e, u, { ...periodicDamage(dmg), tags: ['dot', 'pollution'] });
      }
    },
  }];
}

/** @type {EnemyKit} */
function kitNazg(ab, e) {
  const r = (e.def.raw && e.def.raw.stats && e.def.raw.stats.rawRangeRadius) || e.base.rangeRadius || 1.3;
  return [{
    before(c, b, e2) {
      const l = targetsNear(b, e2, r);
      // mode Originium: its selector Selector_p2 also takes, anywhere on the field, the ground units on 源石 (onOriginium)
      if (e2.mode === 'Originium') for (const u of b.allies()) if (!l.includes(u) && onOriginium(b, u) && canTargetAlly(e2, u, true)) l.push(u);
      if (l.length) c.targets = byPriority(e2, l);
    },
  }, originiumMode()];
}

/** 吉兆飞鳞 【失温坠落】: the stun when a freeze ends (PRTS "冻结结束时，获得0.05秒晕眩"). */
const PARROT_CHILL_STUN = 0.05;

/**
 * 吉兆飞鳞 (PRTS): 近地悬浮 (失衡免疫), no normal attack; 受晕眩/无法行动/沉睡/缚地影响后进入晕眩模式 — the float is off, it
 * cannot be blocked and is stunned `Stun.duration` (8) s — and floats again once none of those effects holds it
 * (初始模式); 冻结 grounds it only when the freeze ends (【失温坠落】: 0.05 s stun). 首次受到伤害后 its speed is ×
 * `M0SpeedUp.move_speed` for `M0SpeedUp.duration` s ("最终提升至300%"; never in 晕眩模式, dropped when its mode
 * changes). 搬运模式 (carrying a 寻险水手) needs a level checkpoint (`ThrowEnemy.checkpoint` 0 = never) — not in this mode.
 * @type {AbKit}
 */
function kitParrot(ab) {
  const down = T(ab, 'Stun.duration') ?? 0;
  return [float(), {
    taken(c, b, e, a) {
      if (a.ran || a.down) return;
      a.ran = true;
      // parrot_m0_t[speed_up]'s ON_TAKE_DAMAGE buff parrot_m0_t[speed_up_core] (overrideEffectKey enemy_parrot_move_1): its effect
      // while it lasts (`fxTag`, render/fxstatus.js)
      b.addBuff(e, { key: 'ab:parrotRun', duration: T(ab, 'M0SpeedUp.duration') ?? 0, mods: { moveMul: T(ab, 'M0SpeedUp.move_speed') ?? 1 },
        visible: true, fxTag: 'buff:parrot_m0_t[speed_up_core]' });
      // its ON_BUFF_START ModifyAnimatorHookerReplacePair Move → Move_2_A on its mode, cleared as it ends: render/units.js FORMS
      setForm(b, e, 'Run');
    },
    status(c, b, e, a) {
      if (c.status === 'freeze') { a.chill = true; return; }
      if (a.down || !(c.status === 'stun' || c.status === 'sleep' || c.status === 'groundbind')) return;
      a.down = true;
      setFloat(b, e, false);
      b.removeBuff(e, 'ab:parrotRun');
      // parrot_a[fly] ON_BUFF_DISABLE SwitchMode 2 (no restart): no attack ability there, and no `_combat` — not blockable
      // while it lasts (battle/blocking.js enemyHasCombat; its mode holds no BLOCK_FREE buff, 공식 클라에서 확인)
      mode(b, e, 'Stun', false);
      if (down > 0) b.applyStatus(e, 'stun', { duration: down, source: null });
      // the model's mode Stun (its hooker: Die → Stun_Die; Idle / Move / Default excluded, so the Stun clip goes on): render/units.js FORMS
      e.form = 'Stun';
      // `buff` / `on`: the moment of parrot_fly's ON_BUFF_DISABLE (its CreateEffect enemy_parrot_land: render/fxgame.js ebuffSwitch)
      b.fx('phase', { x: e.x, y: e.y, id: e.id, kind: 'grounded', form: 'Stun', buff: 'parrot_fly', on: false });
    },
    tick(b, e, a) {
      if (a.chill && !e.s.flags.freeze) { a.chill = false; b.applyStatus(e, 'stun', { duration: PARROT_CHILL_STUN, source: null }); }
      if (e.form === 'Run' && !e.hasBuff('ab:parrotRun')) setForm(b, e, null);   // the run over: Move back to Move_A
      // "离开上述异常效果影响后进入初始模式": s.flags.stun also holds while asleep / frozen (units.js), so a sleep that
      // outlasts the mode stun keeps it down; so does a 缚地 (flag `groundbind`)
      if (a.down && !e.s.flags.stun && !e.s.flags.groundbind) {
        a.down = false;
        b.removeBuff(e, 'ab:parrotRun');
        setFloat(b, e, true);
        mode(b, e, null);   // parrot_a[fly] ON_BUFF_ENABLE SwitchMode 0
        e.form = null;
        // ON_BUFF_ENABLE's: enemy_parrot_takeoff (only after a landing: parrot_a[takeoff_effect] marks the first one, at its birth)
        b.fx('phase', { x: e.x, y: e.y, id: e.id, kind: 'float', form: null, buff: 'parrot_fly', on: true });
      }
    },
  }];
}

/**
 * 萨卡兹穿刺手 (PRTS 天赋; the battle prefab's Rush / FirstAttack abilities — templates dlancer_t_listener[a] / [b] / [c],
 * dlancer_t[trigger], dlancer_t_atk): every RUSH_LISTEN (0.1) s — 晕眩 (STUNNED) or 束缚 (UNMOVABLE) ends the acceleration
 * and its speed layers with it; not blocked and not accelerating starts it. While it accelerates, every
 * `rush.dlancer_t[trigger].interval` (0.5) s — the first one 0.5 s after the start — one more layer of move speed
 * +`move_speed` (50 %, MULTIPLIER, the layers add up), at most `trig_cnt` (25) tries — blocked or not, frozen, asleep or
 * slowed or not (only the two flags stop it). Every normal attack carries dlancer_t_atk: while it accelerates, the hit
 * adds 当前移动速度 × `firstattack.atk_scale` (600) physical damage — a second instance, melee, no 受击回复 (ignoreForSp) —
 * and ends the acceleration, so once blocked only its first hit has it. Until 0.2.0 it kept accelerating through a stun
 * and kept the speed after it, and the first hit after a block multiplied the attack instead (×(1 + 6 × layers / 25)),
 * a stun in between included (community report of 2026-10-06, item 36).
 */
const RUSH_LISTEN = 0.1;

/**
 * The rush of 萨卡兹穿刺手 (talent keys `rush.dlancer_t[trigger].*` / `firstattack.atk_scale`, physical) — and of 赏金猎人“骑士”
 * (enemy_1413_mmstck, 规程's 悬赏·特异 card; official prefab battle/enm_pfb_16: templates enemy_mmstck_t_listener[a] / [b],
 * enemy_mmstck_t[trigger], enemy_mmstck_t_atk — the same nodes, its listener [a] checking 晕眩 and 束缚 together
 * (CheckAbnormalFlags) where 穿刺手 has one listener each, its speed layers ended with the trigger
 * (`_finishDerivedBuffIfParentFinish`, as here for both), and its bonus hit MAGICAL: `Rush.enemy_mmstck_t[trigger].*`,
 * `FirstAttack.atk_scale` 550, arts). Its RopeTriggerAbility answers a stage rope no 规程 stage has.
 * @typedef {EnemyAbility & { on: boolean, n: number, tries: number, acc: number }} RushAb
 * `fxTag`: the client key of its speed layers' buff when they carry an effect (Entity.AddBuffEffect: one per name, held
 * until the last layer goes) — 穿刺手's dlancer_t[core] → dlancer_buff_01_start from the first layer on (2026-12-07; until
 * then not drawn: the status was not shown); the 骑士's enemy_mmstck_t[core] has none.
 * @param {AbState} ab @param {{ prefix?: string, scaleKey?: string, type?: string, fxTag?: string }} [opts] @returns {AbList}
 */
function kitRush(ab, { prefix = 'rush.dlancer_t[trigger]', scaleKey = 'firstattack.atk_scale', type = 'phys', fxTag = '' } = {}) {
  const ms = T(ab, `${prefix}.move_speed`) ?? 0, iv = T(ab, `${prefix}.interval`) ?? 0.5;
  const max = T(ab, `${prefix}.trig_cnt`) ?? 0, scale = T(ab, scaleKey) ?? 0;
  // 晕眩 / 束缚 only (the client's STUNNED / UNMOVABLE flags: not 冻结, 沉睡 or 浮空, which hold flags.stun here too)
  const held = (/** @type {Unit} */ e) => /** @type {BuffRec[]} */ (e.buffs).some((x) => x.status === 'stun' || x.status === 'bind');
  const stop = (/** @type {Battle} */ b, /** @type {Unit} */ e, /** @type {EnemyAbility} */ a) => { a.on = false; a.n = 0; b.removeBuff(e, 'ab:rush'); };
  return [{
    iv: RUSH_LISTEN,
    // the listeners first look at once (waitFirstTriggerInterval 0): a walker spawned unblocked starts at t = 0
    spawn(b, e, a) { a.on = !e.blockedBy && !held(e); a.n = 0; a.tries = 0; a.acc = 0; },
    tick(b, e, /** @type {RushAb} */ a, dt) {
      if (held(e)) { if (a.on) stop(b, e, a); return; }
      if (!a.on) {
        if (!e.blockedBy) { a.on = true; a.tries = 0; a.acc = 0; }
        return;
      }
      if (a.tries >= max || !(iv > 0)) return;
      a.acc += dt;
      let grew = false;
      while (a.acc >= iv - 1e-9 && a.tries < max) { a.acc -= iv; a.tries++; a.n++; grew = true; }
      if (grew) b.addBuff(e, { key: 'ab:rush', mods: { moveMul: 1 + ms * a.n }, persist: true, ...(fxTag ? { visible: true, fxTag } : {}) });
    },
    struck(c, b, e, a) {
      if (!a.on) return;
      const t = c.target;
      const amount = e.s.moveSpeed * scale;
      stop(b, e, a);
      if (t && t.alive && amount > 0) b.dealDamage(e, t, { amount, type, isSkill: true, noSp: true, expect: 'own' /* DamageViaAttr */, tags: ['enemyAbility', 'rush'] });
    },
  }];
}

/**
 * 萨卡兹悖谬暴虐兵长: blocked only by a blocker with ≥ 3 free block (its prefab's `_blockVolume`, data `blockVolume`); its first hit also strikes the units around its target
 * (PRTS 技能0 暴击 "对目标和周围4格的我方单位造成攻击力150%的物理普通伤害（无视无法选择，无视迷彩）※此技能仅能触发一次"):
 * the splash ignores 无法选择, so it reaches an airborne 起飞 ally too (`ignoreSelect`).
 * @type {AbKit}
 */
function kitFirstAoe(ab) {
  const scale = T(ab, 'AOEAttack.atk_scale') ?? 0;
  return [{
    struck(c, b, e, a) {
      if (a.done) return;
      a.done = true;
      b.fx('explode', { x: c.target.x, y: c.target.y, r: 1, kind: 'aoeAttack' });
      for (const u of b.alliesInRadius(c.target.x, c.target.y, 1)) {
        if (u !== c.target) hurt(b, e, u, e.s.atk * scale, 'phys', { ignoreSelect: true, tags: ['aoeAttack'] });
      }
    },
  }];
}

/** @type {AbKit} */
function kitDefDecay(ab) {
  const max = T(ab, 'def_reduce.max_stack_cnt') ?? 0, def = T(ab, 'def_reduce.def') ?? 0, res = T(ab, 'def_reduce.magic_resistance') ?? 0;
  return [{
    taken(c, b, e) {
      if (!(max > 0)) return;
      b.addBuff(e, { key: 'ab:defDecay', refresh: 'stack', stacks: 1, maxStacks: max, persist: true, mods: { defFlat: def / max, resFlat: res / max } });
    },
  }];
}

/** @type {AbKit} */
function kitExposeOnHit(ab) {
  const dur = T(ab, 'Expose.weak[limit]') ?? 0, scale = T(ab, 'Expose.damage_scale') ?? 1;
  return [{ sil: true, taken(c, b) { const s = c.source; if (s && s.side === 'ally' && s.alive && s.kind !== 'device') expose(b, s, dur, scale); } }];
}

/**
 * 伊利昂的木驮兽 (handbook "可以装载最多5名乘客，每名乘客使移动速度下降一定比例"), the client's DurbusAbility on the prefab's
 * `Talents/bus` (docs/rules/sim.md 「나무 버든비스트 승객」):
 * - every tick it is not stunned / frozen / levitated / asleep (`OnTick` → `_SearchPassengers`) and carries fewer than
 *   `bus.max_cnt`, its Selector picks one enemy (`max_target` absent: `_maxNum` 1) and the TargetValidator then takes it
 *   or nobody (공식 클라에서 확인 2026-12-08). Selector: a CircleRange — a 2D physics overlap, so an enemy counts while its
 *   collider (body.js colliderInCircle: its 0.1 circle) touches the 0.5 circle —, same side, not itself, no `machine`,
 *   not untargetable, ground only, `_postFilter` 4 HATRED_DES (targeting.js trigFirst: the highest taunt, then the
 *   nearest its exit); TargetValidator: NORMAL / ELITE only — no leader —, ground only. A passenger leaves the field
 *   (`SetDisappeared`: hidden, it does not move or act) and the 驮兽 takes one stack of `bus.move_speed` (buff
 *   enemy_mntrjn_add → enemy_mntrjn_move[stack], MOVE_SPEED MULTIPLIER: the stacks add up, 1 + n × −0.2, floored at
 *   the attribute minimum).
 * - when it leaves the field (`OnDetached` → `ReleaseAllPassengers`: knocked out, leaked, any removal) every passenger
 *   gets off at its position ± `_randomOffsetBound` and walks on along the 驮兽's own route from where it was
 *   (`_useHostRoute`: the host's route and cursor index); a leaked 驮兽 drops them at the exit, where they leak in turn.
 *   Getting off takes one stack back (enemy_mntrjn_reduce); a passenger lost on board keeps its stack, as in the client.
 * Neither boarding nor getting off has an effect of its own (`_effectWhenAddPassenger` / `_effectOnPassengerWhenRelease`
 * are empty). The cart's spine skin (default → half at `bus.half_cnt` → full at max) is the model form (below).
 *
 * “越长尘” (`enemy_1302_ymtro_2`, `camel` false; PRTS 天赋&能力 as upstream 18cb28fe reads it): the same boarding, up to
 * `Bus.max_cnt` (4, its talent blackboard), no slow and no model form, but its Selector has no `_postFilter` (ALL: the
 * physics query's first — nearest first here [추정·엔진: the order Unity's overlap query returns]) and takes fliers
 * too (`_targetMotion` 3), which its ground-only validator then refuses, boarding nobody that tick; each passenger gets off on the centre of the
 * carrier's tile (rounded half to even, as body.js) and walks on along its OWN remaining route from where it boarded
 * [ASSUMED, upstream: PRTS names no route replacement for this one]. Its block weight 4 is its prefab's (data `blockVolume`). Its bus's
 * `_passengerEffects` (enemy_ymtro_buff_01 … _04) show on it the n-th while it carries n, none with none
 * (`DurbusAbility._UpdatePassengerEffect` / `_FinishPassengerEffect`): every change of the count is the fx 'passengers'
 * { id, n } (render/fxgame.js epaxFx; docs/rules/fx.md 「규정 대포 「염괴포」」 승객 표시).
 * @typedef {EnemyAbility & { pax: Unit[], stacks: number, shown: number }} BusAb
 * @param {AbState} ab @param {{ camel?: boolean }} [opts] @returns {AbList}
 */
function kitBus(ab, { camel = true } = {}) {
  const max = (camel ? T(ab, 'bus.max_cnt') : T(ab, 'Bus.max_cnt')) ?? 0;
  const per = camel ? (T(ab, 'bus.move_speed') ?? 0) : 0, half = T(ab, 'bus.half_cnt') ?? Infinity;
  const slow = (/** @type {Battle} */ b, /** @type {Unit} */ e, /** @type {BusAb} */ a) => {
    if (!camel) return;
    if (a.stacks <= 0) b.removeBuff(e, 'ab:bus');
    else b.addBuff(e, { key: 'ab:bus', persist: true, mods: { moveMul: Math.min(1, Math.max(0, 1 + a.stacks * per)) } });
    // enemy_mntrjn_mark: the Spine skin by the stack count — default, Half (half_cnt), Full (max_cnt) — as the model form
    // 'half' / 'full' (render/units.js SKIN_FORMS); a silent 'phase' fx (render/fx/kinds.js SILENT_PHASES)
    const form = max > 0 && a.stacks >= max ? 'full' : a.stacks >= half ? 'half' : null;
    if ((e.form ?? null) === form) return;
    e.form = form;
    b.fx('phase', { x: e.x, y: e.y, id: e.id, kind: 'passengers', form });
  };
  // its Selector (AdvancedSelectorWithTagAndBuffKey on a CircleRange): one enemy, `_postFilter` 4 the 驮兽's, 0 “越长尘”'s
  const select = (/** @type {Unit} */ e, /** @type {Unit} */ o) => {
    if (o === e || !o.alive || o.hidden || o.s.flags.untargetable || (camel && o.motion === 'FLY')) return false;
    if (o.def && Array.isArray(o.def.tags) && o.def.tags.includes('machine')) return false;
    return colliderInCircle(o, e.x, e.y, BUS_RADIUS);
  };
  // its TargetValidator (AdvancedEnemyValidator: `_enemyLevelMask` 3 NORMAL / ELITE, `_motionMask` 1 ground)
  const valid = (/** @type {Unit} */ o) => o.motion !== 'FLY' && !o.isBoss && !(o.def && o.def.rank === 'BOSS');
  // “越长尘”: its passenger mark follows the count (a passenger lost on board too: `_SearchPassengers` drops it first)
  const mark = (/** @type {Battle} */ b, /** @type {Unit} */ e, /** @type {BusAb} */ a) => {
    if (camel || a.shown === a.pax.length) return;
    a.shown = a.pax.length;
    b.fx('passengers', { x: e.x, y: e.y, id: e.id, n: a.shown });
  };
  /** @type {EnemyAbility} */
  const bus = {
    spawn(b, e, a) { a.pax = []; a.stacks = 0; a.shown = 0; },
    tick(b, e, /** @type {BusAb} */ a) {
      a.pax = a.pax.filter((/** @type {Unit} */ p) => p.alive);
      mark(b, e, a);
      if (e.hidden || e.s.flags.stun || a.pax.length >= max) return;
      const near = b.enemiesInRadius(e.x, e.y, BUS_RADIUS + 0.5).filter((o) => select(e, o));
      if (!camel) near.sort((p, q) => hypot(p.x - e.x, p.y - e.y) - hypot(q.x - e.x, q.y - e.y) || p.spawnSeq - q.spawnSeq);
      const o = trigFirst(b, e, near, camel ? 4 : 0);
      let n = 0;
      if (o && valid(o)) {
        b._cutAttackStand(o);
        b._setHidden(o, true, { fx: false });
        o.pauseUntil = Infinity;   // carried: it neither walks its route nor waits out its legs
        o.mem.busOf = e;
        a.pax.push(o);
        a.stacks++;
        n++;
      }
      if (n) { slow(b, e, a); mark(b, e, a); }
      // enemy_mntrjn_add's PlayAudio for each passenger taken on (audio; “越长尘”'s bus has none)
      if (n && camel) b.fx('kitHit', { x: e.x, y: e.y, id: e.id, k: 'mntrjn:add', n });
    },
    death(c, b, e, a0) {
      const a = /** @type {BusAb} */ (a0);
      for (const p of a.pax) {
        if (!p.alive) continue;
        if (camel) {
          p.x = e.x + b.rng.range(-BUS_DROP_SCATTER, BUS_DROP_SCATTER);
          p.y = e.y + b.rng.range(-BUS_DROP_SCATTER, BUS_DROP_SCATTER);
        } else {
          p.x = roundHalfEven(e.x);
          p.y = roundHalfEven(e.y);
        }
        b._clampPos(p);
        // the camel's route from its cursor (`_useHostRoute`); “越长尘”: the passenger's own route from where it boarded
        const R = camel ? e.route : p.route;
        if (R) p.route = { legs: R.legs.slice(), legIdx: R.legIdx, pts: null, ptIdx: 0, suffix: null, version: -1, waitLeft: R.waitLeft };
        p.pauseUntil = -Infinity;
        p.mem.busOf = null;
        b._setHidden(p, false, { fx: false });
        a.stacks--;
      }
      a.pax = [];
      slow(b, e, a);
      mark(b, e, a);
    },
  };
  return [bus];
}

/**
 * 自制投石机 (PRTS 天赋, upstream 31a172e2; 공식 클라에서 확인: its Attack / Combat ability's child Normal is a MultiRangedAttack,
 * `_selectTargetTiming` 0). A stone is a physical attack on every ally within 1.5 of where it lands: projectile_enemy_mnctpt's
 * CircleRange (radius 3, `_scaleble`) × the blackboard `projectile_range` 0.5. The attack throws `times` stones `hit_interval`
 * × the swing's scale apart, the engine's multi-spell attack (ai.js laterEnemySpells through the profile's `ownSpell`), each
 * its own damage instance — DEF, shields and 「每次受到攻击」 effects (坚守 thorns) see them separately. A stun, 麻痹 or its death
 * ends the stones still to throw; one in the air lands (no `_stopWhenSourceInvalid`). The attack does not end when the target
 * is lost: `_allowNoTarget` with `_emitToInputRootTileWhenTargetIsInvalid` throws at the tile it stood on as the swing started.
 */
const CATAPULT_CIRCLE = 3;
const CATAPULT_STONE = 'catapult:stone';

/**
 * A stone lands at (x, y): the fx 'explode' `reach` (its projectile's reach effect and REACH sound come once per stone, whomever
 * it hits — Projectile.OnProjectileReached), then its damage, which sounds nothing of its own (its HIT has no bank).
 * @param {Battle} b @param {Unit} e @param {Unit | null} t the ally it was thrown at @param {number} x @param {number} y @param {number} r */
function catapultStone(b, e, t, x, y, r) {
  const hit = t && t.alive && canTargetAlly(e, t, true) ? t : null;
  b.fx('explode', { x, y, r, kind: 'mnctpt', id: e.id, tgt: t && t.alive ? t.id : null, reach: 1 });
  if (hit) b.dealDamage(e, hit, { amount: e.s.atk, type: 'phys', isAttack: true, tags: [CATAPULT_STONE], k: [] });
  for (const u of areaAllies(b, e, x, y, r)) {
    if (u !== hit) b.dealDamage(e, u, { amount: e.s.atk, type: 'phys', isAttack: true, isSplash: true, tags: [CATAPULT_STONE], k: [] });
  }
}

/**
 * Stone `i` of an attack is thrown at `t` — none: at the tile of `at` — and flies its official shot (data `proj`, PARACURVE;
 * every stone flies: maintainer decision 2026-10-17). The attack's 'atk' event draws the first, an fx 'enemyShot' the others
 * (`_onlyTrigAudioSignalForFirstOne`: only the first sounds as it leaves) and every one thrown at a tile (`tx`, `ty`; no 'atk' then).
 * @param {Battle} b @param {Unit} e @param {Unit | null} t @param {{ x: number, y: number }} at @param {number} i @param {number} r
 */
function catapultThrow(b, e, t, at, i, r) {
  const shot = enemyShot(e), from = enemyAttackFrom(e);
  if (t) {
    shoot(b, e, t, shot, (_, c) => catapultStone(b, e, t, c?.x ?? t.x, c?.y ?? t.y, r), { hitDead: true, from, drawn: i === 0, burst: true });
    return;
  }
  const to = { x: roundHalfEven(at.x), y: roundHalfEven(at.y) }, ends = enemyEnds(from, e, e), speed = shotSpeed(shot);
  if (shot && speed > 0) {
    const flight = hypot(to.x - e.x - (ends?.from[0] ?? 0), to.y - e.y - (ends?.from[1] ?? 0)) / speed;
    b.fx('enemyShot', { x: e.x, y: e.y, id: e.id, tgt: null, key: shot.key, move: shot.move, speed, t: Math.round(flight * 1000) / 1000, tx: to.x, ty: to.y, burst: 1, spell: i });
  }
  b.addProjectile({ from: e, to, speed, visual: 'enemy', source: e,
    fixed: shot?.adjust === 0, noWipe: shot?.elim === 0, ends, onHit: (c) => catapultStone(b, e, null, c.x, c.y, r) });
}

/** The death blasts' projectiles (EN client battle/prefabs/[uc]projectiles): CircleCollider2D radius (their `_lifeTime` and
 *  their point: the data's talentProj.Boom — deathBoom `proj`). */
const BSLIME_BOOM = { r: 1.25 }, SNSLIME_BOOM = { r: 1.65 };
/** 冰爆源石虫 / ·α: knocked out, `boom.atk_scale` physical within projectile_snslime's radius + `boom.freeze` s cold, as the
 *  projectile's life ends (deathBoom; until 2026-11-14 at once, within its attack range 1.75). */
const kitIceSlime = (/** @type {AbState} */ ab) => [deathBoom({ scale: T(ab, 'boom.atk_scale') ?? 0, r: SNSLIME_BOOM.r, proj: 'Boom', status: { key: 'cold', dur: T(ab, 'boom.freeze') ?? 0 }, ability: 'boom' })];

/** 雪怪小队 / 雪怪小队破冰者: its attack on a 冻结 target × `atkup.atk_scale` (template e2c_frozen_atkscale: ON_CALCULATE_DAMAGE,
 *  CheckAbnormalFlag FROZEN on the target, AtkScaleUp). */
/** @type {AbKit} */
const kitFrozenAtk = (ab) => [{ hitOut(c) { if (c.dmg.isAttack && c.target.s.flags.freeze) c.dmg.amount *= T(ab, 'atkup.atk_scale') ?? 1; } }];

/**
 * “帝国的甲胄” 回忆里的誓死 (`Skills/Appear`; docs/rules/sim.md 「“帝国的甲胄”」, 공식 클라에서 확인): cast once (`_maxTriggerTime` 1), in
 * place of its first attack whether blocked or not, on the ally of the highest HP (trigger: GlobalRange), on itself when
 * there is none (the GroupTrigger's SelfSelector). Its AbilityParallelGroup casts three abilities together:
 * - `projectile`: projectile_enemy_vtsk_s, AttachToTarget set where its target stands as it leaves and never moved (neither
 *   `_keepUpdate` nor `_followTarget`), working `_delayToStart` later; then each `_interval` (the first one waited out) one
 *   hit on the ally of the highest HP in the 3×3 (`x-4`), `times` hits at most, until its life ends. It is the
 *   projectile's own: neither a cut cast nor the enemy's death stops it (no `_stopWhenSourceInvalid`);
 * - `effect`: the marker buff (the view's, from the 'telegraph');
 * - `attack`: the Skill_1 clip, an empty shot at its attack event and one each `_triggerDelta` × the clip's scale after,
 *   blackboard `times` in all ('atk' vtskShot: the shot's cast effect and sound) while it casts (skillCast, atMultiHits;
 *   until 2026-12-13 16 ticks apart whatever the scale).
 * @param {AbSkill | undefined} s @returns {EnemyAbility | null}
 */
function vtskAppear(s) {
  if (!s) return null;
  const times = s.bb.times ?? 0, life = s.proj?.life ?? 0;   // (the record's projectile_enemy_vtsk_s: 5.85, 0.8)
  return skill(s, (b, e) => {
    const lock = allTargets(b, e).sort((p, q) => q.hp - p.hp)[0] ?? e;
    const r = lock.tileR, c = lock.tileC;
    b.fx('telegraph', { x: lock.x, y: lock.y, r: 1, tiles: 'box', dur: life, kind: 'barrage', id: e.id });
    let hits = 0;
    attachPulses(b, e, { x: lock.x, y: lock.y }, s.proj, { every: VTSK_BARRAGE_EVERY, wait: true }, () => {
      const t = areaAlliesInTiles(b, e, r, c, 'box', 1).sort((p, q) => q.hp - p.hp)[0];
      if (!t) return;
      hits++;
      b.fx('explode', { x: t.x, y: t.y, r: 0.5, kind: 'barrage', caster: e.id });
      hurt(b, e, t, e.alive ? e.s.atk : e.base.atk, 'phys');   // (its buffs gone with it: Entity.OnFinish clears them)
      return hits >= times;   // `_stopAfterMaxHit`
    });
    const clip = castClip(e, s.cast, s.bb);
    if (clip) {
      e.skillAnimUntil = b.time + clip.len;   // Skill_1 plays once over the whole cast, not castSkill's 0.5 s
      atMultiHits(b, e, s, () => b._ev(['atk', e.id, lock.id, 'vtskShot']));
    }
    return { faceTo: lock };
  }, { cond: (b, e, a) => !a.casts });
}

/**
 * “帝国的甲胄” 回忆里的怒守 (`Skills/MultiCombat`, 공식 클라에서 확인): a MultiMeleeAttack of the COMBAT family, cast in place of a
 * blocked attack on its blocker (Enemy.CombatWrapper) — `times` hits of 100 % ATK on that unit from the Skill_2 clip's attack
 * event, `_triggerDelta` × the clip's scale apart (atMultiHits; until 2026-12-13 0.1 s whatever the scale); its input target is never picked again (no `_refreshInputTargetOnCheckSpell`), so a blocker
 * gone leaves the rest unstruck, and a cut cast ends them.
 * @param {AbSkill | undefined} s @returns {EnemyAbility | null}
 */
function vtskTriple(s) {
  if (!s) return null;
  /** @type {Unit | null} */
  let on = null;
  return skill(s, (b, e) => { on = e.blockedBy; return { faceTo: on }; }, {
    cond: (b, e) => !!e.blockedBy,
    atStrike: (b, e) => {
      const t = on;
      const strike = () => { if (!t || !t.alive || !t.deployed) return NO_TARGET; hurt(b, e, t, e.s.atk, 'phys'); };
      atMultiHits(b, e, s, strike, { atFirst: true });
    },
  });
}

// ---------------------------------------------------------------------------------------------------------------
// this family's part of KITS (content/enemies.js spreads the parts in this order)

/** projectile_lrboom's CircleCollider2D radius (its death blast: ground units only, `_ignoreCamouflage`). */
const LRBOOM_RADIUS = 1.3;
/** enemy_10196_ubba(_2) Talents/Talent1: the AuraAbility's CircleCollider2D radius. */
const UBBA_AURA_RADIUS = 1.7;
/** How often the 搏命享受者 aura is refreshed on the enemies around it (the aura's own tick is the engine's). */
const UBBA_AURA_EVERY = 0.2;

/**
 * 搏命享受者 (enemy_10196_ubba_2, 规程's leader waves h07_08 / h08_04) and 搏命养家者 (enemy_10196_ubba, its 悬赏·精英 card and
 * the same waves; official prefabs battle/enm_pfb_30, the same tree): Talents/Talent1, an AuraAbility (radius 1.7, its
 * validator the owner's side, all motions) — the enemies there take physical and arts damage × (1 −
 * `Talent1.damage_resistance`) (enemy_ubba_damage_resistance: DamageScale `_isOneMinus`, `disableOverride` — one buff per
 * giver, so two multiply). The giver is among them: the aura's `_selfOption` is DEFAULT, and only EXCLUDE leaves the
 * owner out (`AuraAbility.DealTargetTouched`; INCLUDE adds it at attach) — the aura has a body of its own (a kinematic
 * Rigidbody2D on Talent1), so its trigger meets the owner's collider like any other enemy's (공식 클라에서 확인). Until
 * this the aura skipped its giver. Its 警戒 mode (Modes/Warning: faster, chasing the unit that set it off) starts from
 * units holding ubtower_warning_mask[target], which only the main story's watchtower gives: no 规程 stage has one, so it
 * never starts here.
 * @type {AbKit}
 */
function kitUbba(ab) {
  const m = 1 - (T(ab, 'Talent1.damage_resistance') ?? 0);
  return [{
    iv: UBBA_AURA_EVERY,
    tick(b, e) {
      const key = `ab:ubba:${e.id}`;
      for (const o of b.enemiesInRadius(e.x, e.y, UBBA_AURA_RADIUS)) auraBuff(b, o, key, UBBA_AURA_EVERY, { physTakenMul: m, artsTakenMul: m });
    },
  }];
}

/** 萨卡兹哨兵's Talent/Warn (dscout_t, template enemy_hp_listener): its `triggerInterval`, the first trigger at once. */
const DSCOUT_WATCH_EVERY = 0.2;

/**
 * 萨卡兹哨兵 (enemy_1073_dscout, a 临界 来袭 card's enemy; official prefab battle/enm_pfb_5): it never attacks (both modes'
 * Combat is an EmptyAnimatedAbility). Its mode Undeadable holds dscout_t — UNDEADABLE (its HP stays at 1) and, each
 * DSCOUT_WATCH_EVERY, a look at its HP: below `warn.hp_ratio` the buff goes and it switches to the mode Normal (`_restartFSM`).
 * There Awake is attached (no other mode has it, so its `initCooldown` runs from the switch) and is cast once (`_maxTriggerTime`
 * 1) at its attack slot, blocked or not: at the clip's start (`_waitForAttackEvent` 0) every enemy on the field, itself too
 * (AdvancedSelector over a GlobalRange, its side, every motion, `_limitTargetNum` off), gets dscout_t[buff] for good — ATK and
 * DEF × (1 + `atk` / `def`) (MULTIPLIER), `disableOverride`: one per 哨兵, they add up. An enemy that comes later gets none.
 * (The buff also wakes a unit that waits asleep, enemy_slumber: this mode has none.)
 * @type {AbKit}
 */
function kitSentinel(ab) {
  const s = ab.sk.Awake, ratio = T(ab, 'warn.hp_ratio') ?? 0;
  const mods = { atkPct: s?.bb.atk ?? 0, defPct: s?.bb.def ?? 0 };
  const awake = skill(s, (b, e) => {
    for (const o of b.aliveEnemies()) b.addBuff(o, { key: `ab:dscout:${e.id}`, persist: true, visible: true, mods, source: e, fxTag: 'buff:dscout_t[buff]' });
  }, { cond: (_b, _e, a) => !a.casts, atStrike: true });
  return [{
    iv: DSCOUT_WATCH_EVERY,
    spawn(b, e) { b.addBuff(e, { key: 'ab:dscoutUndead', persist: true, flags: { undying: true } }); },
    tick(b, e) {
      if (e.mode === 'Normal' || !(e.hp < e.s.maxHp * ratio)) return;
      b.removeBuff(e, 'ab:dscoutUndead');
      mode(b, e, 'Normal');
      setForm(b, e, 'Normal');   // the view: its hooker's Move / Idle → Skill_Move / Skill_Idle (render/units.js FORMS)
    },
  }, awake && { ...awake, pause: (_b, e) => e.mode !== 'Normal' }];
}

/**
 * 游击队传令兵 (enemy_1080_sotidp, a 临界 来袭 card's enemy; official prefab battle/enm_pfb_5): Talents/Strength, a
 * GlobalAuraAbility on its own side, every motion — every enemy on the field as it comes, itself too (`_selfOption` DEFAULT),
 * and each one born after it (공식 클라에서 확인: DoAttach deals every unit, then listens to ON_UNIT_BORN) has ATK × (1 +
 * `strength.atk`) (MULTIPLIER) and DEF + `strength.def` (ADDITION), one buff per 传令兵 (`disableOverride`), until it leaves
 * the field (`_removeBuffWhenAbilityDetached`). Its talent is a SilenceableTalent, but it is immune to 沉默.
 * @type {AbKit}
 */
function kitHerald(ab) {
  const mods = { atkPct: T(ab, 'strength.atk') ?? 0, defFlat: T(ab, 'strength.def') ?? 0 };
  return [{
    spawn(b, e) {
      const st = /** @type {{ heralds?: Map<Unit, (o: Unit) => void> }} */ (stOf(b));
      if (!st.heralds) {
        const heralds = st.heralds = new Map();
        // (after content/enemies.js onSpawn, which attaches the newcomer's own kit)
        b.on('enemySpawn', ({ enemy }) => { for (const give of heralds.values()) give(enemy); }, { priority: 90 });
      }
      const key = `ab:sotidp:${e.id}`;
      const give = (/** @type {Unit} */ o) => { if (o.alive && !o.findBuff(key)) b.addBuff(o, { key, persist: true, visible: true, mods, source: e }); };
      st.heralds.set(e, give);
      for (const o of b.aliveEnemies()) give(o);
    },
    death(_c, b, e) {
      /** @type {{ heralds?: Map<Unit, unknown> }} */ (stOf(b)).heralds?.delete(e);
      for (const o of b.enemies) b.removeBuff(o, `ab:sotidp:${e.id}`);
    },
  }];
}

/**
 * 假想敌：丛生 (enemy_9040_accrit, 规程 精锐 type CRITIC, in the leader wave h08_05; official CN prefab battle/enm_pfb_37 and
 * the buff table's accrit[critical-hit]): every damage it deals (ON_OUTPUT_DAMAGE) to a unit without its own
 * accrit[critical-mark] is × `CriticalHit.damage_scale` and marks it for good, and that unit cannot be healed for
 * `CriticalHit.duration` s (accrit[heal-free], HEAL_FREE). Its Skills/Critical (공식 클라에서 확인: a MeleeAttack playing
 * Attack_B with an EnemySkill of the COMBAT family, cooldown 0, its own trigger — the unit it blocks (BlockedSelector) without
 * this enemy's accrit[critical-mark] (`_buffKeyExcluded`, `_filterBuffSource`)) is cast at the attack slot in place of its
 * blocked attack (Attack_A) on such a unit: its strike at the clip's OnAttack frame, ATK × `_atkScale` 1 physical, an attack
 * (`_attackType` 1). Until 2026-12-13 every swing was the plain Attack_A.
 * @type {AbKit}
 */
function kitCritic(ab) {
  const scale = T(ab, 'CriticalHit.damage_scale') ?? 1, dur = T(ab, 'CriticalHit.duration') ?? 0;
  const marked = new Set();
  const s = ab.sk.Critical;
  /** The unit it blocks when that one has no mark of its own. @param {Unit} e */
  const unmarked = (e) => { const t = e.blockedBy; return t && t.alive && !marked.has(t) ? t : null; };
  /** @type {Unit | null} */
  let on = null;
  return [skill(s, (_b, e) => { on = unmarked(e); return { faceTo: on }; }, {
    cond: (_b, e) => !!unmarked(e),
    atStrike: (b, e) => { if (!on || !on.alive || !on.deployed) return NO_TARGET; spSkillHit(b, e, on, s?.bb.atk_scale ?? 1); },
  }), {
    hitOut(c, b) {
      const t = c.target;
      if (!t || t.side !== 'ally' || marked.has(t)) return;
      marked.add(t);
      c.dmg.mul *= scale;   // accrit[critical-hit] ON_OUTPUT_DAMAGE: DamageScale
      if (dur > 0) b.addBuff(t, { key: 'ab:accritHealFree', duration: dur, refresh: 'replace', visible: true, flags: { noHeal: true, healFree: true } });
    },
  }];
}

/**
 * 无胄盟清扫小队 (enemy_1183_mlasrt): 侵蚀损伤 on its attacks (`EpDamage.attack@ep_damage_ratio` × ATK); PowerAttack (spSkill,
 * spCost 3 — 공식 클라에서 확인: the prefab's Skills/PowerAttack, a RangedAttack playing `Skill` 2 s, its OnAttack at 1.5 s):
 * projectile_enemy_mlasrt_s (the skill's `proj`) at its attack's target, physical ATK × `atk_scale` + `ep_damage_ratio` × ATK
 * 侵蚀 (`_elementDamageType` 2 with the skill's own blackboard); its ReadyEnemySkillEffect enemy_mlasrt_buff_01 shows while the
 * SP is full (`_stopBeforeCast`: gone as the cast starts).
 * @type {AbKit}
 */
function kitSweeper(ab) {
  const s = ab.sk.PowerAttack;
  // its attack's target (no selector of its own): the engine's ranged reach, its attack's target rule (`profile.canTarget`
  // — 「普通攻击与技能不会攻击飞行单位」, the attack's `attackMotion`), in the attack's order
  const pick = (/** @type {Battle} */ b, /** @type {Unit} */ e) => reachTargets(b, e, 1);
  return [ep('erosion', T(ab, 'EpDamage.attack@ep_damage_ratio') ?? 0), ...spSkill(s, pick, (b, e, units) => {
    for (const u of units) {
      shoot(b, e, u, s?.proj ?? null, (t) => {
        if (!t || !t.alive || !e.alive) return;
        spSkillHit(b, e, t, s?.bb.atk_scale ?? 1, true);
        const r = s?.bb.ep_damage_ratio ?? 0;
        if (t.alive && r > 0) elem(b, e, t, 'erosion', e.s.atk * r);
      });
    }
  }, { ready: true })];
}

/**
 * 澪 (enemy_10118_ymgprc): its Combat is a MultiMeleeAttack of two hits (`_additionalTimes` 1 with
 * `_waitAttackEventForAllAttacks`: the second at the clip's next OnAttack) — the engine's (ai.js laterEnemySpells; until
 * 2026-12-13 this kit added a second, non-attack hit at once); 寒晖 PowerAttack (spSkill,
 * spCost 3 — 공식 클라에서 확인: Skills/PowerAttack, the same MultiMeleeAttack playing `Skill` 2.567 s, its OnAttack at 0.7 s)
 * hits its blocker twice, ATK × `atk_scale` each: the first at the clip's first OnAttack, the second at its next one
 * (`_additionalTimes` 1 with `_waitAttackEventForAllAttacks`: skillCast `hits`, 1.2 s × the cast's scale), not when the
 * cast is cut before it. (Until 2026-12-13 both landed at the first frame — the data had only the first.)
 * @type {AbKit}
 */
function kitMio(ab) {
  const s = ab.sk.PowerAttack, scale = (s && s.bb.atk_scale) ?? 1;
  return [...spSkill(s, blockerOnly, (b, e, units) => {
      atMultiHits(b, e, /** @type {AbSkill} */ (s), () => { if (!units.some((u) => u.alive)) return NO_TARGET; for (const u of units) if (u.alive) spSkillHit(b, e, u, scale); }, { atFirst: true });
    })];
}

export const SPECIAL_KITS = /** @type {Readonly<Record<string, EnemyKit>>} */ (Object.freeze({
  // --- SPECIAL 特异 / others
  enemy_1045_hammer: kitStun3,                                       // 粉碎攻坚手 · every 3rd attack stuns
  enemy_1045_hammer_2: kitStun3,                                     // 粉碎攻坚组长 · same
  enemy_1116_liprr: kitPrisoner(),                                   // 普通囚犯 · confined (ASPD −50) → freed after 4 attacks (ATK +50 %)
  enemy_1116_liprr_2: kitPrisoner(),                                 // 老练囚犯 · same
  enemy_1118_lidbox_2: kitPrisoner(),                                // 拳师囚犯 · + DEF penetration when freed
  enemy_1119_vofsd: kitPrisoner(),                                   // 强壮囚犯 · + RES and regen when freed
  enemy_1121_lifbos: kitPrisoner(true),                              // 重犯 · confined DEF up; first liberation frees every prisoner
  enemy_1121_lifbos_2: kitPrisoner(true),                            // 传奇重犯 · same
  enemy_1072_dlancer: (ab) => kitRush(ab, { fxTag: 'buff:dlancer_t[core]' }),                          // 萨卡兹穿刺手 · accelerates while walking; first hit after block ×speed
  enemy_1320_wdrrl_2: kitFirstAoe,                                   // 萨卡兹悖谬暴虐兵长 · block ≥3 only (data); first attack splashes
  enemy_1302_ymtro_2: (ab) => kitBus(ab, { camel: false }),         // “越长尘” · block ≥4 (data); carries up to 4 passengers (no slow)
  enemy_1329_cbshld: kitDefDecay,                                    // 弧光镜卫 · DEF/RES drop with every damage instance
  enemy_1329_cbshld_2: kitDefDecay,                                  // 弧光镜卫长 · same
  enemy_1249_lysdb_2: (ab) => [{ spawn(b, e, a, ab2) { ab2.hitShield = T(ab, 'Shield.max_block_damage_cnt') ?? 0; } }], // 莱茵生命防卫科高级成员 · blocks one phys/arts hit
  enemy_1402_tgshd_2: kitExposeOnHit,                                // 重装侦察兵 · exposes its attackers 5 s
  enemy_1081_sotisd: (ab) => [taunt(T(ab, 'taunt.taunt_level') ?? 0)], // 游击队盾卫 · taunt +1
  enemy_1427_lrnazg: kitNazg,                                        // “灵幛” · attack hits everyone around it (+ on infection tiles)
  enemy_1422_lrsldr: () => [infectionArts()],                        // 萨卡兹枯朽前锋 · arts attacks on 源石污染区 (infection tiles)
  enemy_1422_lrsldr_2: () => [infectionArts()],                      // 萨卡兹枯朽辟路前锋 · same
  // 恶尘源石虫 (规程's leader wave h07_09) · death: phys blast (Boom: projectile_on_killed → projectile_lrboom, radius 1.3, ground
  // only); its 源石污染区 is a switch of the dynamic REED_TILE under it (enemy_lrboom[triggerTile]) and 活性源石风暴 a stage
  // device — no 规程 stage has either
  enemy_1424_lrboom: (ab) => [deathBoom({ scale: T(ab, 'Boom.atk_scale') ?? 0, r: LRBOOM_RADIUS, proj: 'Boom', ability: 'Boom' })],
  enemy_10196_ubba_2: kitUbba,                                       // 搏命享受者 (规程) · damage taken ×0.75 for the enemies around it (itself too)
  enemy_10196_ubba: kitUbba,                                         // 搏命养家者 (规程 悬赏 / leader waves; 临界 来袭 cards) · same
  enemy_1073_dscout: kitSentinel,                                    // 萨卡兹哨兵 (临界 来袭 cards) · first hurt: ATK / DEF up for every enemy on the field
  enemy_1080_sotidp: kitHerald,                                      // 游击队传令兵 (临界 来袭 cards) · ATK / DEF up for every enemy while it is on the field
  enemy_1413_mmstck: (ab) => kitRush(ab, { prefix: 'Rush.enemy_mmstck_t[trigger]', scaleKey: 'FirstAttack.atk_scale', type: 'arts' }), // 赏金猎人“骑士” (规程 悬赏) · as 穿刺手, arts bonus
  enemy_9040_accrit: kitCritic,                                      // 假想敌：丛生 (规程) · first damage on each unit ×2 + 5 s HEAL_FREE
  enemy_1425_lrcmra: kitChimera,                                     // 孽罪奇美拉 · activated on infection: arts attacks + pollution aura
  enemy_1425_lrcmra_2: kitChimera,                                   // 渎罪奇美拉 · same
  enemy_1430_lrrook: (ab) => [{                                      // 愧悔魂灵圣杯 · shares damage taken by nearby ground enemies
    spawn(b, e, a) { a.r = T(ab, 'takeDmg.range_radius') ?? 1.7; a.share = T(ab, 'takeDmg.damage_scale') ?? 0; stOf(b).chalices = (stOf(b).chalices ?? 0) + 1; },
    death(c, b) { stOf(b).chalices = Math.max(0, (stOf(b).chalices ?? 1) - 1); },
  }],
  enemy_1025_reveng: (ab) => [lowHpBuff(0.5, { atkPct: T(ab, 'atkup.atk') ?? 0 }, 'ab:lowhp', BUFF_OF.revenge)],     // 寻仇者 · ATK up below half HP
  enemy_1021_bslime: (ab) => [deathBoom({ scale: T(ab, 'boom.atk_scale') ?? 0, r: BSLIME_BOOM.r, proj: 'Boom', ability: 'boom' })],   // 高能源石虫 · death: phys blast 1 s after
  enemy_1067_snslime: kitIceSlime,                                   // 冰爆源石虫 · death: phys blast + cold
  enemy_1067_snslime_2: kitIceSlime,                                 // 冰爆源石虫·α (规程) · same (EN prefab: the same Boom talent)
  enemy_1069_icebrk_2: kitFrozenAtk,                                 // 雪怪小队破冰者 · ×3 vs frozen
  enemy_1064_snsbr: kitFrozenAtk,                                    // 雪怪小队 (规程) · ×1.5 vs frozen (EN prefab: template e2c_frozen_atkscale)
  enemy_1026_aghost: () => [],                                       // 幽灵组长 · unblockable (data noCombat)
  enemy_1062_rager_2: (ab) => [{ iv: 1, tick(b, e) { const v = T(ab, 'periodic_damage.damage') ?? 0; if (v > 0) b.dealDamage(null, e, periodicDamage(v)); } }], // 狂暴宿主组长 · "自身每秒受到500无来源真实伤害" (damage, not 流失)
  enemy_1183_mlasrt: kitSweeper,                                     // 无胄盟清扫小队 · erosion; PowerAttack (spCost 3): a ×1.5 shot
  enemy_1273_stmgun_2: (ab) => {                                     // 高准度伦蒂尼姆城防自行炮 · locks the highest max-HP unit in range, bombards the highest HP% on its 9 tiles
    // the allies in its range (the engine's ranged reach: radius + the ally collider)
    const inRange = (/** @type {Battle} */ b, /** @type {Unit} */ e) => allTargets(b, e).filter((a) => hypot(a.x - e.x, a.y - e.y) <= (e.base.rangeRadius || 0) + ALLY_COLLIDER_RADIUS + 1e-9);
    const sk = ab.sk.Cannon;
    // the cast (공식 클라에서 확인 — prefab Skills/Cannon, a RangedAttack playing `Skill` as it is, 10 s): its target, the
    // highest max-HP ally in range (its trigger), is taken as it starts; BuffDuringCastingFixed stmgun_s[immunes] (失衡, 晕眩,
    // 冻结, 浮空, 沉睡 immune — PRTS 备注 "技能动画期间") holds for the whole cast, cleared as it finishes for any reason; at
    // the clip's OnAttack (4.033 s, castStrikeAt) it fires projectile_enemy_stmgun_s onto that target (AttachToTarget,
    // reached at once; the target's tile when it is gone, `_emitToInputPosWhenTargetIsInvalid`) — the bombardment. Until
    // 2026-11-20 the shots began as the cast did and the immunity lasted the 5 s of shots.
    let cast = /** @type {{ r: number, c: number, had: Set<string> } | null} */ (null);
    const release = (/** @type {Battle} */ b, /** @type {Unit} */ e) => {
      if (!cast) return;
      e.mem.ab.immune = cast.had;
      b.removeBuff(e, 'ab:cannon');
      cast = null;
    };
    const a = skill(sk, (b, e) => {
      cast = null;
      const lock = inRange(b, e).sort((p, q) => q.s.maxHp - p.s.maxHp)[0];
      if (!lock) return;
      const ab2 = e.mem.ab;
      const c = { r: Math.round(lock.y), c: Math.round(lock.x), had: new Set(ab2.immune || []) };
      cast = c;
      ab2.immune = new Set([...c.had, ...CANNON_IMMUNE]);
      const len = castLength(e, sk.cast, sk.bb);
      b.addBuff(e, { key: 'ab:cannon', duration: len, flags: { noDisplace: true } });
      b.after(len - 1e-9, () => { if (cast === c) release(b, e); }, { owner: e });
      return { faceTo: lock };   // its Cannon turns to that unit (`_faceToTarget`: its trigger's first; castSkill `face`)
    }, {
      cond: (b, e) => inRange(b, e).length > 0,
      atStrike: (b, e) => {
        const c = cast;
        if (!c) return;
        const { r: r0, c: c0 } = c;
        // the zone shows as the projectile reaches (`_effectsWhenReached`) until it stops after its last hit
        b.fx('telegraph', { x: c0, y: r0, r: 1.5, dur: CANNON_SHOTS * lifeTurns(CANNON_EVERY) * TICK, kind: 'cannon' });
        let hits = 0;   // (a round that finds nobody is no hit: its life, 6 s, allows one round more)
        attachPulses(b, e, { x: c0, y: r0 }, sk.proj, { every: CANNON_EVERY, wait: true, source: true }, () => {
          // each shot picks inside the 9-tile zone (ConstBoxRange x-4, 格子判定): an area selection — a 迷彩 ally may be shot,
          // an unblocking 隐匿 one not (areaSelectable; it used to skip 迷彩 like a normal attack)
          const t = b.allies().filter((u) => areaSelectable(e, u) && Math.abs(Math.round(u.y) - r0) <= 1 && Math.abs(Math.round(u.x) - c0) <= 1)
            .sort((p, q) => q.hpRatio - p.hpRatio)[0];
          if (!t) return;
          b.fx('explode', { x: t.x, y: t.y, r: 0.5, kind: 'cannon' });
          // the hit itself deals nothing (the attack's `_atkScale` 0 merged with atk_scale); its buff deals the arts damage
          b.after(CANNON_DAMAGE_DELAY, () => hurt(b, e, t, e.s.atk * (sk.bb.atk_scale ?? 0), 'arts'), { owner: e });
          return ++hits >= CANNON_SHOTS;   // `_stopAfterMaxHit`
        });
      },
    });
    if (a) a.onCut = release;
    return [a];
  },
  // 萨卡兹骸骨拷打者 · heals + ATK stack when a unit within Attack.range_radius is knocked out; leaves 2 血珀 on death — they
  // stay where it fell and bleed out (enemy_1367_dseed)
  enemy_1364_spnaxe_2: (ab) => [{
    death(c, b, e) {
      const key = ab.tS['Summon.enemy_key'], n = T(ab, 'Summon.cnt') ?? 0;
      if (c.reason !== 'killed' || !key || !(n > 0)) return;
      spawnChildren(b, e, key, n, { route: stayRoute(e), mods: null });
    },
  }, {
    spawn(b, e) { watchDeaths(b, e); },
    otherDeath(c, b, e) {
      const u = c.unit;
      if (!u || u === e || c.reason !== 'killed' || hypot(u.x - e.x, u.y - e.y) > (T(ab, 'Attack.range_radius') ?? TORTURER_RADIUS) + 1e-9) return;
      b.heal(e, e, e.s.maxHp * (T(ab, 'Attack.hp_ratio') ?? 0), { self: true });
      b.addBuff(e, { key: 'ab:torture', refresh: 'stack', stacks: 1, maxStacks: T(ab, 'Attack.max_stack_cnt') ?? 1, persist: true, mods: { atkPct: T(ab, 'Attack.atk') ?? 0 } });
    },
    hitOut(c, b, e) { if (c.dmg.isAttack && c.target !== e.blockedBy) c.dmg.amount *= T(ab, 'Attack.attack@ranged_atk_scale') ?? 1; },
  }],
  // 血珀 · no 唤血祭坛 in this mode to pulse it (its handbook line): it loses Passive.hp_ratio of its max HP every 1 s
  // (the enemy table's talent Passive, `hp_ratio` 0.1); a loss, not a kill: no credit, no reward. The same buff
  // (enemy_dseed_hp_loss) holds it where it fell for good, whatever route it was summoned on: UNMOVABLE_PRIVATE +
  // UNBALANCE_IMMUNE. It never counts, whoever left it: it cannot reach a goal, and one still bleeding at the time limit
  // costs no LP [ASSUMED: server-side rule — the client reports only the enemies that reach the exit]
  enemy_1367_dseed: (ab) => [{
    iv: 1,
    spawn(b, e) {
      e.counted = false;
      b.addBuff(e, { key: 'ab:dseedHeld', persist: true, flags: { noMove: true, selfBound: true, noDisplace: true } });
    },
    tick(b, e) {
      const r = T(ab, 'Passive.hp_ratio') ?? 0;
      // (silent: enemy_dseed_hp_loss's DamageViaMaxHpRatio creates no effect; the buff's own enemy_dseed_idle_02 lasts —
      // docs/rules/fx.md 「효과 없는 주기적 유실」)
      if (r > 0) b.loseHp(e, e.s.maxHp * r, { silent: true });
    },
  }],
  enemy_1501_demonk: () => [maxTargets(2)],                          // 萨卡兹百夫长 · attacks 2 targets
  enemy_2001_duckmi: (ab) => [runWhenHit(T(ab, 'run.attack@move_speed') ?? 0)],   // 鸭爵 · unblockable, no attack; runs +400 % once hurt
  enemy_2001_duckmi_2: (ab) => [runWhenHit(T(ab, 'run.attack@move_speed') ?? 0)], // 鸭爵 (鸭爵 strategy) · same, +300 %
  enemy_10159_mntrjn: (ab) => kitBus(ab),                                       // 伊利昂的木驮兽 · unblockable; carries up to 5 passengers, −20 % speed each
  enemy_2009_csaudc: kitEp('neural', 'combat.attack@ep_damage_ratio'), // 骇笑看客 · neural on hit
  enemy_2010_csdcr: (ab) => [ep('neural', T(ab, 'attack.attack@ep_damage_ratio') ?? 0), { // 绯红歌伶 · neural on hit; every 20 hits taken: global enemy ASPD up
    taken(c, b, e, a) {
      const A = /** @type {EnemyAbility & { n?: number }} */ (a);
      A.n = (A.n ?? 0) + 1;
      if (A.n < (T(ab, 'AttackSpeedUp.stack_cnt') ?? Infinity)) return;
      A.n = 0;
      b.fx('telegraph', { x: e.x, y: e.y, r: 99, kind: 'songOfWar', id: e.id });
      for (const o of b.aliveEnemies()) b.addBuff(o, { key: 'ab:songOfWar', duration: T(ab, 'AttackSpeedUp.duration') ?? 0, refresh: 'extend', mods: { aspd: T(ab, 'AttackSpeedUp.attack_speed') ?? 0 }, visible: true });
    },
  }],
  enemy_10001_trslim: (ab) => [skill(ab.sk.StartRun, (b, e) => {    // 简饲源石虫 · below half: runs (faster, unblockable 3 s)
    const s = ab.sk.StartRun.bb;
    setForm(b, e, 'Run');   // the view: the skill's Skill_Begin, then its B_* clips (render/units.js FORMS)
    // the ability's spell as its Skill_Begin has played (no attack event on it: the cast's end — content/enemies.js
    // castStrikeAt): the skill's mode Run for good (its attack Attack_B) and the run
    atCastEvent(b, e, ab.sk.StartRun, () => {
      mode(b, e, 'Run');
      b.addBuff(e, { key: 'ab:run', duration: s.block_free_time ?? 0, mods: { moveMul: 1 + (s.move_speed ?? 0) }, flags: { unblockable: true }, visible: true });
    });
  }, { cond: (b, e) => e.hpRatio < 0.5 })],
  enemy_10027_vtsk: (ab) => [                                        // “帝国的甲胄” · entrance barrage around the highest-HP unit; ranged ×0.8; 3-hit charge attack
    { hitOut(c, b, e) { if (c.dmg.isAttack && c.target !== e.blockedBy) c.dmg.amount *= T(ab, 'range.attack@atk_scale_range') ?? 1; } },
    vtskAppear(ab.sk.Appear), vtskTriple(ab.sk.MultiCombat),
  ],
  enemy_10044_wintun: (ab) => {                                      // 咸鳞汁推荐者 · fast with the barrel; first attack (SILENCE): big hit + buff zone for enemies
    const s = ab.sk.BlockedBoom ? ab.sk.BlockedBoom.bb : {};
    const bc = ab.sk.BlockedBoom?.cast;
    const boomClip = bc && /** @type {number} */ (bc.dur) > 0 ? { clip: bc.clip, dur: bc.dur, hit: bc.hit, max: bc.max ?? 1, roll: bc.roll } : null;   // (no `roll`: a ProjectileToTileAbility never misses — ai.js swingMiss)
    /** @type {EnemyAbility} */
    const boom = {
      sil: true,                                                     // silenced: the smash waits for an unsilenced attack (its speed is gone since the block)
      // the barrel's speed: wintun_m0_t[move_speed], a passive of the first mode M1 (Modes/M1/Body/Talents/1) — attached by
      // Unit.ActivateMode and gone with M1 at the switch to M2 (the tick below), not at the smash (2026-12-07, 공식 클라에서 확인 —
      // prefab; until then the speed lasted until the smash, longer while silenced)
      spawn(b, e) { b.addBuff(e, { key: 'ab:barrel', persist: true, mods: { moveMul: T(ab, '1.move_speed') ?? 1 } }); },
      hitOut(c, b, e, a) { if (!a.done && c.dmg.isAttack) c.dmg.amount *= s.blockee_atk_scale ?? 1; },
      attack(c, b, e, a) {
        if (a.done) return;
        a.done = true;
        // 2026-11-26 (공식 클라에서 확인): the smash's damage on its blocker is wintun_m1_s1[damage_to_blockee] (BuffToOwner at
        // ON_SPELL_ON) → CreateBuffToBlockee wintun_m1_s1[real_damage], whose CreateEffect puts enemy_wintun_attack_1_hit on
        // that unit — the moment of this strike's damage (render: the binding's buffFx of that key)
        for (const t of c.targets || []) hitFx(b, t, 'buff:wintun_m1_s1[real_damage]', e);
        const x = e.x, y = e.y, life = s.fixed_duration ?? 0;
        // its projectile_enemy_wintun_range stays as the zone: its reach effect enemy_wintun_range stands there (render
        // eprojAreaFx, by `id` + `ability`)
        b.fx('zone', { x, y, r: BARREL_RADIUS, dur: life, kind: 'barrel', id: e.id, ability: 'BlockedBoom' });
        let left = life;
        const h = b.every(0.5, () => {
          // projectile_enemy_wintun_range's AuraHitBehaviour: its own side's ground units (`targetMotion` 1) — no flying
          // enemy (until 2026-11-20 they were buffed too). 2026-11-27 (공식 클라에서 확인): BlockedBoom's `_activeBuffs`
          // wintun_t[evade_physical] and wintun_t[attack_speed] — the latter's `fx` enemy_wintun_range_buff on each unit while
          // it holds it: a status naming that buff (`fxTag`), from this enemy (render/fxstatus.js finds the effect in its binding)
          for (const o of b.enemiesInRadius(x, y, BARREL_RADIUS)) {
            if (o.isFlying) continue;
            b.addBuff(o, { key: 'ab:barrelZone', duration: 0.6, refresh: 'replace', mods: { aspd: s.attack_speed ?? 0, dodgePhys: s.prob ?? 0 },
              visible: true, source: e, fxTag: 'buff:wintun_t[attack_speed]' });
          }
          left -= 0.5;
          if (left <= 0) h.cancel();
        });
      },
    };
    return [boom, {
      // its first mode M1 has no attack ability: blocked, it switches to M2 for good (wintun_m0_t[switch_mode]
      // ON_OWNER_BLOCKEE_CHANGED → CheckBlocked → SwitchMode 1), whose Combat is B_Attack — silenced too.
      // GitHub #14: the view's clips follow (render/units.js FORMS) — M2's hooker plays B_Idle / B_Move / B_Die from the
      // switch; its swing is BlockedBoom's Attack (the barrel smash) until that strike, then the Combat's B_Attack — and
      // B_Attack while silenced, which casts no BlockedBoom (form 'M2boom' / 'M2'; a swing running keeps its clip)
      // 2026-11-14 (공식 클라에서 확인 — data skillCast.blockedboom: Skills/BlockedBoom, ATTACK | COMBAT family, `_timeMode` 1,
      // clip `Attack` 1.467 s with its OnAttack at 0.7 s): the swing that smashes the barrel is that skill's cast at the attack
      // slot, timed by its clip — not by the Combat's B_Attack (1.2 s, 0.467 s); ai.js attackClipOf `swingClip`
      tick(b, e, a) {
        // 2026-11-26 (공식 클라에서 확인): the swing that started with BlockedBoom's clip is that skill's cast — fx 'enemySkill' as
        // it starts (its cast effect enemy_wintun_attack_1_start, its START bank e_atk_bales_n), `swing`: its strike is that
        // cast's, none of the Combat's attack (render: no enemy_wintun_attack_2_hit; audio: no attack impact). (The kit ticks
        // after the units, so a swing begun this step is seen in the same step.)
        const sw = e.swing;
        if (sw && sw !== a.sw) {
          a.sw = sw;
          if (boomClip && /** @type {AttackProfile} */ (e.profile).swingClip === boomClip) {
            const t = sw.targets?.[0];
            b.fx('enemySkill', { x: e.x, y: e.y, id: e.id, ability: 'BlockedBoom', n: 1, swing: 1, ...(t ? { tgt: t.id } : null) });
          }
        }
        if (e.blockedBy && mode(b, e, 'M2')) b.removeBuff(e, 'ab:barrel'); // M1's passive goes with its mode
        if (e.mode !== 'M2') { if (/** @type {AttackProfile} */ (e.profile).swingClip) /** @type {AttackProfile} */ (e.profile).swingClip = null; return; }
        const f = boom.done || e.s.flags.silence ? 'M2' : 'M2boom';
        /** @type {AttackProfile} */ (e.profile).swingClip = f === 'M2boom' ? boomClip : null;
        if (e.form !== f) setForm(b, e, f);
      },
    }];
  },
  enemy_10045_parrot: kitParrot,                                     // 吉兆飞鳞 · 近地悬浮 (grounded 8 s when stunned); sprints when first hit
  enemy_10094_crstf: kitEp('neural', 'ep.ep_damage_ratio'),          // 临时收音师 · neural on hit (filming zones n/a → always)
  enemy_10097_crshd: (ab) => [                                       // 心虚设计师 · neural to its blocker every s; front damage −80 % (faces its walk)
    { iv: 1, tick(b, e) { if (e.blockedBy) elem(b, e, e.blockedBy, 'neural', e.s.atk * (T(ab, 'block.ep_damage_ratio') ?? 0)); } },
    frontGuard(T(ab, 'weakness.damage_resistance') ?? 0, faceMove),  // 减少来自正面的物理/法术伤害 (cameras absent: it never turns)
  ],
  enemy_10098_crhro: (ab) => [ep('neural', T(ab, 'inside.attack@ep_damage_ratio') ?? 0), // 主角阵营角色 · neural on hit; 重生 once (reborn.duration s, full HP)
    reborn({ dur: T(ab, 'reborn.duration') ?? 0, invincible: T(ab, 'reborn.invincible') ?? 0 })],
  enemy_10099_crvln: kitEp('neural', 'inside.attack@ep_damage_ratio'), // 反派阵营角色 · neural on hit
  enemy_10116_ymgtop: (ab) => {                                     // 水遁忍者 · spinning phase (SILENCE): phys AoE every s; 失衡 stops it
    // 2026-12-12 (공식 클라에서 확인 — buff templates ymgtop_m0_s[switch_mode], ymgtop_m1_t[end_rotate], ymgtop_a[switch_mode];
    // the prefab's Modes/M1 Talents/EndRotate, Talents/RotateDamage, Talents/ProtectionTime and Skills/BeginAnim, Default's
    // Skills/EndAnim; Nodes.TriggerEnemySkill → Enemy.TriggerEnemySkill): the cast's buff switches to M1 at once (restarting
    // the state machine) and casts BeginAnim — the enemy stands for its Skill_Begin; M1 attaches end_rotate, a buff of
    // `rotate_duration` s whose end (ON_BUFF_FINISH, at the end of the enemy's buff tick) switches back to the first mode and
    // casts EndAnim (`_interruptCurAbility`, silence ignored): it stands for its Skill_End. A 失衡 ending does the same
    // (ON_BEFORE_EXIT_UNBALANCED_STATE, the cast's name from the blackboard: EndAnim). Each switch is skipped while the mode
    // attached less than `protection_duration` s ago (ymgtop_t[protection], a passive of both modes). The damage is
    // M1's rotate_trigger, `interval` s from the switch (`waitFirstTriggerInterval`). Until 2026-12-12 the kit switched in its
    // next tick, never stood for either clip, and its damage kept the second it had counted since it was born
    const prot = T(ab, 'ProtectionTime.protection_duration') ?? 0;
    const begin = ab.sk.BeginAnim, end = ab.sk.EndAnim;
    const S = { protUntil: 0 };
    /** The enemy switches to `m` (M1 / null) and protects that mode for `prot` s. @param {Battle} b @param {Unit} e @param {string | null} m */
    const switchTo = (b, e, m) => {
      mode(b, e, m);
      setForm(b, e, m);
      /** @type {AttackProfile} */ (e.profile).noAttack = m === 'M1';
      S.protUntil = b.time + prot;
    };
    /**
     * The forced cast of `s` (BeginAnim / EndAnim — TriggerEnemySkill, `_interruptCurAbility`; Enemy.TriggerEnemySkill: a
     * stunned enemy's state lets no cast out): it stands for the clip. Named no ability — the view plays the clip from the form
     * (render/units.js FORMS 'M1' change / leave).
     * @param {Battle} b @param {Unit} e @param {AbSkill | undefined} s
     */
    const castAnim = (b, e, s) => {
      if (!s?.cast || e.s.flags.stun) return;
      const dur = castLength(e, s.cast, s.bb);
      enemyCastStand(b, e, dur);
      e.mem.ab.casting = dur > 0 ? { a: { cd: 0, left: 0 }, cast: s.cast, until: b.time + dur, open: false } : null;
    };
    /** The spin ends (end_rotate's end, a 失衡's): back to the first mode, standing for EndAnim. @param {Battle} b @param {Unit} e */
    const stop = (b, e) => {
      if (e.mode !== 'M1' || !e.alive || b.time < S.protUntil - 1e-9) return;
      b.removeBuff(e, 'ab:endRotate');
      switchTo(b, e, null);
      b.fx('enemySkillEnd', { x: e.x, y: e.y, id: e.id, ability: 'SwitchModeTrigger' });   // (its loop's ctrlStop)
      if (e.findBuff('ab:spinFx')) b.removeBuff(e, 'ab:spinFx');
      castAnim(b, e, end);   // EndAnim (the view plays its Skill_End from the form)
    };
    /** @type {EnemyAbility} */
    const spin = {
      // 2026-12-13 (공식 클라에서 확인 — Default's Skills/SwitchModeTrigger: an EnemySkill, `_familyMask` 3, `_trigger`
      // AlwaysTrigger): cast at the attack slot (content/enemies.js onSkillSlot) — `Enemy.AttackWrapper.SearchTarget` asks
      // the main attack `isReady` first, then hands its trigger's result to `EnemySkill.CheckTrigger`, which a skill with a
      // trigger of its own ignores: it comes as soon as its cooldown and the main attack's are over, a target in reach or
      // not (blocked: `CombatWrapper`), it restarts the main attack's cooldown, and 缴械 / 恐惧 hold it. Until 2026-12-13 it
      // came the tick its own cooldown ended, between two swings too
      name: ab.sk.SwitchModeTrigger ? 'SwitchModeTrigger' : null,
      cd: ab.sk.SwitchModeTrigger ? ab.sk.SwitchModeTrigger.cd : 60, icd: ab.sk.SwitchModeTrigger ? ab.sk.SwitchModeTrigger.icd : 10,
      // 2026-11-14 (공식 클라에서 확인 — the prefab's Modes/Default/Body/Skills/SwitchModeTrigger, an EnemySkill of the Default
      // mode; Enemy.OnSwitchMode, EnemySkill.Detach / Attach): the cast is cut as the mode switches (`_interruptAbilityOnDetach`)
      // and its cooldown restarts in full then; the skill is detached for the whole spin, its cooldown standing still, so it
      // spins again `cd` s after it comes back (from a 失衡 too). Until 2026-11-14 the cooldown ran on through the spin —
      // `cd` 60 = `rotate_duration` 60: it spun again the moment it stopped
      pause: (b, e) => e.mode === 'M1',
      // (2026-11-26) the cast names its ability (castSkill's fx 'enemySkill' SwitchModeTrigger: its START bank e_atk_spngtptrnd,
      // a loop the spin's end stops — ymgtop_m1_a[end_loop_audio]'s ymgtop_rotate_finish is its ctrlStop, 공식 클라에서 확인)
      fire(b, e, a) {
        a.from = b.time;
        b.fx('telegraph', { x: e.x, y: e.y, r: 1, kind: 'spin', id: e.id });
        if (b.time < S.protUntil - 1e-9) return;   // switch_mode's CheckContainsBuff ymgtop_t[protection]
        switchTo(b, e, 'M1');
        a._acc = 0;   // rotate_trigger: its first damage `interval` s after the switch
        b.addBuff(e, { key: 'ab:endRotate', duration: T(ab, 'EndRotate.rotate_duration') ?? 0, onExpire: ({ battle, unit }) => stop(battle, unit) });
        // BeginAnim (the view plays its Skill_Begin from the form): its forced cast replaces this one, so the attack slot
        // plays it — onSkillSlot's `a.next`
        const dur = begin?.cast ? castLength(e, begin.cast, begin.bb) : 0;
        if (e.mem.ab.casting?.a === a) a.next = { dur, a: { cd: 0, left: 0 }, cast: begin?.cast };
        else castAnim(b, e, begin);
      },
      iv: T(ab, 'RotateDamage.interval') ?? 1,
      // "每秒对半径1.0范围内的所有我方单位造成…（无视迷彩，不可对空），自身受阻止攻击类异常效果影响期间无法造成此伤害": an area
      // selection, skipped while 晕眩 / 冻结 / 浮空 (flag stun), 沉睡 or 缴械 hold it (PRTS 异常效果 §阻止攻击; until 0.1.3 it spun on);
      // 不可对空: never a flying ally (the 炎佑 dragon — until 0.2.1 it was hit)
      tick(b, e) {
        if (e.mode !== 'M1' || e.s.flags.stun || e.s.flags.sleep || e.s.flags.disarm) return;
        let n = 0;
        // (rotate_trigger's own timer picks its targets by RotateAttack's selector and never casts it: no 命中率 roll)
        // each unit hit takes ymgtop_m1_t[rotate_attack], whose CreateEffect puts
        // enemy_ymgtop_attack_hit_01 on it — the moment of that damage (render: the binding's buffFx of that key)
        for (const u of areaAllies(b, e, e.x, e.y, T(ab, 'RotateDamage.attack@range_radius') ?? 1)) if (!u.isFlying && hurt(b, e, u, e.s.atk * (T(ab, 'RotateDamage.attack@atk_scale') ?? 1), 'phys') > 0) { hitFx(b, u, 'buff:ymgtop_m1_t[rotate_attack]', e); n++; }
        // ymgtop_m1_t[rotate_attack]'s PlayAudio on each unit it hits (audio): after its damage node, so none for a dodged one
        if (n) b.fx('kitHit', { x: e.x, y: e.y, id: e.id, k: 'ymgtop:hit', n });
      },
    };
    // 漩涡形态 "不进行普通攻击" (PRTS 天赋): no blocked attack while it spins (until 0.1.3 its blocker took both)
    // (the mode M1 while it spins, back to the first at end_rotate's end or as 失衡 ends it: its Default attack attaches
    // ready again — switchTo / stop above)
    // the view's clips follow the mode (render/units.js FORMS 'M1'): BeginAnim's Skill_Begin into the hooker's Skill_Loop
    // (Idle / Move / Default), Skill_End (Default's EndAnim) as it comes back
    /** @type {EnemyAbility} */
    const noAtk = {
      tick(b, e) {
        const on = e.mode === 'M1';
        // 2026-11-26 (공식 클라에서 확인 — M1's Talents/RotateEffect ymgtop_m1_t[rotate_effect]: every 0.1 s `timer_count` +0.1,
        // from `timer_threshold` 0.5 in M1 — CheckCanUseAtkOrCbt — it holds ymgtop_m1_t[rotate_effect_core], whose
        // overrideEffectKey enemy_ymgtop_skill_01_buff_01 is the spin's effect; it finishes that buff while the enemy cannot
        // attack, and it goes with the mode): a status the view draws by that key (fxTag)
        const fx = on && b.time - /** @type {number} */ (spin.from ?? b.time) >= SPIN_FX_AFTER - 1e-9 && !e.s.flags.stun && !e.s.flags.sleep && !e.s.flags.disarm;
        if (fx && !e.findBuff('ab:spinFx')) b.addBuff(e, { key: 'ab:spinFx', persist: true, visible: true, fxTag: 'buff:ymgtop_m1_t[rotate_effect_core]' });
        else if (!fx && e.findBuff('ab:spinFx')) b.removeBuff(e, 'ab:spinFx');
      },
    };
    return [spin, noAtk, unbalanced((b, e) => {
      if (e.mode !== 'M1' || b.time < S.protUntil - 1e-9) return;
      b.fx('phase', { x: e.x, y: e.y, id: e.id, kind: 'spinStop' });
      stop(b, e);
    })];
  },
  enemy_10118_ymgprc: kitMio,                                        // 澪 · double hits; 寒晖 PowerAttack (spCost 3): a ×1.5 double hit
  // 异质裂兽·α · M0 shield: physical / arts damage taken ×(1 − damage_resistance), ASPD +attack_speed. Its stone
  // (rkmbst_m0_t[shield], init_shield_hp_ratio of its max HP) blocks only the physical damage of a unit holding
  // enemy_mcreep_self_mark (the 矿工游击队) and breaks into mode M1 there; every other source takes the DamageScale
  // branch, so with no 矿工游击队 in this mode the stone never absorbs or breaks (until 2026-11-20 a barrier of 5 % max HP
  // took the players' damage first)
  enemy_10127_rkmbst_2: (ab) => [taunt(1), { spawn(b, e) {
    const keep = 1 - (T(ab, 'M0Shield.damage_resistance') ?? 0);
    b.addBuff(e, { key: 'ab:m0', persist: true, visible: true, mods: { physTakenMul: keep, artsTakenMul: keep, aspd: T(ab, 'M0Shield.attack_speed') ?? 0 } });
  } }],
  // 新手祭司学徒 · death: heals the enemies around it. Its talent buff enemy_mncrer_heal fires projectile_enemy_mncrer_heal
  // (no movement, LIMITED life 0.7 s — data/enemies.json `talentProj.Boom`, boomLife — `_onlyCheckHitWhenStop`, INFINITY
  // hits) from the owner's MUZZLE when it is killed; as it stops it heals every unit of the owner's side within
  // `Boom.projectile_range` (AdvancedApplyHeal: the source's ATK × `Boom.heal_scale` then [추정·엔진: the dead source's ATK is
  // read as it stands then]). The prefab has no muzzle Transform, but the animator then gives its foot (SingleSpineAnimator
  // `_skeleton`, 공식 클라에서 확인 2026-12-16), so the projectile is born where it fell (talentShotSpot; until 2026-12-16 the kit healed at
  // once, and for part of that day nobody, read as a null start point). enemy_mncrer_heal_water's
  // projectile only fills a fountain (FillWater: none in this mode); its next node CreateEffect enemy_mncrer_die_start runs —
  // unless it is silenced (both templates check SILENCED first; `sil`): fx 'ownerKilled' { buff, ev: 3 = ON_OWNER_KILLED }
  // for the effect layer (render/fxgame.js ebuffSwitch). docs/rules/sim.md 「투사체의 출발·도착 점」 적이 쏘는 탄.
  enemy_10156_mncrer: (ab) => [{ sil: true, death(c, b, e) {
    if (c.reason !== 'killed') return;
    b.fx('ownerKilled', { x: e.x, y: e.y, id: e.id, buff: 'enemy_mncrer_heal_water', ev: 3 });
    const { x, y } = talentShotSpot(e, 'Boom'), r = T(ab, 'Boom.projectile_range') ?? 0, scale = T(ab, 'Boom.heal_scale') ?? 0;
    // fx 'explode' names the talent (`id`, `ability` Boom) and every unit its projectile hits (`hit`), healed or at full
    // HP: the projectile's `_effectsWhenHit` enemy_mncrer_die_hit_1 plays on each (render/fxgame.js eprojAreaFx)
    const strike = () => {
      const hit = b.enemiesInRadius(x, y, r).filter((o) => o !== e && o.alive);
      b.fx('explode', { x, y, r, kind: 'heal', id: e.id, ability: 'Boom', hit: hit.map((o) => o.id) });
      const amt = e.s.atk * scale;
      for (const o of hit) b.heal(e, o, amt);
    };
    const life = boomLife(e, 'Boom');
    if (life > 0) b.after(life, strike, { holdsBattle: true }); else strike();
  } }],
  enemy_10162_mnctpt: (ab) => [{                                     // 自制投石机 · 3 physical stones 0.3 s apart, 1.5 splash; 索敌不受阻挡影响
    // PRTS 天赋 「索敌不受阻挡影响，且不会因丢失目标而结束攻击」: its target selection ignores its block — a 隐匿 blocker (an
    // operator on the 排气格栅) is no target, so with nobody else in range it does not attack (the official game, community
    // report of 2026-10-06, item 24); it picks by 仇恨值, not its blocker first. The engine times its spells and the kit throws
    // a stone at each (profile.ownSpell; deferHit: the engine's own hit is none).
    spawn(b, e) {
      const p = /** @type {AttackProfile} */ (e.profile), r = CATAPULT_CIRCLE * (T(ab, 'Attack.attack@projectile_range') ?? 0.5);
      p.blockFree = true; p.deferHit = true; p.shot = 'enemy';
      p.ownSpell = {
        bb: { times: T(ab, 'Attack.attack@times') ?? 3, hit_interval: T(ab, 'Attack.attack@hit_interval') ?? 0.3 },
        cast: (b2, e2, t, at, i) => catapultThrow(b2, e2, t, at, i, r),
      };
    },
  }],
}));
