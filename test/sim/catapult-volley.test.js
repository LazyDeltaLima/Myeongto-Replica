// 自制投石机 (enemy_10162_mnctpt). PRTS 天赋: three physical attacks, splash radius 1.5, hit_interval 0.3; the attack
// does not end when the target is lost. Each stone is its own damage instance (DEF, shields, 坚守 thorns). From upstream
// 31a172e2 (its 入戏 random-offset case is not ported: no table of this mode grants it). Its ability is a MultiRangedAttack:
// the engine times the stones (ai.js laterEnemySpells) and what cuts the swing cuts those not thrown yet
// (docs/rules/sim.md 「自制投石机(사제 투석기) 일제 사격」).
// Run: node --test test/sim/catapult-volley.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec, checkInvariants } from '../helpers/battleHarness.js';
import { attackTiming } from '../../server/sim/ai.js';
import { stopSteps } from '../../server/sim/projectiles.js';

const KEY = 'enemy_10162_mnctpt';

function piece(id, stats = {}) {
  return chessRec({ id, skill: null, stats: { maxHp: 1e6, atk: 0, def: 0, res: 0, blockCnt: 0, tauntLevel: 0, ...stats } });
}

function field(specs, { seed = 1, enemies = null, pos = [10, 8] } = {}) {
  const chess = {};
  const units = [];
  for (const s of specs) {
    chess[s.id] = piece(s.id, s.stats);
    units.push({ uid: s.uid, chessId: s.id, row: s.row, col: s.col });
  }
  const h = makeBattle({
    seed, autoFinish: false, timeLimit: 40, hooks: ['damaged'], captureNoisy: true,
    defs: { chess, ...(enemies ? { enemies } : {}) }, units,
  });
  h.step();
  const e = h.spawn(KEY, { pos, mods: { speedMul: 0 } });
  return { h, e };
}

const loss = (u) => u.s.maxHp - u.hp;
const stonesOn = (h, e, u) => h.hooksOf('damaged').filter((c) => c.source === e && c.target === u && c.dmg && c.dmg.isAttack);
const done = (h) => { checkInvariants(h.b); assert.equal(h.b.errors.length, 0); };

test('three physical stones land 0.3 s apart; DEF and a one-hit shield each apply per stone; splash is 1.5', () => {
  const { h, e } = field([
    { uid: 1, id: 'pri', row: 10, col: 5, stats: { def: 400, tauntLevel: 5 } },
    { uid: 2, id: 'near', row: 10, col: 6 },
    { uid: 3, id: 'diag', row: 11, col: 6 },
    { uid: 4, id: 'out', row: 12, col: 7 },
  ]);
  const pri = h.unit(1), near = h.unit(2);
  const atk = e.s.atk;
  const one = Math.max(atk - 400, atk * 0.05);
  assert.equal(one, atk - 400, 'DEF does not hit the 5% floor');
  assert.ok(h.runUntil(() => loss(pri) > 0, 15), 'the first stone');
  assert.equal(loss(pri), one, 'the first stone is mitigated on its own');
  assert.equal(loss(near), atk, 'splash of stone 0 is the same tick, and the neighbour has no DEF');
  h.run(0.7);
  assert.equal(loss(pri), one * 3);
  assert.equal(loss(near), atk * 3);
  assert.equal(loss(h.unit(3)), atk * 3, 'diagonal within 1.5');
  assert.equal(loss(h.unit(4)), 0, 'outside 1.5');
  const ts = stonesOn(h, e, pri).map((c) => c.t);
  assert.equal(ts.length, 3);
  assert.ok(Math.abs(ts[1] - ts[0] - 0.3) < 1e-9, `gap ${ts[1] - ts[0]}`);
  assert.ok(Math.abs(ts[2] - ts[1] - 0.3) < 1e-9, `gap ${ts[2] - ts[1]}`);
  done(h);

  const s = field([{ uid: 1, id: 'pri', row: 10, col: 5, stats: { tauntLevel: 5 } }]);
  s.h.b.addBuff(s.h.unit(1), { key: 'test:shield', shield: s.e.s.atk, persist: true });
  assert.ok(s.h.runUntil(() => s.e.stats.attacks >= 1, 15));
  s.h.run(1.2);   // (thrown 0.3 s apart, each flying its shot)
  assert.equal(loss(s.h.unit(1)), s.e.s.atk * 2, 'a shield equal to one hit absorbs one stone');
  done(s.h);
});

/** The ticks the stones of `e` are thrown in, filled as the battle runs. */
function throwsOf(h, e) {
  const at = [], add = h.b.addProjectile.bind(h.b);
  h.b.addProjectile = (p) => { if (p.source === e) at.push(h.b.tickCount); return add(p); };
  return at;
}
const PAIR = [
  { uid: 1, id: 'pri', row: 10, col: 5, stats: { tauntLevel: 5 } },
  { uid: 2, id: 'near', row: 10, col: 6 },
];

