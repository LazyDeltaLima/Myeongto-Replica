// Tier-4 operator kits (server/sim/content/kits/ops/op-*.js of the tier-4 chess): one signature test per chess (+ elite checks), real battles
// through the harness. Numbers are read back from the data blackboards so the tests follow data changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec, checkInvariants, castNow } from '../helpers/battleHarness.js';
import { getDefaultSource } from '../../server/sim/simdata.js';
import { chessKitsOfTier } from '../helpers/chessKits.js';
import { KITS } from '../../server/sim/content/kits/index.js';
import { absoluteRangeKeys } from '../../server/sim/targeting.js';
import { COLS } from '../../server/sim/constants.js';
import { BOSS_HIT_LIMIT } from '../../shared/constants.js';

const kits = chessKitsOfTier(4);

const ds = getDefaultSource();
const D = (id) => ds.getChess(id);
const approx = (a, b, eps = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${msg} ${a} ≈ ${b}`);
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));
const dummy = (o = {}) => enemyRec({ key: 'enemy_dummy', hp: 1e8, speed: 0, ...o });
const withTags = (rec, tags) => ({ ...rec, tags });
const noisy = (h, name) => h.hooksOf(name);
const dmgBy = (h, u, pred = () => true) => noisy(h, 'damaged').filter((c) => c.source === u && pred(c));
const T4 = [];
for (let i = 1; i <= 26; i++) T4.push(`chess_char_4_${String(i).padStart(2, '0')}_a`);

test('tier4: every tier-4 chess has a hand-authored kit, the hidden 耶拉 and 录武官 their operator\'s one', () => {
  // one kit per operator (maintainer decision 2026-12-02): the hidden twins 4_03 and 4_15 play the tier-3 耶拉 and the
  // tier-5 录武官 kits
  const ONE_KIT = { chess_char_4_03_a: 'char_4013_kjera', chess_char_4_15_a: 'char_4196_reckpr' };
  for (const id of T4) assert.equal(typeof kits[id], 'function', id);
  for (const [id, charId] of Object.entries(ONE_KIT)) assert.ok(kits[id] === KITS[charId], `${id}: its operator's one kit`);
  assert.equal(Object.keys(kits).length, 26);
});

test('tier4: all 52 kits (normal + elite) fight a mixed wave without content errors', () => {
  for (const id of T4.flatMap((a) => [a, a.replace(/_a$/, '_b')])) {
    const h = makeBattle({
      defs: { enemies: {
        e_walk: enemyRec({ key: 'e_walk', hp: 6000, atk: 300, def: 100, res: 20, speed: 1, bat: 1.5 }),
        e_fly: enemyRec({ key: 'e_fly', hp: 3000, atk: 150, motion: 'FLY', speed: 1, range: 1.5 }),
      } },
      units: [{ chessId: id, row: 9, col: 6 }, { chessId: 'chess_char_1_02_a', row: 10, col: 6 }, { chessId: 'chess_char_1_01_a', row: 11, col: 5 }],
      enemies: [{ key: 'e_walk', route: 0, count: 6, interval: 3 }, { key: 'e_walk', route: 1, count: 4, interval: 4 }, { key: 'e_fly', route: 2, count: 3, interval: 5 }],
      timeLimit: 70, seed: 5, hooks: [],
    });
    h.runToEnd(80);
    assert.equal(h.b.errorCount, 0, `${id}: ${JSON.stringify(h.b.errors.map((e) => e.label + ' ' + e.message))}`);
    checkInvariants(h.b);
  }
});

// ---------------------------------------------------------------------------------------------------------------

test('信仰搅拌机 S3: stops attacking, counters only when hit, 30 ammo; +HP/ATK/DEF; idle shield; DEF stacks', () => {
  const id = 'chess_char_4_01_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb, t1 = D(id).talents[1].bb;
  const h = makeBattle({
    defs: { enemies: { enemy_hitter: dummy({ key: 'enemy_hitter', atk: 400, bat: 1 }) } },
    units: [{ chessId: id, row: 9, col: 5 }], timeLimit: 300, hooks: ['ammoUsed', 'attack', 'damaged'], captureNoisy: true,
  });
  const u = h.unit(id);
  h.run(t1.interval + 0.3);
  const sh = u.findBuff('rmixer:shield');
  assert.ok(sh, 'idle shield after 8 s');
  approx(sh.shield, u.s.maxHp * t1.shield);
  h.spawn('enemy_hitter', { pos: [9, 5] });
  assert.ok(h.runUntil(() => u.skill.active, 60), 'S3 fired');
  approx(u.s.atk, u.base.atk * (1 + bb.atk), 1e-6, 'ATK');
  approx(u.s.maxHp, u.base.maxHp * (1 + bb.max_hp), 1e-6, 'HP');
  const t0s = h.b.time;
  h.runUntil(() => !u.skill.active, 120);
  const tEnd = h.b.time - h.TICK;
  const mine = noisy(h, 'attack').filter((c) => c.attacker === u && c.t >= t0s);
  const during = mine.filter((c) => c.isSkill).length;
  assert.equal(mine.filter((c) => !c.isSkill && c.t < tEnd - 1e-9).length, 0, 'no active attack while the skill runs');
  assert.equal(h.hooksOf('ammoUsed').length, bb['attack@trigger_time'], '30 counters then the skill ends');
  assert.equal(during, bb['attack@trigger_time'], 'every shot during the skill was a counter');
  // talent 1: stacks of DEF +30 / ASPD +3 (≤ 3)
  const st = u.findBuff('rmixer:t1');
  assert.ok(st && st.stacks === t0.max_stack_cnt, 'DEF stacks capped');
  approx(u.s.def, u.base.def + t0.def * t0.max_stack_cnt, 1e-6, 'DEF flat stacks');
  checkInvariants(h.b);
});

test('信仰搅拌机 S3 start reloads other 拉特兰 operators (Lv4 +2 / elite +3)', () => {
  for (const id of ['chess_char_4_01_a', 'chess_char_4_01_b']) {
    const h = makeBattle({ units: [{ chessId: id, row: 9, col: 5 }, { chessId: 'chess_char_1_01_a', row: 10, col: 4 }], timeLimit: 60, hooks: [] });
    h.step();
    const ins = h.unit('chess_char_1_01_a'), mix = h.unit(id);
    assert.ok(castNow(ins.skill, 'test', { free: true }));
    h.runUntil(() => ins.skill.active, 2);   // (after its begin clip: skills.js _beginCast)
    ins.skill.ammoLeft -= 5;   // fired: only fired bullets come back (RecoverEventCount)
    const before = ins.skill.ammoLeft;
    assert.ok(castNow(mix.skill, 'test', { free: true }));
    h.runUntil(() => mix.skill.active, 2);   // (after its begin clip: skills.js _beginCast)
    assert.equal(ins.skill.ammoLeft, before + D(id).skill.bb.ammo);
  }
});

test('信仰搅拌机 elite module: reveals stealthed enemies in range', () => {
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: 'chess_char_4_01_b', row: 9, col: 5 }], timeLimit: 60, hooks: [] });
  h.step();
  const e = h.spawn('enemy_dummy', { pos: [9, 6] });
  h.b.applyStatus(e, 'stealth', { duration: 30 });
  h.run(0.5);
  assert.ok(e.s.flags.reveal);
});

test('莫斯提马 S3: ripple hits every enemy in range, ATK +90 %, knock-back; talents: SP aura (casters), slow ×3 during S3', () => {
  const id = 'chess_char_4_02_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb, t1 = D(id).talents[1].bb;
  const h = makeBattle({
    defs: { enemies: { enemy_dummy: dummy() } },
    units: [{ chessId: id, row: 10, col: 3 }, { chessId: 'chess_char_4_14_a', row: 12, col: 3 }], timeLimit: 120, hooks: ['damaged'], captureNoisy: true,
  });
  h.run(0.3);
  const u = h.unit(id), leo = h.unit('chess_char_4_14_a');
  approx(u.s.spRecovery, 1 + t0.sp_recovery_per_sec, 1e-9, 'caster SP aura (self)');
  approx(leo.s.spRecovery, 1 + t0.sp_recovery_per_sec, 1e-9, 'caster SP aura (other caster)');
  const es = [h.spawn('enemy_dummy', { pos: [10, 4] }), h.spawn('enemy_dummy', { pos: [9, 5] }), h.spawn('enemy_dummy', { pos: [11, 5] })];
  h.run(0.3);
  approx(es[0].findBuff(`mostma:slow:${u.id}`).mods.moveMul, 1 + t1.move_speed, 1e-9, 'slow');
  u.skill.gainSp(1000);
  assert.ok(h.runUntil(() => u.skill.active, 10));
  approx(u.s.atk, u.base.atk * (1 + bb.atk), 1e-6);
  h.run(0.3);
  const slowBuff = es[0].findBuff(`mostma:slow:${u.id}`);
  approx(slowBuff.mods.moveMul, 1 + t1.move_speed * bb.talent_scale, 1e-9, 'slow ×3');
  assert.equal(slowBuff.status, 'slow', 'carries the slow status so the client draws its icon');
  const x0 = es.map((e) => e.x);
  const n0 = dmgBy(h, u).length;
  h.run(u.s.interval + 0.1);
  const hits = dmgBy(h, u).slice(n0);
  assert.ok(es.every((e) => hits.some((c) => c.target === e)), 'all three enemies hit by one ripple');
  approx(hits[0].amount, u.s.atk, 1e-6, 'full damage (res 0)');
  assert.ok(es.some((e, i) => e.x > x0[i] + 0.2), 'knocked back');
  checkInvariants(h.b);
});

test('伊内丝 S2: stealth, ATK +60 %, +1 DP per attack, steals ASPD (restored at the end); 影织 bind + ATK steal; 影哨 sentry', () => {
  const id = 'chess_char_4_04_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb, t1 = D(id).talents[1].bb;
  const h = makeBattle({
    defs: { enemies: { enemy_dummy: dummy({ atk: 500 }) } }, flags: { dpPerSec: 0 },
    units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 200, hooks: ['attack', 'statusApplied'], captureNoisy: true,
  });
  h.step();
  const u = h.unit(id);
  const e = h.spawn('enemy_dummy', { pos: [10, 5] });
  h.runUntil(() => u.stats.attacks >= 1, 5);
  h.run(0.3);
  assert.ok(noisy(h, 'statusApplied').some((c) => c.target === e && c.status === 'bind' && c.duration === t0.duration), 'bind 5 s');
  approx(e.s.atk, e.base.atk - t0.steal_atk, 1e-9, 'enemy ATK stolen');
  assert.equal(u.findBuff('ines:atkGain').mods.atkFinal, t0.steal_atk, 'a 最终加算: no percentage scales it');
  assert.ok(e.findBuff(`ines:sentry:${u.id}`)?.flags?.reveal, 'reveal aura');
  approx(e.findBuff(`ines:sentry:${u.id}`).mods.moveMul, 1 + t1.move_speed, 1e-9);
  assert.ok(h.runUntil(() => u.skill.active, 60));
  assert.ok(u.s.flags.stealth, 'stealth');
  const dp0 = h.b.players[0].dp, a0 = u.stats.attacks;
  h.runUntil(() => !u.skill.active, 30);
  const attacks = u.stats.attacks - a0;
  assert.ok(attacks >= 3);
  approx(h.b.players[0].dp - dp0, attacks * bb.cost, 1e-9, '+1 DP per attack');
  assert.equal(e.findBuff(`ines:aspd:${u.id}`), null, 'stolen ASPD returned');
  assert.equal(u.findBuff('ines:aspdGain'), null);
  // mid-skill steal magnitude
  castNow(u.skill, 'test', { free: true });
  h.runUntil(() => u.stats.attacks >= a0 + attacks + 3, 10);
  h.run(0.3);
  const stolen = u.findBuff('ines:aspdGain').mods.aspd;
  assert.ok(stolen >= 3 * bb['attack@steal_atk_speed'] - 1e-9 && stolen <= bb['attack@steal_atk_speed_max']);
  approx(e.findBuff(`ines:aspd:${u.id}`).mods.aspd, -stolen, 1e-9);
  // leaving: stolen ATK returned, a sentry keeps the aura
  h.b.dealDamage(null, u, { amount: 1e9, type: 'true' });
  assert.equal(u.alive, false);
  approx(e.s.atk, e.base.atk, 1e-9, 'ATK returned when Ines leaves');
  h.run(1);
  assert.ok(e.findBuff(`ines:sentry:${u.id}`), 'sentry aura persists');
  checkInvariants(h.b);
});

// docs/rules/sim.md 「이네스의 훔치기」: ines_t_1 / ines_s_2 run on ON_BEFORE_TARGET_APPLY_MODIFIER (the 'beforeApply' hook)
test('伊内丝 偷取: before the hit is applied (a killing one, one 限伤 cancels), not for one a shield takes whole or a dodged one', () => {
  const id = 'chess_char_4_04_a', t0 = D(id).talents[0].bb;
  const field = (o = {}) => {
    const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy({ atk: 500, ...o }) } }, units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 200, hooks: [], captureNoisy: true });
    h.step();
    const e = h.spawn('enemy_dummy', { pos: [2, 9] });   // (out of her range: the test deals the hits)
    return { h, u: h.unit(id), e };
  };
  const woven = (h) => h.eventsOf('fx').filter((x) => x[1] === 'shadowWeave').length;
  {
    const { h, u, e } = field({ hp: 50 });
    let hp = null;
    h.b.on('beforeApply', () => { hp = [e.hp, !!e.findBuff('bind'), !!u.findBuff('ines:atkGain')]; }, { priority: -99 });
    h.b.dealDamage(u, e, { amount: 100, type: 'phys' });
    assert.deepEqual(hp, [50, true, true], 'bound and robbed at full HP');
    assert.equal(e.alive, false);
    assert.equal(woven(h), 1);
    assert.equal(u.findBuff('ines:atkGain'), null, 'gone with its victim');
  }
  {
    const { h, u, e } = field();
    h.b.addBuff(e, { key: 'test:block', shieldHits: 1 });
    h.b.addBuff(e, { key: 'test:dodge', mods: { dodgePhys: 1 } });
    h.b.dealDamage(u, e, { amount: 100, type: 'phys' });
    h.b.dealDamage(u, e, { amount: 100, type: 'arts' });
    assert.equal(e.findBuff('test:block'), null, 'the shield is spent');
    assert.deepEqual([e.findBuff('bind'), woven(h)], [null, 0], 'dodged, then blocked: neither counts as the first damage');
    h.b.dealDamage(u, e, { amount: 100, type: 'arts' });
    assert.ok(e.findBuff('bind'));
    approx(e.s.atk, e.base.atk - t0.steal_atk);
  }
  {
    const { h, u, e } = field();
    h.b.addBuff(e, { key: 'test:count', flags: { hitCount: true } });
    h.b.dealDamage(u, e, { amount: 100, type: 'phys' });
    assert.ok(e.findBuff('bind'), 'a 频次 unit too');
  }
  {
    const { h, u, e } = field();
    Object.assign(h.b, { kind: 'boss' });
    e.isBoss = true;
    h.b.dealDamage(u, e, { amount: BOSS_HIT_LIMIT * 2, type: 'true' });
    assert.deepEqual([e.hp, !!e.findBuff('bind')], [e.s.maxHp, true], 'the 限伤 cancels the damage, not the 偷取 before it');
  }
});

