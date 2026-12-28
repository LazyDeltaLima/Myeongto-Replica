// What a prep drop onto an occupied tile or slot does (docs/rules/ui.md 「준비 단계의 놓기와 맞바꾸기」), on the server
// (player/placement.js move, player/items.js useArt), on the page (ui/gameLogic/placement.js canPlace) and for the bots'
// 画卷. Both sides read shared/drop.js; what can still differ is the state each hands it, which the piece × target sweep sees.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ERR, GEO } from '../../shared/constants.js';
import { canPlace as tileOk, legalTiles, tileKey, FIELD } from '../../server/match/board.js';
import { botPrep } from '../../server/match/bot.js';
import { placementContext, canPlace } from '../../public/js/ui/gameLogic.js';
import { retreatSlot } from '../../public/js/ui/gameLogic/facing.js';
import { DATA, makeMatch, give, giveItem, chessOfTier, checkInvariants } from './harness.js';

const VIGIL = 'chess_char_3_19_a'; // 伺夜: her 狼群 is a summon placed by hand
const WOLF = 'token_10028_vigil_wolf';
const SCROLL = 'chess_item_6_02_m'; // 画卷
const POINTER = 'chess_item_6_03_m'; // 教鞭
const OK = { ok: true };

function prep() {
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 11 }).start();
  h.toPrep(1);
  h.setStage('act2autochess_m01');
  const { m } = h;
  const ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.temp.fill(null);
  ps.recompute();
  const pick = (/** @type {string} */ position, n = 0) => chessOfTier(1, (c) => c.position === position && !c.isDiy && !m.gd.placeableTokens(c.chessId, null).length).filter((id) => m.pool.has(id))[n];
  const melee = give(m, ps, pick('MELEE')), melee2 = give(m, ps, pick('MELEE', 1)), ranged = give(m, ps, pick('RANGED'));
  const vigil = give(m, ps, VIGIL);
  // two 高台 / ground tiles of the stage, 伺夜 on the ground with her range ahead
  const ground = legalTiles(ps.deployMap(), 'melee');
  const high = legalTiles(ps.deployMap(), 'high');
  return { h, m, ps, melee, melee2, ranged, vigil, ground, high };
}
const move = (m, uid, to) => m.handle('p_0', { t: 'g.move', uid, to });
const at = ([row, col]) => ({ area: 'board', row, col });
const slot = (idx) => ({ area: 'hand', idx });
const stack = (ps) => [...ps.hand, ...ps.temp].find((p) => p && p.kind === 'token' && p.id === WOLF);
const inHand = (ps, piece) => ps.hand.some((p) => p?.uid === piece.uid);
const ctxOf = (m, ps) => placementContext({
  priv: ps.privateView(), stage: m.stage, editable: true, field: 'normal',
  getChess: (id) => DATA.chess[id] ?? null, getToken: (id) => DATA.tokens[id] ?? null, getItem: (id) => DATA.items[id] ?? null,
});
/** 伺夜 on the board and her 狼群 on a tile of her range; another free tile of it. */
function withWolf(s) {
  const { m, ps, vigil, ground } = s;
  for (const t of ground) {
    assert.deepEqual(move(m, vigil.uid, at(t)), OK);
    const wolf = stack(ps);
    const free = ground.filter(([r, c]) => ps._legal(wolf, r, c) && !ps.board.has(tileKey(r, c)));
    if (free.length < 2) continue;
    assert.deepEqual(move(m, wolf.uid, at(free[0])), OK);
    return { vigilAt: t, wolfAt: free[0], free: free[1], wolf: ps.board.get(tileKey(...free[0])) };
  }
  throw new Error('no tile gives 伺夜 two free tiles for her 狼群');
}

test('a withdrawal onto a taken slot takes the first free one: no swap with the bench card', () => {
  const { m, ps, melee, melee2, ground } = prep();
  assert.deepEqual(move(m, melee.uid, at(ground[0])), OK);
  const idx = ps.hand.indexOf(melee2);
  assert.deepEqual(move(m, melee.uid, slot(idx)), OK);
  assert.equal(ps.hand[idx].uid, melee2.uid, 'the bench card stays');
  assert.ok(inHand(ps, melee));
  assert.equal(ps.board.size, 0);
  checkInvariants(m);
  m.dispose();
});

