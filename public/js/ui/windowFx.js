// The parts of the battle windows (ui/phaseArt.js, ui/battleArt.js) that the official prefab draws with a material's own shader or
// a particle system, where a CSS rule cannot: the lights that run over the leader's icon, the ring that bursts from it, the
// flowing plate of the full clear, the glow and the gold pixels of the round start's funds, the boss openings' rings, their mark that
// burns in and the light that runs down the players' blood lines (docs/rules/ui.md 「공식 창이 뜨고 닫히는 모습」).
// Which part is which node, its colours, curves and material values: ui/windowFxData.js, generated from the client by
// tools/local-extract/window_clips.py (its FX and PARTICLES tables) — a new part is a row there and a <WindowFx id=…> here.
//
//   WindowFx({ id, style, className })        one part as a canvas: the caller places it (and css/window-clips.css moves it); its
//                                             pixels are the material's (ui/uiMaterial.js) at the window's clip time
//   WindowParticles({ id, at, style })        one particle system (ui/prefab/particles.js), started `at` ms in
//   windowFxPicture(id)                       { part, mat } — what a part draws (the tests)
//   fxPartAt(part, t)                         its vertex colour and moved material values at clip time t
//
// The clock is the window's own CSS animation (its currentTime), so a part keeps step with the CSS parts beside it, holds when
// they are held, and with no animation (reduced motion) shows the window's still pose. A part whose picture CSS shows too
// (`css` in the data: the full clear's icons and plate light) gets the class `is-fx` on its parent once it is drawn; without WebGL
// or the local pictures the CSS picture stays and the lights are left out.
//
// Cost (these windows open over a running battle): one small WebGL renderer for the page, made by the first part; a part draws
// one quad and copies it to its own canvas only while its alpha is above 0 and something in it changed, at most 1.5 pixels a
// CSS pixel; nothing runs once every part has settled or gone.
import { useLayoutEffect, useMemo, useRef } from '../../vendor/hooks.module.js';
import { html } from './components.js';
import { data, localAsset } from '../data.js';
import { ensurePixi } from '../render/app/pixi.js';
import { evalCurve } from './clipFilm.js';
import { reducedMotion } from './device.js';
import { graphicMaterial, materialTextures, uiLayer } from './uiMaterial.js';
import { particleHolder, ParticleHolder } from './prefab/particles.js';
import { WINDOW_FX } from './windowFxData.js';
/** @import { CurveKey } from './clipFilm.js' */
/** @import { FilmLike } from './fxCommon.js' */
/** @import { UiLayer, UiMat } from './uiMaterial.js' */
/** @import { PsSystem } from './prefab/particles.js' */

/**
 * @typedef {{ mat: string, color: number[], tex?: string, slice?: number[], group?: number, len: number, still: number, span?: number[], css?: number,
 *   zoom?: number, curves: Record<string, CurveKey[]> }} WindowFxPart  color: the graphic's own; group: its CanvasGroup's alpha; tex: its picture;
 *   slice: a picture sliced in width (ui/uiMaterial.js);
 *   still: the shown pose's time; span: when its alpha is above 0 (s); css: CSS moves its alpha; zoom: the most CSS scales it up;
 *   curves: `r` `g` `b` `a` and the material values a clip moves
 * @typedef {{ materials: NonNullable<FilmLike['materials']>, sprites: Record<string, Record<string, unknown>>, parts: Record<string, WindowFxPart>,
 *   particles: Record<string, { scale: number[], pos: number[], fx: PsSystem }> }} WindowFxData
 */

/** The local extraction folders of the textures (tools/local-extract/extract.py JOBS). */
const FOLDERS = ['ui/battlefx', 'ui/battle', 'ui/fxcommon'];
/** @param {string} name */
const textureUrl = (name) => FOLDERS.map((g) => localAsset(g, name)).find(Boolean) || null;

/** What a part draws, or null for a material the page cannot. @param {string} id @returns {{ part: WindowFxPart, mat: UiMat } | null} */
export function windowFxPicture(id) {
  const part = WINDOW_FX.parts[id];
  const film = /** @type {FilmLike} */ (/** @type {unknown} */ (WINDOW_FX));
  const mat = part ? graphicMaterial(film, { color: part.color, sprite: part.tex || null, mat: part.mat, slice: part.slice }) : null;
  return mat ? { part, mat } : null;
}

const RGBA = ['r', 'g', 'b', 'a'];
/**
 * A part's vertex colour (written into `vc`; 8 bits a channel, as the client's mesh holds it: a dissolve's threshold is read from
 * it) and material values at clip time t.
 * @param {WindowFxPart} part @param {number} t seconds @param {number[]} [vc]
 * @returns {{ vc: number[], values: [string, number][] }}
 */
export function fxPartAt(part, t, vc = [0, 0, 0, 0]) {
  for (let i = 0; i < 4; i++) { const k = part.curves[RGBA[i]]; vc[i] = Math.round(255 * Math.min(1, Math.max(0, k ? evalCurve(k, t) : part.color[i]))) / 255; }
  vc[3] *= part.group ?? 1;
  return { vc, values: Object.entries(part.curves).filter(([k]) => k.length > 1).map(([k, keys]) => [k, evalCurve(keys, t)]) };
}

/** The page's renderer for the parts (null: no WebGL), made once. @type {Promise<{ P: any, r: any } | null> | null} any: PIXI and its Renderer, classic-script globals */
let gpu = null;
const renderer = () => (gpu ??= ensurePixi().then((P) => ({ P, r: new P.Renderer({ width: 2, height: 2, backgroundAlpha: 0, antialias: false, resolution: 1 }) }))
  .catch((err) => { console.warn('[window-fx]', err); return null; }));

