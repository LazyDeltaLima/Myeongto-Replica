// test/match/ascension-relics-conditional.test.js — the 18 临界 relics whose numbers follow what happens in the battle: the
// tiles around, the HP, blocking, the skill being off, a 屏障, where a hit comes from and how far it goes (feat; server/sim/content/relics.js,
// docs/rules/sim.md 「임계의 유물」), in the battles a match builds. The numbers are read from shared/ascensionRelics.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ascensionRelic } from '../../shared/ascensionRelics.js';
import { COLS } from '../../server/sim/constants.js';
import { legalTiles, placeClass } from '../../server/match/board.js';
import { frontOf } from '../../server/sim/dir.js';
import { DATA, give, legalTileFor } from './harness.js';
import { atPrep, battleOf, hold, melee, modsOf, near, normalSpec, opsOf, ranged } from './ascension-relics-board.js';

const THREAD = 'rogue_5_relic_legacy_158', TORCH = 'rogue_3_relic_fight_20', HORN = 'rogue_3_relic_fight_19', ALONE = 'rogue_4_relic_book_5',
  GEORGE = 'rogue_2_relic_fight_140', AGENT = 'rogue_2_relic_fight_141', COCOA = 'rogue_6_relic_fight_14', PILLS = 'rogue_6_relic_fight_15',
  SAND = 'rogue_3_relic_book_5', SASH = 'rogue_1_relic_q33', RIDGE = 'rogue_5_relic_legacy_156', WALLEYE = 'rogue_5_relic_fight_17',
  RIOT = 'rogue_6_relic_fight_24', ELDER = 'rogue_5_relic_blockg_2', DEADEYE = 'rogue_6_relic_book_4',
  JUJUBE = 'rogue_5_relic_blockg_1', VEST = 'rogue_6_relic_fight_9', CHAINSAW = 'rogue_6_relic_legacy_123', SCOPE = 'rogue_1_relic_n14';
const V = (id) => ascensionRelic(id).values;
const modOf = (u, id) => u.buffs.find((x) => x.key === `relic:${id}`)?.mods ?? null;

/** The holder's battle with every operator deployed and one enemy on the field, the clock still. */
function fight(m, ps, ids, o = {}) {
  hold(ps, ...ids);
  const b = battleOf(normalSpec(m, ps, o));
  while (!opsOf(b, ps).every((u) => u.deployed) || !b.enemies.some((e) => e.alive && e.deployed)) { assert.ok(b.time < 60); b.step(); }
  return { b, ops: opsOf(b, ps), e: b.enemies.find((x) => x.alive && x.deployed) };
}
/** No enemy for the first 50 seconds. */
const quiet = (m, ps) => ({ spawns: [{ ...m._normalOpts(ps).spawns[0], time: 50 }] });
const deployed = (b, ps) => { while (!opsOf(b, ps).every((u) => u.deployed)) b.step(); b.step(); return opsOf(b, ps); };
/** `n` ticks, the unit's HP held at `ratio` of its most. */
const steps = (b, u, n, ratio) => { for (let i = 0; i < n; i++) { if (ratio != null) u.hp = u.s.maxHp * ratio; b.step(); } };
/** What a hit's calculated value is, before the shields; the unit is left as it was. */
function taken(b, source, target, dmg) {
  let v = 0;
  const hp = target.hp, h = b.on('takeDamage', (c) => { if (c.target === target) { v = c.amount; c.amount = 0; } }, { priority: -1000 });
  b.dealDamage(source, target, { type: 'true', canDodge: false, ...dmg });
  b.off(h);
  target.hp = hp;
  return v;
}

