// test/match/ascension-relics-prep.test.js — the 临界 relics about funds, LP, the shop, merges and the ASPD that follows
// what the round spent (feat; server/sim/content/relics.js, docs/rules/sim.md 「임계의 유물」) on the real match path: the
// relic is picked with g.choice, bought with g.buy, fought in the match's own battles (browser-run: the server checks the
// result) and settled. The numbers are read from shared/ascensionRelics.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ascensionRelic } from '../../shared/ascensionRelics.js';
import { buildBattleSpec, createBattleFromSpec, attachLpMeter } from '../../server/sim/spec.js';
import { DataSource } from '../../server/sim/simdata.js';
import { DATA, makeMatch, give, legalTileFor, clearPieces } from './harness.js';
import { bondList } from '../../server/match/bondsMeta.js';

const COIN = 'rogue_1_relic_r11', JADE = 'rogue_1_relic_r13', LUCKY = 'rogue_1_relic_r30', RADIO = 'rogue_1_relic_n17', MEDAL = 'rogue_1_relic_r33',
  INHIBITOR = 'rogue_1_relic_r02', SPEECH = 'rogue_1_relic_r28', INSTALLATION = 'rogue_2_relic_grace_54',
  LAST_TIME = 'rogue_1_relic_q35', DURIN = 'rogue_1_relic_q08', FRISTON = 'rogue_3_relic_fight_29';
const SPENT = ['rogue_1_relic_q26', 'rogue_1_relic_q27', 'rogue_1_relic_q28'];
const V = (id) => ascensionRelic(id).values;
const SOLO = { mode: 'solo', difficulty: 'ABYSS', ruleset: 'ascension', ascension: 1, clientCombat: true, seed: 7 };

/** The picks before round 4's prep, open (`relic`: the only one on offer; null: none). */
function atPick(relic, o = {}) {
  const h = makeMatch({ ...SOLO, ...o }).start();
  assert.ok(h.drive(() => h.m.phase === 'ASCENSION_PICK' && h.m.round === 4, { picks: false }));
  Object.assign(h.ps('p_0'), { lp: 400, bounties: [] });
  h.m.ascensionRelics = () => (relic ? [ascensionRelic(relic)] : []);
  return h;
}
/** Take the relic and go on to the prep. */
function pick(h, relic, pid = 'p_0') {
  const ps = h.ps(pid);
  assert.equal(h.m.handle(pid, { t: 'g.choice', idx: ascensionRelic(relic).grade - 1, choiceId: ps.personalChoice.id }).ok, true);
  assert.equal(ps.personalChoice.kind, 'relic');
  assert.equal(h.m.handle(pid, { t: 'g.choice', idx: 0, choiceId: ps.personalChoice.id }).ok, true);
  assert.deepEqual([ps.personalChoice, ps.relics.map((r) => r.id)], [null, [relic]]);
  assert.ok(h.drive(() => h.m.phase === 'PREP', { ready: false }));
  return ps;
}
const taken = (relic, o) => { const h = atPick(relic, o); return { h, m: h.m, ps: pick(h, relic) }; };
const clear = (ps) => {
  clearPieces(ps, { temp: true });
};
/** Every wave from now on: `n` enemies of its first spawn group. */
function shortWave(m, n) {
  const waveFor = m.waveFor;
  m.waveFor = function (ps) { const w = waveFor.call(this, ps); return w ? { ...w, spawns: n ? [{ ...w.spawns[0], count: n }] : [], actions: [] } : w; };
}
const toRound = (h, r) => { h.drive(() => h.ended || (h.m.phase === 'PREP' && h.m.round === r)); return h; };
const chessOf = (tier, n = 0) => Object.values(DATA.chess).filter((c) => c.visible && !c.isGolden && !c.isDiy && c.tier === tier)[n].chessId;

