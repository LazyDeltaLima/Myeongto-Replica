// test/content/op_caledo.test.js — 칼레이도 (char_4169_caledo, CN only; kit ops/op-caledo.js): a tier-1 piece the 规程 update of
// 2026-12-02 adds, written before its tables (tools/build-data.mjs PRE_TABLE_PIECES) and its chess chess_char_1_20_a|b since:
// both forms, both skills, the talent, PRP-X, and the real match path with each skill chosen in 干员调配.
// Run: node --test test/content/op_caledo.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACT3, ACT3_ON_BASE_FIELD, field, done, cast, pieceRec } from '../helpers/seasonPieces.js';
import { burstElementOf } from '../../server/sim/damage.js';
import { legalTileFor, makeMatch } from '../match/harness.js';
import { checkLoadout } from '../../shared/protocol.js';

const CHAR = 'char_4169_caledo';
const A = 'chess_char_1_20_a', B = 'chess_char_1_20_b';
const FORMS = [A, B];
const S1 = 'skchr_caledo_1', S2 = 'skchr_caledo_2';
const near = (a, b, m, e = 1e-6) => assert.ok(Math.abs(a - b) < e * Math.max(1, Math.abs(b)), `${m}: ${a} vs ${b}`);
const bbOf = (id, sk) => pieceRec(id, sk === S1 ? 0 : 1).skills.find((s) => s.skillId === sk).bb;
const rampageOn = (h, e) => h.hooksOf('damaged').filter((c) => c.target === e && c.type === 'element' && c.dmg?.element === 'rampage');
/** Three enemies she blocks, at her tile and beside it. */
const blockedThree = (h) => [h.spawn('enemy_dummy', { pos: [10, 4] }), h.spawn('enemy_dummy', { pos: [10, 4] }), h.spawn('enemy_dummy', { pos: [10, 4] })];

test('the chess: tier 1 at (E1 Lv55 rank 4 / E2 Lv50 rank 7 with PRP-X), both skills, the 受击回复 S1', () => {
  assert.equal(ACT3.backups.units[CHAR]?.preTable, undefined, 'the tables list her: no pre-table unit (tools/build-data.mjs PRE_TABLE_PIECES)');
  assert.equal(ACT3.backups.diy.ownedPool.includes(CHAR), false, 'no 自选 pick');
  const a = ACT3.chess[A], b = ACT3.chess[B];
  for (const r of [a, b]) assert.equal(r.charId, CHAR);
  assert.equal(a.tier, 1);
  assert.deepEqual(a.bonds, ['emptyShip']);
  assert.deepEqual(a.status, { phase: 1, level: 55, skillLevel: 4, equipLevel: 0 });
  assert.deepEqual(b.status, { phase: 2, level: 50, skillLevel: 7, equipLevel: 1 });
  assert.equal(b.module.id, 'uniequip_002_caledo');
  assert.equal(b.module.active, true);
  assert.equal(b.trait.bb.ep_damage_scale, 1.15);
  for (const r of [a, b]) assert.deepEqual(r.skills.map((s) => s.skillId), [S1, S2]);
});

test('S1: the next attack strikes every enemy she blocks at atk_scale and gives each ATK × ep_damage_ratio 狂躁损伤', () => {
  for (const id of FORMS) {
    const b = bbOf(id, S1);
    const { h, u } = field(id, { skill: 0 });
    const es = blockedThree(h);
    h.runUntil(() => es.every((e) => e.blockedBy === u), 3);
    cast(u);
    const atk = u.s.atk;
    h.runUntil(() => es.every((e) => rampageOn(h, e).length > 0), 5);
    const prp = id === B ? pieceRec(B).trait.bb.ep_damage_scale : 1;   // PRP-X: she blocks them
    for (const e of es) {
      near(rampageOn(h, e)[0].amount, atk * b.ep_damage_ratio * prp * e.s.elemTakenMul, `${id}: 狂躁损伤`);
      const phys = h.hooksOf('damaged').find((c) => c.target === e && c.type === 'phys' && c.dmg?.isSkill);
      assert.ok(phys, `${id}: struck by the skill attack`);
    }
    assert.equal(u.skill.active, false, `${id}: spent`);
    done(h);
  }
});

test('S2: ATK and max HP up, every blocked enemy struck with 狂躁损伤 per hit; hits taken fill her 狂躁 from the value and are cut', () => {
  for (const id of FORMS) {
    const b = bbOf(id, S2);
    const { h, u } = field(id, { skill: 1 });
    const atk0 = u.s.atk, hp0 = u.s.maxHp;
    cast(u);
    h.runUntil(() => u.skill.active && !u.skill._begin, 3);
    near(u.s.atk / atk0, 1 + b.atk, `${id}: ATK`, 1e-3);
    near(u.s.maxHp / hp0, 1 + b.max_hp, `${id}: max HP`, 1e-3);
    const es = blockedThree(h);
    h.runUntil(() => es.every((e) => e.blockedBy === u), 3);
    const n0 = es.map((e) => rampageOn(h, e).length);
    h.runUntil(() => es.every((e, i) => rampageOn(h, e).length > n0[i]), 5);
    const prp = id === B ? pieceRec(B).trait.bb.ep_damage_scale : 1;   // PRP-X: she blocks them
    for (const e of es) near(rampageOn(h, e).at(-1).amount, u.s.atk * b['attack@ep_damage_ratio'] * prp * e.s.elemTakenMul, `${id}: per hit`);
    // a hit taken: 狂躁 = calculated value × ep_damage_ratio (before the cut), HP takes × (1 − damage_resistance)
    // (she still blocks: the elite's PRP-X raises her own 狂躁 too — the 元素损伤 she deals)
    u.elem.rampage = 0;   // (the dummies' own blows have filled some)
    const g0 = u.elem.rampage, before = u.hp;
    h.b.dealDamage(null, u, { amount: 1000, type: 'phys' });
    const taken = Math.max(1000 * 0.05, 1000 - u.s.def);
    near(u.elem.rampage - g0, taken * b.ep_damage_ratio * u.s.elemTakenMul * prp, `${id}: 狂躁 from the value`, 1e-3);
    near(before - u.hp, taken * (1 - b.damage_resistance), `${id}: the cut`, 1e-3);
    done(h);
  }
});

