// server/match/fields.js — runs the battles of one combat phase (DESIGN §4, §11, §14).
//
// Server-run combat (legacy streaming mode, SP_COMBAT=server; and the Final Assault when no field has a connected human):
// FieldRunner steps every live field in lockstep:
//   * real-time pacing (RealScheduler, or VirtualScheduler with instantCombat=false): an interval every 1000/30 ms
//     accumulates elapsed real time × the match's game speed (forced 2×; `opts.combatSpeed` in tests/tools) and
//     steps floor(acc / TICK) ticks, never more than maxTicksPerInterval(speed) (8 at 2×) per interval — the
//     remainder is dropped so a stalled server never spirals.
//   * instant (VirtualScheduler default): every field is stepped to completion synchronously.
//   * a solo pause (Match.paused, g.pause) skips the intervals: the field clock stands still (HeadlessPacer too).
// Every SNAP_EVERY (3) ticks of a field its events are drained; watchers of that field get `b.ev` then `b.snap`, both
// carrying the field's game time `gt` (`emit: false` skips the streaming: server-run fields under client-side combat).
// Per-field isolation: an exception from step() force-ends that field as a timeout (and, if even that throws, the
// field is closed with a synthetic result). A hard cap (HARD_CAP_SECONDS of game time) force-ends anything left.
// Results that did not come from a finished battle carry `synthetic: true` (the match never charges LP for them).
//
// Client-side combat (DESIGN §14) helpers:
//   HeadlessJob / runHeadless(battle)      step a battle to its end — in wall-clock-bounded slices (bots, takeovers
//                                          under a real scheduler) or at once (verification, virtual time) — and keep a
//                                          progress timeline [[gt, killed, total, resolved]] for the teammates' waiting UI
//                                          (联防: a 5th element — left = spec.js uniteLeft, the leakers'
//                                          enemies still standing, for their live counter; maintainer playtest #6 item 7).
//                                          `resolved` = the HUD capsule's numerator (Battle.resolved), sampled on the
//                                          field clock: a server-run / bot field has no authority reporting b.progress
//   HeadlessPacer                          real-time pacing of a dynamic set of server-run battles without snapshots
//                                          (boss fields that share the pool while other fields run on clients); a
//                                          takeover's fast-forward is spread over the pacing intervals
//   specBounds / validateClientResult / uniteBillBounds   the checks on a client's b.result: ./clientResult.js
//   syntheticResult(players, progress)     stand-in when a boss field's client never reported
import { TICK, SNAPSHOT_EVERY } from '../sim/constants.js';
import { uniteLeft } from '../sim/spec.js';
import { HARD_CAP_SECONDS } from './clientResult.js';

const MAX_TICKS_PER_INTERVAL = 8;
const INTERVAL_MS = 1000 / 30;
export const GAME_SPEED = 2;
export { HARD_CAP_SECONDS, specBounds, uniteBillBounds, validateClientResult } from './clientResult.js';
const SNAP_EVERY = Number.isInteger(SNAPSHOT_EVERY) && SNAPSHOT_EVERY > 0 ? SNAPSHOT_EVERY : 3;

/** Catch-up cap per pacing interval: 8 ticks at the normal 2× speed, proportionally more when sped up. @param {number} [speed] */
export function maxTicksPerInterval(speed) {
  return Math.max(MAX_TICKS_PER_INTERVAL, Math.ceil((Number(speed) || GAME_SPEED) * 4));
}

/**
 * Wire frame of a snapshot. Every frame is `{ t: '<type>', …payload }`, so the snapshot's game time (DESIGN §8.2)
 * travels as `gt` (game seconds) — the `t` key is the frame type 'b.snap'. `b.ev` frames carry the same `gt`.
 * @param {string} fieldId
 * @param {Record<string, any> | null} snap the battle's snapshot()
 */
export function snapFrame(fieldId, snap) {
  const { t: gt, ...rest } = snap || {};
  return { ...rest, t: 'b.snap', fieldId, gt: typeof gt === 'number' && Number.isFinite(gt) ? gt : 0 };
}

/** Synthetic per-player result used when a field could not run at all (never punishes the player). */
export function emptyPerPlayer() {
  return { killed: 0, total: 0, resolved: 0, leaked: [], perfect: true, layerGains: {}, coins: 0, damageDealt: 0, bossDamage: 0, healingDone: 0, deaths: 0, unitsEnd: [], unitStats: [] };
}

