// server/sim/content/kits/ops/op-rosesa.js — 瑰盐 (char_4163_rosesa) kit, tier 4 (hidden; tier 2 in 规程).
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import { COLS } from '../../../constants.js';
import { instantKind, skillBbOf } from '../shared/tier1.js';
import { aura } from '../shared/tier3.js';
import { num, tbb, batFlat, keySet, skillActive, applyModuleRange, withDefaults, isSel } from '../shared/tier4.js';
/** @import { KitFns, DmgRec } from '../shared/tier1.js' */

const S1 = 'skchr_rosesa_1', S2 = 'skchr_rosesa_2';

/**
 * The S2 scales a damage record took, in their order: two 瑰盐's buffs on one ally both count (`disableOverride`), and each puts
 * off the part its own scale took, which the later ones have not touched yet. @type {WeakMap<DmgRec, number[]>}
 */
const putOff = new WeakMap();

export default withDefaults({
  // ===== 瑰盐 (ringhealer, hidden) S1 上佳的应急药呀 (AUTO): the next heal is heal_scale × ATK on each of her 3 targets.
  //       S2 绝妙的长效药呀 — allies in range: 20 % of phys/arts damage → 5 s HP loss
  char_4163_rosesa: (bb, chess, def) => {
    const t0 = tbb(def, 0), s2 = skillBbOf(chess, S2);
    const scale = num(s2['attack@damage_scale'], 0.8), fin = num(s2['attack@final_duration'], 5), iv = Math.max(0.1, num(s2['attack@interval'], 1));
    return {
      skills: {
        [S1]: { kind: instantKind(def), heal: true, attack: { healScale: num(skillBbOf(chess, S1).heal_scale, 1) } },
        [S2]: { kind: 'duration', heal: true, mods: { batPct: batFlat(def, s2.base_attack_time) },
          onStart({ battle, unit }) { battle.fx('saltWard', { x: unit.x, y: unit.y, id: unit.id }); } },
      },
      talents: [{ install(battle, unit) { // 最好的草药医生: own ATK −5 %, operators in range receive more healing, each 瑰盐's its own (`disableOverride`)
        battle.addBuff(unit, { key: 'rosesa:t1', mods: { atkPct: num(t0.atk, -0.05) }, persist: true, allowDead: true });
        aura(battle, unit, { key: 'rosesa:heal', independent: true, side: 'ally', tiles: () => keySet(unit), filter: (a) => a.kind === 'op', mods: { healingTakenMul: num(t0.heal_scale, 1.15) } });
      } }],
      install(battle, unit) {
        // module (elite) RIN-X: 攻击范围扩大 (module range grid)
        applyModuleRange(battle, unit, def);
        if (!isSel(def, S2)) return;
        /** This 瑰盐's place among the scales of a record she put off. @type {WeakMap<DmgRec, number>} */
        const deferred = new WeakMap();
        battle.on('hit', (c) => {
          const t = c.target;
          // "友方干员": operators only (summons/devices keep the full hit), and none she cannot select (孤立)
          if (!skillActive(unit) || !unit.alive || t.side !== 'ally' || t.kind !== 'op' || (c.dmg.type !== 'phys' && c.dmg.type !== 'arts')) return;
          if (!keySet(unit).has(t.tileR * COLS + t.tileC) || !battle.allySelectable(t, unit)) return;
          c.dmg.mul *= scale;
          const all = putOff.get(c.dmg) ?? [];
          deferred.set(c.dmg, all.length);
          all.push(scale);
          putOff.set(c.dmg, all);
        }, { owner: unit, priority: -5 });
        battle.on('damaged', (c) => {
          const dmg = /** @type {DmgRec} */ (c.dmg), at = deferred.get(dmg);
          if (at === undefined || !(c.amount > 0) || !c.target.alive) return;
          deferred.delete(dmg);
          const left = (putOff.get(dmg) ?? [scale]).slice(at).reduce((n, x) => n * x, 1);
          const total = (c.amount * (1 - scale)) / Math.max(1e-6, left);
          const per = total / Math.max(1, Math.round(fin / iv));
          const src = c.source;
          battle.addBuff(c.target, { key: 'rosesa:dot', refresh: 'independent', maxStacks: 1000, duration: fin + 1e-6, interval: iv,
            // (silent: rosesa_s_2[bleed]'s FixedValueDamage creates no effect — docs/rules/fx.md 「효과 없는 주기적 유실」)
            onTick: ({ unit: tgt }) => battle.loseHp(tgt, per, { silent: true, source: src && src.side === 'enemy' ? src : null }) });
        }, { owner: unit });
      },
    };
  },
});
