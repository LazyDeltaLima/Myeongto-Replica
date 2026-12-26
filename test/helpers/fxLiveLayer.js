// test/helpers/fxLiveLayer.js — the effect layer that really loads and plays (createFxLayer without `dry`) in node, on a
// stage that draws nothing (fxStage.js). For loads that end late or fail, and the layer taken down and made again. The files
// are the test's own (`files`: url → JSON); `net` decides each fetch first (a status to answer with, an Error to throw, a
// promise to wait for). The extracted effects themselves, played: fxDryLayer.js withPlayingLayer.
//
// One index and one modes.json per process: the layer module reads them once (loadIndex, loadModes).

import { createFxLayer } from '../../public/js/render/fxgame.js';
import { nullStage, stubImages } from './fxStage.js';

const settle = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** The network the layer needs, put on globalThis; returns the function that takes it off again. */
function page(files, net) {
  const fetch0 = globalThis.fetch, images = stubImages();
  globalThis.fetch = async (url) => {
    const u = String(url), a = await net(u);
    if (a instanceof Error) throw a;
    if (typeof a === 'number') return { ok: a < 400, status: a, json: async () => null };
    return files[u] ? { ok: true, status: 200, json: async () => structuredClone(files[u]) } : { ok: false, status: 404, json: async () => null };
  };
  return () => { globalThis.fetch = fetch0; images(); };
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
    layer = createFxLayer({ host: null, above: null, stage: nullStage(), quality: () => at.quality, trace: (p) => seen.push(p) });
    await settle(20);
    await run({ layer, seen, page: at, settle, live: () => layer.stats().live });
  } finally { try { layer?.destroy(); } finally { off(); } }
}
