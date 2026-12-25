// Unreleased funnel drones add damage to the caster's attack (PRTS 分支特性信息 驭械术师).
// Controlled Battle inputs; the production Match / browser reproduction is recorded separately.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { makeBattle, chessRec, enemyRec, checkInvariants, castNow } from '../helpers/battleHarness.js';
import { CLIENT_TICK } from '../../server/sim/projectiles.js';
import { hitCount } from '../../server/sim/content/enemies/helpers.js';
import { bodyInKeys } from '../../server/sim/body.js';
import { FREEZE_RES_DOWN } from '../../server/sim/constants.js';
import { DRONE_TAG } from '../../server/sim/content/kits/ops/op-kjera.js';
import { FREE_TAG } from '../../server/sim/content/kits/ops/op-whitw2.js';

const near = (a, b, label, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${label}: ${a} vs ${b}`);
const ordinary = ['2_10', '3_13', '3_20', '4_03', '6_18'].flatMap((id) => ['a', 'b'].map((f) => ({ chessId: `chess_char_${id}_${f}` })));

function field(unit, enemy = {}, opts = {}) {
  const h = makeBattle({
    seed: 3, autoFinish: false, timeLimit: 120, captureNoisy: true, hooks: ['damaged', 'attack'],
    defs: { enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e8, speed: 0, mass: 0, ...enemy }) } },
    units: [{ uid: 1, row: 10, col: 4, ...unit }], ...opts,
  });
  h.step();
  return { h, u: h.unit(1), e: h.spawn('enemy_dummy', { pos: [10, 6] }) };
}
const mine = (h, u) => h.hooksOf('damaged').filter((c) => c.source === u);
const volleys = (h, u) => {
  const out = new Map();
  for (const c of mine(h, u)) {
    const key = c.dmg.attackId;
    if (key > 0) { const l = out.get(key) ?? []; l.push(c); out.set(key, l); }
  }
  return [...out.values()];
};
function done(h) { checkInvariants(h.b); assert.deepEqual(h.b.errors, []); }

test('all normal/elite funnel casters: a body hit plus a separate ramped addition', () => {
  for (const unit of ordinary) {
    const { h, u, e } = field(unit);
    h.run(3);   // (the operator projectiles fly at their client speeds: Lolo's second volley lands at 2.03 s)
    const vs = volleys(h, u);
    assert.ok(vs.length >= 2, `${u.defId}: two attacks`);
    for (const [i, v] of vs.slice(0, 2).entries()) {
      assert.equal(v.length, 2, `${u.defId}: body and drone, attack ${i + 1}`);
      const body = v.find((c) => c.dmg.isAttack), drone = v.find((c) => !c.dmg.isAttack);
      assert.ok(body.dmg.isAttack && !body.dmg.tags.includes('addition'));
      assert.ok(!drone.dmg.isAttack && drone.dmg.tags.includes('addition') && drone.dmg.tags.includes('funnel'));
      const crit = u.def.charId === 'char_4054_malist' ? u.def.talents[0].bb.atk_scale : 1;
      assert.ok([u.s.atk, u.s.atk * crit].some((n) => Math.abs(body.amount - n) < 1e-6));
      // 至简's talent rolls for each damage of its own
      const roll = crit > 1 && drone.amount / u.s.atk > (u.profile.funnel.init + i * u.profile.funnel.delta) + 1e-6 ? crit : 1;
      near(drone.amount / u.s.atk / roll, u.profile.funnel.init + i * u.profile.funnel.delta, 'independent drone ramp');
    }
    near(1e8 - e.hp, mine(h, u).reduce((sum, c) => sum + c.amount, 0), 'actual HP agrees with all damage events');
    done(h);
  }
});

test('Lolo ATK 283: each component passes through RES, hit-count HP and a one-hit barrier separately', () => {
  for (const mode of ['plain', 'res', 'times', 'barrier']) {
    const { h, u, e } = field({ chessId: 'chess_char_2_10_a' }, { res: mode === 'res' ? 50 : 0, hp: mode === 'times' ? 100 : 1e8 });
    near(u.s.atk, 283, 'unbuffed Lolo');
    if (mode === 'times') hitCount(h.b, e, true);
    if (mode === 'barrier') h.b.addBuff(e, { key: 'test:barrier', shieldHits: 1 });
    h.run(0.9);   // (her attack trigger searches every 3 ticks: ai.js attackSearch)
    const loss = (mode === 'times' ? 100 : 1e8) - e.hp;
    near(loss, { plain: 339.6, res: 169.8, times: 2, barrier: 283 }[mode]   /* 洛洛's drone stands nearer: its shot lands first and takes the barrier */, mode);
    assert.equal(h.hooksOf('attack').filter((c) => c.attacker === u).length, 1, 'one attack action');
    done(h);
  }
});

test('unreleased attribute skills keep a body hit; released Kjera drones and Lolo S2 do not gain one', () => {
  // S1 (skillIndex 0) keeps the unreleased pair. S2 (skillIndex 1) releases the drone; rockrock-s2-lock covers it.
  for (const id of ['chess_char_2_10_a', 'chess_char_2_10_b']) {
    const { h, u } = field({ chessId: id, skillIndex: 0 });
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => u.skill.active, 2));
    const start = mine(h, u).length;
    h.run(2);
    const active = mine(h, u).slice(start);
    assert.ok(active.some((c) => c.dmg.isAttack && !c.dmg.tags.includes('addition')), `${id} S1: body`);
    assert.ok(active.some((c) => c.dmg.tags.includes('funnel')), `${id} S1: drone`);
    for (const v of volleys(h, u)) assert.equal(v.length, 2, `${id}: one pair per attack`);
    done(h);
  }
  for (const id of ['chess_char_3_20_a', 'chess_char_3_20_b', 'chess_char_4_03_a', 'chess_char_4_03_b']) { // (4_03: the hidden twin, the same kit)
    const { h, u } = field({ chessId: id });
    h.run(2);
    const before = mine(h, u).filter((c) => c.dmg.tags?.includes('funnel'));
    assert.ok(before.length >= 1, `${id}: a pre-skill drone hit`);
    const preScale = before.at(-1).amount / u.s.atk;
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => u.skill.active, 5));
    const t0 = h.b.time;
    h.run(2);
    const full = u.s.atk * u.s.atkScaleMul;
    const later = mine(h, u).filter((c) => c.t + 1e-9 >= t0 - h.b.dt);
    const body = later.filter((c) => c.dmg.isAttack && !c.dmg.isSkill && !(c.dmg.tags || []).includes('funnel'));
    const drones = later.filter((c) => (c.dmg.tags || []).includes(DRONE_TAG));
    assert.ok(body.length > 0, `${id}: the operator's own hit`);
    assert.ok(drones.length >= 2, `${id}: both released drones`);
    for (const c of body) {
      near(c.amount, full, `${id} body is 100% ATK`);
      assert.ok(!(c.dmg.tags || []).includes('addition'));
    }
    for (const c of drones) {
      assert.ok(c.dmg.isSkill && !c.dmg.isAttack && c.type === 'arts', `${id}: drone skill hit`);
      assert.ok(!(c.dmg.tags || []).includes('addition') && !(c.dmg.tags || []).includes('funnel'));
      const r = c.amount / full;
      assert.ok(r + 1e-6 >= u.profile.funnel.init && r <= u.profile.funnel.max + 1e-6, `${id} drone scale ${r}`);
    }
    const first = drones[0].amount / full;
    assert.ok(first > u.profile.funnel.init + 1e-6 && first + 1e-6 >= Math.min(u.profile.funnel.max, preScale + u.profile.funnel.delta) - 1e-6,
      `${id} continues the pre-skill ramp (${first} after ${preScale})`);
    done(h);
  }
});