test('伊内丝 偷取: the ATK is a 最终加算; two of her rob one enemy once; S2 takes up to the maximum of each enemy, every damage of hers', () => {
  const id = 'chess_char_4_04_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb;
  const h = makeBattle({
    defs: { enemies: { enemy_dummy: dummy({ atk: 500 }) } }, flags: { dpPerSec: 0 },
    units: [{ uid: 1, chessId: id, row: 10, col: 3 }, { uid: 2, chessId: id, row: 12, col: 3 }], timeLimit: 200, hooks: [],
  });
  h.step();
  const [u, v] = h.b.allyUnits;
  const e = h.spawn('enemy_dummy', { pos: [2, 9] }), f = h.spawn('enemy_dummy', { pos: [2, 8] });
  const hit = (src, tgt, o = {}) => h.b.dealDamage(src, tgt, { amount: 10, type: 'phys', ...o });
  hit(u, e); hit(v, e);
  approx(e.s.atk, e.base.atk - t0.steal_atk, 1e-9, 'one loss at a time');
  for (const x of [u, v]) approx(x.findBuff('ines:atkGain').mods.atkFinal, t0.steal_atk);
  const before = u.s.atk;
  castNow(u.skill, 'test', { free: true });
  assert.ok(h.runUntil(() => u.skill.active, 2));
  approx(u.s.atk - before, u.s.baseAtk * bb.atk, 1e-6, 'S2 raises her own ATK alone');
  const step = bb['attack@steal_atk_speed'], max = bb['attack@steal_atk_speed_max'];
  const dp = h.b.players[0].dp;
  hit(u, e, { tags: ['item'] });
  approx(u.findBuff('ines:aspdGain').mods.aspd, step);
  approx(h.b.players[0].dp - dp, bb.cost, 1e-9, 'DP a damage');
  h.b.addBuff(e, { key: 'test:dodge', mods: { dodgePhys: 1 } });
  hit(u, e);
  approx(u.findBuff('ines:aspdGain').mods.aspd, step, 1e-9, 'a dodged hit steals nothing');
  approx(h.b.players[0].dp - dp, 2 * bb.cost, 1e-9, 'but gives its DP');
  h.b.removeBuff(e, 'test:dodge');
  for (let i = 0; i < 12; i++) hit(u, e);
  hit(u, f);
  approx(e.findBuff(`ines:aspd:${u.id}`).mods.aspd, -max);
  approx(f.findBuff(`ines:aspd:${u.id}`).mods.aspd, -step, 1e-9, 'she is full, the next enemy loses its own');
  approx(u.findBuff('ines:aspdGain').mods.aspd, max);
});

test('伊内丝 elite module: first redeploy 35 % faster', () => {
  const id = 'chess_char_4_04_b', tb = D(id).traitBb;
  const h = makeBattle({ units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 200, hooks: [] });
  h.step();
  const u = h.unit(id);
  h.b.dealDamage(null, u, { amount: 1e9, type: 'true' });
  approx(u.respawnAt - u.deathAt, u.base.respawnTime * (1 + tb.respawn_time), 1e-9);
  h.runUntil(() => u.alive, 60);
  h.b.dealDamage(null, u, { amount: 1e9, type: 'true' });
  approx(u.respawnAt - u.deathAt, u.base.respawnTime, 1e-9, 'only the first one');
});

test('蜜蜡 S2: obelisk on a melee tile in range, 200 % ATK arts + 1 s stun on appearance, expires; regen talent only while the skill is off', () => {
  const id = 'chess_char_4_05_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb;
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 9, col: 5 }], timeLimit: 200, hooks: ['damaged', 'statusApplied'], captureNoisy: true });
  h.run(0.2);
  const u = h.unit(id);
  approx(u.s.hpRegen, u.s.maxHp * t0.hp_recovery_per_sec_by_max_hp_ratio + u.base.hpRecoveryPerSec, 1e-6, 'regen when idle');
  const e = h.spawn('enemy_dummy', { pos: [9, 7] });
  assert.ok(h.runUntil(() => h.b.allyUnits.some((x) => x.defId === 'token_10011_beewax_oblisk' && x.alive), 60));   // (a frame after the cast)
  const ob = h.b.allyUnits.find((x) => x.defId === 'token_10011_beewax_oblisk' && x.alive);
  assert.ok(ob, 'obelisk summoned');
  assert.ok(h.b.grid.canStand(ob.tileR, ob.tileC), 'melee tile');
  assert.deepEqual([ob.tileR, ob.tileC], [9, 7], 'the tile an enemy stands on (tier1 betterEnemyTiles)');
  assert.ok(u.rangeKeys.includes(ob.tileR * COLS + ob.tileC), 'inside her range');
  // the burst is the 沙之碑's own appear skill (sktok_beewax): nothing on the tick it appears, then — one frame later — the
  // stun first and the damage after it, dealt by the 沙之碑 with her ATK (docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」
  // 소환물의 스킬 등장 스킬 둘; content/tokens.js appearStrike)
  const bursts = () => noisy(h, 'damaged').filter((c) => c.dmg?.tags?.includes('burst'));
  assert.equal(bursts().length, 0, 'no burst on the tick the 沙之碑 appears');
  assert.ok(!e.s.flags.stun, 'nor its stun');
  h.step();
  const burst = bursts();
  assert.equal(burst.length, 1, 'the burst, one frame later');
  assert.ok(burst[0].source === ob, 'dealt by the 沙之碑');
  assert.equal(dmgBy(h, u, (c) => c.dmg?.tags?.includes('burst')).length, 0, 'not by her');
  approx(burst[0].amount, u.s.atk * bb.atk_scale, 1e-6);
  const stunAt = noisy(h, 'statusApplied').findIndex((c) => c.target === e && c.status === 'stun' && c.duration === bb.stun);
  assert.ok(stunAt >= 0, 'the stun');
  assert.ok(e.findBuff('stun') && burst[0].target === e, 'on the enemy it struck');
  h.step();   // (her own buffs: the spell of the group's next ability)
  assert.equal(u.findBuff('beewax:regen'), null, 'no regen during the skill');
  const tokDur = h.b.data.getToken('token_10011_beewax_oblisk', u.defId).talents[0].bb.duration;
  h.run(tokDur + 0.2);
  assert.equal(ob.alive, false, 'obelisk expired');
  checkInvariants(h.b);
});

test('寒芒克洛丝 S2: 2-shot, 4-shot after 40 hits; 中的 crits ×1.5 + 0.2 s stun', () => {
  const id = 'chess_char_4_06_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb;
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }], enemies: [{ key: 'enemy_dummy', pos: [10, 5] }],
    timeLimit: 200, hooks: ['damaged', 'statusApplied'], captureNoisy: true, seed: 3 });
  const u = h.unit(id);
  assert.ok(h.runUntil(() => u.skill.active, 60));
  approx(u.s.interval, u.base.bat + bb.base_attack_time, 1e-9, 'flat BAT reduction');
  const n0 = dmgBy(h, u).length;
  h.runUntil(() => !u.skill.active, 40);
  const hits = dmgBy(h, u).slice(n0);
  const groups = new Map();
  for (const c of hits) groups.set(c.t, (groups.get(c.t) ?? 0) + 1);
  const sizes = [...groups.values()];
  assert.equal(sizes[0], 2, 'double shot');
  assert.ok(sizes.includes(4), 'quad shot after 40 hits');
  assert.equal(sizes.indexOf(4), bb['attack@max_stack_count'] / 2, 'switches exactly after 40 hits');
  const amounts = hits.map((c) => c.amount).sort((a, b) => a - b);
  approx(amounts[amounts.length - 1] / amounts[0], t0.atk_scale, 1e-6, 'crit ×1.5');
  assert.ok(noisy(h, 'statusApplied').some((c) => c.source === u && c.status === 'stun' && c.duration === t0.stun));
});

test('风笛 S2: next attack 145 % twice; 精密填弹 per hit ×1.3 + a splash on one more enemy; 军事传统 +6 SP to 先锋', () => {
  const id = 'chess_char_4_07_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb, t1 = D(id).talents[1].bb;
  const h = makeBattle({
    defs: { enemies: { enemy_dummy: dummy() } },
    units: [{ chessId: id, row: 9, col: 5 }, { chessId: 'chess_char_4_19_a', row: 11, col: 5 }],
    enemies: [{ key: 'enemy_dummy', pos: [9, 6] }, { key: 'enemy_dummy', pos: [9, 6] }], timeLimit: 200,
    hooks: ['damaged', 'attack', 'skillStart'], captureNoisy: true, seed: 2,
  });
  h.step();
  const u = h.unit(id), fl = h.unit('chess_char_4_19_a');
  approx(fl.skill.sp, D('chess_char_4_19_a').skill.initSp + t1.sp, 0.1, '焰尾 initial SP +6');
  assert.equal(u.skill.activations, 1, '风笛 starts with a charge (0 + 6 SP) and uses it on her first attack');
  h.run(30);
  const atk = u.s.atk;
  const byAttack = new Map();
  for (const c of dmgBy(h, u)) (byAttack.get(c.t) ?? byAttack.set(c.t, []).get(c.t)).push(c);
  const splash = (c) => c.dmg.tags.includes('bpipe:splash');
  let rolls = 0, skillAttacks = 0;
  for (const l of byAttack.values()) {
    const main = l.filter((c) => !splash(c)), sp = l.filter(splash);
    if (!main.length) continue;
    assert.equal(new Set(main.map((c) => c.target.id)).size, 1, 'one attack target (the splash is no extra target)');
    const isSk = main.some((c) => c.dmg.isSkill), scale = isSk ? bb.atk_scale : 1;
    if (isSk) { skillAttacks++; assert.equal(main.length, 2, 'hits twice'); }
    // each hit rolls: a boosted one ×1.3, and the enemy beside takes her attack's scale ×1.3 (physical)
    const up = main.filter((c) => near(c.amount, atk * scale * t0.atk_scale));
    for (const c of main) assert.ok(near(c.amount, atk * scale) || near(c.amount, atk * scale * t0.atk_scale), 'normal or ×1.3');
    assert.equal(sp.length, up.length, 'a splash per boosted hit');
    for (const c of sp) { assert.notEqual(c.target.id, main[0].target.id); approx(c.amount, atk * scale * t0.atk_scale, 1e-6); }
    rolls += up.length;
  }
  assert.ok(skillAttacks >= 2, 'skill attacks');
  assert.ok(rolls > 0, '25 % boosted hits happen');
  checkInvariants(h.b);
});

test('瑰盐 S2: allies in range take 80 % of phys/arts damage now, 20 % as 5 s HP loss; ATK −5 %, allies heal +15 %', () => {
  const id = 'chess_char_4_08_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb;
  const h = makeBattle({ units: [{ chessId: id, row: 10, col: 3 }, { chessId: 'chess_char_1_02_a', row: 10, col: 4 }], timeLimit: 60, hooks: ['damaged'], captureNoisy: true });
  h.step();
  const u = h.unit(id), ally = h.unit('chess_char_1_02_a');
  approx(u.s.atk, u.base.atk * (1 + t0.atk), 1e-9);
  h.run(0.3);
  approx(ally.s.healingTakenMul, t0.heal_scale, 1e-9);
  assert.ok(castNow(u.skill, 'test', { free: true }));
  h.runUntil(() => u.skill.active, 2);   // (after its begin clip: skills.js _beginCast)
  approx(u.s.interval, u.base.bat + bb.base_attack_time, 1e-9);
  const before = noisy(h, 'damaged').length;
  h.b.dealDamage(null, ally, { amount: 1000, type: 'arts' });
  const now = noisy(h, 'damaged')[before];
  const full = 1000 * (1 - ally.s.res / 100);
  approx(now.amount, full * bb['attack@damage_scale'], 1e-6, 'immediate part');
  h.run(bb['attack@final_duration'] + 0.5);
  const later = noisy(h, 'damaged').slice(before + 1).filter((c) => c.target === ally && c.dmg?.tags?.includes('hpLoss'));
  assert.equal(later.length, Math.round(bb['attack@final_duration'] / bb['attack@interval']));
  approx(later.reduce((s, c) => s + c.amount, 0), full * (1 - bb['attack@damage_scale']), 1e-6, 'deferred part');
  checkInvariants(h.b);
});

test('瑰盐 / 白面鸮 / 莱恩哈特 elite modules extend the range — the initial range of the DEFAULT trigger too', () => {
  // 攻击范围扩大 = the module's range grid (the chess range + the centre tile [0,3]), not a forward extension of every
  // row, and a skill with its own range keeps it (白面鸮 S2)
  for (const id of ['chess_char_4_08_b', 'chess_char_4_21_b', 'chess_char_4_14_b']) {
    const h = makeBattle({ units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 20, hooks: [] });
    h.step();
    const u = h.unit(id);
    const modGrid = D(id).raw.modules.find((m) => m.isDefault).talentChanges.find((t) => t.rangeGrid).rangeGrid;
    assert.equal(u.s.rangeExtend, 0, `${id}: no forward extension`);
    const own = absoluteRangeKeys(D(id).rangeGrid, u.tileR, u.tileC, u.facing, 0);
    const mod = absoluteRangeKeys(modGrid, u.tileR, u.tileC, u.facing, 0);
    assert.equal(mod.length, own.length + 1, `${id}: one tile more`);
    assert.deepEqual([...u.baseRangeKeys].sort((x, y) => x - y), [...mod].sort((x, y) => x - y), `${id}: module range = initial range`);
    assert.deepEqual([...u.rangeKeys].sort((x, y) => x - y), [...mod].sort((x, y) => x - y), `${id}: module range = range`);
    assert.ok(u.rangeKeys.includes(u.tileR * COLS + u.tileC + 3) && !u.rangeKeys.includes((u.tileR - 1) * COLS + u.tileC + 3), `${id}: only the centre row grows`);
  }
  {
    const id = 'chess_char_4_21_b';
    const h = makeBattle({ units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 20, hooks: [] });
    h.step();
    const u = h.unit(id);
    assert.ok(castNow(u.skill, 'test', { free: true }));
    h.step();
    assert.equal(u.rangeKeys.length, D(id).skill.rangeGrid.length, '白面鸮 S2 keeps its own range');
  }
  // 莱恩哈特 (DEFAULT): an enemy standing only on the module tile fires S2
  const id = 'chess_char_4_14_b';
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3, carryState: { sp: 99 } }], timeLimit: 20, hooks: [] });
  h.step();
  const u = h.unit(id);
  const own = absoluteRangeKeys(D(id).rangeGrid, u.tileR, u.tileC, u.facing, 0);
  const extra = u.baseRangeKeys.find((k) => !own.includes(k) && Math.floor(k / COLS) === 10);
  h.spawn('enemy_dummy', { pos: [Math.floor(extra / COLS), extra % COLS] });
  assert.ok(h.runUntil(() => u.skill.activations >= 1 && !u.skill._spell, 3), 'DEFAULT trigger from the module tile');
  checkInvariants(h.b);
});

