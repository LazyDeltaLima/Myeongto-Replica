// Local patch, server side: the settlement screen's 피드백 보내기 (feedback) inbox. A player who just finished a match
// sends a bug report or a suggestion (fb.send, shared/protocol.js); this server keeps it as one JSON file in
// SP_FEEDBACK_DIR/inbox/ for the operator to pull and triage. Nothing is posted anywhere from here: with
// SP_FEEDBACK_REPO (`owner/name`) set, server/feedback-relay.js — a separate process, the one with network access — posts
// each report the player sent as public as an issue of that repository (stage 2, maintainer decision 2026-10-09: every report,
// automatically). Called from server/local-patch.js (onMessage, onMatchEnd, welcomeInfo — one line each).
//
//   fb.send { id, kind: 'bug' | 'idea' | 'other', text, diag?, battles?, match?, public? }
//     id       8 lower-case letters / digits, made by the client — the receipt number it shows (FB-<date>-<id>)
//     text     what the player wrote (≤ FEEDBACK_TEXT_MAX code points after cleaning; newlines kept)
//     diag     public/js/diag.js diagnosticsText: version, browser, the client's error log (names already replaced)
//     battles  this match's battles as the browser received them (b.start payloads, names replaced), gzip + base64
//     match    the battleId prefix of those battles (`<seed36>[-<matchNo36>]`), to tell matches apart
//     public   true when the window told the player the text and diagnostics become a public issue (welcome
//              `feedbackIssues`); stored as `public` only while SP_FEEDBACK_REPO is set — the relay posts nothing else,
//              so a report sent under the stage-1 notice (「only the developers see it」) never becomes public
//
// Who may send: a human seat (or spectator) of a match that ended on this server within RECENT_MS (onMatchEnd marks them),
// or the seat of a console match still running (콘솔 모드's 「✎ 제보」, server/local-patch.js liveConsoleFeedback), at most
// PER_MATCH reports per match, PER_ADDR per address and GLOBAL in all per day (in memory; a restart forgets them).
// What is stored besides the player's fields: the time, the server's versions, the match's [stats] record without names
// (server/local-stats.js — room code + match number tie it to the container log) and the sender's address as a keyed
// hash (HMAC-SHA256 with a random key kept in the inbox directory, first 16 hex): the same sender's reports group
// together; a console match's report also keeps its console log (`console`: the commands with their rounds,
// server/local-console.js) —
// the address itself is never written (maintainer decision 2026-10-09). Files older than KEEP_DAYS (90) are
// deleted (on start and every few hours); the pull removes what it copied.
//
// Off (fb.send → BAD_MSG, no `feedback` in welcome, the client shows no button) unless SP_FEEDBACK_DIR is set.
// Welcome carries `feedbackIssues` (the repository's issue list) while SP_FEEDBACK_REPO is set too.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { ERR, APP_VERSION, localVersion } from '../shared/constants.js';
import { FEEDBACK_KINDS, FEEDBACK_TEXT_MAX } from '../shared/feedback.js';
import { matchStats } from './local-stats.js';
import { buildTag } from './http/buildTag.js';
import { asError } from './log.js';
import { OK, fail } from './reply.js';
import { LONE_SURROGATE_RE, STRIP_KEEP_LINES_RE } from './text.js';

export const RECENT_MS = 60 * 60_000;
export const PER_MATCH = 3;
export const PER_ADDR = 10;
export const GLOBAL = 200;
export const DAY_MS = 24 * 60 * 60_000;
export const KEEP_DAYS = 90;
/** the console log entries a report keeps (the latest) */
export const CONSOLE_LOG_KEEP = 300;
const PRUNE_EVERY_MS = 6 * 60 * 60_000;
/** The unpacked battles may be at most this large (zlib maxOutputLength: a gzip bomb stops here). */
export const BATTLES_MAX_BYTES = 4 * 1024 * 1024;
export const BATTLES_MAX = 40;

/** `owner/name` of a GitHub repository. */
export const REPO_RE = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/;

/**
 * The player's text as stored: CRLF → LF, control characters out, at most two blank lines in a row, trimmed, cut to
 * `max` code points; null when nothing is left.
 * @param {unknown} raw @param {number} [max]
 */
export function cleanFeedbackText(raw, max = FEEDBACK_TEXT_MAX) {
  if (typeof raw !== 'string') return null;
  let s = raw.replace(/\r\n?/g, '\n').replace(STRIP_KEEP_LINES_RE, '').replace(LONE_SURROGATE_RE, '');
  s = s.replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim();
  const cps = [...s];
  if (cps.length > max) s = cps.slice(0, max).join('').trimEnd();
  return s ? s : null;
}

/** `YYYYMMDD` (UTC) of an epoch ms. @param {number} ms */
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');

/**
 * Unpack the battles field (base64 gzip of a JSON array): the array, or { error } saying why it was dropped.
 * @param {string} b64
 */
