// server/sim/content/kits/ops/op-reckpr.js — 录武官 (char_4196_reckpr) kit, tier 5; her one kit, also for
// 盟约's hidden tier-4 chess_char_4_15 (one kit per operator, keyed by charId).
// Conventions of the tier-5 kits: ../shared/tier5.js; kit contract and rules: ../README.md.

import { isHpLoss } from '../../../damage.js';
import {
  num, on, inRange, talent, traitBb, mods, isOp, lazySkills, instantKind, lowHpHealUp,
} from '../shared/tier5.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { HitEv, DamagedEv } from '../../support/index.js' */

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 录武官 — S2 一点关窍 (25 s): ATK +; healed allies get a 10 s buff healing 80/120 HP on every hit taken.
  // T1 学成于聚: an op in range starting a skill → +1 SP and ASPD +16 for 8 s. Module (elite): heals below 50 % ×1.15.
  // S1 触类旁通 (2/3 charges): the next heal restores heal_scale × ATK and heals max_target allies.
  char_4196_reckpr: (bb, chess, def) => {
    const t0 = talent(chess, 0), tb = traitBb(chess);
    const dur = num(bb['attack@buff_duration'], 10), value = num(bb['attack@fixed_heal_value']);
    return {
      skills: lazySkills({
        skchr_reckpr_1: () => ({ kind: instantKind(chess, def), heal: true, attack: { healScale: num(bb.heal_scale, 1), maxTargets: Math.max(1, num(bb.max_target, 2)) } }),
        skchr_reckpr_2: () => ({
          kind: 'duration', heal: true,
          mods: mods({ atkPct: num(bb.atk) }),
          onHit({ battle, unit, target }) {
            // reckpr_02[heal_listener]: IsHeal and nothing else — every unit her heal reaches, summons too (the
            // description's "干员" is not a filter of the template)
            if (!target || !target.alive || !(value > 0)) return;
            battle.addBuff(target, { key: 'reckpr:guard', duration: dur, visible: true, source: unit, data: { value } });
          },
        }),
      }),
      talents: [{ install(battle, unit) { // 学成于聚
        battle.on('skillCast', (c) => {   // reckpr_t_1[listener] ON_SKILL_START
          const a = c.unit;
          if (a === unit || !isOp(a) || !on(unit) || !inRange(unit, a)) return;
          if (num(t0.prob, 1) < 1 && !battle.rng.chance(num(t0.prob, 1))) return;
          // (the template's ModifySp is forced unless her second skill is the equipped one — CheckSkillIndex 1)
          unit.skill?.gainSp(num(t0.sp), 'talent', false, { ignoreLock: unit.skill.id !== 'skchr_reckpr_2' });
          if (num(t0.attack_speed)) battle.addBuff(unit, { key: 'reckpr:learn', duration: num(t0.duration, 8), mods: { aspd: num(t0.attack_speed) } });
        }, { owner: unit });
      } }],
      install(battle, unit) {
        // reckpr_02[listener] ON_TAKE_DAMAGE → FixedValueHeal, no damage filter: every damage instance that reaches her
        // guarded ally heals, also one its shield took whole (`damaged` with 0) and one cancelled on it — dodged,
        // 无敌 (`voidHit`; the client runs ON_TAKE_DAMAGE for a cancelled hit too, diy.md 리 S2). Not 元素损伤 nor a
        // 流失: neither runs ON_TAKE_DAMAGE.
        /** @param {DamagedEv | HitEv} c */
        const struck = (c) => {
          const a = c.target;
          if (a.side !== 'ally' || !a.alive || a.hp <= 0 || ('type' in c && c.type === 'element') || isHpLoss(c.dmg)) return;
          const b = /** @type {BuffRec | null} */ (a.findBuff('reckpr:guard'));
          if (b && b.source === unit) battle.heal(unit, a, num(b.data.value));
        };
        battle.on('damaged', struck, { owner: unit });
        battle.on('voidHit', struck, { owner: unit });
        lowHpHealUp(battle, unit, tb);   // PHY-X: reckpr_e_002_tr filters LT (strictly below)
      },
    };
  },
};
