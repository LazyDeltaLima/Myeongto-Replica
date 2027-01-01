// A UI graphic (Image / RawImage) drawn in PIXI with its official material, as the client's shader computes it — the
// 规程 VS screen's backdrop, chain lines and light columns (ui/battleReady.js; docs/rules/ui.md 「협의 가동 VS 화면」) and
// the battle windows' lights and dissolves (ui/windowFx.js). The pixel stages, each the no-keyword variant of the official
// shader (read from the CN client; cd, ds, sc from the EN one):
//   ui  no material (UI/Default): the picture × the vertex colour, alpha blended
//   dd  Torappu/UI/Dissolve/UI-DoubleDissolve-Tex: dN = _DissolveTexN.r at uv0 · _STN.xy + _STN.zw (1 − dN when
//       _RevertN > 0); threshold N = 2 · vertex R (first) / G (second) − 1 when _ImageControl > 0, else _DissolveNClip;
//       mN = smoothstep(saturate((dN − threshold) ÷ _DissolveNSmooth)) (a step where that is 0); main = the picture · _ColIntensity (all four);
//       rgb = main.rgb · (_ImageControl > 0 ? _Color.rgb : vertex rgb), a = m1 · m2 · main.a · vertex α (_Color.a not
//       read); blend SrcAlpha / _Dst (1 additive, 10 alpha)
//   ab  Torappu/UI/AlphaBlend: c = the picture · vertex colour · _TintColor; dropped where c.a < 0.001; rgb = 2 · c.rgb,
//       a = saturate(c.a); blend SrcAlpha / _DstBlend (1 additive, 10 alpha)
//   fx  Torappu/UI/UI-Fx-Common: ui/fxCommon.js
//   cd  Torappu/UI/Disturb/DisturbDissolve-CustomDirection (without its _DisturbTex): d = _DissolveTex.r·a at uv0 · _ST.xy +
//       _ST.zw + (_DissolveSpeedU, V) · time; mask = _DissolveMask.r·a at uv0 · _ST.xy + _ST.zw turned _DissolveMaskRotate
//       degrees about (0.5, 0.5); S = _DissolveSoftness, k = lerp(1 − vertex G, _DissolveIntensity, _RgbCtrl),
//       left = smoothstep(saturate((saturate(d · mask) + 2 · (0.55 − 1.05 · (k · (1.05 − S) + S ÷ 2)) − S) ÷ (1 − 2S)));
//       rgb = the picture · lerp(1, vertex rgb, _RgbCtrl) · _MainColor.rgb, a = its α · vertex α · _MainColor.a · left, both
//       · _MainIntensity; blend SrcAlpha / _Dst
//   ds  Torappu/UI/Disturb(CustomData) (without its _WeightTex): s = _DisturbTex.r at uv0 · ST + (speed U, V) · time; the
//       picture at uv0 · ST + speed · time + (_IntensityU, V) · s, · _MainColor · vertex colour; d = _DissolveTex.r at its own
//       uv + speed · time; left = saturate((d − _Amount + _BorderWidth · (1 − round(_Amount + 0.5))) ÷ _BorderWidth);
//       rgb = 2 · rgb, a = α · _Opacity · left, dropped under 0.001; blend SrcAlpha / _DstBlend
//   sc  Torappu/UI/Shape/ShapeCircle (without its _AdditionMap): r = |uv0 − 0.5|; e(x, w) = smoothstep(saturate((x − r) ÷ w));
//       a = saturate(e(_OutStep, _OutSmooth) − e(_InStep, _InSmooth)) in the vertex colour; alpha blended
// cd, ds and sc wrap their textures in the shader (each axis its own way; the others need both alike). They and dd read a
// picture cut to its opaque part at its place in the texture (the sprite's `crop`), transparent outside it.
// uv0 is the vertex uv: a RawImage's and a sprite-less Image's (0, 0) … (1, 1) over the rect, a sprite's place in its
// texture (the film's `uv` of the sprite, absent: the whole texture); a tiled Image (type 2) repeats its sprite at the
// sprite's size from the bottom left; one sliced in width (`slice`, dd only) keeps its two ends. The vertex colour is the Graphic's colour × the CanvasGroup alphas above it.
// Unity writes the shader's output to an 8-bit target, so colour and alpha are each saturated before the blend; here
// the output is premultiplied for PIXI (NORMAL = One / OneMinusSrcAlpha, ADD = One / One) with the same saturation. On a
// canvas that lies over the page (`over`: the Spine canvas) an additive layer's alpha is its light's brightest channel —
// a dark pixel leaves the page as it is, a bright one covers it by its brightness — close to the official addition over
// the dark VS backdrop; on an opaque canvas (the backdrop canvas, which draws the backdrop itself) the addition is exact.
// A material this does not draw (another shader, a keyword, a sliced or filled sprite, a tiled sprite under a material)
// gives null: the caller leaves that layer out.
//
// Per frame: one draw call a layer, nothing allocated (the uniforms are typed arrays changed in place, the quad is one
// geometry placed by a matrix uniform). Each stage is compiled by its first draw, which the VS draws ahead
// (battleReady.js prewarmBattleReady).
import { fxCommonParams, fxTextures, fxMoves, fxPixel, fxUniforms, FX_COMMON, FX_FRAG } from './fxCommon.js';
/** @import { FilmLike, FilmMaterial, FxSlot, FxParams } from './fxCommon.js' */

