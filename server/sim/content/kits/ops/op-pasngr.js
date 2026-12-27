// server/sim/content/kits/ops/op-pasngr.js — 异客 (char_472_pasngr) kit, tier 6.
// Conventions of the tier-6 kits: ../shared/tier6.js; kit contract and rules: ../README.md.

import { absoluteRangeKeys, canTargetEnemy } from '../../../targeting.js';
import { CHAIN_RADIUS } from '../../../constants.js';
import { bodyDist, bodyInRange } from '../../../body.js';
import { num, bv, tbb, live, ANY, enemiesIn, batOf, N4, aura } from '../shared/tier6.js';
import { powi } from '../../../detmath.js';
import { attachPulses, stopSteps } from '../../../projectiles.js';
/** @import { KitFns, KitFn, KitSkill } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

// ------------------------------------------------------------------------------------------------------------------
// 异客 chess_char_6_05 (链术师) — S3 辉煌裂片; 机理分析; 孤卒

/** S3 雷暴区域: PRTS 备注 「以其判定中心所在格为中心生成一个x-1的雷暴区域」 — range x-1 (range_table: the diamond of radius 2,
 *  13 tiles) around the tile of the target's centre (GitHub #322, PR #329). Until 0.2.2 a 1.5-tile circle around the
 *  target's exact position [ASSUMED]. The chain of each strike bounces on its own radius, inside or outside the zone. */
const STORM_GRID = Object.freeze([[2, 0], [1, -1], [1, 0], [1, 1], [0, -2], [0, -1], [0, 0], [0, 1], [0, 2], [-1, -1], [-1, 0], [-1, 1], [-2, 0]]);
/** S3's storm stops `projectile_delay_time` + this after it reached (projectile_chr_pasngr_s3 AttachToTarget `_extraDelayTime`). */
const STORM_EXTRA = 0.3;
/** The storm fx's ring radius (tiles): the diamond's reach — drawn only, the zone is STORM_GRID. */
const STORM_FX_RADIUS = 2;