test('水月: 创伤性癔症 50 % arts to the lowest-HP target; S2 +1 target & bind, faster, +ATK; 反移情; elite slow', () => {
  const id = 'chess_char_4_09_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb, t1 = D(id).talents[1].bb;
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 4 }], timeLimit: 200,
    enemies: [{ key: 'enemy_dummy', pos: [10, 5] }, { key: 'enemy_dummy', pos: [11, 5] }], hooks: ['damaged', 'statusApplied'], captureNoisy: true, seed: 9 });
  const u = h.unit(id);
  h.runUntil(() => dmgBy(h, u, (c) => c.dmg?.tags?.includes('talent')).length >= 1, 20);
  const tal = dmgBy(h, u, (c) => c.dmg?.tags?.includes('talent'));
  approx(tal[0].amount, u.s.atk * t0['attack@mizuki_t_1.atk_scale'], 1e-6);
  assert.ok(h.runUntil(() => u.skill.active, 60));
  approx(u.s.interval, u.base.bat + bb.base_attack_time, 1e-9, 'flat BAT');
  const n0 = dmgBy(h, u, (c) => c.dmg?.tags?.includes('talent')).length;
  h.runUntil(() => !u.skill.active, 30);
  const during = dmgBy(h, u, (c) => c.dmg?.tags?.includes('talent')).slice(n0);
  const perAttack = new Map();
  for (const c of during) perAttack.set(c.t, (perAttack.get(c.t) ?? 0) + 1);
  assert.ok([...perAttack.values()].every((n) => n === 2), 'talent hits two targets during S2');
  assert.ok(noisy(h, 'statusApplied').some((c) => c.source === u && c.status === 'bind' && c.duration === bb['attack@unmovable']));
  // 反移情
  const e = h.enemies()[0];
  h.b.dealDamage(null, e, { amount: e.hp * 0.6, type: 'true' });
  h.run(0.2);
  assert.equal(u.findBuff('mizuki:t2')?.mods.atkPct, t1.atk);
  assert.ok(h.eventsOf('status').some((x) => x[1] === u.id && x[2] === 'mizuki:t2' && x[3] === 1), 'shown (mizuki_t_2[atk]\'s effect)');
  // elite module slow
  const g = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: 'chess_char_4_09_b', row: 10, col: 4 }], enemies: [{ key: 'enemy_dummy', pos: [10, 5] }], timeLimit: 10, hooks: [] });
  g.run(0.5);
  const mv = D('chess_char_4_09_b').talents.find((t) => !t.name && t.bb.move_speed).bb.move_speed;
  approx(g.enemies()[0].findBuff(`miuzki_e_trait[slowdown]:${g.unit('chess_char_4_09_b').id}`).mods.moveMul, 1 + mv, 1e-9);
  assert.equal(g.eventsOf('status').filter((x) => x[2].startsWith('miuzki_e_trait[slowdown]:') && x[1] === g.enemies()[0].id && x[3] === 1).length, 1, 'shown, once (render/fxstatus.js KEY_FX)');
});

test('阿罗玛: first attack ×1.1 + 2.5 s levitation; S2: +ATK and landing damage 65 % ATK', () => {
  const id = 'chess_char_4_10_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb;
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 200, hooks: ['damaged', 'statusApplied'], captureNoisy: true });
  h.step();
  const u = h.unit(id);
  const e = h.spawn('enemy_dummy', { pos: [10, 6] });
  h.runUntil(() => dmgBy(h, u, (c) => c.target === e).length >= 2, 20);
  const hits = dmgBy(h, u, (c) => c.target === e && c.dmg.isAttack);
  approx(hits[0].amount, hits[1].amount * t0.damage_scale, 1e-6, 'first attack ×1.1');
  assert.ok(noisy(h, 'statusApplied').some((c) => c.target === e && c.status === 'levitate' && c.duration === t0.levitate_duration));
  // a second enemy: skill on before it is bubbled → landing damage
  assert.ok(castNow(u.skill, 'test', { free: true }));
  const e2 = h.spawn('enemy_dummy', { pos: [10, 7] }); // on her line: struck by the next attack too (轰击术师)
  h.runUntil(() => u.skill.active, 2);   // (after its begin clip: skills.js _beginCast)
  approx(u.s.atk, u.base.atk * (1 + bb.atk), 1e-9);
  h.runUntil(() => dmgBy(h, u, (c) => c.dmg?.tags?.includes('landing')).length >= 1, 15);
  const land = dmgBy(h, u, (c) => c.dmg?.tags?.includes('landing'));
  assert.ok(land.length >= 1 && land[0].target === e2, 'landing damage');
  approx(land[0].amount, u.s.atk * bb['attack@atk_scale_when_fly_finish'], 1e-6);
  checkInvariants(h.b);
});

test('阿罗玛 elite module: farther targets take up to ×1.1', () => {
  const id = 'chess_char_4_10_b', tb = D(id).traitBb;
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 2 }], enemies: [{ key: 'enemy_dummy', pos: [10, 7] }], timeLimit: 30, hooks: ['damaged'], captureNoisy: true });
  const u = h.unit(id);
  h.runUntil(() => dmgBy(h, u, (c) => c.dmg.isAttack).length >= 2, 20);
  const hits = dmgBy(h, u, (c) => c.dmg.isAttack);
  approx(hits[1].amount, u.s.atk * (1 + tb.damage_scale), 1e-6, 'distance 5 ≥ max_dist');
});

test('凯瑟琳: 2 placed support devices shield allies (20 % of her HP), 6 %/s after 5 s unhit; S2: 6 %/s regardless, no attacks', () => {
  const id = 'chess_char_4_11_a', bb = D(id).skill.bb;
  // the devices are hand pieces the player places and turns (user playtest #6): one faces the ally, one faces her
  const h = makeBattle({
    units: [
      { chessId: id, row: 10, col: 5, uid: 1 }, { chessId: 'chess_char_1_02_a', row: 9, col: 6, uid: 2 },
      { kind: 'token', tokenId: 'token_10041_cathy_catsld', ownerUid: 1, row: 9, col: 5, uid: 3, dir: 'RIGHT' },
      { kind: 'token', tokenId: 'token_10041_cathy_catsld', ownerUid: 1, row: 10, col: 6, uid: 4, dir: 'LEFT' },
    ],
    timeLimit: 120, hooks: ['attack'], captureNoisy: true,
  });
  h.run(0.2);
  const u = h.unit(id), ally = h.unit('chess_char_1_02_a');
  const devs = h.b.allyUnits.filter((x) => x.defId === 'token_10041_cathy_catsld' && x.alive);
  assert.equal(devs.length, 2, 'two devices deployed');
  assert.ok(devs.every((d) => d.s.flags.untargetable && d.s.flags.invulnerable), 'untargetable and immune (不会受到攻击)');
  assert.equal(h.b.dealDamage(null, devs[0], { amount: 1e6, type: 'true' }), 0);
  const tb = h.b.data.getToken('token_10041_cathy_catsld', u.defId).talents[0].bb;
  approx(ally.findBuff('cathy:shield').shield, u.s.maxHp * tb.max_shield_ratio, 1e-6, 'initial shield');
  h.b.dealDamage(null, ally, { amount: u.s.maxHp * 0.15, type: 'true' });
  const left = ally.findBuff('cathy:shield').shield;
  h.run(tb.interval - 1);
  approx(ally.findBuff('cathy:shield').shield, left, 1e-6, 'no refill while recently hit');
  h.run(2.1);
  assert.ok(ally.findBuff('cathy:shield').shield > left + u.s.maxHp * tb.shield_ratio_each_trigger * 0.99, 'refills 6 %/s');
  // S2
  assert.ok(castNow(u.skill, 'test', { free: true }));
  h.runUntil(() => u.skill.active, 2);   // (after its begin clip: skills.js _beginCast)
  approx(u.s.maxHp, u.base.maxHp * (1 + bb.max_hp), 1e-9);
  const a0 = noisy(h, 'attack').filter((c) => c.attacker === u).length;
  h.b.dealDamage(null, ally, { amount: ally.findBuff('cathy:shield').shield + 10, type: 'true' }); // breaks the shield (and a little more)
  h.run(0.05);
  assert.ok(ally.alive, 'the ally survives the hit');
  h.run(1.05);
  const s1 = ally.findBuff('cathy:shield')?.shield ?? 0;
  approx(s1, u.s.maxHp * bb.overwrite_ratio, 0.01, 'S2: +6 % even right after a hit');
  assert.equal(noisy(h, 'attack').filter((c) => c.attacker === u).length, a0, 'no attacks during S2');
});

test('歌蕾蒂娅 S3: binds the farthest target, tornado pulses 85 % ATK arts every 1.5 s + pull, slows −50 %, final pull; 弱肉强食 ×1.3', () => {
  const id = 'chess_char_4_12_a', bb = D(id).skill.bb, t1 = D(id).talents[1].bb;
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 200,
    hooks: ['damaged', 'statusApplied'], captureNoisy: true });
  h.step();
  const u = h.unit(id);
  h.spawn('enemy_dummy', { pos: [10, 4] });
  const far = h.spawn('enemy_dummy', { pos: [10, 6] });
  h.runUntil(() => dmgBy(h, u, (c) => c.dmg.isAttack).length >= 1, 10);
  approx(dmgBy(h, u, (c) => c.dmg.isAttack)[0].amount, u.s.atk * t1.atk_scale, 1e-6, 'weight ≤ 3 ×1.3');
  assert.ok(castNow(u.skill, 'test', { free: true }));
  assert.ok(!noisy(h, 'statusApplied').some((c) => c.target === far && c.status === 'bind'), 'the tornado forms 3 frames after the cast');
  h.run(0.15);
  assert.ok(noisy(h, 'statusApplied').some((c) => c.target === far && c.status === 'bind'), 'farthest target bound');
  h.run(0.2);
  approx(far.findBuff(`glady:slow:${u.id}`).mods.moveMul, 1 + bb.move_speed, 1e-9);
  const x0 = far.x;
  h.runUntil(() => !u.skill.active, 20);
  h.run(1.8);   // the closing FinalAttack's 捕网 (its OnAttack, 0.367 s; 0.3 s to the net's place, then 1 s to her)
  const pulses = dmgBy(h, u, (c) => c.dmg?.tags?.includes('tornado') && c.target === far);
  assert.equal(pulses.length, Math.floor((D(id).skill.duration - 0.1) / bb.interval + 1e-9) + 1, 'one pulse as it forms, then every 1.5 s');
  approx(pulses[0].amount, u.s.atk * bb.atk_scale * t1.atk_scale, 1e-6, 'the tornado is calculated from her: ×1.3 too (glady_t_2)');
  assert.ok(far.x < x0 - 0.3, 'pulled towards her at the end');
  checkInvariants(h.b);
});

test('歌蕾蒂娅 S3: the skill-end 捕网 has radius 1, the tornado 1.5 (PRTS 备注; GitHub #324, PR #329)', () => {
  const id = 'chess_char_4_12_a';
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 200, autoFinish: false });
  h.step();
  const u = h.unit(id);
  h.spawn('enemy_dummy', { pos: [10, 6] });   // the farthest enemy: bound, the tornado sits on it
  h.step();
  assert.ok(castNow(u.skill, 'test', { free: true }));
  assert.equal(u.mem.tornado, null, 'no tornado until 3 frames after the cast');
  h.run(0.15);
  assert.deepEqual([u.mem.tornado.x, u.mem.tornado.y], [6, 10]);
  const at = (x, y) => { const e = h.spawn('enemy_dummy', { pos: [10, 6] }); e.x = x; e.y = y; return e; };
  const inner = at(6, 9.1), outer = at(6, 11.25);   // 0.9 and 1.25 from the centre
  h.step();
  const p0 = [inner.x, inner.y, outer.x, outer.y];
  u.skill.end('test');
  h.run(0.6);
  assert.ok(Math.hypot(inner.x - p0[0], inner.y - p0[1]) > 0.3, 'the net pulls the enemy 0.9 from the centre');
  assert.deepEqual([outer.x, outer.y], [p0[2], p0[3]], 'the one 1.25 from the centre stays: outside the net');
  checkInvariants(h.b);
});

test('歌蕾蒂娅 S3: the slow comes with each hit for `interval` s, in or out of the tornado, and ends with it; both it and the bind end as she leaves (official client: ChantAttack `_activeBuffs`, `_detachAllBuffsWhenStopped`)', () => {
  const id = 'chess_char_4_12_a';
  const start = () => {
    const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 200, autoFinish: false });
    h.step();
    const u = h.unit(id), slow = (e) => !!e.findBuff(`glady:slow:${u.id}`), bound = h.spawn('enemy_dummy', { pos: [10, 6] });
    h.step();
    assert.ok(castNow(u.skill, 'test', { free: true }));
    h.runUntil(() => u.mem.tornado, 1);
    return { h, u, slow, bound, T: u.mem.tornado };
  };
  const { h, u, slow, bound, T } = start();
  const t0 = h.b.tickCount;   // the first step after the one it formed in
  const late = h.spawn('enemy_dummy', { pos: [10, 6] });
  h.step(10);
  assert.ok(slow(bound) && !slow(late), 'one that comes in between two hits is not slowed yet');
  h.runUntil(() => slow(late), 2);
  assert.ok(Math.abs(h.b.tickCount - t0 - 46) <= 1, `slowed by the next hit (${h.b.tickCount - t0})`);
  h.step(20);                // (its pull is over: 0.5 s)
  late.x = 6; late.y = 13;   // out of the tornado (1.5)
  h.step(20);
  assert.ok(slow(late), 'keeps it outside');
  h.step(10);
  assert.ok(!slow(late), 'until its 1.5 s are over');
  // (each runs out after the enemy's last move before the next hit, which renews it before it moves again)
  while (h.b.tickCount < T.end) { assert.ok(slow(bound) || h.b.tickCount === T.next, `one that stays in moves slowed all along (${h.b.tickCount - t0})`); h.step(); }
  assert.ok(slow(bound));
  h.step(2);
  assert.ok(!slow(bound), 'the last one is cut as the tornado stops');
  assert.ok(T.next - T.end > 2, 'it had time left');

  const gone = start();
  assert.ok(gone.slow(gone.bound) && gone.bound.s.flags.bind);
  gone.h.b.applyStatus(gone.bound, 'bind', { duration: 0.5 });
  gone.h.b.retreat(gone.u);
  assert.ok(!gone.slow(gone.bound), 'the slow ends as she leaves');
  assert.ok(gone.bound.s.flags.bind, 'another source\'s bind stays');
  gone.h.run(0.6);
  assert.ok(!gone.bound.s.flags.bind, 'hers ended');
  checkInvariants(gone.h.b);
});

test('歌蕾蒂娅 S3: the tornado forms 3 frames after the cast, its first pulse — damage and pull — at once (official client: Chant → ChantAttack → VortexMultiHitBehaviour)', () => {
  const id = 'chess_char_4_12_a';
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 200, autoFinish: false, hooks: ['damaged'], captureNoisy: true });
  h.step();
  const u = h.unit(id);
  h.spawn('enemy_dummy', { pos: [10, 6] });   // the farthest enemy: the tornado sits on it
  const near = h.spawn('enemy_dummy', { pos: [10, 6] });
  near.x = 6; near.y = 11.2;                    // 1.2 from the centre: inside the tornado (1.5)
  h.step();
  const d0 = Math.hypot(near.x - 6, near.y - 10);
  assert.ok(castNow(u.skill, 'test', { free: true }));
  const t0 = h.b.time;
  h.run(0.05);
  assert.equal(u.mem.tornado, null);
  assert.ok(Math.abs(Math.hypot(near.x - 6, near.y - 10) - d0) < 1e-9, 'not pulled before it forms');
  h.runUntil(() => u.mem.tornado, 1);
  approx(h.b.time - t0, 0.1, 0.034, 'formed 3 frames (0.1 s) after the cast');
  h.run(0.1);
  assert.ok(Math.hypot(near.x - 6, near.y - 10) < d0 - 0.05, 'pulled to the centre as it forms');
  assert.equal(dmgBy(h, u, (c) => c.dmg?.tags?.includes('tornado') && c.target === near).length, 1, 'the first pulse deals its damage as it forms');
  checkInvariants(h.b);
});