test('the first free slot is the rightmost of the map shown: slot 9 down, on the right half of the boss field slot 0 up', () => {
  const h = makeMatch({ mode: 'coop', difficulty: 'NORMAL', humans: 2, seed: 5, fake: true }).start();
  h.setStage('act2autochess_m01');
  h.toPrep(14);
  const { m } = h;
  for (const [pid, field, first] of /** @type {const} */ ([['p_0', 'bossL', 9], ['p_1', 'bossR', 0]])) {
    const ps = h.ps(pid), step = first ? -1 : 1;
    assert.equal(m.deployFieldOf(ps), field);
    for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
    ps.board.clear(); ps.hand.fill(null); ps.temp.fill(null);
    ps.recompute();
    const [a, b, c] = chessOfTier(1, (x) => x.position === 'MELEE' && !x.isDiy && !m.gd.placeableTokens(x.chessId, null).length)
      .filter((id) => m.pool.has(id)).slice(0, 3).map((id) => ps.acquireChess(id));
    // a gain without a place
    assert.deepEqual([a, b, c].map((p) => ps.hand.indexOf(p)), [first, first + step, first + 2 * step], `${field}: gains`);
    const [t1] = legalTiles(ps.deployMap(), 'melee');
    // a withdrawal onto a taken slot, and the slot the 撤退 button sends
    assert.deepEqual(m.handle(pid, { t: 'g.move', uid: a.uid, to: at(t1) }), OK);
    const ctx = placementContext({ priv: ps.privateView(), stage: DATA.stages.act2autochess_m01, editable: true, field,
      getChess: (id) => m.gd.chess(id), getToken: (id) => m.gd.token(id), getItem: (id) => m.gd.item(id) });
    assert.deepEqual(retreatSlot(ctx, a.uid), slot(first), `${field}: the button`);
    assert.deepEqual(m.handle(pid, { t: 'g.move', uid: a.uid, to: slot(first + step) }), OK);
    assert.equal(ps.hand[first], a, `${field}: onto a taken slot`);
    // the temp row fills and empties in the same order
    const items = Object.keys(DATA.items).filter((id) => id.endsWith('_e_a')); // all different: two alike would merge
    while (ps.hand.includes(null)) giveItem(m, ps, /** @type {string} */ (items.pop()));
    const [x, y] = items.splice(0, 2).map((id) => { const p = ps.newPiece('item', id); ps.stow(p); return p; });
    const t0 = first ? GEO.TEMP_SIZE - 1 : 0;
    assert.deepEqual([ps.temp[t0], ps.temp[t0 + step]].map((p) => p?.uid), [x.uid, y.uid], `${field}: the temp row`);
    assert.deepEqual(m.handle(pid, { t: 'g.sell', uid: b.uid }), OK);
    assert.equal(ps.hand[first + step]?.uid, x.uid, `${field}: the first temp piece takes the freed slot`);
  }
  checkInvariants(m);
  m.dispose();
});

test('a full hand refuses a withdrawal: onto an operator, onto its own summon stack, and a summon whose stack is there', () => {
  const s = prep();
  const { m, ps, vigil } = s;
  const { wolf } = withWolf(s);
  if (!stack(ps)) ps._returnToken(ps.newPiece('token', WOLF, { count: 1, ownerUid: vigil.uid }));
  while (ps.hand.includes(null)) giveItem(m, ps, 'chess_item_5_01_e_a');
  const before = JSON.stringify([...ps.board.values()].map((p) => p.uid));
  const ctx = ctxOf(m, ps);
  for (let i = 0; i < GEO.HAND_SIZE; i++) for (const p of [vigil, wolf]) {
    assert.equal(canPlace(ctx, p.uid, slot(i)).code, 'HAND_FULL');
    assert.deepEqual(move(m, p.uid, slot(i)), { error: ERR.HAND_FULL });
  }
  assert.equal(JSON.stringify([...ps.board.values()].map((p) => p.uid)), before);
  m.dispose();
});

test('operator onto operator: a swap, or — when the occupant may not stand on the source tile — the occupant to the hand', () => {
  const { m, ps, melee, melee2, ranged, ground, high } = prep();
  assert.deepEqual(move(m, melee.uid, at(ground[0])), OK);
  assert.deepEqual(move(m, melee2.uid, at(ground[1])), OK);
  assert.deepEqual(move(m, melee2.uid, at(ground[0])), OK);
  assert.equal(ps.board.get(tileKey(...ground[1])).uid, melee.uid, 'both may stand there: swapped');
  assert.deepEqual(move(m, ranged.uid, at(high[0])), OK);
  assert.deepEqual(move(m, ranged.uid, at(ground[0])), OK);
  assert.equal(ps.board.get(tileKey(...ground[0])).uid, ranged.uid);
  assert.equal(ps.board.has(tileKey(...high[0])), false);
  assert.ok(inHand(ps, melee2), 'a melee operator cannot take the 高台');
  checkInvariants(m);
  m.dispose();
});

test('an operator dropped on a summon sends it back to its stack, not onto the old tile', () => {
  const s = prep();
  const { m, ps, melee, ground } = s;
  const { wolf, wolfAt } = withWolf(s);
  const from = ground.find(([r, c]) => !ps.board.has(tileKey(r, c)));
  assert.deepEqual(move(m, melee.uid, at(from)), OK);
  assert.deepEqual(move(m, melee.uid, at(wolfAt)), OK);
  assert.equal(ps.board.get(tileKey(...wolfAt)).uid, melee.uid);
  assert.equal(ps.board.has(tileKey(...from)), false);
  assert.equal(ps.find(wolf.uid)?.area === 'board', false);
  assert.ok(stack(ps));
  checkInvariants(m);
  m.dispose();
});

