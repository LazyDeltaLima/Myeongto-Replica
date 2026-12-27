// The client's words over a unit's head (docs/rules/ui.md 「머리 위 SP·코스트 글자」): 「SP n」 for a ModifySp gift that lands,
// 「Cost n」 for a ModifyCost node with `_forceToDisplayNumber` — never for a natural recovery or a silent node.
// 「miss」 for a hit that would have shown a red number and was evaded ('miss') or missed by the attacker's 命中率 ('hitFailed').
// 「block」 ('blk') for a forced number a BlockDamage took whole.
// Run: node --test test/sim/head-text.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { makeMatch, clearPieces, specOf, battleOf } from '../match/harness.js';
import { MISS_PRIORITY, rollAttackMiss, cancelHit } from '../../server/sim/damage.js';

const TEXAS = 'chess_char_1_08_a', SWIRE = 'chess_char_3_04_a', ARCHETTO = 'chess_char_3_21_a', EXUSIAI = 'chess_char_3_01_a';
const INES = 'chess_char_4_04_a', BAGPIPE = 'chess_char_4_07_a';
const weak = enemyRec({ key: 'e_weak', hp: 1, speed: 0, atk: 0 }), wall = enemyRec({ key: 'e_wall', hp: 1e8, speed: 0, atk: 0 });
const field = (units, enemies = [], opts = {}) => makeBattle({
  defs: { enemies: { e_weak: weak, e_wall: wall } }, timeLimit: 120, autoFinish: false, seed: 1,
  flags: { dpInit: 50, dpPerSec: 0, dpMax: 999 }, units, enemies, ...opts,
});
/** A hit of `n` whose source has an ATK of `n` in the client's eyes (its expected damage: damage.js expectedOf). */
const expecting = (n) => ({ amount: n, expect: { atk: n } });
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
    const lost = h.b.dealDamage(u, e, { ...expecting(1000), type: 'phys', ...dmg });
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

test('miss: an attack its 命中率 fails says it in the other colour, an invulnerable target no word', () => {
  const run = (/** @type {object} */ buff) => {
    const h = field([{ uid: 1, chessId: EXUSIAI, row: 10, col: 4 }], [{ key: 'e_wall', time: 0, pos: [3, 10], count: 1 }]);
    h.step();
    const u = h.unit(1), e = h.b.enemies[0], rolls = new WeakMap();
    h.b.addBuff(u, { key: 'test:state', persist: true, ...buff });
    h.b.on('hit', (c) => { if (rollAttackMiss(h.b, rolls, c, () => 1)) c.stopPropagation = true; }, { priority: MISS_PRIORITY });
    h.b.dealDamage(e, u, { ...expecting(1000), type: 'phys', isAttack: true, attackId: 'a1' });
    return { out: words(h), id: u.id };
  };
  const red = run({ mods: { dmgTakenMul: 1.6 } });
  assert.deepEqual(red.out, [[red.id, 'hitFailed']]);
  assert.deepEqual(run({ mods: { dmgTakenMul: 1 } }).out, []);
  assert.deepEqual(run({ mods: { dmgTakenMul: 1.6 }, flags: { invulnerable: true } }).out, []);
});

test('miss: a kit\'s own evade names its reason through damage.js evadeHit, the one place besides the engine that shows a dodge and sends the `dodge` hook', () => {
  const dir = new URL('../../server/sim/content/', import.meta.url);
  const own = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.js') && /(?:fx|emit)\('dodge'/.test(fs.readFileSync(new URL(f, dir), 'utf8')));
  assert.deepEqual(own, [], 'an evade written by hand shows no 「miss」, or its `dodge` hook comes twice: call evadeHit (docs/rules/ui.md 「머리 위 SP·코스트 글자」)');
  const h = field([{ uid: 1, chessId: FLAMETAIL, row: 10, col: 4, skillIndex: 0 }], [{ key: 'e_wall', time: 0, pos: [3, 10], count: 1 }]);
  h.step();
  const u = h.unit(1), e = h.b.enemies[0];
  h.b.addBuff(u, { key: 'flamtl:evade', persist: true });
  h.b.addBuff(u, { key: 'test:fragile', persist: true, mods: { dmgTakenMul: 2 } });
  assert.equal(h.b.dealDamage(e, u, { ...expecting(1000), type: 'phys', isAttack: true }), 0, 'S1 evades the next physical attack');
  assert.deepEqual(words(h), [[u.id, 'miss']]);
});

