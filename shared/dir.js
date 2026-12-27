// shared/dir.js — a unit's deploy direction and the turn of an offset authored facing RIGHT (DESIGN §3 "Facing
// (corrected)"). The simulation reads them through server/sim/dir.js, which adds the vectors and the mirror; the
// placement rules (shared/deploy.js) read them here. Pure ESM: shared by the server and the browser.

/** @typedef {'UP' | 'RIGHT' | 'DOWN' | 'LEFT'} Dir */

export const DEFAULT_DIR = 'RIGHT';

/** @param {unknown} d @returns {d is Dir} */
export const isDir = (d) => d === 'UP' || d === 'RIGHT' || d === 'DOWN' || d === 'LEFT';

/**
 * A direction from anything a caller may hold: a direction name (any case), a legacy facing sign (−1 ⇒ LEFT, +1 ⇒
 * RIGHT) or junk (⇒ `fallback`).
 * @param {unknown} d @param {unknown} [fallback]
 * @returns {Dir}
 */
export function normDir(d, fallback = DEFAULT_DIR) {
  if (isDir(d)) return d;
  if (typeof d === 'string') { const u = d.trim().toUpperCase(); if (isDir(u)) return u; }
  if (typeof d === 'number' && Number.isFinite(d) && d !== 0) return d < 0 ? 'LEFT' : 'RIGHT';
  return isDir(fallback) ? fallback : DEFAULT_DIR;
}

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
