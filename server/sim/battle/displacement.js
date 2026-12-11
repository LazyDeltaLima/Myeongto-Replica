// server/sim/battle/displacement.js — Battle methods: displacement of enemies: 受力等级 (force − weight), push (radial /
// directional), pull (a force over time), the raw mover displace and who can be moved at all.
// Installed on Battle.prototype by server/sim/Battle.js (a method container: never instantiated; `this` is the battle).

/** @import { Battle } from '../Battle.js' */
/** @import { Unit } from '../units.js' */
import {
  COLS, TICK, PUSH_TILES, PUSH_TILES_EFFECT, PULL_FORCES, PULL_ORIGIN, PULL_REACH, PULL_STOP_RADIUS, PUSH_DIRECTIONAL_MIN_DIST,
  PUSH_UNBALANCE, PULL_UNBALANCE, SLIDE_FRICTION, UNBALANCE_MIN,
} from '../constants.js';
import { lifeTurns } from '../projectiles.js';
import { fin } from './util.js';
import { hypot } from '../detmath.js';

/**
 * Official push distance (tiles) of a 受力等级 (constants.js PUSH_TILES: ≤ −3 → 0, ≥ 3 → the 3 value); `effect` = a 特效
 * push (PRTS 推与拉's 特效 column, PUSH_TILES_EFFECT: 见行者), else the 弹道 column.
 * @param {number} level @param {boolean} [effect] @returns {number}
 */
export function pushTiles(level, effect = false) {
  const l = Math.round(fin(level, -99));
  if (l <= -3) return 0;
  return /** @type {Readonly<Record<number, number>>} */ (effect ? PUSH_TILES_EFFECT : PUSH_TILES)[Math.min(3, l)];
}

/**
 * 失衡 (UNBALANCE) of a push of 受力等级 `level`, game seconds (constants.js PUSH_UNBALANCE: ≤ −3 → 0, ≥ 3 → the 3 value).
 * @param {number} level @returns {number}
 */
export function pushUnbalance(level) {
  const l = Math.round(fin(level, -99));
  return l <= -3 ? 0 : /** @type {Readonly<Record<number, number>>} */ (PUSH_UNBALANCE)[Math.min(3, l)];
}

/**
 * Time a push slide that a wall stops after `moved` of its `dist` tiles takes, when the open slide of `dist` lasts `T`
 * under a uniform deceleration: s(t) = dist·(1 − (1 − t/T)²) ⇒ t = T·(1 − √(1 − moved/dist)).
 * @param {number} T @param {number} moved @param {number} dist
 */
export function wallHold(T, moved, dist) {
  if (!(T > 0) || !(dist > 0) || !(moved > 0)) return 0;
  const f = Math.min(1, moved / dist);
  return T * (1 - Math.sqrt(1 - f));
}

/** A 捕网's second pull aims this far ahead of its owner, plus a random share of NET_RANDOM (prefabs `_secondPullSourceOffset`, `_maxRandomOffset`). */
const NET_OFFSET = 0.5, NET_RANDOM = 0.3;

export class BattleDisplacement {
  /**
   * 受力等级 of enemy `e` under a push / pull of 力度 `force` (微小力 −1, 小力 0, 中力 1, 较大力 2, 大力 3, 大力+1 4, 特大力 5):
   * force − its current 重量等级 (massLevel incl. 失重) — PRTS 游戏数据基础 §重量公式, 推与拉 (user playtest #6 item 14).
   * @param {Unit | null | undefined} e @param {number} force
   * @this {Battle}
   */
  forceLevel(e, force) {
    return Math.round(fin(force, 0)) - (e && e.s ? e.s.massLevel : 0);
  }

