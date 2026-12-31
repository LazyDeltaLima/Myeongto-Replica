// server/sim/body.js — where a unit can be hit: the ONE helper behind every range test that targets enemies (user
// playtest #5 item 10: "大体型的关底boss实际受击判定范围很小…原版是很大的一片区域").
//
// Regular units are a point with a collider: an operator's ATTACK range and a skill's attack range (the tiles a skill
// hits or selects in) take an enemy whose collider circle (colliderRadius: constants.js ENEMY_COLLIDER_RADIUS 0.1, the
// client's root CircleCollider2D, or the enemy's own radius from its prefab — data `hitRadius`, 魂灵涡流 0.25; PRTS
// 作战机制 "索敌抬手等均使用碰撞箱") overlaps one of its tiles — colliderKeys / bodyInRange,
// maintainer decision 2026-10-17 —; a skill's AUTO-TRIGGER check of its range tiles (client `_CheckContainsPosition`) and
// a TILE rule the client runs on the enemy's current tile (terrain, tile listeners, tile selectors, "所在格" effects; a
// trap or mark the client selects through a range takes the collider) take the tile containing the position —
// rounded half to even (detmath roundHalfEven; PRTS 作战机制 "受击方坐标经round函数取整(四舍六入五成双)得到其所属格
// 坐标"), bodyKeys / bodyInKeys / bodyOnTile —; a radius takes the
// position (DESIGN §3). Huge units (巨型单位 — enemy data `hitArea`, tools/build-data.mjs
// enemyGiantBoss: the root BoxCollider2D of an enemy prefab — the EnemyGiantBoss ones and 冲击之械; PRTS "巨型单位：受击判定区域为长4.95、宽2.95的长方形，向上偏移1.0") are hit anywhere on a rectangle
// `w` tiles along the columns × `h` along the rows, centred on their position moved `dx` columns right and `dy` rows
// up:
//   * grid ranges / tile rules: the unit occupies every tile its rectangle overlaps (the rectangle is its collider —
//     no 0.1 circle is added; PRTS 作战机制 "巨型BOSS单位的每一个
//     占据的格子都可以让其本身通过格子判定"; an operator's range — 1×1 tile squares — touches the rectangle exactly then):
//     a 4.95 × 2.95 area centred on a tile covers that 5 × 3 block;
//   * radius rules (auras, AoE around a point or a unit): the distance from the point to the rectangle (0 inside it)
//     [ASSUMED: PRTS 作战机制 calls collider tests "the most common"];
//   * the splash of an attack (ai.js resolveHit, the 投掷手 aftershocks) is a circle collider: it touches the rectangle
//     (Battle.foesInColliderRadius, docs/rules/sim.md 「원 충돌체로 고르는 스플래시」);
//   * a 中点判定 radius (PRTS 作战机制: "中点判定…案例：阻挡，酒神1天赋的1.3溅射半径"): every enemy, a huge one too, counts by
//     its position (Battle.enemiesInRadius(x, y, r, true) — the kits' own areas centred on an enemy).
// The unit's own position stays its 判定中心: projectiles fly to it, its own attacks and radii measure from it, and it
// is the centre of splash on it (PRTS 分支特性信息: 投掷物会抵达目标的判定中心…巨型单位的模型中心具有一定偏移). Body size
// plays no part in blocking or movement — every huge unit here is 自缚 + 无法被阻挡 (PRTS 天赋; content/bosses.js
// SELF_BOUND: persistent noMove + unblockable from spawn) or 冲击之械, a flying unit its kit holds or moves itself
// (content/bosses.js kitArmor; never blocked: it flies). Also by position: movement, pathing and terrain on the
// enemy's tile, tile-entry tracking (雪境 tiles), placement heuristics and distance-scaled numbers, and the range keys
// taken from blocked enemies (a huge unit is never blocked).
// Pure functions of (x, y, hitArea); no battle state — also used for the client's picking (render/pick.js mirrors
// `hitRect`).

import { ROWS, COLS, ENEMY_COLLIDER_RADIUS } from './constants.js';
import { hypot, roundHalfEven } from './detmath.js';
import { toLocal } from './dir.js';

