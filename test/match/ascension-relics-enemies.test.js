// test/match/ascension-relics-enemies.test.js — the 临界 relics that change the enemies' numbers (feat; server/sim/content/
// relics.js onEnemies, docs/rules/sim.md 「임계의 유물」) in the battles a match builds: the player's own field, 联防 (the
// leaker's relics alone), a pair's leader field (the mean of the two) and the leader pool (the mean of everyone alive).
// The numbers are read from shared/ascensionRelics.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASCENSION_RELICS, ascensionRelic } from '../../shared/ascensionRelics.js';
import { ENEMY_HP_RELICS } from '../../server/sim/content/relics.js';
import { attachAudit } from '../../server/match/audit.js';
import { bossPoolHp } from '../../server/match/finalAssault.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';
import { DataSource } from '../../server/sim/simdata.js';
import { DATA, makeMatch, give, legalTileFor } from './harness.js';

const STAFF = 'rogue_2_relic_fight_155', PULSE = 'rogue_2_relic_fight_42', STATUE = 'rogue_1_relic_m06', SILENCE = 'rogue_1_relic_a10', DICE = 'rogue_1_relic_a08',
  TOKEN = 'rogue_1_relic_a04', AVENGER = 'rogue_1_relic_a25', TOTEM = 'rogue_3_relic_fight_26',
  FIRE = 'rogue_6_relic_fight_21', RITE = 'rogue_6_relic_fight_22';
