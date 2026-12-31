// shared/shotFlight.js — how far an operator's shot flies on the board: from its muzzle to the hit point of its target.
//
// Official client (`BasicMovement.OnInit` / `ParacurveMovement.OnInit`): a projectile starts at its mode attack's mount
// point (`RangedAttack._GetMountPoint`: MUZZLE or a special point) and flies to the target's hit mount point
// (`RangedAttack.GetTargetLocatable`, `_projectileDestination` 0: `Entity.hitMountPoint`); its flight time is the board
// distance of those two points' `mapPositionV3` (x, y) over `_speed`. Both points are Transforms under the unit's model
// `Graphic`, turned X −30°: a point `dv` tiles up the model stands dv·cos 30° rows back (+y) and du along the side the
// model faces (render/fxpoints.js modelOffset, the same turn). data/*.json carries them per model as
// { F: [du, dv], B?: [du, dv], D?: [du, dv] } (tools/build-data.mjs opMounts / opHitAt / enemyHitAt; docs/rules/sim.md
// 「투사체의 출발·도착 점」). The sim (server/sim/ai.js) and the view (render/fxgame.js trailShot) both take the flight
// from here, so the hit lands as the drawn shot arrives. Map axes as the sim's: x = column, y = row (UP = +y).
// Also the follow target of a 捕网's effects (netFollow), which the sim and the view pick alike.
// Pure: no Node API, no wall clock, no Math.random (the sim imports it).

import { faceOf, faceNow, facesDown, turnFace, NEAR_SQ } from './faceTurn.js';

/** cos 30°: the board share of a model point's height (the Graphic's X −30°). */
export const MODEL_PLANE_COS = Math.sqrt(3) / 2;

/**
 * The facing of a unit deployed toward `dir` ('UP' | 'RIGHT' | 'DOWN' | 'LEFT') that turns toward (dx, dy) from its deploy
 * facing, by the client's turn (shared/faceTurn.js turnFace:
 * the mirror by ParseDirection(v, 0) or the sign of x beyond 0.2; the Back model for ParseDirection(v, 0.25) UP, the Front
 * one again for DOWN; within 0.2 tiles no turn). No (dx, dy): its deploy side. For a unit that keeps no facing of its own
 * (shotEnds without `face`).
 * @param {string|null|undefined} dir
 * @param {number} [dx]
 * @param {number} [dy]
 */
function shotFacing(dir, dx = 0, dy = 0) {
  const f = faceOf(dir);
  if (dx * dx + dy * dy > NEAR_SQ) turnFace(f, dx, dy);
  return f;
}

/**
 * The model side a facing shows: { lr: ±1 (mirrored when −1), back: the Back model }, and for a unit deployed toward `dir` whether the
 * ability that lets a shot go at point `m` plays its facing-down clip, or the model shows its Down face (`down`: the point's `by`).
 * @param {import('./faceTurn.js').FaceState} f @param {ModelPoint | null} [m] @param {string | null} [dir]
 */
const sideOf = (f, m = null, dir = null) => ({ lr: f.lr < 0 ? -1 : 1, back: f.ud === 'UP', down: !!m?.D && facesDown(m.by, dir, f) });

/**
 * The board offset [dx, dy] (columns, rows) from a unit's root of its model point `m` ({ F: [du, dv], B?: [du, dv], D?: [du, dv],
 * o?: [dx, dy] }: a shot's `from`, a unit's `hitAt`) on side `face` (sideOf), or null without one. [du, dv] lie on the model's plane
 * from its skeleton frame's origin, which stands `o` off the root on the board (the prefab's FaceSwitcher under the Graphic,
 * an enemy's Graphic place — tools/build-data.mjs modelPoint; the left-facing turn is the skeleton's, below that frame, so
 * `o` does not mirror; render/units.js draws the model there, `faceDX` / `modelDY`).
 * @param {ModelPoint|null|undefined} m
 * @param {{ lr: number, back: boolean, down?: boolean }} face
 * @returns {number[]|null}
 */
export function boardOffset(m, face) {
  const p = face.down && m?.D ? m.D : face.back ? m?.B || m?.F : m?.F || m?.B;
  if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null;
  const o = Array.isArray(m?.o) && Number.isFinite(m.o[0]) && Number.isFinite(m.o[1]) ? m.o : null;
  return [p[0] * (face.lr < 0 ? -1 : 1) + (o ? o[0] : 0), p[1] * MODEL_PLANE_COS + (o ? o[1] : 0)];
}

/**
 * A model point of a unit: { F: [du, dv], B?: [du, dv], o?: [dx, dy] } (boardOffset); a shot's `from` also D: its spot in the ability's
 * facing-down clip or on a three-faced model's Down model, shown as `by` says (faceTurn.js facesDown).
 * @typedef {{ F?: number[], B?: number[], D?: number[], by?: string, o?: number[] }} ModelPoint
 */

/**
 * A unit's hit point in its attack mode `mode` (an enemy's `hitAt.modes`: 守墓石像 `Fly`), else its own.
 * @param {unknown} hitAt its data `hitAt` (a ModelPoint with `modes` { [mode]: ModelPoint })
 * @param {string|null|undefined} mode
 * @returns {ModelPoint | null}
 */
