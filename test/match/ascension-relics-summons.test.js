// test/match/ascension-relics-summons.test.js — the 临界 relics and the summons (feat; server/sim/content/relics.js isUnit,
// docs/rules/sim.md 「임계의 유물」): a relic whose text says 我方单位 reaches the holder's summons, on the board as the battle
// starts or made later — its global buffs none of the category TRAP_OR_ITEM; one whose text says 干员 does not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASCENSION_RELICS, ascensionRelic } from '../../shared/ascensionRelics.js';
import { BATTLE_RELICS } from '../../server/sim/content/relics.js';
import { makeBattle } from '../helpers/battleHarness.js';
import { field as seasonField } from '../helpers/seasonPieces.js';
import { atPrep, battleOf, hold, near, normalSpec, opsOf } from './ascension-relics-board.js';

const V = (id) => ascensionRelic(id).values;
const [HP, DEF, REGEN, FEAST, DODGE, RULER, MILL, ARMOUR, SCALES, CAPE, PILL, BROOCH, SAND, SASH, RIDGE, SEA, SNIPERS, FRISTON, SODA, THREAD, TORCH, ALONE,
  JUJUBE, VEST, CHAINSAW, SCOPE, FOCUS, COMBO, HORN, LANCE, CYLINDER] = [
  'rogue_1_relic_a20', 'rogue_1_relic_a11', 'rogue_1_relic_a31', 'rogue_1_relic_sp05', 'rogue_1_relic_n05', 'rogue_5_relic_legacy_144',
  'rogue_5_relic_legacy_155', 'rogue_3_relic_fight_12', 'rogue_3_relic_fight_13', 'rogue_2_relic_fight_132', 'rogue_2_relic_fight_129',
  'rogue_1_relic_n09', 'rogue_3_relic_book_5', 'rogue_1_relic_q33', 'rogue_5_relic_legacy_156', 'rogue_2_relic_fight_42',
  'rogue_3_relic_book_6', 'rogue_3_relic_fight_29', 'rogue_1_relic_q14', 'rogue_5_relic_legacy_158', 'rogue_3_relic_fight_20', 'rogue_4_relic_book_5',
  'rogue_5_relic_blockg_1', 'rogue_6_relic_fight_9', 'rogue_6_relic_legacy_123', 'rogue_1_relic_n14',
  'rogue_1_relic_n16', 'rogue_2_relic_fight_147', 'rogue_3_relic_fight_19', 'rogue_1_relic_a16', 'rogue_1_relic_a19'];
const MELEE = 'token_10012_rosmon_shield', RANGED = 'char_605_cmedic', BOTH = 'token_10030_mlyss_wtrman',
  TRAP = 'token_10031_swire2_gdtrap', LOONG = 'enemy_9012_acloon'; // 迷迭香的战术装备, 流形, 香槟炸弹, “炎佑”

/** The holder's battle, its operators deployed and no enemy for a while, with a summon (melee unless said) among the board's pieces. */
function field(ids, o = {}, pieceId = MELEE) {
  const { m, ps } = atPrep();
  hold(ps, ...ids);
  ps.round.spent = 9;
  for (const r of ps.relics) Object.assign(r, o[r.id]);
  const spec = JSON.parse(JSON.stringify(normalSpec(m, ps, { spawns: [{ ...m._normalOpts(ps).spawns[0], time: 50 }] })));
  const mine = spec.players.find((p) => p.playerId === ps.playerId), taken = new Set(mine.units.map((u) => `${u.row},${u.col}`));
  const free = [];
  for (let row = 9; row <= 12; row++) for (let col = 2; col <= 10; col++) if (!taken.has(`${row},${col}`)) free.push([row, col]);
  mine.units.push({ kind: 'token', tokenId: pieceId, uid: 9001, ownerUid: null, row: free[0][0], col: free[0][1] });
  const b = battleOf(spec);
  const piece = b.allyUnits.find((u) => u.defId === pieceId);
  while (!piece.deployed || !opsOf(b, ps).every((u) => u.deployed)) { assert.ok(b.time < 30); b.step(); }
  b.step();
  const make = (id) => {
    for (const [r, c] of free) {
      const u = b._occ[b.mapTile(b.players[0], r, c)[0] * 20 + c]?.alive ? null : b.spawnToken(ps.playerId, id, ...b.mapTile(b.players[0], r, c), { anySource: true });
      if (u) return u;
    }
    return assert.fail(`no tile for ${id}`);
  };
  return { m, ps, b, piece, make, done: () => { assert.deepEqual(b.errors ?? [], []); m.dispose(); } };
}
const mod = (u, id) => u.buffs.find((x) => x.key === `relic:${id}`)?.mods ?? null;
/** The hits the relic's 护盾 still stops (皇族金胸针's is beside its RES). */
const hits = (u, id) => u.buffs.find((x) => x.key.startsWith(`relic:${id}`) && x.shieldHits)?.shieldHits;
const own = (u) => u.buffs.find((x) => x.key === 'relic:own')?.mods ?? null;

