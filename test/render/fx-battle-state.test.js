// test/render/fx-battle-state.test.js — what the effect layer keeps ends with its battle or its library (render/fxgame.js
// perBattle / perLibrary, render/fxplayer.js FxLibrary; docs/rules/fx.md 「이펙트 층의 기록 수명」). Unit ids start again in
// every battle, so a record left by the one before is read as the new unit's own.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withLiveLayer } from '../helpers/fxLiveLayer.js';
import { FxLibrary } from '../../public/js/render/fxplayer.js';
import { familySource } from '../helpers/sourceFamily.js';

const RULE = 'docs/rules/fx.md 「이펙트 층의 기록 수명」';
const FX = '/assets/local/fx/';
const def = (name) => ({ name, duration: 5, nodes: [{ name: 'root', parent: -1, pos: [0, 0, 0], rot: [0, 0, 0, 1], scale: [1, 1, 1] }] });
const PREFABS = { ebnhlz: ['orange_1', 'orange_2'], indigo: ['indigo_store', 'indigo_trail'], buff: ['buff_mark'], map: ['tile_grass'] };
// (the layer module reads the index and modes.json once: one set of files for every case here)
const FILES = {
  [`${FX}index.json`]: { bundles: PREFABS },
  [`${FX}modes.json`]: {
    char_4046_ebnhlz: { modes: ['Default'], charge: { cast: [], byMode: [{ hold: [['orange_1'], ['orange_2']] }] } },
    char_469_indigo: { modes: ['Default'], trail: [['indigo_trail']], charge: { hold: [['indigo_store']], cast: [] } },
  },
  ...Object.fromEntries(Object.entries(PREFABS).flatMap(([b, ns]) => ns.map((n) => [`${FX}${b}/${n}.json`, def(n)]))),
};
const op = (id, defId) => ({ id, x: 0, y: 0, alive: true, info: { id, side: 'ally', kind: 'op', defId, spine: defId } });
const foe = (id) => ({ id, x: 3, y: 0, alive: true, info: { id, side: 'enemy', defId: 'enemy_x' } });
const store = (id, n) => ['fx', 'mysticStore', 0, 0, { id, n, e: 0, signal: 'store' }];
const IDLE = { fov: 40, dist: 10 };

test('the held energies of a battle that ended do not hide those of the next battle\'s unit of the same id', () => withLiveLayer(FILES, async ({ layer, seen, settle, live }) => {
  const battle = async () => {
    const views = new Map([[1, op(1, 'char_4046_ebnhlz')]]);
    seen.length = 0;
    layer.onEvent(store(1, 1), views);
    layer.onEvent(store(1, 2), views);
    await settle(50);
    return [seen.flatMap((p) => p.names), live()];
  };
  const first = await battle();
  assert.deepEqual(first, [['orange_1', 'orange_2'], 2]);
  layer.clear();   // it ends with both held
  assert.equal(live(), 0);
  assert.deepEqual(await battle(), first, `${RULE}: the second battle draws them as the first did`);
}));

test('an effect still loading as its battle ends is not drawn in the next', () => withLiveLayer(FILES, async ({ layer, page, settle, live }) => {
  let answer = null;
  page.net = (u) => (u.endsWith('/indigo_store.json') ? new Promise((r) => { answer = () => r(null); }) : null);
  layer.onEvent(store(1, 1), new Map([[1, op(1, 'char_469_indigo')]]));
  await settle(50);
  assert.ok(answer, 'its file is on the way');
  layer.clear();
  answer();
  await settle(50);
  assert.equal(live(), 0, RULE);
}));

