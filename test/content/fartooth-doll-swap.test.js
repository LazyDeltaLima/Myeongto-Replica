// A 傀儡师's switch animations take the global buffs anew as they start and as they end (official client: `*_switchbegin`
// and `*_switchend` run OnRallyPointLikeReborn — professions.js installDollkeeper, docs/rules/sim.md 「인형사의 교대」), so a
// 特质 that gains as its bearer is deployed (gar_event_onstart) gains at each of the two moments of a switch. Players saw
// it first with 远牙's granted trait.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec, enemyRec, checkInvariants } from '../helpers/battleHarness.js';

const bond = (active = true, layers = 0) => ({ count: active ? 3 : 0, active, tier: active ? 1 : 0, layers });
const gains = (h) => h.result().perPlayer.p1.layerGains;
const enter = (h, u) => {
  h.b.dealDamage(null, u, { amount: 1e9, type: 'true' });
  assert.ok(u.alive && u.deployed && u.trait.doll, 'the lethal body hit switches to a substitute');
};
const leave = (h, u) => {
  h.b.removeBuff(u, 'trait:substitute');
  assert.ok(u.alive && u.deployed && !u.trait.doll, 'ending the substitute returns to the body');
};

for (const sfx of ['a', 'b']) {
  for (const id of [`chess_char_2_11_${sfx}`, `chess_char_5_13_${sfx}`]) {
    test(`远牙 + ${id}: the start and the end of a switch each gain 精准/卡西米尔, with the original battle cap`, () => {
      const per = sfx === 'a' ? 4 : 8;
      const cap = per * 6;
      const h = makeBattle({
        units: [{ chessId: `chess_char_4_20_${sfx}`, row: 10, col: 3 }, { chessId: id, row: 10, col: 8 }],
        bonds: { kazimierzShip: bond(), preciShip: bond() },
        autoFinish: false, timeLimit: 300, hooks: ['dollSwap'],
      });
      h.step();
      const u = h.unit(id);
      assert.deepEqual(gains(h), { kazimierzShip: per, preciShip: per }, 'initial deployment');
      enter(h, u);
      assert.deepEqual(gains(h), { kazimierzShip: per * 2, preciShip: per * 2 }, 'gain as the switch starts, before another tick');
      h.runUntil(() => !u.trait.dollSwitching, 5);
      assert.deepEqual(gains(h), { kazimierzShip: per * 3, preciShip: per * 3 }, 'and as it ends');
      h.runUntil(() => !u.trait.doll, 30);
      assert.deepEqual(gains(h), { kazimierzShip: per * 4, preciShip: per * 4 }, 'natural return to body: its start');
      h.run(2.1); // finish the return animation before the next lethal hit
      assert.deepEqual(gains(h), { kazimierzShip: per * 5, preciShip: per * 5 }, 'and its end');
      for (let i = 0; i < 2; i++) {
        enter(h, u);
        leave(h, u); // two real swaps between ticks must both count
        h.run(2.1);
      }
      assert.deepEqual(gains(h), { kazimierzShip: cap, preciShip: cap }, 'swaps share the initial deployment cap');
      assert.equal(h.hooksOf('dollSwap').filter((c) => c.unit === u).length, 6);
      h.b.retreat(u, { reason: 'test' });
      h.b.redeploy(u, { free: true });
      assert.deepEqual(gains(h), { kazimierzShip: cap, preciShip: cap }, 'a later real deployment does not reset the cap');
      checkInvariants(h.b);
    });
  }
}

// Official client: each grant appends a rune of its own to the target and these global buffs are outside any override
// group, so two 远牙 give two copies; the per-battle cap is the operator's per trait id (garrison_key), shared by them.
test('two 远牙 give a dollkeeper two copies (+4 each) sharing the cap of 24; inactive 精准 does not gain or consume its cap', () => {
  const id = 'chess_char_2_11_a';
  const h = makeBattle({
    units: [{ chessId: 'chess_char_4_20_a', row: 10, col: 3 }, { chessId: 'chess_char_4_20_a', row: 10, col: 5 }, { chessId: id, row: 10, col: 8 }],
    bonds: { kazimierzShip: bond(), preciShip: bond(false) }, autoFinish: false,
  });
  h.step();
  const u = h.unit(id);
  assert.deepEqual(gains(h), { kazimierzShip: 8 }, 'initial deployment: both copies, no inactive bond');
  enter(h, u);
  assert.deepEqual(gains(h), { kazimierzShip: 16 }, 'the switch: both copies again');
  Object.assign(h.b.getPlayer('p1').bonds.preciShip, bond());
  leave(h, u);
  assert.deepEqual(gains(h), { kazimierzShip: 24, preciShip: 8 }, '卡西米尔 at the shared cap; 精准 had used none of its own');
  h.run(2.1); // finish the return animation before the next lethal hit
  assert.deepEqual(gains(h), { kazimierzShip: 24, preciShip: 16 }, 'the end of the switch: the cap holds for both copies together');
  enter(h, u);
  assert.deepEqual(gains(h), { kazimierzShip: 24, preciShip: 24 });
  checkInvariants(h.b);
});

test('归鲨 S2 ending triggers the trait granted by 远牙', () => {
  const id = 'chess_char_5_13_a';
  const h = makeBattle({
    defs: { enemies: { dummy: enemyRec({ key: 'dummy', hp: 1e8, atk: 0, speed: 0 }) } },
    enemies: [{ key: 'dummy', pos: [10, 9] }],
    units: [{ chessId: 'chess_char_4_20_a', row: 10, col: 3 }, { chessId: id, row: 10, col: 8 }],
    bonds: { kazimierzShip: bond(), preciShip: bond() }, autoFinish: false,
  });
  h.step();
  const u = h.unit(id);
  u.skill.gainSp(1000);
  assert.ok(h.runUntil(() => u.skill.active, 3));
  assert.ok(h.runUntil(() => u.trait.doll, 30), 'S2 switches form when it ends');
  assert.deepEqual(gains(h), { kazimierzShip: 8, preciShip: 8 });
  h.run(2.1);
  assert.deepEqual(gains(h), { kazimierzShip: 12, preciShip: 12 }, 'the end of the switch');
  checkInvariants(h.b);
});

// (until 2026-12-24 only 远牙's trait gained on a switch and the windows ran on)
test('every 特质 that starts with its global buff starts over at a switch: the deployment layers gain, the timed window is new', () => {
  const h = makeBattle({
    defs: { chess: { doll: {
      ...chessRec({ id: 'doll', profession: 'SPECIAL', subProfessionId: 'dollkeeper', bonds: ['raidShip'], skill: null }),
      garrisonIds: ['garrison_106_a', 'garrison_107_a', 'garrison_143_a', 'garrison_155_a', 'garrison_115_a'],
    } } },
    units: [{ chessId: 'doll', row: 10, col: 8 }], bonds: { raidShip: bond(), kazimierzShip: bond(true, 10) },
    autoFinish: false,
  });
  h.step();
  const u = h.unit('doll');
  const initial = { ...gains(h) };
  const total = () => Object.values(gains(h)).reduce((a, b) => a + b, 0);
  const n0 = total();
  assert.ok(n0 > 0, `the deployment gained (${JSON.stringify(initial)})`);
  h.run(5);
  const remaining = u.findBuff('gar:garrison_115_a').timeLeft;
  enter(h, u);
  assert.ok(u.findBuff('gar:garrison_115_a').timeLeft > remaining + 4, 'the switch starts the window over');
  assert.ok(total() > n0, `the deployment traits gained again (${JSON.stringify(gains(h))})`);
  checkInvariants(h.b);
});
