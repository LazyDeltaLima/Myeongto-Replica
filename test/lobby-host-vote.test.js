// The room's Doctors move an away host to a spectator seat (server/lobby.js header 「Away host」, room.voteHostAway —
// maintainer decision 2026-12-05, a remake feature) through the real platform: the Doctors who decide are the
// connected seated humans other than the host, every one of them must vote (one Doctor: at once), the host's seat is
// then freed as its own room.spectate would, the host role passes on and the moved host alone gets room.nudged
// { reason: 'voted' }. A vote holds for that host's absence only. awayMs is short here (the game's is ROOM_AWAY_MS).
// The page side: screens/room.js SeatCard (the host's 「자리 비움」 band).
import { describe, test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { startServer } from '../server/index.js';
import { Match } from '../server/match/Match.js';
import { TestClient } from './helpers/wsClient.js';
import { ERR } from '../shared/constants.js';
import { validateC2S } from '../shared/protocol.js';

/** generous waits: the whole suite runs these next to heavy files */
const W = 6000;
const AWAY = 150;

describe('the room votes an away host to a spectator seat (room.voteHostAway)', () => {
  let srv;
  let url;
  let open = [];
  const errors = [];
  const log = { info() {}, warn() {}, debug() {}, error: (...a) => errors.push(a.map(String).join(' ')) };

  before(async () => {
    srv = await startServer({ port: 0, host: '127.0.0.1', log, MatchClass: Match, seedFn: () => 4242, awayMs: AWAY });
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
  const watching = (st, id) => st.spectators.some((x) => x.playerId === id);

  /** A co-op room: the host and `n` guests, everybody seated. */
  const room = async (n) => {
    const host = await player('Host');
    await ok(host, { t: 'room.create', mode: 'coop', difficulty: 'NORMAL', ruleset: 'classic' });
    const st = await host.waitFor('room.state', (s) => s.hostId === host.id, W);
    const guests = [];
    for (let i = 0; i < n; i++) {
      const g = await player(`Guest${i + 1}`);
      await ok(g, { t: 'room.join', code: st.code });
      await host.waitFor('room.state', (s) => !!seated(s, g.id), W);
      guests.push(g);
    }
    return { code: st.code, host, guests };
  };
  /** The host's page hides, and `awayMs` passes. */
  const hostAway = async (host) => {
    await ok(host, { t: 'room.presence', hidden: true });
    await sleep(AWAY + 60);
  };

  test('protocol: room.voteHostAway { playerId }', () => {
    assert.equal(validateC2S({ t: 'room.voteHostAway', playerId: 'p_0123456789' }), null);
    assert.notEqual(validateC2S({ t: 'room.voteHostAway' }), null, 'the host the Doctor saw is required');
  });

  test('one other Doctor: moved at once — the host takes a spectator seat and is told, the Doctor is the host', async () => {
    const { host, guests: [guest] } = await room(1);
    await ok(guest, { t: 'room.ready', ready: true });
    await hostAway(host);
    await ok(guest, { t: 'room.voteHostAway', playerId: host.id });
    const n = await host.waitFor('room.nudged', () => true, W);
    assert.equal(n.reason, 'voted');
    const st = await guest.waitFor('room.state', (s) => s.hostId === guest.id, W);
    assert.equal(seated(st, host.id), null, 'the seat is freed');
    assert.ok(watching(st, host.id), 'a spectator seat is taken');
    assert.equal(seated(st, guest.id).ready, false, 'the new host is not ready (the host never readies)');
    assert.equal(st.hostVote, undefined, 'no vote stays open');
    assert.equal(guest.inbox.some((m) => m.t === 'room.nudged'), false, 'only the moved host is told');
    // a spectator like any other: it sits again when it is back
    await ok(host, { t: 'room.presence', hidden: false });
    guest.clearInbox(); // the states before the move show the host seated
    await ok(host, { t: 'room.join', code: st.code });
    const back = await guest.waitFor('room.state', (s) => !!seated(s, host.id), W);
    assert.equal(back.hostId, guest.id, 'the host role stays where the vote put it');
  });

  test('several Doctors: every one of them votes; room.state carries the open vote', async () => {
    const { host, guests: [a, b] } = await room(2);
    await hostAway(host);
    await ok(a, { t: 'room.voteHostAway', playerId: host.id });
    const open1 = await b.waitFor('room.state', (s) => !!s.hostVote, W);
    assert.deepEqual(open1.hostVote, { ids: [a.id], of: 2 });
    assert.equal(open1.hostId, host.id, 'one of two: the host stays');
    assert.ok(seated(open1, host.id));
    await ok(a, { t: 'room.voteHostAway', playerId: host.id }); // the same Doctor again: still one vote
    await ok(b, { t: 'room.voteHostAway', playerId: host.id });
    const st = await b.waitFor('room.state', (s) => s.hostId !== host.id, W);
    assert.equal(st.hostId, a.id, 'the lowest seat takes the host role');
    assert.ok(watching(st, host.id));
    assert.equal((await host.waitFor('room.nudged', () => true, W)).reason, 'voted');
  });

  test('the host comes back: the votes are dropped, and a later absence starts from none', async () => {
    const { host, guests: [a, b] } = await room(2);
    await hostAway(host);
    await ok(a, { t: 'room.voteHostAway', playerId: host.id });
    await b.waitFor('room.state', (s) => !!s.hostVote, W);
    await ok(host, { t: 'room.presence', hidden: false });
    const shown = await b.waitFor('room.state', (s) => !s.hostVote, W);
    assert.equal(shown.hostId, host.id);
    await refused(b, { t: 'room.voteHostAway', playerId: host.id }, ERR.BAD_TARGET);
    await hostAway(host);
    b.clearInbox();
    await ok(b, { t: 'room.voteHostAway', playerId: host.id });
    const again = await b.waitFor('room.state', (s) => !!s.hostVote, W);
    assert.deepEqual(again.hostVote, { ids: [b.id], of: 2 }, 'the earlier vote does not count');
    assert.equal(again.hostId, host.id);
  });

  test('a deciding Doctor who leaves or drops completes the vote of the others', async () => {
    for (const how of ['leave', 'drop']) {
      const { host, guests: [a, b] } = await room(2);
      await hostAway(host);
      await ok(a, { t: 'room.voteHostAway', playerId: host.id });
      await a.waitFor('room.state', (s) => !!s.hostVote, W);
      if (how === 'leave') await ok(b, { t: 'room.leave' });
      else await b.terminate();
      const st = await a.waitFor('room.state', (s) => s.hostId === a.id, W);
      assert.ok(watching(st, host.id), how);
    }
  });

  test('refused: the host itself, a host that is not away, another id, a spectator, full spectator seats, a running match', async () => {
    const { code, host, guests: [guest] } = await room(1);
    await refused(guest, { t: 'room.voteHostAway', playerId: host.id }, ERR.BAD_TARGET); // shown
    await ok(host, { t: 'room.presence', hidden: true });
    await refused(guest, { t: 'room.voteHostAway', playerId: host.id }, ERR.BAD_TARGET); // hidden, not yet away
    await sleep(AWAY + 60);
    await refused(host, { t: 'room.voteHostAway', playerId: host.id }, ERR.BAD_TARGET);
    await refused(guest, { t: 'room.voteHostAway', playerId: guest.id }, ERR.BAD_TARGET);
    const w1 = await player('W1');
    await ok(w1, { t: 'room.spectate', code });
    await refused(w1, { t: 'room.voteHostAway', playerId: host.id }, ERR.SPECTATOR);
    const w2 = await player('W2');
    await ok(w2, { t: 'room.spectate', code });
    await refused(guest, { t: 'room.voteHostAway', playerId: host.id }, ERR.ROOM_FULL);
    await ok(w2, { t: 'room.leave' });
    await ok(guest, { t: 'room.ready', ready: true });
    await ok(host, { t: 'room.start' });
    await guest.waitFor('room.state', (s) => s.inMatch, W);
    await refused(guest, { t: 'room.voteHostAway', playerId: host.id }, ERR.ROOM_STARTED);
  });
});
