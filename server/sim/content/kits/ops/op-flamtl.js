// server/sim/content/kits/ops/op-flamtl.js — 焰尾 (char_420_flamtl) kit, tier 4.
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import { PROF_OPERATORS, canTargetEnemy, professionTakes, sortEnemyTargets } from '../../../targeting.js';
import {
  num, tbb, grid, hasPower, targetsInGrid, whileDeployed, toggleBuff, skillActive, isSel, alt,
  withDefaults,
} from '../shared/tier4.js';
import { globalAura } from '../shared/tier3.js';
import { laterSpell } from '../../../ai.js';
import { evadeHit } from '../../../damage.js';
/** @import { KitFns } from '../shared/tier1.js' */

/** S2's second spell after the first (skchr_flamtl_2 `_triggerDelta`; its clip plays at its own speed, `_timeMode` 1), s. */
const S2_SECOND = 0.2;
/** flamtl_s_2 looks for allies this often, the first time this long after the cast (`triggerInterval`, `waitFirstTriggerInterval`), s. */
const EVADE_IV = 0.2;
/** 前锋剑术's second hit: the buff its attack puts on each target (flamtl_t_1[attack], [s3] in S3's mode) deals it this long after, s. */
const RIPOSTE = 0.2, RIPOSTE_S3 = 0.15;
const SELF_AND_FRONT = Object.freeze([[0, 0], [0, 1]]);

