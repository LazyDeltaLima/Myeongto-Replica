// shared/bossHalf.js — which player's half of a boss field (最终攻势 / 隐秘核心) a column is on.
//
// Two players share the field: the left one's goal is at cols 2–3, the right one's at col 17, the gate the escorts of a
// pair come out of on the column between them. Every reader asks here — the wave (server/match/waves.js: the bounties'
// routes, the escorts a 临界 card changes), the AI's plan (server/match/bot.js) and 鸭爵's swap
// (server/sim/content/bands/meta.js) — so they agree on a route that ends in the middle: 规程's leaders stand there
// (`act3autochess_h07_*` / `h08_*`), on neither half. Pure: no Node API (the sim imports it).
import { GEO } from './constants.js';

/** The column between the halves. */
const MID_COL = (GEO.BOSS_RECT.c0 + GEO.BOSS_RECT.c1) / 2;

/** The half a boss-field column is on, null: the column between them, or none given. @param {number | null | undefined} col @returns {'L' | 'R' | null} */
export const bossHalfOf = (col) => (col == null ? null : col < MID_COL ? 'L' : col > MID_COL ? 'R' : null);
