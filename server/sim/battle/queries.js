// server/sim/battle/queries.js — Battle methods: queries: the enemy tile index, enemies / allies by tile keys,
// grid, radius and selectability, the ally targets (allies our attacks select like enemies), players, and the range
// rebuild of an ally (current, base and extra range keys).
// Installed on Battle.prototype by server/sim/Battle.js (a method container: never instantiated; `this` is the battle).

/** @import { Battle } from '../Battle.js' */
/** @import { Unit } from '../units.js' */
import { ROWS, COLS, ENEMY_COLLIDER_RADIUS } from '../constants.js';
import { toLocal } from '../dir.js';
import { absoluteRangeKeys, canTargetEnemy, extendedGrid, enemyStealthed } from '../targeting.js';
import { bodyKeys, bodyInRadius, bodyInRange, colliderRadius } from '../body.js';
import { roundHalfEven } from '../detmath.js';

/** ownRangeKeys' caches (without / with the 攻击距离 extend): per unit, the tile, facing, grid and extend its keys were built for.
 * @typedef {{ tile: number, dir: Unit['dir'], grid: ReadonlyArray<ReadonlyArray<number>>, ext: number, set: Set<number> }} OwnRange */
/** @type {WeakMap<Unit, OwnRange>} */
const OWN_RANGE = new WeakMap();
/** @type {WeakMap<Unit, OwnRange>} */
const OWN_RANGE_EXT = new WeakMap();

