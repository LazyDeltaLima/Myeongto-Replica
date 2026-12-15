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

import { parseDir, faceOf, turnFace, dirVector, allyTurn, strikeTurn, LR_TOLERANCE, LR_ADDON, NEAR_SQ } from '../../../shared/faceTurn.js';

// the turn itself is shared with the sim, which turns by the same events (shared/faceTurn.js: the side a shot leaves)
export { parseDir, faceOf, turnFace, dirVector, LR_TOLERANCE, LR_ADDON, NEAR_SQ };
/** @typedef {import('../../../shared/faceTurn.js').FaceState} FaceState */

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
    const t = k === 'swing' ? (e[7] == null && e[5] != null ? views.get(e[5]) : null) : k === 'atk' ? strikeTurn(v, e, now, (id) => views.get(id)) : null;
    if (t) v.enemyTurnToward(t.x, t.y);
    else if (k === 'swing' && e[7] === 'F') v.enemyFaceFront?.();
    return;
  }
  if (!v.face) return;
  // (the sim turns its own unit by the same call: server/sim/ai.js turnByEvent)
  const o = allyTurn(e, v, now, (id) => views.get(id));
  if (!o) return;
  if (o[0] === 'D') v.faceDeploy?.(o[1]);
  // Entity.FaceToFront: FOUR_WAYS[faceLOrR] × 0.5 + DOWN — the side it faces now (CharacterAnimator.faceLOrR: its
  // FaceSwitcher's m_currentLOrR), not its deploy direction: the mirror stays, the Front model shows
  else if (o[0] === 'V') v.turnTo?.(o[1], o[2]);
  else v.turnToward?.(o[1].x, o[1].y);
}
