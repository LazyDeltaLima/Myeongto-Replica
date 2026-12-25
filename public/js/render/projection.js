// render/projection.js — the battlefield camera: one perspective camera model shared by the three.js board scene
// (render/board3d, DESIGN §15) and the Pixi layers on top of it (units, FX, drag & drop, hit-testing). Pure math, no
// PIXI / three import (Node tests and the 2D fallback use it as is).
//
// World space (DESIGN §3): x = col, y = row (row 0 = bottom = nearest to the camera), z = height in tiles (up).
// Tile (r,c) covers x ∈ [c−½, c+½], y ∈ [r−½, r+½]. The camera is a three.js-style PerspectiveCamera: a pinhole
// south of its target (towards −y), pitched `tilt` degrees away from looking straight down, `dist` tiles from the
// target point on the ground, with an off-axis lens (principal point (cx, cy), three's setViewOffset):
//
//   C = T + dist·(0, −sin tilt, cos tilt)       camera position
//   f = (0, sin tilt, −cos tilt)                forward      u = (0, cos tilt, sin tilt)   up      r = (1,0,0)
//   depth = (P−C)·f ;  screen = (cx, cy) + scale·dist·((P−C)·r, −(P−C)·u) / depth
//
// `scale` = CSS px per world unit at the target's depth, i.e. the focal length is scale·dist px and the vertical
// field of view of a viewport H px high is 2·atan(H / 2 / (scale·dist)). `threeCameraParams` / `syncThreeCamera`
// turn a Camera into the equivalent THREE.PerspectiveCamera (fov, aspect, position, up, look-at, view offset) —
// test/render/projection.test.js projects every tile centre through both and requires identical pixels.
//
// Official framing (research 09 §2.1, fitted against official 1920×1080 screenshots; DESIGN §15): every 卫戍协议
// level's configBlackBoard carries camera params "(x,y,z,w)" (left_prepare / left_shop / left_battle / mid_battle /
// *_boss_* / enemy). They are offsets of Arknights' standard battle camera: position = OFFICIAL.base + param in the
// level's centred Unity frame (x = col − 10, y = row − 9, z = −height), pitched OFFICIAL.pitch = 30° with a vertical
// field of view of OFFICIAL.fovY = 40° and the principal point at the screen centre. (Measured: the shop camera
// (−4.83, −1.75, −3.77) puts the camera at col 5.17, row 2.44, height 11.53 — the least-squares fit of tile seams in
// an official shop-view screenshot gave col 5.17, row 2.40, height 11.57 at 30°/40°.) Screens narrower than 16:9
// back the camera off like the client (up to 4:3: Δ = (0, −1.4, −2.8)·t). `presetCamera` returns these official
// cameras; `fitCamera` (frame any rect inside a padded viewport) remains for custom rects and portrait viewports.
//
// HUD clearance of the prep views (user playtest #5 item 9, `clearHud`): the official shop camera puts the bench's
// near edge right on the shop bar's top and the field's back row right under the bond strip at 16:9 (both measured
// flush at 1920×1080). The remake's HUD is sized in rem with a 40 px floor (css/theme.css), so on screens shorter
// than 432 CSS px (phones in landscape) it is taller than the official one relative to the screen and the shop bar
// covered the lower part of bench pads 3–9 (29 % at 844×390, 46 % at the user's Android = 756×366, 51 % at 800×360;
// the Final Assault prep alike). With `opts.hud` (the px bands the HUD covers along the top and bottom edge) the
// official prep camera is kept whenever the band from the bench's near edge to the field's back row fits between them
// — every desktop viewport measured (the Final Assault bench, 1.2 px lower, is nudged up < 3 px at 16:9) — and
// otherwise panned and, only when the band is taller than the space, zoomed out (×0.94 at 844×390, 756×366 and
// 740×360): a 2D pan / zoom of the image (principal point and focal length), so the perspective and the
// three.js camera stay the official ones.
//
// The official side camera (公式 CameraController `Placeholders/SideBy`: AutoChessCameraPlugin takes it while a piece is
// selected, dragged or its direction is chosen, docs/rules/ui.md 「기물을 고르고 집을 때의 측면 카메라」): `Offset` moves by
// SIDE_BY.pos and turns SIDE_BY.yaw about the row axis, carrying the camera with it. `Camera.yaw` is that turn, in the
// Unity sign. With yaw a (ca, sa its cosine and sine) the basis above becomes
//
//   f = (c·sa, s, −c·ca)        u = (−s·sa, c, s·ca)        r = (ca, 0, sa)        C = T − dist·f
//
// (s, c = sin / cos tilt), so a row of tiles slants on screen and a model plane stands turned by `Camera.lean`. Yaw 0 is
// the formula above, number for number.

import { TILE_H } from './style.js';

export const DEG = Math.PI / 180;

/**
 * @typedef {{ tx?: number, ty?: number, tz?: number, tilt?: number, dist?: number, scale?: number, cx?: number, cy?: number, yaw?: number }} CameraOptions
 * @typedef {{ x: number, y: number, s: number, depth: number }} Projected a projected point (`Camera.project`)
 * @typedef {{ r0: number, r1: number, c0: number, c1: number }} TileRect inclusive tile bounds
 * @typedef {{ r0?: unknown, r1?: unknown, c0?: unknown, c1?: unknown }} RectLike a rect before `normRect`
 * @typedef {{ top?: number, right?: number, bottom?: number, left?: number }} Padding CSS px
 * @typedef {{ width: number, height: number, padding?: Padding }} Viewport CSS px
 * @typedef {{ near?: unknown, far?: unknown }} ThreeOpts clip planes of the three.js camera
 * @typedef {{ fov: number, aspect: number, near: number, far: number, position: number[], up: number[], target: number[],
 *   view: { fullWidth: number, fullHeight: number, offsetX: number, offsetY: number, width: number, height: number } }} ThreeCameraParams
 * @typedef {import('../../vendor/three.module.js').PerspectiveCamera} ThreePerspectiveCamera
 * @typedef {{ pitch?: unknown, fovY?: unknown, base?: readonly number[], sideBy?: unknown }} OfficialOpts
 * @typedef {{ L: string, R: string }} SideKeys camera param key per side
 * @typedef {{ near: number, zNear: number, far: number, zFar: number }} KeepBand
 * @typedef {{ rect: Readonly<TileRect>, margin: number, headroom: number, tilt: number, dist: number, official: Readonly<SideKeys>,
 *   officialNoShop?: Readonly<SideKeys>, half?: Readonly<SideKeys>, keep?: Readonly<KeepBand> }} CameraPreset
 * @typedef {OfficialOpts & { rect?: RectLike | null, side?: unknown, half?: unknown, halfOffset?: number | null, shop?: unknown,
 *   fit?: unknown, config?: Record<string, unknown> | null, hud?: { top?: number, bottom?: number } | null, benchTop?: number,
 *   at?: { row: number, col: number } | null, tilt?: number, dist?: number, margin?: number, headroom?: number,
 *   maxTilePx?: number, minTilePx?: number, pen?: TileRect | null }} PresetOptions
 */

