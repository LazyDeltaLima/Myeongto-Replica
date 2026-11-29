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
//   ParticleHolder({ fx, still, phase })   draws one: its slots looping (still: each held at its prewarmed frame);
//                                          phase 0–1 moves the systems without a fixed seed, for one holder shown many times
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
// Not drawn yet — a system using one goes to `.skipped` with the reason (the places that need them are bundle lines):
// bursts, one-shot systems (loop off), a colour change over the life, velocity over lifetime / limit velocity and any
// other module, a simulation speed other than 1, start delay / rotation / gravity, shapes other than a box and a cone
// volume of angle 0, a render mode other than billboard, a system below a child of the holder.

import { useEffect, useRef } from '../../../vendor/hooks.module.js';
import { html } from '../components.js';
import { evalKeys } from './anim.js';
import { parseHex } from './color.js';

/** Canvas units per particle unit (the card's particles: its box shape 1.43 × 1.63 ↔ the light's 156 × 190) [추정·엔진: the UI camera and canvas scale are not read]. */
export const PARTICLE_UNIT = 100;
/** Particles one after another in each slot's loop. */
const LIVES = 4;
/** Keyframe steps per life (the size and alpha curves have up to seven keys). */
const STEPS = 12;
/** The modules drawn. */
const MODS = new Set(['sizeOL', 'colorOL', 'noise']);

