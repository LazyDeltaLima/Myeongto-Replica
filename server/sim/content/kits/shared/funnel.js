// server/sim/content/kits/shared/funnel.js — the released drones of the 驭械术师 skill modes (澄闪, 洛洛, 耶拉, 卡达).
//
// Those modes' attack is MultiFunnelRemoteAttack (卡达: FunnelRemoteAttack, one drone) — checked against the official
// client: a drone that is not out goes out with one of her attacks, on its target (DoCastOnTargets); while she cannot
// use her attack (`Entity.canUseAtkOrCbt` false) and that attack's cooldown is ready, a drone neither out nor restoring
// goes out at once on its own selector (OnTick: `_alwaysUseFunnelSelector` off in every such prefab → `CastDirectly`;
// on in 荒芜拉普兰德's S1 / S2, whose drones always go out that way: op-whitw2.js).
// A multi-drone mode's drone that loses its target stays restoring its hit timer's time left (MultiFunnelTrait
// .DelayToRestore), which only the release by her attack ignores (`IsFunnelActive(…, true)`); 卡达's single drone has
// none (FunnelRemoteAttack: `m_hasFireFunnel` clears as it returns). A multi-drone mode's drones ramp each on its own
// record, the mode's first one carrying the trait's ramp (funnelHitScale / funnelStopRamp).

import { sortEnemyTargets } from '../../../targeting.js';
import { roundHalfEven } from '../../../detmath.js';
import { TICK } from '../../../constants.js';
import { CLIENT_TICK } from '../../../projectiles.js';
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

/**
 * A drone's own selector (its funnel ability's AdvancedSelector, `_selectTargetSource` 1): her first-ranked target of her
 * current range and the enemies she blocks, or null.
 * @param {Battle} battle @param {Unit} unit @returns {Unit | null}
 */
export function funnelFirstTarget(battle, unit) {
  const prof = unit.profile;
  const cands = battle.enemiesInKeys(unit.rangeKeys, unit, prof);
  for (const e of battle.blockedTargets(unit, prof)) if (!cands.includes(e)) cands.push(e);
  if (!cands.length) return null;
  sortEnemyTargets(battle, unit, cands, prof?.priority ?? null);
  return cands[0];
}

/** She can use her attack (`Entity.canUseAtkOrCbt`): not stunned, frozen, asleep or the like, nor 缴械. @param {Unit} unit */
export const canUseAttack = (unit) => unit.canAct && !unit.s.flags.disarm;

/**
 * The drones' own release (MultiFunnelRemoteAttack / FunnelRemoteAttack.OnTick): she cannot use her attack and her
 * attack's cooldown is ready (`ready`: her own `atkCd` unless the kit counts that cooldown itself).
 * @param {Unit} unit @param {boolean} [ready]
 */
export const releasesOnOwn = (unit, ready = unit.atkCd <= 1e-9) => !canUseAttack(unit) && ready;

/**
 * A released drone's hit timer: its target while out (`lock`), the battle time of its projectile's first turn
 * (`at`), the time left to its next hit (`cd`) of `period`.
 * @typedef {{ lock: Unit | null, at: number, cd: number, period: number }} DroneTimer
 *
 * The drone goes out on `t`. Its projectile ticks from the step after it was made; it is made in the step she places it in
 * (`own`: CastDirectly from OnTick) or, released by her attack, one step later — the funnel ability's cast that her attack
 * starts waits one frame (EasyToStartAbility.OnWaitForPreDelay: `_timeMode` 2 with no cooldown, no clip → the shortest wait,
 * one frame; a battle coroutine started in the frame's pass first moves in the next one). AttachToTarget reaches in the
 * projectile's first turn, and the first hit comes with it (`_waitFirstPeriod` 0). docs/rules/sim.md 「驭械术师 평타」
 * A release in the coroutine turn that runs before this step's units (battle/hooks.js _runScheduled) is one of the step before.
 * @param {Battle} battle @param {DroneTimer} d @param {Unit} t @param {number} period @param {boolean} own
 */
export function droneOut(battle, d, t, period, own) {
  d.lock = t;
  d.at = battle.time + ((own ? 1 : 2) - (battle._fromLine ? 1 : 0)) * TICK;
  d.cd = 0;
  d.period = period;
}

/** Her drone's projectile has had no turn yet (droneOut). @param {Battle} battle @param {DroneTimer} d */
export const droneWaits = (battle, d) => battle.time + 1e-9 < d.at;

/** The hit timer's period of a multi-drone mode's drone (MultiFunnelHitBehaviour.Init: her attack time less one frame). @param {Unit} unit */
export const dronePeriod = (unit) => unit.s.interval - CLIENT_TICK;

