// server/sim/content/kits/ops/op-whitew.js — 拉普兰德 (char_140_whitew) kit, tier 2.
// Conventions of the tier-2 kits: ../shared/tier2.js; kit contract and rules: ../README.md.

import { num, talentBb, traitBb, onHitOn, onCalcAddition } from '../shared/tier1.js';
import { evadeHit } from '../../../damage.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Profile } from '../../../professions.js' */

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 2_16 拉普兰德 狼魂 (AUTO, attack SP): ATK +atk, arts damage, one extra target, ranged attacks no longer reduced.
  // 精神摧毁: attacks disable the target's abilities (silence) for `duration` s. Elite module (LOR-X, trait
  // atk_scale_m; whitew_e_002_tr): every calculated damage of hers adds atk_scale_m × ATK arts damage before it lands.
  // S1 日晷 (alt, attack SP, 持续时间无限 ⇒ toggle until she falls): ATK +atk and a `prob` chance to negate each
  // physical damage an enemy deals her (its text says 抵挡, but the skill's buff whitew_s_1 runs `evade_physical`, an Evade node: a miss).
  char_140_whitew: (bb, chess) => {
    const t = talentBb(chess, 0);
    const tb = traitBb(chess);
    /** @type {Profile} */
    const trait = {};
    if (num(t.duration) > 0) trait.onHitStatus = { key: 'silence', duration: num(t.duration) };
    return {
      trait,
      install(battle, unit) { onCalcAddition(battle, unit, num(tb.atk_scale_m)); },
      skills: {
        skchr_whitew_2: { kind: 'duration', mods: { atkPct: num(bb.atk) }, targeting: { maxTargets: 2 }, attack: { dmgType: 'arts', dmgMul: () => 1 } },
        skchr_whitew_1: {
          kind: 'toggle', mods: { atkPct: num(bb.atk) },
          onStart({ battle, unit, skill }) {
            if (unit.mem.sundial) battle.off(unit.mem.sundial);
            const p = num(bb.prob);
            unit.mem.sundial = p > 0 ? onHitOn(battle, unit, ({ source, credit, dmg }) => { // the evade is target-side: a 无来源 burst counts via its credit
              const src = source || credit;
              if (!skill.active || dmg.cancel || dmg.type !== 'phys' || !src || src.side !== 'enemy') return;
              if (battle.rng.chance(p)) evadeHit(battle, unit, dmg);
            }, 5) : null;
          },
          onEnd({ battle, unit }) {
            if (unit.mem.sundial) battle.off(unit.mem.sundial);
            unit.mem.sundial = null;
          },
        },
      },
    };
  },
};
