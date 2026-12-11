// test/render/close-channel-scale.test.js — a closing channel's loop and end clip by the sim's 'endScale' event (sim linkcast.js:
// 歌蕾蒂娅 S3's FinalAttack, as its 捕网 is gone; docs/rules/sim.md 「글래디아 S3 끝 `FinalAttack`」, render.md 「스킬 끝 채널의
// 루프」): the begin clip keeps the off event's scale, the loop plays until the event, the end clip takes the event's scale.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { installFakePixi } from './fakepixi.js';

let fake, SpineActor;
before(async () => {
  fake = installFakePixi();
  ({ SpineActor } = await import('../../public/js/render/spine.js'));
});
after(() => fake.restore());

const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} ≈ ${b}`);
const B = 0.633, L = 1.333, E = 1.167, HIT = 0.367, PROJ = 1.3;
const actorOf = () => {
  const skill = { begin: null, loop: 'S_Loop', end: ['S_Begin', 'S_Mid', 'S_End'], idle: null, endProj: PROJ };
  const entry = {
    anims: { idle: 'Idle', deploy: null, attack: { begin: null, loop: 'Attack', end: null }, skill: { ...skill, index: 0 }, skills: { 0: { ...skill, index: 0 } }, die: null, move: null, stun: null },
    animations: { Idle: 1, Attack: 1, S_Loop: 1, S_Begin: B, S_Mid: L, S_End: E }, events: [], hits: { S_Begin: [HIT] },
  };
  const a = new SpineActor({ animations: Object.keys(entry.animations).map((name) => ({ name })) }, entry);
  a.setBase('idle');
  a.downs = () => ({ face: false, deploy: false });
  return a;
};

test('the loop plays until the event, then the end clip at its scale', () => {
  const a = actorOf();
  a.endScale = 1;
  a.endTailScale = 0;
  assert.equal(a._skillEnd(a.roles.skill), true);
  const t0 = a.clock;
  a.clock = t0 + B + 0.01;
  a.update(0);
  assert.equal(a.current, 'S_Mid', 'the loop');
  a.clock = t0 + HIT + PROJ + 0.1;
  a.update(0);
  assert.equal(a.current, 'S_Mid', 'past the projectile\'s life: the sim says when');
  a.setEndScale(0.5);
  close(a.skillEndUntil - a.clock, E * 0.5, 'the end clip at 0.5');
  a.update(0);
  assert.equal(a.current, 'S_End');
  close(a.spine.state.tracks[0].timeScale, 2, 'played twice as fast');
});

test('the end of the Skill state cuts the end clip (`rest`)', () => {
  const a = actorOf();
  a.endScale = 1;
  a.endTailScale = 0;
  assert.equal(a._skillEnd(a.roles.skill), true);
  a.clock += B + 0.01;
  a.update(0);
  a.setEndScale(1, 1);
  a.update(0);
  assert.equal(a.current, 'S_End');
  a.clock += 1.01;
  a.update(0);
  assert.equal(a.current, 'Idle');
});

test('an end clip of its own (no closing channel: 死芒 S2\'s Skill_2_End) is cut at `rest` too', () => {
  const a = actorOf();
  assert.equal(a._skillEnd({ end: 'S_End' }), true);
  a.setEndScale(1, 0.333);
  a.clock += 0.3;
  a.update(0);
  assert.equal(a.current, 'S_End');
  a.clock += 0.05;
  a.update(0);
  assert.equal(a.current, 'Idle');
});

test('an event inside the begin clip (a net that holds nobody): the end clip follows it with no loop', () => {
  const a = actorOf();
  a.endScale = 1;
  a.endTailScale = 0;
  assert.equal(a._skillEnd(a.roles.skill), true);
  const t0 = a.clock;
  a.clock = t0 + HIT + 0.05;
  a.setEndScale(1);
  a.update(0);
  assert.equal(a.current, 'S_Begin', 'the begin clip plays out');
  close(a.skillEndUntil - t0, B + E, 'the begin and the end clip');
  a.clock = t0 + B + 0.01;
  a.update(0);
  assert.equal(a.current, 'S_End');
});

test('a cut cast (0) leaves the row; a lost event ends the loop by itself, and a late one keeps the end clip\'s progress', () => {
  const a = actorOf();
  a.endScale = 1;
  a.endTailScale = 0;
  assert.equal(a._skillEnd(a.roles.skill), true);
  a.setEndScale(0);
  assert.equal(a.mode, 'base');
  const f = actorOf();
  f.endScale = 0.5;
  f.endTailScale = 0;
  assert.equal(f._skillEnd(f.roles.skill), true);
  const t0 = f.clock, start = f.skillEndUntil - E * 0.5;
  assert.ok(start - t0 > HIT * 0.5 + PROJ && start - t0 < HIT * 0.5 + PROJ + 1, `the loop's bound: ${start - t0}`);
  f.clock = start;
  while (f.endNext.length) { f.clock = f.endNextAt; f.update(0); }
  assert.equal(f.current, 'S_End');
  f.clock = start + E * 0.5 * 0.25;
  f.setEndScale(1);
  close(f.skillEndUntil - f.clock, E * 0.75, 'three quarters of the clip left at speed 1');
  close(f.spine.state.tracks[0].timeScale, 1, 'the track at speed 1');
});

test('an off event resets the later scale, and an end clip planned after the event takes it', () => {
  const a = actorOf();
  a.setEndScale(0.5);
  a.endScale = 1;
  assert.equal(a._skillEnd(a.roles.skill), true);
  close(a.endNext.at(-1).ts, 2, 'planned at the later scale');
  a.setSkill(true);
  a.setSkill(false, null, 1);
  assert.equal(a.endTailScale, 0, 'cleared by the off event');
});
