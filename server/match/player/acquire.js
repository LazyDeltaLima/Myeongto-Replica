// server/match/player/acquire.js — PlayerState methods: gains and merges — copy counts, acquireChess (hand, overflow
// temp queue) and the chess merge (3 copies → the elite, on a consumed deployed copy's tile or in the hand;
// the reward offer), promotion, transformation (突变细胞: a destroy, then a gain), item upgrades, reward / item offers,
// acquireItem and the item merges (2 identical → the golden item; deferred merges at the next prep start).
// Installed on PlayerState.prototype by server/match/PlayerState.js (a method container: never instantiated; `this` is
// the player state).

/** @import { PlayerState } from '../PlayerState.js' */
/** @import { GameData } from '../gamedata.js' */
/** @import { Piece, PieceLoc } from './pieces.js' */
/**
 * The piece a merge is gaining, not stowed yet, beside the owned copies it consumes (`area: 'new'`).
 * @typedef {{ piece: Piece, area: 'new', idx?: undefined, key?: undefined, holder?: undefined }} NewLoc
 */
/**
 * A queued pick-one offer (pushRewardOffer, pushItemOffer, effects): its tier, `source` ('merge' = the promotion reward),
 * the bar's `label` and its cards at their price; `seq` its number among the player's offers
 * (PlayerState.offerSeq), sent as shop.rewardOffer.seq: a new one plays the shop's special clip once (docs/rules/ui.md
 * 「상점 화면」).
 * @typedef {{ tier: number | null, source: string, label: string | null,
 *   slots: Array<{ kind: string, id: string, price: number, sold: boolean }>, seq: number }} Offer
 */
/**
 * The fields of an item's data record this file reads.
 * @typedef {{ upgradeNum?: number, upgradeChessId?: string, goldenId?: string, [key: string]: unknown }} ItemRec
 */
import { pieceDir, parseDir, mergeTile } from '../board.js';
import { MAX_OFFER_SLOTS } from './common.js';
import { onMerge } from '../botEmotes.js';

/** How many copies of an item merge into its golden: the record's own count, else the mode's. @param {GameData} gd @param {ItemRec} rec */
const mergeNeed = (gd, rec) => (typeof rec.upgradeNum === 'number' && Number.isInteger(rec.upgradeNum) ? rec.upgradeNum : gd.itemMergeCount);

export class PlayerAcquire {
  /**
   * Normal copies of a base chess currently owned (board/hand/temp).
   * @param {string} baseId
   * @this {PlayerState}
   */
  countCopies(baseId) {
    let n = 0;
    for (const loc of this._chessLocations()) {
      const p = loc.piece;
      if (!this.gd.isGolden(p.id) && this.gd.baseIdOf(p.id) === baseId) n++;
    }
    return n;
  }

  /**
   * Would acquiring one more normal copy of `chessId` complete a merge?
   * @param {string} chessId
   * @this {PlayerState}
   */
  completesChessMerge(chessId) {
    const rec = this.gd.chess(chessId);
    if (!rec || rec.isGolden) return false;
    const need = this.gd.mergeCount(chessId);
    if (!(need > 1) || !this.gd.goldenIdOf(chessId)) return false;
    return this.countCopies(this.gd.baseIdOf(chessId)) + 1 >= need;
  }

