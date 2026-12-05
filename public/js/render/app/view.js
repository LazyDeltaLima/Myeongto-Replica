// public/js/render/app/view.js — which field a camera shows, and the board box that follows it.

import { AREAS, areaFor } from '../board3d/layout.js';
import { normRect } from '../projection.js';
import { parsePenRect } from '../pen.js';
import { wideHalves, wideShift } from '../../../../shared/wideField.js';

const VIEW_KINDS = new Set(['prep', 'normal', 'unite', 'boss', 'bossPrep', 'pen']);

/**
 * The field a camera request actually shows — what render/projection.js presetCamera frames: 'hidden' → 'boss';
 * a 'prep' camera asked for the boss rows (Final Assault prep: rect r1 ≤ 6) → 'bossPrep'; unknown kinds → 'normal'.
 * Drives the built 3D area, the drawn 2D rows and the lit rect, so they always match the camera.
 * @param {string} kind @param {any} [opts] the camera request (its `rect`)
 */
export function viewKind(kind, opts) {
  let k = kind === 'hidden' ? 'boss' : kind;
  if (!VIEW_KINDS.has(k)) k = 'normal';
  if (k === 'prep' && opts && opts.rect && normRect(opts.rect).r1 <= 6) k = 'bossPrep';
  return k;
}

/** 3D areas without the enemy preview pen block (the own field / both normal halves); see `boardArea`. */
const AREA_NO_PEN = Object.freeze({
  normal: Object.freeze(AREAS.normal.filter((a) => a.r1 <= 13)),
  unite: Object.freeze(AREAS.unite.filter((a) => a.r1 <= 13)),
});

/**
 * 3D area built for a view kind (viewKind): the enemy preview pen (rows 14–18) only for the 'pen' camera — the prep,
 * battle and 联防 cameras show the field alone (user playtest #2 item 6) with its separator rows 6 and 13 (the row-13
 * devices blow into the field: act2 m01's blowers, user playtest #5 item 6; the boss field's row-6 devices are drawn
 * with the boss field only — board3d/layout.js stageDevices); the boss kinds build the boss field. `halves`: the wide
 * 联防 field on screen (render/app.js shownWide), whose rows reach its last column. `sidePen`: the pen rect of a stage
 * shown with its enemy area beside the own field (sidePenOf), null for the frame's pen above the field.
 * @param {string} vk @param {number} [halves] @param {PenRect | null} [sidePen]
 */
export function boardArea(vk, halves = 0, sidePen = null) {
  // 规程 while one field is on screen (soloSideStage): the enemy area stands beside the own field, in the prep and the
  // battle views too — its block is built with the field
  if (sidePen && (vk === 'pen' || vk === 'prep' || vk === 'normal')) return [AREA_NO_PEN.normal[0], penBlock(sidePen)];
  if (vk === 'pen') return AREAS.normal;
  if (vk === 'prep' || vk === 'normal') return AREA_NO_PEN.normal.length ? AREA_NO_PEN.normal : AREAS.normal;
  // the 8-player mode's wide 联防 field (3 | 4 halves, shared/wideField.js): its rows, as wide as the widened stage
  if (vk === 'unite' && wideHalves(halves)) return [{ ...AREA_NO_PEN.unite[0], c1: AREA_NO_PEN.unite[0].c1 + wideShift(halves) }];
  if (vk === 'unite') return AREA_NO_PEN.unite.length ? AREA_NO_PEN.unite : AREAS.unite;
  return areaFor(vk);
}

/**
 * 2D rows drawn for a view kind: the pen rows (14–18) only for the 'pen' camera; the boss field with the separator
 * and the normal rows behind it as scenery. A pen beside the own field (`sidePen`) lies in the field's rows.
 * @param {string} kind @param {PenRect | null} [sidePen]
 */
export function bandFor(kind, sidePen = null) {
  if (kind === 'boss' || kind === 'hidden' || kind === 'bossPrep') return [0, 13];
  return kind === 'pen' && !sidePen ? [6, 18] : [6, 13];
}

/**
 * Active field rows [r0, r1] of a view kind for the 2D board (render/tiles.js `setView` field: drawn rows outside it are
 * dim scenery without devices): the normal / 联防 / prep fields live between the separator walls (rows 6–13, the
 * devices on the row-13 wall included; the row-6 wall's belong to the boss field — tiles.js _stageDevices); the pen
 * camera adds the pen (6–18) unless it stands beside the own field (`sidePen`); the boss field 0–6.
 * @param {string} kind @param {PenRect | null} [sidePen]
 */
export function fieldRows(kind, sidePen = null) {
  return kind === 'boss' || kind === 'hidden' || kind === 'bossPrep' ? [0, 6] : kind === 'pen' && !sidePen ? [6, 18] : [6, 13];
}

/**
 * Are the pen's figures shown for a view kind (a camera flight shows them when either end is the pen)? A pen beside the
 * own field (`sidePen`) stands in the picture of the prep camera and of a scouted board's too, so they show its
 * figures as well (a battle has none: its enemies are on the field).
 * @param {string} vk @param {string | null} [prevVk] @param {PenRect | null} [sidePen]
 */
