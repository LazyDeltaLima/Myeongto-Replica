// A ReplacementSkill whose prefab gives owner-side effects as its skill ability's cast starts (`_runActionOnEvent` 2
// ON_CAST_START: BuffToOwner / ActionToOwner — 伺夜 S1 / S2's DP and pack effects, 狡狐 S1's DP) gives them as the attack it
// took over starts, not at that attack's strike: the kit puts them in `onCastStart`, which server/sim/ai.js calls as that
// swing starts (startReplacement; an attack override's swing). The prefab fact is `own` of tools/assets/local-skill-cast.json
// (tools/local-extract/skill_cast.py). Sweep: every pool skill whose row has `own` 2 has an onCastStart in its kit, or an
// entry below that says why not. docs/rules/sim.md 「즉발 스킬의 시전」 (대체 시전의 시작 효과).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle } from '../helpers/battleHarness.js';
import { getDefaultSource } from '../../server/sim/simdata.js';

const ds = getDefaultSource();
const ROWS = JSON.parse(readFileSync(new URL('../../tools/assets/local-skill-cast.json', import.meta.url), 'utf8')).skills;

/** Skills whose ON_CAST_START owner effects the kit need not model, and why. */
const EXCEPT = {
  // rmixer_sk1[mark-cleaner] only finishes rmixer_sk1[trigger-ability-mark], a mark the kit does not keep (no game effect)
  skchr_rmixer_1: 'its start buff only clears an internal mark the kit does not model',
};

/** @param {unknown} row */
const startsOnCast = (row) => {
  const own = /** @type {{ own?: unknown } | undefined} */ (row)?.own;
  return Array.isArray(own) && own.includes(2);
};

test('a ReplacementSkill with ON_CAST_START owner effects gives them in its kit\'s onCastStart (docs/rules/sim.md 「즉발 스킬의 시전」)', () => {
  const seen = new Set();
  for (const id of ds.chessIds()) {
    const raw = ds.rawChess(id);
    for (const s of raw?.skills ?? []) {
      if (!s?.skillId || !startsOnCast(ROWS[s.prefabId ?? s.skillId])) continue;
      if (EXCEPT[s.skillId]) { seen.add(s.skillId); continue; }
      const h = makeBattle({ defs: { chess: { [id]: raw } }, timeLimit: 5, units: [{ chessId: id, row: 2, col: 2, skillIndex: s.index }] });
      const spec = h.unit(1).skill?.spec;
      assert.equal(typeof spec?.onCastStart, 'function',
        `${id} ${s.skillId}: its prefab acts on the skill ability's ON_CAST_START (local-skill-cast.json own 2), so its kit gives those effects in onCastStart — server/sim/ai.js calls it as the attack the cast took over starts (docs/rules/sim.md 「즉발 스킬의 시전」), or list it in EXCEPT with why`);
      seen.add(s.skillId);
    }
  }
  for (const k of ['skchr_vigil_1', 'skchr_vigil_2', 'skchr_vulpis_1', 'skchr_rmixer_1']) assert.ok(seen.has(k), `the sweep reached ${k}`);
  for (const k of Object.keys(EXCEPT)) assert.ok(startsOnCast(ROWS[k]), `${k}: an exception whose row no longer starts on the cast — drop it`);
});
