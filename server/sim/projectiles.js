// server/sim/projectiles.js — projectile flight & impact (DESIGN §5.4 addProjectile).
//
// A projectile homes on `target` (a unit) or flies to a fixed point `to` ({x,y}). On arrival `onHit(ctx)` runs
// with ctx = { battle, projectile, target (null if it died / point shot), x, y }. When a homing target dies
// mid-flight the projectile fizzles, unless `hitDead: true` (then it lands at the last known position).
// A straight shot (`dir` {x,y}, an official FIXED_DIRECTION projectile) flies that way at `speed` without a target and
// asks `sweep(projectile)` after each step for a unit it touches: the first one ends it there (`onHit` with that target);
// none within `maxAge` s and it ends unseen (`onExpire(ctx)` if given).
// `onWipe(ctx)`: what a shot wiped in the air does instead of landing (wipe(): 逻各斯 S3's end on an `eliminatable` shot).
// `onCut(ctx)`: what one does when the cast that waits for it is cut short (cut(): linkcast.js).
// A projectile is a battle object of its own (the client's Projectile is a BObject): it takes a `seq` from the units'
// counter (Battle._deploySeq) when fired and flies in the units' tick line (battle/lifecycle.js _tickUnits, step()),
// first in the step after the one it was fired in — fired in a unit's turn, by a timer before the line or by the
// automatic pass after it (the client's objects fire theirs in their own tick, which the copied line of that step no
// longer holds); it hits or ends in its own turn.
// `moveScale` (default 1) is the share of each step it lives: its flight and its age both run at it (the client's
// Projectile.OnTick multiplies its clock and its behaviours' step by the movement's GetTimeScale, which is the move scale;
// 逻各斯 S3's aura sets it, docs/rules/sim.md 「moveScale」).
// `ends` { from: [dx, dy], to: [dx, dy] } (shared/shotFlight.js shotEnds): the shot leaves `from` that far off (its
// muzzle on the board) and flies to that far off its target (the target's hit point) — the official flight between the
// two mount points (docs/rules/sim.md 「투사체의 출발·도착 점」); it still lands on the target's own spot (onHit x, y).
// A flying shot lands in the turn that brings it within REACH of there (docs/rules/sim.md 「투사체가 닿고 멈추는 때」).
// `wait`: turns it only waits before it flies (`_delayToStart`: waitTurns). `turns`: a shot that does not fly (the client's
// AttachToTarget, put on its target as it is made) lands in its `turns`-th turn (attachTurns), where its target stands then;
// `onTurn(p)` runs in each of its turns before that one (what works while it lives: pulseTurns), and ends it there,
// nothing landing, when it returns true.

import { PROJECTILE_SPEED, TICK } from './constants.js';
import { hypot, roundHalfEven } from './detmath.js';
import { numOr as fin } from '../../shared/values.js';
/** @import { Battle } from './Battle.js' */
/** @import { Unit } from './units.js' */
/** @import { HitInfo } from './ai.js' */

/** A projectile in flight (ProjectileSystem.add's record). @typedef {ReturnType<ProjectileSystem['add']>} Projectile */
/** What a callback of a shot is given. @typedef {{ battle: Battle, projectile: (Projectile & { cachedAtk?: HitInfo['cachedAtk'] }) | { cachedAtk?: HitInfo['cachedAtk'] }, target: Unit | null, x: number, y: number }} ShotCtx
 * (`projectile`: the record, or what a kit that lands a shot again by hand passes in its place) */
