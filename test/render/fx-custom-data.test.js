// test/render/fx-custom-data.test.js — the particle custom data as the client's (CustomData) shaders read it (docs/rules/fx.md
// 「공식 전투 이펙트」 「사용자 정점 스트림」, 2026-12-14, both clients): the custom-stream variant is chosen by the material keyword
// `_HGCUSTOMVERTEXSTREAM_ON` and exists only in the (CustomData) family; custom1.xy moves the main uv, custom1.zw the dissolve
// uv, custom2.zw the noise uv, custom2.x adds to the dissolve amount, custom2.y to the noise strength (Dissolve(CustomData):
// to the border, saturated). Disturb/Disturb(CustomData) weighs the noise shift by _WeightTex and has no main-uv influence.
// Before, custom1.zw was taken for extra distortion (an assumption from the curves) and custom2.yzw were dropped.

import { test } from 'node:test';
import assert from 'node:assert/strict';

const THREE = await import('../../public/vendor/three.module.js');
const fxp = await import('../../public/js/render/fxplayer.js');

const k0 = (s) => ({ m: 0, s });
const ps = { dur: 1, loop: true, delay: k0(0), speedMul: 1, space: 0, scaling: 1, prewarm: false, life: k0(0.5), speed: k0(0), color: { m: 0, a: [1, 1, 1, 1] },
  size: k0(1), rot: k0(0), max: 4, gravity: k0(0), flipRot: 0, rate: k0(10), bursts: [], mods: {},
  render: { mode: 0, mesh: null, mat: 'm', lengthScale: 2, velScale: 0, align: 0, pivot: [0, 0, 0], order: 0, fudge: 0, maxSize: 2, streams: [0, 1, 3, 4, 34, 38], ownStreams: 1 } };
const node = (name, parent, extra = {}) => ({ name, parent, active: true, pos: [0, 0, 0], rot: [0, 0, 0, 1], scale: [1, 1, 1], ...extra });
const T = (img) => ({ img, tiling: [1, 1], offset: [0, 0] });
const ON = ['_HGCUSTOMVERTEXSTREAM_ON'];

/** The uniforms of one particle system drawn with material `mat`. */
function uniformsOf(mat) {
  const def = { name: 't', duration: 0, materials: { m: mat }, clips: [], geoms: {}, lib: { texture: () => new THREE.Texture() },
    nodes: [node('t', -1), node('p', 0, { ps })] };
  const inst = new fxp.FxInstance(def, { quality: 'high' });
  const u = inst.systems[0].material.uniforms;
  const out = { custom: u.uCustom.value, border: u.uCustomBorder.value, weight: u.uHasWeight.value, main: u.uDisturbMain.value };
  inst.dispose();
  return out;
}

test('the custom-stream variant: the (CustomData) family with the keyword, not the toggle value or another shader', () => {
  for (const shader of ['Torappu/Particles/Ram/Disturb(CustomData)', 'Torappu/Particles/Disturb/Disturb(CustomData)', 'Torappu/Particles/ZDistort/Disturb(CustomData)',
    'Torappu/Particles/Dissolve/Dissolve(CustomData)', 'Torappu/Particles-L2D/Ram/Disturb(CustomData)', 'Torappu/Particles-L2D/Disturb/Disturb(CustomData)']) {
    assert.equal(uniformsOf({ shader, tex: { _MainTex: T('a') }, floats: { _HGCustomVertexStream: 0 }, colors: {}, keywords: ON }).custom, true, `${shader} with the keyword (its toggle value 0)`);
    assert.equal(uniformsOf({ shader, tex: { _MainTex: T('a') }, floats: { _HGCustomVertexStream: 1 }, colors: {}, keywords: null }).custom, false, `${shader} without the keyword`);
  }
  // AlphaBlend / Additive have no custom-stream variant in either client: a toggle value or keyword left on the material is not read
  for (const shader of ['Torappu/Particles/AlphaBlend', 'Torappu/Particles/Additive']) {
    assert.equal(uniformsOf({ shader, tex: { _MainTex: T('a') }, floats: { _HGCustomVertexStream: 1 }, colors: {}, keywords: ON }).custom, false, shader);
  }
});

test('custom2.y: the border of Dissolve(CustomData), the noise strength elsewhere', () => {
  assert.equal(uniformsOf({ shader: 'Torappu/Particles/Dissolve/Dissolve(CustomData)', tex: { _MainTex: T('a'), _DissolveTex: T('d') }, floats: {}, colors: {}, keywords: ON }).border, true);
  assert.equal(uniformsOf({ shader: 'Torappu/Particles/Dissolve/Dissolve(CustomData)', tex: { _MainTex: T('a'), _DissolveTex: T('d') }, floats: {}, colors: {}, keywords: null }).border, false);
  assert.equal(uniformsOf({ shader: 'Torappu/Particles/Ram/Disturb(CustomData)', tex: { _MainTex: T('a'), _DissolveTex: T('d') }, floats: {}, colors: {}, keywords: ON }).border, false);
});

test('Disturb/Disturb(CustomData): the _WeightTex weight, the whole shift on the main uv', () => {
  const d = uniformsOf({ shader: 'Torappu/Particles/Disturb/Disturb(CustomData)', tex: { _MainTex: T('a'), _DisturbTex: T('n'), _WeightTex: T('w') }, floats: { _DisturbInfluenceMainUV: 0.39 }, colors: {}, keywords: ON });
  assert.equal(d.weight, true, 'its weight texture is read');
  assert.equal(d.main, 1, 'a _DisturbInfluenceMainUV left on the material is not read');
  // the Ram family declares the influence and has no weight
  const r = uniformsOf({ shader: 'Torappu/Particles/Ram/Disturb(CustomData)', tex: { _MainTex: T('a'), _DisturbTex: T('n') }, floats: { _DisturbInfluenceMainUV: 0.39 }, colors: {}, keywords: ON });
  assert.equal(r.weight, false);
  assert.equal(r.main, 0.39);
});

test('the fragment stage puts each custom slot where the client shaders do', () => {
  const src = fxp.programVariants()[0].children[0].material.fragmentShader;
  assert.match(src, /if \(uCustom\) uv \+= vC1\.xy;/, 'custom1.xy: the main uv');
  assert.match(src, /if \(uCustom\) suv \+= vC1\.zw;\s*if \(uUVRot\) suv = rotUV\(suv, uRot1\);/, 'custom1.zw: the dissolve uv, before its rotation');
  assert.match(src, /if \(uCustom\) duv \+= vC2\.zw;\s*if \(uUVRot\) duv = rotUV\(duv, uRot3\);/, 'custom2.zw: the noise uv, before its rotation');
  assert.match(src, /uDisturbStr \+ \(uCustom \? vec2\(vC2\.y\)/, 'custom2.y: the noise strength, both axes');
  assert.match(src, /uAmount \+ \(uCustom \? vC2\.x/, 'custom2.x: the dissolve amount');
  assert.match(src, /uCustomBorder \? clamp\(uBorder \+ vC2\.y, 0\.0, 1\.0\)/, 'Dissolve(CustomData): custom2.y on the border, saturated');
  assert.doesNotMatch(src, /vC1\.zw\s*:/, 'custom1.zw is not a distortion strength (docs/rules/fx.md 「사용자 정점 스트림」)');
});
