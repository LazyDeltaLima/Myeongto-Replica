// Local patch, server side: the moderation of a deployed server — chat bans (maintainer decisions 2026-11-18), browser and
// IP bans (2026-12-23). Rules and reasons: docs/rules/ui.md 「채팅 차단」, 「브라우저 밴과 IP 밴」.
//
// Browser id. A browser keeps one id across visits: the server issues `<id>.<issued>.<mac>` (16 hex digits, the issue time
// in base 36, a keyed MAC over both) in `welcome.bid`, the page keeps it in localStorage and sends it back in every
// `hello.bid` (public/js/net.js). A value this server did not sign — or none — gets a fresh id. The id names a browser
// profile, not a person: a private window, cleared site data or another browser is a new id (the maintainer accepted that,
// 2026-11-18). The MAC lets the server trust the issue time without keeping every id it ever issued.
//
// Log lines (the operator's search material; the deployed server keeps them for 15 days, maintainer decision 2026-11-18,
// the maintainer's notes):
//   [id] <playerId> b=<id> net=<network key|local> <name>                   a socket's first hello (and a name change)
//   [room] <room> <playerId> b=<id> net=<network key|local> <event> <name>  a human entered a co-op room: created, joined,
//                                                                           spectating, reserved (took a reserved seat),
//                                                                           matched (seated by matchmaking)
//   [chat] <room> <playerId> b=<id> <name>[ (spectator)][ (muted:ban|net)]: <text>   every chat line (names and text JSON-quoted)
//   [mod] …                                                                 bans loaded, a muted browser seen on a network,
//                                                                           a refused hello, a banned session disconnected
//
// The ban list: <ban folder>/bans.json (SP_BAN_DIR; unset: SP_MODERATION_DIR). The operator's tools write it, this server
// only reads it, again whenever it changed (every POLL_MS):
//   { "bans": [ { "kind"?: "chat" (default) | "browser", "id": "<16 hex>", "at": <ms>, "until"?: <ms>, "nets"?: { "<network key>": <ms last seen> } }
//             | { "kind": "ip", "net": "<network key>", "at": <ms>, "until"?: <ms> } ],
//     "allow": [ "<16 hex>", … ], "shared"?: [ "<IPv4 CIDR>", … ] }        (no "until" = permanent; other fields are the tools')
// Where this server itself sees a banned browser goes into <dir>/ban-nets.json ({ "<id>": { "<network key>": <ms> } }), so
// that the list has one writer side. Both deploy slots share both folders.
//
// Browser ban and IP ban (maintainer decisions 2026-12-23): `blocked` refuses the hello — no rooms, no solo runs — and
// net.js checkBlocks disconnects the sessions already open once the list changed. A browser ban names a browser id, an IP
// ban a network key (everyone on it; an id in `allow` passes). The player is told until when, never which of the two it was
// nor why (net.js CLOSE.BANNED). A browser ban has the network follow-up below, as a chat ban.
//
// Chat ban: a banned browser's chat lines are shadowed (server/local-patch.js chat): its sender sees them as sent, nobody else gets
// them. This kind covers chat only: the player still joins rooms and plays.
// Network follow-up: a banned browser seen on a network key (net.js clientAddress: the IPv4 address or the IPv6 /64) records
// the key with the time. A browser id issued after the ban that chats from such a key within NET_TTL_MS of the last
// sighting is shadowed too ('net', logged as [mod] so the operator may ban it for good or allow it): a fresh id on the
// banned browser's own network is most likely the same person after clearing the site data. Browsers whose id predates the
// ban — everyone else behind a shared carrier address (CGNAT) — are never touched, and the key expires a day after the
// last sighting, because a mobile address passes to other subscribers. `allow` exempts an id from this follow-up.
// Shared addresses (maintainer decisions 2026-11-18): the follow-up would also catch a stranger arriving first after the
// ban at an address many people share (an internet cafe, an office, a carrier's CGNAT address), so it is skipped on an IPv4
// key that is shared — one where this server saw more than SHARED_IDS different browser ids in the last NET_TTL_MS
// (counted in memory at `identify`, banned ids left out; each deploy slot counts its own, which only errs toward
// following up), one in a carrier's mobile range (MOBILE_V4) or one in the ban file's `shared` list. A banned person who
// clears the site data at such an address is missed (accepted, maintainer decision 2026-11-18: the operator bans the new
// id from the logs). An IPv6 /64 belongs to one subscriber and is never treated as shared.
//
//   moderationOf(lobby)  (server/local-patch.js) the lobby's instance, made on first use from SP_MODERATION_DIR (unset: ids
//                        are still issued with a per-process key, nothing is banned, nothing is written)

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const V4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const isV4 = (/** @type {string} */ s) => V4_RE.test(s);
/** @param {string} s @returns {number} the IPv4 address as an unsigned 32-bit number (NaN when not a valid address) */
function v4Int(s) {
  const m = V4_RE.exec(s);
  if (!m) return NaN;
  const p = m.slice(1).map(Number);
  return p.some((x) => x > 255) ? NaN : ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3];
}
/** '<IPv4>/<0–32>' → { base, mask }, or null. @param {unknown} s */
export function parseCidr(s) {
  const m = typeof s === 'string' ? /^([\d.]+)\/(\d{1,2})$/.exec(s.trim()) : null;
  const ip = m ? v4Int(m[1]) : NaN;
  const bits = m ? Number(m[2]) : NaN;
  if (!Number.isFinite(ip) || !(bits >= 0 && bits <= 32)) return null;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return { base: (ip & mask) >>> 0, mask };
}
const inRange = (/** @type {number} */ ip, /** @type {{ base: number, mask: number }} */ r) => Number.isFinite(ip) && ((ip & r.mask) >>> 0) === r.base;

