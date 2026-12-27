// public/js/render/app/pick.js — prep-piece facing and the pick record of a view.

import { hitRectAt } from '../pick.js';
import { isDir } from '../../../../shared/dir.js';

/**
 * The parts of a render view (UnitView, DeviceView, a prep piece's) a pick reads.
 * @typedef {{ x: number, y: number, alive?: boolean, alpha?: number, destroyed?: boolean, down?: unknown, culled?: boolean, flying?: unknown,
 *   screen?: { x: number, y: number, s: number, top?: number } | null, root?: { destroyed?: boolean, zIndex: number } | null }} PickView
 */
/** Stored facing of a prep piece (m.private board pieces carry `dir`; bench pieces have none ⇒ undefined). @param {{ dir?: unknown } | null | undefined} piece */
const pieceDirOf = (piece) => (typeof piece?.dir === 'string' && isDir(piece.dir.toUpperCase()) ? piece.dir.toUpperCase() : undefined);

/**
 * A view as a render/pick.js unit, or null when it cannot be picked (gone, faded out, dead): standing on the display
 * tile it is drawn on, or — `walks` (battle enemies) — by its ground position and its drawn body (feet to head, on
 * screen; a flying one by its body alone). `entry`: what the caller picks it for (app.js prep pieces).
 * @template {PickView} V
 * @param {V | null | undefined} v @param {boolean} [walks] @param {{ w: number, h: number } | null} [hitArea] the data `hitArea` of a huge boss
 * @returns {(import('../pick.js').PickUnit & { ref: V }) | null}
 */
function pickUnitOf(v, walks = false, hitArea = null) {
  // a knocked-out operator lying on its tile waiting to redeploy (b.snap `down`, user playtest #4 item 9) is on that tile
  // too: a press there selects it; other dead / dying views are gone
  if (!v || v.destroyed || (v.alive === false && !v.down)) return null;
  if (Number.isFinite(v.alpha) && /** @type {number} */ (v.alpha) < 0.05) return null;
  const sc = v.screen;
  /** @type {{ x: number, top: number, feet: number, s: number, hw?: number } | null} */
  const body = walks && sc && sc.s > 0 && !v.culled ? { x: sc.x, top: Number.isFinite(sc.top) ? /** @type {number} */ (sc.top) : sc.y, feet: sc.y, s: sc.s } : null;
  const tile = walks ? null : { row: Math.round(v.y), col: Math.round(v.x) };
  // a huge boss (data `hitArea`): its hit area on the ground and a body box as wide as it are pickable (render/pick.js)
  const area = walks && !v.flying ? hitRectAt(v.x, v.y, hitArea) : null;
  if (area && body) body.hw = /** @type {{ w: number }} */ (hitArea).w / 2;
  return { tile, x: v.x, y: v.y, fly: walks && !!v.flying, body, area, depth: v.root && !v.root.destroyed ? v.root.zIndex : 0, ref: v };
}

export { pieceDirOf, pickUnitOf };
