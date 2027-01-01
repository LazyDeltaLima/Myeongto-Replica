// render/spine.js — Spine battle chibi wrapper + animation state machine (research 07 §5.4–5.5, ASSETS.md Roles).
//
// SpineActor owns one PIXI.spine.Spine built from cached skeleton data (assets.spine LRU; the instance never
// owns the atlas, so destroying it never frees shared textures). Animation roles come from the manifest
// (`anims`: idle, deploy, attack{begin,loop,end}, skill{begin,loop,end,idle}, die, move, stun; a role's `down` / a skill's
// `beginDown` / `downMode` hold the facing-down clips, which _dn / setSkill take as the unit faces down — the legacy
// `attackDown` is always null).
//
// Driving (units.js calls these; the sim is authoritative, the actor only visualises):
//   setBase('idle'|'move'|'stun')        the resting state from the snapshot anim code
//   swing(windup, alt)                    a normal attack's swing starts now (b.ev 'swing', operators and enemies): the
//                                         attack clip plays once from its start at the official speed — 1 / the clip
//                                         scale of the sim's attackTiming, read back as the clip's OnAttack frame ÷
//                                         `windup` — so its strike frame lands with the attack's 'atk' events; a capped
//                                         clip (_maxAnimScale 1) plays at its own speed and the actor rests for the rest
//                                         of the interval; the 'atk' events of that strike leave the clip alone
//   attack(interval, once)                one attack happened now (b.ev 'atk') without a swing driving it: consumes its wind-up or
//                                         starts at the OnAttack frame, once; operator timeScale = loopDuration / interval;
//                                         `once` (a one-off cast, style.js PROJ[kind].once — 暴鸰's bomb drop): the
//                                         clip plays once at its own speed, then base; `clipPerAttack` (enemies,
//                                         GitHub #58): every attack plays the clip once — at its own speed, faster
//                                         only when the attacks come quicker than the clip —, then base (Move while
//                                         the sim walks it: it stands for that clip, server/sim/ai.js attackStand)
//   setSkill(on)                          skill begin, then — when the skill has an idle clip of its own (skill.idle,
//                                         not its loop) — that idle between attacks, its loop (the skill's attack clip)
//                                         only on attacks (community report #23: 折桠's S2 jump attack looped with no
//                                         enemy engaged); end on stop. A skill clip with NEITHER a Begin nor an own Idle
//                                         (德克萨斯 剑雨 and the other 58 instant skills: anims.skill {begin:null,
//                                         loop:'Skill', end:null}) plays that clip once for its own length: an instant
//                                         skill's flag is off again within the same 0.5 s window (sim skills.js), so
//                                         without this the actor fell through to its idle and played no skill clip at
//                                         all (player report).
//   deploy()                              'Start' once, then base
//   die(inSkill?, fit?)                   die clip once (callers fade out afterwards; `fit`: an enemy's / a summon's, fitted into its
//                                         recycle delay, none = the playing clip goes on) — the running skill's own (anims
//                                         skill.die) while its mode holds; a skeleton without one holds its idle clip's
//                                         first frame (GitHub issue #25: the attack loop went on)
//   stunned (setBase('stun', pose))       stun clip (the running skill's own, skill.stun); without one an operator's stun
//                                         ('fall') plays its Die clip and lies on its last frame and an enemy's freezes the
//                                         current track at timeScale 0, as a freeze ('hold') does for both; a sleeping ally
//                                         ('doze') and a levitated enemy ('idle') stand on the idle clip
//   setForm(roles, change, end, hold, cut) another clip set of the skeleton (an enemy's mode, a 傀儡师's 替身), after a change clip
//                                         (no attack cuts the change clip short); `end` = { clip, in, roles? }: a
//                                         closing clip timed to end `in` s from now (a 重生's last clip ends with the
//                                         重生), landing in `roles`; `cut`: the change clip is an ability's over the
//                                         walk, which a new control state or a walk replayed (setWalkScale) cuts
//   setSkin(name)                         a Spine skin over the default one (render/units.js SKIN_FORMS), null: default only
//   update(dt)                            advances the skeleton (autoUpdate is off: one clock for everything)
//   poseHeld()                            true while the pose cannot change (render/units.js then neither re-poses nor
//                                         redraws the model, only advances `clock`)
// A 要塞 (fortressClips, render/units.js FORTRESS_CLIPS) plays the melee or the ranged clip of its attack role by its latest
// attack's kind (atkRanged: the 'swing' / 'atk' projectile, 'none' while it blocks).
// Each attack plays its clip once (upstream #506: an operator's clip used to loop on for ~1.4 attack intervals after
// its last attack — one swing too many), then the end clip (if any) and base — except the attacks of a skill with its
// own idle clip, which go straight back to that idle: the skill's end clip closes the skill, not each spell of attacks
// while it runs.

import { BORN_TIME } from '../../../shared/constants.js';

/** @import { HeldSkin } from './heldWheel.js' */

/**
 * The manifest's clip roles (tools/assets: `anims`) as this file reads them: a role names its clips; the unit's roles
 * hold one per state.
 * @typedef {{ begin?: string | null, loop?: string | null, end?: string | readonly string[] | null, idle?: string | null,
 *   up?: string | null, alts?: readonly string[], pick?: string, from?: unknown, combat?: SpineRole | null,
 *   signals?: Record<string, string | SpineRole>, swap?: Record<string, string>,
 *   down?: { by?: string, map?: Record<string, string>, deployClips?: string[] }, strike?: unknown, stance?: unknown,
 *   plainAttack?: unknown, via?: string, modeAttack?: unknown, firstAttackBegin?: string | null, firstBegin?: unknown,
 *   attackBegin?: string | null, chanBegin?: unknown, attackEnd?: string | null, variants?: Record<string, SpineRole>,
 *   downMode?: SpineRole & { by?: string }, beginDown?: string | null, endDown?: string | null, endProj?: number, endAt?: number,
 *   endMix?: string | null, endHold?: readonly string[], castClip?: boolean, charge?: { loop?: string | null, end?: string | null },
 *   stun?: string | null, die?: string | null, deploy?: string | null, deploys?: Record<string, string>, speed?: number,
 *   speeds?: Record<string, number>, [key: string]: unknown }} SpineRole
 * @typedef {{ idle?: string | readonly string[] | null, deploy?: string | null, die?: string | null, attack?: SpineRole | null,
 *   skill?: SpineRole | null, move?: SpineRole | null, stun?: SpineRole | null, run?: SpineRole | null, channel?: SpineRole | null,
 *   skills?: Record<string, SpineRole>, equip?: Record<string, SpineRoles>, mix?: Record<string, Record<string, string>>,
 *   clipless?: string[], [key: string]: unknown }} SpineRoles `mix`: the skin's mix clips into the attack clips
 *   (tools/assets/anim-keys.mjs mixTable: { to: { from: mix clip } }) — render/spine.js swing plays one when the sim names its
 *   `from`; `clipless`: the attacks the sim names by signal that play no clip (_clipless)
 * @typedef {{ anims?: SpineRoles, animations?: Record<string, number>, hits?: Record<string, number[]>,
 *   bounds?: { height?: number } | null, [key: string]: unknown }} SpineEntry a manifest Spine entry
 *
 * The pixi-spine objects read here (the script-tag runtime has no types), with the display members render/units.js uses.
 * @typedef {'fall' | 'hold' | 'doze' | 'idle'} StunPose the control state of setBase('stun'): SpineActor._enterStun
 * @typedef {{ worldVerticesLength?: number, computeWorldVertices?: SpWorldVerts, region?: unknown, x?: number,
 *   y?: number, width?: number, height?: number, scaleX?: number, scaleY?: number, rotation?: number,
 *   triangles?: ArrayLike<number>, type?: number, endSlot?: SpSlotData | null, [key: string]: unknown }} SpAttachment
 * @typedef {SpAttachment & { worldVerticesLength: number, computeWorldVertices: SpWorldVerts }} SpClipAttachment
 * @typedef {(slot: SpSlot, start: number, count: number, out: Float32Array, offset: number, stride: number) => void} SpWorldVerts
 * @typedef {{ index: number }} SpSlotData
 * @typedef {{ matrix?: { a: number, b: number, c: number, d: number, tx: number, ty: number } | null, a: number, b: number,
 *   c: number, d: number, worldX: number, worldY: number }} SpBone spine-ts's a…d / worldX / worldY, pixi-spine's `matrix`
 * @typedef {{ renderable: boolean }} SpGraphics
 * @typedef {{ data: SpSlotData, bone?: SpBone | null, attachment?: SpAttachment | null,
 *   getAttachment?: () => SpAttachment | null, clippingContainer?: { mask: unknown } | null,
 *   currentGraphics?: SpGraphics | null, color: { a: number }, setAttachment(attachment: unknown): void }} SpSlot
 * @typedef {{ timeScale: number, mixDuration: number, trackTime: number, loop: boolean, mixingFrom: unknown,
 *   animationEnd: number, animationStart: number, animation?: { name: string } | null }} SpTrackEntry
 * @typedef {{ tracks: Array<SpTrackEntry | null>, setAnimation(track: number, name: string, loop: boolean): SpTrackEntry | null,
 *   addAnimation(track: number, name: string, loop: boolean, delay: number): SpTrackEntry | null,
 *   addListener(listener: { event: (entry: unknown, ev: { data?: { name?: string }, stringValue?: string } | null) => void }): void
 * }} SpState
 * @typedef {{ slots: SpSlot[], drawOrder: SpSlot[], skin: unknown, data?: { findSkin?: (name: string) => HeldSkin | null },
 *   setSkin(skin: unknown): void, setSlotsToSetupPose(): void,
 *   findBone(name: string): (SpBone & SpBoneWorld) | null }} SpSkeleton
 * @typedef {{ scaleX: number, scaleY: number, getWorldRotationX(): number, getWorldScaleX(): number,
 *   getWorldScaleY(): number }} SpBoneWorld a bone's turn and scale (the model points read them: render/fxpoints.js)
 * @typedef {{ getAttachments?: () => Array<{ attachment?: SpAttachment | null } | null> }} SpSkin
 * @typedef {{ animations?: Array<{ name: string }>, skins?: SpSkin[] }} SpData PIXI.spine skeleton data
 * @typedef {{ autoUpdate: boolean, state: SpState, stateData: { defaultMix: number }, skeleton: SpSkeleton,
 *   slotContainers: Array<{ visible: boolean } | undefined>, spineData: { findAnimation(name: string): { duration: number } | null },
 *   createGraphics?: (slot: SpSlot, att: SpAttachment) => SpGraphics, tint: number, alpha: number, visible: boolean,
 *   scale: { x: number, y: number, set(x: number, y?: number): void }, position: { set(x: number, y?: number): void },
 *   parent: PIXI.Container | null, getLocalBounds(): { x: number, y: number, width: number, height: number },
 *   update(dt: number): void, destroy(options: object): void }} SpSpine a PIXI.spine.Spine
 * @typedef {{ v: Float32Array, poly: Float32Array, w: Float32Array, a: Float64Array, b: Float64Array }} ClipBuf
 *   the eyelid fallback's scratch buffers
 * @typedef {((rgb: unknown) => number) & { fast?: boolean }} Rgb2hex
 */

/** @param {number} v @param {number} lo @param {number} hi */
const clampN = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * PIXI.utils.rgb2hex for pixi-spine: Spine.update colours every attached slot through it on every update, and in PIXI 7
 * it runs the shared Color — an array compare, a normalise and a copy per call, about a tenth of a skeleton's update in
 * a desktop profile. An [r, g, b(, a)] array gets the same number straight away (Color.normalize clamps each channel to
 * 0..1, refreshInt packs them); anything else goes to PIXI's own (`slow`).
 * @param {unknown} rgb @param {(rgb: unknown) => number} slow
 */
export function fastRgb2hex(rgb, slow) {
  if ((Array.isArray(rgb) || rgb instanceof Float32Array) && rgb.length >= 3 && rgb.length <= 4) {
    const r = clampN(rgb[0], 0, 1), g = clampN(rgb[1], 0, 1), b = clampN(rgb[2], 0, 1);
    return (r * 255 << 16) + (g * 255 << 8) + (b * 255 | 0);
  }
  return slow(rgb);
}

/**
 * Puts fastRgb2hex in PIXI.utils once (pixi-spine reads `PIXI.utils.rgb2hex` at each call).
 * @param {{ utils?: { rgb2hex?: Rgb2hex } } | null | undefined} P PIXI
 */
export function installFastRgb2hex(P) {
  const u = P?.utils;
  if (!u || typeof u.rgb2hex !== 'function' || u.rgb2hex.fast) return;
  const slow = u.rgb2hex;
  const fast = (/** @type {unknown} */ rgb) => fastRgb2hex(rgb, slow);
  fast.fast = true;
  u.rgb2hex = fast;
}

/** Longest wind-up compression (× the rhythm speed) when the look-ahead is shorter than the natural wind-up. */
export const MAX_WIND_SPEEDUP = 2.5;

/**
 * Game seconds a swing's attack mode outlasts its clip (swing): the last frame holds that long before the resting state,
 * so a next swing due on the frame the clip ends (HALF_FRAME: the sim starts it on that frame) never blends through idle.
 */
const SWING_HOLD = 0.1;

/**
 * Playback speed of a swing (pure): the clip reaches its strike frame `hit` (clip seconds; no OnAttack event → the clip
 * end) `windup` game seconds after it starts — 1 / the sim's clip scale (server/sim/ai.js attackTiming), within its
 * [0.1, 10] bounds (MIN_ANIM_SCALE).
 * @param {number} hit @param {number} windup
 */
export function swingSpeed(hit, windup) {
  return clampN(hit / windup, 0.1, 10);
}

/**
 * How long past its begin clip an attack channel's loop waits for the sim's 'endScale' event, s — only a bound for an event that
 * never comes (a view that joined during the cast): the sim sends one as each such cast's projectiles are gone or as it is cut
 * (server/sim/linkcast.js). Longer than a harpoon's flight and pull.
 */
const CHAN_LOOP_MAX = 4;

/** Floor for the one-shot window of a skill clip with no Begin / own Idle (a very short clip still gets frames). */
const SKILL_CLIP_MIN = 0.2;
/** How long past its projectile's life (anims skill `endProj`) a closing channel's loop waits for the sim's 'endScale' event, s. */
const END_LOOP_SLACK = 0.5;
/** Rate of the idle clip of a sleeping ally (battle_misc_table `miscConfig.defaultDozeAnim` 'Idle', `defaultDozeAnimPlaybackSpeed`). */
const DOZE_RATE = 0.65;

/**
 * Attack clip timing (pure). `loopDur` / `hit` are clip seconds (strike frame at `hit`), `interval` and `lead` game
 * seconds. The clip plays at `ts = loopDur / interval` (one loop per attack); started `lead` before the attack it
 * reaches the strike frame on time: from `start = hit − lead·ts` at `ts` when little of the wind-up is lost,
 * otherwise from (nearly) the beginning at up to MAX_WIND_SPEEDUP × ts (`tsWind`).
 * @param {number} loopDur @param {number} hit @param {number} interval @param {number} lead
 * @returns {{ ts: number, tsWind: number, start: number }}
 */
export function windUpPlan(loopDur, hit, interval, lead) {
  const ts = clampN(loopDur / Math.max(0.08, interval), 0.35, 4);
  const L = Math.max(0, lead);
  let start = Math.max(0, hit - L * ts), tsWind = ts;
  if (start > hit * 0.15 && L > 0) {
    tsWind = Math.min(ts * MAX_WIND_SPEEDUP, hit / L);
    start = Math.max(0, hit - L * tsWind);
  }
  return { ts, tsWind, start };
}

/**
 * A clipping attachment (pixi-spine AttachmentType.Clipping = 6).
 * @param {SpAttachment | null | undefined} a
 * @returns {a is SpClipAttachment}
 */
const isClip = (a) => !!a && (a.type === 6 || a.constructor?.name === 'ClippingAttachment' || ('endSlot' in a && 'vertices' in a && !('uvs' in a)));

/** Whether any skin of the skeleton data has a clipping attachment. @param {SpData | null | undefined} data */
export function hasClipping(data) {
  try {
    for (const skin of data?.skins || []) {
      const list = typeof skin.getAttachments === 'function' ? skin.getAttachments() : [];
      for (const e of list) if (isClip(e && e.attachment)) return true;
    }
  } catch { /* unknown runtime shape: assume none */ }
  return false;
}