/**
 * A shot's options (the header): the fields ProjectileSystem.add reads.
 * @typedef {{ from?: { x?: number, y?: number, id?: number } | null, to?: { x: number, y: number } | null, target?: Unit | null,
 *   dir?: { x: number, y: number } | null, wait?: number, turns?: number, ends?: { from?: readonly number[], to?: readonly number[] } | null, speed?: number,
 *   visual?: string, source?: Unit | { x: number, y: number, id?: number } | null, hitDead?: boolean, fixed?: boolean, noWipe?: boolean, data?: unknown, maxAge?: number,
 *   onHit?: ((c: ShotCtx) => unknown) | null, onExpire?: ((c: ShotCtx) => unknown) | null, onWipe?: ((c: ShotCtx) => unknown) | null, onCut?: ((c: ShotCtx) => unknown) | null,
 *   onTurn?: ((p: Projectile) => unknown) | null, sweep?: ((p: Projectile) => Unit | null | undefined) | null, [key: string]: unknown }} ShotOpts
 */

/** A flying projectile has reached its target point this near it (the client's BasicMovement / AdvancedMovement /
 * ParacurveMovement.DoCheckReachedInternal: `CheckDistance` 0.1, asked after each turn's move). */
export const REACH = 0.1;

/** The client's battle tick (its fixed time step as 32.32 fixed point): just under 1/30, so 36 of them do not make 1.2 s. */
export const CLIENT_TICK = 143165440 / 4294967296;
/**
 * The turns a projectile only waits for its movement's `_delayToStart` (AttachToTarget / AdvancedMovement.CheckStartTick:
 * each turn takes a tick off it while more than 1e-5 is left): it reaches or first flies in the turn after them.
 * @param {number} delay
 */
export const waitTurns = (delay) => (delay > 1e-5 ? Math.ceil((delay - 1e-5) / CLIENT_TICK) : 0);
/** The turn in which a projectile's LIMITED `_lifeTime` ends it (Projectile.OnTick: its time, a tick more each turn, ≥ the life). @param {number} life */
export const lifeTurns = (life) => Math.max(1, Math.ceil(life / CLIENT_TICK));
/**
 * The turns of a hit behaviour's periodic timer of `every` s (SelectorHitBehaviour.OnTick → PeriodicTimer.Update: a tick
 * off each turn, the one the projectile reaches in too; it fires at 0 and starts over from the whole period). `first`: the
 * turn of its first hit on a projectile that reaches in turn `reach`, after the first period (`_waitFirstPeriod`: `wait` s)
 * or at once; `gap`: the turns between hits. `eps`: the behaviour's own `_ignoreSmallEps` — it fires with 1e-4 s or less
 * left (PeriodicTimer.Update(dt, ignoreSmallEps): MathUtil.LE), so 1 s is 30 turns, not 31.
 * @param {number} reach @param {number} every @param {number} [wait] @param {boolean} [eps]
 */
export const pulseTurns = (reach, every, wait = 0, eps = false) => {
  const turns = (/** @type {number} */ s) => lifeTurns(eps ? s - 1e-4 : s);
  return { first: reach + (wait > 0 ? turns(wait) - 1 : 0), gap: turns(every) };
};
/**
 * Steps from the one a projectile reaches in to the start of the first one after its stop, `_delayAfterReached` /
 * `projectile_delay_time` `sec` later: the stop is a battle coroutine started as it reaches (AttachToTarget.OnTick,
 * AdvancedMovement.DoCheckReached → AsyncUtil.WaitForFixedSeconds) of `sec` ÷ tick frames, rounded half to even, at least
 * one; the coroutine pass of the reaching step counts the first. A timer set in the reaching turn, `stopSteps(sec)` × TICK
 * later, runs right after it. @param {number} sec
 */
export const stopSteps = (sec) => Math.max(1, roundHalfEven(sec / CLIENT_TICK));
/**
 * Steps from the one a clip starts in to the coroutine turn that sees its event `sec` in (`sec` at the clip's own speed × the scale it
 * plays at): the clip moves on a client tick in the late tick of every step, its first one included, and the event comes in the first
 * that reaches it, for the turn of the next step. The client's tick is just under 1/30 s, so an event on a whole frame k — every one at
 * the clip's own speed — is reached in the k + 1-th late tick, not the k-th (docs/rules/sim.md 「전투 코루틴 차례」). The 1e-4 frame
 * takes the rounding of the data's six decimals. @param {number} sec
 */
