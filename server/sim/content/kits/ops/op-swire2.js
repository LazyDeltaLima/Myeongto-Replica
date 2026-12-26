// server/sim/content/kits/ops/op-swire2.js — 琳琅诗怀雅 (char_1033_swire2) kit, tier 3.
// Conventions of the tier-3 kits: ../shared/tier3.js; kit contract and rules: ../README.md.

import { COLS, FATAL_PRIO } from '../../../constants.js';
import {
  num, defOf, talentBb, moduleTalentBb, selectedId, altSkills, alive, gridKeys, fx, textNum, freeTile,
  groundTile,
} from '../shared/tier3.js';
import { powi } from '../../../detmath.js';
import { betterEnemyTiles } from '../shared/tier1.js';
/** @import { KitFns, Tile } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { Profile } from '../../../professions.js' */

/**
 * 琳琅诗怀雅 S2 “见面礼”'s placement range: range_table "x-6" — her tile and the two tiles beyond it in each of the four
 * directions (symmetric: her facing does not matter). PRTS 备注 "香槟炸弹放置范围：x-6"; the client charpack (char_1033_swire2,
 * mode S2) gives its SpawnToken selector `_rangeId` "x-6". The skill's own rangeId (1-1) is her attack range, not this.
 */
const SWIRE2_BOMB_GRID = Object.freeze([[2, 0], [1, 0], [0, -2], [0, -1], [0, 0], [0, 1], [0, 2], [-1, 0], [-2, 0]]);

/**
 * Merchant trait with a callback on every successful DP payment (琳琅诗怀雅 大买家). Same rules as professions.js.
 * @param {(battle: Battle, unit: Unit, cost: number) => void} onPay
 */
function merchantInstall(onPay) {
  return (/** @type {Battle} */ battle, /** @type {Unit} */ unit) => {
    const iv = /** @type {Profile} */ (unit.profile).merchantInterval ?? 3;
    const cost = /** @type {Profile} */ (unit.profile).merchantCost ?? 3;
    battle.every(iv, () => {
      if (!alive(unit)) return;
      const pl = battle.getPlayer(unit.ownerId);
      if (!pl) return;
      if (pl.dp >= cost) {
        battle.addDp(unit.ownerId, -cost);
        battle.headText(unit, 'cost', -cost);   // swire2_tr
        onPay(battle, unit, cost);
        battle.emit('merchantPay', { unit, cost });
      } else battle.retreat(unit, { reason: 'merchant', dying: false });
    }, { owner: unit });
  };
}