test('a stage tile effect cleared while it loads is laid again', () => withLiveLayer(FILES, async ({ layer, page, settle, live }) => {
  let answer = null;
  page.net = (u) => (u.endsWith('/tile_grass.json') ? new Promise((r) => { answer = () => r(null); }) : null);
  const frame = () => layer.update(0.03, IDLE, { width: 300, height: 150 });
  layer.setStageTiles([{ bundle: 'map', name: 'tile_grass', x: 1, y: 1 }]);
  frame();
  await settle(50);
  assert.ok(answer, 'its file is on the way');
  layer.clear();
  answer();
  await settle(50);
  frame();
  await settle(50);
  assert.equal(live(), 1, 'the next frame lays it');
}));

test('a layer made again flies its first shot as a new one does: the procedural arrow until the trail is loaded', () => withLiveLayer(FILES, async ({ layer, page, settle }) => {
  const views = new Map([[1, op(1, 'char_469_indigo')], [2, foe(2)]]);
  const shot = async () => {
    const e = ['atk', 1, 2, 'arrow'];
    layer.onEvent(e, views);
    const official = layer.arrowKind(e) !== 'arrow';
    await settle(50);
    return official;
  };
  assert.deepEqual([await shot(), await shot()], [false, true]);
  page.quality = 'low';
  layer.update(0.03, IDLE, { width: 300, height: 150 });
  page.quality = 'high';
  assert.equal(layer.stats().loaded, false, 'the layer went down');
  assert.deepEqual([await shot(), await shot()], [false, true], RULE);
}));

test('a status prefab whose request failed is asked for again in the next battle; one that is not there is not', () => withLiveLayer(FILES, async ({ layer, page, settle }) => {
  const warn0 = console.warn;
  console.warn = () => {};
  try {
    for (const [answer, again] of [[() => new Error('offline'), true], [() => 503, true], [() => 404, false]]) {
      page.quality = 'low';
      layer.update(0.03, IDLE, { width: 300, height: 150 });
      page.quality = 'high';
      layer.clear();
      page.net = (u) => (u.endsWith('/buff_mark.json') ? answer() : null);
      const v = op(1, 'char_469_indigo');
      assert.ok(layer.statusReady('buff', 'buff_mark'));
      layer.statusOn(v, 'buff', 'buff_mark', 'k', 0);
      await settle(80);
      assert.equal(layer.statusReady('buff', 'buff_mark'), false, 'its icon stands in for this battle');
      layer.clear();
      assert.equal(layer.statusReady('buff', 'buff_mark'), again, RULE);
    }
  } finally { console.warn = warn0; }
}));

test('FxLibrary: a file whose request failed is asked for again after a while, a missing one never', async () => {
  const fetch0 = globalThis.fetch, now0 = performance.now, warn0 = console.warn;
  let now = 1000, up = false;
  const asked = [], warned = [];
  const files = { '/x/b/p.json': { name: 'p', nodes: [{ name: 'root', mesh: { mesh: 'm' } }] }, '/x/mesh/m.json': { pos: [0, 0, 0, 1, 0, 0, 0, 1, 0], idx: [0, 1, 2] } };
  globalThis.fetch = async (u) => {
    asked.push(u);
    if (u.endsWith('/gone.json') || u.endsWith('wrap.json')) return { ok: false, status: 404 };
    if (!up) throw new TypeError('Failed to fetch');
    return { ok: true, status: 200, json: async () => structuredClone(files[u]) };
  };
  performance.now = () => now;
  console.warn = (...a) => warned.push(a);
  try {
    const lib = new FxLibrary('/x/');
    assert.equal(await lib.load('b', 'p'), null);
    assert.equal(await lib.load('b', 'gone'), null);
    assert.deepEqual([lib.lost('b', 'p'), lib.lost('b', 'gone')], [true, false]);
    up = true;
    asked.length = 0;
    assert.equal(await lib.load('b', 'p'), null, 'not every frame');
    assert.deepEqual(asked, []);
    now += 60000;
    const got = await lib.load('b', 'p');
    assert.equal(got?.name, 'p', `${RULE}: one failed request does not switch the prefab off`);
    assert.ok(got.geoms.m, 'with its mesh');
    assert.equal(await lib.load('b', 'gone'), null);
    assert.ok(!asked.includes('/x/b/gone.json'), 'a missing file is asked for once');
    assert.equal(warned.length, 1, 'told once');
    now += 60000;
    assert.ok(await lib.load('b', 'p') === got, 'a loaded one is kept');
  } finally { globalThis.fetch = fetch0; performance.now = now0; console.warn = warn0; }
});