const blocks = (h) => h.eventsOf('blk').map((e) => e.slice(1));
const parries = (h) => h.eventsOf('fx').filter((e) => e[1] === 'parry').map((e) => [e[4].id, e[4].buff]);
const FORCED = ['snipe'];   // local-hud.js damageNumberFlag 2: the client's FORCE_TO_DISPLAY_CRITICAL_NUMBER

test('block: a BlockDamage of a kit or an enemy plays its effect at every block, and says it only for a forced number', () => {
  const op = (chessId, extra = {}) => ({ uid: 1, chessId, row: 10, col: 4, ...extra }), pick = (charId, skillIndex) => ({ uid: 1, diy: { slot: 'chess_char_6_diy1_a', charId, skillIndex, uniEquipId: null }, row: 10, col: 4 });
  /** @type {[string, object, string, string, (h: any, u: any, e: any) => void][]} the unit, the blocker's side, its buff key, what readies the block */
  const cases = [
    ['星熊', op('chess_char_4_17_a'), 'ally', 'hsguma:block', (h) => { h.b.rng.chance = () => true; }],
    ['雷蛇 S1', op('chess_char_1_20_a', { skillIndex: 0 }), 'ally', 'liskam:block', (h, u) => h.b.addBuff(u, { key: 'liskam:block', persist: true })],
    ['薇薇安娜', pick('char_4098_vvana', 0), 'ally', 'talent:vvana:shield', (h, u) => h.b.addBuff(u, { key: 'talent:vvana:shield', data: { n: 1 }, persist: true })],
    ['an enemy hit shield', op(EXUSIAI), 'enemy', 'ab:hitShield', (h, u, e) => { e.mem.ab.hitShield = 1; }],
  ];
  for (const [name, unit, side, key, ready] of cases) {
    for (const [tags, says] of [[[], false], [FORCED, true]]) {
      const h = field([unit], [{ key: side === 'enemy' ? 'enemy_1249_lysdb_2' : 'e_wall', time: 0, pos: [3, 10], count: 1 }]);
      h.step();
      const u = h.unit(1), e = h.b.enemies[0], [from, to] = side === 'enemy' ? [u, e] : [e, u];
      if (name === '雷蛇 S1') assert.equal(u.skill.id, 'skchr_liskam_1');
      ready(h, u, e);
      h.b.addBuff(to, { key: 'test:fragile', persist: true, mods: { dmgTakenMul: 1.6 } });
      const n0 = blocks(h).length, p0 = parries(h).length;
      assert.equal(h.b.dealDamage(from, to, { ...expecting(5000), type: 'phys', isAttack: true, tags }), 0, `${name}: blocked`);
      assert.deepEqual(parries(h).slice(p0), [[to.id, key]], `${name}: common_buff_parry_01`);
      const said = blocks(h).slice(n0);
      assert.deepEqual(said.map((x) => [x[0], x[2]]), says ? [[to.id, 0]] : [], `${name}: ${says ? 'forced' : 'a critical hit: BlockDamage leaves its value 0'}`);
      assert.deepEqual(words(h), []);
    }
  }
});