  /**
   * Acquire a chess (buy, reward, effect grant). Takes its pool copies (normal 1, elite goldenCopies), past the stock
   * when the pool is short (an owned piece always occupies its copies: pool.js overdraw), merges immediately when it completes a set, otherwise stows it (hand, overflow temp). Fires onGain (for the
   * elite when a merge happened, research 01 §7 "1+1+2"). Returns the owned piece (the elite after a merge) or null.
   * @param {string} chessId
   * @param {{ source?: string, toTemp?: boolean, fromPool?: boolean, silent?: boolean }} [opts]
   * @returns {Piece | null}
   * @this {PlayerState}
   */
  acquireChess(chessId, { source = 'grant', toTemp = false, fromPool = true, silent = false } = {}) {
    const rec = this.gd.chess(chessId);
    // a DIY slot is only ever this player's own 自选 piece: a slot it has not filled has no body (甄选干员) to gain
    if (!rec || (rec.isDiy && !rec.diyFor)) return null;
    const base = this.gd.baseIdOf(chessId);
    const need = rec.isGolden ? this.gd.goldenCopies : 1;
    // the shared pool, or this player's stock of a slotted 自选 piece (player/diy.js poolOf)
    const taken = fromPool ? this.poolOf(base).take(base, need, { overdraw: true }) : 0;
    const piece = this.newPiece('chess', chessId, { poolCopies: taken });
    this.round.gainedChess++;
    /** @type {Piece | null} */
    let owned = piece;
    if (!rec.isGolden && this.completesChessMerge(chessId)) {
      owned = this._mergeChess(base, piece);
      if (!owned) return null;
    } else {
      this.stow(piece, { allowTemp: true, toTemp });
    }
    this.recompute();
    if (!silent) this.m.dispatch(this, 'onGain', { piece: owned, kind: 'chess', source });
    this.recompute();
    return owned;
  }

