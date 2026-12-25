// server/sim/content/kits/ops/op-ayer.js — 断崖 (char_294_ayer) kit, tier 3.
// Conventions of the tier-3 kits: ../shared/tier3.js; kit contract and rules: ../README.md.

import {
  num, defOf, talentBb, traitBb, altSkills, instantKindOf, alive, gridKeys, fx, copyGrid, NINE, aura,
} from '../shared/tier3.js';
import { onCalcAddition } from '../shared/tier1.js';
/** @import { KitFns, KitSpec, KitSkill } from '../shared/tier1.js' */

/** @type {KitFns} */
export default {
  // ---- 3_02 断崖 · 领主 — S2 浮游刃启动: arts, wider range, each attack hits every enemy blocked by her or an ally around her
  char_294_ayer: (bb, chess, def) => {
    const d = defOf(chess, def);
    const t0 = talentBb(d, 0);
    const tb = traitBb(d);
    const tGrid = copyGrid(d.talents?.[0]?.rangeGrid) ?? NINE;
    const extra = num(bb.atk_scale, 1);
    const moduleArts = num(tb.atk_scale_m, 0);
    const skillGrid = copyGrid(d.skill?.rangeGrid);
    /** @type {KitSpec & { skills: Record<string, KitSkill> }} */
    const kit = {
      skills: {
        skchr_ayer_2: {
          kind: 'duration',
          // (the S2 mode's RangedAttack has no UpdateAtkScaleByTraitData: attack@atk_scale alone, at any range)
          attack: { dmgType: 'arts', atkScale: num(bb['attack@atk_scale'], 1), dmgMul: () => 1 },
          onAttack({ battle, unit }) {
            // the ability HitBlockee: what the allies on range x-4 block (AllyBlockedAdvancedSelector) — x-4 holds her own tile
            // and the selector leaves nobody out, so the enemies she blocks herself too
            const seen = new Set();
            for (const a of battle.allyUnits) {
              if (!alive(a) || a.kind === 'device' || !a.blocking.length) continue;
              if (Math.abs(a.tileR - unit.tileR) > 1 || Math.abs(a.tileC - unit.tileC) > 1) continue;
              for (const e of a.blocking) {
                if (!e.alive || seen.has(e)) continue;
                seen.add(e);
                unit.mem.ayerMod = 0;   // (ayer_e_002_tr leaves out what comes from HitBlockee)
                battle.dealDamage(unit, e, { amount: unit.s.atk * extra, type: 'arts', isSkill: true, tags: ['skill', 'melee', 'ayerBlade'] });
                unit.mem.ayerMod = 1;
                fx(battle, 'strike', e, { src: unit.id, skill: 'ayer_2' });
              }
            }
          },
        },
        // S1 多导向散射弹丸: next attack hits up to max_target enemies in range for atk_scale arts + 停顿
        ...altSkills(chess, d, bb, {
          skchr_ayer_1: (s) => {
            const slug = num(s.bb.sluggish, 0), scale = num(s.bb.atk_scale, 1);
            return {
              kind: instantKindOf(s),
              targeting: { maxTargets: Math.max(1, Math.floor(num(s.bb.max_target, 1))) },
              attack: {
                dmgType: 'arts', atkScale: scale, dmgMul: () => 1,   // (its RangedAttack has no UpdateAtkScaleByTraitData)
                beforeEachHit({ battle, unit, target }) {   // (停顿: `_activeBuffs`, before the damage)
                  if (slug > 0 && target?.alive && target.side === 'enemy') battle.applyStatus(target, 'sluggish', { duration: slug, source: unit });
                  unit.mem.ayerMod = scale;
                },
                onEachHit({ unit }) { unit.mem.ayerMod = 1; },
              },
            };
          },
        }),
      },
      talents: [{ install(battle, unit) {
        aura(battle, unit, { key: 'talent:ayer_aspd', side: 'ally', tiles: () => gridKeys(tGrid, unit), filter: (a) => a.kind === 'op', mods: { aspd: num(t0.attack_speed) } });
      } }],
    };
    if (skillGrid) kit.skills.skchr_ayer_2.targeting = { rangeGrid: skillGrid };
    // 精锐 module LOR-X (ayer_e_002_tr): `ayerMod` = its factor for the ability the damage comes from, what bonds and items add to
    // that hit included — S1's atk_scale on S1's own attack (CheckCharacterNextAttackOrCombatSkill: the ability in the context
    // is the skill's), none on HitBlockee's
    kit.install = (battle, unit) => {
      unit.mem.ayerMod = 1;
      onCalcAddition(battle, unit, moduleArts, { mulOf: () => unit.mem.ayerMod });
    };
    return kit;
  },
};