test('歌蕾蒂娅 S3: the Chant\'s ON sounds at its spell, 1 frame after the cast — 2 frames before the tornado forms (docs/rules/audio.md 「스킬 시전 능력 소리」)', () => {
  const id = 'chess_char_4_12_a';
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 200, autoFinish: false });
  h.step();
  const u = h.unit(id);
  h.spawn('enemy_dummy', { pos: [10, 6] });
  h.step();
  h.events.splice(0);
  assert.ok(castNow(u.skill, 'test', { free: true }));
  const t0 = h.b.time;
  let on = null, tornado = null;
  for (let i = 0; i < 10; i++) {
    h.step();
    for (const e of h.events.splice(0)) {
      if (e[0] !== 'fx' || e[4]?.id !== u.id) continue;
      if (e[1] === 'kitHit' && e[4].k === 'glady:s3') { assert.equal(on, null, 'one ON'); on = h.b.time - t0; }
      if (e[1] === 'tornado') { tornado = h.b.time - t0; assert.equal(e[4].k, undefined, 'the tornado carries no sound'); }
    }
  }
  assert.ok(on != null && tornado != null, `both: ${on} ${tornado}`);
  approx(tornado - on, 2 * h.b.dt, 1e-6, 'the ON 2 frames before the tornado');
  approx(on, h.b.dt, h.b.dt + 1e-6, 'the ON 1 frame after the cast');
  checkInvariants(h.b);
});

test('歌蕾蒂娅 S3: the closing 捕网 lands where the target stood at the cast (RangedAttackWithDoubleConfirm m_cachedPosition), not on the tornado', () => {
  const id = 'chess_char_4_12_a';
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 200, autoFinish: false });
  h.step();
  const u = h.unit(id);
  const far = h.spawn('enemy_dummy', { pos: [10, 6] });
  h.step();
  assert.ok(castNow(u.skill, 'test', { free: true }));
  far.x = 6.4;                                  // it moves before the tornado forms (3 frames)
  h.run(0.15);
  assert.deepEqual([u.mem.tornado.x, u.mem.tornado.net.x], [6.4, 6]);
  const e = h.spawn('enemy_dummy', { pos: [10, 6] });
  e.x = 5.1; e.y = 10;                          // 0.9 from the cast place, 1.3 from the tornado
  h.step();
  const x0 = e.x;
  u.skill.end('test');
  h.run(1.4);
  assert.ok(e.x < x0 - 0.3, 'the net around the cast place pulls it');
  checkInvariants(h.b);
});

test('歌蕾蒂娅 S3: the closing 捕网 pulls to 0.5 + random 0–0.3 tiles in front of her, stopping 0.05 short or inside her block range (NetCatcherProjectile OnInit / _DoPull)', () => {
  const id = 'chess_char_4_12_a';
  // (the random draw decides: 0 → the block range 0.6708 stops it first; 0.3 → 0.05 short of the point 0.8 ahead)
  for (const [draw, want] of [[0, 0.6708], [0.3, 0.85]]) {
    const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy({ mass: 0 }) } }, units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 200, autoFinish: false });
    h.step();
    const u = h.unit(id);
    const far = h.spawn('enemy_dummy', { pos: [10, 6] });
    h.step();
    assert.ok(castNow(u.skill, 'test', { free: true }));
    h.run(0.15);
    const range = h.b.rng.range;
    h.b.rng.range = (a, b) => a + draw * (b - a) / 0.3;
    u.skill.end('test');
    h.run(1.5);
    h.b.rng.range = range;
    approx(Math.hypot(far.x - u.x, far.y - u.y), want - 0.1, 0.151, `draw ${draw}: stops ${want} from her (docs/rules/sim.md 「글래디아 S3 시작 순서」)`);
    checkInvariants(h.b);
  }
});

test('歌蕾蒂娅 S3: the 捕网 the screen draws is the one on its follow target, ended as that net stops — not after a fixed 1.3 s (SnsantSkill2ProjectileEffectBehaviour, docs/rules/fx.md 「다른 필드 투사체」)', () => {
  const id = 'chess_char_4_12_a';
  for (const caught of [2, 0]) {
    const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy({ mass: 0 }) } }, units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 200, autoFinish: false });
    h.step();
    const u = h.unit(id);
    const far = h.spawn('enemy_dummy', { pos: [10, 6] });
    h.step();
    assert.ok(castNow(u.skill, 'test', { free: true }));
    h.run(0.15);
    const foes = caught ? [far, h.spawn('enemy_dummy', { pos: [10, 6] })] : [];
    if (caught) { foes[1].x = 5.3; foes[1].y = 10; } else far.x = far.y = 99;   // (the second nearer to her; none: no one in the net)
    h.step();
    h.events.splice(0);
    u.skill.end('test');
    let pull = null, stop = null;
    const t0 = h.b.time;
    for (let i = 0; i < 90; i++) {
      h.step();
      for (const e of h.events.splice(0)) {
        if (e[0] === 'fx' && e[4]?.id === u.id && e[1] === 'pull') pull = e[4];
        if (e[0] === 'fx' && e[4]?.id === u.id && e[1] === 'netStop') { assert.equal(stop, null, 'one netStop'); stop = { t: h.b.time - t0, d: Math.hypot(foes[1].x - u.x, foes[1].y - u.y) }; }
      }
    }
    if (!caught) { assert.equal(pull, null, 'no one caught: no net drawn'); assert.equal(stop, null); continue; }
    // (its follow target: the nearest to her of those caught, none in her block range as it is thrown — NetCatcherProjectile.GetEffectFollowTarget)
    assert.deepEqual(pull.foes.slice().sort(), foes.map((e) => e.id).sort());
    assert.ok(pull.br > 0.6 && pull.br < 0.7, 'the block range its follow target is picked by');
    assert.ok(stop && stop.t < 1.25, `it stopped as its enemy reached her, before the 1.3 s it was always drawn: ${stop?.t}`);
    assert.ok(stop.d < 0.95, `its enemy (the nearer one) at her front: ${stop.d}`);
    checkInvariants(h.b);
  }
});

test('歌蕾蒂娅 S3: no closing FinalAttack while she cannot use her attack (缴械: _checkCanUseAbilityFlag) — no 捕网, no hold', () => {
  const id = 'chess_char_4_12_a';
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 200, autoFinish: false });
  h.step();
  const u = h.unit(id);
  const far = h.spawn('enemy_dummy', { pos: [10, 6] });
  h.step();
  assert.ok(castNow(u.skill, 'test', { free: true }));
  h.runUntil(() => u.skill.timeLeft < 0.5, 20);
  h.b.applyStatus(u, 'disarm', { duration: 5, source: far });
  assert.ok(u.s.flags.disarm, 'disarmed');
  const x0 = far.x;
  h.runUntil(() => !u.skill.active, 2);
  assert.ok(!(/** @type {number} */ (u.skillStateUntil) > h.b.time), 'no Skill-state hold after the skill');
  h.run(0.6);
  assert.ok(Math.abs(far.x - x0) < 1e-6, 'no 捕网');
  checkInvariants(h.b);
});

test('歌蕾蒂娅 阿戈尔的波涛: 深海猎人 regen 2.5 %/s and −25 % damage from 海怪; elite drag damage', () => {
  const id = 'chess_char_4_12_a', t0 = D(id).talents[0].bb;
  const sea = withTags(dummy({ key: 'enemy_sea', atk: 0 }), ['seamonster']);
  const h = makeBattle({ defs: { enemies: { enemy_sea: sea } }, units: [{ chessId: id, row: 10, col: 3 }, { chessId: 'chess_char_2_07_a', row: 9, col: 5 }], timeLimit: 30, hooks: ['damaged'], captureNoisy: true });
  h.run(0.3);
  const ghost = h.unit('chess_char_2_07_a');
  approx(ghost.findBuff(`glady:tide:${h.unit(id).id}`).mods.hpRegenRatio, t0.hp_recovery_per_sec_by_max_hp_ratio, 1e-9);
  const e = h.spawn('enemy_sea', { pos: [12, 9] });
  const n0 = noisy(h, 'damaged').length;
  h.b.dealDamage(e, ghost, { amount: 1000, type: 'arts' });
  const got = noisy(h, 'damaged')[n0];
  approx(got.amount, 1000 * (1 - ghost.s.res / 100) * (1 - t0.damage_resistance), 1e-6);
  // elite: drag damage during pulls
  const g = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: 'chess_char_4_12_b', row: 10, col: 3 }], timeLimit: 30, hooks: ['damaged'], captureNoisy: true });
  g.step();
  const gl = g.unit('chess_char_4_12_b');
  g.spawn('enemy_dummy', { pos: [10, 5] });
  g.spawn('enemy_dummy', { pos: [10, 6] });
  g.step();
  castNow(gl.skill, 'test', { free: true });
  g.runUntil(() => !gl.skill.active, 20);
  assert.ok(dmgBy(g, gl, (c) => c.dmg?.tags?.includes('drag')).length > 0, 'drag damage');
});

test('灵知 S2: 130 % ATK arts + 2.5 s cold to all in range; fully charged cast freezes; 坚冰 fragile; 殊途同归 resistance', () => {
  const id = 'chess_char_4_13_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb, t1 = D(id).talents[1].bb;
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }, { chessId: 'chess_char_1_02_a', row: 12, col: 3 }], timeLimit: 300,
    hooks: ['damaged', 'statusApplied', 'skillStart'], captureNoisy: true });
  h.step();
  const u = h.unit(id), kj = h.unit('chess_char_1_02_a');
  // 殊途同归: after 10 s a 谢拉格 operator halves negative statuses
  h.run(t1.interval + 0.3);
  assert.ok(kj.findBuff(`gnosis:resist:${u.id}`), 'the engine 抵抗 status');
  h.b.applyStatus(kj, 'stun', { duration: 4 });
  approx(kj.findBuff('stun').timeLeft, 4 * (1 + t1.one_minus_status_resistance), 1e-9);
  // both charges stored (no enemy for a while) ⇒ the first cast is a charged one
  assert.ok(h.runUntil(() => u.skill.charges === u.skill.maxCharges, 30));
  const a = h.spawn('enemy_dummy', { pos: [10, 4] }), b = h.spawn('enemy_dummy', { pos: [11, 5] });
  assert.ok(h.runUntil(() => u.skill.activations >= 1 && !u.skill._spell, 5));
  h.strike(u);
  const burst = dmgBy(h, u, (c) => c.dmg?.tags?.includes('burst'));
  assert.equal(burst.length, 2, 'both enemies');
  approx(burst[0].amount, u.s.atk * bb.atk_scale * t0.damage_scale_freeze, 1e-6, 'on the enemy its two colds froze (active_buffs_first.test.js)');
  assert.ok(a.s.flags.freeze && b.s.flags.freeze, 'charged cast: second cold ⇒ freeze');
  // its clip: the charged mode S2+ (the 'skill' event's variant, render anims skill `variants`)
  assert.deepEqual(h.eventsOf('skill').filter((e) => e[1] === u.id && e[2] === 1)[0][3], 'charged');
  h.run(0.2);
  approx(a.findBuff('gnosis:fragile').mods.dmgTakenMul, t0.damage_scale_freeze, 1e-9, 'frozen ×2 fragile');
  // next (single-charge) cast only chills once per enemy
  assert.ok(h.runUntil(() => u.skill.activations >= 2 && !u.skill._spell, 20));
  h.strike(u);
  const starts = noisy(h, 'skillStart').filter((c) => c.unit === u).map((c) => c.t);
  const colds = (T) => noisy(h, 'statusApplied').filter((c) => c.source === u && c.status === 'cold' && c.duration === bb.cold && c.t >= T && c.t < T + 1).length;
  const freezes = (T) => noisy(h, 'statusApplied').filter((c) => c.source === u && c.status === 'freeze' && c.t >= T && c.t < T + 1).length;
  // charged: two colds on each of the two enemies — each enemy's pair becomes one freeze (友方寒冷 「两两一对」, since 0.2.0)
  assert.equal(colds(starts[0]), 2, 'charged: the first cold on each enemy lands as a cold');
  assert.equal(freezes(starts[0]), 2, 'charged: the second cold on each enemy turns the pair into a freeze');
  // (≈ 2.2 s later — the automatic operations' block: an enemy still cold from her normal attack freezes instead)
  // (a normal attack's shot may land in the same tick — projectile_chr_gnosis TRACE 9, ai.js opShot —: each enemy once)
  const chilled = (T) => new Set(noisy(h, 'statusApplied').filter((c) => c.source === u && c.t >= T && c.t < T + 1
    && ((c.status === 'cold' && c.duration === bb.cold) || c.status === 'freeze')).map((c) => c.target));
  assert.equal(chilled(starts[1]).size, 2, 'single charge: one cold each');
  assert.ok(colds(starts[1]) <= 2, 'single charge: one cold each');
  // normal attacks chill for 1 s
  assert.ok(h.runUntil(() => noisy(h, 'statusApplied').some((c) => c.source === u && c.status === 'cold' && c.duration === t0.cold), 5));
  checkInvariants(h.b);
});

test('灵知 殊途同归 抵抗: scales the incoming status (never shortens a longer one), once for several 灵知, never on top of 流明’s 抵抗', () => {
  const id = 'chess_char_4_13_a', t1 = D(id).talents[1].bb;
  const mul = 1 + t1.one_minus_status_resistance;
  // two 灵知 on the board: still a single ×0.5
  const h = makeBattle({ units: [{ chessId: id, row: 10, col: 3 }, { chessId: 'chess_char_4_13_b', row: 11, col: 3 }, { chessId: 'chess_char_1_02_a', row: 12, col: 3 }], timeLimit: 300, hooks: [] });
  const kj = h.unit('chess_char_1_02_a');
  h.run(t1.interval + 0.3);
  assert.equal(kj.buffs.filter((b) => b.status === 'resist').length, 2);
  h.b.applyStatus(kj, 'stun', { duration: 10 });
  approx(kj.findBuff('stun').timeLeft, 10 * mul, 1e-9, 'one 抵抗 for two 灵知');
  // a shorter resisted re-application never cuts the running one (8 s → 4 s < 5 s left)
  h.b.applyStatus(kj, 'stun', { duration: 8 });
  approx(kj.findBuff('stun').timeLeft, 10 * mul, 1e-9, 'the longer stun keeps running');
  checkInvariants(h.b);
  // 流明 (凡人之愿) also grants 抵抗 to the 谢拉格 operator he heals: the two never compound
  const g = makeBattle({ units: [{ chessId: id, row: 10, col: 3 }, { chessId: 'chess_char_6_14_a', row: 11, col: 3 }, { chessId: 'chess_char_1_02_a', row: 12, col: 3 }], timeLimit: 300, hooks: [] });
  const k2 = g.unit('chess_char_1_02_a');
  g.run(t1.interval + 0.3);
  k2.hp = k2.s.maxHp * 0.5;
  assert.ok(g.runUntil(() => k2.hp > k2.s.maxHp * 0.5 + 1, 10), '流明 healed the 谢拉格 operator');
  const r = k2.findBuff('resist');
  assert.ok(r && r.timeLeft > 1, '凡人之愿 抵抗 beside 灵知\'s');
  assert.equal(k2.buffs.filter((b) => b.status === 'resist').length, 2);
  g.b.applyStatus(k2, 'stun', { duration: 4 });
  approx(k2.findBuff('stun').timeLeft, 4 * mul, 1e-9, 'a single ×0.5');
  checkInvariants(g.b);
});

