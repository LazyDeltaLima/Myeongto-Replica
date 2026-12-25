// server/sim/content/kits/ops/op-mint.js — 薄绿 (char_388_mint) kit, tier 3.
// Conventions of the tier-3 kits: ../shared/tier3.js; kit contract and rules: ../README.md.

import { num, defOf, talentBb, traitBb, altSkills, gridKeys, fx, copyGrid, enemiesOn, aura } from '../shared/tier3.js';
import { absoluteRangeKeys } from '../../../targeting.js';
/** @import { KitFns, BattleUnit } from '../shared/tier1.js' */

// S2's end clip Skill_2_End (seconds): the skill ends as it starts, the end burst lands on its OnAttack
const MINT_END_CLIP = 4 / 3;
const MINT_BURST_DELAY = 0.6;

/** @type {KitFns} */
export default {
  // ---- 3_08 薄绿 · 阵法术师 — S2 聚能涡旋: each attack strikes every enemy on her range (the trait's 群体法术伤害) and
  //      pushes each one towards her, end-of-skill burst on
  //      every enemy in range; 地质学者: DEF aura (skill off) / less likely targeted (skill on);
  //      精锐 module PLX-X: keeps part of the guard (DEF/RES) while the skill runs
  //      S1 风语: wider range (skill grid), attacks every enemy on it at attack@atk_scale. Auto-cast: the official
  //      rule is the 阵法术师 row SEARCH (PRTS 卫戍协议/帮助 "不受基础策略影响，在初始攻击范围内存在敌人时释放技能"; it covers
  //      every MANUAL skill of the class — user playtest #6) = an enemy inside her INITIAL range, never any enemy on the
  //      field (she would burn the skill on enemies that just spawned). The data rule is SEARCH for both
  //      skills (the owner's ACTIVE_RANGE widening of S1 to its x-2, 2026-10-05, ended with maintainer decision 2026-10-11:
  //      the client AutoChessBattleTrigger takes the class row first).
  char_388_mint: (bb, chess, def) => {
    const d = defOf(chess, def);
    const t0 = talentBb(d, 0);
    const tb = traitBb(d);
    const tGrid = copyGrid(d.talents?.[0]?.rangeGrid) ?? [[1, 0], [0, -1], [0, 0], [0, 1], [-1, 0]];
    const pullForce = num(bb['attack@force'], num(bb.force, 0));
    const endScale = num(bb.atk_scale, 0);
    const burstGrid = copyGrid(d.rangeGrid) ?? [[2, 0], [1, -1], [1, 0], [1, 1], [0, -2], [0, -1], [0, 0], [0, 1], [0, 2], [-1, -1], [-1, 0], [-1, 1], [-2, 0]]; // x-1
    const keepDef = num(tb['soil_e_002[buff].def'], 0), keepRes = num(tb['soil_e_002[buff].magic_resistance'], 0);
    // every skill: PLX-X keeps part of the guard, 地质学者 taunt −1 while it runs, DEF aura only while it does not
    const guardOn = (/** @type {BattleUnit} */ { battle, unit }) => {
      if (keepDef || keepRes) battle.addBuff(unit, { key: 'trait:mint_keep', mods: { defPct: keepDef, resFlat: keepRes } });
      battle.addBuff(unit, { key: 'talent:mint_taunt', mods: { taunt: num(t0.taunt_level, -1) } });
      unit.mem.mintAura?.();
    };
    const guardOff = (/** @type {BattleUnit} */ { battle, unit }) => {
      battle.removeBuff(unit, 'trait:mint_keep');
      battle.removeBuff(unit, 'talent:mint_taunt');
      unit.mem.mintAura?.();
    };
    return {
      skills: {
        ...altSkills(chess, d, bb, {
          skchr_mint_1: (s) => {
            const grid = copyGrid(s.rangeGrid);
            return {
              kind: 'duration',
              attack: { atkScale: num(s.bb['attack@atk_scale'], num(s.bb.atk_scale, 1)) },
              ...(grid ? { targeting: { rangeGrid: grid } } : {}),
              onStart: guardOn,
              onEnd: guardOff,
            };
          },
        }),
        skchr_mint_2: {
          kind: 'duration',
          // the skill's three-part animation (Skill_2_Begin → Skill_2_Loop → Skill_2_End) fits inside its duration and fires the
          // attack-finished event as the end clip starts; the skill's _earlySkillFinishAtAttackFinished ends the skill right
          // there (the official client: BasicSkill.OnSkillStart listens once, _OnReceiveAttackFinishEvent finishes it)
          ...(num(d.skill?.duration) > MINT_END_CLIP ? { duration: num(/** @type {{ duration?: number }} */ (d.skill).duration) - MINT_END_CLIP } : {}),
          attack: {
            atkScale: num(bb['attack@atk_scale'], 1),
            onHit({ battle, unit, target }) {
              if (!target || !target.alive || target.side !== 'enemy') return;
              // PRTS 备注: "此技能的“拖拽”机制实际为反方向（指向薄绿方向）的推开" — a radial push towards her by the
              // official 力度 − 重量 push (Battle.push inward). Her
              // attack reaches air units (阵法术师 "攻击时可对空"), but the drones of the mode are 静态刚体 (PRTS 特殊机制): hit,
              // never dragged (player report after 0.1.0, "飞机可以被薄绿的技能拉走")
              if (battle.push(target, pullForce, { from: unit, inward: true })) fx(battle, 'pull', target, { src: unit.id });
            },
          },
          // its skill ability's ON_ABILITY_ATTACK_FINISH as the end clip starts (docs/rules/audio.md 「스킬 시전 능력 소리」), not at the
          // burst 0.6 s later
          endK: ({ reason }) => (reason === 'death' ? null : 'mint:s2end'),
          onStart: guardOn,
          onEnd(ctx) {
            const { battle, unit, reason } = ctx;
            // the end burst is her FinalAttack (the skill buff's ON_SKILL_FINISH casts it, beside a DISARMED buff — a phalanx does
            // not attack off its skill anyway): a clip-less melee attack that lands on the OnAttack of the end clip Skill_2_End
            // (0.6 s; its own cap _cooldown 0.62 s) on the constant range x-1 (its selector's range is not extendable, so range
            // bonuses never widen it) — the official client's skill prefab skchr_mint_2. The guard ends with the skill, before it lands.
            if (reason !== 'death' && unit.alive && endScale > 0) {
              battle.after(MINT_BURST_DELAY, () => {
                if (!unit.alive) return;
                const keys = absoluteRangeKeys(burstGrid, unit.tileR, unit.tileC, unit.dir, 0);
                for (const e of enemiesOn(battle, unit, keys)) {
                  battle.dealDamage(unit, e, { amount: unit.s.atk * endScale, type: 'arts', isSkill: true, tags: ['skill', 'burst'], k: [] });   // (skchr_mint_2's FinalAttack has no HIT bank)
                  // (FinalAttack carries mint_s_2[pull] too, without the attack's force: 小力)
                  if (e.alive && battle.push(e, num(bb.force, 0), { from: unit, inward: true })) fx(battle, 'pull', e, { src: unit.id });
                }
                fx(battle, 'aoe', unit, { radius: 2, dmgType: 'arts', skill: 'mint_2' });
              }, { owner: unit });
            }
            guardOff(ctx);
          },
        },
      },
      talents: [{ install(battle, unit) {
        unit.mem.mintAura = aura(battle, unit, {
          key: 'talent:mint_geo', side: 'ally', self: false, tiles: () => gridKeys(tGrid, unit), active: () => !unit.skill?.active, mods: { defPct: num(t0.def) },
        });
      } }],
    };
  },
};