/** A finished stand-in for a battle that failed to construct. */
export class DeadBattle {
  /**
   * @param {{ fieldId?: string | null, kind?: string, rect?: unknown, stageId?: string | null, players?: Array<{ playerId: string }>,
   *   [key: string]: unknown }} opts the battle's options (only its ids are read)
   * @param {string} [reason]
   */
  constructor(opts, reason = 'forced') {
    this.fieldId = opts.fieldId ?? null;
    this.kind = opts.kind ?? 'normal';
    this.rect = opts.rect ?? null;
    this.stageId = opts.stageId ?? null;
    this.finished = true;
    this.time = 0;
    this.tickCount = 0;
    this.errorCount = 1;
    /** @type {Record<string, ReturnType<typeof emptyPerPlayer>>} */
    const perPlayer = {};
    for (const p of opts.players || []) perPlayer[p.playerId] = emptyPerPlayer();
    this._result = { time: 0, reason, perPlayer, killed: 0, total: 0, resolved: 0, errors: 1, synthetic: true };
    this.errors = [];
  }
  step() {}
  forceEnd() {}
  result() { return this._result; }
  snapshot() { return { fieldId: this.fieldId, t: 0, units: [], dp: 0, killed: 0, total: 0, resolved: 0 }; }
  drainEvents() { return []; }
  fieldMeta() { return { fieldId: this.fieldId, kind: this.kind, rect: this.rect, stageId: this.stageId, units: [] }; }
  on() { return null; }
  off() {}
}

/** A field FieldRunner steps: its id, kind, players and battle (a Battle, or a DeadBattle: it answers like one). @typedef {{ fieldId: string, kind: string, players: string[], battle: any, live?: boolean }} RunnerField */

export class FieldRunner {
  /**
   * @param {import('./Match.js').Match} m
   * @param {Array<RunnerField>} fields
   * @param {{ onTick?: ((runner: FieldRunner) => void) | null, onDone: (runner: FieldRunner) => void, emit?: boolean }} hooks
   */
  constructor(m, fields, { onTick = null, onDone, emit = true }) {
    this.m = m;
    this.fields = fields;
    /** the fields whose end the match has heard (_ended) */
    this._endedSeen = new WeakSet();
    this.emit = emit !== false;
    for (const f of fields) f.live = !f.battle.finished;
    this.onTick = onTick;
    this.onDone = onDone;
    this.ticks = 0;
    this.acc = 0;
    this.last = 0;
    this.interval = null;
    this.done = false;
    this.stopped = false;
    this.crashes = 0;
  }

  /** Game seconds elapsed on the master clock (all fields step in lockstep). */
  get time() { return this.ticks * TICK; }

  start() {
    if (this.fields.every((f) => !f.live)) { this._finish(); return; }
    if (this.m.sched.instant) {
      // one scheduler callback: run everything now (virtual time / tools)
      this.m.later(0, () => this._runInstant());
      return;
    }
    this.last = this.m.sched.now();
    this.interval = this.m.sched.setInterval(() => this.m.guardTimed('boss-battle', () => this._pump()), INTERVAL_MS);
  }

  stop() {
    this.stopped = true;
    if (this.interval) { this.m.sched.clearInterval(this.interval); this.interval = null; }
  }

  _runInstant() {
    const cap = Math.ceil(HARD_CAP_SECONDS / TICK);
    while (!this.stopped && !this.done && this.ticks < cap) {
      this._tick();
      if (this.fields.every((f) => !f.live)) break;
    }
    if (!this.done && !this.stopped) this._forceAll('timeout');
    this._checkDone();
  }

  _pump() {
    if (this.stopped || this.done) return;
    const now = this.m.sched.now();
    const dt = Math.max(0, now - this.last);
    this.last = now;
    if (this.m.paused) return; // solo pause (Match.setPause): the field clock stands still
    const speed = Number.isFinite(this.m.gameSpeed) && this.m.gameSpeed > 0 ? this.m.gameSpeed : GAME_SPEED;
    this.acc += (dt / 1000) * speed;
    const cap = maxTicksPerInterval(speed);
    let n = Math.floor(this.acc / TICK + 1e-9);
    if (n > cap) { n = cap; this.acc = 0; } else this.acc -= n * TICK;
    for (let i = 0; i < n && !this.done && !this.stopped; i++) {
      this._tick();
      if (this.fields.every((f) => !f.live)) break;
    }
    if (this.time >= HARD_CAP_SECONDS) this._forceAll('timeout');
    this._checkDone();
  }