/**
 * What the body helpers read of a unit (a Unit, or a stand-in a kit builds): its position, a huge unit's hit area
 * (normHitArea), an enemy's collider radius, its side.
 * @typedef {{ x: number, y: number, hitArea?: { w: number, h: number, dx: number, dy: number } | null, colR?: number,
 *   side?: string }} BodyLike
 * Tile keys (row × COLS + col): a Set / Map — anything with `has` — or an array.
 * @typedef {ReadonlySet<number> | ReadonlyMap<number, unknown> | readonly number[]} TileKeys
 */

/**
 * Validated hit area of a data record (`{ w, h, dx, dy }`, tiles) or null for a regular (point) unit.
 * @param {any} a
 */
export function normHitArea(a) {
  if (!a || typeof a !== 'object') return null;
  const w = Number(a.w), h = Number(a.h), dx = Number(a.dx ?? 0), dy = Number(a.dy ?? 0);
  if (!(w > 0) || !(h > 0) || !Number.isFinite(w) || !Number.isFinite(h) || !Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  return Object.freeze({ w, h, dx, dy });
}

/**
 * The radius of a point unit's collider circle: the enemy's own (`colR`, set on spawn from its data `hitRadius` — the
 * prefab root's CircleCollider2D where it is not the regular 0.1, tools/build-data.mjs enemyGiantBoss), else
 * ENEMY_COLLIDER_RADIUS. docs/rules/sim.md 「적마다 다른 충돌체 반지름」.
 * @param {{ colR?: number }} u
 */
export function colliderRadius(u) {
  return u.colR ?? ENEMY_COLLIDER_RADIUS;
}

/** The world rectangle `{ x0, x1, y0, y1 }` of a huge unit, or null for a point unit (no `hitArea`). @param {BodyLike | null | undefined} u */
export function hitRect(u) {
  const a = u && u.hitArea;
  if (!a) return null;
  const cx = /** @type {BodyLike} */ (u).x + a.dx, cy = /** @type {BodyLike} */ (u).y + a.dy;
  return { x0: cx - a.w / 2, x1: cx + a.w / 2, y0: cy - a.h / 2, y1: cy + a.h / 2 };
}

/** Tile key of a unit's position (-1 off the grid). @param {BodyLike} u */
function posKey(u) {
  const r = roundHalfEven(u.y), c = roundHalfEven(u.x);
  return r < 0 || r >= ROWS || c < 0 || c >= COLS ? -1 : r * COLS + c;
}

/**
 * Tile keys (row × COLS + col) the unit occupies: a point unit the tile of its position ([] off the grid), a huge unit
 * every tile its rectangle overlaps (open intervals: a tile only touched along an edge is not overlapped).
 * @param {BodyLike} u @returns {number[]}
 */
export function bodyKeys(u) {
  const R = hitRect(u);
  if (!R) { const k = posKey(u); return k < 0 ? [] : [k]; }
  const out = [];
  const r0 = Math.max(0, Math.floor(R.y0 + 0.5 + 1e-9)), r1 = Math.min(ROWS - 1, Math.ceil(R.y1 - 0.5 - 1e-9));
  const c0 = Math.max(0, Math.floor(R.x0 + 0.5 + 1e-9)), c1 = Math.min(COLS - 1, Math.ceil(R.x1 - 0.5 - 1e-9));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) out.push(r * COLS + c);
  return out;
}

/** Does the unit occupy tile (r, c)? @param {BodyLike} u @param {number} r @param {number} c */
export function bodyOnTile(u, r, c) {
  const R = hitRect(u);
  if (!R) return roundHalfEven(u.y) === r && roundHalfEven(u.x) === c;
  return c + 0.5 > R.x0 + 1e-9 && c - 0.5 < R.x1 - 1e-9 && r + 0.5 > R.y0 + 1e-9 && r - 0.5 < R.y1 - 1e-9;
}

/**
 * Does the unit occupy any tile of `keys` (tile keys: a Set / Map — anything with `has` — or an array)? The TILE rule
 * (格子判定: its position's tile, a huge unit's rectangle); a range test uses bodyInRange.
 * @param {BodyLike | null | undefined} u @param {TileKeys | null | undefined} keys
 */
