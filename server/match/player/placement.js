// server/match/player/placement.js — PlayerState methods: g.move — placement legality on the deploy field (board.js),
// the summon ranges of 狼群 / 流形 (ownerRange) and the summons an owner's move or re-orientation leaves out of range,
// operator / summon moves onto the board, back to the hand, between hand and temp, swaps and re-orientation in place.
// What a drop onto an occupied tile or slot does is the official drag handler's (docs/rules/ui.md 「준비 단계의 놓기와 맞바꾸기」).
// Installed on PlayerState.prototype by server/match/PlayerState.js (a method container: never instantiated; `this` is
// the player state).

/** @import { PlayerState } from '../PlayerState.js' */
/** @import { Piece, PieceLoc } from './pieces.js' */
import { ERR } from '../../../shared/constants.js';
import { msg, dn } from '../../../shared/i18n.js';
import { tileKey, parseKey, inField, canPlace, placeClass, freeSlot, pieceDir, parseDir, ownerRangeKeys, ownerBesideKeys } from '../board.js';
import { attackRangeGrid, loadoutRecord, resolveRecordLoadout } from '../../../shared/loadoutRecord.js';
import { OK, fail } from './common.js';

/** A summon owner's position: its tile key, the piece and its facing (summonRange `owner`). @typedef {{ key: string, piece: Piece, dir: string }} OwnerAt */

export class PlayerPlacement {
  /**
   * g.move {uid, to, dir?}. Pieces: chess / token between board, hand and temp; items only within the hand (规程: within
   * the 装备区, `to.area` 'temp' idx 0…4 — bagMode). `dir`
   * (UP|RIGHT|DOWN|LEFT, absent ⇒ RIGHT; `to.dir` is read when the top-level one is absent) is the facing of a piece
   * moved onto the board — onto its own tile it re-orients the piece in place. A summon its record marks `noDir` (placed
   * without a direction: docs/rules/ui.md 「방향 없이 놓는 유닛」) always faces RIGHT, as the official client sends it.
   * @param {number} uid
   * @param {{ area: 'board', row: number, col: number, dir?: string } | { area: 'hand' | 'temp', idx: number, dir?: string }} to
   *   (shared/protocol.js C2S `g.move` target)
   * @param {string} [dir]
   * @this {PlayerState}
   */
  move(uid, to, dir) {
    const g = this._gate(); if (g) return g;
    const loc = this.find(uid);
    if (!loc || loc.area === 'equipped') return fail(ERR.BAD_TARGET);
    if (!to || typeof to !== 'object') return fail(ERR.BAD_TARGET);
    const piece = loc.piece;
    if (to.area === 'board') {
      if (piece.kind === 'item') return fail(ERR.BAD_TARGET, 'items are equipped, not placed');
      let d = parseDir(dir !== undefined ? dir : to.dir);
      if (!d) return fail(ERR.BAD_TARGET, 'bad dir');
      if (piece.kind === 'token' && this.gd.token(piece.id)?.noDir) d = 'RIGHT';
      return piece.kind === 'token' ? this._moveTokenToBoard(loc, to.row, to.col, d) : this._moveChessToBoard(loc, to.row, to.col, d);
    }
    if (to.area === 'hand') {
      if (!Number.isInteger(to.idx) || to.idx < 0 || to.idx >= this.hand.length) return fail(ERR.BAD_TARGET);
      // 规程 (bagMode): equipment and 秘术 wait in the 装备区, never in the hand
      if (this.zoneOf(piece.kind) === 'bag') return fail(ERR.BAD_TARGET, 'items wait in the equipment zone');
      return this._moveToHand(loc, to.idx);
    }
    if (to.area === 'temp') {
      // 规程's 装备区: an item moves between its five slots (into an empty one, or swapping with the item there);
      // the hidden queue behind them is not reachable
      if (!this.isBagSlot(to.idx) || this.zoneOf(piece.kind) !== 'bag' || loc.area !== 'temp' || !this.isBagSlot(loc.idx)) return fail(ERR.BAD_TARGET);
      if (to.idx === loc.idx) return OK;
      const occ = this.temp[to.idx];
      this.temp[to.idx] = piece;
      this.temp[loc.idx] = occ || null;
      this.recompute();
      return OK;
    }
    return fail(ERR.BAD_TARGET);
  }

