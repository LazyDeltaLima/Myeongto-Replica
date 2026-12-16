// server/sim/content/kits/ops/op-nymph.js — 妮芙 (char_4146_nymph) kit, tier 5; her one kit, also for 盟约's
// hidden tier-6 chess_char_6_10 and 规程's (one kit per operator, keyed by charId).
// Conventions of the tier-5 kits: ../shared/tier5.js; kit contract and rules: ../README.md.

import { hasHp } from '../../../damage.js';
import {
  num, on, inRange, talent, traitBb, maxCharges, mods, selectedId, lazySkills, skillRange, burstSpUp, elementHit,
  burstDamageUp,
} from '../shared/tier5.js';
import { onDamagedOrVoid } from '../shared/tier1.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { HitEv, DamagedEv } from '../../support/index.js' */

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 妮芙 — S2 怵然震爆 (1/2 charges): next attack 270/300 % ATK arts + 4/5 s fear on the target and an equal arts splash
  // (projectile_range), every hit adding 18/22 % of its damage as apoptosis; targets in an apoptosis burst raise T1 to 70/85 %.
  // T1 失魂: hitting an enemy in an apoptosis burst → 40 % ATK elemental damage per second until the burst ends or she leaves
  // (the first tick 0.1 s after the hit; module PRI-Y stage 3: every 0.7 s).
  // T2 窥心钥: an apoptosis burst in range → ATK +2 % (×10); with module 心声 stage 3 any burst on the field, ATK +3 % and
  // ASPD +12 from 10 stacks. Module (elite): ×damage_scale vs enemies in a burst.
  // S1 笞心击 (duration): ATK +; attacks add attack@ep_damage_ratio of their damage as 凋亡损伤 and, on a target in an
  // apoptosis burst, attack@extra_ep_damage_scale × ATK elemental damage. S3 心防溃决 (duration): skill range, ATK +,
  // ASPD +, 2 targets; attacks on a target in an apoptosis burst deal elemental damage (split_atk_scale × ATK, no arts).
  // Module PRI-Y (elite): SP +0.2/s while an enemy in range is in an element burst.
  char_4146_nymph: (bb, chess, def) => {
    const t0 = talent(chess, 0), t1 = talent(chess, 1), tb = traitBb(chess), tm = talent(chess, -1);
    const sid = selectedId(chess, def);
    // 失魂's DoT, the client buff nymph_t_1[ep_damage]: triggerInterval 1.0, waitFirstTriggerInterval false (a tick at once,
    // then every period) — the base talent's blackboard has no `interval`. Module PRI-Y stage 3 (the tier-6 elite; client
    // nymph_e_003_t_1) restates the talent as `nymph_t_1[ep_damage].*` keys, which its listener's CreateBuff strips
    // (stripBlackboardParamsWithBuffKey) onto that buff: 「每0.7秒」 = `nymph_t_1[ep_damage].interval` (Buff.Reset reads bb `interval`)
    const SOUL = 'nymph_t_1[ep_damage].', SOUL_IV = 1;
    const ep = num(bb.ep_damage_ratio, num(bb['attack@ep_damage_ratio'])), skillSoul = num(bb.element_atk_scale);
    const soulBase = num(t0[`${SOUL}element_atk_scale`], num(t0.element_atk_scale)), soulIv = Math.max(0.1, num(t0[`${SOUL}interval`], SOUL_IV));
    /** @param {Unit} unit */
    const soulKey = (unit) => `nymph:soul:${unit.id}`;
    // the effect nymph_talent_buff_01 is the talent path's buff's (nymph_t_1[listener]'s CreateBuff overrideEffectKey): shown
    // (`visible`, render/fxstatus.js KEY_FX 'nymph:soul') while that buff stands — it ends with the burst or with her. The S2's
    // buff (nymph_s_2's CreateBuff names no effect, the template's effectKey is empty) shows none, and after it the talent path
    // starts nothing (CheckContainsBuff)
    /** @param {Battle} battle @param {Unit} unit @param {Unit} e @param {number} scale @param {number} iv @param {boolean} shown */
    const soul = (battle, unit, e, scale, iv, shown) => {
      const burst = /** @type {BuffRec | null} */ (e.findBuff('apoptosisBurst'));
      if (!burst || !(scale > 0)) return;
      const key = soulKey(unit);
      const cur = /** @type {BuffRec | null} */ (e.findBuff(key));
      // a second nymph_t_1[ep_damage] of hers (the S2's over the talent's) joins the same DEFAULT override group, ordered by
      // priority (priorityBBKeys element_atk_scale; a tie keeps the older first): only the first is enabled and only an
      // enabled buff triggers, so a higher scale runs as a new buff — its own period, the first trigger at once — while the
      // older stays disabled (its effect held) until the burst ends; a lower or equal one changes nothing. The kit keeps one
      // record: the new buff replaces it and keeps the older's effect (both end with the burst or with her)
      if (cur && !(scale > num(cur.data.scale))) return;
      /** @param {Unit} x @param {BuffRec} buff */
      const tick = (x, buff) => {
        // ON_BEFORE_EP_BREAK_FINISH ends it; so does her leaving (a derived buff of her talent buff nymph_t_1: the 'death' hook)
        if (!x.findBuff('apoptosisBurst') || !on(unit)) { battle.removeBuff(x, buff); return; }
        elementHit(battle, unit, x, unit.s.atk * num(buff.data.scale), 'nymphSoul', 'apoptosis');
      };
      const b = /** @type {BuffRec | null} */ (battle.addBuff(e, {
        key, duration: Math.max(0.1, burst.timeLeft), interval: iv, data: { scale }, onTick: ({ unit: x, buff }) => tick(x, buff),
        visible: cur ? cur.visible : shown,
      }));
      if (b) tick(e, b);   // waitFirstTriggerInterval false: the first tick as it starts
    };
    return {
      skills: lazySkills({
        skchr_nymph_1: () => ({ kind: 'duration', mods: mods({ atkPct: num(bb.atk) }) }),
        skchr_nymph_3: () => ({
          kind: 'duration', mods: mods({ atkPct: num(bb.atk), aspd: num(bb.attack_speed) }),
          targeting: skillRange(chess, def, { maxTargets: Math.max(1, num(bb['attack@max_target'], 2)) }),
          attack: { atkScale: num(bb['attack@split_atk_scale'], 1) },
        }),
        skchr_nymph_2: () => ({
          kind: maxCharges(chess, def) > 1 ? 'charges' : 'instant',
          attack: {
            atkScale: num(bb.atk_scale, 1), splashRadius: num(bb.projectile_range, 1), // its fixed circle takes projectile_range (docs/rules/diy.md 「투사체 원의 반경」)
            onHit({ battle, unit, target, x, y }) {
              if (target && target.alive) battle.applyStatus(target, 'fear', { duration: num(bb.fear), source: unit });
              battle.fx('aoe', { x, y, id: unit.id, r: num(bb.projectile_range, 1), skill: 'nymph' });
            },
          },
        }),
      }),
      talents: [
        { install(battle, unit) { // 失魂 (+ the skill's apoptosis rider and 70 % upgrade)
          battle.on('damaged', (c) => {
            if (c.source !== unit || c.type === 'element' || c.target.side !== 'enemy' || !c.target.alive || !c.dmg) return;
            // (S1 has no attack override: its attacks are the skill's while it runs)
            const skillAtk = c.dmg.isSkill || (sid === 'skchr_nymph_1' && !!unit.skill?.active);
            // (not on a killing blow: the target is at 0 HP here — no burst on the corpse)
            if (skillAtk && c.dmg.isAttack && ep > 0 && c.amount > 0 && hasHp(c.target)) {
              battle.dealDamage(unit, c.target, { type: 'element', element: 'apoptosis', amount: c.amount * ep, tags: ['skill', 'nymph'] });
            }
            if (!c.dmg.isAttack || !c.target.alive) return;
            const e = c.target;
            // S2 (client nymph_s_2, after the hit's damage and 凋亡): a target in a burst gets the DoT at the skill's scale at once
            if (c.dmg.isSkill && skillSoul > 0) soul(battle, unit, e, skillSoul, SOUL_IV, false);
            // 失魂 (nymph_t_1, ON_BEFORE_TARGET_APPLY_MODIFIER on any attack): a target without her DoT gets a listener
            // (nymph_t_1[listener], one trigger after 0.1 s, a derived buff of her talent) that starts it if the target is then
            // in an apoptosis burst and still without it
            if (!e.findBuff(soulKey(unit))) {
              battle.after(0.1, () => {
                if (on(unit) && e.alive && !e.findBuff(soulKey(unit))) soul(battle, unit, e, soulBase, soulIv, true);
              }, { owner: unit });
            }
          }, { owner: unit });
          // her leaving the field (knocked out, withdrawn) finishes her buffs, so her talent buff's derived DoTs end with it
          // (nymph_t_1[ep_damage] ON_BUFF_START AttachAsDerivedBuffById nymph_t_1, finish with the parent; the S2's too)
          battle.on('death', (c) => {
            if (c.unit !== unit) return;
            for (const x of battle.enemies) battle.removeBuff(x, soulKey(unit));
          }, { owner: unit });
        } },
        { install(battle, unit) { // 窥心钥
          const max = Math.max(1, num(t1.max_stack_cnt, 10));
          // module 心声 stage 3 (the tier-6 elite; talentChanges adds stack_cnt_check): "全场有敌人凋亡损伤爆发时 … 叠至10层后，攻击速度
          // +12" — any burst on the field, and the ASPD comes at stack_cnt_check, not at the cap (with potential the cap is 12;
          // client nymph_e_002_t_2: FilterByBuffStackCount `stack_cnt_check` GE → nymph_e_002_t_2[atk_spd], its [effect] there too)
          const fieldWide = t1.stack_cnt_check != null, aspd = num(t1.attack_speed);
          const at = fieldWide ? Math.max(1, Math.floor(num(t1.stack_cnt_check, max))) : max;
          battle.on('elementBurst', (c) => {
            if (c.element !== 'apoptosis' || c.target.side !== 'enemy' || !on(unit) || (!fieldWide && !inRange(unit, c.target))) return;
            const was = /** @type {BuffRec | null} */ (unit.findBuff('nymph:key'))?.stacks ?? 0;
            const b = battle.addBuff(unit, { key: 'nymph:key', refresh: 'stack', maxStacks: max, mods: { atkPct: num(t1.atk) }, visible: true });
            if (fieldWide && aspd && b && b.stacks >= at) battle.addBuff(unit, { key: 'nymph:keyAspd', refresh: 'keep', mods: { aspd } });
            // nymph_t_2[atk][effect] at max_stack_cnt, the module's at stack_cnt_check (render/fxstatus.js STACK_FX)
            if (b && b.stacks !== was) battle.fx('stacks', { x: unit.x, y: unit.y, id: unit.id, buff: 'nymph:key', n: b.stacks, max: at });
          }, { owner: unit });
        } },
      ],
      install(battle, unit) {
        burstDamageUp(battle, unit, num(tb.damage_scale));
        burstSpUp(battle, unit, 'nymph:module', num(tm.sp_recovery_per_sec));
        if (sid === 'skchr_nymph_1') { // S1: extra elemental damage on burst targets (the 凋亡 rider is T1's `ep`)
          const extra = num(bb['attack@extra_ep_damage_scale']);
          // the S1 attack's `_activeBuffs` nymph_s_1[ep_damage] (ON_BUFF_START: skill on, target in an apoptosis burst) come before
          // its damage and its 凋亡 gauge (Projectile.ActionController.OnHitTarget: _AttachBuffs, then _RunActions), as 折光's 镭射穿凿
          // (op-kaitou.js): the burst is read before the hit, so the hit that sets a burst off has no extra damage
          const hitOf = (/** @type {HitEv | DamagedEv} */ c) => c.source === unit && !!unit.skill?.active && !!c.dmg?.isAttack && c.target?.side === 'enemy';
          battle.on('hit', (c) => { if (hitOf(c)) c.dmg.nymphBurst = !!c.target.findBuff('apoptosisBurst'); }, { owner: unit, priority: 20 });
          // (so a dodged or cancelled hit has it too — 'voidHit' —, not a 无敌 / 沉睡 one's: that cancel takes it as well)
          onDamagedOrVoid(battle, unit, (c) => {
            if (!hitOf(c) || c.type === 'element' || c.type === 'elemental' || !/** @type {Record<string, unknown>} */ (c.dmg).nymphBurst) return;   // hitOf proved an attack's damage
            const e = c.target;
            if (!e.alive || !(extra > 0)) return;
            elementHit(battle, unit, e, unit.s.atk * extra, 'nymphLash', 'apoptosis');
          }, { invulnerable: false });
        }
        if (sid === 'skchr_nymph_3') { // S3: attacks on a burst target become elemental damage
          battle.on('hit', (c) => {
            if (c.source !== unit || !unit.skill?.active || !c.dmg.isAttack || !c.target || !c.target.findBuff('apoptosisBurst')) return;
            if (c.dmg.type !== 'arts' && c.dmg.type !== 'phys') return;
            c.dmg.type = 'elemental';
            c.dmg.element = 'apoptosis';
            c.dmg.canDodge = false;
            (c.dmg.tags ||= []).push('nymphBreak');
            // its S3 attack's FilterEPBreakRecoveryType action: nymph_skill_03_hit_02 on the target (render: the 'dmg' 9th field)
            c.dmg.moment ||= 'char_4146_nymph/Modes/S3/Body/Attack';
          }, { owner: unit, priority: -10, calc: true }); // the S3 attack's own action, before the damage
        }
      },
    };
  },
};
