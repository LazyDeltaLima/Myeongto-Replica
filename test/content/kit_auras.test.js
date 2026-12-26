// test/content/kit_auras.test.js — the range auras of the kits (kits/shared/tier3.js aura, the client's AuraAbility): whom an
// enemy aura takes, and how the buffs of several sources add up (docs/rules/sim.md 「키트의 범위 오라」).
// Run: node --test test/content/kit_auras.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBattle, enemyRec, checkInvariants, castNow } from '../helpers/battleHarness.js';
import { catCoreOf } from '../../server/sim/content/tokens.js';
import { ACT3, pieceRec } from '../helpers/seasonPieces.js';

const WHY = 'docs/rules/sim.md 「키트의 범위 오라」';
const CHESS = JSON.parse(fs.readFileSync(new URL('../../data/chess.json', import.meta.url), 'utf8'));
/** 에단's elite: a piece of 规程 (the default season's piece of this id is another operator). */
const ETHAN = 'chess_char_3_18_b', isAct3 = (id) => id === ETHAN;
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${m}: ${a} vs ${b} — ${WHY}`);
const foe = (key, o = {}) => enemyRec({ key, hp: 1e8, speed: 1, def: 1000, res: 50, atk: 0, mass: 0, ...o });
const ENEMIES = { ground: foe('ground'), fly: foe('fly', { motion: 'FLY' }), sea: { ...foe('sea'), tags: ['seamonster'] } };

/** `units` ([id, skillIndex, row, col, moduleId?]) on the field, their skills never charging by themselves. */
function field(units) {
  const act3 = units.filter(([id]) => isAct3(id));
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: ENEMIES, chess: Object.fromEntries(act3.map(([id, i]) => [id, pieceRec(id, i)])) },
    flags: { dpPerSec: 0, dpMax: 999 }, units: units.map(([chessId, skillIndex, row, col, moduleId], i) => ({ uid: i + 1, chessId, ...(isAct3(chessId) ? {} : { skillIndex }), ...(moduleId ? { moduleId } : {}), row, col })) });
  h.step();
  return { h, us: units.map((_, i) => h.unit(i + 1)) };
}
const still = (h, key, pos) => { const e = h.spawn(key, { pos }); h.b.addBuff(e, { key: 'test:still', flags: { noMove: true } }); return e; };
const cast = (h, u) => { u.skill.gainSp(999); assert.ok(h.runUntil(() => u.skill.active, 3), `${u.defId} casts`); h.step(); };
const force = (h, u) => { assert.ok(castNow(u.skill, 'test', { free: true }), `${u.defId} casts`); h.step(); };
const done = (h) => checkInvariants(h.b);
const moveOf = (e, key) => e.buffs.filter((b) => b.key.startsWith(key));

test('the AMB-X slow of 에단 and 미즈키: ground enemies only; two 에단 once, two 미즈키 twice, one of each multiply', () => {
  const MIZUKI = 'chess_char_4_09_b';
  assert.equal(ACT3.chess[ETHAN].charId, 'char_355_ethan');
  for (const [units, mul] of [[[ETHAN], 0.8], [[ETHAN, ETHAN], 0.8], [[MIZUKI], 0.8], [[MIZUKI, MIZUKI], 0.64], [[ETHAN, MIZUKI], 0.64]]) {
    const { h } = field(units.map((id, i) => [id, 0, 10, 4 + i]));
    const e = still(h, 'ground', [10, 5]), f = still(h, 'fly', [10, 5]);
    h.run(0.5);
    const got = [...moveOf(e, 'ethan_e_trait'), ...moveOf(e, 'miuzki_e_trait')];
    assert.equal(got.length, units.length, `${units}: one buff each`);
    near(e.s.moveSpeed, e.base.moveSpeed * mul, `${units}`);
    assert.ok(f.isFlying);
    assert.equal(moveOf(f, 'ethan_e_trait').length + moveOf(f, 'miuzki_e_trait').length, 0, `${units}: no air unit — ${WHY}`);
    done(h);
  }
});

test('an aura takes no 隐匿 enemy as it enters; one it took keeps it when it hides again, until it leaves', () => {
  const { h } = field([['chess_char_4_09_b', 0, 10, 4]]);
  const e = still(h, 'ground', [10, 5]);
  h.b.addBuff(e, { key: 'test:hide', flags: { stealth: true } });
  h.run(0.5);
  near(e.s.moveSpeed, e.base.moveSpeed, 'hidden on entry');
  h.b.removeBuff(e, 'test:hide');
  h.run(0.5);
  near(e.s.moveSpeed, e.base.moveSpeed * 0.8, 'seen while inside');
  h.b.addBuff(e, { key: 'test:hide', flags: { stealth: true } });
  h.run(0.5);
  near(e.s.moveSpeed, e.base.moveSpeed * 0.8, 'hidden again');
  e.y = 2; e.x = 15;
  h.run(0.5);
  near(e.s.moveSpeed, e.base.moveSpeed, 'left');
  done(h);
});

test('初雪: S2\'s DEF / RES cut and S1\'s ASPD cut are one per 初雪 (independentCharacterSource); the DEF cut is a final factor', () => {
  const ID = 'chess_char_3_14_a', s = CHESS[ID].skills;
  const def = s[1].bb.def, res = s[1].bb.magic_resistance, aspd = s[0].bb.attack_speed;
  assert.ok(def < 0 && res < 0 && aspd < 0);
  {
    const { h, us } = field([[ID, 1, 10, 4], [ID, 1, 11, 4]]);
    const e = still(h, 'ground', [10, 5]);
    h.b.addBuff(e, { key: 'test:def', mods: { defPct: 0.5 } });
    cast(h, us[0]);
    near(e.s.def, 1000 * 1.5 * (1 + def), 'one: × after the percentages');
    cast(h, us[1]);
    assert.ok(us[0].skill.active);
    near(e.s.def, 1000 * 1.5 * (1 + def) ** 2, 'two: DEF');
    near(e.s.res, 50 * (1 + res) ** 2, 'two: RES');
    done(h);
  }
  const { h, us } = field([[ID, 0, 10, 4], [ID, 0, 11, 4]]);
  const e = still(h, 'ground', [10, 5]);
  for (const u of us) cast(h, u);
  assert.ok(us[0].skill.active);
  near(e.s.aspd, e.base.aspd + 2 * aspd, 'two: ASPD');
  done(h);
});

test('脆弱 is one override group: 初雪, 海霓 and a 脆弱 status together deal the strongest one', () => {
  const { h, us } = field([['chess_char_3_14_a', 1, 10, 4], ['chess_char_3_09_a', 1, 11, 4]]);
  const e = still(h, 'ground', [10, 5]);
  const own = CHESS.chess_char_3_14_a.talents[0].bb, haini = CHESS.chess_char_3_09_a.talents[0].bb.damage_scale;
  h.run(0.5);
  near(e.s.dmgTakenMul, haini, '海霓');
  e.hp = e.s.maxHp * own.hp_ratio * 0.5;
  h.run(0.5);
  assert.equal(us.length, 2);
  near(e.s.dmgTakenMul, own.damage_scale, '初雪\'s is the stronger');
  h.b.applyStatus(e, 'fragile', { duration: 1, value: 0.5, source: us[0] });
  near(e.s.dmgTakenMul, 1.5, 'the status is the strongest');
  h.run(1.5);
  near(e.s.dmgTakenMul, own.damage_scale, 'the next one again');
  done(h);
});

test('诗怀雅: two of them give an ally the stronger talent only, whichever came last', () => {
  const ID = 'chess_char_3_03_a', b = CHESS[ID].skills[1].bb, atk = CHESS[ID].talents[0].bb.atk;
  for (const first of [0, 1]) {
    const { h, us } = field([[ID, 1, 10, 4], [ID, 1, 10, 6], ['chess_char_3_16_a', 0, 10, 5]]);
    still(h, 'ground', [10, 7]); still(h, 'ground', [10, 5]);
    h.run(0.5);
    near(us[2].s.atk, us[2].base.atk * (1 + atk), 'once');
    us[1 - first].skill.sp = 0;
    cast(h, us[first]);
    assert.ok(!us[1 - first].skill.active);
    h.run(0.5);
    near(us[2].s.atk, us[2].base.atk * (1 + atk * b.talent_scale), `the one whose skill runs (${first})`);
    done(h);
  }
});

const hide = (h, e) => h.b.addBuff(e, { key: 'test:hide', flags: { stealth: true } });

test('莫斯提马 T2 and 伊内丝 T2 (ignoreTargetFree) slow a 隐匿 enemy too; two of a kind slow once, the stronger', () => {
  const MOSTMA = 'chess_char_4_02_a', INES = 'chess_char_4_04_a';
  for (const [id, i, col] of [[MOSTMA, 2, 4], [INES, 0, 4]]) {
    const v = CHESS[id].talents[1].bb.move_speed;
    const { h, us } = field([[id, i, 10, col], [id, i, 10, col - 1]]);
    const e = still(h, 'ground', [10, 5]);
    hide(h, e);
    h.run(0.5);
    near(e.s.moveSpeed, e.base.moveSpeed * (1 + v), `${id}: two`);
    if (id === MOSTMA) {
      force(h, us[1]);
      h.run(0.3);
      near(e.s.moveSpeed, e.base.moveSpeed * (1 + v * CHESS[id].skills[2].bb.talent_scale), 'the one whose S3 runs');
    }
    done(h);
  }
});

test('卡涅利安 PLX-Y counts the enemies its aura took: no 隐匿 one on entry, one taken before stays counted', () => {
  const ID = 'chess_char_4_24_b';
  const { h, us: [u] } = field([[ID, 1, 10, 4, 'uniequip_003_billro']]);
  const a = still(h, 'ground', [10, 5]), b = h.spawn('ground', { pos: [10, 5] });
  hide(h, b);
  const seen = [];
  h.b.on('hit', (c) => { if (c.source === u && c.target === a) seen.push(c.dmg.mul); }, { priority: -1000 });
  h.b.addBuff(b, { key: 'test:still', flags: { noMove: true } });
  cast(h, u);
  assert.ok(h.runUntil(() => seen.length >= 1, 5));
  near(seen[0], 1.03, 'the hidden one is not counted');
  h.b.removeBuff(b, 'test:hide');
  h.run(0.3);
  hide(h, b);
  const n = seen.length;
  assert.ok(h.runUntil(() => seen.length > n, 5));
  near(seen[n], 1.06, 'taken while seen, hidden again');
  done(h);
});

test('灵知 S3 holds a freeze in her range only: out of it the enemy keeps what it had, and the last hit takes selectable ones in range', () => {
  const ID = 'chess_char_4_13_a';
  const { h, us: [u] } = field([[ID, 2, 10, 4]]);
  h.b.addBuff(u, { key: 'test:noatk', flags: { disarm: true } });
  const at = [[10, 5], [10, 6], [9, 5]], es = at.map((p) => still(h, 'ground', p));
  force(h, u);
  for (const e of es) h.b.applyStatus(e, 'freeze', { duration: 2, source: null });
  h.run(0.5);
  for (const e of es) assert.ok(e.findBuff('freeze').timeLeft > 5, `held — ${WHY}`);
  const [out, hidden, inside] = es;
  out.x = 15; out.y = 2;
  hide(h, hidden);
  h.run(2);
  assert.ok(!out.findBuff('freeze'), `its own 2 s are over — ${WHY}`);
  assert.ok(hidden.findBuff('freeze') && inside.findBuff('freeze'));
  const hit = new Set();
  h.b.on('hit', (c) => { if (c.source === u && c.dmg.tags?.includes('shatter')) hit.add(c.target); });
  assert.ok(h.runUntil(() => !u.skill.active, 15));
  h.step();
  assert.deepEqual([...hit].map((e) => e.id), [inside.id]);
  for (const e of es) assert.ok(!e.findBuff('freeze'), `none stays frozen — ${WHY}`);
  done(h);
});

test('伊内丝 S1: the DoT and the DP come before the hit (a dodged one too), its damage is her ATK then, first after 0.9 s', () => {
  const ID = 'chess_char_4_04_a';
  const { h, us: [u] } = field([[ID, 0, 10, 4]]);
  const e = still(h, 'ground', [10, 5]);
  h.b.addBuff(e, { key: 'test:dodge', mods: { dodgePhys: 1 } });
  const dots = [];
  h.b.on('hit', (c) => { if (c.source === u && c.dmg.tags?.includes('dot')) dots.push([h.b.time, c.dmg.amount]); });
  u.skill.gainSp(999);
  assert.ok(h.runUntil(() => e.findBuff('ines:bleed'), 5), 'a dodged hit leaves it');
  const at = h.b.time, atk = u.s.atk;
  h.b.addBuff(u, { key: 'test:atk', mods: { atkPct: 1 } });
  h.run(3.2);
  assert.equal(dots.length, 3);
  assert.ok(Math.abs(dots[0][0] - at - 0.9) < 0.07, `first after ${dots[0][0] - at} s`);
  for (const [, amount] of dots) near(amount, atk * CHESS[ID].skills[0].bb.bleed_atk_scale, 'her ATK at the hit');
  done(h);
});

const PICK_WHY = 'docs/rules/sim.md 「아군 한 명을 고르는 오라」';
const ANGEL = 'chess_char_3_01_a', BLESS = 'talent:angel_bless_ally';
/** Who wears `angel`'s blessing. */
const blessed = (h, angel) => h.b.allyUnits.filter((a) => a.findBuff(`${BLESS}:${angel.id}`));
const fall = (h, u) => h.b.dealDamage(null, u, { amount: 1e9, type: 'true' });

test('能天使 天使的祝福: alone at first, the first ally that comes gets it; it is not given again until she comes back, and ends with her', () => {
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: ENEMIES }, flags: { prebuiltInterval: 0.2, dpPerSec: 0, dpMax: 999 },
    units: [[ANGEL, 3], ['chess_char_1_01_a', 4], ['chess_char_1_02_a', 5]].map(([chessId, col], i) => ({ uid: i + 1, chessId, row: 10, col })) });
  const [angel, second, third] = [1, 2, 3].map((i) => h.unit(i));
  h.run(0.15);
  assert.ok(angel.deployed && !second.deployed);
  h.run(0.25);
  assert.deepEqual(blessed(h, angel), [second], `the one after her — ${PICK_WHY}`);
  h.run(1);
  near(second.s.atk, second.base.atk * (1 + second.findBuff(`${BLESS}:${angel.id}`).mods.atkPct), 'ATK');
  assert.ok(third.deployed);
  fall(h, second);
  h.run(0.5);
  assert.deepEqual(blessed(h, angel), [], `nobody else takes it — ${PICK_WHY}`);
  h.b.redeploy(second);
  h.run(0.5);
  assert.deepEqual(blessed(h, angel), [], `nor the one back — ${PICK_WHY}`);
  fall(h, angel);
  h.b.redeploy(angel);
  h.run(0.5);
  assert.equal(blessed(h, angel).length, 1, 'a new pick with her new deployment');
  fall(h, angel);
  h.run(0.1);
  assert.deepEqual(blessed(h, angel), [], `gone with her — ${PICK_WHY}`);
  done(h);
});

test('能天使 天使的祝福: a random operator of any player — no summon, no 孤立 one until it can be selected; two of hers both count', () => {
  const picks = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const h = makeBattle({ seed, autoFinish: false, timeLimit: 900, defs: { enemies: ENEMIES }, units: [[ANGEL, 3], ['chess_char_1_01_a', 4], ['chess_char_1_02_a', 5]].map(([chessId, col], i) => ({ uid: i + 1, chessId, row: 10, col })) });
    h.run(0.2);
    const got = blessed(h, h.unit(1));
    assert.equal(got.length, 1);
    picks.add(got[0].uid);
  }
  assert.deepEqual([...picks].sort(), [2, 3], 'either of the two');

  const side = (playerId, seat, units) => ({ playerId, seat, side: seat ? 'R' : 'L', colOffset: 0, bonds: {}, bandId: null, playerEffects: [], units });
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: ENEMIES }, players: [
    side('p1', 0, [{ uid: 1, kind: 'chess', chessId: ANGEL, row: 10, col: 3 }]), side('p2', 1, [{ uid: 2, kind: 'chess', chessId: ANGEL, row: 10, col: 6 }])] });
  h.run(0.2);
  const [a, b] = [h.unit(1), h.unit(2)];
  assert.notEqual(a.ownerId, b.ownerId);
  assert.deepEqual([blessed(h, a), blessed(h, b)], [[b], [a]], `the other player's operator — ${PICK_WHY}`);
  near(a.s.atk, a.base.atk * (1 + 2 * a.findBuff('talent:angel_bless').mods.atkPct), 'her own and the other 能天使\'s (disableOverride)');

  const { h: h2, us: [angel, only] } = (() => {
    const x = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: ENEMIES }, units: [ANGEL, 'chess_char_1_01_a'].map((chessId, i) => ({ uid: i + 1, chessId, row: 10, col: 3 + i })),
      setup: (bt) => bt.on('deploy', ({ unit: u }) => { if (u.uid === 2) bt.addBuff(u, { key: 'test:iso', flags: { isolated: true } }); }, { priority: 1e6 }) });
    return { h: x, us: [x.unit(1), x.unit(2)] };
  })();
  h2.run(0.5);
  assert.deepEqual(blessed(h2, angel), [], '孤立: not selectable');
  only.kind = 'token';
  h2.b.removeBuff(only, 'test:iso');
  h2.run(0.2);
  assert.deepEqual(blessed(h2, angel), [], 'a summon: not in its profession mask');
  only.kind = 'op';
  h2.run(0.2);
  assert.deepEqual(blessed(h2, angel), [only], `tried again while it stays — ${PICK_WHY}`);
});

