// Official legacy AnimationClips played on a drawn prefab (ui/prefab/view.js) with the Web Animations API. Each clip is
// sampled (ui/prefab/anim.js, Unity's Hermite curves) at 30 frames a second into keyframes per node: the box's opacity
// (CanvasGroup m_Alpha), visibility (m_IsActive) and transform (anchored position as a translation from where the layout
// put it, sizeDelta as a scale about the pivot, local scale, z rotation), and the graphic's opacity and colour
// (Image / Text / RawImage m_Color). Only opacity and transform move every frame for most clips, so the browser can
// composite them. A size change is a scale only where scaling draws the same as resizing (a plain picture whose children
// stretch with it: resizesLikeScale); a mask, a sliced frame, a text, a slider or a box with anchored children is laid out
// again at every sampled frame instead (Unity resizes the rect and the children follow their anchors: the round start's
// mask uncovers 第 N 回合 rather than stretching it), and so is a LayoutElement width the clip moves (`maxw`, the gains
// row opening) — layoutKeyframes, only for the boxes whose rect changes, so those few run on the main thread. A play request runs once (a status transition, a banner's show / out clip; `reverse` for a switch
// clip shown backwards); a node's PlayAutomatically clip loops while the node is shown (wireline lights, wings, emoji).
// The browser interpolates keyframes linearly, so a sampled frame that the straight line between its neighbours already
// reproduces is dropped (keptFrames). 可露希尔's 35 s countdown_bg_loop drops from 26 300 keyframes to 2 500 (most nodes
// 12–101 instead of 1052 each); Firefox spent ~200 ms a frame on the main thread driving the full loops (upstream PR #973's
// measurement). Hand-ported from upstream (6870c725b) with the rest of ui/prefab/ (docs/rules/ui.md 「우르수스 단결단 테마 HUD」).

import { evalKeys, evalVecKeys, resolvePath, clipPose } from './anim.js';
import { parseHex } from './color.js';

/**
 * @typedef {import('./layout.js').PNode} PNode
 * @typedef {import('./layout.js').PClip} PClip
 * @typedef {Record<string, (number|number[])[]>} Tracks  property → value per sampled frame
 * @typedef {{ pos: number[], size: number[], scale: number[], rot: number, alpha: number, color: string|null, tinted: boolean,
 *   text: boolean, shown?: boolean }} DrawnRef  what the layout drew for a node
 * @typedef {{ left: number, top: number, w: number, h: number }} Rect  a laid box relative to its parent's (units)
 * @typedef {{ base: Map<PNode, Rect>, boxesAt: (apply: (pose: import('./anim.js').Pose) => void) => Map<PNode, Rect>,
 *   extra?: (node: PNode, box: Rect) => Record<string, string>|null }} Relay
 *   the drawn prefab laid out again: `base` what it drew, `boxesAt(apply)` the boxes after `apply` changed a copy of its
 *   pose, `extra` the style values that follow a box's size (a soft mask's image size)
 */

const FPS = 30;

/**
 * How far a dropped frame may sit from the straight line between the frames kept around it: opacity 1/1000, colour
 * 1/500 (half a step of 255), a translation 0.1 layout units (a tenth of a pixel on the official 1920×1080 layout),
 * scale 1/2000, rotation 0.02°. Visibility is 0 / 1, so its tolerance keeps both frames around every change and the
 * switch lands on the same frame as before.
 */
export const KEYFRAME_TOLERANCE = { alpha: 0.001, pos: 0.1, scale: 0.0005, rot: 0.02, color: 0.002, step: 0.01 };

/**
 * The sampled frames to keep, the first and the last always: Ramer–Douglas–Peucker over all channels at once, each
 * channel's distance from the straight line between two kept frames measured against its own tolerance. A value that
 * is not a number keeps its frame.
 * @param {{ v: number[], eps: number }[]} channels  one value per frame (frames + 1 each) @param {number} frames
 * @returns {number[]}
 */
export function keptFrames(channels, frames) {
  const keep = new Uint8Array(frames + 1);
  keep[0] = 1;
  keep[frames] = 1;
  /** @type {[number, number][]} */
  const stack = [[0, frames]];
  while (stack.length) {
    const [a, b] = /** @type {[number, number]} */ (stack.pop());
    if (b - a < 2) continue;
    let worst = 1;
    let at = -1;
    for (let j = a + 1; j < b; j++) {
      const u = (j - a) / (b - a);
      for (const ch of channels) {
        const d = Math.abs(ch.v[j] - (ch.v[a] + (ch.v[b] - ch.v[a]) * u)) / ch.eps;
        if (Number.isNaN(d)) {
          worst = Infinity;
          at = j;
        } else if (d > worst) {
          worst = d;
          at = j;
        }
      }
    }
    if (at < 0) continue;
    keep[at] = 1;
    stack.push([a, at], [at, b]);
  }
  const out = [];
  for (let i = 0; i <= frames; i++) if (keep[i]) out.push(i);
  return out;
}

