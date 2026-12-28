// shared/merge.js — counting towards a merge: how many normal copies of an operator or an item a player owns, and whether
// one more completes the merge. The one count both sides read: the server merges by it (server/match/player/acquire.js,
// player/items.js `equip`), the page says where a purchase's elite will appear and whether an equip merges instead of
// replacing (public/js/ui/gameLogic/shop.js, gameLogic/placement.js). How many copies a merge takes and what it gives
// is the piece's own record (`upgradeNum`: 3, 风丸 2; an item 2). Pure ESM: shared by the server and the browser.

import { itemMerge } from './itemRecord.js';

/** What the count reads of a piece. @typedef {{ uid?: number, kind: string, id: string, items?: ReadonlyArray<{ uid?: number, id: string }> }} MergePiece */
/** Everything a player owns: board, hand and temp slots (its hidden queue too), empty slots allowed. @typedef {Iterable<MergePiece | null | undefined>} Owned */
/** The fields of a chess.json record the count reads. @typedef {{ baseId?: string, goldenId?: string | null, isGolden?: boolean, upgradeNum?: number }} MergeChess */
/** @typedef {(id: string) => MergeChess | null | undefined} ChessOf */

/**
 * The merge of a chess: the copies it takes and the elite it gives; null for an elite (it never merges) or no record.
 * @param {MergeChess | null | undefined} rec
 * @returns {{ need: number, into: string } | null}
 */
export function chessMerge(rec) {
  return rec && !rec.isGolden && rec.goldenId && rec.upgradeNum ? { need: rec.upgradeNum, into: rec.goldenId } : null;
}

/**
 * Whether a piece is a normal copy of the operator `baseId`.
 * @param {MergePiece | null | undefined} p @param {string} baseId @param {ChessOf} chessOf
 */
export function isCopyOf(p, baseId, chessOf) {
  if (p?.kind !== 'chess') return false;
  const rec = chessOf(p.id);
  return !rec?.isGolden && (rec?.baseId || p.id) === baseId;
}

/** Normal copies of the operator `baseId` owned. @param {Owned} owned @param {string} baseId @param {ChessOf} chessOf */
export function chessCopies(owned, baseId, chessOf) {
  let n = 0;
  for (const p of owned) if (isCopyOf(p, baseId, chessOf)) n++;
  return n;
}

/** Whether gaining one more `chessId` completes its merge. @param {Owned} owned @param {string} chessId @param {ChessOf} chessOf */
export function completesChessMerge(owned, chessId, chessOf) {
  const rec = chessOf(chessId);
  const merge = chessMerge(rec);
  return !!merge && chessCopies(owned, rec?.baseId || chessId, chessOf) + 1 >= merge.need;
}

/**
 * Whether one more copy of the item `id` completes its merge; the copies in the hand, in the temp slots and worn by an
 * operator all count. `except`: the uid of an owned copy that is itself the one more (an item about to be equipped).
 * @param {Owned} owned @param {string} id
 * @param {(id: string) => Parameters<typeof itemMerge>[0]} itemOf @param {number | null} [except]
 */
export function completesItemMerge(owned, id, itemOf, except = null) {
  const merge = itemMerge(itemOf(id));
  if (!merge) return false;
  let n = 0;
  const count = (/** @type {{ uid?: number, id: string }} */ it) => { if (it.id === id && (except == null || it.uid !== except)) n++; };
  for (const p of owned) {
    if (p?.kind === 'item') count(p);
    else if (p?.kind === 'chess') for (const it of p.items || []) count(it);
  }
  return n + 1 >= merge.need;
}
