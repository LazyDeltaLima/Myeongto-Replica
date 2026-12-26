// test/match/ascension-relics-allies.test.js — the 33 临界 relics whose effect on the holder's operators is settled as a
// battle starts (feat; server/sim/content/relics.js, docs/rules/sim.md 「임계의 유물」), in the battles a match builds: the
// player's own field, a pair's leader field, the stats preview. The numbers are read from shared/ascensionRelics.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ascensionRelic } from '../../shared/ascensionRelics.js';
import { RANDOM_RELICS } from '../../server/sim/content/relics.js';
import { cultivatedStats } from '../../shared/potential.js';
import { activeBondIds, tierOf } from '../../server/sim/content/support/index.js';
import { canTargetAlly } from '../../server/sim/targeting.js';
import { DATA, give, giveItem, legalTileFor } from './harness.js';
import { atPrep, battleOf, everyone, hold, melee, modsOf, near, normalSpec, opsOf, ownOf, ranged } from './ascension-relics-board.js';

const R1 = (x) => `rogue_1_relic_${x}`, R2 = (x) => `rogue_2_relic_fight_${x}`, R3 = (x) => `rogue_3_relic_${x}`;
const DANCE = R1('m10'), WHETSTONE = R3('fight_8'), PACT = R2('158'), BLADE = 'rogue_4_relic_fight_20', NIGHT = R3('fight_6'),
  REFORM = R1('q13'), REEF = R2('132'), PUPPET = 'rogue_5_relic_cardg_5', FAN = R1('n11'), SERPENT = 'rogue_6_relic_cargo_17', SOLVENT = 'chess_item_1_05_e_b';
const V = (id) => ascensionRelic(id).values;
const count = (ops, f) => ops.filter(f).length;
/** relic → who has it and its modifiers, from its values and the board; an operator's own numbers are `…Mul`. */
const SETTLED = {
  ...Object.fromEntries(['a20', 'a21', 'a22'].map((x) => [R1(x), [everyone, (v) => ({ hpBaseMul: 1 + v.hp })]])),
  ...Object.fromEntries(['a11', 'a12', 'a13'].map((x) => [R1(x), [everyone, (v) => ({ defBaseMul: 1 + v.def })]])),
  ...Object.fromEntries(['a14', 'a15', 'a16'].map((x) => [R1(x), [melee, (v) => ({ atkBaseMul: 1 + v.atk })]])),
  ...Object.fromEntries(['a17', 'a18', 'a19'].map((x) => [R1(x), [ranged, (v) => ({ atkBaseMul: 1 + v.atk })]])),
  ...Object.fromEntries(['q14', 'q16', 'q17'].map((x) => [R1(x), [everyone, (v) => ({ spRecoveryFlat: v.sp })]])),
  ...Object.fromEntries(['a31', 'n04'].map((x) => [R1(x), [everyone, (v) => ({ hpRegenRatio: v.regen })]])),
  [R1('sp05')]: [everyone, (v) => ({ healingTakenMul: 1 + v.heal, hpRegenPct: v.heal, elemTakenMul: 1 - v.elem })],
  [R1('n05')]: [everyone, (v) => ({ dodgePhys: v.dodge, dodgeArts: v.dodge })],
  [R2('152')]: [melee, (v) => ({ elemTakenMul: 1 - v.elem })],
  [R1('p10')]: [melee, (v) => ({ atkBaseMul: 1 + v.atk, defBaseMul: 1 - v.def, aspd: v.aspd })],
  [NIGHT]: [everyone, (v) => ({ atkBaseMul: 1 + v.atk, aspd: v.aspd })],
  [SERPENT]: [melee, (v) => ({ hpBaseMul: 1 + v.hp })],
  [R3('book_6')]: [everyone, (v, ops) => ({ aspd: v.aspd * count(ops, ranged) })],
};
/** The one relic held: its own buff and its part of the shared one. */
const allOf = (b, ps, id) => { const own = ownOf(b, ps); return modsOf(b, ps, id).map((x, i) => (x || own[i] ? { ...x, ...own[i] } : null)); };

