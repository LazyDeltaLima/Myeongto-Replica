// server/loop-lag.js — a log line for the moments this process's event loop stood still, and what it was computing then.
//
// Everything of the server runs on one event loop: a `pong` (the ping number on the player's screen) waits for the
// battles the server simulates (AI seats, takeovers, verification). Those are cut into slices of 8 ms per job, so
// several jobs at once still add up. The line says how long the loop was late and which rooms' work filled that time:
//
//   [lag] {"max":62,"s":3,"cpu":139,"work":{"bot-rehearsal":{"ms":1900,"rooms":["ABCD"]}},"other":410}
//     max    the longest delay of a due timer, ms (what a ping waits on top of the network)
//     s      how many seconds in a row had a delay past the threshold; one line covers them all (at most EPISODE_MAX_S)
//     cpu    the process's CPU over those seconds in % of one core, V8's helper threads included
//     work   the match timers' synchronous time by kind (Match.later's `kind`; `match` = everything not named)
//     other  the loop's busy time outside match timers, ms: messages, HTTP, building the views they send
//
// SP_LAG_LOG_MS sets the threshold (default 30, 0 = off). The state is module-level because the event loop is one per
// process; with no monitor running timeWork only calls its function.

import { performance } from 'node:perf_hooks';

const DEFAULT_THRESHOLD_MS = 30;
const SAMPLE_MS = 20;
const WINDOW_MS = 1000;
const EPISODE_MAX_S = 30;
/** Rooms named per kind of work. */
const ROOMS_MAX = 8;

/** Synchronous time by kind of work. @typedef {Map<string, { ms: number, rooms: Set<string> }>} WorkMap */

/** @type {LagMonitor | null} the running monitor */
let active = null;

/** The delay in ms from which a second is logged (0 = no log). @param {Record<string, string | undefined>} [env] */
export function lagThreshold(env = process.env) {
  if (env.SP_LAG_LOG_MS == null || env.SP_LAG_LOG_MS === '') return DEFAULT_THRESHOLD_MS;
  const n = Number(env.SP_LAG_LOG_MS);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Run a match timer's callback and count its time for the running monitor.
 * @param {string} kind @param {string} room @param {() => void} fn
 */
export function timeWork(kind, room, fn) {
  const monitor = active;
  if (!monitor) { fn(); return; }
  const t0 = performance.now();
  try { fn(); } finally { addWork(monitor.work, kind, performance.now() - t0, [room]); }
}

/** @param {WorkMap} map @param {string} kind @param {number} ms @param {Iterable<string>} rooms */
function addWork(map, kind, ms, rooms) {
  let w = map.get(kind);
  if (!w) map.set(kind, w = { ms: 0, rooms: new Set() });
  w.ms += ms;
  for (const r of rooms) if (w.rooms.size < ROOMS_MAX) w.rooms.add(r);
}

export class LagMonitor {
  /**
   * @param {{ log: { info: (...a: unknown[]) => void }, thresholdMs?: number, now?: () => number,
   *           busyMs?: () => number, cpuMs?: () => number }} opts
   *   busyMs / cpuMs: running totals of the loop's active time and of the process's CPU time
   */
  constructor({
    log, thresholdMs = lagThreshold(), now = () => performance.now(),
    busyMs = () => performance.eventLoopUtilization().active,
    cpuMs = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; },
  }) {
    this.log = log;
    this.thresholdMs = thresholdMs;
    this.now = now;
    this.busyMs = busyMs;
    this.cpuMs = cpuMs;
    /** @type {WorkMap} this window's work (timeWork writes it) */
    this.work = new Map();
    /** @type {{ max: number, ms: number, busy: number, cpu: number, work: WorkMap } | null} the late seconds not logged yet */
    this.episode = null;
    /** @type {NodeJS.Timeout | null} */
    this.timer = null;
    this.last = 0;
    this.max = 0;
    this.from = { t: 0, busy: 0, cpu: 0 };
  }

  start() {
    if (this.timer || !(this.thresholdMs > 0)) return;
    this.last = this.now();
    this.from = { t: this.last, busy: this.busyMs(), cpu: this.cpuMs() };
    this.timer = setInterval(() => this.sample(), SAMPLE_MS);
    this.timer.unref();
    active = this;
  }

  stop() {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
    if (active === this) active = null;
    this.write();
  }

  /** The sampling timer fired: how late it is, and once a second whether that second is worth a line. */
  sample() {
    const t = this.now();
    this.max = Math.max(this.max, t - this.last - SAMPLE_MS);
    this.last = t;
    if (t - this.from.t < WINDOW_MS) return;
    const to = { t, busy: this.busyMs(), cpu: this.cpuMs() };
    if (this.max >= this.thresholdMs) {
      const e = this.episode ||= { max: 0, ms: 0, busy: 0, cpu: 0, work: new Map() };
      e.max = Math.max(e.max, this.max);
      e.ms += to.t - this.from.t;
      e.busy += to.busy - this.from.busy;
      e.cpu += to.cpu - this.from.cpu;
      for (const [kind, w] of this.work) addWork(e.work, kind, w.ms, w.rooms);
      if (e.ms >= EPISODE_MAX_S * 1000) this.write();
    } else this.write();
    this.from = to;
    this.max = 0;
    this.work = new Map();
  }

  write() {
    const e = this.episode;
    if (!e) return;
    this.episode = null;
    /** @type {Record<string, { ms: number, rooms: string[] }>} */
    const work = {};
    let known = 0;
    for (const [kind, w] of [...e.work].sort((a, b) => b[1].ms - a[1].ms)) {
      known += w.ms;
      if (w.ms >= 1) work[kind] = { ms: Math.round(w.ms), rooms: [...w.rooms] };
    }
    this.log.info(`[lag] ${JSON.stringify({
      max: Math.round(e.max), s: Math.round(e.ms / 1000), cpu: Math.round((e.cpu / e.ms) * 100),
      work, other: Math.max(0, Math.round(e.busy - known)),
    })}`);
  }
}
