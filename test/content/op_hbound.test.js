// test/content/op_hbound.test.js — 홈바운드 (char_4232_hbound, a tier-3 piece of 规程 (act3autochess); kit ops/op-hbound.js): both forms, both skills.
// Run: node --test test/content/op_hbound.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shotPath } from '../../server/sim/content/kits/shared/tier1.js';
import { ACT3, field, done, cast, realMatch } from '../helpers/seasonPieces.js';

const A = 'chess_char_3_05_a', B = 'chess_char_3_05_b';
const FORMS = [A, B];
const S1 = 'skchr_hbound_1', S2 = 'skchr_hbound_2';
const HIT = 'hbound_t_1[hitrate]', SLOW = 'hbound_s_1[dot]', HEAVY = 'hbound_s_2[heavy_damage]', SP = 'hbound_e_t_10';
const bbOf = (id, sk) => ACT3.chess[id].skills.find((s) => s.skillId === sk).bb;
const near = (a, b, m, e = 1e-6) => assert.ok(Math.abs(a - b) < e * Math.max(1, Math.abs(b)), `${m}: ${a} vs ${b}`);
const zoneDmg = (h, e) => h.hooksOf('damaged').filter((c) => c.target === e && c.dmg?.tags?.includes('zone'));
const zonesOf = (u) => u.mem.zones ?? [];
/** No plain attack: only the unit acts on the dummy. */
const quiet = (u) => { u.profile = { ...u.profile, noAttack: true }; u.atkCd = 1e9; };

test('the skill records: the charges of S1 (1, then 2) and S2 (1), a state cast with its strike', () => {
  assert.equal(ACT3.chess[A].skills[0].maxChargeTime, 1);
  assert.equal(ACT3.chess[B].skills[0].maxChargeTime, 2);
  for (const id of FORMS) for (const s of ACT3.chess[id].skills) {
    assert.equal(s.cast.mode, 'state', `${id} ${s.skillId}`);
    assert.ok(s.cast.hit > 0, `${id} ${s.skillId}`);
  }
  const { h, u } = field(B, { skill: 0 });
  assert.equal(u.skill.spec.kind, 'charges');
  done(h);
  const n = field(A, { skill: 0 });
  assert.equal(n.u.skill.spec.kind, 'instant');
  done(n.h);
});

test('S1: lands at speed 10 at its target, slows, ticks after its 0–1 s draw and each 1 s for its duration; arts, no source, ATK of the throw', () => {
  for (const id of FORMS) {
    const b = bbOf(id, S1);
    const { h, u } = field(id, { skill: 0 });
    quiet(u);
    const e = h.spawn('enemy_dummy', { pos: [10, 6] });
    cast(u);
    h.strike(u);
    const z = zonesOf(u)[0];
    assert.ok(z, `${id}: thrown`);
    assert.deepEqual([z.x, z.y], [e.x, e.y], `${id}: at the target`);
    const path = shotPath(u, ACT3.chess[id].shot.skills[0], { x: e.x, y: e.y });
    assert.ok(Math.abs(path.flight - 2 / 10) > 0.01, `${id}: from her muzzle, behind her as Skill_1 throws`);
    const turns = Math.ceil((path.flight * 10 - 0.1) / (10 / 30) - 1e-9);   // (within 0.1 of the spot: projectiles.js REACH)
    const atk = u.s.atk;
    h.step(turns - 1);
    assert.ok(!z.reached && !e.findBuff(SLOW), `${id}: nothing while it flies`);
    h.step();
    assert.ok(z.reached, `${id}: reached in turn ${turns}`);
    h.runUntil(() => !!e.findBuff(SLOW), 2);
    near(e.findBuff(SLOW).mods.moveMul, 1 + b.move_speed, `${id}: slow`);
    u.base.atk *= 10;
    u.markDirty();
    const entered = h.b.time;
    const delay = z.in.get(e).next;
    assert.ok(delay >= 0 && delay <= 1, `${id}: the first tick drawn in 0–1 s (${delay})`);
    h.runUntil(() => zoneDmg(h, e).length > 0, 2);
    const first = h.b.time - entered;
    assert.ok(first >= delay - 1e-6 && first <= delay + h.b.dt + 1e-6, `${id}: the first tick at its draw (${first} vs ${delay}), on the frame`);
    const c = zoneDmg(h, e)[0];
    assert.equal(c.type, 'arts', id);
    assert.equal(c.dmg.sourceless, true, id);
    near(c.amount, atk * b.atk_scale, `${id}: amount`);
    h.runUntil(() => !zonesOf(u).length, b.projectile_delay_time + 1);
    assert.ok(!e.findBuff(SLOW), `${id}: ends with the unit`);
    const n = zoneDmg(h, e).length;
    assert.ok(n >= b.projectile_delay_time - 1 && n <= b.projectile_delay_time, `${id}: ${n} ticks in ${b.projectile_delay_time} s`);
    done(h);
  }
});

