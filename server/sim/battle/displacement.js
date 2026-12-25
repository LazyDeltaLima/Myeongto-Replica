// server/sim/battle/displacement.js — Battle methods: displacement of enemies: 受力等级 (force − weight), push (a speed
// at once, radial / directional) and pull (a force over time), the raw mover displace and who can be moved at all.
// Installed on Battle.prototype by server/sim/Battle.js (a method container: never instantiated; `this` is the battle).

/** @import { Battle } from '../Battle.js' */
/** @import { Unit } from '../units.js' */
import {
  COLS, TICK, PUSH_SPEEDS, PULL_FORCES, PULL_ORIGIN, PULL_REACH, PULL_STOP_RADIUS, PUSH_DIRECTIONAL_MIN_DIST,
  PULL_UNBALANCE, SLIDE_FRICTION, UNBALANCE_MIN, BODY_REACH,
} from '../constants.js';
import { lifeTurns } from '../projectiles.js';
import { linkShot } from '../linkcast.js';
import { fin } from './util.js';
import { hypot } from '../detmath.js';

/** A cast's pull (the client's PullCastTargets `_pullDuration` 0.5 s): the steps its force acts, and the first one after the hit. */
const CAST_PULL_TURNS = 15, CAST_PULL_FIRST = 3;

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
   * Push enemy `e` with 力度 `force` (PRTS 推与拉 §推力; the client's `Enemy.KnockBack`, docs/rules/sim.md 「밀기도 시간에
   * 걸친다」): the speed of its 受力等级 (constants.js PUSH_SPEEDS) at once, which the friction of 失衡 then takes away while it slides
   * (_tickPulls: 中力 moves a weight-1 enemy 1.56 tiles, a weight-2 one 0.37, weight ≥ 4 not at all). Radial (the default: away from
   * `from`; the client's template knockback[relative]) or directional (`dir` = the pusher's direction {x, y}; knockback[dir]: 推击手);
   * a directional push on a target more than 45° off `dir` or nearer than 0.25 tile becomes radial with 受力等级 −2. `fixed` waives
   * that (KnockBackWithCharacterDirection reads neither: 圣聆初雪 S1, 见行者 S2). `inward` = a push towards `from` (DragTowardSource:
   * 薄绿 S2, 黑键's 旧日残影); it may slide past the point. A target exactly on `from` gets the state and no speed.
   * `shot`: a projectile's hit gives the push (in the units' turns: the body moves this very step, before any friction — PRTS's
   * 弹道 column); every other one comes from an ability's strike, a battle coroutine the client runs after the step's physics: the
   * body moves from the next step, the friction first (the 特效 column).
   * The enemy turns to face the pusher (`FaceTo(-direction)`), unless `inward` or `keepFace` (a node that passes false).
   * `onWall` runs once when the sliding body touches high ground (ON_COLLIDE_WITH_HIGHLAND), not after 失衡 is over.
   * Returns whether the push gave a force.
   * @param {Unit} e @param {number} force
   * @param {{ from?: { x: number, y: number } | null, dir?: { x: number, y: number } | null, fixed?: boolean, inward?: boolean,
   *   shot?: boolean, keepFace?: boolean, onWall?: (() => void) | null }} [opts] `from`: the pusher (a unit) or a point
   * @this {Battle}
   */
  push(e, force, { from = null, dir = null, fixed = false, inward = false, shot = false, keepFace = inward, onWall = null } = {}) {
    if (!this._displaceable(e)) { this._staticForce(e, force); return false; }
    let level = this.forceLevel(e, force);
    const vx = e.x - fin(from?.x, e.x), vy = e.y - fin(from?.y, e.y), d = hypot(vx, vy);
    let ux = d > 1e-5 ? vx / d : 0, uy = d > 1e-5 ? vy / d : 0;
    const dirX = dir ? fin(dir.x, 0) : 0, dirY = dir ? fin(dir.y, 0) : 0;
    const dl = hypot(dirX, dirY);
    if (dl > 0) {
      if (from && !fixed && (d <= PUSH_DIRECTIONAL_MIN_DIST || vx * dirX + vy * dirY < d * dl * Math.SQRT1_2)) level -= 2;
      else { ux = dirX / dl; uy = dirY / dl; }
    } else if (inward) { ux = -ux; uy = -uy; }
    const speed = level <= -3 ? 0 : /** @type {Readonly<Record<number, number>>} */ (PUSH_SPEEDS)[Math.min(3, level)];
    if (!(speed > 0)) return false;
    const b = this._bodyOf(e);
    b.kicks.push({ vx: ux * speed, vy: uy * speed, shot, at: this.bornStep() });
    if (onWall) b.walls.push(onWall);
    const lr = keepFace || Math.abs(ux) <= 1e-3 ? 0 : ux < 0 ? 1 : -1;
    this._enterSlide(e, b, (Math.ceil(speed / (SLIDE_FRICTION * TICK)) + 1) * TICK, lr);
    b.floor = this.time + UNBALANCE_MIN;
    if (lr && e.faceLr) e.faceLr = lr;
    // (a push turns its model to the pusher — the view's 'haul' `lr`; the side its talent's blast stands, archetypes.js talentShotSpot)
    if (lr && e.faceLr == null) e.bodyLr = lr;
    return true;
  }

  /** The moving body of enemy `e` (a push's or a pull's), made when it has none. @param {Unit} e @this {Battle} */
  _bodyOf(e) {
    if (!this._pulled.includes(e)) this._pulled.push(e);
    return (e.pulled ??= { vx: 0, vy: 0, on: false, floor: 0, until: -Infinity, list: [], kicks: [], walls: [], walled: false });
  }

  /**
   * Put the body in 失衡 until _tickPulls ends it. The haul fx tells the view it does not walk for `dur` s (`lr`: the side it turns to).
   * @param {Unit} e @param {NonNullable<Unit['pulled']>} b @param {number} dur @param {number} [lr]
   * @this {Battle}
   */
  _enterSlide(e, b, dur, lr = 0) {
    if (!b.on) {
      b.on = true;
      b.until = /** @type {number} */ (e.unbalanceUntil);
      this._unblock(e);
      this._unbalance(e, Infinity);
    }
    this.fx('haul', { x: e.x, y: e.y, id: e.id, dur, ...(lr ? { lr } : {}) });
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
   * `onStart()` runs as the pull takes hold of the enemy (`Enemy.BeginPull`: not on one no pull moves). `onEnd(moved)` runs once as the projectile stops — also when nothing moved (no force, 失衡免疫, a leader) — with the
   * tiles travelled; not when the enemy fell: `onLost(over)` then, `over` when the pull ends in that step all the same. A pull whose `source` is gone stops. Returns the pull's record, whose
   * `done` turns true as it ends either way (linkcast.js waits for it), or undefined for no living enemy.
   * @param {Unit} e
   * @param {number} force
   * @param {{ to: { x: number, y: number }, source?: Unit | null, center?: { x: number, y: number } | null, reach?: number,
   *   time?: number, turns?: number, first?: number, stopThere?: boolean, still?: boolean, onStart?: (() => void) | null, onEnd?: ((moved: number) => void) | null,
   *   onLost?: ((over: boolean) => void) | null, then?: { to: { x: number, y: number }, time: number, stopThere?: boolean } | null }} opts
   * @this {Battle}
   */
  pull(e, force, { to, source = null, center = null, reach = PULL_REACH, time = PULL_UNBALANCE, turns = 0, first = 1, stopThere = false, onStart = null, onEnd = null, onLost = null, then = null, still = false }) {
    if (!e || !e.alive || e.side !== 'enemy' || !to) return;
    const level = this.forceLevel(e, force);
    const f = level <= -3 ? 0 : /** @type {Readonly<Record<number, number>>} */ (PULL_FORCES)[Math.min(3, level)];
    const part = (/** @type {{ x: number, y: number }} */ at, /** @type {number} */ t, /** @type {boolean} */ stops) => ({ x: fin(at.x, e.x), y: fin(at.y, e.y), turns: lifeTurns(level <= -2 ? t / 2 : t), stops });
    const body = this._bodyOf(e);
    body.list.push({
      f, source, seq: source ? source.deploySeq : 0, center, reach, onStart, onEnd, onLost, still, moved: 0, held: false, stilled: false,
      part: part(to, time, stopThere), next: then ? part(then.to, then.time, !!then.stopThere) : null,
      start: this.tickCount + first, end: 0, r0: 0, done: false,
    });
    const src = body.list[body.list.length - 1];
    if (turns > 0) src.part.turns = turns;
    src.end = this.tickCount + src.part.turns;
    src.r0 = hypot(e.x - src.part.x, e.y - src.part.y);
    return src;
  }

  /** End pull `p` (pull's record) in this step, as if its time were out: its projectile was interrupted. @param {NonNullable<Unit['pulled']>['list'][number]} p @this {Battle} */
  stopPull(p) {
    p.next = null;
    p.end = this.tickCount;
  }

  /**
   * One step of every pushed or pulled enemy, after the units' turns (the client's coroutines, then its physics step): pulls that are
   * over stop, friction takes its share of the speed, the pulls and the pushes act, the body moves. The 失衡 state ends when no pull is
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
        for (const p of left) p.done = true;
        e.pulled = null;
        for (const p of left) {
          if (e.alive) p.onEnd?.(p.moved);
          else p.onLost?.(!(p.f > 0) || (this.tickCount >= p.end && !p.next));
        }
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
      // an ability's push of an earlier step: the friction comes before its first move
      b.kicks = b.kicks.filter((k) => { if (k.shot || k.at >= now) return true; b.vx += k.vx; b.vy += k.vy; return false; });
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
          if (!b.on) this._enterSlide(e, b, (p.end - now + (p.next ? p.next.turns : 0)) * TICK);   // the view keeps its facing that long
          b.floor = this.time + UNBALANCE_MIN;
          p.onStart?.();
        }
        if (there || !(r > 0)) continue;
        const share = p.r0 > r ? r / p.r0 : 1, g = p.f * share * share * share * share;
        ax += dx / r * g; ay += dy / r * g;
      }
      if (b.on && !holds) { b.vx = b.vy = 0; b.kicks = []; b.floor = 0; }   // 失衡免疫 ends the state at once
      if (over.length) {
        for (const p of over) p.done = true;
        if (b.list.length === 1 && b.list[0].still && b.list[0].held) b.vx = b.vy = 0;
        b.list = b.list.filter((p) => !over.includes(p));
      }
      const speed = hypot(b.vx, b.vy);
      if (!b.list.length && !b.kicks.length && (!b.on || (speed <= 0.1 && this.time + 1e-9 >= b.floor))) {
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
        b.kicks = b.kicks.filter((k) => { if (!k.shot) return true; b.vx += k.vx; b.vy += k.vy; return false; });
        const moved = this._slideBody(e, b);
        if (moved > 0) for (const p of b.list) p.moved += moved;
      }
      this._pulled.push(e);
      for (const p of over) p.onEnd?.(p.moved);
    }
  }

  /**
   * Move a sliding enemy by one step of its speed. A wall stops its solid body (BODY_REACH; not a flyer's: only the field's edge
   * does) on that axis and leaves the rest of the speed [추정·엔진: corners, and the friction of the touch]. High ground it touches
   * answers the pushes' `onWall` once each and counts in `e.wallHits` once per 失衡 (`_CheckCollideWithHighLand`).
   * @param {Unit} e @param {NonNullable<Unit['pulled']>} b
   * @this {Battle}
   */
  _slideBody(e, b) {
    const fly = e.motion === 'FLY', grid = this.grid;
    const free = (/** @type {number} */ r, /** @type {number} */ c) => (fly ? grid.inRect(r, c) : grid.groundPassable(r, c));
    const x0 = e.x, y0 = e.y;
    let high = false;
    const r0 = Math.round(y0), c0 = Math.round(x0);
    // the far side of the body may not enter a closed tile beside the one it stands on; a body already nearer stays where it is
    const axis = (/** @type {number} */ p, /** @type {number} */ v, /** @type {number} */ c, /** @type {number} */ reach, /** @type {(t: number) => boolean} */ open, /** @type {(t: number) => boolean} */ isHigh) => {
      const s = Math.sign(v), to = p + v * TICK, t = c + s, edge = c + s * (0.5 - (fly ? 0 : reach));
      if (!s || (to - edge) * s <= 0 || open(t)) return to;
      if (isHigh(t)) high = true;
      return (p - edge) * s >= 0 ? p : edge - s * 1e-6;
    };
    const tileHigh = (/** @type {number} */ r, /** @type {number} */ c) => !fly && grid.inRect(r, c) && !grid.isLow(r, c);
    const x = axis(x0, b.vx, c0, BODY_REACH.side, (c) => free(r0, c), (c) => tileHigh(r0, c));
    if (x !== x0 + b.vx * TICK) b.vx = 0;
    const c1 = Math.round(x);
    const y = axis(y0, b.vy, r0, b.vy < 0 ? BODY_REACH.down : BODY_REACH.up, (r) => free(r, c1), (r) => tileHigh(r, c1));
    if (y !== y0 + b.vy * TICK) b.vy = 0;
    e.x = x; e.y = y;
    if (high) {
      if (!b.walled) { b.walled = true; e.wallHits++; }
      const list = b.walls;
      b.walls = [];
      for (const fn of list) fn();
    }
    const moved = hypot(e.x - x0, e.y - y0);
    if (moved > 0) {
      e.slid += moved;
      this._indexEnemy(e);
      if (e.route) e.route.pts = null;
    }
    return moved;
  }

  /**
   * Pull `e` "至面前" of ally `unit` with a harpoon (拉力起点 PULL_ORIGIN tiles ahead along its direction, 急停 around its
   * centre); as the harpoon stops, `unit` searches for enemies to block at once (HarpoonProjectile.OnProjectileStop).
   * @param {Unit} e @param {Unit | null | undefined} unit @param {number} force
   * @param {{ origin?: number, time?: number, first?: number, stopThere?: boolean, onStart?: (() => void) | null, onEnd?: ((moved: number) => void) | null }} [opts] `origin`: tiles ahead of it
   * @this {Battle}
   */
  pullToFront(e, unit, force, { origin = PULL_ORIGIN, onEnd = null, ...opts } = {}) {
    if (!unit) return;
    const f = Array.isArray(unit.fwd) ? unit.fwd : [0, 1];
    return this.pull(e, force, {
      ...opts, to: { x: unit.x + f[1] * origin, y: unit.y + f[0] * origin }, source: unit, center: unit,
      onEnd: (moved) => { onEnd?.(moved); if (e.alive) this.searchBlockeeImmediate(unit); },
    });
  }

  /**
   * Pull `e` to the front of ally `unit` as its cast strikes (the client's PullCastTargets: Misery S3, the 流形's PullS3): the force
   * of a harpoon for 0.5 s whatever the 受力等级, from two steps after the strike; a body nothing else pulls stands still as it ends.
   * @param {Unit} e @param {Unit} unit @param {number} force
   * @this {Battle}
   */
  castPull(e, unit, force) {
    const f = Array.isArray(unit.fwd) ? unit.fwd : [0, 1];
    this.pull(e, force, {
      to: { x: unit.x + f[1] * PULL_ORIGIN, y: unit.y + f[0] * PULL_ORIGIN }, source: unit, center: unit,
      first: CAST_PULL_FIRST, turns: CAST_PULL_FIRST + CAST_PULL_TURNS, still: true,
    });
  }

  /**
   * Pull `e` to the front of ally `unit` with a 捕网 (NetCatcherProjectile): a first pull of `firstTime` s to `at`, where the
   * net landed, then one of `time` s to a point NET_OFFSET + a random 0–NET_RANDOM tiles ahead of `unit` (`OnInit`: a
   * battle-random draw per projectile), where it ends. `unit` searches for enemies to block as it stops.
   * `foes`: what its cast caught. When `e` falls — to the net's hit (call it all the same) or on the pull — while another of them lives,
   * the net stays for another `time` s, and the cast that waits for it with it (`_DoPull`'s end: `GetEffectFollowTarget`, then
   * `EnsureLifeTime(_secondPartTime)`); else it stops. `onStop()` runs once as the net is gone, however it ended.
   * @param {Unit} e @param {Unit} unit @param {number} force
   * @param {{ at: { x: number, y: number }, firstTime: number, time: number, foes: Unit[], onStart?: () => void, onEnd?: (moved: number) => void, onStop?: () => void }} net
   * @this {Battle}
   */
  netToFront(e, unit, force, { at, firstTime, time, foes, onStart, onEnd, onStop }) {
    // the net by itself for `turns` steps, then `next` (a cut cast stops it)
    const stay = (/** @type {number} */ turns, /** @type {(() => void) | undefined} */ next) => linkShot(unit, this.addProjectile({
      from: at, to: at, turns, visual: 'none', source: unit, fixed: true, noWipe: true, onHit: next, onWipe: onStop }));
    const lost = (/** @type {boolean} */ over) => {
      if (over || !foes.some((x) => x.alive)) onStop?.();
      else stay(lifeTurns(time), onStop);
    };
    if (!e.alive) {
      stay(1, () => lost(this.forceLevel(e, force) <= -3));   // (its pull begins the step after the hit)
      return;
    }
    const f = Array.isArray(unit.fwd) ? unit.fwd : [0, 1], off = NET_OFFSET + this.rng.range(0, NET_RANDOM);
    return this.pull(e, force, {
      to: at, time: firstTime, then: { to: { x: unit.x + f[1] * off, y: unit.y + f[0] * off }, time, stopThere: true }, source: unit, center: unit, onStart, onLost: lost,
      onEnd: (moved) => { onEnd?.(moved); if (e.alive) this.searchBlockeeImmediate(unit); onStop?.(); },
    });
  }

  /**
   * Can `e` be displaced at all: a living enemy, not a leader part of the boss pool, not 失衡免疫 (flag `noDisplace`:
   * 近地悬浮, 浮空, the 胄 parts …) and not a 静态刚体 (data `staticBody`). PRTS 特殊机制 静态刚体: such a unit "可以进入
   * 失衡状态 … 但物理层面上无法产生任何速度或移动" — every air unit of the mode except “炎佑”, plus the boss 昆图斯 (build-data
   * enemyStaticBody; player report after 0.1.0, "飞机可以被薄绿的技能拉走"). A skill that reaches it still hits it (its targeting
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
   * Move an enemy `distance` tiles along `dir` = {x, y} (normalised internally) over passable tiles — a raw move at once
   * for tests and tools; content uses push() / pull(), which apply the official 力度 − 重量 rules over time.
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
      // its model faces against its travel ('push'), keeps its side ('keep') or faces its travel — the view's slideTo, past
      // 0.05 tiles
      if (moved > 0.05 && e.faceLr == null && face !== 'keep') {
        if (face === 'push') { if (Math.abs(ux) > 1e-3) e.bodyLr = ux < 0 ? 1 : -1; } else e.bodyLr = ux < 0 ? -1 : 1;
      }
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
