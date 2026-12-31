// server/match/effectsMeta.js — registry + dispatcher of prep-phase ("SERVER_*") effects (DESIGN §6.4).
// Full API reference with examples: docs/META.md.
//
// Registry keys (one handler object per key; a later register() of the same key replaces the earlier one, so content
// registered by server/sim/content/*.js → registerMeta(registry) overrides the engine's built-in defaults):
//   garrison:<effectKey>   特质 prep effects (data/garrisons.json effectKey, e.g. 'garrison:SERVER_ADD_BOND_METHOD')
//   band:<bandId>          strategy (band) effects
//   bond:<bondId>          bond meta effects (助力 per-round layers, 远见 milestones, …)
//   item:<itemKey>         equipment / Arts (itemKey = item id without the _a/_b suffix, e.g. 'item:chess_item_1_03_e')
//   choice:<effectId>      机变 card application (overrides the family default in choices.js)
//   relic:<relicId>        a relic of a 临界 match (shared/ascensionRelics.js), for the players who hold it (PlayerState.relics)
//   effect:<id>            persistent EffectRefs added with ctx.addEffect({ key: 'effect:<id>' … })
//   global:<name>          runs for every player on every hook
//
// Hooks (handler methods; all optional, signature (ctx, ev)):
//   onRoundStart onIncome onPrepStart onPrepEnd onGain onSold onSellPrice onRefresh onNextRefresh onPrice onBuy onSpend onMerge onLevelUp
//   onBattleStart onBattleResult onChoicePick onEquip onArt onDestroy onLayers onActiveBonds onRewardOffer onLpOut onRelicTake onLpLost
// (onActiveBonds: the set of active bonds changed — PlayerState.recompute, player/round.js _reportActiveBonds.)
// (onSellPrice: a price query of an owned chess — PlayerState.sellGainOf, views + sell —, pure; no 特质 runs on it.)
// (onNextRefresh: does the player's next manual refresh set the strategy off — PlayerViews.privateView, pure; no 特质 runs on it.)
// Garrisons fire only on the hook of their eventType (SERVER_GAIN→onGain of the gained piece, SERVER_PREP_START→
// onPrepStart — 「进入休整期时」, PREP opening after the round's 机变 draft (content/bands/meta.js header) —, SERVER_PREP_FIN→onPrepEnd, SERVER_CHESS_SOLD→onSold of the sold piece, SERVER_PRICE→onPrice of the
// slot's chess, SERVER_REFRESH_SHOP→onRefresh, SERVER_BATTLE_FIN→onBattleResult of a normal battle — 规程's 「<进入休整期时>」
// temp-layer conversions, ev.result.tempLayerGains, ctx.tempLayers); the dispatcher calls `handler[hook] ?? handler.run`. A handler may
// widen that per garrison with `garrisonHooks(garrison) → hook[]` (e.g. "<进入休整期时><休整期结束时>"). Owned-piece
// garrisons fire for board pieces, and for hand pieces unless bbStr.conditionkey is 'character_target_inboard'. A
// refresh (onRefresh) runs those that stood on the board / in the hand when it happened (taken before its first
// handler): a chess gained during its dispatch — 贾维's gift, the elite that gift completes — waits for the next refresh.
// 投资人 (investShip) active ⇒ SERVER_GAIN garrisons run ×2 (×3 at ≥ 100 layers) — owned by the dispatcher.
// ctx.triggerGarrisons(uid, eventType) re-runs another piece's garrisons (铃兰, "触发…的获得时效果", 特质相同).
// Items: onEquip / onArt / onDestroy go to the item's own handler only; every other hook runs for items equipped on
// owned chess (ev.source.holder). That step walks a snapshot — the owned chess and each holder's items as they stand
// when it begins (every [holder, item] pair, taken before the first item runs) — and runs an item only if, when its
// turn comes, it is still equipped on that holder and the holder is still owned: handlers move and destroy pieces
// mid-walk (突变细胞 destroys its holder, returns the equipment to the hand and gains an operator; normal 博士投影
// destroys itself, which splices holder.items), and a live walk skipped the next item or ran it with a holder that was
// gone. Pieces gained or equipped during the walk wait for the next dispatch; an item moved during it runs at most once
// (on the holder it stood on, if its turn came before the move).
// Dispatch order per player: global → band → bonds → garrisons (board reading order,
// then hand) → equipped items → relics (pick order) → effects (insertion order); onPrice runs the priced chess's own 特质 first (购买价格为N
// sets the price the discounts and caps of bonds / strategies then act on — user playtest #5).
// onRefresh also runs the garrisons first, before a gift (贾维) can consume existing copies in a merge — [ASSUMED]
// order, no source states it (upstream #627, upstream PR #642).
// Every call is try/catch-guarded; nested dispatch depth is capped (MAX_DEPTH) so content can never loop the server.
// An eliminated player gets no dispatch, except the persistent effects whose handler sets `afterElimination: true`
// (onRoundStart, EffectDispatcher.dispatchEliminated: 信标's gift — GitHub #86).

import { itemKey } from './gamedata.js';
import { boardOrder, parseKey, tileKey } from './board.js';
import { pieceBonds as bondsOfPiece } from './bondsMeta.js';
import { registerAllMeta } from '../sim/content/index.js';
import { bandCommandKey, bandPassiveKey, hasActiveStage } from '../sim/content/bands/meta.js';
import { prepConditionKnown } from '../sim/content/garrisons/prep/shared.js';
import { registerBuiltins } from './builtinMeta.js';
import { onGiftTicker } from './botEmotes.js';
import { previewContext } from './preview.js';
import { createRng, deriveSeed } from '../sim/rng.js';
import { traitEventFx } from '../../shared/traitFx.js';
import { ascensionRelic } from '../../shared/ascensionRelics.js';
/** @import { Match } from './Match.js' */
/** @import { PlayerState } from './PlayerState.js' */
/** @import { GameData } from './gamedata.js' */
/** @import { Piece } from './player/pieces.js' */
/** @import { PreviewState } from './preview.js' */
/** @import { ShopSlot } from './player/economy.js' */
/** @import { PlayerBattleInput } from './player/round.js' */
/** @import { EffectRef } from './PlayerState.js' */
/** @import { ChoiceCard } from './choices.js' */
/** @import { PlayerResult, BattleResult } from '../sim/battle/lifecycle.js' */
/** @import { BandRec, BandSkillEv } from '../sim/content/bands/meta.js' */
/** @import { SpawnSpec, WaveRoute } from './waves.js' */

/**
 * The state of every player of the match as one string (EffectDispatcher._call: did a 特质's run change anything?). The
 * players' own fields — funds, layers, shop, hand, board, counters, effects … — without the engine links (`m`, `gd`), the
 * caches (`_`-prefixed) and the connection flags; Maps and Sets as arrays, an object met twice written once.
 * Cost (measured 2026-11-12 on a desktop x86 machine): ~0.1 ms and ~12 KB for a 4-player room, growing with the players; two per
 * 特质 run that has an effect, only for a connected human seat (_traitFx), never on onPrice. Estimated: a human's round
 * (≲ 60 runs, not measured) ≈ 30 ms at a 2–3× slower server CPU, ≈ 0.05 % of one core per player — a tenth of the core
 * takes ~200 humans preparing at once, and m.private serialises a string of the same size on every change anyway, so
 * that goes first. If it ever shows in a profile: let the handlers report an effect (ctx) instead of comparing — every
 * prep 特质 handler of content/garrisons/prep/*.js would change.
 */
const STATE_SKIP = new Set(['m', 'gd', 'connected', 'left', 'ready', 'infoReady', 'infoReroll', 'lastEmoteAt', 'autoplay']);
/** @param {Match} m */
function traitState(m) {
  const seen = new WeakSet();
  return JSON.stringify([...(m?.players?.values?.() ?? [])], function (k, v) {
    if (this && this.constructor && this.constructor.name === 'PlayerState' && (STATE_SKIP.has(k) || k.startsWith('_'))) return undefined;
    if (typeof v === 'function') return undefined;
    if (v && typeof v === 'object') {
      if (seen.has(v)) return '~';
      seen.add(v);
      if (v instanceof Map) return [...v];
      if (v instanceof Set) return [...v];
    }
    return v;
  });
}

export const HOOKS = Object.freeze([
  'onRoundStart', 'onIncome', 'onPrepStart', 'onPrepEnd', 'onGain', 'onSold', 'onSellPrice', 'onRefresh', 'onNextRefresh', 'onPrice', 'onBuy',
  'onSpend', 'onMerge', 'onLevelUp', 'onBattleStart', 'onBattleResult', 'onChoicePick', 'onEquip', 'onArt',
  'onDestroy', 'onLayers', 'onActiveBonds', 'onBandSkill', 'onBandSkillUsed',
  'onRewardOffer', 'onLpOut', 'onRelicTake', 'onLpLost',
]);
/** Non-hook members a handler object may carry. */
const HANDLER_EXTRAS = new Set(['run', 'garrisonHooks']);