  /**
   * Merge `need` normal copies of `baseId` (the incoming, not yet stowed piece first, then temp, hand, board) into
   * the elite — PRTS 卫戍协议/帮助 §干员的获得与精锐化: "发送1名【精锐】状态的该干员至手牌区（若消耗已部署至作战区的干员，
   * 则发送至作战区对应位置）" (the user's playtest #6 follow-up confirms it). The tile (`mergeTile`): when a consumed copy
   * stood on the board the elite takes its tile and facing — of several, the one that deploys first (the left board
   * column first, top to bottom within a column — Battle.start's order) [ASSUMED]. The incoming copy is never deployed (a 突变细胞 transformation
   * destroyed its carrier before the gain: that tile is no copy's). It replaces a deployed copy, so the deploy count
   * never grows. Otherwise the elite goes to the hand, overflow temp — outside PREP too (a SETTLE merge's elite waits in
   * temp through the next prep, tempDue). The copies' equipment returns to the hand ("干员晋级后已配发装备会回收至整备区";
   * overflowing into the expandable temp queue) and an identical normal pair among it merges like any gain
   * (checkItemMerges); their summons are removed, and an elite on the board
   * gets its own summon stack (grantTokensFor: its loadout, like any deployment). Returns the elite piece,
   * or null when the recipe is invalid or there are too few normal copies.
   * @param {string} baseId
   * @param {Piece | null} incoming the acquired, not yet stowed copy (null: only owned copies)
   * @returns {Piece | null}
   * @this {PlayerState}
   */
  _mergeChess(baseId, incoming) {
    const need = this.gd.mergeCount(baseId);
    const goldenId = this.gd.goldenIdOf(baseId);
    if (!(need > 1) || !goldenId) return null;
    const locs = this._chessLocations().filter((l) => !this.gd.isGolden(l.piece.id) && this.gd.baseIdOf(l.piece.id) === baseId);
    /** @type {Array<PieceLoc | NewLoc>} the copies; `area: 'new'` = the incoming piece */
    const consumed = [];
    if (incoming) consumed.push({ piece: incoming, area: 'new' });
    for (const l of locs) { if (consumed.length >= need) break; consumed.push(l); }
    if (consumed.length < need) return null;
    let copies = 0;
    let raised = 0;
    const items = [];
    for (const l of consumed) {
      copies += l.piece.poolCopies || 0;
      // a sell price a 特质 raised (规程's 海沫 garrison_27, piece.sellPrice) carries over: the copies' raises add up on
      // the elite's own price — a CN player's report (2026-11-19): it is not reset on 精锐化
      // [ASSUMED·화면: the summing is the report's guess; the raises (not the whole prices) are added, capped as the
      // elite's own 特质 caps it (_raisedSellPrice) — maintainer decision 2026-11-19]
      if (Number.isFinite(l.piece.sellPrice)) raised += Math.max(0, l.piece.sellPrice - this.gd.sellPrice(l.piece.id));
      if (l.area !== 'new') this._detach(l);
      this.removeTokensOf(l.piece.uid);
      for (const it of l.piece.items || []) items.push(it);
      l.piece.items = [];
    }
    // a new piece: this round's per-piece counters start at 0, none is carried over from the copies — a newly merged
    // elite 拉普兰德 is a new 拉普兰德 and fires +8 on its own first manual refresh this round (GitHub #169; the owner's
    // decision of 2026-10-06; pieceRoundCount). The elite occupies goldenCopies whatever its copies held (风丸 merges
    // two; a copy granted while the stock was short)
    copies += this.poolOf(baseId).take(baseId, Math.max(0, this.gd.goldenCopies - copies), { overdraw: true });
    const elite = this.newPiece('chess', goldenId, { poolCopies: copies });
    if (raised > 0) elite.sellPrice = this._raisedSellPrice(goldenId, raised);
    const deployed = consumed.filter((l) => l.key && !this.board.has(l.key)).map((l) => ({ key: /** @type {string} */ (l.key), dir: pieceDir(l.piece) }));
    const toTile = (/** @type {{ key: string, dir?: string }} */ t) => { elite.dir = parseDir(t.dir) || 'RIGHT'; this.board.set(t.key, elite); return 'board'; };
    const tile = mergeTile(deployed, (r, c) => this._legal(elite, r, c));
    const where = tile ? toTile(tile) : this.stow(elite, { allowTemp: true });
    for (const it of items) this.stow(it, { allowTemp: true });
    // the returned equipment follows the auto-merge rule like any other gain ("已拥有2件同一初始装备时…自动合并")
    this.checkItemMerges();
    // deployed like any operator placed by hand: its manually deployable summons join the hand (after the returned
    // equipment, so the equipment takes the free hand slots first)
    if (where === 'board') this.grantTokensFor(elite);
    this.stats.merges++;
    this.pushRewardOffer('merge');
    // (named as everyone sees the elite: a chess this player fields as its stand-in by the stand-in's name — 0.2.0 补位,
    // the owner's recall of the official mode, 2026-10-06 [ASSUMED for the ticker])
    const rec = this.gd.chess(goldenId);
    const shown = rec ? this.fieldRecord(rec) || rec : null;
    // the chess id and what it fields as ride along for 规程's elite bubble (its operator's avatar; ui/statusBubbles.js)
    this.m.tickerFor('GOLDEN_CHAR', [this.name, shown ? shown.name : goldenId], { playerId: this.playerId, extra: { chess: goldenId, ...this.fieldedAs(goldenId) } });
    this.m.dispatch(this, 'onMerge', { kind: 'chess', piece: elite, baseId, consumed: consumed.map((l) => l.piece.uid), area: where });
    onMerge(this.m, this, { kind: 'chess' }); // AI bot says "害怕" on its 3rd chess merge of a round (enabled by default; SP_BOT_EMOTES=0 silences it)
    return elite;
  }

  /**
   * The elite's sell price with the copies' summed raises: its chess's price + `raised`, at most the price + `max` of a
   * SERVER_SELF_SELL_PRICE_DELTA 特质 it has (规程's 海沫 精锐 「至多为8」: 1 + 7) — the same cap the 特质 raises to.
   * @param {string} goldenId
   * @param {number} raised
   * @this {PlayerState}
   */
  _raisedSellPrice(goldenId, raised) {
    const base = this.gd.sellPrice(goldenId);
    const rec = this.gd.chess(goldenId);
    let cap = Infinity;
    for (const gid of (rec && Array.isArray(rec.garrisonIds) ? rec.garrisonIds : [])) {
      const g = this.gd.garrison(gid);
      if (g && g.effectKey === 'SERVER_SELF_SELL_PRICE_DELTA' && Number.isFinite(g.bb?.max)) cap = Math.min(cap, base + g.bb.max);
    }
    return Math.min(cap, base + raised);
  }

