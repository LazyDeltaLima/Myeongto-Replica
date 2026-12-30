// server/sim/content/enemies/leaders.js — bounty (悬赏) leader kits — the single-form ones (kitLeaderMisc) and the
// multi-form ones (reborn second forms, 转译基底·α, 乌顶巨角卢鲁) — and their part of KITS (split from content/enemies.js).

import { TICK, COLS, ALLY_COLLIDER_RADIUS } from '../../constants.js';
import { aggroCmp, areaSelectable } from '../../targeting.js';
import {
  T, hurt, targetsNear, allTargets, areaAllies, areaAlliesInTiles, auraAllies, targetAndArea,
  byPriority, setForm, auraBuff, watchDeaths, unbalancedNow, shoot, mode, atCastEvent, castStrikeAt, castLength, castView, stOf, atMultiHits, NO_TARGET,
  attachShot, attachPulses, inCast, castMissed, castMiss
} from './helpers.js';
import { lifeTurns } from '../../projectiles.js';
/** @import { Projectile } from '../../projectiles.js' */
import {
  maxTargets, onHitStatus, beforeHit, afterMain, splashAttack, pathKeysAhead, noAirTargets, resist, stunSkill, lowHpBuff, lowHpMode,
  freeAllPrisoners, reborn, frontGuard, unbalanced, hitsWall, unbalancedBleed, artsBarrier, skill, faced, blinkForward,
  spSkill, spPool, spSkillHit, blockerOnly, reachTargets,
} from './archetypes.js';
import { ownStun } from '../../buffs.js';
import { cancelHit } from '../../damage.js';
import { hypot, powi } from '../../detmath.js';
import { segDist } from '../../body.js';
import { ALMOST_VERTICAL, enemyCastStand, enemyEnds, interruptEnemyCast, routeSide } from '../../ai.js';
import { ENEMY_RECORD } from '../items/shared.js';
/** @import { Battle } from '../../Battle.js' */
/** @import { Unit } from '../../units.js' */
/** @import { AttackProfile } from '../../ai.js' */
/** @import { AbState, AbSkill, AbList, AbFn, AbKit, EnemyAbility, EnemyKit, DamageRec } from '../enemies.js' */
/** @import { BuffTick } from './helpers.js' */
/** @import { BuffRec } from '../bonds/shared.js' */

// ---------------------------------------------------------------------------------------------------------------
// constants (numbers that exist nowhere in the data)

/** “邪魔的利刃”'s 【国度】: the official tile-binding global buff its talent creates (CreateTileBindingGlobalBuff `_globalBuffPrefabKey`). */
const BLACKFOG_GLOBAL_BUFF = 'rogue_3_blackfog[random_tile]';
/** @param {number} k a tile key (r × COLS + c) @returns {[number, number]} [x, y] */
const tileXY = (k) => [k % COLS, Math.floor(k / COLS)];
/**
 * The tile-binding global buffs of `battle` and their tiles so far ([{ key, by, tiles: [[x, y]] }] — “邪魔的利刃”'s 【国度】, the
 * battle's one list), or null for none: Battle.fieldMeta's `tileBind`, so a view entering the battle late (a re-entry, a
 * watched field) lays their tile effects again — the 'tileBind' fx names only the tiles each step adds.
 * @param {Battle} battle
 */
export function tileBindView(battle) {
  const fog = /** @type {{ tiles: Set<number> } | undefined} */ (stOf(battle).blackFog);
  return fog && fog.tiles.size ? [{ key: BLACKFOG_GLOBAL_BUFF, by: 'enemy_2048_smgrd', tiles: [...fog.tiles].map(tileXY) }] : null;
}

/**
 * The targetable units a skill's trigger / selector of `_targetMotion` 1 (ground only) picks from: no flyer. For the picks
 * alone — the area a projectile then covers has its own filter (docs/rules/sim.md 「적 비행 유닛 공격 전수 조사」).
 * @param {Battle} b @param {Unit} e
 */
const groundPicks = (b, e) => allTargets(b, e).filter((u) => !u.isFlying);

/** 转译基底·α: the original form's immunities (its passive enemy_mpplai_passive_p0: STUNNED, FROZEN, COLD, LEVITATE, FEARED
 *  and the SLEEPING combo — PRTS "免疫晕眩/沉睡/寒冷/冻结/浮空/恐惧"; 失衡免疫, its UNBALANCE_IMMUNE, is the buff's noDisplace). */
const TRANSLATOR_IMMUNE = Object.freeze(['stun', 'sleep', 'cold', 'freeze', 'levitate', 'fear']);

/** 碎骨's grenade (PRTS 碎骨 天赋 "未被阻挡时发射榴弹对目标及其周围八格的我方单位造成相当于攻击力26%的物理伤害，并令其在5秒内
 *  防御力下降50%"; the blackboard has only defdown.def −0.5): share of ATK on every unit hit, DEF-down duration (s).
 *  Until 0.1.3: the full attack on the target, 100 % on the 4 neighbours, 3 s [ASSUMED]. */
const SKULSR_GRENADE_SCALE = 0.26, SKULSR_DEFDOWN_DUR = 5;

/** “庞贝”'s self-blast while blocked (PRTS 天赋 "对<固定半径>半径1.4范围内的所有我方单位造成1000预计算的无途径法术溅射伤害（不可
 *  对空）"; the blackboard has only the damage and the 10 s; until 0.1.3: radius 1 [ASSUMED]). */
const POMPEII_BLAST_RADIUS = 1.4;

/** “巨大的丑东西” first form: its unblocked ranged attack (PRTS 天赋 "未被阻挡时，可对半径2.5范围内的1名非飞行的我方单位进行远程攻击，
 *  对目标及其周围8格内的所有我方单位造成攻击力100%的物理伤害" — the data's attack radius is 0, so it had no ranged attack until
 *  0.1.3) and its self-destruct ("首次被击倒后进行持续10s的重生…：重生开始的2.17s后进行自爆，对半径3.0范围内所有我方单位造成攻击力
 *  150%的物理伤害和16s晕眩"; until 0.1.3: radius 2.5 at once [ASSUMED]). */
const MCM_RANGE = 2.5, MCM_BOMB_DELAY = 2.17;

/** “复仇者” 【冲锋】 (PRTS 技能 "仅自身未被阻挡且存在符合条件的可选目标时可触发：选择3.0半径内位于自身下个检查点前的后续路径上(包含
 *  自身当前所在地块)的距离自身最近的我方单位…"): the search radius. The blackboard's range_radius is 1.5; PRTS's figure is the
 *  one used. Until 0.1.3: any unit within 1.5, 隐匿 / 迷彩 ones included. */
const RUSH_RADIUS = 3;

/** W's C4 targets below half HP: its mode T1's skill selector `_maxNum` (공식 클라에서 확인 2026-11-14). */
const C4_LOW_TARGETS = 3;

/**
 * 鼠王 【唱沙】 / 【沙狱】 and “自在” 【纬地经天】 hit areas — their projectiles' BoxCollider2D (공식 클라에서 확인 2026-11-21,
 * battle/prefabs/[uc]projectiles: projectile_mousek_s1 `Range` 1 × 7 and 7 × 1, projectile_mousek_s2 3 × 3, projectile_enemy_xi_s
 * `TileSelector` 1 × 5 and 5 × 1), as half sizes [hw, hh] about the projectile. Until 2026-11-21 the 【唱沙】 cross reached 1
 * tile and the 【沙狱】 area was a radius 1 [ASSUMED]; the 【纬地经天】 reach 2 was assumed too and is the prefab's.
 */
const DRIFT_REACH = 3, XI_CROSS_REACH = 2;
/** @param {number} n @returns {ReadonlyArray<readonly [number, number]>} */
const crossBoxes = (n) => Object.freeze([[0.5, n + 0.5], [n + 0.5, 0.5]]);
const DRIFT_BOXES = crossBoxes(DRIFT_REACH), XI_CROSS_BOXES = crossBoxes(XI_CROSS_REACH), SANDSTORM_BOXES = /** @type {ReadonlyArray<readonly [number, number]>} */ (Object.freeze([[1.5, 1.5]]));

/** 【沙狱】's projectile hits every `_interval` s from its arrival (SelectorHitBehaviour, `_waitFirstPeriod` off) until its life ends. */
const SANDSTORM_EVERY = 1;

/**
 * The allies an area hit of `src` takes whose collider (ALLY_COLLIDER_RADIUS) meets one of `boxes` about (x, y): a projectile's
 * PhysicsRange of BoxCollider2D, ground and air (`targetMotion` 3), 迷彩 ones too (areaSelectable).
 * @param {Battle} b @param {Unit} src @param {number} x @param {number} y @param {ReadonlyArray<readonly [number, number]>} boxes
 */
function alliesInBoxes(b, src, x, y, boxes) {
  const r2 = ALLY_COLLIDER_RADIUS * ALLY_COLLIDER_RADIUS + 1e-9;
  const meets = (/** @type {Unit} */ u) => boxes.some(([hw, hh]) => {
    const dx = Math.max(0, Math.abs(u.x - x) - hw), dy = Math.max(0, Math.abs(u.y - y) - hh);
    return dx * dx + dy * dy <= r2;
  });
  const reach = Math.max(...boxes.map(([hw, hh]) => hypot(hw, hh))) + ALLY_COLLIDER_RADIUS;
  return areaAllies(b, src, x, y, reach).filter(meets);
}

/** “巨大的丑东西” self-destruct radius (PRTS 天赋 "对半径3.0范围内所有我方单位…"; 2.5 [ASSUMED] until 0.1.3). */
const MCM_BOMB_RADIUS = 3;

/** 扎罗 (PRTS 扎罗，“狼之主” 天赋; no numbers in the data): form-2 attack radius ("进行远程攻击，普通攻击为2连击，攻击范围半径1.25"),
 *  【远古威慑】 aura radius / ASPD ("自身1.5半径范围内的我方单位攻击速度-50(指定状况下生效)" — during the 重生 and in the second form).
 *  Until 0.1.3: 2.5 / 2.5 / −30, the aura only during the 重生 [ASSUMED]. */
const WOLF_RANGE = 1.25, WOLF_AWE_RADIUS = 1.5, WOLF_AWE_ASPD = -50;


/** The HP ratio of the half-HP mode switches no blackboard holds (공식 클라에서 확인 2026-11-20: the talents' HpRatioToggleChecker
 *  `_maxHpRatio`; the talent tables give these two no `hp_ratio`): W `Talents/AtkUp` → T1 at 0.5, “墓碑” `Talents/Ignite` → Ignite at 0.9. */
const W_T1_HP = 0.5, FLKING_IGNITE_HP = 0.9;

// ---------------------------------------------------------------------------------------------------------------
// kits

/** @param {AbState} ab @returns {EnemyAbility} */
function kitDekght(ab) {
  const rage = { atkPct: T(ab, 'triggerrage.atk') ?? 0, aspd: T(ab, 'triggerrage.attack_speed') ?? 0, moveMul: 1 + (T(ab, 'triggerrage.move_speed') ?? 0) };
  /** @type {EnemyAbility} */
  const partnerRage = {
    otherDeath(c, b, e, a) {
      const u = c.unit;
      if (a.raged || !u || u === e || !/enemy_1513_dekght/.test(u.defId || '')) return;
      a.raged = true;
      b.addBuff(e, { key: 'ab:rage', mods: rage, persist: true, visible: true, fxTag: 'buff:dekght[rage]' });   // dekght[trigger_rage]'s end creates it
    },
    spawn(b, e) { watchDeaths(b, e); },
  };
  return partnerRage;
}

