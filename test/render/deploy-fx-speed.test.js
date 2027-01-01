// test/render/deploy-fx-speed.test.js — when and how fast the effects of a unit that appears play (docs/rules/fx.md
// 「배치 이펙트의 재생 속도와 인형사의 교대 이펙트」): the client's Character.PlayBornAnimationAndEffect gives its start effect and its
// module's the Born clip's speed, `_onlyPlayStartEffectOnce` finishes the start effect of the deploy before, and a 傀儡师's
// StandBorn casts its effects as the switch's second clip starts. The extracted prefabs on a stage that draws nothing.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { withPlayingLayer, NO_DATA } from '../helpers/fxDryLayer.js';
import { DOLL_SWITCH } from '../../shared/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const M = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8'));
const WHY = 'docs/rules/fx.md 「배치 이펙트의 재생 속도와 인형사의 교대 이펙트」';
const GHOST = 'char_1023_ghost2', KAZEMA = 'char_4016_kazema', ULPIA = 'char_4145_ulpia';

let fake, UnitView;
before(async () => { fake = installFakePixi(); ({ UnitView } = await import('../../public/js/render/units.js')); });
after(() => fake.restore());

const names = (shown) => shown().map((o) => o.name);
/** Seconds (to a frame) from now until `name` is off the stage; fails past `max`. */
function lasts(o, name, max = 20) {
  assert.ok(names(o.shown).includes(name), `${name} plays`);
  for (let t = 0; t < max; t += 1 / 30) { o.frame(); if (!names(o.shown).includes(name)) return t; }
  return assert.fail(`${name} still on after ${max} s`);
}

test('UnitView.bornRate: the Born clip\'s own length, before its model is in too; 1 at a real born time, for an enemy', () => {
  const rate = (id, o = {}) => {
    const c = M.chars[id] || M.tokens[id];
    const entry = c.spine?.front || c.spine || c.spineLocal;
    const assets = { picture: () => null, image: async () => null, hasBack: () => false, realBorn: () => !!c.realBorn, spineEntry: () => entry, spine: { acquire: () => new Promise(() => {}), release: () => {} } };
    const v = new UnitView(fakeViewCtx(fake.P, { assets }), { id: 5, side: 'ally', kind: 'chess', defId: id, spine: id, tier: 1, x: 5, y: 10, maxHp: 1000, dir: 'RIGHT', ...o });
    assert.ok(!v.actor, 'its model is still loading');
    return v.bornRate();
  };
  assert.equal(rate('token_10073_morphs_ghost', { kind: 'token' }), M.tokens.token_10073_morphs_ghost.spineLocal.animations.Start, WHY);
  assert.equal(rate('token_10015_dusk_drgn', { kind: 'token' }), 1, 'realBorn');
  assert.equal(rate('trap_039_dstnta', { side: 'enemy', kind: 'enemy' }), 0.5, `子代's Start_01 — ${WHY}`);
});

test('a deploy effect plays at the Born clip\'s speed and to its end; one without `_usePlaybackSpeed` at its own', { skip: NO_DATA }, async (t) => {
  const random = Math.random;
  Math.random = () => 0.5;   // (the particles' random lives: the same at both speeds)
  t.after(() => { Math.random = random; });
  for (const [id, name, own] of [['token_10073_morphs_ghost', 'morphs_ghost_start_01', false], ['token_10035_wisdel_wward', 'token_wisdel_birth_01_start', false], ['char_1012_skadi2', 'skadi2_birth_01_start', true]]) {
    const took = [];
    for (const rate of [1, 0.5]) {
      await withPlayingLayer(async (o) => {
        const v = o.unit(1, 'ally', id);
        v.info.kind = id.startsWith('token_') ? 'token' : 'op';
        v.bornRate = () => rate;
        o.layer.onEvent(['deploy', 1], new Map([[1, v]]));
        o.frame(); await o.loads(); o.frame();
        took.push(lasts(o, name));
      });
    }
    const want = own ? took[0] : took[0] / 0.5;
    assert.ok(Math.abs(took[1] - want) <= 0.5, `${name}: ${took[0].toFixed(2)} s at ×1, ${took[1].toFixed(2)} s at ×0.5, wanted ${want.toFixed(2)} — ${WHY}`);
  }
});

test('`_onlyPlayStartEffectOnce`: a second deploy plays the start effect again, the first one finished', { skip: NO_DATA }, async () => {
  await withPlayingLayer(async (o) => {
    const v = o.unit(1, 'ally', ULPIA);
    v.info.kind = 'op';
    const views = new Map([[1, v]]), count = () => names(o.shown).filter((n) => n === 'common_char_birth_01').length;
    for (const [k, rest] of [['the first', 0.2], ['one while it plays', 4], ['one after it ended', 0.2]]) {
      o.layer.onEvent(['deploy', 1], views);
      o.frame(); await o.loads(); o.frame(0.2);
      assert.equal(count(), 1, `${k} — ${WHY}`);
      o.frame(rest);
    }
  });
});

test('a 傀儡师\'s switch: StandBorn\'s effects half way in, 归溟幽灵鲨\'s 3×3 circle as it ends', { skip: NO_DATA }, async () => {
  for (const [id, to, back, held] of [[GHOST, 'ghost2_birth_01_start', 'ghost2_birth_01_start', 'ghost2_beidong_buff_01'], [KAZEMA, 'kazema_birth_01_start', null, null]]) {
    await withPlayingLayer(async (o) => {
      const v = o.unit(1, 'ally', id);
      v.info.kind = 'op';
      const views = new Map([[1, v]]);
      const on = (n) => names(o.shown).includes(n);
      const fx = async (kind) => { o.layer.onEvent(['fx', kind, v.x, v.y, { id: 1, form: kind === 'substitute' ? 'doll' : null }], views); o.frame(); await o.loads(); };
      const until = async (s) => { o.frame(s); await o.loads(); o.frame(0.1); };
      await fx('substitute');
      o.frame(DOLL_SWITCH / 2 - 0.1);
      assert.ok(!on(to), `${to}: not while the operator leaves — ${WHY}`);
      await until(0.1);
      assert.ok(on(to), `${to}: as StandBorn starts — ${WHY}`);
      if (held) {
        assert.ok(!on(held), `${held}: not before the mode — ${WHY}`);
        await until(DOLL_SWITCH / 2);
        assert.ok(on(held), `${held}: with the mode`);
      }
      await until(4);
      await fx('swap');
      o.frame(DOLL_SWITCH / 2 - 0.1);
      assert.ok(!back || !on(back), `${back}: not while the 替身 breaks apart`);
      await until(0.1);
      if (back) assert.ok(on(back), `${back} — ${WHY}`);
      o.frame(4);
      assert.ok(!held || !on(held), `${held}: ended with the 替身`);
      // a switch cut by the knock-out: nothing of it comes later
      await until(4);
      await fx('substitute');
      await fx('dollEnd');
      await until(DOLL_SWITCH + 0.2);
      assert.ok(!on(to) && !(held && on(held)), 'none after dollEnd');
    });
  }
});
