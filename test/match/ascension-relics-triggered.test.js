// test/match/ascension-relics-triggered.test.js — the 15 临界 relics set off by an event of the battle — a skill, a
// knock-out, a dodge, damage taken, an enemy at the goal — or by what the match counts, the knock-outs and the LP lost
// (feat; server/sim/content/relics.js, docs/rules/sim.md 「임계의 유물」), in the battles a match builds and settles. The
// numbers are read from shared/ascensionRelics.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bondMembers } from '../../server/sim/content/support/index.js';
import { DATA, clearPieces, give, legalTileFor } from './harness.js';
import { makeBattle } from '../helpers/battleHarness.js';
import { ascensionRelic } from '../../shared/ascensionRelics.js';
import { atPrep, battleOf, hold, melee, near, normalSpec, opsOf } from './ascension-relics-board.js';

const CAN = 'rogue_1_relic_q29', FURY = 'rogue_1_relic_q31', FIST = 'rogue_5_relic_fight_2', BITE = 'rogue_6_relic_fight_4',
  NEEDLE = 'rogue_5_relic_fight_15', PINCER = 'rogue_6_relic_fight_6', PRAIRIE = 'rogue_6_relic_fight_27', KAZ = 'rogue_4_relic_fight_24', MILL = 'rogue_5_relic_legacy_155', REGOLA = 'rogue_6_relic_fight_28',
  MERIT = 'rogue_2_relic_fight_131', GRUDGES = 'rogue_6_relic_artifact_7', LYRE = 'rogue_5_relic_legacy_162',
  FROZEN = 'rogue_3_relic_fight_4', BLOOM = 'rogue_1_relic_q22', DOODLE = 'rogue_4_relic_fight_30',
  RULER = 'rogue_5_relic_legacy_144', HUNTER = 'rogue_5_relic_legacy_145';
const V = (id) => ascensionRelic(id).values;
const modOf = (u, id) => u.buffs.find((x) => x.key === `relic:${id}`)?.mods ?? null;
const forOf = (u, id) => u.buffs.find((x) => x.key === `relic:${id}:for`)?.mods ?? null;
const stepsOf = (u, id = FIST) => u.buffs.find((x) => x.key === `relic:${id}`)?.stacks ?? 0;
/** The ATK after a dodge, one buff whichever relic gives it. */
const dodgedOf = (u) => u.buffs.filter((x) => x.mods?.atkPct === V(RULER).atk).map((x) => x.mods);
const castable = (u) => u.skill && !u.skill.noSkill && u.skill.kind !== 'passive';
const opKills = (m, ps) => m.lastResults.get(ps.playerId).unitStats.reduce((n, u) => n + (u.kind === 'op' ? u.kills : 0), 0);

/** The holder's battle with every operator deployed and one enemy on the field, the clock still. */
function fight(m, ps, ids) {
  hold(ps, ...ids);
  const b = battleOf(normalSpec(m, ps));
  while (!opsOf(b, ps).every((u) => u.deployed) || !b.enemies.some((e) => e.alive && e.deployed)) { assert.ok(b.time < 60); b.step(); }
  return { b, ops: opsOf(b, ps), e: b.enemies.find((x) => x.alive && x.deployed) };
}
const later = (b, s) => { const t = b.time + s; while (b.time < t - 1e-6) b.step(); };
/** The board taken off: the wave goes through. */
const clearBoard = (ps) => { clearPieces(ps, { hand: false }); };

test('绿叶菜罐头 and 叙拉古人的愤怒: on before the skill does anything, for 1 second, the caster alone', () => {
  const { m, ps } = atPrep();
  for (const id of [CAN, FURY]) {
    const { b, ops } = fight(m, ps, [id]);
    let ran = 0;
    for (const u of ops.filter((x) => castable(x) && !x.skill.active)) {
      const sk = u.skill, seen = [], call = sk._call;
      sk._call = function (name, ...rest) { if (name === 'onStart') seen.push(forOf(u, id)); return call.call(this, name, ...rest); };
      sk.setSpTotal(sk.maxCharges * sk.spCost);
      sk.activate();
      if (!seen.length) continue; // it waits for the next attack or its clip
      assert.deepEqual(seen, [{ atkMul: 1 + V(id).atkFinal }], u.defId);
      ran++;
    }
    assert.ok(ran >= 2, `${ran} skills`);
    const u = ops.find((x) => forOf(x, id));
    assert.ok(ops.some((x) => !forOf(x, id)), 'not everyone');
    for (const h of [...b._hooks.skillCast]) b.off(h);
    later(b, V(id).t + 0.1);
    assert.equal(forOf(u, id), null, 'gone');
  }
  m.dispose();
});

