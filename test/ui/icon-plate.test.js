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
    assert.match(eqr, /<\$\{UnitThumb\} kind="chess"[^>]*plate=\$\{!ava\.bg\}/, `swap dialog avatar (swapAvatarArt) — ${WHY}`);
  });
});

// docs/rules/ui.md 「장비 아이콘 바탕」: the official card draws an item with its trap's skill icon (the grey / gold plate and
// the white frame are drawn in), the one ArtCollection.GetSkillIcon gives for the skill at the table's status.skillIndex.
describe('the official card draws an item with its skill icon', () => {
  const WHY2 = 'docs/rules/ui.md 「정비 화면 HUD」 「장비 아이콘 바탕」: the official card draws the item\'s skill icon (plate drawn in)';
  const seasons = ['data/items.json', 'data/seasons/act3autochess/items.json'].map((f) => [f, JSON.parse(read(f))]);

  test('every item record names its skill icon; plain _1, merged _2, a 组合 result _2 (golden though skillIndex 0)', () => {
    for (const [f, items] of seasons) {
      const recs = Object.values(items);
      assert.ok(recs.length > 50, `${f}: the items were read`);
      for (const it of recs) assert.match(String(it.skillIconId), /^sktok_ac\w+_\d$/, `${f} ${it.id}: no skillIconId — ${WHY2}`);
    }
    const [, act3] = seasons[1];
    assert.equal(act3.chess_item_3_12_e_a.skillIconId, 'sktok_acarm138_1', `plain item — ${WHY2}`);
    assert.equal(act3.chess_item_3_12_e_b.skillIconId, 'sktok_acarm138_2', `merged item — ${WHY2}`);
    for (const id of ['6_05', '6_06', '6_08', '6_10', '6_12']) {
      const it = act3[`chess_item_${id}_e_a`];
      assert.ok(it.isGolden, `${id}: the 组合 result is a golden record`);
      assert.match(it.skillIconId, /_2$/, `${id}: a 组合 result takes the gold _2 icon as a golden item though the table's skillIndex is 0 (maintainer decision 2026-12-06) — ${WHY2}`);
    }
  });

  test('the equipped-item row and the item card\'s skill tab draw it in place of the bare item picture', () => {
    const gc = read('public/js/ui/gameComponents.js');
    assert.match(gc, /skillIcon = itemSkillIconUrl\(m, it\)/, `UnitThumb reads the item's skill icon — ${WHY2}`);
    assert.match(gc, /--uthumb-skill:url\(/, `UnitThumb hands it to CSS — ${WHY2}`);
    const hud = read('public/css/hud-art.css');
    assert.match(ruleWith(hud, '.dart__pane .ditem .uthumb.has-skill-icon .uthumb__art') || '', /background: var\(--uthumb-skill\)/, `equipped-item row — ${WHY2}`);
    assert.match(ruleWith(hud, '.dart__pane .ditem .uthumb.has-skill-icon .uthumb__art > *') || '', /display: none/, `equipped-item row hides the bare picture — ${WHY2}`);
    assert.match(read('public/js/ui/detailArt.js'), /const plate = itemSkillIconUrl\(m, item\)/, `item card skill tab — ${WHY2}`);
    assert.match(read('public/js/ui/equipHover.js'), /itemSkillIconUrl\(m, item\) \|\| itemIconUrl\(m, item\)/,
      `the board's equipment-slot popup (UIAutoChessDragEquipPanel._GetEquipIconSprite: the same GetSkillIcon) — ${WHY2}`);
    assert.match(ruleWith(hud, '.dart__pane--skill .dskill__icon--item.is-plate') || '', /border: 0; background: none/, `item card skill tab draws no CSS frame on it — ${WHY2}`);
  });
});
