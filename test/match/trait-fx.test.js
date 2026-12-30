// m.trait (docs/rules/fx.md 「특질 발동 이펙트」): 规程's prep 特质 effect — the owner's live { uid, fx } when a piece's
// 特质 runs and changes something: 雪猎 (「获得时」 谢拉格·精准 layers, a bond 特质 → map_v079_buff01) on a real g.buy and when
// its 「获得时」 runs again (铃兰's 指令: the dispatcher's triggerGarrisons); 投资人's repeat is one; a 特质 whose condition
// fails (「若同一行有3名干员」 short of three) sends nothing (a maintainer decision, provisional); a shop price (onPrice)
// sends nothing; the default season sends its bond 特质 (the light that flies
// to the bond bar) and no other. A gain of a piece that is no 特质's (its equipment, a strategy that picks it) sends one too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACT3_ON_BASE_FIELD } from '../helpers/seasonPieces.js';
import { makeMatch, give, giveItem, legalTileFor } from './harness.js';
import { tileKey } from '../../server/match/board.js';
import { registryFor } from '../../server/match/effectsMeta.js';
import { S2C } from '../../shared/protocol.js';

const REG = registryFor(ACT3_ON_BASE_FIELD);
const traits = (h) => h.sent.filter(([, msg]) => msg.t === 'm.trait');
const SNOW = 'chess_char_2_05_a'; // 雪猎 garrison_51_a: <获得时>【谢拉格】【精准】层数+4

function act3(t) {
  const h = makeMatch({ mode: 'solo', humans: 1, seed: 43, registry: REG, fake: true, data: ACT3_ON_BASE_FIELD, season: 'act3autochess' }).start();
  t.after(() => h.m.dispose());
  h.toPrep(1, { band: 'band_amiya' });
  const ps = h.ps('p_0');
  ps.funds = 50;
  h.sent.length = 0;
  return { h, m: h.m, ps };
}
const buy = (m, ps, id) => {
  ps.shop.slots[0] = { kind: 'chess', id, basePrice: m.gd.chessPrice(id), frozen: false, sold: false };
  return m.handle(ps.playerId, { t: 'g.buy', slot: 0 });
};

test('m.trait is a server message type', () => {
  assert.ok(S2C.includes('m.trait'));
});

test('规程: buying 雪猎 sends its owner one m.trait with the bought piece and the chain link', (t) => {
  const { h, m, ps } = act3(t);
  assert.ok(buy(m, ps, SNOW).ok);
  const p = [...ps.hand, ...ps.board.values()].find((x) => x && x.id === SNOW);
  assert.ok(p);
  assert.deepEqual(traits(h), [['p_0', { t: 'm.trait', uid: p.uid, fx: 'map_v079_buff01' }]]);
  assert.equal(h.bc.some((msg) => msg.t === 'm.trait'), false, 'never broadcast');
  // the shop reads prices (onPrice) on every view: no event
  ps.privateView(); m.publicView();
  assert.equal(traits(h).length, 1);
});

test('规程: running 雪猎\'s 「获得时」 again (铃兰\'s 指令) sends it again; 投资人\'s ×2 is one effect', (t) => {
  const { h, m, ps } = act3(t);
  const p = give(m, ps, SNOW, 'hand');
  h.sent.length = 0;
  assert.ok(m.dispatcher.triggerGarrisons(ps, p, 'SERVER_GAIN') > 0);
  assert.deepEqual(traits(h), [['p_0', { t: 'm.trait', uid: p.uid, fx: 'map_v079_buff01' }]]);
  ps.bondCountBonus.investShip = 12; ps.recompute();
  assert.ok(ps.bonds.investShip?.active);
  h.sent.length = 0;
  const before = ps.layers.kjeragShip ?? 0;
  m.dispatcher.triggerGarrisons(ps, p, 'SERVER_GAIN');
  assert.equal((ps.layers.kjeragShip ?? 0) - before, 8, 'ran twice');
  assert.equal(traits(h).length, 1);
});

test('规程: a 特质 whose condition fails sends nothing; the same 特质 that takes effect sends it (garrison_61)', (t) => {
  const { h, m, ps } = act3(t);
  // garrison_61_a: <进入休整期时>若同一行有3名干员，获得1个… (SERVER_POOL_CHAR, conditionkey character_same_row)
  const id = 'chess_char_5_09_a';
  assert.equal(m.gd.garrison('garrison_61_a').bbStr.conditionkey, 'character_same_row');
  for (const p of [...ps.board.values()]) ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const [r, c] = [10, 4];
  const me = give(m, ps, id, 'board', [r, c]);
  const mine = () => traits(h).filter(([, msg]) => msg.uid === me.uid);
  h.sent.length = 0;
  const hand0 = JSON.stringify(ps.hand.map((p) => p && p.id));
  m.dispatch(ps, 'onPrepStart', {});
  assert.equal(JSON.stringify(ps.hand.map((p) => p && p.id)), hand0, 'alone in its row: nothing gained');
  assert.deepEqual(mine(), []);
  give(m, ps, 'chess_char_1_01_a', 'board', [r, c + 1]);
  give(m, ps, 'chess_char_1_02_a', 'board', [r, c + 2]);
  assert.ok(ps.board.has(tileKey(r, c + 2)));
  h.sent.length = 0;
  m.dispatch(ps, 'onPrepStart', {});
  assert.notEqual(JSON.stringify(ps.hand.map((p) => p && p.id)), hand0, 'three in its row: an operator gained');
  assert.deepEqual(mine(), [['p_0', { t: 'm.trait', uid: me.uid, fx: m.gd.garrison('garrison_61_a').eventEffect }]]);
});