test('a whole battle: every cast has the buff as it starts', () => {
  const { m, ps } = atPrep();
  hold(ps, FURY);
  const b = battleOf(normalSpec(m, ps));
  let casts = 0;
  b.on('skillCast', ({ unit }) => { casts++; assert.ok(forOf(unit, FURY)); }, { priority: -1 });
  while (!b.finished && b.time < 90) b.step();
  assert.ok(casts >= 4, `${casts}`);
  assert.deepEqual(b.errors ?? [], []);
  m.dispose();
});

/** One operator beside an enemy that never dies, its owner with the relics `ids`. */
function duel(who, ids) {
  const h = makeBattle({
    defs: { enemies: { dummy: { hp: 1e9, atk: 0, moveSpeed: 0 } } }, units: [{ uid: 1, ...who, row: 10, col: 5 }],
    flags: { dpPerSec: 0, relics: { p1: ids.map((id) => ({ id, round: 1 })) } }, timeLimit: 300, autoFinish: false,
  });
  h.step();
  h.spawn('dummy', { pos: [10, 6] });
  return { h, b: h.b, u: h.unit(1) };
}

test('a skill that takes the next attack sets them off as that attack starts, not as the SP is spent nor at the strike', () => {
  // 夕 S1 and 妮芙 S2: the skill's effect is the attack itself (`spec.attack`); W S2: the attack's strike runs the skill (startReplacement)
  const W = { diy: { slot: 'chess_char_5_diy1_a', charId: 'char_113_cqbw', skillIndex: 1, uniEquipId: null } };
  let replaced = 0;
  for (const who of [{ chessId: 'chess_char_5_12_b' }, { chessId: 'chess_char_6_10_b' }, W]) {
    const chessId = who.chessId ?? who.diy.charId, { h, b, u } = duel(who, [FURY]), sk = u.skill, log = [];
    b.on('skillCast', ({ unit }) => { if (unit === u) log.push(b.time); });
    for (let i = 0; i < 3000 && log.length < 3; i++) {
      if (!sk.active && b.time > 3) { sk.setSpTotal(sk.spCost); sk.activate('test'); assert.ok(sk.pending, chessId); }
      const waiting = sk.pending && !u.swing, n = log.length;
      h.step();
      if (waiting && sk.pending && !u.swing) assert.equal(log.length, n, `${chessId}: the SP is spent, no attack yet`);
      if (waiting && u.swing) {
        assert.equal(log.length, n + 1, `${chessId}: the attack starts`);
        assert.ok(forOf(u, FURY), `${chessId}: on through the wind-up`);
        if (u.swing.replace) replaced++;
      } else if (!waiting) assert.equal(log.length, n, `${chessId}: once a cast`);
    }
    assert.equal(log.length, 3, chessId);
  }
  assert.ok(replaced >= 3, `${replaced} by startReplacement`);
});

test('琳琅诗怀雅 S2, cast by her deployment, sets them off; a passive skill does not', () => {
  const { b, u } = duel({ chessId: 'chess_char_3_04_b' }, [FURY, FIST]);
  assert.equal(u.skill.kind, 'passive');
  assert.deepEqual(forOf(u, FURY), { atkMul: 1 + V(FURY).atkFinal });
  assert.equal(stepsOf(u), 1);
  b.kill(u, null);
  assert.equal(stepsOf(u), 0);
  const { u: passive } = duel({ chessId: 'chess_char_1_07_b' }, [FURY, FIST]);
  assert.equal(passive.skill.kind, 'passive');
  assert.deepEqual([forOf(passive, FURY), stepsOf(passive)], [null, 0]);
});