test('the tiles around: 虚实线团 (8), 不灭的火炬, 岩角号 and 锈刃-遗世独立 (4) follow who stands there', () => {
  const { m, ps } = atPrep();
  hold(ps, THREAD, TORCH, HORN, ALONE);
  const b = battleOf(normalSpec(m, ps, quiet(m, ps))), ops = deployed(b, ps);
  // the first three in a row, the fourth on their diagonal, the others where nobody is near
  const at = [[1, 1], [1, 2], [1, 3], [2, 4], [4, 6], [4, 8], [1, 8]];
  const check = (why) => {
    b.step();
    const field = ops.filter((u) => u.alive && u.deployed);
    const sides = new Set();
    let corners = 0;
    for (const u of field) {
      const d = field.filter((x) => x !== u).map((x) => [Math.abs(x.tileR - u.tileR), Math.abs(x.tileC - u.tileC)]);
      const n4 = d.filter(([r, c]) => r + c === 1).length, n8 = d.filter(([r, c]) => Math.max(r, c) === 1).length;
      sides.add(n4); if (n8 && !n4) corners++;
      assert.deepEqual(modOf(u, THREAD), n8 ? { defFlat: V(THREAD).def, resFlat: V(THREAD).res } : null, why);
      assert.deepEqual(modOf(u, TORCH), n4 ? { aspd: Math.min(V(TORCH).max, V(TORCH).aspd * n4) } : null, why);
      assert.deepEqual(modOf(u, HORN), n4 ? { atkPct: V(HORN).atk * n4 } : null, why);
      assert.deepEqual(modOf(u, ALONE), n4 ? null : { atkPct: V(ALONE).atk }, why);
    }
    return [[...sides].sort(), corners];
  };
  ops.forEach((u, i) => { [u.tileR, u.tileC] = at[i]; });
  assert.deepEqual(check('placed'), [[0, 1, 2], 1]);
  b.kill(ops[1], null);
  assert.deepEqual(check('the middle one is knocked out')[0], [0]);
  for (const id of [THREAD, TORCH, HORN, ALONE]) assert.equal(modOf(ops[1], id), null, 'off the field');
  assert.deepEqual(b.errors ?? [], []);
  m.dispose();
});

test('the HP: 古乔治营养原浆 falls with it to nothing at 30 %, 紧急活性剂, 热辣可可 and 止痛片 are full at 30 %', () => {
  const { m, ps } = atPrep();
  hold(ps, GEORGE, AGENT, COCOA, PILLS);
  const b = battleOf(normalSpec(m, ps, quiet(m, ps))), [u] = deployed(b, ps), sp = u.s.spRecovery;
  for (const [ratio, lost] of [[1, 0], [0.65, 0.5], [0.3, 1], [0.1, 1], [1, 0]]) {
    steps(b, u, 8, ratio);
    near(modOf(u, GEORGE)?.atkPct ?? 0, V(GEORGE).atk * (1 - lost), `${ratio}`);
    near(modOf(u, AGENT)?.aspd ?? 0, V(AGENT).aspd * lost, `${ratio}`);
    near(modOf(u, COCOA)?.atkPct ?? 0, V(COCOA).atk * lost, `${ratio}`);
    near(modOf(u, PILLS)?.spRecoveryFlat ?? 0, V(PILLS).sp * lost, `${ratio}`);
    near(u.s.spRecovery, sp + V(PILLS).sp * lost, `SP a second at ${ratio}`);
  }
  m.dispose();
});

