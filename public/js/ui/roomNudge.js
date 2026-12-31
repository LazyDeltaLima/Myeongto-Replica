// 대기실 호출 on the page (maintainer decisions 2026-12-01 and 2026-12-02, a remake feature — docs/rules/ui.md
// 「대기실 호출」; the server half: server/lobby.js header 「Room nudge」). Installed once by main.js:
// - presence: while the player is in a room (a seat or a spectator seat, before or during a match) the page reports
//   room.presence { hidden } when it hides or shows, at most once a second (the heavy bucket allows two: a burst of tab
//   switches sends the last value only), and always on entering or coming back to a room and after a reconnect: the
//   server may hold an older value — a reload hides the page as it goes, and the seat's record outlives the page. A
//   report the server refused (ERR.RATE) is sent again.
//   The waiting room then shows 「자리 비움」 on a seat hidden a minute (screens/room.js AwayBand).
// - the call: room.nudged { by } (the host's room.nudge) calls the player back — while settings 「방장 호출 알림」 is on —
//   by steps: the tab title blinks (ui/titleFlash.js) and the call sound plays (the hidden tab keeps its audio up for it
//   while the player sits in a waiting room: audio.keepAwake 'nudge'); with the browser's permission a system
//   notification shows (the service worker's when one is registered, resource-worker.js focuses the page on a click;
//   else the page's own Notification); back on the page a toast says who called and the notification closes.
//   room.nudged `reason` picks the alert (NUDGE_ALERTS); a reason this page does not know is dropped. `seated`: a
//   reservation seated this page while it was hidden (server/lobby.js fillReservedSeats; the reserving click asked for
//   the permission, ui/notifyPermission.js askNotifyOnReserve) — outside the setting, and it outlives a vote's new match.
//   `spectated`: the host moved the player to a spectator seat (server/lobby.js room.moveToSpectator) — outside the setting.
//   `voted`: the room's Doctors moved this page's player, the away host, to a spectator seat (room.voteHostAway) — outside the setting.
// - the permission: ui/notifyPermission.js (the settings row, the guest's 「호출 알림 받기」).

import { store } from '../store.js';
import { net as defaultNet } from '../net.js';
import { audio as defaultAudio } from '../audio.js';
import { settingsStore } from './settings.js';
import { toast } from './toasts.js';
import { flashTitle, stopTitleFlash } from './titleFlash.js';
import { notifyPermission, notifyStore } from './notifyPermission.js';
import { t } from '../../../shared/i18n.js';

/** The least gap between two room.presence reports (ms). */
export const PRESENCE_GAP_MS = 1000;
/** The notification's tag: a second call replaces the first (renotify rings it again). */
export const NUDGE_TAG = 'room-nudge';
/** The call's sound (sfx.ui key): docs/rules/ui.md 「대기실 호출」 says why this one. */
export const NUDGE_SOUND = 'matchSucceed';
/** How long a hidden tab's audio is woken for the cue (ms): a page nobody keeps awake (a spectator seated by its
 * reservation, during or after a match) resumes for the sound alone, then sleeps again. */
export const CUE_AWAKE_MS = 4000;

/**
 * The alerts by room.nudged `reason` (absent = the host's call): `setting` — settings 「방장 호출 알림」 gates it;
 * `shown` — a shown page hears it too (sound + toast); `lobby` — it belongs to the waiting room: the blink and the
 * toast owed end when a match starts. A reason added on the server gets its row here.
 * - host: the host's room.nudge.
 * - seated: the reservation seated the hidden page (each reservation is its own consent: no setting). A shown page
 *   already says 已按预约入座 (main.js), and a vote's new match may start right after the seating (no `lobby`).
 * - spectated: the host moved this Doctor to a spectator seat (room.moveToSpectator) — said always, the page's own
 *   room screen changes under it.
 * - voted: the room's Doctors moved this Doctor, the away host, to a spectator seat (room.voteHostAway) — said always,
 *   as `spectated`.
 * @typedef {{ setting: boolean, shown: boolean, lobby: boolean, title: () => string, body: (by: string) => string }} NudgeAlertDef
 * @type {Readonly<Record<string, NudgeAlertDef>>}
 */