export const DOUBLE_DISSOLVE = 'Torappu/UI/Dissolve/UI-DoubleDissolve-Tex';
export const ALPHA_BLEND = 'Torappu/UI/AlphaBlend';
export const DISSOLVE_DIRECTION = 'Torappu/UI/Disturb/DisturbDissolve-CustomDirection';
export const DISTURB = 'Torappu/UI/Disturb(CustomData)';
export const SHAPE_CIRCLE = 'Torappu/UI/Shape/ShapeCircle';

/**
 * An Image of a film (season_ui.py screen_film), the fields read; a RawImage has only `color` and `mat`.
 * @typedef {{ type?: number, color: number[], sprite?: string | null, mat?: string, slice?: number[] }} FilmGraphic  `slice`: where its left
 *   and right ends stop over the rect, then over the sprite (fractions of the width)
 * @typedef {FxSlot & { thr: number, smooth: number, revert: number }} DdCut
 * @typedef {{ kind: 'ui', add: false, main: FxSlot, uv: number[], tile: number[] | null }} UiParams  `tile`: the sprite's
 *   size (units) when it repeats
 * @typedef {{ kind: 'dd', add: boolean, main: FxSlot, uv: number[], tile: null, d1: DdCut, d2: DdCut, slice: number[] | null, imageControl: boolean,
 *   colIntensity: number, color: number[] }} DdParams
 * @typedef {{ kind: 'ab', add: boolean, main: FxSlot, uv: number[], tile: null, tint: number[] }} AbParams
 * @typedef {{ tex: string | null, st: number[], speed: number[], wraps: number[] }} WrapSlot  `wraps`: 0 repeat, 1 clamp per axis
 * @typedef {{ main: WrapSlot, uv: number[], crop: number[], tile: null, add: boolean }} CutParams
 * @typedef {CutParams & { kind: 'cd', dis: WrapSlot, mask: WrapSlot, rotate: number, soft: number, intensity: number, rgbCtrl: number,
 *   color: number[], gain: number }} CdParams
 * @typedef {CutParams & { kind: 'ds', dis: WrapSlot, mask: WrapSlot, push: number[], amount: number, border: number, color: number[],
 *   opacity: number }} DsParams  `mask`: the _DisturbTex
 * @typedef {CutParams & { kind: 'sc', out: number[], in: number[], color: number[] }} ScParams
 * @typedef {UiParams | DdParams | AbParams | FxParams | CdParams | DsParams | ScParams} UiMat
 */

const ID = [1, 1, 0, 0];
/** @param {string | null} tex @param {number} [wrap] @returns {FxSlot} */
const picture = (tex, wrap = 1) => ({ tex, st: [1, 1, 0, 0], speed: [0, 0], wrap, filter: 1 });

/**
 * The stages cd, ds and sc (header), or null: another shader, or a part of one that is not drawn.
 * @param {FilmLike} film @param {FilmMaterial} m @param {string | null} picName @returns {CdParams | DsParams | ScParams | null}
 */
function cutMaterial(film, m, picName) {
  const f = m.floats || {}, c = m.colors || {};
  const num = (/** @type {string} */ k, d = 0) => (Number.isFinite(f[k]) ? f[k] : d);
  const spriteOf = (/** @type {string | null} */ n) => /** @type {{ wrap?: number[], uv?: number[], crop?: number[] } | undefined} */ (n ? film.sprites?.[n] : undefined);
  /** @param {string} k @param {number[]} speed @returns {WrapSlot} */
  const slot = (k, speed) => {
    const t = m.textures?.[k];
    return { tex: t?.tex || null, st: t?.tex ? [...t.scale, ...t.offset] : [1, 1, 0, 0], speed, wraps: spriteOf(t?.tex || null)?.wrap || [1, 1] };
  };
  const ps = spriteOf(picName);
  if (num('_UseUIAlphaClip')) return null;
  const base = { uv: ps?.uv || ID, crop: ps?.crop || ID, tile: null };
  const main = (/** @type {number[]} */ speed) => ({ ...slot('_MainTex', speed), tex: picName, wraps: ps?.wrap || [1, 1] });
  if (m.shader === DISSOLVE_DIRECTION) {
    const dst = num('_Dst', 10), soft = num('_DissolveSoftness');
    if ((dst !== 1 && dst !== 10) || !(soft < 0.5) || m.textures?._DisturbTex || m.textures?._ParticleTex) return null;
    return { ...base, kind: 'cd', add: dst === 1, main: main([0, 0]), dis: slot('_DissolveTex', [num('_DissolveSpeedU'), num('_DissolveSpeedV')]),
      mask: slot('_DissolveMask', [0, 0]), rotate: num('_DissolveMaskRotate'), soft, intensity: num('_DissolveIntensity'), rgbCtrl: num('_RgbCtrl'),
      color: c._MainColor || [1, 1, 1, 1], gain: num('_MainIntensity', 1) };
  }
  if (m.shader === DISTURB) {
    const dst = num('_DstBlend', 10);
    if ((dst !== 1 && dst !== 10) || !(num('_BorderWidth') > 0) || m.textures?._WeightTex || num('_DisturbInfluenceDissolveUV')) return null;
    return { ...base, kind: 'ds', add: dst === 1, main: main([num('_MainUSpeed'), num('_MainVSpeed')]), dis: slot('_DissolveTex', [num('_DissolveUSpeed'), num('_DissolveVSpeed')]),
      mask: slot('_DisturbTex', [num('_DisturbUSpeed'), num('_DisturbVSpeed')]), push: m.textures?._DisturbTex ? [num('_IntensityU'), num('_IntensityV')] : [0, 0],
      amount: num('_Amount'), border: num('_BorderWidth'), color: c._MainColor || [1, 1, 1, 1], opacity: num('_Opacity', 1) };
  }
  if (m.shader === SHAPE_CIRCLE && !m.textures?._AdditionMap) {
    return { ...base, kind: 'sc', add: false, main: main([0, 0]), out: [num('_OutStep'), num('_OutSmooth')], in: [num('_InStep'), num('_InSmooth')],
      color: c._Color || [1, 1, 1, 1] };
  }
  return null;
}

