// Official theme prefabs drawn in the DOM. ui/prefab/layout.js lays a prefab out in its own units; one unit is drawn
// as 0.01rem times `scale` (1rem is 1/19.2 of a 16:9 width, ui-size; the official canvas is ~1334 units wide, so the
// official size is scale 1.44 — css/prefab-theme.css). Each node is a box nested in its parent's box (alpha,
// local scale / z rotation and RectMask2D clips reach the children, as in Unity); its Image or Text is a separate
// layer under the children, so a graphic's colour alpha stays its own.
//
// Images: simple (stretched, or contained with preserveAspect), sliced (border-image, fillCenter), tiled, filled
// (horizontal / vertical clip, radial with a conic mask); a white or coloured sprite under a colour is tinted through its
// own alpha mask (multiply), a sprite-less Image is a flat colour quad, an external (material) sprite is left out.
// Texts: TextAnchor 0–8, best fit inside the rect, the official font names on our faces, the pack's bitmap number
// fonts glyph by glyph. Particle holders are not drawn. Looping tweens (alpha, rotation, anchored position, size)
// become CSS animations, which stop under prefers-reduced-motion and the 主题动画 setting.
// Hand-ported from upstream v0.4.0 (thin: the official themes this server lists in ui/prefab/theme.js, read from the local
// extract; no imported packs, no SkeletonGraphic — 乌萨斯齐心团 has none). docs/rules/ui.md 「우르수스 단결단 테마 HUD」.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from '../../../vendor/hooks.module.js';
import { html } from '../components.js';
import { OFFICIAL_THEMES, themeAssetUrl, unknownPrefabFields } from './theme.js';
import { layoutPrefab, applySliders } from './layout.js';
import { createPose, applyStatuses, clipPose, resolvePath } from './anim.js';
import { parseHex, mixColor } from './color.js';
import { runClips } from './player.js';
import { particleHolder, ParticleHolder } from './particles.js';

/**
 * @typedef {import('./layout.js').PNode} PNode
 * @typedef {import('./layout.js').PImage} PImage
 * @typedef {import('./layout.js').PMaterial} PMaterial
 * @typedef {import('./layout.js').PDoc} PDoc
 * @typedef {import('./layout.js').Box} Box
 * @typedef {import('./anim.js').Pose} Pose
 * @typedef {import('./player.js').DrawnRef} DrawnRef
 * @typedef {{ r?: number, g?: number, b?: number, a?: number }} ColorOver
 * @typedef {{ url: string, w: number, h: number, glyphs: Map<number, import('./layout.js').PGlyph>, lineH: number }} BitmapFont
 * @typedef {{ group: string, doc: PDoc, fonts: Record<string, BitmapFont>, sprite: (name: string|null|undefined, file?: string|null) => string,
 *   texture: (name: string|null|undefined) => string }} Pack
 * @typedef {Record<string, Record<string, { path?: string }>>} Groups  data/local-assets.json `groups`
 */

// Official dynamic fonts (DynFontLoader._fontName) → our faces, as docs/rules/ui.md 「HUD 숫자 글꼴」 maps them (maintainer
// decision 2026-11-11 / 11-13): Medium → Lexend Exa 500 at −0.06 em, Bold → Lexend Exa 700, Normal → Novecento Wide, the
// CJK ones → the page's CJK faces. [family in CSS, weight, letter-spacing, family a canvas can measure with]
const CJK = "'Noto Sans SC', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Source Han Sans SC', sans-serif";
/** @type {Readonly<Record<string, [string, number, string|undefined, string]>>} */
const FONT_FACES = Object.freeze({
  'Novecentowide-Normal': ["'Novecento Wide', 'Bender', var(--font-cjk)", 400, undefined, "'Novecento Wide', " + CJK],
  'Novecentowide-Medium': ['var(--font-num)', 500, '-.06em', "'Lexend Exa', " + CJK],
  'Novecentowide-Bold': ["'Lexend Exa', var(--font-num)", 700, '-.06em', "'Lexend Exa', " + CJK],
  'NotoSansHans-Medium': ['var(--font-cjk)', 500, undefined, CJK],
  'SourceHanSansCN-Bold': ['var(--font-cjk)', 700, undefined, CJK],
  'SourceHanSansCN-Heavy': ['var(--font-cjk)', 900, undefined, CJK],
});

/** [CSS family, weight, letter-spacing, measurable family] of an official font name. @param {string|null|undefined} name */
export function fontFace(name) {
  return (name && Object.hasOwn(FONT_FACES, name) ? FONT_FACES[name] : null) || /** @type {[string, number, string|undefined, string]} */ (['var(--font-cjk)', 500, undefined, CJK]);
}

// DOTween's Ease ids (the client's tween components store them) as CSS timing functions; [추정·엔진] that enum.
const EASE = Object.freeze({
  1: 'linear',
  2: 'cubic-bezier(.12,0,.39,0)', 3: 'cubic-bezier(.61,1,.88,1)', 4: 'cubic-bezier(.37,0,.63,1)',
  5: 'cubic-bezier(.11,0,.5,0)', 6: 'cubic-bezier(.5,1,.89,1)', 7: 'cubic-bezier(.45,0,.55,1)',
  8: 'cubic-bezier(.32,0,.67,0)', 9: 'cubic-bezier(.33,1,.68,1)', 10: 'cubic-bezier(.65,0,.35,1)',
});

/** @param {unknown} v @param {number} d */
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
/** Units → rem text. @param {number} u */
const rem = (u) => `${Number((u / 100).toFixed(4))}rem`;
/**
 * Units at a scale: a fixed factor, or the HUD unit (`--pf-k`, installPrefabUnit; 1.5 = .015 rem until it is measured).
 * @param {number} u @param {number|null} [k]
 */
export const scaled = (u, k = null) => (k != null ? rem(u * k) : `calc(${rem(u)} * var(--pf-k, 1.5))`);

export { parseHex, mixColor };

const measureCache = new Map();
let measureCtx = null;

/**
 * Text width in units at the node's font size (canvas 2D; a rough estimate without a canvas, e.g. under node:test).
 * @param {string} text @param {PNode|null|undefined} node @param {Record<string, BitmapFont>|null} [fonts]
 */
export function measureText(text, node, fonts = null) {
  const size = num(node?.text?.fontSize, 14);
  const bitmap = fonts && node?.text?.font ? fonts[node.text.font] : null;
  if (bitmap) {
    let w = 0;
    for (const ch of String(text)) w += num(bitmap.glyphs.get(ch.codePointAt(0))?.advance, size * 0.5);
    return { w, h: bitmap.lineH };
  }
  const [, weight, , family] = fontFace(node?.text?.font);
  const key = `${weight}|${size}|${family}|${text}`;
  const hit = measureCache.get(key);
  if (hit) return hit;
  let w = String(text).length * size * 0.6;
  try {
    if (!measureCtx && typeof document !== 'undefined') measureCtx = document.createElement('canvas').getContext('2d');
    if (measureCtx) {
      measureCtx.font = `${weight} ${size}px ${family}`;
      w = measureCtx.measureText(String(text)).width;
    }
  } catch { /* the estimate stays */ }
  const out = { w, h: size * 1.2 };
  if (measureCache.size > 2000) measureCache.clear();
  measureCache.set(key, out);
  return out;
}

/** @type {Map<string, { doc: PDoc|null, promise: Promise<unknown> }>} */
const packCache = new Map();

/** @param {unknown} d */
const prefabDoc = (d) => (d && typeof d === 'object' && /** @type {PDoc} */ (d).spPrefabs === 1 && /** @type {PDoc} */ (d).prefabs ? /** @type {PDoc} */ (d) : null);