/** @param {string} key @param {AbState} ab @param {Unit} e @returns {AbList} */
function kitLeaderMisc(key, ab, e) {
  switch (key) {
    case 'enemy_1050_lslime': {
      const dot = { dmg: T(ab, 'dot.damage') ?? 0, iv: T(ab, 'dot.interval') ?? 1, dur: T(ab, 'dot.duration') ?? 0 };
      return [maxTargets(4), lowHpBuff(T(ab, 'selfbuff.hp_ratio') ?? 0.5, { aspd: T(ab, 'selfbuff.attack_speed') ?? 0 }, 'ab:lowhp', 'buff:lslime_t_buff'), {
        // Talents/Dot's `_additiveActiveBuffs` (lslime_t_dot, periodic_magic_damage: NoSourceDamage, `_ignoreForSp`)
        ...beforeHit((b, e2, u) => {
          if (!(dot.dur > 0)) return;
          b.addBuff(u, { key: 'ab:burnDot', duration: dot.dur, refresh: 'replace', interval: dot.iv, visible: true,
            onTick: (/** @type {BuffTick} */ { battle, unit }) => battle.dealDamage(e2, unit, { amount: dot.dmg, type: 'arts', ignoreSelect: true, sourceless: true, noSp: true, tags: ['enemyAbility'] }) });
        }),
      }, {
        // 被阻挡时会进行自爆 — PRTS “庞贝” 天赋: "被阻挡时，每10秒（受晕眩/无法行动/沉睡/冻结/浮空影响时暂停计时，解除阻挡时重置计时）对
        // 半径1.4范围内的所有我方单位造成1000预计算的无途径法术溅射伤害（不可对空）": the clock runs only while it is blocked and can
        // act, and restarts at 0 on every new block (until 0.1.3: a fixed 10 s clock from its spawn, radius 1, flyers hit)
        iv: 0,
        tick(b, e2, /** @type {EnemyAbility & { held?: number }} */ a, dt) {
          if (!e2.blockedBy) { a.held = 0; return; }
          if (!e2.canAct) return;
          a.held = (a.held || 0) + dt;
          if (a.held + 1e-9 < (T(ab, 'rangedamage.interval') ?? 10)) return;
          a.held = 0;
          b.fx('explode', { x: e2.x, y: e2.y, r: POMPEII_BLAST_RADIUS, kind: 'selfBlast' });
          for (const u of areaAllies(b, e2, e2.x, e2.y, POMPEII_BLAST_RADIUS)) if (!u.isFlying) hurt(b, e2, u, T(ab, 'rangedamage.attack@damage') ?? 0, 'arts', { tags: ['splash'] });
        },
      }];
    }
    case 'enemy_1500_skulsr': {
      // PRTS 碎骨 天赋: "不会攻击飞行单位"; below half HP ATK +50 %; "未被阻挡时发射榴弹对目标及其周围八格的我方单位造成相当于攻击力
      // 26%的物理伤害，并令其在5秒内防御力下降50%" ("榴弹对主目标造成物理普通伤害，对溅射目标造成物理溅射伤害，可溅射飞行单位") — the
      // 26 % / 5 s / 3×3 are PRTS's, the −50 % is the blackboard's defdown.def. A blocked attack is its plain melee hit. The
      // splash is an area selection: a 隐匿 operator is spared, the one blocking this enemy included (GitHub #97; #32
      // item 6, DESIGN §22.12). Community report #14 (0.1.2): the grenade used to be a full attack + 100 % on 4 neighbours.
      // The half-HP buff skulsr_t_1 is a `switch_mode_restart_fsm` too: the prefab's mode Ignite (the same attacks; its
      // Move clip Move_Ignite) with a state-machine restart (lowHpMode, 공식 클라에서 확인 2026-11-20), the view told (form).
      const dd = -(T(ab, 'defdown.def') ?? 0), half = T(ab, 'atkup.hp_ratio') ?? 0.5;
      return [lowHpBuff(half, { atkPct: T(ab, 'atkup.atk') ?? 0 }, 'ab:lowhp', 'buff:skulsr_t_1'), lowHpMode(half, 'Ignite', true), noAirTargets(),
        splashAttack({ scale: SKULSR_GRENADE_SCALE, tiles: 1, fxKind: 'grenade',
          onEach: (b, e2, u) => { if (dd) b.applyStatus(u, 'defDown', { duration: SKULSR_DEFDOWN_DUR, source: e2, value: dd }); } })];
    }
    case 'enemy_1502_crowns': {
      const s = ab.sk.blink;
      return [skill(s, (b, e2) => blinkForward(b, e2, s.bb.dist ?? 1.5), { atStrike: true, cond: (b, e2) => !!e2.blockedBy })];
    }
    case 'enemy_1504_cqbw': {
      // 2026-11-14 (공식 클라에서 확인): `Skills/C4` is a RangedAttack with `_waitForProjectileInvalid` whose projectile
      // projectile_enemy_cqbw_s1 (a SimpleProjectile, AttachToTarget) sits on its target for its `_lifeTime` 3.2 s
      // (data skills C4.proj.life) and, as it stops, hits that target alone (`_alwaysHitTraceTargetInTheEnd`, one hit, no hit
      // behaviour or collider: no area) if it is still alive on the field — ATK × atk_scale physical. The cast lasts while a
      // charge waits (content/enemies.js projCastOver) and at least the ability's clip `Skill` (4.8 s), which outlasts it. A
      // cast cut short clears its projectiles (RangedAttack.OnCastEnd → ClearProjectile → Projectile.Interrupt → StopMe), and a
      // stopped one still hits its target (Projectile.OnProjectileStop): the charges blow at once. Its death does not cut
      // the cast here (ai.js cuts on stun / hide / 失衡 only), so its charges blow on time. Targets: in mode Default the
      // attack's own target, ground only (the mode's trigger `_targetMotion` WALK_ONLY); below half HP (talent AtkUp →
      // mode T1, 「生命值降至一半以下时炸药包的使用数量增加」) T1's selector takes up to 3 (`_maxNum`, no `max_target` in the
      // blackboard), ground and air (MotionMask ALL). Until 2026-11-14 a 1 s fuse, a 1-tile blast and 2 targets below half
      // [ASSUMED]; a cut cast left its charges. The switch to T1 restarts the state machine (talent AtkUp's
      // HpRatioToggleChecker `_maxHpRatio` 0.5 → `switch_mode_restart_fsm`, lowHpMode; 2026-11-20): the cast or swing
      // running is cut. Each mode has its own C4 (`Modes/<mode>/Skills/C4`): the one of the mode left stands still, and
      // T1's starts from its initial cooldown (content/enemies.js `pause`, 「모드가 꺼진 스킬의 쿨」; until 2026-11-20 one
      // cooldown ran on through the switch).
      // The charges go on at the ability's spell, `_preDelay` 0.6 s in (`_waitForAttackEvent` 0 — `atStrike`, content/enemies.js
      // castStrikeAt; until 2026-11-20 as the cast began), none when the cast is cut before it. Their targets are taken as the
      // cast begins (the RangedAttack's `_selectTargetTiming` 0: AbilityStandard.CastToTarget → UpdateTargets) and the spell
      // goes to those still alive on the field (DoCastOnTargets: ValidAndAlive); until 2026-11-20 taken again at the spell.
      const s = ab.sk.C4;
      const turns = lifeTurns(s?.proj?.life ?? 0), fuse = turns * TICK;   // (it stops, and hits, in the turn its life ends)
      const r = s?.bb.range_radius ?? e.base.rangeRadius;
      const T1 = (/** @type {Unit} */ e2) => e2.mode === 'T1';
      const picks = (/** @type {Battle} */ b, /** @type {Unit} */ e2) => T1(e2) ? byPriority(e2, targetsNear(b, e2, r)).slice(0, C4_LOW_TARGETS)
        : byPriority(e2, targetsNear(b, e2, r).filter((u) => !u.isFlying)).slice(0, 1);
      /** A charge on its target: its blast and the scheduled call. @typedef {{ blow: () => void, p: Projectile }} C4Charge */
      /** @type {Set<C4Charge>} */
      const live = new Set();
      // (the first of them is the unit its Skill turns to as the cast starts — `_faceToTarget`, the input target)
      const mk = (/** @type {boolean} */ t1) => skill(s, (b, e2, a) => { const l = a.picks = picks(b, e2); return l[0] ? { faceTo: l[0] } : null; }, { cond: (b, e2) => T1(e2) === t1 && picks(b, e2).length > 0, atStrike: (b, e2, a) => {
        const l = /** @type {Unit[] | null} */ (a.picks) || [];
        a.picks = null;
        if (!l.some((t) => t.alive && t.deployed)) return NO_TARGET;
        for (const t of l) {
          if (!t.alive || !t.deployed) continue;
          const ch = /** @type {C4Charge} */ ({});
          ch.blow = inCast(b, () => {   // (a cut cast's charge blows outside it: still its projectile's miss)
            if (!live.delete(ch)) return;
            b.projectiles.stop(ch.p);
            // (2026-11-14) where the charge stopped, its caster and target: the view's `_effectsWhenReached` there (fxgame.js estuckFx)
            b.fx('explode', { x: t.x, y: t.y, r: 0, kind: 'c4', ability: 'C4', caster: e2.id, tgt: t.id });
            if (t.alive && t.deployed) hurt(b, e2, t, e2.s.atk * (s.bb.atk_scale ?? 1), 'phys');
          });
          b.fx('telegraph', { x: t.x, y: t.y, r: 0, dur: fuse, kind: 'c4', tgt: t.id });
          ch.p = attachShot(b, e2, t, s.proj, () => ch.blow(), { turns });
          live.add(ch);
        }
      } });
      const c4s = /** @type {EnemyAbility[]} */ ([mk(false), mk(true)].filter(Boolean));
      for (const [i, c4] of c4s.entries()) {
        c4.pause = (b, e2) => T1(e2) !== (i === 1);
        c4.projAlive = () => live.size > 0;
        c4.onCut = () => { for (const ch of [...live]) ch.blow(); };
      }
      return [...c4s, lowHpMode(W_T1_HP, 'T1')];
    }
    case 'enemy_1509_mousek': {
      // 出场时拥有能够吸收大量法术伤害的屏障，屏障存在时防御力大幅增加 (arts-only barrier + DEF while it holds)
      // its client shield: three layers mousek_shield[a] / [b] / [c] (Talents/shield PassiveBuffAbility), each holding the
      // whole shield.dynamic — 3 × 4667 = PRTS 「可吸收14001法术伤害的屏障」 (docs/rules/sim.md 「리더 방벽 층 셋」). Each layer's
      // BlockDamage (the same node as “自在”'s / 泥岩's, `_specifyBlockEffect` empty, no blackboard `effect`) plays the default
      // block effect common_buff_parry_01 on a hit it cancels (`blockFx`, render/fxgame.js parryFx; 2026-10-31, none before)
      const bar = artsBarrier(T(ab, 'shield.dynamic') ?? 0, { key: 'ab:sandDef', whileUp: { defFlat: T(ab, 'defup.def') ?? 0 },
        layers: ['mousek_shield[a]', 'mousek_shield[b]', 'mousek_shield[c]'], brokeForm: 'noShield', brokeMode: 'NoShield', blockFx: true });
      const ds = ab.sk.DriftSand, ss = ab.sk.SandStorm, mk = ab.sk.Mark;
      // the skills' selectors (and the marks'): the whole field (GlobalRange), ground units only (`_targetMotion` 1; the two
      // projectiles collide on 3 — PRTS 「弹道可对空」 — and take the flyers in their boxes), `_postFilter` 19 the highest max HP first,
      // 20 the lowest first
      const byMaxHp = (/** @type {number} */ dir) => (/** @type {Battle} */ b, /** @type {Unit} */ e2) => groundPicks(b, e2).sort((p, q) => dir * (p.s.maxHp - q.s.maxHp) || aggroCmp(p, q))[0] ?? null;
      const highest = byMaxHp(-1), lowest = byMaxHp(1);
      // `Skills/Mark` (공식 클라에서 확인 2026-11-21, prefab enemy_1509_mousek): an AbilityParallelGroup of two
      // GloballUniqueBuffAbility — `MaxHpAsc` mousek_mark[a] (effect mousek_skill_02_buff) on the lowest-max-HP unit, the one
      // 【沙狱】 takes, and `MaxHpDes` mousek_mark[b] (mousek_skill_01_buff) on the highest, the one 【唱沙】 takes; no stat
      // (template `empty`). Priority 1 (above the two skills' 0), initial cooldown 1, `_maxTriggerTime` 1: the first attack
      // slot from 1 s with a unit on the field casts it once in place of the attack (the trigger is MaxHpAsc's selector). Both
      // play Skill_1 (`_timeMode` 1: the clip, 2.333 s, standing) and start at its attack event (`_waitForAttackEvent`: the
      // `_preDelay` of MaxHpDes is not read); a cast cut before then marks no one and is not cast again (`CastToTarget`
      // counts the trigger as the cast starts). No `_resetMainAbilityCdWhenCastEnd`: the main attack's interval runs from
      // the cast's start. Until 2026-11-21 neither was cast.
      // (2026-11-28, 공식 클라에서 확인) Each child's spell signals its HIT on its cast target (AbilityStandard.OnSpellStart →
      // DoCastOnTargets → OnCastOnTarget): the unit its selector took as the cast began (`_selectTargetTiming` 0), if it is
      // still alive on the field — fx 'enemySkillHit' { id, ability, sub: the child (its `.<k>`), tgt }, the sound of
      // battle.ON_ABILITY_HIT.Mark.1 (MaxHpAsc's; MaxHpDes's .2 has no bank). The mark moving later signals nothing.
      // A child whose unit is gone by its spell ends there (no `_allowNoTarget`) and never marks anyone
      // (`GloballUniqueBuffAbility.OnSpellStart` starts its check only when the spell found its target); the group ends as
      // the last of its children does — both gone, the cast is over at the spell. Until 2026-12-25 both marks came anyway.
      const mA = uniqueBuff('ab:mousekMark[a]', 'buff:mousek_mark[a]', lowest), mB = uniqueBuff('ab:mousekMark[b]', 'buff:mousek_mark[b]', highest);
      const M = { marked: false };
      const mark = skill(mk, (b, e2) => {
        M.marked = true;
        const subs = (mk.cast && mk.cast.subs) || [];
        const picks = [lowest(b, e2), highest(b, e2)];
        let ended = 0;   // the children that ended at their spell
        [mA, mB].forEach((m, i) => atCastEvent(b, e2, mk, () => {
          const t = picks[i];
          if (!t || !t.alive || !t.deployed) return ++ended === picks.length ? NO_TARGET : undefined;
          m.start();
          b.fx('enemySkillHit', { x: t.x, y: t.y, id: e2.id, ability: mk.name, sub: i + 1, tgt: t.id });
        }, subs[i] ? castStrikeAt(e2, subs[i], mk.bb) : null));
        // the unit MaxHpAsc's Skill_1 turns to as the cast starts (`_faceToTarget`: the input target, its trigger's pick);
        // MaxHpDes faces front (`_faceToFront`, the data's `face` 3 — not read by the view)
        return picks[0] ? { faceTo: picks[0] } : null;
      }, { avail: () => !M.marked, cond: (b, e2) => groundPicks(b, e2).length > 0 });
      /** @type {EnemyAbility} */
      const track = {
        tick(b, e2) { mA.tick(b, e2); mB.tick(b, e2); },
        death(c, b) { mA.stop(b); mB.stop(b); },
      };
      return [bar, mark, track, lowHpBuff(T(ab, 'enrage.hp_ratio') ?? 0.5, { dmgDealtMul: T(ab, 'enrage.damage_scale') ?? 1 }, 'ab:lowhp', 'buff:mousek_t'),
        // Both RangedAttacks take their unit as the cast begins (`_selectTargetSource` 3 — round the input point, the unit their
        // trigger took — at `_selectTargetTiming` 0) and shoot at the spell: at that unit while it is alive on the field, else at
        // the point (`_emitToInputPosWhenTargetIsInvalid`). Until 2026-11-20 the unit was taken again at the spell. Both
        // projectiles are an AttachToTarget put on that unit (or point) as they leave and reached the next step (data
        // skills[].proj ATTACH, `land` 0: helpers.js attachShot; until 2026-12-11 they hit at the spell).
        // 【唱沙】 the highest-max-HP unit on the field and everything in its cross: physical `damage` (the ability's active buff
        // mouse_s_1, instant_damage_physical[splash]) — projectile_mousek_s1's HitBehaviour as it arrives
        // (`_onlyCheckHitWhenReachTarget`, `_ignoreCamouflage`, no 无视无法选择: an area selection) over its two boxes
        skill(ds, (b, e2, a) => {
          const t = highest(b, e2);
          a.at = t ? { t, x: t.x, y: t.y, r: t.tileR, c: t.tileC } : null;
          return t;   // the cast's target as it begins ('enemySkill' tgt): its `_castTargetEffects` go there
        }, { cond: (b, e2) => groundPicks(b, e2).length > 0, atStrike: (b, e2, a) => {
          const at0 = /** @type {{ t: Unit, x: number, y: number, r: number, c: number } | null} */ (a.at);
          a.at = null;
          if (!at0) return;
          const on = at0.t.alive && at0.t.deployed;
          const at = on ? { x: at0.t.x, y: at0.t.y, r: at0.t.tileR, c: at0.t.tileC } : at0;
          b.fx('telegraph', { x: at.c, y: at.r, r: DRIFT_REACH, kind: 'driftSand', tiles: 'plus', id: e2.id });
          const strike = (/** @type {Unit} */ u) => { hurt(b, e2, u, ds.bb.damage ?? 0, 'phys'); };
          attachShot(b, e2, on ? at0.t : at, ds.proj, (x, y) => { const l = alliesInBoxes(b, e2, x, y, DRIFT_BOXES); l.forEach(strike); return l; }, { onTrace: strike });
        } }),
        // 【沙狱】 the lowest-max-HP unit and those around it: projectile_mousek_s2 stays where it was put (no `_followTarget`)
        // for its `_lifeTime` (data proj.life, 15 s) and, from its arrival, every SANDSTORM_EVERY s hits every ally in its
        // 3 × 3 box (SelectorHitBehaviour; its AdvancedSelector `_limitTargetNum` off — no cap; `_keepAlreadyHitTime` 1 =
        // the period) with the ability's active buffs: `damage` arts at once (mousek_s_2[damage], instant_damage_magic[buff])
        // and ATK `atk` for `duration` s (mousek_s_2[debuff], UNIQUE: not renewed while it holds). It goes on after 鼠王 falls
        // (`_stopWhenSourceInvalid` off). Until 2026-11-21 the units in a radius 1 at the spell took a `duration` s debuff with
        // `damage` each second, and no one else.
        skill(ss, (b, e2, a) => {
          const t = lowest(b, e2);
          a.at = t ? { t, x: t.x, y: t.y } : null;
          return t;   // (as DriftSand's)
        }, { cond: (b, e2) => groundPicks(b, e2).length > 0, atStrike: (b, e2, a) => {
          const at0 = /** @type {{ t: Unit, x: number, y: number } | null} */ (a.at);
          a.at = null;
          if (!at0) return;
          const at = at0.t.alive && at0.t.deployed ? at0.t : at0;
          const dur = ss.bb.duration ?? 0, life = ss.proj?.life ?? dur, x = at.x, y = at.y;
          // the area of its projectile (render/fxgame.js eprojAreaFx — named here, not by Battle.fx as one more fx of the cast
          // with its caster): that projectile has no effect of its own while it lasts — the round sandstorm the client shows is
          // the ability's cast-target effect mousek_skill_02_range, played on its target as the cast starts — and its hit
          // effect plays on each unit each period hits, for the 15 s
          b.fx('zone', { x, y, r: SANDSTORM_BOXES[0][0], dur: life, kind: 'sandStorm', id: e2.id, ability: ss.name });
          // the 沙狱弹道 "击中…范围内的所有我方单位（弹道可对空）" selects: an airborne 起飞 ally and an unblocking 隐匿 one
          // are skipped (no 无视无法选择 — areaAllies)
          const hit = () => {
            for (const u of alliesInBoxes(b, e2, x, y, SANDSTORM_BOXES)) {
              b.dealDamage(e2, u, { amount: ss.bb.damage ?? 0, type: 'arts', ignoreSelect: true, expect: 'own', tags: ['enemyAbility', 'sandStorm'] });
              if (u.alive && !u.findBuff('ab:sandStorm')) b.addBuff(u, { key: 'ab:sandStorm', duration: dur, visible: true, mods: { atkPct: ss.bb.atk ?? 0 } });
            }
          };
          attachPulses(b, e2, { x, y }, ss.proj, { every: SANDSTORM_EVERY }, hit);
        } }),
      ];
    }
    case 'enemy_1511_mdrock': {
      // 拥有屏障吸收法术伤害，屏障存在时大幅提升生命上限与攻击速度; 周期性刷新屏障
      // Her `occupy` (释放技能直接夺取最近的非敌方“留声机”) is not built: its trigger takes only a unit tagged `tower`, the
      // 留声机 trap, and this mode has none (docs/rules/sim.md 「머드락(적) 공격 스택」)
      const s = ab.sk.RefreshShield;
      // its client shield: enemy_mdrock_s_2[shield][refresh] creates the layers [shield_a] / [shield_b] / [shield_c], each
      // with the whole `dynamic` (CreateBuff copies the buff's blackboard) — 3 × 5500 = PRTS 「可吸收16500法术伤害的屏障」
      // (docs/rules/sim.md 「리더 방벽 층 셋」); the HP / ASPD bonus ([shield][buff]) ends with the last layer
      // `later`: the passive that creates the first layers does it at ON_BUFF_START, which a buff of `OnInit` runs at the first
      // tick (`BuffContainer.NewBuff` starts a buff at once only on an inited owner)
      const bar = artsBarrier(s ? s.bb.dynamic ?? 0 : T(ab, 'shield.dynamic') ?? 0, { key: 'ab:rockPower', later: true,
        layers: ['enemy_mdrock_s_2[shield_a]', 'enemy_mdrock_s_2[shield_b]', 'enemy_mdrock_s_2[shield_c]'], blockFx: true,
        whileUp: { hpPct: (s ? s.bb.max_hp : null) ?? T(ab, 'shield.max_hp') ?? 0, aspd: (s ? s.bb.attack_speed : null) ?? T(ab, 'shield.attack_speed') ?? 0 } });
      return [bar, {
        // 攻击时攻击力永久提升，最多六层: the blackboard ATK is per stack — the client buff enemy_mdrock_s_1[charge] (STACK,
        // maxStackCnt 6) is one buff whose ATK MULTIPLIER is the blackboard value × its stack count, so 6 stacks = 6 × atk
        // (PRTS 「攻击力+60%…最多叠加6层」; docs/rules/sim.md 「머드락(적) 공격 스택」, maintainer decision 2026-10-21)
        castStart(c, b, e2) {
          // enemy_mdrock_s_1[persistent] ON_BEFORE_ATTACK: with 1 / 2 / 3 / 5 / 6 stacks before an attack (or a skill cast in
          // its slot) it switches to the mode Tier 1 / 2 / 3 / 4 / 5 (no fsm restart) — that mode's Combat swings in place of
          // the one about to start, the next tick (ai.js enemyBeforeAttack); Tier 4 and 5 swing Attack_2
          const tier = MDROCK_TIERS[/** @type {BuffRec | null} */ (e2.findBuff('ab:rockCharge'))?.stacks ?? 0];
          // the view's attack clip follows from Tier 4 (render/units.js FORMS: Attack_2)
          if (tier && mode(b, e2, tier, false) && (tier === 'Tier 4' || tier === 'Tier 5')) setForm(b, e2, tier);
        },
        attack(c, b, e2) {
          b.addBuff(e2, { key: 'ab:rockCharge', refresh: 'stack', stacks: 1, maxStacks: 6, persist: true, mods: { atkPct: T(ab, 'charge.attack@enemy_mdrock_s_1[charge].atk') ?? 0 } });
        },
      }, skill(s, (b, e2) => /** @type {NonNullable<EnemyAbility['refresh']>} */ (bar.refresh)(b, e2, bar), { atStrike: true })];   // (artsBarrier's own)
    }
    case 'enemy_1513_dekght': {
      // 攻击时使目标与周围四格的单位受到物理伤害; 【蓄力攻击】 charge `duration` s, then ATK×atk_scale on the target's cross
      const s = ab.sk.ChargeAttack;
      // the 周围四格 of every attack (PRTS "对溅射目标造成物理溅射伤害") and 【蓄力锤】's cross: area selections. The attack
      // has one target (the client's max target count 1, its hit effects dekght_attack_01_hit / _range once there); as
      // it strikes, the attack's dekght[aoe] (talent aoe: atk_scale, range x-5) splashes the others of the target's cross —
      // 溅射伤害.
      const aoe = T(ab, 'aoe.attack@dekght[aoe].atk_scale') ?? 1;
      return [kitDekght(ab), {
        hitOut(c, b, e2) {
          const t = c.target;
          if (!c.dmg.isAttack || !t) return;
          for (const u of areaAlliesInTiles(b, e2, t.tileR, t.tileC, 'plus', 1)) if (u !== t) hurt(b, e2, u, e2.s.atk * aoe, 'phys', { tags: ['splash'] });
        },
      },
        // the hammer comes at the MeleeAttack's spell, Skill_End's attack event — `duration` − 2.133 + 1.1 s into the channel
        // (`atStrike`, content/enemies.js castStrikeAt; until 2026-11-20 at `duration`), on the cross of the tile its blocker
        // stood on as the cast began; none when the cast is cut first
        skill(s, (b, e2, a) => {
          const t = /** @type {Unit} */ (e2.blockedBy);   // (its cond: cast only while blocked)
          const dur = s.bb.duration ?? 0, r = t.tileR, cc = t.tileC;
          a.at = { t, r, cc };
          b.addBuff(e2, { key: 'ab:charging', duration: dur, visible: true, flags: { disarm: true } });
          b.fx('telegraph', { x: cc, y: r, r: 1, dur, kind: 'chargeAttack', tiles: 'plus', id: e2.id });
          return { faceTo: t };   // its ChargeAttack turns to its blocker (`_faceToTarget`; castSkill `face`)
        }, { cond: (b, e2) => !!(e2.blockedBy && e2.blockedBy.alive), atStrike: (b, e2, a) => {
          const at = /** @type {{ t: Unit, r: number, cc: number } | null} */ (a.at);
          a.at = null;
          if (!at) return;
          if (!at.t.alive || !at.t.deployed) return NO_TARGET;   // its one target, taken as the cast began, is gone: no blow
          b.fx('explode', { x: at.cc, y: at.r, r: 1, kind: 'chargeAttack', tiles: 'plus' });   // (its `caster` / `ability`: the cast's)
          for (const u of areaAlliesInTiles(b, e2, at.r, at.cc, 'plus', 1)) hurt(b, e2, u, e2.s.atk * (s.bb['dekght[aoe].atk_scale'] ?? s.bb.atk_scale ?? 1), 'phys');
        } })];
    }
    case 'enemy_1513_dekght_2': {
      // 同时攻击两名目标; 爆炸箭: three targets, after `interval` s ATK×atk_scale arts on each target's cross
      const s = ab.sk.TripleAttack;
      const cands = (/** @type {Battle} */ b, /** @type {Unit} */ e2) => byPriority(e2, targetsNear(b, e2, e2.base.rangeRadius || 2.5));
      // the three are taken as the cast begins (the RangedAttack's `_selectTargetTiming` 0 — UpdateTargets in CastToTarget) and
      // the arrows leave at the spell for those still alive on the field (DoCastOnTargets: ValidAndAlive); until 2026-11-20
      // taken again at the spell
      // (the first is the unit its Skill turns to as the cast starts: `_faceToTarget`, the input target — its trigger's pick)
      return [kitDekght(ab), maxTargets(2), skill(s, (b, e2, a) => { const l = a.picks = cands(b, e2).slice(0, 3); return l[0] ? { faceTo: l[0] } : null; }, { cond: (b, e2) => cands(b, e2).length > 0, atStrike: (b, e2, a) => {
        const l = /** @type {Unit[] | null} */ (a.picks) || [];
        a.picks = null;
        if (!l.some((t) => t.alive && t.deployed)) return NO_TARGET;
        const delay = s.bb['dekght_2[aoe].interval'] ?? 0, scale = s.bb['dekght_2[aoe].atk_scale'] ?? 1;
        // each arrow is the skill's official projectile (skills TripleAttack.proj — projectile_enemy_dekght_s, TRACE 10
        // tiles/s; enemies/helpers.js shoot): it sticks where its target stands when it lands, the blast `interval` s later
        // (until 2026-10-10 the delay ran from the cast, on the target's tile then) [추정: the blast's delay counted from the
        // arrow's arrival — the interval buff `dekght_2[aoe]` goes on the hit target]
        for (const t of l) {
          if (!t.alive || !t.deployed) continue;
          shoot(b, e2, t, s.proj, (tt) => {
            if (!e2.alive || !tt) return;
            const r = tt.tileR, cc = tt.tileC;
            b.fx('telegraph', { x: cc, y: r, r: 1, dur: delay, kind: 'blastArrow', tiles: 'plus', id: e2.id });
            b.after(delay, () => {
              if (!e2.alive) return;
              // `caster`, not `id`: an `id` anchors the view's stand-in on that unit when it stands within 0.75 tiles (render/fx/simfx.js
              // _where) — the knight beside its target's cross
              b.fx('explode', { x: cc, y: r, r: 1, kind: 'blastArrow', tiles: 'plus', caster: e2.id });
              // "对主目标造成法术普通伤害，对溅射目标造成法术溅射伤害": the arrow's target + the 周围四格 (an area)
              for (const u of targetAndArea(tt, areaAlliesInTiles(b, e2, r, cc, 'plus', 1))) hurt(b, e2, u, e2.s.atk * scale, 'arts', { isProjectile: true });   // (enemy_dekght_2[aoe]: `_applyWay` RANGED)
            }, { owner: e2 });
          });
        }
      } })];
    }
    case 'enemy_1539_reid': {
      // 生命值降至一半以下时攻击力大幅度提升; 首次被击倒后重生 (Reborn.duration s), 恢复一半生命值;
      // 【冲锋】 (PRTS 技能 "仅自身未被阻挡且存在符合条件的可选目标时可触发：选择3.0半径内位于自身下个检查点前的后续路径上(包含自身当前
      // 所在地块)的距离自身最近的我方单位，将其所在地块中心设置为自身下一检查点；技能使用成功后，自身移动速度+200%，持续4.5s"): a target
      // it may select (targetsNear: no 隐匿 / 迷彩 / 起飞 / untargetable operator) within RUSH_RADIUS standing on its own path to
      // the next checkpoint (its tile included) ⇒ move speed ×(1+move_speed) for `duration` s. It walks that path anyway, so
      // the re-aim at the target's tile is not a separate move. Until 0.1.3: any unit within the blackboard's 1.5, 隐匿 / 迷彩
      // ones included, off its path too.
      const rush = ab.sk.Rush;
      const prey = (/** @type {Battle} */ b, /** @type {Unit} */ e2) => {
        const keys = pathKeysAhead(e2);
        return targetsNear(b, e2, RUSH_RADIUS).filter((u) => u.ground && keys.has(u.tileR * COLS + u.tileC));
      };
      return [lowHpBuff(T(ab, 'atkup.hp_ratio') ?? 0.5, { atkPct: T(ab, 'AtkUp.atk', 'atkup.atk') ?? 0 }, 'ab:lowhp', 'buff:enemy_reid_atkup_effect'),
        reborn({ dur: T(ab, 'Reborn.duration') ?? 0, hpRatio: T(ab, 'Reborn.hp_ratio') ?? 0.5, invincible: T(ab, 'Reborn.invincible') ?? 0, mode: 'Reborn' }),
        // its cast's start names the unit its Skill_Begin turns to (`faceTo` — `_faceToTarget`: the input target, the first
        // its EntityOnRouteTrigger's selector takes: `_postFilter` 11 DIST_TO_SOURCE_ASC, the nearest; content/enemies.js castSkill)
        faced((b, e2) => {
          const d2 = (/** @type {Unit} */ u) => (u.x - e2.x) * (u.x - e2.x) + (u.y - e2.y) * (u.y - e2.y);
          return prey(b, e2).sort((p, q) => d2(p) - d2(q) || aggroCmp(p, q))[0] ?? null;
        }, skill(rush, (b, e2) => {
          // the rush runs in the prefab's *_Rush mode of its form and ends back in that form (enemy_reid_switch_mode /
          // [reborn] SwitchMode at its start and finish): each switch attaches that mode's attack ready
          // (2026-11-26) and the view walks it on that mode's hooker clip (Move → Skill_Loop; render/units.js FORMS), back
          // in its form after: the reborn's 'form2', else none
          const reb = e2.mode === 'Reborn' || e2.mode === 'Reborn_Rush';
          const into = reb ? 'Reborn_Rush' : 'Default_Rush';
          if (mode(b, e2, into)) setForm(b, e2, into);
          b.addBuff(e2, { key: 'ab:rush', duration: rush.bb.duration ?? 0, refresh: 'replace', visible: true, mods: { moveMul: 1 + (rush.bb.move_speed ?? 0) },
            onExpire: (/** @type {BuffTick} */ { battle }) => {
              if (!e2.alive || (e2.mode !== 'Reborn_Rush' && e2.mode !== 'Default_Rush')) return;
              const back = e2.mode === 'Reborn_Rush';
              mode(battle, e2, back ? 'Reborn' : null);
              setForm(battle, e2, back ? 'form2' : null);
            } });
          b.fx('charge', { x: e2.x, y: e2.y, id: e2.id, kind: 'avengerRush' });
        }, { atStrike: true, cond: (b, e2) => !e2.blockedBy && prey(b, e2).length > 0 }))];
    }
    case 'enemy_2003_rockman': {
      const s = ab.sk.StunAttack;
      const cands = (/** @type {Battle} */ b, /** @type {Unit} */ e2) => targetsNear(b, e2, (e2.def.raw.stats && e2.def.raw.stats.rawRangeRadius) || 2.5).filter((u) => !u.s.flags.stun);
      // its target comes with the cast's start (the RangedAttack's `_selectTargetSource` 2, the input target, `_selectTargetTiming`
      // 0) and the stone leaves at the spell if it is still alive on the field (DoCastOnTargets: ValidAndAlive); until 2026-11-20
      // taken again at the spell
      // (that target is also the unit its Skill turns to as the cast starts: `_faceToTarget`)
      return [skill(s, (b, e2, a) => { const t = a.aim = byPriority(e2, cands(b, e2))[0] || null; return t ? { faceTo: t } : null; }, { cond: (b, e2) => cands(b, e2).length > 0, atStrike: (b, e2, a) => {
        const t = /** @type {Unit | null} */ (a.aim);
        a.aim = null;
        if (!t || !t.alive || !t.deployed) return NO_TARGET;
        // its official projectile (data/enemies.json skills StunAttack.proj — projectile_enemy_rockman, TRACE_TARGET_WITH_SPEED
        // at 10 tiles/s; until 2026-10-10 8), from its Muzzle at the Skill clip's strike to the target's hit point (the skill's
        // `proj.from`, ai.js enemyEnds; until 2026-12-16 unit to unit)
        b.addProjectile({ from: e2, target: t, speed: s.proj?.speed || 10, visual: 'lob', source: e2, ends: enemyEnds(s.proj?.from, e2, t), onHit: (/** @type {{ target: Unit | null }} */ c) => {
          if (!c.target || !c.target.alive) return;
          if (!castMissed(b)) b.applyStatus(c.target, 'stun', { duration: s.bb.stun ?? 0, source: e2 });   // the stone's `_activeBuffs`: before its damage
          hurt(b, e2, c.target, e2.s.atk * (s.bb.atk_scale ?? 1), 'phys');
        } });
      } })];
    }
    case 'enemy_2004_balloon': {
      // 喷气人 · 升空 when blocked → 飞行模式 for `duration` s: PRTS 喷气人 "近地悬浮，不可阻挡，失衡免疫，移动速度+50%，不进行
      // 攻击" — an air unit meanwhile (flag `float`: melee cannot hit it; it keeps the ground path, as setFloat), never
      // displaced; "切换为飞行模式后，1.5秒内移动速度最终降低90% … 结束后，1.333秒内不可阻挡，移动速度最终降低90%" (PRTS numbers:
      // the blackboard has only the duration and the +50 %).
      const s = ab.sk.TakeOff;
      const BRAKE = { moveMul: 0.1 }, BRAKE_UP = 1.5, LANDING = 1.333;
      return [skill(s, (b, e2) => {
        mode(b, e2, 'Fly');   // enemy_balloon_s[fly] SwitchMode 1 for its flight (no attack ability), the first again as it ends
        setForm(b, e2, 'Fly');   // its clips Move_02 / Die_02 (render/units.js FORMS)
        b.addBuff(e2, {
          key: 'ab:takeoff', duration: s.bb.duration ?? 0, flags: { unblockable: true, float: true, noDisplace: true }, mods: { moveMul: 1 + (s.bb['balloon_s[fly].move_speed'] ?? 0) }, visible: true,
          // its end is balloon_s[fly]'s ON_BUFF_FINISH, whose CreateEffect lays enemy_balloon_land_01_start_* on it (`buff` / `ev`:
          // render/fxgame.js ebuffSwitch, enemy-modes.json `buffEvent`)
          onExpire: (/** @type {BuffTick} */ { battle }) => { if (e2.alive) { mode(battle, e2, null); setForm(battle, e2, null, 'phase', { buff: 'balloon_s[fly]', ev: 1 }); battle.addBuff(e2, { key: 'ab:landing', duration: LANDING, flags: { unblockable: true }, mods: BRAKE }); } },
        });
        b.addBuff(e2, { key: 'ab:takeoffBrake', duration: BRAKE_UP, mods: BRAKE });
        // the moment of balloon_s[trigger]'s tick (ON_BUFF_TRIGGER) that creates balloon_s[fly]: its CreateEffect
        // enemy_balloon_take_off_01_start_* on it (`buff` / `ev`, as the landing above)
        b.fx('telegraph', { x: e2.x, y: e2.y, r: 0.5, kind: 'takeoff', id: e2.id, buff: 'balloon_s[trigger]', ev: 2 });
      }, { atStrike: true, cond: (b, e2) => !!e2.blockedBy })];
    }
    case 'enemy_2005_axetro':
      return [{
        attack(c, b, e2, a) {
          a.last = b.time;
          b.addBuff(e2, { key: 'ab:axeStack', refresh: 'stack', stacks: 1, maxStacks: T(ab, 'atkup.max_stack_cnt') ?? 1, persist: true, mods: { atkPct: T(ab, 'atkup.atk') ?? 0, aspd: T(ab, 'atkup.attack_speed') ?? 0 } });
        },
        iv: 0.5,
        tick(b, e2, /** @type {EnemyAbility & { last?: number | null }} */ a) { if (a.last != null && b.time - a.last >= (T(ab, 'checker.delay') ?? 4)) { a.last = null; b.removeBuff(e2, 'ab:axeStack'); } },
      }];
    case 'enemy_2008_flking': {
      // 使全战场我方所有单位攻击力、防御力减半 (text; the blackboard's atkdown.atk_scale is not the halving),
      // 部署费用回复速度减半，再部署时间加倍; 周期性地添加正比于自身最大生命值的伤害防护屏障. The halving is a map effect
      // (PRTS “墓碑” "※文字描述中的削弱实际属于地图效果，不属于敌人本身的能力"): every ally, 隐匿 / airborne ones included
      const s = ab.sk.refreshshield;
      // its attack — PRTS “墓碑” 天赋: "自身造成的远程途径伤害的攻击倍率降低至40%" (the blackboard's atkdown.atk_scale), "未被阻挡时会
      // 进行远程攻击，对目标及其周围八格内的所有我方单位造成物理伤害，不会攻击飞行单位" ("可溅射飞行单位"); blocked, a melee hit at
      // 100 %. Until 0.1.3: a single-target hit at 100 % either way.
      // its talent Ignite: the prefab's mode Ignite (the same attacks) at FLKING_IGNITE_HP, restarting the state machine (lowHpMode)
      return [lowHpMode(FLKING_IGNITE_HP, 'Ignite'), noAirTargets(), splashAttack({ scale: T(ab, 'atkdown.atk_scale') ?? 1, tiles: 1 }), {
        iv: 0.5,
        tick(b) {
          for (const u of b.allies()) {
            auraBuff(b, u, 'ab:tombstone', 0.5, { atkMul: 0.5, defMul: 0.5 }, null, true);
            // persistent so it still counts when the unit falls (the redeploy timer is set at death)
            b.addBuff(u, { key: 'ab:tombRedeploy', duration: 0.6, refresh: 'replace', persist: true, mods: { redeployMul: 2 } });
          }
        },
      }, {
        tick(b, e2, a, dt) { for (const p of b.players) b.addDp(p.playerId, -0.5 * b.flags.dpPerSec * dt); },
      }, skill(s, (b, e2) => {
        // enemy_flking_shiled: FinishBuffsById of the standing flking_shield[core], then a new one — template shield_all (every
        // damage type; a hit taken whole plays the default block effect), INFINITY, its overrideEffectKey on the body
        b.finishBuff(e2, 'ab:tombShield');
        b.addBuff(e2, { key: 'ab:tombShield', shield: e2.s.maxHp * (s.bb.hp_ratio ?? 0), persist: true, visible: true, fxTag: 'buff:flking_shield[core]', blockFx: true });
      }, { atStrike: true })];
    }
    case 'enemy_2048_smgrd': {
      // 持续在自身周围8格生成【国度】 (the 3×3 around its tile), 大幅降低其中我方单位的攻击速度; 对【国度】中的我方单位造成高额物理伤害.
      // 【国度】 is a tile effect ("将该地块及其周围8格范围内的可部署位生成【国度】"): every ally on it, 隐匿 ones too [ASSUMED]
      // Who gets it (checked in the official client): the talent's buff makes the tile-binding global buff
      // rogue_3_blackfog[random_tile] (SharedRandomTileGlobalBuff, options both sides · every motion), which gives
      // [g]rogue_3_blackfog to the character standing on a new tile (Tile.GetCharacter; a later one by its root tile) and,
      // every 0.3 s, to the enemy-side units (UnitManager.enemies — side 2 only). An enemy-record unit on our side (炎佑,
      // 不眠雪山 …: an Enemy, side 1) is in neither list, so it never gets the ASPD cut, nor DamageUp's ×2.5 (CheckContainsBuff
      // [g]rogue_3_blackfog). The selector's _targetMotion 1 picks tiles and filters no one. Until 2026-11-21 the flying
      // 炎佑 got both.
      // The 国度 stays where it passed (checked in the official client): TryAddBindingTiles only adds tiles to the battle's one
      // static list (s_targetTiles, shared by every 邪魔的利刃 — one global buff per key), and nothing in this mode removes
      // the global buff (OnRemoved runs only on RemoveGlobalBuff, called by other modes' systems) or a character's buff
      // ([g]rogue_3_blackfog: INFINITY) — only an enemy-side unit leaving the tiles loses it on the 0.3 s tick. So an ally
      // keeps the ASPD cut until it falls, a redeploy onto a fogged tile gets it again, also after the boss is gone, and
      // DamageUp's ×2.5 (CheckContainsBuff on the target) hits a holder wherever the boss is. Until 2026-11-21 the kit
      // covered only the 3×3 it stood on.
      const inFog = (/** @type {Unit} */ u) => !ENEMY_RECORD.test(u.defId ?? '');
      const fogged = (/** @type {Unit} */ t) => t.side === 'ally' && !!t.findBuff('ab:blackFog');
      const giveFog = (/** @type {Battle} */ b, /** @type {Unit} */ u, /** @type {number} */ aspd) => { if (!u.hidden && u.kind !== 'device' && inFog(u)) b.addBuff(u, { key: 'ab:blackFog', refresh: 'keep', mods: { aspd }, visible: true }); };
      const fogOf = (/** @type {Battle} */ b) => {
        const st = stOf(b);
        if (st.blackFog) return /** @type {{ tiles: Set<number>, aspd: number }} */ (st.blackFog);
        // the global buff is made once, with the first boss's ability values
        const fog = st.blackFog = { tiles: /** @type {Set<number>} */ (new Set()), aspd: T(ab, 'BlackFog.attack_speed') ?? 0 };
        // a character deployed later gets it by its root tile (BattleController.RegisterUnit, on every unit's birth, hands it
        // to each global buff's TryAddBuff → AbstractBindingTileGlobalBuff.VerifyUnitTile; checked in the official client) — after a 【移动】
        // too: the mover is a new character, its buff ended with the old one (Battle.moveRedeploy; until 2026-11-26 a move
        // kept the old buff and skipped this, so a move off the 国度 kept the cut)
        b.on('deploy', ({ unit }) => {
          if (unit.side === 'ally' && unit.alive && fog.tiles.has(unit.tileR * COLS + unit.tileC)) giveFog(b, unit, fog.aspd);
        }, { priority: 50 });
        return fog;
      };
      return [{
        // every tick (checked in the official client): Enemy.OnTick updates the enemy's tile after its move each frame
        // (_UpdateCurrentTile → OnRootTileChanged → the buffs' ON_OWNER_ROOT_TILE_CHANGED), so the 国度 grows the frame the
        // boss crosses into a new tile. Until 2026-12-17 the kit compared tiles on a 0.5 s tick, up to 0.5 s late.
        tick(b, e2, a) {
          const r = Math.round(e2.y), cc = Math.round(e2.x);
          if (a.r === r && a.c === cc) return;
          // enemy_smgrd_t_blackfog (ON_OWNER_ROOT_TILE_CHANGED): the 国度 grows by the 3×3 around the new tile, PlayAudio smgrd_t_blackfog (audio)
          if (a.r != null) b.fx('kitHit', { x: e2.x, y: e2.y, id: e2.id, k: 'smgrd:fog' });
          a.r = r; a.c = cc;
          const fog = fogOf(b);
          // FilterTile: a buildable tile (_buildableType 3) not in the list yet; the buff goes to the character on each new tile
          let added = null;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const tr = r + dr, tc = cc + dc;
              if (!b.grid.inBounds(tr, tc) || b.grid.tile(tr, tc).build === 'NONE') continue;
              const k = tr * COLS + tc;
              if (fog.tiles.has(k)) continue;
              fog.tiles.add(k);
              (added ??= new Set()).add(k);
            }
          }
          if (!added) return;
          for (const u of b.allies()) if (added.has(u.tileR * COLS + u.tileC)) giveFog(b, u, fog.aspd);
          // the global buff's `_tileEffect` (enemy_smgrd_buff_03_range) is created on each tile it adds and held to the battle's
          // end (TryAddBindingTiles → CreateEffect): the browser lays it on these tiles (render/fxgame.js tileBindFx; a view
          // entering later gets the whole list from Battle.fieldMeta's `tileBind` — tileBindView)
          b.fx('tileBind', { x: e2.x, y: e2.y, id: e2.id, by: 'enemy_2048_smgrd', key: BLACKFOG_GLOBAL_BUFF, tiles: [...added].map(tileXY) });
        },
        hitOut(c, b, e2) {
          const t = c.target;
          if (c.dmg.isAttack && fogged(t)) c.dmg.amount *= T(ab, 'DamageUp.atk_scale') ?? 1;
          // enemy_smgrd_damage_up (ON_CALCULATE_DAMAGE): PlayAudio on the target — smgrd_damage_up inside the 国度, else smgrd_damage
          if (c.dmg.isAttack) b.fx('kitHit', { x: t.x, y: t.y, id: e2.id, k: fogged(t) ? 'smgrd:up' : 'smgrd:hit' });
        },
      }];
    }
    case 'enemy_2050_smsha': {
      const cold = T(ab, 'Attack.attack@freeze') ?? 0, n = T(ab, 'Attack.attack@chain.max_target') ?? 1, fall = T(ab, 'Attack.attack@chain.atk_scale') ?? 1;
      const jr = T(ab, 'Attack.attack@projectile_range') ?? 1.6;
      const cb = ab.sk.ChainBuff;
      // 【反自然馈赠】 (SILENCE): "attacks" another enemy in range and jumps between up to chain.max_target enemies
      // (projectile_range per jump), raising their move speed and ASPD for `duration` s
      const ch = { end: -Infinity, cut: false };
      const near = (/** @type {Battle} */ b, /** @type {Unit} */ e2, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {Set<Unit>} */ seen) => b.enemiesInRadius(x, y, r).filter((o) => o !== e2 && !seen.has(o))
        .sort((p, q) => hypot(p.x - x, p.y - y) - hypot(q.x - x, q.y - y) || p.spawnSeq - q.spawnSeq)[0];
      // the first enemy is taken as the cast begins (the RangedAttack's `_selectTargetTiming` 0 — UpdateTargets in CastToTarget;
      // until 2026-11-20 at the spell); the chain leaves for it at the spell if it is still alive (DoCastOnTargets: ValidAndAlive)
      const chainBuff = skill(cb, (b, e2, a) => { a.first = near(b, e2, e2.x, e2.y, e2.base.rangeRadius || 3.5, new Set()) || null; }, { atStrike: (b, e2, a) => {
        const first = /** @type {Unit | null} */ (a.first);
        a.first = null;
        const bb = cb.bb, jump = bb.projectile_range ?? jr, max = bb['chain.max_target'] ?? 3;
        // the chain flies as the skill's official projectile (skills ChainBuff.proj — projectile_enemy_smsha_s, TRACE 15
        // tiles/s; enemies/helpers.js shoot): each enemy gets the buff as it arrives and the next jump leaves from there,
        // chosen then (until 2026-10-10 the whole chain at the cast) [추정: the jumps fly the same projectile at its speed]
        const seen = new Set();
        ch.cut = false;
        const hop = (/** @type {Unit} */ prev, /** @type {Unit | null | undefined} */ cur) => {
          if (!cur || seen.size >= max) return;
          seen.add(cur);
          b.fx('beam', { x: prev.x, y: prev.y, from: prev.id, to: cur.id, kind: 'chainBuff' });
          const flight = shoot(b, prev, cur, cb.proj, (o) => {
            if (ch.cut || !o || !o.alive) return;
            b.addBuff(o, { key: 'ab:chainBuff', duration: bb.duration ?? 0, refresh: 'replace', visible: true, mods: { moveMul: 1 + (bb.move_speed ?? 0), aspd: bb.attack_speed ?? 0 } });
            hop(o, near(b, e2, o.x, o.y, jump, seen));
          }, { source: e2 });
          ch.end = Math.max(ch.end, b.time + flight);
        };
        if (first && first.alive && !first.removed) hop(e2, first);
      }, cond: (b, e2) => b.enemiesInRadius(e2.x, e2.y, e2.base.rangeRadius || 3.5).some((o) => o !== e2) });
      if (chainBuff) {
        // 2026-11-14 (공식 클라에서 확인): the ability is a RangedAttack with `_waitForProjectileInvalid` — the cast lasts while the
        // chain projectile (ChainLightningHitBehaviour) still jumps, at least its clip `Skill` (content/enemies.js
        // projCastOver; the jumps take a few tenths of a second, within the clip). A cut cast clears the projectile
        // (RangedAttack.OnCastEnd; projectile_enemy_smsha_s does not hit as it stops): no further jump lands.
        // The chain leaves at the ability's spell, `Skill`'s attack event (0.467 s of the clip, played to the attack interval —
        // `atStrike`, content/enemies.js castStrikeAt; until 2026-11-20 as the cast began), none when the cast is cut first.
        chainBuff.projAlive = (b) => !ch.cut && b.time < ch.end + 1e-9;
        chainBuff.onCut = () => { ch.cut = true; };
      }
      return [onHitStatus('cold', cold), {
        ...afterMain((b, e2, main) => {
          let prev = main;
          const hit = new Set([prev]);
          for (let k = 1; k < n; k++) {
            // a jump selects within jr of the last target (中点判定): no unblocking 隐匿 or airborne 起飞 ally (areaAllies)
            const nx = areaAllies(b, e2, prev.x, prev.y, jr).find((u) => !hit.has(u));
            if (!nx) break;
            hit.add(nx);
            if (/** @type {number} */ (cold) > 0 && !castMissed(b)) b.applyStatus(nx, 'cold', { duration: cold, source: e2 });
            hurt(b, e2, nx, e2.s.atk * powi(fall, k), 'arts', { isProjectile: true });
            prev = nx;
          }
        }),
      },
      // 【反自然馈赠】 (SILENCE): "attacks" another enemy in range and jumps between up to chain.max_target enemies
      // (projectile_range per jump), raising their move speed and ASPD for `duration` s
      chainBuff];
    }
    case 'enemy_2052_smgia': {
      // 数次攻击后晕眩 — StunAttack (archetypes.js stunSkill, spCost 2; 공식 클라에서 확인: Skills/StunAttack, a MeleeAttack playing
      // `Skill` 1.833 s — until 2026-12-13 every 3rd attack stunned with the Attack clip); 受到来自自然环境的伤害时 (terrain
      // damage), 自身在短时间内获得高额脆弱 (damage taken ×damage_scale)
      const lim = T(ab, 'Weak.weak[limit]') ?? 0, scale = T(ab, 'Weak.damage_scale') ?? 1;
      return [...stunSkill(ab.sk.StunAttack), {
        taken(c, b, e2) {
          if (!(lim > 0) || !(c.amount > 0) || !(/** @type {DamageRec} */ (c.dmg).tags && /** @type {string[]} */ (/** @type {DamageRec} */ (c.dmg).tags).includes('terrain'))) return;
          b.addBuff(e2, { key: 'ab:natureWeak', duration: lim, refresh: 'replace', visible: true, mods: { dmgTakenMul: scale } });
        },
      }];
    }
    default:
      return [];
  }
}

