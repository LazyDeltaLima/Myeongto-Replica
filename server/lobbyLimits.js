// server/lobbyLimits.js — the lobby's per-network limits (server/lobby.js header): the room.join rate and the
// refusal log. Lobby.joinRefused / limitWarn delegate here; `now`, `log` and the options are read from the lobby.
/** @import { Lobby } from './lobby.js' */
/** @typedef {import('./net.js').Session} Session */

export class NetworkLimits {
  /** @param {Lobby} lobby */
  constructor(lobby) {
    this.lobby = lobby;
    /** per-network limit warnings: at most one log line per 10 s (the rest are counted) */
    this.limitLog = { at: -Infinity, suppressed: 0 };
    /** @type {Map<string, number[]>} room.join times per client network (header: per-network limits) */
    this.joinLog = new Map();
  }

  /** The per-network room.join limit (header): true when this join is one too many. @param {Session} session */
  joinRefused(session) {
    const key = session.limitKey || null;
    const max = this.lobby.opts.joinRateMax;
    if (!key || !(max > 0)) return false;
    const now = this.lobby.now();
    const since = now - this.lobby.opts.joinRateWindowMs;
    const times = (this.joinLog.get(key) ?? []).filter((t) => t > since);
    if (times.length >= max) {
      this.joinLog.set(key, times);
      this.lobby.limitWarn(`join limit (${max} / ${this.lobby.opts.joinRateWindowMs / 1000} s) reached for ${session.addr}`);
      return true;
    }
    times.push(now);
    this.joinLog.set(key, times);
    if (this.joinLog.size > 4096) for (const [k, v] of this.joinLog) if (!v.length || v[v.length - 1] <= since) this.joinLog.delete(k);
    return false;
  }

  /** Log a per-network limit refusal without letting a refusal loop flood the log. @param {string} text */
  limitWarn(text) {
    const now = this.lobby.now();
    if (now - this.limitLog.at < 10_000) { this.limitLog.suppressed++; return; }
    const more = this.limitLog.suppressed ? ` (+${this.limitLog.suppressed} similar refusals)` : '';
    this.limitLog.at = now;
    this.limitLog.suppressed = 0;
    this.lobby.log.warn(`[lobby] ${text}${more}`);
  }
}
