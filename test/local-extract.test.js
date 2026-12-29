// tools/local-extract/extract.py (DESIGN §13 / §15): the job table, the manifest merge of --only, and the helpers that
// summarise Materials (map/<theme>/materials.json) and GameObjects (mesh/<bundle>/prefab.json) for the official 3D
// board, the token Spine models (TOKEN_SPINES: the Front renderer of each battle token prefab, the merged pages), and
// char_points.py's reading of a model point's turn (point_turns). The Python helpers run without
// UnityPy (duck-typed fakes; merge_alpha needs Pillow); the real-output checks skip when nothing was extracted on this
// machine. The token models' manifest side: test/local-token-models.test.js. client_path.py: the EN client first, the CN
// one for what it lacks, and the rows of an earlier run kept, for the tools that write one table for all operators.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOL = path.join(ROOT, 'tools/local-extract');
const PY = ['python3', 'python'].find((bin) => spawnSync(bin, ['--version']).status === 0);
const ENV = { ...process.env, PYTHONDONTWRITEBYTECODE: '1' };
const manifest = (() => { try { return JSON.parse(readFileSync(path.join(ROOT, 'data/local-assets.json'), 'utf8')); } catch { return null; } })();

/** Run python code with `extract` imported as `e`; returns the parsed JSON it prints. */
function py(code) {
  const src = `import sys, json\nfrom types import SimpleNamespace as NS\nsys.path.insert(0, ${JSON.stringify(TOOL)})\nimport extract as e\n${code}`;
  const r = spawnSync(PY, ['-c', src], { encoding: 'utf8', env: ENV });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

describe('extract.py helpers (no UnityPy needed)', { skip: !PY && 'no python3' }, () => {
  test('job table: map themes export Materials, the board meshes are exported with their prefab', () => {
    const r = spawnSync(PY, [path.join(TOOL, 'extract.py'), '--print-jobs'], { encoding: 'utf8', env: ENV });
    assert.equal(r.status, 0, r.stderr);
    const { jobs } = JSON.parse(r.stdout);
    for (const sub of ['map/autochess', 'map/autochesssand']) assert.deepEqual(jobs.find((j) => j.sub === sub).kinds, ['Material', 'Texture2D'], sub);
    const mesh = jobs.filter((j) => j.sub.startsWith('mesh/'));
    assert.deepEqual(mesh.map((j) => j.bundle), [
      'arts/maps/map_autochess/bkg_mesh.ab', 'arts/maps/common/meshes/s_background_common.ab',
      'arts/maps/common/meshes/s_common_box_01.ab', 'arts/maps/common/meshes/s_wind_device.ab',
    ]);
    for (const j of mesh) assert.deepEqual(j.kinds, ['GameObject', 'Material', 'Mesh', 'Texture2D']);
    assert.equal(new Set(jobs.map((j) => j.sub)).size, jobs.length, 'one output dir per job');
  });

  test('job table: the token Spine models (TOKEN_SPINES) come from the battle token packs into spine/token/<id>; no plain job writes under spine/', () => {
    const r = spawnSync(PY, [path.join(TOOL, 'extract.py'), '--print-jobs'], { encoding: 'utf8', env: ENV });
    assert.equal(r.status, 0, r.stderr);
    const { jobs, tokenSpines, enemySpines } = JSON.parse(r.stdout);
    assert.equal(tokenSpines.bundles, 'pkgrps/btl_pfb_tokens_*.ab');
    assert.equal(tokenSpines.sub, 'spine/token');
    assert.equal(enemySpines.sub, 'spine/enemy');
    // every listed id is a token of the game data — a summon, the stage token a leader switches on (a wave template's
    // `devices`: 子代) or a device an enemy's skill puts down (enemies.json `devices`: 黄金回响) — without a web model
    // (data/assets.json tokens[id].spine), sorted, unique — except the tokens whose web model is only a skin variant
    // (`spineVariant`: 香槟炸弹, upstream 6bfc0827, 0.2.4, and eleven more since 2026-11-16): their original model is the overlay
    const ids = tokenSpines.ids;
    assert.equal(ids.length, 40);
    assert.deepEqual([...ids].sort(), ids);
    assert.equal(new Set(ids).size, ids.length);
    const tokens = JSON.parse(readFileSync(path.join(ROOT, 'data/tokens.json'), 'utf8'));
    const backups = JSON.parse(readFileSync(path.join(ROOT, 'data/backups.json'), 'utf8'));
    const nextTokens = JSON.parse(readFileSync(path.join(ROOT, 'data/seasons/act3autochess/tokens.json'), 'utf8')); // a hidden season's summons
    const web = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8')).tokens;
    const waves = JSON.parse(readFileSync(path.join(ROOT, 'data/waves.json'), 'utf8'));
    const enemies = JSON.parse(readFileSync(path.join(ROOT, 'data/enemies.json'), 'utf8'));
    const devices = new Set([...Object.values(waves), ...Object.values(enemies)].flatMap((w) => (w.devices || []).map((d) => d.key)));
    for (const id of ids) {
      assert.ok(tokens[id] || backups.tokens[id] || nextTokens[id] || devices.has(id), `${id}: a token of the game data`);
      if (web[id]?.spineVariant) assert.ok(web[id].spine?.skel?.includes(web[id].spineVariant), `${id}: the web skin`);
      else assert.equal(web[id]?.spine, undefined, `${id}: no web model`);
    }
    // the 自选 summons whose prefab draws nothing (an EmptyAnimator: displayType HIDDEN / an effect) are left out
    for (const id of ['token_10039_ulpia_block', 'token_10055_phatm2_mndclv', 'token_10058_sbell2_icetgt', 'token_10065_demetr_dmtpos',
      'token_10071_aglna2_agairp']) assert.ok(!ids.includes(id), id);
    assert.ok(!jobs.some((j) => j.sub.startsWith('spine/')), 'the old skinpack job of 乌尔比安\'s block extracted nothing (its skin prefab holds no art)');
  });

  test('token helpers: prefab container ids, --only selection of model ids, the Front renderer, atlas page names', () => {
    const out = py(`
W = {'token_10009_weedy_cannon', 'token_10002_kalts_mon3tr'}
ids = ['token_a', 'token_b']
nodes = [('Back', True, {'m_PathID': 2}), ('Front', True, {'m_PathID': 1}), ('Down', True, {'m_PathID': 3})]
print(json.dumps({
  'ids': [e.token_prefab_id(c, W) for c in ['dyn/battle/prefabs/[uc]tokens/token_10009_weedy_cannon.prefab',
    'battle/prefabs/tokens/token_10002_kalts_mon3tr.prefab',
    'dyn/battle/prefabs/skins/character/token_10002_kalts_mon3tr/token_10002_kalts_mon3tr_boc#6.prefab',
    'dyn/battle/prefabs/[uc]tokens/token_10000_silent_healrb.prefab', None]],
  'only': [e.spine_ids(o, 'spine/token', ids) for o in ([], ['spine'], ['spine/token'], ['spine/token/token_b'], ['spine/enemy'], ['map'])],
  'pick': [e.pick_spine_node(nodes)[0], e.pick_spine_node([('Spine', True, {}), ('X', True, {})])[0],
           e.pick_spine_node([('Front', False, {}), ('Other', True, {})])[0], e.pick_spine_node([('A', False, {})])[0], e.pick_spine_node([])],
  'pages': e.atlas_pages('\\ntoken_x.png\\nsize: 64,64\\nformat: RGBA8888\\nC_Body\\n  rotate: false\\n  xy: 2, 2\\n\\ntoken_x2.png\\nsize: 32,32\\nC_Leg\\n  xy: 0, 0\\n'),
}))`);
    assert.deepEqual(out.ids, ['token_10009_weedy_cannon', 'token_10002_kalts_mon3tr', null, null, null]);
    assert.deepEqual(out.only, [['token_a', 'token_b'], ['token_a', 'token_b'], ['token_a', 'token_b'], ['token_b'], [], []]);
    assert.deepEqual(out.pick, ['Front', 'Spine', 'Other', 'A', null]);
    assert.deepEqual(out.pages, ['token_x.png', 'token_x2.png']);
  });

  test('operator pages: atlas_regions ignores the page header fields, not the regions; atlas_page_sizes; the job is listed', () => {
    const web = 'char_x.png\nsize: 512,512\nformat: RGBA8888\nfilter: Linear,Linear\nrepeat: none\npma: true\nF_Head\n  rotate: false\n  xy: 2, 2\n  size: 63, 63\n';
    const client = '\nchar_x.png\nformat: RGBA8888\nfilter: Linear,Linear\nrepeat: none\nF_Head\n  rotate: false\n  xy: 2, 2\n  size: 63, 63  \n';
    const moved = client.replace('xy: 2, 2', 'xy: 3, 2');
    const out = py(`print(json.dumps({
  'same': e.atlas_regions(${JSON.stringify(web)}) == e.atlas_regions(${JSON.stringify(client)}),
  'moved': e.atlas_regions(${JSON.stringify(web)}) == e.atlas_regions(${JSON.stringify(moved)}),
  'regions': e.atlas_regions(${JSON.stringify(web)}),
  'sizes': e.atlas_page_sizes(${JSON.stringify(web)} + '\\nchar_x2.png\\nsize: 256,128\\nB\\n  xy: 0, 0\\n'),
}))`);
    assert.equal(out.same, true, 'size / format / filter / repeat / pma and blank lines do not count');
    assert.equal(out.moved, false, 'a region moved on the page does');
    assert.deepEqual(out.regions, ['char_x.png', 'F_Head', '  rotate: false', '  xy: 2, 2', '  size: 63, 63']);
    assert.deepEqual(out.sizes, { 'char_x.png': [512, 512], 'char_x2.png': [256, 128] });
    const r = spawnSync(PY, [path.join(TOOL, 'extract.py'), '--print-jobs'], { encoding: 'utf8', env: ENV });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout).opPages, { bundles: 'chararts/<charId>.ab', sub: 'spine/op' });
  });

  test('operator pages on this machine: every listed group is a web operator model side, its pages its web atlas pages, same sizes', { skip: !manifest?.groups?.['spine/op/char_358_lisa/front'] && 'no extracted operator pages' }, () => {
    const assets = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8'));
    const groups = Object.entries(manifest.groups).filter(([g]) => g.startsWith('spine/op/'));
    assert.ok(groups.length > 100);
    for (const [g, files] of groups) {
      const [, , cid, side] = g.split('/');
      const web = assets.chars[cid]?.spine?.[side];
      assert.ok(web, g);
      assert.deepEqual(Object.keys(files).sort(), web.textures.map((u) => u.slice(u.lastIndexOf('/') + 1)).sort(), g);
      for (const [name, f] of Object.entries(files)) {
        assert.equal(f.path, `/assets/local/${g}/${name}`);
        assert.ok(existsSync(path.join(ROOT, 'public', f.path)), f.path);
      }
    }
  });

  test('relic pictures: the job reads its ids from shared/ascensionRelics.js; on this machine every relic has its picture, one size', async (t) => {
    const { ASCENSION_RELICS } = await import('../shared/ascensionRelics.js');
    const { localAssetUrl } = await import('../public/js/assets.js');
    const ids = ASCENSION_RELICS.map((r) => r.id).sort();
    const r = spawnSync(PY, [path.join(TOOL, 'extract.py'), '--print-jobs'], { encoding: 'utf8', env: ENV });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout).relicIcons, { bundles: 'spritepack/ui_roguelike_topic_item_*.ab', sub: 'relic', ids });
    if (!manifest?.groups?.relic) { t.skip('no extracted relic pictures'); return; }
    const missing = ids.filter((id) => !localAssetUrl(manifest, 'relic', id));
    assert.deepEqual(missing, [], 'run tools/local-extract/extract.py --game <client> --only relic (the CN client set up for the themes the EN one lacks; docs/ASSETS.md 「What is downloaded」)');
    for (const id of ids) {
      const e = manifest.groups.relic[id];
      assert.ok(existsSync(path.join(ROOT, 'public', e.path)), e.path);
      assert.deepEqual([e.w, e.h], [180, 180], id);
    }
  });

  // without its entry the unit card (ui/detailArt.js cardArt) falls back to the 180×360 half-body portrait, cut square
  // at the card's edge: 冻河 and 塔露拉 joined the 선발 picks without one (chararts_extract.py was not run for them). The seat
  // card operators no season fields (shared/cardOperators.js CARD_EXTRA_OPERATORS) too: the seat card draws the same 立绘
  // (ui/seatArt.js seatIllust), and a CN-only one is not on the extractor's default (EN) path
  test('chararts on this machine: every operator of chess.json, every 선발 pick and every CARD_EXTRA_OPERATORS card has its art, the file present', { skip: !manifest?.groups?.chararts && 'no extracted chararts' }, async () => {
    const { CARD_EXTRA_OPERATORS } = await import('../shared/cardOperators.js');
    const arts = manifest.groups.chararts;
    const chess = JSON.parse(readFileSync(path.join(ROOT, 'data/chess.json'), 'utf8'));
    const backups = JSON.parse(readFileSync(path.join(ROOT, 'data/backups.json'), 'utf8'));
    const ids = new Set(Object.values(chess.chess || chess).map((r) => r?.charId).filter((id) => typeof id === 'string' && id.startsWith('char_')));
    for (const id of backups.diy?.ownedPool || []) ids.add(id);
    assert.ok(ids.size > 100);
    assert.ok(CARD_EXTRA_OPERATORS.length && CARD_EXTRA_OPERATORS.every((id) => !ids.has(id)), 'the card-only operators are outside the season lists (else this part is moot)');
    for (const id of CARD_EXTRA_OPERATORS) ids.add(id);
    const missing = [...ids].filter((id) => !arts[id]);
    assert.deepEqual(missing, [], 'run tools/local-extract/chararts_extract.py --id <charId> (the CN client for a CN-only operator)');
    for (const id of ids) assert.ok(existsSync(path.join(ROOT, 'public', arts[id].path)), arts[id].path);
    // the original-resolution copy beside the 1024 one (maintainer decision 2026-11-16, chararts_extract.py save_illust;
    // docs/rules/ui.md 「정비 화면 HUD」): the client arts are 1200–2560 px, so every crop or canvas over 1024 has one
    let full = 0;
    for (const id of ids) {
      const e = arts[id];
      if (!e.full) continue;
      full++;
      assert.ok(existsSync(path.join(ROOT, 'public', e.full.path)), e.full.path);
      assert.equal(e.full.path, e.path.replace(/\/([^/]+)$/, '/full/$1'), `${id}: the full copy sits in full/ beside the 1024 one (the resource list pairs them by that)`);
      assert.ok(Math.max(e.full.w, e.full.h) > 1024 && Math.max(e.w, e.h) === 1024, `${id}: ${e.w}×${e.h} / ${e.full.w}×${e.full.h}`);
    }
    assert.ok(full > ids.size * 0.8, `only ${full} of ${ids.size} 立绘 have their original-resolution copy: run chararts_extract.py again`);
  });

  // chararts_extract.py crops every 立绘 to what the card shows (card_crop): its window is the card's CSS, written twice
  const cardPy = (code) => py(`sys.path.insert(0, ${JSON.stringify(TOOL)})\nimport chararts_extract as c\n${code}`);
  test('chararts card window: CARD_K / CARD_CX / CARD_CY / CARD_W / CARD_H are the card CSS and the 1rem rule', () => {
    const css = readFileSync(path.join(ROOT, 'public/css/hud-art.css'), 'utf8');
    const theme = readFileSync(path.join(ROOT, 'public/css/theme.css'), 'utf8');
    const vars = css.match(/\.dart\.has-full-art \.dart__bg \{ --k: ([\d.]+)rem; --cx: ([\d.]+)rem; --cy: ([\d.]+)rem; \}/);
    const panel = css.match(/\.gm\.has-hud-art \.dpanel--chess \{[^}]*?\bwidth: ([\d.]+)rem;/);
    const rem = theme.match(/calc\(100vw \/ ([\d.]+)\), calc\(100s?vh \/ ([\d.]+)\)/);
    assert.ok(vars && panel && rem, 'hud-art.css / theme.css changed shape: update this test and chararts_extract.py CARD_* together');
    const [K, CX, CY, W, H] = cardPy('print(json.dumps([c.CARD_K, c.CARD_CX, c.CARD_CY, c.CARD_W, c.CARD_H]))');
    const why = 'chararts_extract.py crops the 立绘 by the card\'s window; after moving the card art (hud-art.css --k / --cx / --cy, the panel width) '
      + 'set CARD_* to the same and run chararts_extract.py again, or the card shows cut edges (docs/rules/ui.md 「정비 화면 HUD」 배치 근거)';
    assert.deepEqual([K, CX, CY, W], [+vars[1], +vars[2], +vars[3], +panel[1]], why);
    assert.equal(H, Math.round(+rem[1] * 3 / 4 * 1000) / 1000, `${why}: CARD_H = the panel height on a 4:3 screen`);
  });

  test('card_crop: the part of the art inside the card window, its frame drawing it where it was; whole art kept, a missed art None', () => {
    const out = cardPy(`
class Img:
    def __init__(self, w, h, box=None): self.width, self.height, self.box = w, h, box
    def crop(self, b): return Img(b[2] - b[0], b[3] - b[1], b)
def run(w, h, fr):
    img, f = c.card_crop(Img(w, h), fr)
    if img is None: return None
    return {'box': img.box, 'w': img.width, 'h': img.height, 'frame': f}
print(json.dumps([
    run(2560, 2560, {'x': 39.3, 'y': 81.7, 'w': 2048, 'h': 2048}),
    run(100, 100, {'x': 0, 'y': 0, 'w': 80, 'h': 80}),
    run(100, 100, {'x': 5000, 'y': 0, 'w': 80, 'h': 80}),
]))`);
    const { CARD_K: K, CARD_CX: CX, CARD_CY: CY, CARD_W: W, CARD_H: H } = cardPy('print(json.dumps({k: getattr(c, k) for k in ("CARD_K", "CARD_CX", "CARD_CY", "CARD_W", "CARD_H")}))');
    const [big, small, off] = out;
    // a frame's art box in rem: [left, top, right, bottom]
    const box = (f) => [CX + (f.x - f.w / 2) * K, CY - (f.y + f.h / 2) * K, CX + (f.x + f.w / 2) * K, CY - (f.y - f.h / 2) * K];
    const whole = box({ x: 39.3, y: 81.7, w: 2048, h: 2048 });
    const cut = box(big.frame);
    const px = 2048 / 2560 * K; // one art pixel in rem
    const want = [Math.max(whole[0], 0), Math.max(whole[1], 0), Math.min(whole[2], W), Math.min(whole[3], H)];
    for (let i = 0; i < 4; i++) assert.ok(Math.abs(cut[i] - want[i]) <= px, `side ${i}: ${cut[i]} vs ${want[i]}`);
    assert.ok(big.w < 2560 && big.h < 2560 && big.box[0] > 0, JSON.stringify(big));
    assert.ok(Math.abs(big.frame.w / big.w - 2048 / 2560) < 1e-9 && Math.abs(big.frame.h / big.h - 2048 / 2560) < 1e-9, 'the crop keeps the art scale');
    assert.deepEqual(small, { box: null, w: 100, h: 100, frame: { x: 0, y: 0, w: 80, h: 80 } }, 'an art inside the window is kept whole');
    assert.equal(off, null);
  });

  // the client's unit card (UICharacterInfoPanel._LoadIllust) sets the illust's anchored position and size from the
  // prefab's StoreValueComponent ILLUST_OFFSET / ILLUST_SIZE when it has them; the RectTransform only otherwise. Read
  // the other way round, the card placed 雪猎's E2 art right only because the card unit was fitted to it, and every
  // other operator and skin wrong (史尔特尔's skin 10 % too small, 哈洛德's 7 % too large)
  test('illust_frame: the stored ILLUST_OFFSET / ILLUST_SIZE (the card\'s), else the RectTransform', () => {
    const rt = { m_AnchoredPosition: { x: -118.4, y: 56 }, m_SizeDelta: { x: 2048, y: 2048 } };
    const store = { _objects: [], _values: [{ key: 'ILLUST_OFFSET', value: '-112.3333,59.3333,0', type: 1 }, { key: 'ILLUST_SIZE', value: '1770.906,1770.906,0', type: 1 }] };
    const image = { m_Sprite: { m_FileID: 0, m_PathID: 1 } };
    const offset = { _skinOffset: { enablePos: 1, position: { x: -64.7, y: -36.9 }, enableSize: 1, size: { x: 1414.1, y: 1414.1 } } };
    const out = cardPy(`print(json.dumps([c.illust_frame(t) for t in ${JSON.stringify([[rt, image, offset, store], [rt, image, offset], [store, rt], [image],
      [rt, { _values: [{ key: 'ILLUST_OFFSET', value: '1,2,0' }] }]])}]))`);
    const why = 'chararts_extract.py illust_frame must read the stored pair the client card uses before the RectTransform (docs/rules/ui.md 「정비 화면 HUD」 배치 근거)';
    assert.deepEqual(out[0], { x: -112.3333, y: 59.3333, w: 1770.906, h: 1770.906 }, why);
    assert.deepEqual(out[1], { x: -118.4, y: 56, w: 2048, h: 2048 }, 'no stored pair: the RectTransform');
    assert.deepEqual(out[2], out[0], 'whatever the component order');
    assert.equal(out[3], null);
    assert.deepEqual(out[4], { x: -118.4, y: 56, w: 2048, h: 2048 }, 'half a pair: the RectTransform');
  });

  // the anchored position (and the stored ILLUST_OFFSET that overwrites it) places the RectTransform's PIVOT, not its
  // centre: 玛恩纳's E2 art (illust_char_4064_mlynar_2) has its pivot at (0.389, 0.271), and reading the position as the
  // centre put him at the card's left edge with his 剑魂's arm filling the card
  test('illust_frame / illust_rect: the frame is the picture\'s centre, the position placed about the pivot', () => {
    const pivot = { x: 0.38905462622642517, y: 0.27054712176322937 };
    const rt = { m_AnchoredPosition: { x: -169.74, y: -291 }, m_SizeDelta: { x: 1475.9, y: 1475.9 }, m_Pivot: pivot };
    const store = { _values: [{ key: 'ILLUST_OFFSET', value: '-100,-200,0' }, { key: 'ILLUST_SIZE', value: '1000,1000,0' }] };
    const r = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 100) / 100]));
    const [plain, stored, rect] = cardPy(`print(json.dumps([c.illust_frame(${JSON.stringify([rt])}), c.illust_frame(${JSON.stringify([rt, store])}),
  c.illust_rect(${JSON.stringify([store, rt])})]))`);
    const why = 'chararts_extract.py must place the art about the RectTransform pivot (docs/rules/ui.md 「정비 화면 HUD」 배치 근거)';
    assert.deepEqual(r(plain), { x: -6, y: 47.65, w: 1475.9, h: 1475.9 }, why);
    assert.deepEqual(r(stored), { x: 10.95, y: 29.45, w: 1000, h: 1000 }, `${why}: the stored pair keeps the prefab's pivot`);
    assert.deepEqual(r(rect), r(plain), `${why}: the seat card's frame too`);
  });

  // the waiting room's seat card draws the 立绘 by the prefab's RectTransform, not by the stored pair (measured on the
  // official settlement cards: two skin arts land at one scale and one centre by their RectTransforms only), and the
  // art written is card_crop's crop: its rect must place the same pixels the crop's frame does
  test('illust_rect + part_in: the RectTransform frame, carried through the card crop', () => {
    const rt = { m_AnchoredPosition: { x: -118.4, y: 56 }, m_SizeDelta: { x: 2048, y: 2048 } };
    const store = { _objects: [], _values: [{ key: 'ILLUST_OFFSET', value: '-112.3333,59.3333,0', type: 1 }, { key: 'ILLUST_SIZE', value: '1770.906,1770.906,0', type: 1 }] };
    const [withStore, none, part] = cardPy(`print(json.dumps([c.illust_rect(${JSON.stringify([store, rt])}), c.illust_rect(${JSON.stringify([store])}),
  c.part_in({'x': 10, 'y': -20, 'w': 50, 'h': 100}, {'x': 0, 'y': 0, 'w': 100, 'h': 200}, {'x': 5, 'y': 6, 'w': 200, 'h': 300})]))`);
    const why = 'chararts_extract.py illust_rect must read the RectTransform even when a stored pair exists (docs/rules/ui.md 「명함 오퍼레이터」)';
    assert.deepEqual(withStore, { x: -118.4, y: 56, w: 2048, h: 2048 }, why);
    assert.equal(none, null);
    // the piece's centre is 10 / −20 frame units off the whole art's: ×2 and ×1.5 in the other frame, its size likewise
    assert.deepEqual(part, { x: 25, y: -24, w: 100, h: 150 });
  });

  test('prefab_spine_nodes: the SkeletonAnimation renderers of a prefab tree, depth first, inactive branches marked', () => {
    // a directional token prefab: Graphic / DefaultSkin / FaceSwitcher / {Front, Back} (each with its own skeleton), an
    // inactive Spare renderer, a component in another bundle (m_FileID ≠ 0) and a MonoBehaviour without a type tree
    const out = py(`
class O:
    def __init__(self, kind, tree=None, err=False): self.type, self._t, self._e = NS(name=kind), tree, err
    def read_typetree(self):
        if self._e: raise ValueError('no type tree')
        return self._t
objs = {}
def go(pid, name, kids=(), sda=None, active=1):
    tr = 100 + pid
    comps = [{'component': {'m_FileID': 0, 'm_PathID': tr}}]
    objs[tr] = O('Transform', {'m_Children': [{'m_FileID': 0, 'm_PathID': 100 + k} for k in kids], 'm_GameObject': {'m_FileID': 0, 'm_PathID': pid}})
    if sda is not None:
        objs[200 + pid] = O('MonoBehaviour', {'skeletonDataAsset': {'m_FileID': 0, 'm_PathID': sda}})
        comps.append({'component': {'m_FileID': 0, 'm_PathID': 200 + pid}})
    objs[pid] = O('GameObject', {'m_Name': name, 'm_IsActive': active, 'm_Component': comps})
go(1, 'token_x', kids=(2, 7))
go(2, 'Graphic', kids=(3,))
go(3, 'FaceSwitcher', kids=(4, 5, 6))
go(4, 'Front', sda=41)
go(5, 'Back', sda=51)
go(6, 'Spare', sda=61, active=0)
go(7, 'Modes')
objs[107]._t['m_Children'] = []
objs[1]._t['m_Component'] += [{'component': {'m_FileID': 3, 'm_PathID': 999}}, {'component': {'m_FileID': 0, 'm_PathID': 300}}]
objs[300] = O('MonoBehaviour', err=True)
nodes = e.prefab_spine_nodes(objs[1].read_typetree(), objs)
print(json.dumps({'nodes': [[n, a, r['m_PathID']] for n, a, r in nodes], 'pick': e.pick_spine_node(nodes)[2]['m_PathID']}))`);
    assert.deepEqual(out.nodes, [['Front', true, 41], ['Back', true, 51], ['Spare', false, 61]]);
    assert.equal(out.pick, 41, 'the Front skeleton (the fetched tokens use Front / Spine too)');
  });

  test('merge_alpha: the [alpha] texture as A, else the page\'s own alpha; RGB clamped to A (premultiplied input), multiplied for straight input (_USEBLEED_ON)', { skip: spawnSync(PY, ['-c', 'import PIL']).status !== 0 && 'no Pillow' }, () => {
    const out = py(`
from PIL import Image
rgb = Image.new('RGB', (2, 1)); rgb.putdata([(200, 100, 50), (90, 90, 90)])
alpha = Image.new('RGB', (2, 1)); alpha.putdata([(128, 128, 128), (255, 255, 255)])
rgba = Image.new('RGBA', (2, 1)); rgba.putdata([(60, 200, 10, 100), (0, 0, 0, 0)])
print(json.dumps({'split': list(e.merge_alpha(rgb, alpha).getdata()), 'own': list(e.merge_alpha(rgba, None).getdata()),
  'opaque': list(e.merge_alpha(rgb, None).getdata()), 'straight': list(e.merge_alpha(rgba, None, True).getdata())}))`);
    assert.deepEqual(out.split, [[128, 100, 50, 128], [90, 90, 90, 255]], 'A from the [alpha] texture, RGB ≤ A');
    assert.deepEqual(out.own, [[60, 100, 10, 100], [0, 0, 0, 0]], 'an RGBA page keeps its alpha (the newer tokens: _UseAlphaTex 0)');
    assert.deepEqual(out.opaque, [[200, 100, 50, 255], [90, 90, 90, 255]], 'no alpha anywhere: opaque');
    assert.deepEqual(out.straight, [[23, 78, 3, 100], [0, 0, 0, 0]], '_USEBLEED_ON: RGB × A / 255 (Pillow truncates)');
  });

  test('material_straight: _USEBLEED_ON (keyword list or string, or _UseBleed 1) is straight; _StraightAlphaInput decides nothing', () => {
    const out = py(`
m = lambda kws=None, sk=None, fl=(): {'m_ValidKeywords': kws, 'm_ShaderKeywords': sk, 'm_SavedProperties': {'m_Floats': list(fl)}}
print(json.dumps([e.material_straight(x) for x in (
  m(['_USEALPHATEX_OFF', '_USEBLEED_ON']), m(sk='_USEBLEED_ON'), m(fl=[('_UseBleed', 1.0)]),
  m(['_USEALPHATEX_OFF'], fl=[('_UseBleed', 0.0), ('_StraightAlphaInput', 1.0)]), m())]))`);
    assert.deepEqual(out, [true, true, true, false, false]);
  });

  test('material_info: textures by name with tiling, floats, colours, sorted keywords; unresolvable refs → null', () => {
    const out = py(`
class P:
    def __init__(self, obj=None, pid=1, err=False): self.m_PathID, self._o, self._e = pid, obj, err
    def read(self):
        if self._e: raise FileNotFoundError('cab-x not found')
        return self._o
tex = lambda n: NS(m_Name=n)
v2 = lambda x, y: NS(x=x, y=y)
mat = NS(m_Name='MT', m_Shader=P(err=True), m_ValidKeywords=['_NORMALMAP', 'HG_LIGHTMAP'],
  m_SavedProperties=NS(
    m_TexEnvs=[('_MainTex', NS(m_Texture=P(tex('TX_D')), m_Scale=v2(2, 1), m_Offset=v2(0, -0.0))),
               ('_BumpMap', NS(m_Texture=P(pid=0), m_Scale=v2(1, 1), m_Offset=v2(0, 0))),
               ('_EmissionMap', NS(m_Texture=P(err=True), m_Scale=v2(1, 1), m_Offset=v2(0, 0)))],
    m_Floats=[('_Cutoff', 0.40799999237060547), ('_Bad', float('nan'))],
    m_Colors=[('_EmissionColor', NS(r=0.559, g=0.559, b=0.559, a=1))]))
bg = NS(m_Name='BG', m_Shader=P(NS(m_ParsedForm=NS(m_Name='Torappu/Unlit/Texture'))), m_ShaderKeywords='B A',
  m_SavedProperties=NS(m_TexEnvs=[], m_Floats=[], m_Colors=[]))
print(json.dumps([e.material_info(mat), e.material_info(bg)]))`);
    assert.deepEqual(out[0], {
      shader: null, keywords: ['HG_LIGHTMAP', '_NORMALMAP'],
      textures: { _MainTex: { texture: 'TX_D', scale: [2, 1], offset: [0, 0] } },
      floats: { _Bad: 0, _Cutoff: 0.408 }, colors: { _EmissionColor: [0.559, 0.559, 0.559, 1] },
    });
    assert.deepEqual(out[1], { shader: 'Torappu/Unlit/Texture', keywords: ['A', 'B'], textures: {}, floats: {}, colors: {} });
  });

  test('dep_bundles: the shader bundles load beside jobs that export Materials only', () => {
    const out = py(`
import tempfile, pathlib
d = pathlib.Path(tempfile.mkdtemp())
(d / 'shaders').mkdir()
for n in ('standarddirectional.ab', 'other.ab', 'notes.txt'): (d / 'shaders' / n).write_bytes(b'')
(d / 'shaders' / 'sub.ab').mkdir()
rel = lambda ps: [p.relative_to(d).as_posix() for p in ps]
print(json.dumps({'mat': rel(e.dep_bundles(d, {'Texture2D', 'Material'})), 'sprite': rel(e.dep_bundles(d, {'Sprite'})),
                  'none': rel(e.dep_bundles(d / 'missing', {'Material'}))}))`);
    assert.deepEqual(out, { mat: ['shaders/other.ab', 'shaders/standarddirectional.ab'], sprite: [], none: [] });
  });

  test('prefab_node: local transform, parent, mesh and materials; no -0.0 in the output', () => {
    const out = py(`
class P:
    def __init__(self, obj=None, pid=1, err=False): self.m_PathID, self._o, self._e = pid, obj, err
    def read(self):
        if self._e: raise FileNotFoundError('external')
        return self._o
class Transform:
    def __init__(self, **k): self.__dict__.update(k)
class MeshFilter:
    def __init__(self, **k): self.__dict__.update(k)
class MeshRenderer:
    def __init__(self, **k): self.__dict__.update(k)
v3 = lambda x, y, z: NS(x=x, y=y, z=z)
root_go = NS(m_Name='Root')
root_tr = Transform(m_LocalPosition=v3(0, 0, 0), m_LocalRotation=NS(x=0, y=0, z=0, w=1), m_LocalScale=v3(1, 1, 1),
                    m_Father=P(pid=0), m_GameObject=P(root_go))
child_tr = Transform(m_LocalPosition=v3(-0.0, 3.5254242420196533, -8), m_LocalRotation=NS(x=0, y=-0.0, z=0, w=1),
                     m_LocalScale=v3(0.01, 0.01, 0.01), m_Father=P(root_tr), m_GameObject=None)
go = NS(m_Name='S_Background_shadow', m_Component=[
  NS(component=P(child_tr)),
  NS(component=P(MeshFilter(m_Mesh=P(NS(m_Name='S_Background_shadow'))))),
  NS(component=P(MeshRenderer(m_Materials=[P(NS(m_Name='lambert1')), P(err=True)]))),
  NS(component=P(err=True)),
])
print(json.dumps(e.prefab_node(go)))`);
    assert.deepEqual(out, {
      name: 'S_Background_shadow', parent: 'Root', pos: [0, 3.525424, -8], rot: [0, 0, 0, 1], scale: [0.01, 0.01, 0.01],
      mesh: 'S_Background_shadow', materials: ['lambert1', null],
    });
    const raw = spawnSync(PY, ['-c', `import sys; sys.path.insert(0, ${JSON.stringify(TOOL)}); import extract as e, json; print(json.dumps(e.vec(type('V', (), {'x': -0.0, 'y': float('inf'), 'z': 1e-9})())))`], { encoding: 'utf8', env: ENV });
    assert.equal(raw.stdout.trim(), '[0.0, 0, 0.0]');
  });
});

