// Local patch, server side: the room chat, chat factions, the SP_MAX_BOTS caps and the co-op leader HP, kept out of
// the upstream files so that merging upstream releases stays conflict-free. lobby.js only calls the hooks below, one
// line each (the leader HP needs none — see below):
//
//   onMessage(lobby, session, msg)   first line of Lobby.onMessage: answers room.chat / room.chatFaction, null otherwise
//   onJoin(lobby, room, session)     a member joined, resumed or took a spectator seat: the recent lines + the factions
//   onMatchEnd(lobby, room, summary) the match ended: one [stats] log line (local-stats.js), factions are cleared (they last one match)
//   logsRounds(room), onMatchRound(lobby, room, rec)  Match opts.onRound: the [stats-round] lines of the matches the balance log
//                                    covers (local-stats.js)
//   chatFactionOf(room, playerId)    Match opts.factionOf: the player's faction for m.result (the result screen's player colors)
//   botCap(room, lobby, session)     Lobby.addBot: the refusal when SP_MAX_BOTS / _TOTAL / _PER_ADDR is reached, else null
//   maxBotsSetting()                 room.state `maxBots` (null when unset)
//   largeBots()                      Lobby.addBot / start, room.state `largeBots`: AI teammates in an 8-player room, local debug mode only
//   welcomeInfo(lobby)               Lobby.welcomeInfo: `feedback: true` while the feedback inbox is on (local-feedback.js)
//   identify(lobby, session, info)   Lobby.identify (net.js, every hello): the browser id, its [id] log line, `welcome.bid`
//                                    (local-moderation.js)
//   roomEntry(lobby, room, session, event)  a human entered a co-op room (created, joined, spectating, reserved, matched):
//                                    its [room] log line with the browser id and the network key (local-moderation.js);
//                                    a solo room has no chat and nobody else, so it logs none (maintainer decision 2026-11-18)
//   fb.send                         (via onMessage) the settlement screen's feedback, kept in SP_FEEDBACK_DIR (local-feedback.js)
//   debugPageHidden, proxiedRequest  re-exported from http/guards.js (the HTTP layer imports them there)
//   room.setConsole                  (via onMessage) 콘솔 모드 of a solo room, before its match: room.state `console`
//   onMatchCreate(room, match)       Lobby.startMatch, before match.start(): a console room's match is a console match
//   con.*                            (via onMessage) the in-game console — server/local-console.js (console matches, and
//                                    every match in local debug mode)
//
// 선발 오퍼레이터: since 0.2.0 upstream's 自选 framework (shared/diy.js, server/match/player/diy.js) with our
// operators as its only candidates (tools/build-data.mjs local patch); nothing of it is wrapped here.
//
// Room chat (co-op rooms only): one line from a human of the room — a player, or a spectator (`spectator: true`) — in the
// lobby or during the match, broadcast to every connected member (Lobby.broadcastRoom) and kept in the room's short
// history (CHAT_HISTORY lines, sent to whoever joins or resyncs). Nothing outlives the room. Every line is logged ([chat],
// local-moderation.js). A line of a chat-banned browser (local-moderation.js chatMute) is shadowed: its sender gets it as
// usual — now and in the history it resyncs, from any session of the same browser — and nobody else ever does (maintainer decision 2026-11-18: the ban covers
// chat only and does not tell the banned player).
// Chat faction: a seated player's nation tag (shared/local.js CHAT_FACTIONS) on their lines and avatar, announced as a
// `kind: 'faction'` line and sent as room.factions; shares the chat cooldown; spectators have none.
//
// Co-op leader HP: since 0.2.0 upstream's own rule (gamedata.js bossPoolShareOf, PR #209 — the same bloodPoint × alive
// players this file used to wrap in; removed here so it is not applied twice).

import { logMatchStats, logRoundEnd, logRoundStats, logsRounds } from './local-stats.js';
import { FeedbackInbox } from './local-feedback.js';
import { Moderation } from './local-moderation.js';
import { ERR, MAX_SEATS } from '../shared/constants.js';
import { CHAT_MAX_LEN, CHAT_COOLDOWN_MS, CHAT_HISTORY, seasonChatFaction } from '../shared/local.js';
import { sendSession } from './net.js';
import { OK, fail } from './reply.js';
import { cleanLine } from './text.js';
import { consoleMessage, debugMode, isConsoleMessage } from './local-console.js';

export { debugFunds, debugMode, DEBUG_PIN_DEFAULT } from './local-console.js';

/**
 * @typedef {import('./lobby.js').Lobby} Lobby
 * @typedef {import('./lobby.js').Room} Room
 * @typedef {import('./net.js').Session} Session
 * @typedef {import('./match/Match.js').Match} Match
 */

