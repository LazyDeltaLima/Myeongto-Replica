// render/fxprep.js — 2026-12-22 (docs/rules/fx.md 「준비 단계의 판 이펙트」): the effects the official prep lays on the board's
// tiles, AutoChessEffectManager's four of battle_misc_table miscConfig.AUTOCHESS.effectConfig:
//   place    `buildableTileHintEffect`           on the one tile the dragged piece may be put on, moved along with it
//   deck     `deckRegionEffect`                  the frame round the ten bench slots while a piece is dragged
//   warning  `tempChessRegionClearWarningEffect` on every overflow slot that holds a piece (it is cleared at the round's end)
//   gain     `maskEffectWhenGainChess`           once on the bench slot a newly gained piece lands on
// The first three are held through fxgame.js setBandTiles, the last played by playOnTile (render/app.js). Pure functions.

import { GEO } from '../../../shared/constants.js';
import { dragStandTile, sameSlot } from './drag.js';

/** @import { DragSlot, DragOutside } from './drag.js' */

/** The bundle of the four, and effectConfig's prefab names. */
export const PREP_FX_BUNDLE = 'map';
export const PREP_FX = Object.freeze({
  place: 'map_act1autochess_place_01',
  deck: 'map_act1autochess_target_01',
  warning: 'map_act1autochess_warning_01',
  gain: 'map_act1autochess_gainchess_01',
});

/**
 * The tile (board space) wearing the place hint for a `pieceDragMove` payload: the legal drop target (AutoChessDragState
 * `_CheckBuildable`, ours `canPlace`), or the piece's own bench slot — the client counts every bench slot it may go back
 * to, while drag.js calls that drop "no move". null: no hint.
 * @param {{ legal?: unknown, target?: DragSlot | DragOutside | null }} move
 * @param {DragSlot | null | undefined} from
 */
export function placeHintTile(move, from) {
  const t = move.target;
  if (t && t.area === 'hand' && sameSlot(t, from)) return { row: GEO.HAND_ROW, col: t.idx, bench: true };
  return dragStandTile(move);
}

/**
 * Whether the bench frame shows for a drag (`_ValidateTurnOnHandTileMarkEffect`): a bench slot is free, or the dragged
 * summon's own stack is on the bench. The dragged piece's own slot still counts as taken.
 * @param {readonly { area?: unknown, idx?: unknown, uid?: unknown, piece?: { kind?: unknown } | null }[]} pieces
 * @param {unknown} uid the dragged piece
 */
export function deckFrameOn(pieces, uid) {
  const bench = pieces.filter((e) => e.area === 'hand');
  return new Set(bench.map((e) => e.idx)).size < GEO.HAND_SIZE || bench.some((e) => e.uid === uid && e.piece?.kind === 'token');
}

/**
 * The displayed column the bench frame hangs on: the middle one, rounded down, of the displayed bench (`_UpdateDeckMarkEffect`;
 * the prefab itself is half a tile to the right) — also on the mirrored right half of the Final Assault prep.
 * @param {(row: number, col: number) => { col: number }} toDisp
 */
export const deckFrameCol = (toDisp) => Math.floor((toDisp(GEO.HAND_ROW, 0).col + toDisp(GEO.HAND_ROW, GEO.HAND_SIZE - 1).col) / 2);

/**
 * The overflow slots that hold a piece, as board tiles (`_OnChessMapChanged`). None in a season whose five slots are the
 * equipment zone (`bag`): nothing there is cleared [ASSUMED: the zone is newer than the client read].
 * @param {readonly { area?: unknown, idx?: unknown }[]} pieces @param {unknown} bag m.private.bag
 */
export function tempWarnTiles(pieces, bag) {
  if (Number(bag) > 0) return [];
  return pieces.filter((e) => e.area === 'temp').map((e) => ({ row: GEO.TEMP_ROW, col: GEO.TEMP_C0 + Number(e.idx) }));
}