/**
 * @typedef {{ m?: number, s?: number, n?: number, c?: import('./layout.js').PKey[] }} MinMax
 * @typedef {{ c?: number[][], a?: number[][], mode?: number }} Grad
 * @typedef {{ name?: string, blend?: string, tex?: string, tint?: string }} PsMat  a billboard material
 * @typedef {{ type?: number, radius?: number, angle?: number, arc?: number, thick?: number, length?: number, pos?: number[],
 *   rotE?: number[], scale?: number[] }} PsShape
 * @typedef {{ str?: MinMax, strY?: unknown, strZ?: unknown, freq?: number, damping?: boolean, scroll?: MinMax, posAmt?: MinMax }} PsNoise
 * @typedef {{ sizeOL?: { x?: MinMax, y?: unknown, z?: unknown }, colorOL?: { m?: number, g?: Grad }, noise?: PsNoise,
 *   [key: string]: unknown }} PsMods
 * @typedef {{ loop?: boolean, prewarm?: boolean, speedMul?: number, seed?: number, max?: number, delay?: MinMax, rot?: MinMax,
 *   gravity?: MinMax, life?: MinMax, speed?: MinMax, size?: MinMax, rate?: MinMax, size3?: unknown, rot3?: unknown,
 *   color?: { m?: number, a?: number[], b?: number[] }, bursts?: unknown[], shape?: PsShape, mods?: PsMods,
 *   render?: { mode?: number, order?: number, mat?: PsMat | null } }} PsSystem  the extract's `fx` (fx_extract.py particle_system)
 * @typedef {{ name?: string, active?: boolean, fx?: PsSystem, uiParticle?: { scale?: number[] }, rect?: import('./layout.js').PRect,
 *   children?: PsNode[] }} PsNode  a prefab node as the particles read it
 * @typedef {{ o: number[], x: number[], y: number[], s: number[], a: number[] }} Track  offsets and values per keyframe
 *   (x, y: % of the slot box; s: scale; a: opacity)
 * @typedef {{ name: string, style: string, ms: number, delay: number, fixed: boolean, track: Track, frames: Keyframe[] }} ParticleSlot
 *   delay: ms, negative when prewarmed (the loop already under way); fixed: the system's seed is fixed (no phase)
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
/** A curve MinMaxCurve (m 1: scalar × curve; m 0: the scalar) at age a. @param {MinMax | undefined} mm @param {number} a */
const curve = (mm, a) => (mm?.m === 1 ? (Number(mm.s) || 0) * evalKeys(mm.c || [], a) : Number(mm?.s ?? 1));
/** A gradient's alpha at age a (mode 0 blends, 1 holds the next key). @param {Grad | undefined} g @param {number} a */
function gradAlpha(g, a) {
  const k = g?.a || [];
  if (!k.length) return 1;
  if (a <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (a > k[i][0]) continue;
    if (g?.mode === 1) return k[i][1];
    const dt = k[i][0] - k[i - 1][0];
    return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * (dt > 0 ? (a - k[i - 1][0]) / dt : 1);
  }
  return k[k.length - 1][1];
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
  if (!fx.loop) return 'one-shot (loop off)';
  if (Array.isArray(fx.bursts) && fx.bursts.length) return 'bursts';
  if (!fx.rate || !(most(fx.rate) > 0)) return 'no emission rate';
  if ((Number(fx.speedMul) || 1) !== 1) return `simulation speed ${fx.speedMul}`;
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
  const { sizeOL, colorOL, noise } = fx.mods || {};
  if (sizeOL && (sizeOL.y || sizeOL.z || (sizeOL.x?.m !== 0 && sizeOL.x?.m !== 1))) return 'size over lifetime axes or mode';
  if (colorOL) {
    const keys = colorOL.g?.c || [];
    if (colorOL.m !== 1 || keys.some((c) => c.slice(1).some((v, i) => v !== keys[0][i + 1]))) return 'colour over lifetime';
  }
  if (noise && (noise.strY || noise.strZ || (noise.scroll && most(noise.scroll)) || (noise.str?.m ?? 0) !== 0 || (noise.posAmt && noise.posAmt.m !== 0))) return 'noise mode';
  const sh = fx.shape || {};
  if (!(sh.type === 5 || (sh.type === 8 && !Number(sh.angle)))) return `shape ${sh.type}${sh.type === 8 ? ` angle ${sh.angle}` : ''}`;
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
 * A spawn place and direction in particle units, the screen's x right and y up (the UI camera looks along +z).
 * @param {PsShape} sh @param {(v: number[]) => number[]} turn @param {() => number} rand
 */
function spawn(sh, turn, rand) {
  const sc = (sh.scale || [1, 1, 1]).map(Number);
  /** @type {number[]} */
  let p;
  if (sh.type === 8) {
    // cone volume, angle 0: the outer `thick` of the radius (area-uniform), anywhere along its length, moving along +z
    const R = Number(sh.radius) || 0;
    const inner = 1 - Math.max(0, Math.min(1, Number(sh.thick) || 0));
    const r = R * Math.sqrt(inner * inner + (1 - inner * inner) * rand());
    const f = rand() * Math.PI * 2 * ((Number(sh.arc) || 360) / 360);
    p = [r * Math.cos(f), r * Math.sin(f), rand() * (Number(sh.length) || 0)];
  } else {
    // box: anywhere in its volume (scale = its size), moving along +z
    p = [rand() - 0.5, rand() - 0.5, rand() - 0.5];
  }
  const pos = (sh.pos || [0, 0, 0]).map(Number);
  const q = turn(p.map((v, i) => v * sc[i]));
  const d = turn([0, 0, 1]);
  return { x: q[0] + pos[0], y: q[1] + pos[1], dx: d[0], dy: d[1] };
}

/** The pivot of a node in its parent's box, CSS top-left. @param {number[]} parent @param {import('./layout.js').PRect | undefined} rect */
function pivotIn(parent, rect) {
  const [ax0, ay0] = (rect?.anchors?.min || [0.5, 0.5]).map(Number);
  const [ax1, ay1] = (rect?.anchors?.max || [0.5, 0.5]).map(Number);
  const [px, py] = (rect?.pivot || [0.5, 0.5]).map(Number);
  const [x, y] = (rect?.anchoredPosition || [0, 0]).map(Number);
  return { x: (ax0 + (ax1 - ax0) * px) * parent[0] + x, y: parent[1] - ((ay0 + (ay1 - ay0) * py) * parent[1] + y) };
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
 * @param {PsSystem} fx @param {{ x: number, y: number }} origin canvas units in the holder box @param {number} k canvas units per
 * particle unit @param {string} tex @param {(n: number) => string} len @param {string} name
 */
function systemSlots(fx, origin, k, tex, len, name) {
  const rand = seeded(typeof fx.seed === 'number' && Number.isFinite(fx.seed) ? fx.seed : hash(name));
  const max = Math.max(1, Math.floor(Number(fx.max) || 1));
  const full = mean(fx.rate) * mean(fx.life) >= max;
  const n = full ? max : Math.max(1, Math.min(max, Math.ceil(most(fx.rate) * most(fx.life))));
  const gapOf = () => 1 / Math.max(1e-3, pick(fx.rate, rand()));
  const turn = turner(fx.shape?.rotE || [0, 0, 0]);
  const { sizeOL, colorOL, noise } = fx.mods || {};
  let olMax = 0;
  for (let i = 0; i <= 40; i++) olMax = Math.max(olMax, sizeOL ? curve(sizeOL.x, i / 40) : 1);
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
  const meanGap = 1 / Math.max(1e-3, mean(fx.rate));
  const phase = rand();
  /** @type {ParticleSlot[]} */
  const slots = [];
  for (let j = 0; j < n; j++) {
    const cr = rand();
    const a = fx.color?.a || [1, 1, 1, 1];
    const b = fx.color?.m === 2 ? (fx.color.b || a) : a;
    const col = a.map((v, i) => Number(b[i]) + (Number(v) - Number(b[i])) * cr);
    const lives = Array.from({ length: LIVES }, () => {
      const life = Math.max(0.05, pick(fx.life, rand()));
      const speed = pick(fx.speed, rand());
      const size = pick(fx.size, rand());
      const p = spawn(fx.shape || {}, turn, rand);
      let span = life;
      if (!full) { span = 0; for (let g = 0; g < n; g++) span += gapOf(); span = Math.max(life, span); }
      return { life, span, size, x: p.x, y: p.y, vx: p.dx * speed + drift.x, vy: p.dy * speed + drift.y };
    });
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
      for (let s = 0; s <= STEPS; s++) {
        const age = s / STEPS;
        const t = l.life * age;
        const x = ((l.x + l.vx * t) * k / box) * 100;
        const y = (-(l.y + l.vy * t) * k / box) * 100;
        const sc = Math.max(0, (sizeOL ? curve(sizeOL.x, age) : 1) * l.size * k / box);
        const al = Math.max(0, Math.min(1, (Number(col[3]) || 0) * (colorOL ? gradAlpha(colorOL.g, age) : 1)));
        push((t0 + t) / total, x, y, sc, al);
        last = { x, y, sc };
      }
      // under its max, the slot waits for its next emission hidden where the particle ended
      if (l.span > l.life && last) { push((t0 + l.life) / total, last.x, last.y, 0, 0); push((t0 + l.span) / total, last.x, last.y, 0, 0); }
      t0 += l.span;
    }
    tr.o[tr.o.length - 1] = 1;
    const ms = Math.round(total * 1000);
    // prewarm: already under way at a seeded place (staggered by the emission gap under the max); else from its first emission
    const lead = full ? rand() * total : ((phase * n * meanGap - j * meanGap) % total + total) % total;
    const delay = fx.prewarm ? -Math.round(lead * 1000) : Math.round((full ? j / Math.max(1e-3, mean(fx.rate)) : j * meanGap) * 1000);
    const rgb = col.slice(0, 3).map((v, i) => Math.round(Math.max(0, Math.min(1, v * (tint[i] / 255))) * 255));
    const style = [`position:absolute`, `left:${len(origin.x - box / 2)}`, `top:${len(origin.y - box / 2)}`, `width:${len(box)}`, `height:${len(box)}`,
      `background-color:rgb(${rgb.join(' ')})`, `-webkit-mask:url("${tex}") center / 100% 100% no-repeat`, `mask:url("${tex}") center / 100% 100% no-repeat`,
      'opacity:0', 'pointer-events:none'].join(';');
    const frames = tr.o.map((o, i) => ({ offset: fix(o, 5), transform: transformOf({ x: tr.x[i], y: tr.y[i], s: tr.s[i] }), opacity: String(fix(tr.a[i])) }));
    slots.push({ name, style, ms, delay, fixed: typeof fx.seed === 'number' && Number.isFinite(fx.seed), track: tr, frames });
  }
  return slots;
}

/**
 * A UIParticle holder's particles: its own system and its children's, in draw order (render order, then the hierarchy),
 * consecutive systems of the same blend in one layer (an added material: one `screen` blend for the layer, not one per
 * particle). Null without a UIParticle or anything drawn.
 * @param {{ texture: (name: string) => string } | null | undefined} pack
 * @param {PsNode | null | undefined} holder the UIParticle node
 * @param {{ len: (n: number) => string }} opts  len: a length in prefab units as CSS (the place's own unit)
 * @returns {ParticleFx | null}
 */
export function particleHolder(pack, holder, { len }) {
  if (!pack || !holder?.uiParticle) return null;
  const k = PARTICLE_UNIT * (Number(holder.uiParticle.scale?.[0]) || 1);
  const own = (holder.rect?.sizeDelta || [0, 0]).map(Number);
  /** @type {{ name: string, why: string }[]} */
  const skipped = [];
  /** @type {{ node: PsNode, fx: PsSystem, origin: { x: number, y: number }, order: number, i: number }[]} */
  const systems = [];
  const visit = (/** @type {PsNode} */ node, /** @type {number} */ depth) => {
    if (node.active === false) return;
    const fx = node.fx;
    if (fx && draws(fx)) {
      const name = node.name || '';
      if (depth > 1) skipped.push({ name, why: 'below a child of the holder' });
      else systems.push({ node, fx, origin: depth ? pivotIn(own, node.rect) : { x: own[0] / 2, y: own[1] / 2 }, order: Number(fx.render?.order) || 0, i: systems.length });
    }
    for (const c of node.children || []) visit(c, depth + 1);
  };
  visit(holder, 0);
  systems.sort((a, b) => a.order - b.order || a.i - b.i);
  /** @type {ParticleLayer[]} */
  const layers = [];
  for (const { node, fx, origin } of systems) {
    const name = node.name || '';
    const mat = fx.render?.mat || {};
    const why = unsupported(fx);
    const tex = why ? '' : pack.texture(mat.tex || '');
    if (why || !tex) { skipped.push({ name, why: why || `texture ${mat.tex} missing` }); continue; }
    const slots = systemSlots(fx, origin, k, tex, len, name);
    const style = mat.blend === 'add' ? 'position:absolute;inset:0;mix-blend-mode:screen' : 'position:absolute;inset:0';
    if (layers.length && layers[layers.length - 1].style === style) layers[layers.length - 1].slots.push(...slots);
    else layers.push({ style, slots });
  }
  const size = [`width:${len(own[0])}`, `height:${len(own[1])}`].join(';');
  return layers.length || skipped.length ? { style: size, layers, skipped } : null;
}

/** A slot's delay for a phase 0–1 (systems of a fixed seed and not prewarmed ones keep theirs). @param {ParticleSlot} s @param {number} phase */
function delayOf(s, phase) {
  if (s.fixed || s.delay > 0 || !phase) return s.delay;
  return -Math.round(((-s.delay + phase * s.ms) % s.ms));
}

/**
 * A slot's frame held still (the theme's motion off, reduce-motion): where its loop stands when it starts.
 * @param {ParticleSlot} s @param {number} phase
 */
export function stillOf(s, phase = 0) {
  const d = delayOf(s, phase);
  if (d > 0) return { transform: transformOf({ x: 0, y: 0, s: 0 }), opacity: '0' };
  const v = trackAt(s.track, s.ms > 0 ? -d / s.ms : 0);
  return { transform: transformOf(v), opacity: String(fix(v.a)) };
}

/**
 * Draws a particleHolder: the holder box (placed by the caller's class) and its slots, looping; `still` holds each at its
 * first frame. @param {{ fx: ParticleFx, still?: boolean, phase?: number, className?: string, style?: string }} props
 */
export function ParticleHolder({ fx, still = false, phase = 0, className = 'pfx', style = '' }) {
  const ref = useRef(/** @type {HTMLElement | null} */ (null));
  useEffect(() => {
    const el = ref.current;
    if (!el || still || typeof el.animate !== 'function') return undefined;
    /** @type {(Animation | undefined)[]} */
    const runs = [];
    fx.layers.forEach((l, i) => l.slots.forEach((s, j) => {
      const p = /** @type {HTMLElement | undefined} */ (el.children[i]?.children[j]);
      runs.push(p?.animate(s.frames, { duration: s.ms, delay: delayOf(s, phase), iterations: Infinity }));
    }));
    return () => runs.forEach((a) => a?.cancel());
  }, [fx, still, phase]);
  return html`<span class=${className} ref=${ref} aria-hidden="true" style=${`${fx.style}${style ? `;${style}` : ''}`}>
    ${fx.layers.map((l) => html`<span style=${l.style}>${l.slots.map((s) => {
      if (!still) return html`<span style=${s.style}></span>`;
      const v = stillOf(s, phase);
      return html`<span style=${`${s.style};transform:${v.transform};opacity:${v.opacity}`}></span>`;
    })}</span>`)}
  </span>`;
}
