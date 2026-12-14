// test/render/attack-channel.test.js — an attack that waits for its harpoon plays its channel (the client's ThreePartChannelingAnimation;
// docs/rules/sim.md 「투사체를 기다리는 시전」): its begin clip, whose OnAttack meets the sim's strike, its loop until the sim's 'endScale'
// event (server/sim/linkcast.js, as the harpoon is gone), then its end clip at 1/k, cut at the event's time left. 歌蕾蒂娅 S2's mode attack
// and the 'replace' casts of 歌蕾蒂娅 / 崖心 S1. Real manifest entries, headless fake PIXI like mix-attack-begin.test.js.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakePixi } from './fakepixi.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const assets = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8'));
const RULE = 'docs/rules/sim.md 「투사체를 기다리는 시전」, render/spine.js _chanOf';

let fake, SpineActor;
before(async () => {
  fake = installFakePixi();
  ({ SpineActor } = await import('../../public/js/render/spine.js'));
});
after(() => fake.restore());

/** An actor of `charId` with skill `i` on, whose played (`set`) and queued (`add`) clips are logged. */
function actor(charId, i) {
  const entry = assets.chars[charId].spine.front;
  const a = new SpineActor({ animations: Object.keys(entry.animations).map((name) => ({ name })) }, entry);
  a.setSkillIndex(i);
  const log = [];
  const st = a.spine.state;
  const set = st.setAnimation, add = st.addAnimation;
  st.setAnimation = (n, c, l) => { log.push(`set ${c}`); return set(n, c, l); };
  st.addAnimation = (n, c, l, d) => { log.push(`add ${c}`); return add(n, c, l, d); };
  return { a, log };
}
const run = (a, s, dt = 1 / 60) => { for (let t = 0; t < s - 1e-9; t += dt) a.update(dt); };
const ts = (a) => a.spine.state.tracks[0].timeScale;

test('歌蕾蒂娅 S2: every swing opens on Skill_2_Begin (its OnAttack at the strike), loops Skill_2_Loop until the event, then Skill_2_End', () => {
  const { a, log } = actor('char_474_glady', 1);
  a.setSkill(true);
  run(a, 2);
  for (const n of [1, 2]) {
    log.length = 0;
    assert.ok(a.swing(0.433));
    assert.deepEqual(log, ['set Skill_2_Begin', 'add Skill_2_Loop'], `swing ${n}: the channel (${RULE})`);
    assert.ok(Math.abs(ts(a) - 1) < 1e-6, `swing ${n}: Skill_2_Begin's OnAttack 0.433 meets the strike 0.433 s on: at 1, not the loop's 1.333 s fitted (${ts(a)})`);
    run(a, 2.5);
    assert.equal(a.mode, 'attack', `swing ${n}: the loop waits for the sim`);
    log.length = 0;
    a.setEndScale(0.5, 1);
    assert.deepEqual(log, ['set Skill_2_End'], `swing ${n}: the end clip as the harpoon is gone`);
    assert.ok(Math.abs(ts(a) - 2) < 1e-6, `swing ${n}: at 1/k`);
    run(a, 0.667 * 0.5 + 0.05);
    assert.equal(a.mode, 'base', `swing ${n}: then rest`);
    assert.equal(a.current, a._baseName(), `swing ${n}: in the skill's idle, with no second Skill_2_End`);
  }
});

test('歌蕾蒂娅 S1: the skill\'s off at the strike leaves the channel on — Skill_1_Begin plays out, Skill_1_Loop, Skill_1_End with the event', () => {
  const { a, log } = actor('char_474_glady', 0);
  a.setSkill(true);
  log.length = 0;
  assert.ok(a.swing(0.333, null, 2, null, null, 'Skill_1_Begin'));
  assert.deepEqual(log, ['set Skill_1_Begin', 'add Skill_1_Loop'], RULE);
  run(a, 0.34);
  log.length = 0;
  a.setSkill(false);
  assert.deepEqual(log, [], 'no Skill_1_End at the strike');
  // the harpoon is gone inside the begin clip: the end clip follows it, cut at the time left
  a.setEndScale(1, 0.3 + 1.167);
  assert.deepEqual(log, [], 'the begin clip plays out first');
  run(a, 0.32);
  assert.deepEqual(log, ['set Skill_1_End']);
  run(a, 1.2);
  assert.equal(a.mode, 'base');
});

test('崖心 S1: Skill_Start and Skill_End at their key-table speed 2, Skill_Loop between; a cut cast (k 0) rests at once', () => {
  const { a, log } = actor('char_173_slchan', 0);
  a.setSkill(true);
  log.length = 0;
  assert.ok(a.swing(0.584, null, 2, null, null, 'Skill_Start'));
  assert.deepEqual(log, ['set Skill_Start', 'add Skill_Loop'], RULE);
  run(a, 1);
  a.setSkill(false);
  log.length = 0;
  a.setEndScale(1, 1);
  assert.deepEqual(log, ['set Skill_End']);
  assert.ok(Math.abs(ts(a) - 2) < 1e-6, 'Skill_End at its key-table speed');
  const { a: b, log: blog } = actor('char_173_slchan', 0);
  b.setSkill(true);
  assert.ok(b.swing(0.584, null, 2, null, null, 'Skill_Start'));
  run(b, 1);
  blog.length = 0;
  b.setEndScale(0);
  assert.equal(b.mode, 'base');
  assert.deepEqual(blog, [`set ${b._baseName()}`], 'the cut cast: no end clip');
});

test('a plain swing is no channel', () => {
  const { a, log } = actor('char_474_glady', 0);
  log.length = 0;
  assert.ok(a.swing(0.567));
  assert.deepEqual(log, ['set Attack']);
  assert.equal(a.chan, null);
});
