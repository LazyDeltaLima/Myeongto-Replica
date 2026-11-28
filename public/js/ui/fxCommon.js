// The official UI shader Torappu/UI/UI-Fx-Common, as numbers and as GLSL — drawn by ui/uiMaterial.js (the layer, the
// textures) for the 规程 VS screen (ui/battleReady.js; docs/rules/ui.md 「협의 가동 VS 화면」). Its pixel stage with no
// keyword on, as the official client's shader computes it (UNITY_UI_CLIP_RECT only clips):
//   uv0  the vertex uv: a RawImage's (0, 0) bottom left … (1, 1) top right, an Image's its sprite's place in its texture
//   distortion (when _Distortion > 0 — a value, not a keyword): s = _Distortion_Tex.r at uv0 · ST.xy + ST.zw +
//          (_Distortion_SpeedU, _Distortion_SpeedV) · time, 2s − 1 when _Distortion_Dir is 1, × lerp(1, vertex R,
//          _RgbCtrl); duv = uv0 + (_Distortion_IntensityU, _Distortion_IntensityV) · s (uv0 without it)
//   base = _BaseTex × _MainTex, both at buv = duv · _BaseTex_ST.xy + _BaseTex_ST.zw + (_BaseTex_SpeedU, _BaseTex_SpeedV) ·
//          time (v saturated when _ClampV), each its red in all four channels when _BaseTex_Channel is 1
//   a    = base.a · vertex α, × when _Dissolve: Π smoothstep(saturate((d − threshold) ÷ _DissolveN_Smoothness)) over the
//          two dissolve textures, d = tex.r · tex.a (1 − that when _DissolveN_Invert), sampled at (duv when
//          _DissolveN_Distortion, else uv0) · _ST.xy + _ST.zw + _Dissolve_Speed (.xy the first, .zw the second) · time,
//          threshold = lerp(_DissolveN_Threshold, 2 · vertex G / B − 1, _RgbCtrl); × when _Mask: _Mask_Tex.a at uv0 ·
//          _ST.xy + _ST.zw (1 − that when _Mask_Invert)
//   rgb  = base.rgb · _Color.rgb · lerp(vertex rgb, 1 − vertex rgb, _RgbCtrl); the output (rgb, a) · _Intensity
//   blend SrcAlpha / _Dst: One (1, additive) or OneMinusSrcAlpha (10)
// The vertex colour is the Graphic's colour × the CanvasGroups' alpha above it. _Color.a is not read. Textures the
// material leaves empty are white, but _Distortion_Tex black. The clock of the speeds is the screen's own (the
// client's _Time.y is the engine's). What this does not draw (a keyword, the UI animation switch, alpha clip, another
// blend, a texture whose two axes wrap differently) makes fxCommonParams return null: the caller leaves that layer out.

/**
 * A film material (tools/local-extract/season_ui.py screen_film), the fields read.
 * @typedef {{ shader?: string, keywords?: string[], floats?: Record<string, number>, colors?: Record<string, number[]>,
 *   textures?: Record<string, { tex: string, scale: number[], offset: number[] }> }} FilmMaterial
 * @typedef {{ w?: number, h?: number, wrap?: number[], filter?: number, uv?: number[] }} FilmSprite  `uv`: the sprite's
 *   place in its texture as (scale u, scale v, offset u, offset v) of the vertex uv over the sprite rect (absent: the whole
 *   texture)
 * @typedef {{ materials?: Record<string, FilmMaterial>, sprites?: Record<string, FilmSprite> }} FilmLike
 */
/**
 * One texture slot: its entry name in the film's art group (null = the shader's default: white, black for the
 * distortion), scale / offset, the speed it scrolls by, wrap (0 repeat, 1 clamp) and filter (0 point) of the texture.
 * @typedef {{ tex: string | null, st: number[], speed: number[], wrap: number, filter: number }} FxSlot
 * @typedef {FxSlot & { thr: number, smooth: number, invert: number, distort: number }} FxCut
 * @typedef {{ kind: 'fx', add: boolean, color: number[], intensity: number, rgbCtrl: number, channel: number,
 *   clampV: boolean, main: FxSlot, uv: number[], base: FxSlot, distortion: boolean, dist: FxSlot, distDir: number,
 *   distAmp: number[], dissolve: boolean, d1: FxCut, d2: FxCut, mask: boolean, m: FxSlot & { invert: number } }} FxParams
 */

export const FX_COMMON = 'Torappu/UI/UI-Fx-Common';