test('《拳经三问》: a step a use of its own skill, up to its most, from none again once knocked out', () => {
  const { m, ps } = atPrep();
  const { b, ops: [u, other] } = fight(m, ps, [FIST]);
  const v = V(FIST), use = () => b.emit('skillCast', { unit: u, skill: u.skill, reason: 'x' }), had = stepsOf(u), others = stepsOf(other);
  const atk = u.s.atk;
  use();
  assert.equal(stepsOf(u), had + 1);
  assert.deepEqual(modOf(u, FIST), { atkPct: v.atk });
  assert.ok(u.s.atk > atk);
  for (let i = 0; i < v.max + 5; i++) use();
  assert.equal(stepsOf(u), v.max, 'its most');
  assert.equal(stepsOf(other), others);
  b.kill(u, null);
  assert.equal(stepsOf(u), 0, 'knocked out');
  m.dispose();
});

test('修习雷针: SP recovery a use of its own skill, for a skill that recovers over time alone, up to its most, from none again once knocked out', () => {
  const { m, ps } = atPrep();
  const { b, ops } = fight(m, ps, [NEEDLE]);
  const v = V(NEEDLE), u = ops.find((x) => castable(x) && x.skill.spType === 'time'), other = ops.find((x) => x !== u);
  assert.ok(u && other);
  const use = () => b.emit('skillCast', { unit: u, skill: u.skill, reason: 'x' }), others = stepsOf(other, NEEDLE);
  b.removeBuff(u, `relic:${NEEDLE}`);
  const rate = u.s.spRecovery;
  assert.ok(Number.isFinite(rate));
  for (let n = 1; n <= v.max + 2; n++) {
    use();
    assert.equal(stepsOf(u, NEEDLE), Math.min(n, v.max));
    near(u.s.spRecovery - rate, v.sp * Math.min(n, v.max), `after ${n} uses`);
  }
  assert.equal(stepsOf(other, NEEDLE), others);
  b.kill(u, null);
  assert.equal(stepsOf(u, NEEDLE), 0, 'knocked out');
  assert.deepEqual(b.errors ?? [], []);
  m.dispose();
});

test('“撕咬的渴望”: the operator that knocked an enemy out', () => {
  const { m, ps } = atPrep();
  const { b, ops: [u, other], e } = fight(m, ps, [BITE]);
  b.kill(other, u);
  assert.equal(forOf(u, BITE), null, 'no enemy');
  b.kill(e, u);
  assert.deepEqual([forOf(u, BITE), forOf(other, BITE)], [{ aspd: V(BITE).aspd }, null]);
  m.dispose();
});

test('渴血钳兽: the operator that knocked an enemy out recovers a tenth of its Max HP, through 禁疗, by its heals taken', () => {
  const { m, ps } = atPrep();
  const { b, ops: [u, other], e } = fight(m, ps, [PINCER]);
  const v = V(PINCER), out = () => b.emit('death', { unit: e, reason: 'killed', killer: u });
  for (const x of [u, other]) x.hp = x.s.maxHp * 0.2;
  const had = other.hp;
  b.kill(other, u);
  near(u.hp, u.s.maxHp * 0.2, 'no enemy');
  out();
  near(u.hp, u.s.maxHp * (0.2 + v.heal), 'a knock-out');
  assert.equal(other.hp <= had, true, 'nobody else');
  b.addBuff(u, { key: 'x', flags: { healFree: true, noHeal: true }, mods: { healingTakenMul: 1.5 } });
  out();
  near(u.hp, u.s.maxHp * (0.2 + v.heal * 2.5), '禁疗, heals taken +50 %');
  b.emit('death', { unit: e, reason: 'leak', killer: u });
  near(u.hp, u.s.maxHp * (0.2 + v.heal * 2.5), 'no knock-out');
  assert.deepEqual(b.errors ?? [], []);
  m.dispose();
});