test('the numbers that need no draw: whom each relic reaches and with what', () => {
  const { m, ps } = atPrep();
  for (const [id, [who, mods]] of Object.entries(SETTLED)) {
    hold(ps, id);
    const b = battleOf(normalSpec(m, ps)), ops = opsOf(b, ps);
    assert.ok(count(ops, melee) >= 3 && count(ops, ranged) >= 4);
    const want = mods(V(id), ops);
    allOf(b, ps, id).forEach((got, i) => {
      if (!who(ops[i])) return assert.equal(got, null, `${id}: ${ops[i].defId}`);
      assert.deepEqual(Object.keys(got).sort(), Object.keys(want).sort(), id);
      for (const k of Object.keys(want)) near(got[k], want[k], `${id} ${k}`);
    });
    assert.deepEqual(b.errors ?? [], []);
  }
  m.dispose();
});

test('an operator\'s own numbers: the relics add up with each other and multiply with the battle\'s percentages', () => {
  const { m, ps } = atPrep();
  const [HEMO, KIT, SWORD, LYRE] = [R1('a20'), R1('a21'), R1('m05'), 'rogue_5_relic_legacy_162'];
  const stats = (...ids) => {
    hold(ps, ...ids);
    for (const x of ps.relics) if (x.id === LYRE) x.lost = 3;
    const b = battleOf(normalSpec(m, ps)), ops = opsOf(b, ps);
    for (const u of ops) b.addBuff(u, { key: 'test', mods: { hpPct: 1, atkPct: 1 } });
    return ops.map((u) => [u.s.maxHp, u.s.atk, u.s.redeployMul]);
  };
  const plain = stats(), n = activeBondIds(battleOf(normalSpec(m, ps)), ps.playerId).length;
  assert.ok(n > 0, 'a bond is active on this board');
  stats(HEMO, KIT, SWORD, FAN, LYRE).forEach(([hp, atk, redeploy], i) => {
    near(hp / plain[i][0], 1 + V(HEMO).hp + V(KIT).hp - V(SWORD).hp, 'max HP');
    near(atk / plain[i][1], 1 + V(FAN).atk * n + V(LYRE).atkFinal * 3, 'ATK');
    near(redeploy / plain[i][2], 1 - V(SWORD).redeploy, 'redeployment');
  });
  m.dispose();
});

test('涌动之餐: 30 % more of what an operator recovers a second too, the flat and the max-HP part', () => {
  const { m, ps } = atPrep();
  const regen = (...ids) => {
    hold(ps, ...ids);
    const [u] = opsOf(battleOf(normalSpec(m, ps)), ps);
    u.base.hpRecoveryPerSec = 40;
    u.markDirty();
    return [u.s.hpRegen, u.s.maxHp];
  };
  const [bare, maxHp] = regen(R1('a31'));
  near(bare, 40 + maxHp * V(R1('a31')).regen, 'without it');
  near(regen(R1('a31'), R1('sp05'))[0], bare * (1 + V(R1('sp05')).heal), 'with it');
  m.dispose();
});

test('the counted relics count at most eight', () => {
  const { m, ps } = atPrep();
  const id = R3('book_6'), caster = Object.values(DATA.chess).find((c) => c.visible && !c.isGolden && !c.isDiy && c.profession === 'CASTER' && c.position === 'RANGED').chessId;
  hold(ps, id);
  const spec = normalSpec(m, ps), [unit] = spec.players[0].units.filter((u) => u.chessId === caster);
  assert.ok(unit);
  spec.players[0].units.push(...Array.from({ length: 9 }, (_, i) => ({ ...unit, uid: 9000 + i })));
  const b = battleOf(spec);
  assert.ok(count(opsOf(b, ps), ranged) > V(id).max);
  assert.equal(modsOf(b, ps, id)[0].aspd, V(id).aspd * V(id).max);
  m.dispose();
});

