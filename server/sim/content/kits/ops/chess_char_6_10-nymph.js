// server/sim/content/kits/ops/chess_char_6_10-nymph.js — 妮芙 (char_4146_nymph) kit, tier 6 (hidden).
// Conventions of the tier-6 kits: ../shared/tier6.js; kit contract and rules: ../README.md.

import { bodyInRange } from '../../../body.js';
import { num, tbb, live, elementDmg } from '../shared/tier6.js';
/** @import { KitFns, KitFn } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */

// ------------------------------------------------------------------------------------------------------------------
// 妮芙 chess_char_6_10 (本源术师, hidden tier-6 entry) — S2 怵然震爆; 失魂; 窥心钥; module 心声

/** @type {KitFn} */
function nymph(bb, chess, def) {
  const t0 = tbb(def, 0), t1 = tbb(def, 1), tb = def?.traitBb || {};
  /** @param {Battle} battle @param {Unit} unit @param {Unit} t @param {number} scale */
  const soul = (battle, unit, t, scale) => {
    const burst = /** @type {BuffRec | null} */ (t.findBuff('apoptosisBurst'));
    if (!burst || !(scale > 0)) return;
    const key = `nymph:soul:${unit.id}`;
    const cur = /** @type {BuffRec | null} */ (t.findBuff(key));
    if (cur) { cur.data.scale = Math.max(cur.data.scale, scale); cur.timeLeft = Math.max(cur.timeLeft, burst.timeLeft); return; }
    battle.addBuff(t, {
      key, duration: Math.max(0.1, burst.timeLeft), interval: 1, source: unit, data: { scale },
      // 元素伤害 = the 'elemental' damage type (no DEF/RES, × elementalTakenMul)
      onTick: ({ unit: e, buff }) => { if (e.findBuff('apoptosisBurst')) battle.dealDamage(unit, e, { amount: unit.s.atk * buff.data.scale, type: 'elemental', element: 'apoptosis', canDodge: false, tags: ['talent', 'elementDmg'] }); },
    });
  };
  return {
    skills: {
      skchr_nymph_2: {
        kind: 'charges',
        attack: {
          atkScale: num(bb.atk_scale, 1),
          splashRadius: num(bb.projectile_range, 1.5),
          splashScale: 1,
          onHit({ battle, unit, target }) {
            if (target && target.alive && num(bb.fear) > 0) battle.applyStatus(target, 'fear', { duration: num(bb.fear), source: unit });
            battle.fx('shockBlast', { x: target ? target.x : unit.x, y: target ? target.y : unit.y, id: unit.id });
          },
        },
      },
    },
    talents: [
      { install(battle, unit) { // skill apoptosis (per damaged target) + 失魂
        battle.on('damaged', (ctx) => {
          const t = ctx.target;
          if (ctx.source !== unit || !t || t.side !== 'enemy' || ctx.type === 'element' || !ctx.dmg?.isAttack) return;
          const skillHit = !!ctx.dmg.isSkill;
          if (t.alive) soul(battle, unit, t, skillHit ? num(bb.element_atk_scale, num(t0.element_atk_scale)) : num(t0.element_atk_scale));
          if (skillHit && t.alive) elementDmg(battle, unit, t, 'apoptosis', ctx.amount * num(bb.ep_damage_ratio));
        }, { owner: unit });
      } },
      { install(battle, unit) { // 窥心钥 (elite module: field-wide, +ASPD from stack_cnt_check stacks)
        const atk = num(t1.atk), max = Math.max(1, Math.floor(num(t1.max_stack_cnt, 10)));
        const fieldWide = t1.stack_cnt_check != null, as = num(t1.attack_speed);
        // "叠至10层后，攻击速度+12": the ASPD comes at stack_cnt_check (10), not at the cap — with potential the cap is 12
        // (client nymph_e_002_t_2: FilterByBuffStackCount `stack_cnt_check` GE → nymph_e_002_t_2[atk_spd])
        const aspdAt = Math.max(1, Math.floor(num(t1.stack_cnt_check, max)));
        battle.on('deploy', ({ unit: u }) => { if (u === unit) unit.mem.nymphKey = 0; }, { owner: unit });
        battle.on('elementBurst', ({ target, element }) => {
          if (element !== 'apoptosis' || !live(unit) || !target || target.side !== 'enemy') return;
          if (!fieldWide && !bodyInRange(target, unit.rangeKeySet)) return;
          const was = unit.mem.nymphKey || 0;
          unit.mem.nymphKey = Math.min(max, was + 1);
          const n = unit.mem.nymphKey;
          battle.addBuff(unit, { key: 'nymph:key', mods: { atkPct: atk * n, aspd: fieldWide && n >= aspdAt ? as : 0 }, visible: true });
          // nymph_t_2[atk][effect] at max_stack_cnt — the module's at stack_cnt_check (nymph_e_002_t_2; render/fxstatus.js STACK_FX)
          if (n !== was) battle.fx('stacks', { x: unit.x, y: unit.y, id: unit.id, buff: 'nymph:key', n, max: fieldWide ? aspdAt : max });
        }, { owner: unit });
      } },
      { install(battle, unit) { // elite module: ×1.1 vs targets in an element burst
        const ds = num(tb.damage_scale, 1);
        if (ds > 1) battle.on('hit', (ctx) => { if (ctx.source === unit && ctx.target.s.flags.burstLock) ctx.dmg.mul *= ds; }, { owner: unit });
      } },
    ],
  };
}

/** @type {KitFns} */
export default {
  chess_char_6_10_a: nymph,
};
