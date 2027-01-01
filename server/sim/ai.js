// server/sim/ai.js — operator attack loop and enemy AI (route following, blocking, attacks) (DESIGN §5.5).
//
// Operators/tokens: the attack cooldown counts down while on the field (a stun included); when ready, the last swing over
// and a valid target exists the DEFAULT skill trigger is checked ("about to attack"), then a swing starts (the cooldown
// restarts) and strikes at its clip's damage frame with the effective profile (profession profile + active skill
// overrides) — the client's attack ability, attackTiming (docs/rules/sim.md 「일반 공격 타이밍」). Ranged profiles fire
// projectiles; damage applies on impact.
// Enemies: follow compiled route legs (move / wait / disappear / appear). WALK legs follow the official flow field
// of the leg's target (grid.js, research 08 §3.4): each tick the enemy heads for the centre of `next[its current tile]`,
// so it turns as it enters a tile, short of any centre (walkRoute: the client's Enemy._MoveByCursor); the plan is re-read
// when its tile or the grid version changes (obstacles) or content displaces it (route.pts = null). FLY legs fly straight between checkpoints; the
// path always follows `motion` — a hovering (近地悬浮) enemy is an air unit for targeting and blocking (Unit.isFlying)
// but walks the ground. An unblocked enemy touching an ally with free block capacity — within its block radius (0.7071
// ground, 0.8944 air, devices 0.4472) — is blocked when that ally next searches (every 3 ticks, nearest first:
// Battle._searchBlockees, the allies' tick), moving or not (stunned or frozen too: GitHub #232), so an enemy
// overlapping an operator is taken over once its blocker is gone; never one holding 不可阻挡 (恐惧,
// 诱导, 浮空, 沉睡): an enemy falling asleep is let go by its blocker, whose slot frees, and stays where it is until it
// wakes (DESIGN §24.9). Blocked enemies fight their blocker (ranged ones may pick anyone in
// range, blocker first); every blocker whose attack hits enemies — a ranged operator on a melee tile included — may
// always target the enemies it blocks, in range or not, whatever its facing, and targets them first (acquireTargets,
// Battle.blockedTargets; user playtest #6: "阻挡了就一定要能打到"); a heal attack keeps selecting injured allies while
// its unit blocks (PRTS 卫戍协议/帮助 "对于医疗干员（咒愈师分支除外），攻击目标为需要治疗的单位"). An ally target
// (Battle.setAllyTarget: 白铁's 铁钳号·原型机, an enemy-camp summon our operators attack, 嘲讽等级 −2) on the range comes after
// every enemy (acquireTargets) and a ranged attack flies to it like to an enemy.
// Every enemy attack strikes at its clip's damage frame after its swing starts, as an operator's (attackTiming /
// attackWindup; a stun before the frame cuts the swing — enemyAttack, GitHub #187). Unblocked ranged enemies attack allies
// within their radius and stand for each attack's swing — through its wind-up and until it ends — then walk on (attackStand, GitHub #58;
// ATTACK_PAUSE after the strike when no clip is known; 「不停止移动」 attackers never stop); every enemy whose block ends
// after its strike (its blocker stunned by that strike, knocked out, retreated) stands for the rest of the clip too
// (PRTS 状态机: an enemy's COMBAT state ends with its attack, not with its blocker); the candidates pass the
// enemy's own rule (`e.profile.canTarget`) and are ordered
// blocker → taunt → latest deployed (targeting.js sortAllyTargets). An enemy's damage type is its data's unless content
// arms it (`e.profile.dmgType`: 转译基底's forms, whose data never attacks). Reaching the final leg's end = leak — on a
// portal entrance it is a teleport to the far exit and a walk to that side's blue door instead (portalPickup). A `fear`
// (恐惧) status suspends the route: the enemy runs between random checkpoints away from the fear's source (fear.js
// moveFeared; a self-inflicted fear flutters inside its own tile); an `attract` (诱导) status walks it to the status
// point instead (moveAttracted); both re-plan the route when released (恐惧 outranks 诱导).

import { ATTACK_PAUSE, PALSY_STOP, MIN_ANIM_SCALE, ALLY_COLLIDER_RADIUS, MOVE_SCALE, PROJECTILE_SPEEDS, PROJECTILE_SPEED, BOOMERANG_RETURN_SPEED, COLS, CHAIN_RADIUS, TICK } from './constants.js';
import { sortEnemyTargets, sortAllyTargets, canTargetEnemy, canTargetAlly, tileKeyOf } from './targeting.js';
import { castMisses, enterAttack, inCast, leaveAttack, reduceElement, soundsOf } from './damage.js';
import { moveFeared, endFear } from './fear.js';
import { legField, legX, legY, tileKey, steerStep, walkCursor, walkFace, inWallTile, REACH_SQ } from './walk.js';
import { hypot, powi } from './detmath.js';
import { attachShot, eventSteps, lifeTurns, stopSteps } from './projectiles.js';
import { hearStrike, openBareCast, openLinkCast, linkShot, tickLinkCast } from './linkcast.js';
import { shotEnds } from '../../shared/shotFlight.js';
import { allyTurn, strikeTurn, faceOf as deployFace, faceNow, facesDown, turnFace, dirVector, faceWay, enemyLr, NEAR_SQ } from '../../shared/faceTurn.js';
/** @import { Battle } from './Battle.js' */
/** @import { Unit, Swing } from './units.js' */
/** @import { SkillRuntime } from './skills.js' */
/** @import { LegPoint } from './walk.js' */
/** @import { DamageIn } from './damage.js' */
/** @import { Buff } from './battle/status.js' */
/** @import { Profile, ProfiledUnit } from './professions.js' */

/**
 * An attack profile as this file reads it (effectiveProfile: the profession profile with the running skill's attack and
 * targeting overrides), field by field — the profession table's keys, a skill's override keys, a kit's callbacks.
 * @typedef {Profile} AttackProfile
 * One hit of an attack (performAttack → resolveHit): its place in the attack and what the shot carries.
 * @typedef {{ isSkill?: boolean, index?: number, attackId?: number, energy?: number, signal?: string, k?: import('./damage.js').SoundKeys, spot?: boolean,
 *   moment?: string, momentOnVoid?: boolean, cachedAtk?: { atk?: number, atkScaleMul?: number } }} HitInfo
 * What a projectile's `onHit` is called with (projectiles.js).
 * @typedef {{ target: Unit | null, x: number, y: number, projectile?: { cachedAtk?: HitInfo['cachedAtk'] } }} ShotHit
 * A compiled route leg (compileRoute; portalPickup appends more).
 * @typedef {{ patrol?: boolean, final?: boolean } & ({ t: 'move', r: number, c: number, dr?: number, dc?: number }
 *   | { t: 'wait', time: number } | { t: 'disappear' } | { t: 'appear', r: number, c: number })} RouteLeg
 * An enemy's route as it walks it (`Unit.route`, battle/spawns.js): its legs, the leg it is on, that leg's plan (planLeg)
 * and the cached remaining lengths (tailLength).
 * @typedef {{ legs: RouteLeg[], legIdx: number, pts: Array<{ x: number, y: number }> | null, ptIdx: number,
 *   version?: number, tile?: number, suffix: Float64Array | null, tail?: Float64Array, tailVersion?: number,
 *   waitLeft?: number | null, loops?: Record<number, number> }} RouteState
 */

// ---------------------------------------------------------------------------------------------------------------
// profiles

/**
 * Effective attack profile of an ally unit (base profile + active skill overrides).
 * @param {Unit} u
 * @returns {AttackProfile} (asked of a unit with a profile: its callers check `u.profile` or hold an armed unit)
 */
export function effectiveProfile(u) {
  const base = u.profile;
  const sk = u.skill;
  const ov = sk ? sk.attackOverride() : null;
  const tg = sk ? sk.targetingOverride() : null;
  if (!ov && !tg) return /** @type {AttackProfile} */ (base);
  const p = Object.assign({}, base);
  p.isSkill = true;
  if (ov) {
    for (const k in ov) {
      if (k === 'onHit') p.skillOnHit = ov.onHit;
      else if (k === 'onEachHit') p.skillOnEachHit = ov.onEachHit;
      else if (k === 'beforeEachHit') p.skillBeforeEachHit = ov.beforeEachHit;
      else if (k === 'dmgMul' && typeof ov.dmgMul === 'number') p.skillDmgMul = ov.dmgMul;
      else p[k] = ov[k];
    }
    if (ov.dmgType === 'heal' && !p.heal) p.heal = { mode: 'single' };
    if (ov.dmgType && ov.dmgType !== 'heal' && !ov.heal) p.heal = null;
  }
  if (tg) {
    if (tg.maxTargets != null) p.maxTargets = tg.maxTargets;
    if (tg.priority) p.priority = tg.priority;
    if (tg.allInRange != null) p.allInRange = tg.allInRange;
    if (tg.canHitFly != null) p.canHitFly = tg.canHitFly;
  }
  return p;
}

export { obstacleAvoidForce } from './walk.js';

// ---------------------------------------------------------------------------------------------------------------
// ally attack loop

/**
 * One tick off an attack cooldown. What is left within 1e-9 of 0 is 0 (the engine's timer tolerance, as skills.js
 * `timeLeft`, buff intervals and `every()`): 1 s counted down in thirty steps of 1/30 leaves 2.1e-16 in floating point,
 * which held every attack whose interval is a whole number of ticks — 1 s, 3 s, 4 s … — one tick longer (PR #402; PRTS
 * 作战机制 帧对齐: 1 s is 30 frames). A non-integer count still ends on the tick that crosses 0 (docs/SIM.md §2).
 * @param {number} cd @param {number} dt
 */
export function attackCountdown(cd, dt) {
  const left = cd - dt;
  return left > 1e-9 ? left : 0;
}

/** The ticks between two searches of a target trigger (the client's `SelectorTrigger.SEARCH_TARGET_TICK`; no attack trigger sets its own). */
export const SEARCH_TARGET_TICKS = 3;

/**
 * Whether `u`'s attack trigger may search for a target this tick — a search it then makes, found or not, starts the period
 * over (the client's `SelectorTrigger.Search(false)`: nothing while its `m_findTargetTicker` runs; docs/rules/sim.md
 * 「일반 공격 타이밍」 대상 찾기 주기). Every asker shares it: the attack loop of an operator / summon (`Character._SearchAttackTarget`)
 * and of an enemy (`Enemy.AttackWrapper.SearchTarget`), which ask only once the attack is ready, and the automatic operations
 * (skills.js _searchTarget). A deployment, a spawn and a mode switch attach the trigger anew, ready (`SelectorTrigger.Reset`).
 * @param {Battle} b @param {Unit} u
 */
export function attackSearch(b, u) {
  if (b.tickCount < u.atkSearchAt) return false;
  u.atkSearchAt = b.tickCount + SEARCH_TARGET_TICKS;
  return true;
}

/**
 * One tick of an operator's / summon's normal attack — the official attack ability (the client's `AbilityStandard` /
 * `EasyToStartAbility`, docs/rules/sim.md 「일반 공격 타이밍」): when its cooldown is over and its last swing has ended, a
 * unit with a target starts a swing (startSwing: the targets are taken now, the cooldown restarts from the full interval
 * now — `AbilityStandard.CastToTarget` → `m_cooldownTimer.Reset(true)`); the strike lands `attackTiming().strike` later
 * (its clip's OnAttack frame × the clip scale) and the whole swing (`castLeft`, from its start: `get_postDelay` = the swing
 * length − the time since it started) plays out before the next one. The
 * cooldown runs whenever the unit is on the field, stunned / frozen / asleep too (`Entity.OnTick` ticks every ability of
 * a living entity, `Ability.OnTick` → `m_cooldownTimer.Update`). A stun / freeze / sleep, 缴械, leaving the field or an
 * attack the profile no longer allows cuts the swing (`InterruptIfNot`): no strike, and the cooldown is left as it is —
 * the next swing waits a whole interval from the cut swing's start.
 * The end of each such cast, cut or not, is the unit's ON_AFTER_ATTACK (noteAttackEnd).
 * @param {Battle} b @param {Unit} u @param {number} dt
 */
export function updateAlly(b, u, dt) {
  noteAttackEnd(b, u);   // (a cut from outside since the last tick: a kit, a retreat …)
  tickAlly(b, u, dt);
  if (u.linkCast) tickLinkCast(b, u);
  noteAttackEnd(b, u);
}

/**
 * The end of the attack ability `u`'s attack / combat state started — its whole cast (swing and recovery) played out, or
 * cut before or after its strike (a stun, 缴械, a Skill-state cast, a mode switch whose ability interrupts on detach), or
 * its targets gone at the strike: the client's `Character.OnAfterAttack`, which `AttackState._StartAttack` /
 * `CombatState._StartAttack` call from the cast's finish callback whatever the finish reason (its skill slot, talents,
 * then every buff's ON_AFTER_ATTACK). `u.attackEndAt` keeps the time (content/bonds/addon/battle.js: 기습's no-attack
 * time); `lastAttackAt` stays the strike's. A kit's own attack (Battle.forceAttack) or a Skill-state skill's hits are no
 * such cast.
 * @param {Battle} b @param {Unit} u
 */
export function noteAttackEnd(b, u) {
  if (u.atkCast && !(u.castLeft > 0)) { u.atkCast = false; u.atkCastSkill = false; u.attackEndAt = b.time; cutEndSound(b, u, true); }
}

/**
 * `u`'s attack ended before its length, so the end sound its 'swing' event announced for then (the profile's `endK`) is wrong: the
 * event 'swingCut' takes it back. `sounds`: the cast ended with its finish (`FinishIfNot` → `AbilityStandard.OnCastEnd`, whose
 * ON_ABILITY_END asks no finish reason: a stun, 缴械, a Skill-state cast, leaving the field — `AttackState.OnExit`), so it sounds
 * now; else it was cleared in silence (`CleanupForNextCast`: a mode switch). Nothing to say for a cast that played out.
 * docs/rules/audio.md 「기물 오퍼레이터의 남은 재능·스킬 소리」.
 * @param {Battle} b @param {Unit} u @param {boolean} sounds
 */
export function cutEndSound(b, u, sounds) {
  const end = u.atkEndK;
  if (!end) return;
  u.atkEndK = null;
  if (b.time < end.at - 1.5 * TICK) b._ev(['swingCut', u.id, end.k, sounds ? 1 : 0]);   // (within a tick of it: its own end)
}

/** updateAlly's tick. @param {Battle} b @param {Unit} u @param {number} dt */
function tickAlly(b, u, dt) {
  if (u.alive && u.deployed && !u.hidden) {
    // (the stats first: a changed interval re-times the cooldown before this tick counts it — units.js _recalc)
    if (u._dirty) u._recalc();
    // a mode switch (a skill with an attack mode of its own starts or ends) detaches the old mode's attack ability and
    // attaches the new one's, its own cooldown ready (`Unit.SwitchMode` → `UnitMode.OnInactivate` / `OnActivate` →
    // `Ability.Attach` → `Ability.Reset`: `PeriodicTimer.Reset(cooldown, false)`) and not casting: the attack state asks
    // only it (`AttackState.OnTick` → `Character.get_attack` → `Ability.get_isReady`), so neither the old cooldown nor the
    // old swing's recovery is waited for. The old swing is gone, its strike with it, whether or not the switch restarts the
    // state machine: `Ability.DoDetach` always clears the ability for its next cast (`CleanupForNextCast`: its coroutines
    // stopped, its cast targets dropped). Only an ability that interrupts on detach (`det`: `_interruptAbilityOnDetach` →
    // `InterruptIfNot`) ends its cast before that, with its finish callback — the unit's ON_AFTER_ATTACK (noteAttackEnd),
    // the projectiles it waits for (linkcast.js); any other is cleared in silence, its projectiles flying on
    const mode = attackModeOf(u);
    if (mode !== u.atkMode) {
      if (u.atkMode !== undefined) {
        const old = u.atkCombat && u.atkMode?.combat ? u.atkMode.combat : u.atkMode;
        if (!old?.det) {
          cutEndSound(b, u, false);
          u.atkCast = false;
          u.atkCastSkill = false;
          if (u.linkCast && !u.linkCast.skill) u.linkCast = null;
        }
        cutAllySwing(u);
        u.atkCd = 0;
        u.atkCdAlt = 0;
        u.atkSearchAt = 0;
        u.atkCombat = false;
        if (restartsFsm(u, u.atkMode, mode)) u.atkSpell = 0;
      }
      u.atkMode = mode;
      u.atkModeAt = b.time;
    }
    if (u.atkCd > 0) u.atkCd = attackCountdown(u.atkCd, dt);
    if (u.atkCdAlt > 0) u.atkCdAlt = attackCountdown(u.atkCdAlt, dt);
    if (u.castLeft > 0) u.castLeft = attackCountdown(u.castLeft, dt);
    // the last bullet's cast is over (played out or cut): the skill ends, the next tick attacks in the mode it leaves
    if (u.skill?.ammoSpent) { u.skill.end('ammo'); return; }
  }
  if (u.blocking.length) enforceBlockCapacity(b, u);
  // (a stun / freeze / sleep also ends a Skill state — the client's `SkillState.OnTick`: no `canUseAbility` → IDLE)
  // — not before the spell of a cast the prefab protects until then: skills.js keepsState
  if (!u.canAct && u.skill?.keepsState) return;
  if (!u.canAct || !u.profile) { cutAllySwing(u); u.skillStateUntil = 0; u.atkSpell = 0; u.atkIdleAt ??= b.time; u.idleNext = true; u.stateCut = u.skill?.activations ?? -1; return; }
  // a rangeExtend change (buff added / expired) rebuilds the range — also for units that never attack (auras)
  if (b.rangeChanged(u)) b._refreshRange(u);
  const sk = u.skill;
  let prof = effectiveProfile(u);
  // the Skill state of a skill cast (skills.js _paceInstant, 'state'): its time, then a stage of the cast still to come or a begin
  // clip's last tick (they come in the coroutine turn after this — skills.js resumeCast)
  const timed = /** @type {number} */ (u.skillStateUntil) > b.time + 1e-9 || castGoesOn(u);
  const inSkill = timed || !!(sk?._castStage && !sk._castStage.cut && !(sk._castStage.loose && sk.cast?.mode !== 'state')) || !!sk?._begin;
  // its end and a stun's (`StunState.OnTick`) lead to IDLE, whether the unit may attack then or not (a skill that stops its attacks)
  if (timed) u.idleNext = true;
  else if (u.idleNext && !inSkill) { u.idleNext = false; faceIdle(b, u); }
  if (prof.noAttack || (prof.noAttackUnlessSkill && !(sk && sk.active)) || u.s.flags.disarm) {
    cutAllySwing(u);
    // (the attack / combat state leaves for IDLE at once: `AttackState.OnTick`, `CombatState.OnTick`)
    if (u.atkSpell && !inSkill) faceIdle(b, u);
    u.atkSpell = 0;
    u.atkIdleAt ??= b.time;
    return;
  }
  syncAllyCombat(b, u);
  if (u.swing) {
    // (its strike was due and did not come: the mode it was cast in was gone — allyStrikeTurn)
    if (u.swing.due) cutAllySwing(u);
    else {
      u.swing.left = attackCountdown(u.swing.left, dt);
      awaitStrike(b, u, u.swing);
    }
    return;
  }
  // the born state of a deployment (constants.js BORN_TIME): the client's `BornState` goes to IDLE only when it ends, so
  // no attack starts before — the attack cooldown runs meanwhile
  if (b.time < (u.bornUntil ?? -Infinity) - 1e-9) { u.atkSpell = 0; u.atkIdleAt ??= b.time; return; }
  // in the Skill state no attack until its skill ability ends — the attack cooldown keeps running meanwhile (and the unit has
  // left its attack state)
  if (inSkill) { u.atkSpell = 0; u.atkIdleAt ??= b.time; return; }
  // entering the COMBAT state (from ATTACK, IDLE, or back from a state that left it: a stun, a skill, the born state)
  // casts a first attack only when the combat ability is ready right then (`Character.States.CombatState.OnEnter`: its
  // `get_combat.isReady` → `_NextCombatOrExit(true)`, else nothing — the swing waits for `OnTick`'s
  // `_NextCombatOrExit(false)`): a block found while the combat cooldown runs gives no first attack. (The ATTACK state
  // always does: `AttackState.OnEnter` falls back to IDLE when its cast fails, and IDLE enters it again.)
  if (u.atkCombat && u.atkSpell !== 2 && (u.atkCd > 0 || u.castLeft > 0)) u.atkSpell = 2;
  if (u.atkCd > 0 || u.castLeft > 0) return;
  // a cast waiting for this attack with a target trigger of its own that drops it (skills.js hookSearch): that trigger is
  // the attack search now, and only now — the attack ready, in the idle and the attack state alike; the COMBAT state searches
  // nothing (`CombatState._GetTarget`)
  const hooked = sk && !u.atkCombat ? sk.hookSearch() : null;
  if (hooked === false) { endSpell(b, u); faceIdle(b, u); return; }
  // a 'replace' cast (skills.js): this attack goes out as the skill, with or without a target of the attack's own
  if (sk && sk.replacing) { startReplacement(b, u, sk); return; }
  // an attack group with abilities of its own before the attack (the client's `AbilitySelectableGroup`, its mode's attack
  // trigger an `AlwaysTrigger`): the first that can cast takes the turn, with or without an enemy
  const turn = prof.attackTurn ? prof.attackTurn(b, /** @type {ProfiledUnit} */ (u)) : null;
  if (turn) { startTurn(b, u, turn); return; }
  // (a 秘术师's `canAttack` is its own target rule: false = no valid target — 深靛's bound enemies, 维伊's marked ones; a
  // 猎手's: no round — her attack group's next child, the Reload, takes the turn: noTargetTurn)
  if (prof.canAttack && !prof.canAttack(b, /** @type {ProfiledUnit} */ (u))) {
    const idle = prof.noTargetTurn ? prof.noTargetTurn(b, /** @type {ProfiledUnit} */ (u)) : null;
    if (idle) { startTurn(b, u, idle); return; }
    endSpell(b, u); faceIdle(b, u); if (prof.storeEnergy) storeEnergy(b, u, prof); return;
  }
  // the attack trigger searches every SEARCH_TARGET_TICKS only (attackSearch): a tick between finds nobody
  // (not a CastSkill's cast its kit plays as this attack, `pending`: the skill ability takes its own targets — 打字机's S2 copy)
  const cast = sk && prof.isSkill && sk.pending && !sk.isTimed && sk.cast && sk.cast.mode !== 'replace';
  if (hooked === null && !cast && !u.atkCombat && !attackSearch(b, u)) { endSpell(b, u); faceIdle(b, u); return; }
  // (a heal cast by an ally trigger on its tick — 塞雷娅 S1 急救, skills.js _replaceTick — makes this attack its heal: the
  // profile above is the skill's, with or without an enemy; upstream e86c7c83, GitHub #406)
  let targets = acquireTargets(b, u, prof);
  if (!targets.length) {
    // an attack group whose next child's trigger finds something else than the attack's (the client's
    // `AttackState._NextAttackOrExit` asks the mode's attack trigger, an OR of the children's): that child takes the turn in
    // this same check, so the unit stays in its attack state — 遥's ShieldOnly, 丰川祥子's RangedAlways (noTargetTurn)
    const idle = prof.noTargetTurn ? prof.noTargetTurn(b, /** @type {ProfiledUnit} */ (u)) : null;
    if (idle) { startTurn(b, u, idle); return; }
    endSpell(b, u); faceIdle(b, u); storeEnergy(b, u, prof); return;
  }
  if (sk && sk.onAboutToAttack()) {
    if (sk.replacing) { startReplacement(b, u, sk); return; }
    if (/** @type {number} */ (u.skillStateUntil) > b.time + 1e-9 || sk._begin) { u.atkSpell = 0; u.atkIdleAt ??= b.time; return; }   // a 'state' cast: no attack until its skill ability ends
    prof = effectiveProfile(u);
    if (prof.noAttack || !u.alive) return;
    targets = acquireTargets(b, u, prof);
    if (!targets.length) { storeEnergy(b, u, prof); return; }   // the cast left none (a range change): still this check
  }
  // the main target is an enemy this unit blocks: the client's COMBAT state attacks it with the mode's `_combat` ability
  // (Character._FetchCombatTarget — the first blocked enemy), whose clip the renderer plays (docs/rules/render.md
  // 「Spine 클립 커버리지」 A) — the 7th field, 1. A mode with a `_combat` ability of its own is in that state or not
  // (syncAllyCombat), and its target is that enemy (`CombatState._GetTarget`)
  if (u.atkCombat) {
    const ct = combatTargetOf(u);
    if (ct && targets[0] !== ct) targets = [ct, ...targets.filter((t) => t !== ct)].slice(0, Math.max(1, targets.length));
  }
  const combat = attackRecordOf(u)?.combat ? (u.atkCombat ? 1 : 0) : targets[0] && u.blocking?.includes(targets[0]) ? 1 : 0;
  // the first swing since the unit entered its attack (1) or combat (2) state (attackTiming `first`). Only a mode with a
  // `_combat` ability has a COMBAT state (`Character._FetchCombatTarget` finds no target without `hasCombat`): any other
  // unit attacks the enemies it blocks in its ATTACK state, so a blocked target starts no new spell
  const state = u.atkCombat ? 2 : 1;
  const mode = attackModeOf(u);   // (a skill cast at this check switched it: the cooldown is this mode's)
  // (also after a turn another child of its attack group took, when the group makes a changed child a first attack:
  // `AbilitySelectableGroup._firstAttackIfAbilityChanged` — startTurn `first`)
  const first = u.atkSpell !== state || u.atkChanged || (mode !== u.atkMode && u.atkMode !== undefined && restartsFsm(u, u.atkMode, mode));
  u.atkChanged = false;
  // a first swing from rest — its mode's Idle clip playing (`atkIdleAt`; not a state the switch of its mode restarted mid-attack,
  // whose clip is still the attack's) — opens on the skin's mix clip (attackTiming `rest`)
  const rest = first && u.atkIdleAt != null && b.time + 1e-9 >= u.atkIdleAt;
  // in its attack state the clip playing is the last swing's — its end clip once a swing shorter than the cooldown has played
  // out (`atkEnd`, AbstractAnimatedAbility.OnCastEnd) —, which a mode switch leaves on the track: the new mode's swing opens on
  // the skin's mix clip from it (attackTiming `from`)
  const from = u.atkIdleAt == null ? (u.atkEnd && b.time + 1e-9 >= (u.atkEndAt ?? Infinity) ? u.atkEnd : u.atkClip) : null;
  const face = swingFace(u, targets), faceTo = facingAfter(u, face, targets[0]);
  const t = attackTiming(u, TIMING, first, prof._fortressMelee === false, null, rest, from, b.time - u.atkModeAt, faceTo);
  // an attack a 'replace' cast took over that the kit plays as an attack override (spec.attack): `Character.get_attack` is
  // the registered replacement, the skill ability, so the swing is that ability's (replacementTiming) — not the attack's
  // clip, and no begin clip of the attack's ThreePart component; the cooldown stays the attack interval below
  const repl = replacementTiming(u, prof, sk, faceTo);
  if (repl) { t.strike = repl.strike; t.action = repl.action; t.begun = false; t.scale = /** @type {number} */ (repl.scale); t.from = null; t.event = repl.event; }
  u.atkSpell = state;
  u.atkIdleAt = null;
  u.atkMode = mode;
  u.atkSpellExit = b.time + t.action + (attackClipOf(u)?.esc ?? 0);
  // the clip this swing leaves on the track (unknown — none — for a replace cast's, whose clip is the skill ability's)
  const rec = repl ? null : attackClipOf(u);
  u.atkClip = rec?.clip ?? null;
  u.atkEnd = rec?.end && (t.action + 1e-9 < u.s.interval || rec.esc > 0) ? rec.end : null;
  u.atkEndAt = b.time + t.action;
  u.atkCd = Math.max(u.atkCd, u.s.interval);
  const swingEv = ['swing', u.id, roundMs(t.strike), swingKind(prof)];
  const base = sk && sk.active && sk.spec?.baseClip ? 1 : 0;   // the Default clip while the skill is on (attackClipOf)
  // the 8th field: a first attack (the client's `firstAttack` of this cast, which its cast effects' `_delayIfFirstAttack`
  // reads — render/fxgame.js beginCast) — 1 when it opens on its begin clip, inside the wind-up (render/spine.js swing), 2 without one
  const fa = first ? (t.begun ? 1 : 2) : 0;
  if (face != null) { swingEv.push(base, face); u.faced = true; u.faceTgt = targets[0] ?? null; } else if (base || combat || fa) swingEv.push(base);
  if (combat || fa) { if (swingEv.length < 6) swingEv.push(null); swingEv.push(combat); }
  if (fa) swingEv.push(fa);
  // the 12th field: the clip scale (the clip plays at 1 / scale) of a swing whose strike is not its clip's OnAttack frame
  // (`_waitForAttackEvent` off: the ability's `_preDelay` — 伊芙利特 S2's 炎爆, `Attack` at its own speed, its strike at
  // 1.25 s), which the view cannot fit to the strike (render/spine.js swing); the fields before it are padded
  let offFrame = offFrameScale(repl ? /** @type {SkillRuntime} */ (sk).cast : attackClipOf(u), prof._fortressMelee === false, t.scale);
  // a talent ability the client casts instead of this attack (a mode talent with `_isModeTalent` and `_probKey`: 寒芒克洛丝's
  // 中的 arrow) is chosen as the swing starts: the hook 'swing' sets `signal` — the 9th field, carried by its 'atk' events
  // and its hits' damage (`dmg.signal`). The sounds of that ability come with it (docs/rules/audio.md 「키트가 사건에 싣는 소리 키」):
  // `k` as it starts (this event's 11th field), `strikeK` as it strikes (its 'atk' events' 9th)
  /** @type {import('./damage.js').SoundKeys | null} */
  let k = null, strikeK = null;
  let signal = null, strike = t.strike, action = t.action, swingEvent = !!t.event;
  // the clips the sim timed this swing on that the view cannot pick from its roles — the 13th / 14th fields, as clip names
  // (render/spine.js swing): `clip` the skill ability's of a 'replace' cast's swing (the cast record's clip, `cast.full`'s when
  // the cast spent a full bar: SkillRuntime.castClip — 斥罪 S1 plays Attack or Skill_1_Attack, 锏 S1 Skill_1, not the role's
  // mode clip), `from` the clip on the track whose skin mix clip it opens on (attackTiming `from`: a mode switch)
  let swClip = repl ? /** @type {SkillRuntime} */ (sk).castClip?.clip ?? /** @type {SkillRuntime} */ (sk).cast?.clip ?? null : null;
  let swFrom = t.from ?? null;
  if (b._hooks.swing) {
    // (`clip`: a kit whose cast record names another ability's clip sets it null — the view's role draws the swing)
    /** @type {{ unit: Unit, targets: Unit[], isSkill: boolean, signal: string | null, k: import('./damage.js').SoundKeys | null, strikeK: import('./damage.js').SoundKeys | null, timing: { strike: number, action: number, cooldown: number } | null, clip: string | null }} */
    const c = { unit: u, targets, isSkill: !!prof.isSkill, signal: null, k: null, strikeK: null, timing: null, clip: swClip };
    b.emit('swing', c);
    swClip = c.clip ?? null;
    if (typeof c.signal === 'string' && c.signal) {
      signal = c.signal;
      ({ k, strikeK } = c);
      const pad = [base, null, combat, fa];
      while (swingEv.length < 8) swingEv.push(pad[swingEv.length - 4]);
      swingEv.push(signal);
    }
    // that ability's own clip when it is not scaled to the attack interval (`_timeMode` FROM_ANIMATION): { strike, action, cooldown }, s
    if (c.timing) {
      u.atkClip = null; u.atkEnd = null;
      swClip = null; swFrom = null;
      strike = c.timing.strike; action = c.timing.action; swingEvent = strike < action;
      swingEv[2] = roundMs(strike);
      offFrame = null;
      u.atkCd = c.timing.cooldown;
      u.atkSpellExit = b.time + action + (attackClipOf(u)?.esc ?? 0);
    }
  }
  b._buffCheck(u);   // its buff container's OnAbilityStart (battle/status.js _buffCheck)
  // the 10th field 1: this attack is the one an instant / charges skill waits for (`pending` — its kit strikes the skill's
  // cast as an attack: 鸿雪 S2, 妮芙 S2); the fields before it are filled (base, null, combat, first, signal).
  // A display field: the view sounds that strike as the cast's, a CastSkill without a mode's other attacks as the Default's
  // (public/js/audio.js, docs/rules/audio.md 「스킬 시전 능력 소리」)
  const castSwing = prof.isSkill && sk && sk.active && !sk.isTimed && sk.pending;
  if (castSwing) {
    const pad = [base, null, combat, fa, null];
    while (swingEv.length < 9) swingEv.push(pad[swingEv.length - 4]);
    swingEv.push(1);
  }
  const end = signal ? null : prof.endK;   // AbilityStandard.OnCastEnd's ON_ABILITY_END, as its cast ends (sooner when cut: cutEndSound)
  if (!signal) {
    k = soundsOf(prof.swingK, b, u, prof);   // the sounds an attack of its own starts beside its START cues
    if (end) k = [...(k == null ? [] : typeof k === 'string' ? [k] : k), [end, roundMs(action)]];
  }
  if (k != null || offFrame != null) {
    const pad = [base, null, combat, fa, null];
    while (swingEv.length < 9) swingEv.push(pad[swingEv.length - 4]);
    if (swingEv.length < 10) swingEv.push(0);
    swingEv.push(k);
  }
  if (offFrame != null) swingEv.push(roundMs(offFrame));
  if (swClip || swFrom) {
    const pad = [base, null, combat, fa, null, 0, null, null];
    while (swingEv.length < 12) swingEv.push(pad[swingEv.length - 4]);
    swingEv.push(swClip);
    if (swFrom) swingEv.push(swFrom);
  }
  b._ev(swingEv);
  if (castSwing) sk.attackCastStarts();
  // a 'replace' cast the kit plays as an attack override: its prefab's ON_CAST_START owner effects come as this swing starts
  if (castSwing && sk.cast?.mode === 'replace') sk._call('onCastStart', { targets });
  noteAttackEnd(b, u);   // (the last cast's end, this tick)
  u.atkCast = true;
  u.atkCastSkill = !!castSwing;   // (the skill ability's cast: skills.js _spHeld)
  u.atkEndK = end ? { k: end, at: b.time + action } : null;
  u.castLeft = action;
  // (a harpoon's attack lasts until the harpoons are gone: the mode's own, or the skill ability's of a 'replace' cast)
  const link = castSwing && sk.cast?.mode === 'replace' ? (sk.cast.link ? sk.cast : null) : attackClipOf(u);
  // (a bolt or a shell that plain attacks wait for: no channel, the action and the flight, whichever ends later)
  if (link?.link?.bare) { if (!signal) openBareCast(b, u, link.link, action); }
  else if (link?.link) openLinkCast(b, u, link.link, /** @type {number} */ (link.dur), false);
  // (`noT`: the attack ability's `_allowNoTarget` — of a 'replace' cast taken as an attack override, its skill ability's)
  // `at`: where its main target stands now, for an ability that fires there once that target is gone (`toPos`)
  const at = !repl && t.toPos && targets[0] ? { x: targets[0].x, y: targets[0].y } : undefined;
  startSwing(b, u, { left: strike, event: swingEvent, targets, at, sel: t.sel, noT: repl ? !!sk?.cast?.noT : !!t.noT, isSkill: !!prof.isSkill, signal, k: strikeK, prof }, prof);
}