export const NET_TTL_MS = 24 * 3600_000;
/** With net.js blockCheckMs a change reaches the open sessions within 10 s (what the operator's page promises). */
export const POLL_MS = 5_000;
/** An IPv4 key with more than this many browser ids in NET_TTL_MS is a shared address (maintainer decision 2026-11-18). */
export const SHARED_IDS = 3;
/**
 * Korean carriers' mobile (cellular) IPv4 ranges, always shared addresses (CGNAT; maintainer decision 2026-11-18). Source:
 * namu.wiki 「통신사 IP」 §3 「목록」 (revision of 2026-11-09), each block's holder checked in the KRNIC WHOIS on 2026-11-18.
 * SK Telecom runs no home broadband (that is SK Broadband), so its blocks are all taken; KT's and LG U+'s allocations mix
 * mobile and home lines, so only the blocks the list names as mobile data are taken, and 125.188/16 (WHOIS: LG POWERCOMM
 * Xpeed, a home line), 61.43/16 (3G, ended) and 211.235/16 (no WHOIS record) are left out. A wrong entry only skips the
 * follow-up there; it never mutes anyone. More ranges go into the ban file's `shared` list without a deploy.
 */
export const MOBILE_V4 = Object.freeze([
  // SK Telecom: LTE / 5G, 3G, and the roaming range
  '27.160.0.0/12', '27.176.0.0/13', '223.32.0.0/11',
  '203.226.192.0/19', '203.226.224.0/20', '203.226.240.0/21', '203.226.248.0/22', '203.226.252.0/24',
  '211.234.128.0/18', '211.234.192.0/19', '211.234.224.0/20', '211.234.244.0/22', '211.234.248.0/21',
  '42.35.0.0/16', '42.36.0.0/16',
  // KT
  '39.7.0.0/16', '110.70.0.0/16', '118.235.0.0/16', '175.223.0.0/16',
  // LG U+
  '106.101.0.0/16', '106.102.0.0/16', '117.111.0.0/16', '211.36.128.0/19', '211.36.224.0/19',
]);
const MOBILE_RANGES = MOBILE_V4.map((c) => { const r = parseCidr(c); if (!r) throw new Error(`bad range ${c}`); return r; });
/** How often the per-key browser-id counts drop what is past NET_TTL_MS. */
const SWEEP_MS = 10 * 60_000;
/** A known network sighting is written back at most this often (a new key is written at once). */
const NET_WRITE_GAP_MS = 10 * 60_000;
const BAN_FILE = 'bans.json';
const NETS_FILE = 'ban-nets.json';
/** The same refusal (reason, browser, network) is logged at most this often. */
const REFUSED_LOG_GAP_MS = 10 * 60_000;
const ID_RE = /^[0-9a-f]{16}$/;
const BID_RE = /^([0-9a-f]{16})\.([0-9a-z]{1,11})\.([0-9a-f]{16})$/;

