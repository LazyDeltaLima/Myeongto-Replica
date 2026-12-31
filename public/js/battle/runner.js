// Local battle runner — client-side combat (DESIGN §14, research 09 §3.2 / §6.4).
//
// Like the official client, the browser simulates battles itself with the shared deterministic sim (server/sim,
// served read-only at /sim/). The server sends a JSON BattleSpec (`b.start`); this module builds the Battle with
// /sim/spec.js createBattleFromSpec and
//   * steps it at the battle speed (fixed 1/30 s ticks, 2× → 60 ticks per real second; at most
//     max(8, 4·speed) ticks per animation frame, bounded fast-forward up to CATCHUP_TICKS per frame when it is far
//     behind: a reconnect, observing a running field, a tab back from the background),
//   * feeds the render engine every frame through the same wire formats the server used to stream
//     (`snap` = b.snap frame from battle.snapshot(), `ev` = b.ev frame from battle.drainEvents()) and publishes the
//     field meta (m.field shape) into store.match.field so the game screen enters the battle,
//   * when authoritative: reports b.progress (~1 Hz; boss fields 4 Hz with the shared-pool damage and the LP meter)
//     and b.result (compactResult) at the end; applies b.pool (LocalBossPool.sync) and b.end (forceEnd / takeover),
//   * keeps an authoritative battle running while the tab is hidden (a 250 ms interval pump; browsers throttle it to
//     ~1 Hz, the bounded fast-forward absorbs that); the server's silence watchdog (12 s without b.progress, 5 s on a boss field with a partner) and deadline + takeover cover anything worse.
// A frame that fast-forwards (catch-up) passes on only the state-bearing events (keepsState: spawns, deaths, deploys,
// statuses, skills, leaks and the fx that change an enemy's model form — shared/protocol.js fxForm); while the tab is
// hidden the battle on screen keeps the same events (compacted past HELD_MAX; a backlog still past it makes the view
// re-enter from the field meta) and the first frame back delivers them — or, for a battle that ended while hidden, the
// visibilitychange itself — so the view still knows every unit and every enemy's current form (player report #5 after
// 0.1.0: a 转译基底·α that changed form during a stall or in a background tab died in its first-form model). Such a
// frame or step covers seconds of play, so it drains the events every EV_SLICE ticks and each batch keeps its own game
// time (`gt`): the render engine then knows how late a form fx is and skips a change clip that has already ended.
// Display replicas (a teammate's field after the own battle, 联防 observers, the partner of a boss pair) run the same
// spec fast-forwarded to the server's clock (`elapsed`) and never report; a replica of a client-run boss field goes no
// further than its authority has simulated (b.pool `gt` + a short lead) — on the server clock alone it ran ahead of
// a lagging authority, and the pair partner's field and round damage panel showed a fight that had not happened. Within
// that lead its numbers still differ from the settlement's, so its round damage panel shows the authority's: every
// UNITS_MS that one adds the partner's units to its b.progress (`units`) and the server sends them on (b.unitDmg).
// A b.start is registered as pending the moment it arrives — before the sim module has loaded, while the Battle is built
// and caught up silently — so what comes for that battle meanwhile is applied to it in order (PR #266): a b.end takeover
// stops its reports; a forced / timeout b.end (the first end counts) ends it as soon as the Battle exists, without
// catching up; a second b.start of it updates its flags (never a second Battle); b.pool and the solo pause reach it. A
// b.start of another field supersedes it: an authority, or a battle the server already ended, is still built and kept, a
// display replica is dropped, unless it is the player's own battle (the round damage panel reads it). The next prep's
// clear() drops it. A b.start with `aside` (a resync while the player watches another field) is the own battle too: built
// and kept, never shown by that message.
// A b.result lost with the socket (the request failed DISCONNECTED / OFFLINE, or timed out twice) is kept and sent
// again when the session is back online ('status' → 'online') or when a b.start still names this finished battle
// authoritative (the server is waiting for it); the server takes a duplicate idempotently. A server refusal is final.
// Solo pause (g.pause, DESIGN §14): while `m.public.paused` is true every local battle clock stands still (no ticks, no
// reports); on resume the clocks move on by the paused time, like the server's field clock.
// Live leaks (user playtest #3 item 2): every normal field simulated here keeps its counted leaks so far — the settle
// rule's count (leaked entries with counted !== false, /sim/spec.js battleProgress) — and publishes them as
// state().leaks { [fieldId]: n } whenever one changes, authoritative or display replica alike; the top bar shows the
// own field's min(lpCapPerRound, n) as the LP about to be lost (ui/hud.js liveLp). A 联防 field keeps each leaker's
// enemies still standing (/sim/spec.js uniteLeft; user playtest #6 item 7) as state().uniteLeft { [playerId]: n },
// published whenever it changes (it falls as the helpers kill them), and its authority reports it as b.progress `left`.
// Live bond layers (DESIGN §20.15): every battle simulated here keeps the bonds whose layers grew in it (IN_BATTLE gains,
// Battle.addLayers — normal battles, and 规程's boss fields) as absolute counts per player, published as state().bondLayers
// { [playerId]: { [bondId]: n } } (every battle of the round: the own one, the teammates' replicas) whenever one grows;
// the bond strip of the player on screen — the own one, or a watched teammate's — shows them live (ui/watchBonds.js).
// The 临时层数 part of those counts (卫戍协议：规程, Battle.tempLayerGainsOf) is published beside them as
// state().bondTemp { [playerId]: { [bondId]: n } }: the strip draws such a count in yellow and the popup splits it
// (layers − temp, then + temp), as the official HUD does.
//
// The sim (≈ 0.2–1 ms per tick) runs on the main thread: one battle at a time is stepped for display (plus an
// authoritative one and the player's own one, whoever runs it, if they are not the one on screen: ownDamage reads the
// own battle, and a replica that stood still kept its numbers of that moment). stats() exposes the measured cost.
//
//   import { battleRunner } from './battle/runner.js'     (browser singleton wired to net.js + store.js; null in Node)
//   battleRunner.on('snap' | 'ev' | 'field' | 'state', fn) → off
//   battleRunner.state()  → { battleId, fieldId, kind, authoritative, watch, done, own, members, loading, paused, leaks,
//                              uniteLeft, bondLayers, bondTemp, mine } | null — `mine` { battleId, fieldId, kind, done }: the
//                              latest own battle (not watched), on screen or not — a teammate watched while the own
//                              battle runs (maintainer decision 2026-10-25) leaves it stepping off screen | null
//   battleRunner.stats()  → { ticks, stepMs, avgTickMs, maxFrameMs, catchups, errors, battles }
//   battleRunner.unitStats(unitId, fieldId?) → the live stats of a unit of the battle on screen (shared/protocol.js
//                           unitStatsEntry: current HP, effective max HP / ATK / DEF / RES / interval / block / move
//                           speed next to its base; an ally also its live attack range `range` — unit.liveRangeGrid,
//                           facing RIGHT, never a kit's target-selection grid) | null — the detail card reads it a few
//                           times a second (user playtest #4 item 7; the range mini-map, community report E1 after
//                           0.1.0). Read-only: it takes the stats the sim computed last (`unit._s`) and the range grid it
//                           keeps, and never makes the unit recompute them, so looking never changes the battle's floats.
//   battleRunner.unitIdOf(uid, ownerId, fieldId?) → the id of an own board piece's unit in that battle | null
//   battleRunner.ownDamage(ownerId) → { battleId, kind, done, units, pairs } the latest own non-联防 battle's damage per
//                           unit; `pairs` = the rows of whoever runs a boss field shown here as a replica (b.unitDmg) |
//                           null (the round damage panel, ui/roundDamage.js) | null
//   battleRunner.ownerOps(ownerId, fieldId?) → [{ kind: 'op', ownerId, defId, items?, standInFor?, diy? }] that player's
//                           operators in the battle on screen with their equipment (a teammate's bond popup: the members in
//                           play, DESIGN §20.15, 变形同构体 wearers included; a 补位 stand-in names the replaced charId,
//                           a 自选 operator carries its pick like UnitInfo) | []
//
// createBattleRunner(deps) builds an instance with injectable net / store / clock / frame scheduler / sim loader
// (test/match/runner.test.js and test/match/runner-pending.test.js drive it under Node).

import { net as appNet } from '../net.js';
import { store as appStore } from '../store.js';
import { unitStatsEntry, stateFx, RESULT_LIMITS } from '../../../shared/protocol.js';
import { liveUnitDamage, packUnitDamage } from '../../../shared/roundDamage.js';
import { PHASE, PREP_PHASES } from '../../../shared/constants.js';
import { spectateEffects, halfSide } from './observe.js';
import { recordError, setBattleSource, rememberBattle } from '../diag.js';
import { data as appData } from '../data.js';

