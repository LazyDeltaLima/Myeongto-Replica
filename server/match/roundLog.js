// server/match/roundLog.js — what a match hands to opts.onRound (feat, maintainer decision 2026-12-23): one plain record
// when the first round starts (`r: 0`: the match and its seats) and one after every settled round (LP, leaks, bonds, board,
// the 临界 picks), written to the server log by server/local-stats.js. For balancing after the fact: the match only
// builds the records — nothing here draws from an rng, changes the match or reaches a client, and without opts.onRound
// nothing is built. Seats are numbers; no playerId is in a record.
//
//   { r: 0, stage, boss, hidden, types, bans, players: [{ seat, name, bot, band, lp }] }
//   { r, players: [Row] }                                         a normal round
//   { r, pool: { maxHp, dealt }, lp0, lp1, over, won, players: [Row] }     最终攻势 / 隐秘核心: the shared LP before and after,
//                                                                 `over` = the LP the overtime drained
//   Row = { seat, lp, loss?, leaks, keys?, sent?, through?, help?, out?, ai?, off?, gaveUp?, lv, units, elite, items, spent,
//           refr, bonds: [[bondId, count, layers, active 0/1]], dmg?, picks? }
//     loss       the round's LP charge (absent in a boss round: the LP is shared)
//     leaks/keys counted leaks of the own battle, and of which enemies ({ enemyKey: n })
//     sent/through   as a 联防 leaker: enemies sent in and still through; help: 1 = as a helper
//     out / ai / off / gaveUp  eliminated by this round / the AI plays the seat / disconnected / surrendered in this round
//     lv units elite items     shop level, operators on the board, the elite ones, the equipment they wear
//     spent refr     funds spent and shop refreshes of the prep
//     dmg        damage the leader pool credited the player
//     picks      临界 picks of this prep: [{ kind: 'enemyCard' | 'relic', offer: [ids], pick: index, auto?: 1 }]

/** @import { Match } from './Match.js' */
/** @import { PlayerState } from './PlayerState.js' */
/** @import { PlayerResult } from '../sim/battle/lifecycle.js' */
/** @typedef {import('./unite.js').UnitePlan} UnitePlan */
/** One pick of a 临界 match (PlayerState.pickLog); `refused`: the relics offered before, drawn again. @typedef {{ round: number, kind: string, offer: string[], pick: number, auto?: 1, refused?: string[] }} PickLog */
/**
 * @typedef {{ seat: number, lp: number, loss?: number, leaks: number, keys?: Record<string, number>, sent?: number, through?: number,
 *   help?: 1, out?: 1, ai?: 1, off?: 1, gaveUp?: 1, lv: number, units: number, elite: number, items: number, spent: number, refr: number,
 *   bonds: [string, number, number, 0 | 1][], dmg?: number, picks?: Omit<PickLog, 'round'>[] }} RoundRow
 * @typedef {{ r: number, players: RoundRow[], pool?: { maxHp: number, dealt: number }, lp0?: number, lp1?: number, over?: number, won?: boolean }} RoundRecord
 * @typedef {{ r: 0, stage: string | null, boss: string | null, hidden: string | null, types: string[], bans: string[],
 *   players: { seat: number, name: string, bot: boolean, band: string | null, lp: number }[] }} StartRecord
 */
import { bondList } from './bondsMeta.js';

/** @param {Match} m @returns {StartRecord} */
export function startRecord(m) {
  return {
    r: 0, stage: m.stageId ?? null, boss: m.bossId ?? null, hidden: m.hiddenBossId ?? null, types: [...m.factions], bans: [...m.disabledBonds],
    players: m.order.map((ps) => ({ seat: ps.seat, name: ps.name, bot: ps.isBot, band: ps.bandId ?? null, lp: ps.lp })),
  };
}

/**
 * The rows of the players still in, read once the round's battle results are in and BEFORE anybody is eliminated: an
 * elimination clears the board, and the bonds with it. `lp` and `out` are filled in by finishRows.
 * @param {Match} m @returns {{ ps: PlayerState, row: RoundRow }[]}
 */
export function roundRows(m) {
  return m.alivePlayers().map((ps) => {
    const result = /** @type {PlayerResult | undefined} */ (m.lastResults.get(ps.playerId));
    const counted = (result?.leaked || []).filter((l) => l && l.counted !== false);
    /** @type {Record<string, number>} */
    const keys = {};
    for (const l of counted) keys[l.enemyKey] = (keys[l.enemyKey] || 0) + 1;
    const pieces = [...ps.board.values()].filter((p) => p.kind === 'chess');
    const picks = ps.pickLog.filter((p) => p.round === m.round).map(({ round: _round, ...p }) => p);
    return {
      ps,
      row: {
        seat: ps.seat, lp: ps.lp, leaks: counted.length, ...(counted.length ? { keys } : {}),
        ...(ps.botControlled && !ps.isBot ? { ai: /** @type {const} */ (1) } : {}),
        ...(!ps.connected && !ps.isBot ? { off: /** @type {const} */ (1) } : {}),
        ...(ps.surrenderedRound === m.round ? { gaveUp: /** @type {const} */ (1) } : {}),
        lv: ps.shop.level, units: pieces.length, elite: pieces.filter((p) => m.gd.isGolden(p.id)).length,
        items: pieces.reduce((n, p) => n + (p.items || []).length, 0), spent: ps.round.spent, refr: ps.round.refreshes,
        bonds: bondList(m.gd, ps.bonds).filter((b) => b.active || b.layers > 0).map((b) => [b.bondId, b.count, b.layers, b.active ? 1 : 0]),
        ...(picks.length ? { picks } : {}),
      },
    };
  });
}

/**
 * A normal round's record, once its LP is settled.
 * @param {Match} m @param {{ ps: PlayerState, row: RoundRow }[]} rows roundRows, taken before the eliminations
 * @param {{ plan: UnitePlan, survivors: Map<string, number> } | null} unite the 联防 that ran
 * @returns {RoundRecord}
 */
export function roundRecord(m, rows, unite) {
  return {
    r: m.round,
    players: rows.map(({ ps, row }) => {
      const leaker = unite?.plan.leakers.includes(ps);
      return {
        ...row, lp: Math.max(0, ps.lp), loss: m.roundLossesView?.[ps.playerId] ?? 0,
        ...(unite && leaker ? {
          sent: unite.plan.leaked.filter((l) => l.sourcePlayerId === ps.playerId).length + (unite.plan.notReentered.get(ps.playerId) || 0),
          through: unite.survivors.get(ps.playerId) || 0,
        } : {}),
        ...(unite?.plan.helpers.includes(ps) ? { help: /** @type {const} */ (1) } : {}),
        ...(ps.alive ? {} : { out: /** @type {const} */ (1) }),
      };
    }),
  };
}

/**
 * A boss round's record (bossRounds.js _finishFinal, the pool's numbers and the LP shares written).
 * @param {Match} m @param {{ hidden: boolean, victory: boolean }} o
 * @returns {RoundRecord}
 */
export function bossRecord(m, { hidden, victory }) {
  const pool = m.bossPoolsDone?.[hidden ? 'hidden' : 'final'];
  return {
    r: m.round, ...(pool ? { pool } : {}), lp0: m.bossLpBefore, lp1: Math.max(0, Math.round(m.teamLp ?? 0)), over: m.overtimeApplied ?? 0, won: victory,
    players: roundRows(m).map(({ ps, row }) => ({ ...row, dmg: Math.round(m.bossPool?.byPlayer.get(ps.playerId) || 0) })),
  };
}