/** @typedef {import('./net.js').Session} Session */
/** @typedef {{ kind: 'chat' | 'browser', id: string, at: number, until?: number, nets: Record<string, number> }} BrowserBan */
/** @typedef {{ kind: 'ip', net: string, at: number, until?: number }} IpBan */

export class Moderation {
  /**
   * @param {{ dir?: string|null, banDir?: string|null, log?: any, now?: () => number, key?: Buffer, pollMs?: number }} [opts] banDir: the
   *   ban list's folder (default dir)
   */
  constructor({ dir = null, banDir = null, log = console, now = Date.now, key = undefined, pollMs = POLL_MS } = {}) {
    this.dir = dir;
    this.banDir = banDir || dir;
    this.log = log;
    this.now = now;
    /** @type {BrowserBan[]} */
    this.bans = [];
    /** @type {IpBan[]} */
    this.ipBans = [];
    /** changes with every loaded list (net.js checkBlocks) */
    this.version = 0;
    /** @type {Map<string, number>} refusal → when it was last logged */
    this.refusedLogged = new Map();
    /** @type {Set<string>} */
    this.allow = new Set();
    /** @type {{ base: number, mask: number }[]} the ban file's `shared` ranges */
    this.shared = [];
    /** @type {Map<string, Map<string, number>>} IPv4 key → browser id → last seen (header 「Shared addresses」) */
    this.netIds = new Map();
    /** @type {Set<string>} keys already logged as shared by count */
    this.sharedLogged = new Set();
    this.lastSweep = this.now();
    /** the loaded ban list's and sightings' modification times (-1: not read yet) */
    this.listAt = -1;
    this.netsAt = -1;
    this.pollTimer = null;
    this.key = key || null;
    if (dir) {
      try {
        if (!this.key) this.key = loadKey(dir);
        this.reload();
        this.log.info(`[mod] shared address: more than ${SHARED_IDS} browser ids on an IPv4 key in 24 h, or ${MOBILE_V4.length} carrier mobile ranges`);
        this.pollTimer = setInterval(() => this.reload(), pollMs);
        this.pollTimer.unref?.();
      } catch (/** @type {any} */ e) {
        this.log.error(`[mod] ${dir} unusable, bans off: ${e?.message || e}`);
        this.dir = this.banDir = null;
      }
    }
    if (!this.key) this.key = crypto.randomBytes(32);
  }

  /**
   * From SP_MODERATION_DIR (unset: in-memory key, no bans).
   * @param {NodeJS.ProcessEnv} [env] @param {{ info: Function, warn: Function, error: Function }} [log]
   */
  static fromEnv(env = process.env, log = console) {
    return new Moderation({ dir: env.SP_MODERATION_DIR?.trim() || null, banDir: env.SP_BAN_DIR?.trim() || null, log });
  }

  stop() { if (this.pollTimer) clearInterval(this.pollTimer); this.pollTimer = null; }

  // ---- browser ids ----------------------------------------------------------------------------------

  /** @param {string} id @param {string} issued */
  mac(id, issued) { return crypto.createHmac('sha256', this.key).update(`${id}.${issued}`).digest('hex').slice(0, 16); }

  /**
   * The browser id as the balance log names it (server/local-stats.js): a keyed hash, so that a year of play statistics
   * holds no id of the 15-day chat log. The same browser keeps its value while the key lasts; null without an id.
   * @param {string | null | undefined} id
   */
  statsId(id) { return id ? crypto.createHmac('sha256', this.key).update(`stats:${id}`).digest('hex').slice(0, 12) : null; }

  /** A new signed browser id. @returns {string} */
  issue() {
    const id = crypto.randomBytes(8).toString('hex');
    const issued = this.now().toString(36);
    return `${id}.${issued}.${this.mac(id, issued)}`;
  }

