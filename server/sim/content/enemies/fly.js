// server/sim/content/enemies/fly.js — FLY 飞行 kits (auras, 暴鸰, the “萨科塔”, 假想敌：黑云, shells, seeds) and their part of KITS
// (split from content/enemies.js).

import { TICK, PROJECTILE_SPEEDS, ALLY_COLLIDER_RADIUS } from '../../constants.js';
import {
  num, T, hurt, targetsNear, allTargets, areaAllies, areaAlliesInTiles, fieldAllies, byPriority, spawnChildren,
  setForm, expose, shoot, mode, remainingRoute,
  attachShot, atMultiHits, NO_TARGET, inCast
} from './helpers.js';
import { enemyShot, enemyEnds } from '../../ai.js';
import { BUFF_OF, enemyAura, allyAura, selfFear, skill, kitSelfFear, ep } from './archetypes.js';
import { aggroCmp } from '../../targeting.js';
import { hypot } from '../../detmath.js';
/** @import { Battle } from '../../Battle.js' */
/** @import { Unit } from '../../units.js' */
/** @import { AttackProfile } from '../../ai.js' */
/** @import { AbState, AbSkill, AbList, AbFn, AbKit, EnemyAbility, EnemyKit } from '../enemies.js' */
/** @import { BuffTick } from './helpers.js' */
/** @import { Scheduled } from '../../battle/hooks.js' */

// ---------------------------------------------------------------------------------------------------------------
// constants (numbers that exist nowhere in the data)

/** 暴鸰 投弹: the target's tile and its 8 neighbours (PRTS "对目标及其周围八格的我方单位造成100%物理伤害"). */
const BOMB_REACH = 1;

/** 暴鸰 投弹: the bomb leaves on the OnAttack event of the cast's Attack clip (the official battle prefab's Boomb ability:
 *  animKey Attack, `_waitForAttackEvent`; the skeleton's OnAttack is on frame 8 of the 30 fps clip — data/assets.json
 *  hits.Attack 0.267, rounded — so exactly 8 sim ticks). It then flies as projectile_bombd (`_speed` 5 =
 *  PROJECTILE_SPEEDS.droneBomb, homing, `_ignoreCamouflage`). */
export const BOMBD_RELEASE = 8 / 30;

/** 暴鸰 投弹: the cast ends once the bomb has landed and no sooner than this after the release (the Boomb ability:
 *  `_fireAttackFinishWhenProjectileInvalid` 1, `_minPostDelayWhenProjectileInvalid` 0.667, `_waitForAnimEndWhenProjectileInvalid`
 *  0). Then its buff bomb_s (template switch_mode_restart_fsm: mode S1 + the move-speed modifier) — PRTS "技能结束后移速最终
 *  提升至200%"; the cast's end clip is already the bomb-less Idle_2 (`_endAnimKey`). */
export const BOMBD_POST_DELAY = 0.667;

/** 帝国炮火先兆者 shell (PRTS 天赋 of both 先兆者 "普通攻击向目标所在位置发射一枚于3秒后命中的弹道，弹道对半径1.2范围内的所有我方单位造成
 *  攻击力100%的无来源物理伤害（此弹道不会强制击中主目标，碰撞无视迷彩）… ※弹道始终使用缓存攻击力"): flight time and the written
 *  blast radius. The landing is a 碰撞 — PRTS 作战机制 §碰撞体积: collider tests are the common way, an ally's collider a
 *  circle of ALLY_COLLIDER_RADIUS — so an ally is hit when its collider touches the 1.2 circle: centre distance ≤ 1.45
 *  (SHELL_REACH), the impact tile and the 8 around it (a diagonal tile centre is √2 ≈ 1.414 away; two tiles, 2, stay
 *  out) — the 3×3 a player saw in the official game (GitHub #364; until 0.2.2 the bare 1.2: the cross only).
 *  [ASSUMED] for this shell (its text names the 碰撞); other content zones keep their point radius (constants.js). */
