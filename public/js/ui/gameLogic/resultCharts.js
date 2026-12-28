// ui/gameLogic/resultCharts.js — the result screen's damage and 联防 tabs as data (screens/resultCharts.js draws them):
// the players' colors, the per-operator ranking, the leader-pool shares, the 联防 flows. Re-exported from ../gameLogic.js.
//
// m.result players[].units (server/match/unitTally.js): { id, golden, tier, diy?, standInFor?, sold?, summon?, dmg, final,
// hidden, byType?, finalByType?, hiddenByType? (the three by damage type), assist?: { leakerId: n } }; players[].unite { sent, through } (co-op); players[].faction (the chat faction);
// bossPools { final, hidden: { maxHp, dealt } | null }.
//
// Player colors: the chat faction's own color (shared/chat.js CHAT_FACTIONS, as the chat shows it) for a player who
// picked one, else the default slot of the seat. Seats are taken in order, so every viewer sees the same colors (the
// owner's decision of 2026-10-12): a color closer than MIN_COLOR_DE (OKLab ΔE × 100) to one an earlier seat holds — the
// same faction, or one of the eight's six close pairs (쉐라그–에기르, 염국–라테라노, …) — falls back to a default slot; a
// default slot itself only has to clear the faction colors in use (the four defaults are a set validated together), and
// the spare violet (no faction is violet) comes when all four are too close; the other spares serve the 8-player mode.

import { chatFaction } from '../../../../shared/chat.js';
import { damageShares } from './roundDamage.js';

/** Default seat colors (a categorical set validated for the dark result screen: CVD ΔE ≥ 8 between neighbours). */
export const DEFAULT_PLAYER_COLORS = Object.freeze(['#3987e5', '#d95926', '#199e70', '#c98500']);
/**
 * After the defaults: violet clears all eight faction colors and the defaults; then lime and pink, which clear the defaults
 * and violet (ΔE ≥ 15; the 8-player mode's seats 5–8 need eight colors without factions), and a light neutral last.
 */
export const SPARE_PLAYER_COLORS = Object.freeze(['#b05ce0', '#a3e635', '#e88fd0', '#b8c4be']);
/** Below this OKLab distance (× 100) two player colors read as one. */
export const MIN_COLOR_DE = 15;

/**
 * @typedef {{ color: string, source: 'faction'|'default'|'clash', faction: string|null }} ChartColor
 * @typedef {{ id?: string, dmg?: number, final?: number, hidden?: number, byType?: number[],
 *   finalByType?: number[], hiddenByType?: number[], assist?: Record<string, number>|null, [key: string]: any }} ChartUnit
 *   a normalized result unit row (normalizeResult)
 * @typedef {{ playerId: string, units?: ChartUnit[], unite?: { sent?: number, through?: number }|null, [key: string]: any }} ChartPlayer
 * @typedef {{ maxHp: number, dealt: number }} BossPool
 * @typedef {'sum'|'final'|'hidden'} LeaderRound a leader round, or 'sum' = both
 * @typedef {'all'|LeaderRound} DamageView the damage tab's view: the whole match's damage, or the leader damage of a round
 * @typedef {{ playerId: string, unit: ChartUnit, value: number, parts: number[]|null }} RankRow
 */
