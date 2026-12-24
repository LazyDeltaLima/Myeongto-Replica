// server/sim/battle/hooks.js — Battle methods: the hook bus (on / off / offOwner / emit, the MAX_HOOK_DEPTH guard and
// its chain diagnostics), the timers (after / every, run at the start of each tick) and the isolation of content
// callbacks (_safe, _handlerError: a failing handler is skipped and counted; repeated engine errors end the battle as a
// timeout).
// Installed on Battle.prototype by server/sim/Battle.js (a method container: never instantiated; `this` is the battle).

/** @import { Battle } from '../Battle.js' */
/** @import { DeployEv, KillEv, DeathEv, SkillEv, StatusEv, BeforeStatusEv, HitEv, DamagedEv, AttackEv, FatalEv, HealEv, TickEv, BurstEv, LayerGainEv } from '../content/support/index.js' */
/**
 * A timer of after / every (the battle's `_sched`); `cancel()` stops it (set on the record right after it is made).
 * @typedef {{ due: number, fn: (battle: Battle, s: Scheduled) => unknown, owner: unknown, interval: number, seq: number,
 *   cancelled: boolean, count?: number, holdsBattle: boolean, cancel: () => void }} Scheduled
 * A hook's callback: the payload `emit` passes (content's own hooks pass their own) and the battle.
 * @typedef {(ctx: any, battle: Battle) => unknown} HookFn  any: a stored handler takes the payload of whichever hook it was registered on (on() types it per name)
 * The payloads of the engine's hooks (content/support/index.js), by name.
 * @typedef {{ deploy: DeployEv, kill: KillEv, death: DeathEv, skillCast: SkillEv, skillSucceed: SkillEv, skillStart: SkillEv, skillEnd: SkillEv,
 *   ammoUsed: SkillEv, statusApplied: StatusEv, beforeStatus: BeforeStatusEv, hit: HitEv, damaged: DamagedEv,
 *   attack: AttackEv, fatal: FatalEv, heal: HealEv, tick: TickEv, elementBurst: BurstEv, layerGain: LayerGainEv }} HookPayloads
 * A registered hook (on): `removed` once it is taken off, `once` drops it after its first run. `calc` marks a 'hit' handler
 * that is the source's ON_CALCULATE_DAMAGE: it also runs for a hit the target's 无敌 / 沉睡 cancels (damage.js dealDamage).
 * @typedef {{ name: string, fn: HookFn, priority: number, owner: unknown, seq: number, removed: boolean, once: boolean, calc: boolean }} Hook
 * What the error report reads of a hook's or callback's owner (a unit, mostly).
 * @typedef {{ defId?: string, name?: string }} Named
 */
import { TICK, MAX_INTERNAL_ERRORS, MAX_HOOK_DEPTH, MAX_CHAIN_EMITS } from '../constants.js';

let hookSeq = 0;

let schedSeq = 0;

export class BattleHooks {
  // =============================================================================================================
  // hook bus

  /**
   * @template {string} K
   * @param {K} name @param {(ctx: K extends keyof HookPayloads ? HookPayloads[K] : any, battle: Battle) => unknown} fn  any: content's own hooks carry payloads of their own shape
   * @param {{ priority?: number, owner?: unknown, once?: boolean, calc?: boolean }} [opts]
   * @returns {Hook | null}
   * @this {Battle}
   */
  on(name, fn, opts = {}) {
    if (typeof fn !== 'function') return null;
    const h = /** @type {Hook} */ ({ name, fn, priority: Number(opts.priority) || 0, owner: opts.owner ?? null, seq: ++hookSeq, removed: false, once: !!opts.once, calc: !!opts.calc });
    const list = this._hooks[name] ?? (this._hooks[name] = []);
    let i = list.length;
    while (i > 0 && list[i - 1].priority < h.priority) i--;
    list.splice(i, 0, h);
    return h;
  }

  /**
   * @param {string | Hook} nameOrHandle @param {HookFn} [fn]
   * @this {Battle}
   */
  off(nameOrHandle, fn) {
    if (nameOrHandle && typeof nameOrHandle === 'object') {
      const h = nameOrHandle;
      h.removed = true;
      const list = this._hooks[h.name];
      if (list) {
        const i = list.indexOf(h);
        if (i >= 0) list.splice(i, 1);
        if (!list.length) delete this._hooks[h.name];
      }
      return;
    }
    const list = this._hooks[/** @type {string} */ (nameOrHandle)];
    if (!list) return;
    for (let i = list.length - 1; i >= 0; i--) if (!fn || list[i].fn === fn) { list[i].removed = true; list.splice(i, 1); }
    if (!list.length) delete this._hooks[/** @type {string} */ (nameOrHandle)];
  }

