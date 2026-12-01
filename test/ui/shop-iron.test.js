// 乌萨斯齐心团 (ac_n_iron) shop look: ui/shopArt.js hands the theme's shop sprites — each the one its prefab node shows —
// and its skinColorDataDict colours to css/shop-art.css (docs/rules/ui.md 「우르수스 단결단 테마 HUD」).

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { makePack } from '../../public/js/ui/prefab/view.js';
import { tintFilter } from '../../public/js/ui/prefab/color.js';
import { ironShopVars, shopArt, ironLevelUp, cardTriple, ironRoll } from '../../public/js/ui/shopArt.js';
import { sameChessLit, ChessCard, ItemCard, RewardCards, defaultFxGroup } from '../../public/js/ui/shopBar.js';

const IRON = new URL('../../public/assets/local/themes/ac_n_iron/prefabs.json', import.meta.url);
const LOCAL = new URL('../../data/local-assets.json', import.meta.url);
const CSS = readFileSync(new URL('../../public/css/shop-art.css', import.meta.url), 'utf8');

/** @param {string[]} vars */
const asMap = (vars) => new Map(vars.map((v) => [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)]));

test('the same-chess light: the player owns that very chess id (board, hand, temp; an item also worn), and an item card only under upgradeNum 100', async () => {
  const { data } = await import('../../public/js/data.js');
  const lookup = data.lookup;
  data.lookup = (/** @type {string} */ k, /** @type {string} */ id) => (k === 'items' ? ({ it_a: { upgradeNum: 2 }, it_x: { upgradeNum: 999 } })[id] : lookup.call(data, k, id));
  try {
    const priv = { board: [{ kind: 'chess', id: 'c_a', items: ['it_a'] }], hand: [{ kind: 'chess', id: 'c2_b' }], temp: [{ kind: 'item', id: 'it_x' }] };
    assert.equal(sameChessLit(priv, 'c_a', 'chess'), true, 'on the board');
    assert.equal(sameChessLit(priv, 'c2_a', 'chess'), false, 'an elite is another chess id (the client counts by chessId)');
    assert.equal(sameChessLit(priv, 'c2_b', 'chess'), true, 'in the hand');
    assert.equal(sameChessLit(priv, 'it_a', 'item'), true, 'worn by an operator');
    assert.equal(sameChessLit(priv, 'it_x', 'item'), false, 'owned, but its upgradeNum is not under 100 (canComb)');
    assert.equal(sameChessLit(null, 'c_a', 'chess'), false);
    // the cards draw the light only then
    data.lookup = (/** @type {string} */ k, /** @type {string} */ id) => (k === 'chess' ? { chessId: id, name: 'X', tier: 1, bonds: [] } : k === 'items' ? { upgradeNum: 2, name: 'I' } : null);
    const fx = { ms: 2500, style: '', layers: [] };
    /** @param {unknown} v @returns {Generator<{ type?: { name?: string }, props?: { children?: unknown } }>} */
    const walk = function* (v) {
      if (!v || typeof v !== 'object') return;
      const n = /** @type {{ type?: { name?: string }, props?: { children?: unknown } }} */ (v);
      yield n;
      for (const c of [n.props?.children ?? []].flat(Infinity)) yield* walk(c);
    };
    const lit = (/** @type {unknown} */ card) => [...walk(card)].some((v) => v.type?.name === 'TripleFx');
    const card = (/** @type {unknown} */ p) => ChessCard({ slot: { id: 'c_a', price: 1 }, idx: 0, priv: /** @type {import('../../public/js/ui/shopBar.js').ShopPriv} */ (p), onBuy() {}, onDetail() {}, triple: fx });
    assert.equal(lit(card({ board: [{ kind: 'chess', id: 'c_a' }] })), true, 'an operator card of an owned chess');
    assert.equal(lit(card({ board: [] })), false);
    assert.equal(lit(ItemCard({ slot: { id: 'it_a', price: 1 }, idx: 0, priv: { hand: [{ kind: 'item', id: 'it_a' }] }, onBuy() {}, onDetail() {}, triple: fx })), true, 'an item card too');
    // a pick-one offer's cards (the promotion reward, a 特质's or strategy's offer) are the same shop cards — the official
    // special goods go through the same UpdateGoods — so an offered chess or item the player owns lights too
    const offer = { tier: 2, source: 'special', slots: [{ kind: 'chess', id: 'c_a', price: 0 }, { kind: 'item', id: 'it_a', price: 0 }, { kind: 'chess', id: 'c_z', price: 0 }] };
    const owned = { alive: true, funds: 0, hand: [{ kind: 'item', id: 'it_a' }], temp: [], board: [{ kind: 'chess', id: 'c_a' }], shop: { rewardOffer: offer } };
    const rw = RewardCards({ offer, priv: owned, editable: true, onPick() {}, onDetail() {}, onLater() {}, armed: null, onTap() {}, triple: fx });
    const offered = [...walk(rw)].filter((n) => /** @type {unknown} */ (n.type) === ChessCard || /** @type {unknown} */ (n.type) === ItemCard);
    assert.equal(offered.length, 3);
    const offeredLit = offered.map((c) => lit((/** @type {(p: unknown) => unknown} */ (/** @type {unknown} */ (c.type)))(c.props)));
    assert.deepEqual(offeredLit, [true, true, false], 'the offer\'s owned operator and owned item light, the unowned one does not (docs/rules/ui.md 「상점 화면」 같은 기물 빛)');
    const bar = readFileSync(new URL('../../public/js/ui/shopBar.js', import.meta.url), 'utf8');
    const rewardTag = bar.slice(bar.indexOf('<${RewardCards}'), bar.indexOf('/>', bar.indexOf('<${RewardCards}')));
    assert.match(rewardTag, /triple=\$\{triple\}/, 'the shop bar hands its same-chess light to the offer cards');
  } finally { data.lookup = lookup; }
});