// ---------------------------------------------------------------------------------------------------------------
// multi-form leaders (悬赏 bounty targets): the first knock-out switches them to their second form (reborn helper)

/** 巨大的丑东西 · melee ×rage; KO ⇒ self-destruct (big stun) and the 大祭司 pilot ejects: no attack, unblockable, own DEF/RES,
 *  faster, loses bird_run.damage true HP per second. Its skill CutTree is never cast: its trigger takes only a trap_015_tree
 *  / tile_wooden_wall tile, and no level of this mode has one (docs/rules/sim.md 「'거대하고 못생긴 것'의 `CutTree`」).
 * @type {AbKit} */
function kitUglyThing(ab) {
  const rage = T(ab, 'combat.attack@mcmstr_rage_attack.atk_scale') ?? 1;
  const bomb = ab.sk['bomb[reborning]'] ? ab.sk['bomb[reborning]'].bb : {};
  const run = { spd: T(ab, 'bird_run.move_speed') ?? 0, def: T(ab, 'bird_run.def'), res: T(ab, 'bird_run.magic_resistance'), dmg: T(ab, 'bird_run.damage') ?? 0 };
  const P = { pilot: false };
  return [
    // 远程攻击造成溅射伤害，近战攻击造成更高伤害 — PRTS 天赋: unblocked, a ranged attack on 1 non-flying unit within 2.5 hitting it
    // and its 8 surrounding tiles for 100 % ATK ("可溅射飞行单位"); blocked, a melee hit at mcmstr_rage_attack.atk_scale
    { spawn(b, e) { e.base.rangeRadius = Math.max(e.base.rangeRadius || 0, MCM_RANGE); /** @type {AttackProfile} */ (e.profile).canTarget = (/** @type {Unit} */ u) => !u.isFlying; } },
    splashAttack({ scale: 1, meleeScale: rage, tiles: 1 }),
    reborn({
      dur: T(ab, 'reborn.duration') ?? 0, mode: 'Bird',   // (the 大祭司's mode: no attack ability)
      onKo(b, e) {                                  // 生命值降至0后自爆，造成大范围晕眩 (an area selection), 2.17 s into the 重生
        const x = e.x, y = e.y;
        b.fx('telegraph', { x, y, r: MCM_BOMB_RADIUS, dur: MCM_BOMB_DELAY, kind: 'mechBomb', id: e.id });
        b.after(MCM_BOMB_DELAY, inCast(b, () => {
          if (!e.alive || e.removed) return;
          b.fx('explode', { x, y, r: MCM_BOMB_RADIUS, kind: 'mechBomb', id: e.id });
          for (const u of areaAllies(b, e, x, y, MCM_BOMB_RADIUS)) {
            if (u.isFlying) continue;                 // local patch: client bomb[reborning]/Trigger _targetMotion 1 (ground only)
            if (bomb.stun > 0 && !castMissed(b)) b.applyStatus(u, 'stun', { duration: bomb.stun, source: e });   // `_activeBuffs`: before the damage
            hurt(b, e, u, e.s.atk * (bomb.atk_scale ?? 0), 'phys');
          }
        }, castMiss(b, e, ab.sk['bomb[reborning]'])), { owner: e });
      },
      onReborn(b, e) {                              // 大祭司形态: 不进行攻击，无法被阻挡 (mode Bird: no `_combat`, no BLOCK_FREE buff —
                                                    // battle/blocking.js enemyHasCombat)，每秒受到真实伤害
        P.pilot = true;
        /** @type {AttackProfile} */ (e.profile).noAttack = true;
        b.addBuff(e, {
          key: 'ab:pilot', persist: true, visible: true, interval: 1,
          mods: { moveMul: 1 + run.spd, defFlat: run.def != null ? run.def - e.base.def : 0, resFlat: run.res != null ? run.res - e.base.res : 0 },
          onTick: (/** @type {BuffTick} */ { battle, unit }) => { if (run.dmg > 0) battle.dealDamage(null, unit, { amount: run.dmg, type: 'true', tags: ['enemyAbility', 'pilotBurn'] }); },
        });
      },
    }),
  ];
}