/**
 * One turn of a drone that is out; true = it hits. `period`: now — a changed one keeps the timer's progress
 * (OnAttackTimeChanged → PeriodicTimer.ResetButKeepProgress). The timer loses the client's frame a turn, fires at 0 or
 * less and starts the whole period again (PeriodicTimer.Update / Next: nothing carried over, projectiles.js pulseTurns), so
 * a multi-drone mode's hits come every attack interval of hers and 卡达's (period = the interval) up to one step later.
 * @param {DroneTimer} d @param {number} period
 */
export function droneTurn(d, period) {
  if (period !== d.period) { d.cd = d.period > 0 ? d.cd * (period / d.period) : 0; d.period = period; }
  d.cd -= CLIENT_TICK;
  if (d.cd > 0) return false;
  d.cd = period;
  return true;
}

/**
 * A drone of a multi-drone mode stops with `rest` = its hit timer's time left less one frame
 * (MultiFunnelHitBehaviour.StopProjectile): ≥ 0 keeps it restoring for max(1, round(rest ÷ tick)) fixed frames
 * (DelayToRestore, a battle coroutine whose first frame is the stop's step), < 0 not at all. Returns that restoring time.
 * @param {number} rest
 */
export const restoreTime = (rest) => (rest >= 0 ? Math.max(1, roundHalfEven(rest / TICK)) * TICK : 0);

/** One step of a drone's restoring time (counted at the start of the kit's tick). @param {number} rest @param {number} dt */
export const restoreLeft = (rest, dt) => (rest > 0 && rest - dt > 1e-9 ? rest - dt : 0);

/**
 * A multi-drone mode's MultiFunnelTrait state for one deployment (`unit.mem.funnelRamp`): `d[i]` drone `i`'s ramp record
 * (`m_funnels`, one per funnel ability: its last target and scale) kept across its locks and the skill's casts; `first`
 * the mode's first drone (`m_modeFirstFunnel`: the first drone whose hit reached SetFunnelAtkScale); `main` the drone
 * holding the trait's own ramp (`m_mainFunnel`). All cleared at every deployment (MultiFunnelTrait.Reset). The trait's
 * own ramp (`m_mainFunnelData`) is the profession's single one, `unit.trait.funnelTarget` / `funnelScale`, which her
 * normal attack's drone writes (MultiFunnelNormalAttack.OnCastOnTarget → SetNormalAtkScale).
 * @typedef {{ id: number | null, ramp: number }} FunnelRec
 * @typedef {{ seq: number, d: FunnelRec[], first: number | null, main: number | null }} FunnelRamps
 * @param {Unit} unit @returns {FunnelRamps}
 */
export function funnelRamps(unit) {
  let R = /** @type {FunnelRamps | undefined} */ (unit.mem.funnelRamp);
  if (!R || R.seq !== unit.deploySeq) R = unit.mem.funnelRamp = { seq: unit.deploySeq, d: [], first: null, main: null };
  return /** @type {FunnelRamps} */ (R);
}

/** @param {Unit} unit @param {number} i @returns {FunnelRec} */
export function funnelRec(unit, i) {
  const R = funnelRamps(unit);
  return R.d[i] || (R.d[i] = { id: null, ramp: 0 });
}

/**
 * Drone `i`'s hit on `t` (MultiFunnelTrait.SetFunnelAtkScale, checked against the official client): the first drone to hit
 * is the mode's first; while no drone is main, the first one hitting becomes main and takes the trait's ramp into its
 * record, another drone hitting first only names the first one main; then its record goes +delta on the same target, back
 * to init on another, ≤ max. Returns its scale.
 * @param {Unit} unit @param {number} i @param {Unit} t @returns {number}
 */
export function funnelHitScale(unit, i, t) {
  const f = /** @type {{ funnel?: { init: number, delta: number, max: number } } | null} */ (unit.profile)?.funnel
    || { init: 0.2, delta: 0.15, max: 1.1 };
  const R = funnelRamps(unit), r = funnelRec(unit, i);
  if (R.first === null) R.first = i;
  if (R.main === null) {
    R.main = R.first;
    if (R.first === i) {
      r.id = unit.trait.funnelTarget ?? null;
      r.ramp = unit.trait.funnelScale ?? f.init;
    }
  }
  r.ramp = r.id === t.id ? Math.min(f.max, r.ramp + f.delta) : f.init;
  r.id = t.id;
  return r.ramp;
}

/**
 * Drone `i` stops: the main one gives its record back to the trait (MultiFunnelTrait.OnProjectileStop → `m_mainFunnelData`).
 * @param {Unit} unit @param {number} i
 */
export function funnelStopRamp(unit, i) {
  const R = funnelRamps(unit);
  if (R.main !== i) return;
  R.main = null;
  const r = funnelRec(unit, i);
  unit.trait.funnelTarget = r.id;
  unit.trait.funnelScale = r.ramp;
}
