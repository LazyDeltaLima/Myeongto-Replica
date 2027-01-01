// Theme prefab particles (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 입자): what a Coffee UIParticle holder draws — its own
// ParticleSystem and its children's, the extract's `fx` records (tools/local-extract/autochess_themes.py particle_system,
// the same reading as the battle effect extractor's fx_extract.py particle_system; the meaning of each field in its
// minmax / mmgrad docstrings) — as a fixed set of DOM slots, each looping one Web Animations track of transform and
// opacity only: a light on up to five shop cards at once runs on the compositor, nothing is simulated per frame
// (docs/rules/render.md 「함정」). The tracks are built once per holder from a seeded random (the system's own seed when
// the prefab fixes one), so every build draws the same particles.
//
//   particleHolder(pack, holder, { len })  the holder's slots in draw order, grouped by blend, or null; `.skipped` names
//                                          each system this cannot draw yet and why
//   ParticleHolder({ fx, still, phase, at })  draws one: its slots looping, a one-shot's playing once (still: each held at
//                                          its prewarmed frame, a one-shot's at none); phase 0–1 moves the systems without
//                                          a fixed seed, for one holder shown many times; at: ms the holder waits (the clip
//                                          that switches it on)
//
// How a system becomes slots: one that its emission keeps at its max (rate × life ≥ max — the emission refills each
// particle the moment it dies) has max slots, each one particle after another; one under its max has as many slots as
// can be alive at once (rate × life rounded up), taking the emissions in turn with the emission gap between. The ends of
// a life sit at alpha or size 0 in these curves, so the jump to the next particle's place does not show. Prewarm starts
// each slot at a seeded place in its loop. A slot keeps one start colour (a compositor property cannot change it between
// lives: the two-colour random is drawn once per slot). The noise module is a slow drift per system [추정·엔진: the
// noise field gets a random offset each play and its scale is far larger than these systems, so it moves their particles
// nearly alike].
//
// A one-shot system (loop off) that only bursts has one slot per particle its bursts emit (each cycle with its
// probability, at most max alive at once), playing its one life once from its burst time; one that emits at a constant rate
// instead has one per emission of its duration, a gap of 1 ÷ rate apart. Velocity over lifetime of
// constants (one or two per axis, the system's own space) adds to the start velocity; a size curve of two curves takes a
// seeded share between them per particle. Limit velocity (a magnitude of one or two constants, its dampen, a drag by the
// particle's size and speed) is stepped as the engine does at 60 frames a second and the places kept per keyframe; a
// simulation speed scales the system's time (its lives, bursts and steps run that much faster).
//
// Units: a system scaled by the hierarchy (scaling 0) is drawn at its node's scale under the holder, one scaled only by
// itself (scaling 1, local) at PARTICLE_UNIT × its own scale. The holder's UIParticle scale is not one of them: the
// client's UIParticle bakes each system's world geometry (its size × the lossy scale under the hierarchy, × the local
// scale when local) into the holder's own space and its scale only moves a world-space system while it simulates
// (official client) — the countdown's light (scale 10, node 104) is one 104 quad of its 104 × 104 texture
// [추정·엔진: the UI canvas's own scale (taken as 1/100: what the card's local systems fit) is not read].
//
// Places: a system on a RectTransform sits at its pivot in the holder's box; one on a plain Transform (no rect — the
// countdown's light) at the holder's pivot plus its local position `pos`. A system without a shape (its shape module off)
// emits every particle from its origin along +z.
//
// Shaders: a system's material is `Torappu/UI/AlphaBlend` (the texture as a mask in the vertex colour) or
// `Torappu/UI/UI-Fx-Common` (the countdown's light): with `_RgbCtrl` 1 its colour is the texture's own (× a white
// `_Color`; the vertex colour takes no part) and the vertex green and blue are its two dissolves' thresholds (2 × v − 1),
// so a colour over the life of such a system is drawn as its alpha × how much the dissolves leave (color.js
// dissolveCover — a textured one as its mean over an even noise), keyed at its colour keys too (official client).
//
// Not drawn yet — a system using one goes to `.skipped` with the reason (the places that need them are bundle lines):
// bursts on a looping system, a one-shot one with both bursts and an emission rate, a colour change over the life (but through
// UI-Fx-Common's dissolves), UI-Fx-Common without `_RgbCtrl`, with a base / mask texture, a distortion, a channel switch,
// a UI animation switch, an intensity or a `_Color` other than white, another shader, any other module,
// limit velocity curves, velocity over lifetime curves / radial / orbital / world space, start delay / rotation / gravity,
// shapes other than a sphere, a box (its volume or its shell) and a cone (base or volume), a shape's random direction or spread, a scaling mode
// other than hierarchy / local, a node scale that differs between x and y, a render mode other than billboard, a system
// below a child of the holder.

import { useEffect, useRef } from '../../../vendor/hooks.module.js';
import { html } from '../components.js';
import { evalKeys } from './anim.js';
import { parseHex, dissolveCover } from './color.js';

/** Canvas units per particle unit of a system scaled only by itself (the card's particles: its box shape 1.43 × 1.63 ↔ the light's 156 × 190) [추정·엔진: the UI camera and canvas scale are not read]. */
export const PARTICLE_UNIT = 100;
/** Particles one after another in each slot's loop. */
const LIVES = 4;
/** Keyframe steps per life (the size and alpha curves have up to seven keys). */
const STEPS = 12;
/** The modules drawn. */
const MODS = new Set(['sizeOL', 'colorOL', 'noise', 'velOL', 'limit']);
/** Engine steps a second of the system's own time, before its simulation speed (the limit's dampen and drag are per step). */
const SIM_FPS = 60;
/** The particle shaders (tools/local-extract/autochess_themes.py PS_SHADERS; a material without `shader` is the first). */
const ALPHA_BLEND = 'Torappu/UI/AlphaBlend';
const FX_COMMON = 'Torappu/UI/UI-Fx-Common';

