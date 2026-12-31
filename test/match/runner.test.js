// The browser battle runner (public/js/battle/runner.js) under Node with a fake socket, a manual clock and manual
// animation frames: pacing (60 ticks per real second at 2×, ≤ 8 per frame), the b.snap / b.ev feed and the field meta,
// b.progress / b.result when authoritative (valid protocol frames, the same result as the server's simulation),
// fast-forward to `elapsed`, b.end (forced / takeover), the hidden-tab pump, the boss pool sync, phase clearing, the live
// leak count of normal fields (state().leaks, user playtest #3 item 2), the own battle stepping off screen while a
// teammate's is shown (state().mine), a battle whose numbers cannot be read (battleProgress / uniteLeft throw).
import { runeMul } from '../../shared/potential.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattleRunner, ticksPerFrameCap, REPLICA_LEAD_S, REPLICA_LEAD_MAX_S } from '../../public/js/battle/runner.js';
import { createStore, initialState } from '../../public/js/store.js';
import { errorLog, clearErrorLog } from '../../public/js/diag.js';
import * as specMod from '../../server/sim/spec.js';
import { DataSource } from '../../server/sim/simdata.js';
import { validateC2S } from '../../shared/protocol.js';
import { foldRoundDamage, unpackUnitDamage } from '../../shared/roundDamage.js';
import { validateClientResult, runHeadless } from '../../server/match/fields.js';
import { PHASE } from '../../shared/constants.js';
import { DATA, makeMatch } from './harness.js';

const DS = new DataSource(DATA, null);

function fakeNet() {
  const handlers = new Map();
  const n = {
    sent: [],
    on(t, fn) { if (!handlers.has(t)) handlers.set(t, new Set()); handlers.get(t).add(fn); return () => handlers.get(t).delete(fn); },
    emit(t, msg) { for (const fn of handlers.get(t) || []) fn({ t, ...msg }); },
    send(t, fields) { const msg = { ...fields, t }; assert.equal(validateC2S(msg), null, `invalid ${t}`); n.sent.push(msg); return true; },
    request(t, fields) { const msg = { ...fields, t, rid: 1 }; assert.equal(validateC2S(msg), null, `invalid ${t}`); n.sent.push(msg); return Promise.resolve({ t: 'ok' }); },
  };
  return n;
}

function rig({ hidden = false, spec = specMod } = {}) {
  let t = 1000;
  const frames = [];
  const intervals = [];
  const doc = { hidden, addEventListener() {} };
  const net = fakeNet();
  const store = createStore(initialState);
  const runner = createBattleRunner({
    net, store, doc,
    now: () => t,
    raf: (fn) => { frames.push(fn); return frames.length; },
    caf: () => {},
    setInterval: (fn) => { intervals.push(fn); return intervals.length; },
    clearInterval: () => {},
    loadSim: async () => ({ spec, ds: DS }),
    logger: { error() {}, warn() {}, info() {}, debug() {} },
  });
  const feed = { snaps: [], evs: [], fields: [] };
  runner.on('snap', (s) => feed.snaps.push(s));
  runner.on('ev', (e) => feed.evs.push(e));
  runner.on('field', (f) => feed.fields.push(f));
  const r = {
    runner, net, store, doc, feed,
    get t() { return t; },
    /** advance the clock by `ms` in animation frames of `step` ms (or pump intervals when hidden) */
    advance(ms, step = 1000 / 60) {
      const end = t + ms;
      while (t < end) {
        t = Math.min(end, t + step);
        if (doc.hidden) { for (const fn of intervals) fn(); continue; }
        const q = frames.splice(0);
        for (const fn of q) fn(t);
      }
    },
    async settle() { for (let i = 0; i < 50; i++) { await new Promise((res) => setImmediate(res)); const q = frames.splice(0); for (const fn of q) fn(t); } },
  };
  return r;
}

/** A real b.start of round 2 (a board with operators) from a client-combat match. */
function realStart(seed = 7301) {
  const h = makeMatch({ mode: 'coop', difficulty: 'NORMAL', humans: 1, bots: 1, seed, captureFrames: false, clientCombat: true, clients: false });
  h.autoHumans();
  h.m.start();
  h.run(() => h.m.phase === PHASE.COMBAT && h.m.round === 1);
  // round 1: the bot fights, the human (no client here) is taken over at the deadline; round 2 has a real board
  h.run(() => h.m.phase === PHASE.COMBAT && h.m.round === 2, { maxSteps: 3e6 });
  const msg = h.lastTo('p_0', 'b.start');
  h.m.dispose();
  return msg;
}