/** Columns of the battle grid (GEO.WIDE_COLS: room for the widest 联防 field) and the last column of a stage (21 wide). */
const BATTLE_COLS = 37, STAGE_LAST = 20;

/** Arknights' standard battle camera (see header). */
export const OFFICIAL = Object.freeze({
  base: Object.freeze([0, -4.81, -7.76]), // standard view position in the centred Unity frame
  pitch: 30,                               // degrees from straight down
  fovY: 40,                                // vertical field of view, degrees
  center: Object.freeze([10, 9]),          // (col, row) of the Unity frame origin on the 19×21 grid
  aspectAdjust: Object.freeze([0, -1.4, -2.8]), // camera offset at 3:4 (H/W), interpolated from 9:16
});

/**
 * Camera params a season's official client frames with instead of its levels' `configBlackBoard` ones (which are the same
 * as the 盟约 levels'). 规程's battle cameras (docs/rules/render.md 「규정 전투 카메라」): controller positions fitted to
 * official CN battle screenshots with the official rotation and FOV — the left normal battle on m03 and the boss field's
 * 全景 on m02, both 1920 × 1080 (300–400 board feature matches against our view of the same stage, 1 px rms; pitch and
 * FOV left free come out 30° / 40°): the bench row in view, as the official battle shows it; the boss halves (m02) and the 联防 right half (m05) too.
 * The 联防 left half and 全景 follow by the pairs (below); 隐秘核心 is the boss field (its 全景 key). [ASSUMED·화면: one screenshot each; the CN camera plugin's own
 * settings could not be read]
 * @type {Readonly<Record<string, Readonly<Record<string, string>>>>}
 */
export const SEASON_CAMERA_PARAMS = Object.freeze({
  act3autochess: Object.freeze({
    left_battle_camera_param: '(-5.4,0.8,-1.52,1)',
    mid_boss_battle_camera_param: '(0,-7.49,-4.01,1)',
    // the boss halves (‹ ›): each fitted to an official screenshot (m02; 240 / 170 matches, 1 px rms, pitch and FOV
    // free 30° / 40°) — not mirrors: the same row and height, x −5.4 / 5.6 (the 联防 right half is at 5.6 too); the left
    // one has the normal battle's x and height
    left_boss_battle_camera_param: '(-5.4,-6.2,-1.52,1)',
    right_boss_battle_camera_param: '(5.6,-6.2,-1.52,1)',
    // the 联防 right half: fitted to an official screenshot (m05, watching that half; 751 matches, 1 px rms) — not the left
    // battle's mirror (98 px off), so the 联防 halves have keys of their own. [ASSUMED·화면: the left half (no screenshot)
    // pairs with it as the boss halves pair: the same row and height, x −5.4 (the fitted left halves') for 5.6]
    right_unite_camera_param: '(5.6,1.8,-1.02,1)',
    left_unite_camera_param: '(-5.4,1.8,-1.02,1)',
    // [ASSUMED·화면: no screenshot — the 联防 全景 is the boss 全景 moved up the field (the levels: mid_battle = mid_boss +
    // (0, 7.95, 0)), the boss fit's correction (0, +0.46, +0.21) on it (maintainer 2026-11-12: 「보스와 같을 것」)]
    mid_battle_camera_param: '(0,0.46,-4.01,1)',
  }),
});

/** Keys no level has, and the level key they stand for there (CAMERA_PRESETS unite `half`). @type {Readonly<Record<string, string>>} */
export const CAMERA_KEY_FALLBACK = Object.freeze({
  left_unite_camera_param: 'left_battle_camera_param',
  right_unite_camera_param: 'right_battle_camera_param',
});

/**
 * A stage's camera config: its `config` with its season's SEASON_CAMERA_PARAMS on top (the season = the id's prefix).
 * @param {{ id?: unknown, config?: unknown } | null | undefined} stage
 * @returns {Record<string, unknown> | null}
 */
export function stageCameraConfig(stage) {
  const cfg = stage && stage.config && typeof stage.config === 'object' ? /** @type {Record<string, unknown>} */ (stage.config) : null;
  const over = typeof stage?.id === 'string' ? SEASON_CAMERA_PARAMS[stage.id.split('_')[0]] : null;
  return over ? { ...(cfg || {}), ...over } : cfg;
}

/** configBlackBoard camera params (identical in all 11 autochess stages; stage.config overrides). @type {Readonly<Record<string, string>>} */
export const OFFICIAL_PARAMS = Object.freeze({
  left_prepare_camera_param: '(-4.67,0.3,-2.46,1)',
  left_shop_camera_param: '(-4.83,-1.75,-3.77,1)',
  left_battle_camera_param: '(-4,1.91,-0.6,1)',
  right_battle_camera_param: '(4,1.91,-0.6,1)',
  mid_battle_camera_param: '(0,0,-4.22,1)',
  left_boss_prepare_camera_param: '(-4.67,-6.68,-2.46,1)',
  left_boss_shop_camera_param: '(-4.83,-8.73,-3.77,1)',
  left_boss_battle_camera_param: '(-4,-5.54,-0.6,1)',
  right_boss_battle_camera_param: '(4,-5.54,-0.6,1)',
  mid_boss_battle_camera_param: '(0,-7.95,-4.22,1)',
  right_boss_prepare_camera_param: '(5.93,-6.68,-2.46,1)',
  right_boss_shop_camera_param: '(5.83,-8.73,-3.77,1)',
  enemy_camera_param: '(0,7.86,0.9,1)',
});

/**
 * `Placeholders/SideBy` of the official CameraController: the offset of its `Offset` node in the centred Unity frame and
 * its turn about the Unity y axis (degrees). `moveMs`: the controller's flight (AutoChessCameraPlugin _moveTween OutQuart
 * over configBlackBoard move_time 0.25); `turnMs`: `Offset`'s (CameraController _moveTime 0.2, _easeType OutQuart).
 */