test('老蒲扇: every active bond of the holder, core or add-on, whatever its layers and the squad\'s professions', () => {
  const { m, ps } = atPrep();
  hold(ps, FAN);
  const spec = normalSpec(m, ps), ids = (core) => Object.values(DATA.bonds).filter((b) => !!b.isCore === core).map((b) => b.bondId ?? b.id);
  const [c1, c2, c3] = ids(true), [a1, a2] = ids(false);
  const state = (active, layers = 0) => ({ count: 3, active, tier: active ? 1 : 0, layers });
  const run = (bondsOf) => { const s = structuredClone(spec); s.players[0].bonds = bondsOf; const b = battleOf(s); return { b, mods: ownOf(b, ps) }; };
  for (const [bondsOf, n] of [[{ [c1]: state(true, 40), [c2]: state(true), [a1]: state(true), [c3]: state(false, 30), [a2]: state(false) }, 3],
    [{ [c1]: state(true), [a1]: state(true, 9), [a2]: state(true) }, 3], [{ [a1]: state(true) }, 1]]) {
    const { b, mods } = run(bondsOf);
    assert.ok(new Set(opsOf(b, ps).map((u) => u.def.profession)).size >= 4, 'more professions than bonds: they are not what is counted');
    assert.equal(mods.length, 7);
    for (const x of mods) near(x.atkBaseMul, 1 + V(FAN).atk * n, `${n} active bonds`);
    assert.deepEqual(b.errors ?? [], []);
  }
  assert.ok(run({ [c1]: state(false, 40) }).mods.every((x) => x === null), 'no bond is active');
  m.dispose();
});

test('艺影: the leftmost operator of the board alone, the lowest of its column — ATK, ASPD, and SP at every deployment but a 【移动】', () => {
  const { m, ps } = atPrep();
  const { atk, aspd, sp } = V(PUPPET);
  /** The board laid out as `at` (row, column of each operator): who has the relic, and each one's SP as it is deployed. */
  const run = (id, at) => {
    hold(ps, ...(id ? [id] : []));
    const spec = normalSpec(m, ps, { spawns: [] }), list = spec.players[0].units.filter((u) => u.kind !== 'token');
    assert.equal(list.length, at.length);
    at.forEach(([row, col], i) => Object.assign(list[i], { row, col }));
    const b = battleOf(spec), got = new Map();
    b.on('deploy', ({ unit: u }) => { if (u.kind === 'op') got.set(u, u.skill.spTotal); }, { priority: -1000 });
    while (got.size < opsOf(b, ps).length && b.time < 20) b.step();
    return { b, ops: opsOf(b, ps), got };
  };
  const free = [[12, 5], [11, 6], [10, 6], [9, 7], [12, 8]];
  let gained = 0;
  // two of the leftmost column, the lower one in every place of the list; the lowest of all stands further right
  for (const k of [0, 3, 6]) {
    const at = free.slice();
    at.splice(k ? k - 1 : 0, 0, [11, 3]);
    at.splice(k, 0, [10, 3]);
    const plain = run(null, at), { b, ops, got } = run(PUPPET, at);
    const first = ops.find((u) => u.homeR === 10 && u.homeC === 3);
    assert.ok(first);
    ops.forEach((u, i) => {
      const own = ownOf(b, ps)[i], mods = modsOf(b, ps, PUPPET)[i], was = plain.got.get(plain.ops[i]);
      if (u !== first) { assert.deepEqual([own, mods, got.get(u)], [null, null, was], `${u.homeR},${u.homeC}`); return; }
      assert.deepEqual([own, mods], [{ atkBaseMul: 1 + atk }, { aspd }]);
      const max = u.skill.spCost * u.skill.maxCharges, want = u.skill.kind === 'passive' || !(max > 0) ? was : Math.min(max, was + sp);
      near(got.get(u), want, 'the SP it is deployed with');
      if (want > was) gained++;
    });
    if (first.skill.kind === 'passive' || !(first.skill.spCost > 0)) continue;
    const again = (move) => { first.skill.setSpTotal(0); b.emit('deploy', { unit: first, initial: false, ...(move ? { move } : {}) }); return first.skill.spTotal; };
    const moved = again(true); // (what else a deployment gives it)
    near(again(false), Math.min(first.skill.spCost * first.skill.maxCharges, moved + sp), 'a redeployment gives it, a 【移动】 does not');
    assert.deepEqual(b.errors ?? [], []);
  }
  assert.ok(gained > 0, 'one with room for the SP was taken');
  assert.ok(!RANDOM_RELICS.includes(PUPPET), 'who takes it is known before the battle: the stats preview shows it');
  m.dispose();
});

