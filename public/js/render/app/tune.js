// public/js/render/app/tune.js — camera, drag and highlight tunables of the field view.

// 'atk' kinds the facing reads too, kept with it (shared/faceTurn.js): a bounce's ('chain', 'chainHeal': its first id is the
// previous bounce target) and an enemy's running-ability shots (no plain-attack effects, no turn at the shot)
import { CHAIN_KINDS, ABILITY_SHOT_ATKS } from '../../../../shared/faceTurn.js';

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
 * A giant boss' own tiles, striped with every range shown (docs/rules/render.md 「거대 보스가 차지하는 칸」): the client's
 * GridRangeDrawer `_locateRangeColor` (1, 0, 0), and `_overlapRangeColor` (1, 0.282, 0) where a unit's range covers them.
 * The 3D board draws them in its stripe layers (board3d/tileOverlay.js); fill / line are the 2D board's.
 */
export const LEADER_HIT_STYLE = Object.freeze({ group: 'leaderHit', color: 0xff0000, fill: 0.3, line: 0.95 });
export const LEADER_OVERLAP_STYLE = Object.freeze({ group: 'leaderHitOver', color: 0xff4800, fill: 0.3, line: 0.95 });

export { ABILITY_SHOT_ATKS };

const DROP_PENDING_MS = 1300;

/**
 * A dragged unit over no legal target is held with its drawn feet this many tiles below the pointer — the pointer on its
 * body, the model under the finger / mouse (maintainer playtest #4 item 1: as in v2.1; mouse and touch alike); over a legal
 * target it stands on that tile (render/drag.js dragStandTile). An item plate is centred on the pointer.
 */
export const DRAG_HOLD_TILES = 0.45;

export { CAMERA_MS, BOARD3D_RETRY_MS, BOARD3D_STABLE_MS, RANGE_GROUPS, CHAIN_KINDS, DROP_PENDING_MS };