/**
 * What a film graphic draws: its material's stage and values, or null when this cannot draw it (header).
 * @param {FilmLike} film @param {FilmGraphic} g @param {boolean} [raw] a RawImage (no sprite: its texture is white here)
 * @returns {UiMat | null}
 */
export function graphicMaterial(film, g, raw = false) {
  const sprite = raw ? null : g.sprite || null;
  const s = sprite ? film.sprites?.[sprite] : null;
  if (sprite && !s) return null;
  const border = (/** @type {{ border?: number[] } | null | undefined} */ (s))?.border || [0, 0, 0, 0];
  const type = sprite ? g.type ?? 0 : 0; // a Graphic without a sprite is one quad over its rect, whatever its type
  if (type === 1 ? border.some((b) => b !== 0) : type !== 0 && type !== 2) return null;
  const tile = type === 2 && s ? [Number(s.w), Number(s.h)] : null;
  if (tile && !(tile[0] > 0 && tile[1] > 0)) return null;
  const uv = s?.uv || ID;
  const main = picture(sprite, tile ? 0 : 1);
  const crop = /** @type {{ crop?: number[] } | null | undefined} */ (s)?.crop;
  if (crop && !tile) main.st = [uv[0] / crop[0], uv[1] / crop[1], (uv[2] - crop[2]) / crop[0], (uv[3] - crop[3]) / crop[1]];
  const m = g.mat ? film.materials?.[g.mat] : null;
  if (!g.mat) return { kind: 'ui', add: false, main, uv, tile };
  if (m && !tile && (m.keywords || []).every((k) => k === '_ADDITIONMAPMOVETYPE_TILE')) {
    const cut = cutMaterial(film, m, sprite);
    if (cut) return cut;
  }
  if (!m || (m.keywords || []).length || tile || (g.slice && m.shader !== DOUBLE_DISSOLVE)) return null;
  const f = m.floats || {}, c = m.colors || {};
  const num = (/** @type {string} */ k, d = 0) => (Number.isFinite(f[k]) ? f[k] : d);
  if (m.shader === FX_COMMON) return fxCommonParams(film, g.mat, sprite);
  if (m.shader === DOUBLE_DISSOLVE) {
    const dst = num('_Dst', 10);
    if (dst !== 1 && dst !== 10) return null;
    /** @param {1 | 2} i @returns {DdCut | null} */
    const cut = (i) => {
      const t = m.textures?.[`_DissolveTex${i}`];
      const ts = t?.tex ? film.sprites?.[t.tex] : null;
      const wrap = ts?.wrap || [];
      if (t?.tex && (!ts || wrap[0] !== wrap[1] || (wrap[0] !== 0 && wrap[0] !== 1))) return null;
      const smooth = num(`_Dissolve${i}Smooth`, 1);
      if (!(smooth >= 0)) return null;
      return { tex: t?.tex || null, st: t?.tex ? [t.scale[0], t.scale[1], t.offset[0], t.offset[1]] : [1, 1, 0, 0], speed: [0, 0],
        wrap: t?.tex ? wrap[0] : 1, filter: ts?.filter ?? 1, thr: num(`_Dissolve${i}Clip`), smooth, revert: num(`_Revert${i}`) > 0 ? 1 : 0 };
    };
    const d1 = cut(1), d2 = cut(2);
    if (!d1 || !d2) return null;
    const col = c._Color || [1, 1, 1, 1];
    return { kind: 'dd', add: dst === 1, main, uv, tile: null, d1, d2, slice: g.slice || null, imageControl: num('_ImageControl') > 0,
      colIntensity: num('_ColIntensity', 1), color: [col[0], col[1], col[2]] };
  }
  if (m.shader === ALPHA_BLEND) {
    const dst = num('_DstBlend', 10);
    if ((dst !== 1 && dst !== 10) || !c._TintColor) return null;
    return { kind: 'ab', add: dst === 1, main, uv, tile: null, tint: c._TintColor };
  }
  return null;
}

/** The texture entry names a material reads (for loading them ahead), the picture included. @param {UiMat} p @returns {string[]} */
export function materialTextures(p) {
  if (p.kind === 'fx') return fxTextures(p);
  const out = [p.main.tex];
  if (p.kind === 'dd') out.push(p.d1.tex, p.d2.tex);
  if (p.kind === 'cd' || p.kind === 'ds') out.push(p.dis.tex, p.mask.tex);
  return /** @type {string[]} */ (out.filter((n) => typeof n === 'string'));
}

/** True when the layer changes with the clock alone. @param {UiMat} p */
export const materialMoves = (p) => (p.kind === 'fx' ? fxMoves(p)
  : (p.kind === 'cd' || p.kind === 'ds') && [p.main, p.dis, p.mask].some((s) => s.speed[0] !== 0 || s.speed[1] !== 0));

/** 1 ÷ a dissolve's smoothness, a step for 0 (1 ÷ 0 · 0 is no number, which the client's saturate makes 0) @param {DdCut} d */
const invSmooth = (d) => (d.smooth > 0 ? 1 / d.smooth : 1e6);
/** smoothstep(saturate(x)) @param {number} x */
const smooth01 = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