/**
 * @typedef {{ m?: number, s?: number, n?: number, c?: import('./layout.js').PKey[], d?: import('./layout.js').PKey[] }} MinMax
 * @typedef {{ c?: number[][], a?: number[][], mode?: number }} Grad
 * @typedef {{ tex?: number, thr?: number, smooth?: number, invert?: number }} PsCut  one dissolve of UI-Fx-Common
 * @typedef {{ rgbCtrl?: number, intensity?: number, dissolve?: number, cut?: PsCut[], base?: number, mask?: number,
 *   distortion?: number, channel?: number, anim?: number }} PsFxc  UI-Fx-Common's controls (autochess_themes.py)
 * @typedef {{ name?: string, blend?: string, tex?: string, tint?: string, shader?: string, fxc?: PsFxc }} PsMat  a billboard material
 * @typedef {{ smooth: number[], revert: number[], tex: number[], n: number }} PsDissolve  the dissolves a UI-Fx-Common
 *   material draws (color.js dissolveCover's shape; n of them)
 * @typedef {{ type?: number, radius?: number, angle?: number, arc?: number, thick?: number, length?: number, pos?: number[],
 *   rotE?: number[], scale?: number[], arcMode?: number, arcSpread?: number, randDir?: number, sphDir?: number, randPos?: number, box?: number[] }} PsShape
 * @typedef {{ str?: MinMax, strY?: unknown, strZ?: unknown, freq?: number, damping?: boolean, scroll?: MinMax, posAmt?: MinMax }} PsNoise
 * @typedef {{ x?: MinMax, y?: MinMax, z?: MinMax, world?: boolean, radial?: MinMax, orbZ?: MinMax, orbX?: MinMax, orbY?: MinMax,
 *   orbOff?: unknown, speedMul?: MinMax, on?: number }} PsVel  velocity over lifetime (fx_extract.py vel_ol)
 * @typedef {{ t?: number, n?: MinMax, cycles?: number, interval?: number, p?: number }} PsBurst
 * @typedef {{ mag?: MinMax, dampen?: number, drag?: MinMax }} PsLimit  limit velocity (fx_extract.py: one magnitude, no separate axes)
 * @typedef {{ sizeOL?: { x?: MinMax, y?: unknown, z?: unknown }, colorOL?: { m?: number, g?: Grad }, noise?: PsNoise, velOL?: PsVel,
 *   limit?: PsLimit, [key: string]: unknown }} PsMods
 * @typedef {{ dur?: number, loop?: boolean, prewarm?: boolean, speedMul?: number, scaling?: number, seed?: number, max?: number, delay?: MinMax, rot?: MinMax,
 *   gravity?: MinMax, life?: MinMax, speed?: MinMax, size?: MinMax, rate?: MinMax, size3?: unknown, rot3?: unknown,
 *   color?: { m?: number, a?: number[], b?: number[] }, bursts?: PsBurst[], shape?: PsShape, mods?: PsMods,
 *   render?: { mode?: number, order?: number, mat?: PsMat | null } }} PsSystem  the extract's `fx` (fx_extract.py particle_system)
 * @typedef {{ name?: string, active?: boolean, fx?: PsSystem, uiParticle?: { scale?: number[] }, rect?: import('./layout.js').PRect,
 *   scale?: number[], pos?: number[], children?: PsNode[] }} PsNode  a prefab node as the particles read it (pos: a plain
 *   Transform's local position from its parent's pivot, x right and y up — no rect)
 * @typedef {{ o: number[], x: number[], y: number[], s: number[], a: number[] }} Track  offsets and values per keyframe
 *   (x, y: % of the slot box; s: scale; a: opacity)
 * @typedef {{ name: string, style: string, ms: number, delay: number, fixed: boolean, once: boolean, track: Track, frames: Keyframe[] }} ParticleSlot
 *   delay: ms, negative when prewarmed (the loop already under way); fixed: the system's seed is fixed (no phase); once: a
 *   one-shot system's particle, played once (ms its life, delay its burst time)
 * @typedef {{ style: string, slots: ParticleSlot[] }} ParticleLayer  style: the blend of its systems
 * @typedef {{ style: string, layers: ParticleLayer[], skipped: { name: string, why: string }[] }} ParticleFx  style: the holder's own box
 */

/** A seeded random 0–1 (mulberry32). @param {number} seed */
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** FNV-1a of a string. @param {string} str */
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** A constant or two-constant MinMaxCurve (m 0 / 3) at a random r. @param {MinMax | undefined} mm @param {number} r */
const pick = (mm, r) => {
  const s = Number(mm?.s) || 0;
  return mm?.m === 3 ? (Number(mm.n) || 0) + (s - (Number(mm.n) || 0)) * r : s;
};
/** The mean of pick(mm, r) over r. @param {MinMax | undefined} mm */
const mean = (mm) => pick(mm, 0.5);
/** The larger end. @param {MinMax | undefined} mm */
const most = (mm) => Math.max(pick(mm, 0), pick(mm, 1));
/**
 * A curve MinMaxCurve at age a: m 1 scalar × curve, m 2 scalar × the share r between its two curves (d → c), m 0 the scalar.
 * @param {MinMax | undefined} mm @param {number} a @param {number} [r]
 */
