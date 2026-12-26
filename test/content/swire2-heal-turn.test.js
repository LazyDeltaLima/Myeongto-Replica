// test/content/swire2-heal-turn.test.js — 琳琅诗怀雅 S1 仗义疏财: with a coin and an injured ally in the 3×3 her attack's turn
// is the heal (maintainer decision 2026-10-22 「공식대로」): the client's S1 attack is the AbilitySelectableGroup Body/Trigger,
// which casts the first config that can cast as a turn starts (`_DoCastInternal`) — HealAlly (coin buff +
// an ally ≤ 70 % HP of x-4, `_animKey "Skill_1"`, the heal on its OnAttack event) before Attack. No enemy is hit by that
// turn; with no enemy at all she still heals (the S1 mode's attack trigger is an AlwaysTrigger, so the turn starts without
// an enemy — checked against the official client). S2 “见面礼”'s SpawnToken takes the turn the same way. kits/ops/op-swire2.js
// healTurn / bombTurn, ai.js startTurn.
// Run: node --test test/content/swire2-heal-turn.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { getDefaultSource } from '../../server/sim/simdata.js';
import { attackTiming } from '../../server/sim/ai.js';

const ds = getDefaultSource();
const ID = 'chess_char_3_04_a', S1 = 'skchr_swire2_1';
const S1_INDEX = ds.rawChess(ID).skills.find((s) => s.skillId === S1).index;
const NEIGHBOUR = 'chess_char_3_16_a';

/** 琳琅诗怀雅 (S1) on (9, 5) with `coins`, a wounded ally on (10, 5); an enemy that never moves before her when `enemy`. */
function field({ coins = 2, enemy = true } = {}) {
  const h = makeBattle({
    defs: { enemies: { enemy_d: enemyRec({ key: 'enemy_d', hp: 1e7, speed: 0 }) } },
    units: [{ chessId: ID, row: 9, col: 5, skillIndex: S1_INDEX }, { chessId: NEIGHBOUR, row: 10, col: 5 }],
    timeLimit: 60, autoFinish: false, hooks: ['heal', 'damaged'], captureNoisy: true, flags: { dpInit: 60, dpMax: 99 },
  });
  h.step();
  const u = h.unit(ID), ally = h.unit(NEIGHBOUR);
  const foe = enemy ? h.spawn('enemy_d', { pos: [9, 6] }) : null;
  u.mem.coins = coins;
  ally.hp = ally.s.maxHp * 0.4;
  return { h, u, ally, foe };
}
const fxOf = (h, kind, u) => h.eventsOf('fx').filter((e) => e[1] === kind && e[4]?.id === u.id);

/** `seconds` of the field: her heal casts, heals, swings and attacks, timed. */
function timeline(h, u, seconds) {
  const out = { casts: [], heals: [], swings: [], atks: [] };
  let seen = h.events.length, heals = 0;
  for (let i = 0; i < seconds / h.TICK; i++) {
    h.step();
    for (const e of h.events.slice(seen)) {
      if (e[0] === 'fx' && e[1] === 'swire2Heal' && e[4]?.id === u.id) out.casts.push(h.b.time);
      if (e[0] === 'swing' && e[1] === u.id) out.swings.push(h.b.time);
      if (e[0] === 'atk' && e[1] === u.id) out.atks.push(h.b.time);
    }
    seen = h.events.length;
    const n = h.hooksOf('heal').filter((x) => x.source === u).length;
    for (; heals < n; heals++) out.heals.push(h.b.time);
  }
  return out;
}

