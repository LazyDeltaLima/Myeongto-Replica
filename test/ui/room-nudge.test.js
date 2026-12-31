// 대기실 호출 on the page (docs/rules/ui.md 「대기실 호출」; the server half: test/lobby-nudge.test.js): the presence
// reports (one a second at most, the last value of a burst, again on a new room and after a reconnect), the call's
// steps on a hidden tab (title blink, sound, system notification with the permission, the toast on return), the
// setting, an unknown reason, and the shared title blink of the queue and the call.

import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installRoomNudge, nudgeAlert, awaitsCall, NUDGE_SOUND, NUDGE_TAG, CUE_AWAKE_MS } from '../../public/js/ui/roomNudge.js';
import { notifyPermission, askNotifyPermission, askNotifyOnReserve, notifyStore } from '../../public/js/ui/notifyPermission.js';
import { flashTitle, stopTitleFlash, titleFlashing } from '../../public/js/ui/titleFlash.js';
import { store } from '../../public/js/store.js';
import { settingsStore, updateSettings } from '../../public/js/ui/settings.js';
import { toastIds } from '../../public/js/ui/toasts.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fakeDoc() {
  /** @type {Map<string, Set<Function>>} */
  const on = new Map();
  return {
    hidden: false, title: 'page',
    addEventListener(t, fn) { if (!on.has(t)) on.set(t, new Set()); on.get(t).add(fn); },
    removeEventListener(t, fn) { on.get(t)?.delete(fn); },
    show(hidden) { this.hidden = hidden; for (const fn of [...(on.get('visibilitychange') ?? [])]) fn(); },
  };
}
function fakeNet() {
  /** @type {Map<string, Function[]>} */
  const on = new Map();
  return {
    sent: /** @type {any[]} */ ([]), status: 'online', refuse: /** @type {string | null} */ (null),
    on(t, fn) { if (!on.has(t)) on.set(t, []); on.get(t).push(fn); },
    /** `refuse`: the code the next request is refused with */
    request(t, f) {
      this.sent.push({ t, ...f });
      const code = this.refuse; this.refuse = null;
      return code ? Promise.reject(Object.assign(new Error(code), { code })) : Promise.resolve({ t: 'ok' });
    },
    emit(t, msg) { for (const fn of on.get(t) ?? []) fn(msg); },
  };
}
function fakeAudio() {
  return { played: /** @type {string[]} */ ([]), awake: /** @type {Map<string, boolean>} */ (new Map()),
    sfx(n) { this.played.push(n); return true; }, keepAwake(on, by) { this.awake.set(by, on); } };
}
const room = (code, seats = [{ seat: 0, playerId: 'me' }, { seat: 1, playerId: 'host' }]) => ({ code, mode: 'coop', hostId: 'host', seats });

describe('titleFlash (shared by the 랜덤 매칭 queue and the call)', () => {
  test('one blink at a time; an owner stops only its own; a shown page blinks nothing', () => {
    const doc = fakeDoc();
    flashTitle('x', 'queue', /** @type {any} */ (doc));
    assert.equal(titleFlashing(), false, 'a shown page: nothing');
    doc.hidden = true;
    flashTitle('匹配成功', 'queue', /** @type {any} */ (doc));
    assert.equal(doc.title, '匹配成功');
    flashTitle('call', 'nudge', /** @type {any} */ (doc));
    assert.equal(titleFlashing('nudge'), true, 'the newer news takes the title');
    stopTitleFlash('queue');
    assert.equal(titleFlashing('nudge'), true, 'the queue ending does not stop the call');
    doc.show(false);
    assert.equal(titleFlashing(), false, 'back on the page: it stops');
    assert.equal(doc.title, 'page', 'the page\'s own title, not the first blink\'s text');
  });
});