const curve = (mm, a, r = 1) => {
  if (mm?.m === 2) { const hi = evalKeys(mm.c || [], a); return (Number(mm.s) || 0) * (evalKeys(mm.d || [], a) * (1 - r) + hi * r); }
  return mm?.m === 1 ? (Number(mm.s) || 0) * evalKeys(mm.c || [], a) : Number(mm?.s ?? 1);
};
/**
 * A gradient channel at age a (mode 0 blends, 1 holds the next key): keys [t, v…], value j of each.
 * @param {number[][] | undefined} keys @param {number | undefined} mode @param {number} j @param {number} a
 */
function gradAt(keys, mode, j, a) {
  const k = keys || [];
  if (!k.length) return 1;
  if (a <= k[0][0]) return k[0][j];
  for (let i = 1; i < k.length; i++) {
    if (a > k[i][0]) continue;
    if (mode === 1) return k[i][j];
    const dt = k[i][0] - k[i - 1][0];
    return k[i - 1][j] + (k[i][j] - k[i - 1][j]) * (dt > 0 ? (a - k[i - 1][0]) / dt : 1);
  }
  return k[k.length - 1][j];
}
/** A gradient's alpha at age a. @param {Grad | undefined} g @param {number} a */
const gradAlpha = (g, a) => gradAt(g?.a, g?.mode, 1, a);

/**
 * The dissolves of a UI-Fx-Common material this draws, or why not: `_RgbCtrl` 1 (the colour is the texture's, the vertex
 * green and blue the thresholds), a white `_Color`, intensity 1, and none of the base / mask texture, distortion,
 * channel switch or UI animation switch (official client: the shader's keyword-free pixel stage).
 * @param {PsMat} mat @returns {PsDissolve | string}
 */
function fxCommon(mat) {
  const c = mat.fxc;
  if (!c) return 'UI-Fx-Common without its controls';
  for (const k of /** @type {const} */ (['base', 'mask', 'distortion', 'channel', 'anim'])) if (c[k]) return `UI-Fx-Common ${k}`;
  if (c.rgbCtrl !== 1) return 'UI-Fx-Common without _RgbCtrl';
  if (Number(c.intensity ?? 1) !== 1) return 'UI-Fx-Common intensity';
  if (parseHex(mat.tint || '#FFFFFF').some((v, i) => v !== (i < 3 ? 255 : 1))) return 'UI-Fx-Common colour';
  const cut = c.dissolve ? (c.cut || []).slice(0, 2) : [];
  return { smooth: cut.map((x) => Number(x?.smooth ?? 1)), revert: cut.map((x) => (x?.invert ? 1 : 0)), tex: cut.map((x) => (x?.tex ? 1 : 0)), n: cut.length };
}
/** The material's shader as this reads it: AlphaBlend, UI-Fx-Common's dissolves, or why not. @param {PsMat | null | undefined} mat */
function shaderOf(mat) {
  const sh = mat?.shader || ALPHA_BLEND;
  if (sh === ALPHA_BLEND) return null;
  if (sh === FX_COMMON) return fxCommon(/** @type {PsMat} */ (mat));
  return `shader ${sh}`;
}

/** Whether a system draws anything (render mode 5 = none, as the holder's own emitter-less system). @param {PsSystem | undefined} fx */
const draws = (fx) => !!fx && fx.render?.mode !== 5 && !!fx.render?.mat;

/**
 * Why a drawing system cannot be drawn yet, or null.
 * @param {PsSystem | undefined} fx @returns {string | null}
 */
export function unsupported(fx) {
  if (!fx || typeof fx !== 'object') return 'no system';
  if (fx.render?.mode !== 0) return `render mode ${fx.render?.mode} (billboard only)`;
  if (!fx.render?.mat?.tex) return 'no texture';
  const shader = shaderOf(fx.render.mat);
  if (typeof shader === 'string') return shader;
  const bursts = Array.isArray(fx.bursts) && fx.bursts.length ? fx.bursts : null;
  if (fx.loop && bursts) return 'bursts on a looping system';
  if (!fx.loop) {
    const rate = fx.rate ? most(fx.rate) : 0;
    if (!bursts && !(rate > 0 && Number(fx.dur) > 0)) return 'one-shot (loop off) without bursts';
    if (bursts && rate > 0) return 'one-shot with bursts and an emission rate';
    if (fx.prewarm) return 'prewarm of a one-shot';
    for (const b of bursts || []) {
      if (!(Number(b.cycles) >= 1) || (b.n && b.n.m !== 0 && b.n.m !== 3)) return 'burst cycles or count mode';
    }
  } else if (!fx.rate || !(most(fx.rate) > 0)) return 'no emission rate';
  if (!(Number(fx.speedMul ?? 1) > 0)) return `simulation speed ${fx.speedMul}`;
  if (fx.scaling != null && fx.scaling !== 0 && fx.scaling !== 1) return `scaling mode ${fx.scaling}`;
  /** @type {[string, MinMax | undefined][]} */
  const zero = [['start delay', fx.delay], ['start rotation', fx.rot], ['gravity', fx.gravity]];
  for (const [k, mm] of zero) {
    if (mm && ((mm.m !== 0 && mm.m !== 3) || pick(mm, 0) || pick(mm, 1))) return k;
  }
  /** @type {[string, MinMax | undefined][]} */
  const consts = [['life', fx.life], ['speed', fx.speed], ['size', fx.size], ['rate', fx.rate]];
  for (const [k, mm] of consts) {
    if (mm && mm.m !== 0 && mm.m !== 3) return `${k} curve mode ${mm.m}`;
  }
  if (fx.size3 || fx.rot3) return 'separate axes';
  if (fx.color && fx.color.m !== 0 && fx.color.m !== 2) return `start colour mode ${fx.color.m}`;
  for (const k of Object.keys(fx.mods || {})) if (!MODS.has(k)) return k;
  const { sizeOL, colorOL, noise, velOL, limit } = fx.mods || {};
  if (sizeOL && (sizeOL.y || sizeOL.z || ![0, 1, 2].includes(Number(sizeOL.x?.m)))) return 'size over lifetime axes or mode';
  if (colorOL) {
    const keys = colorOL.g?.c || [];
    // through UI-Fx-Common's dissolves the colour keys are thresholds (drawn); else a slot keeps one colour
    if (colorOL.m !== 1 || (!shader && keys.some((c) => c.slice(1).some((v, i) => v !== keys[0][i + 1])))) return 'colour over lifetime';
  }
  if (noise && (noise.strY || noise.strZ || (noise.scroll && most(noise.scroll)) || (noise.str?.m ?? 0) !== 0 || (noise.posAmt && noise.posAmt.m !== 0))) return 'noise mode';
  if (velOL && velOL.on !== 0) {
    const consts = [velOL.x, velOL.y, velOL.z].every((mm) => !mm || mm.m === 0 || mm.m === 3);
    const still = [velOL.radial, velOL.orbZ, velOL.orbX, velOL.orbY].every((mm) => !mm || ((mm.m === 0 || mm.m === 3) && !pick(mm, 0) && !pick(mm, 1)));
    const mul = !velOL.speedMul || (velOL.speedMul.m === 0 && Number(velOL.speedMul.s) === 1);
    if (!consts || !still || !mul || velOL.world || velOL.orbOff) return 'velocity over lifetime mode';
  }
  if (limit) {
    const two = (/** @type {MinMax | undefined} */ mm) => !mm || mm.m === 0 || mm.m === 3;
    if (!two(limit.mag) || !two(limit.drag) || Object.keys(limit).some((k) => !['mag', 'dampen', 'drag'].includes(k))) return 'limit velocity mode';
  }
  // no shape (its module off): every particle from the system's origin along +z (spawn)
  const sh = fx.shape;
  if (!sh) return null;
  if (![0, 4, 5, 8, 15].includes(Number(sh.type)) || (sh.type === 15 && sh.box?.some((t) => t))) return `shape ${sh.type}`;
  if (sh.arcMode || sh.arcSpread || sh.randDir || sh.sphDir || sh.randPos || (sh.type === 0 && (sh.arc ?? 360) !== 360)) return 'shape spread or random direction';
  return null;
}

