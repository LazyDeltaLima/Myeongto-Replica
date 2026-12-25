// What lets an attack slot cast an enemy skill, and what a strike that finds nobody does to its cast (docs/rules/sim.md
// 「적 스킬 = 일반 공격 차례」 트리거 · 타격 때 대상 없음): the client's `EnemySkill.CheckTrigger` — its own trigger, searched once
// every SEARCH_TARGET_TICKS, or without one what the attack trigger found — and `AbilityStandard.DoOnHasNoTarget`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBattle, chessRec } from '../helpers/battleHarness.js';
import * as enemiesMod from '../../server/sim/content/enemies.js';
import * as bossesMod from '../../server/sim/content/bosses.js';
import { SEARCH_TARGET_TICKS } from '../../server/sim/ai.js';
import { TICK } from '../../server/sim/constants.js';

const E = JSON.parse(fs.readFileSync(new URL('../../data/enemies.json', import.meta.url), 'utf8'));
const WALL = chessRec({ id: 't_wall', profession: 'TANK', stats: { atk: 0, maxHp: 1e9, def: 0, res: 0, blockCnt: 0 }, rangeGrid: [[0, 0]], skill: null });

/** 迷路的巨像 (StunAttack: a ranged skill, its target taken as the cast starts) two tiles from a unit, about to have it ready. */
function giant(patch = {}) {
  const rec = structuredClone(E.enemy_2003_rockman);
  Object.assign(rec.skillCast.stunattack, patch);
  const h = makeBattle({
    content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600,
    defs: { chess: { t_wall: WALL }, enemies: { enemy_2003_rockman: rec } }, kits: { t_wall: () => ({ trait: { noAttack: true } }) },
    enemies: [], units: [{ chessId: 't_wall', row: 9, col: 5 }],
  });
  const e = h.spawn('enemy_2003_rockman', { pos: [9, 6.5], routeIndex: 0, mods: { speedMul: 0 } });
  h.step();
  const a = e.mem.ab.list.find((x) => x.name === 'StunAttack');
  return { h, e, a, u: h.b.allies()[0] };
}

/** Steps until the skill is cast. */
function untilCast({ h, e }) {
  for (let i = 0; i < 900 && !(e.mem.ab.casting); i++) h.step();
  assert.ok(e.mem.ab.casting, 'StunAttack cast');
  return h.b.time;
}

for (const noT of [undefined, 1]) {
  test(`its target gone at the strike: the cast ${noT ? 'plays out (`_allowNoTarget`)' : 'ends there and its cooldown restarts'}`, () => {
    const g = giant(noT ? { noT } : {});
    const { h, e, a, u } = g;
    const t0 = untilCast(g), s = e.mem.ab.sk.StunAttack;
    const at = enemiesMod.castStrikeAt(e, s.cast, s.bb), len = enemiesMod.castLength(e, s.cast, s.bb);
    assert.ok(at > 4 * TICK && len > at + 4 * TICK, 'a strike inside the cast');
    h.b.kill(u, null);
    while (h.b.time < t0 + at + 2 * TICK) h.step();
    if (noT) {
      assert.ok(e.castLeft > 0, 'still casting');
      return;
    }
    assert.equal(e.castLeft, 0, 'the cast ended at the strike');
    assert.ok(!(e.atkStandUntil > h.b.time), 'it stands no longer');
    assert.ok(a.left <= a.cd + 1e-9 && a.left > a.cd - 4 * TICK, `the skill's cooldown restarted then (${a.left} of ${a.cd})`);
    assert.ok(e.atkCd > 0, 'the main attack\'s cooldown is not refunded');
  });
}

test('a skill with its own trigger searches once every SEARCH_TARGET_TICKS; an unavailable one does not search', () => {
  const { h, e, a } = giant();
  assert.equal(e.mem.ab.sk.StunAttack.cast.trig, 'search');
  const asked = [];
  a.cond = () => { asked.push(h.b.tickCount); return false; };
  e.profile.canTarget = () => false;   // (its normal attack finds nobody: every tick is an attack slot)
  let on = false;
  a.avail = () => on;
  a.left = 0;
  for (let i = 0; i < 30; i++) h.step();
  assert.equal(asked.length, 0, 'not searched while it is not available');
  on = true;
  for (let i = 0; i < 12; i++) h.step();
  assert.equal(asked.length, 12 / SEARCH_TARGET_TICKS);
  assert.ok(asked.slice(1).every((t, i) => t - asked[i] === SEARCH_TARGET_TICKS), asked.join());
});