test('莱恩哈特 S2: 170 % ATK arts to all enemies in the wider skill range + RES −8 % for 6 s; 破片杀伤 +4 % per enemy', () => {
  const id = 'chess_char_4_14_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb;
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy({ res: 50 }) } }, units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 120, hooks: ['damaged'], captureNoisy: true });
  h.step();
  const u = h.unit(id);
  const inR = h.spawn('enemy_dummy', { pos: [10, 5] }), outR = h.spawn('enemy_dummy', { pos: [10, 6] }); // +3 only in the skill range
  h.run(0.2);
  assert.equal(u.findBuff('lionhd:t1').mods.atkPct, t0.atk * 1, 'one enemy in the normal range');
  assert.ok(h.runUntil(() => u.skill.activations >= 1 && !u.skill._spell, 30));
  h.strike(u);
  const burst = dmgBy(h, u, (c) => c.dmg?.tags?.includes('burst'));
  assert.ok(burst.some((c) => c.target === outR), 'reaches the wider range');
  approx(burst[0].amount, u.s.atk * bb.atk_scale * (1 - 0.5 * (1 + bb.magic_resistance)), 1e-6, 'on the RES its own cut left (active_buffs_first.test.js)');
  approx(outR.s.res, 50 * (1 + bb.magic_resistance), 1e-9);
  h.run(bb.duration + 0.1);
  approx(outR.s.res, 50, 1e-9, 'debuff expired');
  assert.ok(inR.alive);
});

test('同名效果取最高: two 灵知 never compound 坚冰, two 莱恩哈特 never compound the RES cut (one instance per enemy, the strongest)', () => {
  // DESIGN §20.10 (the 奥术 rule): a pair / 联防 partner's copy of the same operator puts the same-named effect on the
  // same enemy — one instance, the strongest (PRTS 作战机制 "同名buff…只能表现出一个"), never m × m
  const gn = 'chess_char_4_13_a', t0 = D(gn).talents[0].bb;
  const g = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: gn, row: 10, col: 3 }, { chessId: gn, row: 11, col: 3 }], timeLimit: 60, hooks: [] });
  g.step();
  const both = g.b.allyUnits.filter((u) => u.def.id === gn);
  assert.equal(both.length, 2, 'two 灵知 on the board');
  const e = g.spawn('enemy_dummy', { pos: [10, 4] });
  let seen = 0, frozen = false, since = 0;
  for (let i = 0; i < 120; i++) { // 4 s: chilled / frozen by both
    g.step();
    if (!!e.s.flags.freeze !== frozen) { frozen = !!e.s.flags.freeze; since = g.b.time; }
    const fr = e.buffs.filter((b) => String(b.key).startsWith('gnosis:fragile'));
    assert.ok(fr.length <= 1, `one 坚冰 instance (${fr.map((b) => b.key)})`);
    if (!fr.length) continue;
    seen++;
    approx(e.s.dmgTakenMul, fr[0].mods.dmgTakenMul, 1e-9, 'the only damage-taken modifier');
    assert.ok(e.s.dmgTakenMul <= t0.damage_scale_freeze + 1e-9, `never ${t0.damage_scale_cold}² / ${t0.damage_scale_freeze}² (${e.s.dmgTakenMul})`);
    // the strongest once the aura looked again (every 0.1 s) since the enemy froze or thawed
    const want = frozen ? t0.damage_scale_freeze : t0.damage_scale_cold;
    if (g.b.time - since > 0.1 + 1e-9) assert.ok(fr[0].mods.dmgTakenMul >= want - 1e-9, `the strongest (${fr[0].mods.dmgTakenMul})`);
  }
  assert.ok(seen > 30, `坚冰 was up (${seen})`);
  const lh = 'chess_char_4_14_a', bb = D(lh).skill.bb;
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy({ res: 50 }) } }, units: [{ chessId: lh, row: 10, col: 3 }, { chessId: lh, row: 11, col: 3 }], timeLimit: 60, hooks: [] });
  h.step();
  const two = h.b.allyUnits.filter((u) => u.def.id === lh);
  assert.equal(two.length, 2);
  const x = h.spawn('enemy_dummy', { pos: [10, 5] });
  h.step();
  for (const u of two) assert.ok(castNow(u.skill, 'test', { free: true }), 'S2 cast');
  for (const u of two) h.strike(u);
  assert.equal(x.buffs.filter((b) => String(b.key).startsWith('lionhd:res')).length, 1, 'one RES cut');
  approx(x.s.res, 50 * (1 + bb.magic_resistance), 1e-9, 'RES −8 % once, not twice');
  h.run(bb.duration + 0.1);
  approx(x.s.res, 50, 1e-9, 'expired');
});

test('录武官 S2: healed allies regain 80 HP whenever damaged for 10 s; 学成于聚 SP +1 & ASPD +16 when an operator in range casts', () => {
  const id = 'chess_char_4_15_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb;
  const h = makeBattle({ units: [{ chessId: id, row: 10, col: 3 }, { chessId: 'chess_char_1_02_a', row: 10, col: 4 }], timeLimit: 60, hooks: ['heal'], captureNoisy: true });
  h.step();
  const u = h.unit(id), ally = h.unit('chess_char_1_02_a');
  const sp0 = u.skill.sp;
  castNow(ally.skill, 'test', { free: true });
  approx(u.skill.sp, sp0 + t0.sp, 1e-9);
  approx(u.s.aspd, u.base.aspd + t0.attack_speed, 1e-9);
  assert.ok(castNow(u.skill, 'test', { free: true }));
  h.runUntil(() => u.skill.active, 2);   // (after its begin clip: skills.js _beginCast)
  approx(u.s.atk, u.base.atk * (1 + bb.atk), 1e-9);
  h.b.dealDamage(null, ally, { amount: ally.s.maxHp * 0.6, type: 'true' });
  // one guard per target, the latest healer's (reckpr_02[heal_listener]; her one kit, op-reckpr.js)
  h.runUntil(() => ally.findBuff('reckpr:guard'), 5);
  assert.ok(ally.findBuff('reckpr:guard')?.data.src === u, 'guard buff after her heal');
  const n0 = noisy(h, 'heal').length;
  h.b.dealDamage(null, ally, { amount: 300, type: 'true' });
  const hl = noisy(h, 'heal').slice(n0).filter((c) => c.source === u && c.target === ally);
  assert.equal(hl.length, 1);
  approx(hl[0].amount, bb['attack@fixed_heal_value'] * ally.s.healingTakenMul, 1e-6);
});

test('录武官 / 华法琳 elite trait: heals on allies below 50 % are ×1.15', () => {
  for (const id of ['chess_char_4_15_b', 'chess_char_4_26_b']) {
    const tb = D(id).traitBb;
    const h = makeBattle({ units: [{ chessId: id, row: 10, col: 3 }, { chessId: 'chess_char_1_02_a', row: 10, col: 4 }], timeLimit: 30, hooks: ['heal'], captureNoisy: true });
    h.step();
    const u = h.unit(id), ally = h.unit('chess_char_1_02_a');
    h.b.dealDamage(null, ally, { amount: ally.s.maxHp * 0.8, type: 'true' });
    h.runUntil(() => noisy(h, 'heal').some((c) => c.source === u && c.target === ally), 10);
    const first = noisy(h, 'heal').find((c) => c.source === u && c.target === ally);
    approx(first.amount, u.s.atk * tb.heal_scale, 1e-6, id);
  }
});

test('缄默德克萨斯 S3 (passive): deploy burst 2 × 115 % arts + 1.5 s stun (0.6 s after the two frames of `1Frame`, 0.2 s apart), sword rain ≤ 2 targets/s for 6 s (first at 1.5 s: 0.4 s after the rain buff, a frame after the 1 s burst casting, swords born 0–0.3 s late, each hitting 0.1 s after); talents', () => {
  const id = 'chess_char_4_16_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb, t1 = D(id).talents[1].bb;
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 5 }], timeLimit: 120, hooks: ['damaged', 'statusApplied'], captureNoisy: true });
  h.step();
  const u = h.unit(id);
  approx(u.s.aspd, u.base.aspd + t1.attack_speed, 1e-9, 'swordplay ASPD');
  approx(u.s.dmgTakenMul, 1 - t1.damage_resistance, 1e-9);
  const es = [h.spawn('enemy_dummy', { pos: [9, 4] }), h.spawn('enemy_dummy', { pos: [11, 6] }), h.spawn('enemy_dummy', { pos: [10, 4] })];
  h.b.retreat(u);
  assert.ok(h.b.redeploy(u));
  const t0d = h.b.time;
  approx(u.s.atk, u.base.atk * (1 + t0.atk), 1e-9, 'ATK +20 % during the passive');
  assert.equal(dmgBy(h, u, (c) => c.dmg?.tags?.includes('burst')).length, 0, 'the burst waits for its 0.6 s pre-delay');
  h.run(1);
  const burst = dmgBy(h, u, (c) => c.dmg?.tags?.includes('burst'));
  assert.equal(burst.length, 6, 'two hits on each of the 3 surrounding enemies');
  const bt = [...new Set(burst.map((c) => +(c.t - t0d).toFixed(3)))];
  assert.equal(bt.length, 2);
  assert.ok(Math.abs(bt[0] - 20 / 30) < 2e-3 && Math.abs(bt[1] - 26 / 30) < 2e-3, `burst at ${bt}`);
  approx(burst[0].amount, u.s.atk * bb['appear.atk_scale'], 1e-6);
  assert.equal(noisy(h, 'statusApplied').filter((c) => c.source === u && c.status === 'stun' && c.duration === bb['appear.stun']).length, 6, 'each hit stuns');
  h.run(D(id).skill.duration + 1.6);
  const rain = dmgBy(h, u, (c) => c.dmg?.tags?.includes('swordRain'));
  // waves: the first 0.4 s after the rain buff (ModeWithSwordRain's, 33 frames after the deployment), then every second; each sword is born 0–0.3 s after its wave
  // ('swordRain') and hits as its `_lifeTime` 0.1 s ends (projectile_chr_texas2_s3_sword_rain)
  const first = 1.6;
  const born = h.eventsOf('fx').filter((f) => f[1] === 'swordRain').map((f) => f[4].id);
  assert.equal(born.length, rain.length, 'one fx a sword, as it is born');
  const waves = new Map();
  for (const c of rain) {
    const k = Math.floor(c.t - t0d - first + 1e-6);
    assert.ok(c.t - t0d - first - k <= 0.3 + h.TICK + 1e-9, `sword at ${(c.t - t0d).toFixed(3)} s`);
    waves.set(k, (waves.get(k) ?? 0) + 1);
  }
  assert.equal(waves.size, D(id).skill.duration, 'one rain per second while the passive lasts');
  assert.ok([...waves.values()].every((n) => n === bb.max_target), '≤ 2 distinct targets');
  assert.ok(new Set(rain.map((c) => c.t)).size > waves.size, 'the swords of a wave do not all land together');
  approx(rain[0].amount, u.base.atk * (1 + t0.atk) * bb.atk_scale, 1e-6);
  assert.equal(u.skill.active, false, 'ATK bonus ends with the skill');
  approx(u.s.atk, u.base.atk);
});

test('缄默德克萨斯: first kill after the deploy hits ⇒ recast on the next tick with its full heal; 剑术 buff removed', () => {
  const id = 'chess_char_4_16_a';
  const h = makeBattle({ defs: { enemies: { enemy_weak: dummy({ key: 'enemy_weak', hp: 50 }), enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 5 }], timeLimit: 60, hooks: [] });
  h.step();
  const u = h.unit(id);
  h.run(1); // past the two S3 deploy hits (texas2_recast_not_valid)
  h.spawn('enemy_dummy', { pos: [10, 6] });
  h.b.dealDamage(null, u, { amount: u.s.maxHp * 0.5, type: 'true' });
  h.spawn('enemy_weak', { pos: [9, 5] });
  h.runUntil(() => u.mem.texasKilled, 10);
  assert.ok(u.mem.texasKilled);
  assert.equal(u.findBuff('texas2:swordplay'), null);
  assert.equal(u.skill.activations, 1, 'the pending recast waits for a later tick (MultiAppearSkill.OnTick)');
  assert.ok(u.hpRatio < 0.9, 'the heal is the recast\'s skill start');
  assert.ok(h.runUntil(() => u.skill.activations === 2 && !u.skill._spell, 0.1), 'skill recast');
  assert.equal(u.skill.active, true);
  approx(u.hpRatio, 1, 1e-3, 'full heal');
});

test('缄默德克萨斯: a stunned first kill recasts once she can act again', () => {
  const id = 'chess_char_4_16_a';
  const h = makeBattle({ defs: { enemies: { enemy_weak: dummy({ key: 'enemy_weak', hp: 50 }) } }, units: [{ chessId: id, row: 10, col: 5 }], timeLimit: 60, hooks: [] });
  h.step();
  const u = h.unit(id);
  h.run(1.1);   // past the burst's casting (texas2_recast_not_valid)
  const e = h.spawn('enemy_weak', { pos: [9, 5] });
  h.b.applyStatus(u, 'stun', { duration: 1 });
  h.b.dealDamage(u, e, { amount: 1e6, type: 'true' });
  assert.ok(u.mem.texasKilled && !u.canAct);
  h.run(0.8);
  assert.equal(u.skill.activations, 1, 'no recast while stunned');
  assert.ok(h.runUntil(() => u.skill.activations === 2 && !u.skill._spell, 0.5), 'recast after the stun');
});

test('星熊 S2 (passive): DEF +13 % and 65 % ATK thorns; 战术装甲 negates ~25 % of hits; 重装 aura DEF +6 %', () => {
  const id = 'chess_char_4_17_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb, t1 = D(id).talents[1].bb;
  const h = makeBattle({ defs: { enemies: { enemy_hitter: dummy({ key: 'enemy_hitter', atk: 900, bat: 0.5 }) } }, units: [{ chessId: id, row: 9, col: 5 }, { chessId: 'chess_char_1_02_a', row: 11, col: 5 }],
    timeLimit: 200, hooks: ['damaged', 'attack'], captureNoisy: true, seed: 4 });
  h.run(0.3);
  const u = h.unit(id), mh = h.unit('chess_char_1_02_a');
  approx(u.s.def, u.base.def * (1 + bb.def + t1.def), 1e-9);
  approx(mh.s.def, mh.base.def * (1 + t1.def), 1e-9, '角峰 (重装) aura');
  const e = h.spawn('enemy_hitter', { pos: [9, 5] });
  h.run(60);
  const swings = noisy(h, 'attack').filter((c) => c.attacker === e).length;
  const landed = noisy(h, 'damaged').filter((c) => c.source === e && c.target === u).length;
  const thorns = dmgBy(h, u, (c) => c.dmg?.tags?.includes('counter'));
  // inverse_damage's InverseDamage has `_filterModifierCancelled` false: a hit her 战术装甲 negates is answered too
  // (docs/rules/sim.md 「무적·수면 대상에게 간 피해의 계산」)
  assert.equal(thorns.length, swings, 'one thorn per attack, a negated one included');
  approx(thorns[0].amount, u.s.atk * bb.atk_scale, 1e-6);
  const blockRate = 1 - landed / swings;
  assert.ok(Math.abs(blockRate - t0.prob) < 0.08, `block rate ${blockRate}`);
});