test('the default season: 角峰\'s 获得时 raises two bonds and sends one m.trait, the light to the bond bar', (t) => {
  const h = makeMatch({ mode: 'coop', humans: 2, fake: true }).start().toPrep(1);
  t.after(() => h.m.dispose());
  const p = h.ps('p_0');
  p.funds = 20;
  h.sent.length = 0;
  assert.ok(buy(h.m, p, 'chess_char_1_02_a').ok); // 角峰 <获得时> 自身所属盟约层数+2
  assert.ok(h.sent.some(([, msg]) => msg.t === 'm.layer'), 'the 特质 ran');
  assert.equal(h.sent.filter(([, msg]) => msg.t === 'm.layer').length, 2);
  const piece = [...p.hand, ...p.board.values()].find((x) => x && x.id === 'chess_char_1_02_a');
  assert.deepEqual(traits(h), [['p_0', { t: 'm.trait', uid: piece.uid, fx: 'common_067_trail_01' }]]);
});

test('规程: a gain of one piece that is no 特质\'s — 但书\'s 指令, 卫戍推荐信, 华法琳 — sends one m.trait per piece, whatever the bonds; none for a gain that added nothing', (t) => {
  const { h, m, ps } = act3(t);
  const LINK = 'map_v079_buff01';
  for (const l of [...ps.board.keys()]) ps.board.delete(l);
  const p = give(m, ps, SNOW, 'board', legalTileFor(m, ps, SNOW));
  for (const b of ['kjeragShip', 'preciShip']) ps.bondCountBonus[b] = 12;
  ps.recompute();
  assert.ok(ps.bonds.kjeragShip.active && ps.bonds.preciShip.active, 'premise: two active bonds');
  const mine = () => traits(h).map(([to, msg]) => [to, msg.uid, msg.fx]);

  m.round = 4; // its stage unlocks
  ps.bandId = 'band_jenga'; ps.counters = {};
  h.sent.length = 0;
  assert.deepEqual(m.handle(ps.playerId, { t: 'g.bandSkill', uid: p.uid }), { ok: true });
  assert.ok(h.sent.filter(([, msg]) => msg.t === 'm.layer').length >= 2, 'the bonds rose');
  assert.deepEqual(mine(), [[ps.playerId, p.uid, LINK]]);

  ps.bandId = 'band_amiya';
  p.items.push(giveItem(m, ps, 'chess_item_2_08_e_a'));
  h.sent.length = 0;
  m.dispatch(ps, 'onPrepEnd', {});
  assert.deepEqual(mine(), [[ps.playerId, p.uid, LINK]], '卫戍推荐信: its wearer');
  p.items.length = 0;

  ps.bandId = 'band_takecare';
  h.sent.length = 0;
  m.dispatch(ps, 'onPrepEnd', {});
  assert.deepEqual(mine(), [[ps.playerId, p.uid, LINK]], '华法琳: the operator picked');

  for (const b of Object.keys(ps.layers)) ps.layers[b] = 999;
  h.sent.length = 0;
  m.dispatch(ps, 'onPrepEnd', {});
  assert.deepEqual(mine(), [], 'at the cap nothing rises');
});

test('the default season: 随身身份牌 sends the light over the operator it was used on', (t) => {
  const h = makeMatch({ mode: 'coop', humans: 2, fake: true }).start().toPrep(1);
  t.after(() => h.m.dispose());
  const ps = h.ps('p_0'), p = give(h.m, ps, 'chess_char_1_02_a', 'board', legalTileFor(h.m, ps, 'chess_char_1_02_a'));
  const tag = giveItem(h.m, ps, 'chess_item_1_04_e_a');
  h.sent.length = 0;
  assert.ok(h.m.handle('p_0', { t: 'g.equip', itemUid: tag.uid, targetUid: p.uid }).ok);
  assert.ok(h.sent.some(([, msg]) => msg.t === 'm.layer'), 'the bonds rose');
  assert.deepEqual(traits(h), [['p_0', { t: 'm.trait', uid: p.uid, fx: 'common_067_trail_01' }]]);
});
