// public/js/render/util.js — the small helpers the render files share. No imports, no DOM.
// (Readers of a value of unknown shape — isObj, finite — are in shared/values.js.)

/** `v` held between `lo` and `hi`. @param {number} v @param {number} lo @param {number} hi */
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** The page clock in ms (performance.now), the wall clock where there is none. */
export const nowMs = () => (globalThis.performance?.now?.() ?? Date.now());

/** Deterministic PRNG (mulberry32). @param {number} seed @returns {() => number} */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