// docs/rules/sim.md 「임계의 유물」 「지금 HP」: the official buffs read the HP every 0.25 s, the first time 0.25 s after the deployment
// — counted in the operator's own ticks: one deployed after the tick's units (a redeployment, a 【移动】 by the test) has its first in the next tick
test('the HP is read a quarter second after the deployment and every quarter second from then on, anew at a redeployment and a 【移动】', () => {
  const { m, ps } = atPrep();
  const HP = [GEORGE, AGENT, COCOA, PILLS];
  hold(ps, ...HP);
  const b = battleOf(normalSpec(m, ps, quiet(m, ps))), at = new Map();
  b.on('deploy', ({ unit }) => { at.set(unit, b.tickCount); });
  const seen = new Map(), look = () => { for (const u of opsOf(b, ps)) if (!seen.has(u) && modOf(u, GEORGE)) seen.set(u, b.tickCount); };
  // (a tick's hooks run before its count goes up: `tickCount` after step() is one more than the tick that ran)
  while (seen.size < opsOf(b, ps).length) { assert.ok(b.time < 30); b.step(); look(); }
  for (const u of opsOf(b, ps)) assert.equal(seen.get(u) - 1 - at.get(u), 7, `${u.defId}: the 8th tick of its deployment, 0.267 s`);
  const [u] = opsOf(b, ps), full = V(GEORGE).atk;
  // a new deployment: nothing until its first reading
  b.kill(u, null);
  b.emit('tick', { dt: 0 });
  for (const id of HP) assert.equal(modOf(u, id), null, 'off the field');
  // … in the tick's last phase, as the deployment pass does: that tick is none of its own
  const again = b.on('tick', () => { b.off(again); assert.ok(b.redeploy(u)); });
  steps(b, u, 1);
  assert.ok(u.alive && u.deployed);
  steps(b, u, 7, 1);
  for (const id of HP) assert.equal(modOf(u, id), null, 'just deployed');
  steps(b, u, 1, 1);
  near(modOf(u, GEORGE).atkPct, full, 'the first reading, at full HP');
  // between two readings the modifier is that of the last one: the next is 7 ticks on (0.25 s less the half tick over)
  steps(b, u, 6, 0.65);
  near(modOf(u, GEORGE).atkPct, full, 'not read yet');
  assert.equal(modOf(u, AGENT), null);
  steps(b, u, 1, 0.65);
  near(modOf(u, GEORGE).atkPct, full / 2, 'read');
  near(modOf(u, AGENT).aspd, V(AGENT).aspd / 2, 'read');
  // a 【移动】 is a new character: its buffs start over
  assert.ok(b.moveRedeploy(u, u.tileR, u.tileC));
  for (const id of HP) assert.equal(modOf(u, id), null, 'moved');
  steps(b, u, 7, 0.3);
  for (const id of HP) assert.equal(modOf(u, id), null, 'moved, not read yet');
  steps(b, u, 1, 0.3);
  assert.deepEqual([AGENT, COCOA, PILLS].map((id) => !!modOf(u, id)), [true, true, true]);
  // taking the global buffs anew starts the two global buffs over, not the two abilities
  b.rejoinGlobalBuffs(u);
  assert.deepEqual([AGENT, COCOA, PILLS].map((id) => !!modOf(u, id)), [false, true, true]);
  steps(b, u, 7, 0.3);
  assert.equal(modOf(u, AGENT), null);
  steps(b, u, 1, 0.3);
  near(modOf(u, AGENT).aspd, V(AGENT).aspd, 'read again');
  assert.deepEqual(b.errors ?? [], []);
  m.dispose();
});

test('铁卫-垒沙: the melee operators on the field at the moment of the hit, eight at most, physical damage alone', () => {
  const { m, ps } = atPrep();
  const [{ b, ops, e }, bare] = [[SAND], []].map((ids) => fight(m, ps, ids));
  const v = V(SAND), i = ops.findIndex((u) => u.alive && ranged(u)), foe = bare.e;
  const ratio = (type) => taken(b, e, ops[i], { amount: 1e5, type }) / taken(bare.b, foe, bare.ops[i], { amount: 1e5, type });
  const near6 = (a, x, what) => assert.ok(Math.abs(a - x) < 1e-6, `${what}: ${a}, not ${x}`);
  const there = ops.filter((u) => melee(u) && u.alive);
  assert.ok(there.length >= 2);
  near6(ratio('phys'), 1 - v.phys * there.length, 'all there');
  near6(ratio('arts'), 1, 'Arts');
  there[0].deployed = false;
  near6(ratio('phys'), 1 - v.phys * (there.length - 1), 'one off the field');
  there[0].deployed = true;
  b.allyUnits.push(...Array.from({ length: 9 }, () => there[0]));
  near6(ratio('phys'), 1 - v.phys * v.max, 'more than eight');
  m.dispose();
});