/**
 * The attack a 'replace' cast took over (the client's `Character.get_attack` → the registered replacement's ability;
 * skills.js): its swing starts like an attack's — the attack cooldown restarts from the full interval now — and plays the
 * skill ability's clip (SkillRuntime.castTiming); its strike is the skill's effect (allyStrike → fireReplacement). A
 * swing cut before the strike (stun, 缴械 …) spends the cast (dropNextAttack: the client ends it as that attack finishes).
 * @param {Battle} b @param {Unit} u @param {SkillRuntime} sk
 */
function startReplacement(b, u, sk) {
  const t = sk.castTiming();
  u.atkMode = attackModeOf(u);
  u.atkCd = Math.max(u.atkCd, u.s.interval);
  // (the cast takes the attack state's turn: the next normal attack is no first attack)
  u.atkSpell = u.atkSpell || (u.atkCombat ? 2 : 1);
  u.atkIdleAt = null;
  u.atkClip = null;   // (another ability's clip: no mix is looked up from it — updateAlly `from`)
  u.atkEnd = null;
  u.atkSpellExit = b.time + t.action;
  noteAttackEnd(b, u);
  u.atkCast = true;   // (`Character.get_attack` is the replacement: the attack state's cast all the same)
  u.atkCastSkill = true;
  u.castLeft = t.action;
  sk.beginReplacement(t.action);
  castFace(b, u, sk.cast, sk);
  sk.castTiming(t);   // (the strike is the event of the side it has turned to; the action stays: clipSide)
  const event = !!t.event;
  // the owner-side effects its prefab gives as the skill ability's cast starts (BuffToOwner / ActionToOwner on
  // ON_CAST_START, the kit's onCastStart — 伺夜 S1 / S2's DP and pack effects): now, not at the strike (fireReplacement →
  // onStart / onStrike). A swing cut before its strike keeps them (docs/rules/sim.md 「즉발 스킬의 시전」)
  sk._call('onCastStart');
  startSwing(b, u, { left: t.strike, event, targets: null, sel: 0, isSkill: true, replace: sk, prof: null }, effectiveProfile(u));
}

const REPL_T = { action: 0, strike: 0, cooldown: 0, scale: 1 };

/**
 * The timing of the attack an instant / charge 'replace' cast took over when its kit plays it as an attack override
 * (`spec.attack`, the profile's `isSkill`; the swing that the cast waits for — `pending`): the client's `Character.get_attack`
 * returns the registered replacement (`ReplacementSkill.ApplyModification` → `Character.RegisterReplacement`), so the attack
 * state casts the skill ability, timed by its own `_timeMode` / clip / `_maxAnimScale` / `_waitForAttackEvent` / `_preDelay`
 * (`AbstractAnimatedAbility.UpdatePlaybackSpeed`, `DoAttach`: SkillRuntime.castTiming — 伊芙利特 S2's 炎爆 `_timeMode` 1 plays
 * `Attack` 1.3 s at its own speed and strikes at `_preDelay` 1.25 s; 狡狐 S1's `Skill_1` 0.567 s frame). The cooldown is the
 * attack interval all the same (`ApplyModification` matched the skill ability's timer to the attack's — `UpdateCooldownToMatch`).
 * Also when the skill has an attack mode of its own (the data's `attackAnim.skills[i]`: 斥罪 S1, 薇薇安娜 S1, 锏 S1, whose
 * full-SP toggle puts that mode): the swing is still the skill ability's, its key renamed only by the mode's hooker
 * (SkillRuntime.castClip — 斥罪's 蓄力 `Attack` → `Skill_1_Attack`; 锏's `Skill_1` 1.333 s, not the mode's `Attack`). Null for
 * any other swing.
 * @param {Unit} u @param {AttackProfile} prof @param {SkillRuntime | null | undefined} sk
 * @param {import('../../shared/faceTurn.js').FaceState | null} to its facing once this swing has turned it
 */
function replacementTiming(u, prof, sk, to) {
  if (!prof.isSkill || !sk || !sk.active || sk.isTimed || !sk.pending || sk.cast?.mode !== 'replace' || sk.cast.time == null) return null;
  return sk.castTiming(REPL_T, to);
}

/**
 * The clip scale of a swing timed by record `rec` (an attack record, or a skill ability's `cast`) when its strike is not
 * the clip's OnAttack frame (`wait` off: `_preDelay`), else null — the 'swing' event's 12th field. A record that plays no
 * clip (`noClip`) has none.
 * @param {Record<string, any> | null | undefined} rec any: a data record @param {boolean} ranged @param {number} scale
 */
function offFrameScale(rec, ranged, scale) {
  const r = ranged && rec?.ranged ? rec.ranged : rec;
  if (!r || r.noClip || !(r.dur > 0) || !(r.wait === 0 || r.wait === false)) return null;
  return scale > 0 ? scale : null;
}

/**
 * A turn of the attack another ability of the unit's attack group takes (a profile's `attackTurn`; the client's
 * `AbilitySelectableGroup._DoCastInternal`: the first config that can cast): a swing like an attack's — the group's own
 * cooldown, which is the attack interval, restarts as it is cast (`ResetCooldown(true)`; the children are ready again as it
 * ends, `_clearInternalCooldownWhenFinish`), and the ability's clip is scaled to that interval as the attack's is. Its strike
 * is `turn.strike` (allyStrike); a stun, 缴械, a Skill-state cast or leaving the field cuts it before that as it cuts an
 * attack. A turn with a `time` of its own (an ability not timed by the attack interval: 猎手's Reload, `_timeMode` 1) lasts
 * that long, and the group's cooldown is that ability's while it casts (`_updateCooldownBySubAbilityCooldownDuringCasting`),
 * which its profile keeps — `atkCd` is left as it is. A turn with `first` makes the next attack a first attack
 * (`_firstAttackIfAbilityChanged`: the group's last child was another).
 * @param {Battle} b @param {Unit} u @param {import('./units.js').AttackTurn} turn
 */
function startTurn(b, u, turn) {
  const own = turn.time ? null : attackTiming(u, TIMING, false, false, turn.clip ?? null);
  const { strike, action } = /** @type {{ strike: number, action: number }} */ (turn.time ?? own), event = !!own?.event;
  u.atkMode = attackModeOf(u);
  u.atkSpell = u.atkSpell || (u.atkCombat ? 2 : 1);
  u.atkChanged = !!turn.first;
  u.atkIdleAt = null;
  u.atkClip = null;   // (another ability's clip: no mix is looked up from it — updateAlly `from`)
  u.atkEnd = null;
  u.atkSpellExit = b.time + action;
  if (!turn.time) u.atkCd = Math.max(u.atkCd, u.s.interval);
  noteAttackEnd(b, u);
  u.atkCast = true;
  u.atkCastSkill = false;
  u.castLeft = action;
  turn.start?.({ strike, action });
  startSwing(b, u, { left: strike, event, targets: null, sel: 0, turn }, effectiveProfile(u));
}

/**
 * Where a swing turns its unit as it starts (the client's `AbstractAnimatedAbility.OnCastStart` → `DealWithFaceDirection`,
 * the attack ability's flags — data `attackAnim.face`, tools/local-extract/attack_timing.py): its main target's id
 * (`_faceToTarget`, `_faceToFirstCastTarget`; also when the ability was not read [추정]), 'D' its deploy direction
 * (`_faceToDefault`), 'F' its front (`_faceToFront`), null none (an attack on everything in range: 莫斯提马, 白面鸮). The
 * renderer turns the model (render/face-turn.js, docs/rules/render.md 「공격 방향」); the sim's targeting never depends on it.
 * @param {Unit} u @param {Unit[]} targets
 */
function swingFace(u, targets) {
  // an attack a 'replace' cast took over that the kit plays as an attack override (spec.attack): the skill ability's flags
  const sk = u.skill;
  const f = sk && sk.pending && sk.cast?.mode === 'replace' && sk.cast.time != null ? sk.cast.face ?? 1 : attackClipOf(u)?.face ?? 1;
  return faceOf(f, targets[0]);
}

/**
 * The turn of facing flag `f` (swingFace) with main target `t`: its id, 'D', 'F' or null.
 * @param {number} f @param {Unit | null | undefined} t
 */
const faceOf = (f, t) => (f === 1 || f === 4 ? t?.id ?? null : f === 2 ? 'D' : f === 3 ? 'F' : null);

/**
 * A skill ability is cast (a 'replace' cast's attack starts — startReplacement —, a CastSkill casts its ability —
 * skills.js activate): the unit turns by the ability's flags (`cast.face`, tools/local-extract/skill_cast.py; absent = 1)
 * as it starts (the client's `AbstractAnimatedAbility.OnCastStart` → `DealWithFaceDirection`), event ['face', unit, turn]
 * with turn as a swing's (swingFace). `_faceToTarget` (1) turns to the ability's input target: a CastSkill casts it
 * `CastDirectly` at the unit's own place when it has no `_trigger` (`cast.aimSelf`, groups below it too), so nothing turns;
 * with one, `CastToTarget(_trigger.target)` — `skill` (its SkillRuntime) .aimTarget(): the trigger's (or an
 * AbilitySelectableGroup config's) selector target; the unit itself (a self selector) turns nothing (`Entity.FaceToTarget`'s
 * 0.2-tile threshold). A selector the engine does not model takes the target its attack would take now
 * [추정·미조사: docs/rules/sim.md 「스킬 프리팹의 대상 트리거」]; a 'replace' cast's attack goes out at its trigger's target
 * too (`AttackState._GetTarget`: the attack trigger is the replacement's), with no `_trigger` at its attack target. none → no turn.
 * A clip-less skill ability (a buff ability: no `cast.time`) is not called here.
 * `to`: where it turns (castTurn), when the caller had to know before.
 * @param {Battle} b @param {Unit} u @param {{ face?: number, aimSelf?: boolean } | null | undefined} cast
 * @param {import('./skills.js').SkillRuntime | null} [skill] @param {CastTurn | null} [to]
 */
export function castFace(b, u, cast, skill = null, to = castTurn(b, u, cast, skill)) {
  if (!to) return;
  b._ev(['face', u.id, to.turn]);
  u.faced = true;
  u.faceTgt = to.t;
}

/** @typedef {{ turn: number | string, t: Unit | null }} CastTurn the turn of a cast (faceOf) and the target it turns to */

/**
 * Where a skill ability cast now turns its unit (castFace), null nowhere. Turns nothing itself.
 * @param {Battle} b @param {Unit} u @param {{ face?: number, aimSelf?: boolean } | null | undefined} cast
 * @param {import('./skills.js').SkillRuntime | null} [skill] @returns {CastTurn | null}
 */
export function castTurn(b, u, cast, skill = null) {
  if (!u.alive || !u.deployed || !u.canAct) return null;
  const f = cast?.face ?? 1;
  if (f === 1 && cast?.aimSelf) return null;
  const aim = f === 1 && skill ? skill.aimTarget() : undefined;
  if (aim === u) return null;
  const prof = effectiveProfile(u);
  const t = aim !== undefined ? aim : f === 1 || f === 4 ? (prof.noAttack ? null : acquireTargets(b, u, prof)[0]) : null;
  const turn = faceOf(f, t);
  return turn == null ? null : { turn, t: t ?? null };
}

/**
 * Whether the skill ability of a 'state' cast still runs past what `skillStateUntil` times (its first clip, or nothing): a skill that
 * stops the unit's attacks for its whole time by a cast with clips of its own keeps it in the Skill state until it ends, unless a stun
 * ended the state (`stateCut`). The root ability of the nine skill prefabs this picks is cast for as long as the skill runs: a
 * channel (莫斯提马 S2, 星熊 S3, 伊芙利特 S3, 谬因 S2), one attack of many strikes (怒潮凛冬 S3), a shot whose links it waits
 * for (死芒 S2), a sequence group (艾丽妮 S3, 锏 S3, 歌蕾蒂娅 S3) — docs/rules/render.md 「공격 방향」. A cast that only puts
 * buffs on (`cast.frames`) is over at once.
 * @param {Unit} u
 */
function castGoesOn(u) {
  const sk = u.skill;
  return !!(sk?.active && sk.spec?.attack?.noAttack && sk.cast?.mode === 'state' && sk.cast.frames == null && u.stateCut !== sk.activations);
}

/**
 * The unit enters its idle state: it turns back to its deploy direction (event ['face', unit], no turn field) — the client's
 * `Character.States.IdleState.OnEnter` → `TryFaceToIdleDirection`: only when it blocks no enemy (and has an Idle clip),
 * `FaceToDirection(idle)`. The attack state goes there when its attack is ready again and finds no target
 * (`AttackState.OnTick` → `_NextAttackOrExit`: a target lost during the cooldown turns nobody yet), the combat state as
 * soon as it blocks nobody and its cast has played out (`CombatState.OnTick`), a stun and the Skill state as they end.
 * @param {Battle} b @param {Unit} u
 */
export function faceIdle(b, u) {
  u.faceTgt = null;
  if (!u.faced || u.blocking.length) return;
  u.faced = false;
  b._ev(['face', u.id]);
}

/**
 * An operator / summon turns by battle event `e` as the view turns its model (Battle._ev calls this for every 'swing',
 * 'face', 'atk' and 'deploy', recorded or not): the same call, shared/faceTurn.js allyTurn, on its `face` — so the side
 * its shots leave (shotEndsOf, shared/shotFlight.js shotEnds) is the side the view draws and times them from
 * (render/fx/projectiles.js endsOf; docs/rules/sim.md 「투사체의 출발·도착 점」 모델의 앞·뒤와 좌우). A (re)deployment stands it
 * in its deploy direction outright (render/units.js onDeploy → _resetFace; not a unit that only lands, `inPlace`); a unit
 * down, dead, stunned, frozen or asleep does not turn (UnitView.turnTo: the snapshot's STUNNED / FROZEN / SLEEP).
 * @param {Battle} b @param {ReadonlyArray<unknown>} e
 */
export function turnByEvent(b, e) {
  const u = b.unitById(/** @type {number} */ (e[1]));
  if (u && !u.face && u.side === 'enemy') { enemyTurnByEvent(b, u, e); return; }
  if (!u || !u.face) return;
  if (u.walks) { u.face = null; return; }   // (an ally on an enemy model: its walk turns it, as an enemy's — the view keeps no facing)
  if (e[0] === 'deploy') { if (e[2] !== 1) u.face = deployFace(u.dir); return; }
  const f = (u.face = faceNow(u.face, u.dir));
  const o = allyTurn(e, u, b.time, (id) => b.unitById(/** @type {number} */ (id))), was = f.ud;
  if (!o || !canTurn(u)) return;
  applyTurn(f, u, o);
  if (f.ud !== was && u.sideTurnAt !== b.time) { u.sideTurnAt = b.time; u.sideWas = was; }
}

/** Whether `u`'s model turns now (turnByEvent). @param {Unit} u */
function canTurn(u) {
  const fl = u.s.flags;
  return u.alive && u.deployed && !(fl.stun || fl.freeze || fl.sleep);
}

/**
 * Turn facing `f` of unit `u` by a turn allyTurn returned.
 * @param {import('../../shared/faceTurn.js').FaceState} f @param {Unit} u
 * @param {['D', boolean] | ['V', number, number] | ['T', { x: number, y: number }]} o
 */
function applyTurn(f, u, o) {
  if (o[0] === 'D') { const [dx, dy] = dirVector(u.dir); turnFace(f, dx, dy, o[1]); }
  else if (o[0] === 'V') turnFace(f, o[1], o[2]);
  else { const dx = o[1].x - u.x, dy = o[1].y - u.y; if (dx * dx + dy * dy > NEAR_SQ) turnFace(f, dx, dy); }
}

/**
 * The facing of `u` once a swing or cast that starts now has turned it (`turn`: swingFace / castTurn, `t` its main target) — its own
 * `face`, which the 'swing' / 'face' event turns only later (turnByEvent), stays as it is. null for a unit with no such model.
 * @param {Unit} u @param {number | string | null} turn @param {Unit | null | undefined} t
 */
export function facingAfter(u, turn, t) {
  if (!u.face) return null;
  const now = faceNow(u.face, u.dir);
  const o = turn == null || !canTurn(u) ? null : allyTurn(['swing', u.id, 0, 'none', 0, turn], /** @type {Unit} */ (/** @type {unknown} */ ({ face: now })), 0, () => t);
  if (!o) return now;
  const f = { ...now };
  applyTurn(f, u, o);
  return f;
}

/** @typedef {{ dur: number, hit: number | null, begin: number }} ClipSide */
/** @type {ClipSide} */
const SIDE = { dur: 0, hit: null, begin: 0 };

/**
 * The clip length, OnAttack frame and begin clip of record `rec` (an attack record or a skill ability's `cast`) on the side the model
 * of `u` shows — `rec.faces`, tools/build-data.mjs clipFaces; the record's own with none. The client reads a clip off the
 * skeleton that shows (`CharacterAnimator._SwapConfiguration` → `UpdateAnimationData`): the length as the cast starts, before the
 * cast turns it (`UpdatePlaybackSpeed`, by `_animKey` even when the down clip plays), the event of the clip that plays after the turn (`GetAnimKey`; a turn
 * mid-clip carries its track time over, `SyncAnimationState`). The model turns 0.075 s in, before any of those events at the
 * rates a swing plays. docs/rules/sim.md 「전투 코루틴 차례」 보는 쪽의 클립.
 * @param {Unit} u @param {{ dur?: number | null, hit?: number | null, begin?: number, faces?: import('./simdata.js').ClipFaces | null }} rec
 * @param {import('../../shared/faceTurn.js').FaceState | null | undefined} [to] its facing after the turn
 * @param {string} [was] the half (`ud`) it showed as the cast started
 * @returns {ClipSide} a scratch object: read it before the next call
 */
export function clipSide(u, rec, to = u.face, was = u.face?.ud) {
  SIDE.dur = rec.dur ?? 0; SIDE.hit = rec.hit ?? null; SIDE.begin = rec.begin ?? 0;
  const s = rec.faces;
  if (!s || !to) return SIDE;
  if (s.back && was === 'UP') { SIDE.dur = s.back.dur ?? SIDE.dur; SIDE.begin = s.back.begin ?? SIDE.begin; }
  // (a down clip is on the Front skeleton only: playing it turns the model there — `PlayAnimationInternal`)
  if (s.down && facesDown(s.down.by, u.dir, to)) SIDE.hit = s.down.hit;
  else if (to.ud === 'UP' && s.back && s.back.hit !== undefined) SIDE.hit = s.back.hit;
  return SIDE;
}

/**
 * An enemy turns by battle event `e` as the view turns its model (render/face-turn.js faceEvent, the enemy's branch): its
 * swing ['swing', unit, windup, kind, 0, aim, combat, turn] to `aim`, its main target, unless `turn` is set ('F': to its
 * front, enemyFaceFront; 'N' / 'D': nowhere new); a kit's swing with no target named leaves the turn to its strike, and an
 * 'atk' turns it to its target at the strike when no swing did (shared/faceTurn.js strikeTurn); ['face', unit, ±1] an enemy
 * its walk does not turn faces that side. Its casts turn it by content/enemies.js enemyCastTurn.
 * @param {Battle} b @param {Unit} u @param {ReadonlyArray<unknown>} e
 */
function enemyTurnByEvent(b, u, e) {
  const k = e[0];
  if (k === 'face') { if (e[2] === -1 || e[2] === 1) u.bodyLr = e[2]; return; }
  if (k !== 'swing' && k !== 'atk') return;
  if (k === 'swing') u._swingTurn = e.length > 5 || e[7] != null;
  const get = (/** @type {unknown} */ id) => b.unitById(/** @type {number} */ (id));
  const t = k === 'swing' ? (e[7] == null && e[5] != null ? get(e[5]) : null) : strikeTurn(u, e, b.time, get);
  if (t) enemyTurnToward(u, t.x, t.y);
  else if (k === 'swing' && e[7] === 'F') enemyFaceFront(u);
}

/**
 * Enemy `e`'s ability turns it toward point (x, y) as its cast starts (`_faceToTarget`: `Entity.FaceToTarget`, nothing
 * within 0.2 tiles): its body the FOUR_WAYS way (`Enemy.SetBodyDirectionWithPolicy`, DEFAULT_FOUR_WAYS) and its model's
 * left / right (`UnitAnimator.CalculateDirection`) — shared/faceTurn.js faceWay / enemyLr, the view's
 * render/units.js enemyTurnToward. docs/rules/sim.md 「투사체의 출발·도착 점」 적이 쏘는 탄.
 * @param {Unit} e @param {number} x @param {number} y
 */
export function enemyTurnToward(e, x, y) {
  const dx = x - e.x, dy = y - e.y;
  if (!(Number.isFinite(dx) && Number.isFinite(dy) && dx * dx + dy * dy > NEAR_SQ)) return;
  e.bodyWay = faceWay(dx, dy);
  e.bodyLr = enemyLr(dx, dy, e.bodyLr);
}

/**
 * Enemy `e`'s ability turns it to its front (`_faceToFront`: `Entity.FaceToFront` = FaceTo(FOUR_WAYS[faceLOrR] × 0.5 +
 * DOWN)): its model keeps its left / right and its body turns DOWN (the view's render/units.js enemyFaceFront).
 * @param {Unit} e
 */
