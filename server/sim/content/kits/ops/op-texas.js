// server/sim/content/kits/ops/op-texas.js — 德克萨斯 (char_102_texas) kit, tier 1.
// Conventions of the tier-1 kits: ../shared/tier1.js; kit contract and rules: ../README.md.

import { laterSpell } from '../../../ai.js';
import { num, talentBb, enemiesInGrid, skillBbOf, RING1 } from '../shared/tier1.js';
/** @import { KitFns } from '../shared/tier1.js' */

/** S2's second volley (MultiRangedAttack `_additionalTimes` 1), its `_triggerDelta` (s) after the first. */
const S2_SECOND = 0.7667;
/** A sword (projectile_sword_rain): born up to `delay` s after its volley (`_randomDelayToBorn`), it hits its target as its `_lifeTime` ends (`_alwaysHitTraceTargetInTheEnd`). */
const SWORD = Object.freeze({ delay: 0.5, life: 0.2 });

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 1_08 德克萨斯 剑雨: +cost DP; every enemy around (skill grid) takes two hits of atk_scale × ATK arts and is
  // stunned `stun` s by each — air units too (PRTS 备注 "※可对空"): two volleys, each a sword on every enemy there then (SWORD). 战术快递: +cost initial DP. (Elite hidden runtime_cost −4
  // "首次部署时部署费用-4": the initial deployment is free in battle ⇒ no effect.)
  // Alternate S1 冲锋号令·γ型 (AUTO, no target): +cost DP at once. It fires as soon as its SP is full (skills.js autoCast).
  char_102_texas: (bb, chess, def) => ({
    skills: {
      'skcom_charge_cost[3]': {
        kind: 'instant',
        onStrike({ battle, unit }) {   // the buff ability's spell (charge_cost), a frame after the cast — skills.js _instantStrike
          const n = num(skillBbOf(chess, 'skcom_charge_cost[3]').cost);
          battle.addDp(unit.ownerId, n);
          battle.fx('dp', { x: unit.x, y: unit.y, n, id: unit.id });
        },
      },
      skchr_texas_2: {
        kind: 'instant',
        onStrike({ battle, unit }) {   // `_preDelay` 0.5 s, no wait for an OnAttack; charge_cost on ON_SPELL_ON; `_selectTargetTiming` 1
          battle.addDp(unit.ownerId, num(bb.cost));
          battle.fx('dp', { x: unit.x, y: unit.y, n: num(bb.cost), id: unit.id });
          const grid = def?.skill?.rangeGrid;
          const volley = () => {
            const foes = grid ? enemiesInGrid(battle, unit, grid) : battle.foesInRadius(unit.x, unit.y, RING1).filter((e) => !e.s.flags.untargetable);
            for (const e of foes) battle.after(battle.rng.range(0, SWORD.delay), () => {
              battle.fx('swordRain', { x: e.x, y: e.y, id: e.id, src: unit.id });   // `_effectsToTargetWhenStart`, on the enemy as the sword is born
              battle.after(SWORD.life, () => {
                if (!e.alive) return;
                battle.applyStatus(e, 'stun', { duration: num(bb.stun), source: unit });   // (`_activeBuffs`: before the damage)
                battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale), type: 'arts', isSkill: true, tags: ['skill'] });
              });
            });
          };
          battle.fx('aoe', { x: unit.x, y: unit.y, radius: 2, id: unit.id, skill: 'swordRain' });
          volley();
          laterSpell(battle, unit, S2_SECOND, volley);
        },
      },
    },
    talents: [{ install(battle, unit) {
      const n = num(talentBb(chess, 0).cost);
      if (n > 0) battle.on('battleStart', () => battle.addDp(unit.ownerId, n), { owner: unit });
    } }],
  }),
};