export default withDefaults({
  // ===== 焰尾 (pioneer) S3 焰心 — 8 DP over the skill, faster, +ATK, block +1, 60 % dodge; talents 前锋剑术 / 红松骑士团团长
  //       S1 迅敏直觉 (+6 DP, dodges the next physical attack); S2 “红松林” (+11/12 DP; ≤ 6 enemies around: 2 × 180 %/210 %
  //       phys + 0.5 s stun, air units too — PRTS 备注 "※可对空"; allies around +40 %/45 % physical dodge for 10 s);
  //       module SOL-X (她们的未来): ATK/DEF +8 % while blocking. Her dodges (any source) feed talent 前锋剑术.
  char_420_flamtl: (bb, chess, def) => {
    const t1 = tbb(def, 1);
    const tb = def.traitBb || {};
    const total = Math.max(0, Math.floor(num(bb.value, 8))), per = num(bb.cost, 1);
    const p = num(bb.prob, 0.6);
    const S1 = isSel(def, 'skchr_flamtl_1'), S3 = isSel(def, 'skchr_flamtl_3');
    const g = grid(def.skill?.rangeGrid);
    return {
      skills: {
        ...alt(def, {
          skchr_flamtl_1: () => ({
            kind: 'instant',
            onStart({ battle, unit }) {
              battle.addDp(unit.ownerId, num(bb.cost, 6));
              battle.addBuff(unit, { key: 'flamtl:evade', visible: true });
            },
          }),
          skchr_flamtl_2: () => ({
            kind: 'instant',
            onStart({ battle, unit }) {   // flamtl_s_2[cost] and flamtl_s_2 on ON_CAST_START
              battle.addDp(unit.ownerId, num(bb.cost, 11));
              // flamtl_s_2, on her for its duration: every 0.2 s each ally of the range without one gets flamtl_s_2[evade] — also one
              // that comes in later, kept outside it — and all of them end with hers (`_finishDerivedBuffIfParentFinish`)
              const key = `flamtl:redPine:${unit.id}`;
              battle.addBuff(unit, { key: 'flamtl:redPineRange', duration: num(bb['flamtl_s_2.duration'], 10), interval: EVADE_IV, refresh: 'replace', source: unit,
                onTick({ buff }) {
                  for (const a of battle.unitsInGrid(unit, g || SELF_AND_FRONT, { side: 'ally' })) {
                    if (a.kind === 'device' || !battle.allySelectable(a, unit) || a.findBuff(key)) continue;
                    battle.addBuff(a, { key, duration: buff.timeLeft, mods: { dodgePhys: num(bb['flamtl_s_2.prob'], 0.4) }, visible: true, source: unit });
                  }
                },
                onRemove() { for (const a of battle.allyUnits) if (a.findBuff(key)) battle.removeBuff(a, key); },
              });
            },
            onStrike({ battle, unit }) {
              // two spells, each on the enemies there then (MultiMeleeAttack, `_selectTargetTiming` 1)
              const spell = () => {
                const foes = targetsInGrid(battle, unit, g || SELF_AND_FRONT);
                sortEnemyTargets(battle, unit, foes, null);
                for (const e of foes.slice(0, Math.max(1, Math.floor(num(bb.max_target, 6))))) {
                  battle.applyStatus(e, 'stun', { duration: num(bb.stun, 0.5), source: unit });   // `_activeBuffs`: on before the damage
                  battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale, 1.8), type: 'phys', isSkill: true, tags: ['skill', 'redPine'] });
                }
              };
              spell();
              // `k`: the ability's ON, at each of its spells (docs/rules/audio.md 「스킬 시전 능력 소리」)
              battle.fx('aoe', { x: unit.x, y: unit.y, id: unit.id, k: ['flamtl:s2', ['flamtl:s2', S2_SECOND]], kcut: 1 });
              laterSpell(battle, unit, S2_SECOND, spell);
            },
          }),
        }),
        skchr_flamtl_3: {
          kind: 'duration',
          // the 60 % dodge is rolled on its own in the `hit` hook below (independent of other dodge sources such as her
          // talent's 22 %: 1 − (1−p)(1−q), never an additive 80 % + 22 % = 100 % immunity)
          mods: { atkPct: num(bb.atk), batPct: Math.max(-0.9, num(bb.base_attack_time, 1) - 1), blockCnt: num(bb.block_cnt, 1) },
          onStart({ battle, unit, skill }) { unit.mem.flame = { acc: 0, given: 0, step: skill.duration / Math.max(1, total) }; battle.fx('flame', { x: unit.x, y: unit.y, id: unit.id }); },
          onTick({ battle, unit, dt }) {
            const F = unit.mem.flame;
            if (!F) return;
            F.acc += dt;
            while (F.acc + 1e-9 >= F.step && F.given < total) { F.acc -= F.step; F.given++; battle.addDp(unit.ownerId, per); }
          },
          onEnd({ battle, unit, reason }) {
            const F = unit.mem.flame;
            unit.mem.flame = null;
            if (F && reason === 'duration' && F.given < total) battle.addDp(unit.ownerId, per * (total - F.given));
          },
        },
      },
      install(battle, unit) {
        if (S1) {
          // S1 (flamtl_s_1: Evade PHYSICAL, _applyWayFilter ALL, prob 1, then FinishBuff): the next physical damage, an attack's or
          // not, whoever deals it. No damage an enemy deals ignores a MISS in the client, so `canDodge` is not asked
          battle.on('hit', (c) => {
            const d = c.dmg;
            if (c.target !== unit || d.cancel || d.type !== 'phys' || !unit.findBuff('flamtl:evade')) return;
            // her dodge stat (flamtl_t_2, on her since her deployment) is the older buff of the same event priority: rolled first,
            // and a hit it dodged leaves this one on her
            const p = d.canDodge ? unit.s.dodgePhys : 0;
            if (!(p > 0 && battle.rng() < p)) battle.removeBuff(unit, 'flamtl:evade');
            evadeHit(battle, c);
          }, { owner: unit, priority: 20 });
        }
        const ma = num(tb.atk, 0), md = num(tb.def, 0); // module SOL-X: 阻挡敌人时攻击力和防御力各+8%
        if (ma || md) whileDeployed(battle, unit, 0.1, () => toggleBuff(battle, unit, 'flamtl:module', unit.blocking.length > 0, { atkPct: ma, defPct: md }));
        if (!S3) return;
        // S3 (flamtl_s_3[evade], template `evade`: PHYSICAL_AND_MAGICAL, _applyWayFilter ALL): as S1, no question of `canDodge`
        battle.on('hit', (c) => {
          const d = c.dmg;
          if (c.target !== unit || !skillActive(unit) || d.cancel || (d.type !== 'phys' && d.type !== 'arts')) return;
          if (!battle.rng.chance(p)) return;
          evadeHit(battle, c);
        }, { owner: unit, priority: 20 });
      },
      talents: [
        { install(battle, unit) { // 前锋剑术: after a dodge the next attack hits twice and every blocked enemy
          // Attack_T1 is chosen as the swing starts (its trigger: she holds flamtl_t_1[evade]); its strike takes that buff off
          // (flamtl_t_1[attack] ON_BUFF_START) — a dodge during another swing waits for the next one, a cut swing keeps it
          battle.on('dodge', (c) => { if (c.target === unit) unit.mem.riposte = true; }, { owner: unit });
          // its child in the attack group (Attack_T1, on flamtl_t_1[evade]), for its sound
          battle.on('swing', (c) => {
            if (c.unit !== unit) return;
            unit.mem.riposteSwing = !!unit.mem.riposte;
            if (unit.mem.riposteSwing) c.signal = 'Attack_T1';
          }, { owner: unit });
          battle.on('death', (c) => { if (c.unit === unit) unit.mem.riposte = unit.mem.riposteSwing = unit.mem.riposteNow = false; }, { owner: unit });
          battle.on('beforeAttack', (c) => {
            if (c.attacker !== unit || !unit.mem.riposteSwing) return;
            unit.mem.riposte = unit.mem.riposteSwing = false;
            unit.mem.riposteNow = true;
            const extra = unit.blocking.filter((e) => e.alive && canTargetEnemy(unit, e, c.profile) && !c.targets.includes(e));
            c.targets = [...c.targets, ...extra];
          }, { owner: unit });
          battle.on('attack', (c) => {
            if (c.attacker !== unit || !unit.mem.riposteNow) return;
            unit.mem.riposteNow = false;
            for (const e of c.targets) {
              if (e.alive) battle.after(S3 && skillActive(unit) ? RIPOSTE_S3 : RIPOSTE, () => {
                if (e.alive) battle.dealDamage(unit, e, { amount: unit.s.atk * unit.s.atkScaleMul, type: 'phys', isAttack: true, byAttack: false, tags: ['riposte'] });   // (flamtl_t_1[attack] ON_BUFF_TRIGGER: a buff's tick)
              });
            }
            // `signal` (`strike`: from its strike frame): in S3's mode the client plays it as Skill_2_Attack_2 (her skin's key
            // table, render anims `signals`)
            battle.fx('riposte', { x: unit.x, y: unit.y, id: unit.id, signal: 'riposte', strike: 1 });
          }, { owner: unit });
        } },
        { install(battle, unit) { // 红松骑士团团长: 卡西米尔 operators +22 % physical dodge (flamtl_t_2: a whole-field aura, several 焰尾 count once)
          const prob = num(t1.prob, 0.22);
          globalAura(battle, unit, { key: 'flamtl:dodge', mods: { dodgePhys: prob }, value: prob, takes: (a) => professionTakes(PROF_OPERATORS, a) && hasPower(a, 'kazimierz') });
        } },
      ],
    };
  },
});