test('Whitw2 S1 passive and head-wolf stage 3: only the drone count grows', () => {
  for (const id of ['chess_char_6_18_a', 'chess_char_6_18_b']) {
    const { h, u } = field({ chessId: id, skillIndex: 0 });
    h.run(0.9);   // (her attack trigger searches every 3 ticks: ai.js attackSearch)
    assert.equal(volleys(h, u)[0].filter((c) => c.dmg.isAttack).length, 1);
    assert.equal(volleys(h, u)[0].filter((c) => c.dmg.tags.includes('funnel')).length, 2);
    // Controlled input keeps S1 off while its deployment-time talent progresses.
    h.b.addBuff(u, { key: 'test:no-skill', flags: { silence: true } });
    h.run(65);
    assert.equal(u.mem.wolfStage, 3);
    const last = volleys(h, u).at(-1);
    assert.equal(last.filter((c) => c.dmg.isAttack).length, 1);
    assert.equal(last.filter((c) => c.dmg.tags.includes('funnel')).length, 3);
    done(h);
  }
});

test('Minimalist charged S2: two shots, each with its own drone, and the ramp steps with each', () => {
  for (const id of ['chess_char_3_13_a', 'chess_char_3_13_b']) {
    const { h, u } = field({ chessId: id });
    u.skill.gainSp(999);
    h.run(2);
    // (her own first shots: her ramp starts with them; the last one may still be in flight)
    const vs = volleys(h, u).filter((v) => v[0].dmg.isSkill && v.length === 2);
    assert.ok(vs.length >= 2);
    const crit = u.def.talents[0].bb.atk_scale, k = u.def.skill.bb.atk_scale, f = u.profile.funnel, plain = (c, one) => (Math.abs(c.amount - one * crit) < 1e-6 ? c.amount / crit : c.amount);
    for (const [i, v] of vs.entries()) {
      assert.equal(v.length, 2);
      const body = v.filter((c) => c.dmg.isAttack), drone = v.filter((c) => c.dmg.tags.includes('funnel'));
      assert.equal(body.length, 1); assert.equal(drone.length, 1);
      const ramp = Math.min(f.max, f.init + i * f.delta);
      near(plain(body[0], u.s.atk * k), u.s.atk * k, 'a body hit');
      near(plain(drone[0], u.s.atk * k * ramp), u.s.atk * k * ramp, 'a drone hit, one step up from the shot before');
    }
    done(h);
  }
});

