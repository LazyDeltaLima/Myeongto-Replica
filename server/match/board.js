// server/match/board.js — placement legality (DESIGN §3), board/hand/temp slot helpers.
//
// The rules both sides read — the deploy map, the placement classes, a summon's bound tiles, a merge's tile — are
// shared/deploy.js, passed on here; this file adds what only the server has: the player's own body (placeClass), a
// piece's and an intent's direction, the lists over a board and a hand.
//
// Facing: board pieces carry `dir` ∈ UP|RIGHT|DOWN|LEFT (server/sim/dir.js); `pieceDir` reads it (absent ⇒ RIGHT),
// `parseDir` validates an intent's optional direction.

import { DEFAULT_DIR, isDir } from '../../shared/dir.js';
import { FIELD, canPlace, parseKey, positionClass } from '../../shared/deploy.js';
/** @import { ChessRecord } from '../../shared/loadoutRecord.js' */

export {
  FIELD, tileKey, parseKey, inField, DEPLOY_FIELDS, BOARD_ROWS_ABOVE_BOSS, BOSS_MIRROR_COL, fieldTile, boardTileOf,
  buildDeployMap, positionClass, basePositionClass, canPlace, ownerRangeKeys, ownerBesideKeys, summonRangeKeys,
  summonExcludedKeys, mergeTile,
} from '../../shared/deploy.js';


/**
 * A board piece's direction (default RIGHT).
 * @param {{ dir?: unknown, [key: string]: unknown } | null | undefined} piece
 * @returns {string}
 */
export const pieceDir = (piece) => (piece && isDir(piece.dir) ? piece.dir : DEFAULT_DIR);
/**
 * An intent's optional direction: undefined / null ⇒ RIGHT, a direction name ⇒ itself, anything else ⇒ null (invalid).
 * @param {string | null | undefined} d
 */
export const parseDir = (d) => (d === undefined || d === null ? DEFAULT_DIR : isDir(d) ? d : null);
/**
 * Placement class of a record on a player's board — the server's single entry point for pieces (g.move, swaps, merges,
 * the audit, the invariants, the bot). Since the owner's decision of 2026-10-05 the player's loadout no longer changes
 * it (any module, or none). A chess the player fields as its stand-in (0.2.0 补位, `ps.fieldRecord`) is placed by the
 * stand-in's position — the body that is deployed (圣约送葬人's 预备干员-先锋 stands on the ground, 塞雷娅's Touch
 * anywhere) [ASSUMED: the official deploy check reads the fielded character]; tokens and records without a chess id
 * are their own body.
 * @param {{ fieldRecord?: (rec: ChessRecord | null) => ChessRecord | null } | null} ps
 * @param {ChessRecord | null} rec
 */
export function placeClass(ps, rec) {
  if (!rec || !rec.chessId || !ps || typeof ps.fieldRecord !== 'function') return positionClass(rec);
  let body;
  try {
    body = ps.fieldRecord(rec) || rec;
  } catch {
    body = rec;
  }
  return positionClass(body);
}

/** A record that heals. @param {ChessRecord | null | undefined} c */
export const isHealer = (c) => !!c && (c.dmgType === 'heal' || c.attackKind === 'heal');
/** A record that attacks flyers. @param {ChessRecord | null | undefined} c */
export const hitsFly = (c) => !!c && !!c.canHitFly && !isHealer(c) && c.attackKind !== 'none';

/**
 * Legal tiles for a placement class, in reading order (top→bottom, left→right).
 * @param {Map<string, string>} map
 * @param {string} pos
 */
export function legalTiles(map, pos) {
  const out = [];
  for (let r = FIELD.r1; r >= FIELD.r0; r--) {
    for (let c = FIELD.c0; c <= FIELD.c1; c++) if (canPlace(map, pos, r, c)) out.push([r, c]);
  }
  return out;
}

/**
 * Board pieces in reading order: top row first (row desc), left to right within a row (col asc) — the battle input's order
 * (unit ids), the garrisons' dispatch order and the lists the views send. Not the deployment order: the battle deploys by
 * column (Battle.start; mergeTile follows that one).
 * @template T
 * @param {Map<string, T>} board
 */
export function boardOrder(board) {
  return [...board.entries()]
    .map(([k, p]) => { const [r, c] = parseKey(k); return { r, c, piece: p }; })
    .sort((a, b) => b.r - a.r || a.c - b.c);
}

/**
 * Index of the free slot to fill (right→left, config.economy.handFillOrder), or -1.
 * @param {ReadonlyArray<unknown>} arr
 */
export function freeSlot(arr) {
  for (let i = arr.length - 1; i >= 0; i--) if (arr[i] == null) return i;
  return -1;
}

/** @param {ReadonlyArray<unknown>} arr */
export function countFree(arr) {
  let n = 0;
  for (const x of arr) if (x == null) n++;
  return n;
}
