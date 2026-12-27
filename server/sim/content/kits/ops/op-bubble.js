// server/sim/content/kits/ops/op-bubble.js — 泡泡 (char_381_bubble) kit, tier 2.
// Conventions of the tier-2 kits: ../shared/tier2.js; kit contract and rules: ../README.md.

import { num, talentBb, traitBb, byEnemyAttack, onDamagedOrVoid, toggleBuff } from '../shared/tier1.js';
import { onDefaultSkill } from '../shared/tier2.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { DamagedEv } from '../../support/index.js' */

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 2_08 泡泡 “挨打”: stops attacking; DEF +def, taunt +taunt_level, each enemy damage instance received (its attack or not:
  // the official bubble_s_2 / bubble_t_1 fire on ON_TAKE_DAMAGE — tier1 byEnemyAttack) returns atk_scale × DEF phys damage
  // to its source. 尖刺盾: that source gets ATK −atk for `duration` s. Elite module (PRO-X): DEF +def while blocking.
  // S1 防御力强化·β型 (alt, TAKE_DAMAGE from data): DEF +def for its duration; the counter belongs to “挨打” only.
  char_381_bubble: (bb, chess) => {
    const t = talentBb(chess, 0);
    const tb = traitBb(chess);
    const s2 = onDefaultSkill(chess);
    return {
      skills: {
        skchr_bubble_2: { kind: 'duration', mods: { defPct: num(bb.def), taunt: num(bb.taunt_level) }, attack: { noAttack: true } },
        'skcom_def_up[2]': { kind: 'duration', mods: { defPct: num(bb.def) } },
      },
      talents: [{ install(battle, unit) {
        // bubble_t_1 (VertifyTarget → CreateBuff on the attacker) and bubble_s_2 (IsDamage → IfDamageTargetSide → the counter)
        // are ON_TAKE_DAMAGE graphs with no FilterDamageModifer: they run on a hit cancelled at her too — dodged, 无敌 / 沉睡,
        // 限伤 (Entity.OnTakeDamage runs every buff's ON_TAKE_DAMAGE after the cancel) — so the same on her 'voidHit'
        /** @param {DamagedEv} ctx a `damaged` one, or a 'voidHit' one (no amount) */
        const struck = (ctx) => {
          if (!byEnemyAttack(ctx) || !unit.alive) return;
          const src = /** @type {Unit} */ (ctx.source); // byEnemyAttack: an enemy's attack
          if (s2 && unit.skill?.active && src.alive) {
            // (DamageViaAttr of her DEF; its CreateEffect follows with no AlwaysNext — none when the attacker dodges it)
            const landed = battle.dealDamage(unit, src, { amount: unit.s.def * num(bb.atk_scale), type: 'phys', isSkill: true, noCalc: true, tags: ['counter'] }) > 0;
            if (landed) battle.fx('counter', { x: src.x, y: src.y, id: unit.id });
          }
          if (num(t.atk) < 0 && src.alive) {
            battle.addBuff(src, { key: 'bubble:spike', duration: num(t.duration, 5), mods: { atkPct: num(t.atk) }, refresh: 'extend', source: unit });
            battle.hitFx(unit, 'bubble_t_1[atk_down]', unit, num(t.duration, 5), true); // its effect on the attacker (render: the 'dmg' 9th field)
          }
        };
        onDamagedOrVoid(battle, unit, (ctx) => { if (ctx.target === unit) struck(ctx); });
        if (num(tb.def)) toggleBuff(battle, unit, 'bubble:guard', () => unit.blocking.length > 0, { defPct: num(tb.def) });
      } }],
    };
  },
};