  /**
   * Promote a normal chess piece to its elite in place (升华, 博士投影). Takes the elite's extra pool copies, past the stock.
   * @param {Piece | null | undefined} piece
   * @this {PlayerState}
   */
  promote(piece) {
    if (!piece || piece.kind !== 'chess' || this.gd.isGolden(piece.id)) return false;
    const goldenId = this.gd.goldenIdOf(piece.id);
    if (!goldenId) return false;
    const base = this.gd.baseIdOf(piece.id);
    const extra = Math.max(0, this.gd.goldenCopies - (piece.poolCopies || 0));
    piece.poolCopies = (piece.poolCopies || 0) + this.poolOf(base).take(base, extra, { overdraw: true });
    piece.id = goldenId;
    this.recompute();
    // an elite on the board tops its summon stacks up to the elite's deploy limit, like an elite merged onto a tile
    // (_mergeChess → grantTokensFor): 麦哲伦 / 令 3 → 4, 望 6 → 7 with their modules (0.2.0 review round 17)
    if ([...this.board.values()].includes(piece)) this.grantTokensFor(piece);
    return true;
  }

  /**
   * Transformation (突变细胞 "战斗结束后，装备者替换为高一阶的随机干员"; PRTS 卫戍协议：盟约 下半/PRTS盟约记录 备注 "生效时，原
   * 干员销毁，获得一名高一阶的随机初始干员（最高六阶）"): a destroy followed by a gain. The carrier is destroyed wherever it
   * stands — a board tile is freed (the deploy count drops), its summons are removed, its pool copies return. Its
   * equipment, the cell included, comes off first (PRTS 卫戍协议/帮助 "在失去该干员（干员出售、销毁、合并等）…时自动卸除"): to
   * the hand, overflowing into temp, auto-merging like any gain. Then `newId` is gained like any other gained operator
   * (acquireChess, onGain source 'transform'): the hand, then the temp queue ("被发送至手牌区的物资优先从右到左填充空位"); it
   * gets no summon card in the hand (only a deployment brings one), and a merge it completes follows the ordinary rule (_mergeChess: the elite on a consumed deployed copy's
   * tile, else the hand — the carrier's freed tile is no copy's). Returned equipment waits in the same queue.
   * Official footage (bilibili BV1vzyVBuEN9, BV1Qkw1zMEoR; pointed out in PR #2): at the
   * next prep the carrier's tile is empty, one more deployment is left and the new operator waits in the 整备区.
   * @param {Piece} piece the carrier (an owned chess piece)
   * @param {string} newId chess id gained in its place
   * @returns {Piece | null} the gained piece (the elite when it completed a merge) or null
   * @this {PlayerState}
   */
  transformChess(piece, newId) {
    const loc = this.find(piece.uid);
    if (!loc || loc.piece.kind !== 'chess' || !this.gd.chess(newId)) return null;
    // 原干员销毁: off its tile / slot, its summons removed, its copies back to the pool
    this._detach(loc);
    this.removeTokensOf(piece.uid);
    const items = piece.items || [];
    piece.items = [];
    this.returnCopies(piece);
    // its equipment comes off first (the returned pair auto-merges, which may free a slot for the gain)
    for (const it of items) this.stow(it, { allowTemp: true });
    this.checkItemMerges();
    // 获得一名…干员: gained like any other gained operator (hand, then the temp queue)
    const np = this.acquireChess(newId, { source: 'transform' });
    this.recompute();
    return np;
  }

