// server/sim/content/kits/ops/op-caledo.js — 镜匠 Caleido (char_4169_caledo) kit: 4★ 本源铁卫 (重装), CN only, a tier-1 piece the
// 规程 (act3autochess) update of 2026-12-02 adds (docs/rules/diy.md 「칼레이도」); both skills, the talent and PRP-X in both forms.
//
// Built before the update's tables (tools/build-data.mjs PRE_TABLE_PIECES): its forms are the tier-1 piece statuses — normal = E1 Lv55,
// skills at rank 4, no module; elite = E2 Lv50, rank 7, PRP-X stage 1. Which skill the piece fields comes with the tables: both are written.
// Sources: the operator tables; the CN charpack char_4169_caledo (Modes/Default, Modes/S2, Talents/1), skill prefabs skchr_caledo_1 / _2,
// the season's buff_template_data caledo_s_1[damage], caledo_s_2[damage] / [damage_convert], caledo_t_1. Every prefab and template class
// is one the EN client has too, read there with the CN field values.
// - T1 工匠的素养 (caledo_t_1): while she is in an element burst (IsTargetInEPBreakRecovery, from ON_EP_BREAK_START to ON_EP_BREAK_FINISH)
//   HP_RECOVERY_PER_SEC_BY_MAX_HP_RATIO + hp_ratio_2 in a 狂躁 burst, else + hp_ratio_1. `max_hp` (0 at stage 1) as max HP +%.
//   Two bursts at once (S2 converting a burn / erosion burst's hit into 狂躁 that bursts inside it, damage.js header): the
//   client's break element is the last to burst and its end comes once, so the last `elementBurst` picks the rate — a
//   狂躁 burst inside another gives hp_ratio_2, as the talent's 备注 says; the template checks nothing periodically.
// - S1 无公差切割 (ReplacementSkillFixed, 受击回复 SP, `_recoverSpIfTargetDead`): the next attack strikes every enemy she blocks
//   (`_limitedMaxTargetNumToBlockedCnt`) at atk_scale, and caledo_s_1[damage] gives each enemy struck 狂躁损伤 of ATK × ep_damage_ratio.
// - S2 "多面镜" (mode S2): ATK +atk, max HP +max_hp; she attacks every enemy she blocks and each hit adds ATK × attack@ep_damage_ratio of
//   狂躁损伤 (caledo_s_2[damage]); each physical or arts hit she takes (caledo_s_2[damage_convert], ON_TAKE_DAMAGE on the calculated value)
//   first gives her 狂躁损伤 of that value × ep_damage_ratio (ApplyElementDamageBasedOnDamageValue, before the cut), then is cut by
//   damage_resistance (DamageScale, one-minus). caledo_s_2[self_ep] is applied by no prefab or template: left out.
// - PRP-X (elite, trait bb ep_damage_scale): × ep_damage_scale on the 元素损伤 she deals while she blocks — 余's AFT rule (chess_char_6_03-yu.js).
// [ASSUMED·CN: ApplyElementDamage `_epDamageScale` is a CN-only field name (EN has `_fixedEpDamageScale` / `_baseOnHostAtk`); read as
//  her ATK × that key, as the skill texts word it]

import { hasHp, burstElementOf } from '../../../damage.js';
import { num, talentBb, traitBb, skillRec, up, statBuff } from '../shared/tier1.js';
import { onElementHit } from '../shared/tier6.js';
/** @import { KitFns, KitChess } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

const S1 = 'skchr_caledo_1';
const S2 = 'skchr_caledo_2';
const T1 = 'caledo_t_1';
/** @param {KitChess} chess @param {string} id */
const bbOf = (chess, id) => skillRec(chess, id)?.bb ?? {};

/**
 * 狂躁损伤 of `unit`'s ATK × `scale` on `target` (ApplyElementDamage `_epDamageScale`): nothing on a target at 0 HP.
 * @param {Battle} battle @param {Unit} unit @param {Unit} target @param {number} scale @param {string} moment
 */
function rampageOn(battle, unit, target, scale, moment) {
  if (scale > 0 && hasHp(target)) battle.dealDamage(unit, target, { type: 'element', element: 'rampage', amount: unit.s.atk * scale, tags: ['skill', 'caledo'], moment });
}

/** @type {KitFns} */
export default {
  char_4169_caledo: (_bb, chess) => {
    const t0 = talentBb(chess, 0), tb = traitBb(chess), b1 = bbOf(chess, S1), b2 = bbOf(chess, S2);
    const ep1 = num(b1.ep_damage_ratio), ep2 = num(b2['attack@ep_damage_ratio']), convert = num(b2.ep_damage_ratio), cut = num(b2.damage_resistance);
    const regen = num(t0.hp_ratio_1), regenRampage = num(t0.hp_ratio_2);
    return {
      skills: {
        [S1]: {
          kind: 'instant',
          attack: { atkScale: num(b1.atk_scale, 1), hitAllBlocked: true, onEachHit({ battle, unit, target }) { rampageOn(battle, unit, target, ep1, 'caledo_s_1[damage]'); } },
        },
        [S2]: {
          kind: 'duration', mods: { atkPct: num(b2.atk), hpPct: num(b2.max_hp) },
          attack: { hitAllBlocked: true, onEachHit({ battle, unit, target }) { rampageOn(battle, unit, target, ep2, 'caledo_s_2[damage]'); } },
        },
      },
      talents: [{ install(battle, unit) {
        statBuff(battle, unit, 'talent:caledo:max_hp', { hpPct: num(t0.max_hp) });
        if (!(regen > 0) && !(regenRampage > 0)) return;
        // ON_EP_BREAK_START: the burst's element picks the rate; ON_EP_BREAK_FINISH: off
        const set = (/** @type {string | null} */ el) => {
          battle.removeBuff(unit, T1);
          const r = el ? (el === 'rampage' ? regenRampage : regen) : 0;
          if (r > 0 && up(unit)) battle.addBuff(unit, { key: T1, mods: { hpRegenRatio: r }, visible: true, tags: ['talent'] });
        };
        battle.on('elementBurst', (c) => { if (c.target === unit) set(c.element); }, { owner: unit });
        battle.on('elementBurstEnd', (c) => { if (c.target === unit) set(null); }, { owner: unit });
        // ON_BUFF_ENABLE: a burst already running when she is (re)fielded
        battle.on('deploy', (c) => { if (c.unit === unit) set(burstElementOf(unit)); }, { owner: unit });
      } }],
      install(battle, unit) {
        const epScale = num(tb.ep_damage_scale, 1);
        if (epScale > 1) onElementHit(battle, unit, (ctx) => (ctx.source === unit && up(unit) && unit.blocking.length ? epScale : 1));
        if (!(convert > 0) && !(cut > 0)) return;
        battle.on('takeDamage', (c) => {
          const sk = unit.skill;
          if (c.target !== unit || !sk || sk.id !== S2 || !sk.active || (c.dmg.type !== 'phys' && c.dmg.type !== 'arts')) return;
          if (convert > 0) battle.dealDamage(unit, unit, { type: 'element', element: 'rampage', amount: c.amount * convert, tags: ['skill', 'caledo'], moment: 'caledo_s_2[damage_convert]' });
          if (cut > 0) c.amount *= 1 - cut;
        }, { owner: unit });
      },
    };
  },
};