export const SIDE_BY = Object.freeze({ pos: Object.freeze([-0.75, -0.5, -1]), yaw: -10, moveMs: 250, turnMs: 200 });

/** Default optics of the fitted (non-official) cameras: the official pitch; dist is a moderate lens. */
export const DEFAULT_OPTICS = Object.freeze({ tilt: OFFICIAL.pitch, dist: 16 });

/**
 * Rects framed by each camera kind (inclusive tile bounds), framing parameters of the fitted fallback, and the
 * official configBlackBoard param(s) of the kind (`official`: side → param key; `half` for the ‹ › half views).
 * `keep` (prep views): the band `clearHud` keeps clear of the HUD — `near` = world row (y) of the bench's near edge
 * (hand row 7 / boss row 0) with the pads' tops at `zNear` (without the stage's own: `opts.benchTop`), `far` = the field's back edge (row 12 / boss row 5) with
 * its raised tops at `zFar`.
 * @type {Readonly<Record<string, CameraPreset>>}
 */
export const CAMERA_PRESETS = Object.freeze({
  prep: Object.freeze({
    rect: Object.freeze({ r0: 7, r1: 12, c0: 0, c1: 10 }), margin: 0.35, headroom: 1.25, tilt: 30, dist: 13,
    official: Object.freeze({ L: 'left_shop_camera_param', R: 'left_shop_camera_param' }),
    officialNoShop: Object.freeze({ L: 'left_prepare_camera_param', R: 'left_prepare_camera_param' }),
    keep: Object.freeze({ near: 6.5, zNear: TILE_H.bench, far: 12.5, zFar: TILE_H.wall }),
  }),
  normal: Object.freeze({
    rect: Object.freeze({ r0: 9, r1: 12, c0: 0, c1: 10 }), margin: 0.45, headroom: 1.35, tilt: 30, dist: 13,
    official: Object.freeze({ L: 'left_battle_camera_param', R: 'right_battle_camera_param' }),
  }),
  unite: Object.freeze({
    rect: Object.freeze({ r0: 9, r1: 12, c0: 0, c1: 20 }), margin: 0.25, headroom: 1.35, tilt: 30, dist: 18,
    official: Object.freeze({ L: 'mid_battle_camera_param', R: 'mid_battle_camera_param' }),
    // the halves have keys of their own (a season may frame them apart from the normal battle: SEASON_CAMERA_PARAMS);
    // a level has none, so they fall back to its battle cameras (CAMERA_KEY_FALLBACK)
    half: Object.freeze({ L: 'left_unite_camera_param', R: 'right_unite_camera_param' }),
  }),
  boss: Object.freeze({
    rect: Object.freeze({ r0: 0, r1: 5, c0: 0, c1: 20 }), margin: 0.2, headroom: 1.5, tilt: 30, dist: 18,
    official: Object.freeze({ L: 'mid_boss_battle_camera_param', R: 'mid_boss_battle_camera_param' }),
    half: Object.freeze({ L: 'left_boss_battle_camera_param', R: 'right_boss_battle_camera_param' }),
  }),
  bossPrep: Object.freeze({
    rect: Object.freeze({ r0: 0, r1: 5, c0: 0, c1: 10 }), margin: 0.35, headroom: 1.25, tilt: 30, dist: 13,
    official: Object.freeze({ L: 'left_boss_shop_camera_param', R: 'right_boss_shop_camera_param' }),
    officialNoShop: Object.freeze({ L: 'left_boss_prepare_camera_param', R: 'right_boss_prepare_camera_param' }),
    keep: Object.freeze({ near: -0.5, zNear: TILE_H.bench, far: 5.5, zFar: TILE_H.wall }),
  }),
  pen: Object.freeze({
    rect: Object.freeze({ r0: 14, r1: 18, c0: 7, c1: 13 }), margin: 0.3, headroom: 1.2, tilt: 30, dist: 11,
    official: Object.freeze({ L: 'enemy_camera_param', R: 'enemy_camera_param' }),
  }),
});

const EPS = 1e-6;
const MIN_DEPTH = 0.05;

/** @param {unknown} v @param {number} d @returns {number} */
const finite = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
/** @param {number} v @param {number} lo @param {number} hi */
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Perspective camera. Mutable; call `update()` after changing fields directly (setters do it for you).
 */
export class Camera {
  /**
   * @param {CameraOptions} [options]
   */
  constructor(options) {
    const o = options && typeof options === 'object' ? options : {};
    this.tx = finite(o.tx, 5);
    this.ty = finite(o.ty, 10);
    this.tz = finite(o.tz, 0);
    this.tilt = clamp(finite(o.tilt, DEFAULT_OPTICS.tilt), 0, 80);
    this.dist = Math.max(1, finite(o.dist, DEFAULT_OPTICS.dist));
    this.scale = Math.max(EPS, finite(o.scale, 64));
    this.cx = finite(o.cx, 0);
    this.cy = finite(o.cy, 0);
    /** turn about the row axis, degrees in the Unity sign (see the header); 0 outside the side camera */
    this.yaw = finite(o.yaw, 0);
    /** bumped by update(); lets consumers cache projections */
    this.version = 0;
    this.update();
  }

  /** Recompute derived values (camera position, basis). */
  update() {
    const t = this.tilt * DEG, a = this.yaw * DEG;
    const s = Math.sin(t), c = Math.cos(t), sa = Math.sin(a), ca = Math.cos(a);
    // set outside the constructor, so `number | undefined` to tsc: the other methods cast them where they read them
    this._fx = c * sa; this._fy = s; this._fz = -c * ca;   // forward
    this._ux = -s * sa; this._uy = c; this._uz = s * ca;   // up
    this._rx = ca; this._rz = sa;                          // right (no row component)
    this._px = this.tx - this.dist * this._fx;
    this._py = this.ty - this.dist * this._fy;
    this._pz = this.tz - this.dist * this._fz;
    this._k = this.scale * this.dist;
    /** radians a model plane (the `Graphic`'s X −30°, facing the unturned camera) is turned on screen; Pixi's sign */
    this.lean = a ? Math.atan2(s * sa, c * c + s * s * ca) : 0;
    this.version++;
    return this;
  }