  /**
   * Normal item → golden version in place (整备). A golden occupies two copies of the shared equipment stock and this
   * piece already occupies one, so the upgrade fails (the caller keeps its charge) when no second copy is free
   * (upstream 6bfc0827). A trait-produced piece (noPool, see acquireItem) holds no shared copy: its golden inherits
   * the marker and never waits (upstream PR #496).
   * `free` (白铁's 特质, garrisons/prep/equip.js): the piece is changed, nothing is drawn from the stock — the golden
   * keeps occupying what the normal piece did (`poolHeld`, as a golden merged from a trait copy and a bought one), so
   * it never waits for a second copy either.
   * @param {Piece} piece @param {{ free?: boolean }} [opts]
   * @this {PlayerState}
   */
  upgradeItem(piece, { free = false } = {}) {
    const rec = this.gd.item(piece.id);
    if (!rec || rec.isGolden) return false;
    const gid = rec.upgradeChessId || rec.goldenId;
    if (!gid || !this.gd.item(gid)) return false;
    if (free) { if (!piece.noPool) piece.poolHeld = this.m.itemPool.copiesOf(piece); }
    else if (!piece.noPool && this.m.itemPool.left(piece.id) < 1) return false;
    piece.id = gid; // a noPool marker rides along onto the golden
    this.recompute();
    return true;
  }

  /**
   * Queue a reward offer: `count` DIFFERENT chess of tier min(level + offset, maxTier) at price 0 (pick 1). Each is a
   * copy-weighted roll from the shared pool excluding the ones already drawn; a tier left without another chess tops
   * up from the tier below (user playtest #6 item 19: the official promotion reward never offers one operator twice —
   * the user's first-hand report; the normal shop's slots may repeat). The offer reserves no copies (the pick takes one).
   * The player's slotted 自选 pieces join the draw like in its shop (player/diy.js diyRollEntries: once the 调度中心 is at
   * the slot's level) — the reward is a temporary refresh of the shop ("临时刷新3名…干员") [ASSUMED].
   * @param {string} [source]
   * @param {{ tier?: number | null, ids?: string[] | null, label?: string | null }} [opts]
   * @this {PlayerState}
   */
  pushRewardOffer(source = 'merge', { tier = null, ids = null, label = null } = {}) {
    const ro = this.gd.rewardOffer();
    const t = Number.isInteger(tier) ? /** @type {number} */ (tier) : Math.min(this.shop.level + ro.tierOffset, ro.maxTier);
    // an offer never shows one operator twice, whoever built the list (user playtest #6 item 19)
    let list = Array.isArray(ids) ? [...new Set(ids)].filter((id) => this.gd.chess(id)) : null;
    if (!list) {
      list = [];
      // (`list` is the array just made: the closure does not see it narrowed)
      const fresh = (/** @type {string} */ id) => !/** @type {string[]} */ (list).includes(id);
      const ev = { source, count: ro.count };
      if (source === 'merge') this.m.dispatch(this, 'onRewardOffer', ev, { quiet: true }); // (a relic of a 临界 match: 4 choices)
      for (let i = 0; i < ev.count; i++) {
        let id = null;
        for (let tt = t; tt >= 1 && !id; tt--) id = this.m.pool.roll(this.m.rngShop, { tier: tt, filter: fresh, extra: this.diyStockEntries() }); // local patch: the reward's own tier rule, no 调度中心 gate (maintainer decision 2026-10-07: a 4 → V reward offers a tier-V 自选 pick too)
        if (id) list.push(id);
      }
    }
    if (!list.length) return null;
    const offer = { tier: t, source, label: typeof label === 'string' && label ? label : null, slots: list.slice(0, MAX_OFFER_SLOTS).map((id) => ({ kind: 'chess', id, price: ro.price, sold: false })), seq: ++this.offerSeq };
    this.offers.push(offer);
    this.dirty();
    return offer;
  }

  /**
   * Queue a free pick-one offer of items (凯瑟琳 定向投放, 娜仁图亚 见者有份); shown as shop.rewardOffer with slots of kind
   * 'item' under its `label` (the effect's name; player report #6 after 0.1.0).
   * @param {unknown} ids
   * @param {{ source?: string, tier?: number | null, label?: string | null }} [opts]
   * @this {PlayerState}
   */
  pushItemOffer(ids, { source = 'effect', tier = null, label = null } = {}) {
    const list = [...new Set(Array.isArray(ids) ? ids : [])].filter((id) => this.gd.item(id) && this.m.itemPool.canGain(id)).slice(0, MAX_OFFER_SLOTS);
    if (!list.length) return null;
    const offer = { tier: Number.isInteger(tier) ? tier : null, source, label: typeof label === 'string' && label ? label : null, slots: list.map((id) => ({ kind: 'item', id, price: 0, sold: false })), seq: ++this.offerSeq };
    this.offers.push(offer);
    this.dirty();
    return offer;
  }