  _tick() {
    this.ticks++;
    for (const f of this.fields) {
      if (!f.live) continue;
      const b = f.battle;
      try {
        b.step();
      } catch (e) {
        this.crashes++;
        this.m.reportError(`field ${f.fieldId} step`, e);
        this._forceField(f, 'timeout');
      }
      if (b.finished) { f.live = false; this.m.markPublic(); this._ended(f); }
      if (this.ticks % SNAP_EVERY === 0 || !f.live) this._emit(f);
    }
    if (this.onTick) {
      try { this.onTick(this); } catch (e) { this.m.reportError('field onTick', e); }
    }
    for (const f of this.fields) if (f.live && f.battle.finished) { f.live = false; this.m.markPublic(); this._emit(f); this._ended(f); }
  }

  /**
   * A field's battle is over: the match hears it once, with its result (Match.fieldEnded — 完美作战 when the player's
   * own battle ends, server/match/match/settle.js).
   * @param {RunnerField} f
   */
  _ended(f) {
    if (this._endedSeen.has(f)) return;
    this._endedSeen.add(f);
    try { if (typeof this.m.fieldEnded === 'function') this.m.fieldEnded(f, this.resultOf(f)); } catch (e) { this.m.reportError(`field ${f.fieldId} ended`, e); }
  }

  /** @param {RunnerField} f @param {string} reason */
  _forceField(f, reason) {
    try {
      f.battle.forceEnd(reason);
    } catch (e) {
      this.m.reportError(`field ${f.fieldId} forceEnd`, e);
    }
    if (!f.battle.finished) {
      // the battle object is unusable: replace it by a finished stand-in (players keep a clean result)
      const dead = new DeadBattle({ fieldId: f.fieldId, kind: f.kind, players: f.players.map((playerId) => ({ playerId })) }, 'forced');
      f.battle = dead;
    }
    f.live = false;
    this.m.markPublic();
    this._ended(f);
  }

  /** Force-end every live field (team LP 0, hard cap). @param {string} reason */
  _forceAll(reason) {
    for (const f of this.fields) if (f.live || !f.battle.finished) this._forceField(f, reason);
  }

  forceAll(reason = 'forced') { this._forceAll(reason); this._checkDone(); }

  /** @param {RunnerField} f */
  _emit(f) {
    let ev = [];
    try { ev = f.battle.drainEvents() || []; } catch (e) { this.m.reportError(`field ${f.fieldId} drainEvents`, e); }
    if (!this.emit) return;
    const watchers = this.m.watchersOf(f.fieldId);
    if (!watchers.length) return;
    let snapMsg = null;
    try { snapMsg = snapFrame(f.fieldId, f.battle.snapshot()); } catch (e) { this.m.reportError(`field ${f.fieldId} snapshot`, e); }
    const time = Number(f.battle.time);
    const gt = snapMsg ? snapMsg.gt : Number.isFinite(time) ? time : 0;
    const evMsg = ev.length ? { t: 'b.ev', fieldId: f.fieldId, gt, ev } : null;
    for (const pid of watchers) {
      if (evMsg) this.m.sendTo(pid, evMsg);
      if (snapMsg) this.m.sendTo(pid, snapMsg);
    }
  }

  _checkDone() {
    if (this.done || this.stopped) return;
    if (this.fields.some((f) => f.live && !f.battle.finished)) return;
    this._finish();
  }

  _finish() {
    if (this.done) return;
    this.done = true;
    if (this.interval) { this.m.sched.clearInterval(this.interval); this.interval = null; }
    this.onDone(this);
  }

  /** Result of a field (never throws). @param {RunnerField} f */
  resultOf(f) {
    try {
      const r = f.battle.result();
      if (r && typeof r === 'object' && r.perPlayer) return r;
    } catch (e) {
      this.m.reportError(`field ${f.fieldId} result`, e);
    }
    /** @type {Record<string, ReturnType<typeof emptyPerPlayer>>} */
    const perPlayer = {};
    for (const pid of f.players) perPlayer[pid] = emptyPerPlayer();
    return { time: 0, reason: 'forced', perPlayer, killed: 0, total: 0, resolved: 0, errors: 1, synthetic: true };
  }
}

// =====================================================================================================================
// client-side combat (DESIGN §14)

