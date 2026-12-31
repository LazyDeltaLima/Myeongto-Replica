// shared/faceTurn.js — which side an operator's / summon's model faces while it fights, turned by the battle's events.
//
// The client turns a unit as an ability starts (`AbstractAnimatedAbility.OnCastStart` → `DealWithFaceDirection`:
// `Entity.FaceToTarget` → `FaceTo(target − own position)`, nothing within 0.2 tiles) and back to its deploy direction when
// it has no target left and blocks nobody (`Character.States.IdleState.OnEnter` → `TryFaceToIdleDirection` →
// `FaceToDirection(idle)`). The model follows in `CharacterAnimator.OnFaceChanged` → `FaceSwitcher.StartSwitch(lOrR,
// fourDir)`: two independent halves —
//   lOrR (mirror): `MapUtil.ParseDirection(dir, 0)` when that is LEFT / RIGHT, else the sign of dir.x beyond
//     `TOLERANCE_L_OR_R_DIRECTION` 0.2, else unchanged;
//   up / down (Back or Front model): fourDir = `ParseDirection(dir, ADDON_TO_L_OR_R_DIRECTION 0.25)` — the side
//     directions get +0.25 —, applied by `FaceSwitcher._TryUpdateDirection`: UP from DOWN always; DOWN from UP when
//     fourDir is DOWN (an attack) or anything but UP (idle); a LEFT / RIGHT fourDir keeps it.
// The sim sends each turn as an event ('swing', 'face', a kit's 'atk' — server/sim/ai.js), and both the sim
// (server/sim/ai.js turnByEvent: the side a shot leaves, shared/shotFlight.js shotEnds) and the view
// (public/js/render/face-turn.js faceEvent: the model drawn) turn by those events through allyTurn here, so the two hold
// the same side (docs/rules/sim.md 「투사체의 출발·도착 점」 모델의 앞·뒤와 좌우, docs/rules/render.md 「공격 방향」).
// Map axes as the sim's: x = column, y = row, UP = +y (row 0 is the bottom). Pure: no Node API (the sim imports it).

import { DIR_STEP, DIRS, isDir } from './dir.js';

/** Each direction's vector, in the order of DIRS. */
const VEC = DIRS.map((d) => DIR_STEP[d]);
/** CharacterAnimator constants. */
export const LR_TOLERANCE = 0.2;
export const LR_ADDON = 0.25;
/** Entity.FaceToTarget: no turn for a target this close (squared distance ≤ 0.04). */
export const NEAR_SQ = 0.04;

/** 'atk' kinds whose first id is the previous bounce target (sim ai.js chain), not the attacker. */
export const CHAIN_KINDS = new Set(['chain', 'chainHeal']);

/**
 * 'atk' kinds that are the shot of the enemy's running ability, not its plain attack — 破城者's SkyProjectile missiles
 * and “帝国的甲胄”'s Appear shots (sim bounty.js kitUareap, special.js vtskAppear: MultiRangedAttack): no plain-attack effects
 * (render/fxgame.js), and no turn at the shot — the cast turned the enemy as it started (`_faceToTarget` reads the input
 * target once, docs/rules/sim.md 「투사체 채널 스킬은 채널 동안 시전이다」 일반 공격도 휘두름 시작에 돈다; strikeTurn).
 */
export const ABILITY_SHOT_ATKS = new Set(['uareapMissile', 'vtskShot']);

/**
 * `MapUtil.ParseDirection(v, addon)`: the direction whose unit vector has the largest dot product with v normalised,
 * LEFT / RIGHT getting `addon` on top (the first of equal ones wins). null for a zero vector.
 * @param {number} dx @param {number} dy @param {number} [addon]
 * @returns {string | null}
 */
export function parseDir(dx, dy, addon = 0) {
  const len = Math.sqrt(dx * dx + dy * dy);   // (not Math.hypot: the sim runs it, engine-independent — server/sim/detmath.js)
  if (!(len > 1e-9)) return null;
  const x = dx / len, y = dy / len;
  let best = -Infinity, at = 0;
  for (let i = 0; i < 4; i++) {
    const s = VEC[i][0] * x + VEC[i][1] * y + (i & 1 ? addon : 0);
    if (s > best) { best = s; at = i; }
  }
  return DIRS[at];
}