  /** @param {Piece} piece @this {PlayerState} */
  _placementOf(piece) {
    const rec = piece.kind === 'token' ? this.gd.token(piece.id) : this.gd.chess(piece.id);
    // a melee chess whose trait reads 「可以放置于远程位」 may use a 高台, whatever its module (shared/highGround.js); a
    // stand-in is placed by its own record (placeClass)
    return placeClass(this, rec);
  }

  /**
   * Where piece may stand on (r, c): the deploy map of its position class (board.js canPlace) and, for a summon whose
   * text reads "只能部署在召唤者攻击范围内" (tokens.json `ownerRange`: 伺夜's 狼群, 缪尔赛思's 流形, Mon3tr's 重构体), a tile of
   * its owner's attack range (summonRange); for one marked `ownerRangeOutside` (凯尔希·思衡托's 战术锚点), a tile outside it
   * (summonExcluded).
   * @param {Piece} piece @param {number} r @param {number} c
   * @this {PlayerState}
   */
  _legal(piece, r, c) {
    if (!canPlace(this.deployMap(), this._placementOf(piece), r, c)) return false;
    const k = tileKey(r, c);
    const range = this.summonRange(piece);
    if (range && !range.has(k)) return false;
    const out = this.summonExcluded(piece);
    return !out || !out.has(k);
  }

  /**
   * The 'r,c' keys of the attack range of a range-bound summon's owner (player report #9 after 0.1.0: 伺夜's tactical
   * point could be placed anywhere; PRTS 狼群 特性 "只能部署在召唤者攻击范围内"): the owner's loadout-resolved range grid
   * (shared/loadoutRecord.js attackRangeGrid — what the deploy wheel previews) rotated by its facing around its board
   * tile (board.js ownerRangeKeys). Null when the piece is not range-bound or its owner is not on the board (the other
   * rules refuse such a placement). An `ownerBeside` summon (涤火杰西卡's 机动盾牌, T1 "只能放置于涤火杰西卡四周"): the four tiles
   * next to its owner instead.
   * @param {any} piece
   * @param {OwnerAt | null} [owner] the owner's position to use instead of its current one
   * @returns {Set<string> | null}
   * @this {PlayerState}
   */
  summonRange(piece, owner = null) {
    if (!piece || piece.kind !== 'token') return null;
    const tok = this.gd.token(piece.id);
    if (tok?.ownerBeside === true) {
      const at = this._summonOwnerAt(piece, owner);
      if (!at) return null;
      const [r, c] = parseKey(at.key);
      return ownerBesideKeys(r, c);
    }
    if (tok?.ownerRange !== true) return null;
    return this._ownerRangeOf(piece, owner);
  }

  /**
   * The 'r,c' keys an outside-bound summon may NOT stand on — its owner's attack range (tokens `ownerRangeOutside`: PRTS
   * 战术锚点 "仅可以部署在凯尔希·思衡托攻击范围外的远程位"; 0.2.0 WE2) — or null (not outside-bound, or the owner is off the
   * board). Same range as summonRange.
   * @param {any} piece
   * @param {OwnerAt | null} [owner]
   * @returns {Set<string> | null}
   * @this {PlayerState}
   */
  summonExcluded(piece, owner = null) {
    if (!piece || piece.kind !== 'token' || this.gd.token(piece.id)?.ownerRangeOutside !== true) return null;
    return this._ownerRangeOf(piece, owner);
  }

  /**
   * Where a summon piece's owner stands: `owner` if given, else its board tile; null when it is off the board.
   * @param {Piece} piece @param {OwnerAt | null} [owner]
   * @returns {OwnerAt | null}
   * @this {PlayerState}
   */
  _summonOwnerAt(piece, owner = null) {
    if (owner) return owner;
    for (const [key, p] of this.board) if (p.uid === piece.ownerUid && p.kind === 'chess') return { key, piece: p, dir: pieceDir(p) };
    return null;
  }

