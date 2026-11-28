// The official UI shader Torappu/UI/UI-Fx-Common drawn in PIXI, for a RawImage with no texture of its own — the light
// columns of the 规程 VS screen's Spine slots (ui/battleReady.js; docs/rules/ui.md 「협의 가동 VS 화면」). Its pixel stage
// with no keyword on, as the official client's shader computes it (UNITY_UI_CLIP_RECT only clips):
//   uv   the RawImage's (0, 0) bottom left … (1, 1) top right
//   base = _BaseTex at uv · _BaseTex_ST.xy + _BaseTex_ST.zw + (_BaseTex_SpeedU, _BaseTex_SpeedV) · time (v saturated when
//          _ClampV), all four channels its red when _BaseTex_Channel is 1; × _MainTex there (white: no texture)
//   a    = base.a · vertex α, × when _Dissolve: Π smoothstep(saturate((d − threshold) ÷ _DissolveN_Smoothness)) over the
//          two dissolve textures, d = tex.r · tex.a (1 − that when _DissolveN_Invert), sampled at uv · _ST.xy + _ST.zw +
//          _Dissolve_Speed (.xy the first, .zw the second) · time, threshold = _DissolveN_Threshold (with _RgbCtrl:
//          2 · vertex G / B − 1); × when _Mask: _Mask_Tex.a at uv · _ST.xy + _ST.zw (1 − that when _Mask_Invert)
//   rgb  = base.rgb · _Color.rgb · vertex rgb (1 − vertex rgb with _RgbCtrl); the output (rgb, a) · _Intensity
//   blend SrcAlpha / _Dst: One (1, additive) or OneMinusSrcAlpha (10)
// The vertex colour is the Graphic's colour × the CanvasGroups' alpha above it. _Color.a is not read. The clock of the
// two speeds is the screen's own (the client's _Time.y is the engine's; the VS columns' speeds are all 0).
// What this does not draw (a keyword, distortion, the UI animation switch, alpha clip, another blend, a texture whose
// two axes wrap differently) makes fxCommonParams return null: the caller leaves that layer out.
//
// Per frame: one draw call a layer, nothing allocated (the uniforms are typed arrays changed in place, the quad is one
// geometry moved by the mesh's transform). The shader is compiled by the first draw, which the VS draws ahead
// (battleReady.js prewarmBattleReady).

/**
 * A film material (tools/local-extract/season_ui.py screen_film), the fields read.
 * @typedef {{ shader?: string, keywords?: string[], floats?: Record<string, number>, colors?: Record<string, number[]>,
 *   textures?: Record<string, { tex: string, scale: number[], offset: number[] }> }} FilmMaterial
 * @typedef {{ w?: number, h?: number, wrap?: number[], filter?: number }} FilmSprite
 */
/**
 * One texture slot: its entry name in the film's art group (null = the shader's default white), scale / offset, the
 * speed it scrolls by, wrap (0 repeat, 1 clamp) and filter (0 point) of the texture.
 * @typedef {{ tex: string | null, st: number[], speed: number[], wrap: number, filter: number }} FxSlot
 * @typedef {{ add: boolean, color: number[], intensity: number, rgbCtrl: number, channel: number, clampV: boolean,
 *   base: FxSlot, dissolve: boolean, d1: FxSlot & { thr: number, smooth: number, invert: number },
 *   d2: FxSlot & { thr: number, smooth: number, invert: number }, mask: boolean, m: FxSlot & { invert: number } }} FxParams
 */

export const FX_COMMON = 'Torappu/UI/UI-Fx-Common';

/**
 * What the shader draws with this material, or null when it uses something this does not draw (header).
 * @param {{ materials?: Record<string, FilmMaterial>, sprites?: Record<string, FilmSprite> }} film
 * @param {string | undefined} name the material's name
 * @returns {FxParams | null}
 */
