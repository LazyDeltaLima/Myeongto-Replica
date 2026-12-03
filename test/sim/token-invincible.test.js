// 无敌 (abnormal flag 5 INVINCIBLE) a summon's own prefab gives it (tools/assets/local-token-abnormal.json `held`): the build
// leaves the flag to the kits (tools/build-data.mjs ABNORMAL_FLAGS), so each such summon is listed here with where the sim
// gives it — docs/rules/sim.md 「치료 금지와 孤立」 (소환물의 무적). A new summon whose prefab holds 无敌 fails the sweep until
// its kit gives it and it is listed.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hasGeneratedData } from '../../server/sim/simdata.js';
import { TOKEN_IDS } from '../../server/sim/content/tokens.js';

const REAL = { skip: !hasGeneratedData() };
const RULE = 'docs/rules/sim.md 「치료 금지와 孤立」 (소환물의 무적)';
const ABN = JSON.parse(readFileSync(new URL('../../tools/assets/local-token-abnormal.json', import.meta.url), 'utf8')).tokens;

/**
 * Every summon whose prefab holds flag 5 in a `held` buff, and how the sim gives it. `persist`: a kit buff with
 * `invulnerable` held from each deployment; `timed`: the prefab's buff ends (a born state the switch removes, a mode's buff)
 * and the kit gives it for that time; `off`: the state is modelled off the field (nothing can reach it).
 */
const INVINCIBLE = {
  token_10017_skadi2_dedant: 'persist — content/tokens.js startCountdown (op-skadi2.js 远古血亲, or the token kit)',
  token_10018_robrta_mach: 'persist — op-robrta.js robrta_mach_invincible',
  token_10027_ironmn_pile1: 'persist — op-ironmn.js ironmn:device (talent 1, every variant)',
  token_10027_ironmn_pile2: 'persist — op-ironmn.js ironmn:device (talent 1, every variant)',
  token_10028_vigil_wolf: 'timed — content/tokens.js WOLF_BORN (vigil_wolf_state_1, the 1 s switch out of Recharge)',
  token_10030_mlyss_wtrman: 'timed — op-mlyss.js MANIFOLD_BORN (mlyss_wtrman_state_1)',
  token_10037_mitm_trshrb: 'timed — op-mitm.js BORN (trshrb_state_1)',
  token_10039_ulpia_block: 'persist — content/tokens.js holdInvincible (op-ulpia.js marker, tokens.js ulpiaMarker)',
  token_10056_angel2_target: 'persist — content/tokens.js holdInvincible (inert deliveryTarget)',
  token_10065_demetr_dmtpos: 'persist — op-demetr.js token:demetr:bond',
  token_10066_closur_ourbase: 'off — its Recharge mode only: op-closur.js 战术点形态 is off the field',
  token_10068_kalts2_mtship: 'persist — op-kalts2.js ANCHOR_KEY (talent 1, every variant)',
  token_10069_mcnist_mcgraf: 'off — its Rush_Begin mode only: op-mcnist.js chargeGraf retreats it for the charge',
  token_10071_aglna2_agairp: 'persist — op-aglna2.js trait:aglna2:marker',
};

test('every summon whose prefab holds 无敌 (flag 5) is given it by the sim — listed with where', () => {
  const flagged = Object.keys(ABN).filter((id) => ABN[id].held.some((b) => b.flags.includes(5))).sort();
  assert.ok(flagged.includes('token_10039_ulpia_block') && flagged.length >= 10, `the extract lists the known ones (${flagged.length})`);
  const missing = flagged.filter((id) => !(id in INVINCIBLE));
  assert.deepEqual(missing, [], `summons whose prefab holds 无敌 with no sim verdict — give it in the kit, list it here (${RULE})`);
  const stale = Object.keys(INVINCIBLE).filter((id) => !flagged.includes(id));
  assert.deepEqual(stale, [], `listed summons whose prefab no longer holds 无敌 (${RULE})`);
});

/** A 乌尔比安 match battle (seats → Match board → BattleSpec → createBattleFromSpec), started. */
async function ulpiaBattle() {
  const ULP = 'chess_char_5_05_a';
  const { makeMatch, give, legalTileFor } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 7 }).start();
  mh.toPrep(3);
  const m = mh.m, ps = mh.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const piece = give(m, ps, ULP, 'hand');
  const at = legalTileFor(m, ps, ULP);
  const r = m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row: at[0], col: at[1] }, dir: 'DOWN' });   // the anchor flies down the board
  assert.ok(r.ok, `his piece on ${at}: ${JSON.stringify(r)}`);
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'inv', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  b.start();
  return { m, b, u: b.allyUnits.find((x) => x.kind === 'op') };
}

/** No damage reaches `t`, a 无视无法选择 hit and a 流失 included; no status of the other side lands. */
function holdsInvincible(b, t, name) {
  assert.ok(t.s.flags.invulnerable, `${name}: 无敌 (${RULE})`);
  const hp = t.hp;
  b.dealDamage(null, t, { amount: 1e6, type: 'true', ignoreSelect: true });
  assert.equal(t.hp, hp, `${name}: a 无视无法选择 hit does nothing`);
  assert.ok(t.alive, `${name}: still up`);
  const foe = b.enemies.find((e) => e.alive) ?? { side: 'enemy' };
  assert.equal(b.applyStatus(t, 'stun', { duration: 2, source: foe }), false, `${name}: no status of the other side`);
}

test('从不混淆的方向 (乌尔比安 S3 marker) and 投递坐标 (新约能天使 S3) hold 无敌 — real match path', REAL, async () => {
  const { m, b, u } = await ulpiaBattle();
  assert.equal(u.def.charId, 'char_4145_ulpia');
  while (b.time < 2) b.step();
  u.skill.gainSp(1000);
  assert.ok(u.skill.activate('manual', { free: true }), 'S3 必须开辟的通路');
  while (!u.mem.anchorHome?.marker && b.time < 12) b.step();
  const marker = u.mem.anchorHome?.marker;
  assert.ok(marker && marker.alive && marker.defId === TOKEN_IDS.ulpiaMarker, 'his S3 left the marker on his tile');
  holdsInvincible(b, marker, '从不混淆的方向');
  // 投递坐标: 新约能天使's kit places it with the token's own kit (summonToken, no kit of its own)
  const coord = b.spawnToken(u, TOKEN_IDS.deliveryTarget, u.tileR, u.tileC + 1) ?? b.spawnToken(u, TOKEN_IDS.deliveryTarget, u.tileR, u.tileC - 1);
  assert.ok(coord, 'the 投递坐标 is placed');
  holdsInvincible(b, coord, '投递坐标');
  // its 不可阻挡 (token_angel2_inv [3, 5]) comes from the data's `abnormal` (tools/build-data.mjs ABNORMAL_FLAGS 3)
  assert.ok(coord.s.flags.noBlock, `投递坐标: blocks nothing — the build reads BLOCK_FREE into \`abnormal\` (${RULE})`);
  assert.equal(b.errors.length, 0, b.errors[0]?.error?.message);
  m.dispose?.();
});
