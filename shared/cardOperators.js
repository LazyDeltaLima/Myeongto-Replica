// shared/cardOperators.js — 名片干员 (the waiting room's seat card operator, after upstream 0.3.3): which operators a seat
// card may show, over every season, as data/cards.json holds them. tools/build-data.mjs writes the file with this one
// rule (every season's chess / backups); the server checks room.card against it (server/lobby.js cardAllowed) and the
// browser lists it in the picker (public/js/ui/seatArt.js cardOperators) — neither repeats the rule.
//
//   { operators: [{ charId, name, appellation, rarity, assets: { avatar, portrait }, body?, seasons: [id…], pool: [id…] }] }
//
// An operator is a card in a season when the season has a visible, non-自选 chess record of it (the golden form's art:
// E2) or offers it as a 自选 pick of this server (`backups.diy.ownedPool` ∩ shared/local-diy.js, art `<charId>_2`, named
// and rated by `backups.diy.operators`). `pool` = the seasons whose default card may draw it (a 5★ / 6★ chess record:
// ui/seatArt.js cardContext). One record per charId: the first season's in `seasons` order (the seasons agree on the
// fields kept, checked 2026-11-18). `name` is the Chinese; the browser localizes it by the overlays' `names` map. `body`
// = the chess record's `tmplId` where it is not the charId (阿米娅 char_002_amiya fights as char_1037_amiya3): the model
// data/assets.json keys the operator's battle Spine by — the 协议启动！ screen draws it (public/js/ui/battleReady.js).
//
// The default card (cardPool / defaultCard): a player who picked none shows an operator of the room's season chosen by
// the player id — `pool[hash32(playerId) % pool.length]`, the pool the operators whose `pool` names the season, by
// charId. The seat cards (public/js/ui/seatArt.js) and the match's players[].card (server/lobby.js startMatch) both draw
// it here, so the waiting room and the 协议启动！ screen show the same operator on every client. [ASSUMED·자료 없음: the
// event's card shows the account's assistant; with no pick this remake fixes one per player]
//
// CARD_EXTRA_OPERATORS (maintainer decision 2026-11-20): operators no season fields that a seat card may show anyway,
// on a player's request. build-data takes each one's name, appellation and rarity from character_table (cardExtra) and
// buildCards lists it for every season with an empty `pool` (only a player's pick shows it, never the default draw) and
// its default (E0) art; a season that fields it gives its own record instead.

import { isLocalDiyPick } from './local-diy.js';

/** Seat card operators outside every season (header): 로도스 아일랜드 그림자 부대 (罗德岛隐秘队), 허드벨스 (行铃). */
export const CARD_EXTRA_OPERATORS = Object.freeze(['char_4215_buddy', 'char_4170_hdbell']);

/**
 * One operator of data/cards.json (header).
 * @typedef {{ charId: string, name: string, appellation: string | null, rarity: number,
 *   assets: { avatar: string, portrait: string }, body?: string }} CardRecord
 * @typedef {CardRecord & { seasons: string[], pool: string[] }} CardEntry
 * @typedef {{ name?: unknown, appellation?: unknown, rarity?: unknown }} CharRow  the character_table fields read
 * @typedef {{ charId?: unknown, tmplId?: unknown, name?: unknown, appellation?: unknown, rarity?: unknown, isDiy?: unknown,
 *   visible?: unknown, isGolden?: unknown, assets?: { avatar?: unknown, portrait?: unknown } }} CardChess  a chess record's
 *   fields read
 * @typedef {{ chess?: unknown, backups?: { diy?: { ownedPool?: unknown, operators?: unknown } } | null }} CardSeasonData
 */

/**
 * The card of a CARD_EXTRA_OPERATORS entry from its character_table row; throws when the table lacks it (a typo in the
 * list or a table that predates the operator: rebuild the tables, never a guessed record).
 * @param {string} charId @param {CharRow | null | undefined} char character_table[charId]
 * @returns {CardRecord}
 */
export function cardExtra(charId, char) {
  if (!char || typeof char.name !== 'string') throw new Error(`cardExtra: ${charId} is not in character_table (shared/cardOperators.js CARD_EXTRA_OPERATORS)`);
  const rarity = Number(String(char.rarity).replace('TIER_', ''));
  if (!Number.isFinite(rarity) || rarity < 1) throw new Error(`cardExtra: ${charId} has no rarity (${char.rarity})`);
  return { charId, name: char.name, appellation: typeof char.appellation === 'string' ? char.appellation : null, rarity,
    assets: { avatar: charId, portrait: charId } };
}