  /** @param {unknown} bid @returns {{ id: string, issuedAt: number } | null} a value this server signed */
  verify(bid) {
    const m = typeof bid === 'string' ? BID_RE.exec(bid) : null;
    if (!m) return null;
    const want = Buffer.from(this.mac(m[1], m[2]));
    if (!crypto.timingSafeEqual(want, Buffer.from(m[3]))) return null;
    const issuedAt = parseInt(m[2], 36);
    return Number.isFinite(issuedAt) ? { id: m[1], issuedAt } : null;
  }

  /**
   * A hello (net.js → Lobby.identify): bind the browser id to the session and log it. Returns the id to send back in
   * `welcome.bid` (the one the page sent when it is valid).
   * @param {Session} session
   * @param {{ bid?: unknown, key?: string|null, repeat?: boolean }} info
   */
  identify(session, { bid, key = null, repeat = false } = {}) {
    let v = this.verify(bid);
    let out = typeof bid === 'string' ? bid : null;
    if (!v) { out = this.issue(); v = /** @type {{ id: string, issuedAt: number }} */ (this.verify(out)); }
    const changed = session.browserId !== v.id || session.loggedName !== session.name || session.loggedKey !== key;
    session.browserId = v.id;
    session.bidIssuedAt = v.issuedAt;
    if (!repeat || changed) {
      this.log.info(`[id] ${session.playerId} b=${v.id} net=${key || 'local'} ${JSON.stringify(session.name)}`);
      session.loggedName = session.name;
      session.loggedKey = key;
    }
    this.seen(session, key);
    this.countId(key, v.id);
    return out;
  }

  // ---- shared addresses -----------------------------------------------------------------------------

  /** Count a browser id on an IPv4 key (header 「Shared addresses」). @param {string | null | undefined} key @param {string} id */
  countId(key, id) {
    if (!key || !isV4(key)) return;
    const now = this.now();
    if (now - this.lastSweep >= SWEEP_MS) this.sweep(now);
    let ids = this.netIds.get(key);
    if (!ids) this.netIds.set(key, (ids = new Map()));
    ids.set(id, now);
    if (!this.sharedLogged.has(key)) {
      const n = this.idCount(key, now);
      if (n > SHARED_IDS) {
        this.sharedLogged.add(key);
        this.log.info(`[mod] shared net=${key}: ${n} browser ids in 24 h (more than ${SHARED_IDS})`);
      }
    }
  }

  /** Browser ids seen on a key in the last NET_TTL_MS, banned ones left out. @param {string} key */
  idCount(key, now = this.now()) {
    let n = 0;
    for (const [id, t] of this.netIds.get(key) || []) if (now - t < NET_TTL_MS && !this.banOf(id)) n++;
    return n;
  }

  /** Drop counts past NET_TTL_MS. */
  sweep(now = this.now()) {
    this.lastSweep = now;
    for (const [key, ids] of this.netIds) {
      for (const [id, t] of ids) if (now - t >= NET_TTL_MS) ids.delete(id);
      if (!ids.size) this.netIds.delete(key);
      if (this.sharedLogged.has(key) && this.idCount(key, now) <= SHARED_IDS) this.sharedLogged.delete(key);
    }
    for (const [at, t] of this.refusedLogged) if (now - t >= REFUSED_LOG_GAP_MS) this.refusedLogged.delete(at);
  }

  /**
   * Why a network key is a shared address: 'mobile' (MOBILE_V4), 'list' (the ban file), 'count' (SHARED_IDS) or null.
   * @param {string | null | undefined} key
   */
  sharedOf(key) {
    if (!key || !isV4(key)) return null;
    const ip = v4Int(key);
    if (MOBILE_RANGES.some((r) => inRange(ip, r))) return 'mobile';
    if (this.shared.some((r) => inRange(ip, r))) return 'list';
    return this.idCount(key) > SHARED_IDS ? 'count' : null;
  }

  // ---- bans -----------------------------------------------------------------------------------------

  /** @param {{ until?: number }} ban */
  active(ban) { return ban.until === undefined || ban.until > this.now(); }

