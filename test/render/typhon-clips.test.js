// test/render/typhon-clips.test.js — 提丰 (char_2012_typhon) S2 on the real manifest (docs/rules/render.md 「둘째 시전부터 다른
// 모드」): the first cast of a deployment in the mode S2 (her facing-down swings Skill_Down_2_1_*), every later one in S2+, or
// S2+[DOWN] when she was deployed facing down. Headless fake PIXI; the casts' variants come from a battle of her kit.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { UF } from '../../shared/constants.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';

const ID = 'char_2012_typhon';
const RULE = 'docs/rules/render.md 「둘째 시전부터 다른 모드」 (tools/local-extract/anim_keys.py later_modes, tools/assets/anim-keys.mjs modeOver)';
const { front, back } = JSON.parse(readFileSync(new URL('../../data/assets.json', import.meta.url), 'utf8')).chars[ID].spine;

let fake, UnitView;
before(async () => { fake = installFakePixi(); ({ UnitView } = await import('../../public/js/render/units.js')); });
after(() => fake.restore());

const tick = () => new Promise((r) => setImmediate(r));
const cam = () => presetCamera('normal', { width: 1280, height: 720 });
const run = (a, s, dt = 1 / 60) => { for (let t = 0; t < s - 1e-9; t += dt) a.update(dt); };

/** Her view with S2, deployed facing `dir`, on model `entry`. */
async function view(dir, entry = front) {
  const assets = {
    picture: () => null, image: async () => null, spineEntry: () => entry,
    spine: { acquire: async () => ({ animations: Object.keys(entry.animations).map((name) => ({ name })) }), release() {} },
  };
  const v = new UnitView(fakeViewCtx(fake.P, { assets, cam }), { id: 7, side: 'ally', kind: 'op', defId: ID, spine: ID, tier: 6, x: 5, y: 5, maxHp: 1000, facing: 1, dir, skillIndex: 1 });
  await tick(); await tick();
  assert.ok(v.actor, 'Spine model built');
  v.dir = dir;
  return v;
}
/** The clips an S2 cast of `variant` plays: [its opening, its rest, its swing]. */
function clips(v, variant) {
  const a = v.actor;
  v.setSkill(true, variant);
  const begin = a.current;
  run(a, 1);
  const rest = a._baseName();
  assert.ok(a.swing(0.033));
  return [begin, rest, a.current];
}
/** The 'skill' on events' variants of her first two S2 casts, from a battle of her kit. */
function variants() {
  const h = makeBattle({
    defs: { enemies: { enemy_still: enemyRec({ key: 'enemy_still', hp: 1e9, speed: 0 }) } },
    timeLimit: 900, autoFinish: false, seed: 5, flags: { dpInit: 99, dpPerSec: 0, dpMax: 999 },
    units: [{ uid: 1, diy: { slot: 6, charId: ID, skillIndex: 1 }, elite: true, row: 9, col: 2 }],
  });
  h.step();
  h.spawn('enemy_still', { pos: [9, 5] });
  const cast = () => {
    const n = h.events.length;
    h.unit(1).skill.gainSp(999);
    for (let i = 0; i < 30 * 40; i++) {
      h.step();
      const e = h.events.slice(n).find((x) => x[0] === 'skill' && x[2] === 1);
      if (e) return e[3] ?? null;
    }
    return 'no cast';
  };
  const first = cast();
  h.run(1);   // (the event comes before the skill counts as on)
  for (let i = 0; i < 30 * 40 && h.unit(1).skill.active; i++) h.step();
  return [first, cast()];
}

test('S2: the kit names the second cast of a deployment `later`, the first none', () => {
  assert.deepEqual(variants(), [null, 'later'], RULE);
});

test('S2: the first cast plays the mode S2, a later one S2+, deployed facing down S2+[DOWN]', async () => {
  assert.deepEqual(clips(await view('RIGHT'), null), ['Skill_2_1_Begin', 'Idle', 'Skill_2_1_Loop']);
  assert.deepEqual(clips(await view('DOWN'), null), ['Skill_Down_2_1_Begin', 'Idle', 'Skill_Down_2_1_Loop'], RULE);
  assert.deepEqual(clips(await view('RIGHT'), 'later'), ['Skill_2_2_Begin', 'Skill_2_2_Idle', 'Skill_2_2_Loop'], RULE);
  assert.deepEqual(clips(await view('DOWN'), 'later'), ['Skill_Down_2_2_Begin', 'Skill_Down_2_2_Idle', 'Skill_Down_2_2_Loop'], RULE);
  // (the Back model has no facing-down clips)
  assert.deepEqual(clips(await view('UP', back), 'later'), ['Skill_2_2_Begin', 'Skill_2_2_Idle', 'Skill_2_2_Loop'], RULE);
});

test('S2: the event after the snapshot flag still opens the later mode, facing down too', async () => {
  for (const [dir, x] of [['RIGHT', ''], ['DOWN', 'Down_']]) {
    const v = await view(dir);
    v.setSkill(true);
    assert.deepEqual(clips(v, 'later'), [`Skill_${x}2_2_Begin`, `Skill_${x}2_2_Idle`, `Skill_${x}2_2_Loop`], dir);
  }
});

test('S2: a model built while the later cast runs (Front ⇄ Back) keeps its mode; the next cast starts without it', async () => {
  const v = await view('RIGHT');
  v.setSkill(true, 'later');
  v.setSkill(true);   // (the snapshot flag, after the event)
  assert.equal(v._skillVariant, 'later');
  v.flags = UF.SKILL;
  v._acquireSpine(back, ID);
  await tick(); await tick();
  assert.equal(v.actor._baseName(), 'Skill_2_2_Idle', 'the rebuilt model rests in S2+');
  v.setSkill(false);
  assert.equal(v._skillVariant, null);
});