/** SP_MAX_BOTS: AI teammates a room may hold, or null when only the seats limit them (unset). */
export function maxBotsSetting(env = process.env) {
  const n = Number.parseInt(env.SP_MAX_BOTS ?? '', 10);
  return n >= 0 ? n : null;
}

/**
 * AI teammates in an 8-player room (local debug mode only, for testing the mode without eight browsers): the room takes
 * them like a 4-seat co-op room and starts with LARGE_MIN_PLAYERS seats or more taken, humans and AI together. A deployed
 * server keeps the rule of server/lobby.js (that many Doctors, no AI seat).
 */
export function largeBots(env = process.env) {
  return debugMode(env);
}

/**
 * SP_MAX_BOTS_TOTAL / SP_MAX_BOTS_PER_ADDR: the server's AI-teammate budget (the bots run on one Node thread), or null
 * when unset. Only bots of rooms with a connected seated human count (`liveBots`): a room whose humans all dropped
 * parks at its next untimed prep or is abandoned when the 10-minute reconnect window ends, so it does not hold the
 * budget; a returning human may push the count past the cap by that room's bots, never more.
 * @param {string} name
 */
export function botBudgetSetting(name, env = process.env) {
  const n = Number.parseInt(env[name] ?? '', 10);
  return n >= 0 ? n : null;
}

/** AI teammates of a room that cost CPU now: its bots while one of its seated humans is connected, else 0. @param {Room} room */
export function liveBots(room) {
  let bots = 0, online = false;
  for (const s of room.seats) {
    if (!s || s.left) continue;
    if (s.isBot) bots++;
    else if (s.connected) online = true;
  }
  return online ? bots : 0;
}

/**
 * Lobby.addBot: the refusal once the room holds SP_MAX_BOTS AI teammates (0 = none at all), or the server
 * (SP_MAX_BOTS_TOTAL) or the host's network (SP_MAX_BOTS_PER_ADDR, rooms it created; local peers exempt, net.js
 * clientAddress) has its live bots; else null.
 * @param {Room} room @param {Lobby | null} [lobby] @param {Session | null} [session]
 */
export function botCap(room, lobby = null, session = null) {
  const maxBots = maxBotsSetting();
  if (maxBots != null && room.seats.filter((s) => s && s.isBot).length >= maxBots) {
    return fail(ERR.ROOM_FULL, maxBots === 0 ? 'AI teammates are disabled on this server' : `at most ${maxBots} AI teammate(s) per room`);
  }
  if (!lobby) return null;
  const total = botBudgetSetting('SP_MAX_BOTS_TOTAL');
  const key = session?.limitKey || null;
  const perAddr = key ? botBudgetSetting('SP_MAX_BOTS_PER_ADDR') : null;
  if (total == null && perAddr == null) return null;
  let all = 0, mine = 0;
  for (const r of lobby.rooms.values()) {
    const n = liveBots(r);
    all += n;
    if (key && r.ownerKey === key) mine += n;
  }
  if (total != null && all >= total) {
    lobby.limitWarn?.(`AI teammate budget (${total}) reached`);
    return fail(ERR.BOT_LIMIT, `at most ${total} AI teammates on this server`);
  }
  if (perAddr != null && mine >= perAddr) {
    lobby.limitWarn?.(`AI teammate limit (${perAddr}) reached for ${/** @type {Session} */ (session).addr}`);
    return fail(ERR.BOT_LIMIT, `at most ${perAddr} AI teammates from your network`);
  }
  return null;
}

/**
 * @typedef {{ seq: number, playerId: string, name: string, faction: string | null, text: string, at: number,
 *   spectator?: boolean, kind?: string }} ChatLine
 * @typedef {{ log: ChatLine[], seq: number, factions: Map<string, string>, shadow: Map<number, string|null> }} RoomChat
 */
/**
 * @type {WeakMap<object, RoomChat>} per
 * room; `shadow`: seq → sender's browser id of the shadowed lines (header 「Room chat」), seen by their sender only
 */
const rooms = new WeakMap();
/** @param {Room} room */
function chatOf(room) {
  let c = rooms.get(room);
  if (!c) rooms.set(room, (c = { log: [], seq: 0, factions: new Map(), shadow: new Map() }));
  return c;
}
const factionsMsg = (/** @type {RoomChat} */ c) => ({ t: 'room.factions', factions: Object.fromEntries(c.factions) });

/**
 * First line of Lobby.onMessage: this patch's messages; null for everything else.
 * @param {Lobby} lobby @param {Session} session
 * @param {{ t: string, text?: unknown, faction?: unknown, on?: unknown, [key: string]: unknown }} msg
 */
