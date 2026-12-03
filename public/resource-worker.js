// Resource service worker (local patch): answers game art requests from the resource database (IndexedDB `sp-res`,
// public/js/resource-entries.js DB_NAME — the files and their hashes, written by the page and by this worker), and fetches
// what is not there yet on demand — upstream art from jsDelivr / GitHub raw rather than from this server — so the
// server's upload carries little of the art, and a picture seen once never pops in late again (no round trip, no revalidation).
//
// The list is /assets/browser-resources.json (tools/build-browser-resources.mjs): { p, s, h, u? } per file. A request
// for a listed file that is not cached is fetched from its sources — jsDelivr, then GitHub raw for upstream art (`u`),
// then this server — and kept (and answered) only when its size and SHA-256 match the list; a file that no source
// delivers intact is answered by this server as before, uncached. Every player gets this, with or without the
// pre-download consent (public/js/resources.js, which also downloads the rest of the list in the background after it).
// A stored file carries its hash (`h`, and the same in the hashes store the page's reconcile reads), and this worker
// answers from the store only when that hash is the listed one: after a deploy changed a file, the old copy is fetched
// again instead of served until the page's cleanup deletes it (2026-10-28). A page load revalidates the list first.
//
// Only same-origin GET /assets/…, /img/emotes/… and /media/… (extension-less audio, shared/media.js) are looked at;
// Range requests, query strings and file types outside SERVED go to the server untouched (no respondWith) — so the
// page's own download of this server's files (resources.js PAST_WORKER) and of their bundles (`.pack`) passes by, and
// each file is hashed and stored once, by the page. An unlisted file of a served type is fetched from the server here.
// A page's `sp-res-stats` message (with a port) is answered with the counts of this worker's answers (resources.js
// askWorker, for the report: what a field's first load shared the cache and the network with).
// Defence in depth (security review 2026-10-04): page loads (navigations) are never answered from the cache, only the
// asset file types below are, and every cached answer carries nosniff and a sandboxing CSP — so even a planted cache
// entry could never run as a page of this origin.
// Not the Cache Storage any more (2026-11-26): code a filter puts in front of this script (an ad blocker's) can delete
// every cache of the site, and did on each of its restarts. A file not in the database is looked up in the caches of the
// versions before (the shards sp-res-0…f by OLD_SHARDS, then the single cache sp-res), which the page moves into the
// database and then deletes. Where the worker cannot open the database (a browser that gives a service worker woken in
// the background no indexedDB), it answers from those caches or the network and stores nothing.
// Classic script (no import): module service workers are not available everywhere yet. Path / source / schema / shard
// rules are kept in sync with public/js/resource-entries.js (validEntry, sourcesOf, upgradeResourceDb, oldShardOf;
// test/local-patch.test.js and test/resource-store.test.js compare them).

const DB_NAME = 'sp-res';
const DB_VERSION = 1;
const FILES_STORE = 'files';
const HASHES_STORE = 'hashes';
const META_STORE = 'meta';
function upgradeResourceDb(db) {
  for (const name of [FILES_STORE, HASHES_STORE, META_STORE]) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
}
const OLD_SHARDS = 16;
const OLD_SINGLE_CACHE = 'sp-res';
function oldShardOf(p) {
  let h = 0x811c9dc5;
  for (let i = 0; i < p.length; i++) h = Math.imul(h ^ p.charCodeAt(i), 0x01000193);
  return (h >>> 0) % OLD_SHARDS;
}
const oldCacheOf = (p) => `sp-res-${oldShardOf(p).toString(16)}`;
const INDEX = '/assets/browser-resources.json';
const INDEX_TTL_MS = 5 * 60e3;    // revalidate the list this often (a cheap 304 when unchanged)
const TIMEOUT_MS = 30000;
// keep in sync with shared/media.js AUDIO_EXTS (the order the server tries them)
const AUDIO_EXTS = ['.mp3', '.m4a', '.aac', '.ogg', '.oga', '.opus', '.wav'];
// the file types the game's art, models and audio use (never html / svg / xml / js)
const SERVED = /\.(png|webp|jpe?g|gif|atlas|skel|json|obj|mp3|m4a|aac|ogg|oga|opus|wav)$/i;
const SAFE_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'" };
const PATH_RE = /^\/(assets|img\/emotes)\/[^?#%\\]+$/;
const RAW_RE = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/;
const JSDELIVR_RE = /^https:\/\/cdn\.jsdelivr\.net\/gh\//;
// keep in sync with public/js/resource-entries.js PRTS_AUDIO (the audio's second source)
const PRTS_AUDIO_RE = /^https:\/\/torappu\.prts\.wiki\/assets\/audio\/[^?#\\]+\.mp3$/;
const TYPES = { png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', json: 'application/json',
  atlas: 'text/plain', mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac' };
const typeOf = (p) => TYPES[p.slice(p.lastIndexOf('.') + 1).toLowerCase()] || 'application/octet-stream';

/** A stored file ({ h, t, b } of the database, or an old cache's response), answered with the safety headers. */
function safe(hit) {
  const headers = new Headers(hit.res ? hit.res.headers : { 'Content-Type': hit.t, 'Content-Length': String(hit.b.byteLength) });
  for (const [k, v] of Object.entries(SAFE_HEADERS)) headers.set(k, v);
  return new Response(hit.res ? hit.res.body : hit.b, { status: 200, headers });
}

// ---- the database ---------------------------------------------------------------------------------------------------

let dbOpening = null;   // Promise<IDBDatabase>, dropped when the connection closes (the page deleted the database) or failed
let dbState = 'unopened'; // for the page's report (sp-res-stats): 'open', or the last error opening it
function openDb() {
  if (!dbOpening) {
    dbOpening = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => upgradeResourceDb(req.result);
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => { db.close(); dbOpening = null; };
        db.onclose = () => { dbOpening = null; };
        dbState = 'open';
        resolve(db);
      };
      req.onerror = () => reject(req.error);
    }).catch((err) => { dbOpening = null; dbState = String(err?.name || err); throw err; });
  }
  return dbOpening;
}

