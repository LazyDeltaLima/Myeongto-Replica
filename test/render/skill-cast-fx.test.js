// test/render/skill-cast-fx.test.js — a skill ability's loop cast effects (modes.json skills[i].castLoop / close) last from
// their `_startEvent` to their `_endEvent` of the cast the sim's 'skill' event times, not their prefab's length from the
// skill's start. docs/rules/fx.md 「스킬 시전 이펙트의 시작과 끝」.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withPlayingLayer, NO_DATA } from '../helpers/fxDryLayer.js';

const RULE = ' (docs/rules/fx.md 「스킬 시전 이펙트의 시작과 끝」)';
/** An operator's view, its skill `skill` (1-based) equipped. */
const opView = (charId, skill) => ({ id: 1, x: 2, y: 2, z: 0, alive: true, facing: 1, info: { id: 1, side: 'ally', kind: 'op', defId: charId, spine: charId, skillIndex: skill - 1 } });
/** Run `run` with the layer playing `charId`'s effects: has(name), ev(event), frame, loads. */
const withOp = (charId, skill, run, more = {}) => withPlayingLayer(async ({ layer, frame, loads, shown }) => {
  const v = Object.assign(opView(charId, skill), more);
  const views = new Map([[1, v]]);
  /** One tick's events, then a frame. */
  const tick = async (...es) => { for (const e of es) layer.onEvent(e, views); await loads(); frame(); await loads(); };
  const ev = (...e) => tick(e);
  await ev('deploy', 1);
  const has = (n) => shown().some((s) => s.name === n);
  await run({ v, ev, tick, has, frame, loads });
});

test('歌蕾蒂娅 S1: her rope effects start at the throw and stay until the harpoon is gone, longer than their prefab', { skip: NO_DATA }, () => withOp('char_474_glady', 1, async ({ ev, tick, has, frame, loads }) => {
  await tick(['skill', 1, 1, null, [0.333, 1.8, 1]], ['swing', 1, 0.333, 'none', 0]);   // (the cast's own swing)
  assert.ok(has('glady_skill_01_start'), 'the start effect with the cast');
  assert.ok(!has('glady_skill_01_buff'), `not before the strike (ON_SPELL_ON)${RULE}`);
  frame(0.35); await loads(); frame();
  await ev('skill', 1, 0);   // an instant skill's off comes at its strike
  assert.ok(has('glady_skill_01_buff') && has('glady_skill_01_buff_02'), 'from the strike on');
  frame(5);
  assert.ok(has('glady_skill_01_buff') && has('glady_skill_01_buff_02'), `still held: the harpoon is out${RULE}`);
  await ev('endScale', 1, 1, 1.1);
  frame(0.7);
  assert.ok(!has('glady_skill_01_buff') && !has('glady_skill_01_buff_02'), 'gone as it is (ON_ATTACK_FINISH), before the end clip has played');
}));

test('乌尔比安 S1: the range effect lasts until the end clip of his anchor\'s cast has played', { skip: NO_DATA }, () => withOp('char_4145_ulpia', 1, async ({ ev, has, frame }) => {
  const N = 'ulpia_skill_01_range_01';
  await ev('skill', 1, 1, null, [0.767, 2, 1]);
  frame(5);
  assert.ok(has(N), `held while the anchor is out${RULE}`);
  await ev('skill', 1, 0, null, 0.8);
  frame(0.6);
  assert.ok(has(N), 'the end clip still plays');
  frame(0.9);
  assert.ok(!has(N), 'over with the cast');
  // a stun cuts the cast: its off event has no time left
  await ev('skill', 1, 1, null, [0.767, 2, 1]);
  frame(0.3);
  await ev('skill', 1, 0, null, 0);
  frame(0.6);
  assert.ok(!has(N), 'cut with the cast');
}));

test('a cast shorter than its loop effect\'s prefab ends it', { skip: NO_DATA }, () => withOp('char_4166_varkis', 1, async ({ ev, has, frame }) => {
  const N = 'varkis_skill_01_start_01';   // a looping 2.9 s prefab, `finish` 0.5
  await ev('skill', 1, 1, null, [0.3, 1]);
  frame(0.3);
  await ev('skill', 1, 0);
  frame(0.4);
  assert.ok(has(N), 'its cast still runs');
  frame(1);
  assert.ok(!has(N), `over with the cast, not its prefab${RULE}`);
  // no time sent: the prefab's length
  await ev('skill', 1, 1);
  frame(2);
  assert.ok(has(N), 'an unknown cast leaves the prefab its length');
}));

test('歌蕾蒂娅 S3: the effects of its closing FinalAttack come as the skill ends, not as it starts', { skip: NO_DATA }, () => withOp('char_474_glady', 3, async ({ ev, has, frame, loads }) => {
  await ev('skill', 1, 1, null, [0.367, 0.5]);
  frame(0.6);
  assert.ok(!has('glady_skill_03_start') && !has('glady_skill_01_buff'), `none at its start${RULE}`);
  await ev('skill', 1, 0, null, [0.367]);
  assert.ok(has('glady_skill_03_start'), 'as the channel is cast');
  assert.ok(!has('glady_skill_01_buff'), 'the rope effect waits for its strike');
  frame(0.4); await loads(); frame(4);
  assert.ok(has('glady_skill_01_buff'), 'held until her net is back');
  await ev('endScale', 1, 1, 0.5);
  frame(1.2);
  assert.ok(!has('glady_skill_01_buff'), 'over with its end clip');
}));

test('望 S3: her SpawnAnim effect plays at a BuildStone\'s throw, for its clip, not again while it casts', { skip: NO_DATA }, () => {
  const N = 'wang_attack_01_start';
  return withOp('char_2027_wang', 3, async ({ ev, has, frame }) => {
    await ev('skill', 1, 1, null, [0.25, 0.25]);
    await ev('fx', 'wangThrow', 3, 2, { id: 1, r: 2, c: 3 });
    frame(0.3);   // (its FxDelay, 0.2 s)
    assert.ok(!has(N), 'not at InstantSpawn\'s');
    await ev('fx', 'wangThrow', 3, 2, { id: 1, r: 2, c: 3, anim: 1 });
    frame(0.3);
    assert.ok(has(N), `at a BuildStone's${RULE}`);
    await ev('fx', 'wangThrow', 3, 2, { id: 1, r: 2, c: 3, anim: 1 });
    frame(1.5);
    assert.ok(!has(N), 'one cast, over with its clip');
  }, { actor: { dur: (n) => (n === 'Skill_3_Attack_A' ? 1 : 0) } });
});
