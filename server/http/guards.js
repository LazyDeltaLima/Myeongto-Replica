// server/http/guards.js — what the HTTP layer checks of a request before answering it: the debug page on a server that
// does not serve it, and a /healthz that came through the reverse proxy. server/local-patch.js re-exports both.

// ---- debug page (/debug.html) ----------------------------------------------------------------------------------

/** The effect / sound debug page and its scripts (public/debug.html, js/debug.js, js/debug/*: the sandbag arena;
 *  /fxlab.html redirects to it). */
const DEBUG_PATHS = new Set(['/debug.html', '/fxlab.html', '/js/debug.js']);
const DEBUG_DIR = '/js/debug/';
/**
 * Whether a static request is the debug page on a server that does not serve it: only `SP_DEBUG_PAGE=1`
 * serves it; deployed servers answer 404.
 * @param {string} decodedPath
 */
export function debugPageHidden(decodedPath, env = process.env) {
  const p = String(decodedPath).toLowerCase();
  return (DEBUG_PATHS.has(p) || p.startsWith(DEBUG_DIR)) && env.SP_DEBUG_PAGE !== '1';
}

// ---- /healthz through the reverse proxy ------------------------------------------------------------------------

/**
 * Whether a request came through a reverse proxy (it adds X-Forwarded-For). Such a /healthz answer keeps only what the
 * page needs (`build` for public/js/ui/buildGuard.js) and leaves the player / room counters to checks made from inside
 * the container (Dockerfile HEALTHCHECK, the deploy script).
 */
export const proxiedRequest = (/** @type {import('node:http').IncomingMessage | null | undefined} */ req) => !!(req && req.headers && req.headers['x-forwarded-for']);
