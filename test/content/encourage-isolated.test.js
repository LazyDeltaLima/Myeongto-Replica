// test/content/encourage-isolated.test.js — 鼓舞 and the 孤立 ally (docs/rules/sim.md 「치료 금지와 孤立」): the 鼓舞 auras of
// 魔王 (char_4134_cetsyr) S2 / S3 and 浊心斯卡蒂 (char_1012_skadi2) S2 / S3 have `ignoreAllyTargetFree` in their
// FilterBuffTargetValidator, so a 孤立 ally of their range receives 鼓舞; their trait's heal aura does not, so it gets no
// 生命回复速度 (checked against the official client). 浊心斯卡蒂's 捕食习性 (skadi2_t_2, also ignoreAllyTargetFree) counts a 孤立
// operator; her module 蜕化的残迹 counts the operators of her range plus those its seaborns' token_mark reached first — never a
// 孤立 one (no ignoreAllyTargetFree). A summon of category TRAP_OR_ITEM (its prefab root's `_category` 2: 斯卡蒂的海嗣) gets
// no 鼓舞 even so: the official target check tests the category before the advanced options. What a 鼓舞 adds is a 最终加算
// (docs/rules/sim.md 「고무는 최종 가산」).
// Run: node --test test/content/encourage-isolated.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec, chessRec, checkInvariants } from '../helpers/battleHarness.js';
import { COLS } from '../../server/sim/constants.js';

const SEABORN = 'token_10017_skadi2_dedant';
const plain = (id) => chessRec({ id, skill: null, stats: { maxHp: 1e5, atk: 400, def: 100 } });
const isolate = (h, u) => h.b.addBuff(u, { key: 'test:isolated', flags: { isolated: true }, persist: true });
const keyOf = (u) => u.tileR * COLS + u.tileC;
const done = (h) => { checkInvariants(h.b); assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0])); };

/** A bard `chessId` with skill `skillIndex` at (10, 4), a 孤立 ally at (10, 5) and a plain one at (11, 4) — both in her range. */
function bardField(chessId, skillIndex) {
  const h = makeBattle({
    seed: 7, autoFinish: false, timeLimit: 200,
    defs: { chess: { t_iso: plain('t_iso'), t_plain: plain('t_plain') }, enemies: { e: enemyRec({ key: 'e', hp: 1e7, speed: 0 }) } },
    units: [{ chessId, row: 10, col: 4, skillIndex }, { chessId: 't_iso', row: 10, col: 5 }, { chessId: 't_plain', row: 11, col: 4 }],
  });
  h.step();
  const u = h.unit(chessId), iso = h.unit('t_iso'), ok = h.unit('t_plain');
  isolate(h, iso);
  for (const a of [iso, ok]) assert.ok(u.rangeKeySet.has(keyOf(a)), `${chessId}: ${a.defId} in her range`);
  return { h, u, iso, ok };
}

test('魔王 S2 / S3: a 孤立 ally of her range receives 鼓舞 (ignoreAllyTargetFree) but not her trait 生命回复速度', () => {
  for (const [skillIndex, key] of [[1, 'inspire'], [2, 'inspire:hp']]) {
    const { h, u, iso, ok } = bardField('chess_char_4_25_a', skillIndex);
    assert.ok(u.skill.activate('test', { free: true }), `S${skillIndex + 1} on`);
    h.run(1.1);
    assert.ok(ok.findBuff(key), `S${skillIndex + 1}: 鼓舞 on the plain ally`);
    assert.ok(iso.findBuff(key), `S${skillIndex + 1}: 鼓舞 on the 孤立 ally too`);
    assert.ok(ok.findBuff(`trait:bard:${u.id}`) && !iso.findBuff(`trait:bard:${u.id}`), `S${skillIndex + 1}: the trait heal aura skips the 孤立 ally`);
    done(h);
  }
});

test('魔王 S2 / S3: a TRAP_OR_ITEM summon of her range (斯卡蒂的海嗣, its prefab\'s category 2) receives no 鼓舞 — the category check comes before ignoreAllyTargetFree', () => {
  for (const [skillIndex, key] of [[1, 'inspire'], [2, 'inspire:hp']]) {
    const { h, u, ok } = bardField('chess_char_4_25_a', skillIndex);
    const t = h.b.spawnToken(u, SEABORN, 11, 5, { anySource: true });
    assert.ok(t && t.alive && u.rangeKeySet.has(keyOf(t)), 'a seaborn in her range');
    assert.ok(t.s.flags.trapCategory && t.findBuff('trait:category'),
      'the seaborn holds the engine flag trapCategory from its data (tools/build-data.mjs tokenCategory; docs/rules/sim.md 「치료 금지와 孤立」)');
    assert.ok(u.skill.activate('test', { free: true }), `S${skillIndex + 1} on`);
    h.run(1.1);
    assert.ok(ok.findBuff(key), `S${skillIndex + 1}: 鼓舞 on the plain ally`);
    assert.ok(!t.findBuff(key), `S${skillIndex + 1}: no 鼓舞 on the TRAP_OR_ITEM seaborn (docs/rules/sim.md 「치료 금지와 孤立」)`);
    done(h);
  }
});