  /**
   * Remove every hook and scheduled callback registered with `owner`.
   * @param {unknown} owner
   * @this {Battle}
   */
  offOwner(owner) {
    for (const name of Object.keys(this._hooks)) {
      const list = this._hooks[name];
      for (let i = list.length - 1; i >= 0; i--) if (list[i].owner === owner) { list[i].removed = true; list.splice(i, 1); }
      if (!list.length) delete this._hooks[name];
    }
    for (const s of this._sched) if (s.owner === owner) s.cancelled = true;
  }

  /**
   * @param {string} name
   * @this {Battle}
   */
  hasHook(name) { return !!this._hooks[name]; }

  /**
   * The recursion guard of emit / _safe, before a frame opens: false = skip it. Handlers that re-trigger their own event
   * (damaged → dealDamage → damaged …) would otherwise recurse until a stack overflow, whose depth (and thus the outcome)
   * depends on the machine — not deterministic. Past MAX_HOOK_DEPTH, or past MAX_CHAIN_EMITS nested frames under one
   * top-level emit / callback, the rest of that chain is cut: every frame it would still open is skipped until it unwinds
   * to the top. Skipping only the deepest frame let the other branches of a branching loop grow on: one heal of 遥 S2
   * (damage to 3 enemies) with 汲取者之喙 (heal on each damage) filled a 3^32 tree and held a server for an hour.
   * @param {string} name @param {string} what 'hook' | 'callback' (the message) @param {string} verb @param {unknown} [owner]
   * @this {Battle}
   */
  _enterFrame(name, what, verb, owner = null) {
    if (this._emitDepth === 0) { this._chainCut = false; this._chainEmits = 0; return true; }
    if (this._chainCut) return false;
    if (this._emitDepth >= MAX_HOOK_DEPTH) {
      this._chainCut = true;
      this._handlerError(`hookDepth:${name}`, owner, new Error(`${what} nesting deeper than ${MAX_HOOK_DEPTH}; ${verb} and the rest of the chain cut — ${this._chain(name)}`));
      return false;
    }
    if (++this._chainEmits > MAX_CHAIN_EMITS) {
      this._chainCut = true;
      this._handlerError(`hookBudget:${name}`, owner, new Error(`more than ${MAX_CHAIN_EMITS} nested ${what} frames under one top-level emit; the rest of the chain cut — ${this._chain(name)}`));
      return false;
    }
    return true;
  }

  /**
   * @template {object | null | undefined} T
   * @param {string} name @param {T} ctx @param {boolean} [calcOnly] only the `calc` handlers (damage.js dealDamage)
   * @returns {T}
   * @this {Battle}
   */
  emit(name, ctx, calcOnly = false) {
    const list = this._hooks[name];
    if (!list) return ctx;
    if (!this._enterFrame(name, 'hook', 'handlers')) return ctx;
    const arr = list.length === 1 ? [list[0]] : list.slice();
    const d = this._emitDepth++;
    this._frameCtx[d] = ctx;
    try {
      for (const h of arr) {
        if (h.removed || (calcOnly && !h.calc)) continue;
        this._frameName[d] = name;
        this._frameOwner[d] = h.owner;
        try { h.fn(ctx, this); } catch (e) { this._handlerError(`hook:${name}`, h.owner, e); }
        if (h.once) this.off(h);
        if (ctx && /** @type {{ stopPropagation?: unknown }} */ (ctx).stopPropagation) break;
      }
    } finally {
      this._emitDepth--;
    }
    return ctx;
  }

  /**
   * The open hook/callback frames (outermost first) — names the loop when the nesting guard trips, e.g.
   * "chain: hit(enemy_1430_lrrook) > damaged(chess_char_3_18_a) > hit(enemy_1430_lrrook) > … > damaged".
   * @param {string} last
   * @this {Battle}
   */
  _chain(last) {
    const id = (/** @type {unknown} */ u) => (u && typeof u === 'object' ? (/** @type {Named} */ (u).defId ?? /** @type {Named} */ (u).name ?? '?') : u == null ? '' : String(u));
    const lab = (/** @type {number} */ i) => {
      const o = this._frameOwner[i];
      let who = id(o);
      const c = this._frameCtx[i];
      if (!who && c && typeof c === 'object') { // global handler: show the units of the event instead
        const a = c.source ?? c.attacker ?? c.killer ?? null, t = c.target ?? c.unit ?? c.victim ?? c.enemy ?? null;
        who = a || t ? `${id(a)}→${id(t)}` : '';
      }
      return `${this._frameName[i]}${who ? `(${who})` : ''}`;
    };
    const n = this._emitDepth;
    const parts = [];
    for (let i = 0; i < Math.min(n, 4); i++) parts.push(lab(i));
    if (n > 12) parts.push('…');
    for (let i = Math.max(4, n - 8); i < n; i++) parts.push(lab(i));
    parts.push(last);
    return `chain: ${parts.join(' > ')}`;
  }

