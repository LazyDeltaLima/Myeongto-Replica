// server/sim/battle/economy.js — Battle methods: DP, IN_BATTLE bond layer gains (capped by layerGainRoom) and bounty
// coins.
// Installed on Battle.prototype by server/sim/Battle.js (a method container: never instantiated; `this` is the battle).

/** @import { Battle } from '../Battle.js' */
/** @import { Unit } from '../units.js' */
/**
 * @typedef {{ key?: string, cost?: number, takes?: (u: Unit) => unknown, initDp?: number, minDp?: number }} DeckModifier
 */
import { layerGainRoom, layerCapOf } from '../../../shared/constants.js';

export class BattleEconomy {
  /**
   * @param {string | null | undefined} playerId @param {number} n
   * @this {Battle}
   */
  addDp(playerId, n) {
    const ps = this.getPlayer(playerId);
    if (!ps || !Number.isFinite(n)) return 0;
    ps.dp = Math.max(ps.dpMin, Math.min(this.flags.dpMax, ps.dp + n));
    return ps.dp;
  }

  /**
   * Has the player the DP to pay `cost` (the client's `IsCostEnough`: what is left may go down to its lower limit `dpMin`)?
   * @param {string | null | undefined} playerId @param {number} cost
   * @this {Battle}
   */
  canPayDp(playerId, cost) {
    const ps = this.getPlayer(playerId);
    return !!ps && ps.dp - cost + 1e-9 >= ps.dpMin;
  }

  /**
   * A change of the decks read before the battle (the client's `DeckModifier`; it merges those of all players, so each works on every
   * player's deck — docs/rules/sim.md 「편성 버프」): `cost` onto the deployment cost of the operators `takes` accepts, `initDp` onto the
   * initial DP, `minDp` onto the lower limit of the DP. `key`: of the `cost` changes with one key only the strongest counts, of the
   * `minDp` ones the highest value (`MinCostExtremeSetting.takeMax`); without a key each counts.
   * @param {DeckModifier} mod
   * @this {Battle}
   */
  addDeckModifier(mod) {
    this._deckModifiers.push(mod);
  }

  /**
   * The deck modifiers take effect: once, as the battle starts, before the first deployment. By then every kit and content module is
   * installed, so a change of the operator's own base cost (the relic 凝冰砥石) comes first and these are added to it, as in the client
   * (a relic rewrites the character's data, `Card._PreprocessCharCost` adds to the card's cost made from it).
   * @this {Battle}
   */
  _applyDeckModifiers() {
    /** @type {Map<unknown, DeckModifier>} */
    const cost = new Map(), minDp = new Map();
    let initDp = 0;
    for (const m of this._deckModifiers) {
      const key = m.key ?? m;
      if (m.cost && !(Math.abs(cost.get(key)?.cost ?? 0) >= Math.abs(m.cost))) cost.set(key, m);
      if (m.minDp && !((minDp.get(key)?.minDp ?? -Infinity) >= m.minDp)) minDp.set(key, m);
      initDp += m.initDp ?? 0;
    }
    for (const { cost: n = 0, takes } of cost.values()) {
      for (const u of this.allyUnits) if (u.kind === 'op' && takes?.(u)) u.base.cost = Math.max(0, u.base.cost + n);
    }
    for (const ps of this.players) {
      for (const { minDp: n = 0 } of minDp.values()) ps.dpMin += n;
      if (initDp) this.addDp(ps.playerId, initDp);
    }
  }

