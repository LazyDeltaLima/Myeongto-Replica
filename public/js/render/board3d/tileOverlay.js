// render/board3d/tileOverlay.js — local patch (src/docs/LOCAL-PATCH.md 「배치 UI」): the official placement overlays drawn
// in the 3D board itself, so they lie on the tiles (tops and the sides of raised tiles) under the Pixi units.
//
//   tint     the deployable tiles while a piece is dragged (render/app.js highlight group 'legal'). The official client
//            gives a lit tile a copy of its own scene material (MeshTileGraphic): `_Color` becomes the highlight's colour
//            (SharedConsts.BUILDABLE_COLOR), so the lit floor pattern is MULTIPLIED by it, and `_EmissionColor`
//            (SharedConsts.EMISSION_COLOR, no emission map) is added and pulses to black and back (PULSE_S). None of the
//            map themes this mode's stages use has colours of its own (MapThemeData buildableColor / emissionColor).
//            Our board merges the tiles into a few meshes, so the same sum is blended over the drawn tile column: a
//            multiply mesh and an additive one on the same geometry. The material's specular and own emission are
//            multiplied too here, which the client does not do (small on these floors).
//   bench    the bench slots (hand pads) while a piece is dragged: the same with the mode's colour for hand tiles
//            (AutoChessGameMode AUTOCHESS_VALID_HANDTILE_CUSTOM_HIGHLIGHT, _EMISSION the same).
//   stripes  range previews (the direction wheel's 'facing', a selected piece's 'selRange' …): the client's attack-range
//            material (battle/[pack]common.ab `range_material`, shader Torappu/Battle/AttackRange): texture
//            `sprite_attack_range` (white diagonal stripes, 3 per tile) × colour, alpha _Color.a 0.749, alpha blend, no
//            depth write, the pattern scrolling up the board (the shader samples v − _AnimationSpeed · time), depth taken
//            _ZOffset above the tile. One square per tile on its top, no sides (GridRangeDrawer's mesh). Colour: the battle scene's GridRangeDrawer `_attackRangeColor`
//            255,128,0, or `_healRangeColor` 0,200,255 when the unit's range is a heal ability's (a medic's — the official
//            client tints the material at run time; every stage scene of both seasons has these values), and
//            `_skillRangeColor` 255,0,0 for a skill's range (the field menu's skill toggle, GridRangeDrawer.TurnOnSkill).
//            The heal and skill tiles are layers of their own (setStripes' `heal`, `skill`). Without the extracted texture a procedural copy (same stripes) is used.
//
//   const ov = new TileOverlay(THREE, scene)
//   ov.setTint(tiles | null, heightAt)        [[r, c]] board tiles; heightAt(r, c) = top height (tiles.heightAt)
//   ov.setBenchTint(tiles | null, heightAt)
//   ov.setStripes(tiles | null, heightAt, heal?, skill?, overlap?)  heal / skill: the heal-range (blue) / skill-range (red) tiles
//   ov.setStripeImage(img)                    HTMLImageElement of sprite_attack_range (optional)
//   ov.update(timeSec) · ov.dispose()
// Geometry is rebuilt only when a set changes (a few hundred vertices); nothing is allocated per frame.

/** The deploy highlight: the tile's albedo × `color` + `emission` × the pulse (SharedConsts BUILDABLE_COLOR, EMISSION_COLOR). */
export const TINT = Object.freeze({ color: [0.5, 1, 0.5], emission: [0.006845834, 0.13, 0] });
/** The bench slots' highlight: #40847C, multiplied and added (AUTOCHESS_VALID_HANDTILE_CUSTOM_HIGHLIGHT / _EMISSION). */
const HAND = Object.freeze([0x40 / 255, 0x84 / 255, 0x7c / 255]);
export const BENCH_TINT = Object.freeze({ color: HAND, emission: HAND });
/** Seconds of the emission's way from full to black (MeshTileGraphic TWEEN_LOOP_TIME; ease InQuad, looping there and back). */
export const PULSE_S = 1.5;
/** Seconds the highlight may be off without its pulse starting over (a drop hands the lit tiles to the direction step,
 * one state in the official client). */
const PULSE_KEEP_S = 0.25;
/** Emission strength `t` seconds after the highlight came on. @param {number} t @returns {number} 1 … 0 */
export function pulse(t) {
  const p = Math.max(0, t / PULSE_S) % 2;
  const x = p > 1 ? 2 - p : p;
  return 1 - x * x;
}
/** Attack-range stripes: colour (sRGB 0..1; GridRangeDrawer `_attackRangeColor`, `heal` its `_healRangeColor`), alpha
 * (range_material _Color.a), scroll speed (uv / s, _AnimationSpeed), depth lift (tiles, _ZOffset); `skill` its `_skillRangeColor`
 * (= `_locateRangeColor`, a giant boss' tiles), `overlap` its `_overlapRangeColor`. */