/** 杰斯顿·威廉姆斯 · 狱警: RES +enhance, ranged arts, IronSandStorm; KO ⇒ (reborn.duration s) 杀手: frees every prisoner,
 *  DEF/ATK/ASPD/speed up, melee physical, ArmorPiercing. Both skills are archetypes.js spSkill casts at the attack slot
 *  (공식 클라에서 확인 — the prefab's Modes/Default/Skills/IronSandStorm and Modes/R/Skills/ArmorPiercing, EnemySkills
 *  of their mode, spCost 3 from the enemy's one SP):
 *  - IronSandStorm, a RangedAttack (`C1_Skill`): its own selector from the enemy's place (FROM_OWNER), up to the skill's
 *    `max_target` (`_limitTargetNum` with `_maxTargetKey`), the trigger's first included; at the clip's OnAttack a
 *    projectile_enemy_jakill_s1 to each, which on arrival stuns (`_activeBuffs` stun, the skill's `stun` s — the projectile
 *    attaches the ability's buffs before its damage, `Projectile.ActionController.OnHitTarget`) and deals ATK × 1 arts.
 *    (Its selector leaves out units tagged `prison` — none on this mode's side.)
 *  - ArmorPiercing, a MultiMeleeAttack (`C2_Skill`) with no selector: its input target alone, the blocker (mode R has only
 *    a Combat); two hits (`_additionalTimes` 1, the skill's `times`), the second `_triggerDelta` × the clip's scale later
 *    (`<OnWaitForTriggerDelta>`, `_waitAttackEventForAllAttacks` off), ATK × 1 physical, while its BuffDuringCasting
 *    jakill_s_2 (DEF_PENETRATE, the skill's `def_penetrate`) ignores that share of DEF.
 *  The rebirth's buff jakill_reborn ModifySp's the SP by maxSp × the talent's `reborn.sp` (−1: empty) as mode R starts.
 *  Until 2026-12-13 the (sp+1)-th normal attack stunned (the Attack clip) or hit twice ignoring DEF, the SP counted per form.
 * @type {AbKit} */