test('block: a critical number is judged on what a shield leaves of the hit', () => {
  const run = (/** @type {number} */ shield, tags = []) => {
    const h = field([{ uid: 1, chessId: EXUSIAI, row: 10, col: 4 }], [{ key: 'e_wall', time: 0, pos: [3, 10], count: 1 }]);
    h.step();
    const u = h.unit(1), e = h.b.enemies[0];
    h.b.addBuff(e, { key: 'test:shield', persist: true, shield, mods: { dmgTakenMul: 2 } });
    h.b.dealDamage(u, e, { ...expecting(1000), type: 'true', tags });   // 2000 on an expected 1000
    return { blk: blocks(h).map((x) => x.slice(1)), dmg: h.eventsOf('dmg').map((x) => [x[2], x[4]]) };
  };
  assert.deepEqual(run(400), { blk: [], dmg: [[1600, 1]] });
  assert.deepEqual(run(600), { blk: [], dmg: [[1400, 0]] }, 'under 1.5 × the expected damage once the shield took its part');
  assert.deepEqual(run(600, FORCED), { blk: [], dmg: [[1400, 2]] });
  assert.deepEqual(run(5000), { blk: [], dmg: [] });
  assert.deepEqual(run(5000, FORCED), { blk: [[2000, 0]], dmg: [] });
});

test('频次: a critical hit on a hit-count unit shows its calculated value, though it costs 1 HP (PropLikeEnemy.DoApplyModifier comes after the UI event)', () => {
  const run = (/** @type {Record<string, unknown>} */ hit, mul = 1.6, flags = { hitCount: true }, extra = {}) => {
    const h = field([{ uid: 1, chessId: EXUSIAI, row: 10, col: 4 }], [{ key: 'e_wall', time: 0, pos: [3, 10], count: 1 }]);
    h.step();
    const u = h.unit(1), e = h.b.enemies[0], hp = e.hp;
    h.b.addBuff(e, { key: 'test:counted', persist: true, flags, mods: { dmgTakenMul: mul }, ...extra });
    h.b.dealDamage(u, e, { ...expecting(1000), type: 'true', ...hit });
    const own = (/** @type {any[]} */ x) => x[1] === e.id;
    return { lost: hp - e.hp, num: h.eventsOf('num').filter(own).map((x) => x.slice(2)), dmg: h.eventsOf('dmg').filter(own).map((x) => [x[2], x[4]]) };
  };
  assert.deepEqual(run({}), { lost: 1, num: [[1600, 1]], dmg: [[1, 0]] });
  assert.deepEqual(run({}, 1.4), { lost: 1, num: [], dmg: [[1, 0]] }, 'below 1.5 ×: no number');
  assert.deepEqual(run({ tags: FORCED }, 1), { lost: 1, num: [[1000, 2]], dmg: [[1, 0]] }, 'forced');
  assert.deepEqual(run({ type: 'phys' }, 1.6, { hitCountArts: true }), { lost: 0, num: [[1600, 1]], dmg: [] }, 'a refused type: no HP, the number still');
  // a real one (青铜镜) under 能天使's own attacks
  const h = field([{ uid: 1, chessId: EXUSIAI, row: 10, col: 4, dir: 'RIGHT' }], [{ key: 'enemy_1200_msfjin', time: 0, pos: [10, 6], count: 1 }]);
  h.b.on('enemySpawn', (/** @type {any} */ { enemy }) => { h.b.addBuff(enemy, { key: 'test:fragile', persist: true, mods: { dmgTakenMul: 1.6 } }); });
  h.run(8);
  assert.ok(h.eventsOf('num').length > 0 && h.eventsOf('num').every((x) => x[2] > 1 && x[3] === 1), 'her hits on it are red');
  // 刺胄之弹 is no PropLikeEnemy: its buff cancels the hit before the UI event, so the number is a 0
  const s = field([{ uid: 1, chessId: EXUSIAI, row: 10, col: 4 }], [{ key: 'enemy_9016_acstmr', time: 0, pos: [3, 10], count: 1 }]);
  s.step();
  const shell = s.b.enemies[0];
  assert.ok(shell.s.flags.hitCount, 'hit-counted');
  s.b.dealDamage(s.unit(1), shell, { ...expecting(1000), type: 'true', tags: FORCED });
  assert.deepEqual(s.eventsOf('num'), [['num', shell.id, 0, 2]]);
  assert.deepEqual(run({}, 1.6, { hitCount: true }, { shieldHits: 1 }), { lost: 0, num: [], dmg: [] }, 'blocked whole: no number');
});

