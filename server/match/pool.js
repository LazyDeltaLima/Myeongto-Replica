// server/match/pool.js — the SHARED chess pool (copies per base chess, across all players), per-match bans,
// copy-weighted shop rolls (research 00-INDEX §3, §6; DESIGN §6.2).
//
// Model:
//   * Every visible (non-hidden, non-DIY) base chess that is not banned this match has `cap` copies
//     (GameData.poolCopies: the 独立模拟 (solo) table config.economy.poolCopies[tier] with its per-operator
//     poolCopiesOverrides, × coopPoolMultiplier in a 同盟模拟 co-op match, × a custom ruleset's pool percent).
//     `left[baseId]` = the signed capacity minus the copies owned; the public left() and the rolls clamp a deficit
//     to zero.
//   * Owning a piece takes copies: a normal piece holds 1, an elite holds 3 (merge of 3 normals). Shop displays
//     do NOT reserve copies, and an operator card already shown stays buyable when left = 0 (the stock only gates what
//     the shop draws: 路标月报#2 ~2:55, GitHub #498 — the purchase overdraws like a grant). A reward offer's pick still
//     fails (SOLD_OUT) when left = 0.
//   * Pieces remember how many copies they hold (`piece.poolCopies`), so selling / elimination / temp wipes return
//     exactly what was taken — hidden/banned chess hold 0. An acquired piece takes its full copies even past the cap
//     (`take(…, { overdraw: true })`: a grant, a shop purchase of a card shown before the stock ran out, a merge's or
//     promotion's elite, 拟态物质's copy beyond the stock), so the
//     raw balance can go negative and selling one copy does not reopen the stock while ownership stays above the cap.
//   * Invariant (tests): left ≤ cap and left + Σ held copies == cap for every base chess.
//
// Rolls: each chess slot draws ONE copy uniformly from all remaining copies of eligible chess with tier ≤ shop level
// ("copy-weighted"; duplicates within a roll allowed). The item slot picks a tier with the same tier shares, then a
// uniform shop-eligible item of that tier that the shared equipment stock (SharedItemPool, below) still covers (falling
// back to lower tiers). A roll may add entries outside the pool
// (`extra`, after its own): one player's 自选 stock (0.2.0, player/diy.js diyRollEntries) — weighted by its copies like
// any chess, drawn by that player's shop only.

import { operatorOff } from '../../shared/seasons.js';
/** @import { Piece } from './player/pieces.js' */
/** @typedef {ReturnType<typeof import('../sim/rng.js').createRng>} Rng */

/**
 * Per-match disabled bond set D and banned chess (research 01 A2): D = uniform sample of `core` core bonds and `addon`
 * add-on bonds among weight > 0 bonds that are active in the mode. A visible chess is banned iff every one of its
 * bonds is in D ∪ mode.inactiveBondIds.
 * A custom ruleset (gd.bondPick, maintainer decision 2026-10-18): a 'ban' bond is in D every match — the official
 * absence, so its operators that have another bond still come and the bond still counts through them —, an 'allow' bond
 * is never drawn; the counts are drawn from the bonds left to the draw. The draw shuffles the same lists as the official
 * one and takes the first eligible ones, so the rng stream (and every later setup draw) is the official one.
 * 规程 (shared/seasons.js coreBondBan, `opts.coreBan`): an operator with a core bond is banned once every core bond of it is
 * in D ∪ inactive, its add-on bonds or not (shared/seasons.js bondsOff). A custom ruleset's operator settings
 * (gd.opPicks, maintainer decision 2026-12-18) ban an operator every match or keep it whatever its bonds (bannedChessFor).
 * 规程's solo match (shared/seasons.js soloBondGroups, `opts.soloGroups`; not a custom ruleset, which keeps its own counts):
 * the core bonds are not drawn by count but split in two (`groups`, each in table order): the same shuffle of the core
 * list as the official draw, its first ⌊n/2⌋ the right group, the rest the left one. The briefing picks the group that
 * plays (match/phases.js pickBondGroup); until then the left one does, so D holds the right one — the core bonds the
 * count draw takes at 5 of 10, and no other draw moves.
 * @param {import('./gamedata.js').GameData} gd
 * @param {Rng} rng seeded rng (createRng)
 * @param {{ coreBan?: boolean, soloGroups?: boolean }} [opts]
 * @returns {{ drawn: string[], staticOff: string[], banned: string[], groups: string[][] | null, addonDrawn: string[] }} `addonDrawn`:
 *   the add-on bonds of the draw (a group pick keeps them)
 */