  /**
   * The owner's attack-range keys of a summon piece (summonRange / summonExcluded), or null when its owner is off the board.
   * @param {Piece} piece @param {OwnerAt | null} [owner]
   * @this {PlayerState}
   */
  _ownerRangeOf(piece, owner = null) {
    const at = this._summonOwnerAt(piece, owner);
    const chess = at && this.gd.chess(at.piece.id);
    if (!chess) return null;
    const rec = /** @type {import('../../../shared/loadoutRecord.js').ChessRecord} */ (this.fieldRecord(chess)); // 0.2.0 补位: a stand-in's own range (its backup selection)
    const grid = attackRangeGrid(loadoutRecord(rec, resolveRecordLoadout(rec, this.loadoutFor(chess)))) || rec.rangeGrid;
    const [r, c] = parseKey(at.key);
    return ownerRangeKeys(grid, r, c, at.dir);
  }

  /**
   * Range-bound summons left outside their owner's attack range (the owner re-oriented in place, promoted, its loadout
   * changed, moved with no room to take its summons back) go back onto their stack — a summon still inside stays
   * [ASSUMED: the official moves every summon of a MOVED owner back, PRTS 卫戍协议/帮助 "移动干员时，其所属召唤物全部退场
   * 并重置至手牌区"; an in-place re-orientation keeps the ones it can]. A passive lift (`allowTemp`) with no stack
   * joins the expandable temp queue, including past the five visible slots (PRTS 卫戍协议/帮助 §手牌区); it does not
   * wait until the next round. The player's own in-place re-orientation still refuses with `HAND_FULL` when a lifted
   * summon would need a free null slot (`_roomForOutOfRange`). A summon stack that does sit in temp when its prep
   * deadline arrives is still removed and comes back at the next round start (startRound → grantTokensFor,
   * "干员所属召唤物会于下一回合返还"). Returns the number taken off the board; a toast names them.
   * @this {PlayerState}
   */
  _liftOutOfRange() {
    const /** @type {string[]} */ back = [], /** @type {string[]} */ gone = [], /** @type {string[]} */ backOut = [], /** @type {string[]} */ goneOut = [];
    for (const [k, p] of [...this.board]) {
      if (p.kind !== 'token') continue;
      const range = this.summonRange(p);
      const out = this.summonExcluded(p);
      const inside = !!(out && out.has(k));
      if (!inside && (!range || range.has(k))) continue;
      this.board.delete(k);
      const ok = this._returnToken(p, null, { allowTemp: true });
      (inside ? (ok ? backOut : goneOut) : (ok ? back : gone)).push(this.gd.token(p.id)?.name || p.id);
    }
    if (back.length) this.m.toast(this, 'warn', msg('{names}只能部署在召唤者攻击范围内，已退回整备区', { names: back.map(dn) }));
    if (gone.length) this.m.toast(this, 'warn', msg('{names}只能部署在召唤者攻击范围内，整备区已满，下回合返还', { names: gone.map(dn) }));
    // an outside-bound summon (战术锚点) its owner's new range now covers
    if (backOut.length) this.m.toast(this, 'warn', msg('{names}只能部署在召唤者攻击范围外，已退回整备区', { names: backOut.map(dn) }));
    if (goneOut.length) this.m.toast(this, 'warn', msg('{names}只能部署在召唤者攻击范围外，整备区已满，下回合返还', { names: goneOut.map(dn) }));
    return back.length + gone.length + backOut.length + goneOut.length;
  }

  /**
   * Whether every range-bound summon of `owner` that the range from (ownerKey, dir) leaves out can go back onto its
   * stack or into a free hand / temp slot (_reorient refuses otherwise: the player's own re-orientation never costs a
   * summon, like withdrawing one into a full hand gives HAND_FULL).
   * @param {Piece} owner @param {string} ownerKey @param {string} dir
   * @this {PlayerState}
   */
  _roomForOutOfRange(owner, ownerKey, dir) {
    const at = { key: ownerKey, piece: owner, dir };
    const stacks = /** @type {Piece[]} */ ([...this.hand, ...this.temp].filter((p) => p && p.kind === 'token' && p.ownerUid === owner.uid));
    const needSlot = new Set();
    for (const [k, p] of this.board) {
      if (p.kind !== 'token' || p.ownerUid !== owner.uid || stacks.some((s) => s.id === p.id)) continue;
      const range = this.summonRange(p, at);
      const out = this.summonExcluded(p, at);
      if ((range && !range.has(k)) || (out && out.has(k))) needSlot.add(p.id);
    }
    return needSlot.size <= [...this.hand, ...this.temp].filter((p) => p == null).length;
  }