test('an enemy in front: a heal turn hits nobody, its heal lands at her attack\'s strike time; with no heal due she attacks', () => {
  const { h, u, ally } = field({ coins: 2 });
  const strike = attackTiming(u).strike;
  const t = timeline(h, u, 12);
  assert.ok(t.casts.length >= 2, JSON.stringify(t.casts));
  assert.equal(t.heals.length, t.casts.length, 'every cast heals');
  for (let i = 0; i < t.casts.length; i++) {
    const c = t.casts[i];
    assert.ok(Math.abs(t.heals[i] - c - strike) <= h.TICK + 1e-9, `heal ${i}: ${t.heals[i] - c} s after its cast, strike ${strike}`);
    // the turn: no swing starts and no attack strikes from the cast to its heal
    assert.ok(!t.swings.some((x) => x > c - 1e-9 && x < t.heals[i] - 1e-9) && !t.atks.some((x) => x > c - 1e-9 && x < t.heals[i] + 1e-9), `turn ${i}`);
    if (i) assert.ok(c - t.casts[i - 1] >= u.s.interval - h.TICK - 1e-9, 'one turn per attack interval');
  }
  assert.ok(ally.hp > ally.s.maxHp * 0.4, 'healed');
  // healed to 70 % or more (or out of coins): she attacks again
  ally.hp = ally.s.maxHp;
  u.mem.coins = 0;
  const after = timeline(h, u, 4);
  assert.equal(after.casts.length, 0);
  assert.ok(after.atks.length > 0, 'she attacks');
  checkInvariants(h.b);
  assert.equal(h.b.errors.length, 0);
});

test('no enemy: she still heals on her attack cadence (her S1 attack trigger is an AlwaysTrigger)', () => {
  const { h, u, ally } = field({ coins: 2, enemy: false });
  const t = timeline(h, u, 6);
  assert.ok(t.casts.length >= 2);
  assert.equal(t.heals.length, t.casts.length);
  assert.ok(h.hooksOf('heal').every((x) => x.source !== u || x.target === ally || x.target === u));
  assert.equal(t.atks.length, 0);
});

test('a stun during the cast cancels the heal and keeps the coin', () => {
  const { h, u } = field({ coins: 1, enemy: false });
  while (!fxOf(h, 'swire2Heal', u).length) h.step();
  h.b.applyStatus(u, 'stun', { duration: 3, source: null });
  h.run(1);
  assert.equal(h.hooksOf('heal').filter((x) => x.source === u).length, 0, 'no heal');
  assert.equal(u.mem.coins, 1, 'the coin is kept');
});

test('no injured ally: the coins stay and she attacks', () => {
  const { h, u, ally, foe } = field({ coins: 2 });
  ally.hp = ally.s.maxHp;
  h.run(4);
  assert.equal(fxOf(h, 'swire2Heal', u).length, 0);
  assert.equal(u.mem.coins, 2);
  assert.ok(h.hooksOf('damaged').some((x) => x.source === u && x.target === foe && x.amount > 0));
});

test('the ally of the cast is healed above 70 % by the strike too; gone by then, the coin is spent on nobody', () => {
  for (const dies of [false, true]) {
    const { h, u, ally } = field({ coins: 1, enemy: false });
    while (!fxOf(h, 'swire2Heal', u).length) h.step();
    if (dies) h.b.dealDamage(null, ally, { type: 'true', amount: 1e7 });
    else ally.hp = ally.s.maxHp * 0.8;
    h.run(0.4);
    assert.equal(h.hooksOf('heal').filter((x) => x.source === u && x.target === ally).length, dies ? 0 : 1);
    assert.equal(u.mem.coins, 0);
  }
});

// ---- S2 “见面礼” ----------------------------------------------------------------------------------------------------
const TRAP = 'token_10031_swire2_gdtrap';
const traps = (h) => h.b.allyUnits.filter((t) => t.alive && t.defId === TRAP);
/** 琳琅诗怀雅 (S2) on (9, 5) past her deployment coin's throw, with no bomb on the field, `coins` in hand and her attack ready. */
function throwField({ coins = 1, enemy = false } = {}) {
  const h = makeBattle({
    defs: { enemies: { enemy_d: enemyRec({ key: 'enemy_d', hp: 1e7, speed: 0 }) } },
    units: [{ chessId: ID, row: 9, col: 5 }], timeLimit: 60, autoFinish: false, captureNoisy: true, flags: { dpPerSec: 0, dpInit: 30, dpMax: 99 },
  });
  const u = h.unit(ID);
  h.run(0.4);
  for (const t of traps(h)) h.b.retreat(t, { reason: 'expired', permanent: true });
  h.run(0.7);   // (her first trait payment, a coin, comes at 3 s)
  const foe = enemy ? h.spawn('enemy_d', { pos: [9, 6] }) : null;
  const before = fxOf(h, 'swire2Throw', u).length;
  u.mem.coins = coins;
  /** Steps until her next throw starts. */
  const toThrow = () => { for (let i = 0; i < 90 && fxOf(h, 'swire2Throw', u).length === before; i++) h.step(); assert.equal(fxOf(h, 'swire2Throw', u).length, before + 1); };
  return { h, u, foe, toThrow };
}

