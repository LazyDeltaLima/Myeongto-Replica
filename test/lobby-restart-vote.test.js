// The in-match 重新开始 vote through the real platform (server/lobby.js onMatchEnd, feat — maintainer decision
// 2026-10-31): a passed vote replaces the match by a new one with a new seed and the next match number, back at the
// briefing, while the room stays in a match — no m.result, no replay, no [stats] line (the page records it as 中途退出).
// The match flow itself is test/match/restart-vote.test.js; here the phase gate is set by hand.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../server/index.js';
import { Match } from '../server/match/Match.js';
import { TestClient } from './helpers/wsClient.js';
import { PHASE } from '../shared/constants.js';

/** generous waits: the whole suite runs these next to heavy files */
const W = 6000;

describe('in-match restart vote', () => {
  let srv;
  let url;
  let seeds = 2000;
  const open = [];
  const errors = [];
  const stats = [];
  const log = {
    info: (...a) => { const s = a.map(String).join(' '); if (s.startsWith('[stats]')) stats.push(s); },
    warn() {}, debug() {}, error: (...a) => errors.push(a.map(String).join(' ')),
  };

  before(async () => {
    srv = await startServer({ port: 0, host: '127.0.0.1', log, MatchClass: Match, seedFn: () => ++seeds });
    url = `ws://127.0.0.1:${srv.port}/ws`;
  });
  after(async () => {
    await Promise.all(open.map((c) => c.terminate().catch(() => {})));
    await srv?.close();
    assert.deepEqual(errors, [], 'no server errors logged');
  });
  const player = async (name) => {
    const c = await TestClient.connect(url);
    open.push(c);
    c.id = (await c.hello(name)).playerId;
    return c;
  };
  const ok = async (c, msg) => { const r = await c.request(msg, W); assert.equal(r.t, 'ok', `${msg.t}: ${JSON.stringify(r)}`); return r; };
  const briefing = (c) => c.waitFor('m.public', (p) => p.phase === PHASE.INFO_CHECK, W);

  test('co-op: a unanimous restart starts a new match at the briefing; no replay, no [stats] line', async () => {
    const a = await player('Host');
    const b = await player('Guest');
    await ok(a, { t: 'room.create', mode: 'coop', difficulty: 'NORMAL', ruleset: 'classic' });
    const st = await a.waitFor('room.state', (s) => s.hostId === a.id, W);
    await ok(b, { t: 'room.join', code: st.code });
    await ok(b, { t: 'room.ready', ready: true });
    await a.waitFor('room.state', (s) => s.seats.some((x) => x && x.playerId === b.id && x.ready), W);
    await ok(a, { t: 'room.start' });
    await briefing(a);
    const room = srv.lobby.getRoom(st.code);
    const first = room.match;
    first.phase = PHASE.PREP; // (the phase gate only)
    await ok(a, { t: 'g.restart', op: 'propose' });
    await b.waitFor('m.public', (p) => p.restartVote?.by === a.id, W);
    await ok(b, { t: 'g.restart', op: 'yes' });
    await a.waitFor('m.public', (p) => p.restarted === true, W);
    await a.waitFor('room.state', (s) => s.inMatch && s.matchNo === 2, W);
    await briefing(a);
    await briefing(b);
    assert.ok(room.match !== first, 'a new match');
    assert.notEqual(room.match.seed, first.seed, 'with a new seed');
    assert.equal(first.disposed, true);
    assert.equal(room.replay, null);
    assert.equal(room.lastSummary, null);
    assert.equal(stats.length, 0);
  });

  test('8 seats: the new match needs five Doctors too — with four left the room goes back to the waiting room', async () => {
    const ps = [];
    for (let i = 0; i < 6; i++) ps.push(await player(`E${i + 1}`));
    const [host] = ps;
    await ok(host, { t: 'room.create', mode: 'coop', difficulty: 'NORMAL', ruleset: 'classic', size: 8 });
    const st = await host.waitFor('room.state', (s) => s.hostId === host.id, W);
    for (const c of ps.slice(1)) {
      await ok(c, { t: 'room.join', code: st.code });
      await ok(c, { t: 'room.ready', ready: true });
    }
    await host.waitFor('room.state', (s) => s.seats.filter((x) => x?.ready).length === 5, W);
    await ok(host, { t: 'room.start' });
    await briefing(host);
    const room = srv.lobby.getRoom(st.code);
    const restart = async (left) => {
      room.match.phase = PHASE.PREP; // (the phase gate only)
      await ok(host, { t: 'g.restart', op: 'propose' });
      for (const c of left.slice(1)) {
        await c.waitFor('m.public', (p) => p.restartVote?.by === host.id, W);
        await ok(c, { t: 'g.restart', op: 'yes' });
      }
      await host.waitFor('m.public', (p) => p.restarted === true, W);
    };
    // one leaves: five stay, the vote starts the new match
    await ok(ps[5], { t: 'room.leave' });
    await restart(ps.slice(0, 5));
    await host.waitFor('room.state', (s) => s.inMatch && s.matchNo === 2, W);
    await briefing(host);
    // another leaves: four stay, the vote passes but the room goes back to the waiting room
    await ok(ps[4], { t: 'room.leave' });
    await restart(ps.slice(0, 4));
    const back = await host.waitFor('room.state', (s) => !s.inMatch && s.matchNo === 2, W); // (the inbox still holds the pre-start states)
    assert.equal(back.seats.filter(Boolean).length, 4);
    assert.ok(room.match === null, 'no match');
    assert.equal(room.replay, null);
    assert.equal(stats.length, 0);
  });
  test('return to room: unanimous vote preserves seats and settings, clears ready, and waits for a manual start', async () => {
    const a = await player('ReturnHost');
    const b = await player('ReturnGuest');
    await ok(a, { t: 'room.create', mode: 'coop', difficulty: 'NORMAL', ruleset: 'classic' });
    const st = await a.waitFor('room.state', (s) => s.hostId === a.id, W);
    await ok(b, { t: 'room.join', code: st.code });
    await ok(b, { t: 'room.ready', ready: true });
    await ok(a, { t: 'room.start' });
    await briefing(a);
    const room = srv.lobby.getRoom(st.code);
    const first = room.match;
    first.phase = PHASE.PREP;
    await ok(a, { t: 'g.restart', op: 'propose', target: 'room' });
    const vote = await b.waitFor('m.public', (p) => p.restartVote?.target === 'room', W);
    assert.equal(vote.restartVote.by, a.id);
    assert.ok(room.match === first, 'no transition before everyone agrees');
    // An answer cannot change the destination chosen by the proposer.
    await ok(b, { t: 'g.restart', op: 'yes', target: 'restart' });
    const end = await a.waitFor('m.public', (p) => p.restarted, W);
    assert.equal(end.restartTarget, 'room');
    const back = await a.waitFor('room.state', (s) => !s.inMatch && s.matchNo === 1, W);
    assert.equal(back.code, st.code);
    assert.equal(back.hostId, a.id);
    assert.equal(back.difficulty, 'NORMAL');
    assert.deepEqual(back.ruleset, st.ruleset);
    assert.deepEqual(back.seats.filter(Boolean).map((s) => s.playerId), [a.id, b.id]);
    assert.ok(back.seats.filter(Boolean).every((s) => !s.ready), 'ready is cleared');
    assert.ok(room.match === null, 'no match');
    assert.equal(room.lastSummary, null);
    assert.equal(room.replay, null);
    assert.equal(a.log.filter((m) => m.t === 'm.result').length, 0);
    assert.equal(stats.length, 0);
    await ok(b, { t: 'room.ready', ready: true });
    await ok(a, { t: 'room.start' });
    await a.waitFor('room.state', (s) => s.inMatch && s.matchNo === 2, W);
    await briefing(a);
  });

});