function kitWarden(ab) {
  const en = (/** @type {string} */ k) => T(ab, `enhance.${k}`) ?? 0;
  const iron = ab.sk.ironsandstorm, pierce = ab.sk.armorpiercing;
  const P = { killer: false };
  const pool = spPool();
  // (its Trigger takes ground units only, `_targetMotion` 1 — PRTS stuns all but 「禁锢装置/飞行单位」 —, as its attack's
  // selector does: reachTargets reads the attack's `canTarget`, data `attackMotion` 1)
  const ironSkill = spSkill(iron, (b, e) => reachTargets(b, e, (iron && iron.bb.max_target) ?? 1), (b, e, units) => {
    for (const u of units) {
      shoot(b, e, u, iron?.proj ?? null, (t) => {
        if (!t || !t.alive || !e.alive) return;
        const dur = (iron && iron.bb.stun) || 0;
        if (dur > 0 && !castMissed(b)) b.applyStatus(t, 'stun', { duration: dur, source: e });
        if (t.alive) spSkillHit(b, e, t, (iron && iron.bb.atk_scale) ?? 1, true);
      });
    }
  }, { pool, on: () => !P.killer });
  const pierceSkill = spSkill(pierce, blockerOnly, (b, e, units) => {
    // its MultiMeleeAttack: blackboard `times` hits, `_triggerDelta` apart × the clip's scale (skillCast `delta`, atMultiHits)
    atMultiHits(b, e, /** @type {AbSkill} */ (pierce), () => { if (!units.some((u) => u.alive)) return NO_TARGET; for (const u of units) if (u.alive) spSkillHit(b, e, u, (pierce && pierce.bb.atk_scale) ?? 1); }, { atFirst: true });
  }, { pool, on: () => P.killer, whileCasting: { key: 'ab:jakill_s_2', mods: { defIgnorePct: (pierce && pierce.bb.def_penetrate) || 0 } } });
  return [...ironSkill, ...pierceSkill, {
    spawn(b, e, a, ab2) {
      ab2.atkType = 'arts';                                    // 攻击造成远程法术伤害
      /** @type {AttackProfile} */ (e.profile).melee = false;
      // 法术抗性大幅提升 — the client's Modes/Default/Talents/Enhance jakill_enhance (enemy_jakill_buff_01_start)
      b.addBuff(e, { key: 'ab:warden', persist: true, visible: true, mods: { resFlat: en('magic_resistance') }, fxTag: 'buff:jakill_enhance#0' });
    },
  }, reborn({
    dur: T(ab, 'reborn.duration') ?? 0, mode: 'R',   // (the 杀手's mode: its melee Combat C2_Attack)
    onKo(b) { freeAllPrisoners(b); },                         // 进入杀手形态时解放全场敌人
    onReborn(b, e) {
      P.killer = true;
      // jakill_reborn ON_BUFF_START ModifySp (`_modifyByRatio`, `_spString` sp): + RoundToInt(maxSp × reborn.sp)
      const maxSp = Number(e.def?.raw?.sp?.maxSp) || 0;
      pool.sp = Math.max(0, Math.min(maxSp, pool.sp + Math.round(maxSp * (T(ab, 'reborn.sp') ?? 0))));
      e.mem.ab.atkType = null;                                 // 攻击造成近战物理伤害
      /** @type {AttackProfile} */ (e.profile).melee = true;
      b.removeBuff(e, 'ab:warden');
      // Modes/R/Talents/Enhance: jakill_enhance and its [eff1] / [eff2]
      b.addBuff(e, { key: 'ab:killer', persist: true, visible: true, fxTag: 'buff:jakill_enhance#1|jakill_enhance[eff1]|jakill_enhance[eff2]',
        mods: { defFlat: en('def'), atkFlat: en('atk'), batPct: en('base_attack_time') / (e.base.bat || 1), moveFlat: en('move_speed') } });
    },
  })];
}

/** “自在” 破桎而出: its client barrier's three layer buffs (enemy_xi_s2[shield][a/b/c]). */
const XI_LAYERS = ['a', 'b', 'c'];

/**
 * A client `GloballUniqueBuffAbility` (공식 클라에서 확인 2026-11-21): its spell only starts it (`OnSpellStart` → `m_startCheck`);
 * from then on every tick (`OnTick` → `_DoUpdateTarget`) its selector's first pick carries the ability's one buff — moved
 * off the unit it was on when another is picked or that unit is gone, left where it is when the selector finds no one
 * (`_removeBuffsIfNoValidTarget` off), taken off as the ability is detached (`OnDetached`: its mode left, the enemy gone).
 * `pick(b, e)` = the selector's first unit or null. `start()` at the spell, `tick(b, e)` every tick, `stop(b)` at the detach.
 * @param {string} key @param {string} fxTag @param {(b: Battle, e: Unit) => Unit | null} pick
 * @returns {{ start: () => void, stop: (b: Battle) => void, tick: (b: Battle, e: Unit) => void }}
 */
function uniqueBuff(key, fxTag, pick) {
  const M = { on: false, t: /** @type {Unit | null} */ (null) };
  const drop = (/** @type {Battle} */ b) => { if (M.t && M.t.alive) b.removeBuff(M.t, key); M.t = null; };
  return {
    start() { M.on = true; },
    stop(b) { drop(b); M.on = false; },
    tick(b, e) {
      if (!M.on) return;
      const t = pick(b, e);
      if (!t) return;
      if (M.t && M.t.alive && M.t.deployed && M.t === t) return;
      drop(b);
      b.addBuff(t, { key, duration: Infinity, persist: true, visible: true, source: e, fxTag });
      M.t = t;
    },
  };
}

/** “自在” · 【纬地经天】 arts cross on the nearest unit (form 2: + the farthest); 【破桎而出】 barrier — unbroken after its
 *  duration ⇒ ATK×atk_scale arts around; KO ⇒ second form (ATK up, a two-shot attack — the engine's, ai.js enemyStrike —, stronger 破桎而出). 晦明 attributes n/a.
 * @type {AbKit} */
