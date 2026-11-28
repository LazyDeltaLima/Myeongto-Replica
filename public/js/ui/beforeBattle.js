// Ahead of BATTLE_CHECK (协议启动): while the match is in a step before it — the briefing (INFO_CHECK), the band draft
// (BAND_DRAFT), 规程's 确定自选编队 (DIY_CHOOSE) — what BATTLE_CHECK opens makes ready the work it would otherwise do on
// its first frames, where it blocks the main thread under a screen drawn frame by frame (the VS screen's renderer, Spine
// models and pictures: ui/battleReady.js). One watch of the store per page while a warmer is registered; every warmer
// is called with the state on each store change in those steps (and at once when the match is in one), and keys its own
// work so a repeated call costs nothing.
//
//   const stop = beforeBattle((s) => { … });
import { store } from '../store.js';
import { phaseMode } from './gameLogic/phases.js';
/** @import { AppState } from '../store.js' */

/** The screen families of the steps before BATTLE_CHECK (ui/gameLogic/phases.js phaseMode). */
const STEPS = new Set(['briefing', 'draft', 'diyChoose']);
/** @type {Set<(s: AppState) => void>} */
const warmers = new Set();
/** @type {(() => void) | null} */
let unsub = null;

/** @param {AppState} s */
function run(s) {
  const phase = s.match?.public?.phase;
  if (typeof phase !== 'string' || !STEPS.has(phaseMode(phase))) return;
  for (const fn of warmers) {
    try { fn(s); } catch (err) { console.warn('[before-battle]', err); }
  }
}

/**
 * Call `fn(state)` on every store change while the match is in a step before BATTLE_CHECK (header); returns the stop.
 * @param {(s: AppState) => void} fn
 */
export function beforeBattle(fn) {
  warmers.add(fn);
  unsub ??= store.subscribe((s) => run(s));
  run(store.get());
  return () => {
    warmers.delete(fn);
    if (!warmers.size && unsub) { unsub(); unsub = null; }
  };
}
