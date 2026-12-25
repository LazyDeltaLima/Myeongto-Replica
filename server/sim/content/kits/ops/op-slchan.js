// server/sim/content/kits/ops/op-slchan.js — 崖心 (char_173_slchan) kit, tier 2 (hidden).
// Conventions of the tier-2 kits: ../shared/tier2.js; kit contract and rules: ../README.md.

import { num, talentBb, traitBb, enemiesInGrid, toggleBuff, shotPath, dragDamage } from '../shared/tier1.js';
import { linkShot } from '../../../linkcast.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Unit } from '../../../units.js' */

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 2_03 崖心 (hidden) 束缚链: a harpoon (projectile_slchan_s2, 10 tiles / s from her muzzle) at each of up to max_target enemies in
  // the large front grid, the farthest first (her selector's `_postFilter` DIST_TO_SOURCE_DES). As it reaches its enemy it deals
  // atk_scale × ATK true damage, then drags it for 1 s (force 1 = 中力; Battle.pullToFront:
  // the official 力度 − 重量 pull — weight ≤ 1 all the way in front of her, 2 a third of the way, 3 barely, ≥ 4 not at all),
  // and stuns it `stun` s as the drag ends (the projectile's `_extraBuffsInTheEnd`: at its stop, also when nothing moved). 雪境猎手: ATK/DEF +atk/+def while not blocking.
  // Elite module (HOK-X, trait value): dragged enemies take `value` arts per tile while they are dragged (dragDamage).
  char_173_slchan: (bb, chess, def) => {
    const t = talentBb(chess, 0);
    const tb = traitBb(chess);
    const force = num(bb.force, 1);
    return {
      skills: {
        skchr_slchan_2: {
          kind: 'instant',
          // the targets as the cast starts (`_selectTargetTiming` 0), the harpoon at the OnAttack frame of the clip its
          // ThreePartChannelingAnimation plays (Skill_Begin → the skin's Skill_Start)
          onStart({ battle, unit }) {
            unit.mem.slchanFoes = enemiesInGrid(battle, unit, def?.skill?.rangeGrid ?? null, { n: Math.max(1, Math.floor(num(bb.max_target, 1))), priority: 'farthest' });
          },
          onStrike({ battle, unit, skill }) {
            const foes = (unit.mem.slchanFoes ?? []).filter((/** @type {Unit} */ e) => e.alive);
            unit.mem.slchanFoes = null;
            // (none of the enemies it took left at the strike: the ability ends there, no harpoon, no end clip — skills.js strikeNoTarget)
            if (!foes.length) { skill.strikeNoTarget(); return; }
            const shot = def?.shot?.skills?.[1], seq = unit.deploySeq;
            for (const e of foes) {
              const stun = () => { if (e.alive) battle.applyStatus(e, 'stun', { duration: num(bb.stun), source: unit }); };
              const { speed, ends, flight } = shotPath(unit, shot, e);
              battle.fx('pull', { x: e.x, y: e.y, id: e.id, fromX: e.x, fromY: e.y, src: unit.id, flight });   // src: her harpoon's trail (render), `flight` s long
              linkShot(unit, battle.addProjectile({ from: unit, target: e, speed, ends, visual: 'none', source: unit, fixed: true, onWipe: stun, onHit: () => {
                if (!unit.alive || unit.deploySeq !== seq) return;
                battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale), type: 'true', isSkill: true, tags: ['skill'] });
                if (!e.alive) return;
                const drag = dragDamage(battle, unit, e, tb);
                linkShot(unit, battle.pullToFront(e, unit, force, { onStart: drag.onStart, onEnd: () => { drag.onEnd?.(); stun(); } }));
              } }));
            }
          },
        },
      },
      talents: [{ install(battle, unit) {
        if (num(t.atk) || num(t.def)) toggleBuff(battle, unit, 'slchan:hunter', () => unit.blocking.length === 0, { atkPct: num(t.atk), defPct: num(t.def) });
      } }],
    };
  },
};
