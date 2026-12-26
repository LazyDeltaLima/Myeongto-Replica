// render/board3d/fetch.js — how the board art (load.js) and the official scenes (official.js) read a file of the local-art
// manifest: its address, and its contents revalidated with the server (null when it does not arrive).

/**
 * The address of a manifest entry through the asset store, null when it lists none.
 * @param {{ [k: string]: any }} assets the asset store of public/js/assets.js (any: as load.js AssetStore)
 * @returns {(group: string, name: string) => string | null}
 */
export const manifestUrl = (assets) => (group, name) => { const u = assets.localUrl(group, name); return typeof u === 'string' && u ? encodeURI(u) : null; };

/** @param {string} url */
export async function fetchJson(url) {
  try { const r = await fetch(url, { cache: 'no-cache' }); return r.ok ? await r.json() : null; } catch { return null; }
}
