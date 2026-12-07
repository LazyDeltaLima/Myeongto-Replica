// Friendly selectors and the entity category TRAP_OR_ITEM (docs/rules/sim.md 「치료 금지와 孤立」, 고무 bullet): the official
// target check tests a selector's `targetCategory` mask against the unit's category before anything else, and nearly every
// friendly selector (heals, auras, buffs) takes 1 DEFAULT only; no enemy selector, tile or stage device takes it either, an
// 无视无法选择 hit included (targeting.js outOfCategory) — a summon of category 2 (tokens.json `trapCategory`, the
// engine flag of the same name) is no heal / buff / aura target, unless the selector's mask holds 2 (维娜·维多利亚's
// 诸王的叹息: Battle.allySelectable `trapCategory`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { COLS } from '../../server/sim/constants.js';
import { canTargetAlly, areaSelectable } from '../../server/sim/targeting.js';
import { hasGeneratedData, getDefaultSource } from '../../server/sim/simdata.js';
import { field as seasonField } from '../helpers/seasonPieces.js';
import { PROTECT } from '../../server/sim/content/kits/shared/tier1.js';

/** '타자기' (酒神's summon): category 2 in its data, no 禁疗 / 孤立 of its own. */
const TYPEWRITER = 'token_10054_phatm2_encdool';
const WHY = 'docs/rules/sim.md 「치료 금지와 孤立」 고무 불릿: a friendly selector of targetCategory 1 refuses a TRAP_OR_ITEM unit (Battle.allySelectable)';
const guard = (id) => chessRec({ id, skill: null, stats: { maxHp: 5000, atk: 0 } });
const medic = (id, sub) => chessRec({ id, profession: 'MEDIC', subProfessionId: sub, dmgType: 'heal', attackKind: 'heal', stats: { atk: 200 }, rangeGrid: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [-1, 0], [-1, 1], [-1, 2]], skill: null });
const done = (h) => { checkInvariants(h.b); assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0])); };

/** A medic of `sub` at (10, 3), a guard at (10, 4), '타자기' (its data) at (11, 4) — both in the medic's range. */
function field(sub) {
  const h = makeBattle({
    seed: 5, autoFinish: false, timeLimit: 200, content: 'none',
    defs: { chess: { t_medic: medic('t_medic', sub), t_a: guard('t_a') } },
    units: [{ chessId: 't_medic', row: 10, col: 3 }, { chessId: 't_a', row: 10, col: 4 }],
  });
  h.step();
  const m = h.unit('t_medic'), a = h.unit('t_a');
  const t = h.b.spawnToken(m, TYPEWRITER, 11, 4, { anySource: true });
  assert.ok(t && t.alive && t.s.flags.trapCategory === true, `'타자기' holds trapCategory from its data (tools/build-data.mjs tokenCategory)`);
  assert.ok(!t.s.flags.noHeal && !t.s.flags.isolated, `'타자기' has no 禁疗 / 孤立 of its own: only its category keeps the heal off`);
  return { h, m, a, t };
}

test('the selection helpers refuse a TRAP_OR_ITEM ally, a selector that takes category 2 (`trapCategory`) takes it, the selector\'s owner is never refused', () => {
  const { h, m, a, t } = field('physician');
  const b = h.b;
  assert.ok(!b.allySelectable(t, m), WHY);
  assert.ok(!b.allySelectable(t, m, { ignoreAllyTargetFree: true }), `${WHY} — ahead of ignoreAllyTargetFree`);
  assert.ok(b.allySelectable(t, m, { trapCategory: true }), 'a selector whose targetCategory holds 2 takes it');
  assert.ok(b.allySelectable(t, t), 'the unit itself');
  assert.ok(b.allySelectable(a, m));
  assert.ok(!b.alliesFor(m).includes(t) && b.alliesFor(m, null, { trapCategory: true }).includes(t), `alliesFor: ${WHY}`);
  assert.ok(!b.alliesInGrid(m).includes(t) && b.alliesInGrid(m, { trapCategory: true }).includes(t) && b.alliesInGrid(m).includes(a), `alliesInGrid: ${WHY}`);
  t.hp = t.s.maxHp * 0.2; a.hp = 4900;
  assert.deepEqual(b.injuredAlliesInKeys(m.rangeKeys, m).map((x) => x.defId), ['t_a'], `injuredAlliesInKeys: ${WHY}`);
  assert.ok(b.injuredAlliesInKeys(m.rangeKeys, m, false, { trapCategory: true }).includes(t));
  done(h);
});

