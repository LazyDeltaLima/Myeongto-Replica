// public/js/render/fx/face.js — how an official effect turns to the direction it is played with and how fast / how late it
// plays (maintainer decisions 2026-10-11, docs/rules/fx.md 「좌우 거울·재생 속도·루트 지연」). Pure: the prefab JSON's root
// `face` record (tools/local-extract/fx_extract.py root_face) in, numbers out — render/fxplayer.js FxInstance applies them.

import { DIR_STEP, DIRS } from '../../../../shared/dir.js';

/**
 * @import { Three, ThreeObj } from '../board3d/materials.js'
 * @import { FxInstance } from '../fxplayer.js'
 */
/**
 * A prefab's root records, the ones read here (fx_extract.py root_face, body_face, projectile_turn).
 * @typedef {{ face?: { rot?: number, left?: number, body?: number, dir?: number, [key: string]: unknown } | null, bodyFace?: number, mainRot?: unknown[], roll?: number,
 *   still?: unknown, stillBy?: string[], [key: string]: unknown }} FxRoot
 */
/** The board-frame angle of each direction (+x = column, +y = row = UP; counter-clockwise degrees). @type {Readonly<Record<string, number>>} */
export const DIR_DEG = { RIGHT: 0, UP: 90, LEFT: 180, DOWN: 270 };
/** SharedConsts.FOUR_WAYS — each direction as a vector. @type {Readonly<Record<string, Readonly<{ x: number, y: number }>>>} */
export const FOUR_WAYS = Object.freeze(Object.fromEntries(DIRS.map((d) => [d, Object.freeze({ x: DIR_STEP[d][0], y: DIR_STEP[d][1] })])));

/** The four-way direction of a vector (its larger axis; `null` / zero = RIGHT). @param {{ x?: unknown, y?: unknown } | null | undefined} d */
export function parseDir(d) {
  const x = Number(d?.x) || 0, y = Number(d?.y) || 0;
  if (Math.abs(x) >= Math.abs(y)) return x < 0 ? 'LEFT' : 'RIGHT';
  return y < 0 ? 'DOWN' : 'UP';
}

/**
 * The client's `ParticleEffect.FaceTo` for a root `face` record and the direction the effect is played
 * with (`Effect.Play`: the caster's faceVector — left / right as it is drawn, ±x even facing up / down — or a
 * four-way facing with `_useFourDirectionalFace`, or target − caster with `_useOwnerToTargetDirection`; with
 * `_useBodyRotation` (`face.body`) the four-way direction of the entity it is created on, `body`). By `_rotateType`:
 *   1 FLIP_TWO_SIDE  — flipped when the direction points left (`_leftIsDefault`: right): its child 'rotation_y' turns 180°
 *                      about y and 'rotation_z' 180° about z (`flip`);
 *   2 FOUR_DIRECTION — 'rotation_z' turned by the 90° steps from `_mainDir` to the direction (`z`, degrees);
 *   3 FIXED_DIRECTION — 'rotation_z' turned by the steps from RIGHT to `_mainDir`, whatever the direction (`z`);
 *   4 ANY_DIR        — MapUtil.FaceTo2d: the Effect's `_bodyTransofrm` (`face.bodyNode`, the root in every prefab of the
 *                      pool) gets localRotation z = atan2(direction) − 90° — its +y points along the direction (`any`,
 *                      degrees; 2026-10-23, official client);
 *   0 NONE (and any other value) — neither flipped nor turned.
 * Returns { flip?, z?, any? } (an empty object for NONE) or null without a record (no ParticleEffect on the root: the
 * caller keeps the old mirror).
 * @param {{ rot?: number, left?: number, body?: number, dir?: number }|null|undefined} face
 * @param {{ x: number, y: number }|null|undefined} dir
 * @param {string|null} [body] 'UP' | 'RIGHT' | 'DOWN' | 'LEFT'
 * @returns {{ flip?: boolean, z?: number, any?: number }|null}
 */
