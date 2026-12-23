// server/sim/content/relics.js — what the relics of a 飞升 match do (feat, shared/ascensionRelics.js; docs/rules/sim.md
// 「승천의 유물」). A relic's effect is looked up by its id in one of two tables, or in both:
//   BATTLE_RELICS  id → (battle, holding) => void, at the start of every battle of the match that concerns its holder
//   PREP_RELICS    id → the prep-side handler object of server/match/effectsMeta.js (onRoundStart, onPrice, onSpend …),
//                  registered as `relic:<id>` and run for the players who hold the relic; onRelicTake runs once, for the
//                  relic just picked (Match.takeRelic)
// An effect reads its numbers from the relic's record (`relic.values`) and holds none of its own.
//
// A battle gets the relics in `flags.relics`, playerId → what the player holds, in pick order (Match.relicFlags,
// server/match/match/ascension.js); no flag: nobody holds one, or not a 飞升 match. It lists the players whose boards are on
// the field, and in 联防 also the players whose leaks are fought: what a relic does to enemies follows the enemy's
// `sourcePlayerId` there (maintainer decision 2026-12-23), so a holder may have no board on the field (`player` null).
// Every relic of the table has a handler or is on the to-do list of test/content/ascension_relics.test.js.

import { ascensionRelic } from '../../../shared/ascensionRelics.js';
import { activeBondIds, bondLayers, bondMembers, directMods, isCoreBond, isGroundOp, onField, passiveBuff, playerOps, tierOf } from './support/index.js';
/** @import { Battle } from '../Battle.js' */
/** @import { Unit } from '../units.js' */
/** @import { MetaRegistry, MetaHandlers, MetaCtx } from '../../match/effectsMeta.js' */
/** @import { PlayerState } from '../../match/PlayerState.js' */
/** @import { AscensionRelic } from '../../../shared/ascensionRelics.js' */

/**
 * A relic as its holder has it (PlayerState.relics): its id and the round of its pick, plus whatever the match counts
 * for it — plain JSON values, since a battle spec crosses the wire.
 * @typedef {{ id: string, round: number, [count: string]: unknown }} HeldRelic
 * @typedef {{ playerId: string, player: Battle['players'][number] | null, relic: AscensionRelic, held: HeldRelic }} Holding
 */

/** The numbers of the relic whose prep-side handler runs. @param {MetaCtx} ctx */
const valuesOf = (ctx) => /** @type {AscensionRelic} */ (ctx.source.relic).values;
/** The holder's record of that relic, where a handler keeps its count. @param {MetaCtx} ctx */
const heldOf = (ctx) => /** @type {HeldRelic} */ (ctx.source.held);
const count = (/** @type {unknown} */ n) => Math.max(0, Math.trunc(Number(n) || 0));

/**
 * The relic's buff on operators of the holder, the whole battle (knocked out and redeployed too).
 * @param {Battle} battle @param {Holding} h @param {readonly Unit[]} ops @param {Record<string, number> | null} mods @param {Parameters<typeof passiveBuff>[4]} [extra]
 */
function buffOps(battle, h, ops, mods, extra) {
  for (const u of ops) passiveBuff(battle, u, `relic:${h.relic.id}`, mods, extra);
}

/** ASPD for every operator of the holder. @param {Battle} battle @param {Holding} h @param {number} aspd */
function aspdForAll(battle, h, aspd) {
  if (aspd > 0) buffOps(battle, h, playerOps(battle, h.playerId), { aspd });
}

/** @typedef {AscensionRelic['values']} Values */
/** Every operator of the holder gets `mods(values)`. @param {(v: Values) => Record<string, number>} mods */
const allOps = (mods) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => buffOps(battle, h, playerOps(battle, h.playerId), mods(h.relic.values));
/** Its melee operators do. @param {(v: Values) => Record<string, number>} mods */
const meleeOps = (mods) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) =>
  buffOps(battle, h, playerOps(battle, h.playerId).filter(isGroundOp), mods(h.relic.values));
/**
 * Every operator of the holder gets `mods(values, n)`, n = `howMany(ops)` of its board as the battle starts: an operator
 * knocked out later still counts (maintainer decision 2026-12-13).
 * @param {(ops: readonly Unit[]) => number} howMany @param {(v: Values, n: number) => Record<string, number>} mods
 */
