// Facing (direction) rules of the prep board — pure logic, no DOM (research 09 §1.2, DESIGN §3 "Facing (corrected)").
//
// Every board piece has a direction `dir ∈ UP|RIGHT|DOWN|LEFT`, chosen with the standard Arknights 4-direction deploy
// wheel after a legal drop on a board tile (also the piece's own tile: re-orienting in place). Range grids are
// `[dRow, dCol]` offsets relative to facing RIGHT (row 0 = the bottom row, nearest the camera) and rotate as
//   RIGHT (dr, dc) · UP (dc, −dr) · LEFT (−dr, −dc) · DOWN (−dc, dr).
// Screen space of the wheel: +x right, +y down; the camera looks "up" the board, so screen-up = towards higher rows =
// UP. A swipe shorter than the dead-zone (~0.5 tile) chooses nothing (release there = cancel). On the mirrored right
// half of the Final Assault prep a screen direction maps to its board direction through `boardDir(dir, mirror)`.
//
// Also here: which drops enter the direction step, which range grid previews, and the underframe (selection diamond)
// actions of a tapped piece — 撤退 / 出售 +N on a board operator, 撤退 on a board summon, 出售 +N on a bench operator,
// 销毁 on items and Arts (research 09 §5 / §6.5).

import { GEO } from '../../../../shared/constants.js';
import { DEFAULT_DIR, DIRS, dirOf, mirrorDir, rotateOffset } from '../../../../shared/dir.js';
import { freeSlot } from '../../../../shared/drop.js';
import { attackRangeGrid } from '../../../../shared/loadoutRecord.js';
import { N_ } from '../../../../shared/i18n.js';
import { isObj } from '../../../../shared/values.js';

/**
 * @import { ChessRecord } from '../../../../shared/loadoutRecord.js'
 * @import { DropState } from '../../../../shared/drop.js'
 * @import { FieldViewLike } from '../facingWheel.js'
 */
/**
 * The records these rules read field by field: a piece of m.private (board / hand / temp), an indexPieces entry
 * (gameLogic placementContext), a summon / item record, and the lookups that find them.
 * @typedef {{ [key: string]: unknown, uid: number, kind: string, id: string, dir?: unknown, items?: unknown,
 *   sellPrice?: number, ownerUid?: number }} FacePiece
 * @typedef {{ piece: FacePiece, area: string, row?: number, col?: number, idx?: number, equipped?: boolean }} FaceEntry
 * @typedef {{ [key: string]: unknown, itemType?: string, rangeGrid?: Array<[number, number]> | null, profession?: string,
 *   subProfessionId?: string, sellPrice?: number }} UnitRecord
 * @typedef {{ getChess: (id: string) => ChessRecord | null | undefined, getToken: (id: string) => UnitRecord | null | undefined,
 *   getItem: (id: string) => UnitRecord | null | undefined, chessRecord?: (rec: ChessRecord) => ChessRecord | null | undefined }} FaceLookups
 */

export { DIRS, rotateOffset };
/** Dead-zone radius of the wheel, in tiles (research 09 §1.2: ~0.5 tile). */
export const DEAD_ZONE_TILES = 0.5;

/** Chinese label (for aria / tooltips). */
/** @type {Readonly<Record<string, string>>} */
export const DIR_LABEL = Object.freeze({ UP: N_('上'), RIGHT: N_('右'), DOWN: N_('下'), LEFT: N_('左') });

/**
 * Any direction spelling ('up', 'Right', 1/−1 facing) as UP|RIGHT|DOWN|LEFT; unknown → `fallback` as given, null too (the
 * rules' own shared/dir.js normDir always answers a direction).
 * @param {unknown} d @param {string | null} [fallback]
 */
export const normDir = (d, fallback = DEFAULT_DIR) => dirOf(d) ?? fallback;

/**
 * Absolute board tiles of a range grid for a piece standing on (row, col) facing `dir` (clipped to the stage grid,
 * deduplicated). `extend` adds columns along +dCol before rotating (rangeExtend, DESIGN §3).
 * @param {Array<[number, number]>} grid @param {number} row @param {number} col @param {unknown} dir
 * @param {{ extend?: number, rows?: number, cols?: number }} [opts]
 * @returns {Array<[number, number]>}
 */