test('authoritative battle: 2× pacing, ≤ max(8, 4·speed) ticks per frame, b.snap / b.ev feed, field meta in the store, progress ~1 Hz, the server-identical result', async () => {
  const start = realStart();
  assert.ok(start && start.authoritative);
  const r = rig();
  r.net.emit('b.start', start);
  await r.settle();
  assert.equal(r.feed.fields.length, 1);
  const field = r.store.get().match.field;
  assert.equal(field.fieldId, start.fieldId);
  assert.equal(field.local, true);
  assert.equal(field.battleId, start.battleId);
  assert.ok(Array.isArray(field.units), 'unit infos (none deployed before the first tick)');
  assert.deepEqual(r.store.get().match.battle && [r.store.get().match.battle.authoritative, r.store.get().match.battle.own], [true, true]);
  const e = r.runner._entries.get(start.battleId);
  r.advance(1000);
  assert.ok(Math.abs(e.battle.tickCount - 60) <= 2, `60 ticks per real second at 2× (${e.battle.tickCount})`);
  assert.ok(r.feed.snaps.length >= 55, 'a snapshot per frame');
  const snap = r.feed.snaps[r.feed.snaps.length - 1];
  assert.equal(snap.t, 'b.snap');
  assert.equal(snap.fieldId, start.fieldId);
  assert.equal(typeof snap.gt, 'number');
  assert.ok(r.feed.evs.every((x) => x.t === 'b.ev' && Array.isArray(x.ev) && typeof x.gt === 'number'));
  const spawnedOf = () => r.feed.evs.flatMap((x) => x.ev).filter((x) => x[0] === 'spawn').map((x) => x[1]);
  assert.ok(spawnedOf().some((u) => u.side === 'ally' && /^chess_/.test(u.defId)), 'the board arrives as spawn events at the first tick');
  // a slow frame never steps more than the cap
  const before = e.battle.tickCount;
  r.advance(100, 100);
  assert.ok(e.battle.tickCount - before <= ticksPerFrameCap(2), 'cap per frame');
  // run to the end
  for (let i = 0; i < 400 && !e.done; i++) r.advance(1000, 50);
  assert.ok(e.done, 'finished');
  assert.ok(spawnedOf().some((u) => u.side === 'enemy'), 'the enemies arrive as spawn events');
  await r.settle();
  const prog = r.net.sent.filter((x) => x.t === 'b.progress');
  const secs = e.battle.time / 2;
  assert.ok(prog.length >= secs * 0.8 && prog.length <= secs + 3, `~1 progress per real second (${prog.length} over ${secs.toFixed(1)} s)`);
  assert.equal(prog[prog.length - 1].done, true);
  const res = r.net.sent.filter((x) => x.t === 'b.result');
  assert.equal(res.length, 1);
  const server = runHeadless(specMod.createBattleFromSpec(start.spec, DS, { recordEvents: false }), { players: start.spec.players.map((p) => p.playerId) }).result;
  const a = validateClientResult(start.spec, res[0].result, {});
  const b = validateClientResult(start.spec, specMod.compactResult(server), {});
  assert.ok(a.ok && b.ok);
  assert.equal(specMod.resultDigest(a.result).hash, specMod.resultDigest(b.result).hash, 'the browser result equals the server simulation');
  r.runner.dispose();
});

test('fast-forward to `elapsed` before showing; display replicas never report; b.end takeover demotes; hidden tab keeps an authoritative battle going', async () => {
  const start = realStart(7302);
  // observing a running field 20 game s in
  const r = rig();
  const nextEnemies = [{ enemyKey: 'enemy_1007_slime', count: 2 }];
  r.net.emit('b.start', { ...start, authoritative: false, watch: true, elapsed: 20, nextEnemies });
  await r.settle();
  assert.deepEqual(r.feed.fields[0].nextEnemies, nextEnemies, 'the followed player\'s enemies reach the field on screen (the 敌方情报 tab of a spectator)');
  const e = r.runner._entries.get(start.battleId);
  assert.ok(e.battle.time >= 19.8, `caught up to the field clock (${e.battle.time})`);
  assert.equal(r.feed.fields.length, 1, 'shown once, after the catch-up');
  r.advance(3000);
  assert.equal(r.net.sent.length, 0, 'a display replica never reports');
  // the same battleId again (e.g. back from watching): no rebuild
  r.net.emit('b.start', { ...start, authoritative: false, watch: true, elapsed: 30 });
  await r.settle();
  assert.equal(r.runner._entries.get(start.battleId), e);
  r.runner.dispose();

  // authoritative, then the server takes the field over
  const r2 = rig();
  r2.net.emit('b.start', start);
  await r2.settle();
  r2.advance(1500);
  r2.net.emit('b.end', { battleId: start.battleId, fieldId: start.fieldId, reason: 'takeover' });
  const n = r2.net.sent.length;
  for (let i = 0; i < 200; i++) r2.advance(1000, 50);
  assert.equal(r2.net.sent.length, n, 'no more reports after a takeover');
  r2.runner.dispose();

  // hidden tab: the interval pump advances the authoritative battle without rendering
  const r3 = rig({ hidden: true });
  r3.net.emit('b.start', start);
  await r3.settle();
  const e3 = r3.runner._entries.get(start.battleId);
  const snaps = r3.feed.snaps.length;
  r3.advance(2000, 1000);
  assert.ok(e3.battle.tickCount >= 110, `pumped while hidden (${e3.battle.tickCount})`);
  assert.equal(r3.feed.snaps.length, snaps, 'nothing rendered while hidden');
  r3.runner.dispose();
});

test('watching a teammate while the own battle runs (maintainer decision 2026-10-25): the own battle steps off screen, reports its server-identical result, state().mine says it ended; back home shows it', async () => {
  const start = realStart(7303);
  const r = rig();
  r.net.emit('b.start', start);
  await r.settle();
  const own = r.runner._entries.get(start.battleId);
  r.advance(1500);
  assert.deepEqual(r.store.get().match.battle.mine, { battleId: start.battleId, fieldId: start.fieldId, kind: start.kind, done: false });
  // 前往查看: the teammate's field (the same spec under another battle, 1.5 game s in)
  const watched = { ...start, battleId: `${start.battleId}w`, fieldId: 'n:mate', authoritative: false, watch: true, elapsed: 1.5 };
  r.net.emit('b.start', watched);
  await r.settle();
  assert.equal(r.store.get().match.field.fieldId, 'n:mate', 'the teammate\'s field on screen');
  const snaps = r.feed.snaps.length;
  const ticks = own.battle.tickCount;
  r.advance(2000);
  assert.ok(own.battle.tickCount - ticks >= 110, `the own battle keeps its clock off screen (${own.battle.tickCount - ticks} ticks in 2 s)`);
  assert.ok(r.feed.snaps.slice(snaps).every((x) => x.fieldId === 'n:mate'), 'only the field on screen is rendered');
  for (let i = 0; i < 400 && !own.done; i++) r.advance(1000, 50);
  assert.ok(own.done, 'the own battle finished off screen');
  await r.settle();
  const st = r.store.get().match.battle;
  assert.deepEqual([st.fieldId, st.watch, st.mine.fieldId, st.mine.done], ['n:mate', true, start.fieldId, true], 'state().mine: the own battle ended while the teammate is shown');
  const res = r.net.sent.filter((x) => x.t === 'b.result');
  assert.deepEqual(res.map((x) => x.battleId), [start.battleId], 'only the own battle reports');
  const server = runHeadless(specMod.createBattleFromSpec(start.spec, DS, { recordEvents: false }), { players: start.spec.players.map((p) => p.playerId) }).result;
  const a = validateClientResult(start.spec, res[0].result, {});
  const b = validateClientResult(start.spec, specMod.compactResult(server), {});
  assert.ok(a.ok && b.ok);
  assert.equal(specMod.resultDigest(a.result).hash, specMod.resultDigest(b.result).hash, 'stepped off screen, the result equals the server simulation');
  // 返回战场: the server sends the own field again — the same battle is shown, finished
  r.net.emit('b.start', { ...start, authoritative: false, done: true });
  await r.settle();
  assert.equal(r.store.get().match.field.fieldId, start.fieldId);
  assert.equal(r.runner._entries.get(start.battleId), own, 'no rebuild');
  assert.equal(r.net.sent.filter((x) => x.t === 'b.result').length, 1);
  r.runner.dispose();
});

