// server/http/websocket.js — the real-time side of the server:
//
//   * session wiring: SessionRegistry (reconnect tokens) → Lobby (rooms, server/lobby.js) → Network (the socket
//     protocol, server/net.js), built from the startServer() options: each module takes the keys of its own defaults
//     table (NET_DEFAULTS; LOBBY_DEFAULTS and QUEUE_DEFAULTS), an absent one keeps the default;
//   * WebSocket (ws) at /ws, maxPayload 64 KB, no per-message deflate → Network.handleConnection. Refused at the
//     upgrade: any other path 404; per-network socket limit for internet clients (maxConnectionsPerAddr, see net.js
//     clientAddress; local/LAN peers are exempt) 429; server full (maxConnections) or shutting down 503. A 429 / 503
//     refusal is logged (`[ws] refused …`), at most one line per 10 s with the count of the ones it held back.

import { WebSocketServer } from 'ws';
import { Network, SessionRegistry, NET_DEFAULTS, clientAddress } from '../net.js';
import { Lobby, LOBBY_DEFAULTS } from '../lobby.js';
import { QUEUE_DEFAULTS } from '../matchmaking.js';
import { splitUrl } from './common.js';
import { parseTrustProxy } from './config.js';

/** Inbound WebSocket frame limit (DESIGN §8). */
export const WS_MAX_PAYLOAD = 64 * 1024;

const NET_OPTION_KEYS = Object.keys(NET_DEFAULTS);
// `seasons` / `features` have no default value of their own: absent, the lobby reads SP_SEASONS / SP_FEATURES
const LOBBY_OPTION_KEYS = [...Object.keys({ ...LOBBY_DEFAULTS, ...QUEUE_DEFAULTS }), 'seasons', 'features'];

/** The startServer() options of these keys that are set. @param {Record<string, unknown>} opts @param {readonly string[]} keys */
const pick = (opts, keys) => Object.fromEntries(keys.filter((k) => opts[k] != null).map((k) => [k, opts[k]]));

/** net.js options out of the startServer() options; `trustProxy` falls back to TRUST_PROXY. @param {Record<string, unknown>} opts */
export function netOptionsFrom(opts) {
  return /** @type {Partial<typeof NET_DEFAULTS>} */ ({ trustProxy: parseTrustProxy(process.env.TRUST_PROXY), ...pick(opts, NET_OPTION_KEYS) });
}

/** lobby.js Lobby options (its queue's included) out of the startServer() options. @param {Record<string, unknown>} opts */
export function lobbyOptionsFrom(opts) {
  return /** @type {Partial<import('../lobby.js').LobbyOptions>} */ (pick(opts, LOBBY_OPTION_KEYS));
}

/**
 * The session stack of one server.
 * @param {{ MatchClass?: new (opts: import('../match/Match.js').MatchOpts) => import('../match/Match.js').Match, seedFn?: () => number, [option: string]: unknown }} opts startServer() options
 * @param {{ dataOf: (o?: { season?: string }) => object, log: { info: Function, warn: Function, error: Function, debug?: Function } }} deps the game data the lobby's matches use (of
 *   the default season, or of `season` — server/data.js seasonData), the logger
 * @returns {{ registry: SessionRegistry, lobby: Lobby, network: Network }}
 */
export function createSessionStack(opts, { dataOf, log }) {
  const netOptions = netOptionsFrom(opts);
  const registry = new SessionRegistry({ reconnectWindowMs: netOptions.reconnectWindowMs, maxSessions: netOptions.maxSessions });
  const lobbyOptions = lobbyOptionsFrom(opts);
  const lobby = new Lobby({ registry, log, MatchClass: opts.MatchClass, getData: dataOf, seedFn: opts.seedFn, options: lobbyOptions });
  const network = new Network({ registry, handler: lobby, log, options: netOptions });
  return { registry, lobby, network };
}

/**
 * Serve the WebSocket endpoint /ws on `server` (its 'upgrade' event).
 * @param {import('node:http').Server} server
 * @param {{ network: Network, log: { info: Function, warn: Function, error: Function, debug?: Function } }} deps
 * @returns {WebSocketServer}
 */
export function attachWebSocket(server, { network, log }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: WS_MAX_PAYLOAD, perMessageDeflate: false, clientTracking: false });
  wss.on('connection', (ws, req) => network.handleConnection(ws, req));
  wss.on('error', (e) => log.error('[ws] server error', e));
  // a refusal loop must not flood the log (header)
  const refusals = { at: -Infinity, held: 0 };
  const refusedLog = (/** @type {string} */ why, /** @type {import('node:http').IncomingMessage} */ req) => {
    const now = Date.now();
    if (now - refusals.at < 10_000) { refusals.held++; return; }
    const more = refusals.held ? ` (+${refusals.held} held back)` : '';
    refusals.at = now;
    refusals.held = 0;
    log.warn(`[ws] refused (${why}) ${clientAddress(req, network.opts.trustProxy).ip}${more}`);
  };

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {});
    const parts = splitUrl(req.url || '/');
    const reject = (/** @type {number} */ status, /** @type {string} */ text) => {
      try { socket.end(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); } catch { socket.destroy(); }
    };
    if (!parts || parts.rawPath !== '/ws') { reject(404, 'Not Found'); return; }
    const refused = network.admission(req);
    if (refused) refusedLog(refused, req);
    if (refused === 'per-address') { reject(429, 'Too Many Requests'); return; }
    if (refused) { reject(503, 'Service Unavailable'); return; }
    try {
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    } catch (e) {
      log.error('[ws] upgrade failed', e);
      socket.destroy();
    }
  });
  return wss;
}