export function bodyInKeys(u, keys) {
  if (!u || !keys) return false;
  const has = typeof /** @type {ReadonlySet<number>} */ (keys).has === 'function' ? (/** @type {number} */ k) => /** @type {ReadonlySet<number>} */ (keys).has(k) : (/** @type {number} */ k) => /** @type {readonly number[]} */ (keys).includes(k);
  if (!u.hitArea) { const k = posKey(u); return k >= 0 && has(k); }
  for (const k of bodyKeys(u)) if (has(k)) return true;
  return false;
}

/**
 * Tile keys a RANGE test sees the unit on: a huge unit its rectangle's tiles (bodyKeys); a point enemy every tile its
 * collider circle — radius colliderRadius around its position — overlaps (open: a tile the circle only touches is not
 * overlapped; one to four tiles at 0.1 or 0.25, off-grid tiles dropped), so an enemy within its radius (0.1) of a range
 * tile's edge is in range.
 * An ally (allies stand on their tile, never tested against an enemy-search range) gets the tile of its position.
 * @param {BodyLike} u @returns {number[]}
 */
export function colliderKeys(u) {
  if (u.hitArea || u.side === 'ally') return bodyKeys(u);
  const rho = colliderRadius(u), x = u.x, y = u.y;
  const r0 = Math.max(0, Math.floor(y - rho + 0.5 + 1e-9)), r1 = Math.min(ROWS - 1, Math.ceil(y + rho - 0.5 - 1e-9));
  const c0 = Math.max(0, Math.floor(x - rho + 0.5 + 1e-9)), c1 = Math.min(COLS - 1, Math.ceil(x + rho - 0.5 - 1e-9));
  const out = [];
  for (let r = r0; r <= r1; r++) {
    const dy = y < r - 0.5 ? r - 0.5 - y : y > r + 0.5 ? y - r - 0.5 : 0;
    for (let c = c0; c <= c1; c++) {
      const dx = x < c - 0.5 ? c - 0.5 - x : x > c + 0.5 ? x - c - 0.5 : 0;
      // a diagonal tile only when the circle reaches past its corner (the side tiles are within rho by the bounds)
      if (dx > 0 && dy > 0 && dx * dx + dy * dy >= rho * rho) continue;
      out.push(r * COLS + c);
    }
  }
  return out;
}

/**
 * Is the unit in a RANGE of tile `keys` (a Set / Map — anything with `has` — or an array)? Its collider overlaps one of
 * them (colliderKeys): an attack range, a skill's or trait's range grid. Tile rules use bodyInKeys.
 * @param {BodyLike | null | undefined} u @param {TileKeys | null | undefined} keys
 */
export function bodyInRange(u, keys) {
  if (!u || !keys) return false;
  const has = typeof /** @type {ReadonlySet<number>} */ (keys).has === 'function' ? (/** @type {number} */ k) => /** @type {ReadonlySet<number>} */ (keys).has(k) : (/** @type {number} */ k) => /** @type {readonly number[]} */ (keys).includes(k);
  if (u.hitArea || u.side === 'ally') { for (const k of bodyKeys(u)) if (has(k)) return true; return false; }
  // colliderKeys without its array (kits call this per enemy on every aura tick)
  const rho = colliderRadius(u), x = u.x, y = u.y;
  const r0 = Math.max(0, Math.floor(y - rho + 0.5 + 1e-9)), r1 = Math.min(ROWS - 1, Math.ceil(y + rho - 0.5 - 1e-9));
  const c0 = Math.max(0, Math.floor(x - rho + 0.5 + 1e-9)), c1 = Math.min(COLS - 1, Math.ceil(x + rho - 0.5 - 1e-9));
  for (let r = r0; r <= r1; r++) {
    const dy = y < r - 0.5 ? r - 0.5 - y : y > r + 0.5 ? y - r - 0.5 : 0;
    for (let c = c0; c <= c1; c++) {
      const dx = x < c - 0.5 ? c - 0.5 - x : x > c + 0.5 ? x - c - 0.5 : 0;
      if (dx > 0 && dy > 0 && dx * dx + dy * dy >= rho * rho) continue;
      if (has(r * COLS + c)) return true;
    }
  }
  return false;
}

