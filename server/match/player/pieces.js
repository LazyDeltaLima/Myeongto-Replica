// server/match/player/pieces.js — PlayerState methods: piece bookkeeping — new pieces, lookup by uid (board / hand /
// temp / equipped), the chess locations, detach and stow (hand first, overflow temp; a free hand slot pulls a temp piece
// in, _fillHandFromTemp), the per-piece round counters (拉普兰德), pool copies back to the shared pool (a 自选 piece's to
// the player's own stock), and summon stacks (removal, lifting, counts, the stack granted for an owner — a 自选 owner's
// from its pick, player/diy.js placeableTokens).
// Installed on PlayerState.prototype by server/match/PlayerState.js (a method container: never instantiated; `this` is
// the player state).

/** @import { PlayerState } from '../PlayerState.js' */
import { tileKey, boardOrder, fillSlot, freeSlot } from '../board.js';
import { TEMP_SIZE } from './common.js';

/**
 * An owned piece (chess, token or item): the fields every piece has, and what the code sets on some (a chess's `dir`,
 * a raised `sellPrice`, an item's `deferMerge` …).
 * @typedef {{ uid: number, kind: string, id: string, items?: Piece[], count?: number, ownerUid?: number,
 *   poolCopies: number, boughtRound: number, meta: Record<string, any>, [field: string]: any }} Piece
 */
/**
 * Where `find` located a piece: a hand / temp slot, a board tile, or the item slots of a holder.
 * @typedef {{ piece: Piece, area: 'hand'|'temp', idx: number, key?: undefined, holder?: undefined }
 *   | { piece: Piece, area: 'board', key: string, idx?: undefined, holder?: undefined }
 *   | { piece: Piece, area: 'equipped', holder: Piece, idx?: undefined, key?: undefined }} PieceLoc
 */

export class PlayerPieces {
  /**
   * @param {string} kind @param {string} id @param {Record<string, any>} [extra]
   * @returns {Piece}
   * @this {PlayerState}
   */
  newPiece(kind, id, extra = {}) {
    return { uid: this.m.nextUid(), kind, id, items: kind === 'chess' ? [] : undefined, count: kind === 'token' ? 1 : undefined, ownerUid: undefined, poolCopies: 0, boughtRound: this.m.round, meta: {}, ...extra };
  }

  /**
   * Locate a piece by uid. Returns { piece, area: 'board'|'hand'|'temp'|'equipped', idx?, key?, holder? } or null.
   * @param {unknown} uid
   * @returns {PieceLoc | null}
   * @this {PlayerState}
   */
  find(uid) {
    if (!Number.isInteger(uid)) return null;
    for (let i = 0; i < this.hand.length; i++) {
      const p = this.hand[i];
      if (!p) continue;
      if (p.uid === uid) return { piece: p, area: 'hand', idx: i };
      if (p.items) for (const it of p.items) if (it.uid === uid) return { piece: it, area: 'equipped', holder: p };
    }
    for (let i = 0; i < this.temp.length; i++) {
      const p = this.temp[i];
      if (!p) continue;
      if (p.uid === uid) return { piece: p, area: 'temp', idx: i };
      if (p.items) for (const it of p.items) if (it.uid === uid) return { piece: it, area: 'equipped', holder: p };
    }
    for (const [key, p] of this.board) {
      if (p.uid === uid) return { piece: p, area: 'board', key };
      if (p.items) for (const it of p.items) if (it.uid === uid) return { piece: it, area: 'equipped', holder: p };
    }
    return null;
  }

  /**
   * Every owned chess piece: board (reading order, board.js boardOrder) then hand then temp.
   * @returns {Piece[]}
   * @this {PlayerState}
   */
  allChess() {
    /** @type {Piece[]} */
    const out = [];
    for (const { piece } of boardOrder(this.board)) if (piece.kind === 'chess') out.push(piece);
    for (const p of this.hand) if (p && p.kind === 'chess') out.push(p);
    for (const p of this.temp) if (p && p.kind === 'chess') out.push(p);
    return out;
  }

  /**
   * Locations of owned pieces, in merge-consumption preference order: temp, hand (left→right), board (reading order).
   * @returns {PieceLoc[]}
   * @this {PlayerState}
   */
  _chessLocations() {
    /** @type {PieceLoc[]} */
    const out = [];
    for (let i = 0; i < this.temp.length; i++) { const p = this.temp[i]; if (p && p.kind === 'chess') out.push({ piece: p, area: 'temp', idx: i }); }
    for (let i = 0; i < this.hand.length; i++) { const p = this.hand[i]; if (p && p.kind === 'chess') out.push({ piece: p, area: 'hand', idx: i }); }
    for (const { r, c, piece } of boardOrder(this.board)) if (piece.kind === 'chess') out.push({ piece, area: 'board', key: tileKey(r, c) });
    return out;
  }