describe('the alert and its gates', () => {
  test('nudgeAlert: the host\'s call by default, off with the setting, an unknown reason dropped', () => {
    const a = nudgeAlert({ by: '방장' }, { callAlert: true });
    assert.equal(a?.reason, 'host');
    assert.match(String(a?.body), /방장/, 'the host\'s name');
    assert.equal(nudgeAlert({ by: 'x' }, { callAlert: false }), null);
    assert.equal(nudgeAlert({ reason: 'later', by: 'x' }, { callAlert: true }), null, 'a reason this page does not know');
    assert.equal(nudgeAlert({ reason: 'toString' }, { callAlert: true }), null, 'not a key of the object\'s prototype');
  });
  test('nudgeAlert seated: the reservation\'s own consent — not gated by the setting, silent on a shown page, outlives a match start', () => {
    const a = nudgeAlert({ reason: 'seated' }, { callAlert: false });
    assert.equal(a?.reason, 'seated');
    assert.equal(a?.shown, false, 'a shown page already says 已按预约入座 (main.js)');
    assert.equal(a?.lobby, false);
    assert.equal(nudgeAlert({}, { callAlert: true })?.lobby, true, 'the host\'s call belongs to the waiting room');
  });
  test('nudgeAlert spectated: the host moved this Doctor — said always, on a shown page too, with the host\'s name', () => {
    const a = nudgeAlert({ reason: 'spectated', by: '방장' }, { callAlert: false });
    assert.equal(a?.reason, 'spectated');
    assert.equal(a?.shown, true);
    assert.match(String(a?.body), /방장/);
  });
  test('nudgeAlert voted: the room moved the away host — said always, on a shown page too', () => {
    const a = nudgeAlert({ reason: 'voted' }, { callAlert: false });
    assert.equal(a?.reason, 'voted');
    assert.equal(a?.shown, true);
    assert.equal(a?.lobby, true);
  });
  test('askNotifyOnReserve: the browser asks only while it has not been asked', () => {
    let asked = 0;
    const N = { permission: 'default', requestPermission(cb) { asked += 1; N.permission = 'denied'; cb('denied'); } };
    askNotifyOnReserve({ Notification: N });
    assert.equal(asked, 1);
    askNotifyOnReserve({ Notification: N });
    assert.equal(asked, 1, 'denied: no second ask');
    askNotifyOnReserve({});
  });
  test('awaitsCall: seated in a waiting co-op room with the setting on', () => {
    const s = { room: room('R'), me: { playerId: 'me' } };
    assert.equal(awaitsCall(s, { callAlert: true }), true);
    assert.equal(awaitsCall(s, { callAlert: false }), false);
    assert.equal(awaitsCall({ ...s, room: { ...s.room, inMatch: true } }, { callAlert: true }), false);
    assert.equal(awaitsCall({ ...s, room: room('R', [{ seat: 0, playerId: 'host' }]) }, { callAlert: true }), false, 'a spectator is never called');
  });
  test('the permission: null without the API; the ask stores the answer (the callback form too)', async () => {
    assert.equal(notifyPermission({}), null);
    const N = { permission: 'default', requestPermission(cb) { N.permission = 'granted'; cb('granted'); } };
    assert.equal(await askNotifyPermission({ Notification: N }), 'granted');
    assert.equal(notifyStore.get().perm, 'granted');
  });
  test('settings → 聊天提示: the call alert switch, then the permission row only where the page has notifications', () => {
    const js = readFileSync(path.join(ROOT, 'public/js/ui/settings.js'), 'utf8');
    const sec = js.slice(js.indexOf('function CallAlertSection('), js.indexOf('/** @type {[\'auto\''));
    assert.match(sec, /<\$\{Toggle\} label=\$\{t\('创建者呼叫提醒'\)\} micro="CALL ALERT" value=\$\{s\.callAlert\} onChange=\$\{\(\/\*\* @type \{boolean\} \*\/ v\) => updateSettings\(\{ callAlert: v \}\)\} \/>/);
    assert.match(sec, /\$\{perm \? html`<div class="set-row" data-testid="call-perm">/, 'no row where Notification is missing (perm null)');
    assert.match(sec, /\$\{perm === 'default' \? html`<\$\{Button\} variant="secondary" onClick=\$\{\(\) => \{ void askNotifyPermission\(\); \}\}>/,
      'the ask only while the browser has not been asked, from the click (no await before it)');
    assert.match(sec, /useEffect\(\(\) => \{ notifyStore\.set\(\{ perm: notifyPermission\(\) \}\); \}, \[\]\);/, 'a change made in the browser shows on open');
    assert.match(js, /const PERM_WORDS = \{ default: N_\('未允许'\), granted: N_\('已允许'\), denied: N_\('已阻止'\) \};/);
    const ko = JSON.parse(readFileSync(path.join(ROOT, 'public/i18n/ko.json'), 'utf8'));
    const en = JSON.parse(readFileSync(path.join(ROOT, 'public/i18n/en.json'), 'utf8'));
    for (const k of ['创建者呼叫提醒', '浏览器通知', '允许通知', '未允许', '已允许', '已阻止']) assert.ok(ko[k] && en[k], k);
    assert.equal(ko['创建者呼叫提醒'], '방장 호출 알림');
  });
});

describe('installRoomNudge', () => {
  let doc, net, audio, notes, g;
  beforeEach(() => {
    store.set({ room: null, me: { ...store.get().me, playerId: 'me' } });
    updateSettings({ callAlert: true });
    doc = fakeDoc(); net = fakeNet(); audio = fakeAudio(); notes = [];
    class Note { constructor(t, o) { this.t = t; this.o = o; notes.push(this); } close() { this.closed = true; } }
    g = { Notification: Object.assign(Note, { permission: 'granted' }), navigator: {} };
    installRoomNudge({ net, doc, audio, g, gapMs: 40 });
  });

  test('presence: a room\'s first report, a burst sends its last value once the gap passed, a reconnect reports again', async () => {
    store.set({ room: room('AAAA') });
    assert.deepEqual(net.sent.map((m) => m.hidden), [false], 'entering a room: where the page is');
    await sleep(70);
    net.sent.length = 0;
    doc.show(true);
    assert.deepEqual(net.sent.map((m) => m.hidden), [true]);
    doc.show(false); doc.show(true); doc.show(false);
    assert.equal(net.sent.length, 1, 'inside the gap: held');
    await sleep(70);
    assert.deepEqual(net.sent.map((m) => m.hidden), [true, false], 'the burst\'s last value only');
    doc.hidden = true;
    net.status = 'reconnecting';
    doc.show(true);
    await sleep(70);
    assert.equal(net.sent.length, 2, 'offline: not sent');
    net.status = 'online';
    net.emit('welcome', {});
    await sleep(70);
    assert.deepEqual(net.sent.at(-1), { t: 'room.presence', hidden: true }, 'after the reconnect the page says where it is');
  });

  test('presence: a reloaded page says it is shown — the seat may still hold the hide its old page sent as it went', async () => {
    net.emit('welcome', {}); // the resumed session: the welcome, then the room it is still seated in
    await sleep(10);
    assert.deepEqual(net.sent, [], 'no room yet');
    store.set({ room: room('HHHH', [{ seat: 0, playerId: 'me', awaySince: 1 }, { seat: 1, playerId: 'host' }]) });
    assert.deepEqual(net.sent, [{ t: 'room.presence', hidden: false }],
      'a shown Doctor stays 「자리 비움」 unless the page reports on coming back to a room (docs/rules/ui.md 「대기실 호출」)');
  });

  test('presence: a report the server refused (RATE) is sent again, with the value of then', async () => {
    store.set({ room: room('IIII') });
    await sleep(70);
    doc.show(true);
    await sleep(70);
    net.sent.length = 0;
    net.refuse = 'RATE';
    doc.show(false);
    await sleep(100);
    assert.deepEqual(net.sent.map((m) => m.hidden), [false, false], 'refused, then taken: the seat does not stay 「자리 비움」');
    net.sent.length = 0;
    net.refuse = 'NOT_IN_ROOM';
    doc.show(true);
    await sleep(100);
    assert.equal(net.sent.length, 1, 'any other refusal is not repeated');
  });

  test('a call on a hidden tab: blink, sound, a notification; back on the page: a toast, the notification closed', async () => {
    store.set({ room: room('BBBB') });
    assert.equal(audio.awake.get('nudge'), true, 'seated in a waiting room: the audio stays up for a call');
    doc.show(true);
    const toasts = toastIds().length;
    net.emit('room.nudged', { by: '방장' });
    assert.deepEqual(audio.played, [NUDGE_SOUND]);
    assert.equal(titleFlashing('nudge'), true);
    await sleep(10);
    assert.equal(notes.length, 1);
    assert.equal(notes[0].o.tag, NUDGE_TAG);
    doc.show(false);
    assert.equal(titleFlashing(), false);
    assert.equal(notes[0].closed, true);
    assert.equal(toastIds().length, toasts + 1, 'who called, on return');
  });

  test('the setting off: nothing at all, and no audio kept up', () => {
    store.set({ room: room('CCCC') });
    updateSettings({ callAlert: false });
    assert.equal(audio.awake.get('nudge'), false);
    doc.show(true);
    net.emit('room.nudged', { by: '방장' });
    assert.deepEqual(audio.played, []);
    assert.equal(titleFlashing('nudge'), false);
    assert.equal(settingsStore.get().callAlert, false);
  });

  test('the host\'s call ends with the waiting room: a match start stops its blink', () => {
    store.set({ room: room('GGGG') });
    doc.show(true);
    net.emit('room.nudged', { by: '방장' });
    assert.equal(titleFlashing('nudge'), true);
    store.set({ room: { ...room('GGGG'), inMatch: true } });
    assert.equal(titleFlashing('nudge'), false);
  });

  test('seated by the reservation on a hidden tab: the audio woken for the cue, blink and notification through a vote\'s new match', async () => {
    updateSettings({ callAlert: false }); // not the host's call: the setting does not gate it
    const watching = room('EEEE', [{ seat: 0, playerId: 'host' }, null]);
    store.set({ room: { ...watching, inMatch: true, spectators: [{ playerId: 'me', reserved: 1 }] } });
    doc.show(true);
    net.emit('room.nudged', { reason: 'seated' });
    assert.equal(audio.awake.get('cue'), true, 'a spectator\'s hidden tab sleeps: woken for the sound');
    assert.deepEqual(audio.played, [NUDGE_SOUND]);
    assert.equal(titleFlashing('nudge'), true);
    await sleep(10);
    assert.equal(notes.length, 1);
    // the vote's new match starts right after the seating: the blink stays
    store.set({ room: { ...watching, seats: [{ seat: 0, playerId: 'host' }, { seat: 1, playerId: 'me' }], inMatch: true, spectators: [] } });
    assert.equal(titleFlashing('nudge'), true);
    const toasts = toastIds().length;
    doc.show(false);
    assert.equal(titleFlashing(), false);
    assert.equal(notes[0].closed, true);
    assert.equal(audio.awake.get('cue'), false, 'back on the page: the cue\'s wake ends');
    assert.equal(toastIds().length, toasts + 1);
    assert.ok(CUE_AWAKE_MS >= 1000 && CUE_AWAKE_MS <= 10_000);
  });

  test('seated on a shown page: nothing here (main.js says 已按预约入座)', () => {
    store.set({ room: room('FFFF') });
    const toasts = toastIds().length;
    net.emit('room.nudged', { reason: 'seated' });
    assert.deepEqual(audio.played, []);
    assert.equal(toastIds().length, toasts);
    assert.equal(audio.awake.get('cue'), undefined);
  });

  test('no permission: blink and sound only; a shown page: the toast at once', async () => {
    g.Notification.permission = 'default';
    store.set({ room: room('DDDD') });
    doc.show(true);
    net.emit('room.nudged', { by: '방장' });
    await sleep(10);
    assert.equal(notes.length, 0);
    doc.show(false);
    const toasts = toastIds().length;
    net.emit('room.nudged', { by: '새 방장' }); // (another text: the toast stack merges a repeated one)
    assert.equal(toastIds().length, toasts + 1);
    assert.equal(titleFlashing(), false);
  });
});

describe('the room screen: 「자리 비움」 band, the host\'s 呼叫, the guest\'s 「호출 알림 받기」', () => {
  const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
  const roomSrc = () => read('public/js/screens/room.js');
  const seatCardSrc = () => { const s = roomSrc(); const a = s.indexOf('function SeatCard('); return s.slice(a, s.indexOf('\n}\n', a)); };
  const seat = (o = {}) => ({ seat: 1, playerId: 'g', name: 'g', isBot: false, ready: false, connected: true, ...o });

  test('seatAway: a connected human hidden ROOM_AWAY_MS or longer; nudgeLeft: whole seconds of the cooldown', async () => {
    const { seatAway, nudgeLeft } = await import('../../public/js/screens/room.js');
    const { ROOM_AWAY_MS } = await import('../../shared/constants.js');
    const now = 1_000_000;
    assert.equal(seatAway(seat({ awaySince: now - ROOM_AWAY_MS }), now), true);
    assert.equal(seatAway(seat({ awaySince: now - ROOM_AWAY_MS + 1 }), now), false, 'not before the minute');
    assert.equal(seatAway(seat(), now), false, 'a shown page');
    assert.equal(seatAway(seat({ awaySince: now - 2 * ROOM_AWAY_MS, connected: false }), now), false, 'a dropped one shows 连接中断 instead');
    assert.equal(seatAway(seat({ awaySince: now - 2 * ROOM_AWAY_MS, isBot: true }), now), false);
    assert.equal(nudgeLeft(seat({ nudgeUntil: now + 42_000 }), now), 42);
    assert.equal(nudgeLeft(seat({ nudgeUntil: now + 41_200 }), now), 42, 'rounded up: never 「0초」 while it still runs');
    assert.equal(nudgeLeft(seat({ nudgeUntil: now }), now), 0);
    assert.equal(nudgeLeft(seat(), now), 0);
  });

  test('SeatCard: the band to everybody, 呼叫 the host\'s for another Doctor, 「호출함(n초)」 disabled while the cooldown runs', () => {
    const src = seatCardSrc();
    assert.match(src, /const away = seatAway\(seat, now\);/, 'the band does not depend on who looks');
    assert.match(src, /\$\{away \? html`<div class="rseat__away" data-testid="seat-away">/);
    assert.match(src, /\$\{!facts\.isHost \|\| isMe \? null : callLeft > 0/, 'the button: the host, not on the own card');
    assert.match(src, /disabled=\$\{true\} data-testid="seat-called">\$\{t\('已呼叫（\{n\}秒）', \{ n: callLeft \}\)\}/);
    assert.match(src, /data-testid="seat-call"[\s\S]*onClick=\$\{\(\) => onNudge\(index, seat\.playerId\)\}>\$\{t\('呼叫'\)\}/);
    assert.match(src, /\$\{away \? ' is-away' : ''\}/, 'the dimmed portrait');
  });

  test('SeatCard: the host\'s band holds 呼叫 only — its 移至观战席 is the ⋯ menu\'s (maintainer decision 2026-12-02)', () => {
    const src = seatCardSrc();
    const band = src.slice(src.indexOf('data-testid="seat-away"'), src.indexOf('</div>` : null}', src.indexOf('data-testid="seat-away"')));
    assert.match(band, /data-testid="seat-call"/);
    assert.doesNotMatch(band, /onMoveToSpectator/, 'the host\'s move is not in the band: one place for one action (the ⋯ menu, test/ui/room-to-spectate.test.js)');
    assert.doesNotMatch(src, /seat-to-spectator|rseat__away-acts/);
  });

  test('away host: a seated guest\'s band on the host\'s card offers the vote (hostVoteOption)', async () => {
    const { hostVoteOption } = await import('../../public/js/screens/room.js');
    const { ROOM_AWAY_MS } = await import('../../shared/constants.js');
    const now = 10_000_000;
    const host = seat({ playerId: 'p_host', awaySince: now - 2 * ROOM_AWAY_MS });
    const me = seat({ playerId: 'p_me', seat: 1 });
    const room = { hostId: 'p_host' };
    const facts = { isHost: false, mine: me, spectators: [], spectatorSeats: 2 };
    assert.deepEqual(hostVoteOption(room, facts, host, now), { voted: false, n: 0, of: 0, full: false }, 'no vote open: the plain label');
    assert.deepEqual(hostVoteOption({ ...room, hostVote: { ids: ['p_other'], of: 2 } }, facts, host, now), { voted: false, n: 1, of: 2, full: false });
    assert.deepEqual(hostVoteOption({ ...room, hostVote: { ids: ['p_me'], of: 2 } }, facts, host, now), { voted: true, n: 1, of: 2, full: false });
    assert.equal(hostVoteOption(room, { ...facts, spectators: [{}, {}] }, host, now)?.full, true, 'no spectator seat free');
    assert.equal(hostVoteOption(room, facts, seat({ playerId: 'p_host', awaySince: now - 1000 }), now), null, 'hidden, not yet away');
    assert.equal(hostVoteOption(room, facts, seat({ playerId: 'p_other', awaySince: now - 2 * ROOM_AWAY_MS }), now), null, 'an away guest: nothing for a guest');
    assert.equal(hostVoteOption(room, { ...facts, mine: null }, host, now), null, 'a spectator does not decide');
    assert.equal(hostVoteOption(room, { ...facts, isHost: true, mine: host }, host, now), null, 'the host\'s own card');
    const src = seatCardSrc();
    const band = src.slice(src.indexOf('data-testid="seat-away"'), src.indexOf('</div>` : null}', src.indexOf('data-testid="seat-away"')));
    assert.match(band, /data-testid="seat-vote"[\s\S]*onClick=\$\{\(\) => onVoteHost\(seat\.playerId\)\}/);
    assert.match(band, /disabled=\$\{true\} data-testid="seat-voted"/);
    assert.match(roomSrc(), /net\.request\('room\.voteHostAway', \{ playerId \}\)/);
  });

  test('RoomScreen: room.nudge with the confirmed player, the clock ticks while a seat is hidden or cooling down, the guest\'s offer', () => {
    const src = roomSrc();
    assert.match(src, /net\.request\('room\.nudge', \{ seat, playerId \}\)/);
    assert.match(src, /useTicker\(Number\.isFinite\(room\?\.autoStartAt\) \|\| seatClock \? 1000 : 0\)/);
    assert.match(src, /r\.awaySince != null \|\| r\.nudgeUntil != null/);
    assert.match(src, /const offerCall = coop && !!facts\.mine && !facts\.isHost && !facts\.spectating && callAlert && notifyPerm === 'default';/,
      'a seated guest, the setting on, the browser not asked yet');
    assert.match(src, /data-testid="room-call-offer"[\s\S]*onClick=\$\{\(\) => \{ void askNotifyPermission\(\); \}\}/, 'asked in the click, before any await');
  });

  test('room.css: the band in group_disconnect\'s box, takes no press but its button does', () => {
    const css = read('public/css/screens/room.css');
    assert.match(css, /\.rseat__away \{ left: 0; top: calc\(152 \* var\(--u\)\); width: calc\(234 \* var\(--u\)\); height: calc\(126 \* var\(--u\)\);[^}]*pointer-events: none;/);
    assert.match(css, /\.rseat__away \.btn \{ pointer-events: auto;/);
    assert.doesNotMatch(css, /\.rseat__away-acts/, 'the band holds one button again');
  });

  test('a reservation asks for the notification permission inside its click, before any await; its title says so', () => {
    const chrome = read('public/js/ui/matchChrome.js');
    const btn = chrome.slice(chrome.indexOf('export function SeatReserveButton('), chrome.indexOf('export function ExitModal('));
    assert.match(btn, /const toggle = async \(\) => \{\n    if \(!reserved\) askNotifyOnReserve\(\);[^\n]*\n    setBusy\(true\);\n    await actions\.reserveSeat/);
    assert.match(btn, /title=\$\{t\('有空位时自动入座，并通过通知告诉你'\)\}/);
    const src = roomSrc();
    assert.match(src, /const reserve = \(\) => \{ if \(!myReserved\) askNotifyOnReserve\(\); return run\('reserve'/);
    assert.match(src, /<\$\{Tooltip\} text=\$\{t\('有空位时自动入座，并通过通知告诉你'\)\}>\n\s*<\$\{GoButton\} label=\$\{myReserved/);
    const inv = read('public/js/ui/inviteSpectate.js');
    assert.match(inv, /const watch = async \(\) => \{\n    if \(reserve\) askNotifyOnReserve\(\);[^\n]*\n    setBusy\(true\);/);
    const en = JSON.parse(read('public/i18n/en.json'));
    const ko = JSON.parse(read('public/i18n/ko/ui.json'));
    for (const k of ['有空位时自动入座，并通过通知告诉你', '座位空出，你已从观战席入座', '已按预约入座']) assert.ok(en[k] && ko[k], k);
    assert.equal(ko['有空位时自动入座，并通过通知告诉你'], '자리가 나면 자동으로 앉고 알림으로 알려 줍니다');
  });

  test('the room screen\'s texts are translated', () => {
    const en = JSON.parse(read('public/i18n/en.json'));
    const ko = JSON.parse(read('public/i18n/ko/ui.json'));
    for (const k of ['暂时离开', '呼叫', '已呼叫（{n}秒）', '提醒这位博士回到等待室', '接收呼叫通知', '离开标签页时，也能通过浏览器通知收到创建者的呼叫',
      '移至观战席', '将这位博士移至观战席', '你已被移至观战席', '{name} 将你移至观战席']) {
      assert.ok(en[k], `en: ${k}`);
      assert.ok(ko[k], `ko: ${k}`);
    }
    assert.equal(ko['已呼叫（{n}秒）'], '호출함({n}초)');
  });
});
