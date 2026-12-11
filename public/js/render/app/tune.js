// public/js/render/app/tune.js — camera, drag and highlight tunables of the field view.

const CAMERA_MS = 750;

/** Camera pan to / from the enemy preview pen (configBlackBoard move_time 0.25, OutQuart: render/projection.js flyRig). */
export const PEN_CAMERA_MS = 250;

/**
 * Tries to bring up the 3D board (a failed GPU check or art load at mount, a lost context): delays of the attempts (ms;
 * used up, they start over when the page is shown again — app/retry3d.js) and how soon a new loss counts as failure.
 */
const BOARD3D_RETRY_MS = [1200, 4000, 12000];

const BOARD3D_STABLE_MS = 10000;

/** Highlight groups that show a unit's range: never drawn on bench / temp pads (they are not part of any battle). */
const RANGE_GROUPS = new Set(['facing', 'range', 'rangeStand', 'select', 'sel', 'selRange']);

/**
 * The round leader's hit tiles, lit beside an operator's range preview in the Final Assault / Hidden Core prep (see the
 * header; community report #12 "boss受击范围可以像官方原版那样用红色"). [ASSUMED] the red and its strength: the players' request,
 * no source shows the official colour; the range preview stays orange.
 */
export const LEADER_HIT_STYLE = Object.freeze({ group: 'leaderHit', color: 0xff3b30, fill: 0.3, line: 0.95 });

/** atk projectile kinds whose first id is the previous bounce target (sim ai.js), not the attacker. */
const CHAIN_KINDS = new Set(['chain', 'chainHeal']);

/**
 * 'atk' kinds that are the shot of the enemy's running ability, not its plain attack — 破城者's SkyProjectile missiles
 * and “帝国的甲胄”'s Appear shots (sim bounty.js kitUareap, special.js vtskAppear: MultiRangedAttack): no plain-attack effects (fxgame.js), and no turn at the shot — the cast
 * turned the enemy as it started (`_faceToTarget` reads the input target once, docs/rules/sim.md 「투사체 채널 스킬은 채널 동안
 * 시전이다」 일반 공격도 휘두름 시작에 돈다; face-turn.js strikeTurn).
 */
export const ABILITY_SHOT_ATKS = new Set(['uareapMissile', 'vtskShot']);

const DROP_PENDING_MS = 1300;

/**
 * A dragged unit over no legal target is held with its drawn feet this many tiles below the pointer — the pointer on its
 * body, the model under the finger / mouse (maintainer playtest #4 item 1: as in v2.1; mouse and touch alike); over a legal
 * target it stands on that tile (render/drag.js dragStandTile). An item plate is centred on the pointer.
 */
export const DRAG_HOLD_TILES = 0.45;

export { CAMERA_MS, BOARD3D_RETRY_MS, BOARD3D_STABLE_MS, RANGE_GROUPS, CHAIN_KINDS, DROP_PENDING_MS };