export function faceTurn(face, dir, body = null) {
  if (!face || typeof face !== 'object') return null;
  const d = face.body && body && FOUR_WAYS[body] ? FOUR_WAYS[body] : dir || FOUR_WAYS.RIGHT;
  const main = DIRS[face.dir ?? 0] || 'UP';   // (`_mainDir`, a number in the client's order)
  switch (face.rot) {
    case 1: return { flip: face.left ? (Number(d.x) || 0) > 0 : (Number(d.x) || 0) < 0 };
    case 2: return { z: (DIR_DEG[parseDir(d)] - DIR_DEG[main] + 360) % 360 };
    case 3: return { z: DIR_DEG[main] };
    case 4: return { any: (Math.atan2(Number(d.y) || 0, Number(d.x) || 0) * 180) / Math.PI - 90 };
    default: return {};
  }
}

/** `Defaults.EFFECT_DIRECTION` — the direction an effect played without one gets (`Effect.Play(speed)`: a projectile's
 * main effect on its body, a map position without a direction): up. */
export const EFFECT_DIRECTION = Object.freeze({ x: 0, y: 1 });

/**
 * (2026-11-17, official client) How an effect turns to direction `dir` as it plays: its root ParticleEffect's FaceTo
 * (`def.face`, faceTurn), else the base `Effect.FaceTo` every other root effect class keeps (ProjectileEffect, EmptyEffect,
 * SimpleEffect, MapEffect: `def.bodyFace`, fx_extract.py body_face) — MapUtil.FaceTo2d on its `_bodyTransofrm`: that node's
 * localRotation becomes Euler(0, 0, atan2(dir) − 90°), never a mirror (`{ any, node }`, degrees). null without either record
 * (an old extract, a root without an effect component: the caller keeps the old mirror). `dir` null = EFFECT_DIRECTION
 * for the base turn.
 * 2026-11-18 (official client): a ProjectileEffect root (its `mainRot` record, fx_extract.py projectile_turn) is a
 * projectile's main effect — `Projectile._CreateMainEffect` parents it to the body with `Misc.Reset` and plays it with
 * `Effect.Play(speed)`, so it always faces EFFECT_DIRECTION whatever `dir` the caller has, and then
 * `ProjectileEffect.OnBeforePlay` sets its root to `mainRot` (`main`, a Unity quaternion; `roll`, degrees about x) — every
 * extracted ProjectileEffect root is bound as a shot's trail. Without this a still shell (帝国炮火先兆者's, spawned on its
 * landing spot) was turned to the caller's ±x: −90°, its fall slanted across the screen (maintainer report).
 * @param {FxRoot} def the prefab's root records (face, bodyFace, mainRot, roll)
 * @param {{ x: number, y: number }|null|undefined} dir
 * @param {string|null} [body]
 * @returns {{ flip?: boolean, z?: number, any?: number, node?: number, main?: number[], roll?: number }|null}
 */
export function effectTurn(def, dir, body = null) {
  if (def?.face) return faceTurn(def.face, dir, body);
  if (!Number.isInteger(def?.bodyFace)) return null;
  const main = Array.isArray(def.mainRot) && def.mainRot.length === 4 ? def.mainRot.map((/** @type {unknown} */ v) => Number(v) || 0) : null;
  const d = main ? EFFECT_DIRECTION : dir || EFFECT_DIRECTION;
  const turn = { any: (Math.atan2(Number(d.y) || 0, Number(d.x) || 0) * 180) / Math.PI - 90, node: def.bodyFace };
  if (main) Object.assign(turn, { main }, Number(def.roll) ? { roll: Number(def.roll) } : null);
  return turn;
}

/**
 * (2026-10-22, official client) The direction the client's FollowDirection (`_FollowDirection`) gives its
 * effect through `FaceTo` as it plays and every frame after (once with `_onlyFollowOnPlay`), from the prefab's `follow`
 * record (fx_extract.py follow_direction) and its owner's facing `o`:
 *   'face'   faceVector — ±x by the drawn side `side` (× −1 with `left`);
 *   'four'   faceTo — the owner's face vector `to` (an attack turns it to its target);
 *   'owner'  SharedConsts.FOUR_WAYS[deploy direction `deploy`];
 *   'faceTo' LEFT when faceTo.x (× −1 with `left`) < 0 — ≤ 0 with `vflip` —, else RIGHT;
 *   'lorr'   the drawn side: LEFT / RIGHT as drawn with `left`, the other way without;
 *   'move'   an enemy's move direction — none here (no prefab of the pool has it): null.
 * null keeps the direction it has.
 * @param {{ src?: string, left?: number, vflip?: number }|null|undefined} follow
 * @param {{ side?: number, to?: { x: number, y: number }|null, deploy?: string|null }} o
 * @returns {{ x: number, y: number }|null}
 */
