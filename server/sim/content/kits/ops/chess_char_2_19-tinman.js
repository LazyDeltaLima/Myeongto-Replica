// server/sim/content/kits/ops/chess_char_2_19-tinman.js — 锡人 (char_4151_tinman) kit, tier 2; her one kit, also for 盟约's
// hidden tier-1 chess_char_1_16 and 规程's chess (content/kits/index.js kitKeyOfChar).
// Conventions of the tier-2 kits: ../shared/tier2.js; kit contract and rules: ../README.md.

import { num, talentBb, moduleBb, enemiesInGrid, once, spTimeBonus, makeZone, instantKind } from '../shared/tier1.js';
/** @import { KitFns, KitFn } from '../shared/tier1.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */

/**
 * 锡人 “大拉里” (chess_char_2_19, also 盟约's hidden tier-1 chess_char_1_16): throw an alchemy unit at the current
 * target — for projectile_delay_time s, ground enemies within projectile_range tiles take atk_scale × ATK arts per second,
 * allies there recover hp_recovery_per_sec_ratio × ATK per second. Elite: 凋敝魂灵 (skill@damage_scale: damage-over-
 * time taken by ground enemies inside a unit ×1.2) and the module's +sp_recovery_per_sec SP while a unit exists.
 * PRTS 锡人 技能2 备注: the unit caches her ATK at the cast, several can exist and their effects add up, and "生命恢复的
 * 提供方式为增加目标的“生命回复速度”属性，不受治疗加成和禁疗影响" — an hpRegen buff per unit on the allies inside it
 * (no heal: 无法被友方治疗 / 禁疗 units get it too), set at each pulse until the next. The unit's damage is 无来源 and
 * dodgeable: the official tinman_s_1 / tinman_s_2 deal it with NoSourceDamage MAGICAL, which cancels nothing on dodge
 * (`_ignoreCancelReasonMask` NONE) — her damage-dealt multipliers do not scale it, the kill and the stats stay hers.
 * @type {KitFn}
 */
