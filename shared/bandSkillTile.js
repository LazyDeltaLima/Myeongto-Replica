// shared/bandSkillTile.js — which tiles of a player's own field a 规程 MAP_TILE 指令 may target. The server's check
// (server/match/match/bandSkill.js _bandSkillTile, which the AI seats use too) and the drag highlight
// (public/js/ui/gameLogic/placement.js bandSkillTiles) both read bandSkillTileAt; each hands it its own list of what
// stands on the board (the own pieces, the 宝藏探机 chests).
// Pure ESM: shared by the server and the browser.

import { OBSTACLE_ROLES, deviceActive, fieldTile, inField, tileKey } from './deploy.js';

/** @import { DeployDevice, DeployField } from './deploy.js' */
/** What this rule reads of a legend entry of stages.json `tiles`. @typedef {{ tileKey?: string, groundPassable?: boolean, buildable?: string }} SkillTile */
/** What it reads of a stage record. @typedef {{ rows?: readonly string[], tiles?: Readonly<Record<string, SkillTile>>, devices?: ReadonlyArray<DeployDevice> }} SkillStage */

/**
 * The enemies' red and blue doors (tile_start / tile_end): ground passable, yet no 指令 target — an official recording
 * shows 妮芙's 「溃心领域」 refusing them (upstream PR #951).
 */
export const DOOR_TILE_KEYS = Object.freeze(new Set(['tile_start', 'tile_end']));

/**
 * Is a stage tile (legend entry) a target of a MAP_TILE 指令 of `filter`? PASSABLE: a tile ground enemies walk, not a
 * door; PASSABLE_AND_BUILDABLE: also one an operator could stand on (`buildable` not NONE).
 * @param {SkillTile | null | undefined} tile the stage legend entry
 * @param {string} filter
 * @returns {boolean}
 */
export function bandSkillTileOk(tile, filter) {
  if (!tile || tile.groundPassable !== true || DOOR_TILE_KEYS.has(tile.tileKey ?? '')) return false;
  if (filter === 'PASSABLE_AND_BUILDABLE' && (!tile.buildable || tile.buildable === 'NONE')) return false;
  return true;
}

/**
 * Is board tile (row, col) of the player's field a target of a MAP_TILE 指令 of `filter`? The stage tile under it
 * passes bandSkillTileOk and carries no standing obstacle (a crate, a mound: it closes the tile as it closes
 * deployment); PASSABLE_AND_BUILDABLE also wants nothing standing on it.
 * @param {SkillStage | null | undefined} stage
 * @param {number} row @param {number} col
 * @param {string} filter
 * @param {{ field: DeployField, deviceOverrides?: Readonly<Record<string, boolean>> | null, taken: (key: string) => boolean }} o
 *   `taken`: whether a piece or a chest stands on board tile 'r,c'
 * @returns {boolean}
 */
export function bandSkillTileAt(stage, row, col, filter, { field, deviceOverrides = null, taken }) {
  if (!inField(row, col) || !stage || !Array.isArray(stage.rows)) return false;
  const [sr, sc] = fieldTile(field, row, col);
  const line = typeof stage.rows[sr] === 'string' ? stage.rows[sr] : null;
  const g = line ? line[sc] : null;
  const tile = g != null && stage.tiles && Object.hasOwn(stage.tiles, g) ? stage.tiles[g] : null;
  if (!bandSkillTileOk(tile, filter)) return false;
  for (const d of Array.isArray(stage.devices) ? stage.devices : []) {
    if (!d || !Array.isArray(d.pos) || d.pos[0] !== sr || d.pos[1] !== sc) continue;
    if (OBSTACLE_ROLES.has(d.role) && deviceActive(d, deviceOverrides)) return false;
  }
  return filter !== 'PASSABLE_AND_BUILDABLE' || !taken(tileKey(row, col));
}
