// The automatic deployment of 卫戍协议 (docs/rules/sim.md 「자동 배치는 0.2초 패스마다 한 말」): the client's
// `AutoChessBattleTrigger.AutoTrigger` runs `_TryDeployAvailableCharacter` every 0.2 s before the skill operations, over
// `battleChessInsts` in `ChessInst.CompareTo` order (characters before tokens, the lower column first, then the top
// row), and ends the pass at the first piece it deploys. Engine: battle/deploy.js `_autoDeployPass`, `awaitRedeploy`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec, checkInvariants } from '../helpers/battleHarness.js';
import { makeMatch } from '../match/harness.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';

const kill = (b, u) => b.dealDamage(null, u, { amount: 1e9, type: 'true' });
const op = (id) => chessRec({ id, profession: 'WARRIOR', stats: { atk: 0, maxHp: 1000, def: 0, blockCnt: 0, cost: 1, respawnTime: 2 }, skill: null });

test('operators due together come back one per 0.2 s pass, the lower column first, then the top row', () => {
  const ids = ['s_a', 's_b', 's_c'];
  const h = makeBattle({
    defs: { chess: Object.fromEntries(ids.map((id) => [id, op(id)])) },
    // s_a right of the others; s_b below s_c in the same column: the order is s_c, s_b, s_a
    units: [{ chessId: 's_a', row: 9, col: 6 }, { chessId: 's_b', row: 9, col: 4 }, { chessId: 's_c', row: 11, col: 4 }],
    content: 'none', autoFinish: false, timeLimit: 120, flags: { dpInit: 50, dpPerSec: 1, dpMax: 99 },
  });
  h.run(1);
  const b = h.b;
  const back = new Map();
  b.on('deploy', (c) => { if (!c.initial && ids.includes(c.unit.defId)) back.set(c.unit.defId, b.time); });
  for (const id of ids) kill(b, h.unit(id));
  assert.ok(h.runUntil(() => back.size === 3, 6), 'all three come back');
  const [tc, tb, ta] = ['s_c', 's_b', 's_a'].map((id) => back.get(id));
  assert.ok(tc < tb && tb < ta, `one at a time in the board order (s_c ${tc}, s_b ${tb}, s_a ${ta}) — not all in one tick`);
  assert.ok(Math.abs(tb - tc - 0.2) < 1e-6 && Math.abs(ta - tb - 0.2) < 1e-6, 'one pass (0.2 s) apart');
  checkInvariants(b);
});

test('real match: two operators knocked out together never redeploy in the same pass', () => {
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 1 }).start();
  const ps = h.ps('p_0');
  assert.ok(h.drive(() => { if (ps.lp > 0 && ps.lp < 300) ps.lp = 300; return h.m.phase === 'PREP' && h.m.round === 3; }), 'PREP R3');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear();
  ps.hand.fill(null);
  for (const [id, r, c] of [['chess_char_3_12_a', 10, 3], ['chess_char_4_16_a', 11, 4]]) ps.board.set(`${r},${c}`, ps.newPiece('chess', id));
  ps.recompute();
  const spec = buildBattleSpec({ ...h.m._normalOpts(ps), battleId: 'autoDeploy', fieldId: 'n:p_0', kind: 'normal', content: h.m.battleContent });
  const b = createBattleFromSpec(spec, h.m.ds, { quiet: true, recordEvents: false });
  while (!b.finished && b.time < 3) b.step();
  const ops = b.allyUnits.filter((u) => u.kind === 'op');
  assert.equal(ops.length, 2);
  for (const u of ops) assert.ok(u.alive, `${u.defId} is up`);
  for (const ps2 of b.players) ps2.dp = 99;
  const back = [];
  b.on('deploy', (c) => { if (!c.initial && c.unit.kind === 'op') back.push([c.unit.defId, b.time]); });
  for (const u of ops) { kill(b, u); u.respawnAt = b.time; }
  while (!b.finished && back.length < 2 && b.time < 10) b.step();
  assert.equal(back.length, 2, 'both come back');
  assert.equal(back[0][0], 'chess_char_3_12_a', 'the lower column first');
  assert.ok(Math.abs(back[1][1] - back[0][1] - 0.2) < 1e-6, `one pass apart (${back.map((x) => x[1]).join(', ')})`);
});