test('黄金平原 and 第一法则: SP as an operator\'s skill ends, each relic its own, whatever holds the recovery', () => {
  const { m, ps } = atPrep();
  const { b, ops } = fight(m, ps, [PRAIRIE, REGOLA]);
  const sum = V(PRAIRIE).sp + V(REGOLA).sp, gains = new Map(), ends = new Map();
  b.on('spGain', ({ unit, amount, reason }) => { if (reason === 'relic') gains.set(unit, (gains.get(unit) ?? 0) + amount); });
  b.on('skillEnd', ({ unit, reason }) => { if (unit.kind === 'op' && unit.alive && reason !== 'death') ends.set(unit, (ends.get(unit) ?? 0) + 1); }, { priority: 1000 });
  // an end of its own: a skill with room for the SP
  const u = ops.find((x) => castable(x) && !x.skill.active && x.skill.spCost > sum && x.skill.maxCharges === 1), sk = u.skill;
  sk.setSpTotal(0);
  b.addBuff(u, { key: 'x', flags: { noSp: true } });
  b.emit('skillEnd', { unit: u, skill: sk, reason: 'duration' });
  near(sk.sp, sum, 'both, through 阻回');
  b.emit('skillEnd', { unit: u, skill: sk, reason: 'death' });
  near(sk.sp, sum, 'knocked out with it on');
  assert.deepEqual([...gains.keys()], [u], 'its own');
  // the skills of a whole battle
  gains.clear(); ends.clear();
  while (!b.finished && b.time < 90) b.step();
  assert.ok(ends.size >= 3, `${ends.size} operators ended a skill`);
  let full = 0;
  for (const [x, n] of ends) { const got = gains.get(x) ?? 0; assert.ok(got <= sum * n + 1e-6, x.defId); if (Math.abs(got - sum * n) < 1e-6) full++; }
  assert.ok(full >= 2, `${full} operators with every gift whole`);
  assert.deepEqual([...gains.keys()].filter((x) => !ends.has(x)), [], 'nobody without an end');
  assert.deepEqual(b.errors ?? [], []);
  m.dispose();
});

test('衣卡兹: SP once a deployment, a moment after the first skill ends (official client: a global buff each birth brings anew, ended by the first ON_SKILL_FINISH)', () => {
  const { m, ps } = atPrep();
  const { b, ops } = fight(m, ps, [KAZ]);
  const got = [];
  b.on('spGain', ({ unit, amount, reason }) => { if (reason === 'relic') got.push([unit, amount]); });
  const u = ops.find((x) => castable(x) && !x.skill.active && x.skill.maxCharges === 1 && x.skill.spCost > V(KAZ).sp) ?? ops.find((x) => castable(x) && !x.skill.active && x.skill.maxCharges === 1);
  const end = (reason = 'duration') => { u.skill.setSpTotal(0); got.length = 0; b.emit('skillEnd', { unit: u, skill: u.skill, reason }); };
  const mine = () => got.filter(([x]) => x === u).map(([, n]) => n), whole = [Math.min(V(KAZ).sp, u.skill.spCost)];
  for (const how of ['opening', 'redeployed']) {
    if (how === 'redeployed') { b.kill(u, null); assert.ok(b.redeploy(u)); u.skill.active = false; }
    end();
    assert.deepEqual(mine(), [], `${how}: not at once`);
    later(b, 0.2);
    assert.deepEqual(mine(), whole, how);
    end();
    later(b, 0.2);
    assert.deepEqual(mine(), [], `${how}: the second end`);
  }
  assert.deepEqual(b.errors ?? [], []);
  m.dispose();
});

test('老磨盘: ASPD for everything that hits it — a dodged or cancelled hit and element damage too, no loss of HP — up to its most, from none again once knocked out', () => {
  const { m, ps } = atPrep();
  const { b, ops, e } = fight(m, ps, [MILL]);
  const u = ops.find(melee), hit = { amount: 1, type: 'true', canDodge: false }, n = () => stepsOf(u, MILL);
  b.removeBuff(u, `relic:${MILL}`);
  b.loseHp(u, 1);
  assert.equal(n(), 0, 'a loss of HP');
  b.dealDamage(e, u, hit);
  b.dealDamage(e, u, { amount: 1, type: 'element', element: 'burn' });
  const stop = b.on('hit', ({ dmg }) => { dmg.cancel = true; }, { priority: 1000 });
  b.dealDamage(e, u, hit);
  b.off(stop);
  assert.equal(n(), 3);
  const was = u.s.aspd;
  for (let i = 0; i < V(MILL).max + 2; i++) b.dealDamage(e, u, hit);
  assert.equal(n(), V(MILL).max);
  near(u.s.aspd, was + (V(MILL).max - 3) * V(MILL).aspd, 'ASPD');
  b.kill(u, null);
  assert.ok(b.redeploy(u));
  assert.equal(n(), 0);
  assert.deepEqual(b.errors ?? [], []);
  m.dispose();
});