/** @typedef {import('../ui/gameLogic/shared.js').Bag} Bag */
/** A b.ev tuple `[kind, ...args]`. @typedef {unknown[]} EvTuple */
/** The events drained by one batch of ticks, with their game time. @typedef {{ gt: number, ev: EvTuple[] }} EvSlice */
/** Bond layers of the players `{ [playerId]: { [bondId]: n } }`. @typedef {Record<string, Record<string, number>>} LayerMap */
/**
 * The members of the sim's Battle the runner reads (server/sim/Battle.js; the runner never touches the rest).
 * @typedef {{ finished: boolean, time: number, tickCount: number, killed?: number, leakedCount?: number, total?: number,
 *   enemies?: unknown[], flags?: { layerGainsEnabled?: boolean }, allyUnits?: Bag[], players?: Bag[],
 *   sharedBoss?: { cum?: number, byPlayer?: Record<string, unknown>, sync?: (hp: unknown, acked: unknown) => void },
 *   step: () => void, drainEvents: () => EvTuple[] | undefined, forceEnd: (reason: string) => void,
 *   snapshot: () => Bag, result: () => Bag, fieldMeta: () => Bag,
 *   getPlayer?: (id: string) => Bag | null, tempLayerGainsOf?: (id: string) => Record<string, number>,
 *   unitById?: (id: number) => Bag | null, cannonCharge?: (unitId: number) => { sp: number, every: number } | null }} SimBattle
 */
/**
 * The sim's /spec.js module, what the runner reads of it.
 * @typedef {{ TICK: number, createBattleFromSpec: (spec: Bag, ds: unknown, o: { logger: object }) => SimBattle,
 *   battleProgress: (b: SimBattle) => Bag, uniteLeft: (b: SimBattle) => Record<string, number> | null,
 *   compactResult: (r: Bag) => Bag, fitResult?: (r: Bag, o: { bossLike: boolean, battleId: string }) => Bag,
 *   routePreviewPlan?: (b: SimBattle, spec: Bag) => unknown[] | null, attachLpMeter: (b: SimBattle) => { lp: number } }} SimSpecModule
 */
/** The socket the runner uses (public/js/net.js). @typedef {{ on: (type: string, fn: (m: any) => void) => (() => void) | undefined,
 *   send: (type: string, msg: Bag) => void, request: (type: string, msg: Bag, o: { timeout: number }) => Promise<unknown> }} RunnerNet */
/** The page store the runner patches and watches (public/js/store.js). @typedef {{ patch: (key: 'match', value: Bag) => void,
 *   subscribe: (fn: (s: Bag) => void) => () => void, get?: () => { me?: { playerId: string | null } } }} RunnerStore */
/** What the sim loader returns. @typedef {{ spec: SimSpecModule, ds: unknown }} SimModules */
/** The data store the sim loader reads (public/js/data.js). @typedef {{ load: (n: string) => Promise<unknown>, status: (n: string) => string, invalidate: (n: string) => Promise<unknown>,
 *   seasonSettled?: () => Promise<void>, borrowSettled?: () => Promise<void>, borrowRaw?: (n: string, file: unknown) => unknown }} SimDataStore */
/**
 * One battle the runner holds (a b.start, built by prepare()).
 * @typedef {{ battleId: string, fieldId: string, kind: string, spec: Bag, sim: SimModules, battle: SimBattle,
 *   meter: { lp: number }, cursors: unknown[] | null, seq: number, elapsed: number, endReason: string | null,
 *   ready: Promise<void> | null, authoritative: boolean, watch: boolean, own: boolean, speed: number, bench: unknown[] | null, nextEnemies: unknown[] | null,
 *   members: string[], t0: number, lastProgressAt: number, topSent: string | null, done: boolean, resultSent: boolean,
 *   unitsSent: string | null, unitsAt: number, authUnits: number[][] | null,
 *   authGt: number | null, authGtAt: number, result: Bag | null, delivery: 'pending' | 'delivered' | 'undelivered' | null,
 *   leaks: number, leakMark: string, left: Record<string, number> | null, live: LayerMap | null, temp: LayerMap | null,
 *   layerSum: number, held: EvTuple[], stale: boolean, slices: EvSlice[], told: Set<string> }} Entry
 */

/**
 * The match phases that drop the runner's battles (as leaving the match does): between a settled battle and the next one.
 * The battle phases and SETTLE keep them; DIY_CHOOSE (before the first battle) is not on the list.
 * @type {ReadonlySet<unknown>}
 */
const CLEAR_PHASES = new Set([...PREP_PHASES, PHASE.RESULT, PHASE.LOBBY, PHASE.INFO_CHECK, PHASE.BAND_DRAFT, PHASE.BATTLE_CHECK]);
/** Fast-forward budget per frame (ticks) when far behind. */
export const CATCHUP_TICKS = 240;
/** Silent catch-up slice (ticks) while a new battle is prepared before it is shown. */
const PREPARE_SLICE = 600;
const MAX_ENTRIES = 4;
/**
 * How far (game s) a display replica of a client-run boss field may run past the time its authority last reported
 * (b.pool `gt`, about every 0.5 game s at 2×): REPLICA_LEAD_S, plus the field's speed × the time since that report
 * arrived up to REPLICA_LEAD_MAX_S in all (an authority that stalls stops its replicas that far on). On the server clock
 * alone a replica ran ahead of an authority that lags it (a slow phone, a throttled tab) and showed seconds of a fight
 * that had not happened (docs/rules/ui.md 「라운드 대미지 패널」). The cap is a guard, not a pacer: while the authority
 * keeps up it never bites, because a replica held back and released every report — or kept behind its authority —
 * meets the other fields' damage (b.pool hp) at other moments of its own fight than the authority did, and its fight
 * went another way (measured: the partner's numbers off by up to half where the server clock alone matched exactly).
 */
export const REPLICA_LEAD_S = 2;
export const REPLICA_LEAD_MAX_S = 3;
/** How often (ms) a boss pair's authority reports its partner's units: as often as the round damage panel reads. */
const UNITS_MS = 500;
const STATE_EV = new Set(['spawn', 'die', 'deploy', 'status', 'skill', 'leak', 'hide']);
/**
 * The b.ev tuples a catch-up frame or the hidden-tab backlog keeps: the state-bearing kinds, and every fx that sets an
 * enemy's model form (shared/protocol.js fxForm — dropped, the view kept the old model: player report #5 after 0.1.0)
 * and 望's stone activation (stateFx).
 */
export const keepsState = (/** @type {unknown} */ x) => Array.isArray(x) && (STATE_EV.has(x[0]) || stateFx(x));
/**
 * Hidden-tab backlog cap (tuples) of the battle on screen. Past it the backlog is compacted (compactHeld: only the last
 * 'status' per unit and status, the last 'skill' per unit — what the view ends up showing); only a backlog still past it
 * (thousands of spawns) makes the view re-enter from the field meta.
 */
export const HELD_MAX = 3000;
/**
 * Ticks per event batch of a step that covers more than one frame of play (a catch-up frame of up to CATCHUP_TICKS, a
 * hidden-tab step): its events are drained every EV_SLICE ticks and stamped with that game time, not the frame's.
 */
export const EV_SLICE = 15;

/**
 * A hidden-tab backlog without the superseded toggles: of the 'status' tuples only the last per (unit, status), of the
 * 'skill' tuples only the last per unit, every other tuple (spawn / die / deploy / leak / form fx — bounded by the units)
 * kept; order preserved. A long hidden boss fight toggles statuses thousands of times, the rest stays small.
 */
export function compactHeld(/** @type {EvTuple[]} */ list) {
  /** @type {Map<string, number>} */
  const last = new Map();
  list.forEach((x, i) => {
    if (x[0] === 'status') last.set(`s:${x[1]}:${x[2]}`, i);
    else if (x[0] === 'skill') last.set(`k:${x[1]}`, i);
  });
  return list.filter((x, i) => (x[0] === 'status' ? last.get(`s:${x[1]}:${x[2]}`) === i : x[0] === 'skill' ? last.get(`k:${x[1]}`) === i : true));
}
/** Data files the simulation reads (DataSource + content/support gameData()). */
export const SIM_DATA_FILES = Object.freeze(['chess', 'enemies', 'tokens', 'stages', 'waves', 'bonds', 'items', 'garrisons', 'bands', 'effects', 'backups']);

/** Request failures after which a b.result counts as never delivered (re-sent on resume / b.start). */
export const LOST_RESULT_CODES = Object.freeze(['DISCONNECTED', 'OFFLINE', 'TIMEOUT']);