test('浊心斯卡蒂 S2 / S3: a 孤立 ally of her range receives 鼓舞 (ignoreAllyTargetFree) but not her trait 生命回复速度', () => {
  for (const skillIndex of [1, 2]) {
    const { h, u, iso, ok } = bardField('chess_char_6_04_a', skillIndex);
    assert.ok(u.skill.activate('test', { free: true }), `S${skillIndex + 1} on`);
    h.run(1.1);
    assert.ok(ok.findBuff('inspire') && iso.findBuff('inspire'), `S${skillIndex + 1}: 鼓舞 on both`);
    if (skillIndex === 1) assert.ok(iso.findBuff('inspire:def'), 'S2: DEF 鼓舞 on the 孤立 ally too');
    if (skillIndex === 1) assert.ok(ok.findBuff(`trait:bard:${u.id}`) && !iso.findBuff(`trait:bard:${u.id}`), 'S2: the trait heal aura skips the 孤立 ally');
    done(h);
  }
});

test('浊心斯卡蒂 捕食习性 counts a 孤立 operator (skadi2_t_2: ignoreAllyTargetFree); the module counts a seaborn\'s operator, never a 孤立 one', () => {
  // A: only a 孤立 operator in her range ⇒ 捕食习性's ATK / DEF, no module
  {
    const h = makeBattle({
      seed: 7, autoFinish: false, timeLimit: 200, defs: { chess: { t_iso: plain('t_iso') } },
      units: [{ chessId: 'chess_char_6_04_a', row: 10, col: 4 }, { chessId: 't_iso', row: 10, col: 5 }],
    });
    h.step();
    isolate(h, h.unit('t_iso'));
    h.run(1.1);
    const p = h.unit('chess_char_6_04_a').findBuff('skadi2:predator');
    assert.ok(p && p.mods.atkPct > 0, '捕食习性 counts the 孤立 operator');
    done(h);
  }
  // B (module 蜕化的残迹, cnt 2): one operator in her range + one only in a seaborn's range ⇒ +atk; a 孤立 second one ⇒ no
  for (const isoSecond of [false, true]) {
    const id = 'chess_char_6_04_b';
    const h = makeBattle({
      seed: 7, autoFinish: false, timeLimit: 200, defs: { chess: { t_a: plain('t_a'), t_b: plain('t_b') } },
      units: [{ chessId: id, row: 10, col: 4 }, { chessId: 't_a', row: 10, col: 5 }, { chessId: 't_b', row: 12, col: 4 }],
    });
    h.step();
    const u = h.unit(id), second = h.unit('t_b');
    assert.ok(second.deployed, 'the second operator on the field');
    const mod = u.def.raw.talents.find((t) => t.index === -1)?.bb ?? {};
    assert.equal(mod.cnt, 2);
    const t = h.b.spawnToken(u, SEABORN, 10, 8, { anySource: true });
    assert.ok(t && t.alive, 'a seaborn');
    h.step();
    if (isoSecond) isolate(h, second);
    // onto the first tile of the seaborn's range outside hers that takes it
    for (const k of t.rangeKeySet) {
      if (u.rangeKeySet.has(k) || h.b.unitAt(Math.floor(k / COLS), k % COLS)) continue;
      h.b.relocate(second, Math.floor(k / COLS), k % COLS);
      if (keyOf(second) === k) break;
    }
    assert.ok(t.rangeKeySet.has(keyOf(second)) && !u.rangeKeySet.has(keyOf(second)), 'in the seaborn\'s range only');
    h.run(1.1);
    const atkPct = u.findBuff('skadi2:predator')?.mods.atkPct ?? 0;
    const a1 = u.def.talents[1]?.bb?.['skadi2_t_2[atk][1].atk'] ?? 0;
    assert.ok(a1 > 0, '捕食习性 [atk][1]');
    assert.ok(Math.abs(atkPct - (a1 + (isoSecond ? 0 : mod.atk))) < 1e-9, `module ${isoSecond ? 'not met: the seaborn\'s operator is 孤立' : 'met through the seaborn\'s range'} (${atkPct})`);
    done(h);
  }
  // C (module 蜕化的残迹, cnt 2): one operator stepping into her range and a seaborn's at once — each aura updates in its
  // owner's tick, the owners in deploySeq order: she ticks first ⇒ her mark is there when the token_mark starts (counted
  // once, not met); a seaborn deployed before her ⇒ it counts the operator too (met). docs/rules/sim.md 「치료 금지와 孤立」
  for (const sebFirst of [false, true]) {
    const id = 'chess_char_6_04_b';
    const h = makeBattle({
      seed: 7, autoFinish: false, timeLimit: 200, defs: { chess: { t_a: plain('t_a') } },
      units: [{ chessId: id, row: 10, col: 4 }, { chessId: 't_a', row: 12, col: 9 }],
    });
    h.step();
    const u = h.unit(id), op = h.unit('t_a');
    const mod = u.def.raw.talents.find((t) => t.index === -1)?.bb ?? {};
    const t = h.b.spawnToken(u, SEABORN, 10, 6, { anySource: true });
    assert.ok(t && t.alive, 'a seaborn');
    if (sebFirst) t.deploySeq = u.deploySeq - 0.5;   // as if she had been redeployed after it
    h.run(1.1);
    assert.ok(!u.rangeKeySet.has(keyOf(op)) && !t.rangeKeySet.has(keyOf(op)), 'the operator starts outside both ranges');
    for (const k of t.rangeKeySet) {
      if (!u.rangeKeySet.has(k) || h.b.unitAt(Math.floor(k / COLS), k % COLS)) continue;
      h.b.relocate(op, Math.floor(k / COLS), k % COLS);
      if (keyOf(op) === k) break;
    }
    assert.ok(t.rangeKeySet.has(keyOf(op)) && u.rangeKeySet.has(keyOf(op)), 'in both ranges');
    h.run(1.1);
    const atkPct = u.findBuff('skadi2:predator')?.mods.atkPct ?? 0;
    const a1 = u.def.talents[1]?.bb?.['skadi2_t_2[atk][1].atk'] ?? 0;
    assert.ok(Math.abs(atkPct - (a1 + (sebFirst ? mod.atk : 0))) < 1e-9, `module ${sebFirst ? 'met: the seaborn ticked first' : 'not met: her mark came first'} (${atkPct})`);
    done(h);
  }
});

