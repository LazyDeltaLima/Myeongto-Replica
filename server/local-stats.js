// Local patch, server side: one `[stats]` log line per finished match, so the deployed server's play statistics can be
// read from the container log (docker logs or a log collector) without a database or a volume. Called from
// server/local-patch.js onMatchEnd (one line). The line is compact JSON after the `[stats] ` prefix:
//
//   { v, app, room, match, season, mode, size, preset, grade?, ascension?, difficulty, modeId, stageId, bossId, hiddenBossId, victory, rounds, hiddenReached,
//     hiddenCleared, reason, teamLp, bossPools, durationS, errors,
//     players: [{ seat, name, bot, left, alive, victory, rounds, elimRound, lp, band, title, trophies,
//                 lineup: [[id, tier, golden, [itemIds]]], bonds: [[bondId, layers, active]], stats: {…} }] }
//
// `title` is the settlement title's id (data/config.json titles; v2 — v1 logged the whole Chinese title object). v3 adds
// app, season, size, preset, grade (the 规程等级 of a 规程 solo match), ascension (the 临界 step, only in such a match) and bossPools ({ final, hidden }: maxHp, dealt).
// Nicknames are already in the [lobby] lines; playerIds (random per session) and the seed are left out. Nothing is
// kept in memory or on disk here.
//
// The balance log (feat, maintainer decision 2026-12-23): `[stats-round] {JSON}` lines, written as the match goes, so a match
// that a restart vote or a deploy cuts keeps its rounds. Only 终极模拟 matches, of every season — 盟约 with its 临界 ladder, whose
// base line its ordinary matches are, and 规程 with its solo grades 15–20 —, never a custom rule set or a console match
// (logsRounds).
//   the first round's start   { v, room, match, app, season, mode, size, difficulty, preset, grade?, ascension?, open?, …startRecord }
//   every settled round       { v, room, match, …roundRecord }              (server/match/roundLog.js describes both)
//   the end                   { v, room, match, end: { reason, round, victory, hiddenReached, hiddenCleared, target?, durationS? } }
// `open` = the host's highest unlocked step. A human seat of the first line carries `id`, a keyed hash of its browser id
// (local-moderation.js statsId): the same browser over many matches, never the id itself. Room codes are used again: a
// round belongs to the last start line of its room and match number, and a start without an end was cut by a restart.

import { APP_VERSION } from '../shared/constants.js';
/** @typedef {import('./lobby.js').Lobby} Lobby */
/** @typedef {import('./lobby.js').Room} Room */
/** @typedef {import('./match/roundLog.js').StartRecord} StartRecord */
/** @typedef {import('./match/roundLog.js').RoundRecord} RoundRecord */

export const STATS_VERSION = 3;
export const ROUND_STATS_VERSION = 1;

/** What was set up in the room. @param {Room} room @param {number | null} ascension */
const setupOf = (room, ascension) => ({
  season: room.season, mode: room.mode, size: room.size, preset: room.ruleset?.preset ?? null,
  ...(room.grade != null ? { grade: room.grade } : {}), ...(ascension !== null ? { ascension } : {}),
});

/**
 * The `[stats]` record for a match summary (Match.finish → room.lastSummary), or null when there is none.
 * @param {import('./lobby.js').Room} room @param {Record<string, any> | null | undefined} summary
 */
