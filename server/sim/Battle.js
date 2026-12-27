// server/sim/Battle.js — one field simulation (normal / unite / boss / hidden). Public API: DESIGN §5.1.
//
//   const b = new Battle({ seed, kind, modeId, round, stage|stageId, rect, timeLimit, players, spawns, routes,
//                          sharedBoss, flags, fieldId?, wide?, season?, data?, content?, recordEvents?, logger? })
// `season`: the shared/seasons.js id the battle plays (`b.season`, unknown → the default season): content reads the
// season's rule switches from it (seasonFeature(b.season, …)), never from the data — the browser's data has no config.
// `wide`: the halves (3 | 4) of an 8-player mode's wide 联防 field (wideStage.js): the stage widened, the default rect
// wideRect(halves), the column spans of its players by their offsets (wideSpan).
//   b.step(); b.finished; b.forceEnd(reason); b.time; b.result(); b.snapshot(); b.drainEvents(); b.on/off(...)
//
// Construction creates every ally unit (undeployed) and installs content (kits + domain modules). The first
// step() (or an explicit start()) deploys everything (operators by column from the left, top to bottom within a
// column — mirrored for the right boss side —, then the summon pieces the same way — except a piece content flags
// `deferDeploy`, which waits on its tile; the players of a shared field side by side), fires `deploy` (initial) for
// each unit, forces out the operators that enter already knocked out (`carryState.down`, 联防: constants.js
// FORCED_EXIT — down on their tile, redeploy timer running) and then fires `battleStart`.
// An operator that left the field — knocked out, or forced out by its own effects (史尔特尔's 余烬 …, GitHub #60) — lies
// on its home tile — its piece's board position, which a 突袭 landing moves (`moveBoardPos`) and a 【移动】 does not —,
// wherever it fell, and redeploys there; no ally deploys or moves onto that tile meanwhile (PRTS 卫戍协议/帮助 §作战阶段
// 单位部署; `isDown`, `downOn`, `restTile`, `isReservedTile`; docs/SIM.md §1).
// Tick order: scheduled callbacks → spawns → DP → units (block slides, then every enemy, ally and projectile in one
//   line by deploySeq: an enemy attacks / moves, then its buffs; an ally attacks, then its buffs, block search and skill
//   tick; a projectile flies and hits) → auto-trigger pass → redeploys → boss sync → `tick` hook → release hooks of
//   removed units → time += TICK → end checks. A forceEnd() requested mid-step ends the step after the current phase (docs/SIM.md §1.4).
// Board → field coordinates: units are given in board coordinates (rows 9–12, cols 2–10). Normal/unite:
//   (row, col + colOffset). Boss/hidden: row − 7 when row ≥ 7 (board rows → boss rows 2–5); side 'R' mirrors
//   the column (col → 20 − col) and mirrors the direction (RIGHT ↔ LEFT, UP / DOWN kept). Every ally has a direction
//   `dir` (UP|RIGHT|DOWN|LEFT, default RIGHT — PlayerBattleInput unit `dir`, sim/dir.js) that rotates its range grid.
//   `abs: true` on a unit (or player `coords: 'field'`) = field tiles (and field directions).
// Robustness: every content callback and every step phase is wrapped; errors are logged once per key and the
// battle continues. After MAX_INTERNAL_ERRORS the battle force-ends as a timeout.
//
// Code layout: this file keeps the constructor (fields, players, spawn queue, content install); the methods live in
// server/sim/battle/, one module per concern, and are installed on Battle.prototype below in a fixed order, with the
// descriptors of class methods (non-enumerable; `this` is the battle, subclasses and `super` calls work as before):
//   players.js       board → field tiles / directions, ally creation, kit / profile / skill setup
//   lifecycle.js     start (the battle-start deployment), step (the tick order above), end checks, BattleResult
//   hooks.js         hook bus (on / off / emit), timers (after / every), content-callback isolation and errors
//   spawns.js        spawn queue, routes, spawnEnemy; hidden enemies, boss pool sync, field clamp, list compaction
//   deploy.js        deploy, kill, retreat, removal bookkeeping, redeploys, leaks
//   blocking.js      contact blocking, block release, the 隐匿 switch-off after a block
//   status.js        buffs, catalogue statuses (抵抗, 寒冷 → 冻结, 诱导, 恐惧 …), "同名效果取最高", the buff tick
//   combat.js        damage / heal / HP loss (damage.js pipeline), projectiles, forced attacks
//   queries.js       enemy tile index, unit queries (tiles, grid, radius, selectability), players, range rebuilds
//   summons.js       tokens (summons), devices, stage devices
//   tiles.js         obstacles, relocation / 【移动】, knocked-out bodies, reserved tiles, tactical points, ground paths
//   displacement.js  push / pull / displace (受力等级 = force − weight), both over time
//   economy.js       DP, IN_BATTLE bond layers, bounty coins
//   events.js        client events, snapshot, field meta, fx, the sim log
//   util.js          fin / clone

