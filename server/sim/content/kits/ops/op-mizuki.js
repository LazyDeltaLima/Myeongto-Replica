// server/sim/content/kits/ops/op-mizuki.js — 水月 (char_437_mizuki) kit, tier 4.
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import {
  num, tbb, moduleBb, grid, batFlat, enemiesOnRange, whileDeployed, toggleBuff, skillActive, isSel, alt,
  instantKind, withDefaults,
} from '../shared/tier4.js';
import { aura } from '../shared/tier3.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Unit } from '../../../units.js' */

export default withDefaults({
  // ===== 水月 (stalker) S2 囚徒困境 — faster, +ATK, talent 1 +1 target & bind; talents 创伤性癔症 / 反移情; module slow
  //       S1 唤醒 (charges: next attack 200 %/230 %, talent 1 ×2.0/×2.3); S3 镜花水月 (wider range, ATK up, talent 1 +2
  //       targets & stun; an attack hitting < 3 enemies costs 15 % max HP); modules: AMB-Y 65 % dodge (trait, profession)
  char_437_mizuki: (bb, chess, def) => {
    const t0 = tbb(def, 0), t1 = tbb(def, 1), mb = moduleBb(def);
    const S1 = isSel(def, 'skchr_mizuki_1'), S2 = isSel(def, 'skchr_mizuki_2'), S3 = isSel(def, 'skchr_mizuki_3');
    const g = grid(def.skill?.rangeGrid);
    return {
      skills: {
        ...alt(def, {
          skchr_mizuki_1: () => ({ kind: instantKind(def), attack: { atkScale: num(bb.atk_scale, 2) } }),
          skchr_mizuki_3: () => ({
            kind: 'duration',
            mods: { atkPct: num(bb.atk) },
            targeting: g ? { rangeGrid: g } : undefined,
            onStart({ battle, unit }) { battle.fx('ripple', { x: unit.x, y: unit.y, id: unit.id }); },
            onAttack({ battle, unit, targets }) {
              if ((targets || []).filter((/** @type {Unit} */ e) => e.side === 'enemy').length >= 3) return;
              // mizuki_s_3[damage]: its DamageViaMaxHpRatio creates no effect (silent: no 真实 hit flash), the buff's CreateEffect
              // (common_magic_hit_01, bound to mizuki_skill_03_hit_02) plays on her — the kit's moment (render/fx/kitofficial.js
              // kitHit; docs/rules/fx.md 「효과 없는 주기적 유실」)
              battle.fx('kitHit', { x: unit.x, y: unit.y, id: unit.id, k: 'mizuki_s_3[damage]' });
              battle.loseHp(unit, unit.s.maxHp * num(bb['attack@hp_ratio'], 0.15), { silent: true, tags: ['skill', 'selfLoss'] }); // (no source: not damage dealt)
            },
          }),
        }),
        skchr_mizuki_2: { kind: 'duration', mods: { batPct: batFlat(def, bb.base_attack_time), atkPct: num(bb.atk) },
          onStart({ battle, unit }) { battle.fx('dilemma', { x: unit.x, y: unit.y, id: unit.id }); } },
      },
      talents: [
        { install(battle, unit) { // 创伤性癔症: +50 % ATK arts to the lowest-HP enemy hit (S2 +1 target & bind, S3 +2 & stun, S1 ×2)
          // BuffToCastTargets: the enemies are picked as the attack is cast (ON_SPELL_ON: the lowest HP before its damage —
          // one the attack then kills is not replaced), and take their buffs after its damage, in this order: mizuki_t_1 (the
          // arts damage), then the bind / stun — on those the damage left alive
          /** @type {Unit[]} */
          let picks = [];
          battle.on('beforeAttack', (c) => {
            if (c.attacker !== unit) return;
            picks = c.targets.filter((/** @type {Unit} */ e) => e.alive && e.side === 'enemy').sort((/** @type {Unit} */ a, /** @type {Unit} */ b) => a.hp - b.hp || a.id - b.id);
          }, { owner: unit, priority: -100 });
          battle.on('attack', (c) => {
            if (c.attacker !== unit || !unit.alive) return;
            const act = skillActive(unit) && (S2 || S3);
            const n = Math.max(1, Math.floor(num(t0['attack@max_target'], 1))) + (act ? Math.floor(num(bb['attack@max_target'], 1)) : 0);
            const mul = S1 && c.isSkill ? num(bb.talent_scale, 2) : 1;
            const list = picks.slice(0, n);
            picks = [];
            for (const e of list) {
              if (!e.alive) continue;
              battle.dealDamage(unit, e, { amount: unit.s.atk * num(t0['attack@mizuki_t_1.atk_scale'], 0.5) * mul, type: 'arts', tags: ['talent'] });
              if (!act || !e.alive) continue;
              if (S2) battle.applyStatus(e, 'bind', { duration: num(bb['attack@unmovable'], 0.8), source: unit });
              else battle.applyStatus(e, 'stun', { duration: num(bb['attack@stun'], 0.7), source: unit });
            }
          }, { owner: unit });
        } },
        { install(battle, unit) { // 反移情: ATK +10 % while an enemy in range is at or below 50 % HP
          // `visible`: mizuki_t_2's mizuki_t_2[atk] carries overrideEffectKey mizuki_buff_01 (render/fxstatus.js KEY_FX)
          whileDeployed(battle, unit, 0.1, () => {
            const on = enemiesOnRange(battle, unit).some((e) => e.hpRatio <= num(t1.hp_ratio, 0.5) + 1e-9);   // (FilterByTargetHpRatio LE)
            toggleBuff(battle, unit, 'mizuki:t2', on, { atkPct: num(t1.atk, 0.1) }, { visible: true });
          });
        } },
      ],
      install(battle, unit) {
        // AMB-X: ground enemies in range (`_targetValidator` WALK_ONLY), one slow per 水月 (`independentCharacterSource`). The slow's
        // client key is spelt so; its overrideEffectKey is buff_slowdown (render/fxstatus.js KEY_FX)
        const ms = num(mb.move_speed, 0);
        if (ms) aura(battle, unit, { key: 'miuzki_e_trait[slowdown]', independent: true, visible: true, side: 'enemy', ground: true, tiles: () => unit.rangeKeySet, mods: { moveMul: Math.max(0, 1 + ms) } });
      },
    };
  },
});