/** Is the unit in the range of the single tile (r, c) — its collider overlaps it (bodyInRange)? False off the grid.
 * @param {BodyLike | null | undefined} u @param {number} r @param {number} c */
export function bodyInRangeTile(u, r, c) {
  if (!u || r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
  return colliderKeys(u).includes(r * COLS + c);
}

/**
 * Tile key a range set (`unit.rangeKeySet`) is asked for: an ally's tile, an enemy's position tile (Math.round, no
 * bounds check — targeting.js tileKeyOf rounds half to even and gives −1 off the field: the two are not interchangeable).
 * @param {{ x: number, y: number, side?: string, tileR: number, tileC: number }} u
 */
export const rangeTileKey = (u) => (u.side === 'ally' ? u.tileR * COLS + u.tileC : Math.round(u.y) * COLS + Math.round(u.x));

/**
 * Is enemy `e`'s body on the straight line ahead of `u`: a tile of `u`'s own line, from its own tile to `ahead` steps in front?
 * @param {{ tileR: number, tileC: number, dir?: unknown }} u @param {BodyLike} e @param {number} [ahead]
 */
export function onFrontLine(u, e, ahead = Infinity) {
  for (const k of bodyKeys(e)) {
    const [lr, lc] = toLocal(Math.floor(k / COLS) - u.tileR, (k % COLS) - u.tileC, u.dir);
    if (lr === 0 && lc >= 0 && lc <= ahead) return true;
  }
  return false;
}

/** Is (r, c) the tile of the unit's position — the client's `Enemy.get_rootTile`, a huge enemy's too —, which a selector of
 * class `AdvancedSelectorBaseOnOwnerTile` (香槟炸弹, the 棋子 of 望 S1 / S2) compares with its owner's after its range query?
 * @param {BodyLike | null | undefined} u @param {number} r @param {number} c */
export function atRootTile(u, r, c) {
  return !!u && Math.round(u.y) === r && Math.round(u.x) === c;
}

/** Distance (tiles) from point (x, y) to the unit's body: its position, or its rectangle (0 inside).
 * @param {BodyLike} u @param {number} x @param {number} y */
export function bodyDist(u, x, y) {
  const R = hitRect(u);
  if (!R) return hypot(u.x - x, u.y - y);
  const dx = x < R.x0 ? R.x0 - x : x > R.x1 ? x - R.x1 : 0;
  const dy = y < R.y0 ? R.y0 - y : y > R.y1 ? y - R.y1 : 0;
  return hypot(dx, dy);
}

/** Distance from point p to segment a–b. @param {number} px @param {number} py @param {number} ax @param {number} ay @param {number} bx @param {number} by */
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const t = L > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
  return hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Is the unit's body within `r` tiles of point (x, y)? (the same ≤ r + 1e-9 test as Battle.enemiesInRadius)
 * @param {BodyLike} u @param {number} x @param {number} y @param {number} r */
export function bodyInRadius(u, x, y, r) {
  return bodyDist(u, x, y) <= r + 1e-9;
}

/** Does a circle of radius `r` around (x, y) — a CircleRange / PhysicsRange selector's CircleCollider2D, a 2D physics
 * overlap — touch the unit's collider: its circle (colliderRadius) or, for a huge unit, its rectangle?
 * @param {BodyLike} u @param {number} x @param {number} y @param {number} r */
export function colliderInCircle(u, x, y, r) {
  return bodyInRadius(u, x, y, hitRect(u) ? r : r + colliderRadius(u));
}

/**
 * Chebyshev reach in tiles from tile (r, c) to the unit's body (0 = it occupies that tile; 1 = one of the 8 tiles
 * around it; …): "周围八格"-style square areas centred on a tile.
 * @param {BodyLike} u @param {number} r @param {number} c
 */
export function bodyTileReach(u, r, c) {
  if (!u.hitArea) return Math.max(Math.abs(roundHalfEven(u.y) - r), Math.abs(roundHalfEven(u.x) - c));
  let best = Infinity;
  for (const k of bodyKeys(u)) {
    const kr = Math.floor(k / COLS), kc = k % COLS;
    const d = Math.max(Math.abs(kr - r), Math.abs(kc - c));
    if (d < best) best = d;
  }
  return best;
}