/** Unity's Euler turn (z, then x, then y) of a vector. @param {number[]} e degrees @returns {(v: number[]) => number[]} */
function turner(e) {
  const [x, y, z] = (e || [0, 0, 0]).map((d) => (Number(d) || 0) * Math.PI / 180);
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return ([a, b, c]) => {
    [a, b] = [a * cz - b * sz, a * sz + b * cz];
    [b, c] = [b * cx - c * sx, b * sx + c * cx];
    [a, c] = [a * cy + c * sy, -a * sy + c * cy];
    return [a, b, c];
  };
}

/**
 * A spawn place in particle units and a unit direction, the screen's x right and y up (the UI camera looks along +z: z
 * is kept for the speed a limit meets, not drawn). No shape (its module off, the countdown's light): the origin, along +z.
 * @param {PsShape | undefined} sh @param {(v: number[]) => number[]} turn @param {() => number} rand
 */
function spawn(sh, turn, rand) {
  if (!sh) return { x: 0, y: 0, dx: 0, dy: 0, dz: 1 };
  const sc = (sh.scale || [1, 1, 1]).map(Number);
  const pos = (sh.pos || [0, 0, 0]).map(Number);
  const keep = 1 - Math.max(0, Math.min(1, Number(sh.thick ?? 1)));
  /** @type {number[]} */
  let p;
  /** @type {number[]} */
  let d;
  if (sh.type === 4 || sh.type === 8) {
    // cone along +z (as the battle effect player's StartCone / StartConeVolume, official client): the base point at
    // ρ = √lerp(1, max(0.01, 1 − thickness), rand) of the radius round its arc, the direction (ρ sin a cos θ, ρ sin a sin θ,
    // cos a) normalised; a volume (8) moves the point rand × length along it. The shape's scale takes the point only.
    const R = Number(sh.radius) || 0;
    const rho = Math.sqrt(1 + (Math.max(0.01, keep) - 1) * rand());
    const f = rand() * Math.PI * 2 * ((Number(sh.arc) || 360) / 360);
    const a = (Number(sh.angle) || 0) * Math.PI / 180;
    const bx = Math.cos(f) * rho, by = Math.sin(f) * rho;
    const dir = [bx * Math.sin(a), by * Math.sin(a), Math.cos(a)];
    const l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    d = dir.map((v) => v / l);
    p = [bx * R, by * R, 0];
    const run = sh.type === 8 ? rand() * (Number(sh.length) || 0) : 0;
    if (run) p = p.map((v, i) => v + d[i] * run);
    p = p.map((v, i) => v * sc[i]);
  } else if (sh.type === 0) {
    // sphere: the outer `thick` of its radius (volume-uniform), moving outward from its centre
    const r = (Number(sh.radius) || 0) * Math.cbrt(keep ** 3 + (1 - keep ** 3) * rand());
    const z = rand() * 2 - 1;
    const f = rand() * Math.PI * 2;
    const w = Math.sqrt(1 - z * z);
    d = [w * Math.cos(f), w * Math.sin(f), z];
    p = d.map((v, i) => v * r * sc[i]);
  } else {
    // box: anywhere in its volume (scale = its size), moving along +z
    p = [rand() - 0.5, rand() - 0.5, rand() - 0.5].map((v, i) => v * sc[i]);
    d = [0, 0, 1];
    if (sh.type === 15) {
      // a shell: on a face, the pair chosen by its area (as the battle effect player's boxSurface) [추정·엔진: the choice]
      const w = [sc[1] * sc[2], sc[0] * sc[2], sc[0] * sc[1]].map(Math.abs);
      let r = rand() * (w[0] + w[1] + w[2]), i = 0;
      while (i < 2 && r >= w[i]) { r -= w[i]; i++; }
      p[i] = (rand() < 0.5 ? -0.5 : 0.5) * sc[i];
    }
  }
  const q = turn(p);
  const e = turn(d);
  return { x: q[0] + pos[0], y: q[1] + pos[1], dx: e[0], dy: e[1], dz: e[2] };
}

