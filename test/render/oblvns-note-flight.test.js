// test/render/oblvns-note-flight.test.js — 丰川祥子's notes in the view (fxgame.js noteFx / stepNotes): the sim says where a note is
// on the board (her muzzle, docs/rules/sim.md 「투사체의 출발·도착 점」), the view adds the height of that point of her model, once.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NO_DATA, withPlayingLayer } from '../helpers/fxDryLayer.js';
import { fxEvent } from '../helpers/fxEvent.js';

test('a note starts where the sim says at her muzzle\'s height, keeps it in free flight and comes in on its target\'s hit point', { skip: NO_DATA }, () => withPlayingLayer(async ({ layer, unit, frame, loads, shown }) => {
  const v = unit(1, 'ally', 'char_4182_oblvns');
  v.info.kind = 'op';
  const foe = unit(9, 'enemy', 'enemy_x', 3), views = new Map([[1, v], [9, foe]]);
  const note = (e, x, y, o = {}) => layer.onEvent(fxEvent('oblvnsNote', { x, y, id: 1, n: 7, m: 'base', a: 0, t: 9, e, ...o }), views);
  const trail = () => shown().find((s) => s.name === 'oblvns_attack_01_trail');
  note('born', 0.186, 0.216);
  await loads();
  frame();
  const a = trail();
  assert.ok(a, 'her note\'s trail plays');
  assert.ok(Math.abs(a.y - 0.216) < 0.01 && a.x >= 0.18, `at the sim's place (${a.x}, ${a.y})`);
  assert.ok(a.z > 0.1 && a.z < 0.7, `at a shot's height (no model is drawn here: SHOT_HEIGHT's launch), not twice it: ${a.z}`);
  frame(0.2);
  assert.ok(Math.abs(trail().z - a.z) < 1e-6, 'free flight: the same height');
  note('track', 0.7, 0.216);
  frame(3);
  const b = trail();
  assert.ok(Math.abs(b.x - foe.x) < 0.1, `comes in on the target and waits for the sim's hit (${b.x})`);
  frame(0.2);
  assert.ok(Math.abs(trail().x - b.x) < 1e-6, 'stays there');
  note('hit', b.x, b.y);
  await loads();
  frame();
  const hit = shown().find((s) => s.name === 'oblvns_attack_01_hit');
  assert.ok(hit && Math.hypot(hit.x - b.x, hit.y - b.y, hit.z - b.z) < 0.15, `its hit effect plays at the hit point, where the note came in, not at the feet: ${JSON.stringify(hit)} / ${JSON.stringify(b)}`);
}));