test('the first tick in this mode: a fresh 0–1 s draw for each enemy that enters, each its own, ticking on the frame it falls on (op-hbound.js head, docs/rules/diy.md 홈바운드)', () => {
  const { h, u } = field(B, { skill: 0 });
  quiet(u);
  const es = [0, 1, 2, 3].map(() => h.spawn('enemy_dummy', { pos: [10, 6] }));
  cast(u);
  h.strike(u);
  h.runUntil(() => es.every((e) => !!e.findBuff(SLOW)), 2);
  const entered = h.b.time;
  const z = zonesOf(u)[0];
  const draws = es.map((e) => z.in.get(e).next);
  assert.ok(draws.every((d) => d >= 0 && d <= 1), `in 0–1 s: ${draws}`);
  assert.equal(new Set(draws).size, draws.length, `each its own: ${draws}`);
  const firstAt = es.map((e) => (zoneDmg(h, e).length ? 0 : null));
  while (h.b.time - entered < 1.2) {
    h.step(1);
    es.forEach((e, i) => { if (firstAt[i] == null && zoneDmg(h, e).length) firstAt[i] = h.b.time - entered; });
  }
  es.forEach((e, i) => {
    const t = firstAt[i];
    assert.ok(t != null && t >= draws[i] - 1e-6 && t < draws[i] + h.b.dt - 1e-6, `enemy ${i}: first tick ${t} on the first frame at or after its draw ${draws[i]} (a 0.1 s step comes up to 3 frames late)`);
  });
  done(h);
});

test('S1: slows of two units multiply; a flyer and a ground enemy outside the radius get nothing; leaving ends it', () => {
  const b = bbOf(B, S1);
  const { h, u } = field(B, { skill: 0 });
  quiet(u);
  const e = h.spawn('enemy_dummy', { pos: [10, 6] });
  const fly = h.spawn('enemy_fly', { pos: [10, 6] });
  const far = h.spawn('enemy_dummy', { pos: [10, 6 + b.projectile_range + 1] });
  cast(u);
  h.strike(u);
  h.runUntil(() => u.skill.active === false || u.skillStateUntil <= h.b.time, 3);
  cast(u);
  h.strike(u);
  h.runUntil(() => e.buffs.filter((x) => x.key === SLOW).length === 2, 3);
  near(e.s.moveMul ?? e.buffs.filter((x) => x.key === SLOW).reduce((m, x) => m * x.mods.moveMul, 1), (1 + b.move_speed) ** 2, 'two units');
  assert.ok(!fly.findBuff(SLOW), 'a flyer');
  assert.ok(!far.findBuff(SLOW), 'outside');
  const t = h.b.time;
  e.x = 2; e.y = 2;
  h.runUntil(() => !e.findBuff(SLOW), 1);
  assert.ok(h.b.time - t <= 0.45, 'gone at the next look');
  done(h);
});

