// Official shop look (local patch, docs/LOCAL-PATCH.md "상점 화면"): the sprites of the client's own shop prefabs
// (ui/autochess/[uc]autochessbattle.ab — autochess_shop, autochess_shop_card_item, autochess_shop_cost_item,
// autochess_shop_bond_item) handed to public/css/shop-art.css as CSS variables on the shop bar. The web manifest
// (data/assets.json ui `shopPanel/*`, `shopCard/*`, `garrisonTypeIcon/*`) has nearly all of them, so every player gets
// the look; the price hexagon (`cost_bg_1` / `cost_bg_2`) is only in the local-client extraction (ui/battle) and falls
// back to upstream's CSS hexagon. Without the manifest sprites the bar keeps upstream's CSS look (no `has-shop-art`).
//
// A later season with its own default UI theme (规程: ac_n_initial, maintainer decision 2026-11-10 — its sizes and art in
// that season only) has the theme's sprites in the season's manifest view (`seasonSkin/*`, assetUrls.js
// withSeasonArt): they replace the same-named ones, the three card frames by the theme's names, and the bar takes
// `has-shop-theme` (the theme prefabs' geometry, css/shop-art.css 「规程 default theme」).
//
// 乌萨斯齐心团 (ac_n_iron, a 规程 UI theme the player picks — maintainer decision 2026-11-15; ui/prefab/theme.js) draws the
// shop from its own panel_shop_main / autochess_shop_card_item: the match's theme pack (ui/prefab/view.js usePrefabPack)
// hands its sprites — each read from the prefab node that shows it, as the same name can be two sprites (`char`) — and
// its skinColorDataDict colours (prefabs.json `colors`) to the same variables plus its own, and the bar takes
// `has-shop-iron` over `has-shop-theme` (css/shop-art.css 「乌萨斯齐心团」).
//
//   shopArt(pack)        { cls, style } for the <section class="shopbar"> (ui/shopBar.js); pack: the match's theme or null
//   shopFoldArt(pack)    { cls, style, theme } for the folded shop (.shopbar-tab): the prefabs' state_able, null without its art
//   shopLockArt(pack)    the folded shop's locked panel (state_disable) as more variables, from the theme's or the default look's pack
//   garrisonMarkUrl(c)   the card watermark: the type icon of the chess' 特质 (garrison eventTypeIcon — the prefab's
//                        `garrison_icon`, 65×65 at 35 % alpha, its sprite set at run time through the card's
//                        `_garrisonIcon`; matched against in-game screenshots 2026-10-06 — 刺玫 differs there, see the doc)

import { data, localAsset } from '../data.js';
import { uiUrl } from '../assetUrls.js';
import { sampleClip, keptFrames, KEYFRAME_TOLERANCE } from './prefab/player.js';
import { parseHex, tintFilter, dissolveCover as ddCover } from './prefab/color.js';
import { particleHolder } from './prefab/particles.js';

/** CSS variable → web manifest ui key (`shopPanel/…`, `shopCard/…`). */
const WEB = Object.freeze({
  '--sa-card-black': 'shopCard/bg_black',
  '--sa-card-common': 'shopCard/bg_common',
  '--sa-card-empty': 'shopCard/bg_empty',
  '--sa-card-deco': 'shopCard/deco_item',
  '--sa-card-frame1': 'shopCard/frame_lv1',
  '--sa-card-frame2': 'shopCard/frame_lv2',
  '--sa-card-frame3': 'shopCard/frame_lv3',
  '--sa-card-line': 'shopCard/repeat_line',
  '--sa-card-shadow': 'shopCard/shadow',
  '--sa-card-icematte': 'shopCard/ice_matte',
  '--sa-card-ice': 'shopCard/icon_ice',
  '--sa-card-item': 'shopCard/icon_item',
  '--sa-card-sq': 'shopCard/square_fx_1',
  '--sa-close': 'shopPanel/bg_close',
  '--sa-close-shadow': 'shopPanel/close_text_shadow',
  '--sa-x': 'shopPanel/icon_x',
  '--sa-money': 'shopPanel/bg_money',
  '--sa-lock': 'shopPanel/bg_lock',
  '--sa-frozen': 'shopPanel/frozen_bg_normal',
  '--sa-frozen-on': 'shopPanel/frozen_bg_unselect',
  '--sa-refresh': 'shopPanel/refresh_bg_normal',
  '--sa-free': 'shopPanel/cost_free',
  '--sa-up-disable': 'shopPanel/upgrade_disable',
  '--sa-up-max': 'shopPanel/upgrade_max',
  '--sa-up-frame': 'shopPanel/frame',
  '--sa-up-glow': 'shopPanel/frame_glow',
  '--sa-up-icon': 'shopPanel/icon',
  '--sa-up-level': 'shopPanel/level',
  '--sa-up-stripe': 'shopPanel/stripe_line',
  '--sa-up-deco-up': 'shopPanel/deco_up',
  '--sa-up-deco-down': 'shopPanel/deco_down',
  '--sa-shadow-total': 'shopPanel/shadow_total',
  '--sa-shadow-right': 'shopPanel/shadow_right',
});
/** CSS variable → local-client sprite (ui/battle), optional. */
const LOCAL = Object.freeze({
  '--sa-cost': 'cost_bg_1',
  '--sa-cost-grey': 'cost_bg_2',
});

/** Web key → the theme's sprite of that slot when its name differs (panel_shop_main / autochess_shop_card_item of the
 * theme bundle; the card frames go by tier there too: chess_frame_hub normal / level_five / level_six). */
const THEME_NAME = Object.freeze({
  'shopCard/frame_lv1': 'chess_frame_normal', 'shopCard/frame_lv2': 'chess_frame_level_five', 'shopCard/frame_lv3': 'chess_frame_level_six',
  // the theme's `level` is the folded shop's LEVEL box, another sprite
  'shopPanel/level': null,
});
/** The folded shop's sprites (state_able; css/shop-art.css 「the folded shop」): CSS variable → web key of autochess_shop,
 * and → the theme's sprite of panel_shop_main. The two prefabs share only the panel, the LEVEL box and the funds plate.
 * The locked panel (state_disable) comes from its prefab node (LOCK_NODES): its `bg_lock` shares its name with the grey button plate. */
const FOLD = Object.freeze({
  '--sf-panel': 'shopPanel/bg_open_1', '--sf-level': 'shopPanel/level', '--sf-money': 'shopPanel/bg_money',
  '--sf-shadow': 'shopPanel/bg_open_shadow', '--sf-bubble': 'shopPanel/icon_dialog',
});
const FOLD_THEME = Object.freeze({
  '--sf-panel': 'seasonSkin/bg_open', '--sf-level': 'seasonSkin/level', '--sf-money': 'seasonSkin/bg_money',
  '--sf-text': 'seasonSkin/close_text_shadow', '--sf-arrow': 'seasonSkin/open_arrow',
});
/** CSS variable → theme sprite with no EN counterpart: the portrait's soft mask (root_char SoftMask, red channel), the
 * card's grey matte (disable_matte) and the upgrade box's inner plate (inner_bg). */
const THEME_ONLY = Object.freeze({ '--sa-card-mask': 'mask_char', '--sa-card-disable': 'disable_color', '--sa-up-matte': 'frame_matte' });

