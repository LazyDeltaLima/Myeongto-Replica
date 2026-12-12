// test/render/attack-swing.test.js — the Spine attack clip driven by the sim's swing start (b.ev ['swing', id, windup, kind]):
// the clip plays from its first frame at the official speed — 1 / the clip scale of server/sim/ai.js attackTiming, read
// back as the clip's OnAttack frame ÷ windup — so its strike frame meets the 'atk' events; a capped clip (_maxAnimScale 1)
// plays at its own speed and the actor rests until the next swing (it used to stretch over the interval down to 0.35×);
// the 'atk' events of the strike leave the clip alone (render/spine.js swing, units.js onSwing, app.js 'swing').
// docs/rules/render.md 「공격 모션」. Headless fake PIXI (test/render/fakepixi.js).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakePixi } from './fakepixi.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const assets = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8'));
const CAPER = 'char_4100_caper';     // 跃跃: Attack 1.0 s, strike at 0.533 s
const JSHOOT = 'enemy_1019_jshoot';  // 隐形弩手: Attack 1.0 s, strike at 0.533 s

let fake, SpineActor, swingSpeed;
before(async () => {
  fake = installFakePixi();
  ({ SpineActor, swingSpeed } = await import('../../public/js/render/spine.js'));
});
after(() => fake.restore());

const dataOf = (entry) => ({ animations: Object.keys(entry.animations).map((name) => ({ name })) });
function actor(entry, perAttack = false) {
  const a = new SpineActor(dataOf(entry), entry);
  a.clipPerAttack = perAttack;
  a.setBase('idle');
  return a;
}
const track = (a) => a.spine.state.tracks[0];
const run = (a, s, dt = 1 / 60) => { for (let t = 0; t < s - 1e-9; t += dt) a.update(dt); };

test('swingSpeed: the strike frame meets the strike, within the client\'s [0.1, 10] clip scale', () => {
  assert.equal(swingSpeed(0.5, 0.5), 1);
  assert.equal(swingSpeed(0.5, 1), 0.5, 'stretched (no _maxAnimScale bound)');
  assert.equal(swingSpeed(0.5, 0.25), 2, 'quicker attacks: faster');
  assert.equal(swingSpeed(1, 0.01), 10);
  assert.equal(swingSpeed(0.01, 10), 0.1);
});

test('an operator\'s swing plays its clip once from the start at the official speed; the strike leaves it alone; a capped clip rests after it', () => {
  const a = actor(assets.chars[CAPER].spine.front);
  // the sim's windup for a 2.7 s interval and _maxAnimScale 1: the strike frame at its own time (0.533 s)
  assert.ok(a.swing(0.533));
  assert.equal(a.current, 'Attack');
  assert.equal(track(a).loop, false, 'one clip per swing');
  assert.equal(track(a).trackTime, 0, 'from the first frame (no look-ahead compression)');
  assert.equal(track(a).timeScale, 1, 'its own speed (it used to stretch to 1 / 2.7 = 0.37×)');
  run(a, 0.533);
  a.attack(2.7);
  a.attack(2.7);   // a second target of the same strike
  assert.equal(track(a).timeScale, 1, 'the strike does not re-phase or re-time it');
  run(a, 0.5);
  assert.equal(a.current, 'Attack', 'the clip plays to its end');
  run(a, 0.2);
  assert.notEqual(a.current, 'Attack', 'then rests until the next swing');
  // an unbounded clip stretched over a 2 s interval: half speed
  assert.ok(a.swing(1.066));
  assert.ok(Math.abs(track(a).timeScale - 0.5) < 1e-6);
});

test('a swing that strikes off its clip\'s OnAttack frame (the sim\'s 12th field, its clip scale) plays at 1 / scale, not fitted to the strike — 伊芙利特 S2 炎爆 (docs/rules/sim.md 「즉발 스킬의 시전」)', () => {
  const a = actor(assets.chars[CAPER].spine.front);
  // `_waitForAttackEvent` off: the strike at the ability's `_preDelay` 1.25 s, the clip at its own speed (scale 1)
  assert.ok(a.swing(1.25, null, false, null, 1));
  assert.equal(track(a).timeScale, 1, 'its own speed (fitting the 0.533 s frame to 1.25 s played it at 0.43×)');
  assert.equal(a.swingElapsed()?.scale, 1, 'a model swapped mid-swing carries the scale over');
  const b = actor(assets.chars[CAPER].spine.front);
  assert.ok(b.swing(0.4, null, false, null, 0.8));
  assert.ok(Math.abs(track(b).timeScale - 1.25) < 1e-9, 'scale 0.8: 1.25×');
});

