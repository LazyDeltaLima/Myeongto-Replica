// server/sim/content/kits/ops/op-vendla.js — 刺玫 (char_494_vendla) kit, tier 1.
// Conventions of the tier-1 kits: ../shared/tier1.js; kit contract and rules: ../README.md.

import { num, talentBb, up, byEnemyAttack, alliesInGridOf, skillBbOf, onDamagedOrVoid } from '../shared/tier1.js';
import { professionTakes, PROF_OPERATORS } from '../../../targeting.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { Battle } from '../../../Battle.js' */

/**
 * The allies of her range her talent's and S2 MaxHpMark's selectors take: both carry professionMask 639 (charpack
 * Talents/1 Selector, skchr_vendla_2 MaxHpMark / MaxHpSelector — 공식 클라에서 확인), so operators only: no summon, no device,
 * no walking ally built from an enemy record. @param {Battle} battle @param {Unit} unit
 */
const opsInRange = (battle, unit) => alliesInGridOf(battle, unit).filter((a) => professionTakes(PROF_OPERATORS, a));
/** The one with the highest max HP of them. @param {Battle} battle @param {Unit} unit @returns {Unit | null} */
const topHp = (battle, unit) => opsInRange(battle, unit).sort((a, b) => b.s.maxHp - a.s.maxHp || a.deploySeq - b.deploySeq)[0] ?? null;

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 1_06 刺玫 荆藤庇荫: ATK +atk; the ally with the highest max HP in range gets taunt +taunt_level; whenever that ally is
  // attacked, 刺玫 deals atk_scale × ATK arts to the attacker, and the trait heal of THAT damage (scale × damage) goes to
  // that ally ("并仅对该角色触发刺玫特性"; en "…and activates her Trait on the ally"). Her own attacks keep healing the
  // lowest-HP ally in range — herself included — while the skill runs: client buff vendla_tr heals through the
  // S2TraitHealRange selector (the vendla_s_2 holder) only for a damage whose modifier carries the key vendla_s_2 (the
  // counter, vendla_s_2[extra_damage]), else through TraitHealRange (_excludeOwner 0, 禁疗 excluded). Until 0.2.0 every
  // damage she dealt during the skill healed the protégé, usually at full HP, so she healed nobody (community report of
  // 2026-10-06 「刺玫开技能（装备源石药剂）之后不能治疗」 — her 源石溶剂 drain went unhealed).
  // 土壤基肥改良: the highest-max-HP ally in range receives heal_scale × healing ("受到的治疗效果提升") — never its natural /
  // skill HP regeneration (the 生命回复速度 attribute is "不受治疗加成影响": 宴 分神, 角峰 体能强化; PRTS).
  // Alternate S1 战术咏唱·γ型: ASPD +attack_speed (the trait heal keeps going to the most injured ally in range).
  // Elite module INC-X (heal 60 % of the damage) is the incantation profile of the module trait (TUNE.incantationmedic).
  char_494_vendla: (bb, chess) => {
    const hs = num(talentBb(chess, 0).heal_scale, 1);
    const tauntKey = 'vendla:taunt';
    // the protégé only exists while 荆藤庇荫 runs (mem.protege is set by its onStart only)
    const protege = (/** @type {Unit} */ u) => (u.skill?.active && up(u.mem.protege) && u.mem.protege.findBuff(tauntKey) ? u.mem.protege : null);
    return {
      skills: {
        'skcom_magic_rage[3]': { kind: 'duration', mods: { aspd: num(skillBbOf(chess, 'skcom_magic_rage[3]').attack_speed) } },
        skchr_vendla_2: {
          kind: 'duration', mods: { atkPct: num(bb.atk) },
          // skchr_vendla_2 is the sequence MaxHpMark (Skill) → ActiveBuff: no attack before the clip ends, `duration` runs from its end
          castHolds: true,
          durationAfterCast: true,
          modsAfterCast: true,   // the ATK is ActiveBuff's: a stun in the clip interrupts the sequence before it (`_interruptableSubAbilityIndice` 0)
          // MaxHpMark's vendla_s_2[self] comes on its ON_SPELL_ON, the clip's OnAttack: it picks the ally then and holds `duration` s from there,
          // so the taunt and the counter end a little before the skill does. MaxHpMark itself is cast at the ally picked as the cast starts
          // (`_selectTargetTiming` 0, no `_allowNoTarget`): that one gone before the frame, it ends there without the buff and the group goes
          // on to ActiveBuff at once (`_alwaysNext`) — the ATK alone (skills.js strikeNoTarget)
          onStart({ battle, unit, skill }) { skill.castPick = topHp(battle, unit); },
          onStrike({ battle, unit, skill }) {
            unit.mem.protege = null;
            if (skill.castPick && !skill.castPick.alive && skill.strikeNoTarget()) return;
            const p = unit.mem.protege = topHp(battle, unit);
            if (!p) return;
            battle.addBuff(p, { key: tauntKey, duration: skill.duration, mods: { taunt: num(bb.taunt_level, 1) }, visible: true, source: unit });
            battle.fx('taunt', { x: p.x, y: p.y, id: p.id });
          },
          onEnd({ battle, unit }) {
            if (unit.mem.protege) battle.removeBuff(unit.mem.protege, tauntKey);
            unit.mem.protege = null;
          },
        },
      },
      trait: {
        // 咒愈师 trait: EVERY damage she deals heals an ally for 50 % of it (professions.js `installIncantation`,
        // buff_template_data `vendla_tr` = ON_AFTER_OUTPUT_DAMAGE): the lowest-HP ally in range (herself included) — the
        // S2 counter's damage names her protégé instead (`traitAlly`, talent install below), skill running or not
        install(battle, u) {
          battle.on('damaged', (c) => {
            const t = c.target;
            if (c.source !== u || !u.alive || !t || t.side !== 'enemy' || !(c.amount > 0)) return;
            if (c.type === 'element' || c.type === 'elemental') return;
            const ally = (c.dmg && c.dmg.traitAlly) || battle.lowestHpAllyInRange(u);
            // moment 'trait': vendla_tr[heal]'s effect on the ally it heals (render/fx/kitofficial.js `hit`)
            if (ally) battle.heal(u, ally, c.amount * (u.profile.healRatio ?? 0.5), { tags: ['incantation'], moment: 'trait' });
          }, { owner: u });
        },
      },
      talents: [{ install(battle, unit) {
        // vendla_s_2 is ON_TAKE_DAMAGE without a FilterDamageModifer: a hit cancelled at her protégé strikes back too
        onDamagedOrVoid(battle, unit, (ctx) => {
          const p = protege(unit);
          if (!p || ctx.target !== p || !byEnemyAttack(ctx) || !/** @type {Unit} */ (ctx.source).alive || !unit.canAct) return;
          // "并仅对该角色触发刺玫特性": this counter damage is healed by the trait (install above) for the protégé — the
          // damage instance names her, so no separate heal here (it would double)
          battle.dealDamage(unit, /** @type {Unit} */ (ctx.source), { amount: unit.s.atk * num(bb.atk_scale), type: 'arts', isSkill: true, canDodge: false, tags: ['counter'], traitAlly: p });
          battle.fx('counter', { x: /** @type {Unit} */ (ctx.source).x, y: /** @type {Unit} */ (ctx.source).y, id: unit.id, k: 'vendla:s2' }); // vendla_s_2[extra_damage]'s audioSignal, on the attacker
        });
        if (hs !== 1) {
          let cacheT = -1, top = /** @type {Unit | null} */ (null);
          battle.on('heal', (ctx) => {
            if (!up(unit) || ctx.opts?.regen) return;
            if (cacheT !== battle.time) {
              cacheT = battle.time;
              top = topHp(battle, unit);
            }
            if (ctx.target === top) ctx.amount *= hs;
          }, { owner: unit });
        }
      } }],
    };
  },
};
