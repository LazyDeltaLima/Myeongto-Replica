// A selected operator moves 规程's battle camera over its tile (docs/rules/ui.md 「전투 중 고른 오퍼레이터 위로 가는 카메라」):
// gameLogic battleSelectedTile / battleCamera, the season switch, and where render/projection.js then stands.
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

describe('the camera request', () => {
  const rect = { ...CAMERA_PRESETS.normal.rect };
  const cur = { kind: 'normal', opts: { rect, side: 'L' } };
  test('over the tile, on to another one, and back to the camera it left; nothing when it already stands there', () => {
    const on = battleCamera(cur, { row: 9, col: 5 });
    assert.deepEqual(on, { kind: 'normal', opts: { rect, side: 'L', at: { row: 9, col: 5 } } });
    assert.equal(battleCamera(on, { row: 9, col: 5 }), null);
    assert.deepEqual(battleCamera(on, { row: 11, col: 7 })?.opts.at, { row: 11, col: 7 });
    assert.deepEqual(battleCamera(on, null), cur);
    assert.equal(battleCamera(cur, null), null);
  });
  test('a half chosen with ‹ › stays the camera it returns to', () => {
    const opts = layerCamera({ kind: 'unite', rect: { r0: 9, r1: 12, c0: 0, c1: 20 } }, 'R', 'L');
    const on = battleCamera({ kind: 'unite', opts }, { row: 11, col: 12 });
    assert.equal(on?.opts.half, true);
    assert.deepEqual(battleCamera(/** @type {{ kind: string, opts: object }} */ (on), null), { kind: 'unite', opts });
  });
});

test('only 规程 moves the battle camera; the 盟约 one stands still', () => {
  assert.equal(seasonFeature('act3autochess', 'selectMovesBattleCamera'), true);
  assert.equal(seasonFeature('act2autochess', 'selectMovesBattleCamera'), false);
  assert.equal(seasonFeature(undefined, 'selectMovesBattleCamera'), false);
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