test('a skill without a trigger waits for the attack trigger\'s find, unless its enemy is blocked', () => {
  const slot = (blocked, found) => {
    const { h, e, a, u } = giant({ trig: 'main' });
    a.left = 0;
    a.cond = () => true;
    if (blocked) e.blockedBy = u;
    const c = { enemy: e, found, cast: null };
    h.b.emit('enemySkillSlot', c);
    return !!c.cast;
  };
  assert.deepEqual([slot(false, false), slot(false, true), slot(true, false)], [false, true, true]);
});

/** Enemy `key` beside a blocker (9, 5) and a neighbour of it (9, 4), stepped until its skill `name` is cast. */
function caster(key, name, x) {
  const h = makeBattle({
    content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600,
    defs: { chess: { t_wall: { ...WALL, stats: { ...WALL.stats, blockCnt: 3 } } }, enemies: { [key]: E[key] } }, kits: { t_wall: () => ({ trait: { noAttack: true } }) },
    enemies: [], units: [{ chessId: 't_wall', row: 9, col: 5 }, { chessId: 't_wall', row: 9, col: 4, uid: 2 }],
  });
  const e = h.spawn(key, { pos: [9, x], routeIndex: 0, mods: { speedMul: 0 } });
  h.step();
  for (let i = 0; i < 900 && e.mem.ab.casting?.a.name !== name; i++) h.step();
  return { h, e };
}

test('腐败骑士 ChargeAttack: its blocker gone before the blow, no blow falls on the cross', () => {
  for (const gone of [false, true]) {
    const { h, e } = caster('enemy_1513_dekght', 'ChargeAttack', 5.5);
    assert.equal(e.mem.ab.casting?.a.name, 'ChargeAttack');
    const near = h.b.allies().find((u) => u.tileC === 4), t = e.blockedBy;
    assert.ok(t && t.tileC === 5, 'blocked');
    if (gone) h.b.kill(t, null);
    const hp = near.hp;
    const s = e.mem.ab.sk.ChargeAttack, until = h.b.time + enemiesMod.castStrikeAt(e, s.cast, s.bb) + 3 * TICK;
    let blows = 0;
    const fx = h.b.fx.bind(h.b);
    h.b.fx = (kind, p) => { if (kind === 'explode' && p.kind === 'chargeAttack') blows += 1; return fx(kind, p); };
    while (h.b.time < until) h.step();
    assert.deepEqual([blows, near.hp < hp], gone ? [0, false] : [1, true]);
    if (gone) assert.equal(e.castLeft, 0, 'the cast ended');
  }
});

/** 假想敌：管 / 弦 with one “余音” of its form, stepped until its skill is cast (`skill`) or its normal attack swings. */
function pipe(key, form, skill) {
  const h = makeBattle({
    content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600,
    defs: { chess: { t_wall: WALL }, enemies: { [key]: E[key], enemy_9023_acdums: E.enemy_9023_acdums } }, kits: { t_wall: () => ({ trait: { noAttack: true } }) },
    enemies: [], units: [{ chessId: 't_wall', row: 9, col: 1 }],
  });
  const e = h.spawn(key, { pos: [9, 9], routeIndex: 0, mods: { speedMul: 0 } });
  const echo = h.spawn('enemy_9023_acdums', { pos: [9, 6], routeIndex: 0, mods: { speedMul: 0 } });
  h.step();
  for (const o of h.b.aliveEnemies()) if (o.defId === 'enemy_9023_acdums') bossesMod.setEchoForm(h.b, o, form);
  let swings = 0;
  const ev = h.b._ev.bind(h.b);
  h.b._ev = (x, ...r) => { if (x[0] === 'swing' && x[1] === e.id) swings += 1; return ev(x, ...r); };
  const a = e.mem.ab.list.find((x) => x.name === '1');
  a.avail = () => skill;
  if (skill) a.left = 0;
  for (let i = 0; i < 900 && !(skill ? e.mem.ab.casting : swings); i++) h.step();
  return { h, e, a, echo, swings: () => swings };
}