test('b.end forced ends the local battle and reports at once; a new prep clears every battle', async () => {
  const start = realStart(7303);
  const r = rig();
  r.net.emit('b.start', start);
  await r.settle();
  r.advance(2000);
  r.net.emit('b.end', { battleId: start.battleId, fieldId: start.fieldId, reason: 'forced' });
  await r.settle();
  const res = r.net.sent.filter((x) => x.t === 'b.result');
  assert.equal(res.length, 1);
  assert.equal(res[0].result.reason, 'forced');
  r.store.patch('match', { public: { phase: 'SETTLE' } });
  assert.equal(r.runner._entries.size, 1, 'the finished field stays on screen through SETTLE');
  r.store.patch('match', { public: { phase: 'PREP' } });
  assert.equal(r.runner._entries.size, 0);
  assert.equal(r.store.get().match.battle, null);
  r.runner.dispose();
});

test('boss field: the local pool follows b.pool (server hp − unacknowledged local damage); progress carries bossDmg / by / leaks at 4 Hz', async () => {
  const h = makeMatch({ mode: 'solo', difficulty: 'FUNNY', humans: 1, seed: 7304, captureFrames: false, clientCombat: true, clients: false });
  h.autoHumans();
  h.m.start();
  h.run(() => h.ended != null || h.m.phase === PHASE.FINAL_ASSAULT, { maxSteps: 5e6 });
  if (h.m.phase !== PHASE.FINAL_ASSAULT) { h.m.dispose(); return; } // (the seed did not reach the boss round)
  const start = h.lastTo('p_0', 'b.start');
  h.m.dispose();
  assert.equal(start.kind, 'boss');
  const r = rig();
  r.net.emit('b.start', start);
  await r.settle();
  const e = r.runner._entries.get(start.battleId);
  const pool = e.battle.sharedBoss;
  // the pool's cumulative damage at the instant of each report (damage dealt after the last report of the window is
  // reported by the next one)
  const cumAtSend = [];
  const send = r.net.send;
  r.net.send = (t, fields) => { if (t === 'b.progress') cumAtSend.push(pool.cum); return send(t, fields); };
  r.advance(3000);
  const first = r.net.sent.filter((x) => x.t === 'b.progress');
  assert.ok(first.length >= 10 && first.length <= 14, `4 Hz (${first.length} in 3 s)`);
  // how soon the operators reach the leader depends on the board the autoplayed match built
  for (let i = 0; i < 30 && !(pool.cum > 0); i++) r.advance(1000);
  assert.ok(pool.cum > 0, 'local damage to the pool');
  const prog = r.net.sent.filter((x) => x.t === 'b.progress');
  const last = prog[prog.length - 1];
  assert.equal(last.bossDmg, cumAtSend[cumAtSend.length - 1]);
  assert.ok(last.bossDmg <= pool.cum);
  assert.ok(last.by && typeof last.by === 'object');
  assert.equal(typeof last.leaks, 'number');
  // the per-player split of the leak LP (the server holds the result's leaked lists to it, Match._bossLeaksAgree): the
  // leaks of every player of the field, never more than the field's LP cost (leader effects make up the rest)
  assert.ok(last.leaksBy && typeof last.leaksBy === 'object', 'boss progress carries leaksBy');
  assert.deepEqual(Object.keys(last.leaksBy).sort(), start.spec.players.map((p) => p.playerId).sort());
  assert.ok(Object.values(last.leaksBy).every((n) => Number.isFinite(n) && n >= 0));
  assert.ok(Object.values(last.leaksBy).reduce((a, b) => a + b, 0) <= last.leaks + 1e-9);
  r.net.emit('b.pool', { hp: pool.maxHp * 0.5, max: pool.maxHp, teamLp: 20, acked: { [start.fieldId]: pool.cum } });
  assert.ok(Math.abs(pool.hp - pool.maxHp * 0.5) < 1e-6, 'server hp when everything is acknowledged');
  r.runner.dispose();
});

