// test/render/aphris-line.test.js — 谬因 (char_4229_aphris)'s bent lines (docs/rules/fx.md 「아프리사의 꺾이는 선」): the sim sends one
// 'bentLine' per spell of an attack and S2's whole line once and on every change of its path; the plan draws each with the
// line, start, turn and end prefabs of the ability's AphrisEffectEmitter.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kitOfficialPlan } from '../../public/js/render/fx/kitofficial.js';
import { NO_DATA, withLayer, withPlayingLayer } from '../helpers/fxDryLayer.js';
import { fxEvent } from '../helpers/fxEvent.js';

const plan = (o) => kitOfficialPlan('bentLine', { id: 1, ...o }, 'aphris')?.play.map((p) => [p.n, p.bend, p.life]);
const LINE = 'aphris_attack_01_line_01', START = 'aphris_attack_01_start_01', END = 'aphris_attack_line_point_01', TURN = 'token_aphris_pc_attack_01_buff_01';

test('the plan: a straight attack is level at her muzzle, a turn sets the fixed height, each spell draws its own stretch, a path that met itself ends at the fixed height', () => {
  assert.deepEqual(plan({ k: 'aphris:line', pts: [null, [9, 4]], end: 1 }),
    [[LINE, [null, [9, 4, null]], 'cast'], [START, [null], 'cast'], [END, [[9, 4, null]], 'cast']]);
  assert.deepEqual(plan({ k: 'aphris:line', pts: [null, [9, 4]], end: 1, blocked: 1 })[0], [LINE, [null, [9, 4, 0.65]], 'cast']);
  assert.deepEqual(plan({ k: 'aphris:line', pts: [null, [7, 4]] }), [[LINE, [null, [7, 4, 0.65]], 'cast'], [START, [null], 'cast']]);
  assert.deepEqual(plan({ k: 'aphris:line', pts: [[7, 4], [7, 8]], end: 1 }),
    [[LINE, [[7, 4, 0.65], [7, 8, 0.65]], 'cast'], [TURN, [[7, 4, 0.65]], 'cast'], [END, [[7, 8, 0.65]], 'cast']]);
});

test('the plan: S2 keeps one line through every turn, 1000 tiles past the map unless the path met itself', () => {
  const p = plan({ k: 'aphris:line2', pts: [null, [7, 4], [7, 9]], end: 1, far: [0, 1] });
  assert.deepEqual(p.map((x) => x[0]), ['aphris_skill_02_line_01', 'aphris_skill_02_start_01', 'token_aphris_pc_skill_02_buff_01']);
  assert.deepEqual(p[0][1], [null, [7, 4, 0.65], [7, 1009, 0.65]]);
  assert.ok(p.every((x) => x[2] === 'skill'));
});

test('S3: the charge effect for the charge, its closing one and the skill\'s look as it ends', () => {
  const k = (o) => kitOfficialPlan('kitHit', { id: 1, ...o }, 'aphris')?.play;
  assert.deepEqual(k({ k: 'aphris:s3charge', t: 3 }), [{ n: 'aphris_skill_03_charge_01', on: 'op', life: 3 }]);
  assert.deepEqual(k({ k: 'aphris:s3on' }).map((p) => [p.n, p.life]), [['aphris_skill_03_charge_01_end', 'once'], ['aphris_skill_03_buff_01', 'skill']]);
});

test('on the effect layer: each event makes its effects; a later S2 line of the same turns moves the ones it has, one with fewer turns ends the rest', { skip: NO_DATA }, () => withLayer(async ({ layer, unit, take }) => {
  const views = new Map([[1, unit(1, 'ally', 'char_4229_aphris', 5, 4)]]);
  const names = () => take().map((x) => x.split('@')[0]).sort();
  layer.onEvent(fxEvent('bentLine', { x: 5, y: 4, id: 1, k: 'aphris:line', pts: [[7, 4], [7, 8]], end: 1 }), views);
  assert.deepEqual(names(), [LINE, END, TURN].sort());
  const beam = (pts) => { layer.onEvent(fxEvent('bentLine', { x: 5, y: 4, id: 1, k: 'aphris:line2', pts, end: 1, far: [1, 0] }), views); return names(); };
  assert.equal(beam([null, [7, 4], [7, 9]]).length, 3);
  assert.deepEqual(beam([null, [8, 4], [8, 9]]), [], 'moved, not made again');
  assert.deepEqual(beam([null, [9, 4]]), [], 'the turn finishes');
  assert.deepEqual(beam([null, [8, 4], [8, 9]]), ['token_aphris_pc_skill_02_buff_01'], 'a turn again');
}));

test('on the real prefabs: the line of an attack ends with it', { skip: NO_DATA }, () => withPlayingLayer(async ({ layer, unit, frame, loads, shown }) => {
  const views = new Map([[1, unit(1, 'ally', 'char_4229_aphris', 5, 4)]]);
  const on = (re) => shown().filter((i) => re.test(i.def?.name ?? i.name)).length;
  layer.onEvent(fxEvent('bentLine', { x: 5, y: 4, id: 1, k: 'aphris:line', pts: [null, [9, 4]], end: 1 }), views);
  await loads();
  frame(0.2, views);
  assert.ok(on(/attack_01_line|attack_line_point/) >= 2, 'the line and its end point play');
  frame(1.2, views); frame(0.1, views);
  assert.equal(on(/attack_01_line|attack_line_point/), 0, 'the looping end point too');
}));