// what outlives a battle and a library, and why; anything else the layer collects is declared through perBattle / perLibrary
const LASTING = {
  battleState: 'the register itself', libraryState: 'the register itself',
  summonMemo: 'read from the index', emittedSets: 'read from the index', packedSets: 'read from the index', dryDefs: 'read from the index (tests)',
  stageCams: 'the stage\'s: replaced by setStageCamera', stageTiles: 'the stage\'s: replaced by setStageTiles, its live entries dropped in clear()',
  heldFlights: 'filled anew every frame', tileInsts: 'filled anew every frame',
  perfBy: 'the perf HUD\'s, emptied as it is read', recent: 'the debug page\'s log, 24 long',
  occTiles: 'the occluders\' tiles, remade in teardown()',
  SHARED_BUNDLES: 'constant', STAND_IN: 'constant', TPL_BUNDLES: 'constant', XI_HIT: 'constant', ROCK_HIT: 'constant', SHATTERS: 'constant', BLOCK_SRC: 'constant', KIT_OWNED: 'constant',
  CHAIN_KINDS: 'constant', NO_VIEWS: 'constant', AC_NO_BORN: 'constant', SWITCH_ONLY: 'constant', SOUL_KINDS: 'constant',
};
/**
 * The collections a source keeps: those of a create…() function's own scope (the layer, or a piece of it in render/fx/game/),
 * not of the functions inside, and an empty one at a module's top level (every layer of the page would share it).
 */
function collections(src) {
  const bare = [], kept = [];
  let head = '';   // the top-level function this line is in
  for (const line of src.split('\n')) {
    head = /^(?:export )?(?:async )?function (\w+)/.exec(line)?.[1] ?? (line === '}' ? '' : head);
    const top = /^(?:export )?(?:const|let) /.test(line);
    if (!top && !(head.startsWith('create') && /^ {2}(?:const|let) /.test(line))) continue;
    for (const m of line.matchAll(/(\w+) = (?:\/\*\*.*?\*\/ )?\(?((?:\w+\.)?per(?:Battle|Library)\(|new (?:Map|Set)\b(?:\(\))?|\[\]?)/g)) {
      if (/per\w+\($/.test(m[2])) kept.push(m[1]);
      else if (!top || /\(\)$|^\[\]$/.test(m[2])) bare.push(m[1]);
    }
  }
  return { bare, kept };
}
test('the sweep sees a piece of the layer that keeps its own collection, and one at a module\'s top level', () => {
  const piece = ['const shared = new Map();', 'const TABLE = new Set([1]);', 'export function createCannons(core) {', '  const shells = core.perBattle(new Map());', '  const loose = new Map();',
    '  function step() {', '    const now = new Set();', '  }', '}', 'export function pure() {', '  const out = [];', '}'].join('\n');
  assert.deepEqual(collections(piece), { bare: ['shared', 'loose'], kept: ['shells'] });
});
test('every collection the effect layer keeps is declared with its lifetime', () => {
  const { bare, kept } = collections(familySource('public/js/render/fxgame.js'));
  assert.ok(kept.includes('charges') && kept.includes('trailReady') && kept.length > 70, `the sweep found ${kept.length} declared`);
  assert.deepEqual(bare.sort(), Object.keys(LASTING).sort(),
    `${RULE}: a Map, Set or list of the effect layer is declared as perBattle(…) (emptied by clear(): unit ids start again each battle) or perLibrary(…) (by teardown()), or listed here with why it outlives both`);
});
