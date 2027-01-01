// server/sim/battle/hooks.js — Battle methods: the hook bus (on / off / offOwner / emit, the MAX_HOOK_DEPTH guard and
// its chain diagnostics), the timers and the abilities' waits (after / every / awaitTurn, run in the coroutine turns: _runScheduled)
// and the isolation of content
// callbacks (_safe, _handlerError: a failing handler is skipped and counted; repeated engine errors end the battle as a
// timeout).
// Installed on Battle.prototype by server/sim/Battle.js (a method container: never instantiated; `this` is the battle).

/** @import { Battle } from '../Battle.js' */
/** @import { SkillRuntime } from '../skills.js' */
/** @import { DeployEv, KillEv, DeathEv, SkillEv, StatusEv, BeforeStatusEv, HitEv, DamagedEv, AttackEv, FatalEv, HealEv, TickEv, BurstEv, LayerGainEv } from '../content/support/index.js' */
/**
 * A timer of after / every (the battle's `_sched`); `cancel()` stops it (set on the record right after it is made).
 * @typedef {{ due: number, fn: (battle: Battle, s: Scheduled) => unknown, owner: unknown, interval: number, seq: number,
 *   cancelled: boolean, count?: number, holdsBattle: boolean, late: boolean, coroutine: boolean, cancel: () => void }} Scheduled — `late`: run after the units' ticks of its step (_runScheduled)
 * A hook's callback: the payload `emit` passes (content's own hooks pass their own) and the battle.
 * @typedef {(ctx: any, battle: Battle) => unknown} HookFn  any: a stored handler takes the payload of whichever hook it was registered on (on() types it per name)
 * The payloads of the engine's hooks (content/support/index.js), by name.
 * @typedef {{ deploy: DeployEv, kill: KillEv, death: DeathEv, skillCast: SkillEv, skillSucceed: SkillEv, skillStart: SkillEv, skillEnd: SkillEv, skillToggle: SkillEv & { on: boolean },
 *   ammoUsed: SkillEv, statusApplied: StatusEv, beforeStatus: BeforeStatusEv, hit: HitEv, damaged: DamagedEv,
 *   attack: AttackEv, fatal: FatalEv, heal: HealEv, tick: TickEv, elementBurst: BurstEv, layerGain: LayerGainEv }} HookPayloads
 * A registered hook (on): `removed` once it is taken off, `once` drops it after its first run. `calc` marks a 'hit' handler
 * the client runs before the target can cancel the hit: it also runs for a hit the target's 无敌 / 沉睡 cancels (damage.js unhurtable).
 * @typedef {{ name: string, fn: HookFn, priority: number, owner: unknown, seq: number, removed: boolean, once: boolean, calc: boolean }} Hook
 * What the error report reads of a hook's or callback's owner (a unit, mostly).
 * @typedef {{ defId?: string, name?: string }} Named
 */