const SHELL_RADIUS = 1.2, SHELL_REACH = SHELL_RADIUS + ALLY_COLLIDER_RADIUS;

/** 假想敌：黑云 抓取: the blackboard radius counts ×2.5 (PRTS "2.5倍可变半径": range_radius 1.5 → 3.75), at most 3 prey,
 *  "短暂延迟后" the 延迟吞噬 lands (at the ability's spell: kitBlackCloud); its SP (= 全弹发射 hits) caps at the data's spData.maxSp. */
const GRAB_RADIUS_SCALE = 2.5, GRAB_MAX_PREY = 3;

/** 枯朽萃聚使徒 BornBugs (prefab Skills/BornBugs: its BuffToOwner gives enemy_wdarft[skill] at the ability's spell, ON_SPELL_ON):
 *  the template's ON_BUFF_START runs three SummonEnemiesFollowMyRoute nodes, one 枯朽之种 each (`_summonCount` 1, the buff's
 *  blackboard holds only `enemy_key`) — PRTS "召唤数个枯朽之种". Each waits `_delayTime` (no `_useRandomDelay`) and stands at the
 *  使徒's map position when the node ran (`_useMapPosition`) + its `_offset` in map x (`_useOffsetForEach` off: added once;
 *  `_randomOffsetBound` 0: no jitter) — Nodes.SummonEnemiesFollowMyRoute.Execute, checked against the official client. */
const BUGS_OFFSETS = Object.freeze([1, 0, -1]), BUGS_DELAY = 0.7;
/** …and gives each seed `_buffToEnemy` enemy_wdarft[summon_fx] (LIMITED `lifeTime` 1 s, overrideEffectKey
 *  enemy_wdarft_skill_summon — drawn from the 使徒's binding, render/fxstatus.js wantedStatusFx bySrc). */
const BUGS_FX_LIFE = 1;

// ---------------------------------------------------------------------------------------------------------------
// kits

/** 远眺: knocked out ⇒ 暴露 on every ally within r — PRTS 天赋 "（可被沉默；无视其可选性）": 隐匿 / untargetable ones too. The fx names
 *  its talent buff's ON_OWNER_KILLED moment (`buff`, `ev` 3: render/fxgame.js ebuffSwitch plays the CreateEffect enemy_hummbd_die_02
 *  on it, then this CreateBuffInCircleRange). @type {AbKit} */
function kitExposeOnDeath(ab) {
  const dur = T(ab, 'Expose.weak[limit]') ?? 0, scale = T(ab, 'Expose.damage_scale') ?? 1, r = T(ab, 'Expose.range_radius') ?? 1;
  return [{ sil: true, death(c, b, e) { if (c.reason !== 'killed') return; b.fx('explode', { x: e.x, y: e.y, r, kind: 'expose', id: e.id, buff: 'enemy_hummbd_t', ev: 3 }); for (const u of b.alliesInRadius(e.x, e.y, r)) expose(b, u, dur, scale); } }];
}

/**
 * 假想敌：黑云 (PRTS): 抓取 (KillOthers, cd 10 / icd 5) "仅半径3.75范围内存在未持有【延迟吞噬】的敌方飞行普通单位时可触发：
 * 选择至多3名满足上述条件的目标，短暂延迟后对其施加4秒【延迟吞噬】：束缚，效果结束时令给予方+1SP，随后强制击杀受予方 ※技能
 * 持续4秒，期间持有束缚" (the nearest prey first [ASSUMED]); 全弹发射 (FireWeapon, cd 10 / icd 5, SP cost 1) "仅全场范围内存在
 * 我方单位时可触发：清空自身SP，进行一次多连击，每击选择全场范围内的1名随机我方单位，对其造成攻击力130%的物理伤害 ※多连击的
 * 连击次数等于本技能消耗的SP数量" — SP (技力上限 spData.maxSp 3) only comes from the grabs.
 * @type {EnemyKit}
 */