test('S2: the light hit for all, the heavy one and its slow only from weight value on, taken back as the weight drops', () => {
  for (const id of FORMS) {
    const b = bbOf(id, S2);
    const { h, u } = field(id, { skill: 1 });
    quiet(u);
    const light = h.spawn('enemy_light', { pos: [10, 6] });
    const heavy = h.spawn('enemy_heavy', { pos: [11, 6] });
    assert.ok(b.projectile_range >= 2);
    cast(u);
    h.strike(u);
    h.runUntil(() => !!heavy.findBuff(HEAVY), 2);
    near(heavy.findBuff(HEAVY).mods.moveMul, 1 + b.move_speed, `${id}: heavy slow`);
    const st = zonesOf(u)[0].in.get(heavy);
    assert.ok(st.heavyNext - st.t >= 0 && st.heavyNext - st.t <= 1, `${id}: the heavy hit's first tick drawn in 0–1 s (${st.heavyNext - st.t})`);
    assert.ok(!light.findBuff(HEAVY), `${id}: not the light one`);
    h.run(2.2);
    const atk = zonesOf(u)[0].atk;
    const amounts = (e) => zoneDmg(h, e).map((c) => Math.round(c.amount));
    assert.deepEqual(new Set(amounts(light)), new Set([Math.round(atk * b.atk_scale)]), `${id}: light`);
    assert.deepEqual(new Set(amounts(heavy)), new Set([Math.round(atk * b.atk_scale), Math.round(atk * b.heavy_atk_scale)]), `${id}: heavy`);
    h.b.addBuff(heavy, { key: 'test:light', mods: { massFlat: -3 } });
    h.step(4);
    assert.ok(!heavy.findBuff(HEAVY), `${id}: taken back`);
    h.b.removeBuff(heavy, 'test:light');
    h.step(4);
    assert.ok(heavy.findBuff(HEAVY), `${id}: and given again`);
    done(h);
  }
});

test('T1: hit rate by weight, the smaller cut of several 홈바운드, one buff per enemy; an attack rolls once', () => {
  const t = ACT3.chess[B].talents[0].bb;
  assert.deepEqual([t.hitrate < 0, t.heavy_hitrate < t.hitrate, t.value], [true, true, 3]);
  const { h, u } = field(B, { skill: 1 });
  quiet(u);
  const light = h.spawn('enemy_light', { pos: [10, 6] });
  const heavy = h.spawn('enemy_heavy', { pos: [11, 6] });
  cast(u);
  h.strike(u);
  h.runUntil(() => !!light.findBuff(HIT) && !!heavy.findBuff(HIT), 2);
  near(light.findBuff(HIT).data.cut, -t.hitrate, 'light');
  near(heavy.findBuff(HIT).data.cut, -t.heavy_hitrate, 'heavy');
  assert.equal(light.buffs.filter((x) => x.key === HIT).length, 1);
  h.b.addBuff(light, { key: HIT, duration: 5, data: { cut: 0.01 } });
  h.run(0.4);
  near(light.findBuff(HIT).data.cut, 0.01, 'the smaller cut stays');
  done(h);
});

test('T1: an enemy in a unit misses its attacks at about the rate, one roll per attack', () => {
  const { h, u } = field(B, { skill: 1 });
  quiet(u);
  const e = h.spawn('enemy_biter', { pos: [10, 5] });
  cast(u);
  h.strike(u);
  h.runUntil(() => !!e.findBuff(HIT), 2);
  const cut = e.findBuff(HIT).data.cut;
  const swings = new Set(), landed = new Set();
  h.b.on('hit', (c) => { if (c.source === e && c.dmg?.isAttack) swings.add(c.dmg.attackId); }, { priority: 1000 });
  h.b.on('damaged', (c) => { if (c.source === e && c.dmg?.isAttack) landed.add(c.dmg.attackId); });
  u.s.maxHp = 1e9;
  u.hp = 1e9;
  h.run(25);
  assert.ok(swings.size >= 15, `swings ${swings.size}`);
  const missed = swings.size - landed.size;
  assert.ok(missed > 0, 'some miss');
  assert.ok(missed / swings.size < cut * 4, `${missed}/${swings.size} at ${cut}`);
  done(h);
});

test('the unit keeps acting after she falls', () => {
  const { h, u } = field(B, { skill: 1 });
  quiet(u);
  const e = h.spawn('enemy_dummy', { pos: [10, 6] });
  cast(u);
  h.strike(u);
  h.b.loseHp(u, u.hp + 1);
  h.step();
  assert.equal(u.alive, false);
  h.run(3);
  assert.ok(zoneDmg(h, e).length >= 2, 'ticks after she fell');
  done(h);
});