  /**
   * Record an IN_BATTLE layer gain (no-op when gains are disabled). Returns the layers added: at most the room left
   * under the cap on the live copy — BOND_LAYER_CAP (999, shared/constants.js), the client's AddBondCount `min(L + n, 999)`,
   * or none under the spec's `flags.noLayerCap` (a custom 规则 match: layerCapOf); the
   * `layerGain` hook (魔王's +1 …) runs first, then the clamp; a bond already at the cap gains 0 (no hook, no event).
   * Without a live copy of the bond (a partial PlayerBattleInput) the battle's own gains count; the match's settle
   * clamps the persistent count the same way.
   * `opts.temp`: a 临时层数 gain (卫戍协议：规程 — AutoChessAddBondStackCount `_isTemp`): the live copy counts it like any
   * layer for the rest of the battle, the result keeps it apart (`tempLayerGains`) and the match's settle drops it unless
   * a 特质 converts it to fixed layers (SERVER_CONVERT_TEMP_BOND*). The `layerGain` hook sees `ctx.temp`; [ASSUMED·CN:
   * the CN-only node is not readable here] the hook's modifiers and the 999 cap apply to it as to a fixed gain.
   * @param {string | null | undefined} playerId @param {string} bondId @param {number} n @param {string} [reason]
   * @param {{ source?: Unit | null, temp?: boolean, tile?: number[] }} [opts]
   * @this {Battle}
   */
  addLayers(playerId, bondId, n, reason = '', opts = {}) {
    if (!this.flags.layerGainsEnabled || !(n > 0) || !Number.isFinite(n) || playerId == null) return 0;
    const pp = this._pp(playerId);
    if (!pp) return 0;
    const ps = this.getPlayer(playerId);
    const live = ps && ps.bonds[bondId] ? (ps.bonds[bondId].layers ?? 0) : (pp.layerGains[bondId] ?? 0) + (pp.tempLayerGains?.[bondId] ?? 0);
    const cap = layerCapOf(this.flags);
    if (!(layerGainRoom(live, Infinity, cap) > 0)) return 0;
    const source = opts.source ?? null;
    const temp = opts.temp === true;
    const ctx = { playerId, bondId, n, reason, source, temp, tile: Array.isArray(opts.tile) ? opts.tile : this._sourceTile(source) };
    if (this._hooks.layerGain) { this.emit('layerGain', ctx); if (!(ctx.n > 0) || !Number.isFinite(ctx.n)) return 0; }
    const add = layerGainRoom(live, ctx.n, cap);
    if (!(add > 0)) return 0;
    const book = temp ? (pp.tempLayerGains ??= {}) : pp.layerGains;
    book[bondId] = (book[bondId] ?? 0) + add;
    if (ps && ps.bonds[bondId]) ps.bonds[bondId].layers = (ps.bonds[bondId].layers ?? 0) + add;
    this._ev(['layer', playerId, bondId, add]);
    return add;
  }

  /**
   * The 临时层数 a player gained so far in this battle ({ [bondId]: n }, a copy; {} without any): the part of the live
   * layers that is temporary. Read only — the bond strip draws it apart (battle/runner.js noteLayers).
   * @param {string | null | undefined} playerId @returns {Record<string, number>}
   * @this {Battle}
   */
  tempLayerGainsOf(playerId) {
    const pp = playerId == null ? null : this._pp(playerId);
    return pp && pp.tempLayerGains ? { ...pp.tempLayerGains } : {};
  }

  /**
   * Tile of a gain's source unit ([r, c]): where it stands, or where it stood when it left the field during this very
   * instant (a "被击倒时" gain fires from its `death`). null otherwise (no source, long gone, not a unit).
   * @param {Unit | null | undefined} u @returns {number[] | null}
   * @this {Battle}
   */
  _sourceTile(u) {
    if (!u || typeof u !== 'object' || !Number.isFinite(u.x)) return null;
    const here = u.alive && u.deployed && !u.hidden;
    if (!here && !(u.deathAt === this.time && !u.alive)) return null;
    return u.side === 'ally' ? [u.tileR, u.tileC] : [Math.round(u.y), Math.round(u.x)];
  }

  /**
   * The player a kill bounty (`unit.bounty`: a 悬赏 card's enemy, a 鸭爵 swap) pays when its enemy dies: the bounty pays
   * whenever the body dies (the owner's decision, relayed 2026-10-06). An operator or summon of a player of this battle
   * that dealt the blow pays its player ("将其击倒者获得N资金" — a 联防 helper included); any other death — 无来源 damage
   * (terrain, an uncredited tick), its own drain, another enemy, an ownerless unit — pays the card's owner when that
   * player fights here (own field, Final Assault / Hidden Core), else (联防, where the owner is the leaker) the player
   * whose half of the field it fell on: PRTS 卫戍协议：盟约 决策 "该敌人于对应玩家所属区域倒下时，使相应玩家获得额外资金"
   * [ASSUMED for 联防: no source names the payee of a death nobody caused there]. Until 0.2.0 that fallback was the
   * leaker, who has no entry in a 联防 battle, and addCoins dropped the coins (community report of 2026-10-06
   * 「被源石地板烫死的悬赏没给赏金」: in 0.1.x the 联防 field was the round's map, as it is again since 0.2.1, 战场#04's
   * 活性源石 included).
   * @param {Unit} unit @param {Unit | null} [killer]
   * @this {Battle}
   */
  _bountyPayee(unit, killer = null) {
    if (killer && killer.side === 'ally' && killer.ownerId != null && this._pp(killer.ownerId)) return killer.ownerId;
    const owner = unit.bounty?.ownerPlayerId ?? unit.ownerId;
    if (owner != null && this._pp(owner)) return owner;
    return this._ownerForTile([Math.round(unit.y), Math.round(unit.x)]);
  }

  /**
   * @param {string | null | undefined} playerId @param {number} n
   * @this {Battle}
   */
  addCoins(playerId, n) {
    const pp = this._pp(playerId);
    if (!pp || !(n > 0) || !Number.isFinite(n)) return 0;
    pp.coins += n;
    this._ev(['bounty', playerId, n]);
    return n;
  }
}