test('a medic (医师) and a chain healer (链愈师) heal the injured guard, never the lower injured TRAP_OR_ITEM summon', () => {
  for (const sub of ['physician', 'chainhealer']) {
    const { h, a, t } = field(sub);
    t.hp = t.s.maxHp * 0.1; a.hp = 4000;
    const tHp = t.hp;
    h.run(3.1);
    assert.equal(t.hp, tHp, `${sub}: no heal on '타자기' — ${WHY}`);
    assert.ok(a.hp > 4000, `${sub}: the guard is healed`);
    done(h);
  }
});

test('维娜·维多利亚 诸王的叹息 (siege2_t_1, targetCategory 3) reaches a TRAP_OR_ITEM summon of her talent area', () => {
  const h = makeBattle({ seed: 5, autoFinish: false, timeLimit: 200, units: [{ chessId: 'chess_char_6_07_a', row: 10, col: 4 }] });
  h.step();
  const v = h.unit('chess_char_6_07_a');
  const t = h.b.spawnToken(v, TYPEWRITER, 11, 4, { anySource: true });
  assert.ok(t && t.alive && t.s.flags.trapCategory);
  h.run(0.6);
  assert.ok(t.findBuff('siege2:sigh'), '诸王的叹息 on the category-2 summon: its selector takes TRAP_OR_ITEM (docs/rules/sim.md 「치료 금지와 孤立」)');
  assert.ok(v.findBuff('siege2:kings'), 'and she counts it');
  done(h);
});

test('real match path (Match board → buildBattleSpec → createBattleFromSpec): 사일런스 heals the guard, not the injured \'타자기\'', async () => {
  const { hasGeneratedData } = await import('../../server/sim/simdata.js');
  if (!hasGeneratedData()) return;
  const { makeMatch } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 3 }).start();
  h.toPrep(3);
  const m = h.m, ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.shop.level = 5; ps.recompute();
  const place = (id, row, col) => {
    const piece = ps.acquireChess(id, { source: 'buy' });
    assert.ok(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row, col }, dir: 'RIGHT' }).ok, `place ${id}`);
  };
  place('chess_char_2_02_a', 10, 3);
  place('chess_char_1_02_a', 10, 4);
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'cat2', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  b.start();
  while (b.time < 1.5) b.step();   // (the board deploys one by one)
  const s = b.allyUnits.find((x) => x.defId === 'chess_char_2_02_a');
  const g = b.allyUnits.find((x) => x.defId === 'chess_char_1_02_a');
  assert.ok(s && s.alive && g && g.alive, '사일런스 and the guard on the field');
  const t = b.spawnToken(s, TYPEWRITER, 11, 4, { anySource: true });
  assert.ok(t && t.alive && t.s.flags.trapCategory === true, "'타자기' holds trapCategory");
  for (const x of [t, g]) assert.ok(s.rangeKeySet.has(x.tileR * COLS + x.tileC), `${x.defId} in 사일런스's range`);
  t.hp = t.s.maxHp * 0.1; g.hp = g.s.maxHp * 0.8;
  const tHp = t.hp, gHp = g.hp;
  const end = b.time + 4;
  while (b.time < end) b.step();
  assert.equal(t.hp, tHp, `no heal on '타자기' on the real path — ${WHY}`);
  assert.ok(g.hp > gHp, 'the guard is healed');
  assert.equal(b.errors.length, 0);
  m.dispose?.();
});