test('a relic of 我方单位: the board\'s summon and one made later have what an operator has, the HP full', () => {
  const ids = [HP, DEF, REGEN, FEAST, DODGE, RULER, BROOCH, SEA, SNIPERS, FRISTON, SODA];
  const { ps, b, piece, make, done } = field([...ids, MILL], { [FRISTON]: { perfects: 2 } });
  const op = opsOf(b, ps)[0], later = make(MELEE), again = make(BOTH), trap = make(TRAP);
  for (const u of [piece, later, again]) {
    assert.deepEqual(own(u), own(op), u.defId);
    for (const id of ids.slice(2)) { assert.ok(mod(op, id), id); assert.deepEqual(mod(u, id), mod(op, id), `${u.defId} ${id}`); }
    near(u.s.maxHp, u.base.maxHp * (1 + V(HP).hp), 'max HP');
    near(u.hp, u.s.maxHp, 'full HP');
    assert.equal(hits(u, BROOCH), V(BROOCH).hits);
  }
  assert.deepEqual([own(make(LOONG)), mod(make(LOONG), DODGE)], [null, null], 'no ally of an enemy record');
  // 香槟炸弹, of the category TRAP_OR_ITEM: the numbers written before the battle alone
  assert.deepEqual(own(trap), own(op));
  for (const id of ids.slice(2)) assert.deepEqual(mod(trap, id), [REGEN, BROOCH, SEA, FRISTON].includes(id) ? mod(op, id) : null, id);
  assert.ok(!hits(trap, BROOCH));
  for (const u of [later, trap]) b.dealDamage(null, u, { amount: 1, type: 'true', canDodge: false });
  assert.deepEqual([mod(later, MILL), mod(trap, MILL)], [{ aspd: V(MILL).aspd }, null], '老磨盘 (the hit 皇族金胸针 stops counts)');
  b.emit('dodge', { target: later });
  near(later.buffs.find((x) => x.key === 'relic:evade').mods.atkPct, V(RULER).atk, 'after a dodge');
  done();
});

test('the relics of a position: a summon for both kinds of tile is neither, one of the category TRAP_OR_ITEM takes none', () => {
  const ids = [ARMOUR, SCALES, CAPE, PILL];
  const { b, piece, make, done } = field(ids);
  const has = (u) => ids.map((id) => u.buffs.some((x) => x.key === `relic:${id}`));
  while (b.waveT0 == null || b._prebuilt) b.step();
  assert.deepEqual(has(piece), [true, false, false, true], 'melee, there as the battle starts');
  assert.deepEqual(has(make(MELEE)), [false, false, false, true], 'melee, made later');
  assert.deepEqual(has(make(RANGED)), [false, true, true, true], 'ranged');
  assert.deepEqual(has(make(BOTH)), [false, false, false, true], 'both');
  assert.deepEqual(has(make(TRAP)), [false, false, false, false], 'melee, TRAP_OR_ITEM');
  done();
});

test('the ATK of a position is written before the battle: a TRAP_OR_ITEM summon has it too, one for both kinds of tile has neither', () => {
  const { b, piece, make, done } = field([LANCE, CYLINDER]);
  const [melee, ranged] = [LANCE, CYLINDER].map((id) => ({ atkBaseMul: 1 + V(id).atk }));
  assert.deepEqual([piece, ...[MELEE, TRAP, RANGED, BOTH].map(make)].map(own), [melee, melee, melee, ranged, null]);
  assert.ok(b.allyUnits.every((u) => u.kind !== 'token' || !mod(u, LANCE)));
  near(piece.s.baseAtk, piece.base.atk * (1 + V(LANCE).atk), 'the base ATK');
  done();
});