test('刻勋之手: the core bond with the most layers, by its own members\' knock-outs, up to its most', () => {
  const { m, ps } = atPrep();
  hold(ps, MERIT);
  // two core bonds of the board, the one with fewer members on top
  const spec = normalSpec(m, ps), size = (id) => opsOf(battleOf(spec), ps).filter((u) => (u.def.bonds ?? []).includes(id)).length;
  const [top, low] = Object.values(DATA.bonds).filter((x) => x.isCore).map((x) => x.bondId ?? x.id).filter(size).sort((x, y) => size(x) - size(y));
  spec.players[0].bonds = Object.fromEntries([[low, 5], [top, 20]].map(([id, layers]) => [id, { count: 9, active: true, tier: 1, layers }]));
  const b = battleOf(spec), ops = opsOf(b, ps);
  b.step();
  const v = V(MERIT), out = (killer) => b.emit('death', { unit: { side: 'enemy' }, reason: 'killed', killer });
  const by = ops.filter((u) => { const had = ops.map((x) => modOf(x, MERIT)?.aspd ?? 0); out(u); return ops.some((x, i) => (modOf(x, MERIT)?.aspd ?? 0) !== had[i]); });
  const members = ops.filter((u) => modOf(u, MERIT));
  assert.deepEqual(members.map((u) => u.id), bondMembers(b, ps.playerId, top).map((u) => u.id));
  assert.ok(members.length);
  assert.deepEqual(by.map((u) => u.id), members.map((u) => u.id), 'its members count, and have it');
  assert.ok(members.length < ops.length, 'the others do neither');
  const n = members.length;
  for (const u of members) for (const [k, x] of [['atkPct', v.stat], ['hpPct', v.stat], ['aspd', v.aspd]]) near(modOf(u, MERIT)[k], x * n, k);
  for (let i = 0; i < v.max + 5; i++) out(members[0]);
  near(modOf(members[0], MERIT).aspd, v.aspd * v.max, 'its most');
  m.dispose();
});

test('设计师量尺 and “法术杀手”: a dodge of their own, ATK after a dodge', () => {
  const { m, ps } = atPrep();
  for (const [id, key, type] of [[RULER, 'dodgePhys', 'phys'], [HUNTER, 'dodgeArts', 'arts']]) {
    const { b, ops, e } = fight(m, ps, [id]);
    assert.ok(ops.every((u) => modOf(u, id)[key] === V(id).dodge));
    const u = ops[0];
    let hits = 0;
    while (!dodgedOf(u).length) { assert.ok(++hits < 500); u.hp = u.s.maxHp; b.dealDamage(e, u, { amount: 1, type }); }
    assert.deepEqual(dodgedOf(u), [{ atkPct: V(id).atk }]);
    for (const h of [...b._hooks.dodge]) b.off(h);
    later(b, V(id).t + 0.1);
    assert.deepEqual(dodgedOf(u), []);
  }
  // both held: a dodge of each kind, one ATK buff
  const { b, ops: [u], e } = fight(m, ps, [RULER, HUNTER]);
  const dodged = new Set();
  b.on('dodge', ({ target, dmg }) => { if (target === u) dodged.add(dmg.type); });
  for (let i = 0; i < 500 && dodged.size < 2; i++) for (const type of ['phys', 'arts']) { u.hp = u.s.maxHp; b.dealDamage(e, u, { amount: 1, type }); }
  assert.equal(dodged.size, 2);
  assert.deepEqual(dodgedOf(u), [{ atkPct: V(RULER).atk }]);
  m.dispose();
});

