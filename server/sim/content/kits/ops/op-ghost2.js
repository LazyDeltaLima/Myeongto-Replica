// server/sim/content/kits/ops/op-ghost2.js — 归溟幽灵鲨 (char_1023_ghost2) kit, tier 5.
// Conventions of the tier-5 kits: ../shared/tier5.js; kit contract and rules: ../README.md.

import {
  num, talent, traitBb, skillGrid, batPct, mods, isAbyssal, isOp, selectedId, lazySkills,
} from '../shared/tier5.js';
import { aura, deckBuff, gridKeys } from '../shared/tier3.js';
import { DOLL_SWITCH } from '../../../professions.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Unit } from '../../../units.js' */

/**
 * The sounds of her switches (docs/rules/audio.md 「키트가 사건에 싣는 소리 키」): ghost2_switchend[audio] as the switch's first
 * clip ends, half of DOLL_SWITCH (Die2Stand / Die2Normal BuffAfterAffecting); ghost2_standin[switch], a buff of the Stand mode
 * itself, as the switch ends, held until she leaves the <替身> (its ctrlStop bank fades it out in 0.8 s).
 */
const TO_DOLL = Object.freeze({ k: [['ghost2:stand', DOLL_SWITCH / 2]], khold: ['ghost2:standin', DOLL_SWITCH, 0.8], kcut: 1 });
const TO_SELF = Object.freeze({ k: [['ghost2:normal', DOLL_SWITCH / 2]], kcut: 1 });

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 归溟幽灵鲨 — dollkeeper (professions.js installDollkeeper: the 替身 form, its switch animations, 阻回). Her <替身> makes
  // no normal attack (PRTS 特性备注 "<替身>不进行普通攻击") and so casts no skill (kit trait `dollNoAttack`).
  // S2 生存的渴望 (15/17 s): ATK/ASPD +, HP never below 1 (PRTS 备注: 不死 — a lethal hit does not switch her meanwhile);
  // when it ends she switches to the 替身 at once (PRTS 修正 "技能结束后立刻切换为<替身>", the text's 视为被击倒: no lethal
  // HP loss, so no 不死 / 复活 effect takes it). T1 拥抱自我: the 替身 slows nearby enemies −40 % and deals 40 % ATK
  // arts/s to them (PRTS 备注 "伤害与减速不可对空": ground enemies only) — once it fights (not during its switch
  // animation). Both are one buff of an aura (official client: the Stand mode's Talents/1 AuraAbility, ghost2_t_1[stand]): on each
  // selectable ground enemy that enters, one per 归溟幽灵鲨, its damage 0.9 s after it is on and then each second, gone as the enemy
  // or the 替身's mode leaves. T2 阿戈尔的深邃: Abyssal Hunters in the team max HP +20 %. Module (elite): substitute ATK +15 % (the engine's
  // 'trait:standin' from `dollMods`, as the mode comes: professions.js installDollkeeper).
  // S1 生存的技巧 (duration): swaps HP ratios with the other operator of the skill area (周围) with the lowest HP ratio,
  // ATK +. S3 生存的重压 (duration): BAT +1 s, hits every blocked enemy, ATK +, max HP +; an attacked enemy whose HP ratio
  // is ≥ hers takes attack@atk_scale_ex × ATK phys more, otherwise she loses attack@hp_ratio of her max HP.
  // Module PUM-Y (elite): substitute max HP +20 %.
  char_1023_ghost2: (bb, chess, def) => {
    const t0 = talent(chess, 0), t1 = talent(chess, 1), tb = traitBb(chess);
    const sid = selectedId(chess, def);
    const aroundGrid = chess?.trait?.rangeGrid ?? [[1, -1], [1, 0], [1, 1], [0, -1], [0, 0], [0, 1], [-1, -1], [-1, 0], [-1, 1]];
    return {
      skills: lazySkills({
        skchr_ghost2_1: () => ({
          kind: 'duration', mods: mods({ atkPct: num(bb.atk) }),
          castHolds: true,   // ghost2_s_1 holds her in the mode Empty with ExchangeHp's Skill_1 for 1 s, then the mode S1; `duration` runs from the cast
          onStart({ battle, unit }) {
            const t = battle.unitsInGrid(unit, skillGrid(chess, def) ?? aroundGrid, { side: 'ally' }).filter((a) => a !== unit && isOp(a) && a.hp > 0)
              .sort((a, b) => a.hpRatio - b.hpRatio || a.id - b.id)[0];
            if (!t) return;
            const mine = unit.hpRatio, theirs = t.hpRatio;
            unit.hp = Math.max(1, Math.min(unit.s.maxHp, unit.s.maxHp * theirs));
            t.hp = Math.max(1, Math.min(t.s.maxHp, t.s.maxHp * mine));
            battle.fx('hpShare', { x: t.x, y: t.y, id: unit.id, to: t.id });
          },
        }),
        skchr_ghost2_3: () => ({
          kind: 'duration',
          mods: mods({ atkPct: num(bb.atk), hpPct: num(bb.max_hp), batPct: batPct(bb.base_attack_time, chess) }),
          attack: {
            hitAllBlocked: true,
            onEachHit({ battle, unit, target, kind }) {
              if (kind !== 'main' || !target || target.side !== 'enemy') return;
              if (unit.mem.ghostHeavy?.get(target)) {
                if (target.alive) battle.dealDamage(unit, target, { amount: unit.s.atk * num(bb['attack@atk_scale_ex']), type: 'phys', isSkill: true, tags: ['skill', 'ghost2Weight'], moment: 'ghost2_s_3[attack]', k: [] });
              // (silent: ghost2_s_3[attack]'s other branch, DamageViaMaxHpRatio on her, creates no effect — docs/rules/fx.md
              // 「효과 없는 주기적 유실」)
              } else if (unit.alive) battle.loseHp(unit, unit.s.maxHp * num(bb['attack@hp_ratio']), { silent: true, source: unit });
            },
          },
        }),
        skchr_ghost2_2: () => ({
          kind: 'duration',
          mods: mods({ atkPct: num(bb.atk), aspd: num(bb.attack_speed) }),
          flags: { undying: true },   // HP never below 1 while it runs
          // "技能结束后立刻切换为<替身>": nothing when the skill ended with her (death) or by her switch to the 替身, or she
          // already is one
          onEnd({ battle, unit, reason }) {
            if (reason === 'death' || reason === 'substitute' || !unit.alive || !unit.deployed || unit.trait.doll) return;
            battle.emit('dollSwitch', { unit, reason: 'skill', done: false });
          },
        }),
      }),
      // ghost2_standin[switch]: the trait blackboard's `atk` (PUM-X) and `max_hp` (PUM-Y) for the <替身>'s time
      trait: { dollNoAttack: true, dollMods: (num(tb.atk) || num(tb.max_hp)) ? { atkPct: num(tb.atk), hpPct: num(tb.max_hp) } : null },
      talents: [
        { install(battle, unit) { // 拥抱自我 (the 替身 fighting: not during a switch animation)
          const slow = num(t0.move_speed), scale = num(t0.atk_scale);
          if (!slow && !(scale > 0)) return;
          const update = aura(battle, unit, {
            key: 'ghost2:embrace', independent: true, visible: true, side: 'enemy', ground: true, interval: 0.1,
            active: () => unit.trait.doll && !unit.trait.dollSwitching, tiles: () => gridKeys(aroundGrid, unit), mods: { moveMul: Math.max(0, 1 + slow) },
            tick: { first: 0.9, every: 1, run: (e) => { if (scale > 0) battle.dealDamage(unit, e, { amount: unit.s.atk * scale, type: 'arts', tags: ['talent', 'embrace'], k: [] }); } },
          });
          battle.on('dollSwap', (c) => { if (c.unit === unit) update(); }, { owner: unit });   // the mode leaves: at once
        } },
        { install(battle, unit) { // 阿戈尔的深邃 (ghost_t_2)
          deckBuff(battle, unit, { key: 'ghost2:abyss', mods: { hpPct: num(t1.max_hp) }, takes: isAbyssal });
        } },
      ],
      install(battle, unit) {
        battle.on('dollSwap', ({ unit: u, form, fx }) => {
          if (u === unit && fx) Object.assign(fx, form === 'doll' ? TO_DOLL : TO_SELF);
        }, { owner: unit });
        if (sid === 'skchr_ghost2_3') { // S3: 生命比例高于或等于自身 — judged when the attack starts
          battle.on('beforeAttack', (c) => {
            if (c.attacker !== unit || !unit.skill?.active) return;
            unit.mem.ghostHeavy = new Map(c.targets.filter(Boolean).map((/** @type {Unit} */ t) => [t, t.hpRatio >= unit.hpRatio - 1e-9]));
          }, { owner: unit, priority: -100 });
        }
      },
    };
  },
};