import { TICK, ROWS, COLS, DP_DEFAULTS, MAX_HOOK_DEPTH, BORN_TIME, AUTO_TRIGGER_INTERVAL, PREBUILT_INTERVAL } from './constants.js';
import { GEO } from '../../shared/constants.js';
import { seasonOf } from '../../shared/seasons.js';
import { createRng } from './rng.js';
import { Grid } from './grid.js';
import { ProjectileSystem } from './projectiles.js';
import { remainingDistance } from './ai.js';
import { toDataSource, normalizeRoute, normalizeStage } from './simdata.js';
import { widenStage, wideHalves, wideRect } from './wideStage.js';
import { installContent } from './content/index.js';
import { BattlePlayers } from './battle/players.js';
import { BattleLifecycle } from './battle/lifecycle.js';
import { BattleHooks } from './battle/hooks.js';
import { BattleSpawns } from './battle/spawns.js';
import { BattleDeploy } from './battle/deploy.js';
import { BattleBlocking } from './battle/blocking.js';
import { BattleStatus } from './battle/status.js';
import { BattleCombat } from './battle/combat.js';
import { BattleQueries } from './battle/queries.js';
import { BattleSummons } from './battle/summons.js';
import { BattleTiles } from './battle/tiles.js';
import { BattleDisplacement } from './battle/displacement.js';
import { BattleEconomy } from './battle/economy.js';
import { BattleEvents } from './battle/events.js';


/** @import { Unit } from './units.js' */
/** @import { Projectile } from './projectiles.js' */
/** @import { Scheduled } from './battle/hooks.js' */
/** @import { PendingSpawn } from './battle/spawns.js' */
/** @import { BattleResult } from './battle/lifecycle.js' */
/** @import { PlayerInput } from './battle/players.js' */
/** @import { SpawnInput } from './battle/spawns.js' */