/** Quaternion → degrees about z. @param {number[]} q */
function quatZ(q) {
  const [x, y, z, w] = q.map(Number);
  const n = Math.hypot(x, y, z, w) || 1;
  return (Math.atan2(2 * ((w / n) * (z / n) + (x / n) * (y / n)), 1 - 2 * ((y / n) ** 2 + (z / n) ** 2)) * 180) / Math.PI;
}

const rem = (u) => `${Number((u / 100).toFixed(4))}rem`;

/** A rect anchored at the parent's full extent with no offset: its box is the parent's. @param {PNode} node */
const fillsParent = (node) => {
  const r = node.rect || {};
  const eq = (/** @type {unknown} */ v, /** @type {number[]} */ want) => Array.isArray(v) && Number(v[0]) === want[0] && Number(v[1]) === want[1];
  return eq(r.anchors?.min, [0, 0]) && eq(r.anchors?.max, [1, 1]) && eq(r.sizeDelta ?? [0, 0], [0, 0]) && eq(r.anchoredPosition ?? [0, 0], [0, 0]);
};

/**
 * Whether a sizeDelta change drawn as a scale about the pivot looks the same as Unity's resize: no text, mask, layout,
 * fitter or slider, a plain (not sliced, tiled, filled or aspect-kept) picture or none, and every child fills it the same
 * way. Otherwise the clip's size is laid out frame by frame (layoutKeyframes).
 * @param {PNode} node
 */
export function resizesLikeScale(node) {
  if (!node || node.text || node.mask || node.layout || node.fit || node.slider) return false;
  const img = node.image;
  if (img && ((img.type && img.type !== 'simple') || img.preserve)) return false;
  return (node.children || []).every((c) => !!c.fx || (fillsParent(c) && resizesLikeScale(c)));
}

/**
 * The size curves of a clip that are laid out rather than scaled: `maxw` always, `sw` / `sh` on a node that does not
 * resize like a scale. @param {PClip|null|undefined} clip @param {PNode} wrapper @returns {Set<PNode>} the nodes they move
 */
export function relaidNodes(clip, wrapper) {
  const out = new Set();
  for (const [path, prop] of clip?.curves || []) {
    if (prop !== 'maxw' && prop !== 'sw' && prop !== 'sh') continue;
    const node = resolvePath(wrapper, path);
    if (node && (prop === 'maxw' || !resizesLikeScale(node))) out.add(node);
  }
  return out;
}

/**
 * Keyframes of the boxes a clip's laid-out size curves move: at every sampled frame the prefab is laid out again with
 * those curves at that time (the rest of the pose as drawn), and each box whose rect differs from the drawn one at some
 * frame gets left / top / width / height (and the `extra` values) per kept frame. Positions the clip moves stay a
 * translation (nodeKeyframes): the layout here keeps the drawn anchored positions.
 * @param {PClip} clip @param {PNode} wrapper @param {Set<PNode>} relaid @param {Relay} relay
 * @returns {Map<PNode, Keyframe[]>}
 */
export function layoutKeyframes(clip, wrapper, relaid, relay) {
  /** @type {Map<PNode, Keyframe[]>} */
  const out = new Map();
  const len = Math.max(0, Number(clip?.len) || 0);
  const frames = Math.max(1, Math.round(len * FPS));
  const own = { ...clip, curves: (clip.curves || []).filter(([path, prop]) => (prop === 'maxw' || prop === 'sw' || prop === 'sh') && relaid.has(/** @type {PNode} */ (resolvePath(wrapper, path)))) };
  if (!own.curves.length) return out;
  /** @type {Map<PNode, Rect>[]} */
  const laid = [];
  for (let i = 0; i <= frames; i++) laid.push(relay.boxesAt((pose) => { clipPose(own, wrapper, (i / frames) * len, pose); }));
  const T = KEYFRAME_TOLERANCE;
  const same = (/** @type {Rect} */ a, /** @type {Rect} */ b) => Math.abs(a.left - b.left) < 0.005 && Math.abs(a.top - b.top) < 0.005 && Math.abs(a.w - b.w) < 0.005 && Math.abs(a.h - b.h) < 0.005;
  for (const [node, base] of relay.base) {
    const seq = laid.map((m) => m.get(node) || null);
    if (seq.some((b) => !b) || seq.every((b) => same(/** @type {Rect} */ (b), base))) continue;
    const rects = /** @type {Rect[]} */ (seq);
    const channels = ['left', 'top', 'w', 'h'].map((k) => ({ v: rects.map((b) => b[k]), eps: T.pos }));
    out.set(node, keptFrames(channels, frames).map((i) => {
      const b = rects[i];
      /** @type {Keyframe} */
      const k = { offset: frames ? i / frames : 0, left: rem(b.left), top: rem(b.top), width: rem(Math.max(0, b.w)), height: rem(Math.max(0, b.h)) };
      const more = relay.extra?.(node, b);
      if (more) Object.assign(k, more);
      return k;
    }));
  }
  return out;
}