  // =============================================================================================================
  // scheduling

  /**
   * @param {number} seconds @param {Scheduled['fn']} fn @param {{ owner?: unknown, holdsBattle?: boolean }} [opts]
   * @returns {Scheduled}
   * @this {Battle}
   */
  after(seconds, fn, opts = {}) {
    const s = /** @type {Scheduled} */ ({ due: this.time + Math.max(0, Number(seconds) || 0), fn, owner: opts.owner ?? null, interval: 0, seq: ++schedSeq, cancelled: false, holdsBattle: !!opts.holdsBattle });
    s.cancel = () => { s.cancelled = true; };
    this._sched.push(s);
    return s;
  }

  /**
   * @param {number} seconds @param {Scheduled['fn']} fn @param {{ owner?: unknown, immediate?: boolean }} [opts]
   * @returns {Scheduled}
   * @this {Battle}
   */
  every(seconds, fn, opts = {}) {
    const iv = Math.max(TICK, Number(seconds) || TICK);
    const s = /** @type {Scheduled} */ ({ due: this.time + (opts.immediate ? 0 : iv), fn, owner: opts.owner ?? null, interval: iv, seq: ++schedSeq, cancelled: false, count: 0, holdsBattle: false });
    s.cancel = () => { s.cancelled = true; };
    this._sched.push(s);
    return s;
  }

  /** @this {Battle} */
  _runScheduled() {
    if (!this._sched.length) return;
    const now = this.time + 1e-9;
    let due = this._sched.filter((s) => !s.cancelled && s.due <= now);
    if (!due.length) { if (this._sched.some((s) => s.cancelled)) this._sched = this._sched.filter((s) => !s.cancelled); return; }
    due.sort((a, b) => a.due - b.due || a.seq - b.seq);
    for (const s of due) {
      if (s.cancelled) continue;
      if (s.interval > 0) {
        let n = 0;
        while (s.due <= now && !s.cancelled && n++ < 8) {
          /** @type {number} */ (s.count)++;
          this._safe(() => s.fn(this, s), 'every', s.owner);
          s.due += s.interval;
        }
        if (s.due <= now) s.due = this.time + s.interval;
      } else {
        s.cancelled = true;
        this._safe(() => s.fn(this, s), 'after', s.owner);
      }
    }
    this._sched = this._sched.filter((s) => !s.cancelled);
  }

  // =============================================================================================================
  // callback isolation and errors

  /**
   * Run a content callback (skill/buff/projectile/timer/install) isolated from errors; shares the hook depth guard.
   * @template R
   * @this {Battle}
   * @param {() => R} fn @param {string} label @param {unknown} [owner]
   * @returns {R | undefined}
   */
  _safe(fn, label, owner = null) {
    if (!this._enterFrame(label, 'callback', 'skipped', owner)) return undefined;
    const d = this._emitDepth++;
    this._frameName[d] = label;
    this._frameOwner[d] = owner;
    this._frameCtx[d] = null;
    try { return fn(); } catch (e) { this._handlerError(label, owner, e); return undefined; } finally { this._emitDepth--; }
  }

  /**
   * @param {string} label @param {unknown} owner @param {unknown} thrown what was thrown @param {boolean} [internal]
   * @this {Battle}
   */
  _handlerError(label, owner, thrown, internal = false) {
    const e = /** @type {{ message?: unknown, stack?: string } | null | undefined} */ (thrown);
    this.errorCount++;
    const who = owner && /** @type {Named} */ (owner).defId ? /** @type {Named} */ (owner).defId : (owner && /** @type {Named} */ (owner).name) || '';
    const key = `${label}|${who}|${e && e.message}`;
    if (!this._errKeys.has(key)) {
      this._errKeys.add(key);
      if (this.errors.length < 100) this.errors.push({ label, who, message: String(e && e.message), stack: e && e.stack });
      if (/** @type {{ quiet?: boolean }} */ (this.opts).quiet !== true) this.logger.error?.(`[sim] ${label}${who ? ' (' + who + ')' : ''} failed: ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`);
    }
    // Content handler errors are isolated (the handler is skipped, the battle continues). Repeated *engine*
    // errors mean the field state is suspect: force-end it as a timeout (DESIGN §11).
    if (internal) {
      this.internalErrorCount = (this.internalErrorCount ?? 0) + 1;
      if (this.internalErrorCount > MAX_INTERNAL_ERRORS && !this.finished && !this._forcing) {
        this._forcing = true;
        try { this.forceEnd('timeout'); } catch { this._hardFinish('timeout'); }
      }
    }
  }

  /**
   * @param {string} label @param {unknown} e
   * @this {Battle}
   */
  _internalError(label, e) { this._handlerError('internal:' + label, null, e, true); }
}
