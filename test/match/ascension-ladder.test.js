// test/match/ascension-ladder.test.js — the 临界 ladder (feat, maintainer decisions 2026-12-18 / 2026-12-21;
// shared/ruleset.js ASCENSION_LADDER / ascensionRules / ascensionScales, server/match/gamedata.js ascensionScales,
// tools/build-data.mjs ascensionConfig; docs/rules/sim.md 「임계 사다리」): the steps' rules, the 规程 effect records the
// data carries, the multipliers every enemy and the leaders take, the leader pools — and the real match path
// (harness → buildBattleSpec → createBattleFromSpec, buildBossWave). A match of any other preset is untouched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MAX_ASCENSION } from '../../shared/constants.js';
import { ASCENSION_LADDER, ASCENSION_EFFECT_IDS, ASCENSION_EFFECT_SEASON, ascensionRules } from '../../shared/ruleset.js';
import { seasonDataDir } from '../../shared/seasons.js';
import { GameData } from '../../server/match/gamedata.js';
import { bossPoolHp } from '../../server/match/finalAssault.js';
import { buildBossWave, setupMatchWaves } from '../../server/match/waves.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';
import { createRng } from '../../server/sim/rng.js';
import { DATA, makeMatch } from './harness.js';

const close = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${msg}: ${a} ≠ ${b}`);
const SOLO = 'mode_single_abyss', COOP = 'mode_multi_abyss';

test('the ladder: ten steps, the rules of steps 1..n, 攻坚装备XLVII a second time from A9', () => {
  assert.equal(ASCENSION_LADDER.length, MAX_ASCENSION);
  for (const solo of [true, false]) for (const none of [0, MAX_ASCENSION + 1, '3']) assert.equal(ascensionRules(none, solo), null);
  assert.deepEqual(ascensionRules(1, true), { effects: [{ id: 'aceffect_enemy_19', leaders: false }], aspdAdd: 0, leaderHp: { solo: 1, coop: 1 } });
  assert.deepEqual(ascensionRules(4, true).effects.map((e) => e.id), ['aceffect_enemy_19', 'aceffect_enemy_26']);
  assert.deepEqual(ascensionRules(4, true).leaderHp, { solo: 1.2, coop: 1.4 });
  assert.equal(ascensionRules(4, true).aspdAdd, 0);
  assert.equal(ascensionRules(5, true).aspdAdd, 10);
  // co-op: A1 strengthens no enemy, at any step (maintainer decision 2026-12-30); every other rule is the solo ladder's
  assert.deepEqual(ascensionRules(1, false), { effects: [], aspdAdd: 0, leaderHp: { solo: 1, coop: 1 } });
  for (let step = 1; step <= MAX_ASCENSION; step++) {
    const solo = ascensionRules(step, true);
    assert.deepEqual(ascensionRules(step, false), { ...solo, effects: solo.effects.filter((e) => e.id !== 'aceffect_enemy_19') }, `A${step} in co-op`);
  }
  const a9 = ascensionRules(9, true);
  assert.deepEqual(a9.effects, [{ id: 'aceffect_enemy_19', leaders: false }, { id: 'aceffect_enemy_26', leaders: true }, { id: 'aceffect_enemy_15', leaders: true }, { id: 'aceffect_enemy_26', leaders: true }]);
  assert.deepEqual(a9.leaderHp, { solo: 1.4, coop: 1.8 });
  assert.deepEqual(ascensionRules(10, true).leaderHp, { solo: 1.5, coop: 2.0 });
  const hp = [2, 4, 6, 8, 10].map((s) => ascensionRules(s, false).leaderHp);
  assert.deepEqual(hp.map((h) => h.solo), [1.1, 1.2, 1.3, 1.4, 1.5]);
  assert.deepEqual(hp.map((h) => h.coop), [1.2, 1.4, 1.6, 1.8, 2.0]);
});

test('the data carries the ladder\'s effects with the buffs 规程\'s effects.json has (tools/build-data.mjs ascensionConfig)', () => {
  const asc = DATA.config.ascension;
  assert.ok(asc && asc.effects, 'data/config.json ascension: rebuild with node tools/build-data.mjs --offline');
  assert.equal(asc.season, ASCENSION_EFFECT_SEASON);
  const own = JSON.parse(fs.readFileSync(new URL(`../../data/${seasonDataDir(ASCENSION_EFFECT_SEASON)}/effects.json`, import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(asc.effects), [...ASCENSION_EFFECT_IDS]);
  for (const id of ASCENSION_EFFECT_IDS) {
    assert.deepEqual(asc.effects[id], { effectId: id, effectType: 'ENEMY', buffs: own[id].buffs }, `${id}: the 规程 record's buffs as they are`);
  }
  // 盟约 has none of them: the ids would otherwise mean this season's own numbers
  for (const id of ASCENSION_EFFECT_IDS) assert.ok(!Object.hasOwn(DATA.effects, id), `${id} is not a 盟约 effect`);
});

