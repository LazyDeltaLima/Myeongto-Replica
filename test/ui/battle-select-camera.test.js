// The battle camera of a selected operator (docs/rules/ui.md 「전투 중 고른 오퍼레이터의 카메라」): 规程 moves over its tile,
// 盟约 takes the side camera where it stands — gameLogic battleSelectedTile / battleCamera, the season switches, and where
// render/projection.js then stands, against the official screenshots.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { battleCamera, battleSelectedTile } from '../../public/js/ui/gameLogic.js';
import { layerCamera } from '../../public/js/battle/observe.js';
import { CAMERA_PRESETS, presetCamera, stageCameraConfig } from '../../public/js/render/projection.js';
import { seasonFeature } from '../../shared/seasons.js';
import { getData } from '../../server/data.js';

const quiet = { warn() {}, error() {}, info() {} };
const VIEW = { width: 1920, height: 1080 };

describe('the tile of the selected unit', () => {
  const op = { side: 'ally', kind: 'op' };
  test('an operator or a summon on the field, at its snapshot tile', () => {
    assert.deepEqual(battleSelectedTile({ unit: op, snap: [7, 5, 9, 800, 1000] }), { row: 9, col: 5 });
    assert.deepEqual(battleSelectedTile({ unit: { side: 'ally', kind: 'token' }, snap: [7, 12, 11, 1, 10] }), { row: 11, col: 12 });
  });
  test('none: an enemy, a walking ally, a device, a unit knocked out or gone from the snapshots', () => {
    const snap = [7, 5, 9, 800, 1000];
    assert.equal(battleSelectedTile({ unit: { side: 'enemy', kind: 'enemy' }, snap }), null);
    assert.equal(battleSelectedTile({ unit: { ...op, walks: true }, snap }), null);
    assert.equal(battleSelectedTile({ unit: { side: 'ally', kind: 'device' }, snap }), null);
    assert.equal(battleSelectedTile({ unit: op, snap: [7, 5, 9, 0, 1000] }), null);
    assert.equal(battleSelectedTile({ unit: op, snap: undefined }), null);
    assert.equal(battleSelectedTile(null), null);
  });
});

const MOVES = { moves: true, tilt: false }, TILTS = { moves: false, tilt: true };

describe('the camera request of 规程', () => {
  const rect = { ...CAMERA_PRESETS.normal.rect };
  const cur = { kind: 'normal', opts: { rect, side: 'L' } };
  test('over the tile, on to another one, and back to the camera it left; nothing when it already stands there', () => {
    const on = battleCamera(cur, { row: 9, col: 5 }, MOVES);
    assert.deepEqual(on, { kind: 'normal', opts: { rect, side: 'L', at: { row: 9, col: 5 } } });
    assert.equal(battleCamera(on, { row: 9, col: 5 }, MOVES), null);
    assert.deepEqual(battleCamera(on, { row: 11, col: 7 }, MOVES)?.opts.at, { row: 11, col: 7 });
    assert.deepEqual(battleCamera(on, null, MOVES), cur);
    assert.equal(battleCamera(cur, null, MOVES), null);
  });
  test('a half chosen with ‹ › stays the camera it returns to', () => {
    const opts = layerCamera({ kind: 'unite', rect: { r0: 9, r1: 12, c0: 0, c1: 20 } }, 'R', 'L');
    const on = battleCamera({ kind: 'unite', opts }, { row: 11, col: 12 }, MOVES);
    assert.equal(on?.opts.half, true);
    assert.deepEqual(battleCamera(/** @type {{ kind: string, opts: object }} */ (on), null, MOVES), { kind: 'unite', opts });
  });
});

