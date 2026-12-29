// test/render/cast-clip.test.js — a skill that casts an ability of its own (CastSkill: the sim's 'skill' event carries its strike and end) shows
// that ability's clip at the cast, the plain attack's clip too (docs/rules/render.md 「공격 클립으로 시전하는 스킬」). A sweep over every skill of
// both seasons' data on the real manifest, headless fake PIXI.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakePixi } from './fakepixi.js';
import { readData, sweepCases, sweepBattle } from '../helpers/audio-sweep.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8'));
const assets = read('assets.json');

let fake, SpineActor;
before(async () => { fake = installFakePixi(); ({ SpineActor } = await import('../../public/js/render/spine.js')); });
after(() => fake.restore());

function actor(charId, index) {
  const entry = assets.chars[charId].spine.front;
  const a = new SpineActor({ animations: Object.keys(entry.animations).map((name) => ({ name })) }, entry);
  a.setSkillIndex(index);
  return a;
}
const run = (a, s, dt = 1 / 60) => { for (let t = 0; t < s - 1e-9; t += dt) a.update(dt); };

/** [charId, skill record] of every operator form in the data. */
function* skills() {
  for (const dir of ['', 'seasons/act3autochess/']) {
    for (const [cid, u] of Object.entries(read(`${dir}backups.json`).units)) {
      for (const f of Object.values(u.forms ?? {})) for (const s of f.skills ?? []) yield [cid, s];
    }
    for (const c of Object.values(read(`${dir}chess.json`).chess ?? read(`${dir}chess.json`))) {
      for (const s of c?.skills ?? []) yield [c.charId, s];
    }
  }
}

test('a skill cast on the plain attack\'s clip plays it, once, and the stay on the clip outlasts the skill\'s end', () => {
  const seen = new Set(), missed = [];
  for (const [cid, s] of skills()) {
    const label = `${cid} S${s.index + 1}`, clip = s.cast?.clip;
    const anims = assets.chars[cid]?.spine?.front?.anims;
    if (!clip || s.cast.mode === 'replace' || s.cast.time == null || clip !== anims?.attack?.loop || seen.has(label)) continue;
    seen.add(label);
    const a = actor(cid, s.index);
    a.setSkill(true, null, 1, true);
    a.setSkill(false);
    run(a, a.dur(clip) * 0.8);
    if (a.current !== clip) missed.push(`${label}: ${a.current}`);
    run(a, a.dur(clip) * 0.3);
    assert.equal(a.mode, 'base', `${label} rests after it`);
  }
  for (const must of ['char_608_acpion S1', 'char_126_shotst S2', 'char_171_bldsk S2']) assert.ok(seen.has(must), `${must} ran`);
  assert.deepEqual(missed, [],
    'the cast plays its ability\'s clip: anims skill `castClip` (tools/assets/anim-keys.mjs) — docs/rules/render.md 「공격 클립으로 시전하는 스킬」');
});

test('the snapshot flag before the event: the cast still plays its clip; a skill that waits for the next attack plays none', () => {
  const a = actor('char_608_acpion', 0);
  a.setSkill(true);                       // (UF.SKILL of the snapshot)
  assert.equal(a.current, 'Idle');
  a.setSkill(true, null, 1, true);
  assert.equal(a.current, 'Attack');
  const b = actor('char_103_angel', 0);   // a ReplacementSkill on the attack's clip
  b.setSkill(true);
  assert.equal(b.current, 'Idle');
});

test('郁金香 (stand-in): the clips are her skill prefabs\' — S2 none, S3 Skill or, with nobody to slash, Skill_2, then Skill_End', () => {
  const s2 = actor('char_608_acpion', 1);
  s2.setSkill(true);
  assert.equal(s2.current, 'Idle');
  for (const [variant, clip] of [[null, 'Skill'], ['Empty', 'Skill_2']]) {
    const a = actor('char_608_acpion', 2);
    a.setSkill(true, variant, 1, true);
    a.setSkill(false);
    assert.equal(a.current, clip);
    run(a, a.dur(clip) + 0.05);
    assert.equal(a.current, 'Skill_End');
  }
  // the kit names the empty cast (the sweep casts before its dummies can be targeted)
  const { h, u, castOnce } = sweepBattle(sweepCases().find((c) => c.label === 'stand-in char_608_acpion S3'), readData('assets.json'));
  const on = [];
  for (let i = 0; i < 30; i++) { castOnce(); h.step(); on.push(...h.events.splice(0).filter((e) => e[0] === 'skill' && e[1] === u.id && e[2])); }
  assert.equal(on[0]?.[3], 'Empty');
});