test('a boss pair partner\'s display replica runs no more than REPLICA_LEAD_MAX_S ahead of its authority (b.pool gt); an authority on time never holds it; a server-run field lifts the cap', async () => {
  // the 8-player report of the round damage panel's #1 flipping (docs/rules/ui.md 「라운드 대미지 패널」): on the server
  // clock alone the partner's replica ran seconds ahead of a lagging authority and showed a fight that had not happened
  const h = makeMatch({ mode: 'coop', difficulty: 'FUNNY', humans: 1, bots: 3, seed: 7310, captureFrames: false, clientCombat: true, clients: false });
  h.autoHumans();
  h.m.start();
  h.run(() => h.ended != null || h.m.phase === PHASE.FINAL_ASSAULT, { maxSteps: 5e6 });
  assert.equal(h.m.phase, PHASE.FINAL_ASSAULT, 'the seed reaches the Final Assault');
  const own = h.lastTo('p_0', 'b.start');
  h.m.dispose();
  assert.equal(own.kind, 'boss');
  const replica = { ...own, authoritative: false, elapsed: 0 };
  const pool = (gt) => ({ hp: own.spec.boss.poolHp, max: own.spec.boss.poolMax, teamLp: 20, acked: { [own.fieldId]: 0 }, gt });
  const r = rig();
  r.net.emit('b.pool', pool({ [own.fieldId]: 1 }));
  r.net.emit('b.start', replica);
  await r.settle();
  const e = r.runner._entries.get(own.battleId);
  assert.ok(e && e.battle, 'the replica is built');
  // the authority reported 1 game s and then nothing: 4 s of wall clock (8 game s at 2×) later the replica stands at
  // 1 + REPLICA_LEAD_MAX_S, not at the server clock
  r.advance(4000);
  assert.ok(Math.abs(e.battle.time - (1 + REPLICA_LEAD_MAX_S)) < 0.1, `held at the authority's time + the lead (${e.battle.time})`);
  // an authority on time: its reports follow the field clock (gt ≈ the clock, a report about every 0.5 game s, older by
  // the round trip) — the replica keeps the clock and is never held
  const t0 = r.t - (e.battle.time / e.speed) * 1000;
  e.t0 = t0;
  for (let i = 0; i < 16; i++) {
    const clockGs = ((r.t - t0) / 1000) * e.speed;
    r.net.emit('b.pool', pool({ [own.fieldId]: Math.max(0, clockGs - 0.6) }));
    const before = e.battle.time;
    r.advance(250);
    assert.ok(e.battle.time - before > 0.45, `not held while the authority keeps up (${before} → ${e.battle.time})`);
  }
  assert.ok(REPLICA_LEAD_S > 0.6 + 0.5, 'the lead covers a report\'s age and interval');
  // the field went to the server (no gt for it): the replica follows the server clock again
  r.net.emit('b.pool', pool({}));
  const at = e.battle.time;
  r.advance(2000);
  assert.ok(e.battle.time - at > 3.8, `cap lifted for a server-run field (${at} → ${e.battle.time})`);
  r.runner.dispose();

  // the authority itself ignores gt
  const r2 = rig();
  r2.net.emit('b.pool', pool({ [own.fieldId]: 0 }));
  r2.net.emit('b.start', own);
  await r2.settle();
  const a = r2.runner._entries.get(own.battleId);
  r2.advance(3000);
  assert.ok(a.battle.time > 5.5, `an authority keeps its own clock (${a.battle.time})`);
  r2.runner.dispose();
});

test('a boss pair\'s round damage panel (maintainer decision 2026-12-30): the authority reports its partner\'s units (b.progress units), and the partner\'s ownDamage shows the rows the server sends on (b.unitDmg), not its replica\'s', async () => {
  const h = makeMatch({ mode: 'coop', difficulty: 'FUNNY', humans: 1, bots: 3, seed: 7310, captureFrames: false, clientCombat: true, clients: false });
  h.autoHumans();
  h.m.start();
  h.run(() => h.ended != null || h.m.phase === PHASE.FINAL_ASSAULT, { maxSteps: 5e6 });
  assert.equal(h.m.phase, PHASE.FINAL_ASSAULT, 'the seed reaches the Final Assault');
  const own = h.lastTo('p_0', 'b.start');
  const mate = own.spec.players.map((p) => p.playerId).find((id) => id !== 'p_0');
  const board = [...h.m.players.get(mate).board.values()];
  h.m.dispose();
  const auth = rig();
  auth.store.patch('me', { playerId: 'p_0' });
  auth.net.emit('b.start', own);
  await auth.settle();
  const at = [];
  for (let i = 0; i < 80; i++) {
    const n = auth.net.sent.length;
    auth.advance(100);
    if (auth.net.sent.slice(n).some((x) => x.units)) at.push(auth.t);
  }
  const reports = auth.net.sent.filter((x) => x.t === 'b.progress' && x.units);
  assert.ok(reports.length >= 4, `the partner's units are reported (${reports.length})`);
  assert.ok(reports.every((x) => Object.keys(x.units).join() === mate), 'the partner\'s only: the authority reads its own');
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= 500, `at most every 0.5 s (${at[i] - at[i - 1]} ms)`);
  assert.equal(auth.runner.ownDamage('p_0').pairs, null, 'the authority\'s panel reads its own battle');
  // the last report always carries them, and folds to what the settlement folds from the b.result
  auth.net.emit('b.end', { battleId: own.battleId, fieldId: own.fieldId, reason: 'forced' });
  const last = auth.net.sent.filter((x) => x.t === 'b.progress').at(-1);
  const result = auth.net.sent.find((x) => x.t === 'b.result').result;
  const rows = foldRoundDamage(board, unpackUnitDamage(last.units[mate]));
  assert.ok(rows.length && rows[0][1] > 0, 'the partner dealt damage');
  assert.deepEqual(rows, foldRoundDamage(board, result.perPlayer[mate].unitStats), 'the last report = the settled numbers');
  auth.runner.dispose();

  const r = rig();
  r.store.patch('me', { playerId: mate });
  r.net.emit('b.start', { ...own, authoritative: false });
  await r.settle();
  r.advance(1000);
  assert.equal(r.runner.ownDamage(mate).pairs, null, 'no rows yet, or an authority whose page sends none: its own replica');
  r.net.emit('b.unitDmg', { battleId: 'another', units: [[1, 1, 0, 0, 0, 0, 0]] });
  assert.equal(r.runner.ownDamage(mate).pairs, null);
  r.net.emit('b.unitDmg', { battleId: own.battleId, units: rows });
  assert.deepEqual(r.runner.ownDamage(mate).pairs, rows);
  // the partner takes the field over: its own battle is the one that counts
  r.net.emit('b.start', { ...own, authoritative: true });
  await r.settle();
  assert.equal(r.runner.ownDamage(mate).pairs, null);
  r.runner.dispose();
});

