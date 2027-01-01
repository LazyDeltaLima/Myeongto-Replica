// test/match/custom-battle.test.js — the custom 규칙 모드's battle settings (shared/ruleset.js simRuleFlags,
// server/match/gamedata.js enemyScale / leaderScale / bossHpMul / layerCap; maintainer decisions 2026-10-18, 2026-12-04):
// the enemies' round effects (the base order, the rounds set by hand) and the leader percents on them, the 限伤 value and its 不限制 mode,
// and the lifted 999-layer cap — on the real match path (harness → buildBattleSpec → createBattleFromSpec). Every
// official value leaves the multipliers and the battle specs as a classic match has them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHASE, GEO, BOND_LAYER_CAP, layerGainRoom, layerCapOf, bossHitLimitOf } from '../../shared/constants.js';
import { sanitizeCustom, simRuleFlags, ENEMY_FOLD_START } from '../../shared/ruleset.js';
import { GameData } from '../../server/match/gamedata.js';
import { bossPoolHp, SharedBossPool } from '../../server/match/finalAssault.js';
import { buildBossWave, setupMatchWaves } from '../../server/match/waves.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';
import { createRng } from '../../server/sim/rng.js';
import { FakeBattle } from './fakeBattle.js';
import { DATA, makeMatch, checkInvariants } from './harness.js';

const custom = (c) => ({ preset: 'custom', custom: c });
const MODES = Object.keys(DATA.config.modes).filter((id) => id !== 'mode_training_1');
const close = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${msg}: ${a} ≠ ${b}`);

test('every official value: the enemy and leader multipliers, the leader pools and the layer cap of a classic match', () => {
  for (const modeId of MODES) {
    const a = new GameData(DATA, modeId);
    const b = new GameData(DATA, modeId, sanitizeCustom({}));
    for (let r = 1; r <= 16; r++) {
      assert.deepEqual(b.enemyScale(r), a.enemyScale(r), `${modeId} R${r}`);
      assert.deepEqual(b.leaderScale(r), a.leaderScale(r), `${modeId} R${r} leaders`);
      assert.deepEqual(a.leaderScale(r), a.enemyScale(r), `${modeId} R${r}: officially the leaders take the round's`);
    }
    for (const id of Object.keys(DATA.bosses)) {
      assert.equal(bossPoolHp(b, id, 2), bossPoolHp(a, id, 2), `${modeId} ${id}`);
    }
    assert.equal(b.layerCap, BOND_LAYER_CAP);
    assert.equal(b.bossHpMul('boss_1'), 1);
  }
  assert.deepEqual(simRuleFlags(custom({})), {});
});

