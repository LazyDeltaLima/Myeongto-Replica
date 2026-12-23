// test/match/ascension-relics-summons.test.js — the 临界 relics and the summons (feat; server/sim/content/relics.js isUnit,
// docs/rules/sim.md 「임계의 유물」): a relic whose text says 我方单位 reaches the holder's summons, on the board as the battle
// starts or made later — its global buffs none of the category TRAP_OR_ITEM; one whose text says 干员 does not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASCENSION_RELICS, ascensionRelic } from '../../shared/ascensionRelics.js';
import { BATTLE_RELICS } from '../../server/sim/content/relics.js';
import { atPrep, battleOf, hold, near, normalSpec, opsOf } from './ascension-relics-board.js';

const V = (id) => ascensionRelic(id).values;
const [HP, DEF, REGEN, FEAST, DODGE, RULER, CARPET, ARMOUR, SCALES, CAPE, PILL, BROOCH, SAND, SASH, RIDGE, SEA, SNIPERS, FRISTON, SODA, THREAD, TORCH, ALONE,
  JUJUBE, VEST, CHAINSAW, SCOPE, FOCUS, COMBO] = [
  'rogue_1_relic_a20', 'rogue_1_relic_a11', 'rogue_1_relic_a31', 'rogue_1_relic_sp05', 'rogue_1_relic_n05', 'rogue_5_relic_legacy_144',
  'rogue_2_relic_fight_152', 'rogue_3_relic_fight_12', 'rogue_3_relic_fight_13', 'rogue_2_relic_fight_132', 'rogue_2_relic_fight_129',
  'rogue_1_relic_n09', 'rogue_3_relic_book_5', 'rogue_1_relic_q33', 'rogue_5_relic_legacy_156', 'rogue_2_relic_fight_42',
  'rogue_3_relic_book_6', 'rogue_3_relic_fight_29', 'rogue_1_relic_q14', 'rogue_5_relic_legacy_158', 'rogue_3_relic_fight_20', 'rogue_4_relic_book_5',
  'rogue_5_relic_blockg_1', 'rogue_6_relic_fight_9', 'rogue_6_relic_legacy_123', 'rogue_1_relic_n14',
  'rogue_1_relic_n16', 'rogue_2_relic_fight_147'];
const MELEE = 'token_10012_rosmon_shield', RANGED = 'char_605_cmedic', BOTH = 'token_10030_mlyss_wtrman',
  TRAP = 'token_10031_swire2_gdtrap', LOONG = 'enemy_9012_acloon'; // 迷迭香的战术装备, 流形, 香槟炸弹, “炎佑”