/**
 * The constructor's options (header): the fields it reads by name, and whatever else a part or the content reads
 * (`quiet`, `verbose`, `devices` …).
 * @typedef {{ seed?: unknown, kind?: string, modeId?: string | null, round?: number, fieldId?: string | null,
 *   season?: unknown, logger?: { error?: (msg: string) => void, warn?: (msg: string) => void }, recordEvents?: boolean, autoFinish?: boolean, data?: unknown,
 *   stage?: Record<string, unknown> | null, stageId?: string | null, wide?: unknown,
 *   rect?: { r0: number, r1: number, c0: number, c1: number }, timeLimit?: unknown, flags?: Record<string, unknown>,
 *   sharedBoss?: import('./units.js').BossPool | null, routes?: Record<string, unknown>[],
 *   enemyOverrides?: Record<string, EnemyOverride>, kits?: import('./content/index.js').KitRegistry | null,
 *   slotKeys?: Record<string, string> | null, players?: PlayerInput[], spawns?: SpawnInput[], content?: string,
 *   extraContent?: import('./content/index.js').ExtraContent | null, setup?: (b: Battle) => void, [key: string]: unknown }} BattleOpts
 * The battle's flags (constructor): its DP knobs, the born state, the battle-start deployment's interval, and the
 * switches content and tests set. `statsPreview`: the battle is started only to read its units' stats and never stepped
 * (Match._unitStatsOf): no skill starts by itself, a random pick among the player's own units takes nobody.
 * @typedef {{ layerGainsEnabled: boolean, dpInit: number, dpPerSec: number, dpMax: number, bornTime: number,
 *   prebuiltInterval: number, statsPreview?: boolean, noLayerCap?: boolean, bossHitLimit?: number, bossHitClamp?: boolean, enemyScale?: EnemyScale | null,
 *   [key: string]: unknown }} BattleFlags
 * A template's override of one enemy (data/waves.json `overrides`): stat fields, its talents' blackboards, its skills.
 * @typedef {{ stats?: Record<string, number>, talents?: { bb?: Record<string, number>, bbStr?: Record<string, string> },
 *   skills?: Array<{ prefabKey?: string, [key: string]: unknown }>, [key: string]: unknown }} EnemyOverride
 * The enemies' stat scale of a field (`flags.enemyScale`: content/bosses.js summonMods, spawns.js).
 * (the multipliers as numbers: the readers check `Number.isFinite` on each)
 * @typedef {{ hpMul: number, atkMul: number, speedMul: number, supplyHpMul: number, aspdAdd?: number, defMul?: number,
 *   resMul?: number, [key: string]: unknown }} EnemyScale
 */

/** @type {Readonly<Record<string, { r0: number, r1: number, c0: number, c1: number }>>} */
const DEFAULT_RECTS = { normal: GEO.NORMAL_RECT, unite: GEO.UNITE_RECT, boss: GEO.BOSS_RECT, hidden: GEO.BOSS_RECT };