  /** @param {PieceLoc} loc @param {number} r @param {number} c @param {string} [dir] @this {PlayerState} */
  _moveChessToBoard(loc, r, c, dir = 'RIGHT') {
    const piece = loc.piece;
    if (!inField(r, c) || !this._legal(piece, r, c)) return fail(ERR.BAD_TILE);
    const key = tileKey(r, c);
    const occ = this.board.get(key) || null;
    if (occ === piece) return this._reorient(piece, dir);
    if (loc.area === 'board') {
      // board → board: a move, or a swap with an operator that may stand on the source tile (it keeps its own facing);
      // one that may not goes to the hand, a summon back onto its stack. An operator that changes its tile takes its
      // summons off the board (back onto their stacks, _liftTokensOf)
      this.board.delete(loc.key);
      if (occ) {
        const [sr, sc] = parseKey(loc.key);
        this.board.delete(key);
        if (occ.kind === 'chess' && this._legal(occ, sr, sc)) {
          this.board.set(loc.key, occ);
          this._liftTokensOf(occ.uid);
        } else this._displace(occ);
      }
      piece.dir = dir;
      this.board.set(key, piece);
      this._liftTokensOf(piece.uid);
      this.recompute();
      return OK;
    }
    // hand/temp → board
    if (!occ || occ.kind !== 'chess') {
      if (this.deployCount >= this.deployCap) return fail(ERR.BOARD_FULL);
    }
    this._detach(loc);
    if (occ) {
      this.board.delete(key);
      this._displace(occ, loc);
    }
    piece.dir = dir;
    this.board.set(key, piece);
    this.grantTokensFor(piece);
    this.recompute();
    return OK;
  }

  /**
   * In-place re-orientation (g.move onto the piece's own tile with a new direction). An owner's range-bound summons the
   * new range leaves out go back onto their stack (recompute → _liftOutOfRange); HAND_FULL (nothing changes) when one
   * of them would have nowhere to go.
   * @param {Piece} piece @param {string} dir
   * @this {PlayerState}
   */
  _reorient(piece, dir) {
    if (pieceDir(piece) === dir) return OK;
    if (piece.kind === 'chess') {
      const loc = this.find(piece.uid);
      if (loc && loc.area === 'board' && !this._roomForOutOfRange(piece, loc.key, dir)) return fail(ERR.HAND_FULL);
    }
    piece.dir = dir;
    this.recompute();
    return OK;
  }

  /**
   * A piece another one took the board tile of (already off the board) goes to the hand: an operator without its summons,
   * a summon onto its stack — into the slot `loc` the other piece left when it is free, else the first free one, else
   * the temp queue.
   * @param {Piece} occ @param {PieceLoc | null} [loc]
   * @this {PlayerState}
   */
  _displace(occ, loc = null) {
    if (occ.kind === 'token') { this._returnToken(occ, loc); return; }
    this.removeTokensOf(occ.uid);
    if (loc) this._putBack(loc, occ);
    else this.stow(occ, { allowTemp: true });
  }

  /**
   * Put a piece into the container slot described by `loc` (hand/temp idx), or anywhere free.
   * @param {PieceLoc} loc @param {Piece} piece
   * @this {PlayerState}
   */
  _putBack(loc, piece) {
    if (loc.area === 'hand' && this.hand[loc.idx] == null) { this.hand[loc.idx] = piece; return true; }
    if (loc.area === 'temp' && this.temp[loc.idx] == null) { this._putTemp(loc.idx, piece); return true; }
    return !!this.stow(piece, { allowTemp: true });
  }

