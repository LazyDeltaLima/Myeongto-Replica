// Every chess of every season × every selectable skill × module (none included), normal and elite, fights a real battle
// with its kit: no content errors, the invariants hold. Each tier has its own arena (partners, enemies, time) and what
// else it asks of the piece (tiers 3, 5, 6: that the skill was cast). A module id that is the default one resolves to the
// same record as no module id, so it is not run a second time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, seasonSource, enemyRec, chessRec, checkInvariants } from '../helpers/battleHarness.js';
import { loadoutOptions } from '../../shared/protocol.js';
import { DEFAULT_SEASON } from '../../shared/seasons.js';

/** Season → visible chess per tier 1–6 (the sweep cannot pass on an emptied or mistaken roster). */
const ROSTER = {
  [DEFAULT_SEASON]: [16, 17, 19, 22, 19, 19],
  act3autochess: [20, 24, 26, 27, 25, 20],
};

const at = (id, row, col, skillIndex, moduleId, extra = {}) => ({ chessId: id, row, col, skillIndex, ...(moduleId ? { moduleId } : {}), ...extra });
const errorsOf = (h) => h.b.errors.map((e) => `${e.label}: ${e.message}`);
function clean(h, tag) {
  assert.deepEqual(errorsOf(h), [], tag);
  assert.equal(h.b.errorCount, 0, tag);
  checkInvariants(h.b);
}
const dummyWaves = (second) => [{ key: 'enemy_dummy', count: 4, interval: 2 }, { key: 'enemy_dummy', route: 1, count: second, interval: 3 }];
const slimeWaves = (a, b) => [{ key: 'enemy_1007_slime', route: 0, count: a, interval: 2 }, { key: 'enemy_1007_slime', route: 1, count: b, interval: 3 }];

/**
 * Pieces whose skill does not pass what its tier asks of it, in every loadout of that skill, each for a reason of the
 * arena (their own tests cover the skill): they still fight with no content error. Keyed `<season> <base chess id> S<n>`;
 * an entry that passes again fails the sweep.
 */
const FAILS = {
  'act3autochess chess_char_3_19_a S2': '罗比菈塔: 停止攻击 for 25 s, cast at 8 s as the first enemy reaches her: no attack within the 20 s (test/content/op_robrta.test.js)',
  'act3autochess chess_char_3_21_a S2': '凯瑟琳: 停止攻击 for 30 s, cast at 8 s as the first enemy reaches her: no attack within the 20 s (test/content/kit_auras.test.js)',
  'act3autochess chess_char_5_20_a S3': 'Mon3tr: castable only while her 重构体 stands (`_onlyAvailableWhenTokenValid`), and this arena fields no summon (test/content/op_monstr.test.js)',
  'act3autochess chess_char_6_16_a S2': '塔露拉: cast only by an enemy attack on her (`NeverTrigger`), and nothing attacks her here (test/content/op_oxi.test.js)',
};

/**
 * Tier → (piece id, skill index, module id) → fight it and check. `c` = { season, ds, tag, asks }; `asks(check)` wraps what
 * the tier asks beyond a clean fight (FAILS).
 */
