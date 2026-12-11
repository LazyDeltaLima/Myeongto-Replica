// server/sim/linkcast.js — a cast that lasts until its projectiles are gone (the client's RangedAttack with
// `_waitForProjectileInvalid`, `_fireAttackFinishWhenProjectileInvalid` and `_waitForAnimEndWhenProjectileInvalid`, its clips a
// ThreePartChannelingAnimation: the harpoons of 崖心 S2 and 歌蕾蒂娅 S1 / S2, the anchors of 乌尔比安 S1; docs/rules/sim.md
// 「투사체를 기다리는 시전」).
// The clip record's `link` { end, post } (tools/build-data.mjs linkOf) marks one. The cast strikes on its begin clip's OnAttack
// frame, loops while one of its projectiles flies or pulls, then plays its end clip: it ends with that clip, or after max(what
// is left of its attack interval, `post`) when that comes first. Its cooldown runs from its start all the while. A cast cut
// before its projectiles are gone (a stun, 缴械, a 【移动】, a detached mode) stops them, and so does a silence, which leaves the
// cast itself to end as above (RangedAttack.OnCastEnd, LinkProjectile.OnTick `_isSilenceable`: its source silenced or stunned).
// `close`: the channel a skill's sequence group closes on (歌蕾蒂娅 S3's FinalAttack, its 捕网; skills.js closeCast), cast as the
// skill ends. Its begin clip and loop play from the 'skill' off event, its end clip from the 'endScale' event. The group does not
// interrupt it (`_alsoInterruptCurrentSubAbility` 0): when a stun, a freeze, a sleep … ends the Skill state, it goes on by itself —
// only a stun stops its projectiles, as above; a throw still to come then waits for the OnAttack of her next attack (hearStrike), at
// most the cast's attack time, as the cut clip sends none.

// 死芒 S2 (a timed skill whose links are its projectiles) waits in her kit, which ends the skill as the last one is gone and hands what is
// left of the cast (linkRest) to skills.js endClip.

// A `bare` link { trace, keep } (tools/build-data.mjs linkOf) is the same wait without the channel (no `_waitForAnimEndWhenProjectileInvalid`): the
// ability plays its clip once, and its cast lasts until that action is over and its projectiles are gone, whichever comes
// later (断崖 S1, 灵知 S1, 陨星, W S1, 异客, 温蒂 S3, 星源, 惊蛰 …). Cut before that, they stop in the air — `trace`: hitting the enemy
// they were aimed at, and no other, at once (ProjectileSystem.cut) —, unless `keep` (`_notClearProjectileWhenCastEnd`). A silence stops none.

import { ownStun } from './buffs.js';
/** @import { Battle } from './Battle.js' */
/** @import { Unit } from './units.js' */
/** @import { Projectile } from './projectiles.js' */
/**
 * A projectile such a cast waits for: in flight (a Projectile, or one its kit flies itself: `stop` cuts it), or the pull it does (Battle.pull's record).
 * @typedef {Projectile | import('./units.js').Pull | { done: boolean, stop: () => void }} Linked
 * @typedef {{ end: number, post: number, bare?: boolean, trace?: boolean, keep?: boolean }} Link
 * A closing channel's own: `fire` throws its projectiles at `strikeAt` (null once it has); `loose`: the Skill state it held is over.
 * @typedef {{ strikeAt: number, fire: (() => void) | null, loose: boolean }} ClosingCast
 * The cast under way: its `link`, its start, its attack interval then, the clips' length together, what it
 * waits for; `skill`: it holds the Skill state (a CastSkill's), else it is an attack's swing.
 * @typedef {{ link: Link, at: number, iv: number, dur: number, skill: boolean, shots: Linked[], close: ClosingCast | null }} LinkCast
 */

/** Whether `u`'s attack interval `iv` shortens clips `dur` s long together (`UpdatePlaybackSpeed`: never longer). @param {number} iv @param {number} dur */
const scaleOf = (iv, dur) => (iv > 0 ? Math.min(1, iv / dur) : 1);