export function drawDisabledBonds(gd, rng, { coreBan = false, soloGroups = false } = {}) {
  const { core: nCore, addon: nAddon } = gd.bans(gd.difficulty);
  const staticOff = [...gd.modeInactiveBonds].filter((b) => gd.bond(b)).sort();
  const eligible = gd.bondIds.filter((b) => {
    const bond = gd.bond(b);
    return bond && Number(bond.weight) > 0 && !gd.modeInactiveBonds.has(b);
  });
  const core = eligible.filter((b) => /** @type {Record<string, unknown>} */ (gd.bond(b)).isCore);
  const addon = eligible.filter((b) => !/** @type {Record<string, unknown>} */ (gd.bond(b)).isCore);
  /** @param {string} b */
  const random = (b) => gd.bondPick(b) == null;
  const forced = eligible.filter((b) => gd.bondPick(b) === 'ban');
  let groups = null;
  let coreDrawn;
  if (soloGroups && gd.isSolo && !gd.custom && core.length >= 2) {
    const order = sample(core, core.length, rng);
    const half = Math.floor(order.length / 2);
    /** @param {Set<string>} set */
    const inOrder = (set) => core.filter((b) => set.has(b));
    groups = [inOrder(new Set(order.slice(half))), inOrder(new Set(order.slice(0, half)))];
    coreDrawn = groups[1];
  } else {
    coreDrawn = sample(core, nCore, rng, random);
  }
  const addonDrawn = sample(addon, nAddon, rng, random).sort();
  const drawn = [...new Set([...forced, ...coreDrawn, ...addonDrawn])].sort();
  return { drawn, staticOff, banned: bannedChessFor(gd, new Set([...drawn, ...staticOff]), coreBan), groups, addonDrawn };
}

/**
 * The visible chess banned when `off` are the bonds off this match (drawn + the mode's static list): every bond of it
 * off, or with `coreBan` every core bond of it — unless a custom ruleset sets the operator (gd.opPicks: 'ban' always
 * banned, 'allow' never; shared/seasons.js operatorOff). No randomness.
 * @param {import('./gamedata.js').GameData} gd @param {Set<string>} off @param {boolean} [coreBan]
 * @returns {string[]}
 */
export function bannedChessFor(gd, off, coreBan = false) {
  /** @param {string} b */
  const isCore = (b) => !!gd.bond(b)?.isCore;
  const pick = gd.opPicks;
  return gd.visibleChess.filter((id) => { const c = gd.chess(id); return operatorOff(c?.charId, c?.bonds, off, { coreBan, isCore, pick }); });
}

/**
 * `n` of `arr` in a shuffled order — the first ones `ok` takes (all: the official sample).
 * @param {string[]} arr
 * @param {number} n
 * @param {Rng} rng
 * @param {((b: string) => boolean) | null} [ok]
 * @returns {string[]}
 */
function sample(arr, n, rng, ok = null) {
  const a = arr.slice();
  rng.shuffle(a);
  const pool = ok ? a.filter(ok) : a;
  return pool.slice(0, Math.max(0, Math.min(n, pool.length)));
}

