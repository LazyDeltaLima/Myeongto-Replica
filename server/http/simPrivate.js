// server/http/simPrivate.js — the files of server/sim/ that browsers never get (DESIGN §14).
//
// server/sim/** is served read-only at /sim/ and runs in the browser, so it holds no Node API — except the Node-only entry
// points listed here, which the static server refuses (server/http/static.js `deny`) and only Node loads (simdata.js imports
// nodeData.js dynamically, under Node alone). One list for every place that needs it: the static server, the page's
// module-graph preload (server/http/preload.js), the import-boundary check (tools/check-imports.mjs: a Node API there is
// an allowed note, not a violation) and the browser-syntax test (test/client-static.test.js).

/** Lower-case file names, compared case-insensitively (the host may be Windows / macOS, where NODEDATA.JS opens nodeData.js). */
export const SIM_PRIVATE = Object.freeze(new Set(['nodedata.js']));

/** Whether a path or URL under server/sim/ (/sim/) names a Node-only file: its last segment, any case. @param {string} p */
export function isSimPrivate(p) {
  return SIM_PRIVATE.has(String(p).split('/').pop()?.toLowerCase() ?? '');
}
