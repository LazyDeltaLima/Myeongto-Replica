// shared/drop.js — what a prep drop does (docs/rules/ui.md 「준비 단계의 놓기와 맞바꾸기」): whether the piece may go there, why
// not, and what becomes of the piece already there. The one judgement both sides read: the server moves what it says
// (server/match/player/placement.js `move`, player/items.js `equip` / `useArt`), the page lights the tiles and words the
// refusals from it (public/js/ui/gameLogic/placement.js `canPlace`). It changes nothing. Pure ESM: shared by the server
// and the browser.
//
// Each side hands its own state over in one shape (DropState): the pieces by tile and by slot, the deploy map
// (shared/deploy.js) and how it looks a piece's record up. What only one side knows stays with it: the server's Arts of
// the round and item effects; the page's own phase check and which message a drop sends.

import { ERR, GEO } from './constants.js';
import { DEFAULT_DIR, isDir } from './dir.js';
import { canPlace, inField, parseKey, summonExcludedKeys, summonRangeKeys, tileKey } from './deploy.js';
import { consumedOnEquip } from './itemRecord.js';

/** What the judgement reads of a piece. @typedef {{ uid: number, kind: string, id: string, ownerUid?: number, dir?: unknown, items?: ReadonlyArray<{ uid: number }> }} DropPiece */
/** Where the dropped piece (or an item's carrier) is: its slot `idx`, or its board tile `key`. @typedef {{ piece: DropPiece, area: string, idx?: number, key?: string }} DropFrom */
/** A summon owner's position: its tile key, the piece and its facing. @typedef {{ key: string, piece: DropPiece, dir: string }} OwnerAt */
/**
 * A player's prep state as the judgement reads it.
 * @typedef {{
 *   board: ReadonlyMap<string, DropPiece>, hand: ReadonlyArray<DropPiece | null | undefined>, temp: ReadonlyArray<DropPiece | null | undefined>,
 *   deploy: Map<string, string>, field: string, count: number, cap: number, bag: boolean,
 *   classOf: (piece: DropPiece) => string,
 *   tokenOf: (piece: DropPiece) => { ownerBeside?: unknown, ownerRange?: unknown, ownerRangeOutside?: unknown } | null | undefined,
 *   itemOf: (piece: DropPiece) => { itemType?: unknown, kind?: unknown, noDiy?: unknown } | null | undefined,
 *   isDiy: (piece: DropPiece) => boolean,
 *   gridOf: (owner: DropPiece) => number[][] | null | undefined,
 * }} DropState
 *   board: 'r,c' → piece; deploy: buildDeployMap on `field` (deploy.js DEPLOY_FIELDS); count / cap: operators deployed and allowed; bag: 规程's 装备区 (the
 *   five visible temp slots hold the items, the hand none); classOf: the placement class of a chess / token (positionClass
 *   of the body it is deployed as); gridOf: an operator's range grid under its loadout, facing RIGHT
 */

/** Every refusal: its error code and the server's developer-facing detail. */
const REFUSALS = Object.freeze(/** @type {const} */ ({
  slot: [ERR.BAD_TARGET],                                               // no such hand / 装备区 slot for this piece
  zone: [ERR.BAD_TARGET, 'items wait in the equipment zone'],           // 规程: equipment and 秘术 never wait in the hand
  handFull: [ERR.HAND_FULL],
  item: [ERR.BAD_TARGET, 'items are equipped, not placed'],
  tile: [ERR.BAD_TILE],                                                 // nothing is deployed there
  groundOnly: [ERR.BAD_TILE],                                           // a melee unit on a 高台
  highOnly: [ERR.BAD_TILE],                                             // a 远程位-only summon on the ground
  ownOwner: [ERR.BAD_TILE, 'its own owner'],
  ownerBeside: [ERR.BAD_TILE],
  ownerRange: [ERR.BAD_TILE],
  ownerRangeOutside: [ERR.BAD_TILE],
  noOwner: [ERR.BAD_TARGET, 'owner not deployed'],
  boardFull: [ERR.BOARD_FULL],
  occupied: [ERR.BAD_TILE, 'occupied'],
  notLoose: [ERR.BAD_TARGET],                                           // not an item of the hand / temp slots
  notArt: [ERR.BAD_TARGET, 'not an art'],
  notEquip: [ERR.BAD_TARGET, 'not equipment'],
  notChess: [ERR.BAD_TARGET],
  noDiy: [ERR.BAD_TARGET, 'diy'],
  replace: [ERR.BAD_TARGET, 'replace: not equipped on the target'],
}));
/** @typedef {keyof typeof REFUSALS} Why */
/** @typedef {{ ok: false, why: Why, code: string, detail?: string }} Refusal */
/**
 * A legal move. `act`: 'stay' (nothing changes), 'orient' (its own tile: only the facing), 'move'. `occupant`: what
 * becomes of the piece already there — 'swap' (to where the dropped one was) or 'hand' (to the hand, a summon onto its
 * stack); null = none, or it stays (a withdrawal onto a taken slot goes to `slot`).
 * @typedef {{ ok: true, act: 'stay' | 'orient' | 'move', occupant: 'swap' | 'hand' | null, slot?: number }} Move
 */

