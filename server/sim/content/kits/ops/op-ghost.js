// server/sim/content/kits/ops/op-ghost.js — 幽灵鲨 (char_143_ghost) kit, tier 2.
// Conventions of the tier-2 kits: ../shared/tier2.js; kit contract and rules: ../README.md.

import { num, talentBb, traitBb, onHitBy, statBuff } from '../shared/tier1.js';
/** @import { KitFns } from '../shared/tier1.js' */

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 2_07 幽灵鲨 肉斩骨断: ATK +atk and HP never drops below 1 while active; stunned `stun` s afterwards.
  // Talent: max HP +max_hp (elite: + hp_recovery_per_sec_by_max_hp_ratio × max HP per s).
  // Elite module (CEN-X, trait atk_scale): vs blocked enemies (by anyone) ATK ×atk_scale.
  // S1 攻击力强化·γ型 (alt): ATK +atk for its duration.
  char_143_ghost: (bb, chess) => {
    const t = talentBb(chess, 0);
    const tb = traitBb(chess);
    return {
      skills: {
        skchr_ghost_2: {
          kind: 'duration', mods: { atkPct: num(bb.atk) }, flags: { undying: true },
          onEnd({ battle, unit, reason }) {
            if (reason !== 'death' && unit.alive && num(bb.stun) > 0) battle.applyStatus(unit, 'stun', { duration: num(bb.stun), source: unit });
          },
        },
        'skcom_atk_up[3]': { kind: 'duration', mods: { atkPct: num(bb.atk) } },
      },
      talents: [{ install(battle, unit) {
        statBuff(battle, unit, 'talent:ghost', { hpPct: num(t.max_hp), hpRegenRatio: num(t.hp_recovery_per_sec_by_max_hp_ratio) });
        if (num(tb.atk_scale, 1) !== 1) onHitBy(battle, unit, ({ target, dmg }) => { if (!dmg.noCalc && target.blockedBy) dmg.amount *= num(tb.atk_scale, 1); }, 0, true); // attacker_trait[e_002] ON_CALCULATE_DAMAGE, no filter of the damage
      } }],
    };
  },
};