  /** Copy every parameter from another camera. @param {Camera} o */
  copy(o) {
    this.tx = o.tx; this.ty = o.ty; this.tz = o.tz; this.tilt = o.tilt; this.dist = o.dist;
    this.scale = o.scale; this.cx = o.cx; this.cy = o.cy; this.yaw = o.yaw || 0;
    return this.update();
  }

  clone() { return new Camera(this.params()); }

  /** Plain parameter object (serialisable). */
  params() {
    return { tx: this.tx, ty: this.ty, tz: this.tz, tilt: this.tilt, dist: this.dist, scale: this.scale, cx: this.cx, cy: this.cy, yaw: this.yaw };
  }

  /** World position of the camera (the pinhole). */
  position() { return { x: /** @type {number} */ (this._px), y: /** @type {number} */ (this._py), z: /** @type {number} */ (this._pz) }; }

  /** Focal length in CSS px (screen distance of the image plane). */
  focal() { return /** @type {number} */ (this._k); }

  /** Depth of a world point along the view axis (≥ MIN_DEPTH). @param {number} x @param {number} y @param {number} [z] */
  depthOf(x, y, z = 0) {
    const d = (x - /** @type {number} */ (this._px)) * /** @type {number} */ (this._fx) + (y - /** @type {number} */ (this._py)) * /** @type {number} */ (this._fy) + (z - /** @type {number} */ (this._pz)) * /** @type {number} */ (this._fz);
    return d > MIN_DEPTH ? d : MIN_DEPTH;
  }

  /**
   * Project a world point. Writes `{ x, y, s, depth }` into `out` (allocated when omitted):
   * screen position (CSS px) and `s` = CSS px per world unit at that point.
   * @param {number} x @param {number} y @param {number} [z] @param {Projected} [out]
   * @returns {Projected}
   */
  project(x, y, z = 0, out = { x: 0, y: 0, s: 0, depth: 0 }) {
    const vx = x - /** @type {number} */ (this._px), vy = y - /** @type {number} */ (this._py), vz = z - /** @type {number} */ (this._pz);
    let depth = vx * /** @type {number} */ (this._fx) + vy * /** @type {number} */ (this._fy) + vz * /** @type {number} */ (this._fz);
    if (!(depth > MIN_DEPTH)) depth = MIN_DEPTH;
    const up = vx * /** @type {number} */ (this._ux) + vy * /** @type {number} */ (this._uy) + vz * /** @type {number} */ (this._uz);
    const k = /** @type {number} */ (this._k) / depth;
    out.x = this.cx + (vx * /** @type {number} */ (this._rx) + vz * /** @type {number} */ (this._rz)) * k;
    out.y = this.cy - up * k;
    out.s = k;
    out.depth = depth;
    return out;
  }

  /** CSS px per world unit at a world point. @param {number} x @param {number} y @param {number} [z] */
  scaleAt(x, y, z = 0) { return /** @type {number} */ (this._k) / this.depthOf(x, y, z); }

  /**
   * World height above (x, y, z) whose projection lies `px` CSS px above the projection of (x, y, z) — exact for this
   * camera. A unit's model is an upright screen billboard, so a point at a given drawn height on it (render/fx.js
   * SHOT_HEIGHT, GitHub #61) is this lift, not that many tiles: under the 30° pitch a vertical world height shows at
   * about half its length.
   * @param {number} x @param {number} y @param {number} z @param {number} px
   */
  liftFor(x, y, z, px) {
    const vx = x - /** @type {number} */ (this._px), vy = y - /** @type {number} */ (this._py), vz = z - /** @type {number} */ (this._pz);
    let depth = vx * /** @type {number} */ (this._fx) + vy * /** @type {number} */ (this._fy) + vz * /** @type {number} */ (this._fz);
    if (!(depth > MIN_DEPTH)) depth = MIN_DEPTH;
    const up = vx * /** @type {number} */ (this._ux) + vy * /** @type {number} */ (this._uy) + vz * /** @type {number} */ (this._uz);
    // screen y = cy − k·up/depth; raising z by h: up += h·u.z, depth += h·f.z — solve for the wanted up/depth ratio
    const ratio = up / depth + px / /** @type {number} */ (this._k);
    const den = /** @type {number} */ (this._uz) - ratio * /** @type {number} */ (this._fz);
    if (!(den > 1e-6)) return px / Math.max(1e-6, (/** @type {number} */ (this._k) / depth) * Math.max(/** @type {number} */ (this._uz), 0.1));
    return (ratio * depth - up) / den;
  }

  /**
   * Inverse projection onto the horizontal plane at height `z`. Returns `{ x, y }` (written into `out`) or
   * null when the view ray does not hit the plane in front of the camera.
   * @param {number} sx @param {number} sy @param {number} [z] @param {{ x: number, y: number }} [out]
   * @returns {{ x: number, y: number } | null}
   */
  unproject(sx, sy, z = 0, out = { x: 0, y: 0 }) {
    // Ray direction for screen point: d = f + r·a + u·b with a = (sx−cx)/k, b = −(sy−cy)/k.
    const a = (sx - this.cx) / /** @type {number} */ (this._k);
    const b = -(sy - this.cy) / /** @type {number} */ (this._k);
    const dx = /** @type {number} */ (this._fx) + a * /** @type {number} */ (this._rx) + b * /** @type {number} */ (this._ux);
    const dy = /** @type {number} */ (this._fy) + b * /** @type {number} */ (this._uy);
    const dz = /** @type {number} */ (this._fz) + a * /** @type {number} */ (this._rz) + b * /** @type {number} */ (this._uz);
    if (Math.abs(dz) < EPS) return null;
    const t = (z - /** @type {number} */ (this._pz)) / dz;
    if (!(t > 0) || !Number.isFinite(t)) return null;
    out.x = /** @type {number} */ (this._px) + t * dx;
    out.y = /** @type {number} */ (this._py) + t * dy;
    return out;
  }

  /**
   * The equivalent THREE.PerspectiveCamera parameters for a `width`×`height` CSS px viewport (see below).
   * @param {number} width @param {number} height @param {ThreeOpts | null} [opts]
   */
  threeParams(width, height, opts) { return threeCameraParams(this, width, height, opts); }
}

// ---- three.js PerspectiveCamera equivalence ------------------------------------------------------------------