function kitBlackCloud(ab, e) {
  const k = ab.sk.KillOthers, f = ab.sk.FireWeapon;
  const maxAmmo = Math.max(1, num(e.def.raw && e.def.raw.sp && e.def.raw.sp.maxSp, 3));
  const grabR = (k ? num(k.bb.range_radius, 1.5) : 1.5) * GRAB_RADIUS_SCALE;
  const dur = k ? num(k.bb.duration, 4) : 4;
  const isPrey = (/** @type {Battle} */ b, /** @type {Unit} */ e2, /** @type {Unit} */ o) => o !== e2 && o.alive && !o.hidden && o.isFlying && o.def.rank === 'NORMAL' && !o.isBoss && !o.findBuff('ab:devoured');
  const prey = (/** @type {Battle} */ b, /** @type {Unit} */ e2) => b.enemiesInRadius(e2.x, e2.y, grabR).filter((o) => isPrey(b, e2, o));
  return [
    // the prey are taken as the cast starts (`_selectTargetSource` 1); 延迟吞噬 lands at the ability's spell — Skill_1_Begin's
    // attack event, 0.633 s in (content/enemies.js castStrikeAt; until 2026-11-20 0.5 s [ASSUMED]), on those still alive,
    // not at all when the cast is cut before it
    skill(k, (b, e2, a) => {
      const list = prey(b, e2).sort((p, q) => hypot(p.x - e2.x, p.y - e2.y) - hypot(q.x - e2.x, q.y - e2.y)).slice(0, GRAB_MAX_PREY);
      a.prey = list;
      if (!list.length) return;
      b.addBuff(e2, { key: 'ab:grabbing', duration: dur, flags: { bind: true, noMove: true } });   // 技能持续4秒，期间持有束缚
      b.fx('beam', { x: e2.x, y: e2.y, from: e2.id, to: list[0].id, kind: 'devour' });
      return { faceTo: list[0] };   // its KillOthers turns to the nearest prey (`_faceToTarget`; castSkill `face`)
    }, { cond: (b, e2) => prey(b, e2).length > 0, atStrike: (b, e2, a) => {
      const list = /** @type {Unit[] | null} */ (a.prey) || [];
      a.prey = null;
      if (!list.some((o) => o.alive)) { b.removeBuff(e2, 'ab:grabbing'); return NO_TARGET; }
      for (const o of list) {
        if (!o.alive) continue;
        b.addBuff(o, { key: 'ab:devoured', duration: dur, visible: true, flags: { bind: true, noMove: true, disarm: true } });
        b.after(dur, () => {
          if (!o.alive || !e2.alive) return;
          e2.mem.ab.ammo = Math.min(maxAmmo, (e2.mem.ab.ammo ?? 0) + num(k.bb.sp, 1));
          b.kill(o, null);
        }, { owner: e2 });
      }
    } }),
    skill(f, (b, e2) => {
      const hits = Math.floor(e2.mem.ab.ammo ?? 0);
      if (!(hits > 0)) return;
      e2.mem.ab.ammo = 0;
      // each hit is the skill's official projectile (skills FireWeapon.proj — projectile_enemy_acfort_skill, TRACE 10 tiles/s;
      // enemies/helpers.js shoot): the damage lands as it arrives (until 2026-10-10 at the cast). The shots are its Fire
      // MultiRangedAttack's — the buff enemy_acfort[reset_ammo] sets its blackboard `times` from the SP —, the first at
      // Skill_2's event, each next `_triggerDelta` 0.3 × the clip's scale later (skillCast `delta`, atMultiHits), a cut cast
      // ending the rest (until 2026-12-13 all at once)
      atMultiHits(b, e2, f, () => {
        const l = allTargets(b, e2);
        if (!l.length) return NO_TARGET;
        const t = b.rng.pick(l);
        b.fx('beam', { x: e2.x, y: e2.y, from: e2.id, to: t.id, kind: 'fireWeapon' });
        shoot(b, e2, t, f.proj, (tt) => { if (tt && tt.alive) hurt(b, e2, tt, e2.s.atk * num(f.bb.atk_scale, 1), 'phys'); });
      }, { times: hits, atFirst: true });
    }, { atStrike: true, avail: (_b, e2) => (e2.mem.ab.ammo ?? 0) >= Math.max(1, num(f.sp, 1)), cond: (b, e2) => allTargets(b, e2).length > 0 }),
  ];
}