describe('extracted board-scene files (when a local client was extracted)', { skip: !manifest && 'no data/local-assets.json' }, () => {
  const onDisk = (p) => path.join(ROOT, 'public', p);
  const hasFiles = existsSync(path.join(ROOT, 'public/assets/local/mesh'));

  test('map/autochess materials.json: in the manifest as the group\'s materials', { skip: !manifest?.groups?.['map/autochess']?.materials && 'not extracted' }, () => {
    const g = manifest.groups['map/autochess'];
    assert.equal(g.materials.kind, 'Materials');
  });

  test('map/autochess materials.json: its materials, their textures and shaders', { skip: (!manifest?.groups?.['map/autochess']?.materials && 'not extracted') || (!hasFiles && 'no extracted files') }, () => {
    const g = manifest.groups['map/autochess'];
    const mats = JSON.parse(readFileSync(onDisk(g.materials.path), 'utf8'));
    assert.deepEqual(Object.keys(mats), ['MT_autochess', 'MT_autochess_Transparent', 'MT_autochess_common', 'MT_autochessi_BG']);
    assert.equal(mats.MT_autochess.textures._MainTex.texture, 'TX_autochessi_D');
    assert.equal(mats.MT_autochess.textures._BumpMap.texture, 'TX_autochessi_N');
    assert.ok(mats.MT_autochess.keywords.includes('_EMISSION'));
    assert.equal(mats.MT_autochessi_BG.shader, 'Torappu/Unlit/Texture');
    // external shader references resolve through the shaders/*.ab bundles (they were all null before)
    for (const k of ['MT_autochess', 'MT_autochess_Transparent', 'MT_autochess_common']) assert.equal(mats[k].shader, 'Torappu/Scene/StandardDirectional', k);
    const sand = JSON.parse(readFileSync(onDisk(manifest.groups['map/autochesssand'].materials.path), 'utf8'));
    for (const [k, m] of Object.entries(sand)) assert.match(m.shader || '', /^Torappu\/Scene\/(StandardRealtimeShadow|StylizedWater)$/, k);
    for (const m of Object.values(mats)) for (const t of Object.values(m.textures)) assert.ok(g[t.texture], `${t.texture} extracted`);
  });

  test('mesh/*: OBJ files with their vertex counts and a prefab.json each', { skip: !Object.keys(manifest?.groups || {}).some((k) => k.startsWith('mesh/')) ? 'not extracted' : !hasFiles && 'no extracted files' }, () => {
    const groups = Object.entries(manifest.groups).filter(([k]) => k.startsWith('mesh/'));
    assert.deepEqual(groups.map(([k]) => k).sort(), ['mesh/map_autochess_bkg', 'mesh/s_background_common', 'mesh/s_common_box_01', 'mesh/s_wind_device']);
    for (const [name, g] of groups) {
      assert.equal(g.prefab?.kind, 'Prefab', name);
      const meshes = Object.values(g).filter((x) => x.kind === 'Mesh');
      assert.ok(meshes.length >= 1, name);
      const prefab = JSON.parse(readFileSync(onDisk(g.prefab.path), 'utf8'));
      assert.equal(prefab.length, g.prefab.count);
      for (const node of prefab) {
        assert.equal(node.pos.length, 3);
        assert.equal(node.rot.length, 4);
        if (node.mesh) assert.ok(g[node.mesh], `${name}: prefab mesh ${node.mesh} exported`);
      }
      for (const m of meshes) {
        const obj = readFileSync(onDisk(m.path), 'utf8');
        const v = obj.split('\n').filter((l) => l.startsWith('v ')).length;
        assert.equal(v, m.verts, m.path);
        assert.ok(obj.split('\n').some((l) => l.startsWith('f ')), `${m.path} has faces`);
      }
    }
    const bkg = JSON.parse(readFileSync(onDisk(manifest.groups['mesh/map_autochess_bkg'].prefab.path), 'utf8'));
    assert.deepEqual(bkg.map((n) => n.name), ['S_Background_common', 'S_Background_shadow']);
  });
});