/**
 * The cache entry of a prefabs.json URL, fetched once. A document whose drawn prefabs carry a field the renderer does not
 * know (theme.js unknownPrefabFields: a newer extractor) is still drawn, and the console names the fields.
 * @param {string} url
 */
function packEntry(url) {
  let entry = packCache.get(url);
  if (entry) return entry;
  /** @type {{ doc: PDoc|null, promise: Promise<unknown> }} */
  const fetched = { doc: null, promise: fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null) };
  fetched.promise.then((d) => {
    fetched.doc = prefabDoc(d);
    const unknown = fetched.doc ? unknownPrefabFields(fetched.doc) : [];
    if (unknown.length) console.warn(`prefabs.json ${url}: fields the theme renderer does not know (ui/prefab/theme.js PREFAB_FIELDS)`, unknown);
  });
  entry = fetched;
  packCache.set(url, entry);
  return entry;
}

/**
 * The official theme's prefabs.json URL (data/local-assets.json `themes/<id>`), or null: no theme, a theme this server
 * does not draw, or a server without the extract.
 * @param {Groups|null|undefined} groups  data.get('local').groups
 * @param {string|null|undefined} themeId  the match's theme (ui/prefab/theme.js matchTheme)
 */
export function prefabPackUrl(groups, themeId) {
  const theme = typeof themeId === 'string' && Object.hasOwn(OFFICIAL_THEMES, themeId) ? OFFICIAL_THEMES[/** @type {keyof typeof OFFICIAL_THEMES} */ (themeId)] : null;
  const entry = theme ? groups?.[theme.group]?.['prefabs.json'] : null;
  return entry ? themeAssetUrl(entry) || null : null;
}

/**
 * The HUD unit on the page: one prefab unit is the hand-made HUD's `--ui-u` (css/hud-art.css: the official 1280×720
 * canvas unit, shrunk by 设置「UI 大小」 on large screens), so a theme's pieces and our own keep one scale. CSS cannot
 * divide two lengths into a number, so a probe as wide as 100 such units is watched (a resize, or the UI size setting
 * moving `--ui-k`) and `--pf-k` on <html> is that unit over the 0.01 rem the prefab boxes are laid out in.
 */
let unitProbe = /** @type {HTMLElement|null} */ (null);
export function installPrefabUnit() {
  if (unitProbe || typeof document === 'undefined' || typeof ResizeObserver === 'undefined') return;
  const probe = document.createElement('i');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:fixed;left:-9999px;top:0;height:1px;width:calc(var(--ui-u, .015rem) * 100);visibility:hidden;pointer-events:none';
  document.body.appendChild(probe);
  unitProbe = probe;
  const set = () => {
    const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const k = probe.getBoundingClientRect().width / remPx;
    if (k > 0) document.documentElement.style.setProperty('--pf-k', String(Number(k.toFixed(4))));
  };
  set();
  new ResizeObserver(set).observe(probe);
}

/**
 * The theme's drawn pack, once its prefabs.json is in; null meanwhile and without one.
 * @param {Groups|null|undefined} groups @param {string|null|undefined} themeId
 * @returns {Pack|null}
 */
export function usePrefabPack(groups, themeId) {
  const group = (themeId && Object.hasOwn(OFFICIAL_THEMES, themeId) ? OFFICIAL_THEMES[/** @type {keyof typeof OFFICIAL_THEMES} */ (themeId)].group : '') || '';
  return useGroupPack(groups, prefabPackUrl(groups, themeId) ? group : '');
}

/**
 * The pack of a manifest group's prefabs.json (`themes/<id>`: a whole theme, or a theme read in part — the default
 * theme's shop effects, prefabs.json `part`), once it is in; null meanwhile, for '' and without one.
 * @param {Groups|null|undefined} groups @param {string} group
 * @returns {Pack|null}
 */
export function useGroupPack(groups, group) {
  const entry0 = group ? groups?.[group]?.['prefabs.json'] : null;
  const url = entry0 ? themeAssetUrl(entry0) || null : null;
  const [doc, setDoc] = useState(() => (url && packEntry(url).doc) || null);
  useEffect(() => {
    if (!url) { setDoc(null); return undefined; }
    installPrefabUnit();
    let live = true;
    const entry = packEntry(url);
    if (entry.doc) setDoc(entry.doc);
    else entry.promise.then(() => { if (live) setDoc(entry.doc); });
    return () => { live = false; };
  }, [url]);
  return useMemo(() => (url && doc ? makePack(groups, group, doc) : null), [url, doc, groups, group]);
}

/** @param {Groups|null|undefined} groups @param {string} group @param {PDoc} doc @returns {Pack} */
export function makePack(groups, group, doc) {
  const own = groups?.[group] || null;
  /** An image's file: the extractor's own (same-name sprites, prefabs.json image.file), else sprites/<name>.webp. @param {string|null|undefined} name @param {string|null} [file] */
  const sprite = (name, file = null) => {
    if (!name || !own) return '';
    const entry = (file && own[file]) || own[`sprites/${name}.webp`];
    return entry ? themeAssetUrl(entry) : '';
  };
  /** An effect material's texture (prefabs.json `textures`: sprites/tex_<name>.webp, or the sprite of that name). @param {string|null|undefined} name */
  const texture = (name) => {
    const rec = name ? doc?.textures?.[name] : null;
    const entry = rec?.file && own ? own[rec.file] : null;
    return entry ? themeAssetUrl(entry) : '';
  };
  /** @type {Record<string, BitmapFont>} */
  const fonts = {};
  for (const f of Array.isArray(doc?.fonts) ? doc.fonts : []) {
    if (!f?.name || !Array.isArray(f.glyphs) || !f.glyphs.length || !f.file) continue;
    const entry = own?.[f.file];
    const url = entry ? themeAssetUrl(entry) : '';
    if (!url) continue;
    const glyphs = new Map(f.glyphs.map((g) => [g.char, g]));
    const lineH = Math.max(...f.glyphs.map((g) => Math.abs(num(g.vert?.[3]))));
    fonts[f.name] = { url, w: num(f.w, 1), h: num(f.h, 1), glyphs, lineH };
  }
  return { group, doc, fonts, sprite, texture };
}


/** CSS start angle (0 = up, clockwise) of a Radial360 fill's origin (Image.Origin360: bottom, right, top, left). */
const RADIAL_START = Object.freeze([180, 90, 0, 270]);

/**
 * Inline style of a node's image layer; null when it is not drawn: an external sprite, or a sprite-less Image with a
 * material of its own and no base texture (a shader effect: dissolve, flow, masks — left out; the dissolve's per-pixel
 * threshold of UI-Fx-Common is known, docs/rules/ui.md 「우르수스 단결단 테마 HUD」 상점, but not drawn yet).
 * @param {PImage} img @param {(name: string|null|undefined, file?: string|null) => string} sprite @param {ColorOver|null} [over]  pose colour channels
 * @param {number|null} [fillAmount] @param {((name: string|null|undefined) => string)|null} [texture]  effect material textures
 * @returns {Record<string, string>|null}
 */