/** @type {AbKit} */
function kitSteal(ab) {
  const n = T(ab, 'DamageOrBullet.attack@minus_bullet') ?? 1;
  return [selfFear(ab), {
    // PRTS “萨科塔之眼” 天赋: "不会攻击飞行单位" (the 炎佑 dragon is one) — a candidate filter (ai.js enemyAttack): its next
    // ground target in range instead
    spawn(b, e) { /** @type {AttackProfile} */ (e.profile).canTarget = (/** @type {Unit} */ u) => !u.isFlying; },
    hitOut(c, b, e) {
      if (!c.dmg.isAttack) return;
      const t = c.target;
      // 攻击时尝试夺走目标1发弹药，若无法夺走弹药则造成高额物理伤害
      if (t.skill && t.skill.active && t.skill.kind === 'ammo' && t.skill.ammoLeft > 0) {
        t.skill.ammoLeft = Math.max(0, t.skill.ammoLeft - n);
        if (t.skill.ammoLeft <= 0) t.skill.end('ammo');
      } else if (/** @type {number} */ (t.trait && t.trait.ammo) > 0) {
        t.trait.ammo = Math.max(0, /** @type {number} */ (t.trait.ammo) - n);
      } else return;
      c.dmg.cancel = true;
      b.fx('steal', { x: t.x, y: t.y, id: t.id, from: e.id });
    },
  }];
}

/** “萨科塔昂首” 【祈祷邀约】 (PRTS "令全场我方单位（不可对空，无视迷彩）获得15s【受邀祈祷】攻击速度-30"): a whole-field skill
 *  selection — every ally but an unblocking 隐匿 / untargetable / sleeping one (fieldAllies; no 无视无法选择) and, 不可对空, a
 *  flying one (the 炎佑 dragon; until 0.2.1 it was slowed too).
 * @type {AbKit} */
function kitRoar(ab) {
  const s = ab.sk.Roar;
  // its units are taken as the cast begins (the ability's `_selectTargetTiming` 0 — UpdateTargets in CastToTarget) and get
  // the buff at the spell if still alive on the field (DoCastOnTargets: ValidAndAlive); until 2026-11-20 taken at the spell
  return [selfFear(ab), skill(s, (b, e, a) => { a.picks = fieldAllies(b, e).filter((u) => !u.isFlying); }, { atStrike: (b, e, a) => {
    const picks = /** @type {Unit[] | null} */ (a.picks) || [];
    a.picks = null;
    b.fx('telegraph', { x: e.x, y: e.y, r: 99, kind: 'roar', id: e.id });
    for (const u of picks) if (u.alive && u.deployed) b.addBuff(u, { key: 'ab:roar', duration: s.bb.duration ?? 0, refresh: 'extend', mods: { aspd: s.bb.attack_speed ?? 0 }, visible: true });
  } })];
}