/** Ticks per frame at a speed (same cap as the server pacing: server/match/fields.js maxTicksPerInterval). */
export const ticksPerFrameCap = (/** @type {unknown} */ speed) => Math.max(8, Math.ceil((Number(speed) || 2) * 4));

/**
 * What the runner compares between two looks at a 联防 battle (noteUniteLeft) before it reads the leakers' enemies still
 * standing again: a knock-out, a leak, a spawn, the end. `total` stands for the spawns no longer — a split child or a summon
 * is outside the capsule's denominator (DESIGN §14 顶栏胶囊) — so the length of the enemy list does.
 * @param {Pick<SimBattle, 'killed' | 'leakedCount' | 'total' | 'enemies' | 'finished'>} b the battle
 */
export const uniteLeftMark = (b) => `${Number(b.killed) || 0}:${Number(b.leakedCount) || 0}:${Number(b.total) || 0}:${Array.isArray(b.enemies) ? b.enemies.length : 0}:${b.finished ? 1 : 0}`;

/** @template T @param {T} root @returns {T} */
function deepFreeze(root) {
  /** @type {unknown[]} */
  const stack = [root];
  while (stack.length) {
    const o = /** @type {any} */ (stack.pop());
    if (o === null || typeof o !== 'object' || Object.isFrozen(o)) continue;
    Object.freeze(o);
    for (const v of Object.values(o)) if (v !== null && typeof v === 'object') stack.push(v);
  }
  return root;
}

/**
 * Browser sim loader: the /sim/ modules + the data files. The files come from the page's data store (public/js/data.js),
 * the copies the match screen already downloaded (main.js warms them in the room): a second download of the same ~350 KB
 * competed with the render engine on a slow phone line and timed it out. The sim gets its own deep-frozen clones — the
 * server's data is frozen too, so a content bug that writes into a record fails identically on both sides, and the
 * store's records stay as the UI knows them. A file the store gave up on earlier is fetched again (`invalidate`); one
 * that fails now fails the loader (the next b.start retries it). The modules resolve beside this one, so a page loaded
 * under a versioned /b/<tag>/ URL (server/http/buildTag.js) imports the sim and its /shared/ modules from the same build
 * as the rest — never a second copy of a shared module under the plain URL.
 * @param {{ base?: string, dataStore?: SimDataStore }} [opts]
 */
export async function loadBrowserSim({ base = new URL('../../sim/', import.meta.url).href, dataStore = appData } = {}) {
  const [spec, simdata, support] = await Promise.all([
    import(`${base}spec.js`), import(`${base}simdata.js`), import(`${base}content/support/index.js`),
  ]);
  const fileOf = async (/** @type {string} */ n) => {
    try {
      return await (dataStore.status(n) === 'missing' ? dataStore.invalidate(n) : dataStore.load(n));
    } catch { return null; }
  };
  // a season switch (data.js setSeason) and what the room's custom ruleset borrows from other seasons (setBorrow: the
  // same merge as the server's match) settled first, again until neither changes under the wait: setSeason names the
  // season at once but fetches its files only after the season's game texts, and until then load() answers the
  // previous season's — whose chess ids are other operators (a spectator seat or an invitation into a running room
  // of the other season gets its b.start in that window; the runner then kept that sim as the new season's)
  for (;;) {
    const sw = dataStore.seasonSettled?.();
    const bw = dataStore.borrowSettled?.();
    await Promise.all([sw, bw]).catch(() => {});
    if (dataStore.seasonSettled?.() === sw && dataStore.borrowSettled?.() === bw) break;
  }
  const files = (await Promise.all(SIM_DATA_FILES.map(fileOf)))
    .map((f, i) => (f && typeof dataStore.borrowRaw === 'function' ? dataStore.borrowRaw(SIM_DATA_FILES[i], f) : f));
  // a battle simulated without part of the data would still produce a plausible result the server accepts: never run
  // one — the loader fails (the next b.start retries it; meanwhile the server's deadline takes the field over)
  const missing = SIM_DATA_FILES.filter((n, i) => !files[i] || typeof files[i] !== 'object');
  if (missing.length) throw new Error(`simulation data unavailable: ${missing.join(', ')}`);
  /** @type {Record<string, unknown>} */
  const raw = {};
  SIM_DATA_FILES.forEach((n, i) => { raw[n] = deepFreeze(structuredClone(files[i])); });
  simdata.setSimData(raw);
  if (typeof support.setGameData === 'function') support.setGameData(null); // re-read through the injected data
  return { spec, ds: new simdata.DataSource(raw, null) };
}

/**
 * Battle logger: content errors are isolated by the sim; report them as warnings (the server logs its own) and keep
 * them for the diagnostics a player copies (diag.js).
 */
const SIM_LOGGER = Object.freeze({
  error: (/** @type {unknown[]} */ ...a) => { console.warn('[sim]', ...a); recordError('sim', a.length === 1 ? a[0] : a.map(String).join(' ')); },
  warn: (/** @type {unknown[]} */ ...a) => console.warn('[sim]', ...a),
  info() {},
  debug() {},
});

/**
 * @param {{ net: RunnerNet | null, store: RunnerStore | null, loadSim?: () => Promise<SimModules>, now?: () => number,
 *   raf?: (fn: (t: number) => void) => unknown, caf?: (h: unknown) => void, setInterval?: (fn: () => void, ms: number) => unknown, clearInterval?: (h: unknown) => void,
 *   doc?: { hidden?: boolean, addEventListener?: Function } | null, logger?: object, season?: () => string }} deps
 */