export function imageStyle(img, sprite, over = null, fillAmount = null, texture = null) {
  if (!img.sprite && img.material?.base && texture) return effectStyle(img, over, texture);
  const [r, g, b, a] = mixColor(img.color, over);
  const tint = !(r === 255 && g === 255 && b === 255);
  const color = `rgb(${r} ${g} ${b})`;
  /** @type {Record<string, string>} */
  const st = {};
  if (a <= 0) return null;
  if (a < 1) st.opacity = String(Number(a.toFixed(3)));
  if (!img.sprite) {
    if (img.external || img.material) return null;
    st.backgroundColor = color;
    return st;
  }
  if (additiveMaterial(img.material)) st.mixBlendMode = 'screen';
  const url = sprite(img.sprite, img.file);
  if (!url) return null;
  const src = `url("${url}")`;
  const ppu = num(img.ppu, 1) || 1;
  if (img.type === 'sliced' && Array.isArray(img.slice)) {
    const sl = img.slice.map((v) => num(v, 0));
    const widths = sl.map((v) => rem(v / ppu)).join(' ');
    const fill = img.fillCenter === 0 ? '' : ' fill';
    if (tint) {
      st.backgroundColor = color;
      st.WebkitMaskBoxImage = `${src} ${sl.join(' ')}${fill} / ${widths} stretch`;
      st.maskBorder = `${src} ${sl.join(' ')}${fill} / ${widths} stretch`;
    } else {
      st.borderStyle = 'solid';
      st.borderWidth = widths;
      st.borderImage = `${src} ${sl.join(' ')}${fill} / ${widths} stretch`;
    }
    return st;
  }
  const size = img.type === 'tiled' ? `${rem(num(img.w, 0) / ppu)} ${rem(num(img.h, 0) / ppu)}` : img.preserve ? 'contain' : '100% 100%';
  const repeat = img.type === 'tiled' ? 'repeat' : 'no-repeat';
  if (tint) {
    Object.assign(st, {
      backgroundColor: color, backgroundImage: src, backgroundBlendMode: 'multiply', backgroundSize: size, backgroundRepeat: repeat,
      backgroundPosition: 'center', WebkitMaskImage: src, maskImage: src, WebkitMaskSize: size, maskSize: size,
      WebkitMaskRepeat: repeat, maskRepeat: repeat, WebkitMaskPosition: 'center', maskPosition: 'center',
    });
  } else {
    Object.assign(st, { backgroundImage: src, backgroundSize: size, backgroundRepeat: repeat, backgroundPosition: 'center' });
  }
  if (img.type === 'filled') {
    const amount = Math.min(1, Math.max(0, num(fillAmount ?? img.fillAmount, 1)));
    const method = num(img.fillMethod, 0);
    const origin = num(img.fillOrigin, 0);
    if (method === 0) st.clipPath = origin === 1 ? `inset(0 0 0 ${(1 - amount) * 100}%)` : `inset(0 ${(1 - amount) * 100}% 0 0)`;
    else if (method === 1) st.clipPath = origin === 1 ? `inset(0 0 ${(1 - amount) * 100}% 0)` : `inset(${(1 - amount) * 100}% 0 0 0)`;
    else if (method === 4) {
      // Radial360 from its origin, clockwise or not (the countdown ring: origin top, clockwise)
      const deg = Number((amount * 360).toFixed(3));
      const from = RADIAL_START[origin] ?? 0;
      const cone = img.clockwise === 0
        ? `conic-gradient(from ${from}deg, transparent ${Number((360 - deg).toFixed(3))}deg, #000 0)`
        : `conic-gradient(from ${from}deg, #000 ${deg}deg, transparent 0)`;
      st.WebkitMaskImage = st.WebkitMaskImage ? `${st.WebkitMaskImage}, ${cone}` : cone;
      st.maskImage = st.WebkitMaskImage;
      if (tint) {
        st.WebkitMaskComposite = 'source-in';
        st.maskComposite = 'intersect';
        st.WebkitMaskSize = `${size}, 100% 100%`;
        st.maskSize = st.WebkitMaskSize;
        st.WebkitMaskRepeat = `${repeat}, no-repeat`;
        st.maskRepeat = st.WebkitMaskRepeat;
      }
    }
  }
  return st;
}

/** Stop animations. @param {Animation[]} anims */
function cancelAll(anims) {
  for (const a of anims) { try { a.cancel(); } catch { /* gone */ } }
}

/** A status driver entry by name anywhere under the prefab. @param {PNode} root @param {string} name */
function statusEntry(root, name) {
  /** @type {import('./layout.js').PStatus|null} */
  let hit = null;
  (function walk(/** @type {PNode|undefined} */ n) {
    if (hit || !n) return;
    const e = Array.isArray(n.status) ? n.status.find((x) => x?.name === name) : null;
    if (e) { hit = e; return; }
    for (const c of n.children || []) walk(c);
  })(root);
  return /** @type {import('./layout.js').PStatus|null} */ (hit);
}

/**
 * The clips the statuses entered since the last drawing play once (none on the first drawing, `before` null): each
 * entered status's switch clips — a switch shown backwards (t 3 without `show`) in reverse; a fast op is already at its
 * end and plays none. `on`: the clip's root node id, null for the prefab's root. `settled`: the drawn pose is already
 * the clip's end (buildPose applies each status's clips), so the run holds none of its laid-out frames afterwards
 * (ui/prefab/player.js runClips).
 * @param {PNode} prefab @param {string[]|null|undefined} status @param {string[]|null} before
 * @returns {{ clip: string, on: number|null, reverse: boolean, settled: true }[]}
 */
export function enteredClips(prefab, status, before) {
  /** @type {{ clip: string, on: number|null, reverse: boolean, settled: true }[]} */
  const out = [];
  if (!before || !prefab) return out;
  for (const name of status || []) {
    if (before.includes(name)) continue;
    for (const op of statusEntry(prefab, name)?.ops || []) {
      if (!op.anim?.clip || op.fast) continue;
      out.push({ clip: op.anim.clip, on: Number.isInteger(op.anim.on) ? /** @type {number} */ (op.anim.on) : null, reverse: op.t === 3 && !op.show, settled: true });
    }
  }
  return out;
}

/**
 * What a clip run needs on the drawn prefab: node → element, node → what the layout drew, the clips, the id index.
 * Null while still, under reduced motion, or before the first drawing.
 * @param {HTMLElement|null} root @param {Laid|null} laid @param {PNode} prefab @param {Pack|null} pack @param {boolean} still
 */
function playContext(root, laid, prefab, pack, still) {
  if (!laid || !root || still || reducedMotionNow()) return null;
  const idx = nodeIndex(prefab);
  const refs = drawnRefs(laid.box, laid.pose);
  /** @type {Map<number, HTMLElement>} */
  const els = new Map();
  for (const el of root.querySelectorAll('[data-pi]')) els.set(Number(el.getAttribute('data-pi')), /** @type {HTMLElement} */ (el));
  /** @param {PNode} node */
  const elOf = (node) => { const i = idx.get(node); return i == null ? null : els.get(i) || null; };
  const relay = layoutRelay(prefab, laid.box, laid.pose, pack?.fonts || null);
  return {
    refs,
    relay,
    clips: pack?.doc?.clips || {},
    ids: indexIds(prefab),
    // a loop runs only where it shows (an invisible layer's animation cannot go to the compositor); a one-shot clip
    // runs on every drawn layer, since it may be the one that fades a hidden group in
    /** @param {PNode} node */
    elOfShown: (node) => (refs.get(node)?.shown !== false ? elOf(node) : null),
    elOf,
    /** @param {PNode} node */
    refOf: (node) => refs.get(node) || null,
  };
}

/**
 * The drawn prefab laid out again for the clip player (ui/prefab/player.js Relay): its drawn boxes, the boxes after a
 * change to a copy of its pose, and a soft mask's size for a box.
 * @param {PNode} prefab @param {Box} box what was drawn @param {Pose} pose its pose @param {Record<string, BitmapFont>|null} fonts the pack's bitmap fonts
 * @returns {import('./player.js').Relay}
 */