/** @param {number[]} a @param {number[]} b */
function sameKeys(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * Add enemy `e` to bucket `b`, keeping it in `deploySeq` order.
 * @param {Unit[]} b @param {Unit} e
 */
function fileBySeq(b, e) {
  let i = b.length;
  b.push(e);
  while (i > 0 && b[i - 1].deploySeq > e.deploySeq) { b[i] = b[i - 1]; i--; }
  b[i] = e;
}

/** @param {Unit[]} b @param {Unit} e */
function unfile(b, e) {
  const i = b.indexOf(e);
  if (i >= 0) b.splice(i, 1);
}

export class BattleQueries {
  /**
   * The tile buckets of the living enemies. Range buckets (`_eb`, body.js colliderKeys): a regular enemy on every tile its
   * collider circle overlaps (body.js colliderRadius: 0.1, 魂灵涡流 0.25) — the tile of its position and, within that
   * radius of an edge, the neighbours —, a huge one on every
   * tile its rectangle occupies; `_ebMulti` marks an enemy listed on more than one (enemiesInKeys lists it once). Tile
   * buckets (`_et`, body.js bodyKeys — the point): a regular enemy on the tile of its position, a huge one on its
   * rectangle's tiles. Each enemy is filed on its own (_indexEnemy: its tiles kept in `_ixT` / `_ixB`, refiled only when
   * they changed), so the index can follow an enemy as soon as it moved; a bucket lists its enemies in `deploySeq`
   * order. This files every enemy of the field.
   * @this {Battle}
   */
  _buildEnemyIndex() {
    const list = this.enemies;
    for (let i = 0, n = list.length; i < n; i++) this._indexEnemy(list[i]);
  }

  /**
   * File enemy `e` in the tile buckets where it stands now (none when it is down or hidden).
   * @param {Unit} e
   * @this {Battle}
   */
  _indexEnemy(e) {
    const on = e.alive && !e.hidden;
    if (e._ixT !== null && on === (e._ixT.length > 0 || e._ixB.length > 0) && e.x === e._ixX && e.y === e._ixY && !e.hitArea) return;
    e._ixX = e.x; e._ixY = e.y;
    // the common case: a regular enemy well inside one tile, filed on that tile alone already — nothing to move
    if (on && !e.hitArea && e._ixT !== null && e._ixT.length === 1 && e._ixB.length === 1) {
      const tr = roundHalfEven(e.y), tc = roundHalfEven(e.x), k = tr * COLS + tc;
      const inner = 0.5 - colliderRadius(e) - 1e-6;
      if (k === e._ixT[0] && k === e._ixB[0] && Math.abs(e.x - tc) < inner && Math.abs(e.y - tr) < inner) return;
    }
    const tk = this._ixTs, bk = this._ixBs;   // scratch: the tiles it is on now
    tk.length = 0; bk.length = 0;
    if (on) {
      if (e.hitArea) {
        for (const k of bodyKeys(e)) { tk.push(k); bk.push(k); }
      } else {
        // every tick for every enemy: colliderKeys / bodyKeys inlined without their arrays (the same tiles, same order)
        const rho = colliderRadius(e), rho2 = rho * rho;
        const x = e.x, y = e.y;
        const tr = roundHalfEven(y), tc = roundHalfEven(x);
        if (tr >= 0 && tr < ROWS && tc >= 0 && tc < COLS) tk.push(tr * COLS + tc);
        const r0 = Math.max(0, Math.floor(y - rho + 0.5 + 1e-9)), r1 = Math.min(ROWS - 1, Math.ceil(y + rho - 0.5 - 1e-9));
        const c0 = Math.max(0, Math.floor(x - rho + 0.5 + 1e-9)), c1 = Math.min(COLS - 1, Math.ceil(x + rho - 0.5 - 1e-9));
        for (let r = r0; r <= r1; r++) {
          const dy = y < r - 0.5 ? r - 0.5 - y : y > r + 0.5 ? y - r - 0.5 : 0;
          for (let c = c0; c <= c1; c++) {
            const dx = x < c - 0.5 ? c - 0.5 - x : x > c + 0.5 ? x - c - 0.5 : 0;
            if (dx > 0 && dy > 0 && dx * dx + dy * dy >= rho2) continue;
            bk.push(r * COLS + c);
          }
        }
      }
    }
    let ot = e._ixT, ob = e._ixB;
    if (ot === null) { ot = e._ixT = []; ob = e._ixB = []; }
    else if (sameKeys(ot, tk) && sameKeys(ob, bk)) return;
    else this._unindexEnemy(e);
    for (let i = 0; i < tk.length; i++) { fileBySeq(this._et[tk[i]], e); ot.push(tk[i]); }
    for (let i = 0; i < bk.length; i++) { fileBySeq(this._eb[bk[i]], e); ob.push(bk[i]); }
    e._ebMulti = bk.length > 1;
  }

  /**
   * Take enemy `e` out of the tile buckets.
   * @param {Unit} e
   * @this {Battle}
   */
  _unindexEnemy(e) {
    const ot = e._ixT, ob = e._ixB;
    if (ot === null) return;
    for (let i = 0; i < ot.length; i++) unfile(this._et[ot[i]], e);
    for (let i = 0; i < ob.length; i++) unfile(this._eb[ob[i]], e);
    ot.length = 0; ob.length = 0;
  }

  /**
   * Targetable enemies in the RANGE of tile `keys` (absolute tile keys — an operator's attack range, a skill's attack
   * range or the area it selects in): those whose collider overlaps one of them (body.js colliderKeys; the client's
   * target search is a 2D physics overlap of the range's tile boxes with the enemy's 0.1 circle), each listed once. The
   * auto-trigger check of a skill's range tiles and the tile rules use enemiesOnTiles, and so does an attacker whose range
   * lists the entities of its tiles instead of a physics overlap (profile `rangeTiles`: 谬因's AphrisRange).
   * @this {Battle}
   * @param {readonly number[] | null | undefined} keys @param {Unit | null} attacker @param {object | null} [profile]
   * @returns {Unit[]}
   */
  enemiesInKeys(keys, attacker, profile) {
    if (profile && /** @type {{ rangeTiles?: boolean }} */ (profile).rangeTiles) return this.enemiesOnTiles(keys, attacker, profile);
    /** @type {Unit[]} */
    const out = [];
    if (!keys) return out;
    /** @type {Set<object>|null} */
    let seen = null;   // the enemies listed on more than one tile (`_ebMulti`) already looked at in this call
    for (let i = 0; i < keys.length; i++) {
      const b = this._eb[keys[i]];
      if (!b || !b.length) continue;
      for (const e of b) {
        if (e._ebMulti) {
          if (seen === null) seen = new Set();
          else if (seen.has(e)) continue;
          seen.add(e);
        }
        if (e.alive && canTargetEnemy(attacker, e, profile)) out.push(e);
      }
    }
    if (this._allyTargets && this._allyTargets.size) this._pushAllyTargets(out, this.allyTargetsInKeys(keys, attacker), attacker, profile);
    return out;
  }

  /**
   * Append the registered ally targets (setAllyTarget: 白铁's 铁钳号·原型机) an ally `attacker`'s enemy selection takes, by
   * the same canTargetEnemy rule: the client files a unit under its side — the token prefab's `_sideType` ENEMY —, and a
   * selector's side check is `TargetOptions.m_targetSideMask & unit side` (TargetOptions.VerifyTarget), so every enemy
   * selector of our side — a skill's area, a splash, a summon's attack — takes it (maintainer decision 2026-11-11). An
   * enemy's selection never does (allyTargetsInKeys: no attacker of the enemy side; flag `enemyCamp` keeps the enemies'
   * own selections off it — targeting.js canTargetAlly / auraSelectable).
   * @this {Battle}
   * @param {Unit[]} out @param {Unit[]} list @param {Unit | null} attacker @param {object | null} [profile]
   */
  _pushAllyTargets(out, list, attacker, profile) {
    if (!list.length || (attacker && attacker.side !== 'ally')) return;
    for (const a of list) if (canTargetEnemy(attacker, a, profile)) out.push(a);
  }

  /**
   * Targetable enemies standing ON tile `keys` (the point: the tile of the position, a huge enemy's rectangle tiles —
   * body.js bodyKeys; a huge enemy is listed once): the auto-trigger check of a skill's range tiles (skills.js; client
   * `LitePhysicsUtil._CheckContainsPosition`, the position's tile only) and the tile rules the client runs on the
   * enemy's current tile — terrain, tile listeners, tile selectors, "所在格" effects —, which the 0.1 collider does not
   * widen (constants.js ENEMY_COLLIDER_RADIUS). Until the collider rule enemiesInKeys did this for every caller.
   * @this {Battle}
   * @param {readonly number[] | null | undefined} keys @param {Unit | null} attacker @param {object | null} [profile]
   * @returns {Unit[]}
   */
  enemiesOnTiles(keys, attacker, profile) {
    /** @type {Unit[]} */
    const out = [];
    if (!keys) return out;
    for (let i = 0; i < keys.length; i++) {
      const b = this._et[keys[i]];
      if (!b || !b.length) continue;
      for (const e of b) if (e.alive && (!e.hitArea || !out.includes(e)) && canTargetEnemy(attacker, e, profile)) out.push(e);
    }
    if (this._allyTargets && this._allyTargets.size) this._pushAllyTargets(out, this.allyTargetsInKeys(keys, attacker), attacker, profile);
    return out;
  }

  /**
   * Ally units an ally's attack selects like an enemy — the "ally targets" content registers (setAllyTarget): 白铁's
   * 铁钳号·原型机, a summon of the enemy camp that "可被我方干员攻击但不受伤害" (PRTS 铁钳号·原型机 备注 "该召唤物阵营为敌方";
   * upstream's 自选 白铁 kit, removed here). Those standing on one of `keys` (tile keys, or a Set of them), alive and deployed — never
   * `attacker` itself, and an ally target selects none. ai.js acquireTargets appends them after the enemies (their 嘲讽等级 −2
   * puts them last); enemiesInKeys / enemiesOnTiles / unitsInGrid / foesInRadius add them for an ally attacker. [] at once
   * while none is registered, so every other battle runs exactly as before.
   * @param {readonly number[] | Set<number> | null | undefined} keys @param {Unit | null} attacker @returns {Unit[]}
   * @this {Battle}
   */
  allyTargetsInKeys(keys, attacker) {
    const set = this._allyTargets;
    if (!set || !set.size || !keys || !attacker || set.has(attacker)) return [];
    const ks = keys instanceof Set ? keys : (keys === attacker.rangeKeys && attacker.rangeKeySet ? attacker.rangeKeySet : new Set(keys));
    /** @type {Unit[]} */
    const out = [];
    for (const a of set) if (a.alive && a.deployed && !a.hidden && ks.has(a.tileR * COLS + a.tileC)) out.push(a);
    return out;
  }

  /**
   * The registered ally targets within `r` of (x, y) (centre distance) — the radius form of allyTargetsInKeys, for a kit
   * whose area selection takes them too (upstream's 自选 艾丽妮 S3). [] while none is registered.
   * @param {number} x @param {number} y @param {number} r @param {Unit | null} attacker @returns {Unit[]}
   * @this {Battle}
   */
  allyTargetsInRadius(x, y, r, attacker) {
    const set = this._allyTargets;
    if (!set || !set.size || !attacker || set.has(attacker)) return [];
    const r2 = r * r + 1e-9;
    /** @type {Unit[]} */
    const out = [];
    for (const a of set) if (a.alive && a.deployed && !a.hidden && (a.x - x) * (a.x - x) + (a.y - y) * (a.y - y) <= r2) out.push(a);
    return out;
  }

  /**
   * Register (`on`) or drop an ally target (allyTargetsInKeys); one off the field is skipped while registered.
   * @param {Unit | null | undefined} unit @param {boolean} [on]
   * @this {Battle}
   */
  setAllyTarget(unit, on = true) {
    if (!unit || unit.side !== 'ally') return false;
    if (on) (this._allyTargets ??= new Set()).add(unit);
    else if (this._allyTargets) this._allyTargets.delete(unit);
    return true;
  }

  /**
   * Is `unit` a registered ally target (setAllyTarget)?
   * @param {Unit | null | undefined} unit
   * @this {Battle}
   */
  isAllyTarget(unit) {
    return !!(unit && this._allyTargets && this._allyTargets.has(unit));
  }

  /**
   * A living enemy standing ON one of `keys` (the point, as enemiesOnTiles — a skill's auto-trigger range tiles) —
   * targetable or not (stealthed, untargetable, asleep, flying): the 技能范围 trigger "技能范围内存在敌人（无视其不可选中）"
   * (skills.js SKILL_RANGE).
   * @param {readonly number[] | null | undefined} keys
   * @this {Battle}
   */
  anyEnemyOnTiles(keys) {
    if (!keys) return false;
    for (let i = 0; i < keys.length; i++) {
      const b = this._et[keys[i]];
      if (b && b.length) for (const e of b) if (e.alive && e.deployed) return true;
    }
    return false;
  }

  /**
   * Allies (not devices) within tiles `keys`, sorted by HP ratio (lowest first) that need healing. A `noHeal` (禁疗) ally
   * is left out unless the healer's profile heals it through its 禁疗 (`healThrough(healer, ally)`: 凯尔希's Mon3tr —
   * damage.js heal). A `trapCategory` one (entity category TRAP_OR_ITEM) is left out as well — the heal selectors take
   * `_targetCategory` 1 DEFAULT and the category check runs before every other one (Battle.allySelectable), the healer's
   * `healThrough` included; `opts.trapCategory`: a selector whose category takes TRAP_OR_ITEM.
   * @param {readonly number[] | Set<number> | null | undefined} keys @param {Unit | null} healer
   * @param {boolean} [includeElement] @param {{ trapCategory?: boolean }} [opts] @returns {Unit[]}
   * @this {Battle}
   */
  injuredAlliesInKeys(keys, healer, includeElement = false, opts) {
    /** @type {Unit[]} */
    const out = [];
    if (!keys) return out;
    const set = keys instanceof Set ? keys : (healer && healer.rangeKeys === keys && healer.rangeKeySet ? healer.rangeKeySet : new Set(keys));
    const through = healer && healer.profile && typeof healer.profile.healThrough === 'function' ? healer.profile.healThrough : null;
    for (const a of this.allyUnits) {
      if (!a.alive || !a.deployed || a.hidden || a.kind === 'device') continue;
      if (!set.has(a.tileR * COLS + a.tileC)) continue;
      if (a !== healer && a.s.flags.trapCategory && !opts?.trapCategory) continue;
      if (a !== healer && (((a.s.flags.noHeal || a.s.flags.isolated) && !(through && through(healer, a))) || (a.profile && a.profile.noHeal))) continue;
      const injured = a.hp < a.s.maxHp - 1e-6;
      const elem = includeElement && (a.elem.burn + a.elem.neural + a.elem.apoptosis + a.elem.erosion + a.elem.rampage) > 0;
      if (injured || elem) out.push(a);
    }
    out.sort((a, b) => a.hpRatio - b.hpRatio || a.deploySeq - b.deploySeq);
    return out;
  }

  /**
   * @param {Unit} unit
   * @this {Battle}
   */
  lowestHpAllyInRange(unit) {
    const l = this.injuredAlliesInKeys(unit.rangeKeys, unit);
    return l[0] ?? null;
  }

  /**
   * Units of the opposite side (or `side`) inside `grid` offsets relative to `unit` — a range: an enemy whose collider
   * overlaps one of its tiles (body.js bodyInRange), an ally on one of them.
   * @this {Battle}
   * @param {Unit} unit @param {ReadonlyArray<ReadonlyArray<number>> | null | undefined} grid
   * @param {{ side?: string | null, extend?: number }} [opts]
   */
  unitsInGrid(unit, grid, { side = null, extend = 0 } = {}) {
    const keys = absoluteRangeKeys(grid || unit.rangeGrid || [[0, 0]], Math.round(unit.y), Math.round(unit.x), unit.dir, extend);
    const want = side ?? (unit.side === 'ally' ? 'enemy' : 'ally');
    const set = new Set(keys);
    const out = [];
    const list = want === 'enemy' ? this.enemies : this.allyUnits;
    for (const x of list) {
      if (!x.alive || !x.deployed || x.hidden) continue;
      if (bodyInRange(x, set)) out.push(x);
    }
    // the registered ally targets an ally's enemy selection takes (_pushAllyTargets)
    if (want === 'enemy' && unit.side === 'ally' && this._allyTargets && this._allyTargets.size) out.push(...this.allyTargetsInKeys(set, unit));
    return out;
  }

  /**
   * Allies inside `unit`'s current range (for auras) — not the 孤立 ones ("无法被同阵营选中": 炎佑), `unit` aside, unless
   * `ignoreAllyTargetFree`: the client's TargetOptions option of that name lets a friendly selector take a 孤立 ally
   * (`TargetOptions._VerifyAdvanced`; the 鼓舞 auras of 魔王 S2 / S3 and 浊心斯卡蒂 S2 / S3 have it); never a `trapCategory`
   * one unless `trapCategory` (Battle.allySelectable). docs/rules/sim.md 「치료 금지와 孤立」. `own`: inside its own range
   * without any 攻击距离 extend instead (ownRangeKeys: a range box that is not `_extendable`).
   * @param {Unit} unit @param {{ ignoreAllyTargetFree?: boolean, trapCategory?: boolean, own?: boolean }} [opts]
   * @this {Battle}
   */
  alliesInGrid(unit, opts) {
    const set = opts?.own ? this.ownRangeKeys(unit) : unit.rangeKeySet || new Set(unit.rangeKeys || []);
    return this.allyUnits.filter((a) => a.alive && a.deployed && !a.hidden && a.kind !== 'device' && set.has(a.tileR * COLS + a.tileC)
      && this.allySelectable(a, unit, opts));
  }

  /**
   * May an ability of ally `by` select ally `a`? Never one other than `by` itself that is:
   * - of entity category TRAP_OR_ITEM (flag `trapCategory`: 医疗无人机, 诅咒娃娃, 海嗣 … — tokens.json `trapCategory`, read from
   *   the summon's prefab) unless `opts.trapCategory`: the client's target check tests the selector's `targetCategory` mask
   *   against the unit's category before anything else (`BattleUtil.VerifyTarget`, ahead of `_VerifyAdvanced`, so no
   *   ignore-option passes it), and nearly every friendly selector takes 1 DEFAULT only — `trapCategory` is for the few whose
   *   mask holds 2 (维娜·维多利亚's 诸王的叹息; 공식 클라에서 확인);
   * - 孤立 (炎佑, 从不混淆的方向; flag `isolated`) unless `opts.ignoreAllyTargetFree` — PRTS 选择器: selectors decide
   *   "天赋是否能给予某个干员Buff" and every heal / buff / aura target, and their 可选判定 rejects a 孤立 target of a friendly
   *   selector ("若掩码中孤立为1，且选择器的阵营与目标为友好关系，则不可选中"; user playtest #6 item 18).
   * Enemies still target a 孤立 unit (a hostile selector). 禁疗 only keeps heals off (heal pipeline, injuredAlliesInKeys).
   * docs/rules/sim.md 「치료 금지와 孤立」.
   * @param {Unit | null | undefined} a @param {Unit | null} [by]
   * @param {{ ignoreAllyTargetFree?: boolean, trapCategory?: boolean } | null} [opts]
   * @this {Battle}
   */
  allySelectable(a, by = null, opts = null) {
    if (!a) return false;
    if (a === by) return true;
    if (a.s.flags.trapCategory && !opts?.trapCategory) return false;
    return !a.s.flags.isolated || !!opts?.ignoreAllyTargetFree;
  }

  /**
   * Deployed allies (no devices) an ability of ally `by` may select: allies(ownerId) without the ones Battle.allySelectable
   * refuses (孤立, category TRAP_OR_ITEM).
   * @param {Unit | null} by @param {string | null} [ownerId] @param {{ ignoreAllyTargetFree?: boolean, trapCategory?: boolean } | null} [opts]
   * @this {Battle}
   */
  alliesFor(by, ownerId = null, opts = null) {
    return this.allies(ownerId).filter((a) => this.allySelectable(a, by, opts));
  }

  /**
   * Living enemies whose body (body.js: a huge enemy's hit rectangle, else its position) is within `r` of (x, y).
   * `centre` = a 中点判定 radius around a marked target (PRTS 作战机制: "中点判定…案例：阻挡，酒神1天赋的1.3
   * 溅射半径"): every enemy counts by its position (判定中心), a huge one too.
   * @param {number} x @param {number} y @param {number} r @param {boolean} [centre] @returns {Unit[]}
   * @this {Battle}
   */
  enemiesInRadius(x, y, r, centre = false) {
    /** @type {Unit[]} */
    const out = [];
    const r2 = r * r + 1e-9;
    for (const e of this.enemies) {
      if (!e.alive || e.hidden) continue;
      if (e.hitArea && !centre) { if (bodyInRadius(e, x, y, r)) out.push(e); continue; }
      const dx = e.x - x, dy = e.y - y;
      if (dx * dx + dy * dy <= r2) out.push(e);
    }
    return out;
  }

  /**
   * The enemies within `r` (as enemiesInRadius) an ally-side area effect can select — PRTS 作战机制 §AOE伤害判定 "AOE的判定是
   * 对攻击范围内的每个可以被选中的敌人进行判定", 隐匿 "隐匿状态下的单位一般无法被敌方的索敌机制和Buff选择器选中为目标": no
   * untargetable enemy and no 隐匿 one unless revealed, blocked or not hidden again yet after a block (targeting.js
   * enemyStealthed; tile selectors — enemiesInKeys / canTargetEnemy — already skip them). Flying and asleep enemies stay
   * the caller's choice. Enemy-side effects on other enemies (auras, heals) and physical collisions keep enemiesInRadius.
   * Player report #8 after 0.1.0 (the 逐火 余烬): until 0.1.1 profession splash and skill circles still reached an
   * unblocked 隐匿 enemy.
   * `stealthed`: a selector that leaves 隐匿 out of what makes an enemy no target (`_onlyIgnoreSomeOfTargetFreeCase` with
   * `_abnormalFlag` INVISIBLE) takes the 隐匿 ones too.
   * @param {number} x @param {number} y @param {number} r @param {boolean} [centre] @param {boolean} [stealthed] @returns {Unit[]}
   * @this {Battle}
   */
  foesInRadius(x, y, r, centre = false, stealthed = false) {
    const out = this.enemiesInRadius(x, y, r, centre);
    let n = 0;
    for (const e of out) {
      const f = e.s.flags;
      if (f.untargetable || (!stealthed && f.stealth && enemyStealthed(e))) continue;
      out[n++] = e;
    }
    out.length = n;
    // an ally-side area effect takes the registered ally targets too (_pushAllyTargets; by its centre — a token's body)
    const set = this._allyTargets;
    if (set && set.size) {
      const r2 = r * r + 1e-9;
      for (const a of set) if (a.alive && a.deployed && !a.hidden && !a.s.flags.untargetable && (a.x - x) * (a.x - x) + (a.y - y) * (a.y - y) <= r2) out.push(a);
    }
    return out;
  }

  /**
   * foesInRadius by the enemies' colliders — a radius effect PRTS marks 碰撞判定 / 碰撞箱判定 (蕾缪安's shells, 克莱门莎's
   * S2 splash) or the client finds with a circle collider (a CircleRange / PhysicsRange selector, a projectile's HitBehaviour:
   * the same 2D physics overlap; the splash of every attack): a regular enemy whose circle (body.js
   * colliderRadius: 0.1, 魂灵涡流 0.25) overlaps the circle — centre distance ≤ r + its radius —, a huge one whose rectangle
   * does (its rectangle is its collider); a registered ally target by the 0.1. Other radius effects keep foesInRadius (the
   * centre of a regular enemy) [ASSUMED where PRTS names neither].
   * @param {number} x @param {number} y @param {number} r @param {boolean} [stealthed] as foesInRadius @returns {Unit[]}
   * @this {Battle}
   */
  foesInColliderRadius(x, y, r, stealthed = false) {
    let wide = ENEMY_COLLIDER_RADIUS;
    // (`colR` is set on every enemy as it spawns: spawns.js)
    for (const e of this.enemies) if (e.alive && !e.hitArea && /** @type {number} */ (e.colR) > wide) wide = /** @type {number} */ (e.colR);
    const out = this.foesInRadius(x, y, r + wide, false, stealthed);
    let n = 0;
    for (const e of out) {
      if (e.hitArea ? bodyInRadius(e, x, y, r) : wide === ENEMY_COLLIDER_RADIUS || bodyInRadius(e, x, y, r + colliderRadius(e))) out[n++] = e;
    }
    out.length = n;
    return out;
  }

  /**
   * Every deployed ally within `r` of (x, y) — no selection rule: an enemy's area effect selects among them with
   * targeting.js areaSelectable (content/enemies/helpers.js areaAllies: no 隐匿 ally, the blocker included, GitHub #97; DESIGN §22.12).
   * @param {number} x @param {number} y @param {number} r @param {string | null} [ownerId]
   * @param {{ includeDevices?: boolean }} [opts] @returns {Unit[]}
   * @this {Battle}
   */
  alliesInRadius(x, y, r, ownerId = null, { includeDevices = false } = {}) {
    /** @type {Unit[]} */
    const out = [];
    const r2 = r * r + 1e-9;
    for (const a of this.allyUnits) {
      if (!a.alive || !a.deployed || a.hidden) continue;
      if (!includeDevices && a.kind === 'device') continue;
      if (ownerId != null && a.ownerId !== ownerId) continue;
      const dx = a.x - x, dy = a.y - y;
      if (dx * dx + dy * dy <= r2) out.push(a);
    }
    return out;
  }

  /**
   * Alive deployed allies (ops + tokens), optionally of one player.
   * @param {string | null} [ownerId] @returns {Unit[]}
   * @this {Battle}
   */
  allies(ownerId = null) {
    return this.allyUnits.filter((a) => a.alive && a.deployed && a.kind !== 'device' && (ownerId == null || a.ownerId === ownerId));
  }

  /**
   * @returns {Unit[]}
   * @this {Battle}
   */
  aliveEnemies() { return this.enemies.filter((e) => e.alive); }

  /**
   * @param {number} r @param {number} c @returns {Unit | null}
   * @this {Battle}
   */
  unitAt(r, c) { const u = this._occ[r * COLS + c]; return u && u.alive ? u : null; }

  /**
   * @param {number} id @returns {Unit | null}
   * @this {Battle}
   */
  unitById(id) { return this.units.find((u) => u.id === id) ?? null; }

  /**
   * @param {number} r @param {number} c
   * @this {Battle}
   */
  tileInfo(r, c) { return this.grid.tile(r, c); }

  /**
   * @param {string | null | undefined} playerId
   * @this {Battle}
   */
  getPlayer(playerId) { return this.players.find((p) => p.playerId === playerId) ?? null; }

  /**
   * @param {string | null | undefined} playerId
   * @this {Battle}
   */
  _pp(playerId) { return playerId == null ? null : this._perPlayer[playerId] ?? null; }

  // =============================================================================================================
  // ranges

  /**
   * Recompute a unit's absolute range tile keys: `rangeKeys` / `rangeKeySet` = current range (skill range override +
   * rangeExtend — the unit's own 攻击距离 unless the running skill's range ignores it, `targeting.noRangeExtend`: 信仰搅拌机
   * S3, PRTS 备注 "此技能的攻击范围不受'攻击距离'属性影响" — plus the skill's own `targeting.rangeExtend`) ∪
   * `unit.extraRangeKeys` (content extra targets — setExtraRange); `baseRangeKeys` = the INITIAL range of the DEFAULT
   * skill trigger: the unit's own grid + its permanent rangeExtend (`s.baseRangeExtend`: persistent, never-expiring
   * buffs — talents, modules, bonds), no skill range, no temporary extend, no extra keys; `liveRangeGrid` = the
   * relative grid (facing RIGHT) of the 攻击范围 the detail card shows (shared/protocol.js unitStatsEntry `range`;
   * community report E1 after 0.1.0: the card kept the base grid while 烛煌 S3 attacked with 4-11): the grid behind
   * `rangeKeys` without the extra keys (targeting.js extendedGrid; the grid itself when nothing extends it), or the
   * unit's own range while a skill's grid only selects targets (`targeting.showOwnRange`: 荒芜拉普兰德 S1, no official
   * range change). Rebuilt on deploy / relocate / skill range switches and whenever either extend changes (rangeChanged).
   * @param {Unit} u
   * @this {Battle}
   */
  _refreshRange(u) {
    const tg = u.skill?.modsOn ? u.skill.spec.targeting : null;
    const grid = (tg && tg.rangeGrid) || u.rangeGrid || [[0, 0]];
    const ext = tg && tg.noRangeExtend ? (tg.rangeExtend || 0) : this.attackDistance(u);
    u._rangeExtend = u.s.rangeExtend;
    u._baseExtend = u.s.baseRangeExtend;
    const keys = absoluteRangeKeys(grid, u.tileR, u.tileC, u.dir, ext);
    const set = new Set(keys);
    const extra = u.extraRangeKeys;
    if (extra) for (const k of extra) if (!set.has(k)) { set.add(k); keys.push(k); }
    u.rangeKeys = keys;
    u.rangeKeySet = set;
    const own = !!(tg && tg.showOwnRange);
    const lg = own ? u.rangeGrid || [[0, 0]] : grid, le = own ? u.s.rangeExtend : ext;
    u.liveRangeGrid = le > 0 ? extendedGrid(lg, le) : lg;
    // extra keys that are part of the 攻击范围 (setExtraRange `show`: 予愿安洁莉娜 S3's anchored 3-9) join the card's grid,
    // as offsets from where the unit stands in its facing-RIGHT frame
    if (extra && u.extraRangeShown) {
      // (`liveRangeGrid` was set just above)
      const seen = new Set(/** @type {ReadonlyArray<ReadonlyArray<number>>} */ (u.liveRangeGrid).map((p) => `${p[0]},${p[1]}`));
      const add = [];
      for (const k of extra) {
        const p = toLocal(Math.floor(k / COLS) - u.tileR, (k % COLS) - u.tileC, u.dir);
        const id = `${p[0]},${p[1]}`;
        if (!seen.has(id)) { seen.add(id); add.push(p); }
      }
      if (add.length) u.liveRangeGrid = [.../** @type {ReadonlyArray<ReadonlyArray<number>>} */ (u.liveRangeGrid), ...add];
    }
    if (u.kind !== 'device') u.baseRangeKeys = absoluteRangeKeys(u.rangeGrid || [[0, 0]], u.tileR, u.tileC, u.dir, u.s.baseRangeExtend);
    if (u.skill) u.skill._trigKeys = null; // CUSTOM_RANGE trigger grid is relative to the tile
  }

  /**
   * The unit's own range at its tile and facing, as tile keys, without any 攻击距离 extend: its own grid (`rangeGrid` —
   * the range of its default mode, which the content sets to a passive skill's, a module's or a talent's range), no running
   * skill's range, no extend, no extra keys. The range box (`AutoLoadBoxRange`) of an ability whose `_extendable` is off
   * covers this (공식 클라에서 확인): `PhysicsRange.UpdateExtend` leaves such a box as it is, and the box takes its ability's
   * range id — a dynamic ability's (equipment: `Unit._SetDynamicAbilityData`) is the default mode's range id for general
   * abilities (`Character.GetModeRangeId`: the equipped skill's range id when the skill feeds it to that mode, else a
   * talent's override, else the unit's default range id), set once as the unit is initialised (`Unit.InitDynamicAbilities`)
   * and never switched with a skill (`Unit.UpdateAttackRange` changes only a mode's attack and attack trigger); a skill
   * ability's without a skill range id is the unit's default range id (`BasicSkill.AssignData`). Users: 莱塔尼亚小鼓 /
   * 聚合急救箱 (items/effects), 引星棘刺 S1 / S2 and 心相 (op-thorn2.js) — docs/rules/diy.md 「걷는 아군은 직업 마스크에
   * 걸린다」. `extend`: the same box with `_extendable` on — grown by the unit's 攻击距离 (attackDistance; an aura's box
   * follows it: `Entity.OnAttributeDirty` tells every attached ability, `AuraAbility.OnAbilityExtendUpdated` /
   * `AuraAbility.Reset` → `Range.UpdateExtend`), still without the running skill's range or the extra keys: the 聚合 bond
   * aura (bonds/nation/doc.js). Cached per unit while its tile, facing, grid and extend stay.
   * @param {Unit} u @param {{ extend?: boolean }} [opts] @returns {Set<number>}
   * @this {Battle}
   */
  ownRangeKeys(u, opts) {
    const grid = u.rangeGrid || [[0, 0]];
    const tile = u.tileR * COLS + u.tileC;
    const ext = opts?.extend ? this.attackDistance(u) : 0;
    const cache = opts?.extend ? OWN_RANGE_EXT : OWN_RANGE;
    const c = cache.get(u);
    if (c && c.tile === tile && c.dir === u.dir && c.grid === grid && c.ext === ext) return c.set;
    const set = new Set(absoluteRangeKeys(grid, u.tileR, u.tileC, u.dir, ext));
    cache.set(u, { tile, dir: u.dir, grid, ext, set });
    return set;
  }

  /**
   * The unit's 攻击距离 (attribute ABILITY_RANGE_FORWARD_EXTEND): its buffs' `rangeExtend` plus the running skill's
   * `targeting.rangeExtend` (a skill blackboard's `ability_range_forward_extend` — official skills apply it as an attribute
   * modifier of their buff, `ActiveBuffAbility` `attributeType` 15 `loadFromBlackboard`: 공식 클라에서 확인). Every range box
   * with `_extendable` grows by it (Battle._refreshRange: the attack range; ownRangeKeys `extend`).
   * @param {Unit} u @returns {number}
   * @this {Battle}
   */
  attackDistance(u) {
    const tg = u.skill?.modsOn ? u.skill.spec.targeting : null;
    return u.s.rangeExtend + ((tg && tg.rangeExtend) || 0);
  }

  /**
   * True when a buff changed the unit's rangeExtend (total or permanent part) since its range was last built.
   * @param {Unit} u
   * @this {Battle}
   */
  rangeChanged(u) {
    return u._rangeExtend !== undefined && (u._rangeExtend !== u.s.rangeExtend || u._baseExtend !== u.s.baseRangeExtend);
  }

  /**
   * Public: rebuild a unit's range after content changed `unit.rangeGrid` (流形 copies) or its tile keys.
   * @param {Unit | null | undefined} unit
   * @this {Battle}
   */
  refreshRange(unit) {
    if (!unit || unit.side !== 'ally' || !unit.alive || !unit.deployed) return false;
    this._refreshRange(unit);
    return true;
  }

  /**
   * Extra targetable tiles merged into the unit's range (蕾缪安 wanted targets, 维娜 S3, …): absolute tile keys
   * (row × COLS + col), kept across every later range rebuild until content sets them again (null / [] clears).
   * Not part of `baseRangeKeys` (the DEFAULT trigger range) — see SkillRuntime.addTriggerRange for that. `show`: they are
   * its 攻击范围 and join the detail card's grid too (`liveRangeGrid`); otherwise they only add targets.
   * @param {Unit | null | undefined} unit @param {Iterable<number> | null | undefined} keys @param {{ show?: boolean }} [opts]
   * @this {Battle}
   */
  setExtraRange(unit, keys, { show = false } = {}) {
    if (!unit || unit.side !== 'ally') return false;
    const out = [];
    const seen = new Set();
    for (const k of keys || []) if (Number.isInteger(k) && k >= 0 && k < ROWS * COLS && !seen.has(k)) { seen.add(k); out.push(k); }
    unit.extraRangeKeys = out.length ? out : null;
    unit.extraRangeShown = !!(show && out.length);
    if (unit.alive && unit.deployed) this._refreshRange(unit);
    return true;
  }
}
