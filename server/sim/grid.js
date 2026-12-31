// server/sim/grid.js — field grid, tile queries, passability and the official ground pathfinding (DESIGN §3,
// research 08 §3).
//
// Coordinates: row 0 = bottom, col 0 = left. Tile (r,c) has world centre (x=c, y=r).
// Stage input: `{ id, rows: string[19] (bottom-first), legend?: {glyph: {...}}, devices?: [...] }`.
// Legend entries are normalised from either the research format (heightType/buildableType/passableMask/tileKey)
// or the build-data format (height/build/passable/terrain); missing glyphs fall back to DEFAULT_LEGEND.
// `build` is the EFFECTIVE deploy type: a tile whose mechanism refuses deployment (DEPLOY_REFUSED_TILES: 深水区
// tile_deepsea — PRTS 深水区 地形信息 "地形机制：拒绝部署（待补充）"; player report after 0.1.0: operators stood in
// 战场#08's pool and 突袭 members jumped into it) is NONE whatever its level buildableType (ALL), so `canStand` — every
// automatic placement: the 突袭 landing tile, tactical points, summon tiles — treats it as
// ground no operator can stand on. data/stages.json legends already carry the effective value (tools/build-data.mjs).
// Known limit [ASSUMED]: the 特制水上平台 that makes a 深水区 deployable (act1 m05, weight 0 this season) exists only in
// the match's deploy map; the sim does not model those canoes (content/devices.js), so here their tiles stay NONE.
//
// Pathfinding = the official client's (`Torappu.Battle.SPFA`, research 08 §3.1/§3.4): one FLOW FIELD per destination,
// a FIFO SPFA from the destination over the rect with the 4 neighbours UP (row+1), RIGHT, DOWN, LEFT (in that order,
// no diagonal edges), edge cost = the neighbour's move cost (1, or OBSTACLE_COST 1000 for an "obstacle-like" tile: a
// crate), strict-improvement relaxation (a tile keeps the first parent that reached it); then the parents are
// smoothed row-major in place — each tile's parent jumps to the farthest ancestor in line of sight (`lineClear`: every
// tile on the line reachable and not a crate, a diagonal step with both orthogonal neighbours clear, and the whole
// rectangle between two tiles at most one row or one column apart). Nothing in it asks whether an operator can stand on a
// tile, so a route may run along floor (the col-9 lane of 战场#01). A ground enemy heads each tick for `next[tile]` of its
// current tile (ai.js walkRoute). Fields are cached per (destination, grid version). docs/rules/sim.md 「적이 걷는 법」.
//
// Obstacle layer (bit flags per tile): BLOCK (射击台 / mounds / `setObstacle(r, c, on)` — impassable [ASSUMED for
// platforms, research 08 §8 #1]) and CRATE (阻隔工事 devices — `setObstacle(r, c, on, 'crate')`: walkable at cost 1000,
// blocks line of sight; an enemy that must cross one is blocked by the device and breaks it). Any change bumps
// `version`, which invalidates the cached fields (enemies re-read their next step). `groundPassable` (placement,
// displacement, content) still treats both kinds as occupied unless `ignoreObstacles`.

import { ROWS, COLS } from './constants.js';
import { hypot } from './detmath.js';

/** Move cost of an obstacle-like tile (client `Tile.get_moveCost`: obstacle-like ? 1000 : 1). */
export const OBSTACLE_COST = 1000;
/** Obstacle-layer bits. */
const OB_BLOCK = 1;
const OB_CRATE = 2;
/** Official neighbour order `GridPosition.GRID_FOUR_WAYS`: UP (row+1), RIGHT, DOWN, LEFT — do not reorder. */
const FOUR_WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** Cached flow fields per grid version (destinations: route ends, checkpoints, attract points). */
const FIELD_CACHE_MAX = 64;

/**
 * A tile's normalised legend entry (normalizeLegendEntry; `terrain` / `special` absent on a built-in glyph's without them).
 * @typedef {{ glyph: string, key: string, height: string, build: string, pass: string, terrain?: string | null,
 *   special?: string | null }} TileInfo
 */

/** Built-in legend (research 05 §2.3) used when a stage has no legend entry for a glyph.
 * @type {Readonly<Record<string, { height: string, build: string, pass: string, key: string, terrain?: string, special?: string }>>} */