  /**
   * Push enemy `e` with 力度 `force` (PRTS 推与拉 §推力): the official distance of its 受力等级 (constants.js PUSH_TILES:
   * a 中力 push moves a weight-1 enemy 1.7 tiles, a weight-2 one 0.44, weight 3 0.12, weight ≥ 4 not at all). Radial
   * (the default: away from `from`, the pusher's centre — "沿着干员向自身中心点的射线方向"; the client's buff template
   * knockback[relative]: 琳琅诗怀雅 S3, 山 S3, 莫斯提马 S3) or directional (`dir` = the pusher's direction {x, y}; template
   * knockback[dir], Knockback {_useSourceDirection: true, _decreaseForceLevelWhenNotInDirection: 2}: 推击手, 野鬃 S2
   * "往攻击方向"); a directional push on a target more than 45° off `dir` or nearer than 0.25 tile becomes radial with
   * 受力等级 −2 ("特殊修正"). `fixed` waives both corrections (圣聆初雪 S1 "朝部署方向": KnockBackWithCharacterDirection,
   * PRTS 备注 "不会因角度过大或距离过近而变化方向与力度"); `fixedAngle` only the angle one (PRTS 见行者 S2 备注 "不会因为角度过大
   * 而改变推动的方向或削减力度" — the < 0.25 tile rule still applies). `inward` = a radial push towards `from` (薄绿 S2's "拖拽", PRTS 备注 "实际为
   * 反方向（指向薄绿方向）的推开"), never nearer than PULL_STOP_RADIUS to its centre [ASSUMED: "至面前"]. `effect` = a 特效
   * push (PRTS 推与拉: one frame less of travel than a 弹道 push — constants.js PUSH_TILES_EFFECT / PUSH_EFFECT_SKILLS).
   * The pushed enemy turns to face the pusher — against its travel — and slides so (the displace fx `face: 'push'`):
   * the client's `Enemy.KnockBack(direction, force, changeFaceByDirection)` calls `FaceTo(-direction)`, and
   * the push nodes pass true (`Nodes.Knockback`, `KnockBackWithDirection`; `KnockBackWithCharacterDirection`
   * passes `!_dontChangeFaceByDirection`, false by default). [ASSUMED] 薄绿's inward push uses the same node (PRTS calls it
   * a push), so it faces away from her. Returns the tiles moved.
   * @param {Unit} e @param {number} force
   * @param {{ from?: { x: number, y: number, fwd?: readonly number[] } | null, dir?: { x: number, y: number } | null,
   *   fixed?: boolean, fixedAngle?: boolean, inward?: boolean, effect?: boolean }} [opts] `from`: the pusher (a unit) or a point
   * @this {Battle}
   */
  push(e, force, { from = null, dir = null, fixed = false, fixedAngle = false, inward = false, effect = false } = {}) {
    if (!this._displaceable(e)) { this._staticForce(e, force); return 0; }
    let level = this.forceLevel(e, force);
    const fx0 = fin(from?.x, e.x), fy0 = fin(from?.y, e.y);
    const vx = e.x - fx0, vy = e.y - fy0, d = hypot(vx, vy);
    let ux = 0, uy = 0;
    const dirX = dir ? fin(dir.x, 0) : 0, dirY = dir ? fin(dir.y, 0) : 0;
    const dl = hypot(dirX, dirY);
    if (dl > 0) {
      ux = dirX / dl; uy = dirY / dl;
      if (from && !fixed && (d < PUSH_DIRECTIONAL_MIN_DIST || (!fixedAngle && vx * ux + vy * uy < d * Math.SQRT1_2))) {
        level -= 2;
        if (d > 1e-6) { ux = vx / d; uy = vy / d; }
      }
    } else if (d > 1e-6) { ux = vx / d; uy = vy / d; }
    else if (!inward && from && Array.isArray(from.fwd)) { ux = from.fwd[1]; uy = from.fwd[0]; }
    else return 0;
    let dist = pushTiles(level, effect);
    if (inward && !(dl > 0)) { ux = -ux; uy = -uy; dist = Math.min(dist, Math.max(0, d - PULL_STOP_RADIUS)); }
    // 失衡 for the row's 位移时间 (also when the 特效 column shortens the slide). A wall that stops the slide ends it there:
    // the client's UnbalanceState is physics, not a timer (`Enemy.States.UnbalanceState.OnTick` →
    // `_UpdateFriction`: every frame speed −= frictionFactor × GRAVITY × mass × 0.5 × dt, a uniform deceleration, and the
    // state ends once its speed is ≤ 0.1 and the floor `OnEnter` sets — play time + 0.1 s — has passed), so a blocked body
    // leaves 失衡 when it hits the wall — the time to slide `moved` of `dist` under the uniform deceleration that would stop
    // it after the row's time, never below the 0.1 s floor (also a slide blocked at the first step)
    const hold = pushUnbalance(level);
    const holdOf = (/** @type {number} */ moved) => (moved + 1e-6 >= dist ? hold : Math.max(UNBALANCE_MIN, wallHold(hold, moved, dist)));
    const moved = this.displace(e, { x: ux, y: uy }, dist, { dur: hold > 0 ? holdOf : 0, face: 'push' });
    if (hold > 0) this._unbalance(e, holdOf(moved));
    // (the view turns it by the same rule, render/units.js displace: a push with no left / right part turns nothing)
    if (e.faceLr && Math.abs(ux * moved) > 1e-3) e.faceLr = ux < 0 ? 1 : -1;
    return moved;
  }