test('miss: 拉普兰德 S1 evades (template evade_physical), it does not block', () => {
  const h = field([{ uid: 1, chessId: 'chess_char_2_16_a', row: 10, col: 4, skillIndex: 0 }], [{ key: 'e_wall', time: 0, pos: [3, 10], count: 1 }]);
  h.step();
  const u = h.unit(1), e = h.b.enemies[0];
  assert.equal(u.skill.id, 'skchr_whitew_1');
  u.skill.gainSp(999, 'init', true);
  assert.ok(h.runUntil(() => u.skill.active, 5), 'S1 on');
  h.b.rng.chance = () => true;
  h.b.addBuff(u, { key: 'test:fragile', persist: true, mods: { dmgTakenMul: 1.6 } });
  assert.equal(h.b.dealDamage(e, u, { ...expecting(1000), type: 'phys', isAttack: true }), 0);
  assert.deepEqual(words(h), [[u.id, 'miss']]);
  assert.deepEqual([blocks(h), parries(h)], [[], []]);
});

test('block: 机械师 T2 cancels what is left of the hit that breaks her barrier (CancelModifier BLOCKED: its value stays), so a critical says it', () => {
  const run = (/** @type {number} */ taken) => {
    const h = field([{ uid: 1, diy: { slot: 'chess_char_6_diy1_a', charId: 'char_4230_mcnist', skillIndex: 0, uniEquipId: null }, row: 10, col: 4 }], [{ key: 'e_wall', time: 0, pos: [3, 10], count: 1 }]);
    h.step();
    const u = h.unit(1), e = h.b.enemies[0], left = u.buffs.filter((/** @type {any} */ b) => b.shield > 0).reduce((/** @type {number} */ n, /** @type {any} */ b) => n + b.shield, 0);
    assert.ok(left > 0, 'her barrier');
    h.b.addBuff(u, { key: 'test:fragile', persist: true, mods: { dmgTakenMul: taken } });
    const hp = u.hp, p0 = parries(h).length;
    h.b.dealDamage(e, u, { ...expecting(left * 3), type: 'true', isAttack: true });
    assert.deepEqual([u.hp, parries(h).length], [hp, p0], 'cancelled, without the block effect');
    return { id: u.id, left, out: blocks(h) };
  };
  assert.deepEqual(run(1).out, []);
  const red = run(2);
  assert.deepEqual(red.out, [[red.id, Math.round(red.left * 5), 0]]);
});

// Content that cancels a damage by hand: its file and why no 「block」, 「miss」 or red 0 belongs there (where the client cancels no damage of its own).
const HAND_CANCEL = {
  'enemies/fly.js': 'the attack takes a bullet instead of its damage: no hit',
  'enemies/reborn.js': 'the shell lies there and blows up later: no hit',
  'enemies/element.js': 'the immunity to the deep-water tick, a damage without a source',
  'enemies/helpers.js': 'absorbArts: its caller artsBarrier sends the \'blk\' event itself',
  'tokens.js': 'elementHit: 元素损伤, no damage number',
  'kits/ops/op-philae.js': 'elementHit (BlockElementDamage)',
  'kits/ops/op-agoat2.js': 'elementHit',
  'kits/ops/op-etlchi.js': 'elementHit',
  'kits/ops/op-ironmn.js': 'elementHit',
  'kits/ops/op-phatm2.js': 'the cage is no target of the others',
  'kits/ops/op-yu.js': 'the wall stops the shot: none of her buff templates holds a BlockDamage or an Evade',
};
test('a damage cancelled by hand in the content is on the list above, else it goes through damage.js blockHit / evadeHit / cancelHit', () => {
  const dir = new URL('../../server/sim/content/', import.meta.url);
  const own = fs.readdirSync(dir, { recursive: true }).map((f) => String(f).replaceAll('\\', '/'))
    .filter((f) => f.endsWith('.js') && /\b(?:dmg|d)\.cancel = true/.test(fs.readFileSync(new URL(f, dir), 'utf8')));
  assert.deepEqual(own.sort(), Object.keys(HAND_CANCEL).sort(), 'a buff whose template is a BlockDamage calls blockHit, an Evade evadeHit, a CancelModifier cancelHit (docs/rules/ui.md 「전투 화면 UI」 ④, 「머리 위 SP·코스트 글자」)');
});

