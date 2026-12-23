// Local patch: one `[stats]` log line per finished match (server/local-stats.js, hooked in server/local-patch.js onMatchEnd)
// and the balance log's `[stats-round]` lines of 终极模拟 matches (the records themselves: test/match/round-log.test.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

import { startServer } from '../server/index.js';
import { Match as RealMatch } from '../server/match/Match.js';
import { logsRounds, matchStats, STATS_VERSION } from '../server/local-stats.js';
import { APP_VERSION } from '../shared/constants.js';
import { TestClient } from './helpers/wsClient.js';
import { PHASE } from '../shared/constants.js';

test('a finished real match logs one [stats] line with the result rows', async () => {
  const lines = [];
  const log = { info: (...a) => lines.push(a.map(String).join(' ')), warn() {}, debug() {}, error() {} };
  const srv = await startServer({ port: 0, host: '127.0.0.1', log, MatchClass: RealMatch, seedFn: () => 1312887319 });
  let a;
  try {
    a = await TestClient.connect(`ws://127.0.0.1:${srv.port}/ws`);
    a.id = (await a.hello('통계')).playerId;
    assert.equal((await a.request({ t: 'room.create', mode: 'coop', difficulty: 'FUNNY' })).t, 'ok');
    await a.waitFor('room.state', (s) => s.hostId === a.id);
    for (let i = 0; i < 2; i++) assert.equal((await a.request({ t: 'room.addBot' })).t, 'ok');
    assert.equal((await a.request({ t: 'room.start' })).t, 'ok');
    await a.waitFor('m.public', (p) => p.phase === PHASE.INFO_CHECK);
    const room = srv.lobby.getRoom([...srv.lobby.rooms.keys()][0]);
    room.match.finish({ victory: false, reason: 'defeat' });
    await delay(20);

    const stats = lines.filter((l) => l.startsWith('[stats] '));
    assert.equal(stats.length, 1, lines.join('\n'));
    const rec = JSON.parse(stats[0].slice('[stats] '.length));
    assert.equal(rec.v, STATS_VERSION);
    assert.equal(rec.room, room.code);
    assert.equal(rec.match, 1);
    assert.equal(rec.mode, 'coop');
    assert.deepEqual([rec.app, rec.season, rec.size, rec.preset, 'ascension' in rec], [APP_VERSION, 'act2autochess', 4, room.ruleset.preset, false]);
    assert.equal(lines.some((l) => l.startsWith('[stats-round]')), false, 'not a match the balance log covers');
    assert.equal(rec.difficulty, 'FUNNY');
    assert.equal(rec.victory, false);
    assert.equal(rec.reason, 'defeat');
    assert.equal(rec.players.length, 3);
    const human = rec.players.find((p) => !p.bot);
    assert.equal(human.name, '통계');
    assert.equal(rec.players.filter((p) => p.bot).length, 2);
    assert.ok('playerId' in human === false && !('seed' in rec), 'no session ids or seed');
    assert.ok(Array.isArray(human.lineup) && Array.isArray(human.bonds) && typeof human.stats === 'object');
  } finally {
    await a?.terminate();
    await srv.close();
  }
});

test('matchStats: compact lineup / bonds tuples, null without a summary', () => {
  const room = { code: 'ABCD', matchCount: 2, mode: 'solo', difficulty: 'ABYSS', season: 'act2autochess', size: 4, ruleset: { preset: 'ascension' } };
  assert.equal(matchStats(room, null), null);
  const rec = matchStats(room, {
    victory: true, roundsPassed: 15, reason: 'victory', durationMs: 61_499, errors: 0, ascension: 7, bossPools: { final: { maxHp: 10, dealt: 10 }, hidden: null },
    players: [{
      playerId: 'p_x', seat: 0, name: 'n', isBot: false, alive: true, victory: true, roundsPassed: 15,
      lineup: [{ id: 'char_1', tier: 3, golden: true, row: 0, col: 1, items: ['it_1'] }],
      bonds: [{ bondId: 'b_1', count: 3, active: true, tier: 1, layers: 2 }],
      stats: { kills: 4 },
      title: { id: 'comment_3', name: '坚若磐石', picId: 'comment_icon_3', text: '目标生命值损失最少' },
    }],
  });
  assert.equal(rec.durationS, 61);
  assert.deepEqual([rec.preset, rec.ascension, rec.bossPools.final.dealt], ['ascension', 7, 10]);
  assert.deepEqual(rec.players[0].lineup, [['char_1', 3, true, ['it_1']]]);
  assert.deepEqual(rec.players[0].bonds, [['b_1', 2, true]]);
  assert.deepEqual(rec.players[0].stats, { kills: 4 });
  assert.equal(rec.players[0].title, 'comment_3');
});

