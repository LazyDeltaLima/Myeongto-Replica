// server/sim/content/kits/ops/op-kroos2.js — 寒芒克洛丝 (char_1021_kroos2) kit, tier 4.
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import { num, tbb, batFlat, skillActive, isSel, alt, withDefaults } from '../shared/tier4.js';
import { onDamagedOrVoid } from '../shared/tier1.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Unit } from '../../../units.js' */

export default withDefaults({
  // ===== 寒芒克洛丝 (fastshot) S2 封喉 — double shot → 4 shots after 40 hits; talent 中的 (20 % ×1.5 + 0.2 s stun)
  //       S1 无痕 (ATK up, double shot, 迷彩 = the engine's `camou` flag: only an enemy she blocks targets her)
  char_1021_kroos2: (bb, chess, def) => {
    const t0 = tbb(def, 0);
    const need = num(bb['attack@max_stack_count'], 40);
    const S2 = isSel(def, 'skchr_kroos2_2');
    return {
      skills: {
        ...alt(def, {
          skchr_kroos2_1: () => ({
            kind: 'duration',
            mods: { atkPct: num(bb.atk) },
            flags: { camou: true },
            attack: { hits: 2 },
            onStart({ battle, unit }) { battle.fx('camouflage', { x: unit.x, y: unit.y, id: unit.id }); },
          }),
        }),
        skchr_kroos2_2: {
          kind: 'duration',
          mods: { batPct: batFlat(def, bb.base_attack_time) },
          attack: { hitsFn: (battle, unit) => ((unit.mem.kroosHits ?? 0) >= need ? 4 : 2) },
          onStart({ unit }) { unit.mem.kroosHits = 0; },
          onEnd({ unit }) { unit.atkSub = false; if (unit.form === 'quad') unit.form = null; },   // (the view ends it with the skill: endsWithSkill)
        },
      },
      talents: [{ install(battle, unit) {
        // 中的: the ×1.5 is applied before mitigation. Outside her skills it is the Default mode's talent ability (charpack
        // Modes/Default/Body/Talents/1 `_isModeTalent`, `_probKey` prob: its own arrow projectile_chr_kroos2_2), which the
        // client casts instead of the attack — rolled as the swing starts, the swing and its arrow carry 'T.1', the stun only
        // for an arrow that landed; in her skill modes a buff template rolls it as the damage is calculated
        // (kroos2_t_1[critical] ON_CALCULATE_DAMAGE: Dice → AtkScaleUp → CreateBuff stun and the effect on the target) — all at
        // the hit, before the target's dodge or a cancel. S2's count is the same event: the S2 mode's passive buff
        // kroos2_s_2[warming] (charpack Modes/S2 GeneralAbilities) adds a [warming_counter] stack at each ON_CALCULATE_DAMAGE,
        // and the 40th switches to the 4-shot mode (CheckUnitCurrentMode 2 → SwitchMode 3) and ends [warming]
        const crits = new WeakSet();
        /** @param {Unit} target */
        const stunHit = (target) => {
          if (target.alive) battle.applyStatus(target, 'stun', { duration: num(t0.stun, 0.2), source: unit });
          // `by`: the shooter (docs/SIM.md; the sounds of a T.1 shot ride on its 'swing' / 'atk', `k` above)
          battle.fx('crit', { x: target.x, y: target.y, id: target.id, by: unit.id });
        };
        /** S2: one more counted hit; the 40th turns the double shot into 4 shots */
        const countHit = () => {
          if (!S2 || !skillActive(unit) || (unit.mem.kroosHits ?? 0) >= need) return;
          unit.mem.kroosHits = (unit.mem.kroosHits ?? 0) + 1;
          // 4 shots from now: charpack mode S2_Sub (Skill_Loop_2), a model form ending with the skill (render/units.js FORMS)
          if (unit.mem.kroosHits === need) { unit.atkSub = true; unit.form = 'quad'; battle.fx('quadShot', { x: unit.x, y: unit.y, id: unit.id, form: 'quad' }); }
        };
        battle.on('swing', (c) => {
          if (c.unit !== unit || c.isSkill || !battle.rng.chance(num(t0.prob, 0.2))) return;
          c.signal = 'T.1';
          // its ON_ABILITY_START as it is cast, its ON as it strikes (docs/rules/audio.md 「재능·소환물 능력 소리」); the arrow has no HIT bank
          c.k = 'kroos2:t1s';
          c.strikeK = 'kroos2:t1';
        }, { owner: unit });
        battle.on('hit', (c) => {
          if (c.source !== unit || c.dmg.noCalc || c.target.side !== 'enemy') return;
          if (c.dmg.signal === 'T.1') { c.dmg.amount *= num(t0.atk_scale, 1.5); crits.add(c.dmg); }   // (the ability's own scale)
          // the buffs of the skill modes filter no damage: whatever is calculated from her while the skill runs rolls and counts
          if (skillActive(unit) && battle.rng.chance(num(t0.prob, 0.2))) { c.dmg.amount *= num(t0.atk_scale, 1.5); stunHit(c.target); }
          countHit();
        }, { owner: unit, calc: true }); // kroos2_t_1[critical] / kroos2_s_2[warming] ON_CALCULATE_DAMAGE
        // the T.1 arrow's stun is its ability's `_activeBuffs` (charpack Default Talents/1 RangedAttack), put on before the
        // damage: a dodged or cancelled arrow and one on a 无敌 / 沉睡 enemy stun too ('voidHit')
        onDamagedOrVoid(battle, unit, (c) => {
          if (c.source !== unit || !c.dmg || !crits.has(c.dmg)) return;
          crits.delete(c.dmg);
          stunHit(c.target);
        });
      } }],
    };
  },
});