export function enemyFaceFront(e) {
  e.bodyWay = 'DOWN';
}

/**
 * A swing in progress or its recovery is cut (`Ability.InterruptIfNot`): the cooldown is left as it is.
 * @param {Unit} u
 */
function cutSwing(u) {
  u.swing = null;
  u.castLeft = 0;
  u.castCuts++;
}

/**
 * A later spell of operator `u`'s attack under way — a MultiRangedAttack's / MultiMeleeAttack's shot or blow after the first,
 * its `_triggerDelta` (`delay` s) after the one before —: they are one ability coroutine, so whatever ends the cast takes the
 * spells still to come with it (`Ability.CleanupForNextCast` → `StopAllBattleCoroutines`): a stun or another state that
 * cuts the attack, 缴械, a skill's Skill state, a mode switch (the skill of that mode ending included), leaving the field.
 * The wait is whole frames (`WaitForFixedSeconds`: projectiles.js stopSteps), so a prefab's 0.7667 s is 23 of them, not 24.
 * docs/rules/sim.md 「일반 공격 타이밍」 「모드가 바뀌면」.
 * @param {Battle} b @param {Unit} u @param {number} delay @param {(b: Battle) => void} fn
 */
export function laterSpell(b, u, delay, fn) {
  const cuts = u.castCuts, seq = u.deploySeq, mode = attackModeOf(u);
  return b.after(stopSteps(delay) * TICK, () => {
    // (a stun or a 缴械 cuts the attack in the unit's next tick, not before: tickAlly, `castCuts`)
    if (!u.alive || !u.deployed || u.deploySeq !== seq || u.castCuts !== cuts || attackModeOf(u) !== mode) return;
    fn(b);
  }, { owner: u, coroutine: true });
}

/**
 * Swing `sw` of operator / summon `u` starts. One whose strike has no wait (no timing record) strikes at once.
 * @param {Battle} b @param {Unit} u @param {Omit<Swing, 'seq'>} sw @param {AttackProfile} prof
 */
function startSwing(b, u, sw, prof) {
  if (!beginSwing(b, u, sw)) allyStrike(b, u, prof);
}

/** Put swing `sw` on unit `u` (startSwing, enemyAttack); false: its strike is now. @param {Battle} b @param {Unit} u @param {Omit<Swing, 'seq'>} sw */
function beginSwing(b, u, sw) {
  const s = u.swing = /** @type {Swing} */ (sw);
  s.seq = b.turnSeq();
  if (s.event) { s.left = s.len = eventSteps(s.left) * TICK; return true; }
  if (!(s.left > 1e-9)) return false;
  s.left = stopSteps(s.left) * TICK;
  awaitStrike(b, u, s);
  return true;
}

/**
 * Another ability plays a clip over the one swing `u.swing` waits for, before its strike (an AnimationEmitBehaviour's): that clip's
 * OnAttack event never comes. The attack takes the next one of the model, whatever its clip (`EasyToStartAbility._OnReceiveEvent`)
 * — the new clip's `hit` s in, when it has one —, else it strikes as its wait ends with its swing (timesOut). Called in the
 * coroutine turn before the units of a step; the new clip starts in the late tick of the step before.
 * @param {Unit} u @param {number | null} [hit]
 */
export function cutSwingClip(u, hit = null) {
  const s = u.swing;
  if (!s?.event || s.due || s.len == null) return;
  const gone = Math.round((s.len - s.left) / TICK);
  const end = stopSteps(u.castLeft + gone * TICK) - gone;
  if (hit != null && eventSteps(hit) <= end - 1) { s.left = eventSteps(hit) * TICK; s.len = s.left + gone * TICK; }
  else { s.event = false; s.left = end * TICK; }
}

/**
 * The strike of swing `sw`, set in the coroutine turn it comes in once that is this step's (the client resumes an ability's wait there:
 * battle/hooks.js _runScheduled, docs/rules/sim.md 「전투 코루틴 차례」). A clip's OnAttack event comes in the late tick of the step
 * before — the clip starts in that of the step the swing starts in —, so the strike is `left` whole ticks on, after the units; a wait
 * counts the turn of the step it starts in, so it is over in the turn one tick earlier, before the units of the next step.
 * @param {Battle} b @param {Unit} u @param {Swing} sw
 */
function awaitStrike(b, u, sw) {
  if (sw.left > (sw.event ? 0 : TICK + 1e-9)) return;
  sw.due = true;
  const strike = () => {
    if (u.swing !== sw || !u.alive) return;
    if (u._dirty) u._recalc();
    if (u.side === 'enemy') enemyStrikeTurn(b, u);
    else allyStrikeTurn(b, u);
  };
  b.after(sw.event ? 0 : TICK, strike, { owner: u, late: sw.event, coroutine: true, seq: sw.seq });
}

/**
 * An operator's / summon's swing strikes in the coroutine turn. Its ability does not ask about its owner's state (`AbilityStandard._DoCast`:
 * a stun of this step cuts nothing before the unit's next tick), but it is gone with the mode it was cast in (`Ability.DoDetach`),
 * a skill that ended in the unit's tick included: tickAlly cuts that swing.
 * @param {Battle} b @param {Unit} u
 */
function allyStrikeTurn(b, u) {
  if (!u.deployed || attackModeOf(u) !== u.atkMode) return;
  const prof = effectiveProfile(u);
  if (!prof || prof.noAttack || (prof.noAttackUnlessSkill && !u.skill?.active)) return;
  allyStrike(b, u, prof);
  noteAttackEnd(b, u);
}

/** An enemy's swing strikes in the coroutine turn (allyStrikeTurn). @param {Battle} b @param {Unit} e */
function enemyStrikeTurn(b, e) {
  const { radius, reach, own } = enemyReach(e);
  enemyStrike(b, e, radius, reach, own);
}

/**
 * An enemy's normal swing or its recovery is cut (cutSwing); a skill cast (`castLeft` without `castSwing`) plays on.
 * @param {Unit} e
 */
function cutNormalSwing(e) {
  if (e.swing || e.castSwing) cutSwing(e);
}

/**
 * Whether enemy `e`'s swing or cast is still under way for its coroutine: also in the turn of the step whose tick counted its last one.
 * @param {Battle} b @param {Unit} e
 */
export function stillCasts(b, e) { return e.castLeft > 0 || e.castOverAt === b.tickCount; }

/**
 * An enemy's swing or skill cast is cut (cutSwing). A skill cast cut short is an interrupted cast: content hears it
 * (`enemySkillCut` { enemy }, content/enemies.js — the client's `AttackState.OnExit` → `InterruptIfNot` →
 * `FinishIfNot(INTERRUPTED)`, whose finish callback `EnemySkill._OnCastFinish` restarts the skill's cooldown then).
 * @param {Battle} b @param {Unit} e
 */
function cutEnemySwing(b, e) {
  const skill = e.castLeft > 0 && !e.castSwing;
  cutSwing(e);
  if (skill && b._hooks.enemySkillCut) b.emit('enemySkillCut', { enemy: e });
}

/**
 * Enemy `e`'s skill cast is interrupted by its kit (an ability's `InterruptEnemyAbility`, “自在” 破桎而出's last barrier
 * layer broken): it stops casting and standing at once (cutEnemySwing). Nothing when no skill cast plays.
 * @param {Battle} b @param {Unit} e
 */
export function interruptEnemyCast(b, e) {
  if (!(e.castLeft > 0) || e.castSwing) return;
  b._cutAttackStand(e);
  e.atkStandUntil = -Infinity;
  cutEnemySwing(b, e);
}

/**
 * 麻痹 (ba.palsy) at the spell of enemy `e`'s ATTACK-family ability — its normal attack's strike, or the spell of a skill
 * whose EnemySkill has `_castLikeAttack` (skillCast `likeAttack`: `EnemySkill.AssignData` → `get_familyGroup` ATTACK, else
 * SKILL; content/enemies.js castSkill): each stack interrupts one such spell (the client's `Enemy.CanDoAbilitySpellOn` →
 * `FinishIfNot(PALSY)` for an ATTACK / COMBAT family ability without `ignorePalsyInterrupt`: a normal attack's cooldown runs
 * on from the swing start, a skill's cast ends — interruptEnemyCast, its cooldown restarting as any cut cast's). The
 * `palsyTrigger` hook { enemy, buff, keep } fires as it does (PRTS 真言 备注: "触发麻痹时" = the attack interrupted by 麻痹,
 * not a stack gained): a handler may set `keep` — the stack is not consumed (真言 噤声限域 "触发麻痹时有N%概率不消耗麻痹层数")
 * — or deal damage (the enemy may die there). True when the spell is interrupted (or the enemy died there).
 * @param {Battle} b @param {Unit} e @returns {boolean}
 */
export function palsyInterrupt(b, e) {
  const palsy = /** @type {Buff | null} */ (e.buffs.length ? e.findBuff('palsy') : null);
  if (!palsy) return false;
  let keep = false;
  if (b._hooks.palsyTrigger) {
    keep = !!b.emit('palsyTrigger', { enemy: e, buff: palsy, keep: false }).keep;
    if (!e.alive) return true;
  }
  if (!keep) {
    if (--palsy.stacks <= 0) b.removeBuff(e, palsy);
    else { e.markDirty(); b.fx('stacks', { x: e.x, y: e.y, id: e.id, buff: 'palsy', n: palsy.stacks }); }   // the screen's 麻痹 effect
  }
  interruptEnemyCast(b, e);   // (a skill's cast; nothing for a normal swing)
  if (e.castSwing) cutSwing(e);
  e.castLeft = 0;
  // 麻痹震颤 (the client's `Enemy.OnTriggerPalsy` → `Enemy.States.PalsyState`; maintainer decision 2026-10-11): every
  // enemy so interrupted — blocked or not, melee or ranged, a 「不停止移动」 one too — stands PALSY_STOP s and starts no
  // attack (until 2026-10-11 only an unblocked ranged enemy stood, ATTACK_PAUSE); `atkStandUntil` holds the walking
  e.palsyUntil = b.time + PALSY_STOP;
  e.atkStandUntil = b.time + PALSY_STOP;
  b.fx('palsy', { x: e.x, y: e.y, id: e.id });
  b._buffCheck(e);   // OnTriggerPalsy
  return true;
}

/**
 * An operator's / summon's swing is cut (cutSwing): a cast "next attack" it carried is spent with it (dropNextAttack).
 * @param {Unit} u
 */
function cutAllySwing(u) {
  const sw = u.swing;
  cutSwing(u);
  if (sw) dropNextAttack(u, sw, false);
}

/**
 * Swing `sw` — the attack a cast "next attack" (an instant / charge skill with an attack override, or a 'replace' cast)
 * went out as — ended without that attack: cut, its targets gone at the strike, or no target found at a strike that
 * selects again. The cast is spent: the attack's finish callback (`AttackState`'s, whatever the finish
 * reason) calls the skill's `NextAttackOrCombatSkill.OnAfterAttack` → `CancelAfterAttack` (ReplacementSkill:
 * `UnregisterReplacement`; NextAtkAdditionSkill: `Detach`), so the skill is no longer on — nothing waits for the next
 * attack. `refund` (no target at the strike = `FinishIfNot(TARGET_DEAD)` before the first spell): the charge comes back
 * (`ReplacementSkill.OnCastFinish`) when the skill's prefab says so (`_recoverSpIfTargetDead`, the record's `cast.recSp`:
 * every ReplacementSkill prefab read but 维娜·维多利亚 S1 `skchr_siege2_1`; a kit's attack override of another
 * skill class keeps the refund it had); a cut refunds nothing. A swing taken before the cast (a TAKE_DAMAGE cast during a
 * normal swing) is not the skill's: the cast stays for the next attack.
 * @param {Unit} u @param {Swing} sw @param {boolean} refund
 */
function dropNextAttack(u, sw, refund) {
  const sk = u.skill;
  if (!sk || !sk.active || sk.isTimed || !sk.pending || !(sw.replace || sw.isSkill)) return;
  sk.end('cancel');
  if (refund && (sk.cast?.mode !== 'replace' || sk.cast.recSp)) sk.addCharge(1);
}

/**
 * Game seconds rounded to the millisecond (event payloads).
 * @param {number} t
 */
const roundMs = (t) => Math.round(t * 1000) / 1000;

/**
 * Whether a target taken at the swing start can still be struck (the client's `AbilityStandard.DoCastOnTargets`: only the
 * cast targets that are `ValidAndAlive`): alive and on the field — an enemy in a portal, an operator withdrawn are not.
 * @param {Unit | null | undefined} t
 */
const strikable = (t) => !!t && t.alive && !t.hidden && (t.side !== 'ally' || t.deployed);

/**
 * The strike of a swing (its OnAttack frame): the targets taken at the swing start that are still alive are hit
 * (`_selectTargetTiming` 0, AT_BEGINING). None left: the ability ends there with its cooldown refunded — it may swing
 * again at once — (`AbilityStandard.OnSpellStart`: `DoCastOnTargets` struck nobody → `DoOnHasNoTarget` →
 * `FinishIfNot(TARGET_DEAD)` before the first spell → `m_cooldownTimer.Reset(false)`), unless it allows a strike without a
 * target (`_allowNoTarget`, the record's `noT`): then a whiff — no damage, the swing plays out, no cooldown back —, and an
 * attack all the same (performAttack without targets): `OnSpellStart` calls the first spell's `OnOutputAttackOrHeal` for an
 * ability that struck or `allowNoTarget`, whose `SpController.OnOutputAttackOrHeal` asks nothing of a target. An ability
 * that takes its targets at the strike (`_selectTargetTiming` 1 BEFORE_SPELL_START / 3 BEFORE_FIRST_SPELL_START, or 2
 * RESELECT_IF_TARGET_DEAD with its main target dead) selects again and, finding nobody, ends the same way or whiffs
 * (`UpdateTargets` is true with `allowNoTarget`). A skill without an attack mode of its own
 * starting or ending during the swing changes nothing of it: the strike is on the ability's `m_castTargets`, those still
 * `ValidAndAlive` (`AbilityStandard.DoCastOnTargets`). Only a profile that now heals instead of hurting, or the other way
 * round (a kit's, no client ability), cannot use them and takes its own.
 * A cast "next attack" whose swing ends TARGET_DEAD is spent (dropNextAttack), its charge back; a whiff is that attack.
 * @param {Battle} b @param {Unit} u @param {AttackProfile} prof
 */
function allyStrike(b, u, prof) {
  const sw = /** @type {Swing} */ (u.swing);   // (called on a swing at its strike)
  u.swing = null;
  hearStrike(b, u);
  // (a 'replace' cast picks its own targets: none at its strike, the ability ends there like an attack's below — the cooldown back)
  if (sw.replace) { if (sw.replace.fireReplacement() === 'noTarget') { u.atkCd = 0; u.castLeft = 0; } return; }
  if (sw.turn) {
    // (no target at the strike: the child ends TARGET_DEAD, and so does its group, whose cooldown comes back — `_OnSubAbilityFinished`)
    if (sw.turn.strike() === false) { u.atkCd = 0; u.castLeft = 0; }
    return;
  }
  // a next-attack skill cast during a normal swing (塞雷娅 S1's ally-rule heal, 矩's 良弓难张) replaces the NEXT attack
  // (`Character.RegisterReplacement`): this swing strikes as the normal attack it started as, the cast keeps waiting
  if (!sw.isSkill && prof.isSkill && u.skill?.pending && !u.skill.isTimed) prof = /** @type {AttackProfile} */ (sw.prof ?? u.profile);
  let targets = /** @type {Unit[]} */ (sw.targets);   // (a normal swing's: only a 'replace' swing, gone above, has none)
  const anew = sw.sel === 1 || sw.sel === 3 || (sw.sel === 2 && !strikable(targets[0])) || (targets[0] && !prof.alliesToo && (targets[0].side === 'ally') !== !!prof.heal);
  if (anew) targets = acquireTargets(b, u, prof);
  else targets = targets.filter(strikable);
  if (!targets.length && !sw.noT) {
    if (!anew) emptySpell(b, u, swingKind(prof), sw.signal, sw.signal ? sw.k : null);
    u.atkCd = 0; u.castLeft = 0;
    dropNextAttack(u, sw, true);
    return;
  }
  performAttack(b, u, prof, targets, sw.signal || sw.at ? { signal: sw.signal, k: sw.signal ? sw.k : null, at: sw.at } : null);
}

/**
 * A strike that finds none of its targets: an 'atk' event with no target (docs/SIM.md), for the spell's own sound (ON) and cast
 * effects (ON_SPELL_ON). `AbilityStandard.OnSpellStart` runs `OnEvent(ON_SPELL_ON)` and `DoEmitAudioSignalForSpellOn` before it
 * looks at a target (`DoCastOnTargets`), so they come with a whiff (`noT`) and with a strike that ends TARGET_DEAD there — not with one that
 * selects again at the strike and finds nobody (`UpdateTargets` false: the cast ends before `OnSpellStart`).
 * docs/rules/sim.md 「일반 공격 타이밍」 「대상 없는 타격의 소리와 이펙트」. `at`: the spot it fires its projectile at all the same
 * (shootAt), the 13th and 14th fields, with that attack's number `attackId` in the 12th.
 * @param {Battle} b @param {Unit} u @param {string} kind the attack's projectile kind
 * @param {string | null} [signal] @param {unknown} [k] as a strike's (strikeAll) @param {number | null} [spell] a later spell's index
 * @param {{ x: number, y: number } | null} [at] @param {number | null} [attackId]
 */
function emptySpell(b, u, kind, signal = null, k = null, spell = null, at = null, attackId = null) {
  /** @type {unknown[]} */
  const ev = ['atk', u.id, null, kind, signal || null, null, null, spell, k ?? null, tokenShotMode(u) || null];
  if (at) ev.push(null, attackId, Math.round(at.x * 100) / 100, Math.round(at.y * 100) / 100);
  b._ev(ev);
}

/** The projectile kind an attack of profile `prof` shows ('swing' / 'atk' 4th field). @param {AttackProfile} prof */
const swingKind = (prof) => (prof._fortressMelee ? 'none' : prof.projectile || 'none');

const TIMING = { strike: 0, action: 0, sel: 0, begun: false, scale: 1, from: /** @type {string | null} */ (null) };

/**
 * The clip timing record of `u`'s next swing: an enemy's one clip, an operator's Default mode or its active skill's —
 * the Default one while the running skill's spec says `baseClip` (a kit whose skill keeps the Default mode for a while;
 * none does now — 赤刃明霄陈 S3 did until its mode switch moved before her first attack).
 * @param {Unit} u
 */
function attackClipOf(u) {
  // an enemy whose kit casts a skill in place of its next swing at the swing's own slot (profile `swingClip`: that skill's
  // clip record, data/enemies.json `skillCast[name]` — 咸鳞汁推荐者's BlockedBoom `Attack`) times that swing by it
  if (u.side === 'enemy' && u.profile?.swingClip) return u.profile.swingClip;
  const r = attackRecordOf(u);
  return u.atkCombat && r?.combat ? r.combat : r;
}

/**
 * The attack record of `u`'s mode as it stands: attackClipOf before its `_combat` ability. `atkSub`: its kit says the running
 * skill has switched to the mode it goes on to (shared/skill-modes.js SKILL_SUB_MODES: 维什戴尔 S2's 过载, 寒芒克洛丝 S2's
 * four shots), whose attack ability and clip are its own (`sub`).
 * @param {Unit} u
 */
function attackRecordOf(u) {
  const a = u.def?.attackAnim;
  if (!a) return null;
  if (!('base' in a)) return enemyModeRecord(a, u);
  const i = u.def.skill?.index;
  if (u.skill && u.skill.active && !u.skill.spec?.baseClip && Number.isInteger(i) && a.skills[i]) {
    const r = a.skills[i];
    return u.atkSub && r.sub ? r.sub : r;
  }
  return a.base;
}

/**
 * An enemy's attack record for its current prefab mode (enemyMode; a mode not listed attaches the first mode's), from its
 * attackAnim `a` — the normalised one (attackRecordOf) or the data's (emptySwing).
 * @template {{ mode0?: unknown, modes?: Record<string, unknown> | null }} T @param {T} a @param {Unit} u @returns {T | null}
 */
function enemyModeRecord(a, u) {
  const m = u.mode ?? /** @type {string | null | undefined} */ (a.mode0);
  return m != null && a.modes && m in a.modes ? /** @type {T | null} */ (a.modes[m]) : a;
}

/**
 * Whether enemy `e`'s swing is an EmptyAnimatedAbility's (data/enemies.json `attackAnim…empty`, tools/local-extract/
 * attack_timing.py EMPTY_ANIMATED: 逐火 embers' Prop `_combat`, 妖怪's): the data's record of the ability attackClipOf times.
 * @param {Unit} e
 */
function emptySwing(e) {
  /** @typedef {{ empty?: number, combat?: EmptyRec | null, mode0?: unknown, modes?: Record<string, EmptyRec | null> | null }} EmptyRec */
  const a = /** @type {EmptyRec | undefined} */ (e.def?.raw?.attackAnim);
  const r = a ? enemyModeRecord(a, e) : null;
  return (e.atkCombat && r?.combat ? r.combat : r)?.empty === 1;
}

/**
 * The enemy a unit in its COMBAT state attacks (`Character._FetchCombatTarget`): the first it blocks, alive and not invincible.
 * @param {Unit} u
 */
function combatTargetOf(u) {
  for (const e of u.blocking ?? []) if (e.alive && !e.s?.flags?.invulnerable) return e;
  return null;
}

/**
 * The other of a mode's two attack abilities takes over: each has its own cooldown, and both run all the time.
 * @param {Unit} u
 */
function swapCombat(u) {
  const cd = u.atkCd;
  u.atkCd = u.atkCdAlt;
  u.atkCdAlt = cd;
  u.atkCombat = !u.atkCombat;
}

/**
 * A mode with both a `_attack` and a `_combat` ability (`attackAnim…combat`, tools/local-extract/attack_timing.py: 쏜즈,
 * 라플란드, 실버애쉬 and eight more): `AttackState.OnTick` goes to COMBAT as soon as `_FetchCombatTarget` finds a blocked enemy, and
 * its `OnExit` interrupts the running attack, swing or recovery, unless a replacement's cast is running; the combat ability
 * is ready or not by its own cooldown. `CombatState.OnTick` leaves with no target only when its cast has played out.
 * @param {Battle} b @param {Unit} u
 */
function syncAllyCombat(b, u) {
  const r = attackRecordOf(u);
  if (!r?.combat) { if (u.atkCombat) swapCombat(u); return; }
  const blocked = !!combatTargetOf(u);
  if (blocked && !u.atkCombat) {
    if (u.swing?.replace) return;
    const sw = u.swing;
    cutSwing(u);
    if (sw) dropNextAttack(u, sw, false);
    swapCombat(u);
  } else if (!blocked && u.atkCombat && !u.swing && !(u.castLeft > 0)) {
    swapCombat(u);
    faceIdle(b, u);
  }
}

/**
 * The attack record whose ability holds `u`'s attack cooldown (updateAlly `atkMode`): its running timed skill's mode
 * (attackClipOf), else the Default one — an instant / charge skill pending its next attack switches no mode (the client's
 * next-attack skills add to the attack, and a mode such a skill names is entered by its own buffs: 判官 S1 蓄力).
 * @param {Unit} u
 */
function attackModeOf(u) {
  const sk = u.skill, a = u.def?.attackAnim;
  if (sk && sk.active && !sk.isTimed && a && 'base' in a) return a.base;
  return attackRecordOf(u);
}

/**
 * Whether a switch of `u`'s attack mode from record `from` to `to` restarts its state machine (the SwitchMode node's
 * `_restartFSM`; `Unit.OnSwitchMode` stops and starts the state it is in): its attack / combat state is entered anew, the
 * target searched again and the next swing a first attack (`AttackState.OnEnter` → `_StartAttack(true)`,
 * `CombatState.OnEnter` → `_NextCombatOrExit(true)`). Without it the state goes on and the next swing is none. The data
 * names the switches that do not (`attackAnim.skills[i].stay`: 1 into the skill's mode, 2 back to Default; tools/
 * local-extract/char_modes.py skill_no_restarts); a mode the running skill goes on to (`sub`) always does, and so does a
 * summon's (allyMode: every SwitchMode node on 缪尔赛思's 流形).
 * @param {Unit} u
 * @param {Record<string, any> | null | undefined} from any: an attack record of the data
 * @param {Record<string, any> | null | undefined} to any: the same
 */
function restartsFsm(u, from, to) {
  const a = u.def?.attackAnim;
  if (!a || !('base' in a)) return true;   // (a summon's, allyMode; an enemy's: enemyMode)
  if (to !== a.base) return !((to?.stay ?? 0) & 1);
  const left = a.skills.find((/** @type {typeof from} */ r) => !!r && (r === from || r.sub === from));
  return !((left?.stay ?? 0) & 2);
}

/** @typedef {{ strike: number, action: number, sel: number, noT?: boolean, toPos?: boolean, begun: boolean, scale: number, from?: string | null, event?: boolean }} AttackTiming */

/**
 * The timing of a unit's next normal attack (the client's `AbstractAnimatedAbility.UpdatePlaybackSpeed`, docs/rules/
 * sim.md 「일반 공격 타이밍」): the attack clip (simdata.js normAttackAnim — data/chess.json / enemies.json `attackAnim`) is
 * scaled to the attack interval, scale = clamp(interval ÷ clip, MIN_ANIM_SCALE 0.1, the ability's `_maxAnimScale`) — −1 =
 * no upper bound; 1, the common value, never stretches the clip: a slow attacker swings at the clip's own speed and idles
 * for the rest of the interval —, the swing lasts scale × clip (`action`) and plays at 1 / scale; the strike lands at the
 * clip's OnAttack frame × scale (`_waitForAttackEvent` 1; a clip with no OnAttack event: at the end of the swing —
 * `EasyToStartAbility.WaitForNextEvent` waits up to the whole swing), else `_preDelay` × scale (at most the swing).
 * No record (a device, a model the manifest lacks): strike and action 0 — the strike as the swing starts. An ability that plays no
 * clip (`noClip`: a summon's, an operator's whose mode holds Idle or its skill's stance): the swing lasts the attack time
 * (`UpdatePlaybackSpeed` leaves `m_attackTime` at the cooldown), nothing scaled; with `_waitForAttackEvent` it strikes at the next
 * OnAttack event of the clip on the track (`hit` of the stance looping `dur` s from `loopAt` s after its mode began — `since`:
 * SpineAnimator._OnEvent sends any clip's to the unit, which `WaitForNextEvent` waits on), at the end of the attack time when
 * that clip has none (`m_cachedDuration`); else `_preDelay` in.
 * A ThreePart attack (`begin`: the client's `ThreePartOneshotAnimation`) plays its begin clip before the attack clip on a
 * first attack only (`first`: the first swing since the unit entered its attack / combat state — `AttackState.OnEnter`
 * and `CombatState.OnEnter` cast with firstAttack, the following swings without) and scales the two together
 * (`InitAnimation`: scale = attack time ÷ (begin + clip), bounded by its own `_maxAnimScale`), so that swing's strike
 * waits for the clip's OnAttack frame after the begin — (begin + OnAttack) × scale (`begun` true); its swings last the
 * attack interval. A 要塞's `ranged` swing times from `Body/Attack/RangedAttack`'s clip, the record's own from its melee child's.
 * A swing from rest (`rest`: its mode's Idle clip plays — ai.js `atkIdleAt`) of an attack whose skin has a mix clip from that Idle
 * into the attack clip (`mix`, data `attackAnim`: SpineAnimator.PlayAnimation → TryApplyCustomMixAnimSettings plays it first and
 * queues the attack clip after it, the skeleton's default mix 0) waits for the OnAttack frame of the queued clip: the strike
 * comes (mix + OnAttack) × scale in, at most the swing (`m_cachedDuration`), `begun` true; the scale and the swing stay the attack
 * clip's (`UpdatePlaybackSpeed` reads its length only) — 澄闪, 耀骑士临光, 远牙.
 * @param {Unit} u
 * @param {AttackTiming} [out] the record it writes into and returns (a caller's scratch object)
 * @param {boolean} [first]
 * @param {boolean} [ranged]
 * @param {import('./simdata.js').AttackAnim | null} [clip] another ability's timing record in place of the attack's (startTurn)
 * @param {boolean} [rest]
 * @param {string | null} [from] the clip on the track in the attack state (updateAlly: the last swing's, or its end clip): a
 *   swing whose clip the skin mixes into from it (`mixFrom` — another mode's attack or end clip a mode switch left playing)
 *   strikes (mix + OnAttack) × scale in, at most the swing, as from rest; `begun` stays false (no begin of its own)
 * @param {number} [since] seconds since the unit's attack mode began (updateAlly: `atkModeAt`), for a `noClip` record woken by its stance
 * @param {import('../../shared/faceTurn.js').FaceState | null} [to] its facing once the swing has turned it (facingAfter): the side whose OnAttack frame it strikes at (clipSide)
 * @returns {AttackTiming} game seconds into `out`; `sel` = `_selectTargetTiming`; `scale` (always written) = the swing's
 *   `m_animScale`, which also scales a MultiRangedAttack's `_triggerDelta`; `from` (always written) = `from` when the swing
 *   opens on the skin's mix clip from it, else null (the 'swing' event's 14th field: the view plays that mix clip);
 *   `noT` (always written) = `_allowNoTarget`, `toPos` (always written) = and it then fires at the spot its target stood on; `event` (always written) = the strike waits for a clip's OnAttack event, not for a time
 */
