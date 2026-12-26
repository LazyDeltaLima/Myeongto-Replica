// test/match/base-attribute-runes.test.js — char_attribute_mul (the 特质 「攻击力和生命值+X%」 and the owned operator's 练度)
// rewrites the base attribute before the battle, on the battles a match builds: docs/rules/sim.md 「특질과 보유 등급의 배율은
// 기본 능력치를 고쳐 쓴다」. What reads a base attribute has it, what the battle adds as a fixed amount is not scaled by it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runeMul } from '../../shared/potential.js';
import { ascensionRelic } from '../../shared/ascensionRelics.js';
import { canPlace, placeClass, tileKey } from '../../server/match/board.js';
import { DATA, give, legalTileFor } from './harness.js';
import { atPrep, battleOf, hold, near, normalSpec, opsOf } from './ascension-relics-board.js';

const WHY = 'docs/rules/sim.md 「특질과 보유 등급의 배율은 기본 능력치를 고쳐 쓴다」';
const HAROLD = 'chess_char_2_05_a', ULPIA = 'chess_char_5_05_a', GHOST = 'chess_char_2_07_a', DEEP = 'chess_char_1_04_a', MLYSS = 'chess_char_6_11_a';
const MANIFOLD = 'token_10030_mlyss_wtrman';
const trait = (id) => DATA.chess[id].garrisonIds.map((g) => DATA.garrisons[g]).find((g) => g.battleRuneKey === 'char_attribute_mul').bb;
const quiet = (m, ps) => normalSpec(m, ps, { spawns: [{ ...m._normalOpts(ps).spawns[0], time: 50 }] });

test('each factor is written back as an integer, half to even', () => {
  // 435 × 1.1 = 478.5, 5 × 1.5 = 7.5, 1137 × 1.1 = 1250.7, 77 × 1.1 = 84.7
  assert.deepEqual([runeMul(435, 1.1), runeMul(5, 1.5), runeMul(1137, 1.1), runeMul(77, 1.1), runeMul(77, 1)], [478, 8, 1251, 85, 77], WHY);
});

test('a 特质 and the 练度 are in the base attribute, one rounded after the other; the fixed amounts of the battle are not scaled', () => {
  const { m, ps } = atPrep();
  give(m, ps, HAROLD, 'board', legalTileFor(m, ps, HAROLD));
  const b = battleOf(quiet(m, ps)), u = opsOf(b, ps).find((x) => x.defId === HAROLD), t = trait(HAROLD);
  assert.deepEqual([u.cultMul, t], [{ atk: 1.1, def: 1.1, hp: 1.1 }, { atk: 1.2, max_hp: 1.2 }]);
  const want = [runeMul(runeMul(u.base.atk, 1.1), t.atk), runeMul(runeMul(u.base.maxHp, 1.1), t.max_hp), runeMul(u.base.def, 1.1)];
  assert.deepEqual([u.s.baseAtk, u.s.baseMaxHp, u.s.baseDef], want, WHY);
  const was = [u.s.atk, u.s.maxHp, u.s.def];
  near(was[0] / want[0], u.s.atk / u.s.baseAtk, 'ATK');
  b.addBuff(u, { key: 'test:fixed', allowDead: true, mods: { atkFinal: 100, hpFlat: 1000, defFinal: 100 } });
  near(u.s.atk - was[0], 100, `ATK: ${WHY}`);
  near(u.s.def - was[2], 100, `DEF: ${WHY}`);
  near(u.s.maxHp - was[1], 1000 * (was[1] / want[1]), `max HP: the percentages of the battle alone: ${WHY}`);
  m.dispose();
});