/** CSS variable → [prefab, node path under its root]: the 乌萨斯齐心团 sprites, each the one its prefab node shows. */
const IRON_NODES = Object.freeze({
  '--sa-card-empty': ['shop/autochess_shop_card_item', 'root/state_empty'],
  '--sa-card-deco': ['shop/autochess_shop_card_item', 'root/panel_main/btn_card/group_equip/bg_deco'],
  '--sa-card-item': ['shop/autochess_shop_card_item', 'root/panel_main/btn_card/group_equip/root_name/icon'],
  '--sa-card-disable': ['shop/autochess_shop_card_item', 'root/panel_main/btn_card/disable_matte'],
  '--sa-card-icematte': ['shop/autochess_shop_card_item', 'root/panel_main/btn_card/state_fx_frozen/matte'],
  '--sa-card-ice': ['shop/autochess_shop_card_item', 'root/panel_main/btn_card/state_fx_frozen/ice'],
  // the first tap (btn_double_check): group_able / group_disable layers (the card's own `char`, not the close plate's)
  '--sa-dc-matte': ['shop/autochess_shop_card_item', 'root/panel_main/btn_double_check/group_able/matte'],
  '--sa-dc-glow': ['shop/autochess_shop_card_item', 'root/panel_main/btn_double_check/group_able/glow'],
  '--sa-dc-deco': ['shop/autochess_shop_card_item', 'root/panel_main/btn_double_check/group_able/deco'],
  '--sa-dc-char': ['shop/autochess_shop_card_item', 'root/panel_main/btn_double_check/group_able/char'],
  '--sa-dc-bdeco': ['shop/autochess_shop_card_item', 'root/panel_main/btn_double_check/group_able/bottom_deco'],
  '--sa-dc-bar': ['shop/autochess_shop_card_item', 'root/panel_main/btn_double_check/group_able/bottom'],
  '--sa-dcx-matte': ['shop/autochess_shop_card_item', 'root/panel_main/btn_double_check/group_disable/matte'],
  '--sa-dcx-deco': ['shop/autochess_shop_card_item', 'root/panel_main/btn_double_check/group_disable/deco'],
  '--sa-dcx-char': ['shop/autochess_shop_card_item', 'root/panel_main/btn_double_check/group_disable/char'],
  '--sa-dcx-bdeco': ['shop/autochess_shop_card_item', 'root/panel_main/btn_double_check/group_disable/bottom_deco'],
  '--sa-dcx-bar': ['shop/autochess_shop_card_item', 'root/panel_main/btn_double_check/group_disable/bottom'],
  '--sa-close': ['shop/panel_shop_main', 'state_unfold/group_bg/bg'],
  '--sa-char': ['shop/panel_shop_main', 'state_unfold/group_bg/char'],
  '--sa-deco-left': ['shop/panel_shop_main', 'state_unfold/group_bg/deco_left'],
  '--sa-shadow-total': ['shop/panel_shop_main', 'state_unfold/group_bg/bg_shadow'],
  '--sa-refresh': ['shop/panel_shop_main', 'state_unfold/panel_ctrl_btn/btn_refresh/group_normal/bg'],
  '--sa-refresh-lock': ['shop/panel_shop_main', 'state_unfold/panel_ctrl_btn/btn_refresh/group_lock/bg'],
  '--sa-free': ['shop/panel_shop_main', 'state_unfold/panel_ctrl_btn/btn_refresh/root_cost/group_free/bg'],
  '--sa-frozen': ['shop/panel_shop_main', 'state_unfold/panel_ctrl_btn/btn_frozen/group_lock/bg'],
  '--sa-frozen-on': ['shop/panel_shop_main', 'state_unfold/panel_ctrl_btn/btn_frozen/group_unlock/bg'],
  '--sa-frozen-lock': ['shop/panel_shop_main', 'state_unfold/panel_ctrl_btn/btn_frozen/group_disable/bg'],
  '--sa-up-normal': ['shop/panel_shop_main', 'state_unfold/panel_unfold/root_layout/group_upgrade/group_normal/root_bg/bg'],
  '--sa-up-level': ['shop/panel_shop_main', 'state_unfold/panel_unfold/root_layout/group_upgrade/group_normal/root_bg/root_content/level'],
  '--sa-up-frame1': ['shop/panel_shop_main', 'state_unfold/panel_unfold/root_layout/group_upgrade/group_normal/root_bg/root_content/frame1'],
  '--sa-up-frame2': ['shop/panel_shop_main', 'state_unfold/panel_unfold/root_layout/group_upgrade/group_normal/root_bg/root_content/frame2'],
  '--sa-up-glow-on': ['shop/panel_shop_main', 'state_unfold/panel_unfold/root_layout/group_upgrade/group_normal/root_double_check/glow'],
  '--sa-up-level-on': ['shop/panel_shop_main', 'state_unfold/panel_unfold/root_layout/group_upgrade/group_normal/root_double_check/level'],
  '--sa-up-frame1-on': ['shop/panel_shop_main', 'state_unfold/panel_unfold/root_layout/group_upgrade/group_normal/root_double_check/frame1'],
  '--sa-up-frame2-on': ['shop/panel_shop_main', 'state_unfold/panel_unfold/root_layout/group_upgrade/group_normal/root_double_check/frame2'],
  '--sa-up-disable': ['shop/panel_shop_main', 'state_unfold/panel_unfold/root_layout/group_upgrade/group_disable/bg'],
  '--sa-up-max': ['shop/panel_shop_main', 'state_unfold/panel_unfold/root_layout/group_upgrade/group_max/bg'],
  '--sa-tip': ['shop/panel_shop_main', 'btn_close/tip_bg'],
  '--sa-tip-arrow': ['shop/panel_shop_main', 'btn_close/open_arrow'],
});
/** CSS variable → [hub (skin_config sprite hubs, prefabs.json `hubs`), sprite]: the card frame by tier (the card's
 * _imgFrame), the tier badge (_imgTier) and the upgrade box's level numeral (its _levelImages, upgrade_lv_N). */
const IRON_HUBS = Object.freeze({
  '--sa-card-frame1': ['chess_frame_hub', 'chess_frame_normal'],
  '--sa-card-frame2': ['chess_frame_hub', 'chess_frame_level_five'],
  '--sa-card-frame3': ['chess_frame_hub', 'chess_frame_level_six'],
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].flatMap((n) => [
    [`--sa-tier${n}`, ['chess_level_icon_hub', `chess_level_icon_${n}`]],
    [`--sa-up-lv${n}`, ['shop_level_text_hub', `upgrade_lv_${n}`]],
  ])),
});
/** CSS variable → skinColorDataDict field (prefabs.json `colors`): the card's name, its bond rows, its watermark tint. */
const IRON_COLORS = Object.freeze({ '--sa-name': 'chessNameColor', '--sa-bond': 'bondColor', '--sa-garrison': 'garrisonIconColor1' });
/** CSS variable → [prefab, node path, which colour]: a colour a prefab node holds itself (its image tint or its text). */
const IRON_NODE_COLORS = Object.freeze({
  '--sa-dc-bar-color': ['shop/autochess_shop_card_item', 'root/panel_main/btn_double_check/group_able/bottom', 'image'],
  '--sa-dc-text': ['shop/autochess_shop_card_item', 'root/panel_main/btn_double_check/group_able/text', 'text'],
  '--sa-dcx-bar-color': ['shop/autochess_shop_card_item', 'root/panel_main/btn_double_check/group_disable/bottom', 'image'],
  '--sa-dcx-text': ['shop/autochess_shop_card_item', 'root/panel_main/btn_double_check/group_disable/text', 'text'],
});
/** The 乌萨斯齐心团 folded shop (its panel_shop_main state_able, css/shop-art.css 「the folded shop」) over the default theme's
 * variables, whose funds plate stays: panel_shop_main holds an empty box there (root_main_money), as in the open shop. */