/**
 * @typedef {{ fx: number, x: number, fy: number, y: number }} Place  a point in the holder box, CSS top-left: fx / fy of the
 *   box (when the holder stretches with its place, its size unknown here) plus x / y prefab units
 */
/**
 * The pivot of a node in its parent's box (an axis of unknown size, null: kept as a share of the box).
 * @param {(number | null)[]} parent @param {import('./layout.js').PRect | undefined} rect @returns {Place}
 */
function pivotIn(parent, rect) {
  const [ax0, ay0] = (rect?.anchors?.min || [0.5, 0.5]).map(Number);
  const [ax1, ay1] = (rect?.anchors?.max || [0.5, 0.5]).map(Number);
  const [px, py] = (rect?.pivot || [0.5, 0.5]).map(Number);
  const [x, y] = (rect?.anchoredPosition || [0, 0]).map(Number);
  const fx = ax0 + (ax1 - ax0) * px;
  const fy = 1 - (ay0 + (ay1 - ay0) * py);
  const [w, h] = parent;
  return { fx: w == null ? fx : 0, x: w == null ? x : fx * w + x, fy: h == null ? fy : 0, y: h == null ? -y : fy * h - y };
}

/**
 * A plain Transform node (no rect) in its parent's box: the parent's pivot plus its local position (x right, y up in
 * prefab units — the countdown's light (−4.6, −4.1) under its holder).
 * @param {(number | null)[]} parent @param {import('./layout.js').PRect | undefined} prect the parent's rect @param {number[] | undefined} pos
 * @returns {Place}
 */
function transformIn(parent, prect, pos) {
  const [px, py] = (prect?.pivot || [0.5, 0.5]).map(Number);
  const [x, y] = (pos || [0, 0, 0]).map((v) => Number(v) || 0);
  const [w, h] = parent;
  return { fx: w == null ? px : 0, x: w == null ? x : px * w + x, fy: h == null ? 1 - py : 0, y: h == null ? -y : (1 - py) * h - y };
}

/** @param {number} v @param {number} [d] */
const fix = (v, d = 3) => Number(v.toFixed(d));

/** A track's values at offset f (linear between keyframes, as the animation plays them). @param {Track} tr @param {number} f */
function trackAt(tr, f) {
  const { o } = tr;
  let i = 1;
  while (i < o.length && o[i] < f) i++;
  if (i >= o.length) i = o.length - 1;
  const lo = i - 1;
  const span = o[i] - o[lo];
  const u = span > 0 ? Math.max(0, Math.min(1, (f - o[lo]) / span)) : 1;
  /** @param {number[]} v */
  const at = (v) => v[lo] + (v[i] - v[lo]) * u;
  return { x: at(tr.x), y: at(tr.y), s: at(tr.s), a: at(tr.a) };
}
/** @param {{ x: number, y: number, s: number }} v */
const transformOf = (v) => `translate(${fix(v.x, 1)}%,${fix(v.y, 1)}%) scale(${fix(v.s)})`;

/**
 * The slots of one system.
 * @param {PsSystem} fx @param {Place} origin the system in the holder box @param {number} k canvas units per particle unit
 * @param {string} tex @param {(n: number) => string} len @param {string} name
 */