/** The decoded textures by name. @type {Map<string, Promise<HTMLImageElement | null>>} */
const pictures = new Map();
/** @param {string} name */
function picture(name) {
  let p = pictures.get(name);
  if (!p) {
    const url = textureUrl(name);
    if (!url) return Promise.resolve(null); // not remembered: the local art may come later
    const img = new Image();
    img.src = url;
    p = img.decode().then(() => img, () => { pictures.delete(name); return null; });
    pictures.set(name, p);
  }
  return p;
}

/**
 * A part on the page: `clock` its window's animation (null: the still pose), `last` what its canvas shows ('' nothing).
 * @typedef {{ part: WindowFxPart, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, layer: UiLayer, clock: Animation | null, last: string,
 *   end: number, vc: number[] }} Live
 */
/** @type {Set<Live>} */
const live = new Set();
let raf = 0;

/** @param {{ r: any }} g any: a PIXI.Renderer @param {Live} l @returns {boolean} false: nothing more to draw */
function draw({ r }, l) {
  const ms = l.clock ? l.clock.currentTime : l.part.still * 1000;
  if (ms == null) return false; // the window's clip is gone (it plays its out clip now)
  const t = Number(ms) / 1000;
  const [from, to] = l.part.span || [0, Infinity];
  const { vc, values } = fxPartAt(l.part, t, l.vc);
  const shown = t >= from && t <= to && vc[3] > 0.002;
  const key = shown ? `${vc.map((v) => v.toFixed(3)).join()}|${values.map((v) => v[1].toFixed(4)).join()}${l.layer.moves ? `|${t}` : ''}` : '';
  if (key !== l.last) {
    l.last = key;
    const { width: w, height: h } = l.canvas;
    l.ctx.clearRect(0, 0, w, h);
    if (shown) {
      if (r.width < w || r.height < h) r.resize(Math.max(r.width, w), Math.max(r.height, h));
      for (const [k, v] of values) l.layer.value?.(k, v);
      l.layer.set([w, 0, 0, h, 0, 0], vc, t, null, w, h);
      r.render(l.layer.mesh, { clear: true });
      l.ctx.drawImage(r.view, 0, 0, w, h, 0, 0, w, h);
      if (l.part.css) l.canvas.parentElement?.classList.add('is-fx');
    }
  }
  return !!l.clock && t < (l.layer.moves ? to : Math.min(to, l.end)) && l.clock.playState !== 'finished';
}

/** @param {{ r: any }} g any: a PIXI.Renderer */
function tick(g) {
  raf = 0;
  for (const l of live) if (!draw(g, l)) live.delete(l);
  if (live.size) raf = requestAnimationFrame(() => tick(g));
}

/**
 * One part of a window drawn with its official material (header).
 * @param {{ id: string, style?: string, className?: string }} props  id: a key of WINDOW_FX.parts
 */
export function WindowFx({ id, style = '', className = '' }) {
  const ref = useRef(/** @type {HTMLCanvasElement | null} */ (null));
  const pic = useMemo(() => windowFxPicture(id), [id]);
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas || !pic || !data.get('local')) return undefined;
    let gone = false;
    /** @type {Live | null} */
    let mine = null;
    const k = Math.min(1.5, globalThis.devicePixelRatio || 1) * (pic.part.zoom || 1);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * k));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * k));
    const clock = canvas.closest('.parb, .bart')?.getAnimations?.()[0] || null;
    const names = materialTextures(pic.mat);
    Promise.all([renderer(), ...names.map(picture)]).then(([g, ...imgs]) => {
      if (gone || !g || imgs.some((x) => !x)) return;
      const ctx = canvas.getContext('2d');
      const layer = uiLayer(g.P, pic.mat, (n) => /** @type {HTMLImageElement} */ (imgs[names.indexOf(n)]), true);
      if (!ctx || !layer) return;
      const end = Math.max(0, ...Object.values(pic.part.curves).map((c) => c[c.length - 1][0]));
      mine = { part: pic.part, canvas, ctx, layer, clock, last: '', end, vc: [0, 0, 0, 0] };
      live.add(mine);
      raf ||= requestAnimationFrame(() => tick(g));
    }).catch((err) => console.warn('[window-fx]', id, err));
    return () => { gone = true; if (mine) { live.delete(mine); mine.layer.mesh.destroy(); } };
  }, [pic]);
  if (!pic) return null;
  return html`<canvas class=${['wfx', pic.mat.add && 'is-add', className].filter(Boolean).join(' ')} ref=${ref} style=${style} aria-hidden="true"></canvas>`;
}

/**
 * One particle system of a window, its emitter at the middle of the box `style` places.
 * @param {{ id: string, at?: number, style?: string }} props  id: a key of WINDOW_FX.particles; at: ms before it starts
 */
export function WindowParticles({ id, at = 0, style = '' }) {
  const local = data.get('local');
  const fx = useMemo(() => {
    const p = WINDOW_FX.particles[id];
    const tex = p?.fx.render?.mat?.tex;
    if (!p || !local || !tex || !textureUrl(tex)) return null;
    return particleHolder({ texture: (n) => textureUrl(n) || '' }, { uiParticle: {}, rect: { sizeDelta: [0, 0] }, children: [{ name: id, fx: p.fx, scale: p.scale, pos: p.pos }] },
      { len: (n) => `calc(var(--pu) * ${Number(n.toFixed(3))})` });
  }, [id, local]);
  if (!fx?.layers.length) return null;
  return html`<${ParticleHolder} fx=${fx} at=${at} still=${reducedMotion()} className="wfx-ps" style=${style} />`;
}