export const STRIPES = Object.freeze({ color: [1, 128 / 255, 0], heal: [0, 200 / 255, 1], skill: [1, 0, 0], overlap: [1, 0.282, 0], alpha: 0.749, speed: 0.5, lift: 0.2 });
/**
 * The tiles of each stripe colour: every shown range in its tone, a giant boss' tiles (`boss`) in the skill range's red
 * (`_locateRangeColor` is the same colour), and the boss tiles a range covers in the overlap colour only.
 * @param {ReadonlyArray<{ tiles: number[][], tone?: string | null }>} ranges @param {number[][] | null | undefined} boss
 * @returns {{ attack: number[][], heal: number[][], skill: number[][], overlap: number[][] }}
 */
export function stripeLayers(ranges, boss) {
  /** @type {{ attack: number[][], heal: number[][], skill: number[][], overlap: number[][] }} */
  const out = { attack: [], heal: [], skill: [], overlap: [] };
  const own = new Set((boss || []).map(String)), hit = new Set();
  for (const { tiles, tone } of ranges) {
    const to = tone === 'heal' ? out.heal : tone === 'skill' ? out.skill : out.attack;
    for (const t of tiles) if (own.has(String(t))) hit.add(String(t)); else to.push(t);
  }
  for (const t of boss || []) (hit.has(String(t)) ? out.overlap : out.skill).push(t);
  return out;
}
/**
 * @import { Three, ThreeObj } from './materials.js'
 * @typedef {(r: number, c: number) => unknown} HeightAt a tile's top height (scene.js heightAt)
 */

/** Lift of the tint above the coplanar board surfaces (polygon offset: factor, units). */
const OFFSET = [-1, -4];
const RAISED = 0.01;

/**
 * Positions / uvs of the tile columns: a top quad at the tile's height and, for a raised tile unless `topOnly`, its 4
 * sides down to the ground. uv = world (x + 0.5, y + 0.5 + z): continuous across tiles and up the sides (the stripes run on).
 * @returns {{ position: Float32Array, uv: Float32Array, index: Uint16Array|Uint32Array } | null}
 * @param {unknown} tiles [[r, c]…] or [{ row, col }…]
 * @param {HeightAt | null | undefined} heightAt
 * @param {boolean} [topOnly]
 */
export function columnData(tiles, heightAt, topOnly = false) {
  const list = [];
  const seen = new Set();
  for (const t of Array.isArray(tiles) ? tiles : []) {
    const r = Array.isArray(t) ? t[0] : t?.row, c = Array.isArray(t) ? t[1] : t?.col;
    if (!Number.isInteger(r) || !Number.isInteger(c) || seen.has(r * 64 + c)) continue;
    seen.add(r * 64 + c);
    let h = 0;
    try { h = Math.max(0, Number(heightAt?.(r, c)) || 0); } catch { h = 0; }
    list.push([r, c, h]);
  }
  if (!list.length) return null;
  const quads = list.reduce((n, [, , h]) => n + (!topOnly && h > RAISED ? 5 : 1), 0);
  const position = new Float32Array(quads * 12), uv = new Float32Array(quads * 8);
  const index = quads * 4 > 65535 ? new Uint32Array(quads * 6) : new Uint16Array(quads * 6);
  let q = 0;
  /** @param {number[][]} pts */
  const quad = (pts) => {
    for (let k = 0; k < 4; k++) {
      const [x, y, z] = pts[k];
      position.set([x, y, z], q * 12 + k * 3);
      uv[q * 8 + k * 2] = x + 0.5;
      uv[q * 8 + k * 2 + 1] = y + 0.5 + z;
    }
    const b = q * 4;
    index.set([b, b + 1, b + 2, b, b + 2, b + 3], q * 6);
    q++;
  };
  for (const [r, c, h] of list) {
    const x0 = c - 0.5, x1 = c + 0.5, y0 = r - 0.5, y1 = r + 0.5;
    quad([[x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]]);
    if (!topOnly && h > RAISED) {
      quad([[x0, y0, 0], [x1, y0, 0], [x1, y0, h], [x0, y0, h]]);   // −y (front)
      quad([[x1, y0, 0], [x1, y1, 0], [x1, y1, h], [x1, y0, h]]);   // +x
      quad([[x1, y1, 0], [x0, y1, 0], [x0, y1, h], [x1, y1, h]]);   // +y
      quad([[x0, y1, 0], [x0, y0, 0], [x0, y0, h], [x0, y1, h]]);   // −x
    }
  }
  return { position, uv, index };
}