export function layoutRelay(prefab, box, pose, fonts) {
  return {
    base: rectsOf(box),
    boxesAt(apply) {
      const p = copyPose(pose);
      apply(p);
      const opts = { pose: p, measure: (/** @type {string} */ text, /** @type {PNode} */ node) => measureText(text, node, fonts), skip: (/** @type {PNode} */ node) => !!node.fx };
      return rectsOf(layoutPrefab(prefab, opts).box);
    },
    // a soft mask's image is sized to its box (WAAPI takes the prefixed name camel-cased from `webkit`)
    extra: (node, b) => {
      if (!node.mask?.rect || 'overflow' in maskStyle(node.mask, b)) return null;
      const st = maskSizeStyle(node.mask, b);
      return { maskSize: st.maskSize, webkitMaskSize: st.WebkitMaskSize };
    },
  };
}

/** Node → its laid box (relative to the parent's). @param {Box} box @param {Map<PNode, import('./player.js').Rect>} [out] */
function rectsOf(box, out = new Map()) {
  out.set(box.node, { left: box.left, top: box.top, w: box.w, h: box.h });
  for (const c of box.children) rectsOf(c, out);
  return out;
}

/** A pose to change without touching the drawn one: its maps, and the size / position pairs a clip writes into. @param {Pose} pose */
function copyPose(pose) {
  const out = createPose();
  for (const key of /** @type {(keyof Pose)[]} */ (Object.keys(out))) {
    const from = /** @type {Map<PNode, unknown>} */ (pose[key]);
    const into = /** @type {Map<PNode, unknown>} */ (out[key]);
    for (const [n, v] of from) into.set(n, Array.isArray(v) ? [...v] : v);
  }
  return out;
}

