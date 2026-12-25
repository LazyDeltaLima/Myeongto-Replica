// server/sim/content/kits/ops/op-qiubai.js — 仇白 (char_4082_qiubai) kit, tier 6.
// Conventions of the tier-6 kits: ../shared/tier6.js; kit contract and rules: ../README.md.

import { num, tbb, parseN, enemiesIn, skillGridOf, live, selectedSkill } from '../shared/tier6.js';
import { onHitBy, onDamagedOrVoid } from '../shared/tier1.js';
/** @import { KitFns, KitFn, KitSkill } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

// ------------------------------------------------------------------------------------------------------------------
// 仇白 chess_char_6_15 (领主) — S3 问雪; 入隙; 落英; module 雪浸过的斗笠

/** skchr_qiubai_2/sword_split's own 停顿 on what it hits (its `_activeBuffs` blackboard). */
const SPLIT_SLUGGISH = 1.2;
/** S2's ATK (qiubai_s_2[atk_buff]). */
const S2_ATK_KEY = 'qiubai:s2atk';
/** qiubai_skill_1[aoe], and the radius of its AOEDamage (qiubai_s_1[aoe] `_radius`, no `range_radius` on the blackboard). */
const S1_AOE_KEY = 'qiubai:s1aoe', S1_AOE_RADIUS = 1.7;
/** qiubai_t_1's buff on the target: 停顿 / 束缚 are looked at as it finishes. */
const GAP_WAIT = 0.1;