export function onMessage(lobby, session, msg) {
  if (msg.t === 'room.chat') return chat(lobby, session, msg);
  if (msg.t === 'room.chatFaction') return pickFaction(lobby, session, msg);
  if (msg.t === 'room.setConsole') return setConsole(lobby, session, msg);
  if (isConsoleMessage(msg.t)) return consoleMessage(lobby, session, msg); // console matches, local debug mode
  if (msg.t === 'fb.send') return feedbackOf(lobby).submit(session, msg, liveConsoleFeedback(lobby, session));
  return null;
}

/**
 * 콘솔 모드 (room.setConsole { on }): a solo room's own player turns the console on or off before the match; kept across
 * the room's matches, sent as room.state `console` (server/lobby.js toState). The match it starts is a console match
 * (onMatchCreate). Co-op rooms never have it (maintainer decision 2026-11-15).
 * @param {Lobby} lobby @param {Session} session @param {{ on?: unknown }} msg
 */
function setConsole(lobby, session, { on }) {
  const room = lobby.roomOf(session);
  if (!room) return fail(ERR.NOT_IN_ROOM);
  if (room.mode !== 'solo') return fail(ERR.BAD_TARGET, 'solo rooms only');
  const seat = room.seatOf(session.playerId);
  if (!seat || seat.isBot) return fail(ERR.NOT_IN_ROOM);
  if (room.match) return fail(ERR.ROOM_STARTED);
  lobby.dropReplay?.(room, session.playerId);
  if (!!room.console !== !!on) {
    room.console = !!on;
    lobby.broadcastState(room);
  }
  return OK;
}

/**
 * Lobby.startMatch, before match.start(): the match of a console room is a console match (server/local-console.js).
 * @param {Room | null | undefined} room @param {Match | null | undefined} match
 */
export function onMatchCreate(room, match) {
  if (room && match && room.mode === 'solo' && room.console === true) match.console = true;
}

/**
 * A feedback report sent during a console match (the console's 「✎ 제보」): the match is still running, so local-feedback.js
 * gets it as the sender's live match — with the console log — instead of a finished one. Null otherwise.
 * @param {Lobby} lobby @param {Session} session
 */
function liveConsoleFeedback(lobby, session) {
  const room = lobby.roomOf?.(session);
  const m = room?.match;
  if (!m || m.console !== true || m.ended) return null;
  const seat = room.seatOf?.(session.playerId);
  if (!seat || seat.isBot) return null;
  return { key: `${room.code}#${room.matchCount}`, console: Array.isArray(m.consoleLog) ? m.consoleLog : [] };
}

/** The lobby's feedback inbox (SP_FEEDBACK_DIR; off when unset) — made on first use, or the one a test put there. @param {Lobby} lobby */
export function feedbackOf(lobby) {
  if (!lobby.feedback) lobby.feedback = FeedbackInbox.fromEnv(process.env, lobby.log);
  return lobby.feedback;
}

/** The lobby's chat moderation (SP_MODERATION_DIR) — made on first use, or the one a test put there. @param {Lobby} lobby */
export function moderationOf(lobby) {
  if (!lobby.moderation) lobby.moderation = Moderation.fromEnv(process.env, lobby.log);
  return lobby.moderation;
}

/**
 * Lobby.identify (net.js, every hello): the browser id to send back in `welcome.bid` (local-moderation.js).
 * @param {Lobby} lobby @param {Session} session @param {Parameters<Moderation['identify']>[1]} info
 */
export function identify(lobby, session, info) {
  return moderationOf(lobby).identify(session, info);
}

/**
 * A human entered a co-op room: one [room] line (local-moderation.js logRoom); none for a solo room.
 * @param {Lobby} lobby @param {Room} room @param {Session} session @param {string} event
 */
export function roomEntry(lobby, room, session, event) {
  if (room.mode === 'solo') return;
  moderationOf(lobby).logRoom(room, session, event);
}

/** Extra welcome fields of this patch (Lobby.welcomeInfo). @param {Lobby} lobby */
export function welcomeInfo(lobby) {
  return feedbackOf(lobby).welcomeInfo();
}

/** @param {Lobby} lobby @param {Session} session @param {{ text?: unknown }} msg */
function chat(lobby, session, { text }) {
  const room = lobby.roomOf(session);
  if (!room) return fail(ERR.NOT_IN_ROOM);
  if (room.mode === 'solo') return fail(ERR.BAD_MSG, 'co-op rooms only');
  const spectator = room.spectatorOf?.(session.playerId) || null;
  const seat = room.seatOf(session.playerId) || spectator;
  if (!seat || seat.isBot) return fail(ERR.NOT_IN_ROOM);
  const line = cleanLine(text, CHAT_MAX_LEN);
  if (!line) return fail(ERR.BAD_MSG, 'empty message');
  const now = lobby.now();
  if (now - (session.lastChatAt ?? -Infinity) < CHAT_COOLDOWN_MS) return fail(ERR.RATE);
  session.lastChatAt = now;
  const mod = moderationOf(lobby);
  const mute = mod.chatMute(session);
  mod.logChat(room, session, { text: line, spectator: !!spectator, mute });
  push(lobby, room, seat, spectator ? { text: line, at: now, spectator: true } : { text: line, at: now }, mute ? session : null);
  return OK;
}

