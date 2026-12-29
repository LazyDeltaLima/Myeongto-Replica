// The folded shop's official panel (docs/rules/ui.md 「접힌 상점」): ui/shopArt.js shopFoldArt's sprites, the variables
// css/shop-art.css reads, and its place clear of the bench under the folded camera.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GEO } from '../../shared/constants.js';
import { data } from '../../public/js/data.js';
import { shopFoldArt, shopLockArt } from '../../public/js/ui/shopArt.js';
import { makePack } from '../../public/js/ui/prefab/view.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { HUD_REM } from '../../public/js/ui/fieldHost.js';
import { tileQuad } from '../helpers/tileQuad.js';

const read = (/** @type {string} */ p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const CSS = read('public/css/shop-art.css');
const NAMES = ['shopPanel/bg_open_1', 'shopPanel/level', 'shopPanel/bg_money', 'shopPanel/bg_open_shadow', 'shopPanel/icon_dialog'];
const THEME = ['seasonSkin/chess_frame_normal', 'seasonSkin/bg_open', 'seasonSkin/level', 'seasonSkin/bg_money', 'seasonSkin/close_text_shadow', 'seasonSkin/open_arrow'];

/** A 乌萨斯齐心团 pack of the folded panel's nodes, each named after its place: the extract is not in the repository.
 * @param {string} [without] a sprite left out */
function ironPack(without = '') {
  const img = (/** @type {string} */ sprite, color = '#FFFFFF') => ({ type: 'simple', color, sprite, file: `sprites/${sprite}.webp`, w: 1, h: 1 });
  const node = (/** @type {string} */ name, /** @type {unknown[]} */ children = [], /** @type {unknown} */ image = undefined) => ({ name, image, children });
  const root = node('panel_shop_main', [
    node('state_able', [node('btn_open', [
      node('bg', [], img('panel')),
      node('root_level', [node('bg', [], img('level')), node('root_level_num', [node('img_text_num', [], { type: 'simple', color: '#B9E2D6', sprite: null })])]),
      node('char', [], img('char_2')),
    ])]),
    node('root_text_unfold', [node('tip_bg', [], img('pill')), node('open_arrow', [], img('arrow'))]),
  ]);
  const lv = [1, 2, 3, 4, 5, 6].map((n) => [`lv_${n}`, `sprites/lv_${n}.webp`]);
  const files = ['panel', 'level', 'char_2', 'pill', 'arrow', ...lv.map(([n]) => n)].filter((n) => n !== without);
  const groups = { 'themes/t': Object.fromEntries(files.map((n) => [`sprites/${n}.webp`, { path: `/assets/local/themes/t/sprites/${n}.webp` }])) };
  return makePack(groups, 'themes/t', /** @type {import('../../public/js/ui/prefab/view.js').Pack['doc']} */ (/** @type {unknown} */ ({ spPrefabs: 1, prefabs: { 'shop/panel_shop_main': root }, hubs: { shop_level_text_hub: lv }, clips: {} })));
}

/** The pack of a look's locked panel (state_disable), as its prefab holds it. @param {'盟约' | '规程' | 'iron'} look */
function lockPack(look) {
  const img = (/** @type {string} */ sprite) => ({ type: 'simple', color: '#FFFFFF', sprite, file: `sprites/${sprite}.webp`, w: 1, h: 1 });
  const node = (/** @type {string} */ name, /** @type {unknown[]} */ children = [], more = {}) => ({ name, children, ...more });
  const level = { 盟约: [node('level_num', [], { text: { color: '#A1A1A1' } })],
    规程: [node('bg', [], { image: img('level_lock') }), node('root_level_num', [node('dynamic_text_num', [], { text: { color: '#9B9B9B' } })])],
    iron: [node('root_level_num', [node('img_text_num', [], { image: { type: 'simple', color: '#CDCDCD', sprite: null } })])] }[look];
  const shut = node('state_disable', [node('btn_disable', [node('bg', [], { image: img('bg_lock') }), node('root_level', level)])]);
  const prefabs = look === '盟约' ? { 'shop/autochess_shop': node('autochess_shop', [node('main_view', [shut])]) } : { 'shop/panel_shop_main': node('panel_shop_main', [shut]) };
  const groups = { 'themes/t': Object.fromEntries(['bg_lock', 'level_lock'].map((n) => [`sprites/${n}.webp`, { path: `/assets/local/themes/t/sprites/${n}.webp` }])) };
  return makePack(groups, 'themes/t', /** @type {import('../../public/js/ui/prefab/view.js').Pack['doc']} */ (/** @type {unknown} */ ({ spPrefabs: 1, prefabs, clips: {} })));
}

/** shopFoldArt over a manifest with these ui keys. @param {string[]} keys @param {unknown} [pack] */
function foldOf(keys, pack = null) {
  const get = data.get;
  const m = { ui: Object.fromEntries(keys.map((k) => [k, `/assets/ui/${k}.png`])) };
  data.get = (/** @type {string} */ k) => (k === 'assets' ? m : get.call(data, k));
  try { return shopFoldArt(/** @type {import('../../public/js/ui/prefab/view.js').Pack | null} */ (pack)); } finally { data.get = get; }
}
const varsOf = (/** @type {string} */ style) => [...style.matchAll(/(--sf-[a-z0-9]+):/g)].map((x) => x[1]);

describe('the folded shop\'s official panel', () => {
  test('盟约 draws autochess_shop\'s parts, 规程 its theme\'s; 乌萨斯齐心团 lays its own over them; a missing sprite keeps the CSS tab', () => {
    const en = foldOf(NAMES);
    assert.equal(en?.cls, 'has-fold-art');
    assert.equal(en?.theme, false);
    const cn = foldOf([...NAMES, ...THEME]);
    assert.equal(cn?.cls, 'has-fold-art has-shop-theme');
    assert.equal(cn?.theme, true);
    assert.doesNotMatch(cn?.style ?? 'shopPanel', /shopPanel/, 'the theme mixes in no default sprite');
    for (const k of NAMES) assert.equal(foldOf(NAMES.filter((n) => n !== k)), null, `without ${k}`);
    for (const k of THEME.slice(1)) assert.equal(foldOf([...NAMES, ...THEME.filter((n) => n !== k)]), null, `without ${k}`);
    const iron = foldOf([...NAMES, ...THEME], ironPack());
    assert.equal(iron?.cls, 'has-fold-art has-shop-theme has-shop-iron');
    const last = Object.fromEntries((iron?.style ?? '').split(';').map((d) => [d.slice(0, d.indexOf(':')), d.slice(d.indexOf(':') + 1)]));
    const own = (/** @type {string} */ n) => `url("/assets/local/themes/t/sprites/${n}.webp")`;
    assert.deepEqual([last['--sf-panel'], last['--sf-level'], last['--sf-char'], last['--sf-text'], last['--sf-arrow'], last['--sf-lv4'], last['--sf-ink']],
      [own('panel'), own('level'), own('char_2'), own('pill'), own('arrow'), own('lv_4'), '#B9E2D6'], 'each the sprite its state_able node shows');
    assert.match(last['--sf-money'], /seasonSkin\/bg_money/, 'the funds plate is the season\'s: the theme\'s prefab leaves its box empty');
    for (const n of ['panel', 'level', 'char_2', 'pill', 'arrow', 'lv_6']) assert.equal(foldOf([...NAMES, ...THEME], ironPack(n))?.cls, cn?.cls, `a pack without ${n}: the default panel, not a half-drawn one`);
    assert.equal(foldOf([...NAMES, ...THEME])?.cls, cn?.cls, 'taken off again');
    // the locked panel over each of the three, from its own prefab node
    const url = (/** @type {string} */ n) => `url("/assets/local/themes/t/sprites/${n}.webp")`;
    assert.equal(shopLockArt(lockPack('盟约')), `--sf-lock:${url('bg_lock')};--sf-lockink:#A1A1A1`);
    assert.equal(shopLockArt(lockPack('规程')), `--sf-lock:${url('bg_lock')};--sf-locklevel:${url('level_lock')};--sf-lockink:#9B9B9B`);
    assert.equal(shopLockArt(lockPack('iron')), `--sf-lock:${url('bg_lock')};--sf-lockink:#CDCDCD`);
    assert.equal(shopLockArt(ironPack()), null, 'a pack without the locked node: the open panel, greyed');
    assert.equal(shopLockArt(null), null);
    // every variable the stylesheet reads is one of the sets (--sf-lv: the level's own, set by data-lv), and the other way round
    const written = new Set(['--sf-lv', ...varsOf(en?.style ?? ''), ...varsOf(cn?.style ?? ''), ...varsOf(iron?.style ?? ''), ...varsOf(shopLockArt(lockPack('规程')) ?? '')]);
    const used = new Set([...CSS.matchAll(/var\((--sf-[a-z0-9]+)[,)]/g)].map((x) => x[1]));
    assert.deepEqual([...used].sort(), [...written].sort());
  });

  test('the panel stands right of every bench and board tile under the folded camera, so hudBands needs no taller band', () => {
    // the panel's unit is the bar's (css/shop-art.css --u): the cap keeps it off the last bench pad of the right boss half
    const unit = CSS.match(/\.shopbar-tab\.has-fold-art \{ --u: min\(var\(--ui-u, \.015rem\), calc\(\(100vw - 4\.75rem\) \/ (\d+)\)\); \}/);
    assert.ok(unit, 'the folded panel\'s --u');
    // [left edge from the screen's right, lower edge, upper edge]: 盟约's and 规程's boxes in one, the LEVEL box hanging out on
    // the left; 乌萨斯齐心团's panel with its funds plate, and its wider LEVEL box from where bg_lv is opaque (13 in: before it is
    // its soft shadow, and the box takes no press); then the locked panels: 盟约's (规程's stands where its open one does) and
    // 乌萨斯齐心团's; the LEVEL box in its picture stands where the open one does, only the tip of its knob (3 units) lies on the
    // last boss tile's corner — nothing can be placed while the shop is shut, and it takes no press
    const boxes = [[Math.max(182 - 1.2 + 7.5, 195 + 18.5), 0, 212], [189, 0, 211.5], [229 - 13, 49, 153],
      [187.5, 5.8, 187.8], [184, 0, 207]];
    const rows = JSON.parse(read('data/stages.json')).act2autochess_m01.rows;
    let seen = 0;
    for (const [w, h] of [[1920, 1080], [2560, 1080], [1280, 720], [1680, 1050], [1024, 768], [960, 411], [844, 390], [740, 360]]) {
      const rem = Math.max(40, Math.min(w / 19.2, h / 10.8, 240));
      const u = Math.min(0.015 * rem, (w - 4.75 * rem) / Number(unit[1]));
      const hud = { top: rem * HUD_REM.bondStripBottom, bottom: rem * HUD_REM.shopTabTop + HUD_REM.shopTabBorderPx };
      for (const [kind, from, to, side] of /** @type {const} */ ([['prep', 7, 12, 'L'], ['bossPrep', 0, 5, 'L'], ['bossPrep', 0, 5, 'R']])) {
        const cam = presetCamera(kind, { width: w, height: h }, { ...(kind === 'prep' ? { rect: { ...GEO.NORMAL_RECT } } : {}), side, shop: false, hud });
        for (let r = from; r <= to; r++) for (let c = side === 'L' ? 0 : 11; c <= (side === 'L' ? 9 : 20); c++) {
          if (!/[aAf]/.test(rows[r][c])) continue;
          const q = tileQuad(cam, r, c, 0.39);
          const [right, top, bottom] = [Math.max(...q.map((p) => p.x)), Math.min(...q.map((p) => p.y)), Math.max(...q.map((p) => p.y))];
          const covered = boxes.some(([left, lo, hi]) => right > w - left * u && bottom > h - hi * u && top < h - lo * u);
          assert.ok(!covered, `${kind}${side} ${w}×${h}: the folded shop covers tile ${r},${c} (docs/rules/ui.md 「접힌 상점」)`);
          seen++;
        }
      }
    }
    assert.ok(seen > 400, `${seen} tiles looked at`);
  });
});
