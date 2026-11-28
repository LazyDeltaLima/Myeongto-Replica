// public/js/render/promote.js — which prep pieces were just promoted (精锐晋升), for the merge cue of render/app.js setPrep,
// and which kept pieces the official client builds again (remadeOf: their drop-in and placement sound).
//
// A merge replaces the consumed normal copies by ONE new elite piece in the same m.private update: on the board tile of
// the consumed copy that deploys first when a copy was deployed (PRTS 卫戍协议/帮助 "若消耗已部署至作战区的干员，则发送至
// 作战区对应位置"; server board.js mergeTile), else in the hand / temp. So a promotion = a chess piece with a new uid that is
// an elite, while normal copies of the same operator (same baseId) vanished from the previous state. The cue then plays
// on the elite (fx.promote: gold pillar + rings, streaks from the vanished copies) instead of the plain deploy flash.

/**
 * A prep piece as setPrep lists it (render/app.js prepPieces): the fields read here.
 * @typedef {{ kind?: string, id: string, golden?: boolean, [key: string]: unknown }} PromotePiece
 * @typedef {(id: string) => { baseId?: string, isGolden?: boolean } | null | undefined} ChessOf
 */

/**
 * @template {{ uid: number, area: string, piece: PromotePiece }} E
 * @param {Array<E>} prev entries of the previous setPrep (render/app.js prepPieces)
 * @param {Array<E>} next entries of this setPrep
 * @param {ChessOf} chessOf chess record lookup (`baseId`, `isGolden`)
 * @returns {Map<number, Array<E>>} new elite uid → the vanished copies (prev entries)
 */
export function promotionsOf(prev, next, chessOf) {
  /** @type {Map<number, Array<E>>} */
  const out = new Map();
  if (!Array.isArray(prev) || !prev.length || !Array.isArray(next)) return out;
  const before = new Set(prev.map((e) => e.uid));
  const now = new Set(next.map((e) => e.uid));
  const baseOf = (/** @type {string} */ id) => chessOf(id)?.baseId || id;
  const isElite = (/** @type {PromotePiece} */ p) => !!(p?.golden || chessOf(p?.id)?.isGolden);
  const gone = prev.filter((e) => e.piece?.kind === 'chess' && !now.has(e.uid) && !isElite(e.piece));
  if (!gone.length) return out;
  /** @type {Set<number>} */
  const used = new Set();
  for (const e of next) {
    if (e.piece?.kind !== 'chess' || before.has(e.uid) || !isElite(e.piece)) continue;
    const base = baseOf(e.piece.id);
    const copies = gone.filter((g) => !used.has(g.uid) && baseOf(g.piece.id) === base);
    if (!copies.length) continue;
    for (const g of copies) used.add(g.uid);
    out.set(e.uid, copies);
  }
  return out;
}

/**
 * The pieces whose dummy the official client makes again although the instance stays (same uid): its chess id changed
 * (an in-place promotion, 博士投影 / 升华 — PlayerState.promote), or it stays on the board on another tile or facing
 * another way (a board → board move, a swap, a turn on its own tile), or it lands on another hand slot (a move or a swap
 * in the hand, one from the temp row, a withdrawal from the board). The client's MainGameInPrepare._UpdateDummyOnTile
 * compares every tile's dummy with the map's piece (instId, chess id, token or not, and the direction of a piece on the
 * battle field) and makes a new one for any difference; a dragged dummy goes back to its first tile (MarkReturned), so a
 * moved piece's new tile has none — on the hand tiles as on the battle field. The new dummy drops in (born animation) and
 * sounds ON_UNIT_BORN like any placement (_PlayAudioWhenCharacterPlaced does not tell the battle field from the hand).
 * A bench → board placement has its own branch in render/app.js setPrep (a new board piece). docs/rules/audio.md
 * 「배치 효과음」 「합성 정예의 배치음」.
 * @param {Array<{ uid: number, area: string, row?: number | null, col?: number | null, idx?: number | null, piece: PromotePiece }>} prev entries of the previous setPrep
 * @param {Array<{ uid: number, area: string, row?: number | null, col?: number | null, idx?: number | null, piece: PromotePiece }>} next entries of this setPrep
 * @returns {Set<number>} their uids
 */
