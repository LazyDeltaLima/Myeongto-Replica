// The skin's mix clips around a spell of attacks (chararts SpineAnimator `_mixSettings`): the official client's
// SpineAnimator.PlayAnimation → TryApplyCustomMixAnimSettings plays the row's clip, then queues the asked one, when the clip
// playing now is the row's source — 澄闪 (char_377_gdglow) Idle → Attack via Attack_Start, Attack → Idle via Attack_End, and in
// her S1 mode Skill_Idle → Skill_Attack via Skill_Start, back via Skill_End (docs/rules/render.md 「Spine 클립 커버리지」 I).
// tools/assets/anim-keys.mjs gives them as the roles' `attackBegin` / `end` / `attackEnd`; render/spine.js plays the begin on a
// swing the sim opened from rest ('swing' 8th field 1) and the end as the attacks stop; a mix from another clip on the track
// (a mode switch, the 14th field) from the manifest's `anims.mix`. Real manifest entries, headless fake PIXI like attack-alts.test.js.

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
  assert.ok(a.swing(0.433, null, true));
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
  assert.ok(a.swing(0.433, null, true));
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
    assert.ok(a.swing(0.5, null, true), id);
    assert.deepEqual(log, ['set Attack_Begin', 'add Attack_Loop'], id);
  }
});

test('a rested swing the sim did not open on the mix (no 8th-field notice) plays no mix begin; an attack channel\'s begin (歌蕾蒂娅 S2) still does', () => {
  for (const id of ['char_377_gdglow', 'char_1014_nearl2', 'char_430_fartth']) {
    const { a, log } = actor(id);
    run(a, 1);
    log.length = 0;
    assert.ok(a.swing(0.5), id);
    assert.equal(log[0], `set ${a.roles.attack?.loop}`, `${id}: the mix begin follows the sim's notice only (render/spine.js _firstBegin, docs/rules/render.md 「Spine 클립 커버리지」 I)`);
  }
  const { a, log } = actor('char_474_glady', 1);
  assert.equal(a.roles.skills?.[1]?.chanBegin, true, '歌蕾蒂娅 S2: its attack channel\'s begin is marked `chanBegin` (tools/assets/anim-overrides.mjs putFirst)');
  a.setSkill(true);
  run(a, 2);
  log.length = 0;
  assert.ok(a.swing(0.5));
  assert.deepEqual(log.slice(0, 2), ['set Skill_2_Begin', 'add Skill_2_Loop'], 'the channel begin opens every swing (render/spine.js _chanOf; test/render/attack-channel.test.js)');
});

test('a mode switch mid-attack: the sim names the clip on the track (the 14th field) and the swing opens on the skin\'s mix clip from it — 阿柯尔特 S2', () => {
  const { a, log } = actor('char_4051_akkord', 1);
  a.setSkill(true);
  run(a, 1);
  log.length = 0;
  assert.ok(a.swing(0.8, null, false, null, null, null, 'Attack'));
  assert.deepEqual(log, ['set Skill_2_Begin', 'add Skill_2_Loop'], 'Attack → Skill_2_Loop via Skill_2_Begin (anims `mix`, render/spine.js _mixBegin)');
  run(a, 3);
  a.setSkill(false);
  run(a, 1);
  log.length = 0;
  assert.ok(a.swing(0.8, null, false, null, null, null, 'Skill_2_Loop'));
  assert.deepEqual(log, ['set Skill_2_End', 'add Attack'], 'back in Default: Skill_2_Loop → Attack via Skill_2_End');
  log.length = 0;
  run(a, 3);
  assert.ok(a.swing(0.8));
  assert.equal(log.at(-1), 'set Attack', 'no `from`: no mix');
});

test('every mix the sim times from another clip (data attackAnim `mixFrom`) is a clip the view can play (anims `mix`) — sweep', () => {
  const files = ['data/chess.json', 'data/backups.json', 'data/seasons/act3autochess/chess.json', 'data/seasons/act3autochess/backups.json'];
  const missing = [];
  let seen = 0, akkord = false;
  for (const f of files) {
    const d = JSON.parse(readFileSync(path.join(ROOT, f), 'utf8'));
    const walk = (/** @type {any} */ o, /** @type {string} */ key) => {
      if (!o || typeof o !== 'object') return;
      if (o.attackAnim) {
        const id = typeof o.charId === 'string' ? o.charId : key;
        const mix = assets.chars[id]?.spine?.front?.anims?.mix;
        const recs = [o.attackAnim.base, ...(o.attackAnim.skills || [])].flatMap((r) => (r ? [r, r.sub].filter(Boolean) : []));
        for (const r of recs) for (const from of Object.keys(r.mixFrom || {})) {
          seen++;
          if (id === 'char_4051_akkord') akkord = true;
          if (!mix?.[r.clip]?.[from]) missing.push(`${id} ${from} → ${r.clip}`);
        }
        return;
      }
      for (const [k, v] of Object.entries(o)) walk(v, k);
    };
    walk(d, '');
  }
  assert.ok(seen > 20 && akkord, `the sweep ran (${seen} mixes, 阿柯尔特 among them)`);
  assert.deepEqual([...new Set(missing)], [], 'a mix the sim times that the view cannot play: the manifest lacks the skin\'s row (tools/assets/anim-keys.mjs mixTable — rebuild data/assets.json; docs/rules/render.md 「Spine 클립 커버리지」 I)');
});