/** The cd stage's (scale, offset) of the cover before its smoothstep: left = smoothstep(saturate((d · mask) · scale + offset)) @param {CdParams} p @param {number} g vertex G */
function cdCover(p, g) {
  const k = 1 - g + p.rgbCtrl * (p.intensity - (1 - g));
  const inv = 1 / (1 - 2 * p.soft);
  return [inv, (2 * (0.55 - 1.05 * (k * (1.05 - p.soft) + p.soft / 2)) - p.soft) * inv];
}
/** The ds stage's (scale, offset) of its cover: saturate(d · scale + offset) @param {DsParams} p */
function dsCover(p) {
  const r = p.amount + 0.5, n = Math.round(r), up = Math.abs(r % 1) === 0.5 && n % 2 ? n - 1 : n; // round half to even
  return [1 / p.border, 1 - up - p.amount / p.border];
}
const sat = (/** @type {number} */ x) => Math.min(1, Math.max(0, x));

/**
 * materialPixel of cd, ds and sc. @param {CdParams | DsParams | ScParams} p @param {number[]} vc @param {number} u0 @param {number} v0
 * @param {(name: string | null, u: number, v: number) => number[]} sample @param {number} time @returns {number[]}
 */
function cutPixel(p, vc, u0, v0, sample, time) {
  if (p.kind === 'sc') {
    const r = Math.hypot(u0 - 0.5, v0 - 0.5);
    const e = (/** @type {number[]} */ [x, w]) => smooth01((x - r) / w);
    return [...[0, 1, 2].map((i) => vc[i] * p.color[i]), sat(e(p.out) - e(p.in)) * vc[3] * p.color[3]];
  }
  const wrap = (/** @type {number} */ x, /** @type {number} */ w) => (w ? sat(x) : x - Math.floor(x));
  const at = (/** @type {WrapSlot} */ s, /** @type {number} */ du = 0, /** @type {number} */ dv = 0) => [u0 * s.st[0] + s.st[2] + s.speed[0] * time + du, v0 * s.st[1] + s.st[3] + s.speed[1] * time + dv];
  const read = (/** @type {WrapSlot} */ s, /** @type {number[]} */ [x, y]) => (s.tex ? sample(s.tex, wrap(x, s.wraps[0]), wrap(y, s.wraps[1])) : [1, 1, 1, 1]);
  const pic = (/** @type {number[]} */ [x, y]) => {
    if (!p.main.tex) return [1, 1, 1, 1];
    const cx = (wrap(x, p.main.wraps[0]) - p.crop[2]) / p.crop[0], cy = (wrap(y, p.main.wraps[1]) - p.crop[3]) / p.crop[1];
    return cx < 0 || cy < 0 || cx > 1 || cy > 1 ? [0, 0, 0, 0] : sample(p.main.tex, cx, cy);
  };
  if (p.kind === 'cd') {
    const [mx, my] = at(p.mask), a = p.rotate * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
    const mm = read(p.mask, [cs * (mx - 0.5) + sn * (my - 0.5) + 0.5, cs * (my - 0.5) - sn * (mx - 0.5) + 0.5]), d = read(p.dis, at(p.dis));
    const [k, o] = cdCover(p, vc[1]);
    const left = smooth01(sat(d[0] * d[3] * mm[0] * mm[3]) * k + o), mt = pic(at(p.main));
    return [...[0, 1, 2].map((i) => mt[i] * (1 + p.rgbCtrl * (vc[i] - 1)) * p.color[i] * p.gain), mt[3] * vc[3] * p.color[3] * left * p.gain];
  }
  const s = p.mask.tex ? read(p.mask, at(p.mask))[0] : 0;
  const mt = pic(at(p.main, p.push[0] * s, p.push[1] * s));
  const [k, o] = dsCover(p);
  const a = sat(sat(read(p.dis, at(p.dis))[0] * k + o) * mt[3] * vc[3] * p.color[3] * p.opacity);
  return a < 0.001 ? [0, 0, 0, 0] : [...[0, 1, 2].map((i) => 2 * mt[i] * vc[i] * p.color[i]), a];
}

/**
 * The pixel the stage writes, before blending — the same arithmetic as its GLSL on numbers (the tests check the
 * materials against the client's reading with it). (u, v) the fraction over the rect (0, 0) bottom left; `sample(name,
 * u, v)` reads a texture at Unity uv (RGBA 0–1, its wrap applied; the picture is read at its own rect's coordinates).
 * @param {UiMat} p @param {number[]} vc vertex colour rgba @param {number} u @param {number} v
 * @param {(name: string | null, u: number, v: number) => number[]} sample @param {number} [time]
 * @returns {number[]} [r, g, b, a] (straight, not yet saturated)
 */