export function followDir(follow, o) {
  if (!follow || typeof follow !== 'object') return null;
  const s = follow.left ? -1 : 1;
  const left = (Number(o.side) || 1) < 0;
  const to = o.to || { x: left ? -1 : 1, y: 0 };
  switch (follow.src) {
    case 'four': return { x: Number(to.x) || 0, y: Number(to.y) || 0 };
    case 'owner': return FOUR_WAYS[/** @type {string} */ (o.deploy)] || null;
    case 'faceTo': { const x = s * (Number(to.x) || 0); return (follow.vflip ? x <= 0 : x < 0) ? FOUR_WAYS.LEFT : FOUR_WAYS.RIGHT; }
    case 'lorr': return (follow.left ? left : !left) ? FOUR_WAYS.LEFT : FOUR_WAYS.RIGHT;
    case 'move': return null;
    default: return { x: left ? -s : s, y: 0 };
  }
}

/**
 * (2026-10-22, official client) The copy the client's SwitchableEffectByFaceDirection plays instead (`_UpdateFace`,
 * as the effect plays): its owner's `faceDirection` (`dir4`, MapUtil.ParseDirection of faceTo) DOWN / UP / LEFT
 * with that copy named (`swFace` down / up / left: fx_extract.py switch_face), else null — this effect plays.
 * @param {{ up?: string, down?: string, left?: string }|null|undefined} sw
 * @param {string|null|undefined} dir4 'UP' | 'RIGHT' | 'DOWN' | 'LEFT'
 * @returns {string|null}
 */
export function faceSwitchCopy(sw, dir4) {
  if (!sw || typeof sw !== 'object') return null;
  const n = /** @type {Record<string, string | undefined>} */ ({ UP: sw.up, DOWN: sw.down, LEFT: sw.left })[/** @type {string} */ (dir4)];
  return typeof n === 'string' && n ? n : null;
}

/**
 * The playback speed an effect is played with (`Effect._LimitedPlaybackSpeed`): capped at `_limitedPlaybackSpeed` ÷ the
 * battle time scale when that is ≥ 0 (default 2.0 — the effect never runs faster than ×2 on screen). Without a record:
 * `speed` as given.
 * @param {{ speed?: number, limit?: number } | null | undefined} face
 * @param {unknown} [speed]
 * @param {number} [timeScale]
 */
export function cappedSpeed(face, speed = 1, timeScale = 1) {
  const s = Number(speed) > 0 ? Number(speed) : 1;
  if (!face || typeof face !== 'object') return s;
  const lim = face.limit ?? 2;
  return lim >= 0 ? Math.min(s, timeScale > 0 ? lim / timeScale : lim) : s;
}

/**
 * The playback speed an effect gets (`Effect._PlayInternal`): cappedSpeed, used only with `_usePlaybackSpeed` (`face.speed`
 * 0: the prefab's own speed, 1.0).
 * @param {{ speed?: number, limit?: number } | null | undefined} face
 * @param {unknown} [speed]
 * @param {number} [timeScale]
 */
export function playSpeed(face, speed = 1, timeScale = 1) {
  return face && typeof face === 'object' && face.speed === 0 ? 1 : cappedSpeed(face, speed, timeScale);
}

/**
 * How long (effect seconds: the clock of an effect playing at `speed`, playSpeed) before anything of the effect shows: the
 * root FxDelay (`FxDelay.OnEnable`: `_delayTime` ÷ the playback speed in game time = `_delayTime` here) plus
 * `_delayToPlay` (`_randomPlayDelay`, `rnd`: a random part of it) ÷ the capped speed it was played with in game time
 * (`Effect._PlayInternal`: InvokeAsync(DoPlay)) — `capped` (cappedSpeed), also for an effect that does not run at it.
 * @param {{ fxDelay?: unknown, delay?: unknown, rnd?: unknown } | null | undefined} face
 * @param {number} [speed]
 * @param {() => number} [random] what draws the part (1: its longest)
 * @param {number} [capped]
 */
