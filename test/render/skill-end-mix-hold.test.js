// test/render/skill-end-mix-hold.test.js — how a skill whose end is the skin's mix clip back to Idle closes (docs/rules/sim.md
// 「일반 공격 타이밍」 「스켈레톤에 없는 믹스 클립」; tools/assets/anim-keys.mjs `endMix` / `endHold` → render/spine.js
// setSkill / _skillEnd / _holdOnEnd / _endPlaying). 蕾缪安 (char_4193_lemuen) S1 ends on the strike of its last bullet: facing
// down, its swing Skill_Down_1_Loop has a mix row back to Idle whose clip (Skill_Down_1_End) the skeleton lacks, so the client
// plays nothing and the swing plays out at 1 and holds; facing right Skill_1_End then Idle; with an enemy left the Default attack
// plays at once over the End. Headless fake PIXI (test/render/fakepixi.js), the committed manifest.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakePixi } from './fakepixi.js';
import { keyRoles } from '../../tools/assets/anim-keys.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const assets = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8'));
const LEMUEN = 'char_4193_lemuen';

let fake, SpineActor;
before(async () => {
  fake = installFakePixi();
  ({ SpineActor } = await import('../../public/js/render/spine.js'));
});
after(() => fake.restore());

const run = (a, s, dt = 1 / 60) => { for (let t = 0; t < s - 1e-9; t += dt) a.update(dt); };
const track = (a) => a.spine.state.tracks[0];
/** 蕾缪安 with S1 equipped, facing down or right, its skill on and its last swing struck: returns the actor right after the off. */
function lastSwing(down) {
  const entry = assets.chars[LEMUEN].spine.front;
  const a = new SpineActor({ animations: Object.keys(entry.animations).map((name) => ({ name })) }, entry);
  a.downs = () => ({ face: down, deploy: false });
  a.setSkillIndex(0);
  a.setBase('idle');
  a.setSkill(true);
  run(a, 0.5);
  assert.ok(a.swing(0.0835), 'the swing starts');
  assert.equal(track(a).animation.name, down ? 'Skill_Down_1_Loop' : 'Skill_1_Loop', 'the S1 swing clip by facing');
  assert.equal(track(a).timeScale, 2, 'fitted to the wind-up');
  run(a, 0.0835);
  a.setSkill(false);
  return a;
}

test('the manifest: 蕾缪安 S1 holds its facing-down swing as it ends, and its Skill_1_End is the skin mix to Idle', () => {
  const s1 = assets.chars[LEMUEN].spine.front.anims.skills[0];
  assert.deepEqual(s1.endHold, ['Skill_Down_1_Loop'], 'docs/rules/sim.md 「스켈레톤에 없는 믹스 클립」: data/assets.json is stale — rebuild the roles');
  assert.equal(s1.endMix, 'Skill_1_End');
  assert.equal(assets.chars[LEMUEN].spine.back.anims.skills[0].endHold, undefined, 'the Back model has no facing-down clip');
});

test('anim-keys: a skill clip whose mix row back to Idle names a missing clip is an endHold; a mix end is endMix', () => {
  const durations = { Idle: 1, Attack: 1, Skill_1_Loop: 1, Skill_1_End: 1, Skill_Down_1_Loop: 1 };
  const op = {
    skin: { keys: {}, mix: [['Skill_1_Loop', 'Idle', 'Skill_1_End'], ['Skill_Down_1_Loop', 'Idle', 'Skill_Down_1_End']] },
    modes: [{ name: 'Default', pairs: {}, abilities: { 'Body/Attack': { key: 'Attack' } } },
      { name: 'S1', pairs: {}, abilities: { 'Body/Attack': { key: 'Skill_1_Loop', down: 'Skill_Down_1_Loop', dby: 'face' } } }],
    skills: [{ id: 'sk1', abilities: {}, mode: 1 }],
  };
  const s = keyRoles(op, durations).skills[0];
  assert.equal(s.end, 'Skill_1_End');
  assert.equal(s.endMix, 'Skill_1_End');
  assert.deepEqual(s.endHold, ['Skill_Down_1_Loop']);
  // the row's clip on the skeleton: nothing held
  const s2 = keyRoles(op, { ...durations, Skill_Down_1_End: 1 }).skills[0];
  assert.equal(s2.endHold, undefined);
});

test('蕾缪安 S1 ends facing down: the swing Skill_Down_1_Loop plays out at 1 and holds, no End, no Idle', () => {
  const a = lastSwing(true);
  assert.equal(track(a).animation.name, 'Skill_Down_1_Loop', 'no Skill_1_End (the client\'s PlayAnimation Idle fails on the row)');
  assert.equal(track(a).timeScale, 1, 'at the speed of the Idle asked for, not the swing\'s');
  assert.equal(track(a).loop, false);
  run(a, 4);
  assert.equal(track(a).animation.name, 'Skill_Down_1_Loop', 'held until the next clip');
  // an enemy comes: the next swing (the Default attack's first) plays over it
  assert.ok(a.swing(0.395, null, 1), 'a swing is not blocked');
  assert.equal(track(a).animation.name, 'Attack_Down_Begin');
});

test('蕾缪安 S1 ends facing right with no enemy left: Skill_1_End, then Idle', () => {
  const a = lastSwing(false);
  assert.equal(track(a).animation.name, 'Skill_1_End');
  run(a, 0.4);
  assert.equal(a.current, 'Idle');
});

test('蕾缪安 S1 ends with an enemy left: the next tick\'s swing plays the Default attack over the mix End', () => {
  const a = lastSwing(false);
  run(a, 1 / 30);
  assert.ok(a.swing(0.395, null, 1), 'the swing of the attack that goes on is not blocked by Skill_1_End (_endPlaying)');
  assert.equal(track(a).animation.name, 'Attack_Begin');
});
