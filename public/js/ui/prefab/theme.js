// The official 卫戍协议 UI themes this server draws from their own prefabs (ui/prefab/view.js): 乌萨斯齐心团
// (`ac_n_iron`) only — maintainer decision 2026-11-15: taken in, a free choice, 规程 only, the official look; the default
// look (`ac_n_initial`) stays our hand-made HUD and the paid 可露希尔 theme is never drawn. No theme-pack import, no
// IndexedDB, no hand-made themes (upstream's shared/uiTheme.js / ui/uiTheme.js are left out): a theme is a group of the
// local-client extract (tools/local-extract/autochess_themes.py → data/local-assets.json `themes/<id>`), its
// prefabs.json read once.
//
// Pure: no DOM, no store (the tests import it).
//
//   OFFICIAL_THEMES          id → { group, seasons } (the theme's colours are its prefabs.json `colors`)
//   matchTheme(id, season)   the theme a match of that season wears for the setting `uiTheme`, or null
//   themeAssetUrl(entry)     an extract entry's URL (data/local-assets.json `{ path }`), or ''
//   themeServed(id, groups)  whether a manifest serves that official theme (its group's prefabs.json)
//   recheckTheme(id, groups) the setting after the settings' 主题 tab read the manifest again ('' + broken when not served)
//   canWearTheme(id, groups) whether a card press may wear that setting
//   DRAWN_PREFABS            the prefabs this server draws, and where (docs/rules/ui.md 「우르수스 단결단 테마 HUD」)
//   unknownPrefabFields(doc) what the drawn prefabs carry that the renderer neither draws nor lists with a reason

import { seasonOf } from '../../../../shared/seasons.js';
import { UI_THEME_SEASONS } from '../../../../shared/protocol.js';

/**
 * The themes, by official skin id (activity_table autoChessData.skinDataDict). `seasons`: the seasons whose matches wear
 * it — ac_n_iron is a 规程 skin (its bundle sits under the season's `autochessvariantskin`; got from the season shop
 * 功勋兑换处) and the 盟约 client has no skin system. Its colours (autoChessData.skinColorDataDict) are not repeated here:
 * the extractor writes the theme's row into prefabs.json `colors` (pack.doc.colors).
 */
export const OFFICIAL_THEMES = Object.freeze({
  ac_n_iron: Object.freeze({
    id: 'ac_n_iron',
    group: 'themes/ac_n_iron',
    seasons: UI_THEME_SEASONS.ac_n_iron, // (the server's list for g.theme, shared/protocol.js)
  }),
});

/** The setting `uiTheme`'s values: '' (the default look) or an official theme id. */
export const THEME_IDS = Object.freeze(['', ...Object.keys(OFFICIAL_THEMES)]);

/**
 * The theme a match wears: the chosen one when it belongs to the match's season, else null (the default look).
 * @param {string|null|undefined} themeId settings.uiTheme @param {string|null|undefined} season the room's season
 */
export function matchTheme(themeId, season) {
  const theme = typeof themeId === 'string' && Object.hasOwn(OFFICIAL_THEMES, themeId) ? OFFICIAL_THEMES[/** @type {keyof typeof OFFICIAL_THEMES} */ (themeId)] : null;
  return theme && theme.seasons.includes(seasonOf(season)) ? theme : null;
}

/**
 * An extract entry's URL: its `path` when it is a local-asset path, else ''.
 * @param {{ path?: unknown }|null|undefined} entry data/local-assets.json `{ path }`
 */
