// test/render/prep-tile-fx.test.js — the prep's tile effects (2026-12-22, docs/rules/fx.md 「준비 단계의 판 이펙트」,
// public/js/render/fxprep.js): which tiles wear the place hint, the bench frame and the overflow warnings, from a real
// match's private view and the drag controller's payloads; one moving hint in the effect layer; the prep view's wiring.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { GEO } from '../../shared/constants.js';
import { makeMatch, give, chessOfTier } from '../match/harness.js';
import { createDragController } from '../../public/js/render/drag.js';
import { IDENTITY, bossPrepField } from '../../public/js/render/prepfield.js';
import { PREP_FX, PREP_FX_BUNDLE, placeHintTile, deckFrameOn, deckFrameCol, tempWarnTiles } from '../../public/js/render/fxprep.js';
import { createFxLayer } from '../../public/js/render/fxgame.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('the place hint follows the drag: a legal tile, its own bench slot; not an illegal tile, a temp slot or outside', () => {
  const seen = [];
  const from = { area: 'hand', idx: 3 };
  let at = { row: GEO.HAND_ROW, col: 3 };
  const d = createDragController({
    hitPiece: () => ({ uid: 7, area: 'hand', idx: 3 }), pickTile: () => at,
    canPlace: (p, row, col, t) => t.area === 'hand' || (row === 10 && col === 5),
    emit: (name, p) => { if (name === 'pieceDragMove') seen.push(placeHintTile(p, from)); },
  });
  d.setEditable(true);
  let x = 0;
  const go = (tile) => { at = tile; x += 50; const e = { pointerId: 1, pointerType: 'mouse', button: 0, x, y: 0, clientX: x, clientY: 0 }; if (x === 50) d.pointerDown(e); else d.pointerMove(e); return seen.at(-1); };
  go({ row: GEO.HAND_ROW, col: 3 });
  assert.deepEqual(go({ row: GEO.HAND_ROW, col: 3 }), { row: GEO.HAND_ROW, col: 3, bench: true }, 'its own slot');
  assert.deepEqual(go({ row: GEO.HAND_ROW, col: 4 }), { row: GEO.HAND_ROW, col: 4, bench: true });
  assert.deepEqual(go({ row: 10, col: 5 }), { row: 10, col: 5, bench: false });
  assert.equal(go({ row: 10, col: 6 }), null, 'illegal');
  assert.equal(go({ row: GEO.TEMP_ROW, col: GEO.TEMP_C0 }), null, 'an overflow slot');
  assert.equal(go(null), null, 'off the grid');
});

test('the bench frame: while a slot is free, or for a summon whose stack is on the bench; on the middle displayed slot', () => {
  const bench = Array.from({ length: GEO.HAND_SIZE }, (_, i) => ({ area: 'hand', idx: i, uid: i, piece: { kind: i === 2 ? 'token' : 'chess' } }));
  assert.equal(deckFrameOn(bench.slice(1), 5), true);
  assert.equal(deckFrameOn(bench, 5), false, 'full: the dragged piece\'s own slot counts as taken');
  assert.equal(deckFrameOn(bench, 2), true, 'a summon off its own stack');
  assert.equal(deckFrameOn([...bench, { area: 'board', uid: 20, piece: { kind: 'token' } }], 20), false);
  assert.equal(deckFrameCol(IDENTITY.toDisp), 4);
  assert.equal(deckFrameCol(bossPrepField('L').toDisp), 4);
  assert.equal(deckFrameCol(bossPrepField('R').toDisp), 15, 'mirrored: columns 11–20');
});

test('a real match\'s overflow pieces are warned on their slots, not in a season with the equipment zone', () => {
  const h = makeMatch({ mode: 'solo', humans: 1, seed: 7, fake: true }).start();
  h.toPrep(1);
  const ps = h.ps('p_0');
  ps.temp.fill(null);
  for (const [i, id] of [...chessOfTier(1), ...chessOfTier(2)].slice(0, GEO.HAND_SIZE).entries()) ps.hand[i] ?? give(h.m, ps, id, 'hand', i); // full: nothing moves down
  give(h.m, ps, chessOfTier(1)[0], 'temp', 2);
  const priv = ps.privateView();
  const pieces = priv.temp.map((piece, idx) => ({ piece, area: 'temp', idx })).filter((e) => e.piece);
  assert.deepEqual(pieces.map((e) => e.idx), [2]);
  assert.deepEqual(tempWarnTiles([...pieces, { area: 'hand', idx: 0 }], priv.bag), [{ row: GEO.TEMP_ROW, col: GEO.TEMP_C0 + pieces[0].idx }]);
  assert.deepEqual(tempWarnTiles(pieces, 5), []);
});

test('the effect layer: the hint is one effect that moves, the flash plays once per call', async () => {
  const fetch0 = globalThis.fetch;
  try {
    const files = { '/assets/local/fx/index.json': { bundles: { [PREP_FX_BUNDLE]: Object.values(PREP_FX) } } };
    globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
    const seen = [];
    const L = createFxLayer({ host: null, above: null, quality: () => 'high', dry: true, trace: (p) => seen.push(p) });
    const hint = (x) => [{ bundle: PREP_FX_BUNDLE, name: PREP_FX.place, id: 'drag', x, y: 10, z: 0 }];
    const names = () => seen.splice(0).filter((p) => p.kind === 'spawn').map((p) => p.names[0]);
    L.setBandTiles(hint(3));
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(L.setBandTiles(hint(3)), true);
    L.setBandTiles(hint(4));
    assert.deepEqual(names(), [PREP_FX.place], 'moved, not made again');
    L.setBandTiles([]);
    L.setBandTiles(hint(5));
    assert.deepEqual(names(), [PREP_FX.place], 'after it went: a new one');
    L.playOnTile(PREP_FX_BUNDLE, PREP_FX.gain, { x: 2, y: 7, z: 0 });
    assert.deepEqual(names(), [PREP_FX.gain]);
  } finally { globalThis.fetch = fetch0; }
});

const INDEX = new URL('../../public/assets/local/fx/index.json', import.meta.url);
test('the four prefabs are extracted', { skip: !existsSync(INDEX) && 'effects not installed' }, () => {
  const map = JSON.parse(readFileSync(INDEX, 'utf8')).bundles[PREP_FX_BUNDLE];
  for (const n of Object.values(PREP_FX)) assert.ok(map.includes(n), n);
});

test('the prep view wires them: drag start / move / drop / end, the state\'s overflow and new bench pieces', () => {
  const src = read('public/js/render/app.js');
  assert.match(src, /warnTiles = tempWarnTiles\(list, src\.bag\);/);
  assert.match(src, /deck: deckFrameOn\(prepPieces, p\.uid\)/);
  assert.match(src, /const hint = placeHintTile\(p, dragState\.from\);/);
  assert.match(src, /setBandTiles\(prepTileFx\(\)\)/);
  assert.match(src, /e\.area !== 'board' && !before\.some\(\(g\) => g\.uid === e\.uid\)\) fxGame\.playOnTile\(PREP_FX_BUNDLE, PREP_FX\.gain, w\)/);
});
