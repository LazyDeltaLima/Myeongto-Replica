// test/content/feedback7-champagne-hold.test.js — 琳琅诗怀雅 S2's 香槟炸弹 (token_10031_swire2_gdtrap, docs/rules/sim.md
// 「香槟炸弹」): nothing on its prefab is invincible or 禁疗, but its entity category TRAP_OR_ITEM keeps every enemy, terrain and
// ally effect off it, so it loses no HP (活性源石, damage, a 流失) and no ally aura / 鼓舞 / heal takes it; its attack (official
// client) waits for its born state, swings its 0.2 s clip, strikes the enemy it picked wherever that is by then, twice 0.1 s
// apart once duration_switch has passed, and the bomb is gone as the swing ends, its target dead or not. Both ways it comes:
// 琳琅诗怀雅's own throw and a bomb spawned without her kit. From upstream's file (v0.2.4 `6bfc0827`).
// Run: node --test test/content/feedback7-champagne-hold.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { hasGeneratedData } from '../../server/sim/simdata.js';
import { COLS } from '../../server/sim/constants.js';

const TRAP = 'token_10031_swire2_gdtrap';
const SW = 'chess_char_3_04_a';
for (const path of ['owner', 'token']) test(`香槟炸弹 (${path}) rejects ordinary allied auras and inspiration without isolating normal summons (#476)`, () => {
  const { h, bomb: ownBomb } = herBomb({ units: [
    { uid: 2, chessId: 'chess_char_5_20_a', row: 10, col: 4, skillIndex: 0 },
    { uid: 3, chessId: 'chess_char_6_04_a', row: 10, col: 5, skillIndex: 1 },
  ] });
  const angelina = h.unit(2), skadi = h.unit(3);
  if (path === 'token') h.b.retreat(ownBomb, { reason: 'expired', permanent: true });
  const bomb = path === 'owner' ? ownBomb : h.b.spawnToken(h.unit(1), TRAP, 9, 6);
  // (a DEFAULT-category summon: 斯卡蒂's 海嗣 is TRAP_OR_ITEM, which no DEFAULT selector takes — docs/rules/sim.md 「치료 금지와 孤立」)
  const control = h.b.spawnToken(skadi, 'token_10015_dusk_drgn', 9, 4, { anySource: true });
  assert.ok(bomb && control);
  assert.ok(skadi.skill.activate('test', { free: true })); h.run(0.7);
  assert.equal(h.b.allySelectable(bomb, angelina), false);
  assert.equal(bomb.s.aspd, bomb.base.aspd);
  assert.equal(bomb.s.hpRegen, 0);
  assert.equal(bomb.findBuff('inspire'), null);
  assert.equal(bomb.findBuff('inspire:def'), null);
  assert.ok(h.b.allySelectable(control, angelina), 'a normal unhealable summon is still selectable');
  assert.ok(control.s.aspd > control.base.aspd, 'Angelina still affects the ordinary summon');
  assert.ok(bomb.alive && bomb.hp === bomb.s.maxHp); checkInvariants(h.b);
});
/** 琳琅诗怀雅 on (9,5) of a field whose only free x-6 tile is (9,6) — 活性源石 when `infected`; she throws one bomb there. */
function herBomb({ infected = false, units = [], enemies = [] } = {}) {
  const row9 = infected ? '##ERRriRrrSrrrrrrrS##' : '##ERRrrRrrSrrrrrrrS##';
  const h = makeBattle({
    flat: { rows: { 9: row9, 10: '##hrrRrrrrfrrrrrrrf##', 11: '##hrrRrrrrfrrrrrrrf##' } },
    defs: { enemies: { e_w: enemyRec({ key: 'e_w', hp: 1e6, speed: 1, def: 0, atk: 0 }) } },
    timeLimit: 60, autoFinish: false, hooks: ['heal', 'death', 'damaged'], captureNoisy: true,
    units: [{ uid: 1, chessId: SW, row: 9, col: 5 }, ...units], enemies,
  });
  h.step();
  h.unit(1).mem.coins = 1;
  assert.ok(h.runUntil(() => h.b.allyUnits.some((t) => t.alive && t.defId === TRAP), 6), 'she threw a bomb');
  const bomb = h.b.allyUnits.find((t) => t.alive && t.defId === TRAP);
  assert.deepEqual([bomb.tileR, bomb.tileC], [9, 6]);
  return { h, bomb, sw: h.unit(1) };
}