  /**
   * Pull enemy `e` with 力度 `force` (official client: HarpoonProjectile / NetCatcherProjectile / VortexMultiHitBehaviour
   * `_DoPull`; docs/rules/sim.md 「끌어당김은 시간에 걸친다」). The pull is a force on the enemy's body for `time` s, not a
   * jump: every step it adds pullForce(受力等级) × (distance left ÷ distance at the start)⁴ towards `to`, against the friction
   * every 失衡 enemy has, and the enemy moves by its speed (_tickPulls). Within `reach` of `to`, or inside the block range of
   * `center` (急停, PULL_STOP_RADIUS), the force is off and the enemy stands still once; `stopThere` ends the pull there.
   * A 受力等级 ≤ −2 halves the time (not `turns`, the whirlpool's own count). The enemy keeps its facing (`Enemy.BeginPull` / `StillPull` / `EndPull` never turn it).
   *
   * The call is the step the projectile reaches the enemy in: the first force acts `first` steps later and the pull ends
   * on the lifeTurns(time)-th turn after it. `then` is a second pull that follows the first (the 捕网's two parts).
   * `onEnd(moved)` runs once as the projectile stops — also when nothing moved (no force, 失衡免疫, a leader) — with the
   * tiles travelled; not when the battle let the enemy go. A pull whose `source` is gone stops.
   * @param {Unit} e
   * @param {number} force
   * @param {{ to: { x: number, y: number }, source?: Unit | null, center?: { x: number, y: number } | null, reach?: number,
   *   time?: number, turns?: number, first?: number, stopThere?: boolean, onEnd?: ((moved: number) => void) | null,
   *   then?: { to: { x: number, y: number }, time: number, stopThere?: boolean } | null }} opts
   * @this {Battle}
   */
  pull(e, force, { to, source = null, center = null, reach = PULL_REACH, time = PULL_UNBALANCE, turns = 0, first = 1, stopThere = false, onEnd = null, then = null }) {
    if (!e || !e.alive || e.side !== 'enemy' || !to) return;
    const level = this.forceLevel(e, force);
    const f = level <= -3 ? 0 : /** @type {Readonly<Record<number, number>>} */ (PULL_FORCES)[Math.min(3, level)];
    const part = (/** @type {{ x: number, y: number }} */ at, /** @type {number} */ t, /** @type {boolean} */ stops) => ({ x: fin(at.x, e.x), y: fin(at.y, e.y), turns: lifeTurns(level <= -2 ? t / 2 : t), stops });
    const body = e.pulled ??= { vx: 0, vy: 0, on: false, floor: 0, until: -Infinity, list: [] };
    if (!this._pulled.includes(e)) this._pulled.push(e);
    body.list.push({
      f, source, seq: source ? source.deploySeq : 0, center, reach, onEnd, moved: 0, held: false, stilled: false,
      part: part(to, time, stopThere), next: then ? part(then.to, then.time, !!then.stopThere) : null,
      start: this.tickCount + first, end: 0, r0: 0,
    });
    const src = body.list[body.list.length - 1];
    if (turns > 0) src.part.turns = turns;
    src.end = this.tickCount + src.part.turns;
    src.r0 = hypot(e.x - src.part.x, e.y - src.part.y);
  }

