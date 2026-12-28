// test/helpers/fxDryLayer.js — the real effect layer without a canvas (createFxLayer `dry`), fed the extracted index and bindings:
// a test sends it battle events and reads the prefabs it starts. `take()` gives them as 'name' or 'name@unit' and empties the list;
// `load` is the view's adaptive load level 0–3 (render/app.js); `unitDef` the unit's data record by its info (render/app.js), none by
// default; `trace()` gives the raw trace records (and empties the list as `take` does).
//
// A dry layer loads no prefab. withPlayingLayer is the same layer playing the extracted prefabs on a stage that draws nothing
// (fxStage.js): `frame(seconds)` runs its update() in 1/30 s steps, `loads()` waits for the files asked for, `shown()` gives
// the effects on the stage with their places — when one ends, stops or moves is read there, not in the source's wording.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFxLayer } from '../../public/js/render/fxgame.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { nullStage, stubImages } from './fxStage.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FX = path.join(ROOT, 'public/assets/local/fx');
export const NO_DATA = !existsSync(path.join(FX, 'modes.json')) && 'no extracted effects';
const json = (f) => JSON.parse(readFileSync(path.join(FX, f), 'utf8'));
const settle = () => new Promise((r) => setTimeout(r, 10));

const unit = (id, side, defId, x = 0, skillIndex = 0) => ({ id, x, y: 0, alive: true, info: { id, side, defId, skillIndex } });

export async function withLayer(run, { load = () => 0, unitDef = () => null } = {}) {
  const files = {
    '/assets/local/fx/index.json': json('index.json'),
    '/assets/local/fx/modes.json': json('modes.json'),
    '/assets/local/fx/plays.json': json('plays.json'),
    '/assets/local/fx/enemy-index.json': { bundles: {} },
    '/assets/local/fx/enemy-modes.json': { $fx: {} },
  };
  const fetch0 = globalThis.fetch;
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  try {
    const seen = [];
    const layer = createFxLayer({ host: null, above: null, quality: () => 'high', load, dry: true, unitDef, trace: (p) => seen.push(p) });
    await settle();
    const take = () => seen.splice(0).flatMap((p) => (p.names || []).map((n) => `${n}${p.at != null ? `@${p.at}` : ''}`));
    const trace = () => seen.splice(0);
    await run({ layer, unit, take, trace });
  } finally { globalThis.fetch = fetch0; }
}

/**
 * Run `run` with the layer playing the extracted effects: { layer, unit, stage, frame, loads, shown }.
 * @param {(o: any) => unknown} run
 * @param {{ load?: () => number, unitDef?: (info: any) => any, quality?: () => string, host?: any }} [o] `host`: the element whose document has the HUD
 */
export async function withPlayingLayer(run, { load = () => 0, unitDef = () => null, quality = () => 'high', host = null } = {}) {
  const fetch0 = globalThis.fetch, images = stubImages();
  let open = 0;
  globalThis.fetch = async (url) => {
    open++;
    try {
      const f = path.join(ROOT, 'public', decodeURIComponent(String(url)));
      if (!existsSync(f)) return { ok: false, status: 404, json: async () => null };
      const text = readFileSync(f, 'utf8');
      return { ok: true, status: 200, json: async () => JSON.parse(text) };
    } finally { setTimeout(() => { open--; }, 0); }   // (after what the answer asks for next)
  };
  const stage = nullStage();
  let layer = null;
  try {
    await Promise.all([import('../../public/vendor/three.module.js'), import('../../public/js/render/fxplayer.js'), import('../../public/js/render/fxsubmit.js')]);
    const loads = async () => { do { await settle(); } while (open); };
    layer = createFxLayer({ host, above: null, quality, load, unitDef, stage });
    await loads();
    const vp = { width: 1280, height: 720 }, cam = presetCamera('normal', vp);
    const frame = (s = 1 / 30) => { for (let n = Math.max(1, Math.round(s * 30)); n > 0; n--) layer.update(1 / 30, cam, vp); };
    await run({ layer, unit, stage, frame, loads, shown: stage.shown });
  } finally { try { layer?.destroy(); } finally { globalThis.fetch = fetch0; images(); } }
}