test('香槟炸弹 (her kit): no HP loss on 活性源石, no heal, a lethal 流失 or hit leaves it at full HP and on the field', () => {
  const { h, bomb } = herBomb({ infected: true });
  assert.ok(bomb.s.flags.trapCategory, 'category TRAP_OR_ITEM');
  for (const f of ['invulnerable', 'untargetable', 'noHeal', 'healFree']) assert.ok(!bomb.s.flags[f], `its prefab holds no ${f}`);
  h.run(3.2);
  assert.equal(bomb.hp, bomb.s.maxHp, '活性源石 takes nothing');
  assert.equal(h.b.heal(h.unit(1), bomb, 500), 0, 'no heal reaches it');
  assert.equal(h.b.injuredAlliesInKeys([9 * COLS + 6], h.unit(1)).length, 0, 'no healer picks it');
  h.b.dealDamage(null, bomb, { amount: 1e6, type: 'true', tags: ['test'] });
  h.b.loseHp(bomb, 1e6, { tags: ['test'] });
  h.step();
  assert.ok(bomb.alive && bomb.deployed, 'not gone because of its HP');
  assert.equal(bomb.hp, bomb.s.maxHp);
  assert.equal(h.hooksOf('death').filter((c) => c.unit === bomb).length, 0);
  checkInvariants(h.b);
});

test('香槟炸弹 (her kit): its 见面礼 is unchanged — the first ground enemy touching it is hit and slowed, then the bomb is gone', () => {
  const { h, bomb } = herBomb({ enemies: [{ key: 'e_w', route: 0, time: 1 }] });
  assert.ok(h.runUntil(() => !bomb.alive, 30), 'set off');
  const e = h.b.enemies.find((x) => x.alive);
  assert.ok(e && e.hp < 1e6 && e.findBuff('sluggish'), 'hit + 停顿');
  assert.ok(h.hooksOf('death').some((c) => c.unit === bomb && c.reason === 'expired'), 'used up');
  checkInvariants(h.b);
});

test('香槟炸弹 (the token kit, spawned without her kit): the same: no HP loss, no knock-out', () => {
  const h = makeBattle({ timeLimit: 30, autoFinish: false, hooks: ['death'], units: [{ uid: 1, chessId: SW, row: 12, col: 3 }] });
  h.step();
  const bomb = h.b.spawnToken(h.unit(1), TRAP, 9, 6);
  assert.ok(bomb && bomb.s.flags.trapCategory);
  h.b.loseHp(bomb, 1e6, { tags: ['test'] });
  h.b.dealDamage(null, bomb, { amount: 1e6, type: 'true', tags: ['test'] });
  h.step();
  assert.ok(bomb.alive && bomb.hp === bomb.s.maxHp);
  assert.equal(h.b.heal(h.unit(1), bomb, 500), 0);
  checkInvariants(h.b);
});

/** A bomb of the token kit on (11,7), 琳琅诗怀雅 far from it; `foe(x, y, o)` puts a still enemy at (x, y). */
function loneBomb() {
  const h = makeBattle({ defs: { enemies: {} }, timeLimit: 60, autoFinish: false, hooks: ['damaged', 'death'], captureNoisy: true, units: [{ uid: 1, chessId: SW, row: 10, col: 2 }] });
  h.step();
  for (const t of h.b.allyUnits) if (t.alive && t.defId === TRAP) h.b.retreat(t, { reason: 'expired', permanent: true });
  h.unit(1).mem.coins = 0;
  const bomb = h.b.spawnToken(h.unit(1), TRAP, 11, 7);
  const foe = (x, y, o = {}) => {
    const key = `e_${x}_${y}`.replaceAll('.', '_');
    const e = h.spawn(key, { def: enemyRec({ key, hp: 1e6, speed: 0, def: 0, atk: 0, ...o }), pos: [Math.round(y), Math.round(x)] });
    e.x = x; e.y = y;
    return e;
  };
  const hits = () => h.hooksOf('damaged').filter((c) => c.source === bomb).map((c) => ({ e: c.target, amount: c.amount, t: c.t ?? c.time }));
  return { h, bomb, foe, hits };
}

test('香槟炸弹: a swing of 0.2 s at the enemy it picked — it strikes there even when that enemy has left the tile', () => {
  const { h, bomb, foe, hits } = loneBomb();
  const e = foe(7, 11);
  h.step();
  const t0 = h.b.time;
  assert.ok(bomb.alive && e.hp === 1e6, 'the swing has begun, nothing struck');
  const sw = h.events.find((v) => v[0] === 'swing' && v[1] === bomb.id);
  assert.deepEqual(sw, ['swing', bomb.id, 0.2, 'none', 0, e.id], 'its swing event');
  assert.ok(!h.events.some((v) => v[0] === 'skill' && v[1] === bomb.id), 'no skill clip: its PassiveSkill is hidden');
  e.x = 9;
  assert.ok(h.runUntil(() => !bomb.alive, 1));
  assert.ok(Math.abs(h.b.time - t0 - 0.2) < 0.05, `struck ${h.b.time - t0} s after`);
  assert.deepEqual(hits().map((x) => x.e.id), [e.id], 'one strike, its own damage');
  assert.ok(Math.abs(1e6 - e.hp - h.unit(1).s.atk * 1.55) < 1e-6 && e.findBuff('sluggish'));
  checkInvariants(h.b);
});

test('香槟炸弹: its target dead before the strike, the bomb is used up for nothing', () => {
  const { h, bomb, foe, hits } = loneBomb();
  const e = foe(7, 11);
  h.step();
  h.b.kill(e);
  assert.ok(h.runUntil(() => !bomb.alive, 1), 'gone as the swing ends');
  assert.equal(hits().length, 0);
  assert.ok(!h.events.some((v) => v[0] === 'fx' && v[4]?.consumed), 'no blast');
  checkInvariants(h.b);
});

