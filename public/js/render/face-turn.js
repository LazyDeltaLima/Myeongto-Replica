// render/face-turn.js — which way an operator's model faces while it fights (docs/rules/render.md 「공격 방향」).
//
// The client turns a unit as an attack starts (`AbstractAnimatedAbility.OnCastStart` → `DealWithFaceDirection`:
// `Entity.FaceToTarget` → `FaceTo(target − own position)`, nothing within 0.2 tiles) and back to its deploy direction
// when it has no target left and blocks nobody (`Character.States.IdleState.OnEnter` → `TryFaceToIdleDirection` →
// `FaceToDirection(idle)`). The model follows in `CharacterAnimator.OnFaceChanged` → `FaceSwitcher.StartSwitch(lOrR,
// fourDir)`: two independent halves —
//   lOrR (mirror): `MapUtil.ParseDirection(dir, 0)` when that is LEFT / RIGHT, else the sign of dir.x beyond
//     `TOLERANCE_L_OR_R_DIRECTION` 0.2, else unchanged;
//   up / down (Back or Front model): fourDir = `ParseDirection(dir, ADDON_TO_L_OR_R_DIRECTION 0.25)` — the side
//     directions get +0.25 —, applied by `FaceSwitcher._TryUpdateDirection`: UP from DOWN always; DOWN from UP when
//     fourDir is DOWN (an attack) or anything but UP (idle); a LEFT / RIGHT fourDir keeps it.
// So an operator facing RIGHT mirrors to shoot an enemy behind it, takes its Back model for one clearly above it and
// keeps whichever model it has for one beside it. A change plays as a turn (`FaceSwitcher._DoSwitchFaceInternal`, battle
// time): the model turns about its upright axis to 90° in half of `_switchTime` (0.15 s on all 143 operator models), the
// mirror / model changes edge-on (`onSwitchFace`), and it turns from −90° back in the other half — seen from the front its
// width goes as cos(angle) (turnWidth). This mode is deterministic (`AutoChessUtil._StartBattle`: GameModeMeta
// `isDeterministic`), so the turn is always played, at any battle speed, by the battle-tween version: `Quaternion.Lerp`
// on a linear 0→1 tween (the jump to the end at speed ≥ 2 with `BattleOptions.IS_LIMIT_FPS` is only for other modes). A forced turn (a (re)deployment) and the first one are at once
// (`StartSwitch(immediately)`); a turn begun during another completes that one first (`_KillLastTween` → Kill(true)). Map axes as the sim's: x = column, y = row, UP = +y (row 0 is the
// bottom). Pure logic (no PIXI); render/units.js UnitView holds the state.

import { ABILITY_SHOT_ATKS, CHAIN_KINDS } from './app/tune.js';

/** The four directions in the client's `SharedConsts.Direction` order (UP 0, RIGHT 1, DOWN 2, LEFT 3) and vectors. */
const DIRS = ['UP', 'RIGHT', 'DOWN', 'LEFT'];
const VEC = [[0, 1], [1, 0], [0, -1], [-1, 0]];
/** CharacterAnimator constants. */
export const LR_TOLERANCE = 0.2;
export const LR_ADDON = 0.25;
/** Entity.FaceToTarget: no turn for a target this close (squared distance ≤ 0.04). */
export const NEAR_SQ = 0.04;
/** FaceSwitcher `_switchTime` (the class default and every operator model's value, EN client chararts). */
export const SWITCH_TIME = 0.15;

/**
 * The model's width share `t` battle s into a turn of `dur`: cos of its angle about the upright axis, at k = t / (dur/2) of
 * the way to edge-on in the first half and back from it in the second (the change happens at dur/2); 1 once it is over.
 * The angle comes from `Quaternion.Lerp(identity, 90° about the axis, k)`, the normalised lerp, whose quaternion is
 * (w, y) = (1 − k + k·√½, k·√½): cos(angle) = (w² − y²) / (w² + y²).
 * @param {number} t @param {number} [dur]
 */