test('Whitw2 S1 on: her own shot alone, two drones on their own timers until their enemy walks (client M1FunnelRemoteAttack, Whitw2S1HitBehaviour)', () => {
  for (const id of ['chess_char_6_18_a', 'chess_char_6_18_b']) {
    const { h, u, e } = field({ chessId: id, skillIndex: 0 }, { speed: 1 });
    e.pauseUntil = Infinity;   // (it stays where it is; `walks` is what the drones see)
    let walks = false;
    Object.defineProperty(e, 'moving', { get: () => walks, set() {}, configurable: true });
    assert.ok(castNow(u.skill, 'test', { free: true }));
    const hits = () => mine(h, u).filter((c) => c.dmg.tags.includes(FREE_TAG));
    assert.ok(h.runUntil(() => hits().length > 0, 3));
    const t1 = hits()[0].t, iv = u.s.interval;
    // her stun stops her attack and not the drones
    h.b.applyStatus(u, 'stun', { duration: 2 * iv });
    h.run(2 * iv + 0.1);
    const t = [...new Set(hits().map((c) => c.t))];
    assert.equal(t.length, 3, `${id}: ${t}`);
    for (let i = 0; i < 3; i++) near(t[i], t1 + i * iv, `${id}: one hit per attack interval`, 1.5 / 30);
    assert.equal(hits().length, 6, `${id}: both drones each time ${hits().map((c) => `${c.t.toFixed(2)}:${c.target.id}`)}`);
    assert.equal(mine(h, u).filter((c) => c.t > t1 + 0.4 && c.dmg.isAttack).length, 0, `${id}: no shot of hers meanwhile`);
    assert.ok(mine(h, u).filter((c) => c.t > t1 + 1e-9).every((c) => !c.dmg.tags.includes('addition')), `${id}: no attached drone`);
    // it walks: let go at once, no drone out while nothing stands still
    const n = hits().length;
    walks = true;
    h.run(2 * iv);
    assert.equal(hits().length, n, `${id}: a walking enemy is let go`);
    assert.equal(h.eventsOf('fx').filter((x) => x[1] === 'droneBack').length, 2);
    done(h);
  }
});

test('Whitw2 S2: one full-ATK body shot per attack, the drones out at her attack event and then on their own timers (client M2FunnelRemoteAttack)', () => {
  for (const id of ['chess_char_6_18_a', 'chess_char_6_18_b']) {
    const { h, u } = field({ chessId: id, skillIndex: 1 });
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => u.skill.active, 8));
    const t0 = h.b.time, n = 1 + u.def.skill.bb['attack@cnt'];
    h.run(3);
    const strike = h.hooksOf('attack').find((c) => c.attacker === u && c.t >= t0 - 1e-9);
    const hits = mine(h, u).filter((c) => c.dmg.tags.includes(FREE_TAG)), bodies = mine(h, u).filter((c) => c.dmg.isAttack && c.dmg.isSkill);
    near(hits[0].t, strike.t + 1 / 30, `${id}: the first hit comes a step after her attack event`);
    assert.equal(hits.filter((c) => c.t === hits[0].t).length, n, `${id}: every drone`);
    const t = [...new Set(hits.map((c) => c.t))];
    assert.ok(t.length >= 2);
    near(t[1] - t[0], u.s.interval, `${id}: then every attack interval`, 1.5 / 30);
    assert.ok(bodies.length >= 1 && bodies.every((c) => Math.abs(c.amount - u.s.atk * u.s.atkScaleMul) < 1e-4 && !c.dmg.tags.includes('addition')), `${id}: 100% bodies`);
    done(h);
  }
});