export const eventSteps = (sec) => Math.floor(Math.max(0, sec) / TICK + 1e-4) + 1;
/**
 * Seconds (a `battle.after` time) from firing an AttachToTarget that reaches in its first turn — the next step — to its stop,
 * `sec` after it reached (stopSteps). @param {number} sec
 */
export const attachStopTime = (sec) => (1 + stopSteps(sec)) * TICK;
/**
 * The radius of a projectile record's circle as the projectile is made (docs/rules/diy.md 「투사체 원의 반경」; 공식 클라에서
 * 확인: HitBehaviour.Init → Range.Reset → CircleRange.InitCollidersIfNot): a circle no hit behaviour loads keeps its prefab
 * `radius`; one that is loaded (`load`, tools/local-extract/op_projectiles.py collider_radii) takes the projectile's blackboard
 * `projectile_range` (1 without the key) — times the prefab radius for a `_scaleble` circle ('scale'), that value alone
 * otherwise ('set'). `bb` is the blackboard the projectile carries (null: none) and `at` the prefix its keys have there
 * ('attack@' for an attack's projectile in a skill's or trait's blackboard). Throws on a string value (a range id, not a
 * circle) and on a load it does not know.
 * @param {{ key?: unknown, radius?: unknown, load?: unknown }} rec @param {Readonly<Record<string, unknown>> | null | undefined} bb
 * @param {string} [at]
 * @returns {number}
 */
export function shotRadius(rec, bb, at = '') {
  const drawn = Number(rec.radius);
  if (rec.load == null) return drawn;
  const raw = bb?.[at + 'projectile_range'];
  if (typeof raw === 'string') throw new Error(`${rec.key}: ${at}projectile_range "${raw}" is a range id, not a circle radius (projectiles.js shotRadius)`);
  const v = raw == null ? 1 : Number(raw);
  if (rec.load === 'scale') return v * drawn;
  if (rec.load === 'set') return v;
  throw new Error(`${rec.key}: unknown circle load ${String(rec.load)} (tools/local-extract/op_projectiles.py collider_radii)`);
}
/**
 * The turn an AttachToTarget shot's hit comes in (its data record: `delay` = `_delayToStart`, `land` = when the hit of one
 * that hits at its stop / the end of its `life` comes — tools/local-extract/enemy_projectiles.py attach_land): the end of its
 * life, the stop after its reach, or the reach itself — never the turn it is fired in.
 * @param {{ delay?: unknown, land?: unknown, life?: unknown }} p
 */
export function attachTurns(p) {
  const delay = Number(p.delay) || 0, land = Number(p.land) || 0, reach = waitTurns(delay) + 1;
  if (!(land > 0) || land <= delay) return reach;
  return land === Number(p.life) ? lifeTurns(land) : reach + stopSteps(land - delay);
}

/** What attachShot / attachPulses read of a projectile's record (simdata.js normShot). @typedef {{ delay?: number, land?: number, life?: number, [key: string]: unknown }} AttachRec */

/**
 * Put an AttachToTarget projectile of `e` (an enemy's ability, an operator's kit; `shot`: its record, null: one that reaches at once) on `at`: a unit (it reaches where that one stands then, or fell —
 * BasicMovement.DealReached) or a point. It is the projectile's own: neither a cut cast nor `e`'s fall stops it (`_stopWhenSourceInvalid` 0). `onHit(x, y)`
 * runs as it hits, in its `turns`-th turn — by default its reach (docs/rules/sim.md 「투사체가 닿고 멈추는 때」: attachTurns, the step
 * after it leaves at the soonest), for one that hits only as it stops the end of its life (lifeTurns) — and returns the units
 * it hit. `onTrace(unit)`: the hit of one with `_alwaysHitTraceTargetInTheEnd` as its life ends (`shot.life`) on the unit it was put
 * on, when that one lives and `onHit` did not take it. `onWipe()`: it is stopped before it hits — the cast that waits for it
 * cut (linkcast.js stopLinked: ProjectileSystem.cut, then wipe). Returns the projectile.
 * @param {Battle} b @param {Unit} e @param {Unit | { x: number, y: number }} at @param {AttachRec | null | undefined} shot
 * @param {(x: number, y: number) => Unit[] | void} onHit @param {{ turns?: number, onTrace?: (u: Unit) => void, onWipe?: () => void }} [opts]
 */
