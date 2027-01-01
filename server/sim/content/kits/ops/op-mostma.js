// server/sim/content/kits/ops/op-mostma.js — 莫斯提马 (char_213_mostma) kit, tier 4.
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import {
  AURA, num, tbb, grid, enemiesOnRange, targetsInRange, whileDeployed, pulse, skillActive, isSel, alt, applyModuleRange,
  channel, withDefaults,
} from '../shared/tier4.js';
import { spAura } from '../shared/tier3.js';
import { PROF_BITS } from '../../../targeting.js';
import { autoPriority } from '../../../buffs.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

/** S2's stun, s, put on by each pulse (its `_activeBuffs` mostma_s_1: `lifeTime`; no blackboard key matches its `durationKey`). */
const S2_STUN = 1;
/**
 * Knock-back of 力度 `force` away from `from` (a radial push, Battle.push: the official 力度 − 重量 speed — PRTS 推与拉;
 * user playtest #6 item 14).
 * @param {Battle} battle @param {Unit} e @param {{ x: number, y: number }} from @param {unknown} force
 */
function shove(battle, e, from, force) {
  if (e && e.alive) battle.push(e, num(force, 0), { from });
}

export default withDefaults({
  // ===== 莫斯提马 (splashcaster) S3 序时之匙 — ripple hits all in range, +ATK, talent 2 ×3, small knock-back
  //       S1 攻击力强化·γ型; S2 荒时之锁 (each second every selectable enemy in range: stunned 1 s, then 100 %/120 % ATK
  //       arts); module SPC-X (资深万国信使定制斗篷): 攻击范围扩大
  char_213_mostma: (bb, chess, def) => {
    const t0 = tbb(def, 0), t1 = tbb(def, 1);
    const g = grid(def.skill?.rangeGrid);
    const force = num(bb['attack@force'], num(bb.force, 0));
    const S3 = isSel(def, 'skchr_mostma_3');
    return {
      skills: {
        ...alt(def, {
          'skcom_atk_up[3]': () => ({ kind: 'duration', mods: { atkPct: num(bb.atk) } }),
          // The official ability is a ChannelingMeleeAttack: she stays in its Skill state (no normal attack), the first pulse at
          // the OnAttack frame of the clip its ThreePartChannelingAnimation plays (Skill_Begin 0.567 s), then one per second. Each
          // pulse picks its targets anew (`_selectTargetTiming` 1, a selector: no 隐匿 enemy); its stun comes before its damage
          skchr_mostma_2: () => ({
            kind: 'duration',
            attack: { noAttack: true },
            onStart({ battle, unit, skill }) {
              channel.start(unit, skill, () => {
                for (const e of targetsInRange(battle, unit)) {
                  if (!e.alive) continue;
                  battle.applyStatus(e, 'stun', { duration: S2_STUN, source: unit, fxTag: 'mostma_s_1' });
                  battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale, 1), type: 'arts', isSkill: true, tags: ['skill', 'timeLock'] });
                }
              });
              battle.fx('zone', { x: unit.x, y: unit.y, id: unit.id, duration: skill.duration });
            },
            onTick(ctx) { channel.tick(ctx); },
            onEnd({ unit }) { channel.end(unit); },
          }),
        }),
        skchr_mostma_3: {
          kind: 'duration',
          mods: { atkPct: num(bb.atk) },
          targeting: { ...(g ? { rangeGrid: g } : {}), allInRange: true },
          attack: { projectile: 'none', splashRadius: 0, onHit({ battle, unit, target }) { if (target && target.alive) shove(battle, target, unit, force); } },
          onAttack({ battle, unit }) { battle.fx('ripple', { x: unit.x, y: unit.y, id: unit.id }); },
        },
      },
      install(battle, unit) { applyModuleRange(battle, unit, def); }, // module SPC-X: 攻击范围扩大 (module range grid)
      talents: [
        { install(battle, unit) { spAura(battle, unit, num(t0.sp_recovery_per_sec, 0.4), PROF_BITS.CASTER); } }, // professionMask 32
        { install(battle, unit) { // 主观缓时: enemies in range −15 % move speed (×talent_scale during S3)
          // (mostma_t_2: an AuraAbility with `ignoreTargetFree`, so 隐匿 enemies too; no `independentCharacterSource`: of several
          // 莫斯提马 the strongest one counts)
          whileDeployed(battle, unit, AURA, () => {
            const v = num(t1.move_speed, -0.15) * (S3 && skillActive(unit) ? num(bb.talent_scale, 3) : 1);
            for (const e of enemiesOnRange(battle, unit)) pulse(battle, e, `mostma:slow:${unit.id}`, { moveMul: Math.max(0, 1 + v) }, { status: 'slow', visible: true, source: unit, group: 'mostma:slow', groupPrio: autoPriority(v) });
          });
        } },
      ],
    };
  },
});
