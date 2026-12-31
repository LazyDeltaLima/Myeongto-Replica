// shared/roundDamage.js — the round damage panel's numbers (a feature of this fork, maintainer decision 2026-10-25;
// docs/rules/ui.md 「라운드 대미지 패널」): what each of a player's board operators dealt in the player's own battle of a
// round. The server sends the settled numbers as m.roundDmg (server/match/match/settle.js, bossRounds.js); the browser
// reads the own battle it runs live the same way (public/js/battle/runner.js ownDamage). 联防 battles are left out
// (maintainer decision 2026-10-25). A row also carries the healing and the damage by type (the panel's 治疗 tab and its
// stacked bar, maintainer decision 2026-11-06): [uid, damage, healing, physical, arts, true, elemental].
// A boss pair's battle runs in one browser (the authority); the partner's panel shows that browser's numbers, not its own
// display replica's (maintainer decision 2026-12-30): b.progress `units` (packUnitDamage) → the server folds them on the
// partner's board (unpackUnitDamage, foldRoundDamage) → b.unitDmg.
//
// The fold is the settlement's (server/match/unitTally.js): a unit counts for the board chess its uid names, or the chess
// behind a board summon piece (`ownerUid`), or — a unit the battle created — the chess its own `ownerUid` names (the
// nearest summoner with a board uid); a unit with no operator behind it (a bond's summon) counts for nobody.

/** The order of a unit's `stats.byType` (server/sim/damage.js) and of a row's four type numbers. */
export const DAMAGE_TYPES = Object.freeze(['phys', 'arts', 'true', 'elemental']);

/**
 * The operator rows a capped result keeps (m.result players[].units, server/match/unitTally.js; the stored match record,
 * public/js/ui/stats.js), most damage first. An operator that hit a leader is kept before one that did not: the result
 * screen lists a leader round's operators by themselves, and one that joined late has little damage over the match.
 * @template {{ dmg?: number, final?: number, hidden?: number }} T
 * @param {T[]} rows @param {number} max
 * @returns {T[]}
 */
export function topUnitRows(rows, max) {
  const n = (/** @type {unknown} */ v) => Number(v) || 0;
  const leader = (/** @type {T} */ u) => n(u.final) + n(u.hidden);
  const byDamage = (/** @type {T} */ a, /** @type {T} */ b) => n(b.dmg) - n(a.dmg) || leader(b) - leader(a);
  const hit = (/** @type {T} */ u) => (leader(u) > 0 ? 1 : 0);
  return [...rows].sort((a, b) => hit(b) - hit(a) || byDamage(a, b)).slice(0, max).sort(byDamage);
}

/**
 * A battle's units of one player in the unitStats shape the fold reads ({ uid, ownerUid, dmg, heal, byType }): the sim's
 * lifecycle.js result, taken from the live units.
 * @param {any[]|undefined} units Battle.players[i].units
 * @returns {Array<{ uid: number|null, ownerUid: number|null, dmg: number, heal: number, byType: number[]|null }>}
 */
export function liveUnitDamage(units) {
  const out = [];
  for (const u of units || []) {
    if (!u || !u.stats) continue;
    let o = u.ownerUnit;
    for (let i = 0; o && o.uid == null && i < 8; i++) o = o.ownerUnit;
    out.push({ uid: u.uid ?? null, ownerUid: o && o.uid != null && o !== u ? o.uid : null, dmg: Number(u.stats.dmg) || 0, heal: Number(u.stats.heal) || 0, byType: u.stats.byType || null });
  }
  return out;
}

/**
 * liveUnitDamage's units as b.progress `units` rows [uid, ownerUid, damage, healing, physical, arts, true, elemental]
 * (0 = no uid): one row per piece, the units a piece's battle created in one row, a unit with no piece behind it left out.
 * Each unit is rounded before it is added, as in the battle's result (server/sim/spec.js compactResult): the last report
 * and the settled m.roundDmg give the same numbers.
 * @param {ReturnType<typeof liveUnitDamage>} units
 * @returns {number[][]}
 */
export function packUnitDamage(units) {
  /** @type {Map<string, number[]>} */
  const rows = new Map();
  const n = (/** @type {unknown} */ v) => Math.max(0, Math.round(Number(v) || 0));
  for (const u of units) {
    const uid = u.uid ?? 0;
    const owner = u.ownerUid ?? 0;
    if (!uid && !owner) continue;
    const key = `${uid}:${owner}`;
    let row = rows.get(key);
    if (!row) rows.set(key, (row = [uid, owner, 0, 0, 0, 0, 0, 0]));
    row[2] += n(u.dmg);
    row[3] += n(u.heal);
    if (u.byType) for (let i = 0; i < DAMAGE_TYPES.length; i++) row[4 + i] += n(u.byType[i]);
  }
  return [...rows.values()];
}

/**
 * packUnitDamage's rows as the units foldRoundDamage reads.
 * @param {number[][]} rows
 * @returns {ReturnType<typeof liveUnitDamage>}
 */
export function unpackUnitDamage(rows) {
  return rows.map(([uid, owner, dmg, heal, ...byType]) => ({ uid: uid || null, ownerUid: owner || null, dmg, heal, byType }));
}

/**
 * Sum a battle's unit damage and healing per board chess.
 * @param {Iterable<{ uid: number, kind: string, ownerUid?: number|null }>|undefined} board the player's board pieces
 * @param {Array<{ uid?: number|null, ownerUid?: number|null, dmg?: number, heal?: number, byType?: number[]|null }>|undefined} units the battle's unitStats
 * @returns {number[][]} [chess uid, damage, healing, physical, arts, true, elemental] for every board chess the battle had, most damage first
 */
export function foldRoundDamage(board, units) {
  const byUid = new Map();
  for (const p of board || []) if (p && Number.isInteger(p.uid)) byUid.set(p.uid, p);
  const chessFor = (/** @type {number|null|undefined} */ uid) => {
    let p = byUid.get(uid);
    for (let i = 0; p && p.kind !== 'chess' && i < 4; i++) p = Number.isInteger(p.ownerUid) ? byUid.get(p.ownerUid) : null;
    return p && p.kind === 'chess' ? p : null;
  };
  const sum = new Map();
  for (const u of units || []) {
    if (!u) continue;
    const piece = (Number.isInteger(u.uid) && chessFor(u.uid)) || (Number.isInteger(u.ownerUid) && chessFor(u.ownerUid)) || null;
    if (!piece) continue;
    let row = sum.get(piece.uid);
    if (!row) sum.set(piece.uid, (row = [piece.uid, 0, 0, 0, 0, 0, 0]));
    row[1] += Math.max(0, Number(u.dmg) || 0);
    row[2] += Math.max(0, Number(u.heal) || 0);
    if (Array.isArray(u.byType)) for (let i = 0; i < DAMAGE_TYPES.length; i++) row[3 + i] += Math.max(0, Number(u.byType[i]) || 0);
  }
  return [...sum.values()].map((row) => row.map(Math.round)).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
}
