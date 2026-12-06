// test/render/close-channel-scale.test.js — a closing channel's end clip at the sim's later scale (the 'endScale' event, sim
// skills.js _closeEndClip: 歌蕾蒂娅 S3's FinalAttack when her attack time changes during it; docs/rules/sim.md
// 「글래디아 S3 끝 `FinalAttack`」, render.md 「스킬 끝 채널의 루프」): the begin clip and the loop keep the off event's scale,
// the end clip — pending or already playing — takes the new one.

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

test('a pending end clip takes the later scale: its length and speed, the row\'s end with it', () => {
  const a = actorOf();
  a.endScale = 1;
  a.endTailScale = 0;
  assert.equal(a._skillEnd(a.roles.skill), true);
  const t0 = a.clock;
  close(a.skillEndUntil - t0, HIT + PROJ + E, 'the row at scale 1');
  a.setEndScale(0.5);
  close(a.skillEndUntil - t0, HIT + PROJ + E * 0.5, 'the end clip at 0.5');
  const tail = a.endNext.at(-1);
  assert.equal(tail.n, 'S_End');
  close(tail.ts, 2, 'played twice as fast');
  close(a.endNext[0].d, HIT + PROJ - B, 'the loop keeps the cast\'s scale');
});

test('an end clip already playing keeps its progress at the later speed', () => {
  const a = actorOf();
  a.endScale = 0.5;
  a.endTailScale = 0;
  assert.equal(a._skillEnd(a.roles.skill), true);
  const t0 = a.clock;
  const until = t0 + HIT * 0.5 + PROJ + E * 0.5;
  close(a.skillEndUntil, until, 'the row at 0.5');
  // the end clip starts, a quarter of it played (in game s at 0.5)
  a.clock = until - E * 0.5;
  a.update(0);
  while (a.endNext.length) { a.clock = a.endNextAt; a.update(0); }
  assert.equal(a.current, 'S_End');
  a.clock = until - E * 0.5 * 0.75;
  a.setEndScale(1);
  close(a.skillEndUntil - a.clock, E * 0.75, 'three quarters of the clip left at speed 1');
  close(a.spine.state.tracks[0].timeScale, 1, 'the track at speed 1');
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