test('能天使 天使的祝福 on the real match path: the first piece of the deployment gives it to the second', async () => {
  const { makeMatch } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats: [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }], seed: 3 }).start();
  h.toPrep(3);
  const m = h.m, ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  [[ANGEL, 3], ['chess_char_1_02_a', 4]].forEach(([id, col]) => {
    const p = ps.acquireChess(id, { source: 'buy' });
    assert.ok(m.handle('p_0', { t: 'g.move', uid: p.uid, to: { area: 'board', row: 10, col }, dir: 'RIGHT' }).ok, id);
  });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(buildBattleSpec({ ...m._normalOpts(ps), battleId: 'ra', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent }))), m.ds);
  let started = false;
  b.on('battleStart', () => { started = true; });
  while (!started && b.time < 10) b.step();
  const [angel, second] = b.allyUnits.filter((u) => u.kind === 'op').sort((x, y) => x.deploySeq - y.deploySeq);
  assert.equal(angel.defId, ANGEL, 'she comes first');
  assert.deepEqual(blessed({ b }, angel).map((u) => u.id), [second.id], PICK_WHY);
  m.dispose?.();
});

const GHOST = 'chess_char_5_13_a', EMBRACE = 'ghost2:embrace';
/** The switches of `u`'s aura buff on `e` the view gets: [1 on / 0 off, …]. */
const shown = (h, u, e) => h.eventsOf('status').filter((x) => x[1] === e.id && x[2] === `${EMBRACE}:${u.id}`).map((x) => x[3]);

