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
  assert.equal(unsupported(sys({ bursts: [{ t: 0, n: 5 }] })), 'bursts on a looping system');
  assert.equal(unsupported(sys({ loop: false, rate: { m: 0, s: 0 } })), 'one-shot (loop off) without bursts');
  assert.equal(unsupported(sys({ loop: false, prewarm: false, bursts: [{ t: 0, n: { m: 0, s: 1 }, cycles: 1 }] })), 'one-shot with bursts and an emission rate');
  assert.equal(unsupported(sys({ speedMul: 0 })), 'simulation speed 0');
  assert.equal(unsupported(sys({ scaling: 2 })), 'scaling mode 2');
  assert.equal(unsupported(sys({ mods: { limit: { mag: { m: 1, s: 1, c: [] } } } })), 'limit velocity mode');
  assert.equal(unsupported(sys({ mods: { trails: {} } })), 'trails');
  assert.equal(unsupported(sys({ mods: { velOL: { x: { m: 1, s: 1, c: [] } } } })), 'velocity over lifetime mode');
  assert.equal(unsupported(sys({ mods: { velOL: { y: { m: 0, s: 1 }, radial: { m: 0, s: 2 } } } })), 'velocity over lifetime mode');
  assert.equal(unsupported(sys({ mods: { colorOL: { m: 1, g: { c: [[0, 1, 1, 0.4], [1, 1, 0.5, 0]], a: [[0, 1], [1, 0]] } } } })), 'colour over lifetime');
  assert.equal(unsupported(sys({ shape: { type: 10 } })), 'shape 10');
  assert.equal(unsupported(sys({ shape: { ...sys().shape, randDir: 0.5 } })), 'shape spread or random direction');
  const fx = particleHolder(pack, holder([sys(), sys({ bursts: [{ t: 0 }] })]), { len });
  assert.deepEqual(fx?.skipped, [{ name: 'p2', why: 'bursts on a looping system' }]);
  assert.equal(particleHolder(pack, { name: 'x' }, { len }), null, 'no UIParticle, nothing');
  assert.equal(PARTICLE_UNIT, 100);
});

/** A one-shot burst system like the shop's special-refresh stars (particle_star1): box, no speed, rising by velocity over lifetime. @param {object} [over] */
const star = (over = {}) => sys({
  loop: false, prewarm: false, rate: { m: 0, s: 0 }, speed: { m: 0, s: 0 }, life: { m: 3, s: 1.3, n: 0.7 }, max: 20,
  bursts: [{ t: 0.0667, n: { m: 0, s: 3 }, cycles: 5, interval: 0.01, p: 1 }],
  shape: { type: 5, pos: [0, 0, 0], rotE: [0, 0, 0], scale: [6.64, 1.25, 1] },
  mods: {
    sizeOL: { x: { m: 2, s: 1, c: [[0, 0, 0, 0], [0.1, 1, 0, 0], [1, 0, 0, 0]], d: [[0, 0, 0, 0], [0.5, 0.5, 0, 0], [1, 0, 0, 0]] } },
    colorOL: { m: 1, g: { c: [[0, 1, 1, 1], [1, 1, 1, 1]], a: [[0, 0], [0.13, 1], [0.84, 1], [1, 0]], mode: 0 } },
    velOL: { x: { m: 3, s: 0, n: 0 }, y: { m: 3, s: 0.05, n: 0.2 }, z: { m: 3, s: 0, n: 0 }, world: false, radial: { m: 0, s: 0 }, orbZ: { m: 0, s: 0 }, speedMul: { m: 0, s: 1 } },
  },
  ...over,
});

