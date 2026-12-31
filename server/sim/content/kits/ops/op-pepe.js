// server/sim/content/kits/ops/op-pepe.js — 佩佩 (char_4058_pepe) kit, tier 6.
// Conventions of the tier-6 kits: ../shared/tier6.js; kit contract and rules: ../README.md.

import {
  num, tbb, live, selectedSkill, batOf, skillGridOf, hasAbnormal, cleanseAbnormal, aura,
} from '../shared/tier6.js';
import { onDamagedOrVoid } from '../shared/tier1.js';
/** @import { KitFns, KitFn, KitSkill } from '../shared/tier1.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { SkillRuntime } from '../../../skills.js' */

// ------------------------------------------------------------------------------------------------------------------
// 佩佩 chess_char_6_06 (撼地者) — S3 时光震荡; 往昔传承; 弥漫莲香; module 晴雨

/**
 * The sound of S3's pepe_s_3_fx on an attack's main target (2026-10-22): PlayAudio pepe_s3_hit_03 at ≥ max_stack_cnt stacks,
 * _02 at ≥ 2, else _01 — `n` her stacks before this attack's (as render/fx/kitofficial.js stacks.pepe draws its range).
 * @param {number} n @param {number} max
 */
export const pepeHitKey = (n, max) => `pepe:s3:${max > 0 && n >= max ? 3 : n >= 2 ? 2 : 1}`;