test('a summon dropped on an operator, from the board or the hand, takes the tile and the operator goes to the hand; never its own summoner\'s', () => {
  for (const from of ['board', 'hand']) {
    const s = prep();
    const { m, ps, melee } = s;
    const { wolf, wolfAt, vigilAt, free } = withWolf(s);
    if (from === 'hand') assert.deepEqual(move(m, wolf.uid, slot(ps.hand.indexOf(null))), OK);
    const token = from === 'hand' ? stack(ps) : wolf;
    assert.deepEqual(move(m, melee.uid, at(free)), OK);
    assert.equal(canPlace(ctxOf(m, ps), token.uid, at(vigilAt)).ok, false);
    assert.deepEqual(move(m, token.uid, at(vigilAt)).error, ERR.BAD_TILE, 'its own summoner');
    assert.equal(canPlace(ctxOf(m, ps), token.uid, at(free)).ok, true);
    assert.deepEqual(move(m, token.uid, at(free)), OK);
    assert.equal(ps.board.get(tileKey(...free)).id, WOLF);
    assert.equal(ps.board.has(tileKey(...wolfAt)), false);
    assert.ok(inHand(ps, melee), from);
    checkInvariants(m);
    m.dispose();
  }
});

test('an Art goes on a deployable tile with no piece on it, on the server and on the page', () => {
  const s = prep();
  const { m, ps, ranged, high } = s;
  withWolf(s);
  assert.deepEqual(move(m, ranged.uid, at(high[0])), OK);
  const art = giveItem(m, ps, POINTER);
  const ctx = ctxOf(m, ps);
  const seen = { free: 0, piece: 0, none: 0 };
  for (let r = FIELD.r0; r <= FIELD.r1; r++) for (let c = FIELD.c0; c <= FIELD.c1; c++) {
    const deployable = tileOk(ps.deployMap(), 'all', r, c);
    const taken = ps.board.has(tileKey(r, c));
    seen[taken ? 'piece' : deployable ? 'free' : 'none']++;
    assert.equal(canPlace(ctx, art.uid, at([r, c])).ok, deployable && !taken, `${r},${c}`);
    if (!deployable || taken) assert.equal(m.handle('p_0', { t: 'g.art', itemUid: art.uid, row: r, col: c }).error, ERR.BAD_TILE, `${r},${c}`);
  }
  assert.ok(seen.free && seen.piece >= 3 && seen.none, JSON.stringify(seen));
  const free = legalTiles(ps.deployMap(), 'all').find(([r, c]) => !ps.board.has(tileKey(r, c)));
  assert.deepEqual(m.handle('p_0', { t: 'g.art', itemUid: art.uid, row: free[0], col: free[1] }), OK);
  m.dispose();
});

test('the client\'s canPlace says what the server does, for every piece × every tile and hand slot', () => {
  const s = prep();
  const { m, ps, melee, ranged, ground, high } = s;
  withWolf(s);
  const free = ground.find(([r, c]) => !ps.board.has(tileKey(r, c)));
  assert.deepEqual(move(m, melee.uid, at(free)), OK);
  assert.deepEqual(move(m, ranged.uid, at(high[0])), OK);
  const copy = (p) => p && { ...p, items: p.items && [...p.items] };
  const saved = { board: [...ps.board].map(([k, p]) => [k, copy(p)]), hand: ps.hand.map(copy), temp: ps.temp.map(copy) };
  const restore = () => {
    ps.board.clear();
    for (const [k, p] of saved.board) ps.board.set(k, copy(p));
    saved.hand.forEach((p, i) => { ps.hand[i] = copy(p); });
    ps.temp.length = saved.temp.length;
    saved.temp.forEach((p, i) => { ps.temp[i] = copy(p); });
    ps.recompute();
  };
  const targets = [...Array(GEO.HAND_SIZE).keys()].map(slot);
  for (let r = FIELD.r0; r <= FIELD.r1; r++) for (let c = FIELD.c0; c <= FIELD.c1; c++) targets.push(at([r, c]));
  let ok = 0, no = 0;
  for (const { uid, id } of [...saved.board.map(([, p]) => p), ...saved.hand.filter(Boolean)]) {
    for (const to of targets) {
      restore();
      const want = canPlace(ctxOf(m, ps), uid, to);
      if (want.code === 'ALREADY') continue;
      const got = move(m, uid, to);
      assert.equal(got.ok === true, want.ok, `${id} → ${JSON.stringify(to)}: client ${JSON.stringify(want)}, server ${JSON.stringify(got)}`);
      if (want.ok) ok++; else no++;
    }
  }
  assert.ok(ok > 50 && no > 50, `${ok} / ${no}`);
  m.dispose();
});

test('a bot uses 画卷 from a free tile beside its operator', () => {
  const { m, ps, melee, ground } = prep();
  assert.deepEqual(move(m, melee.uid, at(ground[0])), OK);
  giveItem(m, ps, SCROLL);
  const calls = [];
  const use = ps.useArt;
  ps.useArt = function (...a) { const taken = this.board.has(tileKey(a[1], a[2])); const res = use.apply(this, a); calls.push({ taken, res }); return res; };
  botPrep(m, ps);
  assert.ok(calls.some((c) => c.res.ok === true), JSON.stringify(calls));
  assert.ok(calls.every((c) => !c.taken));
  m.dispose();
});