test('泥岩 S2: after 5 hits the next attack heals 4 % and deals 190 % phys to all ground enemies around; 沃土予身 layers; 萨卡兹 −30 %', () => {
  const id = 'chess_char_4_18_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb, t1 = D(id).talents[1].bb;
  const sarkaz = withTags(dummy({ key: 'enemy_sarkaz', atk: 300, bat: 1 }), ['sarkaz']);
  const h = makeBattle({ defs: { enemies: { enemy_sarkaz: sarkaz, enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 5 }],
    timeLimit: 200, hooks: ['damaged', 'heal', 'skillStart'], captureNoisy: true, seed: 6 });
  h.step();
  const u = h.unit(id);
  assert.equal(u.findBuff('mudrok:layers').shieldHits, t0.times, '1 layer on deploy');
  const side = h.spawn('enemy_dummy', { pos: [11, 6] });   // diagonal: outside her normal range
  const hitter = h.spawn('enemy_sarkaz', { pos: [10, 5] }); // blocked, attacks her
  h.runUntil(() => noisy(h, 'damaged').some((c) => c.source === hitter && c.target === u), 5);
  const first = noisy(h, 'damaged').find((c) => c.source === hitter && c.target === u);
  assert.equal(first.amount, 0, 'first hit absorbed by the layer');
  assert.ok(noisy(h, 'heal').some((c) => c.source === u && c.target === u), 'broken layer heals');
  h.runUntil(() => noisy(h, 'damaged').filter((c) => c.source === hitter && c.target === u && c.amount > 0).length >= 1, 5);
  const hit = noisy(h, 'damaged').find((c) => c.source === hitter && c.target === u && c.amount > 0);
  approx(hit.amount, Math.max(300 - u.s.def, 15) * (1 - t1.damage_resistance), 1e-6, 'sarkaz −30 %');
  assert.ok(h.runUntil(() => u.skill.activations >= 1 && !u.skill._spell, 30));
  h.run(u.s.interval + 0.1);
  const slam = dmgBy(h, u, (c) => c.dmg.isSkill);
  assert.ok(slam.some((c) => c.target === side), 'hits the ground enemy around her');
  approx(slam.find((c) => c.target === side).amount, u.s.atk * bb.atk_scale, 1e-6);
  checkInvariants(h.b);
});

test('焰尾 S3: +8 DP over the skill, 60 % dodge, block +1; 前锋剑术 riposte after a dodge; 卡西米尔 aura +22 % dodge', () => {
  const id = 'chess_char_4_19_a', bb = D(id).skill.bb, t1 = D(id).talents[1].bb;
  const h = makeBattle({ defs: { enemies: { enemy_hitter: dummy({ key: 'enemy_hitter', atk: 200, bat: 0.5 }) } }, flags: { dpPerSec: 0 },
    units: [{ chessId: id, row: 10, col: 5 }, { chessId: 'chess_char_4_20_a', row: 12, col: 3 }], timeLimit: 200, hooks: ['damaged', 'dodge'], captureNoisy: true, seed: 8 });
  h.run(0.3);
  const u = h.unit(id), ft = h.unit('chess_char_4_20_a');
  approx(ft.s.dodgePhys, t1.prob, 1e-9, '远牙 is 卡西米尔');
  h.spawn('enemy_hitter', { pos: [10, 5] });
  assert.ok(h.runUntil(() => u.skill.active, 60));
  approx(u.s.dodgePhys, t1.prob, 1e-9, 'talent aura on herself (the S3 dodge is an independent roll)');
  assert.equal(u.s.blockCnt, u.base.blockCnt + bb.block_cnt);
  approx(u.s.interval, u.base.bat * bb.base_attack_time * 100 / u.s.aspd, 1e-9, '×0.7 attack interval');
  const dp0 = h.b.players[0].dp;
  h.runUntil(() => !u.skill.active, 20);
  approx(h.b.players[0].dp - dp0, bb.value * bb.cost, 1e-9, '+8 DP');
  h.run(20);
  assert.ok(noisy(h, 'dodge').some((c) => c.target === u));
  assert.ok(dmgBy(h, u, (c) => c.dmg?.tags?.includes('riposte')).length > 0, 'riposte hit');
});

test('焰尾 前锋剑术: the attack whose swing starts after a dodge hits every target again 0.2 s later (S3: 0.15 s), a dodge during a swing waits for the next', () => {
  const id = 'chess_char_4_19_a';
  for (const s3 of [false, true]) {
    const h = makeBattle({ defs: { enemies: { enemy_still: dummy({ key: 'enemy_still', atk: 0, speed: 0 }) } }, flags: { dpPerSec: 0 }, autoFinish: false,
      units: [{ chessId: id, row: 10, col: 5 }], timeLimit: 200 });
    h.run(0.3);
    const u = h.unit(id), e = h.spawn('enemy_still', { pos: [10, 5] }), hits = [];
    if (s3) assert.ok(castNow(u.skill, 'test', { free: true }), 'S3 on');
    else u.skill.activate = () => false;
    let swings = 0, dodgeAt = 0;
    h.b.on('swing', (c) => { if (c.unit === u) { swings++; if (swings === 2) dodgeAt = h.b.time + 0.05; } });
    h.b.on('damaged', (c) => { if (c.source === u && c.target === e) hits.push({ t: h.b.time, riposte: !!c.dmg.tags?.includes('riposte'), swings }); });
    for (let i = 0; i < 400 && !hits.some((x) => x.riposte); i++) {
      h.step();
      if (dodgeAt && h.b.time >= dodgeAt) { dodgeAt = 0; h.b.emit('dodge', { source: e, target: u, dmg: null }); }
    }
    const twice = hits.find((x) => x.riposte), first = hits.filter((x) => !x.riposte && x.t < twice.t).at(-1);
    assert.equal(first.swings, 3, 'the swing under way when she dodged is an ordinary one');
    const gap = twice.t - first.t, want = s3 ? 0.15 : 0.2;
    assert.ok(gap > want - 1e-6 && gap < want + 0.034, `${s3 ? 'S3' : 'plain'}: ${gap} s after the first`);
  }
});

test('远牙 S3: infinite line, ATK +80 %, ×1.25 beyond the normal range, taunt −1; 凝神 +15 %', () => {
  const id = 'chess_char_4_20_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb, t1 = D(id).talents[1].bb;
  const h = makeBattle({ defs: { enemies: { enemy_near: dummy({ key: 'enemy_near', def: 200 }), enemy_far: dummy({ key: 'enemy_far', def: 0 }) } },
    units: [{ chessId: id, row: 10, col: 2 }], timeLimit: 120, hooks: ['damaged'], captureNoisy: true });
  h.run(0.2);
  const u = h.unit(id);
  // 凝神 starts off: the client's toggle checker sets its first on time `delay` after the talent is attached
  assert.equal(u.findBuff('fartth:focus'), null, 'not on at deploy');
  h.run(t0.delay);
  approx(u.s.atk, u.base.atk * (1 + t0.atk), 1e-9, 'not hurt for `delay` s ⇒ +15 %');
  h.b.dealDamage(null, u, { type: 'element', element: 'burn', amount: 100 });
  h.run(0.2);
  assert.ok(u.findBuff('fartth:focus'), 'an element 损伤 is no damage modifier: kept');
  const far = h.spawn('enemy_far', { pos: [10, 10] });
  h.spawn('enemy_near', { pos: [10, 5] });
  assert.ok(h.runUntil(() => u.skill.active, 60));
  assert.equal(u.s.taunt, u.base.tauntLevel + t1.taunt_level);
  approx(u.s.atk, u.base.atk * (1 + t0.atk + bb.atk), 1e-9);
  h.runUntil(() => dmgBy(h, u, (c) => c.target === far).length >= 1, 10);
  approx(dmgBy(h, u, (c) => c.target === far)[0].amount, u.s.atk * bb.damage_scale, 1e-6, 'outside the original range ×1.25');
  h.b.dealDamage(null, u, { amount: 10, type: 'true' });
  h.run(0.2);
  assert.equal(u.findBuff('fartth:focus'), null, 'hurt ⇒ no 凝神');
});

test('白面鸮: SP aura +0.3/s for all allies (highest SP aura wins); S2 faster heals in a wider range', () => {
  const id = 'chess_char_4_21_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb;
  const h = makeBattle({ units: [{ chessId: id, row: 10, col: 3 }, { chessId: 'chess_char_1_02_a', row: 9, col: 5 }, { chessId: 'chess_char_4_02_a', row: 12, col: 4 }], timeLimit: 30, hooks: [] });
  h.run(0.3);
  const u = h.unit(id), mh = h.unit('chess_char_1_02_a'), mo = h.unit('chess_char_4_02_a');
  approx(mh.s.spRecovery, 1 + t0.sp_recovery_per_sec, 1e-9);
  approx(mo.s.spRecovery, 1 + Math.max(t0.sp_recovery_per_sec, D('chess_char_4_02_a').talents[0].bb.sp_recovery_per_sec), 1e-9, 'not cumulative');
  assert.ok(castNow(u.skill, 'test', { free: true }));
  approx(u.s.interval, u.base.bat + bb.base_attack_time, 1e-9);
  assert.ok(u.rangeKeys.length > u.baseRangeKeys.length);
});

test('银灰 S3: ATK +125 %, DEF −70 %, ≤ 4 targets at full (melee) scale; 领袖 −10 % redeploy for the team; 鹰眼视觉 reveals', () => {
  const id = 'chess_char_4_22_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb;
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }, { chessId: 'chess_char_1_02_a', row: 12, col: 3 }], timeLimit: 200, hooks: ['damaged'], captureNoisy: true });
  h.step();
  const u = h.unit(id), mh = h.unit('chess_char_1_02_a');
  const es = [[10, 6], [11, 4]].map((p) => h.spawn('enemy_dummy', { pos: p }));
  h.b.applyStatus(es[1], 'stealth', { duration: 100 });
  h.run(0.5);
  assert.ok(es[1].s.flags.reveal, 'revealed');
  h.runUntil(() => dmgBy(h, u, (c) => c.dmg.isAttack).length >= 1, 5);
  const pre = dmgBy(h, u, (c) => c.dmg.isAttack)[0];
  for (const p of [[10, 4], [10, 5], [9, 4]]) es.push(h.spawn('enemy_dummy', { pos: p }));
  approx(pre.amount, u.s.atk * D(id).traitBb.atk_scale, 1e-6, 'ranged ×0.8 before the skill');
  assert.ok(h.runUntil(() => u.skill.active, 90));
  approx(u.s.atk, u.base.atk * (1 + t0.atk + bb.atk), 1e-9);
  approx(u.s.def, u.base.def * (1 + bb.def), 1e-9);
  const n0 = dmgBy(h, u).length;
  h.run(u.s.interval + 0.05);
  const hits = dmgBy(h, u).slice(n0);
  assert.equal(new Set(hits.map((c) => c.target.id)).size, bb['attack@max_target']);
  approx(hits[0].amount, u.s.atk, 1e-6, 'melee scale');
  h.b.dealDamage(null, mh, { amount: 1e9, type: 'true' });
  approx(mh.respawnAt - mh.deathAt, mh.base.respawnTime * (1 + t0.respawn_time), 1e-9);
});

test('银灰 elite module: attacks add 10 % ATK arts', () => {
  const id = 'chess_char_4_22_b', tb = D(id).traitBb;
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }], enemies: [{ key: 'enemy_dummy', pos: [10, 4] }], timeLimit: 20, hooks: ['damaged'], captureNoisy: true });
  const u = h.unit(id);
  h.runUntil(() => dmgBy(h, u, (c) => c.dmg?.tags?.includes('module')).length >= 1, 5);
  approx(dmgBy(h, u, (c) => c.dmg?.tags?.includes('module'))[0].amount, u.s.atk * tb.atk_scale_m, 1e-6);
});

test('百炼嘉维尔 S3: ATK/ASPD/block up; only 50 % damage now, the rest as 20 s HP loss afterwards; talents', () => {
  const id = 'chess_char_4_23_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb, t1 = D(id).talents[1].bb;
  const h = makeBattle({ units: [{ chessId: id, row: 10, col: 5 }], timeLimit: 120, hooks: ['heal', 'damaged'], captureNoisy: true });
  h.run(0.2);
  const u = h.unit(id);
  approx(u.s.atk, u.base.atk * (1 + t0.atk), 1e-9, '战地巨斧');
  assert.ok(castNow(u.skill, 'test', { free: true }));
  approx(u.s.atk, u.base.atk * (1 + t0.atk + bb.atk), 1e-9);
  assert.equal(u.s.blockCnt, u.base.blockCnt + bb.block_cnt);
  const hp0 = u.hp;
  h.b.dealDamage(null, u, { amount: 1000, type: 'true' });
  approx(hp0 - u.hp, 1000 * (1 - bb.damage_resistance), 1e-9, 'half now');
  u.skill.end('test');
  const hp1 = u.hp;
  h.run(bb.final_duration + 0.5);
  const loss = noisy(h, 'damaged').filter((c) => c.target === u && c.dmg?.tags?.includes('hpLoss')).reduce((s, c) => s + c.amount, 0);
  approx(loss, 1000 * bb.damage_resistance, 1e-6, 'the rest over 20 s');
  assert.ok(u.hp <= hp1);
  // 医学背景
  h.b.heal(null, u, 100);
  const hl = noisy(h, 'heal').filter((c) => c.target === u).pop();
  approx(hl.amount, 100 * (u.hpRatio < t1.hp_ratio ? t1.heal_scale_2 : t1.heal_scale_1), 1e-9);
});

test('卡涅利安 S2: faster AoE with 0.3 s sluggish; charged cast: ATK +10 %, bind, 80 % heal; 蓄势待发 +0.6 SP/s', () => {
  const id = 'chess_char_4_24_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb, t1 = D(id).talents[1].bb;
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 5 }], timeLimit: 300, hooks: ['statusApplied', 'heal'], captureNoisy: true });
  h.step();
  const u = h.unit(id);
  h.runUntil(() => u.skill.charges >= 1, 40);
  h.run(0.2);
  approx(u.s.spRecovery, 1 + t1.sp_recovery_per_sec, 1e-9, 'SP regen up once a charge is stored');
  h.runUntil(() => u.skill.charges >= u.skill.maxCharges, 60);
  h.b.dealDamage(null, u, { amount: u.s.maxHp * 0.9, type: 'true' });
  h.spawn('enemy_dummy', { pos: [10, 6] });
  assert.ok(h.runUntil(() => u.skill.active, 5));
  approx(u.s.atk, u.base.atk * (1 + bb.atk), 1e-9, 'charged ATK bonus');
  approx(u.s.interval, u.base.bat + bb.base_attack_time, 1e-9);
  const selfHeal = noisy(h, 'heal').filter((c) => c.source === u && c.target === u).pop();
  approx(selfHeal.amount, u.s.maxHp * t0['billro_t_1[enhance].heal_scale'], 1e-6, 'charged heal ×2');
  // its clips: the charged mode S2_Enhance (the 'skill' event's variant, render anims skill `variants.charged`)
  const casts = () => h.eventsOf('skill').filter((e) => e[1] === u.id && e[2] === 1).map((e) => e.slice(3));
  assert.deepEqual(casts(), [['charged']]);
  h.run(3);
  assert.ok(noisy(h, 'statusApplied').some((c) => c.source === u && c.status === 'bind' && c.duration === bb['attack@root']));
  h.runUntil(() => !u.skill.active, 30);
  // an uncharged cast: sluggish
  h.runUntil(() => u.skill.active, 40);
  assert.deepEqual(casts(), [['charged'], []], 'an uncharged cast names no variant (mode S2)');
  h.run(3);
  assert.ok(noisy(h, 'statusApplied').some((c) => c.source === u && c.status === 'sluggish' && c.duration === bb['attack@sluggish']));
  checkInvariants(h.b);
});