export function materialPixel(p, vc, u, v, sample, time = 0) {
  if (p.kind === 'dd' && p.slice) {
    const [x0, x1, s0, s1] = p.slice;
    u = u < x0 ? u / x0 * s0 : u > x1 ? s1 + (u - x1) / (1 - x1) * (1 - s1) : s0 + (u - x0) / (x1 - x0) * (s1 - s0);
  }
  const u0 = u * p.uv[0] + p.uv[2], v0 = v * p.uv[1] + p.uv[3];
  if (p.kind === 'fx') return fxPixel(p, vc, u0, v0, null, sample, time);
  if (p.kind === 'cd' || p.kind === 'ds' || p.kind === 'sc') return cutPixel(p, vc, u0, v0, sample, time);
  const [sx, sy, ox, oy] = p.main.st, cx = u * sx + ox, cy = v * sy + oy;
  const mt = !p.main.tex ? [1, 1, 1, 1] : cx < 0 || cy < 0 || cx > 1 || cy > 1 ? [0, 0, 0, 0] : sample(p.main.tex, cx, cy); // (not tiled)
  if (p.kind === 'ui') return mt.map((x, i) => x * vc[i]);
  if (p.kind === 'ab') {
    const c = mt.map((x, i) => x * vc[i] * p.tint[i]);
    if (c[3] < 0.001) return [0, 0, 0, 0];
    return [2 * c[0], 2 * c[1], 2 * c[2], Math.min(1, Math.max(0, c[3]))];
  }
  const m = (/** @type {DdCut} */ d, /** @type {number} */ vcc) => {
    let x = d.tex ? sample(d.tex, u0 * d.st[0] + d.st[2], v0 * d.st[1] + d.st[3])[0] : 1;
    if (d.revert) x = 1 - x;
    const thr = p.imageControl ? 2 * vcc - 1 : d.thr;
    return smooth01((x - thr) * invSmooth(d));
  };
  const k = p.colIntensity;
  const col = p.imageControl ? p.color : vc;
  return [mt[0] * k * col[0], mt[1] * k * col[1], mt[2] * k * col[2], m(p.d1, vc[0]) * m(p.d2, vc[1]) * mt[3] * k * vc[3]];
}

/**
 * What lands in the target with this pixel over `dst` — Unity's blend with the 8-bit saturation (header).
 * @param {UiMat} p @param {number[]} px materialPixel's @param {number[]} dst rgb
 */
export function blendOver(p, px, dst) {
  const a = Math.min(1, Math.max(0, px[3]));
  return [0, 1, 2].map((i) => Math.min(1, Math.max(0, px[i])) * a + dst[i] * (p.add ? 1 : 1 - a));
}

// ---- GLSL -----------------------------------------------------------------------------------------------------------

