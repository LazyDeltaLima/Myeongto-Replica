// Friendly selectors and the entity category TRAP_OR_ITEM (docs/rules/sim.md 「치료 금지와 孤立」, 고무 bullet): the official
// target check tests a selector's `targetCategory` mask against the unit's category before anything else, and nearly every
// friendly selector (heals, auras, buffs) takes 1 DEFAULT only — a summon of category 2 (tokens.json `trapCategory`, the
// engine flag of the same name) is no heal / buff / aura target, unless the selector's mask holds 2 (维娜·维多利亚's
// 诸王的叹息: Battle.allySelectable `trapCategory`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec, checkInvariants } from '../helpers/battleHarness.js';
import { COLS } from '../../server/sim/constants.js';

/** '타자기' (酒神's summon): category 2 in its data, no 禁疗 / 孤立 of its own. */
const TYPEWRITER = 'token_10054_phatm2_encdool';
const WHY = 'docs/rules/sim.md 「치료 금지와 孤立」 고무 불릿: a friendly selector of targetCategory 1 refuses a TRAP_OR_ITEM unit (Battle.allySelectable)';
const guard = (id) => chessRec({ id, skill: null, stats: { maxHp: 5000, atk: 0 } });
const medic = (id, sub) => chessRec({ id, profession: 'MEDIC', subProfessionId: sub, dmgType: 'heal', attackKind: 'heal', stats: { atk: 200 }, rangeGrid: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [-1, 0], [-1, 1], [-1, 2]], skill: null });
const done = (h) => { checkInvariants(h.b); assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0])); };

/** A medic of `sub` at (10, 3), a guard at (10, 4), '타자기' (its data) at (11, 4) — both in the medic's range. */
function field(sub) {
  const h = makeBattle({
    seed: 5, autoFinish: false, timeLimit: 200, content: 'none',
    defs: { chess: { t_medic: medic('t_medic', sub), t_a: guard('t_a') } },
    units: [{ chessId: 't_medic', row: 10, col: 3 }, { chessId: 't_a', row: 10, col: 4 }],
  });
  h.step();
  const m = h.unit('t_medic'), a = h.unit('t_a');
  const t = h.b.spawnToken(m, TYPEWRITER, 11, 4, { anySource: true });
  assert.ok(t && t.alive && t.s.flags.trapCategory === true, `'타자기' holds trapCategory from its data (tools/build-data.mjs tokenCategory)`);
  assert.ok(!t.s.flags.noHeal && !t.s.flags.isolated, `'타자기' has no 禁疗 / 孤立 of its own: only its category keeps the heal off`);
  return { h, m, a, t };
}

test('the selection helpers refuse a TRAP_OR_ITEM ally, a selector that takes category 2 (`trapCategory`) takes it, the selector\'s owner is never refused', () => {
  const { h, m, a, t } = field('physician');
  const b = h.b;
  assert.ok(!b.allySelectable(t, m), WHY);
  assert.ok(!b.allySelectable(t, m, { ignoreAllyTargetFree: true }), `${WHY} — ahead of ignoreAllyTargetFree`);
  assert.ok(b.allySelectable(t, m, { trapCategory: true }), 'a selector whose targetCategory holds 2 takes it');
  assert.ok(b.allySelectable(t, t), 'the unit itself');
  assert.ok(b.allySelectable(a, m));
  assert.ok(!b.alliesFor(m).includes(t) && b.alliesFor(m, null, { trapCategory: true }).includes(t), `alliesFor: ${WHY}`);
  assert.ok(!b.alliesInGrid(m).includes(t) && b.alliesInGrid(m, { trapCategory: true }).includes(t) && b.alliesInGrid(m).includes(a), `alliesInGrid: ${WHY}`);
  t.hp = t.s.maxHp * 0.2; a.hp = 4900;
  assert.deepEqual(b.injuredAlliesInKeys(m.rangeKeys, m).map((x) => x.defId), ['t_a'], `injuredAlliesInKeys: ${WHY}`);
  assert.ok(b.injuredAlliesInKeys(m.rangeKeys, m, false, { trapCategory: true }).includes(t));
  done(h);
});

test('a medic (医师) and a chain healer (链愈师) heal the injured guard, never the lower injured TRAP_OR_ITEM summon', () => {
  for (const sub of ['physician', 'chainhealer']) {
    const { h, a, t } = field(sub);
    t.hp = t.s.maxHp * 0.1; a.hp = 4000;
    const tHp = t.hp;
    h.run(3.1);
    assert.equal(t.hp, tHp, `${sub}: no heal on '타자기' — ${WHY}`);
    assert.ok(a.hp > 4000, `${sub}: the guard is healed`);
    done(h);
  }
});

test('维娜·维多利亚 诸王的叹息 (siege2_t_1, targetCategory 3) reaches a TRAP_OR_ITEM summon of her talent area', () => {
  const h = makeBattle({ seed: 5, autoFinish: false, timeLimit: 200, units: [{ chessId: 'chess_char_6_07_a', row: 10, col: 4 }] });
  h.step();
  const v = h.unit('chess_char_6_07_a');
  const t = h.b.spawnToken(v, TYPEWRITER, 11, 4, { anySource: true });
  assert.ok(t && t.alive && t.s.flags.trapCategory);
  h.run(0.6);
  assert.ok(t.findBuff('siege2:sigh'), '诸王的叹息 on the category-2 summon: its selector takes TRAP_OR_ITEM (docs/rules/sim.md 「치료 금지와 孤立」)');
  assert.ok(v.findBuff('siege2:kings'), 'and she counts it');
  done(h);
});

test('real match path (Match board → buildBattleSpec → createBattleFromSpec): 사일런스 heals the guard, not the injured \'타자기\'', async () => {
  const { hasGeneratedData } = await import('../../server/sim/simdata.js');
  if (!hasGeneratedData()) return;
  const { makeMatch } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 3 }).start();
  h.toPrep(3);
  const m = h.m, ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.shop.level = 5; ps.recompute();
  const place = (id, row, col) => {
    const piece = ps.acquireChess(id, { source: 'buy' });
    assert.ok(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row, col }, dir: 'RIGHT' }).ok, `place ${id}`);
  };
  place('chess_char_2_02_a', 10, 3);
  place('chess_char_1_02_a', 10, 4);
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'cat2', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  b.start();
  while (b.time < 1.5) b.step();   // (the board deploys one by one)
  const s = b.allyUnits.find((x) => x.defId === 'chess_char_2_02_a');
  const g = b.allyUnits.find((x) => x.defId === 'chess_char_1_02_a');
  assert.ok(s && s.alive && g && g.alive, '사일런스 and the guard on the field');
  const t = b.spawnToken(s, TYPEWRITER, 11, 4, { anySource: true });
  assert.ok(t && t.alive && t.s.flags.trapCategory === true, "'타자기' holds trapCategory");
  for (const x of [t, g]) assert.ok(s.rangeKeySet.has(x.tileR * COLS + x.tileC), `${x.defId} in 사일런스's range`);
  t.hp = t.s.maxHp * 0.1; g.hp = g.s.maxHp * 0.8;
  const tHp = t.hp, gHp = g.hp;
  const end = b.time + 4;
  while (b.time < end) b.step();
  assert.equal(t.hp, tHp, `no heal on '타자기' on the real path — ${WHY}`);
  assert.ok(g.hp > gHp, 'the guard is healed');
  assert.equal(b.errors.length, 0);
  m.dispose?.();
});