/**
 * Is (x, y) inside the polygon of `n` points `pts` (flat [x0, y0, x1, y1, …])? Ray casting (PR #384 by @Convey123).
 * @param {number} x @param {number} y @param {ArrayLike<number>} pts @param {number} n
 */
export function pointInPolygon(x, y, pts, n) {
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i * 2], yi = pts[i * 2 + 1], xj = pts[j * 2], yj = pts[j * 2 + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * The eyelid fallback's cut (SpineActor._eyeMaskFallback, GitHub #647): a covered slot is hidden when less than
 * CLIP_HIDE_SHARE of its drawn area lies inside the clip polygon, kept when at least CLIP_KEEP_SHARE does, and in
 * between its centre decides (the 0.2.2 rule, GitHub #177). [ASSUMED] both shares.
 */
const CLIP_HIDE_SHARE = 0.25, CLIP_KEEP_SHARE = 0.5;

/**
 * World geometry of what a slot draws, into `buf.v` (grown to fit): a vertex attachment's world vertices (a mesh), else
 * a region's quad — its attachment rectangle (width × height × scale, rotated, at x / y) through the bone, corners in
 * order. Returns the number of floats written, 0 when nothing is measurable. pixi-spine keeps a bone's world transform
 * in `bone.matrix` (a PIXI Matrix, whose b / c are spine's c / b); spine-ts's a…d / worldX / worldY are read only when
 * there is no matrix — 0.2.2 read those alone, undefined on pixi-spine's bones, so no region was ever measured.
 * @param {SpSlot} slot @param {SpAttachment} att @param {{ v: Float32Array }} buf
 */
function drawnVerts(slot, att, buf) {
  const n = /** @type {number} */ (att.worldVerticesLength) | 0;   // (a region has none: 0)
  if (n >= 2 && typeof att.computeWorldVertices === 'function') {
    if (buf.v.length < n) buf.v = new Float32Array(n);
    att.computeWorldVertices(slot, 0, n, buf.v, 0, 2);
    return n;
  }
  const b = slot.bone;
  // (x, y, width and height are numbers past this check)
  if (att.region === undefined || !b || !Number.isFinite(att.x) || !Number.isFinite(att.y) || !(/** @type {number} */ (att.width) > 0) || !(/** @type {number} */ (att.height) > 0)) return 0;
  const m = b.matrix;
  const a = m ? m.a : b.a, bb = m ? m.c : b.b, c = m ? m.b : b.c, d = m ? m.d : b.d, tx = m ? m.tx : b.worldX, ty = m ? m.ty : b.worldY;
  const hw = (/** @type {number} */ (att.width) * (Number.isFinite(att.scaleX) ? /** @type {number} */ (att.scaleX) : 1)) / 2, hh = (/** @type {number} */ (att.height) * (Number.isFinite(att.scaleY) ? /** @type {number} */ (att.scaleY) : 1)) / 2;
  const rad = ((att.rotation || 0) * Math.PI) / 180, cs = Math.cos(rad), sn = Math.sin(rad);
  const v = buf.v;
  for (let q = 0; q < 4; q++) {
    const px = q === 0 || q === 3 ? -hw : hw, py = q < 2 ? -hh : hh;
    const lx = px * cs - py * sn + /** @type {number} */ (att.x), ly = px * sn + py * cs + /** @type {number} */ (att.y);
    v[q * 2] = a * lx + bb * ly + tx; v[q * 2 + 1] = c * lx + d * ly + ty;
  }
  return 8;
}

/** Twice the signed area of the polygon of `n` points `p` (flat). @param {ArrayLike<number>} p @param {number} n */
function area2(p, n) {
  let s = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) s += p[j * 2] * p[i * 2 + 1] - p[i * 2] * p[j * 2 + 1];
  return s;
}

/**
 * Area of the polygon `poly` (`pn` points) inside the convex polygon `win` (`wn` points): Sutherland–Hodgman with the
 * clip polygon as the subject, so a concave one is measured exactly (the bridge edges a concave subject leaves along the
 * window's border add no area). `buf.a` / `buf.b` are scratch buffers, grown to fit (each pass at most doubles the points).
 * @param {ArrayLike<number>} poly @param {number} pn @param {ArrayLike<number>} win @param {number} wn
 * @param {{ a: Float64Array, b: Float64Array }} buf
 */
function clippedArea(poly, pn, win, wn, buf) {
  const w2 = area2(win, wn);
  if (!(Math.abs(w2) > 1e-9)) return 0;
  const sg = w2 > 0 ? 1 : -1, cap = pn * 2 * 2 ** wn;
  if (buf.a.length < cap) { buf.a = new Float64Array(cap); buf.b = new Float64Array(cap); }
  let src = buf.a, dst = buf.b, m = pn;
  for (let i = 0; i < pn * 2; i++) src[i] = poly[i];
  for (let e = 0; e < wn && m >= 3; e++) {
    const ax = win[e * 2], ay = win[e * 2 + 1], k = (e + 1) % wn, ex = win[k * 2] - ax, ey = win[k * 2 + 1] - ay;
    let o = 0;
    for (let i = 0; i < m; i++) {
      const j = i + 1 < m ? i + 1 : 0;
      const px = src[i * 2], py = src[i * 2 + 1], qx = src[j * 2], qy = src[j * 2 + 1];
      const dp = sg * (ex * (py - ay) - ey * (px - ax)), dq = sg * (ex * (qy - ay) - ey * (qx - ax));
      if (dp >= 0) { dst[o++] = px; dst[o++] = py; }
      if ((dp >= 0) !== (dq >= 0)) { const t = dp / (dp - dq); dst[o++] = px + (qx - px) * t; dst[o++] = py + (qy - py) * t; }
    }
    m = o >> 1;
    const s = src; src = dst; dst = s;
  }
  return m >= 3 ? Math.abs(area2(src, m)) / 2 : 0;
}

/**
 * Does the eyelid fallback hide covered slot `slot` (drawing `att`) under the clip polygon `poly` of `pn` (≥ 3) points?
 * By the share of its drawn area inside the polygon — what the stencil would keep: each mesh triangle (a region: its
 * quad) clips the polygon — and in the middle band (CLIP_HIDE_SHARE … CLIP_KEEP_SHARE), or when no area is measurable
 * (a path, a collapsed mesh), by its centre (mesh: the mean of its vertices; region: its quad's centre).
 * @param {SpSlot} slot @param {SpAttachment} att @param {ClipBuf} buf @param {ArrayLike<number>} poly @param {number} pn
 */
function clipHides(slot, att, buf, poly, pn) {
  const n = drawnVerts(slot, att, buf);
  if (!n) return false;
  const v = buf.v, tri = att.triangles;
  let total = 0, inside = 0;
  if ((/** @type {number} */ (att.worldVerticesLength) | 0) < 2) { total = Math.abs(area2(v, 4)) / 2; inside = clippedArea(poly, pn, v, 4, buf); }
  else if (tri && tri.length >= 3) {
    const w = buf.w;
    for (let k = 0; k + 2 < tri.length; k += 3) {
      const i0 = tri[k] * 2, i1 = tri[k + 1] * 2, i2 = tri[k + 2] * 2;
      if (i0 + 1 >= n || i1 + 1 >= n || i2 + 1 >= n) continue;
      w[0] = v[i0]; w[1] = v[i0 + 1]; w[2] = v[i1]; w[3] = v[i1 + 1]; w[4] = v[i2]; w[5] = v[i2 + 1];
      const a = Math.abs(area2(w, 3)) / 2;
      if (!(a > 0)) continue;
      total += a;
      inside += clippedArea(poly, pn, w, 3, buf);
    }
  }
  const share = total > 1e-6 ? inside / total : NaN;
  if (share < CLIP_HIDE_SHARE) return true;
  if (share >= CLIP_KEEP_SHARE) return false;
  let cx = 0, cy = 0;
  for (let k = 0; k < n; k += 2) { cx += v[k]; cy += v[k + 1]; }
  cx /= n >> 1; cy /= n >> 1;
  return Number.isFinite(cx) && Number.isFinite(cy) && !pointInPolygon(cx, cy, poly, pn);
}

/**
 * The speed of a Born clip `len` s long, `real`: its prefab's `_useRealBornTimeFromAnim` (SpineActor.bornRate).
 * @param {number} len @param {boolean} real
 */
export const bornRateOf = (len, real) => (!real && len > 0 ? len / BORN_TIME : 1);

export class SpineActor {
  /**
   * @param {SpData} spineData PIXI.spine skeleton data
   * @param {SpineEntry} entry manifest Spine entry (anims, animations, hits, bounds, pma)
   */
  constructor(spineData, entry) {
    const P = globalThis.PIXI;
    this.entry = entry;
    /** @type {SpineRoles} */
    this.roles = entry.anims || {};
    this.durations = entry.animations || {};
    installFastRgb2hex(P);
    /** @type {SpSpine} */
    this.spine = new P.spine.Spine(spineData);
    this.spine.autoUpdate = false;
    this.names = new Set((spineData.animations || []).map((a) => a.name));
    /**
     * Clipping attachments render as stencil masks (≈1.5 ms of GPU each per frame on tiled GPUs): such skeletons
     * are drawn through the impostor atlas while clipping is on, and clipping is switched off when too many of them
     * share a field (app.js budget) — then _eyeMaskFallback hides what a closed eyelid would cut (GitHub #177).
     */
    this.clipped = hasClipping(spineData);
    this.clipOn = true;
    /** @type {Set<number>} */
    this._clipHidden = new Set(); // slot indexes the eyelid fallback hid in its last pass (_eyeMaskFallback)
    if (this.clipped) {
      const sp = this.spine;
      const orig = typeof sp.createGraphics === 'function' ? sp.createGraphics.bind(sp) : null;
      if (orig) sp.createGraphics = (slot, att) => { const g = orig(slot, att); if (!this.clipOn && slot.clippingContainer) { slot.clippingContainer.mask = null; g.renderable = false; } return g; };
    }
    try { this.spine.stateData.defaultMix = 0.12; } catch { /* ignore */ }
    /**
     * Called with each Spine clip event's name and string value as the clip reaches it (render/units.js → the audio's
     * spineEvent: the client's SpineAnimator._OnEvent sounds an OnPlayAudio event's string value as
     * battle.ON_SPINE_EVENT_TRIGGER.<id>.<value>, docs/rules/audio.md).
     * @type {((name: string, value: string|null) => void)|null}
     */
    this.onEvent = null;
    try {
      this.spine.state.addListener({ event: (_entry, ev) => { const n = ev?.data?.name; if (n && this.onEvent) this.onEvent(n, ev.stringValue || null); } });
    } catch { /* a runtime without listeners: no clip events */ }
    this.base = 'idle';
    this.mode = 'base';           // base | attack | skillBegin | skillEnd | chant | deploy | die | stun | change | held | aim
    this.endClip = null;          // setForm's closing clip, played as a change clip once the clock reaches endAt,
    this.endAt = 0;               // landing in endRoles (the next form's) when given
    this.endRoles = null;
    this.endLen = 0;              // the game seconds it plays in
    /** @type {number | null} */
    this.chargeUntil = null;      // the clock the charge that opens the running skill ends (castCharge), null: none runs
    this.downIdle = false;        // it rests on the skill's facing-down idle: the end clip of an attack that faced down (_dn)
    this.idled = false;           // it entered its idle state since its latest attack began (enterIdle)
    this.cutUntil = -Infinity;    // the strike to come till then is of a swing whose clip another one replaced (_cutSwing)
    this.stepCast = false;        // its skill's opening clip is a later step's of the ability sequence (castStep; render/fxmap.js STEP_CASTS)
    this.skillIndex = null;       // the skill slot whose clip `skill` plays (setSkillIndex), null = the manifest's primary
    /** @type {string | null} */
    this.skillVariant = null;     // the latest cast's clip variant (setSkill: anims skill `variants`)
    this.skillDown = false;       // the latest cast switched to the skill's facing-down mode (setSkill: anims skill `downMode`)
    /**
     * The unit's facing for the facing-down clips (render/units.js): () => { deploy, face } — deployed facing down, facing
     * down now. null: never down.
     * @type {(() => { deploy: boolean, face: boolean })|null}
     */
    this.downs = null;
    /** @type {number | null} */
    this.deployRate = null;       // the speed of its latest deploy's Born clip (deploy), 1: it has none
    this.realBorn = false;        // its prefab plays the Born clip at its own speed (bornRate; render/units.js, assets.js realBorn)
    /** @type {{ signal: string, interval: number, own: boolean } | null} */
    this.pendingSignal = null;    // a signalSwing waiting for the skill's opening clip to end
    this.runMode = false;         // move on the model's own Run cycle (setRunMode)
    this.formRoles = null;        // the clip set of the form in force (setForm), over the unit's own roles
    this.skillOn = false;
    this.skillOffAt = null;       // the clock when the skill last switched off (skillDying)
    this.baseClip = false;        // the latest swing plays the Default attack clip while a skill is on (units.js onSwing)
    this.skillClipOnce = false;    // skillBegin: the skill's own clip plays once (a clip with no Begin / own Idle)
    this.skillEndPending = false;  // … and the skill turned off inside it: play its End clip / base when it ends
    /** @type {string | null} the clip queued after the skill's begin (_afterBegin); none: the begin's end rests */
    this.beginNext = null;
    this.attackUntil = 0;
    this.clock = 0;
    this.current = '';
    this.frozen = false;
    this.still = false;           // standStill: the idle clip's first frame for good (规程's battle bench)
    /** @type {StunPose | null} */
    this.stunPose = null;         // which control state mode 'stun' shows (setBase)
    this.walkScale = 1;           // the speed its walk is asked for (setWalkScale), × the move role's key-table speed
    /** @type {'clip' | 'fall' | 'freeze' | 'doze' | 'idle' | null} */
    this.stunHow = null;          // mode 'stun': what it plays (_enterStun)
    this.dead = false;
    this.interval = 1;
    /**
     * Enemies (render/units.js, GitHub #58): each attack plays the attack clip once — at its own speed, faster only when
     * the attacks come quicker than the clip — and then the resting state; the sim stands the enemy for exactly that
     * clip (server/sim/ai.js attackStand). Off (operators): each attack still plays the clip once, at the attack rhythm's
     * speed (upstream #506).
     */
    this.clipPerAttack = false;
    this.wound = false;           // wound up for the coming attack (windUp → attack)
    this.swingUntil = null;       // the end of a swing's clip (swing): attacks meanwhile leave it alone
    /**
     * The attack channel the swing plays (swing → _chanOf: begin, then `loop` until the sim's 'endScale', then `end` at 1/k — setEndScale);
     * `v` its end clip's key-table speed, `beginEnd` the clock its begin clip ends, `endAt` the clock its end clip is due (null: not yet
     * asked, or playing), `endTs` that clip's speed.
     * @type {{ loop: string, end: string, v: number, beginEnd: number, endAt: number | null, endTs: number } | null}
     */
    this.chan = null;
    /** @type {ReadonlyArray<readonly string[]> | null} */
    this.fortressClips = null;    // a 要塞's [melee, ranged] clip pairs (render/units.js FORTRESS_CLIPS)
    /** @type {boolean | null} */
    this.atkRanged = null;        // …and whether its latest attack was ranged (null: not known yet — the role's clip)
    this.combatHit = false;       // the latest swing hits an enemy this unit blocks: the role's `combat` clip (units.js onSwing)
    /** @type {{ clip: SpineRole, name: string | null, n: number } | null} */
    this.alt = null;              // the attack clip a role with turns (anims `alts`) plays now: { clip, name, n }
    this.altRandom = Math.random; // its 'random' / 'other' choice
    this._applied = false;        // an update has posed the skeleton since its clip last changed (poseHeld)
    this._appliedTint = undefined; // the tint that update put on the slots (pixi-spine applies `tint` in update)
    this._play(this._idleName(), true);
  }

  /** Enable / disable the skeleton's clipping masks. @param {boolean | number | null | undefined} on */
  setClipping(on) {
    on = !!on;
    if (!this.clipped || on === this.clipOn) return;
    this.clipOn = on;
    if (on) this._showClipHidden();   // the stencil takes over from the eyelid fallback
    for (const slot of this.spine?.skeleton?.slots || []) {
      if (!slot.clippingContainer) continue;
      slot.clippingContainer.mask = on ? slot.currentGraphics || null : null;
      // PIXI makes a released mask renderable again: the clip polygon must never draw as a white shape
      if (slot.currentGraphics) slot.currentGraphics.renderable = false;
    }
  }

  /**
   * The equipped skill (DESIGN §16 loadout, UnitInfo.skillIndex): its own Spine clip when the model has one per skill
   * index (`anims.skills`), else the primary skill's clip; and the unit's resting clips when that skill sets the
   * operator's default mode (`anims.equip`: the client's `Character._GetDefaultModeIndex` — the skill's
   * `_defaultModeIndex` — puts the unit in that mode from `Unit.OnInit`, so its Born / Idle / attack pairs hold all battle).
   * @param {number|undefined} index 0-based skill index
   */
  setSkillIndex(index) {
    this.skillIndex = Number.isInteger(index) ? index : null;
    const idle = this._baseName();
    this._applyRoles();
    if (this.mode === 'base' && !this.dead && this._baseName() !== idle) this._play(this._baseName(), true);
  }

  /**
   * A fast mover walks on its model's own Run cycle (`anims.run`; PR #275 by @xcdoge): 猎狗pro (moveSpeed 1.9, 行动速度很快)
   * ships Move_Loop 0.80 s next to Run_Loop 0.53 s. Composes with setSkillIndex; a model without a Run cycle is unchanged.
   * @param {unknown} on
   */
  setRunMode(on) {
    this.runMode = !!on;
    this._applyRoles();
  }

  /** The unit's own roles (the manifest's, its skill slot's clip and the Run cycle applied) under the form in force. */
  _applyRoles() {
    const anims = this.entry?.anims || {};
    const clip = Number.isInteger(this.skillIndex) && anims.skills ? anims.skills[String(this.skillIndex)] : null;
    const equip = Number.isInteger(this.skillIndex) && anims.equip ? anims.equip[String(this.skillIndex)] : null;
    const run = this.runMode && anims.run ? anims.run : null;
    const sk = clip || anims.skill;
    let variant = this.skillVariant && sk?.variants?.[this.skillVariant] ? { ...sk, ...sk.variants[this.skillVariant] } : null;
    // the mode the skill's buff switched to as the unit faced down (setSkill: anims skill `downMode`)
    // — the variant's own, when the cast's mode has another
    const down = this.skillDown ? (variant || sk)?.downMode : null;
    if (down) variant = { ...(variant || sk), ...down };
    const base = clip || run || equip || variant ? { ...anims, ...equip } : anims;
    if (clip) base.skill = clip;
    if (variant) base.skill = variant;   // this cast's clip variant (setSkill)
    if (run) base.move = run;
    this.baseRoles = base;
    this.roles = this.formRoles ? { ...base, ...this.formRoles } : base;
  }

  /** The unit's own roles: the manifest's with its skill slot's clip (setSkillIndex) and Run cycle — what a form ends in. */
  _baseRoles() { return this.baseRoles || this.entry?.anims || {}; }

  /**
   * Another clip set of the same skeleton — an enemy's mode (render/units.js FORMS: 掠海漂移体's 爬行模式 plays its *_02
   * clips), a 傀儡师's 替身: `roles` override the unit's own roles (null = back to them — the equipped skill's clip
   * included); `change` = a transition clip played once first (also while stunned: the pose it ends in is the one a stun
   * then holds). `end` = { clip, in, roles? } (game s): a closing clip played the same way so that it ends `in` s from
   * now (`len`: fitted to that many game seconds instead of its own length), landing in `roles` — a leader's 重生 ends on its last clip while the sim still holds it, and the next form
   * starts on its own clips. `cut`: the change clip is an ability's cast clip over the unit's state (render/units.js FORMS
   * `castOver`), cut short as the client's state machine plays its own clip (setBase, setWalkScale). `born`: the change
   * clip is the mode's Born clip (bornRate).
   * @param {SpineRoles | null} roles @param {string | readonly string[] | null} [change]
   * @param {{ clip: string, in: number, roles?: SpineRoles | null, len?: number } | null} [end] @param {boolean} [hold]
   * @param {boolean} [cut] @param {boolean} [born]
   */
  setForm(roles, change = null, end = null, hold = false, cut = false, born = false) {
    const anims = this._baseRoles();
    this.formRoles = roles || null;   // kept over a later skill slot (_applyRoles)
    this.roles = roles ? { ...anims, ...roles } : anims;
    this.endClip = null;
    this.changeHold = false;   // (a clip still running for the form before ends in this one's)
    if (this.dead) return;
    if (end && this.has(end.clip) && end.in > 0) {
      this.endClip = end.clip;
      this.endLen = end.len || this.dur(end.clip);
      this.endAt = this.clock + Math.max(0, end.in - this.endLen);
      this.endRoles = end.roles || null;
    }
    if (change && this._changeClips(change).length) this._change(change, hold, born ? this.bornRate(change) : 1, cut);
    else if (this.mode === 'base' || this.mode === 'held') { this.mode = 'base'; this._play(this._baseName(), true); }
    else if (this.mode === 'stun' && this.stunHow !== 'freeze' && this.has(this.roles.stun?.loop)) this._play(this.roles.stun.loop, this._stunLoops());
  }

  /**
   * A dead model that stands on in a form (render/units.js FORMS `stands`): back on the form's clips, after `change`.
   * @param {SpineRoles | null} roles @param {string | readonly string[] | null} [change]
   */
  stand(roles, change = null) {
    this.dead = false;
    this.frozen = false;
    this.mode = 'base';
    this.setForm(roles, change);
  }

  /**
   * Wear the skeleton's Spine skin `name` over its default skin (null: the default skin alone) — render/units.js
   * SKIN_FORMS. A skin this skeleton lacks changes nothing. The slots go back to their setup attachments through the new
   * skin (Skeleton.setSkin alone only swaps the attachments the old skin had on), and the next update re-poses a held
   * model (poseHeld).
   * @param {string | null} name
   */
  setSkin(name) {
    const sk = this.spine?.skeleton;
    if (!sk) return;
    let skin = null;
    if (name) {
      try { skin = sk.data?.findSkin?.(name) || null; } catch { skin = null; }
      if (!skin) return;
    }
    if (sk.skin === skin) return;
    sk.setSkin(skin);
    sk.setSlotsToSetupPose();
    this._applied = false;
  }

  /**
   * Re-pose on the clip set in force right after an immediate form switch (render/units.js STEALTH_FORMS: 假想敌：骨刺's
   * stealth bit; PR #365): a running attack goes on in the new set's attack clip at the same point relative to its
   * strike frame (a pending wind-up still strikes at windUntil), a stun / the resting state restarts on the new set's
   * clip without a crossfade, and the skeleton is posed at once — also while a freeze holds it (`frozen`).
   */
  syncFormPose() {
    if (this.dead) return;
    if (this.mode === 'attack') {
      const track = this.spine.state.tracks[0];
      const clip = this._attackClip();
      if (!track || !clip) return;
      const name = this._loopOf(clip);
      const dur = this.dur(name);
      const oldHit = this._hitTime(this.current, this.dur(this.current));
      const hit = this._hitTime(name, dur);
      const start = clampN(track.trackTime + hit - oldHit, 0, dur);
      const lead = this.wound && this.windUntil != null
        ? Math.max(0, this.windUntil - this.clock) : 0;
      const ts = lead > 0 ? Math.max(0, hit - start) / lead : track.timeScale;
      const tailTs = lead > 0 ? /** @type {number} */ (this.windTs) : ts;   // (wound up: windUp set it)
      this._play(name, track.loop, { start, timeScale: ts, mix: 0 });
      this.attackUntil = this.clock + lead +
        Math.max(0, dur - (lead > 0 ? hit : start)) / tailTs;
    } else if (this.mode === 'stun') {
      const d = this.stunHow === 'fall' ? this.dieClip(this.skillOn) : null;
      if (d) this._play(d, false, { mix: 0, start: this.dur(d) });   // still lying down
      else this._play(this.stunHow === 'clip' && this.has(this.roles.stun?.loop) ? this.roles.stun.loop : this._baseName(), true, { mix: 0 });
    } else if (this.mode === 'base') {
      this._play(this._baseName(), true, { mix: 0 });
    } else {
      return;
    }
    // Apply the new attachments even when normal updates are frozen.
    this.spine.update(0);
  }

  /**
   * Play a form's transition clip once — or its clips one after another (an array: 风丸's 替身 comes on Die_2 then
   * Start_B); attacks and the resting state wait for them (mode 'change') — unless `cut` (setForm): then a new control
   * state or a walk replayed cuts it (setBase, setWalkScale).
   * @param {string | readonly string[]} clip @param {boolean} [hold] @param {number} [speed] its rate (a closing clip's `len`)
   * @param {boolean} [cut]
   */
  _change(clip, hold = false, speed = 1, cut = false) {
    const clips = this._changeClips(clip);
    if (!clips.length) return;
    if (this.mode !== 'change') this.stunWanted = this.mode === 'stun';
    this.frozen = false;
    this.mode = 'change';
    this.changeHold = !!hold;   // the last clip's last frame stays (mode 'held') until the form ends: 赤刃明霄陈 gone
    this.changeCut = !!cut && !hold;
    this._play(clips[0], false, { mix: 0.08, timeScale: speed });
    this.changeNext = clips.slice(1);   // update plays each as the one before ends
    this.changeNextAt = this.clock + this.dur(clips[0]) / speed;
    this.changeUntil = this.clock + this.dur(clips) / speed;
  }

  /** The clips of a change (one name or an array) this skeleton has. @param {unknown} c @returns {string[]} */
  _changeClips(c) { return (Array.isArray(c) ? c : [c]).filter((n) => this.has(n)); }

  /** @param {unknown} name @returns {name is string} */
  has(name) { return !!name && this.names.has(/** @type {string} */ (name)); }
  /** @param {string | readonly string[]} name @returns {number} */
  dur(name) {
    if (Array.isArray(name)) return name.reduce((t, n) => t + (this.has(n) ? this.dur(n) : 0), 0);   // clips in a row
    // (`name` is one clip here: Array.isArray does not narrow a readonly array out)
    const d = this.durations[/** @type {string} */ (name)]; return typeof d === 'number' && d > 0 ? d : this._durFromData(/** @type {string} */ (name));
  }

  /** @param {string} name */
  _durFromData(name) {
    try { const a = this.spine.spineData.findAnimation(name); return a && a.duration > 0 ? a.duration : 1; } catch { return 1; }
  }

  /**
   * The running skill's mode attacks without a clip (anims skill `stance`: the client's attack `_animKey ""`,
   * tools/assets/anim-overrides.mjs applyModeAttacks — 烛煌 S3, 白面鸮 S2 …): its idle, else its loop, stays on as the stance.
   */
  _skillStance() {
    const sk = this.roles.skill;
    return !!(this.skillOn && sk?.stance && (this.has(sk.idle) || this.has(sk.loop)));
  }

  /**
   * An attack now plays no clip (the client's attack `_animKey ""`): a stance skill runs (_skillStance), or the attack falls to
   * the attack role and that is a stance (anims attack `stance`: the Default mode's attack without a clip — 薄绿, 蜜蜡,
   * 卡涅利安, 圣聆初雪 —, whose Idle stays on; tools/assets/anim-overrides.mjs applyModeAttacks).
   */
  _stance() {
    return this._skillStance() || (!!this.roles.attack?.stance && !this._attackClip());
  }

  /**
   * The attack the sim names by `signal` (the 'atk' event's 5th field) is a child of the attack group that plays no clip
   * (anims `clipless`, tools/assets/anim-keys.mjs cliplessChildren — 丰川祥子's RangedAlways note): the clip on the track
   * stays.
   * @param {unknown} signal
   */
  _clipless(signal) {
    const c = this.roles.clipless;
    return typeof signal === 'string' && Array.isArray(c) && c.includes(signal);
  }

  _idleName() {
    const sk = this.roles.skill;
    // (a stance needs the skill role: _skillStance)
    if (this._skillStance()) return this._dn(sk, this.has(/** @type {SpineRole} */ (sk).idle) ? /** @type {SpineRole} */ (sk).idle : /** @type {SpineRole} */ (sk).loop);
    if (this.skillOn && sk && this.has(sk.idle)) return this._dn(sk, sk.idle);
    // a form's idle may list clips: the first this skeleton has (render/units.js FORMS: 泥岩 asleep)
    const idle = [this.roles.idle].flat().find((n) => this.has(n));
    return idle || (this.has('Idle') ? 'Idle' : [...this.names][0]);
  }

  _baseName() {
    if (this.base === 'move') {
      const mv = this.roles.move;
      if (mv && this.has(mv.loop)) return mv.loop;
    }
    return this._idleName();
  }

  /**
   * @param {string | null | undefined} name
   * @param {boolean} loop
   * @param {{ timeScale?: number, mix?: number, track?: number, start?: number }} [o]
   */
  _play(name, loop, { timeScale = 1, mix, track = 0, start = 0 } = {}) {
    if (!this.has(name)) return false;
    const st = this.spine.state;
    const e = st.setAnimation(track, name, loop);
    if (e) {
      e.timeScale = timeScale * this._walkSpeed(name, loop);
      if (mix != null) e.mixDuration = mix;
      if (start) e.trackTime = start;
    }
    this.current = name;
    this._applied = false;
    return true;
  }

  /** @param {string | null | undefined} name @param {boolean} loop @param {number} [timeScale] */
  _queue(name, loop, timeScale = 1) {
    if (!this.has(name)) return false;
    const e = this.spine.state.addAnimation(0, name, loop, 0);
    if (e) e.timeScale = timeScale * this._walkSpeed(name, loop);
    this._applied = false;
    return true;
  }

  /**
   * The walk loop's speed: the speed its walk is asked for (`walkScale`, setWalkScale) × its key-table speed (the move
   * role's `speed`, an enemy's `Move` key: tools/assets/anim-overrides.mjs putEnemyAttackKeys — the client's
   * `SpineAnimator.PlayAnimation` plays a key's clip at the speed asked × its `_animations` row's `speed`; docs/rules/render.md
   * 「적 키 표의 재생 배율」), 1 for any other clip. @param {string} name @param {boolean} loop
   */
  _walkSpeed(name, loop) {
    const mv = this.roles.move;
    if (!loop || !mv || mv.loop !== name) return 1;
    return (typeof mv.speed === 'number' && mv.speed > 0 ? mv.speed : 1) * this.walkScale;
  }

  /**
   * The speed an enemy's walk is asked for (render/units.js: b.snap `walk` — its move speed buffs and slows, the client's
   * `Enemy.PlayMoveAnim`, played again by `Enemy.OnAttributeDirty` as they change): a walk loop on track 0 takes it at
   * once. A cast clip over the walk (setForm `cut`) ends there: the walk is played again over it (假想敌：淤困's Start).
   * @param {number} k
   */
  setWalkScale(k) {
    const v = Number.isFinite(k) && k >= 0 ? k : 1;
    if (v === this.walkScale) return;
    this.walkScale = v;
    // (only while it walks: the client replays Move only in its MOVE state; the sim sends a speed only for a walking
    // enemy, so the first one after a stand is no change of the attribute)
    if (this.mode === 'change' && this.changeCut && this.base === 'move' && !this.stunWanted && !this.dead) {
      this.mode = 'base';
      this._play(this._baseName(), true);
      return;
    }
    const e = this.spine.state.tracks[0];
    const name = e?.animation?.name;
    // (the walk loop is played at its walk speed alone: _baseName through _play / _queue without a timeScale)
    if (e && name && e.loop && this.roles.move?.loop === name) e.timeScale = this._walkSpeed(name, true);
  }

  /**
   * Resting state from the snapshot. `pose` (with 'stun'): the control state it is in (_enterStun).
   * @param {string} base @param {StunPose | null} [pose]
   */
  setBase(base, pose = null) {
    if (this.dead || this.still) return;
    const b = base === 'move' || base === 'stun' ? base : 'idle';
    this.stunPose = b === 'stun' ? pose : null;
    // a mode change clip plays out first; the resting state it lands in is remembered — but a cast clip over the walk
    // (setForm `cut`) gives way to a control state entered meanwhile: the client's Enemy.States.StunState stops the
    // animator (or plays its Stun), FreezeState stops it, LevitateState plays Idle (a stun already on as it began
    // goes on under it: the cast played over that state)
    if (this.mode === 'change' && this.changeCut && b === 'stun' && !this.stunWanted) { this.mode = 'base'; this._enterStun(); return; }
    if (this.mode === 'change') { this.stunWanted = b === 'stun'; if (b !== 'stun') this.base = b; return; }
    if (this.mode === 'held') { if (b !== 'stun') this.base = b; return; }   // a held change clip: the form's end decides
    if (b === 'stun') { this._enterStun(); return; }
    if (this.mode === 'stun') { this.base = b; this._leaveStun(); return; }
    if (b === this.base) return;
    this.base = b;
    if (this.mode === 'base') this._play(this._baseName(), true);
  }

  /**
   * The pose of a control state (docs/rules/render.md 「아군 기절 모션」, the client's states):
   *   'fall'  an operator's stun — StunState plays "Stun" when the model has it (the running skill's own first), else
   *           "Die", once, and lies on its last frame until the stun ends;
   *   null    an enemy's stun or sleep — its StunState plays only "Stun"; without one the clip stops where it is;
   *   'hold'  a freeze, of either side — FreezeState stops the clip where it is (a fallen operator stays down), whatever
   *           clips the model has; a stun after it starts the fall anew;
   *   'doze'  a sleeping ally — DozeState plays "Idle" (its mode's) at DOZE_RATE, also over a stun or a freeze;
   *   'idle'  a levitated enemy — LevitateState plays "Idle".
   */
  _enterStun() {
    this.downIdle = false;   // (the stun ends in the idle state, a sleep plays its `Idle`)
    // the running skill's own stun clip (anims skill `stun`: its mode's Stun pair, SKILL_STATE_CLIPS — 迷迭香 S3)
    const ss = this.skillOn ? this.roles.skill?.stun : null;
    const s = this.has(ss) ? { begin: null, loop: ss, end: null } : this.roles.stun;
    const pose = this.stunPose;
    const how = pose === 'hold' ? 'freeze' : pose === 'doze' || pose === 'idle' ? pose
      : s && this.has(s.loop) ? 'clip' : pose === 'fall' && this.dieClip(this.skillOn) ? 'fall' : 'freeze';
    if (this.mode === 'stun' && how === this.stunHow) return;
    this.mode = 'stun';
    this.stunHow = how;
    this.frozen = false;
    if (how === 'doze' || how === 'idle') {
      // the clip it already stands on runs on at the new rate (SkeletonAnimation.AnimationName: the same clip is not set anew)
      const name = this._idleName(), timeScale = how === 'doze' ? DOZE_RATE : 1;
      const e = this.spine.state.tracks[0];
      if (e?.loop && this.current === name && e.animation?.name === name) e.timeScale = timeScale;
      else this._play(name, true, { timeScale });
    } else if (how === 'clip') {
      // (how is 'clip' only with a stun role; the Stun_Begin is the skin's mix clip from a standing clip: not when it lay
      // frozen on its Stun)
      const lay = this.current === /** @type {SpineRole} */ (s).loop || this.current === /** @type {SpineRole} */ (s).begin;
      if (!lay && this.has(/** @type {SpineRole} */ (s).begin)) { this._play(/** @type {SpineRole} */ (s).begin, false); this._queue(/** @type {SpineRole} */ (s).loop, true); }
      else this._play(/** @type {SpineRole} */ (s).loop, this._stunLoops());
    } else if (how === 'fall') {
      this._play(this.dieClip(this.skillOn), false, { mix: 0.05 });
    } else {
      this.frozen = true;
    }
  }

  /**
   * Whether the stun clip in force loops. An operator's Stun clip without a Stun_Begin plays once and holds its last
   * frame — its prefab's `_animations` entry is `loop` 0 (泡泡, 维什戴尔, 引星棘刺, 凯尔希·思衡托, 迷迭香 Stun and
   * Stun_Skill_3); the Stun after a Stun_Begin is `loop` 1 (浊心斯卡蒂, 魔王). An enemy's stun clip loops as before.
   */
  _stunLoops() {
    return this.stunPose !== 'fall' || this.has(this.roles.stun?.begin);
  }

  _leaveStun() {
    // a resting clip that is the looping stun clip itself goes on (a mode whose hooker excludes Idle / Move plays nothing
    // for them, so the client's Stun clip keeps running: 吉兆飞鳞's Stun, render/units.js FORMS)
    const how = this.stunHow, sk = this.roles.skill;
    const keep = how === 'clip' && this._stunLoops() && this.current === this._baseName();
    this.frozen = false;
    this.mode = 'base';
    this.stunHow = null;
    if (this.chargeUntil != null && this._resumeCharge()) return;
    if (how === 'doze' || how === 'idle') {
      // its skill ended while it slept on the skill's idle: the skin's end clip leads out of it (缇缇 S2's Skill_2_End)
      if (!this.skillOn && sk && this.current === sk.idle && this.current !== this._baseName() && this._skillEnd(sk)) return;
      const e = this.spine.state.tracks[0];
      if (e && this.current === this._baseName()) { e.timeScale = this._walkSpeed(this.current, true); return; }
    }
    if (!keep) this._play(this._baseName(), true);
  }

  /**
   * An attack is due in `lead` game seconds (the renderer sees it ahead in the snapshot buffer): start the attack
   * clip from its wind-up so the strike frame lands when the attack event is rendered. Returns true once started;
   * false when it is still too early (call again next frame) or there is nothing to wind up.
   * @param {number} interval @param {number} lead @param {boolean} [once] @param {string | null} [signal]
   */
  windUp(interval, lead, once = false, signal = null) {
    if (this.dead || this.mode === 'stun' || this.mode === 'die' || this.mode === 'change' || this.mode === 'held' || this.mode === 'chant' || this.mode === 'aim' || !(lead >= 0)) return false;
    if (this._endPlaying()) return false; // local patch
    if (this._swinging()) return false;   // a swing (b.ev 'swing') drives the clip
    if (this._clipless(signal)) return false;   // an attack that plays no clip
    const clip = this._attackClip();
    if (!clip) return false;
    const per = this.clipPerAttack || !!clip.strike; // local patch: a strike skill clip plays once per attack
    // one queued attack owns one wind-up; a later attack may begin while the previous one's recovery still plays
    // the attack is another ability with its own clip (the 'atk' event's signal: 黍 S3's Heal): its wind-up, not the role's
    const sig = signal ? clip.signals?.[signal] : null;
    const own = typeof sig === 'string' && this.has(sig);
    let name = own ? this._dn(clip, sig) : this._loopOf(clip);
    if (this.mode === 'attack' && this.current === name && (once || this.wound)) return false;
    if (!own && this._nextAlt(clip)) name = this._loopOf(clip);
    const loopDur = this.dur(name);
    // a one-off cast plays at the clip's own speed (one loop per clip length), whatever the attack rhythm
    const iv = once ? loopDur : clampN(Number.isFinite(interval) && interval > 0 ? interval : this.interval, 0.08, 8);
    const hit = this._hitTime(name, loopDur);
    // clip per attack: its own speed, sped up only when the attacks come quicker than the clip
    const plan = windUpPlan(loopDur, hit, per && !once ? Math.min(iv, loopDur) : iv, lead);
    if (!(hit > 0) || lead * plan.ts > hit + 1e-6) return false;
    if (!once) this.interval = iv;
    this.mode = 'attack';
    // every attack plays its clip once — an operator's at the rhythm speed (plan.ts), no loop held past it (upstream #506)
    this.attackUntil = this.clock + lead + Math.max(0, loopDur - hit) / plan.ts;
    this._play(name, false, { timeScale: plan.tsWind, start: plan.start, mix: 0.06 });
    this.windTs = plan.ts;
    this.windUntil = this.clock + lead;
    this.wound = true;
    return true;
  }

  /**
   * A normal attack's swing starts now (b.ev 'swing'; docs/rules/render.md 「공격 모션」): its strike — the 'atk' events —
   * comes `windup` game seconds later. The attack clip plays once from its first frame at swingSpeed (the official
   * speed: its OnAttack frame meets the strike), then holds and rests; the 'atk' events of that strike leave it alone
   * (attack). `first`: the sim opened this swing with its first-attack begin (the 'swing' event's 8th field). `signal`: the
   * child ability the sim casts in its place (the 9th field); a clip the role names for it is the whole swing (折桠 S2's
   * FirstAttack `Skill_2_Begin`, 慕斯's double attack `Attack_2`). Returns false when nothing was started (stunned, dying, a
   * change clip, no attack clip, no wind-up — the 'atk' path then shows the strike as before). `scale`: the sim's clip
   * scale of a swing whose strike is not its clip's OnAttack frame (the 'swing' event's 12th field — an ability with
   * `_waitForAttackEvent` off strikes at its `_preDelay`: 伊芙利特 S2's 炎爆 plays `Attack` at its own speed and strikes
   * 1.25 s in); the clip then plays at 1 / scale, not fitted to the wind-up. `named`: the clip the sim timed the swing on
   * (the 13th field — a 'replace' cast's skill ability, 斥罪 S1's plain cast Attack, 锏 S1 Skill_1), played in place of the
   * role's when the skeleton has it. `from`: the clip whose skin mix clip the sim opened the swing on (the 14th field — a mode
   * switch mid-attack, 阿柯尔特 S2 Attack → Skill_2_Begin → Skill_2_Loop): that mix clip (anims `mix`) leads the swing as a
   * begin does.
   * @param {number} windup @param {string | null} [alt] @param {unknown} [first] @param {unknown} [signal] @param {unknown} [scale]
   * @param {unknown} [named] @param {unknown} [from]
   */
  swing(windup, alt = null, first = false, signal = null, scale = null, named = null, from = null) {
    this._chargeOver();
    if (this.dead || this.mode === 'stun' || this.mode === 'die' || this.mode === 'change' || this.mode === 'held' || this.mode === 'chant' || this.mode === 'aim' || !(windup > 0)) return false;
    if (this._endPlaying()) return false; // local patch
    const clip = this._attackClip();
    if (!clip) return false;
    const sig = typeof signal === 'string' && signal ? clip.signals?.[signal] : null;
    const own = typeof sig === 'string' && this.has(sig) ? this._dn(clip, sig) : null;
    const sim = !own && typeof named === 'string' && named ? this._dn(clip, named) : null;
    const take = sim && this.has(sim) ? sim : null;
    if (!own && !take) this._nextAlt(clip, alt);
    const chan = own ? null : this._chanOf(clip, take, named);
    const name = chan?.begin ?? own ?? take ?? this._loopOf(clip);
    const loopDur = this.dur(name);
    const hits = this.entry.hits && this.entry.hits[name];
    // the strike frame; a clip with no OnAttack event strikes as the swing ends (the sim's attackTiming)
    const hit = Array.isArray(hits) && hits.length && Number.isFinite(hits[0]) ? clampN(hits[0], 0, loopDur) : loopDur;
    const rate = typeof scale === 'number' && scale > 0 ? scale : null;
    if (!(hit > 0) && !rate) return false;
    // the first swing of a spell of attacks opens on the role's begin clip (the client's ThreePartOneshotAnimation
    // `_onlyPlayBeginAnimWhenFirstAttack`, the sim's `first`): begin and attack clip share the wind-up, as the client
    // scales them together and the sim strikes after both (server/sim/ai.js attackTiming)
    const begin = own || take || chan ? null : this._mixBegin(clip, name, from) ?? this._firstBegin(clip, !!first);
    const lead = begin ? this.dur(begin) : 0;
    const ts = rate ? clampN(1 / rate, 0.1, 10) : swingSpeed(hit + lead, windup);
    this.mode = 'attack';
    this.attackUntil = this.clock + (lead + loopDur) / ts + SWING_HOLD;
    this.chan = chan ? { loop: chan.loop, end: chan.end, v: chan.v, beginEnd: this.clock + loopDur / ts, endAt: null, endTs: 1 } : null;
    if (chan) this.attackUntil = this.clock + loopDur / ts + CHAN_LOOP_MAX;
    this.swingUntil = this.attackUntil;
    this.idled = false;
    this.cutUntil = -Infinity;
    this.swingAt = this.clock;
    this.swingWindup = windup;
    this.swingFirst = !!first;
    this.swingScale = rate;
    /** @type {string | null} */
    this.swingSignal = own ? /** @type {string} */ (signal) : null;
    /** @type {string | null} */
    this.swingNamed = take ? /** @type {string} */ (named) : null;
    /** @type {string | null} */
    this.swingFrom = typeof from === 'string' && from ? from : null;
    this.windUntil = null;
    this.wound = false;
    if (begin) { this._play(begin, false, { timeScale: ts, mix: 0.06 }); this._queue(name, false, ts); }
    else this._play(name, false, { timeScale: ts, mix: 0.06 });
    if (chan) this._queue(chan.loop, true, chan.vLoop);
    return true;
  }

  /**
   * The attack channel (the client's ThreePartChannelingAnimation of an attack ability that waits for its projectiles: docs/rules/sim.md
   * 「투사체를 기다리는 시전」) a swing of role `clip` plays, else null: its begin clip — whose OnAttack meets the strike —, its loop until
   * the sim's 'endScale' event, its end clip (setEndScale). 歌蕾蒂娅 S2's mode attack (the role's `attackBegin` / loop / `attackEnd`,
   * `chanBegin`); a 'replace' cast the sim names on the skill role's begin clip (`named`, the 'swing' event's 13th field: 歌蕾蒂娅 S1's
   * Skill_1_Begin, 崖心 S1's Skill_Start), with that role's loop and end. `take`: that clip as the skeleton has it.
   * @param {SpineRole} clip @param {string | null} take @param {unknown} named
   * @returns {{ begin: string, loop: string, end: string, v: number, vLoop: number } | null}
   */
  _chanOf(clip, take, named) {
    const sk = this.roles.skill;
    const role = take ? (sk && named === sk.begin ? sk : null) : clip.chanBegin ? clip : null;
    if (!role) return null;
    const begin = take ?? this._dn(role, role.attackBegin);
    const loop = this._dn(role, take ? role.loop : this._loopOf(role));
    const end = this._dn(role, take ? role.end : role.attackEnd);
    const hits = begin ? this.entry.hits?.[begin] : null;
    if (typeof end !== 'string' || !this.has(begin) || !this.has(loop) || !this.has(end) || !(Array.isArray(hits) && hits.length)) return null;
    return { begin: /** @type {string} */ (begin), loop: /** @type {string} */ (loop), end, v: this._keySpeed(role, end), vLoop: this._keySpeed(role, /** @type {string} */ (loop)) };
  }

  /** An attack channel's swing plays (swing → _chanOf): its begin, its loop, or its end clip. */
  _chanSwinging() { return !!this.chan && this._swinging(); }

  /**
   * The begin clip of a swing of role `clip` (null: none) — not on a blocked enemy's own clip (`combat`). A first attack
   * the sim flagged (`first`: it opened on a begin — a ThreePart's, or the skin's mix clip from the mode's Idle) opens on a
   * skill clip's `firstAttackBegin`, the attack role's `begin` when `firstBegin` marks it the client's first-attack-only begin
   * (tools/assets/anim-overrides.mjs FIRST_ATTACK_BEGIN), or `attackBegin` (the skin's mix clip from rest: 澄闪 Attack_Start,
   * only on that notice). An attack channel's `attackBegin` (`chanBegin`: 歌蕾蒂娅 S2's) begins every swing of its own (_chanOf).
   * @param {SpineRole} clip @param {boolean} first
   */
  _firstBegin(clip, first) {
    if (this._swingClip(clip) !== clip) return null;
    const b = first ? clip.firstAttackBegin || (clip.firstBegin ? clip.begin : null) || clip.attackBegin : null;
    return this.has(b) ? this._dn(clip, b) : null;
  }

  /**
   * The skin's mix clip a swing of role `clip` playing clip `name` opens on when the sim names the clip on the track it comes
   * from (`from`, the 'swing' event's 14th field: SpineAnimator.TryApplyCustomMixAnimSettings plays the row's clip, then the
   * attack clip — anims `mix`, the facing-down clip's own row first), else null.
   * @param {SpineRole} clip @param {string} name @param {unknown} from
   */
  _mixBegin(clip, name, from) {
    if (typeof from !== 'string' || !from) return null;
    const m = this.roles.mix;
    const b = m?.[name]?.[from] ?? (typeof clip.loop === 'string' ? m?.[clip.loop]?.[from] : null);
    return this.has(b) ? b : null;
  }

  /**
   * The swing playing now as { windup, elapsed, alt, combat } (game s; alt = its clip of a role with turns, combat = it hits
   * an enemy this unit blocks), else null — a model swapped mid-swing carries it over
   * (units.js: an operator turned Front ⇄ Back as its attack starts, render/face-turn.js).
   */
  swingElapsed() {
    return this._swinging() && this.swingAt != null
      ? { windup: this.swingWindup, elapsed: Math.max(0, this.clock - this.swingAt), alt: this.alt?.name ?? null, combat: this.combatHit, first: this.swingFirst, signal: this.swingSignal ?? null, scale: this.swingScale ?? null, clip: this.swingNamed ?? null, from: this.swingFrom ?? null } : null;
  }

  /** A swing's clip is playing (swing): the 'atk' events of its strike, and any other attack meanwhile, leave it alone. */
  _swinging() {
    return this.mode === 'attack' && this.swingUntil != null && this.clock <= this.swingUntil;
  }

  /**
   * local patch (maintainer report 2026-10-07, video: 锏 S3's finisher is her Skill_3_End): a skill's End clip plays out — the
   * next normal attack does not cut it (it cut it at once: she struck with the plain Attack). The last clip of a row can be cut: the
   * sim holds the attacks for that row's ability (歌蕾蒂娅 S3's FinalAttack ends before its Skill_3_End does)
   */
  _endPlaying() { return this.mode === 'skillEnd' && this.clock < /** @type {number} */ (this.skillEndUntil) && !(this.endRow && !this.endNext?.length) && !this.endIsMix; }

  /**
   * An attack happened now. `interval` = seconds between attacks (game time already scaled to real); `once` = a one-off
   * cast (no rhythm): the clip plays once at its own speed from its strike frame, then the resting state.
   * @param {number} interval @param {boolean} [once] @param {string | null} [signal]
   */
  attack(interval, once = false, signal = null) {
    this._chargeOver();
    if (this.dead || this.mode === 'stun' || this.mode === 'die' || this.mode === 'change' || this.mode === 'held' || this.mode === 'chant' || this.mode === 'aim') return;   // a form change / 吟唱 plays out
    if (this._endPlaying()) return; // local patch
    if (!once) this.interval = clampN(Number.isFinite(interval) && interval > 0 ? interval : this.interval, 0.08, 8);
    if (this._clipless(signal)) return;   // a child of the attack group that plays no clip: the clip on the track stays
    const sig = signal ? this._attackClip()?.signals?.[signal] : null;
    if (this.has(sig) && !(signal === this.swingSignal && this._swinging())) { this._signalStrike(sig); return; }
    if (this._swinging()) return;   // the strike of a swing already playing at the official speed
    if (this.clock <= this.cutUntil) return;   // the strike of a swing whose clip was replaced
    this.chan = null;
    this.idled = false;
    const clip = this._attackClip();
    if (!clip) return;
    let name = this._loopOf(clip);
    // a role with turns: each attack not wound up for takes the next clip (a wound-up one took it in windUp)
    if (!(this.mode === 'attack' && this.current === name && this.wound) && this._nextAlt(clip)) name = this._loopOf(clip);
    const loopDur = this.dur(name);
    const per = (this.clipPerAttack || !!clip.strike) && !once; // local patch: a strike skill clip
    // clip per attack: its own speed (ts 1), faster only when the attacks come quicker than the clip
    const ts = once ? 1 : per ? clampN(loopDur / Math.min(this.interval, loopDur), 1, 4) : clampN(loopDur / this.interval, 0.35, 4);
    const hit = this._hitTime(name, loopDur);
    // (an actor still playing the previous attack's clip was not wound up for this one)
    const wasAttacking = this.mode === 'attack' && this.current === name && this.wound;
    this.mode = 'attack';
    // the clip once, to its end (upstream #506: an operator's looped on for 1.4 intervals — a swing with no attack)
    this.attackUntil = this.clock + Math.max(0, loopDur - hit) / ts;
    this.windUntil = null;
    this.wound = false;
    if (!wasAttacking) {
      // not wound up (no look-ahead, e.g. a batch that arrived late): the sim already resolved the hit, so show the
      // strike frame now — unless a clip-per-attack actor's rhythm leaves room for the whole clip (interval ≥ clip):
      // then the clip plays complete from its wind-up at its own speed, the strike a little late (重犯's iron ball
      // lifts before the slam; #246 by @TsangAsuna, accepted by the owner on 2026-10-07). Only the clip-per-attack
      // actors (enemies), not our strike skill clips (`clip.strike`), which keep their strike-frame start
      const whole = this.clipPerAttack && per && this.interval >= loopDur;
      if (whole) this.attackUntil = this.clock + loopDur / ts;
      this._play(name, false, { timeScale: ts, start: whole ? 0 : hit, mix: 0.06 });
    } else {
      const e = this.spine.state.tracks[0];
      if (e) {
        e.timeScale = ts;
        // an operator's wound-up clip: re-phase gently so its strike frame lines up with this attack (a coarse or batched
        // update may have crossed windUntil) — it adjusts the prepared clip, it starts no other swing
        if (!once && !per) {
          const t = e.trackTime % loopDur;
          let d = hit - t;
          if (d > loopDur / 2) d -= loopDur; else if (d < -loopDur / 2) d += loopDur;
          e.trackTime += d * 0.8;
        }
      }
    }
  }

  /**
   * An attack the sim marks as another ability of the client (the 'atk' event's signal: a talent's own attack, 'T.1') whose
   * role names a clip for it (anims `signals`, tools/assets/anim-overrides.mjs SIGNAL_CLIPS — 圣约送葬人's 受选之人 shot
   * Attack_B): that clip once at its own speed from its strike frame — the sim resolved the strike already — over a
   * swing still playing; the other 'atk' events of the same strike leave it alone.
   * @param {string} name
   */
  _signalStrike(name) {
    if (this.mode === 'attack' && this.current === name && this.signalAt === this.clock) return;
    const dur = this.dur(name);
    const hit = this._hitTime(name, dur);
    this.mode = 'attack';
    this.windUntil = null;
    this.wound = false;
    this.signalAt = this.clock;
    this.attackUntil = this.clock + Math.max(0, dur - hit);
    this.swingUntil = this.attackUntil;   // what follows of this strike leaves the clip alone (_swinging)
    this.swingAt = null;
    this._play(name, false, { start: hit, mix: 0.06 });
  }

  /**
   * A behaviour of the attack ability that strikes nothing, as an fx `signal` tells (秘术师 storing an energy: fx
   * 'mysticStore' { signal: 'store' }): the role's `signals` clip once from its start over `interval` game seconds (its
   * attack time, as the client scales an attack clip). `own`: an ability that plays the clip at speed 1 (an
   * AnimationEmitBehaviour: 凛御银灰 S3's BirdAura Skill_3_Deploy) — then `interval` is how long it holds (another clip takes
   * over then; 0: the whole clip). False when the role names none.
   * @param {string} signal @param {number} interval @param {boolean} [own]
   */
  signalSwing(signal, interval, own = false) {
    if (this.dead || this.mode === 'stun' || this.mode === 'die' || this.mode === 'change' || this.mode === 'held' || this.mode === 'chant') return false;
    if (this._endPlaying()) return false;
    // a swing before its strike is left alone; after it, its clip's tail is cut, as the next swing would (the behaviour
    // takes the attack's turn: 琳琅诗怀雅 S2's throw came while her last Attack still played out and showed nothing)
    if (this._swinging() && !(this.swingAt != null && this.clock >= this.swingAt + (this.swingWindup || 0))) return false;
    const role = this._attackClip();
    const raw = role?.signals?.[signal];
    if (!this.has(raw)) return false;
    const name = this._dn(role, raw);   // (the running mode's pair: 涤火杰西卡's S3[D])
    // the skill's opening clip plays out first (新约能天使 S3: Skill_3_Begin, then the strike at the 投递坐标)
    if (this.mode === 'skillBegin' && this.clock < /** @type {number} */ (this.skillBeginUntil)) { this.pendingSignal = { signal, interval, own }; return true; }
    const dur = this.dur(name);
    const ts = own ? 1 : swingSpeed(dur, clampN(Number.isFinite(interval) && interval > 0 ? interval : this.interval, 0.08, 8));
    this.mode = 'attack';
    this.windUntil = null;
    this.wound = false;
    this.attackUntil = this.clock + (own ? (Number.isFinite(interval) && interval > 0 ? Math.min(dur, interval) : dur) : dur / ts + SWING_HOLD);
    this.swingUntil = this.attackUntil;
    this.swingAt = null;
    this.signalAt = this.clock;
    this._play(name, false, { timeScale: ts, mix: 0.06 });
    return true;
  }

  /**
   * The ability that follows an `own` signal's clip plays the resting one now (凛御银灰 S3: his bird left the operator within
   * the 1.1 s of svash2_s_3[idle_anim], whose finish casts IdleAnim — Idle): that clip, still running, ends on the next frame
   * the way its held time would end it; anything else that took over is left alone.
   * @param {string} signal
   */
  signalOver(signal) {
    if (this.pendingSignal?.signal === signal) this.pendingSignal = null;
    if (this.mode !== 'attack' || this.swingAt != null) return;
    const role = this._attackClip();
    const raw = role?.signals?.[signal];
    if (!this.has(raw) || this.current !== this._dn(role, raw)) return;
    this.attackUntil = this.swingUntil = Math.min(this.attackUntil, this.clock);
  }

  /**
   * A channel the sim holds on (an fx `signal` with `on`: 蕾缪安 S2's aim, the S2 mode's Aim ability beside its Normal attack —
   * tools/assets/anim-overrides.mjs SIGNAL_CLIPS { begin, loop, end }): on = its begin once, then its loop until off; off =
   * its end, played out as a skill's End is (mode skillEnd), then the resting state. The running skill's clip names it, else
   * the attack role. False when no role names a channel for `signal`.
   * @param {string} signal @param {unknown} on
   */
  holdSignal(signal, on) {
    const sk = this.skillOn ? this.roles.skill?.signals?.[signal] : null;
    const ch = sk && typeof sk === 'object' ? sk : this.roles.attack?.signals?.[signal];
    if (!ch || typeof ch !== 'object' || !this.has(ch.loop)) return false;
    if (!on) {
      if (this.mode !== 'aim') return true;
      this.mode = 'base';
      if (!this._skillEnd({ end: ch.end })) this._play(this._baseName(), true, { mix: 0.08 });
      return true;
    }
    if (this.dead || this.mode === 'stun' || this.mode === 'die' || this.mode === 'change' || this.mode === 'held' || this.mode === 'chant') return false;
    if (this.mode === 'aim') return true;
    this.mode = 'aim';
    this.windUntil = null;
    this.wound = false;
    this.swingUntil = null;
    if (this.has(ch.begin)) { this._play(ch.begin, false, { mix: 0.08 }); this._queue(ch.loop, true); } else this._play(ch.loop, true, { mix: 0.08 });
    return true;
  }

  /**
   * The role an attack plays now: none while a stance skill runs (_stance), the running skill's clip — unless its mode
   * attacks with the plain attack clip (anims skill `plainAttack`: 瑕光 S2's Skill_2 is the cast, her attacks Attack) —,
   * else the attack role.
   * @returns {SpineRole | null}
   */
  _attackClip() {
    if (this._skillStance()) return null;   // the client's attack `_animKey ""`: the stance runs on
    const sk = this.roles.skill;
    if (this.skillOn && !this.baseClip && sk && !sk.plainAttack && this.has(sk.loop) && sk.via !== 'attack' && !this._skillIsBuffOnly()) return sk;
    const a = this.roles.attack;
    if (a && !a.stance && this.has(a.loop)) return a;   // (a stance: the Default mode's Idle runs on — _stance)
    return null;
  }

  /**
   * The clip an attack of role `clip` plays: its loop, or for a 要塞 (fortressClips) the pair's melee or ranged clip by its
   * latest attack's kind (atkRanged) — the client's MeleeAttack / BlockedMeleeAttack / BlockedRangedAttack vs RangedAttack.
   * @param {SpineRole} clip
   * @returns {string}
   */
  _loopOf(clip) {
    const role = clip;
    clip = this._swingClip(clip);
    // a Back skeleton's role names the facing-up clip (`up`: the client's `_upAnimKey`, GetAnimKey — the Back model is
    // drawn facing up only); the loop is a clip the skeleton has (_attackClip, _swingClip check it)
    const loop = /** @type {string} */ (this.has(clip.up) ? clip.up : clip.loop);
    const name = clip.alts && this.alt?.clip === clip && this.has(this.alt.name) ? this.alt.name : loop;
    if (this.atkRanged == null || !this.fortressClips) return this._dn(role, name);
    const pair = this.fortressClips.find((p) => p[0] === name || p[1] === name);
    const want = pair ? pair[this.atkRanged ? 1 : 0] : name;
    return this._dn(role, this.has(want) ? want : name);
  }

  /**
   * Whether the unit counts as facing down for clips that play by `by` (tools/assets/anim-keys.mjs): 'face' it faces down
   * now, 'deploy' it was deployed facing down, 'deploy+face' either — the client's AbstractAnimatedAbility.CheckDownAttack
   * (`_faceToTarget` → `Entity.faceDirection`, else `Entity.direction`; `_faceToFirstCastTarget` with
   * `_checkFaceToFirstCastTargetDownAttack` also the facing), ThreePartOneshotAnimation._GetAnimBundle, BasicSkill.get_beginAnim
   * (deploy) and the skill buffs' CheckCharacterDefaultDirection / CheckFaceDirection.
   * @param {string | null | undefined} by
   */
  _facesDown(by) {
    const f = by && this.downs ? this.downs() : null;
    if (!f) return false;
    return by === 'face' ? !!f.face : by === 'deploy' ? !!f.deploy : !!(f.deploy || f.face);
  }

  /**
   * Clip `name` of role `role` as the unit faces now: the role's `swap` (a facing-down mode's clip for the mode's, path by
   * path), then its facing-down clip (`down` { by, map }: the client's `_downAnimKey` / `_downEndAnimKey`, a ThreePart's `_down`
   * bundle) when the unit faces down by `by` (docs/rules/render.md 「Spine 클립 커버리지」 아래 방향). The idle that goes by the
   * facing is an attack's `_downEndAnimKey`: the down clip only while that attack's end plays on (`downIdle`), the mode's idle else.
   * @overload
   * @param {SpineRole | null | undefined} role @param {string} name
   * @returns {string}
   */
  /**
   * @overload
   * @param {SpineRole | null | undefined} role @param {string | null | undefined} name
   * @returns {string | null | undefined}
   */
  /**
   * @overload
   * @param {SpineRole | null | undefined} role @param {unknown} name a role's `end` may be a row of clips: passed through
   * @returns {unknown}
   */
  /**
   * @param {SpineRole | null | undefined} role @param {unknown} name
   * @returns {unknown}
   */
  _dn(role, name) {
    if (!name || !role) return name;
    const sw = role.swap?.[/** @type {string} */ (name)];
    if (sw && this.has(sw)) name = sw;
    const to = role.down?.map?.[/** @type {string} */ (name)];
    if (to && name === role.idle && role.down?.by === 'face' && !role.down.deployClips?.includes(/** @type {string} */ (name))) return this.downIdle && this.has(to) ? to : name;
    // (`to` comes from role.down)
    return to && this.has(to) && this._facesDown(/** @type {NonNullable<SpineRole['down']>} */ (role.down).deployClips?.includes(/** @type {string} */ (name)) ? 'deploy' : /** @type {NonNullable<SpineRole['down']>} */ (role.down).by) ? to : name;   // (`deployClips`: clips of the role that go by the deployed direction)
  }

  /**
   * A new attack of role `clip` begins: when the role's clips take turns (anims `alts`, tools/assets/anim-overrides.mjs
   * putAlts — the client's AbilityRandomGroup / UberAnimationEffectEmitter `_replaceGroup` / sequential ability group),
   * choose this attack's clip by `pick`: 'loop' in turn from the first (from clip `from` — an AbilityRandomGroup Loop starts
   * at its second child), 'random' any, 'other' a random first and then never the one just played. `keep` = the clip to keep
   * (a model swapped mid-swing). True when the role has turns.
   * @param {SpineRole} clip @param {string | null} [keep]
   */
  _nextAlt(clip, keep = null) {
    clip = clip && this._swingClip(clip);
    const alts = clip?.alts;
    if (!Array.isArray(alts) || alts.length < 2) return false;
    const st = this.alt?.clip === clip ? this.alt : (this.alt = { clip, name: null, n: 0 });
    let name;
    if (keep && alts.includes(keep)) name = keep;
    else if (clip.pick === 'loop') name = alts[(st.name == null ? Number(clip.from) || 0 : st.n) % alts.length];
    else {
      const pool = clip.pick === 'other' && st.name ? alts.filter((a) => a !== st.name) : alts;
      name = pool[Math.min(pool.length - 1, Math.floor(this.altRandom() * pool.length))];
    }
    st.name = name;
    st.n = alts.indexOf(name) + 1;
    return true;
  }

  /**
   * The clip of role `clip` this swing plays: its `combat` clip while the swing hits an enemy this unit blocks (the
   * client's COMBAT state ability, UnitMode._combat — `{ loop, alts?, pick? }`, tools/assets/anim-overrides.mjs
   * COMBAT_CLIPS), else the role clip itself.
   * @template {SpineRole | null | undefined} R
   * @param {R} clip
   * @returns {R | SpineRole}
   */
  _swingClip(clip) {
    const c = this.combatHit ? clip?.combat : null;
    return c && this.has(c.loop) ? c : clip;
  }

  // Skill loops that are pure stances (no OnAttack in the loop) are still valid attack visuals during a skill;
  // only an idle-typed skill loop is treated as buff-only.
  _skillIsBuffOnly() {
    const sk = this.roles.skill;
    return !!sk && sk.loop === this.roles.idle;
  }

  /**
   * The running skill's own idle clip when its attacks are its loop clip (anims skill.idle ≠ skill.loop: 折桠's
   * Skill_2_Idle beside the Skill_2_Loop jump attack, 史尔特尔's Skill_3_Idle, 耀骑士临光's Skill_3_Idle …): the pose
   * between its attacks. null otherwise — no skill on, no idle clip, or the loop is that idle (蕾缪安's S2 / S3).
   */
  _skillIdle() {
    const sk = this.roles.skill;
    if (!this.skillOn || !sk || sk.idle === sk.loop || !this.has(sk.idle)) return null;
    return this._attackClip() === sk ? this._dn(sk, sk.idle) : null;
  }

  /** @param {string} anim @param {number} dur */
  _hitTime(anim, dur) {
    const hits = this.entry.hits && this.entry.hits[anim];
    if (Array.isArray(hits) && hits.length && Number.isFinite(hits[0])) return clampN(hits[0], 0, dur);
    return dur * 0.5;
  }

  /**
   * Skill active flag changed. `variant` (on): the cast's clip variant — the sim's 'skill' event 4th field, anims skill
   * `variants` (tools/assets/anim-overrides.mjs SKILL_VARIANTS: 灵知's charged S2 Skill_3, 缄默德克萨斯's S3 recast Start_3_2) —
   * kept until the next cast. `endScale` (off): the sim's 'skill' off event's 4th field — the closing channel's begin / end
   * clips fit into the unit's attack time at this scale (server/sim/skills.js `endHolds`: 歌蕾蒂娅 S3's FinalAttack; `endClipScale`:
   * 乌尔比安 / 贝洛内 S3's RespawnEnd — _skillEnd). `cast` (on): the skill casts an ability of its own now (the event's 5th field:
   * a CastSkill, not one that waits for the next attack) — an ability on the plain attack's clip plays it (anims skill `castClip`).
   * @param {boolean | number | null | undefined} on @param {string | null} [variant] @param {number} [endScale] @param {boolean} [cast]
   */
  setSkill(on, variant = null, endScale = 1, cast = false) {
    on = !!on;
    if (!on) { this.endScale = endScale > 0 && endScale < 1 ? endScale : 1; this.endTailScale = 0; }
    if (on && this.skillOn && variant && variant !== this.skillVariant && !this.dead) {
      // the 'skill' event's variant after the snapshot flag already turned the skill on (render/units.js sync): its clips
      this.skillVariant = variant;
      this.skillDown = this._skillDownNow(variant);
      this._applyRoles();
      if (this.mode !== 'skillBegin') return;
      this.skillOn = false;   // the cast's opening clip anew, in the variant
    }
    // (the event after the snapshot flag already turned the skill on: the cast's clip still plays)
    if (on && this.skillOn && cast && this.roles.skill?.castClip && this.mode === 'base') this.skillOn = false;
    if (on === this.skillOn || this.dead) return;
    // the cast's mode: the skill's facing-down mode when the unit faces down by its `by` (anims skill `downMode`)
    const down = on ? this._skillDownNow(variant) : this.skillDown;
    if (on && ((variant || null) !== this.skillVariant || down !== this.skillDown)) {
      this.skillVariant = variant || null;
      this.skillDown = down;
      this._applyRoles();
    }
    this.skillOn = on;
    this.downIdle = false;
    // 2026-10-21: a mode switch attaches the mode's abilities anew, and an attached in-turn group starts over
    // (AbilityRandomGroup.Reset, AbilitySelectableGroup.DoAttach) [추정: a skill that switches no mode resets it too]
    if (this.alt?.clip?.pick === 'loop') this.alt = null;
    if (!on) this.chargeUntil = null;
    if (!on) this.skillOffAt = this.clock;   // skillDying: an off right before the 'die' event
    this.baseClip = false;
    const sk = this.roles.skill;
    if (this.mode === 'stun' || this.mode === 'die' || this.mode === 'held') return;
    if (on && this.mode === 'chant') return;   // the 吟唱's clips run on (chant); its after clip begins the skill
    // a skill that ends as the unit (re)deploys — a 【移动】 (sim Battle.moveRedeploy) right before the 'skill' off event —
    // lets the deploy clip play out (then the plain idle) instead of cutting it with the End
    if (!on && this.mode === 'deploy') return;
    // a closing behaviour signalled as the skill ends (signalSwing in this frame: 予愿安洁莉娜 S3's way home) is its end
    if (!on && this.mode === 'attack' && this.signalAt === this.clock && this.swingAt == null) return;
    // an attack channel plays on to the end clip the sim's 'endScale' brings: 歌蕾蒂娅 / 崖心 S1's skill ends at its strike, 歌蕾蒂娅 S2's
    // attack goes on past the skill's end (`_interruptAbilityOnDetach` 0; docs/rules/sim.md 「투사체를 기다리는 시전」)
    if (!on && this._chanSwinging()) return;
    if (on && sk) {
      this.skillEndPending = false;
      this.skillClipOnce = false;
      if (this.stepCast) {
        // the skill's start switches the mode and restarts the state machine in the state it is in (`Unit.OnSwitchMode`
        // `restartFSM`): BORN plays the mode's Born pair from its start, any other its idle; the opening clip is castStep's
        if (this.mode === 'deploy') this.deploy();
        else { this.mode = 'base'; this._play(this._baseName(), true); }
      } else if (sk.strike) {
        // local patch: the skill's clip is its empowered attack's (泥岩 S2 Skill_1, tools/assets/anim-overrides.mjs) —
        // that attack plays it (windUp / attack), nothing at the cast
        if (this.mode === 'base') this._play(this._baseName(), true);
      } else if (this.has(this._skillBegin(sk))) {
        this._openSkill(sk);
      } else if (!this.has(sk.idle) && this.has(sk.loop) && (cast && sk.castClip
        || sk.via !== 'attack' && !sk.modeAttack && sk.loop !== this.roles.attack?.loop && !this._skillIsBuffOnly())) {
        // No Begin and no own Idle: the skill's clip IS its animation (德克萨斯 剑雨 — anims.skill {begin:null,
        // loop:'Skill', end:null}, the 2.17 s clip; 58 instant skills in all). Play it once for its own length. An
        // instant skill turns the flag off inside the same tick (sim skills.js fires 'skill' 1 and 0 together and only
        // holds the anim code SKILL for 0.5 s), so this window is what keeps it on screen: the actor used to fall
        // through to the base clip and show no skill animation at all (player report). Not a clip the skill's mode attacks
        // with (anims skill `modeAttack`: 黑键 S3's Skill_3_A): the client plays nothing until that attack.
        this.mode = 'skillBegin';
        this.skillClipOnce = true;
        const clip = this._dn(sk, this.has(sk.up) ? sk.up : sk.loop);
        this._play(clip, false, { mix: 0.08 });
        this.skillBeginUntil = this.clock + Math.max(SKILL_CLIP_MIN, this.dur(clip));
      } else if (this.mode === 'base') this._play(this._baseName(), true);
    } else if (!on && sk) {
      // local patch: a strike clip plays out — the 'skill' off comes in the same batch as its attack
      if (sk.strike && this.mode === 'attack') return;
      // an instant skill switches off while its own one-shot clip runs: let the clip finish — the state machine plays
      // its End clip (or the base) when the window ends — instead of cutting it with End / base right now. So does its
      // begin clip: an instant cast's off comes at its strike (sim skills.js _instantStrike), the begin clip's OnAttack
      // frame, and the client's channel plays its begin out before the end (ThreePartChannelingAnimation.DoPlayAnimation:
      // 崖心 S1 / S2's Skill_Start, then Skill_End)
      if ((this.skillClipOnce || this.mode === 'skillBegin') && this.clock < /** @type {number} */ (this.skillBeginUntil)) {
        this.skillEndPending = true;
        return;
      }
      this.skillClipOnce = false;
      // a skill that attacks with the plain attack clip and has no end of its own ends with the strike of its last
      // attack (能天使 S1: the 'skill' off comes in the same batch as the 'atk' events): that attack plays out
      if (this.mode === 'attack' && sk.via === 'attack' && !this._castOf(sk, 'end')) return;
      if (this._holdOnEnd(sk)) return;
      if (!this._skillEnd(sk)) {
        this.mode = 'base';
        this._play(this._baseName(), true);
      }
    }
  }

  /** Skill role `sk`'s begin clip from its start (the caller checked it has one). @param {SpineRole} sk */
  _openSkill(sk) {
    const begin = /** @type {string} */ (this._skillBegin(sk));
    const v = this._keySpeed(sk, begin);
    this.mode = 'skillBegin';
    this._play(begin, false, { mix: 0.08, timeScale: v });
    this.skillBeginUntil = this.clock + this.dur(begin) / v;
    // then the skill's own idle until an attack plays its loop (community report #23); without one, the loop
    const next = this._afterBegin(sk);
    this.beginNext = next;
    if (next) this._queue(next, true);
  }

  /**
   * The step of the running skill's ability sequence that plays its opening clip is cast (`stepCast`): AnimationEmitBehaviour
   * plays it from its start (`forceFromStart`) unless the unit cannot use abilities (`checkCanUseAbilityFlag`: the stun and
   * held poses). While the deploy clip plays, the born state still ends at its own time (`BornState.OnTick`), on the idle.
   */
  castStep() {
    const sk = this.roles.skill;
    if (!this.stepCast || !this.skillOn || this.dead || this.frozen || !sk || !this.has(this._skillBegin(sk))) return;
    if (this.mode === 'stun' || this.mode === 'held') return;
    this._cutSwing();
    if (this.mode === 'deploy') {
      this._play(/** @type {string} */ (this._skillBegin(sk)), false, { mix: 0 });
      this.deployAt = this.clock;
    } else this._openSkill(sk);
  }

  /**
   * That step's cast ends (the kit's fx 'castStepEnd'): the same behaviour plays `Idle` from its start over whatever plays — an
   * attack begun since included, whose strike then shows no clip — unless the unit cannot use abilities.
   */
  castStepEnd() {
    if (!this.stepCast || this.dead || this.frozen || !['base', 'attack', 'skillBegin', 'deploy'].includes(this.mode)) return;
    this._cutSwing();
    this.mode = 'base';
    this.skillClipOnce = false;
    const name = this._baseName();
    if (this.current !== name || !this.spine.state.tracks[0]?.loop) this._play(name, true);
  }

  /** The clip of the swing under way gives way to another ability's: the 'atk' events of its strike, still to come, play nothing. */
  _cutSwing() {
    if (this._swinging()) this.cutUntil = /** @type {number} */ (this.swingUntil);
    this.swingUntil = null;
    this.windUntil = null;
    this.wound = false;
    this.chan = null;
  }

  /**
   * The unit enters its idle state (`Character.States.IdleState.OnEnter`: the sim's 'face' event without a turn): it plays the
   * mode's `Idle`, never the facing-down end clip of its last attack.
   */
  enterIdle() {
    this.idled = true;
    if (!this.downIdle) return;
    this.downIdle = false;
    if (this.mode === 'base' && this.base === 'idle') this._play(this._baseName(), true);
  }

  /**
   * The key-table speed of clip `name` as skill role `sk` opens or closes with it (anims skill `speeds`, tools/assets/anim-keys.mjs
   * skillClipSpeeds — the client's `SpineAnimator.PlayAnimation` plays a key's clip at the speed asked × its `_animations`
   * row's `speed`; docs/rules/render.md 「적 키 표의 재생 배율」 오퍼레이터): 崖心 S1 / S2's Skill_Start / Skill_End, 安哲拉 S2's
   * Skill2_Begin at 2. 1 for any other clip.
   * @param {SpineRole | null | undefined} sk @param {string} name
   */
  _keySpeed(sk, name) {
    const v = sk?.speeds?.[name];
    return typeof v === 'number' && v > 0 ? v : 1;
  }

  /**
   * A skill clip's own begin / end (`f`), or null: a skill that attacks with the plain attack clip (`via: 'attack'`) casts
   * none of its own — the begin / end it carries from the attack role are that role's spell of attacks (the client plays
   * no clip as 耀骑士临光 S2, 蕾缪安 S2 or 凯尔希·思衡托 S1 starts or ends: their skill prefabs have no animated ability).
   * @template {'begin' | 'end'} F
   * @param {SpineRole | null | undefined} sk @param {F} f
   * @returns {SpineRole[F] | null | undefined}
   */
  _castOf(sk, f) {
    const v = sk?.[f];
    return sk?.via === 'attack' && v != null && v === this.roles.attack?.[f] ? null : v;
  }

  /**
   * The skill's opening clip as the unit faces now: the skill prefab's `beginDown` when it was deployed facing down
   * (BasicSkill.get_beginAnim: `_beginAnimDown`), else its begin (_castOf) through its facing-down clips (_dn).
   * @param {SpineRole} sk
   */
  _skillBegin(sk) {
    if (sk?.beginDown && this.has(sk.beginDown) && this._facesDown('deploy')) return sk.beginDown;
    return this._dn(sk, this._castOf(sk, 'begin'));
  }

  /**
   * Whether a cast now, of clip variant `variant`, switches the equipped skill to its facing-down mode (anims skill `downMode`
   * { by, … }, a variant's own before the skill's).
   * @param {string | null} [variant]
   */
  _skillDownNow(variant = null) {
    const anims = this.entry?.anims || {};
    const sk = (Number.isInteger(this.skillIndex) && anims.skills ? anims.skills[String(this.skillIndex)] : null) || anims.skill;
    const down = { ...sk, ...(variant ? sk?.variants?.[variant] : null) }.downMode;
    return !!(down && this._facesDown(down.by));
  }

  /**
   * The skill ends on a clip whose skin mix row back to Idle names a clip the skeleton lacks (anims skill `endHold`, tools/assets/
   * anim-keys.mjs: 蕾缪安 S1's facing-down swing Skill_Down_1_Loop): the client's SpineAnimator.PlayAnimation fails on that row and
   * plays nothing, so the clip on the track plays out at the speed of the Idle it was asked for (1), not the swing's, and holds its
   * last frame until the next clip — a swing, a skill — replaces it (docs/rules/sim.md 「스켈레톤에 없는 믹스 클립」). True when it holds.
   * @param {SpineRole} sk
   */
  _holdOnEnd(sk) {
    const e = this.spine.state.tracks[0];
    const name = e?.animation?.name;
    if (!e || !name || !Array.isArray(sk.endHold) || !sk.endHold.includes(name)) return false;
    e.timeScale = 1;
    e.loop = false;
    this.mode = 'base';
    this.wound = false;
    this.swingUntil = null;
    this.windUntil = null;
    this.chan = null;
    this.current = name;
    return true;
  }

  /**
   * Close the skill on its End clip — or its clips one after another (an array: 歌蕾蒂娅 S3's closing FinalAttack
   * Skill_3_Begin → _Loop → _End) — in mode skillEnd; false when it has none. A row whose channel waits for its projectile
   * (anims skill `endProj`, tools/assets/anim-keys.mjs; docs/rules/render.md 「스킬 끝 채널의 루프」) loops its middle clip
   * from the begin clip's end until the sim says its projectiles are gone (setEndScale) — at most `endProj` + END_LOOP_SLACK s
   * after the begin clip's OnAttack frame, for an event that never came; its begin and end clips play at 1/`endScale` (the
   * sim's scale, setSkill: the channel's UpdatePlaybackSpeed), the loop at 1 — the end clip at that event's. Any other end clip
   * plays at 1/`endScale` too (a closing ability with `_timeMode` 0: 乌尔比安 / 贝洛内 S3's RespawnEnd). An end clip its
   * ability emits on its spell (anims skill `endAt`: Mon3tr S3's RespawnEnd, 0.05 s after the skill's off) starts that late —
   * the clip on the track plays on till then. Every clip also plays at its key-table speed (_keySpeed: 崖心's Skill_End at 2).
   * An end that is the skin's mix clip back to Idle (anims skill `endMix`; a facing-down `endDown` always is) is the client's only as
   * the unit goes to rest (IdleState.OnEnter → PlayAnimation Idle): the swing of an attack that goes on as the skill ends plays over
   * it (_endPlaying; 蕾缪安 S1 with an enemy left: her Default attack, no Skill_1_End).
   * @param {SpineRole} sk
   */
  _skillEnd(sk) {
    // (a mix table row of the facing-down clips: anim-keys.mjs — none leads out of the plain ones)
    const down = sk.endDown && this.has(sk.endDown) && Object.values(sk.down?.map ?? {}).includes(/** @type {string} */ (this.current)) ? sk.endDown : null;
    const raw = this._castOf(sk, 'end');
    const clips = this._changeClips((down ? [down] : [raw].flat().map((n) => this._dn(sk, n))));
    if (!clips.length) return false;
    // (each clip at its key-table speed v: over its length ÷ v — _keySpeed)
    const vs = clips.map((n) => this._keySpeed(sk, n));
    const durs = clips.map((n, i) => this.dur(n) / vs[i]);
    const loops = clips.map(() => false);
    const ts = vs.slice();
    const k = /** @type {number} */ (this.endScale) > 0 && /** @type {number} */ (this.endScale) < 1 ? /** @type {number} */ (this.endScale) : 1;
    if (!down && /** @type {number} */ (sk.endProj) > 0 && clips.length === 3) {
      const hit = this._hitTime(clips[0], this.dur(clips[0])) / vs[0] * k;
      const k2 = /** @type {number} */ (this.endTailScale) > 0 ? /** @type {number} */ (this.endTailScale) : k;
      durs[0] *= k;
      durs[2] *= k2;
      ts[0] = vs[0] / k;
      ts[2] = vs[2] / k2;
      durs[1] = /** @type {number} */ (this.endTailScale) > 0 ? 0 : Math.max(0, hit + /** @type {number} */ (sk.endProj) + END_LOOP_SLACK - durs[0]);   // (the event came first: no loop)
      loops[1] = true;
    } else if (k < 1) {
      // an end clip its closing ability fits into the unit's attack time (`_timeMode` 0: 乌尔比安 / 贝洛内 S3's RespawnEnd —
      // the sim's skill.endClipScale): at v/k, over k × its length ÷ v
      for (let i = 0; i < clips.length; i++) { durs[i] *= k; ts[i] = vs[i] / k; }
    }
    this.mode = 'skillEnd';
    this.endIsMix = !!down || (clips.length === 1 && !(/** @type {number} */ (sk.endAt) > 0) && typeof raw === 'string' && raw === sk.endMix);
    const recs = clips.map((n, i) => ({ n, d: durs[i], loop: loops[i], ts: ts[i], v: vs[i] }));
    const wait = !down && /** @type {number} */ (sk.endAt) > 0 ? /** @type {number} */ (sk.endAt) : 0;
    const rest = wait ? recs.filter((c, i) => i === 0 || c.d > 0) : recs.slice(1).filter((c) => c.d > 0);
    if (!wait) this._play(clips[0], false, { mix: 0.08, timeScale: ts[0] });
    this.endTail = loops[1] ? recs[2] : null;
    this.endNext = rest;
    this.endRow = clips.length > 1;
    this.endNextAt = this.clock + (wait || durs[0]);
    this.skillEndUntil = this.clock + (wait ? 0 : durs[0]) + wait + rest.reduce((t, c) => t + c.d, 0);
    return true;
  }

  /**
   * The sim's 'endScale' event (server/sim/linkcast.js): what the closing channel threw is gone, so its loop ends and its end clip
   * plays at 1/`k`, the scale of this moment — after the begin clip, when that one still plays. An end clip already on the track
   * (the loop ran out first) keeps its progress at the new speed. `rest`: the s left of the Skill state, whose end cuts it (`Character.States.IdleState.OnEnter`
   * plays Idle at once). `k` 0: the cast was cut, the row with it. An attack channel's swing takes it as its own end (_chanEnd).
   * @param {number} k @param {number} [rest]
   */
  setEndScale(k, rest = 0) {
    if (!(k >= 0 && k <= 1) || this.dead) return;
    if (this.chan) {
      if (this._chanSwinging()) { this._chanEnd(k, rest); return; }
      this.chan = null;   // (a channel another clip has taken over: the event is a closing channel's)
    }
    this.endTailScale = k;
    const tail = /** @type {{ n: string, d: number, loop: boolean, ts: number, v: number } | null | undefined} */ (this.endTail);
    if (this.mode !== 'skillEnd' || this.clock >= /** @type {number} */ (this.skillEndUntil)) return;
    if (!tail) {
      // (an end clip of its own, not a closing channel's: only cut — 死芒 S2's Skill_2_End, skills.js endClip)
    } else if (!k) {
      this.mode = 'base';
      this._play(this._baseName(), true);
    } else if (this.endNext?.includes(tail)) {
      tail.d = this.dur(tail.n) / tail.v * k;
      tail.ts = tail.v / k;
      if (this.endNext.length === 1) this.endNextAt = this.clock;   // (the loop plays)
      this.endNext.splice(0, this.endNext.length - 1);   // (the tail comes next)
      this.skillEndUntil = /** @type {number} */ (this.endNextAt) + tail.d;
    } else if (this.current === tail.n) {
      // (the time left in clip seconds is (until − clock) × the old speed)
      this.skillEndUntil = this.clock + (/** @type {number} */ (this.skillEndUntil) - this.clock) * tail.ts * k / tail.v;
      tail.ts = tail.v / k;
      const e = this.spine.state.tracks[0];
      if (e) e.timeScale = tail.ts;
    }
    if (rest > 0) this.skillEndUntil = Math.min(/** @type {number} */ (this.skillEndUntil), this.clock + rest);
  }

  /**
   * The sim's 'endScale' event for the attack channel the swing plays (_chanOf): its projectiles are gone, so its loop ends and its end
   * clip plays at 1/`k` — after the begin clip when that one still plays —, cut `rest` s from now, when the cast ends (`IdleState.OnEnter`
   * plays Idle at once). `k` 0: the cast was cut — rest now.
   * @param {number} k @param {number} rest
   */
  _chanEnd(k, rest) {
    const ch = /** @type {NonNullable<SpineActor['chan']>} */ (this.chan);
    if (!k) {
      this.chan = null;
      this.mode = 'base';
      this.wound = false;
      this.swingUntil = null;
      this._play(this._baseName(), true, { mix: 0.15 });
      return;
    }
    ch.endTs = ch.v / k;
    const at = Math.max(this.clock, ch.beginEnd);
    if (at > this.clock) ch.endAt = at;
    else this._play(ch.end, false, { mix: 0.05, timeScale: ch.endTs });
    const until = at + this.dur(ch.end) / ch.endTs;
    this.attackUntil = this.swingUntil = rest > 0 ? Math.min(until, this.clock + rest) : until;
  }

  /**
   * The clip a skill's Begin (or 吟唱) hands over to: the skill's own idle when its attacks are its loop clip
   * (_skillIdle) or when it attacks with the plain attack clip (`via: 'attack'` with an idle of its own: 歌蕾蒂娅 S3's
   * Skill_3_Chant), else its loop — not a loop that is the begin clip itself (司霆惊蛰 S1: the landing mode's attack opens the
   * skill as it casts; it plays again only on an attack, and the begin's end rests: the skillBegin window, `beginNext` null).
   * @param {SpineRole | null | undefined} sk
   */
  _afterBegin(sk) {
    const idle = this._skillIdle() || (sk?.via === 'attack' && this.has(sk.idle) ? this._dn(sk, sk.idle) : null);
    return idle || (this.has(sk?.loop) && sk?.loop !== sk?.begin ? this._dn(sk, sk?.loop) : null);
  }

  /**
   * A skill's 吟唱 with clips of its own (the client's ChantBeforeSkill `_animation` begin / loop / end, then its
   * `_afterEndAnim`): `begin` once, `loop` until the `end` clip — from `endAt` game seconds (after `begin`), else so that it
   * closes the `total` —, and at `total` `after` plays as the skill's begin clip (mode skillBegin: the skill's idle / loop
   * follow). Attacks wait meanwhile (mode 'chant'), a 'skill' on only sets the flag. 予愿安洁莉娜 S2 (render/units.js glide).
   * `speed`: the loop's playback speed when there is no `begin` (an enemy ability's one clip fitted to its cast,
   * UnitView.onEnemySkill). `delay`: game s before its clips start — the mode is 'chant' from now and the clip that plays
   * goes on meanwhile (2026-12-10: an enemy sequence's one clip after its earlier children, UnitView.onEnemySkill).
   * @param {{ begin?: string | null, loop?: string | null, end?: string | null, endAt?: number, total: number, after?: string, speed?: number, delay?: number }} o
   */
  chant({ begin, loop, end, endAt, total, after, speed = 1, delay = 0 }) {
    if (this.dead || !(total > 0) || !this.has(loop)) return false;
    this.mode = 'chant';
    this.frozen = false;
    const wait = delay > 0 ? delay : 0;
    /** @type {(() => void) | null} */
    const start = () => {
      if (this.has(begin)) { this._play(/** @type {string} */ (begin), false, { mix: 0.08 }); this._queue(/** @type {string} */ (loop), true); } else this._play(/** @type {string} */ (loop), true, { mix: 0.08, ...(speed > 0 && speed !== 1 ? { timeScale: speed } : null) });
    };
    if (wait > 0) { this.chantStart = start; this.chantStartAt = this.clock + wait; } else { this.chantStart = null; start(); }
    this.chantEnd = this.has(end) ? end : null;
    const at = Number.isFinite(endAt) ? /** @type {number} */ (endAt) : total - (this.chantEnd ? this.dur(/** @type {string} */ (end)) : 0);
    this.chantEndAt = this.clock + wait + Math.max(this.has(begin) ? this.dur(begin) : 0, at);
    this.chantUntil = this.clock + wait + total;
    this.chantAfter = this.has(after) ? after : null;
    return true;
  }

  /**
   * The mode's attack cast as one three-part channel over `total` game s (the mode's `channel` role, tools/assets/anim-keys.mjs
   * tokenKeyRoles: 悲叹的仆役's Skill mode; the sim's fx 'channel', UnitView.onChannel) — its begin, its loop, its end so that it
   * closes `total` (the client's ThreePartChannelingAnimation.UpdatePlaybackSpeed), each facing-down clip when it was deployed so.
   * A strike plays nothing of its own meanwhile (mode 'chant'); cut or over: chantStop. False when the mode has none.
   * @param {number} total
   */
  castChannel(total) {
    const ch = this.roles.channel;
    if (!ch || this.mode === 'change' || this.mode === 'held') return false;
    return this.chant({ begin: this._dn(ch, ch.begin), loop: this._dn(ch, ch.loop), end: /** @type {string | null | undefined} */ (this._dn(ch, /** @type {string | null | undefined} */ (ch.end))), total });
  }

  /**
   * The charge that opens the running skill (anims skill `charge`, tools/assets/anim-keys.mjs: a channel its ability sequence casts
   * before the mode that attacks — 谬因 S3's `Charge`) over `total` game s: the skill's begin, the loop, the end clip closing `total`
   * (ThreePartChannelingAnimation.UpdatePlaybackSpeed), then the mode's own idle. False when the skill has none.
   * @param {number} total
   */
  castCharge(total) {
    const sk = this.roles.skill;
    if (!this.skillOn || !sk?.charge || this.mode === 'stun' || this.mode === 'held' || this.mode === 'change') return false;
    const ok = this.chant({ begin: /** @type {string | null | undefined} */ (this._skillBegin(sk)), loop: this._dn(sk, sk.charge.loop), end: this._dn(sk, sk.charge.end), total });
    this.chargeUntil = ok ? this.clock + total : null;
    return ok;
  }

  /** An attack comes: the charge (castCharge), which holds the attacks (强制缴械) to its end, is over, whatever this clock has left of its clip. */
  _chargeOver() {
    if (this.chargeUntil == null) return;
    this.chargeUntil = null;
    if (this.mode === 'chant') this.mode = 'base';
  }

  /**
   * A stun, freeze or levitation ended inside the charge (castCharge): the client's channel starts over without its begin clip
   * (ThreePartChannelingAnimation._OnStunned, `_dontPlayBeginAnimFromInterrupted`) — its loop, until the charge's end switches the
   * mode, whose Idle the skin's mix clip (the same end clip) leads into. True when it did.
   */
  _resumeCharge() {
    const sk = this.roles.skill, left = (this.chargeUntil ?? 0) - this.clock;
    if (!this.skillOn || !sk?.charge || !(left > 0)) { this.chargeUntil = null; return false; }
    return this.chant({ loop: this._dn(sk, sk.charge.loop), total: left, after: this._dn(sk, sk.charge.end) ?? undefined });
  }

  /** The 吟唱's loop ends early (a held enemy channel's attack-finish event, UnitView.onEnemyAttackFinish): its end clip now, unless it already plays. */
  chantCut() {
    if (this.dead || this.mode !== 'chant') return false;
    this.chantStart = null;   // (a delayed one's clips never start)
    if (this.chantEnd) {
      this._play(this.chantEnd, false, { mix: 0.08 });
      this.chantUntil = Math.min(this.chantUntil, this.clock + this.dur(this.chantEnd));
      this.chantEnd = null;
    } else if (!(this.clock >= /** @type {number} */ (this.chantEndAt))) this.chantUntil = this.clock;   // no end clip: rest now
    return true;
  }

  /**
   * The 吟唱 stops now without its end clip, or cuts the end clip that plays (an enemy channel's cast over,
   * UnitView.onEnemySkillEnd, a summon's: UnitView.onChannel — the client's ThreePartChannelingAnimation.OnCastFinish only
   * clears its coroutine and the unit's next state plays its own clip). True when it stopped one.
   */
  chantStop() {
    if (this.dead || this.mode !== 'chant') return false;
    this.chantEnd = null;
    this.chantUntil = this.clock;
    return true;
  }

  /** The 吟唱 is over: its after clip as the skill's begin (setSkill), or the resting state. */
  _chantDone() {
    this.chantStart = null;
    this.chargeUntil = null;
    const sk = this.roles.skill;
    if (this.skillOn && this.chantAfter) {
      this.mode = 'skillBegin';
      this.skillClipOnce = false;
      this.skillEndPending = false;
      this._play(this.chantAfter, false, { mix: 0.08 });
      this.skillBeginUntil = this.clock + this.dur(this.chantAfter);
      const next = this._afterBegin(sk);
      this.beginNext = next;
      if (next) this._queue(next, true);
    } else {
      this.mode = 'base';
      this._play(this._baseName(), true);
    }
  }

  /**
   * The deploy clip once: the running skill's own for `key` (anims skill `deploys`, the sim's 'deploy' event 4th field — a
   * 【移动】 by the skill: 乌尔比安 S3 Skill_3_ReStart_A / _Back), else the running skill's mode's (anims skill `deploy`, its
   * Born pair: 缄默德克萨斯 S2 / S3, cast as she deploys, come in on Start_2 / Start_3 — castStep starts it over), else the unit's;
   * at bornRate.
   * @param {string | null} [key]
   */
  deploy(key = null) {
    if (this.dead) return;
    const sd = key ? this.roles.skill?.deploys?.[key] : null;
    const md = this.skillOn ? this.roles.skill?.deploy : null;
    const d = this.has(sd) ? sd : this.has(md) ? md : this.roles.deploy;
    this.deployRate = 1;
    if (this.has(d) && d !== this.roles.idle) {
      this.mode = 'deploy';
      const rate = this.deployRate = this.bornRate(d);
      this._play(d, false, { mix: 0, timeScale: rate });
      this.deployAt = this.clock;
      this.deployUntil = this.clock + this.dur(d) / rate;
    }
  }

  /**
   * The speed a unit's Born clip plays at (Character.PlayBornAnimationAndEffect): its own length over the born state's 1 s,
   * so it always ends with that state — 1 for a prefab with `_useRealBornTimeFromAnim` (`realBorn`), whose born state lasts
   * the clip. Every mode's Born clip goes by it, and so does a skin's.
   * @param {string | readonly string[]} name
   */
  bornRate(name) { return bornRateOf(this.dur(name), this.realBorn); }

  /** Seconds into the deploy clip while it plays, else null (a model swapped mid-deploy carries it over: units.js). */
  deployElapsed() {
    return this.mode === 'deploy' ? Math.max(0, this.clock - (this.deployAt || 0)) : null;
  }

  /**
   * The skeleton's death clip, or null: the running skill's own (anims skill `die`: the Die pair of the skill's mode,
   * tools/assets/anim-overrides.mjs SKILL_STATE_CLIPS) while it runs — `inSkill` (render/units.js: a model rebuilt for
   * the knock-out) or skillDying() —, else the unit's.
   * @param {boolean} [inSkill]
   */
  dieClip(inSkill = this.skillDying()) {
    const sd = inSkill ? this.roles.skill?.die : null;
    if (this.has(sd)) return sd;
    if (this.roles.die === '') return null;   // a key table without its Die key (anim-overrides.mjs putEnemyAttackKeys, anim-keys.mjs tokenKeyRoles)
    const d = this.roles.die || (this.has('Die') ? 'Die' : null);
    return d && this.has(d) ? d : null;
  }

  /**
   * The skill's mode is in force now: the skill is on, its 吟唱 or End clip plays, or it switched off this very frame —
   * the sim ends an operator's skill right before its 'die' event (Battle._remove), and the client's mode lasts to the
   * knock-out.
   */
  skillDying() {
    return this.skillOn || this.mode === 'chant' || this.mode === 'skillEnd' || this.skillOffAt === this.clock;
  }

  /**
   * Play the death clip (dieClip: the running skill's own when `inSkill`); returns its duration (0 when there is none). A skeleton without one (131 of the 135 Back
   * models, GitHub issue #25; a few idle-only summons and enemies) stops whatever looped — an attack, a skill or the idle —
   * and holds the first frame of its idle clip (frozen when it has none either) [ASSUMED look]: a dead unit never goes on attacking. A
   * knocked-out operator shows its fall with the Front model instead (render/units.js _wantsBack).
   * `fit` > 0 (s): an enemy's or a summon's death in the client's `DeadState.OnEnter` without `_useSpecificDeadAnim`
   * (render/units.js _dieIn, docs/rules/render.md 「적의 쓰러짐」·「소환물의 쓰러짐」) — the death clip plays at clip ÷ `fit` so it ends as the
   * unit is recycled (`fit` s, returned), and a skeleton without one plays nothing new: the clip that was playing goes on
   * (`GetAnimationTime("Die")` finds no clip, so `PlayAnimation` is never asked). `endIdle` (an enemy): one that dies in its
   * attack is back on its idle clip, from the start — the attack state's exit interrupts the ability, whose `_endAnimKey`
   * ("Idle" on every enemy without a Die key that attacks) plays before the dead state asks for its own.
   * @param {boolean} [inSkill] @param {number} [fit] @param {boolean} [endIdle]
   */
  die(inSkill = this.skillDying(), fit = 0, endIdle = false) {
    if (this.dead) return 0;
    const d = this.dieClip(inSkill);
    // knocked out while it lies stunned on the same clip: the fall goes on, it does not stand up to fall again [ASSUMED];
    // the dead state (`fit`) plays it from its start (`PlayAnimation` forceFromStart)
    const down = !(fit > 0) && this.mode === 'stun' && this.stunHow === 'fall' && d && this.current === d;
    const attacking = this.mode === 'attack';
    this.dead = true;
    this.frozen = false;
    this.mode = 'die';
    if (down) { const e = this.spine.state.tracks[0]; return Math.max(0, this.dur(d) - (e ? e.trackTime : 0)); }
    if (d) {
      const len = this.dur(d);
      this._play(d, false, { mix: 0.05, timeScale: fit > 0 && len > 0 ? len / fit : 1 });
      return fit > 0 ? fit : len;
    }
    if (fit > 0) {
      if (endIdle && attacking && this.has(this.roles.idle)) this._play(this.roles.idle, true, { mix: 0.05 });
      return fit;
    }
    this._holdIdle(0.1);
    return 0;
  }

  /**
   * Stand still: the idle clip's first frame, held and never re-posed (poseHeld) — 规程's battle bench (render/units.js
   * `still`, app.js setBattleBench).
   */
  standStill() {
    this.still = true;
    this._holdIdle(0);
  }

  /** The pose of a dead skeleton without a death clip: its idle clip's first frame (frozen when it has none either). @param {number} mix */
  _holdIdle(mix) {
    const idle = this.has(this.roles.idle) ? this.roles.idle : this.has('Idle') ? 'Idle' : null;
    if (idle) this._play(idle, false, { mix, timeScale: 0 });
    else this.frozen = true;
  }

  /**
   * A knocked-out operator's model: the dead-like dummy the client puts in its place (docs/rules/render.md 「끝난 유닛의
   * 그림자」·「쓰러진 오퍼레이터의 몸」) — a new model in its own mode, not in the form or the skill it fell in. It plays the
   * `Stun` clip when it has one, else `Die`, once from its start (the `Stun` of a model with a Stun_Begin loops), and stays
   * there; no Stun_Begin: the skin's mix clip leads from the standing clips, and the new model was on its `Default` one. A
   * model without either holds its idle (_holdIdle). Returns the seconds of the Stun / Die clip, 0 without one.
   */
  fall() {
    if (this.dead) return 0;
    this.dead = true;
    this.frozen = false;
    this.mode = 'die';
    const r = this._baseRoles(), s = r.stun;
    if (s && this.has(s.loop)) {
      this._play(s.loop, this.has(s.begin), { mix: 0 });
      return this.dur(s.loop);
    }
    const d = r.die || (this.has('Die') ? 'Die' : null);
    if (d && this.has(d)) { this._play(d, false, { mix: 0 }); return this.dur(d); }
    this._holdIdle(0);
    return 0;
  }

  /**
   * True while an update would draw the same pixels: a frozen model, or a dead one whose only clip — track 0, not
   * looping, not mixing — has played out (the held end of a death clip; a skeleton without one holds its idle at
   * timeScale 0). Only once an update has posed the current clip and put the current tint on the slots (pixi-spine applies
   * `tint` in update: the grey of a knocked-out operator, a hit flash). Never while a form's closing clip or a wind-up is
   * pending: those act on the clock.
   */
  poseHeld() {
    if (!this._applied || this.spine.tint !== this._appliedTint || this.endClip || this.windUntil != null) return false;
    if (this.frozen || this.still) return true;
    if (this.mode !== 'die') return false;
    const tracks = this.spine.state.tracks;
    for (let i = 1; i < tracks.length; i++) if (tracks[i]) return false;
    const e = tracks[0];
    if (!e || e.loop || e.mixingFrom) return false;
    return e.timeScale === 0 || e.trackTime >= e.animationEnd - e.animationStart;
  }

  /** Revive (redeploy after death). */
  revive() {
    this.dead = false;
    this.frozen = false;
    this.mode = 'base';
    this.stunHow = null;
    this.skillOn = false;
    this._play(this._baseName(), true);
  }

  /** @param {number} dt */
  update(dt) {
    this.clock += dt;
    if (this.endClip && this.clock >= this.endAt) {
      const clip = this.endClip;
      this.endClip = null;
      if (this.endRoles) { this.formRoles = this.endRoles; this.roles = { ...this._baseRoles(), ...this.endRoles }; }
      if (!this.dead) this._change(clip, false, this.dur(clip) / this.endLen);
    }
    if (this.windUntil != null && this.clock >= this.windUntil) {
      // a compressed wind-up reached its strike frame: back to the rhythm speed (attack() also does it)
      this.windUntil = null;
      const e = this.spine.state.tracks[0];
      if (e && this.mode === 'attack') e.timeScale = /** @type {number} */ (this.windTs);
    }
    switch (this.mode) {
      case 'attack':
        if (this.chan?.endAt != null && this.clock >= this.chan.endAt && this.clock <= this.attackUntil) {
          // an attack channel's end clip, due after its begin clip (setEndScale)
          this.chan.endAt = null;
          this._play(this.chan.end, false, { mix: 0.05, timeScale: this.chan.endTs });
        }
        if (this.clock > this.attackUntil) {
          this.mode = 'base';
          this.wound = false;
          this.swingUntil = null;
          if (this.chan) {
            // an attack channel closed on its own end clip (setEndScale): rest
            this.chan = null;
            this._play(this._baseName(), true, { mix: 0.15 });
            break;
          }
          const clip = this._attackClip() || this.roles.attack;
          this.downIdle = !this.idled && this._facesDown(this.roles.skill?.down?.by);   // (`OnCastEnd`: the facing as the cast ends)
          // a skill with its own idle: back to that idle (its end clip is for the end of the skill, setSkill(false)) —
          // through the skill's own end of a spell of attacks when it has one (`attackEnd`: 伺夜 S3 Skill3_ABC_Idle_Into)
          const toSkillIdle = clip === this.roles.skill && !!this._skillIdle();
          const end = this._dn(clip, toSkillIdle ? /** @type {SpineRole} */ (clip).attackEnd : clip?.end);
          if (clip && this.has(end)) { this._play(end, false); this._queue(this._baseName(), true); }
          else this._play(this._baseName(), true, { mix: 0.15 });
        }
        break;
      case 'skillBegin':
        if (this.clock >= /** @type {number} */ (this.skillBeginUntil)) {
          const ps = this.pendingSignal;
          this.pendingSignal = null;
          if (ps) { this.mode = 'base'; if (this.signalSwing(ps.signal, ps.interval, ps.own)) break; }
          const sk = this.roles.skill;
          const once = this.skillClipOnce;
          const pending = this.skillEndPending;
          this.skillClipOnce = false;
          this.skillEndPending = false;
          this.mode = 'base';
          // (pending only from setSkill's off path, which had a skill role)
          if (pending && this._skillEnd(/** @type {SpineRole} */ (sk))) {
            // the skill switched off inside its own clip: its End clip closes it now
          } else if (once || pending || !this.has(sk?.loop) || !this.beginNext) {
            // the one-shot clip is over (or the skill has no loop clip at all): rest. A Begin clip with a queued next
            // clip (the loop, or the skill's own idle) needs no play here — it is already on the track
            this._play(this._baseName(), true);
          }
        }
        break;
      case 'skillEnd':
        if (this.endNext?.length && this.clock >= /** @type {number} */ (this.endNextAt) && this.clock < /** @type {number} */ (this.skillEndUntil)) {
          const next = /** @type {{ n: string, d: number, loop: boolean, ts: number }} */ (this.endNext.shift());
          this._play(next.n, next.loop, { mix: 0.05, timeScale: next.ts });
          /** @type {number} */ (this.endNextAt) += next.d;
        }
        if (this.clock >= /** @type {number} */ (this.skillEndUntil)) { this.mode = 'base'; this._play(this._baseName(), true); }
        break;
      case 'chant':
        if (this.chantStart && this.clock >= /** @type {number} */ (this.chantStartAt) && this.clock < this.chantUntil) { const s = this.chantStart; this.chantStart = null; s(); }
        if (this.clock >= this.chantUntil) this._chantDone();
        else if (this.chantEnd && this.clock >= /** @type {number} */ (this.chantEndAt)) { this._play(this.chantEnd, false, { mix: 0.08 }); this.chantEnd = null; }
        break;
      case 'deploy':
        if (this.clock >= /** @type {number} */ (this.deployUntil)) { this.mode = 'base'; this._play(this._baseName(), true); }
        break;
      case 'change':
        if (this.changeNext?.length && this.clock >= /** @type {number} */ (this.changeNextAt) && this.clock < /** @type {number} */ (this.changeUntil)) {
          const next = /** @type {string} */ (this.changeNext.shift());
          this._play(next, false, { mix: 0.05 });
          /** @type {number} */ (this.changeNextAt) += this.dur(next);
        }
        if (this.clock >= /** @type {number} */ (this.changeUntil)) {
          this.mode = this.changeHold ? 'held' : 'base';
          if (this.changeHold) this.stunWanted = false;
          else if (this.stunWanted) { this.stunWanted = false; this._enterStun(); } else this._play(this._baseName(), true);
        }
        break;
      default: break;
    }
    if (!this.frozen) {
      try { this.spine.update(dt); } catch { /* a broken skeleton must not stop the frame */ }
    }
    if (this.clipped && !this.clipOn) this._eyeMaskFallback();
    this._applied = true;
    this._appliedTint = this.spine.tint;
  }

  /**
   * The eyelids without the stencil masks (GitHub #177; PR #384 by @Convey123, re-implemented). On this roster the
   * clipping attachments are eyelids: the polygon is the eye's opening and the eyeball / eye-white meshes drawn after
   * it are clipped to it, so a closing eye (a blink, a knock-down) is hidden by the mask, not by the art. The masks
   * are off on a crowded field or below high quality (render/app.js pickClipping), and the eyeballs showed through
   * the closed lids (佩佩, 仇白, 隐德来希, 琳琅诗怀雅 …). While they are off, every slot a clip covers — walked in draw
   * order from the clipping slot to its endSlot, with the attachments in force (any skin), as pixi-spine does — is
   * hidden for the frame when the clip would cut most of it (clipHides: less than a quarter of its drawn area inside the
   * polygon, or less than half with its centre outside; GitHub #647 — 纯烬艾雅法拉's eyeballs are regions, never measured
   * before, and her lids close to a slit through their centres) [ASSUMED: all or nothing per slot, an approximation of
   * the mask's cut]. pixi-spine shows every attached slot container again on each update.
   */
  _eyeMaskFallback() {
    const sp = this.spine, skel = sp && sp.skeleton, boxes = sp && sp.slotContainers;
    if (!skel || !Array.isArray(skel.drawOrder) || !boxes) return;
    this._showClipHidden();   // undo the last pass (a pixi-spine update re-shows them anyway; a frozen one does not)
    try {
      const buf = this._clipBuf || (this._clipBuf = { v: new Float32Array(64), poly: new Float32Array(16), w: new Float32Array(6), a: new Float64Array(256), b: new Float64Array(256) });
      let pn = -1, end = null;   // pn: points of the clip in force (−1: none; < 3: degenerate, hides nothing)
      for (const slot of skel.drawOrder) {
        const att = typeof slot.getAttachment === 'function' ? slot.getAttachment() : slot.attachment;
        if (isClip(att)) {
          const n = att.worldVerticesLength | 0;
          if (buf.poly.length < n) buf.poly = new Float32Array(n);
          if (n >= 6) att.computeWorldVertices(slot, 0, n, buf.poly, 0, 2);
          pn = n >> 1;
          end = att.endSlot && att.endSlot !== slot.data ? att.endSlot : null;
          continue;
        }
        if (pn < 0) continue;
        const box = boxes[slot.data.index];
        if (pn >= 3 && att && box && clipHides(slot, att, buf, buf.poly, pn)) {
          box.visible = false;
          this._clipHidden.add(slot.data.index);
        }
        if (end && slot.data === end) { pn = -1; end = null; }
      }
    } catch { /* an unknown runtime shape must never stop the frame */ }
  }

  /** Show the slot containers the fallback hid (those still drawing an attachment). */
  _showClipHidden() {
    if (!this._clipHidden.size) return;
    const slots = this.spine?.skeleton?.slots, boxes = this.spine?.slotContainers;
    for (const i of this._clipHidden) {
      const slot = slots && slots[i];
      if (boxes && boxes[i] && slot && (typeof slot.getAttachment === 'function' ? slot.getAttachment() : slot.attachment)) boxes[i].visible = true;
    }
    this._clipHidden.clear();
  }

  /** Model height in skeleton units (setup-pose bounds, else a chibi default). */
  get height() {
    const b = this.entry.bounds;
    if (b && Number.isFinite(b.height) && /** @type {number} */ (b.height) > 20) return Math.min(/** @type {number} */ (b.height), 900);
    return 380;
  }

  destroy() {
    try { this.spine.destroy({ children: true, texture: false, baseTexture: false }); } catch { /* ignore */ }
    // a destroyed actor is never used again
    this.spine = /** @type {SpSpine} */ (/** @type {unknown} */ (null));
  }
}
