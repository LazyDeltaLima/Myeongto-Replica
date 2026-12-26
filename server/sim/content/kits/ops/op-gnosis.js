// server/sim/content/kits/ops/op-gnosis.js — 灵知 (char_206_gnosis) kit, tier 4.
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import { STATUS, WEAK } from '../../../buffs.js';
import { sortEnemyTargets } from '../../../targeting.js';
import {
  num, tbb, hasPower, enemiesOnRange, targetsInRange, whileDeployed, toggleBuff, skillActive, isSel,
  alt, instantKind, withDefaults,
} from '../shared/tier4.js';
import { chargeStageKey, onHitBy } from '../shared/tier1.js';
import { globalAura } from '../shared/tier3.js';
import { effectiveProfile, performAttack } from '../../../ai.js';
import { linkShot } from '../../../linkcast.js';
import { stopSteps } from '../../../projectiles.js';
import { TICK } from '../../../constants.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */

/** S1's second shot comes this long after the first, s, × the swing's scale (skchr_gnosis_1 `_triggerDelta`, `_additionalTimes` 1). */
const SECOND_SHOT = 0.2;

/** Enemy leaders / elites (精英或领袖敌人). */
const isEliteEnemy = (/** @type {Unit} */ e) => !!e && (e.isBoss || e.def?.rank === 'ELITE' || e.def?.rank === 'BOSS');

/**
 * S3 no longer holds `e`'s freeze: the one it had goes on until its own end.
 * @param {Map<Unit, { f: BuffRec, until: number }>} held @param {Unit} e @param {number} now
 */
function letGo(held, e, now) {
  const { f, until } = /** @type {{ f: BuffRec, until: number }} */ (held.get(e));
  held.delete(e);
  if (e.alive && e.findBuff('freeze') === f) f.timeLeft = Math.min(f.timeLeft, Math.max(0, until - now));
}

