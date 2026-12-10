// server/sim/content/kits/ops/op-malist.js — 至简 (char_4054_malist) kit, tier 3.
// Conventions of the tier-3 kits: ../shared/tier3.js; kit contract and rules: ../README.md.

import { num, defOf, talentBb, altSkills, statSkill, textNum, funnelMap, installFunnelPrune } from '../shared/tier3.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

/** @type {KitFns} */
export default {
  // ---- 3_13 至简 · 驭械术师 — S2 神工意匠: next attack ATK% arts twice (charges); 忽有所悟: prob of ATK ×atk_scale per attack
  char_4054_malist: (bb, chess, def) => {
    const d = defOf(chess, def);
    const t0 = talentBb(d, 0);
    const charges = Math.max(1, Math.floor(num(d.skill?.maxCharges, num(bb.ct, 1))));
    const hits = textNum(d.skill?.description, /连续攻击(\d+|[一二两三四五])次/, 2);
    // a won roll marks its target: malist_t_1's CreateEffect malist_hit_extra on it, the moment of the attack's first damage
    // there ('damaged' below — render/fx/kitofficial.js 'hit')
    const insight = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {Unit} */ target) => {
      if (unit) unit.mem.malistWon = null;
      if (!battle.rng.chance(num(t0.prob, 0))) return 1;
      if (unit && target) unit.mem.malistWon = target;
      return num(t0.atk_scale, 1);
    };
    return {
      trait: { funnelMul: funnelMap, dmgMul: insight },
      skills: {
        skchr_malist_2: {
          kind: charges > 1 ? 'charges' : 'instant',
          attack: { atkScale: num(bb.atk_scale, 1), hits, funnelBodyHits: hits, dmgType: 'arts', dmgMul: insight },
        },
        // S1 迅捷打击·γ型: ATK / ASPD + (the drones' ramp and 忽有所悟 stay on every attack through the trait)
        ...altSkills(chess, d, bb, { 'skcom_quickattack[3]': statSkill }),
      },
      install(battle, unit) {
        installFunnelPrune(battle, unit);
        // S2's second shot is another projectile (skchr_malist_2 `_additionalProjectile` projectile_chr_malist_s2_2): its HIT; the
        // first (…_s1s2) has no bank
        battle.on('hit', (c) => {
          if (c.source === unit && c.dmg.isAttack && c.dmg.isSkill && c.dmg.strike === 1) c.dmg.k = 'malist:s2';
        }, { owner: unit });
        battle.on('damaged', (ctx) => {
          if (ctx.source !== unit || !unit.mem.malistWon || ctx.target !== unit.mem.malistWon) return;
          unit.mem.malistWon = null;
          battle.hitFx(ctx.target, 'malist_t_1', unit);
        }, { owner: unit });
      },
    };
  },
};