function kitXi(ab) {
  const cross = ab.sk.CrossAttack, sb = ab.sk.ShieldBurst, sb2 = ab.sk.ShieldBurstReborn;
  const mk = ab.sk.CrossAttackMark, mk2 = ab.sk.CrossAttackMarkReborn;
  const P = { form2: false, marked: false, marked2: false };
  // the cross's and the marks' selectors: ground units only (`_targetMotion` 1); the bolt collides on 3 (PRTS 「弹道可击中飞行单位」)
  const byDist = (/** @type {Battle} */ b, /** @type {Unit} */ e) => groundPicks(b, e).sort((p, q) => hypot(p.x - e.x, p.y - e.y) - hypot(q.x - e.x, q.y - e.y) || aggroCmp(p, q));
  // 【纬地经天】's marks — no stat (template `empty`), only the client effect enemy_xi_skill_01_buff_02 and the sound
  // enemy_xi_mark_audio on the unit the next cross will take: Modes/Default `CrossAttackMark` enemy_xi_mark[a] on the nearest
  // (AdvancedSelector `_postFilter` 11, as the cross's), Modes/Reborn `CrossAttackMarkReborn` (an AbilityParallelGroup)
  // enemy_xi_mark[a] on the farthest (`MaxDist`, 10) and enemy_xi_mark[b] on the nearest (`MinDist`, 11)
  const nearest = (/** @type {Battle} */ b, /** @type {Unit} */ e) => byDist(b, e)[0] ?? null;
  const farthest = (/** @type {Battle} */ b, /** @type {Unit} */ e) => { const l = byDist(b, e); return l[l.length - 1] ?? null; };
  const m1 = uniqueBuff('ab:xiMark', 'buff:enemy_xi_mark[a]', nearest);
  const m2a = uniqueBuff('ab:xiMark2[a]', 'buff:enemy_xi_mark[a]', farthest), m2b = uniqueBuff('ab:xiMark2[b]', 'buff:enemy_xi_mark[b]', nearest);
  const marks = [m1, m2a, m2b];
  // the bolt (projectile_enemy_xi_s, AttachToTarget: it reaches the step after it leaves — helpers.js attachShot) strikes its HitBehaviour's range —
  // the TileSelector's two boxes about it ("伤害无视迷彩" `_ignoreCamouflage`, no 无视无法选择: an area selection)
  const crossAt = (/** @type {Battle} */ b, /** @type {Unit} */ e, /** @type {{ t: Unit, x: number, y: number, r: number, c: number }} */ p) => {
    const on = p.t.alive && p.t.deployed;
    const at = on ? { x: p.t.x, y: p.t.y, r: p.t.tileR, c: p.t.tileC } : p;
    b.fx('telegraph', { x: at.c, y: at.r, r: XI_CROSS_REACH, kind: 'xiCross', tiles: 'plus', id: e.id });
    attachShot(b, e, on ? p.t : at, cross && cross.proj, (x, y) => { for (const u of alliesInBoxes(b, e, x, y, XI_CROSS_BOXES)) hurt(b, e, u, e.s.atk * ((cross && cross.bb.atk_scale) ?? 1), 'arts'); });
  };
  /** @param {AbSkill} s @returns {AbFn} */
  const burst = (s) => (b, e) => {
    const dur = s.bb.duration ?? 0, r = s.bb.range_radius ?? 0;
    b.fx('telegraph', { x: e.x, y: e.y, r, dur, kind: 'breakFree', id: e.id });
    // its client barrier: BuffDuringCasting adds the three layers enemy_xi_s2[shield][a] / [b] / [c], each a copy of the
    // skill's blackboard with the whole `dynamic`, absorbing physical and arts damage (BlockDamage PHYSICAL_AND_MAGICAL) in
    // the order they were added — 3 × 2500 = PRTS 「可吸收7500物理/法术伤害的屏障」 (docs/rules/sim.md 「리더 방벽 층 셋」).
    // Only the last layer's break (enemy_xi_s2[shield_last] → InterruptEnemyAbility) stops the burst — and the cast: “自在”
    // channels the skill the barrier's duration (its MeleeAttack `_timeMode` 3 `duration` with a ThreePartChannelingAnimation,
    // content/enemies.js castLength), standing without a normal attack, until it bursts or the cast is cut.
    // Each layer's ON_TAKE_DAMAGE BlockDamage has `_specifyBlockEffect` enemy_xi_skill_02_buff_hit, and the last one's
    // (enemy_xi_s2[shield_last]) break plays enemy_xi_skill_02_buff_03 (`blockFx`: fx 'parry', damage.js absorbShields).
    // The layers last the cast (BuffDuringCasting, cleared as it finishes); the burst is the ability's spell (blast, below).
    for (const l of XI_LAYERS) b.addBuff(e, { key: `ab:xiShield[${l}]`, duration: dur, shield: s.bb.dynamic ?? 0, shieldType: ['phys', 'arts'],
      visible: true, fxTag: `buff:enemy_xi_s2[shield][${l}]`, blockFx: true,
      // the last layer broken: shield_last's ON_TAKE_DAMAGE goes on from its FinishBuff to InterruptEnemyAbility at once
      // (damage.js absorbShields `onBreak`; the layer itself ends at its next buff check); cleared unbroken by its
      // knock-out (removeBuff): the cast ends too
      onBreak: l !== 'c' ? null : (/** @type {BuffTick} */ { battle }) => interruptEnemyCast(battle, e),
      onRemove: l !== 'c' ? null : (/** @type {BuffTick} */ { battle, buff }) => { if (buff.shield > 0 && e.alive) interruptEnemyCast(battle, e); } });
  };
  // the burst: the MeleeAttack's spell at Skill_02_End's attack event — the channel's last 0.667 s clip, its frame 0.367 s, so
  // 0.3 s before the barrier's `duration` ends (`atStrike`, content/enemies.js castStrikeAt; until 2026-11-20 as the last
  // layer expired), none when the barrier broke or the cast was cut first
  /** @param {AbSkill} s @returns {AbFn} */
  const blast = (s) => (b, e) => {
    if (!e.findBuff('ab:xiShield[c]')) return;   // (its break ends the cast; this holds for a cast outside the attack slot too)
    const r = s.bb.range_radius ?? 0;
    b.fx('explode', { x: e.x, y: e.y, r, kind: 'breakFree', id: e.id });
    for (const u of areaAllies(b, e, e.x, e.y, r)) if (!u.isFlying) hurt(b, e, u, e.s.atk * (s.bb.atk_scale ?? 0), 'arts'); // local patch: PRTS 「所有非飞行我方单位」, client Selector 1
  };
  const re = reborn({
    dur: T(ab, 'reborn.duration') ?? 0, invincible: T(ab, 'reborn.invincible') ?? 0, mode: 'Reborn',
    // the 10 s 无敌 after the rebirth is untargetable too: PRTS 无敌 「无法被不同阵营选中」 (upstream #510); opt-in, the engine's
    // `invulnerable` flag stays damage protection only
    invincibleUntargetable: true,
    onKo(b, e) { for (const l of XI_LAYERS) b.removeBuff(e, `ab:xiShield[${l}]`); },
    onReborn(b, e) {
      P.form2 = true;
      m1.stop(b);                        // (Unit.DoReborn's SwitchMode: the Default mode's mark is detached)
      // 攻击力提升 — the client's RebornTalent reborn_up (skulsr_buff_01_start)
      b.addBuff(e, { key: 'ab:xiReborn', persist: true, visible: true, mods: { atkPct: T(ab, 'reborn.atk') ?? 0 }, fxTag: 'buff:reborn_up' });
      if (s2) s2.left = s2.icd;
    },
  });
  // cast with a unit in the burst's circle: its trigger is a SelectorTrigger on the selector the burst takes (`_targetMotion` 1,
  // ground only; the ability itself allows no target, so one that leaves meanwhile does not end it). Until 2026-12-25 cast
  // whoever was near
  /** @param {AbSkill} s @returns {AbFn} */
  const inBurst = (s) => (b, e) => targetsNear(b, e, s.bb.range_radius ?? 0).some((u) => !u.isFlying);
  const s1 = skill(sb, burst(sb), { avail: () => !P.form2, cond: sb ? inBurst(sb) : null, atStrike: sb ? blast(sb) : null });
  const s2 = skill(sb2, sb2 ? burst(sb2) : null, { avail: () => P.form2, cond: sb2 ? inBurst(sb2) : null, atStrike: sb2 ? blast(sb2) : null });
  // a cut cast (a stun, freeze …: content/enemies.js onSkillCut) takes the barrier with it, without the burst — its layers
  // are the skill's BuffDuringCasting, cleared as the cast finishes for any reason (`OnCastFinish` → `_ClearBuffs`)
  const dropBarrier = (/** @type {Battle} */ b, /** @type {Unit} */ e) => { for (const l of XI_LAYERS) b.removeBuff(e, `ab:xiShield[${l}]`); };
  if (s1) s1.onCut = dropBarrier;
  if (s2) s2.onCut = dropBarrier;
  // the marks' skills: priority 1 (above the cross's and the barrier's 0), initial cooldown 0 and `_maxTriggerTime` 1, so
  // each form's first attack slot with a unit on the field casts it once in place of the attack — no clip, `_timeMode` 2
  // with `_cooldown` 0: nothing to stand through, but the main attack's cooldown restarts as it ends
  // (`_resetMainAbilityCdWhenCastEnd`, `_resetCdWaitFirstPeriod`). Until 2026-11-21 neither was cast: the first attack came
  // one interval earlier and no unit was marked.
  const anyone = (/** @type {Battle} */ b, /** @type {Unit} */ e) => groundPicks(b, e).length > 0;
  const k1 = skill(mk, () => { P.marked = true; m1.start(); }, { avail: () => !P.form2 && !P.marked, cond: (b, e) => anyone(b, e) });
  const k2 = skill(mk2, () => { P.marked2 = true; m2a.start(); m2b.start(); }, { avail: () => P.form2 && !P.marked2, cond: (b, e) => anyone(b, e) });
  /** @type {EnemyAbility} */
  const track = {
    tick(b, e) { for (const m of marks) m.tick(b, e); },
    death(c, b) { for (const m of marks) m.stop(b); },
  };
  // 普通攻击进行两次: the second form's attack is a DuoRangedAttack (data/enemies.json `attackAnim.modes.Reborn.duo`) — up to
  // two targets, one target shot twice at once; the engine strikes it (server/sim/ai.js enemyStrike)
  return [re, s1, s2, k1, k2, track,
    // the targets are taken as the cast begins (the RangedAttack's `_selectTargetTiming` 0 — UpdateTargets in CastToTarget) and
    // the bolts leave at the spell: at each while it is alive on the field, else at its spot then
    // (`_emitToInputPosWhenTargetIsInvalid`); until 2026-11-20 taken again at the spell
    skill(cross, (b, e, a) => {
      const l = byDist(b, e);
      const at = (/** @type {Unit} */ t) => ({ t, x: t.x, y: t.y, r: t.tileR, c: t.tileC });
      a.picks = !l.length ? [] : P.form2 && l.length > 1 ? [at(l[0]), at(l[l.length - 1])] : [at(l[0])];   // 额外对最远目标释放
      return { faceTo: l[0] ?? null };   // its CrossAttack turns to the nearest (`_faceToTarget`: its trigger's first; castSkill `face`)
    }, { cond: (b, e) => groundPicks(b, e).length > 0, atStrike: (b, e, a) => {
      const l = /** @type {Array<{ t: Unit, x: number, y: number, r: number, c: number }> | null} */ (a.picks) || [];
      a.picks = null;
      for (const p of l) crossAt(b, e, p);
    } })];
}

/** 锏 · 抵抗; DEF penetration against its blocker; 【速杀】 passes through its blocker hitting those on the way; 【肆虐风雪】
 *  AoE; KO ⇒ second form: stealth, more penetration, double hits, 【瞬息杀机】 at every 25 % HP lost (SP cleared + no attacks
 *  / heals around it). <降雪> absent.
 * @type {AbKit} */
function kitMace(ab) {
  const pen1 = T(ab, 'DefPenetrate.enemy_blkswb_t_2.def_penetrate') ?? 0, pen2 = T(ab, 'DefPenetrate.enemy_blkswb_t_2[reborn].def_penetrate') ?? pen1;
  const cs = { ratio: T(ab, 'ClearSp.hp_ratio') ?? 0, dur: T(ab, 'ClearSp.duration') ?? 0, r: T(ab, 'ClearSp.range_radius') ?? 0 };
  const P = { form2: false, next: 1 };
  const penOn = (/** @type {{ target?: Unit | null }} */ c, /** @type {Unit} */ e) => (c.target === e.blockedBy ? (P.form2 ? pen2 : pen1) : 0);
  // its blocker is hit (PRTS 技能 "对之前阻挡自身的单位造成…"); the others on the way are an area selection (areaSelectable)
  /** @param {{ bb: Record<string, number> }} s @returns {AbFn} */
  const blink = (s) => (b, e) => {
    const bl = e.blockedBy;
    const from = blinkForward(b, e, s.bb.dist ?? 1.5);
    if (!from) return;
    for (const u of b.allies()) {
      if (u !== bl && (segDist(u.x, u.y, from.x, from.y, e.x, e.y) > 0.5 || !areaSelectable(e, u))) continue;
      hurt(b, e, u, e.s.atk * (s.bb.atk_scale ?? 1), 'phys');
    }
  };
  /** @param {{ bb: Record<string, number> }} s @returns {AbFn} */
  const circle = (s) => (b, e) => {
    const r = s.bb.range_radius ?? 0;
    b.fx('explode', { x: e.x, y: e.y, r, kind: 'blizzard', id: e.id });
    for (const u of areaAllies(b, e, e.x, e.y, r)) hurt(b, e, u, e.s.atk * (s.bb.atk_scale ?? 1), 'phys');
  };
  // cast with a target in the circle — the trigger selection (targetsNear: PRTS 选择器 "所有触发选择器通常不无视迷彩"): no
  // airborne (起飞) operator for a ground enemy (§21.22), no unblocking 隐匿 or 迷彩 one
  /** @param {Battle} b @param {Unit} e @param {AbSkill | undefined} s */
  const inR = (b, e, s) => targetsNear(b, e, (s && s.bb.range_radius) || 0).length > 0;
  /** @param {AbSkill | undefined} s @returns {AbFn} */
  const near = (s) => (b, e) => targetsNear(b, e, (s && s.bb.range_radius) || 0)[0] ?? null;
  return [resist(), {
    hitOut(c, b, e) { const p = penOn(c, e); if (c.dmg.isAttack && p > 0) c.dmg.defIgnorePct = Math.min(1, (c.dmg.defIgnorePct || 0) + p); },
    taken(c, b, e) {                                             // 【瞬息杀机】 every hp_ratio of max HP lost (second form)
      if (!P.form2 || !(cs.ratio > 0)) return;
      while (e.alive && e.hpRatio <= P.next - cs.ratio + 1e-9 && P.next - cs.ratio > 1e-9) {
        P.next -= cs.ratio;
        b.fx('explode', { x: e.x, y: e.y, r: cs.r, kind: 'clearSp', id: e.id });
        for (const u of areaAllies(b, e, e.x, e.y, cs.r)) {
          const sk = u.skill;
          if (sk && !sk.noSkill && sk.kind !== 'passive' && !sk.active && sk.spCost > 0) { sk.sp = 0; sk.charges = 0; }   // 清空技力 (stored charges too)
          if (cs.dur > 0) b.applyStatus(u, 'disarm', { duration: cs.dur, source: e });
        }
      }
    },
  },
  // (its second form's double hit is the Reborn mode's MultiMeleeAttack — the engine's (ai.js laterEnemySpells), each hit an
  // attack its hitOut pierces; until 2026-12-13 this kit added a second, non-attack hit at once)
  skill(ab.sk.Blink, blink(ab.sk.Blink || { bb: {} }), { id: 'blink', atStrike: true, cond: (b, e) => !P.form2 && !!e.blockedBy }),
  skill(ab.sk.Blink2, blink(ab.sk.Blink2 || { bb: {} }), { id: 'blink2', atStrike: true, cond: (b, e) => P.form2 && !!e.blockedBy }),
  // (its CircleAttack turns to its trigger's first in the circle as the cast starts — `_faceToTarget`; castSkill `face`)
  faced(near(ab.sk.CircleAttack), skill(ab.sk.CircleAttack, circle(ab.sk.CircleAttack || { bb: {} }), { id: 'circle', atStrike: true, avail: () => !P.form2, cond: (b, e) => inR(b, e, ab.sk.CircleAttack) })),
  faced(near(ab.sk.CircleAttack2), skill(ab.sk.CircleAttack2, circle(ab.sk.CircleAttack2 || { bb: {} }), { id: 'circle2', atStrike: true, avail: () => P.form2, cond: (b, e) => inR(b, e, ab.sk.CircleAttack2) })),
  reborn({
    dur: T(ab, 'Reborn.duration') ?? 0, invincible: T(ab, 'Reborn.invincible') ?? 0, mode: 'Reborn',
    invincibleUntargetable: true,                                // 无敌 = 无法被不同阵营选中, as “自在” (kitXi)
    onReborn(b, e) { P.form2 = true; P.next = 1; b.addBuff(e, { key: 'ab:stealth', flags: { stealth: true }, persist: true }); },
  })];
}

/** 扎罗，“狼之主” · first form: damage taken −30 %, not stunnable, 【溶血骇惧】; KO ⇒ a Reborn.duration s 重生 (its HP refills,
 *  【远古威慑】 slows the units around it) ⇒ second form: ranged double hits within WOLF_RANGE, ATK/ASPD up, invincible at first,
 *  【远古威慑】 still on. 【溶血骇惧】 (PRTS 技能 "使场上最多3名我方单位攻击速度-70，获得无法撤退，逐渐流失生命（从0/秒开始线性递增，在
 *  40秒后达到最大流失速度30%最大生命值/秒），持续时间无限 … 场上存在被此技能影响的单位时狼之主获得静默 … 释放此技能时狼之主记录自身当前
 *  生命值，累计损失20%生命值后解除场上全部我方单位的技能效果"): the FearCage blackboard's attack_speed, hp_ratio (the loss rate
 *  reached at duration_bleed s), hp_ratio_offset (the cure); its SP (the cast's cooldown, spCost s at +1/s [ASSUMED]) stands
 *  still while a unit is caught (静默), each ended effect gives back sp, and the last one starts duration_wait s more of 静默
 *  ("每结束1个技能效果狼之主回复5SP，场上技能效果全部结束时狼之主获得7s静默"). Until 0.1.3 the loss peaked at 5 % [ASSUMED], the buff
 *  ended after 40 s, hp_ratio (30 %) was read as the cure and the cast came every spCost s whatever was caught. Not modelled:
 *  血债账款 / 【狂暴怒嗥】.
 * @type {AbKit} */