export function turnWidth(t, dur = SWITCH_TIME) {
  if (!(t < dur) || !(dur > 0)) return 1;
  const h = dur / 2;
  const k = Math.max(0, Math.min(1, t < h ? t / h : 1 - (t - h) / h));
  const y = k * Math.SQRT1_2, w = 1 - k + y;
  return (w * w - y * y) / (w * w + y * y);
}

/**
 * `MapUtil.ParseDirection(v, addon)`: the direction whose unit vector has the largest dot product with v normalised,
 * LEFT / RIGHT getting `addon` on top (the first of equal ones wins). null for a zero vector.
 * @param {number} dx @param {number} dy @param {number} [addon]
 * @returns {string | null}
 */
export function parseDir(dx, dy, addon = 0) {
  const len = Math.hypot(dx, dy);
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
 * The facing of a unit standing in its deploy direction `dir` (Character.OnBorn → FaceTo(direction)): `lr` ±1 (the
 * mirror; UP / DOWN keep the default right), `ud` 'UP' | 'DOWN' (Back model for UP), `dir4` its 4-way face direction
 * (`Entity.faceDirection` = ParseDirection(faceTo, 0): effects that turn with their owner read it), `to` the face
 * vector itself (`Entity.m_faceTo`, normalised: a FollowDirection effect reads its x, 2026-10-22). `third`: a three-faced
 * model (the client's ThreeFaceAnimator `_down`: 铁钳号·原型机) shows its Down face — deployed, its callback gets the 4-way
 * direction itself (FaceSwitcher.StartSwitch, immediately: Back for UP, Down for DOWN, Front for the sides); a later turn
 * hands it the up / down half only (_DoSwitchFaceInternal: `m_currentUOrD`), so it shows Down for whatever is not UP.
 * @typedef {{ lr: number, ud: string, dir4: string, to: { x: number, y: number }, third?: boolean }} FaceState
 * @param {string} dir
 * @returns {FaceState}
 */
export function faceOf(dir) {
  const d = DIRS.includes(dir) ? dir : 'RIGHT';
  const [x, y] = dirVector(d);
  return { lr: dir === 'LEFT' ? -1 : 1, ud: dir === 'UP' ? 'UP' : 'DOWN', dir4: d, to: { x, y }, third: dir === 'DOWN' };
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
  const len = Math.hypot(dx, dy);
  if (ud !== f.ud || lr !== f.lr) f.third = ud === 'DOWN';   // (StartSwitch calls back only when one of the two changed)
  f.lr = lr; f.ud = ud; f.dir4 = plain; f.to = { x: dx / len, y: dy / len };
  return changed;
}

/** UnitAnimator.CalculateDirection: an enemy model's mirror follows a face vector's x beyond this (map tiles). */
export const SPINE_LR_TOLERANCE = 0.05;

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

/**
 * The fields of a view faceEvent reads and the turns it calls (render/units.js UnitView; a hand item or a device has none).
 * @typedef {{ x: number, y: number, face?: FaceState | null, dir?: unknown, isEnemy?: boolean, enemyModel?: unknown,
 *   _swingTurn?: boolean, _atkTurnAt?: number, faceDeploy?: (idle?: boolean) => void,
 *   turnTo?: (dx: number, dy: number, idle?: boolean) => void, turnToward?: (x: number, y: number) => void,
 *   enemyTurnToward?: (x: number, y: number) => void, enemyFaceFront?: () => void, enemyFaceTo?: (lr: number) => void }} TurnView
 */

/**
 * An operator turns as its attack starts (docs/rules/render.md 「공격 방향」) — render/app.js calls this before the event's
 * effects, which take its facing: the sim's swing ['swing', unit, windup, kind, base, face, combat, first] with `face` its main
 * target's id, 'D' its deploy direction or 'F' its front (no 6th field: the attack turns it nowhere); ['face', unit,
 * turn] a skill ability cast (sim ai.js castFace: a 'replace' cast's attack, a CastSkill), `turn` as a swing's face;
 * ['face', unit] no target left → its deploy direction. An 'atk' with no swing or cast turn before it (a kit's own
 * attack) turns it to that target at the strike [추정: the client turns as that ability is cast, its flags unread].
 * An enemy turns its model's left / right the same way (UnitView.enemyTurnToward; docs/rules/sim.md 「투사체 채널 스킬은 채널
 * 동안 시전이다」 좌우도 돈다): its swing ['swing', unit, windup, kind, 0, aim, combat, turn] to `aim`, its main target, unless
 * `turn` is set — its ability turns it nowhere ('N'), to its direction ('D': `FaceToDirection` faces `m_direction`, the
 * four-way body direction its last turn set — `Enemy.OnFaceChanged` → `SetBodyDirectionWithPolicy` —, whose left / right
 * is the model's already) or to its front ('F': `FaceToFront` faces its own left / right × 0.5 + DOWN, so the model keeps
 * its side and its body turns DOWN — enemyFaceFront); a kit's swing
 * that names no target (4 fields) turns it at its strike, as a kit's attack with no swing. ['face', unit, ±1]: an enemy its
 * walk does not turn (圆仔: UnitInfo.faceLr) faces left / right now (enemyFaceTo). A unit that
 * walks on an enemy model but is ours (UnitView.onAttack) and a view without a facing are left alone.
 * @param {ReadonlyArray<unknown>} e @param {number} now @param {ReadonlyMap<unknown, TurnView>} views
 */
export function faceEvent(e, now, views) {
  const k = e[0];
  if (k !== 'swing' && k !== 'face' && k !== 'atk') return;
  const v = views.get(e[1]);
  if (!v) return;
  if (!v.face && v.isEnemy && v.enemyModel && v.enemyTurnToward) {
    if (k === 'face') { if (e[2] === -1 || e[2] === 1) v.enemyFaceTo?.(e[2]); return; }
    // a kit's swing with no target named (no 6th field) leaves the turn to its strike
    if (k === 'swing') v._swingTurn = e.length > 5 || e[7] != null;
    const t = k === 'swing' ? (e[7] == null && e[5] != null ? views.get(e[5]) : null) : k === 'atk' ? strikeTurn(v, e, now, views) : null;
    if (t) v.enemyTurnToward(t.x, t.y);
    else if (k === 'swing' && e[7] === 'F') v.enemyFaceFront?.();
    return;
  }
  if (!v.face) return;
  if (k === 'face' && e.length < 3) { v.faceDeploy?.(true); return; }
  if (k === 'swing' || k === 'face') {
    v._swingTurn = true;
    const f = k === 'face' ? e[2] : e[5];
    if (f === 'D') v.faceDeploy?.(false);
    // Entity.FaceToFront: FOUR_WAYS[faceLOrR] × 0.5 + DOWN — the side it faces now (CharacterAnimator.faceLOrR: its
    // FaceSwitcher's m_currentLOrR), not its deploy direction: the mirror stays, the Front model shows
    else if (f === 'F') v.turnTo?.(v.face.lr * 0.5, -1);
    else if (f != null) { const t = views.get(f); if (t) v.turnToward?.(t.x, t.y); }
    return;
  }
  const t = strikeTurn(v, e, now, views);
  if (t) v.turnToward?.(t.x, t.y);
}

/**
 * The target an 'atk' event turns its attacker `v` to at the strike (faceEvent), or null: none for a bounce (its "source"
 * is its previous target), a talent's own attack or the shot of an enemy's skill cast (ABILITY_SHOT_ATKS: its cast turned
 * it as it started), the strike of a swing / cast that turned it already, or the other targets of the same attack.
 * @param {TurnView} v @param {ReadonlyArray<unknown>} e @param {number} now @param {ReadonlyMap<unknown, TurnView>} views
 */
function strikeTurn(v, e, now, views) {
  if (/** @type {ReadonlySet<unknown>} */ (CHAIN_KINDS).has(e[3]) || /** @type {ReadonlySet<unknown>} */ (ABILITY_SHOT_ATKS).has(e[3]) || e.length > 4) return null;
  if (v._swingTurn) { v._swingTurn = false; v._atkTurnAt = now; return null; }
  if (v._atkTurnAt === now) return null;
  v._atkTurnAt = now;
  const t = views.get(e[2]);
  return t && t !== v ? t : null;
}

/** The vector of a direction name (UP = +y). @param {string} dir */
export function dirVector(dir) {
  return VEC[Math.max(0, DIRS.indexOf(dir))];
}