/**
 * Parameters of the THREE.PerspectiveCamera that projects exactly like `cam` onto a `width`×`height` viewport:
 * `{ fov (vertical, degrees), aspect, near, far, position: [x,y,z], up: [x,y,z], target: [x,y,z],
 *    view: { fullWidth, fullHeight, offsetX, offsetY, width, height } }` (three's setViewOffset: the off-axis
 * principal point (cx, cy)). World axes are the projection's (x = col, y = row, z = up).
 * @param {Camera} cam @param {number} width @param {number} height @param {ThreeOpts | null} [opts]
 * @returns {ThreeCameraParams}
 */
export function threeCameraParams(cam, width, height, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const W = Math.max(1, finite(width, 1)), H = Math.max(1, finite(height, 1));
  const t = cam.tilt * DEG, s = Math.sin(t), c = Math.cos(t), a = (cam.yaw || 0) * DEG, sa = Math.sin(a), ca = Math.cos(a);
  const fovY = 2 * Math.atan(H / 2 / Math.max(EPS, cam.scale * cam.dist)) / DEG;
  const pos = [cam.tx - cam.dist * c * sa, cam.ty - cam.dist * s, cam.tz + cam.dist * c * ca];
  return {
    fov: fovY, aspect: W / H,
    near: Math.max(0.01, finite(o.near, cam.dist * 0.05)), far: Math.max(1, finite(o.far, cam.dist + 80)),
    position: pos, up: [-s * sa, c, s * ca], target: [cam.tx, cam.ty, cam.tz],
    view: { fullWidth: W, fullHeight: H, offsetX: W / 2 - cam.cx, offsetY: H / 2 - cam.cy, width: W, height: H },
  };
}

/**
 * Configure a THREE.PerspectiveCamera (duck-typed: fov, aspect, near, far, position, up, lookAt, setViewOffset,
 * updateProjectionMatrix, updateMatrixWorld) to project exactly like `cam` on a `width`×`height` CSS px viewport.
 * @param {Camera} cam @param {ThreePerspectiveCamera} three @param {number} width @param {number} height
 * @param {ThreeOpts | null} [opts]
 * @returns {ThreePerspectiveCamera}
 */
export function syncThreeCamera(cam, three, width, height, opts) {
  const p = threeCameraParams(cam, width, height, opts);
  three.fov = p.fov;
  three.aspect = p.aspect;
  three.near = p.near;
  three.far = p.far;
  three.position.set(p.position[0], p.position[1], p.position[2]);
  three.up.set(p.up[0], p.up[1], p.up[2]);
  three.lookAt(p.target[0], p.target[1], p.target[2]);
  const v = p.view;
  three.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX, v.offsetY, v.width, v.height);
  three.updateProjectionMatrix();
  three.updateMatrixWorld(true);
  return three;
}

/** Ease for camera transitions. @param {number} t */
export const easeInOutCubic = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** @param {number} t */
export const easeOutCubic = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3));
/** The official camera tweens (Ease 12, SIDE_BY). @param {number} t */
export const easeOutQuart = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 4));

/**
 * Interpolate two cameras into `out` (scale in log space so zooms feel linear).
 * @param {Camera} a @param {Camera} b @param {number} t @param {Camera} [out]
 */
export function lerpCamera(a, b, t, out = new Camera()) {
  const u = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const L = (/** @type {number} */ p, /** @type {number} */ q) => p + (q - p) * u;
  out.tx = L(a.tx, b.tx); out.ty = L(a.ty, b.ty); out.tz = L(a.tz, b.tz);
  out.tilt = L(a.tilt, b.tilt); out.dist = L(a.dist, b.dist);
  out.scale = Math.exp(L(Math.log(Math.max(EPS, a.scale)), Math.log(Math.max(EPS, b.scale))));
  out.cx = L(a.cx, b.cx); out.cy = L(a.cy, b.cy);
  out.yaw = L(a.yaw || 0, b.yaw || 0);
  return out.update();
}

/**
 * The controller's world position of a camera: its pinhole less what `Offset` and the turned `Camera` node add.
 * @param {Camera} cam @param {number[]} out
 */
function controllerOf(cam, out) {
  const p = cam.position(), a = (cam.yaw || 0) * DEG, w = (cam.yaw || 0) / SIDE_BY.yaw, b = OFFICIAL.base;
  out[0] = p.x - w * SIDE_BY.pos[0] - b[2] * Math.sin(a);
  out[1] = p.y - w * SIDE_BY.pos[1] - b[1];
  out[2] = p.z + w * SIDE_BY.pos[2] + b[2] * Math.cos(a);
  return out;
}

/**
 * The official flight between two cameras into `out`: the rig's parts on their own clocks — the controller by `move`,
 * `Offset` (its position and turn, always together: `yaw` tells how far along it is) by `turn` (eased progress 0…1).
 * The image (focal length, principal point: `clearHud`) follows the controller. `a` may be a camera in mid flight.
 * @param {Camera} a @param {Camera} b @param {number} move @param {number} turn @param {Camera} [out]
 */
export function flyRig(a, b, move, turn, out = new Camera()) {
  const pa = controllerOf(a, [0, 0, 0]), pb = controllerOf(b, [0, 0, 0]);
  const L = (/** @type {number} */ p, /** @type {number} */ q, /** @type {number} */ u) => p + (q - p) * u;
  const yaw = L(a.yaw || 0, b.yaw || 0, turn), ar = yaw * DEG, w = yaw / SIDE_BY.yaw, base = OFFICIAL.base;
  const t = b.tilt * DEG, s = Math.sin(t), c = Math.cos(t), sa = Math.sin(ar), ca = Math.cos(ar);
  const px = L(pa[0], pb[0], move) + w * SIDE_BY.pos[0] + base[2] * sa;
  const py = L(pa[1], pb[1], move) + w * SIDE_BY.pos[1] + base[1];
  const pz = L(pa[2], pb[2], move) - w * SIDE_BY.pos[2] - base[2] * ca;
  const focal = Math.exp(L(Math.log(Math.max(EPS, a.focal())), Math.log(Math.max(EPS, b.focal())), move));
  const dist = Math.max(1, pz / (c * ca));
  out.tilt = b.tilt; out.yaw = yaw; out.dist = dist; out.scale = focal / dist; out.tz = 0;
  out.tx = px + dist * c * sa; out.ty = py + dist * s;
  out.cx = L(a.cx, b.cx, move); out.cy = L(a.cy, b.cy, move);
  return out.update();
}

