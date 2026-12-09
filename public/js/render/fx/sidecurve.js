// public/js/render/fx/sidecurve.js — a projectile whose body swings sideways off its straight flight (2026-12-09, official
// client NarantS3Movement: 娜仁图亚 S3's second and third boomerang; docs/rules/fx.md 「선발 나란투야의 재능·S3 회수 폭발 이펙트」).

/**
 * @typedef {{ h: number, b: number, peak: number, min: number, cw?: number | boolean }} SideCurve modes.json
 *   `hitGroups[mode].side[n]` (tools/local-extract/char_modes.py Projectiles.side): `_curveHeight`, `_pitchOffsetBound`,
 *   `_timeWhenReachMaxHeight`, `_noCurveHeightThreshold`, `_clockwiseOffset`
 */

/**
 * How far the body of a projectile whose root flies straight at its target stands to the side (official client:
 * NarantS3Movement.OnInit / _CalculateNextPosition / Comeback — the root moves on the line, the body's local position is
 * the side offset). Out (`back` false), over a flight `dist` tiles long at fraction `k`: farther than `min`, the offset
 * rises to h + b at `peak` and falls back to b (never below) by the end; within `min` it grows from 0 to b over the flight.
 * On the way back it is b from the start (Comeback runs OnInit again with the limit already reached). The side: left of the
 * direction of travel (+90°), right with `cw` — out on one side, back on the other. [dx, dy] on the board for the travel
 * direction (ux, uy).
 * @param {SideCurve | null | undefined} side
 * @param {number} dist @param {number} k @param {boolean} back @param {number} ux @param {number} uy
 * @returns {[number, number]}
 */
export function sideOffset(side, dist, k, back, ux, uy) {
  const len = Math.hypot(ux, uy);
  if (!side || !(len > 1e-9)) return [0, 0];
  const h = Number(side.h) || 0, b = Number(side.b) || 0, top = h + b, peak = Number(side.peak) || 0;
  const t = Math.max(0, Math.min(1, k));
  let p;
  if (back) p = b;
  else if (dist > (Number(side.min) || 0) && peak > 0 && peak < 1) p = t <= peak ? top * t / peak : Math.max(b, top - top * (t - peak) / (1 - peak));
  else p = b * t;
  const s = side.cw ? -1 : 1;   // left: (−uy, ux); clockwise: (uy, −ux)
  return [-s * uy / len * p, s * ux / len * p];
}
