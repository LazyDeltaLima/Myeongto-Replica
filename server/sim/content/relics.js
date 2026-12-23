// server/sim/content/relics.js — what the relics of a 飞升 match do (feat, shared/ascensionRelics.js; docs/rules/sim.md
// 「승천의 유물」). A relic's effect is looked up by its id in one of two tables, or in both:
//   BATTLE_RELICS  id → (battle, holding) => void, at the start of every battle of the match that concerns its holder
//   PREP_RELICS    id → the prep-side handler object of server/match/effectsMeta.js (onRoundStart, onPrice, onSpend …),
//                  registered as `relic:<id>` and run for the players who hold the relic
// An effect reads its numbers from the relic's record (`relic.values`) and holds none of its own.
//
// A battle gets the relics in `flags.relics`, playerId → what the player holds, in pick order (Match.relicFlags,
// server/match/match/ascension.js); no flag: nobody holds one, or not a 飞升 match. It lists the players whose boards are on
// the field, and in 联防 also the players whose leaks are fought: what a relic does to enemies follows the enemy's
// `sourcePlayerId` there (maintainer decision 2026-12-23), so a holder may have no board on the field (`player` null).
// Every relic of the table has a handler or is on the to-do list of test/content/ascension_relics.test.js.

import { ascensionRelic } from '../../../shared/ascensionRelics.js';
/** @import { Battle } from '../Battle.js' */
/** @import { MetaRegistry, MetaHandlers } from '../../match/effectsMeta.js' */
/** @import { AscensionRelic } from '../../../shared/ascensionRelics.js' */

/**
 * A relic as its holder has it (PlayerState.relics): its id and the round of its pick, plus whatever the match counts
 * for it — plain JSON values, since a battle spec crosses the wire.
 * @typedef {{ id: string, round: number, [count: string]: unknown }} HeldRelic
 * @typedef {{ playerId: string, player: Battle['players'][number] | null, relic: AscensionRelic, held: HeldRelic }} Holding
 */

/** @type {Readonly<Record<string, (battle: Battle, holding: Holding) => void>>} */
export const BATTLE_RELICS = Object.freeze({});

/** @type {Readonly<Record<string, MetaHandlers>>} */
export const PREP_RELICS = Object.freeze({});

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
