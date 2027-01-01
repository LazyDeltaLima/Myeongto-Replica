// The parts of the battle windows drawn with an official material (ui/windowFx.js, docs/rules/ui.md 「공식 창이 뜨고 닫히는 모습」):
// every part of the generated table has a stage the page draws, and the stages' arithmetic is the client shaders'.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { windowFxPicture, fxPartAt } from '../../public/js/ui/windowFx.js';
import { WINDOW_FX } from '../../public/js/ui/windowFxData.js';
import { materialPixel, materialTextures, graphicMaterial } from '../../public/js/ui/uiMaterial.js';
import { particleHolder, unsupported } from '../../public/js/ui/prefab/particles.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const RULE = 'docs/rules/ui.md 「공식 창이 뜨고 닫히는 모습」';
const white = () => [1, 1, 1, 1];
const near = (/** @type {number} */ a, /** @type {number} */ b, /** @type {string} */ m) => assert.ok(Math.abs(a - b) < 2e-3, `${m}: ${a} ≠ ${b}`);

test('every part of the table is drawn by a window, with a stage and textures the extraction takes', () => {
  const src = ['battleArt.js', 'phaseArt.js'].map((f) => readFileSync(path.join(ROOT, 'public/js/ui', f), 'utf8')).join('');
  const jobs = readFileSync(path.join(ROOT, 'tools/local-extract/extract.py'), 'utf8');
  const takes = [...jobs.matchAll(/'ui\/(?:fxcommon|battlefx)', \{'Texture2D'\}, r'(.+?)'\)/g)].map((m) => new RegExp(m[1]));
  assert.equal(takes.length, 2);
  // the boss openings name theirs by the window (`fx`) and the team's size
  const named = (/** @type {string} */ id) => src.includes(id) || src.includes(`\${fx}-${id.slice(2).replace(/\d$/, '')}`) || (/^m[234]-line\d$/.test(id) && src.includes('}-line${'));
  const ids = Object.keys(WINDOW_FX.parts);
  assert.ok(ids.length >= 47);
  for (const id of ids) {
    const pic = windowFxPicture(id);
    assert.ok(pic, `${id}: a shader, keyword or value ui/uiMaterial.js does not draw — ${RULE}`);
    assert.ok(named(id), `${id} is in no window`);
    for (const n of materialTextures(pic.mat)) {
      if (WINDOW_FX.sprites[n].uv && !n.startsWith('img_uifx_')) continue; // a sprite of the battle bundle: ui/battle takes them all
      assert.ok(takes.some((re) => re.test(n)), `${n}: extract.py takes it`);
    }
  }
  for (const [id, p] of Object.entries(WINDOW_FX.particles)) {
    assert.equal(unsupported(p.fx), null, id);
    assert.ok(src.includes(`id="${id}"`), `${id} is in no window`);
  }
});

test('the dissolve: the full clear\'s icon is gone at vertex green 0, whole at 1', () => {
  const pic = windowFxPicture('e3-win');
  assert.ok(pic);
  const a = (/** @type {number} */ g, /** @type {number} */ d) => materialPixel(pic.mat, [1, g, 1, 1], 0.5, 0.5, (n) => (n === 'icon_win_boss' ? white() : [d, d, d, 1]))[3];
  for (const d of [0, 0.5, 1]) { near(a(0, d), 0, 'gone'); near(a(1, d), 1, 'whole'); }
  // by hand: S 0.409, k = 0.5, d · mask = 0.25
  const t = 0.55 - 1.05 * (0.5 * (1.05 - 0.409) + 0.2045);
  const x = Math.min(1, Math.max(0, (0.25 + 2 * t - 0.409) / (1 - 0.818)));
  near(a(0.5, 0.5), x * x * (3 - 2 * x), 'half way');
  // the clip: invisible until 0.7 s, whole from 1.333 s
  assert.equal(fxPartAt(pic.part, 0.6).vc[1], 0);
  near(fxPartAt(pic.part, 1.34).vc[1], 1, 'the clip\'s green');
});

test('the ring: a circle 1.5 % thick at the end, moved by the clip\'s two radii', () => {
  const pic = windowFxPicture('e1-ring');
  assert.ok(pic);
  assert.deepEqual(fxPartAt(pic.part, 1).values.map(([k, v]) => [k, Number(v.toFixed(3))]), [['_OutStep', 0.494], ['_InStep', 0.49]]);
  const a = (/** @type {number} */ r) => materialPixel(pic.mat, [0, 0, 0, 1], 0.5 + r, 0.5, white)[3];
  near(a(0.3), 0, 'inside'); near(a(0.496), 0, 'outside');
  const e = (/** @type {number} */ k) => k * k * (3 - 2 * k);
  near(a(0.487), e(0.7) - e(0.3), 'on the ring');
});