const FIGHT = {
  1(id, i, m, { season, tag, asks }) {
    const h = makeBattle({
      season, stageId: `${season}_m04`, seed: 5,
      defs: { enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 20000, atk: 300, bat: 2, speed: 0.6 }) } },
      units: [at(id, 9, 7, i, m), { chessId: 'chess_char_1_02_a', row: 9, col: 4 }, { chessId: 'chess_char_2_14_a', row: 10, col: 5 }],
      enemies: dummyWaves(2), timeLimit: 60,
    });
    h.run(30);
    const u = h.unit(id);
    assert.equal(u.def.loadout.skillIndex, i, tag);
    asks(() => assert.ok(['skills', undefined].includes(u.kit.skillSource), `${tag}: ${u.kit.skillSource}`));
    if (m === 'none') assert.equal(u.def.raw.module.active, false, tag);
    clean(h, tag);
  },
  2(id, i, m, { season, ds, tag, asks }) {
    const h = makeBattle({
      season, seed: 11, timeLimit: 30, autoFinish: false,
      units: [at(id, 10, 5, i, m, { carryState: { sp: 999 } }), { chessId: 'chess_char_1_02_a', row: 9, col: 5 }],
      enemies: slimeWaves(6, 4),
    });
    const u = h.unit(id);
    assert.equal(u.skill.id, ds.rawChess(id).skills.find((s) => s.index === i).skillId, tag);
    asks(() => assert.equal(u.kit.skillSource, 'skills', tag));
    h.run(30);
    clean(h, tag);
  },
  3(id, i, m, { season, ds, tag, asks }) {
    const melee = ds.getChess(id).position === 'MELEE';
    const h = makeBattle({
      season,
      defs: { enemies: { enemy_w: enemyRec({ key: 'enemy_w', hp: 2e4, speed: 1, def: 100, res: 10, atk: 200, bat: 1.5 }), enemy_fl: enemyRec({ key: 'enemy_fl', hp: 5000, speed: 1, motion: 'FLY', atk: 50 }) } },
      timeLimit: 25, seed: 11, autoFinish: false,
      units: [at(id, melee ? 9 : 10, 6, i, m), { chessId: 'chess_char_3_16_a', row: 9, col: 7 }],
      enemies: [{ key: 'enemy_w', route: 0, count: 4, interval: 3 }, { key: 'enemy_fl', route: 2, time: 2 }],
    });
    const u = h.unit(id);
    assert.equal(u.skill.id, ds.rawChess(id).skills.find((s) => s.index === i).skillId, tag);
    for (let t = 0; t < 20; t++) { h.run(1); if (t % 5 === 1 && u.alive && u.skill.kind !== 'passive') u.skill.gainSp(u.skill.spCost, 'test'); }
    asks(() => {
      if (u.skill.kind === 'passive') assert.ok(u.skill.active, `${tag} passive on`);
      else assert.ok(u.skill.activations >= 1, `${tag} cast`);
      assert.ok(u.stats.dmg > 0 || u.stats.heal > 0, `${tag} did something`);
    });
    clean(h, tag);
  },
  4(id, i, m, { season, tag }) {
    const h = makeBattle({
      season,
      defs: { enemies: {
        e_walk: enemyRec({ key: 'e_walk', hp: 6000, atk: 300, def: 100, res: 20, speed: 1, bat: 1.5 }),
        e_fly: enemyRec({ key: 'e_fly', hp: 3000, atk: 150, motion: 'FLY', speed: 1, range: 1.5 }),
        e_elite: enemyRec({ key: 'e_elite', rank: 'ELITE', hp: 9000, atk: 400, def: 200, speed: 0.8, bat: 2 }),
      } },
      units: [at(id, 9, 6, i, m), { chessId: 'chess_char_1_02_a', row: 10, col: 6 }, { chessId: 'chess_char_1_01_a', row: 11, col: 5 }, { chessId: 'chess_char_4_17_a', row: 12, col: 7 }],
      enemies: [{ key: 'e_walk', route: 0, count: 6, interval: 3 }, { key: 'e_walk', route: 1, count: 4, interval: 4 },
        { key: 'e_fly', route: 2, count: 3, interval: 5 }, { key: 'e_elite', route: 0, time: 8 }],
      timeLimit: 70, seed: 5, hooks: [],
    });
    const u = h.unit(id);
    assert.equal(u.def.loadout?.skillIndex ?? u.def.skill.index, i, `${tag} selected`);
    u.skill.gainSp?.(1000, 'test');
    h.runToEnd(80);
    clean(h, tag);
  },
  5(id, i, m, { season, tag, asks }) {
    const h = makeBattle({
      season, seed: 5, hooks: [],
      defs: {
        enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 30000, atk: 400, bat: 2, speed: 0.6 }) },
        chess: { t_a: chessRec({ id: 't_a', skill: null, stats: { maxHp: 5000, atk: 100, def: 0, blockCnt: 1, respawnTime: 5 } }) },
      },
      units: [at(id, 10, 5, i, m), { chessId: 't_a', row: 11, col: 5 }, { chessId: 'chess_char_5_11_a', row: 9, col: 4 }],
      enemies: [{ key: 'enemy_dummy', count: 6, interval: 2 }, { key: 'enemy_dummy', route: 1, count: 6, interval: 2 }],
      timeLimit: 90,
    });
    h.step();
    const u = h.b.allyUnits[0];
    assert.equal(u.def.loadout.skillIndex, i, tag);
    assert.ok(['skills', undefined].includes(u.kit.skillSource), `${tag}: ${u.kit.skillSource}`);
    const mate = h.b.allyUnits[1]; // (塞雷娅 S1 急救 casts only for an ally of its area below half HP)
    for (let t = 0; t < 60 && !h.b.finished; t += 5) { if (mate.alive) mate.hp = Math.min(mate.hp, mate.s.maxHp * 0.3); u.skill.gainSp(1000); h.run(5); }
    asks(() => assert.ok(u.skill.activations > 0, `${tag}: cast`));
    clean(h, tag);
  },
  6(id, i, m, { season, ds, tag, asks }) {
    const h = makeBattle({
      season, seed: 3, timeLimit: 60,
      units: [at(id, 10, 4, i, m, { carryState: { sp: 999 } }), { chessId: 'chess_char_1_01_a', row: 9, col: 4 }, { chessId: 'chess_char_2_06_a', row: 11, col: 5 }],
      enemies: [{ key: 'enemy_1007_slime', count: 8, interval: 1.5 }, { key: 'enemy_1007_slime', route: 1, count: 8, interval: 1.5, time: 3 }],
    });
    // (a medic acts on the hurt only, and the slimes may fall before they reach anyone: the team starts at half HP)
    if (ds.rawChess(id).profession === 'MEDIC') { h.step(); for (const a of h.b.allyUnits) a.hp = a.s.maxHp / 2; }
    h.runToEnd(90);
    clean(h, tag);
    const u = h.b.allyUnits.find((x) => x.defId === id);
    assert.equal(u.skill.id, ds.rawChess(id).skills.find((s) => s.index === i).skillId, tag);
    // (a TAKE_DAMAGE skill needs an attacker: these slimes walk past; so does a 阵法术师's SEARCH-row skill an enemy in
    // her initial range — 圣聆初雪 S1: the slimes pass outside it)
    if (u.skill.kind !== 'passive' && u.skill.rule !== 'TAKE_DAMAGE' && !u.profile?.noAttackUnlessSkill) asks(() => assert.ok(u.skill.activations > 0, `${tag} casts`));
  },
};

