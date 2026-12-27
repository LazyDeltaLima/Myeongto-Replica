// Minimal observable store for the browser client.
//
// One app-wide store holds everything the UI renders from:
//   connection  – socket status + latency (fed by net.js via main.js)
//   me          – { playerId, name, token } from `welcome`
//   session     – { entered } (the player pressed 开始 on the title screen in this tab)
//   room        – last `room.state` payload (without `t`) or null
//   match       – { public, private, field, result } from the `m.*` pushes; `battle` = the local battle runner's
//                 state (client-side combat, public/js/battle/runner.js): { battleId, fieldId, kind, authoritative,
//                 watch, done, own, members, loading, speed, paused, leaks } | null — `paused`: the solo pause holds
//                 every local clock; `leaks`: { [fieldId]: counted leaks so far } of every normal field simulated
//                 locally (the live LP of ui/hud.js liveLp, user playtest #3 item 2). Under client-side combat `field`
//                 is published by the runner (the m.field shape of the battle on screen, `local: true`).
//   ticker      – recent `m.ticker` lines, emotes – recent `m.emote` events
//   clock       – { offset, rtt } server clock correction: serverNow ≈ Date.now() + offset
//   ui          – small bits of local UI state shared between screens
//
// The store is framework-agnostic (get/set/subscribe); `useStore(selector)` binds it to Preact.
// Updates are immutable at the top level: `set` shallow-merges a patch object, `patch(key, obj)`
// shallow-merges into one nested object. Subscribers are notified synchronously.

import { useLayoutEffect, useReducer, useRef } from '../vendor/hooks.module.js';
import { PHASE } from '../../shared/constants.js';
import { t } from '../../shared/i18n.js';

/**
 * Create an observable store.
 * @template S
 * @param {S} initial initial state object
 * @returns {{ get: () => S, set: (patch: Partial<S> | ((s: S) => Partial<S>)) => void,
 *             patch: <K extends keyof S>(key: K, value: object | ((prev: S[K]) => object)) => void,
 *             subscribe: (fn: (s: S, prev: S) => void) => () => void, reset: () => void }}
 */