/**
 * Normalised copy of a rect ({r0,r1,c0,c1} inclusive; swapped bounds fixed; missing bounds = the 19 × 21 stage; clamped
 * to the battle grid: 19 rows, 37 columns — the stages' 21 and the 8-player mode's wide 联防 fields of 29 / 37,
 * shared/wideField.js).
 * @param {RectLike | null} [rect] @param {number} [rows] @param {number} [cols]
 * @returns {TileRect}
 */
export function normRect(rect, rows = 19, cols = BATTLE_COLS) {
  const src = rect && typeof rect === 'object' ? rect : {};
  let r0 = Math.round(finite(src.r0, 0)), r1 = Math.round(finite(src.r1, rows - 1));
  // a missing right edge is the stage's (21 columns), not the battle grid's
  let c0 = Math.round(finite(src.c0, 0)), c1 = Math.round(finite(src.c1, Math.min(cols - 1, STAGE_LAST)));
  if (r0 > r1) [r0, r1] = [r1, r0];
  if (c0 > c1) [c0, c1] = [c1, c0];
  return { r0: clamp(r0, 0, rows - 1), r1: clamp(r1, 0, rows - 1), c0: clamp(c0, 0, cols - 1), c1: clamp(c1, 0, cols - 1) };
}

/**
 * Camera that frames `rect` inside the viewport.
 * @param {RectLike} rect inclusive tile bounds
 * @param {Viewport} viewport CSS px
 * @param {{ tilt?: number, dist?: number, margin?: number, headroom?: number, maxTilePx?: number, minTilePx?: number }} [options]
 *   margin (tiles) around the rect; headroom (tiles) of vertical space kept above the far row for units.
 */
export function fitCamera(rect, viewport, options) {
  const opts = options && typeof options === 'object' ? options : {};
  const R = normRect(rect);
  const W = Math.max(1, finite(viewport?.width, 1));
  const H = Math.max(1, finite(viewport?.height, 1));
  const pad = viewport?.padding || {};
  const pt = Math.max(0, finite(pad.top, 0)), pr = Math.max(0, finite(pad.right, 0));
  const pb = Math.max(0, finite(pad.bottom, 0)), pl = Math.max(0, finite(pad.left, 0));
  const availW = Math.max(16, W - pl - pr), availH = Math.max(16, H - pt - pb);
  const margin = Math.max(0, finite(opts.margin, 0.35));
  const headroom = Math.max(0, finite(opts.headroom, 1.2));
  const cam = new Camera({
    tx: (R.c0 + R.c1) / 2, ty: (R.r0 + R.r1) / 2, tz: 0,
    tilt: finite(opts.tilt, DEFAULT_OPTICS.tilt), dist: finite(opts.dist, DEFAULT_OPTICS.dist), scale: 1, cx: 0, cy: 0,
  });
  const x0 = R.c0 - 0.5 - margin, x1 = R.c1 + 0.5 + margin;
  const y0 = R.r0 - 0.5 - margin, y1 = R.r1 + 0.5 + margin;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const p = { x: 0, y: 0, s: 0, depth: 0 };
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [0, headroom]) {
    cam.project(x, y, z, p);
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
  }
  const bw = Math.max(EPS, maxX - minX), bh = Math.max(EPS, maxY - minY);
  let s = Math.min(availW / bw, availH / bh);
  const maxTile = finite(opts.maxTilePx, 360), minTile = finite(opts.minTilePx, 4);
  s = clamp(s, minTile, maxTile);
  cam.scale = s;
  cam.cx = pl + availW / 2 - s * (minX + maxX) / 2;
  cam.cy = pt + availH / 2 - s * (minY + maxY) / 2;
  return cam.update();
}

/** Parse a configBlackBoard camera param "(x,y,z,w)" → [x, y, z, w] (null when malformed). @param {unknown} v @returns {number[] | null} */
export function parseCameraParam(v) {
  if (Array.isArray(v)) {
    const a = v.map(Number);
    return a.length >= 3 && a.slice(0, 3).every(Number.isFinite) ? [a[0], a[1], a[2], Number.isFinite(a[3]) ? a[3] : 1] : null;
  }
  if (typeof v !== 'string') return null;
  const nums = v.replace(/[()\s]/g, '').split(',').map(Number);
  if (nums.length < 3 || !nums.slice(0, 3).every(Number.isFinite)) return null;
  return [nums[0], nums[1], nums[2], Number.isFinite(nums[3]) ? nums[3] : 1];
}

/**
 * The official camera of a configBlackBoard param on a `width`×`height` viewport (see the header): position =
 * OFFICIAL.base + param (+ the narrow-screen adjustment), pitch 30°, vertical FOV 40°, centred principal point.
 * `opts.sideBy`: the official side camera (SIDE_BY).
 * @param {string|number[]|null} param "(x,y,z,w)" or [x,y,z]
 * @param {{ width: number, height: number }} viewport
 * @param {OfficialOpts | null} [opts]
 */
export function officialCamera(param, viewport, opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const p = parseCameraParam(param) || [0, 0, 0, 1];
  const W = Math.max(1, finite(viewport?.width, 1920)), H = Math.max(1, finite(viewport?.height, 1080));
  const pitch = finite(o.pitch, OFFICIAL.pitch), fovY = finite(o.fovY, OFFICIAL.fovY);
  const base = Array.isArray(o.base) ? o.base : OFFICIAL.base;
  // narrow screens (up to 4:3) back the camera off like the client; wider ones keep the 16:9 position
  const ratio = H / W;
  const k = clamp((9 / 16 - ratio) / (9 / 16 - 3 / 4), 0, 1);
  const adj = OFFICIAL.aspectAdjust;
  const ux = p[0] + base[0] + adj[0] * k, uy = p[1] + base[1] + adj[1] * k, uz = p[2] + base[2] + adj[2] * k;
  // the side camera (see the header): `Offset` moves and turns, carrying the `Camera` node at OFFICIAL.base with it
  const yaw = o.sideBy ? SIDE_BY.yaw : 0, a = yaw * DEG, sa = Math.sin(a), ca = Math.cos(a);
  const off = o.sideBy ? SIDE_BY.pos : [0, 0, 0];
  const ox = ux + off[0] + base[2] * sa, oy = uy + off[1], oz = uz + off[2] + base[2] * (ca - 1);
  const cx = ox + OFFICIAL.center[0], cy = oy + OFFICIAL.center[1], height = Math.max(0.5, -oz);
  const t = clamp(pitch, 1, 80) * DEG;
  const dist = height / (Math.cos(t) * ca);
  const focal = (H / 2) / Math.tan((clamp(fovY, 5, 150) * DEG) / 2);
  return new Camera({ tx: cx + (height * sa) / ca, ty: cy + (height * Math.tan(t)) / ca, tz: 0, tilt: pitch, dist, scale: focal / dist, cx: W / 2, cy: H / 2, yaw });
}