/** A material's texture slot of the film (null: a texture the shader cannot sample as PIXI does). @param {FilmLike} film */
export function slotOf(film, /** @type {FilmMaterial} */ m, /** @type {string} */ k, /** @type {number[]} */ speed) {
  const t = m.textures?.[k];
  if (!t?.tex) return /** @type {FxSlot} */ ({ tex: null, st: [1, 1, 0, 0], speed, wrap: 1, filter: 1 });
  const s = film.sprites?.[t.tex];
  const wrap = s?.wrap || [];
  if (!s || wrap[0] !== wrap[1] || (wrap[0] !== 0 && wrap[0] !== 1)) return null; // PIXI wraps both axes alike
  return /** @type {FxSlot} */ ({ tex: t.tex, st: [t.scale[0], t.scale[1], t.offset[0], t.offset[1]], speed, wrap: wrap[0], filter: s.filter ?? 1 });
}

/**
 * What the shader draws with this material on a graphic showing `main` (an Image's sprite, null: none — white), or
 * null when it uses something this does not draw (header).
 * @param {FilmLike} film @param {string | undefined} name the material's name
 * @param {string | null} [main] the Image's sprite (its picture: the film's art group entry)
 * @returns {FxParams | null}
 */
export function fxCommonParams(film, name, main = null) {
  const m = name ? film.materials?.[name] : null;
  if (!m || m.shader !== FX_COMMON || (m.keywords || []).length) return null;
  const f = m.floats || {}, c = m.colors || {};
  const num = (/** @type {string} */ k, d = 0) => (Number.isFinite(f[k]) ? f[k] : d);
  if (num('_HG_UI_ANM_ON') || num('_UseUIAlphaClip')) return null;
  const dst = num('_Dst', 10);
  if (dst !== 1 && dst !== 10) return null;
  const speed = c._Dissolve_Speed || [0, 0, 0, 0];
  const base = slotOf(film, m, '_BaseTex', [num('_BaseTex_SpeedU'), num('_BaseTex_SpeedV')]);
  const dist = slotOf(film, m, '_Distortion_Tex', [num('_Distortion_SpeedU'), num('_Distortion_SpeedV')]);
  const s1 = slotOf(film, m, '_Dissolve1_Tex', [speed[0], speed[1]]), s2 = slotOf(film, m, '_Dissolve2_Tex', [speed[2], speed[3]]);
  const sm = slotOf(film, m, '_Mask_Tex', [0, 0]);
  if (!base || !dist || !s1 || !s2 || !sm) return null;
  const dissolve = num('_Dissolve') > 0, mask = num('_Mask') > 0;
  const d1 = { ...s1, thr: num('_Dissolve1_Threshold'), smooth: num('_Dissolve1_Smoothness', 1), invert: num('_Dissolve1_Invert'),
    distort: num('_Dissolve1_Distortion') > 0 ? 1 : 0 };
  const d2 = { ...s2, thr: num('_Dissolve2_Threshold'), smooth: num('_Dissolve2_Smoothness', 1), invert: num('_Dissolve2_Invert'),
    distort: num('_Dissolve2_Distortion') > 0 ? 1 : 0 };
  if (dissolve && (!(d1.smooth > 0) || !(d2.smooth > 0))) return null;
  const col = c._Color || [1, 1, 1, 1];
  const ms = main ? film.sprites?.[main] : null;
  return { kind: 'fx', add: dst === 1, color: [col[0], col[1], col[2]], intensity: num('_Intensity', 1), rgbCtrl: num('_RgbCtrl'),
    channel: num('_BaseTex_Channel'), clampV: num('_ClampV') > 0,
    main: { tex: main || null, st: [1, 1, 0, 0], speed: [0, 0], wrap: 1, filter: 1 }, uv: ms?.uv || [1, 1, 0, 0],
    base, distortion: num('_Distortion') > 0, dist, distDir: num('_Distortion_Dir'),
    distAmp: [num('_Distortion_IntensityU'), num('_Distortion_IntensityV')], dissolve, d1, d2, mask, m: { ...sm, invert: num('_Mask_Invert') } };
}

/** The texture entry names a material reads (for loading them ahead), its picture too. @param {FxParams} p @returns {string[]} */
export const fxTextures = (p) => [p.main, p.base, ...(p.distortion ? [p.dist] : []), ...(p.dissolve ? [p.d1, p.d2] : []), ...(p.mask ? [p.m] : [])]
  .map((s) => s.tex).filter((n) => typeof n === 'string');

/** True when the material moves with the clock (a speed that is not 0 on a texture it reads). @param {FxParams} p */
export const fxMoves = (p) => [p.base.speed, ...(p.distortion ? [p.dist.speed] : []), ...(p.dissolve ? [p.d1.speed, p.d2.speed] : [])]
  .some((s) => s[0] !== 0 || s[1] !== 0);

