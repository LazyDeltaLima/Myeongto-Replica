// test/match/ascension-relics-allies.test.js — the 25 飞升 relics whose effect on the holder's operators is settled as a
// battle starts (feat; server/sim/content/relics.js, docs/rules/sim.md 「승천의 유물」), in the battles a match builds: the
// player's own field, a pair's leader field, the stats preview. The numbers are read from shared/ascensionRelics.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ascensionRelic } from '../../shared/ascensionRelics.js';
import { RANDOM_RELICS } from '../../server/sim/content/relics.js';
import { bondMembers, tierOf } from '../../server/sim/content/support/index.js';
import { canTargetAlly } from '../../server/sim/targeting.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';
import { DataSource } from '../../server/sim/simdata.js';
import { DATA, makeMatch, give, legalTileFor } from './harness.js';

const R1 = (x) => `rogue_1_relic_${x}`, R2 = (x) => `rogue_2_relic_fight_${x}`, R3 = (x) => `rogue_3_relic_${x}`;
const DANCE = R1('m10'), WHETSTONE = R3('fight_8'), PACT = R2('158'), BLADE = 'rogue_4_relic_fight_20', NIGHT = R3('fight_6'),
  REFORM = R1('q13'), REEF = R2('132'), CHARGE = R1('n18');