export function tinmanKit(bb, chess, def) {
  const dur = num(bb.projectile_delay_time, 10);
  const radius = num(bb.projectile_range, 1.5);
  const dmgScale = num(bb.atk_scale);
  const healRatio = num(bb.hp_recovery_per_sec_ratio);
  const wither = num(talentBb(chess, 1)['skill@damage_scale'], 1);
  const spBonus = num(moduleBb(chess).sp_recovery_per_sec);
  const witherKey = 'tinman:wither';
  return {
    skills: {
      skchr_tinman_2: {
        kind: instantKind(def),
        onStrike({ battle, unit }) {   // (HitEnemy `_selectTargetTiming` 1)
          const tgt = enemiesInGrid(battle, unit, null, { n: 1, groundOnly: true })[0] ?? enemiesInGrid(battle, unit, null, { n: 1 })[0];
          const x = tgt ? tgt.x : unit.x + unit.fwd[1], y = tgt ? tgt.y : unit.y + unit.fwd[0];
          const atk = unit.s.atk;
          unit.mem.tinZones = (unit.mem.tinZones ?? 0) + 1;
          const regenKey = `tinman:zone:${unit.id}:${unit.mem.tinZoneSeq = (unit.mem.tinZoneSeq ?? 0) + 1}`;
          makeZone(battle, unit, {
            x, y, radius, duration: dur, skill: 'tinman', onPulse(b) {
              for (const e of b.foesInRadius(x, y, radius)) {
                if (e.isFlying || e.s.flags.untargetable) continue;
                if (wither > 1) b.addBuff(e, { key: witherKey, duration: 1.05, data: { mul: wither }, source: unit });
                b.dealDamage(unit, e, { amount: atk * dmgScale, type: 'arts', isSkill: true, sourceless: true, showSource: true, tags: ['dot', 'zone'] });
              }
              // pulses every second: the buff bridges to the next pulse (two ticks over), the last one ends with the unit.
              // 'tinman:zoneAlly' (no mods, one for every zone): tinman_s_2[buff] gives an ally in it tinman_s_2[buff][ally], whose
              // overrideEffectKey tinman_skill_02_heal_01 the client draws (render/fxstatus.js KEY_FX)
              if (healRatio > 0) {
                for (const a of b.alliesInRadius(x, y, radius, null)) {
                  if (!b.allySelectable(a, unit)) continue;
                  b.addBuff(a, { key: regenKey, duration: 1 + 2 * b.dt, source: unit, mods: { hpRegen: atk * healRatio } });
                  b.addBuff(a, { key: 'tinman:zoneAlly', duration: 1 + 2 * b.dt, refresh: 'extend', visible: true });
                }
              }
            },
            onEnd() { unit.mem.tinZones = Math.max(0, (unit.mem.tinZones ?? 1) - 1); },
          });
        },
      },
    },
    talents: [{ install(battle, unit) {
      if (wither > 1) {
        // "持续伤害" = damage over time only: 'dot'-tagged ticks and the per-second ticks of an apoptosis
        // burst — never instantaneous bursts (burn/neural bursts, skill/summon bursts are also tagged 'burst')
        once(battle, witherKey, () => battle.on('hit', (ctx) => {
          if (!ctx.target || ctx.target.side !== 'enemy') return;
          const tags = ctx.dmg.tags || [];
          if (!(tags.includes('dot') || tags.includes('apoptosis'))) return;
          const w = /** @type {BuffRec | null} */ (ctx.target.findBuff(witherKey));
          if (w) ctx.dmg.amount *= w.data?.mul ?? 1;
        }));
      }
      spTimeBonus(battle, unit, spBonus, () => (unit.mem.tinZones ?? 0) > 0);
    } }],
  };
}

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 2_19 锡人 “大拉里”: see tinmanKit.
  // S1 “老科利” (alt, attack SP, needs a target): throws an alchemy unit at the target (ground first); for
  // projectile_delay_time s ground enemies within projectile_range tiles are 虚弱 (weaken −atk) and take atk_scale ×
  // ATK arts per second (ATK cached at the cast; damage over time, so the elite 凋敝魂灵 ×skill@damage_scale applies;
  // the zone counts for the module's SP bonus and outlives her).
  chess_char_2_19_a: (bb, chess, def) => {
    const k = tinmanKit(bb, chess, def);
    const dur = num(bb.projectile_delay_time, 8), radius = num(bb.projectile_range, 1), dmgScale = num(bb.atk_scale);
    const weak = Math.min(1, Math.max(0, -num(bb.atk)));
    const wither = num(talentBb(chess, 1)['skill@damage_scale'], 1);
    const STEP = 0.25; // weaken refresh cadence (damage every 1 s)
    return {
      ...k,
      skills: {
        ...(k.skills || {}),
        skchr_tinman_1: {
          kind: instantKind(def),
          onStart({ battle, unit }) {
            const tgt = enemiesInGrid(battle, unit, null, { n: 1, groundOnly: true })[0] ?? enemiesInGrid(battle, unit, null, { n: 1 })[0];
            const x = tgt ? tgt.x : unit.x + unit.fwd[1], y = tgt ? tgt.y : unit.y + unit.fwd[0];
            const atk = unit.s.atk;
            const n = Math.max(1, Math.round(dur / STEP)), per = Math.max(1, Math.round(1 / STEP));
            let i = 0;
            unit.mem.tinZones = (unit.mem.tinZones ?? 0) + 1;
            battle.fx('zone', { x, y, radius, dur, id: unit.id, skill: 'tinman1' });
            battle.every(STEP, (b, sc) => {
              const pulse = i % per === 0;
              for (const e of b.foesInRadius(x, y, radius)) {
                if (e.isFlying || e.s.flags.untargetable) continue;
                if (weak > 0) b.applyStatus(e, 'weaken', { duration: STEP + 0.05, value: weak, source: unit });
                if (wither > 1) b.addBuff(e, { key: 'tinman:wither', duration: STEP + 0.05, data: { mul: wither }, source: unit });
                if (pulse && dmgScale > 0) b.dealDamage(unit, e, { amount: atk * dmgScale, type: 'arts', isSkill: true, sourceless: true, showSource: true, tags: ['dot', 'zone'] });
              }
              if (++i >= n) { sc.cancel(); unit.mem.tinZones = Math.max(0, (unit.mem.tinZones ?? 1) - 1); }
            }, { immediate: true });
          },
        },
      },
    };
  },
};