  /**
   * Remove a located piece from its container (no side effects).
   * @param {PieceLoc | null} loc
   * @this {PlayerState}
   */
  _detach(loc) {
    if (!loc) return;
    if (loc.area === 'hand') this.hand[loc.idx] = null;
    else if (loc.area === 'temp') { this.temp[loc.idx] = null; this._tempDue.delete(loc.piece.uid); }
    else if (loc.area === 'board') this.board.delete(loc.key);
    else if (loc.area === 'equipped') {
      const i = /** @type {Piece[]} */ (loc.holder.items).indexOf(loc.piece);
      if (i >= 0) /** @type {Piece[]} */ (loc.holder.items).splice(i, 1);
    }
  }

  /**
   * Put a piece into the hand (shared/drop.js fillSlot's order) or, when `allowTemp`, the expandable temp queue (due at the deadline of the first prep
   * in which the player can act on it, _tempDueNow). Returns 'hand' | 'temp' | null. A piece put into temp while a hand
   * slot is free (`toTemp`) moves into the hand at the next recompute (_fillHandFromTemp).
   * @param {Piece} piece
   * @param {{ allowTemp?: boolean, toTemp?: boolean, preferIdx?: number | null }} [opts]
   * @returns {'hand' | 'temp' | null}
   * @this {PlayerState}
   */
  stow(piece, { allowTemp = true, toTemp = false, preferIdx = null } = {}) {
    if (this.bagMode) return this._stowZone(piece, { allowTemp, toTemp, preferIdx });
    if (!toTemp) {
      if (Number.isInteger(preferIdx) && /** @type {number} */ (preferIdx) >= 0 && /** @type {number} */ (preferIdx) < this.hand.length && this.hand[/** @type {number} */ (preferIdx)] == null) {
        this.hand[/** @type {number} */ (preferIdx)] = piece;
        return 'hand';
      }
      const i = freeSlot(this.hand, this.deployField);
      if (i >= 0) { this.hand[i] = piece; return 'hand'; }
      if (!allowTemp) return null;
    }
    // Five visible slots are a window, not a capacity limit. Once resources are queued, append
    // new gains behind them; recompute fills visible holes without changing an in-progress merge's indices.
    const j = this.temp.length > TEMP_SIZE ? -1 : freeSlot(this.temp, this.deployField);
    this._putTemp(j >= 0 ? j : this.temp.length, piece);
    return 'temp';
  }

  /**
   * stow in 规程 (bagMode): an item into the 装备区 (the five visible temp slots, in the hand's order), an operator or
   * a summon stack into the hand; what its zone has no room for joins the hidden queue behind the five (temp[5…], due at
   * the deadline as any overflow, _putTemp) — or, `allowTemp` false, is refused (null). `toTemp` (an operator: wait in
   * the queue although the hand has room — the next recompute pulls it in) means nothing for an item, whose zone is the
   * temp row. Returns 'hand' | 'temp' | null.
   * @param {Piece} piece
   * @param {{ allowTemp: boolean, toTemp: boolean, preferIdx: number | null }} opts
   * @returns {'hand' | 'temp' | null}
   * @this {PlayerState}
   */
  _stowZone(piece, { allowTemp, toTemp, preferIdx }) {
    const bag = this.zoneOf(piece.kind) === 'bag';
    if (bag || !toTemp) {
      if (!bag && Number.isInteger(preferIdx) && /** @type {number} */ (preferIdx) >= 0 && /** @type {number} */ (preferIdx) < this.hand.length && this.hand[/** @type {number} */ (preferIdx)] == null) {
        this.hand[/** @type {number} */ (preferIdx)] = piece;
        return 'hand';
      }
      const i = this.freeZoneSlot(piece.kind);
      if (i >= 0) {
        if (bag) { this._putTemp(i, piece); return 'temp'; }
        this.hand[i] = piece;
        return 'hand';
      }
      if (!allowTemp) return null;
    }
    this._putTemp(Math.max(TEMP_SIZE, this.temp.length), piece);
    return 'temp';
  }

  /**
   * Overflow refill order: the visible row in the order it fills (shared/drop.js fillSlot), then the hidden queue
   * (bagMode: the queue only).
   * @this {PlayerState}
   */
  tempPieces() {
    if (this.bagMode) return this.temp.slice(TEMP_SIZE).filter((p) => p != null);
    const { deployField: field, temp } = this;
    return Array.from({ length: TEMP_SIZE }, (_, k) => temp[fillSlot(k, TEMP_SIZE, field)]).concat(temp.slice(TEMP_SIZE)).filter((p) => p != null);
  }