/**
 * Whether an ability with a facing-down clip plays it (`AbstractAnimatedAbility.CheckDownAttack`; a mode its skill's buff switches to
 * alike): `by` 'face' while the unit faces down (`f.dir4`), 'deploy' when it was deployed facing down (`dir`), 'deploy+face' either;
 * 'third' for the clip of a three-faced model's Down model, while its facing `f` shows that one (FaceState `third`).
 * @param {string | null | undefined} by @param {string | null | undefined} dir @param {{ dir4: string, third?: boolean }} f
 */
export const facesDown = (by, dir, f) => (by === 'third' ? !!f.third : !!by && ((by !== 'face' && dir === 'DOWN') || (by !== 'deploy' && f.dir4 === 'DOWN')));

/**
 * The facing of a unit standing in its deploy direction `dir` (Character.OnBorn → FaceTo(direction)): `lr` ±1 (the
 * mirror; UP / DOWN keep the default right), `ud` 'UP' | 'DOWN' (Back model for UP), `dir4` its 4-way face direction
 * (`Entity.faceDirection` = ParseDirection(faceTo, 0): effects that turn with their owner read it), `to` the face
 * vector itself (`Entity.m_faceTo`, normalised: a FollowDirection effect reads its x, 2026-10-22), `home` the deploy
 * direction it was made for (faceNow). `third`: a three-faced model (the client's ThreeFaceAnimator `_down`: 铁钳号·原型机)
 * shows its Down face — deployed, its callback gets the 4-way direction itself (FaceSwitcher.StartSwitch, immediately: Back
 * for UP, Down for DOWN, Front for the sides); a later turn hands it the up / down half only (_DoSwitchFaceInternal:
 * `m_currentUOrD`), so it shows Down for whatever is not UP.
 * @typedef {{ lr: number, ud: string, dir4: string, to: { x: number, y: number }, third?: boolean, home?: string }} FaceState
 * @param {string | null | undefined} dir
 * @returns {FaceState}
 */
export function faceOf(dir) {
  const d = isDir(dir) ? dir : 'RIGHT';
  const [x, y] = dirVector(d);
  return { lr: dir === 'LEFT' ? -1 : 1, ud: dir === 'UP' ? 'UP' : 'DOWN', dir4: d, to: { x, y }, third: dir === 'DOWN', home: d };
}

/**
 * Facing `f` of a unit now deployed toward `dir`: `f` itself, or a fresh deploy facing when the unit's direction changed
 * since `f` was made (render/units.js setDir stands it in the new direction outright; a kit re-aiming a unit in battle).
 * @param {FaceState} f @param {string | null | undefined} dir
 * @returns {FaceState}
 */
export function faceNow(f, dir) {
  return f.home == null || f.home === (isDir(dir) ? dir : 'RIGHT') ? f : faceOf(dir);
}

/**
 * Turn facing state `f` toward the vector (dx, dy) (`idle`: FaceToDirection(idle) — the way back to the deploy
 * direction). Mutates `f`; returns 0 nothing changed, 1 the mirror / face direction changed, 2 the up / down half too
 * (the model swaps Front ⇄ Back).
 * @param {FaceState} f @param {number} dx @param {number} dy @param {boolean} [idle]
 */
