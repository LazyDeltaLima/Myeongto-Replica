// server/sim/content/kits/ops/op-lumen.js — 流明 (char_4042_lumen) kit, tier 6.
// Conventions of the tier-6 kits: ../shared/tier6.js; kit contract and rules: ../README.md.

import { COLS } from '../../../constants.js';
import { attachShot, lifeTurns } from '../../../projectiles.js';
import {
  num, bv, tbb, live, onDefaultSkill, selectedSkill, instantKind, ABNORMAL, hasAbnormal, cleanseAbnormal, aura,
} from '../shared/tier6.js';
import { chargeStageKey, landedArea } from '../shared/tier1.js';
/** @import { KitFns, KitFn, KitSkill } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { Scheduled } from '../../../battle/hooks.js' */

// ------------------------------------------------------------------------------------------------------------------
// 流明 chess_char_6_14 (疗养师) — S3 灯火不灭; 凡人之愿; 应急处理; module 纯铜单筒望远镜

/** @type {KitFn} */
function lumen(bb, chess, def) {
  const t0 = tbb(def, 0), t1 = tbb(def, 1), tb = def?.traitBb || {};
  const isDef = onDefaultSkill(chess);
  const hs = num(bb.heal_scale, 1);
  /** @param {Battle} battle @param {Unit} unit */
  const abnormalAllies = (battle, unit) => battle.alliesInGrid(unit).filter((a) => hasAbnormal(a)).sort((a, b) => a.hpRatio - b.hpRatio || a.deploySeq - b.deploySeq);
  /** @param {Battle} battle @param {Unit} t */
  const cleanse = (battle, t) => { cleanseAbnormal(battle, t); };
  /** @type {Record<string, KitSkill>} */
  const skills = {
    // S1 沐雨: the next heal also puts projectile_chr_lumen_s1 on its target (AttachToTarget: it reaches in the next step and
    // goes with that one): for its life aura.projectile_life_time, until she falls (`_stopWhenSourceInvalid`), the allies on
    // the target's tile and the 8 around it (`x-4`) hold lumen_s_1[heal] — aura.heal_scale × ATK each aura.interval s from
    // when each came in, gone as it leaves (AuraHitBehaviour: shared/tier1.js landedArea, docs/rules/sim.md 「투사체가 닿고
    // 멈추는 때」). Until 2026-12-11 those around it at the throw kept it for the whole time, and nobody else got it
    skchr_lumen_1: {
      kind: 'instant',
      heal: true,
      attack: { healScale: 1 },
      onHit({ battle, unit, target }) {
        if (!target) return;
        const sc = bv(bb, 'heal_scale'), life = bv(bb, 'projectile_life_time', 4), iv = Math.max(0.2, bv(bb, 'interval', 1));
        if (!(sc > 0) || !(life > 0)) return;
        battle.fx('healField', { x: target.x, y: target.y, id: unit.id, tgt: target.id, t: life });
        const seq = target.deploySeq;
        attachShot(battle, unit, target, null, (x0, y0) => {
          const at = { x: x0, y: y0 };
          landedArea(battle, {
            turns: lifeTurns(life) - 1, source: unit,
            look() {
              if (target.alive && !target.hidden && target.deploySeq === seq) { at.x = target.x; at.y = target.y; }
              // a heal: never on 禁疗 / 孤立 / category TRAP_OR_ITEM
              return battle.alliesInRadius(at.x, at.y, 2.5).filter((a) => Math.abs(a.x - at.x) < 1.5 && Math.abs(a.y - at.y) < 1.5
                && !a.s.flags.noHeal && !a.profile?.noHeal && battle.allySelectable(a, unit));
            },
            enter: (a) => battle.addBuff(a, {
              key: `lumen:rain:${unit.id}`, interval: iv, refresh: 'independent', maxStacks: 99, visible: true, source: unit,
              onTick: ({ unit: x }) => { if (x.hp < x.s.maxHp) battle.heal(unit, x, unit.s.atk * sc, { hot: true }); },
            }),
            stay() {},
            leave(a, buff) { if (buff) battle.removeBuff(a, buff); },
          });
        });
      },
    },
    // S2 沛霖 (2 charges): heal up to max_target allies of her range for heal_scale × ATK; cast with full charges ⇒
    // also cleanse the 异常状态 of those (蓄力额外效果)
    skchr_lumen_2: {
      kind: instantKind(def),
      heal: true,
      onStart({ battle, unit, skill }) {   // (`_selectTargetTiming` 0)
        // cast with every charge stored (lumen_s_2_enhance_judge: CompareCharSkillAvailableCnt ≥ 2 before its
        // ClearCharacterSp empties the bar — data cast.spClear, skills.js _spend)
        const full = skill.maxCharges > 1 && skill.castCharges >= skill.maxCharges;
        // (its selector drops an ally at full HP, `_postFilter` 3 HP_RATIO_NOT_FULL_ASC, 异常状态 or not: the charged cast only
        // purifies the ones it heals, lumen_s_2)
        skill.castPick = { full, tgts: battle.injuredAlliesInKeys(unit.rangeKeys, unit).slice(0, Math.max(1, Math.floor(num(bb.max_target, 2)))) };
      },
      onStrike({ battle, unit, skill }) {
        const { full } = skill.castPick;
        const tgts = skill.castPick.tgts.filter((/** @type {Unit} */ t) => t.alive);
        // (none of the allies it took left at the strike: the ability ends there, no heal — skills.js strikeNoTarget)
        if (!tgts.length) { skill.strikeNoTarget(); return; }
        for (const t of tgts) {
          battle.heal(unit, t, unit.s.atk * num(bb.heal_scale, 1), { skillHeal: true });
          if (full) cleanse(battle, t);
        }
        battle.fx('heal', { x: unit.x, y: unit.y, id: unit.id, n: tgts.length, charged: full });
      },
    },
  };
  return {
    skills: {
      ...skills,
      skchr_lumen_3: {
        kind: 'ammo',
        heal: true,
        ammo: Math.max(1, Math.floor(num(bb['attack@trigger_time'], 4))),
        mods: { atkPct: num(bb.atk), aspd: num(bb.attack_speed) },
        attack: { healScale: 1 },
        // (as the heal lands — her shot flies, ai.js opShot: the attack's own flag is gone by then; the abnormal target it was
        // aimed at is cleansed if it still is)
        onHit({ battle, target }) { if (target && hasAbnormal(target)) cleanse(battle, target); },
        onAttack(ctx) { // only heals on abnormal targets consume a bullet (engine: ctx.noAmmo — no bullet, no ammoUsed)
          if (!ctx.unit.mem.lumenAbn) ctx.noAmmo = true;
          ctx.unit.mem.lumenAbn = false;
        },
      },
    },
    talents: [
      { install(battle, unit) { // S3 targeting / bullet bookkeeping
        // the attack group's Special child (an ally with an abnormal status), for its sound
        battle.on('swing', (c) => { if (c.unit === unit && c.isSkill && unit.skill?.active && abnormalAllies(battle, unit).length) c.signal = 'Special'; }, { owner: unit });
        if (!isDef) return;
        battle.on('beforeAttack', (ctx) => {
          if (ctx.attacker !== unit || !unit.skill?.active) return;
          const abn = abnormalAllies(battle, unit);
          unit.mem.lumenAbn = abn.length > 0;
          if (abn.length) ctx.targets = [abn[0]];
          if (ctx.profile && ctx.profile !== unit.profile) ctx.profile.healScale = abn.length ? hs : 1;
        }, { owner: unit });
        battle.on('tick', () => { // abnormal allies at full HP are healed too
          const sk = unit.skill;
          if (!sk?.active || !unit.canAct || unit.atkCd > 0 || unit.s.flags.disarm) return;
          if (battle.injuredAlliesInKeys(unit.rangeKeys, unit).length) return;
          const abn = abnormalAllies(battle, unit);
          if (!abn.length) return;
          battle.forceAttack(unit, [abn[0]], { signal: 'Special' });
          unit.atkCd = unit.s.interval;
        }, { owner: unit });
      } },
      { install(battle, unit) { // 凡人之愿: healed targets gain 抵抗
        const base = bv(t0, 'status_resistance[limit]', 0), special = num(t0['lumen_t_1[special].status_resistance[limit]'], base);
        const res = -num(t0.one_minus_status_resistance, -0.5), thr = num(t0.hp_ratio, 0.75);
        battle.on('heal', (ctx) => {
          const t = ctx.target;
          if (ctx.source !== unit || ctx.opts?.regen || !t || !(res > 0) || !(base > 0)) return; // "治疗的目标": not her own 生命回复速度 tick
          const after = Math.min(t.s.maxHp, t.hp + ctx.amount);
          battle.applyStatus(t, 'resist', { duration: after / t.s.maxHp > thr ? special : base, value: Math.min(1, res), source: unit });
        }, { owner: unit, priority: -10 });
      } },
      { install(battle, unit) { // 应急处理
        // Official cycle (charpack Talents/2, buff templates): every deployment attaches the ability's _passiveBuffs
        // lumen_t_2[cooldown] (LIMITED `duration`), so the first heal waits `duration` s after the deploy; its end creates
        // lumen_t_2[enable] (overrideEffectKey lumen_buff_01_start — the sim's visible 'lumen:ready'), and the listener
        // (lumen_t_2[listener], only without [cooldown]) heals an ally under its hp_ratio 1.0 (not at full HP) and finishes
        // [enable] (FinishBuffsById on her, after the heal and its effect), whose end — at her next buff check, the
        // engine's finishBuff — starts [cooldown] again
        const sc = num(t1.heal_scale), cd = num(t1.duration, 12);
        /** @type {Scheduled | null} */
        let timer = null;
        const arm = () => {   // (a deploy finds no 'lumen:ready': her buffs went when she left)
          timer?.cancel();
          timer = battle.after(cd, () => {
            timer = null;
            if (live(unit)) battle.addBuff(unit, { key: 'lumen:ready', visible: true, onRemove: () => { if (live(unit)) arm(); } });
          }, { owner: unit });
        };
        battle.on('deploy', ({ unit: u }) => { if (u === unit) arm(); }, { owner: unit });
        battle.on('statusApplied', (ctx) => {
          const t = ctx.target;
          if (!live(unit) || !t || t.side !== 'ally' || !ABNORMAL.has(ctx.status) || !unit.findBuff('lumen:ready') || !(sc > 0)) return;
          if (!unit.rangeKeySet?.has(t.tileR * COLS + t.tileC) || !(t.hpRatio < 1)) return;
          battle.heal(unit, t, unit.s.atk * sc);
          battle.fx('emergency', { x: t.x, y: t.y, id: t.id, src: unit.id });
          battle.finishBuff(unit, 'lumen:ready');
        }, { owner: unit });
      } },
      { install(battle, unit) { // S2's charge stages
        if (selectedSkill(chess, def) !== 'skchr_lumen_2') return;
        // lumen_s_2[eff_cond] checks the charges stored every 0.1 s (1 → [effect_1], 2 → [effect_2], each with its sound —
        // `k`, chargeStageKey; 0 → none) and every cast clears both (lumen_s_2_enhance_judge): 'charges' { n }
        // when the count changes, n -1 at a cast
        battle.on('deploy', (c) => { if (c.unit === unit) { unit.mem.lumenShown = 0; unit.mem.chargeStage = 0; } }, { owner: unit });
        battle.on('skillStart', (c) => {
          if (c.unit !== unit) return;
          unit.mem.lumenShown = -1;
          chargeStageKey(unit, 'lumen', -1);
          battle.fx('charges', { x: unit.x, y: unit.y, id: unit.id, n: -1 });
        }, { owner: unit });
        aura(battle, unit, 0.1, () => {
          const n = Math.min(2, unit.skill?.charges ?? 0);
          if (n === (unit.mem.lumenShown ?? 0)) return;
          unit.mem.lumenShown = n;
          const k = chargeStageKey(unit, 'lumen', n);
          battle.fx('charges', { x: unit.x, y: unit.y, id: unit.id, n, ...(k ? { k } : null) });
        });
      } },
      { install(battle, unit) { // elite module: taunt −1 and 抵抗
        const taunt = num(tb.taunt_level), res = -num(tb.one_minus_status_resistance);
        if (taunt) battle.addBuff(unit, { key: 'lumen:scope', mods: { taunt }, persist: true, allowDead: true });
        // a permanent 抵抗 (survives death/redeploy): any buff with status 'resist' counts (engine resistOf — the
        // strongest one applies, never compounding with 凡人之愿 / 灵知)
        if (res > 0) battle.addBuff(unit, { key: 'lumen:scopeResist', status: 'resist', visible: true, persist: true, allowDead: true, data: { value: Math.min(1, res) } });
      } },
    ],
  };
}

/** @type {KitFns} */
export default {
  char_4042_lumen: lumen,
};