test('the own battle steps off screen as a display replica too: taken over by the server while a teammate is watched, and a boss pair partner watching the other pair', async () => {
  // it stood still: the round damage panel kept the numbers of that moment until the settlement (docs/rules/ui.md
  // 「라운드 대미지 패널」)
  const start = realStart(7303);
  const other = { ...start, battleId: `${start.battleId}w`, fieldId: 'n:mate', authoritative: false, watch: true, elapsed: 0 };
  for (const [label, own, takeover] of [['takeover', start, true], ['partner', { ...start, authoritative: false }, false]]) {
    const r = rig();
    r.net.emit('b.start', own);
    await r.settle();
    r.advance(1000);
    r.net.emit('b.start', other);
    await r.settle();
    if (takeover) r.net.emit('b.end', { battleId: start.battleId, fieldId: start.fieldId, reason: 'takeover' });
    const e = r.runner._entries.get(start.battleId);
    const at = e.battle.time;
    const sent = r.net.sent.length;
    r.advance(2000);
    assert.ok(e.battle.time - at > 3.8, `${label}: the battle ownDamage reads stood still off screen (${at} → ${e.battle.time})`);
    assert.equal(r.runner.ownDamage('p_0').battleId, start.battleId);
    assert.ok(!r.net.sent.slice(sent).some((x) => x.battleId === start.battleId), `${label}: a replica never reports`);
    assert.equal(r.store.get().match.field.fieldId, 'n:mate', `${label}: the view stays`);
    r.runner.dispose();
  }
});

test('watching the other pair\'s boss field (maintainer decision 2026-11-20): the server lets a fighting player watch it, the own boss battle steps off screen to its end and reports the server-identical result; back home shows it', async () => {
  const h = makeMatch({ mode: 'coop', difficulty: 'FUNNY', humans: 1, bots: 3, seed: 7310, captureFrames: false, clientCombat: true, clients: false });
  h.autoHumans();
  h.m.start();
  h.run(() => h.ended != null || h.m.phase === PHASE.FINAL_ASSAULT, { maxSteps: 5e6 });
  assert.equal(h.m.phase, PHASE.FINAL_ASSAULT, 'the seed reaches the Final Assault');
  const start = h.lastTo('p_0', 'b.start');
  assert.deepEqual([start.kind, start.authoritative, start.watch], ['boss', true, false], 'p_0 simulates its own pair field');
  const other = h.m.fields.find((f) => !f.players.includes('p_0'));
  assert.ok(other && other.kind === 'boss', 'the other pair\'s field');
  // the real g.watch path (Match._watchClient): no 'other group hidden' any more
  assert.deepEqual(h.m.handle('p_0', { t: 'g.watch', fieldId: other.fieldId }), { ok: true });
  assert.equal(h.m.watchers.get('p_0'), other.fieldId);
  const watched = h.lastTo('p_0', 'b.start');
  assert.deepEqual([watched.fieldId, watched.authoritative, watched.watch], [other.fieldId, false, true], 'a display replica of the other pair\'s field');
  assert.equal(h.m.fields.find((f) => f.fieldId === start.fieldId).authority, 'p_0', 'the own field keeps its authority');
  h.m.dispose();
  const r = rig();
  r.net.emit('b.start', start);
  await r.settle();
  const own = r.runner._entries.get(start.battleId);
  r.advance(1500);
  r.net.emit('b.start', watched);
  await r.settle();
  assert.equal(r.store.get().match.field.fieldId, other.fieldId, 'the other pair\'s field on screen');
  const snaps = r.feed.snaps.length;
  const ticks = own.battle.tickCount;
  r.advance(2000);
  assert.ok(own.battle.tickCount - ticks >= 110, `the own boss battle keeps its clock off screen (${own.battle.tickCount - ticks} ticks in 2 s)`);
  assert.ok(r.feed.snaps.slice(snaps).every((x) => x.fieldId === other.fieldId), 'only the field on screen is rendered');
  assert.ok(r.net.sent.some((x) => x.t === 'b.progress' && x.battleId === start.battleId), 'the own boss field keeps reporting');
  assert.ok(!r.net.sent.some((x) => x.t === 'b.progress' && x.battleId === watched.battleId), 'the replica never reports');
  for (let i = 0; i < 1200 && !own.done; i++) r.advance(1000, 50);
  assert.ok(own.done, 'the own boss battle finished off screen');
  await r.settle();
  const st = r.store.get().match.battle;
  assert.deepEqual([st.fieldId, st.watch, st.mine.fieldId, st.mine.done], [other.fieldId, true, start.fieldId, true], 'state().mine: the own battle ended while the other pair is shown');
  const res = r.net.sent.filter((x) => x.t === 'b.result');
  assert.deepEqual(res.map((x) => x.battleId), [start.battleId], 'only the own battle reports');
  // the server's simulation of the same spec (no b.pool came in either run: the local pool alone)
  const server = runHeadless(specMod.createBattleFromSpec(start.spec, DS, { recordEvents: false }), { players: start.spec.players.map((p) => p.playerId) }).result;
  const a = validateClientResult(start.spec, res[0].result, {});
  const b = validateClientResult(start.spec, specMod.compactResult(server), {});
  assert.ok(a.ok && b.ok);
  assert.equal(specMod.resultDigest(a.result).hash, specMod.resultDigest(b.result).hash, 'stepped off screen, the result equals the server simulation');
  // 返回战场: the server sends the own field again — the same battle is shown, finished
  r.net.emit('b.start', { ...start, authoritative: false, done: true });
  await r.settle();
  assert.equal(r.store.get().match.field.fieldId, start.fieldId);
  assert.equal(r.runner._entries.get(start.battleId), own, 'no rebuild');
  r.runner.dispose();
});