test('losing the target does not cancel the volley: hidden, or gone after the first throw or before it', () => {
  const a = field(PAIR);
  assert.ok(a.h.runUntil(() => loss(a.h.unit(1)) > 0, 15));
  a.h.b.addBuff(a.h.unit(1), { key: 'test:hide', persist: true, flags: { stealth: true } });
  a.h.run(0.7);
  assert.equal(loss(a.h.unit(1)), a.e.s.atk, 'a hidden primary is not force-hit by the later stones');
  assert.equal(loss(a.h.unit(2)), a.e.s.atk * 3, 'the neighbour is still splashed');
  done(a.h);

  // (`_allowNoTarget`, `_emitToInputRootTileWhenTargetIsInvalid`: the stones go to the tile it stood on)
  const b = field(PAIR);
  const thrown = throwsOf(b.h, b.e);
  assert.ok(b.h.runUntil(() => thrown.length === 1, 15));
  b.h.b.kill(b.h.unit(1), null);
  b.h.run(1.2);
  assert.equal(thrown.length, 3);
  assert.equal(loss(b.h.unit(2)), b.e.s.atk * 3, 'gone after the first throw: every stone lands on its tile');
  done(b.h);

  const c = field(PAIR);
  const late = throwsOf(c.h, c.e);
  assert.ok(c.h.runUntil(() => c.e.swing, 15));
  c.h.b.kill(c.h.unit(1), null);
  c.h.run(4);
  assert.equal(late.length, 3, 'gone before the strike: three stones all the same');
  assert.equal(loss(c.h.unit(2)), c.e.s.atk * 3);
  assert.ok(c.e.atkCd > 0, 'its cooldown is not refunded');
  done(c.h);
});

test('a stun or the death of the catapult ends the stones not thrown yet; the one in the air lands', () => {
  for (const cut of [(h, e) => h.b.applyStatus(e, 'stun', { duration: 0.2 }), (h, e) => h.b.kill(e, null)]) {
    const { h, e } = field(PAIR);
    const thrown = throwsOf(h, e), atk = e.s.atk;
    assert.ok(h.runUntil(() => thrown.length === 1, 15));
    assert.equal(loss(h.unit(2)), 0, 'in the air');
    cut(h, e);
    h.run(2);
    assert.equal(thrown.length, 1, 'docs/rules/sim.md 「自制投石机(사제 투석기) 일제 사격」');
    assert.equal(loss(h.unit(2)), atk);
    done(h);
  }
});

test('the stones leave `hit_interval` × the swing\'s scale apart, in whole frames', () => {
  for (const [aspd, gap] of [[0, 9], [400, 4]]) {
    const { h, e } = field(PAIR);
    if (aspd) h.b.addBuff(e, { key: 'test:aspd', persist: true, mods: { aspd } });
    const thrown = throwsOf(h, e);
    assert.ok(h.runUntil(() => thrown.length >= 3, 15));
    assert.equal(stopSteps(0.3 * attackTiming(e).scale), gap);
    assert.deepEqual(thrown.slice(0, 3).map((t) => t - thrown[0]), [0, gap, gap * 2], `aspd +${aspd}`);
    done(h);
  }
});

test('坚守 thorns once per stone (cd 0.2 s, stones 0.3 s apart)', () => {
  const op = (id, taunt) => chessRec({
    id, bonds: ['steadShip'], skill: null,
    stats: { maxHp: 1e6, atk: 0, def: 0, blockCnt: 0, tauntLevel: taunt },
  });
  const h = makeBattle({
    autoFinish: false, timeLimit: 40, hooks: ['damaged'], captureNoisy: true,
    defs: { chess: { a: op('a', 5), b: op('b', 0), c: op('c', 0) } },
    bonds: { steadShip: { count: 3, active: true, tier: 2, layers: 10 } },
    units: [
      { uid: 1, chessId: 'a', row: 10, col: 5 },
      { uid: 2, chessId: 'b', row: 12, col: 2 },
      { uid: 3, chessId: 'c', row: 12, col: 3 },
    ],
  });
  h.step();
  const e = h.spawn(KEY, { pos: [10, 8], mods: { speedMul: 0 } });
  assert.ok(h.runUntil(() => loss(h.unit(1)) > 0, 15));
  h.run(0.7);
  const arts = h.hooksOf('damaged').filter((c) => c.target === e && c.type === 'arts');
  assert.equal(arts.length, 3, 'one thorn per stone, not one per volley');
  assert.ok(Math.abs(arts[1].t - arts[0].t - 0.3) < 1e-9);
  assert.ok(Math.abs(arts[2].t - arts[1].t - 0.3) < 1e-9);
  assert.equal(loss(h.unit(2)), 0);
  assert.equal(loss(h.unit(3)), 0);
  done(h);
});
