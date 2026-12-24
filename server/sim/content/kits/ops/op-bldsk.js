// server/sim/content/kits/ops/op-bldsk.js — 华法琳 (char_171_bldsk) kit, tier 4.
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import { bodyInRange } from '../../../body.js';
import { num, tbb, keySet, alt, installLowHpHealBonus, withDefaults } from '../shared/tier4.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

export default withDefaults({
  // ===== 华法琳 (physician) S1 紧急包扎 — charges: a heal on an ally at ≤ 50 % adds 15 % of its max HP; 血液样本回收
  //       S2 不稳定血浆 (she and one random other ally in range: ATK +45 %/+60 %, lose 3 % max HP per s, 15 s)
  char_171_bldsk: (bb, chess, def) => {
    const t0 = tbb(def, 0);
    const tb = def.traitBb || {};
    const plasma = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {Unit} */ a) => battle.addBuff(a, {
      key: 'bldsk:plasma', duration: num(bb.duration, 15) + 1e-6, interval: Math.max(0.1, num(bb.interval, 1)), mods: { atkPct: num(bb.atk) }, visible: true, source: unit,
      onTick: ({ unit: t }) => battle.loseHp(t, t.s.maxHp * num(bb.hp_ratio, 0.03), { silent: true, tags: ['skill', 'plasma'] }), // (no source: not damage dealt; silent: the template's DamageViaMaxHpRatio creates no effect)
    });
    return {
      skills: {
        ...alt(def, {
          skchr_bldsk_2: () => ({
            kind: 'instant', heal: true,
            onStart({ battle, unit }) {
              plasma(battle, unit, unit);
              const pick = battle.rng.pick(battle.alliesInGrid(unit).filter((a) => a !== unit));
              if (pick) plasma(battle, unit, pick);
              battle.fx('bloodBattle', { x: unit.x, y: unit.y, id: unit.id, target: pick ? pick.id : null });
            },
          }),
        }),
        skchr_bldsk_1: {
          kind: (def.skill?.maxCharges ?? 1) > 1 ? 'charges' : 'instant',
          heal: true,
          // cast by its prefab's trigger, an ally of her range at ≤ half HP (data `cast.trig`, `cast.cancel`: skills.js
          // autoReplace, hookSearch); her next attack is then its Heal, whose target's bldsk_s_1 heals hp_ratio of its max HP too
          attack: { dmgType: 'heal', heal: { mode: 'single', hpAtMost: 0.5 }, healScale: 1 },
          onHit({ battle, unit, target }) {
            if (!target?.alive) return;
            battle.heal(unit, target, target.s.maxHp * num(bb.hp_ratio, 0.15));
            battle.fx('bandage', { x: target.x, y: target.y, id: target.id });
          },
        },
      },
      talents: [{ install(battle, unit) { // 血液样本回收: an enemy falls in range ⇒ +2 SP to her and a random ally in range
        battle.on('death', (c) => {
          const e = c.unit;
          if (c.reason !== 'killed' || e.side !== 'enemy' || !unit.alive || !unit.deployed || !bodyInRange(e, keySet(unit))) return;
          unit.skill?.gainSp(num(t0['bldsk_t_1[self].sp'], 2), 'talent');
          // the client's BldskTalent_1 picks uniformly among every other ally its selector finds in range and gives it the
          // buff (`modify_sp[start]`, an unforced ModifySp): one that can take no SP (no skill, a skill running) wastes it
          const pick = battle.rng.pick(battle.alliesInGrid(unit).filter((a) => a !== unit));
          if (pick) { pick.skill?.gainSp(num(t0['bldsk_t_1[rand].sp'], 2), 'talent'); battle.fx('spGift', { x: pick.x, y: pick.y, id: pick.id }); }
        }, { owner: unit });
      } }],
      install(battle, unit) {
        installLowHpHealBonus(battle, unit, tb, { atOrBelow: true });   // PHY-X: heal_scale_up[hpratio][LE] (≤)
      },
    };
  },
});