export class SharedPool {
  /**
   * @param {import('./gamedata.js').GameData} gd
   * @param {{ banned?: Iterable<string> }} [opts]
   */
  constructor(gd, { banned = [] } = {}) {
    this.gd = gd;
    const ban = new Set(banned);
    /** @type {Map<string, { cap: number, left: number, tier: number }>} */
    this.entries = new Map();
    for (const id of gd.visibleChess) {
      if (ban.has(id)) continue;
      const cap = gd.poolCopies(id);
      if (cap <= 0) continue;
      this.entries.set(id, { cap, left: cap, tier: gd.tierOf(id) });
    }
    this.banned = [...ban].sort();
  }

  /**
   * Whether a base chess is part of this match's pool (visible, not banned).
   * @param {string} baseId
   */
  has(baseId) { return this.entries.has(baseId); }
  /** @param {string} baseId */
  cap(baseId) { return this.entries.get(baseId)?.cap ?? 0; }
  /** @param {string} baseId */
  left(baseId) { return Math.max(0, this.entries.get(baseId)?.left ?? 0); }

  /**
   * Take up to n copies; returns the number actually taken (0 when not in the pool / empty). `overdraw`: take all n
   * even past the stock (an owned piece always occupies its copies).
   * @param {string} baseId
   * @param {number} [n]
   * @param {{ overdraw?: boolean }} [opts]
   */
  take(baseId, n = 1, { overdraw = false } = {}) {
    const e = this.entries.get(baseId);
    if (!e || !(n > 0)) return 0;
    const k = overdraw ? Math.floor(n) : Math.min(Math.max(0, e.left), Math.floor(n));
    e.left -= k;
    return k;
  }

  /**
   * Return n copies (clamped at the cap). Returns the number actually returned.
   * @param {string} baseId
   * @param {number} [n]
   */
  give(baseId, n = 1) {
    const e = this.entries.get(baseId);
    if (!e || !(n > 0)) return 0;
    const k = Math.min(e.cap - e.left, Math.floor(n));
    e.left += k;
    return k;
  }

  /**
   * Remaining copies of eligible chess (tier ≤ maxTier, or exactly `tier`): the pool's entries, then `extra` ([id, entry]
   * pairs of the same shape — a player's 自选 stock) under the same filters. `ignoreCounts`: every eligible identity
   * once, whatever its copies left (拟态物质's draw).
   * @param {{ maxTier?: number, tier?: number|null, filter?: ((id: string, e: { left: number, tier: number }) => boolean) | null, extra?: Iterable<[string, { left: number, tier: number }]>|null, ignoreCounts?: boolean }} [opts]
   */
  _eligible({ maxTier = 6, tier = null, filter = null, extra = null, ignoreCounts = false } = {}) {
    /** @type {[string, number][]} */
    const out = [];
    /** @param {Iterable<[string, { left: number, tier: number }]>} list */
    const scan = (list) => {
      for (const [id, e] of list) {
        if (!ignoreCounts && e.left <= 0) continue;
        if (tier != null ? e.tier !== tier : e.tier > maxTier) continue;
        if (filter && !filter(id, e)) continue;
        out.push([id, ignoreCounts ? 1 : e.left]);
      }
    };
    scan(this.entries);
    if (extra) scan(extra);
    return out;
  }

  /**
   * Copy-weighted roll: one copy uniformly among remaining copies of eligible chess. Returns a base id or null.
   * @param {Function} rng
   * @param {{ maxTier?: number, tier?: number|null, filter?: (id: string, e: { left: number, tier: number }) => boolean,
   *   extra?: Iterable<[string, { left: number, tier: number }]>|null, ignoreCounts?: boolean }} [opts]
   */
  roll(rng, opts = {}) {
    const el = this._eligible(opts);
    let total = 0;
    for (const [, n] of el) total += n;
    if (total <= 0) return null;
    let r = rng() * total;
    for (const [id, n] of el) { r -= n; if (r < 0) return id; }
    return el[el.length - 1][0];
  }

