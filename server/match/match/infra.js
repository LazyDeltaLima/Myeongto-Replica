// server/match/match/infra.js — Match methods: infrastructure — error isolation (guard, reportError), timers tracked
// for dispose (later, cancel, scaled) and the phase deadline (setDeadline), soloUntimed, uids, the player lists
// (alivePlayers, humans), the bonds this match's pool holds (bondInPool, bondLive), a player's boss-round group, deploy
// field and deploy map, and the guarded meta dispatch (dispatch, dispatchItem → effectsMeta.js EffectDispatcher).
// Installed on Match.prototype by server/match/Match.js (a method container: never instantiated; `this` is the match).

/** @import { Match } from '../Match.js' */
/** @import { PlayerState } from '../PlayerState.js' */
/** @import { Piece } from '../player/pieces.js' */
/** @import { buildBossWave } from '../waves.js' */
import { timeWork } from '../../loop-lag.js';
import { buildDeployMap, tileKey } from '../board.js';

export class MatchInfra {
  /**
   * Run a callback with error isolation, then flush the views.
   * @param {() => void} fn
   * @this {Match}
   */
  guard(fn) {
    if (this.disposed) return;
    try { fn(); } catch (e) { this.reportError('guard', e); }
    try { this.flush(); } catch (e) { this.reportError('flush', e); }
  }

  /** guard for a timer's callback: its time counts as `kind` of this room in the lag log. @param {string} kind @param {() => void} fn @this {Match} */
  guardTimed(kind, fn) {
    if (this.sched.virtual) this.guard(fn);
    else timeWork(kind, this.roomCode, () => this.guard(fn));
  }

  /** @param {string} label @param {any} e what was thrown (any value) @this {Match} */
  reportError(label, e) {
    this.errorCount++;
    const msg = `${label}: ${e && e.message ? e.message : e}`;
    if (this.errors.length < 50) this.errors.push({ label, message: String(e && e.message ? e.message : e), stack: e && e.stack ? String(e.stack).split('\n').slice(0, 6).join('\n') : null });
    this.log.error?.(`[match ${this.roomCode}] ${msg}`, e && e.stack ? String(e.stack).split('\n').slice(1, 4).join(' | ') : '');
  }

  /**
   * Hand one record to opts.onRound (roundLog.js); a failure never reaches the match.
   * @param {() => import('../roundLog.js').StartRecord | import('../roundLog.js').RoundRecord} build
   * @this {Match}
   */
  logRound(build) {
    if (!this.onRoundFn) return;
    try { this.onRoundFn(build()); } catch (e) { this.reportError('round log', e); }
  }

  /**
   * Schedule a guarded callback (tracked for dispose).
   * @param {number} ms @param {() => void} fn
   * @param {string} [kind] what it computes, for the event loop's lag log (loop-lag.js): heavy work names itself
   * @returns {unknown} the scheduler's handle (null when disposed)
   * @this {Match}
   */
  later(ms, fn, kind = 'match') {
    if (this.disposed) return null;
    /** @type {unknown} */
    let h = null;
    h = this.sched.setTimeout(() => {
      this._timers.delete(h);
      if (this.disposed) return;
      this.guardTimed(kind, fn);
    }, ms);
    if (h) this._timers.add(h);
    return h;
  }

  /** @param {unknown} h a handle of `later` @this {Match} */
  cancel(h) {
    if (!h) return;
    this.sched.clearTimeout(/** @type {ReturnType<typeof setTimeout>} */ (h)); // the handle `later` returned, the scheduler's own
    this._timers.delete(h);
  }

  /** @param {number} ms @this {Match} */
  scaled(ms) { return Math.max(0, Math.round(ms * this.timerScale)); }

  /**
   * Set the phase deadline (seconds; null/0 ⇒ untimed) and its timeout callback. `silent`: the timer runs but no
   * deadline is published (m.public.deadline 0 ⇒ no countdown) — the fixed presentation steps of a solo match.
   * @param {number} seconds @param {(() => void) | null} [fn] @param {{ silent?: boolean }} [opts]
   * @this {Match}
   */
  setDeadline(seconds, fn, { silent = false } = {}) {
    this.cancel(this._phaseTimer);
    this._phaseTimer = null;
    if (!(seconds > 0) || typeof fn !== 'function') { this.deadline = 0; return; }
    const ms = this.scaled(seconds * 1000);
    this.deadline = silent ? 0 : this.sched.now() + ms;
    this._phaseTimer = this.later(ms, () => { this._phaseTimer = null; fn(); });
  }

  /**
   * Solo timers (research 01 §843 / 06 §3: 下半 独立模拟 has no time limit on 休整期 / 机变 — "休整期及机变阶段没有时间
   * 限制"; the strategy draft is free too): a solo match publishes a deadline ONLY for its battles. INFO_CHECK waits
   * for 准备就绪 (co-op has a guard, config timers.infoCheck), BAND_DRAFT / SP_DRAFT / ASCENSION_PICK / PREP are untimed, and the fixed
   * presentation steps (BATTLE_CHECK, ROUND_START, SETTLE) run silently (no countdown). The same holds for any match
   * with a single human (loneHuman: a 同盟 room started alone or with AI teammates only — user playtest #4 item 3):
   * the timers only ever made humans wait on each other; AI seats act at once.
   * @this {Match}
   */
  get soloUntimed() { return this.isSolo || this.loneHuman; }