export class Battle {
  /** @param {BattleOpts} [opts] */
  constructor(opts = {}) {
    this.opts = opts;
    this.seed = (Number(opts.seed) >>> 0) || 1;
    this.rng = createRng(this.seed);
    this.kind = opts.kind ?? 'normal';
    this.modeId = opts.modeId ?? null;
    this.round = opts.round ?? 0;
    this.fieldId = opts.fieldId ?? null;
    /** the season this battle plays (header): its rule switches, seasonFeature(this.season, name) */
    this.season = seasonOf(opts.season);
    this.logger = opts.logger ?? console;
    this.recordEvents = opts.recordEvents !== false;
    /** When false the battle only ends by time limit / boss pool / forceEnd (tests, sandboxes). */
    this.autoFinish = opts.autoFinish !== false;
    this.data = toDataSource(opts.data);
    let stage = opts.stage ?? (opts.stageId ? this.data.getStage(opts.stageId) : null);
    if (stage && !stage._norm) stage = normalizeStage(stage.id ?? opts.stageId, stage);
    /** the halves of an 8-player mode's wide 联防 field (header), 0 on every other field */
    this.wide = this.kind === 'unite' ? wideHalves(opts.wide) : 0;
    if (stage && this.wide) stage = widenStage(stage, this.wide);
    this.stage = stage || { id: 'empty', rows: [], devices: [] };
    this.stageId = this.stage.id ?? opts.stageId ?? null;
    const defRect = this.wide ? wideRect(this.wide) : DEFAULT_RECTS[this.kind] ?? GEO.NORMAL_RECT;
    this.rect = { ...(opts.rect ?? defRect) };
    { // a malformed rect (non-integers, inverted, off the stage) falls back to the kind's default field
      const R = this.rect;
      const maxC = this.wide ? wideRect(this.wide).c1 + 1 : GEO.COLS;
      const ok = [R.r0, R.r1, R.c0, R.c1].every(Number.isInteger) && R.r0 >= 0 && R.c0 >= 0 && R.r1 < ROWS && R.c1 < Math.min(COLS, maxC) && R.r0 <= R.r1 && R.c0 <= R.c1;
      if (!ok) this.rect = { ...defRect };
    }
    this.grid = new Grid(this.stage, this.rect);
    const bossLike = this.kind === 'boss' || this.kind === 'hidden';
    // A bad limit (0, negative, NaN — e.g. a missing config row) must not turn a normal round into an endless one:
    // non-boss kinds fall back to 60 s; only boss/hidden (or an explicit Infinity) run without a limit.
    const tl = Number(opts.timeLimit);
    this.timeLimit = opts.timeLimit == null || !(tl > 0) ? (bossLike ? Infinity : 60) : tl;
    // bornTime: the born state after every deployment, when no attack starts and the few skills whose prefab refuses it
    // wait (constants.js BORN_TIME, skills.js _born)
    this.flags = /** @type {BattleFlags} */ ({ layerGainsEnabled: this.kind === 'normal', ...DP_DEFAULTS, bornTime: BORN_TIME, ...(opts.flags || {}) });
    const bt = Number(this.flags.bornTime);
    this.flags.bornTime = this.flags.bornTime != null && Number.isFinite(bt) && bt >= 0 ? bt : BORN_TIME;
    // prebuiltInterval: game seconds between two pieces of the battle-start deployment (constants.js PREBUILT_INTERVAL)
    const pbi = Number(this.flags.prebuiltInterval);
    this.flags.prebuiltInterval = this.flags.prebuiltInterval != null && Number.isFinite(pbi) && pbi >= 0 ? pbi : PREBUILT_INTERVAL;
    // the wave clock (lifecycle.js _beginWave): the battle time the wave scheduler started at — the stage's spawn times
    // and the time limit count from it; null while the battle-start deployment runs
    this.waveT0 = /** @type {number | null} */ (null);
    // DP knobs may arrive as undefined/null/strings (e.g. a template without `dp`): never let them poison DP with NaN.
    for (const k of /** @type {const} */ (['dpInit', 'dpPerSec', 'dpMax'])) {
      const v = Number(this.flags[k]);
      this.flags[k] = this.flags[k] != null && Number.isFinite(v) && v >= 0 ? v : DP_DEFAULTS[k];
    }
    this.sharedBoss = opts.sharedBoss ?? null;
    this.routes = (opts.routes ?? []).map((r) => normalizeRoute(r));
    /** Per-template enemy overrides `{ [enemyKey]: { stats: {…partial} } }` (waves.json `overrides`). */
    this.enemyOverrides = opts.enemyOverrides ?? {};
    this.dt = TICK;
    // the automatic skill operations run every AUTO_TRIGGER_INTERVAL s: 6 ticks of 1/30 s (battle/lifecycle.js)
    this._autoTriggerTicks = Math.max(1, Math.round(AUTO_TRIGGER_INTERVAL / TICK));
    this.time = 0;
    this.tickCount = 0;
    this.finished = false;
    this.reason = /** @type {string | null} */ (null);
    this.started = false;
    this._startDeploying = false;
    /** @type {import('./battle/economy.js').DeckModifier[]} battle/economy.js addDeckModifier: applied once as the battle starts */
    this._deckModifiers = [];
    /** @type {import('./units.js').Unit[]} every unit ever created */
    this.units = [];
    /** @type {import('./units.js').Unit[]} alive enemies (compacted each tick) */
    this.enemies = [];
    /** @type {import('./units.js').Unit[]} every ally unit (ops, tokens, devices; dead included) */
    this.allyUnits = [];
    /** @type {import('./units.js').Unit[]} deployed allies in the operations pass order (battle/lifecycle.js _autoTriggerPass) */
    this._chars = [];
    /** @type {import('./units.js').Unit[]} battle/deploy.js _autoDeployPass's scratch list */
    this._deployCands = [];
    /** the client's `m_disableDeployNextFrame`: the next pass deploys nothing (a 流形 cast — content/tokens.js; lifecycle.js step) */
    this._skipDeployPass = false;
    /** @type {import('./units.js').Unit[]} every unit in the client's `UnitManager._allUnits` order: appended as it is born,
     * taken out as it is recycled (battle/deploy.js _deploy, _unregister; spawns.js spawnEnemy, summons.js spawnDevice) */
    this._allUnits = [];
    /** @type {Map<import('./units.js').Unit, number>} units that ended → the battle time they are recycled at (battle/deploy.js recycleDelay, _recycleDue) */
    this._recycleAt = new Map();
    this._recycleDueList = /** @type {import('./units.js').Unit[]} */ ([]);   // _recycleDue's scratch list
    this._hooks = Object.create(null);
    this._emitDepth = 0;
    this._chainCut = false;   // a guard tripped: the rest of this top-level chain is skipped (battle/hooks.js _enterFrame)
    this._chainEmits = 0;     // nested emits of the current top-level chain (MAX_CHAIN_EMITS)
    this._frameName = new Array(MAX_HOOK_DEPTH).fill(null);   // open hook/callback frames (diagnostics, _chain)
    this._frameOwner = new Array(MAX_HOOK_DEPTH).fill(null);
    this._frameCtx = new Array(MAX_HOOK_DEPTH).fill(null);
    this._pulled = /** @type {Unit[]} */ ([]);      // the enemies being pulled (battle/displacement.js _tickPulls)
    this._toRelease = /** @type {Unit[]} */ ([]);   // permanently removed units whose hooks / periodic timers are dropped at step end
    this._sched = /** @type {Scheduled[]} */ ([]);
    this._casts = /** @type {import('./skills.js').SkillRuntime[]} */ ([]);   // the skills whose cast waits for a stage (battle/hooks.js awaitCast)
    this._inTurn = false;     // in the coroutine turn after the units' ticks (battle/lifecycle.js step)
    this._fromLine = false;   // in the part of the coroutine turn run before the units' ticks (battle/hooks.js bornStep)
    this._evq = /** @type {unknown[][]} */ ([]);
    this.projectiles = new ProjectileSystem(this);
    this._occ = new Array(ROWS * COLS).fill(null);
    /** @type {Map<object, number>} tiles held for a unit standing elsewhere (holdTile): owner → tile key */
    this._heldTiles = new Map();
    this._eb = new Array(ROWS * COLS);   // range buckets (colliders: queries.js _indexEnemy)
    for (let i = 0; i < this._eb.length; i++) this._eb[i] = [];
    this._et = new Array(ROWS * COLS);   // tile buckets (格子判定: the position's tile, a huge enemy's rectangle tiles)
    for (let i = 0; i < this._et.length; i++) this._et[i] = [];
    this._ixTs = /** @type {number[]} */ ([]);   // _indexEnemy's scratch lists
    this._ixBs = /** @type {number[]} */ ([]);
    this._buffTickCopies = /** @type {import('./battle/status.js').Buff[][]} */ ([]);   // battle/status.js _tickUnitBuffs: the buff list copies, one per nesting depth
    this._buffTickDepth = 0;
    this._idSeq = 0;
    this._attackSeq = 0;   // DamageInfo.attackId of normal attacks (one id per attack, all its damage instances)
    this._castAbility = /** @type {{ id: number, ability: string } | null} */ (null);   // { id, ability } while an enemy skill is cast (content/enemies.js onTick; battle/events.js fx)
    // the running enemy skill cast's `damageMissFlag`, null outside one whose ability is an attack class (damage.js castMisses;
    // set by content/enemies.js castSkill, carried by the cast's later spells and its projectiles)
    this._castMiss = /** @type {{ id: number, missed: boolean } | null} */ (null);
    this._deploySeq = 0;
    this._spawnSeq = 0;
    this._line = /** @type {Array<Unit | Projectile>} */ ([]);   // battle/lifecycle.js _tickUnits: the units in tick order, their deploySeq then, which list, the allies sorted
    this._lineSeq = /** @type {number[]} */ ([]);
    this._lineKind = /** @type {number[]} */ ([]);
    this._lineAllies = /** @type {Unit[]} */ ([]);
    this._enemiesDirty = false;
    this.killed = 0;
    this.total = 0;
    this.leakedCount = 0;
    // The HUD capsule's own counters (DESIGN §14, PR #157 semantics): only the enemies the field itself scheduled
    // (`inTotal`, spawns.js `_queueSpawn` — `total` is their denominator) count here. `killed` / `leakedCount` above keep
    // the official LP / 完美作战 reading: every `counted` enemy, runtime splits and summons included.
    this.killedInTotal = 0;
    this.leakedInTotal = 0;
    this.errors = /** @type {Array<{ label: string, who: unknown, message: string, stack: unknown }>} */ ([]);
    this.errorCount = 0;
    this._errKeys = new Set();
    this._result = /** @type {BattleResult | null} */ (null);
    this._skills = { onDamaged: (/** @type {Unit} */ u) => { if (u.skill) u.skill.onDamaged(); } };
    this.remainingDistance = (/** @type {Unit} */ e) => remainingDistance(this, e);

    // ---- players
    this.players = /** @type {any[]} */ ([]);   // any: BattlePlayer (battle/players.js), whose `input` the content reads fields of its own of (bands, bonds, devices: 26 readers)
    this._perPlayer = Object.create(null);
    for (const p of opts.players ?? []) if (p && typeof p === 'object') this._addPlayer(p);

    // ---- spawns
    this._pending = /** @type {PendingSpawn[]} */ ([]);
    for (const s of opts.spawns ?? []) if (s && typeof s === 'object') this._safe(() => this._queueSpawn(s, true), 'queueSpawn');
    this._pending.sort((a, b) => a.time - b.time || a.seq - b.seq);

    // ---- content
    this.contentMode = opts.content ?? 'full';
    this._safe(() => installContent(this, { mode: this.contentMode, extra: opts.extraContent }), 'installContent');
    for (const u of this.allyUnits) if (!u.kit) this._setupUnit(u);
    if (typeof opts.setup === 'function') this._safe(() => /** @type {(b: Battle) => void} */ (opts.setup)(this), 'opts.setup');
  }