const DEFAULT_LEGEND = Object.freeze({
  '#': { height: 'HIGH', build: 'NONE', pass: 'FLY', key: 'tile_forbidden' },
  X: { height: 'HIGH', build: 'NONE', pass: 'NONE', key: 'tile_forbidden' },
  r: { height: 'LOW', build: 'ALL', pass: 'ALL', key: 'tile_road' },
  R: { height: 'LOW', build: 'NONE', pass: 'ALL', key: 'tile_road' },
  f: { height: 'LOW', build: 'NONE', pass: 'ALL', key: 'tile_floor' },
  p: { height: 'LOW', build: 'NONE', pass: 'ALL', key: 'tile_floor' },
  h: { height: 'HIGH', build: 'RANGED', pass: 'FLY', key: 'tile_wall' },
  b: { height: 'LOW', build: 'ALL', pass: 'FLY', key: 'tile_fence_bound' },
  a: { height: 'HIGH', build: 'NONE', pass: 'FLY', key: 'tile_achand' },
  A: { height: 'HIGH', build: 'NONE', pass: 'FLY', key: 'tile_achand' },
  S: { height: 'LOW', build: 'NONE', pass: 'ALL', key: 'tile_start', special: 'start' },
  E: { height: 'LOW', build: 'NONE', pass: 'ALL', key: 'tile_end', special: 'end' },
  I: { height: 'LOW', build: 'NONE', pass: 'ALL', key: 'tile_telin', special: 'telin' },
  O: { height: 'LOW', build: 'NONE', pass: 'ALL', key: 'tile_telout', special: 'telout' },
  m: { height: 'LOW', build: 'ALL', pass: 'ALL', key: 'tile_mire', terrain: 'mire' },
  g: { height: 'LOW', build: 'ALL', pass: 'ALL', key: 'tile_smog', terrain: 'smog' },
  d: { height: 'LOW', build: 'NONE', pass: 'ALL', key: 'tile_deepsea', terrain: 'deepsea' },
  i: { height: 'LOW', build: 'ALL', pass: 'ALL', key: 'tile_infection', terrain: 'infection' },
});

/**
 * Tile keys whose mechanism refuses deployment although the level's buildableType allows it: 深水区 tile_deepsea (PRTS
 * 深水区 地形信息 "部署类型 全部位 … 地形机制 拒绝部署（待补充）"; PRTS 作战机制: the 地形标记 AdvancedBuildableMask —
 * 深水 among them — "限制玩家仅能部署匹配的单位于其上"; the season-1 战场#05 puts a 特制水上平台 — "在水上建立可以部署
 * 任意单位的平台" — on every one of its 深水区 tiles). Shared with tools/build-data.mjs (the stages.json legend's
 * `buildable`).
 */
export const DEPLOY_REFUSED_TILES = Object.freeze(new Set(['tile_deepsea']));

/**
 * The hand and 临时整备区 tiles of a field (never a battle tile, though HIGH with buildableType ALL): tile_achand, and
 * tile_acbag — 规程 (act3autochess) puts its 临时整备区 slots, the default season's tile_achand without isValidHand, on
 * this tile of its own (规程's 装备区). Shared with tools/build-data.mjs (deployTiles) and the 联防 field's tile set (bonds/addon).
 * Their effective `build` is NONE here (normalizeLegendEntry), as the 深水区's: the boss field's rect holds them (rows
 * 0–1), and every automatic placement (canStand: summon tiles, the 突袭 landing) once took them for free ranged tiles —
 * 黑键's S2 旧日残影 stood in the hand and the 装备区 (AutoChessBattleUtil.IsBattleField: every map tile but the hand).
 */
export const HAND_TILES = Object.freeze(new Set(['tile_achand', 'tile_acbag']));

/** @type {Record<string, string>} */
const TERRAIN_BY_KEY = { tile_mire: 'mire', tile_smog: 'smog', tile_deepsea: 'deepsea', tile_infection: 'infection', tile_deepwater: 'deepsea', tile_speedup: 'speedup', tile_duel_grassland: 'grassland' };
/** @type {Record<string, string>} */
const SPECIAL_BY_KEY = { tile_start: 'start', tile_end: 'end', tile_telin: 'telin', tile_telout: 'telout' };

/** @param {unknown} v */
function normPass(v) {
  if (v === true) return 'ALL';
  if (v === false) return 'NONE';
  const s = String(v ?? '').toUpperCase();
  if (s === 'ALL' || s === 'GROUND' || s === 'WALK') return 'ALL';
  if (s.includes('FLY')) return 'FLY';
  if (s === 'NONE' || s === '') return 'NONE';
  return 'ALL';
}

