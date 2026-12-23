// test/match/ascension-relics-triggered.test.js — the 12 临界 relics set off by an event of the battle — a skill, a
// knock-out, a dodge, damage taken, an enemy at the goal — or by what the match counts, the knock-outs and the LP lost
// (feat; server/sim/content/relics.js, docs/rules/sim.md 「임계의 유물」), in the battles a match builds and settles. The
// numbers are read from shared/ascensionRelics.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bondMembers } from '../../server/sim/content/support/index.js';
import { DATA } from './harness.js';
import { ascensionRelic } from '../../shared/ascensionRelics.js';
import { atPrep, battleOf, hold, melee, near, normalSpec, opsOf } from './ascension-relics-board.js';

const CAN = 'rogue_1_relic_q29', FURY = 'rogue_1_relic_q31', FIST = 'rogue_5_relic_fight_2', BITE = 'rogue_6_relic_fight_4',
  MERIT = 'rogue_2_relic_fight_131', GRUDGES = 'rogue_6_relic_artifact_7', LYRE = 'rogue_5_relic_legacy_162',
  FROZEN = 'rogue_3_relic_fight_4', BLOOM = 'rogue_1_relic_q22', DOODLE = 'rogue_4_relic_fight_30',
  RULER = 'rogue_5_relic_legacy_144', HUNTER = 'rogue_5_relic_legacy_145';
const V = (id) => ascensionRelic(id).values;
const modOf = (u, id) => u.buffs.find((x) => x.key === `relic:${id}`)?.mods ?? null;
const forOf = (u, id) => u.buffs.find((x) => x.key === `relic:${id}:for`)?.mods ?? null;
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
const clearBoard = (ps) => { for (const p of ps.board.values()) ps.returnCopies(p); ps.board.clear(); ps.recompute(); };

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

test('a whole battle: every skillStart comes after its skillCast, with the buff on', () => {
  const { m, ps } = atPrep();
  hold(ps, FURY);
  const b = battleOf(normalSpec(m, ps)), open = new Map();
  let casts = 0;
  b.on('skillCast', ({ unit }) => { casts++; assert.ok(forOf(unit, FURY)); open.set(unit, (open.get(unit) ?? 0) + 1); }, { priority: -1 });
  b.on('skillStart', ({ unit }) => { assert.ok(open.get(unit) > 0, unit.defId); open.set(unit, open.get(unit) - 1); }, { priority: 1000 });
  while (!b.finished && b.time < 90) b.step();
  assert.ok(casts >= 4, `${casts}`);
  assert.deepEqual(b.errors ?? [], []);
  m.dispose();
});

test('a skill that takes the place of the next attack: on before that strike does anything', () => {
  const { m, ps } = atPrep();
  const { ops } = fight(m, ps, [FURY]);
  const u = ops.find((x) => castable(x) && !x.skill.isTimed && !x.skill.active && !forOf(x, FURY)), sk = u.skill, seen = [], call = sk._call;
  sk._call = function (name, ...rest) { if (name === 'onStart') seen.push(forOf(u, FURY)); return call.call(this, name, ...rest); };
  // the cast waits (SkillRuntime._startSkill), the attack's strike fires it (ai.js)
  Object.assign(sk, { active: true, pending: true, _replace: { reason: 'DEFAULT' } });
  assert.ok(sk.fireReplacement());
  assert.deepEqual(seen, [{ atkMul: 1 + V(FURY).atkFinal }]);
  m.dispose();
});

test('《拳经三问》: a step a use of its own skill, up to its most, kept when knocked out', () => {
  const { m, ps } = atPrep();
  const { b, ops: [u, other] } = fight(m, ps, [FIST]);
  const v = V(FIST), use = () => b.emit('skillCast', { unit: u, skill: u.skill, reason: 'x' }), had = modOf(u, FIST)?.atkPct ?? 0, others = modOf(other, FIST);
  use();
  near(modOf(u, FIST).atkPct, had + v.atk, 'one use');
  b.kill(u, null);
  near(modOf(u, FIST).atkPct, had + v.atk, 'knocked out');
  for (let i = 0; i < v.max + 5; i++) use();
  near(modOf(u, FIST).atkPct, v.atk * v.max, 'its most');
  assert.deepEqual(modOf(other, FIST), others);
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
    while (!forOf(u, id)) { assert.ok(++hits < 500); u.hp = u.s.maxHp; b.dealDamage(e, u, { amount: 1, type }); }
    assert.deepEqual(forOf(u, id), { atkPct: V(id).atk });
    for (const h of [...b._hooks.dodge]) b.off(h);
    later(b, V(id).t + 0.1);
    assert.equal(forOf(u, id), null);
  }
  m.dispose();
});

test('冰结的躯壳 and “绽放”: damage taken, no loss of HP; element damage for the SP alone', () => {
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
  for (const u of ops) near(modOf(u, 'own').atkMul, 1 + v.atkFinal, 'the fixed part');
  b.kill(e, ops[1]);
  for (const u of ops) near(modOf(u, GRUDGES).atkPct, at0 + v.atk, 'one more');
  const at = (kills) => { ps.relics[0].kills = kills; return opsOf(battleOf(normalSpec(m, ps)), ps).map((u) => modOf(u, GRUDGES)?.atkPct ?? 0); };
  for (const x of at(300)) near(x, v.atk * 300, '300 knock-outs');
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
  for (const [lost, mul] of [[3, 1 + 3 * v.atkFinal], [100, 1 + v.max]]) { ps.relics[0].lost = lost; for (const x of mods()) near(x.atkMul, mul, `${lost} LP`); }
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