  /**
   * One step of every pulled enemy, after the units' turns (the client's coroutines, then its physics step): pulls that are
   * over stop, friction takes its share of the speed, the pulls push, the body moves. The 失衡 state ends when no pull is
   * left, the speed is ≤ 0.1 and UNBALANCE_MIN has passed (`Enemy.States.UnbalanceState.OnTick`).
   * @this {Battle}
   */
  _tickPulls() {
    if (!this._pulled.length) return;
    const list = this._pulled;
    this._pulled = [];
    for (const e of list) {
      const b = /** @type {NonNullable<Unit['pulled']>} */ (e.pulled);
      const forced = b.on && !(/** @type {number} */ (e.unbalanceUntil) > this.time);   // 浮空, a 重生: a forced state switch
      if (!e.alive || e.hidden || forced) {
        const left = b.list;
        e.pulled = null;
        if (e.alive) for (const p of left) p.onEnd?.(p.moved);
        continue;
      }
      const movable = this._displaceable(e), holds = movable || !!(!e.isBoss && !e.s.flags.noDisplace && e.def?.staticBody);
      const now = this.tickCount;
      /** @type {typeof b.list} */
      const over = [];
      for (const p of b.list) {
        if (now >= p.end && p.next && p.f > 0) {
          // the 捕网's first part ends: the body stands still and the second pull acts from this very step
          if (p.held && b.list.length === 1) b.vx = b.vy = 0;
          p.part = p.next; p.next = null; p.start = now; p.end = now + p.part.turns; p.stilled = false;
          p.r0 = hypot(e.x - p.part.x, e.y - p.part.y);
        } else if (now >= p.end || !(p.f > 0) || (p.source && (!p.source.alive || p.source.deploySeq !== p.seq)) || (now >= p.start && !holds)) over.push(p);
      }
      if (b.on) {
        const v = hypot(b.vx, b.vy), k = v > 0 ? Math.max(0, v - SLIDE_FRICTION * TICK) / v : 0;
        b.vx *= k; b.vy *= k;
      }
      let ax = 0, ay = 0;
      for (const p of b.list) {
        if (now < p.start || over.includes(p)) continue;
        const dx = p.part.x - e.x, dy = p.part.y - e.y, r = hypot(dx, dy);
        const c = p.center;
        const there = r <= p.reach || !!(c && hypot(e.x - c.x, e.y - c.y) <= PULL_STOP_RADIUS);
        if (there) {
          if (!p.stilled && p.held && b.list.length === 1) { b.vx = b.vy = 0; p.stilled = true; }
          if (p.part.stops) { over.push(p); continue; }
        }
        if (!p.held) {
          p.held = true;
          if (!b.on) {
            b.on = true;
            b.until = /** @type {number} */ (e.unbalanceUntil);
            this._unblock(e);
            this._unbalance(e, Infinity);
            this.fx('haul', { x: e.x, y: e.y, id: e.id, dur: (p.end - now + (p.next ? p.next.turns : 0)) * TICK });   // the view keeps its facing that long
          }
          b.floor = this.time + UNBALANCE_MIN;
        }
        if (there || !(r > 0)) continue;
        const share = p.r0 > r ? r / p.r0 : 1, g = p.f * share * share * share * share;
        ax += dx / r * g; ay += dy / r * g;
      }
      if (over.length) b.list = b.list.filter((p) => !over.includes(p));
      const speed = hypot(b.vx, b.vy);
      if (!b.list.length && (!b.on || (speed <= 0.1 && this.time + 1e-9 >= b.floor))) {
        e.pulled = null;
        if (b.on) {
          e.unbalanceUntil = Math.max(this.time, b.until);
          this.fx('haul', { x: e.x, y: e.y, id: e.id, dur: 0 });
        }
        for (const p of over) p.onEnd?.(p.moved);
        continue;
      }
      if (b.on && movable) {
        b.vx += ax * TICK; b.vy += ay * TICK;
        const moved = this._slideBody(e, b);
        if (moved > 0) for (const p of b.list) p.moved += moved;
      }
      this._pulled.push(e);
      for (const p of over) p.onEnd?.(p.moved);
    }
  }

  /**
   * Move a pulled enemy by one step of its speed over the tiles it may stand on. A wall takes the part of the speed that
   * runs into it and leaves the rest [추정·엔진: the client's colliders; the body's own radius is not counted].
   * @param {Unit} e @param {{ vx: number, vy: number }} b
   * @this {Battle}
   */
  _slideBody(e, b) {
    const free = (/** @type {number} */ x, /** @type {number} */ y) => {
      const r = Math.round(y), c = Math.round(x);
      return e.motion === 'FLY' ? this.grid.inRect(r, c) : this.grid.groundPassable(r, c);
    };
    const x0 = e.x, y0 = e.y, x = x0 + b.vx * TICK, y = y0 + b.vy * TICK;
    if (free(x, y)) { e.x = x; e.y = y; }
    else if (free(x, y0)) { e.x = x; b.vy = 0; }
    else if (free(x0, y)) { e.y = y; b.vx = 0; }
    else b.vx = b.vy = 0;
    const moved = hypot(e.x - x0, e.y - y0);
    if (moved > 0) {
      this._indexEnemy(e);
      if (e.route) e.route.pts = null;
    }
    return moved;
  }

  /**
   * Official distance (tiles) a push of 力度 `force` would move `e` on open ground (0 when it cannot be displaced).
   * @param {Unit} e @param {number} force @param {{ effect?: boolean }} [opts]
   * @this {Battle}
   */
  pushDistance(e, force, { effect = false } = {}) {
    return this._displaceable(e) ? pushTiles(this.forceLevel(e, force), effect) : 0;
  }

