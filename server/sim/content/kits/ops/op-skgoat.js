// server/sim/content/kits/ops/op-skgoat.js — 地灵 (char_183_skgoat) kit, tier 1 (hidden).
// Conventions of the tier-1 kits: ../shared/tier1.js; kit contract and rules: ../README.md.

import { num, talentBb, traitBb, skillBbOf } from '../shared/tier1.js';
import { aura } from '../shared/tier3.js';
/** @import { KitFns, KitSpec } from '../shared/tier1.js' */

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 1_11 地灵 (hidden; visible in 规程) S1 攻击力强化·β型: ATK +atk. Elite 地质勘探: trait 停顿 +sluggish s (module trait 1.2 s included).
  // S2 流沙化: she stops attacking (slow3_s_2[self] DISARMED); slow3_s_2[aura] on every selectable enemy in range, in the air too:
  // 停顿 as it comes on (`waitFirstTriggerInterval` off), then every `interval` s, a timer per enemy that ends as the enemy leaves or
  // the skill ends. The 停顿 lasts the skill's `sluggish`, replaced by talent + trait once she has the talent (the prefab's
  // UnitDataFlowConfig, her second skill only). Two of her on one enemy are one override group: only one buff's timer runs.
  char_183_skgoat: (bb, chess) => {
    const add = num(talentBb(chess, 0).sluggish), halt = num(traitBb(chess).sluggish, 0.8) + add;
    const s2 = skillBbOf(chess, 'skchr_skgoat_2');
    const sand = add > 0 ? halt : num(s2.sluggish);
    /** @type {KitSpec} */
    const kit = {
      skills: {
        'skcom_atk_up[2]': { kind: 'duration', mods: { atkPct: num(bb.atk) } },
        skchr_skgoat_2: {
          kind: 'duration', attack: { noAttack: true },
          onStart({ battle, unit }) {
            if (!unit.mem.skgoatSand) {
              unit.mem.skgoatSand = aura(battle, unit, {
                key: 'slow3_s_2[aura]', side: 'enemy', interval: 0, tiles: () => unit.rangeKeySet, mods: {},
                tick: { first: 0, every: num(s2.interval), run: (e) => battle.applyStatus(e, 'sluggish', { duration: sand, source: unit }) },
              });
            }
            unit.mem.skgoatSand();
          },
          onTick({ unit }) { unit.mem.skgoatSand?.(); },
          onEnd({ unit }) { unit.mem.skgoatSand?.clear(); },
        },
      },
    };
    if (add > 0) kit.trait = { onHitStatus: { key: 'sluggish', duration: halt } };
    return kit;
  },
};