test('归溟幽灵鲨 拥抱自我: the 替身\'s aura buff is on each selectable ground enemy in range, shown to the view, its damage 0.9 s after it and each second; two of her count twice', () => {
  const { h, us: [g, g2] } = field([[GHOST, 0, 10, 4], [GHOST, 0, 10, 6]]);
  const e = still(h, 'ground', [10, 5]), f = still(h, 'fly', [10, 5]), hid = still(h, 'ground', [10, 5]), far = still(h, 'ground', [10, 8]);
  h.b.addBuff(hid, { key: 'test:hide', flags: { stealth: true } });
  const hits = [];
  h.b.on('damaged', (c) => { if ((c.dmg.tags || []).includes('embrace')) hits.push([c.source, c.target, h.b.time]); });
  const fall = (u) => h.b.dealDamage(null, u, { amount: 1e9, type: 'true' });
  h.run(1);
  assert.equal(moveOf(e, EMBRACE).length, 0, 'the 本体 has no aura');
  fall(g);
  assert.ok(g.trait.doll && g.trait.dollSwitching);
  h.run(1.5);
  assert.equal(moveOf(e, EMBRACE).length, 0, 'none during the switch');
  assert.ok(h.runUntil(() => moveOf(e, EMBRACE).length, 1), WHY);
  const on = h.b.time, slow = 1 + g.def.talents[0].bb.move_speed;
  near(e.s.moveSpeed, e.base.moveSpeed * slow, 'one');
  assert.deepEqual([f, hid, far].map((x) => moveOf(x, EMBRACE).length), [0, 0, 0], `no air, no 隐匿 enemy, none out of range — ${WHY}`);
  assert.deepEqual(shown(h, g, e), [1], 'render/fxstatus.js KEY_FX draws it');
  h.run(3);
  const at = hits.filter((x) => x[0] === g && x[1] === e).map((x) => x[2] - on);
  assert.equal(at.length, 3);   // (`on` is the end of the step that put it on, which already counts)
  at.forEach((t, i) => assert.ok(t > 0.8 + i && t < 0.91 + i, `the damage at ${at} (firstTriggerInterval 0.9, triggerInterval 1) — ${WHY}`));
  assert.ok(hits.every((x) => x[1] === e));
  fall(g2);
  assert.ok(h.runUntil(() => moveOf(e, EMBRACE).length === 2, 4), 'independentCharacterSource');
  near(e.s.moveSpeed, e.base.moveSpeed * slow * slow, 'two');
  // she falls as the 替身, the other goes back to the 本体: each buff goes at once
  fall(g);
  assert.ok(!g.alive);
  assert.deepEqual([moveOf(e, EMBRACE).length, shown(h, g, e)], [1, [1, 0]]);
  assert.ok(h.runUntil(() => !g2.trait.doll, 25));
  assert.equal(moveOf(e, EMBRACE).length, 0);
  const n = hits.length;
  h.run(3);
  assert.equal(hits.length, n, 'no damage after it');
  done(h);
});