test('a one-shot burst system: one slot per particle its bursts emit, played once from its burst time, rising by its velocity over lifetime (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 입자)', () => {
  assert.equal(unsupported(star()), null);
  // a holder stretched over its place (the shop's root_fx/particle_ctrl), off in the prefab until a clip switches it on
  const h = { name: 'ctrl', active: false, uiParticle: { scale: [1, 1, 1] }, rect: { anchors: { min: [0, 0], max: [1, 1] }, sizeDelta: [0, 0] },
    fx: { loop: false, render: { mode: 5, mat: null } },
    children: [
      { name: 'star1', fx: star(), rect: { anchors: { min: [0.5, 0.5], max: [0.5, 0.5] }, anchoredPosition: [0, 17] } },
      { name: 'star2', fx: star({ bursts: [{ t: 0, n: { m: 0, s: 1 }, cycles: 1, interval: 0.01, p: 1 }], max: 1, shape: { type: 0, radius: 0.0001, thick: 1 },
        mods: { colorOL: star().mods.colorOL, velOL: { x: { m: 0, s: 0 }, y: { m: 0, s: 0.05 }, z: { m: 0, s: 0 } } } }), rect: { anchors: { min: [0, 0.5], max: [0, 0.5] }, anchoredPosition: [139.5, 61.5] } },
      { name: 'capped', fx: star({ max: 4 }), rect: {} },
    ] };
  const fx = particleHolder(pack, h, { len });
  assert.ok(fx);
  assert.deepEqual(fx.skipped, []);
  assert.equal(fx.style, 'width:100%;height:100%', 'a stretched holder takes its place\'s size');
  const slots = fx.layers.flatMap((l) => l.slots);
  const of = (/** @type {string} */ n) => slots.filter((s) => s.name === n);
  assert.equal(of('star1').length, 15, 'burst of 3 × 5 cycles');
  assert.equal(of('star2').length, 1);
  assert.equal(of('capped').length, 4, 'no more than max alive at once');
  assert.deepEqual([...new Set(of('star1').map((s) => s.delay))], [67, 77, 87, 97, 107], 'each from its cycle\'s time');
  for (const s of slots) {
    assert.ok(s.once, `${s.name}: played once`);
    assert.equal(s.frames[0].opacity, '0');
    assert.equal(s.frames[s.frames.length - 1].opacity, '0');
    assert.deepEqual(stillOf(s), { transform: 'translate(0%,0%) scale(0)', opacity: '0' }, 'a one-shot holds no frame');
  }
  const y = (/** @type {string} */ tr) => Number(/translate\([^,]+,(-?[\d.]+)%/.exec(tr)?.[1]);
  for (const s of of('star1')) assert.ok(y(s.frames[12].transform) < y(s.frames[0].transform), 'velocity over lifetime y lifts it');
  // places: star1 at the box's centre 17 up, star2 at the left edge 139.5 in and 61.5 up
  const s1 = of('star1')[0].style, s2 = of('star2')[0].style;
  assert.match(s1, /left:calc\(50% \+ -?[\d.]+px\);top:calc\(50% \+ -?[\d.]+px\)/);
  const box2 = Number(/width:([\d.]+)px/.exec(s2)?.[1]);
  const m2 = /left:(-?[\d.]+)px;top:calc\(50% \+ (-?[\d.]+)px\)/.exec(s2);
  assert.ok(m2 && Math.abs(Number(m2[1]) - (139.5 - box2 / 2)) < 0.01 && Math.abs(Number(m2[2]) - (-61.5 - box2 / 2)) < 0.01, `star2 at the left edge: ${s2}`);
});

/** A one-shot burst like the round start's spot: cone base, simulation speed 2, limit velocity, scaled by the hierarchy. @param {object} [over] */
const spot = (over = {}) => sys({
  loop: false, prewarm: false, rate: { m: 0, s: 0 }, speedMul: 2, scaling: 0, max: 20,
  life: { m: 3, s: 0.3, n: 0.68 }, speed: { m: 3, s: 12, n: 1 }, size: { m: 3, s: 0.2, n: 0.4 }, color: { m: 0, a: [0.97, 0.72, 0.04, 1] },
  bursts: [{ t: 0, n: { m: 0, s: 6 }, cycles: 1, interval: 0.01, p: 1 }, { t: 0.14, n: { m: 0, s: 6 }, cycles: 1, interval: 0.01, p: 1 },
    { t: 0.26, n: { m: 0, s: 10 }, cycles: 1, interval: 0.01, p: 1 }],
  shape: { type: 4, radius: 0.54, angle: 6.1, arc: 360, thick: 0, length: 3, pos: [0, 0, 0], rotE: [0, 0, 0], scale: [2.7, 1.14, 0] },
  mods: {
    sizeOL: { x: { m: 1, s: 1, c: [[0, 0.74, 0, 0], [0.14, 1, 0, 0], [1, 0.68, 0, 0]] } },
    colorOL: { m: 1, g: { c: [[0, 1, 1, 1], [1, 1, 1, 1]], a: [[0, 0], [0.1324, 1], [0.2912, 0], [0.4676, 1], [0.6794, 0], [0.8177, 1], [1, 0]], mode: 0 } },
    limit: { mag: { m: 3, s: 4, n: 1 }, dampen: 0.88, drag: { m: 0, s: 6.9 } },
  },
  render: { mode: 0, order: 0, mat: { name: 'mat_fx_spot', tex: 'white' } },
  ...over,
});
/** The round start's holder: a 100 × 100 UIParticle with the system on a plain node of scale 20. @param {object} fx @param {number[]} [scale] */
const spotHolder = (fx, scale = [20, 20, 0], ui = 1) => ({ name: 'ui_particle', uiParticle: { scale: [ui, ui, ui] }, rect: { sizeDelta: [100, 100] },
  children: [{ name: 'spot', scale, fx }] });

test('a burst at simulation speed 2 with limit velocity on a cone base, scaled by its node (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 입자)', () => {
  assert.equal(unsupported(spot()), null);
  const fx = particleHolder(pack, spotHolder(spot()), { len });
  assert.ok(fx);
  assert.deepEqual(fx.skipped, []);
  assert.doesNotMatch(fx.layers[0].style, /mix-blend-mode/, 'an alpha-blend material, no screen');
  const slots = fx.layers.flatMap((l) => l.slots);
  assert.equal(slots.length, 20, '6 + 6 + 10 emitted, no more than max 20 alive at once');
  assert.deepEqual([...new Set(slots.map((s) => s.delay))], [0, 70, 130], 'burst times at twice the speed');
  for (const s of slots) {
    assert.ok(s.once && s.ms >= 150 && s.ms <= 340, `${s.name}: one life of 0.3–0.68 s at twice the speed (${s.ms} ms)`);
    const w = Number(/width:([\d.]+)px/.exec(s.style)?.[1]);
    assert.ok(w >= 0.2 * 20 - 0.01 && w <= 0.4 * 20 + 0.01, `the hierarchy scale 20 is the unit, not PARTICLE_UNIT (${w})`);
    assert.equal(Math.max(...s.frames.map((f) => Number(f.opacity))), 1, 'the flicker reaches its alpha keys');
  }
  // on the ellipse 0.54 × (2.7, 1.14) × 20 round the holder's centre, moving outward and slowed by the limit
  const at = (/** @type {typeof slots[0]} */ s, /** @type {number} */ i) => {
    const [, x, y] = /translate\((-?[\d.]+)%,(-?[\d.]+)%\)/.exec(s.frames[i].transform) || [];
    const w = Number(/width:([\d.]+)px/.exec(s.style)?.[1]);
    return [Number(x) * w / 100, -Number(y) * w / 100];
  };
  /** Mean distance moved over a life. @param {typeof slots} set */
  const moved = (set) => set.reduce((sum, s) => { const [x0, y0] = at(s, 0); const [x1, y1] = at(s, s.frames.length - 1); return sum + Math.hypot(x1 - x0, y1 - y0); }, 0) / set.length;
  for (const [j, s] of slots.entries()) {
    const [x0, y0] = at(s, 0);
    assert.ok(Math.abs((x0 / 29.16) ** 2 + (y0 / 12.31) ** 2 - 1) < 0.01, `${s.name} ${j} starts on the base's edge: ${x0}, ${y0}`);
    const [x1, y1] = at(s, s.frames.length - 1);
    assert.ok(x1 * x0 + y1 * y0 > x0 * x0 + y0 * y0, 'it moves outward');
  }
  const free = particleHolder(pack, spotHolder(spot({ mods: { ...spot().mods, limit: undefined } })), { len })?.layers[0].slots || [];
  assert.ok(moved(slots) < moved(free) / 2, `the limit and drag slow it (${moved(slots)} vs ${moved(free)} free)`);
  assert.deepEqual(particleHolder(pack, spotHolder(spot(), [20, 10, 1]), { len })?.skipped, [{ name: 'spot', why: 'a node scale that differs between x and y' }]);
  // the holder's UIParticle scale does not size the particles (the client bakes the world geometry into the holder's
  // space; its scale only moves a world-space system while it simulates): the countdown's holder is 10 with a node of 104
  const tenfold = particleHolder(pack, spotHolder(spot(), [20, 20, 0], 10), { len })?.layers[0].slots || [];
  assert.deepEqual(tenfold.map((s) => s.style), slots.map((s) => s.style),
    'UIParticle scale 10 draws as 1 — see docs/rules/ui.md 「우르수스 단결단 테마 HUD」 입자 (단위)');
});

test('a system on a plain Transform sits at the holder\'s pivot plus its pos; without a shape it emits from its origin along +z (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 입자)', () => {
  // the countdown's light: one particle of life 0.6 at speed 1, no shape module, its node a Transform (no rect) at
  // (−4.6, −4.1) with scale 104 under a 0 × 0 holder of UIParticle scale 10
  const light = sys({
    loop: false, prewarm: false, rate: { m: 0, s: 0 }, scaling: 0, max: 1, life: { m: 0, s: 0.6 }, speed: { m: 0, s: 1 }, size: { m: 0, s: 1 },
    color: { m: 0, a: [1, 1, 1, 1] }, bursts: [{ t: 0, n: { m: 0, s: 1 }, cycles: 1, interval: 0.01, p: 1 }], shape: undefined, seed: -920240111,
    mods: { colorOL: { m: 1, g: { c: [[0, 1, 1, 1], [1, 1, 1, 1]], a: [[0, 0], [0.222, 1], [0.5603, 1], [0.8254, 0.298], [1, 0]], mode: 0 } } },
    render: { mode: 0, order: 0, mat: { name: 'mat_fx_ready_filled', tex: 'ready' } },
  });
  assert.equal(unsupported(light), null, 'no shape is not "shape undefined"');
  const h = (/** @type {number[]} */ pivot) => ({ name: 'ui_particle', uiParticle: { scale: [10, 10, 10] },
    rect: { anchors: { min: [0.5, 0.5], max: [0.5, 0.5] }, pivot, sizeDelta: [0, 0], anchoredPosition: [0, 0] },
    children: [{ name: 'light', fx: light, pos: [-4.6, -4.1, 0], scale: [104, 104, 1] }] });
  const fx = particleHolder(pack, h([0.5, 0.5]), { len });
  assert.ok(fx);
  assert.deepEqual(fx.skipped, []);
  const slots = fx.layers.flatMap((l) => l.slots);
  assert.equal(slots.length, 1, 'one particle');
  const [s] = slots;
  assert.ok(s.once && s.ms === 600 && s.delay === 0, `played once for its life 0.6 s from 0 (${s.ms}, ${s.delay})`);
  // one 104 quad centred 4.6 left and 4.1 up (CSS down −4.1) of the holder's pivot
  assert.match(s.style, /left:-56\.6px;top:-47\.9px;width:104px;height:104px/, `placed by pos, not at the holder's centre: ${s.style}`);
  assert.ok(s.frames.every((f) => /^translate\(0%,0%\)/.test(String(f.transform))), 'along +z: it does not move on the canvas');
  // the parent's pivot, not its centre: a holder of 40 × 20 pivoted at its left bottom
  const off = particleHolder(pack, { ...h([0, 0]), rect: { ...h([0, 0]).rect, sizeDelta: [40, 20] } }, { len })?.layers[0].slots[0];
  assert.match(String(off?.style), /left:-56\.6px;top:-27\.9px;/, `from the pivot (0, 20 down) of the holder box, 4.1 up: ${off?.style}`);
});

test('a UI-Fx-Common system: the texture\'s own colour, its colour over the life as the dissolves\' thresholds drawn as alpha; what it cannot draw is skipped (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 입자)', () => {
  // the countdown's light: _RgbCtrl 1, a textured first dissolve (smooth 0.013) and an untextured second
  const fxc = { rgbCtrl: 1, intensity: 1, dissolve: 1, cut: [{ tex: 1, thr: -1, smooth: 0.013, invert: 0 }, { tex: 0, thr: 0, smooth: 0.3, invert: 0 }], base: 0, mask: 0, distortion: 0, channel: 0, anim: 0 };
  const mat = { name: 'mat_fx_ready_filled', tex: 'ready', shader: 'Torappu/UI/UI-Fx-Common', fxc };
  const c = [[0, 1, 1, 0], [0.25, 1, 1, 0], [0.5, 1, 0.75, 0], [0.75, 1, 0.25, 0]];
  const one = (/** @type {object} */ over = {}) => sys({
    loop: false, prewarm: false, rate: { m: 0, s: 0 }, max: 1, life: { m: 0, s: 1 }, speed: { m: 0, s: 0 }, size: { m: 0, s: 1 },
    color: { m: 0, a: [1, 1, 1, 1] }, bursts: [{ t: 0, n: { m: 0, s: 1 }, cycles: 1, p: 1 }], shape: undefined, seed: 1,
    mods: { colorOL: { m: 1, g: { c, a: [[0, 1], [1, 1]], mode: 0 } } }, render: { mode: 0, order: 0, mat }, ...over,
  });
  assert.equal(unsupported(one()), null, 'its colour keys are thresholds');
  assert.equal(unsupported(one({ render: { mode: 0, mat: { ...mat, shader: undefined } } })), 'colour over lifetime', 'AlphaBlend (no shader named) keeps one colour a slot');
  assert.equal(unsupported(one({ render: { mode: 0, mat: { ...mat, shader: 'Torappu/UI/Other' } } })), 'shader Torappu/UI/Other');
  for (const k of ['base', 'mask', 'distortion', 'channel', 'anim']) {
    assert.equal(unsupported(one({ render: { mode: 0, mat: { ...mat, fxc: { ...fxc, [k]: 1 } } } })), `UI-Fx-Common ${k}`);
  }
  assert.equal(unsupported(one({ render: { mode: 0, mat: { ...mat, fxc: { ...fxc, rgbCtrl: 0 } } } })), 'UI-Fx-Common without _RgbCtrl');
  assert.equal(unsupported(one({ render: { mode: 0, mat: { ...mat, tint: '#FF8000' } } })), 'UI-Fx-Common colour');
  assert.equal(unsupported(one({ render: { mode: 0, mat: { ...mat, fxc: { ...fxc, intensity: 2 } } } })), 'UI-Fx-Common intensity');
  const h = (/** @type {object} */ fx) => ({ name: 'ui_particle', uiParticle: {}, rect: { sizeDelta: [0, 0] }, children: [{ name: 'light', fx, pos: [0, 0, 0], scale: [100, 100, 1] }] });
  const [s] = particleHolder(pack, h(one()), { len })?.layers[0].slots || [];
  assert.ok(s, 'drawn');
  assert.match(s.style, /background:url\("\/t\/ready\.webp"\) center \/ 100% 100% no-repeat/, `the texture as its own colour: ${s.style}`);
  assert.doesNotMatch(s.style, /mask:|background-color/);
  const op = (/** @type {number} */ o) => Number(s.frames.find((f) => Math.abs(Number(f.offset) - o) < 1e-4)?.opacity);
  // threshold 2g − 1 over an even noise: g 1 → 1 (nothing left), 0.75 → 0.5 (about half), 0.25 → −0.5 (all)
  assert.equal(op(0.25), 0, 'green 1 dissolves it all (the colour key is a keyframe)');
  assert.ok(Math.abs(op(0.5) - 0.5) < 0.01, `green 0.75 leaves half the even noise (${op(0.5)})`);
  assert.equal(op(0.75), 1, 'green 0.25 leaves all');
  // blue is the second threshold: an untextured dissolve reads white, so blue 1 (threshold 1) dissolves it
  const blue = one({ mods: { colorOL: { m: 1, g: { c: c.map(([t, r, g]) => [t, r, g, 1]), a: [[0, 1], [1, 1]], mode: 0 } } } });
  assert.ok(particleHolder(pack, h(blue), { len })?.layers[0].slots[0].frames.every((f) => Number(f.opacity) === 0), 'blue 1: nothing left');
  // no dissolve: the vertex colour neither colours nor cuts it
  const plain = one({ render: { mode: 0, mat: { ...mat, fxc: { ...fxc, dissolve: 0 } } } });
  assert.ok(particleHolder(pack, h(plain), { len })?.layers[0].slots[0].frames.every((f) => Number(f.opacity) === 1), 'dissolve off: alpha alone');
});