test('round effects and leader percents: a round set by hand adds its effect from there on, the leaders take the 敌方领袖 percents on the round\'s', () => {
  // 盟约 co-op 险境 (enemyEffects 3 3 - 3 - - - - 3 3 3 - 3 3 -): 攻坚装备 (ATK ×1.1, HP ×1.2) in round 5 where none was,
  // none in round 8 where none was — every round from 5 on stands one 攻坚装备 above the official one
  const c = sanitizeCustom({
    enemies: { rounds: { 5: { fx: 'aceffect_enemy_3' }, 8: { fx: '' } } },
    leaders: { hp: 300, atk: 150, def: 50, res: 200 },
  });
  const off = new GameData(DATA, 'mode_multi_hard');
  const gd = new GameData(DATA, 'mode_multi_hard', c);
  assert.equal(DATA.config.modes.mode_multi_hard.enemyEffects[5], null, 'round 5 adds no effect officially');
  for (let r = 1; r <= 15; r++) {
    const base = off.baseEnemyScale(r);
    const e = gd.enemyScale(r);
    if (r < 5) assert.deepEqual(e, base, `R${r}: the official multipliers to the last digit before the first round set`);
    // folded from round 4 on: the table's 6-digit rounding apart (config enemyScale is cleanNum'd)
    const near = (x, y, msg) => assert.ok(Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(y)), `${msg}: ${x} ≠ ${y}`);
    near(e.hpMul, base.hpMul * (r < 5 ? 1 : 1.2), `R${r} hp`);
    near(e.atkMul, base.atkMul * (r < 5 ? 1 : 1.1), `R${r} atk`);
    close(e.speedMul, base.speedMul, `R${r} speed`);
    assert.ok(!('defMul' in e) && !('resMul' in e), 'no DEF / RES for the normal enemies');
    const l = gd.leaderScale(r);
    close(l.hpMul, e.hpMul * 3, `R${r} leader summons' hp`);
    close(l.atkMul, e.atkMul * 1.5, `R${r} leader atk`);
    assert.equal(l.speedMul, e.speedMul, 'the leaders keep the round speed');
    assert.equal(l.defMul, 0.5);
    assert.equal(l.resMul, 2);
  }
  // the shared pool: × the leader HP percent (both pool sizes)
  for (const id of ['boss_1', 'boss_8']) {
    assert.equal(bossPoolHp(gd, id, 4), Math.round(bossPoolHp(off, id, 4) * 3));
  }
  // the base order: another difficulty's official rows as they are, none at all, an effect the season lacks ignored
  const abyss = new GameData(DATA, 'mode_multi_abyss');
  const asAbyss = new GameData(DATA, 'mode_multi_hard', sanitizeCustom({ enemies: { base: 'ABYSS' } }));
  const none = new GameData(DATA, 'mode_multi_hard', sanitizeCustom({ enemies: { base: 'none' } }));
  const junk = new GameData(DATA, 'mode_multi_hard', sanitizeCustom({ enemies: { rounds: { 5: { fx: 'aceffect_enemy_99' }, 6: { sp: 'shop' } } } }));
  for (let r = 1; r <= 15; r++) {
    assert.deepEqual(asAbyss.enemyScale(r), abyss.enemyScale(r), `R${r}: 终极's rows`);
    assert.deepEqual(none.enemyScale(r), { hpMul: 1, atkMul: 1, speedMul: 1 }, `R${r}: no effects`);
    assert.deepEqual(junk.enemyScale(r), off.enemyScale(r), `R${r}: an unknown effect and a 机变 setting change no multiplier`);
  }
});

// the official global buff `enemy_move_speed_mul` is a MOVE_SPEED MULTIPLIER with `disableOverride`: the increases add up
// (docs/rules/sim.md 「이동 속도의 칸」)
test('move speed effects on top of each other add up (急行军 twice: 1 + 0.15 + 0.15, not 1.15²), the 临界 fold\'s too, and a field spawns its enemies so', () => {
  const MARCH = 'aceffect_enemy_1';
  const up = DATA.effects[MARCH].buffs.find((b) => b.bbStr?.key === 'enemy_move_speed_mul')?.bb.move_speed;
  assert.ok(up > 0, '急行军 raises the move speed');
  const enemies = { base: 'none', rounds: { 1: { fx: MARCH }, 2: { fx: MARCH } } };
  const gd = new GameData(DATA, 'mode_multi_hard', sanitizeCustom({ enemies }));
  close(gd.enemyScale(1).speedMul, 1 + up, 'one');
  close(gd.enemyScale(2).speedMul, 1 + 2 * up, 'two');
  close(gd.leaderScale(2).speedMul, 1 + 2 * up, 'two, the leaders');
  close(gd._withAscension(gd.baseEnemyScale(1), { ...ENEMY_FOLD_START, speed: 1.3 }).speedMul, 1.3 + up, 'a 临界 fold with a move speed effect');

  const h = makeMatch({ mode: 'solo', difficulty: 'HARD', seed: 5, ruleset: custom({ enemies }) }).start();
  h.toPrep(2);
  const spec = buildBattleSpec({ battleId: 'cb.speed', ...h.m._normalOpts(h.ps('p_0')) });
  const b = createBattleFromSpec(spec, undefined, { recordEvents: false, quiet: true });
  for (let i = 0; i < 30 * 40 && b.enemies.length < 3; i++) b.step();
  assert.ok(b.enemies.length > 0, 'enemies spawned');
  for (const e of b.enemies) close(e.base.moveRate, 1 + 2 * up, `${e.defId} move rate`);
  h.m.dispose();
});

