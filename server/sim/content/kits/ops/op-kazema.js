// server/sim/content/kits/ops/op-kazema.js — 风丸 (char_4016_kazema) kit, tier 2.
// Conventions of the tier-2 kits: ../shared/tier2.js; kit contract and rules: ../README.md.

import { absoluteRangeKeys } from '../../../targeting.js';
import { num, talentBb, traitBb, up, cheb, betterEnemyTiles, summonTiles } from '../shared/tier1.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

/** The range of skchr_kazema_2's summon selector (`_rangeId` x-4): her tile and the 8 around. */
const AROUND = [[1, -1], [1, 0], [1, 1], [0, -1], [0, 0], [0, 1], [-1, -1], [-1, 0], [-1, 1]];

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 2_11 风丸 纸艺·双影: lose hp_ratio of current HP, ATK +atk, summon the <替身> (overrideTokenKey) on a free melee tile
  // around her for the skill's duration (kazema_s_2[token] on it, LIMITED `duration`), the tile by the prefab's TileSelector (range x-4,
  // BETTER_ENEMY_WITH_COLLIDER, air units too: tier1 betterEnemyTiles). 折纸生花: whenever a <替身> appears (the summon, and the
  // dollkeeper substitution) ground enemies on its tile and the 8 around take damage_scale × its ATK arts at once (official
  // kazema_standin[damage]: an IMMEDIATELY buff whose ON_BUFF_FINISH AOEDamage, range x-4, selects WALK_ONLY targets —
  // never air units; until 2026-11-03 air units too).
  // Trait substitution: she fights with the <替身>'s stats (the engine already swaps in its HP; the kit swaps ATK/DEF
  // with flat deltas so %-buffs still apply; a 临界 relic that rewrote her base attribute scales the delta too — the <替身> is
  // a mode of the same character, docs/rules/sim.md 「임계의 유물」). Elite module (PUM-X, trait atk): while substituted, ATK +atk.
  // S1 纸艺·迅击 (alt, attack SP): the next attack hits at atk_scale × ATK and she loses hp_ratio of her MAX HP (PRTS:
  // ten casts knock her out — the loss can be fatal and so sets off the <替身> substitution).
  char_4016_kazema: (bb, chess) => {
    const t = talentBb(chess, 0);
    const tb = traitBb(chess);
    const tokId = chess?.skill?.overrideTokenKey ?? (chess?.tokens ?? []).find((x) => /shadow|doll/.test(String(x))) ?? 'token_10022_kazema_shadow';
    const ds = num(t.damage_scale);
    // `k` (2026-11-03, docs/rules/audio.md 「키트가 사건에 싣는 소리 키」): the talent ability Talents/1 (ActiveBuffAbility
    // kazema_standin[damage]) of the summoned <替身> (its AppearTalent) or of her stand-in state [추정·엔진: kazema_switchend's
    // OnRallyPointLikeReborn at the end of kazema[switch2stand] is the moment; how a plain Talent casts from it was not followed]
    const origami = (/** @type {Battle} */ battle, /** @type {Unit} */ src, /** @type {number} */ atk, /** @type {string | null} */ k) => {
      battle.fx('aoe', { x: src.x, y: src.y, radius: 1.5, id: src.id, skill: 'origami', ...(k ? { k } : null) });
      if (!(ds > 0)) return;
      for (const e of battle.enemies) {
        if (!e.alive || e.hidden || e.isFlying || e.s.flags.untargetable || cheb(src, e) > 1) continue;
        battle.dealDamage(src, e, { amount: atk * ds, type: 'arts', isSkill: true, canDodge: false, tags: ['talent'] });
      }
    };
    return {
      // PRTS 特性备注 「<替身>状态下可对空，由技能产生的召唤物不可对空」: the trait's <替身> state targets flyers (targeting.js
      // canTargetEnemy reads `dollHitsFly` with Unit.trait.doll); S2's summoned <替身> (a token with its own profile) does not
      trait: { dollHitsFly: true },
      skills: {
        skchr_kazema_2: {
          kind: 'duration', mods: { atkPct: num(bb.atk) },
          onStart({ battle, unit }) {
            const loss = unit.hp * num(bb.hp_ratio);
            // (silent: kazema_s_2's DamageViaCurHpRatio creates no effect — docs/rules/fx.md 「효과 없는 주기적 유실」)
            if (loss > 0 && unit.hp - loss >= 1) battle.loseHp(unit, loss, { silent: true, source: unit });
            const keys = absoluteRangeKeys(AROUND, unit.tileR, unit.tileC, unit.dir, 0);
            const [tile] = betterEnemyTiles(battle, unit, summonTiles(battle, unit, { keys }), 1, { canHitFly: true }, keys);
            if (!tile) return;
            const doll = battle.spawnToken(unit, tokId, tile[0], tile[1], {});
            if (!doll) return;
            unit.mem.doll = doll;
            battle.fx('summon', { x: doll.x, y: doll.y, id: doll.id, token: tokId });
            origami(battle, doll, doll.s.atk, doll.defId === 'token_10022_kazema_shadow' ? 'kazema:t1token' : null);
          },
          onEnd({ battle, unit }) {
            const d = unit.mem.doll;
            if (d && d.alive) battle.retreat(d, { reason: 'expired', permanent: true, dying: true });
            unit.mem.doll = null;
          },
        },
        skchr_kazema_1: {
          kind: 'instant', attack: { atkScale: num(bb.atk_scale, 1) },
          onAttack({ battle, unit }) {
            const loss = unit.s.maxHp * num(bb.hp_ratio);
            // (silent: kazema_s_1's DamageViaMaxHpRatio creates no effect)
            if (loss > 0 && unit.alive) battle.loseHp(unit, loss, { silent: true, source: unit, tags: ['skill'] });
          },
        },
      },
      talents: [{ install(battle, unit) {
        const bonus = num(tb.atk);
        battle.on('tick', () => {
          const sub = up(unit) && !!unit.findBuff('trait:substitute');
          if (sub && !unit.mem.kzSub) {
            unit.mem.kzSub = true;
            const ts = battle.tokenDef(tokId, unit)?.stats ?? null; // the owner's module variant (DESIGN §16)
            const mods = {};
            if (num(ts?.atk) > 0) mods.atkFlat = (num(ts.atk) - unit.base.atk) * (unit.s.baseAtk / unit.base.atk);
            if (ts && Number.isFinite(ts.def)) mods.defFlat = (ts.def - unit.base.def) * (unit.s.baseDef / unit.base.def);
            if (bonus > 0) mods.atkPct = bonus;
            battle.addBuff(unit, { key: 'kazema:doll', mods, tags: ['trait'] });
            origami(battle, unit, unit.s.atk, 'kazema:t1');
          } else if (!sub && unit.mem.kzSub) {
            unit.mem.kzSub = false;
            battle.removeBuff(unit, 'kazema:doll');
          }
        }, { owner: unit });
      } }],
    };
  },
};