function kitWolfLord(ab) {
  const fc = ab.sk.FearCage;
  const P = { form2: false, caught: 0, waitUntil: -Infinity, cast: /** @type {EnemyAbility | null} */ (null) };
  const caught = (/** @type {Battle} */ b) => b.allies().some((u) => u.findBuff('ab:fearCage'));
  const cure = (/** @type {Battle} */ b) => { for (const u of b.allies()) { const d = u.findBuff('ab:fearCage'); if (d) b.removeBuff(u, d); } };
  // afflicted units recover once 扎罗 lost hp_ratio_offset of its HP since the cast: its enemy_wlfmster_damage_record
  // (ON_APPLIED_MODIFIER, as the damage lands — here its `taken`; the 0.1 s tick catches an HP loss) finishes itself, and its
  // end gives every operator enemy_wlfmster_remove_cage, whose FinishBuffsById marks the cage: each cage ends at its
  // operator's next buff check (2026-12-12, 공식 클라에서 확인 — buff templates; until 2026-12-12 at once, in the 0.1 s tick)
  const released = (/** @type {Battle} */ b, /** @type {Unit} */ e) => {
    if (!fc) return;
    const cut = Math.abs(fc.bb.hp_ratio_offset ?? 0.2);
    for (const u of b.allies()) {
      const d = /** @type {BuffRec | null} */ (u.findBuff('ab:fearCage'));
      if (d && d.data.src === e && e.hpRatio <= d.data.hp0 - cut + 1e-9) b.finishBuff(u, d);
    }
  };
  // 【远古威慑】 (a buff aura, auraAllies): no 隐匿 operator, the blocker included, an airborne 起飞 one still — as 深池伙友卫队's
  // the cages still on (theirs): ended effects (cured, knocked out) give back sp each, the last one starts the 静默
  const recount = (/** @type {Battle} */ b, /** @type {Unit} */ e) => {
    let n = 0;
    for (const u of b.allies()) {
      const d = /** @type {BuffRec | null} */ (u.findBuff('ab:fearCage'));
      if (d && d.data.src === e) n++;
    }
    if (P.cast && fc && n < P.caught) {
      /** @type {number} */ (P.cast.left) -= (fc.bb.sp ?? 0) * (P.caught - n);
      if (n === 0) P.waitUntil = b.time + (fc.bb.duration_wait ?? 0);
    }
    P.caught = n;
    return n;
  };
  const awe = (/** @type {Battle} */ b, /** @type {Unit} */ e) => { for (const u of auraAllies(b, e, e.x, e.y, WOLF_AWE_RADIUS)) auraBuff(b, u, 'ab:ancientAwe', 0.2, { aspd: WOLF_AWE_ASPD }, null, true); };
  return [{
    spawn(b, e, a, ab2) {
      ab2.immune = new Set([...(ab2.immune || []), 'stun']);   // 第一形态: 不可被晕眩
      // Modes/M1/Talents/Passive enemy_wlfmster_reduce_damage (enemy_wlfmster_A_buff_01)
      b.addBuff(e, { key: 'ab:wolfGuard', persist: true, visible: true, mods: { dmgTakenMul: 1 - (T(ab, 'Passive.damage_resistance') ?? 0) },
        fxTag: 'buff:enemy_wlfmster_reduce_damage' });
    },
    iv: 0.1,
    tick(b, e, a, dt) {
      if (P.form2) { awe(b, e); return; }                      // 第二形态: 【远古威慑】生效
      if (!fc) return;
      released(b, e);
      const n = recount(b, e);
      if (P.cast && (n > 0 || b.time < P.waitUntil)) /** @type {number} */ (P.cast.left) += dt;    // 静默: its SP stands still
    },
    taken(c, b, e) { if (fc && !P.form2) { released(b, e); recount(b, e); } },
  },
  // 【溶血骇惧】 every spCost s (enemy SP +1/s [ASSUMED]), first form only, never during its 静默. Its cast's start names the
  // unit its channel turns to (`faceTo` — `_faceToTarget`: the input target, the first its trigger's selector
  // `FearCage/Selector` takes: the whole field, any motion, `_postFilter` 4 HATRED_DES; content/enemies.js castSkill)
  P.cast = faced((b, e) => byPriority(e, allTargets(b, e).filter((u) => u.kind === 'op'))[0] ?? null, skill(fc, (b, e) => {
    const l = b.rng.shuffle(allTargets(b, e).filter((u) => u.kind === 'op' && !u.findBuff('ab:fearCage'))).slice(0, fc.bb.max_target ?? 3);
    if (!l.length) return NO_TARGET;
    const ramp = Math.max(1, fc.bb.duration_bleed ?? 40), peak = fc.bb.hp_ratio ?? 0;
    for (const u of l) {
      b.fx('beam', { x: e.x, y: e.y, from: e.id, to: u.id, kind: 'fearCage' });
      // (the cage on the operator is the skill's enemy_wlfmster_fearcage, which carries its effect while it lasts and its
      // ON_BUFF_FINISH effect at the end: `source` + `fxTag` — the tick's silent loss draws none)
      b.addBuff(u, { key: 'ab:fearCage', refresh: 'replace', visible: true, interval: 1, data: { src: e, hp0: e.hpRatio, t0: b.time },
        source: e, fxTag: 'buff:enemy_wlfmster_fearcage',
        mods: { aspd: fc.bb.attack_speed ?? 0 },
        onTick: (/** @type {BuffTick} */ { battle, unit, buff }) => {
          // its 扎罗 gone from the field without a 重生 (leaked, removed): the effect ends, no loss this tick [ASSUMED — no
          // official text; the 重生's onKo cure covers its knock-out]. Until 0.1.3 a leak left it draining for good.
          const src = buff.data.src;
          if (!src || !src.alive || src.removed) { battle.removeBuff(unit, buff); return; }
          const k = Math.min(1, (battle.time - buff.data.t0) / ramp);
          // (silent: enemy_wlfmster_fearcage's BleedingDamagePerSec creates no effect — its CreateEffect is at ON_BUFF_FINISH;
          // docs/rules/fx.md 「효과 없는 주기적 유실」)
          battle.loseHp(unit, unit.s.maxHp * peak * k, { silent: true, source: e });
        } });
    }
  }, { cd: fc ? fc.sp || fc.cd : null, icd: fc ? fc.sp || fc.icd : null, atStrike: true, avail: (b) => !P.form2 && !caught(b) && b.time >= P.waitUntil, cond: (b, e) => allTargets(b, e).some((u) => u.kind === 'op') })),
  // 攻击变为远程二连击: the M2 mode's MultiRangedAttack — the engine's (ai.js laterEnemySpells), the second shot at B_Attack's
  // next OnAttack (0.3 s × the swing's scale later); until 2026-12-13 this kit added a second, non-attack hit at once
  reborn({
    dur: T(ab, 'Reborn.duration') ?? 0, invincible: T(ab, 'Passive2.invincible_time') ?? 0, mode: 'M2',
    invincibleUntargetable: true,                                // PRTS 「获得10s无敌」: 无敌 = 无法被不同阵营选中, as “自在” (kitXi)
    onKo(b, e) {
      cure(b);
      b.removeBuff(e, 'ab:wolfGuard');
      if (e.mem.ab.immune) e.mem.ab.immune.delete('stun');
      // 【远古威慑】 runs from here on (during, then tick): its CommonAbilities/FearAura/Aura holds its range effect on 扎罗
      b.addBuff(e, { key: 'ab:aweAura', persist: true, visible: true });
    },
    during(b, e, a, t) {                                         // 重生期间【远古威慑】生效; its HP refills slowly
      const dur = T(ab, 'Reborn.duration') ?? 1;
      e.hp = Math.max(1, e.s.maxHp * Math.min(1, t / Math.max(TICK, dur)));
      awe(b, e);
    },
    onReborn(b, e) {
      P.form2 = true;
      /** @type {AttackProfile} */ (e.profile).melee = false;
      e.base.rangeRadius = Math.max(e.base.rangeRadius || 0, WOLF_RANGE);
      // the form-2 look enemy_wlfmster_m2_eff (enemy_wlfmster_B_buff_01) from the rebirth's end — the client's BuffToOwner
      // adds it 3 s earlier, as the rebirth's closing clip A_revive_3 starts, which the render draws from its rebirth ability
      // (docs/rules/fx.md: a look only; the ATK and attack-time changes are the second form's Passive2, from the mode switch
      // at the end as here)
      b.addBuff(e, { key: 'ab:wolfRage', persist: true, visible: true, mods: { atkPct: T(ab, 'Passive2.atk') ?? 0, batPct: (T(ab, 'Passive2.base_attack_time') ?? 0) / (e.base.bat || 1) },
        fxTag: 'buff:enemy_wlfmster_m2_eff' });
    },
  })];
}

/**
 * 转译基底·α (PRTS 转译基底·α 天赋; enemy_database talents Passive / Mode_*_Passive / Mode_Fuchou_Anger; skills ChangeToB/C/D):
 * 原始形态 — no attack, every damage instance is cancelled ("受到伤害时取消此伤害"), 失衡免疫, immune to 晕眩/沉睡/寒冷/冻结/浮空/
 * 恐惧. The 4th physical damage instance taken ⇒ 寻仇者, the 4th arts one ⇒ 特战术师 (whoever dealt it, a sourceless one
 * too: the counter's FilterDamageModifer asks the damage type alone), being blocked ⇒ 幽灵 — once ("仅可变化一次").
 * The change is the skill ChangeToB / C / D the talent forces (공식 클라에서 확인 — the prefab, the buff template
 * enemy_mpplai_passive_p0): the trigger clears its 麻痹, and it stands through the cast, whose spell comes at the skill's
 * `_preDelay` (data `skillCast` `pre`, 2 s) and switches the mode. From the trigger to that switch it is 无敌
 * (enemy_mpplai_passive_p0[inv]: neither selected nor hurt by the other side). A cast cut before its spell would end the
 * 无敌 and let the next hit or block start the change again (enemy_mpplai[switch_mode][end]); nothing cuts one here — it is
 * immune to every status that does, and 无敌. docs/rules/sim.md 「변형의 베이스 α의 형태 바꾸기」.
 * Then the form's flat stat changes apply (move speed relative to the data's 1.0, attack interval +N s, 重量等级 +N):
 *   寻仇者 (form B): melee only, physical; ATK +100 % at 50 % HP or less (Mode_Fuchou_Anger.atk; its HpRatioToggleChecker
 *     takes the bound in);
 *   特战术师 (form D): ranged only (the data's 2.4 radius), arts, 2 targets at once, never a flyer (the prefab's ModeD
 *     Attack / Combat selectors `_targetMotion` 1, as the standalone PRTS 特战术师's talent "不会攻击飞行单位" — the translator's
 *     own text "仅进行远程攻击，同时攻击2个目标，造成法术伤害" names no exception);
 *   幽灵 (form C): no stat change, unblockable, no attack (PRTS 转译基底·α "幽灵形态 无属性变化；无法被阻挡" — no attack line,
 *     unlike the armed forms — and the linked PRTS 幽灵 天赋 "不进行普通攻击，无法被阻挡", 攻击方式 不攻击).
 * The armed forms attack through the engine's enemy attack (ai.js enemyAttack, `profile.dmgType`), so attack clips,
 * projectiles and the attack hooks are the normal ones. Before its change ends it cannot be killed at all (damage is
 * cancelled; an HP loss stops at 1 HP) — user report after 0.1.0 (#5): its model never changed (no FORMS clip set), so
 * it died on the manifest's die clip, the 寻仇者's B_Die, from its first-form look; and the v2.5 kit let damage through,
 * so some lineups killed it before either counter reached 4. fx 'phase' {id, kind: translator_fuchou | _shushi | _youling} starts the model's 2 s
 * change clip (render/units.js FORMS). Form letters: B / C / D follow the talents' order Fuchou / Youling / Shushi — C,
 * the only clip set without an attack, is the non-attacking 幽灵 (skills ChangeToB / C / D).
 */
/** 泥岩: the prefab's mode by the charge stacks before an attack (enemy_mdrock_s_1[persistent]). */
const MDROCK_TIERS = /** @type {Readonly<Record<number, string>>} */ (Object.freeze({ 1: 'Tier 1', 2: 'Tier 2', 3: 'Tier 3', 5: 'Tier 4', 6: 'Tier 5' }));

/** 转译基底·α: the client prefab's mode of each form (its skills ChangeToB / C / D). */
const TRANSLATOR_MODES = /** @type {Readonly<Record<string, string>>} */ (Object.freeze({ fuchou: 'ModeB', youling: 'MoveC', shushi: 'ModeD' }));
const TRANSLATOR_SKILLS = /** @type {Readonly<Record<string, string>>} */ (Object.freeze({ fuchou: 'ChangeToB', youling: 'ChangeToC', shushi: 'ChangeToD' }));

/** @type {EnemyKit} */
function kitTranslator(ab, e) {
  const t = (/** @type {string} */ k) => T(ab, k) ?? 0;
  const P = { phys: 0, arts: 0, form: /** @type {string | null} */ (null), done: false, anger: false };
  /** @type {Record<string, string>} */
  const PRE = { fuchou: 'Mode_Fuchou_Passive', shushi: 'Mode_Shushi_Passive', youling: 'Mode_Youling_Passive' };
  const mods = (/** @type {string} */ pre) => ({
    hpFlat: t(`${pre}.max_hp`), atkFlat: t(`${pre}.atk`), defFlat: t(`${pre}.def`), resFlat: t(`${pre}.magic_resistance`),
    moveMul: Math.max(0, 1 + t(`${pre}.move_speed`) / (e.def.moveSpeed || 1)), batPct: t(`${pre}.base_attack_time`) / (e.base.bat || 1),
    massFlat: t(`${pre}.mass_level`),
  });
  const finish = (/** @type {Battle} */ b, /** @type {Unit} */ e2) => {
    if (!e2.alive || P.done) return;
    P.done = true;
    b.removeBuff(e2, 'ab:origin');
    ab.immune = null;
    b.addBuff(e2, { key: 'ab:form', persist: true, visible: true, mods: mods(PRE[/** @type {string} */ (P.form)]) });   // (幽灵's 无法被阻挡: MoveC's `enemy_mpplai_modeC[passive]`, data `unblockable`)
    if (P.form !== 'youling') {
      const melee = P.form === 'fuchou';
      Object.assign(/** @type {AttackProfile} */ (e2.profile), { noAttack: false, melee, dmgType: melee ? 'phys' : 'arts', maxTargets: melee ? 1 : 2 });
      if (!melee) /** @type {AttackProfile} */ (e2.profile).canTarget = (/** @type {Unit} */ u) => !u.isFlying;
      e2.atkCd = 0;
    }
    // the prefab's mode of the form (its ChangeTo* skill): ModeB's melee Combat, ModeD's ranged Attack, MoveC none
    mode(b, e2, TRANSLATOR_MODES[/** @type {string} */ (P.form)]);   // (finish runs after change set the form)
    if (e2.route) e2.route.pts = null;
  };
  const change = (/** @type {Battle} */ b, /** @type {Unit} */ e2, /** @type {string} */ form) => {
    if (P.form || !e2.alive) return;
    P.form = form;
    const dur = /** @type {number} */ (/** @type {NonNullable<typeof ab.sk[string]['cast']>} */ (ab.sk[TRANSLATOR_SKILLS[form]].cast).pre);
    b.removeBuff(e2, 'palsy');   // `_clearPalsyingBuffBeforeTrigger`
    b.addBuff(e2, { key: 'ab:change', duration: dur, persist: true, flags: { noMove: true, invulnerable: true, untargetable: true }, onExpire: (/** @type {BuffTick} */ { battle }) => finish(battle, e2) });
    setForm(b, e2, `translator_${form}`, 'phase', { dur });
  };
  return [{
    spawn(b, e2) {
      b.addBuff(e2, { key: 'ab:origin', persist: true, flags: { noDisplace: true } });
      ab.immune = new Set(TRANSLATOR_IMMUNE);
    },
    hitIn(c, b, e2) {
      if (P.done) return;
      const ty = c.dmg.type;
      if (!P.form) {
        if (ty === 'phys' && ++P.phys >= (t('Passive.phy_max_count') || 4)) change(b, e2, 'fuchou');
        else if (ty === 'arts' && ++P.arts >= (t('Passive.magic_max_count') || 4)) change(b, e2, 'shushi');
      }
      cancelHit(c.dmg);   // enemy_mpplai_passive_p0: CancelModifier UNHURTABLE
    },
    // an HP loss (流失 — no 伤害 instance, so not cancelled: 隐德来希's 心烛 hand-over …) cannot knock it out before its
    // change ends: its original form has no death clip of its own (A_Die_B / _C / _D are the changes) [ASSUMED floor 1 HP]
    killed(c, b, e2) {
      if (P.done) return false;
      e2.hp = Math.max(1, e2.hp);
      return true;
    },
    blocked(c, b, e2) { change(b, e2, 'youling'); },
    tick(b, e2) {
      // 寻仇者: "生命值低于50%时，攻击力+100%" (`_maxHpRatio` 0.5, MathUtil.Between: the bound included)
      if (P.form !== 'fuchou' || !P.done) return;
      const on = e2.hpRatio <= 0.5 + 1e-9;
      if (on === P.anger) return;
      P.anger = on;
      if (on) b.addBuff(e2, { key: 'ab:anger', persist: true, visible: true, mods: { atkPct: t('Mode_Fuchou_Anger.atk') } });
      else b.removeBuff(e2, 'ab:anger');
    },
  }];
}

/**
 * 乌顶巨角卢鲁 · 【角力对决】 (공식 클라에서 확인 2026-11-20 — its prefab, the buff templates `enemy_xdelk_s*`; docs/rules/sim.md
 * 「일반 공격 타이밍」 적의 모드 전환): blocked, it casts `skill` on its blocker, a `duration` s three-part channel (no walk, no
 * normal attack). The spell — Skill_End's attack event — gives the target `enemy_xdelk_s`: ATK × `atk_scale_s` physical, then
 * `Act46SideAvalancheForCharacterFromOutside`, which pushes the operator a tile or, failing that, gives it its event's
 * "more damage and a stun" status — only through that event's own environment system (`env_037_act46side`), which no
 * 卫戍协议 level has, so here it does nothing — and the caster `enemy_xdelk_s[on]`. As the cast ends, for any reason
 * (`enemy_xdelk_s[end]`, ON_CAST_END), a cast that had its spell just drops the mark; one cut before it (a stun, sleep,
 * freeze, 浮空, 失衡, its target dead — `_interuptIfTargetDead`) switches the mode: stunned or asleep `Fail_stun`, else
 * `Fail`. That mode's attack and combat abilities are one always-triggered channel (`Skill_Break` / `Stun` / `Stun_End`, no
 * damage) of `fail_duration2` (4 s) / `fail_duration` (5 s): it stands through it once it can act, and the channel's end —
 * played out or cut — switches back to Default restarting its state machine (`enemy_xdelk_s[to0]`). The skill belongs to
 * Default: its cooldown, restarted at the cut, stands still meanwhile. (Until 2026-11-20 the clash dealt ×2 and stunned the
 * blocker `fail_duration` s, and a cut charge did nothing.)
 * @type {AbKit}
 */