export function attackTiming(u, out = { strike: 0, action: 0, sel: 0, begun: false, scale: 1 }, first = false, ranged = false, clip = null, rest = false, from = null, since = 0, to = u.face) {
  let a = clip ?? attackClipOf(u);
  if (ranged && a?.ranged) a = a.ranged;
  out.begun = false;
  out.scale = 1;
  out.from = null;
  out.event = false;
  out.noT = !!a?.noT;
  out.toPos = !!a?.toPos;
  if (!a) { out.strike = 0; out.action = 0; out.sel = 0; return out; }
  if (a.noClip) {
    const iv = u.s.interval > 0 ? u.s.interval : 0;
    out.action = iv;
    out.strike = Math.min(iv, a.wait ? (a.dur > 0 && Number.isFinite(a.hit) ? stanceEvent(a, since) : iv) : a.pre);
    out.event = !!a.wait && out.strike < iv;
    if (out.event && timesOut(out.strike, iv)) { out.event = false; out.strike = iv; }
    out.sel = a.sel;
    return out;
  }
  // (a raw record — content, tests — may leave the ability fields out: no bound beyond 1, the strike on the OnAttack frame)
  const iv = u.s.interval, max = a.max == null ? 1 : a.max < 0 ? Infinity : a.max;
  const { dur: len, hit, begin } = clipSide(u, a, to);
  const at = hit == null || !Number.isFinite(hit) ? null : Math.min(hit, len);
  const lead = first && begin > 0 ? begin : 0;
  const dur = lead + len;
  let scale = iv > 0 ? iv / dur : MIN_ANIM_SCALE;
  if (scale < MIN_ANIM_SCALE) scale = MIN_ANIM_SCALE;
  if (scale > max) scale = max;
  out.scale = scale;
  // (a ThreePart ability has no clip of its own — `_animKey` empty —, so its swing lasts the attack interval:
  // AbstractAnimatedAbility.UpdatePlaybackSpeed keeps m_attackTime = the attack time; its exit time counts from there; the clip after
  // the begin clip starts in the turn that ends it, one step earlier than the times add up to: enemies/helpers.js chanStrikeAt)
  out.action = a.begin > 0 && iv > 0 ? iv : scale * dur;
  out.strike = a.wait !== false && a.wait !== 0 ? (at != null ? (lead + at) * scale - (lead > 0 ? TICK : 0) : out.action)
    : Math.min(out.action, (lead + (a.pre > 0 ? a.pre : 0)) * scale);
  out.event = a.wait !== false && a.wait !== 0 && at != null;
  out.sel = Number.isInteger(a.sel) ? a.sel : 0;
  out.begun = lead > 0;
  if (rest && !(a.begin > 0) && a.mix > 0 && a.wait !== false && a.wait !== 0 && at != null) {
    out.strike = Math.min(out.action, (a.mix + at) * scale);
    out.begun = true;
  } else if (from && !(a.begin > 0) && /** @type {number} */ (a.mixFrom?.[from]) > 0 && a.wait !== false && a.wait !== 0 && at != null) {
    out.strike = Math.min(out.action, (/** @type {number} */ (a.mixFrom?.[from]) + at) * scale);
    out.from = from;
  }
  if (out.event && timesOut(out.strike, out.action)) { out.event = false; out.strike = out.action; }
  return out;
}

/**
 * Whether an ability that waits for its clip's event at `strike` s stops waiting first: it waits its `action` at the most
 * (`EasyToStartAbility.WaitForNextEvent(m_cachedDuration)`), whose last frame is one step earlier when it starts in its unit's tick
 * (`turn` false: the coroutine turn of that step counts). @param {number} strike @param {number} action @param {boolean} [turn]
 */
export function timesOut(strike, action, turn = false) { return eventSteps(strike) > stopSteps(action) - (turn ? 0 : 1); }

/**
 * Seconds from now to the next OnAttack event of the stance clip of `a` (a `noClip` record woken by it: `hit` of a clip `dur` s
 * long, looping from `loopAt` s after its mode began, `since` s ago — the begin clip before it has no OnAttack event of its own).
 * @param {import('./simdata.js').AttackAnim} a @param {number} since
 */
function stanceEvent(a, since) {
  const hit = /** @type {number} */ (a.hit), t = since - (a.loopAt ?? 0);
  if (t <= hit + 1e-9) return hit - t;
  const p = (t - hit) % a.dur;
  return p < 1e-9 ? 0 : a.dur - p;
}

/**
 * The attack check of a ready unit found no target: the unit leaves its attack / combat state once the last swing has
 * played out and the attack ability's `_escapeTime` has passed (the client's `AttackState._NextAttackOrExit` /
 * `CombatState._NextCombatOrExit`: IDLE when fixedPlayTime ≥ the exit time the swing's finish set) — its next swing is a
 * first attack again (attackTiming `first`).
 * @param {Battle} b @param {Unit} u
 */
function endSpell(b, u) {
  if (!u.atkSpell || b.time + 1e-9 < (u.atkSpellExit ?? 0)) return;
  u.atkSpell = 0;
  // IDLE plays its Idle clip: after the skin's mix clip back from the attack clip (`mixEnd`, played at speed 1), when it has one
  u.atkIdleAt = b.time + (attackClipOf(u)?.mixEnd ?? 0);
}

/**
 * The attack check of a ready unit found no valid target: a 秘术师 profile stores one energy instead (`storeEnergy`,
 * professions.js installMystic — PRTS 分支特性信息 秘术师 "若无有效目标且能量储存数未满，则改为储存一份攻击能量（属于攻击
 * 行为）": the attack interval starts again); with a full store it idles, ready to attack.
 * @param {Battle} b @param {Unit} u @param {AttackProfile} prof
 */
function storeEnergy(b, u, prof) {
  if (prof.storeEnergy && prof.storeEnergy(b, /** @type {ProfiledUnit} */ (u))) u.atkCd = Math.max(u.atkCd, u.s.interval);
}

/**
 * Release blocked enemies beyond the current block capacity, latest blocked first — the official `Character.UpdateBlockees`:
 * `TryPickOneToRemoveIfVolumeExceeded` picks the list's last entry (blocked order) until the volume fits, each let go by
 * the blocker's side (`Enemy.UnregisterBlocker`: the block slide runs on, so `blockMove` stays).
 * @param {Battle} b @param {Unit} u
 */
export function enforceBlockCapacity(b, u) {
  const cap = u.alive && u.deployed ? u.s.blockCnt : 0;
  let used = 0, released = false;
  for (const e of u.blocking) used += e.blockWeight ?? 1;
  while (used > cap && u.blocking.length) {
    const e = /** @type {Unit} */ (u.blocking.pop());   // (the loop checks the length)
    if (e.blockedBy === u) { e.blockedBy = null; b._stealthSwitch(e); }   // a released 隐匿 enemy hides again later
    used -= e.blockWeight ?? 1;
    released = true;
  }
  if (released) b._buffCheck(u);   // OnOwnerBlockeeChanged (battle/status.js _buffCheck)
}

/**
 * The enemies on a 要塞's own tile, which its range leaves out: the last of its attack's three targets (one it does not
 * block: its block is refused or it blocks nobody). Its attack trigger holds one too, so skills.js _defaultCondition asks
 * here. Empty for any other branch.
 * @param {Battle} b @param {Unit} u @param {AttackProfile} prof @returns {Unit[]}
 */
export function ownTileFoes(b, u, prof) {
  return prof.fortress ? b.enemiesInKeys([tileKeyOf(u)], u, prof) : [];
}

/**
 * Collect targets for an ally with profile `prof`.
 * @param {Battle} b @param {Unit} u @param {AttackProfile} prof @returns {Unit[]}
 */
export function acquireTargets(b, u, prof) {
  // a heal attack (医师 / 群愈师 / 疗养师 / 链愈师 / 行医, a skill attack turned into a heal) selects injured allies only,
  // never the enemies its unit blocks — a blocking healer keeps healing: PRTS 卫戍协议/帮助 "对于医疗干员（咒愈师分支除外），
  // 攻击目标为需要治疗的单位" (the blocked-first rule below is for attackers of enemies; community feedback after 0.1.0, E2)
  if (prof.heal && prof.dmgType === 'heal') {
    let cands = b.injuredAlliesInKeys(u.rangeKeys, u, !!prof.heal.elementHealRatio);
    // a heal restricted to allies at or below an HP ratio (塞雷娅 S1 急救 "血量小于等于一半")
    if (prof.heal.hpAtMost > 0) cands = cands.filter((a) => a.hpRatio <= prof.heal.hpAtMost + 1e-9);
    if (!cands.length) return cands;
    // a skill's own heal selection (`heal.pick(battle, unit, cands)`: 风絮's HP_NOT_FULL_RANDOM, HP_RATIO_NOT_FULL_ASC_FLY_FIRST)
    if (prof.heal.pick) cands = prof.heal.pick(b, u, cands);
    let n = prof.heal.mode === 'multi' ? Math.max(1, prof.heal.count || 3) : 1;
    if (prof.maxTargets > n) n = Math.floor(prof.maxTargets);   // skill targeting override (e.g. heal 2 targets)
    return cands.slice(0, n + Math.max(0, Math.floor(u.s.maxTargets)));
  }
  // fortress (official client: `Body/Attack`'s abilities in order, the first whose trigger holds a target): the blow at an
  // enemy it blocks, the ranged splash in its range, else the blow at an enemy on its own tile (range 0-1, below)
  if (prof.fortress) {
    const held = u.blocking.find((e) => canTargetEnemy(u, e, { canHitFly: false }));
    prof._fortressMelee = !!held;
    if (held) return [held];
  }
  const cands = b.enemiesInKeys(u.rangeKeys, u, prof);
  // "可以选择且优先选择阻挡单位" (PRTS 选择器): the enemies a unit blocks are always selectable by it — the block radius
  // (0.7071) reaches past its own tile, so a blocked enemy may stand outside a short range or behind its facing (user
  // playtest #5 item 4); a ranged operator on a melee tile too (user playtest #6: "阻挡了就一定要能打到")
  if (u.blocking.length) for (const e of b.blockedTargets(u, prof)) if (!cands.includes(e)) cands.push(e);
  // an attack whose selector takes both sides (`alliesToo`: “暴躁铁皮” S1's `_targetSide` ALL with `_excludeOwner`): the
  // allies of its range after the enemies, the count as usual — it attacks them with no enemy in range too
  if (prof.alliesToo) {
    sortEnemyTargets(b, u, cands, prof.priority);
    const all = cands.concat(b.alliesInGrid(u).filter((a) => a !== u));
    const n = targetCount(u, prof);
    return n >= all.length ? all : all.slice(0, n);
  }
  // an ally target (Battle.setAllyTarget: 白铁's 铁钳号·原型机, an enemy-camp summon with 嘲讽等级 −2) after every enemy:
  // enemiesInKeys lists it among them (an ally's enemy selection takes it), taken out here and put last
  let extra = null;
  if (b._allyTargets && b._allyTargets.size) {
    let n = 0;
    for (const x of cands) if (b.isAllyTarget(x)) (extra ??= []).push(x); else cands[n++] = x;
    cands.length = n;
  }
  if (extra && extra.length) {
    if (prof.allInRange) return cands.concat(extra);
    sortEnemyTargets(b, u, cands, prof.priority);
    const all = (prof.pickEnemies ? prof.pickEnemies(cands) : cands).concat(extra);
    const n = targetCount(u, prof);
    return n >= all.length ? all : all.slice(0, n);
  }
  if (!cands.length) {
    const near = ownTileFoes(b, u, prof);
    if (!near.length) return near;
    sortEnemyTargets(b, u, near, prof.priority);
    prof._fortressMelee = true;
    return near.slice(0, 1);
  }
  if (prof.allInRange) return cands;
  const n = targetCount(u, prof);
  sortEnemyTargets(b, u, cands, prof.priority);
  // a skill's selector group with a cap per kind (`attack.pickEnemies`: 云迹 S2's ground and air selectors), the order kept
  const list = prof.pickEnemies ? prof.pickEnemies(cands) : cands;
  return n >= list.length ? list : list.slice(0, n);
}

/**
 * How many targets one attack of `u` takes. `hitAllBlocked` — "同时攻击阻挡的所有敌人": the 强攻手 / 重剑手 / 推击手 traits and every
 * skill worded so, whose client selectors carry `_limitedMaxTargetNumToBlockedCnt` (with `_allowZeroBlockCntLimit` off) —
 * takes up to its block count, never fewer than 1, from its range and the enemies it blocks, the blocked ones first
 * (acquireTargets' order): PRTS 分支特性信息 强攻手 / 重剑手 / 推击手 "普通攻击最大目标数等于阻挡数（不会低于1）", PRTS 作战机制 §AOE伤害判定
 * "锁定人数的无弹道AOE攻击（例如近卫分支“强攻手”）…在抬手时选取范围内的全体目标（不超过其攻击目标上限）", PRTS 忍冬 S3 备注 "可对空" (a
 * flyer she cannot block). Until 0.2.0 it struck the blocked enemies only (one in range when it blocked none).
 * @param {Unit} u @param {AttackProfile} prof
 */
function targetCount(u, prof) {
  const base = prof.hitAllBlocked ? Math.max(1, Math.floor(u.s.blockCnt)) : (prof.maxTargets || 1);
  return Math.max(1, Math.floor(base + u.s.maxTargets));
}

/**
 * The official projectile of `u`'s attack on `target` (docs/rules/sim.md 「오퍼레이터 투사체」): data/chess.json `shot`
 * (tools/local-extract/op_projectiles.py → tools/build-data.mjs opShot; simdata.js normOpShot) of the attack mode it
 * attacks in — its running skill's, as attackClipOf picks the clip, else the Default one — { key, move, speed, delay };
 * a shot with `speed` 0 has no flight (no projectile, or an AttachToTarget / NONE one: the hit at the strike, `delay`
 * after it). An enemy the unit blocks is struck by the mode's blocked attack (CombatState's `Body/Combat`) — no
 * projectile when the mode's has none (`combat`: 拉普兰德). A summon's: its skill's while that overrides its attack
 * (tokenSkillShot), else its own (tokenShot). undefined = not read (a device, test data, a shot whose movement the extract
 * does not know — `move` OTHER): the profile's PROJECTILE_SPEEDS kind. `signal`: the ability of the attack group this attack
 * is (performAttack) — its own record when the mode has one (`signals`: 蕾缪安 S2's Aim, 维伊's AttackWithMergeBall).
 * @param {Unit} u @param {Unit | null} [target] @param {string | null} [signal]
 */
export function opShot(u, target = null, signal = null) {
  const shot = modeShot(u, signal);
  if (!shot || shot.move === 'OTHER') return undefined;   // a movement the extract does not read (丰川祥子's notes)
  if (shot.combat && target && target.blockedBy === u) return NO_FLIGHT;
  return shot;
}
/**
 * The shot record of the attack mode `u` is in (opShot), undefined = not read. A 要塞's blow (profile `_fortressMelee`: at the
 * enemy it blocks or one on its own tile) reads its `combat` (the blow fires no projectile) and `melee` (it fires this one).
 * `signal`: as opShot's.
 * @param {Unit} u @param {string | null} [signal]
 */
function modeShot(u, signal = null) {
  const s = u.def?.shot;
  if (u.def?.type === 'token') return tokenSkillShot(u) ?? tokenShot(u);
  if (!s) return undefined;
  const i = u.def.skill?.index;
  const m = (u.skill && u.skill.active && !u.skill.spec?.baseClip && Number.isInteger(i) ? s.skills[i] : null) || s.base;
  return (signal ? m?.signals?.[signal] : null) ?? m;
}
/**
 * Is `u`'s attack on `t` a projectile that carries the ATK it was fired with (the mode's shot record `cached`, whatever its
 * movement)? The blocked attack of a mode whose `combat` fires none does not.
 * @param {Unit} u @param {Unit} t @param {string | null} [signal]
 */
function firesCached(u, t, signal = null) {
  const s = modeShot(u, signal);
  return !!s?.cached && !(s.combat && t.blockedBy === u);
}
/**
 * A summon's skill attack (its attack override while the cast waits for it: 鸿雪's 打字机 S2 copy sktok_bgsnow_2, a CastSkill
 * whose own attack fires projectile_chr_bgsnow_subbow_s2) flies the projectile its skill's ability fires — data `skillShots`
 * (tools/build-data.mjs tokenSkillShots: its muzzle at its clip's OnAttack frame); its other attacks are not read (undefined).
 * @param {Unit} u
 */
function tokenSkillShot(u) {
  const own = u.def?.skillShots, id = u.def?.skill?.id;
  return own && typeof id === 'string' && u.skill?.attackOverride() ? own[id] ?? undefined : undefined;
}
/**
 * A summon's normal attack (data `shot`, tools/build-data.mjs tokenShot: its prefab's attack ability as an operator's — 打字机's
 * projectile_chr_bgsnow_subbow from its muzzle, 流形's none) of the prefab mode it is in (allyMode), else its Default one's;
 * undefined = not read.
 * @param {Unit} u
 */
function tokenShot(u) {
  const s = u.def?.shot;
  return (u.mode != null && s && 'modes' in s ? s.modes?.[u.mode] : null) ?? s?.base ?? undefined;
}
/**
 * The prefab mode whose shot record summon `u` flies now (tokenShot: data `shot.modes[mode]` — 打字机's Default[D], S3, S3[D]),
 * null for its `base` one, its skill's (tokenSkillShot) or any other unit's. The 'atk' event's 10th field: the view reads that
 * record as the sim does (render/fx/speeds.js opShot).
 * @param {Unit} u
 */
function tokenShotMode(u) {
  if (u.def?.type !== 'token' || u.mode == null) return null;
  const m = u.def.shot?.modes;
  return m && typeof m === 'object' && m[u.mode] && !tokenSkillShot(u) ? u.mode : null;
}
/** @type {Readonly<{ key: null, move: string, speed: number, delay: number, turns?: number, wait?: number, trace?: boolean, from?: undefined }>} */
const NO_FLIGHT = Object.freeze({ key: null, move: 'NONE', speed: 0, delay: 0 });

/**
 * The ends of `u`'s flying shot `shot` (opShot) at `t` — its muzzle and `t`'s hit point in the attack mode it is in now
 * (shared/shotFlight.js shotEnds; docs/rules/sim.md 「투사체의 출발·도착 점」) — or null when the data has no muzzle (unit
 * to unit, as before).
 * @param {Unit} u @param {Unit} t @param {Parameters<typeof shotEnds>[0]} shot
 */
function shotEndsOf(u, t, shot) {
  if (!shot || !shot.from) return null;
  return shotEnds(shot, shotEnd(u), shotEnd(t));
}

/**
 * Unit `u` as shared/shotFlight.js shotEnds takes either end of a shot: its place, deploy direction and facing (an
 * operator's, a summon's), its hit points in the attack mode it is in, and an enemy's model side now (modelLr) — the view's
 * render/fx/projectiles.js endsOf the same way (`visFacing`). docs/rules/sim.md 「투사체의 출발·도착 점」 적 몸의 방향과 좌우.
 * @param {Unit} u
 */
export function shotEnd(u) {
  const enemy = u.side === 'enemy';
  return { x: u.x, y: u.y, dir: enemy ? null : u.dir, face: u.face, hitAt: u.def?.hitAt, mode: u.mode ?? null, lr: enemy && !u.face ? modelLr(u) : null };
}

/**
 * The side (±1) enemy `e`'s model faces now: `faceLr` for an enemy its walk does not turn (圆仔), else the side its walk,
 * casts, swings and pushes left it (`bodyLr`, shared/faceTurn.js — the view's visFacing by the same rules).
 * @param {Unit} e
 */
export function modelLr(e) {
  const lr = e.faceLr ?? e.bodyLr;
  return lr < 0 ? -1 : 1;
}

/**
 * Perform an attack/heal with profile `prof` against `targets` (none: the whiff of an ability that allows it, allyStrike — the
 * attack counts, its SP, its bullet and the 'attack' hook with it, and hits nobody). opts: { noAmmo, signal, k } (Battle.forceAttack), spell (a kit's later spell),
 * shot (the record of the projectile it fires in place of the mode's: 蕾缪安 S2's Aim), at (the swing's `at`: with no target left
 * it fires its projectile there — shootAt; the profile's `afterAttack` gets it for its later spells).
 * @param {{ noAmmo?: boolean, signal?: string | null, k?: import('./damage.js').SoundKeys | null, spell?: number, at?: { x: number, y: number } } | null} [opts]
 * @param {Battle} b @param {Unit} u @param {AttackProfile} prof @param {Unit[]} targets
 */
export function performAttack(b, u, prof, targets, opts = null) {
  const isSkill = !!prof.isSkill;
  if (targets.length && b._hooks.beforeAttack) {
    const ctx = { attacker: u, targets, isSkill, profile: prof, signal: null };
    b.emit('beforeAttack', ctx);
    targets = (ctx.targets || []).filter((t) => t && t.alive);
    if (!targets.length || !u.alive) return;
    // a kit may name the ability this attack is as it strikes (褐果 S2's 'Second': the shot of a heal on the same ally,
    // ContinuouslyRangedHeal `_secondProjectileKey`) — its 'atk' events carry it, the swing (cast effects) does not
    if (typeof ctx.signal === 'string' && ctx.signal && !opts?.signal) opts = { ...opts, signal: ctx.signal };
  }
  if (u._finishedBuffs) { b._buffCheck(u); if (!u.alive) return; }   // OnBeforeAttack (battle/status.js _buffCheck)
  const outer = enterAttack(u, { isSkill, tags: prof.tags, signal: opts?.signal });
  try { strikeAll(b, u, prof, targets, opts); } finally { leaveAttack(outer); }
}

/** performAttack from the strike on. @param {Battle} b @param {Unit} u @param {AttackProfile} prof @param {Unit[]} targets @param {Parameters<typeof performAttack>[4]} opts */
function strikeAll(b, u, prof, targets, opts) {
  const isSkill = !!prof.isSkill;
  u.lastAttackAt = b.time;
  u.stats.attacks++;
  const attackId = ++b._attackSeq; // every damage instance of this attack (all targets, splash, chain) carries it
  const isHeal = !!(prof.heal && prof.dmgType === 'heal');
  // 首次接敌 (official voice type ENCOUNTER_ENEMY, ≥ 3 s between two such lines): one event the first time a unit
  // attacks an enemy, whatever the attack is — the client answers with that operator's 行动开始 line (audio.js voice).
  if (!isHeal && u.side === 'ally' && !u.mem.engaged && targets.some((t) => t && t.side === 'enemy')) {
    u.mem.engaged = true;
    b._ev(['engage', u.id]);
  }
  const ranged = !prof._fortressMelee && prof.attack === 'ranged' && prof.projectile && prof.projectile !== 'none' && prof.projectile !== 'beam';
  const vis = swingKind(prof);
  // the sounds of this strike, the 'atk' events' 9th field (docs/rules/audio.md 「키트가 사건에 싣는 소리 키」): the ones of the
  // ability it is (`signal`: they stand in for the attack's cues, an empty list for none), else the profile's, beside the cues
  const k = opts?.signal ? opts.k ?? null : soundsOf(prof.strikeK, b, u, prof);
  const spell = /** @type {number} */ (opts?.spell) > 0 ? opts?.spell : null;
  // 秘术师: the stored energies leave with this attack, at its main target (professions.js installMystic)
  const energy = targets.length && !isHeal && prof.releaseEnergy ? prof.releaseEnergy(b, /** @type {ProfiledUnit} */ (u)) : 0;
  if (!targets.length) {
    const at = ranged ? opts?.at : null;
    emptySpell(b, u, vis, opts?.signal, k, spell, at, attackId);
    if (at) shootAt(b, u, prof, at, { isSkill, index: 0, attackId, energy: 0, ...(opts?.signal ? { signal: opts.signal } : {}) });
  }
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    // opts.signal (Battle.forceAttack): the client's ability this attack is — a talent's own attack ('T.1'), for its sound;
    // opts.spell (1, 2 …): a later spell of the attack that struck last — an ability that strikes again after `_triggerDelta`
    // (MultiRangedAttack `_additionalTimes`) sent as an attack of its own — in the 8th field, so the view plays that cast's
    // ON_SPELL_ON effects again instead of starting another cast (docs/rules/fx.md 「시전 이펙트 시점·붙는 대상」 ①)
    // the 10th field: a summon's prefab mode whose shot record this attack flies (tokenShotMode — display only: the view flies
    // it that record's way, render/fx/speeds.js opShot)
    // the 12th: this attack's number, its damage's and heals' `attackId` (the 'dmg' 11th field, the 'heal' 8th) — which attack a
    // hit is of (docs/rules/audio.md 「공격 소리 신호」 「나는 중인 공격」)
    b._ev(['atk', u.id, t.id, vis, opts?.signal || null, null, null, spell, k ?? null, tokenShotMode(u) || null, null, attackId]);
    // the official shot of this attack (opShot): its flight time, or none (the hit at the strike)
    const shot = ranged ? opShot(u, t, opts?.signal) : undefined;
    if (isHeal) {
      // a heal shot heals as it reaches its ally (赫默's projectile_silent); one that died meanwhile is not healed
      const on = !!(u.skill && u.skill.active);
      if (shot && shot.speed > 0) b.addProjectile({ from: u, target: t, speed: shot.speed, visual: prof.projectile, source: u, wait: shot.wait, ends: shotEndsOf(u, t, shot), onHit: (/** @type {ShotHit} */ c) => { if (c.target) doHeal(b, u, prof, c.target, attackId, on); } });
      else if (shot?.turns) b.addProjectile({ from: t, target: t, turns: shot.turns, visual: 'none', source: u, onHit: (/** @type {ShotHit} */ c) => { if (c.target) doHeal(b, u, prof, c.target, attackId, on); } });
      else doHeal(b, u, prof, t, attackId);
      continue;
    }
    const info = { isSkill, index: i, attackId, energy: i === 0 ? energy : 0, ...(opts?.signal ? { signal: opts.signal } : {}),
      ...(firesCached(u, t, opts?.signal) ? { cachedAtk: { atk: u.s.atk, atkScaleMul: u.s.atkScaleMul } } : {}) };
    const foe = t.side === 'enemy' || b.isAllyTarget(t);
    if (foe && prof.passShot) {
      throwPassShot(b, u, prof, t, info);
    } else if (ranged && foe && prof.projectile === 'boomerang') {
      throwBoomerang(b, u, prof, t, info);
    } else if (ranged && foe && shot && !(shot.speed > 0)) {
      // no flight: the hit at the strike (no projectile, or one without a movement: 能天使's Default attack, 夕), or in the
      // turn an AttachToTarget's comes (projectiles.js attachTurns: it reaches in its own first turn, the next step, or after
      // its `_delayToStart`; 迷迭香 S2 hits at the end of its 1.2 s life)
      // A shot that lands later carries the attack as it was fired (the client's projectile holds its own hit behaviours):
      // the profile is copied now, so a skill ending meanwhile (迷迭香 S2's splash radius and aftershocks) does not change it.
      if (shot.turns) {
        const fired = { ...prof };
        // A splash AttachToTarget (烛煌 S3, 维什戴尔 S2, 迷迭香 S2) is put on its target's spot once (`_keepUpdate` 0) and
        // does not stop when the target dies (`_stopIfTargetDead` 0): its collider (the splash radius) hits the enemies
        // around that spot as it stops / reaches (HitBehaviour), whether its target is still there or not; a `trace` one
        // hits its live target wherever it stands too (Projectile._DealHitTraceTarget: ValidAndAlive) — official client
        const x0 = t.x, y0 = t.y, spot = fired.splashRadius > 0;
        b.addProjectile({ from: t, to: spot ? { x: x0, y: y0 } : null, target: spot ? null : t, turns: shot.turns, visual: 'none', source: u, onHit: (/** @type {ShotHit} */ c) => {
          if (!spot) { if (c.target) resolveHit(b, u, fired, c.target, info, c.x, c.y); return; }
          const main = t.alive && !t.hidden && (shot.trace || b.foesInColliderRadius(x0, y0, fired.splashRadius).includes(t)) ? t : null;
          resolveHit(b, u, fired, main, { ...info, spot: true }, x0, y0);
        } });
      }
      else resolveHit(b, u, prof, t, info, t.x, t.y);
    } else if (ranged && foe) {
      const speed = shot ? shot.speed : (/** @type {Readonly<Record<string, number>>} */ (PROJECTILE_SPEEDS)[prof.projectile] ?? PROJECTILE_SPEED);
      // projectiles land even if the shooter died meanwhile (damage is credited to it) — all but those its cast waits for (linkcast.js)
      linkShot(u, b.addProjectile({ from: u, target: t, speed, visual: prof.projectile, source: u, hitDead: prof.splashRadius > 0, wait: shot?.wait, ends: shotEndsOf(u, t, shot),
        onCut: u.linkCast?.link.trace ? (/** @type {ShotHit} */ c) => resolveHit(b, u, { ...prof, splashRadius: 0, chain: null }, c.target, info, c.x, c.y) : null,
        onHit: (/** @type {ShotHit} */ c) => resolveHit(b, u, prof, c.target, c.projectile?.cachedAtk ? { ...info, cachedAtk: c.projectile.cachedAtk } : info, c.x, c.y) }));
    } else if (prof._fortressMelee && modeShot(u)?.combat) {
      // a 要塞's blow where its mode's blocked attack fires no projectile (the official MeleeAttack / BlockedMeleeAttack of
      // 号角's Default, S1 and S3, 灰毫's Default: shot `combat`): a plain melee hit, no explosion
      resolveHit(b, u, { ...prof, splashRadius: 0 }, t, info, t.x, t.y);
    } else if (prof._fortressMelee && modeShot(u)?.melee) {
      // 号角 S2's BlockedRangedAttack / SelfRangedAttack put a projectile on the enemy (AttachToTarget that keeps to it, life 0):
      // it bursts as it stops, in its first turn — the next step —, where the enemy stands then, or fell. The profile is the
      // attack's own (a skill ending with this bullet does not change it).
      const fired = { ...prof };
      attachShot(b, u, t, modeShot(u)?.melee, (x, y) => resolveHit(b, u, fired, t.alive && !t.hidden ? t : null, { ...info, spot: true }, x, y));
    } else {
      // a blow that lands on this target later than the strike (谬因: `_hitInterval` per turn of her path): a later spell of the
      // same attack, on the target if it still stands
      const late = foe && prof.hitLater ? prof.hitLater(b, u, t) : 0;
      if (late > 0) {
        const fired = { ...prof };
        laterSpell(b, u, late, () => { if (t.alive && !t.hidden) resolveHit(b, u, fired, t, info, t.x, t.y); });
      } else resolveHit(b, u, prof, t, info, t.x, t.y);
    }
    if (foe && prof.funnelMul) droneShots(b, u, prof, t, info);
  }
  if (b._hooks.attack) b.emit('attack', { attacker: u, targets, isSkill, spell: opts?.spell ?? 0 });
  b._buffCheck(u);   // OnAfterAttack
  if (u.skill) u.skill.onAttackPerformed(targets, isSkill, !!(opts && opts.noAmmo));
  const afterAttack = prof.afterAttack;
  if (afterAttack) b._safe(() => afterAttack(b, /** @type {ProfiledUnit} */ (u), targets, opts?.at), 'profile.afterAttack', u);
}

