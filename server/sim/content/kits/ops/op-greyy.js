// server/sim/content/kits/ops/op-greyy.js — 格雷伊 (char_253_greyy) kit, tier 1.
// Conventions of the tier-1 kits: ../shared/tier1.js; kit contract and rules: ../README.md.

import { num, talentBb, skillBbOf, shotCollider } from '../shared/tier1.js';
import { selectedSkill } from '../shared/tier6.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 1_14 格雷伊 静电释放: ASPD +attack_speed, the talent 停顿 lasts talent_scale × longer.
  // 静电场: attacks cause `sluggish` s of 停顿 — the talent's `_additiveActiveBuffs` go with the attack's projectile, which gives
  // them to every enemy it hits (Projectile.OnHitTarget → ActionController.OnHitTarget): the splash too, before the damage.
  // Alternate S1 战术咏唱·β型: ASPD +attack_speed (the talent 停顿 keeps its length). Elite module SPC-Y: cost only.
  char_253_greyy: (bb, chess, def) => {
    const sl = num(talentBb(chess, 0).sluggish), s2 = selectedSkill(chess, def) === 'skchr_greyy_2';
    /** @param {Battle} battle @param {Unit} unit @param {Unit} e @param {{ isSkill?: boolean }} hit */
    const beforeEachHit = (battle, unit, e, { isSkill }) => battle.applyStatus(e, 'sluggish', { duration: sl * (isSkill && s2 ? num(bb.talent_scale, 1) : 1), source: unit });
    return {
      skills: {
        'skcom_magic_rage[2]': { kind: 'duration', mods: { aspd: num(skillBbOf(chess, 'skcom_magic_rage[2]').attack_speed) } },
        skchr_greyy_2: {
          kind: 'duration', mods: { aspd: num(bb.attack_speed) },
          attack: {},   // (its attacks are the skill's: `isSkill`)
        },
      },
      // his splash radius is his projectile's collider radius (1.0 tiles), not the 扩散术师 branch's 1.1 (PRTS 溅射半径一览 特殊: 格雷伊)
      trait: { splashRadius: shotCollider(def, 'projectile_greyy', chess?.trait?.bb ?? null, 'attack@').radius, ...(sl > 0 ? { beforeEachHit } : null) },
    };
  },
};
