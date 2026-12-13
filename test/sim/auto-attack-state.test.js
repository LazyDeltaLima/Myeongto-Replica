// The automatic cast of a MANUAL DEFAULT skill without a range (docs/rules/sim.md 「스킬 범위 발동」): the client's
// `AutoChessBattleTrigger._DefaultTriggerSkill` casts a skill with no rangeId while its unit is in its attack or combat
// state (`Character.isInAttackState || isInCombatState`) — not while it is born, not in IDLE waiting for its cooldown,
// still after the target is gone until the next ready attack, and with whatever its attack trigger finds (遥's ally without
// a bubble, 丰川祥子's AlwaysTrigger). Engine: skills.js `_autoDefault` reads ai.js `atkSpell` (a profile's noTargetTurn for
// the attack group's child that takes the turn without a target). Until this the engine read "a target in range", which
// cast in the born second and in IDLE.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec, enemyRec } from '../helpers/battleHarness.js';
import { makeMatch } from '../match/harness.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';

const RULE = 'docs/rules/sim.md 「스킬 범위 발동」 (rangeId 없는 갈래 = 공격·저지 상태)';
const LONG = Array.from({ length: 9 }, (_, i) => [0, i]);
const dummy = enemyRec({ key: 'enemy_dummy', hp: 1e9, speed: 0, atk: 0 });

/** A ranged unit with a ready MANUAL DEFAULT skill without a range; `bat` its attack interval. */
const shooter = (bat, sp = 10) => chessRec({
  id: 't_shooter', profession: 'SNIPER', rangeGrid: LONG, stats: { atk: 10, bat },
  skill: { skillType: 'MANUAL', durationType: 'NONE', duration: 3, spCost: 10, initSp: sp, trigger: { rule: 'DEFAULT', customRangeGrid: null } },
});

/** @param {import('../../server/sim/Battle.js').Battle} b @param {string} id */
const castsOf = (b, id) => {
  const out = [];
  b.on('skillStart', (c) => { if (c.unit.defId === id) out.push(b.time); });
  return out;
};

test('no cast in the born second nor in IDLE before the first swing: the cast follows the swing start', () => {
  const h = makeBattle({
    defs: { chess: { t_shooter: shooter(3) }, enemies: { enemy_dummy: dummy } },
    units: [{ chessId: 't_shooter', row: 9, col: 3 }], enemies: [{ key: 'enemy_dummy', time: 0, route: 0 }],
    flags: { bornTime: 1 }, autoFinish: false, timeLimit: 30,
  });
  const u = h.unit('t_shooter');
  const casts = castsOf(h.b, 't_shooter');
  let swing = null;
  h.b.on('swing', (c) => { if (c.unit === u && swing == null) swing = h.b.time; });
  // hold the first swing back with a cooldown: an enemy in range, the unit in IDLE
  h.step();
  u.atkCd = 2.5;
  h.run(5);
  assert.ok(swing != null && swing >= 2.5 - 1e-6, `first swing after the cooldown (${swing})`);
  assert.ok(casts.length > 0, 'the skill is cast');
  assert.ok(casts[0] >= swing - 1e-9, `cast ${casts[0]} not before the first swing ${swing}: no cast while born or in IDLE (${RULE})`);
  assert.ok(casts[0] - swing <= 0.2 + 1e-6, `cast at the first pass after the swing starts (${casts[0]} vs ${swing})`);
});

test('the target gone, the unit stays in its attack state until its next ready attack: a skill ready then is cast', () => {
  const h = makeBattle({
    defs: { chess: { t_shooter: shooter(4, 0) }, enemies: { enemy_dummy: dummy } },
    units: [{ chessId: 't_shooter', row: 9, col: 3 }], enemies: [{ key: 'enemy_dummy', time: 0, route: 0 }],
    autoFinish: false, timeLimit: 30,
  });
  const u = h.unit('t_shooter');
  const casts = castsOf(h.b, 't_shooter');
  let swung = false;
  h.b.on('swing', (c) => { if (c.unit === u) swung = true; });
  assert.ok(h.runUntil(() => swung, 3), 'a swing starts');
  h.run(1);   // the swing's strike out
  for (const e of h.enemies()) h.b.dealDamage(null, e, { amount: 1e10, type: 'true' });
  h.step();
  assert.equal(h.enemies().length, 0, 'no enemy left');
  u.skill.sp = u.skill.spCost;
  h.run(0.5);
  assert.equal(casts.length, 1, `cast with no enemy while still in the attack state (${RULE})`);
  // once the next attack is ready and finds nothing, the unit is in IDLE: no cast there
  h.run(4);
  u.skill.sp = u.skill.spCost;
  const n = casts.length;
  h.run(1);
  assert.equal(casts.length, n, 'no cast in IDLE with no enemy');
});