test('the balance log covers 终极模拟 of both seasons, not a custom or a console match', () => {
  const room = (o) => ({ difficulty: 'ABYSS', season: 'act2autochess', ruleset: { preset: 'classic' }, ...o });
  assert.equal(logsRounds(room({})), true);
  assert.equal(logsRounds(room({ ruleset: { preset: 'ascension' } })), true);
  assert.equal(logsRounds(room({ season: 'act3autochess' })), true);
  for (const o of [{ difficulty: 'HARD' }, { season: 'act3autochess', difficulty: 'HARD' }, { ruleset: { preset: 'custom' } }, { console: true }]) assert.equal(logsRounds(room(o)), false, JSON.stringify(o));
});

test('[stats-round]: a start line, the rounds and an end line — after a restart vote too; the seat is a hash of its browser', async () => {
  const lines = [];
  const log = { info: (...a) => lines.push(a.map(String).join(' ')), warn() {}, debug() {}, error() {} };
  const srv = await startServer({ port: 0, host: '127.0.0.1', log, MatchClass: RealMatch, features: ['ascension'], seedFn: () => 77 });
  const recs = () => lines.filter((l) => l.startsWith('[stats-round] ')).map((l) => JSON.parse(l.slice('[stats-round] '.length)));
  let a;
  try {
    a = await TestClient.connect(`ws://127.0.0.1:${srv.port}/ws`);
    a.id = (await a.hello('통계')).playerId;
    assert.equal((await a.request({ t: 'room.create', mode: 'solo', difficulty: 'ABYSS', ruleset: 'ascension', ascension: 2, ascensionOpen: 4 })).t, 'ok');
    assert.equal((await a.request({ t: 'room.start' })).t, 'ok');
    const room = srv.lobby.getRoom([...srv.lobby.rooms.keys()][0]);
    room.match.startRound(1);
    room.match.restartOutcome = 'restart';
    room.match._endRestart();
    await delay(20);
    assert.equal(room.matchCount, 2, 'the vote started a new match');
    room.match.finish({ victory: false, reason: 'abandoned' }); // before its first round: no lines
    await delay(20);
    const [start, end, ...rest] = recs();
    assert.deepEqual(rest, []);
    assert.deepEqual([start.room, start.match, start.r, start.app, start.season, start.mode, start.difficulty, start.preset, start.ascension, start.open],
      [room.code, 1, 0, APP_VERSION, 'act2autochess', 'solo', 'ABYSS', 'ascension', 2, 4]);
    const [seat] = start.players;
    assert.equal(seat.name, '통계');
    assert.match(seat.id, /^[0-9a-f]{12}$/);
    const browser = srv.lobby.registry.byId(a.id).browserId;
    assert.ok(browser && !JSON.stringify(recs()).includes(browser), 'never the browser id itself');
    assert.equal(seat.id, srv.lobby.moderation.statsId(browser));
    assert.deepEqual([end.match, end.end.reason, end.end.target, end.end.round], [1, 'restart', 'restart', 1]);
    assert.ok(!('grade' in start));

    // 规程 solo: its grade is in the start line; 等级 14 (绝境) is not covered
    for (const grade of [14, 17]) {
      const b = await TestClient.connect(`ws://127.0.0.1:${srv.port}/ws`);
      await b.hello('규정');
      assert.equal((await b.request({ t: 'room.create', mode: 'solo', difficulty: 'ABYSS', season: 'act3autochess', grade })).t, 'ok');
      assert.equal((await b.request({ t: 'room.start' })).t, 'ok');
      const r3 = [...srv.lobby.rooms.values()].at(-1);
      r3.match.startRound(1);
      r3.match.finish({ victory: false, reason: 'defeat' });
      await delay(20);
      await b.terminate();
    }
    const act3 = recs().slice(2);
    assert.deepEqual(act3.map((x) => [x.season, x.grade, x.end?.reason]), [['act3autochess', 17, undefined], [undefined, undefined, 'defeat']]);
    const stats = lines.filter((l) => l.startsWith('[stats] ')).map((l) => JSON.parse(l.slice(8)));
    assert.deepEqual(stats.slice(-2).map((x) => [x.season, x.grade]), [['act3autochess', 14], ['act3autochess', 17]]);
  } finally {
    await a?.terminate();
    await srv.close();
  }
});