export function turnFace(f, dx, dy, idle = false) {
  const plain = parseDir(dx, dy, 0);
  if (!plain) return 0;
  const four = parseDir(dx, dy, LR_ADDON);
  let lr = f.lr;
  if (plain === 'LEFT') lr = -1;
  else if (plain === 'RIGHT') lr = 1;
  else if (dx < -LR_TOLERANCE) lr = -1;
  else if (dx > LR_TOLERANCE) lr = 1;
  let ud = f.ud;
  if (four === 'UP') ud = 'UP';
  else if (ud === 'UP' && (idle || four === 'DOWN')) ud = 'DOWN';
  const changed = ud !== f.ud ? 2 : lr !== f.lr || plain !== f.dir4 ? 1 : 0;
  const len = Math.sqrt(dx * dx + dy * dy);   // (not Math.hypot: the sim runs it, engine-independent — server/sim/detmath.js)
  if (ud !== f.ud || lr !== f.lr) f.third = ud === 'DOWN';   // (StartSwitch calls back only when one of the two changed)
  f.lr = lr; f.ud = ud; f.dir4 = plain; f.to = { x: dx / len, y: dy / len };
  return changed;
}

/** The vector of a direction name (UP = +y). @param {string | null | undefined} dir */
export function dirVector(dir) {
  return isDir(dir) ? DIR_STEP[dir] : DIR_STEP.UP;
}

/**
 * A unit as allyTurn / strikeTurn read it — a sim Unit or a render UnitView: its place, deploy direction, facing and the
 * two notes of its last turn (`_swingTurn`: a swing / cast turn came since its last strike; `_atkTurnAt`: when a strike
 * last turned it).
 * @typedef {{ x: number, y: number, dir?: unknown, face?: FaceState | null, _swingTurn?: boolean, _atkTurnAt?: number }} TurnUnit
 */

/**
 * The turn an operator's / summon's event `e` makes (docs/rules/render.md 「공격 방향」): the sim's swing ['swing', unit,
 * windup, kind, base, face, …] with `face` its main target's id, 'D' its deploy direction (`_faceToDefault`) or 'F' its front
 * (`Entity.FaceToFront`: FOUR_WAYS[faceLOrR] × 0.5 + DOWN — the side it faces now, the Front model; no 6th field: the attack
 * turns it nowhere); ['face', unit, turn] a skill ability cast (sim ai.js castFace), `turn` as a swing's; ['face', unit] no
 * target left → its deploy direction (idle). An 'atk' with no swing or cast turn before it (a kit's own attack) turns it to
 * that target at the strike (strikeTurn) [추정: the client turns as that ability is cast, its flags unread]. Returns
 * ['D', idle] (toward its deploy direction), ['V', dx, dy] (toward that vector), ['T', target] (toward that unit: nothing
 * within 0.2 tiles) or null; notes the swing / strike turn on `v`. `v.face` must be set (an operator's, a summon's model).
 * @template {TurnUnit} U
 * @param {ReadonlyArray<unknown>} e @param {U} v @param {number} now @param {(id: unknown) => U | null | undefined} get
 * @returns {['D', boolean] | ['V', number, number] | ['T', U] | null}
 */
export function allyTurn(e, v, now, get) {
  const k = e[0];
  if (k === 'face' && e.length < 3) return ['D', true];
  if (k === 'swing' || k === 'face') {
    v._swingTurn = true;
    const f = k === 'face' ? e[2] : e[5];
    if (f === 'D') return ['D', false];
    if (f === 'F') return ['V', (v.face?.lr ?? 1) * 0.5, -1];
    const t = f != null ? get(f) : null;
    return t ? ['T', t] : null;
  }
  if (k !== 'atk') return null;
  const t = strikeTurn(v, e, now, get);
  return t ? ['T', t] : null;
}

/**
 * Whether an 'atk' event names anything of its strike beside its target and kind: its signal, spell, sounds, a summon's shot
 * mode, a mount point (docs/SIM.md events; its last field, the attack's number, is every attack's).
 * @param {ReadonlyArray<unknown>} e
 */
const namedStrike = (e) => e[4] != null || e[7] != null || e[8] != null || e[9] != null || e[10] != null;

/**
 * The target an 'atk' event turns its attacker `v` to at the strike (allyTurn, render/face-turn.js faceEvent), or null:
 * none for a bounce (its "source" is its previous target), a talent's own attack or the shot of an enemy's skill cast
 * (ABILITY_SHOT_ATKS: its cast turned it as it started), the strike of a swing / cast that turned it already, or the other
 * targets of the same attack.
 * @template {TurnUnit} U
 * @param {U} v @param {ReadonlyArray<unknown>} e @param {number} now @param {(id: unknown) => U | null | undefined} get
 * @returns {U | null}
 */
