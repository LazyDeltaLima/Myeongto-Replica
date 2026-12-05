// render/board3d/scene.js — the official 卫戍协议 board as a real three.js scene (DESIGN §15), rendered on its own
// canvas UNDER the Pixi canvas (units, FX, highlights, HP bars stay in Pixi). One camera model drives both layers:
// render/projection.js `syncThreeCamera` makes the three.js PerspectiveCamera project exactly like the Pixi one.
//
//   const board = new BoardScene(THREE, pack, { canvas, quality })   (pack = load.js loadBoardPack)
//   board.setStage(stage)            geometry from the stage grid (layout.js) + devices + gates + terrain
//   board.setArea(rects)             the built areas (layout.js AREAS / areaFor: normal field + pen, 联防, boss)
//   board.setFocus(rect)             the lit field (others fade, animated)
//   board.setBattleRect(rect|null)   crates / turrets inside a running battle are sim units: static ones hide
//   board.setBrokenCannons(keys)     the 盐坨子炮 broken in the running battle: their models are gone
//   board.createDevice()             → handle { update(cam, { x, y, z, size, height, top, side, alpha, rot }), mesh: null, destroy() }
//                                      (render/units.js DeviceView boxes, drawn as the official crate mesh)
//   board.flashObjective(r, c)       leak flash of a blue objective box
//   board.render(cam, timeSec)       sync the camera, animate, draw → false when nothing it shows changed (the canvas
//                                      keeps its last picture, BOARD_REDRAW_MAX_S) or the context is lost
//   board.warm() → Promise           shaders compiled and textures uploaded before the first draw (WARM_MAX_MS at most)
//   opts.loadOfficial(stageId, { retry, partial }) → Promise<official scene | null> (official.js loadOfficialScene; rejects
//                                      while incomplete: tried again after OFFICIAL_RETRY_MS, opts.onOfficialMissing): when a stage has
//                                      an extracted official scene (docs/local/official-scenes.md) it replaces the procedural tiles,
//                                      background and shadows; gates, field edges, devices and terrain FX stay. A loaded
//                                      scene is built and warmed off screen first (shaders compiled, textures uploaded one
//                                      per frame, WARM_MAX_MS at most) while the procedural board stays (_warmOfficial)
//   board.resize(w, h, dpr) · board.stats() · board.destroy()
//
// Draw calls: board (tiles + blocks + platforms, merged, MT_autochess), the pen's glass hatches (glassMaterial),
// static crates (merged, same material),
// decals (MT_autochess_common), fence pipes, blowers (merged, unlit), gate boxes (additive + alpha, merged per
// material), cyan field edges, terrain overlays (≤ 4), background plane + its shadow catcher — ~12–16 in total.
// The key light's shadow map is rendered only when the geometry changes (autoUpdate off).

import { buildBoard, objToBoard, boxProjectUV, ROWS, colsOf, DEVICE_H, AREAS } from './layout.js';
import { surfaceUV } from './atlas.js';
import {
  focusUniforms, makeTexture, boardMaterial, glassMaterial, decalMaterial, pipeMaterial, unlitMaterial, gateMaterial, glowMaterial,
  waterMaterial, mireMaterial, infectionMaterial, smogMaterial, dashTexture, environmentMap,
} from './materials.js';
import { syncThreeCamera } from '../projection.js';
import { buildOfficialScene, OFFICIAL_DEVICE } from './official.js';
import { TileOverlay } from './tileOverlay.js'; // local patch: official deploy tint / range stripes (LOCAL-PATCH.md 「배치 UI」)
import { InfectionFx } from './infection.js'; // local patch: the 活性源石 tile effect (LOCAL-PATCH.md 「공식 맵 렌더링」)

/**
 * @import { Three, ThreeObj } from './materials.js'
 * @import { BoardPack } from './load.js'
 * @import { Rect } from './layout.js'
 * @import { SceneData } from './official.js'
 * @import { Camera } from '../projection.js'
 * @typedef {{ position: Float32Array, normal?: Float32Array | null, uv?: Float32Array | null, color?: Float32Array | null,
 *   index: Uint16Array | Uint32Array }} MeshData board-space mesh arrays (layout.js Geom, obj.js parseObj)
 * @typedef {ReturnType<typeof buildBoard>} Board
 * @typedef {{ id?: string, highlandHeight?: unknown, rows?: unknown[], devices?: unknown[],
 *   _wide?: number, _side?: string, [key: string]: unknown }} StageIn a data/stages.json entry: the fields read here (layout.js buildBoard reads the rest)
 * @typedef {ReturnType<typeof buildOfficialScene>} OfficialBuilt
 * @typedef {Record<string, ThreeObj | null>} Meshes the board's meshes by part
 * @typedef {{ x: number, y: number, z: number, size?: number, height?: number, alpha?: number, tint?: number, key?: string,
 *   top?: string, clip?: { name?: string, t?: number } | null }} DeviceBox render/units.js DeviceView's box of a battle device
 * @typedef {{ mesh: null, board: BoardScene, readonly destroyed: boolean, update(cam: unknown, b: DeviceBox | null | undefined): void,
 *   destroy(): void, clipDur?: (name: string) => number }} DeviceHandle a battle device's handle (createDevice)
 */

/** Lighting rig (tuned against the official screenshots: bright even tops, darker sides, soft shadows). */
export const LIGHTING = Object.freeze({
  key: { color: 0xfff1df, intensity: 2.6, dir: [-5.2, -3.4, 10] },
  hemi: { sky: 0xe4ecf4, ground: 0x4a5058, intensity: 0.6 },
  env: 1.0,
  emissive: 0.25,
  roughness: 0.78,
  shadow: { size: 2048, radius: 3, bias: -0.0004, normalBias: 0.025 },
  exposure: 1.0,
  // the clear colour is the fog colour: the far background fades into the void without a visible edge
  clear: 0x0c1114,
  fog: { color: 0x0c1114, near: 17, far: 36 },
  // S_Background_common (100 × 0.4316 = 43.16 tiles); `tiles` × `tiles` mirrored copies around it so no framing
  // (21:9, 4:3, portrait fit, camera flights) sees past its edge
  bg: { z: -8, size: 43.16, color: 0.713, dim: 0.8, tiles: 3 },
});

/**
 * Delays (ms) before the official stage scene is loaded again after a load that missed something (a dropped request on a
 * phone); after the last one the scene is drawn with what loaded (official.js loadOfficialScene `partial`).
 */
export const OFFICIAL_RETRY_MS = Object.freeze([2000, 6000, 15000, 30000]);
/** The longest wait (ms) for a loaded official scene's shaders and textures before it replaces the board anyway. */
export const WARM_MAX_MS = 8000;
/**
 * 2026-10-31 (an iPhone run at 「高」: GPU-bound late rounds): render() draws the board again only when something it shows
 * can have changed — the camera or the size, a rebuild (_touch), the focus easing, a leak flash, a shadow map to render,
 * battle devices, an overlay change, or an animated material on screen (water, mire, infection, smog, the official
 * scene's water, the range stripes, the 活性源石 effect); otherwise the canvas keeps its last picture. Still drawn at least
 * this often (s of the render clock): a change the checks miss shows late by at most this much.
 */
export const BOARD_REDRAW_MAX_S = 1;
/** The focus falloff snaps to its target closer than this (tiles, summed over the 4 edges; a fraction of a pixel). */
const FOCUS_SNAP = 0.002;

/** Additive gain of the gate boxes at the curve's mean (tuned against the official screenshots). */
export const GATE_GAIN = 0.6;
/**
 * local patch (LOCAL-PATCH.md 「공식 맵 렌더링」): the gates as the client's tile effects draw them (battle/prefabs/effects/
 * tile.ab — the scene's Tile `_effect` "tile_start" / "tile_end"; [pack]map.ab's start_box / end_box are only the art):
 * tile_start = Start_down / Start_up / Start_back additive [opt]start_end_add + Start_up AGAIN alpha-blended
 * [opt]start_end_ab (the solid red 255,51,51 of the merged texture), tile_end = its Start_up1 both additive and
 * alpha-blended; _TintColor 1 everywhere and no animated tint (the KR capture: red lines ≈ 229,63,60, cyan ≈ 136,226,249
 * — ours were pink-white 255,180,200 and saturated blue 53,162,254). Additive gains [추정] fitted to that capture.
 */