test('no step: every multiplier and pool as an official match has them', () => {
  for (const modeId of [SOLO, COOP]) {
    const a = new GameData(DATA, modeId), b = new GameData(DATA, modeId, null, { ascension: null });
    assert.equal(b.ascensionScales(), null);
    for (let r = 1; r <= 15; r++) {
      assert.deepEqual(b.enemyScale(r), a.enemyScale(r));
      assert.deepEqual(b.leaderScale(r), a.leaderScale(r));
      assert.deepEqual(a.enemyScale(r), a.baseEnemyScale(r));
    }
    assert.equal(bossPoolHp(b, 'boss_1', 2), bossPoolHp(a, 'boss_1', 2));
  }
});

test('every step: the enemies take the step\'s effects and attack speed on the round\'s, the leaders all but A1\'s, which co-op plays without, the pool the step\'s HP', () => {
  const off = { [SOLO]: new GameData(DATA, SOLO), [COOP]: new GameData(DATA, COOP) };
  for (const modeId of [SOLO, COOP]) for (let step = 1; step <= MAX_ASCENSION; step++) {
    const rules = ascensionRules(step, modeId === SOLO);
    const times = (id) => rules.effects.filter((e) => e.id === id).length;
    const has = (id) => times(id) > 0;
    // the expected folds from the effects' numbers (攻坚装备XL ATK ×1.1 / HP ×1.08, XLVII ATK ×1.05 each time, XXXV HP ×1.04 + 5)
    assert.equal(has('aceffect_enemy_19'), modeId === SOLO);
    const atk = (has('aceffect_enemy_19') ? 1.1 : 1) * 1.05 ** (step >= 9 ? 2 : step >= 3 ? 1 : 0);
    assert.equal(times('aceffect_enemy_26'), step >= 9 ? 2 : step >= 3 ? 1 : 0);
    const hp = (has('aceffect_enemy_19') ? 1.08 : 1) * (has('aceffect_enemy_15') ? 1.04 : 1);
    const aspd = rules.aspdAdd + (has('aceffect_enemy_15') ? 5 : 0);
    {
      const gd = new GameData(DATA, modeId, null, { ascension: step });
      for (let r = 1; r <= 15; r++) {
        const o = off[modeId].enemyScale(r), e = gd.enemyScale(r), l = gd.leaderScale(r);
        const at = `A${step} ${modeId} R${r}`;
        close(e.atkMul, o.atkMul * atk, `${at} atk`);
        close(e.hpMul, o.hpMul * hp, `${at} hp`);
        close(e.speedMul, o.speedMul, `${at} speed`);
        // the HP share the 器物 hit-count keys leave out (archetypes.js times): every HP buff of these effects lists them
        close(e.supplyHpMul ?? 1, (o.supplyHpMul ?? 1) * hp, `${at} 补给线 share`);
        close(e.aspdAdd ?? 0, (o.aspdAdd ?? 0) + aspd, `${at} attack speed`);
        // the leaders: not 攻坚装备XL (A1), everything else
        close(l.atkMul, o.atkMul * atk / (has('aceffect_enemy_19') ? 1.1 : 1), `${at} leader atk`);
        close(l.hpMul, o.hpMul * hp / (has('aceffect_enemy_19') ? 1.08 : 1), `${at} leader summons' hp`);
        close(l.aspdAdd ?? 0, (o.aspdAdd ?? 0) + aspd, `${at} leader attack speed`);
      }
      const mul = modeId === SOLO ? rules.leaderHp.solo : rules.leaderHp.coop;
      close(gd.bossHpMul('boss_1'), mul, `A${step} ${modeId} leader HP`);
      for (const alive of [1, 2, 4]) {
        assert.equal(bossPoolHp(gd, 'boss_1', alive), Math.max(1, Math.round(bossPoolHp(off[modeId], 'boss_1', alive) / off[modeId].bossHpMul('boss_1') * mul)));
      }
    }
  }
});