// docs/rules/sim.md 「임계의 유물」 「조건 따라 변하는 수치」: every operator's card, as the whole deployment stands, at full HP
test('the stats preview shows them on every operator as the deployment stands, what follows the HP at full HP', () => {
  const { m, ps } = atPrep();
  // the last operator a column away from the others
  const [last, piece] = [...ps.board].at(-1), [r, c] = last.split(',').map(Number);
  const far = legalTiles(ps.deployMap(), placeClass(ps, m.gd.chess(piece.id))).find(([y, x]) => [...ps.board.keys()].every((k) => Math.abs(Number(k.split(',')[1]) - x) > 1));
  assert.ok(far, `from ${r},${c}`);
  ps.board.delete(last);
  give(m, ps, piece.id, 'board', far);
  const card = (...ids) => { hold(ps, ...ids); return new Map(m._unitStatsOf(ps).map((u) => [u.uid, u])); };
  const plain = card(), george = card(GEORGE);
  assert.equal(plain.size, 7);
  for (const [uid, u] of plain) assert.ok(Math.abs(george.get(uid).atk - u.atk - u.base.atk * V(GEORGE).atk) <= 1.5, `${u.defId}: ${u.atk} → ${george.get(uid).atk}`);
  assert.deepEqual([...card(AGENT, COCOA, PILLS, SASH, RIDGE).values()], [...plain.values()], 'nothing at full HP, blocking nobody, just deployed');
  // the tiles around: what each carries once the real battle's deployment is done
  for (const id of [THREAD, TORCH, HORN, ALONE]) {
    const shown = card(id), b = battleOf(normalSpec(m, ps, quiet(m, ps)));
    let some = 0;
    for (const u of deployed(b, ps)) {
      const x = modOf(u, id) ?? {}, was = plain.get(u.uid), now = shown.get(u.uid);
      if (Object.keys(x).length) some++;
      assert.ok(Math.abs(now.atk - was.atk - was.base.atk * (x.atkPct ?? 0)) <= 1.5, `${id} ${u.defId}: ATK`);
      assert.equal(now.def > was.def, !!x.defFlat, `${id} ${u.defId}: DEF`);
      assert.ok(Math.abs(now.res - was.res - (x.resFlat ?? 0)) <= 0.11, `${id} ${u.defId}: RES`);
      assert.equal(now.interval < was.interval, !!x.aspd, `${id} ${u.defId}: the attack interval`);
    }
    assert.equal(id === ALONE ? some === 1 : some > 1, true, `${id}: on ${some}`);
  }
  m.dispose();
});

test('荣耀绶带: while exactly one enemy is blocked', () => {
  const { m, ps } = atPrep();
  const { b, ops, e } = fight(m, ps, [SASH]);
  const u = ops.find(melee), read = (blocking) => { u.blocking = blocking; b.emit('tick', { dt: 0 }); return modOf(u, SASH); };
  assert.equal(read([]), null);
  assert.deepEqual(read([e]), { atkPct: V(SASH).atk });
  assert.equal(read([e, e]), null);
  m.dispose();
});

test('鸣脊兽: a step a second from the deployment on while the skill is off, kept through the skill, gone as it ends and at a new deployment', () => {
  const { m, ps } = atPrep();
  hold(ps, RIDGE);
  const b = battleOf(normalSpec(m, ps, quiet(m, ps))), ops = deployed(b, ps);
  const u = ops.find((x) => x.skill && x.skill.kind !== 'passive' && !x.skill.noSkill);
  assert.ok(u);
  const v = V(RIDGE), aspd = () => modOf(u, RIDGE)?.aspd ?? 0, wait = (s) => steps(b, u, Math.round(s * 30));
  u.skill.active = false;
  b.emit('skillEnd', { unit: u, skill: u.skill, reason: 'end' });
  wait(10);
  near(aspd(), v.aspd * 10 / v.t, 'after 10 s');
  u.skill.active = true;
  wait(10);
  near(aspd(), v.aspd * 10 / v.t, 'the skill runs');
  u.skill.active = false;
  b.emit('skillEnd', { unit: u, skill: u.skill, reason: 'end' });
  b.emit('tick', { dt: 0 });
  assert.equal(aspd(), 0, 'the skill ended');
  wait(v.t + 5);
  near(aspd(), v.aspd, 'no more than its most');
  assert.ok(b.moveRedeploy(u, u.tileR, u.tileC));
  assert.equal(aspd(), 0, 'a 【移动】 is a new character');
  wait(1 / 30);
  near(aspd(), v.aspd / v.t, 'the first step comes on its first tick');
  wait(1);
  near(aspd(), v.aspd * 2 / v.t, 'the second a second later');
  m.dispose();
});