export const GATE_ADD = Object.freeze({ start: 0.2, end: 0.5 });
/** [추정] The start box's colour: the KR capture draws its warning triangle and corner dashes red as well (every
 *  merged_textures variant has them white) — a red tint fitted to its lines (≈ 253,47,62). */
export const GATE_START_TINT = Object.freeze([1, 0.22, 0.25]);

/** Gate pulse: the official clip's _TintColor.a curve (2 s loop, 0.134 → 0.229 → 0.134) scaled to our intensity. @param {number} t @param {number} [phase] */
export function gatePulse(t, phase = 0) {
  const k = 0.5 - 0.5 * Math.cos(((t / 2 + phase) % 1) * Math.PI * 2);
  return 0.134 + (0.229 - 0.134) * k;
}

/** @param {readonly Rect[] | null | undefined} list */
const areaKey = (list) => (list || []).map((a) => `${a.r0},${a.r1},${a.c0},${a.c1}`).sort().join(';');

/** @param {readonly MeshData[]} list */
const mergeInto = (list) => {
  // concatenate { position, normal, uv, color?, index } records
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.position.length / 3; ni += g.index.length; }
  const position = new Float32Array(nv * 3), normal = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), color = new Float32Array(nv * 3);
  const index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let vo = 0, io = 0;
  for (const g of list) {
    const n = g.position.length / 3;
    position.set(g.position, vo * 3);
    if (g.normal) normal.set(g.normal, vo * 3);
    if (g.uv) uv.set(g.uv, vo * 2);
    if (g.color) color.set(g.color, vo * 3); else color.fill(1, vo * 3, (vo + n) * 3);
    for (let i = 0; i < g.index.length; i++) index[io + i] = g.index[i] + vo;
    vo += n; io += g.index.length;
  }
  return { position, normal, uv, color, index };
};

/**
 * Apply a 4×4-free transform (scale s, rotate about z by `rot` quarter turns, translate) to board-space data.
 * @template {MeshData} M
 * @param {M} src @param {{ x?: number, y?: number, z?: number, s?: number, sz?: number, rot?: number }} opts
 */
function placeMesh(src, { x = 0, y = 0, z = 0, s = 1, sz = s, rot = 0 }) {
  const p = src.position, n = src.normal;
  const pos = new Float32Array(p.length), nrm = n ? new Float32Array(n.length) : null;
  const a = rot * Math.PI / 2, ca = Math.round(Math.cos(a)), sa = Math.round(Math.sin(a));
  for (let i = 0; i < p.length; i += 3) {
    const px = p[i] * s, py = p[i + 1] * s;
    pos[i] = x + px * ca - py * sa; pos[i + 1] = y + px * sa + py * ca; pos[i + 2] = z + p[i + 2] * sz;
    if (nrm) { nrm[i] = /** @type {Float32Array} */ (n)[i] * ca - /** @type {Float32Array} */ (n)[i + 1] * sa; nrm[i + 1] = /** @type {Float32Array} */ (n)[i] * sa + /** @type {Float32Array} */ (n)[i + 1] * ca; nrm[i + 2] = /** @type {Float32Array} */ (n)[i + 2]; }
  }
  return { ...src, position: pos, normal: nrm };
}

/**
 * Grow a textured plane `k`× about (cx, cy) keeping its texel density: positions scale by k, UVs scale by k about
 * the texture centre (0..1 → (1−k)/2..(1+k)/2), so a MirroredRepeat texture tiles seamlessly around the original.
 * @template {MeshData} M
 * @param {M} src @param {number} cx @param {number} cy @param {number} [k]
 */
export function extendPlane(src, cx, cy, k = 1) {
  if (!(k > 1) || !src || !src.position) return src;
  const p = src.position, pos = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) { pos[i] = cx + (p[i] - cx) * k; pos[i + 1] = cy + (p[i + 1] - cy) * k; pos[i + 2] = p[i + 2]; }
  let uv = src.uv;
  if (uv) { uv = new Float32Array(/** @type {Float32Array} */ (src.uv).length); for (let i = 0; i < uv.length; i++) uv[i] = 0.5 + (/** @type {Float32Array} */ (src.uv)[i] - 0.5) * k; }
  return { ...src, position: pos, uv };
}

/** Quarter turns (counter-clockwise about +z) that point the wind device's outlet (−x in the mesh) along `dir`. */
export const DIR_TURNS = /** @type {Readonly<Record<string, number>>} */ (Object.freeze({ LEFT: 0, DOWN: 1, RIGHT: 2, UP: 3 }));

