// test/match/ascension-relics-board.js — what the tests of the 临界 relics on the holder's operators share: a prep with a
// board, the battle a match builds from it, and the relic's buff on each operator.
import assert from 'node:assert/strict';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';
import { DataSource } from '../../server/sim/simdata.js';
import { DATA, makeMatch, give, legalTileFor } from './harness.js';

const ASC = { difficulty: 'ABYSS', ruleset: 'ascension', ascension: 1, clientCombat: true, seed: 7 };
export const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${what}: ${a}, not ${b}`);
export const hold = (ps, ...ids) => { ps.relics = ids.map((id) => ({ id, round: 4 })); };
export const battleOf = (spec) => createBattleFromSpec(JSON.parse(JSON.stringify(spec)), new DataSource(DATA, null), { recordEvents: false, quiet: true });
export const normalSpec = (m, ps, o = {}) => buildBattleSpec({ battleId: 'x', ...m._normalOpts(ps), ...o, data: m.ds });
export const opsOf = (b, ps) => b.allyUnits.filter((u) => u.kind === 'op' && u.ownerId === ps.playerId);
export const melee = (u) => u.def.position === 'MELEE', ranged = (u) => !melee(u), everyone = () => true;

/** What each of the holder's operators carries of the relic, null for none. */
export const modsOf = (b, ps, id) => opsOf(b, ps).map((u) => u.buffs.find((x) => x.key === `relic:${id}`)?.mods ?? null);
/** What each carries in the buff the relics share for the operator's own numbers, null for none. */
export const ownOf = (b, ps) => opsOf(b, ps).map((u) => u.buffs.find((x) => x.key === 'relic:own')?.mods ?? null);

/** Round 4's prep with two snipers, two other ranged and three melee operators on the board. */
export function atPrep(o = {}) {
  const h = makeMatch({ ...ASC, mode: 'solo', ...o }).start();
  h.toPrep(4);
  const all = Object.values(DATA.chess).filter((x) => x.visible && !x.isGolden && !x.isDiy);
  for (const p of h.m.alivePlayers()) {
    Object.assign(p, { personalChoice: null, bounties: [], enemyCards: [], lp: 400 });
    if (p.isBot) continue;
    const picks = [...all.filter((c) => c.profession === 'SNIPER').slice(0, 2),
      ...all.filter((c) => c.position === 'RANGED' && c.profession !== 'SNIPER').slice(0, 2), ...all.filter((c) => c.position === 'MELEE').slice(0, 3)];
    for (const c of picks) give(h.m, p, c.chessId, 'board', legalTileFor(h.m, p, c.chessId));
  }
  return { h, m: h.m, ps: h.m.alivePlayers()[0] };
}
