// The folded shop's official panel (docs/rules/ui.md 「접힌 상점」): ui/shopArt.js shopFoldArt's sprites, the variables
// css/shop-art.css reads, and its place clear of the bench under the folded camera.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GEO } from '../../shared/constants.js';
import { data } from '../../public/js/data.js';
import { shopFoldArt } from '../../public/js/ui/shopArt.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { HUD_REM } from '../../public/js/ui/fieldHost.js';
import { tileQuad } from '../helpers/tileQuad.js';

const read = (/** @type {string} */ p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const CSS = read('public/css/shop-art.css');
const NAMES = ['shopPanel/bg_open_1', 'shopPanel/level', 'shopPanel/bg_money', 'shopPanel/bg_open_shadow', 'shopPanel/icon_dialog'];
const THEME = ['seasonSkin/chess_frame_normal', 'seasonSkin/bg_open', 'seasonSkin/level', 'seasonSkin/bg_money', 'seasonSkin/close_text_shadow', 'seasonSkin/open_arrow'];

/** shopFoldArt over a manifest with these ui keys. @param {string[]} keys @param {unknown} [pack] */
function foldOf(keys, pack = null) {
  const get = data.get;
  const m = { ui: Object.fromEntries(keys.map((k) => [k, `/assets/ui/${k}.png`])) };
  data.get = (/** @type {string} */ k) => (k === 'assets' ? m : get.call(data, k));
  try { return shopFoldArt(/** @type {import('../../public/js/ui/prefab/view.js').Pack | null} */ (pack)); } finally { data.get = get; }
}
const varsOf = (/** @type {string} */ style) => [...style.matchAll(/(--sf-[a-z]+):url\("([^"]+)"\)/g)].map((x) => x[1]);

describe('the folded shop\'s official panel', () => {
  test('盟约 draws autochess_shop\'s parts, 规程 its theme\'s; a missing sprite or a picked theme keeps the CSS tab', () => {
    const en = foldOf(NAMES);
    assert.equal(en?.cls, 'has-fold-art');
    assert.equal(en?.theme, false);
    const cn = foldOf([...NAMES, ...THEME]);
    assert.equal(cn?.cls, 'has-fold-art has-shop-theme');
    assert.equal(cn?.theme, true);
    assert.doesNotMatch(cn?.style ?? 'shopPanel', /shopPanel/, 'the theme mixes in no default sprite');
    for (const k of NAMES) assert.equal(foldOf(NAMES.filter((n) => n !== k)), null, `without ${k}`);
    for (const k of THEME.slice(1)) assert.equal(foldOf([...NAMES, ...THEME.filter((n) => n !== k)]), null, `without ${k}`);
    assert.equal(foldOf(NAMES, {}), null, 'a picked theme');
    // every variable the stylesheet reads is one of the two sets, and the other way round
    const written = new Set([...varsOf(en?.style ?? ''), ...varsOf(cn?.style ?? '')]);
    const used = new Set([...CSS.matchAll(/var\((--sf-[a-z]+)\)/g)].map((x) => x[1]));
    assert.deepEqual([...used].sort(), [...written].sort());
  });

  test('the panel stands right of every bench and board tile under the folded camera, so hudBands needs no taller band', () => {
    // the panel's unit is the bar's (css/shop-art.css --u): the cap keeps it off the last bench pad of the right boss half
    const unit = CSS.match(/\.shopbar-tab\.has-fold-art \{ --u: min\(var\(--ui-u, \.015rem\), calc\(\(100vw - 4\.75rem\) \/ (\d+)\)\); \}/);
    assert.ok(unit, 'the folded panel\'s --u');
    const left = Math.max(182 - 1.2 + 7.5, 195 + 18.5); // the LEVEL box hangs out on the left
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
          const covered = Math.max(...q.map((p) => p.x)) > w - left * u && Math.max(...q.map((p) => p.y)) > h - 212 * u;
          assert.ok(!covered, `${kind}${side} ${w}×${h}: the folded shop covers tile ${r},${c} (docs/rules/ui.md 「접힌 상점」)`);
          seen++;
        }
      }
    }
    assert.ok(seen > 400, `${seen} tiles looked at`);
  });
});