/**
 * The projectile of an attack whose targets are all gone at its strike, fired at the spot `at` its main target stood on as the
 * swing began (`toPos`: `RangedAttack.DoCastOnTargets`, `_emitToInputPosWhenTargetIsInvalid` — one, whatever the number of
 * targets): a splash one bursts there on whoever is within its radius, a boomerang turns back there and is caught, any other
 * reaches nobody (its hit is the target's it was fired at). docs/rules/sim.md 「일반 공격 타이밍」 「대상 없는 타격의 투사체」.
 * @param {Battle} b @param {Unit} u @param {AttackProfile} prof @param {{ x: number, y: number }} at @param {HitInfo} info
 */
function shootAt(b, u, prof, at, info) {
  if (prof.projectile === 'boomerang') { throwBoomerang(b, u, prof, null, info, at); return; }
  const shot = opShot(u, null, info.signal);
  if (shot && !(shot.speed > 0)) return;
  const cachedAtk = shot?.cached ? { atk: u.s.atk, atkScaleMul: u.s.atkScaleMul } : undefined;
  b.addProjectile({ from: u, to: { x: at.x, y: at.y }, speed: shot ? shot.speed : (/** @type {Readonly<Record<string, number>>} */ (PROJECTILE_SPEEDS)[String(prof.projectile)] ?? PROJECTILE_SPEED),
    visual: prof.projectile, source: u, wait: shot?.wait, ends: shot?.from ? shotEnds(shot, shotEnd(u), at) : null,
    // (a kit may land it on a unit of its own choice: 丰川祥子's note)
    onHit: (/** @type {ShotHit} */ c) => resolveHit(b, u, prof, c.target, cachedAtk ? { ...info, cachedAtk: c.projectile?.cachedAtk ?? cachedAtk } : info, c.x, c.y) });
}

/**
 * An attack that sends a projectile straight through (profile `passShot` { speed, life, radius }): from `u` towards `t`'s centre
 * as it strikes, straight ahead of `u` when that is where it stands, `speed` tiles / s for `life` s (`_lifeTimeType` LIMITED: it
 * stops in its life's last turn before it hits). Each turn it hits (resolveHit, this attack's profile) every enemy it touches
 * within `radius` that it has not hit yet (MultiHitBehaviour, `_keepAlreadyHitTime` −1) — docs/rules/sim.md 「투사체가 닿고
 * 멈추는 때」: 凛御银灰 S3's bird. `at`: the unit it leaves from when that is not `u` (his bird on another operator); the hits
 * are `u`'s either way. Returns its direction (a unit vector).
 * @param {Battle} b @param {Unit} u @param {AttackProfile} prof @param {Unit} t @param {HitInfo} info @param {Unit} [at]
 * @returns {{ x: number, y: number }}
 */
export function throwPassShot(b, u, prof, t, info, at = u) {
  const { speed, life, radius } = /** @type {{ speed: number, life: number, radius: number }} */ (prof.passShot);
  const dx = t.x - at.x, dy = t.y - at.y, len = hypot(dx, dy);
  const dir = len > 1e-5 ? { x: dx / len, y: dy / len } : { x: at.fwd[1], y: at.fwd[0] };
  const fired = { ...prof }, hit = new Set();
  b.addProjectile({ from: at, dir, speed, maxAge: (lifeTurns(life) - 1.5) * TICK, visual: 'none', source: u, fixed: true,
    sweep: (p) => {
      for (const e of b.foesInRadius(p.x, p.y, radius)) if (!hit.has(e)) { hit.add(e); if (e.alive) resolveHit(b, u, fired, e, info, e.x, e.y); }
      return null;
    } });
  return dir;
}

/**
 * 回环射手 boomerang (projectile 'boomerang', professions.js loopshooter): it flies out to the target at
 * PROJECTILE_SPEEDS.boomerang and the attack hits on arrival; a target that died / vanished meanwhile is not hit (the
 * boomerang still flies to its last position — a splash profile would burst there), then it flies back to the thrower's
 * current position at BOOMERANG_RETURN_SPEED, dealing nothing on the way back, and is caught (u.trait.boomerangsOut −1:
 * the thrower attacks again once every boomerang is back). One whose thrower was knocked out / withdrew meanwhile flies on
 * (official client: the projectile's `_stopWhenSourceInvalid` is off, and the thrower is recycled at once, so its `source`
 * is no longer valid): it strikes as it would, then stops where it would turn back (`Comeback` without a source), or, on
 * its way back already, at the last place the thrower stood — never at a later deployment of it (the deploy hook hands that
 * one a fresh boomerang). Nothing is caught there; the profile's `boomerangStop` { battle, unit, x, y } runs instead.
 * Content: a catch fires the hook `boomerangCaught` { unit, attackId, isSkill, x, y } (娜仁图亚 LPS-Y "每回收5次回旋投射物",
 * S3 "投射物全部回收时"); an attack profile with `boomerangOnward(ctx)` (a skill's attack override: 娜仁图亚 S1's bounces,
 * S2's dash) takes the flight over after the first hit — ctx { battle, unit, profile, target, x, y, attackId, isSkill,
 * home() (the thrower still stands), hit(target, x, y) (resolveHit with this attack's profile), comeBack(x, y) (sends it
 * back from there, once; returns the return projectile, or null when it stops there) } — also without its thrower; a
 * content error there sends it back from the hit point.
 * `t` null: thrown at the spot `at` its target stood on (shootAt) — out and back, nobody hit.
 * @param {Battle} b @param {Unit} u @param {AttackProfile} prof @param {Unit | null} t @param {HitInfo} info @param {{ x: number, y: number } | null} [at]
 */
export function throwBoomerang(b, u, prof, t, info, at = null) {
  const seq = u.deploySeq;
  // it leaves her muzzle for the target's hit point (shotEndsOf); on the way back it flies from where it reached to her own
  // hit point (AdvancedMovement.Comeback / ParacurveMovement.Comeback: `m_targetMountPoint` = the thrower's hitMountPoint,
  // 공식 클라에서 확인 — docs/rules/sim.md 「투사체의 출발·도착 점」)
  const shot = opShot(u, t), ends = t ? shotEndsOf(u, t, shot) : shot?.from && at ? shotEnds(shot, shotEnd(u), at) : null;
  u.trait.boomerangsOut = (u.trait.boomerangsOut || 0) + 1;
  const home = () => u.alive && u.deployed && u.deploySeq === seq;
  const stop = (/** @type {number} */ x, /** @type {number} */ y) => {
    if (typeof prof.boomerangStop === 'function') b._safe(() => prof.boomerangStop({ battle: b, unit: u, x, y }), 'boomerang.stop', u);
  };
  let sent = false;
  /** `lead`: how far off (x, y) it turns back — the hit point it reached (`ends.to`), none from a kit's own spot */
  const comeBack = (/** @type {number} */ x, /** @type {number} */ y, /** @type {readonly number[] | null} */ lead = null) => {
    if (sent) return null;
    sent = true;
    if (!home()) { stop(x, y); return null; }
    const back = shotEnds(null, { x, y }, { x: u.x, y: u.y, dir: u.dir, face: u.face, hitAt: u.def?.hitAt }).to;
    // hitDead: flies on to the thrower's last position (hidden, or off the field), caught there when it is still home
    return b.addProjectile({ from: { x: x + (lead?.[0] ?? 0), y: y + (lead?.[1] ?? 0) }, target: u, speed: BOOMERANG_RETURN_SPEED, ends: { from: [0, 0], to: back },
      visual: 'boomerangReturn', source: u, hitDead: true,
      onHit: (/** @type {ShotHit} */ r) => {
        if (!home()) { stop(r.x, r.y); return; }
        if (!(/** @type {number} */ (u.trait.boomerangsOut) > 0)) return;
        /** @type {{ boomerangsOut: number }} */ (u.trait).boomerangsOut--;
        if (b._hooks.boomerangCaught) b.emit('boomerangCaught', { unit: u, attackId: info.attackId ?? 0, isSkill: !!info.isSkill, x: r.x, y: r.y });
      } });
  };
  b.addProjectile({ from: u, target: t, to: t ? null : at, speed: PROJECTILE_SPEEDS.boomerang, ends, visual: 'boomerang', source: u, hitDead: true,
    onHit: (/** @type {ShotHit} */ c) => {
      // (guarded on its own: a content error in the hit must not cost the thrower its boomerang for the battle)
      if (c.target || prof.splashRadius > 0) b._safe(() => resolveHit(b, u, prof, c.target, info, c.x, c.y), 'boomerang.hit', u);
      if (typeof prof.boomerangOnward === 'function') {
        const ctx = { battle: b, unit: u, profile: prof, target: c.target, x: c.x, y: c.y, attackId: info.attackId ?? 0, isSkill: !!info.isSkill,
          home, comeBack, hit: (/** @type {Unit | null} */ tgt, /** @type {number} */ x, /** @type {number} */ y) => b._safe(() => resolveHit(b, u, prof, tgt, info, x, y), 'boomerang.hit', u) };
        if (b._safe(() => { prof.boomerangOnward(ctx); return true; }, 'boomerang.onward', u) === true) return;
      }
      comeBack(c.x, c.y, ends?.to ?? null);
    } });
}

/**
 * The attached drones of a 驭械术师's attack (`prof.hits` of them), each with a projectile of its own — official client: the
 * attack's cast on its target triggers the `Funnel` ability (the trait's buff, ON_ABILITY_CAST_ON_TARGET → TriggerAbility;
 * 荒芜拉普兰德's MultiFunnelsNormalAttack casts its `_funnelActions`), whose own cast comes one frame later, so its projectile
 * leaves a step after the attack's (the shot's `wait` / `turns` + 1) from the drone's own point and lands on its own. The ramp
 * steps as each drone is cast (FunnelNormalAttack / MultiFunnelNormalAttack.OnCastOnTarget: the scale goes into the shot's
 * damage), once for all of them where `funnelOnce` (MultiFunnelTrait `_normalAttackMultiFunnelsButSingleAbility`).
 * docs/rules/sim.md 「驭械术师 평타」
 * @param {Battle} b @param {Unit} u @param {AttackProfile} prof @param {Unit} t @param {HitInfo} info
 */
function droneShots(b, u, prof, t, info) {
  const own = modeShot(u)?.drone ?? u.def?.shot?.base?.drone;
  const n = prof.hitsFn ? prof.hitsFn(b, /** @type {ProfiledUnit} */ (u), info) : Math.max(1, prof.hits || 1);
  let scale = 1;
  for (let i = 0; i < n; i++) {
    if (i === 0 || !prof.funnelOnce) scale = prof.funnelMul?.(b, /** @type {ProfiledUnit} */ (u), t, info) ?? 1;
    const k = scale, shot = own?.[Math.min(i, own.length - 1)];
    const onHit = (/** @type {ShotHit} */ c) => { if (c.target) droneHit(b, u, prof, c.target, info, i, k); };
    if (shot && !(shot.speed > 0)) b.addProjectile({ from: t, target: t, turns: (shot.turns ?? 1) + 1, visual: 'none', source: u, onHit });
    else b.addProjectile({ from: u, target: t, speed: shot?.speed ?? PROJECTILE_SPEEDS.drone, visual: 'none', source: u, wait: (shot?.wait ?? 0) + 1, ends: shotEndsOf(u, t, shot), onHit });
  }
}

/**
 * The hit of attached drone `i`: additional damage (PRTS 分支特性信息 驭械术师 「额外伤害」) of the same attack, no attack of its
 * own; `ramp` its scale as it was cast. A talent that rolls on each damage (`dmgMul`: 至简's) rolls for it too.
 * @param {Battle} b @param {Unit} u @param {AttackProfile} prof @param {Unit} target @param {HitInfo} info @param {number} i @param {number} ramp
 */
function droneHit(b, u, prof, target, info, i, ramp) {
  const m = typeof prof.dmgMul === 'function' ? prof.dmgMul(b, /** @type {ProfiledUnit} */ (u), target) : prof.dmgMul;
  const mul = (prof.atkScale ?? 1) * u.s.atkScaleMul * (prof.skillDmgMul ?? 1) * (Number.isFinite(m) ? /** @type {number} */ (m) : 1);
  b.dealDamage(u, target, { amount: u.s.atk * mul * ramp, type: prof.dmgType, isAttack: false, isSkill: info.isSkill, tags: [...(prof.tags || []), 'addition', 'funnel'],
    attackId: info.attackId ?? 0, strike: i, signal: info.signal, k: prof.funnelK });
}

/**
 * Apply one attack hit (called on impact for projectiles). `target` may be null (splash on a dead target's spot).
 * `info.cachedAtk` { atk, atkScaleMul } — the attacker's ATK and 攻击倍率 multiplier when it fired, used instead of the
 * values at impact (client RangedAttack `_useCachedAtkOnly`: the shot record's `cached`); content sets it on the projectile
 * (`projectile.cachedAtk`) for a shot it fires again later.
 * `info.spot`: the splash stays centred on (x, y) instead of following the target (a shot's collider left where it was fired).
 * @param {Battle} b @param {Unit} u @param {AttackProfile} prof @param {Unit | null} target @param {HitInfo} info
 * @param {number} x @param {number} y
 */
export function resolveHit(b, u, prof, target, info, x, y) {
  const outer = enterAttack(u, { isSkill: info.isSkill, tags: prof.tags, signal: info.signal });
  try { landHit(b, u, prof, target, info, x, y); } finally { leaveAttack(outer); }
}

/** resolveHit's work. @param {Battle} b @param {Unit} u @param {AttackProfile} prof @param {Unit | null} target @param {HitInfo} info @param {number} x @param {number} y */
function landHit(b, u, prof, target, info, x, y) {
  const cached = info.cachedAtk;
  const atk = cached?.atk ?? u.s.atk;
  const expect = cached ? { expect: { cached: atk } } : null;   // (its red number: damage.js expectedOf)
  const scale = (prof.atkScale ?? 1) * (cached?.atkScaleMul ?? u.s.atkScaleMul);
  let dealtTotal = 0;
  const baseType = prof.dmgType === 'heal' || prof.dmgType === 'none' ? 'phys' : prof.dmgType;
  const skillMul = prof.skillDmgMul ?? 1;
  const attackId = info.attackId ?? 0;
  // per-victim callbacks (main target, every splash / chain victim): profile `onEachHit(b, u, victim, hctx)` and
  // SkillSpec `attack.onEachHit(ctx)` — `attack.onHit` stays once per attack with the main target
  const each = prof.onEachHit || prof.skillOnEachHit ? (/** @type {Unit} */ victim, /** @type {number} */ dealt, /** @type {string} */ kind) => {
    const hc = { dealt, kind, isSplash: kind === 'splash', isChain: kind === 'chain', main: target, attackId, isSkill: info.isSkill, index: info.index };
    if (prof.onEachHit) b._safe(() => prof.onEachHit(b, u, victim, hc), 'profile.onEachHit', u);
    if (prof.skillOnEachHit && u.skill) {
      const fn = prof.skillOnEachHit;
      b._safe(() => fn({ battle: b, unit: u, skill: u.skill, bb: /** @type {SkillRuntime} */ (u.skill).bb, target: victim, ...hc }), 'skill.attack.onEachHit', u);
    }
  } : null;
  // the attack ability's `_activeBuffs` that are no plain status of the main target (`onHitStatus`): `beforeEachHit`, on every
  // victim right before its damage (profile `(b, u, victim, hctx)`, SkillSpec `attack.beforeEachHit(ctx)`)
  const before = prof.beforeEachHit || prof.skillBeforeEachHit ? (/** @type {Unit} */ victim, /** @type {string} */ kind) => {
    const hc = { kind, isSplash: kind === 'splash', isChain: kind === 'chain', main: target, attackId, isSkill: info.isSkill, index: info.index };
    if (prof.beforeEachHit) b._safe(() => prof.beforeEachHit(b, u, victim, hc), 'profile.beforeEachHit', u);
    if (prof.skillBeforeEachHit && u.skill) {
      const fn = prof.skillBeforeEachHit;
      b._safe(() => fn({ battle: b, unit: u, skill: u.skill, bb: /** @type {SkillRuntime} */ (u.skill).bb, target: victim, ...hc }), 'skill.attack.beforeEachHit', u);
    }
  } : null;
  if (target && target.alive) {
    // the attack ability's `_activeBuffs` (`_additiveActiveBuffs`): on the target before its damage, which meets them, so a
    // cancelled or a killing hit leaves them too (docs/rules/sim.md 「타격의 버프는 그 피해보다 먼저 붙는다」)
    const st = prof.onHitStatus;
    if (st) b.applyStatus(target, st.key, { duration: typeof st.duration === 'function' ? st.duration(target) : st.duration, source: u, value: st.value });
    if (prof.chain?.sluggish) b.applyStatus(target, 'sluggish', { duration: prof.chain.sluggish, source: u });
    if (before) before(target, 'main');
    let mulT = skillMul;
    if (prof.dmgMul) { const m = typeof prof.dmgMul === 'function' ? prof.dmgMul(b, /** @type {ProfiledUnit} */ (u), target) : prof.dmgMul; if (Number.isFinite(m)) mulT *= /** @type {number} */ (m); }
    // Unreleased drones' hits are their own shots (droneShots): here the body, one hit at the attack's first target whatever
    // the number of drones.
    const hits = prof.funnelMul ? (info.index === 0 ? 1 : 0) : prof.hitsFn ? prof.hitsFn(b, /** @type {ProfiledUnit} */ (u), info) : Math.max(1, prof.hits || 1);
    // `hitDmgMul` (professions.js header): each instance's 伤害倍率 — the DamageInfo `mul`, after DEF / RES — and only the
    // first instance may give 受击回复 (砾's two 50 % hits, PRTS 砾 特性备注)
    const split = Number.isFinite(prof.hitDmgMul) && prof.hitDmgMul > 0 ? prof.hitDmgMul : null;
    let dealtMain = 0;
    // the shot's sound on the unit it was aimed at, once (`[]`: none of its hits sounds — 丰川祥子's notes, whose HIT is the kit's fx)
    const ownK = info.signal ? null : soundsOf(prof.hitK, b, u, prof), restK = ownK?.length === 0 ? ownK : null;
    for (let h = 0; h < hits && target.alive; h++) {
      /** @type {DamageIn} */
      const d = { amount: atk * scale * mulT, type: baseType, isAttack: true, isSkill: info.isSkill,
        tags: prof.tags || [], attackId, strike: h + (prof.strike0 ?? 0), signal: info.signal,
        k: info.k ?? (h === 0 ? ownK : restK),   // (a kit's hit that names its sound)
        ...expect,
        ...(info.moment ? { moment: info.moment, momentOnVoid: !!info.momentOnVoid } : null) };   // (and its effect moment: the 'dmg' 9th field)
      if (split != null) { d.mul = split; if (h > 0) d.noSp = true; }
      dealtMain += b.dealDamage(u, target, d);
    }
    dealtTotal += dealtMain;
    if (each) each(target, dealtMain, 'main');
    if (!info.spot) { x = target.x; y = target.y; }   // (a shot whose collider stays where it was fired: that spot)
  }
  // splash: the circle collider of the attack's selector (MeleeAttack …) or of its projectile (HitBehaviour) around the target's
  // position — both a 2D physics overlap with the enemies' colliders (docs/rules/sim.md 「원 충돌체로 고르는 스플래시」)
  if (prof.splashRadius > 0) {
    const r = prof.splashRadius;
    const sc = prof.splashScale ?? 1;
    const foes = b.foesInColliderRadius(x, y, r);
    if (prof.splashBlocked) for (const e of b.blockedTargets(u, prof)) if (!foes.includes(e)) foes.push(e);
    for (const e of foes) {
      if (e === target) continue;
      if (prof.groundOnly && e.isFlying) continue;
      if (prof.splashGroundOnly && e.isFlying) continue;   // a shot that reaches air but splashes on the ground (“不眠雪山”)
      if (!prof.canHitFly && e.isFlying && !prof.splashHitsFly) continue;
      if (e.s.flags.untargetable) continue;
      if (before) before(e, 'splash');
      const d = b.dealDamage(u, e, { amount: atk * scale * sc * skillMul, type: baseType, isAttack: true, isSplash: true, isSkill: info.isSkill, attackId, ...expect });
      dealtTotal += d;
      if (each) each(e, d, 'splash');
    }
  }
  // chain
  if (prof.chain && target) {
    const hit = new Set([target.id]);
    let prev = target;
    const n = Math.max(1, prof.chain.count || 3);
    for (let k = 1; k < n; k++) {
      let best = null, bd = Infinity;
      // (ChainedSelector: the enemies its circle collider touches, the nearest position first — docs/rules/sim.md 「원 충돌체로 고르는 스플래시」)
      for (const e of b.foesInColliderRadius(prev.x, prev.y, prof.chain.radius || CHAIN_RADIUS)) {
        if (hit.has(e.id) || !canTargetEnemy(u, e, prof)) continue;
        const d = hypot(e.x - prev.x, e.y - prev.y);
        if (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && best && e.spawnSeq < best.spawnSeq)) { bd = d; best = e; }
      }
      if (!best) break;
      hit.add(best.id);
      b._ev(['atk', prev.id, best.id, 'chain', null, u.id, target.id]); // + the shooter and the chain's first unit (docs/SIM.md)
      if (prof.chain.sluggish) b.applyStatus(best, 'sluggish', { duration: prof.chain.sluggish, source: u }); // (as the main target's)
      if (before) before(best, 'chain');
      const d = b.dealDamage(u, best, { amount: atk * scale * skillMul * powi(1 - (prof.chain.falloff ?? 0.15), k), type: baseType, isAttack: true, isSkill: info.isSkill, tags: ['chain'], attackId, ...expect });
      dealtTotal += d;
      if (each) each(best, d, 'chain');
      prev = best;
    }
  }
  const hctx = { dealt: dealtTotal, x, y, isSkill: info.isSkill, profile: prof, attackId };
  const afterHit = prof.afterHit;
  // (`target` null for a shot without one: the callbacks are typed with the unit they get otherwise)
  if (afterHit) b._safe(() => afterHit(b, /** @type {ProfiledUnit} */ (u), /** @type {Unit} */ (target), hctx), 'profile.afterHit', u);
  if (prof.skillOnHit && u.skill) {
    const fn = prof.skillOnHit;
    b._safe(() => fn({ battle: b, unit: u, skill: u.skill, bb: /** @type {SkillRuntime} */ (u.skill).bb, target, dealt: dealtTotal, x, y, attackId }), 'skill.attack.onHit', u);
  }
  if (u.skill && u.skill.active && u.skill.spec.onHit && !waitingCast(u, prof)) {
    const fn = u.skill.spec.onHit;
    b._safe(() => fn({ battle: b, unit: u, skill: u.skill, bb: /** @type {SkillRuntime} */ (u.skill).bb, target, dealt: dealtTotal, x, y, attackId }), 'skill.onHit', u);
  }
}

/**
 * The next unit of a 链愈师 heal chain of `healer` from `prev` — PRTS 分支特性信息 链愈师: "跳跃范围为x-4，无特殊说明的场合一次
 * 治疗链不会对已跳跃过的单位重复跳跃", "优先跳跃至范围内生命比例最低＞部署时间点最晚的我方单位。可选择满生命我方单位为跳跃目标，但仍受
 * 禁疗制约": an ally on the 3×3 of tiles around prev's (range x-4), not yet in this chain (`seen` ids), no device, no hidden
 * or 孤立 unit, no unit of category TRAP_OR_ITEM (Battle.allySelectable), no 禁疗 / 无法被治疗 one (as Battle.injuredAlliesInKeys: the healer's `healThrough` lets its own summon in —
 * 凯尔希 / Mon3tr); the lowest HP ratio first — a full-HP ally too, healed for nothing, and the chain jumps on from it —,
 * then the latest deployed (aggroSeq). Null when none. Shared by the profession (doHeal) and Mon3tr's kit. `opts`: a jump
 * selector's options (the client's TargetOptions) — `ignoreAllyTargetFree` takes a 孤立 ally, `ignoreHealFree` a 禁疗 one
 * (Mon3tr's ChainedSelectorWithFilter). A flag `healFree` ally is never skipped here — the heal decides (its `ignoreHealFree`);
 * a flag `noHeal` ally is without that option, a profile's `noHeal` always.
 * @param {Battle} b @param {Unit} healer @param {Unit} prev @param {Set<unknown>} seen ids
 * @param {{ ignoreAllyTargetFree?: boolean, ignoreHealFree?: boolean } | null} [opts]
 * @returns {Unit | null}
 */
