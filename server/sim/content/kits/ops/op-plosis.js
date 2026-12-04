// server/sim/content/kits/ops/op-plosis.js — 白面鸮 (char_128_plosis) kit, tier 4; her one kit, also for
// 盟约's hidden tier-5 chess_char_5_16 (one kit per operator, keyed by charId).
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import { num, tbb, grid, batFlat, spAura, alt, applyModuleRange, withDefaults } from '../shared/tier4.js';
import { professionTakes, PROF_OPERATORS } from '../../../targeting.js';
/** @import { KitFns } from '../shared/tier1.js' */

export default withDefaults({
  // ===== 白面鸮 (ringhealer) S2 脑啡肽 — wider range, much faster heals; talent 技力光环 (+0.3 SP/s to all allies)
  char_128_plosis: (bb, chess, def) => {
    const t0 = tbb(def, 0);
    const g = grid(def.skill?.rangeGrid);
    return {
      skills: {
        ...alt(def, { 'skcom_heal_up[3]': () => ({ kind: 'duration', heal: true, mods: { atkPct: num(bb.atk) } }) }),
        skchr_plosis_2: { kind: 'duration', heal: true, mods: { batPct: batFlat(def, bb.base_attack_time) }, targeting: g ? { rangeGrid: g } : undefined,
          onStart({ battle, unit }) { battle.fx('healField', { x: unit.x, y: unit.y, id: unit.id }); } },
      }, // S1 治疗强化·γ型
      // talent 1: a GlobalAuraAbility whose TargetValidator has professionMask 639 (공식 클라에서 확인) — operators only, no
      // summon, no device, no walking ally (targeting.js professionTakes; docs/rules/diy.md 「걷는 아군은 직업 마스크에 걸린다」)
      talents: [{ install(battle, unit) { spAura(battle, unit, num(t0.sp_recovery_per_sec, 0.3), (a) => professionTakes(PROF_OPERATORS, a)); } }],
      install(battle, unit) { applyModuleRange(battle, unit, def); }, // module RIN-X (elite default): 攻击范围扩大
    };
  },
});