/** Overlap (px) between the kept band and a HUD band that still counts as clear (float noise). */
const HUD_TOLERANCE = 0.5;
/** Gap (px) an adjusted camera leaves between the kept band and the HUD when there is room (no seam under an edge). */
const HUD_GAP = 1;

/**
 * Keep a band of the board clear of the HUD (see the header). `hud` = { top, bottom }: CSS px the HUD covers along
 * the viewport's top edge (top bar + bond strip) and bottom edge (the shop bar); `keep` = { near, zNear?, far, zFar? }:
 * world rows (y) of the band's near and far edge, at the heights zNear / zFar. Returns `cam` itself when the band
 * fits between the HUD bands; else a new camera whose image is panned vertically by the smallest shift that clears
 * the HUD (by up to HUD_GAP where there is room) or — only when the band is taller than the space between — zoomed
 * out about the viewport's centre so it fills that space less HUD_GAP at both ends. The screen y of a horizontal
 * world line is the same at every x when the camera has no yaw, so one point per edge decides: on the view axis, or at
 * world x `keep.x`. A side camera's rows slant: the view axis stands for the band, whose lower left end has no HUD over it.
 * @param {Camera} cam
 * @param {{ top?: number, bottom?: number }|null} hud
 * @param {{ near: number, zNear?: number, far: number, zFar?: number, x?: number }|null} keep
 * @param {{ width: number, height: number }} viewport CSS px
 * @returns {Camera}
 */
export function clearHud(cam, hud, keep, viewport) {
  if (!cam || !hud || typeof hud !== 'object' || !keep) return cam;
  const W = Math.max(1, finite(viewport?.width, 1)), H = Math.max(1, finite(viewport?.height, 1));
  const top = Math.max(0, finite(hud.top, 0)), bottom = H - Math.max(0, finite(hud.bottom, 0));
  if (!(bottom - top > 16)) return cam; // no usable space: keep the official framing
  const x = finite(keep.x, cam.tx);
  const yNear = cam.project(x, keep.near, finite(keep.zNear, 0)).y;
  const yFar = cam.project(x, keep.far, finite(keep.zFar, 0)).y;
  if (!Number.isFinite(yNear) || !Number.isFinite(yFar) || !(yNear > yFar)) return cam;
  if (yNear <= bottom + HUD_TOLERANCE && yFar >= top - HUD_TOLERANCE) return cam;
  const spare = bottom - top - (yNear - yFar);
  const gap = spare >= 0 ? Math.min(HUD_GAP, spare / 2) : HUD_GAP;
  const lo = top + gap, hi = bottom - gap;
  const f = spare >= 0 ? 1 : (hi - lo) / (yNear - yFar);
  const out = cam.clone();
  // image transform x' = xc + f·(x − xc), y' = lo + f·(y − yFar) (zoom) or y' = y + dy (pan, the smallest shift
  // that puts [yFar, yNear] inside [lo, hi]): scale the focal length by f and move the principal point accordingly
  out.scale = cam.scale * f;
  out.cx = W / 2 + f * (cam.cx - W / 2);
  out.cy = f < 1 ? lo + f * (cam.cy - yFar) : cam.cy + Math.min(Math.max(0, lo - yFar), hi - yNear);
  return out.update();
}

/** @param {TileRect | null} a @param {Readonly<TileRect>} b */
const sameRect = (a, b) => !!a && !!b && a.r0 === b.r0 && a.r1 === b.r1 && a.c0 === b.c0 && a.c1 === b.c1;

/**
 * Preset camera for a field kind: 'prep' | 'normal' | 'unite' | 'boss' ('hidden') | 'bossPrep' | 'pen'.
 * Official framing (configBlackBoard params, `opts.config` = stage.config overrides the defaults) unless the
 * viewport is narrower than 4:3 (portrait), `opts.fit` is set, or `opts.rect` is a custom rect — then the rect is
 * fitted into the padded viewport (`fitCamera`). `opts.side` 'L'|'R' picks the side's param (right boss half);
 * `opts.half` frames only that half of a unite/boss field; `opts.shop === false` uses the shop-collapsed prep camera.
 * A wide 联防 field (the 8-player mode, `opts.rect` past column 20) is fitted as a whole; its half views take the
 * official left half's param moved by the half's column offset (`opts.halfOffset`: 0, 8, 16, 24 — shared/wideField.js).
 * `opts.hud` = { top, bottom } (CSS px of HUD along the top / bottom edge): the official prep / Final Assault prep
 * camera keeps the bench and the field clear of it (`clearHud`, the preset's `keep` band; `opts.benchTop`: the height the
 * stage's bench pads stand at, render/style.js tileTop). `opts.sideBy`: the official
 * side camera (SIDE_BY); `opts.at` = { row, col } (display tile): the official camera of a selected piece, the controller
 * over that tile at the height the shop state gives (AutoChessCameraPlugin CUSTOM_CHARACTER) — the band to keep clear is
 * then that tile. `opts.pen`: the pen's rect when it is not the frame's (规程: beside the own field) — the pen camera
 * moves with it.
 * @param {string} kind @param {Viewport} viewport @param {PresetOptions | null} [options]
 * @returns {Camera}
 */