export function hitMountOf(hitAt, mode) {
  if (!hitAt || typeof hitAt !== 'object') return null;
  const modes = /** @type {{ modes?: unknown }} */ (hitAt).modes;
  const m = typeof mode === 'string' && modes && typeof modes === 'object' ? /** @type {Record<string, unknown>} */ (modes)[mode] : null;
  return /** @type {ModelPoint} */ (m && typeof m === 'object' ? m : hitAt);
}

/**
 * The ends of a shot from shooter `s` at target `t`: { from: [dx, dy] from the shooter's root, to: [dx, dy] from the
 * target's }, each [0, 0] where the data has no point (an extract-less build: unit to unit as before). `shot`: the
 * shooter's shot record (its `from`); `t.hitAt` / `t.mode`: the target's hit points and attack mode.
 * A unit that keeps its facing (`face`: an operator's or a summon's FaceState — the sim's Unit `face`, the view's) shows the
 * side its turns left it on: the battle's events turn it as each ability starts (`AbstractAnimatedAbility.OnCastStart` →
 * `DealWithFaceDirection`, by the ability's flag: 1 / 4 to its target, 2 `_faceToDefault` its deploy direction, 3
 * `_faceToFront` its front, 0 none — server/sim/ai.js swingFace / castFace) and back to its deploy direction with no target
 * left, the sim (ai.js turnByEvent) and the view (render/face-turn.js faceEvent) alike (shared/faceTurn.js allyTurn), so
 * a shot leaves the model as it stands at the strike, every target of the attack alike. An enemy's model (`lr`: the side ±1
 * it faces now — the sim's ai.js modelLr, the view's `visFacing`; its walk, casts, swings and pushes turned it by
 * shared/faceTurn.js enemyLr, `UnitAnimator.CalculateDirection`) shows that side, shooter and target alike: it has one
 * skeleton, its Front points. A shooter with neither (a bare place) turns by the shot record's `face` from its deploy side —
 * absent / 1 / 4 toward the target, 2 / 0 none, 3 the Front model; a target with neither stands on its deploy side.
 * @param {{from?: unknown, face?: number}|null|undefined} shot its `from`: a ModelPoint
 * @param {{x: number, y: number, dir?: string|null, face?: import('./faceTurn.js').FaceState|null, lr?: number|null}} s
 * @param {{x: number, y: number, dir?: string|null, face?: import('./faceTurn.js').FaceState|null, lr?: number|null, hitAt?: unknown, mode?: string|null}} t
 * @returns {{ from: number[], to: number[] }}
 */
export function shotEnds(shot, s, t) {
  const f = shot?.face;
  const m = /** @type {ModelPoint | null} */ (shot?.from ?? null), side = (/** @type {import('./faceTurn.js').FaceState} */ x) => sideOf(x, m, s.dir);
  const face = s.face ? side(faceNow(s.face, s.dir)) : s.lr ? modelSide(s.lr) : f === 2 || f === 0 ? side(shotFacing(s.dir)) : f === 3 ? { lr: sideOf(shotFacing(s.dir)).lr, back: false } : side(shotFacing(s.dir, t.x - s.x, t.y - s.y));
  const from = boardOffset(m, face) || [0, 0];
  const to = boardOffset(hitMountOf(t.hitAt, t.mode), t.face ? sideOf(faceNow(t.face, t.dir)) : t.lr ? modelSide(t.lr) : sideOf(shotFacing(t.dir))) || [0, 0];
  return { from, to };
}

/** The side an enemy's model shows facing `lr` (±1): it has no Back model. @param {number} lr */
const modelSide = (lr) => ({ lr: lr < 0 ? -1 : 1, back: false });

/**
 * The follow target of a 捕网 / anchor's effects (official client: NetCatcherProjectile.GetEffectFollowTarget, read by its
 * SnsantSkill2ProjectileEffectBehaviour — 歌蕾蒂娅 S3's closing 捕网, 乌尔比安 S1's anchors): of the enemies its cast caught,
 * in the cast's order, those alive, the first within the thrower's block range (BattleUtil.CheckTargetWithinBlockRange:
 * `blockR`, the sim's PULL_STOP_RADIUS), else the nearest to her — the first of equals. Only the net on that enemy draws.
 * The sim picks the net whose stop it tells (kits op-glady.js / op-ulpia.js: fx 'netStop'), the view picks again each frame
 * (render/fxgame.js planHarpoon: `get` maps its ids to views). Distances squared, as the client's `mapPosition` ones.
 * @template T, U
 * @param {number} ox @param {number} oy the thrower's place
 * @param {readonly T[]} foes @param {number} blockR
 * @param {(f: T) => U | null | undefined} [get] what each entry stands for (default itself)
 * @returns {U | null}
 */
export function netFollow(ox, oy, foes, blockR, get = (f) => /** @type {U} */ (/** @type {unknown} */ (f))) {
  let best = null, bd = Infinity;
  const r2 = blockR * blockR;
  for (const f of foes) {
    const e = /** @type {{ x: number, y: number, alive?: boolean } | null | undefined} */ (/** @type {unknown} */ (get(f)));
    if (!e || e.alive === false) continue;
    const dx = Number(e.x) - ox, dy = Number(e.y) - oy, d = dx * dx + dy * dy;
    if (d <= r2) return /** @type {U} */ (/** @type {unknown} */ (e));
    if (d < bd) { best = e; bd = d; }
  }
  return /** @type {U | null} */ (/** @type {unknown} */ (best));
}