test('艺影 on a leaders\' field of two: the left of each player\'s own board, the mirrored half\'s too', () => {
  const { h, m } = atPrep({ mode: 'coop', humans: 2 });
  h.drive(() => m.phase === 'PREP' && m.round === m.gd.bossRound);
  const both = m.alivePlayers();
  for (const p of both) hold(p, PUPPET);
  h.drive(() => m.phase === 'FINAL_ASSAULT');
  const spec = m.fields[0].spec, bt = battleOf(spec), sides = [];
  for (const p of both) {
    const ops = opsOf(bt, p), taken = ops.filter((_, i) => modsOf(bt, p, PUPPET)[i]);
    assert.equal(taken.length, 1);
    const board = [...p.board.entries()].map(([k, x]) => ({ at: k.split(',').map(Number), uid: x.uid })).filter((x) => ops.some((u) => u.uid === x.uid));
    assert.ok(board.length >= 3);
    const [first] = board.sort((x, y) => x.at[1] - y.at[1] || x.at[0] - y.at[0]);
    assert.equal(taken[0].uid, first.uid, 'the board as its owner lays it out');
    sides.push(!!bt.getPlayer(p.playerId).mirror);
  }
  assert.deepEqual(sides.sort(), [false, true], 'one half is mirrored');
  m.dispose();
});

test('one random operator, drawn in every battle; 生还者合约 grows by the rounds since the pick; the stats preview shows none', () => {
  const { m, ps } = atPrep();
  const WANT = {
    [DANCE]: (v) => ({ atkBaseMul: 1 + v.stat, hpBaseMul: 1 + v.stat }),
    [WHETSTONE]: (v, n, u) => ({ atkBaseMul: 1 + v.stat, defBaseMul: 1 + v.stat, hpBaseMul: 1 + v.stat, resBaseMul: 1 + v.stat, blockCnt: (v.mul - 1) * u.base.blockCnt }),
    [PACT]: (v, n) => ({ atkBaseMul: 1 + v.stat + v.step * n, defBaseMul: 1 + v.stat + v.step * n }),
  };
  assert.deepEqual(Object.keys(WANT).sort(), [...RANDOM_RELICS].sort());
  hold(ps);
  const plain = JSON.stringify(m._unitStatsOf(ps));
  for (const [id, want] of Object.entries(WANT)) {
    hold(ps, id);
    const picked = new Set();
    for (let seed = 1; seed <= 12; seed++) {
      const n = seed % 3, b = battleOf(normalSpec(m, ps, { seed, round: 4 + n }));
      const mods = allOf(b, ps, id), at = mods.findIndex(Boolean);
      assert.equal(count(mods, Boolean), 1, id);
      for (const [k, x] of Object.entries(want(V(id), n, opsOf(b, ps)[at]))) near(mods[at][k], x, `${id} ${k}`);
      picked.add(at);
    }
    assert.ok(picked.size > 1, `${id}: not always the same operator`);
    assert.equal(JSON.stringify(m._unitStatsOf(ps)), plain, `${id}: the preview`);
  }
  hold(ps, R1('a22'));
  assert.notEqual(JSON.stringify(m._unitStatsOf(ps)), plain, 'a relic for everyone is in the preview');
  m.dispose();
});