/**
 * 暴鸰 (PRTS): "不进行普通攻击"; 投弹 (boomb, cooldown / initCooldown 1) "仅攻击范围内存在我方单位时可触发：对目标及其周围八格
 * 的我方单位造成100%物理伤害（对主目标造成物理普通伤害，对溅射目标造成物理溅射伤害，伤害无视迷彩）技能结束后移速最终提升至200%
 * ※此技能仅能触发一次，不可沉默". The official battle prefab (enemy_1040_bombd, read from the client) drops the bomb as a
 * projectile: the cast plays the Attack clip, the bomb leaves on its OnAttack event (BOMBD_RELEASE) and flies to the
 * target (projectile_bombd), and the drone switches to its bomb-less mode (S1, buff bomb_s: the *_2 clips, no bottle).
 * User feedback after 0.1.0 (D4 "炸弹无法正常投放"): the damage used to land in the tick of the trigger while the drone
 * kept its bomb on screen. Now: the drone hovers through its cast; at the release an 'atk' event of kind 'droneBomb'
 * (the client winds the Attack clip up to it and flies the bomb) and setForm 'bombed' (fx 'phase' {kind, form: 'bombed'}
 * — render FORMS: the *_2 clips, which the view starts once the Attack clip is over — the official end clip Idle_2;
 * `e.form` → UnitInfo.form; the client keeps the fx through catch-ups, shared/protocol.js fxForm); on arrival the target (the ranged target by engine priority) takes 100 % ATK and every other ally of
 * the 8 tiles around where it lands 100 % ATK splash (camouflage ignored); a target gone mid-flight: the bomb lands
 * where it was; gone before the release: no drop, as an interrupted cast (docs/rules/sim.md 「타격 때 대상 없음」). The cast ends once the bomb has landed, at least BOMBD_POST_DELAY after the release: move speed
 * ×boomb.move_speed, and it flies on. A stun / freeze / sleep before the release interrupts the cast (Boomb
 * `_immuneStunWhenAffecting` 0, like the other enemy channels here): nothing leaves the drone, it keeps its bomb and casts
 * again after the skill's cooldown (1 s, counted from the interrupt) once it is free and an operator is in range.
 * [ASSUMED] no drop when the drone is dead at the release; the ATK at the release; the hover through the cast (its own
 * hold, `pauseUntil`: the drone has no normal attack — `noAttack` —, so ai.js attackStand, the stand of a ranged enemy
 * for its attack clip, never runs for it; the drop is its only attack-like cast); the
 * bomb-less look from the release (the bomb leaves the drone on that frame of the Attack clip; at the cast end — 1 tick
 * before the clip ends — the client would draw the bomb back for a frame); an interrupted cast does not use up the one
 * trigger (`_maxTriggerTime` 1 — the bomb is still on the drone); a stun after the release does not stop the cast end.
 * @type {AbKit}
 */