function kitElk(ab) {
  const s = ab.sk.skill;
  const failFor = { Fail: T(ab, 'data.attack@fail_duration') ?? 0, Fail_stun: T(ab, 'data.attack@fail_duration2') ?? 0 };
  /** @type {{ ch: { t: Unit, on: boolean } | null, fail: { until: number | null, dur: number } | null }} */
  const P = { ch: null, fail: null };
  const failing = (/** @type {Unit} */ e) => e.mode === 'Fail' || e.mode === 'Fail_stun';
  // CheckAbnormalFlag STUNNED (a stun, not a freeze or 浮空: their own flags) or CheckAbnormalCombo SLEEPING
  const stunned = (/** @type {Unit} */ e) => !!e.s.flags.sleep || ownStun(e);
  const back = (/** @type {Battle} */ b, /** @type {Unit} */ e) => {
    P.fail = null;
    b.removeBuff(e, 'ab:elkFail');
    mode(b, e, null);
    if (e.form) setForm(b, e, null);
  };
  const k = skill(s, (b, e) => {
    const dur = s.bb.duration ?? 0;
    // (its cond: a living blocker)
    P.ch = { t: /** @type {Unit} */ (e.blockedBy), on: false };
    b.addBuff(e, { key: 'ab:elkCharge', duration: dur + 0.1, visible: true, flags: { disarm: true } });
    b.fx('telegraph', { x: /** @type {Unit} */ (e.blockedBy).x, y: /** @type {Unit} */ (e.blockedBy).y, r: 0.5, dur, kind: 'elkCharge', id: e.id });
    return P.ch.t;   // the cast's target ('enemySkill' tgt): its `_castTargetEffects` enemy_xdelk_buff_03
  }, { cond: (b, e) => !P.ch && !failing(e) && !!(e.blockedBy && e.blockedBy.alive), atStrike: (b, e) => {
    const ch = P.ch;
    if (!ch || !ch.t.alive) return;
    ch.on = true;
    b.removeBuff(e, 'ab:elkCharge');
    b.fx('explode', { x: ch.t.x, y: ch.t.y, r: 0.5, kind: 'elkClash' });
    hurt(b, e, ch.t, e.s.atk * (s.bb.atk_scale_s ?? 1), 'phys');
  } });
  if (!k) return [];
  k.pause = (b, e) => failing(e);
  // the cast's end: played out (it had its spell) or cut (onSkillCut — before the spell: the Fail switch)
  k.onCut = (b, e) => {
    const ch = P.ch;
    P.ch = null;
    b.removeBuff(e, 'ab:elkCharge');
    if (!ch || ch.on || !e.alive) return;
    const m = stunned(e) ? 'Fail_stun' : 'Fail';
    mode(b, e, m, false);                                            // ([end]'s SwitchMode: no _restartFSM)
    P.fail = { until: null, dur: failFor[m] };
    b.addBuff(e, { key: 'ab:elkFail', duration: Infinity, flags: { disarm: true, noMove: true } });
    b.fx('phase', { x: e.x, y: e.y, id: e.id, kind: 'chargeBroken' });
  };
  return [{
    tick(b, e) {
      const ch = P.ch;
      if (ch && !ch.on && !ch.t.alive) interruptEnemyCast(b, e);   // `_interuptIfTargetDead` (→ onCut)
      if (ch && e.castLeft <= 0) P.ch = null;                        // (played out)
      const f = P.fail;
      if (!f) return;
      const busy = e.s.flags.stun || e.hidden || unbalancedNow(b, e);
      if (f.until == null) {
        if (busy) return;
        f.until = b.time + f.dur;                                      // the channel starts once it can act
        // (2026-11-26) the view plays that channel (render/units.js FORMS): Fail's Skill_Break → Stun → Stun_End, Fail_stun's
        // Stun → Stun_End, the end clip ending with it — the mode's hooker excludes Idle / Move / Attack (they play nothing)
        setForm(b, e, /** @type {string} */ (e.mode), 'phase', { dur: f.dur });
        return;
      }
      // a stun / freeze / 浮空 / 失衡 cuts the channel (`_ignorePalsyInterrupt`: not 麻痹) — its end all the same
      if (busy || b.time >= f.until - 1e-9) back(b, e);
    },
  }, k];
}

/** 圆仔's listener buffs (skzjxd_a[face_listener] / [back_listener] / [direction_listener]): their `triggerInterval`, s. */
const YUANZAI_LISTEN = 0.3;

/**
 * 圆仔 · PRTS 天赋 "无法攻击/被阻挡；受到来源于正面的物理和法术伤害-80%；自身始终朝向我方干员数量最多的方向"; its 倒走 and 【炫耀】 "仅用于演出".
 * The client's prefab modes (공식 클라에서 확인 2026-12-10; docs/rules/sim.md 「동글이의 두 모드」): its walk does not turn it
 * (DisableEnemySwitchFaceByMove); it is born facing its way, and every YUANZAI_LISTEN s from the moment its mode attached
 * - the mode's own listener first: in Shield its face against its last step, in Shield_Back along it, switches to the other
 *   mode with a state-machine restart (CheckEnemyFaceAndMoveDir; an almost vertical step decides nothing) — which cuts a
 *   Show cast and starts the new mode's buffs afresh, so nothing else happens that time;
 * - then it faces the side with more deployed operators (FaceToLOrRViaMoreTargets: by tile column, the 隐匿 ones too, an
 *   operator in its own column on neither side; as many on both, or it is stunned, frozen, 浮空 or 束缚: as it is).
 * While Shield_Back lasts ShowTrigger casts Skills/Show every `interval` s (TriggerEnemySkill, its trembling ended first): it
 * stands for the Special clip, its 失衡 over (a forced switch to the attack state); a stunned one (`StunState.CheckSwitchOut`)
 * lets that time pass, one off the field too [ASSUMED: engine internals — the client has it reappear to cast, how
 * its route then goes on is not known].
 * @type {AbKit}
 */
function kitYuanzai(ab) {
  const show = ab.sk.Show, every = T(ab, 'ShowTrigger.interval') ?? 0;
  const S = { px: 0, py: 0, hid: false, born: false, mx: 0, my: 0, next: 0, showAt: Infinity };
  /** @type {EnemyAbility} */
  const cast = { name: 'Show', casts: 0, cd: 0 };   // (no `fire`: only the trigger casts it)
  const face = (/** @type {Battle} */ b, /** @type {Unit} */ e, /** @type {number} */ lr) => {
    if (e.faceLr === lr) return;
    e.faceLr = lr;
    b._ev(['face', e.id, lr]);
  };
  const listen = (/** @type {Battle} */ b, /** @type {Unit} */ e) => {
    const same = Math.abs(S.my) > ALMOST_VERTICAL ? 0 : Math.sign(S.mx) * /** @type {number} */ (e.faceLr);
    const back = e.mode === 'Shield_Back';
    if (same === (back ? 1 : -1)) {
      mode(b, e, back ? null : 'Shield_Back');
      setForm(b, e, back ? null : 'Shield_Back');
      S.showAt = !back && every > 0 ? b.time + every : Infinity;
      return;
    }
    if (e.s.flags.stun || e.s.flags.noMove) return;   // `Entity.FaceTo`, not forced: no turn while stunned, frozen, asleep, 浮空 or 束缚
    let n = 0;
    const col = Math.round(e.x);
    for (const u of b.allies()) if (u.kind === 'op') n += Math.sign(Math.round(u.x) - col);
    if (n) face(b, e, n > 0 ? 1 : -1);
  };
  return [frontGuard(T(ab, 'Weakness.damage_resistance') ?? 0, (b, e, a) => {
    // its last step (`Enemy.lastMoveDirVec`: the walk's, not a push's)
    const dx = e.x - S.px, dy = e.y - S.py, d = hypot(dx, dy);
    const walked = e.moving && !e.hidden && !S.hid && !unbalancedNow(b, e) && d > 1e-5;
    // back on the field: turned to its route's way, forced (`Enemy.OnDisappearChanged`)
    if (S.hid && !e.hidden) face(b, e, routeSide(b, e) || /** @type {number} */ (e.faceLr));
    S.px = e.x; S.py = e.y; S.hid = !!e.hidden;
    if (walked) {
      S.mx = dx / d; S.my = dy / d;
      // born facing its route's way (Enemy.OnBorn → InitFaceTo), before any listener (`Entity.faceSign`: right unless x < 0)
      if (!S.born) face(b, e, S.mx < -1e-6 ? -1 : 1);
      S.born = true;
    }
    if (b.time + 1e-9 >= S.next) {
      S.next = b.time + YUANZAI_LISTEN;
      listen(b, e);
    }
    a.facing = e.faceLr;
  }), {
    spawn(b, e) {
      S.px = e.x; S.py = e.y; S.next = b.time + YUANZAI_LISTEN;
      face(b, e, -1);
    },
    tick(b, e) {
      if (b.time + 1e-9 < S.showAt) return;
      S.showAt += every;
      if (!show?.cast || (e.s.flags.stun && !e.hidden)) return;
      // off the field it comes back where it vanished to cast (`DisappearState.OnExit`); a stun then takes over at once
      b._showHidden(e);
      if (e.s.flags.stun) return;
      e.unbalanceUntil = -Infinity;
      e.palsyUntil = -Infinity;   // `_clearPalsyingBuffBeforeTrigger`
      const dur = castLength(e, show.cast, show.bb);
      enemyCastStand(b, e, dur);
      e.mem.ab.casting = { a: cast, cast: show.cast, until: b.time + dur, open: false };   // (cut: 'enemySkillEnd', enemies.js onSkillCut)
      cast.casts = /** @type {number} */ (cast.casts) + 1;
      b.fx('enemySkill', { x: e.x, y: e.y, id: e.id, ability: 'Show', n: cast.casts, ...castView(e, show, true) });
    },
  }];
}

// ---------------------------------------------------------------------------------------------------------------
// this family's part of KITS (content/enemies.js spreads the parts in this order)

export const LEADER_KITS = /** @type {Readonly<Record<string, EnemyKit>>} */ (Object.freeze({
  // --- bounty (悬赏) leaders with a single form (kitLeaderMisc)
  enemy_1050_lslime: (ab, e) => kitLeaderMisc('enemy_1050_lslime', ab, e),   // “庞贝” · 4 targets, burning DoT, self-blast when blocked, ASPD up below half
  enemy_1500_skulsr: (ab, e) => kitLeaderMisc('enemy_1500_skulsr', ab, e),   // 碎骨 · unblocked grenades (splash + DEF down); ATK up below half
  enemy_1502_crowns: (ab, e) => kitLeaderMisc('enemy_1502_crowns', ab, e),   // 弑君者 · blinks past its blocker
  enemy_1504_cqbw: (ab, e) => kitLeaderMisc('enemy_1504_cqbw', ab, e),       // W · C4 (2 below half)
  enemy_1509_mousek: (ab, e) => kitLeaderMisc('enemy_1509_mousek', ab, e),   // 鼠王 · opening barrier with DEF up; enrage below half
  enemy_1511_mdrock: (ab, e) => kitLeaderMisc('enemy_1511_mdrock', ab, e),   // 泥岩 · stacking ATK, refreshed barrier (+HP/ASPD while up)
  enemy_1513_dekght: (ab, e) => kitLeaderMisc('enemy_1513_dekght', ab, e),   // 腐败骑士 · plus-shaped hits; rage when 凋零骑士 dies
  enemy_1513_dekght_2: (ab, e) => kitLeaderMisc('enemy_1513_dekght_2', ab, e), // 凋零骑士 · 2 targets; rage when 腐败骑士 dies
  enemy_1539_reid: (ab, e) => kitLeaderMisc('enemy_1539_reid', ab, e),       // “复仇者” · ATK up below half; revives once at 50 %
  enemy_2003_rockman: (ab, e) => kitLeaderMisc('enemy_2003_rockman', ab, e), // 迷路的巨像 · long-stun boulder on a non-stunned unit
  enemy_2004_balloon: (ab, e) => kitLeaderMisc('enemy_2004_balloon', ab, e), // 喷气人 · takes off when blocked: 7 s hovering, unblockable, 失衡免疫
  enemy_2005_axetro: (ab, e) => kitLeaderMisc('enemy_2005_axetro', ab, e),   // “遗弃者” · attack stacks, reset after 4 s idle
  enemy_2008_flking: (ab, e) => kitLeaderMisc('enemy_2008_flking', ab, e),   // “墓碑” · operators' ATK/DEF halved; periodic barrier
  enemy_2048_smgrd: (ab, e) => kitLeaderMisc('enemy_2048_smgrd', ab, e),     // “邪魔的利刃” · 国度 ASPD-down around it, ×2.5 inside
  enemy_2050_smsha: (ab, e) => kitLeaderMisc('enemy_2050_smsha', ab, e),     // 陷落雪祀 · cold + 3-target chain
  enemy_2052_smgia: (ab, e) => kitLeaderMisc('enemy_2052_smgia', ab, e),     // 纠缠藤蔓 · every 3rd attack stuns 15 s; fragile after terrain damage

  // --- multi-form leaders and other bounty (悬赏) targets
  enemy_1512_mcmstr: kitUglyThing,                                   // “巨大的丑东西” · melee ×3; KO ⇒ stun blast, fleeing 大祭司 (true HP loss/s)
  enemy_1516_jakill: kitWarden,                                      // 杰斯顿·威廉姆斯 · ranged arts + multi-stun ⇒ killer form (frees prisoners, armour piercing)
  enemy_1517_xi: kitXi,                                              // “自在” · cross arts, 破桎而出 barrier blast ⇒ form 2 (double hits, 2 crosses)
  enemy_1525_blkswb: kitMace,                                        // 锏 · 抵抗, DEF pen, 速杀 blink, AoE ⇒ form 2 (stealth, double hits, SP clear)
  enemy_1535_wlfmster: kitWolfLord,                                  // 扎罗 · −30 % damage, 溶血骇惧 ⇒ 远古威慑 rebirth ⇒ ranged double hits
  enemy_10081_mpplai: kitTranslator,                                 // 转译基底·α · damage cancelled; 4th phys / 4th arts hit or blocked ⇒ 2 s change ⇒ 寻仇者 / 特战术师 / 幽灵
  enemy_10144_xdelk_2: kitElk,                                       // 乌顶巨角卢鲁 · 角力对决 charge on its blocker; cut short ⇒ Fail / Fail_stun stand
  enemy_2085_skzjxd: kitYuanzai,                                     // 圆仔 · unblockable, no attack, front damage −80 %, faces the bigger crowd; walks backwards and shows off
  enemy_2085_skzjxd_2: kitYuanzai,                                   // (鸭爵 strategy) same
  // 失衡 (pushed / pulled by operators)
  enemy_1328_cbjedi: unbalancedBleed,                                // 弧光锋卫 · bleeds while in its 失衡 state
  enemy_10112_ymgds: (ab) => [unbalanced((b, e) => {                 // 冒失的小弟 · stunned after being unbalanced
    const st = T(ab, 'StunAfterUnbalance.stun') ?? 0;
    if (st > 0) b.applyStatus(e, 'stun', { duration: st, source: null });
  })],
  enemy_10138_xdsnow: (ab) => [{
    // enemy_xdsnow_t[wall]: the mode Unbalanced (no attack ability) while 失衡 holds, the first one back as it ends —
    // its attack attaches ready
    // (the way back restarts nothing); the view's death clip follows (render/units.js FORMS 'Unbalanced': Die_2)
    tick(b, e) { const on = unbalancedNow(b, e); if (mode(b, e, on ? 'Unbalanced' : null, on)) setForm(b, e, on ? 'Unbalanced' : null); },
  }, hitsWall((b, e) => {             // 雪孩子 · pushed / pulled into high ground ⇒ hitWall.value damage
    b.fx('explode', { x: e.x, y: e.y, r: 0.4, kind: 'wallHit', id: e.id });
    hurt(b, null, e, T(ab, 'hitWall.value') ?? 0, 'true', { tags: ['wallHit'] });
  })],
  // 拥霜羽兽 · PRTS 天赋 "不会攻击飞行单位"; unbalanced once ⇒ 失去蛋的模式 "不进行普通攻击，不可阻挡，移动速度最终提升至200%" (until
  // 0.1.3 it kept its ranged attack without the egg and stood for each attack clip — ai.js attackStand —, and shot the 炎佑 dragon)
  enemy_10141_xdpeng_2: (ab) => [noAirTargets(), unbalanced((b, e, a) => {
    if (a.done) return;
    a.done = true;
    /** @type {AttackProfile} */ (e.profile).noAttack = true;
    mode(b, e, 'Speed');   // enemy_xdpeng_t[switch] SwitchMode 1: no attack ability
    setForm(b, e, 'Speed');   // Skills/switch's Die_3 (the egg breaks), then Idle_2 / Move_2 / Die_2 (render/units.js FORMS)
    b.addBuff(e, { key: 'ab:noEgg', persist: true, visible: true, mods: { moveMul: 1 + (T(ab, 'speed.move_speed') ?? 0) } });
  })],
}));
