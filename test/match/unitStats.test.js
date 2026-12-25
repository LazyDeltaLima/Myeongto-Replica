// Live operator stats (user playtest #4 item 7 — the detail card showed the fixed record numbers): g.unitStats answers
// m.unitStats { seq, round, units } with the stats every unit of the player's board starts its next battle with — the
// real battle input (equipment, bonds / layers, 特质, band and 机变 effects, the onBattleStart meta) built into a Battle
// that is started and read, never stepped (server/match/match/intents.js unitStats); the shape is shared/protocol.js
// unitStatsEntry (also the browser runner's live battle stats, test/match/runner.test.js). The preview changes nothing
// of the match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ERR, PHASE } from '../../shared/constants.js';
import { LOCAL_DIY_PICKS } from '../../shared/local-diy.js';
import { validateC2S, unitStatsEntry, S2C } from '../../shared/protocol.js';
import { canPlace, legalTiles, placeClass } from '../../server/match/board.js';
import { DATA, makeMatch, give, giveItem, chessOfTier, legalTileFor } from './harness.js';

/** 阿戈尔重刃: ATK +40 % (its own multiplier), attack speed −10 (data/items.json). */
const BLADE = 'chess_item_3_07_e_a';
/** 双模机械臂: ATK +30 % (a second, different item: both apply — two equal ones would merge into the hand). */
const ARM = 'chess_item_5_03_e_a';

/** Solo PREP R1 with one chess on an empty board carrying 阿戈尔重刃 (equipped through g.equip). */
function setup(seed = 21, opts = {}) {
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed, ...opts }).start();
  h.toPrep(1);
  const m = h.m;
  const ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear();
  ps.hand.fill(null);
  ps.recompute();
  const id = chessOfTier(1, (c) => c.position === 'MELEE' && !m.gd.placeableTokens(c.chessId).length).find((x) => m.pool.has(x));
  const carrier = give(m, ps, id, 'board', legalTileFor(m, ps, id));
  const item = giveItem(m, ps, BLADE);
  assert.deepEqual(m.handle('p_0', { t: 'g.equip', itemUid: item.uid, targetUid: carrier.uid }), { ok: true });
  return { h, m, ps, carrier };
}

test('protocol: g.unitStats { seq? } and g.bandFocus { bandId? } validate; m.unitStats is a known push', () => {
  assert.equal(validateC2S({ t: 'g.unitStats' }), null);
  assert.equal(validateC2S({ t: 'g.unitStats', seq: 12 }), null);
  assert.notEqual(validateC2S({ t: 'g.unitStats', seq: -1 }), null);
  assert.notEqual(validateC2S({ t: 'g.unitStats', seq: 1.5 }), null);
  assert.equal(validateC2S({ t: 'g.bandFocus' }), null, 'no band = clear the highlight');
  assert.equal(validateC2S({ t: 'g.bandFocus', bandId: null }), null);
  assert.equal(validateC2S({ t: 'g.bandFocus', bandId: 'band_bldsk' }), null);
  assert.notEqual(validateC2S({ t: 'g.bandFocus', bandId: 'a b' }), null);
  assert.ok(S2C.includes('m.unitStats'));
  assert.equal(validateC2S({ t: 'g.choice', idx: 0 }), null);
  assert.equal(validateC2S({ t: 'g.choice', idx: 2, choiceId: 'seed-2.choice.12' }), null);
  for (const choiceId of [null, '', 'a b', 12, 'a'.repeat(65)]) {
    assert.notEqual(validateC2S({ t: 'g.choice', idx: 0, choiceId }), null);
  }
});