describe('char_points.py point_turns (2026-12-14: whether the skeleton\'s left-facing turn turns a point, its own turn)', { skip: !PY && 'no python3' }, () => {
  test('a child of the skeleton\'s Transform is `skel`; one beside it under the switcher is not; `rz` is its own z turn unless it follows the bone\'s', () => {
    // a fake prefab: FaceSwitcher(1) → Front(2, the skeleton renderer) → Muzzle(3, turned 90°); FaceSwitcher → HitPoint(4)
    const src = `import sys, json, math\nsys.path.insert(0, ${JSON.stringify(TOOL)})\nimport char_points as c\n`
      + `q = lambda deg: {'x': 0, 'y': 0, 'z': math.sin(math.radians(deg) / 2), 'w': math.cos(math.radians(deg) / 2)}\n`
      + `T = {1: {'m_Father': {'m_PathID': 0}, 'm_GameObject': {'m_PathID': 11}, 'm_LocalRotation': q(0)},\n`
      + `     2: {'m_Father': {'m_PathID': 1}, 'm_GameObject': {'m_PathID': 12}, 'm_LocalRotation': q(0)},\n`
      + `     3: {'m_Father': {'m_PathID': 2}, 'm_GameObject': {'m_PathID': 13}, 'm_LocalRotation': q(90)},\n`
      + `     4: {'m_Father': {'m_PathID': 1}, 'm_GameObject': {'m_PathID': 14}, 'm_LocalRotation': q(-68.6)}}\n`
      + `mbs = {12: [{'skeletonDataAsset': {'m_FileID': 1, 'm_PathID': 99}}], 13: [{'boneName': 'F_Muzzle'}]}\n`
      + `tt = lambda pid: T[pid]\n`
      + `print(json.dumps([c.point_turns(T, tt, mbs, 3, False), c.point_turns(T, tt, mbs, 3, True), c.point_turns(T, tt, mbs, 4, False)]))`;
    const r = spawnSync(PY, ['-c', src], { encoding: 'utf8', env: ENV });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), [[true, 90], [true, 0], [false, -68.6]],
      'docs/rules/fx.md 「마운트 회전」: `skel` under the skeleton\'s Transform, `rz` its own turn (none when it follows the bone\'s rotation)');
  });
});