test('at the pick: funds, LP, the level-up price', () => {
  for (const id of [COIN, JADE]) {
    const h = atPick(id), before = h.ps('p_0').funds;
    assert.equal(pick(h, id).funds, before + V(id).funds);
    h.invariants(); h.m.dispose();
  }
  for (const id of [INHIBITOR, INSTALLATION]) {
    const h = atPick(id), ps = h.ps('p_0');
    ps.lp = h.m.gd.startLp(ps.bandId);
    pick(h, id);
    assert.equal(ps.lp, h.m.gd.startLp(ps.bandId) + V(id).lp, 'past the starting LP');
    h.m.dispose();
  }
  const h = atPick(MEDAL), ps = h.ps('p_0');
  ps.shop.upgradePrice = 5;
  pick(h, MEDAL);
  assert.equal(ps.shop.upgradePrice, 5 - V(MEDAL).cost);
  h.m.dispose();
});

test('维多利亚“废铁”勋章: every level from the pick on, and no offer at the highest level', () => {
  const h = atPick(MEDAL), ps = h.ps('p_0'), { gd } = h.m;
  ps.shop.level = 2;
  ps.shop.upgradePrice = gd.upgradeBase(2);
  pick(h, MEDAL);
  ps.funds = 999;
  for (let lv = 2; lv < gd.maxShopLevel; lv++) {
    assert.equal(ps.shop.upgradePrice, Math.max(0, gd.upgradeBase(lv) - V(MEDAL).cost), `the price of level ${lv + 1}`);
    assert.ok(ps.levelUp().ok);
  }
  assert.equal(ps.shop.level, gd.maxShopLevel);
  h.m.dispose();

  for (const [level, offered] of [[gd.maxShopLevel - 1, true], [gd.maxShopLevel, false]]) {
    const o = atPick(MEDAL), p = o.ps('p_0');
    p.shop.level = level;
    assert.equal(o.m.handle('p_0', { t: 'g.choice', idx: ascensionRelic(MEDAL).grade - 1, choiceId: p.personalChoice.id }).ok, true);
    assert.equal(p.personalChoice?.kind === 'relic' && p.personalChoice.cards.some((c) => c.id === MEDAL), offered, `shop level ${level}`);
    o.m.dispose();
  }
});

test('扼喉之手: no offer to a player who holds 溃决之手, which knocks out the same enemies', () => {
  const THROAT = 'rogue_2_relic_fight_82', OUTBURST = 'rogue_3_relic_hand_3';
  for (const held of [[], [OUTBURST]]) {
    const o = atPick(THROAT), p = o.ps('p_0');
    p.relics = held.map((id) => ({ id, round: 4 }));
    assert.equal(o.m.handle('p_0', { t: 'g.choice', idx: ascensionRelic(THROAT).grade - 1, choiceId: p.personalChoice.id }).ok, true);
    assert.equal(p.personalChoice?.kind === 'relic' && p.personalChoice.cards.some((c) => c.id === THROAT), !held.length, `holding ${held}`);
    o.m.dispose();
  }
});

test('幸运硬币: one more each round start', () => {
  const funds = [null, LUCKY].map((relic) => {
    const h = atPick(relic);
    if (relic) pick(h, relic);
    toRound(h, 5);
    const n = h.ps('p_0').stats.fundsGained; h.m.dispose(); return n;
  });
  assert.equal(funds[1] - funds[0], V(LUCKY).funds);
});

