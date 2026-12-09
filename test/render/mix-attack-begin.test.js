// The skin's mix clips around a spell of attacks (chararts SpineAnimator `_mixSettings`): the official client's
// SpineAnimator.PlayAnimation → TryApplyCustomMixAnimSettings plays the row's clip, then queues the asked one, when the clip
// playing now is the row's source — 澄闪 (char_377_gdglow) Idle → Attack via Attack_Start, Attack → Idle via Attack_End, and in
// her S1 mode Skill_Idle → Skill_Attack via Skill_Start, back via Skill_End (docs/rules/render.md 「Spine 클립 커버리지」 I).
// tools/assets/anim-keys.mjs gives them as the roles' `attackBegin` / `end` / `attackEnd`; render/spine.js plays the begin on a
// swing from rest and the end as the attacks stop. Real manifest entries, headless fake PIXI like attack-alts.test.js.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakePixi } from './fakepixi.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const assets = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8'));

let fake, SpineActor;
before(async () => {
  fake = installFakePixi();
  ({ SpineActor } = await import('../../public/js/render/spine.js'));
});
after(() => fake.restore());

/** An actor of `charId` whose played (`set`) and queued (`add`) clips are logged. */
function actor(charId, skillIndex = null, dir = 'front') {
  const entry = assets.chars[charId].spine[dir];
  const a = new SpineActor({ animations: Object.keys(entry.animations).map((name) => ({ name })) }, entry);
  if (skillIndex != null) a.setSkillIndex(skillIndex);
  const log = [];
  const st = a.spine.state;
  const set = st.setAnimation, add = st.addAnimation;
  st.setAnimation = (i, n, l) => { log.push(`set ${n}`); return set(i, n, l); };
  st.addAnimation = (i, n, l, d) => { log.push(`add ${n}`); return add(i, n, l, d); };
  return { a, log };
}
const run = (a, s, dt = 1 / 60) => { for (let t = 0; t < s - 1e-9; t += dt) a.update(dt); };

test('澄闪: a swing from rest opens on Attack_Start, the next swing does not, and the attacks close on Attack_End', () => {
  const { a, log } = actor('char_377_gdglow');
  run(a, 1);
  log.length = 0;
  assert.ok(a.swing(0.433));
  assert.deepEqual(log, ['set Attack_Start', 'add Attack']);
  run(a, 0.6);
  log.length = 0;
  assert.ok(a.swing(0.433));             // still attacking: Attack follows Attack, no mix row
  assert.deepEqual(log, ['set Attack']);
  log.length = 0;
  run(a, 3);
  assert.deepEqual(log.slice(0, 2), ['set Attack_End', 'add Idle']);
});

test('澄闪 S1: in her Skill_Idle a swing opens on Skill_Start and the attacks close on Skill_End back to Skill_Idle', () => {
  const { a, log } = actor('char_377_gdglow', 0);
  a.setSkill(true);
  run(a, 1);
  log.length = 0;
  assert.ok(a.swing(0.433));
  assert.deepEqual(log, ['set Skill_Start', 'add Skill_Attack']);
  log.length = 0;
  run(a, 3);
  assert.deepEqual(log.slice(0, 2), ['set Skill_End', 'add Skill_Idle']);
});

test('the mix begin of the other plain attacks (耀骑士临光, 远牙): Attack_Begin opens a swing from rest', () => {
  for (const id of ['char_1014_nearl2', 'char_430_fartth']) {
    const { a, log } = actor(id);
    run(a, 1);
    log.length = 0;
    assert.ok(a.swing(0.5), id);
    assert.deepEqual(log, ['set Attack_Begin', 'add Attack_Loop'], id);
  }
});