const perOps = (howMany, mods) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  const ops = playerOps(battle, h.playerId), v = h.relic.values, n = Math.min(v.max ?? Infinity, howMany(ops));
  if (n > 0) buffOps(battle, h, ops, mods(v, n));
};
/** One operator of the holder, drawn anew in every battle, gets `mods`. @param {(v: Values, battle: Battle, h: Holding) => Record<string, number>} mods */
const randomOp = (mods) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  const ops = playerOps(battle, h.playerId);
  if (ops.length) buffOps(battle, h, [battle.rng.pick(ops)], mods(h.relic.values, battle, h));
};
/** “刀舞” / 凝冰砥石 / 生还者合约: which operator is not known before the battle — the stats preview leaves them out (Match.relicFlags). */
export const RANDOM_RELICS = ['rogue_1_relic_m10', 'rogue_3_relic_fight_8', 'rogue_2_relic_fight_158'];

/** The holder's active core bond with the most layers (ties: data order), null for none. @param {Battle} battle @param {string} pid */
const topCoreBond = (battle, pid) => activeBondIds(battle, pid).filter((id) => isCoreBond(id, battle))
  .reduce((/** @type {string | null} */ best, id) => (best === null || bondLayers(battle, pid, id) > bondLayers(battle, pid, best) ? id : best), null);

const maxHp = allOps((v) => directMods({ hp: v.hp }));
const def = allOps((v) => directMods({ def: v.def }));
const spRecovery = allOps((v) => ({ spRecoveryFlat: v.sp })); // read by the skills that recover SP over time alone
const regen = allOps((v) => ({ hpRegenRatio: v.regen }));

/**
 * Runs `apply(enemy, share)` on every enemy the holder's relics weaken, as it spawns — before its own content reads its
 * numbers (content/enemies.js, priority 100). `share` scales what the relic does (partOf; an addend is multiplied by it;
 * maintainer decision 2026-12-23): in 联防 1 for the enemies the holder let through, none for the others; elsewhere one
 * player's part of the field, so two holders of one relic have its effect once and one of two half of it. A device or a
 * token on the enemies' side is no enemy (its record is not in data/enemies.json): the round's enemy effects do not reach
 * it either.
 * @param {Battle} battle @param {Holding} h @param {(enemy: Unit, share: number) => void} apply
 */
function onEnemies(battle, { playerId }, apply) {
  const part = battle.players.length > 1 ? 0.5 : 1; // a pair field
  battle.on('enemySpawn', (/** @type {{ enemy: Unit & { sourcePlayerId?: string | null } }} */ { enemy }) => {
    const share = battle.kind !== 'unite' ? part : enemy.sourcePlayerId === playerId ? 1 : 0;
    if (share && battle.data.getEnemy(enemy.defId)) apply(enemy, share);
  }, { priority: 110 });
}

/** A multiplier's part on a field of two: the geometric mean with the other player's ×1. @param {number} mul @param {number} share 1 or 0.5 */
const partOf = (mul, share) => (share === 1 ? mul : Math.sqrt(mul));

/** The relic's buff on an enemy: one per holder, both players of a pair field may hold it. @param {Holding} h */
const enemyKey = (h) => `relic:${h.relic.id}:${h.playerId}`;
/** A relic that gives every enemy the modifiers `mods(values, share)`. @param {(v: AscensionRelic['values'], share: number) => Record<string, number>} mods */
const enemyMods = (mods) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) =>
  onEnemies(battle, h, (e, share) => { passiveBuff(battle, e, enemyKey(h), mods(h.relic.values, share)); });
const enemyPhys = enemyMods((v, share) => ({ physTakenMul: partOf(1 + v.phys, share) }));
const enemyArts = enemyMods((v, share) => ({ artsTakenMul: partOf(1 + v.arts, share) }));
const enemyAtk = enemyMods((v, share) => ({ atkMul: partOf(1 - v.atk, share) }));
const enemyDef = enemyMods((v, share) => ({ defMul: partOf(1 - v.def, share) }));

/**
 * Max HP goes into the base value, which the 频次 enemies' hit count is taken from (enemies/archetypes.js times). The
 * leaders' HP is the shared pool, made smaller as the match makes it (server/match/finalAssault.js leaderHpMul).
 * @param {Battle} battle @param {Holding} h
 */
const enemyHp = (battle, h) => onEnemies(battle, h, (e, share) => {
  if (e.bossPool) return;
  e.base.maxHp *= partOf(1 - h.relic.values.hp, share);
  e.markDirty();
  e.hp = e.s.maxHp;
});
/** “黑夜呢喃” / 镶金骨骰 / 《大静谧》: the leader pool's too (server/match/finalAssault.js leaderHpMul). */
export const ENEMY_HP_RELICS = ['rogue_1_relic_a09', 'rogue_1_relic_a08', 'rogue_1_relic_a10'];