  /**
   * Item merge candidates: normal, mergeable, with a golden version.
   * @param {string} id
   * @this {PlayerState}
   */
  _itemMergeable(id) {
    const rec = this.gd.item(id);
    if (!rec || rec.isGolden || rec.itemType !== 'EQUIP' || !rec.mergeable) return false;
    const n = mergeNeed(this.gd, rec);
    if (!(n > 1 && n < 100)) return false;
    const gid = rec.upgradeChessId || rec.goldenId;
    return !!(gid && this.gd.item(gid));
  }

  /** @param {string} id @returns {PieceLoc[]} @this {PlayerState} */
  _itemLocations(id) {
    /** @type {PieceLoc[]} */
    const out = [];
    for (let i = 0; i < this.temp.length; i++) { const p = this.temp[i]; if (p && p.kind === 'item' && p.id === id) out.push({ piece: p, area: 'temp', idx: i }); }
    for (let i = 0; i < this.hand.length; i++) { const p = this.hand[i]; if (p && p.kind === 'item' && p.id === id) out.push({ piece: p, area: 'hand', idx: i }); }
    for (const holder of this.allChess()) for (const it of holder.items || []) if (it.id === id) out.push({ piece: it, area: 'equipped', holder });
    return out;
  }

  /** @param {string} id @this {PlayerState} */
  completesItemMerge(id) {
    if (!this._itemMergeable(id)) return false;
    const rec = /** @type {ItemRec} */ (this.gd.item(id));
    const n = mergeNeed(this.gd, rec);
    return this._itemLocations(id).length + 1 >= n;
  }

  /**
   * Acquire an item (buy, supply card, grant). Merges with an identical normal copy (hand/temp/equipped) into the
   * golden item (to the hand). Returns the owned piece or null.
   * `deferMerge` (effectsMeta, while onPrepEnd is on the stack): stow it — hand, else temp — and do not merge in this
   * call, even when an identical normal copy is already owned. The next prep's start runs checkItemMerges. Nothing
   * already equipped is taken off for the fight about to start. With the hand and the five visible temp slots full it
   * waits in the hidden temp queue (stow). [ASSUMED] every item granted at 休整期结束, not only 维多利亚's 战栗维式重锤
   * (owner's decision 2026-10-04).
   * `noPool: true` — the white-give sources of the four operators' trait-fixed equipment (SERVER_GAIN_EQUIP, and a
   * strategy granting the same fixed item — 变形者集群): skip the stock gate and hold no shared copy (路标月报#2
   * item 7: what the four can obtain is uncapped — held() skips the marker). NOT a blanket exemption: unlike the
   * chess pool there is no `requirePool` passthrough for items — a plain `requirePool: false` on an ordinary item
   * must stay gated (#466: any acquisition occupies, a third 商业包装方案 must fail), and a gate-skipped-but-counted
   * grant would break the held ≤ cap invariant. A golden inherits the marker only when every consumed copy was
   * exempt; 整备 of an exempt piece never waits for a second stock copy.
   * `displayed: true` — the card was already on screen (a shop slot, a reward offer: economy.js buy, prep.js
   * pickReward): the stock does not refuse it, and the copies it could not cover ride on the piece as `overStock`
   * (pool.js SharedItemPool `over`; maintainer decision 2026-11-24, after upstream #624) [ASSUMED·화면]. Every other
   * gain — a grant, a roll, a 机变 card — is still refused.
   * @param {string} itemId
   * @param {{ source?: string, toTemp?: boolean, silent?: boolean, deferMerge?: boolean, noPool?: boolean, displayed?: boolean }} [opts]
   * @returns {Piece | null}
   * @this {PlayerState}
   */
  acquireItem(itemId, { source = 'grant', toTemp = false, silent = false, deferMerge = false, noPool = false, displayed = false } = {}) {
    const rec = this.gd.item(itemId);
    if (!rec) return null;
    const pool = this.m.itemPool;
    // the shared equipment stock (pool.js SharedItemPool): a gain it cannot cover is not made; a noPool grant skips it
    if (!noPool && !displayed && !pool.canGain(itemId)) {
      this.m.toast(this, 'warn', '装备库存不足，未获得该装备');
      return null;
    }
    const left = pool.left(itemId);
    const short = noPool || left === Infinity ? 0 : Math.max(0, pool.need(itemId) - left);
    /** @type {{ noPool?: boolean, overStock?: number }} */
    const marks = noPool ? { noPool: true } : short > 0 ? { overStock: short } : {};
    /** @type {Piece | null} */
    let piece = this.newPiece('item', itemId, marks);
    // A prep-end grant may sit beside an identical copy until the next prep. The invariant counts only copies
    // without this mark, so the fight that is about to start is not reported as a missed merge.
    if (deferMerge) piece.deferMerge = true;
    if (!deferMerge && this.completesItemMerge(itemId)) {
      piece = this._mergeItem(itemId, piece);
      if (!piece) return null;
    } else if (!deferMerge && this.completesItemFusion(itemId)) {
      piece = this._fuseItem(itemId, piece);
      if (!piece) return null;
    } else {
      this.stow(piece, { allowTemp: true, toTemp });
    }
    this.recompute();
    if (!silent) this.m.dispatch(this, 'onGain', { piece, kind: 'item', source });
    return piece;
  }