function kitBombd(ab) {
  const s = ab.sk.boomb;
  const ms = (s && s.bb.move_speed) || 0;
  const reach = (/** @type {Unit} */ e) => e.base.rangeRadius || 2;
  const land = (/** @type {Battle} */ b, /** @type {Unit} */ e, /** @type {number} */ atk, /** @type {Unit | null} */ t, /** @type {number} */ x, /** @type {number} */ y) => {
    const r = t ? t.tileR : Math.round(y), c = t ? t.tileC : Math.round(x);
    b.fx('explode', { x, y, r: BOMB_REACH + 0.5, kind: 'bomb', tiles: 'box' });
    if (t) hurt(b, e, t, atk, 'phys');
    // the splash on the 8 tiles is an area selection ("伤害无视迷彩", no 无视无法选择): no unblocking 隐匿 ally
    for (const u of areaAlliesInTiles(b, e, r, c, 'box', BOMB_REACH)) if (u !== t) hurt(b, e, u, atk, 'phys', { tags: ['splash'] });
  };
  // the end of the cast (bomb_s): 移速最终提升至200%; it flies on
  const finish = (/** @type {Battle} */ b, /** @type {Unit} */ e) => {
    if (!e.alive) return;
    e.pauseUntil = b.time;
    if (ms > 0) b.addBuff(e, { key: 'ab:bombRun', mods: { moveMul: ms }, persist: true });
  };
  // the cast before its release: { a: the skill ability, rel: the scheduled release }
  let pending = /** @type {{ a: EnemyAbility, rel: Scheduled | null } | null} */ (null);
  // a stun / freeze / sleep before the release: the bomb stays on; the skill re-arms with its cooldown
  const interrupt = (/** @type {Battle} */ b, /** @type {Unit} */ e) => {
    const { a, rel } = /** @type {{ a: EnemyAbility, rel: Scheduled }} */ (pending);   // (only while a cast is pending)
    pending = null;
    rel.cancel();
    e.pauseUntil = b.time;
    a.left = Math.max(TICK, num(s.cd, 1));
  };
  return [
    { spawn(b, e) { /** @type {AttackProfile} */ (e.profile).noAttack = true; },
      tick(b, e) { if (pending && e.s.flags.stun) interrupt(b, e); } },
    skill(s, (b, e, a) => {
      const t = byPriority(e, targetsNear(b, e, reach(e)))[0];
      if (!t) return;
      a.cd = Infinity; a.left = Infinity;                               // 仅能触发一次
      e.skillAnimUntil = -1;           // the cast is drawn through its 'atk' event: the client winds the Attack clip up to it
      // hovers through the cast, until `finish` (bounded: the bomb lands within its projectile's maxAge, 10 s)
      e.pauseUntil = Math.max(/** @type {number} */ (e.pauseUntil), b.time + BOMBD_RELEASE + 10 + BOMBD_POST_DELAY);
      let landed = false, waited = false;
      const done = () => { if (landed && waited) finish(b, e); };
      pending = { a, rel: null };
      pending.rel = b.after(BOMBD_RELEASE, inCast(b, () => {
        if (pending && e.alive && e.s.flags.stun) { interrupt(b, e); return; }  // stunned after this tick's ability pass
        // its target, taken as the cast began, is gone: the cast ends there (its `noT` is not set), the bomb still on the drone
        if (pending && e.alive && !(t.alive && t.deployed)) { interrupt(b, e); return; }
        pending = null;
        if (!e.alive) return;
        const atk = e.s.atk;
        b._ev(['atk', e.id, t.id, 'droneBomb']);
        setForm(b, e, 'bombed');                           // UnitInfo.form: a view built later draws it bomb-less
        mode(b, e, 'S1');                                  // (the prefab's bomb-less mode: no attack ability)
        // (from its Muzzle at the Attack clip's strike to the target's hit point: the skill's `proj.from`, ai.js enemyEnds; at
        // its `_speed`, the kind's speed without the record — render/fx/projectiles.js attack reads the same record)
        b.addProjectile({ from: e, target: t, speed: s?.proj?.speed || PROJECTILE_SPEEDS.droneBomb, visual: 'droneBomb', source: e, hitDead: true, ends: enemyEnds(s?.proj?.from, e, t),
          onHit: (/** @type {{ target: Unit | null, x: number, y: number }} */ c) => { land(b, e, atk, c.target, c.x, c.y); landed = true; done(); } });
        b.after(BOMBD_POST_DELAY, () => { waited = true; done(); }, { owner: e });
      }), { owner: e });
      return { faceTo: t };   // its Boomb turns to the unit it drops on (`_faceToTarget`: its trigger's first; castSkill `face`)
    }, { cond: (b, e) => targetsNear(b, e, reach(e)).length > 0 }),
  ];
}

/**
 * 帝国炮火先兆者 / 中枢先兆者 (PRTS): every normal attack fires a shell at the target's position that lands 3 s later
 * (its projectile's `_delayToStart`: data `proj`) and deals 100 % of the ATK at launch as physical damage without a source to every ally whose collider touches the
 * SHELL_RADIUS circle (SHELL_REACH)
 * (it may miss the target that moved away; "碰撞无视迷彩"). The landing is the shell's area selection (areaAllies of the
 * enemy that fired it: no unblocking 隐匿 ally; the damage stays 无来源). The attack itself is the engine's (cooldown,
 * pause, 'atk' event of kind 'mortar'); the damage is the shell's (ai.js `profile.deferHit`).
 * @type {AbKit}
 */