test('Kjera S2: a lock that leaves her range still takes drone hits, and the body does not follow it', () => {
  const route = {
    motion: 'FLY', start: [10, 6], end: [9, 2],
    steps: [{ t: 'wait', s: 1.2 }, { t: 'move', p: [12, 6] }, { t: 'wait', s: 20 }, { t: 'move', p: [9, 2] }],
  };
  for (const id of ['chess_char_3_20_a', 'chess_char_4_03_a']) {
    const h = makeBattle({
      seed: 4, autoFinish: false, timeLimit: 40, captureNoisy: true, hooks: ['damaged', 'attack'],
      defs: { enemies: { enemy_lock: enemyRec({ key: 'enemy_lock', hp: 1e8, speed: 1, motion: 'FLY' }) } },
      units: [{ uid: 1, row: 10, col: 4, chessId: id, carryState: { sp: 999 } }],
      enemies: [{ key: 'enemy_lock', route }],
    });
    h.step();
    const u = h.unit(1), e = h.enemies()[0];
    h.runUntil(() => !u.skill._begin && !u.skill._spell, 2);   // (after its begin clip: skills.js _beginCast)
    assert.ok(u.skill.active, `${id} opens on the carried SP`);
    assert.ok(h.runUntil(() => e.alive && !bodyInKeys(e, u.rangeKeySet), 8), `${id}: the lock leaves range`);
    h.run(1.5);
    const t = h.b.time, attacks = u.stats.attacks;
    h.run(3);
    assert.ok(e.alive && u.skill.active && !bodyInKeys(e, u.rangeKeySet));
    const out = mine(h, u).filter((c) => c.target === e && c.t + 1e-9 >= t);
    assert.ok(out.length > 0, `${id}: damage outside range`);
    assert.ok(out.every((c) => (c.dmg.tags || []).includes(DRONE_TAG) && c.dmg.isSkill && !c.dmg.isAttack), `${id}: drone only`);
    assert.equal(u.stats.attacks, attacks, `${id}: the body does not attack with nobody in range`);
    done(h);
  }
});

test('one attached volley: attack-SP, attack equipment and afterHit fire once while two damage instances share attackId', () => {
  const h = makeBattle({
    content: 'full', autoFinish: false, captureNoisy: true, hooks: ['damaged', 'attack'],
    defs: {
      chess: { test_funnel: chessRec({ id: 'test_funnel', profession: 'CASTER', subProf: 'funnel',
        rangeGrid: [[0, 0], [0, 1], [0, 2]], stats: { atk: 100, bat: 2 },
        skill: { spType: 'INCREASE_WHEN_ATTACK', spCost: 100, initSp: 0 } }) },
      enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 10000, speed: 0, mass: 0 }) },
    },
    units: [{ uid: 1, chessId: 'test_funnel', row: 10, col: 4, items: ['chess_item_4_03_e_a'] }],
  });
  h.step();
  const u = h.unit(1), e = h.spawn('enemy_dummy', { pos: [10, 6] });
  const callbacks = [];
  // Read-only callback observer on the controlled profile; no damage or attack is added by it.
  u.profile.afterHit = (b, source, target, ctx) => callbacks.push({ source, target, dealt: ctx.dealt });
  h.run(0.8);
  const hits = mine(h, u);
  assert.equal(hits.length, 2);
  assert.equal(hits[0].dmg.attackId, hits[1].dmg.attackId);
  assert.equal(h.hooksOf('attack').length, 1);
  assert.equal(u.stats.attacks, 1);
  assert.equal(u.skill.spType, 'attack');
  near(u.skill.spTotal, 1, 'one attack-SP gain');
  assert.equal(u.s.aspd, u.base.aspd + 1, 'one accelerator stack');
  assert.equal(callbacks.length, 1);
  near(callbacks[0].dealt, 100, "afterHit receives the body shot's damage: the drone's is another projectile");
  near(10000 - e.hp, 120, 'body and addition HP damage');
  done(h);
});

test('damage equipment: Pegasus riders stay bounded and burn sees both arts components without recursive attack events', () => {
  for (const items of [['chess_item_6_01_e_a', 'chess_item_5_09_e_a'], ['chess_item_4_09_e_a']]) {
    const { h, u, e } = field({ chessId: 'chess_char_2_10_a', items });
    h.run(0.9);   // (her attack trigger searches every 3 ticks: ai.js attackSearch)
    const main = mine(h, u).filter((c) => c.dmg.attackId > 0);
    assert.equal(main.length, 2, 'body plus drone');
    assert.equal(main[0].type, 'arts'); assert.equal(main[1].type, 'arts');
    assert.equal(h.hooksOf('attack').length, 1, 'riders are not extra attack actions');
    if (items.length === 2) {
      const credited = h.hooksOf('damaged').filter((c) => c.credit === u); // the riders are 无来源: credit, no source
      const riders = credited.filter((c) => c.dmg.tags.includes('item:pegasus'));
      assert.equal(riders.length, 1, 'the body only: the attached drone is 附加 damage ("仅在造成非附加伤害时"); no recursion');
      assert.ok(riders.every((c) => c.type === 'true' && !c.dmg.isAttack));
      near(1e8 - e.hp, credited.reduce((sum, c) => sum + c.amount, 0), 'all bounded damage agrees with HP');
    } else {
      near(e.elem.burn, 0.1 * main.reduce((sum, c) => sum + c.amount, 0), 'burn from body and drone arts damage');
    }
    done(h);
  }
});

