// The client's words over a unit's head (docs/rules/ui.md 「머리 위 SP·코스트 글자」): 「SP n」 for a ModifySp gift that lands,
// 「Cost n」 for a ModifyCost node with `_forceToDisplayNumber` — never for a natural recovery or a silent node.
// Run: node --test test/sim/head-text.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { makeMatch } from '../match/harness.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';

const TEXAS = 'chess_char_1_08_a', SWIRE = 'chess_char_3_04_a', ARCHETTO = 'chess_char_3_21_a', EXUSIAI = 'chess_char_3_01_a';
const INES = 'chess_char_4_04_a', BAGPIPE = 'chess_char_4_07_a';
const weak = enemyRec({ key: 'e_weak', hp: 1, speed: 0, atk: 0 }), wall = enemyRec({ key: 'e_wall', hp: 1e8, speed: 0, atk: 0 });
const field = (units, enemies = [], opts = {}) => makeBattle({
  defs: { enemies: { e_weak: weak, e_wall: wall } }, timeLimit: 120, autoFinish: false, seed: 1,
  flags: { dpInit: 50, dpPerSec: 0, dpMax: 999 }, units, enemies, ...opts,
});
const texts = (h, kind) => h.eventsOf('text').filter((e) => e[2] === kind);

test('SP: a gift that lands says its amount; recoveries, a full skill, noText and silent gains say nothing', () => {
  const h = field([{ uid: 1, chessId: EXUSIAI, row: 10, col: 4 }]);
  h.step();
  const u = h.b.allyUnits.find((x) => x.uid === 1), sk = u.skill;
  sk.sp = 0; sk.charges = 0;
  const n0 = texts(h, 'sp').length, since = () => texts(h, 'sp').slice(n0).map((e) => [e[1], e[3]]);
  for (const r of ['time', 'attack', 'hurt']) assert.ok(sk.gainSp(1, r) > 0);
  assert.ok(sk.gainSp(1, 'talent', false, { noText: true }) > 0);
  assert.ok(sk.gainSp(1, 'init', true) > 0);
  assert.deepEqual(since(), []);
  sk.gainSp(3, 'talent');
  sk.gainSp(9999, 'item');                       // the amount given, not what fitted
  sk.gainSp(5, 'item');                          // full: nothing landed
  assert.deepEqual(since(), [[u.id, 3], [u.id, 9999]]);
});

test('cost: a charger\'s kill and 伊内丝\'s hits say it, a merchant\'s payment says the minus, 德克萨斯\'s charge_cost nothing', () => {
  const kill = field([{ uid: 1, chessId: BAGPIPE, row: 10, col: 5, dir: 'RIGHT' }], [{ key: 'e_weak', time: 0.5, pos: [10, 6], count: 1 }]);
  const bp = () => kill.b.allyUnits.find((x) => x.uid === 1);
  assert.ok(kill.runUntil(() => kill.b.killed > 0 || texts(kill, 'cost').length > 0, 20), 'she killed it');
  assert.deepEqual(texts(kill, 'cost').map((e) => e.slice(1)), [[bp().id, 'cost', bp().profile.dpOnKill ?? 1]]);

  const pay = field([{ uid: 1, chessId: SWIRE, row: 10, col: 5 }]);
  pay.run(4);
  const sw = pay.b.allyUnits.find((x) => x.uid === 1), paid = texts(pay, 'cost');
  assert.ok(paid.length >= 1 && paid.every((e) => e[1] === sw.id && e[3] === -(sw.profile.merchantCost ?? 3)), JSON.stringify(paid));

  const tex = field([{ uid: 1, chessId: TEXAS, row: 10, col: 5 }], [{ key: 'e_wall', time: 0, pos: [10, 6], count: 1 }]);
  tex.step();
  const tu = tex.b.allyUnits.find((x) => x.uid === 1), dp0 = tex.b.getPlayer(tu.ownerId).dp;
  tu.skill.gainSp(999, 'init', true);
  tex.run(5);
  assert.ok(tex.b.getPlayer(tu.ownerId).dp > dp0, 'the skill gave its cost');
  assert.deepEqual(texts(tex, 'cost'), []);
  assert.equal(tex.eventsOf('fx').some((e) => e[1] === 'dp'), false, 'no stand-in either');
});

test('real match: the client events carry 空弦\'s SP to the attack-recovery snipers (herself) and 伊内丝 S2\'s cost', () => {
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 1 }).start();
  const ps = h.ps('p_0');
  assert.ok(h.drive(() => { if (ps.lp > 0 && ps.lp < 300) ps.lp = 300; return h.m.phase === 'PREP' && h.m.round === 3; }), 'PREP R3');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear();
  ps.hand.fill(null);
  for (const [id, r, c] of [[ARCHETTO, 10, 4], [EXUSIAI, 11, 4], [INES, 9, 7]]) ps.board.set(`${r},${c}`, ps.newPiece('chess', id));
  ps.recompute();
  const spec = buildBattleSpec({ ...h.m._normalOpts(ps), battleId: 'headText', fieldId: 'n:p_0', kind: 'normal', content: h.m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), h.m.ds, { quiet: true });
  const seen = [];
  while (!b.finished && b.time < 90) { b.step(); for (const e of b.drainEvents()) if (e[0] === 'text') seen.push(e); }
  const id = (/** @type {string} */ d) => b.allyUnits.find((u) => u.defId === d)?.id;
  assert.ok(seen.some((e) => e[2] === 'sp' && e[1] === id(ARCHETTO) && e[3] > 0), 'SP over 空弦');
  assert.ok(!seen.some((e) => e[1] === id(EXUSIAI)), '能天使 recovers over time: no gift, no word');
  assert.ok(seen.some((e) => e[2] === 'cost' && e[1] === id(INES) && e[3] > 0), 'Cost over 伊内丝');
});