  /**
   * A board token goes back to the hand: merge into its owner's stack, else occupy a free slot (`preferLoc` first), else
   * the temp queue.
   * @param {Piece} tok @param {PieceLoc | { area: 'hand', idx: number } | null} [preferLoc]
   * @param {{ allowTemp?: boolean }} [opts]
   * @this {PlayerState}
   */
  _returnToken(tok, preferLoc = null, { allowTemp = true } = {}) {
    const stack = [...this.hand, ...this.temp].find((p) => p && p.kind === 'token' && p.ownerUid === tok.ownerUid && p.id === tok.id);
    if (stack) { stack.count = (stack.count || 1) + (tok.count || 1); return true; }
    tok.count = tok.count || 1;
    if (preferLoc && preferLoc.area === 'hand' && this.hand[preferLoc.idx] == null) { this.hand[preferLoc.idx] = tok; return true; }
    return !!this.stow(tok, { allowTemp });
  }

  /** @param {PieceLoc} loc @param {number} r @param {number} c @param {string} [dir] @this {PlayerState} */
  _moveTokenToBoard(loc, r, c, dir = 'RIGHT') {
    const piece = loc.piece;
    if (!inField(r, c)) return fail(ERR.BAD_TILE);
    const key = tileKey(r, c);
    const occ = this.board.get(key) || null;
    if (!this._legal(piece, r, c)) return fail(ERR.BAD_TILE);
    if (occ === piece) return this._reorient(piece, dir);
    if (occ && occ.uid === piece.ownerUid) return fail(ERR.BAD_TILE, 'its own owner'); // never onto its owner's tile
    if (loc.area === 'board') {
      // board → board: a summon never swaps — the piece on the tile goes to the hand, an operator too
      this.board.delete(loc.key);
      if (occ) { this.board.delete(key); this._displace(occ); }
      piece.dir = dir;
      this.board.set(key, piece);
      this.recompute();
      return OK;
    }
    // owner must be on the board for its summons to be deployable
    const owner = [...this.board.values()].find((p) => p.uid === piece.ownerUid);
    if (!owner) return fail(ERR.BAD_TARGET, 'owner not deployed');
    // the piece on the tile goes to the hand: another copy of this summon onto its stack first, any other piece once
    // this one is placed (into the slot a used-up stack leaves)
    const sibling = !!occ && occ.kind === 'token' && occ.ownerUid === piece.ownerUid && occ.id === piece.id;
    if (occ) this.board.delete(key);
    if (occ && sibling) this._returnToken(occ);
    if ((piece.count || 1) > 1) {
      /** @type {number} */ (piece.count) -= 1;
      const one = this.newPiece('token', piece.id, { count: 1, ownerUid: piece.ownerUid, dir });
      this.board.set(key, one);
    } else {
      this._detach(loc);
      piece.count = 1;
      piece.dir = dir;
      this.board.set(key, piece);
    }
    if (occ && !sibling) this._displace(occ, loc);
    this.recompute();
    return OK;
  }

  /**
   * g.move onto a hand slot. From the board (撤退): into that slot, or the first free one when it is taken — never a swap
   * with the bench card there; a hand without a free slot refuses it (HAND_FULL), whatever would leave it (the
   * operator's own summon stacks) and for a summon whose stack is there too.
   * @param {PieceLoc} loc @param {number} idx @this {PlayerState}
   */
  _moveToHand(loc, idx) {
    const piece = loc.piece;
    const occ = this.hand[idx];
    if (occ === piece) return OK;
    if (loc.area !== 'board') return this._swapContainers(loc, idx);
    const free = freeSlot(this.hand);
    if (free < 0) return fail(ERR.HAND_FULL);
    const slot = occ == null ? idx : free;
    this.board.delete(loc.key);
    if (piece.kind === 'token') this._returnToken(piece, { area: 'hand', idx: slot });
    else {
      this.removeTokensOf(piece.uid);
      this.hand[slot] = piece;
    }
    this.recompute();
    return OK;
  }

  /**
   * hand/temp → hand slot: move into an empty slot or swap with the occupant.
   * @param {PieceLoc} loc @param {number} idx
   * @this {PlayerState}
   */
  _swapContainers(loc, idx) {
    const piece = loc.piece;
    const occ = this.hand[idx];
    this._detach(loc);
    this.hand[idx] = piece;
    if (occ) {
      if (loc.area === 'hand') this.hand[loc.idx] = occ;
      else this._putTemp(/** @type {number} */ (loc.idx), occ);
    }
    this.recompute();
    return OK;
  }
}