/**
 * The pixel's colour and alpha the shader writes, before blending — the same arithmetic as FX_FRAG on numbers (the tests
 * check the materials against the client's reading with it). `sample(name, u, v)` reads a texture (RGBA 0–1, its wrap
 * already applied; name null = no texture: the caller returns the default); (u, v) the vertex uv0; the picture `main`
 * is sampled at its own rect's coordinates (the base uv taken back through the sprite's place in its texture).
 * @param {FxParams} p @param {number[]} vc vertex colour rgba @param {number} u @param {number} v
 * @param {number | null} offY the base texture's animated v offset (null: the material's)
 * @param {(name: string | null, u: number, v: number) => number[]} sample @param {number} [time] the clock (s)
 * @returns {number[]} [r, g, b, a]
 */
export function fxPixel(p, vc, u, v, offY, sample, time = 0) {
  let du = u, dv = v;
  if (p.distortion) {
    const d = p.dist;
    let s = p.dist.tex ? sample(d.tex, u * d.st[0] + d.st[2] + d.speed[0] * time, v * d.st[1] + d.st[3] + d.speed[1] * time)[0] : 0;
    if (p.distDir === 1) s = 2 * s - 1;
    s *= 1 + p.rgbCtrl * (vc[0] - 1);
    du = u + p.distAmp[0] * s; dv = v + p.distAmp[1] * s;
  }
  const st = p.base.st;
  const bu = du * st[0] + st[2] + p.base.speed[0] * time;
  let bv = dv * st[1] + (offY ?? st[3]) + p.base.speed[1] * time;
  if (p.clampV) bv = Math.min(1, Math.max(0, bv));
  let b = p.base.tex ? sample(p.base.tex, bu, bv) : [1, 1, 1, 1];
  let mt = p.main.tex ? sample(p.main.tex, (bu - p.uv[2]) / p.uv[0], (bv - p.uv[3]) / p.uv[1]) : [1, 1, 1, 1];
  if (p.channel === 1) { b = [b[0], b[0], b[0], b[0]]; mt = [mt[0], mt[0], mt[0], mt[0]]; }
  b = b.map((x, i) => x * mt[i]);
  let a = b[3] * vc[3];
  if (p.dissolve) {
    const cut = (/** @type {FxCut} */ d, /** @type {number} */ g) => {
      const [x0, y0] = d.distort ? [du, dv] : [u, v];
      const x = d.tex ? sample(d.tex, x0 * d.st[0] + d.st[2] + d.speed[0] * time, y0 * d.st[1] + d.st[3] + d.speed[1] * time) : [1, 1, 1, 1];
      let dd = x[0] * x[3];
      dd += d.invert * (1 - 2 * dd);
      const thr = d.thr + p.rgbCtrl * (2 * g - 1 - d.thr);
      const k = Math.min(1, Math.max(0, (dd - thr) / d.smooth));
      return k * k * (3 - 2 * k);
    };
    a *= cut(p.d1, vc[1]) * cut(p.d2, vc[2]);
  }
  if (p.mask) {
    let mm = p.m.tex ? sample(p.m.tex, u * p.m.st[0] + p.m.st[2], v * p.m.st[1] + p.m.st[3])[3] : 1;
    mm += p.m.invert * (1 - 2 * mm);
    a *= mm;
  }
  const rgb = [0, 1, 2].map((i) => b[i] * p.color[i] * (vc[i] + p.rgbCtrl * (1 - 2 * vc[i])) * p.intensity);
  return [...rgb, a * p.intensity];
}