function kitShell() {
  return [{
    spawn(b, e) { /** @type {AttackProfile} */ (e.profile).deferHit = true; /** @type {AttackProfile} */ (e.profile).shot = 'mortar'; },
    attack(c, b, e) {
      const atk = e.s.atk * (/** @type {AttackProfile} */ (e.profile).atkScale ?? 1);
      for (const t of c.targets) {
        const x = t.x, y = t.y;
        // projectile_enemy_emppnt: an AttachToTarget whose hit comes as it reaches, in the turn after its `_delayToStart`
        // (until 2026-12-11 3 s after the attack). The telegraph and the blast are drawn at the reach: every ally whose
        // centre lies in the circle is hit
        const shot = enemyShot(e), turns = shot?.turns ?? 1;
        b.fx('bombardShell', { x, y, id: e.id, r: SHELL_REACH, t: Math.round(turns * TICK * 1000) / 1000 });
        attachShot(b, e, { x, y }, shot, () => {
          b.fx('bombard', { x, y, r: SHELL_REACH, kind: 'emppnt' });
          for (const u of areaAllies(b, e, x, y, SHELL_REACH)) hurt(b, null, u, atk, 'phys', { isSkill: false, tags: ['shell'] });
        }, { turns });
      }
    },
  }];
}

// ---------------------------------------------------------------------------------------------------------------
// this family's part of KITS (content/enemies.js spreads the parts in this order)

/**
 * 纤核漂游者 (规程's leader wave h07_10; official prefab enemy_1435_dsflys, battle/enm_pfb_17): a flyer whose RangedAttack
 * selector takes the target by `_postFilter` HATRED_DES_HIGHLAND_FIRST (52) — a unit on a high tile first, then 仇恨值
 * (“优先攻击高台单位”) — with neural damage of ATK × `0.attack@ep_damage_ratio` on every hit (the talent's attack blackboard
 * over the ability's `_epDamageRatio` 0.12), and 失衡免疫 (its GeneralAbilities/1 buff dsflys_immune: abnormal flag 8
 * UNBALANCE_IMMUNE).
 * @type {AbKit}
 */
function kitDsflys(ab) {
  const high = (/** @type {Battle} */ b, /** @type {Unit} */ u) => b.grid.tile(u.tileR, u.tileC).height === 'HIGH';
  return [
    ep('neural', T(ab, '0.attack@ep_damage_ratio') ?? 0),
    {
      spawn(b, e) { b.addBuff(e, { key: 'ab:dsflysImmune', persist: true, flags: { noDisplace: true } }); },
      before(c, b, e) {
        const l = targetsNear(b, e, (e.base.rangeRadius || 0) + ALLY_COLLIDER_RADIUS);   // the engine's reach (ai.js enemyAttack)
        if (l.length > 1) c.targets = [l.sort((p, q) => (high(b, q) ? 1 : 0) - (high(b, p) ? 1 : 0) || aggroCmp(p, q))[0]];
      },
    },
  ];
}

/**
 * 枯朽萃聚使徒's BornBugs at its spell (BUGS_OFFSETS): the spot and the route are taken now, the three seeds come BUGS_DELAY
 * later in node order — also when the 使徒 fell meanwhile (`_stopSummonIfHostDead` off), the battle waiting for them
 * (`_managedByScheduler`) — each with the 1 s summon buff from the 使徒.
 * @param {Battle} b @param {Unit} e
 */
function bornBugs(b, e) {
  const route = remainingRoute(e), y = e.y, x = e.x;
  b.after(BUGS_DELAY, () => {
    for (const dx of BUGS_OFFSETS) {
      for (const s of spawnChildren(b, e, 'enemy_1269_nhfly', 1, { route, pos: [y, x + dx], spot: { map: true } })) {
        b.addBuff(s, { key: 'ab:wdarftSummon', duration: BUGS_FX_LIFE, visible: true, source: e, fxTag: 'buff:enemy_wdarft[summon_fx]' });
      }
    }
  }, { holdsBattle: true });
}