test('无惧之刃: the operator of the highest tier alone, among equals the one of the highest ATK as the battle starts', () => {
  const chess = Object.values(DATA.chess).filter((c) => c.visible && !c.isGolden && !c.isDiy), top = Math.max(...chess.map((c) => c.tier));
  const high = chess.filter((c) => c.tier === top);
  /** The operator it takes with these on the board beside the lower tiers, the first carrying the item. */
  const taken = (picks, item) => {
    const { m, ps } = atPrep();
    const [first] = picks.map((c) => give(m, ps, c.chessId, 'board', legalTileFor(m, ps, c.chessId)));
    if (item) assert.ok(m.handle(ps.playerId, { t: 'g.equip', itemUid: giveItem(m, ps, item).uid, targetUid: first.uid }).ok);
    hold(ps);
    const atk = opsOf(battleOf(normalSpec(m, ps)), ps).map((u) => u.s.atk);
    hold(ps, BLADE);
    const b = battleOf(normalSpec(m, ps)), ops = opsOf(b, ps), mods = ownOf(b, ps), at = mods.findIndex(Boolean);
    assert.equal(count(mods, Boolean), 1);
    assert.deepEqual(mods[at], { atkBaseMul: 1 + V(BLADE).stat, defBaseMul: 1 + V(BLADE).stat });
    const equals = [...ops.keys()].filter((i) => tierOf(ops[i]) === Math.max(...ops.map(tierOf)));
    assert.ok(equals.length === picks.length && equals.includes(at) && ops.length > equals.length);
    assert.equal(atk[at], Math.max(...equals.map((i) => atk[i])), 'the highest ATK of the tier');
    m.dispose();
    return ops[at].def.charId;
  };
  // against the client's profession order, whichever is first on the board
  const order = ['WARRIOR', 'SNIPER', 'TANK', 'MEDIC', 'SUPPORT', 'CASTER', 'SPECIAL', 'PIONEER'].map((p) => high.find((c) => c.profession === p)).filter(Boolean);
  const pair = order.flatMap((a, i) => order.slice(i + 1).map((b) => [a, b])).find(([a, b]) => taken([a, b]) === b.charId);
  assert.ok(pair, 'one of a later profession and a higher ATK');
  const [low, over] = pair;
  assert.equal(taken([over, low]), over.charId);
  // the ATK of the battle, not the operator's own: a piece of equipment on the lower one turns it round
  assert.ok(high.some((c) => c !== low && c !== over && taken([c, low]) === low.charId && taken([c, low], SOLVENT) === c.charId), 'equipment counts');
});

