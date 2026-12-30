// test/loop-lag.test.js — the `[lag]` log line (server/loop-lag.js): when a second is logged, what the line says, and
// that the server's AI work on the real match path names itself in it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../server/index.js';
import { LagMonitor, lagThreshold, timeWork } from '../server/loop-lag.js';
import { RealScheduler } from '../server/match/scheduler.js';
import { makeMatch } from './match/harness.js';

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const spin = (ms) => { const t = performance.now(); while (performance.now() - t < ms); };
const parse = (line) => { assert.match(line, /^\[lag\] \{/); return JSON.parse(line.slice(6)); };

/** A monitor on a hand-driven clock: `second(late)` plays one second of samples, the first of them `late` ms late. */
function driven(thresholdMs = 30) {
  const lines = [];
  const c = { t: 0, busy: 0, cpu: 0 };
  const mon = new LagMonitor({ log: { info: (l) => lines.push(l) }, thresholdMs, now: () => c.t, busyMs: () => c.busy, cpuMs: () => c.cpu });
  const second = (late = 0, { busy = 0, cpu = 0, work = null } = {}) => {
    c.busy += busy; c.cpu += cpu;
    if (work) mon.work.set(work[0], { ms: work[1], rooms: new Set([work[2]]) });
    const end = c.t + 1000;
    c.t += 20 + late; mon.sample();
    while (c.t < end) { c.t += 20; mon.sample(); }
  };
  return { mon, lines, second };
}

test('SP_LAG_LOG_MS: 30 by default, a number, or off', () => {
  assert.equal(lagThreshold({}), 30);
  assert.equal(lagThreshold({ SP_LAG_LOG_MS: '80' }), 80);
  for (const v of ['0', '-5', 'off']) assert.equal(lagThreshold({ SP_LAG_LOG_MS: v }), 0, v);
});

test('late seconds in a row are one line, with their work; calm seconds write nothing', () => {
  const { lines, second } = driven();
  second(); second(29);
  assert.deepEqual(lines, []);
  second(60, { busy: 900, cpu: 1500, work: ['bot-rehearsal', 700, 'ABCD'] });
  second(40, { busy: 500, cpu: 500, work: ['bot-rehearsal', 300, 'EFGH'] });
  assert.deepEqual(lines, [], 'the episode is still open');
  second(0, { busy: 5, work: ['match', 5, 'ABCD'] });
  assert.equal(lines.length, 1);
  assert.deepEqual(parse(lines[0]), { max: 60, s: 2, cpu: 100, work: { 'bot-rehearsal': { ms: 1000, rooms: ['ABCD', 'EFGH'] } }, other: 400 });
});

test('a server that stays late writes a line every 30 seconds, not one a second', () => {
  const { lines, second } = driven();
  for (let i = 0; i < 65; i++) second(50);
  assert.equal(lines.length, 2);
  assert.equal(parse(lines[0]).s, 30);
});

test('timeWork without a monitor only runs the callback, and an error passes through', () => {
  let ran = 0;
  timeWork('match', 'ABCD', () => { ran++; });
  assert.equal(ran, 1);
  assert.throws(() => timeWork('match', 'ABCD', () => { throw new Error('x'); }), /x/);
});

test('the server runs the monitor: a blocked event loop is logged with the work that blocked it', async () => {
  const lines = [];
  const srv = await startServer({ port: 0, host: '127.0.0.1', log: { info: (l) => lines.push(String(l)), warn() {}, error() {}, debug() {} } });
  try {
    await wait(100);
    timeWork('bot-battle', 'WXYZ', () => spin(200));
    await wait(1500);
  } finally { await srv.close(); }
  const hit = lines.filter((l) => l.startsWith('[lag]')).map(parse).find((r) => r.work['bot-battle']);
  assert.ok(hit, `no [lag] line named the work: ${lines.join('\n')}`);
  assert.ok(hit.max >= 100, `max ${hit.max}`);
  assert.deepEqual(hit.work['bot-battle'].rooms, ['WXYZ']);
});

test('real match path: AI preps, rehearsals and battles count under their own kinds', async (t) => {
  const mon = new LagMonitor({ log: { info() {} }, thresholdMs: 1e9 }); // measures, never writes
  const h = makeMatch({ mode: 'coop', humans: 1, bots: 1, seed: 345, clientCombat: true, clients: false, timerScale: 0,
    botRehearsal: 3, headlessSliceMs: 1, botSliceMs: 1 });
  t.after(() => { mon.stop(); h.m.dispose(); });
  h.m.sched = new RealScheduler(); // before the start: every timer of the match is a real one
  mon.start();
  h.start();
  const want = ['bot-plan', 'bot-rehearsal', 'bot-battle', 'match'];
  /** @type {Set<string>} */
  const seen = new Set();
  const until = Date.now() + 30_000;
  while (Date.now() < until && !want.every((k) => seen.has(k))) {
    h.drive(() => false); // one pass of the human's decisions (its virtual queue is empty)
    await wait(5);
    for (const [k, w] of mon.work) { seen.add(k); assert.deepEqual([...w.rooms], [h.m.roomCode], k); }
  }
  assert.deepEqual(want.filter((k) => !seen.has(k)), [], `phase ${h.m.phase} R${h.m.round}, saw ${[...seen]}`);
});
