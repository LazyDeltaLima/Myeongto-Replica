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

/** PRTS 推与拉's push distances (tiles) by 受力等级: the 特效 column (an ability's push) and the 弹道 one (a projectile's: `shot`). */
export const PUSH_TILES_EFFECT = Object.freeze({ '-2': 0.085, '-1': 0.374, 0: 1.562, 1: 1.987, 2: 2.773, 3: 3.331 });
export const PUSH_TILES = Object.freeze({ '-2': 0.119, '-1': 0.441, 0: 1.696, 1: 2.137, 2: 2.95, 3: 3.525 });
/** 「位移时间」 by 受力等级 (s, whole frames). */
export const PUSH_UNBALANCE = Object.freeze({ '-2': 0.2, '-1': 0.4, 0: 0.8, 1: 0.9, 2: 32 / 30, 3: 35 / 30 });

/** Battle.push to its end; { moved, held, gave }. @param {any} b @param {any} e @param {number} force @param {any} [opts] */
export function runPush(b, e, force, opts = {}) {
  const x = e.x, y = e.y;
  let gave = false;
  const { held } = runPull(b, e, () => { gave = b.push(e, force, opts); });
  return { moved: Math.hypot(e.x - x, e.y - y), held, gave };
}

/** Battle.push to its end; the tiles moved. @param {any} b @param {any} e @param {number} force @param {any} [opts] */
export const pushed = (b, e, force, opts) => runPush(b, e, force, opts).moved;

/** Battle.pull to its end; the tiles moved. @param {any} b @param {any} e @param {number} force @param {any} opts */
export const pulled = (b, e, force, opts) => runPull(b, e, (onEnd) => b.pull(e, force, { ...opts, onEnd })).moved;

/** Battle.pullToFront to its end; the tiles moved. @param {any} b @param {any} e @param {any} unit @param {number} force */
export const pulledToFront = (b, e, unit, force) => runPull(b, e, (onEnd) => b.pullToFront(e, unit, force, { onEnd })).moved;