  /**
   * Pull `e` "至面前" of ally `unit` with a harpoon (拉力起点 PULL_ORIGIN tiles ahead along its direction, 急停 around its
   * centre); as the harpoon stops, `unit` searches for enemies to block at once (HarpoonProjectile.OnProjectileStop).
   * @param {Unit} e @param {Unit | null | undefined} unit @param {number} force
   * @param {{ origin?: number, time?: number, first?: number, stopThere?: boolean, onEnd?: ((moved: number) => void) | null }} [opts] `origin`: tiles ahead of it
   * @this {Battle}
   */
  pullToFront(e, unit, force, { origin = PULL_ORIGIN, onEnd = null, ...opts } = {}) {
    if (!unit) return;
    const f = Array.isArray(unit.fwd) ? unit.fwd : [0, 1];
    this.pull(e, force, {
      ...opts, to: { x: unit.x + f[1] * origin, y: unit.y + f[0] * origin }, source: unit, center: unit,
      onEnd: (moved) => { onEnd?.(moved); if (e.alive) this.searchBlockeeImmediate(unit); },
    });
  }

  /**
   * Pull `e` to the front of ally `unit` with a 捕网 (NetCatcherProjectile): a first pull of `firstTime` s to `at`, where the
   * net landed, then one of `time` s to a point NET_OFFSET + a random 0–NET_RANDOM tiles ahead of `unit` (`OnInit`: a
   * battle-random draw per projectile), where it ends. `unit` searches for enemies to block as it stops.
   * @param {Unit} e @param {Unit} unit @param {number} force
   * @param {{ at: { x: number, y: number }, firstTime: number, time: number, onEnd?: (moved: number) => void }} net
   * @this {Battle}
   */
  netToFront(e, unit, force, { at, firstTime, time, onEnd }) {
    const f = Array.isArray(unit.fwd) ? unit.fwd : [0, 1], off = NET_OFFSET + this.rng.range(0, NET_RANDOM);
    this.pull(e, force, {
      to: at, time: firstTime, then: { to: { x: unit.x + f[1] * off, y: unit.y + f[0] * off }, time, stopThere: true }, source: unit, center: unit,
      onEnd: (moved) => { onEnd?.(moved); if (e.alive) this.searchBlockeeImmediate(unit); },
    });
  }

  /**
   * Can `e` be displaced at all: a living enemy, not a leader part of the boss pool, not 失衡免疫 (flag `noDisplace`:
   * 近地悬浮, 浮空, the 胄 parts …) and not a 静态刚体 (data `staticBody`). PRTS 特殊机制 静态刚体: such a unit "可以进入
   * 失衡状态 … 但物理层面上无法产生任何速度或移动" — every air unit of the mode except “炎佑”, plus the boss 昆图斯 (build-data
   * STATIC_BODIES; player report after 0.1.0, "飞机可以被薄绿的技能拉走"). A skill that reaches it still hits it (its targeting
   * is the skill's own: 锏 S3, 薄绿, the 钩索师 …); only the movement is 0, so distance-based effects (drag damage, 见行者 S2's
   * wall stun) come to nothing — but a force > 0 still puts it in the 失衡 state for its 0.1 s floor (_staticForce).
   * @param {Unit | null | undefined} e
   * @this {Battle}
   */
  _displaceable(e) {
    return !!(e && e.alive && e.side === 'enemy' && !e.isBoss && !e.s.flags.noDisplace && !(e.def && e.def.staticBody));
  }

  /**
   * A push of 力度 `force` on a 静态刚体 (data `staticBody`; not 失衡免疫 `noDisplace` — PRTS 特殊机制
   * 静态刚体: unlike 失衡免疫 it "可以进入失衡状态并启用物理，但物理层面上无法产生任何速度或移动", leaving it 「在失去施力后立刻」 with
   * 「0.1 秒保底持续时间」): no movement, the state for the UNBALANCE_MIN floor — a push is instant (推与拉 「作用时间：瞬间」);
   * a force > 0 (受力等级 ≥ −2) only. Leaders (the boss pool) stay out. (A pull holds it for the pull's time: _tickPulls.)
   * @param {Unit} e @param {number} force
   * @this {Battle}
   */
  _staticForce(e, force) {
    if (!(e && e.alive && e.side === 'enemy' && !e.isBoss && !e.s.flags.noDisplace && e.def && e.def.staticBody)) return;
    if (this.forceLevel(e, force) >= -2) this._unbalance(e, UNBALANCE_MIN);
  }