test('the boss wave: the leader spawns with the 敌方领袖 multipliers, its parts and escorts with the round\'s', () => {
  const c = sanitizeCustom({ enemies: { base: 'none' }, leaders: { atk: 50, res: 150 } });
  const gd = new GameData(DATA, 'mode_multi_hard', c);
  const setup = setupMatchWaves(gd, createRng(3));
  for (const [bossId, round] of [['boss_1', 14], ['boss_8', 15]]) {
    const wave = buildBossWave(gd, createRng(1), setup.factions, round, { bossId, solo: false });
    const leaders = wave.spawns.filter((s) => s.tag === 'boss');
    const others = wave.spawns.filter((s) => s.tag !== 'boss');
    assert.ok(leaders.length && others.length, `${bossId}: a leader and other enemies`);
    for (const s of leaders) {
      close(s.mods.atkMul, 0.5, `${bossId} leader atk`);
      assert.equal(s.mods.resMul, 1.5);
      assert.ok(!('hpMul' in s.mods) && !('defMul' in s.mods), 'no HP multiplier (the pool), no DEF at 100 %');
    }
    for (const s of others) {
      close(s.mods.atkMul ?? 1, 1, `${bossId} ${s.enemyKey} atk`);
      assert.ok(!('resMul' in s.mods) && !('defMul' in s.mods));
    }
  }
});

test('real match path: a normal field spawns its enemies with the custom round effects; a classic one as before', () => {
  const run = (ruleset) => {
    const h = makeMatch({ mode: 'solo', difficulty: 'HARD', seed: 5, ruleset }).start();
    h.toPrep(2);
    const spec = buildBattleSpec({ battleId: 'cb.normal', ...h.m._normalOpts(h.ps('p_0')) });
    const b = createBattleFromSpec(spec, undefined, { recordEvents: false, quiet: true });
    for (let i = 0; i < 30 * 40 && b.enemies.length < 3; i++) b.step();
    const seen = new Map();
    for (const e of b.units.filter((u) => u.side === 'enemy')) if (!seen.has(e.defId)) seen.set(e.defId, { base: { ...e.base } });
    const sc = h.m.gd.enemyScale(2);
    h.m.dispose();
    return { spec, seen, sc };
  };
  const off = run(undefined);
  const cus = run(custom({ enemies: { base: 'none' } }));
  assert.ok(off.seen.size > 0, 'enemies spawned');
  assert.ok(off.sc.hpMul !== 1 || off.sc.atkMul !== 1, 'the official round 2 has a multiplier to take away');
  assert.deepEqual(cus.sc, { hpMul: 1, atkMul: 1, speedMul: 1 });
  assert.deepEqual(off.spec.flags.noLayerCap, undefined);
  let compared = 0;
  for (const [key, o] of off.seen) {
    const x = cus.seen.get(key);
    if (!x) continue;
    compared++;
    assert.ok(Math.abs(x.base.maxHp - o.base.maxHp / off.sc.hpMul) <= 1, `${key} hp`);
    assert.ok(Math.abs(x.base.atk - o.base.atk / off.sc.atkMul) <= 1, `${key} atk`);
    close(x.base.def, o.base.def, `${key} def`);
  }
  assert.ok(compared > 0, 'the same enemies on both fields');
});

test('限伤 value and 不限制 on a real boss field; 按上限计算 lands at the custom value', () => {
  const gd = new GameData(DATA, 'mode_multi_hard');
  const setup = setupMatchWaves(gd, createRng(3));
  const players = [
    { playerId: 'p_0', seat: 0, side: 'L', colOffset: 0, units: [], bonds: {}, playerEffects: [] },
    { playerId: 'p_1', seat: 1, side: 'R', colOffset: 8, units: [], bonds: {}, playerEffects: [] },
  ];
  const field = (bosses) => {
    const pool = new SharedBossPool(1e8);
    const wave = buildBossWave(gd, createRng(1), setup.factions, 14, { bossId: 'boss_1', solo: false });
    const spec = buildBattleSpec({
      battleId: 'cb.boss', fieldId: 'b1', kind: 'boss', seed: 5, modeId: 'mode_multi_hard', round: 14, stageId: 'act2autochess_m01',
      rect: { ...GEO.BOSS_RECT }, timeLimit: null, players, spawns: wave.spawns, routes: wave.routes,
      flags: { layerGainsEnabled: false, ...gd.dp, ...simRuleFlags(custom({ bosses })) },
      enemyOverrides: wave.overrides, waveId: wave.templateId, bossId: 'boss_1', boss: { poolHp: pool.maxHp, poolMax: pool.maxHp },
    });
    const b = createBattleFromSpec(spec, undefined, { sharedBoss: pool, recordEvents: true, quiet: true });
    for (let i = 0; i < 30 * 120 && !b.enemies.some((e) => e.alive && e.isBoss); i++) b.step();
    const L = b.enemies.find((e) => e.alive && e.isBoss);
    assert.ok(L, 'the leader spawned');
    const hit = (n) => { const before = pool.hp; b.dealDamage(null, L, { amount: n, type: 'true', ignoreSleep: true }); return before - pool.hp; };
    return { spec, hit };
  };
  const v = field({ hitLimit: 500000 });
  assert.equal(v.spec.flags.bossHitLimit, 500000);
  assert.equal(v.hit(400000), 400000, 'over the official 300000, under the custom value: lands');
  assert.equal(v.hit(500000), 0, 'at the custom value: cancelled');
  const none = field({ hitMode: 'none' });
  assert.equal(none.spec.flags.bossHitLimit, 0);
  assert.equal(none.hit(5e6), 5e6, '不限制: any hit lands');
  const cl = field({ hitMode: 'clamp', hitLimit: 1000000 });
  assert.equal(cl.hit(2e6), 1e6, '按上限计算 at the custom value');
  assert.equal(cl.hit(999999), 999999);
  const off = field({});
  assert.equal(off.spec.flags.bossHitLimit, undefined);
  assert.equal(off.hit(300000), 0, 'the official limit');
  assert.equal(bossHitLimitOf({ bossHitLimit: -1 }), 300000, 'a malformed value is the official one');
  assert.equal(bossHitLimitOf({ bossHitLimit: 0 }), Infinity);
});