describe('the camera request of 盟约', () => {
  const rect = { ...CAMERA_PRESETS.normal.rect };
  const cur = { kind: 'normal', opts: { rect, side: 'L' } };
  test('the side camera where it stands: no move for another unit, back when the card closes or the unit falls', () => {
    const on = battleCamera(cur, { row: 9, col: 5 }, TILTS);
    assert.deepEqual(on, { kind: 'normal', opts: { rect, side: 'L', sideBy: true } });
    assert.equal(battleCamera(on, { row: 11, col: 7 }, TILTS), null);
    const fallen = battleSelectedTile({ unit: { side: 'ally', kind: 'op' }, snap: [7, 5, 9, 0, 1000] });
    assert.deepEqual(battleCamera(on, fallen, TILTS), cur);
    assert.equal(battleCamera(cur, null, TILTS), null);
  });
  test('the setting 关闭: it stands still', () => assert.equal(battleCamera(cur, { row: 9, col: 5 }, { moves: false, tilt: false }), null));
  for (const [kind, r] of /** @type {const} */ ([['unite', { r0: 9, r1: 12, c0: 0, c1: 20 }], ['boss', { r0: 0, r1: 5, c0: 0, c1: 20 }]])) {
    test(`${kind}: the unit of the half on screen, 全景 counting as the left one`, () => {
      const field = { kind, rect: r, sides: { a: 'L', b: 'R' }, players: ['a', 'b'] };
      const tilted = (layer, col) => !!battleCamera({ kind, opts: layerCamera(field, layer, 'L') }, { row: r.r0 + 1, col }, TILTS);
      assert.deepEqual(['L', 'ALL', 'R'].map((l) => [tilted(l, 10), tilted(l, 11)]), [[true, false], [true, false], [false, true]]);
    });
  }
});

test('规程 moves the battle camera, 盟约 has the side camera', () => {
  assert.equal(seasonFeature('act3autochess', 'selectMovesBattleCamera'), true);
  assert.equal(seasonFeature('act3autochess', 'noSideCamera'), true);
  for (const s of ['act2autochess', 'act1autochess', undefined]) {
    assert.equal(seasonFeature(s, 'selectMovesBattleCamera'), false);
    assert.equal(seasonFeature(s, 'noSideCamera'), false);
  }
});

test('盟约 act2 m02: the camera of the official screenshot — left_battle with the side camera, not over the selected tile', () => {
  const stages = getData({ log: quiet, season: 'act2autochess' }).stages;
  const s2 = Array.isArray(stages) ? stages.find((s) => s.id === 'act2autochess_m02') : stages.act2autochess_m02;
  const rect = { ...CAMERA_PRESETS.normal.rect };
  const cam = presetCamera('normal', VIEW, { ...battleCamera({ kind: 'normal', opts: { rect, side: 'L' } }, { row: 9, col: 5 }, TILTS)?.opts, config: stageCameraConfig(s2) });
  assert.equal(cam.yaw, -10);
  // the selected operator's tile there, from the camera fitted to the screenshot (476 matches, 0.7 px rms)
  const p = cam.project(5, 9, 0);
  assert.ok(Math.abs(p.x - 964.7) < 0.5 && Math.abs(p.y - 803.6) < 0.5, `(${p.x}, ${p.y})`);
});

test('规程 m05: the camera of the official screenshot — straight over (row 9, col 5), no turn, at the battle camera\'s height', () => {
  const stages = getData({ log: quiet, season: 'act3autochess' }).stages;
  const s5 = Array.isArray(stages) ? stages.find((s) => s.id === 'act3autochess_m05') : stages.act3autochess_m05;
  const cam = (at) => presetCamera('normal', VIEW, { rect: { ...CAMERA_PRESETS.normal.rect }, side: 'L', config: stageCameraConfig(s5), at });
  const base = cam(null).position(), sel = cam({ row: 9, col: 5 });
  assert.ok(Math.abs(sel.position().z - base.z) < 1e-9, 'the height stays');
  assert.equal(sel.yaw, 0);
  // the tile of the official screenshot: (960, 606.03) on the ground plane the units stand on
  const p = sel.project(5, 9, 0);
  assert.ok(Math.abs(p.x - 960) < 0.5 && Math.abs(p.y - 606.03) < 0.5, `(${p.x}, ${p.y})`);
});
