// test/render/fx-texture-wrap.test.js — the effect textures' Unity wrap modes (2026-10-22, docs/rules/fx.md 「텍스처 반복 방식」):
// tools/local-extract/fx_extract.py writes tex/wrap.json ({ file: [u, v] } for the textures that do not repeat) and
// render/fxplayer.js FxLibrary gives each texture its own mode. Before, every texture repeated: 烛煌 S3's flame (Clamp,
// tiled ×4 and scrolled along its pillar) covered the whole pillar instead of passing along it as one streak.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import os from 'node:os';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FX = path.join(ROOT, 'public/assets/local/fx');

async function lib(wrapOf) {
  const THREE = await import('../../public/vendor/three.module.js');
  const { FxLibrary } = await import('../../public/js/render/fxplayer.js');
  const l = new FxLibrary('/x/');
  l.loader = { load: () => new THREE.Texture() };
  l.wrapOf = wrapOf;
  return { THREE, l };
}

test('a texture takes its listed wrap per axis; an unlisted one repeats', async () => {
  const { THREE, l } = await lib({ 'c.webp': [1, 1], 'u.webp': [0, 1], 'm.webp': [2, 1], 'o.webp': [3, 0] });
  const c = l.texture('c.webp'), u = l.texture('u.webp'), m = l.texture('m.webp'), o = l.texture('o.webp'), r = l.texture('r.webp');
  assert.deepEqual([c.wrapS, c.wrapT], [THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping]);
  assert.deepEqual([u.wrapS, u.wrapT], [THREE.RepeatWrapping, THREE.ClampToEdgeWrapping]);
  assert.deepEqual([m.wrapS, m.wrapT], [THREE.MirroredRepeatWrapping, THREE.ClampToEdgeWrapping]);
  assert.deepEqual([o.wrapS, o.wrapT], [THREE.MirroredRepeatWrapping, THREE.RepeatWrapping]);
  assert.deepEqual([r.wrapS, r.wrapT], [THREE.RepeatWrapping, THREE.RepeatWrapping]);
});

test('a texture listed with one mip level (Texture2D m_MipCount 1) gets no mipmaps and a linear min filter; others keep them', async () => {
  // 2026-12-14, docs/rules/fx.md 「텍스처 반복 방식」: the official effect textures are kept without mipmaps
  const { THREE, l } = await lib({ 's.webp': [1, 0, 1], 'n.webp': [0, 0, 1], 'c.webp': [1, 1] });
  const s = l.texture('s.webp'), n = l.texture('n.webp'), c = l.texture('c.webp'), r = l.texture('r.webp');
  for (const x of [s, n]) assert.deepEqual([x.generateMipmaps, x.minFilter], [false, THREE.LinearFilter]);
  assert.deepEqual([s.wrapS, s.wrapT], [THREE.ClampToEdgeWrapping, THREE.RepeatWrapping], 'its wrap still applies');
  for (const x of [c, r]) assert.deepEqual([x.generateMipmaps, x.minFilter], [true, THREE.LinearMipmapLinearFilter]);
  const { l: l2 } = await lib({ 'p.webp': [0, 0, 1, 0] });
  const p = l2.texture('p.webp');
  assert.deepEqual([p.generateMipmaps, p.minFilter, p.magFilter], [false, THREE.NearestFilter, THREE.NearestFilter], 'm_FilterMode 0 Point');
});

const PY = ['python3', 'python'].find((bin) => spawnSync(bin, ['--version']).status === 0);