const V = (id) => ascensionRelic(id).values;
const ASC = { difficulty: 'ABYSS', ruleset: 'ascension', ascension: 1, clientCombat: true, seed: 7 };
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${what}: ${a}, not ${b}`);
const hold = (ps, ...ids) => { ps.relics = ids.map((id) => ({ id, round: 4 })); };
const battleOf = (spec) => createBattleFromSpec(JSON.parse(JSON.stringify(spec)), new DataSource(DATA, null), { recordEvents: false, quiet: true });
const normalSpec = (m, ps, o = {}) => buildBattleSpec({ battleId: 'x', ...m._normalOpts(ps), ...o, data: m.ds });
const opsOf = (b, ps) => b.allyUnits.filter((u) => u.kind === 'op' && u.ownerId === ps.playerId);
const melee = (u) => u.def.position === 'MELEE', ranged = (u) => !melee(u), everyone = () => true;

/** What each of the holder's operators carries of the relic, null for none. */
const modsOf = (b, ps, id) => opsOf(b, ps).map((u) => u.buffs.find((x) => x.key === `relic:${id}`)?.mods ?? null);

/** Round 4's prep with two snipers, two other ranged and three melee operators on the board. */
function atPrep(o = {}) {
  const h = makeMatch({ ...ASC, mode: 'solo', ...o }).start();
  h.toPrep(4);
  const all = Object.values(DATA.chess).filter((x) => x.visible && !x.isGolden && !x.isDiy);
  for (const p of h.m.alivePlayers()) {
    Object.assign(p, { personalChoice: null, bounties: [], enemyCards: [], lp: 400 });
    if (p.isBot) continue;
    const picks = [...all.filter((c) => c.profession === 'SNIPER').slice(0, 2),
      ...all.filter((c) => c.position === 'RANGED' && c.profession !== 'SNIPER').slice(0, 2), ...all.filter((c) => c.position === 'MELEE').slice(0, 3)];
    for (const c of picks) give(h.m, p, c.chessId, 'board', legalTileFor(h.m, p, c.chessId));
  }
  return { h, m: h.m, ps: h.m.alivePlayers()[0] };
}

const count = (ops, f) => ops.filter(f).length;
/** relic → who has it and its modifiers, from its values and the board. */
const SETTLED = {
  ...Object.fromEntries(['a20', 'a21', 'a22'].map((x) => [R1(x), [everyone, (v) => ({ hpPct: v.hp })]])),
  ...Object.fromEntries(['a11', 'a13'].map((x) => [R1(x), [everyone, (v) => ({ defPct: v.def })]])),
  ...Object.fromEntries(['q14', 'q16', 'q17'].map((x) => [R1(x), [everyone, (v) => ({ spRecoveryFlat: v.sp })]])),
  ...Object.fromEntries(['a31', 'n04'].map((x) => [R1(x), [everyone, (v) => ({ hpRegenRatio: v.regen })]])),
  [R1('sp05')]: [everyone, (v) => ({ healingTakenMul: 1 + v.heal, elemTakenMul: 1 - v.elem })],
  [R1('n05')]: [everyone, (v) => ({ dodgePhys: v.dodge, dodgeArts: v.dodge })],
  [R2('152')]: [melee, (v) => ({ elemTakenMul: 1 - v.elem })],
  [R1('p10')]: [melee, (v) => ({ atkPct: v.atk, defPct: -v.def, aspd: v.aspd })],
  [NIGHT]: [everyone, (v) => ({ atkPct: v.atk, aspd: v.aspd })],
  [R3('book_5')]: [everyone, (v, ops) => ({ physTakenMul: 1 - v.phys * count(ops, melee) })],
  [R3('book_6')]: [everyone, (v, ops) => ({ aspd: v.aspd * count(ops, (u) => u.def.profession === 'SNIPER') })],
  [R1('n11')]: [everyone, (v, ops) => ({ atkPct: v.atk * new Set(ops.map((u) => u.def.profession)).size })],
};

test('the numbers that need no draw: whom each relic reaches and with what', () => {
  const { m, ps } = atPrep();
  for (const [id, [who, mods]] of Object.entries(SETTLED)) {
    hold(ps, id);
    const b = battleOf(normalSpec(m, ps)), ops = opsOf(b, ps);
    assert.ok(count(ops, melee) >= 3 && count(ops, ranged) >= 4);
    const want = mods(V(id), ops);
    modsOf(b, ps, id).forEach((got, i) => {
      if (!who(ops[i])) return assert.equal(got, null, `${id}: ${ops[i].defId}`);
      assert.deepEqual(Object.keys(got).sort(), Object.keys(want).sort(), id);
      for (const k of Object.keys(want)) near(got[k], want[k], `${id} ${k}`);
    });
    assert.deepEqual(b.errors ?? [], []);
  }
  m.dispose();
});

test('the counted relics count at most eight', () => {
  const { m, ps } = atPrep();
  const id = R3('book_6'), sniper = Object.values(DATA.chess).find((c) => c.visible && !c.isGolden && !c.isDiy && c.profession === 'SNIPER').chessId;
  hold(ps, id);
  const spec = normalSpec(m, ps), [unit] = spec.players[0].units.filter((u) => u.chessId === sniper);
  assert.ok(unit);
  spec.players[0].units.push(...Array.from({ length: 9 }, (_, i) => ({ ...unit, uid: 9000 + i })));
  const b = battleOf(spec);
  assert.ok(count(opsOf(b, ps), (u) => u.def.profession === 'SNIPER') > V(id).max);
  assert.equal(modsOf(b, ps, id)[0].aspd, V(id).aspd * V(id).max);
  m.dispose();
});

test('突击协议-利刃: the operators of the active core bond with the most layers', () => {
  const { m, ps } = atPrep();
  hold(ps, CHARGE);
  const spec = normalSpec(m, ps), bonds = Object.values(DATA.bonds);
  const units = battleOf(spec).allyUnits.filter((u) => u.kind === 'op');
  const sizes = (core) => bonds.filter((b) => !!b.isCore === core).map((b) => [b.bondId ?? b.id, count(units, (u) => (u.def.bonds ?? []).includes(b.bondId ?? b.id))]).filter(([, n]) => n > 0);
  const core = sizes(true), addon = sizes(false);
  assert.ok(core.length >= 2 && addon.length, 'two core bonds and another on the board');
  const state = (layers) => ({ count: 9, active: true, tier: 1, layers });
  const run = (bondsOf) => { const s = structuredClone(spec); s.players[0].bonds = bondsOf; const b = battleOf(s); return { b, mods: modsOf(b, ps, CHARGE) }; };
  for (const [[top], [low]] of [[core[0], core[1]], [core[1], core[0]]]) {
    const { b, mods } = run({ [low]: state(5), [top]: state(20), [addon[0][0]]: state(90) });
    const members = bondMembers(b, ps.playerId, top);
    assert.ok(members.length);
    opsOf(b, ps).forEach((u, i) => (members.includes(u) ? near(mods[i].atkPct, V(CHARGE).atk * members.length, top) : assert.equal(mods[i], null)));
  }
  assert.ok(run({ [addon[0][0]]: state(90) }).mods.every((x) => x === null), 'no core bond is active');
  m.dispose();
});

test('one random operator, drawn in every battle; 生还者合约 grows by the rounds since the pick; the stats preview shows none', () => {
  const { m, ps } = atPrep();
  const WANT = {
    [DANCE]: (v) => ({ atkMul: 1 + v.stat, hpMul: 1 + v.stat }),
    [WHETSTONE]: (v) => ({ atkMul: 1 + v.stat, defMul: 1 + v.stat, hpMul: 1 + v.stat, blockCnt: v.block }),
    [PACT]: (v, n) => ({ atkPct: v.stat + v.step * n, defPct: v.stat + v.step * n }),
  };
  assert.deepEqual(Object.keys(WANT).sort(), [...RANDOM_RELICS].sort());
  hold(ps);
  const plain = JSON.stringify(m._unitStatsOf(ps));
  for (const [id, want] of Object.entries(WANT)) {
    hold(ps, id);
    const picked = new Set();
    for (let seed = 1; seed <= 12; seed++) {
      const n = seed % 3, b = battleOf(normalSpec(m, ps, { seed, round: 4 + n }));
      const mods = modsOf(b, ps, id), at = mods.findIndex(Boolean);
      assert.equal(count(mods, Boolean), 1, id);
      for (const [k, x] of Object.entries(want(V(id), n))) near(mods[at][k], x, `${id} ${k}`);
      picked.add(at);
    }
    assert.ok(picked.size > 1, `${id}: not always the same operator`);
    assert.equal(JSON.stringify(m._unitStatsOf(ps)), plain, `${id}: the preview`);
  }
  hold(ps, R1('a22'));
  assert.notEqual(JSON.stringify(m._unitStatsOf(ps)), plain, 'a relic for everyone is in the preview');
  m.dispose();
});

test('无惧之刃: the operator of the highest tier alone', () => {
  const { m, ps } = atPrep();
  const high = Object.values(DATA.chess).filter((c) => c.visible && !c.isGolden && !c.isDiy).sort((a, b) => b.tier - a.tier)[0];
  give(m, ps, high.chessId, 'board', legalTileFor(m, ps, high.chessId));
  hold(ps, BLADE);
  const b = battleOf(normalSpec(m, ps)), ops = opsOf(b, ps), mods = modsOf(b, ps, BLADE), at = mods.findIndex(Boolean);
  assert.equal(count(mods, Boolean), 1);
  assert.deepEqual(mods[at], { atkPct: V(BLADE).stat, defPct: V(BLADE).stat });
  assert.equal(tierOf(ops[at]), Math.max(...ops.map(tierOf)));
  assert.ok(ops.some((u) => tierOf(u) < tierOf(ops[at])));
  m.dispose();
});

test('《第二经济改革法》: 18 SP more at every deployment', () => {
  const { m, ps } = atPrep();
  const sp = (id) => {
    hold(ps, ...(id ? [id] : []));
    const b = battleOf(normalSpec(m, ps, { spawns: [] })), at = new Map(), again = new Map();
    b.on('deploy', ({ unit: u }) => { if (u.kind === 'op') (at.has(u.uid) ? again : at).set(u.uid, [u.skill.spTotal, u.skill.spCost * u.skill.maxCharges, u.skill.kind]); }, { priority: -1000 });
    while (at.size < opsOf(b, ps).length && b.time < 20) b.step();
    const u = opsOf(b, ps)[0];
    b.kill(u, null);
    b.redeploy(u);
    assert.deepEqual([...again.keys()], [u.uid]);
    return [...at.values(), ...again.values()];
  };
  const plain = sp(null), got = sp(REFORM);
  let gained = 0;
  got.forEach(([total, max, kind], i) => {
    const want = kind === 'passive' || !(max > 0) ? plain[i][0] : Math.min(max, plain[i][0] + V(REFORM).sp);
    near(total, want, `operator ${i}`);
    if (want > plain[i][0]) gained++;
  });
  assert.ok(gained > 0);
  m.dispose();
});

test('“永夜的窥视”: 25 HP a second, never the last one', () => {
  const { m, ps } = atPrep();
  hold(ps, NIGHT);
  // the first enemy comes late: nothing else takes HP meanwhile
  const opts = m._normalOpts(ps), b = battleOf(normalSpec(m, ps, { spawns: [{ ...opts.spawns[0], time: 50 }] })), ops = opsOf(b, ps);
  while (!ops.every((u) => u.deployed) && b.time < 20) b.step();
  const lost = new Map(ops.map((u) => [u, 0]));
  b.on('damaged', ({ target, amount, dmg }) => { if (dmg?.tags?.includes('relic:drain')) lost.set(target, lost.get(target) + amount); });
  for (const u of ops) u.hp = u.s.maxHp;
  ops[0].hp = 30;
  for (let i = 0; i < 30 * 5; i++) { ops[0].hp = Math.min(ops[0].hp, 30); b.step(); }
  for (const u of ops.slice(1)) near(lost.get(u), V(NIGHT).drain * 5, u.defId);
  assert.ok(ops[0].alive && ops[0].hp >= 1, 'it stands');
  m.dispose();
});

test('捕鳞蓑: an enemy\'s ranged attack takes no ranged operator that does not block it', () => {
  const { m, ps } = atPrep();
  const taken = (id) => {
    hold(ps, ...(id ? [id] : []));
    const b = battleOf(normalSpec(m, ps));
    while (!b.enemies.length || !opsOf(b, ps).every((u) => u.deployed)) b.step();
    const e = { blockedBy: null, profile: null, s: { flags: {} }, defId: b.enemies[0].defId };
    return opsOf(b, ps).map((u) => [melee(u), canTargetAlly(e, u, true), canTargetAlly({ ...e, blockedBy: u }, u, true)]);
  };
  assert.ok(taken(null).every(([, free]) => free));
  for (const [isMelee, free, blocking] of taken(REEF)) assert.deepEqual([free, blocking], [isMelee, true]);
  m.dispose();
});

test('a leader field of two: each player\'s relic on its own operators', () => {
  const { h, m } = atPrep({ mode: 'coop', humans: 2 });
  h.drive(() => m.phase === 'PREP' && m.round === m.gd.bossRound);
  const [a, b] = m.alivePlayers();
  hold(a, R1('a22'), DANCE); hold(b, R1('a13'));
  h.drive(() => m.phase === 'FINAL_ASSAULT');
  assert.equal(m.phase, 'FINAL_ASSAULT');
  const bt = battleOf(m.fields[0].spec);
  assert.ok(opsOf(bt, a).length && opsOf(bt, b).length);
  for (const [ps, id, other] of [[a, R1('a22'), R1('a13')], [b, R1('a13'), R1('a22')]]) {
    assert.ok(modsOf(bt, ps, id).every(Boolean));
    assert.ok(modsOf(bt, ps, other).every((x) => x === null));
  }
  assert.deepEqual([count(modsOf(bt, a, DANCE), Boolean), count(modsOf(bt, b, DANCE), Boolean)], [1, 0]);
  m.dispose();
});
