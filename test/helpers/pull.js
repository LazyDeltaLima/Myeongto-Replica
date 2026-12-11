// test/helpers/pull.js — run one pull (battle/displacement.js: a force over time) to its end on its own: only the pulls'
// steps, the rest of the battle standing still, the clock put back afterwards.

import { TICK } from '../../server/sim/constants.js';

/**
 * `start(onEnd)` begins the pull of enemy `e`. Returns the tiles it moved and how long (s) it was held in 失衡.
 * @param {any} b @param {any} e @param {(onEnd: (moved: number) => void) => void} start
 */
export function runPull(b, e, start) {
  const t0 = b.tickCount, time = b.time;
  let moved = 0, steps = 0;
  start((m) => { moved = m; });
  while (e.pulled && b.tickCount - t0 < 300) {
    b._tickPulls();
    if (b.time < e.unbalanceUntil) steps++;
    b.time += TICK; b.tickCount++;
  }
  if (Number.isFinite(e.unbalanceUntil)) e.unbalanceUntil -= b.time - time;
  b.tickCount = t0; b.time = time;
  return { moved, held: steps * TICK };
}

/** Battle.pull to its end; the tiles moved. @param {any} b @param {any} e @param {number} force @param {any} opts */
export const pulled = (b, e, force, opts) => runPull(b, e, (onEnd) => b.pull(e, force, { ...opts, onEnd })).moved;

/** Battle.pullToFront to its end; the tiles moved. @param {any} b @param {any} e @param {any} unit @param {number} force */
export const pulledToFront = (b, e, unit, force) => runPull(b, e, (onEnd) => b.pullToFront(e, unit, force, { onEnd })).moved;