/**
 * @param {[string, CardSeasonData][]} seasons each season's id and its data, the default season first
 * @param {CardRecord[]} [extras] cardExtra() of CARD_EXTRA_OPERATORS
 * @returns {{ operators: CardEntry[] }}
 */
export function buildCards(seasons, extras = []) {
  /** @type {Map<string, CardEntry>} */
  const by = new Map();
  /** @param {string} season @param {CardRecord} rec @param {boolean} inPool */
  const add = (season, rec, inPool) => {
    let o = by.get(rec.charId);
    if (!o) { o = { ...rec, seasons: [], pool: [] }; by.set(rec.charId, o); }
    if (!o.seasons.includes(season)) o.seasons.push(season);
    if (inPool && !o.pool.includes(season)) o.pool.push(season);
  };
  for (const [season, d] of seasons) {
    const chess = /** @type {Record<string, CardChess | null>} */ (d?.chess && typeof d.chess === 'object' ? d.chess : {});
    /** @type {Map<string, CardChess & { charId: string }>} */
    const best = new Map();
    for (const c of Object.values(chess)) {
      if (!c || c.isDiy || c.visible === false || typeof c.charId !== 'string') continue;
      const prev = best.get(c.charId);
      if (!prev || (c.isGolden && !prev.isGolden)) best.set(c.charId, /** @type {CardChess & { charId: string }} */ (c));
    }
    for (const c of best.values()) {
      const rarity = typeof c.rarity === 'number' && Number.isFinite(c.rarity) ? c.rarity : 0;
      // the model the operator fights as (header `body`), only where it is not the charId
      const body = typeof c.tmplId === 'string' && c.tmplId && c.tmplId !== c.charId ? { body: c.tmplId } : {};
      add(season, { charId: c.charId, name: String(c.name ?? c.charId), appellation: typeof c.appellation === 'string' ? c.appellation : null,
        rarity, assets: { avatar: String(c.assets?.avatar || c.charId), portrait: String(c.assets?.portrait || c.charId) }, ...body }, rarity >= 5);
    }
    const diy = d?.backups?.diy;
    const ops = /** @type {Record<string, { name?: unknown, rarity?: unknown } | null>} */ (diy && typeof diy.operators === 'object' && diy.operators ? diy.operators : {});
    for (const id of Array.isArray(diy?.ownedPool) ? diy.ownedPool : []) {
      if (typeof id !== 'string' || !id || best.has(id) || !isLocalDiyPick(id)) continue;
      const rec = ops[id];
      add(season, { charId: id, name: rec && typeof rec.name === 'string' ? rec.name : id, appellation: null,
        rarity: rec && typeof rec.rarity === 'number' && Number.isFinite(rec.rarity) ? rec.rarity : 0, assets: { avatar: `${id}_2`, portrait: `${id}_2` } }, false);
    }
  }
  for (const rec of extras) {
    if (by.has(rec.charId)) continue;
    for (const [season] of seasons) add(season, rec, false);
  }
  return { operators: [...by.values()].sort((a, b) => (a.charId < b.charId ? -1 : a.charId > b.charId ? 1 : 0)) };
}

/** FNV-1a of a string (the default card: the same operator for a player on every client and the server). @param {unknown} s */
export function hash32(s) {
  let h = 0x811c9dc5;
  for (const ch of String(s)) { h ^= /** @type {number} */ (ch.codePointAt(0)); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/**
 * The default card pool of a season (header): the operators whose `pool` names it, by charId so every client and the
 * server order it the same. Another season's operators never join it.
 * @template {{ charId: string, pool?: unknown }} T
 * @param {readonly T[]} list cards.json operators (or the browser's localized copies of them)
 * @param {unknown} season the room's season
 * @returns {T[]}
 */
export function cardPool(list, season) {
  return list.filter((c) => Array.isArray(c.pool) && c.pool.includes(season)).sort((a, b) => (a.charId < b.charId ? -1 : a.charId > b.charId ? 1 : 0));
}

/**
 * The default card of player `playerId` (header): `pool[hash32(playerId) % pool.length]`, null for an empty pool.
 * @template T @param {readonly T[]} pool cardPool() @param {unknown} playerId @returns {T | null}
 */
export function defaultCard(pool, playerId) {
  return pool.length ? pool[hash32(playerId) % pool.length] : null;
}
