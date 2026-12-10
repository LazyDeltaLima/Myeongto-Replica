// test/render/summon-channel-fx.test.js — docs/rules/fx.md 「선발 네크라스의 소환물·S1·S2 이펙트」 채널의 모습: a summon's attack that is one channel — the special
// 悲叹的仆役's 怨火缠身 (fx 'channel'): its cast effect once, as it is cast, whatever it strikes, and over when the cast is.
// Before, each strike was a cast of its own: the effect came with the first strike and started over at every one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withLayer, NO_DATA } from '../helpers/fxDryLayer.js';

const settle = () => new Promise((r) => setTimeout(r, 20));

test('怨火缠身: the cast effect starts with the channel, once, its strikes are no casts; cut, the cast is over', { skip: NO_DATA }, async () => {
  const SK = 'token_10043_necras_skeltn', START = 'token_necras_skeltn2_skill_start_01', HIT = 'token_necras_skeltn2_skill_hit_01';
  await withLayer(async ({ layer, unit, take }) => {
    const d = unit(7, 'ally', SK), foe = unit(2, 'enemy', 'enemy_1007_slime_2', 1);
    d.info.kind = 'token'; d.info.spine = SK;
    const views = new Map([[7, d], [2, foe]]);
    const ev = (...e) => layer.onEvent(e, views);
    const fx = (k, o) => ev('fx', k, 0, 0, { id: 7, ...o });
    const strike = () => { ev('atk', 7, 2, 'none'); ev('dmg', 2, 50, 'arts', 0, 7); };
    const names = async () => { await settle(); return take().map((n) => n.split('@')[0]).filter((n) => n === START || n === HIT); };
    fx('tokenMode', { src: 1, mode: 'Dragon', born: 1 });
    strike();   // a Dragon attack right before (ATTACK_GAP_S)
    ev('skill', 7, 1);
    fx('tokenMode', { src: 1, mode: 'Skill' });
    await names();
    fx('channel', { on: 1, dur: 8 });
    assert.deepEqual(await names(), [START], 'at the cast');
    const c = d._fxCast;
    for (let i = 0; i < 3; i++) {
      layer.update(1, null, null);
      strike();
      assert.deepEqual(await names(), [HIT], `strike ${i + 1}`);
    }
    assert.ok(d._fxCast === c && !c.over, 'one cast');
    fx('channel', { on: 0 });
    assert.ok(c.over && d._fxCast == null, 'cut: its held effects end (endCast), one still loading never starts');
    layer.update(3, null, null);
    assert.deepEqual(await names(), []);
  });
});