test('设计师量尺: an evade of the operator\'s own kit is a dodge too, once (拉普兰德 S1, 蒂比; the client\'s Evade node always calls Entity.OnEvadeDamage)', () => {
  const { m, ps } = atPrep();
  clearPieces(ps, { hand: false });
  const ids = ['chess_char_2_16_b', 'chess_char_2_13_b'];
  assert.ok(ps.setLoadout({ chess_char_2_16_a: { skill: 0 }, chess_char_2_13_a: { skill: 0 } }));
  for (const id of ids) give(m, ps, id, 'board', legalTileFor(m, ps, id));
  const { b, ops, e } = fight(m, ps, [RULER]);
  const [sundial, tippi] = ids.map((id) => ops.find((u) => u.defId === id));
  assert.equal(sundial.skill.id, 'skchr_whitew_1');
  sundial.skill.setSpTotal(sundial.skill.spCost);
  for (let i = 0; i < 3000 && !(sundial.skill.active && tippi.hasBuff('tippi:evade')); i++) {
    for (const u of [...ops, e]) u.hp = u.s.maxHp;
    if (!sundial.skill.active) sundial.skill.activate();
    b.step();
  }
  assert.ok(sundial.skill.active && tippi.hasBuff('tippi:evade'), 'S1 on, her dodge ready');
  let seen = [];
  b.on('dodge', ({ source, target, dmg }) => { seen.push([source, target, dmg.type]); });
  b.rng.chance = () => true;
  for (const u of [sundial, tippi]) {
    b.removeBuff(u, 'relic:evade');
    seen = [];
    assert.equal(b.dealDamage(e, u, { amount: 1, type: 'phys', isAttack: true, canDodge: false }), 0, u.defId);
    assert.ok(seen.length === 1 && seen[0][0] === e && seen[0][1] === u, `${u.defId}: ${seen.length} dodges`);
    assert.deepEqual(u.buffs.find((x) => x.key === 'relic:evade')?.mods, { atkPct: V(RULER).atk }, u.defId);
  }
  m.dispose();
});

test('冰结的躯壳 and “绽放”: damage taken, no loss of HP; element damage and a cancelled hit for the SP alone', () => {
  const { m, ps } = atPrep();
  const { b, ops, e } = fight(m, ps, [FROZEN, BLOOM]);
  const u = ops.find((x) => melee(x) && castable(x) && x.skill.spType !== 'hurt'), far = ops.find((x) => !melee(x));
  const hit = { amount: 100, type: 'true', canDodge: false };
  const given = [];
  b.on('spGain', ({ unit, amount, reason }) => { if (unit === u && reason === 'relic') given.push(amount); });
  u.skill.active = false;
  u.skill.setSpTotal(0);
  b.loseHp(u, 5);
  assert.deepEqual([forOf(u, FROZEN), given], [null, []], 'a loss of HP');
  b.dealDamage(e, u, { amount: 5, type: 'element', element: 'burn' });
  assert.deepEqual([forOf(u, FROZEN), given], [null, [V(BLOOM).sp]], 'element damage');
  const stop = b.on('hit', ({ dmg }) => { dmg.cancel = true; }, { priority: 1000 });
  b.dealDamage(e, u, hit);
  b.off(stop);
  assert.deepEqual([forOf(u, FROZEN), given.length], [null, 2], 'a cancelled hit');
  given.pop();
  b.dealDamage(e, u, hit);
  assert.deepEqual([forOf(u, FROZEN), given], [{ aspd: V(FROZEN).aspd }, [V(BLOOM).sp, V(BLOOM).sp]], 'a hit');
  b.dealDamage(e, far, hit);
  assert.equal(forOf(far, FROZEN), null, 'a ranged operator');
  m.dispose();
});

test('妙用涂鸦: SP to everyone on the field when an enemy reaches the goal', () => {
  const { m, ps } = atPrep();
  const { b, ops, e } = fight(m, ps, [DOODLE]);
  const got = new Map(), on = ops.filter(castable);
  for (const u of on) { u.skill.active = false; u.skill.setSpTotal(0); }
  b.on('spGain', ({ unit, amount, reason }) => { if (reason === 'relic') got.set(unit, amount); });
  b.kill(on[0], null);
  b.leak(e);
  assert.ok(on.length > 2);
  assert.deepEqual([...got].map(([u, sp]) => [u.id, sp]), on.slice(1).map((u) => [u.id, V(DOODLE).sp]));
  m.dispose();
});

