// 规程 co-op 终极 (act3autochess mode_multi_abyss): its non-leader enemy multipliers are the measured round effects —
// one ENEMY effect added per round, in the order the 2026-12-02 update's live matches give (tools/build-data.mjs
// SEASON_ENEMY_ROUND_EFFECTS, upstream commit 2e572d7ec hand-ported; before it, upstream PR #1013's order) — folded
// from the season's effect blackboards with no base multiplier (docs/rules/sim.md 「규정 적·보스」 라운드 적 효과).
// No 规程 order carries an attack-speed effect since that update; the engine path for one (`aspdAdd`,
// `enemy_attribute_add` attack_speed, to wave enemies, bounty enemies, the leaders and the leaders' summons) stays and
// is checked here on a round row given an attack-speed bonus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getData } from '../../server/data.js';
import { hasGeneratedData } from '../../server/sim/simdata.js';
import { GameData } from '../../server/match/gamedata.js';
import { buildBossWave, buildNormalWave, leaderMods, setupMatchWaves } from '../../server/match/waves.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';
import { createRng } from '../../server/sim/rng.js';
import * as enemiesMod from '../../server/sim/content/enemies.js';
import * as bossesMod from '../../server/sim/content/bosses.js';
import { makeBattle } from '../helpers/battleHarness.js';
import { DATA, makeMatch } from './harness.js';

