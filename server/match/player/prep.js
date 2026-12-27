// server/match/player/prep.js — PlayerState methods: the gate of every prep intent (_gate: alive, PREP, not ready),
// g.reward (a reward offer's pick), Ready (refused while temp holds pieces) and the resolution of the temp pieces due
// at a prep's deadline.
// Installed on PlayerState.prototype by server/match/PlayerState.js (a method container: never instantiated; `this` is
// the player state).

/** @import { PlayerState } from '../PlayerState.js' */
import { ERR, PHASE } from '../../../shared/constants.js';
import { OK, fail } from './common.js';
import { itemIdOfKey } from '../../sim/content/support/index.js';
import { BAND_COUNTER } from '../../sim/content/bands/progress.js';

export class PlayerPrep {
  /** @this {PlayerState} */
  _gate({ allowWhenReady = false } = {}) {
    if (!this.alive) return fail(ERR.ELIMINATED);
    if (this.m.phase !== PHASE.PREP) return fail(ERR.WRONG_PHASE);
    if (this.ready && !allowWhenReady) return fail(ERR.WRONG_PHASE, 'ready');
    return null;
  }

  /**
   * g.reward {idx}: the pick of the first queued offer (promotion reward, a strategy's special refresh, an item offer).
   * A pick is a 招募 like a purchase: a full regular hand refuses it, also when it would complete a merge (PRTS
   * 卫戍协议/帮助 §手牌区, see buy; GitHub #82).
   * @param {number} idx
   * @this {PlayerState}
   */
  pickReward(idx) {
    const g = this._gate(); if (g) return g;
    const offer = this.offers[0];
    if (!offer) return fail(ERR.BAD_TARGET, 'no reward');
    if (!Number.isInteger(idx) || idx < 0 || idx >= offer.slots.length) return fail(ERR.BAD_TARGET);
    const slot = offer.slots[idx];
    if (!slot || slot.sold) return fail(ERR.SOLD_OUT);
    // a full zone refuses it: the hand, or 规程's 装备区 for an item (bagMode)
    const handFull = this.freeZoneSlot(slot.kind) < 0;
    if (slot.kind === 'item') {
      if (!this.gd.item(slot.id)) return fail(ERR.BAD_TARGET);
      // an equipment card the offer already shows is taken past the shared stock, as in the shop (economy.js buy;
      // maintainer decision 2026-11-24, after upstream #624) [ASSUMED·화면]
      if (handFull) return fail(this.zoneFullError('item'));
    } else {
      const rec = this.gd.chess(slot.id);
      if (!rec || (rec.isDiy && !rec.diyFor)) return fail(ERR.BAD_TARGET);
      // an operator card the offer already shows is taken past the stock, as in the shop (economy.js buy, GitHub #498;
      // maintainer decision 2026-11-24, after upstream 221e6b8d) [ASSUMED·화면: the video shows shop cards only]:
      // acquireChess takes the copies with overdraw, the shared pool or this player's 自选 stock alike
      if (handFull) return fail(ERR.HAND_FULL);
    }
    const price = Number.isFinite(slot.price) && slot.price > 0 ? Math.trunc(slot.price) : 0;
    if (price > this.funds) return fail(ERR.NO_FUNDS);
    slot.sold = true;
    this.offers.shift();
    if (price > 0) this.spend(price);
    if (slot.kind === 'item') {
      const gained = this.acquireItem(slot.id, { source: 'reward', displayed: true });
      // 凯瑟琳's 突变细胞 allowance (bands/meta.js up_shop_add_special_goods): a successful pick from her offer spends it
      // [ASSUMED]; her offers still queued lose the cell, keeping their other choices without a re-draw [ASSUMED]
      if (gained && offer.source === 'band:band_cathy' && slot.id === itemIdOfKey('chess_item_5_08_e', this.gd.raw)) {
        this.counters[BAND_COUNTER.cathyCellTaken] = 1;
        for (const pending of this.offers) if (pending.source === 'band:band_cathy') pending.slots = pending.slots.filter((s) => s.id !== slot.id);
        this.offers = this.offers.filter((pending) => pending.slots.length);
      }
    } else this.acquireChess(slot.id, { source: 'reward' });
    this._afterSpend(price, 'reward');
    this.recompute();
    return OK;
  }

  /** @param {boolean} on @this {PlayerState} */
  setReady(on) {
    if (!this.alive) return fail(ERR.ELIMINATED);
    if (this.m.phase !== PHASE.PREP) return fail(ERR.WRONG_PHASE);
    if (on && this.personalChoice) return fail(ERR.BAD_TARGET, '请先完成教鞭选择'); // i18n-ignore: developer error detail
    // a non-empty temp row no longer blocks Ready: the official client asks first (AutoChessBattleUIController
    // _EventOnPrepReadyBtnClick → tab_pre_ready_tip_hand_overflow, AUTO_CHESS_BATTLE_PREP_READY_TIP_1) and readies on
    // confirm; what is due at this prep is resolved at its end (endPrep → resolveTemp), as for a player who never readied
    if (this.ready === !!on) return OK;
    this.ready = !!on;
    // un-ready: the player can act again, so what overflowed while it was ready is due at this prep's deadline
    if (!on) for (const p of this.overflowPieces()) if (this.tempDue(p) > this.prepsEnded) this._tempDue.set(p.uid, this.prepsEnded);
    this.dirty();
    this.m.onReadyChanged(this);
    return OK;
  }

  /**
   * Prep deadline: every temp piece due at this prep (tempDue ≤ prepsEnded) is resolved — a chess is sold back (its
   * pool copies return, its summons are removed), items are destroyed, the summon stack of an owner still on the board
   * is removed and comes back at the next round start (startRound → grantTokensFor; PRTS "干员所属召唤物会于下一回合
   * 返还"). Pieces that overflowed after the player could no longer act on them (after Ready, at the prep end) are kept
   * for the next prep.
   * @this {PlayerState}
   */
  resolveTemp() {
    let changed = false;
    for (let i = 0; i < this.temp.length; i++) {
      const p = this.temp[i];
      // 规程's 装备区 (bagMode's five visible slots) is no overflow: nothing there is resolved
      if (!p || this.isBagSlot(i) || this.tempDue(p) > this.prepsEnded) continue;
      this.temp[i] = null;
      this._tempDue.delete(p.uid);
      changed = true;
      if (p.kind === 'chess') {
        this.removeTokensOf(p.uid);
        this.returnCopies(p);
      }
    }
    if (changed) this.recompute();
  }
}