test('what follows the battle: the hit, the blocking, the skill', () => {
  const { ps, b, piece, done } = field([SAND, SASH, RIDGE]);
  const n = Math.min(V(SAND).max, b.allyUnits.filter((u) => u.kind === 'op' && u.deployed && u.def.position === 'MELEE').length);
  let mul = null;
  const h = b.on('hit', (ev) => { mul = ev.dmg.mul; ev.dmg.cancel = true; }, { priority: -1000 });
  b.dealDamage(null, piece, { amount: 10, type: 'phys', canDodge: false });
  b.off(h);
  near(mul, 1 - V(SAND).phys * n, '铁卫-垒沙 (the summon is hit, the operators are counted)');
  piece.blocking = [opsOf(b, ps)[0]]; // (any unit)
  b.emit('tick', { dt: 0 });
  assert.deepEqual(mod(piece, SASH), { atkPct: V(SASH).atk });
  piece.blocking = [];
  b.emit('tick', { dt: 0 });
  assert.equal(mod(piece, SASH), null);
  const before = mod(piece, RIDGE).aspd;
  for (const t = b.time + 3; b.time < t;) b.step();
  near(mod(piece, RIDGE).aspd, before + 3 * V(RIDGE).aspd / V(RIDGE).t, '鸣脊兽: a summon without a skill has none in effect');
  done();
});

test('the damage a summon deals: by the distance, of any category (the client asks for the side alone); a 屏障 or a blocked enemy adds nothing', () => {
  const { b, make, done } = field([CHAINSAW, SCOPE, VEST, JUJUBE]);
  while (!b.enemies.some((e) => e.alive && e.deployed)) { assert.ok(b.time < 60); b.step(); }
  const e = b.enemies.find((x) => x.alive && x.deployed);
  let mul = 0;
  b.on('hit', (ev) => { mul = ev.dmg.mul; ev.dmg.cancel = true; }, { priority: -1000 });
  for (const u of [MELEE, RANGED, TRAP].map(make)) {
    assert.ok(u.alive && u.deployed, u.defId);
    b.addBuff(u, { key: 'test:shield', shield: 50 });
    e.blockedBy = u;
    for (const [d, more] of [[0, 1 + V(CHAINSAW).dmg], [V(SCOPE).to, 1 + V(SCOPE).dmg]]) {
      [e.x, e.y] = [u.x + d, u.y];
      b.dealDamage(u, e, { amount: 1, type: 'phys', canDodge: false });
      near(mul, more, `${u.defId} at ${d}`);
    }
  }
  e.blockedBy = null;
  done();
});

test('the tiles around: a summon ends 锈刃-遗世独立 and sets off 虚实线团, 不灭的火炬 and 岩角号 count operators; none of them is a summon\'s', () => {
  const { ps, b, piece, make, done } = field([THREAD, TORCH, HORN, ALONE]);
  const ops = opsOf(b, ps), [u] = ops;
  ops.forEach((x, i) => { [x.tileR, x.tileC] = [1 + 2 * (i % 3), 1 + 2 * i]; });
  [piece.tileR, piece.tileC] = [14, 14];
  b.emit('tick', { dt: 0 });
  assert.deepEqual([mod(u, THREAD), mod(u, TORCH), mod(u, HORN), mod(u, ALONE)], [null, null, null, { atkPct: V(ALONE).atk }], 'alone');
  [piece.tileR, piece.tileC] = [u.tileR, u.tileC - 1];
  b.emit('tick', { dt: 0 });
  assert.deepEqual([mod(u, THREAD), mod(u, TORCH), mod(u, HORN), mod(u, ALONE)], [{ defFlat: V(THREAD).def, resFlat: V(THREAD).res }, null, null, null], 'a summon beside');
  for (const id of [THREAD, TORCH, HORN, ALONE]) assert.equal(mod(piece, id), null);
  const trap = make(TRAP);
  [piece.tileR, piece.tileC] = [14, 14];
  [trap.tileR, trap.tileC] = [u.tileR, u.tileC - 1];
  b.emit('tick', { dt: 0 });
  assert.deepEqual([mod(u, THREAD), mod(u, ALONE)], [null, null], 'one of TRAP_OR_ITEM: 锈刃-遗世独立 alone sees it');
  done();
});

test('“聚焦” and “荣耀套餐”: a summon deployed in the battle strikes with its own ATK, one that falls stuns, TRAP_OR_ITEM too', () => {
  const { b, make, done } = field([FOCUS, COMBO]);
  const seen = [];
  b.on('hit', ({ credit, target, dmg }) => { if (dmg.tags?.includes('relic:deploy')) seen.push([credit, target, dmg.amount]); });
  const key = 'enemy_1000_gopro_2', put = (u) => b.spawnEnemy(key, { pos: [u.tileR, u.tileC], mods: { hpMul: 1000, speedMul: 0 } });
  const far = b.spawnEnemy(key, { pos: [1, 1], mods: { hpMul: 1000, speedMul: 0 } });
  b.step();
  const u = make(RANGED), t0 = b.time;
  while (b.time < t0 + 1) b.step();
  const [, target, amount] = seen.find((x) => x[0] === u);
  assert.equal(target, far);
  near(amount, u.s.atk * V(FOCUS).atk, 'ATK');
  for (const id of [RANGED, TRAP]) {
    const x = make(id), e = put(x);
    b.step();
    b.kill(x, null);
    near(e.buffs.find((s) => s.status === 'stun')?.timeLeft, V(COMBO).t, id);
  }
  done();
});