/** A fake net whose b.result requests follow a script: 'ok' | 'lost' (DISCONNECTED) | 'offline' | 'timeout' | 'refused'. */
function scriptResults(r, script) {
  r.net.request = (t, fields) => {
    const msg = { ...fields, t, rid: 1 };
    assert.equal(validateC2S(msg), null, `invalid ${t}`);
    r.net.sent.push(msg);
    const mode = script.shift() || 'ok';
    if (mode === 'ok') return Promise.resolve({ t: 'ok' });
    const code = { lost: 'DISCONNECTED', offline: 'OFFLINE', timeout: 'TIMEOUT', refused: 'WRONG_PHASE' }[mode];
    return Promise.reject(Object.assign(new Error(code), { code }));
  };
}

test('a b.result lost with the socket is sent again when the session resumes and on an authoritative b.start of the finished battle; a refusal is final', async () => {
  const start = realStart(7305);
  const results = (r) => r.net.sent.filter((x) => x.t === 'b.result');
  const warn = console.warn;
  console.warn = () => {};
  try {
    // DISCONNECTED around the end of the battle
    const r = rig();
    scriptResults(r, ['lost']);
    r.net.emit('b.start', start);
    await r.settle();
    r.advance(1500);
    r.net.emit('b.end', { battleId: start.battleId, fieldId: start.fieldId, reason: 'forced' });
    await r.settle();
    const e = r.runner._entries.get(start.battleId);
    assert.equal(results(r).length, 1);
    assert.equal(e.delivery, 'undelivered');
    r.net.emit('status', { status: 'reconnecting' });
    await r.settle();
    assert.equal(results(r).length, 1, 'not while reconnecting');
    r.net.emit('status', { status: 'online' });
    await r.settle();
    assert.equal(results(r).length, 2, 're-sent on resume');
    assert.deepEqual(results(r)[1].result, results(r)[0].result, 'the same result');
    assert.equal(results(r)[1].battleId, start.battleId);
    assert.equal(e.delivery, 'delivered');
    r.net.emit('status', { status: 'online' });
    await r.settle();
    assert.equal(results(r).length, 2, 'a delivered result is not sent again on resume');
    // the server resyncs the finished field as still waiting for its authority's result: sent again
    r.net.emit('b.start', { ...start, authoritative: true, elapsed: 3 });
    await r.settle();
    assert.equal(results(r).length, 3);
    assert.equal(r.runner._entries.get(start.battleId), e, 'no rebuild');
    // a display resend does not
    r.net.emit('b.start', { ...start, authoritative: false, watch: false, elapsed: 3 });
    await r.settle();
    assert.equal(results(r).length, 3);
    r.runner.dispose();

    // two timeouts (retried once) → undelivered; OFFLINE → undelivered; both go out on resume
    const r2 = rig();
    scriptResults(r2, ['timeout', 'timeout']);
    r2.net.emit('b.start', start);
    await r2.settle();
    r2.net.emit('b.end', { battleId: start.battleId, fieldId: start.fieldId, reason: 'forced' });
    await r2.settle();
    assert.equal(results(r2).length, 2, 'one retry on a timeout');
    assert.equal(r2.runner._entries.get(start.battleId).delivery, 'undelivered');
    r2.net.emit('status', { status: 'online' });
    await r2.settle();
    assert.equal(results(r2).length, 3);
    r2.runner.dispose();

    // the server answered with a refusal (stale battle, match over): never sent again
    const r3 = rig();
    scriptResults(r3, ['refused']);
    r3.net.emit('b.start', start);
    await r3.settle();
    r3.net.emit('b.end', { battleId: start.battleId, fieldId: start.fieldId, reason: 'forced' });
    await r3.settle();
    r3.net.emit('status', { status: 'online' });
    await r3.settle();
    assert.equal(results(r3).length, 1);
    r3.runner.dispose();
  } finally {
    console.warn = warn;
  }
});

test('solo pause: m.public.paused freezes every local battle clock (no ticks, no reports); resume continues where it stopped', async () => {
  const start = realStart(7306);
  const r = rig();
  r.store.patch('match', { public: { phase: 'COMBAT', paused: false } });
  r.net.emit('b.start', start);
  await r.settle();
  const e = r.runner._entries.get(start.battleId);
  r.advance(1000);
  const t1 = e.battle.tickCount;
  assert.ok(Math.abs(t1 - 60) <= 2, `running (${t1})`);
  r.store.patch('match', { public: { phase: 'COMBAT', paused: true } });
  assert.equal(r.runner.state().paused, true);
  assert.equal(r.store.get().match.battle.paused, true, 'published for the HUD');
  const reports = r.net.sent.length;
  r.advance(5000);
  assert.equal(e.battle.tickCount, t1, 'no tick while paused');
  assert.equal(r.net.sent.length, reports, 'no report while paused');
  // a resend while paused (reconnect) keeps the clock frozen
  r.net.emit('b.start', { ...start, elapsed: t1 / 30 });
  await r.settle();
  r.advance(1000);
  assert.equal(e.battle.tickCount, t1);
  r.store.patch('match', { public: { phase: 'COMBAT', paused: false } });
  assert.equal(r.runner.state().paused, false);
  r.advance(1000);
  assert.ok(Math.abs(e.battle.tickCount - (t1 + 60)) <= 2, `resumed on the same clock, no catch-up burst (${e.battle.tickCount})`);
  r.runner.dispose();
});

