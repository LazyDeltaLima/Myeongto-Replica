// server/sim/content/kits/ops/op-demkni.js — 塞雷娅 (char_202_demkni) kit, tier 5.
// Conventions of the tier-5 kits: ../shared/tier5.js; kit contract and rules: ../README.md.

import { COLS } from '../../../constants.js';
import { absoluteRangeKeys } from '../../../targeting.js';
import {
  HALF_HP, NEVER, AURA_IV, AURA_DUR, num, on, talent, traitBb, skillGrid, mods, selectedId, lazySkills, instantKind,
  whileOn, lowHpHealUp, permBuff,
} from '../shared/tier5.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { HealEv } from '../../support/index.js' */

/**
 * Activate the unit's skill whenever it is ready and `cond()` holds (NEVER-trigger skills). Consecutive casts of a
 * multi-charge skill are spaced by at least one attack interval (like the attack-driven DEFAULT rule).
 * @param {Battle} battle @param {Unit} unit @param {() => boolean} cond
 */
function autoCast(battle, unit, cond) {
  battle.on('tick', () => {
    const sk = unit.skill;
    if (!sk || sk.noSkill || !on(unit) || !unit.canAct || !sk.ready || unit.s.flags.silence) return;
    if (sk.active && sk.isTimed) return;
    if (battle.time - sk.lastStart < unit.s.interval - 1e-9) return;
    if (cond()) sk.activate('DEFAULT');
  }, { owner: unit });
}

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 塞雷娅 — S2 药物配置 (instant, time SP): heals every ally in the skill range for heal_scale × ATK (cast when one is
  // injured). T1 莱茵充能护服: every 20 s on the field ATK +5 % / DEF +4 % (×5). T2 精神回复: +1 SP to every ally she heals.
  // Module (elite): heals on allies below 50 % ×1.15.
  // S1 急救 (instant / 2 charges elite, 自动触发: cast at her attack interval when an ally of the skill area 周围 is at ≤ half HP):
  // that attack is instead a heal of the lowest such ally for heal_scale × ATK.
  // S3 钙质化 (duration; the 重装 strategy TAKE_DAMAGE): allies in the skill area heal
  // attack@heal_scale × ATK per second; enemies there take arts ×demkni_s_3.damage_scale and move −60 %.
  // Module GUA-Y (elite): damage taken −15 %.
  char_202_demkni: (bb, chess, def) => {
    const t0 = talent(chess, 0), t1 = talent(chess, 1), tb = traitBb(chess);
    const sid = selectedId(chess, def);
    const grid = skillGrid(chess, def) ?? [[0, 0]];
    /** @param {Battle} battle @param {Unit} unit */
    const zone = (battle, unit) => {
      const at = unit.tileR * COLS + unit.tileC;
      if (unit.mem.sariaAt !== at) { unit.mem.sariaAt = at; unit.mem.sariaKeys = new Set(absoluteRangeKeys(grid, unit.tileR, unit.tileC, unit.dir, 0)); }
      const keys = unit.mem.sariaKeys;
      return battle.allies().filter((a) => keys.has(a.tileR * COLS + a.tileC) && battle.allySelectable(a, unit) && (a === unit || !(a.s.flags.noHeal || a.profile?.noHeal)));
    };
    /** @param {Unit} a @param {Unit} unit */
    const healable = (a, unit) => a.kind !== 'device' && (a === unit || !(a.s.flags.noHeal || a.profile?.noHeal));
    /** @param {Unit} a */
    const injured = (a) => a.hp < a.s.maxHp - 1e-6;   // the heal selectors' `_postFilter` 3 (HP_RATIO_NOT_FULL_ASC)
    return {
      skills: lazySkills({
        skchr_demkni_1: () => ({
          // 自动触发: its own rule, no 技能策略 — PRTS 备注 "此技能仅在周围有符合血量条件的友方单位时可触发，触发时会替换当次
          // 攻击" and the corrected text "血量小于等于一半": checked at her attack cadence — with or without an enemy (upstream
          // e86c7c83) — an ally of the skill area at ≤ half HP casts it and that attack becomes the heal (unlike 古米's 备用军粮,
          // no heal mode is left waiting: the engine withdraws a cast whose ally was healed before the attack). The client
          // spends the SP as soon as the condition holds (an AUTO NextAttackOrCombatSkill); we cast at the attack [ASSUMED: same
          // heal, the SP moment differs by at most one attack interval]
          kind: instantKind(chess, def),
          trigger: { rule: 'DEFAULT', grid, allies: true, hpAtMost: HALF_HP },
          targeting: { rangeGrid: grid },
          attack: { dmgType: 'heal', heal: { mode: 'single', hpAtMost: HALF_HP }, healScale: num(bb.heal_scale, 1), projectile: 'none' },
          onHit({ battle, target }) { if (target) battle.fx('healAoe', { x: target.x, y: target.y, id: target.id, r: 0.5 }); },
        }),
        skchr_demkni_3: () => ({
          kind: 'duration',
          // the S3 mode's only attack ability (Modes/S3/Body/Attack, `_targetSide` 1, no target limit, `_cooldown` 1) is
          // the heal pulse below: no attack on enemies while it runs (the official client's S3 mode; docs/rules/sim.md
          // 「오퍼레이터 키트 — 공식 클라·프리팹대로」). It is cast like an attack: with an injured ally in the area it takes
          // every injured ally there, and 1 s later (its attack time; no clip) heals the allies it took — one that was
          // healed meanwhile too (its heal restores nothing and 精神回复 still gives its SP), one hurt meanwhile waits for
          // the next cast (the official client's ability casting: targets at the cast, the heal on those still alive)
          attack: { noAttack: true },
          onStart({ unit }) { unit.mem.calcPick = null; unit.mem.calcCast = 0; unit.mem.calcAura = AURA_IV; },
          onTick({ battle, unit, dt }) {
            unit.mem.calcAura += dt;
            if (unit.mem.calcAura >= AURA_IV - 1e-9) {
              unit.mem.calcAura = 0;
              const m = { artsTakenMul: num(bb['demkni_s_3.damage_scale'], 1), moveMul: Math.max(0, 1 + num(bb['demkni_s_3.move_speed'])) };
              for (const e of battle.unitsInGrid(unit, grid, { side: 'enemy' })) battle.addBuff(e, { key: 'saria:calcify', duration: AURA_DUR, visible: true, mods: m });
            }
            if (!unit.mem.calcPick) {
              const hurt = battle.unitsInGrid(unit, grid, { side: 'ally' }).filter((a) => healable(a, unit) && battle.allySelectable(a, unit) && injured(a));
              if (!hurt.length) return;
              unit.mem.calcPick = hurt;
              unit.mem.calcCast = 0;
            }
            unit.mem.calcCast += dt;
            if (unit.mem.calcCast < 1 - 1e-9) return;
            const amt = unit.s.atk * num(bb['attack@heal_scale']);
            if (amt > 0) for (const a of /** @type {Unit[]} */ (unit.mem.calcPick)) if (a.alive && a.deployed) battle.heal(unit, a, amt);
            unit.mem.calcPick = null;
          },
        }),
        skchr_demkni_2: () => ({
          kind: 'instant', heal: true, trigger: NEVER,
          // the injured allies as the cast starts (`_selectTargetTiming` 0, the selector's `_postFilter` 3), the heal at the
          // OnAttack frame of Heal (the skin's Attack_2) on those still alive — one healed meanwhile too: its heal restores
          // nothing and 精神回复 still gives its SP
          onStart({ battle, unit }) { unit.mem.demkniPick = zone(battle, unit).filter(injured); },
          onStrike({ battle, unit }) {
            const amt = unit.s.atk * num(bb.heal_scale, 1);
            for (const a of unit.mem.demkniPick ?? []) if (a.alive && a.deployed) battle.heal(unit, a, amt);
            unit.mem.demkniPick = null;
            battle.fx('healAoe', { x: unit.x, y: unit.y, id: unit.id, r: 2.5 });
          },
        }),
      }),
      talents: [
        { install(battle, unit) { // 莱茵充能护服
          const iv = Math.max(1, num(t0.interval, 20)), max = Math.max(1, num(t0.max_stack_cnt, 5));
          whileOn(battle, unit, 1, () => {
            const n = Math.min(max, Math.floor((battle.time - unit.deployedAt + 1e-6) / iv));
            const cur = /** @type {BuffRec | null} */ (unit.findBuff('saria:suit'));
            if (n > 0 && (!cur || cur.stacks !== n)) {
              battle.addBuff(unit, { key: 'saria:suit', stacks: n, maxStacks: max, mods: mods({ atkPct: num(t0.atk), defPct: num(t0.def) }), visible: true });
              // demkni_t_1[stack]'s effect (render/fxstatus.js STACK_FX)
              battle.fx('stacks', { x: unit.x, y: unit.y, id: unit.id, buff: 'saria:suit', n, max });
            }
          });
        } },
        { install(battle, unit) { // 精神回复
          const sp = num(t1.sp);
          if (!(sp > 0)) return;
          // demkni_t_2: ON_OUTPUT_MODIFIER, IsHeal (the modifier is a heal — not how much it restores) → ModifySp on its
          // target: a heal on an ally at full HP gives the SP, and so does one the target's 禁疗 refuses ('voidHeal')
          /** @param {HealEv} c */
          const give = (c) => { if (c.source === unit && !c.opts?.regen && c.target.skill) c.target.skill.gainSp(sp, 'talent'); };
          battle.on('heal', give, { owner: unit, priority: -10 });
          battle.on('voidHeal', give, { owner: unit });
        } },
      ],
      install(battle, unit) {
        // S2 only: the NEVER-trigger skill casts itself when an ally in its area is injured
        if (!sid || sid === 'skchr_demkni_2') autoCast(battle, unit, () => zone(battle, unit).some(injured));
        lowHpHealUp(battle, unit, tb);   // GUA-X: set_heal_scale_by_hpratio filters LT (strictly below)
        if (num(tb.damage_resistance) > 0) permBuff(battle, unit, 'saria:moduleY', { dmgTakenMul: 1 - num(tb.damage_resistance) });
      },
    };
  },
};
