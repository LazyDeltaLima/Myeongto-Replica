// test/render/dead-dummy.test.js — a knocked-out operator lies as the client's dead-like dummy (docs/rules/render.md
// 「쓰러진 오퍼레이터의 몸」; SpineActor.fall, UnitView._actorDie, downTint): a new model in its own mode on its Stun clip,
// else Die; its colour goes to half over the clip's second half; it goes at once, body and shadow, when it leaves for good.
// 魔王 (char_4134_cetsyr) is why it matters: her Die ends on nothing, her Stun on her body. Headless fake PIXI
// (test/render/fakepixi.js); the real skeleton case skips without the assets.

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { presetCamera } from '../../public/js/render/projection.js';

const require = createRequire(import.meta.url);

let fake, UnitView, DOWN_STATE, SpineActor;
before(async () => {
  fake = installFakePixi();
  ({ UnitView, DOWN_STATE } = await import('../../public/js/render/units.js'));
  ({ SpineActor } = await import('../../public/js/render/spine.js'));
});
after(() => fake.restore());

const tick = () => new Promise((r) => setImmediate(r));
const cam = () => presetCamera('normal', { width: 1280, height: 720 });
const entry = (anims, animations) => ({ skel: '/s/op.skel', atlas: '/s/op.atlas', textures: ['/s/op.png'], anims: { idle: 'Idle', die: 'Die', ...anims }, animations: { Idle: 1, Die: 1, ...animations } });
const data = (e) => ({ animations: Object.keys(e.animations).map((name) => ({ name })) });
const DIE = entry({}, {});
const STUN = entry({ stun: { begin: null, loop: 'Stun', end: null } }, { Stun: 2 });
const why = 'docs/rules/render.md 「쓰러진 오퍼레이터의 몸」';

test('the fall: the Stun clip once, else Die; no Stun_Begin first, but its Stun loops; a form or a skill does not count', () => {
  const at = (a) => a.spine.state.tracks[0];
  const actor = (e) => new SpineActor(data(e), e);
  const a = actor(STUN);
  a.fall();
  assert.deepEqual([a.current, at(a).loop], ['Stun', false], why);
  const b = actor(DIE);
  b.fall();
  assert.deepEqual([b.current, at(b).loop], ['Die', false]);
  const c = actor(entry({ stun: { begin: 'Stun_Begin', loop: 'Stun', end: null } }, { Stun_Begin: 0.3, Stun: 2 }));
  c.fall();
  assert.deepEqual([at(c).animation.name, at(c).loop], ['Stun', true], `no Stun_Begin: the dummy stood on its Default clip (${why})`);
  const e = entry({ skill: { loop: 'Skill', die: 'Skill_Die' } }, { Skill: 1, Skill_Die: 1, Die_B: 1 });
  const d = actor(e);
  d.setSkill(true);
  d.setForm({ die: 'Die_B' });
  d.fall();
  assert.equal(d.current, 'Die', `a new model in its own mode (${why})`);
});

test('a knocked-out operator: Stun, full colour for half the clip, half the colour at its end, opaque; gone at once when it leaves', async () => {
  const view = async (e, info) => {
    const ctx = fakeViewCtx(fake.P, { cam, assets: { picture: () => null, image: async () => null, spineEntry: () => e, spine: { acquire: async () => data(e), release() {} } } });
    const v = new UnitView(ctx, { id: 1, side: 'ally', kind: 'op', defId: 'char_x', tier: 4, x: 5, y: 10, maxHp: 1000, dir: 'RIGHT', ...info });
    await tick(); await tick();
    assert.ok(v.spineReady, 'spine ready');
    return v;
  };
  const v = await view(STUN);
  const step = (w, n) => { for (let i = 0; i < n; i++) w.update(1 / 60, cam(), 0); };
  step(v, 30);
  const shadow = v.shadow.alpha;
  v.setDown([1, 60, 60, DOWN_STATE.COUNTING], 1);
  step(v, 55);
  assert.equal(v.actor.current, 'Stun', why);
  assert.equal(v.actor.spine.tint, 0xffffff, `the first half of the 2 s clip (${why})`);
  step(v, 35);
  assert.ok(v.actor.spine.tint < 0xffffff && v.actor.spine.tint > 0x808080, 'on its way');
  step(v, 40);
  assert.equal(v.actor.spine.tint, 0x808080, 'half its colour');
  assert.deepEqual([v.alpha, v.shadow.alpha], [1, shadow], 'neither its alpha nor its shadow changes');
  v.setDown(null, 2);
  step(v, 1);
  assert.equal(v.remove, true, 'recycled at once');
});

describe('the real 魔王 skeleton', () => {
  const skel = 'public/assets/spine/op/char_4134_cetsyr/front/char_4134_cetsyr.skel';
  let runtime = null;
  try { runtime = { r: require('@pixi-spine/runtime-3.8'), b: require('@pixi-spine/base') }; } catch { /* not installed */ }
  test('its Die ends with no drawn attachment, its Stun shows the body from start to end', { skip: !runtime || !existsSync(skel) ? 'no assets / pixi-spine' : false }, () => {
    const { r, b } = runtime;
    const loader = {
      newRegionAttachment: (s, n) => new r.RegionAttachment(n), newMeshAttachment: (s, n) => new r.MeshAttachment(n),
      newBoundingBoxAttachment: (s, n) => new r.BoundingBoxAttachment(n), newPathAttachment: (s, n) => new r.PathAttachment(n),
      newPointAttachment: (s, n) => new r.PointAttachment(n), newClippingAttachment: (s, n) => new r.ClippingAttachment(n),
    };
    const data = new r.SkeletonBinary(loader).readSkeletonData(new Uint8Array(readFileSync(skel)));
    const drawn = (clip, t) => {
      const sk = new r.Skeleton(data);
      sk.setToSetupPose();
      data.findAnimation(clip).apply(sk, 0, t, false, null, 1, b.MixBlend.setup, b.MixDirection.mixIn);
      return sk.slots.filter((s) => { const a = s.getAttachment(); return a && (a.type === 0 || a.type === 2) && s.color.a > 0.02; }).length;
    };
    assert.equal(drawn('Die', data.findAnimation('Die').duration), 0);
    for (const t of [0, data.findAnimation('Stun').duration]) assert.ok(drawn('Stun', t) > 20);
  });
});
