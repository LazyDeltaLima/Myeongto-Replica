// The 卫戍协议 seasons (shared/seasons.js; maintainer decision 2026-10-24: a new season runs beside the current one, chosen
// per room, offered to players only once complete): the registry and its defaults, a season's data as the default's
// files with its own in their place (server/data.js seasonData, the /data/s/<id>/ URLs of http/static.js, the browser's
// data store), room.create `season` (refused unless the server offers it; room.state and the match get it), and the
// browser runner loading the sim again for another season, the content modules reading a battle's / prep ctx's own data,
// another season's prep registry, and the kit of another season's chess id; the offered seasons in a socket's first pong
// and the per-season 랜덤 매칭 queues (maintainer decision 2026-11-01). With one season nothing changes: room.state has no
// `season`, the pong no `seasons`.
import { test, describe, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { DEFAULT_SEASON, SEASONS, defineSeason, isSeasonId, seasonOf, seasonDataDir, seasonFeature, offeredSeasons } from '../shared/seasons.js';
import { seasonData, loadData, getData } from '../server/data.js';
import { createStaticHandler, startServer } from '../server/index.js';
import { StubMatch } from '../server/match/StubMatch.js';
import { validateC2S } from '../shared/protocol.js';
import { ERR } from '../shared/constants.js';
import { createDataStore } from '../public/js/data.js';
import { buildRecordOverlay } from '../shared/i18nData.js';
import { createBattleRunner } from '../public/js/battle/runner.js';
import { createStore, initialState } from '../public/js/store.js';
import { TestClient } from './helpers/wsClient.js';
import { DataSource } from '../server/sim/simdata.js';
import { bondRecord, dataFile, isCoreBond, unitBonds } from '../server/sim/content/support/index.js';
import { bondBb } from '../server/sim/content/bonds/addon/battle.js';
import { bandMetaHandler } from '../server/sim/content/bands/meta.js';
import { getDefaultRegistry, registryFor } from '../server/match/effectsMeta.js';
import { makeMatch } from './match/harness.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = 'act9autochess';

/** A data dir: chess + bonds of the default season, the NEXT season's own bonds.json. */
function dataDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-seasons-'));
  fs.writeFileSync(path.join(dir, 'chess.json'), JSON.stringify({ c1: { chessId: 'c1', name: 'base' } }));
  fs.writeFileSync(path.join(dir, 'bonds.json'), JSON.stringify({ b1: { bondId: 'b1', n: 1 } }));
  fs.mkdirSync(path.join(dir, 'seasons', NEXT), { recursive: true });
  fs.writeFileSync(path.join(dir, 'seasons', NEXT, 'bonds.json'), JSON.stringify({ b1: { bondId: 'b1', n: 2 } }));
  return dir;
}
const quiet = { info() {}, warn() {}, error() {}, debug() {} };

test('registry: the current season is the public default with every rule switch off', () => {
  assert.equal(DEFAULT_SEASON, 'act2autochess');
  assert.ok(SEASONS[DEFAULT_SEASON].public);
  assert.equal(seasonOf(undefined), DEFAULT_SEASON);
  assert.equal(seasonOf('nope'), DEFAULT_SEASON);
  assert.equal(seasonDataDir(DEFAULT_SEASON), '');
  assert.equal(seasonFeature(DEFAULT_SEASON, 'watchWhileFighting'), false);
  assert.deepEqual(offeredSeasons(''), [DEFAULT_SEASON, 'act3autochess']); // 规程 public from 2.0.0
});

test('registry: a non-public season is offered only when SP_SEASONS names it; its switches; removal', () => {
  const undo = defineSeason(NEXT, { features: { watchWhileFighting: true } });
  try {
    assert.ok(isSeasonId(NEXT));
    assert.equal(seasonDataDir(NEXT), `seasons/${NEXT}`);
    assert.equal(seasonFeature(NEXT, 'watchWhileFighting'), true);
    assert.deepEqual(offeredSeasons(undefined), [DEFAULT_SEASON, 'act3autochess']);
    assert.deepEqual(offeredSeasons(` ${NEXT} , bogus`), [DEFAULT_SEASON, 'act3autochess', NEXT]);
    assert.throws(() => defineSeason(NEXT), /taken/);
  } finally { undo(); }
  assert.equal(isSeasonId(NEXT), false);
});

test('protocol: room.create takes an optional registry season', () => {
  const base = { t: 'room.create', mode: 'solo', difficulty: 'NORMAL' };
  assert.equal(validateC2S(base), null);
  assert.equal(validateC2S({ ...base, season: DEFAULT_SEASON }), null);
  for (const season of ['nope', 1, null, '']) assert.notEqual(validateC2S({ ...base, season }), null, JSON.stringify(season));
});