/**
 * Per-node tracks of a clip: node → { prop → value per frame }.
 * @param {PClip|null|undefined} clip @param {PNode} wrapper @returns {{ frames: number, tracks: Map<PNode, Tracks> }}
 */
export function sampleClip(clip, wrapper) {
  const len = Math.max(0, Number(clip?.len) || 0);
  const frames = Math.max(1, Math.round(len * FPS));
  /** @type {Map<PNode, Tracks>} */
  const tracks = new Map();
  for (const [path, prop, keys] of clip?.curves || []) {
    const node = resolvePath(wrapper, path);
    if (!node || !Array.isArray(keys) || !keys.length) continue;
    const vector = Array.isArray(keys[0][1]);
    const out = [];
    for (let i = 0; i <= frames; i++) {
      const t = (i / frames) * len;
      out.push(vector ? evalVecKeys(keys, t) : evalKeys(keys, t));
    }
    const rec = tracks.get(node) || {};
    rec[prop] = out;
    tracks.set(node, rec);
  }
  return { frames, tracks };
}

/**
 * Keyframes for one node's box and graphic from its tracks.
 * @param {Tracks} tr @param {number} frames
 * @param {{ pos: number[], size: number[], scale: number[], rot: number, alpha: number, color: string|null, tinted: boolean, text: boolean }} ref
 *   what the layout drew: anchored position and size (units), scale, rotation, alpha; the graphic's colour
 */
export function nodeKeyframes(tr, frames, ref) {
  const moves = tr.ax || tr.ay || tr.sw || tr.sh || tr.scale || tr.rot || tr.euler || tr.rz;
  const fades = tr.alpha;
  const shows = tr.active;
  const colours = ['img', 'txt', 'raw'].some((g) => tr[`${g}.r`] || tr[`${g}.g`] || tr[`${g}.b`] || tr[`${g}.a`]);
  const [r0, g0, b0, a0] = parseHex(ref.color);
  const T = KEYFRAME_TOLERANCE;
  const clamp01 = (/** @type {number} */ v) => Math.max(0, Math.min(1, v));
  const range = Array.from({ length: frames + 1 }, (_, i) => i);
  const offset = (/** @type {number} */ i) => (frames ? i / frames : 0);

  let box = null;
  if (moves || fades || shows) {
    const alpha = fades ? range.map((i) => clamp01(Number(tr.alpha[i]))) : null;
    const vis = shows ? range.map((i) => (Number(tr.active[i]) > 0.5 ? 1 : 0)) : null;
    const pose = moves ? range.map((i) => {
      const dx = tr.ax ? Number(tr.ax[i]) - ref.pos[0] : 0;
      const dy = tr.ay ? -(Number(tr.ay[i]) - ref.pos[1]) : 0;
      let sx = tr.scale ? Number(tr.scale[i][0]) : ref.scale[0];
      let sy = tr.scale ? Number(tr.scale[i][1]) : ref.scale[1];
      if (tr.sw && ref.size[0] > 0) sx *= Number(tr.sw[i]) / ref.size[0];
      if (tr.sh && ref.size[1] > 0) sy *= Number(tr.sh[i]) / ref.size[1];
      const rot = tr.rot ? quatZ(/** @type {number[]} */ (tr.rot[i])) : tr.euler ? Number(tr.euler[i][2]) : tr.rz ? Number(tr.rz[i]) : ref.rot;
      return { dx, dy, sx, sy, rot };
    }) : null;
    const channels = [];
    if (alpha) channels.push({ v: alpha, eps: T.alpha });
    if (vis) channels.push({ v: vis, eps: T.step });
    if (pose) {
      channels.push({ v: pose.map((p) => p.dx), eps: T.pos }, { v: pose.map((p) => p.dy), eps: T.pos });
      channels.push({ v: pose.map((p) => p.sx), eps: T.scale }, { v: pose.map((p) => p.sy), eps: T.scale });
      channels.push({ v: pose.map((p) => p.rot), eps: T.rot });
    }
    box = keptFrames(channels, frames).map((i) => {
      /** @type {Keyframe} */
      const k = { offset: offset(i) };
      if (alpha) k.opacity = String(alpha[i]);
      if (vis) k.visibility = vis[i] ? 'visible' : 'hidden';
      if (pose) {
        const { dx, dy, sx, sy, rot } = pose[i];
        k.transform = `translate(${rem(dx)}, ${rem(dy)}) rotate(${-rot}deg) scale(${sx}, ${sy})`;
      }
      return k;
    });
  }

  let gfx = null;
  if (colours) {
    const pick = (/** @type {string} */ c, /** @type {number} */ base, /** @type {number} */ i) => {
      for (const g of ['img', 'txt', 'raw']) if (tr[`${g}.${c}`]) return Number(tr[`${g}.${c}`][i]);
      return base;
    };
    const a = range.map((i) => clamp01(pick('a', a0, i)));
    const r = range.map((i) => pick('r', r0 / 255, i));
    const g = range.map((i) => pick('g', g0 / 255, i));
    const b = range.map((i) => pick('b', b0 / 255, i));
    const channels = [{ v: a, eps: T.alpha }];
    if (ref.text || ref.tinted) channels.push({ v: r, eps: T.color }, { v: g, eps: T.color }, { v: b, eps: T.color });
    gfx = keptFrames(channels, frames).map((i) => {
      /** @type {Keyframe} */
      const k = { offset: offset(i), opacity: String(a[i]) };
      const rgb = `rgb(${Math.round(r[i] * 255)} ${Math.round(g[i] * 255)} ${Math.round(b[i] * 255)})`;
      if (ref.text) k.color = rgb;
      else if (ref.tinted) k.backgroundColor = rgb;
      return k;
    });
  }
  return { box, gfx };
}