export function unpackBattles(b64) {
  try {
    const raw = zlib.gunzipSync(Buffer.from(b64, 'base64'), { maxOutputLength: BATTLES_MAX_BYTES });
    const list = JSON.parse(raw.toString('utf8'));
    if (!Array.isArray(list)) return { error: 'not an array' };
    return { list: list.slice(-BATTLES_MAX) };
  } catch (e) {
    return { error: String(asError(e).code || asError(e).message || e).slice(0, 80) };
  }
}

export class FeedbackInbox {
  /**
   * @param {{ dir?: string|null, now?: () => number, log?: { info: Function, warn: Function, error: Function },
   *   limits?: { recentMs?: number, perMatch?: number, perAddr?: number, global?: number }, repo?: string|null }} [opts]
   */
  constructor({ dir = null, now = Date.now, log = console, limits = {}, repo = null } = {}) {
    this.dir = dir ? path.resolve(dir) : null;
    /** `owner/name` the relay posts public reports to (SP_FEEDBACK_REPO), or null: reports stay on this server */
    this.repo = typeof repo === 'string' && REPO_RE.test(repo) ? repo : null;
    this.now = now;
    this.log = log;
    this.limits = { recentMs: RECENT_MS, perMatch: PER_MATCH, perAddr: PER_ADDR, global: GLOBAL, ...limits };
    /** playerId → { at, key, stats, console } of the match it just finished */
    this.recent = new Map();
    /** @type {Map<string, { n: number, at: number }>} match key → reports taken, the last one's time */
    this.perMatch = new Map();
    /** @type {Map<string, number[]>} address → send times in the last day */
    this.perAddr = new Map();
    /** @type {number[]} */
    this.sent = [];
    this.key = null;
    this.pruneTimer = null;
    if (this.dir) {
      try {
        fs.mkdirSync(this.inbox, { recursive: true });
        this.key = this.loadKey();
        this.prune();
        this.pruneTimer = setInterval(() => this.prune(), PRUNE_EVERY_MS);
        this.pruneTimer.unref?.();
      } catch (e) {
        this.log.error(`[feedback] inbox ${this.dir} unusable, feedback off: ${asError(e).message || e}`);
        this.dir = null;
      }
    }
  }

  /**
   * The inbox of SP_FEEDBACK_DIR (off when unset); SP_FEEDBACK_REPO names the repository the relay posts to.
   * @param {NodeJS.ProcessEnv} [env] @param {{ info: Function, warn: Function, error: Function }} [log]
   */
  static fromEnv(env = process.env, log = console) {
    const dir = typeof env.SP_FEEDBACK_DIR === 'string' && env.SP_FEEDBACK_DIR.trim() ? env.SP_FEEDBACK_DIR.trim() : null;
    const repo = typeof env.SP_FEEDBACK_REPO === 'string' ? env.SP_FEEDBACK_REPO.trim() : '';
    if (dir && repo && !REPO_RE.test(repo)) log.warn(`[feedback] SP_FEEDBACK_REPO ${JSON.stringify(repo.slice(0, 80))} is not owner/name — reports stay on this server`);
    return new FeedbackInbox({ dir, log, repo: repo || null });
  }

  get enabled() { return !!this.dir; }
  get inbox() { return path.join(/** @type {string} */ (this.dir), 'inbox'); }

  /** The address hash key: SP_FEEDBACK_DIR/.key (32 random bytes, made on first use, mode 0600). */
  loadKey() {
    const file = path.join(/** @type {string} */ (this.dir), '.key');
    try { return fs.readFileSync(file); } catch (e) { if (asError(e).code !== 'ENOENT') throw e; }
    const key = crypto.randomBytes(32);
    fs.writeFileSync(file, key, { mode: 0o600, flag: 'wx' });
    return key;
  }

  /** @param {string|null|undefined} addr */
  addrHash(addr) {
    if (!addr || !this.key) return null;
    return crypto.createHmac('sha256', this.key).update(String(addr)).digest('hex').slice(0, 16);
  }

  /** Delete inbox files older than KEEP_DAYS, and forget the matches and addresses without a report in the last day. */
  prune() {
    if (!this.dir) return;
    const now = this.now();
    for (const [key, m] of this.perMatch) if (now - m.at >= DAY_MS) this.perMatch.delete(key);
    for (const [addr, times] of this.perAddr) if (times.every((t) => now - t >= DAY_MS)) this.perAddr.delete(addr);
    const cutoff = now - KEEP_DAYS * DAY_MS;
    let names;
    try { names = fs.readdirSync(this.inbox); } catch { return; }
    for (const name of names) {
      if (!/^FB-.*\.json$/.test(name)) continue;
      const file = path.join(this.inbox, name);
      try { if (fs.statSync(file).mtimeMs < cutoff) fs.unlinkSync(file); } catch { /* gone meanwhile */ }
    }
  }

  stop() { if (this.pruneTimer) clearInterval(this.pruneTimer); this.pruneTimer = null; }