  /** The active ban of a browser id (of one kind, or any), or null. @param {string | null | undefined} id @param {BrowserBan['kind']} [kind] */
  banOf(id, kind) {
    if (!id) return null;
    return this.bans.find((b) => b.id === id && (!kind || b.kind === kind) && this.active(b)) || null;
  }

  /**
   * The ban whose network follow-up catches this browser id (header 「Network follow-up」), or null.
   * @param {BrowserBan['kind']} kind @param {string} id @param {number} issuedAt @param {string} key
   * @param {(ban: BrowserBan, why: string) => void} onShared a shared address kept the follow-up away
   */
  followUp(kind, id, issuedAt, key, onShared) {
    const now = this.now();
    for (const b of this.bans) {
      if (b.kind !== kind || !this.active(b)) continue;
      const last = b.nets[key];
      if (!(Number.isFinite(last) && now - last < NET_TTL_MS && issuedAt > b.at)) continue;
      const shared = this.sharedOf(key);
      if (!shared) return b;
      onShared(b, shared);
    }
    return null;
  }

  /**
   * The browser or IP ban that keeps this browser on this network out, or null.
   * @param {string | null} id null: the page sent no id of ours @param {number} issuedAt @param {string | null | undefined} key
   * @returns {{ ban: BrowserBan | IpBan, why: 'browser' | 'ip' | 'net' } | null}
   */
  blockOf(id, issuedAt, key) {
    const own = this.banOf(id, 'browser');
    if (own) { if (key) this.touch(own, key, this.now()); return { ban: own, why: 'browser' }; }
    if (!key || (id && this.allow.has(id))) return null;
    const ip = this.ipBans.find((b) => b.net === key && this.active(b));
    if (ip) return { ban: ip, why: 'ip' };
    const next = this.followUp('browser', id || '-', issuedAt, key, () => {});
    if (!next) return null;
    this.touch(next, key, this.now());
    return { ban: next, why: 'net' };
  }

  /**
   * Whether a hello is refused (net.js, before a session exists: a refused page gets no id, and its tries never make the
   * address count as shared). What the player may know: until when (null = permanent).
   * @param {{ bid?: unknown, key?: string | null, name: string }} hello @returns {{ until: number | null } | null}
   */
  blocked({ bid, key = null, name }) {
    const v = this.verify(bid);
    const hit = this.blockOf(v?.id ?? null, v?.issuedAt ?? this.now(), key);
    if (!hit) return null;
    const now = this.now(), at = `${hit.why} b=${v?.id || '-'} net=${key || 'local'}`;
    if (!(now - (this.refusedLogged.get(at) ?? -Infinity) < REFUSED_LOG_GAP_MS)) {
      this.refusedLogged.set(at, now);
      this.log.info(`[mod] refused ${at} ${JSON.stringify(name)}`);
    }
    return { until: hit.ban.until ?? null };
  }

  /** Whether an open session is to be disconnected (net.js checkBlocks). @param {Session} session @returns {{ until: number | null } | null} */
  blockedSession(session) {
    const hit = this.blockOf(session.browserId || null, session.bidIssuedAt ?? 0, session.limitKey);
    if (!hit) return null;
    this.log.info(`[mod] disconnected ${hit.why} b=${session.browserId || '-'} net=${session.limitKey || 'local'} ${JSON.stringify(session.name)}`);
    return { until: hit.ban.until ?? null };
  }

  /**
   * Whether this session's chat is shadowed: 'ban' (its browser is banned), 'net' (a browser id issued after a ban, on
   * the banned browser's network within NET_TTL_MS; header) or null.
   * @param {Session} session
   */
  chatMute(session) {
    if (!session?.browserId) return null;
    if (this.banOf(session.browserId, 'chat')) { this.seen(session, session.limitKey); return 'ban'; }
    const key = session.limitKey;
    if (!key || this.allow.has(session.browserId)) return null;
    const b = this.followUp('chat', session.browserId, session.bidIssuedAt ?? 0, key, (ban, shared) => {
      if (session.netSharedLogged === ban.id) return;
      session.netSharedLogged = ban.id;
      this.log.info(`[mod] shared net=${key} (${shared}): no follow-up for ${session.playerId} b=${session.browserId} (banned b=${ban.id})`);
    });
    if (!b) return null;
    if (session.netMuteLogged !== b.id) {
      session.netMuteLogged = b.id;
      this.log.info(`[mod] net mute ${session.playerId} b=${session.browserId} net=${key} (banned b=${b.id})`);
    }
    this.touch(b, key, this.now());
    return 'net';
  }

