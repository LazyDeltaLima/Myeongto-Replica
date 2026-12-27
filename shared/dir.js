// shared/dir.js — a unit's deploy direction and the turn of an offset authored facing RIGHT (DESIGN §3 "Facing
// (corrected)"): the names and their order, the step of each and the mirror. The one table of them: the simulation reads
// it through server/sim/dir.js, which adds what only it needs; the placement rules (shared/deploy.js), the facing rules
// (shared/faceTurn.js) and the page (public/js) read it here. Pure ESM: shared by the server and the browser.

/** @typedef {'UP' | 'RIGHT' | 'DOWN' | 'LEFT'} Dir */

/** One board step. @typedef {readonly [number, number]} Step */

/** The four directions in the client's `SharedConsts.Direction` order (UP 0, RIGHT 1, DOWN 2, LEFT 3): an index into it counts. */
export const DIRS = Object.freeze(/** @type {const} */ (['UP', 'RIGHT', 'DOWN', 'LEFT']));
export const DEFAULT_DIR = 'RIGHT';
/** Forward vector [dRow, dCol] per direction (row 0 = the bottom row, so UP = +row); undefined for any other key.
 * @type {Readonly<Record<Dir, Step> & Record<string, Step | undefined>>} */
export const DIR_VEC = Object.freeze({
  UP: Object.freeze(/** @type {const} */ ([1, 0])), RIGHT: Object.freeze(/** @type {const} */ ([0, 1])),
  DOWN: Object.freeze(/** @type {const} */ ([-1, 0])), LEFT: Object.freeze(/** @type {const} */ ([0, -1])),
});
/** The same step on the map's axes, [x, y] = [dCol, dRow]. @type {typeof DIR_VEC} */
export const DIR_STEP = Object.freeze(/** @type {Record<Dir, Step>} */ (Object.fromEntries(DIRS.map((d) => [d, Object.freeze([DIR_VEC[d][1], DIR_VEC[d][0]])]))));
/** @type {Readonly<Record<Dir, Dir>>} */
const MIRROR = Object.freeze({ UP: 'UP', RIGHT: 'LEFT', DOWN: 'DOWN', LEFT: 'RIGHT' });

/** @param {unknown} d @returns {d is Dir} */
export const isDir = (d) => d === 'UP' || d === 'RIGHT' || d === 'DOWN' || d === 'LEFT';

/**
 * A direction from anything a caller may hold: a direction name (any case) or a legacy facing sign (−1 ⇒ LEFT, +1 ⇒
 * RIGHT); null for junk.
 * @param {unknown} d @returns {Dir | null}
 */
export function dirOf(d) {
  if (isDir(d)) return d;
  if (typeof d === 'string') { const u = d.trim().toUpperCase(); if (isDir(u)) return u; }
  if (typeof d === 'number' && Number.isFinite(d) && d !== 0) return d < 0 ? 'LEFT' : 'RIGHT';
  return null;
}

/** dirOf, junk ⇒ `fallback` (itself a direction, else RIGHT).
 * @param {unknown} d @param {unknown} [fallback] @returns {Dir} */
export const normDir = (d, fallback = DEFAULT_DIR) => dirOf(d) ?? (isDir(fallback) ? fallback : DEFAULT_DIR);

/** RIGHT ↔ LEFT (the Final Assault right-side mirror); UP / DOWN unchanged. @param {unknown} d */
export const mirrorDir = (d) => MIRROR[normDir(d)];

/** Rotate a facing-RIGHT offset [dr, dc] into absolute [dRow, dCol] for direction `d`.
 * @param {number} dr @param {number} dc @param {unknown} d @returns {[number, number]} */
export function rotateOffset(dr, dc, d) {
  // `0 - x` (not `-x`): never a negative zero
  switch (normDir(d)) {
    case 'UP': return [dc, 0 - dr];
    case 'LEFT': return [0 - dr, 0 - dc];
    case 'DOWN': return [0 - dc, dr];
    default: return [dr, dc];
  }
}