test('鸣脊兽: a passive skill is never cast and leaves it running; 琳琅诗怀雅\'s S1 / S2, cast as she appears, have an effect without end', () => {
  const { m, ps } = atPrep();
  ps.board.clear();
  const SWIRE = 'char_1033_swire2', v = V(RIDGE), seen = new Set();
  for (const c of Object.values(DATA.chess).filter((x) => !x.isGolden && [SWIRE, 'char_145_prove', 'char_4162_cathy', 'char_136_hsguma'].includes(x.charId))) {
    give(m, ps, c.chessId, 'board', legalTileFor(m, ps, c.chessId));
  }
  hold(ps, RIDGE);
  const b = battleOf(normalSpec(m, ps, quiet(m, ps)));
  deployed(b, ps);
  const t0 = b.time;
  while (b.time < t0 + 5) b.step();
  for (const u of opsOf(b, ps)) {
    if (u.skill?.kind !== 'passive') continue;
    const swire = u.def.charId === SWIRE;
    seen.add(swire);
    if (swire) assert.equal(modOf(u, RIDGE), null, u.skill.id);
    else assert.ok(modOf(u, RIDGE)?.aspd >= v.aspd * 5 / v.t - 1e-9, u.skill.id);
  }
  assert.deepEqual([...seen].sort(), [false, true]);
  m.dispose();
});

test('墙眼 and 特种作战防暴盾: what an enemy out of the operator\'s range, and a blocked enemy, deal', () => {
  const { m, ps } = atPrep();
  const { b, ops, e } = fight(m, ps, []);
  const u = ops.find((x) => x.rangeKeySet?.size && x.s.trueTakenMul === 1 && x.s.dmgTakenMul === 1);
  const HIT = { amount: 1e5, type: 'phys' };
  const place = (foe, op, close) => { [foe.y, foe.x] = [op.tileR, close ? op.tileC : op.tileC + (op.tileC < 6 ? 9 : -9)]; };
  place(e, u, true);
  const bare = taken(b, e, u, HIT);
  assert.ok(bare > 0);
  for (const [id, cases] of [
    [WALLEYE, [[false, true, 0], [false, false, V(WALLEYE).dmg]]],
    [RIOT, [[false, true, 0], [true, true, V(RIOT).dmg], [true, false, V(RIOT).dmg]]],
  ]) {
    const f = fight(m, ps, [id]);
    const u2 = f.ops[ops.indexOf(u)], e2 = f.e;
    for (const [blocker, close, less] of cases) {
      place(e2, u2, close);
      e2.blockedBy = blocker ? f.ops.find(melee) : null;
      near(taken(f.b, e2, u2, HIT) / bare, 1 - less, `${id} ${blocker} ${close}`);
    }
    near(taken(f.b, null, u2, HIT) / bare, 1, `${id}: damage without a source`);
    // out of range, blocked: true damage, and an enemy knocked out before its shot lands
    const wall = id === WALLEYE;
    near(taken(f.b, e2, u2, { amount: 100 }) / taken(b, e, u, { amount: 100 }), wall ? 1 : 1 - V(id).dmg, `${id}: true damage`);
    if (!wall) continue;
    e2.alive = false;
    near(taken(f.b, e2, u2, HIT) / bare, 1, 'its enemy is gone');
    e2.alive = true;
    // the tile the enemy's position is on decides, not what its body reaches into
    const out = (r, c) => !u2.rangeKeySet.has(r * COLS + c);
    const edge = [...u2.rangeKeySet].map((k) => [Math.floor(k / COLS), k % COLS]).find(([r, c]) => c > 0 && out(r, c - 1));
    [e2.y, e2.x] = [edge[0], edge[1] - 0.55];
    near(taken(f.b, e2, u2, HIT) / bare, 1 - V(id).dmg, 'its body alone in the range');
    e2.x = edge[1] - 0.45;
    near(taken(f.b, e2, u2, HIT) / bare, 1, 'its position in the range');
  }
  m.dispose();
});