const IRON_FOLD_NODES = Object.freeze({
  '--sf-panel': ['shop/panel_shop_main', 'state_able/btn_open/bg'],
  '--sf-level': ['shop/panel_shop_main', 'state_able/btn_open/root_level/bg'],
  '--sf-char': ['shop/panel_shop_main', 'state_able/btn_open/char'],
  '--sf-text': ['shop/panel_shop_main', 'root_text_unfold/tip_bg'],
  '--sf-arrow': ['shop/panel_shop_main', 'root_text_unfold/open_arrow'],
});
/** CSS variable → [hub, sprite]: the LEVEL box's number is a white picture per level (img_text_num), in the node's colour. */
const IRON_FOLD_HUBS = Object.freeze(Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`--sf-lv${n}`, ['shop_level_text_hub', `lv_${n}`]])));
const IRON_FOLD_INK = Object.freeze({ '--sf-ink': ['shop/panel_shop_main', 'state_able/btn_open/root_level/root_level_num/img_text_num', 'image'] });
/** The folded shop's locked panel (state_disable/btn_disable): where each prefab keeps it, and under it CSS variable → node.
 * 规程's LEVEL box is its own sprite; 盟约's and 乌萨斯齐心团's is in the panel's picture. */
const LOCK_ROOTS = Object.freeze([['shop/panel_shop_main', 'state_disable/btn_disable'], ['shop/autochess_shop', 'main_view/state_disable/btn_disable']]);
const LOCK_NODES = Object.freeze({ '--sf-lock': 'bg', '--sf-locklevel': 'root_level/bg' });
/** The number's colour: [node, which colour], the first the prefab has. */
const LOCK_INK = Object.freeze([['root_level/level_num', 'text'], ['root_level/root_level_num/dynamic_text_num', 'text'], ['root_level/root_level_num/img_text_num', 'image']]);
/** What the look cannot go without: the card frames, the upgrade box and the close plate. */
const IRON_NEEDS = Object.freeze(['--sa-card-frame1', '--sa-up-normal', '--sa-close', '--sa-char', '--sa-refresh', '--sa-frozen']);

/**
 * The URLs of a pack's sprites: those its prefab nodes show, and those of its sprite hubs. A missing one is left out.
 * @param {import('./prefab/view.js').Pack} pack @param {Readonly<Record<string, string[]>>} nodes variable → [prefab, path]
 * @param {Readonly<Record<string, string[]>>} fromHubs variable → [hub, sprite]
 */
function packUrls(pack, nodes, fromHubs) {
  /** @type {Record<string, string>} */
  const urls = {};
  for (const [k, [prefab, path]] of Object.entries(nodes)) {
    const img = findPath(pack.doc.prefabs?.[prefab], path)?.image;
    const u = img ? pack.sprite(img.sprite, img.file || null) : '';
    if (u) urls[k] = u;
  }
  const hubs = /** @type {Record<string, [string, string][]> | undefined} */ (/** @type {{ hubs?: unknown }} */ (pack.doc).hubs);
  for (const [k, [hub, name]] of Object.entries(fromHubs)) {
    const hit = Array.isArray(hubs?.[hub]) ? hubs[hub].find((e) => e?.[0] === name) : null;
    const u = hit ? pack.sprite(name, hit[1]) : '';
    if (u) urls[k] = u;
  }
  return urls;
}

/**
 * `variable:colour` of the colours a pack's prefab nodes hold.
 * @param {import('./prefab/view.js').Pack} pack @param {Readonly<Record<string, string[]>>} nodes variable → [prefab, path, 'image' | 'text']
 */
function packInks(pack, nodes) {
  /** @type {string[]} */
  const vars = [];
  for (const [k, [prefab, path, kind]] of Object.entries(nodes)) {
    const n = /** @type {{ image?: { color?: unknown }, text?: { color?: unknown } } | undefined} */ (findPath(pack.doc.prefabs?.[prefab], path));
    const c = kind === 'text' ? n?.text?.color : n?.image?.color;
    if (typeof c === 'string' && /^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/.test(c)) vars.push(`${k}:${c}`);
  }
  return vars;
}

/**
 * The 乌萨斯齐心团 shop variables of a theme pack, or null when the pack lacks a sprite the look needs.
 * @param {import('./prefab/view.js').Pack} pack
 * @returns {string[] | null}
 */
export function ironShopVars(pack) {
  const doc = pack?.doc;
  if (!doc?.prefabs) return null;
  const urls = packUrls(pack, IRON_NODES, IRON_HUBS);
  // the portrait's soft mask (root_char SoftMask: mask_char, red channel)
  const softMask = /** @type {{ softMask?: { sprite?: string } } | undefined} */ (findPath(doc.prefabs['shop/autochess_shop_card_item'], 'root/panel_main/btn_card/group_char/root_char'))?.softMask;
  const maskUrl = typeof softMask?.sprite === 'string' ? pack.sprite(softMask.sprite.replace(/^.*\/|\.webp$/g, ''), softMask.sprite) : '';
  if (maskUrl) urls['--sa-card-mask'] = maskUrl;
  if (IRON_NEEDS.some((k) => !urls[k])) return null;
  const vars = Object.entries(urls).map(([k, u]) => `${k}:url("${u}")`);
  const colors = /** @type {Record<string, unknown> | undefined} */ (/** @type {{ colors?: unknown }} */ (doc).colors);
  for (const [k, field] of Object.entries(IRON_COLORS)) {
    const c = colors?.[field];
    if (typeof c === 'string' && /^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/.test(c)) vars.push(`${k}:${c}`);
  }
  // the bond glyph is a white sprite: the filter that paints it bondColor (ui/prefab/color.js), as the disc's glyph is
  const bondFilter = tintFilter(typeof colors?.bondColor === 'string' ? colors.bondColor : null);
  if (bondFilter) vars.push(`--sa-bond-f:${bondFilter}`);
  vars.push(...packInks(pack, IRON_NODE_COLORS));
  return vars;
}

/**
 * The upgrade box's level-up light: its node and the clip group_upgrade's controller (_upgradeAnim) plays on it — in a
 * theme bundle's panel_shop_main, or in 盟约's battle bundle under the shop root's main_view (autochess_shop).
 */
const IRON_LEVEL_UP = Object.freeze([
  Object.freeze({ prefab: 'shop/panel_shop_main', path: 'state_unfold/panel_unfold/root_layout/group_upgrade/fx_level_up' }),
  Object.freeze({ prefab: 'shop/autochess_shop', path: 'main_view/state_unfold/panel_unfold/root_layout/group_upgrade/fx_level_up' }),
]);

/**
 * @typedef {{ ctrl?: number, smooth?: number[], revert?: number[], clip?: number[], tex?: number[], k?: number }} LvDissolve
 *   the double-dissolve shader's controls (tools/local-extract/autochess_themes.py DOUBLE_DISSOLVE)
 * @typedef {{ name?: string, blend?: string, fx?: number, tint?: string, base?: string, mask?: string, tile?: number[], offset?: number[], dd?: LvDissolve }} LvMaterial
 * @typedef {{ name: string, style: string, frames: Keyframe[] }} LvLayer
 * @typedef {{ ms: number, style: string, layers: LvLayer[] }} LvFx  ms: the clip's length; style: the light's own box in the level card
 */