/** prefers-reduced-motion right now (no clip playback then). */
function reducedMotionNow() {
  try { return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

/**
 * A sprite-less Image drawn by the official effect shader: its base texture (tiled) × the Image colour × the material
 * tint, cut by the material's alpha mask, blended like light. [추정·엔진] the effect textures are light shapes drawn as a
 * colour through their alpha; dissolves and distortion are left out; the base's UV scroll is added by PNodeView (it
 * needs the box).
 * @param {PImage} img @param {ColorOver|null|undefined} over @param {(name: string|null|undefined) => string} texture
 * @returns {Record<string, string>|null}
 */
export function effectStyle(img, over, texture) {
  const m = img.material || {};
  const base = texture(m.base);
  if (!base) return null;
  const [r, g, b, a] = mixColor(img.color, over);
  const [tr, tg, tb, ta] = parseHex(m.tint || '#FFFFFF');
  const alpha = a * ta;
  if (alpha <= 0) return null;
  const tile = Array.isArray(m.tile) ? m.tile.map((v) => num(v, 1) || 1) : [1, 1];
  const size = `${Number((100 / tile[0]).toFixed(3))}% ${Number((100 / tile[1]).toFixed(3))}%`;
  const mask = m.mask ? texture(m.mask) : '';
  const layers = mask ? `url("${base}"), url("${mask}")` : `url("${base}")`;
  /** @type {Record<string, string>} */
  const st = {
    backgroundColor: `rgb(${Math.round((r * tr) / 255)} ${Math.round((g * tg) / 255)} ${Math.round((b * tb) / 255)})`,
    WebkitMaskImage: layers, maskImage: layers,
    WebkitMaskSize: mask ? `${size}, 100% 100%` : size, maskSize: mask ? `${size}, 100% 100%` : size,
    WebkitMaskRepeat: mask ? 'repeat, no-repeat' : 'repeat', maskRepeat: mask ? 'repeat, no-repeat' : 'repeat',
    mixBlendMode: 'screen',
  };
  if (mask) { st.WebkitMaskComposite = 'source-in'; st.maskComposite = 'intersect'; }
  if (alpha < 1) st.opacity = String(Number(alpha.toFixed(3)));
  return st;
}

/** Additive light: a destination factor of One (the extractor's blend 'add') or an *_add material name. @param {PMaterial|null|undefined} m */
export function additiveMaterial(m) {
  return !!m && (m.blend === 'add' || /(^|_)add(_|$)/i.test(m.name || ''));
}

/**
 * imageStyle plus what a sprite's material changes: additive blending, and `_RgbCtrl` (mat_light_add — the 获得 glow of
 * the round start): the Image colour is the shader's dissolve control, not a tint ([추정·엔진] green is how much shows,
 * drawn in the material's tint colour).
 * @param {PImage} img @param {(name: string|null|undefined, file?: string|null) => string} sprite @param {ColorOver|null} [over]
 * @param {number|null} [fillAmount] @param {((name: string|null|undefined) => string)|null} [texture]
 */
export function effectImageStyle(img, sprite, over = null, fillAmount = null, texture = null) {
  const m = img.material;
  if (!img.sprite || !m?.rgbCtrl) return imageStyle(img, sprite, over, fillAmount, texture);
  const [, g, , a] = mixColor(img.color, over);
  const st = imageStyle({ ...img, color: m.tint || '#FFFFFF' }, sprite, { a: Math.max(0, Math.min(1, a * (g / 255))) }, fillAmount, texture);
  if (st && additiveMaterial(m)) st.mixBlendMode = 'screen';
  return st;
}

/**
 * The base texture's UV scroll (units / s along u and v) as a mask-position loop on the box.
 * @param {PMaterial|null|undefined} m @param {{ w: number, h: number }|null|undefined} box
 */
export function effectScroll(m, box) {
  const speed = Array.isArray(m?.speed) ? m.speed.map((v) => num(v, 0)) : null;
  if (!m || !speed || (!speed[0] && !speed[1]) || !box || !(box.w > 0) || !(box.h > 0)) return null;
  const tile = Array.isArray(m.tile) ? m.tile.map((v) => num(v, 1) || 1) : [1, 1];
  const tw = box.w / tile[0];
  const th = box.h / tile[1];
  const T = 1 / Math.max(Math.abs(speed[0]), Math.abs(speed[1]));
  const dx = -speed[0] * T * tw;
  const dy = speed[1] * T * th;
  const rest = m.mask ? ', 0 0' : '';
  const name = `pf-uv_${tok(dx)}_${tok(dy)}_${m.mask ? 'm' : 'n'}`;
  const body = `from { -webkit-mask-position: 0 0${rest}; mask-position: 0 0${rest}; } to { -webkit-mask-position: ${rem(dx)} ${rem(dy)}${rest}; mask-position: ${rem(dx)} ${rem(dy)}${rest}; }`;
  return { name, body, animation: `${name} ${Number(T.toFixed(3))}s linear infinite` };
}

/** @type {Set<string>} */
const keyframesDone = new Set();
/** @type {CSSStyleSheet|null} */
let keyframesSheet = null;

/**
 * One @keyframes rule with literal values, added once to a shared sheet. Literal keyframes (not var()) let the browser
 * run an opacity / transform animation without a style recalculation every frame.
 * @param {string} name @param {string} body
 */
function ensureKeyframes(name, body) {
  if (keyframesDone.has(name)) return;
  keyframesDone.add(name);
  try {
    if (typeof document === 'undefined') return;
    if (!keyframesSheet) {
      const el = document.createElement('style');
      el.id = 'pf-keyframes';
      document.head.appendChild(el);
      keyframesSheet = el.sheet;
    }
    keyframesSheet?.insertRule(`@keyframes ${name} { ${body} }`, keyframesSheet.cssRules.length);
  } catch { /* an unsupported property: the layer stays still */ }
}

/** A number as a keyframes-name token. @param {number} n */
const tok = (n) => String(Number(Number(n).toFixed(3))).replace('-', 'm').replace('.', 'p');

/**
 * CSS animation for a node's looping tweens (the first of each kind): opacity, or the individual translate / rotate /
 * scale properties, which compose with the node's static transform.
 * @param {import('./layout.js').PTween[]|undefined} tweens @param {Box} box
 * @returns {{ animation: string, keyframes: [string, string][] } | null}
 */
export function tweenStyle(tweens, box) {
  if (!Array.isArray(tweens) || !tweens.length) return null;
  const anims = [];
  /** @type {[string, string][]} */
  const keyframes = [];
  const seen = new Set();
  for (const tw of tweens) {
    if (!tw || !tw.auto || seen.has(tw.kind)) continue;
    const dur = Math.max(0.05, num(tw.dur, 1));
    const iter = num(tw.loop, 0) < 0 ? 'infinite' : String(Math.max(1, num(tw.loop, 1)));
    const dir = num(tw.loopType, 0) === 1 ? 'alternate' : 'normal';
    const ease = EASE[/** @type {keyof typeof EASE} */ (num(tw.ease, 0))] || 'ease-in-out';
    const delay = num(tw.delay, 0) ? ` ${num(tw.delay, 0)}s` : ' 0s';
    const from = Array.isArray(tw.from) ? tw.from : null;
    const to = Array.isArray(tw.to) ? tw.to : null;
    let name;
    let body;
    if (tw.kind === 'alpha') {
      const a = num(tw.from, 1);
      const b = num(tw.to, 1);
      name = `pf-a_${tok(a)}_${tok(b)}`;
      body = `from { opacity: ${a}; } to { opacity: ${b}; }`;
    } else if (tw.kind === 'rot' && from) {
      const a = -num(from[2], 0);
      const b = -num(to?.[2], 0);
      name = `pf-r_${tok(a)}_${tok(b)}`;
      body = `from { rotate: ${a}deg; } to { rotate: ${b}deg; }`;
    } else if (tw.kind === 'pos' && from) {
      const at = box?.node?.rect?.anchoredPosition || [0, 0];
      const x0 = num(from[0], 0) - num(at[0], 0);
      const y0 = -(num(from[1], 0) - num(at[1], 0));
      const x1 = num(to?.[0], 0) - num(at[0], 0);
      const y1 = -(num(to?.[1], 0) - num(at[1], 0));
      name = `pf-t_${tok(x0)}_${tok(y0)}_${tok(x1)}_${tok(y1)}`;
      body = `from { translate: ${rem(x0)} ${rem(y0)}; } to { translate: ${rem(x1)} ${rem(y1)}; }`;
    } else if (tw.kind === 'size' && from && box?.w > 0 && box?.h > 0) {
      // [추정·엔진] drawn as a scale of the box (the width tween of an arrow strip): no relayout every frame
      const sx0 = num(from[0], 0) / box.w;
      const sy0 = num(from[1], 0) / box.h;
      const sx1 = num(to?.[0], 0) / box.w;
      const sy1 = num(to?.[1], 0) / box.h;
      name = `pf-s_${tok(sx0)}_${tok(sy0)}_${tok(sx1)}_${tok(sy1)}`;
      body = `from { scale: ${sx0} ${sy0}; } to { scale: ${sx1} ${sy1}; }`;
    } else {
      continue;
    }
    seen.add(tw.kind);
    keyframes.push([name, body]);
    anims.push(`${name} ${dur}s ${ease}${delay} ${iter} ${dir} both`);
  }
  if (!anims.length) return null;
  return { animation: anims.join(', '), keyframes };
}

/** Bitmap-font text: one sprite per glyph. @param {{ text: string, font: BitmapFont, align: number }} props */
function BitmapText({ text, font, align }) {
  const chars = [...String(text)];
  const row = Math.floor(align / 3);
  const col = align % 3;
  return html`<span class="pf__btext" style=${{
    justifyContent: col === 0 ? 'flex-start' : col === 2 ? 'flex-end' : 'center',
    alignItems: row === 0 ? 'flex-start' : row === 2 ? 'flex-end' : 'center',
  }}>${chars.map((ch, i) => {
    const g = font.glyphs.get(/** @type {number} */ (ch.codePointAt(0)));
    if (!g) return html`<span key=${i} class="pf__glyph" style=${{ width: rem(font.lineH * 0.5) }}></span>`;
    const [ux, uy, uw, uh] = g.uv;
    const gw = Math.abs(num(g.vert?.[2], 0));
    const gh = Math.abs(num(g.vert?.[3], 0));
    // uv is from the texture's bottom-left; the glyph quad is gw × gh units, the whole texture (1/uw) × (1/uh) quads
    const tw = uw ? gw / uw : gw;
    const th = uh ? gh / uh : gh;
    return html`<span key=${i} class="pf__glyph" style=${{
      width: rem(num(g.advance, gw)), height: rem(gh),
      backgroundImage: `url("${font.url}")`,
      backgroundSize: `${rem(tw)} ${rem(th)}`,
      backgroundPosition: `${rem(-ux * tw)} ${rem(-(1 - uy - uh) * th)}`,
    }}></span>`;
  })}</span>`;
}

/**
 * A RectMask2D's clip: the box (overflow hidden), or, with padding or softness, a mask image over the padded rect whose
 * edges fade over the softness — outside the image nothing shows (no-repeat), so the padded rect clips as Unity's does.
 * Each softened edge is its own ramp of fixed length, the ramps multiplied (intersect), so the image does not change
 * with the box: a clip that resizes the mask moves only its size (maskSizeStyle).
 * @param {import('./layout.js').PMask} mask @param {{ w: number, h: number }} box @returns {Record<string, string>}
 */
export function maskStyle(mask, box) {
  const pad = Array.isArray(mask.pad) ? mask.pad.map((v) => num(v, 0)) : [0, 0, 0, 0];
  const soft = Array.isArray(mask.soft) ? mask.soft.map((v) => Math.max(0, num(v, 0))) : [0, 0];
  if (!(box.w > 0 && box.h > 0) || (!pad.some(Boolean) && !soft[0] && !soft[1])) return { overflow: 'hidden' };
  const [pl, , , pt] = pad;
  const ramp = (/** @type {number} */ deg, /** @type {number} */ len) => `linear-gradient(${deg}deg, transparent, #000 ${rem(len)})`;
  const layers = [];
  if (soft[0]) layers.push(ramp(90, soft[0]), ramp(270, soft[0]));
  if (soft[1]) layers.push(ramp(180, soft[1]), ramp(0, soft[1]));
  if (!layers.length) layers.push('linear-gradient(#000, #000)');
  const each = (/** @type {string} */ v) => layers.map(() => v).join(', ');
  const at = each(`${rem(pl)} ${rem(pt)}`);
  return {
    WebkitMaskImage: layers.join(', '), maskImage: layers.join(', '),
    ...maskSizeStyle(mask, box, layers.length),
    WebkitMaskPosition: at, maskPosition: at,
    WebkitMaskRepeat: each('no-repeat'), maskRepeat: each('no-repeat'),
    WebkitMaskComposite: each('source-in'), maskComposite: each('intersect'),
  };
}

/**
 * The part of a soft mask's style that follows its box: the padded rect's size, once per mask layer.
 * @param {import('./layout.js').PMask} mask @param {{ w: number, h: number }} box @param {number} [layers]
 * @returns {Record<string, string>}
 */
export function maskSizeStyle(mask, box, layers = 0) {
  const pad = Array.isArray(mask.pad) ? mask.pad.map((v) => num(v, 0)) : [0, 0, 0, 0];
  const soft = Array.isArray(mask.soft) ? mask.soft.map((v) => Math.max(0, num(v, 0))) : [0, 0];
  const n = layers || Math.max(1, (soft[0] ? 2 : 0) + (soft[1] ? 2 : 0));
  // padding [left, bottom, right, top]: positive shrinks the rect, negative grows it
  const w = Math.max(0, box.w - pad[0] - pad[2]);
  const h = Math.max(0, box.h - pad[3] - pad[1]);
  const size = Array.from({ length: n }, () => `${rem(w)} ${rem(h)}`).join(', ');
  return { WebkitMaskSize: size, maskSize: size };
}

/** @param {{ box: Box, pack: Pack, fit: Map<PNode, number>, pose: Pose, idx: Map<PNode, number> }} props */
/** @type {WeakMap<object, WeakMap<PNode, import('./particles.js').ParticleFx | null>>} */
const HOLDERS = new WeakMap();
/** Whether a node is a UIParticle holder (the extract's `uiParticle`). @param {PNode|null|undefined} n */
const isHolder = (n) => !!(/** @type {{ uiParticle?: unknown } | null | undefined} */ (n)?.uiParticle);

/**
 * A UIParticle holder's particles in a pack (ui/prefab/particles.js particleHolder, in prefab units — the stage scales
 * them), built once per pack and node; null when it draws nothing.
 * @param {Pack|null} pack @param {PNode} node
 */
export function holderParticles(pack, node) {
  if (!pack || !isHolder(node)) return null;
  let byNode = HOLDERS.get(pack);
  if (!byNode) { byNode = new WeakMap(); HOLDERS.set(pack, byNode); }
  if (!byNode.has(node)) {
    byNode.set(node, particleHolder(pack, /** @type {import('./particles.js').PsNode} */ (/** @type {unknown} */ (node)), { len: rem }));
  }
  return byNode.get(node) || null;
}

/**
 * When once-played clips (the `play` requests, or an entered status's, enteredClips) start each UIParticle holder they switch: ms from the play (its rate and delay taken) of the
 * first key of the holder's m_IsActive step curve that turns it on — the key's own time, as a 60 fps sample would start it
 * a frame late; its systems play on awake (the round start's `panel_sources/ui_particle` at 0.83 s of
 * iron_round_start_in). False for a holder a played clip switches off without turning it on (the out clip: its
 * particles do not play again). A holder no played clip switches plays from the drawing.
 * @param {PNode} prefab @param {Record<string, import('./layout.js').PClip>} clips
 * @param {{ clip: string, on?: number|null, reverse?: boolean, delay?: number, rate?: number }[]|null|undefined} play
 * @returns {Map<PNode, number|false>}
 */
export function particleStarts(prefab, clips, play) {
  /** @type {Map<PNode, number|false>} */
  const out = new Map();
  if (!prefab || !play?.length) return out;
  const ids = indexIds(prefab);
  for (const p of play) {
    const clip = clips?.[p?.clip];
    if (!clip || p.reverse) continue;
    const on = (Number.isInteger(p.on) ? ids.get(/** @type {number} */ (p.on)) : null) || prefab;
    for (const [path, prop, keys] of clip.curves || []) {
      if (prop !== 'active' || !Array.isArray(keys)) continue;
      const node = resolvePath(on, String(path));
      if (!node || !isHolder(node) || out.has(node)) continue;
      const first = /** @type {number[][]} */ (keys).find((k) => Number(k[1]) >= 0.5);
      out.set(node, first ? Math.round((Number(first[0]) * 1000) / Math.max(0.1, Number(p.rate) || 1) + (Number(p.delay) || 0)) : false);
    }
  }
  return out;
}

/**
 * The holder starts of a drawing's statuses, carried on as they change: the holders the newly entered statuses' clips
 * switch (particleStarts of enteredClips) take their new start, the others keep theirs — the countdown's light, switched
 * on by ready_continue at 33 ms, is not replayed when the last seconds' colour enters later. On the first drawing
 * (`before` null) nothing is set: its holders play from the drawing. Updates and returns `held`.
 * @param {Map<PNode, number|false>} held @param {PNode} prefab @param {Record<string, import('./layout.js').PClip>} clips
 * @param {string[]|null|undefined} status @param {string[]|null} before
 */
export function carryStarts(held, prefab, clips, status, before) {
  for (const [n, at] of particleStarts(prefab, clips, enteredClips(prefab, status, before))) held.set(n, at);
  return held;
}

/** The particle holder box over its node's box. */
const HOLDER_STYLE = 'position:absolute;left:0;top:0;pointer-events:none';

/**
 * @param {{ box: Box, pack: Pack, fit: Map<PNode, number>, pose: Pose, idx: Map<PNode, number>,
 *   starts?: Map<PNode, number|false>|null, still?: boolean }} props
 */
function PNodeView({ box, pack, fit, pose, idx, starts = null, still = false }) {
  const n = box.node;
  // a tween under a hidden group (alpha 0: the countdown's spare pictures) does not run: the browser cannot hand an
  // invisible layer's animation to the compositor and would restyle it every frame
  const tw = box.shown ? tweenStyle(n.tweens, box) : null;
  if (tw) for (const [name, body] of tw.keyframes) ensureKeyframes(name, body);
  const alphaTween = !!tw && tw.animation.includes('pf-a_');
  /** @type {Record<string, string>} */
  const style = { left: rem(box.left), top: rem(box.top), width: rem(box.w), height: rem(box.h) };
  if (box.alpha < 1 && !alphaTween) style.opacity = String(Number(box.alpha.toFixed(3)));
  const tf = [];
  const rot = pose?.rot.has(n) ? pose.rot.get(n) : n.rot;
  const scl = pose?.scale.get(n) || n.scale;
  if (rot) tf.push(`rotate(${-num(rot, 0)}deg)`);
  if (Array.isArray(scl) && (num(scl[0], 1) !== 1 || num(scl[1], 1) !== 1)) tf.push(`scale(${num(scl[0], 1)}, ${num(scl[1], 1)})`);
  if (tf.length) {
    style.transform = tf.join(' ');
    style.transformOrigin = `${box.pivot[0] * 100}% ${(1 - box.pivot[1]) * 100}%`;
  }
  if (tw) {
    style.animation = tw.animation;
    if (!style.transformOrigin) style.transformOrigin = `${box.pivot[0] * 100}% ${(1 - box.pivot[1]) * 100}%`;
  }
  if (n.mask?.rect) Object.assign(style, maskStyle(n.mask, box));
  let graphic = null;
  if (n.image) {
    const st = effectImageStyle(n.image, pack.sprite, pose?.color.get(n), pose?.fill.get(n), pack.texture);
    const scroll = st && !n.image.sprite && n.image.material?.base && box.shown ? effectScroll(n.image.material, box) : null;
    if (st && scroll) { ensureKeyframes(scroll.name, scroll.body); st.animation = scroll.animation; }
    if (st) graphic = html`<i class=${scroll ? 'pf__g pf__fx' : 'pf__g'} style=${st}></i>`;
  } else if (n.text && box.text != null && box.text !== '') {
    const tx = n.text;
    const align = num(tx.align, 0);
    const bitmap = tx.font ? pack.fonts[tx.font] : null;
    const [r, g, b, a] = mixColor(tx.color, pose?.color.get(n));
    if (bitmap) {
      graphic = html`<i class="pf__g pf__t" style=${{ opacity: a < 1 ? String(a) : undefined }}><${BitmapText} text=${box.text} font=${bitmap} align=${align} /></i>`;
    } else {
      const [family, weight, spacing] = fontFace(tx.font);
      const size = fit.get(n) ?? num(tx.fontSize, 14);
      const row = Math.floor(align / 3);
      const col = align % 3;
      graphic = html`<i class="pf__g pf__t" style=${{
        color: `rgb(${r} ${g} ${b} / ${a})`, fontFamily: family, fontWeight: String(weight), fontSize: rem(size), letterSpacing: spacing,
        fontStyle: tx.style === 2 || tx.style === 3 ? 'italic' : undefined,
        justifyContent: col === 0 ? 'flex-start' : col === 2 ? 'flex-end' : 'center',
        alignItems: row === 0 ? 'flex-start' : row === 2 ? 'flex-end' : 'center',
        textAlign: col === 0 ? 'left' : col === 2 ? 'right' : 'center',
      }}>${box.text}</i>`;
    }
  }
  // a UIParticle holder (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 입자): its systems from when the clip switches it on
  const holder = isHolder(n) && box.shown;
  const at = holder ? starts?.get(n) : undefined;
  const fx = holder && at !== false ? holderParticles(pack, n) : null;
  const particles = fx?.layers.length ? html`<${ParticleHolder} fx=${fx} at=${at || 0} still=${still} className="pf__ps" style=${HOLDER_STYLE} />` : null;
  return html`<div class="pf__n" data-n=${n.name} data-pi=${idx.get(n)} style=${style}>
    ${graphic}
    ${particles}
    ${box.children.map((c, i) => html`<${PNodeView} key=${i} box=${c} pack=${pack} fit=${fit} pose=${pose} idx=${idx} starts=${starts} still=${still} />`)}
  </div>`;
}

/**
 * Best-fit font sizes for the laid-out texts (Unity shrinks between minSize and maxSize until the text fits).
 * @param {Box} box @param {Pack} pack @param {Map<PNode, number>} [out]
 */
function bestFit(box, pack, out = new Map()) {
  const n = box.node;
  if (n.text?.bestFit && box.text && !(n.text.font && pack.fonts[n.text.font])) {
    const max = num(n.text.maxSize, num(n.text.fontSize, 14));
    const min = Math.max(1, num(n.text.minSize, 1));
    const probe = { ...n, text: { ...n.text, fontSize: max } };
    const m = measureText(box.text, probe, pack.fonts);
    let size = max;
    if (m.w > box.w && box.w > 0) size = Math.max(min, Math.floor((max * box.w) / m.w));
    if (box.h > 0) size = Math.max(min, Math.min(size, Math.floor(box.h / 1.15)));
    out.set(n, size);
  }
  for (const c of box.children) bestFit(c, pack, out);
  return out;
}

/** @type {WeakMap<PNode, Map<PNode, number>>} */
const nodeIndexes = new WeakMap();

/** Node → its tree-order index (the box element's data-pi), cached per prefab. @param {PNode} root */
export function nodeIndex(root) {
  let map = nodeIndexes.get(root);
  if (!map) {
    const m = /** @type {Map<PNode, number>} */ (new Map());
    let i = 0;
    (function walk(/** @type {PNode} */ n) {
      m.set(n, i++);
      for (const c of n?.children || []) walk(c);
    })(root);
    nodeIndexes.set(root, m);
    map = m;
  }
  return map;
}

/**
 * What the layout drew for each node, for the clip player: anchored position, size, scale, rotation, colour.
 * @param {Box} box @param {Pose} pose @param {Map<PNode, DrawnRef>} [out]
 */
function drawnRefs(box, pose, out = new Map()) {
  const n = box.node;
  const rect = n.rect || {};
  const base = Array.isArray(rect.anchoredPosition) ? rect.anchoredPosition : [0, 0];
  const pos = pose?.pos.get(n);
  const color = n.image?.color || n.text?.color || null;
  const [r, g, b] = mixColor(color, pose?.color.get(n));
  const scl = pose?.scale.get(n);
  out.set(n, {
    pos: [pos?.[0] ?? (Number(base[0]) || 0), pos?.[1] ?? (Number(base[1]) || 0)],
    size: [box.w, box.h],
    scale: scl || (Array.isArray(n.scale) ? [Number(n.scale[0]) || 1, Number(n.scale[1]) || 1] : [1, 1]),
    rot: pose?.rot.has(n) ? Number(pose.rot.get(n)) : Number(n.rot) || 0,
    alpha: box.alpha,
    color,
    tinted: !!n.image && !(r === 255 && g === 255 && b === 255),
    text: !!n.text,
    shown: box.shown && box.alpha > 0,
  });
  for (const c of box.children) drawnRefs(c, pose, out);
  return out;
}

/** Node id → node. @param {PNode} root */
export function indexIds(root) {
  /** @type {Map<number, PNode>} */
  const out = new Map();
  (function walk(/** @type {PNode} */ n) {
    if (Number.isInteger(n?.id)) out.set(/** @type {number} */ (n.id), n);
    for (const c of n?.children || []) walk(c);
  })(root);
  return out;
}

/**
 * @typedef {{ on?: number|null, clip: string, at?: 'start'|'end'|number }} PoseClip  a controller's own clip at a time
 * @typedef {{ status?: string[]|null, texts?: Map<number, string|null>|null, active?: Map<number, boolean>|null,
 *   alpha?: Map<number, number>|null, sliders?: Map<number, number>|null, textFor?: ((node: PNode) => string|null)|null,
 *   poses?: PoseClip[]|null, fills?: Map<number, number>|null, hide?: readonly string[]|null, size?: number[]|null }} Binds
 *   size: the root's size in units
 * @typedef {ReturnType<typeof layoutPrefab> & { pose: Pose, fit: Map<PNode, number> }} Laid
 */

/**
 * The pose a prefab is drawn in: its statuses (active ops, then each clip's end), then the id-keyed overrides.
 * @param {Pack|null} pack @param {PNode} prefab @param {Binds} [binds]
 */
export function buildPose(pack, prefab, { status = null, texts = null, active = null, alpha = null, sliders = null, textFor = null, poses = null, fills = null, hide = null, size = null } = {}) {
  const pose = createPose();
  if (Array.isArray(size) && size.length === 2) pose.size.set(prefab, [num(size[0], 0), num(size[1], 0)]);
  const ids = indexIds(prefab);
  const clips = pack?.doc?.clips || {};
  applyStatuses(prefab, clips, status || [], pose, (id) => ids.get(id) || null);
  // a controller's own clip (the ready button's btn_ready_switch): at its end, its start, or a time
  for (const p of poses || []) {
    const clip = clips[p?.clip];
    if (!clip) continue;
    const on = (Number.isInteger(p.on) ? ids.get(/** @type {number} */ (p.on)) : null) || prefab;
    clipPose(clip, on, p.at === 'start' ? 0 : p.at === 'end' || p.at == null ? Number(clip.len) || 0 : Number(p.at) || 0, pose);
  }
  /** @type {[Map<number, unknown>|null, Map<PNode, unknown>][]} */
  const overrides = [[active, pose.active], [alpha, pose.alpha], [texts, pose.texts], [fills, pose.fill]];
  for (const [map, into] of overrides) {
    if (!map) continue;
    for (const [id, v] of map) {
      const n = ids.get(id);
      if (n) into.set(n, v);
    }
  }
  if (sliders) applySliders(prefab, sliders, pose);
  if (hide?.length) {
    (function walk(/** @type {PNode} */ n) {
      if (hide.includes(n?.name)) pose.active.set(n, false);
      for (const c of n?.children || []) walk(c);
    })(prefab);
  }
  if (textFor) {
    (function walk(/** @type {PNode} */ n) {
      if (n?.text && !pose.texts.has(n)) {
        const v = textFor(n);
        if (v != null) pose.texts.set(n, v);
      }
      for (const c of n?.children || []) walk(c);
    })(prefab);
  }
  return pose;
}

/**
 * One prefab, laid out and drawn. The box is the root's rect when it has a size (what overflows it, a long shadow, is
 * drawn outside), else the union of the drawn boxes, scaled by `scale`.
 *   texts: node id → string (null hides the text); status: status driver names applied in order; active / alpha: extra
 *   overrides after the statuses; sliders: slider node id → value; hide: node names drawn inactive; still: no tween and no
 *   clip (设置「主题动画」 off, or reduced motion).
 *   play: clips run once when playKey changes (a status transition, a banner's in / out); auto: each drawn node's
 *   PlayAutomatically clip loops (ui/prefab/player.js). Neither runs while still or under reduced motion.
 * @param {Binds & { pack: Pack|null, prefab: PNode|null|undefined, scale?: number, className?: string, still?: boolean, label?: string|null,
 *   play?: { clip: string, on?: number|null, reverse?: boolean, delay?: number, rate?: number }[]|null,
 *   playKey?: string|number|null, auto?: boolean }} props  scale: a fixed factor (units of 0.01 rem), or null — the HUD
 *   unit, `--pf-k` (installPrefabUnit)
 */
export function PrefabView({ pack, prefab, texts = null, status = null, active = null, alpha = null, sliders = null,
  scale = null, className = '', still = false, label = null, textFor = null, poses = null, fills = null, hide = null,
  play = null, playKey = null, auto = true, size = null }) {
  const rootRef = useRef(/** @type {HTMLDivElement|null} */ (null));
  const statusKey = (status || []).join('|');
  const posesKey = (poses || []).map((p) => `${p.on}:${p.clip}:${p.at}`).join('|');
  const sizeKey = Array.isArray(size) ? size.join('x') : '';
  const hideKey = (hide || []).join('|');
  const laid = useMemo(() => {
    if (!pack || !prefab) return null;
    const pose = buildPose(pack, prefab, { status, texts, active, alpha, sliders, textFor, poses, fills, hide, size });
    /** @type {import('./layout.js').LayoutOpts} */
    const opts = { pose, measure: (text, node) => measureText(text, node, pack.fonts), skip: (node) => !!node.fx };
    const out = layoutPrefab(prefab, opts);
    const own = out.box.w > 0 && out.box.h > 0;
    const frame = own ? { left: out.box.left, top: out.box.top, w: out.box.w, h: out.box.h } : out.bounds;
    return /** @type {Laid} */ ({ ...out, bounds: frame, pose, fit: bestFit(out.box, pack) });
  }, [pack, prefab, texts, statusKey, posesKey, active, alpha, sliders, textFor, fills, hideKey, sizeKey]);
  const laidRef = useRef(/** @type {Laid|null} */ (null));
  laidRef.current = laid;
  const prevStatus = useRef(/** @type {string[]|null} */ (null));
  // the drawn nodes' own loops: restarted when the statuses (which nodes are drawn) change, not on a text change
  useLayoutEffect(() => {
    if (!prefab) return undefined;
    const ctx = playContext(rootRef.current, laidRef.current, prefab, pack, still);
    if (!ctx || !auto) return undefined;
    const jobs = [];
    for (const [node, ref] of ctx.refs) {
      if (!node.autoClip || !ref.shown) continue;
      const clip = ctx.clips[node.autoClip];
      if (clip) jobs.push({ clip, on: node, loop: clip.wrap === 2 || clip.wrap === 4 });
    }
    const anims = jobs.length ? runClips(jobs, ctx.elOfShown, ctx.refOf, ctx.relay) : [];
    return () => cancelAll(anims);
  }, [prefab, pack, statusKey, posesKey, hideKey, still, auto]);
  // once: a status entered since the last drawing plays its clips (a switch clip shown backwards in reverse; a fast op
  // is already at its end), and each `play` request when playKey changes
  useLayoutEffect(() => {
    const before = prevStatus.current;
    prevStatus.current = status ? [...status] : [];
    if (!prefab) return undefined;
    const ctx = playContext(rootRef.current, laidRef.current, prefab, pack, still);
    if (!ctx) return undefined;
    const jobs = [];
    for (const e of enteredClips(prefab, status, before)) {
      const clip = ctx.clips[e.clip];
      const on = (e.on != null ? ctx.ids.get(e.on) : null) || prefab;
      if (clip) jobs.push({ clip, on, reverse: e.reverse, settled: e.settled });
    }
    for (const p of play || []) {
      const clip = ctx.clips[p?.clip];
      const on = (Number.isInteger(p.on) ? ctx.ids.get(/** @type {number} */ (p.on)) : null) || prefab;
      if (clip) jobs.push({ clip, on, reverse: !!p.reverse, delay: p.delay || 0, rate: p.rate || 1 });
    }
    const anims = jobs.length ? runClips(jobs, ctx.elOf, ctx.refOf, ctx.relay) : [];
    return () => cancelAll(anims);
  }, [prefab, pack, statusKey, playKey, still]);
  // when the clips start the particle holders they switch on: an entered status's (carryStarts — read before the layout
  // effect above moves prevStatus on) and each `play` request's, which win
  const held = useRef(/** @type {{ of: unknown[], key: string|null, map: Map<PNode, number|false> }} */ ({ of: [], key: null, map: new Map() }));
  const hs = held.current;
  if (hs.of[0] !== prefab || hs.of[1] !== pack) Object.assign(hs, { of: [prefab, pack], key: null, map: new Map() });
  if (hs.key !== statusKey) {
    if (prefab) carryStarts(hs.map, prefab, pack?.doc?.clips || {}, status, prevStatus.current);
    hs.key = statusKey;
  }
  const playStarts = useMemo(() => (prefab ? particleStarts(prefab, pack?.doc?.clips || {}, play) : null), [prefab, pack, playKey]);
  const starts = useMemo(() => {
    if (!playStarts?.size) return hs.map;
    const m = new Map(hs.map);
    for (const [n, at] of playStarts) m.set(n, at);
    return m;
  }, [playStarts, hs.map, statusKey]);
  if (!laid || !pack || !prefab) return null;
  const { box, bounds, fit, pose } = laid;
  const idx = nodeIndex(prefab);
  const calm = still || reducedMotionNow();
  return html`<div class=${`pf ${still ? 'pf--still' : ''} ${className}`.trim()} role=${label ? 'img' : undefined} aria-label=${label || undefined}
      aria-hidden=${label ? undefined : 'true'} style=${{ width: scaled(bounds.w, scale), height: scaled(bounds.h, scale) }}>
    <div class="pf__stage" style=${{ width: rem(bounds.w), height: rem(bounds.h), transform: `scale(${scale ?? 'var(--pf-k, 1.5)'})` }}>
      <div class="pf__root" ref=${rootRef} style=${{ left: rem(-bounds.left), top: rem(-bounds.top) }}>
        <${PNodeView} box=${box} pack=${pack} fit=${fit} pose=${pose} idx=${idx} starts=${starts} still=${calm} />
      </div>
    </div>
  </div>`;
}