test('老者面: 150 % ATK Arts a second to the enemies an operator blocks, whose attacks miss 15 % of the time', () => {
  const { m, ps } = atPrep();
  const { b, ops, e } = fight(m, ps, [ELDER]);
  const v = V(ELDER), u = ops.find(melee);
  const got = [];
  b.on('hit', ({ source, target, dmg }) => { if (dmg.tags.includes('relic:blocked')) got.push([source, target, dmg.amount, dmg.type, dmg.isAttack, b.time]); });
  /** @type {Map<string, number>} */
  const since = new Map();
  b.on('blocked', ({ blocker, enemy }) => { since.set(`${blocker.id}:${enemy.id}`, b.time); });
  // the wave itself: whoever blocks deals it, once a second
  while (got.length < 6 && b.time < 90) b.step();
  assert.ok(got.length >= 6, 'somebody blocked');
  for (const [source, , amount, type, isAttack] of got) { assert.ok(amount > 0 && source.kind === 'op'); assert.deepEqual([type, isAttack], ['arts', false]); }
  const pairs = new Map();
  for (const [s, t, , , , time] of got) { const k = `${s.id}:${t.id}`; const gap = time - (pairs.get(k) ?? since.get(k)); assert.ok(gap > 1 - 1 / 30 - 1e-6 && gap < 1 + 2 / 30, `a second after the block, then once a second: ${gap}`); pairs.set(k, time); }
  // every enemy from its own block on, one that cannot be selected too; nothing once it is let go
  const f = fight(m, ps, [ELDER]), by = f.ops.find(melee), at = [];
  f.b.on('hit', ({ target, dmg }) => { if (target === f.e && dmg.tags.includes('relic:blocked')) { at.push(Math.round((f.b.time - t0) * 100) / 100); dmg.amount = 0; } });
  const t0 = f.b.time, step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) { f.b.time += 1 / 30; f.b.emit('tick', { dt: 1 / 30 }); } };
  f.b.addBuff(f.e, { key: 'test:stealth', flags: { stealth: true } });
  step(0.4);
  f.e.blockedBy = by;
  f.b.emit('blocked', { blocker: by, enemy: f.e });
  step(2.3);
  f.e.blockedBy = null;
  step(2);
  assert.deepEqual(at, [1.4, 2.4]);
  // the misses: one roll per attack, nothing for true damage or an enemy nobody blocks
  const foe = e.alive ? e : b.enemies.find((x) => x.alive);
  const misses = (blockedBy, type, sameAttack = 1) => {
    let n = 0, split = 0;
    for (let i = 1; i <= 2000; i++) {
      foe.blockedBy = blockedBy;
      const res = Array.from({ length: sameAttack }, () => { const dmg = { source: foe, target: u, dmg: { amount: 1, type, isAttack: true, attackId: 1e6 + i, tags: [], mul: 1, cancel: false }, credit: foe }; b.emit('hit', dmg); return dmg.dmg.cancel; });
      if (res[0]) n++;
      if (new Set(res).size > 1) split++;
    }
    assert.equal(split, 0, 'an attack misses as a whole');
    return n / 2000;
  };
  assert.ok(foe);
  assert.ok(Math.abs(misses(u, 'phys', 3) - v.miss) < 0.04);
  assert.ok(Math.abs(misses(u, 'arts') - v.miss) < 0.04);
  assert.deepEqual([misses(u, 'true'), misses(null, 'phys')], [0, 0]);
  m.dispose();
});