/** @type {Readonly<Record<string, string>>} Garrison eventType → dispatcher hook. */
export const GARRISON_HOOK = Object.freeze({
  SERVER_GAIN: 'onGain',
  SERVER_PREP_START: 'onPrepStart',
  SERVER_PREP_FIN: 'onPrepEnd',
  SERVER_CHESS_SOLD: 'onSold',
  SERVER_PRICE: 'onPrice',
  SERVER_REFRESH_SHOP: 'onRefresh',
  // 卫戍协议：规程 — the garrisons of the end of a battle (only that season's tables have them)
  SERVER_BATTLE_FIN: 'onBattleResult',
});

const KEY_RE = /^(garrison|band|bond|item|choice|relic|effect|global):[A-Za-z0-9_\-.:#]+$/;
export const MAX_DEPTH = 6;

export class MetaRegistry {
  constructor() {
    /** @type {Map<string, MetaHandlers>} */
    this._h = new Map();
    /** @type {ReadonlyArray<[string, MetaHandlers]> | null} globals(), until the next register / unregister */
    this._globals = null;
    /** @type {string[]} registration problems that do not throw (unknown hook names — usually a typo) */
    this.warnings = [];
  }

  /**
   * Register a handler object (or a bare function = { run }) under a key. Replaces an existing registration.
   * @param {string} key
   * @param {MetaHandlers | MetaHook} handler
   */
  register(key, handler) {
    if (typeof key !== 'string' || !KEY_RE.test(key)) throw new TypeError(`MetaRegistry.register: bad key ${String(key)}`);
    const h = typeof handler === 'function' ? { run: handler } : handler;
    if (!h || typeof h !== 'object') throw new TypeError(`MetaRegistry.register(${key}): handler must be an object or function`);
    for (const name of Object.keys(h)) {
      if (typeof h[name] === 'function' && !HOOKS.includes(name) && !HANDLER_EXTRAS.has(name) && this.warnings.length < 200) {
        this.warnings.push(`${key}: '${name}' is not a hook (${HOOKS.join(' ')})`);
      }
    }
    this._h.set(key, h);
    this._globals = null;
    return this;
  }

  /** @param {string} key */
  unregister(key) { this._globals = null; return this._h.delete(key); }
  /** @param {string} key */
  get(key) { return this._h.get(key) ?? null; }
  /** @param {string} key */
  has(key) { return this._h.has(key); }
  keys() { return [...this._h.keys()]; }

  // sugar
  /** @param {string} effectKey @param {MetaHandlers | MetaHook} h */
  garrison(effectKey, h) { return this.register(`garrison:${effectKey}`, h); }
  /** @param {string} bandId @param {MetaHandlers | MetaHook} h */
  band(bandId, h) { return this.register(`band:${bandId}`, h); }
  /** @param {string} bondId @param {MetaHandlers | MetaHook} h */
  bond(bondId, h) { return this.register(`bond:${bondId}`, h); }
  /** @param {string} key @param {MetaHandlers | MetaHook} h */
  item(key, h) { return this.register(`item:${itemKey(key)}`, h); }
  /** @param {string} effectId @param {MetaHandlers | MetaHook} h */
  choice(effectId, h) { return this.register(`choice:${effectId}`, h); }
  /** @param {string} relicId @param {MetaHandlers | MetaHook} h */
  relic(relicId, h) { return this.register(`relic:${relicId}`, h); }
  /** @param {string} id @param {MetaHandlers | MetaHook} h */
  effect(id, h) { return this.register(`effect:${id}`, h); }
  /** @param {string} name @param {MetaHandlers | MetaHook} h */
  global(name, h) { return this.register(`global:${name}`, h); }

  /**
   * The global:<name> handlers in registration order. The list is kept: every dispatch reads it (a price query per shop
   * slot is one), and only a handful of the registry's hundreds of keys are global.
   * @returns {ReadonlyArray<[string, MetaHandlers]>}
   */
  globals() {
    this._globals ??= Object.freeze([...this._h].filter(([k]) => k.startsWith('global:')));
    return this._globals;
  }
}

/** @type {MetaRegistry | null} */
let defaultRegistry = null;

/**
 * Build a registry: engine built-ins first, then every content module's registerMeta (content wins). `data`: the
 * season's data some handlers are built from (shared/seasons.js; absent: the default season's).
 * @param {{ builtins?: boolean, content?: boolean, log?: { error?: (...a: unknown[]) => void, warn?: (...a: unknown[]) => void },
 *   data?: Readonly<Record<string, unknown>> | null }} [opts]
 */
export function createRegistry({ builtins = true, content = true, log = console, data = null } = {}) {
  const reg = new MetaRegistry();
  if (builtins) {
    try { registerBuiltins(reg, data); } catch (e) { log.error?.('[meta] registerBuiltins failed', e); }
  }
  if (content) {
    try { registerAllMeta(reg, data ?? undefined); } catch (e) { log.error?.('[meta] registerAllMeta failed', e); }
  }
  if (reg.warnings.length) log.warn?.(`[meta] ${reg.warnings.length} handler method(s) are not hooks and will never run, e.g. ${reg.warnings.slice(0, 3).join('; ')}`);
  return reg;
}

/** Process-wide registry (server boot): built-ins + content. */
export function getDefaultRegistry() {
  if (!defaultRegistry) defaultRegistry = createRegistry();
  return defaultRegistry;
}

/** @type {WeakMap<object, MetaRegistry>} the registries of other seasons' data (shared/seasons.js), by data object */
const seasonRegistries = new WeakMap();

/**
 * The registry built from a season's data (another season's match: Match.js), once per data object.
 * @param {Readonly<Record<string, unknown>>} data
 */
export function registryFor(data) {
  let reg = seasonRegistries.get(data);
  if (!reg) {
    reg = createRegistry({ data });
    seasonRegistries.set(data, reg);
  }
  return reg;
}

// =====================================================================================================
// dispatcher

export class EffectDispatcher {
  /**
   * @param {import('./Match.js').Match} m
   * @param {MetaRegistry} registry
   */
  constructor(m, registry) {
    this.m = m;
    this.registry = registry;
    this.depth = 0;
    this.errors = 0;
    this._errKeys = new Set();
    /** `${key}.${hook}: message` → { count, stack } (diagnostics, tools/matchrun.mjs --errors) */
    this.errorsByKey = new Map();
    /** The pieces the running handler's layer gains show on (ctx.addLayers `over`): uid → prefab. @type {Map<number, string> | null} */
    this._gainFx = null;
  }

  /**
   * A layer gain of the running handler shows the season's gain effect (bonds.json `gainEffect`) over the piece `uid`:
   * one m.trait per piece when the handler is done, however many bonds rose (_withGainFx).
   * @param {number} uid @param {string | null | undefined} fx
   */
  noteGainFx(uid, fx) {
    if (fx && this._gainFx && !this._gainFx.has(uid)) this._gainFx.set(uid, fx);
  }

  /**
   * Run a handler and then send the gain effects its ctx.addLayers named (noteGainFx). A 特质 shows its own effect
   * instead (_traitFx), a preview none. The gains dispatch onLayers: the handlers that runs collect their own.
   * @param {PlayerState} ps @param {MetaSource} source @param {() => void} run
   */
  _withGainFx(ps, source, run) {
    const outer = this._gainFx;
    const gains = this._gainFx = source.kind !== 'garrison' && !this.preview && this._showsFx(ps) ? new Map() : null;
    try { run(); } finally { this._gainFx = outer; }
    if (gains) for (const [uid, fx] of gains) this.m.sendTo(ps.playerId, { t: 'm.trait', uid, fx });
  }

  /** @param {string} key @param {string} hook @param {unknown} e what the handler threw */
  _report(key, hook, e) {
    const err = /** @type {{ message?: unknown, stack?: unknown } | null | undefined} */ (e);
    if (this.preview) return;
    this.errors++;
    const msg = `${key}.${hook}: ${err && err.message ? err.message : e}`;
    const rec = this.errorsByKey.get(msg);
    if (rec) rec.count++;
    else if (this.errorsByKey.size < 500) this.errorsByKey.set(msg, { count: 1, stack: err && err.stack ? String(err.stack) : null });
    if (this._errKeys.has(msg)) return;
    this._errKeys.add(msg);
    if (this._errKeys.size > 500) this._errKeys.clear();
    this.m.log.error?.(`[match ${this.m.roomCode}] meta handler error ${msg}`, err && err.stack ? String(err.stack).split('\n').slice(0, 4).join(' | ') : '');
  }

  /**
   * @param {PlayerState} ps @param {string} key @param {MetaHandlers} handler @param {string} hook
   * @param {MetaSource} source @param {object} ev @param {number} [repeat]
   */
  _call(ps, key, handler, hook, source, ev, repeat = 1) {
    const fn = typeof handler[hook] === 'function' ? handler[hook] : source.kind === 'garrison' && typeof handler.run === 'function' ? handler.run : null;
    if (!fn) return;
    let ctx;
    if (this.preview) {
      try { ctx = makeCtx(this.m, ps, source, hook, ev, this.preview); }
      catch (e) { this._report(key, hook, e); return; }
    } else ctx = makeCtx(this.m, ps, source, hook, ev);
    const fx = source.kind === 'garrison' && !this.preview ? this._traitFx(ps, hook, source) : null;
    const before = fx ? traitState(this.m) : null;
    this._withGainFx(ps, source, () => {
      for (let i = 0; i < repeat; i++) {
        try { fn.call(handler, ctx, ev); } catch (e) { this._report(key, hook, e); }
      }
    });
    // fx: _traitFx answers only for a source piece with a uid
    if (fx && traitState(this.m) !== before) this.m.sendTo(ps.playerId, { t: 'm.trait', uid: /** @type {Piece} */ (source.piece).uid, fx });
  }

  /**
   * The 特质 effect over the piece whose 特质 runs (shared/traitFx.js; docs/rules/fx.md 「특질 발동 이펙트」): the
   * prefab of the owner's live m.trait { uid, fx }, or null when none is sent — 雪猎's chain link when bought (「获得时」) and
   * when 铃兰's 指令 runs it again (official screens). A price (onPrice: 「购买价格为N」, read for every shop slot) is no event;
   * an AI seat or an absent player gets no frame (the state is not compared for them); 投资人's repeats are one effect. Sent
   * only when the run changed something (traitState): a 特质 whose condition fails (a row short of three, no active bond)
   * shows nothing — a maintainer decision 2026-11-12, provisional [추정·화면: not seen on an official screen]. Never replayed on a
   * resync.
   */
  /** @param {PlayerState} ps @param {string} hook @param {MetaSource} source */
  _traitFx(ps, hook, source) {
    if (hook === 'onPrice' || !Number.isInteger(source.piece?.uid) || !this._showsFx(ps)) return null;
    return traitEventFx(source.garrison);
  }

  /** Whether the player is there to see an effect: a connected human seat. @param {PlayerState} ps */
  _showsFx(ps) {
    return typeof this.m.sendTo === 'function' && !!ps && !ps.isBot && !ps.left && !!ps.connected;
  }

  /** 获得时 multiplier from 投资人 (investShip): ×2 while active, ×3 at ≥ 100 layers (research 02 §3.17). */
  /** @param {PlayerState} ps */
  investRepeat(ps) {
    const b = ps.bonds && ps.bonds.investShip;
    if (!b || !b.active) return 1;
    const bond = this.m.gd.bond('investShip');
    const bb = bond && bond.bb ? bond.bb : {};
    // data: bb.count 2 ("每次触发2次"), layerMilestones [{ layer: 100 }] ("<达到100层>…每次触发3次")
    const base = Number.isInteger(bb.count) && bb.count > 1 ? bb.count : 2;
    const ms = bond && Array.isArray(bond.layerMilestones) ? bond.layerMilestones.find((x) => x && Number(x.layer) > 0) : null;
    const hi = ms ? Number(ms.layer) : Number.isFinite(bb.layer) && bb.layer > 0 ? bb.layer : 100;
    return b.layers >= hi ? base + 1 : base;
  }

  /**
   * Dispatch a hook for one player. `ev` is passed to every handler (mutable: onPrice writes ev.price, onSold
   * ev.gain, onBattleStart ev.input, …) and returned.
   * @template {object} E
   * @param {import('./PlayerState.js').PlayerState} ps @param {string} hook @param {E} [ev]
   * @param {{ quiet?: boolean, skipKey?: string | null }} [opts]
   * @returns {E}
   */
  dispatch(ps, hook, ev = /** @type {E} */ ({}), { quiet = false, skipKey = null } = {}) {
    if (/** @type {{ preview?: unknown }} */ (ev).preview && !this.preview) {
      // Fresh dispatcher per preview: its errors never enter the match diagnostics.
      // Clone the entire event, including nested effect data and spawn mods, before giving it to any handler.
      const isolated = new EffectDispatcher(this.m, this.registry);
      isolated.preview = { rng: this.m.rngMeta.clone(), data: new Map(), players: new Map([[ps.playerId, ps]]) };
      const result = isolated.dispatch(ps, hook, structuredClone(ev), { quiet: true, skipKey });
      Object.assign(ev, result);
      return ev;
    }
    if (!ps || this.depth >= MAX_DEPTH) {
      if (ps && !quiet) this.m.log.warn?.(`[match ${this.m.roomCode}] meta dispatch depth limit (${hook})`);
      return ev;
    }
    this.depth++;
    // An item granted while 休整期结束 is on the stack (this hook, or one nested in it — the onLayers of a prep-end gain,
    // where 维多利亚 pays its milestones) is stowed and not merged until the next prep start. [ASSUMED] every such
    // item, not only the 战栗维式重锤 (owner's decision 2026-10-04: "an item that arrives at 休整期结束").
    const deferItems = hook === 'onPrepEnd';
    if (deferItems) ps._deferItemMerge = (ps._deferItemMerge || 0) + 1;
    try {
      const reg = this.registry;
      // onRefresh: the board / hand chess as they stood when the refresh happened, taken before any handler runs — a
      // chess gained during this dispatch (贾维's gift on the 6th refresh, the elite its copy completes) was not there
      // when it happened: its 刷新时 特质 waits for the next manual refresh (拉普兰德's "本回合首次主动刷新", PR #196)
      const refreshed = hook === 'onRefresh' ? refreshPieces(ps) : null;
      // [ASSUMED] Refresh traits settle before gifts: a merge must not discard an existing copy's first-refresh layers.
      // onPrice also runs garrisons first: they define the price that other modifiers act on.
      if (hook === 'onPrice' || hook === 'onRefresh') this._garrisons(ps, hook, ev, refreshed);
      // 1. globals
      for (const [key, h] of reg.globals()) this._call(ps, key, h, hook, { kind: 'global', key }, ev);
      // 2. band
      if (ps.bandId) {
        // a 指令 taken from another strategy (PlayerState.bandCommand, match/bandSkill.js setBandCommand): the own
        // strategy runs without its own active 指令 (its passive part only; a passive strategy all of it), then the
        // taken 指令 — active or passive — as the other strategy's
        const cmd = ps.bandCommand;
        const key = cmd && hasActiveStage(this.m.gd.band(ps.bandId)) ? bandPassiveKey(ps.bandId) : `band:${ps.bandId}`;
        const h = reg.get(key);
        if (h) this._call(ps, key, h, hook, { kind: 'band', key, bandId: ps.bandId, band: this.m.gd.band(ps.bandId) }, ev);
        if (cmd) {
          const ck = bandCommandKey(cmd);
          const ch = reg.get(ck);
          if (ch) this._call(ps, ck, ch, hook, { kind: 'band', key: ck, bandId: cmd, band: this.m.gd.band(cmd) }, ev);
        }
      }
      // 3. bonds
      for (const bondId of this.m.gd.bondIds) {
        const key = `bond:${bondId}`;
        const h = reg.get(key);
        if (h) this._call(ps, key, h, hook, { kind: 'bond', key, bondId, bond: ps.bonds[bondId] ?? null }, ev);
      }
      // 4. garrisons (onPrice / onRefresh: already run as step 0)
      if (hook !== 'onPrice' && hook !== 'onRefresh') this._garrisons(ps, hook, ev);
      // 5. equipped items (not for the item-specific hooks): every [holder, item] pair of the owned chess, taken before
      // the first item runs; each runs only while still equipped on its still-owned holder — handlers move / destroy
      // pieces (header). Taking the pairs per holder as the walk reached it ran an item equipped meanwhile onto a later
      // holder, and twice an item moved from a holder already walked to a later one.
      if (hook !== 'onEquip' && hook !== 'onArt' && hook !== 'onDestroy') {
        const pairs = [];
        for (const holder of ownedChess(ps)) for (const it of holder.items || []) pairs.push([holder, it]);
        for (const [holder, it] of pairs) {
          const key = `item:${itemKey(it.id, this.m.gd.raw)}`;
          const h = reg.get(key);
          if (h && stillEquipped(ps, holder, it)) this._call(ps, key, h, hook, { kind: 'item', key, piece: it, holder, item: this.m.gd.item(it.id) }, ev);
        }
      }
      // 6. the relics of a 临界 match (none in any other)
      for (const held of ps.relics.slice()) {
        const key = `relic:${held.id}`;
        const h = reg.get(key);
        if (h) this._call(ps, key, h, hook, { kind: 'relic', key, held, relic: ascensionRelic(held.id) }, ev);
      }
      // 7. persistent effects
      for (const ref of ps.effects.slice()) {
        if (!ref || typeof ref.key !== 'string' || ref.key === skipKey) continue;
        const h = reg.get(ref.key);
        if (h) this._call(ps, ref.key, h, hook, { kind: 'effect', key: ref.key, ref }, ev);
      }
    } finally {
      if (deferItems) /** @type {number} */ (ps._deferItemMerge)--; // set above
      this.depth--;
    }
    return ev;
  }

  /**
   * `hook` for an ELIMINATED player (Match.startRound: onRoundStart): only its persistent effects whose handler sets
   * `afterElimination: true` run — 信标's gift still reaches the teammate when its sender is out (builtinMeta.js
   * builtin_gift, GitHub #86). Nothing else of an eliminated player is dispatched.
   */
  /** @template {object} E @param {PlayerState} ps @param {string} hook @param {E} [ev] */
  dispatchEliminated(ps, hook, ev = /** @type {E} */ ({})) {
    if (!ps || ps.alive || this.depth >= MAX_DEPTH) return ev;
    this.depth++;
    try {
      for (const ref of ps.effects.slice()) {
        if (!ref || typeof ref.key !== 'string') continue;
        const h = this.registry.get(ref.key);
        if (h && h.afterElimination === true) this._call(ps, ref.key, h, hook, { kind: 'effect', key: ref.key, ref }, ev);
      }
    } finally {
      this.depth--;
    }
    return ev;
  }

  /**
   * Hooks a garrison handler runs on: its eventType's hook, or what `handler.garrisonHooks(garrison)` returns.
   * @param {MetaHandlers} h @param {GarrisonRecord} g
   * @returns {unknown[]}
   */
  _garrisonHooks(h, g) {
    if (typeof h.garrisonHooks === 'function') {
      try {
        const list = h.garrisonHooks(g);
        if (Array.isArray(list) && list.length) return list;
      } catch (e) { this._report(`garrison:${g.effectKey}`, 'garrisonHooks', e); }
    }
    return [GARRISON_HOOK[/** @type {string} */ (g.eventType)]];
  }

  /**
   * Run the owned chess's garrisons of `hook`. `refreshed` (onRefresh): the board / hand chess taken when the dispatch
   * began (refreshPieces) — each runs if it is still on the board or in the hand (where it stands now); a chess gained
   * meanwhile does not run, nor one that left (sold, consumed by a merge, moved to the 临时整备区).
   * @param {PlayerState} ps @param {string} hook @param {object} ev @param {Piece[] | null} [refreshed]
   */
  _garrisons(ps, hook, ev, refreshed = null) {
    const gd = ps.gd || this.m.gd;
    const run = (/** @type {Piece} */ piece, /** @type {string} */ where) => {
      const rec = gd.chess(piece.id);
      if (!rec || !Array.isArray(rec.garrisonIds)) return;
      for (const gid of rec.garrisonIds) {
        const g = gd.garrison(gid);
        if (!g) continue;
        const key = `garrison:${g.effectKey}`;
        const h = this.registry.get(key);
        if (!h || !this._garrisonHooks(h, g).includes(hook)) continue;
        if (where === 'hand' && g.bbStr && g.bbStr.conditionkey === 'character_target_inboard') continue;
        if (!prepConditionKnown(g)) continue; // a condition the code does not read never holds (content/coverage.js)
        const repeat = hook === 'onGain' ? this.investRepeat(ps) : 1;
        this._call(ps, key, h, hook, { kind: 'garrison', key, piece, garrisonId: gid, garrison: g, bb: g.bb || {}, bbStr: g.bbStr || {}, where }, ev, repeat);
      }
    };
    const e = /** @type {{ piece?: Piece | null, slot?: ShopSlot | null }} */ (ev);
    if (hook === 'onGain' || hook === 'onSold') {
      if (ev && e.piece && e.piece.kind === 'chess') run(e.piece, hook === 'onGain' ? 'gained' : 'sold');
      return;
    }
    if (hook === 'onPrice') {
      if (ev && e.slot && e.slot.kind === 'chess') run(/** @type {Piece} */ ({ uid: 0, kind: 'chess', id: e.slot.id, items: /** @type {Piece[]} */ ([]) }), 'shop');
      return;
    }
    if (hook !== 'onPrepStart' && hook !== 'onRoundStart' && hook !== 'onPrepEnd' && hook !== 'onRefresh' && hook !== 'onBattleResult') return;
    if (refreshed) {
      for (const piece of refreshed) {
        const loc = ps.find(piece.uid);
        if (loc && loc.piece === piece && (loc.area === 'board' || loc.area === 'hand')) run(piece, loc.area);
      }
      return;
    }
    for (const { piece } of boardOrder(ps.board)) if (piece.kind === 'chess') run(piece, 'board');
    for (const p of ps.hand) if (p && p.kind === 'chess') run(p, 'hand');
  }

  /**
   * Run the garrisons of `piece` whose eventType is `eventType` as if that event happened now (ctx.triggerGarrisons).
   * `asPiece` runs them with another piece as `ctx.source.piece` (特质 "与其相同" copies). 投资人 still multiplies
   * SERVER_GAIN. SERVER_PRICE cannot be triggered. Returns the number of garrison handlers run.
   * @param {PlayerState} ps @param {Piece} piece @param {string} eventType
   * @param {{ asPiece?: Piece | null, triggeredBy?: string | null }} [opts]
   */
  triggerGarrisons(ps, piece, eventType, { asPiece = null, triggeredBy = null } = {}) {
    const gd = ps.gd || this.m.gd;
    const hook = eventType === 'SERVER_PRICE' ? null : GARRISON_HOOK[eventType];
    const rec = piece && piece.kind === 'chess' ? gd.chess(piece.id) : null;
    if (!hook || !rec || !Array.isArray(rec.garrisonIds) || this.depth >= MAX_DEPTH) return 0;
    const self = asPiece || piece;
    let n = 0;
    this.depth++;
    try {
      for (const gid of rec.garrisonIds) {
        const g = gd.garrison(gid);
        if (!g || g.eventType !== eventType) continue;
        const key = `garrison:${g.effectKey}`;
        const h = this.registry.get(key);
        if (!h) continue;
        const ev = hook === 'onGain' ? { piece: self, kind: 'chess', source: 'trigger' }
          : hook === 'onSold' ? { piece: self, gain: 0 }
          : hook === 'onRefresh' ? { slots: ps.shop.slots, free: true, price: 0, trigger: true }
          : { round: this.m.round, trigger: true };
        const repeat = hook === 'onGain' ? this.investRepeat(ps) : 1;
        const loc = ps.find(self.uid);
        const where = loc ? (loc.area === 'board' ? 'board' : loc.area) : 'trigger';
        // copiedFrom: the piece whose trait a copier (塞雷娅 / 白面鸮) runs as its own (garrisons/meta.js rowCondition, #473)
        this._call(ps, key, h, hook, { kind: 'garrison', key, piece: self, copiedFrom: asPiece ? piece : null,
          garrisonId: gid, garrison: g, bb: g.bb || {}, bbStr: g.bbStr || {}, where, trigger: true, triggeredBy }, ev, repeat);
        n++;
      }
    } finally {
      this.depth--;
    }
    return n;
  }

  /**
   * Item-specific hook (onEquip / onArt / onDestroy) for one item piece.
   * @param {PlayerState} ps @param {Piece | null | undefined} item @param {Piece | null | undefined} holder @param {string} hook
   * @template {object} E
   * @param {E} ev
   */
  dispatchItem(ps, item, holder, hook, ev) {
    if (!item || this.depth >= MAX_DEPTH) return ev;
    const key = `item:${itemKey(item.id, this.m.gd.raw)}`;
    const h = this.registry.get(key);
    if (!h) return ev;
    this.depth++;
    try {
      this._call(ps, key, h, hook, { kind: 'item', key, piece: item, holder, item: this.m.gd.item(item.id) }, ev);
    } finally {
      this.depth--;
    }
    return ev;
  }

  /**
   * Run one registry handler directly (choice cards). Returns true when a handler existed.
   * @param {PlayerState} ps @param {string} key @param {string} hook @param {MetaSource} source
   * @param {object} ev
   */
  runKey(ps, key, hook, source, ev) {
    const h = this.registry.get(key);
    if (!h) return false;
    const fn = typeof h[hook] === 'function' ? h[hook] : typeof h.run === 'function' ? h.run : null;
    if (!fn) return false;
    if (this.depth >= MAX_DEPTH) return true;
    this.depth++;
    try {
      const ctx = makeCtx(this.m, ps, { ...source, key }, hook, ev);
      this._withGainFx(ps, source, () => { try { fn.call(h, ctx, ev); } catch (e) { this._report(key, hook, e); } });
    } finally {
      this.depth--;
    }
    return true;
  }
}

/** @param {PlayerState} ps */
function ownedChess(ps) {
  /** @type {Piece[]} */
  const out = [];
  for (const { piece } of boardOrder(ps.board)) if (piece.kind === 'chess') out.push(piece);
  for (const p of ps.hand) if (p && p.kind === 'chess') out.push(p);
  for (const p of ps.temp) if (p && p.kind === 'chess') out.push(p);
  return out;
}

/** The board chess (reading order) then the hand chess — the pieces whose 刷新时 特质 a refresh runs (onRefresh). */
/** @param {PlayerState} ps */
function refreshPieces(ps) {
  /** @type {Piece[]} */
  const out = [];
  for (const { piece } of boardOrder(ps.board)) if (piece.kind === 'chess') out.push(piece);
  for (const p of ps.hand) if (p && p.kind === 'chess') out.push(p);
  return out;
}

/**
 * Dispatch step 5: is `it` still equipped on `holder`, and `holder` still an owned chess of `ps`?
 * @param {PlayerState} ps @param {Piece} holder @param {Piece} it
 */
function stillEquipped(ps, holder, it) {
  if (!Array.isArray(holder.items) || !holder.items.includes(it)) return false;
  const loc = ps.find(holder.uid);
  return !!loc && loc.piece === holder;
}

// =====================================================================================================
// handler context — the ONLY way content mutates player state (see docs/META.md)

const finiteInt = (/** @type {number} */ n) => (Number.isFinite(n) ? Math.trunc(n) : 0);

/**
 * What a pick-one offer made by an effect is called on the shop bar (m.private shop.rewardOffer.label; player report #6
 * after 0.1.0 — 凯瑟琳's three items came under the promotion reward's 晋升奖励 header): a strategy's effect name
 * (定向投放, 见者有份), an item's name (寻呼模块, 信标), the operator whose 特质 it is (松果), else null.
 * @param {GameData} gd
 * @param {MetaSource | null | undefined} source the dispatch source (kind band / item / garrison …)
 * @returns {string|null}
 */
export function offerLabel(gd, source) {
  if (!source || typeof source !== 'object') return null;
  if (source.kind === 'band') { const b = source.band || gd.band(source.bandId); return (b && (b.effectName || b.name)) || null; }
  if (source.kind === 'item') { const it = source.item || (source.piece ? gd.item(source.piece.id) : null); return (it && it.name) || null; }
  if (source.kind === 'garrison' && source.piece) { const c = gd.chess(source.piece.id); return (c && c.name) || null; }
  return null;
}

/**
 * What each hook's `ev` carries (docs/META.md §2.2 says when each runs and which fields a handler may write).
 * @typedef {{ round: number, shopFresh?: number[], trigger?: boolean }} RoundEv onRoundStart onPrepStart onPrepEnd
 * @typedef {{ round: number, income: number, pending: number }} IncomeEv
 * @typedef {{ piece: Piece, kind: string, source?: string }} GainEv
 * @typedef {{ piece: Piece, gain: number }} SoldEv
 * @typedef {{ piece: Piece, price: number }} SellPriceEv
 * @typedef {{ slots: (ShopSlot | null)[], free: boolean, price: number, source?: string, pinned?: number, trigger?: boolean }} RefreshEv
 * @typedef {{ acts: boolean }} NextRefreshEv
 * @typedef {{ slot: ShopSlot, kind: string, id: string, price: number }} PriceEv
 * @typedef {{ piece: Piece, slot: ShopSlot, price: number, kind: string }} BuyEv
 * @typedef {{ kind: string, piece: Piece, baseId?: string, itemId?: string, consumed: number[], area?: string | null, fusion?: boolean }} MergeEv
 * @typedef {{ level: number, price: number }} LevelUpEv
 * @typedef {{ amount: number, reason: string, total: number }} SpendEv
 * @typedef {{ input: PlayerBattleInput, kind: string, round: number, spawns?: Array<SpawnSpec | null>, routes?: (WaveRoute | null)[] | null, side?: string | null,
 *   preview?: boolean }} BattleStartEv
 * @typedef {{ result: PlayerResult & { bandChestsGone?: string[] }, lpLoss: number, perfect: boolean, saved?: boolean, unite?: BattleResult | null, boss?: boolean }} BattleResultEv
 *   `saved`: the own battle leaked, and the 联防 let none of it through
 * @typedef {{ card: ChoiceCard & { id: string }, family: unknown, picker: string, forTeammate: boolean }} ChoicePickEv
 * @typedef {{ item: Piece, target: Piece, golden: boolean, consumed: boolean, keep?: boolean, error?: string | null, detail?: unknown }} EquipEv
 * @typedef {{ item: Piece, row: number, col: number, dir: string, targets: Piece[], error: string | null, detail?: unknown, used: boolean }} ArtEv
 * @typedef {{ item: Piece, holder: Piece | null, reason: string }} DestroyEv
 * @typedef {{ bondId: string, from: number, to: number, reason: string }} LayersEv
 * @typedef {{ activated: string[], deactivated: string[] }} ActiveBondsEv
 * @typedef {{ source: string, count: number }} RewardOfferEv
 * @typedef {{ lp: number }} LpEv onLpOut onLpLost
 * @typedef {{ onRoundStart: RoundEv, onIncome: IncomeEv, onPrepStart: RoundEv, onPrepEnd: RoundEv, onGain: GainEv, onSold: SoldEv,
 *   onSellPrice: SellPriceEv, onRefresh: RefreshEv, onNextRefresh: NextRefreshEv, onPrice: PriceEv, onBuy: BuyEv, onSpend: SpendEv,
 *   onMerge: MergeEv, onLevelUp: LevelUpEv, onBattleStart: BattleStartEv, onBattleResult: BattleResultEv, onChoicePick: ChoicePickEv,
 *   onEquip: EquipEv, onArt: ArtEv, onDestroy: DestroyEv, onLayers: LayersEv, onActiveBonds: ActiveBondsEv, onBandSkill: BandSkillEv,
 *   onBandSkillUsed: BandSkillEv, onRewardOffer: RewardOfferEv, onLpOut: LpEv, onRelicTake: object, onLpLost: LpEv }} HookEvents
 * A 特质's `run`, called on whichever hook its eventType names (and by ctx.triggerGarrisons): the fields such a handler reads.
 * @typedef {{ trigger?: boolean, result?: PlayerResult, piece?: Piece }} RunEv
 */
/**
 * A meta handler's context (makeCtx), one hook's function of (ctx, ev), and a handler set: hook name → its function.
 * `MetaHook` is the shape of a function whose hook is not known (a composed or looked-up one).
 * `garrisonHooks(garrison)` widens a 特质 handler's hooks (EffectDispatcher._garrisonHooks).
 * @typedef {ReturnType<typeof makeCtx>} MetaCtx
 */
/**
 * A hook function of the event `E`. Method-typed, so a set of one event type passes where the hook is not known.
 * @template E
 * @typedef {{ fn(ctx: MetaCtx, ev: E): unknown }['fn']} HookFn
 */
/**
 * @typedef {HookFn<object>} MetaHook
 * @typedef {{ [H in keyof HookEvents]?: HookFn<HookEvents[H]> }} HookTable
 * @typedef {HookTable & { run?: HookFn<RunEv>, afterElimination?: boolean, garrisonHooks?: (garrison: GarrisonRecord) => unknown,
 *   [hook: string]: MetaHook | boolean | ((garrison: GarrisonRecord) => unknown) | undefined }} MetaHandlers
 */
/**
 * The records a source carries, read field by field.
 * @typedef {{ garrisonId?: string, effectKey?: string, eventType?: string, desc?: string, bb?: Record<string, number>,
 *   bbStr?: Record<string, string>, eventEffect?: string | null, eventTypeIcon?: string | null, [key: string]: unknown }} GarrisonRecord
 * @typedef {{ name?: string, [key: string]: unknown }} ItemRecord
 * @typedef {{ uid: number, kind: string, id: string, tier?: number | null, golden?: boolean, items?: { uid: number, id: string }[],
 *   area: string, holderUid: number | null, idx?: number, [key: string]: unknown }} PieceInfo ctx.piece(uid)
 * @typedef {{ count?: number, active?: boolean, tier?: number, layers?: number, [key: string]: unknown }} BondState
 */
/**
 * Where a handler's run comes from (ctx.source): its `kind` and registry `key`, and what that kind carries — a band's
 * `bandId` / `band`, a bond's `bondId` / `bond` (the player's bond state), a 特质's `piece`, `garrison`, `bb`, `bbStr`,
 * `where` (and `copiedFrom` / `triggeredBy` when ctx.triggerGarrisons ran it), an item's `piece`, `holder`, `item`, a
 * persistent effect's `ref`, a choice card's `card`, a 临界 relic's `held` (the player's record of it) and `relic` (the table's).
 * @typedef {{ kind: string, key?: string, bandId?: string | null, band?: BandRec | null, bondId?: string,
 *   bond?: BondState | null, piece?: Piece, holder?: Piece | null, item?: ItemRecord | null,
 *   garrisonId?: string, garrison?: GarrisonRecord, bb?: Record<string, number>, bbStr?: Record<string, string>,
 *   where?: string, trigger?: boolean, copiedFrom?: Piece | null, triggeredBy?: string | null,
 *   ref?: EffectRef, card?: ChoiceCard, held?: import('../sim/content/relics.js').HeldRelic,
 *   relic?: import('../../shared/ascensionRelics.js').AscensionRelic | null }} MetaSource
 */

/**
 * @param {Match} m
 * @param {PlayerState} ps
 * @param {MetaSource} source
 * @param {string} hook
 * @param {object | null} [ev] the event being dispatched (onPrice: ctx.modifyPrice / ctx.setPrice edit ev.price)
 * @param {PreviewState | null} [preview] the isolated dispatcher's preview state (EffectDispatcher.dispatch with ev.preview)
 */
export function makeCtx(m, ps, source, hook, ev = null, preview = null) {
  // the player's view of the data: its slotted 自选 slots are its operators (0.2.0, player/diy.js) — chessRecord,
  // pieceBonds, a strategy's / 特质's bond and tier reads see the operator; the match's GameData for everyone else
  const gd = ps.gd || m.gd;
  const priced = /** @type {{ price?: unknown } | null} */ (ev);
  const rng = preview?.rng ?? m.rngMeta;
  // The roll helpers only read pools/data; shadow their RNG receiver without replacing the live match stream.
  const rolls = preview ? Object.assign(Object.create(m), { rngMeta: rng }) : m;
  const view = (/** @type {Piece | null | undefined} */ p) => (p ? ps.pieceView(p) : null);
  // Two groups: a preview runs the reads on copies and answers every write with nothing (previewContext), so a new
  // function goes in `reads` only when it changes no match, player or event state and draws from `rng` / `rolls` alone.
  const reads = {
    hook,
    source,
    playerId: ps.playerId,
    seat: ps.seat,
    name: ps.name,
    get round() { return m.round; },
    get phase() { return m.phase; },
    modeId: m.modeId,
    difficulty: m.difficulty,
    isSolo: m.isSolo,
    isCoop: !m.isSolo,
    data: gd.raw,
    gd,
    rng,
    /**
     * A fresh stream from the match seed and `salt`: the same draws for every player, dispatch and preview, and no
     * match stream consumed — for a roll that every player of a round shares (鸭爵's swap count: content/bands/meta.js).
     */
    sharedRng: (/** @type {unknown} */ salt) => createRng(deriveSeed(m.seed, `meta:${String(salt)}`)),

    // ---- reads
    funds: () => ps.funds,
    lp: () => ps.lp,
    alive: () => ps.alive,
    bandId: () => ps.bandId,
    /** The strategy whose 指令 the player took (更换指令: PlayerState.bandCommand), else null. */
    commandBandId: () => ps.bandCommand ?? null,
    shopLevel: () => ps.shop.level,
    bond: (/** @type {string} */ id) => (ps.bonds[id] ? { ...ps.bonds[id] } : null),
    bonds: () => Object.fromEntries(Object.entries(ps.bonds).map(([k, v]) => [k, { ...v }])),
    bondActive: (/** @type {string} */ id) => !!(ps.bonds[id] && ps.bonds[id].active),
    bondCount: (/** @type {string} */ id) => (ps.bonds[id] ? ps.bonds[id].count : 0),
    layers: (/** @type {string} */ id) => ps.layers[id] || 0,
    board: () => boardOrder(ps.board).map(({ r, c, piece }) => ps.pieceView(piece, [r, c])),
    hand: () => ps.hand.map(view),
    temp: () => ps.temp.map(view),
    /** View of an owned piece + `area` ('board'|'hand'|'temp'|'equipped'), `holderUid`, and `row`/`col` on the board. */
    piece: (/** @type {number} */ uid) => {
      const l = ps.find(uid);
      if (!l) return null;
      const v = /** @type {PieceInfo} */ ({ ...(l.area === 'board' ? ps.pieceView(l.piece, parseKey(l.key)) : view(l.piece)), area: l.area, holderUid: l.holder ? l.holder.uid : null });
      if (l.area === 'hand' || l.area === 'temp') v.idx = l.idx;
      return v;
    },
    /**
     * Board piece standing on (row, col) (row/col included, and its `dir`), or null. "身前一格" of a piece is one step
     * along its facing: sim/dir.js frontOf(row, col, piece.dir) (content/support/meta.js frontPiece / behindPiece).
     */
    pieceAt: (/** @type {number} */ row, /** @type {number} */ col) => { const p = Number.isInteger(row) && Number.isInteger(col) ? ps.board.get(tileKey(row, col)) : null; return p ? ps.pieceView(p, [row, col]) : null; },
    chessRecord: (/** @type {string} */ id) => gd.chess(id),
    /** Bonds a chess piece counts for: its own + those granted by 变形同构体 pairings. */
    pieceBonds: (/** @type {number} */ uid) => { const l = ps.find(uid); return l && l.piece.kind === 'chess' ? bondsOfPiece(gd, l.piece) : []; },
    /** 特质 of a chess piece: [{ garrisonId, effectKey, eventType, bb, bbStr, desc }]. */
    garrisonsOf: (/** @type {number} */ uid) => {
      const l = ps.find(uid);
      const rec = l && l.piece.kind === 'chess' ? gd.chess(l.piece.id) : null;
      if (!rec || !Array.isArray(rec.garrisonIds)) return [];
      return /** @type {GarrisonRecord[]} */ (rec.garrisonIds.map((/** @type {string} */ gid) => gd.garrison(gid)).filter(Boolean))
        .map((g) => ({ garrisonId: g.garrisonId, effectKey: g.effectKey, eventType: g.eventType, bb: g.bb || {}, bbStr: g.bbStr || {}, desc: g.desc || '' }));
    },
    stats: () => ({ ...ps.stats }),
    roundStats: () => ({ ...ps.round }),
    shopSlots: () => ps.shop.slots.map((s) => (s ? { kind: s.kind, id: s.id, basePrice: s.basePrice, sold: !!s.sold, frozen: !!s.frozen } : null)),
    counter: (/** @type {string} */ k) => (Number.isFinite(ps.counters[k]) ? ps.counters[k] : 0),
    /** Per-piece counter of the current round (0 in a new round / for a new piece, an elite merged this round included —
     *  PlayerState.pieceRoundCount). */
    pieceCounter: (/** @type {number} */ uid, /** @type {string} */ k) => { const l = ps.find(uid); return l ? ps.pieceRoundCount(l.piece, k) : 0; },
    /** The sell price of an owned chess piece (PlayerState.sellPriceOf). */
    sellPrice: (/** @type {number} */ uid) => { const l = ps.find(uid); return l && l.piece.kind === 'chess' ? ps.sellPriceOf(l.piece) : 0; },
    /** 临时层数 of `bondId` the battle that just ended left (规程; onBattleResult only — 0 otherwise). */
    tempLayers: (/** @type {string} */ bondId) => Math.max(0, Math.floor(Number(ps.tempLayers && ps.tempLayers[bondId]) || 0)),
    /** The kind ('chess' | 'item') of every shop position, empty ones included (the order of shopSlots()). */
    shopKinds: () => ps._shopKinds().slice(),
    /** One 目标生命值 pool for the alliance now (Final Assault, a custom 「共享」 match): a player's LP is only a share. */
    lpShared: () => m.teamLp != null,
    effect: (/** @type {string} */ id) => ps.effects.find((e) => e.id === id) ?? null,
    /**
     * Random chess id from the shared pool (copy-weighted) — and the player's own 自选 stock (player/diy.js
     * diyStockEntries, 0.2.0: 「自选干员放入后模拟中的补给池随机范围也将被相应扩大」). opts: { maxTier, tier, bond, filter(id),
     * ignoreCounts } (ignoreCounts: uniform over the eligible identities, copies left or not — 拟态物质); bonds are read
     * through the player's data view (a slotted slot: its operator's).
     */
    rollChess: (/** @type {{ maxTier?: number, tier?: number, bond?: string, filter?: (id: string) => unknown, ignoreCounts?: boolean }} */ opts = {}) => {
      const f = (/** @type {string} */ id) => {
        if (opts.bond) { const c = gd.chess(id); if (!c || !Array.isArray(c.bonds) || !c.bonds.includes(opts.bond)) return false; }
        return typeof opts.filter === 'function' ? !!opts.filter(id) : true;
      };
      const extra = typeof ps.diyStockEntries === 'function' ? ps.diyStockEntries() : null;
      return m.pool.roll(rng, { maxTier: Number.isInteger(opts.maxTier) ? opts.maxTier : 6, tier: Number.isInteger(opts.tier) ? opts.tier : null, filter: f, extra, ignoreCounts: opts.ignoreCounts === true });
    },
    rollItem: (/** @type {Parameters<Match['rollItemId']>[0]} */ opts = {}) => rolls.rollItemId(opts),
    /**
     * Roll a choices.json pool: equip pools → { kind: 'item', id }; chess pools (items / weighted / shopEligible with
     * tier, minTier, bond, golden) → { kind: 'chess', id, golden } (a pool chess needs a free copy). null when empty.
     */
    rollPool: (/** @type {string} */ poolId, /** @type {Parameters<Match['rollPool']>[1]} */ opts = {}) => rolls.rollPool(poolId, {
      shopLevel: ps.shop.level,
      // a shared-pool draw also takes the player's 自选 stock, its bonds read through the player's view (rollChess)
      extra: typeof ps.diyStockEntries === 'function' ? ps.diyStockEntries() : null, chessOf: (/** @type {string} */ id) => gd.chess(id),
      ...opts,
    }),
    /** @returns {MetaCtx[]} */
    teammates: () => m.alivePlayers().filter((p) => p !== ps).map((p) => makeCtx(m, p, source, hook, null)),
    /** @param {string} playerId @returns {MetaCtx | null} */
    player: (playerId) => { const p = m.players.get(playerId); return p && p.alive ? makeCtx(m, p, source, hook, null) : null; },
  };
  const writes = {
    // ---- the match log
    log: (/** @type {string} */ msg) => m.log.info?.(`[meta ${m.roomCode}] ${ps.playerId}: ${msg}`),

    // ---- counters (player scope, persistent)
    setCounter: (/** @type {string} */ k, /** @type {number} */ v) => { if (typeof k === 'string' && Number.isFinite(v)) ps.counters[k] = v; return ps.counters[k] ?? 0; },
    incCounter: (/** @type {string} */ k, n = 1) => { if (typeof k !== 'string' || !Number.isFinite(n)) return 0; ps.counters[k] = (Number.isFinite(ps.counters[k]) ? ps.counters[k] : 0) + n; return ps.counters[k]; },
    incPieceCounter: (/** @type {number} */ uid, /** @type {string} */ k, n = 1) => { const l = ps.find(uid); return l ? ps.bumpPieceRoundCount(l.piece, k, n) : 0; },

    // ---- economy
    addFunds: (/** @type {number} */ n, reason = '') => ps.addFunds(finiteInt(n), { reason }),
    addPendingFunds: (/** @type {number} */ n) => { const v = finiteInt(n); if (v > 0) { ps.pendingFunds += v; ps.dirty(); } return v > 0 ? v : 0; },
    spendFunds: (/** @type {number} */ n) => { const v = finiteInt(n); if (!ps.spend(v)) return false; ps._afterSpend(v, 'effect'); return true; },
    /** The sell price a 特质 gives an owned chess piece (规程's 海沫). */
    setSellPrice: (/** @type {number} */ uid, /** @type {number} */ v) => { const l = ps.find(uid); if (!l || l.piece.kind !== 'chess' || !Number.isFinite(v)) return 0; l.piece.sellPrice = Math.max(0, Math.trunc(v)); ps.dirty(); return l.piece.sellPrice; },
    grantFreeRefresh: (n = 1) => { const v = finiteInt(n); if (v > 0) { ps.shop.freeRefreshes += v; ps.dirty(); } return ps.shop.freeRefreshes; },
    /** Lower the current 调度中心 level-up price by `n` (not below 0; 规程's 娜仁图亚); returns the new price. */
    discountLevelUp: (/** @type {number} */ n) => { const v = finiteInt(n); if (v > 0) { ps.shop.upgradePrice = Math.max(0, ps.shop.upgradePrice - v); ps.dirty(); } return ps.shop.upgradePrice; },
    /** Queue one more promotion reward (晋升奖励, the merge's own offer; 规程's 复奏). */
    promotionReward: () => !!ps.pushRewardOffer('merge'),

    // ---- prices (onPrice only; the same as writing ev.price)
    modifyPrice: (/** @type {number} */ delta) => { if (hook === 'onPrice' && priced && Number.isFinite(delta)) priced.price = Math.max(0, (Number(priced.price) || 0) + delta); return priced ? priced.price : null; },
    setPrice: (/** @type {number} */ v) => { if (hook === 'onPrice' && priced && Number.isFinite(v)) priced.price = Math.max(0, v); return priced ? priced.price : null; },

    // ---- layers
    /**
     * `over`: the uid of the player's piece the gain comes from, where the season's gain effect shows (a 特质's own piece
     * shows its 特质's effect: _traitFx). null: a gain of no one piece — a round's settlement, a strategy or a card for every
     * active bond. [ASSUMED·CN·server: when the server names a tile for such a gain is not in the client] every gain of a piece
     * shows it — provisional, maintainer decision 2026-12-30 (docs/rules/fx.md 「특질 발동 이펙트」).
     */
    addLayers: (/** @type {string} */ bondId, /** @type {number} */ n, /** @type {{ requireActive?: boolean, reason?: string, over?: number | null }} */ opts = {}) => {
      const add = ps.addLayers(bondId, n, { requireActive: !!opts.requireActive, reason: opts.reason || source.key || '' });
      if (add > 0 && opts.over != null) m.dispatcher?.noteGainFx(opts.over, gd.bond(bondId)?.gainEffect);
      return add;
    },
    /** Turn up to `n` of those 临时层数 into fixed layers (SERVER_CONVERT_TEMP_BOND*); returns the layers converted. */
    convertTempLayers: (/** @type {string} */ bondId, /** @type {number} */ n) => {
      const left = Math.max(0, Math.floor(Number(ps.tempLayers && ps.tempLayers[bondId]) || 0));
      const k = Math.min(left, finiteInt(n));
      if (!(k > 0)) return 0;
      /** @type {Record<string, number>} */ (ps.tempLayers)[bondId] = left - k; // left > 0: the battle's gains are set
      return ps.addLayers(bondId, k, { requireActive: false, reason: source.key || 'garrison' });
    },

    // ---- pieces
    grantChess: (/** @type {string} */ chessId, /** @type {{ golden?: boolean, requirePool?: boolean, source?: string, toTemp?: boolean, fromPool?: boolean }} */ opts = {}) => {
      if (!ps.alive) return null;
      let id = chessId;
      if (opts.golden) id = gd.goldenIdOf(chessId) || chessId;
      if (!gd.chess(id)) return null;
      const base = gd.baseIdOf(id);
      // "some effects fail when the cap is hit" (research 06 §7): by default a chess of the pool needs a free copy (a
      // 自选 piece: one of the player's own stock — player/diy.js poolOf)
      const pool = typeof ps.poolOf === 'function' ? ps.poolOf(base) : m.pool;
      if (opts.requirePool !== false && pool.has(base) && pool.left(base) < 1) return null;
      const p = ps.acquireChess(id, { source: opts.source || source.key || 'effect', toTemp: !!opts.toTemp, fromPool: opts.fromPool !== false });
      // no toast: the official client toasts only a refused action of the player's own, never a gain (docs/rules/ui.md 「시뮬레이션 알림 끄기」)
      return p ? view(p) : null;
    },
    grantItem: (/** @type {string} */ itemId, /** @type {{ source?: string, toTemp?: boolean, noPool?: boolean }} */ opts = {}) => {
      if (!ps.alive || !gd.item(itemId)) return null;
      const p = ps.acquireItem(itemId, {
        source: opts.source || source.key || 'effect',
        toTemp: !!opts.toTemp,
        // noPool: true — the white-give sources of the four operators' trait-fixed equipment (SERVER_GAIN_EQUIP, and
        // a strategy granting the same fixed item) take no shared item pool copy and skip the stock gate
        noPool: !!opts.noPool,
        deferMerge: /** @type {number} */ (ps._deferItemMerge) > 0, // unset outside 休整期结束: undefined > 0 is false
      });
      return p ? view(p) : null;
    },
    /**
     * Run another owned chess's 特质 of `eventType` now (SERVER_GAIN / SERVER_PREP_START / SERVER_PREP_FIN /
     * SERVER_CHESS_SOLD / SERVER_REFRESH_SHOP). opts.asUid: run them as if they belonged to that piece. Returns the
     * number of handlers run (nesting is depth-capped).
     */
    triggerGarrisons: (/** @type {number} */ uid, /** @type {string} */ eventType, /** @type {{ asUid?: number | null }} */ opts = {}) => {
      const l = ps.find(uid);
      if (!l || l.piece.kind !== 'chess' || typeof eventType !== 'string') return 0;
      const as = opts.asUid != null ? ps.find(opts.asUid) : null;
      if (opts.asUid != null && (!as || as.piece.kind !== 'chess')) return 0;
      return m.dispatcher.triggerGarrisons(ps, l.piece, eventType, { asPiece: as ? as.piece : null, triggeredBy: source.key || null });
    },
    promote: (/** @type {number} */ uid) => { const l = ps.find(uid); return l ? ps.promote(l.piece) : false; },
    /** Sell an owned chess piece as the sell intent does (price, onSold, funds; PREP only); true when sold. */
    sell: (/** @type {number} */ uid) => { const r = ps.sell(uid); return !!(r && r.ok); },
    /** 突变细胞's transformation: destroy a chess piece wherever it stands (its equipment returns to the hand first), then
     *  gain `chessId` like any gained operator — hand, overflow temp, a completed merge as usual
     *  (PlayerState.transformChess). Returns the gained piece's view (the elite after a merge) or null. */
    transform: (/** @type {number} */ uid, /** @type {string} */ chessId) => { const l = ps.find(uid); if (!l || l.piece.kind !== 'chess') return null; const p = ps.transformChess(l.piece, chessId); return p ? view(p) : null; },
    /** Normal item piece → its golden version in place; `free`: without a second copy of the shared stock (PlayerState.upgradeItem). */
    upgradeItem: (/** @type {number} */ uid, /** @type {{ free?: boolean }} */ opts = {}) => { const l = ps.find(uid); return l && l.piece.kind === 'item' ? ps.upgradeItem(l.piece, opts) : false; },
    /**
     * Take an owned equipped item off its holder and stow the same piece (hand, or 规程's 装备区, overflow into the hidden
     * queue) — an effect's forced return, no unequip intent; false (and left on) when it is not equipped or cannot be
     * stowed.
     */
    unequipDirect: (/** @type {number} */ uid) => {
      const l = ps.find(uid);
      if (!l || l.piece.kind !== 'item' || l.area !== 'equipped') return false;
      ps._detach(l);
      if (!ps.stow(l.piece, { allowTemp: true })) { ps._attach(l.holder, l.piece); return false; }
      ps.checkItemMerges();
      ps.recompute();
      return true;
    },
    /** Attach an owned hand/temp item to an owned chess without equip effects (copies, restores). */
    equipDirect: (/** @type {number} */ itemUid, /** @type {number} */ chessUid) => {
      const il = ps.find(itemUid);
      const cl = ps.find(chessUid);
      if (!il || il.piece.kind !== 'item' || il.area === 'equipped' || !cl || cl.piece.kind !== 'chess' || cl.area === 'equipped') return false;
      ps._detach(il);
      ps._attach(cl.piece, il.piece);
      ps.checkItemMerges();
      ps.recompute();
      return true;
    },
    destroyPiece: (/** @type {number} */ uid) => {
      const l = ps.find(uid);
      if (!l) return false;
      ps._detach(l);
      if (l.piece.kind === 'chess') {
        ps.removeTokensOf(l.piece.uid);
        for (const it of l.piece.items || []) ps.stow(it, { allowTemp: true });
        l.piece.items = [];
        ps.returnCopies(l.piece);
        ps.checkItemMerges(); // the returned equipment auto-merges like any gain
      }
      ps.recompute();
      return true;
    },
    /** Queue a free pick-one offer of chess (shop.rewardOffer; `label` defaults to offerLabel(source), the bar's header). */
    offerChess: (/** @type {string[] | null} */ ids,
 /** @type {{ source?: string, tier?: number | null, label?: string | null }} */ opts = {}) => !!ps.pushRewardOffer(opts.source || source.key || 'effect', { ids, tier: opts.tier ?? null, label: opts.label ?? offerLabel(gd, source) }),
    /** Queue a free pick-one offer of items (shop.rewardOffer with slots of kind 'item'). */
    offerItems: (/** @type {string[]} */ ids, /** @type {{ source?: string, tier?: number | null, label?: string | null }} */ opts = {}) => !!ps.pushItemOffer(ids, { source: opts.source || source.key || 'effect', tier: opts.tier ?? null, label: opts.label ?? offerLabel(gd, source) }),
    setShopSlot: (/** @type {number} */ i, /** @type {{ kind?: string, id: string, price?: number, frozen?: boolean } | null | undefined} */ slot) => {
      if (!Number.isInteger(i) || i < 0 || i >= ps.shop.slots.length) return false;
      if (slot == null) { ps.shop.kinds = ps._shopKinds().slice(); ps.shop.slots[i] = null; ps.dirty(); return true; }
      const kind = slot.kind === 'item' ? 'item' : 'chess';
      if (kind === 'chess' ? !gd.chess(slot.id) : !gd.item(slot.id)) return false;
      const basePrice = Number.isFinite(slot.price) ? Math.max(0, Math.trunc(/** @type {number} */ (slot.price))) : kind === 'chess' ? gd.chessPrice(slot.id) : gd.itemPrice(slot.id);
      const prev = ps.shop.slots[i]; // local patch: a replaced slot keeps its freeze (frozen shop + 佩佩 / 杜遥夜 special refresh)
      ps.shop.kinds = ps._shopKinds().slice();
      ps.shop.kinds[i] = kind;
      ps.shop.slots[i] = { kind, id: slot.id, basePrice, frozen: slot.frozen !== undefined ? !!slot.frozen : !!(prev && !prev.sold ? prev.frozen : ps.shop.frozen), sold: false };
      ps.dirty();
      return true;
    },
    /** The shop refreshed by an effect at no price (PlayerState.effectRefresh: `adjust()` runs before onRefresh). */
    refreshShop: (/** @type {(() => number | void) | null} */ adjust = null) => { ps.effectRefresh(adjust, source.key || 'effect'); return ps.shop.slots.length; },
    /** A new item card of the shop's own draw (shop RNG and level), none of `exclude` — for setShopSlot. */
    rollShopItem: (/** @type {string[]} */ exclude = []) => { const s = ps.rollShopItem(Array.isArray(exclude) ? exclude : []); return s ? s.id : null; },
    /** Change the player's 目标生命值 by `n` (never below 1 while alive); returns the change made. */
    addLp: (/** @type {number} */ n) => {
      const v = finiteInt(n);
      if (!ps.alive || !v || m.teamLp != null) return 0;
      const before = ps.lp;
      ps.lp = Math.max(1, ps.lp + v);
      if (ps.lp !== before) { ps.dirty(); m.markPublic?.(); }
      if (ps.lp < before) m.relicsLpLost?.(ps, before - ps.lp);
      return ps.lp - before;
    },
    addDeployCap: (/** @type {number} */ n) => { const v = finiteInt(n); ps.deployCapBonus += v; ps.dirty(); return ps.deployCap; },
    setDeployCapAtLeast: (/** @type {number} */ n) => { const v = finiteInt(n); if (v > ps.deployCapMin) { ps.deployCapMin = Math.min(v, 12); ps.dirty(); } return ps.deployCap; },
    setBondCountBonus: (/** @type {string} */ bondId, /** @type {number} */ n) => { if (gd.bond(bondId) && Number.isInteger(n)) { ps.bondCountBonus[bondId] = n; ps.recompute(); } },
    /** 临界's relics: `n` more members of the bond while it has a real one on the board (bondsMeta.js `relicMembers`). */
    addRelicMembers: (/** @type {string} */ bondId, /** @type {number} */ n) => { if (gd.bond(bondId) && Number.isInteger(n) && n > 0) { ps.relicMembers[bondId] = (ps.relicMembers[bondId] ?? 0) + n; ps.recompute(); } },
    setDeviceActive: (/** @type {string} */ alias, /** @type {unknown} */ on) => { if (typeof alias === 'string') { ps.deviceOverrides[alias] = !!on; ps.invalidateDeployMap(); ps.dirty(); } },
    setTileOverride: (/** @type {number} */ r, /** @type {number} */ c, /** @type {string} */ cls) => { if (Number.isInteger(r) && Number.isInteger(c) && ['melee', 'ranged', 'none'].includes(cls)) { ps.tileOverrides[`${r},${c}`] = cls; ps.invalidateDeployMap(); ps.dirty(); } },

    // ---- effects (EffectRef: { id, key?, name, desc, iconKind, iconId, counter?, battle?, params?, data?, hidden? })
    addEffect: (/** @type {import('./PlayerState.js').EffectRef | null | undefined} */ ref) => {
      if (!ref || typeof ref.id !== 'string') return null;
      const existing = ps.effects.find((e) => e.id === ref.id);
      if (existing) { Object.assign(existing, ref); ps.dirty(); return existing; }
      const e = { iconKind: 'choice', battle: true, ...ref };
      ps.effects.push(e);
      ps.dirty();
      return e;
    },
    removeEffect: (/** @type {string} */ id) => { const i = ps.effects.findIndex((e) => e.id === id); if (i < 0) return false; ps.effects.splice(i, 1); ps.dirty(); return true; },
    setEffectCounter: (/** @type {string} */ id, /** @type {unknown} */ v) => { const e = ps.effects.find((x) => x.id === id); if (!e) return false; e.counter = v; ps.dirty(); return true; },

    // ---- bounties / choices
    addBounty: (/** @type {Parameters<Match['addBounty']>[1]} */ card) => m.addBounty(ps, card),
    offerBountyChoice: (/** @type {Parameters<Match['offerBountyChoice']>[1]} */ cards, /** @type {string} */ sourceItemId) => m.offerBountyChoice(ps, cards, sourceItemId),
    // 规程's 更换指令 (choiceType SKILL_CHANGE): { choiceEvent, desc, sourceItemId? | sourceBandId? } — match/bandSkill.js
    offerBandSkillChoice: (/** @type {Parameters<Match['offerBandSkillChoice']>[1]} */ opts) => m.offerBandSkillChoice(ps, opts),

    // ---- messaging
    // a string or a shared/i18n.js msg(msgid, params)
    toast: (/** @type {string | { msgid: string, params?: object }} */ text, kind = 'info') => m.toast(ps, kind, text && typeof text === 'object' ? text : String(text)),
    ticker: (/** @type {string | { msgid: string, params?: object }} */ text) => m.tickerText(text && typeof text === 'object' ? text : String(text)),
    /**
     * CHAR_GIFT broadcast to this player: "{0}博士给你赠送了{1}" — named as this player sees the gift (a chess it fields as
     * its 补位 stand-in by the stand-in's name: 0.2.0, the owner's recall of the official mode, 2026-10-06).
     */
    giftTicker: (/** @type {string} */ fromName, /** @type {string} */ chessId, /** @type {string | null} */ fromPlayerId = null) => {
      const c = gd.chess(chessId);
      const shown = c && typeof ps.fieldRecord === 'function' ? ps.fieldRecord(c) || c : c;
      m.tickerFor('CHAR_GIFT', [String(fromName), shown ? shown.name : String(chessId)], { to: ps.playerId });
      // the recipient bot thanks the sender when the gift was a real player's CHAR_GIFT (enabled by default; SP_BOT_EMOTES=0 silences it)
      onGiftTicker(m, ps, fromPlayerId);
    },
  };
  if (!preview) return Object.assign(reads, writes);
  const forPlayer = /** @param {import('./PlayerState.js').PlayerState} p @returns {MetaCtx} */ (p) => makeCtx(m, preview.players.get(p.playerId) || p, source, hook, null, preview);
  return previewContext(reads, writes, preview, {
    /** @returns {unknown[]} */
    teammates: () => m.alivePlayers().filter((p) => p.playerId !== ps.playerId).map(forPlayer),
    /** @param {string} id @returns {unknown} */
    player: (id) => { const p = m.players.get(id); return p?.alive ? forPlayer(p) : null; },
  });
}