// The stage above in GLSL (ui/uiMaterial.js joins it to its vertex stage and output: `vec4 shade()` gives the straight
// colour and alpha). vF is the quad's fraction (0, 0) bottom left; im() turns a Unity uv (v up from the bottom row)
// into PIXI's (the top row first). The per-frame values — the clock's shifts, the thresholds and colour from the vertex
// colour — come in the uniforms: uColor = the rgb factor · _Intensity and vertex α · _Intensity, uCutN.x the threshold.
export const FX_FRAG = `
uniform sampler2D uMain;
uniform sampler2D uBase;
uniform sampler2D uDist;
uniform sampler2D uDis1;
uniform sampler2D uDis2;
uniform sampler2D uMask;
uniform vec4 uUv;
uniform vec4 uMainSt;
uniform vec4 uBaseSt;
uniform vec4 uDistSt;
uniform vec4 uDistK;
uniform vec4 uDis1St;
uniform vec4 uDis2St;
uniform vec4 uMaskSt;
uniform vec4 uCut1;
uniform vec4 uCut2;
uniform vec4 uSwitch;
uniform vec4 uColor;
float cut(sampler2D t, vec2 uv, vec4 st, vec4 c) {
  vec4 x = texture2D(t, im(uv * st.xy + st.zw));
  float d = x.r * x.a;
  d += c.z * (1.0 - 2.0 * d);
  float k = clamp((d - c.x) * c.y, 0.0, 1.0);
  return k * k * (3.0 - 2.0 * k);
}
vec4 shade() {
  vec2 uv0 = vF * uUv.xy + uUv.zw;
  vec2 duv = uv0;
  if (uDistK.w > 0.5) {
    float s = texture2D(uDist, im(uv0 * uDistSt.xy + uDistSt.zw)).r;
    if (uDistK.z > 0.5) s = 2.0 * s - 1.0;
    duv = uv0 + uDistK.xy * s;
  }
  vec2 bu = duv * uBaseSt.xy + uBaseSt.zw;
  if (uSwitch.w > 0.5) bu.y = clamp(bu.y, 0.0, 1.0);
  vec4 b = texture2D(uBase, im(bu));
  vec4 mt = texture2D(uMain, im(bu * uMainSt.xy + uMainSt.zw));
  if (uSwitch.z > 0.5) { b = b.rrrr; mt = mt.rrrr; }
  b *= mt;
  float a = b.a * uColor.a;
  if (uSwitch.x > 0.5) a *= cut(uDis1, uCut1.w > 0.5 ? duv : uv0, uDis1St, uCut1) * cut(uDis2, uCut2.w > 0.5 ? duv : uv0, uDis2St, uCut2);
  if (uSwitch.y > 0.0) {
    float m = texture2D(uMask, im(uv0 * uMaskSt.xy + uMaskSt.zw)).a;
    a *= m + (uSwitch.y - 1.0) * (1.0 - 2.0 * m);
  }
  return vec4(b.rgb * uColor.rgb, a);
}`;

/**
 * The uniforms of FX_FRAG for one layer and its per-frame setter (the typed arrays changed in place).
 * @param {FxParams} p @param {(s: FxSlot, black?: boolean) => unknown} tex the slot's texture (PIXI; an empty slot:
 *   white, black when `black`)
 */
export function fxUniforms(p, tex) {
  const inv = p.uv; // buv → the picture's own coordinates
  const u = {
    uMain: tex(p.main), uBase: tex(p.base), uDist: tex(p.dist, true), uDis1: tex(p.d1), uDis2: tex(p.d2), uMask: tex(p.m),
    uUv: new Float32Array(p.uv), uMainSt: new Float32Array([1 / inv[0], 1 / inv[1], -inv[2] / inv[0], -inv[3] / inv[1]]),
    uBaseSt: new Float32Array(p.base.st), uDistSt: new Float32Array(p.dist.st),
    uDistK: new Float32Array([p.distAmp[0], p.distAmp[1], p.distDir === 1 ? 1 : 0, p.distortion ? 1 : 0]),
    uDis1St: new Float32Array(p.d1.st), uDis2St: new Float32Array(p.d2.st), uMaskSt: new Float32Array(p.m.st),
    uCut1: new Float32Array([p.d1.thr, 1 / p.d1.smooth, p.d1.invert, p.d1.distort]), uCut2: new Float32Array([p.d2.thr, 1 / p.d2.smooth, p.d2.invert, p.d2.distort]),
    // dissolve on, mask (0 off, 1 as is, 2 inverted), the red as all four, v clamped
    uSwitch: new Float32Array([p.dissolve ? 1 : 0, p.mask ? 1 + p.m.invert : 0, p.channel === 1 ? 1 : 0, p.clampV ? 1 : 0]),
    uColor: new Float32Array([1, 1, 1, 0]),
  };
  const { uBaseSt, uDistSt, uDistK, uDis1St, uDis2St, uCut1, uCut2, uColor } = u;
  return {
    u,
    /**
     * @param {number[]} vc the vertex colour (rgba) @param {number} time @param {number | null} offY the base's v offset
     * (null: the material's)
     */
    set(vc, time, offY) {
      uBaseSt[2] = p.base.st[2] + p.base.speed[0] * time;
      uBaseSt[3] = (offY ?? p.base.st[3]) + p.base.speed[1] * time;
      uDistSt[2] = p.dist.st[2] + p.dist.speed[0] * time; uDistSt[3] = p.dist.st[3] + p.dist.speed[1] * time;
      // the distortion's strength follows vertex R with _RgbCtrl (folded into its amplitude)
      const k = 1 + p.rgbCtrl * (vc[0] - 1);
      uDistK[0] = p.distAmp[0] * k; uDistK[1] = p.distAmp[1] * k;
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