test("server data: another season = the default's files with its own in their place", () => {
  const dir = dataDir();
  const undo = defineSeason(NEXT);
  try {
    const base = loadData(dir, { log: quiet, expected: [] });
    const of = seasonData(base, dir, { log: quiet });
    assert.ok(of() === base && of({ season: DEFAULT_SEASON }) === base && of({ season: 'bogus' }) === base);
    const next = of({ season: NEXT });
    assert.equal(next.bonds.b1.n, 2);
    assert.ok(next.chess === base.chess, 'a file the season lacks is the default one');
    assert.equal(base.bonds.b1.n, 1, 'the default is untouched');
    assert.ok(of({ season: NEXT }) === next, 'loaded once');
    assert.ok(Object.isFrozen(next) && Object.isFrozen(next.bonds.b1));
  } finally { undo(); fs.rmSync(dir, { recursive: true, force: true }); }
});

function get(srv, url) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: srv.address().port, path: url }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (d) => { body += d; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });
}

test('static: /data/s/<season>/<file> is the season\'s own file, else the default\'s; unknown seasons 404', async () => {
  const dir = dataDir();
  const undo = defineSeason(NEXT);
  const handler = createStaticHandler({ publicDir: path.join(ROOT, 'public'), dataDir: dir, sharedDir: path.join(ROOT, 'shared') });
  const srv = http.createServer((req, res) => { const [p, q] = req.url.split('?'); handler(req, res, p, q || ''); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    assert.equal(JSON.parse((await get(srv, `/data/s/${NEXT}/bonds.json`)).body).b1.n, 2);
    assert.equal(JSON.parse((await get(srv, `/data/s/${NEXT}/chess.json`)).body).c1.name, 'base');
    assert.equal(JSON.parse((await get(srv, `/data/s/${DEFAULT_SEASON}/bonds.json`)).body).b1.n, 1);
    assert.equal((await get(srv, '/data/s/bogus/bonds.json')).status, 404);
    assert.equal((await get(srv, `/data/s/${NEXT}/nope.json`)).status, 404);
    assert.equal((await get(srv, `/data/s/${NEXT}/../bonds.json`)).status, 403);
  } finally { srv.close(); undo(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('browser data store: setSeason reads every loaded file but the art manifests from the season again', async () => {
  const urls = [];
  const store = createDataStore({
    retryDelays: [], timeoutMs: 0,
    fetch: async (u) => { urls.push(u); return { ok: true, json: async () => ({ u }) }; },
  });
  await store.loadAll('chess', 'local');
  assert.deepEqual(urls, ['/data/chess.json', '/data/local-assets.json']);
  const undo = defineSeason(NEXT);
  try {
    let told = 0;
    store.subscribe(() => { told++; });
    await store.setSeason(NEXT);
    assert.equal(store.season(), NEXT);
    assert.deepEqual(urls.slice(2), [`/data/s/${NEXT}/chess.json`]);
    assert.equal(store.get('chess').u, `/data/s/${NEXT}/chess.json`);
    assert.ok(told >= 1);
    await store.setSeason(NEXT); // the same season: nothing fetched
    await store.load('bonds');
    assert.deepEqual(urls.slice(3), [`/data/s/${NEXT}/bonds.json`]);
    await store.setSeason(undefined); // back to the default
    assert.equal(store.season(), DEFAULT_SEASON);
    assert.deepEqual(urls.slice(4).sort(), ['/data/bonds.json', '/data/chess.json']);
  } finally { undo(); }
});

test('browser data store: a season\'s own game-text overlay (data/i18n/<lang>.<season>.json) applies over the default\'s in that season only', async () => {
  const ov = (zh, ko) => buildRecordOverlay([{ path: ['name'], zh, en: ko }]);
  const files = { '/data/chess.json': { x: { name: '甲' }, y: { name: '丙' } }, [`/data/s/${NEXT}/chess.json`]: { x: { name: '乙' }, y: { name: '丙' } } };
  const overlay = { version: 1, lang: 'ko', names: {}, files: { chess: { x: ov('甲', '갑'), y: ov('丙', '병') } } };
  const seasonOverlay = { version: 1, lang: 'ko', season: NEXT, files: { chess: { x: ov('乙', '을') } } };
  const urls = [];
  const store = createDataStore({
    retryDelays: [], timeoutMs: 0,
    fetch: async (u) => {
      urls.push(u);
      if (u === `/data/i18n/ko.${NEXT}.json`) return { ok: true, json: async () => seasonOverlay };
      if (u === '/data/i18n/ko.json') return { ok: true, json: async () => overlay };
      return files[u] ? { ok: true, json: async () => files[u] } : { ok: false, status: 404 };
    },
  });
  await store.load('chess');
  assert.equal(await store.setLocale('ko'), 'ko');
  assert.deepEqual([store.lookup('chess', 'x').name, store.lookup('chess', 'y').name], ['갑', '병'], 'the default season: the default overlay');
  assert.ok(!urls.some((u) => u.includes(`.${NEXT}.`)), 'the default season downloads no season overlay');
  const undo = defineSeason(NEXT);
  try {
    await store.setSeason(NEXT);
    // x is another record under the same id: the default's leaf stops at its hash, the season's applies; y is the same
    assert.deepEqual([store.lookup('chess', 'x').name, store.lookup('chess', 'y').name], ['을', '병'], 'the season: its own overlay over the default\'s');
    assert.equal(store.getRaw('chess').x.name, '乙');
    await store.setSeason(undefined);
    assert.equal(store.lookup('chess', 'x').name, '갑', 'back to the default');
  } finally { undo(); }
});

test('browser runner: the sim is loaded again when the data season changed', async () => {
  let season = DEFAULT_SEASON;
  let loads = 0;
  const runner = createBattleRunner({
    net: { on: () => () => {}, send: () => true, request: async () => ({ t: 'ok' }) },
    store: createStore(initialState), doc: { hidden: false, addEventListener() {} },
    now: () => 0, raf: () => 1, caf: () => {}, setInterval: () => 1, clearInterval: () => {},
    loadSim: async () => { loads++; return { spec: null, ds: null }; },
    season: () => season,
    logger: quiet,
  });
  await runner.ensureSim();
  await runner.ensureSim();
  assert.equal(loads, 1);
  season = NEXT;
  await runner.ensureSim();
  assert.equal(loads, 2);
});

test('browser runner: a sim loaded while a season switch waits for its game texts reads the new season\'s files', async () => {
  // data.js setSeason names the season at once but fetches the files again only after the season's game-text overlay; a
  // b.start in between (a spectator seat or an invitation into a running room of the other season: room.state then the
  // resent b.start) built the sim from the previous season's chess.json — the same chess ids are other operators there,
  // so the watched battle drew (and simulated) the wrong operators — and the runner kept it as the new season's sim
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-simstub-'));
  fs.mkdirSync(path.join(dir, 'content', 'support'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'spec.js'), 'export const stub = true;\n');
  fs.writeFileSync(path.join(dir, 'simdata.js'), 'export function setSimData() {}\nexport class DataSource { constructor(raw) { this.raw = raw; } }\n');
  fs.writeFileSync(path.join(dir, 'content', 'support', 'index.js'), 'export function setGameData() {}\n');
  let openTexts;
  const textsGate = new Promise((r) => { openTexts = r; });
  const store = createDataStore({
    retryDelays: [], timeoutMs: 0,
    fetch: async (u) => {
      if (u === `/data/i18n/ko.${NEXT}.json`) { await textsGate; return { ok: false, status: 404 }; }
      if (u === '/data/i18n/ko.json') return { ok: true, json: async () => ({ version: 1, lang: 'ko', names: {}, files: {} }) };
      return { ok: true, json: async () => ({ from: u.startsWith(`/data/s/${NEXT}/`) ? NEXT : DEFAULT_SEASON }) };
    },
  });
  const { loadBrowserSim, SIM_DATA_FILES } = await import('../public/js/battle/runner.js');
  await store.loadAll(SIM_DATA_FILES);
  assert.equal(await store.setLocale('ko'), 'ko');
  const undo = defineSeason(NEXT);
  try {
    store.setSeason(NEXT); // not awaited: the b.start comes before the season's texts
    const loading = loadBrowserSim({ base: `${pathToFileURL(dir).href}/`, dataStore: store });
    await new Promise((r) => setTimeout(r, 20));
    openTexts();
    const { ds } = await loading;
    for (const n of SIM_DATA_FILES) assert.equal(ds.raw[n]?.from, NEXT, `${n}: the sim must read the season it was loaded for`);
  } finally { undo(); fs.rmSync(dir, { recursive: true, force: true }); }
});

describe('room.create season (lobby)', () => {
  const started = [];
  class RecordingMatch extends StubMatch {
    constructor(opts) { super(opts); started.push(opts); }
  }
  let srv;
  let dir;
  let undo;
  const open = new Set();
  const player = async (name) => {
    const c = await TestClient.connect(`ws://127.0.0.1:${srv.port}/ws`);
    open.add(c);
    const w = await c.hello(name);
    c.id = w.playerId;
    return c;
  };
  before(async () => {
    dir = dataDir();
    undo = defineSeason(NEXT);
    srv = await startServer({ port: 0, host: '127.0.0.1', log: quiet, MatchClass: RecordingMatch, dataDir: dir, seasons: [DEFAULT_SEASON, NEXT] });
  });
  afterEach(async () => { await Promise.all([...open].map((c) => c.terminate().catch(() => {}))); open.clear(); });
  after(async () => { await srv?.close(); undo?.(); fs.rmSync(dir, { recursive: true, force: true }); });

  test('the default season: room.state has no season, the match runs on the default data', async () => {
    const c = await player('Def');
    assert.equal((await c.request({ t: 'room.create', mode: 'solo', difficulty: 'NORMAL' })).t, 'ok');
    const st = await c.waitFor('room.state', (s) => s.hostId === c.id);
    assert.equal('season' in st, false);
    const n = started.length;
    assert.equal((await c.request({ t: 'room.start' })).t, 'ok');
    await c.waitFor('room.state', (s) => s.inMatch);
    assert.equal(started[n].season, DEFAULT_SEASON);
    assert.equal(started[n].data.bonds.b1.n, 1);
  });

  test('an offered season: room.state names it, the match gets it and its data', async () => {
    const c = await player('Next');
    assert.equal((await c.request({ t: 'room.create', mode: 'solo', difficulty: 'NORMAL', season: NEXT })).t, 'ok');
    const st = await c.waitFor('room.state', (s) => s.hostId === c.id);
    assert.equal(st.season, NEXT);
    const n = started.length;
    assert.equal((await c.request({ t: 'room.start' })).t, 'ok');
    await c.waitFor('room.state', (s) => s.inMatch);
    assert.equal(started[n].season, NEXT);
    assert.equal(started[n].data.bonds.b1.n, 2);
    assert.equal(started[n].data.chess.c1.name, 'base');
  });

  test('the first pong of a socket names the offered seasons, before any hello; later pongs do not', async () => {
    const c = await TestClient.connect(`ws://127.0.0.1:${srv.port}/ws`);
    open.add(c);
    c.send({ t: 'ping', c: 1 });
    assert.deepEqual((await c.waitFor('pong', (m) => m.c === 1)).seasons, [DEFAULT_SEASON, NEXT]);
    c.send({ t: 'ping', c: 2 });
    assert.equal('seasons' in (await c.waitFor('pong', (m) => m.c === 2)), false);
  });

  test('랜덤 매칭: every season has queues of its own; the counts name the other season apart', async () => {
    const a = await player('QA');
    const b = await player('QB');
    assert.equal((await a.request({ t: 'room.queue', difficulty: 'HARD', season: NEXT })).t, 'ok');
    const qa = await a.waitFor('room.queueState', (m) => m.queued);
    assert.deepEqual([qa.season, qa.count], [NEXT, 1]);
    assert.equal((await b.request({ t: 'room.queue', difficulty: 'HARD' })).t, 'ok');
    const qb = await b.waitFor('room.queueState', (m) => m.queued);
    assert.deepEqual(['season' in qb, qb.count], [false, 1]); // not the same queue
    const counts = await b.waitFor('lobby.queueCounts', (m) => m.counts.classic.HARD === 1 && m.seasons?.[NEXT]?.counts.classic.HARD === 1, 3000);
    assert.equal(counts.seasons[NEXT].counts8.classic.HARD, 0);
    assert.equal((await a.request({ t: 'room.unqueue' })).t, 'ok');
    assert.equal((await b.request({ t: 'room.unqueue' })).t, 'ok');
  });

  test('랜덤 매칭: four Doctors of another season are matched into a room of that season', async () => {
    const cs = await Promise.all(['M1', 'M2', 'M3', 'M4'].map(player));
    for (const c of cs) assert.equal((await c.request({ t: 'room.queue', difficulty: 'NORMAL', season: NEXT })).t, 'ok');
    for (const c of cs) {
      const found = await c.waitFor('room.matchFound');
      assert.equal(found.season, NEXT);
    }
    const n = started.length;
    for (const c of cs) assert.equal((await c.request({ t: 'room.queueAccept', accept: true })).t, 'ok');
    const st = await cs[0].waitFor('room.state', (s) => s.inMatch);
    assert.equal(st.season, NEXT);
    assert.equal(started[n].season, NEXT);
  });
});

test('a season the server does not offer is refused', async () => {
  const undo = defineSeason(NEXT);
  const srv = await startServer({ port: 0, host: '127.0.0.1', log: quiet, MatchClass: StubMatch });
  const c = await TestClient.connect(`ws://127.0.0.1:${srv.port}/ws`);
  try {
    await c.hello('Nope');
    const r = await c.request({ t: 'room.create', mode: 'solo', difficulty: 'NORMAL', season: NEXT });
    assert.equal(r.t, 'error');
    assert.equal(r.code, ERR.BAD_MSG);
    const q = await c.request({ t: 'room.queue', difficulty: 'NORMAL', season: NEXT });
    assert.deepEqual([q.t, q.code], ['error', ERR.BAD_MSG]);
    const o = await c.request({ t: 'room.ownership', notOwned: [], season: NEXT });
    assert.deepEqual([o.t, o.code], ['error', ERR.BAD_MSG]);
    c.send({ t: 'ping', c: 7 });
    assert.equal((await c.waitFor('pong', (m) => m.c === 7)).seasons.includes(NEXT), false); // the public ones only
  } finally { await c.terminate().catch(() => {}); await srv.close(); undo(); }
});

describe('the loadout / ownership / 自选 settings per season (lobby)', () => {
  const started = [];
  class RecordingMatch extends StubMatch {
    constructor(opts) { super(opts); started.push(opts); }
  }
  /** A droppable NORMAL chess (shared/standIn.js isDroppableChess). */
  const droppable = (chessId) => ({ chessId, chessType: 'NORMAL', charId: `char_${chessId}`, backup: { charId: `char_${chessId}_b` } });
  let srv;
  let dir;
  let undo;
  const open = new Set();
  const player = async (name) => {
    const c = await TestClient.connect(`ws://127.0.0.1:${srv.port}/ws`);
    open.add(c);
    await c.hello(name);
    return c;
  };
  const ok = async (c, msg) => assert.equal((await c.request(msg)).t, 'ok', JSON.stringify(msg));
  /** The not-owned list the match of a new solo room of `season` receives. */
  const startedWith = async (c, season) => {
    await ok(c, { t: 'room.create', mode: 'solo', difficulty: 'NORMAL', ...(season ? { season } : {}) });
    const n = started.length;
    await ok(c, { t: 'room.start' });
    await c.waitFor('room.state', (st) => st.inMatch);
    return started[n].seats[0].notOwned;
  };
  before(async () => {
    // the default season has chess d1, the next one n1 only
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-seasons-'));
    fs.writeFileSync(path.join(dir, 'chess.json'), JSON.stringify({ d1: droppable('d1') }));
    fs.mkdirSync(path.join(dir, 'seasons', NEXT), { recursive: true });
    fs.writeFileSync(path.join(dir, 'seasons', NEXT, 'chess.json'), JSON.stringify({ n1: droppable('n1') }));
    undo = defineSeason(NEXT);
    srv = await startServer({ port: 0, host: '127.0.0.1', log: quiet, MatchClass: RecordingMatch, dataDir: dir, seasons: [DEFAULT_SEASON, NEXT] });
  });
  afterEach(async () => { await Promise.all([...open].map((c) => c.terminate().catch(() => {}))); open.clear(); });
  after(async () => { await srv?.close(); undo?.(); fs.rmSync(dir, { recursive: true, force: true }); });

  test('each season\'s settings are checked against its data and kept apart; a room takes its season\'s', async () => {
    const c = await player('Per');
    await ok(c, { t: 'room.ownership', notOwned: ['d1', 'n1'] });
    await ok(c, { t: 'room.ownership', notOwned: ['d1', 'n1'], season: NEXT });
    assert.deepEqual(await startedWith(c, NEXT), ['n1'], 'the next season\'s list, checked against its chess');
    assert.equal((await c.request({ t: 'room.leave' })).t, 'ok');
    assert.deepEqual(await startedWith(c), ['d1'], 'the default season\'s list, untouched by the other');
  });

  test('in a room, a message of another season is stored on the session only', async () => {
    const c = await player('Room');
    await ok(c, { t: 'room.create', mode: 'solo', difficulty: 'NORMAL', season: NEXT });
    await ok(c, { t: 'room.ownership', notOwned: ['n1'], season: NEXT });
    await ok(c, { t: 'room.ownership', notOwned: ['d1'] }); // the default season's: not this room's seat
    await ok(c, { t: 'room.loadout', entries: {}, season: NEXT });
    await ok(c, { t: 'room.diy', picks: {}, season: NEXT });
    const n = started.length;
    await ok(c, { t: 'room.start' });
    await c.waitFor('room.state', (st) => st.inMatch);
    assert.deepEqual(started[n].seats[0].notOwned, ['n1']);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// the content modules read a battle's / match's own season data (support dataFile), and another season's match builds
// its prep-side registry from its data (effectsMeta.js registryFor)

const BASE = getData({ log: quiet });
/** The default data with 精准 (preciShip) at other numbers, no longer core-less 炎 (yanShip), and one band more. */
function nextData() {
  const preci = BASE.bonds.preciShip;
  const bonds = {
    ...BASE.bonds,
    preciShip: { ...preci, buffs: preci.buffs.map((b) => (b.key === 'env_gbuff_new' ? { ...b, bb: { ...b.bb, base_atk: 0.5 } } : b)) },
    yanShip: { ...BASE.bonds.yanShip, isCore: false },
  };
  const metaBand = Object.keys(BASE.bands).find((id) => bandMetaHandler(id));
  const bands = { ...BASE.bands, band_next: { ...BASE.bands[metaBand], bandId: 'band_next' } };
  return Object.freeze({ ...BASE, bonds, bands });
}

test('content data: a battle, a prep ctx or a data object reads its own season\'s files; nothing given → the default', () => {
  const next = nextData();
  const battle = { data: new DataSource(next, null) };
  const ctx = { data: next };
  assert.equal(bondBb('preciShip').base_atk, 0.1);
  for (const scope of [battle, ctx, next]) {
    assert.equal(bondBb('preciShip', scope).base_atk, 0.5);
    assert.ok(bondRecord('preciShip', scope) === next.bonds.preciShip);
    assert.equal(isCoreBond('yanShip', scope), false);
  }
  assert.equal(isCoreBond('yanShip'), true, 'the default season keeps its own core bonds');
  // a battle built from part of the data (tests): the files it lacks are the default's
  const partial = { data: new DataSource({ chess: BASE.chess }, null) };
  assert.ok(dataFile(partial, 'bonds') === BASE.bonds);
  // a unit's 变形同构体 grants read the items of its battle's data: the same two items grant another bond where the
  // season's item record names another one (a fresh unit each time: the grants are cached per unit)
  const [shaper, giver] = ['chess_item_6_09_e_a', 'chess_item_1_01_e_a'];
  assert.ok(BASE.items[shaper].canGiveBond && BASE.items[giver].giveBondId === 'victoriaShip');
  const worn = () => ({ kind: 'op', def: { bonds: ['yanShip'] }, items: [shaper, giver] });
  const items = { ...BASE.items, [giver]: { ...BASE.items[giver], giveBondId: 'preciShip' } };
  const itemBattle = { data: new DataSource({ ...next, items }, null) };
  assert.deepEqual([...unitBonds(worn())], ['yanShip', 'victoriaShip']);
  assert.deepEqual([...unitBonds(worn(), itemBattle)], ['yanShip', 'preciShip']);
});

test('prep registry: another season\'s match builds its own from its data; the default season keeps the process one', () => {
  const next = nextData();
  const reg = registryFor(next);
  assert.ok(reg === registryFor(next), 'built once per data object');
  assert.ok(reg !== getDefaultRegistry());
  assert.ok(reg.get('band:band_next'), 'a band only the season has gets its handler');
  assert.equal(getDefaultRegistry().get('band:band_next'), null);
  const undo = defineSeason(NEXT);
  try {
    const def = makeMatch({ mode: 'solo' }).m;
    assert.ok(def.registry === getDefaultRegistry() && def.season === DEFAULT_SEASON);
    const m = makeMatch({ mode: 'solo', data: next, season: NEXT }).m;
    assert.equal(m.season, NEXT);
    assert.ok(m.registry === reg);
  } finally { undo(); }
});

test('kits: another season\'s chess id finds the same operator\'s kit; none of this season\'s chess is affected', async () => {
  const { kitKeyOfChar, HIDDEN_CHESS_KITS, KITS: REG } = await import('../server/sim/content/kits/index.js');
  const { kitOf } = await import('../server/sim/content/index.js');
  // one kit: found whatever the new chess id; several (a tier form each): the one of the same tier, else the visible
  // chess's; no chess kit: the 自选 kit
  // every operator chess of this season has its own kit under its base id (kitOf's first lookup), so the fallback never
  // runs — but for the hidden twins whose operator's one kit is the visible chess's (maintainer decision 2026-12-02)
  const ops = Object.values(BASE.chess).filter((c) => c.charId);
  assert.ok(ops.length > 100, `${ops.length} operator chess`);
  const ONE_KIT = {
    chess_char_4_03_a: 'chess_char_3_20_a', chess_char_5_04_a: 'chess_char_4_26_a', chess_char_5_09_a: 'chess_char_4_25_a', chess_char_5_18_a: 'chess_char_4_23_a',
    chess_char_1_16_a: 'chess_char_2_19_a', chess_char_4_15_a: 'chess_char_5_23_a', chess_char_5_16_a: 'chess_char_4_21_a', chess_char_6_10_a: 'chess_char_5_22_a',
  };
  assert.deepEqual(ops.filter((c) => typeof REG[c.baseId] !== 'function').map((c) => c.baseId).sort(),
    Object.keys(ONE_KIT).flatMap((k) => [k, k]).sort(), 'only the one-kit hidden twins fall back');
  for (const [id, key] of Object.entries(ONE_KIT)) {
    const c = BASE.chess[id];
    assert.ok(c.isHidden && kitOf({ id, baseId: id, charId: c.charId, tier: c.tier }, REG) === REG[key], `${id}: its operator's one kit`);
  }
  const hidden = Object.keys(REG).filter((k) => BASE.chess[k]?.isHidden);
  assert.ok(hidden.length > 0);
  assert.deepEqual([...HIDDEN_CHESS_KITS].sort(), hidden.sort(), 'HIDDEN_CHESS_KITS = the kits of the hidden chess');
  // and the fallback would find each of them a kit, whatever the tier
  for (const c of ops) assert.ok(typeof REG[kitKeyOfChar(c.charId, 9)] === 'function', `${c.chessId}: a registry key`);
  const inside = BASE.chess.chess_char_1_01_a.charId;
  assert.equal(kitKeyOfChar(inside, 5), 'chess_char_1_01_a', 'a one-kit operator, whatever the tier');
  const tin = BASE.chess.chess_char_1_16_a.charId; // her one kit is her visible tier-2 chess's, for her hidden tier-1 chess too
  for (const t of [1, 2, 6]) assert.equal(kitKeyOfChar(tin, t), 'chess_char_2_19_a', `tier ${t}: her one kit`);
  assert.equal(kitKeyOfChar(null, 1), null);
  assert.equal(kitKeyOfChar('char_1042_phatm2', 3), 'char_1042_phatm2', 'no chess kit: the 自选 kit');
  assert.equal(kitKeyOfChar('char_9999_nobody', 3), null);
  const def = { id: 'chess_char_9_99_a', baseId: 'chess_char_9_99_a', charId: tin, tier: 1 };
  assert.ok(typeof kitOf(def, REG) === 'function' && kitOf(def, REG) === REG.chess_char_2_19_a);
});

test('kits: 魔王 as another season\'s tier-6 chess (调和, a 休整期结束时 trait) plays her tier-4 kit, as the tier-4 chess', async () => {
  const { KITS: REG } = await import('../server/sim/content/kits/index.js');
  const { kitOf, skillSpecSource } = await import('../server/sim/content/index.js');
  const { makeBattle } = await import('./helpers/battleHarness.js');
  // the update's announcement (maintainer 2026-10-26): tier 6, bond 调和, trait 「休整期结束时 已激活的盟约层数+10」
  const ID = 'chess_char_9_91_b';
  const T4 = BASE.chess.chess_char_4_25_b;
  const chess = { ...T4, chessId: ID, baseId: ID, goldenId: ID, tier: 6, bonds: ['maniShip'], garrisonIds: ['garrison_51_b'] };
  const enemies = [{ key: 'enemy_1422_lrsldr', time: 0, route: 0, count: 8, interval: 1.2 }];
  const others = [{ chessId: 'chess_char_1_02_a', row: 10, col: 5, uid: 2 }, { chessId: 'chess_char_1_08_a', row: 11, col: 4, uid: 3 }];
  const run = (chessId, defs) => {
    const h = makeBattle({ seed: 5, timeLimit: 60, captureNoisy: true, defs, units: [{ chessId, row: 10, col: 4, uid: 1, carryState: { sp: 999 } }, ...others], enemies });
    h.run(25);
    const sum = (list) => list.reduce((a, d) => a + (d.amount ?? 0), 0);
    return { h, play: { casts: h.hooksOf('skillStart').length, dealt: sum(h.hooksOf('damaged').filter((d) => d.target?.side === 'enemy')), healed: sum(h.hooksOf('heal')), events: h.events.length } };
  };
  const as = run(ID, { chess: { [ID]: chess } });
  const def = as.h.unit(1).def;
  assert.ok(typeof REG.chess_char_4_25_a === 'function' && kitOf(def, REG) === REG.chess_char_4_25_a, 'the visible tier-4 chess\'s kit, not the hidden tier-5 one');
  assert.notEqual(skillSpecSource(def), 'generic');
  assert.deepEqual(as.h.battle.errors, []);
  assert.ok(as.play.casts > 0, 'her skill runs');
  assert.deepEqual(as.play, run('chess_char_4_25_b').play, 'the same battle as the tier-4 chess');
});

test('kits: an operator with only a 自选 kit, fielded as another season\'s chess, plays exactly as the 自选 piece', async () => {
  const { OPERATOR_KITS } = await import('../server/sim/content/kits/index.js');
  const { skillSpecSource } = await import('../server/sim/content/index.js');
  const { diyRecord, diyTokenOwner } = await import('../shared/diy.js');
  const { makeBattle } = await import('./helpers/battleHarness.js');
  const slots = BASE.backups.diy.slots;
  const slot = Object.keys(slots).find((id) => slots[id].tier === 6);
  const ID = 'chess_char_9_90_b';
  const enemies = [{ key: 'enemy_1422_lrsldr', time: 0, route: 0, count: 8, interval: 1.2 }, { key: 'enemy_1422_lrsldr', time: 1, route: 1, count: 6, interval: 1.6 }];
  const POS = { char_2027_wang: [11, 3] };
  // 望 acts through his placed stones (test/local-patch-diy.test.js); 凯尔希·思衡托's S1 / S3 are heal skills, cast as she
  // is about to heal (a wounded ally in her range), and S3 deploys her placed 战术锚点 (test/content/op_kalts2.test.js); Mon3tr's
  // S3 needs her placed 重构体 on the field (test/content/op_monstr.test.js); 黍's S1, as 塞雷娅's, turns her attack into a heal
  // of an ally of x-4 at ≤ half HP (test/content/op_shu.test.js)
  const stone = (row, col, uid) => ({ kind: 'token', tokenId: 'token_10064_wang_stone1', ownerUid: 1, row, col, uid });
  const PLACED = {
    char_2027_wang: [stone(10, 6, 50), stone(10, 7, 51)],
    char_1052_kalts2: [
      { kind: 'token', tokenId: 'token_10068_kalts2_mtship', ownerUid: 1, row: 10, col: 9, dir: 'RIGHT', uid: 50 },
      { chessId: 'chess_char_1_02_a', row: 10, col: 5, uid: 51, carryState: { hpPct: 0.3 } },
    ],
    char_4179_monstr: [{ kind: 'token', tokenId: 'token_10050_monstr_prosts', ownerUid: 1, row: 10, col: 5, uid: 50 }],
    char_2025_shu: [{ chessId: 'chess_char_1_02_a', row: 10, col: 5, uid: 51, carryState: { hpPct: 0.3 } }],
  };
  // 黑键's S3 attacks elite or leader enemies only (test/content/op_ebnhlz.test.js): an elite joins his waves
  const MORE_ENEMIES = { char_4046_ebnhlz: [{ key: 'enemy_1010_demon', time: 2, route: 0, count: 2, interval: 3 }] };
  /** Fight 25 s with SP full: the casts, the damage the enemies took and the healing (the unit's and its summons'). */
  const run = (charId, unit, defs) => {
    const [row, col] = POS[charId] ?? [10, 4];
    const units = [{ ...unit, row, col, uid: 1, carryState: { sp: 999 } }, ...(PLACED[charId] ?? [])];
    const h = makeBattle({ seed: 5, timeLimit: 60, captureNoisy: true, defs, units, enemies: [...enemies, ...(MORE_ENEMIES[charId] ?? [])] });
    h.run(25);
    const sum = (list) => list.reduce((a, d) => a + (d.amount ?? 0), 0);
    const play = {
      casts: h.hooksOf('skillStart').length,
      dealt: sum(h.hooksOf('damaged').filter((d) => d.target?.side === 'enemy')),
      healed: sum(h.hooksOf('heal')),
      events: h.events.length,
    };
    return { h, play, errors: h.battle.errors };
  };
  // (the 盟约 picks: a 规程-only pick — 盟约's own chess, test/helpers/seasonPicks.js — is no 盟约 自选 piece to compare with)
  for (const charId of Object.keys(OPERATOR_KITS).filter((id) => BASE.backups.diy.ownedPool.includes(id))) {
    const unit = BASE.backups.units[charId];
    const xModule = Object.keys(unit.moduleNames ?? {}).find((id) => id.startsWith('uniequip_002_')) ?? null;
    for (let skillIndex = 0; skillIndex < 3; skillIndex++) {
      const label = `${charId} S${skillIndex + 1}`;
      const pick = { charId, skillIndex, uniEquipId: xModule };
      const rec = diyRecord(slot, pick, { elite: true, data: BASE });
      assert.ok(rec, label);
      // the 自选 record as a chess record of its own, and its summons with a variant of that chess id at the chess's own
      // skill and module (data/tokens.json shape): what another season's build-data writes for that operator
      const { diyFor, ...piece } = rec;
      const chess = { ...piece, chessId: ID, baseId: ID, goldenId: ID, isGolden: true, isDiy: false, chessType: 'NORMAL', tier: 6 };
      const owner = diyTokenOwner(charId, rec.status);
      const own = (v) => ({ ...v, ...v.bySkill?.[skillIndex], ...(xModule ? v.byModule?.[xModule] : null) });
      const tokens = Object.fromEntries(Object.values(BASE.backups.tokens).filter((t) => t.variants?.[owner])
        .map((t) => [t.tokenId, { ...t, owners: [ID], variants: { [ID]: own(t.variants[owner]) } }]));
      const as = run(charId, { chessId: ID }, { chess: { [ID]: chess }, tokens });
      const def = as.h.unit(1).def;
      assert.ok(def.charId === charId && !def.diyFor, label);
      assert.equal(skillSpecSource(def), 'skills', `${label}: its 自选 kit's own skill spec`);
      assert.deepEqual(as.errors, [], `${label}: no handler error`);
      const diy = run(charId, { diy: { slot, ...pick }, elite: true });
      // the comparison is not empty: the skill starts and the enemies take damage — or, for a skill that turns the attacks
      // into heals (遥 S1), allies are healed; a PASSIVE skill (森蚺 S1) is never cast, it only has to hit
      const passive = as.h.unit(1).skill?.kind === 'passive';
      assert.ok((passive || as.play.casts > 0) && (as.play.dealt > 0 || as.play.healed > 0), `${label}: the skill starts and hits (${JSON.stringify(as.play)})`);
      assert.deepEqual(as.play, diy.play, `${label}: the same battle as the 自选 piece`);
    }
  }
});