test('every relic of the table: a summon carries something of it only if its text says 我方…单位', () => {
  const texts = new Map(ASCENSION_RELICS.map((r) => [r.id, r.desc]));
  let reached = 0;
  for (const id of Object.keys(BATTLE_RELICS)) {
    const { ps, b, piece, make, done } = field([id], { [id]: { perfects: 1, lost: 1, kills: 5 } });
    while (b._prebuilt) b.step();
    piece.blocking = [opsOf(b, ps)[0]];
    b.emit('tick', { dt: 0 });
    piece.blocking = [];
    const got = [piece, make(RANGED)].some((u) => u.buffs.some((x) => x.key.startsWith('relic:')));
    // 铁卫-垒沙, the two of the distance, “聚焦” and “荣耀套餐” have no buff, 老磨盘 none before a hit, the 自然回复 texts name no unit
    if (got) { reached++; assert.match(texts.get(id), /我方(近战|远程)?单位|所有自然回复技能/, id); } else if (![SAND, CHAINSAW, SCOPE, FOCUS, COMBO, MILL].includes(id)) assert.doesNotMatch(texts.get(id), /(所有|，|^)我方(近战|远程)?单位/, id);
    done();
  }
  assert.ok(reached >= 20, `${reached}`);
});

const WOLF = 'token_10028_vigil_wolf';
/** The switch a RallyPoint summon's deployment starts with, its category TRAP_OR_ITEM meanwhile. */
const SWITCH = 1;
const until = (b, t) => { while (b.time < t - 1e-6) b.step(); };

test('a summon that stands up (狼群): the global buffs reach it then, what is written before the battle at once; its fall is no death, its return no deployment', () => {
  const ids = [REGEN, DODGE, RULER, SNIPERS, SODA, PILL, BROOCH, RIDGE, FOCUS, COMBO];
  const { b, make, done } = field(ids);
  const has = (u, id) => u.buffs.some((x) => x.key === `relic:${id}`);
  const late = [DODGE, RULER, SNIPERS, SODA, PILL];
  let strikes = 0;
  b.on('hit', ({ credit, dmg }) => { if (dmg.tags?.includes('relic:deploy') && credit?.defId === WOLF) strikes++; });
  const e = b.spawnEnemy('enemy_1000_gopro_2', { pos: [1, 1], mods: { hpMul: 1e6, speedMul: 0 } });
  const w = make(WOLF), t0 = b.time;
  until(b, t0 + SWITCH - 0.2);
  assert.ok(w.s.flags.trapCategory, 'still switching');
  assert.deepEqual(late.filter((id) => has(w, id)), []);
  assert.ok(has(w, REGEN) && mod(w, BROOCH).resFlat === V(BROOCH).res && !hits(w, BROOCH));
  assert.equal(mod(w, RIDGE), null);
  until(b, t0 + SWITCH + 0.1);
  assert.deepEqual(late.filter((id) => !has(w, id)), []);
  assert.deepEqual([hits(w, PILL), hits(w, BROOCH)], [V(PILL).hits, V(BROOCH).hits]);
  until(b, t0 + SWITCH + 2.5);
  near(mod(w, RIDGE).aspd, 3 * V(RIDGE).aspd / V(RIDGE).t, '鸣脊兽: a look a second from its standing up');
  assert.equal(strikes, 1, '“聚焦”: its deployment');

  [e.x, e.y] = [w.x, w.y];
  w.mem.shadows = 1;
  b.kill(w, null);
  assert.ok(!w.alive && !w.removed, 'its 战术点形态');
  assert.equal(e.buffs.find((x) => x.status === 'stun'), undefined, '“荣耀套餐”: no death');
  while (!w.alive) { assert.ok(b.time < t0 + 60); b.step(); }
  assert.deepEqual(late.filter((id) => !has(w, id)), []);
  assert.deepEqual([hits(w, PILL), hits(w, BROOCH)], [V(PILL).hits, V(BROOCH).hits], 'back: both anew');
  until(b, b.time + 1);
  assert.equal(strikes, 1, '“聚焦”: no deployment');
  done();
});