/** @param {number} c */
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** @param {string} hex @returns {number[]} */
function oklab(hex) {
  const n = String(hex).replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => lin(parseInt(n.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** OKLab distance × 100 of two #rrggbb colors. @param {string} a @param {string} b */
export function colorDistance(a, b) {
  const p = oklab(a), q = oklab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 100;
}

/**
 * Every player's chart color, in seat order.
 * @param {Array<{ playerId: string, faction?: string|null }>} players sorted by seat
 * @returns {Map<string, { color: string, source: 'faction'|'default'|'clash', faction: string|null }>}
 */
export function playerColors(players) {
  const out = new Map();
  /** @type {Array<{ color: string, source: 'faction'|'default'|'clash', faction: string|null }>} */
  const taken = [];
  (players || []).forEach((p, seat) => {
    const near = (/** @type {string} */ hex, /** @type {string[]} */ list) => list.length ? Math.min(...list.map((t) => colorDistance(t, hex))) : Infinity;
    const facColors = taken.filter((x) => x.source === 'faction').map((x) => x.color);
    const gap = (/** @type {string} */ hex) => (taken.some((x) => x.color === hex) ? 0 : near(hex, facColors));
    const fallback = () => {
      const cands = [DEFAULT_PLAYER_COLORS[seat % DEFAULT_PLAYER_COLORS.length], ...DEFAULT_PLAYER_COLORS, ...SPARE_PLAYER_COLORS];
      return cands.find((h) => gap(h) >= MIN_COLOR_DE) || cands.reduce((a, b) => (gap(b) > gap(a) ? b : a));
    };
    const f = chatFaction(p && p.faction);
    /** @type {ChartColor} */
    let e;
    if (f && near(f.color, taken.map((x) => x.color)) >= MIN_COLOR_DE) e = { color: f.color, source: 'faction', faction: f.id };
    else e = { color: fallback(), source: f ? 'clash' : 'default', faction: f ? f.id : null };
    taken.push(e);
    out.set(p.playerId, e);
  });
  return out;
}

/** A unit row's leader damage for a round choice: 'sum' (both rounds), 'final' or 'hidden'. */
/** @param {ChartUnit} u @param {LeaderRound} [round] */
export const leaderOf = (u, round = 'sum') => (round === 'final' ? u.final || 0 : round === 'hidden' ? u.hidden || 0 : (u.final || 0) + (u.hidden || 0));
/** Its leader damage by type for the same choice. @param {ChartUnit} u @param {LeaderRound} [round] @returns {number[]} */
export const leaderTypesOf = (u, round = 'sum') => [0, 1, 2, 3].map((i) => (round === 'hidden' ? 0 : u.finalByType?.[i] || 0) + (round === 'final' ? 0 : u.hiddenByType?.[i] || 0));
/** A unit row's number in a view of the damage tab. @param {ChartUnit} u @param {DamageView} view */
const damageOf = (u, view) => (view === 'all' ? u.dmg || 0 : leaderOf(u, view));
/** Sum of a 联防 assist map. */
/** @param {ChartUnit | null | undefined} u */
export const assistSum = (u) => (u && u.assist ? Object.values(u.assist).reduce((s, n) => s + (Number(n) || 0), 0) : 0);

/** Whether a normalized result carries the per-operator numbers at all (older payloads and stored records may not). */
/** @param {{ players?: ChartPlayer[] } | null | undefined} r */
export const hasUnitCharts = (r) => !!(r && Array.isArray(r.players) && r.players.some((p) => Array.isArray(p.units) && p.units.length));

/**
 * The views the damage tab offers: the whole match, then the leader rounds that were fought (their sum when both were).
 * @param {{ final?: BossPool|null, hidden?: BossPool|null } | null | undefined} bossPools
 * @returns {DamageView[]}
 */
export function damageViews(bossPools) {
  const f = !!bossPools?.final, h = !!bossPools?.hidden;
  return ['all', ...(f && h ? /** @type {const} */ (['sum']) : []), ...(f ? /** @type {const} */ (['final']) : []), ...(h ? /** @type {const} */ (['hidden']) : [])];
}

/**
 * The damage tab's ranking in a view: only the operators that dealt that view's damage, most first; `parts` = its shares
 * by damage type (damageShares, null without them).
 * @param {ChartPlayer[]} players normalized result players (units)
 * @param {DamageView} [view]
 * @returns {RankRow[]}
 */
export function damageRanking(players, view = 'sum') {
  /** @type {RankRow[]} */
  const rows = [];
  for (const p of players || []) for (const u of p.units || []) {
    const value = damageOf(u, view);
    if (value > 0) rows.push({ playerId: p.playerId, unit: u, value, parts: damageShares(view === 'all' ? u.byType : leaderTypesOf(u, view)) });
  }
  return rows.sort((a, b) => b.value - a.value || (b.unit.dmg || 0) - (a.unit.dmg || 0));
}

/** A player's sum over its units in a view. @param {ChartPlayer | null | undefined} p @param {DamageView} [view] */
export function playerSum(p, view = 'all') {
  return (p && p.units ? p.units : []).reduce((/** @type {number} */ s, /** @type {ChartUnit} */ u) => s + damageOf(u, view), 0);
}

/**
 * The leader pool of a round choice (m.result bossPools): { maxHp, dealt } summed for 'sum', or null when the round
 * was not fought.
 * @param {{ final?: BossPool|null, hidden?: BossPool|null } | null | undefined} bossPools @param {LeaderRound} [round]
 */
export function leaderPool(bossPools, round = 'sum') {
  const f = bossPools && bossPools.final, h = bossPools && bossPools.hidden;
  if (round === 'final') return f || null;
  if (round === 'hidden') return h || null;
  if (!f && !h) return null;
  return { maxHp: (f ? f.maxHp : 0) + (h ? h.maxHp : 0), dealt: (f ? f.dealt : 0) + (h ? h.dealt : 0) };
}

/**
 * The 联防 tab: who knocked out whose enemies.
 * @param {ChartPlayer[]} players normalized result players
 * @returns {{ helped: (helper: string, leaker: string) => number, helpedTotal: Map<string, number>,
 *   rescued: Map<string, number>, sent: Map<string, number>, through: Map<string, number>,
 *   totals: { sent: number, rescued: number, through: number }, ranking: Array<{ playerId: string, unit: ChartUnit, n: number }> }}
 */
export function uniteFlows(players) {
  const pairs = new Map(); // `${helper}>${leaker}` → n
  const helpedTotal = new Map(), rescued = new Map(), sent = new Map(), through = new Map();
  /** @type {Array<{ playerId: string, unit: ChartUnit, n: number }>} */
  const ranking = [];
  for (const p of players || []) {
    sent.set(p.playerId, Math.max(0, p.unite?.sent || 0));
    through.set(p.playerId, Math.max(0, p.unite?.through || 0));
    for (const u of p.units || []) {
      const n = assistSum(u);
      if (!n) continue;
      ranking.push({ playerId: p.playerId, unit: u, n });
      for (const [leaker, k] of Object.entries(/** @type {Record<string, number>} */ (u.assist))) {
        const v = Number(k) || 0;
        if (!v || leaker === p.playerId) continue;
        pairs.set(`${p.playerId}>${leaker}`, (pairs.get(`${p.playerId}>${leaker}`) || 0) + v);
        helpedTotal.set(p.playerId, (helpedTotal.get(p.playerId) || 0) + v);
        rescued.set(leaker, (rescued.get(leaker) || 0) + v);
      }
    }
  }
  ranking.sort((a, b) => b.n - a.n || (b.unit.dmg || 0) - (a.unit.dmg || 0));
  const sum = (/** @type {Map<string, number>} */ m) => [...m.values()].reduce((s, n) => s + n, 0);
  return {
    helped: (helper, leaker) => pairs.get(`${helper}>${leaker}`) || 0,
    helpedTotal, rescued, sent, through,
    totals: { sent: sum(sent), rescued: sum(rescued), through: sum(through) },
    ranking,
  };
}