test('归溟幽灵鲨 拥抱自我 on the real match path: the enemies her 替身 meets get the buff and the status that draws it', async () => {
  const { makeMatch } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats: [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }], seed: 3 }).start();
  h.toPrep(3);
  const m = h.m, ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const piece = ps.acquireChess(GHOST, { source: 'buy' });
  assert.ok(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row: 10, col: 4 }, dir: 'RIGHT' }).ok);
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(buildBattleSpec({ ...m._normalOpts(ps), battleId: 'rg', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent }))), m.ds);
  const status = [];
  const ev = b._ev.bind(b);
  b._ev = (x) => { if (x[0] === 'status' && String(x[2]).startsWith(`${EMBRACE}:`)) status.push([x[1], x[3]]); return ev(x); };
  const g = () => b.allyUnits.find((u) => u.defId === GHOST);
  let met = null;
  for (let i = 0; i < 30 * 200 && !met; i++) {
    b.step();
    const u = g();
    if (u?.alive && u.deployed && !u.trait.doll && b.enemies.some((e) => e.alive && !e.isFlying && Math.hypot(e.x - u.x, e.y - u.y) < 2.5)) b.dealDamage(null, u, { amount: 1e9, type: 'true' });
    met = b.enemies.find((e) => e.buffs.some((x) => x.key === `${EMBRACE}:${u?.id}`)) ?? null;
  }
  assert.ok(met, `no enemy met the 替身 — ${WHY}`);
  assert.ok(status.some(([id, v]) => id === met.id && v === 1), 'the status the view draws it from');
  m.dispose?.();
});

const FIELD_WHY = 'docs/rules/sim.md 「필드 전체의 오라」';
const pside = (playerId, seat, units) => ({ playerId, seat, side: seat ? 'R' : 'L', colOffset: 0, bonds: {}, bandId: null, playerEffects: [], units });

test('技力光环 of 白面鸮, 莫斯提马 and 铃兰 are one override group: the strongest counts whoever came last, any player\'s, and the next takes over at once', () => {
  const PLOSIS = 'chess_char_4_21_a', MOSTMA = 'chess_char_4_02_a', LISA = 'chess_char_5_10_a', GUARD = 'chess_char_1_01_a';
  const v = (id) => CHESS[id].talents[0].bb.sp_recovery_per_sec;
  assert.ok(v(PLOSIS) < v(MOSTMA) && v(PLOSIS) < v(LISA));
  for (const order of [[PLOSIS, MOSTMA, LISA, GUARD], [GUARD, LISA, MOSTMA, PLOSIS]]) {
    const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: ENEMIES }, players: [0, 1].map((s) => pside(`p${s + 1}`, s,
      order.flatMap((chessId, i) => (i % 2 === s ? [{ uid: i + 1, kind: 'chess', chessId, row: 10 + s, col: 3 + i }] : [])))) });
    h.step();
    const u = Object.fromEntries(order.map((id, i) => [id, h.unit(i + 1)]));
    const sp = (id) => u[id].s.spRecovery - u[id].base.spRecovery;
    const is = (want, at) => { for (const [id, x] of Object.entries(want)) assert.ok(Math.abs(sp(id) - x) < 1e-9, `${order} ${at}: ${id} ${sp(id)} vs ${x} — ${FIELD_WHY}`); };
    is({ [GUARD]: v(PLOSIS), [PLOSIS]: v(PLOSIS), [MOSTMA]: v(MOSTMA), [LISA]: v(LISA) }, 'all three');
    h.b.addBuff(u[GUARD], { key: 'test:iso', flags: { isolated: true } });
    h.run(1);
    is({ [GUARD]: v(PLOSIS) }, 'one that has it keeps it when it turns 孤立');
    h.b.retreat(u[PLOSIS]);
    is({ [GUARD]: 0, [MOSTMA]: v(MOSTMA), [LISA]: v(LISA) }, 'without 白面鸮');
    done(h);
  }
  // two of a kind: the other one's buff holds as one leaves
  const { h, us: [a, b, g] } = field([[PLOSIS, 0, 10, 3], [PLOSIS, 0, 10, 4], [GUARD, 0, 10, 5]]);
  for (const x of [a, b]) {
    assert.ok(Math.abs(g.s.spRecovery - g.base.spRecovery - v(PLOSIS)) < 1e-9, `once — ${FIELD_WHY}`);
    h.b.retreat(x);
  }
  assert.equal(g.s.spRecovery, g.base.spRecovery, 'both left');
  done(h);
});