test('unitStatsEntry: effective stats next to the base, rounded for display; the interval from bat / aspd when absent', () => {
  const u = { id: 3, uid: 44, defId: 'chess_x', hp: 812.6, alive: true, base: { maxHp: 1000, atk: 300, def: 100, res: 10, aspd: 100, bat: 1.2, blockCnt: 2, moveSpeed: 0 } };
  const e = unitStatsEntry(u, { maxHp: 1250.4, atk: 420.49, def: 90, res: 12.34, interval: 1.0833333, blockCnt: 3, moveSpeed: 0 });
  assert.deepEqual(e, {
    id: 3, uid: 44, defId: 'chess_x', hp: 813, alive: true,
    maxHp: 1250, atk: 420, def: 90, res: 12.3, interval: 1.08, blockCnt: 3, moveSpeed: 0,
    base: { maxHp: 1000, atk: 300, def: 100, res: 10, interval: 1.2, blockCnt: 2, moveSpeed: 0 },
    silenced: false,
  });
  const plain = unitStatsEntry(u);
  assert.equal(plain.atk, 300, 'no aggregated stats: the base');
  assert.equal(plain.interval, 1.2);
  assert.equal(unitStatsEntry(null).maxHp, 0, 'never throws');
  assert.equal(unitStatsEntry({ base: { bat: 0 } }).interval, null, 'no attack');
});

test('g.unitStats: the board\'s start-of-battle stats (equipment in: ATK ×1.4, a slower attack), the same numbers the battle starts with; seq echoed', () => {
  const { h, m, ps, carrier } = setup();
  assert.deepEqual(m.handle('p_0', { t: 'g.unitStats', seq: 7 }), { ok: true });
  const msg = h.lastTo('p_0', 'm.unitStats');
  assert.ok(msg, 'answered with a push');
  assert.equal(msg.seq, 7);
  assert.equal(msg.round, 1);
  const boardUids = [...ps.board.values()].map((p) => p.uid).sort((a, b) => a - b);
  assert.deepEqual(msg.units.map((u) => u.uid).sort((a, b) => a - b), boardUids, 'every board unit, by uid');
  const u = msg.units.find((x) => x.uid === carrier.uid);
  assert.ok(u.atk > u.base.atk, `ATK up (${u.base.atk} → ${u.atk})`);
  assert.ok(Math.abs(u.atk - Math.round(u.base.atk * 1.4)) <= 1, `阿戈尔重刃 multiplies ATK by 1.4 (${u.atk})`);
  assert.ok(u.interval > u.base.interval, `attack speed −10: a longer interval (${u.base.interval} → ${u.interval})`);
  assert.equal(u.hp, u.maxHp, 'full HP at the start');
  assert.equal(u.alive, true);
  // exactly what the real battle of this board starts with (the same input, onBattleStart meta included)
  const b = m.newBattle(m._normalOpts(ps));
  b.start();
  const bu = b.allyUnits.find((x) => x.uid === carrier.uid);
  const { id: _a, ...want } = unitStatsEntry(bu, bu.s);
  const { id: _b, ...have } = u;
  assert.deepEqual(have, want);
  // no seq: null; a second request with the same state answers the cached numbers
  assert.deepEqual(m.handle('p_0', { t: 'g.unitStats' }), { ok: true });
  assert.equal(h.lastTo('p_0', 'm.unitStats').seq, null);
  assert.deepEqual(h.lastTo('p_0', 'm.unitStats').units, msg.units);
  m.dispose();
});