export const penShown = (vk, prevVk = null, sidePen = null) => vk === 'pen' || prevVk === 'pen'
  || (!!sidePen && [vk, prevVk].some((k) => k === 'prep' || k === 'normal'));

/**
 * @typedef {{ r0: number, r1: number, c0: number, c1: number }} PenRect
 * @typedef {{ rows?: unknown, devices?: unknown, mapChars?: unknown, config?: Record<string, unknown> | null,
 *   soloSide?: { row0?: unknown, col0?: unknown, rows?: unknown, pen?: unknown } | null, _side?: string, [key: string]: unknown }} SideStage
 */

/** The built block of a pen: its rect and the tiles around it (the frame's pen ((14,7),(18,13)) → AREAS.normal's second rect). @param {PenRect} pen */
const penBlock = (pen) => ({ r0: pen.r0 - 1, r1: Math.min(18, pen.r1 + 1), c0: pen.c0 - 1, c1: pen.c1 + 1 });

/**
 * 规程: the stage as the official game shows it while one field is on screen (the maintainer, on the official screen
 * 2026-12-05) — the part of sub_01 beside the own field (data `soloSide`: tools/level-fields.mjs SOLO_SIDE) in the place
 * of the frame's right-hand field: its tiles, without that field's devices and characters, the enemy preview pen on
 * its floor (`config.enemy_place_rect` = the side's `pen`), marked `_side: 'solo'` for the 3D board (official.js
 * setSide). A stage without the side is returned as it is. Screen only: the sim reads the frame.
 * @template {SideStage} T
 * @param {T} st
 * @returns {T}
 */
export function soloSideStage(st) {
  const side = st?.soloSide;
  if (!side || !Array.isArray(side.rows) || !Array.isArray(st.rows) || !Number.isInteger(side.row0) || !Number.isInteger(side.col0) || typeof side.pen !== 'string') return st;
  const row0 = /** @type {number} */ (side.row0), col0 = /** @type {number} */ (side.col0), sideRows = side.rows;
  const rows = st.rows.map((line, r) => {
    const s = sideRows[r - row0];
    return typeof s === 'string' && typeof line === 'string' ? line.slice(0, col0) + s + line.slice(col0 + s.length) : line;
  });
  /** @param {unknown} d */
  const beside = (d) => {
    const pos = /** @type {{ pos?: unknown }} */ (d)?.pos;
    return Array.isArray(pos) && pos[0] >= row0 && pos[0] < row0 + sideRows.length && pos[1] >= col0;
  };
  /** @param {unknown} list */
  const keep = (list) => (Array.isArray(list) ? list.filter((d) => !beside(d)) : list);
  return { ...st, rows, devices: keep(st.devices), mapChars: keep(st.mapChars), config: { ...(st.config || {}), enemy_place_rect: side.pen }, _side: 'solo' };
}

/** The pen rect of a stage shown with its enemy area beside the own field (soloSideStage), else null. @param {SideStage | null | undefined} st */
export function sidePenOf(st) {
  return st?._side === 'solo' ? parsePenRect(st.config?.enemy_place_rect) : null;
}

/** Is the prep's leader on the boss field shown for a view kind (a flight shows it when either end is the boss-field prep)? @param {string} vk @param {string | null} [prevVk] */
export const leaderShown = (vk, prevVk = null) => vk === 'bossPrep' || prevVk === 'bossPrep';

/** '2d' | '3d' | 'auto' board preference: `?board=` in the page URL (dev), else the view option. @param {string} [opt] */
export function boardPreference(opt) {
  let q = null;
  try { q = new URLSearchParams(globalThis.location?.search || '').get('board'); } catch { /* no location */ }
  const v = q || opt;
  return v === '2d' || v === '3d' ? v : 'auto';
}

/**
 * A battle device box (render/units.js DeviceView `ctx.createBox()` contract: `{ mesh, update(cam, b), destroy() }`)
 * that follows the board layer: the 3D scene's crate mesh while `board()` returns a BoardScene, else the Pixi box of
 * the 2D board. A board switch mid-battle (lost WebGL context → 2D, or back to 3D) swaps the inner box on the next
 * update instead of leaving the crate on a dead scene. `mesh` is the Pixi mesh (null in 3D: nothing to add to Pixi).
 * @param {{ board: () => any, pixi: () => any }} o the board layer now (a BoardScene or none), the 2D box's maker
 */
export function switchableBox({ board, pixi }) {
  /** @type {any} */
  let inner = null, /** @type {any} */ owner;
  const drop = () => { try { inner?.destroy(); } catch { /* ignore */ } inner = null; owner = undefined; };
  return {
    get mesh() { return inner ? inner.mesh || null : null; },
    get inner() { return inner; },
    /** @param {any} cam @param {any} b */
    update(cam, b) {
      const scene = board() || null;
      if (!inner || owner !== scene || inner.destroyed) {
        drop();
        inner = scene ? scene.createDevice() : pixi();
        owner = scene;
      }
      inner?.update(cam, b);
    },
    destroy: drop,
  };
}