test('技力光环: an ally that is 孤立 as it comes is asked once and never gets it', () => {
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: ENEMIES }, units: ['chess_char_4_21_a', 'chess_char_1_01_a'].map((chessId, i) => ({ uid: i + 1, chessId, row: 10, col: 3 + i })),
    setup: (bt) => bt.on('deploy', ({ unit: u }) => { if (u.uid === 2) bt.addBuff(u, { key: 'test:iso', flags: { isolated: true } }); }, { priority: 1e6 }) });
  h.run(0.5);
  h.b.removeBuff(h.unit(2), 'test:iso');
  h.run(0.5);
  assert.equal(h.unit(2).s.spRecovery, h.unit(2).base.spRecovery, FIELD_WHY);
  assert.ok(h.unit(1).s.spRecovery > h.unit(1).base.spRecovery, 'her own (the case ran)');
});

// ---- the whole-field auras of 焰尾, 星熊, 歌蕾蒂娅, 灵知, 空弦 and 凯瑟琳 (kits/shared/tier3.js globalAura)
const [FLAMETAIL, HOSHIGUMA, GLADIIA, GNOSIS, ARCHETTO, CATHERINE] = ['chess_char_4_19_a', 'chess_char_4_17_a', 'chess_char_4_12_a', 'chess_char_4_13_a', 'chess_char_3_21_a', 'chess_char_4_11_a'];
const KJERAG = 'chess_char_1_02_a', ABYSSAL = 'chess_char_2_07_a', METEOR = 'chess_char_3_17_a';
const GLOBAL_WHY = 'docs/rules/sim.md 「필드 전체의 오라」';
const talent = (id, i) => CHESS[id].talents[i].bb;
/** Two players' boards on one field: `left` / `right` [chessId, row, col, skillIndex?], uids in that order. */
function shared(left, right, o = {}) {
  const side = (playerId, seat, list, uid0) => ({ playerId, seat, side: seat ? 'R' : 'L', colOffset: 0, bonds: {}, bandId: null, playerEffects: [],
    units: list.map(([chessId, row, col, skillIndex], i) => ({ uid: uid0 + i, kind: 'chess', chessId, row, col, ...(skillIndex == null ? {} : { skillIndex }) })) });
  const h = makeBattle({ autoFinish: false, timeLimit: 900, captureNoisy: true, defs: { enemies: ENEMIES }, flags: { dpPerSec: 0, dpMax: 999 }, players: [side('p1', 0, left, 1), side('p2', 1, right, 1 + left.length)], ...o });
  o.beforeStart?.(h.b);
  h.step();
  return { h, us: [...left, ...right].map((_, i) => h.unit(i + 1)) };
}
const ofKey = (u, key) => u.buffs.filter((b) => b.key.startsWith(`${key}:`));

test('the auras of 焰尾, 星熊, 歌蕾蒂娅 and 灵知 reach the operators of the other player of the field, and end as she falls', () => {
  for (const [id, key, taker, other, wait] of [[FLAMETAIL, 'flamtl:dodge', FLAMETAIL, KJERAG, 0], [HOSHIGUMA, 'hsguma:def', HOSHIGUMA, METEOR, 0],
    [GLADIIA, 'glady:tide', ABYSSAL, KJERAG, 0], [GNOSIS, 'gnosis:resist', KJERAG, ABYSSAL, talent(GNOSIS, 1).interval]]) {
    const { h, us: [src, a, b] } = shared([[id, 10, 3]], [[taker, 10, 6], [other, 12, 6]]);
    assert.notEqual(src.ownerId, a.ownerId);
    if (wait) { h.run(wait - 0.5); assert.equal(ofKey(a, key).length, 0, `${id}: not before ${wait} s`); h.run(0.5); }
    assert.ok(a.findBuff(`${key}:${src.id}`), `${id}: an operator of the other player — ${GLOBAL_WHY}`);
    assert.equal(ofKey(b, key).length, 0, `${id}: not one its validator refuses`);
    fall(h, src);
    assert.equal(a.findBuff(`${key}:${src.id}`), null, `${id}: gone at once with her — ${GLOBAL_WHY}`);
    done(h);
  }
});

test('two of the same source count once: the dodge of 焰尾, the DEF of 星熊, the damage cut of 歌蕾蒂娅, the 抵抗 of 灵知', () => {
  const two = (id, taker) => shared([[id, 10, 3], [taker, 12, 3]], [[id, 10, 6]]);
  const { us: [hoshi] } = two(HOSHIGUMA, KJERAG);
  assert.equal(ofKey(hoshi, 'hsguma:def').length, 2);
  assert.equal(hoshi.skill.id, 'skchr_hsguma_2');
  near(hoshi.s.def, hoshi.base.def * (1 + talent(HOSHIGUMA, 1).def + CHESS[HOSHIGUMA].skill.bb.def), 'one DEF buff');
  const { us: [flame] } = two(FLAMETAIL, KJERAG);
  near(flame.s.dodgePhys, talent(FLAMETAIL, 1).prob, 'one dodge');

  const { h, us: [, ghost] } = two(GLADIIA, ABYSSAL);
  const e = h.spawn('sea', { pos: [12, 9] });
  h.b.dealDamage(e, ghost, { amount: 100, type: 'arts' });
  near(ghost.s.maxHp - ghost.hp, 100 * (1 - ghost.s.res / 100) * (1 - talent(GLADIIA, 0).damage_resistance), 'one damage cut');

  const { h: k, us: [, kj, g2] } = two(GNOSIS, KJERAG);
  const r = -talent(GNOSIS, 1).one_minus_status_resistance;
  k.run(talent(GNOSIS, 1).interval);
  near(k.b.resistOf(kj), r, 'one 抵抗');
  k.b.applyStatus(kj, 'palsy', { value: 5, duration: 100 });
  const n0 = kj.findBuff('palsy').stacks;
  k.run(5);
  assert.equal(kj.findBuff('palsy').stacks, n0 - 1, 'one 麻痹 layer per period, not one per 灵知');
  fall(k, g2);
  near(k.b.resistOf(kj), r, 'the other one goes on');
});

