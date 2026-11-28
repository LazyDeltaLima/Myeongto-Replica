// 乌萨斯齐心团 (ac_n_iron) shop look: ui/shopArt.js hands the theme's shop sprites — each the one its prefab node shows —
// and its skinColorDataDict colours to css/shop-art.css (docs/rules/ui.md 「우르수스 단결단 테마 HUD」).

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { makePack } from '../../public/js/ui/prefab/view.js';
import { ironShopVars, shopArt } from '../../public/js/ui/shopArt.js';

const IRON = new URL('../../public/assets/local/themes/ac_n_iron/prefabs.json', import.meta.url);
const LOCAL = new URL('../../data/local-assets.json', import.meta.url);
const CSS = readFileSync(new URL('../../public/css/shop-art.css', import.meta.url), 'utf8');

/** @param {string[]} vars */
const asMap = (vars) => new Map(vars.map((v) => [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)]));

test('a theme pack without the look\'s sprites keeps the default 规程 shop', () => {
  assert.equal(ironShopVars(makePack({}, 'themes/x', { spPrefabs: 1, prefabs: {}, clips: {} })), null);
  assert.equal(ironShopVars(/** @type {any} */ (null)), null);
});

describe('乌萨斯齐心团 shop (local extract; skipped without it)', { skip: !(existsSync(IRON) && existsSync(LOCAL)) && 'no local ac_n_iron extract' }, () => {
  const pack = () => {
    const doc = JSON.parse(readFileSync(IRON, 'utf8'));
    const groups = JSON.parse(readFileSync(LOCAL, 'utf8')).groups;
    return makePack(groups, 'themes/ac_n_iron', doc);
  };

  test('every slot finds its node\'s sprite, the same-name ones by the node (char_2, not the double-check char)', () => {
    const p = pack();
    const vars = asMap(ironShopVars(p) || []);
    const file = (/** @type {string} */ k) => (vars.get(k) || '').replace(/^url\("\/assets\/local\/themes\/ac_n_iron\/|"\)$/g, '');
    assert.equal(file('--sa-char'), 'sprites/char_2.webp', 'the close box portrait is group_bg/char\'s sprite');
    assert.equal(file('--sa-close'), 'sprites/btn_big_close.webp', 'the close plate, not the 32×25 bg_close');
    assert.equal(file('--sa-tip'), 'sprites/bg_close.webp');
    assert.equal(file('--sa-card-empty'), 'sprites/card_empty.webp');
    assert.equal(file('--sa-card-mask'), 'sprites/mask_char.webp');
    assert.equal(file('--sa-card-frame3'), 'sprites/chess_frame_level_six.webp');
    assert.equal(file('--sa-up-lv4'), 'sprites/upgrade_lv_4.webp');
    assert.equal(file('--sa-tier6'), 'sprites/chess_level_icon_6.webp');
    for (const [k, v] of vars) if (v.startsWith('url(')) assert.match(v, /^url\("\/assets\/local\/themes\/ac_n_iron\/sprites\/[\w.-]+\.webp"\)$/, k);
    assert.equal(vars.get('--sa-name'), p.doc.colors?.chessNameColor);
    assert.equal(vars.get('--sa-bond'), p.doc.colors?.bondColor);
    assert.equal(vars.get('--sa-garrison'), p.doc.colors?.garrisonIconColor1);
    // the first tap's (btn_double_check) layers: the card's own `char`, not the close box's, and the node's own colours
    assert.equal(file('--sa-dc-char'), 'sprites/char.webp');
    assert.equal(file('--sa-dc-matte'), 'sprites/matte.webp');
    assert.equal(file('--sa-dcx-char'), 'sprites/char_grey.webp');
    assert.equal(vars.get('--sa-dc-bar-color'), '#BCFCEA');
    assert.equal(vars.get('--sa-dc-text'), '#BCFCEA');
    assert.equal(vars.get('--sa-dcx-bar-color'), '#6F6F6F');
    assert.equal(vars.get('--sa-dcx-text'), '#A3A3A3');
  });

  test('css/shop-art.css 「乌萨斯齐心团」 reads only variables the bar sets', () => {
    const block = CSS.slice(CSS.indexOf('乌萨斯齐心团 (ac_n_iron'));
    assert.ok(block.length > 1000, 'the 乌萨斯齐心团 block is in css/shop-art.css');
    const src = readFileSync(new URL('../../public/js/ui/shopArt.js', import.meta.url), 'utf8');
    const set = new Set([...asMap(ironShopVars(pack()) || []).keys(), ...src.match(/--sa-[a-z0-9-]+/g) || [], ...(block.match(/--sa-[a-z0-9-]+(?=\s*:)/g) || [])]);
    const used = [...new Set(block.match(/var\(--sa-[a-z0-9-]+/g) || [])].map((v) => v.slice(4));
    assert.ok(used.length > 20, 'the block reads the theme variables');
    const missing = used.filter((v) => !set.has(v));
    assert.deepEqual(missing, [], 'css/shop-art.css reads a variable ui/shopArt.js never sets (docs/rules/ui.md 「우르수스 단결단 테마 HUD」)');
  });

  test('the bar takes has-shop-iron only with the match\'s theme pack', async () => {
    const { data } = await import('../../public/js/data.js');
    const get = data.get;
    const m = { ui: { 'shopCard/frame_lv1': '/en/f1.png', 'shopPanel/bg_close': '/en/c.png', 'shopPanel/refresh_bg_normal': '/en/r.png' } };
    data.get = (/** @type {string} */ n) => (n === 'assets' ? m : n === 'local' ? { groups: {} } : get.call(data, n));
    try {
      const p = pack();
      const a = shopArt(p);
      assert.match(a.cls, /has-shop-art/);
      assert.match(a.cls, /has-shop-theme/);
      assert.match(a.cls, /has-shop-iron/);
      assert.match(a.style, /--sa-card-frame1:url\("\/en\/f1\.png"\).*--sa-card-frame1:url\("\/assets\/local\/themes\/ac_n_iron\/sprites\/chess_frame_normal\.webp"\)/,
        'the theme frame comes after (and so over) the default one');
      assert.doesNotMatch(shopArt(null).cls, /has-shop-iron/);
    } finally { data.get = get; }
  });
});