/** @param {Lobby} lobby @param {Session} session @param {{ faction?: unknown }} msg */
function pickFaction(lobby, session, { faction }) {
  const room = lobby.roomOf(session);
  if (!room) return fail(ERR.NOT_IN_ROOM);
  if (room.spectatorOf?.(session.playerId)) return fail(ERR.SPECTATOR);
  if (room.mode === 'solo') return fail(ERR.BAD_MSG, 'co-op rooms only');
  const seat = room.seatOf(session.playerId);
  if (!seat || seat.isBot) return fail(ERR.NOT_IN_ROOM);
  if (!seasonChatFaction(faction, room.season)) return fail(ERR.BAD_MSG, 'not a chat faction of this season'); // shared/local.js chatFactionsOf
  const c = chatOf(room);
  if (c.factions.get(seat.playerId) === faction) return OK;
  const now = lobby.now();
  if (now - (session.lastChatAt ?? -Infinity) < CHAT_COOLDOWN_MS) return fail(ERR.RATE);
  session.lastChatAt = now;
  c.factions.set(seat.playerId, /** @type {string} */ (faction));
  push(lobby, room, seat, { kind: 'faction', text: '', at: now });
  lobby.broadcastRoom(room, factionsMsg(c));
  return OK;
}

/**
 * Append one line (stamped with the sender's current faction) to the room's history and broadcast it — or, a shadowed
 * line (`only` = its sender's session, header 「Room chat」), send it to its sender alone.
 * @param {Lobby} lobby @param {Room} room @param {{ playerId: string, name: string }} seat
 * @param {{ text: string, at: number, spectator?: boolean, kind?: string }} line @param {Session | null} [only]
 */
function push(lobby, room, seat, line, only = null) {
  const c = chatOf(room);
  const msg = { seq: ++c.seq, playerId: seat.playerId, name: seat.name, faction: c.factions.get(seat.playerId) ?? null, ...line };
  c.log.push(msg);
  if (only) c.shadow.set(msg.seq, only.browserId || null);
  if (c.log.length > CHAT_HISTORY) for (const old of c.log.splice(0, c.log.length - CHAT_HISTORY)) c.shadow.delete(old.seq);
  if (only) sendSession(only, { t: 'room.chat', ...msg });
  else lobby.broadcastRoom(room, { t: 'room.chat', ...msg });
}

/**
 * A member joined, resumed or took a spectator seat: the room's recent lines and the factions (nothing when empty).
 * @param {Lobby} lobby @param {Room} room @param {Session} session
 */
export function onJoin(lobby, room, session) {
  const c = rooms.get(room);
  if (!c) return;
  const mine = (/** @type {ChatLine} */ l) => l.playerId === session.playerId || (!!session.browserId && c.shadow.get(l.seq) === session.browserId);
  const lines = c.shadow.size ? c.log.filter((l) => !c.shadow.has(l.seq) || mine(l)) : c.log;
  if (lines.length) sendSession(session, { t: 'room.chatlog', lines });
  if (c.factions.size) sendSession(session, factionsMsg(c));
}

/**
 * The chat faction a room's player picked, or null (Match opts.factionOf: m.result players[].faction, read before the clear below).
 * @param {Room | null | undefined} room @param {string} playerId
 */
export function chatFactionOf(room, playerId) {
  const c = room ? rooms.get(room) : null;
  return (c && c.factions.get(playerId)) ?? null;
}

export { logsRounds };

/** Match opts.onRound: one [stats-round] line. @param {Lobby} lobby @param {Room} room @param {Parameters<typeof logRoundStats>[2]} rec */
export function onMatchRound(lobby, room, rec) {
  logRoundStats(lobby, room, rec, (playerId) => moderationOf(lobby).statsId(lobby.registry.byId(playerId)?.browserId));
}

/** The match ended: the factions last one match. @param {Lobby} lobby @param {Room} room @param {Record<string, unknown> | null} [summary] */
export function onMatchEnd(lobby, room, summary = null) {
  logRoundEnd(lobby, room, summary);
  if (!room.lastSummary?.console) logMatchStats(lobby, room); // one [stats] log line per finished match (server/local-stats.js); a console match keeps no record
  feedbackOf(lobby).noteMatchEnd(room); // its players may send feedback from the settlement screen
  const c = rooms.get(room);
  if (!c || !c.factions.size) return;
  c.factions.clear();
  lobby.broadcastRoom(room, factionsMsg(c));
}

// ---- request guards of the HTTP layer (server/http/guards.js) ----------------------------------------------------

export { debugPageHidden, proxiedRequest } from './http/guards.js';
