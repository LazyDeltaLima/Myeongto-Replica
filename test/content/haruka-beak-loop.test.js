// Regression (production, a 规程 solo match): 遥 (char_4202_haruka) S2 幽隙栖萤 deals damage to 3 enemies after each heal
// of hers, and 汲取者之喙 (act3autochess_equip_acarm152) heals its carrier after each damage it deals. On one carrier the
// two call each other, branching 3 ways at every heal; the recursion guard skipped only the frame past its depth, so one
// heal grew a 3^32 tree and held the server (and the player's browser) for an hour. The guard now cuts the whole chain at
// its first trip (battle/hooks.js _enterFrame; docs/rules/sim.md 「훅 사슬 끊기」).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle } from '../helpers/battleHarness.js';

const HARUKA = 'chess_char_6_11_b'; // 规程: 遥 (elite)
const BEAK = 'chess_item_4_14_e_a'; // 规程: 汲取者之喙

test('遥 S2 with 汲取者之喙: one heal resolves at once', () => {
  const h = makeBattle({
    season: 'act3autochess', seed: 1, timeLimit: 60, recordEvents: false, hooks: [],
    units: [{ chessId: HARUKA, items: [BEAK], row: 10, col: 6 }],
    enemies: [0, 1, 2, 3].map((i) => ({ key: 'enemy_9017_achunt', time: 0, pos: [10, 6 + (i % 2)] })),
  });
  h.step(3);
  const u = h.unit(HARUKA);
  assert.equal(u.charId ?? u.def?.charId, 'char_4202_haruka', 'the 规程 chess is 遥');
  assert.equal(u.skill?.id, 'skchr_haruka_2');
  assert.ok(u.skill.activate('test', { free: true }));
  h.step(15);
  assert.ok(u.skill.active, 'S2 runs');
  u.hp = u.s.maxHp * 0.3;
  let hits = 0;
  // past 10 000 hits the test ends S2 itself (its heal hook stops), so the unfixed engine fails here instead of hanging
  h.b.on('damaged', (c) => { if (c.source === u && ++hits > 10000) u.skill.active = false; }, { priority: 1e6 });
  const t0 = Date.now();
  h.b.heal(u, u, 300);
  const ms = Date.now() - t0;
  assert.ok(hits >= 3, `S2 still damages the enemies around her (${hits} hits)`);
  assert.ok(hits <= 3 * 32 * 2 && ms < 1000,
    `${hits} hits in ${ms} ms from one heal — a tripped recursion guard must cut the rest of its chain (battle/hooks.js _enterFrame; docs/rules/sim.md 「훅 사슬 끊기」)`);
  assert.equal(h.b._emitDepth, 0);
});