test('残弩-神准: a ranged operator\'s attacks and skills on an enemy straight ahead of any ranged operator', () => {
  const { m, ps } = atPrep();
  const [plain, held] = [[], [DEADEYE]].map((ids) => fight(m, ps, ids));
  const amount = ({ b, ops, e }, i, [r, c], what) => {
    [e.y, e.x] = [r, c];
    const dmg = { amount: 100, type: 'phys', isAttack: false, tags: [], mul: 1, cancel: false, ...what };
    b.emit('hit', { source: ops[i], target: e, dmg, credit: ops[i] });
    return dmg.amount;
  };
  const ratio = (i, at, what = { isAttack: true }) => amount(held, i, at, what) / amount(plain, i, at, what);
  const lone = (i, on) => [plain, held].forEach(({ ops }) => ops.forEach((u, j) => { if (j !== i) u.deployed = on; }));
  held.ops.forEach((u, i) => {
    const [r, c] = frontOf(u.tileR, u.tileC, u.dir, 2), beside = u.dir === 'UP' || u.dir === 'DOWN' ? [r, c + 1] : [r + 1, c];
    const more = ranged(u) ? V(DEADEYE).atk : 1;
    lone(i, false); // nobody else's line
    near(ratio(i, [r, c]), more, `${u.defId}: ahead`);
    near(ratio(i, frontOf(u.tileR, u.tileC, u.dir, -1)), 1, `${u.defId}: behind`);
    near(ratio(i, beside), 1, `${u.defId}: beside the line`);
    near(ratio(i, [r, c], { isSkill: true }), more, `${u.defId}: a skill's`);
    near(ratio(i, [r, c], { isAttack: true, isSplash: true }), more, `${u.defId}: splash`);
    // by the node that deals it, not by its attack type: damage calculated without the source's event (`noCalc`) alone is left
    for (const tag of ['dot', 'addition', 'item', 'bond:x']) {
      near(ratio(i, [r, c], { noCalc: true, tags: [tag] }), 1, `${u.defId}: ${tag}, no source calculation`);
      near(ratio(i, [r, c], { tags: [tag] }), more, `${u.defId}: ${tag}`);
    }
    lone(i, true);
  });
  // an enemy on another's line, on nobody's own
  const ops = held.ops.map((u, i) => ({ u, i })).filter(({ u }) => ranged(u)), ahead = ({ u }) => frontOf(u.tileR, u.tileC, u.dir, 1);
  const [a, z] = ops.flatMap((x) => ops.map((y) => [x, y])).find(([x, y]) => { lone(x.i, false); const off = ratio(x.i, ahead(y)) === 1; lone(x.i, true); return off; });
  const at = ahead(z);
  lone(a.i, false);
  near(ratio(a.i, at), 1, 'on nobody\'s line');
  for (const f of [plain, held]) f.ops[z.i].deployed = true;
  near(ratio(a.i, at), V(DEADEYE).atk, 'on the other\'s line');
  assert.ok(held.ops.filter(ranged).length >= 4);
  m.dispose();
});

/** What the relic `id` makes of a hit, by its type: the calculated value in the holder's battle ÷ the one without it. `put(field)`: the state of both fields. */
function scales(m, ps, id, put, back = false) {
  const [f, bare] = [[id], []].map((ids) => fight(m, ps, ids));
  const i = f.ops.findIndex((u) => u.alive && melee(u));
  return { f, i, ratio: (state) => ['phys', 'arts', 'true', 'elemental'].map((type) => {
    const [a, z] = [f, bare].map((x) => {
      put(x, i, state);
      return back ? taken(x.b, x.e, x.ops[i], { amount: 1e5, type }) : taken(x.b, x.ops[i], x.e, { amount: 1e5, type });
    });
    assert.ok(z > 0);
    return Math.round(a / z * 1e6) / 1e6;
  }) };
}

