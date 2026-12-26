// server/sim/content/kits/ops/op-shotst.js — 流星 (char_126_shotst) kit, tier 3.
// Conventions of the tier-3 kits: ../shared/tier3.js; kit contract and rules: ../README.md.

import { num, defOf, talentBb, altSkills, instantKindOf, fx, textNum, enemiesOn } from '../shared/tier3.js';
import { onHitBy, shotPath } from '../shared/tier1.js';
/** @import { Battle } from '../../../Battle.js' */
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { Profile } from '../../../professions.js' */

/**
 * shotst_s_1 / shotst_s_2 on an enemy hit: DEF × (1 + def) (`FINAL_SCALER`) for `duration` s — one per 流星
 * (`independentCharacterSource`: the client's override key is the buff key + "^" + the source's card uid). The shot's `_activeBuffs`:
 * on before its damage (Projectile.ActionController.OnHitTarget: `_AttachBuffs`, then `_RunActions`), so the hit meets the cut DEF.
 * @param {Battle} battle @param {Unit} unit @param {Unit} e @param {Record<string, number | undefined>} b
 */
const shred = (battle, unit, e, b) => battle.addBuff(e, { key: `skill:shotst_shred^${unit.uid ?? unit.id}`, duration: num(b.duration, 5), refresh: 'extend',
  mods: { defMul: Math.max(0, 1 + num(b.def)) }, source: unit, visible: true });

/** @type {KitFns} */
export default {
  // ---- 3_17 流星 · 速射手 — S2 碎甲击·扩散: instant ATK% phys on ≤5 enemies in range + DEF shred for `duration` s;
  //      空射专精: ×atk_scale vs flying (stacks with the module fly bonus)
  char_126_shotst: (bb, chess, def) => {
    const d = defOf(chess, def);
    const t0 = talentBb(d, 0);
    const n = textNum(d.skill?.description, /至多(\d+)个/, 5);
    const flyMul = (/** @type {Unit} */ unit, /** @type {Unit} */ t) => (t.isFlying ? (/** @type {Profile} */ (unit.profile).flyScale ?? 1) * num(t0.atk_scale, 1) : 1);
    return {
      trait: { calcMul: (battle, unit, target) => flyMul(unit, target) },   // (airforce_enhance, the talent's and the module's)
      skills: {
        skchr_shotst_2: {
          kind: 'instant',
          onStrike({ battle, unit }) {   // (`_selectTargetTiming` 1)
            const list = enemiesOn(battle, unit, /** @type {number[]} */ (unit.rangeKeys), n, unit.profile);
            // the view flies the skill's arrows by it, at the same speed
            if (list.length) fx(battle, 'volley', unit, { targets: list.map((e) => e.id), skill: 'shotst_2' });
            for (const e of list) {
              // projectile_shotst_s2 (shot.skills[1]): her muzzle → the enemy's hit point, the damage and the DEF cut as it lands
              const { speed, ends } = shotPath(unit, unit.def?.shot?.skills?.[1], e);
              battle.addProjectile({ from: unit, target: e, speed, ends, visual: 'none', source: unit, onHit: (/** @type {{ target: Unit | null }} */ { target }) => {
                if (!target?.alive) return;
                shred(battle, unit, target, bb);
                battle.dealDamage(unit, target, { amount: unit.s.atk * num(bb.atk_scale, 1), type: 'phys', isSkill: true, tags: ['skill', 'burst'] });
              } });
            }
          },
        },
        // S1 碎甲击: next attack ×atk_scale (fly × of the trait kept) and the target's DEF − for `duration` s
        ...altSkills(chess, d, bb, {
          skchr_shotst_1: (s) => ({
            kind: instantKindOf(s),
            attack: { atkScale: num(s.bb.atk_scale, 1) },   // (its DEF cut: install)
          }),
        }),
      },
      install(battle, unit) {
        const s1 = unit.skill?.id === 'skchr_shotst_1' ? unit.skill.bb : null;
        // S1's shot (its only skill damage): a cancelled hit cuts the DEF too
        if (s1) onHitBy(battle, unit, (c) => { if (c.dmg.isAttack && c.dmg.isSkill && c.target.alive) shred(battle, unit, c.target, s1); }, 50, true);
      },
    };
  },
};
