// server/sim/content/kits/ops/op-cathy.js — 凯瑟琳 (char_4162_cathy) kit, tier 4.
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import { CAT_SHIELD_KEY } from '../../tokens.js';
import { num, isSel, alt, withDefaults } from '../shared/tier4.js';
import { globalAura } from '../shared/tier3.js';
/** @import { KitFns, Bb } from '../shared/tier1.js' */

/** S1's buff cathy_s_1[attr]: its override group, and the key of the one she has from the skill itself. */
const FORGE = 'cathy:forge';
/** @param {Bb} bb */
const forge = (bb) => ({ atkPct: num(bb.s1_atk), defPct: num(bb.s1_def) });

export default withDefaults({
  // ===== 凯瑟琳 (craftsman) S2 战火淬炼 — stops attacking, HP/DEF up, devices give 6 %/s shields; talent 定向支援信号
  //       "携带3个支援装置（最多部署2个）": the 爬行号·防护单元 are hand pieces (2 = the deploy limit) the player places and
  //       turns towards an operator (user playtest #6, PRTS 卫戍协议/帮助 §战斗部署); they deploy with the board and the
  //       token kit (tokens.js catShield) gives the shields — S2 overwrite_ratio per second while this skill runs — so
  //       this kit places nothing (none placed ⇒ no device).
  //       S1 岁月锻打 (passive: she and every other operator holding a device shield ATK/DEF +8 %/+11 %); module CRA-X
  //       carries one more device (talent cnt, data — a spare the hand never shows)
  char_4162_cathy: (bb, chess, def) => ({
    install(battle, unit) {
      if (!isSel(def, 'skchr_cathy_1')) return;
      // S1's whole-field aura (`_forceTick`, 0.2 s; its validator, without `enableAdvancedOptions`: the holders of catsld_t_1[shield_mark],
      // any player's): the buff is UNIQUE, so it comes once to an operator, whoever gives it — her own to herself
      globalAura(battle, unit, { key: FORGE, mods: forge(bb), value: 0, unique: true, every: 0.2, opts: { ignoreAllyTargetFree: true }, takes: (a) => !!a.findBuff(CAT_SHIELD_KEY) });
    },
    skills: {
      ...alt(def, {
        skchr_cathy_1: () => ({
          kind: 'passive',
          // cathy_s_1[attr], her ability's own buff (`_passiveBuffs`): of one group with what the aura below gives
          onStart({ battle, unit }) { battle.addBuff(unit, { key: FORGE, mods: forge(bb), group: FORGE, source: unit, tags: ['skill'] }); },
        }),
      }),
      skchr_cathy_2: {
        kind: 'duration',
        mods: { hpPct: num(bb.max_hp), defPct: num(bb.def) },
        attack: { noAttack: true },
        onStart({ battle, unit }) { battle.fx('overclock', { x: unit.x, y: unit.y, id: unit.id }); },
      },
    },
  }),
});
