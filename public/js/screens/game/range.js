// screens/game/range.js — the attack range the open detail card's unit draws on the field (GitHub PR #281 by
// @IceCodeNew; the field-detail range idea after @BBleae's fork): see game.js cardRange. Also the skill button of the
// selected field piece's menu (ui/underframeArt.js), whose toggle swaps that range for the skill's.
import { attackRangeGrid } from '../../../../shared/loadoutRecord.js';
import { chessLoadout, standInLoadout } from '../../ui/gameLogic.js';
import { tokenVariantFor } from '../../ui/gameLogic/loadout.js';
import { normDir, healRange } from '../../ui/gameLogic/facing.js';
import { loadoutSkillIconUrl } from '../../assetUrls.js';

/**
 * The loadout (chessLoadout result) a chess detail card's unit fights with: its stand-in's, or the chess's.
 * @param {any} detail @param {any} loadout @param {(id: string) => any} getChess @param {any} backups
 */
function cardLoadout(detail, loadout, getChess, backups) {
  return detail.standIn ? standInLoadout(detail.standIn, getChess, backups) : chessLoadout(detail.chess, detail.diy ? null : loadout, getChess);
}

/**
 * Resolve the inspected field unit without granting placement or sale actions.
 * @param {{ target: any, detail: any, pieces?: Map<number, any> | null, showPrep?: boolean, field?: any, snapshot?: any,
 *   live?: any, loadout?: any, getChess: (id: string) => any, backups: any }} o
 */
export function inspectRange({ target, detail, pieces, showPrep = false, field, snapshot, live, loadout, getChess, backups }) {
  if (!detail || (detail.type !== 'chess' && detail.type !== 'token')) return null;
  let row, col, dir;
  if (target?.kind === 'piece' && showPrep) {
    const e = pieces?.get(target.uid);
    if (!e || e.area !== 'board') return null;
    row = e.row; col = e.col; dir = normDir(e.piece.dir);
  } else if (target?.kind === 'unit' && !showPrep) {
    const unit = target.unit;
    if (!unit || unit.side !== 'ally' || (unit.kind !== 'op' && unit.kind !== 'token')) return null;
    if (unit.area != null && unit.area !== 'board') return null;
    // Snapshots exclude undeployed, hidden and removed units. Dead units remain briefly for their death animation.
    if (!field?.prep && (!snapshot || snapshot[3] <= 0)) return null;
    row = Math.round(snapshot ? snapshot[2] : unit.y);
    col = Math.round(snapshot ? snapshot[1] : unit.x);
    dir = normDir(live?.dir, null) || normDir(unit.dir, null) || (unit.facing === -1 ? 'LEFT' : 'RIGHT');
  } else return null;
  if (!Number.isFinite(row) || !Number.isFinite(col)) return null;
  const record = detail.type === 'token' ? { ...detail.token, ...tokenVariantFor(detail.token, detail.ownerId) }
    : cardLoadout(detail, loadout, getChess, backups)?.record || detail.standIn || detail.chess;
  const grid = Array.isArray(live?.range) ? live.range : attackRangeGrid(record);
  return grid?.length ? { grid, row, col, dir, heal: healRange(record) } : null;
}

/**
 * The skill button of a field operator's menu (AutoChessUnderFrameSkillButton; docs/rules/ui.md 「선택 메뉴」): shown
 * for an operator with a skill that is not PASSIVE — its icon, its SP cost ("0/N": the prep shows no SP), and `grid`,
 * the skill's own range, else null. The client draws the range toggle when Character.GetRangeOfSkill is a range object
 * other than the unit's own (rangeToShow): any skill with a range of its own — even one with the attack range's tiles —
 * unless its prefab hides it or shows the base range (`showRange: false`). Null for a summon or an item.
 * @param {{ detail: any, loadout?: any, getChess: (id: string) => any, backups: any, m: any }} o
 */
export function skillButton({ detail, loadout, getChess, backups, m }) {
  if (detail?.type !== 'chess' || !detail.chess) return null;
  const body = detail.standIn || detail.chess;
  const lo = cardLoadout(detail, loadout, getChess, backups);
  const sk = lo?.skill || body.skill || null;
  if (!sk || sk.skillType === 'PASSIVE') return null;
  const own = Array.isArray(sk.rangeGrid) && sk.rangeGrid.length && sk.showRange !== false ? sk.rangeGrid : null;
  return { icon: loadoutSkillIconUrl(m, lo, body), spCost: sk.spCost ?? 0, grid: own };
}