test('a cast without its state whose skill ability finds no target is refused: the pass goes on, nothing spent', () => {
  // docs/rules/sim.md 「스킬 범위 발동」 대상 없는 시전: a `_switchToState` 0 CastSkill — `UseSkill` → `BasicSkill.Cast` false
  const need = [{ sel: 'range', min: 1, side: 2, motion: 3, extend: 0, post: 4 }];
  const rec = chessRec({
    id: 't_shooter', profession: 'SNIPER', rangeGrid: LONG, stats: { atk: 10, bat: 4 },
    skill: { skillType: 'MANUAL', durationType: 'NONE', duration: 0, spCost: 10, initSp: 0, trigger: { rule: 'DEFAULT', customRangeGrid: null }, cast: { mode: 'free', need } },
  });
  const h = makeBattle({
    defs: { chess: { t_shooter: rec }, enemies: { enemy_dummy: dummy } },
    units: [{ chessId: 't_shooter', row: 9, col: 3 }], enemies: [{ key: 'enemy_dummy', time: 0, route: 0 }],
    autoFinish: false, timeLimit: 30,
  });
  const u = h.unit('t_shooter');
  const casts = castsOf(h.b, 't_shooter');
  let swung = false;
  h.b.on('swing', (c) => { if (c.unit === u) swung = true; });
  assert.ok(h.runUntil(() => swung, 3), 'a swing starts');
  h.run(1);
  for (const e of h.enemies()) h.b.dealDamage(null, e, { amount: 1e10, type: 'true' });
  h.step();
  u.skill.sp = u.skill.spCost;
  h.run(0.5);
  assert.ok(u.atkSpell > 0, 'still in her attack state');
  assert.equal(casts.length, 0, `no cast: no enemy for its skill ability (${RULE})`);
  assert.equal(u.skill.sp, u.skill.spCost, 'the SP stays');
  assert.equal(u.skill.blockTicks, 0, 'refused: the pass does not count it');
});

test('遥 S1 is cast with only an ally without a bubble in her range (her attack trigger finds it)', () => {
  const h = makeBattle({
    units: [{ diy: { slot: 6, charId: 'char_4202_haruka', skillIndex: 0 }, row: 10, col: 4 }, { chessId: 'chess_char_1_12_a', row: 10, col: 5 }],
    content: 'full', autoFinish: false, timeLimit: 60,
  });
  h.step();
  const u = h.allies().find((a) => a.skill?.id === 'skchr_haruka_1');
  assert.ok(u && u.skill, '遥 fielded');
  const casts = [];
  h.b.on('skillStart', (c) => { if (c.unit === u) casts.push(h.b.time); });
  u.skill.sp = u.skill.spCost;
  h.run(5);
  assert.equal(h.enemies().length, 0);
  assert.ok(casts.length > 0, `S1 cast with no enemy: the bubble attack is her attack state (${RULE})`);
});

test('丰川祥子 S1 is cast with no enemy on the field (her attack trigger\'s AlwaysTrigger)', () => {
  const h = makeBattle({
    units: [{ diy: { slot: 6, charId: 'char_4182_oblvns', skillIndex: 0 }, row: 10, col: 4 }],
    content: 'full', autoFinish: false, timeLimit: 60,
  });
  h.step();
  const u = h.allies()[0];
  const casts = [];
  h.b.on('skillStart', (c) => { if (c.unit === u) casts.push(h.b.time); });
  u.skill.sp = u.skill.spCost;
  h.run(5);
  assert.ok(casts.length > 0, `S1 cast with no enemy: her 持续攻击 is her attack state (${RULE})`);
});

/**
 * Every automatic pass over `secs` s of a battle with no enemy, from the first that finds the unit in its attack state: whether it saw it in that
 * state. @param {ReturnType<typeof makeBattle>} h @param {import('../../server/sim/units.js').Unit} u @param {number} secs
 */
function passStates(h, u, secs) {
  const seen = [];
  const pass = h.b._autoTriggerPass.bind(h.b);
  h.b._autoTriggerPass = () => { if (u.atkSpell || seen.length) seen.push(!!u.atkSpell); return pass(); };
  h.run(secs);
  return seen;
}

for (const [name, charId, others] of [['遥', 'char_4202_haruka', 4], ['丰川祥子', 'char_4182_oblvns', 0]]) {
  test(`${name}: the child that takes her attack's turn without an enemy does so in the attack check, so no automatic pass finds her out of her attack state`, () => {
    // (遥: four allies to bubble, one per attack interval; 丰川祥子: her RangedAlways note every interval)
    const units = [{ diy: { slot: 6, charId, skillIndex: 0 }, row: 10, col: 4 }];
    for (let i = 0; i < others; i++) units.push({ chessId: 'chess_char_1_12_a', row: 9 + (i % 2) * 2, col: 3 + i });
    const h = makeBattle({ units, content: 'full', autoFinish: false, timeLimit: 60 });
    h.step();
    const u = h.allies().find((a) => a.def.charId === charId);
    assert.ok(u, `${name} fielded`);
    u.skill.blockTicks = Infinity;   // (no cast: her state only)
    const seen = passStates(h, u, 6);
    assert.ok(seen.length >= 25, `passes counted (${seen.length})`);
    assert.ok(seen.every(Boolean), `every pass in her attack state: the turn starts in the check that found no enemy, before the pass (ai.js noTargetTurn; ${RULE}) — ${seen.map(Number).join('')}`);
  });
}