  /**
   * Tier shares of a copy-weighted roll at shop level `maxTier` (current remaining copies).
   * @param {number} maxTier
   * @returns {Record<string, number>}
   */
  tierShares(maxTier) {
    /** @type {Record<string, number>} */
    const t = {};
    let total = 0;
    for (const [, e] of this.entries) {
      if (e.tier > maxTier || e.left <= 0) continue;
      t[e.tier] = (t[e.tier] || 0) + e.left;
      total += e.left;
    }
    /** @type {Record<string, number>} */
    const out = {};
    for (const k of Object.keys(t)) out[k] = total > 0 ? t[k] / total : 0;
    return out;
  }

  /**
   * Item roll for the shop's item slot: tier by the chess tier shares at this level, uniform item within the tier,
   * falling back to lower tiers when a tier has no item. With `stock` (SharedItemPool) an item the shared equipment
   * stock cannot cover is left out of its tier first. Returns an item id or null.
   * @param {Function} rng @param {number} maxTier @param {SharedItemPool | null} [stock]
   * @returns {string | null}
   */
  rollItem(rng, maxTier, stock = null) {
    const shares = this.tierShares(maxTier);
    const tiers = Object.keys(shares).map(Number).sort((a, b) => a - b);
    let tier = null;
    if (tiers.length) {
      let r = rng();
      for (const t of tiers) { r -= shares[t]; if (r < 0) { tier = t; break; } }
      if (tier == null) tier = tiers[tiers.length - 1];
    } else {
      tier = 1 + Math.floor(rng() * Math.max(1, maxTier));
    }
    for (let t = tier; t >= 1; t--) {
      const list = (this.gd.shopItemsByTier[t] || []).filter((id) => !stock || stock.canGain(id));
      if (list.length) return stock ? stock.pick(rng, list) : list[Math.floor(rng() * list.length)];
    }
    for (let t = tier + 1; t <= 6; t++) {
      const list = (this.gd.shopItemsByTier[t] || []).filter((id) => !stock || stock.canGain(id));
      if (list.length) return stock ? stock.pick(rng, list) : list[Math.floor(rng() * list.length)];
    }
    return null;
  }

  /** { baseId: left } snapshot (tests / diagnostics). */
  snapshot() {
    /** @type {Record<string, number>} */
    const o = {};
    for (const [id, e] of this.entries) o[id] = Math.max(0, e.left);
    return o;
  }

  totalLeft() {
    let n = 0;
    for (const e of this.entries.values()) n += Math.max(0, e.left);
    return n;
  }
}

/**
 * Shared shop-equipment stock (upstream 6bfc0827, GitHub #466): every shop item has a match-wide cap, counted live from
 * what every player owns — hand, temp area and the items equipped on board pieces (the bench's pieces carry theirs
 * too). A normal item occupies 1, an advanced (golden) one 2. Shop / choice displays reserve nothing. Caps
 * (config.economy.itemPoolCopies by tier 4/6/7/8/7/3 + itemPoolCopiesOverrides, e.g. 商业包装方案 2) are the 路标月报#2
 * measurements (路标档案馆, bilibili BV1eLXXBqEgF, 2026-03-29, ~1:30) and are the same in solo and co-op. Items that
 * are not shop items (effect-only special equipment) have no cap. [ASSUMED] An item that is consumed, destroyed or
 * removed by an elimination no longer occupies stock (the video shows the ownership model, not every removal path):
 * this is a concurrent cap, never a limit on appearances or purchases per match.
 * The four uncapped 〈获得时〉 fixed-equipment traits (SERVER_GAIN_EQUIP: 诗怀雅 / 卡涅利安 and 蜜蜡 (shared garrison 49) /
 * 耶拉 / 缪尔赛思 — 路标月报#2 item 7) carry `noPool` and hold no stock (acquireItem marks them; held() skips them),
 * upstream PR #496 (GitHub #488). Pool-draw traits (洛洛 / 焰尾, SERVER_POOL_*) stay pool-bound like any acquisition.
 * An equipment card already on screen — a shop slot (a frozen one included) or a reward offer — is bought past the
 * stock (maintainer decision 2026-11-24, after upstream 72ebd9f3 / #624) [ASSUMED·화면: no official recording shows it
 * for equipment; the operator rule's video, 路标月报#2 ~2:55, shows operator cards only]: the piece takes the copies it
 * holds as any piece does, and the copies the stock could not cover ride on it as `overStock` (acquireItem `displayed`),
 * so the owned count may pass the cap by exactly what those pieces carry (`over`, invariants.js). `left()` clamps at 0,
 * so the rolls keep leaving the item out until enough copies leave ownership; a piece that leaves takes its mark along.
 */