test('阿戈尔 devours the base ATK as rewritten — the eaten chess\'s 特质 and 练度 in it, the eater\'s not on it', () => {
  const { m, ps } = atPrep();
  ps.board.clear();
  ps.recompute();
  // a melee tile with a ranged one in front of it (facing RIGHT)
  const map = ps.deployMap(), cls = (id) => placeClass(ps, m.gd.chess(id));
  let at = null;
  for (let r = 12; r >= 9 && !at; r--) for (let c = 2; c < 10 && !at; c++) if (canPlace(map, cls(ULPIA), r, c) && canPlace(map, cls(HAROLD), r, c + 1)) at = [r, c];
  assert.ok(at, 'the map has such a pair');
  give(m, ps, ULPIA, 'board', at);
  give(m, ps, HAROLD, 'board', [at[0], at[1] + 1]);
  const skip = new Set([tileKey(at[0], at[1] - 1)]);   // (nobody else devours one of these two)
  for (const id of [GHOST, DEEP]) give(m, ps, id, 'board', legalTileFor(m, ps, id, skip));
  const b = battleOf(quiet(m, ps)), [eater, eaten] = [ULPIA, HAROLD].map((id) => opsOf(b, ps).find((x) => x.defId === id));
  const devoured = () => eater.buffs.find((x) => x.key === 'bond:egir:devour');
  for (let i = 0; i < 60 && !devoured(); i++) b.step();
  const atk = runeMul(runeMul(eaten.base.atk, 1.1), trait(HAROLD).atk);
  assert.equal(devoured()?.mods.atkFinal, atk, `the eaten chess's: ${WHY}`);
  const now = eater.s.atk;
  b.removeBuff(eater, devoured());
  near(now - eater.s.atk, atk, `the eater's 练度 does not scale it: ${WHY}`);
  m.dispose();
});

for (const relic of [null, 'rogue_1_relic_a20']) {
  test(`流形: it copies the base attributes as rewritten, ${relic ? 'a relic of its own not on them again' : 'the 特质 and the 练度 in them'}`, () => {
    const { m, ps } = atPrep();
    ps.board.clear();
    ps.recompute();
    if (relic) hold(ps, relic);
    give(m, ps, MLYSS, 'board', legalTileFor(m, ps, MLYSS));
    give(m, ps, HAROLD, 'board', legalTileFor(m, ps, HAROLD));
    const piece = [...ps.hand, ...ps.temp].find((p) => p?.id === MANIFOLD || p?.tokenId === MANIFOLD || p?.chessId === MANIFOLD);
    assert.ok(piece, 'her 流形 is a piece');
    const spec = JSON.parse(JSON.stringify(quiet(m, ps)));
    const owner = spec.players[0].units.find((u) => u.chessId === MLYSS), chess = spec.players[0].units.find((u) => u.chessId === HAROLD);
    // the 流形 on the free tile next to 哈洛德 that copies him
    const taken = new Set(spec.players[0].units.map((u) => tileKey(u.row, u.col)));
    let copy = null, b = null, src = null;
    for (const [dr, dc] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1]]) {
      const [row, col] = [chess.row + dr, chess.col + dc];
      if (taken.has(tileKey(row, col))) continue;
      const s = structuredClone(spec);
      s.players[0].units.push({ uid: 9001, kind: 'token', tokenId: MANIFOLD, row, col, ownerUid: owner.uid });
      b = battleOf(s);
      src = opsOf(b, ps).find((x) => x.defId === HAROLD);
      copy = b.allyUnits.find((u) => u.defId === MANIFOLD);
      for (let i = 0; i < 600 && copy && !copy.mem.mlyss; i++) b.step();
      if (copy?.mem.mlyss?.from === src.id) break;
      copy = null;
    }
    assert.ok(copy, 'a 流形 copied 哈洛德');
    const t = trait(HAROLD), hp = relic ? 1 + ascensionRelic(relic).values.hp : 1;
    const scale = copy.def.talents.find((x) => typeof x?.bb?.scale === 'number').bb.scale;
    near(src.s.baseMaxHp, runeMul(runeMul(src.base.maxHp, 1.1), t.max_hp) * hp, 'the source');
    near(copy.s.baseMaxHp, src.s.baseMaxHp * scale, `max HP: ${WHY}`);
    near(copy.s.baseAtk, src.s.baseAtk * scale, `ATK: ${WHY}`);
    near(copy.s.baseDef, src.s.baseDef * scale, `DEF: ${WHY}`);
    if (relic) assert.ok(copy.buffs.some((x) => x.mods?.hpBaseMul > 1), 'the relic is on the 流形 itself too');
    m.dispose();
  });
}