test('real match: the client events carry 空弦\'s SP to the attack-recovery snipers (herself) and 伊内丝 S2\'s cost', () => {
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 1 }).start();
  const ps = h.ps('p_0');
  assert.ok(h.drive(() => { if (ps.lp > 0 && ps.lp < 300) ps.lp = 300; return h.m.phase === 'PREP' && h.m.round === 3; }), 'PREP R3');
  clearPieces(ps, { recompute: false });
  for (const [id, r, c] of [[ARCHETTO, 10, 4], [EXUSIAI, 11, 4], [INES, 9, 7]]) ps.board.set(`${r},${c}`, ps.newPiece('chess', id));
  ps.recompute();
  const spec = specOf(h.m, ps);
  const b = battleOf(h.m, spec, { quiet: true });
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

const RED = 'docs/rules/ui.md 「전투 화면 UI」 ④';

test('a cancelled hit: 无敌, 沉睡 and a CancelModifier leave a red 0 of a critical or forced hit, nothing of an ordinary one', () => {
  const run = (/** @type {object} */ buff, mul = 1.6, /** @type {object} */ hit = {}, /** @type {((h: any, u: any) => void) | null} */ ready = null) => {
    const h = field([{ uid: 1, chessId: EXUSIAI, row: 10, col: 4 }], [{ key: 'e_wall', time: 0, pos: [3, 10], count: 1 }]);
    h.step();
    const u = h.unit(1), e = h.b.enemies[0];
    h.b.addBuff(e, { key: 'test:state', persist: true, mods: { dmgTakenMul: mul }, ...buff });
    ready?.(h, u);
    assert.equal(h.b.dealDamage(u, e, { ...expecting(1000), type: 'true', ...hit }), 0, 'nothing lost');
    return h.eventsOf('num').map((x) => x.slice(2));
  };
  const inv = { flags: { invulnerable: true } };
  assert.deepEqual(run(inv), [[0, 1]], RED);
  assert.deepEqual(run(inv, 1.4), [], 'not on every hit, as PRTS has it');
  assert.deepEqual(run(inv, 1, { tags: FORCED }), [[0, 2]], 'forced');
  assert.deepEqual(run({ flags: { sleep: true } }), [[0, 1]]);
  // the multiplier of the source's own calculation runs before the cancel, and is no part of the expected damage
  assert.deepEqual(run(inv, 1, {}, (h, u) => h.b.on('hit', (/** @type {any} */ c) => { if (c.source === u) c.dmg.amount *= 1.6; }, { calc: true })), [[0, 1]]);
  const cancels = (/** @type {(d: any) => void} */ fn) => (/** @type {any} */ h) => h.b.on('hit', (/** @type {any} */ c) => fn(c.dmg));
  assert.deepEqual(run({}, 1.6, {}, cancels(cancelHit)), [[0, 1]]);
  assert.deepEqual(run({}, 1.4, {}, cancels(cancelHit)), []);
  assert.deepEqual(run({}, 1.6, {}, cancels((d) => { d.cancel = true; })), [], 'an attack that makes no damage in the client');
});