test('a \'replace\' cast\'s swing plays the clip the sim timed (the 13th field), not the skill role\'s — 斥罪 S1 plain Attack / 蓄力 Skill_1_Attack, 锏 S1 Skill_1 (docs/rules/render.md 「Spine 클립 커버리지」)', () => {
  const judge = actor(assets.chars.char_4065_judge.spine.front);
  judge.setSkillIndex(0);
  judge.setSkill(true);
  run(judge, 2);
  assert.ok(judge.swing(0.567, null, false, null, null, 'Attack'));
  assert.equal(judge.current, 'Attack', 'a plain cast: the Default mode\'s Attack (her S1 role is the mode\'s Skill_1_Attack)');
  assert.equal(judge.swingElapsed()?.clip, 'Attack', 'a model swapped mid-swing carries the clip over');
  run(judge, 2);
  assert.ok(judge.swing(0.3, null, false, null, null, 'Skill_1_Attack'));
  assert.equal(judge.current, 'Skill_1_Attack');
  const blk = actor(assets.chars.char_4116_blkkgt.spine.front);
  blk.setSkillIndex(0);
  blk.setSkill(true);
  run(blk, 2);
  assert.ok(blk.swing(0.467, null, false, null, null, 'Skill_1'));
  assert.equal(blk.current, 'Skill_1', '锏 S1: Skill_1 (her S1 role attacks with the plain Attack)');
  const none = actor(assets.chars[CAPER].spine.front);
  assert.ok(none.swing(0.5, null, false, null, null, 'No_Such_Clip'));
  assert.equal(none.current, 'Attack', 'a clip the skeleton lacks (a skin keying it otherwise): the role\'s');
});

test('every clip a \'replace\' cast names (data skill `cast.clip` / `cast.full.clip`) is a clip of its model — sweep', () => {
  const files = ['data/chess.json', 'data/backups.json', 'data/seasons/act3autochess/chess.json', 'data/seasons/act3autochess/backups.json'];
  const missing = new Set();
  let seen = 0;
  for (const f of files) {
    const d = JSON.parse(readFileSync(path.join(ROOT, f), 'utf8'));
    const walk = (/** @type {any} */ o, /** @type {string | null} */ id) => {
      if (!o || typeof o !== 'object') return;
      const own = typeof o.charId === 'string' ? o.charId : id;
      if (typeof o.skillId === 'string' && o.cast?.mode === 'replace' && o.cast.clip) {
        const anims = assets.chars[own ?? '']?.spine?.front?.animations;
        for (const n of [o.cast.clip, o.cast.full?.clip].filter(Boolean)) { seen++; if (!anims || !Object.hasOwn(anims, n)) missing.add(`${own} ${o.skillId} ${n}`); }
        return;
      }
      for (const [k, v] of Object.entries(o)) walk(v, /^char_\d+_\w+$/.test(k) ? k : own);
    };
    walk(d, null);
  }
  assert.ok(seen > 50, `the sweep ran (${seen} clips)`);
  assert.deepEqual([...missing], [], 'a replace cast whose clip the model lacks: the view falls back to its role (server/sim/ai.js updateAlly `swClip`, render/spine.js swing)');
});

test('a swing without a strike frame strikes as the clip ends; no wind-up (0) or no clip: nothing started (the \'atk\' path shows it)', () => {
  const entry = assets.chars[CAPER].spine.front;
  const a = actor({ ...entry, hits: {} });
  assert.ok(a.swing(2));
  assert.ok(Math.abs(track(a).timeScale - 0.5) < 1e-9, 'the 1 s clip over the 2 s swing');
  const b = actor(entry);
  assert.equal(b.swing(0), false);
  assert.equal(b.current, 'Idle');
});

test('an enemy\'s swing: the clip per attack at the official speed, the stun cuts it', () => {
  const a = actor(assets.enemies[JSHOOT].spine, true);
  a.setBase('move');
  assert.ok(a.swing(0.533));
  assert.equal(a.current, 'Attack');
  run(a, 0.3);
  a.setBase('stun');
  assert.notEqual(a.mode, 'attack', 'stunned: the swing is over');
  a.setBase('move');
  a.attack(2.7);   // a strike after the stun would not be the cut swing's: the 'atk' path plays it
  assert.equal(a.current, 'Attack');
});