/** 投币玩具 / 骑士戒律·新编 / 金酒之杯: the round's payments (PlayerState.round.spent, battleHeld), a sale not taken off. */
const spentAspd = (/** @type {Battle} */ battle, /** @type {Holding} */ h) =>
  aspdForAll(battle, h, h.relic.values.aspd * Math.floor(count(h.held.spent) / h.relic.values.funds));
/** The relics whose effect reads what the round spent. */
const SPENT_RELICS = ['rogue_1_relic_q26', 'rogue_1_relic_q27', 'rogue_1_relic_q28'];

/** 《杜林地上环游记》, whose leaks a client's result may report as not counted (freeLeaks). */
const DURIN = 'rogue_1_relic_q08';

/** @type {Readonly<Record<string, (battle: Battle, holding: Holding) => void>>} */
export const BATTLE_RELICS = Object.freeze({
  ...Object.fromEntries(SPENT_RELICS.map((id) => [id, spentAspd])),

  // the first enemies to reach the goal cost no LP: such a leak is not counted, so the battle can still be perfect and the
  // enemy does not go on to 联防. A boss field charges the team by `lpr`. What still stands at the time limit has not
  // reached the goal. [ASSUMED·자료 없음: not in 联防, where the enemies are fought a second time]
  [DURIN](battle, { player, relic }) {
    if (!player || battle.kind === 'unite') return;
    const boss = battle.kind === 'boss' || battle.kind === 'hidden';
    let left = relic.values.leaks;
    battle.on('enemyExit', ({ enemy }) => {
      if (left <= 0 || enemy.isBoss || !(boss ? (enemy.lpr ?? 1) > 0 : enemy.counted)) return;
      left--;
      enemy.counted = false;
      enemy.lpr = 0;
    });
  },

  rogue_1_relic_a23: enemyPhys, rogue_1_relic_a24: enemyPhys, rogue_1_relic_a25: enemyPhys,
  rogue_1_relic_a26: enemyArts, rogue_1_relic_a27: enemyArts, rogue_1_relic_a28: enemyArts,
  // “文明的存续”
  rogue_1_relic_q32: enemyMods((v, share) => ({ trueTakenMul: partOf(1 + v.pure, share) })),
  rogue_1_relic_a02: enemyAtk, rogue_1_relic_a03: enemyAtk, rogue_1_relic_a04: enemyAtk,
  rogue_1_relic_a06: enemyDef, rogue_1_relic_a07: enemyDef,
  ...Object.fromEntries(ENEMY_HP_RELICS.map((id) => [id, enemyHp])),
  // 眼熟的雕像
  rogue_1_relic_m06: enemyMods((v, share) => ({ aspd: -v.aspd * share })),
  // 移云者图腾
  rogue_3_relic_fight_26: enemyMods((v, share) => ({ moveMul: partOf(1 - v.speed, share) })),
  // “海洋的脉搏”
  rogue_2_relic_fight_42(battle, h) {
    aspdForAll(battle, h, h.relic.values.aspd);
    enemyMods((v, share) => ({ aspd: -v.enemyAspd * share }))(battle, h);
  },
  // 断杖-破解: follows the ranged operators on the field — the holder's own, in 联防 everyone's (the holder may have no
  // board there) [ASSUMED·자료 없음: whose operators count on a field of two]
  rogue_2_relic_fight_155(battle, h) {
    const everyone = battle.kind === 'unite';
    /** @type {Map<Unit, number>} */
    const enemies = new Map();
    let ranged = 0;
    const put = (/** @type {Unit} */ e, /** @type {number} */ share) => passiveBuff(battle, e, enemyKey(h), { resFlat: -h.relic.values.res * ranged * share });
    onEnemies(battle, h, (e, share) => { enemies.set(e, share); put(e, share); });
    battle.on('tick', () => {
      let n = 0;
      for (const u of battle.allyUnits) if (u.kind === 'op' && u.def?.position === 'RANGED' && (everyone || u.ownerId === h.playerId) && onField(u)) n++;
      if (n === ranged) return;
      ranged = n;
      for (const [e, share] of enemies) { if (e.alive) put(e, share); else enemies.delete(e); }
    });
  },

  rogue_1_relic_a20: maxHp, rogue_1_relic_a21: maxHp, rogue_1_relic_a22: maxHp,
  rogue_1_relic_a11: def, rogue_1_relic_a13: def,
  rogue_1_relic_q14: spRecovery, rogue_1_relic_q16: spRecovery, rogue_1_relic_q17: spRecovery,
  rogue_1_relic_a31: regen, rogue_1_relic_n04: regen,
  // 涌动之餐
  rogue_1_relic_sp05: allOps((v) => ({ healingTakenMul: 1 + v.heal, elemTakenMul: 1 - v.elem })),
  // 女皇之愿
  rogue_1_relic_n05: allOps((v) => ({ dodgePhys: v.dodge, dodgeArts: v.dodge })),
  // 乌萨斯毡毯
  rogue_2_relic_fight_152: meleeOps((v) => ({ elemTakenMul: 1 - v.elem })),
  // 折戟-破釜沉舟
  rogue_1_relic_p10: meleeOps((v) => directMods({ atk: v.atk, def: -v.def }, { aspd: v.aspd })),
  // 捕鳞蓑
  rogue_2_relic_fight_132: (battle, h) => buffOps(battle, h, playerOps(battle, h.playerId).filter((u) => !isGroundOp(u)), null, { flags: { camou: true } }),
  // 《第二经济改革法》: every deployment starts with it; a 【移动】 goes on with the SP it has
  rogue_1_relic_q13(battle, { playerId, relic }) {
    battle.on('deploy', (/** @type {{ unit: Unit, move?: boolean }} */ { unit, move }) => {
      if (unit.kind === 'op' && unit.ownerId === playerId && !move) unit.skill?.gainSp(relic.values.sp, 'init');
    });
  },
  // “永夜的窥视” [ASSUMED·자료 없음: the loss leaves the last HP, as 汲取者之心's does]
  rogue_3_relic_fight_6: (battle, h) => buffOps(battle, h, playerOps(battle, h.playerId), directMods({ atk: h.relic.values.atk }, { aspd: h.relic.values.aspd }), {
    interval: 1,
    onTick: (/** @type {{ unit: Unit }} */ { unit }) => { battle.loseHp(unit, Math.min(unit.hp - 1, h.relic.values.drain), { silent: true, sourceless: true, tags: ['relic:drain'] }); },
  }),
  // 铁卫-垒沙 / 残弩-连珠 / 老蒲扇
  rogue_3_relic_book_5: perOps((ops) => ops.filter(isGroundOp).length, (v, n) => ({ physTakenMul: 1 - v.phys * n })),
  rogue_3_relic_book_6: perOps((ops) => ops.filter((u) => u.def?.profession === 'SNIPER').length, (v, n) => ({ aspd: v.aspd * n })),
  rogue_1_relic_n11: perOps((ops) => new Set(ops.map((u) => u.def?.profession)).size, (v, n) => directMods({ atk: v.atk * n })),
  // 突击协议-利刃
  rogue_1_relic_n18(battle, h) {
    const bond = topCoreBond(battle, h.playerId);
    const ops = bond ? bondMembers(battle, h.playerId, bond) : [];
    buffOps(battle, h, ops, directMods({ atk: h.relic.values.atk * ops.length }));
  },
  rogue_1_relic_m10: randomOp((v) => ({ atkMul: 1 + v.stat, hpMul: 1 + v.stat })),
  rogue_3_relic_fight_8: randomOp((v) => ({ atkMul: 1 + v.stat, defMul: 1 + v.stat, hpMul: 1 + v.stat, blockCnt: v.block })),
  // the rounds since the pick: each had its battle
  rogue_2_relic_fight_158: randomOp((v, battle, h) => {
    const stat = v.stat + v.step * Math.max(0, battle.round - h.held.round);
    return directMods({ atk: stat, def: stat });
  }),
  // 无惧之刃 [ASSUMED·자료 없음: among equal tiers the highest base ATK, then board order]
  rogue_4_relic_fight_20(battle, h) {
    const [top] = [...playerOps(battle, h.playerId)].sort((a, b) => tierOf(b) - tierOf(a) || b.base.atk - a.base.atk);
    if (top) buffOps(battle, h, [top], directMods({ atk: h.relic.values.stat, def: h.relic.values.stat }));
  },

  // Friston.P: the perfect battles since the pick (PREP_RELICS counts them)
  rogue_3_relic_fight_29: (battle, h) => aspdForAll(battle, h, h.relic.values.aspd * Math.min(h.relic.values.max, count(h.held.perfects))),
});