/** Real-time grace after a battle's time limit before the server takes a silent client's field over (ms). */
export const RESULT_GRACE_MS = 15_000;
/** A boss field whose authoritative client sent no b.progress for this long is handed over (ms). */
export const BOSS_SILENCE_MS = 12_000;
/**
 * The same while the authority's partner can take the field over (bossRounds.js _bossSilenceMs). The partner's display
 * replica stops at most REPLICA_LEAD_MAX_S (public/js/battle/runner.js) past the authority's last report, so its screen
 * stands still for the rest of the wait. A running authority reports 4 times a second, about once from a hidden tab.
 */
export const BOSS_PARTNER_SILENCE_MS = 5000;
/**
 * A normal / 联防 field whose authoritative client sent no b.progress for this long is taken over by the server (ms),
 * long before its result deadline. The authority reports ~1 Hz while its battle runs, hidden tab included (runner.js);
 * silence with the socket still open is a frozen page — a phone locked or switched to another app answers the
 * WebSocket pings from the browser, not the page, so the server never sees a disconnect — or a page whose sim failed
 * to load or to build the battle. Either way every other player's finished battle waited for the time limit + 15 s
 * (player reports 2026-11-16: "the battle ended but the round never does"). A takeover of a page that was only slow
 * costs one headless run: the server's result is the same battle (deterministic) and is released at its natural end.
 */
export const FIELD_SILENCE_MS = 12_000;
/** Game-time spacing of the progress timeline samples of a server-run field (s). */
const TIMELINE_EVERY = 1;

/** Wall-clock budget of one headless slice under a real scheduler (ms): the host's event loop stays responsive. */
export const HEADLESS_SLICE_MS = 8;
/** Extra ticks per pacing interval while a server-paced boss field catches up to its clock (takeover). */
export const CATCHUP_TICKS_PER_INTERVAL = 240;
const perfNow = () => (globalThis.performance ? globalThis.performance.now() : Date.now());

/**
 * A timeline sample of a battle: [gt, killed, total, resolved], plus — 联防 — the leakers' enemies still standing at
 * index 4 (spec.js uniteLeft; omitted when unknown). `resolved` is the HUD capsule's numerator of that game second
 * (Battle.resolved: the field's own scheduled enemies knocked out or leaked) — the server-run / bot fields have no
 * authority that reports b.progress, so the teammates' capsule reads it from here, never from `progress.leaks`.
 * @typedef {[number, number, number, number | null, Record<string, number>?]} TimelineSample
 * @param {any} b a Battle, or a DeadBattle (it answers like one)
 * @returns {TimelineSample}
 */
export function timelineSample(b) {
  const total = Number(b && b.total) || 0;
  const resolved = Number.isFinite(b && b.resolved) ? Math.max(0, Math.min(total, b.resolved)) : null;
  /** @type {TimelineSample} */
  const s = [Number(b && b.time) || 0, Number(b && b.killed) || 0, total, resolved];
  if (b && b.kind === 'unite') {
    let left = null;
    try { left = uniteLeft(b); } catch { left = null; }
    if (left) s.push(left);
  }
  return s;
}

/**
 * A server-run battle stepped to its end, in one go or in wall-clock-bounded slices (a low-power host must not stall
 * its event loop for the ~0.1–1 s a whole battle takes, several times at once when bots fight): `run(budgetMs)` steps
 * until the battle ends (→ true) or the budget is used (→ false; checked every 16 ticks). `timeline` grows while it
 * runs (timelineSample: [gt, killed, total, resolved(left)] every TIMELINE_EVERY game seconds, then the final state);
 * `output()` once done gives `{ battle, result, timeline, crashed }`. A throwing battle is force-ended, then replaced by
 * a DeadBattle; the run is bounded by HARD_CAP_SECONDS.
 */
export class HeadlessJob {
  /**
   * @param {any} battle a Battle, or a DeadBattle (it answers like one)
   * @param {{ onError?: ((e: unknown) => void) | null, players?: string[] }} [opts]
   */
  constructor(battle, { onError = null, players = [] } = {}) {
    this.battle = battle;
    this.onError = onError;
    this.players = players;
    this.timeline = [timelineSample(battle)];
    this.every = Math.max(1, Math.round(TIMELINE_EVERY / TICK));
    this.cap = Math.ceil(HARD_CAP_SECONDS / TICK);
    this.n = 0;
    this.crashed = false;
    this.done = false;
    this._out = null;
  }