test('孤立: 歌蕾蒂娅, 灵知 and 空弦 give theirs to such an operator (their validators), 焰尾 and 星熊 do not', () => {
  for (const [id, key, taker, takes, wait] of [[GLADIIA, 'glady:tide', ABYSSAL, true, 0], [GNOSIS, 'gnosis:resist', KJERAG, true, talent(GNOSIS, 1).interval],
    [ARCHETTO, 'archet:tactics', METEOR, true, 0], [FLAMETAIL, 'flamtl:dodge', FLAMETAIL, false, 0], [HOSHIGUMA, 'hsguma:def', HOSHIGUMA, false, 0]]) {
    const { h, us: [src, a] } = shared([[id, 10, 3]], [[taker, 10, 6]], { setup: (bt) => bt.on('deploy', ({ unit: u }) => { if (u.uid === 2) bt.addBuff(u, { key: 'test:iso', flags: { isolated: true } }); }, { priority: 1e6 }) });
    h.run(wait);
    assert.ok(a.s.flags.isolated);
    assert.equal(!!a.findBuff(`${key}:${src.id}`), takes, `${id} — ${GLOBAL_WHY}`);
  }
});

test('空弦 兰登战术: each sniper of either player counts its own interval; of two 空弦 one counts, the other goes on as she falls', () => {
  const { interval, sp } = talent(ARCHETTO, 0);
  const { h, us: [a1, met, a2] } = shared([[ARCHETTO, 10, 3], [METEOR, 12, 3]], [[ARCHETTO, 10, 6]], { hooks: ['spGain'] });
  assert.notEqual(met.ownerId, a2.ownerId);
  assert.equal(ofKey(met, 'archet:tactics').length, 2);
  const got = () => h.hooksOf('spGain').filter((c) => c.unit === met && c.reason === 'talent').map((c) => c.amount);
  h.run(interval * 2 + 0.1);
  assert.deepEqual(got(), [sp, sp], `one of the two — ${GLOBAL_WHY}`);
  h.b.removeBuff(a1, 'talent:archet_shield');
  fall(h, a1);
  assert.deepEqual(ofKey(met, 'archet:tactics').map((b) => b.source.id), [a2.id]);
  h.run(interval - 0.2);
  assert.equal(got().length, 2, 'the count of the other one starts as it takes over');
  h.run(0.3);
  assert.equal(got().length, 3);
  done(h);
});

test('凯瑟琳 S1 岁月锻打: the holders of a device shield, of either player, once whoever gives it, and only while they hold it', () => {
  const { h, us: [c1, a, c2, b] } = shared([[CATHERINE, 10, 3, 0], [HOSHIGUMA, 12, 3]], [[CATHERINE, 10, 6, 0], [KJERAG, 12, 6]]);
  const atk = CHESS[CATHERINE].skills.find((s) => s.skillId === 'skchr_cathy_1').bb.s1_atk;
  const forged = (u) => u.buffs.filter((x) => x.key.startsWith('cathy_s_1[attr]')).length;
  near(c1.s.atk, c1.base.atk * (1 + atk), 'her own');
  assert.equal(forged(a) + forged(b), 0);
  for (const u of [a, b, c2]) h.b.addBuff(u, { key: 'cathy:shield', shield: 100, source: c1 });
  h.run(0.25);
  for (const u of [a, b, c2]) { assert.equal(forged(u), 1, `${u.defId}: one buff — ${GLOBAL_WHY}`); near(u.s.atk, u.base.atk * (1 + atk), 'ATK'); }
  for (const u of [c1, a, b, c2]) assert.ok(u.buffs.find((x) => x.key.startsWith('cathy_s_1[attr]')).visible, 'sent to the view, which draws it');
  for (const u of [b, c2]) h.b.removeBuff(u, 'cathy:shield');
  h.run(0.25);
  assert.deepEqual([forged(a), forged(b), forged(c2)], [1, 0, 1], 'gone with the shield; her own stays');
  done(h);
  const evs = h.events;
  const at = (kind) => evs.findIndex((e) => e[0] === kind && (kind === 'spawn' ? e[1].id === c1.id : e[1] === c1.id && e[2] === 'cathy_s_1[attr]'));
  assert.ok(at('spawn') >= 0 && at('status') > at('spawn'), 'her own is announced after her spawn, or no view would have it');
  const { h: h2, us: [c, other] } = shared([[CATHERINE, 10, 3, 0]], [[KJERAG, 12, 6]]);
  h2.b.addBuff(other, { key: 'cathy:shield', shield: 100, source: c });
  h2.run(0.25);
  assert.ok(other.findBuff(`cathy_s_1[attr]:${c.id}`), `an operator of the other player — ${GLOBAL_WHY}`);
});

test('凯瑟琳\'s device: an operator of either player it faces; of two devices the first holds, and the next one starts anew as it goes', () => {
  const T = 'token_10041_cathy_catsld';
  const { h, us: [c1, a, c2] } = shared([[CATHERINE, 10, 3, 1], [KJERAG, 11, 5]], [[CATHERINE, 12, 8, 1]]);
  h.run(1);
  const dev = (o, r, c, dir) => { const d = h.b.spawnToken(o, T, r, c, { dir }); assert.ok(d, `${r},${c}`); h.step(); return d; };
  const d2 = dev(c2, 11, 4, 'RIGHT'), sh = () => a.findBuff('cathy:shield'), cap = (o) => o.s.maxHp * h.b.tokenDef(T, o).talents[0].bb.max_shield_ratio;
  assert.ok(sh()?.source === d2, `the other player's operator — ${GLOBAL_WHY}`);
  h.b.dealDamage(null, a, { amount: 100, type: 'true' });
  const d1 = dev(c1, 11, 6, 'LEFT');
  assert.ok(sh().source === d2 && sh().shield < cap(c2), 'the first one holds, nothing added');
  h.b.retreat(d2, { reason: 'expired', permanent: true, dying: false });
  assert.ok(sh()?.source === d1, 'the second takes over at once');
  near(sh().shield, cap(c1), 'with the full shield');
  h.b.retreat(d1, { reason: 'expired', permanent: true, dying: false });
  assert.equal(sh(), null, 'the shield leaves with its device');
  done(h);
});