test('S2: the bomb stands on Skill_2\'s OnAttack frame, scaled to the attack interval; the turn costs one interval', () => {
  const { h, u, toThrow } = throwField({ enemy: true });
  const clip = u.def.attackAnim.signals.spawnToken;
  assert.deepEqual([clip.dur, clip.hit], [1, 0.333333]);
  toThrow();
  const from = h.b.time, iv = u.s.interval;
  assert.equal(traps(h).length, 0, 'not yet');
  assert.equal(u.mem.coins, 1);
  assert.ok(h.runUntil(() => traps(h).length > 0, 2));
  assert.ok(Math.abs(h.b.time - from - clip.hit * iv / clip.dur - h.TICK) < 1e-4, `${h.b.time - from}`);
  assert.equal(u.mem.coins, 0);
  const swings = () => h.eventsOf('swing').filter((e) => e[1] === u.id).length, n = swings();
  assert.ok(h.runUntil(() => swings() > n, 3), 'then she attacks');
  assert.ok(Math.abs(h.b.time - from - iv) <= h.TICK + 1e-9, `the next swing ${h.b.time - from} s after the throw began`);
  assert.equal(h.b.errors.length, 0);
});

test('S2: the tile is taken at the strike; one nearest an enemy on an occupied tile; none left gives the turn back, coin kept', () => {
  const late = throwField();
  late.toThrow();
  late.h.spawn('enemy_d', { pos: [9, 7] });   // after the throw began
  assert.ok(late.h.runUntil(() => traps(late.h).length > 0, 2));
  assert.deepEqual([traps(late.h)[0].tileR, traps(late.h)[0].tileC], [9, 7]);

  const own = throwField();
  own.h.spawn('enemy_d', { pos: [9, 5.2] });   // on her own tile, its right side: (9, 6) is the nearest free one
  assert.ok(own.h.runUntil(() => traps(own.h).length > 0, 3));
  assert.deepEqual([traps(own.h)[0].tileR, traps(own.h)[0].tileC], [9, 6]);

  const full = throwField();
  full.toThrow();
  const reserved = full.h.b.isReservedTile;
  full.h.b.isReservedTile = () => true;
  full.h.run(0.5);
  assert.equal(traps(full.h).length, 0);
  assert.equal(full.u.mem.coins, 1, 'the coin is kept');
  assert.ok(full.u.atkCd <= 1e-9 && !(full.u.castLeft > 0), 'ready again');
  full.h.b.isReservedTile = reserved;
  full.h.step();
  assert.equal(fxOf(full.h, 'swire2Throw', full.u).at(-1)[4].k, 'swire2:throw');
  assert.ok(full.u.swing?.turn, 'she throws again at once');
});

test('S2: a stun before the strike cancels the throw: coin kept, the interval spent', () => {
  const { h, u, toThrow } = throwField();
  toThrow();
  h.b.applyStatus(u, 'stun', { duration: 0.1, source: null });
  h.run(0.5);
  assert.equal(traps(h).length, 0);
  assert.equal(u.mem.coins, 1);
  assert.ok(u.atkCd > 0);
});

test('no turn in the born state of a deployment (the client\'s BornState)', () => {
  const h = makeBattle({ units: [{ chessId: ID, row: 9, col: 5 }], timeLimit: 20, autoFinish: false, flags: { bornTime: 1 } });
  const u = h.unit(ID);
  h.run(0.9);
  assert.equal(fxOf(h, 'swire2Throw', u).length, 0);
  h.run(0.2);
  assert.equal(fxOf(h, 'swire2Throw', u).length, 1);
});