  run(budgetMs = Infinity, now = perfNow) {
    if (this.done) return true;
    const timed = Number.isFinite(budgetMs);
    const t0 = timed ? now() : 0;
    let b = this.battle;
    try {
      let k = 0;
      while (!b.finished && this.n < this.cap) {
        b.step();
        this.n++;
        k++;
        if (this.n % this.every === 0) this.timeline.push(timelineSample(b));
        if (timed && (k & 15) === 0 && !b.finished && now() - t0 >= budgetMs) return false;
      }
      if (!b.finished) b.forceEnd('timeout');
    } catch (e) {
      this.crashed = true;
      if (this.onError) this.onError(e);
      try { b.forceEnd('timeout'); } catch { /* replaced below */ }
      if (!b.finished) b = this.battle = new DeadBattle({ fieldId: b.fieldId, kind: b.kind, players: this.players.map((playerId) => ({ playerId })) }, 'forced');
    }
    this._finish();
    return true;
  }

  _finish() {
    const b = this.battle;
    let result = null;
    try { result = b.result(); } catch (e) { if (this.onError) this.onError(e); }
    if (!result || typeof result !== 'object' || !result.perPlayer) {
      /** @type {Record<string, ReturnType<typeof emptyPerPlayer>>} */
      const perPlayer = {};
      for (const pid of this.players) perPlayer[pid] = emptyPerPlayer();
      result = { time: Number(b.time) || 0, reason: 'forced', perPlayer, killed: 0, total: 0, errors: 1, synthetic: true };
    }
    this.timeline.push(timelineSample(b));
    this.done = true;
    this._out = { battle: b, result, timeline: this.timeline, crashed: this.crashed };
  }

  output() { return this._out; }
}

/**
 * Step a battle to its end right now (HeadlessJob in one go). Returns `{ battle, result, timeline, crashed }`.
 * @param {any} battle a Battle, or a DeadBattle (it answers like one)
 * @param {ConstructorParameters<typeof HeadlessJob>[1]} [opts]
 */
export function runHeadless(battle, opts = {}) {
  const job = new HeadlessJob(battle, opts);
  job.run(Infinity);
  return job.output();
}

/**
 * Timeline sample at game time `gt`: [gt, killed, total, resolved(left)] of the last sample ≤ gt.
 * @param {TimelineSample[] | null | undefined} timeline @param {number} gt @returns {TimelineSample}
 */
export function timelineAt(timeline, gt) {
  if (!Array.isArray(timeline) || !timeline.length) return [0, 0, 0, null];
  let lo = 0, hi = timeline.length - 1;
  if (gt >= timeline[hi][0]) return timeline[hi];
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (timeline[mid][0] <= gt) lo = mid; else hi = mid - 1;
  }
  return timeline[lo];
}

/**
 * A battle HeadlessPacer paces: its callbacks, and skipTicks / skipBudget / skipped while a sliced fast-forward is in progress.
 * @typedef {{ battle: any, onDone: Function, onTick?: Function, done?: boolean, skipTicks?: number|null,
 *   skipBudget?: number, skipped?: number }} PacerEntry
 */
/**
 * Real-time pacing of server-run battles without snapshots (DESIGN §14: boss fields that share the pool while other
 * fields run on clients). `add({ battle, onDone(entry), onTick?(entry) })`; `skipTo(entry, gt)` fast-forwards a newly
 * added battle silently (takeover). Same accumulator / cap rules as FieldRunner.
 */
export class HeadlessPacer {
  /** @param {import('./Match.js').Match} m */
  constructor(m) {
    this.m = m;
    /**
     * skipTicks / skipBudget / skipped: a sliced fast-forward in progress (skipTo with a budget)
     * @type {Set<PacerEntry>}
     */
    this.entries = new Set();
    this.interval = null;
    this.acc = 0;
    this.last = 0;
    this.stopped = false;
  }

  /** @param {PacerEntry} entry */
  add(entry) {
    if (this.stopped || !entry || !entry.battle) return entry;
    this.entries.add(entry);
    if (!this.interval) {
      this.last = this.m.sched.now();
      this.acc = 0;
      this.interval = this.m.sched.setInterval(() => this.m.guardTimed('boss-battle', () => this._pump()), INTERVAL_MS);
    }
    return entry;
  }