  /**
   * A banned browser seen on a network key: remember the key (header 「Network follow-up」).
   * @param {Session} session @param {string | null | undefined} key
   */
  seen(session, key) {
    const b = key ? this.banOf(session.browserId) : null;
    if (b) this.touch(b, /** @type {string} */ (key), this.now());
  }

  /** @param {BrowserBan} ban @param {string} key @param {number} now */
  touch(ban, key, now) {
    const last = ban.nets[key];
    for (const b of this.bans) if (b.id === ban.id) b.nets[key] = now; // a chat ban and a browser ban of one browser share it
    if (!Number.isFinite(last)) this.log.info(`[mod] banned b=${ban.id} seen on net=${key}`);
    if (!Number.isFinite(last) || now - last >= NET_WRITE_GAP_MS) this.writeNets(ban.id, key, now);
  }

  /** Reload the ban list or the sightings when either changed (a missing list = no bans). */
  reload() {
    if (!this.dir || !this.banDir) return;
    const file = path.join(this.banDir, BAN_FILE);
    const listAt = this.mtimeOf(file), netsAt = this.mtimeOf(path.join(this.dir, NETS_FILE));
    if (netsAt !== this.netsAt) { this.netsAt = netsAt; this.mergeNets(); }
    if (listAt === this.listAt) return;
    this.listAt = listAt;
    let doc;
    try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (/** @type {any} */ e) {
      if (e?.code !== 'ENOENT') { this.log.warn(`[mod] ${file} unreadable, keeping the previous bans: ${e?.message || e}`); return; }
      doc = null;
    }
    const prev = this.bans.length + this.ipBans.length;
    this.bans = parseBans(doc);
    this.mergeNets();
    this.ipBans = parseIpBans(doc);
    this.allow = new Set((Array.isArray(doc?.allow) ? doc.allow : []).filter((/** @type {unknown} */ x) => typeof x === 'string' && ID_RE.test(x)));
    const shared = Array.isArray(doc?.shared) ? doc.shared : [];
    this.shared = shared.map(parseCidr).filter(Boolean);
    if (this.shared.length < shared.length) this.log.warn(`[mod] ${file}: ${shared.length - this.shared.length} \`shared\` value(s) not an IPv4 CIDR, ignored`);
    this.version++;
    const n = (/** @type {string} */ kind) => this.bans.filter((b) => b.kind === kind).length;
    const total = this.bans.length + this.ipBans.length;
    if (prev !== total || total || this.shared.length) this.log.info(`[mod] ${n('chat')} chat ban(s), ${this.allow.size} allowed, ${this.shared.length} shared range(s) listed, ${n('browser')} browser ban(s), ${this.ipBans.length} IP ban(s)`);
  }

  /** The sightings of both slots into the loaded bans. */
  mergeNets() {
    const seen = this.readNets();
    for (const b of this.bans) for (const [k, t] of Object.entries(seen[b.id] || {})) if (!(b.nets[k] >= t)) b.nets[k] = t;
  }

  /** @param {string} file @returns {number} 0 when it is missing or cannot be read */
  mtimeOf(file) {
    try { return fs.statSync(file).mtimeMs; } catch (/** @type {any} */ e) {
      if (e?.code !== 'ENOENT') this.log.warn(`[mod] ${file}: ${e?.message || e}`);
      return 0;
    }
  }

  /** The sightings both slots wrote (NETS_FILE). @returns {Record<string, Record<string, number>>} */
  readNets() {
    try {
      const doc = JSON.parse(fs.readFileSync(path.join(/** @type {string} */ (this.dir), NETS_FILE), 'utf8'));
      /** @type {Record<string, Record<string, number>>} */
      const out = {};
      for (const [id, nets] of Object.entries(doc && typeof doc === 'object' ? doc : {})) if (ID_RE.test(id)) out[id] = parseNets(nets);
      return out;
    } catch { return {}; }
  }