/** realStart() with an empty board: every enemy of the wave walks into the blue gate. */
function leakingStart(seed = 7307) {
  const start = realStart(seed);
  const spec = JSON.parse(JSON.stringify(start.spec));
  for (const p of spec.players) p.units = [];
  return { ...start, spec };
}

test('live leaks (user playtest #3 item 2): state().leaks carries the own field\'s counted leaks as they happen — authoritative or display — published in the frame of each leak; the settle rule\'s count at the end', async () => {
  const start = leakingStart();
  const r = rig();
  const seen = [];
  r.store.subscribe((s, prev) => {
    const n = s.match.battle && s.match.battle.leaks ? s.match.battle.leaks[start.fieldId] : undefined;
    const was = prev.match.battle && prev.match.battle.leaks ? prev.match.battle.leaks[start.fieldId] : undefined;
    if (n !== was && n !== undefined) seen.push(n);
  });
  r.net.emit('b.start', start);
  await r.settle();
  const e = r.runner._entries.get(start.battleId);
  assert.deepEqual(r.store.get().match.battle.leaks, { [start.fieldId]: 0 }, 'published with the field, 0 before any leak');
  // step frame by frame: whenever the battle recorded a counted leak, the store has it after that same frame
  for (let i = 0; i < 200 * 60 && !e.done; i++) {
    r.advance(1000 / 60);
    const now = specMod.battleProgress(e.battle).leaks;
    assert.equal(r.store.get().match.battle.leaks[start.fieldId], now, `frame ${i}: the store follows the battle`);
  }
  assert.ok(e.done, 'finished');
  const res = e.battle.result();
  const counted = Object.values(res.perPlayer).reduce((n, pp) => n + pp.leaked.filter((l) => l && l.counted !== false).length, 0);
  assert.ok(counted >= 3, `the empty board leaks (${counted})`);
  assert.equal(r.store.get().match.battle.leaks[start.fieldId], counted, 'the settle rule\'s count (Match.settle: counted !== false)');
  assert.equal(seen[seen.length - 1], counted, 'the last publish carries the final count');
  assert.ok(seen.every((n, i) => i === 0 || n > seen[i - 1]), `one publish per new count, increasing (${seen})`);
  r.runner.dispose();

  // a display replica of the own field (the server simulates it: reconnect after a takeover) counts the same
  const r2 = rig();
  r2.net.emit('b.start', { ...start, authoritative: false, watch: false, elapsed: 30 });
  await r2.settle();
  const e2 = r2.runner._entries.get(start.battleId);
  assert.equal(r2.store.get().match.battle.leaks[start.fieldId], specMod.battleProgress(e2.battle).leaks, 'counted during the silent catch-up');
  for (let i = 0; i < 200 && !e2.done; i++) r2.advance(1000, 50);
  assert.equal(r2.store.get().match.battle.leaks[start.fieldId], counted);
  assert.equal(r2.net.sent.length, 0, 'still never reports');
  // the round moves on: the next prep drops the battles and their counts
  r2.store.patch('match', { public: { phase: 'SETTLE' } });
  assert.equal(r2.store.get().match.battle.leaks[start.fieldId], counted, 'kept through SETTLE (the top bar resets on the settled m.private)');
  r2.store.patch('match', { public: { phase: 'PREP' } });
  assert.equal(r2.store.get().match.battle, null);
  r2.runner.dispose();
});

test('live leaks: a boss field is not counted (the merged team LP moves through b.pool); b.end forced publishes the final count', async () => {
  const start = leakingStart(7308);
  const r = rig();
  r.net.emit('b.start', start);
  await r.settle();
  r.advance(1500);
  r.net.emit('b.end', { battleId: start.battleId, fieldId: start.fieldId, reason: 'timeout' });
  await r.settle();
  const e = r.runner._entries.get(start.battleId);
  assert.ok(e.done);
  const res = e.battle.result();
  const counted = Object.values(res.perPlayer).reduce((n, pp) => n + pp.leaked.filter((l) => l && l.counted !== false).length, 0);
  assert.equal(r.store.get().match.battle.leaks[start.fieldId], counted, 'timeout leaks (the enemies left on the field) are counted at once');
  r.runner.dispose();
  const r2 = rig();
  r2.net.emit('b.start', { ...start, kind: 'boss', fieldId: 'b1', battleId: `${start.battleId}x` });
  await r2.settle();
  assert.deepEqual(r2.store.get().match.battle.leaks, {}, 'only normal fields');
  r2.runner.dispose();
});