export function fxCommonParams(film, name) {
  const m = name ? film.materials?.[name] : null;
  if (!m || m.shader !== FX_COMMON || (m.keywords || []).length) return null;
  const f = m.floats || {}, c = m.colors || {}, tx = m.textures || {};
  const num = (/** @type {string} */ k, d = 0) => (Number.isFinite(f[k]) ? f[k] : d);
  if (num('_Distortion') || num('_HG_UI_ANM_ON') || num('_UseUIAlphaClip')) return null;
  const dst = num('_Dst', 10);
  if (dst !== 1 && dst !== 10) return null;
  const speed = c._Dissolve_Speed || [0, 0, 0, 0];
  /** @param {string} k @param {number[]} sp @returns {FxSlot | null} */
  const slot = (k, sp) => {
    const t = tx[k];
    if (!t?.tex) return { tex: null, st: [1, 1, 0, 0], speed: [0, 0], wrap: 1, filter: 1 };
    const s = film.sprites?.[t.tex];
    const wrap = s?.wrap || [];
    if (!s || wrap[0] !== wrap[1] || (wrap[0] !== 0 && wrap[0] !== 1)) return null; // PIXI wraps both axes alike
    return { tex: t.tex, st: [t.scale[0], t.scale[1], t.offset[0], t.offset[1]], speed: sp, wrap: wrap[0], filter: s.filter ?? 1 };
  };
  const base = slot('_BaseTex', [num('_BaseTex_SpeedU'), num('_BaseTex_SpeedV')]);
  const s1 = slot('_Dissolve1_Tex', [speed[0], speed[1]]), s2 = slot('_Dissolve2_Tex', [speed[2], speed[3]]);
  const sm = slot('_Mask_Tex', [0, 0]);
  if (!base || !s1 || !s2 || !sm) return null;
  const dissolve = num('_Dissolve') > 0, mask = num('_Mask') > 0;
  const d1 = { ...s1, thr: num('_Dissolve1_Threshold'), smooth: num('_Dissolve1_Smoothness', 1), invert: num('_Dissolve1_Invert') };
  const d2 = { ...s2, thr: num('_Dissolve2_Threshold'), smooth: num('_Dissolve2_Smoothness', 1), invert: num('_Dissolve2_Invert') };
  if (dissolve && (!(d1.smooth > 0) || !(d2.smooth > 0))) return null;
  const col = c._Color || [1, 1, 1, 1];
  return { add: dst === 1, color: [col[0], col[1], col[2]], intensity: num('_Intensity', 1), rgbCtrl: num('_RgbCtrl'),
    channel: num('_BaseTex_Channel'), clampV: num('_ClampV') > 0, base, dissolve, d1, d2, mask, m: { ...sm, invert: num('_Mask_Invert') } };
}

/** The texture entry names a material reads (for loading them ahead). @param {FxParams} p @returns {string[]} */
export const fxTextures = (p) => [p.base, ...(p.dissolve ? [p.d1, p.d2] : []), ...(p.mask ? [p.m] : [])]
  .map((s) => s.tex).filter((n) => typeof n === 'string');

/**
 * The pixel's colour and alpha the shader writes, before blending — the same arithmetic as FRAG on numbers (the tests
 * check the material's layer against it). `sample(name, u, v)` reads a texture (RGBA 0–1, its wrap already applied).
 * @param {FxParams} p @param {number[]} vc vertex colour rgba @param {number} u @param {number} v @param {number} offY
 *   the base texture's animated v offset (null: the material's) @param {(name: string | null, u: number, v: number) => number[]} sample
 * @returns {number[]} [r, g, b, a]
 */
export function fxPixel(p, vc, u, v, offY, sample) {
  const st = p.base.st;
  let bv = v * st[1] + (offY ?? st[3]);
  if (p.clampV) bv = Math.min(1, Math.max(0, bv));
  let b = sample(p.base.tex, u * st[0] + st[2], bv);
  if (p.channel === 1) b = [b[0], b[0], b[0], b[0]];
  let a = b[3] * vc[3];
  if (p.dissolve) {
    const cut = (/** @type {FxParams['d1']} */ d, /** @type {number} */ g) => {
      const x = sample(d.tex, u * d.st[0] + d.st[2], v * d.st[1] + d.st[3]);
      let dd = x[0] * x[3];
      dd += d.invert * (1 - 2 * dd);
      const thr = d.thr + p.rgbCtrl * (2 * g - 1 - d.thr);
      const k = Math.min(1, Math.max(0, (dd - thr) / d.smooth));
      return k * k * (3 - 2 * k);
    };
    a *= cut(p.d1, vc[1]) * cut(p.d2, vc[2]);
  }
  if (p.mask) {
    let mm = sample(p.m.tex, u * p.m.st[0] + p.m.st[2], v * p.m.st[1] + p.m.st[3])[3];
    mm += p.m.invert * (1 - 2 * mm);
    a *= mm;
  }
  const rgb = [0, 1, 2].map((i) => b[i] * p.color[i] * (vc[i] + p.rgbCtrl * (1 - 2 * vc[i])) * p.intensity);
  return [...rgb, a * p.intensity];
}