test('lethal body or addition: one death and no remaining instances redirected to another target', () => {
  for (const hp of [200, 320]) {
    const { h, u, e } = field({ chessId: 'chess_char_2_10_a' }, { hp }, { hooks: ['damaged', 'attack', 'death', 'kill'] });
    const other = h.spawn('enemy_dummy', { pos: [11, 6] });
    h.run(0.9);   // (her attack trigger searches every 3 ticks: ai.js attackSearch)
    assert.equal(e.alive, false);
    const hits = mine(h, u);
    assert.equal(hits.length, 2);   // the drone's shot lands first, the body's kills
    assert.equal(hits[0].dmg.isAttack, false);
    assert.ok(hits.every((c) => c.target === e));
    near(hits.reduce((sum, c) => sum + c.amount, 0), 339.6, 'mitigated amounts before HP clamping');
    near(u.stats.dmg, hp, 'damage statistics count only HP actually removed');
    near(other.hp, hp, 'no transfer to a spare target');
    assert.equal(h.hooksOf('death').filter((c) => c.unit === e).length, 1);
    assert.equal(h.hooksOf('kill').filter((c) => c.victim === e && c.killer === u).length, 1);
    done(h);
  }
});

test('a target killed during projectile flight receives neither the body nor drone on impact', () => {
  const { h, u, e } = field({ chessId: 'chess_char_2_10_a' });
  assert.ok(h.runUntil(() => h.hooksOf('attack').length === 1, 1));
  assert.equal(mine(h, u).length, 0, 'projectile is still flying');
  h.b.kill(e, null);
  h.run(0.7);
  assert.equal(mine(h, u).length, 0);
  done(h);
});

test('Minimalist S2: one charge, two shots 0.2 s apart and a talent roll for each of the four arts instances', () => {
  for (const id of ['chess_char_3_13_a', 'chess_char_3_13_b']) {
    const { h, u } = field({ chessId: id });
    const original = h.b.rng.chance;
    let talentRolls = 0;
    h.b.rng.chance = (p) => { talentRolls++; return original(p); };
    u.skill.gainSp(999);
    h.run(1.2);
    const hits = mine(h, u);
    assert.equal(hits.length, 4);
    assert.ok(hits.every((c) => c.type === 'arts' && c.dmg.isSkill));
    assert.equal(new Set(hits.map((c) => c.dmg.attackId)).size, 2);
    assert.equal(u.skill.activations, 1);
    assert.equal(u.skill.charges, u.skill.maxCharges - 1);
    assert.equal(talentRolls, 4);
    const shots = h.hooksOf('attack');
    assert.deepEqual(shots.map((c) => c.spell), [0, 1]);
    done(h);
  }
});

test('Siracusa rolls once for each body, while two attached additions and its own riders do not roll again', () => {
  const { h, u } = field({ chessId: 'chess_char_6_18_a', skillIndex: 0 }, {}, {
    bonds: { siracusaShip: { count: 6, active: true, tier: 2, layers: 0 } },
  });
  const original = h.b.rng;
  let rolls = 0;
  h.b.rng = Object.assign(() => { rolls++; return original(); }, original);
  h.run(0.7);
  const attacks = h.hooksOf('attack').filter((c) => c.attacker === u).length;
  assert.ok(attacks > 0);
  assert.equal(mine(h, u).filter((c) => c.dmg.tags.includes('funnel')).length, attacks * 2);
  assert.equal(rolls, attacks, 'one ordinary-damage roll, no additional/rider recursion');
  done(h);
});

