// server/sim/content/kits/shared/funnel.js — the released drones of the 驭械术师 skill modes (澄闪, 洛洛, 耶拉, 卡达).
//
// Those modes' attack is MultiFunnelRemoteAttack (卡达: FunnelRemoteAttack, one drone) — checked against the official
// client: a drone that is not out goes out with one of her attacks, on its target (DoCastOnTargets); while she cannot
// use her attack (`Entity.canUseAtkOrCbt` false) and that attack's cooldown is ready, a drone neither out nor restoring
// goes out at once on its own selector (OnTick: `_alwaysUseFunnelSelector` off in every such prefab → `CastDirectly`).
// A multi-drone mode's drone that loses its target stays restoring its hit timer's time left (MultiFunnelTrait
// .DelayToRestore), which only the release by her attack ignores (`IsFunnelActive(…, true)`); 卡达's single drone has
// none (FunnelRemoteAttack: `m_hasFireFunnel` clears as it returns).

import { sortEnemyTargets } from '../../../targeting.js';
import { roundHalfEven } from '../../../detmath.js';
import { TICK } from '../../../constants.js';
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
 * A drone of a multi-drone mode stops with `rest` = its hit timer's time left less one frame
 * (MultiFunnelHitBehaviour.StopProjectile): ≥ 0 keeps it restoring for max(1, round(rest ÷ tick)) fixed frames
 * (DelayToRestore, a battle coroutine whose first frame is the stop's step), < 0 not at all. Returns that restoring time.
 * @param {number} rest
 */
export const restoreTime = (rest) => (rest >= 0 ? Math.max(1, roundHalfEven(rest / TICK)) * TICK : 0);

/** One step of a drone's restoring time (counted at the start of the kit's tick). @param {number} rest @param {number} dt */
export const restoreLeft = (rest, dt) => (rest > 0 && rest - dt > 1e-9 ? rest - dt : 0);