export function createStore(initial) {
  let state = { ...initial };
  const listeners = new Set();

  /** @param {S} prev */
  const notify = (prev) => {
    for (const fn of [...listeners]) {
      try { fn(state, prev); } catch (err) { console.error('[store] listener failed', err); }
    }
  };

  return {
    get: () => state,
    set(patch) {
      const p = typeof patch === 'function' ? patch(state) : patch;
      if (!p || typeof p !== 'object') return;
      const prev = state;
      state = { ...state, ...p };
      notify(prev);
    },
    patch(key, value) {
      const cur = state[key];
      const p = typeof value === 'function' ? value(cur) : value;
      if (!p || typeof p !== 'object') return;
      const prev = state;
      state = { ...state, [key]: { ...(cur && typeof cur === 'object' ? cur : {}), ...p } };
      notify(prev);
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    reset() {
      const prev = state;
      state = { ...initial };
      notify(prev);
    },
  };
}

/** Fresh (empty) match slice. @returns {MatchSlice} */
export const emptyMatch = () => ({ public: null, private: null, field: null, result: null, battle: null });

/** Initial app state (exported for tests and resets). */
export const initialState = Object.freeze({
  connection: { status: 'idle', ping: null, online: null /* pong n: players online */, attempt: 0, retryAt: 0, lastError: null, everOnline: false },
  me: { playerId: null, name: '', token: null },
  session: { entered: false },
  room: null,
  match: emptyMatch(),
  ticker: [],
  emotes: [],
  chat: { code: null, lines: [], seen: 0 }, // room chat (local patch, ui/chat.js)
  clock: { offset: 0, rtt: null, synced: false },
  ui: { pendingJoin: null, inviteSpectate: null /* { code, reason, room }: ui/inviteSpectate.js */, restoring: false, seatElsewhere: false /* another window holds this page's seat: ui/resumeMatch.js */, buildStale: false, restartAt: null /* ui/restartNotice.js */, blocked: null /* { until: ms | null }: ui/blockedNotice.js */, genMove: null /* ui/generation.js */, updated: null /* { from, room }: the page reloaded onto a new version, ui/updateNotice.js */, queue: null /* ui/matchQueue.js */, queueCounts: null /* lobby.queueCounts, ui/matchQueue.js */, queueCounts8: null /* its counts8: the 8-player queues */, queueQuick: null /* its quick: the 快速匹配 queue */,
    queueCountsBy: null /* its `seasons`: { [season]: { counts, counts8 } } of the other offered seasons */,
    queueRooms: null /* its `rooms`: { [season]: n } public rooms in their lobby (the hub's 公开房间 N) */,
    seasons: null /* the offered 卫戍协议 seasons (first pong; null = not known yet), ui/season.js */, season: null /* the picked one */,
    features: null /* the hidden season switches the server runs (first pong `features`; [] = none, null = not known yet), ui/season.js */,
    pendingSeason: null /* the invitation link's season (&season=) */,
    serverLost: null /* { text }: the official server-lost dialog over a match the server ended (main.js) */ },
});

/**
 * The app state: initialState with its empty slots typed by what the page puts there — the server's records (room.state,
 * the m.* pushes) and the small UI bits are read field by field (`Bag`) — and what the page sets on it later (ui/chat.js:
 * the chat's block list and notice mark, the room's chat factions — room.factions).
 * @typedef {{ [key: string]: any }} Bag any: the server's records and the UI bits, read field by field all over the page (a typed record per message is types/ work)
 * @typedef {{ id: number, text: string, at: number, type: string | null, playerId: string | null, round: number | null,
 *   priority: number }} TickerLine a `m.ticker` line (main.js)
 * @typedef {{ seq: number, playerId: string, id: string, set: string, at: number }} EmoteEvent a `m.emote` event (main.js)
 * @typedef {{ public: Bag | null, private: Bag | null, field: Bag | null, result: Bag | null, battle: Bag | null }} MatchSlice
 * @typedef {{
 *   connection: { status: string, ping: number | null, online: number | null, attempt: number, retryAt: number,
 *     lastError: { code: string, text: string } | null, everOnline: boolean },
 *   me: { playerId: string | null, name: string, token: string | null },
 *   session: { entered: boolean },
 *   room: Bag | null, match: MatchSlice, ticker: TickerLine[], emotes: EmoteEvent[],
 *   chat: { code: string | null, lines: Bag[], seen: number, blocked?: string[], noticeAfter?: number },
 *   clock: { offset: number, rtt: number | null, synced: boolean },
 *   ui: Bag, chatFactions?: Record<string, string> }} AppState
 */

/** The app-wide store singleton. */
export const store = createStore(/** @type {AppState} */ (initialState));

/** What goes with a match: its state, and the broadcast lines and emotes said in it. */
const noMatch = () => ({ match: emptyMatch(), ticker: [], emotes: [] });

/**
 * Drop the match on screen and stay in the room (its result closed, the match ended or replaced). This and leaveRoom
 * are the only ways a match is emptied; whatever else ends with a match follows the store (the battle runner, the 暂离
 * flag, the battle's sounds — audio.js installAudio).
 */
export function leaveMatch() { store.set(noMatch()); }

/** Drop the room and its match: the page is back in the lobby. */
export function leaveRoom() { store.set({ room: null, ...noMatch() }); }

/**
 * Which screen the router shows for a given app state:
 * not entered → title; m.public.phase ≠ LOBBY or room.inMatch → game; in a room → room; else lobby.
 * @param {Partial<AppState> | null | undefined} s store state
 * @returns {'title'|'lobby'|'room'|'game'}
 */
export function selectRoute(s) {
  if (!s?.session?.entered) return 'title';
  const phase = s.match?.public?.phase;
  if (phase && phase !== PHASE.LOBBY) return 'game';
  if (s.room?.inMatch) return 'game'; // match starting: m.public is on its way
  if (s.room) return 'room';
  return 'lobby';
}

/**
 * The player's place in the room's seat reservations (room.state `spectators[].reserved`, server/lobby.js header), or 0.
 * @param {Bag | null | undefined} room room.state payload
 * @param {string|null|undefined} playerId
 * @returns {number}
 */
export function reservedRank(room, playerId) {
  if (playerId == null || !Array.isArray(room?.spectators)) return 0;
  return room.spectators.find((/** @type {{ playerId?: string, reserved?: number } | null} */ s) => s && s.playerId === playerId)?.reserved || 0;
}

/**
 * Whether the player holds one of the room's spectator seats (room.state `spectators`; community report #26, a remake
 * feature): it is no player of the room or its match, watches like an eliminated player and may not act.
 * @param {Bag | null | undefined} room room.state payload
 * @param {string|null|undefined} playerId
 * @returns {boolean}
 */
export function isSpectating(room, playerId) {
  return playerId != null && Array.isArray(room?.spectators) && room.spectators.some((/** @type {{ playerId?: string } | null} */ s) => s && s.playerId === playerId);
}

/**
 * The notice after a `welcome` that starts a brand-new server session (the server restarted, or this session expired
 * on it: a new playerId) while a room or a match was on screen — everything shown is gone. Null when nothing is lost
 * (the first welcome, a resumed session, only the title / lobby on screen).
 * @param {Partial<AppState> | null | undefined} prev store state before the welcome
 * @param {string|null|undefined} playerId the welcome's playerId
 * @returns {string|null}
 */
export function sessionResetNotice(prev, playerId) {
  const prevId = prev?.me?.playerId;
  if (prevId == null || prevId === playerId) return null;
  if (prev?.match?.public || prev?.room?.inMatch) return t('服务器会话已重置，上一局模拟已结束');
  if (prev?.room) return t('服务器会话已重置，已返回大厅');
  return null;
}

/**
 * Current server time in ms since epoch, corrected by the measured clock offset.
 * @returns {number}
 */
export function serverNow() {
  const off = store.get().clock?.offset;
  return Date.now() + (Number.isFinite(off) ? off : 0);
}

/**
 * Shallow equality for plain objects / arrays (use as `useStore(sel, shallowEqual)`).
 * @template T
 * @param {T} x
 * @param {T} y
 * @returns {boolean}
 */
export function shallowEqual(x, y) {
  if (Object.is(x, y)) return true;
  if (!x || !y || typeof x !== 'object' || typeof y !== 'object') return false;
  const a = /** @type {Record<string, unknown>} */ (x), b = /** @type {Record<string, unknown>} */ (y);
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (!Object.prototype.hasOwnProperty.call(b, k) || !Object.is(a[k], b[k])) return false;
  return true;
}

// ---- tiny persisted preferences (localStorage, failure-tolerant) --------------------------------

/**
 * A stored preference read with a literal fallback: its whole primitive type (loadPref).
 * @template T
 * @typedef {T extends boolean ? boolean : T extends string ? string : T extends number ? number : T} PrefOf
 */

/**
 * Read a JSON preference from localStorage. The stored value is whatever was saved, so a literal fallback (`true`,
 * `'list'`) types the result as its whole primitive type.
 * @template T
 * @param {string} key
 * @param {T} fallback
 * @returns {PrefOf<T>}
 */
export function loadPref(key, fallback) {
  try {
    const raw = globalThis.localStorage?.getItem(`sp.pref.${key}`);
    return raw == null ? /** @type {PrefOf<T>} */ (fallback) : JSON.parse(raw);
  } catch {
    return /** @type {PrefOf<T>} */ (fallback);
  }
}

/**
 * Write a JSON preference to localStorage (silently ignores quota/privacy errors).
 * @param {string} key
 * @param {unknown} value
 */
export function savePref(key, value) {
  try { globalThis.localStorage?.setItem(`sp.pref.${key}`, JSON.stringify(value)); } catch { /* ignore */ }
}

const identity = (/** @type {any} */ s) => s; // any: the default selector hands back the whole state as the hook's T

/**
 * Preact hook: subscribe to a slice of a store. Re-renders only when the selected value changes
 * (by `isEqual`, default `Object.is`).
 * @template S, T
 * @param {(s: S) => T} [selector]
 * @param {(a: T, b: T) => boolean} [isEqual]
 * @param {{ get: () => any } & ReturnType<typeof createStore>} [target] any: a store of any state (the selector's S; JSDoc cannot tie a default parameter to S) store to read (defaults to the app store; its state is
 *   the selector's `S`)
 * @returns {T}
 */
export function useStore(selector = identity, isEqual = Object.is, target = store) {
  const [, force] = useReducer(/** @type {(c: number, a: void) => number} */ ((c) => c + 1), 0);
  const selRef = useRef(selector);
  const eqRef = useRef(isEqual);
  selRef.current = selector;
  eqRef.current = isEqual;

  let value;
  try { value = selector(target.get()); } catch (err) { console.error('[store] selector failed', err); value = undefined; }
  const valRef = useRef(value);
  valRef.current = value;

  useLayoutEffect(() => {
    const check = (/** @type {unknown} */ s) => {
      let next;
      try { next = selRef.current(/** @type {S} */ (s)); } catch { return; }
      if (!eqRef.current(next, /** @type {T} */ (valRef.current))) force();
    };
    const unsub = target.subscribe(check);
    check(target.get()); // catch updates between render and subscription
    return unsub;
  }, [target]);

  return /** @type {T} */ (value);
}