// docs/rules/ui.md 「저지 수(阻挡)와 에기르 포식」: the battle start runs in the preview although the pieces come one by one
test('the preview has the whole deployment and the battle start in it: the 阿戈尔 devour, and the devoured as it stood there', () => {
  const { m, ps } = setup();
  ps.board.clear();
  // 深巡, 幽灵鲨, 斯卡蒂 in a line to the right: each marks the one in front
  const ids = ['chess_char_1_04_a', 'chess_char_2_07_a', 'chess_char_3_05_a'], map = ps.deployMap(), cls = placeClass(ps, m.gd.chess(ids[0]));
  const line = legalTiles(map, cls).find(([r, c]) => ids.every((_, i) => canPlace(map, cls, r, c + i)));
  assert.ok(line, 'three tiles in a line');
  const pieces = ids.map((id, i) => give(m, ps, id, 'board', [line[0], line[1] + i]));
  ps.recompute();
  const units = m._unitStatsOf(ps), of = (p) => units.find((u) => u.uid === p.uid);
  // the real battle, stepped through the tick of its start (the layers the devour gives are in the max HP by its end)
  const b = m.newBattle(m._normalOpts(ps)), at = new Map(), end = new Map();
  b.on('battleStart', () => { for (const u of b.allyUnits) at.set(u.uid, unitStatsEntry(u, u.s)); }, { priority: 1e6 });
  b.start();
  while (!at.size) { assert.ok(b.time < 5); b.step(); }
  for (const u of b.allyUnits) end.set(u.uid, u.alive ? unitStatsEntry(u, u.s) : at.get(u.uid));
  const seen = (u) => [u.maxHp, u.atk, u.def, u.res, u.interval, u.blockCnt];
  for (const p of pieces) assert.deepEqual(seen(of(p)), seen(end.get(p.uid)), of(p).defId);
  assert.ok(pieces.some((p) => of(p).atk > of(p).base.atk && of(p).blockCnt > of(p).base.blockCnt), 'the devour is in it');
  assert.ok(pieces.some((p) => end.get(p.uid).maxHp > at.get(p.uid).maxHp && of(p).hp === of(p).maxHp), 'the layers it gave are in the max HP, which stays full');
  m.dispose();
});

/** Fresh boards in one match: `ids` on the first legal tiles, in order; the pieces. */
function boardOf(m, ps, ids) {
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear();
  ps.hand.fill(null);
  ps.recompute();
  const pieces = ids.map((id) => give(m, ps, id, 'board', legalTileFor(m, ps, id)));
  ps.hand.fill(null); // (the summons' cards)
  ps.recompute();
  return pieces;
}

// docs/rules/sim.md 「정비 때의 능력치 카드」
test('the preview has the auras that search at once: 波登可\'s ATK, as the battle starts with it', () => {
  const { m, ps } = setup();
  const [podenco] = boardOf(m, ps, ['chess_char_1_13_a']);
  const card = m._unitStatsOf(ps).find((u) => u.uid === podenco.uid);
  const b = m.newBattle({ ...m._normalOpts(ps), spawns: [] });
  let begun = false;
  b.on('battleStart', () => { begun = true; });
  b.start();
  while (!begun) { assert.ok(b.time < 5); b.step(); }
  const u = b.allyUnits.find((x) => x.uid === podenco.uid);
  assert.ok(u.findBuff('talent:podego'), 'her aura is on in the battle');
  assert.equal(card.atk, unitStatsEntry(u, u.s).atk);
  m.dispose();
});

test('sweep: no operator\'s card counts a skill that starts by itself on deployment, or an ally the battle draws at random', () => {
  const MATES = ['chess_char_1_08_a', 'chess_char_1_13_a', 'chess_char_2_01_a', 'chess_char_2_12_a', 'chess_char_3_02_a', 'chess_char_5_21_a', 'chess_char_6_05_a'];
  const bad = [], began = new Set(), ran = new Set();
  /** The subject's board under four seeds of its preview battle. */
  const check = (m, ps, label, uid) => {
    const newBattle = m.newBattle, cards = new Set();
    let b = null;
    for (const seed of [1, 22, 333, 4444]) {
      m.newBattle = function (o) { b = newBattle.call(this, { ...o, seed }); return b; };
      m._unitStatsCache = new WeakMap();
      cards.add(JSON.stringify(m._unitStatsOf(ps)));
    }
    m.newBattle = newBattle;
    const u = b.allyUnits.find((x) => x.uid === uid);
    if (cards.size > 1) bad.push(`${label}: the card follows the battle's seed (a random draw as the battle opens: leave it out under battle.flags.statsPreview)`);
    if (u.skill?.spec?.activateOnDeploy) began.add(u.def.charId);
    if (u.skill?.active && u.skill.isTimed) bad.push(`${label}: ${u.skill.id} runs in the card`);
    ran.add(u.def.charId);
  };
  const { m, ps } = setup();
  for (const c of Object.values(DATA.chess).filter((x) => x.visible && !x.isDiy && !x.isGolden)) {
    const mates = MATES.filter((id) => DATA.chess[id].charId !== c.charId);
    check(m, ps, c.chessId, boardOf(m, ps, [c.chessId, ...mates])[0].uid);
  }
  m.dispose();
  // the 自选 picks, every skill
  const slot = 'chess_char_6_diy1_a', forms = JSON.parse(readFileSync(new URL('../../data/backups.json', import.meta.url), 'utf8')).units;
  const picks = LOCAL_DIY_PICKS.filter((id) => forms[id]);   // (one that is a piece of the season too has its data in chess.json)
  for (const charId of picks) for (let i = 0; i < Object.values(forms[charId].forms)[0].skills.length; i++) {
    const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true, diy: { [slot]: { charId, skillIndex: i, uniEquipId: null } } }];
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
    h.toPrep(1);
    const mine = h.ps('p_0');
    mine.initDiyStock(new Set());
    boardOf(h.m, mine, MATES);
    const piece = mine.acquireChess(slot, { source: 'buy' });
    mine.hand.fill(null);
    mine.board.set(legalTileFor(h.m, mine, slot).join(','), piece);
    mine.recompute();
    check(h.m, mine, `自选 ${charId} S${i + 1}`, piece.uid);
    h.m.dispose();
  }
  for (const id of ['char_103_angel', 'char_391_rosmon', ...picks]) assert.ok(ran.has(id), id);
  for (const id of ['char_337_utage', 'char_237_gravel', 'char_1028_texas2']) assert.ok(began.has(id), `${id} has a skill that starts on deployment`);
  assert.deepEqual(bad, [], 'docs/rules/sim.md 「정비 때의 능력치 카드」');
});