test('data without the ladder\'s effects stops a 临界 match (no silent official numbers)', () => {
  const data = { ...DATA, config: { ...DATA.config, ascension: { effects: {} } } };
  const gd = new GameData(data, SOLO, null, { ascension: 3 });
  assert.throws(() => gd.enemyScale(1), /ascension\.effects has no ENEMY effect aceffect_enemy_19/);
});

for (const solo of [true, false]) test(`the boss wave of A3, ${solo ? 'solo: the leader without 攻坚装备XL, its escorts with it' : 'co-op: neither has it'}`, () => {
  const mode = solo ? SOLO : COOP, off = new GameData(DATA, mode), gd = new GameData(DATA, mode, null, { ascension: 3 }), [atk, hp] = solo ? [1.1, 1.08] : [1, 1];
  const setup = setupMatchWaves(gd, createRng(3));
  for (const [bossId, round] of [['boss_1', 14], ['boss_8', 15]]) {
    const a = buildBossWave(off, createRng(1), setup.factions, round, { bossId, solo });
    const b = buildBossWave(gd, createRng(1), setup.factions, round, { bossId, solo });
    assert.equal(b.spawns.length, a.spawns.length, `${bossId}: the same wave`);
    let leaders = 0, others = 0;
    b.spawns.forEach((s, i) => {
      const o = a.spawns[i];
      assert.equal(s.enemyKey, o.enemyKey);
      if (s.tag === 'boss') { leaders++; close(s.mods.atkMul, o.mods.atkMul * 1.05, `${bossId} leader atk`); assert.ok(!('hpMul' in s.mods), 'the pool is its HP'); }
      else { others++; close(s.mods.atkMul, o.mods.atkMul * atk * 1.05, `${bossId} ${s.enemyKey} atk`); close(s.mods.hpMul, o.mods.hpMul * hp, `${bossId} ${s.enemyKey} hp`); }
    });
    assert.ok(leaders && others, `${bossId}: a leader and other enemies`);
  }
});

for (const mode of ['solo', 'coop']) test(`real match path, ${mode}: a 临界 match's normal field spawns its enemies with the step's multipliers; a classic one as before`, () => {
  const [atk, hp, pool] = mode === 'solo' ? [1.1, 1.08, 1.2] : [1, 1, 1.4];
  const run = (ruleset, ascension) => {
    const h = makeMatch({ mode, ...(mode === 'coop' ? { humans: 2 } : {}), difficulty: 'ABYSS', seed: 5, ruleset, ascension }).start();
    h.toPrep(2);
    const spec = buildBattleSpec({ battleId: 'asc.normal', ...h.m._normalOpts(h.ps('p_0')) });
    const b = createBattleFromSpec(spec, undefined, { recordEvents: false, quiet: true });
    for (let i = 0; i < 30 * 40 && b.enemies.length < 3; i++) b.step();
    const seen = new Map();
    for (const e of b.units.filter((u) => u.side === 'enemy')) if (!seen.has(e.defId)) seen.set(e.defId, { base: { ...e.base } });
    const step = h.m.gd.ascension, pool = bossPoolHp(h.m.gd, 'boss_1', 1);
    h.m.dispose();
    return { seen, step, pool };
  };
  const off = run(undefined, 5);
  const asc = run('ascension', 5);
  assert.equal(off.step, null, 'a step outside 临界 is ignored');
  assert.equal(asc.step, 5);
  close(asc.pool / off.pool, pool, `A5 ${mode} leader pool`);
  let compared = 0;
  for (const [key, o] of off.seen) {
    const x = asc.seen.get(key);
    if (!x) continue;
    compared++;
    assert.ok(Math.abs(x.base.atk - o.base.atk * atk * 1.05) <= 1, `${key} atk ${x.base.atk} vs ${o.base.atk}`);
    assert.ok(Math.abs(x.base.maxHp - o.base.maxHp * hp) <= 1, `${key} hp ${x.base.maxHp} vs ${o.base.maxHp}`);
  }
  assert.ok(compared > 0, 'the same enemies on both fields');
});