test('一份演讲稿: the round\'s first three operators cost 1 less, down to 0, on top of 远见\'s discount; items do not count', () => {
  const { h, m, ps } = taken(SPEECH);
  assert.deepEqual(V(SPEECH), { count: 3, cost: 1 });
  clear(ps); ps.funds = 100;
  const buy = (i) => { const f = ps.funds; assert.equal(m.handle('p_0', { t: 'g.buy', slot: i }).ok, true); return f - ps.funds; };
  const card = (id, basePrice) => ({ kind: 'chess', id, basePrice, frozen: false, sold: false });
  const item = Object.values(DATA.items).find((x) => x.itemType === 'EQUIP' && !x.isGolden && m.itemPool.canGain(x.itemId ?? x.id));
  const plain = Object.values(DATA.chess).filter((c) => c.visible && !c.isGolden && !c.isDiy && c.tier === 2 && !c.bonds.includes('visiShip'));
  const stock = () => { ps.shop.kinds = ['item', 'chess', 'chess', 'chess', 'chess']; ps.shop.slots = [{ kind: 'item', id: item.itemId ?? item.id, basePrice: 2, frozen: false, sold: false }, ...[1, 3, 3, 3].map((p, i) => card(plain[i].chessId, p))]; };
  const shown = () => ps.privateView().shop.slots.map((s) => s.price);
  stock();
  assert.deepEqual(shown(), [2, 0, 2, 2, 2]);
  assert.deepEqual([0, 1, 2, 3, 4].map(buy), [2, 0, 2, 2, 3], 'the one bought for 0 is one of the three');
  toRound(h, 5);
  stock();
  assert.deepEqual(shown(), [2, 0, 2, 2, 2], 'again in the next round');

  // 远见 at 150 layers: every operator −1, the relic's −1 after it
  clear(ps); ps.funds = 100;
  for (const c of Object.values(DATA.chess).filter((x) => x.visible && !x.isGolden && !x.isDiy && x.bonds.includes('visiShip')).slice(0, 2)) give(m, ps, c.chessId, 'hand');
  assert.ok(ps.bonds.visiShip.active);
  ps.addLayers('visiShip', 150);
  ps.shop.kinds = Array(5).fill('chess');
  ps.shop.slots = [1, 2, 3, 4, 4].map((p, i) => card(plain[i].chessId, p));
  assert.deepEqual(shown(), [0, 0, 1, 2, 2]);
  assert.deepEqual([1, 2, 3, 4].map(buy), [0, 1, 2, 3], 'the fourth has 远见\'s discount only');
  m.dispose();
});

test('罗德岛战术电台: the promotion reward offers four operators', () => {
  const counts = [null, RADIO].map((relic) => {
    const h = atPick(relic), ps = h.ps('p_0');
    if (relic) pick(h, relic);
    clear(ps); ps.offers = [];
    const id = chessOf(1);
    for (let i = 0; i < h.m.gd.mergeCount(id); i++) ps.acquireChess(id);
    assert.equal(ps.offers[0].source, 'merge');
    const slots = ps.offers[0].slots; assert.equal(new Set(slots.map((s) => s.id)).size, slots.length);
    h.m.dispose(); return slots.length;
  });
  assert.deepEqual(counts, [3, V(RADIO).choices]);
});

test('立体艺术装置: LP after every battle, but none that would keep a player in', () => {
  const { h, m, ps } = taken(INSTALLATION);
  clear(ps); shortWave(m, 3);
  ps.lp = 20;
  toRound(h, 5);
  assert.equal(ps.lp, 20 - 3 + V(INSTALLATION).each);
  ps.lp = 3;
  h.drive(() => h.ended || m.round > 5);
  assert.equal(ps.alive, false);
  m.dispose();
});

test('“时光之末”: once, LP out leaves 3 LP; the second time the player is out', () => {
  const { h, m, ps } = taken(LAST_TIME);
  clear(ps); shortWave(m, 3);
  ps.lp = 2;
  toRound(h, 5);
  assert.deepEqual([ps.alive, ps.lp], [true, V(LAST_TIME).lp]);
  h.invariants();
  h.drive(() => h.ended || m.round > 5);
  assert.deepEqual([ps.alive, ps.lp, ps.eliminatedRound], [false, 0, 5]);
  m.dispose();
});

test('ASPD for all: what the round spent, the perfect battles since the pick', () => {
  const aspd = (m, ps) => {
    const b = createBattleFromSpec(JSON.parse(JSON.stringify(buildBattleSpec({ battleId: 'x', ...m._normalOpts(ps), data: m.ds }))), new DataSource(DATA, null), { recordEvents: false, quiet: true });
    assert.deepEqual(b.errors ?? [], []);
    const ops = b.allyUnits.filter((u) => u.kind === 'op' && u.ownerId === ps.playerId);
    assert.ok(ops.length);
    return ops.map((u) => u.s.aspd);
  };
  const plus = (m, ps, relics) => { const held = ps.relics; ps.relics = []; const base = aspd(m, ps); ps.relics = relics ?? held; return aspd(m, ps).map((x, i) => Math.round((x - base[i]) * 1e6) / 1e6); };
  for (const id of SPENT) {
    const { m, ps } = taken(id);
    clear(ps);
    for (const c of [chessOf(1), chessOf(2)]) give(m, ps, c, 'board', legalTileFor(m, ps, c));
    ps.funds = 50; ps.round.spent = 0;
    assert.deepEqual(plus(m, ps), [0, 0]);
    ps.spend(V(id).funds * 3 + V(id).funds - 1);
    assert.deepEqual(plus(m, ps), [3 * V(id).aspd, 3 * V(id).aspd]);
    m.dispose();
  }
  const { h, m, ps } = taken(FRISTON);
  shortWave(m, 0);
  toRound(h, 6);
  assert.equal(ps.relics.find((r) => r.id === FRISTON).perfects, 2);
  clear(ps); give(m, ps, chessOf(1), 'board', legalTileFor(m, ps, chessOf(1)));
  assert.deepEqual(plus(m, ps), [2 * V(FRISTON).aspd]);
  assert.deepEqual(plus(m, ps, [{ id: FRISTON, round: 4, perfects: 9 }]), [V(FRISTON).max * V(FRISTON).aspd]);
  m.dispose();
});