  /**
   * A match ended (local-patch.js onMatchEnd): its human seats may send feedback for RECENT_MS.
   * @param {import('./lobby.js').Room | null | undefined} room
   */
  noteMatchEnd(room) {
    if (!this.dir || !room) return;
    const at = this.now();
    let stats = null;
    try {
      const rec = matchStats(room, room.lastSummary);
      if (rec) stats = { ...rec, players: (rec.players || []).map(({ name, ...p }) => p) };
    } catch { /* the report goes without it */ }
    const key = `${room.code}#${room.matchCount}`;
    const log = Array.isArray(room.lastSummary?.console?.log) ? room.lastSummary.console.log : null;
    for (const s of [...(room.seats || []), ...(room.spectators || [])]) {
      if (s && !s.isBot && !s.left && s.playerId) this.recent.set(s.playerId, { at, key, stats, console: log });
    }
    for (const [id, r] of this.recent) if (at - r.at > this.limits.recentMs) this.recent.delete(id);
  }

  /** The repository's issue list while reports are posted there, else null. */
  get issuesUrl() { return this.dir && this.repo ? `https://github.com/${this.repo}/issues` : null; }

  /** Extra welcome fields: `feedback: true` while the inbox is on, `feedbackIssues` while reports become public issues. */
  welcomeInfo() {
    if (!this.dir) return null;
    return this.repo ? { feedback: true, feedbackIssues: this.issuesUrl } : { feedback: true };
  }

  /**
   * fb.send from `session` (validated by shared/protocol.js): stored, or refused. `live` = the sender's console match still
   * running ({ key, console }, server/local-patch.js liveConsoleFeedback), else null: a finished match is needed.
   * @param {{ playerId: string, addr?: string|null }} session
   * @param {{ id?: unknown, kind?: unknown, text?: unknown, diag?: unknown, battles?: unknown, match?: unknown, public?: unknown }} msg
   * @param {{ key: string, console: unknown[] } | null} [live]
   */
  submit(session, msg, live = null) {
    if (!this.dir) return fail(ERR.BAD_MSG, 'feedback off');
    const now = this.now();
    const recent = this.recent.get(session.playerId);
    const r = live ? { at: now, key: live.key, stats: null, console: live.console } : recent;
    if (!r || now - r.at > this.limits.recentMs) return fail(ERR.WRONG_PHASE, 'no finished match');
    if (!/** @type {readonly unknown[]} */ (FEEDBACK_KINDS).includes(msg.kind)) return fail(ERR.BAD_MSG, 'kind');
    const text = cleanFeedbackText(msg.text);
    if (!text) return fail(ERR.BAD_MSG, 'empty text');
    const taken = this.perMatch.get(r.key)?.n ?? 0;
    if (taken >= this.limits.perMatch) return fail(ERR.RATE, 'per match');
    const addr = session.addr || '?';
    const times = (this.perAddr.get(addr) || []).filter((t) => now - t < DAY_MS);
    if (times.length >= this.limits.perAddr) return fail(ERR.RATE, 'per address');
    this.sent = this.sent.filter((t) => now - t < DAY_MS);
    if (this.sent.length >= this.limits.global) return fail(ERR.RATE, 'per day');

    const id = `FB-${dayOf(now)}-${msg.id}`;
    const file = path.join(this.inbox, `${id}.json`);
    let battles = null, battlesError = null;
    if (typeof msg.battles === 'string' && msg.battles) {
      const u = unpackBattles(msg.battles);
      if (u.list) battles = u.list; else battlesError = u.error;
    }
    const rec = {
      v: 1, id, at: new Date(now).toISOString(), kind: msg.kind, text,
      app: APP_VERSION, local: localVersion(), build: safeBuildTag(),
      sender: this.addrHash(session.addr), match: typeof msg.match === 'string' ? msg.match : null,
      stats: r.stats,
      ...(Array.isArray(r.console) ? { console: r.console.slice(-CONSOLE_LOG_KEEP) } : {}),
      diag: typeof msg.diag === 'string' && msg.diag ? msg.diag : null,
      battles, ...(battlesError ? { battlesError } : {}),
      public: !!this.repo && msg.public === true,
    };
    try {
      fs.writeFileSync(file, JSON.stringify(rec), { flag: 'wx', mode: 0o640 });
    } catch (e) {
      if (asError(e).code === 'EEXIST') return fail(ERR.ALREADY, 'id taken');
      this.log.error(`[feedback] ${id} not written: ${asError(e).message || e}`);
      return fail(ERR.INTERNAL);
    }
    this.perMatch.set(r.key, { n: taken + 1, at: now });
    times.push(now);
    this.perAddr.set(addr, times);
    this.sent.push(now);
    this.log.info(`[feedback] ${id} ${msg.kind} ${r.key}${battles ? ` battles ${battles.length}` : ''}${rec.public ? ' public' : ''}`);
    return OK;
  }
}

function safeBuildTag() { try { return buildTag() || null; } catch { return null; } }