/** `calc(var(--u) * n)` — the shop's prefab unit (css/shop-art.css). @param {number} n */
const u = (n) => `calc(var(--u) * ${Number(n.toFixed(3))})`;

/**
 * Where a centre-anchored child sits in its parent's box (prefab units, CSS top-left): Unity's y points up.
 * @param {number[]} parent [w, h] @param {import('./prefab/layout.js').PRect | undefined} rect
 * @returns {{ left: number, top: number, w: number, h: number } | null} null for another anchoring
 */
function centred(parent, rect) {
  const a = rect?.anchors;
  if (!a?.min || !a.max || a.min[0] !== 0.5 || a.min[1] !== 0.5 || a.max[0] !== 0.5 || a.max[1] !== 0.5) return null;
  const [w, h] = (rect?.sizeDelta || [0, 0]).map(Number);
  const [x, y] = (rect?.anchoredPosition || [0, 0]).map(Number);
  const [px, py] = (rect?.pivot || [0.5, 0.5]).map(Number);
  return { left: parent[0] / 2 + x - px * w, top: parent[1] / 2 - y - (1 - py) * h, w, h };
}

/**
 * The 乌萨斯齐心团 upgrade box's level-up light (`fx_level_up`): its controller plays `btn_upgrade_level_up` when the
 * shop level rises after the box's first render (AutoChessBattleShopUpgradeView, 공식 클라에서 확인). One layer per
 * child the browser can draw, each with keyframes sampled from the clip (ui/prefab/player.js sampleClip — the
 * browser interpolates the kept frames linearly):
 *  - a RawImage with an effect material (`matte`, m_lvlup): the base texture (matte_grad, clamped, tiled 1 × 0.8) as a
 *    luminance mask, scrolled by the clip's `mat.texture1.offset.y`, cut by the material's alpha mask (mask_screen); its
 *    colour × the clip's `mat.float1` (_Intensity) is the light, added like the other effect layers (mix-blend screen);
 *  - an additive sprite (`add`, m_add): the colour through the sprite's alpha;
 *  - a sprite with an effect material of no base (`frame`, m_lvlup_frame — _BaseTex_Channel 1, a normal blend): the
 *    colour through the sprite's red channel [추정·엔진: the shader's channel switch read as 「red is the alpha」 — the
 *    sprite is opaque, its red draws a frame];
 *  - a sprite-less effect layer (`noise`, a dissolve on a noise texture of another bundle) is left out, as
 *    ui/prefab/view.js leaves out every such layer.
 * The default theme's part (themes/ac_n_initial, the 规程 default look — the same node of 盟约's default bundle, sizes
 * and the arrow curve apart) adds: a turned sprite (`matte`, `grad`: rot 180 about the pivot), boxes the clip moves
 * (`ay` — `grad`, and the empty `root_arrow` whose two additive arrows ride it: a translate of each graphic's own box),
 * and the double-dissolve outline (`outline`, m_upgrade_outline: the sprite's alpha in the material's tint, its alpha ×
 * how much of it the dissolve thresholds — the Image colour's red rising 0 → 1 — leave, ddCover).
 * Null when the pack lacks the node, its clip or a texture a layer needs, or the clip moves something this does not draw.
 * @param {import('./prefab/view.js').Pack | null | undefined} pack @returns {LvFx | null}
 */
export function ironLevelUp(pack) {
  if (!pack) return null;
  if (!LV_CACHE.has(pack)) LV_CACHE.set(pack, buildLevelUp(pack));
  return LV_CACHE.get(pack) || null;
}
/** @type {WeakMap<object, LvFx | null>} */
const LV_CACHE = new WeakMap();

/** The clip tracks ironLevelUp draws on a graphic (an empty box's own: ax, ay). */
const LV_TRACKS = new Set(['ax', 'ay', 'img.r', 'img.g', 'img.b', 'img.a', 'raw.r', 'raw.g', 'raw.b', 'raw.a', 'mat.float1', 'mat.texture1.offset.y']);