test('a cancelled hit: the multipliers of its source are in the value the red 0 and the yellow 「miss」 are judged on, a target\'s own not', () => {
  // 精准狙击镜 (ON_OUTPUT_MODIFIER DamageScale) and what the target takes more make it a critical together, neither alone
  const zero = (/** @type {string[]} */ items, col = 10) => {
    const h = field([{ uid: 1, chessId: EXUSIAI, row: 10, col: 4, items }], [{ key: 'e_wall', time: 0, pos: [10, col], count: 1 }]);
    h.step();
    const u = h.unit(1), e = h.b.enemies[0];
    h.b.addBuff(e, { key: 'test:state', persist: true, mods: { dmgTakenMul: 1.45 }, flags: { invulnerable: true } });
    assert.equal(h.b.dealDamage(u, e, { ...expecting(1000), type: 'true' }), 0);
    return h.eventsOf('num').map((x) => x.slice(2));
  };
  assert.deepEqual(zero([]), []);
  assert.deepEqual(zero(['chess_item_3_02_e_a']), [[0, 1]], RED);
  assert.deepEqual(zero(['chess_item_3_02_e_a'], 5), [], 'a target too near for it');
  // 机理分析's scale is its target's ON_TAKE_DAMAGE: DamageScale leaves a cancelled hit alone
  const pasngr = field([{ uid: 1, chessId: 'chess_char_6_05_a', row: 10, col: 4 }], [{ key: 'e_wall', time: 0, pos: [3, 10], count: 1 }]);
  pasngr.step();
  const pu = pasngr.unit(1), pe = pasngr.b.enemies[0];
  pasngr.b.addBuff(pe, { key: 'test:state', persist: true, mods: { dmgTakenMul: 1.45 }, flags: { invulnerable: true } });
  pasngr.b.dealDamage(pu, pe, { ...expecting(1000), type: 'true', isAttack: true });
  assert.ok(pe.buffs.some((b) => String(b.key).startsWith('pasngr:enhance')), 'the mark is on all the same');
  assert.deepEqual(pasngr.eventsOf('num'), []);
  // 山海众头目's marked attack (AtkScaleUp ×2) missed by a cut 命中率: its scale comes after the roll's place in the hook
  const missed = (/** @type {boolean} */ power) => {
    const h = field([{ uid: 1, chessId: EXUSIAI, row: 10, col: 4 }], [{ key: 'enemy_1299_ymkilr', time: 0, pos: [3, 10], count: 1 }]);
    h.step();
    const u = h.unit(1), e = h.b.enemies[0], rolls = new WeakMap();
    for (const a of e.mem.ab.list) if ('power' in a) a.power = power;
    h.b.on('hit', (c) => { if (rollAttackMiss(h.b, rolls, c, () => 1)) c.stopPropagation = true; }, { priority: MISS_PRIORITY });
    let whole = 0;
    h.b.on('hit', () => { whole++; }, { calc: true });
    assert.equal(h.b.dealDamage(e, u, { ...expecting(5000), type: 'phys', isAttack: true, attackId: 'a1' }), 0);
    assert.equal(whole, 0, 'no other handler runs for a missed attack, a `calc` one neither (赫德雷 S3 marks whoever hits him)');
    return words(h).map((x) => x[1]);
  };
  assert.deepEqual(missed(true), ['hitFailed'], RED);
  assert.deepEqual(missed(false), []);
});

