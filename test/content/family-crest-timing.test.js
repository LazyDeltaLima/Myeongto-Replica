// Family Crest timing through the real Battle damage/status pipeline. Synthetic fixtures below isolate boundaries;
// the Provence case uses real operator kits and natural attacks on a stationary synthetic enemy, not a UI match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec, enemyRec, checkInvariants } from '../helpers/battleHarness.js';

const CREST = 'chess_item_6_11_e_a';
const SUIT = 'chess_item_3_01_e_a';
const KEY = `item:${CREST}:stealth`;
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} ≠ ${expected}`);
const crestHits = (h) => h.hooksOf('damaged').filter((c) => c.dmg?.tags?.includes('item:crest'));
const hit = (h, amount = 100, extra = {}) => h.b.dealDamage(h.unit(1), h.enemy('enemy_dummy'), { amount, type: 'true', canDodge: false, ...extra });

function fixture(items = [CREST, SUIT], bonds = ['siracusaShip']) {
  const h = makeBattle({
    units: [{ uid: 1, chessId: 'test_crest', row: 10, col: 4, items }],
    defs: {
      chess: { test_crest: chessRec({ id: 'test_crest', bonds, rangeGrid: [[0, 0]], skill: null }) },
      enemies: { dummy: enemyRec({ key: 'dummy', hp: 1e7, atk: 0, speed: 0 }) },
    },
    enemies: [{ key: 'dummy', pos: [10, 9] }], autoFinish: false, captureNoisy: true,
  });
  h.step();
  h.b.applyStatus(h.unit(1), 'stealth', { duration: 20 });
  h.run(1.1); // past the first whole second of 隐匿: the client [buff] adds its first atk_per_sec
  return h;
}

test('Family Crest consumes the first damage immediately after stealth is removed, with either item quality', () => {
  for (const crest of [CREST, CREST.replace('_a', '_b')]) for (const suit of [null, SUIT, SUIT.replace('_a', '_b')]) {
    const h = fixture(suit ? [crest, suit] : [crest]);
    const u = h.unit(1), atk = u.s.atk;
    assert.ok(atk > u.base.atk);
    h.b.removeBuff(u, 'stealth');
    const hp = h.enemy('enemy_dummy').hp;
    hit(h);
    close(hp - h.enemy('enemy_dummy').hp, 100 + (suit ? atk * 8 : 0));
    assert.equal(crestHits(h).length, suit ? 1 : 0);
    // [end][finish] / [ex][finish] end the two at the carrier's next buff tick (ON_BUFF_LATE_ENABLE): a second hit of the
    // same tick still has the ATK and strikes again
    hit(h);
    close(u.s.atk, atk);
    assert.equal(crestHits(h).length, suit ? 2 : 0);
    h.step(2); // a hit between steps belongs to the tick the next step runs
    close(u.s.atk, u.base.atk);
    hit(h);
    assert.equal(crestHits(h).length, suit ? 2 : 0, 'a later damage cannot reuse the charge');
    checkInvariants(h.b);
    assert.deepEqual(h.b.errors, []);
  }
});

test('Family Crest keeps the ATK through damage under stealth; an armed [ex] strikes even under a new stealth', () => {
  const h = fixture(), u = h.unit(1);
  const atk = u.s.atk;
  hit(h);
  assert.equal(crestHits(h).length, 0);
  close(u.s.atk, atk);
  h.b.removeBuff(u, 'stealth');
  h.run(0.3); // the poll has seen the stint end: [end] holds the ATK, [ex] is armed
  h.b.applyStatus(u, 'stealth', { duration: 20 });
  hit(h); // [ex] has no stealth check and a new [buff] finishes only [end] (taking over its ATK)
  assert.equal(crestHits(h).length, 1);
  close(crestHits(h)[0].amount, atk * 8);
  h.step(2);
  close(u.s.atk, atk);
  h.b.removeBuff(u, 'stealth');
  hit(h); // this stint's end armed a new [ex]
  assert.equal(crestHits(h).length, 2);
  h.step(2);
  close(u.s.atk, u.base.atk);
});

test('Family Crest [ex] stays armed when its true damage is cancelled, and strikes the next ordinary hit with the ATK then', () => {
  const h = fixture(), u = h.unit(1), e = h.enemy('enemy_dummy');
  h.b.removeBuff(u, 'stealth');
  assert.ok(h.b.applyStatus(e, 'sleep', { duration: 0.5 }));
  const hp = e.hp;
  hit(h); // 沉睡: the hit and [ex]'s AdvancedApplyDamage are both cancelled — no [ex][finish]
  assert.equal(crestHits(h).length, 0);
  assert.equal(e.hp, hp);
  h.run(0.6); // [end] went with that hit's tick; the sleep is over
  close(u.s.atk, u.base.atk);
  hit(h);
  assert.equal(crestHits(h).length, 1);
  close(crestHits(h)[0].amount, u.base.atk * 8);
  h.step(2);
  hit(h);
  assert.equal(crestHits(h).length, 1, 'spent once it landed');
  checkInvariants(h.b);
  assert.deepEqual(h.b.errors, []);
});

test('Family Crest arms [ex] after a stealth stint too short to grow, and spends it on a hit that kills its target', () => {
  const h = fixture();
  const u = h.unit(1);
  h.b.removeBuff(u, 'stealth');
  hit(h);
  h.step(2);
  assert.equal(crestHits(h).length, 1);
  h.b.applyStatus(u, 'stealth', { duration: 20 });
  h.run(0.5); // no whole second: the bonus stays 0, yet the stint's end arms [ex]
  close(u.s.atk, u.base.atk);
  h.b.removeBuff(u, 'stealth');
  hit(h);
  h.step(2);
  assert.equal(crestHits(h).length, 2);
  close(crestHits(h)[1].amount, u.base.atk * 8);
  // ON_OUTPUT_DAMAGE runs before the hit lands: on a killing hit [ex] strikes the target still alive, and is spent
  h.b.applyStatus(u, 'stealth', { duration: 20 });
  h.run(0.5);
  h.b.removeBuff(u, 'stealth');
  const e = h.enemy('enemy_dummy');
  hit(h, e.hp + 1);
  assert.ok(!e.alive);
  assert.equal(crestHits(h).length, 3);
  close(crestHits(h)[2].amount, u.base.atk * 8);
  const e2 = h.spawn('dummy', { pos: [10, 8] });
  h.step(2);
  h.b.dealDamage(u, e2, { amount: 100, type: 'true', canDodge: false });
  assert.equal(crestHits(h).length, 3);
  assert.deepEqual(h.b.errors, []);
});

test('Family Crest [ex] lands before the hit that sets it off: it reads the HP from before it and takes the shield first', () => {
  const h = fixture(), u = h.unit(1), e = h.enemy('enemy_dummy'), atk = u.s.atk, order = [];
  h.b.on('takeDamage', (c) => { if (c.source === u) order.push({ crest: !!c.dmg.tags?.includes('item:crest'), hp: c.target.hp, shield: e.findBuff('probe:shield')?.shield ?? 0 }); });
  h.b.removeBuff(u, 'stealth');
  h.b.addBuff(e, { key: 'probe:shield', shield: atk * 8 + 50 });
  const hp = e.hp;
  hit(h);
  assert.deepEqual(order.map((o) => o.crest), [true, false]);
  assert.equal(order[0].hp, hp);
  close(order[1].shield, 50);
  close(hp - e.hp, 50);
  assert.deepEqual(h.b.errors, []);
});

test('Family Crest does not re-arm the spent charge at the next poll, and can charge again under new stealth', () => {
  const h = fixture(), u = h.unit(1);
  h.b.removeBuff(u, 'stealth');
  hit(h);
  h.run(0.3);
  hit(h);
  assert.equal(crestHits(h).length, 1);
  h.b.applyStatus(u, 'stealth', { duration: 20 });
  h.run(1.1); // a whole second of the new 隐匿
  const atk = u.s.atk;
  assert.ok(atk > u.base.atk);
  h.b.removeBuff(u, 'stealth');
  hit(h);
  assert.equal(crestHits(h).length, 2);
  close(crestHits(h)[1].amount, atk * 8);
});

test('Family Crest preserves the charge for zero damage, item proc damage and damage from another source', () => {
  const h = fixture(), u = h.unit(1), e = h.enemy('enemy_dummy'), atk = u.s.atk;
  h.b.removeBuff(u, 'stealth');
  hit(h, 0);
  hit(h, 100, { tags: ['item', 'item:probe'] });
  h.b.dealDamage(null, e, { amount: 100, type: 'true' });
  close(u.s.atk, atk);
  assert.equal(crestHits(h).length, 0);
  hit(h);
  assert.equal(crestHits(h).length, 1);
  close(crestHits(h)[0].amount, atk * 8);
});

test('Family Crest claims the charge before synchronous ordinary damage re-enters from its combo', () => {
  const h = fixture(), u = h.unit(1), atk = u.s.atk;
  h.b.removeBuff(u, 'stealth');
  let nested = 0;
  h.b.on('damaged', (c) => {
    if (c.dmg?.tags?.includes('item:crest')) { nested++; hit(h, 7); }
  }, { priority: 100 });
  const hp = h.enemy('enemy_dummy').hp;
  hit(h);
  assert.equal(nested, 1);
  close(hp - h.enemy('enemy_dummy').hp, 100 + atk * 8 + 7);
  h.step(2);
  close(u.s.atk, u.base.atk);
  assert.deepEqual(h.b.errors, []);
});

test('Family Crest discards the charge on leaving the field and does not grant it to a non-member', () => {
  const h = fixture(), u = h.unit(1);
  h.b.removeBuff(u, 'stealth');
  h.b.retreat(u);
  hit(h); // An already flying hit from the departed source must not spend an old charge.
  assert.equal(crestHits(h).length, 0);
  assert.equal(u.findBuff(KEY), null);
  assert.ok(h.b.redeploy(u));
  hit(h);
  assert.equal(crestHits(h).length, 0);
  close(u.s.atk, u.base.atk);
  const other = fixture([CREST, SUIT], []);
  close(other.unit(1).s.atk, other.unit(1).base.atk);
  other.b.removeBuff(other.unit(1), 'stealth');
  hit(other);
  assert.equal(crestHits(other).length, 0);
});

test('Family Crest + suit triggers on Provence\'s first natural attack after six-Siracusa stealth (2 layers)', () => {
  const ordinary = [], combo = [], transitions = [];
  const struckAt = new Map(); // the crest's DamageInfo → its target's HP ratio when the damage was calculated
  let previous = false;
  const h = makeBattle({
    units: [
      { uid: 1, chessId: 'chess_char_1_07_a', row: 10, col: 4, items: [CREST, SUIT] },
      { uid: 2, chessId: 'chess_char_1_08_a', row: 9, col: 2 },
      { uid: 3, chessId: 'chess_char_2_16_a', row: 9, col: 3 },
      { uid: 4, chessId: 'chess_char_3_15_a', row: 10, col: 2 },
      { uid: 5, chessId: 'chess_char_3_18_a', row: 9, col: 4 },
      { uid: 6, chessId: 'chess_char_3_19_a', row: 9, col: 5 },
    ],
    bonds: { siracusaShip: { count: 6, active: true, tier: 2, layers: 2 } },
    defs: { enemies: { dummy: enemyRec({ key: 'dummy', hp: 1e8, atk: 0, speed: 0 }) } },
    enemies: [{ key: 'dummy', pos: [10, 5] }], timeLimit: 45, autoFinish: false,
    flags: { bornTime: 3 },
    setup(b) {
      b.rng.chance = () => false; // (no 狩猎箭头: her ×atk_scale roll is on every damage calculated from her too)
      b.on('hit', (c) => { if (c.dmg.tags?.includes('item:crest')) struckAt.set(c.dmg, c.target.hpRatio); }, { priority: 1000 });
      b.on('damaged', (c) => {
        if (c.source?.uid !== 1 || !(c.amount > 0)) return;
        const tags = c.dmg?.tags ?? [];
        if (tags.includes('item:crest')) combo.push({ t: b.time, amount: c.amount, hpRatio: struckAt.get(c.dmg) });
        else if (!tags.some((s) => s === 'item' || s === 'addition' || s.startsWith('bond:')) && !c.source.s.flags.stealth) {
          ordinary.push({ t: b.time, atk: c.source.s.atk });
        }
      }, { priority: 1000 });
      b.on('tick', () => {
        const active = !!b.allies().find((u) => u.uid === 1)?.s.flags.stealth;
        if (active !== previous) { transitions.push({ t: b.time, active }); previous = active; }
      });
    },
  });
  h.run(44);
  const exit = transitions.find((c) => !c.active);
  assert.ok(exit, 'six-Siracusa stealth expires');
  const hits = ordinary.filter((c) => c.t >= exit.t);
  assert.ok(hits.length >= 2);
  assert.equal(combo.length, 1);
  close(combo[0].t, hits[0].t);
  // [ex]'s AdvancedApplyDamage has a source (`_noSource` off), so its damage runs her ON_CALCULATE_DAMAGE: 狼眼
  // (hp_ratio_to_atk_scale, no filter of the damage) scales it by the HP the target has lost
  const { hp_ratio_drop: drop, atk_scale_up: up } = h.unit(1).skill.bb;
  const wolfEye = 1 + ((1 - combo[0].hpRatio) / drop) * up;
  assert.ok(wolfEye > 1, 'the target has lost HP before the strike');
  close(combo[0].amount, hits[0].atk * 8 * wolfEye);
  assert.equal(h.unit(1).findBuff(KEY), null);
  checkInvariants(h.b);
  assert.deepEqual(h.b.errors, []);
});