test('with nothing to pick on the ground: the farthest tile straight ahead (a flyer in range fires the skill)', () => {
  const { h, u } = field(A, { skill: 0 });
  quiet(u);
  h.spawn('enemy_fly', { pos: [10, 5] });
  cast(u);
  h.strike(u);
  const z = zonesOf(u)[0];
  assert.deepEqual([z.x, z.y], [6, 10]);
  done(h);
});

test('the child of the ability group is picked as the cast starts: its enemy gone before the strike, the unit goes where it stood; an enemy that comes in after the cast changes nothing (`_emitToInputPosWhenTargetIsInvalid`, docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 「다른 키트 여덟을 프리팹과 견줌」)', () => {
  const at = (h, u) => { h.strike(u); const z = zonesOf(u)[0]; return [z.x, z.y]; };
  {
    const { h, u } = field(A, { skill: 0 });
    quiet(u);
    const e = h.spawn('enemy_dummy', { pos: [10, 5] });
    h.step();
    cast(u);
    assert.ok(u.skill.castPick.enemy === e);
    e.alive = false;
    assert.deepEqual(at(h, u), [5, 10], 'where the enemy of the cast stood');
    done(h);
  }
  {
    const { h, u } = field(A, { skill: 0 });
    quiet(u);
    const e = h.spawn('enemy_dummy', { pos: [10, 5] });
    h.step();
    cast(u);
    h.spawn('enemy_dummy', { pos: [10, 6] });
    e.x = 0; e.y = 12;
    assert.deepEqual(at(h, u), [0, 12], 'the enemy of the cast while it lives, out of her range too (`_alwaysIncludeTarget`)');
    done(h);
  }
  {
    const { h, u } = field(A, { skill: 0 });
    quiet(u);
    cast(u);
    h.spawn('enemy_dummy', { pos: [10, 5] });
    assert.deepEqual(at(h, u), [6, 10], 'HitTile: the farthest tile of the cast');
    done(h);
  }
});

test('ALC-X: SP + while a unit is out, in flight too, also a 쏜즈 더 로드스타 or 틴맨 one; the normal form has none', () => {
  const v = ACT3.chess[B].talents.find((t) => t.index === -1).bb.sp_recovery_per_sec;
  assert.equal(v, 0.1);
  const { h, u } = field(B, { skill: 1, more: [{ uid: 2, id: B, skill: 1, row: 9, col: 5 }] });
  quiet(u);
  h.step();
  assert.ok(!u.findBuff(SP), 'none out');
  h.unit(2).mem.tinZones = 1;
  h.step(2);
  assert.equal(u.findBuff(SP).mods.spRecoveryFlat, v, 'another alchemist\'s unit');
  h.unit(2).mem.tinZones = 0;
  h.step(2);
  assert.ok(!u.findBuff(SP));
  h.spawn('enemy_dummy', { pos: [10, 6] });
  cast(u);
  h.strike(u);
  h.step();
  assert.ok(u.findBuff(SP), 'her own, in flight');
  done(h);
  const n = field(A, { skill: 1 });
  n.u.mem.tinZones = 1;
  n.h.step(2);
  assert.ok(!n.u.findBuff(SP));
  done(n.h);
});

test('the real match path: bought, placed and fought', async () => {
  const u = await realMatch(A, 'char_4232_hbound');
  assert.ok(u.skill);
});

test('who comes in later is taken in the step it enters, and let go in the step it leaves (AuraHitBehaviour: collider events, not its 10-frame look)', () => {
  const { h, u } = field(B, { skill: 0 });
  quiet(u);
  const e = h.spawn('enemy_dummy', { pos: [10, 6] }), late = h.spawn('enemy_dummy', { pos: [13, 9] });
  cast(u);
  h.strike(u);
  h.runUntil(() => !!e.findBuff(SLOW), 2);
  for (let i = 0; i < 4; i++) {
    h.step(3);   // (never in step with a 10-frame look)
    late.x = 6; late.y = 10;
    h.step();
    assert.ok(late.findBuff(SLOW), `in: ${i}`);
    late.x = 9; late.y = 13;
    h.step();
    assert.ok(!late.findBuff(SLOW), `out: ${i}`);
  }
  done(h);
});
