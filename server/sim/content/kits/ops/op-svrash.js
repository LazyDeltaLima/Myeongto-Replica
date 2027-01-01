// server/sim/content/kits/ops/op-svrash.js — 银灰 (char_172_svrash) kit, tier 4.
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import {
  AURA, num, tbb, grid, enemiesOnRange, whileDeployed, reveal, alt, instantKind, withDefaults,
} from '../shared/tier4.js';
import { onCalcAddition } from '../shared/tier1.js';
import { deckBuff } from '../shared/tier3.js';
/** @import { KitFns } from '../shared/tier1.js' */

export default withDefaults({
  // ===== 银灰 (lord) S3 真银斩 — DEF −70 %, ATK +125 %, wider range, ≤ 4 targets at melee scale; 领袖 / 鹰眼视觉; module
  //       S1 强力击·γ型 (attack SP: next attack 205 %/225 %); S2 雪境生存法则 (a toggle, kind 'switch': once switched on it stays
  //       on for the deployment, docs/rules/sim.md 「토글 스킬」; smaller range, DEF up, 3.5 %/4 % max HP regen per s)
  char_172_svrash: (bb, chess, def) => {
    const t0 = tbb(def, 0);
    const tb = def.traitBb || {};
    const g = grid(def.skill?.rangeGrid);
    const s1Scale = num(bb.atk_scale, 2.05);
    return {
      skills: {
        ...alt(def, {
          skchr_svrash_1: () => ({
            kind: instantKind(def),
            // its RangedAttack has no UpdateAtkScaleByTraitData: atk_scale alone, at any range
            attack: { atkScale: s1Scale, dmgMul: () => 1, beforeEachHit({ unit }) { unit.mem.svrashS1 = true; }, onEachHit({ unit }) { unit.mem.svrashS1 = false; } },
          }),
          skchr_svrash_2: () => ({
            // (kind 'switch': data `cast.toggle`)
            mods: { defPct: num(bb.def), hpRegenRatio: num(bb.hp_recovery_per_sec_by_max_hp_ratio) },
            targeting: g ? { rangeGrid: g } : undefined,
            onStart({ battle, unit }) { battle.fx('snow', { x: unit.x, y: unit.y, id: unit.id }); },
          }),
        }),
        skchr_svrash_3: {
          kind: 'duration',
          mods: { defPct: num(bb.def), atkPct: num(bb.atk) },
          targeting: { ...(g ? { rangeGrid: g } : {}), maxTargets: Math.max(1, Math.floor(num(bb['attack@max_target'], 4))) },
          attack: { projectile: 'none', dmgMul: () => 1 },       // 视为近距离攻击: no ranged ×0.8
          onStart({ battle, unit }) { battle.fx('truesilver', { x: unit.x, y: unit.y, id: unit.id }); },
          onAttack({ battle, unit }) { battle.fx('slash', { x: unit.x, y: unit.y, id: unit.id }); },
        },
      },
      talents: [
        { install(battle, unit) { // 领袖: ATK +10 %; every operator of any player redeploys 10 % faster (svrash_t_1[deck])
          battle.addBuff(unit, { key: 'svrash:t1', mods: { atkPct: num(t0.atk, 0.1) }, persist: true, allowDead: true });
          deckBuff(battle, unit, { key: 'svrash:leader', mods: { redeployMul: Math.max(0, 1 + num(t0.respawn_time, -0.1)) }, takes: () => true });
        } },
        { install(battle, unit) { whileDeployed(battle, unit, AURA, () => reveal(battle, enemiesOnRange(battle, unit))); } }, // 鹰眼视觉
      ],
      install(battle, unit) {
        // module (elite; svrash_e_002_tr): ×S1's atk_scale while the damage comes from S1's own attack
        // (CheckCharacterNextAttackOrCombatSkill: the ability in the context is the skill's), what bonds and items add to that hit
        // included. Its ×atk_scale on 精英 / 领袖 reads svrash_e_002_t[atk], a buff of the module's stage 2: his pieces are stage 1
        unit.mem.svrashS1 = false;
        onCalcAddition(battle, unit, num(tb.atk_scale_m), { mulOf: () => (unit.mem.svrashS1 ? s1Scale : 1) });
      },
    };
  },
});