/**
 * How long a cast goes on once its projectiles are gone, `gone` s after its start: its end clip at scale `k` — after the begin clip, when
 * that one has not played out yet (it caught nothing, a silence) —, or max(what is left of its time `iv`, `post`) when that comes first.
 * `dur`: its begin and end clips together.
 * @param {{ end: number, post: number }} link @param {number} dur @param {number} iv @param {number} k @param {number} gone
 */
export const linkRest = (link, dur, iv, k, gone) => Math.min(
  Math.max(0, (dur - link.end) * scaleOf(iv, dur) - gone) + link.end * k, Math.max(iv - gone, link.post));

/**
 * `u` starts a cast that waits for its projectiles: until they are gone it holds (its swing's `castLeft` / its Skill state).
 * `dur`: its begin and end clips together, s.
 * @param {Battle} b @param {Unit} u @param {Link} link @param {number} dur @param {boolean} skill @param {ClosingCast | null} [close]
 */
export function openLinkCast(b, u, link, dur, skill, close = null) {
  dropLinkCast(b, u);
  u.linkCast = { link, at: b.time, iv: u.s.interval, dur, skill, shots: [], close };
  if (skill) u.skillStateUntil = u.skillAnimUntil = Infinity;
  else u.castLeft = Infinity;
}

/**
 * `u` starts a cast with a `bare` link: it lasts its `action` s and until its projectiles are gone. `cooldown`: a Skill state's, s —
 * castable again no sooner (null: an attack's swing, whose cooldown is the attack's).
 * @param {Battle} b @param {Unit} u @param {Link} link @param {number} action @param {number | null} [cooldown]
 */
export function openBareCast(b, u, link, action, cooldown = null) {
  dropLinkCast(b, u);
  u.linkCast = { link, at: b.time, iv: cooldown ?? 0, dur: action, skill: cooldown != null, shots: [], close: null };
  if (cooldown != null) u.skillStateUntil = Infinity;
  else u.castLeft = Infinity;
}

/** A cast starts while one still waits: that one is cut — a bare one of a detached mode's attack plays on by itself instead (its
 * shots land as they would; only its end is noted at its action's). @param {Battle} b @param {Unit} u */
function dropLinkCast(b, u) {
  const c = u.linkCast;
  if (!c) return;
  if (c.link.bare && !c.skill && u.atkOffLeft === Infinity) u.atkOffLeft = Math.max(1e-6, c.at + c.dur - b.time);
  else if (!c.link.keep) stopLinked(b, c);
}

/**
 * `u` casts the channel its skill closes on (`c`: data `cast.close`): `fire` throws its projectiles on the begin clip's OnAttack.
 * Returns the scale its begin and end clips play at, fitted into the attack interval as it is cast.
 * @param {Battle} b @param {Unit} u @param {{ begin: number, hit: number, end: number, post: number }} c @param {() => void} fire
 */
export function openClosingCast(b, u, c, fire) {
  const dur = c.begin + c.end, k = scaleOf(u.s.interval, dur);
  openLinkCast(b, u, c, dur, true, { strikeAt: b.time + c.hit * k, fire, loose: false });
  return k;
}

/**
 * An attack of `u` strikes: its clip's OnAttack is the one a skill ability cut before its strike still waits for, when its sequence
 * group let it run on (`EasyToStartAbility.WaitForNextEvent` takes the next of its owner, whichever clip sends it): a closing cast's
 * throw, the stage of a `castCarriesOn` cast (skills.js _tickCast), a drone's own cast (`attackEventAt`: op-whitw2.js S2).
 * @param {Battle} b @param {Unit} u
 */
export function hearStrike(b, u) {
  u.attackEventAt = b.time;
  const close = u.linkCast?.close;
  if (close?.loose && close.fire) close.strikeAt = b.time;
  const sk = u.skill, stage = sk?._castStage;
  if (stage?.cut && stage.strikeAt != null && sk?.cast?.wait) stage.strikeAt = b.time;
}

/**
 * The cast under way waits for `shot` too: a projectile it fired, the pull that one does. Returns it.
 * @template {Linked | void} T
 * @param {Unit} u @param {T} shot @returns {T}
 */
export function linkShot(u, shot) {
  if (shot && u.linkCast) u.linkCast.shots.push(/** @type {Linked} */ (shot));
  return shot;
}