/** @type {KitFn} */
function qiubai(bb, chess, def) {
  const t0 = tbb(def, 0), t1 = tbb(def, 1), tb = def?.traitBb || {};
  const extraTargets = parseN(def?.skill?.description, /额外攻击(\d+)个目标/, 0);
  const skillGrid = def?.skill?.rangeGrid?.length ? def.skill.rangeGrid : null;
  const gapScale = t0.atk_scale_t != null ? num(t0.atk_scale_t) : num(t0.atk_scale), bothMul = t0.atk_scale_t != null ? num(t0.value, 1) : 1;
  const modArts = num(tb.atk_scale_m);
  // module 欲雪时: 落英 "首次命中敌人时提升至100%且束缚时间提升至3秒" (duration_advanced); trait "攻击范围内存在2名及以上敌人时
  // 攻击速度+12" (talent-0 part cnt / attack_speed)
  const firstBind = num(t1.duration_advanced);
  const crowdCnt = num(t0.cnt), crowdAs = num(t0.attack_speed);
  const skillGridQ = skillGridOf(def);
  /** @param {Battle} battle @param {Unit} unit */
  const groundIn = (battle, unit) => enemiesIn(battle, unit).filter((e) => !e.isFlying);
  /** qiubai_s_2[end_sword_wind] finishes (once a cast): the end burst with her ATK still up, then the ATK goes. @param {Battle} battle @param {Unit} unit */
  const endWind = (battle, unit) => {
    if (!unit.findBuff(S2_ATK_KEY)) return;
    unit.mem.qbWindUntil = Infinity;
    for (const e of groundIn(battle, unit)) battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.sword_end_atk_scale, 1), type: 'phys', isSkill: true, tags: ['skill'] });
    battle.removeBuff(unit, S2_ATK_KEY);
  };
  /**
   * S1's attack puts qiubai_skill_1[aoe] and the bind on its target. The first bursts as it finishes (ON_BUFF_FINISH): after
   * `duration` s, or at once when the target falls (its buffs end with it).
   * @param {Battle} battle @param {Unit} unit @param {Unit} target
   */
  const s1Hit = (battle, unit, target) => {
    const dur = num(bb.duration, 2), seq = unit.deploySeq;
    const burst = () => {
      if (!unit.alive || unit.deploySeq !== seq) return;
      const x = target.x, y = target.y; // (a fallen target keeps its last position)
      battle.fx('aoe', { x, y, id: unit.id });
      for (const e of battle.foesInRadius(x, y, S1_AOE_RADIUS, true)) { // 中点判定; AOEDamage `_attackType` SPLASH, the target's own too
        if (e.alive && !e.s.flags.untargetable) battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.aoe_scale, 1), type: 'arts', isSkill: true, isSplash: true, tags: ['skill'] });
      }
    };
    battle.addBuff(target, { key: S1_AOE_KEY, duration: dur, source: unit, onExpire: burst, onRemove: burst });
    battle.applyStatus(target, 'bind', { duration: dur, source: unit });
  };
  /** @type {Record<string, KitSkill>} */
  const skills = {
    // S1 留羽 (attack SP): the next attack binds its target `duration` s; when that ends the target and the enemies
    // near it take aoe_scale × ATK arts. Both are the attack's `_activeBuffs`, on before its damage (s1Hit below)
    skchr_qiubai_1: { kind: 'instant', attack: {} },
    // S2 承影 (attack SP, 5 s): sword_begin_atk_scale × ATK arts on the ground enemies of the front range at the start,
    // skill range + ATK +atk, ground enemies in range 停顿, sword_end_atk_scale × ATK physical on them at the end. The ATK is
    // qiubai_s_2[atk_buff], given with switch_mode by qiubai_s_2[end_sword_wind]: the first burst has none of it; that buff lasts
    // `sword_end_duration` s (a little less than the skill), and as it finishes it strikes the end burst, then takes the ATK away
    skchr_qiubai_2: {
      kind: 'duration',
      // skchr_qiubai_2 is the sequence sword_split (Skill_2) → switch_mode: no attack before the clip ends, `duration` runs from its end
      castHolds: true,
      durationAfterCast: true,
      castCarriesOn: true,   // `_alsoInterruptCurrentSubAbility` 0: a stun does not stop the sword
      ...(skillGridQ ? { targeting: { rangeGrid: skillGridQ } } : {}),
      // sword_split picks its targets as the cast starts (`_selectTargetTiming` 0) and strikes on the clip's OnAttack, with its own 停顿
      onStart({ battle, unit }) { unit.mem.qbSplit = groundIn(battle, unit); unit.mem.qbMode = false; },
      onStrike({ battle, unit, skill }) {
        skill.castHit();
        battle.fx('sword', { x: unit.x, y: unit.y, id: unit.id });
        for (const e of unit.mem.qbSplit ?? []) {
          if (!e.alive) continue;
          battle.applyStatus(e, 'sluggish', { duration: SPLIT_SLUGGISH, source: unit });   // (`_activeBuffs`: before the damage)
          battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.sword_begin_atk_scale, 1), type: 'arts', isSkill: true, tags: ['skill'] });
        }
        unit.mem.qbSplit = null;
      },
      // switch_mode comes as the clip ends: the S2 mode's 停顿 (Body/GeneralAbilities) and the closing qiubai_s_2[end_sword_wind] are that buff's
      onCastEnd({ battle, unit }) {
        unit.mem.qbMode = true;
        unit.mem.qbWindUntil = battle.time + num(bb.sword_end_duration, 4.88);
        battle.addBuff(unit, { key: S2_ATK_KEY, mods: { atkPct: num(bb.atk) }, tags: ['skill'] });
      },
      onTick({ battle, unit }) {
        if (!unit.mem.qbMode) return;
        if (battle.time >= unit.mem.qbWindUntil - 1e-9) endWind(battle, unit);
        for (const e of groundIn(battle, unit)) battle.applyStatus(e, 'sluggish', { duration: 0.25, source: unit });
      },
      onEnd({ battle, unit, reason }) {
        unit.mem.qbMode = false;
        unit.mem.qbSplit = null;
        if (reason === 'death' || !unit.alive) { unit.mem.qbWindUntil = Infinity; battle.removeBuff(unit, S2_ATK_KEY); } else endWind(battle, unit);
      },
    },
  };
  return {
    skills: {
      ...skills,
      skchr_qiubai_3: {
        kind: 'duration',
        mods: { atkPct: num(bb.atk) },
        targeting: { maxTargets: 1 + extraTargets, ...(skillGrid ? { rangeGrid: skillGrid } : {}) },
        attack: { dmgType: 'arts', dmgMul: () => 1 },
        onStart({ unit }) { unit.mem.qbStack = 0; },
        onAttack({ battle, unit }) {
          const max = Math.floor(num(bb.max_stack_cnt));
          if (unit.mem.qbStack >= max) return;
          unit.mem.qbStack++;
          battle.addBuff(unit, { key: 'qiubai:snow', mods: { aspd: num(bb.attack_speed) * unit.mem.qbStack } });
        },
        onEnd({ battle, unit }) { battle.removeBuff(unit, 'qiubai:snow'); unit.mem.qbStack = 0; },
      },
    },
    talents: crowdCnt > 0 && crowdAs ? [{ install(battle, unit) {
      // the module's hidden talent sits in every mode of hers (the part's validModeIndices names all three): its aura marks
      // each enemy of the attack range as it enters and unmarks it as it leaves, and the count is read again at once — the
      // attack speed starts and ends with the count, no tail (qiubai_e_003_tr[mark] / [self]; docs/rules/diy.md
      // 「모듈 재능의 유닛 모드」)
      battle.on('tick', () => {
        const want = live(unit) && enemiesIn(battle, unit).length >= crowdCnt, has = unit.findBuff('qiubai:crowd');
        if (want && !has) battle.addBuff(unit, { key: 'qiubai:crowd', mods: { aspd: crowdAs } });
        else if (!want && has) battle.removeBuff(unit, 'qiubai:crowd');
      }, { owner: unit });
    } }] : [],
    // 入隙 (qiubai_t_1), 落英 (qiubai_t_2) and both modules' graphs are her own buffs' ON_CALCULATE_DAMAGE with no filter: every
    // damage of hers calculated with that event — her attacks, S1's burst, both strikes of S2 —, before it lands and whatever
    // the target does with it (docs/rules/sim.md 「타격의 버프는 그 피해보다 먼저 붙는다」 치우바이). That is a bond's or an item's
    // 附加伤害 too; her own is attack type ADDITION as well ('addition'), which those riders skip: neither answers the other
    // without end (docs/rules/diy.md 「부가 대미지 되먹임」)
    install(battle, unit) {
      if (selectedSkill(chess, def) === 'skchr_qiubai_1') {
        onHitBy(battle, unit, ({ target, dmg }) => { if (dmg.isAttack && dmg.isSkill && target.alive) s1Hit(battle, unit, target); }, 50, true);
      }
      let hitOnce = new WeakSet();   // qiubai_e_003_t[mark]: a buff derived from her talent's, gone when she leaves
      battle.on('deploy', ({ unit: u }) => { if (u === unit) hitOnce = new WeakSet(); }, { owner: unit });
      onHitBy(battle, unit, ({ target, dmg }) => {
        if (dmg.noCalc || !target.alive) return;
        if (firstBind > 0 && !hitOnce.has(target)) { // 落英 (module): first hit on an enemy
          hitOnce.add(target);
          battle.applyStatus(target, 'bind', { duration: firstBind, source: unit });
        } else if (num(t1.prob) > 0 && battle.rng() < num(t1.prob)) battle.applyStatus(target, 'bind', { duration: num(t1.duration), source: unit }); // 落英
        // 入隙 looks 0.1 s after the hit, so the 落英 bind of the same hit counts: the official qiubai_t_1 (module
        // qiubai_e_002_t) puts a 0.1 s buff on the target and checks 停顿 / 束缚 when it finishes (ON_BUFF_FINISH)
        if (gapScale > 0) battle.after(GAP_WAIT, () => {
          if (!target.alive || !unit.alive) return;
          const slug = !!target.findBuff('sluggish'), bind = !!(target.findBuff('bind') || target.s.flags.bind);
          if (slug || bind) battle.dealDamage(unit, target, { amount: unit.s.atk * gapScale * (slug && bind ? bothMul : 1), type: 'arts', noCalc: true, tags: ['talent', 'addition'] });   // (DamageViaAttr)
        }, { owner: unit });
      }, 0, true);
      // (qiubai_e_002_tr: DamageViaAttr; the cancel of a 无敌 / 沉睡 target takes it as well)
      if (modArts > 0) onDamagedOrVoid(battle, unit, (c) => {
        if (c.source !== unit || !c.dmg || c.dmg.noCalc || !c.target.alive || c.target.side !== 'enemy') return;
        battle.dealDamage(unit, c.target, { amount: unit.s.atk * modArts, type: 'arts', noCalc: true, tags: ['module', 'addition'] });
      }, { invulnerable: false });
    },
  };
}

/** @type {KitFns} */
export default {
  char_4082_qiubai: qiubai,
};