/** ironLevelUp's work, once per pack. @param {import('./prefab/view.js').Pack} pack @returns {LvFx | null} */
function buildLevelUp(pack) {
  const doc = pack?.doc;
  const at = IRON_LEVEL_UP.find((w) => doc?.prefabs?.[w.prefab]);
  const node = at ? findPath(doc?.prefabs?.[at.prefab], at.path) : undefined;
  const group = at ? findPath(doc?.prefabs?.[at.prefab], at.path.replace(/\/[^/]+$/, '')) : undefined;
  const anim = /** @type {{ anims?: Record<string, { clip?: string }> }[] | undefined} */ (group?.scripts)
    ?.map((s) => s?.anims?._upgradeAnim?.clip).find(Boolean)
    // a part extract keeps the ancestors as boxes only: the node's own Animation and its one clip — the default theme's
    // controller (规程 and 盟约 alike) plays that clip, btn_upgrade_level_up (공식 클라에서 확인)
    ?? (/** @type {{ clips?: string[] }} */ (node || {}).clips?.length === 1 ? /** @type {{ clips: string[] }} */ (node).clips[0] : null);
  const clip = anim ? doc?.clips?.[anim] : null;
  if (!pack || !node || !clip) return null;
  const size = (node.rect?.sizeDelta || [0, 0]).map(Number);
  // the light in the upgrade box (group_upgrade, our .lvcard: its LayoutElement size)
  const own = centred((group?.element?.pref || size).map(Number), node.rect);
  if (!own) return null;
  const { frames, tracks } = sampleClip(clip, node);
  const T = KEYFRAME_TOLERANCE;
  const offsetAt = (/** @type {number} */ i) => (frames ? i / frames : 0);
  const series = (/** @type {(number | number[])[] | null | undefined} */ v, /** @type {number} */ base) => Array.from({ length: frames + 1 }, (_, i) => (v ? Number(v[i]) : base));
  // the graphics to draw, in drawing order: a child with a graphic, or the graphics under an empty box (root_arrow —
  // its children ride the box's own moves, so each carries them and none forms a group that would blend inside itself)
  /** @type {{ c: import('./prefab/layout.js').PNode, box: { left: number, top: number, w: number, h: number }, dx: number[], dy: number[] }[]} */
  const items = [];
  const zero = series(undefined, 0);
  /** @param {import('./prefab/layout.js').PNode} c @param {number[]} parent @param {{ left: number, top: number }} at @param {number[]} dx0 @param {number[]} dy0 @returns {boolean} */
  const visit = (c, parent, at, dx0, dy0) => {
    const box = centred(parent, c.rect);
    if (!box || c.active === false) return true;
    const tr = tracks.get(c) || {};
    const [x0, y0] = (c.rect?.anchoredPosition || [0, 0]).map(Number);
    // Unity's y points up: a higher ay moves the box up the page
    const dx = tr.ax ? dx0.map((v, i) => v + Number(tr.ax[i]) - x0) : dx0;
    const dy = tr.ay ? dy0.map((v, i) => v - (Number(tr.ay[i]) - y0)) : dy0;
    const abs = { left: at.left + box.left, top: at.top + box.top, w: box.w, h: box.h };
    if (!c.image && !c.raw && c.children?.length) {
      if (Object.keys(tr).some((k) => k !== 'ax' && k !== 'ay')) return false;
      return c.children.every((k) => visit(k, [box.w, box.h], abs, dx, dy));
    }
    items.push({ c, box: abs, dx, dy });
    return true;
  };
  if (!(node.children || []).every((c) => visit(c, size, { left: 0, top: 0 }, zero, zero))) return null;
  /** @type {LvLayer[]} */
  const layers = [];
  for (const { c, box, dx, dy } of items) {
    const tr = tracks.get(c) || {};
    const raw = /** @type {{ color?: string, material?: LvMaterial } | undefined} */ (c.raw);
    const img = c.image;
    const m = /** @type {LvMaterial | undefined} */ (raw ? raw.material : img?.material);
    const g = raw ? 'raw' : 'img';
    /** @type {string[]} */
    const css = [`left:${u(box.left)}`, `top:${u(box.top)}`, `width:${u(box.w)}`, `height:${u(box.h)}`];
    let scroll = null;
    if (raw && m?.base) {
      const base = pack.texture(m.base);
      const mask = m.mask ? pack.texture(m.mask) : '';
      const tileY = Number(m.tile?.[1]) || 1;
      if (!base || (m.mask && !mask) || tileY === 1) continue;
      const layers2 = mask ? `url("${base}"), url("${mask}")` : `url("${base}")`;
      css.push(`-webkit-mask-image:${layers2}`, `mask-image:${layers2}`, `mask-mode:${mask ? 'luminance, alpha' : 'luminance'}`,
        `-webkit-mask-size:100% ${Number((100 / tileY).toFixed(3))}%${mask ? ', 100% 100%' : ''}`, `mask-size:100% ${Number((100 / tileY).toFixed(3))}%${mask ? ', 100% 100%' : ''}`,
        `-webkit-mask-repeat:no-repeat`, `mask-repeat:no-repeat`, 'mix-blend-mode:screen');
      if (mask) css.push('-webkit-mask-composite:source-in', 'mask-composite:intersect');
      // the texture's top edge sits (1 − (1 − v) / tileY) of the box below the box's top for a v offset; as a mask-position
      // percentage of (box − texture) — the texture is clamped (no repeat), so outside it nothing shows
      const v0 = Number(m.offset?.[1]) || 0;
      const vs = tr['mat.texture1.offset.y'] || null;
      const pct = (/** @type {number} */ v) => Number((((1 - (1 - v) / tileY) / (1 - 1 / tileY)) * 100).toFixed(3));
      scroll = Array.from({ length: frames + 1 }, (_, i) => pct(vs ? Number(vs[i]) : v0));
      if (!vs) css.push(`mask-position:0 ${scroll[0]}%${mask ? ', 0 0' : ''}`, `-webkit-mask-position:0 ${scroll[0]}%${mask ? ', 0 0' : ''}`);
    } else if (img?.sprite && (!m?.fx || m.dd)) {
      // a sprite through its alpha: a plain Image, an additive one (m_add), or the double-dissolve outline (its alpha is
      // the sprite's, cut by the dissolves below)
      const url = pack.sprite(img.sprite, img.file || null);
      if (!url) continue;
      css.push(`-webkit-mask:url("${url}") 0 0 / 100% 100% no-repeat`, `mask:url("${url}") 0 0 / 100% 100% no-repeat`);
      if (m?.blend === 'add' || /(^|_)add(_|$)/i.test(m?.name || '')) css.push('mix-blend-mode:screen');
    } else if (img?.sprite && m?.fx && !m.base) {
      const url = pack.sprite(img.sprite, img.file || null);
      if (!url) continue;
      css.push(`-webkit-mask:url("${url}") 0 0 / 100% 100% no-repeat luminance`, `mask:url("${url}") 0 0 / 100% 100% no-repeat luminance`);
      if (m.blend === 'add') css.push('mix-blend-mode:screen');
    } else continue;
    if (Object.keys(tr).some((k) => !LV_TRACKS.has(k))) return null; // the clip moves something this does not draw
    const [r0, g0, b0, a0] = parseHex((raw ? raw.color : img?.color) || '#FFFFFF');
    const ch = (/** @type {string} */ k, /** @type {number} */ base) => series(tr[`${g}.${k}`], base);
    const k = raw ? (tr['mat.float1'] || null) : null;
    const k0 = raw ? Number(/** @type {{ matAnim?: { slot?: string, value?: number }[] }} */ (c).matAnim?.find((e) => e?.slot === 'float1')?.value ?? 1) : 1;
    const gain = series(k, k0);
    let a = ch('a', a0).map((v) => Math.max(0, Math.min(1, v)));
    let rgb = [ch('r', r0 / 255), ch('g', g0 / 255), ch('b', b0 / 255)].map((col) => col.map((v, i) => Math.max(0, Math.min(1, v * gain[i]))));
    if (m?.dd) {
      // the double dissolve: with _ImageControl the Image colour's red and green are the two thresholds and the colour is
      // the material's tint; the dissolves are drawn as how much of the box they leave (ddCover)
      const dd = m.dd;
      const ctrl = !!dd.ctrl;
      const reds = ch('r', r0 / 255);
      const greens = ch('g', g0 / 255);
      const kk = Number(dd.k ?? 1);
      a = a.map((v, i) => Math.max(0, Math.min(1, v * kk
        * ddCover(dd, 0, ctrl ? 2 * reds[i] - 1 : Number(dd.clip?.[0]) || 0)
        * ddCover(dd, 1, ctrl ? 2 * greens[i] - 1 : Number(dd.clip?.[1]) || 0))));
      if (ctrl) {
        const [tr0, tg0, tb0] = parseHex(m.tint || '#FFFFFF');
        rgb = [tr0, tg0, tb0].map((v) => series(undefined, Math.max(0, Math.min(1, (v / 255) * kk))));
      }
    }
    // the box's moves (its own and its empty parents') as a share of its own size, and its turn (Unity's z turns
    // anticlockwise), about its pivot
    const moves = dx.some(Boolean) || dy.some(Boolean);
    const rot = Number(c.rot) || 0;
    const [px, py] = (c.rect?.pivot || [0.5, 0.5]).map(Number);
    if (rot || moves) css.push(`transform-origin:${Number((px * 100).toFixed(3))}% ${Number(((1 - py) * 100).toFixed(3))}%`);
    const turn = rot ? ` rotate(${-rot}deg)` : '';
    const at = (/** @type {number} */ i) => `translate(${Number(((dx[i] / (box.w || 1)) * 100).toFixed(3))}%, ${Number(((dy[i] / (box.h || 1)) * 100).toFixed(3))}%)${turn}`;
    if (rot && !moves) css.push(`transform:rotate(${-rot}deg)`);
    const channels = [{ v: a, eps: T.alpha }, ...rgb.map((v) => ({ v, eps: T.color }))];
    if (scroll) channels.push({ v: scroll.map((p) => p / 100), eps: T.alpha });
    if (moves) channels.push({ v: dx, eps: T.pos }, { v: dy, eps: T.pos });
    const kept = keptFrames(channels, frames);
    const tail = m?.mask && raw ? ', 0 0' : '';
    layers.push({
      name: c.name,
      style: css.join(';'),
      frames: kept.map((i) => {
        /** @type {Keyframe} */
        const f = { offset: offsetAt(i), opacity: String(Number(a[i].toFixed(4))), backgroundColor: `rgb(${rgb.map((col) => Math.round(col[i] * 255)).join(' ')})` };
        if (scroll && tr['mat.texture1.offset.y']) { f.maskPosition = `0 ${scroll[i]}%${tail}`; f.webkitMaskPosition = `0 ${scroll[i]}%${tail}`; }
        if (moves) f.transform = at(i);
        return f;
      }),
    });
  }
  if (!layers.length) return null;
  const style = [`left:${u(own.left)}`, `top:${u(own.top)}`, `width:${u(own.w)}`, `height:${u(own.h)}`, node.mask?.rect ? 'overflow:hidden' : ''].filter(Boolean).join(';');
  return { ms: Math.round((Number(clip.len) || 0) * 1000), style, layers };
}

