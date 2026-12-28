// The light of a 盟约 layer gain in flight (docs/rules/fx.md 「특질 발동 이펙트」, 「RandomEmitter · FlyToPredefinedLocation」).
// Its own file: the effect layer caches the index per process (trait-event-fx.test.js gives it another one).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { withPlayingLayer } from '../helpers/fxDryLayer.js';

const FX = new URL('../../public/assets/local/fx/', import.meta.url);
const view = (uid, id) => ({ id, uid, info: { id, side: 'player' }, x: 9, y: 9, z: 0, alive: true, facing: 1 });
const TRAIL = 'common_067_trail_01';
test('盟约\'s light flies from the unit to the round bar\'s centre (the client\'s BoundBarAnchor) and ends there, in the prep and in a battle', { skip: !existsSync(new URL(`common/${TRAIL}.json`, FX)) && 'effects not extracted' }, async () => {
  const d = JSON.parse(readFileSync(new URL(`common/${TRAIL}.json`, FX), 'utf8'));
  assert.deepEqual(d.fly, { loc: 8, dur: 0.5, ease: 5, real: true });
  const asked = [], rect = (left, top, width, height) => ({ left, top, width, height });
  const host = { ownerDocument: { querySelector: (sel) => { asked.push(sel); return { getBoundingClientRect: () => rect(320, 0, 640, 68) }; } } };
  for (const play of ['prep', 'battle']) {
    await withPlayingLayer(async ({ layer, frame, loads, shown }) => {
      const v = view(5, 7);
      frame();
      if (play === 'prep') layer.templateOnce(v, TRAIL);
      else layer.onEvent(['tplfx', 7, TRAIL, null], new Map([[7, v]]));
      await loads();
      frame();
      const at = () => shown().find((x) => x.name === TRAIL);
      const a = at();
      assert.ok(a, `${play}: on the stage`);
      assert.ok(Math.hypot(a.x - v.x, a.y - v.y) < 0.6, `${play}: starts at its unit (${a.x}, ${a.y})`);
      frame(0.7);
      const b = at();
      assert.ok(b && Math.abs(b.x - 6) < 0.01 && b.y > a.y + 5, `${play}: at the bar's centre (${b?.x}, ${b?.y})`);
      frame(8);
      assert.equal(at(), undefined, `${play}: gone`);
    }, { host });
  }
  assert.ok(asked.length >= 2 && asked.every((s) => s === '.gtop__center'));
});
