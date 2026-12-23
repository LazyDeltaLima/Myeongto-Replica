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
import { passiveBuff, playerOps } from './support/index.js';
/** @import { Battle } from '../Battle.js' */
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

/** ASPD for every operator of the holder, the whole battle. @param {Battle} battle @param {Holding} h @param {number} aspd */
function aspdForAll(battle, h, aspd) {
  if (!h.player || !(aspd > 0)) return;
  for (const u of playerOps(battle, h.playerId)) passiveBuff(battle, u, `relic:${h.relic.id}`, { aspd });
}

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
