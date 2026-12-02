// 卫戍协议：规程's 特质 that the 2026-12-02 tables (V3_1_1) gave new ids, garrison_238 … 252, plus 老鲤's garrison_40: every
// one reuses an effect key and an event hook the season already had (tools/season-coverage.mjs: no new key), so these
// tests pin that the new records' numbers, bonds and hand / board conditions do what their texts say — prep side
// through a real match on the season's data, battle side on synthetic operators carrying the ids.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACT3, ACT3_ON_BASE_FIELD } from '../helpers/seasonPieces.js';
import { makeMatch, give, legalTileFor } from '../match/harness.js';
import { registryFor } from '../../server/match/effectsMeta.js';
import { collectViolations } from '../../server/match/invariants.js';
import { makeBattle, chessRec, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { DataSource, getDefaultSource } from '../../server/sim/simdata.js';

const REG = registryFor(ACT3_ON_BASE_FIELD);
const G = (gid) => ACT3.garrisons[gid];

function setup({ seed = 43, active = [] } = {}) {
  const h = makeMatch({ mode: 'solo', humans: 1, seed, registry: REG, fake: true, data: ACT3_ON_BASE_FIELD, season: 'act3autochess' }).start();
  h.toPrep(1, { band: 'band_amiya' });
  const m = h.m;
  const ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean), ...ps.temp.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.temp.fill(null); ps.offers.length = 0;
  ps.funds = 50; ps.layers = {}; ps.pendingFunds = 0; ps.shop.freeRefreshes = 0; ps.counters = {};
  ps.bandId = null;
  for (const b of active) ps.bondCountBonus[b] = 12;
  ps.recompute();
  return { h, m, ps };
}
const place = (m, ps, id) => give(m, ps, id, 'board', legalTileFor(m, ps, id, new Set([...ps.board.keys()])));
const noViolations = (m) => assert.deepEqual(collectViolations(m), []);
const prepEnd = (m, ps) => m.dispatch(ps, 'onPrepEnd', { round: m.round });
const layers = (ps, bonds) => Object.fromEntries(bonds.map((b) => [b, ps.layers[b] ?? 0]));

test('the 2026-12-02 特质 ids reuse keys the season already runs (no new handler): event type and effect key per record', () => {
  const want = {
    garrison_238: ['SERVER_GAIN', 'SERVER_ADD_BOND_CHESS_ALL'], garrison_239: ['SERVER_GAIN', 'SERVER_ADD_BOND_CHESS_ALL'],
    garrison_240: ['IN_BATTLE', 'act2autochess_gar_event_onstart'], garrison_242: ['SERVER_PREP_FIN', 'SERVER_ADD_BOND_METHOD'],
    garrison_243: ['SERVER_PREP_FIN', 'SERVER_ADD_BOND_CHESS_ALL'], garrison_244: ['SERVER_CHESS_SOLD', 'SERVER_ONCE_GOLD'],
    garrison_245: ['SERVER_PREP_FIN', 'SERVER_ADD_BOND'], garrison_246: ['IN_BATTLE', 'act1autochess_gar_event_enemykilled_inrange'],
    garrison_248: ['SERVER_GAIN', 'SERVER_ADD_BOND_CHESS_ALL'], garrison_249: ['IN_BATTLE', 'GAIN_BUFF'],
    garrison_250: ['SERVER_GAIN', 'SERVER_SELF_SELL_PRICE_FIXED'], garrison_251: ['SERVER_PREP_FIN', 'SERVER_SELF_SELL_PRICE_DELTA'],
    garrison_252: ['SERVER_PREP_FIN', 'SERVER_ADD_BOND'], garrison_40: ['SERVER_PREP_FIN', 'SERVER_ONCE_GOLD'],
  };
  for (const [g, [ev, key]] of Object.entries(want)) {
    for (const q of ['a', 'b']) {
      const r = G(`${g}_${q}`);
      assert.ok(r, `${g}_${q} in the season's tables`);
      assert.deepEqual([r.eventType, r.effectKey], [ev, key], `${g}_${q}`);
      if (ev !== 'IN_BATTLE') assert.ok(REG.get(`garrison:${key}`), `garrison:${key} registered`);
    }
  }
  // the ids the tables skip: no record, no chess carries them
  for (const g of ['garrison_241', 'garrison_247']) assert.equal(G(`${g}_a`), undefined, g);
});