function systemSlots(fx, origin, k, tex, len, name) {
  const rand = seeded(typeof fx.seed === 'number' && Number.isFinite(fx.seed) ? fx.seed : hash(name));
  const max = Math.max(1, Math.floor(Number(fx.max) || 1));
  const once = !fx.loop;
  const full = !once && mean(fx.rate) * mean(fx.life) >= max;
  const turn = turner(fx.shape?.rotE || [0, 0, 0]);
  const { sizeOL, colorOL, noise, velOL, limit } = fx.mods || {};
  const vel = velOL && velOL.on !== 0 ? velOL : null;
  // the system's own time runs `sim` times the page's (its lives, bursts and steps)
  const sim = Number(fx.speedMul ?? 1) || 1;
  let olMax = 0;
  for (let i = 0; i <= 40; i++) olMax = Math.max(olMax, sizeOL ? Math.max(curve(sizeOL.x, i / 40, 0), curve(sizeOL.x, i / 40, 1)) : 1);
  // the noise as one drift for the system (particle units / s): strength (÷ frequency when damped, × it back for the
  // field's slope) × the position amount, in a seeded direction and share
  const drift = { x: 0, y: 0 };
  if (noise) {
    const amt = pick(noise.str, 0) * (noise.damping ? 1 : (Number(noise.freq) || 0.5)) * (noise.posAmt ? pick(noise.posAmt, 0) : 1) * rand();
    const f = rand() * Math.PI * 2;
    drift.x = Math.cos(f) * amt;
    drift.y = Math.sin(f) * amt;
  }
  const tint = parseHex(fx.render?.mat?.tint || '#FFFFFF');
  // UI-Fx-Common: the texture's own colour, the alpha × what the dissolves leave at the vertex green / blue thresholds
  const dis = /** @type {PsDissolve | null} */ (shaderOf(fx.render?.mat) || null);
  /** @param {number[]} col @param {number} age */
  const leaves = (col, age) => {
    let k = 1;
    for (let i = 0; dis && i < dis.n; i++) {
      const v = (Number(col[i + 1]) || 0) * (colorOL ? gradAt(colorOL.g?.c, colorOL.g?.mode, i + 2, age) : 1);
      k *= dissolveCover(dis, i, 2 * v - 1);
    }
    return k;
  };
  const meanGap = 1 / Math.max(1e-3, mean(fx.rate));
  const phase = once ? 0 : rand();
  /**
   * One particle's life: its start, its own velocity (particle units / s of its time: the start speed along the shape's
   * direction) and the animated one added each step (the noise's drift, velocity over lifetime), start size, size-curve
   * share, and its limit (magnitude, drag) when the system has one.
   */
  const life1 = (/** @type {(() => number) | null} */ spanOf) => {
    const life = Math.max(0.05, pick(fx.life, rand()));
    const speed = pick(fx.speed, rand());
    const size = pick(fx.size, rand());
    const p = spawn(fx.shape, turn, rand);
    const span = spanOf ? spanOf() : life;
    // velocity over lifetime: constants of the system's own space (screen x right, y up), one per particle
    const vx = vel ? pick(vel.x, rand()) : 0;
    const vy = vel ? pick(vel.y, rand()) : 0;
    const share = sizeOL?.x?.m === 2 ? rand() : 1;
    const lim = limit ? { mag: pick(limit.mag, rand()), drag: pick(limit.drag, rand()) } : null;
    return { life, span: Math.max(life, span), size, share, x: p.x, y: p.y, own: [p.dx * speed, p.dy * speed, p.dz * speed],
      anim: [drift.x + vx, drift.y + vy, 0], lim };
  };
  // the ages each life is keyed at: STEPS even ones, and the colour-over-lifetime alpha keys (a flicker's peaks) — its
  // colour keys too when they are dissolve thresholds
  // (an alpha in steps — gradient mode 1, fixed — is keyed on either side of each step)
  const steps = colorOL?.g?.mode === 1 ? (colorOL.g.a || []).map((key) => Number(key[0]) + 1e-3).filter((a) => a < 1) : [];
  const ages = [...new Set([...Array.from({ length: STEPS + 1 }, (_, s) => s / STEPS), ...steps,
    ...[...(colorOL?.g?.a || []), ...(dis ? colorOL?.g?.c || [] : [])].map((key) => Number(key[0])).filter((a) => a > 0 && a < 1)].map((a) => fix(a, 4)))].sort((a, b) => a - b);
  /**
   * Where a particle is at each of `ages` (particle units). Without a limit it moves straight; with one, stepped as
   * the battle effect player does (official client MagnitudeUpdate / DragUpdate): over the magnitude the speed of its own
   * and animated velocity goes toward it by 1 − (1 − dampen)^(30 dt) a step, then the drag takes drag × π (size / 2)² ×
   * speed² × dt off it (multiplied by the particle's size and speed — both on in the theme's systems, checked in the
   * client), and its own velocity keeps the difference.
   * @param {ReturnType<typeof life1>} l @returns {number[][]}
   */
  const placesOf = (l) => {
    const at = (/** @type {number} */ t) => [l.x + (l.own[0] + l.anim[0]) * t, l.y + (l.own[1] + l.anim[1]) * t];
    if (!l.lim) return ages.map((a) => at(l.life * a));
    const h = sim / SIM_FPS;
    const damp = 1 - Math.pow(1 - Math.min(1, Math.max(0, Number(limit?.dampen) || 0)), 30 * h);
    const v = [...l.own];
    let x = l.x, y = l.y, t = 0;
    /** @type {number[][]} */
    const out = [];
    for (const a of ages) {
      const end = l.life * a;
      while (t + h <= end + 1e-9) {
        const tot = v.map((c, i) => c + l.anim[i]);
        let sp = Math.hypot(tot[0], tot[1], tot[2]);
        if (sp > l.lim.mag && sp > 0) { const ns = sp + (l.lim.mag - sp) * damp; for (let i = 0; i < 3; i++) tot[i] *= ns / sp; sp = ns; }
        if (l.lim.drag && sp > 0) {
          const r = 0.5 * Math.abs(l.size * (sizeOL ? curve(sizeOL.x, t / l.life, l.share) : 1));
          const kd = Math.max(0, sp - l.lim.drag * Math.PI * r * r * sp * sp * h) / sp;
          for (let i = 0; i < 3; i++) tot[i] *= kd;
        }
        for (let i = 0; i < 3; i++) v[i] = tot[i] - l.anim[i];
        x += tot[0] * h; y += tot[1] * h; t += h;
      }
      const u = end - t;
      out.push([x + (v[0] + l.anim[0]) * u, y + (v[1] + l.anim[1]) * u]);
    }
    return out;
  };
  /** @type {{ lives: ReturnType<typeof life1>[], delay: number, col: number[] }[]} */
  const plan = [];
  /** @param {number} cr */
  const colourOf = (cr) => {
    const a = fx.color?.a || [1, 1, 1, 1];
    const b = fx.color?.m === 2 ? (fx.color.b || a) : a;
    return a.map((v, i) => Number(b[i]) + (Number(v) - Number(b[i])) * cr);
  };
  if (once) {
    // a one-shot's bursts: each cycle (with its probability) emits its count, while fewer than max are alive
    /** @type {number[]} */
    const ends = [];
    /** @type {{ t: number, b: PsBurst }[]} */
    const times = [];
    for (const b of fx.bursts || []) {
      for (let c = 0; c < Math.floor(Number(b.cycles) || 1); c++) times.push({ t: (Number(b.t) || 0) + c * (Number(b.interval) || 0), b });
    }
    if (!times.length) {
      const gap = 1 / most(fx.rate);
      for (let e = 1; e * gap <= Number(fx.dur) + 1e-6; e++) times.push({ t: e * gap, b: { n: { m: 0, s: 1 } } });
    }
    times.sort((x, y) => x.t - y.t);
    for (const { t, b } of times) {
      if (rand() >= (b.p ?? 1)) continue;
      const count = Math.round(pick(b.n, rand()));
      for (let i = 0; i < count; i++) {
        if (ends.filter((e) => e > t).length >= max) break;
        const col = colourOf(rand());
        const l = life1(null);
        ends.push(t + l.life);
        plan.push({ lives: [l], delay: Math.round(t * 1000), col });
      }
    }
  } else {
    const n = full ? max : Math.max(1, Math.min(max, Math.ceil(most(fx.rate) * most(fx.life))));
    const gapOf = () => 1 / Math.max(1e-3, pick(fx.rate, rand()));
    for (let j = 0; j < n; j++) {
      const col = colourOf(rand());
      const lives = Array.from({ length: LIVES }, () => life1(full ? null : () => { let span = 0; for (let g = 0; g < n; g++) span += gapOf(); return span; }));
      // prewarm: already under way at a seeded place (staggered by the emission gap under the max); else from its first emission
      const total = lives.reduce((s, l) => s + l.span, 0);
      const lead = full ? rand() * total : ((phase * n * meanGap - j * meanGap) % total + total) % total;
      const delay = fx.prewarm ? -Math.round(lead * 1000) : Math.round((full ? j / Math.max(1e-3, mean(fx.rate)) : j * meanGap) * 1000);
      plan.push({ lives, delay, col });
    }
  }
  /** @type {ParticleSlot[]} */
  const slots = [];
  for (const { lives, delay, col } of plan) {
    const total = lives.reduce((s, l) => s + l.span, 0);
    const box = Math.max(...lives.map((l) => l.size)) * olMax * k;
    if (!(box > 0) || !(total > 0)) continue;
    /** @type {Track} */
    const tr = { o: [], x: [], y: [], s: [], a: [] };
    /** @param {number} o @param {number} x @param {number} y @param {number} s @param {number} al */
    const push = (o, x, y, s, al) => { tr.o.push(o); tr.x.push(x); tr.y.push(y); tr.s.push(s); tr.a.push(al); };
    let t0 = 0;
    for (const l of lives) {
      let last = null;
      const at = placesOf(l);
      for (let s = 0; s < ages.length; s++) {
        const age = ages[s];
        const t = l.life * age;
        const x = (at[s][0] * k / box) * 100;
        const y = (-at[s][1] * k / box) * 100;
        const sc = Math.max(0, (sizeOL ? curve(sizeOL.x, age, l.share) : 1) * l.size * k / box);
        const al = Math.max(0, Math.min(1, (Number(col[3]) || 0) * (colorOL ? gradAlpha(colorOL.g, age) : 1) * (dis ? leaves(col, age) : 1)));
        push((t0 + t) / total, x, y, sc, al);
        last = { x, y, sc };
      }
      // under its max, the slot waits for its next emission hidden where the particle ended
      if (l.span > l.life && last) { push((t0 + l.life) / total, last.x, last.y, 0, 0); push((t0 + l.span) / total, last.x, last.y, 0, 0); }
      t0 += l.span;
    }
    tr.o[tr.o.length - 1] = 1;
    const ms = Math.round(total * 1000 / sim);
    const rgb = col.slice(0, 3).map((v, i) => Math.round(Math.max(0, Math.min(1, v * (tint[i] / 255))) * 255));
    const style = [`position:absolute`, `left:${place(origin.fx, origin.x - box / 2, len)}`, `top:${place(origin.fy, origin.y - box / 2, len)}`,
      `width:${len(box)}`, `height:${len(box)}`,
      ...(dis ? [`background:url("${tex}") center / 100% 100% no-repeat`]
        : [`background-color:rgb(${rgb.join(' ')})`, `-webkit-mask:url("${tex}") center / 100% 100% no-repeat`, `mask:url("${tex}") center / 100% 100% no-repeat`]),
      'opacity:0', 'pointer-events:none'].join(';');
    const frames = tr.o.map((o, i) => ({ offset: fix(o, 5), transform: transformOf({ x: tr.x[i], y: tr.y[i], s: tr.s[i] }), opacity: String(fix(tr.a[i])) }));
    slots.push({ name, style, ms, delay: Math.round(delay / sim), fixed: typeof fx.seed === 'number' && Number.isFinite(fx.seed), once, track: tr, frames });
  }
  return slots;
}