/** The shop card's same-chess light: its node (the card controller's _repeatedFxNode) and the clip it plays on its own. */
const CARD_TRIPLE = Object.freeze({ prefab: 'shop/autochess_shop_card_item', path: 'root/panel_main/btn_card/state_fx_triple' });
/** When the theme's motion is off: the light still at this second of its loop (the sweep in the card's middle). */
const TRIPLE_STILL_S = 1;

/**
 * @typedef {{ name: string, style: string, inner: string, frames: Keyframe[], still: { transform: string, opacity: string } }} TripleLayer
 *   style: the RawImage's box (its flip, its alpha mask, its blend); inner: the base texture's span inside it
 * @typedef {{ ms: number, style: string, layers: TripleLayer[], particles: import('./prefab/particles.js').ParticleFx | null }} TripleFx
 *   ms: the loop's length; style: the node's box in the card; particles: its UIParticle holder (`particle_ctrl`), placed in that box
 */

/**
 * Where a child sits in its parent's box for any anchoring (prefab units, CSS top-left; Unity's y points up).
 * @param {number[]} parent [w, h] @param {import('./prefab/layout.js').PRect | undefined} rect
 */
function rectIn(parent, rect) {
  const [ax0, ay0] = (rect?.anchors?.min || [0.5, 0.5]).map(Number);
  const [ax1, ay1] = (rect?.anchors?.max || [0.5, 0.5]).map(Number);
  const [sw, sh] = (rect?.sizeDelta || [0, 0]).map(Number);
  const [x, y] = (rect?.anchoredPosition || [0, 0]).map(Number);
  const [px, py] = (rect?.pivot || [0.5, 0.5]).map(Number);
  const w = (ax1 - ax0) * parent[0] + sw;
  const h = (ay1 - ay0) * parent[1] + sh;
  const pivotX = (ax0 + (ax1 - ax0) * px) * parent[0] + x;
  const pivotY = (ay0 + (ay1 - ay0) * py) * parent[1] + y;
  return { left: pivotX - px * w, top: parent[1] - (pivotY + (1 - py) * h), w, h };
}

/**
 * The shop card's same-chess light (`state_fx_triple`) of a theme pack — 乌萨斯齐心团's, or the default theme's part
 * (themes/ac_n_initial, the 规程 default look; themes/autochessbattle, 盟约's — its own boxes, places and clip name
 * loop_line; tools/local-extract/autochess_themes.py PARTS): the card controller shows its _repeatedFxNode when
 * the card's chess can combine (`canComb` — every operator; an item whose upgradeNum is under 100) and the player owns
 * the same chess (`hasSame`: the data center's count of that chessId among the player's own chesses > 0) — 공식 클라에서
 * 확인; the node loops its own `loop_triple` (2.5 s). One layer per RawImage child with an effect material whose base
 * texture is a vertical sweep (m_triple_sweep, m_card_triple_outline — img_uifx_sweep_03 of the shared fxcommon bundle,
 * clamped, tiled 1 × 0.6): the RawImage box (flipped as its scale says, cut by the material's alpha mask frame_outline,
 * added like the other effect layers — mix-blend screen) holds the texture's span (1 / tile of the box high) as a
 * luminance mask over the RawImage colour, and the clip's `mat.texture1.offset.y` moves that span with a transform —
 * a v offset o puts its top (t − 1 + o) of its own height down — and `raw.a` fades it: compositor properties only, as a
 * loop on up to five cards must be (docs/rules/render.md 「함정」). Over them the UIParticle holder `particle_ctrl` and
 * its three systems (`particle_1`–`_3`: rising sparks and twinkling stars, ui/prefab/particles.js — slots looping
 * transform and opacity only, null when none can be drawn). Left out: the inactive `fx_matte` and the outline material's
 * dissolve (a scrolling noise of fxcommon — ui/prefab/view.js leaves every dissolve out). Null when the pack lacks the
 * node, its clip or a texture, or the clip moves something this does not draw.
 * @param {import('./prefab/view.js').Pack | null | undefined} pack @returns {TripleFx | null}
 */
export function cardTriple(pack) {
  if (!pack) return null;
  if (!TRIPLE_CACHE.has(pack)) TRIPLE_CACHE.set(pack, buildTriple(pack));
  return TRIPLE_CACHE.get(pack) || null;
}
/** @type {WeakMap<object, TripleFx | null>} */
const TRIPLE_CACHE = new WeakMap();

/** The tracks cardTriple draws, per RawImage child. */
const TRIPLE_TRACKS = new Set(['mat.texture1.offset.y', 'raw.a']);

/** cardTriple's work, once per pack. @param {import('./prefab/view.js').Pack} pack @returns {TripleFx | null} */
function buildTriple(pack) {
  const doc = pack?.doc;
  const card = doc?.prefabs?.[CARD_TRIPLE.prefab];
  const node = findPath(card, CARD_TRIPLE.path);
  const btn = findPath(card, CARD_TRIPLE.path.replace(/\/[^/]+$/, ''));
  const clipName = /** @type {{ autoClip?: string }} */ (node || {}).autoClip;
  const clip = clipName ? doc?.clips?.[clipName] : null;
  if (!node || !btn || !clip) return null;
  const size = (node.rect?.sizeDelta || [0, 0]).map(Number);
  const own = rectIn((btn.rect?.sizeDelta || [0, 0]).map(Number), node.rect);
  const { frames, tracks } = sampleClip(clip, node);
  const T = KEYFRAME_TOLERANCE;
  const len = Number(clip.len) || 0;
  const stillAt = Math.max(0, Math.min(frames, Math.round((TRIPLE_STILL_S / (len || 1)) * frames)));
  /** @type {TripleLayer[]} */
  const layers = [];
  for (const c of node.children || []) {
    const tr = tracks.get(c) || {};
    const raw = /** @type {{ color?: string, material?: LvMaterial } | undefined} */ (c.raw);
    if (!raw) {
      // a hidden sprite (fx_matte) and the particle holders: nothing this draws may be moved by the clip
      if (Object.keys(tr).length && c.active !== false && !c.fx) return null;
      continue;
    }
    if (Object.keys(tr).some((k) => !TRIPLE_TRACKS.has(k))) return null;
    const m = raw.material;
    const base = m?.base ? pack.texture(m.base) : '';
    const mask = m?.mask ? pack.texture(m.mask) : '';
    const tileY = Number(m?.tile?.[1]) || 1;
    if (!base || (m?.mask && !mask) || (Number(m?.tile?.[0]) || 1) !== 1 || Number(m?.offset?.[0]) || tileY >= 1 || c.active === false) return null;
    const box = rectIn(size, c.rect);
    const [sx, sy] = (/** @type {{ scale?: number[] }} */ (c).scale || [1, 1]).map(Number);
    const css = [`left:${u(box.left)}`, `top:${u(box.top)}`, `width:${u(box.w)}`, `height:${u(box.h)}`];
    // Unity scales about the pivot: the default theme's boxes hang from their top edge (pivot y 1), flipped up into the card
    const [px, py] = (c.rect?.pivot || [0.5, 0.5]).map(Number);
    if (sx !== 1 || sy !== 1) css.push(`transform:scale(${sx},${sy})`, `transform-origin:${Number((px * 100).toFixed(3))}% ${Number(((1 - py) * 100).toFixed(3))}%`);
    if (mask) css.push(`-webkit-mask:url("${mask}") 0 0 / 100% 100% no-repeat`, `mask:url("${mask}") 0 0 / 100% 100% no-repeat`);
    if (m?.blend === 'add') css.push('mix-blend-mode:screen');
    const [r, g, b, a0] = parseHex(raw.color || '#FFFFFF');
    const inner = [`height:${Number((100 / tileY).toFixed(3))}%`, `background-color:rgb(${r} ${g} ${b})`,
      `-webkit-mask:url("${base}") 0 0 / 100% 100% no-repeat luminance`, `mask:url("${base}") 0 0 / 100% 100% no-repeat luminance`];
    const v0 = Number(m?.offset?.[1]) || 0;
    const vs = tr['mat.texture1.offset.y'] || null;
    const as = tr['raw.a'] || null;
    const o = Array.from({ length: frames + 1 }, (_, i) => (vs ? Number(vs[i]) : v0));
    const a = Array.from({ length: frames + 1 }, (_, i) => Math.max(0, Math.min(1, as ? Number(as[i]) : a0)));
    const shift = o.map((v) => Number(((tileY - 1 + v) * 100).toFixed(3)));
    const frame = (/** @type {number} */ i) => ({ offset: i / frames, transform: `translateY(${shift[i]}%)`, opacity: String(Number(a[i].toFixed(4))) });
    const kept = keptFrames([{ v: a, eps: T.alpha }, { v: o, eps: T.alpha }], frames);
    const still = { transform: `translateY(${shift[stillAt]}%)`, opacity: String(Number(a[stillAt].toFixed(4))) };
    layers.push({ name: c.name, style: css.join(';'), inner: inner.join(';'), frames: kept.map(frame), still });
  }
  if (!layers.length) return null;
  const style = [`left:${u(own.left)}`, `top:${u(own.top)}`, `width:${u(own.w)}`, `height:${u(own.h)}`].join(';');
  // the particles: the holder's box in the node's, its systems in it
  const holder = (node.children || []).find((c) => c.active !== false && /** @type {{ uiParticle?: unknown }} */ (c).uiParticle);
  const fx = holder ? particleHolder(pack, /** @type {import('./prefab/particles.js').PsNode} */ (/** @type {unknown} */ (holder)), { len: u }) : null;
  const at = holder && fx?.layers.length ? rectIn(size, holder.rect) : null;
  const particles = fx && at ? { ...fx, style: `position:absolute;left:${u(at.left)};top:${u(at.top)};${fx.style}` } : null;
  return { ms: Math.round(len * 1000), style, layers, particles };
}

