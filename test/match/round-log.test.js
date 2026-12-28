// test/match/round-log.test.js — the records a match hands to opts.onRound for the balance log (server/match/roundLog.js,
// feat, maintainer decision 2026-12-23): the start, every settled round, the 临界 picks with what was offered, a boss round,
// the board of a player the round eliminates, a 联防 round, and a match that plays the same with and without it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getData } from '../../server/data.js';
import { hasGeneratedData } from '../../server/sim/simdata.js';
import { makeMatch, chessOfTier, give, legalTileFor } from './harness.js';

const ASC = { mode: 'solo', difficulty: 'ABYSS', ruleset: 'ascension', ascension: 3, seed: 7 };
/** A started match whose records are kept in `recs`. */
function logged(opts) {
  const h = makeMatch(opts);
  const recs = [];
  h.m.onRoundFn = (r) => recs.push(JSON.parse(JSON.stringify(r)));
  return { h: h.start(), m: h.m, recs };
}
const clean = (m) => assert.deepEqual(m.errors, []);

test('a whole 临界 run: the start, one record a round, the picks with their offers, the leader round', () => {
  const run = (log) => {
    const { h, m, recs } = logged(ASC);
    if (!log) m.onRoundFn = null;
    h.toPrep(1);
    m.order[0].lp = 500; // nothing on the board: every round leaks, the run still reaches the leader
    h.drive(() => h.ended != null);
    assert.ok(h.ended);
    return { h, m, recs, summary: h.ended };
  };
  const { m, recs, summary } = run(true);
  clean(m);
  const [start, ...rounds] = recs;
  assert.equal(start.r, 0);
  assert.equal(start.stage, m.stageId);
  assert.equal(start.boss, m.bossId);
  assert.deepEqual(start.types, [...m.factions]);
  assert.deepEqual(start.bans, m.disabledBonds);
  assert.deepEqual(start.players.map((p) => [p.seat, p.name, p.bot, p.band]), [[0, 'P0', false, m.order[0].bandId]]);
  assert.deepEqual(rounds.map((r) => r.r), Array.from({ length: m.gd.bossRound }, (_, i) => i + 1));
  let lp = 500;
  for (const { r, players: [p] } of rounds.slice(0, -1)) {
    assert.ok(p.leaks > 0 && p.loss === Math.min(m.gd.lpCapPerRound, p.leaks), `R${r}: the charge of its leaks`);
    assert.equal(Object.values(p.keys).reduce((a, b) => a + b, 0), p.leaks);
    if (r < 4) { lp -= p.loss; assert.equal(p.lp, lp); } // (a relic may give LP from round 4 on)
  }
  const picks = rounds.filter((r) => r.players[0].picks);
  assert.deepEqual(picks.map((r) => r.r), [4, 7, 10]);
  for (const [i, { players: [p] }] of picks.entries()) {
    assert.deepEqual(p.picks.map((x) => [x.kind, x.offer.length, x.auto]), [['enemyCard', 3, undefined], ['relic', 3, undefined]]);
    assert.equal(p.picks[0].offer[p.picks[0].pick], m.order[0].enemyCards[i].id);
    assert.equal(p.picks[1].offer[p.picks[1].pick], m.order[0].relics[i].id);
  }
  const boss = rounds.at(-1);
  assert.deepEqual(boss.pool, m.bossPoolsDone.final);
  assert.equal(boss.won, false);
  assert.ok(boss.lp0 > 0 && boss.lp1 < boss.lp0);
  assert.equal(boss.players[0].dmg, boss.pool.dealt);
  assert.ok(!JSON.stringify(recs).includes('"p_0"'), 'no playerId');
  assert.deepEqual(run(false).summary, summary, 'the log changes nothing');
});

test('an eliminated player keeps its board and bonds in the record; a pick the deadline made is marked', () => {
  const { h, m, recs } = logged(ASC);
  h.toPrep(1);
  const ps = m.order[0];
  ps.lp = 500;
  assert.ok(h.drive(() => m.phase === 'ASCENSION_PICK' && m.round === 4, { picks: false }));
  m.autoPickPersonalChoice(ps, 'random');
  h.toPrep(4);
  const [pick] = chessOfTier(1, (c) => c.bonds?.some((b) => !m.disabledBonds.includes(b)));
  const chess = typeof pick === 'string' ? pick : pick.id;
  give(m, ps, chess, 'board', legalTileFor(m, ps, chess));
  const bond = m.gd.chess(chess).bonds.find((b) => !m.disabledBonds.includes(b));
  ps.layers[bond] = 37;
  ps.recompute();
  ps.lp = 1;
  h.drive(() => h.ended != null);
  clean(m);
  const row = recs.at(-1).players[0];
  assert.equal(recs.at(-1).r, 4);
  assert.equal(ps.eliminatedRound, 4);
  assert.deepEqual([row.out, row.lp, row.units], [1, 0, 1]);
  assert.ok(row.bonds.some(([b, count, layers]) => b === bond && count === 1 && layers >= 37), JSON.stringify(row.bonds));
  assert.deepEqual(row.picks.map((p) => p.auto), [1, 1]);
});

test('a 联防 round: the leaker\'s enemies sent and through, the helper, the AI in a seat; a given-up battle', () => {
  const { h, m, recs } = logged({ mode: 'coop', difficulty: 'ABYSS', humans: 2, seed: 3, fake: true,
    script: (b) => (b.kind === 'normal' ? { leaks: { p_0: 3 } } : b.kind === 'unite' ? { survivors: { p_0: 2 } } : {}) });
  h.toPrep(1);
  m.players.get('p_1').autoplay = true;
  m.players.get('p_0').surrenderedRound = 1; // (match/surrender.js sets it: below)
  h.drive(() => m.round === 2);
  clean(m);
  const [a, b] = recs.find((r) => r.r === 1).players;
  assert.deepEqual([a.leaks, a.sent, a.through, a.loss, a.gaveUp, a.help], [3, 3, 2, 2, 1, undefined]);
  assert.deepEqual([b.leaks, b.help, b.ai, b.loss, b.keys], [0, 1, 1, 0, undefined]);
  m.dispose();
});

test('surrendering a battle marks the round', () => {
  const { h, m, recs } = logged({ ...ASC, clientCombat: true, clients: false, instant: false });
  h.toPrep(1);
  m.startCombat();
  h.sched.advance(700);
  const f = m.fields[0];
  assert.deepEqual(m.handle('p_0', { t: 'g.surrender', fieldId: f.fieldId, battleId: m.surrenderToken(f), op: 'propose' }), { ok: true });
  h.drive(() => m.round === 2 || h.ended);
  assert.equal(recs.find((r) => r.r === 1).players[0].gaveUp, 1);
  m.dispose();
});

test('a 规程 run is recorded the same way, without picks', { skip: !hasGeneratedData() }, () => {
  const data = getData({ log: { info() {}, warn() {}, error() {} }, season: 'act3autochess' });
  const { h, m, recs } = logged({ mode: 'solo', modeId: 'mode_single_17', difficulty: 'ABYSS', seed: 9, data, season: 'act3autochess' });
  h.toPrep(1, { band: Object.keys(data.bands)[0] });
  m.order[0].lp = 500;
  h.drive(() => h.ended != null);
  clean(m);
  assert.deepEqual(recs.map((r) => r.r), Array.from({ length: m.gd.bossRound + 1 }, (_, i) => i));
  assert.deepEqual(recs[0].bans, m.disabledBonds);
  assert.deepEqual(recs.at(-1).pool, m.bossPoolsDone.final);
  assert.ok(recs.slice(1).every((r) => !r.players[0].picks));
});