/** @param {Why} why @returns {Refusal} */
function no(why) {
  const [code, detail] = REFUSALS[why];
  return { ok: false, why, code, detail };
}
/** @param {Move['act']} act @param {Move['occupant']} [occupant] @returns {Move} */
const yes = (act, occupant = null) => ({ ok: true, act, occupant });

/**
 * A board piece's direction (default RIGHT).
 * @param {{ dir?: unknown, [key: string]: unknown } | null | undefined} piece
 * @returns {string}
 */
export const pieceDir = (piece) => (piece && isDir(piece.dir) ? piece.dir : DEFAULT_DIR);

/**
 * The k-th slot of a row of `n` (the hand, the five temp slots) in the order the row fills: right → left on the map the
 * player sees. The official client's ChessMapInfo.GetFirstEmptyHand walks the hand tiles of that map from the highest
 * column down; the right half of the boss field shows the row mirrored (shared/deploy.js fieldTile), so there slot 0 is
 * the rightmost and the first (docs/rules/ui.md 「준비 단계의 놓기와 맞바꾸기」).
 * @param {number} k @param {number} n @param {string} field the deploy field (Match.deployFieldOf)
 */
export const fillSlot = (k, n, field) => (field === 'bossR' ? k : n - 1 - k);

/**
 * Index of the free slot to fill (fillSlot's order), or -1.
 * @param {ReadonlyArray<unknown>} arr @param {string} field the deploy field
 */
export function freeSlot(arr, field) {
  for (let k = 0; k < arr.length; k++) {
    const i = fillSlot(k, arr.length, field);
    if (arr[i] == null) return i;
  }
  return -1;
}

/**
 * Equipment slots of a chess record: its `equipSlots` (规程 equipSlotNum — 机械 acrbot 4 / elite 6), else `perChess`.
 * @param {{ equipSlots?: unknown } | null | undefined} rec @param {number} [perChess] config economy.equipPerChess
 */
export function equipSlotsOf(rec, perChess = 2) {
  const n = rec?.equipSlots;
  return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : perChess;
}

/**
 * Where a summon piece's owner stands; null when it is off the board.
 * @param {DropState} s @param {DropPiece} piece @returns {OwnerAt | null}
 */
function summonOwnerAt(s, piece) {
  for (const [key, p] of s.board) if (p.uid === piece.ownerUid && p.kind === 'chess') return { key, piece: p, dir: pieceDir(p) };
  return null;
}

/**
 * The 'r,c' keys a summon bound to its owner may stand on (shared/deploy.js summonRangeKeys: the owner's attack range,
 * or the four tiles beside it), or null when it is not bound this way or its owner is not on the board.
 * @param {DropState} s @param {DropPiece | null | undefined} piece
 * @param {OwnerAt | null} [owner] the owner's position to use instead of its current one
 * @returns {Set<string> | null}
 */
export function summonRange(s, piece, owner = null) {
  if (piece?.kind !== 'token') return null;
  const at = owner || summonOwnerAt(s, piece);
  return summonRangeKeys(s.tokenOf(piece), at, () => at && s.gridOf(at.piece));
}

/**
 * The 'r,c' keys an outside-bound summon may NOT stand on (shared/deploy.js summonExcludedKeys), or null.
 * @param {DropState} s @param {DropPiece | null | undefined} piece @param {OwnerAt | null} [owner] as summonRange
 * @returns {Set<string> | null}
 */
export function summonExcluded(s, piece, owner = null) {
  if (piece?.kind !== 'token') return null;
  const at = owner || summonOwnerAt(s, piece);
  return summonExcludedKeys(s.tokenOf(piece), at, () => at && s.gridOf(at.piece));
}

