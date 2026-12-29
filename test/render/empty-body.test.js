// test/render/empty-body.test.js — units whose prefab draws no skeleton, drawn as the prefab has them (docs/rules/render.md
// 「규정 새 적 모델」): no model and no avatar diamond, their shadow the prefab's own and their bars as any unit's of their
// side. Which units those are is the data's `noModel` (tools/build-data.mjs: an enemy's `skeletons` [] — enemy_bindings.py —,
// a summon's attack_timing.py no_model), read here from the committed data the way the field view reads it (lookupDef):
// 规程's 淤困之茧 (enemy_9036_acweb — an EmptyAnimator, an enabled Shadow sprite: CN battle/enm_pfb_37.ab), 刺胄之弹
// (enemy_9016_acstmr — no Shadow node: EN battle/enm_pfb_28.ab), 予愿安洁莉娜's S3 marker (token_10071_aglna2_agairp).
// 盐坨子炮 (trap_196_cnnon) has none either: the 3D board draws its mesh. Another enemy with no model still shows the diamond.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { setPlaces } from '../../public/js/render/fxpoints.js';

const json = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const ENEMIES = { ...json('data/enemies.json'), ...json('data/seasons/act3autochess/enemies.json') };
const TOKENS = json('data/seasons/act3autochess/backups.json').tokens;

let fake, UnitView;
before(async () => {
  fake = installFakePixi();
  ({ UnitView } = await import('../../public/js/render/units.js'));
});
after(() => { fake.restore(); setPlaces(null); });

const cam = () => presetCamera('normal', { width: 1280, height: 720 });
const store = () => ({ picture: () => null, image: async () => null, hasBack: () => false, spineEntry: () => null, spine: { acquire: async () => null, release: () => {} } });
const lookupDef = (info) => (info.side === 'enemy' ? ENEMIES[info.defId] : TOKENS[info.defId]) ?? null;
const view = (defId, side = 'enemy', kind = 'enemy') => new UnitView(fakeViewCtx(fake.P, { assets: store(), cam, lookupDef }),
  { id: 9, side, kind, defId, spine: defId, tier: 1, x: 5, y: 10, maxHp: 1000, dir: side === 'enemy' ? undefined : 'RIGHT' });
let t = 0;
const frames = (v, n) => { for (let i = 0; i < n; i++) { t += 1 / 60; v.update(1 / 60, cam(), t); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const settled = async (v) => { frames(v, 2); await wait(450); frames(v, 30); };   // past PIC_WAIT_MS: a modelless view shows its diamond now

test('the data marks every unit whose prefab draws no skeleton: noModel (tools/build-data.mjs)', () => {
  const enemies = Object.keys(ENEMIES).filter((k) => ENEMIES[k].noModel).sort();
  assert.deepEqual(enemies, ['enemy_9016_acstmr', 'enemy_9036_acweb'], 'enemies.json noModel = enemy_bindings.py `skeletons` []');
  assert.equal(TOKENS.token_10071_aglna2_agairp.noModel, true, 'backups.json tokens noModel = attack_timing.py no_model');
});

test('淤困之茧: no model, no diamond — its shadow and HP bar kept', async () => {
  const v = view('enemy_9036_acweb');
  await settled(v);
  assert.equal(v.actor, null);
  assert.equal(v.fallback.visible, false, 'no avatar diamond');
  assert.ok(v.shadow.alpha > 0.4, `its shadow (${v.shadow.alpha})`);
  assert.equal(v.noHp, false, 'its HP bar as an enemy\'s (shown once damaged)');
});

test('刺胄之弹: no model, no diamond, no shadow — its HP bar kept (docs/rules/render.md 「규정 새 적 모델」)', async (tt) => {
  // EN battle/enm_pfb_28.ab enemy_9016_acstmr: EmptyAnimator, no Shadow node (places.json — model_place.py — `shadow` null),
  // a UIMountPoint, no `_alwaysHideHp` — what shows is its carrying projectile's trail (fxgame.js eshellRide)
  setPlaces({ enemy_9016_acstmr: { face: [0, 0, 0], scale: 0.27, graphic: [0, -0.2, -0.06], shadow: null } });
  tt.after(() => setPlaces(null));
  const v = view('enemy_9016_acstmr');
  await settled(v);
  assert.equal(v.fallback.visible, false, 'no avatar diamond');
  assert.equal(v.shadow.alpha, 0, 'no shadow');
  assert.equal(v.noHp, false, 'its HP bar kept');
});

test('予愿安洁莉娜\'s S3 marker: no model, no diamond, no shadow, no HP bar', async (tt) => {
  setPlaces({ token_10071_aglna2_agairp: { face: [0, -0.2, -0.06], scale: 0.27, shadow: null } });
  tt.after(() => setPlaces(null));
  const v = view('token_10071_aglna2_agairp', 'ally', 'token');
  await settled(v);
  assert.equal(v.fallback.visible, false, 'no avatar diamond');
  assert.equal(v.shadow.alpha, 0, 'no shadow');
  assert.ok(v.noHp && v.noSp, 'its `_alwaysHideHp` / `_alwaysHideSp` (the record\'s hideHp / hideSp, tools/build-data.mjs tokenBars)');
});

test('a summon\'s prefab that hides its HP bar: the record\'s hideHp, read by the view — no hand list (tools/build-data.mjs tokenBars)', () => {
  const all = { ...json('data/tokens.json'), ...json('data/backups.json').tokens, ...TOKENS };
  const hidden = Object.keys(all).filter((k) => all[k].hideHp).sort();
  // the prefabs' root Token `_alwaysHideHp` 1 (official client, 2026-12-16 — all 44 summon prefabs read)
  assert.deepEqual(hidden, ['token_10029_slent2_protrb', 'token_10031_swire2_gdtrap', 'token_10054_phatm2_encdool', 'token_10056_angel2_target',
    'token_10057_svash2_eagle1', 'token_10057_svash2_eagle2', 'token_10057_svash2_eagle3', 'token_10068_kalts2_mtship', 'token_10070_aphris_pc', 'token_10071_aglna2_agairp']);
  const v = new UnitView(fakeViewCtx(fake.P, { assets: store(), cam, lookupDef: (info) => all[info.defId] ?? null }),
    { id: 3, side: 'ally', kind: 'token', defId: 'token_10031_swire2_gdtrap', spine: 'token_10031_swire2_gdtrap', tier: 1, x: 5, y: 10, maxHp: 1000, dir: 'RIGHT' });
  assert.ok(v.noHp && !v.noSp, '香槟炸弹: no HP bar, its SP kept');
});

test('盐坨子炮: the board draws it — no diamond on the unit layer', async () => {
  const v = view('trap_196_cnnon', 'enemy', 'trap');
  await settled(v);
  assert.equal(v.fallback.visible, false);
});

test('another enemy with no model still shows the placeholder diamond', async () => {
  const v = view('enemy_1007_slime');
  await settled(v);
  assert.equal(v.fallback.visible, true);
});