test('卡涅利安 / 蜜蜡 elite trait: keep DEF +100 % / RES +10 during the skill', () => {
  for (const [id, pre] of [['chess_char_4_24_b', 'billro_e_002'], ['chess_char_4_05_b', 'soil_e_002']]) {
    const tb = D(id).traitBb;
    const h = makeBattle({ units: [{ chessId: id, row: 10, col: 5 }], timeLimit: 30, hooks: [] });
    h.step();
    const u = h.unit(id);
    castNow(u.skill, 'test', { free: true });
    h.runUntil(() => u.skill.active, 2);   // (after its begin clip: skills.js _beginCast)
    approx(u.s.def, u.base.def * (1 + tb[`${pre}[buff].def`]), 1e-9, id);
    approx(u.s.res, u.base.res + tb[`${pre}[buff].magic_resistance`], 1e-9, id);
  }
});

test('魔王 S3: range up, trait 65 % ATK/s (生命回复速度), 鼓舞 +65 % of her max HP, HP redistributed every 2 s; motes ×1.5; 萨卡兹 −10 %', () => {
  const id = 'chess_char_4_25_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb, t1 = D(id).talents[1].bb;
  const sarkaz = withTags(dummy({ key: 'enemy_sarkaz' }), ['sarkaz']);
  const h = makeBattle({ defs: { enemies: { enemy_sarkaz: sarkaz } }, units: [{ chessId: id, row: 10, col: 5 }, { chessId: 'chess_char_1_02_a', row: 10, col: 6 }, { chessId: 'chess_char_4_17_a', row: 9, col: 5 }],
    timeLimit: 120, hooks: ['heal', 'damaged'], captureNoisy: true });
  h.step();
  const u = h.unit(id), a = h.unit('chess_char_1_02_a'), b = h.unit('chess_char_4_17_a');
  // the motes orbit her (PRTS 备注: radius 1.15, 30°/s, 120° apart): each adjacent operator is touched as one passes by
  assert.ok(h.runUntil(() => a.findBuff(`cetsyr:mote:${u.id}`) && b.findBuff(`cetsyr:mote:${u.id}`), 12), 'adjacent operators collect motes');
  // 萨卡兹 damage reduction
  const e = h.spawn('enemy_sarkaz', { pos: [12, 9] });
  const n0 = noisy(h, 'damaged').length;
  h.b.dealDamage(e, a, { amount: 1000, type: 'true' });
  approx(noisy(h, 'damaged')[n0].amount, 1000 * (1 - t1.damage_resistance), 1e-9);
  // the trait: 生命回复速度 (an hpRegen buff — PRTS 分支特性信息 吟游者; professions.js bardRegen), ×1.5 with a mote
  const trait = (x) => x.findBuff(`trait:bard:${u.id}`)?.mods.hpRegen ?? 0;
  h.run(0.3);
  approx(trait(a), u.s.atk * D(id).traitBb['attack@atk_to_hp_recovery_ratio'] * t0['attack@trait_mul'], 1e-6, 'trait ×1.5 with a mote');
  assert.equal(noisy(h, 'heal').filter((c) => c.source === u && c.target === a).length, 0, 'no heal of hers');
  // S3
  h.b.dealDamage(null, b, { amount: b.s.maxHp * 0.7, type: 'true' });
  assert.ok(castNow(u.skill, 'test', { free: true }));
  h.run(0.3);
  approx(a.s.maxHp, a.base.maxHp + u.s.maxHp * bb.max_hp, 1e-6, '鼓舞');
  approx(u.s.maxHp, u.base.maxHp, 1e-9, 'not on herself');
  let redistributed = false;
  for (let i = 0; i < 90 && !redistributed; i++) { h.step(); redistributed = h.events.some((ev) => ev[0] === 'fx' && ev[1] === 'redistribute'); }
  assert.ok(redistributed);
  // (the operator after her in the tick line regenerates in that same step)
  approx(a.hpRatio, b.hpRatio, 1e-3, 'equal HP ratios after redistribution');
  h.run(0.3);
  approx(trait(b), u.s.atk * bb['attack@atk_to_hp_recovery_ratio'] * (b.findBuff(`cetsyr:mote:${u.id}`) ? t0['attack@trait_mul'] : 1), 1e-6, 'trait 65 %');
  h.runUntil(() => !u.skill.active, 40);
  h.run(0.3);
  approx(a.s.maxHp, a.base.maxHp, 1e-9, '鼓舞 gone');
  checkInvariants(h.b);
});

test('魔王 魔王残响: two of one player\'s 魔王 reduce 萨卡兹 damage once, the other keeps it when one falls (official: one DEFAULT override group)', () => {
  // docs/rules/sim.md 「다른 시즌 기물의 키트 스킬」: each copy's GlobalAuraAbility adds the same buff key, only the first of the
  // override group is enabled and the damage dispatch skips disabled buffs
  const t1 = D('chess_char_4_25_a').talents[1].bb;
  const sarkaz = withTags(dummy({ key: 'enemy_sarkaz' }), ['sarkaz']);
  const h = makeBattle({ defs: { enemies: { enemy_sarkaz: sarkaz } },
    units: [{ chessId: 'chess_char_4_25_a', row: 10, col: 3 }, { chessId: 'chess_char_5_09_a', row: 10, col: 7 }, { chessId: 'chess_char_1_02_a', row: 9, col: 5 }],
    timeLimit: 30, hooks: ['damaged'], captureNoisy: true });
  h.step();
  const [m1, m2] = h.b.allyUnits.filter((x) => x.def?.charId === 'char_4134_cetsyr');
  assert.ok(m1 && m2 && m1 !== m2, 'two 魔王 on the field');
  const a = h.unit('chess_char_1_02_a'), e = h.spawn('enemy_sarkaz', { pos: [12, 9] });
  const hit = () => { const n0 = noisy(h, 'damaged').length; h.b.dealDamage(e, a, { amount: 1000, type: 'true' }); a.hp = a.s.maxHp; return noisy(h, 'damaged')[n0].amount; };
  approx(hit(), 1000 * (1 - t1.damage_resistance), 1e-9, 'two copies: one reduction');
  h.b.dealDamage(null, m1, { amount: 1e9, type: 'true' });
  assert.ok(!m1.alive);
  approx(hit(), 1000 * (1 - t1.damage_resistance), 1e-9, 'the other copy keeps it');
  h.b.dealDamage(null, m2, { amount: 1e9, type: 'true' });
  assert.ok(!m2.alive);
  approx(hit(), 1000, 1e-9, 'none left: no reduction');
});

test('魔王 elite module: ATK +8 % with ≥ 2 other operators in her normal range', () => {
  const id = 'chess_char_4_25_b';
  const mb = D(id).talents.find((t) => !t.name && t.bb.atk).bb;
  const h = makeBattle({ units: [{ chessId: id, row: 10, col: 5 }, { chessId: 'chess_char_1_02_a', row: 10, col: 6 }, { chessId: 'chess_char_4_17_a', row: 9, col: 5 }], timeLimit: 10, hooks: [] });
  h.run(0.5);
  approx(h.unit(id).s.atk, h.unit(id).base.atk * (1 + mb.atk), 1e-9);
});

test('华法琳 S1: only fires on an ally below 50 %: +15 % of its max HP; 血液样本回收 +2 SP (self + random ally)', () => {
  const id = 'chess_char_4_26_a', bb = D(id).skill.bb, t0 = D(id).talents[0].bb;
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }, { chessId: 'chess_char_1_02_a', row: 10, col: 4 }], timeLimit: 60, hooks: ['heal', 'skillStart'], captureNoisy: true });
  h.step();
  const u = h.unit(id), ally = h.unit('chess_char_1_02_a');
  u.skill.gainSp(u.skill.spCost);
  assert.equal(u.skill.charges, 1);
  h.b.dealDamage(null, ally, { amount: ally.s.maxHp * 0.3, type: 'true' });
  h.runUntil(() => noisy(h, 'heal').some((c) => c.source === u), 5);
  assert.equal(noisy(h, 'skillStart').filter((c) => c.unit === u).length, 0, 'not cast above 50 %');
  assert.ok(h.runUntil(() => u.swing, 5));
  h.b.dealDamage(null, ally, { amount: ally.hp - ally.s.maxHp * 0.3, type: 'true' });
  assert.ok(h.runUntil(() => noisy(h, 'skillStart').some((c) => c.unit === u), 5));
  // cast by its trigger's search, during a normal heal: that one is not the skill's, her next attack is (ReplacementSkill)
  const heals = () => noisy(h, 'heal').filter((c) => c.source === u && c.target === ally);
  const n0 = heals().length;
  assert.ok(u.swing && u.skill.pending, 'cast in the middle of a normal heal');
  assert.ok(h.runUntil(() => heals().length > n0, 3));
  assert.equal(heals().length, n0 + 1, 'the heal under way adds nothing (ai.js waitingCast)');
  assert.ok(u.skill.pending && ally.hpRatio <= 0.5, 'the cast waits on');
  assert.ok(h.runUntil(() => !u.skill.pending, 5));
  assert.equal(heals().length, n0 + 3, 'the skill heals twice: her heal and the 15 %');
  const extra = heals().pop();
  approx(extra.amount, ally.s.maxHp * bb.hp_ratio * ally.s.healingTakenMul, 1e-6);
  // talent: an enemy dies in range (once her own cast is over: an unforced gift is dropped while a skill ability is cast)
  const e = h.spawn('enemy_dummy', { pos: [10, 5] });
  h.runUntil(() => !u.skill._spHeld() && !ally.skill._spHeld(), 3);
  u.skill.sp = ally.skill.sp = 0;   // (far from a full charge, which would take the gain)
  const s0 = u.skill.sp, a0 = ally.skill.sp;
  h.b.dealDamage(null, e, { amount: 1e9, type: 'true' });
  approx(u.skill.sp, Math.min(u.skill.spCost, s0 + t0['bldsk_t_1[self].sp']), 1e-9);
  approx(ally.skill.sp, Math.min(ally.skill.spCost, a0 + t0['bldsk_t_1[rand].sp']), 1e-9);
});

test('elite modules: 泥岩 −15 % from blocked enemies, 百炼嘉维尔 ×1.1 on blocked, 远牙 up to +15 % by distance, 缄默德克萨斯 lonely ATK +10 %', () => {
  // 泥岩
  {
    const id = 'chess_char_4_18_b', tb = D(id).traitBb;
    const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 5 }], timeLimit: 30, hooks: ['damaged'], captureNoisy: true });
    h.step();
    const u = h.unit(id);
    const e = h.spawn('enemy_dummy', { pos: [10, 5] });
    h.step(3);   // its next search for enemies to block (every 3 ticks)
    assert.equal(e.blockedBy, u);
    u.findBuff('mudrok:layers') && h.b.removeBuff(u, 'mudrok:layers');
    u.mem.layers = 0;
    const n0 = noisy(h, 'damaged').length;
    h.b.dealDamage(e, u, { amount: 1000, type: 'true' });
    approx(noisy(h, 'damaged')[n0].amount, 1000 * tb.damage_scale, 1e-9);
  }
  // 百炼嘉维尔
  {
    const id = 'chess_char_4_23_b', tb = D(id).traitBb;
    const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 5 }], enemies: [{ key: 'enemy_dummy', pos: [10, 5] }], timeLimit: 30, hooks: ['damaged'], captureNoisy: true });
    const u = h.unit(id);
    h.runUntil(() => dmgBy(h, u).length >= 1, 5);
    approx(dmgBy(h, u)[0].amount, u.s.atk * tb.atk_scale, 1e-6);
  }
  // 远牙
  {
    const id = 'chess_char_4_20_b', tb = D(id).traitBb;
    const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 2 }], enemies: [{ key: 'enemy_dummy', pos: [10, 6] }], timeLimit: 30, hooks: ['damaged'], captureNoisy: true });
    const u = h.unit(id);
    h.runUntil(() => dmgBy(h, u).length >= 1, 5);
    approx(dmgBy(h, u)[0].amount, u.s.atk * (1 + tb.damage_scale * Math.min(1, (4 - tb.min_dist) / (tb.max_dist - tb.min_dist))), 1e-6);
  }
  // 缄默德克萨斯
  {
    const id = 'chess_char_4_16_b', tb = D(id).traitBb, t0 = D(id).talents[0].bb;
    const h = makeBattle({ units: [{ chessId: id, row: 10, col: 5 }, { chessId: 'chess_char_1_02_a', row: 12, col: 8 }], timeLimit: 30, hooks: [] });
    h.run(0.3);
    const u = h.unit(id);
    approx(u.s.atk, u.base.atk * (1 + t0.atk + tb.atk), 1e-9, 'alone');
    const g = makeBattle({ units: [{ chessId: id, row: 10, col: 5 }, { chessId: 'chess_char_1_02_a', row: 10, col: 6 }], timeLimit: 30, hooks: [] });
    g.run(0.3);
    approx(g.unit(id).s.atk, g.unit(id).base.atk * (1 + t0.atk), 1e-9, 'neighbour');
  }
});

// --------------------------------------------------------------------------------------------------------------
// fidelity-verification regressions

test('缄默德克萨斯: a kill by the deploy burst itself (redeploy) spends the first kill with no recast or heal (texas2_recast_not_valid), no 剑术 buff', () => {
  const id = 'chess_char_4_16_a';
  const h = makeBattle({ defs: { enemies: { enemy_weak: dummy({ key: 'enemy_weak', hp: 50 }), enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 5 }],
    timeLimit: 60, hooks: ['heal', 'damaged'], captureNoisy: true });
  h.step();
  const u = h.unit(id);
  h.spawn('enemy_weak', { pos: [9, 5] });
  assert.ok(h.runUntil(() => u.mem.texasKilled, 10), 'first deployment: first kill');
  h.b.retreat(u);
  assert.equal(u.mem.texasKilled, false, 'per-deployment state reset when she leaves');
  h.spawn('enemy_weak', { pos: [9, 5] });
  h.spawn('enemy_dummy', { pos: [10, 6] });
  const heals0 = noisy(h, 'heal').filter((c) => c.source === u && c.target === u).length;
  const bursts0 = dmgBy(h, u, (c) => c.dmg?.tags?.includes('burst')).length;
  assert.ok(h.b.redeploy(u));
  h.runUntil(() => u.mem.texasKilled, 1); // S3's burst lands after its 0.6 s pre-delay
  assert.equal(u.mem.texasKilled, true, 'the deploy burst scored the kill');
  assert.equal(u.findBuff('texas2:swordplay'), null, '剑术 is not granted after the kill');
  const casts = u.skill.activations;
  // first burst hit (2 enemies, the weak one dies) + the second hit on the survivor; no recast burst
  h.run(1);
  assert.equal(dmgBy(h, u, (c) => c.dmg?.tags?.includes('burst')).length - bursts0, 3, 'the release goes on unchanged');
  assert.equal(u.skill.activations, casts, 'no recast');
  assert.equal(noisy(h, 'heal').filter((c) => c.source === u && c.target === u).length, heals0, 'no full heal');
  assert.ok(u.skill.active && u.mem.texasRelease, 'the sword rain of the same release');
  // a later kill is not a first kill any more
  const w = h.spawn('enemy_weak', { pos: [9, 4] });
  h.b.dealDamage(u, w, { amount: 1e6, type: 'true' });
  h.run(0.5);
  assert.equal(u.skill.activations, casts, 'once per deployment (texas2_recast_already)');
  checkInvariants(h.b);
});