/** A node under a prefab root by its path of names. @param {import('./prefab/layout.js').PNode | undefined} root @param {string} path */
function findPath(root, path) {
  let n = root;
  for (const name of path.split('/')) n = n?.children?.find((c) => c.name === name);
  return n;
}

/** The card row of the unfolded shop (its Animation's `_refreshSpecAnim` plays the special refresh). */
const IRON_ROLL = Object.freeze({ prefab: 'shop/panel_shop_main', path: 'state_unfold/panel_unfold/root_layout', fx: 'root_fx', holder: 'root_fx/particle_ctrl' });

/**
 * @typedef {{ fx: import('./prefab/particles.js').ParticleFx, at: number, off: number, ms: number, style: string, frames: Keyframe[] }} RollStars
 *   fx: the holder's stars; at / off: ms of the clip the holder is switched on / off; ms: the clip's length; style: root_fx's
 *   box over the card row (the mask: the sweep and the stars rise in it); frames: its rise (transform only)
 */
/**
 * The 乌萨斯齐心团 special refresh's stars (a new pick-one offer taking the row — ui/shopRollFx.js RollFx): the card row
 * `root_layout`'s `_refreshSpecAnim` clip (whole_card_refresh_special) switches `root_fx/particle_ctrl` on and off and
 * moves `root_fx` up like a card; the holder's systems (`particle_star1~3`: one-shot bursts, ui/prefab/particles.js)
 * play from the moment it is on and are cut when it goes off. root_fx stretches over the cards (our row box) at its own
 * height. Null when the pack lacks the node, the clip or a drawn star, or the clip moves root_fx otherwise.
 * @param {import('./prefab/view.js').Pack | null | undefined} pack @returns {RollStars | null}
 */
export function ironRoll(pack) {
  if (!pack) return null;
  if (!ROLL_CACHE.has(pack)) ROLL_CACHE.set(pack, buildRoll(pack));
  return ROLL_CACHE.get(pack) || null;
}
/** @type {WeakMap<object, RollStars | null>} */
const ROLL_CACHE = new WeakMap();

/** ironRoll's work, once per pack. @param {import('./prefab/view.js').Pack} pack @returns {RollStars | null} */
function buildRoll(pack) {
  const doc = pack?.doc;
  const layout = findPath(doc?.prefabs?.[IRON_ROLL.prefab], IRON_ROLL.path);
  const anims = /** @type {{ anims?: Record<string, { clip?: string }> }[] | undefined} */ (/** @type {{ scripts?: unknown }} */ (layout || {}).scripts);
  const clipName = Array.isArray(anims) ? anims.map((s) => s?.anims?._refreshSpecAnim?.clip).find(Boolean) : null;
  const clip = clipName ? doc?.clips?.[clipName] : null;
  const box = findPath(layout, IRON_ROLL.fx);
  const holder = findPath(layout, IRON_ROLL.holder);
  if (!layout || !clip || !box || !holder) return null;
  const { frames, tracks } = sampleClip(clip, layout);
  const len = Number(clip.len) || 0;
  const on = tracks.get(holder)?.active;
  const boxTr = tracks.get(box) || {};
  if (!on || Object.keys(boxTr).some((k) => k !== 'ay') || Object.keys(tracks.get(holder) || {}).some((k) => k !== 'active')) return null;
  // m_IsActive is a step curve: its keys' times, not the sampled frames (a 60 fps sample would start it a frame late)
  const keys = /** @type {number[][]} */ ((clip.curves || []).find(([path, prop]) => path === IRON_ROLL.holder && prop === 'active')?.[2] || []);
  const first = keys.find((k) => Number(k[1]) >= 0.5);
  if (!first) return null;
  const last = keys.find((k) => Number(k[0]) > Number(first[0]) && Number(k[1]) < 0.5);
  const ms = (/** @type {number} */ t) => Math.round(t * 1000);
  // the holder is switched on by the clip: draw it as on
  const fx = particleHolder(pack, /** @type {import('./prefab/particles.js').PsNode} */ (/** @type {unknown} */ ({ ...holder, active: true })), { len: u });
  if (!fx?.layers.length) return null;
  // root_fx: its width the row's (anchors stretch it over the cards), its height fixed; its y track moves it from below
  const h = Number(box.rect?.sizeDelta?.[1]) || 0;
  const rest = Number(box.rect?.anchoredPosition?.[1]) || 0;
  if (!(h > 0)) return null;
  const ay = boxTr.ay || null;
  const ys = Array.from({ length: frames + 1 }, (_, i) => (ay ? -(Number(ay[i]) - rest) : 0));
  const kept = keptFrames([{ v: ys, eps: KEYFRAME_TOLERANCE.pos }], frames);
  const rise = kept.map((i) => ({ offset: i / frames, transform: `translateY(${Number(((ys[i] / h) * 100).toFixed(3))}%)` }));
  const style = ['position:absolute', 'left:0', 'right:0', 'top:50%', `height:${u(h)}`, `margin-top:${u(-h / 2)}`].join(';');
  return { fx, at: ms(Number(first[0])), off: ms(last ? Number(last[0]) : len), ms: ms(len), style, frames: rise };
}

