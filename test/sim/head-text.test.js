// The client's words over a unit's head (docs/rules/ui.md 「머리 위 SP·코스트 글자」): 「SP n」 for a ModifySp gift that lands,
// 「Cost n」 for a ModifyCost node with `_forceToDisplayNumber` — never for a natural recovery or a silent node.
// 「miss」 for a hit that would have shown a red number and was evaded ('miss') or missed by the attacker's 命中率 ('hitFailed').
// Run: node --test test/sim/head-text.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { makeMatch } from '../match/harness.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';
import { MISS_PRIORITY, rollAttackMiss } from '../../server/sim/damage.js';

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

const FLAMETAIL = 'chess_char_4_19_a';
const words = (h) => h.eventsOf('text').filter((e) => e[2] === 'miss' || e[2] === 'hitFailed').map((e) => e.slice(1));

test('miss: only an evaded hit that would have been red says it, and the calculation behind it draws no random number', () => {
  const run = (/** @type {number} */ taken, /** @type {object} */ dmg = {}) => {
    const h = field([{ uid: 1, chessId: EXUSIAI, row: 10, col: 4 }], [{ key: 'e_wall', time: 0, pos: [3, 10], count: 1 }]);
    h.step();
    const u = h.unit(1), e = h.b.enemies[0];
    h.b.addBuff(e, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dmgTakenMul: taken } });
    let draws = 0;
    const rng = h.b.rng;
    h.b.rng = Object.assign(() => { draws++; return rng(); }, rng);
    const lost = h.b.dealDamage(u, e, { amount: 1000, type: 'phys', ...dmg });
    assert.equal(lost, 0, 'evaded');
    return { out: words(h), id: e.id, draws };
  };
  const plain = run(1), crit = run(1.6);
  assert.deepEqual(plain.out, [], 'an ordinary hit evaded: no word');
  assert.deepEqual(crit.out, [[crit.id, 'miss']]);
  assert.equal(crit.draws, plain.draws);
  const forced = run(1, { tags: ['snipe'] });
  assert.deepEqual(forced.out, [[forced.id, 'miss']], 'a forced number too');
});

test('miss: an attack its 命中率 fails says it in the other colour, an invulnerable target nothing', () => {
  const run = (/** @type {object} */ buff) => {
    const h = field([{ uid: 1, chessId: EXUSIAI, row: 10, col: 4 }], [{ key: 'e_wall', time: 0, pos: [3, 10], count: 1 }]);
    h.step();
    const u = h.unit(1), e = h.b.enemies[0], rolls = new WeakMap();
    h.b.addBuff(u, { key: 'test:state', persist: true, ...buff });
    h.b.on('hit', (c) => { if (rollAttackMiss(h.b, rolls, c, () => 1)) c.stopPropagation = true; }, { priority: MISS_PRIORITY });
    h.b.dealDamage(e, u, { amount: 1000, type: 'phys', isAttack: true, attackId: 'a1' });
    return { out: words(h), id: u.id };
  };
  const red = run({ mods: { dmgTakenMul: 1.6 } });
  assert.deepEqual(red.out, [[red.id, 'hitFailed']]);
  assert.deepEqual(run({ mods: { dmgTakenMul: 1 } }).out, []);
  assert.deepEqual(run({ mods: { dmgTakenMul: 1.6 }, flags: { invulnerable: true } }).out, []);
});

test('miss: a kit\'s own evade names its reason through damage.js evadeHit, the one place besides the engine that shows a dodge', () => {
  const dir = new URL('../../server/sim/content/', import.meta.url);
  const own = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.js') && /fx\('dodge'/.test(fs.readFileSync(new URL(f, dir), 'utf8')));
  assert.deepEqual(own, [], 'an evade written by hand shows no 「miss」: call evadeHit (docs/rules/ui.md 「머리 위 SP·코스트 글자」)');
  const h = field([{ uid: 1, chessId: FLAMETAIL, row: 10, col: 4, skillIndex: 0 }], [{ key: 'e_wall', time: 0, pos: [3, 10], count: 1 }]);
  h.step();
  const u = h.unit(1), e = h.b.enemies[0];
  h.b.addBuff(u, { key: 'flamtl:evade', persist: true });
  h.b.addBuff(u, { key: 'test:fragile', persist: true, mods: { dmgTakenMul: 2 } });
  assert.equal(h.b.dealDamage(e, u, { amount: 1000, type: 'phys', isAttack: true }), 0, 'S1 evades the next physical attack');
  assert.deepEqual(words(h), [[u.id, 'miss']]);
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
  // every enemy evades half the physical hits and takes 1.6 × damage: a red number or a 「miss」
  b.on('enemySpawn', (/** @type {any} */ { enemy }) => { b.addBuff(enemy, { key: 'test:evade', persist: true, mods: { dodgePhys: 0.5, dmgTakenMul: 1.6 } }); });
  while (!b.finished && b.time < 90) { b.step(); for (const e of b.drainEvents()) if (e[0] === 'text') seen.push(e); }
  const id = (/** @type {string} */ d) => b.allyUnits.find((u) => u.defId === d)?.id;
  assert.ok(seen.some((e) => e[2] === 'sp' && e[1] === id(ARCHETTO) && e[3] > 0), 'SP over 空弦');
  assert.ok(!seen.some((e) => e[1] === id(EXUSIAI)), '能天使 recovers over time: no gift, no word');
  assert.ok(seen.some((e) => e[2] === 'cost' && e[1] === id(INES) && e[3] > 0), 'Cost over 伊内丝');
  assert.ok(seen.some((e) => e[2] === 'miss' && b.units.find((u) => u.id === e[1])?.side !== 'ally'), 'miss over an enemy');
});