const ENEMY_WHY = 'docs/rules/sim.md 「치료 금지와 孤立」 고무 불릿: no enemy selection, tile or effect with no source reaches a TRAP_OR_ITEM unit, `ignoreSelect` included (targeting.js outOfCategory)';
const REAL = { skip: !hasGeneratedData() };

test('a TRAP_OR_ITEM summon: no enemy attack / area / 无视无法选择 hit, status or 流失, no 活性源石 effect — its own side\'s damage still lands', REAL, () => {
  const h = makeBattle({
    seed: 5, autoFinish: false, timeLimit: 60, content: 'none', stageId: 'act1autochess_m04',
    defs: { chess: { t_a: guard('t_a') }, enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e7, speed: 0, atk: 500 }) } },
    units: [{ chessId: 't_a', row: 10, col: 6 }], enemies: [{ key: 'enemy_dummy', pos: [10, 7] }],
  });
  h.step();
  const a = h.unit('t_a'), e = h.enemy('enemy_dummy');
  const t = h.b.spawnToken(a, TYPEWRITER, 11, 6, { anySource: true });   // (11, 6): an 活性源石 tile of act1 m04
  assert.ok(t && t.alive && t.s.flags.trapCategory === true);
  h.run(2);
  assert.equal(t.findBuff('terrain:infection'), null, `no 活性源石 effect (its tile takes category 1) — ${ENEMY_WHY}`);
  assert.equal(t.hp, t.s.maxHp, 'no tile damage');
  assert.ok(!canTargetAlly(e, t) && canTargetAlly(e, a), `canTargetAlly: ${ENEMY_WHY}`);
  assert.ok(!areaSelectable(e, t) && areaSelectable(e, a), `areaSelectable: ${ENEMY_WHY}`);
  assert.equal(h.b.dealDamage(e, t, { amount: 300, type: 'true', canDodge: false, ignoreSelect: true }), 0, `an 无视无法选择 hit: ${ENEMY_WHY}`);
  assert.equal(h.b.dealDamage(e, t, { amount: 300, type: 'true', canDodge: false, sourceless: true }), 0, `a 无来源 hit credited to the enemy: ${ENEMY_WHY}`);
  assert.equal(h.b.applyStatus(t, 'stun', { duration: 2, source: e, ignoreSelect: true }), false, `a status: ${ENEMY_WHY}`);
  assert.equal(h.b.loseHp(t, 300, { source: e }), 0, `a 流失: ${ENEMY_WHY}`);
  assert.equal(t.hp, t.s.maxHp);
  assert.ok(h.b.dealDamage(a, t, { amount: 300, type: 'true', canDodge: false }) > 0, 'its own side\'s damage lands (no 无敌)');
  done(h);
});

test('医疗探机 holds no stand-in 无敌 / 禁疗: its category keeps it out of reach, and 诸王的叹息 (targetCategory 3) reaches it', REAL, () => {
  const h = makeBattle({ seed: 5, autoFinish: false, timeLimit: 200, units: [{ chessId: 'chess_char_6_07_a', row: 10, col: 4 }] });
  h.step();
  const v = h.unit('chess_char_6_07_a');
  const d = h.b.spawnToken(v, 'token_10000_silent_healrb', 11, 4, { anySource: true });
  assert.ok(d && d.alive && d.s.flags.trapCategory, '医疗探机 holds trapCategory from its data');
  assert.ok(!d.s.flags.invulnerable && !d.s.flags.noHeal, `no 无敌 / 禁疗 of its own (its prefab holds no abnormal buff) — ${ENEMY_WHY}`);
  h.run(0.6);
  assert.ok(d.findBuff('siege2:sigh'), '诸王的叹息 on 医疗探机 (docs/rules/sim.md 「치료 금지와 孤立」)');
  done(h);
});