/** Why the tile itself refuses a piece's placement class, or null. @param {DropState} s @param {DropPiece} piece @param {number} r @param {number} c @returns {Why | null} */
function classRefusal(s, piece, r, c) {
  const pos = s.classOf(piece);
  if (canPlace(s.deploy, pos, r, c)) return null;
  if (!inField(r, c) || !s.deploy.has(tileKey(r, c))) return 'tile';
  return pos === 'high' ? 'highOnly' : 'groundOnly';
}

/** Why a summon's bond to its owner refuses (r, c), or null. @param {DropState} s @param {DropPiece} piece @param {number} r @param {number} c @returns {Why | null} */
function ownerRefusal(s, piece, r, c) {
  const k = tileKey(r, c);
  const range = summonRange(s, piece);
  if (range && !range.has(k)) return s.tokenOf(piece)?.ownerBeside === true ? 'ownerBeside' : 'ownerRange';
  return summonExcluded(s, piece)?.has(k) ? 'ownerRangeOutside' : null;
}

/**
 * Whether a chess / token may stand on (r, c), whoever is there: a tile of its placement class and, for a summon whose
 * text binds it to its owner, one inside (`ownerRange`: 伺夜's 狼群, 缪尔赛思's 流形, Mon3tr's 重构体; `ownerBeside`) or
 * outside (`ownerRangeOutside`: 凯尔希·思衡托's 战术锚点) the owner's range.
 * @param {DropState} s @param {DropPiece} piece @param {number} r @param {number} c
 */
export const mayStand = (s, piece, r, c) => !classRefusal(s, piece, r, c) && !ownerRefusal(s, piece, r, c);

/**
 * Whether every bound summon of `owner` that the range from (key, dir) leaves out can go back onto its stack or into a
 * free hand / temp slot: the player's own re-orientation never costs a summon, as withdrawing one into a full hand is
 * refused.
 * @param {DropState} s @param {DropPiece} owner @param {string} key @param {string} dir
 */
function roomForOutOfRange(s, owner, key, dir) {
  const at = { key, piece: owner, dir };
  const slots = [...s.hand, ...s.temp];
  const needSlot = new Set();
  for (const [k, p] of s.board) {
    if (p.kind !== 'token' || p.ownerUid !== owner.uid) continue;
    if (slots.some((x) => x?.kind === 'token' && x.ownerUid === owner.uid && x.id === p.id)) continue;
    const range = summonRange(s, p, at);
    if ((range && !range.has(k)) || summonExcluded(s, p, at)?.has(k)) needSlot.add(p.id);
  }
  return needSlot.size <= slots.filter((p) => p == null).length;
}

/**
 * g.move of the piece at `from` onto a board tile, a hand slot or a slot of 规程's 装备区. `dir`: the facing it is given;
 * without one (the page, before the direction step) a drop on the piece's own tile is an 'orient' whatever the facing.
 * @param {DropState} s @param {DropFrom} from
 * @param {{ area: 'board', row: number, col: number } | { area: 'hand' | 'temp', idx: number }} to
 * @param {string | null} [dir]
 * @returns {Move | Refusal}
 */
export function judgeMove(s, from, to, dir = null) {
  if (to.area === 'board') return judgeBoard(s, from, to.row, to.col, dir);
  if (to.area === 'hand') return judgeHand(s, from, to.idx);
  // 规程's 装备区: an item moves between its five slots; the hidden queue behind them is not reachable, and elsewhere the
  // temp row is overflow nothing is dropped into
  const inBag = (/** @type {number | undefined} */ i) => s.bag && Number.isInteger(i) && Number(i) >= 0 && Number(i) < GEO.TEMP_SIZE;
  if (to.area !== 'temp' || from.piece.kind !== 'item' || from.area !== 'temp' || !inBag(from.idx) || !inBag(to.idx)) return no('slot');
  if (to.idx === from.idx) return yes('stay');
  return yes('move', s.temp[to.idx] ? 'swap' : null);
}

/**
 * Onto a hand slot. From the board (撤退): into that slot, or the first free one when it is taken — never a swap; a hand
 * without a free slot refuses it, whatever would leave it (the operator's own summon stacks) and for a summon whose
 * stack is there too. From the hand / temp: move, or swap with the piece there.
 * @param {DropState} s @param {DropFrom} from @param {number} idx
 * @returns {Move | Refusal}
 */