export function attachShot(b, e, at, shot, onHit, { turns = attachTurns(shot ?? {}), onTrace, onWipe } = {}) {
  const unit = 'alive' in at ? at : null;
  const put = { visual: 'none', source: e, fixed: true, noWipe: true };
  return b.addProjectile({ ...put, from: at, ...(unit ? { target: unit, hitDead: true } : { to: { x: at.x, y: at.y } }), turns, ...(onWipe ? { onWipe } : null), onHit: (c) => {
    const hit = onHit(c.x, c.y) || [], left = lifeTurns(shot?.life ?? 0) - turns;
    if (onTrace && c.target && left > 0 && !hit.includes(c.target)) b.addProjectile({ ...put, from: c.target, target: c.target, turns: left, onHit: (end) => { if (end.target) onTrace(end.target); } });
  } });
}

/**
 * Put an AttachToTarget projectile of `e` (`shot`: its record) on the point `at`, where it hits on its own timer (a SelectorHitBehaviour
 * with an `_interval`; projectiles.js pulseTurns, `eps` its `_ignoreSmallEps`): `pulse()` every `every` s from its reach — the first after one period with
 * `wait` (`_waitFirstPeriod`) — until its life `shot.life` ends or `pulse` returns true (`_stopAfterMaxHit`: its last hit).
 * `turns`: the turn it stops in, when not its life's end (one that stops after its reach: the reach's turn + stopSteps). `onReach()`
 * runs in the turn it reaches, before a hit of that turn. `source`: it stops as `e` falls too (`_stopWhenSourceInvalid`). Returns the projectile.
 * @param {Battle} b @param {Unit} e @param {{ x: number, y: number }} at @param {AttachRec | null | undefined} shot
 * @param {{ every: number, wait?: boolean, eps?: boolean, source?: boolean, turns?: number, onReach?: () => void }} o @param {() => unknown} pulse
 */
export function attachPulses(b, e, at, shot, { every, wait = false, eps = false, source = false, turns = lifeTurns(shot?.life ?? 0), onReach }, pulse) {
  const reach = waitTurns(shot?.delay ?? 0) + 1, { first, gap } = pulseTurns(reach, every, wait ? every : 0, eps);
  let n = 0;
  return b.addProjectile({ from: at, to: { x: at.x, y: at.y }, turns, visual: 'none', source: e, fixed: true, noWipe: true,
    onTurn: () => {
      if (source && !e.alive) return true;
      if (++n === reach && onReach) onReach();
      return n >= first && (n - first) % gap === 0 && pulse() === true;
    } });
}

let seq = 0;

export class ProjectileSystem {
  /** @param {Battle} battle */
  constructor(battle) {
    this.battle = battle;
    /** @type {Projectile[]} */
    this.list = [];
    /** > 0 while an `onHit` runs: the damage dealt then flew as a projectile (damage.js dealDamage `isProjectile`). */
    this.landing = 0;
  }

