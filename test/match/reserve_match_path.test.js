// test/match/reserve_match_path.test.js — the real match path for 左乐 (char_4121_zuole, a 自选 pick) and the 补位
// stand-ins Pith, Stormeye, Misery and 领主·Sharp: the piece reaches the board through the Match (seats[].diy /
// seats[].notOwned → shop piece → g.move), the battle is built from the match's own round (buildBattleSpec → wire →
// createBattleFromSpec, what a player's browser runs) and the unit must show its own kit at work — a kit-only damage tag,
// buff or effect — so a kit that is not dispatched, or a piece that never fights, fails. The kits' numbers are pinned by
// test/content/op_zuole.test.js and standin_*.test.js; nothing here depends on tick counts or damage totals.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';
import { hasGeneratedData } from '../../server/sim/simdata.js';
import { makeMatch, give } from './harness.js';

const REAL = { skip: !hasGeneratedData() };
/** The tier-6 自选 slot 左乐 is picked into. */
const DIY_SLOT = 'chess_char_6_diy1_a';

/**
 * A solo match brought to round 3's prep on m04 with an empty board, one piece of `chessId` moved to (row, col) facing
 * right, and the battle of that round run to its end from the match's spec. `seat` adds the lobby's diy / notOwned.
 * @returns the fielded unit and what it did in the battle
 */
function fight(seat, chessId, [row, col]) {
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true, ...seat }];
  const h = makeMatch({ mode: 'solo', seats, seed: 11 }).start();
  h.toPrep(3);
  h.setStage('act2autochess_m04');
  const m = h.m;
  const ps = h.ps('p_0');
  for (const p of [...ps.board.values()]) ps.returnCopies(p);
  ps.board.clear();
  ps.recompute();
  let piece;
  if (seat.diy) {
    ps.initDiyStock(new Set());
    piece = ps.acquireChess(chessId, { source: 'buy' });
  } else {
    piece = give(m, ps, chessId);
  }
  assert.ok(piece, `a piece of ${chessId}`);
  assert.deepEqual(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row, col }, dir: 'RIGHT' }), { ok: true });
  h.invariants();

  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'rm', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds, { quiet: true });
  const tags = new Map();
  const buffs = new Set();
  const effects = [];
  let casts = 0;
  const unit = () => b.allyUnits.find((u) => u.uid === piece.uid);
  b.on('skillStart', (c) => { if (c.unit === unit()) casts++; });
  b.on('damaged', (c) => {
    if (c.source !== unit()) return;
    for (const t of c.dmg?.tags ?? []) tags.set(t, (tags.get(t) ?? 0) + 1);
  });
  b.start();
  for (let n = 0; !b.finished && n < 30 * 200; n++) {
    b.step();
    for (const e of b.drainEvents()) if (e[0] === 'fx' && e[4]?.id === unit()?.id) effects.push(e[4].skill ?? e[1]);
    for (const bf of unit()?.buffs ?? []) buffs.add(bf.key);
  }
  assert.ok(b.finished, 'the battle ended');
  assert.equal(b.errors.length, 0, JSON.stringify(b.errors[0]));
  const u = unit();
  assert.ok(u, 'the piece is in the battle');
  assert.ok(u.stats.attacks > 0 && u.stats.dmg > 0, `${u.def.charId} fought: ${JSON.stringify(u.stats)}`);
  assert.equal(u.kit.generic ?? false, false, `${u.def.charId} runs its own kit`);
  const out = { u, casts, tags, buffs, effects, input: spec.players[0].units.find((x) => x.uid === piece.uid) };
  h.m.dispose();
  return out;
}

/** A 补位 stand-in: the player does not own the chess, so the elite piece fields the stand-in's body and kit. */
function standIn(charId, eliteId, at) {
  const r = fight({ notOwned: [eliteId.replace(/_b$/, '_a')] }, eliteId, at);
  assert.equal(r.input.standIn, true, 'the match marks the unit as a stand-in');
  assert.equal(r.u.def.charId, charId);
  assert.ok(r.u.def.standInFor && r.u.def.standInFor !== charId);
  return r;
}

test('左乐 (自选 slot): S3 casts in a match battle, with its slashes, barrier and the 坚忍 talent', REAL, () => {
  const diy = { [DIY_SLOT]: { charId: 'char_4121_zuole', skillIndex: 2, uniEquipId: null } };
  const r = fight({ diy }, DIY_SLOT, [9, 5]);
  assert.equal(r.u.def.charId, 'char_4121_zuole');
  assert.ok(r.casts > 0, 'the skill cast');
  assert.ok(r.effects.includes('zuole:slash'), 'S3 slashes');
  assert.ok(r.buffs.has('skill:zuole:barrier3'), 'S3 barrier');
  assert.ok(r.buffs.has('talent:zuole:berserk'), '秉烛照影');
});

test('Pith (补位 for 烛煌): S3 burst and both talents in a match battle', REAL, () => {
  const r = standIn('char_612_accast', 'chess_char_5_03_b', [12, 3]);
  assert.ok(r.casts > 0, 'the skill cast');
  assert.ok((r.tags.get('accast:aoe') ?? 0) > 0, 'S3 burst at the cast');
  assert.ok(r.buffs.has('talent:accast:res') && r.buffs.has('talent:accast'), 'talents');
});

test('Stormeye (补位 for 百炼嘉维尔): S3 casts and its extra damage instance lands in a match battle', REAL, () => {
  const r = standIn('char_611_acnipe', 'chess_char_5_18_b', [9, 4]);
  assert.ok(r.casts > 0, 'the skill cast');
  assert.ok((r.tags.get('acnipe:extra') ?? 0) > 0, 'S3 [extra]');
});

test('Misery (补位 for 山): 空间的归依 bursts at her deployment in a match battle', REAL, () => {
  const r = standIn('char_615_acspec', 'chess_char_5_17_b', [9, 5]);
  assert.ok((r.tags.get('acspec:burst') ?? 0) > 0, 'S3 blow');
  assert.ok(r.buffs.has('acspec:module'), 'EXE-X: no ally beside her');
});

test('领主·Sharp (补位 for 玛恩纳): S1, talent 1 and the LOR-X life loss in a match battle', REAL, () => {
  const r = standIn('char_617_sharp2', 'chess_char_5_19_b', [12, 3]);
  assert.ok(r.casts > 0, 'the skill cast');
  assert.ok((r.tags.get('sharp2:lorx') ?? 0) > 0, 'LOR-X');
  assert.ok(r.buffs.has('sharp2:t1'), '无声之锋');
});