const V = (id) => ascensionRelic(id).values;
const ASC = { difficulty: 'ABYSS', ruleset: 'ascension', ascension: 1, clientCombat: true, seed: 7 };
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${what}: ${a}, not ${b}`);
const hold = (ps, ...ids) => { ps.relics = ids.map((id) => ({ id, round: 4 })); };
const battleOf = (spec) => createBattleFromSpec(JSON.parse(JSON.stringify(spec)), new DataSource(DATA, null), { recordEvents: false, quiet: true });
const STATS = ['maxHp', 'atk', 'def', 'res', 'aspd', 'moveSpeed', 'physTakenMul', 'artsTakenMul', 'trueTakenMul', 'elemTakenMul', 'elementalTakenMul'];
/** The enemies of a battle as they stand once spawned, in spawn order. */
function enemiesOf(spec, seconds = 40) {
  const b = battleOf(spec), out = [];
  b.on('enemySpawn', ({ enemy: e }) => out.push({ key: e.defId, boss: !!e.isBoss, from: e.sourcePlayerId, hp: e.hp, ...Object.fromEntries(STATS.map((k) => [k, e.s[k]])) }), { priority: -1000 });
  for (let i = 0; i < 30 * seconds && !b.finished; i++) b.step();
  assert.deepEqual(b.errors ?? [], []);
  assert.ok(out.length);
  return out;
}
/** What one relic makes of an enemy's numbers, the whole of it. */
const EFFECT = {
  hp: (v) => ({ maxHp: 1 - v.hp }), atk: (v) => ({ atk: 1 - v.atk }), def: (v) => ({ def: 1 - v.def }), speed: (v) => ({ moveSpeed: 1 - v.speed }),
  phys: (v) => ({ physTakenMul: 1 + v.phys }), arts: (v) => ({ artsTakenMul: 1 + v.arts }), pure: (v) => ({ trueTakenMul: 1 + v.pure }),
  elem: (v) => ({ elemTakenMul: 1 + v.elem, elementalTakenMul: 1 + v.elem }),
};
const mulOf = (id) => { const v = V(id), k = Object.keys(v).find((x) => x in EFFECT); return k ? EFFECT[k](v) : {}; };
const aspdOf = (id) => V(id).enemyAspd ?? (id === STATUE ? V(id).aspd : 0);

function atPrep(o, round = 4) {
  const h = makeMatch({ ...ASC, ...o }).start();
  h.toPrep(round);
  for (const p of h.m.alivePlayers()) Object.assign(p, { personalChoice: null, bounties: [], enemyCards: [], lp: 400 });
  return h;
}
/** Three operators of each position on the board. */
function field(m, ps) {
  for (const position of ['MELEE', 'RANGED']) {
    for (const c of Object.values(DATA.chess).filter((x) => x.visible && !x.isGolden && !x.isDiy && x.position === position).slice(0, 3)) {
      give(m, ps, c.chessId, 'board', legalTileFor(m, ps, c.chessId));
    }
  }
}
const normalSpec = (m, ps) => buildBattleSpec({ battleId: 'x', ...m._normalOpts(ps), data: m.ds });

test('a normal battle: every relic of the group on every enemy, nothing else moved', () => {
  const { m } = atPrep({ mode: 'solo' });
  const ps = m.alivePlayers()[0];
  hold(ps);
  const plain = enemiesOf(normalSpec(m, ps), 12);
  const group = ASCENSION_RELICS.filter((r) => r.weakensEnemies).map((r) => r.id);
  assert.equal(group.length, 21);
  // 河谷祭祈 moves no number of an enemy that has not burst
  hold(ps, RITE);
  assert.deepEqual(enemiesOf(normalSpec(m, ps), 12)[0], plain[0]);
  for (const id of group.filter((x) => x !== STAFF && x !== RITE)) {
    hold(ps, id);
    const got = enemiesOf(normalSpec(m, ps), 12), mul = mulOf(id);
    assert.ok(Object.keys(mul).length || aspdOf(id), id);
    assert.equal(got[0].key, plain[0].key);
    for (const k of STATS) near(got[0][k], plain[0][k] * (mul[k] ?? 1) - (k === 'aspd' ? aspdOf(id) : 0), `${id} ${k}`);
    near(got[0].hp, got[0].maxHp, `${id}: at full HP`);
  }
  // two of them together
  hold(ps, SILENCE, DICE, TOKEN);
  const [e] = enemiesOf(normalSpec(m, ps), 12);
  near(e.maxHp, plain[0].maxHp * (1 - V(SILENCE).hp) * (1 - V(DICE).hp), 'two HP relics');
  near(e.atk, plain[0].atk * (1 - V(TOKEN).atk), 'and an ATK one');
  // the damage-taken relics of one type add up, the two types apart
  hold(ps, AVENGER, 'rogue_1_relic_a26', 'rogue_1_relic_a23', 'rogue_1_relic_a24', 'rogue_1_relic_a27');
  const [t] = enemiesOf(normalSpec(m, ps), 12);
  near(t.physTakenMul, plain[0].physTakenMul * (1 + V(AVENGER).phys + V('rogue_1_relic_a23').phys + V('rogue_1_relic_a24').phys), 'three Physical damage relics');
  near(t.artsTakenMul, plain[0].artsTakenMul * (1 + V('rogue_1_relic_a26').arts + V('rogue_1_relic_a27').arts), 'two Arts damage relics');
  m.dispose();
});

test('冰中火: more in the gauge and more damage to HP — an attack\'s, a burst\'s — beside a 元素脆弱, no other damage', () => {
  const { m } = atPrep({ mode: 'solo' });
  const ps = m.alivePlayers()[0];
  const run = (...ids) => {
    hold(ps, ...ids);
    const b = battleOf(normalSpec(m, ps));
    while (!b.enemies.some((e) => e.alive && e.deployed)) b.step();
    const e = b.enemies.find((x) => x.alive && x.deployed);
    e.base.maxHp = e.hp = 1e6;
    e.markDirty();
    const lost = (dmg) => { const hp = e.hp; b.dealDamage(null, e, { amount: 100, canDodge: false, ...dmg }); return hp - e.hp; };
    const out = [lost({ type: 'true' }), lost({ type: 'elemental' })];
    b.dealDamage(null, e, { type: 'element', element: 'burn', amount: 100 });
    out.push(e.elem.burn);
    b.applyStatus(e, 'elemFragile', { duration: 5, value: 0.2 });
    out.push(lost({ type: 'elemental' }), lost({ type: 'element', element: 'burn', amount: 5000 }));
    assert.deepEqual(b.errors ?? [], []);
    return out;
  };
  const plain = run(), more = 1 + V(FIRE).elem;
  assert.ok(plain.every((x) => x > 0), `${plain}`);
  run(FIRE).forEach((x, i) => near(x, plain[i] * (i ? more : 1), ['True', 'Elemental', 'the gauge', 'with 元素脆弱', 'the burst'][i]));
  m.dispose();
});

/** A battle with its first enemy of `pick` on the field, held where it stands with HP to spare and numbers of our own. */
function withEnemy(spec, pick = () => true) {
  const b = battleOf(spec);
  let e;
  while (!(e = b.enemies.find((x) => x.alive && x.deployed && DATA.enemies[x.defId] && pick(x)))) { assert.ok(!b.finished && b.time < 60, 'no enemy'); b.step(); }
  Object.assign(e.base, { maxHp: 1e7, atk: 1000, def: 500, res: 50 });
  e.markDirty();
  e.hp = e.s.maxHp;
  b.applyStatus(e, 'bind', { duration: 1000, force: true });
  const burst = (element) => { const hp = e.hp; b.dealDamage(null, e, { type: 'element', element, amount: 1e5 }); return hp - e.hp; };
  const pass = (seconds) => { const hp = e.hp; for (let i = Math.round(seconds * 30); i--;) b.step(); return hp - e.hp; };
  return { b, e, burst, pass };
}

test('移云者图腾: two weight levels less for as long as a 失重 is on the enemy, whoever gave it', () => {
  const { m } = atPrep({ mode: 'solo' });
  const ps = m.alivePlayers()[0], why = 'cause: relics.js rogue_3_relic_fight_26 (docs/rules/sim.md 「임계의 유물」)';
  assert.equal(V(TOTEM).mass, 2);
  const weights = (...ids) => {
    hold(ps, ...ids);
    const { b, e } = withEnemy(normalSpec(m, ps));
    e.base.massLevel = 5;
    e.markDirty();
    const at = () => { for (let i = 5; i--;) b.step(); return e.weight; }, out = [at()];
    for (const key of ['one', 'two']) b.addBuff(e, { key, status: 'weightless', mods: { massFlat: -1 } });
    out.push(at());
    b.removeBuff(e, 'one'); out.push(at());
    b.removeBuff(e, 'two'); out.push(at());
    assert.deepEqual(b.errors ?? [], []);
    return out;
  };
  assert.deepEqual(weights(), [5, 3, 4, 5]);
  assert.deepEqual(weights(TOTEM), [5, 1, 2, 5], why);
  m.dispose();
});

test('河谷祭祈: the four bursts on an enemy are the given numbers, for as long as the burst; the base ones without it', () => {
  const { m } = atPrep({ mode: 'solo' });
  const ps = m.alivePlayers()[0], v = V(RITE), why = 'cause: relics.js rogue_6_relic_fight_22 (docs/rules/sim.md 「임계의 유물」)';
  assert.deepEqual(v, { dark: 7.5, atk: 0.3, fire: 11.4, res: 20, neural: 6, palsy: 3000, def: 120, hits: 10, phys: 4500 });
  const run = (held, fn) => { hold(ps, ...held); const x = withEnemy(normalSpec(m, ps)); fn(x); assert.deepEqual(x.b.errors ?? [], []); };
  // 灼燃: 7000 × 11.4, RES −20 −20 until the burst ends
  run([], ({ e, burst, pass }) => { near(burst('burn'), 7000, 'base 灼燃'); near(e.s.res, 30, 'base RES'); pass(10.5); near(e.s.res, 50, 'RES back'); });
  run([RITE], ({ e, burst, pass }) => {
    near(burst('burn'), 79800, `灼燃 — ${why}`);
    near(e.s.res, 10, 'RES −40');
    near(pass(9), 0, 'nothing more');
    near(e.s.res, 10, 'still');
    pass(1.5);
    near(e.s.res, 50, 'RES back with the burst');
  });
  // 神经: 6000 × 6; 3000 a second from the first second on while it holds 麻痹, to the burst's end
  run([], ({ burst, pass }) => { near(burst('neural'), 6000, 'base 神经'); near(pass(12), 0, 'nothing more'); });
  run([RITE], ({ b, e, burst, pass }) => {
    near(burst('neural'), 36000, `神经 — ${why}`);
    assert.equal(e.findBuff('palsy')?.stacks, 3);
    near(pass(0.9), 0, 'the first look is a second in');
    near(pass(0.2), 3000, 'at 1 s');
    near(pass(2), 6000, 'each second');
    b.removeBuff(e, 'palsy');
    near(pass(2), 0, 'none without 麻痹');
    b.applyStatus(e, 'palsy', { value: 1 });
    near(pass(1), 3000, 'again with it');
    pass(4.5);
    near(pass(5), 0, 'none after the burst');
  });
  // 凋亡: 800 × 7.5 a second; final ATK × 0.7 in place of the burst's own 虚弱, which is back when a burst has none
  run([], ({ e, burst, pass }) => { burst('apoptosis'); near(e.s.atk, 500, 'base 虚弱'); near(pass(1.05), 800, 'base 凋亡'); pass(15); near(e.s.atk, 1000, 'ATK back'); });
  run([RITE], ({ e, burst, pass }) => {
    near(burst('apoptosis'), 0, 'no hit at the start');
    near(e.s.atk, 700, `凋亡 ATK — ${why}`);
    near(pass(1.05), 6000, `凋亡 a second — ${why}`);
    near(e.s.atk, 700, 'not the burst\'s own 虚弱 beside it');
    near(pass(1), 6000, 'each second');
    pass(8);
    near(e.s.atk, 700, 'to the end');
    pass(5.5);
    near(e.s.atk, 1000, 'ATK back with the burst');
    near(pass(3), 0, 'nothing after it');
  });
  // one override group (attr_down[atk]): of the burst's 虚弱, the operators' and the relic's only the strongest is on
  const group = 'cause: ATK cuts that are attr_down[atk] in the client multiply (buffs.js ATK_DOWN, docs/rules/sim.md 「공격력 감소 `attr_down[atk]`」)';
  run([], ({ b, e, burst, pass }) => {
    b.applyStatus(e, 'weaken', { duration: 20, value: 0.3 });
    near(e.s.atk, 700, 'an operator\'s 虚弱');
    burst('apoptosis');
    near(e.s.atk, 500, `the burst's is stronger — ${group}`);
    pass(5.1);
    near(e.s.atk, 1000 * (1 - 0.5 * 10 / 15), 'still, at 5 s');
    pass(3);
    near(e.s.atk, 700, `the operator's is the stronger at 8 s — ${group}`);
    b.applyStatus(e, 'weaken', { duration: 2, value: 0.1, stackAs: 0.9 });
    near(e.s.atk, 900, 'one that competes as 90 % is on, with its own 10 %');
    pass(2.1);
    near(e.s.atk, 700, 'the 30 % again');
    pass(6);
    near(e.s.atk, 700, 'after the burst');
    pass(5);
    near(e.s.atk, 1000, 'all over');
  });
  run([RITE], ({ b, e, burst, pass }) => {
    b.applyStatus(e, 'weaken', { duration: 20, value: 0.5 });
    b.applyStatus(e, 'weaken', { duration: 5, value: 0.1, stackAs: 0.9 });
    burst('apoptosis');
    near(e.s.atk, 700, `the relic's 1001 is above every one — ${group}`);
    pass(14.5);
    near(e.s.atk, 700, 'as long as the burst');
    pass(1);
    near(e.s.atk, 500, 'then the operator\'s');
  });
  // 侵蚀: 5000 as it is, DEF −120 −120 for good, ten Physical hits of 4500 on the next ten ticks
  run([], ({ e, burst, pass }) => { near(burst('erosion'), 5000, 'base 侵蚀'); near(e.s.def, 380, 'base DEF'); near(pass(1), 0, 'nothing more'); });
  run([RITE], ({ b, e, burst, pass }) => {
    near(burst('erosion'), 5000, '侵蚀 is not scaled');
    near(e.s.def, 260, `侵蚀 DEF — ${why}`);
    const each = [];
    for (let i = 0; i < 12; i++) { const hp = e.hp; b.step(); each.push(Math.round(hp - e.hp)); }
    assert.deepEqual(each, [...Array(10).fill(4500 - 260), 0, 0], `侵蚀 hits — ${why}`);
    pass(9);
    near(e.s.def, 260, 'DEF stays after the burst');
    near(burst('erosion'), 5000, 'a second burst');
    near(e.s.def, 20, 'DEF −240 again');
    near(pass(1), 10 * (4500 - 20), 'ten more hits');
  });
  // with 冰中火: its 元素伤害 +75 % on top, the 麻痹 seconds too
  run([RITE, FIRE], ({ burst, pass }) => {
    near(burst('neural'), 36000 * (1 + V(FIRE).elem), 'both');
    near(pass(1.05), 3000 * (1 + V(FIRE).elem), 'the seconds');
  });
  m.dispose();
});

