// Official shop look (local patch, docs/LOCAL-PATCH.md "상점 화면"): the sprites of the client's own shop prefabs
// (ui/autochess/[uc]autochessbattle.ab — autochess_shop, autochess_shop_card_item, autochess_shop_cost_item,
// autochess_shop_bond_item) handed to public/css/shop-art.css as CSS variables on the shop bar. The web manifest
// (data/assets.json ui `shopPanel/*`, `shopCard/*`, `garrisonTypeIcon/*`) has nearly all of them, so every player gets
// the look; the price hexagon (`cost_bg_1` / `cost_bg_2`) is only in the local-client extraction (ui/battle) and falls
// back to upstream's CSS hexagon. Without the manifest sprites the bar keeps upstream's CSS look (no `has-shop-art`).
//
// A later season with its own default UI theme (规程: ac_n_initial, maintainer decision 2026-11-10 — its sizes and art in
// that season only) has the theme's sprites in the season's manifest view (`seasonSkin/*`, ui/assetUrls.js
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
//   garrisonMarkUrl(c)   the card watermark: the type icon of the chess' 特质 (garrison eventTypeIcon — the prefab's
//                        `garrison_icon`, 65×65 at 35 % alpha, its sprite set at run time through the card's
//                        `_garrisonIcon`; matched against in-game screenshots 2026-10-06 — 刺玫 differs there, see the doc)

import { data, localAsset } from '../data.js';
import { uiUrl } from './assetUrls.js';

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
/** What the look cannot go without: the card frames, the upgrade box and the close plate. */
const IRON_NEEDS = Object.freeze(['--sa-card-frame1', '--sa-up-normal', '--sa-close', '--sa-char', '--sa-refresh', '--sa-frozen']);

/**
 * The 乌萨斯齐心团 shop variables of a theme pack, or null when the pack lacks a sprite the look needs.
 * @param {import('./prefab/view.js').Pack} pack
 * @returns {string[] | null}
 */
export function ironShopVars(pack) {
  const doc = pack?.doc;
  if (!doc?.prefabs) return null;
  /** @type {Record<string, string>} */
  const urls = {};
  for (const [k, [prefab, path]] of Object.entries(IRON_NODES)) {
    const img = findPath(doc.prefabs[prefab], path)?.image;
    const u = img ? pack.sprite(img.sprite, img.file || null) : '';
    if (u) urls[k] = u;
  }
  // the portrait's soft mask (root_char SoftMask: mask_char, red channel)
  const softMask = /** @type {{ softMask?: { sprite?: string } } | undefined} */ (findPath(doc.prefabs['shop/autochess_shop_card_item'], 'root/panel_main/btn_card/group_char/root_char'))?.softMask;
  const maskUrl = typeof softMask?.sprite === 'string' ? pack.sprite(softMask.sprite.replace(/^.*\/|\.webp$/g, ''), softMask.sprite) : '';
  if (maskUrl) urls['--sa-card-mask'] = maskUrl;
  const hubs = /** @type {Record<string, [string, string][]> | undefined} */ (/** @type {{ hubs?: unknown }} */ (doc).hubs);
  for (const [k, [hub, name]] of Object.entries(IRON_HUBS)) {
    const hit = Array.isArray(hubs?.[hub]) ? hubs[hub].find((e) => e?.[0] === name) : null;
    const u = hit ? pack.sprite(name, hit[1]) : '';
    if (u) urls[k] = u;
  }
  if (IRON_NEEDS.some((k) => !urls[k])) return null;
  const vars = Object.entries(urls).map(([k, u]) => `${k}:url("${u}")`);
  const colors = /** @type {Record<string, unknown> | undefined} */ (/** @type {{ colors?: unknown }} */ (doc).colors);
  for (const [k, field] of Object.entries(IRON_COLORS)) {
    const c = colors?.[field];
    if (typeof c === 'string' && /^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/.test(c)) vars.push(`${k}:${c}`);
  }
  for (const [k, [prefab, path, kind]] of Object.entries(IRON_NODE_COLORS)) {
    const n = /** @type {{ image?: { color?: unknown }, text?: { color?: unknown } } | undefined} */ (findPath(doc.prefabs[prefab], path));
    const c = kind === 'text' ? n?.text?.color : n?.image?.color;
    if (typeof c === 'string' && /^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/.test(c)) vars.push(`${k}:${c}`);
  }
  return vars;
}

/** A node under a prefab root by its path of names. @param {import('./prefab/layout.js').PNode | undefined} root @param {string} path */
function findPath(root, path) {
  let n = root;
  for (const name of path.split('/')) n = n?.children?.find((c) => c.name === name);
  return n;
}

/** @type {{ m: unknown, l: unknown, p: unknown, v: { cls: string, style: string } | null }} */
let cache = { m: null, l: null, p: null, v: null };

/**
 * { cls, style } of the shop bar: `has-shop-art` and the sprite variables, or nothing when the manifest lacks them.
 * @param {import('./prefab/view.js').Pack | null} [pack] the match's official UI theme (乌萨斯齐心团), or null
 */
export function shopArt(pack = null) {
  const m = data.get('assets');
  const l = data.get('local');
  if (cache.m === m && cache.l === l && cache.p === pack && cache.v) return cache.v;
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
  // the frames, the close box and the buttons carry the look: without them stay on upstream's CSS
  const ok = !!((themed('shopCard/frame_lv1') || uiUrl(m, 'shopCard/frame_lv1')) && (themed('shopPanel/bg_close') || uiUrl(m, 'shopPanel/bg_close'))
    && (themed('shopPanel/refresh_bg_normal') || uiUrl(m, 'shopPanel/refresh_bg_normal')));
  // the theme's sprites over the default ones (same variables), and its own
  const iron = ok && pack ? ironShopVars(pack) : null;
  if (iron) vars.push(...iron);
  const v = ok ? { cls: `has-shop-art${cost ? ' has-shop-cost' : ''}${theme || iron ? ' has-shop-theme' : ''}${iron ? ' has-shop-iron' : ''}`, style: vars.join(';') } : { cls: '', style: '' };
  cache = { m, l, p: pack, v };
  return v;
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