  /** @param {ShotOpts} p the shot's options (header) */
  add(p) {
    const from = p.from || { x: 0, y: 0 };
    // non-finite coordinates would never "arrive" (NaN distance) and leak the projectile for maxAge
    const fx = fin(from.x, 0), fy = fin(from.y, 0);
    const lead = p.ends && !p.dir ? p.ends : null;
    const ox = fin(lead?.from?.[0], 0), oy = fin(lead?.from?.[1], 0);
    const target = p.target && typeof p.target === 'object' ? p.target : null;
    const proj = {
      id: ++seq,
      isProjectile: true,
      seq: ++this.battle._deploySeq,   // its place in the tick line
      // the step it was fired in: it first flies in the next one (one fired between steps, or before the units of a step, in that step)
      firedAt: this.battle.bornStep(),
      done: false,                     // hit, ended or fizzled: dropped from `list` after the pass
      x: fx + ox,
      y: fy + oy,
      target,
      // the target "life" it was fired at: an op that dies and is redeployed mid-flight is a new target (fizzle)
      tseq: target ? target.deploySeq : 0,
      tx: fin(p.to ? p.to.x : (target ? target.x : fx), fx),
      ty: fin(p.to ? p.to.y : (target ? target.y : fy), fy),
      // where it flies to off the target's spot (`ends.to`: the hit point; none at a fixed point)
      ax: p.to ? 0 : fin(lead?.to?.[0], 0),
      ay: p.to ? 0 : fin(lead?.to?.[1], 0),
      speed: p.speed != null && p.speed > 0 ? p.speed : PROJECTILE_SPEED,
      wait: fin(p.wait, 0),            // turns left to wait before it flies
      turns: fin(p.turns, 0),          // > 0: it does not fly, and lands when they run out
      onHit: p.onHit ?? null,
      onTurn: p.onTurn ?? null,
      visual: p.visual ?? 'arrow',
      // (a shooter that is no unit — a spot with an id — is kept as it was given)
      source: /** @type {Unit | null} */ (p.source ?? (p.from && p.from.id != null ? p.from : null)),
      hitDead: !!p.hitDead,
      // may 逻各斯 S3 slow / wipe it (tools/local-extract/enemy_projectiles.py `adjust` / `elim`; the client's movementAdjustable / eliminatable)
      fixed: !!p.fixed,
      noWipe: !!p.noWipe,
      data: p.data ?? null,
      dir: /** @type {{ x: number, y: number } | null} */ (null),
      sweep: typeof p.sweep === 'function' ? p.sweep : null,
      onExpire: p.onExpire ?? null,
      // runs when it is wiped in the air (wipe): the client's ON_PROJECTILE_ELIMINATE actions
      onWipe: typeof p.onWipe === 'function' ? p.onWipe : null,
      // runs when the cast that waits for it is cut (cut)
      onCut: typeof p.onCut === 'function' ? p.onCut : null,
      miss: this.battle._castMiss,     // the cast's it was fired in (the client's Projectile.Init takes the ability's `damageMissFlag`)
      age: 0,
      maxAge: p.maxAge != null && p.maxAge > 0 ? p.maxAge : 10,
      moveScale: 1,
    };
    if (p.dir) {
      const dx = fin(p.dir.x, 0), dy = fin(p.dir.y, 0), n = hypot(dx, dy);
      proj.dir = n > 0 ? { x: dx / n, y: dy / n } : { x: 0, y: 0 };
      proj.target = null;
      proj.tseq = 0;
    }
    this.list.push(proj);
    return proj;
  }

  /** Every projectile in flight, one step each in their order (the units' tick runs them in its line instead). @param {number} dt */
  update(dt) {
    const list = this.list;
    for (let i = 0, n = list.length; i < n; i++) if (!list[i].done && this.list === list) this.step(list[i], dt);
    this.compact();
  }

  /** Drop the projectiles that ended. */
  compact() {
    if (this.list.some((p) => p.done)) this.list = this.list.filter((p) => !p.done);
  }