export class SharedItemPool {
  /** @param {import('./gamedata.js').GameData} gd @param {() => Iterable<import('./PlayerState.js').PlayerState>} players every seat of the match (eliminated ones hold nothing) */
  constructor(gd, players) { this.gd = gd; this.players = players; }
  /**
   * The cap of an item's base, or null (uncapped).
   * @param {string} id
   */
  cap(id) { return this.gd.itemPoolCopies(id); }
  /**
   * Copies one piece of `id` occupies: an advanced (golden) item is the merge of two.
   * @param {string} id
   */
  need(id) { return this.gd.isGolden(id) ? 2 : 1; }
  /**
   * Copies item piece `p` occupies: none when trait-produced (`noPool`), its `poolHeld` when merged from a trait copy and a bought one (player/acquire.js _mergeItem), else need().
   * @param {Piece} p
   */
  copiesOf(p) { return p.noPool ? 0 : Number.isInteger(p.poolHeld) ? p.poolHeld : this.need(p.id); }
  /** @param {string} id */
  held(id) {
    const base = this.gd.baseIdOf(id);
    let count = 0;
    /** @param {Piece | null | undefined} p */
    const see = (p) => {
      if (!p) return;
      if (p.kind === 'item' && this.gd.baseIdOf(p.id) === base) count += this.copiesOf(p);
      for (const item of p.items || []) if (this.gd.baseIdOf(item.id) === base) count += this.copiesOf(item);
    };
    for (const ps of this.players()) {
      for (const p of ps.hand) see(p);
      for (const p of ps.temp) see(p);
      for (const p of ps.board.values()) see(p);
    }
    return count;
  }
  /**
   * Copies of `id`'s base the owned pieces hold past the cap: the `overStock` marks of pieces bought from a card already
   * on screen while the stock was short (acquireItem `displayed`). held − over never passes the cap.
   * @param {string} id
   */
  over(id) {
    const base = this.gd.baseIdOf(id);
    let count = 0;
    /** @param {Piece | null | undefined} p */
    const see = (p) => {
      if (!p) return;
      if (p.kind === 'item' && !p.noPool && Number.isInteger(p.overStock) && this.gd.baseIdOf(p.id) === base) count += p.overStock;
      for (const item of p.items || []) see(item);
    };
    for (const ps of this.players()) {
      for (const p of ps.hand) see(p);
      for (const p of ps.temp) see(p);
      for (const p of ps.board.values()) see(p);
    }
    return count;
  }
  /** @param {string} id */
  left(id) { const cap = this.cap(id); return cap == null ? Infinity : Math.max(0, cap - this.held(id)); }
  /** @param {string} id */
  canGain(id) { return this.left(id) >= this.need(id); }
  /**
   * One id of `ids` the stock can cover: uniform, or by `weights` (Map id → weight). The stock gates eligibility, not
   * probability — the measured table alone does not give shop odds.
   * @param {Function} rng @param {string[]} ids @param {Map<string, number> | null} [weights]
   * @returns {string | null}
   */
  pick(rng, ids, weights = null) {
    const list = [...new Set(ids)].filter((id) => this.canGain(id));
    const pairs = list.map((id) => /** @type {[string, number]} */ ([id, weights ? Math.max(0, Number(weights.get(id)) || 0) : 1]));
    const total = pairs.reduce((n, p) => n + p[1], 0);
    if (!(total > 0)) return null;
    let r = rng() * total;
    for (const [id, weight] of pairs) if ((r -= weight) < 0) return id;
    return pairs.at(-1)?.[0] || null;
  }
}