test('枣面: physical and Arts damage between an operator and the enemies it blocks itself', () => {
  const { m, ps } = atPrep();
  const v = V(JUJUBE), put = ({ ops, e }, i, by) => { e.blockedBy = by == null ? null : ops[(i + by) % ops.length]; };
  for (const [back, mul] of [[false, 1 + v.dealt], [true, 1 - v.taken]]) {
    const { ratio } = scales(m, ps, JUJUBE, put, back);
    assert.deepEqual(ratio(0), [mul, mul, 1, 1], 'its own');
    assert.deepEqual(ratio(1), [1, 1, 1, 1], 'another operator\'s');
    assert.deepEqual(ratio(null), [1, 1, 1, 1], 'nobody\'s');
  }
  m.dispose();
});

test('战术背心: every type of damage of an operator while its 屏障 has something left, not for a 护盾 of whole hits', () => {
  const { m, ps } = atPrep();
  const { ratio } = scales(m, ps, VEST, ({ b, ops }, i, buff) => { b.removeBuff(ops[i], 'test:shield'); if (buff) b.addBuff(ops[i], { key: 'test:shield', ...buff }); });
  const more = Array(4).fill(1 + V(VEST).dmg), none = [1, 1, 1, 1];
  assert.deepEqual(ratio({ shield: 50 }), more);
  assert.deepEqual(ratio({ shieldHits: 2 }), none);
  assert.deepEqual(ratio(null), none);
  m.dispose();
});

test('Blaze的电锯 and Scout的狙击镜: every type of damage, linear in the distance of the two positions', () => {
  const { m, ps } = atPrep();
  for (const [id, cases] of [[CHAINSAW, [[0, 1], [1, 0.75], [2.5, 0.375], [4, 0], [7, 0]]], [SCOPE, [[0, 0], [1, 0], [3.5, 0.5], [6, 1], [9, 1]]]]) {
    const { f, i, ratio } = scales(m, ps, id, ({ ops, e }, k, d) => { [e.x, e.y] = [ops[k].x + d * 0.6, ops[k].y + d * 0.8]; });
    for (const [d, share] of cases) for (const x of ratio(d)) near(x, 1 + V(id).dmg * share, `${id} at ${d}`);
    const { b, ops, e } = f, hit = (source) => taken(b, source, e, { amount: 100 });
    near(hit(null), 100 * e.s.trueTakenMul * e.s.dmgTakenMul, 'damage without a source');
    const allies = b.on('hit', ({ target, dmg }) => { if (target === ops[1]) near(dmg.mul, 1, 'damage to its own side'); }, { priority: -1000 });
    taken(b, ops[i], ops[1], { amount: 1 });
    b.off(allies);
  }
  m.dispose();
});

test('a leader field of two: each player\'s relic on its own operators', () => {
  const { h, m } = atPrep({ mode: 'coop', humans: 2 });
  h.drive(() => m.phase === 'PREP' && m.round === m.gd.bossRound);
  const [a, b] = m.alivePlayers();
  hold(a, GEORGE, CHAINSAW); hold(b, ALONE);
  h.drive(() => m.phase === 'FINAL_ASSAULT');
  const bt = battleOf(m.fields[0].spec);
  while (![a, b].every((p) => opsOf(bt, p).every((u) => u.deployed))) bt.step();
  for (let i = 0; i < 8; i++) bt.step(); // 古乔治营养原浆's first reading
  assert.ok(modsOf(bt, a, GEORGE).every(Boolean) && modsOf(bt, b, GEORGE).every((x) => x === null));
  assert.ok(modsOf(bt, a, ALONE).every((x) => x === null));
  const there = () => bt.enemies.find((x) => x.alive && x.deployed), muls = [];
  while (!there()) { assert.ok(bt.time < 60); bt.step(); }
  const foe = there();
  const seen = bt.on('hit', ({ dmg }) => { muls.push(dmg.mul); dmg.cancel = true; }, { priority: -1000 });
  for (const p of [a, b]) { const [u] = opsOf(bt, p), at = [u.x, u.y]; [u.x, u.y] = [foe.x, foe.y]; bt.dealDamage(u, foe, { amount: 1, type: 'true' }); [u.x, u.y] = at; }
  bt.off(seen);
  near(muls[0] / muls[1], 1 + V(CHAINSAW).dmg, 'the holder\'s own damage alone');
  m.dispose();
});