/** A stored file { h, t, b } by its path, or null (none, or no database). */
async function stored(path) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const req = db.transaction(FILES_STORE, 'readonly').objectStore(FILES_STORE).get(path);
      req.onsuccess = () => resolve(req.result && typeof req.result.h === 'string' ? req.result : null);
      req.onerror = () => reject(req.error);
    });
  } catch { return null; }
}

/** Store a file with its hash, in one transaction (as the page's resource-db.js putFiles). */
async function store(path, h, t, b) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction([FILES_STORE, HASHES_STORE], 'readwrite', { durability: 'relaxed' });
    tx.objectStore(FILES_STORE).put({ h, t, b }, path);
    tx.objectStore(HASHES_STORE).put(h, path);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// the waiting room's call (public/js/ui/roomNudge.js shows it through this worker): a click brings the page back — the
// open tab of this site when there is one, else a new one
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const page = list.find((c) => 'focus' in c);
    if (page) return page.focus();
    return self.clients.openWindow ? self.clients.openWindow('/') : undefined;
  })());
});

// the database first, then the old caches while the page moves them: { h, t, b } or { h, res }, or null. caches.match
// with cacheName never creates the cache (caches.open would recreate it after the page dropped it)
async function lookup(path) {
  const key = decode(path);
  const hit = await stored(key);
  if (hit) return hit;
  if (typeof caches === 'undefined') return null;
  for (const cacheName of [oldCacheOf(key), OLD_SINGLE_CACHE]) {
    try {
      const res = await caches.match(path, { cacheName });
      if (res) return { h: res.headers.get('X-SP-Hash'), res };
    } catch { /* none */ }
  }
  return null;
}

// answers since the worker started: from the cache / a cached copy of another hash / fetched from the sources (and bytes)
// / left to the server
const stats = { hit: 0, stale: 0, fetched: 0, bytes: 0, server: 0, unstored: 0 };
self.addEventListener('message', (event) => {
  if (event.data?.t === 'sp-res-stats' && event.ports?.[0]) event.ports[0].postMessage({ ...stats, inflight: inflight.size, db: dbState });
});

// ---- the list ------------------------------------------------------------------------------------------------------

let index = null;        // Map path → { p, s, h, u? }, or null while unknown / when the server has none
let indexAt = 0;
let indexTag = null;     // the list's ETag: a revalidation that answers the same list is not parsed again
let indexLoading = null;
let indexCheck = null;   // a page load's revalidation, which cached answers wait for

function sourcesOf(f) {
  if (typeof f.u !== 'string') return [f.p];
  if (JSDELIVR_RE.test(f.u) || PRTS_AUDIO_RE.test(f.u)) return [f.u, f.p];
  const m = RAW_RE.exec(f.u);
  if (!m) return [f.p];
  const [, owner, repo, branch, path] = m;
  const mirror = owner === 'ArknightsAssets' && branch === 'voice' ? null : `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${path}`;
  return [mirror, f.u, f.p].filter(Boolean);
}
const validEntry = (f) => !!f && typeof f.p === 'string' && PATH_RE.test(f.p) && !f.p.split('/').some((x) => x === '.' || x === '..')
  && Number.isInteger(f.s) && f.s >= 0 && typeof f.h === 'string' && /^[0-9a-f]{64}$/.test(f.h);

