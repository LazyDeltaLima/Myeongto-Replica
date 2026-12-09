// test/render/op-skill-key-speed.test.js — an operator's key table (`_animations`) gives each key a playback `speed`
// (docs/rules/render.md 「적 키 표의 재생 배율」 오퍼레이터). The sim times 클리프하트(char_173_slchan) S1·S2's channel
// `Skill_Begin` / `Skill_End` and 안드레아나(char_218_cuttle) S2's begin `Skill2_Begin` at 2 since 2026-12-07, but the view
// played those clips at 1 until 2026-12-10: the client's `SpineAnimator.PlayAnimation` plays a key's clip at the speed asked ×
// the row's speed. tools/assets/anim-keys.mjs puts the speeds of a skill role's begin / end clips on the role (`speeds`
// { clip: speed }), render/spine.js setSkill / _skillEnd play them at it. The attack swings at a key speed (수르트 S3, 스즈란 S2)
// are the sim's swing already (render/spine.js swing fits the OnAttack frame to the sim's strike).
// Run: node --test test/render/op-skill-key-speed.test.js

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { installFakePixi } from './fakepixi.js';

const read = (rel) => JSON.parse(fs.readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8'));
const TIMING = read('tools/assets/local-attack-timing.json').ops;
const CHARS = read('data/assets.json').chars;
const WHY = 'an operator key table\'s playback speed (local-attack-timing.json ops `animSpeed`, .cache/anim-keys.json `skin.speed`) '
  + 'must reach the skill roles that open / close with its clip (data/assets.json anims skills[i] `speeds`: '
  + '`node tools/fetch-assets.mjs --offline`; skin models: tools/fetch-skin-models.mjs) — docs/rules/render.md 「적 키 표의 재생 배율」';

let fake, SpineActor;
before(async () => {
  fake = installFakePixi();
  ({ SpineActor } = await import('../../public/js/render/spine.js'));
});
after(() => fake.restore());

test('every operator key-table speed whose clip opens or closes a skill role is on that role — both models of every operator', () => {
  const bad = [], seen = new Map();
  for (const [charId, row] of Object.entries(TIMING)) {
    for (const [key, { clip, speed }] of Object.entries(row?.animSpeed ?? {})) {
      for (const side of ['front', 'back']) {
        const skills = CHARS[charId]?.spine?.[side]?.anims?.skills ?? {};
        for (const [i, r] of Object.entries(skills)) {
          const opens = [r.begin, r.end, r.beginDown, r.endDown].flat().includes(clip);
          if (!opens) continue;
          if (r.speeds?.[clip] !== speed) bad.push(`${charId} ${side} skill ${i}: ${key} (${clip}) ×${speed}, role speeds ${JSON.stringify(r.speeds)}`);
          else seen.set(`${charId} ${key}`, speed);
        }
      }
    }
  }
  assert.deepEqual(bad, [], `${WHY}\n${bad.join('\n')}`);
  // the cases that played at 1 until 2026-12-10 (the sweep really ran over them)
  assert.equal(seen.get('char_173_slchan Skill_Begin'), 2, '클리프하트 Skill_Start');
  assert.equal(seen.get('char_173_slchan Skill_End'), 2, '클리프하트 Skill_End');
  assert.equal(seen.get('char_218_cuttle Skill2_Begin'), 2, '안드레아나 Skill2_Begin');
});

/** An actor of a real operator's Front model with skill `i` equipped. */
function actor(charId, i) {
  const entry = CHARS[charId].spine.front;
  const a = new SpineActor({ animations: Object.keys(entry.animations).map((name) => ({ name })) }, entry);
  a.setSkillIndex(i);
  return a;
}
/** Advance the actor to its clock `t` (s since it was made) in frames of 1/120 s. */
const until = (a, t) => { while (a.clock < t - 1e-9) a.update(Math.min(1 / 120, t - a.clock)); };
const ts = (a) => a.spine.state.tracks[0]?.timeScale;

test('클리프하트 S2: the channel plays Skill_Start at 2 out past the off at its strike, then Skill_End at 2 — 1.1 s, the sim\'s cast', () => {
  const a = actor('char_173_slchan', 1);
  a.setSkill(true);
  assert.equal(a.current, 'Skill_Start');
  assert.equal(ts(a), 2, `${WHY}: the begin at its key speed`);
  // the sim's 'skill' off comes at the strike (skills.js _instantStrike): the begin's OnAttack frame 1.167 ÷ 2
  until(a, 0.584);
  a.setSkill(false);
  assert.equal(a.current, 'Skill_Start', 'the begin is not cut at its strike');
  until(a, 0.71);   // past the begin's 0.7 s
  assert.equal(a.current, 'Skill_End', 'then the end');
  assert.equal(ts(a), 2, 'the end at its key speed');
  until(a, 1.09);
  assert.equal(a.mode, 'skillEnd', 'the end lasts 0.8 ÷ 2');
  until(a, 1.11);
  assert.equal(a.mode, 'base');
  assert.equal(a.current, 'Idle');
});

test('안드레아나 S2: Skill2_Begin plays at 2 for 0.334 s, then her skill idle', () => {
  const a = actor('char_218_cuttle', 1);
  const queued = [];
  const add = a.spine.state.addAnimation;
  a.spine.state.addAnimation = (i, name, loop) => { queued.push(name); return add(i, name, loop); };
  a.setSkill(true);
  assert.equal(a.current, 'Skill2_Begin');
  assert.deepEqual(queued, ['Skill2_Idle'], 'her skill idle after the begin');
  assert.equal(ts(a), 2, `${WHY}: the begin at its key speed`);
  assert.ok(Math.abs(a.skillBeginUntil - a.clock - 0.667 / 2) < 0.002, `begin window ${a.skillBeginUntil - a.clock}`);
  until(a, 0.32);
  assert.equal(a.mode, 'skillBegin');
  until(a, 0.34);
  assert.equal(a.mode, 'base', 'the begin is over at 0.334 s');
});
