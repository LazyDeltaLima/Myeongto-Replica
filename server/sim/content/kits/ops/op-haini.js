// server/sim/content/kits/ops/op-haini.js — 海霓 (char_4079_haini) kit, tier 3.
// Conventions of the tier-3 kits: ../shared/tier3.js; kit contract and rules: ../README.md.

import { WEAK } from '../../../buffs.js';
import { num, defOf, talentBb, altSkills, instantKindOf, alive, onTiles, aura } from '../shared/tier3.js';
/** @import { KitFns, KitSpec, KitSkill } from '../shared/tier1.js' */
/** @import { Unit } from '../../../units.js' */

/** Non-elite, non-leader enemy (海霓 "非精英和领袖敌人"). */
const isNormalEnemy = (/** @type {Unit} */ e) => !e.isBoss && String(e.def?.rank ?? 'NORMAL').toUpperCase() === 'NORMAL';

/** @type {KitFns} */
export default {
  // ---- 3_09 海霓 · 削弱者 — S2 阻滞性显色剂: ATK +, 2 targets, slows non-elite enemies in range, their deaths raise the
  //      talent up to max_talent_up; 测绘器材的奇用: non-elite enemies in range are fragile
  char_4079_haini: (bb, chess, def) => {
    const d = defOf(chess, def);
    const t0 = talentBb(d, 0);
    const slow = num(bb['attack@move_speed'], 0);
    const up = num(bb['attack@talent_up'], 0), upMax = num(bb['attack@max_talent_up'], 1);
    const mt = Math.floor(num(bb['attack@max_target'], 1));
    /** @type {KitSpec & { skills: Record<string, KitSkill> }} */
    const kit = {
      skills: {
        skchr_haini_2: {
          kind: 'duration',
          mods: { atkPct: num(bb.atk) },
          onStart({ battle, unit }) {
            unit.mem.hainiMul = 1;
            unit.mem.hainiStage = 0;
            if (!unit.mem.hainiSlow) {
              unit.mem.hainiSlow = aura(battle, unit, { key: 'skill:haini_slow', side: 'enemy', interval: 0, tiles: () => unit.rangeKeySet, filter: isNormalEnemy, mods: { moveMul: Math.max(0, 1 + slow) } });
            }
            unit.mem.hainiSlow();
          },
          onTick({ unit }) { unit.mem.hainiSlow?.(); },
          onEnd({ unit }) { unit.mem.hainiSlow?.clear(); unit.mem.hainiMul = 1; },
        },
        // S1 迷惑性洋流图: next attack ×atk_scale on max_target enemies at once
        ...altSkills(chess, d, bb, {
          skchr_haini_1: (s) => ({
            kind: instantKindOf(s),
            targeting: { maxTargets: Math.max(1, Math.floor(num(s.bb.max_target, 1))) },
            attack: { atkScale: num(s.bb.atk_scale, 1) },
          }),
        }),
      },
      talents: [{ install(battle, unit) {
        unit.mem.hainiMul = 1;
        aura(battle, unit, {
          key: 'talent:haini_fragile', group: WEAK, side: 'enemy', tiles: () => unit.rangeKeySet, filter: isNormalEnemy,
          mods: () => ({ dmgTakenMul: 1 + (num(t0.damage_scale, 1) - 1) * (unit.mem.hainiMul ?? 1) }),
        });
        battle.on('kill', (ctx) => {
          const v = ctx.victim;
          if (!unit.skill?.active || !alive(unit) || v.side !== 'enemy' || !isNormalEnemy(v)) return;
          if (!unit.rangeKeySet || !onTiles(v, unit.rangeKeySet)) return;
          const was = unit.mem.hainiMul ?? 1;
          unit.mem.hainiMul = Math.min(upMax, was + up);
          // haini_s_2[modify_talent] on each raise: at max_talent_up it finishes [not_full_effect] and creates [full_effect] +
          // [full_effect2], below it [not_full_effect] once — the moments on the killing blow (render/fx/kitofficial.js 'hit')
          if (!(unit.mem.hainiMul > was)) return;
          const full = unit.mem.hainiMul >= upMax - 1e-9;
          if (full ? unit.mem.hainiStage === 2 : unit.mem.hainiStage) return;
          unit.mem.hainiStage = full ? 2 : 1;
          battle.hitFx(v, full ? 'haini:full' : 'haini:up', unit);
        }, { owner: unit });
      } }],
    };
    if (mt > 1) kit.skills.skchr_haini_2.targeting = { maxTargets: mt };
    return kit;
  },
};