test('褐果 garrison_244: 售出时 the next round pays 1 / 2 more funds — from the board or the hand', () => {
  for (const [id, n] of [['chess_char_1_15_a', 1], ['chess_char_1_15_b', 2]]) {
    for (const where of ['board', 'hand']) {
      const { m, ps } = setup();
      const p = where === 'board' ? place(m, ps, id) : give(m, ps, id, 'hand');
      assert.equal(ps.pendingFunds, 0);
      assert.equal(ps.sell(p.uid).ok, true);
      assert.equal(ps.pendingFunds, n, `${id} sold from the ${where}`);
      noViolations(m);
    }
  }
});

test('老鲤 garrison_40 (2026-12-02): 休整期结束 → the next 休整期 pays 1 / 2 more funds, also from the 整备区 (the hand)', () => {
  for (const [id, n] of [['chess_char_5_19_a', 1], ['chess_char_5_19_b', 2]]) {
    const { m, ps } = setup();
    place(m, ps, id);
    give(m, ps, id, 'hand');
    prepEnd(m, ps);
    assert.equal(ps.pendingFunds, 2 * n, `${id}: the board copy and the hand copy`);
    noViolations(m);
  }
});

test('焰尾 garrison_100 + 242 (2026-12-02 split): per operator in the hand, active 卡西米尔 +2 and 迅捷 +1 (精锐 +4 / +2); not from the hand', () => {
  for (const [id, kz, sw] of [['chess_char_5_24_a', 2, 1], ['chess_char_5_24_b', 4, 2]]) {
    const { m, ps } = setup({ active: ['kazimierzShip', 'swiftShip'] });
    place(m, ps, id);
    for (const x of ['chess_char_1_15_a', 'chess_char_1_12_a', 'chess_char_2_16_a']) give(m, ps, x, 'hand');
    prepEnd(m, ps);
    assert.deepEqual(layers(ps, ['kazimierzShip', 'swiftShip']), { kazimierzShip: 3 * kz, swiftShip: 3 * sw }, id);
  }
  { // inactive 迅捷: only 卡西米尔; a 焰尾 in the hand runs nothing (conditionkey character_target_inboard)
    const { m, ps } = setup({ active: ['kazimierzShip'] });
    give(m, ps, 'chess_char_5_24_a', 'hand');
    give(m, ps, 'chess_char_1_15_a', 'hand');
    prepEnd(m, ps);
    assert.deepEqual(layers(ps, ['kazimierzShip', 'swiftShip']), { kazimierzShip: 0, swiftShip: 0 }, 'hand');
    place(m, ps, 'chess_char_5_24_a');
    prepEnd(m, ps);
    assert.deepEqual(layers(ps, ['kazimierzShip', 'swiftShip']), { kazimierzShip: 2 * 2, swiftShip: 0 }, 'board, 迅捷 inactive');
    noViolations(m);
  }
});

test('隐德来希 garrison_243 / W 245 (2026-12-02): 休整期结束 → own active bonds +12 / +24, 迅捷 +12 / +24; inactive gain nothing, the hand nothing', () => {
  for (const [q, n] of [['a', 12], ['b', 24]]) {
    const { m, ps } = setup({ active: ['skillfulShip', 'swiftShip'] });
    place(m, ps, `chess_char_5_16_${q}`); // 灵巧 · 不屈 — 不屈 inactive
    place(m, ps, `chess_char_4_17_${q}`); // 迅捷
    give(m, ps, `chess_char_5_16_${q}`, 'hand');
    give(m, ps, `chess_char_4_17_${q}`, 'hand');
    prepEnd(m, ps);
    assert.deepEqual(layers(ps, ['skillfulShip', 'indomShip', 'swiftShip']), { skillfulShip: n, indomShip: 0, swiftShip: n }, q);
    noViolations(m);
  }
});

