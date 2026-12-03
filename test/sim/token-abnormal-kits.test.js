// The abnormal flags a summon's own prefab holds (tools/assets/local-token-abnormal.json `held`) that the build leaves to the
// kits (tools/build-data.mjs ABNORMAL_FLAGS): 不死 (6 UNDEADABLE), 强制缴械 (18 FORCE_DISARMED) and 元素免疫 (21
// ELEMENT_FREE_ALL). Each summon holding one is listed here with where the sim gives it — docs/rules/sim.md 「치료 금지와
// 孤立」 (소환물의 다른 상시 플래그). A new summon whose prefab holds one fails the sweep until its kit gives it and it is listed.
// 无敌 (5) has its own list (token-invincible.test.js); 禁疗 (7), 孤立 (15) and 不可阻挡 (3) the build reads into `abnormal`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const RULE = 'docs/rules/sim.md 「치료 금지와 孤立」 (소환물의 다른 상시 플래그)';
const ABN = JSON.parse(readFileSync(new URL('../../tools/assets/local-token-abnormal.json', import.meta.url), 'utf8')).tokens;

/**
 * Summon → how the sim gives the flag. `timed`: the prefab's buff ends (a born state the switch removes) and the kit gives it
 * for that time; `off`: the state is modelled off the field (nothing can reach it); `persist`: a kit rule held from each
 * deployment.
 */
const BORN_UNDEAD = '1 s born state with 无敌 + 不可选中: only a 流失 passes, and none takes a summon to 0 within it';
const KITS = {
  6: {
    token_10028_vigil_wolf: `timed — content/tokens.js WOLF_BORN (vigil_wolf_state_1): ${BORN_UNDEAD}`,
    token_10030_mlyss_wtrman: `timed — op-mlyss.js MANIFOLD_BORN (mlyss_wtrman_state_1): ${BORN_UNDEAD}`,
    token_10037_mitm_trshrb: `timed — op-mitm.js BORN (trshrb_state_1): ${BORN_UNDEAD}`,
    token_10066_closur_ourbase: 'off — its Recharge mode only: op-closur.js 战术点形态 is off the field',
  },
  18: {
    token_10028_vigil_wolf: 'timed — content/tokens.js WOLF_BORN: `disarm`',
    token_10030_mlyss_wtrman: 'timed — op-mlyss.js MANIFOLD_BORN: `disarm`',
    token_10037_mitm_trshrb: 'timed — op-mitm.js BORN: `disarm`',
    token_10066_closur_ourbase: 'off — its Recharge mode only: op-closur.js 战术点形态 is off the field',
  },
  21: {
    token_10027_ironmn_pile3: "persist — op-ironmn.js 铁钳号·原型机: its 'elementHit' handler cancels every element hit (元素免疫)",
  },
};

for (const [flag, listed] of Object.entries(KITS)) {
  test(`every summon whose prefab holds abnormal flag ${flag} is given it by its kit — listed with where`, () => {
    const flagged = Object.keys(ABN).filter((id) => ABN[id].held.some((b) => b.flags.includes(+flag))).sort();
    assert.ok(flagged.length > 0 && flagged.includes(Object.keys(listed)[0]), `the extract lists the known ones (${flagged.length})`);
    const missing = flagged.filter((id) => !(id in listed));
    assert.deepEqual(missing, [], `summons whose prefab holds flag ${flag} with no sim verdict — give it in the kit, list it here (${RULE})`);
    const stale = Object.keys(listed).filter((id) => !flagged.includes(id));
    assert.deepEqual(stale, [], `listed summons whose prefab no longer holds flag ${flag} (${RULE})`);
  });
}
