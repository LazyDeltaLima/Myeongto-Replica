// server/sim/content/kits/ops/op-skadi.js — 斯卡蒂 (char_263_skadi) kit, tier 3.
// Conventions of the tier-3 kits: ../shared/tier3.js; kit contract and rules: ../README.md.

import { num, defOf, talentBb, traitBb, altSkills, statSkill, fx } from '../shared/tier3.js';
import { FATAL_PRIO } from '../../../constants.js';
import { hasPower } from '../shared/powers.js';
/** @import { KitFns, KitSpec } from '../shared/tier1.js' */


/** @type {KitFns} */
export default {
  // ---- 3_05 斯卡蒂 · 无畏者 — S3 涌潮悲歌: ATK/DEF/HP +; 深海掠食者 (Abyssal Hunters ATK); 迅捷出击 (redeploy −10 s)
  //      精锐 module DRE-Y: once per deployment, a lethal hit instead restores full HP with max HP −60 % and ASPD +30
  //      S1 迅捷打击·γ型: ATK/ASPD +; S2 跃浪击 (passive): ATK + for `duration` s after every deployment;
  //      精锐 module DRE-X: ×atk_scale on blocked enemies
  char_263_skadi: (bb, chess, def) => {
    const d = defOf(chess, def);
    const t0 = talentBb(d, 0), t1 = talentBb(d, 1);
    const tb = traitBb(d);
    /** @type {KitSpec} */
    const kit = {
      skills: {
        skchr_skadi_3: { kind: 'duration', mods: { atkPct: num(bb.atk), defPct: num(bb.def), hpPct: num(bb.max_hp) } },
        ...altSkills(chess, d, bb, {
          'skcom_quickattack[3]': statSkill,
          skchr_skadi_2: (s) => ({
            kind: 'duration', activateOnDeploy: true, duration: num(s.bb.duration, 20), spCost: 0, spType: 'none', trigger: 'NEVER',
            mods: { atkPct: num(s.bb.atk) },
          }),
        }),
      },
      talents: [
        { install(battle, unit) { // "编入队伍时": every Abyssal Hunter of this player, for the whole battle
          for (const a of battle.allyUnits) {
            if (a.kind === 'op' && a.ownerId === unit.ownerId && hasPower(a, 'abyssal')) {
              battle.addBuff(a, { key: 'talent:skadi_predator', mods: { atkPct: num(t0.atk) }, persist: true, allowDead: true, source: unit });
            }
          }
        } },
        { install(battle, unit) {
          if (unit.mem.skadiSwift) return; // base stats are per unit; never apply twice
          unit.mem.skadiSwift = true;
          unit.base.respawnTime = Math.max(0, unit.base.respawnTime + num(t1.respawn_time));
        } },
      ],
    };
    if (tb.value != null || tb.hp_ratio != null) {
      kit.install = (battle, unit) => {
        battle.on('deploy', (ctx) => { if (ctx.unit === unit) unit.mem.tideUsed = false; }, { owner: unit });
        battle.on('fatal', (ctx) => {
          if (ctx.unit !== unit || ctx.prevented || unit.mem.tideUsed) return;
          unit.mem.tideUsed = true;
          ctx.prevented = true;
          const hpMul = tb.value != null ? 1 - num(tb.value) : num(tb.max_hp, 0.4);
          battle.addBuff(unit, { key: 'trait:skadi_tide', mods: { hpMul: Math.max(0.05, hpMul), aspd: num(tb.attack_speed) }, visible: true });
          unit.hp = Math.max(1, unit.s.maxHp * num(tb.hp_ratio, 1));
          fx(battle, 'revive', unit, { module: true });
        }, { owner: unit, priority: FATAL_PRIO.lowest });
      };
    }
    // DRE-X "攻击被阻挡的敌人时攻击力提升至115%" (blocked by anyone)
    if (num(tb.atk_scale) > 0) kit.trait = { calcMul: (battle, unit, target) => (target && target.blockedBy ? num(tb.atk_scale, 1) : 1) };
    return kit;
  },
};
