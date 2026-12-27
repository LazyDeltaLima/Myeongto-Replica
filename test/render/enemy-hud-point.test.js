// test/render/enemy-hud-point.test.js — an enemy's HUD as its prefab root sets it (docs/rules/ui.md 「전투 화면 UI」 ② 적 HP and
// 뜨는 높이; official client): `Enemy.get_hudPluginMask` shows the HP slider once the HP is not full, or at full HP too when
// `_alwaysShowHp` (data `showHp`: 圣堂剑士 and 规程's three 寻路者); `UIUnitHUD.Attach` follows the unit's `_uiMountPoint`,
// which 开天汽水瓶 / 遮天面包机 set to Spine/UIPoint (data `uiPoint`: the HUD rides the body, its spine-like lift included).
// Both through the records tools/build-data.mjs writes (enemyBarsOf, enemyUiPoint).
// Run: node --test test/render/enemy-hud-point.test.js

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { setPlaces } from '../../public/js/render/fxpoints.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (f) => JSON.parse(readFileSync(path.join(ROOT, f), 'utf8'));
const ENEMIES = { ...read('data/enemies.json'), ...read('data/seasons/act3autochess/enemies.json') };

let fake, UnitView, SPINE_LIKE;
before(async () => {
  fake = installFakePixi();
  ({ UnitView, SPINE_LIKE } = await import('../../public/js/render/units.js'));
});
after(() => fake.restore());

const cam = () => presetCamera('normal', { width: 1280, height: 720 });
const enemy = (defId, id = 1) => new UnitView(fakeViewCtx(fake.P, { cam, lookupDef: (info) => ENEMIES[info.defId] ?? null }),
  { id, side: 'enemy', kind: 'enemy', defId, x: 5, y: 12, maxHp: 1000, hp: 1000, motion: ENEMIES[defId].stats.motion }, {});
const run = (v, s) => { for (let i = 0; i < Math.round(s * 60); i++) v.update(1 / 60, cam(), i / 60); };
const shown = (v) => v.lpBars.root.visible;

test('an enemy with `_alwaysShowHp` shows its HP bar at full HP; the others only once hurt', () => {
  const always = Object.keys(ENEMIES).filter((k) => ENEMIES[k].showHp).sort();
  assert.deepEqual(always, ['enemy_10087_hlchgr', 'enemy_1213_mtrsnp', 'enemy_1216_cansld', 'enemy_1219_mtrbty'],
    'the prefabs that set it (node tools/build-data.mjs --offline, and --season act3autochess)');
  assert.ok(!Object.values(ENEMIES).some((e) => e.hideHp), 'no enemy prefab of this mode sets `_alwaysHideHp`');
  for (const id of always) {
    const v = enemy(id);
    run(v, 0.1);
    assert.equal(shown(v), true, `${id} at full HP (docs/rules/ui.md 「전투 화면 UI」 ② 적 HP)`);
  }
  const plain = enemy('enemy_1007_slime', 2);
  run(plain, 0.1);
  assert.equal(shown(plain), false, 'an ordinary enemy at full HP');
  plain.sync({ x: 5, y: 12, hp: 900, maxHp: 1000, sp: 0, spMax: 0, flags: 0, anim: 0 }, 1);
  run(plain, 0.1);
  assert.equal(shown(plain), true, 'once hurt');
});

test('a boss is no exception (Enemy.get_hudPluginMask has no boss branch); a giant boss\'s own panel stands from the start (its `_hudDelayToAppear` on)', () => {
  const make = (defId, id, boss) => new UnitView(fakeViewCtx(fake.P, { cam, lookupDef: (info) => ENEMIES[info.defId] ?? null }),
    { id, side: 'enemy', kind: 'enemy', defId, boss, x: 5, y: 12, maxHp: 1000, hp: 1000, motion: 'WALK' }, {});
  const plain = Object.keys(ENEMIES).filter((k) => ENEMIES[k].rank === 'BOSS' && !ENEMIES[k].giantBoss);
  const giants = Object.keys(ENEMIES).filter((k) => ENEMIES[k].giantBoss);
  assert.ok(plain.includes('enemy_9017_achunt') && plain.includes('enemy_2016_csphtm') && giants.includes('enemy_9021_acduml'));
  for (const id of plain) {
    // the HUD's bar is the boss one by the record's levelType, in the waves too (UIUnitHUD.Attach, Enemy.get_isBoss)
    const v = make(id, 1, id === 'enemy_9017_achunt' ? true : undefined);
    assert.equal(v.lpBars.kind, 'boss', id);
    run(v, 0.1);
    assert.equal(shown(v), false, `${id} at full HP (docs/rules/ui.md 「전투 화면 UI」 ② 적 HP)`);
    v.sync({ x: 5, y: 12, hp: 900, maxHp: 1000, sp: 0, spMax: 0, flags: 0, anim: 0 }, 1);
    run(v, 0.1);
    assert.equal(shown(v), true, `${id} once hurt`);
  }
  for (const id of giants) {
    const v = make(id, 2, true);
    run(v, (ENEMIES[id].giantBoss.delay ?? 0) + 0.1);
    assert.deepEqual([v.lpBars.kind, shown(v)], ['giant', true], id);
  }
});

test('开天汽水瓶 / 遮天面包机: the HUD stands on the body (their `_uiMountPoint`), another enemy\'s on its point', (t) => {
  assert.deepEqual(ENEMIES.enemy_10146_nscola.uiPoint, [0, 0]);
  assert.deepEqual(ENEMIES.enemy_10147_nsbomb.uiPoint, [0, 0]);
  assert.equal(ENEMIES.enemy_1005_yokai.uiPoint, undefined, 'an empty `_uiMountPoint`: the unit\'s own transform');
  setPlaces({ enemy_10147_nsbomb: { face: [0, -0.2, -0.06], scale: 0.27, shadow: { at: [0, 0], sx: 0.06, sy: 0.06 } } });
  t.after(() => setPlaces(null));
  const v = enemy('enemy_10147_nsbomb');
  run(v, 0.5);
  const c = cam();
  assert.ok(v.hudPt !== v.screen, 'its own HUD point');
  const h = 1.2, at = c.project(5 + v.modelDX + v.faceDX, 12 + v.modelDY + h * SPINE_LIKE.cos, v.z + v.modelDZ + h * SPINE_LIKE.up);
  assert.ok(Math.abs(v.hudPt.x - at.x) < 1e-6 && Math.abs(v.hudPt.y - at.y) < 1e-6, `the body's origin: ${v.hudPt.y} vs ${at.y}`);
  assert.ok(Math.abs(v.hudPt.y - v.root.position.y) < 1e-6, 'where the body is drawn');
  assert.ok(Math.abs(v.hudPt.y - v.screen.y) > 0.05 * v.screen.s, `off the unit's point (${v.hudPt.y} vs ${v.screen.y})`);
  v.sync({ x: 5, y: 12, hp: 900, maxHp: 1000, sp: 0, spMax: 0, flags: 0, anim: 0 }, 1);
  run(v, 0.1);
  assert.equal(shown(v), true);
  const yokai = enemy('enemy_1005_yokai', 3);
  run(yokai, 0.1);
  assert.ok(yokai.hudPt === yokai.screen, 'the others on the unit\'s point');
});