export function rootWait(face, speed = 1, random = Math.random, capped = speed) {
  if (!face || typeof face !== 'object') return 0;
  return (Number(face.fxDelay) > 0 ? Number(face.fxDelay) : 0)
    + (Number(face.delay) > 0 ? (face.rnd ? random() : 1) * Number(face.delay) * speed / capped : 0);
}

/**
 * 2026-10-27 (effect bundle W2b, official client): a projectile's `_mainEffect` sits on the projectile's body, whose +y the
 * client turns to the flight (`MapUtil.FaceTo2d` / `FaceTo3dUpwardMajor`), and a ProjectileEffect root then takes the turn
 * `ProjectileEffect.OnBeforePlay` gives it on that body (fx_extract.py projectile_turn: `mainRot` in place of its own
 * rotation, then a random roll about its own x up to `roll`°, drawn once per play). `inst`: an FxInstance placed in board
 * coordinates, `a`: the flight's board angle (radians), `THREE` the three.js module. A root without the record keeps its own
 * rotation on the body. 2026-10-27 (bundle W2b-2): a body without `_rotateToTarget` is not turned at all — it keeps the
 * board's frame (fx_extract.py body_still: `still`, or `stillBy` naming the projectile `key` it flies on).
 * 2026-10-30 (official client): in this mode the turn is `FaceTo3dUpwardMajor` with the flight's 3D direction — the body
 * pitches with it (AdvancedMovement: target − position each tick; ParacurveMovement: along its arc; SmoothLerpDirection
 * keeps the new direction unless it turns by more than 90°). `a` is that direction `[dx, dy, dz]`, or a board angle for a
 * level flight (the same turn).
 * @param {(FxInstance & { _bodyTurned?: boolean }) | null | undefined} inst
 * @param {Three} THREE
 * @param {number | number[]} a
 * @param {() => number} [rnd]
 * @param {string | null} [key]
 */
export function bodyTurn(inst, THREE, a, rnd = Math.random, key = null) {
  if (!inst) return;
  const def = inst.def, root = inst.nodes?.[0];
  if (bodyStill(def, key)) inst.object.rotation.set(0, 0, 0);
  else if (Array.isArray(a)) upwardMajor(inst.object, THREE, a[0], a[1], a[2]);
  else inst.object.rotation.set(0, 0, a - Math.PI / 2);
  if (!Array.isArray(def?.mainRot) || !root || inst._bodyTurned) return;
  inst._bodyTurned = true;
  const q = def.mainRot, roll = Number(def.roll) || 0;
  root.quaternion.set(q[0], q[1], q[2], q[3]);
  if (roll) root.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (rnd() * roll * Math.PI) / 180));
}

/**
 * 2026-10-27 (official client): `obj` (an FxInstance's object) turned as MapUtil.FaceTo3dUpwardMajor(d, Vector3.forward)
 * turns a projectile body — LookRotation(forward = (d × fwd) × d, up = d) in the Unity frame (z = −height, so its forward
 * points down). In the scene (the Unity frame mirrored in z, FxInstance's `unity`): x = u × d, y = d, z = −u with u the
 * down vector made square to d. A direction straight down, or none, leaves it as it is.
 * @param {ThreeObj} obj @param {Three} THREE @param {number} dx @param {number} dy @param {number} dz
 */
export function upwardMajor(obj, THREE, dx, dy, dz) {
  const d = new THREE.Vector3(dx, dy, dz);
  if (d.lengthSq() < 1e-9) return;
  d.normalize();
  const u = new THREE.Vector3(0, 0, -1).addScaledVector(d, d.z);
  if (u.lengthSq() < 1e-9) return;
  u.normalize();
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(u, d), d, u.clone().negate());
  obj.quaternion.setFromRotationMatrix(m);
}

/**
 * Whether the projectile body a trail prefab `def` sits on stays unturned (bodyTurn), flying on projectile `key`.
 * @param {FxRoot | null | undefined} def @param {string | null} [key]
 */
export function bodyStill(def, key = null) {
  if (def?.still) return true;
  return Array.isArray(def?.stillBy) && typeof key === 'string' && def.stillBy.includes(key.toLowerCase());
}