/** @param {Battle} b @param {LinkCast} c */
function stopLinked(b, c) {
  for (const s of c.shots) {
    if (s.done) continue;
    if ('isProjectile' in s) b.projectiles.cut(s);
    else if ('stop' in s) s.stop();
    else b.stopPull(s);
  }
}

/**
 * One tick of `u`'s cast that waits for its projectiles, after its own turn (the client's coroutine sees a projectile that ended
 * in this step's physics one step later).
 * @param {Battle} b @param {Unit} u
 */
export function tickLinkCast(b, u) {
  const c = u.linkCast;
  if (!c) return;
  if (c.link.bare) { tickBareCast(b, u, c); return; }
  const off = !c.skill && u.atkOffLeft === Infinity;   // (a mode switch detached the attack, which plays on: ai.js tickAlly)
  const here = u.alive && u.deployed, close = c.close;
  const holds = here && !close?.loose && (c.skill ? u.skillStateUntil === Infinity : off || u.castLeft === Infinity);
  if (close && here && !holds && !close.loose) {
    close.loose = true;
    if (close.fire) close.strikeAt = c.at + c.iv;
    if (u.skillAnimUntil === Infinity) u.skillAnimUntil = b.time;
    b._ev(['endScale', u.id, 0]);
  }
  const runs = holds || (here && !!close);
  if (!runs || u.s.flags.silence || (u.s.flags.stun && ownStun(u))) stopLinked(b, c);
  if (!runs) {
    u.linkCast = null;
    if (u.skillAnimUntil === Infinity) u.skillAnimUntil = b.time;
    if (c.skill && !close) u.skill?.linkEnd(c.at + c.iv, 1);
    return;
  }
  if (close?.fire) {
    if (b.time + 1e-9 < close.strikeAt) return;
    const { fire } = close;
    close.fire = null;
    b._safe(fire, 'skill.closeCast', u);
    return;
  }
  if (close ? false : c.skill ? u.skill?._castStage : off ? u.swingOff : u.swing) return;   // before its strike
  if (c.shots.some((s) => !s.done)) return;
  u.linkCast = null;
  if (close?.loose) return;
  const k = scaleOf(u.s.interval, c.dur);
  const rest = linkRest(c.link, c.dur, c.iv, k, b.time - c.at);
  if (close) {
    u.skillStateUntil = u.skillAnimUntil = b.time + rest;
    b._ev(['endScale', u.id, Math.round(k * 1e4) / 1e4, Math.round(rest * 1e3) / 1e3]);
  } else if (c.skill) {
    u.skillStateUntil = u.skillAnimUntil = b.time + rest;
    u.skill?.linkEnd(Math.max(b.time + rest, c.at + c.iv), k);
  } else if (off) u.atkOffLeft = rest;
  else {
    u.castLeft = rest;
    u.atkSpellExit = b.time + rest;
  }
}

/** tickLinkCast of a cast with a `bare` link. @param {Battle} b @param {Unit} u @param {LinkCast} c */
function tickBareCast(b, u, c) {
  const off = !c.skill && u.atkOffLeft === Infinity;
  const holds = u.alive && u.deployed && (c.skill ? u.skillStateUntil === Infinity : off || u.castLeft === Infinity);
  if (holds) {
    if (c.skill ? u.skill?._castStage : off ? u.swingOff : u.swing) return;   // before its strike
    if (c.shots.some((s) => !s.done)) return;
  } else if (!c.link.keep) stopLinked(b, c);
  u.linkCast = null;
  const rest = holds ? Math.max(0, c.at + c.dur - b.time) : 0;
  if (c.skill) {
    if (holds) u.skillStateUntil = b.time + rest;
    u.skill?.linkEnd(Math.max(b.time + rest, c.at + c.iv), 1);
  } else if (!holds) return;
  else if (off) {
    u.atkOffLeft = rest;
    if (!(rest > 0)) u.attackEndAt = b.time;
  } else {
    u.castLeft = rest;
    u.atkSpellExit = Math.max(u.atkSpellExit ?? 0, b.time + rest);
  }
}