test('仇名录: this battle\'s knock-outs on top of the match\'s, up to its most; the settle counts them', () => {
  const { h, m, ps } = atPrep();
  const v = V(GRUDGES);
  const { b, ops, e } = fight(m, ps, [GRUDGES]);
  const at0 = modOf(ops[0], GRUDGES)?.atkPct ?? 0;
  for (const u of ops) near(modOf(u, 'own').atkBaseMul, 1 + v.atkFinal, 'the fixed part');
  b.kill(e, ops[1]);
  for (const u of ops) near(modOf(u, GRUDGES).atkPct, at0 + v.atk, 'one more');
  const at = (kills) => { ps.relics[0].kills = kills; return opsOf(battleOf(normalSpec(m, ps)), ps).map((u) => modOf(u, GRUDGES)?.atkPct ?? 0); };
  const half = Math.floor(v.max / v.atk / 2);
  for (const x of at(half)) near(x, v.atk * half, 'half of its most');
  for (const x of at(5000)) near(x, v.max, 'its most');
  delete ps.relics[0].kills;
  h.drive(() => m.phase === 'SETTLE');
  assert.ok(opKills(m, ps) > 0, 'somebody was knocked out');
  assert.equal(ps.relics[0].kills, opKills(m, ps));
  m.dispose();
});

test('得胜琴: final ATK for each LP lost since the pick, up to its most — the settle\'s charge and an effect\'s', () => {
  const { h, m, ps } = atPrep();
  const v = V(LYRE), mods = () => opsOf(battleOf(normalSpec(m, ps)), ps).map((u) => modOf(u, 'own'));
  hold(ps, LYRE);
  assert.ok(mods().every((x) => x === null));
  for (const [lost, mul] of [[3, 1 + 3 * v.atkFinal], [100, 1 + v.max]]) { ps.relics[0].lost = lost; for (const x of mods()) near(x.atkBaseMul, mul, `${lost} LP`); }
  delete ps.relics[0].lost;
  clearBoard(ps);
  const lp = ps.lp;
  h.drive(() => m.phase === 'SETTLE');
  assert.ok(ps.lp < lp);
  assert.equal(ps.relics[0].lost, lp - ps.lp);
  const reg = m.dispatcher.registry, lost = ps.relics[0].lost;
  reg.relic('test', { onRelicTake: (ctx) => { ctx.addLp(-2); ctx.addLp(1); } });
  try { m.dispatcher.runKey(ps, 'relic:test', 'onRelicTake', { kind: 'relic' }, {}); } finally { reg._h.delete('relic:test'); }
  assert.equal(ps.relics[0].lost, lost + 2);
  m.dispose();
});

test('联防: the round\'s own battle counts for 仇名录, though it is not settled yet', () => {
  const { h, m } = atPrep({ mode: 'coop', humans: 2 });
  const [a, b] = m.alivePlayers();
  hold(a, GRUDGES); hold(b, GRUDGES);
  a.relics[0].kills = 10; b.relics[0].kills = 20;
  clearBoard(b);
  const waveFor = m.waveFor; // a short one, so that the first player is perfect
  m.waveFor = function (ps) { const w = waveFor.call(this, ps); return w ? { ...w, spawns: [{ ...w.spawns[0], count: 1 }], actions: [] } : w; };
  h.drive(() => m.phase === 'UNITE' || m.phase === 'SETTLE');
  assert.equal(m.phase, 'UNITE');
  const { relics } = m.fields[0].spec.flags;
  assert.ok(opKills(m, a) > 0);
  assert.deepEqual([relics[a.playerId][0].kills, relics[b.playerId][0].kills], [10 + opKills(m, a), 20 + opKills(m, b)]);
  assert.equal(a.relics[0].kills, 10, 'the match counts it at the settle');
  m.dispose();
});