/**
 * A stage legend's entry in one of its formats (the research files', build-data's).
 * @typedef {{ tileKey?: string, key?: string, tile?: string, height?: unknown, heightType?: unknown, build?: unknown, buildable?: unknown,
 *   buildableType?: unknown, pass?: unknown, passable?: unknown, passableMask?: unknown, groundPassable?: unknown, flyPassable?: unknown,
 *   terrain?: string | null, special?: string | null }} LegendEntry
 */

/** Normalise one legend entry (any known format) into `{ height, build, pass, key, terrain, special }`.
 * @param {string} glyph @param {LegendEntry | null | undefined} e the stage legend's entry @returns {TileInfo} */
export function normalizeLegendEntry(glyph, e) {
  const base = DEFAULT_LEGEND[glyph] || { height: 'LOW', build: 'NONE', pass: 'ALL', key: 'tile_floor' };
  if (!e || typeof e !== 'object') return { ...base, glyph };
  const key = e.tileKey ?? e.key ?? e.tile ?? base.key;
  const heightRaw = e.height ?? e.heightType;
  const height = heightRaw == null ? base.height : (/HIGH/i.test(String(heightRaw)) ? 'HIGH' : 'LOW');
  const buildRaw = e.build ?? e.buildable ?? e.buildableType;
  const build = DEPLOY_REFUSED_TILES.has(key) || HAND_TILES.has(key) ? 'NONE'
    : buildRaw == null ? base.build : (buildRaw === true ? 'ALL' : buildRaw === false ? 'NONE' : String(buildRaw).toUpperCase());
  let pass;
  if (e.pass != null) pass = normPass(e.pass);
  else if (e.passable != null || e.passableMask != null) pass = normPass(e.passable ?? e.passableMask);
  else if (e.groundPassable != null) pass = e.groundPassable ? 'ALL' : (e.flyPassable === false ? 'NONE' : 'FLY');
  else pass = base.pass;
  const terrain = e.terrain ?? TERRAIN_BY_KEY[key] ?? base.terrain ?? null;
  const special = e.special ?? SPECIAL_BY_KEY[key] ?? base.special ?? null;
  return { glyph, key, height, build, pass, terrain, special };
}

const EMPTY_TILE = Object.freeze({ glyph: 'X', key: 'tile_forbidden', height: 'HIGH', build: 'NONE', pass: 'NONE', terrain: null, special: null });

/**
 * A melee operator may stand on this terrain: LOW ground buildable for ALL or MELEE. It blocks ground enemies there only
 * where ground units can pass — never on a fenced 围墙 / 围栏 tile (Battle._blockerFor, DESIGN §21.23).
 */
/** @param {TileInfo} t */
function isBlockableTile(t) { return t.height === 'LOW' && (t.build === 'ALL' || t.build === 'MELEE'); }

/** What the grid reads of a stage entry. @typedef {{ rows?: unknown, legend?: Record<string, LegendEntry> | null, [key: string]: unknown }} GridStage */

export class Grid {
  /**
   * @param {GridStage | null | undefined} stage stage entry (rows bottom-first)
   * @param {{r0:number,r1:number,c0:number,c1:number}} rect inclusive simulation bounds
   */
  constructor(stage, rect) {
    /** @type {GridStage} */
    this.stage = stage || {};
    this.rect = rect;
    this.rows = ROWS;
    this.cols = COLS;
    const rows = Array.isArray(this.stage.rows) ? this.stage.rows : [];
    const legend = this.stage.legend || {};
    /** @type {Map<string, Readonly<TileInfo>>} */
    const cache = new Map();
    const info = (/** @type {string} */ g) => {
      if (!cache.has(g)) cache.set(g, Object.freeze(normalizeLegendEntry(g, legend[g])));
      return /** @type {Readonly<TileInfo>} */ (cache.get(g));
    };
    /** @type {Readonly<TileInfo>[]} */
    this.tiles = new Array(ROWS * COLS);
    for (let r = 0; r < ROWS; r++) {
      const line = typeof rows[r] === 'string' ? rows[r] : (Array.isArray(rows[r]) ? rows[r].join('') : '');
      for (let c = 0; c < COLS; c++) {
        const g = line[c];
        this.tiles[r * COLS + c] = g ? info(g) : EMPTY_TILE;
      }
    }
    /** 1 = walkable 深水区 (terrain 'deepsea': tile_deepsea / tile_deepwater) */
    this.deepWater = new Uint8Array(ROWS * COLS);
    for (let k = 0; k < ROWS * COLS; k++) {
      const t = this.tiles[k];
      this.deepWater[k] = t.pass === 'ALL' && t.terrain === 'deepsea' ? 1 : 0;
    }
    /** obstacle bits per tile (OB_BLOCK | OB_CRATE) */
    this.obstacle = new Uint8Array(ROWS * COLS);
    this.version = 0;
    /** @type {Map<string, FlowField>} */
    this._fields = new Map();
  }