test('a RallyPoint summon (伺夜\'s 狼群) is TRAP_OR_ITEM through its switch out of Recharge, DEFAULT in its combat mode', () => {
  const h = makeBattle({ seed: 3, autoFinish: false, timeLimit: 60, units: [{ uid: 1, row: 10, col: 3, chessId: 'chess_char_3_19_a' }, { uid: 2, kind: 'token', tokenId: 'token_10028_vigil_wolf', ownerUid: 1, row: 10, col: 4 }] });
  h.step();
  const w = h.b.allyUnits.find((u) => u.defId === 'token_10028_vigil_wolf');
  assert.ok(w && w.alive && w.s.flags.trapCategory, `born: RallyPoint.get_category = its prefab's _category 2 (tokens.js WOLF_BORN) — ${ENEMY_WHY}`);
  h.run(1.1);
  assert.ok(w.alive && !w.s.flags.trapCategory, 'after vigil_wolf_t_1[reborn] (blackboard category 1): DEFAULT');
  done(h);
});

// Kits that scan the allies themselves (battle.allyUnits / allies() / alliesInRadius) — a selector of targetCategory 1
// goes through Battle.allySelectable too (docs/rules/sim.md 「치료 금지와 孤立」 고무 bullet).
const KIT_WHY = `${WHY} — a kit's own scan of the allies included`;
const plain = (id) => chessRec({ id, skill: null, stats: { maxHp: 1e5 } });
const skillIx = (id, sid) => getDefaultSource().rawChess(id).skills.findIndex((s) => s.skillId === sid);

test('流明 S1 沐雨: the rain reaches the healed ally and its neighbour, not a TRAP_OR_ITEM summon beside it', REAL, () => {
  const id = 'chess_char_6_14_a';
  const h = makeBattle({
    seed: 7, autoFinish: false, timeLimit: 200,
    defs: { chess: { a1: plain('a1'), a2: plain('a2') } },
    units: [{ chessId: id, row: 10, col: 3, skillIndex: skillIx(id, 'skchr_lumen_1'), carryState: { sp: 999 } }, { chessId: 'a1', row: 10, col: 5 }, { chessId: 'a2', row: 11, col: 5 }],
  });
  h.step();
  const u = h.unit(id), a1 = h.unit('a1'), a2 = h.unit('a2');
  const t = h.b.spawnToken(u, TYPEWRITER, 9, 5, { anySource: true });
  assert.ok(t && t.alive && t.s.flags.trapCategory);
  a1.hp = a1.s.maxHp * 0.3; a2.hp = a2.s.maxHp * 0.9; t.hp = t.s.maxHp * 0.9;
  const key = `lumen:rain:${u.id}`;
  assert.ok(h.runUntil(() => !!a1.findBuff(key), 8), 'the rain on the healed ally');
  assert.ok(a2.findBuff(key), 'and on its neighbour');
  assert.equal(t.findBuff(key), null, `no rain on '타자기' — ${KIT_WHY}`);
  done(h);
});

test('퀘르쿠스 丛林的荫庇: 庇护 on the ally of her range, not on a TRAP_OR_ITEM summon there', REAL, () => {
  const { h, u } = seasonField('chess_char_1_11_a', { others: [{ uid: 3, chessId: 'chess_char_1_02_a', row: 10, col: 5 }] });
  const y = h.unit(3);
  const t = h.b.spawnToken(u, TYPEWRITER, 10, 6, { anySource: true });
  assert.ok(t && t.alive && t.s.flags.trapCategory);
  assert.ok(u.rangeKeySet.has(t.tileR * COLS + t.tileC), "'타자기' in her range");
  h.run(0.5);
  assert.ok(y.findBuff(PROTECT), 'the ally has 庇护');
  assert.equal(t.findBuff(PROTECT), null, `no 庇护 on '타자기' — ${KIT_WHY}`);
  done(h);
});