/** The holder's battle, its operators deployed and no enemy for a while, with a melee summon among the board's pieces. */
function field(ids, o = {}) {
  const { m, ps } = atPrep();
  hold(ps, ...ids);
  ps.round.spent = 9;
  for (const r of ps.relics) Object.assign(r, o[r.id]);
  const spec = JSON.parse(JSON.stringify(normalSpec(m, ps, { spawns: [{ ...m._normalOpts(ps).spawns[0], time: 50 }] })));
  const mine = spec.players.find((p) => p.playerId === ps.playerId), taken = new Set(mine.units.map((u) => `${u.row},${u.col}`));
  const free = [];
  for (let row = 9; row <= 12; row++) for (let col = 2; col <= 10; col++) if (!taken.has(`${row},${col}`)) free.push([row, col]);
  mine.units.push({ kind: 'token', tokenId: MELEE, uid: 9001, ownerUid: null, row: free[0][0], col: free[0][1] });
  const b = battleOf(spec);
  const piece = b.allyUnits.find((u) => u.defId === MELEE);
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
const own = (u) => u.buffs.find((x) => x.key === 'relic:own')?.mods ?? null;

test('a relic of 我方单位: the board\'s summon and one made later have what an operator has, the HP full', () => {
  const ids = [HP, DEF, REGEN, FEAST, DODGE, RULER, BROOCH, SEA, SNIPERS, FRISTON, SODA];
  const { ps, b, piece, make, done } = field(ids, { [FRISTON]: { perfects: 2 } });
  const op = opsOf(b, ps)[0], later = make(MELEE), again = make(BOTH), trap = make(TRAP);
  for (const u of [piece, later, again]) {
    assert.deepEqual(own(u), own(op), u.defId);
    for (const id of ids.slice(2)) { assert.ok(mod(op, id), id); assert.deepEqual(mod(u, id), mod(op, id), `${u.defId} ${id}`); }
    near(u.s.maxHp, u.base.maxHp * (1 + V(HP).hp), 'max HP');
    near(u.hp, u.s.maxHp, 'full HP');
    assert.equal(u.buffs.find((x) => x.key === `relic:${BROOCH}`).shieldHits, V(BROOCH).hits);
  }
  assert.deepEqual([own(make(LOONG)), mod(make(LOONG), DODGE)], [null, null], 'no ally of an enemy record');
  // 香槟炸弹, of the category TRAP_OR_ITEM: the numbers written before the battle alone
  assert.deepEqual(own(trap), own(op));
  for (const id of ids.slice(2)) assert.deepEqual(mod(trap, id), [REGEN, BROOCH, SEA, FRISTON].includes(id) ? mod(op, id) : null, id);
  assert.ok(!trap.buffs.find((x) => x.key === `relic:${BROOCH}`).shieldHits);
  b.emit('dodge', { target: later });
  near(later.buffs.find((x) => x.key === 'relic:evade').mods.atkPct, V(RULER).atk, 'after a dodge');
  done();
});

test('the relics of a position: a summon for both kinds of tile is neither, one of the category TRAP_OR_ITEM takes none', () => {
  const ids = [CARPET, ARMOUR, SCALES, CAPE, PILL];
  const { b, piece, make, done } = field(ids);
  const has = (u) => ids.map((id) => u.buffs.some((x) => x.key === `relic:${id}`));
  while (b.waveT0 == null || b._prebuilt) b.step();
  assert.deepEqual(has(piece), [true, true, false, false, true], 'melee, there as the battle starts');
  assert.deepEqual(has(make(MELEE)), [true, false, false, false, true], 'melee, made later');
  assert.deepEqual(has(make(RANGED)), [false, false, true, true, true], 'ranged');
  assert.deepEqual(has(make(BOTH)), [false, false, false, false, true], 'both');
  assert.deepEqual(has(make(TRAP)), [false, false, false, false, false], 'melee, TRAP_OR_ITEM');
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

test('the tiles around: a summon ends 锈刃-遗世独立 and sets off 虚实线团, 不灭的火炬 counts operators; none of them is a summon\'s', () => {
  const { ps, b, piece, make, done } = field([THREAD, TORCH, ALONE]);
  const ops = opsOf(b, ps), [u] = ops;
  ops.forEach((x, i) => { [x.tileR, x.tileC] = [1 + 2 * (i % 3), 1 + 2 * i]; });
  [piece.tileR, piece.tileC] = [14, 14];
  b.emit('tick', { dt: 0 });
  assert.deepEqual([mod(u, THREAD), mod(u, TORCH), mod(u, ALONE)], [null, null, { atkPct: V(ALONE).atk }], 'alone');
  [piece.tileR, piece.tileC] = [u.tileR, u.tileC - 1];
  b.emit('tick', { dt: 0 });
  assert.deepEqual([mod(u, THREAD), mod(u, TORCH), mod(u, ALONE)], [{ defFlat: V(THREAD).def, resFlat: V(THREAD).res }, null, null], 'a summon beside');
  for (const id of [THREAD, TORCH, ALONE]) assert.equal(mod(piece, id), null);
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
    // 铁卫-垒沙, the two of the distance, “聚焦” and “荣耀套餐” have no buff, the 自然回复 texts name no unit
    if (got) { reached++; assert.match(texts.get(id), /我方(近战|远程)?单位|所有自然回复技能/, id); } else if (![SAND, CHAINSAW, SCOPE, FOCUS, COMBO].includes(id)) assert.doesNotMatch(texts.get(id), /(所有|，|^)我方(近战|远程)?单位/, id);
    done();
  }
  assert.ok(reached >= 20, `${reached}`);
});