test('extract: tex_wrap reads m_MipCount, merge_wraps lists one-level textures as [u, v, 1] (no UnityPy needed)', { skip: !PY && 'no python3' }, () => {
  const tool = path.join(ROOT, 'tools/local-extract');
  const dir = path.join(os.tmpdir(), `fx-wrap-${process.pid}`);
  const code = `import sys, json, types, pathlib\nsys.path.insert(0, ${JSON.stringify(tool)})\nimport fx_extract as f
T = lambda mips, u, v: types.SimpleNamespace(m_MipCount=mips, m_TextureSettings=types.SimpleNamespace(m_WrapU=u, m_WrapV=v))
found = {'one.webp': f.tex_wrap(T(1, 0, 0)), 'clamp.webp': f.tex_wrap(T(9, 1, 0)), 'rep.webp': f.tex_wrap(T(9, 0, 0)), 'both.webp': f.tex_wrap(T(1, 2, 1))}
pt = T(9, 0, 0); pt.m_TextureSettings.m_FilterMode = 0
found['point.webp'] = f.tex_wrap(pt)
out = pathlib.Path(${JSON.stringify(dir)})
f.merge_wraps(found, out=out)
print(json.dumps(json.loads((out / f.WRAP_FILE).read_text())))`;
  const r = spawnSync(PY, ['-c', code], { encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  try {
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), { 'both.webp': [2, 1, 1], 'clamp.webp': [1, 0], 'one.webp': [0, 0, 1], 'point.webp': [0, 0, 0, 0] });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('extract: every extracted texture is listed in its folder\'s wrap.json (the official ones have one mip level)', (t) => {
  // 2026-12-14: enemy_bindings.py --extract wrote textures without merging their wraps — 36 Clamp ones repeated
  const known = new Set(['Default-Particle_70e90f4c.webp']);   // Unity's built-in particle texture: in no pack the walk reads
  let seen = 0;
  for (const dir of [FX, path.join(FX, 'skin')]) {
    const wf = path.join(dir, 'tex/wrap.json');
    if (!existsSync(wf)) continue;
    const wrap = JSON.parse(readFileSync(wf, 'utf8'));
    const missing = readdirSync(path.join(dir, 'tex')).filter((f) => f !== 'wrap.json' && !(f in wrap) && !known.has(f));
    seen += Object.keys(wrap).length;
    assert.deepEqual(missing, [], `${dir}: textures without a wrap.json entry — an extraction path that skips merge_wraps (docs/rules/fx.md 「텍스처 반복 방식」)`);
  }
  if (!seen) t.skip('no local effect extract');
});

test('without a wrap file every texture repeats, as before', async () => {
  const { l } = await lib(undefined);
  const prev = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, json: async () => ({}) });
  try {
    assert.deepEqual(await l.wraps(), {});
  } finally {
    globalThis.fetch = prev;
  }
});

test('extract: 烛煌 S3 flame texture is Clamp and its pillars draw it (when extracted)', (t) => {
  const wf = path.join(FX, 'tex/wrap.json'), hit = path.join(FX, 'blaze2/blaze2_skill_03_hit.json');
  if (!existsSync(wf) || !existsSync(hit)) { t.skip('no local effect extract'); return; }
  const wrap = JSON.parse(readFileSync(wf, 'utf8'));
  for (const v of Object.values(wrap)) {
    assert.ok(Array.isArray(v) && (v.length === 2 ? v[0] || v[1] : v.length === 3 ? v[2] === 1 : v.length === 4 && v[3] === 0),
      'listed: the non-repeating textures [u, v], those with one mip level [u, v, 1], the point-filtered ones [u, v, 0 | 1, 0]');
  }
  const def = JSON.parse(readFileSync(hit, 'utf8'));
  const img = def.materials['skill3_hit 4_503a5f25'].tex._MainTex.img;
  assert.deepEqual(wrap[img].slice(0, 2), [1, 1]);
});

test('uv tween: a map the client keeps to its fraction (protect*UV / an Advance\'s tweenRepeat) wraps into [0, 1); another grows', async () => {
  const THREE = await import('../../public/vendor/three.module.js');
  const fxp = await import('../../public/js/render/fxplayer.js');
  const node = (name, parent, extra = {}) => ({ name, parent, active: true, pos: [0, 0, 0], rot: [0, 0, 0, 1], scale: [1, 1, 1], ...extra });
  const tri = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2]); return g; };
  const mat = { shader: 'Torappu/Particles/Disturb/Disturb Origin', tex: { _MainTex: { img: 'x.webp', tiling: [1, 1], offset: [0, 0] }, _DisturTex: { img: 'y.webp', tiling: [1, 1], offset: [0, 0] } }, floats: {}, colors: {} };
  const def = { name: 't', duration: 0, materials: { m: mat }, clips: [], geoms: new Proxy({}, { get: () => tri() }), lib: { texture: () => new THREE.Texture() },
    nodes: [node('t', -1), node('ring', 0, { mesh: { mesh: 'g', mat: 'm', order: 0 }, uvt: { maps: [['_MainTex', 0.6, -0.4, 1], ['_DisturTex', 0.6, 0]] } })] };
  const inst = new fxp.FxInstance(def, { quality: 'high' });
  inst.update(2.5);
  const u = inst.meshMats[1].uniforms;
  assert.ok(Math.abs(u.uMainST.value.z - 0.5) < 1e-6, `main x frac(1.5) = 0.5: ${u.uMainST.value.z}`);
  assert.ok(Math.abs(u.uMainST.value.w - 0) < 1e-6, `main y frac(−1) = 0: ${u.uMainST.value.w}`);
  assert.ok(Math.abs(u.uDisturbST.value.z - 1.5) < 1e-6, `noise grows: ${u.uDisturbST.value.z}`);
  inst.dispose();
});

test('shader: the scroll terms take their fraction and the UVTween family its whole scrolled uv (client shader)', async () => {
  const src = readFileSync(path.join(ROOT, 'public/js/render/fxplayer.js'), 'utf8');
  assert.match(src, /uv \+= fract\(uMainSpeed \* uTime\)/);
  assert.match(src, /if \(uFracUV\) uv = fract\(uv\)/);
  assert.match(src, /uFracUV: \{ value: disMode === 0 && tween \}/);
  assert.doesNotMatch(src, /[+] u(Main|Disturb|Dissolve)Speed \* uTime/);
});