export function presetCamera(kind, viewport, options) {
  const opts = options && typeof options === 'object' ? options : {};
  let k = kind === 'hidden' ? 'boss' : kind;
  if (!CAMERA_PRESETS[k]) k = 'normal';
  let rect = opts.rect ? normRect(opts.rect) : null;
  const pen = k === 'pen' && opts.pen ? normRect(opts.pen) : null;
  if (pen && !rect) rect = pen;   // (the fitted fallback frames the pen where it stands)
  // the Final Assault prep happens on the boss field: a 'prep' camera asked for the boss rows is the boss one
  if (k === 'prep' && rect && rect.r1 <= 6) k = 'bossPrep';
  const preset = CAMERA_PRESETS[k];
  const side = opts.side === 'R' ? 'R' : 'L';
  const W = Math.max(1, finite(viewport?.width, 1)), H = Math.max(1, finite(viewport?.height, 1));
  const wideUnite = k === 'unite' && !!rect && rect.c1 > STAGE_LAST;
  const halfAt = wideUnite && opts.half && Number.isFinite(opts.halfOffset) ? opts.halfOffset : null;
  const knownRect = !rect || sameRect(rect, preset.rect) || (k === 'prep' && rect.r0 >= 6 && rect.r1 <= 12 && rect.c1 <= 10)
    || (k === 'normal' && rect.r0 >= 6 && rect.r1 <= 13) || (k === 'unite' && rect.r0 >= 6 && rect.r1 <= 13 && (!wideUnite || halfAt != null))
    || (k === 'boss' && rect.r1 <= 6) || k === 'bossPrep' || k === 'pen';
  const useOfficial = !opts.fit && knownRect && W / H >= 4 / 3 - 1e-6;
  if (useOfficial) {
    const table = opts.half && preset.half ? preset.half : opts.shop === false && preset.officialNoShop ? preset.officialNoShop : preset.official;
    const key = table[halfAt != null ? 'L' : side];
    const cfg = opts.config && typeof opts.config === 'object' ? opts.config : null;
    const alt = CAMERA_KEY_FALLBACK[key];
    let param = (cfg && parseCameraParam(cfg[key])) || parseCameraParam(OFFICIAL_PARAMS[key])
      || (alt ? (cfg && parseCameraParam(cfg[alt])) || parseCameraParam(OFFICIAL_PARAMS[alt]) : null);
    if (halfAt != null && param) param = [param[0] + halfAt, ...param.slice(1)];
    // 规程 with one field on screen: the pen stands beside the own field (opts.pen), and the pen camera goes with it —
    // the level's enemy_camera_param moved by as much as the pen is from the frame's. [ASSUMED · needs an official
    // recording: 规程's levels still carry the default season's enemy_camera_param and the client's camera settings for
    // this season are not in the prefabs]
    if (k === 'pen' && pen && param) param = [param[0] + pen.c0 - preset.rect.c0, param[1] + pen.r0 - preset.rect.r0, ...param.slice(2)];
    const at = opts.at && Number.isFinite(opts.at.row) && Number.isFinite(opts.at.col) ? opts.at : null;
    if (at && param) param = [at.col - OFFICIAL.center[0], at.row - OFFICIAL.center[1], param[2], param[3]];
    const cam = officialCamera(param, { width: W, height: H }, opts);
    if (!preset.keep || !opts.hud) return cam;
    const zNear = finite(opts.benchTop, preset.keep.zNear);
    const keep = at ? { near: at.row - 0.5, zNear, far: at.row + 0.5, zFar: preset.keep.zFar, x: at.col } : { ...preset.keep, zNear };
    return clearHud(cam, opts.hud, keep, { width: W, height: H });
  }
  if (!rect) {
    rect = { ...preset.rect };
    // the right-hand Final Assault player prepares on the right boss half (mirrored col c → 20 − c)
    if (k === 'bossPrep' && side === 'R') rect = { ...rect, c0: 20 - preset.rect.c1, c1: 20 - preset.rect.c0 };
  }
  if (k === 'prep') rect = { ...rect, r0: Math.min(rect.r0, 7) };
  if (halfAt != null) rect = { ...rect, c0: halfAt, c1: halfAt + 10 };
  else if (opts.half && (k === 'boss' || k === 'unite')) {
    const mid = Math.floor((rect.c0 + rect.c1) / 2);
    rect = side === 'R' ? { ...rect, c0: mid } : { ...rect, c1: mid };
  }
  // a narrow rect (e.g. a solo boss half) keeps the normal optics; wide ones use the preset's wider lens
  const wide = rect.c1 - rect.c0 >= 14;
  const base = wide ? preset : CAMERA_PRESETS[k === 'prep' || k === 'bossPrep' ? 'prep' : 'normal'];
  return fitCamera(rect, viewport, {
    tilt: finite(opts.tilt, base.tilt), dist: finite(opts.dist, base.dist),
    margin: finite(opts.margin, preset.margin), headroom: finite(opts.headroom, preset.headroom),
    maxTilePx: opts.maxTilePx, minTilePx: opts.minTilePx,
  });
}

/**
 * Tile under a screen point, honouring raised tiles: planes are tried from the highest height down, and a hit
 * counts only when the tile found there really has that height. Returns `{ row, col }` or null (off-grid).
 * @param {Camera} cam
 * @param {number} sx @param {number} sy screen point, CSS px
 * @param {((row:number, col:number) => number) | null} heightAt  tile top height (0 for low / off-grid)
 * @param {number[]} [levels] distinct heights to test (descending), default [heights present…, 0]
 * @param {number} [rows] @param {number} [cols]
 * @returns {{ row: number, col: number, x: number, y: number } | null}
 */
export function pickTile(cam, sx, sy, heightAt, levels = [0], rows = 19, cols = 21) {
  const p = { x: 0, y: 0 };
  const hs = [...levels].sort((a, b) => b - a);
  if (!hs.includes(0)) hs.push(0);
  for (const h of hs) {
    if (!cam.unproject(sx, sy, h, p)) continue;
    const col = Math.round(p.x) + 0, row = Math.round(p.y) + 0; // + 0 turns -0 into 0
    if (row < 0 || row >= rows || col < 0 || col >= cols) {
      if (h === 0) return null;
      continue;
    }
    const th = heightAt ? finite(heightAt(row, col), 0) : 0;
    if (h === 0 || Math.abs(th - h) < 1e-3) return { row, col, x: p.x, y: p.y };
  }
  return null;
}

/**
 * Screen-space quad (4 projected corners, counter-clockwise from near-left) of a tile top at height z.
 * @param {Camera} cam @param {number} row @param {number} col @param {number} [z] @param {number} [inset]
 */
export function tileQuad(cam, row, col, z = 0, inset = 0) {
  const a = 0.5 - inset;
  return [
    cam.project(col - a, row - a, z, { x: 0, y: 0, s: 0, depth: 0 }),
    cam.project(col + a, row - a, z, { x: 0, y: 0, s: 0, depth: 0 }),
    cam.project(col + a, row + a, z, { x: 0, y: 0, s: 0, depth: 0 }),
    cam.project(col - a, row + a, z, { x: 0, y: 0, s: 0, depth: 0 }),
  ];
}