export function themeAssetUrl(entry) {
  const path = entry && typeof entry === 'object' ? entry.path : null;
  if (typeof path !== 'string' || !path.startsWith('/assets/') || path.includes('..') || /["'\\()\s]/.test(path)) return '';
  return path;
}

/**
 * Whether a manifest serves an official theme: its group lists a prefabs.json with a local-asset path.
 * @param {string} themeId @param {Record<string, Record<string, { path?: unknown }>>|null|undefined} groups data/local-assets.json `groups`
 */
export function themeServed(themeId, groups) {
  const theme = Object.hasOwn(OFFICIAL_THEMES, themeId) ? OFFICIAL_THEMES[/** @type {keyof typeof OFFICIAL_THEMES} */ (themeId)] : null;
  return !!theme && !!themeAssetUrl(groups?.[theme.group]?.['prefabs.json']);
}

/**
 * The setting `uiTheme` after the art manifest is read again (the settings' 主题 tab, each time it opens — upstream
 * `f2fea2d80` prepareTheme recheck): a worn official theme whose group the manifest no longer serves falls back to ''
 * (the default look) and is reported broken. `groups` null (the re-read failed) keeps what is in effect.
 * @param {string} uiTheme @param {Record<string, Record<string, { path?: unknown }>>|null|undefined} groups
 * @returns {{ uiTheme: string, broken: boolean }}
 */
export function recheckTheme(uiTheme, groups) {
  if (!uiTheme || groups == null || themeServed(uiTheme, groups)) return { uiTheme, broken: false };
  return { uiTheme: '', broken: true };
}

/**
 * A press on a theme card: whether it may wear that setting — the default always; an official theme only while the
 * manifest serves it (upstream prepareTheme: a group not served is not worn). `groups` null (not read yet) lets it.
 * @param {string} setting @param {Record<string, Record<string, { path?: unknown }>>|null|undefined} groups
 */
export function canWearTheme(setting, groups) {
  return !setting || groups == null || themeServed(setting, groups);
}

/** The prefabs this server draws (prefabs.json keys) — the field check below walks these. The HUD ones through
 * ui/prefab/view.js; the two shop ones through css/shop-art.css, which ui/shopArt.js hands their nodes' sprites. */
export const DRAWN_PREFABS = Object.freeze([
  'group_hud', 'panel_countdown', 'panel_countdown_effect_choose', 'panel_prep_ready',
  'banner/round_start', 'banner/round_result', 'banner/help_battle', 'banner/effect_choose_self_select',
  'bondicon/bond_icon_view_item', 'shop/panel_shop_main', 'shop/autochess_shop_card_item',
]);

/**
 * Every field the drawn prefabs may carry: `true` = drawn (ui/prefab/layout.js, anim.js, view.js, player.js), a string =
 * read but not drawn, and why. The extractor (tools/local-extract/autochess_themes.py) adds fields as it learns them; a
 * field this table lacks stops the check (unknownPrefabFields) instead of being skipped in silence.
 */
export const PREFAB_FIELDS = Object.freeze({
  node: Object.freeze({
    name: true, id: true, rect: true, children: true, active: true, alpha: true, scale: true, rot: true, image: true, text: true,
    mask: true, layout: true, fit: true, element: true, slider: true, status: true, scripts: true, tweens: true, autoClip: true,
    // pos: a plain Transform's local position from its parent's pivot (no RectTransform — only a particle system has one,
    // the countdown's light): ui/prefab/particles.js places the system there
    pos: true,
    fx: 'a ParticleSystem (the effect extractor\'s record and its texture): drawn by ui/prefab/particles.js — the drawn prefabs\' holders through view.js (the round start\'s sparks), the shop\'s where shopArt.js asks (the card\'s same-chess light, the special refresh); a system it cannot draw yet is skipped with its reason',
    uiParticle: 'the UIParticle that draws its own and its children\'s ParticleSystems (`fx`): ui/prefab/particles.js particleHolder',
    clips: 'the Animation component\'s clip list: what plays comes from the status drivers, the controllers\' clip fields and autoClip',
    colorGroup: 'a button\'s press / hover colour group: our button\'s own :hover / :active styles stand in',
    softMask: 'the shop card portrait\'s soft mask (root_char): css/shop-art.css draws it as the portrait\'s mask (ui/shopArt.js --sa-card-mask)',
    softMaskable: 'the portrait under that soft mask: the same CSS mask',
    atlas: 'the shop card portrait\'s atlas image, its sprite set at run time: our card draws the operator\'s portrait',
    listOf: 'a list holder\'s item prefab (the shop slots, the card\'s bond rows): our shop builds its own cards and rows',
    raw: 'a RawImage: the upgrade box\'s level-up matte is drawn by ui/shopArt.js ironLevelUp (its material\'s base texture as a scrolled mask); the card\'s same-chess glow (state_fx_triple) is not drawn yet',
    matAnim: 'a RawImage\'s material animation wrapper: its slots are the clip\'s mat.* props, which ui/shopArt.js ironLevelUp reads from the clip (the wrapper\'s own values only as the start)',
  }),
  rect: Object.freeze({ anchors: true, pivot: true, sizeDelta: true, anchoredPosition: true }),
  image: Object.freeze({
    type: true, color: true, sprite: true, file: true, w: true, h: true, slice: true, fillCenter: true, preserve: true, material: true,
    fillAmount: true, fillMethod: true, fillOrigin: true, clockwise: true, external: true, ppu: true,
    from: 'the bundle a borrowed sprite came from: the extractor copied it to `file`',
  }),
  material: Object.freeze({ name: true, blend: true, fx: true, rgbCtrl: true, tint: true, base: true, mask: true, tile: true, speed: true, maskTile: true,
    offset: 'the base texture\'s offset: drawn only on the level-up matte (ui/shopArt.js ironLevelUp), whose clip moves it',
    dd: 'the double-dissolve shader\'s controls (the Image colour as thresholds, the tint as colour): drawn only on the level-up light (ui/shopArt.js ironLevelUp — the default theme\'s outline); ui/prefab/view.js leaves dissolves out' }),
  raw: Object.freeze({ tex: true, color: true, material: true, uv: 'a RawImage\'s UV rect: no drawn RawImage has one' }),
  text: Object.freeze({
    text: true, textId: true, font: true, fontSize: true, color: true, align: true, style: true, bestFit: true, minSize: true, maxSize: true,
    rich: 'rich text off: our text layer draws plain text anyway',
    vov: 'vertical overflow allowed: our text layer never clips',
  }),
  mask: Object.freeze({ rect: true, soft: true, pad: true }),
  layout: Object.freeze({
    axis: true, align: true, spacing: true, control: true, expand: true, pad: true, reverse: true,
    scale: 'child scale counted in the layout: the check below holds every such child at scale 1, where it changes nothing',
  }),
  element: Object.freeze({ ignore: true, min: true, pref: true, flex: true, max: true }),
  slider: Object.freeze({ dir: true, min: true, max: true, value: true, fill: true, handle: true }),
  script: Object.freeze({ script: true, refs: true, anims: true }),
  statusop: Object.freeze({ t: true, node: true, on: true, anim: true, fast: true, show: true, alpha: true }),
  tween: Object.freeze({ kind: true, from: true, to: true, dur: true, ease: true, loop: true, loopType: true, auto: true, delay: true }),
  clip: Object.freeze({ len: true, wrap: true, curves: true }),
  prop: Object.freeze({
    alpha: true, active: true, ax: true, ay: true, sw: true, sh: true, scale: true, rot: true, euler: true, rz: true,
    'img.r': true, 'img.g': true, 'img.b': true, 'img.a': true, 'txt.r': true, 'txt.g': true, 'txt.b': true, 'txt.a': true,
    'raw.r': true, 'raw.g': true, 'raw.b': true, 'raw.a': true, maxw: true,
    'mat.float1': true, 'mat.texture1.offset.y': true,
  }),
});

/**
 * What the drawn prefabs (DRAWN_PREFABS) and the clips they play carry beyond PREFAB_FIELDS: `kind.field @ path` lines,
 * empty when the renderer knows every field. Also a layout group with `scale` over a child that is not at scale 1.
 * @param {import('./layout.js').PDoc|null|undefined} doc prefabs.json @param {readonly string[]} [names]
 * @returns {string[]}
 */
export function unknownPrefabFields(doc, names = DRAWN_PREFABS) {
  const out = [];
  const clipNames = new Set();
  /** @param {string} kind @param {unknown} obj @param {string} at */
  const keys = (kind, obj, at) => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
    const known = /** @type {Record<string, Record<string, unknown>>} */ (PREFAB_FIELDS)[kind];
    for (const k of Object.keys(obj)) if (!known || !Object.hasOwn(known, k)) out.push(`${kind}.${k} @ ${at}`);
  };
  for (const name of names) {
    const root = doc?.prefabs?.[name];
    if (!root) continue;
    (function walk(/** @type {import('./layout.js').PNode} */ n, /** @type {string} */ path) {
      const at = `${path}/${n?.name}`;
      keys('node', n, at);
      keys('rect', n.rect, at);
      keys('image', n.image, at);
      keys('material', n.image?.material, at);
      keys('raw', n.raw, at);
      keys('material', /** @type {{ material?: unknown } | undefined} */ (n.raw)?.material, at);
      keys('text', n.text, at);
      keys('mask', n.mask, at);
      keys('layout', n.layout, at);
      keys('element', n.element, at);
      keys('slider', n.slider, at);
      for (const s of n.scripts || []) {
        keys('script', s, at);
        for (const a of Object.values(s?.anims || {})) if (a?.clip) clipNames.add(a.clip);
      }
      for (const e of n.status || []) for (const op of e?.ops || []) {
        keys('statusop', op, at);
        if (op?.anim?.clip) clipNames.add(op.anim.clip);
      }
      for (const tw of n.tweens || []) keys('tween', tw, at);
      if (n.autoClip) clipNames.add(n.autoClip);
      if (n.layout?.scale && (n.layout.scale[0] || n.layout.scale[1])) {
        for (const c of n.children || []) {
          if (Array.isArray(c.scale) && (Number(c.scale[0]) !== 1 || Number(c.scale[1]) !== 1)) out.push(`layout.scale over a scaled child @ ${at}/${c.name}`);
        }
      }
      for (const c of n.children || []) walk(c, at);
    })(root, name);
  }
  for (const c of clipNames) {
    const clip = doc?.clips?.[c];
    if (!clip) { out.push(`clip ${c} missing`); continue; }
    keys('clip', clip, `clip ${c}`);
    for (const curve of clip.curves || []) {
      if (!Object.hasOwn(PREFAB_FIELDS.prop, curve?.[1])) out.push(`prop.${curve?.[1]} @ clip ${c}/${curve?.[0]}`);
    }
  }
  return out;
}

/**
 * One sprite slot of a theme pack's skin_config (prefabs.json `slots`): its picture ('' on a text slot) and its text colour (count slots).
 * @param {import('./view.js').Pack|null|undefined} pack @param {string} slot @returns {{ url: string, color: string|null }|null} null when the pack has no such slot
 */
export function packSlot(pack, slot) {
  const e = /** @type {{ slots?: Record<string, { sprite?: string, color?: string }> }|undefined} */ (/** @type {unknown} */ (pack?.doc))?.slots?.[slot];
  if (!pack || !e) return null;
  const file = typeof e.sprite === 'string' ? e.sprite : '';
  const url = file ? pack.sprite(file.replace(/^.*\/|\.webp$/g, ''), file) : '';
  return { url, color: typeof e.color === 'string' ? e.color : null };
}
