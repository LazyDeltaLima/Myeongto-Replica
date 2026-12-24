// server/sim/content/kits/ops/op-udflow.js — 深巡 (char_4137_udflow) kit, tier 1.
// Conventions of the tier-1 kits: ../shared/tier1.js; kit contract and rules: ../README.md.

import { num, talentBb, moduleOn, installReveal, skillBbOf, onDamagedOrVoid } from '../shared/tier1.js';
/** @import { KitFns } from '../shared/tier1.js' */

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 1_04 深巡 行动能力剥夺: longer line range (skill grid), ATK +atk, ASPD +attack_speed, fin darts pierce
  // attack@max_target enemies on the line and cause attack@sluggish s of 停顿.
  // 技能策略: the official 下半 class row, TAKE_DAMAGE for every MANUAL 重装 skill (data, nothing set here): she casts on a
  // hit from any side, or once her attack has a target — an enemy in her 2-2 or one she blocks (client
  // AutoChessBattleTrigger sends TAKE_DAMAGE down SEARCH's branch). The DEFAULT-on-the-3-2 deviation of PR #12 /
  // DESIGN §21.29 is gone (maintainer decision 2026-10-28): it missed hits and enemies blocked from behind.
  // 细胞活性抑制剂: attacks inflict `damage` arts per `interval` s for `duration` s (damage_seamonster vs 【海怪】).
  // Elite module (SPT-X): stealth of enemies inside the range is cancelled.
  // Alternate S1 侵袭破坏应对 (重装 ⇒ TAKE_DAMAGE trigger from data): ATK +atk, DEF +def.
  char_4137_udflow: (bb, chess, def) => {
    const t = talentBb(chess, 0);
    const s1 = skillBbOf(chess, 'skchr_udflow_1');
    return {
      skills: {
        skchr_udflow_2: {
          kind: 'duration', mods: { atkPct: num(bb.atk), aspd: num(bb.attack_speed) },
          targeting: { rangeGrid: def?.skill?.rangeGrid ?? null, maxTargets: num(bb['attack@max_target'], 1) },
          attack: { onHitStatus: { key: 'sluggish', duration: num(bb['attack@sluggish'], 1) } },
        },
        skchr_udflow_1: { kind: 'duration', mods: { atkPct: num(s1.atk), defPct: num(s1.def) } },
      },
      talents: [{ install(battle, unit) {
        const dur = num(t.duration), iv = num(t.interval, 1);
        if (!(dur > 0) || !(num(t.damage) > 0)) return;
        // udflow_t_1 is the attack's `_additiveActiveBuffs`: put on before the damage, so a dodged or cancelled hit carries it
        onDamagedOrVoid(battle, unit, (ctx) => {
          if (ctx.source !== unit || !ctx.dmg?.isAttack || ctx.target.side !== 'enemy' || !ctx.target.alive) return;
          const sea = (ctx.target.def?.tags || []).includes('seamonster');
          const amount = sea ? num(t.damage_seamonster, num(t.damage) * 2) : num(t.damage);
          // (visible: udflow_t_1's overrideEffectKey udflow_debuff_01 on the enemy — render/fxstatus.js KEY_FX)
          battle.addBuff(ctx.target, {
            key: `udflow:dot:${unit.id}`, duration: dur, interval: iv, refresh: 'extend', source: unit, visible: true,
            onTick: ({ battle: b, unit: e }) => b.dealDamage(unit, e, { amount, type: 'arts', canDodge: false, noCalc: true, tags: ['dot'] }),   // (FixedValueDamage)
          });
        });
      } }],
      install(battle, unit) { if (moduleOn(chess)) installReveal(battle, unit); },
    };
  },
};
