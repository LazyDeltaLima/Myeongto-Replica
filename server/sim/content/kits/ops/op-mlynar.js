// server/sim/content/kits/ops/op-mlynar.js — 玛恩纳 (char_4064_mlynar) kit, tier 5.
// Conventions of the tier-5 kits: ../shared/tier5.js; kit contract and rules: ../README.md.

import {
  num, on, inRange, talent, skillGrid, batPct, mods, hasPower, isOp, selectedId, lazySkills, skillRange, leaderOf,
  whileOn, permBuff,
} from '../shared/tier5.js';
import { byEnemyAttack, onDamagedOrVoid } from '../shared/tier1.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { Profile } from '../../../professions.js' */
/** @import { HitEv, DamagedEv } from '../../support/index.js' */

/** 玛恩纳 游侠 "周围存在3名及以上敌人" radius (8-neighbourhood). */
const AROUND_RADIUS = 1.5;
/** @param {Unit} u */
const isKazimierz = (u) => hasPower(u, 'kazimierz');

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 玛恩纳 — librator (ramp to +200 % ATK while idle). S3 未照耀的荣光 (26 s, CUSTOM_RANGE): skill range, trait ×2, 5
  // targets at 125/150 % ATK phys, air units too (PRTS 备注 "※可对空"; player report B4 after 0.1.0: on a flying wave the
  // cast hit nothing for 26 s); enemies in range take +10/11 % of his ATK true damage from every Kazimierz attack. Per
  // PRTS 备注 the trait bonus drops by 10 % (per_kill_reduce, absolute: +400 % → +390 %) for each enemy knocked out by
  // his own attack (or the damage it carries — not 无动于衷's reflection, not a mark another operator's attack set off),
  // settled after that attack, never below +0 %. T1 游侠: ×1.1 ATK on attacks (×1.15 and −15 % damage taken with ≥3
  // enemies around). T2 无动于衷: taunt +1, Kazimierz ops reflect 15 % of his ATK as true damage when an enemy damages them.
  // S1 未声张的怒火 (duration, SEARCH): attacks attack@atk_scale × ATK, DEF +. S2 未宽解的悲哀 (duration): skill range,
  // BAT +0.3 s, attacks attack@atk_scale × ATK twice; a kill of his own attacks during the skill keeps the trait ramp
  // when it ends. S1 / S2 have no 对空 note: ground only, like his trait. S2's data rule is the 解放者 row's SEARCH (an
  // enemy in his initial range; the owner's ACTIVE_RANGE widening to the 2-3 of 2026-10-05 ended with maintainer decision
  // 2026-10-11, the client AutoChessBattleTrigger).
  char_4064_mlynar: (bb, chess, def) => {
    const t0 = talent(chess, 0), t1 = talent(chess, 1);
    const sid = selectedId(chess, def);
    const up = num(bb.trait_up, 1), perKill = num(bb.per_kill_reduce);
    // S3: the trait bonus = ramp × trait_up + per_kill_reduce × kills, ≥ 0 — the trait's own ramp buff stays, the
    // difference goes into `mlynar:traitUp` (negative once the kills take the bonus below the ramp)
    /** @param {Battle} battle @param {Unit} unit */
    const applyUp = (battle, unit) => {
      const ramp = num(unit.trait.ramp);
      const extra = unit.mem.mlyUp ? Math.max(0, ramp * up + perKill * num(unit.mem.mlyKills)) - ramp : 0;
      if (extra) battle.addBuff(unit, { key: 'mlynar:traitUp', mods: { atkPct: extra } });
      else battle.removeBuff(unit, 'mlynar:traitUp');
    };
    /**
     * "仅自身普通攻击（与该次攻击附带的伤害）击倒非角色类单位" (PRTS S2 / S3 备注): `onKill(victim)` for each enemy he
     * knocks out, while his skill runs, that his current attack hit (or the mark it set off, tagged 'mlynarOwn') — so a
     * kill by the damage that attack carries (天马之枪, the 卡西米尔 bond's true damage, the mark) counts too, in any
     * hook order; `onAttack()` after each of his attacks ("加成降低于当次攻击后统一结算"), which also closes the set.
     * The target is taken at `hit` as well: 天马之枪's 无来源 rider lands before the instance that carries it and may knock
     * the enemy out first. 无动于衷's reflection and a mark another operator's attack set off happen outside his attack:
     * never counted.
     * @param {Battle} battle @param {Unit} unit @param {(victim: Unit) => void} onKill @param {(() => void) | null} [onAttack]
     */
    const ownKills = (battle, unit, onKill, onAttack = null) => {
      const hit = new Set();
      const take = (/** @type {HitEv | DamagedEv} */ c) => {
        if (c.source === unit && (c.dmg?.isAttack || (c.dmg?.tags || []).includes('mlynarOwn'))) hit.add(c.target);
      };
      battle.on('hit', take, { owner: unit, priority: 1000 });
      battle.on('damaged', take, { owner: unit, priority: 1000 });
      battle.on('kill', (c) => { if (c.killer === unit && hit.has(c.victim) && c.victim.side === 'enemy' && unit.skill?.active) onKill(c.victim); }, { owner: unit });
      battle.on('attack', (c) => { if (c.attacker !== unit) return; hit.clear(); if (onAttack) onAttack(); }, { owner: unit });
    };
    return {
      skills: lazySkills({
        skchr_mlynar_1: () => ({ kind: 'duration', mods: mods({ defPct: num(bb.def) }), attack: { atkScale: num(bb['attack@atk_scale'], 1) } }),
        skchr_mlynar_2: () => ({
          kind: 'duration', mods: mods({ batPct: batPct(bb.base_attack_time, chess) }),
          targeting: skillRange(chess, def),
          attack: { atkScale: num(bb['attack@atk_scale'], 1), hits: 2 },
        }),
        skchr_mlynar_3: () => ({
          kind: 'duration',
          targeting: { ...(skillGrid(chess, def) ? { rangeGrid: skillGrid(chess, def) } : {}), canHitFly: true },
          attack: { atkScale: num(bb['attack@atk_scale'], 1), maxTargets: Math.max(1, num(bb['attack@max_target'], 1)) },
          onStart({ battle, unit }) {
            unit.mem.mlyUp = true; unit.mem.mlyKills = 0; unit.mem.mlyPending = 0;
            applyUp(battle, unit);
            battle.fx('aoe', { x: unit.x, y: unit.y, id: unit.id, r: 2, skill: 'mlynar' });
          },
          onEnd({ battle, unit }) { unit.mem.mlyUp = false; unit.mem.mlyPending = 0; battle.removeBuff(unit, 'mlynar:traitUp'); },
        }),
      }),
      trait: { dmgMul: (b, u) => (num(u.mem.mlyNear) >= num(t0.cnt, 3) ? num(t0.atk_scale_up, 1) : num(t0.atk_scale_base, 1)) },
      talents: [
        { install(battle, unit) { // 游侠
          const dr = num(t0.damage_resistance);
          whileOn(battle, unit, 0.2, () => {
            unit.mem.mlyNear = battle.foesInRadius(unit.x, unit.y, AROUND_RADIUS).length;
            if (dr > 0 && unit.mem.mlyNear >= num(t0.cnt, 3)) battle.addBuff(unit, { key: 'mlynar:ranger', duration: 0.3, mods: { dmgTakenMul: 1 - dr } });
          });
        } },
        { install(battle, unit) { // 无动于衷
          permBuff(battle, unit, 'mlynar:unmoved', { taunt: num(t1.taunt_level) });
          const scale = num(t1.atk_scale);
          if (!(scale > 0)) return;
          onDamagedOrVoid(battle, unit, (c) => {
            const a = c.target, src = /** @type {Unit} */ (c.source);   // byEnemyAttack (before src.alive below) is false without one
            // the official mlynar_t_2[inverse] (ON_TAKE_DAMAGE, InverseDamage from an enemy source): every enemy damage instance
            // a Kazimierz operator takes, not its attacks only (tier1 byEnemyAttack) — one it dodges, cancels or takes as 无敌 /
            // 沉睡 too ('voidHit': the node's `_filterModifierCancelled` is off)
            if (a.side !== 'ally' || !isOp(a) || !isKazimierz(a) || !byEnemyAttack(c) || !src.alive) return;
            if (!on(unit) || leaderOf(battle, unit) !== unit) return;
            battle.dealDamage(unit, src, { amount: unit.s.atk * scale, type: 'true', canDodge: false, noCalc: true, tags: ['talent', 'reflect'] });   // (its `_skipSourceEvent`)
          });
        } },
      ],
      install(battle, unit) {
        if (sid === 'skchr_mlynar_2') {
          // 技能期间若击倒敌人，技能结束时特性效果不重置: the librator trait resets the ramp on skillEnd (priority 0) —
          // remember it before and put it back after
          battle.on('skillStart', (c) => { if (c.unit === unit) unit.mem.mlyKeep = false; }, { owner: unit });
          ownKills(battle, unit, () => { unit.mem.mlyKeep = true; });
          battle.on('skillEnd', (c) => {
            if (c.unit === unit) unit.mem.mlyRamp = unit.mem.mlyKeep && c.reason !== 'death' ? num(unit.trait.ramp) : null;
          }, { owner: unit, priority: 100 });
          battle.on('skillEnd', (c) => {
            if (c.unit !== unit || unit.mem.mlyRamp == null) return;
            unit.trait.ramp = unit.mem.mlyRamp;
            unit.mem.mlyRamp = null;
            if (!(/** @type {number} */ (unit.trait.ramp) > 0 && unit.alive)) return;
            battle.addBuff(unit, { key: 'trait:libratorRamp', mods: { atkPct: unit.trait.ramp }, visible: true });
            // the kept stacks keep their effects (mlynar_s_cast finishes only [killmark]; professions.js installLibrator)
            const pf = /** @type {Profile} */ (unit.profile), n = Math.round(/** @type {number} */ (unit.trait.ramp) / ((pf.rampMax ?? 2) / (pf.rampTime ?? 40)));
            battle.fx('stacks', { x: unit.x, y: unit.y, id: unit.id, buff: 'trait:libratorRamp', n, max: pf.rampTime ?? 40, ...(pf.rampMid > 0 ? { mid: pf.rampMid } : {}) });
          }, { owner: unit, priority: -100 });
        }
        if (sid && sid !== 'skchr_mlynar_3') return;
        ownKills(battle, unit, () => { unit.mem.mlyPending = num(unit.mem.mlyPending) + 1; }, () => {
          if (!unit.mem.mlyPending || !unit.mem.mlyUp) return;
          unit.mem.mlyKills = num(unit.mem.mlyKills) + unit.mem.mlyPending;
          unit.mem.mlyPending = 0;
          applyUp(battle, unit);
        });
        const extra = num(bb.atk_scale);
        if (!(extra > 0)) return;
        // mlynar_s_3[aura] (ON_TAKE_DAMAGE on the enemy) filters with `_filterModifierCancelled` off: a dodged or cancelled
        // attack gets the true damage too ('voidHit'); a 无敌 / 沉睡 enemy's cancel takes that damage as well
        onDamagedOrVoid(battle, unit, (c) => {
          const src = c.source, e = c.target;
          if (!src || src.side !== 'ally' || !isOp(src) || !isKazimierz(src) || !c.dmg?.isAttack || c.type === 'element') return;
          if (e.side !== 'enemy' || !e.alive || !unit.skill?.active || !on(unit) || !inRange(unit, e)) return;
          const tags = src === unit ? ['skill', 'mlynarMark', 'addition', 'mlynarOwn'] : ['skill', 'mlynarMark', 'addition'];
          battle.dealDamage(unit, e, { amount: unit.s.atk * extra, type: 'true', canDodge: false, isSkill: true, noCalc: true, tags });   // (DamageViaAttr)
        }, { invulnerable: false });
      },
    };
  },
};