test('“海洋的脉搏”: the holder\'s operators gain attack speed', () => {
  const { m } = atPrep({ mode: 'solo' });
  const ps = m.alivePlayers()[0];
  field(m, ps);
  const aspd = () => battleOf(normalSpec(m, ps)).allyUnits.filter((u) => u.kind === 'op').map((u) => u.s.aspd);
  hold(ps);
  const before = aspd();
  hold(ps, PULSE);
  assert.ok(before.length);
  assert.deepEqual(aspd(), before.map((v) => v + V(PULSE).aspd));
  m.dispose();
});

test('频次: fewer hits', () => {
  const { m } = atPrep({ mode: 'solo' });
  const ps = m.alivePlayers()[0], waveFor = m.waveFor, key = 'enemy_1200_msfjin';
  m.waveFor = function (p) { const w = waveFor.call(this, p); return w ? { ...w, spawns: [{ ...w.spawns[0], enemyKey: key, time: 1, count: 1, mods: { hpMul: 3 } }], actions: [] } : w; };
  const base = DATA.enemies[key].stats.maxHp * 3;
  for (const ids of [[], [SILENCE], [SILENCE, DICE]]) {
    hold(ps, ...ids);
    const want = Math.ceil(ids.reduce((n, id) => n * (1 - V(id).hp), base) - 1e-9);
    assert.deepEqual(enemiesOf(normalSpec(m, ps), 12).slice(0, 1).map((e) => [e.key, e.maxHp, e.hp]), [[key, want, want]]);
  }
  m.dispose();
});