/** Procedural copy of sprite_attack_range: 3 soft white diagonal stripes per tile on transparent (64 px, tiles seamlessly). */
export function stripeCanvas(doc = globalThis.document) {
  const n = 64;
  const cv = doc?.createElement?.('canvas');
  if (!cv) return null;
  cv.width = n; cv.height = n;
  const g = cv.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      // "/" stripes as drawn (x + y constant along a stripe, like the client's sprite; the texture's flipY keeps it "/" in uv)
      const f = (((x + y) / n) * 3) % 1;
      const a = Math.max(0, Math.min(1, (0.5 - Math.abs(f - 0.25) * 2) * 6 + 0.5));
      const i = (y * n + x) * 4;
      img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255; img.data[i + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  return cv;
}

const VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
/** The stripes' vertex stage: the depth of a point uLift above the tile (Torappu/Battle/AttackRange _ZOffset). */
const STRIPE_VERT = /* glsl */`
uniform float uLift;
varying vec2 vUv;
void main() {
  vUv = uv;
  mat4 m = projectionMatrix * modelViewMatrix;
  vec4 up = m * vec4(position.xy, position.z + uLift, 1.0);
  gl_Position = m * vec4(position, 1.0);
  gl_Position.z = up.z / up.w * gl_Position.w;
}`;
const TINT_FRAG = /* glsl */`
uniform vec3 uTint;
void main() { gl_FragColor = vec4(uTint, 1.0); }`;
const STRIPE_FRAG = /* glsl */`
uniform sampler2D uMap;
uniform vec3 uColor;
uniform float uAlpha;
uniform float uShift;
varying vec2 vUv;
void main() {
  float a = texture2D(uMap, vec2(vUv.x, vUv.y + uShift)).a * uAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
}`;

export class TileOverlay {
  /** @param {Three} THREE @param {ThreeObj | null | undefined} parent */
  constructor(THREE, parent) {
    const T = THREE;
    this.T = T;
    this.parent = parent;
    this.time = 0;
    // a highlight = two meshes on one geometry: src × dst, then + emission (its colour holds the pulse)
    /** @param {readonly number[]} color @param {boolean} add */
    const layer = (color, add) => this._mesh(new T.ShaderMaterial({
      uniforms: { uTint: { value: new T.Vector3(...color) } }, vertexShader: VERT, fragmentShader: TINT_FRAG,
      transparent: true, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
      blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: add ? T.OneFactor : T.DstColorFactor, blendDst: add ? T.OneFactor : T.ZeroFactor,
      blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
      polygonOffset: true, polygonOffsetFactor: OFFSET[0], polygonOffsetUnits: OFFSET[1],
    }), add ? 900.5 : 900);
    this.tint = layer(TINT.color, false);
    this.tintGlow = layer(TINT.emission, true);
    this.bench = layer(BENCH_TINT.color, false);
    this.benchGlow = layer(BENCH_TINT.emission, true);
    this.litAt = 0; this.unlitAt = -Infinity; // when the highlight last came on / went off (update's clock)
    const cv = stripeCanvas();
    this.stripeTex = cv ? this._texture(new T.CanvasTexture(cv)) : null;
    this.stripes = this._mesh(new T.ShaderMaterial({
      uniforms: { uMap: { value: this.stripeTex }, uColor: { value: new T.Vector3(...STRIPES.color) }, uAlpha: { value: STRIPES.alpha }, uShift: { value: 0 }, uLift: { value: STRIPES.lift } },
      vertexShader: STRIPE_VERT, fragmentShader: STRIPE_FRAG,
      transparent: true, depthWrite: false, depthTest: true, fog: false, toneMapped: false, blending: T.NormalBlending,
    }), 901);
    // the heal / skill ranges: the same material in their colour, sharing the texture and the scroll
    /** @param {readonly number[]} color */
    const stripeLayer = (color) => {
      const m = this._mesh(this.stripes.material.clone(), 901);
      m.material.uniforms = { ...this.stripes.material.uniforms, uColor: { value: new T.Vector3(...color) } };
      return m;
    };
    this.healStripes = stripeLayer(STRIPES.heal);
    this.skillStripes = stripeLayer(STRIPES.skill);
    this.overlapStripes = stripeLayer(STRIPES.overlap);
    this.keys = { tint: '', bench: '', stripes: '', healStripes: '', skillStripes: '', overlapStripes: '' };
    this.rev = 0; // bumped by every change of what is drawn (the board redraws: scene.js BOARD_REDRAW_MAX_S)
  }

  /** @param {ThreeObj} tex */
  _texture(tex) {
    const T = this.T;
    tex.wrapS = T.RepeatWrapping; tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.NoColorSpace ?? tex.colorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  /** @param {ThreeObj} material @param {number} order */
  _mesh(material, order) {
    const m = new this.T.Mesh(new this.T.BufferGeometry(), material);
    m.renderOrder = order;
    m.frustumCulled = false;
    m.visible = false;
    m.castShadow = false; m.receiveShadow = false;
    this.parent?.add?.(m);
    return m;
  }

  /**
   * @param {'tint' | 'bench' | 'stripes' | 'healStripes' | 'skillStripes' | 'overlapStripes'} which @param {unknown} tiles
   * @param {HeightAt | null | undefined} heightAt
   */
  _set(which, tiles, heightAt) {
    const mesh = this[which];
    const glow = which === 'tint' ? this.tintGlow : which === 'bench' ? this.benchGlow : null;
    const data = columnData(tiles, heightAt, !glow);
    const key = data ? Array.from(data.position).join(',') : '';
    if (key === this.keys[which]) return;
    this.keys[which] = key;
    this.rev++;
    const T = this.T;
    mesh.geometry.dispose();
    const g = new T.BufferGeometry();
    if (data) {
      g.setAttribute('position', new T.BufferAttribute(data.position, 3));
      g.setAttribute('uv', new T.BufferAttribute(data.uv, 2));
      g.setIndex(new T.BufferAttribute(data.index, 1));
    }
    const lit = this.lit;
    mesh.geometry = g;
    mesh.visible = !!data && (!!glow || !!this.stripes.material.uniforms.uMap.value);
    if (!glow) return;
    glow.geometry = g; // shared: disposed through `mesh`
    glow.visible = mesh.visible;
    if (lit && !this.lit) this.unlitAt = this.time;
    else if (!lit && this.lit && this.time - this.unlitAt > PULSE_KEEP_S) this.litAt = this.time;
    this._glow();
  }

  /** Deployable tiles of the dragged piece (null / [] clears). @param {unknown} tiles @param {HeightAt | null | undefined} heightAt */
  setTint(tiles, heightAt) { this._set('tint', tiles, heightAt); }

  /** Bench slots that take the dragged piece (null / [] clears). @param {unknown} tiles @param {HeightAt | null | undefined} heightAt */
  setBenchTint(tiles, heightAt) { this._set('bench', tiles, heightAt); }

  /**
   * Range preview tiles (null / [] clears); `heal` / `skill`: the heal-range / skill-range tiles, drawn blue / red;
   * `overlap`: a giant boss' tiles under a range.
   * @param {unknown} tiles @param {HeightAt | null | undefined} heightAt @param {unknown} [heal] @param {unknown} [skill] @param {unknown} [overlap]
   */
  setStripes(tiles, heightAt, heal = null, skill = null, overlap = null) {
    this._set('stripes', tiles, heightAt);
    this._set('healStripes', heal, heightAt);
    this._set('skillStripes', skill, heightAt);
    this._set('overlapStripes', overlap, heightAt);
  }

  /**
   * The client's stripe texture (replaces the procedural copy).
   * @param {{ width?: number, naturalWidth?: number } | null | undefined} img
   */
  setStripeImage(img) {
    if (!img || !(img.width || img.naturalWidth)) return;
    const tex = this._texture(new this.T.Texture(img));
    const old = this.stripes.material.uniforms.uMap.value;
    this.stripes.material.uniforms.uMap.value = tex;
    this.stripeTex = tex;
    this.rev++;
    if (old && old !== tex) old.dispose();
  }

  /** Deployable tiles or bench slots are lit. @returns {boolean} */
  get lit() { return this.tint.visible || this.bench.visible; }

  /** Something moves (the highlight pulses, the stripes scroll): the board draws every frame (scene.js). @returns {boolean} */
  get animated() { return this.lit || this.striped; }

  /** The emission of this moment. */
  _glow() {
    const k = pulse(this.time - this.litAt);
    for (const [mesh, { emission: e }] of /** @type {const} */ ([[this.tintGlow, TINT], [this.benchGlow, BENCH_TINT]])) mesh.material.uniforms.uTint.value.set(e[0] * k, e[1] * k, e[2] * k);
  }

  /** Some range stripes show. @returns {boolean} */
  get striped() { return this.stripes.visible || this.healStripes.visible || this.skillStripes.visible || this.overlapStripes.visible; }

  /** @param {number} t */
  update(t) {
    this.time = t;
    if (this.lit) this._glow();
    // one uniform object shared by the stripe layers
    if (this.striped) this.stripes.material.uniforms.uShift.value = -((t * STRIPES.speed) % 1);
  }

  dispose() {
    for (const m of [this.tint, this.tintGlow, this.bench, this.benchGlow, this.stripes, this.healStripes, this.skillStripes, this.overlapStripes]) {
      this.parent?.remove?.(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    this.stripeTex?.dispose?.();
  }
}