const REAL = { skip: !hasGeneratedData() };
const quiet = { warn() {}, error() {}, info() {}, debug() {} };
const ACT3 = hasGeneratedData() ? getData({ log: quiet, season: 'act3autochess' }) : null;
const MODE = 'mode_multi_abyss';
const ORDER = ['9', '7', '2', '7', '2_3', '7', '2_3', '2', '16', '38', '9', '2_3', '27', '27', '2'].map((id) => `aceffect_enemy_${id}`);
// co-op 标准 / 险境 / 绝境: the community tool's orders (null: no new effect that round)
const OTHER_ORDERS = Object.fromEntries(Object.entries({
  mode_multi_funny: ['4', '2', '-', '-', '-', '2', '-', '-', '-', '-', '-', '3', '-', '-'],
  mode_multi_normal: ['4', '7', '-', '7', '2', '2', '12', '14', '13', '2', '13', '13', '20', '-', '2'],
  mode_multi_hard: ['7', '7', '-', '7', '2_2', '7', '7', '-', '2_2', '2_2', '7', '2_3', '21', '21', '2'],
}).map(([m, ids]) => [m, ids.map((id) => (id === '-' ? null : `aceffect_enemy_${id}`))]));
const near = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${msg}: ${a} ≈ ${b}`);

/**
 * An independent fold of the season's effect records along `order` (null: no new effect), checked against the rows.
 * @param {Record<string, { atk: number, hp: number, speed: number, aspdAdd?: number, supplyHp?: number }>} rows @param {(string | null)[]} order @param {string} mode
 */
function foldCheck(rows, order, mode) {
  assert.equal(Object.keys(rows).length, order.length, `${mode}: one entry per round`);
  let atk = 1, hp = 1, speed = 1, aspd = 0, supply = 1;
  for (const [i, id] of order.entries()) {
    for (const b of id ? ACT3.effects[id].buffs : []) {
      if (b.key === 'enemy_attribute_mul') {
        if (b.bb.atk != null) atk *= b.bb.atk;
        if (b.bb.max_hp != null) { hp *= b.bb.max_hp; if (b.bb.atk == null) supply *= b.bb.max_hp; }
      } else if (b.key === 'enemy_attribute_add') aspd += b.bb.attack_speed;
      else speed *= 1 + b.bb.move_speed;
    }
    const r = rows[i + 1], at = `${mode} R${i + 1}`;
    near(r.atk, atk, `${at} atk`);
    near(r.hp, hp, `${at} hp`);
    near(r.speed, speed, `${at} speed`);
    assert.equal(r.aspdAdd, aspd || undefined, `${at} aspdAdd`);
    near(r.supplyHp ?? 1, supply, `${at} supplyHp`);
  }
  return rows;
}

test('规程 co-op: each round row is its order\'s effects folded from the season\'s blackboards (终极 measured, 标准 / 险境 / 绝境 the tool\'s); no ASPD or move-speed bonus', REAL, () => {
  for (const [mode, order] of [[MODE, ORDER], ...Object.entries(OTHER_ORDERS)]) {
    const r = foldCheck(ACT3.config.modes[mode].enemyScale, order, mode);
    assert.ok(Object.values(r).every((row) => row.aspdAdd === undefined && row.speed === 1), `${mode}: no speed effects`);
  }
  const rows = ACT3.config.modes[MODE].enemyScale;
  // the 2.8.01 live-match curve (upstream commit 2e572d7ec): HP ×11.19 and ATK ×2.14 at round 15, the ATK of eight ×1.1
  near(rows[15].hp, 11.192754, 'R15 hp');
  near(rows[8].hp, 3.482852, 'R8 hp');
  near(rows[14].hp, 10.363661, 'R14 hp');
  near(rows[15].atk, 1.1 ** 8, 'R15 atk: eight ×1.1 effects, no 攻坚装备 ×1.11');
  // the earlier order (2026-11-25 server records, upstream PR #1013) folds to the 2.7.91 curve the comparison read
  const before = ['8', '6', '1', '7', '2_2', '7', '7', '9', '16', '2_2', '8', '10', '15', '7', '2_2'];
  let hp = 1;
  for (const id of before) for (const b of ACT3.effects[`aceffect_enemy_${id}`].buffs) if (b.bb.max_hp != null) hp *= b.bb.max_hp;
  assert.equal(hp.toFixed(2), '15.96', 'the earlier order ends at HP ×15.96');
  assert.equal((rows[15].hp / hp).toFixed(2), '0.70', 'R15: 0.70 of the 2.7.91 curve');
  // the community tool's values; 绝境 R8 agrees with an official health-bar measurement (×2.91 / ×3.05)
  near(ACT3.config.modes.mode_multi_hard.enemyScale[8].hp, 3.234816, '绝境 R8 hp');
  near(ACT3.config.modes.mode_multi_hard.enemyScale[14].hp, 9.52542, '绝境 R14 hp');
  near(ACT3.config.modes.mode_multi_normal.enemyScale[14].hp, 3.899902, '险境 R14 hp');
  near(ACT3.config.modes.mode_multi_funny.enemyScale[14].hp, 1.119744, '标准 R14 hp');
  for (const [D, name] of [[ACT3, '规程'], [DATA, '盟约']]) {
    for (const [id, m] of Object.entries(D.config.modes)) {
      for (const [r, row] of Object.entries(m.enemyScale || {})) assert.equal(row.aspdAdd, undefined, `${name} ${id} R${r}`);
    }
  }
});

test('config enemyEffects: every mode\'s round effects (an effect id, null, or the round\'s own share) fold back to its enemyScale; the orders behind the custom rules', REAL, () => {
  const short = (e) => (e == null ? '-' : typeof e === 'string' ? e.replace('aceffect_enemy_', '') : 'share');
  for (const [D, name] of [[ACT3, '规程'], [DATA, '盟约']]) {
    for (const [id, m] of Object.entries(D.config.modes)) {
      const rounds = Object.keys(m.enemyScale);
      assert.deepEqual(Object.keys(m.enemyEffects), rounds, `${name} ${id}: one entry per round`);
      let atk = 1, hp = 1, speed = 1, aspd = 0, supply = 1;
      for (const r of rounds) {
        const e = m.enemyEffects[r], at = `${name} ${id} R${r}`;
        if (typeof e === 'string') {
          assert.equal(D.effects[e]?.effectType, 'ENEMY', `${at}: ${e} is an enemy effect of the season`);
          for (const b of D.effects[e].buffs) {
            if (b.key === 'enemy_attribute_mul') {
              if (b.bb.atk != null) atk *= b.bb.atk;
              if (b.bb.max_hp != null) { hp *= b.bb.max_hp; if (b.bb.atk == null) supply *= b.bb.max_hp; }
            } else if (b.key === 'enemy_attribute_add') aspd += b.bb.attack_speed;
            else speed *= 1 + b.bb.move_speed;
          }
        } else if (e) {
          atk *= e.atk ?? 1; hp *= e.hp ?? 1; speed *= e.speed ?? 1; supply *= e.supplyHp ?? 1; aspd += e.aspdAdd ?? 0;
        }
        const row = m.enemyScale[r], tol = (a, b, k) => assert.ok(Math.abs(a - b) <= 1e-5 * Math.max(1, b), `${at} ${k}: ${a} ≈ ${b}`);
        tol(atk, row.atk, 'atk'); tol(hp, row.hp, 'hp'); tol(speed, row.speed, 'speed'); tol(supply, row.supplyHp ?? 1, 'supplyHp');
        assert.equal(aspd, row.aspdAdd ?? 0, `${at} aspdAdd`);
      }
    }
  }
  const seq = (D, id) => Object.values(D.config.modes[id].enemyEffects).map(short).join(' ');
  // 规程 co-op: the measured / tool orders as they are
  for (const [id, order] of [[MODE, ORDER], ...Object.entries(OTHER_ORDERS)]) assert.deepEqual(Object.values(ACT3.config.modes[id].enemyEffects), order, id);
  // 盟约: the PRTS table unfolded — 攻坚装备III / II as the base before round 1, 急行军 at 终极 round 3; co-op 终极 counts ATK
  // and HP steps apart, so rounds 6, 7, 13 and 14 carry their own share (maintainer decision 2026-12-04)
  assert.equal(seq(DATA, 'mode_single_normal'), '5 - - 3 - - - 3 - - 3 3 3 - -');
  assert.equal(seq(DATA, 'mode_multi_hard'), '3 3 - 3 - - - - 3 3 3 - 3 3 -');
  assert.equal(seq(DATA, 'mode_multi_abyss'), '3 3 1 3 2_2 share share 2_2 - - 3 2_2 share share -');
  assert.deepEqual(DATA.config.modes.mode_multi_abyss.enemyEffects['6'], { atk: 1.1, hp: 1.08, supplyHp: 0.9 });
  // only 规程's single grades (no source order) and the modes without a table are marked assumed
  const assumed = (D) => Object.values(D.config.modes).filter((m) => m.enemyEffectsAssumed).map((m) => m.modeId);
  assert.deepEqual(assumed(DATA), ['mode_training_1']);
  assert.deepEqual(assumed(ACT3), Object.keys(ACT3.config.modes).filter((id) => id.startsWith('mode_single_')));
});

/** 规程 with co-op 终极's round rows given `add` attack speed: the engine path an attack-speed round effect would take. */
const withAspd = (add) => {
  const m = ACT3.config.modes[MODE];
  const enemyScale = Object.fromEntries(Object.entries(m.enemyScale).map(([r, row]) => [r, { ...row, aspdAdd: add }]));
  return { ...ACT3, config: { ...ACT3.config, modes: { ...ACT3.config.modes, [MODE]: { ...m, enemyScale } } } };
};

test('a round row\'s aspdAdd: GameData and the wave builders carry it to wave enemies and leaders (not the leader HP)', REAL, () => {
  const gd = new GameData(withAspd(30), MODE);
  assert.equal(gd.enemyScale(13).aspdAdd, 30);
  assert.equal(gd.leaderScale(15).aspdAdd, 30);
  assert.equal(new GameData(ACT3, MODE).enemyScale(13).aspdAdd, undefined);
  const rng = createRng(21);
  const setup = setupMatchWaves(gd, rng);
  const wave = buildNormalWave(gd, rng, setup, 13);
  assert.ok(wave.spawns.length > 0);
  for (const s of wave.spawns) assert.equal(s.mods.aspdAdd, 30, s.enemyKey);
  assert.deepEqual(leaderMods(gd, 15).aspdAdd, 30);
  const boss = buildBossWave(gd, rng, setup.factions, 14, { bossId: Object.keys(ACT3.config.modes[MODE].bossIds ?? {})[0] ?? 'boss_8', solo: false });
  const leader = boss.spawns.find((s) => s.tag === 'boss');
  assert.ok(leader, 'the boss wave has its leader');
  assert.equal(leader.mods.aspdAdd, 30);
  assert.ok(!('hpMul' in leader.mods), 'the leader HP is the shared pool');
});

test('real match path: a normal field spawns its enemies with the round row\'s attack speed added; without one, the data\'s', REAL, () => {
  const run = (data) => {
    const h = makeMatch({ mode: 'coop', modeId: MODE, humans: 2, seed: 5, data, season: 'act3autochess' }).start();
    h.toPrep(2);
    const spec = buildBattleSpec({ battleId: 'abyss.normal', ...h.m._normalOpts(h.ps('p_0')) });
    const b = createBattleFromSpec(spec, undefined, { recordEvents: false, quiet: true });
    for (let i = 0; i < 30 * 40 && b.enemies.length < 3; i++) b.step();
    const seen = b.units.filter((u) => u.side === 'enemy');
    h.m.dispose();
    return seen;
  };
  const boosted = run(withAspd(15));
  assert.ok(boosted.length > 0, 'enemies spawned');
  for (const e of boosted) {
    assert.equal(e.base.aspd, e.def.aspd + 15, `${e.defId}: data ${e.def.aspd} + the row's 15`);
    near(e.base.maxHp, e.def.maxHp * (e.mods.hpMul ?? 1), `${e.defId} hp`);
  }
  const plain = run(ACT3);
  assert.ok(plain.length > 0);
  for (const e of plain) assert.equal(e.base.aspd, e.def.aspd, `${e.defId}: no bonus in the 2026-12-02 order`);
});