/** @type {KitFn} */
function pepe(bb, chess, def) {
  const t0 = tbb(def, 0), t1 = tbb(def, 1), tb = def?.traitBb || {};
  const sid = selectedSkill(chess, def);
  const stackAtk = num(bb['attack@atk']), maxStack = Math.max(0, Math.floor(num(bb['attack@max_stack_cnt'])));
  const ext = num(bb['attack@ability_range_forward_extend']);
  const stun = num(bb['attack@stun']), stunMain = num(bb['attack@stun_main'], stun);
  // 往昔传承: "技能期间每击倒1名敌人，技能结束时获得N点技力，至多回复M点" (any timed skill of hers)
  /** @param {Unit} unit @param {SkillRuntime} skill */
  const pastSp = (unit, skill) => {
    const gain = Math.min(num(t0.max_sp, Infinity), (unit.mem.pepeKills || 0) * num(t0.sp));
    unit.mem.pepeKills = 0;
    if (gain > 0 && unit.alive) skill.gainSp(gain, 'talent', false, { ignoreLock: true });   // pepe_t_1[kill_sp]: a forced ModifySp
  };
  /** @type {Record<string, KitSkill>} */
  const skills = {
    // S1 盖戳！: next attack at atk_scale × ATK (splash included); castable while under a 异常状态, which it cleanses
    // (install below)
    skchr_pepe_1: { kind: 'instant', attack: { atkScale: num(bb.atk_scale, 1) } },
    // S2 阻遏混乱锤: skill range, ATK / ASPD +, random target in range; every use gives later casts ASPD
    // +attack_speed_extra (≤ max_stack_cnt stacks)
    skchr_pepe_2: {
      kind: 'duration',
      mods: { atkPct: num(bb.atk), aspd: num(bb.attack_speed) },
      ...(skillGridOf(def) ? { targeting: { rangeGrid: skillGridOf(def) } } : {}),
      onStart({ battle, unit }) {
        unit.mem.pepeKills = 0;
        const n = unit.mem.pepeRage || 0, max = Math.floor(num(bb.max_stack_cnt, 2));
        // from the second cast: pepe_s_2[attack_speed]'s level effect by the casts left (`cnt` = max_stack_cnt − n: ≤ 0
        // [effect_3], ≤ 1 [effect_1], else [effect_2]) until the skill ends (render/fxstatus.js KEY_FX 'pepe:rage')
        const left = max - n;
        if (n > 0) battle.addBuff(unit, { key: 'pepe:rage', mods: { aspd: num(bb.attack_speed_extra) * n }, visible: true, fxTag: left <= 0 ? 3 : left <= 1 ? 1 : 2 });
        unit.mem.pepeRage = Math.min(max, n + 1);
      },
      onEnd({ battle, unit, skill }) { battle.removeBuff(unit, 'pepe:rage'); pastSp(unit, skill); },
    },
  };
  return {
    skills: {
      ...skills,
      skchr_pepe_3: {
        kind: 'duration',
        mods: { atkPct: num(bb.atk), batPct: batOf(bb.base_attack_time, def) },
        attack: {
          splashRadius: 1,
          splashBlocked: true,   // (the S3 mode's selector is a BlockedOrAdvancedSelector without a limit: the enemies she blocks, wherever they stand, and the circle's)
          onHit({ battle, unit, target }) { if (target && target.alive && stunMain > 0) battle.applyStatus(target, 'stun', { duration: stunMain, source: unit }); },
        },
        onStart({ unit, skill }) {
          unit.mem.pepeStack = 0;
          unit.mem.pepeKills = 0;
          unit.mem.pepeR0 = num(unit.profile?.splashRadius, 1);
          skill.spec.attack.splashRadius = unit.mem.pepeR0;
        },
        onAttack({ battle, unit, skill, targets }) {
          // pepe_s_3_fx on the main target: its range effect by the stacks before this attack's (render/fx/kitofficial.js)
          const t = targets?.[0];
          if (t) battle.fx('stacks', { x: t.x, y: t.y, id: unit.id, tgt: t.id, buff: 'pepe:tremor', n: unit.mem.pepeStack, max: maxStack, k: pepeHitKey(unit.mem.pepeStack, maxStack) });
          if (unit.mem.pepeStack >= maxStack) return;
          unit.mem.pepeStack++;
          battle.addBuff(unit, { key: 'pepe:tremor', mods: { atkPct: stackAtk * unit.mem.pepeStack } });
          skill.spec.attack.splashRadius = unit.mem.pepeR0 + ext * unit.mem.pepeStack;
          // the full range (buff pepe_s3_range_max): her attacks swap Skill_3_Loop_A for _B (charpack Modes/S3 Attack
          // AnimationEmitBehaviour `_hookSettings`) — a model form ending with the skill (render/units.js FORMS)
          if (unit.mem.pepeStack >= maxStack) { unit.form = 'rangeMax'; battle.fx('rangeMax', { x: unit.x, y: unit.y, id: unit.id, form: 'rangeMax' }); }
        },
        onEnd({ battle, unit, skill }) {
          if (unit.form === 'rangeMax') unit.form = null;   // (the view ends it with the skill: endsWithSkill)
          battle.removeBuff(unit, 'pepe:tremor');
          skill.spec.attack.splashRadius = unit.mem.pepeR0 ?? 1;
          pastSp(unit, skill);
        },
      },
    },
    install(battle, unit) {
      if (sid === 'skchr_pepe_1') {
        battle.on('tick', () => { // "处于异常状态时可以释放技能并清除异常状态"
          const sk = unit.skill;
          if (!live(unit) || !sk || !sk.ready || sk.active || !hasAbnormal(unit)) return;
          cleanseAbnormal(battle, unit);
          sk.activate('abnormal');
        }, { owner: unit });
      }
      if (sid === 'skchr_pepe_2') {
        battle.on('beforeAttack', (ctx) => { // 随机攻击范围内的目标 (and the enemies she blocks — Battle.blockedTargets)
          if (ctx.attacker !== unit || !unit.skill?.active) return;
          const c = battle.enemiesInKeys(unit.rangeKeys, unit, ctx.profile);
          for (const e of battle.blockedTargets(unit, ctx.profile)) if (!c.includes(e)) c.push(e);
          if (c.length) ctx.targets = [battle.rng.pick(c)];
        }, { owner: unit });
      }
    },
    talents: [
      { install(battle, unit) { // S3 splash stun + 往昔传承 kill counter
        // the stun is the S3 attack's `_activeBuffsToSplashTarget`: put on before its damage (MeleeAttackWithSplashDmg.OnCastOnTarget
        // → AbilityStandard.OnCastOnTarget), so a dodged or cancelled splash hit stuns too
        onDamagedOrVoid(battle, unit, (ctx) => {
          if (ctx.source !== unit || !unit.skill?.active || !ctx.dmg?.isSplash || !ctx.target.alive || stun <= 0) return;
          battle.applyStatus(ctx.target, 'stun', { duration: stun, source: unit });
        });
        battle.on('kill', ({ killer, victim }) => {
          if (killer === unit && victim.side === 'enemy' && unit.skill?.active) unit.mem.pepeKills = (unit.mem.pepeKills || 0) + 1;
        }, { owner: unit });
      } },
      { install(battle, unit) { // 弥漫莲香: every 近卫 op ATK +16 %
        const atk = num(t1.atk);
        if (atk) aura(battle, unit, 0.5, () => {
          for (const a of battle.allyUnits) if (live(a) && a.kind === 'op' && a.def?.profession === 'WARRIOR') battle.addBuff(a, { key: 'pepe:lotus', mods: { atkPct: atk }, duration: 0.75, refresh: 'replace' });
        });
      } },
      { install(battle, unit) { // elite module: ≥ cnt enemies in the splash area ⇒ this attack ×1.15
        const sc = num(tb.atk_scale_e, 1), cnt = num(tb.cnt, Infinity);
        if (!(sc > 1)) return;
        battle.on('beforeAttack', (ctx) => {
          if (ctx.attacker !== unit) return;
          const t = ctx.targets[0];
          const r = num(ctx.profile?.splashRadius, 1);
          const foes = t ? battle.foesInColliderRadius(t.x, t.y, r) : [];
          if (ctx.profile?.splashBlocked) for (const e of battle.blockedTargets(unit, ctx.profile)) if (!foes.includes(e)) foes.push(e);
          unit.mem.pepeBoost = !!t && foes.length >= cnt;
        }, { owner: unit });
        // pepe_e_002_trait ON_CALCULATE_DAMAGE: CheckEnemyCountWhenAttackDoCast (the targets of her attack ability's cast, emptied
        // when the cast ends) → AtkScaleUp, no filter of the damage: what an item or a bond adds to the attack too
        battle.on('hit', (ctx) => { if (ctx.source === unit && !ctx.dmg.noCalc && unit.mem.pepeBoost) ctx.dmg.amount *= sc; }, { owner: unit, calc: true });
        battle.on('attack', (ctx) => { if (ctx.attacker === unit) unit.mem.pepeBoost = false; }, { owner: unit, priority: -100 });
      } },
    ],
  };
}

/** @type {KitFns} */
export default {
  char_4058_pepe: pepe,
};