  /**
   * _fillHandFromTemp in 规程 (bagMode): the hidden queue, in arrival order [ASSUMED·서버], into a free slot of each
   * piece's own zone — an operator / summon stack into the hand, an item into the 装备区 (no deadline there) — the rest
   * stays queued, compacted. A piece in the wrong zone (none is put there; a state set up by hand) is moved to its own
   * zone or the queue first. Returns the number moved into the hand.
   * @this {PlayerState}
   */
  _fillZones() {
    let moved = 0;
    for (let i = 0; i < this.hand.length; i++) {
      const p = this.hand[i];
      if (p && this.zoneOf(p.kind) === 'bag') { this.hand[i] = null; this._stowZone(p, { allowTemp: true, toTemp: false, preferIdx: null }); }
    }
    for (let j = 0; j < TEMP_SIZE; j++) {
      const p = this.temp[j];
      if (p && this.zoneOf(p.kind) !== 'bag') { this._detach({ piece: p, area: 'temp', idx: j }); this._putTemp(Math.max(TEMP_SIZE, this.temp.length), p); }
    }
    const queue = this.temp.slice(TEMP_SIZE).filter((p) => p != null);
    const rest = [];
    this.temp.length = TEMP_SIZE;
    for (const p of queue) {
      const bag = this.zoneOf(p.kind) === 'bag';
      const i = this.freeZoneSlot(p.kind);
      if (i < 0) { rest.push(p); continue; }
      this._tempDue.delete(p.uid);
      if (bag) this._putTemp(i, p);
      else { this.hand[i] = p; moved++; }
    }
    // moving within the queue keeps each piece's deadline
    for (const p of rest) this.temp.push(p);
    return moved;
  }

  /**
   * PRTS help's hand-area rule: free regular slots automatically receive overflow.
   * Refill order [ASSUMED]: visible slots in the order they fill, followed by the hidden queue in arrival order (the
   * client's OptimizeHandMap takes the temp pieces in the order of the server's position list);
   * each piece takes the hand's next free slot (freeSlot). Recompute runs this after sales, deployments,
   * merges, item use and summon removal. Moving into the hand clears the piece's temp deadline;
   * moving within the visible window keeps it. Returns the number moved into the regular hand.
   * @returns {number}
   * @this {PlayerState}
   */
  _fillHandFromTemp() {
    if (this.bagMode) return this._fillZones();
    let moved = 0;
    const field = this.deployField;
    const indices = Array.from({ length: TEMP_SIZE }, (_, k) => fillSlot(k, TEMP_SIZE, field))
      .concat(Array.from({ length: Math.max(0, this.temp.length - TEMP_SIZE) }, (_, i) => TEMP_SIZE + i));
    for (const j of indices) {
      const p = this.temp[j];
      if (!p) continue;
      const i = freeSlot(this.hand, this.deployField);
      if (i < 0) break;
      this._detach({ piece: p, area: 'temp', idx: j });
      this.hand[i] = p;
      moved++;
    }
    if (this.temp.length > TEMP_SIZE) {
      // Keep the oldest five visible and refill them after sales, deployments, equipment use or merges.
      // Moving within temp preserves each UID's existing prep deadline.
      const pending = this.tempPieces();
      // through a cast, so that the part does not declare a `temp` of its own (it would win in the merged PlayerState
      // type as `any[] | undefined`: types/README.md "Split classes")
      /** @type {PlayerState} */ (this).temp = new Array(TEMP_SIZE).fill(null);
      pending.forEach((p, i) => { this.temp[i < TEMP_SIZE ? fillSlot(i, TEMP_SIZE, field) : i] = p; });
    }
    return moved;
  }

  /**
   * Per-piece counter of the current round (`piece.meta.round` = { r, n: { key: count } }): 0 for a key not counted yet
   * this round. The counters belong to the operator: a move keeps them, a new piece (bought, granted, transformed, or
   * an elite merged this round — _mergeChess carries none over: GitHub #169, the owner's decision of 2026-10-06)
   * starts at 0 — 拉普兰德's "本回合首次主动刷新" is the first manual refresh she witnesses (player feedback after 0.1.0,
   * garrisons/meta.js).
   * @param {Piece | null | undefined} piece @param {string} key
   * @this {PlayerState}
   */
  pieceRoundCount(piece, key) {
    const rc = piece && piece.meta && piece.meta.round;
    return rc && rc.r === this.m.round && Number.isFinite(rc.n[key]) ? rc.n[key] : 0;
  }

