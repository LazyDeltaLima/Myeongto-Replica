// test/render/leizi2-current-fx.test.js — 司霆惊蛰 (char_1043_leizi2) S3's currents (docs/rules/fx.md 「선발 레이즈 더
// 썬더브링어·레싱·좌락」): projectile_char_leizi2_s3's one `_mainEffect` leizi2_skill_03_hit_trail_up, carried on the ground at
// the current's velocity. The sim sends 'pulse' { n, dx, dy, life } as each current starts and as it turns back — a rebound
// hangs on her take-off, which can come within its life — and the view moves the same effect on (fxgame.js driftPlay).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drifter } from '../../public/js/render/fxgame.js';
import { NO_DATA, withLayer } from '../helpers/fxDryLayer.js';
import { fxEvent } from '../helpers/fxEvent.js';

const TRAIL = 'leizi2_skill_03_hit_trail_up';
const count = (list, n) => list.filter((x) => x.split('@')[0] === n).length;

test('drifter: carried at its velocity from its start for its life, then still; `set` starts it again from a new point', () => {
  let now = 10;
  const a = drifter(() => now, 7, 10, -1, 0, 3.1);
  now = 11.5;
  assert.deepEqual([a.x, a.y, a.z], [5.5, 10, 0]);
  a.set(5.5, 10, 1, 0, 1.6);   // turned back as it would enter her tile
  now = 12;
  assert.deepEqual([a.x, a.y], [6, 10]);
  now = 20;
  assert.deepEqual([a.x, a.y], [7.1, 10], 'still once its life is over');
});

test('司霆惊蛰 S3: one trail per current — made as it starts, moved on (not made again) as it turns back', { skip: NO_DATA }, () => withLayer(async ({ layer, unit, take }) => {
  const views = new Map([[1, unit(1, 'ally', 'char_1043_leizi2', 5, 2)]]);
  const pulse = (n, x, dx, life) => fxEvent('pulse', { x, y: 10, id: 1, skill: 'leizi2:current', n, dx, dy: 0, life });
  layer.onEvent(pulse(1, 7, -1, 3.1), views);
  assert.equal(count(take(), TRAIL), 1, 'the left current starts');
  layer.onEvent(pulse(1, 5.5, 1, 1.6), views);
  assert.equal(count(take(), TRAIL), 0, 'its rebound moves the same trail');
  layer.onEvent(pulse(2, 7, 0, 3.1), views);
  assert.equal(count(take(), TRAIL), 1, 'another current: its own trail');
}));
