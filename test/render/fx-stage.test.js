// test/render/fx-stage.test.js — the effect layer plays in node (render/fxgame.js `stage`, test/helpers/fxStage.js): the
// extracted prefabs load, step, move and end through the layer's own update(), on a stage that draws nothing.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NO_DATA, withPlayingLayer } from '../helpers/fxDryLayer.js';

const CAST = 'indigo_attack_01_start', TRAIL = 'indigo_attack_01_trail';
const pair = (unit) => {
  const op = unit(1, 'ally', 'char_469_indigo'), foe = unit(2, 'enemy', 'enemy_1007_slime', 3);
  Object.assign(op.info, { kind: 'op', spine: 'char_469_indigo' });
  return new Map([[1, op], [2, foe]]);
};
const SHOT = ['atk', 1, 2, 'arrow'];

test('an attack\'s cast effect plays on its unit and ends by itself; its shot\'s trail flies to the target and goes', { skip: NO_DATA }, () => withPlayingLayer(async ({ layer, unit, frame, loads, shown, stage }) => {
  const views = pair(unit), at = (name) => shown().find((e) => e.name === name);
  layer.onEvent(SHOT, views);   // (the first shot is the procedural one: its trail loads)
  await loads();
  frame(3);
  assert.deepEqual(shown(), [], 'the first attack\'s effects have ended');
  assert.ok(stage.canvases.under.renderer.draws > 0, 'the frames were drawn');
  layer.onEvent(SHOT, views);
  await loads();
  frame();
  assert.equal(at(CAST)?.x, 0, 'on the operator');
  views.get(1).x = 1;
  const xs = [];
  for (let n = 0; n < 4; n++) { xs.push(at(TRAIL)?.x); frame(); }
  assert.ok(xs.every((x, i) => x > (xs[i - 1] ?? 0) && x < 3), `on its way from 0 to 3: ${xs}`);
  assert.equal(at(CAST)?.x, 1, 'the cast effect goes with its unit');
  frame(0.3);
  assert.equal(at(TRAIL)?.x, 3, 'arrived');
  frame(3);
  assert.deepEqual(shown(), []);
  assert.equal(layer.stats().live, 0);
}));

test('clear() empties the stage; a lost context takes the layer down until the next prep asks for it', { skip: NO_DATA }, async () => {
  const warn0 = console.warn;
  console.warn = () => {};
  try {
    await withPlayingLayer(async ({ layer, unit, frame, loads, shown, stage }) => {
      const views = pair(unit);
      const shoot = async () => { layer.onEvent(SHOT, views); await loads(); frame(); };
      await shoot();
      assert.ok(shown().length > 0);
      layer.clear();
      assert.deepEqual(shown(), []);
      await shoot();
      stage.lose('over');
      assert.deepEqual([shown().length, layer.stats().loaded, layer.perfSkips().layer], [0, false, 'off']);
      await shoot();
      assert.equal(layer.stats().loaded, false, 'the procedural effects meanwhile');
      layer.prewarm();
      frame(1);   // (an attack's cast effect plays once in its gap)
      await shoot();
      assert.equal(layer.stats().loaded, true);
      assert.ok(shown().length > 0);
    });
  } finally { console.warn = warn0; }
});
