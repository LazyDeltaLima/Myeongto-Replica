// server/match/player/placement.js — PlayerState methods: g.move — placement legality on the deploy field (shared/drop.js),
// the summon ranges of 狼群 / 流形 (ownerRange) and the summons an owner's move or re-orientation leaves out of range,
// operator / summon moves onto the board, back to the hand, between hand and temp, swaps and re-orientation in place.
// What a drop does — refused, a swap, the piece in the way to the hand — is judged by shared/drop.js, which the page reads
// too (docs/rules/ui.md 「준비 단계의 놓기와 맞바꾸기」); the methods here move the pieces it says.
// Installed on PlayerState.prototype by server/match/PlayerState.js (a method container: never instantiated; `this` is
// the player state).

/** @import { PlayerState } from '../PlayerState.js' */
/** @import { Piece, PieceLoc } from './pieces.js' */
import { ERR } from '../../../shared/constants.js';
import { msg, dn } from '../../../shared/i18n.js';
import { judgeMove, mayStand, summonExcluded, summonRange } from '../../../shared/drop.js';
import { tileKey, placeClass, parseDir } from '../board.js';
import { attackRangeGrid, loadoutRecord, resolveRecordLoadout } from '../../../shared/loadoutRecord.js';
import { OK, fail } from './common.js';