describe('model_place.py (no UnityPy needed)', { skip: !PY && 'no python3' }, () => {
  /** Run python code with `model_place` imported as `m`; returns the parsed JSON it prints. */
  const mp = (code) => {
    const src = `import sys, json\nsys.path.insert(0, ${JSON.stringify(TOOL)})\nimport model_place as m\n${code}`;
    const r = spawnSync(PY, ['-c', src], { encoding: 'utf8', env: ENV });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  test('place: the node\'s position and scale, the Graphic\'s own place when not 0, the shadow only when a sprite draws it', () => {
    const out = mp(`
n = lambda pos, scale=1, sprite=False, active=True: {'pos': pos, 'scale': [scale, scale, scale], 'sprite': sprite, 'active': active, 'children': {}}
face, g0, g2 = n([0, -0.16, -0.1], 0.27), n([0, 0, 0]), n([0, 0, -0.2])
sh = {'pos': [0, -0.17, 0], 'scale': [0.12, 0.06, 1], 'sprite': True, 'active': True, 'children': {}}
print(json.dumps([m.place(face, g0, sh), m.place(face, g2, None), m.place(face, g0, n([0, -0.17, 0], 0.12)),
  m.place(face, g0, n([0, -0.17, 0], 0.12, True, False))]))`);
    assert.deepEqual(out[0], { face: [0, -0.16, -0.1], scale: 0.27, shadow: { at: [0, -0.17], sx: 0.12, sy: 0.06 } });
    assert.deepEqual(out[1], { face: [0, -0.16, -0.1], scale: 0.27, graphic: [0, 0, -0.2], shadow: null });
    assert.equal(out[2].shadow, null, 'a Shadow/Sprite without a SpriteRenderer (风雪之眼)');
    assert.equal(out[3].shadow, null, 'an inactive one');
  });
  test('place: an enemy prefab\'s Graphic carries the place and the 0.27 (炎佑): its scale scales the node', () => {
    const out = mp(`
n = lambda pos, scale=1: {'pos': pos, 'scale': [scale, scale, scale], 'sprite': False, 'active': True, 'children': {}}
print(json.dumps(m.place(n([0, 0, 0]), n([0, -0.2, -0.06], 0.27), None)))`);
    assert.deepEqual(out, { face: [0, 0, 0], scale: 0.27, graphic: [0, -0.2, -0.06], shadow: null });
  });
  test('shadow_of: Others/Shadow/Sprite or Shadow/Sprite, its parents\' places added and scales multiplied', () => {
    const out = mp(`
n = lambda pos, scale=1, kids=None, sprite=False, active=True: {'pos': pos, 'scale': [scale, scale, scale], 'sprite': sprite, 'active': active, 'children': kids or {}}
fly = {'children': {'Shadow': n([0, 0, 1.2], 1, {'Sprite': n([0, 0, 0], 0.06, sprite=True)})}}
big = {'children': {'Shadow': n([0, 0, 0], 0.14, {'Sprite': n([0, -0.17, 0], 1, sprite=True)})}}
off = {'children': {'Others': n([0, 0, 0], 1, {'Shadow': n([0, 0, 0], 1, {'Sprite': n([0, -0.17, 0], 0.12, sprite=True)})}, active=False)}}
print(json.dumps([m.place(n([0, 0, 0]), n([0, 0, 0], 0.2), m.shadow_of(fly))['shadow'], m.place(n([0, 0, 0]), None, m.shadow_of(big))['shadow'],
  m.shadow_of(off)['active'], m.shadow_of({'children': {}})]))`);
    assert.deepEqual(out[0], { at: [0, 0], sx: 0.06, sy: 0.06 }, 'a flyer\'s Shadow 1.2 under its root: the height is not kept');
    assert.deepEqual(out[1], { at: [0, -0.0238], sx: 0.14, sy: 0.14 }, 'the parent\'s scale scales the sprite\'s place and size');
    assert.deepEqual(out.slice(2), [false, null]);
  });
  test('child walks a node path; a token\'s skeleton node is looked for in TOKEN_MODEL_NODES order', () => {
    const out = mp(`
t = {'children': {'Graphic': {'children': {'Spine': {'children': {}, 'pos': [0, -0.15, -0.1]}}}}}
print(json.dumps([m.child(t, 'Graphic/Spine')['pos'], m.child(t, 'Graphic/FaceSwitcher'), list(m.TOKEN_MODEL_NODES)]))`);
    assert.deepEqual(out, [[0, -0.15, -0.1], null, ['DefaultSkin/FaceSwitcher', 'FaceSwitcher', 'Spine', 'Front', 'EmptyAnimator']]);
  });
});

describe('enemy_projectiles.py attack_motion: whom each mode\'s normal attack takes by motion (no UnityPy needed)', { skip: !PY && 'no python3' }, () => {
  /** attack_motion of a fake prefab tree [(path, typetree, pid)]; pointers are {m_PathID}, 0 = null. */
  const motion = (tree) => {
    const src = `import sys, json\nsys.path.insert(0, ${JSON.stringify(TOOL)})\nimport enemy_projectiles as p\n`
      + `tree = json.loads(${JSON.stringify(JSON.stringify(tree))})\ntry:\n  print(json.dumps(p.attack_motion('e', [tuple(x) for x in tree])))\nexcept SystemExit as x:\n  print(json.dumps(str(x)))`;
    const r = spawnSync(PY, ['-c', src], { encoding: 'utf8', env: ENV });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const P = (i) => ({ m_FileID: 0, m_PathID: i }), G = (i) => ({ m_PathID: i });
  const SEL = (side, mot, go, comp) => ({ _targetSide: side, _targetMotion: mot, m_GameObject: G(go), $comp: comp });
  const TRIG = (go, comp) => ({ _keepTarget: 0, _minTargetNum: 1, _overrideSearchTargetTick: -1, m_GameObject: G(go), $comp: comp });
  test('the trigger\'s selector when the input target is included, joined with the ability\'s own; a NeverTrigger and the own side take nobody', () => {
    const tree = [
      ['e', { _modes: [P(10), P(20), P(30), P(40)] }, 1],
      // A: no ability selector, `_alwaysIncludeTarget` — the trigger's first selector after the range box: 1 (隐形弩手)
      ['e/Modes/A', { _attack: P(11), _attackTrigger: P(12) }, 10],
      ['e/Modes/A/Body/Attack', { _selector: P(0), _alwaysIncludeTarget: 1 }, 11],
      ['e/Modes/A/Body/Attack/Trigger', TRIG(100, 0), 12],
      ['e/Modes/A/Body/Attack/Trigger', { _extendable: 0, _scaleble: 0, m_GameObject: G(100), $comp: 1 }, 13],
      ['e/Modes/A/Body/Attack/Trigger', SEL(2, 1, 100, 2), 14],
      // B: its own selector 1, a global trigger 3 not included (斩胄之剑's outer / inner selectors) → 1
      ['e/Modes/B', { _attack: P(21), _attackTrigger: P(22) }, 20],
      ['e/Modes/B/Body/Attack', { _selector: P(23), _alwaysIncludeTarget: 0 }, 21],
      ['e/Modes/B/Body/Attack/Selector/Selector', TRIG(200, 0), 22],
      ['e/Modes/B/Body/Attack/Selector/Selector', SEL(2, 3, 200, 1), 24],
      ['e/Modes/B/Body/Attack/Selector', SEL(2, 1, 201, 1), 23],
      // C: a NeverTrigger (扎罗 M1) — left out
      ['e/Modes/C', { _attack: P(31), _attackTrigger: P(32) }, 30],
      ['e/Modes/C/Body/Attack', { _selector: P(0), _alwaysIncludeTarget: 1 }, 31],
      ['e/Modes/C/Body/Attack', { m_GameObject: G(300) }, 32],
      // D: a group of an own-side selector and a BlockedSelector → 1; with the trigger's ALL included → 3
      ['e/Modes/D', { _attack: P(41), _attackTrigger: P(42) }, 40],
      ['e/Modes/D/Body/Attack', { _selector: P(43), _alwaysIncludeTarget: 1 }, 41],
      ['e/Modes/D/Body/Attack/Selector', { _selectorGroup: [P(44), P(45)], _passOnlyIfSatisfyAll: 0 }, 43],
      ['e/Modes/D/Body/Attack/Selector', SEL(1, 3, 401, 1), 44],
      ['e/Modes/D/Body/Attack/Selector', { _maxTargetNum: 1 }, 45],
      ['e/Modes/D/Body/Attack/Trigger', TRIG(400, 0), 42],
      ['e/Modes/D/Body/Attack/Trigger', { m_GameObject: G(400), $comp: 1 }, 46],   // a field-less GlobalRange
      ['e/Modes/D/Body/Attack/Trigger', SEL(2, 3, 400, 2), 47],
    ];
    assert.deepEqual(motion(tree), { A: 1, B: 1, D: 3 });
  });
  test('a selector of a shape it does not know stops the run (no default)', () => {
    const tree = [
      ['e', { _modes: [P(10)] }, 1],
      ['e/Modes/A', { _attack: P(11), _attackTrigger: P(0) }, 10],
      ['e/Modes/A/Body/Attack', { _selector: P(12), _alwaysIncludeTarget: 0 }, 11],
      ['e/Modes/A/Body/Attack/Selector', { _someNewField: 1 }, 12],
    ];
    assert.match(motion(tree), /e A attack: an attack selector of a shape this reader does not know/);
  });
});

describe('client_path.py: EN first, CN for what it lacks, earlier rows kept (no UnityPy needed)', { skip: !PY && 'no python3' }, () => {
  /** Run python code with `client_path` imported as `c` (no .env, no .client-cn link); returns the parsed JSON it prints. */
  const cp = (code, env = {}) => {
    const src = `import sys, json\nfrom pathlib import Path\nsys.path.insert(0, ${JSON.stringify(TOOL)})\nimport client_path as c\n`
      + `c._from_dotenv = lambda path=None, name=None: None\nc.ROOT = Path('/nonexistent')\n${code}`;
    const r = spawnSync(PY, ['-c', src], { encoding: 'utf8', env: { ...ENV, SP_CLIENT: '', SP_CLIENT_CN: '', ...env } });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  test('clients: --client as given, else the EN client then the CN one (once, when it is set up and another folder)', () => {
    // as_posix: on Windows the folders come back with backslashes
    const both = cp('print(json.dumps([[Path(p).as_posix() for p in c.clients()], c.clients(["/x"]), Path(c.client_data_cn("a")).as_posix()]))', { SP_CLIENT: '/en', SP_CLIENT_CN: '/cn' });
    assert.deepEqual(both, [['/en', '/cn'], ['/x'], '/cn/a']);
    assert.deepEqual(cp('print(json.dumps([[Path(p).as_posix() for p in c.clients()], c.client_data_cn()]))', { SP_CLIENT: '/en' }), [['/en'], null]);
    assert.deepEqual(cp('print(json.dumps([Path(p).as_posix() for p in c.clients()]))', { SP_CLIENT: '/en', SP_CLIENT_CN: '/en/' }), ['/en']);
  });
  test('kept: the earlier rows of wanted ids no client read; earlier: {} without a table', () => {
    const out = cp(`old = {'char_a': 1, 'char_b': 2, 'char_gone': 3}
print(json.dumps([c.kept(old, {'char_a'}, {'char_a', 'char_b', 'char_new'}), c.earlier('/nonexistent/t.json')]))`);
    assert.deepEqual(out, [{ char_b: 2 }, {}]);
  });
  test('an --id run: kept_all leaves every row it did not read (even one no data names); skills_of = those operators\' skills', () => {
    const out = cp(`old = {'char_a': 1, 'char_b': 2, 'char_gone': 3}
print(json.dumps([c.kept_all(old, {'char_a'}), sorted(c.skills_of(['char_a', 'char_x'], {'char_a': ['sk_a1', None, 'sk_a2'], 'char_b': ['sk_b']}))]))`);
    assert.deepEqual(out, [{ char_b: 2, char_gone: 3 }, ['sk_a1', 'sk_a2']]);
  });
  test('char_modes.py: the operator pool and skills include every other season\'s chess (data/seasons/<id>/chess.json), the current season first, its pre-table units and the operators only a kit keeps', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'sp-extract-seasons-'));
    try {
      const write = (rel, doc) => { mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); writeFileSync(path.join(dir, rel), JSON.stringify(doc)); };
      write('data/chess.json', { c1: { chessId: 'c1', charId: 'char_1_a', skills: [{ prefabId: 'sk_a', duration: 10 }] } });
      write('data/seasons/act9autochess/chess.json', {
        c1: { chessId: 'c1', charId: 'char_1_a', skills: [{ prefabId: 'sk_other' }] },
        c9: { chessId: 'c9', charId: 'char_9_new', skills: [{ prefabId: 'sk_new', duration: 0 }] },
      });
      // a unit the season builds before its tables (tools/build-data.mjs PRE_TABLE_PIECES) — and a 补位 unit of it, read by no tool
      write('data/seasons/act9autochess/backups.json', { units: {
        char_8_pre: { charId: 'char_8_pre', preTable: { tier: 1 }, forms: { '1/55/4/0': { skills: [{ prefabId: 'sk_pre1', duration: -1 }, { prefabId: 'sk_pre2', duration: 35 }] } } },
        char_7_backup: { charId: 'char_7_backup', forms: { '1/55/4/0': { skills: [{ prefabId: 'sk_backup', duration: 5 }] } } },
      } });
      // an operator only a kit keeps (data/kit-only.json, tools/build-data.mjs writeKitOnly: a later table left it out)
      write('data/kit-only.json', { operators: { char_6_kit: { name: 'k', skills: [{ index: 0, skillId: 'sk_kit', prefabId: 'sk_kit', duration: 20 }] } }, enemies: {} });
      const src = `import sys, json\nfrom pathlib import Path\nsys.path.insert(0, ${JSON.stringify(TOOL)})\nimport char_modes as m\nm.ROOT = Path(${JSON.stringify(dir)})\n`
        + 'print(json.dumps([m.pool_char_ids(), m.char_skill_prefabs(), m.skill_durations()]))';
      const r = spawnSync(PY, ['-c', src], { encoding: 'utf8', env: ENV });
      assert.equal(r.status, 0, r.stderr);
      assert.deepEqual(JSON.parse(r.stdout), [['char_1_a', 'char_6_kit', 'char_8_pre', 'char_9_new'],
        { char_1_a: ['sk_a'], char_9_new: ['sk_new'], char_8_pre: ['sk_pre1', 'sk_pre2'], char_6_kit: ['sk_kit'] }, { sk_a: 10, sk_new: 0, sk_pre1: -1, sk_pre2: 35, sk_kit: 20 }],
        'an operator only a kit keeps is read like a pre-table unit (char_modes.py kit_only_operators; docs/DATA.md §20)');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  test('add_operator.py: codenames, and only a row that names none of the added operators counts as moved', () => {
    const src = `import sys, json\nsys.path.insert(0, ${JSON.stringify(TOOL)})\nimport add_operator as a\n`
      + `before = {t: {} for t in a.TABLES}\nafter = {t: {} for t in a.TABLES}\n`
      + `before[a.TABLES[0]] = a.flat({'char_1_new': {'x': 1}, 'char_2_old': {'x': 1}, 'ops': {'char_2_old': 1}})\n`
      + `after[a.TABLES[0]] = a.flat({'char_1_new': {'x': 2}, 'char_2_old': {'x': 2}, 'ops': {'char_2_old': 1, 'sk_new_1': 3}})\n`
      + `print(json.dumps([a.codename('char_1042_phatm2'), a.codename('x'), a.moved(before, after, {'char_1_new', 'new'})]))`;
    const r = spawnSync(PY, ['-c', src], { encoding: 'utf8', env: ENV });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), ['phatm2', 'x', { 'tools/assets/local-char-modes.json': ['char_2_old/x'] }]);
  });
  test('the tracked whole-operator tables have a row for every 自选 pick (an EN-only run dropped the CN-only ones before)', async () => {
    const { LOCAL_DIY_PICKS } = await import('../shared/local-diy.js');
    const read = (n) => JSON.parse(readFileSync(path.join(ROOT, `tools/assets/local-${n}.json`), 'utf8'));
    const timing = read('attack-timing').ops;
    const shots = read('op-projectiles').ops;
    const cast = read('skill-cast').skills;
    const hud = read('skill-hud').skills;
    // every season's 自选 units (盟约's own chess are 规程 picks: test/helpers/seasonPicks.js)
    const { allSeasonData } = await import('./helpers/seasonPicks.js');
    const units = Object.assign({}, ...Object.values(allSeasonData()).map((d) => d.backups.units));
    /** The skill ids of every form record under `o` (`forms` nests them by phase, level, potential). */
    const passive = new Set();
    const skillIds = (o, out = new Set()) => {
      // (by its skill prefab: a common skill such as 夜莺's skcom_heal_up[3] is read as skcom_heal_up)
      if (Array.isArray(o?.skills)) for (const sk of o.skills) {
        out.add(sk.prefabId ?? sk.skillId);
        if (sk.skillType === 'PASSIVE') passive.add(sk.prefabId ?? sk.skillId);
      }
      else if (o && typeof o === 'object') for (const v of Object.values(o)) skillIds(v, out);
      return out;
    };
    for (const cid of LOCAL_DIY_PICKS) {
      assert.ok(timing[cid], `attack timing: ${cid}`);
      assert.ok(shots[cid], `projectiles: ${cid}`);
      const ids = skillIds(units[cid]?.forms);
      assert.ok(ids.size >= 2, `${cid} has its skills in data/backups.json`);
      for (const sid of ids) {
        // (a PASSIVE skill — 森蚺 S1 — is never cast: its prefab has no cast class, so no row)
        assert.ok(cast[sid] || passive.has(sid), `skill cast: ${cid} ${sid}`);
        assert.ok(sid in hud, `skill HUD: ${cid} ${sid}`);
      }
    }
  });
});

