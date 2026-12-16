// server/sim/content/kits/shared/bouncing.js — a 回环射手's bouncing boomerang (娜仁图亚 S1, 水灯心 S1), one for both kits. (Not named boomerang.js: an ad blocker's path rule, public/js/render/heldWheel.js.)
//
// Official client: projectile_chr_narant_s1 / projectile_chr_brigid_s1 are a BounceProjectile with the same BounceHitBehaviour
// (`_allowRepetitionIfNoTarget` and `_fixAllowRepetitionIfNoTarget` 1, `_atkScaleRatePerBounce` 1, a NearestRangeSelector) and
// BouncedWithParacurveMovement (`_speedAfterFirstReach` 6: the shot record's `bounce`). The first strike is one of the blackboard's `times`: Init takes
// times − 1 jumps. Each jump goes to the nearest enemy this throw has not struck, else to the nearest one it is not on — an
// enemy alone in reach is struck once. The same enemy again is struck in full (BounceProjectile.CheckTargetAlreadyHitAndUpdate:
// `_keepAlreadyHitTime` is not asked). A thrower gone meanwhile changes nothing until it turns back (ai.js throwBoomerang).

import { canTargetEnemy } from '../../../targeting.js';
/** @import { BoomerangCtx } from './tier1.js' */
/** @import { Unit } from '../../../units.js' */

/** PRTS 旋刃 备注 "弹射半径1.7"; the selectors' collider. */
export const BOUNCE_RADIUS = 1.7;

/**
 * A `boomerangOnward` of `times` strikes in all, the first one included; the jumps fly at `shot`'s `bounce` (the skill's
 * projectile record, data `shot.skills[i]` — `_speedAfterFirstReach`, tools/local-extract/enemy_projectiles.py movement; PRTS
 * 备注 "弹射期间投射物移动速度6.0"). A record without one stops as the first jump would fly.
 * @param {number} times @param {{ key?: unknown, bounce?: unknown } | null | undefined} shot
 */
export function bouncing(times, shot) {
  const speed = Number(shot?.bounce);
  return (/** @type {BoomerangCtx} */ ctx) => {
    const { battle, unit } = ctx;
    if (!(speed > 0)) throw new Error(`${unit.def?.charId ?? unit.id}: ${String(shot?.key ?? 'its skill shot')} has no \`bounce\` speed (tools/local-extract/enemy_projectiles.py movement — docs/rules/sim.md 「투사체의 출발·도착 점」)`);
    const hit = new Set(ctx.target ? [ctx.target] : []);
    let on = ctx.target, x = ctx.x, y = ctx.y, left = Math.floor(times) - 1;
    const next = () => {
      const cands = left > 0 ? battle.foesInRadius(x, y, BOUNCE_RADIUS).filter((e) => e !== on && canTargetEnemy(unit, e, ctx.profile)) : [];
      if (!cands.length) { ctx.comeBack(x, y); return; }
      /** @param {Unit} e */
      const d2 = (e) => (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y);
      cands.sort((a, b) => (hit.has(a) ? 1 : 0) - (hit.has(b) ? 1 : 0) || d2(a) - d2(b) || a.spawnSeq - b.spawnSeq);
      const tgt = cands[0];
      left--;
      battle.addProjectile({ from: { x, y }, target: tgt, speed, visual: 'boomerang', source: unit, hitDead: true,
        onHit: (/** @type {{ x: number, y: number, target: Unit | null }} */ c) => {
          x = c.x; y = c.y;
          on = c.target;
          if (c.target) { hit.add(c.target); ctx.hit(c.target, c.x, c.y); }
          next();
        } });
      // (render/fxgame.js boomerangOn: the trail flies on to `target` at `speed`)
      battle.fx('bounce', { x, y, id: unit.id, target: tgt.id, speed });
    };
    next();
  };
}