test('real match path (Match board → buildBattleSpec → createBattleFromSpec): a TRAP_OR_ITEM summon holds trapCategory from its data, its owner does not', async () => {
  const { hasGeneratedData } = await import('../../server/sim/simdata.js');
  if (!hasGeneratedData()) return;
  const { makeMatch, clearPieces, specOf, battleOf } = await import('../match/harness.js');
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 3 }).start();
  h.toPrep(3);
  const m = h.m, ps = h.ps('p_0');
  clearPieces(ps);
  const piece = ps.acquireChess('chess_char_6_04_a', { source: 'buy' });
  assert.ok(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row: 10, col: 4 }, dir: 'RIGHT' }).ok);
  const spec = specOf(m, ps);
  const b = battleOf(m, spec);
  b.start();
  while (b.time < 1) b.step();
  const u = b.allyUnits.find((x) => x.defId === 'chess_char_6_04_a');
  assert.ok(u && u.alive, '浊心斯卡蒂 on the field');
  const t = b.spawnToken(u, SEABORN, 10, 6, { anySource: true });
  assert.ok(t && t.alive, 'a seaborn');
  assert.ok(t.s.flags.trapCategory === true, 'the seaborn holds trapCategory (tools/build-data.mjs tokenCategory; docs/rules/sim.md 「치료 금지와 孤立」)');
  assert.ok(!u.s.flags.trapCategory, 'an operator is DEFAULT');
  assert.equal(b.errors.length, 0);
  m.dispose?.();
});

test('鼓舞 is a 最终加算 (atk_to_atk / def_to_def / hp_to_hp [final_addition]): the target\'s % leaves it alone, its 最终乘算 multiplies it, at once', () => {
  for (const [chessId, skillIndex, stats] of [['chess_char_6_04_a', 1, ['atk', 'def']], ['chess_char_4_25_a', 1, ['atk']], ['chess_char_4_25_a', 2, ['maxHp']]]) {
    const { h, u, ok } = bardField(chessId, skillIndex);
    assert.ok(u.skill.activate('test', { free: true }), `${chessId} S${skillIndex + 1} on`);
    h.run(1.1);
    for (const stat of stats) {
      const mod = stat === 'maxHp' ? 'hp' : stat, key = stat === 'atk' ? 'inspire' : `inspire:${mod}`;
      const val = ok.findBuff(key).data.val, why = `${chessId} ${stat} (docs/rules/sim.md 「고무는 최종 가산」)`;
      const near = (want) => assert.ok(Math.abs(ok.s[stat] - want) < 1e-6 * want, `${why}: ${ok.s[stat]}, not ${want}`);
      near(ok.base[stat] + val);
      // no pulse of the aura between the buff and the reading
      h.b.addBuff(ok, { key: 'test:up', mods: { [`${mod}Pct`]: 1, [`${mod}Mul`]: 1.5 } });
      near((ok.base[stat] * 2 + val) * 1.5);
      h.b.removeBuff(ok, 'test:up');
    }
    done(h);
  }
});