/** @type {MetaHandlers} 古旧钱币 / 无瑕宝玉 */
const fundsNow = { onRelicTake: (ctx) => { ctx.addFunds(valuesOf(ctx).funds, 'relic'); } };

/** @type {Readonly<Record<string, MetaHandlers>>} */
export const PREP_RELICS = Object.freeze({
  rogue_1_relic_r11: fundsNow,
  rogue_1_relic_r13: fundsNow,
  // 幸运硬币
  rogue_1_relic_r30: { onRoundStart: (ctx) => { ctx.addFunds(valuesOf(ctx).funds, 'relic'); } },
  // 罗德岛战术电台
  rogue_1_relic_n17: { onRewardOffer: (ctx, ev) => { ev.count = Math.max(ev.count, valuesOf(ctx).choices); } },
  // 维多利亚“废铁”勋章: the price of the next level as it stands (it falls by 1 a round as usual)
  rogue_1_relic_r33: { onRelicTake: (ctx) => { ctx.discountLevelUp(valuesOf(ctx).cost); } },
  // 特殊抑制器: past the starting LP too (maintainer decision 2026-12-20)
  rogue_1_relic_r02: { onRelicTake: (ctx) => { ctx.addLp(valuesOf(ctx).lp); } },
  // 立体艺术装置: a player the battle left without LP gets none (it would be a second “时光之末”)
  rogue_2_relic_grace_54: {
    onRelicTake: (ctx) => { ctx.addLp(valuesOf(ctx).lp); },
    onBattleResult: (ctx) => { if (ctx.lp() > 0) ctx.addLp(valuesOf(ctx).each); },
  },
  // 古旧铸物 [ASSUMED·자료 없음: which operator — the highest tier, the first in board order among equals]
  rogue_1_relic_r16: {
    onRelicTake: (ctx) => {
      const tier = (/** @type {{ id: string }} */ p) => Number(ctx.chessRecord(p.id)?.tier) || 0;
      const normal = ctx.board().filter((p) => p.kind === 'chess' && !ctx.gd.isGolden(p.id) && ctx.gd.goldenIdOf(p.id));
      for (const p of normal.sort((a, b) => tier(b) - tier(a)).slice(0, valuesOf(ctx).count)) ctx.promote(p.uid);
    },
  },
  // 一份演讲稿: the operators bought this round, those bought before the pick too
  rogue_1_relic_r28: {
    onPrice: (ctx, ev) => {
      const { count: n, cost } = valuesOf(ctx);
      if (ev.kind === 'chess' && ctx.roundStats().chessBuys < n && ev.price > 1) ctx.modifyPrice(-Math.min(cost, ev.price - 1));
    },
  },
  // “时光之末”: once; the LP of the Final Assault are the team's, which nothing saves
  rogue_1_relic_q35: {
    onLpOut: (ctx, ev) => {
      const held = heldOf(ctx);
      if (held.used) return;
      held.used = true;
      ev.lp = valuesOf(ctx).lp;
    },
  },
  // Friston.P
  rogue_3_relic_fight_29: {
    onBattleResult: (ctx, ev) => {
      const held = heldOf(ctx);
      if (ev.perfect) held.perfects = Math.min(valuesOf(ctx).max, count(held.perfects) + 1);
    },
  },
});

