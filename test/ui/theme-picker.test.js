// The settings' 主题 tab (ui/themePicker.js; docs/rules/ui.md 「우르수스 단결단 테마 HUD」): the themes come from the theme
// season's config `uiThemes` (tools/build-data.mjs uiThemesOf) in the table's order, the default card is the setting
// `uiTheme` '' and an official theme its own id, and the picker's boxes are the prefabs' (css/theme-picker.css).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listThemes, wornId, themeSetting } from '../../public/js/ui/themePicker.js';
import { THEME_IDS } from '../../public/js/ui/prefab/theme.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

test('the tab lists 规程\'s config themes in sortId order, and a card maps to the setting uiTheme', () => {
  const cfg = JSON.parse(read('data/seasons/act3autochess/config.json'));
  const themes = listThemes(cfg.uiThemes);
  assert.deepEqual(themes.map((x) => x.id), ['ac_n_initial', 'ac_n_iron']);
  assert.deepEqual(themes.map((x) => x.voice), ['NONE', 'SINGLE'], 'the default has no voice pack: 卫戍语音 hidden there');
  assert.deepEqual(themes.map((x) => themeSetting(x.id)), ['', 'ac_n_iron'], 'the default card wears uiTheme \'\'');
  for (const x of themes) assert.ok(THEME_IDS.includes(themeSetting(x.id)), x.id);
  assert.equal(wornId(themes, ''), 'ac_n_initial');
  assert.equal(wornId(themes, 'ac_n_iron'), 'ac_n_iron');
  assert.equal(wornId(themes, 'ac_s_closur'), 'ac_n_initial', 'a theme the list lacks shows the default as worn');
  assert.deepEqual(listThemes(null), []);
  assert.deepEqual(listThemes({ x: { id: 'b', sortId: 2 }, y: { id: 'a', sortId: 1 }, z: null }).map((x) => x.id), ['a', 'b']);
});

test('the picker CSS places each kept prefab node and reads the sprites the page hands it', () => {
  const css = read('public/css/theme-picker.css');
  const js = read('public/js/ui/themePicker.js');
  for (const node of ['panel_left_preview', 'img_preview', 'obj_topmenu_back', 'panel_right_list', 'img_list_bg', 'list_scroll',
    'panel_bottom_bar', 'img_bottom_bg', 'panel_owned', 'text_skin_desc', 'obj_voice_preview', 'grp_confirm', 'toggle_confirm',
    'obj_first_select', 'obj_second_select', 'btn_confirm', 'panel_back_rect', 'img_thumbnail', 'img_name_bg', 'text_skin_name',
    'panel_set', 'img_applied_icon', 'panel_selected', 'img_select_frame', 'btn_click']) {
    assert.match(css, new RegExp(`\\.tmn--${node}\\b[^{]*\\{ left:`), `css: ${node}`);
    assert.match(js, new RegExp(`tmn--${node}\\b`), `js: ${node}`);
  }
  for (const m of css.matchAll(/var\(--tpa-([a-z-]+), none\)/g)) assert.ok(js.includes(`'${m[1].replace(/-/g, '_')}'`), `sprite ${m[1]} handed by SPRITES`);
  assert.match(css, /\.tps \.tmn--text_label \{ line-height: 1; margin: calc\(var\(--tu\) \* -6\) 0; \}/, 'a button label\'s line box is its font size');
  assert.match(css, /width: max\(100%, var\(--tap-min\)\); height: max\(100%, var\(--tap-min\)\)/, 'the small buttons reach --tap-min (44 px)');
  assert.match(read('public/index.html'), /href="\/css\/theme-picker\.css"/);
});
