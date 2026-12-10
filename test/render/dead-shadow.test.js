// test/render/dead-shadow.test.js — a unit that ends has no shadow while its Die clip plays (docs/rules/render.md
// 「끝난 유닛의 그림자」): the client's Unit.OnFinish turns the shadow off at once (no prefab sets _hideShadowOnRecycle).
// 제시카 더 리버레이티드's 기동 방패 (token_10032_jesca2_jckshd) showed it: its Die clip fades the shield out in 0.33 s of
// its 1 s, and its shadow stayed on the tile till the view's fade. A body lying down (setDown) keeps its shadow.
// Headless fake PIXI (test/render/fakepixi.js).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { presetCamera } from '../../public/js/render/projection.js';

let fake, UnitView;
before(async () => {
  fake = installFakePixi();
  ({ UnitView } = await import('../../public/js/render/units.js'));
});
after(() => fake.restore());

const cam = presetCamera('normal', { width: 1280, height: 720 });
const SHIELD = 'token_10032_jesca2_jckshd';
const view = (info) => new UnitView(fakeViewCtx(fake.P, { cam: () => cam }),
  { id: 3, side: 'ally', kind: 'token', defId: SHIELD, x: 4, y: 9, maxHp: 3041, facing: 1, ...info }, {});
const frames = (v, n) => { for (let i = 0; i < n; i++) v.update(1 / 60, cam, i / 60); };
const why = 'a unit that ended keeps no shadow: Unit.OnFinish turns it off (docs/rules/render.md 「끝난 유닛의 그림자」)';

test('a summon that leaves: its shadow is gone at once while its body still plays the death', () => {
  const v = view();
  frames(v, 30);
  assert.ok(v.shadow.alpha > 0.4, `standing: ${v.shadow.alpha}`);
  v.die();
  frames(v, 1);
  assert.equal(v.shadow.alpha, 0, why);
  assert.ok(v.dying > 0 && v.alpha > 0.9, 'the body is still there (its Die clip, then the fade)');
  frames(v, 54);   // 0.9 s after it left
  assert.equal(v.shadow.alpha, 0, why);
});

test('an enemy that reaches the exit (the leak: alive false, a short fade) has none either', () => {
  const v = view({ side: 'enemy', kind: 'enemy', defId: 'enemy_1007_slime' });
  frames(v, 30);
  assert.ok(v.shadow.alpha > 0.4);
  v.alive = false; v.dying = 0.25; v.dieDur = 0.25;   // render/app.js 'leak'
  frames(v, 1);
  assert.equal(v.shadow.alpha, 0, why);
});

test('an operator knocked down keeps its shadow under the body; it comes back when it stands up again', () => {
  const v = view({ kind: 'chess', defId: 'char_x' });
  frames(v, 30);
  v.die();
  v.setDown([3, 30, 30, 0, 9, 4], 1);
  frames(v, 30);
  assert.ok(v.shadow.alpha > 0.1, `lying down: ${v.shadow.alpha}`);
  v.setDown(null, 2);   // left for good: the dead-like dummy is recycled at once, its shadow with it
  frames(v, 1);
  assert.deepEqual([v.remove, v.shadow.alpha], [true, 0], 'gone with the body');
  const w = view({ kind: 'chess', defId: 'char_x' });
  frames(w, 5);
  w.die();
  w.revive();
  frames(w, 5);
  assert.ok(w.shadow.alpha > 0, `redeployed: ${w.shadow.alpha}`);
});
