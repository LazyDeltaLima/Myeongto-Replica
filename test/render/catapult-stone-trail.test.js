// test/render/catapult-stone-trail.test.js — a stone 自制投石机 throws at the tile of a target gone (fx 'enemyShot' `tx`, `ty`) is
// drawn flying there: the extracted trail on the playing layer (catapult-stone-fx.test.js has the events, the landing and the sounds).
import test from 'node:test';
import assert from 'node:assert/strict';
import { getData } from '../../server/data.js';
import { NO_DATA, withPlayingLayer } from '../helpers/fxDryLayer.js';

const KEY = 'enemy_10162_mnctpt', TRAIL = 'enemy_mnctpt_attack_trail';
const RULE = ' — docs/rules/sim.md 「自制投石机(사제 투석기) 일제 사격」';
const DEF = getData({ log: { info() {}, warn() {}, error() {}, debug() {} } }).enemies[KEY];

test('the stone thrown at a tile is drawn flying there', { skip: NO_DATA }, async () => {
  await withPlayingLayer(async ({ layer, unit, frame, loads, shown }) => {
    const views = new Map([[1, unit(1, 'enemy', KEY, 7)]]);
    layer.onEvent(['tick'], views);
    frame();
    await loads();
    layer.onEvent(['fx', 'enemyShot', 7, 0, { id: 1, tgt: null, key: 'projectile_enemy_mnctpt', move: 'PARACURVE', speed: 8, t: 0.5, tx: 3, ty: 0, burst: 1, spell: 0 }], views);
    await loads();
    frame(0.25);
    const at = () => shown().filter((s) => s.name === TRAIL);
    assert.equal(at().length, 1, `its trail${RULE}`);
    const x = at()[0].x;
    assert.ok(x > 3 && x < 7, `on its way: ${x}`);
    frame(0.2);
    assert.ok(at()[0].x < x && at()[0].x > 2.9, `nearer the tile: ${at()[0].x}`);
  }, { unitDef: () => DEF });
});