export function remadeOf(prev, next) {
  /** @type {Set<number>} */
  const out = new Set();
  if (!Array.isArray(prev) || !Array.isArray(next)) return out;
  const was = new Map(prev.map((e) => [e.uid, e]));
  // a board piece without a stored dir faces the server default RIGHT
  const dirOf = (/** @type {PromotePiece} */ p) => (typeof p?.dir === 'string' ? p.dir.toUpperCase() : 'RIGHT');
  for (const e of next) {
    const g = was.get(e?.uid);
    if (!g || !e.piece || !g.piece) continue;
    if (g.piece.id !== e.piece.id) out.add(e.uid);
    else if (g.area === 'board' && e.area === 'board' && (g.row !== e.row || g.col !== e.col || dirOf(g.piece) !== dirOf(e.piece))) out.add(e.uid);
    // a hand slot it did not stand on: a move or a swap in the hand, from the temp row, back from the board
    else if (e.area === 'hand' && (g.area !== 'hand' || g.idx !== e.idx)) out.add(e.uid);
  }
  return out;
}

/**
 * The elite chess pieces new in `next` (a uid `prev` lacks), each once, in `next`'s order — the official client's
 * ChessMapInfo._CheckSelfNewGainedChess → _OnSelfGainedNewChess plays ON_ACT1AUTOCHESS_CHAR_BONUS for every new elite
 * operator instance of the own map in the prep, whatever made it: a merge's elite (promotionsOf), one bought, granted
 * (a strategy, a reward, a 特质) or the 升华 buy. An elite that only moved keeps its uid (none); an in-place promotion
 * (博士投影, PlayerState.promote) keeps it too. The caller decides when the previous state counts (render/app.js setPrep:
 * not the first state of a page). docs/rules/audio.md 「배치 효과음」 「정예 합성음」.
 * @param {Array<{ uid: number, piece: PromotePiece }>} prev entries of the previous setPrep
 * @param {Array<{ uid: number, piece: PromotePiece }>} next entries of this setPrep
 * @param {ChessOf} chessOf chess record lookup (`isGolden`)
 * @returns {number[]} the new elites' uids
 */
export function newElitesOf(prev, next, chessOf) {
  if (!Array.isArray(next)) return [];
  /** @type {Set<number>} */
  const seen = new Set(Array.isArray(prev) ? prev.map((e) => e.uid) : []);
  /** @type {number[]} */
  const out = [];
  for (const e of next) {
    if (e?.piece?.kind !== 'chess' || seen.has(e.uid)) continue;
    seen.add(e.uid);
    if (e.piece.golden || chessOf(e.piece.id)?.isGolden) out.push(e.uid);
  }
  return out;
}

/** The client's queue order of one prep refresh: MainGameInPrepare._Refresh walks the battle-field tiles, then the hand's. */
const QUEUE_RANK = { board: 0, hand: 1, temp: 2 };

/**
 * The client's item type of a prep piece's dummy (`AutoChessBattleUtil.GetChessType` → `AutoChessItemType`): an
 * operator CHAR, a summon TOKEN, an item its table `itemType` (EQUIP / MAGIC).
 * @param {{ kind?: string, itemType?: string | null } | null | undefined} info the piece info (render/app.js pieceInfo)
 * @returns {string}
 */
export function dummyTypeOf(info) {
  if (info?.kind === 'token') return 'TOKEN';
  if (info?.kind === 'item') return info.itemType || 'EQUIP';
  return 'CHAR';
}

/**
 * Which drop-ins of one prep state sound their placement. The official client queues a dummy for every tile that
 * changed (MainGameInPrepare._Refresh: the battle-field tiles, then the hand's), builds one per tick
 * (AutoChessDummyManager.OnTick) and its _PlayAudioWhenCharacterPlaced returns silently while the queue still holds a
 * dummy of the same item type — so a state that brings several sounds only the last of each type (an auto-deploy of
 * 8–12 pieces, two merges at once, a swap, the board after a battle). Within an area our state's order stands in for the
 * tile set's [추정·엔진: the tile indexer's set order is not read]; the hand's 临时整备区 row goes after the hand.
 * docs/rules/audio.md 「배치 효과음」 「합성 정예의 배치음」.
 * @param {Array<{ uid: number, area: string, type: string }>} drops this state's drop-ins with a sound, in setPrep's order
 * @returns {Set<number>} the uids that sound
 */
export function placementSoundsOf(drops) {
  /** @type {Map<string, number>} */
  const last = new Map();
  const order = drops.map((d, i) => ({ d, i, r: QUEUE_RANK[/** @type {keyof typeof QUEUE_RANK} */ (d.area)] ?? 3 }))
    .sort((x, y) => x.r - y.r || x.i - y.i);
  for (const { d } of order) last.set(d.type, d.uid);
  return new Set(last.values());
}
