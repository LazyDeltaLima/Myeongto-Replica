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

// docs/rules/ui.md 「정비 화면 HUD」 「선택 카드의 그림」: the official 机变 / 悬赏 / 机密商店 card
// (AutoChessBattleEffectChooseDraftItemView) draws an item with its skill icon (_RenderEquipItem) and a 机变 card with its
// effect's effectDecoIconId (_RenderBuffItem) — no icon picked by the card's kind or team flag.
describe('the choice cards draw the official card\'s icon', () => {
  const WHY3 = 'docs/rules/ui.md 「정비 화면 HUD」 「선택 카드의 그림」: the official card draws the item\'s skill icon and the 机变 effect\'s effectDecoIconId';

  test('every 机变 card of both seasons has an effectDecoIconId the manifest holds', () => {
    const ui = JSON.parse(read('data/assets.json')).ui;
    for (const dir of ['data', 'data/seasons/act3autochess']) {
      const cards = JSON.parse(read(`${dir}/choices.json`)).cards.tactic;
      const effects = { ...JSON.parse(read('data/effects.json')), ...JSON.parse(read(`${dir}/effects.json`)) };
      assert.ok(cards.length > 20, `${dir}: the tactic cards were read`);
      for (const c of cards) {
        const id = effects[c.effectId]?.decoIconId;
        assert.ok(id && ui[`buffIcon/${id}`], `${dir} ${c.effectId}: no buff icon ${id} — ${WHY3}`);
      }
    }
  });

  test('resolveSpCard: a 机变 card shows its effectDecoIconId, an item card its skill icon', async () => {
    globalThis.fetch = async (url) => {
      try { const body = read(`data/${String(url).split('/').pop()}`); return { ok: true, status: 200, json: async () => JSON.parse(body) }; } catch { return { ok: false, status: 404, json: async () => ({}) }; }
    };
    const { data } = await import('../../public/js/data.js');
    const { resolveSpCard } = await import('../../public/js/ui/choiceOverlay.js');
    const { itemSkillIconUrl } = await import('../../public/js/ui/gameComponents.js');
    await data.loadAll('choices', 'effects', 'items', 'assets', 'enemies');
    const m = data.get('assets');
    const seen = new Set();
    for (const c of data.get('choices').cards.tactic) {
      const view = resolveSpCard({ idx: 0, takenBy: null, kind: 'tactic', id: c.effectId, team: c.team, tacticKind: c.kind }, 'tactic');
      const id = data.lookup('effects', c.effectId).decoIconId;
      assert.equal(view.icon, m.ui[`buffIcon/${id}`], `${c.effectId} (${c.kind}): ${view.icon} — ${WHY3}`);
      seen.add(id);
    }
    assert.ok(seen.has('icon_boss_debuff') && seen.has('icon_enemy_debuff'), `the 判决 cards (icon_boss_debuff) beside the other 敌方 cards were checked: ${[...seen]}`);
    const items = Object.values(data.get('items')).slice(0, 30);
    for (const it of items) {
      const view = resolveSpCard({ idx: 0, takenBy: null, kind: 'item', itemId: it.id }, 'shop');
      assert.ok(view.icon && view.icon === itemSkillIconUrl(m, it) && view.skillIcon, `${it.id}: ${view.icon} — ${WHY3}`);
    }
    assert.match(read('public/css/phase-art.css'), /\.spov\.has-phase-art \.spcard--item \.spcard__icon\.is-skill \{ background: none; box-shadow: none; \}/,
      `the skill icon draws on no plate of ours (the official icon 86 has no node under it) — ${WHY3}`);
  });
});