/** @type {KitFns} */
export default {
  // ---- 3_04 琳琅诗怀雅 · 行商 — S2 “见面礼” (passive): with a coin and a free tile of range x-6 her attack's turn
  //      throws a champagne bomb instead (onto an enemy's tile when one stands there; bombTurn);
  //      大买家: coin at skill start + coin & ATK stack per trait payment; 破财消灾: DP-paid revive (cost doubles)
  //      S1 仗义疏财 (passive, 2 coins): with a coin and an injured ally (< 70 % HP) in the 3×3 around her — herself
  //      included — her attack's turn is a heal of attack@heal_scale × ATK instead (the client's HealAlly before Attack),
  //      with or without an enemy to attack (the client's S1 attack trigger is an AlwaysTrigger; healTurn). S3 千金一掷 (持续时间无限): attacks hit twice, kills give a coin;
  //      it stays open until she leaves the field, keeping its coins (cap bb.sp = 10): PRTS 卫戍协议/帮助 技能操作
  //      「通常不会自动关闭技能」, and the skill spends its coins only when 「主动关闭」, which this mode never does — so no coin
  //      burst and no push (maintainer decision 2026-10-22, withdrawing the inherited 2026-10-04 close at the cap).
  //      精锐 module MER-Y: ATK +4 % per trait payment (≤ 5 stacks).
  char_1033_swire2: (bb, chess, def) => {
    const d = defOf(chess, def);
    const t0 = talentBb(d, 0), t1 = talentBb(d, 1);
    const sel = selectedId(chess, d);
    const S1 = 'skchr_swire2_1', S2 = 'skchr_swire2_2', S3 = 'skchr_swire2_3';
    // "携带此技能时金币上限为N": the SELECTED skill's cap
    const coinMax = num(bb.sp, 3);
    const coinCost = Math.abs(num(bb['attack@sp'], -1)) || 1;
    const modTal = moduleTalentBb(chess);
    const tokenId = chess?.skill?.overrideTokenKey ?? (d.tokens || []).find((/** @type {unknown} */ t) => /gdtrap/.test(String(t))) ?? 'token_10031_swire2_gdtrap';
    const addCoins = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {number} */ n) => {
      const before = unit.mem.coins ?? 0;
      unit.mem.coins = Math.min(coinMax, before + n);
      if (unit.mem.coins > before) fx(battle, 'coin', unit, { n: unit.mem.coins });
    };
    const hs = num(bb['attack@heal_scale'], num(bb.heal_scale, 0));
    const healRatio = textNum(d.skill?.description, /血量不足(\d+)%/, 70) / 100;
    /**
     * 仗义疏财 — official text 「消耗一枚金币，下一次攻击会为周围八格内血量不足70%的一名友方单位恢复相当于攻击力40%的生命」. The client
     * (char_1033_swire2, mode S1): her attack is the AbilitySelectableGroup Body/Trigger, which as an attack turn starts casts
     * the first of its configs that can cast (the client's `_DoCastInternal`) — [0] HealAlly, triggered by the
     * coin buff swire2_can_use_gold AND an ally of its selector, `_animKey "Skill_1"`, the heal on its OnAttack event
     * (`_waitForAttackEvent`); [1] Attack. So with a coin and an injured ally the whole turn is the heal and no enemy is
     * hit (until 2026-10-22 the heal rode on the attack's strike and the attack still hit — maintainer decision
     * 2026-10-22 「공식대로」). The turn needs no enemy (checked against the official client): mode S1's attack trigger
     * (`UnitMode._attackTrigger`) is an `AlwaysTrigger`, whose Search is always true, so her idle state starts an attack
     * turn whenever the group is ready (`Character._SearchAttackTarget`), and with no enemy the group still tries
     * HealAlly first — with no enemy around she heals too (community report #5 「琳琅诗怀雅1技能不会主动奶身边受伤的干员」,
     * kept since 2026-10-04 as a deviation that turned out to be the official behaviour). With neither a heal nor an
     * enemy the turn casts nothing. The turn (`healTurn`, the trait's `attackTurn`: ai.js startTurn) takes the attack
     * interval; Heal has `_selectTargetTiming` 0 and `_animKey "Skill_1"`: the ally is the turn's start's, healed on the
     * OnAttack frame of that clip if still on the field — above 70 % by then too. The coin goes at the strike (ActionToOwner on
     * ON_SPELL_ON, which comes before the targets are looked at); a stun, freeze or disarm before it cancels it, coin kept.
     * 「周围八格」 includes herself: the client charpack (char_1033_swire2, mode S1, ability HealAlly) selects with range
     * x-4 — the 3×3 with her own tile — ally side, `_excludeOwner` 0, max HP ratio 0.7, one target. Until 0.2.0 she was
     * left out and never healed herself (community report of 2026-10-06 「琳琅诗怀雅不会治疗自己」).
     */
    const healTurn = (/** @type {Battle} */ battle, /** @type {Unit} */ unit) => {
      if (!(hs > 0) || (unit.mem.coins ?? 0) < coinCost) return null;
      const healable = (/** @type {Unit} */ a) => {
        if (!alive(a) || a.hidden || a.kind === 'device' || a.hpRatio >= healRatio) return false;
        if (a !== unit && (a.s.flags.noHeal || a.profile?.noHeal || !battle.allySelectable(a, unit))) return false; // 禁疗 / 孤立 / category TRAP_OR_ITEM: never a heal target
        if (a === unit && a.s.flags.healFree) return false; // her own 禁疗 (HEAL_FREE) stops a heal of herself too
        return Math.max(Math.abs(a.tileR - unit.tileR), Math.abs(a.tileC - unit.tileC)) <= 1; // x-4: the 3×3, her tile too
      };
      /** @type {Unit | null} */
      let best = null;
      for (const a of battle.allyUnits) {
        if (!healable(a)) continue;
        if (!best || a.hpRatio < best.hpRatio || (a.hpRatio === best.hpRatio && a.deploySeq < best.deploySeq)) best = a;
      }
      if (!best) return null;
      const target = best;
      return {
        clip: unit.def?.attackAnim?.signals?.healAlly ?? null,
        start: (/** @type {{ action: number }} */ t) => {
          battle._ev(['face', unit.id, target.id]);   // HealAlly `_faceToTarget`
          // Skill_1 over the cast (render SIGNAL_CLIPS: the attack role's `signals`)
          fx(battle, 'swire2Heal', unit, { signal: 'healAlly', t: t.action, target: target.id, k: 'swire2:heal' }); // the HealAlly child's START
        },
        strike: () => {
          unit.mem.coins -= coinCost;
          const on = alive(target) && target.deployed && !target.hidden;
          if (on) battle.heal(unit, target, unit.s.atk * hs);
          fx(battle, 'coin', unit, { n: unit.mem.coins, ...(on ? { heal: target.id, skill: 'swire2_1', k: 'swire2:healhit' } : null) }); // its heal landing
        },
      };
    };
    /**
     * “见面礼” — 「消耗一枚金币在范围内一个可放置且可通行的地面放置香槟炸弹」. The client charpack (char_1033_swire2, mode S2)
     * makes her attack a priority composite: first the SpawnToken ability (animation Skill_2) whose trigger needs BOTH a
     * tile of its selector (range x-6; melee-buildable, walkable, low ground — the tile options of the selector) and her
     * coin buff (swire2_can_use_gold), else her normal attack (which needs a target). So a bomb takes her attack's turn,
     * enemies or not: with no enemy around she still spends her coins on the free tiles of x-6 (PRTS 备注 「否则随机放置香槟
     * 至可部署的地块」), and only a full x-6 (or no coin) lets her coins pile up to the cap.
     * The turn (the trait's `attackTurn`: ai.js startTurn; checked against the official client) takes the attack interval as an
     * attack does: Skill_2 scaled to it (`_maxAnimScale` −1), the bomb on its OnAttack frame (0.333 of 1 s; Attack's is 0.2 —
     * PRTS 备注 「每次放置香槟时若正在攻击敌人，会短暂延长攻击抬手间隔」). The tile is taken then, not at the start
     * (`_selectTargetTiming` 1 BEFORE_SPELL_START), and none left gives the turn back, coin kept; the coin goes at the strike
     * (ActionToOwner on ON_SPELL_ON). A stun, freeze or disarm before it cancels the throw, coin kept, the interval spent.
     * The tile: the selector's `_filterType` BETTER_ENEMY_WITH_COLLIDER with `_targetMotion` WALK (tier1 betterEnemyTiles) — the
     * one a ground enemy stands on, by the best of them in her attack's target order; else the one nearest the first ground
     * enemy of x-6 (one standing on an occupied tile); else at random. A free tile: inside the field, nobody on it, no
     * knocked-out operator's tile (freeTile; an enemy on it does not count), walkable ground a melee unit may stand on
     * (groundTile).
     */
    const bombTiles = (/** @type {Battle} */ battle, /** @type {number[]} */ keys) => {
      /** @type {Tile[]} */
      const out = [];
      for (const k of keys) {
        const r = (k / COLS) | 0, c = k % COLS;
        if (freeTile(battle, r, c) && groundTile(battle, r, c)) out.push([r, c]);
      }
      return out;
    };
    const bombTurn = (/** @type {Battle} */ battle, /** @type {Unit} */ unit) => {
      if ((unit.mem.coins ?? 0) < coinCost) return null;
      const keys = [...gridKeys(SWIRE2_BOMB_GRID, unit)];
      if (!bombTiles(battle, keys).length) return null;
      return {
        clip: unit.def?.attackAnim?.signals?.spawnToken ?? null,
        // the throw is the SpawnToken ability (`_animKey "Skill_2"`): its clip as a whole swing (render SIGNAL_CLIPS)
        start: (/** @type {{ action: number }} */ t) => fx(battle, 'swire2Throw', unit, { signal: 'spawnToken', t: t.action, k: 'swire2:throw' }),
        strike: () => {
          const [tile] = betterEnemyTiles(battle, unit, bombTiles(battle, keys), 1, { ...unit.profile, canHitFly: false }, keys);
          if (!tile) return false;
          unit.mem.coins -= coinCost;
          const bomb = battle.spawnToken(unit, tokenId, tile[0], tile[1]);   // (its own kit: content/tokens.js champagne)
          if (bomb) fx(battle, 'summon', bomb, { src: unit.id, token: tokenId, coins: unit.mem.coins });
        },
      };
    };
    const installS3 = (/** @type {Battle} */ battle, /** @type {Unit} */ unit) => { // 千金一掷: "击倒敌人时获得一枚金币"
      battle.on('kill', (ctx) => {
        if (ctx.killer === unit && ctx.victim.side === 'enemy' && unit.skill?.active) addCoins(battle, unit, 1);
      }, { owner: unit });
    };
    return {
      skills: {
        skchr_swire2_2: { kind: 'passive', affecting: true }, // S1 / S2: an AppearSkill whose ActiveBuffAbility gives a buff without end
        ...altSkills(chess, d, bb, {
          [S1]: () => ({ kind: 'passive', affecting: true }), // (coins → heals: healTurn)
          // never closed in this mode: no coin burst, push or coin spending when it ends
          [S3]: () => ({ kind: 'toggle', attack: { hits: 2 } }),
        }),
      },
      trait: {
        // the abilities of her attack group before Attack (S2's SpawnToken, S1's HealAlly) take its turn
        ...(sel === S2 || sel == null ? { attackTurn: bombTurn } : {}),
        ...(sel === S1 ? { attackTurn: healTurn } : {}),
        install: merchantInstall((/** @type {Battle} */ battle, /** @type {Unit} */ unit) => {
          // MER-Y "每次特性消耗费用时攻击力+4%，最多可以叠加5次" (any time, not only during the skill)
          if (modTal && num(modTal.atk) > 0) {
            battle.addBuff(unit, { key: 'trait:swire2_module', refresh: 'stack', stacks: 1, maxStacks: Math.max(1, num(modTal.max_stack_cnt, 5)), mods: { atkPct: num(modTal.atk) } });
          }
          if (!unit.skill?.active) return; // "技能期间"
          addCoins(battle, unit, num(t0.trait_sp, 1));
          const max = Math.max(1, num(t0.max_stack_cnt, 8)), was = /** @type {BuffRec | null} */ (unit.findBuff('talent:swire2_buyer'))?.stacks ?? 0;
          const b = battle.addBuff(unit, { key: 'talent:swire2_buyer', refresh: 'stack', stacks: 1, maxStacks: max, mods: { atkPct: num(t0.atk) }, visible: true });
          // swire2_t_1[atk]'s effect, and [max]'s at max_stack_cnt (render/fxstatus.js STACK_FX)
          if (b && b.stacks !== was) battle.fx('stacks', { x: unit.x, y: unit.y, id: unit.id, buff: 'talent:swire2_buyer', n: b.stacks, max });
        }),
      },
      install(battle, unit) {
        if (sel === S3) installS3(battle, unit);
      },
      talents: [
        { install(battle, unit) { // 大买家: "开启技能时获得1枚金币" (a passive starts at every deployment, S3 when cast)
          battle.on('deploy', (ctx) => {
            if (ctx.unit !== unit) return;
            unit.mem.coins = 0;
            if (unit.skill?.kind === 'passive') addCoins(battle, unit, num(t0.sp, 1));
          }, { owner: unit });
          battle.on('skillSucceed', (ctx) => { if (ctx.unit === unit && unit.skill?.kind !== 'passive') addCoins(battle, unit, num(t0.sp, 1)); }, { owner: unit });
        } },
        { install(battle, unit) { // 破财消灾
          // the doubling cost restarts at 5 with every deployment: PRTS 备注 「再部署时重置本天赋费用消耗」 — the client buff
          // swire2_t_2 keeps the doubled `cost` in its own blackboard, built anew when she is deployed (a battle start, 联防
          // included — a new battle —, a redeploy, a 突袭 再部署). Until 0.2.0 a redeploy kept the doubled cost (community
          // report of 2026-10-06 「正常对局中死亡之后再部署复活费用也应该重置」)
          battle.on('deploy', (ctx) => { if (ctx.unit === unit) unit.mem.saveCount = 0; }, { owner: unit });
          battle.on('fatal', (ctx) => {
            if (ctx.unit !== unit || ctx.prevented) return;
            const n = unit.mem.saveCount ?? 0;
            const cost = Math.abs(num(t1.cost, -5)) * powi(num(t1.cost_multi, 2), n);
            const pl = battle.getPlayer(unit.ownerId);
            if (!pl || pl.dp + 1e-9 < cost) return;
            battle.addDp(unit.ownerId, -cost);
            battle.headText(unit, 'cost', -cost);   // swire2_t_2
            unit.mem.saveCount = n + 1;
            ctx.prevented = true;
            unit.hp = Math.max(1, unit.s.maxHp * num(t1.hp_ratio, 0.7));
            fx(battle, 'revive', unit, { cost });
          }, { owner: unit, priority: FATAL_PRIO.talent });
        } },
      ],
    };
  },
};