const TAKEN = 'a multiplier of the target (ON_TAKE_DAMAGE): DamageScale leaves a cancelled hit alone';
/** The 'hit' handlers and `hitOut`s that change a hit's numbers and do not run for a cancelled one: how many in the file, and why. @type {Record<string, [number, string]>} */
const NOT_CALC = {
  'bonds/addon/battle.js': [1, TAKEN],
  'bonds/nation/ursus.js': [1, TAKEN],
  'items/effects/damage.js': [2, TAKEN],
  'kits/ops/op-acrbot.js': [1, TAKEN],
  'kits/ops/op-aglna2.js': [1, TAKEN],
  'kits/ops/op-billro.js': [2, "PLX-Y looks at its aura anew at each hit; S3's stack goes on in the same handler"],
  'kits/ops/op-cetsyr.js': [1, TAKEN],
  'kits/ops/op-clemnt.js': [1, TAKEN],
  'kits/ops/op-closur.js': [1, TAKEN],
  'kits/ops/op-cqbw.js': [1, TAKEN],
  'kits/ops/op-etlchi.js': [1, 'the least damage on her own candle, which is never 无敌'],
  'kits/ops/op-glady.js': [1, TAKEN],
  'kits/ops/op-gvial2.js': [2, TAKEN],
  'kits/ops/op-judge.js': [1, TAKEN],
  'kits/ops/op-lemuen.js': [1, TAKEN],
  'kits/ops/op-lessng.js': [1, TAKEN],
  'kits/ops/op-liesel.js': [1, 'counts the enemies at the first damage of an attack'],
  'kits/ops/op-mlyss.js': [1, TAKEN],
  'kits/ops/op-mudrok.js': [2, TAKEN],
  'kits/ops/op-oxi.js': [1, TAKEN],
  'kits/ops/op-pasngr.js': [1, TAKEN],
  'kits/ops/op-rosesa.js': [1, TAKEN],
  'kits/ops/op-skadi2.js': [2, TAKEN],
  'kits/ops/op-tinman.js': [1, TAKEN],
  'kits/ops/op-varkis.js': [1, TAKEN],
  'kits/ops/op-vigil.js': [1, TAKEN],
  'relics.js': [1, "铁卫-垒沙 is its target's"],
  'tokens.js': [2, TAKEN],
  'bosses.js': [1, "量变之械's bonus ends in the same graph"],
  'enemies/special.js': [1, "凋零萨卡兹's mark goes on in the same handler"],
};

