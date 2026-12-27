// test/lobby-ascension.test.js — 临界 (feat, maintainer decisions 2026-12-21; server/lobby.js and server/matchmaking.js
// 「临界」, shared/ruleset.js `ascension`, shared/seasons.js `ascension`): the
// season's presets (临界 in 休闲's place, casual read as classic), the room's step on 终极模拟 through room.state, the
// public room list, the hand-over and m.public, no AI seats, and the queue that waits for the oldest public 临界 room; and a season switch
// not released yet (shared/seasons.js HIDDEN_FEATURES, SP_FEATURES), with 临界's hidden for the test (hideFeature).
import { describe, test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { startServer } from '../server/index.js';
import { StubMatch } from './helpers/StubMatch.js';
import { TestClient } from './helpers/wsClient.js';
import { ERR, MAX_ASCENSION, isAscensionStep } from '../shared/constants.js';
import { validateC2S } from '../shared/protocol.js';
import {
  PRESET_LABELS, RULE_OPTIONS, RULE_PRESETS, QUEUE_PRESETS, isRulePreset, isQueuePreset, resolveRuleset, rulesetKey,
  seasonPreset, seasonPresets, seasonQueuePresets,
} from '../shared/ruleset.js';
import { hideFeature, offeredFeatures, seasonOpen } from '../shared/seasons.js';
import { makeMatch } from './match/harness.js';

const ACT2 = 'act2autochess';
const ACT3 = 'act3autochess';

test('a hidden switch: off until SP_FEATURES names it, whatever the season says; released, it needs no name', () => {
  assert.deepEqual(offeredFeatures('ascension'), [], 'released: SP_FEATURES has nothing to turn on');
  assert.equal(seasonOpen(ACT2, 'ascension', null), true);
  const show = hideFeature('ascension');
  try {
    assert.deepEqual(offeredFeatures(''), []);
    assert.deepEqual(offeredFeatures(undefined), []);
    assert.deepEqual(offeredFeatures(' ascension , bogus'), ['ascension']);
    assert.equal(seasonOpen(ACT2, 'ascension', null), false, 'off without SP_FEATURES');
    assert.equal(seasonOpen(ACT2, 'ascension', ['ascension']), true);
    assert.equal(seasonOpen(ACT2, 'ascension', new Set(['ascension'])), true);
    assert.equal(seasonOpen(ACT3, 'ascension', ['ascension']), false, 'a season without the switch');
    assert.equal(seasonOpen(ACT3, 'soloGrades', null), true, 'another switch is not hidden');
    assert.deepEqual([...seasonPresets(ACT2, null)], [...RULE_PRESETS]);
    assert.equal(seasonPreset('ascension', ACT2, null), 'classic', 'hidden: classic');
  } finally { show(); }
  assert.equal(seasonOpen(ACT2, 'ascension', null), true);
});

test('only 盟约 has 临界, in 休闲\'s place, on every server and before the page knows its server (`open` null)', () => {
  for (const open of [null, []]) {
    assert.deepEqual([...seasonPresets(ACT2, open)], ['classic', 'ascension', 'custom']);
    assert.deepEqual([...seasonPresets(ACT3, open)], ['classic', 'casual', 'custom']);
    assert.deepEqual([...seasonQueuePresets(ACT2, open)], ['classic', 'ascension']);
    assert.deepEqual([...seasonQueuePresets(ACT3, open)], [...QUEUE_PRESETS]);
    assert.equal(seasonPreset('casual', ACT2, open), 'classic', 'a remembered casual where 临界 took its place');
    assert.equal(seasonPreset('ascension', ACT3, open), 'classic', 'another season: classic');
    assert.equal(seasonPreset('ascension', ACT2, open), 'ascension');
    assert.equal(seasonPreset('custom', ACT2, open), 'custom');
    assert.equal(seasonPreset('casual', ACT3, open), 'casual');
  }

  const rs = resolveRuleset('ascension');
  assert.equal(rs.preset, 'ascension');
  for (const [k, o] of Object.entries(RULE_OPTIONS)) assert.equal(rs.options[k], o.ascension ?? o.official, `${k}: 临界 plays the classic rules but for the options with a value of its own`);
  assert.deepEqual(Object.keys(RULE_OPTIONS).filter((k) => RULE_OPTIONS[k].ascension != null), ['bossHitClamp'], 'only the relaxed 限伤 (maintainer decision 2026-12-23)');
  assert.equal(rulesetKey({ preset: 'ascension' }), 'ascension');
  assert.ok(PRESET_LABELS.ascension);
  assert.ok(isRulePreset('ascension') && isQueuePreset('ascension') && isQueuePreset('casual') && !isQueuePreset('custom'));
});

test('protocol: room.create / room.setDifficulty take a step 1–10', () => {
  assert.equal(MAX_ASCENSION, 10);
  assert.equal(validateC2S({ t: 'room.create', mode: 'coop', difficulty: 'ABYSS', ruleset: 'ascension', ascension: 10 }), null);
  assert.equal(validateC2S({ t: 'room.setDifficulty', difficulty: 'ABYSS', ascension: 1 }), null);
  assert.equal(validateC2S({ t: 'room.queue', difficulty: 'ABYSS', ruleset: 'ascension' }), null);
  for (const bad of [0, 11, 1.5, '3', null]) {
    assert.equal(isAscensionStep(bad), false, String(bad));
    assert.notEqual(validateC2S({ t: 'room.create', mode: 'solo', difficulty: 'ABYSS', ruleset: 'ascension', ascension: bad }), null, String(bad));
    assert.notEqual(validateC2S({ t: 'room.setDifficulty', difficulty: 'ABYSS', ascension: bad }), null, String(bad));
  }
});

test('m.public carries the step of a 临界 match only (the real Match)', () => {
  const asc = makeMatch({ mode: 'solo', difficulty: 'ABYSS', seed: 3, fake: true, ruleset: 'ascension', ascension: 4 }).start();
  assert.equal(asc.m.publicView().ascension, 4);
  assert.equal(asc.m.publicView().ruleset.preset, 'ascension');
  asc.m.dispose();
  const classic = makeMatch({ mode: 'solo', difficulty: 'ABYSS', seed: 3, fake: true, ruleset: 'classic', ascension: 4 }).start();
  assert.equal('ascension' in classic.m.publicView(), false, 'a step under another preset is ignored');
  classic.m.dispose();
});

function clientPool(getUrl) {
  const open = new Set();
  return {
    async connect() { const c = await TestClient.connect(getUrl()); open.add(c); return c; },
    async player(name) {
      const c = await this.connect();
      const w = await c.hello(name);
      c.id = w.playerId;
      return c;
    },
    async closeAll() {
      await Promise.all([...open].map((c) => c.terminate().catch(() => {})));
      open.clear();
    },
  };
}
const quietLog = () => {
  const errors = [];
  return { errors, log: { info() {}, warn() {}, debug() {}, error: (...a) => errors.push(a.map(String).join(' ')) } };
};
const ok = async (c, msg) => { const r = await c.request(msg); assert.equal(r.t, 'ok', `${msg.t}: ${JSON.stringify(r)}`); return r; };
const err = async (c, msg, code) => { const r = await c.request(msg); assert.equal(r.t, 'error', JSON.stringify(r)); assert.equal(r.code, code, JSON.stringify(r)); return r; };
const seatOf = (state, id) => state.seats.find((s) => s && s.playerId === id) || null;
async function createRoom(c, extra = {}, mode = 'coop') {
  await ok(c, { t: 'room.create', mode, difficulty: 'NORMAL', ...extra });
  return c.waitFor('room.state', (s) => s.hostId === c.id && s.mode === mode);
}

const started = [];
class RecordingMatch extends StubMatch {
  constructor(opts) { super(opts); started.push(opts); }
}

describe('临界 rooms and queue', () => {
  let srv;
  let pool;
  const cap = quietLog();
  before(async () => {
    srv = await startServer({ port: 0, host: '127.0.0.1', log: cap.log, MatchClass: RecordingMatch, seasons: [ACT2, ACT3],
      queueConfirmMs: 1500 });
    pool = clientPool(() => `ws://127.0.0.1:${srv.port}/ws`);
  });
  afterEach(async () => { srv.lobby.queue.shutdown(); await pool.closeAll(); });
  after(async () => {
    await srv?.close();
    assert.deepEqual(cap.errors, [], 'no server errors logged');
  });

  test('the first pong names the seasons, and no hidden switch: there is none', async () => {
    const c = await pool.connect();
    const pong = await c.request({ t: 'ping', c: 1 });
    assert.equal('features' in pong, false);
    assert.deepEqual(pong.seasons, [ACT2, ACT3]);
  });

  test('a 临界 room: step 1 by default or the one asked, 终极模拟 whatever is asked, solo and co-op; casual reads as classic', async () => {
    const a = await pool.player('A');
    const st = await createRoom(a, { ruleset: 'ascension' });
    assert.equal(st.ruleset.preset, 'ascension');
    assert.equal(st.ascension, 1);
    assert.equal(st.difficulty, 'ABYSS');
    const s = await pool.player('S');
    const solo = await createRoom(s, { ruleset: 'ascension', ascension: 7 }, 'solo');
    assert.equal(solo.ascension, 7);
    assert.equal(solo.difficulty, 'ABYSS');
    const e = await pool.player('E');
    const big = await createRoom(e, { ruleset: 'ascension', size: 8, ascension: 10 });
    assert.equal(big.size, 8, 'an 8-seat 临界 room');
    const c = await pool.player('C');
    const cas = await createRoom(c, { ruleset: 'casual' });
    assert.equal(cas.ruleset.preset, 'classic', 'no 休闲 where 临界 took its place');
    assert.equal('ascension' in cas, false);
    await err(c, { t: 'room.create', mode: 'coop', difficulty: 'NORMAL', ascension: 3 }, ERR.BAD_MSG);
    const r3 = await pool.player('R3');
    const act3 = await createRoom(r3, { ruleset: 'ascension', season: ACT3 }, 'solo');
    assert.equal(act3.ruleset.preset, 'classic', '规程 has no 临界');
    assert.equal(typeof act3.grade, 'number', 'its graded solo room keeps its grade');
    const cs3 = await pool.player('C3');
    assert.equal((await createRoom(cs3, { ruleset: 'casual', season: ACT3 })).ruleset.preset, 'casual');
  });

  test('room.setDifficulty moves the step, the difficulty stays 终极模拟; a step elsewhere is BAD_MSG; the match gets it', async () => {
    const a = await pool.player('A');
    const st = await createRoom(a, { ruleset: 'ascension' }, 'solo');
    await ok(a, { t: 'room.setDifficulty', difficulty: 'NORMAL', ascension: 6 });
    const moved = await a.waitFor('room.state', (s) => s.ascension === 6);
    assert.equal(moved.difficulty, 'ABYSS');
    await ok(a, { t: 'room.setDifficulty', difficulty: 'FUNNY' });
    await a.expectNone('room.state', (s) => s.ascension !== 6 || s.difficulty !== 'ABYSS');
    started.length = 0;
    await ok(a, { t: 'room.start' });
    await a.waitFor('room.state', (s) => s.code === st.code && s.inMatch);
    assert.equal(started.at(-1).ascension, 6);
    assert.equal(started.at(-1).difficulty, 'ABYSS');
    assert.equal(started.at(-1).ruleset.preset, 'ascension');
    const b = await pool.player('B');
    await createRoom(b);
    await err(b, { t: 'room.setDifficulty', difficulty: 'HARD', ascension: 2 }, ERR.BAD_MSG);
  });

  test("the host's unlocked steps: room.create / room.setDifficulty ascensionOpen, kept no ready, gone with the host or the preset", async () => {
    assert.equal(validateC2S({ t: 'room.setDifficulty', difficulty: 'ABYSS', ascensionOpen: 6 }), null);
    assert.notEqual(validateC2S({ t: 'room.create', mode: 'coop', difficulty: 'ABYSS', ruleset: 'ascension', ascensionOpen: 11 }), null);
    const h = await pool.player('H');
    const st = await createRoom(h, { ruleset: 'ascension', ascension: 3, ascensionOpen: 6 });
    assert.equal(st.ascensionOpen, 6);
    const g = await pool.player('G');
    await ok(g, { t: 'room.join', code: st.code });
    await ok(g, { t: 'room.ready', ready: true });
    await h.waitFor('room.state', (s) => seatOf(s, g.id)?.ready === true);
    await ok(h, { t: 'room.setDifficulty', difficulty: 'ABYSS', ascensionOpen: 7 });
    const moved = await g.waitFor('room.state', (s) => s.ascensionOpen === 7);
    assert.equal(seatOf(moved, g.id).ready, true, 'the unlock is no setting: the guest stays ready');
    assert.equal(moved.ascension, 3);
    assert.equal(srv.lobby.roomSnapshot(srv.lobby.getRoom(st.code)).ascensionOpen, 7, 'the hand-over carries it');
    await ok(h, { t: 'room.leave' });
    const passed = await g.waitFor('room.state', (s) => s.hostId === g.id);
    assert.equal('ascensionOpen' in passed, false, "the old host's unlock goes with the host");
    await ok(g, { t: 'room.setDifficulty', difficulty: 'ABYSS', ascensionOpen: 2 });
    await g.waitFor('room.state', (s) => s.ascensionOpen === 2);
    await ok(g, { t: 'room.setRuleset', preset: 'classic' });
    const classic = await g.waitFor('room.state', (s) => s.ruleset.preset === 'classic');
    assert.equal('ascensionOpen' in classic, false);
    await err(g, { t: 'room.setDifficulty', difficulty: 'HARD', ascensionOpen: 2 }, ERR.BAD_MSG);
    await err(g, { t: 'room.create', mode: 'coop', difficulty: 'HARD', ascensionOpen: 2 }, ERR.BAD_MSG);
  });

  test('a won match that unlocks the next step leaves the room on it; a step cleared before, a defeat, a vote and a console match do not', async () => {
    const h = await pool.player('H');
    const st = await createRoom(h, { ruleset: 'ascension', ascension: 3, ascensionOpen: 3 });
    const g = await pool.player('G');
    await ok(g, { t: 'room.join', code: st.code });
    // plays one match to `summary` and returns the room.state both get back in the waiting room
    const play = async (summary) => {
      g.clearInbox(); // the states of the waiting room before this match
      await ok(g, { t: 'room.ready', ready: true });
      await ok(h, { t: 'room.start' });
      await g.waitFor('room.state', (s) => s.inMatch);
      g.clearInbox();
      started.at(-1).onEnd(summary);
      return g.waitFor('room.state', (s) => !s.inMatch);
    };
    const won = await play({ victory: true, reason: 'victory' });
    assert.deepEqual([won.ascension, won.ascensionOpen, won.difficulty], [4, 4, 'ABYSS']);
    assert.equal((await play({ victory: false, reason: 'defeat' })).ascension, 4);
    assert.equal((await play({ victory: true, reason: 'console', console: { log: [] } })).ascension, 4);
    assert.equal((await play({ reason: 'restart', target: 'room' })).ascension, 4);
    // a step the host cleared before: the room stays, the host's unlock too
    await ok(h, { t: 'room.setDifficulty', difficulty: 'ABYSS', ascension: 2, ascensionOpen: 8 });
    const again = await play({ victory: true, reason: 'victory' });
    assert.deepEqual([again.ascension, again.ascensionOpen], [2, 8]);
    await ok(h, { t: 'room.setDifficulty', difficulty: 'ABYSS', ascension: MAX_ASCENSION, ascensionOpen: MAX_ASCENSION });
    assert.equal((await play({ victory: true, reason: 'victory' })).ascension, MAX_ASCENSION, 'the last step stays');
  });

  test('no AI teammates: room.addBot refused; turning a room 临界 frees its AI seats; turning back drops the step', async () => {
    const h = await pool.player('H');
    const st = await createRoom(h, { ruleset: 'ascension' });
    await err(h, { t: 'room.addBot' }, ERR.ROOM_FULL);
    await ok(h, { t: 'room.setRuleset', preset: 'classic' });
    const back = await h.waitFor('room.state', (s) => s.ruleset.preset === 'classic');
    assert.equal('ascension' in back, false);
    await ok(h, { t: 'room.addBot' });
    await h.waitFor('room.state', (s) => s.seats.some((x) => x?.isBot));
    await ok(h, { t: 'room.setRuleset', preset: 'ascension' });
    const asc = await h.waitFor('room.state', (s) => s.ruleset.preset === 'ascension');
    assert.equal(asc.ascension, 1);
    assert.equal(asc.difficulty, 'ABYSS');
    assert.equal(asc.seats.filter((x) => x?.isBot).length, 0, 'the AI seat is freed');
    assert.ok(seatOf(asc, h.id));
    assert.equal(asc.code, st.code);
  });

  test('the hand-over keeps the step and drops AI seats; a handed-over casual room of 盟约 is classic here', async () => {
    const h = await pool.player('H');
    const st = await createRoom(h, { ruleset: 'ascension', ascension: 5, public: true });
    const room = srv.lobby.getRoom(st.code);
    const snap = srv.lobby.roomSnapshot(room);
    assert.equal(snap.ascension, 5);
    snap.code = 'ZZZZ';
    snap.seats = [...snap.seats, { seat: 1, playerId: 'ai_x', name: 'AI', isBot: true }];
    snap.seats[0] = { ...snap.seats[0], token: 'a'.repeat(32), playerId: 'old-h' };
    snap.hostId = 'old-h';
    const adopted = srv.lobby.adoptRoom(snap);
    assert.ok(adopted, 'adopted');
    assert.equal(adopted.ruleset.preset, 'ascension');
    assert.equal(adopted.ascension, 5);
    assert.equal(adopted.difficulty, 'ABYSS');
    assert.equal(adopted.seats.filter((s) => s?.isBot).length, 0, 'no AI seat in a 临界 room');
    const casual = srv.lobby.adoptRoom({ ...snap, code: 'ZZZY', ruleset: { preset: 'casual' }, ascension: undefined,
      seats: [{ ...snap.seats[0], token: 'b'.repeat(32), playerId: 'old-c' }], hostId: 'old-c' });
    assert.equal(casual.ruleset.preset, 'classic');
    assert.equal(casual.ascension, null);
    // the public room list carries the step
    const w = await pool.player('W');
    await ok(w, { t: 'lobby.watchRooms', on: true });
    const list = await w.waitFor('lobby.rooms', (m) => m.rooms.some((r) => r.code === st.code));
    assert.equal(list.rooms.find((r) => r.code === st.code).ascension, 5);
  });

  test('the queue: 临界 waits on 终极模拟, forms no group, has no vote, and is offered the oldest public 临界 room first', async () => {
    const qs = [];
    for (let i = 0; i < 4; i++) {
      const q = await pool.player(`Q${i}`);
      await ok(q, { t: 'room.queue', difficulty: 'NORMAL', ruleset: 'ascension' });
      const state = await q.waitFor('room.queueState', (m) => m.queued);
      assert.equal(state.ruleset, 'ascension');
      assert.equal(state.difficulty, 'ABYSS');
      qs.push(q);
    }
    await qs[0].expectNone('room.matchFound', () => true, 300); // four of them: still no group
    const counts = srv.lobby.queue.counts();
    assert.equal(counts.ascension.ABYSS, 4);
    assert.equal('casual' in counts, false, 'the 盟约 casual queue is gone');
    for (const q of qs) await ok(q, { t: 'room.unqueue' });

    const big = [];
    for (let i = 0; i < 5; i++) {
      const q = await pool.player(`V${i}`);
      await ok(q, { t: 'room.queue', difficulty: 'ABYSS', ruleset: 'ascension', size: 8 });
      big.push(q);
    }
    await err(big[0], { t: 'room.queueVote' }, ERR.BAD_TARGET);
    for (const q of big) await ok(q, { t: 'room.unqueue' });

    const cas = await pool.player('Cas');
    await ok(cas, { t: 'room.queue', difficulty: 'HARD', ruleset: 'casual' });
    assert.equal((await cas.waitFor('room.queueState', (m) => m.queued)).ruleset, 'classic');
    await ok(cas, { t: 'room.unqueue' });

    // two public 临界 rooms: the older one has fewer Doctors, and still comes first
    const oldHost = await pool.player('Old');
    const old = await createRoom(oldHost, { ruleset: 'ascension', ascension: 8, public: true });
    await new Promise((r) => setTimeout(r, 20));
    const newHost = await pool.player('New');
    const fresh = await createRoom(newHost, { ruleset: 'ascension', ascension: 2, public: true });
    const guest = await pool.player('Guest');
    await ok(guest, { t: 'room.join', code: fresh.code });
    await newHost.waitFor('room.state', (s) => !!seatOf(s, guest.id));
    const q = await pool.player('Q');
    await ok(q, { t: 'room.queue', difficulty: 'ABYSS', ruleset: 'ascension' });
    const found = await q.waitFor('room.matchFound', (m) => !!m.room);
    assert.equal(found.room.code, old.code, 'the earliest public 临界 room');
    assert.equal(found.room.ascension, 8);
    assert.equal(found.ruleset, 'ascension');
  });
});

describe('a hidden switch on a server (临界 as if not released)', () => {
  let srv;
  let pool;
  let show;
  const cap = quietLog();
  before(async () => {
    show = hideFeature('ascension');
    srv = await startServer({ port: 0, host: '127.0.0.1', log: cap.log, MatchClass: RecordingMatch, seasons: [ACT2], features: [] });
    pool = clientPool(() => `ws://127.0.0.1:${srv.port}/ws`);
  });
  afterEach(async () => { srv.lobby.queue.shutdown(); await pool.closeAll(); });
  after(async () => {
    show();
    await srv?.close();
    assert.deepEqual(cap.errors, [], 'no server errors logged');
  });

  test('a server that names it says so in the first pong and offers it', async () => {
    const named = await startServer({ port: 0, host: '127.0.0.1', log: cap.log, MatchClass: RecordingMatch, seasons: [ACT2], features: ['ascension'] });
    const c = await TestClient.connect(`ws://127.0.0.1:${named.port}/ws`);
    try {
      assert.deepEqual((await c.request({ t: 'ping', c: 1 })).features, ['ascension']);
      c.id = (await c.hello('N')).playerId;
      assert.equal((await createRoom(c, { ruleset: 'ascension' })).ruleset.preset, 'ascension');
    } finally {
      await c.terminate().catch(() => {});
      await named.close();
    }
  });

  test('盟约 keeps classic / casual / custom; an asked 临界 is classic; the queue counts are as before', async () => {
    const c = await pool.connect();
    const pong = await c.request({ t: 'ping', c: 1 });
    assert.equal('features' in pong, false);
    const a = await pool.player('A');
    const st = await createRoom(a, { ruleset: 'ascension' });
    assert.equal(st.ruleset.preset, 'classic');
    assert.equal('ascension' in st, false);
    await err(a, { t: 'room.create', mode: 'coop', difficulty: 'NORMAL', ruleset: 'ascension', ascension: 2 }, ERR.BAD_MSG);
    const b = await pool.player('B');
    assert.equal((await createRoom(b, { ruleset: 'casual' })).ruleset.preset, 'casual');
    assert.deepEqual(Object.keys(srv.lobby.queue.counts()), ['classic', 'casual']);
  });
});
