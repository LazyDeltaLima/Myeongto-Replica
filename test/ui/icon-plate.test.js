// The avatar / item icon plate (docs/rules/ui.md 「정비 화면 HUD」 「아이콘 바탕판 없음」): the official bond popup member
// (autochess_hud_bond_char_item img_char_avatar), the unit card's equipped item (act3autochess_char_equip_pair icon_equip)
// and the equipment swap dialog (its own avatart_bg plate) draw the picture on no plate of UnitThumb's; this remake's
// tinted plate, tier border and cut corner are the CSS fallback's look only.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const WHY = 'docs/rules/ui.md 「정비 화면 HUD」 「아이콘 바탕판 없음」: the official view has no plate under this picture';

/** The declarations of the first CSS rule whose selector list holds `sel`. @param {string} css @param {string} sel */
function ruleWith(css, sel) {
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)) if (m[1].split(',').map((s) => s.trim()).includes(sel)) return m[2];
  return null;
}

describe('UnitThumb draws no plate where the official view has none', () => {
  const css = read('public/css/screens/game-panels.css');

  test('plate=false is the bare class; the bare rule drops the plate, border, cut corner and the item inset', () => {
    assert.match(read('public/js/ui/gameComponents.js'), /plate = true \}\) \{/, 'UnitThumb takes `plate` (default: the plate)');
    assert.match(read('public/js/ui/gameComponents.js'), /!plate && 'uthumb--bare'/);
    for (const sel of ['.uthumb--bare .uthumb__art', '.dart__pane .ditem .uthumb__art']) {
      const r = ruleWith(css, sel);
      assert.ok(r, `${sel}: no rule — ${WHY}`);
      for (const d of [/background: none/, /border: 0/, /clip-path: none/, /box-shadow: none/]) assert.match(r, d, `${sel} ${d} — ${WHY}`);
    }
    for (const sel of ['.uthumb--bare.uthumb--item .uthumb__art img', '.dart__pane .ditem .uthumb__art img']) {
      assert.match(ruleWith(css, sel) || '', /width: 100%; height: 100%/, `${sel}: the icon fills its box (icon_equip 100 in 100) — ${WHY}`);
    }
    for (const sel of ['.uthumb--bare.is-golden::after', '.dart__pane .ditem .uthumb::after']) {
      assert.match(ruleWith(css, sel) || '', /content: none/, `${sel}: no elite edge — ${WHY}`);
    }
  });

  test('the official card\'s equipped item draws no tier badge (icon_equip only)', () => {
    const r = ruleWith(read('public/css/hud-art.css'), '.dart__pane .ditem .uthumb__tier');
    assert.match(r || '', /display: none/, `.dart__pane .ditem .uthumb__tier — ${WHY}`);
  });

  test('the bond popup member and the swap dialog pass plate=false while their official art is drawn', () => {
    assert.match(read('public/js/ui/bondStrip.js'), /<\$\{UnitThumb\} kind="chess" id=\$\{mb\.id\}[^>]*plate=\$\{!hudArt\(\)\.cls\}/, `bond popup member — ${WHY}`);
    const eqr = read('public/js/ui/equipReplace.js');
    assert.match(eqr, /<\$\{UnitThumb\} kind="item"[^>]*plate=\$\{!localAsset\('ui\/battle', 'equip_replace_bg'\)\}/, `swap dialog item — ${WHY}`);
    assert.match(eqr, /<\$\{UnitThumb\} kind="chess"[^>]*plate=\$\{!localAsset\('ui\/battle', 'equip_replace_avatart_bg'\)\}/, `swap dialog avatar — ${WHY}`);
  });
});