  /**
   * Add `n` to a piece's counter of the current round (pieceRoundCount); returns the new count.
   * @param {Piece | null | undefined} piece @param {string} key @param {number} [n]
   * @this {PlayerState}
   */
  bumpPieceRoundCount(piece, key, n = 1) {
    if (!piece || typeof key !== 'string' || !Number.isFinite(n)) return 0;
    if (!piece.meta || typeof piece.meta !== 'object') piece.meta = {};
    const v = this.pieceRoundCount(piece, key) + n;
    if (!piece.meta.round || piece.meta.round.r !== this.m.round) piece.meta.round = { r: this.m.round, n: {} };
    piece.meta.round.n[key] = v;
    return v;
  }

  /**
   * Return a piece's pool copies — to the shared pool, or a 自选 piece's to this player's stock (poolOf).
   * @param {Piece | null | undefined} piece
   * @this {PlayerState}
   */
  returnCopies(piece) {
    if (piece && piece.kind === 'chess' && piece.poolCopies > 0) {
      const base = this.gd.baseIdOf(piece.id);
      this.poolOf(base).give(base, piece.poolCopies);
      piece.poolCopies = 0;
    }
  }

  /**
   * Remove every token owned by a chess piece (board, hand, temp).
   * @param {number} ownerUid
   * @this {PlayerState}
   */
  removeTokensOf(ownerUid) {
    for (const [k, p] of [...this.board]) if (p.kind === 'token' && p.ownerUid === ownerUid) this.board.delete(k);
    for (let i = 0; i < this.hand.length; i++) { const p = this.hand[i]; if (p && p.kind === 'token' && p.ownerUid === ownerUid) this.hand[i] = null; }
    for (let i = 0; i < this.temp.length; i++) { const p = this.temp[i]; if (p && p.kind === 'token' && p.ownerUid === ownerUid) this.temp[i] = null; }
  }

  /**
   * An owner that changes its board tile (moved, swapped): its summons on the board go back onto its stack (PRTS
   * 卫戍协议/帮助 "移动干员时，其所属召唤物全部退场并重置至手牌区"). With no stack and no free hand slot the summon joins
   * the expandable temp queue (`allowTemp`). A stack that a prep deadline then removes still comes back at the next
   * round start.
   * @param {number} ownerUid
   * @this {PlayerState}
   */
  _liftTokensOf(ownerUid) {
    for (const [k, p] of [...this.board]) {
      if (p.kind !== 'token' || p.ownerUid !== ownerUid) continue;
      this.board.delete(k);
      // allowTemp always queues past the visible row; put the summon back only if stow itself refused.
      if (!this._returnToken(p, null, { allowTemp: true })) this.board.set(k, p);
    }
  }

  /**
   * Copies of one summon type an owner has (placed pieces + stacks in the hand / temp).
   * @param {number} ownerUid @param {string} tokenId
   * @this {PlayerState}
   */
  _tokenCountOf(ownerUid, tokenId) {
    /** @param {Piece | null} p @returns {p is Piece} */
    const mine = (p) => !!p && p.kind === 'token' && p.ownerUid === ownerUid && p.id === tokenId;
    let n = 0;
    for (const p of this.board.values()) if (mine(p)) n += p.count || 1;
    for (const p of this.hand) if (mine(p)) n += p.count || 1;
    for (const p of this.temp) if (mine(p)) n += p.count || 1;
    return n;
  }

  /**
   * Owner on the board: send its placeable summons to the hand (one stack per token type, topped up to the deploy limit;
   * gamedata.placeableTokens / tokens.json `placeable`, user playtest #6) — those its equipped skill / module makes
   * (DESIGN §16: 赫默 S2 医疗无人机 a drone, 赫默 S1 none). Called when the owner is placed and at every round start, which
   * returns a stack removed from temp at the last prep deadline (PRTS 卫戍协议/帮助 §手牌区 "干员所属召唤物会于下一回合
   * 返还"); copies the owner still has (placed or stacked) are not granted again.
   * @param {Piece} owner
   * @this {PlayerState}
   */
  grantTokensFor(owner) {
    const rec = owner && owner.kind === 'chess' ? this.gd.chess(owner.id) : null;
    if (!rec) return;
    // 0.2.0 补位: a chess fielded as its stand-in makes the stand-in's summons — none of the 17 has one (DATA.md §18)
    if (this.fieldsStandIn(rec)) return;
    for (const { tokenId, count } of this.gd.placeableTokens(owner.id, this.loadoutFor(rec))) {
      const missing = count - this._tokenCountOf(owner.uid, tokenId);
      if (missing <= 0) continue;
      const stack = [...this.hand, ...this.temp].find((p) => p && p.kind === 'token' && p.ownerUid === owner.uid && p.id === tokenId);
      if (stack) { stack.count = (stack.count || 1) + missing; continue; }
      const t = this.newPiece('token', tokenId, { count: missing, ownerUid: owner.uid });
      this.stow(t, { allowTemp: true });
    }
  }
}