export class BoardScene {
  /**
   * @param {Three} THREE three.js module
   * @param {BoardPack | null | undefined} pack load.js loadBoardPack result
   * @param {{ canvas?: HTMLCanvasElement, quality?: string, antialias?: boolean, renderer?: ThreeObj,
   *   preserveDrawingBuffer?: boolean, shadows?: boolean, environment?: boolean, official?: boolean,
   *   loadOfficial?: (stageId: string, o: { retry: boolean, partial: boolean }) => SceneData | null | Promise<SceneData | null>, officialRetryMs?: number[],
   *   onOfficial?: (scene: ThreeObj | null) => void, onOfficialMissing?: (stageId: string, why: string, tries: number) => void }} [opts]
   *   the header's opts
   */
  constructor(THREE, pack, opts = {}) {
    this.THREE = THREE;
    this.pack = pack;
    this.opts = opts;
    this.destroyed = false;
    this.lost = false;
    const T = THREE;
    this.renderer = opts.renderer || new T.WebGLRenderer({
      canvas: opts.canvas, antialias: opts.antialias ?? true, alpha: false, stencil: false, depth: true,
      powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserveDrawingBuffer,
    });
    const R = this.renderer;
    R.outputColorSpace = T.SRGBColorSpace;
    R.toneMapping = T.NoToneMapping;
    R.setClearColor(LIGHTING.clear, 1);
    R.shadowMap.enabled = opts.shadows !== false;
    R.shadowMap.type = T.PCFShadowMap;
    R.shadowMap.autoUpdate = false;
    this.canvas = R.domElement;
    this._onLost = (/** @type {Event} */ e) => { e.preventDefault?.(); this.lost = true; };
    this.canvas.addEventListener?.('webglcontextlost', this._onLost);

    this.scene = new T.Scene();
    this.scene.fog = new T.Fog(LIGHTING.fog.color, LIGHTING.fog.near, LIGHTING.fog.far);
    this.camera = new T.PerspectiveCamera(40, 16 / 9, 0.5, 120);
    this.focus = focusUniforms(T);
    if (opts.environment !== false) {
      try {
        this.envMap = environmentMap(T, R);
        if (this.envMap) {
          this.scene.environment = this.envMap;
          this.scene.environmentIntensity = LIGHTING.env;
          this.scene.environmentRotation?.set?.(-Math.PI / 2, 0, 0);
        }
      } catch { this.envMap = null; }
    }
    this.focusTarget = null;
    const aniso = Math.min(8, R.capabilities?.getMaxAnisotropy?.() || 1);
    const img = pack?.images || {};
    this.tex = {
      D: makeTexture(T, img.D, { aniso }), N: makeTexture(T, img.N, { srgb: false, aniso }), R: makeTexture(T, img.R, { srgb: false, aniso }),
      E: makeTexture(T, img.E, { aniso }), common: makeTexture(T, img.common, { aniso }), commonE: makeTexture(T, img.commonE, { aniso }),
      BG: makeTexture(T, img.BG, { aniso }), wind: makeTexture(T, img.wind, { aniso }), gate: makeTexture(T, img.gate, {}),
      waterN: makeTexture(T, img.waterN, { srgb: false, repeat: true }), caustics: makeTexture(T, img.caustics, { srgb: false, repeat: true }),
      noise: makeTexture(T, img.noise, { srgb: false, repeat: true }),
    };
    if (this.tex.BG) { this.tex.BG.wrapS = T.MirroredRepeatWrapping; this.tex.BG.wrapT = T.MirroredRepeatWrapping; }
    this.mat = {
      board: boardMaterial(T, this.tex, this.focus, { emissive: LIGHTING.emissive, roughness: LIGHTING.roughness }),
      glass: glassMaterial(T, this.tex, this.focus, { emissive: LIGHTING.emissive, roughness: LIGHTING.roughness }),
      decal: this.tex.common ? decalMaterial(T, this.tex, this.focus) : null,
      pipe: pipeMaterial(T, this.focus),
      bg: this.tex.BG ? unlitMaterial(T, this.tex.BG, new T.Color().setScalar(LIGHTING.bg.color * LIGHTING.bg.dim)) : new T.MeshBasicMaterial({ color: 0x1a1d1f }),
      wind: this.tex.wind ? unlitMaterial(T, this.tex.wind) : null,
      gateStartAdd: this.tex.gate ? gateMaterial(T, this.tex.gate, { additive: true, tint: GATE_START_TINT }) : null, // local patch: tint
      gateStartAb: this.tex.gate ? gateMaterial(T, this.tex.gate, { additive: false, tint: GATE_START_TINT }) : null, // local patch
      gateEndAdd: this.tex.gate ? gateMaterial(T, this.tex.gate, { additive: true }) : null,
      gateEndAb: this.tex.gate ? gateMaterial(T, this.tex.gate, { additive: false }) : null,
      edge: glowMaterial(T, dashTexture(T)),
      water: waterMaterial(T, this.tex, this.focus),
      mire: mireMaterial(T, this.tex, this.focus),
      infection: infectionMaterial(T, this.tex, this.focus),
      smog: smogMaterial(T, this.tex, this.focus),
      shadowCatcher: new T.ShadowMaterial({ opacity: 0.32, color: 0x000000 }),
    };
    /** @type {Record<string, unknown>} */ (this.mat).crateFade = null;
    // lights
    const hemi = new T.HemisphereLight(LIGHTING.hemi.sky, LIGHTING.hemi.ground, LIGHTING.hemi.intensity);
    hemi.position.set(0, 0, 1);
    this.scene.add(hemi);
    const key = new T.DirectionalLight(LIGHTING.key.color, LIGHTING.key.intensity);
    key.castShadow = R.shadowMap.enabled;
    key.shadow.mapSize.set(LIGHTING.shadow.size, LIGHTING.shadow.size);
    key.shadow.radius = LIGHTING.shadow.radius;
    key.shadow.bias = LIGHTING.shadow.bias;
    key.shadow.normalBias = LIGHTING.shadow.normalBias;
    this.scene.add(key, key.target);
    this.key = key;
    this.hemi = hemi;
    // static board geometry (rebuilt by setStage / setArea) and the battle device meshes (owned by render/units.js
    // DeviceView handles: they must survive a rebuild — a camera flight between areas rebuilds mid-battle)
    this.root = new T.Group();
    this.dynamic = new T.Group();
    this.officialRoot = new T.Group();   // official scene meshes: kept across area rebuilds of the same stage
    this.scene.add(this.root, this.dynamic, this.officialRoot);
    /** @type {string | null} */
    this.stageKey = null;
    /** @type {StageIn | null} data/stages.json entry */
    this.stage = null;
    this.area = AREAS.normal;
    this.areaKey = areaKey(AREAS.normal);
    /** @type {Rect | null} */
    this.battleRect = null;
    /** @type {Set<DeviceHandle>} */
    this.devices = new Set();
    /** @type {{ r: number, c: number, t: number }[]} */
    this.flashes = [];
    this.time = 0;
    this.size = { w: 1, h: 1, dpr: 1 };
    this.camVersion = -1;
    /** @type {Camera | null} */
    this.camRef = null;
    this.frames = 0;
    this.skipped = 0;                // render() calls that kept the last picture (BOARD_REDRAW_MAX_S)
    this._rev = 0;                   // bumped by every rebuild (_touch)
    /** @type {{ rev: number, cam: Camera, camVersion: number, t: number, flash: number, ov: number, inf: number } | null} */
    this._drawn = null;              // what the last draw showed: { rev, cam, camVersion, t, flash, eased, ov, inf }
    this.lastMs = 0;
    /** @type {ReturnType<typeof boxProjectUV<MeshData>> | null} */
    this._crateGeom = null;
    /** @type {Map<string, SceneData | null>} */
    this.officialData = new Map();   // stageId → loaded official scene (null: none / failed)
    /** @type {Set<string>} */
    this.officialPending = new Set();
    /** @type {Set<ReturnType<typeof setTimeout>>} */
    this._officialTimers = new Set(); // pending retries of an official scene that was not loaded whole
    /** @type {OfficialBuilt | null} */
    this.officialBuilt = null;
    /** @type {OfficialBuilt | null} */
    this._officialWarm = null;       // an official scene built and warmed off screen, until setStage takes it (_warmOfficial)
    this.overlay = new TileOverlay(T, this.scene); // local patch
    this.infectionFx = new InfectionFx(T, this.scene); // local patch
  }

  // ---- geometry ----------------------------------------------------------------------------------------------