/**
 * Canvas units per particle unit of a system (see the head): its node's scale under the holder when the hierarchy scales
 * it, PARTICLE_UNIT × its own scale when only it does (the holder's UIParticle scale takes no part); null for a node
 * scale that differs between x and y.
 * @param {PsSystem} fx @param {PsNode | null} node the system's node under the holder (null: the holder's own system)
 */
function unitOf(fx, node) {
  const [sx, sy] = (node?.scale || [1, 1, 1]).map(Number);
  if (Math.abs(sx - sy) > 1e-6) return null;
  return fx.scaling === 0 ? sx : PARTICLE_UNIT * sx;
}

/** A CSS length: a share f of the box plus n prefab units. @param {number} f @param {number} n @param {(n: number) => string} len */
const place = (f, n, len) => (f ? `calc(${fix(f * 100)}% + ${len(n)})` : len(n));

/**
 * A UIParticle holder's particles: its own system and its children's, in draw order (render order, then the hierarchy),
 * consecutive systems of the same blend in one layer (an added material: one `screen` blend for the layer, not one per
 * particle). Null without a UIParticle or anything drawn. A holder that stretches with its place (anchors apart) has the
 * place's size (100 % plus its size delta), and its systems sit at shares of it. The holder's own `active` is the
 * caller's: a clip may switch it on (the shop's special refresh).
 * @param {{ texture: (name: string) => string } | null | undefined} pack
 * @param {PsNode | null | undefined} holder the UIParticle node
 * @param {{ len: (n: number) => string }} opts  len: a length in prefab units as CSS (the place's own unit)
 * @returns {ParticleFx | null}
 */