test('香槟炸弹: the most hated enemy on its tile, not the first that came', () => {
  const { h, bomb, foe, hits } = loneBomb();
  foe(7, 11);
  const hated = foe(7.1, 11);
  h.b.addBuff(hated, { key: 'test:taunt', persist: true, mods: { taunt: 1 } });
  assert.ok(h.runUntil(() => !bomb.alive, 1));
  assert.deepEqual(hits().map((x) => x.e.id), [hated.id]);
});

test('香槟炸弹: past duration_switch (mode M2) two strikes 0.1 s apart; the switch cuts a swing under way, which starts anew', () => {
  const { h, bomb, foe, hits } = loneBomb();
  while (h.b.time - bomb.deployedAt < 2.85) h.step();
  const e = foe(7, 11);
  const t0 = h.b.time;
  h.step(2);
  assert.equal(h.events.filter((v) => v[0] === 'swing' && v[1] === bomb.id).length, 1, 'a swing before the switch');
  assert.ok(h.runUntil(() => hits().length === 1, 1));
  assert.ok(h.b.time - bomb.deployedAt >= 3.2 - 0.05 && h.b.time - t0 > 0.25, 'the swing started anew at the switch');
  const t1 = h.b.time;
  assert.ok(bomb.alive, 'one strike more to come');
  assert.ok(h.events.some((v) => v[0] === 'fx' && v[1] === 'tokenMode' && v[4].id === bomb.id && v[4].mode === 'M2'), 'mode M2 for the view');
  assert.ok(h.runUntil(() => !bomb.alive, 1));
  assert.equal(hits().length, 2);
  assert.ok(Math.abs(h.b.time - t1 - 0.1) < 0.035);
  assert.ok(Math.abs(1e6 - e.hp - 2 * h.unit(1).s.atk * 1.55) < 1e-6);
  checkInvariants(h.b);
});

// The real match path (test/match/harness.js → buildBattleSpec → createBattleFromSpec): a bomb in a real battle of a
// 琳琅诗怀雅 lineup keeps the same durability and stays out of ally selection.
test('香槟炸弹 (real path): no HP loss, no heal, not ally-selectable — a stealth-free enemy still sets it off', { skip: !hasGeneratedData() }, async () => {
  const { makeMatch, DATA } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const { checkLoadout } = await import('../../shared/protocol.js');
  // S2 throws the bombs; the 干员调配 default is S1 (the record's loadoutDefault)
  const loadout = checkLoadout({ [SW]: { skill: 1 } }, (id) => DATA.chess[id] ?? null).loadout;
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true, loadout }];
  const hm = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 3 }).start();
  hm.toPrep(3);
  const m = hm.m, ps = hm.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const p = ps.acquireChess(SW, { source: 'buy' });
  assert.ok(m.handle('p_0', { t: 'g.move', uid: p.uid, to: { area: 'board', row: 10, col: 4 }, dir: 'RIGHT' }).ok);
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'champ', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  let started = false;
  b.on('battleStart', () => { started = true; });
  while (!started && b.time < 10) b.step();
  b._pending.length = 0;
  const sw = b.allyUnits.find((u) => u.defId === SW);
  const tile = [sw.tileR - 1, sw.tileC];
  b.spawnEnemy('enemy_1007_slime', { pos: [sw.tileR - 1, sw.tileC + 8], mods: { speedMul: 0, atkMul: 0 } });   // keeps the battle running
  const bomb = b.spawnToken(sw, TRAP, tile[0], tile[1]);
  assert.ok(bomb && bomb.alive);
  assert.equal(b.allySelectable(bomb, sw), false, '装置: no ally selector picks it');
  b.dealDamage(null, bomb, { amount: 1e6, type: 'true', tags: ['test'] });
  b.loseHp(bomb, 1e6, { tags: ['test'] });
  b.step();
  assert.ok(bomb.alive && bomb.hp === bomb.s.maxHp, 'no HP loss');
  assert.equal(b.heal(sw, bomb, 500), 0, 'no heal');
  const e = b.spawnEnemy('enemy_1007_slime', { pos: tile, mods: { speedMul: 0, atkMul: 0 } });
  const t0 = b.time, born = bomb.bornUntil;
  assert.ok(born - bomb.deployedAt >= 1 - 1e-9, 'a born state, as every deployment');
  for (let i = 0; i < 60 && bomb.alive; i++) b.step();
  assert.ok(!b.finished, 'the battle still runs');
  assert.equal(bomb.alive, false, 'the 见面礼 still goes off on a ground enemy touching it');
  assert.ok(e.hp < e.s.maxHp || !e.alive);
  assert.ok(Math.abs(bomb.deathAt - Math.max(t0, born) - 0.2) < 0.07, `0.2 s of swing after its born state (${bomb.deathAt - born})`);
  m.dispose?.();
});