test('lifted layer cap: prep-side gains, the settlement and the battle\'s live copy go past 999; every battle spec carries it', () => {
  assert.equal(layerCapOf({ noLayerCap: true }), Infinity);
  assert.equal(layerCapOf({}), 999);
  assert.equal(layerGainRoom(995, 20, Infinity), 20);
  assert.equal(layerGainRoom(995, 20), 4);
  FakeBattle.reset();
  const h = makeMatch({
    mode: 'coop', humans: 2, seed: 82, fake: true, ruleset: custom({ bonds: { noLayerCap: true }, flow: { rounds: 6 } }),
    script: (b) => (b.round === 1 ? { layerGains: { p_0: { yanShip: 50 }, p_1: { yanShip: 50 } } } : {}),
  }).start();
  const m = h.m;
  h.toPrep(1);
  const [a, b] = [h.ps('p_0'), h.ps('p_1')];
  a.layers.yanShip = 980;
  h.drive(() => m.phase === PHASE.SETTLE);
  assert.equal(a.layers.yanShip, 1030, '980 + 50: no cap');
  assert.equal(b.layers.yanShip, 50);
  checkInvariants(m);
  assert.equal(a.addLayers('yanShip', 2000, { reason: 'test' }), 2000, 'prep-side: no cap');
  assert.equal(a.layers.yanShip, 3030);
  checkInvariants(m);
  // the battles of the match: normal, 联防, boss — each spec carries the flag (the browsers clamp as the server)
  h.runToEnd();
  const kinds = new Set();
  for (const fb of FakeBattle.instances) {
    assert.equal(fb.opts.flags.noLayerCap, true, `${fb.kind} R${fb.round}`);
    kinds.add(fb.kind);
  }
  assert.ok(kinds.has('normal') && kinds.has('boss'), [...kinds].join());
  FakeBattle.reset();
});

test('the battle\'s live copy: Battle.addLayers past 999 under the flag, 999 without', () => {
  const live = (flags) => {
    const spec = buildBattleSpec({
      battleId: 'cb.layers', kind: 'normal', seed: 1, modeId: 'mode_single_hard', round: 1, stageId: 'act2autochess_m01', rect: { ...GEO.NORMAL_RECT },
      timeLimit: 60, players: [{ playerId: 'P', seat: 0, side: 'L', colOffset: 0, units: [], bonds: { yanShip: { count: 3, active: true, tier: 1, layers: 990 } }, playerEffects: [] }],
      spawns: [], routes: [], flags: { layerGainsEnabled: true, ...flags },
    });
    const b = createBattleFromSpec(spec, undefined, { recordEvents: false, quiet: true });
    b.step();
    return [b.addLayers('P', 'yanShip', 20, 'garrison'), b.getPlayer('P').bonds.yanShip.layers];
  };
  assert.deepEqual(live({}), [9, 999]);
  assert.deepEqual(live(simRuleFlags(custom({ bonds: { noLayerCap: true } }))), [20, 1010]);
});