  /** @param {MeshData} data */
  _geometry(data) {
    const T = this.THREE;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(data.position, 3));
    if (data.normal) g.setAttribute('normal', new T.BufferAttribute(data.normal, 3));
    if (data.uv) g.setAttribute('uv', new T.BufferAttribute(data.uv, 2));
    if (data.color) g.setAttribute('color', new T.BufferAttribute(data.color, 3));
    g.setIndex(new T.BufferAttribute(data.index, 1));
    if (!data.normal) g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }

  /**
   * @param {MeshData | null | undefined} data @param {ThreeObj | null | undefined} material
   * @param {{ cast?: boolean, receive?: boolean, order?: number }} [opts]
   */
  _mesh(data, material, { cast = true, receive = true, order = 0 } = {}) {
    if (!data || !material || !(data.index?.length > 0)) return null;
    const m = new this.THREE.Mesh(this._geometry(data), material);
    m.castShadow = cast; m.receiveShadow = receive; m.renderOrder = order;
    m.matrixAutoUpdate = false; m.updateMatrix();
    this.root.add(m);
    return m;
  }

  /** The board changed: the next render() draws. */
  _touch() { this._rev++; }

  _dropOfficial() {
    if (!this.officialBuilt) return;
    this._touch();
    for (const m of this.officialBuilt.meshes) this.officialRoot.remove(m);
    this.officialBuilt.dispose();
    this.officialBuilt = null;
    if (!this.destroyed) this.opts.onOfficial?.(null);
  }

  _clear() {
    for (const ch of [...this.root.children]) {
      this.root.remove(ch);
      // official device models share the official scene's geometry (it disposes it): removed only
      if (ch.userData?.officialDevice) continue;
      ch.traverse?.((/** @type {ThreeObj} */ o) => { if (o.geometry) o.geometry.dispose(); });
    }
    /** @type {ThreeObj[]} */
    this._officialStatic = [];
    /** @type {ThreeObj[]} */
    this._officialCrates = [];
    /** @type {Meshes} */
    this.meshes = {};
  }

  /** The crate mesh in board space (s_common_box_01 when loaded, else a unit chamfer-free box), UVs on D. */
  crateGeometry() {
    if (this._crateGeom) return this._crateGeom;
    const uv = this.pack?.uv || {};
    const obj = this.pack?.meshes?.crate;
    /** @type {MeshData} */
    let base;
    if (obj && obj.normal) base = objToBoard(obj, 0.01);
    else base = boxData(0.9, 0.675);
    this._crateGeom = boxProjectUV(base, uv.crateTop || { src: 'D', rect: [1222, 1938, 134, 108] }, uv.crateSide || { src: 'D', rect: [1087, 1938, 134, 108] });
    this._crateGeom.color = null;
    return this._crateGeom;
  }

  /** Built areas (inclusive tile rects): rebuilds when they change. @param {readonly Rect[] | null | undefined} rects */
  setArea(rects) {
    const list = Array.isArray(rects) && rects.length ? rects : AREAS.normal;
    const k = areaKey(list);
    if (k === this.areaKey) return false;
    this.area = list;
    this.areaKey = k;
    this._touch();
    if (this.stage) { this.stageKey = null; this.setStage(this.stage); }
    return true;
  }

  /** Rebuild everything for a stage (no-op when the same stage object/grid is set again). @param {StageIn | null | undefined} stage data/stages.json entry */
  setStage(stage) {
    if (this.destroyed) return;
    const key = stage ? `${stage.id || ''}|${stage._side || ''}|${stage.highlandHeight ?? ''}|${(stage.rows || []).join('/')}|${JSON.stringify(/** @type {Array<{ key?: string, pos?: number[], active?: boolean, dir?: string }>} */ (stage.devices || []).map((d) => [d.key, d.pos, d.active, d.dir]))}` : '';
    if (key === this.stageKey) return;
    this.stageKey = key;
    this.stage = stage || null;
    this._touch();
    this._clear();
    this.infectionFx?.setTiles(null); // local patch
    if (!stage) return;
    const board = buildBoard(stage, { uv: this.pack?.uv || null, area: this.area });
    this.board = board;
    /** @type {Meshes} */
    const M = this.meshes = {};
    const official = this._officialFor(stage);
    if (this.officialBuilt && this.officialBuilt.stageId !== official?.stageId) this._dropOfficial();
    if (official) {
      // the official scene: the whole island as the client built it (tiles, props, surroundings, baked light)
      if (!this.officialBuilt) {
        const built = this._takeWarm(official.stageId)
          || buildOfficialScene(this.THREE, official, this.focus, { aniso: Math.min(8, this.renderer.capabilities?.getMaxAnisotropy?.() || 1) });
        for (const m of built.meshes) this.officialRoot.add(m);
        this.officialBuilt = built;
        this.opts.onOfficial?.({ stageId: built.stageId, highland: built.highland, platform: built.devices?.top(OFFICIAL_DEVICE.platform) ?? null,
          waterPlatform: built.devices?.top(OFFICIAL_DEVICE.waterPlatform) ?? null, camera: built.camera ?? null });
      }
      // the 8-player mode's wide 联防 field (render/app.js shows the stage widened): a second copy of the island
      const copy = this.officialBuilt.setWide?.(stage._wide || 0);
      if (copy && copy.parent !== this.officialRoot) this.officialRoot.add(copy);
      this.officialBuilt.setSide?.(stage._side);   // 规程: the enemy area or the right-hand field beside the own one
      this.officialBuilt.setArea(this.area);
      this._buildDevices(board);
      this._buildGates(board);
      // local patch (LOCAL-PATCH.md 「공식 맵 렌더링」): the official scene carries the 活性源石 tile's own decal (frame,
      // dashed rings, crystal, WARNING sticker — user KR capture 2026-10-07) on a plain floor — the procedural crust is not
      // drawn over it; nor are the cyan field edges, which the official board has none of
      this._buildTerrain(board, { water: false, infection: false });
      this.infectionFx?.setTiles(board.terrain.infection.map(([r, c]) => [r, c, 0])); // its map_promote_01 instead
      this._fitShadow(board);
      this.renderer.shadowMap.needsUpdate = true;
      return;
    }
    M.board = this._mesh(board.buckets.board, this.mat.board);
    M.glass = this._mesh(board.buckets.glass, this.mat.glass);
    M.decal = this._mesh(board.buckets.decal, this.mat.decal, { cast: false });
    M.pipe = this._mesh(board.buckets.pipe, this.mat.pipe);
    this._buildDevices(board);
    this._buildGates(board);
    this._buildEdges(board);
    this._buildTerrain(board);
    this._buildBackground(board);
    this._fitShadow(board);
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** The loaded official scene of `stage` (null while loading / none); starts the load once per stage. @param {StageIn | null | undefined} stage */
  _officialFor(stage) {
    const id = stage?.id;
    const load = this.opts.loadOfficial;
    if (!id || typeof load !== 'function' || this.opts.official === false) return null;
    if (this.officialData.has(id)) return this.officialData.get(id);
    if (!this.officialPending.has(id)) this._loadOfficial(id, 0);
    return null;
  }

  /**
   * Load the official scene of stage `id`. A scene that could not be loaded whole (official.js rejects: a texture
   * missing would draw black) leaves the procedural board meanwhile and is tried again after OFFICIAL_RETRY_MS
   * (`retry`: only what failed); the last try settles for what loaded (`partial`: a file the server lacks never comes).
   * @param {string} id @param {number} tries
   */
  _loadOfficial(id, tries) {
    this.officialPending.add(id);
    const delays = this.opts.officialRetryMs || OFFICIAL_RETRY_MS;
    const last = tries >= delays.length;
    Promise.resolve().then(() => /** @type {NonNullable<typeof this.opts.loadOfficial>} */ (this.opts.loadOfficial)(id, { retry: tries > 0, partial: last })).then((data) => ({ data }), (err) => ({ err })).then(/** @param {{ data?: SceneData | null, err?: { message?: unknown } | null }} res */ ({ data, err }) => {
      if (this.destroyed) return;
      if (err && !last) {
        this.opts.onOfficialMissing?.(id, String(err?.message || err), tries + 1);
        const t = setTimeout(() => { this._officialTimers.delete(t); if (!this.destroyed) this._loadOfficial(id, tries + 1); }, delays[tries]);
        this._officialTimers.add(t);
        return;
      }
      if (!data) { this.officialPending.delete(id); this.officialData.set(id, null); return; }
      // still pending while it warms: setStage keeps the procedural board meanwhile and does not load it again
      this._warmOfficial(data).then((built) => {
        this.officialPending.delete(id);
        if (this.destroyed) { built?.dispose(); return; }
        this.officialData.set(id, data);
        this._takeWarm();
        this._officialWarm = built;
        if (this.stage?.id === id) { this.stageKey = null; this.setStage(this.stage); }
      });
    });
  }

  /**
   * Build a loaded official scene off screen and let the GPU prepare it before it replaces the board: its shader
   * programs compiled (`compileAsync`: in parallel where the browser has KHR_parallel_shader_compile) and its textures
   * uploaded one per frame. Swapped in at once, the first frame after the swap compiled and uploaded the whole island
   * and rendered its shadow map together — an iPhone report saw the field stall for seconds right after it appeared,
   * when the scene arrived. Resolves the built scene (null when it could not be built: setStage builds it then), after
   * WARM_MAX_MS at the latest; never rejects.
   * @param {SceneData} data
   * @returns {Promise<OfficialBuilt | null>}
   */
  _warmOfficial(data) {
    let built;
    try { built = buildOfficialScene(this.THREE, data, this.focus, { aniso: Math.min(8, this.renderer.capabilities?.getMaxAnisotropy?.() || 1) }); } catch { return Promise.resolve(null); }
    const hold = new this.THREE.Group();
    for (const m of built.meshes) hold.add(m);
    return this._prepare(hold).then(() => {
      for (const m of built.meshes) hold.remove(m);
      return built;
    });
  }

  /**
   * Let the GPU prepare the board before its first draw: the shader programs compiled and the textures uploaded one per
   * frame (_prepare). The view keeps the 2D board on screen meanwhile (render/app.js enable3d): the first frame of a new
   * 3D board compiled every program of the scene at once. Resolves after WARM_MAX_MS at the latest; never rejects.
   * @returns {Promise<void>}
   */
  warm() { return this.destroyed ? Promise.resolve() : this._prepare(this.scene, null); }

  /**
   * Compile the programs of the meshes under `obj` as they will be drawn in this.scene (`compileAsync`: in parallel
   * where the browser has KHR_parallel_shader_compile), then upload their textures one per animation frame. Resolves
   * when done, at WARM_MAX_MS at the latest, or at once when the renderer has neither; never rejects.
   * @param {ThreeObj} obj @param {ThreeObj | null} [target] the scene `obj` will be drawn in (default this.scene; null: `obj` itself)
   */
  _prepare(obj, target = this.scene) {
    const R = this.renderer;
    const textures = new Set();
    obj.traverse?.((/** @type {ThreeObj} */ o) => {
      for (const mat of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
        for (const v of Object.values(mat)) if (v?.isTexture) textures.add(v);
        for (const u of Object.values(mat.uniforms || {})) if (u?.value?.isTexture) textures.add(u.value);
      }
    });
    /** @returns {Promise<void>} */
    const nextFrame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));
    const work = (async () => {
      if (typeof R.compileAsync === 'function') await R.compileAsync(obj, this.camera, target || obj);
      if (typeof R.initTexture !== 'function') return;
      for (const t of textures) {
        if (this.destroyed || this.lost) return;
        await nextFrame();
        R.initTexture(t);
      }
    })().catch(() => {});
    /** @type {ReturnType<typeof setTimeout> | null} */
    let timer = null;
    const cap = new Promise((r) => { timer = setTimeout(r, WARM_MAX_MS); });
    return Promise.race([work, cap]).then(() => { clearTimeout(/** @type {ReturnType<typeof setTimeout>} */ (timer)); });
  }

  /** The warmed official scene (built off screen) of `stageId`, taken once; one of another stage is disposed. @param {string} [stageId] */
  _takeWarm(stageId) {
    const w = this._officialWarm;
    this._officialWarm = null;
    if (w && stageId != null && w.stageId === stageId) return w;
    w?.dispose();
    return null;
  }

  /** The official scene's HIGH tile height for stage `id` (null: not drawn from an official scene). @param {string} id */
  highlandFor(id) { return this.officialBuilt && this.officialBuilt.stageId === id ? this.officialBuilt.highland : null; }

  /** The official 射击台 plate height for stage `id` (null: not drawn from an official scene or no device models). @param {string} id */
  platformFor(id) { return this.officialBuilt && this.officialBuilt.stageId === id ? (this.officialBuilt.devices?.top(OFFICIAL_DEVICE.platform) ?? null) : null; }

  /**
   * The official 特制水上平台 deck height for stage `id` (null: not drawn from an official scene or no device model).
   * @param {string} id
   */
  waterPlatformFor(id) { return this.officialBuilt && this.officialBuilt.stageId === id ? (this.officialBuilt.devices?.top(OFFICIAL_DEVICE.waterPlatform) ?? null) : null; }

  /** Is the current stage drawn from its official scene? */
  get official() { return !!this.officialBuilt; }

  /** The official device models (official.js devices: scene/devices) when the stage is drawn from its official scene. */
  get _officialDevices() { return this.officialBuilt?.devices || null; }

  /** @param {Board} board */
  _buildDevices(board) {
    /** @type {MeshData[]} */
    const crates = [], /** @type {MeshData[]} */ blowers = [];
    /** @type {import('./layout.js').BoardDevice[]} */
    this.staticCrates = [];
    // local patch (LOCAL-PATCH.md 「공식 스테이지 3D 씬」): with the official scene the procedural board mesh (where the
    // 射击台 and 特制水上平台 slabs lived) is not drawn; the client's own device models stand on their tiles instead
    // (特制水上平台: upstream 205f3bb7 found 战场#05's water platforms missing; 封印的地面 has no client model; 土石结构:
    // the wall's pieces + its strengthened mesh effect, scene_extract.py DEVICE_EFFECT_MESHES)
    const OD = this._officialDevices;
    // (setStage can re-enter through onOfficial → the app's setStage: drop what an inner build placed)
    for (const g of this._officialStatic || []) this.root.remove(g);
    this._officialStatic = [];
    if (OD) {
      const seen = new Set();  // board.devices may list a tile twice (a device of two overlapping areas)
      for (const d of board.devices) {
        const key = d.kind === 'platform' || d.kind === 'waterPlatform' || d.kind === 'mound' || d.kind === 'cannon' ? /** @type {Readonly<Record<string, string>>} */ (OFFICIAL_DEVICE)[d.kind] : null;
        if (!key || !OD.has(key) || seen.has(`${d.r},${d.c}`)) continue;
        seen.add(`${d.r},${d.c}`);
        const g = /** @type {ThreeObj} */ (OD.mesh(key));
        g.position.set(d.c, d.r, d.z0);
        // the 盐坨子炮 model as exported faces DOWN (its barrel toward −row), the way all four of m10 face; another
        // direction turns it about the up axis
        if (d.kind === 'cannon') {
          g.rotation.z = /** @type {Record<string, number>} */ ({ DOWN: 0, RIGHT: Math.PI / 2, UP: Math.PI, LEFT: -Math.PI / 2 })[d.dir] ?? 0;
          g.userData.cannon = `${d.c},${d.r}`;   // (setBrokenCannons)
        }
        this._addOfficialDevice(g);
      }
      this._showCannons();
    }
    const wind = this.pack?.meshes?.blower ? objToBoard(this.pack.meshes.blower, 1) : null;
    for (const d of board.devices) {
      if (d.kind === 'crate') this.staticCrates.push(d);
      else if (d.kind === 'blower' && wind && this.mat.wind) blowers.push(placeMesh(wind, { x: d.c, y: d.r, z: d.z0 + 0.078, rot: DIR_TURNS[d.dir] ?? 0 }));
      else if (d.kind === 'platform' || d.kind === 'waterPlatform') { /* procedural: in the board mesh (layout.js slabDevice); official: above */ }
      else if (d.kind === 'blower' || d.kind === 'turret') crates.push(placeMesh(boxWithTop(this.pack?.uv, d.kind), { x: d.c, y: d.r, z: d.z0 }));
      else if (d.kind === 'mound' && !OD?.has(OFFICIAL_DEVICE.mound)) crates.push(placeMesh(this.crateGeometry(), { x: d.c, y: d.r, z: d.z0, s: 0.95, sz: 0.55 }));
      else if (d.kind === 'bush') crates.push(placeMesh(bushData(), { x: d.c, y: d.r, z: d.z0 }));
    }
    if (blowers.length) /** @type {Meshes} */ (this.meshes).blowers = this._mesh(mergeInto(blowers), this.mat.wind, { receive: false });
    if (crates.length) /** @type {Meshes} */ (this.meshes).props = this._mesh(mergeInto(crates), this.mat.board);
    this._rebuildCrates();
  }

  /**
   * A static official device model (Group) under root, removed with the stage (_clear) or the crate rebuild.
   * @param {ThreeObj} g @param {ThreeObj[]} [list]
   */
  _addOfficialDevice(g, list = (this._officialStatic ||= [])) {
    g.userData.officialDevice = true;
    g.traverse((/** @type {ThreeObj} */ o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    this.root.add(g);
    list.push(g);
    return g;
  }

  _rebuildCrates() {
    this._touch();
    if (/** @type {Meshes} */ (this.meshes).crates) { this.root.remove(/** @type {Meshes} */ (this.meshes).crates); /** @type {Meshes} */ (this.meshes).crates.geometry.dispose(); /** @type {Meshes} */ (this.meshes).crates = null; }
    for (const g of this._officialCrates || []) this.root.remove(g);
    this._officialCrates = [];
    const R = this.battleRect;
    /** @param {{ r: number, c: number }} d */
    const inside = (d) => !!R && d.r >= R.r0 && d.r <= R.r1 && d.c >= R.c0 && d.c <= R.c1;
    const OD = this._officialDevices;
    if (OD && OD.has(OFFICIAL_DEVICE.crate)) {
      // the client's 阻隔工事 model (the procedural crate is the first season's s_common_box_01)
      for (const d of (this.staticCrates || []).filter((x) => !inside(x))) {
        const g = /** @type {ThreeObj} */ (OD.mesh(OFFICIAL_DEVICE.crate));
        g.position.set(d.c, d.r, d.z0);
        this._addOfficialDevice(g, this._officialCrates);
      }
      this.renderer.shadowMap.needsUpdate = true;
      return;
    }
    const list = (this.staticCrates || []).filter((d) => !inside(d)).map((d) => placeMesh(this.crateGeometry(), { x: d.c, y: d.r, z: d.z0 }));
    if (list.length) /** @type {Meshes} */ (this.meshes).crates = this._mesh(mergeInto(list), this.mat.board);
    this.renderer.shadowMap.needsUpdate = true;
  }

  /**
   * The 盐坨子炮 broken in the running battle (`${col},${row}` of their tiles; none: all stand): a broken one's model is
   * gone until the next battle — the client's token dies and leaves (docs/rules/fx.md 「규정 대포 「염괴포」」 부서질 때).
   * @param {Iterable<string>} keys
   */
  setBrokenCannons(keys) {
    const next = new Set(keys);
    const now = this._brokenCannons;
    if (now && now.size === next.size && [...next].every((k) => now.has(k))) return;
    /** @type {Set<string> | undefined} */
    this._brokenCannons = next;
    this._showCannons();
  }

  _showCannons() {
    let changed = false;
    for (const g of this._officialStatic || []) {
      if (!g.userData.cannon) continue;
      const on = !this._brokenCannons?.has(g.userData.cannon);
      if (g.visible !== on) { g.visible = on; changed = true; }
    }
    if (changed) { this._touch(); this.renderer.shadowMap.needsUpdate = true; }
  }

  /** Battle rect (null in prep): static crates inside it are hidden (the sim spawns them as device units). @param {Rect | null | undefined} rect */
  setBattleRect(rect) {
    const next = rect ? { r0: rect.r0, r1: rect.r1, c0: rect.c0, c1: rect.c1 } : null;
    if (JSON.stringify(next) === JSON.stringify(this.battleRect)) return;
    this.battleRect = next;
    if (this.board) this._rebuildCrates();
  }

  /** @param {Board} board */
  _buildGates(board) {
    const G = this.pack?.meshes?.gate || {};
    if (!this.tex.gate) return;
    /** @param {string} slot */
    const place = (slot) => {
      const rec = G[slot];
      if (!rec) return null;
      return objToBoard(rec.mesh, 0.01);
    };
    const parts = { startDown: place('startDown'), startUp: place('startUp'), startBack: place('startBack'), endDown: place('endDown'), endUp: place('endUp') };
    /** @type {MeshData[]} */
    const startAdd = [], /** @type {MeshData[]} */ startAb = [], /** @type {MeshData[]} */ endAdd = [], /** @type {MeshData[]} */ endAb = [];
    for (const g of board.gates) {
      // the tile effect's prefab rotation (0, .707, −.707, 0) maps the mesh to (x', −z', y') of the exported OBJ:
      // objToBoard's frame turned half a turn — the warning glyph on the top face points north (the official look)
      const at = { x: g.c, y: g.r, z: g.z + 0.5 + 0.003, rot: 2 };
      if (g.kind === 'start') {
        for (const k of /** @type {const} */ (['startDown', 'startUp', 'startBack'])) { if (parts[k]) startAdd.push(placeMesh(parts[k], at)); }
        if (parts.startUp) startAb.push(placeMesh(parts.startUp, at)); // local patch: tile_start's alpha-blended Start_up
      } else {
        if (parts.endDown) endAdd.push(placeMesh(parts.endDown, at));
        if (parts.endUp) { endAb.push(placeMesh(parts.endUp, at)); endAdd.push(placeMesh(parts.endUp, at)); } // local patch: both
      }
    }
    const opt = { cast: false, receive: false, order: 5 };
    if (startAdd.length) /** @type {Meshes} */ (this.meshes).gateStart = this._mesh(mergeInto(startAdd), this.mat.gateStartAdd, opt);
    if (startAb.length && this.mat.gateStartAb) /** @type {Meshes} */ (this.meshes).gateStartAb = this._mesh(mergeInto(startAb), this.mat.gateStartAb, { ...opt, order: 4 }); // local patch
    if (endAdd.length) /** @type {Meshes} */ (this.meshes).gateEndAdd = this._mesh(mergeInto(endAdd), this.mat.gateEndAdd, opt);
    if (endAb.length) /** @type {Meshes} */ (this.meshes).gateEndAb = this._mesh(mergeInto(endAb), this.mat.gateEndAb, { ...opt, order: 4 });
  }

  /** @param {Board} board */
  _buildEdges(board) {
    /** @type {number[]} */
    const pos = [], /** @type {number[]} */ uv = [], /** @type {number[]} */ idx = [];
    const w = 0.085, e = 0.018;
    for (const s of board.edges) {
      const x0 = s.c - 0.5, x1 = s.c + 0.5, y0 = s.r - 0.5, y1 = s.r + 0.5, z = s.z + 0.006;
      let q;
      switch (s.dir) {
        case 'S': q = [[x0, y0 + e, z], [x1, y0 + e, z], [x1, y0 + e + w, z], [x0, y0 + e + w, z]]; break;
        case 'N': q = [[x1, y1 - e, z], [x0, y1 - e, z], [x0, y1 - e - w, z], [x1, y1 - e - w, z]]; break;
        case 'E': q = [[x1 - e, y0, z], [x1 - e, y1, z], [x1 - e - w, y1, z], [x1 - e - w, y0, z]]; break;
        default: q = [[x0 + e, y1, z], [x0 + e, y0, z], [x0 + e + w, y0, z], [x0 + e + w, y1, z]]; break;
      }
      const b = pos.length / 3;
      for (const p of q) pos.push(...p);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      // winding: all strips face up
      const n = [(q[1][0] - q[0][0]) * (q[3][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[3][0] - q[0][0])];
      if (n[0] >= 0) idx.push(b, b + 1, b + 2, b, b + 2, b + 3); else idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    }
    if (!pos.length) return;
    const nrm = new Float32Array(pos.length); for (let i = 2; i < nrm.length; i += 3) nrm[i] = 1;
    /** @type {Meshes} */ (this.meshes).edges = this._mesh({ position: new Float32Array(pos), normal: nrm, uv: new Float32Array(uv), color: null, index: new Uint16Array(idx) }, this.mat.edge, { cast: false, receive: false, order: 3 });
  }

  /** @param {Board} board @param {{ water?: boolean, infection?: boolean }} [opts] */
  _buildTerrain(board, { water = true, infection = true } = {}) {
    /** @param {number[][]} tiles @param {number} z @param {number} [inset] */
    const quads = (tiles, z, inset = 0) => {
      /** @type {number[]} */
      const pos = [], /** @type {number[]} */ uv = [], /** @type {number[]} */ idx = [];
      for (const [r, c] of tiles) {
        const a = 0.5 - inset, b = pos.length / 3;
        pos.push(c - a, r - a, z, c + a, r - a, z, c + a, r + a, z, c - a, r + a, z);
        uv.push(0, 0, 1, 0, 1, 1, 0, 1);
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      const nrm = new Float32Array(pos.length); for (let i = 2; i < nrm.length; i += 3) nrm[i] = 1;
      return { position: new Float32Array(pos), normal: nrm, uv: new Float32Array(uv), color: null, index: new Uint16Array(idx) };
    };
    const T = board.terrain;
    const opt = { cast: false, receive: false, order: 2 };
    if (water && T.water.length) /** @type {Meshes} */ (this.meshes).water = this._mesh(quads(T.water, -0.035), this.mat.water, opt);
    if (T.mire.length) /** @type {Meshes} */ (this.meshes).mire = this._mesh(quads(T.mire, 0.006, 0.02), this.mat.mire, opt);
    if (infection && T.infection.length) /** @type {Meshes} */ (this.meshes).infection = this._mesh(quads(T.infection, 0.007, 0.02), this.mat.infection, opt);
    if (T.smog.length) {
      // two crossed haze cards per grille tile, standing up
      /** @type {number[]} */
      const pos = [], /** @type {number[]} */ uv = [], /** @type {number[]} */ idx = [];
      for (const [r, c] of T.smog) {
        for (const [dx, dy] of [[1, 0], [0.7, 0.7]]) {
          const b = pos.length / 3, h = 0.95, w = 0.55;
          pos.push(c - dx * w, r - dy * w, 0.02, c + dx * w, r + dy * w, 0.02, c + dx * w, r + dy * w, h, c - dx * w, r - dy * w, h);
          uv.push(0, 0, 1, 0, 1, 1, 0, 1);
          idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
        }
      }
      const nrm = new Float32Array(pos.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = -1;
      /** @type {Meshes} */ (this.meshes).smog = this._mesh({ position: new Float32Array(pos), normal: nrm, uv: new Float32Array(uv), color: null, index: new Uint16Array(idx) }, this.mat.smog, { ...opt, order: 6 });
    }
  }

  /** @param {Board} board */
  _buildBackground(board) {
    const T = this.THREE;
    const B = LIGHTING.bg;
    const cx = (colsOf(board.grid) - 1) / 2, cy = (ROWS - 1) / 2; // (a wide 联防 field's board is 29 / 37 columns)
    let plane = null;
    const obj = this.pack?.meshes?.bgPlane;
    if (obj) plane = objToBoard(obj, B.size / 100);
    const data = plane || { position: new Float32Array([-B.size / 2, -B.size / 2, 0, B.size / 2, -B.size / 2, 0, B.size / 2, B.size / 2, 0, -B.size / 2, B.size / 2, 0]), normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), uv: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), index: new Uint16Array([0, 1, 2, 0, 2, 3]) };
    const placed = extendPlane(placeMesh(data, { x: cx, y: cy, z: B.z }), cx, cy, B.tiles);
    // the plane may face either way after the axis swap: make it face up
    if (placed.normal && placed.normal[2] < 0) {
      for (let i = 0; i < placed.normal.length; i++) placed.normal[i] = -placed.normal[i];
      const ix = placed.index;
      for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    }
    /** @type {Meshes} */ (this.meshes).bg = this._mesh({ ...placed, color: null }, this.mat.bg, { cast: false, receive: false, order: -2 });
    // the key light's shadow of the island on the ground far below (S_Background_shadow's role)
    const s = B.size;
    const q = { position: new Float32Array([cx - s / 2, cy - s / 2, B.z + 0.02, cx + s / 2, cy - s / 2, B.z + 0.02, cx + s / 2, cy + s / 2, B.z + 0.02, cx - s / 2, cy + s / 2, B.z + 0.02]), normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), uv: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), color: null, index: new Uint16Array([0, 1, 2, 0, 2, 3]) };
    /** @type {Meshes} */ (this.meshes).bgShadow = this._mesh(q, this.mat.shadowCatcher, { cast: false, receive: true, order: -1 });
    void T;
  }

  /** @param {Board} board */
  _fitShadow(board) {
    const k = this.key;
    const b = board.bounds;
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    const d = LIGHTING.key.dir;
    const len = Math.hypot(d[0], d[1], d[2]);
    const dist = 30;
    k.position.set(cx + (d[0] / len) * dist, cy + (d[1] / len) * dist, (d[2] / len) * dist);
    k.target.position.set(cx, cy, 0);
    k.target.updateMatrixWorld();
    const cam = k.shadow.camera;
    // light-space box covering the island and its shadow on the background plane
    const half = Math.max(b.x1 - b.x0, b.y1 - b.y0) / 2 + 9;
    cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half;
    cam.near = 1; cam.far = dist + 30;
    cam.updateProjectionMatrix();
    k.updateMatrixWorld();
  }

  // ---- dynamic devices (battle) ------------------------------------------------------------------------------

  /** A crate / device box driven by render/units.js DeviceView (see header). */
  createDevice() {
    // local patch: a crate takes the client's 阻隔工事 model once the official scene (with scene/devices) is built —
    // battle devices are often created before it has loaded, so the handle checks on every update
    return this._createOfficialDevice();
  }

  _createProceduralDevice() {
    const T = this.THREE;
    const self = this;
    const geom = this._geometry({ ...this.crateGeometry(), color: null });
    const mat = this.mat.board.clone();
    mat.transparent = true;
    mat.vertexColors = false;
    // keep the focus falloff on the clone
    mat.onBeforeCompile = this.mat.board.onBeforeCompile;
    const mesh = new T.Mesh(geom, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.dynamic.add(mesh);
    const bx = this.crateGeometry().bounds || { x0: -0.45, x1: 0.45, z0: 0, z1: 0.675 };
    const baseSize = Math.max(0.01, bx.x1 - bx.x0), baseH = Math.max(0.01, bx.z1 - bx.z0);
    let dead = false;
    /** @type {DeviceHandle} */
    const h = {
      mesh: null,
      board: this,
      get destroyed() { return dead; },
      update(cam, b) {
        if (!b || dead) return;
        mesh.visible = (b.alpha ?? 1) > 0.01;
        mesh.position.set(b.x, b.y, b.z);
        const s = (b.size || baseSize) / baseSize;
        mesh.scale.set(s, s, Math.max(0.001, (b.height ?? baseH) / baseH));
        mat.opacity = Math.max(0, Math.min(1, b.alpha ?? 1));
        mat.depthWrite = mat.opacity > 0.98;
      },
      destroy() {
        if (dead) return;
        dead = true;
        self.dynamic.remove(mesh); geom.dispose(); mat.dispose(); self.devices.delete(h);
        if (!self.destroyed) self.renderer.shadowMap.needsUpdate = true;
      },
    };
    this.devices.add(h);
    this.renderer.shadowMap.needsUpdate = true;
    return h;
  }

  /**
   * createDevice with the client's 阻隔工事 model (local patch): the box spec's size / height at the first update are its
   * native size, later ones scale it (the break shrink), alpha fades it. A turret box keeps the procedural crate.
   */
  _createOfficialDevice() {
    const self = this;
    /** @type {ThreeObj | null} */
    let grp = null, /** @type {{ size: number, height: number } | null} */ ref = null, dead = false, /** @type {DeviceHandle | null} */ fallback = null, /** @type {unknown} */ owner = null;
    /** @type {string | null} */
    let lastKey = null;
    /** @type {DeviceHandle} */
    const h = {
      mesh: null,
      board: this,
      get destroyed() { return dead; },
      /** Seconds of the official model's clip `name` (Born / Die) for the device last updated, 0 without one. */
      /** @param {string} name */
      clipDur(name) {
        const c = lastKey && grp ? self._officialDevices?.clip?.(lastKey, name) : null;
        return c && c.dur > 0 ? c.dur : 0;
      },
      update(cam, b) {
        if (!b || dead) return;
        if (!ref) ref = { size: b.size || 1, height: b.height || 1 };  // the first update: the box at full size
        const OD = self._officialDevices;
        // 2026-11-12: a battle device with a model of its own (b.key: 赘生甲壳), else a crate's (its crateTop box)
        const key = b.key === OFFICIAL_DEVICE.shell ? b.key : OFFICIAL_DEVICE.crate;
        const official = !!OD && OD.has(key) && (key !== OFFICIAL_DEVICE.crate || !b.top || b.top === 'crateTop');
        lastKey = official ? key : null;
        if (grp && owner !== OD) {  // the official scene was rebuilt / dropped: its models are gone
          self.dynamic.remove(grp); for (const m of grp.userData.materials) m.dispose(); grp = null;
        }
        if (official && fallback) { fallback.destroy(); fallback = null; }
        if (!official && !fallback) {  // not a crate, or no official model (yet): the procedural box handle
          if (grp) { self.dynamic.remove(grp); for (const m of grp.userData.materials) m.dispose(); grp = null; }
          fallback = self._createProceduralDevice();
          self.devices.delete(fallback);  // h owns it (destroyed with h)
        }
        if (official && !grp) {
          {
            owner = OD;
            grp = /** @type {ThreeObj} */ (OD.mesh(key, { fade: true }));
            grp.userData.officialDevice = true;
            grp.traverse((/** @type {ThreeObj} */ o) => { if (o.isMesh) o.castShadow = true; });
            self.dynamic.add(grp);
          }
        }
        if (fallback) { fallback.update(cam, b); return; }
        const a = Math.max(0, Math.min(1, b.alpha ?? 1));
        /** @type {ThreeObj} */ (grp).visible = a > 0.01;
        /** @type {ThreeObj} */ (grp).position.set(b.x, b.y, b.z);
        const s = (b.size || ref.size) / ref.size;
        /** @type {ThreeObj} */ (grp).scale.set(s, s, Math.max(0.001, (b.height ?? ref.height) / ref.height));
        const tint = Math.max(0, Math.min(1, b.tint ?? 1));
        for (const m of /** @type {ThreeObj} */ (grp).userData.materials) {
          m.uniforms.uOpacity.value = a; m.depthWrite = a > 0.98;
          if (m.uniforms.uTint) m.uniforms.uTint.value = tint;
        }
        // 2026-11-12: its legacy clip (b.clip { name, t }: 赘生甲壳's Born / Die), else the standing model
        const posed = /** @type {NonNullable<typeof OD>} */ (OD).pose?.(grp, b.clip?.name || null, b.clip?.t || 0);
        if (posed !== /** @type {ThreeObj} */ (grp).userData.posed) { /** @type {ThreeObj} */ (grp).userData.posed = posed; self.renderer.shadowMap.needsUpdate = true; }
        if (b.clip) self.renderer.shadowMap.needsUpdate = true;
      },
      destroy() {
        if (dead) return;
        dead = true;
        if (fallback) fallback.destroy();
        if (grp) { self.dynamic.remove(grp); for (const m of grp.userData.materials) m.dispose(); }
        self.devices.delete(h);
        if (!self.destroyed) self.renderer.shadowMap.needsUpdate = true;
      },
    };
    this.devices.add(h);
    this.renderer.shadowMap.needsUpdate = true;
    return h;
  }

  /** Red leak flash on the objective box at (r, c). @param {number} r @param {number} c */
  flashObjective(r, c) {
    this.flashes.push({ r, c, t: 0 });
    if (this.flashes.length > 8) this.flashes.shift();
  }

  // ---- view ------------------------------------------------------------------------------------------------------

  /** The lit field rect ({ r0, r1, c0, c1 } tiles; null = everything lit). Animated in render(). @param {Rect | null | undefined} rect */
  setFocus(rect) {
    this.focusTarget = rect ? [rect.c0 - 0.5, rect.r0 - 0.5, rect.c1 + 0.5, rect.r1 + 0.5] : [-50, -50, 70, 70];
  }

  /** Settings quality change: 'low' drops the key light's shadow (antialias is fixed at context creation). @param {string} q */
  setQuality(q) {
    const on = q !== 'low';
    const R = this.renderer;
    if (R.shadowMap.enabled === on && this.key.castShadow === on) return false;
    R.shadowMap.enabled = on;
    this.key.castShadow = on;
    R.shadowMap.needsUpdate = true;
    this._touch();
    return true;
  }

  /** @param {number} w @param {number} h @param {number} [dpr] */
  resize(w, h, dpr = 1) {
    const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h));
    if (W === this.size.w && H === this.size.h && dpr === this.size.dpr) return;
    this.size = { w: W, h: H, dpr };
    this._touch();   // setSize clears the drawing buffer
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(W, H, false);
    this.camVersion = -1;
  }

  /** Draw a frame with projection camera `cam` at time `t` (seconds). @param {Camera | null | undefined} cam @param {number} [t] */
  render(cam, t = 0) {
    if (this.destroyed || this.lost || !cam) return false;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const dt = Math.max(0, Math.min(0.1, t - this.time));
    this.time = t;
    if (cam !== this.camRef || cam.version !== this.camVersion) {
      this.camRef = cam; this.camVersion = cam.version;
      syncThreeCamera(cam, this.camera, this.size.w, this.size.h, { near: Math.max(0.3, cam.dist * 0.08), far: cam.dist + 70 });
    }
    // focus falloff (eased)
    const F = this.focus.uFocus.value;
    let eased = false;
    if (this.focusTarget) {
      const k = Math.min(1, dt * 5);
      const tg = this.focusTarget;
      const off = Math.abs(F.x - tg[0]) + Math.abs(F.y - tg[1]) + Math.abs(F.z - tg[2]) + Math.abs(F.w - tg[3]);
      eased = off > 0;
      if (off > 40 || off < FOCUS_SNAP) F.set(tg[0], tg[1], tg[2], tg[3]);
      else F.set(F.x + (tg[0] - F.x) * k, F.y + (tg[1] - F.y) * k, F.z + (tg[2] - F.z) * k, F.w + (tg[3] - F.w) * k);
    }
    // gate pulses (official 2 s curve → additive intensity), objective leak flashes
    // local patch: the client's tile_start / tile_end have no animated tint (GATE_ADD; gatePulse / GATE_GAIN were ours)
    if (this.mat.gateStartAdd) this.mat.gateStartAdd.uniforms.uPulse.value = GATE_ADD.start;
    if (this.mat.gateStartAb) this.mat.gateStartAb.uniforms.uPulse.value = 1;
    if (this.mat.gateEndAdd) this.mat.gateEndAdd.uniforms.uPulse.value = GATE_ADD.end;
    if (this.mat.gateEndAb) this.mat.gateEndAb.uniforms.uPulse.value = 1;
    let flash = 0;
    for (let i = this.flashes.length - 1; i >= 0; i--) { const f = this.flashes[i]; f.t += dt; if (f.t > 1.2) this.flashes.splice(i, 1); else flash = Math.max(flash, 1 - f.t / 1.2); }
    for (const m of [this.mat.gateEndAdd, this.mat.gateEndAb]) if (m) m.uniforms.uFlash.value.setRGB(flash, flash * 0.12, flash * 0.1);
    for (const k of /** @type {const} */ (['water', 'mire', 'infection', 'smog'])) this.mat[k].uniforms.uTime.value = t;
    this.officialBuilt?.update(t);
    this.overlay?.update(t); // local patch
    this.infectionFx?.update(t); // local patch
    const ov = this.overlay?.rev ?? 0, inf = this.infectionFx?.rev ?? 0;
    if (!eased && !this._changed(cam, t, flash, ov, inf)) { this.skipped++; return false; }
    this._drawn = { rev: this._rev, cam, camVersion: cam.version, t, flash, ov, inf };
    this.renderer.render(this.scene, this.camera);
    this.frames++;
    if (t0) this.lastMs = this.lastMs * 0.9 + ((typeof performance !== 'undefined' ? performance.now() : t0) - t0) * 0.1;
    return true;
  }

  /**
   * Whether this frame must be drawn (BOARD_REDRAW_MAX_S): the camera, a rebuild, the redraw cap, a shadow map to render,
   * battle devices (they move every frame), a leak flash (and the frame after it, where the flash went back to 0), an
   * overlay change, an animated material on screen.
   * @param {Camera} cam @param {number} t @param {number} flash @param {number} ov @param {number} inf
   */
  _changed(cam, t, flash, ov, inf) {
    const d = this._drawn;
    if (!d || d.rev !== this._rev || d.cam !== cam || d.camVersion !== cam.version || !(t >= d.t && t - d.t < BOARD_REDRAW_MAX_S)) return true;
    if (this.renderer.shadowMap.needsUpdate || this.devices.size || flash > 0 || d.flash > 0 || d.ov !== ov || d.inf !== inf) return true;
    const M = this.meshes || {};
    return !!(M.water?.visible || M.mire?.visible || M.infection?.visible || M.smog?.visible
      || this.officialBuilt?.animated || this.overlay?.stripes?.visible || this.infectionFx?.mesh?.visible);
  }

  stats() {
    const info = this.renderer.info;
    return { official: !!this.officialBuilt, calls: info?.render?.calls ?? 0, triangles: info?.render?.triangles ?? 0, textures: info?.memory?.textures ?? 0, geometries: info?.memory?.geometries ?? 0, frames: this.frames, skipped: this.skipped, cpuMs: Math.round(this.lastMs * 100) / 100, lost: this.lost };
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const t of this._officialTimers) clearTimeout(t);
    this._officialTimers.clear();
    for (const d of [...this.devices]) d.destroy();
    this._clear();
    this._dropOfficial();
    this._takeWarm();
    this.overlay?.dispose(); // local patch
    this.infectionFx?.dispose(); // local patch
    this.mat.edge?.map?.dispose?.(); // canvas dash texture (not in this.tex)
    for (const m of Object.values(this.mat)) m?.dispose?.();
    for (const t of Object.values(this.tex)) t?.dispose?.();
    this.envMap?.dispose?.();
    this.canvas.removeEventListener?.('webglcontextlost', this._onLost);
    try { this.renderer.dispose(); } catch { /* ignore */ }
    try { this.renderer.forceContextLoss?.(); } catch { /* ignore */ }
  }
}