  /** @param {string} itemId @param {Piece | null} [incoming] @returns {Piece | null} @this {PlayerState} */
  _mergeItem(itemId, incoming = null) {
    const rec = /** @type {ItemRec} */ (this.gd.item(itemId));
    const need = mergeNeed(this.gd, rec);
    const locs = this._itemLocations(itemId);
    /** @type {Array<PieceLoc | NewLoc>} */
    const consumed = incoming ? [{ piece: incoming, area: 'new' }] : [];
    for (const l of locs) { if (consumed.length >= need) break; consumed.push(l); }
    if (consumed.length < need) return null;
    for (const l of consumed) if (l.area !== 'new') this._detach(l);
    // the golden inherits noPool only when EVERY consumed copy was 特质-produced (held none); a mix keeps counting what
    // the bought copies held — `poolHeld` (pool.js SharedItemPool.held), not the golden's 2: a trait copy merged with a
    // bought one occupies 1, so a cap of 1 is never passed (until 2026-10-22 such a golden held 2)
    const pooled = consumed.filter((l) => !l.piece.noPool).reduce((n, l) => n + this.m.itemPool.copiesOf(l.piece), 0);
    const gid = /** @type {string} */ (rec.upgradeChessId || rec.goldenId);
    /** @type {{ noPool?: boolean, poolHeld?: number, overStock?: number }} */
    const extra = pooled === 0 ? { noPool: true } : pooled < this.m.itemPool.need(gid) ? { poolHeld: pooled } : {};
    // the copies the consumed pieces held past the stock (acquireItem `displayed`) stay held by the golden
    const over = pooled === 0 ? 0 : consumed.reduce((n, l) => n + (Number.isInteger(l.piece.overStock) ? l.piece.overStock : 0), 0);
    if (over > 0) extra.overStock = Math.min(over, pooled);
    const golden = this.newPiece('item', gid, extra);
    this.stow(golden, { allowTemp: true });
    this.stats.itemMerges++;
    this.m.dispatch(this, 'onMerge', { kind: 'item', piece: golden, itemId, consumed: consumed.map((l) => l.piece.uid) });
    return golden;
  }

  /**
   * 规程's 组合 (items.json fuseWith / fuseResult, trapChessDataDict canFuse): the owned copy of `id`'s partner — hand,
   * temp or equipped, a prep-end grant still waiting (deferMerge) left out — or null.
   * @param {string} id
   * @this {PlayerState}
   */
  _fusionPartner(id) {
    const f = this.gd.fusionOf(id);
    return f ? this._itemLocations(f.with).find((l) => !l.piece.deferMerge) || null : null;
  }

