// server/sim/linkcast.js — a cast that lasts until its projectiles are gone (the client's RangedAttack with
// `_waitForProjectileInvalid`, `_fireAttackFinishWhenProjectileInvalid` and `_waitForAnimEndWhenProjectileInvalid`, its clips a
// ThreePartChannelingAnimation: the harpoons of 崖心 S2 and 歌蕾蒂娅 S1 / S2, the anchors of 乌尔比安 S1; docs/rules/sim.md
// 「투사체를 기다리는 시전」).
// The clip record's `link` { end, post } (tools/build-data.mjs linkOf) marks one. The cast strikes on its begin clip's OnAttack
// frame, loops while one of its projectiles flies or pulls, then plays its end clip: it ends with that clip, or after max(what
// is left of its attack interval, `post`) when that comes first. Its cooldown runs from its start all the while. A cast cut
// before its projectiles are gone (a stun, 缴械, a 【移动】, a detached mode) stops them, and so does a silence, which leaves the
// cast itself to end as above (RangedAttack.OnCastEnd, LinkProjectile.OnTick `_isSilenceable`).

/** @import { Battle } from './Battle.js' */
/** @import { Unit } from './units.js' */
/** @import { Projectile } from './projectiles.js' */
/**
 * A projectile such a cast waits for: in flight (a Projectile), or the pull it does (Battle.pull's record).
 * @typedef {Projectile | import('./units.js').Pull} Linked
 * The cast under way: its `link`, its start, its attack interval and clip scale then, the clips' length together, what it
 * waits for; `skill`: it holds the Skill state (a CastSkill's), else it is an attack's swing.
 * @typedef {{ link: { end: number, post: number }, at: number, iv: number, dur: number, skill: boolean, shots: Linked[] }} LinkCast
 */

/** Whether `u`'s attack interval `iv` shortens clips `dur` s long together (`UpdatePlaybackSpeed`: never longer). @param {number} iv @param {number} dur */
const scaleOf = (iv, dur) => (iv > 0 ? Math.min(1, iv / dur) : 1);

/**
 * `u` starts a cast that waits for its projectiles: until they are gone it holds (its swing's `castLeft` / its Skill state).
 * `dur`: its begin and end clips together, s.
 * @param {Battle} b @param {Unit} u @param {{ end: number, post: number }} link @param {number} dur @param {boolean} skill
 */
export function openLinkCast(b, u, link, dur, skill) {
  if (u.linkCast) stopLinked(b, u.linkCast);
  u.linkCast = { link, at: b.time, iv: u.s.interval, dur, skill, shots: [] };
  if (skill) u.skillStateUntil = u.skillAnimUntil = Infinity;
  else u.castLeft = Infinity;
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
    if ('isProjectile' in s) b.projectiles.wipe(s);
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
  const off = !c.skill && u.atkOffLeft === Infinity;   // (a mode switch detached the attack, which plays on: ai.js tickAlly)
  const holds = u.alive && u.deployed && (c.skill ? u.skillStateUntil === Infinity : off || u.castLeft === Infinity);
  if (!holds || u.s.flags.silence) stopLinked(b, c);
  if (!holds) {
    u.linkCast = null;
    if (u.skillAnimUntil === Infinity) u.skillAnimUntil = b.time;
    if (c.skill) u.skill?.linkEnd(c.at + c.iv, 1);
    return;
  }
  if (c.skill ? u.skill?._castStage : off ? u.swingOff : u.swing) return;   // before its strike
  if (c.shots.some((s) => !s.done)) return;
  u.linkCast = null;
  const k = scaleOf(u.s.interval, c.dur);
  const rest = Math.min(c.link.end * k, Math.max(c.iv - (b.time - c.at), c.link.post));
  if (c.skill) {
    u.skillStateUntil = u.skillAnimUntil = b.time + rest;
    u.skill?.linkEnd(Math.max(b.time + rest, c.at + c.iv), k);
  } else if (off) u.atkOffLeft = rest;
  else {
    u.castLeft = rest;
    u.atkSpellExit = b.time + rest;
  }
}