export function matchStats(room, summary) {
  if (!summary || typeof summary !== 'object') return null;
  const players = Array.isArray(summary.players) ? summary.players : [];
  return {
    v: STATS_VERSION,
    app: APP_VERSION,
    room: room.code,
    match: room.matchCount,
    ...setupOf(room, summary.ascension ?? null),
    difficulty: summary.difficulty ?? room.difficulty,
    modeId: summary.modeId ?? null,
    stageId: summary.stageId ?? null,
    bossId: summary.bossId ?? null,
    hiddenBossId: summary.hiddenBossId ?? null,
    victory: !!summary.victory,
    rounds: summary.roundsPassed ?? null,
    hiddenReached: !!summary.hiddenReached,
    hiddenCleared: !!summary.hiddenCleared,
    reason: summary.reason ?? null,
    teamLp: summary.teamLp ?? null,
    bossPools: summary.bossPools ?? null,
    durationS: Number.isFinite(summary.durationMs) ? Math.round(summary.durationMs / 1000) : null,
    errors: summary.errors ?? 0,
    players: players.map((p) => ({
      seat: p.seat,
      name: p.name,
      bot: !!p.isBot,
      left: !!p.left,
      alive: !!p.alive,
      victory: !!p.victory,
      rounds: p.roundsPassed ?? null,
      elimRound: p.eliminatedRound ?? null,
      lp: p.lp ?? null,
      band: p.bandId ?? null,
      title: p.title?.id ?? null, // the title id only (comment_N): its name / text are upstream's Chinese data
      trophies: p.trophies ?? 0,
      lineup: (p.lineup || []).map((/** @type {{ id: string, tier?: number, golden?: boolean, items?: string[] }} */ u) => [u.id, u.tier ?? null, !!u.golden, u.items || []]),
      bonds: (p.bonds || []).map((/** @type {{ bondId: string, layers?: number, active?: boolean }} */ b) => [b.bondId, b.layers ?? 0, !!b.active]),
      stats: p.stats || {},
    })),
  };
}

/**
 * Logs the finished match of `room` (its room.lastSummary) as one `[stats]` line; never throws.
 * @param {import('./lobby.js').Lobby} lobby @param {import('./lobby.js').Room} room
 */
export function logMatchStats(lobby, room) {
  try {
    const rec = matchStats(room, room.lastSummary);
    if (rec) lobby.log.info(`[stats] ${JSON.stringify(rec)}`);
  } catch (/** @type {any} */ e) {
    try { lobby.log.warn(`[stats] ${room?.code} not logged: ${e?.message || e}`); } catch { /* ignore */ }
  }
}

/** Whether the balance log covers the match a room starts. @param {Room} room */
export function logsRounds(room) {
  return room.difficulty === 'ABYSS' && room.console !== true && room.ruleset.preset !== 'custom';
}

/** The rooms whose match wrote its start line, so only those write an end line. @type {WeakMap<Room, number>} */
const started = new WeakMap();

/** @param {Lobby} lobby @param {Room} room @param {object} rec */
function roundLine(lobby, room, rec) {
  lobby.log.info(`[stats-round] ${JSON.stringify({ v: ROUND_STATS_VERSION, room: room.code, match: room.matchCount, ...rec })}`);
}

/**
 * One record of a running match (Match opts.onRound).
 * @param {Lobby} lobby @param {Room} room @param {StartRecord | RoundRecord} rec
 * @param {(playerId: string) => string | null} idOf the seat's value in the log
 */
export function logRoundStats(lobby, room, rec, idOf) {
  if (!('stage' in rec)) { roundLine(lobby, room, rec); return; }
  started.set(room, room.matchCount);
  const seatId = (/** @type {number} */ seat) => { const s = room.seats.find((x) => x?.seat === seat); return s && !s.isBot ? idOf(s.playerId) : null; };
  roundLine(lobby, room, {
    app: APP_VERSION, difficulty: room.difficulty, ...setupOf(room, room.ascension), ...(room.ascension !== null && room.ascensionOpen !== null ? { open: room.ascensionOpen } : {}),
    ...rec, players: rec.players.map((p) => ({ ...p, ...(p.bot ? {} : { id: seatId(p.seat) }) })),
  });
}

/**
 * How a match with round lines ended (Lobby.onMatchEnd's summary, a restart vote's too); never throws.
 * @param {Lobby} lobby @param {Room} room @param {Record<string, unknown> | null | undefined} summary
 */
export function logRoundEnd(lobby, room, summary) {
  if (started.get(room) !== room.matchCount) return;
  started.delete(room);
  const s = summary || {};
  try {
    roundLine(lobby, room, { end: {
      reason: s.reason ?? null, round: s.round ?? null, victory: !!s.victory, hiddenReached: !!s.hiddenReached, hiddenCleared: !!s.hiddenCleared,
      ...(s.target ? { target: s.target } : {}), ...(typeof s.durationMs === 'number' ? { durationS: Math.round(s.durationMs / 1000) } : {}),
    } });
  } catch { /* a statistics line never stops the room */ }
}
