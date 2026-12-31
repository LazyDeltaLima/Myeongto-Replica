// 规程 co-op 终极 (act3autochess mode_multi_abyss) and solo 规程等级20 (mode_single_20): their non-leader enemy
// multipliers are the measured round effects — one ENEMY effect added per round (tools/build-data.mjs
// SEASON_ENEMY_ROUND_EFFECTS: co-op 终极 after the 2026-12-23 change, upstream commit 661a6995b; solo 规程等级15–19 upstream
// PR #1125, 20 upstream issue #1015) — folded from the season's effect
// blackboards with no base multiplier; a max_hp buff is the 补给线 share (`supplyHp`, which the 器物 hit-count units do
// not take) by its own enemy_exclude list, not by a missing ATK (docs/rules/sim.md 「규정 적·보스」 라운드 적 효과).
// Co-op 终极 adds attack speed too (`aspdAdd`, `enemy_attribute_add` attack_speed): to wave enemies, bounty enemies, the
// leaders and the leaders' summons.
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
const ORDER = ['47', '43', '48', '43', '40', '43', '41', '49', '44', '42', '47', '40', '50', '51', '44'].map((id) => `aceffect_enemy_${id}`);
const SOLO20 = 'mode_single_20';
const SOLO20_ORDER = ['7', '7', null, '7', '2_3', '7', '11', null, '16', '38', '7', '2_3', '27', '27', '2'].map((id) => (id ? `aceffect_enemy_${id}` : null));
// solo 规程等级15–19: the server's lists; co-op 标准 / 险境 / 绝境: the community tool's orders (null: no new effect that round)
const OTHER_ORDERS = Object.fromEntries(Object.entries({
  mode_single_15: ['31', '7', '-', '7', '2', '2', '24', '11', '32', '2', '7', '7', '7', '18', '2'],
  mode_single_16: ['23', '7', '-', '7', '2', '19', '2', '11', '11', '19', '7', '11', '27', '18', '2'],
  mode_single_17: ['33', '7', '-', '7', '2_5', '19', '2_3', '30', '11', '39', '7', '11', '27', '35', '2'],
  mode_single_18: ['36', '7', '-', '7', '2_3', '19', '11', '28', '16', '21', '7', '11', '21', '35', '2'],
  mode_single_19: ['7', '7', '-', '7', '2_5', '19', '2', '30', '16', '7', '7', '2_3', '21', '21', '2'],
  mode_multi_funny: ['4', '2', '-', '-', '-', '2', '-', '-', '-', '-', '-', '3', '-', '-'],
  mode_multi_normal: ['4', '7', '-', '7', '2', '2', '12', '14', '13', '2', '13', '13', '20', '-', '2'],
  mode_multi_hard: ['7', '7', '-', '7', '2_2', '7', '7', '-', '2_2', '2_2', '7', '2_3', '21', '21', '2'],
}).map(([m, ids]) => [m, ids.map((id) => (id === '-' ? null : `aceffect_enemy_${id}`))]));
/**
 * Whether a max_hp buff is the 补给线 share: its enemy_exclude list is the season's 补给线II one (the 器物 keys out).
 * @param {{ effects: Record<string, { buffs: { bb: Record<string, number>, bbStr?: Record<string, string> }[] }> }} D @param {{ bbStr?: Record<string, string> }} b
 */
const supplyBuff = (D, b) => {
  const list = (x) => [...new Set(String(x?.bbStr?.enemy_exclude ?? '').split('|').filter(Boolean))].sort().join('|');
  return list(b) === list(D.effects.aceffect_enemy_2_2.buffs.find((x) => x.bb.max_hp != null));
};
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
        if (b.bb.max_hp != null) { hp *= b.bb.max_hp; if (supplyBuff(ACT3, b)) supply *= b.bb.max_hp; }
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