/** The card price colours shopArt hands to css/shop-art.css: variable ← data/config.json constants key. */
const PRICE_COLOURS = [['--sa-price-discount', 'discountColor'], ['--sa-price-premium', 'premiumColor']];

/** @type {{ m: unknown, l: unknown, c: unknown, p: unknown, v: { cls: string, style: string } | null }} */
let cache = { m: null, l: null, c: null, p: null, v: null };

/**
 * { cls, style } of the shop bar: `has-shop-art` and the sprite variables, or nothing when the manifest lacks them.
 * @param {import('./prefab/view.js').Pack | null} [pack] the match's official UI theme (乌萨斯齐心团), or null
 */
export function shopArt(pack = null) {
  const m = data.get('assets');
  const l = data.get('local');
  const cfg = data.get('config');
  if (cache.m === m && cache.l === l && cache.c === cfg && cache.p === pack && cache.v) return cache.v;
  /** @type {string[]} */
  const vars = [];
  const theme = !!uiUrl(m, 'seasonSkin/chess_frame_normal');
  const themed = (/** @type {string} */ key) => {
    const name = Object.hasOwn(THEME_NAME, key) ? (/** @type {Record<string, string | null>} */ (THEME_NAME))[key] : key.slice(key.indexOf('/') + 1);
    return theme && name ? uiUrl(m, `seasonSkin/${name}`) : null;
  };
  for (const [k, key] of Object.entries(WEB)) {
    const u = themed(key) || uiUrl(m, key);
    if (u) vars.push(`${k}:url("${u}")`);
  }
  if (theme) {
    for (const [k, name] of Object.entries(THEME_ONLY)) {
      const u = uiUrl(m, `seasonSkin/${name}`);
      if (u) vars.push(`${k}:url("${u}")`);
    }
  }
  let cost = false;
  for (const [k, name] of Object.entries(LOCAL)) {
    const u = localAsset('ui/battle', name);
    if (u) { vars.push(`${k}:url("${u}")`); cost = true; }
  }
  // a card's price number in the cost view: the official card colours it by AutoChessBattleShopViewModel.CalcPriceColor
  // (공식 클라에서 확인) — the season table's constData discountColor under the chess's purchase price, premiumColor over
  // it, normalColor otherwise (data/config.json constants); a pick-one offer's price 0 is a discount
  const k = /** @type {Record<string, unknown> | undefined} */ (cfg?.constants);
  for (const [name, key] of PRICE_COLOURS) {
    const c = k?.[key];
    if (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) vars.push(`${name}:${c}`);
  }
  // the frames, the close box and the buttons carry the look: without them stay on upstream's CSS
  const ok = !!((themed('shopCard/frame_lv1') || uiUrl(m, 'shopCard/frame_lv1')) && (themed('shopPanel/bg_close') || uiUrl(m, 'shopPanel/bg_close'))
    && (themed('shopPanel/refresh_bg_normal') || uiUrl(m, 'shopPanel/refresh_bg_normal')));
  // the theme's sprites over the default ones (same variables), and its own
  const iron = ok && pack ? ironShopVars(pack) : null;
  if (iron) vars.push(...iron);
  const v = ok ? { cls: `has-shop-art${cost ? ' has-shop-cost' : ''}${theme || iron ? ' has-shop-theme' : ''}${iron ? ' has-shop-iron' : ''}`, style: vars.join(';') } : { cls: '', style: '' };
  cache = { m, l, c: cfg, p: pack, v };
  return v;
}

/** The folded shop's variables from the 乌萨斯齐心团 pack, null when it lacks one. @param {import('./prefab/view.js').Pack} pack */
function ironFoldVars(pack) {
  if (!pack.doc?.prefabs) return null;
  const urls = packUrls(pack, IRON_FOLD_NODES, IRON_FOLD_HUBS);
  const ink = packInks(pack, IRON_FOLD_INK);
  if (!ink.length || [IRON_FOLD_NODES, IRON_FOLD_HUBS].some((t) => Object.keys(t).some((k) => !urls[k]))) return null;
  return [...Object.entries(urls).map(([k, u]) => `${k}:url("${u}")`), ...ink];
}

/** @type {{ m: unknown, p: unknown, v: { cls: string, style: string, theme: boolean } | null }} */
let foldCache = { m: null, p: null, v: null };

/**
 * The folded shop's official look: its class and sprite variables, `theme` = 规程's prefab (panel_shop_main, which carries
 * the 展开 text; autochess_shop has the hand bubble instead), and 乌萨斯齐心团's own over it under that theme. Null —
 * upstream's CSS tab — when a sprite of the default look is missing.
 * @param {import('./prefab/view.js').Pack | null} [pack] the match's official UI theme (乌萨斯齐心团), or null
 */
export function shopFoldArt(pack = null) {
  const m = data.get('assets');
  if (foldCache.m === m && foldCache.p === pack) return foldCache.v;
  const theme = !!uiUrl(m, 'seasonSkin/chess_frame_normal');
  const urls = Object.entries(theme ? FOLD_THEME : FOLD).map(([k, key]) => ({ k, u: uiUrl(m, key) }));
  const iron = theme && pack ? ironFoldVars(pack) : null;
  const v = urls.every(({ u }) => u)
    ? { cls: `has-fold-art${theme ? ' has-shop-theme' : ''}${iron ? ' has-shop-iron' : ''}`, style: [...urls.map(({ k, u }) => `${k}:url("${u}")`), ...(iron || [])].join(';'), theme }
    : null;
  foldCache = { m, p: pack, v };
  return v;
}

/**
 * The locked panel's variables from the pack that holds the look's shop prefab: the match's theme (乌萨斯齐心团) or the
 * default look's part extract (ui/shopBar.js defaultFxGroup). Null without it: css/shop-art.css greys the open panel.
 * @param {import('./prefab/view.js').Pack | null | undefined} pack @returns {string | null}
 */
export function shopLockArt(pack) {
  const at = LOCK_ROOTS.find(([prefab]) => pack?.doc?.prefabs?.[prefab]);
  if (!pack || !at) return null;
  const urls = packUrls(pack, Object.fromEntries(Object.entries(LOCK_NODES).map(([k, path]) => [k, [at[0], `${at[1]}/${path}`]])), {});
  const ink = LOCK_INK.flatMap(([path, kind]) => packInks(pack, { '--sf-lockink': [at[0], `${at[1]}/${path}`, kind] }))[0];
  if (!urls['--sf-lock'] || !ink) return null;
  return [...Object.entries(urls).map(([k, u]) => `${k}:url("${u}")`), ink].join(';');
}

/**
 * The watermark of an operator card: its 特质's type icon (the large `garrisonTypeIcon/icon_*`), null when unknown.
 * @param {{ garrisonIds?: unknown } | null | undefined} chess chess.json record
 */
export function garrisonMarkUrl(chess) {
  const gid = Array.isArray(chess?.garrisonIds) ? chess.garrisonIds[0] : null;
  const g = gid ? data.lookup('garrisons', gid) : null;
  const icon = typeof g?.eventTypeIcon === 'string' && /^icon_[a-z]+$/.test(g.eventTypeIcon) ? g.eventTypeIcon : null;
  return icon ? uiUrl(data.get('assets'), `garrisonTypeIcon/${icon}`) : null;
}