test('镜匠 garrison_252: 休整期结束 → every active 附加盟约 +1; the elite also from the 整备区; 国家 bonds and the listed-out ones gain nothing', () => {
  const bonds = String(G('garrison_252_a').bbStr.bond).split(',');
  assert.equal(bonds.length, 12);
  assert.ok(!bonds.includes('emptyShip') && !bonds.includes('kjeragShip'));
  const on = ['swiftShip', 'raidShip', 'kjeragShip', 'emptyShip'];
  for (const [id, where, n] of [['chess_char_1_20_a', 'board', 1], ['chess_char_1_20_a', 'hand', 0], ['chess_char_1_20_b', 'hand', 1]]) {
    const { m, ps } = setup({ active: on });
    if (where === 'board') place(m, ps, id); else give(m, ps, id, 'hand');
    prepEnd(m, ps);
    assert.deepEqual(layers(ps, [...on, 'docShip']), { swiftShip: n, raidShip: n, kjeragShip: 0, emptyShip: 0, docShip: 0 }, `${id} ${where}`);
    noViolations(m);
  }
});

test('宴 garrison_251: 休整期结束 raises its own sell price by 1 / 2 up to 3 / 6, on the board only; 铸铁 250 sells for 2 / 4', () => {
  for (const [id, step, top] of [['chess_char_2_16_a', 1, 3], ['chess_char_2_16_b', 2, 6]]) {
    const { m, ps } = setup();
    const p = place(m, ps, id);
    const inHand = give(m, ps, id, 'hand');
    const seen = [];
    for (let i = 0; i < 4; i++) { prepEnd(m, ps); seen.push(ps.sellPriceOf(p)); }
    assert.deepEqual(seen, Array.from({ length: 4 }, (_, i) => Math.min(top, 1 + step * (i + 1))), id);
    assert.equal(ps.sellPriceOf(inHand), 1, `${id}: the hand copy`);
    noViolations(m);
  }
  for (const [id, price] of [['chess_char_2_21_a', 2], ['chess_char_2_21_b', 4]]) {
    const { m, ps } = setup();
    const p = place(m, ps, id);
    assert.equal(ps.sellPriceOf(p), price, id);
    const f0 = ps.funds;
    assert.equal(ps.sell(p.uid).ok, true);
    assert.equal(ps.funds - f0, price, `${id}: selling pays it`);
  }
});

test('锏 238 / 忍冬 239 / 哈洛德 248 (2026-12-02): 获得时 own bonds +8 / +6 / +4 (精锐 ×2), active or not', () => {
  for (const [base, n] of [['chess_char_6_14', 8], ['chess_char_3_13', 6], ['chess_char_2_10', 4]]) {
    for (const [q, k] of [['a', 1], ['b', 2]]) {
      const { m, ps } = setup();
      const id = `${base}_${q}`;
      const p = give(m, ps, id, 'hand');
      m.dispatch(ps, 'onGain', { piece: p });
      const own = m.gd.chess(id).bonds;
      assert.deepEqual(layers(ps, own), Object.fromEntries(own.map((b) => [b, n * k])), id);
      noViolations(m);
    }
  }
});

// ---- battle side -------------------------------------------------------------------------------------------------