  /** @this {Match} */
  nextUid() { return ++this.uidSeq; }

  /** @this {Match} */
  alivePlayers() { return this.order.filter((p) => p.alive); }

  /**
   * Whether any chess of a bond is in this match's pool (a 驰援 card of a fully banned bond is never offered).
   * @param {string} bondId
   * @this {Match}
   */
  bondInPool(bondId) {
    for (const id of this.pool.entries.keys()) {
      const c = this.gd.chess(id);
      if (c && Array.isArray(c.bonds) && c.bonds.includes(bondId)) return true;
    }
    return false;
  }

  /**
   * Whether a bond can matter in this match: not in the mode's static inactive list (标准: 拉特兰 / 阿戈尔 / 卡西米尔 /
   * 奥术 … never activate, research 02 §2.1) and still with chess in the pool. 机变 tactic cards whose every target bond
   * is dead are not offered (choices.js).
   * @param {string} bondId
   * @this {Match}
   */
  bondLive(bondId) {
    return !this.gd.modeInactiveBonds.has(bondId) && this.bondInPool(bondId);
  }
  /** @this {Match} */
  humans() { return this.order.filter((p) => !p.isBot && !p.left); }

  /**
   * The boss-round group of a player (`bossWaves`: the pairs of finalAssault.js pairPlayers, planned in startRound
   * before the players' round start) and its side — 'L', or 'R' for the second player of a pair (the mirrored right
   * half) — or null outside a boss round / for a player without a field.
   * @param {PlayerState | null | undefined} ps
   * @returns {{ wave: ReturnType<typeof buildBossWave>, players: string[], side: 'L'|'R' } | null}
   * @this {Match}
   */
  bossGroupOf(ps) {
    if (!ps || !Array.isArray(this.bossWaves)) return null;
    const g = this.bossWaves.find((x) => Array.isArray(x.players) && x.players.includes(ps.playerId));
    return g ? { wave: g.wave, players: g.players, side: g.players.indexOf(ps.playerId) === 1 ? 'R' : 'L' } : null;
  }

  /**
   * The field a player deploys on (server/match/board.js DEPLOY_FIELDS): in a boss round (最终攻势 / 隐秘核心, from its
   * ROUND_START on — the pairing exists before PlayerState.startRound's recompute) the player's half of the boss field,
   * 'bossL' or 'bossR' (bossGroupOf); otherwise its own normal board. User playtest #5 item 7.
   * @param {PlayerState} ps
   * @returns {'normal'|'bossL'|'bossR'}
   * @this {Match}
   */
  deployFieldOf(ps) {
    const g = this.bossGroupOf(ps);
    return !g ? 'normal' : g.side === 'R' ? 'bossR' : 'bossL';
  }

  /**
   * A fresh deploy map of a player on `field` (default: the field it deploys on now) under its device / tile overrides.
   * Pure — no PlayerState cache is touched (the read-only checker invariants.js uses it; PlayerState.deployMap caches).
   * (A default parameter does not see `@this`: hence the cast.)
   * @param {PlayerState} ps @param {'normal'|'bossL'|'bossR'} [field]
   * @this {Match}
   */
  deployMapFor(ps, field = (/** @type {Match} */ (/** @type {unknown} */ (this))).deployFieldOf(ps)) {
    const map = buildDeployMap(this.stage, { deviceOverrides: ps.deviceOverrides, tileOverrides: ps.tileOverrides, field });
    // 宝藏探机's chests (content/bands/meta.js BAND_CHEST): 「使所在格无法部署」 while they stand
    if (typeof ps.bandChestsNow === 'function') for (const x of ps.bandChestsNow()) map.delete(tileKey(x.row, x.col));
    return map;
  }

  /**
   * @param {PlayerState} ps @param {string} hook @param {Record<string, any>} [ev]
   * @param {{ quiet?: boolean, skipKey?: string | null }} [opts]
   * @returns {Record<string, any>} `ev` as the handlers left it
   * @this {Match}
   */
  dispatch(ps, hook, ev = {}, opts = {}) {
    try { return this.dispatcher.dispatch(ps, hook, ev, opts); } catch (e) { this.reportError(`dispatch ${hook}`, e); return ev; }
  }

  /**
   * @param {PlayerState} ps @param {Piece} item @param {Piece | null} holder @param {string} hook
   * @param {Record<string, any>} ev
   * @returns {Record<string, any>}
   * @this {Match}
   */
  dispatchItem(ps, item, holder, hook, ev) {
    try { return this.dispatcher.dispatchItem(ps, item, holder, hook, ev); } catch (e) { this.reportError(`dispatchItem ${hook}`, e); return ev; }
  }
}
