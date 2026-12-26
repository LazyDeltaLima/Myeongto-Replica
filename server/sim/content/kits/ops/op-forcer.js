// server/sim/content/kits/ops/op-forcer.js — 见行者 (char_4036_forcer) kit, tier 3 (hidden).
// Conventions of the tier-3 kits: ../shared/tier3.js; kit contract and rules: ../README.md.

import { TICK } from '../../../constants.js';
import { num, defOf, talentBb, traitBb, onTiles, gridKeys, fx, copyGrid } from '../shared/tier3.js';
import { skillRec, shotCollider } from '../shared/tier1.js';
/** @import { KitFns, KitSpec } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

/** @param {Battle} battle @param {Unit} source @param {Unit} e @param {number} duration */
const stun = (battle, source, e, duration) => { if (e.alive) battle.applyStatus(e, 'stun', { duration, source }); };

/** @type {KitFns} */
export default {
  // ---- 3_07 见行者 · 推击手 (hidden) — S2 惊爆射击: push every enemy in the skill range forward + stun (longer when
  //      slammed into a wall, collided enemies stunned too; air units too [ASSUMED: "范围内所有敌人", no 对空 note on
  //      PRTS] — a 失衡免疫 enemy or a 静态刚体 (the drones) is not pushed but still stunned); 技巧射击: ignore DEF vs heavy enemies;
  //      精锐 module PUS-X: redeployed on a ranged tile ⇒ half the deployment cost back
  char_4036_forcer: (bb, chess, def) => {
    const d = defOf(chess, def);
    const t0 = talentBb(d, 0);
    const b1 = skillRec(chess, 'skchr_forcer_1')?.bb ?? {};
    const tb = traitBb(d);
    const skillGrid = copyGrid(d.skill?.rangeGrid);
    const force = num(bb.force, 1);
    const sDirect = num(bb['forcer_s_2[hit_directly].stun'], num(bb.stun, 1));
    const sWall = num(bb.stun, sDirect);
    const sBrush = num(bb['forcer_s_2[brush].stun'], sDirect);
    const brushR = shotCollider(def, 'projectile_chr_forcer_s2', bb).radius;   // its scalable 1-tile circle × projectile_range
    /** @type {KitSpec} */
    const kit = {
      skills: {
        // S1 护身射击: the next attack pushes along her direction (knockback[dir]); high ground touched while it slides stuns
        // (forcer_s_1[against_wall]), nothing else does
        skchr_forcer_1: {
          kind: 'instant',
          attack: {
            onHit({ battle, unit, target }) {
              if (!target || !target.alive || target.side !== 'enemy') return;
              battle.push(target, num(b1.force), { from: unit, dir: { x: unit.fwd[1], y: unit.fwd[0] }, onWall: () => stun(battle, unit, target, num(b1.stun)) });
            },
          },
        },
        skchr_forcer_2: {
          kind: 'instant',
          onStart({ battle, unit, skill }) {   // (knock_back `_selectTargetTiming` 0)
            const keys = new Set(gridKeys(skillGrid ?? unit.rangeGrid, unit));
            // (its selector takes ground enemies only — `_targetMotion` 1, both children of the skill's parallel group: with
            // none the cast is refused, data `cast.need`)
            skill.castPick = battle.enemies.filter((e) => e.alive && !e.hidden && !e.isFlying && !e.s.flags.untargetable && onTiles(e, keys));
          },
          onStrike({ battle, unit, skill }) {
            const victims = (skill.castPick ?? []).filter((/** @type {Unit} */ e) => e.alive);
            // (none of the enemies it took left: both children of the group end there, and the cast — skills.js strikeNoTarget)
            if (!victims.length) { skill.strikeNoTarget(); return; }
            const stunned = new Set(victims);
            for (const e of victims) {
              // "往身前方向…推开": KnockBackWithCharacterDirection reads neither the angle nor the distance. The stun of
              // forcer_s_2[hit_directly] at once; high ground touched while it slides gives the longer one (forcer_s_1[against_wall])
              const moving = battle.push(e, force, { from: unit, dir: { x: unit.fwd[1], y: unit.fwd[0] }, fixed: true, onWall: () => stun(battle, unit, e, sWall) });
              stun(battle, unit, e, sDirect);
              // its aura travels with it while it slides: each ground enemy it brushes, once, not those she hit
              if (moving) battle.every(TICK, (b, sched) => {
                if (!e.alive || !e.pulled) { sched.cancel(); return; }
                for (const o of b.foesInColliderRadius(e.x, e.y, brushR)) {
                  if (o.isFlying || stunned.has(o)) continue;
                  stunned.add(o);
                  stun(b, unit, o, sBrush);
                }
              });
            }
            fx(battle, 'push', unit, { skill: 'forcer_2', n: victims.length });
          },
          // "立即将范围内所有敌人…": the data rule DEFAULT on its rangeId 2-2 fires it once a
          // selectable enemy is inside the skill range (client AutoChessBattleTrigger._DefaultTriggerSkill, maintainer
          // decision 2026-10-11), not only when one stands on her attack range
        },
      },
      talents: [{ install(battle, unit) {
        battle.on('hit', (ctx) => {
          if (ctx.source === unit && ctx.target.side === 'enemy' && ctx.target.s.massLevel >= num(t0.value, 3)) ctx.dmg.defIgnoreFlat += num(t0.def_penetrate_fixed);
        }, { owner: unit });
      } }],
    };
    if (num(tb.value) > 0) {
      kit.install = (battle, unit) => {
        battle.on('deploy', (ctx) => {
          // ranged position = not a ground tile (a high tile, or a platform that elevates it: unit.ground false)
          if (ctx.unit !== unit || ctx.initial || unit.ground) return;
          battle.addDp(unit.ownerId, Math.floor(unit.base.cost * num(tb.value)));   // ReturnDeployCost: the operator's COST attribute, not what the card cost
        }, { owner: unit });
      };
    }
    return kit;
  },
};