export function particleHolder(pack, holder, { len }) {
  if (!pack || !holder?.uiParticle) return null;
  const sd = (holder.rect?.sizeDelta || [0, 0]).map(Number);
  const amin = (holder.rect?.anchors?.min || [0.5, 0.5]).map(Number);
  const amax = (holder.rect?.anchors?.max || [0.5, 0.5]).map(Number);
  /** @type {(number | null)[]} the holder's size, null on an axis it stretches */
  const own = [0, 1].map((i) => (amin[i] === amax[i] ? sd[i] : null));
  /** @type {{ name: string, why: string }[]} */
  const skipped = [];
  /** @type {{ node: PsNode, fx: PsSystem, origin: Place, order: number, i: number, k: number | null }[]} */
  const systems = [];
  const visit = (/** @type {PsNode} */ node, /** @type {number} */ depth) => {
    if (depth && node.active === false) return;
    const fx = node.fx;
    if (fx && draws(fx)) {
      const name = node.name || '';
      if (depth > 1) skipped.push({ name, why: 'below a child of the holder' });
      else systems.push({ node, fx, origin: !depth || node.rect ? pivotIn(own, depth ? node.rect : undefined) : transformIn(own, holder.rect, node.pos), order: Number(fx.render?.order) || 0, i: systems.length, k: unitOf(fx, depth ? node : null) });
    }
    for (const c of node.children || []) visit(c, depth + 1);
  };
  visit(holder, 0);
  systems.sort((a, b) => a.order - b.order || a.i - b.i);
  /** @type {ParticleLayer[]} */
  const layers = [];
  for (const { node, fx, origin, k } of systems) {
    const name = node.name || '';
    const mat = fx.render?.mat || {};
    const why = unsupported(fx) || (k == null ? 'a node scale that differs between x and y' : null);
    const tex = why ? '' : pack.texture(mat.tex || '');
    if (why || !tex) { skipped.push({ name, why: why || `texture ${mat.tex} missing` }); continue; }
    const slots = systemSlots(fx, origin, /** @type {number} */ (k), tex, len, name);
    const style = mat.blend === 'add' ? 'position:absolute;inset:0;mix-blend-mode:screen' : 'position:absolute;inset:0';
    if (layers.length && layers[layers.length - 1].style === style) layers[layers.length - 1].slots.push(...slots);
    else layers.push({ style, slots });
  }
  const dim = (/** @type {number} */ i) => {
    const v = own[i];
    if (v != null) return len(v);
    return sd[i] ? `calc(${fix((amax[i] - amin[i]) * 100)}% + ${len(sd[i])})` : `${fix((amax[i] - amin[i]) * 100)}%`;
  };
  const size = [`width:${dim(0)}`, `height:${dim(1)}`].join(';');
  return layers.length || skipped.length ? { style: size, layers, skipped } : null;
}

/** A slot's delay for a phase 0–1 (systems of a fixed seed and not prewarmed ones keep theirs). @param {ParticleSlot} s @param {number} phase */
function delayOf(s, phase) {
  if (s.fixed || s.once || s.delay > 0 || !phase) return s.delay;
  return -Math.round(((-s.delay + phase * s.ms) % s.ms));
}

/**
 * A slot's frame held still (the theme's motion off, reduce-motion): where its loop stands when it starts.
 * @param {ParticleSlot} s @param {number} phase
 */
export function stillOf(s, phase = 0) {
  const d = delayOf(s, phase);
  if (d > 0 || s.once) return { transform: transformOf({ x: 0, y: 0, s: 0 }), opacity: '0' };
  const v = trackAt(s.track, s.ms > 0 ? -d / s.ms : 0);
  return { transform: transformOf(v), opacity: String(fix(v.a)) };
}

/**
 * Draws a particleHolder: the holder box (placed by the caller's class) and its slots, looping (a one-shot's once);
 * `still` holds each at its first frame (a one-shot's at none); `at` ms the whole holder waits first.
 * @param {{ fx: ParticleFx, still?: boolean, phase?: number, at?: number, className?: string, style?: string }} props
 */
export function ParticleHolder({ fx, still = false, phase = 0, at = 0, className = 'pfx', style = '' }) {
  const ref = useRef(/** @type {HTMLElement | null} */ (null));
  useEffect(() => {
    const el = ref.current;
    if (!el || still || typeof el.animate !== 'function') return undefined;
    /** @type {(Animation | undefined)[]} */
    const runs = [];
    fx.layers.forEach((l, i) => l.slots.forEach((s, j) => {
      const p = /** @type {HTMLElement | undefined} */ (el.children[i]?.children[j]);
      runs.push(p?.animate(s.frames, { duration: s.ms, delay: delayOf(s, phase) + at, iterations: s.once ? 1 : Infinity }));
    }));
    return () => runs.forEach((a) => a?.cancel());
  }, [fx, still, phase, at]);
  return html`<span class=${className} ref=${ref} aria-hidden="true" style=${`${fx.style}${style ? `;${style}` : ''}`}>
    ${fx.layers.map((l) => html`<span style=${l.style}>${l.slots.map((s) => {
      if (!still) return html`<span style=${s.style}></span>`;
      const v = stillOf(s, phase);
      return html`<span style=${`${s.style};transform:${v.transform};opacity:${v.opacity}`}></span>`;
    })}</span>`)}
  </span>`;
}