export const NUDGE_ALERTS = Object.freeze({
  host: { setting: true, shown: true, lobby: true, title: () => t('创建者正在呼叫你'), body: (by) => t('{name} 正在等待室等你', { name: by || t('创建者') }) },
  seated: { setting: false, shown: false, lobby: false, title: () => t('已按预约入座'), body: () => t('座位空出，你已从观战席入座') },
  spectated: { setting: false, shown: true, lobby: true, title: () => t('你已被移至观战席'), body: (by) => t('{name} 将你移至观战席', { name: by || t('创建者') }) },
  voted: { setting: false, shown: true, lobby: true, title: () => t('你已被移至观战席'), body: () => t('你暂时离开期间，其他博士将你移至观战席') },
});

/**
 * Whether the page should keep its audio up in a hidden tab for a call: seated in a co-op room that waits, with the
 * setting on (a call reaches a seated Doctor before the match only).
 * @param {{ room?: { inMatch?: unknown, mode?: unknown, seats?: unknown } | null, me?: { playerId?: unknown } }} s the app store
 * @param {{ callAlert?: boolean }} settings
 */
export function awaitsCall(s, settings) {
  const room = s.room;
  if (!room || room.inMatch || room.mode === 'solo' || settings.callAlert === false) return false;
  const seats = Array.isArray(room.seats) ? room.seats : [];
  return seats.some((/** @type {unknown} */ x) => !!x && typeof x === 'object' && /** @type {{ playerId?: unknown }} */ (x).playerId === s.me?.playerId);
}

/**
 * The alert of a room.nudged message, or null (an unknown reason, or the setting off).
 * @param {{ reason?: unknown, by?: unknown }} msg @param {{ callAlert?: boolean }} settings
 * @returns {{ reason: string, title: string, body: string, shown: boolean, lobby: boolean } | null}
 */
export function nudgeAlert(msg, settings) {
  const reason = typeof msg?.reason === 'string' ? msg.reason : 'host';
  const a = Object.hasOwn(NUDGE_ALERTS, reason) ? NUDGE_ALERTS[reason] : null;
  if (!a || (a.setting && settings.callAlert === false)) return null;
  return { reason, title: a.title(), body: a.body(typeof msg.by === 'string' ? msg.by : ''), shown: a.shown, lobby: a.lobby };
}

/**
 * @typedef {{ on: (type: string, fn: (msg: { reason?: unknown, by?: unknown } | null) => void) => unknown,
 *   status: string, request: (t: string, fields?: Record<string, unknown>) => Promise<unknown> }} NudgeNet
 * @typedef {{ hidden: boolean, addEventListener: (t: string, fn: () => void) => void }} NudgeDoc
 * @typedef {{ sfx: (name: string) => unknown, keepAwake: (on: boolean, by?: string) => void }} NudgeAudio
 * @typedef {{ close?: () => void }} ShownNote
 */

/**
 * Show the system notification: the service worker's (a click there focuses the page — resource-worker.js), else the
 * page's own (Android Chrome throws on the constructor: nothing then). Resolves what can close it, or null.
 * @param {string} title @param {string} body @param {{ Notification?: unknown, navigator?: unknown }} g
 * @returns {Promise<ShownNote | null>}
 */
async function showNote(title, body, g) {
  const opts = { body, tag: NUDGE_TAG, renotify: true };
  try {
    const sw = /** @type {{ serviceWorker?: { getRegistration?: () => Promise<unknown> } } | undefined} */ (g.navigator)?.serviceWorker;
    const reg = /** @type {{ showNotification?: (t: string, o: object) => Promise<void>, getNotifications?: (o: object) => Promise<ShownNote[]> } | undefined} */ (
      sw?.getRegistration ? await sw.getRegistration() : undefined);
    if (reg?.showNotification) {
      await reg.showNotification(title, opts);
      return { close: () => { reg.getNotifications?.({ tag: NUDGE_TAG }).then((list) => list.forEach((n) => n.close?.()), () => {}); } };
    }
  } catch { /* the page's own below */ }
  try {
    const N = /** @type {new (t: string, o: object) => ShownNote & { onclick?: unknown }} */ (g.Notification);
    const n = new N(title, opts);
    n.onclick = () => { try { /** @type {{ focus?: () => void }} */ (g).focus?.(); } catch { /* ignore */ } n.close?.(); };
    return n;
  } catch { return null; }
}

/**
 * Wire it up (main.js, once).
 * @param {{ net?: NudgeNet, doc?: NudgeDoc | null, audio?: NudgeAudio, g?: { Notification?: unknown, navigator?: unknown },
 *   gapMs?: number }} [deps]
 */