export const FLY_KITS =/** @type {Readonly<Record<string, EnemyKit>>} */ (Object.freeze({
  // --- FLY 飞行 (motion is engine; abilities)
  enemy_1017_defdrn: (ab) => [enemyAura(T(ab, 'defup.range_radius') ?? 2.5, 'ab:defdrn', { defFlat: T(ab, 'defup.def') ?? 0 }, BUFF_OF.defUp)],        // 御4 · DEF aura
  enemy_1355_mrfly: (ab, e) => [enemyAura(e.base.rangeRadius || 2.5, 'ab:mrfly', { resFlat: T(ab, 'magdef_add.magic_resistance') ?? 0 })], // 护障 · RES aura
  enemy_1355_mrfly_2: (ab, e) => [enemyAura(e.base.rangeRadius || 2.5, 'ab:mrfly', { resFlat: T(ab, 'magdef_add.magic_resistance') ?? 0 })], // 护障·P · RES aura
  // 寒霜 · ASPD ×(1 + atkSpeedDown.attack_speed) aura on operators: its prefab's frostd_t_attack_speed_down is an
  // ATTACK_SPEED MULTIPLIER (formulaItem 1, max stack 1), as 畸变恶性瘤's — 공식 클라에서 확인 2026-12-19; until then −50 added
  enemy_1042_frostd: (ab) => [allyAura(T(ab, 'defup.range_radius') ?? 2.5, 'ab:frost', { aspdPct: T(ab, 'atkSpeedDown.attack_speed') ?? 0 }, BUFF_OF.delay)],
  enemy_1040_bombd: kitBombd,                                        // 暴鸰 · no normal attack: ONE bomb (target + 8 tiles), then ×2 speed
  enemy_10083_hlbird: kitSelfFear,                                   // “萨科塔之翼” · below half HP: 5 s self-fear, flutters in its tile ×1.5
  enemy_10084_hlegle: kitSteal,                                      // “萨科塔之眼” · fear below half; steals 1 ammo instead of hitting
  enemy_10085_hllevi_2: kitRoar,                                     // “萨科塔昂首” · fear below half; 祈祷邀约 global ASPD −30
  enemy_1407_hummbd: kitExposeOnDeath,                               // 远眺 · death: exposes operators around (damage taken ×1.2)
  enemy_9009_acfort: kitBlackCloud,                                  // 假想敌：黑云 · devours ≤ 3 normal flyers for ammo, fires it all at random allies
  enemy_1112_emppnt: kitShell,                                       // 帝国炮火先兆者 · attacks are shells landing 3 s later (r 1.2)
  enemy_1112_emppnt_2: kitShell,                                     // 帝国炮火中枢先兆者 · same
  enemy_1321_wdarft: (ab) => [skill(ab.sk.BornBugs, bornBugs, { atStrike: true })], // 枯朽萃聚使徒 · spawns 枯朽之种
  // 枯朽之种 · its 自毁 is its normal attack (PRTS 枯朽之种 天赋 「普通攻击结束时，若自身未持有晕眩/冻结/浮空/沉睡，强制击杀自身」·
  // 「攻击弹道飞行速度10」; data: attack radius 2, attackAnim 0.367 s, proj projectile_enemy_nhfly TRACE 10): the engine's ranged
  // attack (wind-up, enemy target order, the official projectile, physical damage on impact even with the seed gone), and
  // the seed dies as the attack ends — nothing is left to target while the shot flies (upstream #611). enemy_nhfly_t
  // [switch_to_die] first switches it to mode DieMode (SwitchMode 1), whose hooker plays Die_2 for Die (render/units.js
  // FORMS 'DieMode'), then InstantKill — killed in its first mode it falls on Die
  enemy_1269_nhfly: () => [{
    attack(c, b, e) {
      const f = e.s.flags;
      if (!e.alive || f.stun || f.freeze || f.levitate || f.sleep) return;
      if (mode(b, e, 'DieMode')) setForm(b, e, 'DieMode');
      b.kill(e, null);
    },
  }],
  enemy_1435_dsflys: kitDsflys,                                      // 纤核漂游者 (规程) · high tiles first, neural on hit
}));
