// 대기실 호출 (server/lobby.js header 「Room nudge」, feat — maintainer decisions 2026-12-01 and 2026-12-02) through the real
// platform: room.presence keeps since when a member's page is hidden (per member, so a hidden spectator seated later
// shows as away from when it hid), room.state carries it as seats[].awaySince, and the host's room.nudge reaches the
// Doctor alone as room.nudged — before the match, a connected Doctor hidden for `awayMs`, once per `nudgeCooldownMs`.
// awayMs / nudgeCooldownMs are short here (the game's are ROOM_AWAY_MS / NUDGE_COOLDOWN_MS, a minute each).
// The page side: public/js/ui/roomNudge.js.
import { describe, test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../server/index.js';
import { Match } from '../server/match/Match.js';
import { TestClient } from './helpers/wsClient.js';
import { ERR, NUDGE_COOLDOWN_MS, PHASE, ROOM_AWAY_MS } from '../shared/constants.js';
import { validateC2S, S2C } from '../shared/protocol.js';
import { LOBBY_DEFAULTS } from '../server/lobby.js';

/** generous waits: the whole suite runs these next to heavy files */
const W = 6000;
const AWAY = 300;
const COOL = 500;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

describe('room nudge (대기실 호출)', () => {
  let srv;
  let url;
  let open = [];
  const errors = [];
  const log = { info() {}, warn() {}, debug() {}, error: (...a) => errors.push(a.map(String).join(' ')) };

  before(async () => {
    srv = await startServer({ port: 0, host: '127.0.0.1', log, MatchClass: Match, seedFn: () => 4242, awayMs: AWAY, nudgeCooldownMs: COOL });
    url = `ws://127.0.0.1:${srv.port}/ws`;
  });
  afterEach(async () => {
    await Promise.all(open.map((c) => c.terminate().catch(() => {})));
    open = [];
  });
  after(async () => {
    await srv?.close();
    assert.deepEqual(errors, [], 'no server errors logged');
  });

  const player = async (name) => {
    const c = await TestClient.connect(url);
    open.push(c);
    const w = await c.hello(name);
    c.id = w.playerId;
    return c;
  };
  const ok = async (c, msg) => { const r = await c.request(msg, W); assert.equal(r.t, 'ok', `${msg.t}: ${JSON.stringify(r)}`); return r; };
  const refused = async (c, msg, code, detail) => {
    const r = await c.request(msg, W);
    assert.equal(r.code, code, `${msg.t}: ${JSON.stringify(r)}`);
    if (detail) assert.match(String(r.detail ?? r.text ?? JSON.stringify(r)), detail);
  };
  const seated = (st, id) => st.seats.find((x) => x && x.playerId === id) || null;

  /** A co-op room: the host and one guest (seat 1). */
  const room = async () => {
    const host = await player('Host');
    await ok(host, { t: 'room.create', mode: 'coop', difficulty: 'NORMAL', ruleset: 'classic' });
    const st = await host.waitFor('room.state', (s) => s.hostId === host.id, W);
    const guest = await player('Guest');
    await ok(guest, { t: 'room.join', code: st.code });
    await host.waitFor('room.state', (s) => !!seated(s, guest.id), W);
    return { code: st.code, host, guest };
  };

  test('protocol and defaults: room.presence { hidden }, room.nudge { seat, playerId }, room.nudged; a minute each', () => {
    assert.equal(validateC2S({ t: 'room.presence', hidden: true }), null);
    assert.notEqual(validateC2S({ t: 'room.presence' }), null, 'hidden is required');
    assert.notEqual(validateC2S({ t: 'room.presence', hidden: 1 }), null);
    assert.equal(validateC2S({ t: 'room.nudge', seat: 1, playerId: 'p_0123456789' }), null);
    assert.notEqual(validateC2S({ t: 'room.nudge', seat: 1 }), null, 'the confirmed player is required');
    assert.notEqual(validateC2S({ t: 'room.nudge', seat: 9, playerId: 'p_0123456789' }), null);
    assert.ok(S2C.includes('room.nudged'));
    assert.equal(ROOM_AWAY_MS, 60_000, 'maintainer decision 2026-12-02: away after one minute hidden');
    assert.equal(NUDGE_COOLDOWN_MS, 60_000);
    assert.equal(LOBBY_DEFAULTS.awayMs, ROOM_AWAY_MS);
    assert.equal(LOBBY_DEFAULTS.nudgeCooldownMs, NUDGE_COOLDOWN_MS);
  });

  test('presence: the hidden time reaches the room as awaySince, a repeat changes nothing, showing clears it', async () => {
    const { host, guest } = await room();
    const t0 = Date.now();
    await ok(guest, { t: 'room.presence', hidden: true });
    const st = await host.waitFor('room.state', (s) => seated(s, guest.id)?.awaySince != null, W);
    const since = seated(st, guest.id).awaySince;
    assert.ok(since >= t0 - 5 && since <= Date.now() + 5, `server time of the report (${since})`);
    assert.equal(seated(st, host.id).awaySince, undefined, 'only the hidden one');
    host.clearInbox();
    await ok(guest, { t: 'room.presence', hidden: true });
    await host.expectNone('room.state', () => true, 200);
    await ok(guest, { t: 'room.presence', hidden: false });
    await host.waitFor('room.state', (s) => !!seated(s, guest.id) && seated(s, guest.id).awaySince === undefined, W);
  });

  test('nudge: the Doctor alone gets room.nudged with the host name; cooldown, then again', async () => {
    const { code, host, guest } = await room();
    const watcher = await player('Watcher');
    await ok(watcher, { t: 'room.spectate', code });
    await ok(guest, { t: 'room.presence', hidden: true });
    // not away long enough yet
    await refused(host, { t: 'room.nudge', seat: 1, playerId: guest.id }, ERR.BAD_TARGET);
    await sleep(AWAY + 50);
    host.clearInbox();
    watcher.clearInbox();
    await ok(host, { t: 'room.nudge', seat: 1, playerId: guest.id });
    const n = await guest.waitFor('room.nudged', () => true, W);
    assert.equal(n.by, 'Host');
    const st = await host.waitFor('room.state', (s) => seated(s, guest.id)?.nudgeUntil != null, W);
    assert.ok(seated(st, guest.id).nudgeUntil > Date.now(), 'the cooldown runs, in server time');
    await host.expectNone('room.nudged', () => true, 100);
    await watcher.expectNone('room.nudged', () => true, 100);
    // once per cooldown per Doctor
    await refused(host, { t: 'room.nudge', seat: 1, playerId: guest.id }, ERR.RATE);
    await sleep(COOL + 50);
    await ok(host, { t: 'room.nudge', seat: 1, playerId: guest.id });
    await guest.waitFor('room.nudged', () => true, W);
  });

  test('refusals: not the host, yourself, a seat that changed hands, an AI, offline, during a match', async () => {
    const { code, host, guest } = await room();
    await ok(host, { t: 'room.presence', hidden: true });
    await ok(guest, { t: 'room.presence', hidden: true });
    await sleep(AWAY + 50);
    await refused(guest, { t: 'room.nudge', seat: 0, playerId: host.id }, ERR.NOT_HOST);
    await refused(host, { t: 'room.nudge', seat: 0, playerId: host.id }, ERR.BAD_TARGET);
    await refused(host, { t: 'room.nudge', seat: 1, playerId: host.id }, ERR.BAD_TARGET);
    await ok(host, { t: 'room.addBot' });
    const st = await host.waitFor('room.state', (s) => s.seats.some((x) => x && x.isBot), W);
    const bot = st.seats.find((x) => x && x.isBot);
    await refused(host, { t: 'room.nudge', seat: bot.seat, playerId: bot.playerId }, ERR.BAD_TARGET);
    await refused(host, { t: 'room.nudge', seat: 3, playerId: guest.id }, ERR.BAD_TARGET);
    // during a match: refused (the presence is still taken, the room is not told)
    await ok(guest, { t: 'room.ready', ready: true });
    await host.waitFor('room.state', (s) => seated(s, guest.id)?.ready, W);
    await ok(host, { t: 'room.start' });
    await guest.waitFor('m.public', (p) => p.phase === PHASE.INFO_CHECK, W);
    await refused(host, { t: 'room.nudge', seat: 1, playerId: guest.id }, ERR.ROOM_STARTED);
    await ok(guest, { t: 'room.presence', hidden: false });
    assert.equal(srv.lobby.getRoom(code).away.has(guest.id), false);
    // offline: the seat shows 连接中断, never 자리 비움's nudge
    const other = await room();
    await ok(other.guest, { t: 'room.presence', hidden: true });
    await sleep(AWAY + 50);
    await other.guest.terminate();
    await other.host.waitFor('room.state', (s) => seated(s, other.guest.id)?.connected === false, W);
    await refused(other.host, { t: 'room.nudge', seat: 1, playerId: other.guest.id }, ERR.BAD_TARGET);
  });

  test('a spectator hidden during the match and seated by its reservation at the end shows as away from when it hid', async () => {
    const { code, host, guest } = await room();
    await ok(guest, { t: 'room.ready', ready: true });
    await host.waitFor('room.state', (s) => seated(s, guest.id)?.ready, W);
    const spec = await player('Spec');
    await ok(spec, { t: 'room.spectate', code });
    await ok(host, { t: 'room.start' });
    await guest.waitFor('m.public', (p) => p.phase === PHASE.INFO_CHECK, W);
    await ok(spec, { t: 'room.reserveSeat', on: true });
    const hidAt = Date.now();
    await ok(spec, { t: 'room.presence', hidden: true });
    await ok(guest, { t: 'room.leave' });
    await sleep(AWAY + 50);
    srv.lobby.getRoom(code).match.finish({ victory: false });
    const st = await host.waitFor('room.state', (s) => !s.inMatch && !!seated(s, spec.id), W);
    const since = seated(st, spec.id).awaySince;
    assert.ok(since >= hidAt - 5 && since < Date.now() - AWAY, `the hiding time, not the seating time (${since})`);
    // the hidden page is told it sat down (its reservation was the consent), and nobody else
    const sat = await spec.waitFor('room.nudged', (m) => m.reason === 'seated', W);
    assert.equal(sat.by, undefined, 'no host called it');
    await host.expectNone('room.nudged', () => true, 100);
    // so the host may call it back at once: the seating took nothing of the host's cooldown
    await ok(host, { t: 'room.nudge', seat: seated(st, spec.id).seat, playerId: spec.id });
    await spec.waitFor('room.nudged', (m) => m.reason === undefined && m.by === 'Host', W);
  });

  test('a reservation seated in the waiting room: room.nudged { reason: seated } to a hidden page only', async () => {
    const { code, host, guest } = await room();
    await ok(host, { t: 'room.setSpectatorSeats', seats: 3 });
    const shown = await player('Shown');
    const hidden = await player('Hidden');
    const plain = await player('Plain');
    for (const c of [shown, hidden, plain]) await ok(c, { t: 'room.spectate', code });
    // the free seats hold AI, so every reservation waits
    await ok(host, { t: 'room.addBot' });
    await ok(host, { t: 'room.addBot' });
    await ok(hidden, { t: 'room.presence', hidden: true });
    await ok(plain, { t: 'room.presence', hidden: true }); // hidden, but no reservation: never seated by it
    await ok(shown, { t: 'room.reserveSeat', on: true });
    await ok(hidden, { t: 'room.reserveSeat', on: true });
    // the guest leaves: the first reservation (a shown page) takes the seat, silently
    await ok(guest, { t: 'room.leave' });
    await host.waitFor('room.state', (s) => !!seated(s, shown.id), W);
    await shown.expectNone('room.nudged', () => true, 150);
    // an AI removed: the next (a hidden page) takes it and is told
    const bot = srv.lobby.getRoom(code).seats.find((x) => x && x.isBot);
    await ok(host, { t: 'room.removeBot', seat: bot.seat });
    await host.waitFor('room.state', (s) => !!seated(s, hidden.id), W);
    const n = await hidden.waitFor('room.nudged', () => true, W);
    assert.equal(n.reason, 'seated');
    await plain.expectNone('room.nudged', () => true, 100);
    assert.ok(srv.lobby.getRoom(code).spectatorOf(plain.id), 'no reservation: still watching');
  });

  test('leaving the room forgets the hidden time', async () => {
    const { code, host, guest } = await room();
    await ok(guest, { t: 'room.presence', hidden: true });
    await host.waitFor('room.state', (s) => seated(s, guest.id)?.awaySince != null, W);
    await ok(guest, { t: 'room.leave' });
    await host.waitFor('room.state', (s) => !seated(s, guest.id), W);
    assert.equal(srv.lobby.getRoom(code).away.has(guest.id), false);
    await ok(guest, { t: 'room.join', code });
    const st = await host.waitFor('room.state', (s) => !!seated(s, guest.id), W);
    assert.equal(seated(st, guest.id).awaySince, undefined);
  });
});