test('断杖-破解: RES follows the ranged operators on the field', () => {
  const { m } = atPrep({ mode: 'solo' });
  const ps = m.alivePlayers()[0];
  field(m, ps);
  hold(ps, STAFF);
  const b = battleOf(normalSpec(m, ps));
  const ranged = () => b.allyUnits.filter((u) => u.kind === 'op' && u.def.position === 'RANGED' && u.alive && u.deployed);
  while (!b.enemies.length) b.step();
  b.step();
  const e = b.enemies[0], drop = () => e.buffs.filter((x) => x.key.startsWith(`relic:${STAFF}`)).map((x) => x.mods.resFlat);
  const n = ranged().length;
  assert.ok(n > 0, 'a ranged operator on the board');
  assert.deepEqual(drop(), [-V(STAFF).res * n]);
  b.kill(ranged()[0], null);
  b.step(); b.step();
  assert.deepEqual(drop(), [-V(STAFF).res * ranged().length]);
  assert.equal(ranged().length, n - 1);
  m.dispose();
});

test('联防: the leaker\'s relics on the enemies it let through, once; the helper\'s on none', () => {
  const h = atPrep({ mode: 'coop', humans: 3 });
  const { m } = h, [a, b, c] = m.alivePlayers();
  const waveFor = m.waveFor;
  // the last player's field is empty: it is the helper of the two others' leaks
  m.waveFor = function (ps) { const w = waveFor.call(this, ps); return ps === c && w ? { ...w, spawns: [], actions: [] } : w; };
  for (const p of [a, b]) { for (const x of p.board.values()) p.returnCopies(x); p.board.clear(); p.recompute(); }
  hold(a, SILENCE, TOKEN); hold(b); hold(c, AVENGER, STATUE);
  h.drive(() => m.phase === 'UNITE');
  assert.equal(m.phase, 'UNITE');
  assert.deepEqual(m.unitePlan.helpers.map((p) => p.playerId), [c.playerId]);
  const { spec } = m.fields[0], bare = { ...spec, flags: { ...spec.flags, relics: undefined } };
  const got = enemiesOf(spec), plain = enemiesOf(bare);
  assert.deepEqual(new Set(got.map((e) => e.from)), new Set([a.playerId, b.playerId]));
  got.slice(0, 6).forEach((e, i) => {
    const p = plain[i], own = e.from === a.playerId;
    assert.deepEqual([e.key, e.from], [p.key, p.from]);
    near(e.maxHp, p.maxHp * (own ? 1 - V(SILENCE).hp : 1), 'HP: not a second time on a leaked enemy');
    near(e.atk, p.atk * (own ? 1 - V(TOKEN).atk : 1), 'ATK');
    assert.deepEqual([e.physTakenMul, e.aspd], [p.physTakenMul, p.aspd], 'the helper\'s');
  });
  m.dispose();
});