test('a card\'s price colours come from the season table\'s constData (CalcPriceColor), in both themes (docs/rules/ui.md 「상점 화면」 상점 카드 칩)', async () => {
  const { data } = await import('../../public/js/data.js');
  const get = data.get;
  const m = { ui: { 'shopCard/frame_lv1': '/en/f1.png', 'shopPanel/bg_close': '/en/c.png', 'shopPanel/refresh_bg_normal': '/en/r.png' } };
  const config = { constants: { discountColor: '#59f4ca', premiumColor: '#ff5454', normalColor: '#ffc600' } };
  data.get = (/** @type {string} */ n) => (n === 'assets' ? m : n === 'local' ? { groups: {} } : n === 'config' ? config : get.call(data, n));
  try {
    const { style } = shopArt(null);
    assert.match(style, /--sa-price-discount:#59f4ca/, 'shopArt hands constData discountColor to the CSS (no colour written by hand)');
    assert.match(style, /--sa-price-premium:#ff5454/);
  } finally { data.get = get; }
  assert.match(CSS, /\.scard__price\.hex--discount \.hex__value \{ color: var\(--sa-price-discount\); \}/);
  assert.match(CSS, /\.scard__price\.hex--premium \.hex__value \{ color: var\(--sa-price-premium\); \}/);
  // the generated data carries the table's colours
  const cfg = JSON.parse(readFileSync(new URL('../../data/config.json', import.meta.url), 'utf8'));
  assert.match(String(cfg.constants?.discountColor), /^#[0-9a-f]{6}$/i, 'data/config.json constants.discountColor (tools/build-data.mjs)');
});

test('a theme pack without the look\'s sprites keeps the default 规程 shop', () => {
  assert.equal(ironShopVars(makePack({}, 'themes/x', { spPrefabs: 1, prefabs: {}, clips: {} })), null);
  assert.equal(ironShopVars(/** @type {import('../../public/js/ui/prefab/view.js').Pack} */ (/** @type {unknown} */ (null))), null);
});

test('the special refresh\'s root_fx — the mask holding the sweep and the stars — rises like a card in both default looks (docs/rules/ui.md 「상점 화면」 갱신 애니메이션)', () => {
  const SHOP = readFileSync(new URL('../../public/css/screens/game-shop.css', import.meta.url), 'utf8');
  const cause = 'the special refresh\'s root_fx (sweep and stars) no longer rises with the cards as the clip\'s root_fx ay does (docs/rules/ui.md 「상점 화면」 갱신 애니메이션)';
  // 盟约: card_whole_refresh_special's root_fx ay has card_item_refresh's keys (−135 → −25.92 at 4/60 s → 0 at 14/60 s)
  assert.match(SHOP, /\.shopbar__rollfx \{[^}]*animation: shop-card-rise \.2333s;/, `盟约 / upstream look: ${cause}`);
  assert.match(SHOP, /@keyframes shop-card-rise \{\s*0% \{ transform: translateY\(calc\(var\(--u, \.015rem\) \* 135\)\);/, 'card_item_refresh starts 135 below');
  // 规程 (ac_n_initial, ac_n_iron): −143.35 held to 1/60 s, then its rest −8.35 at 5/60 s, out tangent 3776.2 (4/60 s × 3776.2 / 3 / 135 = .622)
  assert.match(SHOP, /\.shopbar\.has-shop-theme \.shopbar__rollfx \{ animation: shop-rootfx-rise-n \.0833s; \}/, `规程 default look: ${cause}`);
  assert.match(SHOP, /@keyframes shop-rootfx-rise-n \{\s*0%, 20% \{ transform: translateY\(calc\(var\(--u, \.015rem\) \* 135\)\); animation-timing-function: cubic-bezier\(\.333, \.622, \.667, 1\); \}\s*100% \{ transform: none; \}/);
  // a theme whose own clip drives it (shopArt.js ironRoll) is not moved twice
  assert.match(SHOP, /\.shopbar \.shopbar__rollfx\.is-clip \{ animation: none; \}/);
  const FX = readFileSync(new URL('../../public/js/ui/shopRollFx.js', import.meta.url), 'utf8');
  assert.match(FX, /'shopbar__rollfx is-clip'/, 'RollFx marks the box its clip moves');
  assert.match(FX, /box\.animate\(stars\.frames/, 'and moves the outer box (the mask with the sweep), not the stars alone');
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
    assert.equal(vars.get('--sa-bond-f'), tintFilter(p.doc.colors?.bondColor), 'the bond glyph is painted bondColor by the filter, not a hand grey');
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

  test('the upgrade box\'s level-up light comes from fx_level_up and the clip its controller plays (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 상점)', () => {
    const p = pack();
    const doc = /** @type {{ clips: Record<string, { len: number }> }} */ (/** @type {unknown} */ (p.doc));
    const fx = ironLevelUp(p);
    assert.ok(fx, 'the theme pack draws a level-up light');
    assert.equal(fx.ms, Math.round(doc.clips.btn_upgrade_level_up.len * 1000), 'as long as group_upgrade\'s _upgradeAnim clip');
    assert.deepEqual(fx.layers.map((l) => l.name), ['matte', 'add', 'frame'], 'noise (a dissolve on another bundle\'s texture) is left out');
    const matte = /** @type {import('../../public/js/ui/shopArt.js').LvLayer} */ (fx.layers.find((l) => l.name === 'matte'));
    assert.match(matte.style, /mask-image:url\("[^"]*matte_grad[^"]*"\), url\("[^"]*mask_screen[^"]*"\)/, 'the RawImage material\'s base texture (extractor: raw.material), cut by its mask');
    assert.match(matte.style, /mask-mode:luminance, alpha/);
    const pos = matte.frames.map((f) => String(f.maskPosition));
    assert.equal(pos[0], '0 -430%, 0 0', 'offset.y 1.06 of a 0.8 tile: the gradient starts just under the box');
    assert.notEqual(pos.at(-1), pos[0], 'the clip scrolls it');
    assert.equal(matte.frames[0].backgroundColor, 'rgb(70 163 136)', 'raw colour × _Intensity at 0 s, from the clip');
    for (const l of fx.layers) {
      assert.equal(l.frames[0].offset, 0);
      assert.equal(l.frames.at(-1)?.offset, 1);
      assert.ok(l.frames.length < 40, `${l.name}: frames the straight line reproduces are dropped (${l.frames.length})`);
      assert.doesNotMatch(JSON.stringify(l.frames), /var\(/, 'keyframes hold plain values');
    }
    assert.equal(ironLevelUp(p), fx, 'built once per pack');
    assert.match(CSS, /\.lvcard__lvup\[hidden\] \{ display: none; \}/, 'idle, the light is hidden and nothing animates');
    // the added layers (screen) light the board under them: no stacking context between them and the box (else screen blends
    // inside an empty box and lands as plain alpha) — the layers carry the box's z order themselves (css/shop-art.css)
    const STACKING = /(?:^|[;{\s])(?:z-index|opacity|transform|filter|isolation|will-change|mix-blend-mode|contain|mask|-webkit-mask|clip-path|perspective|backdrop-filter)\s*:/;
    const cause = 'creates a stacking context, so the level-up light\'s screen blend no longer reaches the upgrade board (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 상점)';
    const rules = [...CSS.matchAll(/\.shopbar\.has-shop-art \.lvcard__lvup \{([^}]*)\}/g)].map((m) => m[1]);
    assert.ok(rules.length, '.lvcard__lvup: its rule in css/shop-art.css');
    for (const r of rules) assert.doesNotMatch(r.replace(/isolation: auto;/, ''), STACKING, `.lvcard__lvup { ${r.trim()} } ${cause}`);
    assert.doesNotMatch(`;${fx.style}`, STACKING, `the light's inline box ${cause}`);
    assert.match(CSS, /\.shopbar\.has-shop-art \.lvcard__lvup-layer \{[^}]*z-index: 4;/, 'the layers carry the box\'s z order (over the board)');
  });

  test('the card\'s same-chess light comes from state_fx_triple and its own loop, moved by compositor properties only (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 상점)', () => {
    const p = pack();
    const doc = /** @type {{ clips: Record<string, { len: number }> }} */ (/** @type {unknown} */ (p.doc));
    const fx = cardTriple(p);
    assert.ok(fx, 'the theme pack draws the light (the sweep texture of fxcommon is in the extract: autochess_themes.py resolve_externals)');
    assert.equal(fx.ms, Math.round(doc.clips.loop_triple.len * 1000), 'as long as loop_triple');
    assert.deepEqual(fx.layers.map((l) => l.name), ['fx_loop', 'fx_outline'], 'the hidden fx_matte and the particle holders are left out');
    for (const l of fx.layers) {
      assert.match(l.inner, /mask:url\("[^"]*img_uifx_sweep_03[^"]*"\) 0 0 \/ 100% 100% no-repeat luminance/, `${l.name}: the material's base texture as the light`);
      assert.match(l.inner, /height:166\.667%/, 'the texture spans 1 / 0.6 of the box');
      assert.match(l.style, /transform:scale\(1,-1\)/, 'the RawImage is flipped (scale y −1)');
      assert.match(l.style, /mix-blend-mode:screen/);
      const keys = new Set(l.frames.flatMap((f) => Object.keys(f)));
      assert.deepEqual([...keys].sort(), ['offset', 'opacity', 'transform'], 'a loop on five cards animates transform and opacity only');
      assert.equal(l.frames[0].transform, 'translateY(-92.78%)', 'offset.y −0.5278 of a 0.6 tile: (0.6 − 1 − 0.5278) of the span');
      assert.equal(l.frames[0].opacity, '0', 'it fades in each loop (raw.a)');
      assert.ok(l.frames.length < 40, `${l.name}: frames the straight line reproduces are dropped (${l.frames.length})`);
      assert.doesNotMatch(JSON.stringify(l.frames), /var\(/, 'keyframes hold plain values');
      assert.ok(l.still.transform && Number(l.still.opacity) > 0, 'held still, the sweep shows');
    }
    assert.match(fx.layers[1].style, /mask:url\("[^"]*frame_outline[^"]*"\)/, 'the outline is cut by its material mask');
    // its particles (particle_ctrl): every system drawn, the stars (render order 0) under the sparks, all added
    const pf = fx.particles;
    assert.ok(pf, 'the UIParticle holder particle_ctrl is drawn (ui/prefab/particles.js)');
    assert.deepEqual(pf.skipped, [], 'nothing of the card\'s three systems is left out');
    const names = pf.layers.flatMap((l) => l.slots.map((s) => s.name));
    assert.deepEqual([...new Set(names)], ['particle_3', 'particle_1', 'particle_2'], 'render order, then the hierarchy');
    assert.deepEqual(['particle_1', 'particle_2', 'particle_3'].map((n) => names.filter((x) => x === n).length), [3, 10, 2],
      'full systems: their max (3, 10); the stars under their max: two alive at once');
    assert.equal(pf.layers.length, 1, 'one screen blend for all three added materials');
    assert.match(pf.style, /left:calc\(var\(--u\) \* 28\);top:calc\(var\(--u\) \* 101\.2\)/, 'the holder 39 above the light\'s bottom centre');
    for (const s of pf.layers[0].slots) {
      assert.match(s.style, s.name === 'particle_3' ? /img_uifx_star_4/ : /uifx_particle_point_1/, `${s.name}: its material texture`);
      assert.deepEqual([...new Set(s.frames.flatMap((f) => Object.keys(f)))].sort(), ['offset', 'opacity', 'transform']);
      assert.ok(s.delay <= 0, 'prewarmed');
    }
    assert.ok(pf.layers[0].slots.filter((s) => s.name === 'particle_2').every((s) => s.fixed), 'particle_2 has a fixed seed: the same on every card');
    assert.equal(cardTriple(p), fx, 'built once per pack');
    // the added layers light the card art: no stacking context between them and the card (else screen blends inside an
    // empty box and lands as plain alpha) — neither in the CSS of the light's box and the holder nor in their inline style
    const STACKING = /(?:^|[;{\s])(?:z-index|opacity|transform|filter|isolation|will-change|mix-blend-mode|contain|mask|-webkit-mask|clip-path|perspective|backdrop-filter)\s*:/;
    const cause = 'creates a stacking context, so the same-chess light\'s screen blend no longer reaches the card art (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 상점)';
    for (const sel of ['.scard__triple', '.scard__triple-fx']) {
      const rules = [...CSS.matchAll(new RegExp(`\\.shopbar\\.has-shop-art ${sel.replace(/[.-]/g, '\\$&')} \\{([^}]*)\\}`, 'g'))].map((m) => m[1]);
      assert.ok(rules.length, `${sel}: its rule in css/shop-art.css`);
      for (const r of rules) assert.doesNotMatch(r, STACKING, `${sel} { ${r.trim()} } ${cause}`);
    }
    assert.doesNotMatch(`;${fx.style}`, STACKING, `the light's inline box ${cause}`);
    assert.doesNotMatch(`;${pf.style}`, STACKING, `the particle holder's inline box ${cause}`);
    assert.match(CSS, /\.shopbar\.has-shop-art \.scard__triple-layer \{[^}]*z-index: 2;/, 'the RawImage layers carry the card\'s z order (over the name, under the badge)');
    assert.match(CSS, /\.shopbar\.has-shop-art \.scard__triple-fx > span \{[^}]*z-index: 2;/, 'so do the particle blend layers');
  });

  test('the special refresh\'s stars: root_layout\'s _refreshSpecAnim switches root_fx/particle_ctrl on and off, its three one-shot systems burst (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 입자)', () => {
    const p = pack();
    const r = ironRoll(p);
    assert.ok(r, 'ironRoll draws the theme\'s own stars (whole_card_refresh_special of the theme prefab)');
    assert.equal(ironRoll(p), r, 'built once per pack');
    assert.deepEqual(r.fx.skipped, [], 'every star system is drawn');
    assert.equal(r.at, 17, 'particle_ctrl on at the clip\'s 1/60 s key (its step key time, not a sampled frame)');
    assert.equal(r.off, 1333, 'and off at 80/60 s, cutting the stars still alive');
    const slots = r.fx.layers.flatMap((l) => l.slots);
    const count = (/** @type {string} */ n) => slots.filter((s) => s.name === n).length;
    assert.deepEqual(['particle_star1', 'particle_star2', 'particle_star3'].map(count), [15, 1, 1], 'star1 bursts 3 × 5, the other two one each');
    assert.ok(slots.every((s) => s.once && s.frames.every((f) => !/var\(/.test(f.transform))), 'played once, plain keyframes');
    assert.match(slots.find((s) => s.name === 'particle_star1')?.style || '', /img_uifx_star_4/, 'the material texture');
    assert.equal(r.fx.style, 'width:100%;height:100%', 'particle_ctrl stretches over root_fx');
    assert.match(r.style, /height:calc\(var\(--u\) \* 200\.7\)/, 'root_fx\'s own height');
    assert.equal(r.frames[0].transform, 'translateY(67.265%)', 'root_fx rises from 135 below with the cards');
    assert.equal(r.frames[r.frames.length - 1].transform, 'translateY(0%)');
  });
});

// the default theme's part extract (tools/local-extract/autochess_themes.py PARTS → themes/ac_n_initial): the 规程 default
// look's same-chess light is its own prefab's, not 乌萨斯齐心团's (maintainer decision 2026-11-29)
const INITIAL = new URL('../../public/assets/local/themes/ac_n_initial/prefabs.json', import.meta.url);
describe('the default theme\'s shop effects (local part extract; skipped without it)', { skip: !(existsSync(INITIAL) && existsSync(LOCAL)) && 'no local ac_n_initial part extract' }, () => {
  const pack = () => makePack(JSON.parse(readFileSync(LOCAL, 'utf8')).groups, 'themes/ac_n_initial', JSON.parse(readFileSync(INITIAL, 'utf8')));

  test('the 规程 default card\'s same-chess light is ac_n_initial\'s state_fx_triple: its boxes hang from the card\'s bottom and flip up about their top edge, its outline cut by frame_outline_notag (docs/rules/ui.md 「상점 화면」)', () => {
    const p = pack();
    const doc = /** @type {{ part?: number, clips: Record<string, { len: number }> }} */ (/** @type {unknown} */ (p.doc));
    assert.equal(doc.part, 1, 'a theme read in part');
    const fx = cardTriple(p);
    assert.ok(fx, 'the part pack draws the light');
    assert.equal(fx.ms, Math.round(doc.clips.loop_triple.len * 1000));
    assert.match(fx.style, /left:calc\(var\(--u\) \* 0\);top:calc\(var\(--u\) \* 0\);width:calc\(var\(--u\) \* 155\);height:calc\(var\(--u\) \* 187\)/, 'the node fills the 155 × 187 card (乌萨斯齐心团\'s is 156 × 190.2, moved)');
    assert.deepEqual(fx.layers.map((l) => l.name), ['fx_loop', 'fx_outline']);
    for (const l of fx.layers) {
      assert.match(l.style, /top:calc\(var\(--u\) \* 186\)/, `${l.name}: anchored to the bottom, pivot at its top edge 1 above it — unflipped it hangs below the card`);
      assert.match(l.style, /transform:scale\(1,-1\);transform-origin:50% 0%/, `${l.name}: Unity flips it about its pivot (the top edge), up over the card`);
    }
    assert.match(fx.layers[0].style, /width:calc\(var\(--u\) \* 155\)/);
    assert.match(fx.layers[1].style, /width:calc\(var\(--u\) \* 154\.5\)/);
    assert.match(fx.layers[1].style, /mask:url\("[^"]*frame_outline_notag[^"]*"\)/, 'the default outline mask (乌萨斯齐心团: frame_outline)');
    const pf = fx.particles;
    assert.ok(pf && !pf.skipped.length, 'its three particle systems are drawn');
    assert.match(pf.style, /left:calc\(var\(--u\) \* 27\.5\);top:calc\(var\(--u\) \* 100\.5\)/, 'particle_ctrl 57 under the card centre (乌萨斯齐心团: 39 above the bottom)');
  });

  test('the 规程 default upgrade box\'s level-up light is ac_n_initial\'s fx_level_up: turned sprites, moved boxes, arrows riding root_arrow, the double-dissolve outline (docs/rules/ui.md 「상점 화면」)', () => {
    const p = pack();
    const doc = /** @type {{ clips: Record<string, { len: number }> }} */ (/** @type {unknown} */ (p.doc));
    const fx = ironLevelUp(p);
    assert.ok(fx, 'the part pack draws the light (its clip from the node\'s own Animation: the part keeps no controller)');
    assert.equal(fx.ms, Math.round(doc.clips.btn_upgrade_level_up.len * 1000), '0.333 s (乌萨斯齐心团: 1.17 s)');
    assert.deepEqual(fx.layers.map((l) => l.name), ['matte', 'grad', 'arrow1', 'arrow2', 'outline'], 'every graphic, the arrows under the empty root_arrow flattened in order');
    assert.match(fx.style, /width:calc\(var\(--u\) \* 112\);height:calc\(var\(--u\) \* 188\);overflow:hidden/, 'the RectMask2D box clips');
    const by = Object.fromEntries(fx.layers.map((l) => [l.name, l]));
    assert.match(by.matte.style, /transform:rotate\(-180deg\)/, 'matte: turned 180° about its pivot');
    assert.doesNotMatch(by.matte.style, /mix-blend-mode/, 'matte: a plain Image, normal blend');
    assert.match(by.grad.style, /mix-blend-mode:screen/, 'grad: m_add');
    const ty = (/** @type {Keyframe} */ f) => Number(/translate\(0%, (-?[\d.]+)%\)/.exec(String(f.transform))?.[1]);
    assert.ok(by.grad.frames.every((f) => /rotate\(-180deg\)$/.test(String(f.transform))), 'grad: its turn rides every moved frame');
    assert.ok(ty(by.grad.frames.at(-1)) < ty(by.grad.frames[0]), 'grad: ay rises -6.7 → 103.8, up the page');
    for (const a of [by.arrow1, by.arrow2]) {
      assert.match(a.style, /mix-blend-mode:screen/);
      assert.equal(ty(a.frames[0]), Number((((-165.99 + 169.95) * -1) / 72 * 100).toFixed(3)), `${a.name}: root_arrow's ay at 0 s, as a share of the arrow's own height`);
      assert.ok(ty(a.frames.at(-1)) < -400, `${a.name}: carried up out of the clipped box`);
    }
    // the outline: m_upgrade_outline is the double-dissolve shader with _ImageControl — the colour is its tint, the Image red the threshold
    const o = by.outline;
    assert.match(o.style, /mix-blend-mode:screen/);
    assert.match(o.style, /mask:url\("[^"]*check_frame_fill[^"]*"\) 0 0 \/ 100% 100% no-repeat;/, 'the sprite\'s alpha (not luminance)');
    assert.ok(o.frames.every((f) => f.backgroundColor === 'rgb(223 255 250)'), 'the material tint #DFFFFA, not the black Image colour');
    const op = o.frames.map((f) => Number(f.opacity));
    assert.equal(op[0], 0);
    assert.ok(Math.max(...op) > 0.35 && Math.max(...op) <= 0.3922, 'img.a 0 → 0.392 while the threshold is still under the noise');
    assert.equal(op.at(-1), 0, 'img.r 0 → 1 lifts the threshold past the noise: dissolved away by the end');
    for (const l of fx.layers) assert.doesNotMatch(JSON.stringify(l.frames), /var\(/, 'keyframes hold plain values');
  });
});

test('a shop bar without a theme takes the part extract of its default look: 规程\'s ac_n_initial, 盟约\'s battle bundle (docs/rules/ui.md 「상점 화면」)', () => {
  assert.equal(defaultFxGroup('has-shop-art has-shop-cost has-shop-theme'), 'themes/ac_n_initial');
  assert.equal(defaultFxGroup('has-shop-art has-shop-cost'), 'themes/autochessbattle', '盟约\'s default look (has-shop-art alone) plays its own bundle\'s effects');
  assert.equal(defaultFxGroup(''), '', 'upstream\'s CSS look: none');
});

// 盟约's default look: the same nodes of the EN client's battle bundle (tools/local-extract/autochess_themes.py PARTS →
// themes/autochessbattle), drawn by the same code from their own boxes and curves (maintainer decision 2026-11-29)
const BATTLE = new URL('../../public/assets/local/themes/autochessbattle/prefabs.json', import.meta.url);
describe('盟约\'s default shop effects (local part extract of the battle bundle; skipped without it)', { skip: !(existsSync(BATTLE) && existsSync(LOCAL)) && 'no local autochessbattle part extract' }, () => {
  const pack = () => makePack(JSON.parse(readFileSync(LOCAL, 'utf8')).groups, 'themes/autochessbattle', JSON.parse(readFileSync(BATTLE, 'utf8')));

  test('the 盟约 default card\'s same-chess light is the battle bundle\'s state_fx_triple: its 155 × 131 node 20 under the card centre, its layers 158 × 175 flipped about their centre, its own loop (docs/rules/ui.md 「상점 화면」)', () => {
    const p = pack();
    const doc = /** @type {{ part?: number, clips: Record<string, { len: number }> }} */ (/** @type {unknown} */ (p.doc));
    assert.equal(doc.part, 1);
    const fx = cardTriple(p);
    assert.ok(fx, 'the part pack draws the light');
    assert.equal(fx.ms, Math.round(doc.clips.loop_line.len * 1000), 'the node\'s own clip, loop_line (规程: loop_triple)');
    assert.match(fx.style, /left:calc\(var\(--u\) \* 1\.5\);top:calc\(var\(--u\) \* 42\.5\);width:calc\(var\(--u\) \* 155\);height:calc\(var\(--u\) \* 131\)/, 'the node in the 158 × 176 btn_card');
    assert.deepEqual(fx.layers.map((l) => l.name), ['fx_loop', 'fx_outline']);
    for (const l of fx.layers) {
      assert.match(l.style, /left:calc\(var\(--u\) \* -1\.5\);top:calc\(var\(--u\) \* -42\);width:calc\(var\(--u\) \* 158\);height:calc\(var\(--u\) \* 175\)/, `${l.name}: centred over the card`);
      assert.match(l.style, /transform:scale\(1,-1\);transform-origin:50% 50%/, `${l.name}: flipped about its centre pivot`);
    }
    assert.match(fx.layers[1].style, /mask:url\("[^"]*frame_outline_notag[^"]*"\)/);
    assert.match(fx.particles?.style || '', /top:calc\(var\(--u\) \* 72\.5\)/, 'particle_ctrl at the node\'s centre (规程: 57 under it)');
  });

  test('the 盟约 default upgrade box\'s level-up light is the battle bundle\'s fx_level_up under autochess_shop/main_view: its 112 × 176 box, its own arrow curve (docs/rules/ui.md 「상점 화면」)', () => {
    const p = pack();
    const doc = /** @type {{ clips: Record<string, { len: number }> }} */ (/** @type {unknown} */ (p.doc));
    const fx = ironLevelUp(p);
    assert.ok(fx, 'the part pack draws the light');
    assert.equal(fx.ms, Math.round(doc.clips.btn_upgrade_level_up.len * 1000));
    assert.deepEqual(fx.layers.map((l) => l.name), ['matte', 'grad', 'arrow1', 'arrow2', 'outline']);
    assert.match(fx.style, /left:calc\(var\(--u\) \* -0\.5\);top:calc\(var\(--u\) \* -0\.5\);width:calc\(var\(--u\) \* 112\);height:calc\(var\(--u\) \* 176\);overflow:hidden/, 'centred on the 111 × 175 group_upgrade');
    const by = Object.fromEntries(fx.layers.map((l) => [l.name, l]));
    const ty = (/** @type {Keyframe} */ f) => Number(/translate\(0%, (-?[\d.]+)%\)/.exec(String(f.transform))?.[1]);
    for (const a of [by.arrow1, by.arrow2]) assert.equal(ty(a.frames[0]), Number((((-160.9 + 169.95) * -1) / 72 * 100).toFixed(3)), `${a.name}: root_arrow's own ay at 0 s (规程: -165.99)`);
    assert.ok(by.outline.frames.every((f) => f.backgroundColor === 'rgb(223 255 250)'), 'the same double-dissolve outline');
  });
});