test('the flowing side light: twice its picture at half colour, pushed by the noise', () => {
  const pic = windowFxPicture('e3-side');
  assert.ok(pic);
  /** @type {number[][]} */
  const at = [];
  const px = materialPixel(pic.mat, [1, 1, 1, 0.5], 0.5, 0.5, (n, u, v) => { if (n === 'bg_side_effect') at.push([u, v]); return n === 'uifx_dissolve_2' ? [0.5, 0, 0, 1] : [0.6, 0.6, 0.6, 1]; }, 1);
  near(px[0], 0.6, 'rgb'); near(px[3], 0.5, 'alpha');
  near(at[0][0], 0.5 + 0.06 * 0.5, 'u'); near(at[0][1], 0.5 - 0.2 + 0.29 * 0.5, 'v');
});

test('a part of a shader the page does not draw is left out, not drawn plain', () => {
  const film = { materials: { m: { shader: 'Torappu/UI/Disturb/DisturbDissolve-CustomDirection', floats: {}, colors: {}, textures: { _DisturbTex: { tex: 'x', scale: [1, 1], offset: [0, 0] } } } }, sprites: {} };
  assert.equal(graphicMaterial(film, { color: [1, 1, 1, 1], mat: 'm' }), null);
});

test('the gold pixels: one a thirtieth of a second of the system\'s time, each once; a ray\'s point blinks in steps', () => {
  const slots = (/** @type {string} */ id) => {
    const p = WINDOW_FX.particles[id];
    return particleHolder({ texture: (n) => n }, { uiParticle: {}, rect: { sizeDelta: [0, 0] }, children: [{ name: id, fx: p.fx, scale: p.scale, pos: p.pos }] }, { len: (n) => `${n}px` })?.layers.flatMap((l) => l.slots) || [];
  };
  const dot = slots('dot');
  assert.equal(dot.length, 15);
  assert.ok(dot.every((s) => s.once));
  assert.deepEqual([dot[0].delay, dot[14].delay], [17, 250]); // simulation speed 2
  const point = slots('point');
  assert.equal(point.length, 2);
  const { o, a } = point[0].track;
  const jump = o.findIndex((x, i) => i > 0 && x - o[i - 1] < 1e-3 && Math.abs(a[i] - a[i - 1]) > 0.2);
  assert.ok(jump > 0, 'the alpha jumps');
});

test('a boss opening\'s ring: the circle where its mask passes twice the vertex red, less one, a hard step in the material\'s colour', () => {
  const pic = windowFxPicture('s-round1');
  assert.ok(pic);
  const { vc } = fxPartAt(pic.part, 1);
  const px = (/** @type {number} */ d) => materialPixel(pic.mat, vc, 0.5, 0.5, (n) => (n === 'img_uifx_circle' ? white() : [d, d, d, 1]));
  near(px(0.86)[3], 0, 'inside'); near(px(0.88)[3], 0.2, 'on the ring'); // 2 · 238 ÷ 255 − 1 = 0.867
  near(px(1)[0], 0.13333, 'not the vertex colour'); near(px(1)[1], 0.9098, 'green');
});

test('the light on a blood line: between the two fronts the clip moves, over the sliced picture, held through the co-op opening\'s clips', () => {
  const pic = windowFxPicture('m4-line4');
  assert.ok(pic);
  const lit = (/** @type {number} */ t) => {
    const { vc } = fxPartAt(pic.part, t);
    const on = Array.from({ length: 200 }, (_, k) => (k + 0.5) / 200).filter((u) => materialPixel(pic.mat, vc, u, 0.5, (n, x) => (n === 'team_blood_line_l' ? white() : [x, x, x, 1]))[3] > 0.5);
    return on.length ? [on[0], on[on.length - 1]] : null;
  };
  assert.equal(lit(0.6), null, 'not lit before');
  const a = lit(0.72), b = lit(0.78), end = lit(1.1);
  assert.ok(a && b && end && b[1] > a[1] && end[0] > b[0], 'it runs towards the middle');
  assert.deepEqual(lit(3.5), end, 'its end stays');
  // 213 of the picture's 232 units are its right end: the picture's u 0.9 lies 23.2 units from the right edge of 269.24
  const { slice } = pic.part;
  assert.ok(slice);
  near(1 - (1 - 0.9) * 232 / 269.24, slice[1] + (0.9 - slice[3]) / (1 - slice[3]) * (1 - slice[1]), 'the right end keeps its size');
});

test('the co-op opening\'s parts follow its three clips', () => {
  const pic = windowFxPicture('m-icon');
  assert.ok(pic);
  const g = (/** @type {number} */ t) => fxPartAt(pic.part, t).vc[1];
  near(g(1.6), 0.896, 'the mark black until 1.65 s'); near(g(2.2), 0.129, 'then it burns in'); near(g(3.7), 0.129, 'and stays');
});