test('a leader field: half of a relic one of the pair holds, all of one both hold; the pool by everyone alive', () => {
  for (const holders of [1, 2]) {
    const h = atPrep({ mode: 'coop', humans: 4 });
    const { m } = h;
    h.drive(() => m.phase === 'PREP' && m.round === m.gd.bossRound);
    const all = m.alivePlayers();
    assert.equal(all.length, 4);
    // (the last pick's card of the AI seats reaches the escorts: one that changes nothing measured here)
    for (const p of all) { hold(p); p.enemyCards = p.enemyCards.map((c) => (c.round === 10 ? { ...c, id: 'asc3_1_bleed' } : c)); }
    const pair = m.bossWaves[0].players.map((id) => m.players.get(id));
    for (const p of pair.slice(0, holders)) hold(p, SILENCE, TOKEN, STATUE, AVENGER, TOTEM, FIRE, RITE);
    h.drive(() => m.phase === 'FINAL_ASSAULT');
    assert.equal(m.phase, 'FINAL_ASSAULT');
    const left = (1 - V(SILENCE).hp) ** (holders / 4);
    assert.equal(m.bossPool.maxHp, Math.round(bossPoolHp(m.gd, m.bossId, 4) * left));
    const { spec } = m.fields[0], share = holders / 2;
    assert.deepEqual(m.fields[0].players, pair.map((p) => p.playerId));
    const got = enemiesOf(spec, 30), plain = enemiesOf({ ...spec, flags: { ...spec.flags, relics: undefined } }, 30);
    for (const boss of [true, false]) {
      const i = got.findIndex((e) => e.boss === boss && DATA.enemies[e.key]);
      assert.ok(i >= 0, `an enemy, leader ${boss}`);
      const e = got[i], p = plain[i];
      assert.equal(e.key, p.key);
      near(e.maxHp, boss ? p.maxHp : p.maxHp * (1 - V(SILENCE).hp) ** share, `HP, leader ${boss}: its pool is made smaller by the match`);
      near(e.atk, p.atk * (1 - V(TOKEN).atk) ** share, 'ATK');
      near(e.aspd, p.aspd - V(STATUE).aspd * share, 'ASPD');
      near(e.moveSpeed, p.moveSpeed * (1 - V(TOTEM).speed) ** share, 'speed');
      near(e.physTakenMul, p.physTakenMul * (1 + V(AVENGER).phys) ** share, 'Physical damage taken');
      for (const k of ['elemTakenMul', 'elementalTakenMul']) near(e[k], p[k] * (1 + V(FIRE).elem) ** share, k);
    }
    // 河谷祭祈 on an enemy of the pair's field: the scale's part, the addend's share
    const x = withEnemy(spec, (u) => !u.isBoss);
    near(x.burst('burn'), 7000 * ((1 + V(FIRE).elem) * V(RITE).fire) ** share, '灼燃');
    near(x.e.s.res, 50 - 20 - V(RITE).res * share, 'RES');
    x.pass(11);
    near(x.burst('erosion'), 5000 * (1 + V(FIRE).elem) ** share, '侵蚀');
    near(x.e.s.def, 500 - 120 - V(RITE).def * share, 'DEF');
    near(x.pass(1), 10 * (V(RITE).phys - x.e.s.def) * share * (1 + V(AVENGER).phys) ** share, 'the hits (Physical: “复仇者” counts)');
    m.dispose();
  }
});

test('solo: the leader pool loses all of the relic', () => {
  for (const id of ENEMY_HP_RELICS) {
    const h = atPrep({ mode: 'solo' });
    const { m } = h, ps = m.alivePlayers()[0], audit = attachAudit(m, { invariants: false });
    h.drive(() => m.phase === 'PREP' && m.round === m.gd.bossRound);
    hold(ps, id);
    h.drive(() => m.phase === 'FINAL_ASSAULT');
    assert.equal(m.bossPool.maxHp, Math.round(bossPoolHp(m.gd, m.bossId, 1) * (1 - V(id).hp)), id);
    assert.deepEqual(audit.violations.filter((x) => x.includes('boss pool')), []);
    m.dispose();
  }
});
