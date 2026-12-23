// One lethal hit and every saver of the unit it falls on, in the client's order (constants.js FATAL_PRIO; docs/rules/sim.md
// 「치명타 한 번에 도는 불사의 차례」): 坚固维式重锤's lock is spent by the first lethal hit of a deployment whoever else answers it;
// the operator's own saver answers too when the unit gained it before its items (a talent — a 傀儡师's trait is one), and is
// kept when it came after them (a module's trait, a running skill) — its template consumes nothing while a 不死 holds.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { makeMatch, give, legalTileFor } from '../match/harness.js';
import { hasGeneratedData } from '../../server/sim/simdata.js';
import { holdsUndying, lendItemEffects } from '../../server/sim/content/items/battle.js';

const REAL = { skip: !hasGeneratedData() };
const HAMMER = 'chess_item_3_09_e_a';

/** @param {Record<string, any>} unit */
function field(unit, more = []) {
  const h = makeBattle({
    defs: { enemies: { e_hit: enemyRec({ key: 'e_hit', hp: 1e8, atk: 0, speed: 0 }) } },
    units: [{ row: 9, col: 5, ...unit }, ...more], enemies: [{ key: 'e_hit', pos: [9, 8] }], timeLimit: 120, autoFinish: false, dp: 99,
  });
  h.step(2);
  const u = h.unit(unit.chessId);
  const lethal = () => h.b.dealDamage(h.b.enemies[0], u, { amount: u.s.maxHp * 10, type: 'true', tags: ['test'], canDodge: false });
  const cast = () => {
    assert.ok(u.skill.activate('test', { free: true }), 'the skill is on');
    h.runUntil(() => u.skill.active, 4);
  };
  return { h, u, lethal, cast };
}

/** `used`: the unit's own saver has answered a lethal hit of this deployment. @type {Array<[string, Record<string, any>, (u: any) => boolean, boolean, boolean?]>} */
const CASES = [
  // [what, unit, used(u), answers the same hit as the hammer, cast first]
  ['史尔特尔 余烬 (talent, +2000)', { chessId: 'chess_char_5_07_a' }, (u) => !!u.mem.ember, true],
  ['号角 血战 (talent)', { chessId: 'chess_char_5_08_a' }, (u) => !!u.mem.bloodBattle, true],
  ['圣聆初雪 圣山的祝福 (talent)', { chessId: 'chess_char_6_02_a' }, (u) => !!u.mem.blessUsed, true],
  ['琳琅诗怀雅 破财消灾 (talent)', { chessId: 'chess_char_3_04_a' }, (u) => (u.mem.saveCount ?? 0) > 0, true],
  ['烛煌 绝处重燃 (talent)', { chessId: 'chess_char_5_03_a' }, (u) => !!u.mem.downed, true],
  ['风丸 替身 (a 傀儡师\'s trait: a talent)', { chessId: 'chess_char_2_11_a' }, (u) => !!u.trait.doll, true],
  ['斯卡蒂 DRE-Y (module trait, −3000)', { chessId: 'chess_char_3_05_b' }, (u) => !!u.mem.tideUsed, false],
  ['耀骑士临光 (module trait)', { chessId: 'chess_char_6_17_b', moduleId: 'uniequip_003_nearl2' }, (u) => !!u.mem.nearlStood, false],
  ['信仰搅拌机 S2 (running skill)', { chessId: 'chess_char_4_01_a', skillIndex: 1 }, (u) => u.skill.ammoLeft < u.mem.testAmmo, false, true],
];