/** @import { DropPiece, DropState, Move, OwnerAt } from '../../../shared/drop.js' */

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
    let d = parseDir(dir !== undefined ? dir : to.dir);
    if (to.area === 'board' && piece.kind !== 'item' && !d) return fail(ERR.BAD_TARGET, 'bad dir');
    if (piece.kind === 'token' && this.gd.token(piece.id)?.noDir) d = 'RIGHT';
    const v = judgeMove(this._dropState(), loc, to, d);
    if (v.ok === false) return fail(v.code, v.detail);
    if (v.act === 'stay') return OK;
    if (v.act === 'orient') piece.dir = d; // the range-bound summons it leaves out go back onto their stack (recompute → _liftOutOfRange)
    else if (to.area === 'board') {
      const key = tileKey(to.row, to.col);
      if (piece.kind === 'token') this._moveTokenToBoard(loc, key, /** @type {string} */ (d)); // (checked above)
      else this._moveChessToBoard(loc, key, /** @type {string} */ (d), v.occupant);
    } else if (to.area === 'temp') {
      const occ = this.temp[to.idx];
      this.temp[to.idx] = piece;
      this.temp[/** @type {number} */ (loc.idx)] = occ || null; // (an item of the 装备区: judgeMove)
    } else if (loc.area === 'board') this._withdraw(loc, /** @type {number} */ (v.slot)); // (a withdrawal names its slot)
    else this._swapContainers(loc, to.idx);
    this.recompute();
    return OK;
  }

  /**
   * This player's prep state as shared/drop.js reads it.
   * @returns {DropState}
   * @this {PlayerState}
   */
  _dropState() {
    const ps = this, { gd } = this;
    return {
      board: this.board, hand: this.hand, temp: this.temp, bag: this.bagMode,
      // read only when the judgement asks: deployMap() may mark the board's legality stale
      get deploy() { return ps.deployMap(); }, get field() { return ps.deployField; }, get count() { return ps.deployCount; }, get cap() { return ps.deployCap; },
      classOf: (p) => this._placementOf(p),
      tokenOf: (p) => gd.token(p.id),
      itemOf: (p) => gd.item(p.id),
      isDiy: (p) => !!gd.chess(p.id)?.isDiy,
      gridOf: (p) => this._rangeGridOf(p),
    };
  }

  /** @param {DropPiece} piece @this {PlayerState} */
  _placementOf(piece) {
    const rec = piece.kind === 'token' ? this.gd.token(piece.id) : this.gd.chess(piece.id);
    // a melee chess whose trait reads 「可以放置于远程位」 may use a 高台, whatever its module (shared/highGround.js); a
    // stand-in is placed by its own record (placeClass)
    return placeClass(this, rec);
  }

  /**
   * Whether piece may stand on (r, c) (shared/drop.js mayStand).
   * @param {Piece} piece @param {number} r @param {number} c
   * @this {PlayerState}
   */
  _legal(piece, r, c) { return mayStand(this._dropState(), piece, r, c); }

  /**
   * The 'r,c' keys a summon bound to its owner may stand on, or null (shared/drop.js summonRange).
   * @param {DropPiece | null | undefined} piece
   * @param {OwnerAt | null} [owner] the owner's position to use instead of its current one
   * @this {PlayerState}
   */
  summonRange(piece, owner = null) { return summonRange(this._dropState(), piece, owner); }

  /**
   * The 'r,c' keys an outside-bound summon may NOT stand on, or null (shared/drop.js summonExcluded).
   * @param {DropPiece | null | undefined} piece
   * @param {OwnerAt | null} [owner]
   * @this {PlayerState}
   */
  summonExcluded(piece, owner = null) { return summonExcluded(this._dropState(), piece, owner); }

  /**
   * An operator's attack-range grid (facing RIGHT) under its loadout: what the deploy wheel previews.
   * @param {DropPiece} piece
   * @this {PlayerState}
   */
  _rangeGridOf(piece) {
    const chess = this.gd.chess(piece.id);
    if (!chess) return null;
    const rec = /** @type {import('../../../shared/loadoutRecord.js').ChessRecord} */ (this.fieldRecord(chess)); // 0.2.0 补位: a stand-in's own range (its backup selection)
    return attackRangeGrid(loadoutRecord(rec, resolveRecordLoadout(rec, this.loadoutFor(chess)))) || rec.rangeGrid;
  }

  /**
   * Range-bound summons left outside their owner's attack range (the owner re-oriented in place, promoted, its loadout
   * changed, moved with no room to take its summons back) go back onto their stack — a summon still inside stays
   * [ASSUMED: the official moves every summon of a MOVED owner back, PRTS 卫戍协议/帮助 "移动干员时，其所属召唤物全部退场
   * 并重置至手牌区"; an in-place re-orientation keeps the ones it can]. A passive lift (`allowTemp`) with no stack
   * joins the expandable temp queue, including past the five visible slots (PRTS 卫戍协议/帮助 §手牌区); it does not
   * wait until the next round. The player's own in-place re-orientation still refuses with `HAND_FULL` when a lifted
   * summon would need a free null slot (shared/drop.js roomForOutOfRange). A summon stack that does sit in temp when its prep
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
   * Put an operator on the board tile `key` (legal: judgeMove). One that changes its tile takes its summons off the board
   * (back onto their stacks, _liftTokensOf); a new one is granted them.
   * @param {PieceLoc} loc @param {string} key @param {string} dir
   * @param {Move['occupant']} occupant what the piece there does: 'swap' to the source tile (it keeps its own facing) or 'hand'
   * @this {PlayerState}
   */
  _moveChessToBoard(loc, key, dir, occupant) {
    const piece = loc.piece;
    const occ = this.board.get(key) || null;
    const fromBoard = loc.area === 'board';
    this._detach(loc);
    if (occ) {
      this.board.delete(key);
      if (occupant === 'swap' && fromBoard) {
        this.board.set(loc.key, occ);
        this._liftTokensOf(occ.uid);
      } else this._displace(occ, fromBoard ? null : loc);
    }
    piece.dir = dir;
    this.board.set(key, piece);
    if (fromBoard) this._liftTokensOf(piece.uid);
    else this.grantTokensFor(piece);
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

  /**
   * Put a summon on the board tile `key` (legal: judgeMove); from a stack of several, one of them. The piece there goes to
   * the hand, an operator too: a summon never swaps.
   * @param {PieceLoc} loc @param {string} key @param {string} dir
   * @this {PlayerState}
   */
  _moveTokenToBoard(loc, key, dir) {
    const piece = loc.piece;
    const occ = this.board.get(key) || null;
    if (loc.area === 'board') {
      this.board.delete(loc.key);
      if (occ) { this.board.delete(key); this._displace(occ); }
      piece.dir = dir;
      this.board.set(key, piece);
      return;
    }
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
  }

  /**
   * 撤退: a board piece into the hand slot `slot` (free: judgeMove), an operator without its summons, a summon onto its
   * stack when there is one.
   * @param {PieceLoc} loc @param {number} slot
   * @this {PlayerState}
   */
  _withdraw(loc, slot) {
    const piece = loc.piece;
    this._detach(loc);
    if (piece.kind === 'token') { this._returnToken(piece, { area: 'hand', idx: slot }); return; }
    this.removeTokensOf(piece.uid);
    this.hand[slot] = piece;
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
  }
}