  /** One step of projectile `p`: it flies, then hits (onHit), ends unseen (onExpire) or fizzles in this same turn.
   * @param {Projectile} p @param {number} dt */
  step(p, dt) {
    if (p.done) return;
    const t = dt * p.moveScale;
    p.age += t;
    if (p.wait > 0) { p.wait--; return; }
    if (p.dir) {
      p.x += p.dir.x * p.speed * t;
      p.y += p.dir.y * p.speed * t;
      const sweep = p.sweep;
      const hit = sweep ? this.battle._safe(() => sweep(p), 'projectile.sweep', p.source) : null;
      if (hit) { p.target = hit; p.tseq = hit.deploySeq; this._land(p); }
      else if (p.age >= p.maxAge) {
        p.done = true;
        const end = p.onExpire;
        if (end) this.battle._safe(() => this._inCast(p, () => end({ battle: this.battle, projectile: p, target: null, x: p.x, y: p.y })), 'projectile.onExpire', p.source);
      }
      return;
    }
    if (p.target) {
      if (p.target.alive && !p.target.hidden && p.target.deploySeq === p.tseq) { p.tx = fin(p.target.x, p.tx); p.ty = fin(p.target.y, p.ty); }
      else if (!p.hitDead) { p.done = true; return; } // fizzle
      else p.target = null;
    }
    if (p.turns > 0) {
      p.x = p.tx; p.y = p.ty;
      if (--p.turns === 0) { this._land(p); return; }
      const turn = p.onTurn;
      if (turn && this.battle._safe(() => { this.landing++; try { return this._inCast(p, () => turn(p)); } finally { this.landing--; } }, 'projectile.onTurn', p.source) === true) p.done = true;
      return;
    }
    const dx = p.tx + p.ax - p.x, dy = p.ty + p.ay - p.y;
    const d = hypot(dx, dy);
    const step = p.speed * t;
    if (d - step <= REACH || p.age >= p.maxAge) {
      p.x = p.tx; p.y = p.ty;
      this._land(p);
    } else {
      p.x += (dx / d) * step;
      p.y += (dy / d) * step;
    }
  }

  /** `fn` with the miss of the cast `p` was fired in: the client asks the running projectile's flag before the ability's
   * (`Entity._VerifyAbilityDamageMiss`). @template T @param {Projectile} p @param {() => T} fn @returns {T} */
  _inCast(p, fn) {
    const prev = this.battle._castMiss;
    this.battle._castMiss = p.miss;
    try { return fn(); } finally { this.battle._castMiss = prev; }
  }

  /** @param {Projectile} p */
  _land(p) {
    p.done = true;
    const onHit = p.onHit;
    if (!onHit) return;
    const t = p.target && p.target.alive && p.target.deploySeq === p.tseq ? p.target : null;
    this.battle._safe(() => {
      this.landing++;
      try { this._inCast(p, () => onHit({ battle: this.battle, projectile: p, target: t, x: p.x, y: p.y })); } finally { this.landing--; }
    }, 'projectile.onHit', p.source);
  }

  /**
   * Wipe projectile `p` in the air (the client's Projectile.TryEliminate, for one that is `eliminatable` — the caller
   * asks `noWipe`): it ends without landing, and its `onWipe` runs (ON_PROJECTILE_ELIMINATE). Dropped at the next compact().
   * @param {Projectile} p
   */
  wipe(p) {
    if (p.done) return;
    p.done = true;
    const wiped = p.onWipe;
    if (wiped) this.battle._safe(() => wiped({ battle: this.battle, projectile: p, target: null, x: p.x, y: p.y }), 'projectile.onWipe', p.source);
  }

  /**
   * Stop projectile `p` in the air as the cast that waits for it is cut (linkcast.js; the client's Projectile.Interrupt): `onCut` runs
   * when its target still stands — the hit of one with `_alwaysHitTraceTargetInTheEnd`, on that target only — else as wipe().
   * @param {Projectile} p
   */
  cut(p) {
    const hit = p.onCut, t = p.target;
    if (p.done || !hit) { this.wipe(p); return; }
    p.done = true;
    if (!t || !t.alive || t.hidden || t.deploySeq !== p.tseq) return;
    this.battle._safe(() => {
      this.landing++;
      try { hit({ battle: this.battle, projectile: p, target: t, x: t.x, y: t.y }); } finally { this.landing--; }
    }, 'projectile.onCut', p.source);
  }

  /** Stop projectile `p` in the air with nothing run (the client's Projectile.Interrupt on one that neither reaches nor
   * hits in the end). @param {Projectile} p */
  stop(p) { p.done = true; }

  clear() { this.list = []; }
}