/** Every (piece id, skill index, module id) of a season's tier: the normal piece, and the elite with each module choice. */
function loadouts(ds, tier) {
  const bases = Object.values(ds.raw.chess).filter((c) => c.tier === tier && c.visible && !c.isGolden);
  const out = [];
  for (const base of bases) {
    const gold = ds.raw.chess[base.goldenId];
    const modules = [null, 'none', ...(gold.modules ?? []).filter((m) => !m.isDefault).map((m) => m.uniEquipId)];
    for (const i of loadoutOptions(base, gold).skills) {
      out.push([base.chessId, i, null]);
      for (const m of modules) out.push([gold.chessId, i, m]);
    }
  }
  return { pieces: bases.length, out };
}

for (const [season, roster] of Object.entries(ROSTER)) {
  for (const [n, pieces] of roster.entries()) {
    const tier = n + 1;
    test(`${season} tier ${tier}: every chess × skill × module fights with its kit, no content errors`, () => {
      const ds = seasonSource(season);
      const list = loadouts(ds, tier);
      assert.equal(list.pieces, pieces);
      const failed = new Set();
      for (const [id, i, m] of list.out) {
        const key = `${season} ${id.replace(/_b$/, '_a')} S${i + 1}`;
        const asks = (check) => { try { check(); } catch (e) { if (!FAILS[key]) throw e; failed.add(key); } };
        FIGHT[tier](id, i, m, { season, ds, asks, tag: `${id} S${i + 1} ${m ?? 'default module'}` });
      }
      const known = Object.keys(FAILS).filter((k) => k.startsWith(`${season} chess_char_${tier}_`));
      assert.deepEqual([...failed].sort(), known.sort(), 'FAILS lists what no longer fails');
    });
  }
}