test('every \'hit\' handler that scales what its source deals is `calc`: a cancelled hit has the multiplier too', () => {
  const dir = new URL('../../server/sim/content/', import.meta.url);
  /** @type {Record<string, number>} */
  const found = {};
  let calc = 0;
  for (const f of fs.readdirSync(dir, { recursive: true }).map((x) => String(x).replaceAll('\\', '/')).filter((x) => x.endsWith('.js'))) {
    const s = fs.readFileSync(new URL(f, dir), 'utf8');
    for (const m of s.matchAll(/(?<![\w.])hitOut\(c\b[^)]*\) \{/g)) {   // an enemy ability's: its multipliers go into `scaleOut` (content/enemies.js)
      let depth = 1, j = m.index + m[0].length;
      for (; j < s.length && depth > 0; j++) if (s[j] === '{') depth++; else if (s[j] === '}') depth--;
      if (/(\.mul|\.amount)\s*[*+]?=[^=]/.test(s.slice(m.index, j))) found[f] = (found[f] ?? 0) + 1;
    }
    for (const m of s.matchAll(/\.on\('hit',|(?<!function )onHitBy\(battle|(?<!function )onUnitHit\(battle/g)) {
      let depth = 0, j = s.indexOf('(', m.index);
      for (; j < s.length; j++) if (s[j] === '(') depth++; else if (s[j] === ')' && --depth === 0) break;
      const call = s.slice(m.index, j + 1);
      if (!/(\.mul|\.amount)\s*[*+]?=[^=]/.test(call)) continue;
      if (/calc: (true|out)\b|, true\)$/.test(call)) calc++; else found[f] = (found[f] ?? 0) + 1;
    }
  }
  assert.ok(calc > 60, `the scan sees them (${calc})`);
  assert.deepEqual(found, Object.fromEntries(Object.entries(NOT_CALC).map(([f, [n]]) => [f, n])),
    'a multiplier of the source (ON_CALCULATE_DAMAGE, ON_OUTPUT_DAMAGE) needs `calc: true`, or a critical hit on a 无敌 target shows no red 0; one of the target (ON_TAKE_DAMAGE) goes into NOT_CALC with its reason — docs/rules/sim.md 「무적·수면 대상에게 간 피해의 계산」');
});

test('a cancelled hit: 转译基底·α and the 狼群 that loses a wolf show the 0, the wolves not the damage they were spared', () => {
  const h = field([{ uid: 1, chessId: EXUSIAI, row: 10, col: 4 }], [{ key: 'enemy_10081_mpplai', time: 0, pos: [3, 10], count: 1 }]);
  h.step();
  const e = h.b.enemies[0];
  h.b.addBuff(e, { key: 'test:fragile', persist: true, mods: { dmgTakenMul: 1.6 } });
  assert.equal(h.b.dealDamage(h.unit(1), e, { ...expecting(1000), type: 'phys' }), 0);
  assert.deepEqual(h.eventsOf('num'), [['num', e.id, 0, 1]], RED);
  // 伺夜's own pack (her kit) and one placed as a piece (tokens.js)
  const vigil = { uid: 1, chessId: 'chess_char_3_19_a', row: 10, col: 3 };
  for (const units of [[vigil], [vigil, { kind: 'token', tokenId: 'token_10028_vigil_wolf', ownerUid: 1, row: 11, col: 5, uid: 2 }]]) {
    for (const mul of [1, 1.6]) {
      const g = field(units, [{ key: 'e_wall', time: 0, pos: [3, 10], count: 1 }]);
      g.run(1.5);
      const w = g.unit(1).trait.reinforcement, foe = g.b.enemies[0], left = () => w.mem.wolves ?? w.mem.shadows;
      const n = left();
      assert.ok(n > 1, 'more than one wolf');
      g.b.addBuff(w, { key: 'test:fragile', persist: true, mods: { dmgTakenMul: mul } });
      g.b.dealDamage(foe, w, { ...expecting(1e6), type: 'true' });
      assert.deepEqual([w.alive, left()], [true, n - 1]);
      const own = (/** @type {any[]} */ x) => x[1] === w.id;
      assert.deepEqual(g.eventsOf('num').filter(own).map((x) => x.slice(2)), mul > 1 ? [[0, 1]] : [], RED);
      assert.deepEqual(g.eventsOf('dmg').filter(own).map((x) => x[4]), [0]);
    }
  }
});

test('限伤: a critical hit it cancels shows what it would have dealt (the game mode cancels after the number), an ordinary one nothing', () => {
  const run = (/** @type {number} */ mul, flags = {}) => {
    const h = makeBattle({
      kind: 'boss', flags, defs: { enemies: { e_lead: enemyRec({ key: 'e_lead', hp: 5e6, speed: 0, mass: 0, atk: 0, boss: true, tags: ['boss'] }) } },
      units: [{ uid: 1, chessId: EXUSIAI, row: 10, col: 4 }], timeLimit: 60, autoFinish: false, content: 'none',
    });
    h.step();
    const u = h.unit(1), e = h.spawn('e_lead', { pos: [3, 10] });
    e.isBoss = true;
    h.b.addBuff(e, { key: 'test:fragile', persist: true, mods: { dmgTakenMul: mul } });
    const lost = h.b.dealDamage(u, e, { ...expecting(250000), type: 'true' });
    return [lost, h.eventsOf('num').map((x) => x.slice(2)), h.eventsOf('dmg').map((x) => [x[2], x[4]])];
  };
  assert.deepEqual(run(1.6), [0, [[400000, 1]], []], RED);
  assert.deepEqual(run(1.4), [0, [], []]);
  assert.deepEqual(run(1.6, { bossHitClamp: true }), [300000, [], [[300000, 1]]], 'one that lands says it itself');
});