test('凝冰砥石: the drawn operator has its block and its deployment cost twice and deploys with its initial SP once more', () => {
  const { m, ps } = atPrep();
  let moreSp = 0, moreBlock = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const run = (id) => {
      hold(ps, ...(id ? [id] : []));
      const b = battleOf(normalSpec(m, ps, { seed, spawns: [] })), at = new Map();
      b.on('deploy', ({ unit: u }) => { if (u.kind === 'op' && !at.has(u.uid)) at.set(u.uid, u.skill.spTotal); }, { priority: -1000 });
      while (at.size < opsOf(b, ps).length && b.time < 20) b.step();
      return { b, ops: opsOf(b, ps), sp: opsOf(b, ps).map((u) => at.get(u.uid)) };
    };
    const plain = run(null), got = run(WHETSTONE), drawn = modsOf(got.b, ps, WHETSTONE).findIndex(Boolean);
    assert.ok(drawn >= 0, `seed ${seed}: one is drawn`);
    got.ops.forEach((u, i) => {
      const max = u.skill.spCost * u.skill.maxCharges, grows = i === drawn && u.skill.kind !== 'passive' && max > 0;
      near(got.sp[i], grows ? Math.min(max, plain.sp[i] + u.skill.initSp) : plain.sp[i], `seed ${seed}: the SP of operator ${i}`);
      assert.equal(u.s.blockCnt, plain.ops[i].s.blockCnt + (i === drawn ? u.base.blockCnt : 0), `seed ${seed}: the block of operator ${i}`);
      assert.equal(u.base.cost, plain.ops[i].base.cost * (i === drawn ? V(WHETSTONE).mul : 1), `seed ${seed}: the deployment cost of operator ${i}`);
      if (grows && got.sp[i] > plain.sp[i]) moreSp++;
      if (i === drawn && u.base.blockCnt > 0) moreBlock++;
    });
  }
  assert.ok(moreSp > 0 && moreBlock > 0, 'a drawn operator with initial SP and one with a block were seen');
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

test('“永夜的窥视”: 25 HP a second, the last one too', () => {
  const { m, ps } = atPrep();
  hold(ps, NIGHT);
  // the first enemy comes late: nothing else takes HP meanwhile
  const opts = m._normalOpts(ps), b = battleOf(normalSpec(m, ps, { spawns: [{ ...opts.spawns[0], time: 50 }] })), ops = opsOf(b, ps);
  while (!ops.every((u) => u.deployed) && b.time < 20) b.step();
  const lost = new Map(ops.map((u) => [u, 0]));
  b.on('damaged', ({ target, amount, dmg }) => { if (dmg?.tags?.includes('relic:drain')) lost.set(target, lost.get(target) + amount); });
  for (const u of ops) u.hp = u.s.maxHp;
  ops[0].hp = V(NIGHT).drain + 1;
  const deaths = [];
  b.on('death', ({ unit, killer }) => deaths.push([unit === ops[0], killer ?? null]));
  for (let i = 0; i < 30 * 5; i++) { if (ops[0].alive) ops[0].hp = Math.min(ops[0].hp, V(NIGHT).drain + 1); b.step(); }
  for (const u of ops.slice(1)) near(lost.get(u), V(NIGHT).drain * 5, u.defId);
  assert.deepEqual(deaths, [[true, null]], 'knocked out by nobody');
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
  // the camouflage itself goes while the operator blocks: looked at every 0.2 s from the deployment on
  const spec = normalSpec(m, ps);
  spec.spawns = [{ ...spec.spawns[0], time: 50 }];
  const b = battleOf(spec);
  while (!opsOf(b, ps).every((u) => u.deployed)) b.step();
  const u = opsOf(b, ps).find((x) => !melee(x));
  const after = (blocking, s) => { u.blocking = blocking; for (let i = 0; i < Math.round(s * 30); i++) b._tickUnitBuffs(u, 1 / 30); return !!u.s.flags.camou; };
  assert.deepEqual([after([], 0.3), after([{}], 0.3), after([], 0.3)], [true, false, true]);
  u.blocking = [];
  b.kill(u, null);
  assert.ok(!u.s.flags.camou, 'off the field');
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
  const [own, others] = [ownOf(bt, a), ownOf(bt, b)], hp = V(R1('a22')).hp, dance = V(DANCE).stat;
  assert.ok(others.every((x) => x.defBaseMul === 1 + V(R1('a13')).def && Object.keys(x).length === 1));
  assert.ok(own.every((x) => !('defBaseMul' in x)));
  assert.equal(count(own, (x) => 'atkBaseMul' in x), 1);
  for (const x of own) near(x.hpBaseMul, 1 + hp + ('atkBaseMul' in x ? dance : 0), 'max HP');
  m.dispose();
});

// docs/rules/sim.md 「임계의 유물」 「수치를 거는 칸」: 集成战略 rewrites the base attribute before the battle
test('an operator\'s own numbers scale its base attribute alone: what the battle adds as a fixed amount is not scaled', () => {
  const { m, ps } = atPrep();
  hold(ps, R1('a22'), R1('a13'), NIGHT);
  const b = battleOf(normalSpec(m, ps)), u = opsOf(b, ps)[0], hp = V(R1('a22')).hp, def = V(R1('a13')).def, atk = V(NIGHT).atk;
  assert.deepEqual(ownOf(b, ps)[0], { atkBaseMul: 1 + atk, defBaseMul: 1 + def, hpBaseMul: 1 + hp });
  const own = cultivatedStats(u.base, u.cultMul);   // (the 练度 is in the base attribute before the relics)
  near(u.s.baseAtk, own.atk * (1 + atk), 'the base ATK content reads');
  near(u.s.baseDef, own.def * (1 + def), 'the base DEF');
  near(u.s.baseMaxHp, own.maxHp * (1 + hp), 'the base max HP');
  const was = { atk: u.s.atk, def: u.s.def, maxHp: u.s.maxHp };
  b.addBuff(u, { key: 'test:fixed', allowDead: true, mods: { atkFlat: 100, atkFinal: 50, defFlat: 100, defFinal: 50, hpFlat: 1000 } });
  near(u.s.atk - was.atk, 100 * (was.atk / u.s.baseAtk) + 50, 'ATK: the fixed amounts take the battle\'s percentages, not the relic\'s (cause: relics.js OWN_MULS on atkMul — docs/rules/sim.md 「임계의 유물」)');
  near(u.s.def - was.def, 100 * (was.def / u.s.baseDef) + 50, 'DEF');
  near(u.s.maxHp - was.maxHp, 1000 * (was.maxHp / u.s.baseMaxHp), 'max HP');
  m.dispose();
});

// docs/rules/sim.md 「임계의 유물」 「수치를 거는 칸」: 风丸's <替身> is a mode of the same character, so its numbers are the
// rewritten base attributes — hers, not the 纸偶 token's (「인형사의 교대」)
test('风丸 as her <替身>: a relic on the operator\'s own numbers holds for the <替身> whole, on her own ATK and DEF', () => {
  const { m, ps } = atPrep();
  const { chessId } = Object.values(DATA.chess).find((c) => c.charId === 'char_4016_kazema' && !c.isGolden);
  give(m, ps, chessId, 'board', legalTileFor(m, ps, chessId));
  hold(ps, R1('a13'), NIGHT);
  const b = battleOf(normalSpec(m, ps)), u = opsOf(b, ps).find((x) => x.defId === chessId);
  const tok = b.tokenDef('token_10022_kazema_shadow', u).stats;
  for (let i = 0; i < 300 && !u.deployed; i++) b.step();
  assert.ok(u.deployed && tok.atk > u.base.atk, 'on the field; the 纸偶 token has another ATK');
  const of = { atk: u.s.atk / u.s.baseAtk, def: u.s.def / u.s.baseDef };   // what the battle's percentages make of the base
  b.dealDamage(null, u, { amount: 1e7, type: 'true' });
  b.step();
  assert.ok(u.alive && u.trait.doll, 'substituted');
  const why = 'the <替身> is a mode of herself and takes the relic whole (docs/rules/sim.md 「임계의 유물」, 「인형사의 교대」)';
  const own = cultivatedStats(u.base, u.cultMul);
  near(u.s.atk, own.atk * (1 + V(NIGHT).atk) * of.atk, `ATK: ${why}`);
  near(u.s.def, own.def * (1 + V(R1('a13')).def) * of.def, `DEF: ${why}`);
  m.dispose();
});

// docs/rules/sim.md 「임계의 유물」 '늙은 쿠쿨칸': the cap is the last of the operator's ON_TAKE_DAMAGE graphs
test('羽蛇翁: one hit takes a melee operator at most 60 % of its Max HP — after DEF and the barriers, any damage type; no loss of HP, no ranged operator', () => {
  const { m, ps } = atPrep();
  const plain = opsOf(battleOf(normalSpec(m, ps)), ps).map((u) => u.s.maxHp);
  hold(ps, SERPENT);
  const b = battleOf(normalSpec(m, ps)), ops = opsOf(b, ps), { hp, cap } = V(SERPENT);
  ops.forEach((u, i) => near(u.s.maxHp / plain[i], melee(u) ? 1 + hp : 1, `max HP of ${u.defId}`));
  const u = ops.find(melee), far = ops.find(ranged);
  for (let i = 0; i < 300 && !(u.deployed && far.deployed); i++) b.step();
  assert.ok(u.deployed && far.deployed, 'on the field');
  const why = 'cause: relics.js rogue_6_relic_cargo_17 (docs/rules/sim.md 「임계의 유물」)';
  const lost = (unit, fn) => { unit.hp = unit.s.maxHp; fn(); return unit.s.maxHp - unit.hp; };
  const max = u.s.maxHp;
  for (const type of ['phys', 'arts', 'true', 'elemental']) {
    near(lost(u, () => b.dealDamage(null, u, { amount: 1e7, type, canDodge: false })), max * cap, `a ${type} hit over the cap: ${why}`);
  }
  near(lost(u, () => b.dealDamage(null, u, { amount: max * 0.3, type: 'true' })), max * 0.3, 'a hit under the cap is whole');
  b.addBuff(u, { key: 'test:barrier', shield: max * 0.3 });
  near(lost(u, () => b.dealDamage(null, u, { amount: max, type: 'true' })), max * cap, `the cap is on what the barrier left (0.7 of the Max HP), not on the hit before it: ${why}`);
  assert.ok(!u.buffs.some((x) => x.key === 'test:barrier' && x.shield > 0), 'the barrier took its part first');
  near(lost(u, () => b.loseHp(u, max * 0.8)), max * 0.8, 'a loss of HP is no damage: not capped');
  assert.ok(u.alive);
  b.dealDamage(null, far, { amount: 1e7, type: 'true' });
  assert.ok(!far.alive, 'a ranged operator has no cap');
  assert.deepEqual(b.errors ?? [], []);
  m.dispose();
});