/** @type {KitFn} */
function pasngr(bb, chess, def) {
  const t0 = tbb(def, 0), t1 = tbb(def, 1), tb = def?.traitBb || {};
  const skillGrid = def?.skill?.rangeGrid?.length ? def.skill.rangeGrid : null;
  /** @param {Battle} battle @param {Unit} unit @param {Unit | null} first @param {number} scale */
  const strike = (battle, unit, first, scale) => {
    const ch0 = unit.profile?.chain || { count: 4, falloff: 0.15, radius: CHAIN_RADIUS };
    // elite module (电磁调节器) upgrades the skill's chain too: skill@chain.atk_scale / skill@sluggish
    const ch = { ...ch0, falloff: tb['skill@chain.atk_scale'] != null ? 1 - num(tb['skill@chain.atk_scale']) : num(ch0.falloff, 0.15) };
    const count = Math.max(1, Math.floor(num(bb['chain.max_target'], ch.count || 4)));
    const slug = num(tb['skill@sluggish'], num(bb.sluggish, ch.sluggish ?? 0));
    const hit = new Set();
    let prev = first, from = null;
    for (let i = 0; i < count && prev; i++) {
      hit.add(prev.id);
      // drawn only: `i` = the hop of this strike (0 = the unit the storm struck), `from` = the unit the hop leaves
      battle.fx('lightning', { x: prev.x, y: prev.y, id: prev.id, src: unit.id, i, ...(from ? { from: from.id } : {}) });
      from = prev;
      if (slug > 0) battle.applyStatus(prev, 'sluggish', { duration: slug, source: unit });   // (skchr_pasngr_3 `_activeBuffs`: before the damage)
      battle.dealDamage(unit, prev, { amount: unit.s.atk * scale * powi(1 - num(ch.falloff, 0.15), i), type: 'arts', isSkill: true, isAttack: true, expect: { cached: unit.s.atk }, tags: ['skill', 'storm'] });
      let best = null, bd = Infinity;
      for (const x of battle.foesInRadius(prev.x, prev.y, ch.radius || CHAIN_RADIUS)) {
        if (hit.has(x.id) || !canTargetEnemy(unit, x, ANY)) continue;
        const d = bodyDist(x, prev.x, prev.y);
        if (d < bd - 1e-9) { bd = d; best = x; }
      }
      prev = best;
    }
  };
  // the chain of her profile (trait / module: bounce count, falloff, 停顿) with skill overrides
  /** @param {Unit} unit @param {Record<string, number>} o */
  const chainOf = (unit, o) => ({ ...(unit.profile?.chain || { count: 4, falloff: 0.15, radius: CHAIN_RADIUS, sluggish: 0.5 }), ...o });
  /** @type {Record<string, KitSkill>} */
  const skills = {
    // S1 电能之触: next attack at atk_scale × ATK, bouncing over max_target enemies with a sluggish-s 停顿 (the module's
    // skill@pasngr_s_1.chain.atk_scale sets its falloff)
    skchr_pasngr_1: {
      kind: 'instant',
      attack: { atkScale: bv(bb, 'atk_scale', 1) },
      onStart({ unit, skill }) {
        /** @type {Record<string, number>} */
        const o = { count: Math.max(1, Math.floor(bv(bb, 'max_target', 4))), sluggish: bv(bb, 'sluggish', 0.5) };
        if (tb['skill@pasngr_s_1.chain.atk_scale'] != null) o.falloff = 1 - num(tb['skill@pasngr_s_1.chain.atk_scale']);
        skill.spec.attack.chain = chainOf(unit, o);
      },
    },
    // S2 聚焦指令: range +1, ATK +atk, base attack time ×0.7/×0.6 (akdata: 乘算负数), bounces raised to attack@max_target
    skchr_pasngr_2: {
      kind: 'duration',
      mods: { atkPct: num(bb.atk), batPct: batOf(bb.base_attack_time, def, true) },
      targeting: { rangeExtend: num(bb.ability_range_forward_extend) },
      attack: {},
      onStart({ unit, skill }) { skill.spec.attack.chain = chainOf(unit, { count: Math.max(1, Math.floor(num(bb['attack@max_target'], 5))) }); },
    },
  };
  return {
    skills: {
      ...skills,
      skchr_pasngr_3: {
        kind: 'charges',
        // the target as the cast starts (`_selectTargetTiming` 0), the storm at the OnAttack frame of Skill_3 (the skin's Skill3)
        onStart({ battle, unit }) {
          const keys = skillGrid ? absoluteRangeKeys(skillGrid, unit.tileR, unit.tileC, unit.dir, unit.s.rangeExtend) : unit.rangeKeys;
          const cands = enemiesIn(battle, unit, keys);
          unit.mem.pasngrTgt = cands.length ? cands.reduce((a, b) => (b.hp > a.hp ? b : a)) : null;
        },
        onStrike({ battle, unit, skill }) {
          const tgt = unit.mem.pasngrTgt;
          unit.mem.pasngrTgt = null;
          // the target down by the strike: no storm — the ability ends for want of a target (`AbilityStandard.OnSpellStart`:
          // none of its cast targets alive, and it allows none) and the skill gives its cost back as a forced SP modifier
          // (CastSkill `_recoverSpIfNoTarget`; docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 SP 지급)
          if (!tgt?.alive) { skill.strikeNoTarget(); return; }
          const dur = num(bb.projectile_delay_time, num(bb.duration, 4)), iv = Math.max(0.1, num(bb.interval, 0.5)), scale = num(bb.atk_scale, 1);
          const seq = unit.deploySeq, at = { x: tgt.x, y: tgt.y };
          /** @type {number[]} */
          let zoneKeys = [];
          // projectile_chr_pasngr_s3 (docs/rules/sim.md 「투사체가 닿고 멈추는 때」): it reaches the target in the next step, its
          // ChainLightningHitBehaviour waits its first period (`_waitFirstPeriod`) and starts each over from the whole `interval`
          // (`_ignoreSmallEps`: 15 turns for 0.5 s, 8 strikes), and it stops STORM_EXTRA later than its time, or as she leaves the field
          // (`_stopWhenSourceInvalid`)
          attachPulses(battle, unit, at, null, {
            every: iv, wait: true, eps: true, source: true, turns: 1 + stopSteps(dur + STORM_EXTRA),
            onReach() {
              // 判定中心所在格: the tile of the target's centre as it reaches (the rounding of body.js posKey); fixed from then on
              if (tgt.alive) { at.x = tgt.x; at.y = tgt.y; }
              const cx = Math.round(at.x), cy = Math.round(at.y);
              zoneKeys = absoluteRangeKeys(STORM_GRID, cy, cx, 1, 0);
              battle.fx('storm', { x: cx, y: cy, id: unit.id, duration: dur, r: STORM_FX_RADIUS });
            },
          }, () => {
            if (!live(unit) || unit.deploySeq !== seq) return true;
            const zone = enemiesIn(battle, unit, zoneKeys);   // every enemy she can select whose body is on the 13 tiles
            const e = battle.rng.pick(zone);
            if (e) strike(battle, unit, e, scale);
            return false;
          });
        },
      },
    },
    talents: [
      { install(battle, unit) { // 机理分析
        const thr = num(t0.hp_ratio, 0.8), ds = bv(t0, 'damage_scale', 1), dur = bv(t0, 'duration', 3);
        // (visible: pasngr_t_1[enhance] carries overrideEffectKey pasngr_beidong_buff_01 — render/fxstatus.js KEY_FX)
        const key = `pasngr:enhance:${unit.id}`;
        battle.on('hit', (ctx) => {
          const t = ctx.target;
          if (ctx.source !== unit || !t || t.side !== 'enemy' || ctx.dmg.type === 'element') return;
          if (ctx.dmg.isAttack && t.hpRatio >= thr - 1e-9) battle.addBuff(t, { key, duration: dur, refresh: 'replace', source: unit, visible: true });
        }, { owner: unit, calc: true }); // pasngr_t_1: her attacks' _additiveActiveBuffs
        battle.on('hit', (ctx) => {   // pasngr_t_1[enhance] ON_TAKE_DAMAGE: not on a hit cancelled before
          if (ctx.source === unit && ctx.target?.side === 'enemy' && ctx.dmg.type !== 'element' && ctx.target.findBuff(key)) ctx.dmg.mul *= ds;
        }, { owner: unit });
      } },
      { install(battle, unit) { // 孤卒: no enemy on the 4 surrounding tiles
        const atk = num(t1.atk), spr = num(t1.sp_recovery_per_sec);
        // `visible`: pasngr_t_2[atk_up] carries overrideEffectKey pasngr_beidong_buff_02 (render/fxstatus.js KEY_FX)
        aura(battle, unit, 0.25, () => {
          const near = new Set(absoluteRangeKeys(N4, unit.tileR, unit.tileC, 1, 0));
          if (battle.enemies.some((e) => e.alive && !e.hidden && bodyInRange(e, near))) return;
          battle.addBuff(unit, { key: 'pasngr:lone', mods: { atkPct: atk, spRecoveryFlat: spr }, duration: 0.4, refresh: 'replace', visible: true });
        });
      } },
    ],
  };
}

/** @type {KitFns} */
export default {
  char_472_pasngr: pasngr,
};
