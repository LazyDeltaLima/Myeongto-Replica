// ui/gameLogic/shared.js — small helpers and seat order. Public names are re-exported from ../gameLogic.js.

import { isObj } from '../../../../shared/values.js';

// ---- small helpers -------------------------------------------------------------------------------

/**
 * A protocol or data object the page reads field by field; the keys a function relies on are named where it is typed.
 * @typedef {{ [key: string]: any }} Bag
 */
/**
 * One row of the public match snapshot's `players`.
 * @typedef {{ playerId: string, seat?: number, name?: string, alive?: boolean, fieldId?: string, bandId?: string, [key: string]: any }} PubPlayer
 */
/**
 * One of the public snapshot's `fields`.
 * @typedef {{ fieldId: string, kind?: string, players?: string[], live?: boolean, [key: string]: any }} PubField
 */
/**
 * The public match snapshot (m.public), the keys the page logic reads.
 * @typedef {{ phase?: string, round?: number, bossRound?: number, hiddenRound?: number, bossPairs?: string[][],
 *   players?: PubPlayer[], fields?: PubField[], [key: string]: any }} Pub
 */

/** @param {any} v @param {number} [d] */
export const int = (v, d = 0) => (Number.isInteger(v) ? v : d);
/** @param {number} v @param {number} lo @param {number} hi */
export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

/** Stable key of a board tile. @param {number} row @param {number} col */
export const tileKey = (row, col) => `${row},${col}`;

/**
 * Whether a match is a 独立模拟 (not the 同盟 kind, however many doctors are left in it). `mode` is the mode's record
 * (data/config.json `modes`, its `type`) and `roomMode` the room's shape, for the pages that have them; the mode id
 * (shared/constants.js modeIdFor) answers without either.
 * @param {Bag | null | undefined} pub m.public
 * @param {{ roomMode?: string | null, mode?: { type?: string } | null }} [ctx]
 */
export const isSoloMatch = (pub, { roomMode, mode } = {}) => roomMode === 'solo' || mode?.type === 'SINGLE' || String(pub?.modeId || '').includes('single');

/**
 * Players sorted by seat (nulls dropped).
 * @param {Pub | null | undefined} pub
 * @returns {PubPlayer[]}
 */
export function sortedPlayers(pub) {
  /** @type {PubPlayer[]} */
  const list = Array.isArray(pub?.players) ? pub.players.filter(isObj) : [];
  return [...list].sort((a, b) => int(a.seat, 99) - int(b.seat, 99));
}