export function createBattleRunner(deps) {
  const net = deps.net;
  const store = deps.store;
  const now = deps.now || (() => (globalThis.performance ? performance.now() : Date.now()));
  const raf = deps.raf || ((fn) => globalThis.requestAnimationFrame(fn));
  const caf = deps.caf || ((h) => globalThis.cancelAnimationFrame(/** @type {number} */ (h)));
  const setIv = deps.setInterval || ((/** @type {() => void} */ fn, /** @type {number} */ ms) => globalThis.setInterval(fn, ms));
  const clearIv = deps.clearInterval || ((/** @type {unknown} */ h) => globalThis.clearInterval(/** @type {number} */ (h)));
  const doc = deps.doc !== undefined ? deps.doc : (typeof document !== 'undefined' ? document : null);
  const loadSim = deps.loadSim || (() => loadBrowserSim());
  /**
   * The season of the data the next sim loads (shared/seasons.js; appData.setSeason), with what the room's custom
   * ruleset borrows from other seasons (appData.setBorrow, shared/seasonBorrow.js).
   */
  const seasonNow = deps.season || (() => `${appData.season()}|${appData.borrowKey?.() ?? ''}`);
  /** The season the loaded sim (simP) was built from. */
  /** @type {string | null} */ let simSeason = null;
  const logger = deps.logger || SIM_LOGGER;

  /** @type {Map<string, Set<(m: any) => void>>} */
  const listeners = new Map();
  const emit = (/** @type {string} */ type, /** @type {unknown} */ payload) => {
    const set = listeners.get(type);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(payload); } catch (err) { console.warn(`[runner] ${type} listener failed`, err); }
    }
  };

  /** @type {Map<string, Entry>} battleId → entry */
  const entries = new Map();
  /** @type {Map<string, Entry>} battleId → entry of a b.start still being prepared (prepare(); `battle` null until built) */
  const pending = new Map();
  /** @type {Entry | null} */ let cur = null;              // entry on screen
  /** @type {Promise<SimModules> | null} */ let simP = null;
  let startSeq = 0;            // counts the b.starts: the latest one is the view asked for
  /** @type {Entry | null} */ let loading = null;          // the pending entry of the latest b.start (shown when prepared)
  /** @type {unknown} */ let rafH = null;
  /** @type {unknown} */ let ivH = null;
  /** @type {Bag | null} */ let lastPool = null;
  /** solo pause: the runner clock's instant when m.public.paused turned true (null while running) */
  /** @type {number | null} */ let pausedAt = null;
  /** a normal field's leak count (or a battle's bond layers) changed since the last publishState() */
  let leaksDirty = false;
  const stats = { ticks: 0, stepMs: 0, maxFrameMs: 0, catchups: 0, errors: 0, battles: 0, frames: 0 };
  /** Hidden-tab backlog tuple → the game time it was drained at (emitFrame batches the backlog by it). */
  const heldAt = new WeakMap();

  const hidden = () => !!(doc && doc.hidden);
  /** The battle clock: frozen at the pause instant while the solo battle is paused. */
  const clock = () => (pausedAt != null ? pausedAt : now());
  const bossLike = (/** @type {Entry} */ e) => e.kind === 'boss' || e.kind === 'hidden';

  function ensureSim() {
    // a room of another season (data.js setSeason) or borrowing other records (setBorrow) loads the sim again
    const season = seasonNow();
    if (simP && simSeason !== season) simP = null;
    if (!simP) {
      simSeason = season;
      simP = loadSim().catch((err) => { simP = null; throw err; });
    }
    return simP;
  }

  /** Counted leaks so far of every normal field simulated here: { [fieldId]: n } (user playtest #3 item 2). */
  function leakMap() {
    /** @type {Record<string, number>} */
    const out = {};
    for (const e of entries.values()) if (e.kind === 'normal' && e.fieldId) out[e.fieldId] = e.leaks;
    return out;
  }

  /**
   * Live bond layers of every battle simulated here (DESIGN §20.15): { [playerId]: { [bondId]: n } } — only the bonds
   * whose layers grew in this round's battle, as absolute counts (the battle's live copy, ≤ BOND_LAYER_CAP).
   */
  function layerMap(/** @type {'live' | 'temp'} */ key = 'live') {
    /** @type {LayerMap} */
    const out = {};
    for (const e of entries.values()) {
      if (!e[key]) continue;
      for (const [pid, m] of Object.entries(e[key])) out[pid] = { ...(out[pid] || {}), ...m };
    }
    return out;
  }

  /**
   * The 联防 field on screen (never an older round's kept entry, nor while a new battle is being prepared): each
   * leaker's enemies still standing { [playerId]: n } (absent = none left), else null.
   */
  function uniteLeftMap() {
    const e = cur;
    return !loading && e && e.kind === 'unite' && e.left ? { ...e.left } : null;
  }

  /** The latest own battle built here that is not a 联防 one: the battle the round damage panel reads (ownDamage) | null. */
  function ownBattle() {
    /** @type {Entry | null} */
    let m = null;
    for (const e of entries.values()) if (e.own && e.kind !== 'unite' && (!m || e.seq > m.seq)) m = e;
    return m;
  }

  /** The latest own battle built here (b.start without `watch`), on screen or stepping off screen: its summary | null. */
  function mineOf() {
    /** @type {Entry | null} */
    let m = null;
    for (const e of entries.values()) if (e.own && (!m || e.seq > m.seq)) m = e;
    return m ? { battleId: m.battleId, fieldId: m.fieldId, kind: m.kind, done: m.done } : null;
  }

  function state() {
    const e = cur;
    if (!e) return loading ? { loading: true, battleId: loading.battleId, fieldId: loading.fieldId, kind: loading.kind, leaks: leakMap(), uniteLeft: uniteLeftMap(), bondLayers: layerMap(), bondTemp: layerMap('temp'), mine: mineOf() } : null;
    return {
      battleId: e.battleId, fieldId: e.fieldId, kind: e.kind, authoritative: e.authoritative, watch: e.watch,
      done: e.done, own: e.own, members: e.members.slice(), loading: !!loading, speed: e.speed, paused: pausedAt != null,
      leaks: leakMap(), uniteLeft: uniteLeftMap(), bondLayers: layerMap(), bondTemp: layerMap('temp'), mine: mineOf(),
    };
  }

  function publishState() {
    leaksDirty = false;
    const s = state();
    try { store?.patch('match', { battle: s }); } catch { /* store without a match slice */ }
    emit('state', s);
  }

  /**
   * Reading a battle's numbers failed: the battle and its frames go on without them. Told once per battle and place
   * (console, and the error log a player's report carries): the same mistake comes back with every report.
   */
  function readFailed(/** @type {Entry} */ e, /** @type {string} */ what, /** @type {unknown} */ err) {
    if (e.told.has(what)) return;
    e.told.add(what);
    console.warn(`[runner] ${what} failed`, err);
    recordError('runner', err, `${what} failed`);
  }

  /**
   * Re-count an entry's leaks when its battle recorded a new one (Battle.leakedCount) or ended (timeout leaks, and the
   * final result): the settle rule's count, leaked entries with counted !== false (/sim/spec.js battleProgress).
   * 联防: each leaker's enemies still standing (/sim/spec.js uniteLeft) whenever a kill, a leak, a spawn or the end
   * changed them.
   */
  function noteLeaks(/** @type {Entry} */ e) {
    noteLayers(e);
    if (e.kind === 'unite') { noteUniteLeft(e); return; }
    if (e.kind !== 'normal') return;
    const b = e.battle;
    const mark = `${Number(b.leakedCount) || 0}:${b.finished ? 1 : 0}`;
    if (mark === e.leakMark) return;
    e.leakMark = mark;
    let n = e.leaks;
    try { n = Math.max(0, Math.trunc(Number(e.sim.spec.battleProgress(b).leaks) || 0)); } catch (err) { readFailed(e, 'leak count', err); } // (keeps the last count)
    if (n !== e.leaks) { e.leaks = n; leaksDirty = true; }
  }

  function noteUniteLeft(/** @type {Entry} */ e) {
    const b = e.battle;
    const mark = uniteLeftMark(b);
    if (mark === e.leakMark) return;
    e.leakMark = mark;
    let left = e.left;
    try { left = e.sim.spec.uniteLeft(b) || left; } catch (err) { readFailed(e, 'unite left count', err); } // (keeps the last count)
    if (JSON.stringify(left) !== JSON.stringify(e.left)) { e.left = left; leaksDirty = true; }
  }

  /**
   * Re-read an entry's live bond layers (DESIGN §20.15): per player of its spec, the bonds whose layers in the battle's
   * live copy (Battle.addLayers, clamped at BOND_LAYER_CAP like the client's AddBondCount) exceed the spec's start
   * count, and the 临时层数 part of each such count (`e.temp`, same shape: Battle.tempLayerGainsOf). Nothing to do when
   * the battle disables gains (联防; boss rounds outside 规程: shared/seasons.js bossLayerGains).
   */
  function noteLayers(/** @type {Entry} */ e) {
    const b = e.battle;
    if (!b || (b.flags && b.flags.layerGainsEnabled === false) || typeof b.getPlayer !== 'function') return;
    let sum = 0;
    /** @type {LayerMap | null} */
    let live = null;
    /** @type {LayerMap | null} */
    let temp = null;
    for (const sp of Array.isArray(e.spec.players) ? e.spec.players : []) {
      const ps = sp && sp.playerId != null ? b.getPlayer(sp.playerId) : null;
      if (!ps || !ps.bonds || typeof ps.bonds !== 'object') continue;
      const start = sp.bonds && typeof sp.bonds === 'object' ? sp.bonds : {};
      const tl = typeof b.tempLayerGainsOf === 'function' ? b.tempLayerGainsOf(sp.playerId) : {};
      for (const id of Object.keys(ps.bonds)) {
        const n = Number(ps.bonds[id] && ps.bonds[id].layers) || 0;
        const from = Number(start[id] && start[id].layers) || 0;
        if (!(n > from)) continue;
        sum += n - from;
        if (!live) live = {};
        if (!live[sp.playerId]) live[sp.playerId] = {};
        live[sp.playerId][id] = n;
        const t = Math.min(n, Number(tl[id]) || 0);
        if (t > 0) ((temp ??= {})[sp.playerId] ??= {})[id] = t;
      }
    }
    if (sum === e.layerSum) return;
    e.layerSum = sum;
    e.live = live;
    e.temp = temp;
    leaksDirty = true;
  }

  /** Publish the state when a leak count (or a battle's bond layers) changed since the last publish. */
  function flushLeaks() { if (leaksDirty) publishState(); }

  /**
   * Target tick of an entry on its clock. A display replica of a client-run boss field goes no further than its
   * authority has simulated (b.pool `gt`) plus a lead: REPLICA_LEAD_S, growing at the field's speed since that report
   * arrived, at most REPLICA_LEAD_MAX_S.
   */
  const targetTick = (/** @type {Entry} */ e, /** @type {number} */ t) => {
    const k = Math.max(0, Math.floor((((t - e.t0) / 1000) * e.speed) / e.sim.spec.TICK + 1e-9));
    if (e.authoritative || e.authGt == null) return k;
    const lead = Math.min(REPLICA_LEAD_MAX_S, REPLICA_LEAD_S + Math.max(0, ((t - e.authGtAt) / 1000) * e.speed));
    return Math.min(k, Math.max(0, Math.floor((e.authGt + lead) / e.sim.spec.TICK + 1e-9)));
  };

  /** A b.pool's `gt` for the entry's field: a newer authority time moves the cap; a field without one (server-run) lifts it. */
  function noteAuthGt(/** @type {Entry} */ e, /** @type {Bag | null} */ msg) {
    if (!msg || !msg.gt || typeof msg.gt !== 'object') return;
    const v = Number(msg.gt[e.fieldId]);
    if (!Number.isFinite(v)) { e.authGt = null; return; }
    if (e.authGt == null || v > e.authGt) { e.authGt = v; e.authGtAt = clock(); }
  }

  /**
   * Step `n` ticks. `sliced` (a catch-up frame, a hidden-tab step): every EV_SLICE ticks the events drained so far go to
   * `e.slices` as { gt, ev } with that game time, for emitFrame / hold.
   */
  function stepEntry(/** @type {Entry} */ e, /** @type {number} */ n, sliced = false) {
    const b = e.battle;
    const t = now();
    let k = 0;
    try {
      for (; k < n && !b.finished; k++) {
        b.step();
        if (sliced && (k + 1) % EV_SLICE === 0 && k + 1 < n) {
          const ev = b.drainEvents() || [];
          if (ev.length) e.slices.push({ gt: Number(b.time) || 0, ev });
        }
      }
    } catch (err) {
      stats.errors++;
      console.warn('[runner] battle step failed', err);
      recordError('runner', err, 'battle step failed');
      try { b.forceEnd('timeout'); } catch { /* ignore */ }
    }
    const dt = now() - t;
    stats.ticks += k;
    stats.stepMs += dt;
    return dt;
  }

  function frameOf(/** @type {Entry} */ e) {
    const snap = e.battle.snapshot();
    const { t: gt, ...rest } = snap || {};
    return { ...rest, t: 'b.snap', fieldId: e.fieldId, gt: Number.isFinite(gt) ? gt : 0 };
  }

  /** The steps' events, each batch with its own game time: the sliced ones (stepEntry), then the rest at `gt`. */
  function drainSlices(/** @type {Entry} */ e, /** @type {number} */ gt) {
    /** @type {EvTuple[]} */
    let ev = [];
    try { ev = e.battle.drainEvents() || []; } catch { ev = []; }
    const out = e.slices;
    e.slices = [];
    if (ev.length) out.push({ gt, ev });
    return out;
  }

  function emitFrame(/** @type {Entry} */ e, /** @type {boolean} */ catchingUp) {
    // the hidden-tab backlog overflowed: the view starts again from the field meta (UnitInfo carries every unit's form)
    if (e.stale) { show(e); return; }
    const gt = Number(e.battle.time) || 0;
    // the hidden-tab backlog first, batched by the game time each tuple was drained at (a tuple put there by hand: now)
    const held = e.held;
    if (held.length) e.held = [];
    /** @type {{ t: string, fieldId: string, gt: number, ev: EvTuple[] } | null} */
    let run = null;
    for (const x of held) {
      const at = heldAt.get(x) ?? gt;
      if (!run || run.gt !== at) { if (run) emit('ev', run); run = { t: 'b.ev', fieldId: e.fieldId, gt: at, ev: [] }; }
      run.ev.push(x);
    }
    if (run) emit('ev', run);
    for (const s of drainSlices(e, gt)) {
      const list = catchingUp ? s.ev.filter(keepsState) : s.ev;
      if (list.length) emit('ev', { t: 'b.ev', fieldId: e.fieldId, gt: s.gt, ev: list });
    }
    try { emit('snap', frameOf(e)); } catch (err) { console.warn('[runner] snapshot failed', err); recordError('runner', err, 'snapshot failed'); }
  }

  /**
   * Events of a step that is not rendered (hidden tab): the battle on screen keeps its state-bearing ones for the next
   * rendered frame (keepsState, ≤ HELD_MAX — beyond that it is re-entered from the field meta); any other battle starts
   * from its field meta when shown (show()), so its events go.
   */
  function hold(/** @type {Entry} */ e) {
    const batches = drainSlices(e, Number(e.battle.time) || 0);
    if (e !== cur || e.stale) return;
    for (const s of batches) for (const x of s.ev) if (keepsState(x)) { e.held.push(x); heldAt.set(x, s.gt); }
    if (e.held.length > HELD_MAX) {
      e.held = compactHeld(e.held);
      if (e.held.length > HELD_MAX) { e.held = []; e.stale = true; }
    }
  }

  /**
   * The tab is visible again: the battle on screen that ended while it was hidden (advance() no longer runs for it)
   * delivers its backlog and last snapshot now — else the view kept the pre-hide state for the rest of the phase.
   */
  function flushHidden() {
    const e = cur;
    if (e && e.battle.finished && (e.held.length || e.stale)) emitFrame(e, false);
  }

  /**
   * Report an authoritative battle (b.progress) when one is due. A report that cannot be built is skipped, never thrown:
   * frame() must reach its schedule() and finished() its b.result.
   */
  function progress(/** @type {Entry} */ e, force = false) {
    if (!e.authoritative || e.resultSent || !net) return;
    const t = now();
    const every = bossLike(e) ? 250 : 1000;
    if (!force && t - e.lastProgressAt < every) return;
    e.lastProgressAt = t;
    /** @type {Bag} */
    let msg;
    try { msg = progressMsg(e, force); } catch (err) { readFailed(e, 'battle progress', err); return; }
    try { net.send('b.progress', msg); } catch { /* offline */ }
  }

  /** The b.progress of an entry's battle now (shared/protocol.js); `last`: its battle has ended. */
  function progressMsg(/** @type {Entry} */ e, last = false) {
    const p = e.sim.spec.battleProgress(e.battle);
    /** @type {Bag} */
    const msg = { battleId: e.battleId, gt: Math.min(1e5, p.gt), killed: Math.min(p.killed, p.total), total: Math.min(1e5, p.total), done: !!p.done };
    // the HUD capsule's numerator of this field (shared/protocol.js b.progress `resolved`): the field's own scheduled
    // enemies knocked out or leaked. Sent only when the battle reports one (Battle.resolved) — an absent field leaves
    // the teammate UI on its `resolved ?? killed` fallback
    if (Number.isFinite(p.resolved)) msg.resolved = Math.max(0, Math.min(msg.total, p.resolved));
    if (bossLike(e)) {
      const pool = e.battle.sharedBoss;
      msg.leaks = Math.min(1e6, e.meter.lp);
      // the split of that LP between the players' own leaks (the rest is the leader's effects): the server holds the result's
      // leaked lists to it before a perfect-payout bounty pays (Match._bossLeaksAgree)
      if (p.leaksBy) msg.leaksBy = p.leaksBy;
      msg.bossDmg = pool && Number.isFinite(pool.cum) ? pool.cum : 0;
      if (pool && pool.byPlayer) {
        /** @type {Record<string, unknown>} */
        const by = {};
        for (const pid of Object.keys(pool.byPlayer).slice(0, RESULT_LIMITS.players)) by[pid] = pool.byPlayer[pid];
        msg.by = by;
      }
      // each player's operators against the leader (规程's leader ranking, spec.js bossTopUnits: their whole damage and
      // best 3 pieces, whole HP): only when it changed — a few small numbers per player while they hit the leader
      if (p.top) {
        const top = Object.fromEntries(Object.entries(p.top).slice(0, RESULT_LIMITS.players));
        const json = JSON.stringify(top);
        if (json !== e.topSent) { msg.top = top; e.topSent = json; }
      }
      // the partner's units for its round damage panel (b.unitDmg), only when they changed; the last report always
      const t = now();
      if (last || t - e.unitsAt >= UNITS_MS) {
        e.unitsAt = t;
        const me = store?.get?.().me?.playerId;
        const units = Object.fromEntries((e.battle.players || []).filter((/** @type {Bag} */ q) => q.playerId !== me).slice(0, RESULT_LIMITS.players)
          .map((/** @type {Bag} */ q) => [q.playerId, packUnitDamage(liveUnitDamage(q.units)).slice(0, RESULT_LIMITS.unitStats)]));
        const json = JSON.stringify(units);
        if (json !== '{}' && (last || json !== e.unitsSent)) { msg.units = units; e.unitsSent = json; }
      }
    } else {
      msg.leaks = Math.min(1e6, p.leaks);
      // 联防: the leakers' enemies still standing (shared/protocol.js b.progress `left`, ≤ RESULT_LIMITS.players)
      if (p.left) msg.left = Object.fromEntries(Object.entries(p.left).slice(0, RESULT_LIMITS.players));
    }
    return msg;
  }

  function finished(/** @type {Entry} */ e) {
    if (e.done) return;
    e.done = true;
    noteLeaks(e);
    if (e.authoritative && !e.resultSent && net) {
      progress(e, true);
      e.resultSent = true;
      let result = null;
      try {
        result = e.sim.spec.compactResult(e.battle.result());
        // an oversized frame would close the socket at the very end of the battle (64 KB inbound limit)
        if (typeof e.sim.spec.fitResult === 'function') result = e.sim.spec.fitResult(result, { bossLike: bossLike(e), battleId: e.battleId });
      } catch (err) { console.warn('[runner] result failed', err); recordError('runner', err, 'result failed'); }
      if (result) {
        e.result = result;
        // the view answers with the settlement voice of this battle (screens/game.js → audio.voice result*): the
        // compact result carries the leaks and the kill count the slot is picked from
        emit('result', { fieldId: e.fieldId, battleId: e.battleId, own: !!e.own, result });
        deliver(e);
      }
    }
    // (an own battle that ended off screen — a teammate watched meanwhile — changes state().mine)
    if (e === cur || e.own) publishState();
    else flushLeaks();
  }

  /**
   * Send an entry's b.result (retried once on a timeout). `e.delivery`: 'pending' while a request is out, 'delivered'
   * once the server answered (ok, or a refusal — final), 'undelivered' when it never got there (LOST_RESULT_CODES): kept
   * for redeliver() (session back online) and for an authoritative b.start of the finished battle.
   */
  function deliver(/** @type {Entry} */ e) {
    if (!net || !e.result || e.delivery === 'pending') return;
    e.delivery = 'pending';
    /** @type {Bag} */
    const msg = { battleId: e.battleId, result: e.result };
    /** @type {(tries: number) => Promise<unknown>} */
    const send = (tries) => {
      let req;
      try { req = net.request('b.result', msg, { timeout: 15000 }); } catch (err) { req = Promise.reject(err); }
      return Promise.resolve(req).then(() => { e.delivery = 'delivered'; }, (err) => {
        const code = err && err.code;
        if (code === 'TIMEOUT' && tries > 0) return send(tries - 1);
        if (LOST_RESULT_CODES.includes(code)) {
          e.delivery = 'undelivered';
          console.warn(`[runner] b.result not delivered (${code}) — sent again when the session resumes`);
        } else {
          e.delivery = 'delivered';
          console.warn('[runner] b.result refused', code);
          recordError('runner', code, 'b.result refused');
        }
        return null;
      });
    };
    send(1);
  }

  /** The session is back: every result lost with the socket goes out again. */
  function redeliver() {
    for (const e of entries.values()) if (e.delivery === 'undelivered') deliver(e);
  }

  /** Solo pause (m.public.paused): freeze / resume every local battle clock. */
  function setPaused(/** @type {boolean} */ on) {
    if (on === (pausedAt != null)) return;
    if (on) {
      pausedAt = now();
    } else {
      const d = Math.max(0, now() - /** @type {number} */ (pausedAt));
      pausedAt = null;
      // a pending battle not built yet takes its clock when it is built
      for (const e of [...entries.values(), ...pending.values()]) if (e.t0 != null) { e.t0 += d; e.lastProgressAt += d; e.authGtAt += d; }
    }
    publishState();
    schedule();
  }

  /** Advance one entry to its clock (bounded); render it when it is on screen. */
  function advance(/** @type {Entry} */ e, /** @type {number} */ t, /** @type {boolean} */ render) {
    if (e.battle.finished) { if (!e.done) finished(e); return; }
    const behind = targetTick(e, t) - (e.battle.tickCount || 0);
    if (behind <= 0) return;
    const cap = ticksPerFrameCap(e.speed);
    const catchingUp = behind > cap * 4;
    if (catchingUp) stats.catchups++;
    const n = Math.min(behind, catchingUp ? CATCHUP_TICKS : cap);
    const dt = stepEntry(e, n, catchingUp || !render);
    if (dt > stats.maxFrameMs) stats.maxFrameMs = dt;
    if (render) emitFrame(e, catchingUp);
    else hold(e);
    noteLeaks(e);
    progress(e);
    if (e.battle.finished) finished(e);
  }

  function running(/** @type {Entry} */ e) { return !e.battle.finished && (e === cur || (e.authoritative && !e.resultSent) || e === ownBattle()); }

  function frame() {
    rafH = null;
    stats.frames++;
    const t = clock();
    for (const e of [...entries.values()]) if (running(e)) advance(e, t, e === cur);
    flushLeaks();
    schedule();
  }

  function pump() {
    // hidden tab: no animation frames — keep authoritative battles on their clock (no rendering)
    if (!hidden()) return;
    for (const e of [...entries.values()]) if (e.authoritative && running(e)) advance(e, clock(), false);
    flushLeaks();
  }

  function schedule() {
    // paused: nothing to step (the view keeps its last frame); resume reschedules
    const any = pausedAt == null && [...entries.values()].some(running);
    if (any && rafH == null && !hidden()) rafH = raf(frame);
    const needPump = pausedAt == null && [...entries.values()].some((e) => e.authoritative && running(e));
    if (needPump && ivH == null) ivH = setIv(pump, 250);
    else if (!needPump && ivH != null) { clearIv(ivH); ivH = null; }
  }

  /** Put an entry on screen: field meta into the store (the game screen enters it), then its current frame. */
  function show(/** @type {Entry} */ e) {
    cur = e;
    e.held = [];
    e.slices = [];
    e.stale = false;
    let meta = null;
    try { meta = e.battle.fieldMeta(); } catch { meta = { units: [] }; }
    const field = {
      t: 'm.field', ...meta, fieldId: e.fieldId, kind: e.kind, rect: meta.rect ?? e.spec.rect, stageId: meta.stageId ?? e.spec.stageId,
      live: !e.done, battleId: e.battleId, players: e.members.slice(), local: true, speed: e.speed,
      // the watched player's effects column (user playtest #2; undefined for 联防 / boss pairs and server-run fields)
      effects: spectateEffects(e.spec, e.members),
      // which half each player holds (联防: the first helper takes the right half; boss pairs: L / R)
      // (the 8-player mode's wide 联防 field: H0…H3 from the left — battle/observe.js halfSide)
      sides: Object.fromEntries((e.spec.players || []).filter((/** @type {Bag} */ p) => p && p.playerId).map((/** @type {Bag} */ p) => [p.playerId, halfSide(p, e.spec.kind === 'unite' ? e.spec.wide : 0)])),
      // the route preview cursors [{ t, motion, pts }] (render/fxroute.js createBattleCursors)
      routeCursors: Array.isArray(e.cursors) ? e.cursors : [],
      ...(e.bench && e.bench.length ? { bench: e.bench } : null),
      ...(e.nextEnemies ? { nextEnemies: e.nextEnemies } : null),
    };
    emit('field', field);
    try { store?.patch('match', { field }); } catch { /* ignore */ }
    publishState();
    try { e.battle.drainEvents(); } catch { /* the view starts from the meta + this frame */ }
    emit('snap', frameOf(e));
    schedule();
  }

  function evict() {
    if (entries.size <= MAX_ENTRIES) return;
    for (const [id, e] of entries) {
      if (entries.size <= MAX_ENTRIES) break;
      if (e === cur || (e.authoritative && !e.resultSent) || e.own || e.delivery === 'pending' || e.delivery === 'undelivered') continue;
      entries.delete(id);
    }
  }

  function yieldFrame() { return new Promise(/** @param {(v?: unknown) => void} resolve */ (resolve) => { if (hidden()) setTimeout(resolve, 0); else raf(() => resolve()); }); }

  async function onStart(/** @type {Bag} */ msg) {
    if (!msg || typeof msg !== 'object' || !msg.spec || typeof msg.battleId !== 'string') return;
    const speed = Number(msg.speed) > 0 ? Number(msg.speed) : 2;
    // `aside`: the own battle of a player who watches another field — kept and stepped, the view stays where it is
    const aside = !!msg.aside;
    const seq = aside ? -1 : ++startSeq;
    const prep = pending.get(msg.battleId);
    const existing = entries.get(msg.battleId) || prep;
    if (existing) {
      if (!aside) existing.seq = seq;
      const was = existing.authoritative;
      existing.authoritative = !!msg.authoritative && !existing.resultSent;
      existing.watch = !!msg.watch;
      existing.bench = Array.isArray(msg.bench) ? msg.bench : existing.bench;
      existing.nextEnemies = Array.isArray(msg.nextEnemies) ? msg.nextEnemies : existing.nextEnemies;
      // the server still waits for this finished battle's result (lost with the socket, or its answer was): again
      if (msg.authoritative && existing.resultSent) deliver(existing);
      if (!existing.battle) {
        // still loading: it starts from the latest field clock
        existing.elapsed = Number(msg.elapsed) || 0;
      } else if (existing.authoritative && !was) {
        // handover (the partner left): continue from the field's clock and report from now on
        existing.t0 = clock() - ((Number(msg.elapsed) || 0) / speed) * 1000;
        existing.lastProgressAt = -Infinity;
        existing.authUnits = null; // its own numbers are the battle's from now on
        if (existing.battle.finished) { existing.done = false; finished(existing); }
      }
      if (aside) {
        publishState();
        schedule();
        return prep ? prep.ready : undefined;
      }
      if (prep) {
        // being prepared: the view asked for again, shown when ready (one Battle per battleId)
        loading = prep;
        publishState();
        return prep.ready;
      }
      loading = null;
      // a resend of what is already on screen (reconnect / resync) only updates the state; switching back shows it
      if (cur !== existing) show(existing);
      else { publishState(); schedule(); }
      return;
    }
    // `sim` / `battle` / `meter` / `t0` start null and are set by prepare() (Entry types them as built)
    const e = /** @type {Entry} */ (/** @type {unknown} */ ({
      battleId: msg.battleId, fieldId: msg.fieldId || msg.spec.fieldId, kind: msg.kind || msg.spec.kind, spec: msg.spec,
      // built by prepare(); `seq` = its latest b.start, `elapsed` = the field clock to start from, `endReason` = the first
      // forced / timeout b.end (applied once the Battle exists), `ready` = the preparation (a promise)
      sim: null, battle: null, meter: null, cursors: null, seq, elapsed: Number(msg.elapsed) || 0, endReason: null, ready: null,
      authoritative: !!msg.authoritative, watch: !!msg.watch, own: !msg.watch, speed,
      // the players' 整备区 standing still on the bench row (规程: b.start `bench`, server views.js battleBench)
      bench: Array.isArray(msg.bench) ? msg.bench : null,
      // the followed player's coming enemies, for a viewer without its own (server watch.js _followedEnemies)
      nextEnemies: Array.isArray(msg.nextEnemies) ? msg.nextEnemies : null,
      members: (msg.spec.players || []).map((/** @type {Bag} */ p) => p && p.playerId).filter(Boolean),
      t0: null, lastProgressAt: -Infinity, topSent: null, done: false, resultSent: false,
      // the partner's units last reported and when (progressMsg); a replica's: the rows of the browser or server that runs
      // the battle (b.unitDmg)
      unitsSent: null, unitsAt: -Infinity, authUnits: null,
      // a boss replica's cap: the authority's simulated game time (b.pool `gt`) and the clock it arrived at (targetTick)
      authGt: null, authGtAt: 0,
      result: null, delivery: null,
      // counted leaks so far (normal fields; noteLeaks) and the Battle state they were counted at; 联防 fields: each
      // leaker's enemies still standing (noteUniteLeft)
      leaks: 0, leakMark: '', left: null,
      // live bond layers grown in this battle { [playerId]: { [bondId]: n } }, their 临时层数 part (same shape) and their
      // total gain (noteLayers)
      live: null, temp: null, layerSum: 0,
      // state-bearing events of the steps run while the tab was hidden (hold(); delivered by the next rendered frame;
      // heldAt = the game time each was drained at), and whether that backlog overflowed (the next frame re-enters the
      // view from the field meta); the event batches of the current sliced step (stepEntry)
      held: [], stale: false, slices: [],
      // the reads of its numbers that failed and were told (readFailed)
      told: new Set(),
    }));
    noteAuthGt(e, lastPool);
    pending.set(e.battleId, e);
    if (e.own) rememberBattle(e); // kept for the settlement screen's feedback (diag.js)
    if (!aside) loading = e;
    publishState();
    e.ready = prepare(e);
    return e.ready;
  }

  /**
   * Build a pending entry's Battle once the sim is loaded, apply the b.end that came meanwhile, catch it up silently to
   * the field's clock and register it (shown when it is still the view asked for). It is dropped when clear() removed it
   * (or a new b.start replaced it after a clear) and when a b.start of another field superseded it — unless it is an
   * authority (it must finish and report), the server already ended it (switching back shows the end) or it is the
   * player's own battle (ownBattle: it catches up off screen).
   */
  async function prepare(/** @type {Entry} */ e) {
    const wanted = () => pending.get(e.battleId) === e && (e.seq === startSeq || e.authoritative || !!e.endReason || (e.own && e.kind !== 'unite'));
    try {
      let sim;
      try { sim = await ensureSim(); } catch (err) {
        console.warn('[runner] simulation unavailable', err);
        recordError('runner', err, 'simulation unavailable');
        return;
      }
      if (!wanted()) return;
      let battle;
      try {
        battle = sim.spec.createBattleFromSpec(e.spec, sim.ds, { logger });
      } catch (err) {
        console.warn('[runner] battle construction failed', err);
        recordError('runner', err, 'battle construction failed');
        return;
      }
      stats.battles++;
      e.sim = sim;
      e.battle = battle;
      // the official route preview cursors of the battle's start (display only, read before the first step: the lines
      // follow the grid as it stands then — /sim/routePreview.js, docs/rules/render.md 「적 경로 미리보기」)
      try { e.cursors = typeof sim.spec.routePreviewPlan === 'function' ? sim.spec.routePreviewPlan(battle, e.spec) : null; } catch { e.cursors = null; }
      e.meter = sim.spec.attachLpMeter(battle);
      e.t0 = clock() - (e.elapsed / e.speed) * 1000;
      if (lastPool && battle.sharedBoss && typeof battle.sharedBoss.sync === 'function') {
        battle.sharedBoss.sync(lastPool.hp, lastPool.acked ? lastPool.acked[e.fieldId] : undefined);
      }
      if (e.endReason) endBattle(e);
      // silent catch-up to the field's clock before it is shown (a reconnect / observing a running field) — for the view
      // asked for; a superseded authority catches up in the background (advance)
      while (!battle.finished && e.seq === startSeq && targetTick(e, clock()) - battle.tickCount > ticksPerFrameCap(e.speed)) {
        const n = Math.min(PREPARE_SLICE, targetTick(e, clock()) - battle.tickCount);
        stepEntry(e, n);
        try { battle.drainEvents(); } catch { /* ignore */ }
        noteLeaks(e);
        progress(e);
        await yieldFrame();
        if (!wanted()) return;
      }
      pending.delete(e.battleId);
      entries.set(e.battleId, e);
      evict();
      noteLeaks(e);
      leaksDirty = true; // its leak count / bond layers join the published state
      if (e.seq === startSeq) { loading = null; show(e); }
      if (battle.finished) finished(e);
      flushLeaks();
      schedule();
    } finally {
      if (pending.get(e.battleId) === e) pending.delete(e.battleId);
      if (loading === e) { loading = null; publishState(); }
    }
  }

  function onPool(/** @type {Bag} */ msg) {
    if (!msg || typeof msg !== 'object') return;
    lastPool = msg;
    // a pending battle not built yet takes lastPool when it is built
    for (const e of [...entries.values(), ...pending.values()]) {
      const pool = e.battle ? e.battle.sharedBoss : null;
      if (pool && typeof pool.sync === 'function') pool.sync(msg.hp, msg.acked ? msg.acked[e.fieldId] : undefined);
      noteAuthGt(e, msg);
    }
    emit('pool', msg);
  }

  /** b.unitDmg: the numbers of whoever runs a boss field that is a display replica here (ownDamage). */
  function onUnitDmg(/** @type {Bag} */ msg) {
    const e = msg && (entries.get(msg.battleId) || pending.get(msg.battleId));
    if (e && !e.authoritative && Array.isArray(msg.units)) e.authUnits = msg.units;
  }

  function onEnd(/** @type {Bag} */ msg) {
    const e = msg && (entries.get(msg.battleId) || pending.get(msg.battleId));
    if (!e) return;
    if (msg.reason === 'takeover') {
      e.authoritative = false;
      if (e === cur) publishState();
      schedule();
      return;
    }
    // the first end counts; a battle still loading ends as soon as it is built (prepare)
    if (!e.endReason) e.endReason = msg.reason === 'surrender' ? 'surrender' : msg.reason === 'timeout' ? 'timeout' : 'forced';
    if (msg.reason === 'surrender') e.authoritative = false; // the server reconstructs and settles this result
    if (e.battle) endBattle(e);
  }

  /** End an entry's battle with its b.end reason; an authority reports it at once. */
  function endBattle(/** @type {Entry} */ e) {
    if (!e.battle.finished) {
      try { e.battle.forceEnd(/** @type {string} */ (e.endReason)); } catch { /* ignore */ }
    }
    if (e === cur) emitFrame(e, false);
    finished(e);
    flushLeaks();
    schedule();
  }

  /** Drop every battle (a new round's prep, the match ended, the player left). */
  function clear() {
    ++startSeq;
    loading = null;
    for (const e of entries.values()) {
      // never drop an unreported authoritative result (the round already moved on: the server has its own)
      if (e.authoritative && !e.resultSent && !e.battle.finished) { try { e.battle.forceEnd('forced'); } catch { /* ignore */ } }
    }
    // a battle still being prepared too: its preparation finds itself gone and stops (prepare)
    pending.clear();
    entries.clear();
    cur = null;
    lastPool = null;
    if (rafH != null) { caf(rafH); rafH = null; }
    if (ivH != null) { clearIv(ivH); ivH = null; }
    publishState();
  }

  /** @type {((() => void) | undefined)[]} */
  const offs = [];
  if (net && typeof net.on === 'function') {
    offs.push(net.on('b.start', (/** @type {Bag} */ m) => { onStart(m).catch((err) => console.warn('[runner] b.start failed', err)); }));
    offs.push(net.on('b.pool', onPool));
    offs.push(net.on('b.end', onEnd));
    offs.push(net.on('b.unitDmg', onUnitDmg));
    // the session is back (reconnect / resume): results lost with the old socket go out again
    offs.push(net.on('status', (/** @type {Bag} */ st) => { if (st && st.status === 'online') redeliver(); }));
  }
  // phase changes: combat fields live until the next prep; leaving the match drops everything
  /** @type {string | null} */ let lastPhase = null;
  if (store && typeof store.subscribe === 'function') {
    offs.push(store.subscribe((/** @type {Bag} */ s) => {
      const pub = s && s.match && s.match.public ? s.match.public : null;
      // solo pause (DESIGN §14): the local battle clocks follow m.public.paused
      setPaused(!!(pub && pub.paused));
      const phase = pub ? pub.phase : null;
      if (phase === lastPhase) return;
      lastPhase = phase;
      if (!phase || CLEAR_PHASES.has(phase)) {
        if (entries.size || pending.size) clear();
      }
      // warm the simulation up as soon as a match runs (the first b.start then starts at once)
      if (phase && phase !== PHASE.LOBBY && !simP) ensureSim().catch(() => {});
    }));
  }
  if (doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('visibilitychange', () => { if (hidden()) return; flushHidden(); schedule(); });
  }

  return {
    on(/** @type {string} */ type, /** @type {(m: any) => void} */ fn) {
      if (typeof fn !== 'function') return () => {};
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)?.add(fn);
      return () => listeners.get(type)?.delete(fn);
    },
    state,
    /**
     * The battle on screen as a report attaches it (diag.js): its b.start fields and its game time; null without one.
     * @returns {{ battleId: string, fieldId: string, kind: string, spec: object, time: number|null }|null}
     */
    currentBattle() {
      const e = cur;
      if (!e || !e.spec) return null;
      const time = e.battle && Number.isFinite(e.battle.time) ? e.battle.time : null;
      return { battleId: e.battleId, fieldId: e.fieldId, kind: e.kind, spec: e.spec, time };
    },
    stats() {
      return { ...stats, avgTickMs: stats.ticks ? stats.stepMs / stats.ticks : 0, entries: entries.size, loadingSim: !!simP };
    },
    /**
     * Live stats of unit `unitId` of the battle on screen (null: no such battle / unit, or `fieldId` names another
     * field). Reads the sim's last computed stats (`unit._s`, falling back to the base) — never `unit.s`, whose lazy
     * recompute would run earlier than the sim itself would run it.
     * @param {number} unitId @param {string|null} [fieldId]
     */
    unitStats(unitId, fieldId = null) {
      const e = cur;
      if (!e || !Number.isInteger(unitId) || (fieldId != null && e.fieldId !== fieldId)) return null;
      let u = null;
      try { u = typeof e.battle.unitById === 'function' ? e.battle.unitById(unitId) : null; } catch { u = null; }
      if (!u) return null;
      try { return unitStatsEntry(u, u._s || null); } catch { return null; }
    },
    /**
     * Seconds until the 盐坨子炮 whose unit is `unitId` shoots next, in the battle on screen (the sim's own charge:
     * Battle.cannonCharge); null when it is no such cannon, it shoots no more, or `fieldId` names another field.
     * @param {number} unitId @param {string|null} [fieldId]
     */
    cannonCountdown(unitId, fieldId = null) {
      const e = cur;
      if (!e || !Number.isInteger(unitId) || (fieldId != null && e.fieldId !== fieldId)) return null;
      let c = null;
      try { c = typeof e.battle.cannonCharge === 'function' ? e.battle.cannonCharge(unitId) : null; } catch { c = null; }
      return c ? Math.max(0, c.every - c.sp) : null;
    },
    /**
     * The unit id of the board piece `uid` owned by `ownerId` in the battle on screen (an own operator's card opened in
     * prep and left open into the battle turns live); null when that battle has no such unit.
     * @param {number} uid @param {string} ownerId @param {string|null} [fieldId]
     */
    unitIdOf(uid, ownerId, fieldId = null) {
      const e = cur;
      if (!e || !Number.isInteger(uid) || (fieldId != null && e.fieldId !== fieldId)) return null;
      const list = Array.isArray(e.battle.allyUnits) ? e.battle.allyUnits : [];
      const u = list.find((/** @type {Bag} */ x) => x && x.uid === uid && x.ownerId === ownerId);
      return u && Number.isInteger(u.id) ? u.id : null;
    },
    /**
     * The operators `ownerId` fields in the battle on screen — their board in that battle, waiting to deploy, deployed
     * or knocked out (the field meta published by show() is taken before they deploy) — as UnitInfo-like
     * { kind: 'op', ownerId, defId }: a teammate's bond popup lists them as the members in play (ui/watchBonds.js
     * ownerBoard). [] when no such battle is on screen.
     * @param {string} ownerId @param {string|null} [fieldId]
     */
    ownerOps(ownerId, fieldId = null) {
      const e = cur;
      if (!e || typeof ownerId !== 'string' || !ownerId || (fieldId != null && e.fieldId !== fieldId)) return [];
      const list = Array.isArray(e.battle.allyUnits) ? e.battle.allyUnits : [];
      return list.filter((/** @type {Bag} */ u) => u && u.kind === 'op' && u.ownerId === ownerId && typeof u.defId === 'string')
        .map((/** @type {Bag} */ u) => {
          const o = Array.isArray(u.items) && u.items.length ? { kind: 'op', ownerId, defId: u.defId, items: [...u.items] } : { kind: 'op', ownerId, defId: u.defId };
          const si = u.def && typeof u.def.standInFor === 'string' ? u.def.standInFor : null;
          const diy = u.def?.diyFor ? u.def.loadout?.diy : null;
          return { ...o, ...(si ? { standInFor: si } : {}), ...(diy ? { diy: { ...diy } } : {}) };
        });
    },
    /**
     * The round damage panel's live reading (ui/roundDamage.js): the latest own battle built here that is not a 联防
     * one — on screen or stepping off screen, running or done — and `ownerId`'s units in it in the unitStats shape
     * (shared/roundDamage.js liveUnitDamage; the panel folds them onto the board). Read-only. null without one.
     * `pairs`: a boss field that is a display replica here has the rows of whoever runs it, folded already (b.unitDmg;
     * null before the first ones, or from an authority whose page sends none): the panel shows those.
     * @param {string} ownerId
     * @returns {{ battleId: string, kind: string, done: boolean, units: Array<{ uid: number|null, ownerUid: number|null, dmg: number }>, pairs: number[][]|null }|null}
     */
    ownDamage(ownerId) {
      const m = ownBattle();
      const ps = m && Array.isArray(m.battle.players) ? m.battle.players.find((/** @type {Bag} */ p) => p && p.playerId === ownerId) : null;
      if (!m || !ps) return null;
      return { battleId: m.battleId, kind: m.kind, done: !!m.done, units: liveUnitDamage(ps.units), pairs: m.authoritative ? null : m.authUnits };
    },
    /** Re-show the current battle (the game screen remounted). */
    reshow() { if (cur) show(cur); },
    /** Test / debug hooks. */
    _entries: entries,
    _frame: frame,
    _pump: pump,
    onStart, onPool, onEnd, clear, ensureSim, redeliver, setPaused,
    dispose() { clear(); for (const off of offs) { try { off?.(); } catch { /* ignore */ } } },
  };
}

/** The browser runner, wired to the app's socket and store (null outside a browser). */
export const battleRunner = typeof window !== 'undefined' && typeof document !== 'undefined'
  ? createBattleRunner({ net: appNet, store: appStore })
  : null;
if (battleRunner) /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (globalThis)).__SP_RUNNER__ = battleRunner; // dev / E2E introspection
if (battleRunner) setBattleSource(() => /** @type {any} */ (battleRunner.currentBattle())); // setBattleSource's own param type
