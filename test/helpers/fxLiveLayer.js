// test/helpers/fxLiveLayer.js — the effect layer that really loads and plays (createFxLayer without `dry`) in node: a page
// stub with a WebGL context that answers every call and draws nothing. For what a dry layer cannot show, because it loads no
// prefab: loads that end late or fail, the layer taken down and made again. The files are the test's own (`files`: url →
// JSON); `net` decides each fetch first (a status to answer with, an Error to throw, a promise to wait for).
//
// One index and one modes.json per process: the layer module reads them once (loadIndex, loadModes).

import { createFxLayer } from '../../public/js/render/fxgame.js';

const settle = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** A WebGL 2 context whose calls do nothing: enough for three.js to build its renderer and compile. */
function deadGl(canvas) {
  const known = {
    canvas, drawingBufferWidth: 300, drawingBufferHeight: 150,
    getContextAttributes: () => ({ alpha: true, antialias: false }),
    getExtension: () => null,
    getSupportedExtensions: () => [],
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getParameter: (p) => (p === 'VERSION' ? 'WebGL 2.0' : p === 'SHADING_LANGUAGE_VERSION' ? 'WebGL GLSL ES 3.00' : p === 'SCISSOR_BOX' || p === 'VIEWPORT' ? [0, 0, 300, 150] : 16),
    getProgramParameter: (_, p) => (p === 'LINK_STATUS' ? true : 0),
    getShaderParameter: () => true,
    getProgramInfoLog: () => '', getShaderInfoLog: () => '',
    isContextLost: () => false, getError: () => 0,
  };
  // a constant reads as its own name, so getParameter can tell them apart
  return new Proxy(known, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' && /^[A-Z][A-Z0-9_]+$/.test(k) ? k : () => ({})) });
}

/** The page the layer needs, put on globalThis; returns the function that takes it off again. */
function page(files, net) {
  const canvas = () => {
    const c = { width: 300, height: 150, style: {}, setAttribute() {}, addEventListener() {}, removeEventListener() {}, remove() {}, getContext: () => (c.gl ||= deadGl(c)) };
    return c;
  };
  const set = {
    document: { createElement: canvas, createElementNS: (_, n) => (n === 'canvas' ? canvas() : { style: {}, addEventListener() {}, removeEventListener() {}, set src(_v) {} }) },
    Image: class { set src(_v) { this.width = 1; setTimeout(() => this.onload?.(), 0); } },
    fetch: async (url) => {
      const u = String(url), a = await net(u);
      if (a instanceof Error) throw a;
      if (typeof a === 'number') return { ok: a < 400, status: a, json: async () => null };
      return files[u] ? { ok: true, status: 200, json: async () => structuredClone(files[u]) } : { ok: false, status: 404, json: async () => null };
    },
  };
  const old = Object.keys(set).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  for (const [k, value] of Object.entries(set)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  return () => { for (const [k, d] of old) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; } };
}

/**
 * Run `run` with a playing layer over `files`: { layer, seen: its trace, page: { quality, net }, settle, live: the count of
 * live effects }. `page.quality` and `page.net` may be changed while it runs.
 */
export async function withLiveLayer(files, run) {
  const at = { quality: 'high', net: () => null };
  const off = page(files, (u) => at.net(u));
  const seen = [];
  let layer = null;
  try {
    layer = createFxLayer({ host: { insertBefore() {} }, above: { nextSibling: null }, quality: () => at.quality, trace: (p) => seen.push(p) });
    await settle(20);
    await run({ layer, seen, page: at, settle, live: () => layer.stats().live });
  } finally { try { layer?.destroy(); } finally { off(); } }
}