export function installRoomNudge({ net = defaultNet, doc = /** @type {NudgeDoc | null} */ (globalThis.document ?? null), audio = defaultAudio,
  g = globalThis, gapMs = PRESENCE_GAP_MS } = {}) {
  // ---- presence ----
  /** @type {{ code: unknown, hidden: boolean | null }} what the server holds for this page, as far as it knows */
  let told = { code: null, hidden: null };
  let lastAt = -Infinity;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let timer = null;
  const flush = () => {
    timer = null;
    const code = store.get().room?.code;
    if (code == null || !doc) return;
    const hidden = !!doc.hidden;
    if (told.code === code && told.hidden === hidden) return;
    if (net.status !== 'online') return; // the welcome of the reconnect reports it
    lastAt = Date.now();
    const mine = told = { code, hidden };
    net.request('room.presence', { hidden }).catch((/** @type {{ code?: unknown } | null} */ err) => {
      if (told !== mine || (err?.code !== 'RATE' && err?.code !== 'TIMEOUT')) return;
      told = { code, hidden: null }; // the server did not take it: say it again
      report();
    });
  };
  const report = () => {
    if (timer) return;
    const wait = lastAt + gapMs - Date.now();
    if (wait <= 0) flush();
    else timer = setTimeout(flush, wait);
  };
  // what the server holds is not known on entering a room: a reloaded page comes back to the seat's old record
  store.subscribe((s, prev) => {
    const code = s.room?.code;
    if (code !== prev?.room?.code) {
      told = { code: null, hidden: null };
      report();
    }
  });
  net.on('welcome', () => { told = { code: null, hidden: null }; setTimeout(report, 0); }); // once the status is online

  // ---- the call ----
  /** @type {ShownNote | null} */
  let note = null;
  /** @type {string | null} the toast to show when the page shows again */
  let pendingToast = null;
  /** whether the alert on the hidden page belongs to the waiting room (NUDGE_ALERTS `lobby`) */
  let pendingLobby = false;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let cueTimer = null;
  const cueSleep = () => { if (cueTimer) clearTimeout(cueTimer); cueTimer = null; audio.keepAwake(false, 'cue'); };
  doc?.addEventListener('visibilitychange', () => {
    report();
    notifyStore.set({ perm: notifyPermission(g) }); // changed in the browser's settings meanwhile
    if (doc.hidden) return;
    stopTitleFlash('nudge');
    cueSleep();
    if (note) { note.close?.(); note = null; }
    if (pendingToast) { toast(pendingToast, 'info'); pendingToast = null; }
    pendingLobby = false;
  });
  net.on('room.nudged', (msg) => {
    const a = nudgeAlert(msg ?? {}, settingsStore.get());
    if (!a) return;
    const text = `${a.title}${t('。')}${a.body}`;
    if (!doc?.hidden) {
      if (a.shown) { audio.sfx(NUDGE_SOUND); toast(text, 'info'); }
      return;
    }
    // a hidden tab's audio is suspended unless something keeps it up (awaitsCall): woken for the cue alone
    audio.keepAwake(true, 'cue');
    if (cueTimer) clearTimeout(cueTimer);
    cueTimer = setTimeout(cueSleep, CUE_AWAKE_MS);
    audio.sfx(NUDGE_SOUND);
    flashTitle(a.title, 'nudge', /** @type {Document} */ (/** @type {unknown} */ (doc)));
    pendingToast = text;
    pendingLobby = a.lobby;
    if (notifyPermission(g) === 'granted') {
      void showNote(a.title, a.body, g).then((n) => {
        if (doc.hidden) note = n;
        else n?.close?.();
      });
    }
  });
  // the hidden tab hears the call: its audio stays up while the player sits in a waiting room (and the blink of a call
  // ends with the waiting room; the reservation's ends with the room)
  const awake = () => {
    const on = awaitsCall(store.get(), settingsStore.get());
    audio.keepAwake(on, 'nudge');
    const room = store.get().room;
    if (!room || (room.inMatch && pendingLobby)) { stopTitleFlash('nudge'); pendingToast = null; pendingLobby = false; }
  };
  store.subscribe((s, prev) => { if (s.room !== prev?.room || s.me !== prev?.me) awake(); });
  settingsStore.subscribe((s, prev) => { if (s.callAlert !== prev?.callAlert) awake(); });
  awake();
}
