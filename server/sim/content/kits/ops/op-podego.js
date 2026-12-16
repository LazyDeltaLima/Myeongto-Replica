// server/sim/content/kits/ops/op-podego.js — 波登可 (char_258_podego) kit, tier 1.
// Conventions of the tier-1 kits: ../shared/tier1.js; kit contract and rules: ../README.md.

import {
  num, talentBb, moduleBb, up, enemiesInGrid, enemyInRange, installAura, spTimeBonus, skillBbOf,
  throwShot, landedArea, holdStatus, shotCollider,
} from '../shared/tier1.js';
import { lifeTurns } from '../../../projectiles.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { SkillRuntime } from '../../../skills.js' */
/** @import { Unit } from '../../../units.js' */

// =================================================================================================================
// tier-local constants that exist nowhere in data

/**
 * 波登可's spore cloud: projectile_chr_podego_s2, whose CircleCollider2D (the record's `radius` and `roff`, read by shotCollider:
 * 0.9 — PRTS 备注 "孢子群范围半径为0.9，可对空" — its centre [−0.03, 0.02] off the projectile's) is the cloud.
 */
const SPORE = 'projectile_chr_podego_s2';
/**
 * Turns from one hit of the cloud on an enemy to the next: its `_keepAlreadyHitTime` 1 s of battle time, which 30 of the
 * client's ticks fall just short of.
 */
const SPORE_TURNS = lifeTurns(1);

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 1_13 波登可 孢子扩散: a vial (projectile_chr_podego_s2, PARACURVE 10) flies at the target picked as the cast starts and, once
  // it reaches, is a spore cloud for projectile_delay_time s (radius 0.9, air too). MultiHitBehaviour (`_hitAfterReached`,
  // `_keepAlreadyHitTime` 1): an enemy is hit as it comes in — atk_scale × ATK arts — and again each second it stays, on
  // its own time; the hit puts 停顿 and silence on it, which it keeps until it leaves or the cloud ends. As the cloud ends it
  // hits its target once more wherever that is (`_alwaysHitTraceTargetInTheEnd`), unless it did within the last second.
  // (공식 클라에서 확인; docs/rules/sim.md 「포덴코 S2 포자」)
  // 园丁: every 【辅助】 operator on the field ATK +atk. Elite module (DEC-X): +sp_recovery_per_sec SP/s with an enemy in range.
  // Alternate S1 花香疗法: ATK +atk, normal attacks heal the most injured ally in range instead (ATK per attack). A heal
  // skill: DEFAULT fires it with an injured ally inside her initial range (research 03 §1.4) — also checked every tick,
  // since she is only "about to attack" with an enemy in range.
  char_258_podego: (bb, chess, def) => {
    const t = talentBb(chess, 0);
    const spBonus = num(moduleBb(chess).sp_recovery_per_sec);
    const dur = num(bb.projectile_delay_time, 5);
    const { radius: sporeRadius, off: sporeOff } = shotCollider(def, SPORE);
    const S1 = 'skchr_podego_1';
    return {
      skills: {
        [S1]: { kind: 'duration', heal: true, mods: { atkPct: num(skillBbOf(chess, S1).atk) }, attack: { dmgType: 'heal', heal: { mode: 'single' } } },
        skchr_podego_2: {
          kind: 'instant',
          onStart({ battle, unit, skill }) { skill.castPick = enemiesInGrid(battle, unit, null, { n: 1, own: true })[0] ?? null; },   // (`_selectTargetTiming` 0)
          onStrike({ battle, unit, skill }) {
            // (a target down by now: to where it was, `_emitToInputPosWhenTargetIsInvalid`)
            const tgt = /** @type {Unit | null} */ (skill.castPick);
            const t = tgt?.alive ? tgt : tgt ? { x: tgt.x, y: tgt.y } : { x: unit.x + unit.fwd[1], y: unit.y + unit.fwd[0] };
            const amount = unit.s.atk * num(bb.atk_scale);
            const hit = (/** @type {Unit} */ e) => battle.dealDamage(unit, e, { amount, type: 'arts', isSkill: true, canDodge: false, tags: ['dot', 'zone'] });
            const key = `spores:${unit.mem.sporeSeq = (unit.mem.sporeSeq ?? 0) + 1}`;
            throwShot(battle, unit, def?.shot?.skills?.[1], t, { dur, key, zone: { radius: sporeRadius, skill: 'spores' }, onReach(x, y) {
              /** @type {Map<Unit, number>} the turn each enemy may be hit again from, in or out of the cloud */
              const next = new Map();
              landedArea(battle, {
                dur,
                look: () => battle.foesInRadius(x + sporeOff[0], y + sporeOff[1], sporeRadius),
                enter: () => ({ held: false }),
                stay(e, st, f) {
                  const due = f >= (next.get(e) ?? 0);
                  // (one that came back within the second keeps nothing until its next hit)
                  if (due) st.held = true;
                  if (st.held) for (const s of ['sluggish', 'silence']) holdStatus(battle, e, s, unit);
                  if (due) { next.set(e, f + SPORE_TURNS); hit(e); }
                },
                leave() {},
                stop(f) { if (tgt?.alive && !tgt.hidden && f >= (next.get(tgt) ?? 0)) hit(tgt); },
              });
              return { k: 'podego:s2reach' };   // (its REACH; it has no STOP bank)
            } });
          },
        },
      },
      install(battle, unit) {
        if (unit.skill?.id !== S1) return;
        battle.on('tick', () => {
          const sk = /** @type {SkillRuntime} */ (unit.skill); // install returned above without it
          if (!up(unit) || !unit.canAct || !sk.ready || sk.active || sk.opCooling || unit.s.flags.silence) return;
          if (battle.injuredAlliesInKeys(unit.baseRangeKeys || unit.rangeKeys, unit).length) sk.activate('DEFAULT');
        }, { owner: unit });
      },
      talents: [{ install(battle, unit) {
        const v = num(t.atk);
        if (v) installAura(battle, unit, { key: 'talent:podego', value: v, select: (a) => a.kind === 'op' && a.def.profession === 'SUPPORT', mods: { atkPct: v } });
        spTimeBonus(battle, unit, spBonus, () => enemyInRange(battle, unit));
      } }],
    };
  },
};