// kroos2_s_2[warming] counts and kroos2_t_1[critical] stuns at the shooter's ON_CALCULATE_DAMAGE, which BattleFormula.CalculateDamage
// runs before anything of the target (its dodge cancels the damage later): a dodged shot counts and its 中的 still stuns
// (docs/rules/sim.md 「버프 끝 표시와 다음 버프 검사」 크루스 더 킨 글린트)
test('寒芒克洛丝: S2 counts a dodged shot towards the 40 hits, and its 中的 stuns as the damage is calculated', () => {
  const id = 'chess_char_4_06_a';
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 60, hooks: ['statusApplied', 'dodge', 'damaged'], seed: 3 });
  h.step();
  const u = h.unit(id);
  const e = h.spawn('enemy_dummy', { pos: [10, 5] });
  h.b.addBuff(e, { key: 'test:dodge', mods: { dodgePhys: 1 } });
  assert.ok(castNow(u.skill, 'test', { free: true }));
  h.run(6);
  const dodged = h.hooksOf('dodge').length;
  assert.ok(dodged >= 8, 'shots were fired and dodged');
  assert.equal(u.mem.kroosHits, dodged, 'every dodged shot counted (kroos2_s_2[warming] ON_CALCULATE_DAMAGE)');
  assert.ok(h.hooksOf('statusApplied').some((c) => c.status === 'stun' && c.target === e), 'a 中的 roll stuns though the shot is dodged');
  assert.equal(h.hooksOf('damaged').filter((c) => c.source === u && c.target === e && c.amount > 0).length, 0, 'no shot landed');
});

test('星熊 战术装甲: blocks about a quarter of every damage type (hsguma_e_002_t `_filterDamageType` false)', () => {
  const id = 'chess_char_4_17_a';
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 9, col: 5 }], timeLimit: 60, hooks: ['damaged'], captureNoisy: true, seed: 4 });
  h.step();
  const u = h.unit(id);
  const e = h.spawn('enemy_dummy', { pos: [12, 9] });
  const n0 = noisy(h, 'damaged').filter((c) => c.target === u).length;
  for (let i = 0; i < 80; i++) h.b.dealDamage(e, u, { amount: 1, type: 'true' });
  const trues = noisy(h, 'damaged').filter((c) => c.target === u).length - n0;
  assert.ok(trues < 75 && trues > 45, `true blocked ~25 %: ${trues}/80 landed`);
  for (let i = 0; i < 80; i++) h.b.dealDamage(e, u, { amount: 1, type: 'arts' });
  const arts = noisy(h, 'damaged').filter((c) => c.target === u).length - n0 - trues;
  assert.ok(arts < 75 && arts > 45, `arts blocked ~25 %: ${arts}/80 landed`);
});

test('华法琳 血液样本回收: the random SP gift skips allies whose timed skill is running', () => {
  const id = 'chess_char_4_26_a';
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }, { chessId: 'chess_char_1_02_a', row: 10, col: 4 }], timeLimit: 60, hooks: [] });
  h.step();
  const ally = h.unit('chess_char_1_02_a');
  assert.ok(castNow(ally.skill, 'test', { free: true }) && ally.skill.isTimed);
  const sp0 = ally.skill.sp;
  const e = h.spawn('enemy_dummy', { pos: [10, 5] });
  h.b.dealDamage(null, e, { amount: 1e9, type: 'true' });
  assert.equal(ally.skill.sp, sp0, 'no SP while its skill runs');
});

test('瑰盐 S2 only defers damage taken by operators (summons take it in full)', () => {
  const id = 'chess_char_4_08_a', bb = D(id).skill.bb;
  const h = makeBattle({ units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 60, hooks: ['damaged'], captureNoisy: true });
  h.step();
  const u = h.unit(id);
  const tok = h.b.spawnToken(u, 'test_token', 10, 4, { def: { name: 'tok', stats: { maxHp: 5000, atk: 0, def: 0, magicResistance: 0, blockCnt: 0, baseAttackTime: 1, attackSpeed: 100 }, rangeGrid: [[0, 0]], profession: 'TOKEN' } });
  assert.ok(tok && u.rangeKeys.includes(tok.tileR * COLS + tok.tileC));
  assert.ok(castNow(u.skill, 'test', { free: true }));
  const n0 = noisy(h, 'damaged').length;
  h.b.dealDamage(null, tok, { amount: 1000, type: 'true' });
  h.b.dealDamage(null, tok, { amount: 1000, type: 'phys' });
  assert.equal(noisy(h, 'damaged')[n0 + 1].amount, 1000, 'full damage on the summon');
  h.run(bb['attack@final_duration'] + 0.5);
  assert.equal(noisy(h, 'damaged').filter((c) => c.target === tok && c.dmg?.tags?.includes('hpLoss')).length, 0);
});

test('卡涅利安 S2: every enemy hit by the group attack is slowed', () => {
  const id = 'chess_char_4_24_a', bb = D(id).skill.bb;
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 5 }], timeLimit: 60, hooks: ['statusApplied'] });
  h.step();
  const u = h.unit(id);
  const a = h.spawn('enemy_dummy', { pos: [10, 6] }), b = h.spawn('enemy_dummy', { pos: [11, 6] });
  u.skill.gainSp(u.skill.spCost); // one charge (uncharged cast)
  assert.ok(h.runUntil(() => u.skill.active, 5));
  h.run(3);
  for (const e of [a, b]) assert.ok(h.hooksOf('statusApplied').some((c) => c.target === e && c.status === 'sluggish' && c.duration === bb['attack@sluggish']), `enemy ${e.id}`);
});

test('elite (精锐) kits read the Lv7 blackboard: skill magnitudes differ from Lv4 and match the data', () => {
  const mk = (id, extra = {}) => {
    const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 3 }], timeLimit: 120, hooks: ['damaged', 'statusApplied', 'heal'], captureNoisy: true, seed: 5, ...extra });
    h.step();
    return [h, h.unit(id), D(id).skill.bb];
  };
  // stat skills: activate and compare
  for (const [id, check] of [
    ['chess_char_4_01_b', (u, bb) => { approx(u.s.atk, u.base.atk * (1 + bb.atk)); approx(u.s.def, u.base.def * (1 + bb.def)); }],
    ['chess_char_4_02_b', (u, bb) => approx(u.s.atk, u.base.atk * (1 + bb.atk))],
    ['chess_char_4_04_b', (u, bb) => approx(u.s.atk, u.base.atk * (1 + bb.atk))],
    ['chess_char_4_06_b', (u, bb) => approx(u.s.interval, u.base.bat + bb.base_attack_time)],
    ['chess_char_4_09_b', (u, bb) => approx(u.s.interval, (u.base.bat + bb.base_attack_time) * 100 / u.s.aspd)],
    ['chess_char_4_11_b', (u, bb) => approx(u.s.maxHp, u.base.maxHp * (1 + bb.max_hp))],
    ['chess_char_4_15_b', (u, bb) => approx(u.s.atk, u.base.atk * (1 + bb.atk))],
    ['chess_char_4_21_b', (u, bb) => approx(u.s.interval, u.base.bat + bb.base_attack_time)],
    ['chess_char_4_22_b', (u, bb) => approx(u.s.atk, u.base.atk * (1 + D('chess_char_4_22_b').talents[0].bb.atk + bb.atk))],
    ['chess_char_4_23_b', (u, bb) => approx(u.s.aspd, u.base.aspd + bb.attack_speed)],
  ]) {
    const [h, u, bb] = mk(id);
    assert.notDeepEqual(bb, D(id.replace(/_b$/, '_a')).skill.bb, `${id}: Lv7 blackboard differs`);
    assert.ok(castNow(u.skill, 'test', { free: true }), id);
    h.runUntil(() => !u.skill._begin && !u.skill._spell, 2);   // (after its begin clip: skills.js _beginCast)
    h.strike(u);
    check(u, bb);
    checkInvariants(h.b);
  }
  // charges: 风笛 ×2 at 160 %, 华法琳 ×3
  { const [, u, bb] = mk('chess_char_4_07_b'); assert.equal(u.skill.maxCharges, 2); assert.equal(bb.atk_scale, 1.6); }
  { const [, u, bb] = mk('chess_char_4_26_b'); assert.equal(u.skill.maxCharges, bb.ct); }
  // 灵知: 160 % and 3 s cold
  {
    const [h, u, bb] = mk('chess_char_4_13_b');
    const e = h.spawn('enemy_dummy', { pos: [10, 4] });
    assert.ok(h.runUntil(() => u.skill.activations >= 1 && !u.skill._spell, 20));
    h.strike(u);
    // (cast as a swing starts — her earlier strike may have chilled the enemy: 坚冰 ×damage_scale_cold on a cold one)
    const t0b = D('chess_char_4_13_b').talents[0].bb;
    const k = dmgBy(h, u, (c) => c.dmg?.tags?.includes('burst'))[0].amount / (u.s.atk * bb.atk_scale);
    assert.ok([1, t0b.damage_scale_cold, t0b.damage_scale_freeze].some((m) => Math.abs(k - m) < 1e-6), `burst ×${k}`);
    assert.ok(noisy(h, 'statusApplied').some((c) => c.target === e && (c.status === 'freeze' || (c.status === 'cold' && c.duration === bb.cold))));
  }
  // 莱恩哈特: 200 % and RES −12 %
  {
    const [h, u, bb] = mk('chess_char_4_14_b', { defs: { enemies: { enemy_dummy: dummy({ res: 50 }) } } });
    const e = h.spawn('enemy_dummy', { pos: [10, 5] });
    assert.ok(h.runUntil(() => u.skill.activations >= 1 && !u.skill._spell, 30));
    h.strike(u);
    approx(e.s.res, 50 * (1 + bb.magic_resistance));
  }
  // 录武官: 120 HP per hit taken
  {
    const [h, u, bb] = mk('chess_char_4_15_b', { units: [{ chessId: 'chess_char_4_15_b', row: 10, col: 3 }, { chessId: 'chess_char_1_02_a', row: 10, col: 4 }] });
    const ally = h.unit('chess_char_1_02_a');
    castNow(u.skill, 'test', { free: true });
    h.b.dealDamage(null, ally, { amount: ally.s.maxHp * 0.4, type: 'true' });
    assert.ok(h.runUntil(() => ally.findBuff('reckpr:guard')?.data.src === u, 5));
    const n0 = noisy(h, 'heal').length;
    h.b.dealDamage(null, ally, { amount: 10, type: 'true' });
    const hl = noisy(h, 'heal').slice(n0).find((c) => c.source === u && c.target === ally);
    assert.equal(bb['attack@fixed_heal_value'], 120);
    approx(hl.amount, bb['attack@fixed_heal_value'] * ally.s.healingTakenMul * (ally.hpRatio < D('chess_char_4_15_b').traitBb.hp_ratio ? D('chess_char_4_15_b').traitBb.heal_scale : 1), 1e-6);
  }
  // 缄默德克萨斯: 3 rain targets for 7 s
  {
    const [h, u, bb] = mk('chess_char_4_16_b', { units: [{ chessId: 'chess_char_4_16_b', row: 10, col: 5 }] });
    for (const p of [[9, 4], [11, 6], [10, 4], [9, 6]]) h.spawn('enemy_dummy', { pos: p });
    h.b.retreat(u); h.b.redeploy(u);
    const t0 = h.b.time;
    h.run(D('chess_char_4_16_b').skill.duration + 1.6);
    // waves: 1.5 s after the deployment (0.4 s after the rain buff), then every second; each sword hits 0.1–0.4 s after its wave (client skchr_texas2_3)
    const waves = new Map();
    for (const c of dmgBy(h, u, (c) => c.dmg?.tags?.includes('swordRain'))) { const k = Math.floor(c.t - t0 - 1.6 + 1e-6); waves.set(k, (waves.get(k) ?? 0) + 1); }
    assert.equal(waves.size, D('chess_char_4_16_b').skill.duration);
    assert.ok([...waves.values()].every((n) => n === bb.max_target));
  }
  // 歌蕾蒂娅 S3 tornado pulse on a weight-1 enemy √2 from the marked point (PRTS 推与拉): elite 中力 (1) = 受力等级 0 ⇒ all the
  // way to the point (its 0.05 急停); normal 小力 (0) = −1 ⇒ 35 % of the starting distance
  {
    const pulled = (id) => {
      const [h, u] = mk(id);
      h.spawn('enemy_dummy', { pos: [10, 6] });
      const side = h.spawn('enemy_dummy', { pos: [11, 7] });
      h.step();
      const x0 = side.x, y0 = side.y;
      castNow(u.skill, 'test', { free: true });
      h.run(0.8);   // the first pulse only: as the tornado forms, 3 frames after the cast; its pull lasts 0.5 s
      return Math.hypot(side.x - x0, side.y - y0);
    };
    approx(pulled('chess_char_4_12_b'), Math.SQRT2 - 0.05, 0.12);
    approx(pulled('chess_char_4_12_a'), 0.35 * Math.SQRT2, 0.06);
  }
});

test('焰尾 S3 dodge stacks independently with the 卡西米尔 aura (elite 80 % + 22 % ≈ 84 %, never 100 %)', () => {
  for (const id of ['chess_char_4_19_a', 'chess_char_4_19_b']) {
    const bb = D(id).skill.bb, q = D(id).talents[1].bb.prob;
    const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy() } }, units: [{ chessId: id, row: 10, col: 5 }], timeLimit: 200, hooks: ['dodge', 'damaged'], seed: 21 });
    h.run(0.3);
    const u = h.unit(id);
    const e = h.spawn('enemy_dummy', { pos: [12, 9] });
    assert.ok(castNow(u.skill, 'test', { free: true }));
    h.runUntil(() => u.skill.active, 2);   // (after its begin clip: skills.js _beginCast)
    let landed = 0;
    const N = 3000;
    for (let i = 0; i < N; i++) if (h.b.dealDamage(e, u, { amount: 1, type: i % 2 ? 'phys' : 'arts', isAttack: true }) > 0 || u.hp < u.s.maxHp) { landed++; u.hp = u.s.maxHp; }
    const physRate = 1 - (1 - bb.prob) * (1 - q), artsRate = bb.prob;
    const expected = N * (1 - (physRate + artsRate) / 2);
    assert.ok(Math.abs(landed - expected) < 0.06 * N, `${id}: ${landed} landed, ~${Math.round(expected)} expected`);
    assert.ok(landed > 0, 'never fully immune');
  }
});

test('凯瑟琳: a placed device serves the operator it faces and re-shields it after it redeploys on that tile', () => {
  const id = 'chess_char_4_11_a';
  const h = makeBattle({
    units: [
      { chessId: id, row: 10, col: 5, uid: 1 }, { chessId: 'chess_char_1_02_a', row: 9, col: 7, uid: 2 },
      { kind: 'token', tokenId: 'token_10041_cathy_catsld', ownerUid: 1, row: 9, col: 6, uid: 3, dir: 'RIGHT' },
    ],
    timeLimit: 200, hooks: [],
  });
  h.run(0.2);
  const u = h.unit(id), ally = h.unit('chess_char_1_02_a');
  const tb = h.b.data.getToken('token_10041_cathy_catsld', u.defId).talents[0].bb;
  const dev = h.b.allyUnits.find((x) => x.defId === 'token_10041_cathy_catsld' && x.alive);
  assert.ok(dev && dev.tileR === 9 && dev.tileC === 6, 'on its placed tile');
  assert.ok(ally.findBuff('cathy:shield').source === dev, 'serves the operator in front of it');
  h.b.dealDamage(null, ally, { amount: 1e9, type: 'true' });
  assert.equal(ally.alive, false);
  assert.ok(h.runUntil(() => ally.alive, 150), 'redeployed');
  h.run(1.1);
  approx(ally.findBuff('cathy:shield')?.shield ?? 0, u.s.maxHp * tb.max_shield_ratio, 1e-6, 'full talent shield again');
});
