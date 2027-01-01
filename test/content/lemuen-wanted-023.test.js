import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
const LEM = 'chess_char_6_01_a';
function field({ skillIndex = 2, second = false, unite = false } = {}) {
  const units = [{ uid: 1, chessId: LEM, row: 12, col: 2, skillIndex, potential: 1 },
    { uid: 2, chessId: 'chess_char_2_01_a', row: 9, col: 7 }];
  if (second) units.push({ uid: 3, chessId: LEM, row: 12, col: 4, skillIndex, potential: 1 });
  const config = { defs: { enemies: { target: enemyRec({ key: 'target', rank: 'ELITE', hp: 1e9, speed: 0 }) } },
    units, enemies: [{ key: 'target', pos: [9, 8] }], autoFinish: false, hooks: ['skillStart'] };
  if (unite) {
    config.kind = 'unite';
    config.players = [{ playerId: 'p1', seat: 0, side: 'L', colOffset: 0, bonds: {}, units: [{ kind: 'chess', ...units[0] }] },
      { playerId: 'p2', seat: 1, side: 'L', colOffset: 0, bonds: {}, units: [{ kind: 'chess', ...units[1] }] }];
    delete config.units;
  }
  const h = makeBattle(config);h.step();return { h, u: h.unit(1), e: h.enemies()[0] };
}
function done(h) { checkInvariants(h.b); assert.deepEqual(h.b.errors, []); }
for (const skillIndex of [0, 1, 2]) for (const unite of [false, true]) {
  test(`通缉 opens S${skillIndex + 1} outside original range (unite=${unite})`, () => {
    const { h, u, e } = field({ skillIndex, unite });
    u.skill.gainSp(999);h.run(8.5);
    assert.ok(e.findBuff('lemuen:wanted'));
    assert.ok(h.hooksOf('skillStart').some(c => c.unit === u));
    done(h);
  });
}
test('a new 通缉 timer waits for selectability; an existing timer continues through sleep', () => {
  for (const startBeforeSleep of [false, true]) {
    const { h, u, e } = field();
    if (startBeforeSleep) h.run(0.5);
    h.b.applyStatus(e, 'sleep', { duration: 10 });
    u.skill.gainSp(999);h.run(8.5);
    assert.equal(!!e.findBuff('lemuen:wanted'), startBeforeSleep);
    assert.equal(u.skill.active, false, 'sleep cannot trigger the skill');
    h.run(2);
    assert.equal(u.skill.active, startBeforeSleep, 'waking a marked enemy opens S3');
    if (!startBeforeSleep) { h.run(8);assert.ok(e.findBuff('lemuen:wanted')); }
    done(h);
  }
});
test('each 蕾缪安 clears only her own timer/mark on exit and starts fresh on redeployment', () => {
  const { h, u, e } = field({ second: true });const other = h.unit(3);
  h.run(8.5);assert.ok(e.findBuff('lemuen:wanted'));
  h.b.retreat(u, { reason: 'test' });assert.ok(e.findBuff('lemuen:wanted'), 'other source remains');
  h.b.retreat(other, { reason: 'test' });assert.equal(e.findBuff('lemuen:wanted'), null);
  h.b.redeploy(u, { free: true });h.run(0.5);assert.equal(e.findBuff('lemuen:wanted'), null);
  h.run(8);assert.ok(e.findBuff('lemuen:wanted'));
  done(h);
});

test('immediate redeployment cannot attack through a cleared wanted range', () => {
  const { h, u, e } = field();h.run(8.5);assert.ok(e.findBuff('lemuen:wanted'));
  h.b.retreat(u, { reason: 'test' });
  assert.equal(e.findBuff('lemuen:wanted'), null);
  assert.equal(h.b.enemiesInKeys(u.extraRangeKeys || [], u, u.profile).length, 0);
  h.b.redeploy(u, { free: true });const before = u.stats.attacks;u.atkCd = 0;
  h.step();assert.equal(u.stats.attacks, before, 'the allies phase sees the cleared range immediately');
  done(h);
});

const wantedOn = (h, e) => h.eventsOf('status').filter((x) => x[1] === e.id && x[2] === 'lemuen:wanted').map((x) => x.slice(3));

test('two 蕾缪安 on one enemy: the mark that counts is the higher damage_scale\'s — her scale, her skin — and the other\'s once she is gone', () => {
  const units = [{ uid: 1, chessId: LEM, row: 12, col: 2, skillIndex: 2, potential: 1 }, { uid: 2, chessId: 'chess_char_2_01_a', row: 9, col: 7 },
    { uid: 3, chessId: LEM, row: 12, col: 4, skillIndex: 2, potential: 6 }];
  const h = makeBattle({ defs: { enemies: { target: enemyRec({ key: 'target', rank: 'ELITE', hp: 1e9, speed: 0 }), plain: enemyRec({ key: 'plain', hp: 1e9, speed: 0 }) } },
    units, autoFinish: false });
  h.step();
  const [low, mate, high, e, plain] = [h.unit(1), h.unit(2), h.unit(3), ...['target', 'plain'].map((k) => h.spawn(k, { pos: [9, 8] }))];
  const scale = (u) => u.def.talents.find((t) => t.bb?.damage_scale).bb.damage_scale;
  assert.ok(scale(high) > scale(low));
  const lost = (x) => { const hp = x.hp; h.b.dealDamage(mate, x, { amount: 1000, type: 'true' }); return hp - x.hp; };
  const taken = () => lost(e) / lost(plain);
  h.run(8.5);
  assert.ok(e.findBuff('lemuen:wanted').source === high);
  assert.ok(Math.abs(taken() - scale(high)) < 1e-6);
  assert.equal(wantedOn(h, e).at(-1)[1], high.id, 'sent with her as its source');
  h.b.retreat(high, { reason: 'test' });
  assert.ok(e.findBuff('lemuen:wanted').source === low, 'the other\'s own mark stays');
  assert.ok(Math.abs(taken() - scale(low)) < 1e-6);
  h.step();
  assert.deepEqual(wantedOn(h, e).at(-1), [1, low.id]);
  done(h);
});

test('a 重生 leaves the 通缉 on the enemy (char_lemuen_range_aim isDurableBuff)', () => {
  const h = makeBattle({ units: [{ uid: 1, chessId: LEM, row: 12, col: 2, skillIndex: 2 }, { uid: 2, chessId: 'chess_char_2_01_a', row: 9, col: 7 }],
    enemies: [{ key: 'enemy_1288_duskls', pos: [9, 8] }], autoFinish: false });
  h.step();
  const u = h.unit(1), e = h.enemies()[0];
  const mark = h.b.addBuff(e, { key: 'test:mark', source: u });
  e.def = { ...e.def, rank: 'ELITE' };   // (only an elite is marked)
  h.b.addBuff(e, { key: 'test:still', persist: true, flags: { noMove: true, invulnerable: true } });
  h.run(8.5);
  const wanted = e.findBuff('lemuen:wanted');
  assert.ok(wanted && mark && e.buffs.includes(mark));
  h.b.removeBuff(e, 'test:still');
  h.b.dealDamage(u, e, { amount: 1e9, type: 'true' });
  assert.ok(e.alive && !e.buffs.includes(mark), 'the 重生 cleared what an ally gave it (the case ran)');
  assert.ok(e.buffs.includes(wanted));
  done(h);
});