function judgeHand(s, { piece, area, idx: own }, idx) {
  if (!Number.isInteger(idx) || idx < 0 || idx >= s.hand.length) return no('slot');
  if (s.bag && piece.kind === 'item') return no('zone');
  if (area === 'hand' && own === idx) return yes('stay');
  const taken = s.hand[idx] != null;
  if (area !== 'board') return yes('move', taken ? 'swap' : null);
  const free = freeSlot(s.hand, s.field);
  return free < 0 ? no('handFull') : { ...yes('move'), slot: taken ? free : idx };
}

/**
 * Onto a board tile. An operator onto an operator from the board swaps when that one may stand on the tile it left; every
 * other piece in the way goes to the hand (a summon never swaps). From the hand an operator needs a free deployment
 * unless it takes an operator's place, a summon its owner on the board; a summon never takes its own owner's tile.
 * @param {DropState} s @param {DropFrom} from @param {number} r @param {number} c @param {string | null} dir
 * @returns {Move | Refusal}
 */
function judgeBoard(s, from, r, c, dir) {
  const piece = from.piece;
  if (piece.kind === 'item') return no('item');
  const key = tileKey(r, c);
  const occ = s.board.get(key) || null;
  const token = piece.kind === 'token';
  const why = classRefusal(s, piece, r, c) || (token && occ && occ.uid === piece.ownerUid ? 'ownOwner' : null) || ownerRefusal(s, piece, r, c);
  if (why) return no(why);
  if (from.area === 'board') {
    if (from.key === key) {
      if (dir && pieceDir(piece) === dir) return yes('stay');
      return dir && !token && !roomForOutOfRange(s, piece, key, dir) ? no('handFull') : yes('orient');
    }
    if (!occ) return yes('move');
    const [sr, sc] = parseKey(/** @type {string} */ (from.key)); // a board piece has its tile
    return yes('move', !token && occ.kind === 'chess' && mayStand(s, occ, sr, sc) ? 'swap' : 'hand');
  }
  if (token) {
    if (![...s.board.values()].some((p) => p.uid === piece.ownerUid)) return no('noOwner');
  } else if (occ?.kind !== 'chess' && s.count >= s.cap) return no('boardFull');
  return yes('move', occ ? 'hand' : null);
}

/** Whether `from` is an item waiting in the hand or the temp slots. @param {DropFrom | null | undefined} from @returns {from is DropFrom} */
const looseItem = (from) => from?.piece.kind === 'item' && (from.area === 'hand' || from.area === 'temp');

/**
 * g.equip: the item at `item` onto the operator at `target`, in place of `replaceUid`, one it wears (a carrier with every
 * slot used; absent ⇒ the oldest). `consume`: the item resolves at once and takes no slot. Whether it completes a merge
 * instead of being worn is shared/merge.js completesItemMerge.
 * @param {DropState} s @param {DropFrom | null | undefined} item @param {DropFrom | null | undefined} target
 * @param {number | null} [replaceUid]
 * @returns {{ ok: true, consume: boolean } | Refusal}
 */
export function judgeEquip(s, item, target, replaceUid = null) {
  if (!looseItem(item)) return no('notLoose');
  const rec = s.itemOf(item.piece);
  if (rec?.itemType !== 'EQUIP') return no('notEquip');
  if (target?.piece.kind !== 'chess' || target.area === 'equipped') return no('notChess');
  // an item whose text forbids a 自选 carrier (data `noDiy`: 信标 "无法装备给自编干员", every season's key)
  if (rec.noDiy && s.isDiy(target.piece)) return no('noDiy');
  if (replaceUid != null && !(target.piece.items || []).some((x) => x.uid === replaceUid)) return no('replace');
  return { ok: true, consume: consumedOnEquip(rec) };
}

/**
 * g.art: the 秘术 at `from` used on (r, c) — a deployable tile (either class) with no piece on it.
 * @param {DropState} s @param {DropFrom | null | undefined} from @param {number} r @param {number} c
 * @returns {{ ok: true } | Refusal}
 */
export function judgeArt(s, from, r, c) {
  if (!looseItem(from)) return no('notLoose');
  if (s.itemOf(from.piece)?.itemType !== 'MAGIC') return no('notArt');
  if (!canPlace(s.deploy, 'all', r, c)) return no('tile');
  return s.board.has(tileKey(r, c)) ? no('occupied') : { ok: true };
}