/**
 * Run clips on a drawn prefab. `elOf(node)` gives a node's box element (null when not drawn), `refOf(node)` what the
 * layout drew for it, `relay` lays it out again for the size curves a scale cannot draw (without it they are scaled).
 * Returns the animations (cancel them to stop).
 *   settled: the drawn pose is already the clip's end (a status's clip, ui/prefab/view.js enteredClips) — its laid-out
 *   frames are not held after the run, because they are the layout as it stood when the run began: held, they froze
 *   every box under a resized node (the Ursus band's boss bar stayed at the HP its trans_boss began with, #33), while
 *   the drawn layout goes on following the slider and the texts.
 * @param {{ clip: PClip|null|undefined, on: PNode|null, loop?: boolean, reverse?: boolean, delay?: number, rate?: number, settled?: boolean }[]} jobs  rate: playback speed
 * @param {(node: PNode) => HTMLElement|null} elOf @param {(node: PNode) => DrawnRef|null} refOf @param {Relay|null} [relay]
 * @returns {Animation[]}
 */
export function runClips(jobs, elOf, refOf, relay = null) {
  const out = [];
  for (const job of jobs) {
    const len = Number(job.clip?.len) || 0;
    if (!job.clip || !job.on || len <= 0) continue;
    const { frames, tracks } = sampleClip(job.clip, job.on);
    const timing = {
      duration: (len * 1000) / Math.max(0.1, Number(job.rate) || 1),
      iterations: job.loop ? Infinity : 1,
      direction: /** @type {PlaybackDirection} */ (job.reverse ? 'reverse' : 'normal'),
      fill: /** @type {FillMode} */ (job.loop ? 'none' : 'both'),
      delay: job.delay || 0,
      easing: 'linear',
    };
    const relaid = relay ? relaidNodes(job.clip, job.on) : new Set();
    if (relay && relaid.size) {
      const laidTiming = job.settled && !job.loop ? { ...timing, fill: /** @type {FillMode} */ ('backwards') } : timing;
      for (const [node, kf] of layoutKeyframes(job.clip, job.on, relaid, relay)) {
        const el = elOf(node);
        try {
          if (el && typeof el.animate === 'function') out.push(el.animate(kf, laidTiming));
        } catch { /* an element gone mid-run */ }
      }
    }
    for (const [node, all] of tracks) {
      const el = elOf(node);
      const ref = refOf(node);
      if (!el || !ref) continue;
      // a laid-out size is not also a scale
      const tr = relaid.has(node) ? Object.fromEntries(Object.entries(all).filter(([p]) => p !== 'sw' && p !== 'sh')) : all;
      const kf = nodeKeyframes(tr, frames, ref);
      try {
        if (kf.box && typeof el.animate === 'function') out.push(el.animate(kf.box, timing));
        const g = kf.gfx ? el.querySelector(':scope > .pf__g') : null;
        if (g && typeof g.animate === 'function') out.push(g.animate(kf.gfx, timing));
      } catch { /* an element gone mid-run */ }
    }
  }
  return out;
}