for (const [what, unit, used, same, cast] of CASES) {
  test(`坚固维式重锤 and ${what}: the first lethal hit spends the hammer${same ? ' and the own saver' : ', the own saver answers after its 8 s'}`, REAL, () => {
    const bare = field(unit);
    if (cast) { bare.cast(); bare.u.mem.testAmmo = bare.u.skill.ammoLeft; }
    bare.lethal();
    assert.ok(bare.u.alive && used(bare.u), 'without the hammer: the own saver answers');
    const f = field({ ...unit, items: [HAMMER] });
    if (cast) { f.cast(); f.u.mem.testAmmo = f.u.skill.ammoLeft; }
    f.lethal();
    assert.ok(f.u.alive && f.u.findBuff('item:hammer:undying'), 'the hammer\'s window runs');
    assert.equal(used(f.u), same, same ? 'both on one hit' : 'the own saver is kept');
    if (!same) {
      f.lethal();
      assert.ok(f.u.alive && !used(f.u), 'still kept while the window runs');
      f.h.run(8.1);
      f.lethal();
      assert.ok(f.u.alive && used(f.u), 'the window over: the own saver answers');
    }
    assert.equal(f.h.b.errorCount, 0);
  });
}

test('坚固维式重锤 is spent under a 不死 that already holds (幽灵鲨 S2 肉斩骨断)', REAL, () => {
  const f = field({ chessId: 'chess_char_2_07_a', items: [HAMMER] });
  f.cast();
  assert.ok(holdsUndying(f.h.b, f.u), 'the skill holds 不死');
  f.lethal();
  assert.ok(f.u.alive && f.u.hp >= 1 && f.u.hp < 2, 'held at 1 HP');
  assert.ok(f.u.findBuff('item:hammer:undying'), 'the lock went off all the same');
});

test('a 坚固维式重锤 lent in mid-deployment comes after the module\'s trait: the first lethal hit spends both', REAL, () => {
  const f = field({ chessId: 'chess_char_6_17_b', moduleId: 'uniequip_003_nearl2' }, [{ chessId: 'chess_char_5_07_a', row: 11, col: 5, items: [HAMMER] }]);
  lendItemEffects(f.h.b, f.h.unit('chess_char_5_07_a'), f.u, { duration: 60 });
  f.lethal();
  assert.ok(f.u.alive && f.u.mem.nearlStood, 'the trait, gained earlier, answers');
  assert.ok(f.u.findBuff('item:hammer:undying'), 'and the lent lock is spent by the same hit');
});

test('real match path (Match board → buildBattleSpec → createBattleFromSpec): 风丸 switches and her hammer is spent on one lethal hit', REAL, async () => {
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats: [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }], seed: 5 }).start();
  h.toPrep(3);
  const m = h.m, ps = h.ps('p_0'), id = 'chess_char_2_11_a';
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const piece = give(m, ps, id, 'board', legalTileFor(m, ps, id));
  piece.items = [ps.newPiece('item', HAMMER)];
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: `n${m.nextUid()}`, fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  while (b.time < 1) b.step();
  const u = b.allyUnits.find((x) => x.kind === 'op' && x.defId === id);
  b.loseHp(u, 1e9, { source: null });
  assert.ok(u.alive && u.trait.doll, 'switched to the 替身');
  assert.ok(u.findBuff('item:hammer:undying'), 'the lock went off at the same hit');
  b.loseHp(u, 1e9, { source: null });
  assert.ok(u.alive, 'held');
  // the switch's end took the global buffs anew (`kazema_switchend` OnRallyPointLikeReborn — docs/rules/sim.md 「인형사의 교대」):
  // the hammer's 不死 of the first hit ended there and its lock is a new one, spent by the 替身's first lethal hit
  while (b.time < 3.5) b.step();
  assert.ok(u.trait.doll && !u.trait.dollSwitching && !u.findBuff('item:hammer:undying'), 'the switch over: the first 不死 ended with it');
  b.loseHp(u, 1e9, { source: null });
  assert.ok(u.alive && u.findBuff('item:hammer:undying'), 'the new lock holds the 替身 once');
  while (b.time < 12) b.step();
  b.loseHp(u, 1e9, { source: null });
  assert.equal(u.alive, false, 'the 替身 falls: no lock left until the global buffs are taken anew');
  assert.deepEqual(b.errors, []);
});