export function strikeTurn(v, e, now, get) {
  if (CHAIN_KINDS.has(/** @type {string} */ (e[3])) || ABILITY_SHOT_ATKS.has(/** @type {string} */ (e[3])) || namedStrike(e)) return null;
  if (v._swingTurn) { v._swingTurn = false; v._atkTurnAt = now; return null; }
  if (v._atkTurnAt === now) return null;
  v._atkTurnAt = now;
  const t = get(e[2]);
  return t && t !== v ? t : null;
}

// An enemy's model has no Back / Front half: its body faces one of the four ways (`Entity.direction`, which picks the
// clip set of a channel and the down / up clip of an ability — `AbstractAnimatedAbility.GetAnimKey`) and its Spine
// model mirrors left / right. Both turn as its ability's cast starts (`_faceToTarget` → `Entity.FaceToTarget`, nothing
// within 0.2 tiles; `_faceToFront`) and as its walk goes. The sim (server/sim/ai.js enemyTurnToward, walk.js walkFace: the
// clip a fixed-direction shot leaves, the side a talent's death blast stands) and the view (render/units.js
// enemyTurnToward, its walk) hold them by the rules here (docs/rules/sim.md 「투사체의 출발·도착 점」 적이 쏘는 탄).

/** UnitAnimator.CalculateDirection: an enemy model's mirror follows a face vector's x beyond this (map tiles). */
export const SPINE_LR_TOLERANCE = 0.05;
/**
 * An enemy's walk turns its body the FOUR_WAYS way of its velocity when its speed² is over WALK_WAY_SQ (tiles²/s²), and its
 * model's left / right by the sign of the velocity's x when that is over WALK_LR_MIN (tiles/s) — unless its walk does not
 * turn it (`Enemy.disableSwitchFaceByMove`: `faceLr`). [추정·엔진: the client faces the cursor's next direction while the
 * next checkpoint is over 0.25 tiles away (`Enemy._MoveByCursor` → `FaceTo` → `OnFaceChanged`); the view knows only the
 * walk's velocity, and the sim reads the same so the two agree.]
 */
export const WALK_WAY_SQ = 1e-4;
export const WALK_LR_MIN = 0.08;

/**
 * The way an enemy faces a spot (dx, dy from it, map tiles): the FOUR_WAYS axis nearest to it, UP / DOWN or 'side' (a tie
 * takes UP, then the sides, then DOWN) — `Enemy.SetBodyDirectionWithPolicy`, DEFAULT_FOUR_WAYS.
 * @param {number} dx @param {number} dy
 */
export function faceWay(dx, dy) {
  const ways = [dy, dx, -dy, -dx];
  return ['UP', 'side', 'DOWN', 'side'][ways.indexOf(Math.max(...ways))];
}

/**
 * The mirror (±1) of an enemy's model after its face turns to the vector (dx, dy) — `Entity.FaceTo(target − own position)`
 * → `Enemy.OnFaceChanged` → its Spine animator's `OnFaceChanged` (SingleSpineAnimator / MultiSpineAnimator) →
 * `UnitAnimator.CalculateDirection`: `ParseDirection(v, 0)` when that is LEFT / RIGHT, else the sign of v.x beyond
 * SPINE_LR_TOLERANCE, else (UP / DOWN) no change — `lr`. Unlike an operator's CharacterAnimator (turnFace) it has no
 * Back / Front half.
 * @param {number} dx @param {number} dy @param {number} lr
 */
export function enemyLr(dx, dy, lr) {
  const plain = parseDir(dx, dy, 0);
  if (plain === 'LEFT') return -1;
  if (plain === 'RIGHT') return 1;
  if (!plain) return lr;
  return dx < -SPINE_LR_TOLERANCE ? -1 : dx > SPINE_LR_TOLERANCE ? 1 : lr;
}