  /** @param {number} r @param {number} c */
  key(r, c) { return r * COLS + c; }
  /** @param {number} r @param {number} c */
  inBounds(r, c) { return r >= 0 && r < ROWS && c >= 0 && c < COLS; }
  /** @param {number} r @param {number} c */
  inRect(r, c) { const R = this.rect; return r >= R.r0 && r <= R.r1 && c >= R.c0 && c <= R.c1; }
  /** Tile info (frozen) or an impassable placeholder outside the stage. @param {number} r @param {number} c */
  tile(r, c) { return this.inBounds(r, c) ? this.tiles[r * COLS + c] : EMPTY_TILE; }

  /** Ground units may stand / be placed here (inside the rect, terrain passable, no obstacle of any kind).
   * @param {number} r @param {number} c @param {boolean} [ignoreObstacles] */
  groundPassable(r, c, ignoreObstacles = false) {
    if (!this.inRect(r, c)) return false;
    const t = this.tiles[r * COLS + c];
    if (t.pass !== 'ALL') return false;
    return ignoreObstacles || !this.obstacle[r * COLS + c];
  }

  /** Walkable for the flow field: in the rect, terrain passable for WALK, not hard-blocked (crates ARE walkable).
   * @param {number} r @param {number} c @param {boolean} [ignoreObstacles] */
  walkable(r, c, ignoreObstacles = false) {
    if (!this.inRect(r, c)) return false;
    const k = r * COLS + c;
    if (this.tiles[k].pass !== 'ALL') return false;
    return ignoreObstacles || !(this.obstacle[k] & OB_BLOCK);
  }

  /** @param {number} r @param {number} c */
  flyPassable(r, c) { return this.inRect(r, c) && this.tile(r, c).pass !== 'NONE'; }

  /**
   * Whether a unit may be placed on this tile (every automatic placement: the 突袭 landing tile, tactical points, summon
   * tiles). `ranged` units may also use LOW ALL/MELEE tiles (DESIGN §3). The effective `build` refuses the 深水区
   * (DEPLOY_REFUSED_TILES); a hard-blocked tile (OB_BLOCK: a 射击台 switched on by a map card, a mound) takes no melee
   * unit — the match's deploy map makes a 射击台 ranged-only (server/match/board.js).
   * @param {number} r @param {number} c @param {{ ranged?: boolean }} [opts]
   */
  canStand(r, c, { ranged = false } = {}) {
    const t = this.tile(r, c);
    if (t.build === 'NONE') return false;
    if (ranged) return t.build === 'ALL' || t.build === 'RANGED' || (t.height === 'LOW' && t.build === 'MELEE');
    if (this.inBounds(r, c) && (this.obstacle[r * COLS + c] & OB_BLOCK)) return false;
    return t.height === 'LOW' && (t.build === 'ALL' || t.build === 'MELEE');
  }

  /** @param {number} r @param {number} c */
  isLow(r, c) { return this.tile(r, c).height === 'LOW'; }

  /** Ground a melee operator can be deployed on (LOW, buildable ALL / MELEE) — terrain only; blocking: isBlockableTile.
   * @param {number} r @param {number} c */
  blockable(r, c) { return isBlockableTile(this.tile(r, c)); }

  /**
   * Toggle an obstacle. `kind` 'block' (default: impassable — platforms, mounds, content) or 'crate' (obstacle-like:
   * walkable at OBSTACLE_COST, blocks line of sight). Each kind is its own bit, so a crate turned into a platform on
   * the same tile (map cards) stays consistent whatever the order of the two calls.
   * @param {number} r @param {number} c @param {unknown} on @param {string} [kind]
   */
  setObstacle(r, c, on, kind = 'block') {
    if (!this.inBounds(r, c)) return;
    const k = r * COLS + c;
    const bit = kind === 'crate' ? OB_CRATE : OB_BLOCK;
    const v = on ? (this.obstacle[k] | bit) : (this.obstacle[k] & ~bit);
    if (this.obstacle[k] === v) return;
    this.obstacle[k] = v;
    this.version++;
    this._fields.clear();
  }