import { TICK, MAX_INTERNAL_ERRORS, MAX_HOOK_DEPTH, MAX_CHAIN_EMITS } from '../constants.js';
import { eventSteps, stopSteps } from '../projectiles.js';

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
   * @param {string} name @param {T} ctx `calcOnly` (a handler may set it for the ones after it): only the `calc` handlers (damage.js)
   * @returns {T}
   * @this {Battle}
   */
  emit(name, ctx) {
    const list = this._hooks[name];
    if (!list) return ctx;
    if (!this._enterFrame(name, 'hook', 'handlers')) return ctx;
    const arr = list.length === 1 ? [list[0]] : list.slice();
    const d = this._emitDepth++;
    this._frameCtx[d] = ctx;
    try {
      for (const h of arr) {
        if (h.removed || (!h.calc && /** @type {{ calcOnly?: unknown } | null | undefined} */ (ctx)?.calcOnly)) continue;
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
   * Run `fn` in `seconds`: a battle coroutine's wait (_runScheduled). One set in the coroutine turn (`_inTurn`) counts its first
   * frame in the next step's, so it runs in that turn of its step; any other counts the turn of the step it is set in, and runs
   * before the units of its step. `late`: a wait for something the late tick of the step before its own brings (a clip's OnAttack
   * event) runs in the turn of its step wherever it was set. `coroutine`: an ability's or a projectile's own wait, so what it makes
   * before the units of a step acts in that step (bornStep); a kit's plain timer may stand for a thing of the units' line, and its
   * shot waits for the next. `seq`: the place in the turn of a coroutine already begun (turnSeq).
   * @param {number} seconds @param {Scheduled['fn']} fn @param {{ owner?: unknown, holdsBattle?: boolean, late?: boolean, coroutine?: boolean, seq?: number }} [opts]
   * @returns {Scheduled}
   * @this {Battle}
   */
  after(seconds, fn, opts = {}) {
    const wait = Math.max(0, Number(seconds) || 0);
    const s = /** @type {Scheduled} */ ({ due: this.time + wait, fn, owner: opts.owner ?? null, interval: 0, seq: opts.seq ?? ++schedSeq, cancelled: false, holdsBattle: !!opts.holdsBattle, coroutine: !!opts.coroutine, late: opts.late ?? (this._inTurn && wait > TICK / 2) });
    s.cancel = () => { s.cancelled = true; };
    this._sched.push(s);
    return s;
  }

  /**
   * @param {number} seconds @param {Scheduled['fn']} fn @param {{ owner?: unknown, immediate?: boolean, late?: boolean }} [opts] `late`: in the coroutine turn (after)
   * @returns {Scheduled}
   * @this {Battle}
   */
  every(seconds, fn, opts = {}) {
    const iv = Math.max(TICK, Number(seconds) || TICK);
    const s = /** @type {Scheduled} */ ({ due: this.time + (opts.immediate ? 0 : iv), fn, owner: opts.owner ?? null, interval: iv, seq: ++schedSeq, cancelled: false, count: 0, holdsBattle: false, late: !!opts.late, coroutine: false });
    s.cancel = () => { s.cancelled = true; };
    this._sched.push(s);
    return s;
  }

  /** The place in the coroutine turn of an ability's wait that starts now (`after` opts.seq, awaitCast). @this {Battle} */
  turnSeq() { return ++schedSeq; }

  /** Skill `sk` waits for a stage of its cast (its begin clip, its strike, its end): _runScheduled asks it. @param {SkillRuntime} sk @this {Battle} */
  awaitCast(sk) { if (!this._casts.includes(sk)) this._casts.push(sk); }

  /**
   * The client's coroutine turn (`CoroutineSimulator.SimulateTick`: after every object of the frame has ticked and the physics have
   * run, before the animators' late tick), in the order the coroutines began: the timers and the abilities' waits that are over.
   * What starts one meanwhile waits for the next turn at the least. It is run in two parts. `late`: after the units of the step
   * (lifecycle.js step), for what was set in a coroutine turn or waits for a clip's event. The other: before the units of the
   * next step, which is the same turn as the client sees it — what a unit's own tick set, whose first frame is the turn of that
   * very step. docs/rules/sim.md 「전투 코루틴 차례」.
   * @param {boolean} [late]
   * @this {Battle}
   */
  _runScheduled(late = false) {
    if (!this._sched.length && !this._casts.length) return;
    const now = this.time + 1e-9;
    /** @type {{ seq: number, s: Scheduled | null, sk: SkillRuntime | null }[]} */
    const due = [];
    let gone = false;
    for (const s of this._sched) {
      if (s.cancelled) gone = true;
      else if (s.late === late && s.due <= now) due.push({ seq: s.seq, s, sk: null });
    }
    if (this._casts.length) {
      this._casts = this._casts.filter((sk) => sk.waitSeq > 0);
      for (const sk of this._casts) if (sk.waitDue(late)) due.push({ seq: sk.waitSeq, s: null, sk });
    }
    if (due.length > 1) due.sort((a, b) => a.seq - b.seq);
    for (const { s, sk } of due) {
      if (sk) { this._resumeCast(sk, late); continue; }
      if (!s || s.cancelled) continue;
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
        this._fromLine = !late && s.coroutine;
        try { this._safe(() => s.fn(this, s), 'after', s.owner); } finally { this._fromLine = false; }
      }
    }
    // (an attack's OnAttack event also wakes the casts that waited for one: linkcast.js hearStrike)
    if (late) for (const sk of this._casts.slice()) if (sk.waitDue(late)) this._resumeCast(sk, late);
    if (gone || due.length) this._sched = this._sched.filter((s) => !s.cancelled);
  }

  /** @param {SkillRuntime} sk @param {boolean} late @this {Battle} */
  _resumeCast(sk, late) {
    if (!sk.waitDue(late)) return;
    this._fromLine = !late;
    try { sk.resumeCast(); } catch (err) { this._internalError('resumeCast', err); } finally { this._fromLine = false; }
  }

  /**
   * Steps from now to the coroutine turn that sees the event `sec` s into a clip which starts now (projectiles.js eventSteps), or as a
   * wait of `lead` s that starts now is over (a begin clip, the ability before it in a sequence). The part of the turn run before this
   * step's units is the turn of the step before, and so is the first turn a wait set outside the turn counts: one step less.
   * @param {number} sec @param {number} [lead] @this {Battle}
   */
  eventTurns(sec, lead = 0) {
    return eventSteps(sec) + (lead > 0 ? stopSteps(lead) - (this._inTurn ? 0 : 1) : this._fromLine ? -1 : 0);
  }

  /** eventTurns as the `seconds` of `after`, which takes `{ coroutine: true, late: true }` with it. @param {number} sec @param {number} [lead] @this {Battle} */
  eventWait(sec, lead = 0) { return Math.max(0, this.eventTurns(sec, lead) * TICK - 1e-9); }

  /**
   * The step whose units' line what is made now came after (a projectile, a push): this one, or the one before for what a
   * coroutine does before this step's units (_runScheduled).
   * @this {Battle}
   */
  bornStep() { return this._stepping && !this._fromLine ? this.tickCount : this.tickCount - 1; }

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