test('丰川祥子\'s RangedAlways plays no clip: its note leaves at the end of the attack interval (no OnAttack event in her Idle)', () => {
  const h = makeBattle({ units: [{ diy: { slot: 6, charId: 'char_4182_oblvns', skillIndex: 0 }, row: 10, col: 4 }], content: 'full', autoFinish: false, timeLimit: 60 });
  h.step();
  const u = h.allies()[0];
  u.skill.blockTicks = Infinity;
  const born = [];
  const fx0 = h.b.fx.bind(h.b);
  h.b.fx = (k, p) => { if (k === 'oblvnsNote' && p.e === 'born' && p.b) born.push(h.b.time); return fx0(k, p); };
  h.run(1);
  u.atkCd = 0; u.castLeft = 0; u.swing = null;
  born.length = 0;
  h.step();
  const t0 = h.b.time;
  assert.ok(u.swing?.turn, 'a RangedAlways turn started');
  h.run(u.s.interval + 0.1);
  assert.equal(born.length, 1, 'one blank note');
  assert.ok(Math.abs(born[0] - (t0 - h.b.dt) - u.s.interval) <= h.b.dt + 1e-9, `at the interval's end (${born[0] - t0 + h.b.dt} vs ${u.s.interval}; docs/rules/sim.md 「일반 공격 타이밍」 클립을 틀지 않는 능력)`);
});

test('real match: a DEFAULT skill without a range waits in IDLE for the cooldown, an enemy in range or not', () => {
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 1 }).start();
  const ps = h.ps('p_0');
  assert.ok(h.drive(() => { if (ps.lp > 0 && ps.lp < 300) ps.lp = 300; return h.m.phase === 'PREP' && h.m.round === 3; }), 'PREP R3');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear();
  ps.hand.fill(null);
  // 隐现 (char_498_inside, 狙击): S2 MANUAL DEFAULT, no rangeId
  ps.board.set('10,3', ps.newPiece('chess', 'chess_char_1_01_a'));
  ps.recompute();
  const spec = buildBattleSpec({ ...h.m._normalOpts(ps), battleId: 'autoAttackState', fieldId: 'n:p_0', kind: 'normal', content: h.m.battleContent });
  const b = createBattleFromSpec(spec, h.m.ds, { quiet: true, recordEvents: false });
  const u = () => b.allyUnits.find((a) => a.defId === 'chess_char_1_01_a');
  let first = null, swing = null;
  b.on('skillStart', (c) => { if (c.unit === u() && first == null) first = b.time; });
  b.on('swing', (c) => { if (c.unit === u() && swing == null) swing = b.time; });
  while (!b.finished && b.time < 2 && !u()) b.step();
  const op = u();
  assert.ok(op, 'deployed');
  // its first swing held back by a cooldown: the skill ready, enemies in range
  const inRange = () => b.enemiesInKeys(op.baseRangeKeys || op.rangeKeys, op, op.profile).length > 0;
  while (!b.finished && b.time < 60 && !inRange()) { op.atkCd = 10; op.skill.sp = op.skill.spCost; b.step(); }
  assert.ok(inRange(), 'an enemy in range');
  const until = b.time + 2;
  while (!b.finished && b.time < until) { op.atkCd = Math.max(op.atkCd, 1); op.skill.sp = op.skill.spCost; b.step(); }
  assert.equal(first, null, `no cast in IDLE with an enemy in range (${RULE})`);
  op.atkCd = 0;
  while (!b.finished && first == null && b.time < until + 3) b.step();
  assert.ok(swing != null && first != null && first >= swing - 1e-9, `cast ${first} once the unit swings (${swing}) (${RULE})`);
});

test('丰川祥子\'s blank notes come one attack interval apart: a turn whose strike ends its cast lets the next check run in that tick', () => {
  const h = makeBattle({ units: [{ diy: { slot: 6, charId: 'char_4182_oblvns', skillIndex: 0 }, row: 10, col: 4 }], content: 'full', autoFinish: false, timeLimit: 60 });
  h.step();
  const u = h.allies()[0];
  u.skill.blockTicks = Infinity;
  const born = [];
  const fx0 = h.b.fx.bind(h.b);
  h.b.fx = (k, p) => { if (k === 'oblvnsNote' && p.e === 'born' && p.b) born.push(h.b.time); return fx0(k, p); };
  h.run(u.s.interval * 4.5);
  assert.ok(born.length >= 3, `${born.length} notes`);
  for (let i = 2; i < born.length; i++) {
    // (the interval rounded up to whole ticks, as a normal attack's)
    assert.ok(Math.abs(born[i] - born[i - 1] - Math.ceil(u.s.interval / h.b.dt - 1e-9) * h.b.dt) < 1e-6, `note ${i}: ${born[i] - born[i - 1]} vs ${u.s.interval} (docs/rules/sim.md 「사냥꾼 장전」 — ai.js tickAlly turn strike)`);
  }
});