test('real product path (BattleSpec, act2 m01, a real wave): every ordinary 洛洛 volley is one body hit plus one drone addition', async () => {
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const { getDefaultSource } = await import('../../server/sim/simdata.js');
  const ds = getDefaultSource();
  const tpl = ds.getWave('act1autochess_05');
  const spawns = tpl.spawns.map((s) => ({ time: s.time, enemyKey: s.key, routeIndex: s.routeIndex, count: s.count, interval: s.interval }));
  const spec = buildBattleSpec({
    battleId: 'funnel', fieldId: 'n:p1', kind: 'normal', seed: 4242, modeId: 'mode_multi_hard', round: 5, stageId: 'act2autochess_m01',
    timeLimit: 110, players: [{ playerId: 'p1', seat: 0, side: 'L', colOffset: 0, bonds: {}, playerEffects: [], units: [
      { uid: 1, kind: 'chess', chessId: 'chess_char_2_10_a', row: 11, col: 6, dir: 'RIGHT', skillIndex: 0 },
      { uid: 2, kind: 'chess', chessId: 'chess_char_3_12_a', row: 10, col: 8, dir: 'RIGHT' },
    ] }], spawns, routes: tpl.routes, flags: {}, waveId: 'act1autochess_05',
  });
  const b = createBattleFromSpec(spec, ds, { recordEvents: false, quiet: true });
  const u = b.allyUnits.find((x) => x.uid === 1);
  const byAttack = new Map();
  b.on('damaged', (c) => {
    if (c.source !== u || !(c.dmg?.attackId > 0)) return;
    const l = byAttack.get(c.dmg.attackId) ?? [];
    l.push(c.dmg);
    byAttack.set(c.dmg.attackId, l);
  });
  for (let i = 0; i < 110 * 30 && !b.finished; i++) b.step();
  assert.equal(b.errors.length, 0);
  const volleysSeen = [...byAttack.values()].filter((l) => !l.some((d) => d.isSkill));
  assert.ok(volleysSeen.length > 5, `ordinary volleys (${volleysSeen.length})`);
  for (const l of volleysSeen) {
    if (l.length < 2) continue;   // a target killed by the body hit takes no addition
    assert.equal(l.filter((d) => d.isAttack && !d.tags.includes('funnel')).length, 1, 'one body hit');
    assert.equal(l.filter((d) => !d.isAttack && d.tags.includes('funnel') && d.tags.includes('addition')).length, 1, 'one drone addition');
  }
  assert.ok(volleysSeen.some((l) => l.length === 2), 'pairs');
});

test('耶拉 S2: both drones go out with one of her attacks, on its target, and first hit two steps after it, then every interval; after the enemy dies they wait for her next attack', () => {
  for (const id of ['chess_char_3_20_a', 'chess_char_3_20_b', 'chess_char_4_03_a']) {
    const h = makeBattle({
      seed: 3, autoFinish: false, timeLimit: 60, captureNoisy: true, hooks: ['damaged', 'attack'],
      defs: { enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e8, speed: 0, mass: 0, motion: 'FLY' }) } },
      units: [{ uid: 1, row: 10, col: 4, chessId: id, carryState: { sp: 0 } }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 6] }, { key: 'enemy_dummy', pos: [10, 5] }],
    });
    h.step();
    const u = h.unit(1), [a, b] = h.enemies();
    h.b.addBuff(a, { key: 'test:taunt', mods: { taunt: 5 } });
    u.skill.gainSp(999); castNow(u.skill, 'test');
    h.runUntil(() => u.skill.active, 2);
    assert.ok(u.mem.kjeraRel.drones.every((d) => d.lock === null), `${id}: nothing out at the skill start`);
    const attacks = [], drones = [];
    h.b.on('attack', (c) => { if (c.attacker === u) attacks.push({ t: h.b.time, target: c.targets?.[0] }); });
    h.b.on('damaged', (c) => { if (c.source === u && c.dmg?.tags?.includes(DRONE_TAG)) drones.push({ t: h.b.time, target: c.target }); });
    assert.ok(h.runUntil(() => drones.length >= 2, 5), `${id}: drone hits`);
    assert.ok(attacks.length >= 1 && attacks[0].t <= drones[0].t + 1e-9, `${id}: not before her first attack`);
    assert.ok(drones.slice(0, 2).every((d) => d.target === a && d.t === drones[0].t), `${id}: both on that attack's target together`);
    near(drones[0].t - attacks[0].t, 2 / 30, `${id}: the funnel ability's own cast a step later, the projectile's first turn the next`);
    assert.ok(h.runUntil(() => drones.length >= 4, 5));
    near(drones[2].t - drones[0].t, Math.ceil(u.s.interval / CLIENT_TICK - 1) / 30, `${id}: her interval`);
    h.b.kill(a, null);
    const tk = h.b.time;
    assert.ok(h.runUntil(() => drones.filter((d) => d.target === b).length >= 2, 5), `${id}: on to the next`);
    const next = drones.filter((d) => d.target === b), att = attacks.find((x) => x.t >= tk - 1e-9);
    assert.ok(att && att.t <= next[0].t + 1e-9 && att.target === b && next[1].t === next[0].t, `${id}: both with her next attack`);
    checkInvariants(h.b);
    assert.deepEqual(h.b.errors, []);
  }
});