test('引星棘刺 S1: the guard zone goes to the lowest ally of her range, never a lower TRAP_OR_ITEM summon', REAL, () => {
  const id = 'chess_char_5_15_a';
  const h = makeBattle({
    seed: 7, autoFinish: false, timeLimit: 200,
    defs: { chess: { a1: plain('a1') } },
    units: [{ chessId: id, row: 10, col: 3, skillIndex: skillIx(id, 'skchr_thorn2_1') }, { chessId: 'a1', row: 10, col: 4 }],
  });
  h.step();
  const u = h.unit(id), a1 = h.unit('a1');
  const keys = h.b.ownRangeKeys(u);
  const tile = [[11, 4], [9, 4], [10, 5]].find(([r, c]) => keys.has(r * COLS + c) && !h.b.unitAt(r, c));
  const t = h.b.spawnToken(u, TYPEWRITER, tile[0], tile[1], { anySource: true });
  assert.ok(t && t.alive && t.s.flags.trapCategory);
  a1.hp = a1.s.maxHp * 0.8; t.hp = t.s.maxHp * 0.1;
  u.skill.gainSp(u.skill.spCost + 1, 'test');
  assert.ok(u.skill.activate('test'));
  assert.ok(h.runUntil(() => (u.mem.zones ?? []).some((z) => z.type === 'guard'), 5), 'a guard zone');
  const z = u.mem.zones.find((x) => x.type === 'guard');
  assert.deepEqual([z.r, z.c], [a1.tileR, a1.tileC], `on the ally, not '타자기' — ${KIT_WHY}`);
  done(h);
});

test('缄默德克萨斯 module: a summon beside her keeps her lonely ATK (AdjacentAllyToggleChecker `_professionMask` 639: operators only)', REAL, () => {
  const id = 'chess_char_4_16_b';
  const h = makeBattle({ units: [{ chessId: id, row: 10, col: 5 }], timeLimit: 30, hooks: [] });
  h.step();
  const u = h.unit(id);
  const t = h.b.spawnToken(u, TYPEWRITER, 10, 6, { anySource: true });
  assert.ok(t && t.alive);
  h.run(0.3);
  assert.ok(u.findBuff('texas2:module'), 'no operator on the 4 tiles beside her: the module ATK holds with a summon there (shared/tier4.js lonely)');
  done(h);
});

test('a generic kit\'s ally heal (a non-healer skill that "恢复…友方…生命"): its nearest-injured fallback never picks a TRAP_OR_ITEM summon', REAL, () => {
  const g = chessRec({
    id: 'g_heal', stats: { atk: 500 }, rangeGrid: [[0, 0], [0, 1]],
    skill: { durationType: 'NONE', duration: 30, spCost: 1, initSp: 1, desc: '攻击时恢复一名友方单位攻击力100%的生命', bb: { heal_scale: 1 } },
  });
  const h = makeBattle({
    seed: 5, autoFinish: false, timeLimit: 60, content: 'generic',
    defs: { chess: { g_heal: g }, enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e7, speed: 0, atk: 0 }) } },
    units: [{ chessId: 'g_heal', row: 10, col: 3 }], enemies: [{ key: 'enemy_dummy', pos: [10, 4] }],
  });
  h.step();
  const u = h.unit('g_heal');
  const t = h.b.spawnToken(u, TYPEWRITER, 11, 3, { anySource: true });   // within 1.5 of her, outside her range
  assert.ok(t && t.alive && t.s.flags.trapCategory);
  t.hp = t.s.maxHp * 0.2;
  const tHp = t.hp;
  if (!u.skill.active) { u.skill.gainSp(99, 'test'); u.skill.activate('test'); }
  assert.ok(u.skill.active, 'the skill runs');
  const hits = u.stats.attacks;
  assert.ok(h.runUntil(() => u.stats.attacks >= hits + 2, 10), 'she attacks during the skill');
  assert.equal(t.hp, tHp, `no heal on '타자기' — ${KIT_WHY}`);
  done(h);
});
