// server/sim/content/kits/ops/op-malist.js — 至简 (char_4054_malist) kit, tier 3.
// Conventions of the tier-3 kits: ../shared/tier3.js; kit contract and rules: ../README.md.

import { num, defOf, talentBb, altSkills, statSkill, textNum } from '../shared/tier3.js';
import { performAttack, effectiveProfile } from '../../../ai.js';
import { linkShot } from '../../../linkcast.js';
import { stopSteps } from '../../../projectiles.js';
import { TICK } from '../../../constants.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

/** S2's second shot: from the first OnAttack frame of Skill_2 to its second (0.333 → 0.533), s, × the swing's scale (`_waitAttackEventForAllAttacks`). */
const SECOND_SHOT = 0.2;

/** @type {KitFns} */
export default {
  // ---- 3_13 至简 · 驭械术师 — S2 神工意匠: next attack ATK% arts twice (charges); 忽有所悟: prob of ATK ×atk_scale per attack
  char_4054_malist: (bb, chess, def) => {
    const d = defOf(chess, def);
    const t0 = talentBb(d, 0);
    const charges = Math.max(1, Math.floor(num(d.skill?.maxCharges, num(bb.ct, 1))));
    const hits = textNum(d.skill?.description, /连续攻击(\d+|[一二两三四五])次/, 2);
    // each damage of hers rolls for itself (malist_t_1 ON_CALCULATE_DAMAGE): the body's, each drone's, an item's;
    // a won roll marks its target: malist_t_1's CreateEffect malist_hit_extra on it, the moment of the attack's first damage
    // there ('damaged' below — render/fx/kitofficial.js 'hit')
    const insight = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {Unit} */ target) => {
      if (unit) unit.mem.malistWon = null;
      if (!battle.rng.chance(num(t0.prob, 0))) return 1;
      if (unit && target) unit.mem.malistWon = target;
      return num(t0.atk_scale, 1);
    };
    return {
      // the drones' ramp is the profession's single one (MultiFunnelNormalAttack → MultiFunnelTrait.SetNormalAtkScale: one last target)
      skills: {
        skchr_malist_2: {
          kind: charges > 1 ? 'charges' : 'instant',
          attack: { atkScale: num(bb.atk_scale, 1), dmgType: 'arts', hitK: [] },   // (the first shot's projectile …_s1s2 has no HIT bank)
          // the later spells of the same cast (skchr_malist_2 MultiRangedAttack `_additionalTimes` 1, at the enemy of the first while
          // it lives: `_selectTargetTiming` 0), each with its own drone shot (`Funnel_s2`), so the ramp steps with each
          onAttack({ battle, unit, targets, skill }) {
            // its projectile is another one (`_additionalProjectile` projectile_chr_malist_s2_2): its HIT
            const prof = { ...effectiveProfile(unit), hitK: 'malist:s2' }, scale = skill.cast?.dur > 0 ? skill.castTiming().action / skill.cast.dur : 1;
            for (let i = 1; i < hits; i++) {
              const next = { done: false, stop() { next.done = true; } };
              linkShot(unit, next);
              battle.after(stopSteps(SECOND_SHOT * scale * i) * TICK, () => {
                if (next.done) return;
                const foes = unit.alive ? targets.filter((/** @type {Unit} */ t) => t.alive && !t.hidden) : [];
                if (foes.length) performAttack(battle, unit, { ...prof, strike0: i }, foes, { spell: i });
                next.done = true;
              }, { owner: unit });
            }
          },
        },
        // S1 迅捷打击·γ型: ATK / ASPD + (the drones' ramp and 忽有所悟 stay on every attack through the trait)
        ...altSkills(chess, d, bb, { 'skcom_quickattack[3]': statSkill }),
      },
      install(battle, unit) {
        battle.on('hit', (c) => {
          if (c.source === unit && !c.dmg.noCalc && c.dmg.type !== 'element' && c.target?.side === 'enemy') c.dmg.amount *= insight(battle, unit, c.target);
        }, { owner: unit, calc: true });
        // malist_t_1's CreateEffect is in her ON_CALCULATE_DAMAGE, before the target can cancel the hit: on a dodged / 无敌 one
        // too (its 'voidHit')
        const won = (/** @type {{ source: Unit | null, target: Unit }} */ ctx) => {
          if (ctx.source !== unit || !unit.mem.malistWon || ctx.target !== unit.mem.malistWon) return;
          unit.mem.malistWon = null;
          battle.hitFx(ctx.target, 'malist_t_1', unit, undefined, true);
        };
        battle.on('damaged', won, { owner: unit });
        battle.on('voidHit', won, { owner: unit });
      },
    };
  },
};