describe('add_operator.py and what it drives (no client needed)', { skip: !PY && 'no python3' }, () => {
  /** Run python with the tools on the path; returns the parsed JSON it prints. */
  const run = (code, env = {}) => {
    const r = spawnSync(PY, ['-c', `import sys, json\nsys.path.insert(0, ${JSON.stringify(TOOL)})\n${code}`], { encoding: 'utf8', env: { ...ENV, ...env } });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  // a piece of the hidden season with no kit yet, not in the manifest: whichever is left (the kits are added in bundles)
  const manifest = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8'));
  const season = JSON.parse(readFileSync(path.join(ROOT, 'data/seasons/act3autochess/chess.json'), 'utf8'));
  // (the tools read a chess by its body: the template a chess names, else its operator — shared/standIn.js chessBody)
  const seasonOnly = Object.values(season).map((c) => c.tmplId || c.charId).filter(Boolean).sort().find((c) => !manifest.chars[c]) ?? null;

  test('anim_keys.py reads every chess operator, in the manifest or not: no order to keep against the kit', { skip: !seasonOnly && 'every piece has its kit' }, () => {
    const ids = run('import anim_keys as k\nprint(json.dumps(k.target_ids()))');
    assert.ok(ids.includes(seasonOnly), 'a season piece');
    for (const c of Object.keys(manifest.chars)) assert.ok(ids.includes(c), c);
    assert.deepEqual(ids, [...new Set(ids)].sort());
  });

  test('the shared effects: common_* a record names and its bundle lacks; what a written prefab emits', () => {
    const r = run(`import add_operator as a
modes = {'char_1_x': {'cast': [['x_start', 'common_hit_01']], 'skills': [{'buff': ['common_ignite_attack']}, {'cast': [{'anim': 'A', 'cast': ['common_empty']}]}]}}
print(json.dumps({'miss': a.missing_common('char_1_x', modes, {'x': ['common_hit_01']}), 'none': a.missing_common('char_2_y', modes, {}),
  'emit': sorted(a.emitted_names({'nodes': [{'emit': {'effect': 'common_charge_cost_01', 'count': 3}}, {'name': 'n'}]})), 'order': a.STEPS.index('modes') < a.STEPS.index('common'), 'keys': a.STEPS.index('keys') < a.STEPS.index('timing')}))`);
    assert.deepEqual(r.miss, ['common_ignite_attack'], 'common_empty draws nothing');
    assert.deepEqual(r.none, []);
    assert.deepEqual(r.emit, ['common_charge_cost_01']);
    assert.ok(r.order, 'it reads the modes');
    assert.ok(r.keys, 'attack_timing.py and skill_cast.py read the clip keys');
  });

  test('--finish keeps the order the rebuilds depend on', () => {
    const { order, cmds } = run(`import add_operator as a
c = a.finish_commands('py', ['--cn', 'CN'], ['char_x'], ['act3autochess'])
print(json.dumps({'order': list(a.FINISH_ORDER), 'cmds': {k: [[str(x) for x in cmd] for cmd in v] for k, v in c.items()}}))`);
    assert.deepEqual(Object.keys(cmds), order, 'a command for each step, in order');
    const at = (s) => order.indexOf(s);
    assert.ok(at('templates') < at('bindings'), 'fx_bindings reads the templates');
    assert.ok(at('bindings') < at('plays'), 'the plays read the bindings');
    assert.ok(at('keys') < at('assets'), 'fetch-assets overlays the clip keys');
    assert.ok(at('assets') < at('data'), 'build-data takes the clips from the manifest');
    assert.ok(at('data') < at('seasons'));
    assert.ok(at('plays') < at('report') && at('assets') < at('report'));
    assert.ok(cmds.seasons[0].join(' ').endsWith('--offline --season act3autochess'));
    assert.ok(cmds.keys[0].join(' ').endsWith('--cn CN'));
  });

  test('--finish needs the kit written and listed, and says which', { skip: !seasonOnly && 'every piece has its kit' }, () => {
    const r = run(`import add_operator as a
print(json.dumps({'kitted': a.kit_problem('char_4224_turdus'), 'none': a.kit_problem('${seasonOnly}'),
  'unlisted': a.kit_problem('char_4224_turdus', index_src=''), 'chess': a.kit_problem('char_1033_swire2')}))`);
    assert.equal(r.kitted, null);
    assert.match(r.none, /no kit file/);
    assert.match(r.unlisted, /op-turdus\.js is not listed/);
    assert.equal(r.chess, null, 'a 盟约 chess operator\'s kit file counts');
  });

  test('--finish tells what did not arrive', () => {
    const r = run(`import add_operator as a
good = a.arrival('char_1_x', {'chars': {'char_1_x': {'spine': {'front': 1}}}}, {'ops': {'char_1_x': {}}}, [{'charId': 'char_1_x', 'attackAnim': {'base': 1}}])
bad = a.arrival('char_1_x', {'chars': {}}, {'ops': {}}, [{'charId': 'char_1_x', 'attackAnim': None}])
print(json.dumps({'good': good, 'bad': bad}))`);
    assert.deepEqual(r.good, []);
    assert.equal(r.bad.length, 3);
    for (const [i, w] of [[0, /anim-keys/], [1, /assets\.json/], [2, /attackAnim/]]) assert.match(r.bad[i], w);
  });

  test('another python: the driver starts over under the extraction environment, or stops and says so', () => {
    const noLz4 = "sys.modules['lz4'] = None\nsys.modules['lz4.block'] = None\n";
    const dir = mkdtempSync(path.join(os.tmpdir(), 'venv-'));
    mkdirSync(path.join(dir, '.venv-extract/bin'), { recursive: true });
    writeFileSync(path.join(dir, '.venv-extract/bin/python'), '');
    try {
      const re = run(`${noLz4}import os, pathlib, client_path as c
c.ROOT = pathlib.Path(${JSON.stringify(dir)})
os.execv = lambda exe, argv: (print(json.dumps({'exe': exe, 'argv': argv})), sys.exit(0))
c.ensure_extract_env(['tool.py', '--id', 'x'])`, { SP_EXTRACT_REEXEC: '' });
      assert.equal(re.exe, path.join(dir, '.venv-extract/bin/python'));
      assert.deepEqual(re.argv.slice(1), ['tool.py', '--id', 'x']);
    } finally { rmSync(dir, { recursive: true, force: true }); }
    // already started over (or no environment): a message, no loop
    const stop = spawnSync(PY, ['-c', `import sys\nsys.path.insert(0, ${JSON.stringify(TOOL)})\n${noLz4}import client_path as c\nc.ensure_extract_env(['x'])`],
      { encoding: 'utf8', env: { ...ENV, SP_EXTRACT_REEXEC: '1' } });
    assert.notEqual(stop.status, 0);
    assert.match(stop.stderr, /requirements\.txt/);
    // a tool run directly: aklz4 stops it, past the tools' per-item `except Exception`
    const direct = spawnSync(PY, ['-c', `import sys\nsys.path.insert(0, ${JSON.stringify(TOOL)})\n${noLz4}
try:
    import aklz4
except Exception:
    print('went on')`], { encoding: 'utf8', env: ENV });
    assert.notEqual(direct.status, 0);
    assert.ok(!direct.stdout.includes('went on'));
    assert.match(direct.stderr, /\.venv-extract/);
  });
});

describe('client_path.py bundles by name', { skip: !PY && 'no python3' }, () => {
  // The CN client names its bundles with a hash since 26-11-27 (caledo.e68f03.ab, hot_update_list.json abInfos[].name) and
  // leaves plain-named copies of older bundles in PersistentData; the tools name a bundle by its plain name and
  // client_path.bundle decides the file (docs/rules/fx.md 「CN 번들 이름 해시」).
  function run(dir, code) {
    const src = `import sys, json; sys.path.insert(0, ${JSON.stringify(TOOL)})\nimport client_path as c\nD = ${JSON.stringify(dir)}\n${code}`;
    const r = spawnSync(PY, ['-c', src], { encoding: 'utf8', env: ENV });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  }
  function client(list) {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'bundles-'));
    const pd = path.join(dir, 'PersistentData/Bundles'), sa = path.join(dir, 'StreamingAssets/AB/Windows');
    for (const [root, rel] of [[sa, 'charpack/char_1_a.abc123.ab'], [pd, 'charpack/char_1_a.ab'], [pd, 'chararts/char_2_b.ab'],
      [sa, 'chararts/char_2_b.ab'], [sa, 'battle/prefabs/effects/x.def456.ab'], [sa, 'anon/q.bin']]) {
      mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      writeFileSync(path.join(root, rel), '');
    }
    if (list) writeFileSync(path.join(pd, 'hot_update_list.json'), JSON.stringify({ abInfos: list.map((name) => ({ name })) }));
    return dir;
  }
  const LIST = ['charpack/char_1_a.abc123.ab', 'chararts/char_2_b.ab', 'battle/prefabs/effects/x.def456.ab', 'anon/q.bin', 'x.idx'];
  // as_posix: on Windows str() of the relative path has backslashes, and the expected values are written with slashes
  const REL = (dir) => `lambda p: None if p is None else p.relative_to(${JSON.stringify(dir)}).as_posix()`;

  test('a plain name is the current hashed file; a copy the list does not name is never read', () => {
    const dir = client(LIST);
    try {
      const r = run(dir, `R = ${REL(dir)}
print(json.dumps({
  'plain': R(c.bundle(D, 'charpack/char_1_a.ab')), 'hashed': R(c.bundle(D, 'charpack/char_1_a.abc123.ab')),
  'copies': [R(p) for p in c.bundle_copies(D, 'chararts/char_2_b.ab')],
  'fromBundleFolder': R(c.bundle(D + '/StreamingAssets/AB/Windows', 'chararts/char_2_b.ab')),
  'glob': [[n, R(p)] for n, p in c.bundle_glob(D, 'charpack/*.ab')], 'bin': [n for n, _ in c.bundle_glob(D, 'anon/*.bin')],
  'effects': [n for n, _ in c.bundle_glob(D, 'battle/prefabs/effects/*.ab')], 'gone': R(c.bundle(D, 'charpack/char_9_z.ab')),
  'stale': c.is_current_bundle(D, D + '/PersistentData/Bundles/charpack/char_1_a.ab'),
  'current': c.is_current_bundle(D, D + '/StreamingAssets/AB/Windows/charpack/char_1_a.abc123.ab'),
  'files': list(c.bundle_files(D, 'chararts/*.ab')),
}))`);
      assert.deepEqual(r, {
        plain: 'StreamingAssets/AB/Windows/charpack/char_1_a.abc123.ab', hashed: 'StreamingAssets/AB/Windows/charpack/char_1_a.abc123.ab',
        copies: ['PersistentData/Bundles/chararts/char_2_b.ab', 'StreamingAssets/AB/Windows/chararts/char_2_b.ab'],
        fromBundleFolder: 'PersistentData/Bundles/chararts/char_2_b.ab',
        glob: [['charpack/char_1_a.ab', 'StreamingAssets/AB/Windows/charpack/char_1_a.abc123.ab']], bin: ['anon/q.bin'],
        effects: ['battle/prefabs/effects/x.ab'], gone: null, stale: false, current: true, files: ['chararts/char_2_b.ab'],
      });
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('a client without the list is read as before: every bundle of both folders, PersistentData first', () => {
    const dir = client(null);
    try {
      const r = run(dir, `R = ${REL(dir)}
print(json.dumps({'plain': R(c.bundle(D, 'charpack/char_1_a.ab')), 'glob': [n for n, _ in c.bundle_glob(D, 'charpack/*.ab')],
  'stale': c.is_current_bundle(D, D + '/PersistentData/Bundles/charpack/char_1_a.ab')}))`);
      assert.deepEqual(r, { plain: 'PersistentData/Bundles/charpack/char_1_a.ab', glob: ['charpack/char_1_a.ab', 'charpack/char_1_a.abc123.ab'], stale: true });
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('no other tool joins a bundle folder with a bundle name itself (it would miss the hashed CN names)', () => {
    const bad = [];
    for (const f of readdirSync(TOOL).filter((n) => n.endsWith('.py') && n !== 'client_path.py')) {
      readFileSync(path.join(TOOL, f), 'utf8').split('\n').forEach((line, i) => {
        if (/['"](PersistentData\/Bundles|StreamingAssets\/AB\/Windows)\/[A-Za-z[]/.test(line)) bad.push(`${f}:${i + 1}: ${line.trim()}`);
      });
    }
    assert.deepEqual(bad, [], 'look the bundle up with client_path.bundle / bundle_glob (docs/rules/fx.md 「CN 번들 이름 해시」)');
  });
});