async function loadIndex() {
  try {
    const res = await fetch(INDEX, { cache: 'no-cache', signal: AbortSignal.timeout(10000) });
    if (res.status === 404) { index = null; indexTag = null; indexAt = Date.now(); return; }
    if (!res.ok) return;
    const tag = res.headers.get('ETag');
    if (!(index && tag && tag === indexTag)) {
      const j = await res.json();
      if (!j || !Array.isArray(j.files)) return;
      index = new Map(j.files.filter(validEntry).map((f) => [f.p, f]));
      indexTag = tag;
    }
    indexAt = Date.now();
  } catch { /* offline: keep the last list */ }
}
const refreshIndex = () => (indexLoading ||= loadIndex().finally(() => { indexLoading = null; }));
async function getIndex() {
  if (!indexAt) await refreshIndex();   // the first request waits for the list; later ones use the last one meanwhile
  else if (Date.now() - indexAt > INDEX_TTL_MS) refreshIndex();
  if (indexCheck) await indexCheck;
  return index;
}

// ---- on-demand fetch ----------------------------------------------------------------------------------------------

async function sha256(buf) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  let s = '';
  for (const b of d) s += b.toString(16).padStart(2, '0');
  return s;
}

/** Fetch one listed file from its sources, keep it when intact; null when no source delivered it intact. */
async function fetchListed(f) {
  for (const url of sourcesOf(f)) {
    try {
      const external = !url.startsWith('/');
      const res = await fetch(url, { cache: 'no-store', ...(external ? { mode: 'cors', credentials: 'omit' } : {}), signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      if (buf.byteLength !== f.s || (await sha256(buf)) !== f.h) continue;
      const headers = { 'Content-Type': typeOf(f.p), 'Content-Length': String(buf.byteLength) };
      try { await store(f.p, f.h, headers['Content-Type'], buf); } catch (err) { stats.unstored++; dbState = `store: ${err?.name || err}`; } // answered anyway
      stats.fetched++;
      stats.bytes += buf.byteLength;
      return new Response(buf, { status: 200, headers });
    } catch { /* next source */ }
  }
  return null;
}

const inflight = new Map();   // path → Promise<Response|null>: one fetch per file however many requests ask for it

async function fromListed(f) {
  let p = inflight.get(f.p);
  if (!p) { p = fetchListed(f).finally(() => inflight.delete(f.p)); inflight.set(f.p, p); }
  const res = await p;
  return res ? safe({ res: res.clone() }) : null;
}

const decode = (p) => { try { return decodeURIComponent(p); } catch { return p; } };

/** The cache keys a request path may be answered from: none for a file type the worker never serves (a `.pack`). */
const candidatesOf = (path) => (path.startsWith('/media/')
  ? AUDIO_EXTS.map((ext) => '/assets/audio/' + path.slice('/media/'.length) + ext)
  : SERVED.test(path) ? [path] : []);

async function answer(request, candidates) {
  const list = await getIndex();
  let staleHit = false;
  for (const c of candidates) {
    const hit = await lookup(c);
    if (!hit) continue;
    // without a list (offline, none on the server) what is cached is served; with one, only the listed version
    const f = list && list.get(decode(c));
    if (!list || (f && hit.h === f.h)) { stats.hit++; return safe(hit); }
    staleHit = true;
  }
  if (staleHit) stats.stale++;
  const f = list && candidates.map((c) => list.get(decode(c))).find(Boolean);
  if (f) { const res = await fromListed(f); if (res) return res; }
  stats.server++;
  return fetch(request);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // a page load (often the reload after a deploy) revalidates the list before the cache answers that page: the worker
  // outlives the reload, and a list up to INDEX_TTL_MS old would still name the old files as current
  if (req.mode === 'navigate' && indexAt) {
    indexCheck ||= refreshIndex().finally(() => { indexCheck = null; });
    return;
  }
  if (req.method !== 'GET' || req.headers.has('range') || req.mode === 'navigate' || req.destination === 'document') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.search) return;
  const path = url.pathname;
  if (path === INDEX || !(path.startsWith('/assets/') || path.startsWith('/media/') || path.startsWith('/img/emotes/'))) return;
  // a file type the cache never answers goes to the network untouched, not through respondWith(fetch(req)): the page's
  // resource bundles (/assets/bundles/*.pack, read by resources.js readBundle) took that detour before (2026-11-17)
  const candidates = candidatesOf(path);
  if (!candidates.length) return;
  event.respondWith(answer(req, candidates).catch(() => fetch(req)));
});