test('活木甲: a 狼群 of the board that is still switching as the battle starts takes the 屏障 as it stands up', () => {
  const { b, piece, done } = field([ARMOUR], {}, WOLF);
  const shield = () => piece.buffs.find((x) => x.key === `relic:${ARMOUR}`)?.shield;
  while (b.waveT0 == null || b._prebuilt) b.step();
  if (piece.s.flags.trapCategory) assert.equal(shield(), undefined);
  until(b, piece.deployedAt + SWITCH + 0.1);
  near(shield(), piece.s.maxHp * V(ARMOUR).shield, 'the 屏障');
  done();
});

test('the global buffs taken again (烛煌: Battle.rejoinGlobalBuffs): what starts with the buff starts over, what is once a battle does not', () => {
  const FIST = 'rogue_5_relic_fight_2', NEEDLE = 'rogue_5_relic_fight_15';
  const { ps, b, done } = field([PILL, BROOCH, RIDGE, FIST, NEEDLE]);
  const u = opsOf(b, ps)[0], of = (id) => u.buffs.find((x) => x.key === `relic:${id}`);
  b.emit('skillCast', { unit: u });
  assert.ok(of(FIST) && of(NEEDLE));
  of(PILL).shieldHits = of(BROOCH).shieldHits = 0;
  assert.ok(mod(u, RIDGE));
  b.rejoinGlobalBuffs(u);
  b.step();
  assert.deepEqual([of(PILL).shieldHits, of(BROOCH).shieldHits, of(FIST), of(NEEDLE)], [V(PILL).hits, 0, undefined, undefined]);
  near(mod(u, RIDGE)?.aspd ?? 0, V(RIDGE).aspd / V(RIDGE).t, '鸣脊兽: its first step again');
  done();
});

test('樱桃三号 and its 残骸: a global buff reaches the machine as it stands up, the 残骸 never (it is born of the category TRAP_OR_ITEM and turns DEFAULT without RallyPointReborn)', () => {
  const CAR = 'token_10037_mitm_trshrb', ids = [PILL, DODGE, REGEN];
  const { h, u } = seasonField('chess_char_2_17_a', { others: [{ uid: 2, kind: 'token', tokenId: CAR, ownerUid: 1, row: 10, col: 6 }] });
  u.skill.locked = true;
  for (const id of ids) BATTLE_RELICS[id](h.b, { playerId: u.ownerId, relic: ascensionRelic(id) });
  const has = (x) => ids.map((id) => x.buffs.some((b) => b.key === `relic:${id}`));
  h.run(1.5);
  const car = h.unit(2);
  assert.deepEqual(has(car), [true, true, true], '樱桃三号');
  h.b.kill(car, null);
  h.run(0.2);
  const w = h.b.allyUnits.find((x) => x.mem.mitmWaste && x.alive);
  assert.ok(w && !w.s.flags.trapCategory);
  h.run(2);
  assert.deepEqual(has(w), [false, false, true], '残骸: the number written before the battle alone');
  assert.deepEqual(h.b.errors ?? [], []);
});

test('every summon that starts in a switch takes the global buffs as it stands up', () => {
  // the RallyPoint summons; 指挥中心 is of the category DEFAULT from its birth (closur_passive), so it has no switch
  const CAR = 'token_10037_mitm_trshrb', piece = (tokenId) => ({ uid: 2, kind: 'token', tokenId, ownerUid: 1, row: 10, col: 6 });
  const own = (chessId, token) => makeBattle({ units: [{ uid: 1, chessId, row: 10, col: 4 }, piece(token)], autoFinish: false });
  const FIELDS = { [WOLF]: own('chess_char_3_19_a', WOLF), [BOTH]: own('chess_char_6_11_a', BOTH), [CAR]: seasonField('chess_char_2_17_a', { others: [piece(CAR)] }).h };
  for (const [token, h] of Object.entries(FIELDS)) {
    const u = h.unit(2), stood = [];
    h.b.on('rejoin', ({ unit }) => { if (unit === u) stood.push(h.b.time); });
    let t = null; // when the switch was last seen
    while (h.b.time < 5) { h.step(); if (u.s.flags.trapCategory) t = h.b.time; }
    assert.ok(u.defId === token && t != null, `${token}: never seen switching`);
    assert.ok(stood.length === 1 && Math.abs(stood[0] - t) < 0.1, `${token}: standsUp is not the onExpire of its switch (docs/rules/sim.md 「임계의 유물」의 「누가 받나」): ${stood}, not ${t}`);
    assert.deepEqual(h.b.errors ?? [], []);
  }
});