  /**
   * Put enemy `e` in the 失衡 (UNBALANCE) state for `dur` game seconds from now (a running one is kept when it lasts longer):
   * a state machine, not a status (PRTS 异常效果: no 阻止攻击 status — no stun, no immunity, SP untouched) — ai.js
   * updateEnemy reads `unbalanceUntil`: the enemy neither walks (恐惧 / 诱导 included) nor starts a normal attack, a swing
   * short of its frame is cut; checks that ignore the state (水遁忍者's damage, content abilities) go on. The state machine
   * switch ends the attack clip it stood for (PRTS 状态机: the states are exclusive — UNBALANCE, then DEFAULT → MOVE). It
   * ends with its time, or at once with 浮空 (术语释义 浮空 「触发浮空时清除受到的推/拉力…无法陷入失衡」, ai.js), a 重生 or a route
   * APPEAR (forced state switches). No skill meanwhile either (失衡免疫 「…使用技能」): content skills, blinks and scripted moves
   * check `enemies/helpers.js unbalancedNow` (docs/SIM.md lists what deliberately keeps running).
   * @param {Unit | null | undefined} e @param {number} dur
   * @this {Battle}
   */
  _unbalance(e, dur) {
    if (!(dur > 0) || !e || !e.alive) return;
    const until = this.time + dur;
    if (!(/** @type {number} */ (e.unbalanceUntil) >= until)) e.unbalanceUntil = until;
    this._cutAttackStand(e);
    e.atkStandUntil = -Infinity;
  }

  /**
   * Move an enemy `distance` tiles along `dir` = {x, y} (normalised internally) over passable tiles — the raw mover of
   * push() / pull(), which apply the official 力度 − 重量 rules (content uses those; the old `force` option is gone).
   * 失衡免疫 (flag `noDisplace`: 近地悬浮, 浮空 — PRTS 异常效果 "不会被位移影响"), 静态刚体 (data `staticBody`) and leaders
   * ⇒ no movement (_displaceable). The tiles it may cross follow its movement (`motion`): a hovering enemy walks the
   * ground, so it stays on ground-passable tiles. `face` (render only): 'push' — the view faces against its travel,
   * 'keep' — it keeps its facing; none — it faces its travel.
   * @param {Unit} e
   * @param {{ x: number, y: number }} dir
   * @param {number} distance
   * @param {{ dur?: number | ((moved: number) => number), face?: string|null }} [opts] `dur` (game s): the 失衡
   *   the push / pull gives, carried by the displace fx — or a function of the tiles moved that returns it
   * @this {Battle}
   */
  displace(e, dir, distance, { dur: durOpt = 0, face = null } = {}) {
    if (!this._displaceable(e) || !dir) return 0;
    const dxv = fin(dir.x, 0), dyv = fin(dir.y, 0);
    const len = hypot(dxv, dyv);
    if (!(len > 0)) return 0;
    const eff = Math.min(fin(distance, 0), 2 * COLS);
    if (!(eff > 0)) return 0;
    const ux = dxv / len, uy = dyv / len;
    let moved = 0;
    const stepLen = 0.1;
    while (moved + 1e-9 < eff) {
      const s = Math.min(stepLen, eff - moved); // (the last step is a partial one: 0.12 tiles moves 0.12, not 0.2)
      const nx = e.x + ux * s, ny = e.y + uy * s;
      const r = Math.round(ny), c = Math.round(nx);
      const ok = e.motion === 'FLY' ? this.grid.inRect(r, c) : this.grid.groundPassable(r, c);
      if (!ok) break;
      e.x = nx; e.y = ny; moved += s;
    }
    if (moved > 0) {
      const dur = typeof durOpt === 'function' ? durOpt(moved) : durOpt;
      this._indexEnemy(e);   // the next query sees it where it went (battle/lifecycle.js _tickUnits)
      this._unblock(e);
      // 失衡 ends the attack clip it stood for (PRTS 状态机: the states are exclusive — UNBALANCE, then DEFAULT → MOVE)
      this._cutAttackStand(e);
      e.atkStandUntil = -Infinity;
      if (e.route) e.route.pts = null;
      // `dur` (game s): the 失衡 the push / pull gives — the client's slide takes that long (render/units.js slideTo)
      this.fx('displace', { x: e.x, y: e.y, id: e.id, ...(dur > 0 ? { dur } : {}), ...(face ? { face } : {}) });
    }
    return moved;
  }
}