test('Friston.P in co-op: a battle whose leaks the 联防 all stopped counts, one with an enemy through or a mate\'s perfect one does not', () => {
  const why = 'docs/rules/sim.md 「임계의 유물」 「Friston.P」: server/match/match/settle.js `saved`';
  const strong = Object.values(DATA.chess).filter((c) => c.visible && c.isGolden && !c.isDiy && c.tier >= 5).slice(0, 8).map((c) => c.chessId);
  // [who leaks, the helper has a board, the LP both lose, what p_0's and p_1's relics count]
  for (const [leaker, defended, losses, counts] of [['p_0', true, [0, 0], [1, 1]], ['p_0', false, [3, 0], [0, 1]], ['p_1', false, [0, 3], [1, 0]]]) {
    const h = makeMatch({ ...SOLO, mode: 'coop', humans: 2, bots: 0 }).start(), { m } = h, pids = ['p_0', 'p_1'];
    h.drive(() => m.phase === 'PREP' && m.round === 2);
    const waveFor = m.waveFor;
    m.waveFor = function (ps) { const w = waveFor.call(this, ps); return w ? { ...w, spawns: ps.playerId === leaker ? [{ ...w.spawns[0], count: 3 }] : [], actions: [] } : w; };
    for (const pid of pids) { m.takeRelic(h.ps(pid), ascensionRelic(FRISTON)); clear(h.ps(pid)); }
    const helper = h.ps(leaker === 'p_0' ? 'p_1' : 'p_0');
    if (defended) for (const c of strong) give(m, helper, c, 'board', legalTileFor(m, helper, c));
    h.drive(() => m.phase === 'SETTLE' && m.round === 2);
    assert.equal(m.lastResults.get(leaker).leaked.length, 3, 'the own battle leaked');
    assert.ok(m.uniteResultView, 'the 联防 ran');
    assert.deepEqual(pids.map((p) => m.roundLossesView[p]), losses);
    assert.deepEqual(pids.map((p) => h.ps(p).relics.find((r) => r.id === FRISTON).perfects ?? 0), counts, why);
    assert.equal(h.ps(leaker).stats.perfectRounds, h.ps(helper.playerId).stats.perfectRounds - 1, 'the leaker\'s battle is still not a perfect one');
    m.dispose();
  }
});

test('《杜林地上环游记》: the first leaks of a battle cost no LP — a browser\'s result may say so for that many, not more', () => {
  const free = V(DURIN).leaks;
  for (const [n, loss] of [[free + 2, 2], [free, 0]]) {
    const { h, m, ps } = taken(DURIN);
    clear(ps); shortWave(m, n); ps.lp = 20;
    h.drive(() => m.phase === 'SETTLE' && m.round === 4);
    const r = m.lastResults.get('p_0');
    assert.deepEqual([ps.lp, r.leaked.length, r.perfect], [20 - loss, n, loss === 0]);
    assert.equal(ps.stats.perfectRounds > 0 && ps.winStreak > 0, loss === 0);
    assert.ok(!h.logs.warn.some((w) => /uncounted leak/.test(w)), h.logs.warn.join('\n'));
    m.dispose();
  }
  const cheat = { p_0: { tamper: (result) => { for (const l of result.perPlayer.p_0?.leaked ?? []) l.counted = false; if (result.perPlayer.p_0) result.perPlayer.p_0.perfect = true; return result; } } };
  const { h, m, ps } = taken(DURIN, { perPlayer: cheat });
  clear(ps); shortWave(m, free + 2); ps.lp = 20;
  h.drive(() => m.phase === 'SETTLE' && m.round === 4);
  assert.equal(ps.lp, 18, 'the server fought it again');
  m.dispose();
});