test('耶拉 S2: each drone ramps on its own record; the first carries the trait ramp of her normal attacks and gives it back as it stops', () => {
  for (const id of ['chess_char_3_20_a', 'chess_char_4_03_a']) {
    const h = makeBattle({
      seed: 3, autoFinish: false, timeLimit: 60, captureNoisy: true, hooks: ['damaged'],
      defs: { enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e8, speed: 0, mass: 0, motion: 'FLY' }) } },
      units: [{ uid: 1, row: 10, col: 4, chessId: id, carryState: { sp: 0 } }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 6] }, { key: 'enemy_dummy', pos: [10, 5] }],
    });
    h.step();
    const u = h.unit(1), [a, b] = h.enemies(), f = u.profile.funnel;
    h.b.addBuff(a, { key: 'test:taunt', mods: { taunt: 5 } });
    const adds = () => h.hooksOf('damaged').filter((c) => c.source === u && c.target === a && c.dmg?.tags?.includes('funnel')).length;
    assert.ok(h.runUntil(() => adds() >= 2, 10), `${id}: normal attacks ramp the trait first`);
    const trait = u.trait.funnelScale;
    assert.equal(u.trait.funnelTarget, a.id);
    near(trait, Math.min(f.max, f.init + f.delta), `${id}: two normal drone hits on one target`);
    u.skill.gainSp(999); castNow(u.skill, 'test');
    h.runUntil(() => u.skill.active, 2);
    const drones = [];
    h.b.on('damaged', (c) => { if (c.source === u && c.dmg?.tags?.includes(DRONE_TAG)) drones.push(c); });
    assert.ok(h.runUntil(() => drones.length >= 2, 5), `${id}: drone hits`);
    const R = u.mem.funnelRamp;
    assert.equal(R.first, 0, `${id}: Funnel_0 hits first`);
    near(R.d[0].ramp, Math.min(f.max, trait + f.delta), `${id}: the first drone goes on from the trait ramp (same target)`);
    near(R.d[1].ramp, f.init, `${id}: the second starts its own record at init (docs/rules/sim.md 「驭械术师 평타」)`);
    assert.ok(drones[0].amount > drones[1].amount, `${id}: two scales on one enemy in one step`);
    near(u.trait.funnelScale, trait, `${id}: the trait ramp is not touched while the drones are out`);
    const d0 = R.d[0].ramp;
    h.b.kill(a, null);
    h.step();
    assert.equal(u.trait.funnelTarget, a.id, `${id}: the main drone stopped and gave its record back`);
    near(u.trait.funnelScale, d0);
    assert.ok(h.runUntil(() => drones.filter((d) => d.target === b).length >= 2, 5), `${id}: on to the next`);
    near(R.d[0].ramp, f.init, `${id}: another target restarts the first drone`);
    near(R.d[1].ramp, f.init);
    checkInvariants(h.b);
    assert.deepEqual(h.b.errors, []);
  }
});

test('耶拉 S2: stunned, a free drone goes out on its own selector once her attack cooldown is ready and it has restored its hit timer\'s time left', () => {
  for (const id of ['chess_char_3_20_a', 'chess_char_4_03_a']) {
    const h = makeBattle({
      seed: 3, autoFinish: false, timeLimit: 60, captureNoisy: true, hooks: ['damaged', 'attack'],
      defs: { enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e8, speed: 0, mass: 0, motion: 'FLY' }) } },
      units: [{ uid: 1, row: 10, col: 4, chessId: id, carryState: { sp: 0 } }],
      enemies: [{ key: 'enemy_dummy', pos: [10, 6] }, { key: 'enemy_dummy', pos: [10, 5] }],
    });
    h.step();
    const u = h.unit(1), [a, b] = h.enemies();
    h.b.addBuff(a, { key: 'test:taunt', mods: { taunt: 5 } });
    u.skill.gainSp(999); castNow(u.skill, 'test');
    h.runUntil(() => u.skill.active, 2);
    const drones = [];
    h.b.on('damaged', (c) => { if (c.source === u && c.dmg?.tags?.includes(DRONE_TAG)) drones.push({ t: h.b.time, target: c.target }); });
    assert.ok(h.runUntil(() => drones.length >= 4, 6), `${id}: drone hits`);
    h.b.applyStatus(u, 'stun', { duration: 30, source: u, force: true });
    const ts = h.b.time, n = drones.length;
    assert.ok(h.runUntil(() => drones.length > n, 3));
    h.step();
    const tk = h.b.time;
    h.b.kill(a, null);
    assert.ok(h.runUntil(() => drones.filter((d) => d.target === b).length >= 2, 5), `${id}: stunned, both drones go out on their own (docs/rules/sim.md 「驭械术师 평타」)`);
    const gap = drones.find((d) => d.target === b).t - tk, left = (Math.ceil(u.s.interval * 30 - 1e-9) - 2) / 30;
    assert.ok(gap > left - 1e-6 && gap < left + 3 / 30 + 1e-6, `${id}: after restoring ~${left.toFixed(3)} s: ${gap.toFixed(3)} s`);
    assert.equal(h.hooksOf('attack').filter((c) => c.attacker === u && c.t > ts).length, 0, `${id}: she attacked nothing`);
    checkInvariants(h.b);
    assert.deepEqual(h.b.errors, []);
  }
});