test('规程: each round row is its order\'s effects folded from the season\'s blackboards (终极 measured, 标准 / 险境 / 绝境 the tool\'s), solo 15–20 the server\'s; only 终极 adds attack and move speed', REAL, () => {
  for (const [mode, order] of [[MODE, ORDER], [SOLO20, SOLO20_ORDER], ...Object.entries(OTHER_ORDERS)]) {
    const r = foldCheck(ACT3.config.modes[mode].enemyScale, order, mode);
    if (mode !== MODE) assert.ok(Object.values(r).every((row) => row.aspdAdd === undefined && row.speed === 1), `${mode}: no speed effects`);
  }
  const rows = ACT3.config.modes[MODE].enemyScale;
  // the curve measured after the 2026-12-23 change (BV1fDSnzaEtB, two decimals; upstream commit 661a6995b)
  const measured = {
    hp: [1.2, 1.44, 1.51, 1.81, 2.27, 2.72, 3.27, 3.76, 4.51, 5.86, 7.03, 8.79, 9.67, 11.12, 13.34],
    atk: [1.1, 1.21, 1.21, 1.33, 1.33, 1.46, 1.54, 1.61, 1.61, 1.69, 1.86, 1.86, 1.96, 2.15, 2.15],
    aspdAdd: [5, 5, 10, 10, 10, 10, 10, 10, 10, 10, 15, 15, 15, 15, 15],
    speed: [1, 1, ...Array(13).fill(1.15)],
  };
  for (const [k, list] of Object.entries(measured)) {
    for (const [i, v] of list.entries()) assert.ok(Math.abs(rows[i + 1][k] - v) <= 0.0051, `终极 R${i + 1} ${k}: ${rows[i + 1][k]} ≈ ${v}`);
  }
  // every added effect spares the 器物 units its HP
  for (const [r, row] of Object.entries(rows)) near(row.supplyHp, row.hp, `终极 R${r}: the whole HP is the 补给线 share`);
  // solo 规程等级20, the table of upstream issue #1015 (20 live matches, two decimals): HP / ATK per round; no move speed
  const solo = ACT3.config.modes[SOLO20].enemyScale;
  const posted = {
    hp: [1.20, 1.44, 1.44, 1.73, 2.07, 2.49, 2.99, 2.99, 3.73, 4.67, 5.60, 6.72, 7.73, 8.89, 9.60],
    atk: [1.10, 1.21, 1.21, 1.33, 1.33, 1.46, 1.46, 1.46, 1.46, 1.61, 1.77, 1.77, 1.95, 2.14, 2.14],
  };
  for (let i = 0; i < 15; i++) {
    assert.equal(solo[i + 1].hp.toFixed(2), posted.hp[i].toFixed(2), `solo 20 R${i + 1} hp`);
    assert.equal(solo[i + 1].atk.toFixed(2), posted.atk[i].toFixed(2), `solo 20 R${i + 1} atk`);
  }
  near(solo[9].supplyHp, 1.5, 'solo 20 R9 supplyHp: 攻坚装备XXXVII\'s HP is on the 补给线 list');
  // solo 规程等级15–19, the factors posted with upstream PR #1125: [R1 hp, R1 atk, R14 hp, R14 atk, R15 hp, R15 supplyHp]
  for (const [id, [hp1, atk1, hp14, atk14, hp15, supply15]] of Object.entries({
    mode_single_15: [0.8, 0.95, 3.899902, 1.855489, 4.211895, 1.469328],
    mode_single_16: [0.8, 1.1, 3.737406, 2.143589, 4.036399, 1.469328],
    mode_single_17: [0.85, 1.1, 4.605752, 2.143589, 4.974212, 1.693613],
    mode_single_18: [0.9, 1.1, 5.07027, 2.143589, 5.475892, 1.7496],
    mode_single_19: [1.2, 1.1, 6.663784, 2.143589, 7.196886, 2.078525],
  })) {
    const g = ACT3.config.modes[id].enemyScale;
    near(g[1].hp, hp1, `${id} R1 hp`); near(g[1].atk, atk1, `${id} R1 atk`);
    near(g[14].hp, hp14, `${id} R14 hp`); near(g[14].atk, atk14, `${id} R14 atk`);
    near(g[15].hp, hp15, `${id} R15 hp`); near(g[15].supplyHp, supply15, `${id} R15 supplyHp`);
  }
  // grades 9–14 keep the stack table (no record of theirs)
  near(ACT3.config.modes.mode_single_14.enemyScale[14].hp, 1.658880, 'mode_single_14 R14 hp');
  // the community tool's values; 绝境 R8 agrees with an official health-bar measurement (×2.91 / ×3.05)
  near(ACT3.config.modes.mode_multi_hard.enemyScale[8].hp, 3.234816, '绝境 R8 hp');
  near(ACT3.config.modes.mode_multi_hard.enemyScale[14].hp, 9.52542, '绝境 R14 hp');
  near(ACT3.config.modes.mode_multi_normal.enemyScale[14].hp, 3.899902, '险境 R14 hp');
  near(ACT3.config.modes.mode_multi_funny.enemyScale[14].hp, 1.119744, '标准 R14 hp');
  for (const [D, name] of [[ACT3, '规程'], [DATA, '盟约']]) {
    for (const [id, m] of Object.entries(D.config.modes)) {
      if (D === ACT3 && id === MODE) continue;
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
              if (b.bb.max_hp != null) { hp *= b.bb.max_hp; if (supplyBuff(D, b)) supply *= b.bb.max_hp; }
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
  for (const [id, order] of [[MODE, ORDER], [SOLO20, SOLO20_ORDER], ...Object.entries(OTHER_ORDERS)]) assert.deepEqual(Object.values(ACT3.config.modes[id].enemyEffects), order, id);
  // 盟约: the PRTS table unfolded — 攻坚装备III / II as the base before round 1, 急行军 at 终极 round 3; co-op 终极 counts ATK
  // and HP steps apart, so rounds 6, 7, 13 and 14 carry their own share (maintainer decision 2026-12-04)
  assert.equal(seq(DATA, 'mode_single_normal'), '5 - - 3 - - - 3 - - 3 3 3 - -');
  assert.equal(seq(DATA, 'mode_multi_hard'), '3 3 - 3 - - - - 3 3 3 - 3 3 -');
  assert.equal(seq(DATA, 'mode_multi_abyss'), '3 3 1 3 2_2 share share 2_2 - - 3 2_2 share share -');
  assert.deepEqual(DATA.config.modes.mode_multi_abyss.enemyEffects['6'], { atk: 1.1, hp: 1.08, supplyHp: 0.9 });
  // only 规程's single grades 1–14 and 极速模拟, which takes grade 1's rows (no source order), and the modes without a table are marked assumed
  const assumed = (D) => Object.values(D.config.modes).filter((m) => m.enemyEffectsAssumed).map((m) => m.modeId);
  assert.deepEqual(assumed(DATA), ['mode_training_1']);
  assert.deepEqual(assumed(ACT3), Object.keys(ACT3.config.modes).filter((id) => id.startsWith('mode_single_') && id !== SOLO20 && !(id in OTHER_ORDERS)));
});

test('a round row\'s aspdAdd: GameData and the wave builders carry it to wave enemies and leaders (not the leader HP)', REAL, () => {
  const gd = new GameData(ACT3, MODE);
  assert.equal(gd.enemyScale(13).aspdAdd, 15);
  assert.equal(gd.leaderScale(15).aspdAdd, 15);
  assert.equal(new GameData(ACT3, SOLO20).enemyScale(13).aspdAdd, undefined);
  const rng = createRng(21);
  const setup = setupMatchWaves(gd, rng);
  const wave = buildNormalWave(gd, rng, setup, 13);
  assert.ok(wave.spawns.length > 0);
  for (const s of wave.spawns) assert.equal(s.mods.aspdAdd, 15, s.enemyKey);
  assert.equal(leaderMods(gd, 15).aspdAdd, 15);
  const boss = buildBossWave(gd, rng, setup.factions, 14, { bossId: Object.keys(ACT3.config.modes[MODE].bossIds ?? {})[0] ?? 'boss_8', solo: false });
  const leader = boss.spawns.find((s) => s.tag === 'boss');
  assert.ok(leader, 'the boss wave has its leader');
  assert.equal(leader.mods.aspdAdd, 15);
  assert.ok(!('hpMul' in leader.mods), 'the leader HP is the shared pool');
});

test('real match path: a normal field spawns co-op 终极\'s round 3 enemies with the row\'s attack speed +10 and move speed ×1.15; 绝境\'s with the data\'s', REAL, () => {
  const run = (modeId) => {
    const h = makeMatch({ mode: 'coop', modeId, humans: 2, seed: 5, data: ACT3, season: 'act3autochess' }).start();
    h.toPrep(3);
    const spec = buildBattleSpec({ battleId: 'abyss.normal', ...h.m._normalOpts(h.ps('p_0')) });
    const b = createBattleFromSpec(spec, undefined, { recordEvents: false, quiet: true });
    for (let i = 0; i < 30 * 40 && b.enemies.length < 3; i++) b.step();
    const seen = b.units.filter((u) => u.side === 'enemy');
    h.m.dispose();
    return seen;
  };
  const boosted = run(MODE);
  assert.ok(boosted.length > 0, 'enemies spawned');
  for (const e of boosted) {
    assert.equal(e.base.aspd, e.def.aspd + 10, `${e.defId}: data ${e.def.aspd} + the row's 10`);
    near(e.mods.speedMul, 1.15, `${e.defId} speedMul`);
    near(e.base.maxHp, e.def.maxHp * (e.mods.hpMul ?? 1), `${e.defId} hp`);
  }
  const plain = run('mode_multi_hard');
  assert.ok(plain.length > 0);
  for (const e of plain) assert.equal(e.base.aspd, e.def.aspd, `${e.defId}: no attack-speed effect in 绝境's order`);
});

test('real match path: solo 规程等级20 round 4 spawns its field enemies on the measured row (HP ×1.728, ATK ×1.331), with no move-speed bonus (#1015)', REAL, () => {
  const h = makeMatch({ mode: 'solo', modeId: SOLO20, humans: 1, seed: 9, data: ACT3, season: 'act3autochess' }).start();
  h.toPrep(4, { band: 'band_amiya' });
  const spec = buildBattleSpec({ battleId: 'solo20.normal', ...h.m._normalOpts(h.ps('p_0')) });
  const b = createBattleFromSpec(spec, undefined, { recordEvents: false, quiet: true });
  for (let i = 0; i < 30 * 40 && b.enemies.length < 3; i++) b.step();
  const seen = b.units.filter((u) => u.side === 'enemy');
  h.m.dispose();
  assert.ok(seen.length > 0, 'enemies spawned');
  for (const e of seen) {
    near(e.mods.hpMul, 1.728, `${e.defId} hpMul`);
    near(e.mods.atkMul, 1.331, `${e.defId} atkMul`);
    assert.equal(e.mods.speedMul ?? 1, 1, `${e.defId} speedMul`);
  }
});

test('real match path: 规程 极速模拟 fights 规程等级1\'s enemies — every round row grade 1\'s, round 4\'s field enemies and the leader on it (maintainer decision 2026-12-29)', REAL, () => {
  const FAST = 'mode_single_funny';
  const { modes } = ACT3.config, rows = modes[FAST].enemyScale;
  assert.equal(Object.keys(rows).length, 9);
  for (const [r, row] of Object.entries(rows)) assert.deepEqual(row, modes.mode_single_1.enemyScale[r], `R${r}`);
  const h = makeMatch({ mode: 'solo', modeId: FAST, humans: 1, seed: 9, data: ACT3, season: 'act3autochess' }).start();
  h.toPrep(4, { band: 'band_amiya' });
  const spec = buildBattleSpec({ battleId: 'fast.normal', ...h.m._normalOpts(h.ps('p_0')) });
  const b = createBattleFromSpec(spec, undefined, { recordEvents: false, quiet: true });
  for (let i = 0; i < 30 * 40 && b.enemies.length < 3; i++) b.step();
  const seen = b.units.filter((u) => u.side === 'enemy');
  near(leaderMods(h.m.gd, 9).atkMul, 0.7, 'leader atkMul');
  h.m.dispose();
  assert.ok(seen.length > 0, 'enemies spawned');
  for (const e of seen) {
    near(e.mods.hpMul, 0.75, `${e.defId} hpMul`);
    near(e.mods.atkMul, 0.7, `${e.defId} atkMul`);
  }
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
