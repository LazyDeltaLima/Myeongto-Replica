// ui/gameLogic/placement.js — the own board's placement context and what a drop on it does. Re-exported from ../gameLogic.js.

import { GEO } from '../../../../shared/constants.js';
import { attackRangeGrid } from '../../../../shared/loadoutRecord.js';
import {
  buildDeployMap, canPlace as classMayStand, inField, positionClass, summonExcludedKeys, summonRangeKeys, tileKey,
} from '../../../../shared/deploy.js';
import { pieceDir } from './facing.js';
/** @import { Bag } from './shared.js' */
import { deployedRecord, fieldsStandIn, standInOf } from './standIn.js';
import { ownDiyRecord } from './diy.js';
import { t } from '../../../../shared/i18n.js';
import { bandSkillTileAt } from '../../../../shared/bandSkillTile.js';
import { isObj } from '../../../../shared/values.js';


// ---- placement (canPlace mirror) ------------------------------------------------------------------------

/**
 * @typedef {ReturnType<typeof placementContext>} PlaceCtx
 * @typedef {Bag & { uid: number, kind: string, id: string }} OwnPiece a piece of m.private
 * @typedef {{ piece: OwnPiece, area: 'board'|'hand'|'temp', row?: number, col?: number, idx?: number }} PieceEntry
 */

// ---- per-player stage overrides (terrain 机变 cards) ------------------------------------------------------

/**
 * The own board's device / tile overrides the server applies to placement (shared/deploy.js buildDeployMap
 * `deviceOverrides` / `tileOverrides`, set by 模拟战场演变 cards). m.private may carry them directly
 * (`deviceOverrides` / `tileOverrides`); otherwise they are derived from the owned 机变 effect entries
 * (`choice:<effectId>#<n>` / `<effectId>#<n>`) whose data/effects.json record has `auto_chess_change_map`
 * buffs — the blackboard's `trap_…#nnn` aliases, applied in pick order like the server does.
 * @param {Bag | null | undefined} priv m.private
 * @param {(id:string)=>Bag|null|undefined} [getEffect] effects.json lookup
 * @returns {{ deviceOverrides: Record<string, boolean>, tileOverrides: Record<string, string> }}
 */