for (const [key, form] of [['enemy_9021_acduml', 'dark'], ['enemy_9022_acdumm', 'gold']]) {
  test(`${key} 1: every echo gone at the strike ends the cast there and its cooldown restarts`, () => {
    for (const gone of [false, true]) {
      const { h, e, a, echo } = pipe(key, form, true);
      assert.ok(e.mem.ab.casting && e.castLeft > 0, 'cast as the engine\'s');
      const s = e.mem.ab.sk['1'], t0 = h.b.time;
      const at = enemiesMod.castStrikeAt(e, s.cast, s.bb), len = enemiesMod.castLength(e, s.cast, s.bb);
      assert.ok(len > at + 6 * TICK);
      if (gone) for (const o of h.b.aliveEnemies()) if (o.defId === echo.defId) h.b.kill(o, null);
      while (h.b.time < t0 + at + 2 * TICK) h.step();
      assert.equal(e.castLeft > 0, !gone, gone ? 'over at the strike' : 'the cast plays on');
      if (gone) assert.ok(a.left <= a.cd + 1e-9 && a.left > a.cd - 4 * TICK, `its cooldown restarted then (${a.left} of ${a.cd})`);
    }
  });
}

test('假想敌：管: a normal attack whose target is gone at a shot ends there and its cooldown comes back', () => {
  for (const gone of [false, true]) {
    const { h, e, echo, swings } = pipe('enemy_9021_acduml', 'dark', false);
    assert.equal(swings(), 1);
    const n0 = e.stats.attacks;   // (one swung as it came, before its echo had its form)
    const at = enemiesMod.castStrikeAt(e, e.def.raw.attackAnim, null);
    if (gone) for (const o of h.b.aliveEnemies()) if (o.defId === echo.defId) h.b.kill(o, null);
    const until = h.b.time + at + 4 * TICK;
    while (h.b.time < until) h.step();
    assert.deepEqual([swings(), e.stats.attacks - n0], gone ? [2, 0] : [1, 1]);   // (gone: at the operator now)
  }
});

test('鼠王 Mark: a unit gone at the spell is not marked; both gone, the cast ends there', () => {
  for (const dead of [0, 1, 2]) {
    const lo = { ...WALL, id: 't_lo', stats: { ...WALL.stats, maxHp: 1e6 } };
    const h = makeBattle({
      content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600,
      defs: { chess: { t_wall: WALL, t_lo: lo }, enemies: { enemy_1509_mousek: E.enemy_1509_mousek } },
      kits: { t_wall: () => ({ trait: { noAttack: true } }), t_lo: () => ({ trait: { noAttack: true } }) },
      enemies: [], units: [{ chessId: 't_wall', row: 9, col: 1 }, { chessId: 't_lo', row: 9, col: 3, uid: 2 }],
    });
    const e = h.spawn('enemy_1509_mousek', { pos: [9, 9], routeIndex: 0, mods: { speedMul: 0 } });
    h.step();
    for (let i = 0; i < 300 && e.mem.ab.casting?.a.name !== 'Mark'; i++) h.step();
    assert.equal(e.mem.ab.casting?.a.name, 'Mark');
    const t0 = h.b.time, s = e.mem.ab.sk.Mark, at = enemiesMod.castStrikeAt(e, s.cast.subs[0], s.bb);
    const [low, high] = [...h.b.allies()].sort((p, q) => p.s.maxHp - q.s.maxHp);
    if (dead > 0) h.b.kill(low, null);
    if (dead > 1) h.b.kill(high, null);
    while (h.b.time < t0 + at + 2 * TICK) h.step();
    assert.equal(e.castLeft > 0, dead < 2, `${dead} gone`);
    assert.deepEqual([!!high.findBuff('ab:mousekMark[a]'), !!high.findBuff('ab:mousekMark[b]'), !!low.findBuff('ab:mousekMark[a]')],
      [[false, true, true], [false, true, false], [false, false, false]][dead], `${dead} gone`);
  }
});

test('“自在” ShieldBurst: cast only with a ground unit in its circle', () => {
  const seen = (x) => {
    const h = makeBattle({
      content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600,
      defs: { chess: { t_wall: WALL }, enemies: { enemy_1517_xi: E.enemy_1517_xi } }, kits: { t_wall: () => ({ trait: { noAttack: true } }) },
      enemies: [], units: [{ chessId: 't_wall', row: 9, col: 3 }],
    });
    const e = h.spawn('enemy_1517_xi', { pos: [9, x], routeIndex: 0, mods: { speedMul: 0 } });
    for (let i = 0; i < 36 / TICK; i++) { h.step(); if (e.mem.ab.casting?.a.name === 'ShieldBurst') return true; }
    return false;
  };
  assert.deepEqual([seen(5), seen(9)], [true, false]);
});