test('《杜林地上环游记》 in a boss field and in 联防', () => {
  const { m, ps } = taken(DURIN), n = V(DURIN).leaks + 2;
  const enemyKey = m._normalOpts(ps).spawns.find((s) => s.enemyKey).enemyKey;
  const lost = (kind) => {
    const spec = buildBattleSpec({ battleId: 'x', ...m._normalOpts(ps), kind, data: m.ds });
    const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), new DataSource(DATA, null), { recordEvents: false, quiet: true });
    const meter = attachLpMeter(b);
    b.start();
    for (let i = 0; i < n; i++) b.leak(b.spawnEnemy(enemyKey, { routeIndex: spec.spawns[0].routeIndex, sourcePlayerId: ps.playerId }));
    return meter.lp;
  };
  assert.deepEqual([lost('boss'), lost('hidden'), lost('unite')], [2, 2, n]);
  m.dispose();
});

test('Max HP → 坚守, DEF → 助力: a relic is one more member once a real one is on the board, and the relics add up', () => {
  const why = 'docs/rules/sim.md 「임계의 유물」 「맹약 인원수」: server/match/bondsMeta.js relicMembers';
  const [HEMO, KIT, DEVICE, SHIELD, MIRROR, STEAM] = ['a20', 'a21', 'a22', 'a11', 'a12', 'a13'].map((x) => `rogue_1_relic_${x}`);
  const state = (ps, id) => { const b = ps.bonds[id]; return [b.count, b.tier, b.relic ?? 0]; };
  const put = (m, ps, c) => give(m, ps, c, 'board', legalTileFor(m, ps, c));
  const members = (bond) => DATA.bonds[bond].visibleMembers;
  {
    const { h, m, ps } = taken(KIT);
    clear(ps);
    assert.deepEqual(state(ps, 'steadShip'), [0, 0, 0], `no 坚守 operator on the board: the relic counts nothing (${why})`);
    put(m, ps, members('steadShip')[0]);
    assert.deepEqual(state(ps, 'steadShip'), [2, 1, 1], why);
    m.takeRelic(ps, ascensionRelic(HEMO));
    assert.deepEqual(state(ps, 'steadShip'), [2, 1, 1], `the grade 1 relic is Max HP alone (${why})`);
    m.takeRelic(ps, ascensionRelic(DEVICE));
    assert.deepEqual(state(ps, 'steadShip'), [3, 2, 2], `two relics: two more (${why})`);
    assert.equal(bondList(m.gd, ps.bondsView(), { full: true }).find((b) => b.bondId === 'steadShip').relic, 2, 'the view says where the count is from');
    assert.equal(ps.bonds.deputShip.count, 0, 'another bond: untouched');
    h.invariants(); m.dispose();
  }
  {
    const { h, m, ps } = taken(MIRROR);
    clear(ps);
    const op = members('deputShip')[0];
    put(m, ps, op);
    assert.deepEqual(state(ps, 'deputShip'), [2, 1, 1], why);
    m.takeRelic(ps, ascensionRelic(SHIELD));
    assert.deepEqual(state(ps, 'deputShip'), [2, 1, 1], `the grade 1 relic is DEF alone (${why})`);
    m.takeRelic(ps, ascensionRelic(STEAM));
    assert.deepEqual(state(ps, 'deputShip'), [3, 2, 2], `助力's second stage counts the relics too (${why})`);
    const before = ps.layers.deputShip ?? 0;
    shortWave(m, 0);
    toRound(h, 5);
    assert.ok(ps.layers.deputShip >= before + DATA.bonds.deputShip.bb.more_layer, `active with one real member, its layers at the end of the prep: ${ps.layers.deputShip}`);
    h.invariants(); m.dispose();
  }
});