test('g.unitStats follows the prep state: another item changes the numbers; prep phases only', () => {
  const { h, m, ps, carrier } = setup(22);
  m.handle('p_0', { t: 'g.unitStats', seq: 1 });
  const before = h.lastTo('p_0', 'm.unitStats').units.find((x) => x.uid === carrier.uid);
  const item = giveItem(m, ps, ARM);
  assert.deepEqual(m.handle('p_0', { t: 'g.equip', itemUid: item.uid, targetUid: carrier.uid }), { ok: true });
  assert.deepEqual(carrier.items.map((x) => x.id).sort(), [ARM, BLADE].sort());
  m.handle('p_0', { t: 'g.unitStats', seq: 2 });
  const after = h.lastTo('p_0', 'm.unitStats').units.find((x) => x.uid === carrier.uid);
  // equipment percentages are 直接乘算 — they add up (PRTS 盟约记录 / 游戏数据基础; DESIGN §20.10): +40 % and +30 % = +70 %
  assert.ok(Math.abs(after.atk - Math.round(after.base.atk * (1 + 0.4 + 0.3))) <= 1, `the items' percentages add up: ATK ${before.atk} → ${after.atk}`);
  // outside the prep phases: WRONG_PHASE, nothing pushed
  const n = h.allTo('p_0', 'm.unitStats').length;
  assert.ok(h.drive(() => m.phase === PHASE.COMBAT));
  assert.equal(m.handle('p_0', { t: 'g.unitStats', seq: 3 }).error, ERR.WRONG_PHASE);
  assert.equal(h.allTo('p_0', 'm.unitStats').length, n);
  m.dispose();
});

test('the preview changes nothing of the match: two identical matches, one asking for the stats all along, stay identical', () => {
  const run = (ask) => {
    const { h, m, ps } = setup(23);
    const snaps = [];
    for (let r = 1; r <= 3; r++) {
      if (ask) for (let k = 0; k < 3; k++) assert.deepEqual(m.handle('p_0', { t: 'g.unitStats', seq: k }), { ok: true });
      snaps.push(JSON.stringify(ps.privateView()));
      assert.ok(h.drive(() => m.phase === PHASE.PREP && m.round === r + 1), `PREP R${r + 1}`);
    }
    snaps.push(JSON.stringify(ps.privateView()), JSON.stringify({ ...m.publicView(), serverNow: 0, deadline: 0 }));
    m.dispose();
    return snaps;
  };
  assert.deepEqual(run(true), run(false));
});