  /** @param {string} id @this {PlayerState} */
  completesItemFusion(id) { return !!this._fusionPartner(id); }

  /**
   * 组合 ("若与…同时持有则组合为…"): owning both items of a pair turns them into the pair's result at once, wherever each
   * is — hand, temp or worn — and the result goes to the hand, like an item merge into the 进阶 copy (PRTS 卫戍协议/帮助
   * "已拥有2件同一初始装备时…自动合并…发送至手牌区"; worn parts come off as a merge's do). [ASSUMED·화면] that 持有 is
   * owning (定期存折's "持有时每回合+1" is the copy in the hand), not both worn by one operator. The result holds the
   * parts' stock copies the way a merged 进阶 copy does (_mergeItem). `incoming`: the piece being gained (not yet stowed);
   * null fuses an owned copy of `itemId`.
   * @param {string} itemId @param {Piece | null} [incoming]
   * @returns {Piece | null}
   * @this {PlayerState}
   */
  _fuseItem(itemId, incoming = null) {
    const f = this.gd.fusionOf(itemId);
    if (!f) return null;
    const own = /** @type {PieceLoc | NewLoc | undefined} */ (incoming ? { piece: incoming, area: 'new' } : this._itemLocations(itemId).find((l) => !l.piece.deferMerge));
    const partner = this._fusionPartner(itemId);
    if (!own || !partner) return null;
    /** @type {Array<PieceLoc | NewLoc>} */
    const consumed = [own, partner];
    for (const l of consumed) if (l.area !== 'new') this._detach(l);
    const pooled = consumed.filter((l) => !l.piece.noPool).reduce((n, l) => n + this.m.itemPool.copiesOf(l.piece), 0);
    const extra = pooled === 0 ? { noPool: true } : pooled < this.m.itemPool.need(f.result) ? { poolHeld: pooled } : {};
    const result = this.newPiece('item', f.result, extra);
    this.stow(result, { allowTemp: true });
    // a 组合 counts as an item merge for 精巧设计 (maintainer decision 2026-11-15, from the upstream maintainer's official
    // playtest — upstream c5bf6c17, PR #944); it stays out of stats.itemMerges, the 合并进阶 count
    this.m.dispatch(this, 'onMerge', { kind: 'item', piece: result, itemId, fusion: true, consumed: consumed.map((l) => l.piece.uid) });
    return result;
  }

  /**
   * Merge every identical normal item pair currently owned (after equips / returns).
   * @this {PlayerState}
   */
  checkItemMerges() {
    // Bound the work by the actual inventory, including hidden overflow and equipped items.
    // A fixed twenty-merge limit left large batches of deferred prep-end rewards unmerged.
    const limit = this.hand.length + this.temp.length + this.allChess().reduce((n, p) => n + (p.items || []).length, 0);
    for (let guard = 0; guard < limit; guard++) {
      const counts = new Map();
      const scan = (/** @type {Piece | null} */ p) => { if (p && p.kind === 'item' && this._itemMergeable(p.id)) counts.set(p.id, (counts.get(p.id) || 0) + 1); };
      for (const p of this.hand) scan(p);
      for (const p of this.temp) scan(p);
      for (const holder of this.allChess()) for (const it of holder.items || []) scan(it);
      let did = false;
      for (const [id, n] of counts) {
        const rec = /** @type {ItemRec} */ (this.gd.item(id));
        const need = mergeNeed(this.gd, rec);
        if (n >= need) { if (this._mergeItem(id, null)) did = true; break; }
      }
      // then 组合 pairs (_fuseItem)
      if (!did) {
        const owned = [...this.hand, ...this.temp, ...this.allChess().flatMap((h) => h.items || [])];
        const p = owned.find((x) => x && x.kind === 'item' && !x.deferMerge && this.completesItemFusion(x.id));
        if (p && this._fuseItem(p.id, null)) did = true;
      }
      if (!did) return;
    }
  }
}