const VERT = `precision highp float;
attribute vec2 aVertexPosition;
attribute vec2 aUvs;
uniform mat3 translationMatrix;
uniform mat3 projectionMatrix;
varying vec2 vUv;
void main(void) {
  gl_Position = vec4((projectionMatrix * translationMatrix * vec3(aVertexPosition, 1.0)).xy, 0.0, 1.0);
  vUv = aUvs;
}`;
// the stage above, premultiplied out (SrcAlpha folded in): PIXI's NORMAL is One / OneMinusSrcAlpha, its ADD One / One.
// An additive layer adds its light to what the canvas holds (the models: exact), but the canvas then lies over the page,
// so its alpha is the light's brightest channel, not the shader's a: a dark pixel of the layer leaves the page as it is
// (its a can be 1 where its colour is black — written as is it would black the page out) and a bright one covers the
// page by its brightness, close to the official addition over the dark VS backdrop (the page under the column is
// dimmed by at most its own brightness × the light's)
const FRAG = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform sampler2D uBase;
uniform sampler2D uDis1;
uniform sampler2D uDis2;
uniform sampler2D uMask;
uniform vec4 uBaseSt;
uniform vec4 uDis1St;
uniform vec4 uDis2St;
uniform vec4 uMaskSt;
uniform vec4 uCut1;
uniform vec4 uCut2;
uniform vec4 uSwitch;
uniform vec4 uColor;
uniform float uAdd;
// Unity's v runs up from the image's bottom row; PIXI uploads the rows top first
vec2 im(vec2 t) { return vec2(t.x, 1.0 - t.y); }
float cut(sampler2D t, vec4 st, vec4 c) {
  vec4 x = texture2D(t, im(vUv * st.xy + st.zw));
  float d = x.r * x.a;
  d += c.z * (1.0 - 2.0 * d);
  float k = clamp((d - c.x) * c.y, 0.0, 1.0);
  return k * k * (3.0 - 2.0 * k);
}
void main(void) {
  vec2 bu = vUv * uBaseSt.xy + uBaseSt.zw;
  if (uSwitch.w > 0.5) bu.y = clamp(bu.y, 0.0, 1.0);
  vec4 b = texture2D(uBase, im(bu));
  if (uSwitch.z > 0.5) b = b.rrrr;
  float a = b.a * uColor.a;
  if (uSwitch.x > 0.5) a *= cut(uDis1, uDis1St, uCut1) * cut(uDis2, uDis2St, uCut2);
  if (uSwitch.y > 0.0) {
    float m = texture2D(uMask, im(vUv * uMaskSt.xy + uMaskSt.zw)).a;
    a *= m + (uSwitch.y - 1.0) * (1.0 - 2.0 * m);
  }
  vec3 c = b.rgb * uColor.rgb * a;
  gl_FragColor = uAdd > 0.5 ? vec4(c, max(c.r, max(c.g, c.b))) : vec4(c, a);
}`;

/**
 * @typedef {{ mesh: any, set(x: number, y: number, w: number, h: number, vc: number[], offY: number | null, time: number): void }} FxLayer  any: a PIXI.Mesh
 */

/** The unit quad (y down, uv (0, 1) at the top left) every layer shares, per PIXI. @type {WeakMap<object, unknown>} */
const quads = new WeakMap();
/** @param {any} P PIXI (any: the classic-script global) @returns {any} a PIXI.Geometry (any: as above) */
function quadOf(P) {
  let g = quads.get(P);
  if (!g) {
    g = new P.Geometry().addAttribute('aVertexPosition', [0, 0, 1, 0, 1, 1, 0, 1], 2)
      .addAttribute('aUvs', [0, 1, 1, 1, 1, 0, 0, 0], 2).addIndex([0, 1, 2, 0, 2, 3]);
    quads.set(P, g);
  }
  return g;
}

/** PIXI textures of the layers' images, by URL (straight alpha, no mipmaps, the film's wrap and filter). @type {Map<string, unknown>} */
const textures = new Map();
/**
 * @param {any} P PIXI (any: the classic-script global) @param {HTMLImageElement | null} img a decoded image (null: white)
 * @param {FxSlot} s @returns {any} a PIXI.Texture (any: as above)
 */
function textureOf(P, img, s) {
  if (!img) return P.Texture.WHITE;
  const key = `${img.src}|${s.wrap}|${s.filter}`;
  let t = textures.get(key);
  if (!t) {
    const bt = new P.BaseTexture(img, { alphaMode: P.ALPHA_MODES.NPM, mipmap: P.MIPMAP_MODES.OFF,
      wrapMode: s.wrap === 0 ? P.WRAP_MODES.REPEAT : P.WRAP_MODES.CLAMP, scaleMode: s.filter === 0 ? P.SCALE_MODES.NEAREST : P.SCALE_MODES.LINEAR });
    t = new P.Texture(bt);
    textures.set(key, t);
  }
  return t;
}

/**
 * One RawImage layer drawn with the material: a PIXI.Mesh to add to a stage, and set() to place it each frame.
 * @param {any} P PIXI (any: the classic-script global) @param {FxParams} p
 * @param {(name: string) => HTMLImageElement | null} image the decoded image of a texture entry (null: not in)
 * @returns {FxLayer | null} null when an image is missing
 */
export function fxLayer(P, p, image) {
  /** @param {FxSlot} s */
  const tex = (s) => {
    if (!s.tex) return P.Texture.WHITE;
    const img = image(s.tex);
    return img ? textureOf(P, img, s) : null;
  };
  const tBase = tex(p.base), t1 = tex(p.d1), t2 = tex(p.d2), tm = tex(p.m);
  if (!tBase || (p.dissolve && (!t1 || !t2)) || (p.mask && !tm)) return null;
  const u = {
    uBase: tBase, uDis1: t1 || P.Texture.WHITE, uDis2: t2 || P.Texture.WHITE, uMask: tm || P.Texture.WHITE,
    uBaseSt: new Float32Array(p.base.st), uDis1St: new Float32Array(p.d1.st), uDis2St: new Float32Array(p.d2.st),
    uMaskSt: new Float32Array(p.m.st),
    uCut1: new Float32Array([p.d1.thr, 1 / p.d1.smooth, p.d1.invert, 0]), uCut2: new Float32Array([p.d2.thr, 1 / p.d2.smooth, p.d2.invert, 0]),
    // dissolve on, mask (0 off, 1 as is, 2 inverted), the base's red as all four, v clamped
    uSwitch: new Float32Array([p.dissolve ? 1 : 0, p.mask ? 1 + p.m.invert : 0, p.channel === 1 ? 1 : 0, p.clampV ? 1 : 0]),
    uColor: new Float32Array([1, 1, 1, 0]), uAdd: p.add ? 1 : 0,
  };
  const mesh = new P.Mesh(quadOf(P), P.Shader.from(VERT, FRAG, u));
  mesh.blendMode = p.add ? P.BLEND_MODES.ADD : P.BLEND_MODES.NORMAL;
  const { uBaseSt, uDis1St, uDis2St, uCut1, uCut2, uColor } = u;
  return {
    mesh,
    set(x, y, w, h, vc, offY, time) {
      mesh.position.set(x, y);
      mesh.scale.set(w, h);
      uBaseSt[2] = p.base.st[2] + p.base.speed[0] * time;
      uBaseSt[3] = (offY ?? p.base.st[3]) + p.base.speed[1] * time;
      uDis1St[2] = p.d1.st[2] + p.d1.speed[0] * time; uDis1St[3] = p.d1.st[3] + p.d1.speed[1] * time;
      uDis2St[2] = p.d2.st[2] + p.d2.speed[0] * time; uDis2St[3] = p.d2.st[3] + p.d2.speed[1] * time;
      // _RgbCtrl: the vertex colour's G and B are the thresholds and its rgb is inverted
      uCut1[0] = p.d1.thr + p.rgbCtrl * (2 * vc[1] - 1 - p.d1.thr);
      uCut2[0] = p.d2.thr + p.rgbCtrl * (2 * vc[2] - 1 - p.d2.thr);
      for (let i = 0; i < 3; i++) uColor[i] = p.color[i] * (vc[i] + p.rgbCtrl * (1 - 2 * vc[i])) * p.intensity;
      uColor[3] = vc[3] * p.intensity;
    },
  };
}
