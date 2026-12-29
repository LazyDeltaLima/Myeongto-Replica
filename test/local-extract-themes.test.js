// tools/local-extract/autochess_themes.py + ui_components.py: the official 乌萨斯齐心团 theme (ac_n_iron) of the CN client
// → public/assets/local/themes/ac_n_iron/{prefabs.json, sprites, voice} and the themes/ac_n_iron group of
// data/local-assets.json. The generator stops on what it does not know (CONTRIBUTING section 2): a component no reader
// takes, a layout group / tween / clip curve of an unknown script, a skin_config key or asset it cannot place. The
// helpers run on duck-typed fakes (no UnityPy); the real-output checks skip when nothing was extracted on this machine.
// The theme's colours come from the season's activity table (skinColorDataDict) into prefabs.json `colors`, so the page
// keeps no colour table of its own (docs/rules/ui.md 「우르수스 단결단 테마 HUD」).

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOL = path.join(ROOT, 'tools/local-extract');
const PY = ['python3', 'python'].find((bin) => spawnSync(bin, ['--version']).status === 0);
const ENV = { ...process.env, PYTHONDONTWRITEBYTECODE: '1' };

/** Run python code with the theme tool as `T` and ui_components as `U`, plus fake Unity objects; returns its JSON. */
function py(code) {
  const src = `import sys, json
sys.path.insert(0, ${JSON.stringify(TOOL)})
import autochess_themes as T, ui_components as U
class Ty:
    def __init__(self, name): self.name = name
class Obj:
    def __init__(self, pid, typ, tree): self.path_id, self.type, self._tree = pid, Ty(typ), tree
    def read_typetree(self): return self._tree
def P(pid): return {'m_FileID': 0, 'm_PathID': pid}
def go(objects, pid, name, comps):
    objects[pid] = Obj(pid, 'GameObject', {'m_Name': name, 'm_IsActive': 1, 'm_Component': [{'component': P(c)} for c in comps]})
def rect(objects, pid, owner, kids=()):
    objects[pid] = Obj(pid, 'RectTransform', {'m_GameObject': P(owner), 'm_Children': [P(k) for k in kids],
        'm_AnchorMin': {'x': 0, 'y': 0}, 'm_AnchorMax': {'x': 1, 'y': 1}, 'm_Pivot': {'x': .5, 'y': .5},
        'm_SizeDelta': {'x': 10, 'y': 20}, 'm_AnchoredPosition': {'x': 0, 'y': 0}, 'm_LocalScale': {'x': 1, 'y': 1, 'z': 1}})
def mono(objects, pid, script, fields):
    objects[pid] = Obj(pid, 'MonoBehaviour', {'m_Script': {'m_FileID': 1, 'm_PathID': script}, 'm_Name': '', **fields})
def stops(fn):
    try:
        fn()
    except (T.ThemeError, U.UnknownUI) as err:
        return str(err)
    return None
book = T.SpriteBook(None)
${code}`;
  const r = spawnSync(PY, ['-c', src], { encoding: 'utf8', env: ENV });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

describe('autochess_themes.py stops on what it does not know (no UnityPy needed)', { skip: !PY && 'no python3' }, () => {
  test('a MonoBehaviour no reader takes stops the walk with its script id; an IGNORED_SCRIPTS one passes', () => {
    const r = py(`
o = {}
go(o, 1, 'root', [2, 3]); rect(o, 2, 1); mono(o, 3, 123456789, {'_whatever': 1})
unknown = stops(lambda: T.walk_gameobject(o[1], o, book, 'p'))
o2 = {}
go(o2, 1, 'root', [2, 3]); rect(o2, 2, 1); mono(o2, 3, -9182154752451157865, {'m_Color': {}})
print(json.dumps({'unknown': unknown, 'ignored': T.walk_gameobject(o2[1], o2, book, 'p')}))`);
    assert.match(r.unknown || '', /^p: MonoBehaviour of script 123456789 no reader takes/,
      'an unknown script must stop the extractor (docs: tools/local-extract/autochess_themes.py IGNORED_SCRIPTS)');
    assert.equal(r.ignored.name, 'root');
    assert.deepEqual(r.ignored.rect.sizeDelta, [10, 20]);
  });

  test('a theme read in part: the effect node walked whole, its ancestors only as boxes (an unknown script there is not read); a path the prefab lacks stops', () => {
    const r = py(`
o = {}
go(o, 1, 'root', [2, 3]); rect(o, 2, 1, [5]); mono(o, 3, 123456789, {'_whatever': 1})
go(o, 4, 'fx', [5]); o[5] = Obj(5, 'RectTransform', {'m_GameObject': P(4), 'm_Children': [],
    'm_AnchorMin': {'x': .5, 'y': 0}, 'm_AnchorMax': {'x': .5, 'y': 0}, 'm_Pivot': {'x': .5, 'y': 1}, 'm_SizeDelta': {'x': 7, 'y': 9},
    'm_AnchoredPosition': {'x': 0, 'y': 1}, 'm_LocalScale': {'x': 1, 'y': -1, 'z': 1}})
part = T.walk_part(o[1], o, book, 'shop/card', 'fx')
missing = stops(lambda: T.walk_part(o[1], o, book, 'shop/card', 'nope'))
o2 = dict(o); go(o2, 4, 'fx', [5, 6]); mono(o2, 6, 123456789, {'_whatever': 1})
inside = stops(lambda: T.walk_part(o2[1], o2, book, 'shop/card', 'fx'))
clips = stops(lambda: T.part_clips({'name': 'fx', 'clips': ['loop'], 'children': []}, {}))
tree = lambda *kids: {'name': 'root', 'children': [{'name': 'view', 'children': list(kids)}]}
two = T.merge_part(tree({'name': 'fx'}), tree({'name': 'lock'}))
print(json.dumps({'part': part, 'missing': missing, 'inside': inside, 'clips': clips, 'two': two}))`);
    assert.deepEqual(r.two, { name: 'root', children: [{ name: 'view', children: [{ name: 'fx' }, { name: 'lock' }] }] }, 'two nodes of one prefab share their ancestors');
    assert.equal(r.part.name, 'root');
    assert.deepEqual(r.part.rect.sizeDelta, [10, 20], 'the ancestor keeps its box');
    assert.equal(r.part.scripts, undefined, 'and nothing else of it');
    assert.equal(r.part.children.length, 1);
    assert.deepEqual(r.part.children[0].scale, [1, -1, 1], 'the effect node is walked whole');
    assert.match(r.missing || '', /shop\/card: no child nope/, 'a PARTS path the prefab lacks must stop the extractor (tools/local-extract/autochess_themes.py PARTS)');
    assert.match(r.inside || '', /MonoBehaviour of script 123456789 no reader takes/, 'inside the effect node an unknown script still stops');
    assert.match(r.clips || '', /clips not in the bundle: \['loop'\]/);
  });

  test('a part writes only what its effect node uses: the sprites and materials its own components point at, not its ancestors\' nor the rest of the bundle\'s', () => {
    const r = py(`
o = {}
go(o, 1, 'root', [2, 3]); rect(o, 2, 1, [5]); mono(o, 3, 99, {'m_Sprite': P(10)})
go(o, 4, 'fx', [5, 6]); rect(o, 5, 4, [8]); mono(o, 6, 42, {'m_Sprite': P(11), 'm_Material': P(12), 'm_Other': {'m_FileID': 3, 'm_PathID': 13}})
go(o, 7, 'kid', [8, 9]); rect(o, 8, 7); mono(o, 9, 42, {'m_Sprite': P(14), 'm_Material': P(0)})
o[10] = Obj(10, 'Sprite', {}); o[11] = Obj(11, 'Sprite', {}); o[12] = Obj(12, 'Material', {}); o[14] = Obj(14, 'Sprite', {}); o[15] = Obj(15, 'Sprite', {})
used = T.part_objects(o[1], o, 'shop/card', 'fx')
print(json.dumps({'sprites': sorted(used['Sprite']), 'materials': sorted(used['Material']),
  'missing': stops(lambda: T.part_objects(o[1], o, 'shop/card', 'nope')),
  'key': T.prefab_key('dyn/ui/autochess/[uc]autochessbattle/shop/autochess_shop.prefab', 'ui/autochess/[uc]autochessbattle/'),
  'outside': stops(lambda: T.prefab_key('dyn/ui/other/x.prefab', 'ui/autochess/[uc]autochessbattle/'))}))`);
    assert.deepEqual(r.sprites, [11, 14], 'the node\'s and its children\'s sprites (not the ancestor\'s 10, not the unused 15)');
    assert.deepEqual(r.materials, [12]);
    assert.match(r.missing || '', /shop\/card: no child nope/);
    assert.equal(r.key, 'shop/autochess_shop', '盟约\'s battle bundle keys its prefabs under the bundle root, not Prefabs/');
    assert.match(r.outside || '', /not under ui\/autochess\/\[uc\]autochessbattle\//);
  });

  test('a RawImage keeps its own material: the level-up matte\'s base texture, its tiling, offset and mask', () => {
    const r = py(`
o = {}
go(o, 1, 'matte', [2, 3]); rect(o, 2, 1)
mono(o, 3, 42, {'m_Texture': P(0), 'm_UVRect': {'x': 0, 'y': 0, 'width': 1, 'height': 1}, 'm_Color': {'r': 1, 'g': 1, 'b': 1, 'a': 1}, 'm_Material': P(4)})
o[4] = Obj(4, 'Material', {'m_Name': 'm_lvlup', 'm_SavedProperties': {
    'm_TexEnvs': [['_BaseTex', {'m_Texture': P(5), 'm_Scale': {'x': 1, 'y': 0.8}, 'm_Offset': {'x': 0, 'y': 0.98}}],
                  ['_Mask_Tex', {'m_Texture': P(6), 'm_Scale': {'x': 1, 'y': 1}, 'm_Offset': {'x': 0, 'y': 0}}]],
    'm_Floats': [['_Dst', 1.0]], 'm_Colors': []}})
o[5] = Obj(5, 'Texture2D', {'m_Name': 'matte_grad'}); o[6] = Obj(6, 'Texture2D', {'m_Name': 'mask_screen'})
o2 = {}
go(o2, 1, 'matte', [2, 3]); rect(o2, 2, 1)
mono(o2, 3, 42, {'m_Texture': P(0), 'm_UVRect': {'x': 0, 'y': 0, 'width': 1, 'height': 1}, 'm_Color': {}, 'm_Material': {'m_FileID': 2, 'm_PathID': 9}})
print(json.dumps({'raw': T.walk_gameobject(o[1], o, book, 'p')['raw'], 'ext': stops(lambda: T.walk_gameobject(o2[1], o2, book, 'p'))}))`);
    assert.deepEqual(r.raw.material, { name: 'm_lvlup', fx: 1, blend: 'add', base: 'matte_grad', tile: [1, 0.8], offset: [0, 0.98], mask: 'mask_screen' },
      'ui/shopArt.js ironLevelUp draws the matte from this material (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 상점)');
    assert.match(r.ext || '', /a RawImage material in another bundle/);
  });

  test('a RawImage material\'s base texture in another bundle is exported and named, not dropped (the card\'s same-chess sweep)', () => {
    const r = py(`
class Ext:
    def __init__(self, p): self.path = p
class AF:
    externals = [Ext('archive:/CAB-aaa/CAB-aaa'), Ext('archive:/CAB-fx/CAB-fx')]
o = {}
go(o, 1, 'fx_loop', [2, 3]); rect(o, 2, 1)
mono(o, 3, 42, {'m_Texture': P(0), 'm_UVRect': {'x': 0, 'y': 0, 'width': 1, 'height': 1}, 'm_Color': {'r': 1, 'g': .58, 'b': 0, 'a': .55}, 'm_Material': P(4)})
o[4] = Obj(4, 'Material', {'m_Name': 'm_triple_sweep', 'm_SavedProperties': {
    'm_TexEnvs': [['_BaseTex', {'m_Texture': {'m_FileID': 2, 'm_PathID': 77}, 'm_Scale': {'x': 1, 'y': 0.6}, 'm_Offset': {'x': 0, 'y': -0.41}}]],
    'm_Floats': [['_Dst', 1.0]], 'm_Colors': []}})
for v in o.values(): v.assets_file = AF()
node = T.walk_gameobject(o[1], o, book, 'p')
seen = dict(node['raw']['material'])
class FakeExt:
    def texture(self, ref, dest, done):
        done[(ref['cab'], ref['pid'])] = {'name': 'img_uifx_sweep_03', 'file': 'sprites/tex_img_uifx_sweep_03.webp', 'w': 256, 'h': 256, 'from': 'fx.ab'}
        return done[(ref['cab'], ref['pid'])]
done, tex = {}, {}
T.resolve_externals({'p': node}, {}, FakeExt(), book, '.', done, tex)
lost = stops(lambda: T.resolve_externals({'p': {'name': 'x', 'raw': {'material': {'baseExternal': {'cab': 'c', 'pid': '1'}}}}}, {}, FakeExt(), book))
print(json.dumps({'seen': seen, 'after': node['raw']['material'], 'tex': tex, 'done': len(done), 'lost': lost}))`);
    assert.deepEqual(r.seen.baseExternal, { cab: 'cab-fx', pid: '77' }, 'the walk names the other bundle\'s texture (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 상점)');
    assert.deepEqual(r.after, { name: 'm_triple_sweep', fx: 1, blend: 'add', tile: [1, 0.6], offset: [0, -0.41], base: 'img_uifx_sweep_03' });
    assert.deepEqual(r.tex, { img_uifx_sweep_03: { file: 'sprites/tex_img_uifx_sweep_03.webp', w: 256, h: 256 } });
    assert.equal(r.done, 1, 'the texture joins the theme\'s own cache, so its manifest entry is written');
    assert.match(r.lost || '', /nowhere to write it/);
  });

  test('a material keeps the double-dissolve controls only when its shader is that one (the default level-up outline; m_add carries the same stale floats)', () => {
    const r = py(`
class Ext:
    def __init__(self, p): self.path = p
class AF:
    externals = [Ext('archive:/CAB-aaa/CAB-aaa'), Ext('archive:/CAB-sh/CAB-sh')]
o = {}
floats = [['_ImageControl', 1.0], ['_Dissolve1Smooth', 0.449], ['_Dissolve2Smooth', 1.0], ['_Revert1', 0.0], ['_Revert2', 0.0], ['_Dissolve1Clip', 0.04], ['_Dissolve2Clip', -0.001], ['_ColIntensity', 1.0], ['_Dst', 1.0]]
def mat(pid, name, shader):
    o[pid] = Obj(pid, 'Material', {'m_Name': name, 'm_Shader': {'m_FileID': 2, 'm_PathID': shader}, 'm_SavedProperties': {
        'm_TexEnvs': [['_DissolveTex1', {'m_Texture': {'m_FileID': 1, 'm_PathID': 7}, 'm_Scale': {'x': 1, 'y': 1}, 'm_Offset': {'x': 0, 'y': 0}}]],
        'm_Floats': floats, 'm_Colors': [['_Color', {'r': 0.875, 'g': 1, 'b': 0.98, 'a': 1}]]}})
mat(4, 'm_upgrade_outline', 51); mat(5, 'm_other', 52)
for v in o.values(): v.assets_file = AF()
a = T._material({'m_Material': P(4)}, o, 'an Image')
b = T._material({'m_Material': P(5)}, o, 'an Image')
seen = dict(a)
class FakeExt:
    def shader(self, ref): return T.DOUBLE_DISSOLVE if ref['pid'] == '51' else 'Torappu/UI/UI-Fx-Common'
T.resolve_externals({'p': {'name': 'outline', 'image': {'material': a}, 'children': [{'name': 'x', 'image': {'material': b}}]}}, {}, FakeExt(), book)
print(json.dumps({'seen': sorted(seen), 'a': a, 'b': b}))`);
    assert.ok(r.seen.includes('shaderExternal'), 'the walk names the shader in the shaders bundle');
    assert.deepEqual(r.a.dd, { ctrl: 1, smooth: [0.449, 1], revert: [0, 0], clip: [0.04, -0.001], tex: [1, 0], k: 1 },
      'ui/shopArt.js ironLevelUp draws the outline from these (docs/rules/ui.md 「상점 화면」 레벨 업 빛 — 기본 테마)');
    assert.equal(r.a.tint, '#DFFFFA');
    assert.ok(!('dd' in r.b) && !('shaderExternal' in r.b) && !('shaderExternal' in r.a), 'another shader keeps no dd; the reference is gone either way');
  });

  test('a component type no reader takes stops the walk; CanvasRenderer does not', () => {
    const r = py(`
o = {}
go(o, 1, 'root', [2, 3]); rect(o, 2, 1); o[3] = Obj(3, 'Light', {})
bad = stops(lambda: T.walk_gameobject(o[1], o, book, 'p'))
o[3] = Obj(3, 'CanvasRenderer', {})
print(json.dumps({'bad': bad, 'ok': T.walk_gameobject(o[1], o, book, 'p')['name']}))`);
    assert.match(r.bad || '', /component type Light/);
    assert.equal(r.ok, 'root');
  });

  test('a ParticleSystem is read by the effect extractor\'s reader with its material\'s texture; a module it never saw stops', () => {
    const r = py(`
import copy
mods = {m: {'enabled': False} for m in ('ShapeModule', 'EmissionModule', 'SizeModule', 'RotationModule', 'ColorModule', 'UVModule',
        'VelocityModule', 'ForceModule', 'ClampVelocityModule', 'NoiseModule', 'TrailModule', 'SubModule')}
mm = lambda v: {'minMaxState': 0, 'scalar': v}
col = {'minMaxState': 0, 'maxColor': {'r': 1, 'g': 1, 'b': 1, 'a': 1}}
ps = {'lengthInSec': 5, 'looping': 1, 'prewarm': 1, 'startDelay': mm(0), 'simulationSpeed': 1, 'scalingMode': 1, 'autoRandomSeed': 1,
      'InitialModule': {'enabled': True, 'startLifetime': mm(3), 'startSpeed': mm(0.05), 'startColor': col, 'startSize': mm(0.1),
                        'startRotation': mm(0), 'maxNumParticles': 3, 'gravityModifier': mm(0)}, **copy.deepcopy(mods)}
ps['EmissionModule'] = {'enabled': True, 'rateOverTime': mm(3), 'm_Bursts': [], 'm_BurstCount': 0}
o = {}
go(o, 1, 'particle_1', [2, 3, 4]); rect(o, 2, 1)
o[3] = Obj(3, 'ParticleSystem', ps)
o[4] = Obj(4, 'ParticleSystemRenderer', {'m_RenderMode': 0, 'm_Materials': [P(5)], 'm_Pivot': {'x': 0, 'y': 0, 'z': 0}})
o[5] = Obj(5, 'Material', {'m_Name': 'm_particle_point', 'm_Shader': {'m_FileID': 1, 'm_PathID': 77}, 'm_SavedProperties': {'m_TexEnvs': [['_MainTex', {'m_Texture': P(6),
    'm_Scale': {'x': 1, 'y': 1}, 'm_Offset': {'x': 0, 'y': 0}}], ['_Dissolve1_Tex', {'m_Texture': {'m_FileID': 1, 'm_PathID': 9}}]],
    'm_Floats': [['_DstBlend', 1], ['_RgbCtrl', 1], ['_Dissolve', 1], ['_Dissolve1_Threshold', -1], ['_Dissolve1_Smoothness', 0.013]], 'm_Colors': []}})
o[6] = Obj(6, 'Texture2D', {'m_Name': 'uifx_particle_point_1'})
class Ext: path = 'archive:/CAB-shaders/CAB-shaders'
class File: externals = [Ext()]
for v in o.values(): v.assets_file = File
fx = T.walk_gameobject(o[1], o, book, 'p')['fx']
class Shaders:
    def __init__(self, name): self.name, self.asked = name, []
    def shader(self, ref): self.asked.append(ref['cab']); return self.name
def resolved(name):
    node = {'name': 'particle_1', 'fx': copy.deepcopy(fx)}
    ext = Shaders(name)
    T.resolve_externals({'p': node}, {}, ext, book)
    return node['fx']['render']['mat'], ext.asked
fxc, asked = resolved('Torappu/UI/UI-Fx-Common')
plain, _ = resolved('Torappu/UI/AlphaBlend')
other = stops(lambda: resolved('Torappu/UI/Something'))
# a plain Transform child: its local position (from the parent's pivot) is the node's pos
o[8] = Obj(8, 'Transform', {'m_GameObject': P(7), 'm_Children': [], 'm_LocalPosition': {'x': -4.6, 'y': -4.1, 'z': 0},
    'm_LocalScale': {'x': 104, 'y': 104, 'z': 1}})
go(o, 7, 'light', [8]); o[7].assets_file = File
light = T.walk_gameobject(o[7], o, book, 'p')
ps['TrailModule']['enabled'] = True
trail = stops(lambda: T.walk_gameobject(o[1], o, book, 'p'))
ps['TrailModule']['enabled'] = False
del o[4]; o[1]._tree['m_Component'] = [{'component': P(2)}, {'component': P(3)}]
alone = stops(lambda: T.walk_gameobject(o[1], o, book, 'p'))
print(json.dumps({'fx': fx, 'trail': trail, 'alone': alone, 'fxc': fxc, 'asked': asked, 'plain': plain, 'other': other, 'light': light}))`);
    assert.equal(r.fx.max, 3);
    assert.deepEqual(r.fx.rate, { m: 0, s: 3 });
    assert.equal(r.fx.prewarm, true);
    assert.deepEqual({ ...r.fx.render.mat, shaderExternal: undefined }, { name: 'm_particle_point', blend: 'add', tex: 'uifx_particle_point_1', shaderExternal: undefined },
      'the billboard\'s material: its _MainTex by name and its additive blend');
    // the shader decides what the vertex colour means: resolve_externals names it and keeps UI-Fx-Common's controls
    assert.deepEqual(r.asked, ['cab-shaders'], 'the shader is looked up in its own bundle');
    assert.equal(r.fxc.shader, 'Torappu/UI/UI-Fx-Common');
    assert.deepEqual(r.fxc.fxc.cut[0], { tex: 1, thr: -1, smooth: 0.013, invert: 0 }, 'the first dissolve: its texture, threshold, smoothness');
    assert.deepEqual([r.fxc.fxc.rgbCtrl, r.fxc.fxc.dissolve, r.fxc.fxc.cut[1].tex], [1, 1, 0], '_RgbCtrl on, the dissolve on, no second texture');
    assert.equal(r.fxc.shaderExternal, undefined, 'the reference is resolved away');
    assert.deepEqual([r.plain.shader, r.plain.fxc], ['Torappu/UI/AlphaBlend', undefined], 'another shader\'s leftover floats are dropped');
    assert.match(r.other || '', /PS_SHADERS/, 'a particle shader the page does not know stops the extraction');
    assert.deepEqual(r.light.pos, [-4.6, -4.1, 0], 'a plain Transform\'s local position (the countdown light\'s place under its holder)');
    assert.equal(r.light.rect, undefined);
    assert.match(r.trail || '', /TrailModule/, 'a module the theme reader does not list stops (PS_MODULES)');
    assert.match(r.alone || '', /without its renderer/);
  });

  test('layout groups, tweens and clip curves of an unknown script stop instead of being guessed', () => {
    const r = py(`
lg = {'m_ChildAlignment': 4, 'm_Spacing': 2, 'm_Padding': {}}
tw = {'_from': 0, '_to': 1, '_duration': 1}
clip = lambda cls, attr, sid=0: {'m_Name': 'c', 'm_Legacy': 1, 'm_FloatCurves': [{'classID': cls, 'attribute': attr,
    'path': 'a', 'script': {'m_PathID': sid}, 'curve': {'m_Curve': [{'time': 0, 'value': 1, 'inSlope': 0, 'outSlope': 0}]}}]}
print(json.dumps({
  'layout': stops(lambda: U.layout_group(lg, 42)),
  'layoutH': U.layout_group(lg, -3229211799126679632)['axis'],
  'tween': stops(lambda: U.tween(tw, 42)),
  'tweenAlpha': U.tween(tw, -7396670433381408218)['kind'],
  'curve': stops(lambda: U.clip_info(clip(224, 'm_Pivot.x'))),
  'skipped': U.clip_info(clip(114, 'm_Enabled', 5350083703478588915))['curves'],
  'mat': U.clip_info(clip(114, '_textureProperty1.offset.y', U.MAT_ANIM_SCRIPT))['curves'][0][1],
}))`);
    assert.match(r.layout || '', /unknown script 42 \(LAYOUT_AXIS\)/);
    assert.equal(r.layoutH, 'h');
    assert.match(r.tween || '', /unknown script 42 \(TWEEN_KIND\)/);
    assert.equal(r.tweenAlpha, 'alpha');
    assert.match(r.curve || '', /224\/0\.m_Pivot\.x/);
    assert.deepEqual(r.skipped, [], 'a CLIP_SKIPPED curve is left out');
    assert.equal(r.mat, 'mat.texture1.offset.y');
  });

  test('skin_config: own prefab / sprite placed, another theme borrowed, an unknown key or a missing asset stops', () => {
    const r = py(`
cfg = {'hud_player_info': {'prefab': 'UI/AutoChess/AutoChessVariantSkin/[UC]ac_n_iron/Prefabs/group_hud', 'size': {'x': 510.0, 'y': 68.0}},
       'win_streak': {'prefab': 'UI/AutoChess/AutoChessVariantSkin/[UC]ac_n_initial/Prefabs/PlayerAvatar/panel_win_streak'},
       'img_check_enemy': {'sprite': 'UI/AutoChess/AutoChessVariantSkin/[UC]ac_n_iron/Arts/HUD/btn_check_enemy', 'color': '#FFFFFFFF'},
       'count': {'color': '#02140F80', 'fontSize': 19}}
files = {'ui/autochess/autochessvariantskin/[uc]ac_n_iron/arts/hud/btn_check_enemy': 'sprites/btn_check_enemy.webp'}
print(json.dumps({
  'slots': T.parse_slots(cfg, 'ac_n_iron', {'group_hud'}, files.get),
  'extra': stops(lambda: T.parse_slots({'a': {'prefab': 'x/[UC]ac_n_iron/Prefabs/a', 'scale': 1}}, 'ac_n_iron', {'a'}, files.get)),
  'missing': stops(lambda: T.parse_slots({'a': {'prefab': 'x/[UC]ac_n_iron/Prefabs/b'}}, 'ac_n_iron', {'a'}, files.get)),
  'stranger': stops(lambda: T.parse_slots({'a': {'sprite': 'x/[UC]ac_x_new/Arts/a'}}, 'ac_n_iron', set(), files.get)),
  'key': T.prefab_key('dyn/ui/autochess/autochessvariantskin/[uc]ac_n_iron/prefabs/banner/round_start.prefab'),
  'merged': list(T.merge_groups({'ui/battle': {}, 'themes/ac_n_iron': {'old': {}}}, {'themes/ac_n_iron': {'new': {}}}).items()),
}))`);
    assert.deepEqual(r.slots.hud_player_info, { size: { x: 510, y: 68 }, prefab: 'group_hud' });
    assert.equal(r.slots.win_streak.borrowedFrom, 'ac_n_initial');
    assert.deepEqual(r.slots.img_check_enemy, { color: '#FFFFFF', sprite: 'sprites/btn_check_enemy.webp' });
    assert.deepEqual(r.slots.count, { color: '#02140F80', fontSize: 19 });
    assert.match(r.extra || '', /unknown keys \['scale'\]/);
    assert.match(r.missing || '', /not in the theme bundle/);
    assert.match(r.stranger || '', /names no known theme/);
    assert.equal(r.key, 'banner/round_start');
    assert.deepEqual(r.merged, [['themes/ac_n_iron', { new: {} }], ['ui/battle', {}]]);
  });

  test('skinColorDataDict: the theme\'s row becomes `colors`; a missing table / row, another id or a non-colour stops', () => {
    const r = py(`
row = {'autochessSkinId': 'ac_n_iron', 'bondColor': '#efebdf', 'garrisonIconColor1': '#4C412A80', 'skinDarkColor': '#BAD7CFFF'}
tab = lambda d: {'autoChessData': {'skinColorDataDict': d}}
print(json.dumps({
  'colors': T.theme_colors(tab({'ac_n_iron': row}), 'ac_n_iron'),
  'noTable': stops(lambda: T.theme_colors('/nonexistent/activity_table.json', 'ac_n_iron')),
  'noDict': stops(lambda: T.theme_colors({'autoChessData': {}}, 'ac_n_iron')),
  'noRow': stops(lambda: T.theme_colors(tab({'ac_n_initial': {**row, 'autochessSkinId': 'ac_n_initial'}}), 'ac_n_iron')),
  'otherId': stops(lambda: T.theme_colors(tab({'ac_n_iron': {**row, 'autochessSkinId': 'ac_x'}}), 'ac_n_iron')),
  'bad': stops(lambda: T.theme_colors(tab({'ac_n_iron': {**row, 'skinLightColor': 'teal'}}), 'ac_n_iron')),
  'null': stops(lambda: T.theme_colors(tab({'ac_n_iron': {**row, 'obIconColor': None}}), 'ac_n_iron')),
  'season': str(T.season_table('act3autochess')).replace(chr(92), '/').endswith('.cache/gamedata-act3autochess/excel/activity_table.json'),
}))`);
    assert.deepEqual(r.colors, { bondColor: '#EFEBDF', garrisonIconColor1: '#4C412A80', skinDarkColor: '#BAD7CF' });
    assert.match(r.noTable || '', /no activity table/, 'a missing activity table must stop the extractor, not leave `colors` out');
    assert.match(r.noDict || '', /no autoChessData\.skinColorDataDict/);
    assert.match(r.noRow || '', /no row ac_n_iron/);
    assert.match(r.otherId || '', /autochessSkinId is 'ac_x'/);
    assert.match(r.bad || '', /skinLightColor 'teal' is not #RRGGBB/);
    assert.match(r.null || '', /obIconColor None is not #RRGGBB/);
    assert.equal(r.season, true);
  });

  test('skinVoiceTriggerDataDict + skinSoundPreviewDict → `voice`; an unknown row, trigger, signal or clip stops', () => {
    const r = py(`
trig = lambda k, p=1, cd=0, pri=1: {'trigger': k, 'probability': p, 'cd': cd, 'priority': pri}
line = lambda vid, place, sig='ON_AC_SKIN_SE', sub=None: {'voiceId': vid, 'placeType': place, 'sfxPlaySignal': sig,
    'sfxSubSignal': sub or 'ac_n_iron.' + vid.lower(), 'sortId': int(vid[3:])}
tab = lambda t, l: {'autoChessData': {'skinVoiceTriggerDataDict': t, 'skinSoundPreviewDict': {'ac_n_iron': l}}}
T2 = {'A_FREEZE': trig('A_FREEZE', 0.5, 15, 13), 'A_START': trig('A_START'), 'A_NONE': trig('A_NONE', 1, 0, 2)}
L2 = [line('CN_002', 'A_START'), line('CN_001', 'A_START'), line('CN_021', 'A_FREEZE')]
V = ['voice/cn_001.mp3', 'voice/cn_002.mp3', 'voice/cn_021.mp3']
print(json.dumps({
  'voice': list(T.theme_voice(tab(T2, L2), 'ac_n_iron', V).items()),
  'noDict': stops(lambda: T.theme_voice({'autoChessData': {}}, 'ac_n_iron', V)),
  'extraKey': stops(lambda: T.theme_voice(tab({'A_START': {**trig('A_START'), 'weight': 1}}, L2), 'ac_n_iron', V)),
  'badP': stops(lambda: T.theme_voice(tab({**T2, 'A_START': trig('A_START', 0)}, L2), 'ac_n_iron', V)),
  'noLines': stops(lambda: T.theme_voice(tab(T2, []), 'ac_n_iron', V)),
  'place': stops(lambda: T.theme_voice(tab(T2, [*L2, line('CN_009', 'A_HIDDEN')]), 'ac_n_iron', [*V, 'voice/cn_009.mp3'])),
  'signal': stops(lambda: T.theme_voice(tab(T2, [*L2[:2], line('CN_021', 'A_FREEZE', 'ON_UI')]), 'ac_n_iron', V)),
  'clip': stops(lambda: T.theme_voice(tab(T2, L2), 'ac_n_iron', V[:2])),
  'unplayed': stops(lambda: T.theme_voice(tab(T2, L2), 'ac_n_iron', [*V, 'voice/cn_030.mp3'])),
}))`);
    assert.deepEqual(r.voice, [
      ['A_START', { probability: 1, cd: 0, priority: 1, lines: ['voice/cn_001.mp3', 'voice/cn_002.mp3'] }],
      ['A_FREEZE', { probability: 0.5, cd: 15, priority: 13, lines: ['voice/cn_021.mp3'] }],
    ], 'priority order, the lines by sortId, a trigger without a line left out');
    assert.match(r.noDict || '', /no autoChessData\.skinVoiceTriggerDataDict/);
    assert.match(r.extraKey || '', /A_START: .* is not \{trigger, probability, cd, priority\}/);
    assert.match(r.badP || '', /A_START: probability 0/);
    assert.match(r.noLines || '', /skinSoundPreviewDict has no lines for ac_n_iron/);
    assert.match(r.place || '', /placeType 'A_HIDDEN' is no skinVoiceTriggerDataDict trigger/);
    assert.match(r.signal || '', /CN_021: signal 'ON_UI'/);
    assert.match(r.clip || '', /voice\/cn_021\.mp3 is not in the voice bundle/);
    assert.match(r.unplayed || '', /voices no skinSoundPreviewDict line plays: \['voice\/cn_030\.mp3'\]/);
  });
});

const manifest = (() => { try { return JSON.parse(readFileSync(path.join(ROOT, 'data/local-assets.json'), 'utf8')); } catch { return null; } })();
const group = manifest?.groups?.['themes/ac_n_iron'];

describe('the extracted 乌萨斯齐心团 theme', { skip: !group && 'no themes/ac_n_iron extract (tools/local-extract/autochess_themes.py)' }, () => {
  const dir = path.join(ROOT, 'public/assets/local/themes/ac_n_iron');
  const doc = group && JSON.parse(readFileSync(path.join(dir, 'prefabs.json'), 'utf8'));

  test('prefabs.json carries the prefabs the HUD pass draws, with every reference resolved', () => {
    assert.equal(doc.spPrefabs, 1);
    for (const key of ['group_hud', 'panel_countdown', 'panel_countdown_effect_choose', 'panel_prep_ready', 'banner/round_start',
      'banner/round_result', 'banner/help_battle', 'banner/effect_choose_self_select', 'bondicon/bond_icon_view_item',
      'shop/panel_shop_main', 'shop/autochess_shop_card_item']) assert.ok(doc.prefabs[key], key);
    const count = (n) => 1 + (n.children || []).reduce((s, c) => s + count(c), 0);
    assert.equal(count(doc.prefabs.group_hud), 102, 'group_hud has 102 nodes in the client');
    const files = new Set();
    const walk = (n) => {
      assert.ok(!n.image?.external && !n.clipsExternal, `${n.name}: an unresolved reference into another bundle`);
      if (n.image?.sprite) files.add(n.image.file);
      for (const c of n.clips || []) assert.ok(doc.clips[c], `${n.name}: clip ${c}`);
      (n.children || []).forEach(walk);
    };
    Object.values(doc.prefabs).forEach(walk);
    for (const f of doc.fonts) files.add(f.file);
    for (const t of Object.values(doc.textures)) files.add(t.file);
    for (const rows of Object.values(doc.hubs)) for (const [, f] of rows) files.add(f);
    for (const f of files) {
      assert.ok(group[f], `${f} listed in data/local-assets.json`);
      assert.ok(existsSync(path.join(dir, f)), `${f} on disk`);
    }
  });

  test('particles: every UIParticle holder\'s systems carry the effect reader\'s record and an extracted texture', () => {
    const systems = [];
    const holders = [];
    const walk = (n, at) => {
      if (n.uiParticle) holders.push(`${at}/${n.name}`);
      if (n.fx) systems.push([`${at}/${n.name}`, n.fx]);
      (n.children || []).forEach((c) => walk(c, `${at}/${n.name}`));
    };
    for (const [k, root] of Object.entries(doc.prefabs)) walk(root, k);
    assert.deepEqual([holders.length, systems.length], [5, 11], 'the client\'s 5 UIParticle holders and 11 ParticleSystems (countdown ×2, round start, shop card, shop panel)');
    for (const [at, fx] of systems) {
      assert.equal(typeof fx.dur, 'number', `${at}: dur`);
      assert.ok(fx.life && fx.render, `${at}: life and render`);
      if (fx.render.mode === 5) continue;
      const tex = fx.render.mat?.tex;
      assert.ok(tex && doc.textures[tex], `${at}: its texture ${tex} in textures`);
    }
    const card = systems.filter(([at]) => at.includes('state_fx_triple/particle_ctrl/particle_'));
    assert.deepEqual(card.map(([, fx]) => fx.max), [3, 10, 5], 'the card\'s three emitters: 3, 10 and 5 particles at most');
  });

  test('skin_config slots: the theme lends 连胜 / 首领伤害 / drag-to-sell / the outer countdown from ac_n_initial', () => {
    const borrowed = Object.entries(doc.slots).filter(([, s]) => s.borrowedFrom).map(([k]) => k).sort();
    assert.deepEqual(borrowed.filter((k) => !k.startsWith('img_shop_sell_')), ['boss_damage', 'countdown_outer', 'win_streak']);
    assert.ok(borrowed.some((k) => k.startsWith('img_shop_sell_')));
    for (const [k, s] of Object.entries(doc.slots)) if (s.prefab) assert.ok(doc.prefabs[s.prefab], k);
    assert.equal(doc.slots.hud_player_info.prefab, 'group_hud');
  });

  const table = path.join(ROOT, '.cache/gamedata-act3autochess/excel/activity_table.json');
  test('colors: the theme\'s skinColorDataDict row of the cached 规程 activity table', { skip: !existsSync(table) && 'no cached 规程 activity table' }, () => {
    const row = { ...JSON.parse(readFileSync(table, 'utf8')).autoChessData.skinColorDataDict.ac_n_iron };
    delete row.autochessSkinId;
    assert.deepEqual(doc.colors, row, 'prefabs.json colors is the official row: re-run tools/local-extract/autochess_themes.py');
    assert.equal(doc.colors.skinDarkColor, '#BAD7CF');
  });

  test('voice: the cached 规程 table\'s 13 trigger rows, every one with its lines', { skip: !existsSync(table) && 'no cached 规程 activity table' }, () => {
    const act = JSON.parse(readFileSync(table, 'utf8')).autoChessData;
    const rows = act.skinVoiceTriggerDataDict;
    assert.deepEqual(Object.keys(doc.voice).sort(), Object.keys(rows).sort(), 'prefabs.json voice: re-run tools/local-extract/autochess_themes.py');
    for (const [k, v] of Object.entries(doc.voice)) {
      assert.deepEqual([v.probability, v.cd, v.priority], [rows[k].probability, rows[k].cd, rows[k].priority], k);
      for (const rel of v.lines) assert.ok(group[rel], `${k}: ${rel} listed in data/local-assets.json`);
    }
    assert.equal(Object.values(doc.voice).reduce((n, v) => n + v.lines.length, 0), act.skinSoundPreviewDict.ac_n_iron.length);
  });

  test('the 19 effect voices are MP3 files the manifest lists', () => {
    const voices = Object.keys(group).filter((k) => k.startsWith('voice/'));
    assert.equal(voices.length, 19);
    for (const v of voices) {
      const head = readFileSync(path.join(dir, v)).subarray(0, 3);
      assert.ok(head.toString('latin1') === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0), `${v} is MP3`);
    }
  });
});

const initial = manifest?.groups?.['themes/ac_n_initial'];
describe('the default theme read in part (themes/ac_n_initial)', { skip: !initial && 'no themes/ac_n_initial part extract (tools/local-extract/autochess_themes.py --part ac_n_initial)' }, () => {
  test('prefabs.json holds only the shop effect nodes, each under its ancestors\' boxes, with every reference resolved', () => {
    const dir = path.join(ROOT, 'public/assets/local/themes/ac_n_initial');
    const doc = JSON.parse(readFileSync(path.join(dir, 'prefabs.json'), 'utf8'));
    assert.equal(doc.part, 1);
    assert.deepEqual(Object.keys(doc.prefabs).sort(), ['shop/autochess_shop_card_item', 'shop/panel_shop_main']);
    const leaf = (n, names = []) => (n.children?.length ? leaf(n.children[0], [...names, n.name]) : [...names, n.name]);
    const down = (n, path) => path.reduce((m, name) => m?.children?.find((c) => c.name === name), n);
    const triple = down(doc.prefabs['shop/autochess_shop_card_item'], ['root', 'panel_main', 'btn_card', 'state_fx_triple']);
    assert.ok(triple?.children?.some((c) => c.name === 'particle_ctrl'), 'state_fx_triple walked whole');
    const lvup = down(doc.prefabs['shop/panel_shop_main'], ['state_unfold', 'panel_unfold', 'root_layout', 'group_upgrade', 'fx_level_up']);
    assert.ok(lvup?.children?.some((c) => c.name === 'root_arrow'), 'fx_level_up walked whole');
    assert.deepEqual(down(doc.prefabs['shop/panel_shop_main'], ['state_unfold', 'panel_unfold', 'root_layout', 'group_upgrade']).element?.pref, [112, 190], 'the upgrade box keeps its LayoutElement size');
    assert.deepEqual(Object.keys(doc.clips).sort(), ['btn_upgrade_level_up', 'loop_triple'], 'only the clips the nodes play');
    assert.ok(leaf(doc.prefabs['shop/autochess_shop_card_item']).length > 4);
    const files = new Set(Object.values(doc.textures).map((t) => t.file));
    const walk = (n) => {
      assert.ok(!n.image?.external && !n.clipsExternal && !n.raw?.material?.baseExternal, `${n.name}: an unresolved reference into another bundle`);
      if (n.image?.sprite) files.add(n.image.file);
      (n.children || []).forEach(walk);
    };
    Object.values(doc.prefabs).forEach(walk);
    for (const f of files) {
      assert.ok(initial[f], `${f} listed in data/local-assets.json`);
      assert.ok(existsSync(path.join(dir, f)), `${f} on disk`);
    }
  });
});

const battle = manifest?.groups?.['themes/autochessbattle'];
describe('盟约\'s battle bundle read in part (themes/autochessbattle)', { skip: !battle && 'no themes/autochessbattle part extract (tools/local-extract/autochess_themes.py --part autochessbattle, the EN client)' }, () => {
  test('prefabs.json holds the two shop effect nodes keyed under the bundle root, only the clips they play, no skin colours, every reference resolved and listed', () => {
    const dir = path.join(ROOT, 'public/assets/local/themes/autochessbattle');
    const doc = JSON.parse(readFileSync(path.join(dir, 'prefabs.json'), 'utf8'));
    assert.equal(doc.part, 1);
    assert.equal(doc.colors, undefined, 'the 盟约 activity table has no skin colour row');
    assert.deepEqual(Object.keys(doc.prefabs).sort(), ['shop/autochess_shop', 'shop/autochess_shop_card_item']);
    const down = (n, p) => p.reduce((m, name) => m?.children?.find((c) => c.name === name), n);
    assert.ok(down(doc.prefabs['shop/autochess_shop_card_item'], ['root', 'panel_main', 'btn_card', 'state_fx_triple'])?.children?.some((c) => c.name === 'particle_ctrl'));
    const group = down(doc.prefabs['shop/autochess_shop'], ['main_view', 'state_unfold', 'panel_unfold', 'root_layout', 'group_upgrade']);
    assert.deepEqual(group?.element?.pref, [111, 175], 'the upgrade box keeps its LayoutElement size');
    assert.ok(group.children[0].name === 'fx_level_up' && group.children[0].children?.some((c) => c.name === 'root_arrow'));
    assert.deepEqual(Object.keys(doc.clips).sort(), ['btn_upgrade_level_up', 'loop_line'], 'only the clips the nodes play (the bundle has others no reader takes)');
    const files = new Set(Object.values(doc.textures).map((t) => t.file));
    const walk = (n) => {
      assert.ok(!n.image?.external && !n.clipsExternal && !n.raw?.material?.baseExternal && !n.image?.material?.shaderExternal, `${n.name}: an unresolved reference into another bundle`);
      if (n.image?.sprite) files.add(n.image.file);
      (n.children || []).forEach(walk);
    };
    Object.values(doc.prefabs).forEach(walk);
    for (const f of files) {
      assert.ok(battle[f], `${f} listed in data/local-assets.json`);
      assert.ok(existsSync(path.join(dir, f)), `${f} on disk`);
    }
    assert.equal(Object.keys(battle).length, files.size + 1, 'nothing else of the battle bundle is written (prefabs.json and the files the nodes use)');
  });
});