  /**
   * Write one network sighting (read, merge, write whole, rename); sightings past the TTL and of lifted bans go.
   * @param {string} id @param {string} key @param {number} at
   */
  writeNets(id, key, at) {
    if (!this.dir) return;
    const file = path.join(this.dir, NETS_FILE);
    try {
      const doc = this.readNets();
      doc[id] = { ...doc[id], [key]: at };
      for (const [b, nets] of Object.entries(doc)) {
        for (const [k, t] of Object.entries(nets)) if (at - t >= NET_TTL_MS) delete nets[k];
        if (!Object.keys(nets).length || !this.bans.some((x) => x.id === b)) delete doc[b];
      }
      const tmp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(doc) + '\n', { mode: 0o640 });
      fs.renameSync(tmp, file);
    } catch (/** @type {any} */ e) {
      this.log.warn(`[mod] could not record net=${key} for b=${id}: ${e?.message || e}`);
    }
  }

  // ---- chat log -------------------------------------------------------------------------------------

  /**
   * One [room] line (header): who entered which room, from which network (maintainer decision 2026-11-18).
   * @param {import('./lobby.js').Room} room @param {Session} session @param {string} event
   */
  logRoom(room, session, event) {
    this.log.info(`[room] ${room.code} ${session.playerId} b=${session.browserId || '-'} net=${session.limitKey || 'local'} ${event} ${JSON.stringify(session.name)}`);
  }

  /**
   * One [chat] line (header).
   * @param {import('./lobby.js').Room} room @param {Session} session
   * @param {{ text: string, spectator?: boolean, mute?: string | null }} line
   */
  logChat(room, session, { text, spectator = false, mute = null }) {
    const tags = `${spectator ? ' (spectator)' : ''}${mute ? ` (muted:${mute})` : ''}`;
    this.log.info(`[chat] ${room.code} ${session.playerId} b=${session.browserId || '-'} ${JSON.stringify(session.name)}${tags}: ${JSON.stringify(text)}`);
  }
}

/** @param {unknown} nets @returns {Record<string, number>} */
function parseNets(nets) {
  return Object.fromEntries(Object.entries(nets && typeof nets === 'object' ? nets : {}).filter(([, t]) => Number.isFinite(t)));
}

const finite = (/** @type {unknown} */ x) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
/** A ban's times. @param {{ at?: unknown, until?: unknown }} b */
const timesOf = (b) => ({ at: finite(b.at) ?? 0, until: finite(b.until) });

/** The chat and browser bans; an entry of a kind this server does not know is left out. @param {any} doc the ban list @returns {BrowserBan[]} */
export function parseBans(doc) {
  /** @type {BrowserBan[]} */
  const out = [];
  for (const b of Array.isArray(doc?.bans) ? doc.bans : []) {
    const kind = b?.kind ?? 'chat';
    if ((kind !== 'chat' && kind !== 'browser') || typeof b?.id !== 'string' || !ID_RE.test(b.id)) continue;
    out.push({ kind, id: b.id, ...timesOf(b), nets: parseNets(b.nets) });
  }
  return out;
}

/** @param {{ bans?: unknown } | null | undefined} doc the ban list @returns {IpBan[]} */
export function parseIpBans(doc) {
  /** @type {IpBan[]} */
  const out = [];
  for (const b of Array.isArray(doc?.bans) ? doc.bans : []) if (b?.kind === 'ip' && typeof b.net === 'string' && b.net) out.push({ kind: 'ip', net: b.net, ...timesOf(b) });
  return out;
}

/**
 * The id key: <dir>/.key (32 random bytes, made on first use, mode 0600; both deploy slots share the folder).
 * @param {string} dir
 */
function loadKey(dir) {
  const file = path.join(dir, '.key');
  try { return fs.readFileSync(file); } catch (/** @type {any} */ e) { if (e?.code !== 'ENOENT') throw e; }
  const key = crypto.randomBytes(32);
  try { fs.writeFileSync(file, key, { mode: 0o600, flag: 'wx' }); } catch (/** @type {any} */ e) {
    if (e?.code === 'EEXIST') return fs.readFileSync(file); // the other slot made it meanwhile
    throw e;
  }
  return key;
}