export function chainHealNext(b, healer, prev, seen, opts = null) {
  const through = healer && healer.profile && typeof healer.profile.healThrough === 'function' ? healer.profile.healThrough : null;
  const r0 = prev.tileR, c0 = prev.tileC;
  let best = null;
  for (const a of b.allyUnits) {
    if (!a.alive || !a.deployed || a.hidden || a.kind === 'device' || seen.has(a.id)) continue;
    if (Math.abs(a.tileR - r0) > 1 || Math.abs(a.tileC - c0) > 1) continue;
    if (a !== healer && a.s.flags.trapCategory) continue;   // category TRAP_OR_ITEM: the jump selectors take 1 DEFAULT (Battle.allySelectable)
    if (a !== healer && ((a.s.flags.isolated && !(opts && opts.ignoreAllyTargetFree))
      || (a.s.flags.noHeal && !(through && through(healer, a)) && !(opts && opts.ignoreHealFree)) || (a.profile && a.profile.noHeal))) continue;
    if (!best || a.hpRatio < best.hpRatio - 1e-12 || (Math.abs(a.hpRatio - best.hpRatio) <= 1e-12 && a.aggroSeq > best.aggroSeq)) best = a;
  }
  return best;
}

/**
 * A 链愈师 heal chain with "不会衰减的额外跳跃对象" from `main`, healed first (ChainLightningHitBehaviour.DoSelectTargetToHit,
 * ChainedSelectorWithFilter; PRTS 分支特性信息 链愈师): `h.free(unit)`: the unit takes no target of `h.count` and the next jump does not
 * decay; `h.up(unit)`: the rate is × `h.upScale` from that unit on — the rate carries from jump to jump, the unit's own heal decays as usual
 * (乌啾 T1). `each(unit)`: every unit of the chain as it is healed, whether or not it lost HP.
 * @param {Battle} b @param {Unit} u @param {Unit} main @param {number} base the main unit's heal
 * @param {{ falloff?: number, count?: number, upScale?: number, free?: ((u: Unit) => unknown) | null, up?: ((u: Unit) => unknown) | null }} h
 *   the heal record (profile `heal`) @param {{ isSkill?: boolean, cont?: boolean } | undefined} hopts
 * @param {((unit: Unit) => void) | null} [each]
 */
export function chainHealWalk(b, u, main, base, h, hopts, each = null) {
  const step = 1 - (h.falloff ?? 0.25), n = Math.max(1, h.count || 3);
  const free = (/** @type {Unit} */ x) => !!(h.free && h.free(x)), up = (/** @type {Unit} */ x) => !!(h.up && h.up(x));
  let rate = up(main) ? h.upScale ?? 1 : 1;
  b.heal(u, main, base * rate, hopts);
  if (each) each(main);
  let calm = free(main), left = free(main) ? n : n - 1, prev = main;
  const seen = new Set([main.id]);
  while (left > 0) { // loop-cap: the chain stops when the next ally is missing
    const next = chainHealNext(b, u, prev, seen);
    if (!next) break;
    seen.add(next.id);
    if (up(next)) rate *= h.upScale ?? 1;
    if (calm) calm = false; else rate *= step;
    b._ev(['atk', prev.id, next.id, 'chainHeal', null, u.id, main.id]);
    b.heal(u, next, base * rate, hopts);
    if (each) each(next);
    if (free(next)) calm = true; else left--;
    prev = next;
  }
}

/**
 * A next-attack cast of the unit still waits and this hit is of an attack made without it (a normal swing or shot the
 * cast was made during): the skill's onHit is not that attack's. @param {Unit} u @param {AttackProfile} prof
 */
const waitingCast = (u, prof) => !!u.skill?.pending && !u.skill.isTimed && !prof.isSkill;