test('凯瑟琳 S2 战火淬炼: refills through any player\'s device at once and each second; that device\'s own refill rests only for its own 凯瑟琳', () => {
  const T = 'token_10041_cathy_catsld';
  for (const [caster, own] of [[0, true], [1, false]]) {
    const { h, us } = shared([[CATHERINE, 10, 3, 1], [KJERAG, 11, 5]], [[CATHERINE, 12, 8, 1]]);
    h.run(1);
    const c1 = us[0], a = us[1], c = us[caster ? 2 : 0], t = h.b.tokenDef(T, c1).talents[0].bb, bb = CHESS[CATHERINE].skills[1].bb;
    assert.ok(h.b.spawnToken(c1, T, 11, 4, { dir: 'RIGHT' }));
    h.step();
    const fills = [];
    const amount = () => a.findBuff('cathy:shield')?.shield ?? 0;
    h.b.dealDamage(null, a, { amount: amount(), type: 'true' });
    force(h, c);
    assert.equal(amount(), 0);
    assert.ok(h.runUntil(() => c.skill.active, 3));
    const t0 = h.b.time, unitFill = () => c1.s.maxHp * bb.overwrite_ratio;
    let last = 0;
    while (h.b.time - t0 < 3.95) { h.step(); const n = amount(); if (n > last + 1e-6) { fills.push([h.b.time - t0, (n - last) / unitFill()]); last = n; } if (n >= c1.s.maxHp * t.max_shield_ratio - 1e-6) break; }
    assert.ok(fills.length >= 3 && fills[0][0] < 0.1, `at once, though just hit: ${JSON.stringify(fills)} — ${GLOBAL_WHY}`);
    assert.ok(fills[1][0] - fills[0][0] > 0.9 && fills[1][0] - fills[0][0] < 1.1, 'each second');
    near(fills[0][1], 1, '6 % of the max HP of the device\'s 凯瑟琳');
    // the device's own timer, 6 s after the last damage: beside the skill of another 凯瑟琳, not of its own
    const hold = catCoreOf(h.b, a);
    let own2 = 0;
    const refill = hold.refill;
    hold.refill = () => { own2++; refill(); };
    h.run(t.interval + 2.5);
    const inS2 = own2;
    assert.ok(c.skill.active);
    assert.ok(own ? inS2 <= 9 && inS2 >= 7 : inS2 >= 10, `${own ? 'the skill\'s only' : 'both'}: ${inS2}`);
    done(h);
  }
});

test('凯瑟琳\'s device: a damage the operator does not take (无敌) starts its 5 s again too', () => {
  const { h, us: [c, a] } = shared([[CATHERINE, 10, 3, 0], [KJERAG, 11, 5]], []);
  h.run(1);
  const T = 'token_10041_cathy_catsld';
  assert.ok(h.b.spawnToken(c, T, 11, 4, { dir: 'RIGHT' }));
  h.step();
  const sh = () => a.findBuff('cathy:shield').shield;
  h.b.dealDamage(null, a, { amount: 100, type: 'true' });
  const left = sh();
  h.run(4);
  h.b.addBuff(a, { key: 'test:inv', flags: { invulnerable: true } });
  h.b.dealDamage(null, a, { amount: 100, type: 'true' });
  h.run(5.8);
  near(sh(), left, 'no refill yet');
  h.run(0.4);
  assert.ok(sh() > left, '6 s after it');
  done(h);
});

// ---- the deck buffs (kits/shared/tier3.js deckBuff, the client's DeckBuffTalent) and 信仰搅拌机's reloads: every player's operators
const DECK_WHY = 'docs/rules/sim.md 「편성 버프」';
const CUTTLE = 'chess_char_2_23_a', CLOSURE = 'chess_char_5_21_a', SHU = 'chess_char_5_05_a', RMIXER = 'chess_char_4_01_a';
/** The pieces of 规程 among `ids`, as defs. */
const act3Defs = (...ids) => ({ defs: { enemies: ENEMIES, chess: Object.fromEntries(ids.map((id) => [id, pieceRec(id, 0)])) } });

test('the deck buffs of 斯卡蒂, 安哲拉, 归溟幽灵鲨, 银灰 and 可露希尔 reach the operators of the other player, whether or not the source is on the field', () => {
  const RHODES = Object.keys(CHESS).find((k) => k.endsWith('_a') && CHESS[k].nationId === 'rhodes');
  assert.ok(RHODES);
  for (const [id, key, taker, other, defs] of [['chess_char_3_05_a', 'talent:skadi_predator', ABYSSAL, KJERAG], [CUTTLE, 'cuttle_t_1', ABYSSAL, KJERAG, act3Defs(CUTTLE)],
    ['chess_char_5_13_a', 'ghost2:abyss', ABYSSAL, KJERAG], ['chess_char_4_22_a', 'svrash:leader', KJERAG, null], [CLOSURE, 'talent:closur:rhodes', RHODES, KJERAG, act3Defs(CLOSURE)]]) {
    const { h, us: [src, a, b] } = shared([[id, 10, 3]], [[taker, 10, 6], [other ?? taker, 12, 6]], defs ?? {});
    const has = (u) => u.buffs.some((x) => x.key === key || x.key === `${key}:${src.id}`);
    assert.notEqual(src.ownerId, a.ownerId);
    assert.ok(has(a), `${id}: an operator of the other player — ${DECK_WHY}`);
    if (other) assert.ok(!has(b), `${id}: not one its selector leaves out`);
    fall(h, src);
    assert.ok(has(a), `${id}: kept while she is down — ${DECK_WHY}`);
    done(h);
  }
});

test('deck buffs of two of a kind: 斯卡蒂 once, 安哲拉 twice (disableOverride)', () => {
  const { h, us: [, , a] } = shared([['chess_char_3_05_a', 10, 3]], [['chess_char_3_05_b', 10, 5], [ABYSSAL, 10, 7]]);
  assert.equal(a.buffs.filter((b) => b.key.startsWith('talent:skadi_predator')).length, 1, DECK_WHY);
  done(h);
  const c = shared([[CUTTLE, 10, 3]], [[CUTTLE, 10, 5], [ABYSSAL, 10, 7]], act3Defs(CUTTLE));
  assert.equal(ofKey(c.us[2], 'cuttle_t_1').length, 2, DECK_WHY);
  done(c.h);
});

test('风笛 军事传统 and 荒芜拉普兰德 叙拉古的荣幸: the SP at deployment, for either player\'s operators, once however many of her', () => {
  for (const [id, sp, takers] of [['chess_char_4_07_a', talent('chess_char_4_07_a', 1).sp, (c) => c.profession === 'PIONEER'], ['chess_char_6_18_a', talent('chess_char_6_18_a', 1).sp, (c) => c.powers.includes('siracusa')]]) {
    const taker = Object.keys(CHESS).find((k) => k.endsWith('_a') && k !== id && takers(CHESS[k]) && CHESS[k].skill.spCost > 0);
    assert.ok(taker && sp > 0, `${id}: a taker and a value`);
    const spOf = (left) => shared(left, [[taker, 10, 6]]).us.at(-1).skill.sp;
    const base = spOf([[KJERAG, 10, 3]]);
    assert.ok(Math.abs(spOf([[id, 10, 3]]) - base - sp) < 0.2, `${id} → ${taker} — ${DECK_WHY}`);
    assert.ok(Math.abs(spOf([[id, 10, 3], [id, 12, 3]]) - base - sp) < 0.2, `${id} twice → once — ${DECK_WHY}`);
  }
});