export function stageOverrides(priv, getEffect = () => null) {
  /** @type {Record<string, boolean>} */
  const deviceOverrides = {};
  /** @type {Record<string, string>} */
  const tileOverrides = {};
  if (isObj(priv?.deviceOverrides) || isObj(priv?.tileOverrides)) {
    for (const [k, v] of Object.entries(isObj(priv.deviceOverrides) ? priv.deviceOverrides : {})) deviceOverrides[k] = !!v;
    for (const [k, v] of Object.entries(isObj(priv.tileOverrides) ? priv.tileOverrides : {})) if (typeof v === 'string') tileOverrides[k] = v;
    return { deviceOverrides, tileOverrides };
  }
  for (const e of Array.isArray(priv?.effects) ? priv.effects : []) {
    // picked 机变 cards: 'choice:<effectId>#<n>' (sim/content/choices.js refIdFor) or '<effectId>#<n>' (choices.js
    // addRef); band / builtin entries (no '#<n>', other prefixes) are not picks
    const m = typeof e?.id === 'string' ? /^(?:choice:)?([^:#]+)#\d+$/.exec(e.id) : null;
    if (!m) continue;
    const eff = getEffect(m[1]);
    for (const b of Array.isArray(eff?.buffs) ? eff.buffs : []) {
      if (b?.key !== 'auto_chess_change_map' || !isObj(b.bb)) continue;
      for (const [alias, v] of Object.entries(b.bb)) if (alias.includes('#')) deviceOverrides[alias] = Number(v) !== 0;
    }
  }
  return { deviceOverrides, tileOverrides };
}

/**
 * The stage as this player's board looks: devices switched by `deviceOverrides` carry the new `active` flag (the
 * renderer draws / hides crates and platforms from it). Returns the stage itself when no device is switched. Which tiles
 * take a piece is the context's deploy map (placementContext).
 * @param {Bag | null | undefined} stage stages.json record
 * @param {{ deviceOverrides?: Record<string, boolean> }} [overrides]
 */
export function effectiveStage(stage, overrides = {}) {
  const dev = overrides?.deviceOverrides;
  if (!isObj(stage) || !isObj(dev) || !Object.keys(dev).length) return stage;
  const devices = (Array.isArray(stage.devices) ? stage.devices : []).map((d) => (
    isObj(d) && d.alias != null && Object.hasOwn(dev, d.alias) ? { ...d, active: !!dev[d.alias] } : d));
  return { ...stage, devices };
}

/**
 * Index every own piece by uid.
 * @param {Bag | null | undefined} priv m.private
 * @returns {Map<number, PieceEntry>}
 */
export function indexPieces(priv) {
  /** @type {Map<number, PieceEntry>} */
  const map = new Map();
  (Array.isArray(priv?.board) ? priv.board : []).forEach((/** @type {OwnPiece} */ p) => {
    if (isObj(p) && Number.isInteger(p.uid)) map.set(p.uid, { piece: p, area: 'board', row: p.row, col: p.col });
  });
  (Array.isArray(priv?.hand) ? priv.hand : []).forEach((/** @type {OwnPiece} */ p, /** @type {number} */ idx) => {
    if (isObj(p) && Number.isInteger(p.uid)) map.set(p.uid, { piece: p, area: 'hand', idx });
  });
  (Array.isArray(priv?.temp) ? priv.temp : []).forEach((/** @type {OwnPiece} */ p, /** @type {number} */ idx) => {
    if (isObj(p) && Number.isInteger(p.uid)) map.set(p.uid, { piece: p, area: 'temp', idx });
  });
  return map;
}

/**
 * The rule records `placementContext` reads: chess.json / backups.json exactly as downloaded (their Chinese texts), with
 * the player's own 自选 picks composed from them, whatever the display language. The 高台 check reads the trait text
 * 「可以放置于远程位」 (shared/highGround.js meleeOnHighGround), which a localized record no longer carries — in Korean (the
 * default here), English or Japanese 歌蕾蒂娅 / 崖心 / 见行者 could not be placed on a 高台 (upstream #676, PR #694).
 * Cards and details keep the localized records.
 * @param {{ lookupRaw: (name: string, id: string) => Bag | null | undefined, getRaw: (name: string) => Bag }} d the data store (data.js)
 * @param {Bag | null | undefined} priv m.private
 * @returns {{ getChess: (id: string) => Bag | null | undefined, backups: Bag }}
 */
export function placementRecords(d, priv) {
  const backups = d.getRaw('backups');
  const raw = { chess: d.getRaw('chess'), backups };
  return {
    getChess: (id) => { const c = d.lookupRaw('chess', id); return ownDiyRecord(c, priv, raw) || c; },
    backups,
  };
}

/**
 * Build the placement context for `canPlace`. The deploy tiles include the player's stage overrides (terrain 机变
 * cards, `stageOverrides`), like the server's per-player deploy map, on the field the pieces are deployed on
 * (`field` = `deployFieldOf(pub, myId)`: the own board, or the player's half of the boss field in a boss round).
 * `getChess` and `backups` must give the unlocalized rule records (placementRecords): the 高台 check reads the trait text.
 * @param {{ priv: Bag | null | undefined, stage: Bag | null | undefined, editable:boolean, field?:'normal'|'bossL'|'bossR', getChess?:(id:string)=>Bag | null | undefined,
 *   getToken?:(id:string)=>Bag | null | undefined, getItem?:(id:string)=>Bag | null | undefined, getEffect?:(id:string)=>Bag | null | undefined, backups?: Bag | null | undefined }} o
 */
export function placementContext({ priv, stage, editable, field = 'normal', getChess = () => null, getToken = () => null, getItem = () => null, getEffect = () => null, backups = null }) {
  const pieces = indexPieces(priv);
  /** @type {Map<string, PieceEntry>} */
  const boardAt = new Map();
  for (const e of pieces.values()) if (e.area === 'board') boardAt.set(tileKey(/** @type {number} */ (e.row), /** @type {number} */ (e.col)), e);
  /** @type {Map<number, PieceEntry>} */
  const handAt = new Map();
  for (const e of pieces.values()) if (e.area === 'hand') handAt.set(/** @type {number} */ (e.idx), e);
  /** @type {number} */
  const cap = Number.isInteger(priv?.deployCap) ? priv?.deployCap : 8;
  let deployed = 0;
  for (const e of pieces.values()) if (e.area === 'board' && e.piece.kind === 'chess') deployed += 1;
  /** @type {number} */
  const count = Number.isInteger(priv?.deployCount) ? priv?.deployCount : deployed;
  const ov = stageOverrides(priv, getEffect);
  const deploy = stage ? buildDeployMap(stage, { ...ov, field }) : new Map();
  // 规程's 装备区 (m.private bag > 0): the five visible temp slots hold equipment and 秘术, the hand no items
  const bag = Number(priv?.bag) > 0;
  return { priv, pieces, boardAt, handAt, deploy, cap, count, field, editable: !!editable, getChess, getToken, getItem, backups, bag, stage, overrides: ov };
}

/**
 * Board tiles ([r, c]) of the own field a 规程 MAP_TILE 指令 of `filter` may target (shared/bandSkillTile.js, the server's
 * own check), over the own pieces and the 宝藏探机 chests (m.private.bandSkill.chests). The drag lights them all
 * (maintainer decision 2026-11-13).
 * @param {ReturnType<typeof placementContext>} ctx
 * @param {'PASSABLE'|'PASSABLE_AND_BUILDABLE'|string} filter
 * @param {{ row:number, col:number }[]} [chests]
 * @returns {[number, number][]}
 */
export function bandSkillTiles(ctx, filter, chests = []) {
  /** @type {[number, number][]} */
  const out = [];
  if (!ctx?.stage) return out;
  const chestAt = new Set();
  for (const x of Array.isArray(chests) ? chests : []) if (x && Number.isInteger(x.row) && Number.isInteger(x.col)) chestAt.add(tileKey(x.row, x.col));
  const o = { field: ctx.field, deviceOverrides: ctx.overrides?.deviceOverrides, taken: (/** @type {string} */ k) => ctx.boardAt.has(k) || chestAt.has(k) };
  const F = GEO.FIELD;
  for (let r = F.r0; r <= F.r1; r++) {
    for (let c = F.c0; c <= F.c1; c++) if (bandSkillTileAt(ctx.stage, r, c, filter, o)) out.push([r, c]);
  }
  return out;
}

/**
 * Placement class of a chess / token piece (shared/deploy.js positionClass: 'melee' | 'ranged' | 'all' | 'high'), or null
 * for items.
 * @param {PlaceCtx} ctx @param {Bag | null | undefined} piece
 */
export function piecePosition(ctx, piece) {
  if (!isObj(piece)) return null;
  if (piece.kind === 'chess') {
    const chess = ctx.getChess(piece.id);
    // 0.2.0 补位: a chess the player fields as its stand-in is placed by the stand-in's position (server placeClass)
    return positionClass((fieldsStandIn(ctx.priv, chess) && standInOf(chess, ctx.backups)) || chess || null);
  }
  return piece.kind === 'token' ? positionClass(ctx.getToken(piece.id) || null) : null;
}

/** Whether a unit piece (chess/token) may stand on a board tile. @param {PlaceCtx} ctx @param {Bag | null | undefined} piece @param {number} row @param {number} col */
export function tileAllows(ctx, piece, row, col) {
  const pos = piecePosition(ctx, piece);
  return !!pos && classMayStand(ctx.deploy, pos, row, col);
}

/**
 * Board tiles ('r,c') a summon bound to its owner may stand on (shared/deploy.js summonRangeKeys), or null when it is
 * not bound this way or its owner is not on the board.
 * @param {PlaceCtx} ctx @param {Bag | null | undefined} piece
 * @returns {Set<string> | null}
 */
export function summonRange(ctx, piece) {
  if (!isObj(piece) || piece.kind !== 'token') return null;
  const at = summonOwnerAt(ctx, piece);
  return summonRangeKeys(ctx.getToken(piece.id), at, () => ownerGrid(ctx, at));
}

/**
 * Board tiles ('r,c') an outside-bound summon may NOT stand on (shared/deploy.js summonExcludedKeys), or null.
 * @param {PlaceCtx} ctx @param {Bag | null | undefined} piece
 * @returns {Set<string> | null}
 */
export function summonExcluded(ctx, piece) {
  if (!isObj(piece) || piece.kind !== 'token') return null;
  const at = summonOwnerAt(ctx, piece);
  return summonExcludedKeys(ctx.getToken(piece.id), at, () => ownerGrid(ctx, at));
}

/**
 * Where a summon piece's owner stands (its tile, the piece, its facing); null when it is off the board.
 * @param {PlaceCtx} ctx @param {Bag} piece
 */
function summonOwnerAt(ctx, piece) {
  for (const [key, e] of ctx.boardAt) if (e.piece.uid === piece.ownerUid && e.piece.kind === 'chess') return { key, piece: e.piece, dir: /** @type {string} */ (pieceDir(e.piece)) };
  return null;
}

/** The attack-range grid (facing RIGHT) of a summon's owner under its loadout. @param {PlaceCtx} ctx @param {ReturnType<typeof summonOwnerAt>} at */
function ownerGrid(ctx, at) {
  const rec = at && ctx.getChess(at.piece.id);
  if (!rec) return null;
  let grid = null;
  try { grid = attackRangeGrid(deployedRecord(rec, ctx.priv, ctx.getChess, ctx.backups) || rec); } catch { /* the data grid */ }
  return grid || rec.rangeGrid;
}

/**
 * Placement legality of dropping piece `uid` on `target` (mirror of server/match/PlayerState.js move / equip /
 * useArt; which tile takes the piece is shared/deploy.js):
 *   board ← chess: legal tile for its position, empty or not (an occupant swaps or goes to the hand); from hand/temp the
 *     deploy cap applies unless a chess occupant swaps out.
 *   board ← token: legal tile, not its summoner's own; an occupant goes to the hand; from the hand its summoner must be
 *     deployed.
 *   hand ← chess / token from the board (withdraw): any slot while one is free (it takes the first free one when the slot
 *     is taken, never a swap), else HAND_FULL.
 *   hand ← hand/temp piece: move / swap. hand ← EQUIP item onto a chess: equip; onto a non-chess: swap.
 *   board ← EQUIP item: equip the chess on that tile. board ← MAGIC (Arts): used on that tile — deployable and empty.
 * The official client's rules: docs/rules/ui.md 「준비 단계의 놓기와 맞바꾸기」.
 * @param {ReturnType<typeof placementContext>} ctx
 * @param {number} uid
 * @param {{area:'board',row:number,col:number}|{area:'hand',idx:number}|{area:'temp',idx:number}|{area:'outside'}} target
 * @returns {{ ok: boolean, action?: 'move'|'swap'|'orient'|'equip'|'art', reason?: string, code?: string }}
 */
export function canPlace(ctx, uid, target) {
  const no = (/** @type {string} */ code, /** @type {string} */ reason) => ({ ok: false, code, reason });
  if (!ctx || !ctx.editable) return no('WRONG_PHASE', t('当前阶段无法进行该操作'));
  const src = ctx.pieces.get(uid);
  if (!src) return no('BAD_TARGET', t('找不到该单位'));
  if (!isObj(target)) return no('BAD_TILE', t('无法部署在该位置'));
  const piece = src.piece;
  const isMagic = piece.kind === 'item' && ctx.getItem(piece.id)?.itemType === 'MAGIC';

  if (target.area === 'hand') {
    const idx = target.idx;
    if (!Number.isInteger(idx) || idx < 0 || idx >= GEO.HAND_SIZE) return no('BAD_TILE', t('无法放置在该位置'));
    if (src.area === 'hand' && src.idx === idx) return no('ALREADY', t('位置未变化'));
    const occ = ctx.handAt.get(idx);
    // 规程 (bag): an item onto an operator of the hand is equipped, anywhere else of the hand refused (it waits in the 装备区)
    if (piece.kind === 'item' && ctx.bag && occ?.piece.kind !== 'chess') return no('BAD_TARGET', t('装备只能放在装备区'));
    if (src.area === 'board') {
      const free = [...Array(GEO.HAND_SIZE).keys()].some((i) => !ctx.handAt.has(i));
      return free ? { ok: true, action: 'move' } : no('HAND_FULL', t('整备区已满'));
    }
    if (!occ) return { ok: true, action: 'move' };
    if (piece.kind === 'item') {
      if (occ.piece.kind === 'chess') return isMagic ? no('BAD_TARGET', t('该道具需要放置在战场上使用')) : equipCheck(ctx, piece, occ.piece);
      return { ok: true, action: 'swap' };
    }
    return { ok: true, action: 'swap' };
  }

  if (target.area === 'temp') {
    // 规程's 装备区: an item of it moves between its five slots (the server's PlayerState.move 'temp'); elsewhere the temp
    // row is overflow nothing is dropped into
    const idx = target.idx;
    const inBag = (/** @type {number} */ i) => Number.isInteger(i) && i >= 0 && i < GEO.TEMP_SIZE;
    if (!ctx.bag || piece.kind !== 'item' || src.area !== 'temp' || !inBag(/** @type {number} */ (src.idx)) || !inBag(idx)) return no('BAD_TILE', t('无法放置在该位置'));
    if (src.idx === idx) return no('ALREADY', t('位置未变化'));
    return { ok: true, action: ctx.priv?.temp?.[idx] ? 'swap' : 'move' };
  }

  if (target.area === 'board') {
    const { row, col } = target;
    if (!inField(row, col)) return no('BAD_TILE', t('无法部署在该位置'));
    const occ = ctx.boardAt.get(tileKey(row, col));
    if (piece.kind === 'item') {
      if (isMagic) {
        if (!ctx.deploy.has(tileKey(row, col))) return no('BAD_TILE', t('无法部署在该位置'));
        return occ ? no('BAD_TILE', t('该位置已有单位')) : { ok: true, action: 'art' };
      }
      if (!occ) return no('BAD_TARGET', t('请将装备拖拽至干员身上'));
      return equipCheck(ctx, piece, occ.piece);
    }
    // its own tile: re-orient in place through the direction wheel (research 09 §1.2)
    if (src.area === 'board' && src.row === row && src.col === col) return { ok: true, action: 'orient' };
    if (!tileAllows(ctx, piece, row, col)) {
      const deployable = ctx.deploy.has(tileKey(row, col));
      const pos = piecePosition(ctx, piece);
      return no('BAD_TILE', deployable && pos === 'melee' ? t('近战单位只能部署在地面') : deployable && pos === 'high' ? t('只能部署在远程位') : t('无法部署在该位置'));
    }
    if (piece.kind === 'token' && occ && occ.piece.uid === piece.ownerUid) return no('BAD_TILE', t('该位置已有单位')); // never onto its owner's tile
    // a range-bound summon (战术点): inside its owner's attack range; an outside-bound one (战术锚点) outside it
    const range = summonRange(ctx, piece);
    if (range && !range.has(tileKey(row, col))) return no('BAD_TILE', ctx?.getToken?.(piece.id)?.ownerBeside === true ? t('只能放置于召唤者四周') : t('只能部署在召唤者攻击范围内'));
    const out = summonExcluded(ctx, piece);
    if (out && out.has(tileKey(row, col))) return no('BAD_TILE', t('只能部署在召唤者攻击范围外'));
    if (src.area === 'board') return { ok: true, action: occ ? 'swap' : 'move' };
    if (piece.kind === 'token') {
      const ownerDeployed = [...ctx.boardAt.values()].some((e) => e.piece.uid === piece.ownerUid);
      if (Number.isInteger(piece.ownerUid) && !ownerDeployed) return no('BAD_TARGET', t('召唤者尚未部署'));
      return { ok: true, action: occ ? 'swap' : 'move' };
    }
    if ((!occ || occ.piece.kind !== 'chess') && ctx.count >= ctx.cap) return no('BOARD_FULL', t('已达到部署上限'));
    return { ok: true, action: occ ? 'swap' : 'move' };
  }
  return no('BAD_TILE', t('无法放置在该位置'));
}

/**
 * @param {PlaceCtx} ctx @param {Bag} itemPiece @param {Bag} targetPiece
 * @returns {{ ok: boolean, action?: 'equip', reason?: string, code?: string }}
 */
function equipCheck(ctx, itemPiece, targetPiece) {
  const item = ctx.getItem(itemPiece.id);
  if (item?.itemType === 'MAGIC') return { ok: false, code: 'BAD_TARGET', reason: t('该道具需要放置在战场上使用') };
  if (!isObj(targetPiece) || targetPiece.kind !== 'chess') return { ok: false, code: 'BAD_TARGET', reason: t('装备只能配发给干员') };
  // an item whose text forbids a 自选 carrier (data `noDiy`: 信标 "无法装备给自编干员", every season's key; server player/items.js)
  if (item?.noDiy && ctx.getChess(targetPiece.id)?.isDiy) return { ok: false, code: 'BAD_TARGET', reason: t('无法装备给自编干员') };
  return { ok: true, action: 'equip' };
}

/** Whether an item record is consumed on equip (data `kind` consume_on_equip*: it resolves at once and takes no slot). */
const consumedOnEquip = (/** @type {Bag | null | undefined} */ item) => typeof item?.kind === 'string' && item.kind.startsWith('consume_on_equip');
/** The carrier's equipment slots: its record's `equipSlots` (规程's 机械 4 / 6; server gamedata equipSlotsOf), else 2. */
const equipSlotsOf = (/** @type {PlaceCtx} */ ctx, /** @type {Bag | null | undefined} */ piece) => { const n = ctx.getChess?.(piece?.id)?.equipSlots; return Number.isInteger(n) && n > 0 ? n : 2; };

/** Item effects that promote the carrier (博士投影): the server refuses them on an elite (builtinMeta 'already elite'). */
const PROMOTE_KEYS = new Set(['use_equip_upgrade_char', 'equip_round_start_upgrade_char']);

/**
 * Whether dropping item `uid` on the chess `targetPiece` opens the replace dialog: its slots are used and the server
 * would replace one of them — every item, a consume-on-equip one too (PRTS 卫戍协议/帮助 "达到上限强行佩戴会改为替换装备";
 * GitHub #263: the pick is destroyed, then the item resolves and the slot stays free). Not when nothing is replaced: an
 * attaching item that completes an item merge (the server merges it instead of equipping, `equipMerges`) or a
 * 博士投影 on an elite (refused by the server).
 * @param {ReturnType<typeof placementContext>} ctx
 * @param {number} uid
 * @param {Bag | null | undefined} targetPiece
 */
export function equipReplaces(ctx, uid, targetPiece) {
  if (!Array.isArray(targetPiece?.items) || targetPiece.items.length < equipSlotsOf(ctx, targetPiece)) return false;
  const own = ctx.pieces.get(uid)?.piece;
  const rec = own && ctx.getItem(own.id);
  if (!rec || !consumedOnEquip(rec)) return !equipMerges(ctx, uid);
  const promotes = Array.isArray(rec.buffs) && rec.buffs.some((/** @type {Bag | null | undefined} */ b) => PROMOTE_KEYS.has(b?.key));
  return !(promotes && targetPiece.golden);
}

/**
 * Whether equipping item `uid` completes an item merge (an identical normal copy is owned elsewhere — hand, temp or
 * equipped): the server then merges the pair into the golden item instead of equipping (server PlayerState.equip →
 * completesItemMerge), so a full carrier loses nothing and no replace dialog is needed.
 * @param {ReturnType<typeof placementContext>} ctx
 * @param {number} uid
 * @param {number} [itemMergeCount] default copies per merge (config)
 */
export function equipMerges(ctx, uid, itemMergeCount = 2) {
  const piece = ctx?.pieces?.get(uid)?.piece;
  if (!isObj(piece) || piece.kind !== 'item') return false;
  const rec = ctx.getItem?.(piece.id);
  if (!rec || rec.isGolden || rec.itemType !== 'EQUIP' || !rec.mergeable) return false;
  const n = Number.isInteger(rec.upgradeNum) ? rec.upgradeNum : itemMergeCount;
  if (!(n > 1 && n < 100) || !ctx.getItem(rec.upgradeChessId || rec.goldenId)) return false;
  let have = 0;
  for (const e of ctx.pieces.values()) {
    const p = e.piece;
    if (p.uid !== uid && p.kind === 'item' && p.id === piece.id) have += 1;
    if (p.kind === 'chess') for (const it of Array.isArray(p.items) ? p.items : []) if (it?.id === piece.id && it.uid !== uid) have += 1;
  }
  return have + 1 >= n;
}

/**
 * All legal board tiles for dragging `uid` (for view.highlightTiles).
 * @param {ReturnType<typeof placementContext>} ctx
 * @param {number} uid
 * @returns {{ legal: Array<[number, number]>, illegal: Array<[number, number]> }}
 */
export function boardTargets(ctx, uid) {
  /** @type {Array<[number, number]>} */
  const legal = [];
  /** @type {Array<[number, number]>} */
  const illegal = [];
  if (!ctx?.pieces?.get(uid)) return { legal, illegal };
  for (let r = GEO.FIELD.r0; r <= GEO.FIELD.r1; r++) {
    for (let c = GEO.FIELD.c0; c <= GEO.FIELD.c1; c++) {
      const k = tileKey(r, c);
      if (!ctx.deploy.has(k) && !ctx.boardAt.has(k)) continue; // never-deployable scenery
      (canPlace(ctx, uid, { area: 'board', row: r, col: c }).ok ? legal : illegal).push([r, c]);
    }
  }
  return { legal, illegal };
}

/**
 * The `g.*` intent for a drop, or null (no-op / illegal / UI-handled).
 * @param {ReturnType<typeof placementContext>} ctx
 * @param {number} uid
 * @param {Bag} target
 * @returns {{ t: string, fields: object, confirmReplace?: boolean } | null}
 */
export function dropIntent(ctx, uid, target) {
  const res = canPlace(ctx, uid, /** @type {Parameters<typeof canPlace>[2]} */ (target));
  if (!res.ok) return null;
  if (res.action === 'art') return { t: 'g.art', fields: { itemUid: uid, row: target.row, col: target.col } };
  if (res.action === 'equip') {
    const occ = /** @type {PieceEntry} */ (target.area === 'hand' ? ctx.handAt.get(target.idx) : ctx.boardAt.get(tileKey(target.row, target.col))); // (canPlace found it)
    // both slots used: the replace dialog picks the equipped item to destroy (g.equip replaceUid) — see equipReplaces
    return { t: 'g.equip', fields: { itemUid: uid, targetUid: occ.piece.uid }, confirmReplace: equipReplaces(ctx, uid, occ.piece) };
  }
  const to = target.area === 'hand' || target.area === 'temp' ? { area: target.area, idx: target.idx } : { area: 'board', row: target.row, col: target.col };
  return { t: 'g.move', fields: { uid, to } };
}

/**
 * Why a drag released over the field was refused (null when there is nothing to say): the canPlace reason for a
 * board tile / hand slot, a generic line for other tiles of the own board rows (lanes, blocked tiles) and the
 * temporary bench. Releasing on the piece's own slot or far from the board says nothing.
 * @param {ReturnType<typeof placementContext>} ctx
 * @param {number} uid
 * @param {{row:number, col:number, area?:string|null, idx?:number}|null} tile last hovered tile (render tileHover)
 * @returns {string|null}
 */
export function dropFailureReason(ctx, uid, tile) {
  if (!ctx?.editable || !ctx.pieces?.get(uid) || !isObj(tile)) return null;
  /** @type {Parameters<typeof canPlace>[2] | null} */
  let target = null;
  if (tile.area === 'board') target = { area: 'board', row: tile.row, col: tile.col };
  else if (tile.area === 'hand') target = { area: 'hand', idx: Number.isInteger(tile.idx) ? /** @type {number} */ (tile.idx) : tile.col };
  else if (tile.area === 'temp') return /** @type {{ area: string }} */ (ctx.pieces.get(uid)).area === 'temp' ? null : t('临时整备区无法放入单位');
  else if (Number.isInteger(tile.row) && tile.row >= GEO.FIELD.r0 && tile.row <= GEO.FIELD.r1) return t('无法部署在该位置');
  else return null;
  const res = canPlace(ctx, uid, /** @type {Parameters<typeof canPlace>[2]} */ (target));
  if (res.ok || res.code === 'ALREADY') return null;
  return res.reason || t('无法放置在该位置');
}
