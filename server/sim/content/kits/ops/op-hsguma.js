// server/sim/content/kits/ops/op-hsguma.js — 星熊 (char_136_hsguma) kit, tier 4.
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import { num, tbb, whileDeployed, toggleBuff, isSel, alt, channel, withDefaults } from '../shared/tier4.js';
import { byEnemyAttack, onDamagedOrVoid } from '../shared/tier1.js';
import { globalAura } from '../shared/tier3.js';
import { blockHit } from '../../../damage.js';
import { PROF_BITS, professionTakes } from '../../../targeting.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Unit } from '../../../units.js' */

export default withDefaults({
  // ===== 星熊 (protector) S2 荆棘 (passive) — DEF +13 %, answers every enemy damage instance with 65 % ATK phys on its source; talents
  //       S1 战意 (TAKE_DAMAGE: DEF/ATK up); S3 力之锯 (ATK/DEF up, cuts every enemy on her front tile once a second — all enemies of her
  //       range); module PRO-X (护身符): DEF +20 % while blocking
  char_136_hsguma: (bb, chess, def) => {
    const t0 = tbb(def, 0), t1 = tbb(def, 1);
    const tb = def.traitBb || {};
    const S2 = isSel(def, 'skchr_hsguma_2');
    return {
      skills: {
        ...alt(def, {
          skchr_hsguma_1: () => ({ kind: 'duration', mods: { defPct: num(bb.def), atkPct: num(bb.atk) } }),
          // The official ability is a ChannelingMeleeAttack: she stays in its Skill state (no normal attack), `_preDelay` 0.4 s to the
          // first cut, then one per second whatever her attack speed, `_postDelayChecker` 0.8 s (25 cuts in 25 s). Its selector has
          // no target limit and looks again at every cut (`_selectTargetTiming` 1), a blocked enemy off her range is not on it.
          skchr_hsguma_3: () => ({
            kind: 'duration',
            mods: { atkPct: num(bb.atk), defPct: num(bb.def) },
            attack: { noAttack: true },
            onStart({ battle, unit, skill }) {
              battle.fx('overclock', { x: unit.x, y: unit.y, id: unit.id });
              channel.start(unit, skill, () => {
                const targets = battle.enemiesInKeys(unit.rangeKeys, unit, battle.effectiveProfile(unit));
                if (targets.length) battle.forceAttack(unit, targets, { face: null });   // ChannelingMeleeAttack turns it nowhere
              }, { post: 0.8 });
            },
            onTick(ctx) { channel.tick(ctx); },
            onEnd({ unit }) { channel.end(unit); },
          }),
        }),
        skchr_hsguma_2: { kind: 'passive', mods: { defPct: num(bb.def) } },
      },
      talents: [
        { install(battle, unit) { // 战术装甲: 25 % 伤害抵挡 — negates a damage instance of any type and any source (true and
          // 无来源 included): the official hsguma_e_002_t BlockDamage does not filter the damage type (`_filterDamageType`
          // false). An element fill ('element') is no damage instance and is never blocked.
          battle.on('hit', (c) => {
            if (c.target !== unit || c.dmg.cancel || c.dmg.type === 'element') return;
            if (battle.rng.chance(num(t0.prob, 0.25))) blockHit(battle, unit, c.dmg, 'hsguma:block');
          }, { owner: unit });
        } },
        { install(battle, unit) { // 特种作战策略: 重装 allies DEF +6 % (hsguma_t_2[aura]: a whole-field aura, several 星熊 count once)
          const v = num(t1.def, 0.06);
          globalAura(battle, unit, { key: 'hsguma:def', mods: { defPct: v }, value: v, takes: (a) => professionTakes(PROF_BITS.TANK, a) });
        } },
      ],
      install(battle, unit) {
        const bd = num(tb.def, 0); // module PRO-X: 阻挡敌人时防御力+20%
        if (bd) whileDeployed(battle, unit, 0.1, () => toggleBuff(battle, unit, 'hsguma:module', unit.blocking.length > 0, { defPct: bd }));
        if (!S2) return;
        // 荆棘 = the official inverse_damage (ON_TAKE_DAMAGE InverseDamage, no FilterDamageModifer): every enemy damage
        // instance, not its attacks only (tier1 byEnemyAttack) — one she cancels (her 25 % block, 无敌 / 沉睡) too
        onDamagedOrVoid(battle, unit, (c) => {
          const src = /** @type {Unit} */ (c.source); // byEnemyAttack below: an enemy's damage
          if (c.target !== unit || !unit.alive || !byEnemyAttack(c) || !src.alive) return;
          battle.dealDamage(unit, src, { amount: unit.s.atk * num(bb.atk_scale, 0.65), type: 'phys', canDodge: false, isSkill: true, tags: ['counter'] });
          battle.fx('thorns', { x: unit.x, y: unit.y, id: unit.id });
        });
      },
    };
  },
});