test('live unit stats (user playtest #4 item 7): unitStats(id) reads the battle on screen — the sim\'s last computed stats, never unit.s (no recompute from the UI)', async () => {
  const start = realStart(7305);
  const r = rig();
  r.net.emit('b.start', start);
  await r.settle();
  const e = r.runner._entries.get(start.battleId);
  r.advance(2000);
  const ally = e.battle.allyUnits.find((u) => u.alive && u.deployed && u.kind === 'op');
  assert.ok(ally, 'a deployed operator');
  // a trap on the lazy getter: reading the live stats must not recompute them (it would move the sim's floats)
  const s = ally._s;
  Object.defineProperty(ally, 's', { configurable: true, get() { throw new Error('unit.s read by the UI'); } });
  const got = r.runner.unitStats(ally.id);
  delete ally.s;
  assert.ok(got, 'the unit of the battle on screen');
  assert.equal(got.id, ally.id);
  assert.equal(got.uid, ally.uid);
  assert.equal(got.defId, ally.defId);
  assert.equal(got.atk, Math.round(s.atk));
  assert.equal(got.maxHp, Math.round(s.maxHp));
  assert.equal(got.def, Math.round(s.def));
  assert.equal(got.interval, Math.round(s.interval * 100) / 100);
  assert.equal(got.blockCnt, s.blockCnt);
  assert.equal(got.hp, Math.round(ally.hp));
  // the unit's own numbers: its base with its 练度 (0.2.2: the match states 精英2 Lv.60 by default — ×1.1)
  assert.equal(ally.cultivate, 3);
  assert.equal(got.base.atk, runeMul(ally.base.atk, ally.cultMul.atk));
  assert.equal(got.base.maxHp, runeMul(ally.base.maxHp, ally.cultMul.hp));
  assert.equal(r.runner.unitStats(ally.id, start.fieldId)?.id, ally.id, 'on the named field');
  assert.equal(r.runner.unitStats(ally.id, 'n:someone_else'), null, 'another field: nothing');
  assert.equal(r.runner.unitStats(999999), null, 'unknown unit');
  // an own board piece's card left open into the battle: its unit by uid and owner
  assert.equal(r.runner.unitIdOf(ally.uid, ally.ownerId), ally.id);
  assert.equal(r.runner.unitIdOf(ally.uid, ally.ownerId, start.fieldId), ally.id);
  assert.equal(r.runner.unitIdOf(ally.uid, 'someone_else'), null, 'another player\'s piece');
  assert.equal(r.runner.unitIdOf(ally.uid, ally.ownerId, 'n:someone_else'), null, 'another field');
  assert.equal(r.runner.unitIdOf(null, ally.ownerId), null);
  assert.equal(r.runner.unitStats('x'), null);
  // a teammate's bond popup reads the owner's operators with their equipment (a 变形同构体 wearer is a member of the bond
  // it grants: test/ui/morph-bonds.test.js); an operator without items keeps the plain shape
  const saved = ally.items;
  ally.items = ['chess_item_6_09_e_a', 'chess_item_1_01_e_a'];
  const op = r.runner.ownerOps(ally.ownerId, start.fieldId).find((o) => o.defId === ally.defId);
  assert.deepEqual(op, { kind: 'op', ownerId: ally.ownerId, defId: ally.defId, items: ['chess_item_6_09_e_a', 'chess_item_1_01_e_a'] });
  ally.items = [];
  assert.deepEqual(r.runner.ownerOps(ally.ownerId, start.fieldId).find((o) => o.defId === ally.defId), { kind: 'op', ownerId: ally.ownerId, defId: ally.defId });
  ally.items = saved;
  assert.deepEqual(r.runner.ownerOps(ally.ownerId, 'n:someone_else'), [], 'another field');
  // enemies too, once one is out
  for (let i = 0; i < 60 && !e.battle.enemies.some((x) => x.alive); i++) r.advance(500, 50);
  const foe = e.battle.enemies.find((x) => x.alive);
  if (foe) {
    const fs = r.runner.unitStats(foe.id);
    assert.ok(fs && fs.maxHp > 0 && fs.base.maxHp > 0, 'an enemy\'s live stats');
    assert.equal(fs.moveSpeed, Math.round((foe._s || foe.base).moveSpeed * 100) / 100);
  }
  r.runner.clear();
  assert.equal(r.runner.unitStats(ally.id), null, 'nothing on screen after the battles were dropped');
  assert.equal(r.runner.unitIdOf(ally.uid, ally.ownerId), null);
  r.runner.dispose();
});

/** What the runner told the error log: [detail, count] of its entries. */
const toldByRunner = () => errorLog().filter((x) => x.source === 'runner').map((x) => [x.detail, x.count]);

test('battleProgress throws: the frames go on and the battle still ends with its b.result; each place is told once per battle', async (t) => {
  t.mock.method(console, 'warn', () => {});
  clearErrorLog();
  const start = realStart(7309);
  let calls = 0;
  const r = rig({ spec: { ...specMod, battleProgress() { calls++; throw new Error('no progress'); } } });
  r.net.emit('b.start', start);
  await r.settle();
  const e = r.runner._entries.get(start.battleId);
  assert.ok(e, 'the battle was built and shown');
  const snaps = r.feed.snaps.length;
  const why = 'runner.js progress() must not throw: frame() then never schedules the next one and the field stands still (docs/rules/sim.md 「진행 보고가 끊긴 담당 브라우저」)';
  assert.doesNotThrow(() => r.advance(3000), why);
  assert.ok(calls >= 3, `the reports were tried (${calls})`);
  assert.ok(r.feed.snaps.length - snaps >= 170, `${r.feed.snaps.length - snaps} frames in 3 s — ${why}`);
  for (let i = 0; i < 400 && !e.done; i++) r.advance(1000, 50);
  assert.ok(e.done, 'finished');
  await r.settle();
  assert.deepEqual(r.net.sent.map((x) => x.t), ['b.result'], 'no report, the result all the same');
  assert.equal(r.store.get().match.battle.done, true, 'the end is published');
  assert.deepEqual(toldByRunner().sort(), [['battle progress failed', 1], ['leak count failed', 1]]);
  r.runner.dispose();
  clearErrorLog();
});

test('uniteLeft throws: the 联防 field keeps its frames and its last count, told once', async (t) => {
  t.mock.method(console, 'warn', () => {});
  clearErrorLog();
  const start = realStart(7309);
  let calls = 0;
  const r = rig({ spec: { ...specMod, uniteLeft() { calls++; throw new Error('no count'); } } });
  r.net.emit('b.start', { ...start, kind: 'unite', fieldId: 'u1', authoritative: false });
  await r.settle();
  const snaps = r.feed.snaps.length;
  // (a spawn moves the count's mark: the read is tried again)
  for (let i = 0; i < 60 && calls < 3; i++) r.advance(1000, 50);
  assert.ok(calls >= 3, `the count was read again (${calls})`);
  assert.ok(r.feed.snaps.length > snaps, 'the frames go on');
  assert.equal(r.runner.state().uniteLeft, null, 'the last count (none yet)');
  assert.deepEqual(toldByRunner(), [['unite left count failed', 1]]);
  r.runner.dispose();
  clearErrorLog();
});