// Every kit with drones of its own (shared/funnel.js droneOut): a drone's hit may kill its caster inside `dealDamage` (the 余音 echo's
// pulse, enemy_9023_acdums, as it is hit), which ends the skill and clears the drones the tick is still walking.
const RELEASED = {
  'op-kjera.js': [{ unit: { chessId: 'chess_char_3_20_a', skillIndex: 1 } }, { unit: { chessId: 'chess_char_4_03_a', skillIndex: 1 } }],
  'op-rockr.js': [{ unit: { chessId: 'chess_char_2_10_a', skillIndex: 1 } }],
  'op-cammou.js': [{ unit: { chessId: 'chess_char_1_09_a', skillIndex: 1 }, season: 'act3autochess' }],
  'op-gdglow.js': [0, 1, 2].map((skillIndex) => ({ unit: { diy: { slot: 'chess_char_6_diy1_a', charId: 'char_377_gdglow', skillIndex, uniEquipId: null } } })),
  'op-whitw2.js': [0, 1, 2].map((skillIndex) => ({ unit: { chessId: 'chess_char_6_18_a', skillIndex } })),
};
const isDrone = (c) => c.dmg?.tags?.some((t) => t === 'drone' || t === 'droneAttack');

test('a drone\'s hit that kills its caster ends the skill there: no handler error, no hit of another drone (every kit with drones of its own)', () => {
  const dir = new URL('../../server/sim/content/kits/ops/', import.meta.url);
  const kits = readdirSync(dir).filter((f) => /\bdroneOut\b/.test(readFileSync(new URL(f, dir), 'utf8')));
  assert.deepEqual(kits.sort(), Object.keys(RELEASED).sort(), 'a kit with released drones is missing here: add its skill (docs/rules/sim.md 「驭械术师 평타」)');
  for (const [file, cases] of Object.entries(RELEASED)) for (const { unit, season } of cases) {
    const label = `${file} S${(unit.skillIndex ?? unit.diy.skillIndex) + 1}`;
    const { h, u } = field(unit, { hp: 1e9 }, { season });
    const drones = [];
    h.b.on('damaged', (c) => {
      if (c.source !== u || !isDrone(c)) return;
      drones.push(c);
      h.b.kill(u, null);
    });
    u.skill.gainSp(999); castNow(u.skill, 'test');
    assert.ok(h.runUntil(() => drones.length, 12), `${label}: a drone hits`);
    assert.ok(!u.alive, `${label}: she fell in the hit`);
    h.run(1);
    assert.equal(drones.length, 1, `${label}: the other drones went with her`);
    assert.deepEqual(h.b.errors, [], label);
  }
});

test('耶拉 S2: a hit rolls its cold before its damage — the one that freezes its target already meets the frozen RES, and one that kills her leaves it', () => {
  for (const id of ['chess_char_3_20_a', 'chess_char_4_03_a']) for (const drone of [true, false]) {
    const { h, u, e } = field({ chessId: id, skillIndex: 1 }, { res: 50 });
    const label = `${id} ${drone ? 'drone' : 'body'}`;
    u.skill.gainSp(999); castNow(u.skill, 'test');
    h.runUntil(() => u.skill.active, 2);
    const mineHit = (c) => c.source === u && (drone ? c.dmg?.tags?.includes(DRONE_TAG) : !!c.dmg?.isAttack);
    // every roll wins, on that hit only: its target already carries a 寒冷, so its own makes the freeze
    const chance = h.b.rng.chance;
    let rolls = 0, hit = null;
    h.b.on('hit', (c) => { if (!hit && mineHit(c)) hit = { frozen: !!e.findBuff('freeze'), res: e.s.res, before: c.dmg.amount }; }, { priority: -100 });
    h.b.on('damaged', (c) => { if (hit && hit.after === undefined && mineHit(c)) { hit.after = c.amount; h.b.kill(u, null); } });
    h.b.applyStatus(e, 'cold', { duration: 60 });
    h.b.rng.chance = () => { rolls++; return !e.findBuff('freeze'); };
    if (drone) h.b.on('hit', (c) => { if (c.source === u && c.dmg?.isAttack) { h.b.removeBuff(e, e.findBuff('freeze')); if (!e.findBuff('cold')) h.b.applyStatus(e, 'cold', { duration: 60 }); } }, { priority: 49 });
    assert.ok(h.runUntil(() => hit?.after !== undefined, 6), `${label}: a hit`);
    h.b.rng.chance = chance;
    assert.ok(rolls > 0 && hit.frozen, `${label}: frozen as the damage comes`);
    near(hit.res, 50 - FREEZE_RES_DOWN, `${label}: the frozen RES`);
    near(hit.after, hit.before * (1 - (50 - FREEZE_RES_DOWN) / 100), `${label}: taken with it`);
    assert.ok(!u.alive && e.findBuff('freeze'), `${label}: the hit that killed her froze it`);
    assert.deepEqual(h.b.errors, []);
  }
});
