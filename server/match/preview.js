// Battle-input previews: detached board state and a capability-limited meta context (META §1.5 / §2.2).
import { computeBonds } from './bondsMeta.js';
/** @import { PlayerState } from './PlayerState.js' */
/** @import { Piece } from './player/pieces.js' */
/** @import { GameData } from './gamedata.js' */
/**
 * An isolated dispatch's own state (EffectDispatcher `preview`): its RNG, the data views it handed out, the players'
 * detached copies.
 * @typedef {{ rng: ReturnType<typeof import('../sim/rng.js').createRng>, data: Map<GameData, GameData>, players: Map<string, PlayerState> }} PreviewState
 */

/**
 * A candidate never occupies the live board, even between scheduler yields. No recompute() side effects.
 * @param {PlayerState} ps
 * @param {Map<string, Piece>} [board]
 * @returns {PlayerState}
 */
export function previewPlayer(ps, board = ps.board) {
  const copy = Object.create(ps);
  copy.board = structuredClone(board);
  const deployed = new Set([...copy.board.values()].map((p) => p.uid));
  copy.hand = structuredClone(ps.hand.map((p) => p && deployed.has(p.uid) ? null : p));
  copy.temp = structuredClone(ps.temp.map((p) => p && deployed.has(p.uid) ? null : p));
  copy.bonds = computeBonds(ps.gd, copy);
  // battleInput checks deployment legality; the planner already used this map. Do not evict live pieces or dirty views.
  const map = ps.m.deployMapFor(ps, ps.m.deployFieldOf(ps));
  copy.deployMap = () => map;
  copy._legalityStale = false;
  return copy;
}

const NOOP = () => undefined;

/**
 * Data lookups are read APIs; hide prototypes and return detached records/properties, including Maps and Sets.
 * @param {GameData} gd
 * @returns {GameData}
 */
function dataView(gd) {
  const cache = new Map();
  // GameData's two lookup memos also belong to the estimate. The underlying records are immutable data.
  const lookup = Object.create(gd);
  lookup._standIns = new Map(gd._standIns);
  lookup._bandBonds = new Map(gd._bandBonds);
  return new Proxy(Object.create(null), {
    get(_target, key) {
      if (typeof key !== 'string' || key === 'constructor' || key.startsWith('_')) return undefined;
      if (!cache.has(key)) {
        const value = lookup[key];
        cache.set(key, typeof value === 'function' ? (/** @type {unknown[]} */ ...args) => structuredClone(value.apply(lookup, args)) : structuredClone(value));
      }
      return cache.get(key);
    },
    set: () => true,
    defineProperty: () => false,
    deleteProperty: () => false,
    setPrototypeOf: () => false,
  });
}

/**
 * Called only by the isolated dispatcher. The RNG and caches belong to that preview, never the match. makeCtx says which
 * functions read and which write: a read runs live and returns a copy, a write does nothing. Source metadata is copied;
 * teammates/player receive the same restricted view.
 * @template {Record<string, any>} R
 * @template {Record<string, unknown>} W
 * @param {R} reads
 * @param {W} writes
 * @param {PreviewState} state
 * @param {{ teammates: () => unknown[], player: (playerId: string) => unknown }} views
 * @returns {R & W} the same members as the live context
 */
export function previewContext(reads, writes, state, { teammates, player }) {
  const out = Object.create(null);
  for (const key of Object.keys(reads)) {
    if (['data', 'gd', 'rng', 'sharedRng', 'teammates', 'player'].includes(key)) continue;
    const value = reads[key];
    out[key] = typeof value === 'function' ? (/** @type {unknown[]} */ ...args) => structuredClone(value(...args)) : structuredClone(value);
  }
  for (const key of Object.keys(writes)) out[key] = NOOP;
  if (!state.data.has(reads.gd)) state.data.set(reads.gd, dataView(reads.gd));
  out.gd = state.data.get(reads.gd);
  Object.defineProperty(out, 'data', { enumerable: true, get: () => out.gd.raw });
  out.rng = state.rng;
  out.sharedRng = reads.sharedRng; // a fresh stream from the match seed: it writes nothing, and the preview draws as the match does
  out.teammates = teammates;
  out.player = player;
  return out;
}