/**
 * What a battle gets of a held relic (Match.relicFlags): the record, and for the relics that read it what the round spent.
 * @param {PlayerState} ps @param {HeldRelic} held @returns {HeldRelic}
 */
export const battleHeld = (ps, held) => ({ ...held, ...(SPENT_RELICS.includes(held.id) ? { spent: ps.round.spent } : null) });

/**
 * The leaks of a normal battle that 《杜林地上环游记》 may leave uncounted: a client's result reports no more
 * (server/match/fields.js validateClientResult).
 * @param {{ kind?: string, flags?: { relics?: Record<string, HeldRelic[]> } | null }} spec
 */
export function freeLeaks({ kind, flags }) {
  if (kind !== 'normal') return 0;
  return Object.values(flags?.relics ?? {}).flat().reduce((n, h) => n + (h.id === DURIN ? /** @type {AscensionRelic} */ (ascensionRelic(DURIN)).values.leaks : 0), 0);
}

/**
 * Runs the battle handler of every relic held; one that throws is recorded in battle.errors and the others still run.
 * @param {Battle} battle @param {typeof BATTLE_RELICS} [handlers] (a test's own)
 */
export function install(battle, handlers = BATTLE_RELICS) {
  const held = /** @type {Record<string, HeldRelic[]> | undefined} */ (battle.flags.relics);
  for (const [playerId, list] of Object.entries(held ?? {})) {
    const player = battle.players.find((p) => p.playerId === playerId) ?? null;
    for (const h of list) {
      const relic = ascensionRelic(h.id);
      if (!relic || !Object.hasOwn(handlers, h.id)) continue;
      try { handlers[h.id](battle, { playerId, player, relic, held: h }); } catch (e) { battle._handlerError(`relic:${h.id}`, null, e); }
    }
  }
}

/** @param {MetaRegistry} registry */
export function registerMeta(registry) {
  for (const [id, h] of Object.entries(PREP_RELICS)) registry.relic(id, h);
}
