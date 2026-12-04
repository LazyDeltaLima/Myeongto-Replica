// The host moves another Doctor to a spectator seat (server/lobby.js header 「Spectator seats」, room.moveToSpectator —
// maintainer decision 2026-12-02, a remake feature) through the real platform: the seat is freed and a spectator seat
// taken (a reservation takes the freed seat), the moved Doctor alone gets room.nudged { reason: 'spectated' }, and it
// may sit again with room.join. Refused for a guest, the host itself, an AI seat, a seat that changed hands, full
// spectator seats and a running match. The page side: screens/room.js SeatCard (the 「자리 비움」 band's 移至观战席).
import { describe, test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../server/index.js';
import { Match } from '../server/match/Match.js';
import { TestClient } from './helpers/wsClient.js';
import { ERR } from '../shared/constants.js';
import { validateC2S } from '../shared/protocol.js';

/** generous waits: the whole suite runs these next to heavy files */
const W = 6000;

describe('the host moves a Doctor to a spectator seat (room.moveToSpectator)', () => {
  let srv;
  let url;
  let open = [];
  const errors = [];
  const log = { info() {}, warn() {}, debug() {}, error: (...a) => errors.push(a.map(String).join(' ')) };

  before(async () => {
    srv = await startServer({ port: 0, host: '127.0.0.1', log, MatchClass: Match, seedFn: () => 4242 });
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
  const refused = async (c, msg, code) => {
    const r = await c.request(msg, W);
    assert.equal(r.code, code, `${msg.t}: ${JSON.stringify(r)}`);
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

  test('protocol: room.moveToSpectator { seat, playerId }', () => {
    assert.equal(validateC2S({ t: 'room.moveToSpectator', seat: 1, playerId: 'p_0123456789' }), null);
    assert.notEqual(validateC2S({ t: 'room.moveToSpectator', seat: 1 }), null, 'the confirmed player is required');
    assert.notEqual(validateC2S({ t: 'room.moveToSpectator', seat: 9, playerId: 'p_0123456789' }), null);
  });

  test('moved: the seat is freed, a spectator seat taken, the Doctor alone told; the host stays; it may sit again', async () => {
    const { code, host, guest } = await room();
    const watcher = await player('Watcher');
    await ok(watcher, { t: 'room.spectate', code });
    await ok(guest, { t: 'room.ready', ready: true });
    // the guest's ok can come before the host's copy of that state (two sockets): take it first, or it stays in the
    // inbox past clearInbox and the room.join wait below reads it (seated, ready) instead of the state after the join
    await host.waitFor('room.state', (s) => seated(s, guest.id)?.ready === true, W);
    host.clearInbox();
    watcher.clearInbox();
    await ok(host, { t: 'room.moveToSpectator', seat: 1, playerId: guest.id });
    const n = await guest.waitFor('room.nudged', () => true, W);
    assert.equal(n.reason, 'spectated');
    assert.equal(n.by, 'Host');
    const st = await host.waitFor('room.state', (s) => s.spectators.some((x) => x.playerId === guest.id), W);
    assert.equal(seated(st, guest.id), null, 'no player seat left');
    assert.equal(st.seats[1], null);
    assert.equal(st.hostId, host.id, 'the host role stays');
    assert.equal(st.spectators.find((x) => x.playerId === guest.id)?.connected, true);
    await host.expectNone('room.nudged', () => true, 150);
    await watcher.expectNone('room.nudged', () => true, 50);
    // a spectator now: no ready; back with room.join, not ready
    await refused(guest, { t: 'room.ready', ready: true }, ERR.SPECTATOR);
    await ok(guest, { t: 'room.join', code });
    const back = await host.waitFor('room.state', (s) => !!seated(s, guest.id), W);
    assert.equal(seated(back, guest.id).ready, false);
  });

  test('a reservation takes the freed seat; a dropped Doctor is moved as dropped', async () => {
    const { code, host, guest } = await room();
    await ok(host, { t: 'room.addBot' });
    await ok(host, { t: 'room.addBot' });
    const waiter = await player('Waiter');
    await ok(waiter, { t: 'room.spectate', code });
    await ok(waiter, { t: 'room.reserveSeat', on: true });
    host.clearInbox();
    await ok(host, { t: 'room.moveToSpectator', seat: 1, playerId: guest.id });
    const st = await host.waitFor('room.state', (s) => s.spectators.some((x) => x.playerId === guest.id), W);
    assert.ok(seated(st, waiter.id), 'the reserved spectator is seated');
    assert.deepEqual(st.spectators.map((x) => x.playerId), [guest.id]);
    // the waiter drops: its seat is kept, and the host may move it all the same
    const seat = seated(st, waiter.id).seat;
    host.clearInbox();
    await waiter.terminate();
    await host.waitFor('room.state', (s) => seated(s, waiter.id)?.connected === false, W);
    await ok(host, { t: 'room.moveToSpectator', seat, playerId: waiter.id });
    const st2 = await host.waitFor('room.state', (s) => s.spectators.some((x) => x.playerId === waiter.id), W);
    assert.equal(st2.spectators.find((x) => x.playerId === waiter.id)?.connected, false);
  });

  test('refused: a guest, the host itself, an AI seat, a seat that changed hands, full spectator seats, a running match', async () => {
    const { code, host, guest } = await room();
    await refused(guest, { t: 'room.moveToSpectator', seat: 0, playerId: host.id }, ERR.NOT_HOST);
    await refused(host, { t: 'room.moveToSpectator', seat: 0, playerId: host.id }, ERR.BAD_TARGET);
    await refused(host, { t: 'room.moveToSpectator', seat: 1, playerId: host.id }, ERR.BAD_TARGET);
    await ok(host, { t: 'room.addBot' });
    const st = await host.waitFor('room.state', (s) => s.seats.filter(Boolean).some((x) => x.isBot), W);
    const bot = st.seats.find((x) => x && x.isBot);
    await refused(host, { t: 'room.moveToSpectator', seat: bot.seat, playerId: bot.playerId }, ERR.BAD_TARGET);
    await refused(host, { t: 'room.moveToSpectator', seat: 3, playerId: guest.id }, ERR.BAD_TARGET);
    // every spectator seat taken (the default 2)
    for (const name of ['W1', 'W2']) await ok(await player(name), { t: 'room.spectate', code });
    await refused(host, { t: 'room.moveToSpectator', seat: 1, playerId: guest.id }, ERR.ROOM_FULL);
    // a running match keeps its players seated
    await ok(host, { t: 'room.setSpectatorSeats', seats: 3 });
    await ok(guest, { t: 'room.ready', ready: true });
    await ok(host, { t: 'room.start' });
    await host.waitFor('room.state', (s) => s.inMatch, W);
    await refused(host, { t: 'room.moveToSpectator', seat: 1, playerId: guest.id }, ERR.ROOM_STARTED);
  });
});