export function rangeTiles(grid, row, col, dir, { extend = 0, rows = GEO.ROWS, cols = GEO.COLS } = {}) {
  /** @type {Array<[number, number]>} */
  const out = [];
  const seen = new Set();
  const list = Array.isArray(grid) ? grid : [];
  const ext = Number.isInteger(extend) && extend > 0 ? extend : 0;
  /** @param {number} dr @param {number} dc */
  const push = (dr, dc) => {
    const [rr, rc] = rotateOffset(dr, dc, dir);
    const r = row + rr, c = col + rc;
    if (r < 0 || r >= rows || c < 0 || c >= cols) return;
    const k = `${r},${c}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push([r, c]);
  };
  for (const g of list) {
    if (!Array.isArray(g) || !Number.isFinite(g[0]) || !Number.isFinite(g[1])) continue;
    push(g[0], g[1]);
  }
  if (ext) {
    // rangeExtend: every row of the grid grows by `ext` columns at its far (+dCol) end
    /** @type {Map<number, number>} */
    const rowsOf = new Map();
    for (const g of list) if (Array.isArray(g) && Number.isFinite(g[0]) && Number.isFinite(g[1])) rowsOf.set(g[0], Math.max(rowsOf.get(g[0]) ?? -Infinity, g[1]));
    for (const [dr, far] of rowsOf) for (let k = 1; k <= ext; k++) push(dr, far + k);
  }
  return out;
}

/**
 * Direction of a swipe from the wheel centre. `dx`, `dy` in screen px (+y down); `dead` = dead-zone radius in px.
 * The dominant axis decides (ties go to the horizontal axis, where the lanes are).
 * @param {number} dx @param {number} dy @param {number} [dead]
 * @returns {'UP'|'RIGHT'|'DOWN'|'LEFT'|null}
 */
export function dirFromDelta(dx, dy, dead = 0) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  if (Math.hypot(dx, dy) <= Math.max(0, dead)) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'RIGHT' : 'LEFT';
  return dy < 0 ? 'UP' : 'DOWN';
}

/**
 * Board direction of a direction picked on screen (the wheel's chevrons / arrow keys are screen-oriented). On the
 * right half of the Final Assault prep the board is drawn mirrored (research 09 §1.2: col c → 20 − c, RIGHT ↔ LEFT;
 * render/prepfield.js), so a swipe to the screen's right means board LEFT there; UP / DOWN are unchanged. The mapping
 * is its own inverse: `boardDir(boardDir(d, m), m) === d` (also the screen chevron of a board direction).
 * @param {string | null} dir
 * @param {boolean} mirror `tileScreen(row, col).mirror` / `view.prepField().mirror` of the render view
 */
export function boardDir(dir, mirror = false) {
  if (dir == null) return null;
  const d = normDir(dir, null);
  if (!d) return null;
  return mirror ? mirrorDir(d) : d;
}

/**
 * Whether the view draws the prep board mirrored (right-hand Final Assault prep); false for views without the hook.
 * @param {FieldViewLike | null | undefined} view
 */
export function viewMirrored(view) {
  const raw = view && (view.raw || view);
  try { return !!(raw && typeof raw.prepField === 'function' && raw.prepField()?.mirror); } catch { return false; }
}

/** Direction of an arrow key (keyboard alternative of the swipe). @param {string} key */
export function dirFromKey(key) {
  return /** @type {Record<string, string>} */ ({ ArrowUp: 'UP', ArrowRight: 'RIGHT', ArrowDown: 'DOWN', ArrowLeft: 'LEFT' })[key] || null;
}

/** The piece's stored facing (m.private board pieces carry `dir`; absent ⇒ RIGHT, the server default). @param {unknown} piece */
export const pieceDir = (piece) => normDir(isObj(piece) ? piece.dir : null);

/**
 * Range grid previewed by the wheel / on a selected unit: the operator's range at deployment (heal range for medics —
 * the data grid is the one the unit uses; an elite's equipped "攻击范围扩大" module grid, DESIGN §16, a selected
 * "被动效果：攻击范围扩大" skill, a module's 攻击距离 — shared/loadoutRecord.js attackRangeGrid, the prep card's range;
 * `chessRecord` resolves the player's loadout), a summon's grid, an Art's grid (画卷 `1-1`). Null when there is nothing
 * to show.
 * @param {FaceLookups} lookups @param {FacePiece | null | undefined} piece
 */
export function previewGrid(lookups, piece) {
  if (!isObj(piece) || !lookups) return null;
  /** @type {ChessRecord | UnitRecord | null | undefined} */
  let rec = null;
  if (piece.kind === 'chess') {
    rec = lookups.getChess?.(piece.id);
    if (rec && typeof lookups.chessRecord === 'function') { try { rec = lookups.chessRecord(/** @type {ChessRecord} */ (rec)) || rec; } catch { /* the data record */ } }
  } else if (piece.kind === 'token') rec = lookups.getToken?.(piece.id);
  else if (piece.kind === 'item') { rec = lookups.getItem?.(piece.id); if (rec?.itemType !== 'MAGIC') return null; }
  const grid = !rec ? null : piece.kind === 'chess' ? attackRangeGrid(/** @type {ChessRecord} */ (rec)) : (Array.isArray(rec.rangeGrid) ? rec.rangeGrid : null);
  return grid && grid.length ? grid : null;
}

/**
 * Whether a unit record's range is a heal range, striped blue instead of orange (docs/rules/ui.md 「배치 UI」 — the
 * official GridRangeDrawer takes `_healRangeColor` when the range's ability is a heal ability): a 医疗 operator other
 * than a 咒愈师 (incantationmedic, whose attack deals damage). Checked against the client prefab of every operator and
 * summon of both seasons' pools: their attack ability is a Heal / RangedHeal exactly then; a 吟游者's aura is not one.
 * @param {UnitRecord | ChessRecord | null | undefined} rec a chess / backup / token record (`profession`, `subProfessionId`)
 */
export const healRange = (rec) => !!rec && rec.profession === 'MEDIC' && rec.subProfessionId !== 'incantationmedic';

/**
 * healRange of the piece previewGrid shows (its chess / token record; an item: never).
 * @param {FaceLookups} lookups @param {FacePiece | null | undefined} piece
 */
export function previewHeal(lookups, piece) {
  if (!isObj(piece) || !lookups) return false;
  const rec = piece.kind === 'chess' ? lookups.getChess?.(piece.id) : piece.kind === 'token' ? lookups.getToken?.(piece.id) : null;
  return healRange(rec);
}

/**
 * Whether a summon or an Art is placed with a direction: the official prep board shows the direction selector only for
 * a unit whose prefab asks for one (`needSpecifyDirection` of its build condition) and places any other at once facing
 * RIGHT — the record's `noDir` (tools/build-data.mjs placeDirection; docs/rules/ui.md 「방향 없이 놓는 유닛」): of the Arts
 * 画卷 alone asks for one, of the summons 赫默's 医疗探机, 夜莺's 幻影 and others do not.
 * @param {UnitRecord | null | undefined} rec a tokens.json / backups.json summon or an items.json record
 */
export function hasFacing(rec) {
  return rec?.noDir !== true;
}

/**
 * Whether dropping `uid` on `target` enters the direction step (instead of sending the intent at once): operators and
 * summons dropped on a board tile (move, swap or their own tile) and Arts used on a tile, unless the record says the
 * unit is placed without a direction (hasFacing).
 * @param {{ pieces: Map<number, FaceEntry>, getToken?: (id: string) => UnitRecord | null | undefined,
 *   getItem?: (id: string) => UnitRecord | null | undefined }} ctx placementContext (gameLogic.js)
 * @param {number} uid
 * @param {unknown} target
 * @param {{ ok: boolean, action?: string }} res canPlace(ctx, uid, target)
 */
export function needsFacing(ctx, uid, target, res) {
  if (!res || !res.ok || !isObj(target) || target.area !== 'board') return false;
  const piece = ctx?.pieces?.get(uid)?.piece;
  if (!piece) return false;
  if (piece.kind === 'token' && !hasFacing(ctx.getToken?.(piece.id))) return false;
  if (piece.kind === 'chess' || piece.kind === 'token') return res.action === 'move' || res.action === 'swap' || res.action === 'orient';
  if (piece.kind === 'item' && res.action === 'art') return hasFacing(ctx.getItem?.(piece.id));
  return false;
}

/**
 * The intent that commits a direction step. g.move carries the direction twice: top-level `dir` (the protocol field)
 * and `to.dir`, which server/match/PlayerState.move reads when the top-level one does not reach it — Match.handle
 * currently forwards only `msg.to` (`ps.move(msg.uid, msg.to)`), and without the copy every placement was stored
 * facing RIGHT and the model snapped back after the wheel. g.art has no such fallback (see the review report).
 * @param {FacePiece} piece @param {{ row: number, col: number }} target @param {unknown} dir
 * @returns {{ t: 'g.move', fields: { uid: number, to: { area: 'board', row: number, col: number, dir: string }, dir: string } }
 *   | { t: 'g.art', fields: { itemUid: number, row: number, col: number, dir: string } }}
 */
export function facingIntent(piece, target, dir) {
  const d = /** @type {string} */ (normDir(dir)); // the default fallback is a direction
  if (piece?.kind === 'item') return { t: 'g.art', fields: { itemUid: piece.uid, row: target.row, col: target.col, dir: d } };
  return { t: 'g.move', fields: { uid: piece.uid, to: { area: 'board', row: target.row, col: target.col, dir: d }, dir: d } };
}

/**
 * Whether the state behind `ctx` already shows a committed direction step: the piece on that tile facing that way, or
 * gone from where it was used up (an Art; a merge). A summon stack of several copies (凯瑟琳's 2 devices, user playtest
 * #6) stays in the hand and one copy — another piece — lands on the tile. The server sends no m.private for a move that
 * changes nothing (its own tile, the direction it had), so this is also asked as the intent is accepted, not only when a
 * new state comes in.
 * @param {{ pieces: Map<number, FaceEntry> }} ctx placementContext
 * @param {number} uid @param {{ row: number, col: number, dir: unknown }} held the committed tile and direction
 */
export function placementLanded(ctx, uid, held) {
  const e = ctx.pieces.get(uid);
  if (!e) return true;
  const at = (/** @type {FaceEntry} */ x) => x.area === 'board' && x.row === held.row && x.col === held.col;
  if (e.area === 'board') return at(e) && pieceDir(e.piece) === normDir(held.dir);
  return e.piece.kind === 'token' && [...ctx.pieces.values()].some((x) => x.piece.kind === 'token' && x.piece.id === e.piece.id
    && x.piece.uid !== uid && at(x));
}

/**
 * Whether 销毁 may be offered for item `uid`: a loose item in the hand or the temp slots. Items equipped on an operator
 * (a piece's `items`, or an entry some other index marks `equipped`) are locked — g.destroy would be refused.
 * @param {{ pieces: Map<number, FaceEntry> }} ctx placementContext / indexPieces view
 * @param {number} uid
 */
export function itemDestroyable(ctx, uid) {
  const e = ctx?.pieces?.get(uid);
  if (!e || e.piece?.kind !== 'item' || e.equipped) return false;
  if (e.area !== 'hand' && e.area !== 'temp') return false;
  for (const o of ctx.pieces.values()) {
    if (o.piece?.kind === 'chess' && Array.isArray(o.piece.items) && o.piece.items.some((/** @type {{ uid?: number } | null} */ it) => it && it.uid === uid)) return false;
  }
  return true;
}

/**
 * Underframe (selection diamond) of a tapped own piece (research 09 §1.2 / §5): the buttons it offers.
 *   board operator → 撤退 (to the bench) + 出售 +N · board summon → 撤退 · bench / temp operator → 出售 +N ·
 *   item or Art (bench / temp) → 销毁 · bench summon → nothing.
 * @param {{ pieces: Map<number, FaceEntry>, getChess?: (id: string) => UnitRecord | ChessRecord | null | undefined }} ctx
 * @param {number} uid
 * @returns {{ retreat: boolean, sell: number|null, destroy: boolean } | null} sell = the price shown ("+N")
 */
export function underframeActions(ctx, uid) {
  const e = ctx?.pieces?.get(uid);
  if (!e) return null;
  const p = e.piece;
  const onBoard = e.area === 'board';
  // only a loose item (bench / temp) can be destroyed: an equipped one is locked (the server refuses g.destroy —
  // research 04 §2; replacing it is the equip-replace dialog's job, g.equip replaceUid)
  if (p.kind === 'item') return itemDestroyable(ctx, uid) ? { retreat: false, sell: null, destroy: true } : null;
  if (p.kind === 'token') return onBoard ? { retreat: true, sell: null, destroy: false } : null;
  if (p.kind !== 'chess') return null;
  // the piece's own price when the server sends one (规程's 海沫 / 温蒂: player/views.js pieceView), else the record's
  const price = p.sellPrice ?? ctx.getChess?.(p.id)?.sellPrice;
  return { retreat: onBoard, sell: Number.isFinite(price) ? /** @type {number} */ (price) : 1, destroy: false };
}

/**
 * How long the underframe's 撤退 / 出售 / 销毁 swallow a further press (official AutoChessCharacterMenuPanel
 * FAST_CLICK_SWALLOW_TIME). The buttons' own click guard (0.5 s in the prefab) is switched off there.
 */
export const MENU_CLICK_SWALLOW_MS = 150;

/**
 * The guard those three buttons and their keys share, one per match screen: whichever was pressed last, on whichever
 * piece, a press less than MENU_CLICK_SWALLOW_MS after the last accepted one does nothing. An accepted press counts even
 * when its action is then refused (a full bench); a swallowed one does not extend the time.
 * @returns {(now: number) => boolean} whether the press at `now` (ms) is accepted
 */
export function menuClickGuard() {
  let last = -Infinity;
  return (now) => {
    if (now - last < MENU_CLICK_SWALLOW_MS) return false;
    last = now;
    return true;
  };
}

/**
 * Where 撤退 puts a board piece: the first free bench slot, the one a drop onto a taken slot falls back to (shared/drop.js
 * freeSlot; a summon goes back onto its stack). Null when the bench is
 * full — for every piece, as the server refuses it (docs/rules/ui.md 「준비 단계의 놓기와 맞바꾸기」).
 * @param {{ pieces: Map<number, FaceEntry>, drop: Pick<DropState, 'hand' | 'field'> }} ctx @param {number} uid
 */
export function retreatSlot(ctx, uid) {
  const e = ctx?.pieces?.get(uid);
  if (!e || e.area !== 'board') return null;
  const idx = freeSlot(ctx.drop.hand, ctx.drop.field);
  return idx < 0 ? null : { area: 'hand', idx };
}
