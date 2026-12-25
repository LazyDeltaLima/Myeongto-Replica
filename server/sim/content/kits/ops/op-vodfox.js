// server/sim/content/kits/ops/op-vodfox.js — 巫恋 (char_254_vodfox) kit, tier 3 (hidden).
// Conventions of the tier-3 kits: ../shared/tier3.js; kit contract and rules: ../README.md.

import { releaseSkillSummon, holdSpWhileStockFull } from '../../tokens.js';
import { WEAK } from '../../../buffs.js';
import { num, defOf, talentBb, aura } from '../shared/tier3.js';
/** @import { KitFns } from '../shared/tier1.js' */

/** @type {KitFns} */
export default {
  // ---- 3_15 巫恋 · 削弱者 (hidden) — S2 诅咒娃娃 "获得一个诅咒娃娃（最多可库存1个）": the doll is a hand piece the player
  //      places (user playtest #6; PRTS 卫戍协议/帮助); each cast gives one and the placed piece takes the field on its
  //      own tile (tokens.js releaseSkillSummon: not at the battle start; not placed ⇒ no doll); its token kit keeps the
  //      3×3 ATK/DEF aura (the token skill's bb) for 15 s; 溃败暗示: low-HP enemies fragile
  char_254_vodfox: (bb, chess, def) => {
    const d = defOf(chess, def);
    const t0 = talentBb(d, 0);
    const tokenId = chess?.skill?.overrideTokenKey ?? (d.tokens || []).find((/** @type {unknown} */ t) => /doll/.test(String(t))) ?? 'token_10006_vodfox_doll';
    return {
      skills: {
        skchr_vodfox_2: {
          kind: 'instant',
          // (the RechargeToken action is the empty ability's spell: a frame after the cast — skills.js _instantStrike)
          onStrike({ battle, unit }) { releaseSkillSummon(battle, unit, tokenId); },
        },
      },
      // her SP stops while the doll is in stock, until it takes the field (skchr_vodfox_2 `_stopSpWhenTokenIsFull` 1, as 赫默's S2)
      install(battle, unit) {
        if (unit.def?.skill?.id === 'skchr_vodfox_2') holdSpWhileStockFull(battle, unit, tokenId);
      },
      talents: [{ install(battle, unit) {
        aura(battle, unit, {
          key: 'talent:weak_fragile', group: WEAK, side: 'enemy', tiles: () => unit.rangeKeySet, filter: (e) => e.hpRatio < num(t0.hp_ratio, 0.4),
          mods: { dmgTakenMul: num(t0.damage_scale, 1) }, interval: 0.1,
        });
      } }],
    };
  },
};