  /**
   * Fast-forward an entry's battle silently until its game time reaches `gt` (bounded). `budgetTicks` (default: all at
   * once) spreads it over the pacing intervals instead — at most that many extra ticks per interval on top of the
   * normal pacing — so a takeover late in a boss fight never stalls the host's event loop.
   * @param {PacerEntry} entry @param {number} gt @param {{ budgetTicks?: number }} [opts]
   */
  skipTo(entry, gt, { budgetTicks = Infinity } = {}) {
    const cap = Math.ceil(Math.min(Number(gt) || 0, HARD_CAP_SECONDS) / TICK);
    if (Number.isFinite(budgetTicks) && budgetTicks > 0) {
      entry.skipTicks = cap;
      entry.skipBudget = Math.max(1, Math.floor(budgetTicks));
      entry.skipped = 0;
      return;
    }
    this._skip(entry, cap, Infinity);
  }

  /** Silent steps toward `cap` ticks (at most `max`); returns the steps taken. @param {PacerEntry} entry @param {number} cap @param {number} max */
  _skip(entry, cap, max) {
    const b = entry.battle;
    let k = 0;
    try {
      while (!b.finished && b.tickCount < cap && k < max) { b.step(); k++; }
    } catch (e) {
      this.m.reportError('pacer skip', e);
      try { b.forceEnd('timeout'); } catch { /* ignore */ }
    }
    try { b.drainEvents?.(); } catch { /* ignore */ }
    if (b.finished) this._finish(entry);
    return k;
  }

  /** @param {PacerEntry} entry */
  remove(entry) { this.entries.delete(entry); if (!this.entries.size) this._clear(); }

  stop() { this.stopped = true; this._clear(); this.entries.clear(); }

  _clear() { if (this.interval) { this.m.sched.clearInterval(this.interval); this.interval = null; } }

  _pump() {
    if (this.stopped) return;
    const now = this.m.sched.now();
    const dt = Math.max(0, now - this.last);
    this.last = now;
    if (this.m.paused) return; // solo pause (Match.setPause): the field clock stands still
    const speed = Number.isFinite(this.m.gameSpeed) && this.m.gameSpeed > 0 ? this.m.gameSpeed : GAME_SPEED;
    this.acc += (dt / 1000) * speed;
    const cap = maxTicksPerInterval(speed);
    let n = Math.floor(this.acc / TICK + 1e-9);
    if (n > cap) { n = cap; this.acc = 0; } else this.acc -= n * TICK;
    for (const e of [...this.entries]) {
      if (this.stopped) break;
      if (e.done) continue;
      const b = e.battle;
      if (e.skipTicks != null) {
        // sliced fast-forward (takeover): the field clock keeps running, so the target moves with the pacing
        e.skipTicks += n;
        // skipTo sets skipBudget and skipped together with skipTicks
        /** @type {number} */ (e.skipped) += this._skip(e, e.skipTicks, /** @type {number} */ (e.skipBudget) + n);
        if (e.done) continue;
        if (b.tickCount >= e.skipTicks) e.skipTicks = null;
        if (e.onTick) { try { e.onTick(e); } catch (err) { this.m.reportError('pacer onTick', err); } }
        continue;
      }
      for (let i = 0; i < n && !b.finished; i++) {
        try { b.step(); } catch (err) {
          this.m.reportError('pacer step', err);
          try { b.forceEnd('timeout'); } catch { /* ignore */ }
          break;
        }
        if (b.time >= HARD_CAP_SECONDS) { try { b.forceEnd('timeout'); } catch { /* ignore */ } }
      }
      if (e.onTick) { try { e.onTick(e); } catch (err) { this.m.reportError('pacer onTick', err); } }
      if (b.finished) this._finish(e);
    }
  }

  /** @param {PacerEntry} e */
  _finish(e) {
    if (e.done) return;
    e.done = true;
    this.entries.delete(e);
    if (!this.entries.size) this._clear();
    try { e.onDone(e); } catch (err) { this.m.reportError('pacer onDone', err); }
  }
}

/**
 * Synthetic per-player results of a field whose client never reported (boss fields only; no LP relevance).
 * @param {string[]} players @param {{ bossBy?: Record<string, number>, time?: number }} [opts]
 */
export function syntheticResult(players, { bossBy = {}, time = 0 } = {}) {
  /** @type {Record<string, ReturnType<typeof emptyPerPlayer>>} */
  const perPlayer = {};
  for (const pid of players) perPlayer[pid] = { ...emptyPerPlayer(), bossDamage: Math.max(0, Number(bossBy[pid]) || 0) };
  return { time, reason: 'forced', perPlayer, killed: 0, total: 0, errors: 0, synthetic: true };
}
