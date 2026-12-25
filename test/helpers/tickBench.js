// The one way a test times battle ticks against a speed bar (docs/design/overview.md §11).
//
// The clock is the process's CPU time: the wall clock also counts the time the process was not running, so a full
// `node --test` sharing the machine with others failed a battle that takes well under half the bar. Each measurement is
// the best of three runs of the same battle, measured again for up to half a minute after a miss, and the bar widens with
// the machine's load (a busy sibling thread slows the CPU time itself): the plain bar on an idle machine, twice that with
// every thread busy.
import assert from 'node:assert/strict';
import os from 'node:os';

const RUNS = 3;
const RETRY_MS = 30000;

/**
 * Times `make()`'s battle, a snapshot and an event drain every third tick as the server does, until it ends or reaches
 * `until` battle seconds. Fails when the best run averages `bar` ms per tick or more (widened by the load, see above).
 * `check(battle, run)` asserts that each run was the case the test is about.
 */
export async function assertTickSpeed({ label, bar, make, until = Infinity, check = () => {} }) {
  const limit = () => bar * (1 + os.loadavg()[0] / os.cpus().length);
  const measure = () => Array.from({ length: RUNS }, () => {
    const b = make();
    let n = 0, peak = 0;
    const t0 = performance.now(), c0 = process.cpuUsage();
    while (!b.finished && b.time < until) {
      b.step();
      if (++n % 3 === 0) { b.snapshot(); b.drainEvents(); }
      if (b.enemies.length > peak) peak = b.enemies.length;
    }
    const c = process.cpuUsage(c0);
    const run = { avg: (c.user + c.system) / 1000 / n, wall: (performance.now() - t0) / n, n, peak };
    check(b, run);
    return run;
  });
  const bestOf = (runs) => Math.min(...runs.map((x) => x.avg));
  let runs = measure();
  for (const end = Date.now() + RETRY_MS; bestOf(runs) >= limit() && Date.now() < end;) {
    await new Promise((r) => setTimeout(r, 3000));
    runs = measure();
  }
  const best = bestOf(runs);
  const max = limit();
  const us = (key) => runs.map((x) => (x[key] * 1000).toFixed(1)).join(' / ');
  console.log(`bench ${label}: ${runs[0].n} ticks, peak ${runs[0].peak} alive, CPU avg ${us('avg')} µs/tick (best ${(best * 1000).toFixed(1)}; wall ${us('wall')}; bar ${max.toFixed(2)} ms)`);
  assert.equal(new Set(runs.map((x) => `${x.n}/${x.peak}`)).size, 1, 'the runs are the same battle');
  assert.ok(best < max, `best ${best} ms/tick of ${runs.map((x) => x.avg.toFixed(3)).join(', ')}`);
}