test('a leader whose data attack speed is 0 (假想敌：铳 / 管 / 弦) keeps the round\'s attack speed on top of its floor', REAL, () => {
  const keys = ['enemy_9017_achunt', 'enemy_9021_acduml', 'enemy_9022_acdumm'].filter((k) => ACT3.enemies[k]);
  assert.ok(keys.length >= 2, 'the skill-driven leaders exist in 规程');
  const field = (key, mods) => {
    const h = makeBattle({
      content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600, kind: 'boss', enemies: [],
      defs: { enemies: { [key]: ACT3.enemies[key] } },
    });
    h.step();
    const e = h.spawn(key, { pos: [3, 8], routeIndex: 0, mods: { speedMul: 0, ...mods }, tag: 'boss' });
    h.step();
    return e;
  };
  for (const key of keys) {
    assert.equal(ACT3.enemies[key].stats.aspd, 0, `${key}: data attack speed 0`);
    const plain = field(key, {}), boosted = field(key, { aspdAdd: 30 });
    assert.equal(boosted.s.aspd, plain.s.aspd + 30, `${key}: +30 stays on top of the floor (${plain.s.aspd})`);
  }
  // the leaders' mid-fight summons: test/seasons-act3-enemies.test.js 「规程 补给线 leaves the leaders' summons … out」
});