  /** Any obstacle (crate or block) on the tile. @param {number} r @param {number} c */
  isObstacle(r, c) { return this.inBounds(r, c) && this.obstacle[r * COLS + c] !== 0; }
  /** An obstacle-like (cost-1000) crate on the tile. @param {number} r @param {number} c */
  isCrate(r, c) { return this.inBounds(r, c) && (this.obstacle[r * COLS + c] & OB_CRATE) !== 0; }
  /** A hard block (platform / mound / content) on the tile. @param {number} r @param {number} c */
  isBlocked(r, c) { return this.inBounds(r, c) && (this.obstacle[r * COLS + c] & OB_BLOCK) !== 0; }

  /** List tiles of a given special kind ('start'|'end'|'telin'|'telout') inside the rect. @param {string} kind */
  specialTiles(kind) {
    /** @type {Array<[number, number]>} */
    const out = [];
    const R = this.rect;
    for (let r = R.r0; r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) if (this.tile(r, c).special === kind) out.push([r, c]);
    return out;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // official flow field (research 08 §3.4)

  /**
   * Flow field toward (er, ec). `allowDiagonal` false ⇒ line of sight only along a row or a column (every autochess
   * route allows diagonals). `ignoreObstacles` ⇒ blocks and crates are ignored (fallback when the goal is walled off).
   * @param {number} er @param {number} ec @param {{ allowDiagonal?: boolean, ignoreObstacles?: boolean }} [opts]
   * @returns {FlowField}
   */
  flowField(er, ec, { allowDiagonal = true, ignoreObstacles = false } = {}) {
    er |= 0; ec |= 0;
    const ck = `${er},${ec},${allowDiagonal ? 1 : 0},${ignoreObstacles ? 1 : 0}`;
    const hit = this._fields.get(ck);
    if (hit) return hit;
    const f = this._buildField(er, ec, allowDiagonal, ignoreObstacles);
    if (this._fields.size >= FIELD_CACHE_MAX) this._fields.delete(/** @type {string} */ (this._fields.keys().next().value));
    this._fields.set(ck, f);
    return f;
  }

  /** @param {number} er @param {number} ec @param {boolean} allowDiagonal @param {boolean} ignore @returns {FlowField} */
  _buildField(er, ec, allowDiagonal, ignore) {
    const N = ROWS * COLS;
    if (!this.inBounds(er, ec)) {
      const none = new Int32Array(N).fill(-1);
      return { dest: -1, dist: none, parent: none, next: none, len: null, version: this.version, allowDiagonal, ignore };
    }
    const dest = er * COLS + ec;
    const { dist, parent } = this._spfa(dest, ignore);
    // Route.Node.CheckObstacleLikeOrInvalid: no distance (it cannot be walked, or the destination not reached from it) or a crate
    const clear = (/** @type {number} */ r, /** @type {number} */ c) => dist[r * COLS + c] >= 0 && (ignore || !(this.obstacle[r * COLS + c] & OB_CRATE));
    const next = smoothChains(parent, dist, allowDiagonal ? (a, b) => lineClear(a, b, clear) : (a, b) => segmentClear(a, b, clear));
    return { dest, dist, parent, next, len: null, version: this.version, allowDiagonal, ignore };
  }

  /**
   * FIFO SPFA from `dest` (walkable or not) with the official neighbour order and move costs.
   * @param {number} dest @param {boolean} ignore
   */
  _spfa(dest, ignore) {
    const N = ROWS * COLS;
    const dist = new Int32Array(N).fill(-1);
    const parent = new Int32Array(N).fill(-1);
    const inQ = new Uint8Array(N);
    const q = new Int32Array(N * 4 + 8);
    let qh = 0, qt = 0;
    const push = (/** @type {number} */ k) => {
      if (qt >= q.length) { q.copyWithin(0, qh, qt); qt -= qh; qh = 0; }
      q[qt++] = k;
    };
    dist[dest] = 0;
    push(dest);
    inQ[dest] = 1;
    while (qh < qt) {
      const cur = q[qh++];
      inQ[cur] = 0;
      const r = (cur / COLS) | 0, c = cur - r * COLS;
      for (let i = 0; i < 4; i++) {
        const nr = r + FOUR_WAYS[i][0], nc = c + FOUR_WAYS[i][1];
        if (!this.walkable(nr, nc, ignore)) continue;
        const nb = nr * COLS + nc;
        const nd = dist[cur] + (!ignore && (this.obstacle[nb] & OB_CRATE) ? OBSTACLE_COST : 1);
        if (dist[nb] < 0 || nd < dist[nb]) {
          dist[nb] = nd;
          parent[nb] = cur;
          if (!inQ[nb]) { push(nb); inQ[nb] = 1; }
        }
      }
    }
    return { dist, parent };
  }

  /** Geometric length (tiles) of the smoothed route from tile key k to the field's destination (memoised).
   * @param {FlowField | null | undefined} f @param {number} k */
  fieldLength(f, k) {
    if (!f || k < 0 || f.dist[k] < 0) return Infinity;
    if (!f.len) f.len = new Float64Array(ROWS * COLS).fill(-1);
    /** @type {number[]} */
    const stack = [];
    let x = k;
    while (x >= 0 && f.len[x] < 0) {
      if (x === f.dest || f.next[x] < 0) { f.len[x] = 0; break; }
      stack.push(x);
      x = f.next[x];
      if (stack.length > ROWS * COLS) return Infinity; // cannot happen (dist strictly decreases); defensive
    }
    for (let i = stack.length - 1; i >= 0; i--) {
      const a = stack[i], b = f.next[a];
      const ar = (a / COLS) | 0, ac = a - ar * COLS, br = (b / COLS) | 0, bc = b - br * COLS;
      f.len[a] = f.len[b] + hypot(br - ar, bc - ac);
    }
    return f.len[k];
  }

  /**
   * Smoothed waypoints [[r,c]…] from (sr,sc) to (er,ec) along the flow field (start and goal included), or null when
   * the start cannot reach the goal. With `ignoreObstacles` the field ignores blocks and crates.
   * @param {number} sr @param {number} sc @param {number} er @param {number} ec
   * @param {{ ignoreObstacles?: boolean, allowDiagonal?: boolean }} [opts] @returns {number[][] | null}
   */
  waypoints(sr, sc, er, ec, { ignoreObstacles = false, allowDiagonal = true } = {}) {
    if (!this.inBounds(sr, sc) || !this.inBounds(er, ec)) return null;
    const start = sr * COLS + sc;
    const goal = er * COLS + ec;
    if (start === goal) return [[sr, sc]];
    const f = this.flowField(er, ec, { ignoreObstacles, allowDiagonal });
    if (f.dist[start] < 0) return null;
    const out = [[sr, sc]];
    let k = start, guard = ROWS * COLS;
    while (k !== goal && guard-- > 0) {
      k = f.next[k];
      if (k < 0) return null;
      out.push([(k / COLS) | 0, k % COLS]);
    }
    return out;
  }

  /**
   * Tiles crossed by the enemy route from (sr,sc) to (er,ec): the smoothed waypoints joined by their lines (walkLine)
   * (start and goal included; consecutive tiles are 8-neighbours). null when unreachable (unless ignoreObstacles).
   * @param {number} sr @param {number} sc @param {number} er @param {number} ec @param {{ ignoreObstacles?: boolean }} [opts]
   */
  findPath(sr, sc, er, ec, { ignoreObstacles = false } = {}) {
    const wp = this.waypoints(sr, sc, er, ec, { ignoreObstacles });
    if (!wp) return null;
    const out = [wp[0]];
    for (let i = 1; i < wp.length; i++) {
      const seg = bresenhamTiles(wp[i - 1], wp[i]);
      for (let j = 1; j < seg.length; j++) out.push(seg[j]);
    }
    return out;
  }

  /** Length (tiles) of a polyline of [r,c] points. @param {ReadonlyArray<ReadonlyArray<number>>} pts */
  static pathLength(pts) {
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return len;
  }
}

/**
 * @typedef {object} FlowField
 * @property {number} dest destination tile key (-1 outside the grid)
 * @property {Int32Array} dist SPFA distance to the destination (-1 = unreachable)
 * @property {Int32Array} parent raw SPFA parent
 * @property {Int32Array} next the tile to walk straight toward (the smoothed parent)
 * @property {number} version the grid version it was made for
 * @property {boolean} allowDiagonal
 * @property {boolean} ignore
 * @property {Float64Array|null} len memoised smoothed length (fieldLength)
 */

/**
 * Row-major, in-place smoothing (client `_PostprocessAndMakeNextMapSmoothly`): each tile's pointer jumps along its chain
 * (already smoothed pointers for tiles processed earlier) while `los(tile, ancestor)` holds. Returns the smoothed pointers.
 * @param {Int32Array} parent @param {Int32Array} dist @param {(a: number, b: number) => boolean} los
 */
function smoothChains(parent, dist, los) {
  const next = new Int32Array(parent);
  for (let n = 0; n < next.length; n++) {
    if (dist[n] < 0 || next[n] < 0) continue;
    let b = next[n];
    while (next[b] >= 0 && los(n, next[b])) b = next[b];
    next[n] = b;
  }
  return next;
}

/**
 * The tiles of the client's line between two tiles (`SPFA._RaycastBresenhamLine`): always walked along the longer axis (the
 * columns when equal) from its lower end, so the line is the same both ways; the error starts at −length and a diagonal
 * step is taken as soon as it reaches 0. `tile(r, c, side)` is called for each, and with `side` true for the two tiles
 * beside a diagonal step; a false ends the walk and is returned.
 * @param {number} r0 @param {number} c0 @param {number} r1 @param {number} c1 @param {(r: number, c: number, side: boolean) => boolean} tile
 */
function walkLine(r0, c0, r1, c1, tile) {
  const steep = Math.abs(r1 - r0) > Math.abs(c1 - c0);
  let x = steep ? r0 : c0, y = steep ? c0 : r0, x1 = steep ? r1 : c1, y1 = steep ? c1 : r1;
  if (x1 < x) { [x, x1] = [x1, x]; [y, y1] = [y1, y]; }
  const at = (/** @type {number} */ u, /** @type {number} */ v, /** @type {boolean} */ side) => (steep ? tile(u, v, side) : tile(v, u, side));
  const dx = x1 - x, dy = Math.abs(y1 - y), s = y < y1 ? 1 : -1;
  for (let err = -dx; x <= x1; x++) {
    if (!at(x, y, false)) return false;
    err += 2 * dy;
    if (x < x1 && err >= 0) {
      if (!at(x, y + s, true) || !at(x + 1, y, true)) return false;
      y += s;
      err -= 2 * dx;
    }
  }
  return true;
}

/**
 * Line of sight between tile keys a and b (client `SPFA._RaycastBresenhamLine`): the line's tiles and those beside its
 * diagonal steps clear, and the whole rectangle between them (`_CheckRectangeAllClear`) when they are at most one row or
 * one column apart.
 * @param {number} a @param {number} b @param {(r: number, c: number) => boolean} clear
 */
function lineClear(a, b, clear) {
  const r0 = (a / COLS) | 0, c0 = a - r0 * COLS, r1 = (b / COLS) | 0, c1 = b - r1 * COLS;
  if (Math.min(Math.abs(r1 - r0), Math.abs(c1 - c0)) < 2) {
    for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) if (!clear(r, c)) return false;
    return true;   // (the line lies in it)
  }
  return walkLine(r0, c0, r1, c1, clear);
}

/** Row / column line of sight (client `_RaycastSegmentLine`, routes without diagonal moves).
 * @param {number} a @param {number} b @param {(r: number, c: number) => boolean} clear */
function segmentClear(a, b, clear) {
  let r = (a / COLS) | 0, c = a - r * COLS;
  const r1 = (b / COLS) | 0, c1 = b - r1 * COLS;
  if (r !== r1 && c !== c1) return false;
  const sr = Math.sign(r1 - r), sc = Math.sign(c1 - c);
  if (!clear(r, c)) return false;
  while (r !== r1 || c !== c1) {
    r += sr; c += sc;
    if (!clear(r, c)) return false;
  }
  return true;
}

/** Tiles of the client's line [r0,c0] → [r1,c1], in that order (walkLine).
 * @param {ReadonlyArray<number>} a @param {ReadonlyArray<number>} b */
export function bresenhamTiles(a, b) {
  /** @type {number[][]} */
  const out = [];
  walkLine(a[0], a[1], b[0], b[1], (r, c, side) => { if (!side) out.push([r, c]); return true; });
  return out[0][0] === a[0] && out[0][1] === a[1] ? out : out.reverse();
}