test('S2 off: a hit taken is neither converted nor cut', () => {
  const { h, u } = field(A, { skill: 1 });
  const before = u.hp;
  h.b.dealDamage(null, u, { amount: 1000, type: 'phys' });
  assert.equal(u.elem.rampage, 0);
  near(before - u.hp, Math.max(50, 1000 - u.s.def), 'whole');
  done(h);
});

test('T1: in an element burst HP/s of max HP — hp_ratio_2 in 狂躁, hp_ratio_1 in another — and off when the burst ends', () => {
  for (const id of FORMS) {
    const t = pieceRec(id).talents[0].bb;
    for (const [el, rate] of [['rampage', t.hp_ratio_2], ['neural', t.hp_ratio_1]]) {
      const { h, u } = field(id, { skill: 0 });
      h.b.dealDamage(null, u, { type: 'element', element: el, amount: 1e4 });
      assert.equal(burstElementOf(u), el, `${id} ${el}: bursting`);
      const buff = u.buffs.find((x) => x.key === 'caledo_t_1');
      assert.ok(buff, `${id} ${el}: on`);
      near(buff.mods.hpRegenRatio, rate, `${id} ${el}: rate`);
      h.run(20);   // (every burst of an operator is over by then)
      assert.equal(burstElementOf(u), null, `${id} ${el}: over`);
      assert.ok(!u.buffs.some((x) => x.key === 'caledo_t_1'), `${id} ${el}: off`);
      done(h);
    }
  }
});

test('S2 + T1: a burn burst\'s arts hit, converted into her 狂躁, bursts 狂躁 inside it — the talent takes hp_ratio_2 (备注 「同时有多个元素爆发」)', () => {
  for (const id of FORMS) {
    const t = pieceRec(id).talents[0].bb;
    const { h, u } = field(id, { skill: 1 });
    cast(u);
    h.runUntil(() => u.skill.active && !u.skill._begin, 3);
    u.elem.rampage = u.gaugeMax - 1;
    h.b.dealDamage(null, u, { type: 'element', element: 'burn', amount: 1e4 });
    assert.ok(u.buffs.some((x) => x.key === 'burnBurst') && u.buffs.some((x) => x.key === 'rampageBurst'), `${id}: both bursts run`);
    assert.equal(burstElementOf(u), 'rampage', `${id}: the break element is the inner 狂躁`);
    near(u.buffs.find((x) => x.key === 'caledo_t_1').mods.hpRegenRatio, t.hp_ratio_2, `${id}: rate`);
    done(h);
  }
});

test('PRP-X (elite): her 元素损伤 × ep_damage_scale while she blocks, not otherwise; the normal form has none', () => {
  for (const [id, scale] of [[A, 1], [B, 1.15]]) {
    const { h, u } = field(id, { skill: 0 });
    const far = h.spawn('enemy_dummy', { pos: [10, 7] });
    h.b.dealDamage(u, far, { type: 'element', element: 'rampage', amount: 100 });
    near(far.elem.rampage, 100 * far.s.elemTakenMul, `${id}: not blocking`);
    const e = h.spawn('enemy_dummy', { pos: [10, 4] });
    h.runUntil(() => e.blockedBy === u, 3);
    h.b.dealDamage(u, e, { type: 'element', element: 'rampage', amount: 100 });
    near(e.elem.rampage, 100 * scale * e.s.elemTakenMul, `${id}: blocking`);
    done(h);
  }
});

test('real match path: a 规程 match buys, places and fights her piece with each skill chosen in 干员调配 — no handler error', async () => {
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const data = ACT3_ON_BASE_FIELD;
  for (const skill of [0, 1]) {
    const loadout = checkLoadout({ [A]: { skill } }, (id) => data.chess[id]).loadout;
    const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true, loadout }];
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 5, data, season: 'act3autochess' }).start();
    h.toPrep(3, { band: 'band_amiya' });
    const m = h.m, ps = h.ps('p_0');
    for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
    ps.board.clear(); ps.hand.fill(null); ps.recompute();
    const piece = ps.acquireChess(A, { source: 'buy' });
    const [row, col] = legalTileFor(m, ps, A, new Set());
    assert.equal(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row, col }, dir: 'RIGHT' }).ok, true);
    const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'n1', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
    const bt = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
    for (let i = 0; i < 2400; i++) bt.step();
    const u = bt.allyUnits.find((x) => x.kind === 'op' && x.defId === A);
    assert.ok(u, 'on the field');
    assert.equal(u.def.charId, CHAR);
    assert.equal(u.skill?.id, skill ? S2 : S1);
    assert.deepEqual(bt.errors, [], 'no handler error');
    m.dispose?.();
  }
});