/** @param {Battle} b @param {Unit} u @param {AttackProfile} prof @param {Unit} t @param {number} attackId the attack it is of @param {boolean} [skillOn] */
function doHeal(b, u, prof, t, attackId, skillOn = !!(u.skill && u.skill.active)) {
  const atk = u.s.atk;
  const scale = (prof.atkScale ?? 1) * (prof.healScale ?? 1) * u.s.atkScaleMul;
  const h = prof.heal || { mode: 'single' };
  let amount = atk * scale;
  if (h.farMul && Math.max(Math.abs(t.tileR - u.tileR), Math.abs(t.tileC - u.tileC)) > (h.nearDist ?? 2)) amount *= h.farMul;
  // a kit's scale of this heal on `t` (`heal.scaleOn(b, u, t)` → { hp, ep }: 褐果's 脚踏实地 on low ground, her S2's
  // repeated target — the client's heal and element-heal scales of the ability, set as it is cast)
  const sc = h.scaleOn ? h.scaleOn(b, u, t) : null;
  if (sc && Number.isFinite(sc.hp)) amount *= sc.hp;
  if (h.elementHealRatio) reduceElement(t, atk * h.elementHealRatio * (sc && Number.isFinite(sc.ep) ? sc.ep : 1));
  // `isSkill`: a skill's heal (its profile at the attack), for a 'heal' handler that scales by it when the shot lands
  // after the skill (莎草 巧思乍现's next heal: the barrier ×shield_scale_skill)
  // `cont`: the attack ability's heals are flagged continuous (`_isCont`, data attackAnim `cont`): no common heal sound
  const cont = !!attackRecordOf(u)?.cont;
  // `k`: the sounds each of its heals makes on the unit (the profile's `healK`)
  const healK = prof.healK ?? null;
  const hopts = { attackId, ...(prof.isSkill ? { isSkill: true } : null), ...(cont ? { cont: true } : null), ...(healK != null ? { k: healK } : null) };
  if (h.mode === 'chain' && h.free) chainHealWalk(b, u, t, amount, h, hopts);
  else b.heal(u, t, amount, hopts);
  if (h.mode === 'chain' && !h.free) {
    const seen = new Set([t.id]);
    let prev = t;
    const n = Math.max(1, h.count || 3);
    for (let k = 1; k < n; k++) {
      const best = chainHealNext(b, u, prev, seen);
      if (!best) break;
      seen.add(best.id);
      b._ev(['atk', prev.id, best.id, 'chainHeal', null, u.id, t.id]);
      b.heal(u, best, amount * powi(1 - (h.falloff ?? 0.25), k), hopts);
      prev = best;
    }
  }
  if (prof.afterHeal) b._safe(() => prof.afterHeal(b, u, t, { amount }), 'profile.afterHeal', u);
  // the skill on at the attack (`skillOn`): a heal shot lands after a next-heal skill ended (流明 S1 沐雨's rain)
  if (skillOn && u.skill && u.skill.spec.onHit && !waitingCast(u, prof)) {
    const fn = u.skill.spec.onHit;
    b._safe(() => fn({ battle: b, unit: u, skill: u.skill, bb: /** @type {SkillRuntime} */ (u.skill).bb, target: t, heal: amount, x: t.x, y: t.y }), 'skill.onHit', u);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// enemy routes

/**
 * Compile a RouteSpec into legs. With `rect`, positional legs are clamped onto the field: a checkpoint outside the
 * rect (e.g. h07_01's extra fly route along row 6) could never be reached because positions are clamped to the rect
 * every tick — the enemy would hover at the border forever instead of finishing its route.
 * @param {{ checkpoints?: { type: string, pos: number[], off?: number[] | null, time?: unknown }[] | null, end?: number[] | null }} route
 * @param {{ r0: number, r1: number, c0: number, c1: number } | null} [rect]
 */
export function compileRoute(route, rect = null) {
  /** @type {RouteLeg[]} */
  const legs = [];
  const cr = (/** @type {number} */ r) => (rect ? Math.max(rect.r0, Math.min(rect.r1, r)) : r);
  const cc = (/** @type {number} */ c) => (rect ? Math.max(rect.c0, Math.min(rect.c1, c)) : c);
  for (const cp of route.checkpoints || []) {
    if (cp.type === 'MOVE') legs.push({ t: 'move', r: cr(cp.pos[0]), c: cc(cp.pos[1]), ...(cp.off ? { dr: cp.off[0], dc: cp.off[1] } : {}) });
    else if (cp.type === 'PATROL') legs.push({ t: 'move', r: cr(cp.pos[0]), c: cc(cp.pos[1]), patrol: true });
    else if (cp.type === 'WAIT') legs.push({ t: 'wait', time: Number.isFinite(cp.time) ? Math.max(0, /** @type {number} */ (cp.time)) : 0 });
    else if (cp.type === 'DISAPPEAR') legs.push({ t: 'disappear' });
    else if (cp.type === 'APPEAR') legs.push({ t: 'appear', r: cr(cp.pos[0]), c: cc(cp.pos[1]) });
  }
  if (route.end) legs.push({ t: 'move', r: cr(route.end[0]), c: cc(route.end[1]), final: true });
  return legs;
}

/**
 * The leg after a PATROL_MOVE checkpoint `i` is reached (official client `BasicCursor.PatrolMoveCheckpoint.NextCursor`,
 * docs/rules/sim.md 「적이 걷는 법」 순찰): the next checkpoint when it is not a plain MOVE (another patrol point, a WAIT,
 * DISAPPEAR / APPEAR — `IsValidPatrolCheckPoint`: every checkpoint type but MOVE); else — a MOVE next, or no checkpoint
 * left (the route's end is no checkpoint) — the first of the unbroken run of such checkpoints that ends at `i`, so the
 * walk loops over that run; a patrol point with a MOVE (or nothing) before it goes on to `i + 1`. (Its 50-step guard
 * against a loop of zero-length legs is nextLeg's PATROL_LOOP_MAX.)
 * @param {ReadonlyArray<RouteLeg>} legs @param {number} i
 */
export function patrolNext(legs, i) {
  const loops = (/** @type {RouteLeg | undefined} */ L) => !!L && !L.final && (L.patrol || L.t !== 'move');
  if (loops(legs[i + 1])) return i + 1;
  let s = i;
  while (s > 0 && loops(legs[s - 1])) s--;
  return s < i ? s : i + 1;
}

/**
 * Build the waypoint list (world points) for the current move leg. Ground legs: the smoothed flow-field chain from
 * the enemy's tile (next[tile], next[next[tile]], …, the target) — straight to the target when no field reaches it.
 * The walk uses the first point and re-plans at the next tile (walkRoute); the rest is the remaining distance and what
 * a blink follows.
 * @param {Battle} b @param {Unit} e @param {LegPoint} leg
 */
export function planLeg(b, e, leg) {
  const R = /** @type {RouteState} */ (e.route);
  let pts;
  if (e.motion === 'FLY') {
    pts = [{ x: legX(leg), y: legY(leg) }];
  } else {
    const k = tileKey(b, e);
    const f = legField(b, leg.r, leg.c, k);
    pts = [];
    if (f) {
      let x = k;
      let guard = COLS * 32;
      while (x !== f.dest && guard-- > 0) {
        x = f.next[x];
        if (x < 0) break;
        pts.push({ x: x % COLS, y: (x / COLS) | 0 });
      }
    }
    const last = pts[pts.length - 1];
    if (last && last.x === leg.c && last.y === leg.r) pts.pop();
    pts.push({ x: legX(leg), y: legY(leg) });
    R.tile = k;
  }
  R.pts = pts;
  R.ptIdx = 0;
  R.version = b.grid.version;
  // suffix lengths for remaining-distance queries
  const suf = new Float64Array(pts.length);
  for (let i = pts.length - 2; i >= 0; i--) suf[i] = suf[i + 1] + hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  R.suffix = suf;
}

/** A step this vertical has no side (`MapUtil.CheckAlmostVertical`: |y| of its direction above 0.992). */
export const ALMOST_VERTICAL = 0.992;

/**
 * The side (−1 / 1) an enemy's next steps go to, 0 when they are all vertical or it has no move left: the first step of
 * its move leg, a vertical one passed over for the next turn (the client's `DirectionCursor.GetNextDirection`, then
 * `Enemy._CalculateFaceDirection`: almost vertical → `GetNextTurn`). @param {Battle} b @param {Unit} e
 */
export function routeSide(b, e) {
  const R = /** @type {RouteState} */ (e.route), leg = R.legs[R.legIdx];
  if (!leg || leg.t !== 'move') return 0;
  if (!R.pts || R.version !== b.grid.version) planLeg(b, e, leg);
  let x = e.x, y = e.y;
  for (const p of /** @type {Array<{ x: number, y: number }>} */ (R.pts)) {
    const dx = p.x - x, dy = p.y - y, d = hypot(dx, dy);
    if (d > 1e-5 && Math.abs(dy / d) <= ALMOST_VERTICAL) return dx < 0 ? -1 : 1;
    x = p.x; y = p.y;
  }
  return 0;
}

/**
 * Estimated length of legs after index `idx` (cached per grid version).
 * @param {Battle} b @param {Unit} e @param {number} idx
 */
function tailLength(b, e, idx) {
  const R = /** @type {RouteState} */ (e.route);
  if (R.tailVersion !== b.grid.version || !R.tail) {
    R.tail = new Float64Array(R.legs.length + 1);
    // walk legs backwards: need the start point of each move leg = target of the previous positional leg
    const starts = [];
    let pr = Math.round(e.spawnY ?? e.y), pc = Math.round(e.spawnX ?? e.x);
    for (let i = 0; i < R.legs.length; i++) {
      starts.push([pr, pc]);
      const L = R.legs[i];
      if (L.t === 'move' || L.t === 'appear') { pr = L.r; pc = L.c; }
    }
    for (let i = R.legs.length - 1; i >= 0; i--) {
      const L = R.legs[i];
      let len = 0;
      if (L.t === 'move') {
        const [sr, sc] = starts[i];
        len = hypot(L.r - sr, L.c - sc);
        if (e.motion !== 'FLY' && b.grid.inBounds(sr, sc)) {
          const f = legField(b, L.r, L.c, sr * COLS + sc);
          const fl = f ? b.grid.fieldLength(f, sr * COLS + sc) : Infinity;
          if (Number.isFinite(fl)) len = fl;
        }
      }
      R.tail[i] = R.tail[i + 1] + len;
    }
    R.tailVersion = b.grid.version;
  }
  return R.tail[idx] ?? 0;
}

/**
 * Remaining path distance of an enemy to its goal (tiles).
 * @param {Battle} b @param {Unit} e
 */
export function remainingDistance(b, e) {
  const R = /** @type {RouteState | null} */ (e.route);
  if (!R) return 0;
  let d = tailLength(b, e, R.legIdx + 1);
  const leg = R.legs[R.legIdx];
  if (leg && leg.t === 'move' && R.pts && R.ptIdx < R.pts.length) {
    const p = R.pts[R.ptIdx];
    d += hypot(p.x - e.x, p.y - e.y) + /** @type {Float64Array} */ (R.suffix)[R.ptIdx];   // (made with the plan)
  } else if (leg && leg.t === 'move') {
    d += hypot(legX(leg) - e.x, legY(leg) - e.y);
  }
  return d;
}

// ---------------------------------------------------------------------------------------------------------------
// enemy update

/** @param {Battle} b @param {Unit} e @param {number} dt */
export function updateEnemy(b, e, dt) {
  const R = /** @type {RouteState} */ (e.route);
  if (!e.alive) return;
  // hidden (teleporting) enemies only advance wait legs
  const stunned = e.s.flags.stun;
  const off = e.offField;   // (an enemy drawn again by a cast while it is hidden plays that cast out: spawns.js _showHidden)
  if (stunned || off || e.s.flags.fear) b._cutAttackStand(e);
  // 失衡 (UNBALANCE, battle/displacement.js _unbalance): a state machine, not a status — 浮空 ends it (PRTS 术语释义 浮空
  // 「触发浮空时清除受到的推/拉力…无法陷入失衡」); while it lasts the enemy neither walks nor starts a normal attack
  if (e.s.flags.levitate && /** @type {number} */ (e.unbalanceUntil) > b.time) e.unbalanceUntil = -Infinity;
  const unbalanced = b.time < /** @type {number} */ (e.unbalanceUntil) - 1e-9;   // (the 1e-9: a float-summed end such as 35/30 s keeps its frame)
  tickCursor(b, e, dt, R);
  if (atGoal(b, e, R)) { b.leak(e); return; }
  // the cooldown runs from the swing start, through a stun / freeze / sleep too (the client's `Entity.OnTick` →
  // `Ability.OnTick`; docs/rules/sim.md 「일반 공격 타이밍」) — not while the enemy is off the field (a DISAPPEAR leg)
  if (!off) {
    if (e.atkCd > 0) e.atkCd = attackCountdown(e.atkCd, dt);
    if (e.atkCdAlt > 0) e.atkCdAlt = attackCountdown(e.atkCdAlt, dt);
    if (e.castLeft > 0 && (e.castLeft = attackCountdown(e.castLeft, dt)) === 0) e.castOverAt = b.tickCount;
  }
  // a stun / freeze / sleep / 浮空 / 失衡 — or leaving the field — takes the enemy out of its attack: a swing short of its
  // damage frame does not land, and its cooldown runs on from the cut swing's start (enemyAttack)
  if (stunned || off || unbalanced) cutEnemySwing(b, e);
  // (a stun / freeze / sleep / 浮空 takes the enemy out of its 麻痹震颤 — `PalsyState.OnTick` switches to that state)
  if (stunned || e.s.flags.levitate) e.palsyUntil = -Infinity;
  // true: an enemy in a swing (it stands; a 「不停止移动」 one walks on)
  const winding = !e.hidden && !stunned && !unbalanced && enemyAttack(b, e, dt);
  if (!e.alive) return;
  // a stun / freeze / sleep cuts the attack clip short: no stand left once it ends [ASSUMED]. 沉睡 also holds 不可阻挡
  // (PRTS 异常效果 SLEEPING = 无法行动+无敌+不可阻挡): a sleeper's blocker lets go — its swing was cut above; Battle.applyStatus
  // (battle/status.js) releases it at once, this catches a sleep added as a plain buff (`flags.sleep` makes it `stun` too,
  // units.js) — and it stays where it is until it wakes (DESIGN §24.9). 晕眩 / 冻结 hold no 不可阻挡 (PRTS 异常效果: the
  // STUN / FROZEN state machines stop the enemy's moves and attacks, not its being blocked; 术语释义 冻结 names no block):
  // it is still blocked by contact, like a standing enemy — an operator redeployed or deployed onto it (which slides it
  // out to 0.5), another one taking it over or one whose capacity frees up blocks it, and the block lifts its 隐匿
  // (GitHub #232; until 0.2.0 the check waited for the status to end). The blockers find it (Battle._searchBlockees,
  // which still refuses 沉睡 / 浮空 / 恐惧 / 不可阻挡): one stunned short of its blocker is blocked once it walks into contact
  if (stunned && !e.hidden) {
    e.atkStandUntil = -Infinity;
    if (e.blockedBy && e.s.flags.sleep) b._unblock(e);
    return;
  }
  if (e.blockedBy) {
    const bl = e.blockedBy;
    // (unblockable/levitate/fear may also arrive through a plain addBuff, which does not unblock by itself — the enemy's
    // own release, which stops its block slide; a stunned/sleeping blocker — noBlock — or one gone lets go, and the
    // slide runs on: battle/blocking.js _unblock / _unregisterBlocker)
    const ef = e.s.flags;
    if (ef.unblockable || ef.levitate || ef.fear) b._unblock(e);
    else if (!bl.alive || !bl.deployed || bl.hidden || bl.s.flags.noBlock || bl.s.flags.sleep) b._unregisterBlocker(e);
    else return;
  }
  if (b.time < /** @type {number} */ (e.pauseUntil)) return;
  // standing for an attack clip (attackStand, GitHub #58): only the walking waits — a checkpoint's WAIT keeps running
  // and DISAPPEAR / APPEAR legs still happen (advanceRoute); drawn idle (the client plays the clip, then Move again);
  // a 恐惧 runs at once (it cannot attack). 失衡 holds the walking too — under 恐惧 / 诱导 as well (失衡免疫 says 「失衡期间
  // 无法自主移动」; no source exempts a fear)
  const standing = winding || unbalanced || (b.time < /** @type {number} */ (e.atkStandUntil) && !e.s.flags.fear);
  if (e.s.flags.noMove) { e.moving = false; return; }   // standing (a 重生, a form change): drawn idle, not walking
  // 恐惧 (ba.fear "无法被阻挡并四散逃跑"; PRTS 诱发移动: 恐惧 outranks 诱导): runs to random tiles of the fan away from
  // its source — a self-inflicted fear flutters inside its own tile (fear.js); the route re-plans once it ends
  if (e.s.flags.fear && !e.hidden) { if (unbalanced) e.moving = false; else moveFeared(b, e, dt); return; }
  if (e.mem.fearMove) endFear(e);
  // 诱导 (ba.attract "无法被阻挡并向目标位置移动"): walks to the attract point instead of following its route
  if (e.s.flags.attract) { if (standing) e.moving = false; else moveAttracted(b, e, dt); return; }
  // a trace (the client's SimpleTraceTargetAbility — 假想敌：铳 【最终之罚】, content/bosses.js kitGun): the enemy's own
  // walk, at its own speed, to the traced tile instead of its route; [ASSUMED] 诱导 outranks it (no source orders them)
  if (e.trace && !e.hidden) { if (standing) e.moving = false; else walkTo(b, e, e.trace, dt); return; }
  advanceRoute(b, e, dt, R, standing);
}

/**
 * 诱导: walk the enemy (own speed; ground: grid path, flyers: straight) to the point of its `attract` status
 * (Battle._setAttractPoint) and keep it there. The path re-plans from where the enemy stands when an obstacle changed
 * or something else moved it since its last step (a push / pull, or a 恐惧 that outranked the 诱导 for a while) —
 * a stale path would walk through walls. Its route re-plans from wherever it stands once the status ends (route.pts
 * is reset whenever it moved).
 * @param {Battle} b @param {Unit} e @param {number} dt
 */
function moveAttracted(b, e, dt) {
  let A = null;
  for (const x of /** @type {Buff[]} */ (e.buffs)) if (x.status === 'attract' && x.data && x.data.attract) { A = x.data.attract; break; }
  if (!A) { e.moving = false; return; }
  walkTo(b, e, A, dt);
}

/**
 * Walk the enemy toward the tile A.r / A.c (moveAttracted, and a trace `e.trace`), ending at its centre moved by A.ox /
 * A.oy (a trace's random offset, TracePositionCursor m_reachedOffset; 0 for 诱导): the same walk as a route's, the client's
 * Enemy._MoveByCursor on the controller's own cursor (walk.js walkCursor), so it needs no plan and a push changes nothing.
 * @param {Battle} b @param {Unit} e @param {{ r: number, c: number, ox?: number, oy?: number }} A @param {number} dt
 */
function walkTo(b, e, A, dt) {
  const x = A.c + (A.ox || 0), y = A.r + (A.oy || 0);
  const speed = e.s.moveSpeed * MOVE_SCALE;
  if (speed <= 0 || (e.x === x && e.y === y)) { e.moving = false; return; }
  walkCursor(b, e, A.r, A.c, x, y, speed, dt);
  e.moving = true;
  if (e.route) e.route.pts = null;
}

/**
 * One tick of an enemy's walk on a move leg — Enemy._MoveByCursor. Within one step of the leg's target it lands on it
 * (DirectionCursor.PredictReached; the velocity stays). Else it heads for the first point of its plan, next[its tile]
 * (MoveCheckpoint.GetNextDirection), and MoveController.CalculateMoveDelta gives the step: the force is the wall's
 * (below) plus (direction × speed − velocity) × steering factor, at most the maximum force, and the velocity, at most the
 * speed, changes by it. The velocity starts at zero (MoveController.Reset, from Enemy.OnReset) and nothing else resets
 * it: it outlives a block or a stand. The wall's force is read every OBSTACLE_AVOID_TICK_PERIOD moving ticks, keeps only its part across
 * the direction, and counts for the velocity's share of the speed, at least 0.5. A step into a tile it cannot pass bounces
 * off the line to that tile's centre (the end of Enemy._MoveByCursor).
 * @param {Battle} b @param {Unit} e @param {RouteState} R @param {LegPoint} leg @param {number} speed @param {number} dt
 */
function walkRoute(b, e, R, leg, speed, dt) {
  const fly = e.motion === 'FLY';
  if (!R.pts || R.version !== b.grid.version || (!fly && R.tile !== tileKey(b, e))) planLeg(b, e, leg);
  e.moving = true;
  const step = speed * dt;
  const lx = legX(leg), ly = legY(leg);
  const tx = lx - e.x, ty = ly - e.y;
  if (tx * tx + ty * ty <= step * step) { if (dt > 0) walkFace(e, tx / dt, ty / dt); e.x = lx; e.y = ly; return; }
  const p = /** @type {Array<{ x: number, y: number }>} */ (R.pts)[0];   // (planned above)
  if (inWallTile(b, e)) steerStep(b, e, e.x, e.y, speed, dt);   // no direction from a wall tile (walk.js inWallTile)
  else steerStep(b, e, p.x, p.y, speed, dt);
}

/** How often a patrol checkpoint may lead on within one tick (`PatrolMoveCheckpoint.m_loopCursor`); then the next leg follows. */
const PATROL_LOOP_MAX = 51;

/** The cursor goes on from its leg (BasicCursor._MoveNext, `NextCursor`). @param {RouteState} R */
function nextLeg(R) {
  const i = R.legIdx, n = R.loops?.[i] ?? 0;
  if (R.legs[i].patrol && n < PATROL_LOOP_MAX) {
    (R.loops ??= {})[i] = n + 1;
    R.legIdx = patrolNext(R.legs, i);
  } else R.legIdx = i + 1;
  R.pts = null;
  R.waitLeft = null;
}

/** Within REACH_SQ of the leg's target (MoveCheckpoint.CheckReached, Route.CheckReached). @param {Unit} e @param {LegPoint} leg */
function atLeg(e, leg) {
  const dx = legX(leg) - e.x, dy = legY(leg) - e.y;
  return dx * dx + dy * dy <= REACH_SQ;
}

/**
 * MoveCheckpoint.CheckReached: at its target — or on a tile without a distance to it, a wall tile a push or a bounce put
 * the enemy on, from where every move checkpoint counts as reached (the route's end does not: Route.CheckReached). The
 * client skips that test for an enemy with `_alwaysCheckCurrentPoint`; none of this mode has it.
 * @param {Battle} b @param {Unit} e @param {LegPoint} leg
 */
const moveReached = (b, e, leg) => inWallTile(b, e) || atLeg(e, leg);

/**
 * The route cursor's own tick (Enemy.OnTick → DirectionCursor.OnTick), whatever state the enemy is in — walking, blocked,
 * attacking, stunned, in 失衡: a WAIT runs down, and a checkpoint reached gives way to the next leg, one per tick. Under
 * 恐惧 / 诱导 the time runs but nothing is reached; a trace's own cursor ticks instead of the route's. (DISAPPEAR / APPEAR
 * and the route's end are advanceRoute's.)
 * @param {Battle} b @param {Unit} e @param {number} dt @param {RouteState} R
 */
function tickCursor(b, e, dt, R) {
  const leg = R.legs[R.legIdx];
  if (!leg || (e.trace && !e.hidden)) return;
  const f = e.s.flags;
  if (leg.t === 'wait') {
    R.waitLeft = (R.waitLeft ?? leg.time) - dt;
    if (R.waitLeft > 1e-9) return;
  } else {
    if (leg.t !== 'move' || leg.final) return;
    if (R.loops) R.loops[R.legIdx] = 0;
    if (!moveReached(b, e, leg)) return;
  }
  if (!f.fear && !f.attract) nextLeg(R);
}

/**
 * At the end of its route, all checkpoints behind it: it leaves the field whatever state it is in — blocked, stunned, in
 * 恐惧, 束缚 (Enemy.OnTick asks the route cursor before its state machine runs) — unless its prefab says `_canNotExit` (data
 * `canNotExit`: 冲击之械 and 刺胄之弹). A portal entrance is no end (portalPickup). An enemy whose own speed is 0 stays (the
 * tests' dummies and 淤困之茧, on routes from a tile to itself).
 * @param {Battle} b @param {Unit} e @param {RouteState} R
 */
function atGoal(b, e, R) {
  const leg = R.legs[R.legIdx];
  if (!leg || leg.t !== 'move' || !leg.final || !atLeg(e, leg) || !(e.base.moveSpeed * e.base.moveRate > 0) || e.def?.canNotExit) return false;
  return e.hidden || b.grid.tile(leg.r, leg.c).special !== 'telin';
}

/**
 * One tick along the route legs, after tickCursor. `standing` (an attack clip, attackStand): DISAPPEAR / APPEAR happen
 * (leaving the field ends the clip) and a MOVE leg holds (GitHub #58 review). A leg that is over lets the next one act in
 * the same tick (DirectionCursor.GetNextDirection's walk over the checkpoints); a WAIT begun here runs down from the next
 * tick on. (The walk ends: a leg goes forward, a patrol's way back is counted by nextLeg.)
 * @param {Battle} b @param {Unit} e @param {number} dt @param {RouteState} R @param {boolean} [standing]
 */
function advanceRoute(b, e, dt, R, standing = false) {
  while (e.alive) {
    const leg = R.legs[R.legIdx];
    if (!leg) {
      if (!portalPickup(b, e)) { b.leak(e); return; }
      continue;
    }
    if (leg.t === 'wait') {
      if ((R.waitLeft ??= leg.time) > 1e-9) { e.moving = false; return; }
      nextLeg(R);
      continue;
    }
    if (leg.t === 'disappear') {
      b._cutAttackStand(e);
      b._setHidden(e, true);
      e.atkStandUntil = -Infinity; standing = false;   // off the field: its attack clip is over
      nextLeg(R);
      continue;
    }
    if (leg.t === 'appear') {
      e.x = leg.c; e.y = leg.r;
      b._setHidden(e, false);
      // a relocation is a forced state switch: it ends a 失衡 (PRTS 失衡位移机制 「被强制切换至其他状态机」)
      e.unbalanceUntil = -Infinity;
      nextLeg(R);
      continue;
    }
    // move. An enemy with no speed stays even on its target: the tests' dummies, on routes from a tile to itself (in the
    // data only the unused E_NUM placeholders)
    const speed = e.s.moveSpeed * MOVE_SCALE;
    if (speed <= 0) { e.moving = false; return; }
    if (leg.final && atLeg(e, leg)) {
      if (e.def?.canNotExit) { e.moving = false; return; }
      if (!portalPickup(b, e)) { b.leak(e); return; }
      nextLeg(R);
      continue;
    }
    if (standing) { e.moving = false; return; }   // the walking waits for the attack clip
    if (!leg.final && moveReached(b, e, leg)) { nextLeg(R); continue; }
    walkRoute(b, e, R, leg, speed, dt);
    return;
  }
}

/**
 * Boss-field portal pickup (tile_telin / tile_telout; GitHub #336, PR #337 by `@2321Robin`, both with a recording of the
 * official game): a route that ENDS on a portal entrance does not leak there — the enemy is teleported out of the far
 * exit and walks on to the blue door on the entrance's side, where it leaks. The boss / Hidden Core circuits end on
 * an entrance ([1,3] / [1,17]; 137 routes of data/waves.json); their mid-route crossings are the routes' own DISAPPEAR /
 * WAIT / APPEAR steps, every MOVE onto an entrance being followed by a DISAPPEAR, so only the route's end needs this.
 * Appends vanish → wait → reappear → walk-to-door legs to the live route and returns true (false: not on an entrance,
 * or no exit in the field). The exit is the telout farthest from the entrance, the door the end tile nearest to it:
 * every explicit pair of the data (95, routes and extra routes) reads [1,3] / [1,17] → [5,10] — the farther of the two
 * telouts [5,10] / [2,10] of the battle stages — and the doors [2,2] / [2,18] stand beside the entrances. Inside the
 * portal the enemy stays hidden PORTAL_WAIT s, the wait of the explicit crossings of the same tiles (WAIT 3 s in 85 of
 * the 95; 5 s in 9, 1 s in 1). [ASSUMED] the pairing (no tile carries a link) and the 3 s (no source times this one).
 * An enemy still hidden at its route's end — the four routes whose crossing has no APPEAR in the data (act1autochess_h07_02
 * #4, act1autochess_h08_02 #5 / #9, act2autochess_h07_05 #6: DISAPPEAR → WAIT → MOVE on, hidden) — ends it as any route
 * ends (maintainer decision 2026-10-11, docs/rules/sim.md 「보스 포털」: the client has no portal code, the level data moves
 * the enemy; until then simdata.js re-inserted an APPEAR at the exit there).
 */
const PORTAL_WAIT = 3;
/** @param {Battle} b @param {Unit} e */
function portalPickup(b, e) {
  if (e.hidden) return false;
  const r = Math.round(e.y), c = Math.round(e.x);
  if (!b.grid.inBounds(r, c) || b.grid.tile(r, c).special !== 'telin') return false;
  const outs = b.grid.specialTiles('telout');
  if (!outs.length) return false;
  const dist = (/** @type {number[]} */ p) => hypot(p[0] - r, p[1] - c);
  const out = outs.reduce((a, x) => (dist(x) > dist(a) ? x : a));
  const R = /** @type {RouteState} */ (e.route);
  R.legs.splice(R.legIdx + 1, 0, { t: 'disappear' }, { t: 'wait', time: PORTAL_WAIT }, { t: 'appear', r: out[0], c: out[1] });
  const ends = b.grid.specialTiles('end');
  if (ends.length) {
    const door = ends.reduce((a, x) => (dist(x) < dist(a) ? x : a));
    R.legs.push({ t: 'move', r: door[0], c: door[1], final: true });
  }
  R.pts = null;
  R.tailVersion = -1;   // the appended tail invalidates the cached remaining-distance suffixes
  return true;
}

/**
 * How long an enemy stands for one attack: an unblocked ranged enemy for its whole swing (GitHub #58 — the owner's
 * decision of 2026-10-04 from first-hand memory of the official game: a ranged enemy stops for each attack's animation
 * and walks on between attacks; the handbook names attacking on the move as a special ability, “十字路口”量产型's
 * 「不停止移动的四向攻击」), and any enemy for the rest of it after the strike once its block ends meanwhile (enemyAttack;
 * PRTS 状态机 ATTACK / COMBAT "攻击结束后回退到MOVE状态", 0.2.0). The swing is the official one (attackTiming: the attack
 * clip — data/enemies.json `attackAnim` { dur, hit, max … }, tools/build-data.mjs, from the asset manifest and the client's
 * attack ability — scaled to the attack interval within [0.1, `_maxAnimScale`]): `wind` before the strike, `rest` after
 * it. An enemy in another prefab mode (掠海漂移体's crawl, 转译基底's forms, 扎罗's second form — enemyMode) stands for that
 * mode's attack clip (`attackAnim.modes`, attackRecordOf); until 2026-11-07 every form stood for the first mode's.
 * Returns the wind-up and rest (s) into `out`: an enemy with no attack clip known stands ATTACK_PAUSE after the strike
 * (the old rule), a 「不停止移动」 one (`attackMoves`: data or content) never stops.
 * @param {Unit} e @param {{ wind: number, rest: number }} [out]
 */
export function attackStand(e, out = { wind: 0, rest: 0 }) {
  out.wind = 0; out.rest = 0;
  if (e.profile?.attackMoves ?? e.def?.attackMoves) return out;
  const a = e.def?.attackAnim;
  if (!a || !(a.dur > 0)) { out.rest = ATTACK_PAUSE; return out; }
  const t = attackTiming(e, STAND_T);
  out.wind = t.strike;
  out.rest = t.action - t.strike;
  return out;
}
const STAND = { wind: 0, rest: 0 };
/**
 * How long an enemy stands after its strike: the rest of its swing (`castLeft`), else attackStand's (no clip: ATTACK_PAUSE).
 * @param {Unit} e
 */
function standRest(e) {
  const r = attackStand(e, STAND).rest;
  return r > 0 && e.def?.attackAnim?.dur > 0 ? e.castLeft : r;
}
const STAND_T = { strike: 0, action: 0, sel: 0, begun: false, scale: 1 };

/**
 * The damage frame of an enemy's normal attack: seconds from the start of its swing to the strike (attackTiming — a
 * 「不停止移动」 attacker swings on the move); 0 with no clip known (the strike as the swing starts — the rule before 0.2.0).
 * @param {Unit} e
 */
export function attackWindup(e) {
  return attackTiming(e, STAND_T).strike;
}

/**
 * The allies `e` could hit now: its blocker (and, with a range, the others in reach), passing its own target rule. An
 * enemy whose 索敌不受阻挡影响 (profile `blockFree`: 自制投石机) selects as if unblocked: the allies in reach it may target.
 * @param {Battle} b @param {Unit} e @param {number} radius @param {number} reach @param {((a: Unit) => boolean) | null} own
 * @returns {Unit[]}
 */
function attackTargets(b, e, radius, reach, own) {
  /** @type {Unit[]} */
  let targets = [];
  if (e.blockedBy && !(radius > 0 && e.profile && e.profile.blockFree)) {
    const bl = e.blockedBy;
    if (radius > 0) {
      targets = b.alliesInRadius(e.x, e.y, reach, null).filter((a) => a === bl || canTargetAlly(e, a, true));
      if (!targets.includes(bl) && bl.alive) targets.push(bl);
    } else if (bl.alive && bl.deployed) targets = [bl];
  } else if (radius > 0) {
    targets = b.alliesInRadius(e.x, e.y, reach, null).filter((a) => canTargetAlly(e, a, true));
  }
  if (own && targets.length) targets = targets.filter((a) => own(a));
  return targets;
}

/**
 * One tick of an enemy's attack — the official attack ability as for the operators (updateAlly; docs/rules/sim.md
 * 「일반 공격 타이밍」). With its cooldown over, its last swing ended and a target in reach (attackTargets) the enemy starts
 * a swing: the targets are taken and ordered now (blocker → taunt → latest deployed, its target count), the cooldown
 * restarts from the full interval now, and the strike lands `attackWindup` later (attackTiming). Once started the swing
 * goes on whether or not a target stays in reach (the client's ATTACK / COMBAT state checks no range); at the strike the
 * targets still alive are hit — none: the ability ends with its cooldown refunded, or whiffs when it allows no target
 * (`noT`), as allyStrike (sel 1/3: the targets are taken again then, nobody = the cooldown refunded). A stun / freeze / sleep / 浮空 / leaving the field (updateEnemy), 缴械,
 * 恐惧 or 战栗 while blocked cuts a swing short of its strike: no damage, and the cooldown runs on from the cut swing's
 * start (`InterruptIfNot`: PRTS 状态机 "每帧检查异常状态"; 异常效果 STUNNED, DISARMED "正在进行的普通攻击将被中断"; GitHub #187
 * / #170: a 0.1 s 卡西米尔 pulse, 忍冬 S3's 0.2 s stun). A strike already made stays made (a shot in flight lands). An
 * enemy with no attack clip known has no wind-up: it strikes as the swing starts. An enemy healer's heal has no wind-up.
 * Returns true while the enemy swings (it stands: updateEnemy; a 「不停止移动」 attacker walks on).
 * @param {Battle} b @param {Unit} e @param {number} dt
 */
function enemyAttack(b, e, dt) {
  const def = e.def;
  // no normal attack (a kit's 「不进行普通攻击」, or the mode's): the normal swing running is cut; a skill cast running is not
  // — it ends its own way (its clip, its projectile: projCastOver, a cut: cutEnemySwing / interruptEnemyCast), which also
  // ends its stand and restarts its cooldown. Until 2026-11-14 this dropped the cast silently: an open cast's stand
  // (PROJ_WAIT_MAX) then outlived its channel — 节日爵士乐手 stood up to a minute where its blocker had been
  if (e.profile && e.profile.noAttack) return cutNormalSwing(e), false;
  // a mode with no attack ability (enemies.json `attackAnim.modes[<mode>]` null): no normal attack, no attack slot either
  // (the client's `AttackWrapper.SearchTarget` asks `Unit.hasAttack`)
  if (def.attackAnim?.modes && def.attackAnim.modes[e.mode ?? def.attackAnim.mode0] === null) return cutNormalSwing(e), false;
  // an enemy with both a `_attack` and a `_combat` ability (enemies.json `attackAnim.combat`): each has its own cooldown and
  // clip. Unlike an operator's, its attack is not cut by a block: the attack state plays its cast out
  // (`Enemy.States.AttackState.OnTick`), and `MoveState` goes to COMBAT only then
  if (def.attackAnim?.combat && !!e.blockedBy !== !!e.atkCombat && !e.swing && !(e.castLeft > 0)) swapCombat(e);
  const dmgType = (e.profile && e.profile.dmgType) || def.dmgType;
  const unarmed = dmgType === 'none' || e.s.atk <= 0;
  // no normal attack — but an Attack ability in its prefab's mode (enemies.json `attackAbility`: the client's
  // `Unit.hasAttack`) still brings its attack slot round for its skills; it never swings
  if (unarmed && !(def.raw && def.raw.attackAbility)) return cutSwing(e), false;
  // 恐惧 cuts the swing or skill cast running and starts none (its own rule, cutEnemySwing)
  if (e.s.flags.fear) return cutEnemySwing(b, e), false;
  // 缴械 / 战栗 (被阻挡后无法进行普通攻击): no new attack nor skill cast — the swing or cast running plays out, its strike
  // included. The client's enemy reads them only as it picks a cast (`Entity.get_canUseAtkOrCbt` — 缴械 — in
  // `AttackWrapper.SearchTarget` / `CombatWrapper.PickCombatAbility`; `Enemy.get_combatable` — 战栗 — in
  // `CombatWrapper._PickAbility`): `Enemy.States.AttackState.OnTick` / `CombatState.OnTick` go on while the cast ability
  // `isCasting`, and its spell asks only `Enemy.CanDoAbilitySpellOn` (麻痹 alone) — 공식 클라에서 확인. The kits' own
  // channels hold 缴械 for "no normal attack meanwhile" (直击 aside: 蓄力攻击, 角力对决)
  const barred = !!(e.s.flags.disarm || (e.s.flags.tremble && e.blockedBy));
  const moves = !!(e.profile?.attackMoves ?? def.attackMoves);
  // the attack slot: the main attack ready (its cooldown over, the last swing or cast played out, no 麻痹震颤) — a ready
  // skill of the enemy is cast in its place before any normal attack is looked for (enemySkillSlot)
  const open = !barred && !e.swing && e.atkCd <= 0 && e.castLeft <= 0 && !(b.time < /** @type {number} */ (e.palsyUntil) - 1e-9);
  /** @type {Unit[]} what the attack trigger finds this tick — for its skills without a trigger and its normal attack alike */
  let found = [];
  if (open && !unarmed && dmgType !== 'heal') {
    const { radius, reach, own } = enemyReach(e);
    // its attack trigger searches every SEARCH_TARGET_TICKS only (attackSearch); a blocked one is in its COMBAT state, whose
    // target is its blocker, not searched for (`Enemy.States.MoveState.OnTick`)
    if ((e.blockedBy && !(radius > 0 && e.profile?.blockFree)) || attackSearch(b, e)) found = enemyTargets(e, attackTargets(b, e, radius, reach, own));
  }
  if (open && enemySkillSlot(b, e, found.length > 0)) return e.castLeft > 0 && !moves;
  if (unarmed) return false;   // it never swings (a cast it started plays out: castLeft, atkStandUntil)
  if (dmgType === 'heal') { if (!barred && e.atkCd <= 0) enemyHeal(b, e, e.base.rangeRadius); return false; }
  const { radius, reach, own } = enemyReach(e);
  if (e.swing) {   // the wind-up (GitHub #58): the enemy stands through it
    if (!e.swing.due) {
      e.swing.left = attackCountdown(e.swing.left, dt);
      awaitStrike(b, e, e.swing);
    }
    return !moves;
  }
  // barred, the cooldown runs, the last swing still plays out, or 麻痹震颤 (PALSY_STOP): no new attack
  if (!open) return false;
  const targets = found;
  if (!targets.length) return false;                  // ready, nobody in reach: no swing
  if (!enemyBeforeAttack(b, e)) return false;         // its mode switched just before: no attack from the old one
  const t = attackTiming(e, TIMING);
  e.atkCd = e.s.interval;
  e.castLeft = t.action;
  e.castSwing = true;   // (the recovery is the attack ability's: enemyMode)
  // its `_combat` ability swings (atkCombat: enemies.json `attackAnim.combat`, blocked): the 7th field 1, as an operator's —
  // the renderer plays that ability's clip (the model's `attack.combat`, tools/assets/anim-overrides.mjs putEnemyAttackKeys).
  // The 6th field is its main target (the attack ability's cast target as it starts: the effects the client plays there
  // then, `_castTargetEffects` ON_CAST_START — 自制投石机's lock-on). The swing turns the enemy to that target as it starts
  // (`AbstractAnimatedAbility.OnCastStart` → `DealWithFaceDirection`, render/units.js faceAttack) unless its ability's face
  // flag says otherwise (the record's `face`, abilityFace): then the 8th field — 'N' none (0: “萨米的意志”), 'D' its
  // direction (2: '斩胄之剑''s Back_End), 'F' its front (3) — and the 7th 0 when it is not 1
  const aim = targets[0]?.id ?? null;
  const turn = enemySwingTurn(e);
  const ev = ['swing', e.id, roundMs(t.strike), shotKind(e, radius, targets), 0, aim];
  if (e.atkCombat || turn) ev.push(e.atkCombat ? 1 : 0);
  if (turn) ev.push(turn);
  b._ev(ev);
  if (beginSwing(b, e, { left: t.strike, event: !!t.event, targets, at: { x: targets[0].x, y: targets[0].y }, sel: t.sel, noT: !!t.noT, scale: t.scale, kind: /** @type {string} */ (ev[3]), miss: swingMiss(b, e) })) return !moves;
  enemyStrike(b, e, radius, reach, own);
  return false;
}

/**
 * The miss of the normal attack enemy `e` starts now (damage.js castMisses): what Battle._castMiss is through its strike, its later
 * spells and its shots. Null for one that rolls none: neither physical nor arts, or a skill swung in the attack's place whose ability
 * is no attack class (`profile.swingClip`, a skill's cast record without `roll`).
 * @param {Battle} b @param {Unit} e @returns {{ id: number, missed: boolean } | null}
 */
function swingMiss(b, e) {
  const type = e.mem.ab?.atkType || e.dmgType;
  if ((type !== 'phys' && type !== 'arts') || (e.profile?.swingClip && !e.profile.swingClip.roll)) return null;
  return { id: e.id, missed: castMisses(b, e, type === 'arts' ? 2 : 1) };
}

/**
 * The client's `Enemy.OnBeforeAttack` (ON_BEFORE_ATTACK), as enemy `e` picked what it casts — a normal attack, or (`skill`)
 * a skill in its attack slot — and before the cast starts: the `enemyBeforeAttack` hook { enemy, skill }. A handler may
 * switch the prefab mode (enemyMode): the normal attack picked was the old mode's, detached now, so its cast fails
 * (`AbilityStandard.CastToTarget` asks `get_isReady` — attached) and the enemy picks again next tick, the new mode's attack
 * ready. Returns whether the attack picked may still start.
 * @param {Battle} b @param {Unit} e @param {boolean} [skill]
 */
function enemyBeforeAttack(b, e, skill = false) {
  if (!b._hooks.enemyBeforeAttack) return true;
  const mode = e.mode;
  b.emit('enemyBeforeAttack', { enemy: e, skill });
  return e.alive && e.mode === mode;
}

/**
 * The 'swing' 8th field of enemy `e`'s attack (enemyAttack, a kit's own swing): where its attack ability turns it as the
 * swing starts when not to its target (`DealWithFaceDirection`; the record's `face`, enemies.json attackAnim / its mode's) —
 * 'N' nowhere (0), 'D' its direction (2), 'F' its front (3) —, null for its target (1, 4).
 * @param {Unit} e @returns {'N' | 'D' | 'F' | null}
 */
export function enemySwingTurn(e) {
  const f = attackClipOf(e)?.face ?? 1;
  return f === 0 ? 'N' : f === 2 ? 'D' : f === 3 ? 'F' : null;
}

/**
 * Enemy `e` switches to its prefab's mode `mode` (null = its first mode) — called by content where the client's buffs or
 * abilities run `SwitchMode` (docs/rules/sim.md 「일반 공격 타이밍」 「적의 모드 전환」): the old mode's abilities are
 * detached and the new mode's attached, each ready (`Ability.DoAttach` → `Ability.Reset`), so the new mode's next attack
 * waits for no cooldown; its attack ability, clip and timing are the new mode's (enemies.json `attackAnim.modes`,
 * attackRecordOf). The swing running — before or after its strike — is gone, whatever the switch (공식 클라에서 확인
 * 2026-12-12): `Ability.DoDetach` always ends in `CleanupForNextCast`, which stops the ability's coroutines and clears its
 * casting flag, and the enemy's attack / combat state waits only while the ability it last cast `isCasting`. Until then a
 * switch without a state-machine restart let the swing play out. `restartFsm` (the SwitchMode node's `_restartFSM`)
 * decides about a skill cast running (공식 클라에서 확인 2026-11-14): `AttackWrapper.Cast` hands back the ability it cast —
 * the skill's when a skill was picked — and the attack state keeps it as `attackAbilityCasted`, which `OnExit` interrupts
 * (the combat state likewise), so the cast finishes INTERRUPTED (interruptEnemyCast: its stand ends, its cooldown
 * restarts). Without a restart only a skill of the old mode is detached (`Enemy.OnSwitchMode` → `EnemySkill.Detach`; a root
 * skill plays on): the data does not name a skill's mode, the kit cuts it (节日爵士乐手). Returns whether the mode changed.
 * @param {Battle} b @param {Unit} e @param {string | null} [mode] @param {boolean} [restartFsm]
 */
export function enemyMode(b, e, mode = null, restartFsm = true) {
  const m = mode == null || mode === e.def?.attackAnim?.mode0 ? null : mode;
  if ((e.mode ?? null) === m) return false;
  e.mode = m;
  e.atkCd = 0;
  e.atkCdAlt = 0;
  e.atkSearchAt = 0;
  e.atkCombat = false;
  if (restartFsm && e.castLeft > 0 && !e.castSwing) interruptEnemyCast(b, e);
  if (e.swing) cutSwing(e);
  if (e.castSwing) { e.castLeft = 0; b._cutAttackStand(e); e.atkStandUntil = -Infinity; }
  e.castSwing = false;
  b._syncPrefabUnblockable(e);   // the new mode's BLOCK_FREE passive, or none (battle/blocking.js)
  b._buffCheck(e);   // OnUnitSwitchMode (battle/status.js _buffCheck)
  return true;
}

/**
 * Summon `u` is in its prefab's mode `mode` from now on (null = its Default): its attack record is that mode's (tokens.json
 * `attackAnim.modes`, attackRecordOf) — its kit calls it where the client's buffs run `SwitchMode`. The switch itself (the
 * swing cut, the new mode's attack ready) is updateAlly's, as an operator's — also between two modes whose attacks have one
 * record (打字机's Default → S3, only its projectile differs: the data lists no record of its own for S3): `SwitchMode` detaches
 * the old mode's abilities and attaches the new one's whatever they are, so the record it counts for is dropped (`atkMode` null)
 * and updateAlly takes the switch.
 * @param {Unit} u @param {string | null} [mode]
 */
export function allyMode(u, mode = null) {
  const m = mode === u.def?.attackAnim?.mode0 ? null : mode;
  if ((u.mode ?? null) === m) return;
  u.mode = m;
  if (u.atkMode !== undefined && attackModeOf(u) === u.atkMode) u.atkMode = null;
}

/**
 * Whether enemy `e` makes normal attacks (enemyAttack): an armed profile, a damage type and ATK. Such an enemy has an
 * attack slot for its skills (content/enemies.js skillSlot); so does an unarmed one whose prefab has an Attack ability
 * that can be ready (enemies.json `attackAbility`); any other has its skills cast by its kit's own triggers.
 * @param {Unit} e
 */
export function enemyHasAttack(e) {
  if (e.profile && e.profile.noAttack) return false;
  const dmgType = (e.profile && e.profile.dmgType) || e.def.dmgType;
  return dmgType !== 'none' && e.s.atk > 0;
}

/**
 * An attack slot of enemy `e` offered to its skills (the client's `Enemy.AttackWrapper.SearchTarget` → `Cast`, from the
 * MOVE state's `_SearchAttackTarget`; docs/rules/sim.md 「적 스킬 = 일반 공격 차례」): the `enemySkillSlot` hook
 * { enemy, found, cast } — content casts the skill it picks and sets `cast` { dur, atkCd }: the enemy plays the cast for `dur`
 * s (it stands, no normal attack meanwhile: `castLeft`) and its main attack's cooldown is `atkCd` (the full interval
 * from now — `Cast` → `mainAttack.ResetCooldown(true)` — unless the skill restarts it as its cast ends). True = a skill
 * was cast in place of the normal attack.
 * `found`: whether the attack trigger found a target this tick — what a skill without a trigger of its own waits for.
 * @param {Battle} b @param {Unit} e @param {boolean} found
 */
function enemySkillSlot(b, e, found) {
  if (!b._hooks.enemySkillSlot) return false;
  /** @type {{ enemy: Unit, found: boolean, cast: { dur: number, atkCd?: number } | null }} */
  const c = { enemy: e, found, cast: null };
  b.emit('enemySkillSlot', c);
  if (!c.cast) return false;
  const dur = c.cast.dur > 0 ? c.cast.dur : 0;
  enemyBeforeAttack(b, e, true);   // (a mode switched there has its attack's cooldown restarted by this cast too)
  e.atkCd = c.cast.atkCd ?? e.s.interval;
  enemyCastStand(b, e, dur);
  return true;
}

/**
 * Enemy `e` plays a skill cast for `dur` s from now: it stands (a 「不停止移动」 one walks on) and makes no normal attack.
 * @param {Battle} b @param {Unit} e @param {number} dur
 */
export function enemyCastStand(b, e, dur) {
  e.castLeft = dur;
  e.castSwing = false;
  if (dur > 0 && !(e.profile?.attackMoves ?? e.def.attackMoves)) e.atkStandUntil = Math.max(/** @type {number} */ (e.atkStandUntil), b.time + dur);
}

/**
 * How far enemy `e`'s normal attack takes its targets: `radius` (0 = melee), `reach` (with the ally collider) and `own`.
 * @param {Unit} e @returns {{ radius: number, reach: number, own: ((a: Unit) => boolean) | null }}
 */
function enemyReach(e) {
  // applyWay MELEE enemies only ever hit their blocker, even when their data carries a rangeRadius (粉碎攻坚手 2.5,
  // 宿主士兵 2.5, 深池伙友卫队 1.4 … — that radius belongs to their abilities/splash, handled by content).
  // Content may flip it with `e.profile.melee = false`.
  const melee = e.profile?.melee ?? e.def.applyWay === 'MELEE';
  const radius = melee ? 0 : e.base.rangeRadius;
  // the range circle takes an ally whose 0.25 collider touches it (PRTS 作战机制 §碰撞体积: 索敌 uses the colliders)
  const reach = radius > 0 ? radius + ALLY_COLLIDER_RADIUS : 0;
  // `e.profile.canTarget(ally)`: the enemy's own target rule (只攻击地面单位, 不会攻击飞行单位 …; content/enemies/*.js),
  // applied to the candidates before the priority sort and the target count
  const own = e.profile && typeof e.profile.canTarget === 'function' ? e.profile.canTarget : null;
  return { radius, reach, own };
}

/**
 * The candidates of one enemy attack, ordered (targeting.js sortAllyTargets) and cut to its target count.
 * @param {Unit} e @param {Unit[]} targets
 */
function enemyTargets(e, targets) {
  if (targets.length > 1) sortAllyTargets(e, targets);
  // its count: its profile's (1, or a kit's), at least a DuoRangedAttack's selector count in its current mode (`duo.n`,
  // 0 = no limit: duoOf)
  const duo = duoOf(e);
  const own = Math.max(e.profile?.maxTargets ?? 1, duo ? (duo.n > 0 ? duo.n : Infinity) : 1);
  const n = Math.max(1, Math.floor(own) + Math.floor(e.s.maxTargets));
  return targets.length > n ? targets.slice(0, n) : targets;
}

/**
 * The official projectile of enemy `e`'s normal attack (data/enemies.json `proj`, tools/local-extract/enemy_projectiles.py;
 * simdata.js normShot): the shot of its current mode — `projModes[<mode>]` when its form (content/enemies/helpers.js
 * setForm) names a mode that shoots another one (守墓石像 'fly' ↔ the client's `Fly`), else `proj`. A shot is
 * { key, move, speed, delay }; null = the official attack has no projectile (its hit lands at the strike, the hit effect
 * on the target — 妖怪MKII, 萨卡兹百夫长 …); undefined = not read (test units, data without the extract): the old shot at
 * PROJECTILE_SPEEDS.enemy. While its blocked ability swings (`atkCombat`: a `_combat` of its own, syncCombat) and the shot
 * says `combat: 1` (that ability holds no projectile — tools/build-data.mjs enemyProjectiles), null: the client's blocked
 * enemy casts only `_combat` (Enemy CombatState → PickCombatAbility), whose hit lands at the strike — 은신 석궁병, 스컬슈레더,
 * '제국의 갑옷' … (2026-12-17, 공식 클라에서 확인; until then they shot their Attack's projectile at their blocker).
 * @param {Unit} e
 */
export function enemyShot(e) {
  const d = e.def;
  if (!d) return undefined;
  const pm = d.projModes;
  let s = d.proj;
  if (pm && e.form != null) {
    const f = String(e.form).toLowerCase();
    for (const k in pm) if (k.toLowerCase() === f) { s = pm[k]; break; }
  }
  return e.atkCombat && s?.combat === 1 ? null : s;
}

/**
 * The flight speed (tiles per game second) of a shot (docs/rules/sim.md 「적 투사체」): TRACE_TARGET_WITH_SPEED (AdvancedMovement)
 * homes on its target at `_speed`; a PARACURVE (ParacurveMovement) arc covers the horizontal distance to the target's
 * current position at `_speed` (the client's ParacurveMovement.OnInit: flight time = horizontal distance / speed; the
 * height only draws the arc); a HARPOON line (HarpoonMovement) extends to it at `_speed`; FIXED_DIRECTION is flown at
 * its speed towards the target it was aimed at [추정: no enemy normal attack in the mode flies one but 萨米的意志's, which
 * its kit resolves]. 0 = it does not fly: ATTACH (AttachToTarget — on the target, its hit in its `turns`-th turn) and NONE.
 * @param {{ move?: string, speed?: number } | null | undefined} shot
 */
export function shotSpeed(shot) {
  if (shot === undefined) return PROJECTILE_SPEEDS.enemy;
  if (!shot || shot.move === 'ATTACH' || shot.move === 'NONE') return 0;
  return shot.speed != null && shot.speed > 0 ? shot.speed : 0;
}

/**
 * Whether an enemy's shot at `target` flies: a ranged enemy whose attack has a projectile that moves (enemyShot /
 * shotSpeed), unless it hits its own blocker from under 1 tile.
 * @param {Unit} e @param {number} radius @param {Unit | undefined} target
 */
const rangedShotAt = (e, radius, target) => radius > 0 && !(e.blockedBy && target === e.blockedBy && radius < 1) && shotSpeed(enemyShot(e)) > 0;

/**
 * The 'atk' / 'swing' kind of an enemy's attack on `targets`.
 * @param {Unit} e @param {number} radius @param {Unit[]} targets
 */
function shotKind(e, radius, targets) {
  if (e.profile && e.profile.deferHit) return e.profile.shot || 'none';
  return rangedShotAt(e, radius, targets[0]) ? 'enemy' : 'none';
}

/**
 * One normal-attack hit of enemy `e` on `t`: the ability's `_activeBuffs` status (`onHitStatus`) before the damage — put on by
 * content/enemies.js onHitOut, once the attack's 命中率 is rolled —, the profile's `onEachHit` after it, whatever became of the hit.
 * @param {Battle} b @param {Unit} e @param {Unit} t @param {{ type: string, attackId: number, isProjectile: boolean, cachedAtk?: number }} hit `cachedAtk`: the ATK its shot was fired with (the record's `cached`)
 */
function enemyHit(b, e, t, { type, attackId, isProjectile, cachedAtk }) {
  const p = e.profile;
  const dealt = b.dealDamage(e, t, { amount: (cachedAtk ?? e.s.atk) * (p?.atkScale ?? 1), type, isAttack: true, attackId, isProjectile, activeStatus: p?.onHitStatus,
    ...(cachedAtk !== undefined ? { expect: { cached: cachedAtk } } : null) });
  if (!p?.onEachHit) return;
  const outer = enterAttack(e, {});
  b._safe(() => p.onEachHit(b, e, t, { dealt, kind: 'main', isSplash: false, isChain: false, main: t, attackId, isSkill: false, index: 0 }), 'profile.onEachHit', e);
  leaveAttack(outer);
}

/**
 * The strike of an enemy's swing (enemyAttack): its damage, or a whiff / 麻痹 / a refund.
 * @param {Battle} b @param {Unit} e @param {number} radius @param {number} reach @param {((a: Unit) => boolean) | null} own
 */
function enemyStrike(b, e, radius, reach, own) {
  inCast(b, () => strikeOnce(b, e, radius, reach, own), e.swing?.miss ?? null)();
}

/** enemyStrike inside its attack's miss (swingMiss). @type {typeof enemyStrike} */
function strikeOnce(b, e, radius, reach, own) {
  const def = e.def;
  const sw = /** @type {Swing & { targets: Unit[] }} */ (e.swing);   // (an enemy's swing at its strike: its targets taken)
  e.swing = null;
  let targets;
  const anew = sw.sel === 1 || sw.sel === 3 || (sw.sel === 2 && !strikable(sw.targets[0]));
  if (anew) targets = enemyTargets(e, attackTargets(b, e, radius, reach, own));
  else targets = sw.targets.filter(strikable);
  // nobody at the strike and the ability allows none (`_allowNoTarget`): it ends TARGET_DEAD before its first spell — the cooldown
  // back —, but only once it looks at its targets (below: after `enemyAttackStart`, 麻痹 and the spell's own sound); one that
  // allows none whiffs: an attack that hits nobody (allyStrike)
  const none = !targets.length && !sw.noT;
  const back = () => { e.atkCd = 0; e.castLeft = 0; };
  if (none && emptySwing(e)) { back(); return; }
  // it stands for the rest of its swing (attackStand; the wind-up was stood before the strike) — every enemy, blocked or
  // not, a whiff too: PRTS 状态机, an enemy's ATTACK / COMBAT state "攻击结束后回退到MOVE状态" and checks only 异常状态 every
  // frame (only a character's COMBAT "检测到不存在阻挡对象时强行切回IDLE状态"), so an enemy whose block ends after its strike —
  // the strike stunned its blocker (流泪小子: 晕眩 "无法…阻挡"), knocked it out, or the blocker retreated — finishes its clip
  // before it walks on (until 0.2.0 it walked on at once; community report of 2026-10-07 「哭狗瞬间隐匿没有后摇」). A
  // blocked enemy never walks, so the stand matters only once it is free; a stun / freeze / sleep / 浮空, hiding or a
  // displacement (失衡) ends it (updateEnemy, advanceRoute, Battle.displace)
  if (!none) e.atkStandUntil = b.time + standRest(e);
  const kit = e.profile?.ownSpell ?? null, at = sw.at ?? { x: e.x, y: e.y };
  // an EmptyAnimatedAbility's swing (enemies.json `attackAnim…empty`, attack_timing.py EMPTY_ANIMATED): its clip plays and
  // nothing else — the ability has no action (docs/rules/sim.md 「일반 공격 타이밍」 「한 모드의 공격·저지 능력」)
  if (emptySwing(e)) return;
  // `enemyAttackStart` { enemy, targets }: the enemy starts a normal attack, before 麻痹 may interrupt it (the client's
  // ON_BEFORE_ABILITY_SPELL_ON of an attack that 麻痹 can interrupt — 酒神 堕梦 "攻击范围内的敌人普通攻击时受到70点神经损伤",
  // PRTS 备注 "于敌人成功普通攻击前之前触发（意味着触发的元素爆发可打断当次普攻…）": a burst it causes interrupts this attack)
  if (b._hooks.enemyAttackStart) {
    b.emit('enemyAttackStart', { enemy: e, targets });
    if (!e.alive || e.s.flags.stun) { cutSwing(e); return; }
  }
  if (e._finishedBuffs) { b._buffCheck(e); if (!e.alive) return; }   // OnBeforeAbilitySpellOn (battle/status.js _buffCheck)
  if (none && anew) { back(); return; }   // (`UpdateTargets` false: before OnSpellStart)
  if (palsyInterrupt(b, e)) return;
  const kind = sw.kind ?? 'none';   // (as its swing showed it: its target is gone)
  if (!targets.length) emptySpell(b, e, kind);
  if (none) { back(); return; }
  if (targets.length && b._hooks.beforeAttack) {
    const ctx = { attacker: e, targets, isSkill: false, profile: e.profile };
    b.emit('beforeAttack', ctx);
    targets = (ctx.targets || []).filter((t) => t && t.alive);
    if (!targets.length || !e.alive) return;
  }
  if (e._finishedBuffs) { b._buffCheck(e); if (!e.alive) return; }   // OnBeforeAttack
  e.lastAttackAt = b.time;
  e.stats.attacks++;
  const attackId = ++b._attackSeq;
  const dmgType = (e.profile && e.profile.dmgType) || def.dmgType;
  const type = dmgType === 'heal' ? 'arts' : dmgType;
  const rangedShot = rangedShotAt(e, radius, targets[0]);
  // content-resolved attacks (`e.profile.deferHit`: 帝国炮火先兆者's shell landing 3 s later): the attack itself happens
  // — the 'atk' event (kind `e.profile.shot`, drawn by the content's own fx), cooldown, pause, the 'attack' hook — and
  // the content's 'attack' handler deals its damage
  const deferred = !!(e.profile && e.profile.deferHit);
  // a lethal strike may redeploy its target at once (不屈, M3茧甲): the after-attack effects belong to the struck deployment
  const targetDeployments = new Map(targets.map((t) => [t, t.deploySeq]));
  // a DuoRangedAttack with `_lastTargetDuoAttack` (duoOf `last`: “自在”'s second form, 普通攻击进行两次): a spell that found
  // one target casts on it once more at once — its second shot (DuoRangedAttack.DoCastOnTargets, 공식 클라에서 확인)
  const duoLast = !deferred && duoOf(e)?.last === 1;
  /** @param {Unit} t @param {boolean} shotNow @param {boolean} [second] a DuoRangedAttack's second shot (enemyShotEnds) */
  const castOn = (t, shotNow, second = false) => {
    // a mount group's next point, one per cast target whether or not its shot flies (RebuildMountPointCacheIfNeeded); a
    // DuoRangedAttack's second shot leaves its duo point
    const rec = deferred ? null : multiRecordOf(e);
    const point = deferred || (second && rec?.duo) ? null : mountGroupFrom(b, e, rec?.fromGroup);
    /** @type {unknown[]} */
    const ev = ['atk', e.id, t.id, deferred ? (/** @type {AttackProfile} */ (e.profile).shot || 'none') : shotNow ? 'enemy' : 'none'];
    // the 11th field: that point's index in the record's `fromGroup` (display only: the view flies the shot from it —
    // render/fx/projectiles.js enemyFlightOf, fxgame.js etrailShot)
    const pi = point && Array.isArray(rec?.fromGroup?.pts) ? rec.fromGroup.pts.indexOf(point) : -1;
    // the 12th: the attack's number, as performAttack's — none where the content deals its damage
    if (!deferred) ev.push(null, null, null, null, null, null, pi >= 0 ? pi : null, attackId);
    b._ev(ev);
    if (deferred) return;
    // an attack with a projectile is 远程途径 (DamageInfo `isProjectile`; PRTS 作战机制 "有弹道的攻击固定为10，无弹道的攻击固定为01"),
    // too close to fly or not: the way is the ability's (RangedAttack.applyWay). What only 近战途径 damage triggers skips it (薇薇安娜's
    // 散华 护盾, 圣约送葬人 S2)
    const cachedAtk = enemyShot(e)?.cached ? e.s.atk : undefined;
    const isProjectile = shotNow || !!enemyShot(e);
    const hit = (/** @type {Unit | null} */ tt) => {
      if (!tt || !tt.alive || !e.alive && !shotNow) return;
      enemyHit(b, e, tt, { type, attackId, isProjectile, cachedAtk });
    };
    if (shotNow && hypot(t.x - e.x, t.y - e.y) > 0.75) {
      const shot = enemyShot(e);
      b.addProjectile({ from: e, target: t, speed: shotSpeed(shot), visual: 'enemy', source: e, fixed: shot?.adjust === 0, noWipe: shot?.elim === 0, ends: enemyShotEnds(e, t, second, point), onHit: (/** @type {ShotHit} */ c) => hit(c.target) });
    } else if (enemyShot(e)?.turns && radius > 0) {
      // an AttachToTarget: on its target as it leaves, its hit in the next step (projectiles.js attachTurns)
      b.addProjectile({ from: t, target: t, turns: enemyShot(e)?.turns, visual: 'none', source: e, fixed: true, noWipe: true, onHit: (/** @type {ShotHit} */ c) => { if (c.target) enemyHit(b, e, c.target, { type, attackId, isProjectile: true, cachedAtk }); } });
    } else hit(t);
  };
  /** @param {Unit[]} list @param {boolean} shotNow */
  // (a DuoRangedAttack's odd-numbered cast of a spell — its 2nd target, `last`'s second shot — is its second projectile,
  // from `_duoMountPointType`: DuoRangedAttack.CreateProjectile, 공식 클라에서 확인)
  const spell = (list, shotNow) => {
    list.forEach((t, i) => castOn(t, shotNow, i % 2 === 1));
    if (duoLast && list.length === 1 && strikable(list[0])) castOn(list[0], shotNow, true);
  };
  spell(targets, rangedShot);
  if (kit) kit.cast(b, e, targets[0] ?? null, at, 0);   // (without one at the spot: `_emitToInputRootTileWhenTargetIsInvalid`)
  // (OnOutputAttackOrHeal — the SP an attack fills, the attack's own effects — comes with the first spell only)
  if (b._hooks.attack) {
    const outer = enterAttack(e, {});
    try { b.emit('attack', { attacker: e, targets, targetDeployments, isSkill: false }); } finally { leaveAttack(outer); }
  }
  b._buffCheck(e);   // OnAfterAttack
  // (no `enemyAttackStart`: `<_DoCast>` calls Entity.OnBeforeAbilitySpellOn once a cast, before its first spell)
  if ((kit || !deferred) && e.alive) laterEnemySpells(b, e, sw, targets, (list, i) => {
    if (palsyInterrupt(b, e)) return;
    if (!kit && !list.length) emptySpell(b, e, kind);   // (a kit's: `_onlyTrigAudioSignalForFirstOne`, 自制投石机)
    if (!list.length && !sw.noT) { e.castLeft = 0; b._cutAttackStand(e); e.atkStandUntil = -Infinity; return; }
    if (kit) kit.cast(b, e, list[0] ?? null, at, i);
    else spell(list, rangedShotAt(e, radius, list[0]));
  }, () => enemyTargets(e, attackTargets(b, e, radius, reach, own)));
}

/**
 * The ends of enemy `e`'s normal-attack shot at `t` (shared/shotFlight.js shotEnds; docs/rules/sim.md 「투사체의 출발·도착 점」):
 * its model point at the strike of the ability it swings (multiRecordOf's `from`, tools/build-data.mjs enemyShotFroms — a
 * DuoRangedAttack's `second` shot its `duo.from`) turned toward `t` (an enemy model has one skeleton: its Front points), and
 * `t`'s hit point — or null without the point (unit to unit, as before). `point`: the record's mount group point this cast
 * target takes (mountGroupFrom), which stands for its `from`.
 * @param {Unit} e @param {Unit} t @param {boolean} second @param {unknown} [point]
 */
function enemyShotEnds(e, t, second, point = null) {
  return enemyEnds(point ?? enemyAttackFrom(e, second), e, t);
}

/**
 * The point of a mount group enemy `e`'s next shot leaves (docs/rules/sim.md 「투사체의 출발·도착 점」 적이 쏘는 탄): a RangedAttack with
 * `_useMountGroup` (假想敌：茧's Attack and Net) takes one point of its group per cast target (`RangedAttack.UpdateTargets` →
 * `RebuildMountPointCacheIfNeeded` → `MountPointGroup.GetNextMountPoint`, 공식 클라에서 확인): LOOP the group's next one in turn —
 * its index runs on across casts, each ability its own group —, RANDOM a battle-random one. `group` = the data's `fromGroup`
 * { loop, pts } (tools/build-data.mjs poseFroms: an attack record's, a skill shot's); null without one.
 * @param {Battle} b @param {Unit} e @param {{ loop?: string, pts?: unknown[] } | null | undefined} group
 */
export function mountGroupFrom(b, e, group) {
  const pts = group?.pts;
  if (!Array.isArray(pts) || !pts.length) return null;
  if (group?.loop === 'RANDOM') return pts[b.rng.int(pts.length)];
  /** @type {Map<unknown, number>} */
  const turns = (e.mem.mountTurns ??= new Map());
  const i = turns.get(pts) ?? 0;
  turns.set(pts, (i + 1) % pts.length);
  return pts[i];
}

/**
 * The model point enemy `e`'s normal-attack shot leaves (docs/rules/sim.md 「투사체의 출발·도착 점」 적이 쏘는 탄): the `from` of
 * the ability it swings now (multiRecordOf — its mode's record, its `combat` one while that swings; tools/build-data.mjs
 * enemyShotFroms), a DuoRangedAttack's `second` shot its `duo.from` — or null without the point. The engine's shots
 * (enemyShotEnds) and a kit that fires that attack's projectile itself (content/enemies/helpers.js shoot `opts.from`:
 * 管 / 弦, the 寻路者 HeadShot, “投石机”) read it.
 * @param {Unit} e @param {boolean} [second]
 */
export function enemyAttackFrom(e, second = false) {
  const r = multiRecordOf(e);
  return (second && r?.duo ? r.duo.from : r?.from) ?? null;
}

/**
 * The ends of a shot enemy `e` fires at `t` from its model point `from` (a ModelPoint of the data: an attack record's `from`,
 * enemyShotEnds; a skill shot's, content/enemies/helpers.js shoot — tools/build-data.mjs enemyShotFroms / enemySkillShotFroms)
 * on the side its model faces now (modelLr: its swing or cast turned it toward its target as it started — an enemy model has
 * one skeleton, its Front points), and `t`'s hit point in its attack mode on the side `t` faces (shotEnd) — or null without
 * the point (unit to unit). An ally that shoots this way (an ally on an enemy record) turns toward `t` at the shot.
 * docs/rules/sim.md 「투사체의 출발·도착 점」.
 * @param {unknown} from @param {Unit} e @param {Unit} t
 */
export function enemyEnds(from, e, t) {
  if (!from) return null;
  return shotEnds({ from }, e.side === 'enemy' ? shotEnd(e) : { x: e.x, y: e.y }, shotEnd(t));
}

/**
 * The spells after the first of enemy `e`'s normal attack (docs/rules/sim.md 「적 스킬 = 일반 공격 차례」 다중 타격; 공식 클라에서
 * 확인 — `AbilityStandard.<_DoCast>` loops while `CheckAnotherSpell`, each spell through `OnSpellStart`): a MultiMeleeAttack /
 * MultiRangedAttack attack ability (its record's `times` / `delta` / `allEv` / `hits`, data/enemies.json `attackAnim` and its
 * modes) spells again at multiHitTimes' moments after the first, the swing's scale (`m_animScale`, its 'swing' start) applied.
 * Each later spell takes its targets as the first did (`_selectTargetTiming` 1 BEFORE_SPELL_START, or 2 with the main
 * target dead: `pick()` again; else the first spell's targets still `ValidAndAlive`) — nobody, by either: the cast ends TARGET_DEAD
 * (those the first spell took: in `fire`, after 麻痹 and the spell's sound) unless its ability allows no target (`noT`), its cooldown kept since a spell came (`UpdateCooldownWhenFinish`) and the rest of its
 * stand dropped —, is held by 麻痹 (`OnSpellStart` →
 * `CanDoAbilitySpellOn`) and calls `fire(targets)` — no OnOutputAttackOrHeal (`spellCnt` 0 only): no attack count, no SP.
 * Whatever ends the swing ends the spells still to come: a cut (stun, freeze …), 麻痹, a mode switch, death. The cast lasts until
 * its last spell even past its clip (`EasyToStartAbility.get_postDelay` = max(0, its length − the time gone) after that spell).
 * An `ownSpell` profile (professions.js Profile: its kit casts the spells itself) gives the ability's blackboard (`times`,
 * `hit_interval`).
 * @param {Battle} b @param {Unit} e @param {Swing} sw @param {Unit[]} first the first spell's targets
 * @param {(targets: Unit[], i: number) => void} fire (no target: it whiffs, or ends the cast without `noT`; `i`: the spell, 1 …) @param {() => Unit[]} pick
 */
function laterEnemySpells(b, e, sw, first, fire, pick) {
  const rec = multiRecordOf(e);
  if (!rec || !(/** @type {number} */ (rec.times) > 0) || !(/** @type {number} */ (rec.dur) > 0)) return;
  const scale = sw.scale ?? 1;
  const at = multiHitTimes(rec, (rec.hits?.[0] ?? rec.hit ?? 0) * scale, scale * /** @type {number} */ (rec.dur), e.profile?.ownSpell?.bb ?? null);
  const cuts = e.castCuts, mode = e.mode, last = at[at.length - 1] - at[0] + TICK;
  if (last > e.castLeft + 1e-9) {
    if (/** @type {number} */ (e.atkStandUntil) > b.time) e.atkStandUntil = b.time + last;
    e.castLeft = last;
  }
  const end = b.time + e.castLeft;
  for (let i = 1; i < at.length; i++) {
    b.after(at[i] - at[0], inCast(b, () => {
      if (!e.alive || e.castCuts !== cuts || e.mode !== mode || !e.castSwing || !stillCasts(b, e) || b.time > end + 1e-6) return;
      const anew = sw.sel === 1 || (sw.sel === 2 && !strikable(first[0]));
      const targets = anew ? pick() : first.filter(strikable);
      if (anew && !targets.length && !sw.noT) { e.castLeft = 0; b._cutAttackStand(e); e.atkStandUntil = -Infinity; return; }
      fire(targets, i);
    }), { owner: e, coroutine: true });
  }
}

/** @typedef {{ times?: number, delta?: number, allEv?: number | boolean, hits?: number[], hit?: number | null, dur?: number, duo?: { n: number, last?: number, from?: import('../../shared/shotFlight.js').ModelPoint }, from?: import('../../shared/shotFlight.js').ModelPoint, fromGroup?: { loop?: string, pts?: unknown[] } }} MultiRec */

/**
 * The DuoRangedAttack fields of the ability enemy `e` swings with (multiRecordOf; data/enemies.json `attackAnim…duo`,
 * tools/local-extract/attack_timing.py duo_fields): { n: its selector's target count (0 = no limit), last?: 1 — one target
 * found takes a second shot in the same spell } — “自在”'s second form (Reborn), “独轮车玩具”. null for any other ability.
 * @param {Unit} e
 */
function duoOf(e) {
  return multiRecordOf(e)?.duo ?? null;
}

/**
 * The data record of the ability enemy `e` swings with (attackClipOf's, before simdata.js normAttackAnim keeps only its
 * timing): its kit's `swingClip`, else data/enemies.json `attackAnim` of its mode, its `_combat` one while that swings —
 * the multi-spell fields `times` / `delta` / `allEv` / `hits` with it (tools/local-extract/attack_timing.py ability).
 * @param {Unit} e @returns {MultiRec | null}
 */
function multiRecordOf(e) {
  if (e.profile?.swingClip) return /** @type {MultiRec} */ (/** @type {unknown} */ (e.profile.swingClip));
  /** @typedef {MultiRec & { combat?: MultiRec | null, mode0?: unknown, modes?: Record<string, MultiRec | null> | null }} RawRec */
  const a = /** @type {RawRec | undefined} */ (e.def?.raw?.attackAnim);
  const r = a ? enemyModeRecord(a, e) : null;
  return (e.atkCombat && r?.combat ? r.combat : r) ?? null;
}

/**
 * When the spells of a MultiMeleeAttack / MultiRangedAttack come, s from the start of its swing or cast (docs/rules/sim.md
 * 「적 스킬 = 일반 공격 차례」 다중 타격; 공식 클라에서 확인): 1 + `_additionalTimes` (`rec.times`) spells, or the blackboard's
 * `times` when it has one (Multi*Attack.DoSetData: additional = max(0, times − 1); a buff that sets it, 破城者's, passes
 * `times`). The first comes at `first` (the frame its ability waits for — castStrikeAt); each next one, with
 * `_waitAttackEventForAllAttacks` (`allEv`), at the clip's next OnAttack frame (`hits`) × the scale the clip plays at — the
 * ability waits for that event (`WaitWhileForFixedSeconds(CheckNotReceivedNext, m_cachedDuration)`), up to its whole length
 * past the last frame —, else `_triggerDelta` (`delta`, a blackboard `hit_interval` first) × that scale after the one
 * before (`WaitForFixedSeconds(m_animScale × m_triggerDelta)`). The enemies' normal attacks (laterEnemySpells) and their
 * kits' skills (content/enemies/helpers.js multiHitsAt) read it. The times are whole frames, as the ability's coroutine
 * wakes: an event's is the first frame that has it, counted from the clip's start; a wait's its own number of frames
 * (projectiles.js stopSteps: 0.25 s is 8, so the third shot comes 16 after the first), at least one. `whole` false: the plain
 * seconds, where in the clip each spell is (tools/assets/mount-poses.mjs, which poses the clip there).
 * @param {MultiRec | null | undefined} rec the record with the clip (castClip's `rec`; an attack's `attackAnim`)
 * @param {number} first s from the start, not rounded @param {number} len the length the clip plays to @param {Record<string, number> | null | undefined} bb
 * @param {number | null} [times] @param {boolean} [whole] @returns {number[]}
 */
export function multiHitTimes(rec, first, len, bb, times = null, whole = true) {
  const n = times != null ? Math.max(1, Math.trunc(times)) : bb && bb.times != null ? Math.max(1, Math.trunc(bb.times))
    : 1 + Math.max(0, (rec && rec.times) || 0);
  const k = rec && rec.dur != null && rec.dur > 0 && len > 0 ? len / rec.dur : 1;
  const ev = rec && rec.allEv && Array.isArray(rec.hits) ? rec.hits : null;
  const delta = (bb && bb.hit_interval != null ? bb.hit_interval : rec && rec.delta) || 0;
  const frame = (/** @type {number} */ s) => (whole ? eventSteps(s) * TICK : s);
  const wait = (/** @type {number} */ s) => (whole ? stopSteps(s) * TICK : s);
  // (one that waits for a time, or a kit's skill without a cast record, has no event to see)
  const event = !!rec && /** @type {{ wait?: unknown }} */ (rec).wait !== 0 && Number.isFinite(rec.hit ?? rec.hits?.[0]);
  const out = [event ? frame(first) : first > 0 ? wait(first) : 0];
  for (let i = 1; i < n; i++) {
    out.push(ev && i < ev.length ? Math.max(out[i - 1] + wait(0), frame(first + (ev[i] - ev[0]) * k)) : out[i - 1] + wait(ev ? len : delta * k));
  }
  return out;
}

/**
 * Enemy healers (dmgType 'heal'): heal the lowest-HP% other enemy within their radius.
 * @param {Battle} b @param {Unit} e @param {number} radius
 */
function enemyHeal(b, e, radius) {
  let best = null;
  for (const o of b.enemiesInRadius(e.x, e.y, Math.max(radius, 1))) {
    if (o === e || o.hp >= o.s.maxHp || o.bossPool) continue;
    if (!best || o.hpRatio < best.hpRatio) best = o;
  }
  if (!best) return;
  e.lastAttackAt = b.time;
  e.stats.attacks++;
  b._ev(['atk', e.id, best.id, 'orb']);
  b.heal(e, best, e.s.atk);
  e.atkCd = e.s.interval;
}

export { tileKeyOf, COLS };