const VERT = `precision highp float;
attribute vec2 aVertexPosition;
uniform mat3 projectionMatrix;
uniform mat3 uNode;
varying vec2 vF;
void main(void) {
  vec3 p = uNode * vec3(aVertexPosition, 1.0);
  gl_Position = vec4((projectionMatrix * vec3(p.xy, 1.0)).xy, 0.0, 1.0);
  vF = vec2(aVertexPosition.x, 1.0 - aVertexPosition.y);
}`;
const HEAD = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vF;
uniform float uAdd;
uniform float uOver;
// Unity's v runs up from the image's bottom row; PIXI uploads the rows top first
vec2 im(vec2 t) { return vec2(t.x, 1.0 - t.y); }
`;
// saturated colour × saturated alpha, premultiplied (header)
const OUT = `
void main(void) {
  vec4 c = shade();
  float a = clamp(c.a, 0.0, 1.0);
  vec3 rgb = clamp(c.rgb, 0.0, 1.0) * a;
  gl_FragColor = uAdd > 0.5 ? vec4(rgb, uOver > 0.5 ? max(rgb.r, max(rgb.g, rgb.b)) : 0.0) : vec4(rgb, a);
}`;
const UI_FRAG = `
uniform sampler2D uMain;
uniform vec4 uMainSt;
uniform vec4 uColor;
vec4 shade() { return texture2D(uMain, im(vF * uMainSt.xy + uMainSt.zw)) * uColor; }`;
const AB_FRAG = `
uniform sampler2D uMain;
uniform vec4 uMainSt;
uniform vec4 uColor;
vec4 shade() {
  vec4 c = texture2D(uMain, im(vF * uMainSt.xy + uMainSt.zw)) * uColor;
  if (c.a < 0.001) discard;
  return vec4(2.0 * c.rgb, c.a);
}`;
const DD_FRAG = `
uniform sampler2D uMain;
uniform sampler2D uD1;
uniform sampler2D uD2;
uniform vec4 uUv;
uniform vec4 uMainSt;
uniform vec4 uD1St;
uniform vec4 uD2St;
uniform vec4 uCut;
uniform vec4 uRev;
uniform vec4 uSlice;
uniform vec4 uColor;
float dm(sampler2D t, vec2 uv, vec4 st, float thr, float inv, float rev) {
  float d = texture2D(t, im(uv * st.xy + st.zw)).r;
  if (rev > 0.5) d = 1.0 - d;
  float k = clamp((d - thr) * inv, 0.0, 1.0);
  return k * k * (3.0 - 2.0 * k);
}
vec4 shade() {
  // uSlice: (left end, right end) over the rect, over the sprite; (0, 1, 0, 1) not sliced
  float x = vF.x;
  vec2 f = vec2(x < uSlice.x ? x / uSlice.x * uSlice.z : x > uSlice.y ? uSlice.w + (x - uSlice.y) / (1.0 - uSlice.y) * (1.0 - uSlice.w)
    : uSlice.z + (x - uSlice.x) / (uSlice.y - uSlice.x) * (uSlice.w - uSlice.z), vF.y);
  vec2 uv0 = f * uUv.xy + uUv.zw;
  vec2 c = f * uMainSt.xy + uMainSt.zw;
  vec2 s = step(vec2(0.0), c) * step(c, vec2(1.0));
  vec4 mt = texture2D(uMain, im(c)) * (uRev.z * s.x * s.y);
  float a = dm(uD1, uv0, uD1St, uCut.x, uCut.y, uRev.x) * dm(uD2, uv0, uD2St, uCut.z, uCut.w, uRev.y) * mt.a * uColor.a;
  return vec4(mt.rgb * uColor.rgb, a);
}`;
// uUv: uv0's place in the texture; uCrop: the picture's inside it; uWrapA (the picture's axes, the dissolve's), uWrapB (the
// mask's): 0 repeat, 1 clamp. uColor: the rgb factor and the alpha one; uK: the cover's scale and offset
const CUT_HEAD = `
uniform sampler2D uMain;
uniform sampler2D uDis;
uniform sampler2D uMask;
uniform vec4 uUv;
uniform vec4 uCrop;
uniform vec4 uMainSt;
uniform vec4 uDisSt;
uniform vec4 uMaskSt;
uniform vec4 uWrapA;
uniform vec4 uWrapB;
uniform vec4 uK;
uniform vec4 uColor;
vec4 tx(sampler2D t, vec2 uv, vec2 w) { return texture2D(t, im(mix(fract(uv), clamp(uv, 0.0, 1.0), w))); }
vec4 pic(vec2 uv) {
  vec2 c = (mix(fract(uv), clamp(uv, 0.0, 1.0), uWrapA.xy) - uCrop.zw) / uCrop.xy;
  vec2 s = step(vec2(0.0), c) * step(c, vec2(1.0));
  return texture2D(uMain, im(c)) * (s.x * s.y);
}`;
// uTurn: the mask's rotation (cos, sin)
const CD_FRAG = `${CUT_HEAD}
uniform vec4 uTurn;
vec4 shade() {
  vec2 uv0 = vF * uUv.xy + uUv.zw;
  vec2 m = uv0 * uMaskSt.xy + uMaskSt.zw - 0.5;
  vec4 mm = tx(uMask, vec2(uTurn.x * m.x + uTurn.y * m.y, uTurn.x * m.y - uTurn.y * m.x) + 0.5, uWrapB.xy);
  vec4 d = tx(uDis, uv0 * uDisSt.xy + uDisSt.zw, uWrapA.zw);
  float k = clamp(clamp(d.r * d.a * mm.r * mm.a, 0.0, 1.0) * uK.x + uK.y, 0.0, 1.0);
  vec4 c = pic(uv0 * uMainSt.xy + uMainSt.zw) * uColor;
  return vec4(c.rgb, c.a * k * k * (3.0 - 2.0 * k));
}`;
// uTurn: the strength the _DisturbTex (uMask) pushes the picture's uv by
const DS_FRAG = `${CUT_HEAD}
uniform vec4 uTurn;
vec4 shade() {
  vec2 uv0 = vF * uUv.xy + uUv.zw;
  float s = tx(uMask, uv0 * uMaskSt.xy + uMaskSt.zw, uWrapB.xy).r;
  float k = clamp(tx(uDis, uv0 * uDisSt.xy + uDisSt.zw, uWrapA.zw).r * uK.x + uK.y, 0.0, 1.0);
  vec4 c = pic(uv0 * uMainSt.xy + uMainSt.zw + uTurn.xy * s) * uColor;
  c.a = clamp(c.a * k, 0.0, 1.0);
  return c.a < 0.001 ? vec4(0.0) : vec4(2.0 * c.rgb, c.a);
}`;
// uK: (_OutStep, 1 ÷ _OutSmooth, _InStep, 1 ÷ _InSmooth)
const SC_FRAG = `
uniform vec4 uUv;
uniform vec4 uK;
uniform vec4 uColor;
float e(float r, float x, float inv) { float k = clamp((x - r) * inv, 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }
vec4 shade() {
  float r = length(vF * uUv.xy + uUv.zw - 0.5);
  return vec4(uColor.rgb, uColor.a * clamp(e(r, uK.x, uK.y) - e(r, uK.z, uK.w), 0.0, 1.0));
}`;
/** The fragment stage of each kind. */
export const FRAGS = /** @type {const} */ ({ cd: HEAD + CD_FRAG + OUT, ds: HEAD + DS_FRAG + OUT, sc: HEAD + SC_FRAG + OUT, ui: HEAD + UI_FRAG + OUT, ab: HEAD + AB_FRAG + OUT, dd: HEAD + DD_FRAG + OUT, fx: HEAD + FX_FRAG + OUT });

// ---- PIXI -----------------------------------------------------------------------------------------------------------

/** The unit quad (y down) every layer shares, per PIXI. @type {WeakMap<object, unknown>} */
const quads = new WeakMap();
/** @param {any} P PIXI (any: the classic-script global) @returns {any} a PIXI.Geometry (any: as above) */
function quadOf(P) {
  let g = quads.get(P);
  if (!g) {
    g = new P.Geometry().addAttribute('aVertexPosition', [0, 0, 1, 0, 1, 1, 0, 1], 2).addIndex([0, 1, 2, 0, 2, 3]);
    quads.set(P, g);
  }
  return g;
}

/** PIXI textures of the layers' images, by URL, wrap and filter (straight alpha, no mipmaps); the black one. @type {Map<string, unknown>} */
const textures = new Map();
/**
 * @param {any} P PIXI (any: the classic-script global) @param {HTMLImageElement} img a decoded image
 * @param {number} wrap @param {number} filter @returns {any} a PIXI.Texture (any: as above)
 */
function textureOf(P, img, wrap, filter) {
  const key = `${img.src}|${wrap}|${filter}`;
  let t = textures.get(key);
  if (!t) {
    const bt = new P.BaseTexture(img, { alphaMode: P.ALPHA_MODES.NPM, mipmap: P.MIPMAP_MODES.OFF,
      wrapMode: wrap === 0 ? P.WRAP_MODES.REPEAT : P.WRAP_MODES.CLAMP, scaleMode: filter === 0 ? P.SCALE_MODES.NEAREST : P.SCALE_MODES.LINEAR });
    t = new P.Texture(bt);
    textures.set(key, t);
  }
  return t;
}
/** Unity's default `black` (0, 0, 0, 0). @param {any} P PIXI (any: the classic-script global) @returns {any} a PIXI.Texture (any: as above) */
function blackOf(P) {
  let t = textures.get('<black>');
  if (!t) { t = P.Texture.fromBuffer(new Uint8Array(4), 1, 1); textures.set('<black>', t); }
  return t;
}

/**
 * Unity's default `white`, our own: PIXI's shared `Texture.WHITE` as one sampler of these stages made the CLAMP
 * texture of another sampler repeat (the light columns' mask drew 20 bands, seen 2026-11-29 — not with this one).
 * @param {any} P PIXI (any: the classic-script global) @returns {any} a PIXI.Texture (any: as above)
 */
function whiteOf(P) {
  let t = textures.get('<white>');
  if (!t) { t = P.Texture.fromBuffer(new Uint8Array([255, 255, 255, 255]), 1, 1); textures.set('<white>', t); }
  return t;
}

/**
 * One graphic drawn with its material: a PIXI.Mesh to add to a stage, and set() to place and colour it each frame.
 * @typedef {{ mesh: any, moves: boolean, value?: (name: string, v: number) => void, set(q: ArrayLike<number>, vc: ArrayLike<number>, time: number, offY: number | null, w: number, h: number): void }} UiLayer  any: a PIXI.Mesh
 *   `value` (cd, ds, sc): a material value a clip moves from the next set() on, by its name in the clip's wrapper
 *   (`_OutStep`, `_DissolveMask.offset.x`; an unknown name throws)
 *   `q` maps the unit quad (y down) to the canvas: (a, b, c, d, e, f) as x' = a x + c y + e,
 *   y' = b x + d y + f; `w` × `h` the rect in units (a tiled picture's repeats)
 */
/**
 * The uniforms of cd, ds and sc for one layer, its per-frame colour setter and `value` (UiLayer).
 * @param {CdParams | DsParams | ScParams} given @param {(s: FxSlot) => unknown} tex
 */
function cutUniforms(given, tex) {
  const p = structuredClone(given); // the values a clip moves are written into it
  const uColor = new Float32Array(4), uK = new Float32Array(4);
  const uUv = new Float32Array(p.uv);
  /** @param {string} name @returns {never} */
  const unknown = (name) => { throw new Error(`ui material: no value ${name}`); };
  if (p.kind === 'sc') {
    return { u: { uUv, uK, uColor },
      value(/** @type {string} */ name, /** @type {number} */ v) { if (name === '_OutStep') p.out[0] = v; else if (name === '_InStep') p.in[0] = v; else unknown(name); },
      set(/** @type {ArrayLike<number>} */ vc) {
        uK[0] = p.out[0]; uK[1] = 1 / p.out[1]; uK[2] = p.in[0]; uK[3] = 1 / p.in[1];
        for (let i = 0; i < 4; i++) uColor[i] = vc[i] * p.color[i];
      } };
  }
  const a = p.kind === 'cd' ? p.rotate * Math.PI / 180 : 0;
  const clamped = (/** @type {WrapSlot} */ s) => tex({ tex: s.tex, st: s.st, speed: s.speed, wrap: 1, filter: 1 }); // wrapped in the shader
  const uMainSt = new Float32Array(p.main.st), uDisSt = new Float32Array(p.dis.st), uMaskSt = new Float32Array(p.mask.st);
  /** the clock's shift, kept in one turn (the shader wraps) @param {Float32Array} to @param {WrapSlot} s @param {number} time */
  const shift = (to, s, time) => { for (let i = 0; i < 2; i++) to[2 + i] = s.st[2 + i] + ((s.speed[i] * time) % 1); };
  return {
    u: { uMain: clamped(p.main), uDis: clamped(p.dis), uMask: clamped(p.mask), uUv, uCrop: new Float32Array(p.crop), uMainSt, uDisSt, uMaskSt,
      uWrapA: new Float32Array([...p.main.wraps, ...p.dis.wraps]), uWrapB: new Float32Array([...p.mask.wraps, 0, 0]),
      uTurn: new Float32Array(p.kind === 'cd' ? [Math.cos(a), Math.sin(a), 0, 0] : [...p.push, 0, 0]), uK, uColor },
    value(/** @type {string} */ name, /** @type {number} */ v) {
      if (p.kind === 'cd' && name === '_DissolveMask.offset.x') p.mask.st[2] = v;
      else if (p.kind === 'cd' && name === '_DissolveMask.offset.y') p.mask.st[3] = v;
      else unknown(name);
    },
    set(/** @type {ArrayLike<number>} */ vc, /** @type {number} */ time) {
      shift(uMainSt, p.main, time); shift(uDisSt, p.dis, time); shift(uMaskSt, p.mask, time);
      const [k, o] = p.kind === 'cd' ? cdCover(p, vc[1]) : dsCover(p);
      uK[0] = k; uK[1] = o;
      if (p.kind === 'cd') {
        for (let i = 0; i < 3; i++) uColor[i] = (1 + p.rgbCtrl * (vc[i] - 1)) * p.color[i] * p.gain;
        uColor[3] = vc[3] * p.color[3] * p.gain;
      } else {
        for (let i = 0; i < 3; i++) uColor[i] = vc[i] * p.color[i];
        uColor[3] = vc[3] * p.color[3] * p.opacity;
      }
    },
  };
}

/**
 * @param {any} P PIXI (any: the classic-script global) @param {UiMat} p
 * @param {(name: string) => HTMLImageElement | null} image the decoded image of a texture entry (null: not in)
 * @param {boolean} [over] the canvas lies over the page (header)
 * @returns {UiLayer | null} null when an image is missing
 */
export function uiLayer(P, p, image, over = false) {
  let missing = false;
  /** @param {FxSlot} s @param {boolean} [black] */
  const tex = (s, black = false) => {
    if (!s.tex) return black ? blackOf(P) : whiteOf(P);
    const img = image(s.tex);
    if (!img) { missing = true; return null; }
    return textureOf(P, img, s.wrap, s.filter);
  };
  const uNode = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const uColor = new Float32Array([1, 1, 1, 0]);
  const uMainSt = new Float32Array(p.main.st);
  /** @type {Record<string, unknown>} */
  let u;
  /** @type {(vc: ArrayLike<number>, time: number, offY: number | null) => void} */
  let colour;
  /** @type {UiLayer['value']} */
  let value;
  if (p.kind === 'cd' || p.kind === 'ds' || p.kind === 'sc') {
    const f = cutUniforms(p, tex);
    u = f.u;
    colour = f.set;
    value = f.value;
  } else if (p.kind === 'fx') {
    const f = fxUniforms(p, tex);
    u = f.u;
    colour = (vc, time, offY) => f.set(/** @type {number[]} */ (vc), time, offY);
  } else if (p.kind === 'dd') {
    const uCut = new Float32Array([p.d1.thr, invSmooth(p.d1), p.d2.thr, invSmooth(p.d2)]);
    u = { uMain: tex(p.main), uD1: tex(p.d1), uD2: tex(p.d2), uUv: new Float32Array(p.uv), uMainSt, uD1St: new Float32Array(p.d1.st),
      uD2St: new Float32Array(p.d2.st), uCut, uSlice: new Float32Array(p.slice || [0, 1, 0, 1]), uRev: new Float32Array([p.d1.revert, p.d2.revert, p.colIntensity, 0]), uColor };
    colour = (vc) => {
      if (p.imageControl) { uCut[0] = 2 * vc[0] - 1; uCut[2] = 2 * vc[1] - 1; }
      for (let i = 0; i < 3; i++) uColor[i] = p.imageControl ? p.color[i] : vc[i];
      uColor[3] = vc[3];
    };
  } else {
    u = { uMain: tex(p.main), uMainSt, uColor };
    const tint = p.kind === 'ab' ? p.tint : null;
    colour = (vc) => { for (let i = 0; i < 4; i++) uColor[i] = vc[i] * (tint ? tint[i] : 1); };
  }
  if (missing) return null;
  Object.assign(u, { uNode, uAdd: p.add ? 1 : 0, uOver: over ? 1 : 0 });
  const mesh = new P.Mesh(quadOf(P), P.Shader.from(VERT, FRAGS[p.kind], u));
  mesh.blendMode = p.add ? P.BLEND_MODES.ADD : P.BLEND_MODES.NORMAL;
  const tile = 'tile' in p ? p.tile : null;
  return {
    mesh,
    moves: materialMoves(p),
    value,
    set(q, vc, time, offY, w, h) {
      uNode[0] = q[0]; uNode[1] = q[1]; uNode[3] = q[2]; uNode[4] = q[3]; uNode[6] = q[4]; uNode[7] = q[5];
      if (tile) { uMainSt[0] = w / tile[0]; uMainSt[1] = h / tile[1]; }
      colour(vc, time, offY);
    },
  };
}

const RADIAL_FRAG = `precision mediump float;
varying vec2 vF;
uniform vec4 uC;
uniform vec4 uS;
uniform vec4 uCol0;
uniform vec4 uCol1;
uniform vec4 uCol2;
void main(void) {
  float t = length((vec2(vF.x, 1.0 - vF.y) - uC.xy) / uC.zw);
  vec3 c = t <= uS.y ? mix(uCol0.rgb, uCol1.rgb, clamp((t - uS.x) / (uS.y - uS.x), 0.0, 1.0))
    : mix(uCol1.rgb, uCol2.rgb, clamp((t - uS.y) / (uS.z - uS.y), 0.0, 1.0));
  gl_FragColor = vec4(c, 1.0);
}`;
/**
 * An opaque elliptical gradient over the quad, as CSS `radial-gradient(<rx> <ry> at <x> <y>, c0 s0, c1 s1, c2 s2)` draws
 * it (sizes and centre as fractions of the box, y down; colours rgb 0–1 mixed in sRGB as CSS does).
 * @param {any} P PIXI (any: the classic-script global)
 * @param {{ at: number[], r: number[], stops: { at: number, rgb: number[] }[] }} g three stops
 * @returns {{ mesh: any, set(q: ArrayLike<number>): void }} any: a PIXI.Mesh
 */
export function radialLayer(P, g) {
  const uNode = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const [s0, s1, s2] = g.stops;
  const mesh = new P.Mesh(quadOf(P), P.Shader.from(VERT, RADIAL_FRAG, { uNode, uC: new Float32Array([...g.at, ...g.r]),
    uS: new Float32Array([s0.at, s1.at, s2.at, 0]), uCol0: new Float32Array([...s0.rgb, 1]), uCol1: new Float32Array([...s1.rgb, 1]),
    uCol2: new Float32Array([...s2.rgb, 1]) }));
  return { mesh, set(q) { uNode[0] = q[0]; uNode[1] = q[1]; uNode[3] = q[2]; uNode[4] = q[3]; uNode[6] = q[4]; uNode[7] = q[5]; } };
}
