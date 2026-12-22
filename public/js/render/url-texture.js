// render/url-texture.js — PIXI textures of an image address: the one way the field makes them.
//
// `PIXI.Texture.from(url)` starts the image's load itself and nobody holds the promise: an image that does not arrive (the
// server gone, a dropped connection, a missing file) was an unhandled rejection per image, shown to the player as
// 「发生意外错误」 (main.js), and PIXI kept the empty texture under its address for the rest of the page. Here the failure is
// taken (every caller already draws without the art while it is not there) and the address is forgotten, so the next ask
// loads it again. `PIXI.Texture.from(canvas)` loads nothing and stays as it is; eslint.config.js refuses the address form
// elsewhere under public/js.

/** A failed image is asked for again after this long, twice as long after each further failure (ms). */
export const RETRY_MS = 5000;

/**
 * The texture of the image at `url`: not `valid` until it has loaded, null when PIXI cannot make one.
 * @param {typeof PIXI} P @param {string} url @param {() => void} [onFail] the image did not load
 * @returns {PIXI.Texture | null}
 */
export function urlTexture(P, url, onFail) {
  let tex = null;
  try { tex = P.Texture.from(url); } catch { return null; }
  if (tex?.baseTexture && !tex.baseTexture.valid) {
    // the promise of the load already under way (PIXI's ImageResource keeps it), not a second load
    tex.baseTexture.resource?.load?.()?.catch?.(() => {
      if (P.utils?.TextureCache?.[url] === tex) {
        P.Texture.removeFromCache(url);
        P.BaseTexture.removeFromCache(url);
      }
      onFail?.();
    });
  }
  return tex;
}

/** @typedef {{ tex: PIXI.Texture | null, fails: number, again: number }} Asked `again`: when a failed image may be asked for again */
/** @type {Map<string, Asked>} */
const asked = new Map();
const nowMs = () => (globalThis.performance?.now?.() ?? Date.now());

/**
 * The loaded texture of `url` (asked for once per page, again after a failure), or null while it is not there. Cheap
 * enough to ask per frame.
 * @param {typeof PIXI} P @param {string | null | undefined} url @returns {PIXI.Texture | null}
 */
export function loadedTexture(P, url) {
  if (!url) return null;
  let e = asked.get(url);
  if (!e) asked.set(url, e = { tex: null, fails: 0, again: 0 });
  if (!e.tex && nowMs() >= e.again) {
    const it = e;
    const fail = () => { it.tex = null; it.again = nowMs() + RETRY_MS * 2 ** it.fails++; };
    it.tex = urlTexture(P, url, fail);
    if (!it.tex) fail();
  }
  return e.tex?.baseTexture?.valid ? e.tex : null;
}

/** Whether the image at `url` has failed to load and has not arrived since. @param {string} url */
export const textureFailed = (url) => { const e = asked.get(url); return !!e && e.fails > 0 && !e.tex?.baseTexture?.valid; };