// ---- small procedural meshes (fallbacks / rare devices) ------------------------------------------------------------

/** Axis-aligned box on the ground, centred on the origin: size × size × height. @param {number} size @param {number} height */
export function boxData(size, height) {
  const a = size / 2, /** @type {number[]} */ pos = [], /** @type {number[]} */ nrm = [], /** @type {number[]} */ uv = [], /** @type {number[]} */ idx = [];
  /** @type {[number[], number[][]][]} */
  const faces = [
    [[0, 0, 1], [[-a, -a, height], [a, -a, height], [a, a, height], [-a, a, height]]],
    [[0, -1, 0], [[-a, -a, 0], [a, -a, 0], [a, -a, height], [-a, -a, height]]],
    [[1, 0, 0], [[a, -a, 0], [a, a, 0], [a, a, height], [a, -a, height]]],
    [[0, 1, 0], [[a, a, 0], [-a, a, 0], [-a, a, height], [a, a, height]]],
    [[-1, 0, 0], [[-a, a, 0], [-a, -a, 0], [-a, -a, height], [-a, a, height]]],
  ];
  for (const [n, q] of faces) {
    const b = pos.length / 3;
    for (const p of q) { pos.push(...p); nrm.push(...n); }
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return { position: new Float32Array(pos), normal: new Float32Array(nrm), uv: new Float32Array(uv), index: new Uint16Array(idx) };
}

/**
 * Device box with an atlas top (blower fallback ▶▶ hatch, turret target plate) and grey sides.
 * @param {import('./atlas.js').UvTable | null | undefined} uvTable @param {string} kind
 */
function boxWithTop(uvTable, kind) {
  const size = kind === 'turret' ? 0.72 : 0.86, h = kind === 'turret' ? 0.34 : DEVICE_H.platform;
  const b = boxData(size, h);
  const top = surfaceUV(uvTable?.mech || { src: 'D', rect: [1088, 708, 356, 310] });
  const side = surfaceUV(uvTable?.graySide || { src: 'D', rect: [272, 1664, 272, 120] });
  const uv = new Float32Array(b.uv.length);
  for (let f = 0; f < 5; f++) uv.set(f === 0 ? top : side, f * 8);
  return { ...b, uv, color: null };
}

/** Low green blob (act1 m07 bushes: inactive in 盟约, kept for completeness). */
function bushData() {
  const b = boxData(0.7, 0.32);
  return { ...b, uv: new Float32Array(b.uv.length).fill(0.02), color: new Float32Array((b.position.length / 3) * 3).fill(0).map((_, i) => [0.25, 0.48, 0.22][i % 3]) };
}