function op(id, { g = [], bonds = [] } = {}) {
  return {
    ...chessRec({
      id, profession: 'WARRIOR', bonds, tier: 1, rangeGrid: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]],
      stats: { maxHp: 2000, atk: 500, def: 200, res: 10, aspd: 100, bat: 1, respawnTime: 20, spRecovery: 0, blockCnt: 2 },
      skill: { spCost: 60, duration: 5, initSp: 0 },
    }),
    garrisonIds: g,
  };
}
const DUMMY = enemyRec({ key: 'e_d', hp: 1e7, speed: 0, def: 0, res: 0, atk: 0 });
const B = (layers = 0) => ({ count: 3, active: true, tier: 1, layers });
function fight({ ops, foes = [], bonds = {} }) {
  const chess = {};
  for (const [id, [, , o]] of Object.entries(ops)) chess[id] = op(id, o);
  const data = new DataSource({ ...ACT3, chess: { ...ACT3.chess, ...chess }, enemies: { ...ACT3.enemies, e_d: DUMMY } }, getDefaultSource());
  const h = makeBattle({
    data, bonds, timeLimit: 999, autoFinish: false,
    units: Object.entries(ops).map(([id, [row, col]]) => ({ chessId: id, row, col })),
    enemies: foes.map(([r, c]) => ({ key: 'e_d', pos: [r, c] })),
  });
  h.run(2);
  return h;
}
const gains = (h) => h.result().perPlayer.p1.layerGains;
const killFoe = (h, e) => { h.b.dealDamage(null, e, { amount: 2e9, type: 'true' }); assert.ok(!e.alive); };
const done = (h) => { checkInvariants(h.b); assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0])); };

test('冻河 garrison_190 + 246 (2026-12-02 split): every 2 knock-outs in range 乌萨斯 +1 (≤ 16) and 迅捷 +1 (≤ 8); 精锐 +2, ≤ 32 / 16', () => {
  for (const [q, n, capU, capS] of [['a', 1, 16, 8], ['b', 2, 32, 16]]) {
    const h = fight({ ops: { d: [10, 4, { g: [`garrison_190_${q}`, `garrison_246_${q}`], bonds: ['ursusShip', 'swiftShip'] }] }, foes: Array.from({ length: 80 }, () => [10, 7]), bonds: { ursusShip: B(0), swiftShip: B(0) } });
    const [a, b, ...rest] = h.b.enemies.filter((e) => e.alive);
    killFoe(h, a);
    assert.deepEqual(gains(h), {}, `${q}: one knock-out`);
    killFoe(h, b);
    assert.deepEqual(gains(h), { ursusShip: n, swiftShip: n }, `${q}: two`);
    for (const e of rest) killFoe(h, e);
    assert.deepEqual(gains(h), { ursusShip: capU, swiftShip: capS }, `${q}: each its own cap`);
    done(h);
  }
});

test('锏 garrison_240: each deployment → own active bonds +8 / +16, at most 24 / 48 a battle', () => {
  for (const [q, n, cap] of [['a', 8, 24], ['b', 16, 48]]) {
    const h = fight({ ops: { j: [10, 4, { g: [`garrison_240_${q}`], bonds: ['kazimierzShip', 'kjeragShip'] }] }, bonds: { kazimierzShip: B(0), kjeragShip: B(0), swiftShip: B(0) } });
    assert.deepEqual(gains(h), { kazimierzShip: n, kjeragShip: n }, `${q}: the battle-start deployment`);
    const u = h.unit('j');
    for (let i = 0; i < 3; i++) { // redeploys: each one more, up to the cap
      h.b.kill(u);
      u.respawnAt = h.b.time;
      h.b.getPlayer(u.ownerId).dp += u.base.cost;
      h.run(1);
      assert.ok(u.alive && u.deployed, `${q}: redeployed`);
      assert.deepEqual(gains(h), Object.fromEntries(['kazimierzShip', 'kjeragShip'].map((b) => [b, Math.min(cap, n * (i + 2))])), `${q}: redeploy ${i + 1}`);
    }
    done(h);
  }
});

test('杰克 garrison_249: ATK and max HP ×1.25 / ×1.5 in battle', () => {
  for (const [q, k] of [['a', 1.25], ['b', 1.5]]) {
    const h = fight({ ops: { j: [10, 4, { g: [`garrison_249_${q}`] }], o: [10, 2, {}] } });
    const [j, o] = ['j', 'o'].map((id) => h.unit(id));
    assert.ok(Math.abs(j.atk / o.atk - k) < 1e-9, `${q} atk ${j.atk} / ${o.atk}`);
    assert.ok(Math.abs(j.maxHp / o.maxHp - k) < 1e-9, `${q} hp ${j.maxHp} / ${o.maxHp}`);
    done(h);
  }
});