export default withDefaults({
  // ===== 灵知 (underminer) S2 零度爆发 — charges: 130 % arts + cold to all in range, charged ⇒ 2nd cold; 坚冰 / 殊途同归
  //       S1 高速思考 (next attack: 2 shots of 135 %/150 % arts, 0.2 s apart); S3 失温症 (ASPD up, 2 targets — unfrozen first; frozen enemies
  //       in range stay frozen until the skill ends, then take 300 %/400 % arts and thaw); module UMD-Y (一号项目模型):
  //       +0.25 SP/s while an elite / leader enemy is in range
  char_206_gnosis: (bb, chess, def) => {
    const t0 = tbb(def, 0), t1 = tbb(def, 1);
    const tb = def.traitBb || {};
    const S3 = isSel(def, 'skchr_gnosis_3');
    const frozen = (/** @type {Unit} */ e) => !!e.findBuff('freeze');
    return {
      skills: {
        ...alt(def, {
          skchr_gnosis_1: () => ({
            kind: instantKind(def), attack: { atkScale: num(bb.atk_scale, 1.35) },
            // the second spell of the same attack (MultiRangedAttack): at the enemy of the first while it lives (`_selectTargetTiming` 0); the
            // cast waits for it as for its shots, and one cut before it (a stun, 缴械 …) loses it
            onAttack({ battle, unit, targets, skill }) {
              const prof = effectiveProfile(unit), scale = skill.cast?.dur > 0 ? skill.castTiming().action / skill.cast.dur : 1;
              const next = { done: false, stop() { next.done = true; } };
              linkShot(unit, next);
              battle.after(stopSteps(SECOND_SHOT * scale) * TICK, () => {
                if (next.done) return;
                const foes = unit.alive ? targets.filter((/** @type {Unit} */ t) => t.alive && !t.hidden) : [];
                if (foes.length) performAttack(battle, unit, prof, foes, { spell: 1 });
                next.done = true;
              }, { owner: unit });
            },
          }),
          skchr_gnosis_3: () => ({
            kind: 'duration',
            mods: { aspd: num(bb.attack_speed) },
            targeting: { maxTargets: Math.max(1, Math.floor(num(bb.max_target, 2))) },
            onStart({ battle, unit }) { unit.mem.hypothermia = new Map(); battle.fx('coldWind', { x: unit.x, y: unit.y, id: unit.id }); },
            onTick({ battle, unit, skill }) {
              const H = unit.mem.hypothermia;
              if (!H) return;
              // 范围内所有敌人的冻结延长至技能结束 (gnosis_s_3[check_freeze], an aura that takes 隐匿 enemies too: a freeze of its own
              // held on the frozen, gone as they leave her range: the freeze they had goes on for what is left of it)
              const on = enemiesOnRange(battle, unit);
              for (const e of H.keys()) if (!on.includes(e)) letGo(H, e, battle.time);
              for (const e of on) {
                const f = /** @type {BuffRec | null} */ (e.findBuff('freeze'));
                if (!f) continue;
                if (H.get(e)?.f !== f) H.set(e, { f, until: battle.time + f.timeLeft });
                if (f.timeLeft < skill.timeLeft) { f.timeLeft = skill.timeLeft; f.duration = Math.max(f.duration, skill.timeLeft); }
              }
            },
            onEnd({ battle, unit, reason }) {
              const H = unit.mem.hypothermia;
              unit.mem.hypothermia = null;
              if (!H) return;
              if (reason === 'death' || !unit.alive) { for (const e of H.keys()) letGo(H, e, battle.time); return; }
              // 技能结束时对所有冻结的敌人造成N%的法术伤害并结束冻结 (FinalAttack's selector: the selectable frozen
              // enemies of her range; the held freeze of any other just ends)
              const list = targetsInRange(battle, unit).filter(frozen);
              for (const e of H.keys()) if (!list.includes(e)) letGo(H, e, battle.time);
              for (const e of list) {
                battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale, 3), type: 'arts', isSkill: true, tags: ['skill', 'shatter'] });
                if (e.alive) battle.removeStatus(e, 'freeze');
              }
              battle.fx('iceSpike', { x: unit.x, y: unit.y, id: unit.id, n: list.length });
            },
          }),
        }),
        skchr_gnosis_2: {
          kind: (def.skill?.maxCharges ?? 1) > 1 ? 'charges' : 'instant',
          // a cast with every charge stored is the charged mode S2+ (charpack Skill_2→Skill_3): its clip (render)
          castVariant: ({ skill }) => (skill.maxCharges > 1 && skill.castCharges >= skill.maxCharges ? 'charged' : null),
          onStart({ battle, unit, skill }) {   // (`_selectTargetTiming` 0)
            // cast with every charge stored (gnosis_s_2_enhance_judge: CompareCharSkillAvailableCnt ≥ 2 before its
            // ClearCharacterSp empties the bar — data cast.spClear, skills.js _spend)
            skill.castPick = { charged: skill.maxCharges > 1 && skill.castCharges >= skill.maxCharges, foes: targetsInRange(battle, unit) };
          },
          onStrike({ battle, unit, skill }) {
            const { charged, foes } = skill.castPick;
            // (none of the enemies it took left at the strike: the ability ends there, no burst — skills.js strikeNoTarget)
            if (!foes.some((/** @type {Unit} */ e) => e.alive)) { skill.strikeNoTarget(); return; }
            for (const e of foes) {
              if (!e.alive) continue;
              // gnosis_s_2 is the ability's `_activeBuffs`: its cold(s) come before the damage, which meets the frozen RES and 坚冰's 脆弱
              battle.applyStatus(e, 'cold', { duration: num(bb.cold, 2.5), source: unit });
              if (charged && e.alive) battle.applyStatus(e, 'cold', { duration: num(bb.cold, 2.5), source: unit });
              battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale, 1.3), type: 'arts', isSkill: true, tags: ['skill', 'burst'] });
            }
            battle.fx('frostNova', { x: unit.x, y: unit.y, id: unit.id, charged });
          },
        },
      },
      install(battle, unit) {
        if (S3) {
          // 优先攻击未冻结的单位 (while S3 runs)
          battle.on('beforeAttack', (c) => {
            if (c.attacker !== unit || !skillActive(unit)) return;
            const cands = battle.enemiesInKeys(unit.rangeKeys, unit, c.profile);
            for (const e of battle.blockedTargets(unit, c.profile)) if (!cands.includes(e)) cands.push(e); // DESIGN §20.3
            if (cands.length <= 1) return;
            sortEnemyTargets(battle, unit, cands, c.profile?.priority ?? null);
            const n = Math.max(1, Math.floor((c.profile?.maxTargets || 1) + unit.s.maxTargets));
            c.targets = [...cands.filter((e) => !frozen(e)), ...cands.filter(frozen)].slice(0, n);
          }, { owner: unit, priority: 5 });
        }
        const sp = num(tb.sp_recovery_per_sec, 0); // module UMD-Y
        if (sp > 0) whileDeployed(battle, unit, 0.1, () => toggleBuff(battle, unit, 'gnosis:module', enemiesOnRange(battle, unit).some(isEliteEnemy), { spRecoveryFlat: sp }));
        if (isSel(def, 'skchr_gnosis_2')) {
          // S2's charge stages: gnosis_s_2[eff_cond] checks the charges stored every 0.1 s (1 → [effect1], 2 → [effect2],
          // each with its sound — `k`, chargeStageKey) and every cast clears both (gnosis_s_2_enhance_judge):
          // 'charges' { n } when the count changes, n -1 at a cast (`charged` 1 cast with every charge stored: the judge's
          // range effect — a display field)
          battle.on('deploy', (c) => { if (c.unit === unit) { unit.mem.gnosisShown = 0; unit.mem.chargeStage = 0; } }, { owner: unit });
          battle.on('skillStart', (c) => {
            if (c.unit !== unit) return;
            unit.mem.gnosisShown = -1;
            const sk = unit.skill, charged = sk && sk.maxCharges > 1 && sk.castCharges >= sk.maxCharges ? 1 : 0;
            chargeStageKey(unit, 'gnosis', -1);
            battle.fx('charges', { x: unit.x, y: unit.y, id: unit.id, n: -1, charged });
          }, { owner: unit });
          whileDeployed(battle, unit, 0.1, () => {
            const n = Math.min(2, unit.skill?.charges ?? 0);
            if (n === (unit.mem.gnosisShown ?? 0)) return;
            unit.mem.gnosisShown = n;
            const k = chargeStageKey(unit, 'gnosis', n);
            battle.fx('charges', { x: unit.x, y: unit.y, id: unit.id, n, ...(k ? { k } : null) });
          });
        }
      },
      talents: [
        { install(battle, unit) { // 坚冰: attacks chill 1 s; cold enemies in range fragile 25 %, frozen 50 % (an AuraAbility without
          // `enableAdvancedOptions`: 隐匿 enemies too)
          // (c2e_cold is his attacks' `_additiveActiveBuffs`: on before the damage, so on a cancelled hit too)
          onHitBy(battle, unit, (c) => {
            if (c.dmg.isAttack && !c.dmg.isSplash && c.target.alive) battle.applyStatus(c.target, 'cold', { duration: num(t0.cold, 1), source: unit });
          }, 50, true);
          const weaken = (/** @type {Unit} */ e) => {
            const f = e.s.flags;
            const m = f.freeze ? num(t0.damage_scale_freeze, 1.5) : f.cold ? num(t0.damage_scale_cold, 1.25) : 0;
            // 同名效果取最高: one 坚冰 per enemy, the strongest — two 灵知 (a pair / 联防 partner's copy) never compound, nor with
            // another 脆弱 (the client's weak[inf])
            if (m > 1) battle.applyStrongest(e, 'gnosis:fragile', { duration: 0.15, value: m - 1, mods: (v) => ({ dmgTakenMul: 1 + v }), source: unit, group: WEAK });
          };
          whileDeployed(battle, unit, 0.1, () => { for (const e of enemiesOnRange(battle, unit)) weaken(e); });
          // gnosis_t_1[weak] follows the enemy's flags at once (ON_ABNORMAL_FLAG_DIRTY): the hit whose cold it is already deals more
          battle.on('statusApplied', (c) => {
            if ((c.status === 'cold' || c.status === 'freeze') && c.target.side === 'enemy' && unit.alive && unit.deployed && enemiesOnRange(battle, unit).includes(c.target)) weaken(c.target);
          }, { owner: unit });
        } },
        { install(battle, unit) { // 殊途同归: 10 s after deployment every 谢拉格 operator gains 抵抗 (negative status durations ×0.5)
          // engine `resist` status (applied before a new status lands, so a longer one already running is never
          // shortened; 同名效果不叠加: several 灵知 — or 流明's 抵抗 — never compound)
          const value = Math.min(1, Math.max(0, -num(t1.one_minus_status_resistance, -0.5)));
          if (!(value > 0)) return;
          // gnosis_t_2_buff, a whole-field aura cast then (its validator has no `enableAdvancedOptions`: a 孤立 operator too) with the buff
          // status_resistance[inf]
          const aura = globalAura(battle, unit, { key: 'gnosis:resist', value, manual: true, takes: (a) => hasPower(a, 'kjerag'), opts: { ignoreAllyTargetFree: true },
            buff: { ...STATUS.resist.buff, status: 'resist', visible: true, data: { value } } });
          battle.on('deploy', (c) => {
            if (c.unit !== unit) return;
            const seq = unit.deploySeq;
            battle.after(num(t1.interval, 10), () => {
              if (!unit.alive || !unit.deployed || unit.deploySeq !== seq) return;
              // the talent ability goes off once per deployment (official sound ON_ABILITY_START.char_206_gnosis.T.2: kitHit, docs/SIM.md)
              battle.fx('kitHit', { x: unit.x, y: unit.y, id: unit.id, k: 'gnosis:t2' });
              aura.attach();
            }, { owner: unit });
          }, { owner: unit });
        } },
      ],
    };
  },
});