  /**
   * The HUD capsule's numerator (DESIGN §14): the field's own scheduled enemies (`inTotal`) that are 已解决 — knocked
   * down (`killedInTotal`) or leaked (`leakedInTotal`) — never above the denominator `total`. The official reading:
   * 开局 0/3 → 漏一个 1/3 → 打死一个 2/3 → 打死会分裂的 3/3; on a normal round a leaked split child still costs LP
   * (`leakedCount`) and breaks 完美作战, but it is no enemy of the stage's own list and moves no capsule number — and on
   * a 联防 field a runtime spawn is tagged `uniteRuntime` (spawns.js), so the 联防's billing never charges it either.
   */
  get resolved() {
    return Math.min(this.total, this.killedInTotal + this.leakedInTotal);
  }

  [Symbol.for('nodejs.util.inspect.custom')]() {
    return `Battle<${this.kind} seed=${this.seed} t=${this.time.toFixed(2)} units=${this.units.length}${this.finished ? ' ' + this.reason : ''}>`;
  }
}

// the method modules, in this order (a name defined twice is an error, never a silent override)
for (const part of [BattlePlayers, BattleLifecycle, BattleHooks, BattleSpawns, BattleDeploy, BattleBlocking, BattleStatus, BattleCombat, BattleQueries, BattleSummons, BattleTiles, BattleDisplacement, BattleEconomy, BattleEvents]) {
  for (const key of Reflect.ownKeys(part.prototype)) {
    if (key === 'constructor') continue;
    if (Object.prototype.hasOwnProperty.call(Battle.prototype, key)) throw new Error(`Battle.${String(key)} is defined twice`);
    Object.defineProperty(Battle.prototype, key, /** @type {PropertyDescriptor} */ (Object.getOwnPropertyDescriptor(part.prototype, key)));
  }
}

export default Battle;
