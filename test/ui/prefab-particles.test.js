// Theme prefab particles as DOM slots (public/js/ui/prefab/particles.js; docs/rules/ui.md 「우르수스 단결단 테마 HUD」 입자).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { particleHolder, unsupported, stillOf, PARTICLE_UNIT } from '../../public/js/ui/prefab/particles.js';

const pack = { texture: (/** @type {string} */ n) => (n ? `/t/${n}.webp` : '') };
const len = (/** @type {number} */ n) => `${Number(n.toFixed(3))}px`;

/** A looping billboard system like the card's (particle_1): cone volume, axis up, alpha 0 at both ends. @param {object} [over] */
const sys = (over = {}) => ({
  dur: 5, loop: true, prewarm: true, speedMul: 1, delay: { m: 0, s: 0 }, rot: { m: 0, s: 0 }, gravity: { m: 0, s: 0 },
  life: { m: 3, s: 4, n: 2.5 }, speed: { m: 3, s: 0.07, n: 0.05 }, size: { m: 3, s: 0.15, n: 0.1 },
  color: { m: 2, a: [1, 0.4, 0.3, 1], b: [1, 0.8, 0.3, 1] }, max: 3, rate: { m: 0, s: 3 }, bursts: [],
  shape: { type: 8, radius: 0.75, angle: 0, arc: 360, thick: 0.3, length: 1.25, pos: [0, 0, 0], rotE: [270, 90, 0], scale: [1, 1, 1] },
  mods: { colorOL: { m: 1, g: { c: [[0, 1, 1, 1], [1, 1, 1, 1]], a: [[0, 0], [0.5, 1], [1, 0]], mode: 0 } } },
  render: { mode: 0, order: 1, mat: { name: 'm_point', blend: 'add', tex: 'point' } },
  ...over,
});
/** A holder (render none, as the card's particle_ctrl) with children. @param {object[]} kids */
const holder = (kids) => ({
  name: 'ctrl', uiParticle: { scale: [1, 1, 1] }, rect: { sizeDelta: [100, 100] },
  fx: { loop: true, render: { mode: 5, mat: null } },
  children: kids.map((fx, i) => ({ name: `p${i + 1}`, fx, rect: { anchors: { min: [0.5, 0.5], max: [0.5, 0.5] }, sizeDelta: [100, 100], anchoredPosition: [0, -30] } })),
});

test('a system its emission keeps full gets max slots, one particle after another; one under its max as many as live at once (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 입자)', () => {
  const fx = particleHolder(pack, holder([sys(), sys({ max: 5, rate: { m: 3, s: 1, n: 0.5 }, life: { m: 3, s: 0.8, n: 1.3 }, order: 0 })]), { len });
  assert.ok(fx);
  assert.deepEqual(fx.skipped, [], 'the holder\'s own render-none system is not drawn, nor skipped');
  const names = fx.layers.flatMap((l) => l.slots.map((s) => s.name));
  assert.equal(names.filter((n) => n === 'p1').length, 3, 'rate 3 × life ≥ 2.5 > max 3: max slots');
  assert.equal(names.filter((n) => n === 'p2').length, 2, 'rate ≤ 1 × life ≤ 1.3: two alive at most, under max 5');
  assert.equal(fx.layers.length, 1, 'two added systems share one screen-blended layer');
  assert.match(fx.layers[0].style, /mix-blend-mode:screen/);
  for (const s of fx.layers[0].slots) {
    const keys = new Set(s.frames.flatMap((f) => Object.keys(f)));
    assert.deepEqual([...keys].sort(), ['offset', 'opacity', 'transform'], `${s.name}: transform and opacity only`);
    assert.doesNotMatch(JSON.stringify(s.frames), /var\(/, 'keyframes hold plain values');
    assert.equal(s.frames[0].offset, 0);
    assert.equal(s.frames[s.frames.length - 1].offset, 1);
    assert.ok(s.frames.every((f, i) => i === 0 || f.offset >= s.frames[i - 1].offset), 'offsets never go back');
    assert.ok(s.delay <= 0 && s.delay > -s.ms, `${s.name}: prewarmed, already under way (${s.delay} of ${s.ms})`);
    assert.match(s.style, /mask:url\("\/t\/point\.webp"\)/, 'the material texture as its shape');
  }
  // full: a life starts where the last ended, at alpha 0 (colorOL), so the jump does not show
  const p1 = fx.layers[0].slots.find((s) => s.name === 'p1');
  assert.ok(p1);
  const jumps = p1.frames.filter((f, i) => i > 0 && f.offset === p1.frames[i - 1].offset);
  assert.equal(jumps.length, 3, 'four lives in the loop, three hand-overs');
  assert.ok(jumps.every((f) => f.opacity === '0'), 'each hand-over at alpha 0');
  // the cone's axis points up: a spark rises (Unity y up = CSS y down)
  const y = (/** @type {string} */ tr) => Number(/translate\([^,]+,(-?[\d.]+)%/.exec(tr)?.[1]);
  assert.ok(y(p1.frames[12].transform) < y(p1.frames[0].transform), 'it rises over its life');
});

test('slots are seeded: the same holder builds the same tracks; still frames hold where the loop stands', () => {
  const a = particleHolder(pack, holder([sys()]), { len });
  const b = particleHolder(pack, holder([sys()]), { len });
  assert.deepEqual(a?.layers, b?.layers);
  const s = a?.layers[0].slots[0];
  assert.ok(s);
  const v = stillOf(s);
  assert.match(v.transform, /^translate\(-?[\d.]+%,-?[\d.]+%\) scale\([\d.]+\)$/);
  assert.notDeepEqual(stillOf(s, 0.5), v, 'a phase moves a system without a fixed seed');
  const fixed = particleHolder(pack, holder([sys({ seed: 409613401 })]), { len })?.layers[0].slots[0];
  assert.ok(fixed?.fixed);
  assert.deepEqual(stillOf(fixed, 0.5), stillOf(fixed), 'a fixed seed draws the same on every card');
});

test('what particles.js does not draw yet is skipped with its reason, not drawn wrong', () => {
  assert.equal(unsupported(sys()), null);
  assert.equal(unsupported(sys({ bursts: [{ t: 0, n: 5 }] })), 'bursts');
  assert.equal(unsupported(sys({ loop: false })), 'one-shot (loop off)');
  assert.equal(unsupported(sys({ speedMul: 2 })), 'simulation speed 2');
  assert.equal(unsupported(sys({ mods: { velOL: {} } })), 'velOL');
  assert.equal(unsupported(sys({ mods: { colorOL: { m: 1, g: { c: [[0, 1, 1, 0.4], [1, 1, 0.5, 0]], a: [[0, 1], [1, 0]] } } } })), 'colour over lifetime');
  assert.equal(unsupported(sys({ shape: { type: 4, angle: 25 } })), 'shape 4');
  const fx = particleHolder(pack, holder([sys(), sys({ bursts: [{ t: 0 }] })]), { len });
  assert.deepEqual(fx?.skipped, [{ name: 'p2', why: 'bursts' }]);
  assert.equal(particleHolder(pack, { name: 'x' }, { len }), null, 'no UIParticle, nothing');
  assert.equal(PARTICLE_UNIT, 100);
});