test('黍 with four 【岁】: each deck is counted by itself, so the other player\'s four give it to that player\'s operators only', () => {
  const sui = ['chess_char_5_12_a', 'chess_char_6_03_a'];
  const { h, us: [shu, a, ...rest] } = shared([[SHU, 10, 3], [KJERAG, 12, 3]], [[sui[0], 9, 6], [sui[1], 11, 6], [sui[0], 9, 8], [sui[1], 11, 8], [METEOR, 12, 6]], act3Defs(SHU));
  for (const u of rest) assert.ok(u.findBuff('talent:shu:sui'), `${u.defId} — ${DECK_WHY}`);
  for (const u of [shu, a]) assert.equal(u.findBuff('talent:shu:sui'), null, `${u.defId}: its deck has one 【岁】 — ${DECK_WHY}`);
  done(h);
});

// ---- the deck modifiers of the deployment cost and the DP (Battle.addDeckModifier): merged over all players too
const SILENCE = 'chess_char_2_02_a', TEXAS = 'chess_char_1_08_a', GRAVEL = 'chess_char_2_12_a', MLYSS = 'chess_char_6_11_a';

test('缪尔赛思 开源节流: every player\'s 莱茵生命 operators cost less, once however many of her, the first deployed no less than the others', () => {
  const cut = talent(MLYSS, 1).cost;
  assert.ok(cut < 0 && talent(MLYSS, 1).runtime_cost < 0, 'the case has both values');
  for (const left of [[[MLYSS, 10, 3]], [[MLYSS, 10, 3], [MLYSS, 12, 3]]]) {
    const { h, us } = shared([...left, [SILENCE, 9, 3]], [[SILENCE, 10, 6], [KJERAG, 12, 6]]);
    for (const u of us) assert.equal(u.base.cost, CHESS[u.defId].stats.cost + (u.defId === KJERAG ? 0 : cut), `${u.defId} of ${u.ownerId} — ${DECK_WHY}`);
    done(h);
  }
});

test('德克萨斯 战术快递: the initial DP of every player, once for each of her', () => {
  const n = talent(TEXAS, 0).cost, dpOf = (left) => shared(left, [[KJERAG, 10, 6]]).h.b.players.map((p) => p.dp);
  const base = dpOf([[KJERAG, 10, 3]]);
  assert.ok(n > 0);
  assert.deepEqual(dpOf([[TEXAS, 10, 3]]), base.map((v) => v + n), DECK_WHY);
  assert.deepEqual(dpOf([[TEXAS, 10, 3], [TEXAS, 12, 3]]), base.map((v) => v + 2 * n), DECK_WHY);
});

test('砾 快速部署: her own cost only, taken off after a relic changed the operator\'s base cost', () => {
  const c = talent(GRAVEL, 0).cost, base = CHESS[GRAVEL].stats.cost;
  const { h, us: [a, b, k] } = shared([[GRAVEL, 10, 3]], [[GRAVEL, 10, 6], [KJERAG, 12, 6]], { beforeStart: (b0) => { b0.allyUnits[0].base.cost *= 2; } });
  assert.deepEqual([a.base.cost, b.base.cost, k.base.cost], [2 * base + c, base + c, CHESS[KJERAG].stats.cost], DECK_WHY);
  done(h);
});

test('可露希尔 极限调度: every player may pay down to the lowered limit of the DP; of two of her the higher limit counts', () => {
  const at = (id, n) => pieceRec(id, 0).talents[1].bb.cost - n;   // the second one: a lower limit still
  const lim = at(CLOSURE, 0), low = structuredClone(pieceRec(CLOSURE, 0));
  assert.ok(lim < 0);
  low.talents[1].bb.cost = at(CLOSURE, 2);
  const defs = { defs: { enemies: ENEMIES, chess: { [CLOSURE]: pieceRec(CLOSURE, 0), low: { ...low, id: 'low' } } } };
  for (const left of [[[CLOSURE, 10, 3]], [['low', 12, 3], [CLOSURE, 10, 3]]]) {
    const { h, us } = shared(left, [[KJERAG, 10, 6]], defs);
    const a = us.at(-1), p = h.b.getPlayer(a.ownerId);
    assert.deepEqual(h.b.players.map((x) => x.dpMin), [lim, lim], DECK_WHY);
    fall(h, a);
    p.dp = a.base.cost + lim - 1;
    h.run(a.base.respawnTime + 2);
    assert.ok(!a.alive, 'one DP short');
    p.dp = a.base.cost + lim;
    h.run(1);
    assert.ok(a.alive, `redeployed — ${DECK_WHY}`);
    assert.equal(p.dp, lim);
    h.b.addDp(a.ownerId, -5);
    assert.equal(p.dp, lim, 'not below the limit');
    done(h);
  }
  const { h } = shared([[KJERAG, 10, 3]], [[KJERAG, 10, 6]]);
  assert.deepEqual(h.b.players.map((x) => x.dpMin), [0, 0]);
  done(h);
});

test('信仰搅拌机 S1 and S3 reload the running ammo skill of the other player\'s 拉特兰 operator', () => {
  for (const skill of [0, 2]) {
    const { h, us: [src, a] } = shared([[RMIXER, 10, 3, skill]], [[RMIXER, 10, 4, 2]]);
    h.run(1);
    force(h, a);
    assert.ok(h.runUntil(() => a.skill.active, 3), 'the case ran');
    a.skill.ammoLeft = 5;
    if (skill === 0) still(h, 'ground', [10, 5]);
    force(h, src);
    assert.ok(h.runUntil(() => a.skill.ammoLeft > 5, 5), `S${skill + 1} — docs/rules/sim.md 「편성 버프」`);
    done(h);
  }
});

test('a tile aura ends at once when its source leaves the field, not a beat later', () => {
  const { h, us: [src] } = field([['chess_char_4_09_b', 0, 10, 4]]);
  const e = still(h, 'ground', [10, 5]);
  h.run(0.5);
  assert.equal(moveOf(e, 'miuzki_e_trait').length, 1, 'the case ran');
  fall(h, src);
  assert.equal(moveOf(e, 'miuzki_e_trait').length, 0, WHY);
  done(h);
});
