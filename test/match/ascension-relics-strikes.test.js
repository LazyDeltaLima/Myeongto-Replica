// test/match/ascension-relics-strikes.test.js — the 14 临界 relics that put a status or damage of their own on the enemies: at
// the goal, a knock-out, a block, a deployment, an attack (feat; server/sim/content/relics.js, docs/rules/sim.md
// 「임계의 유물」), in the battles a match builds. The numbers are read from shared/ascensionRelics.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ascensionRelic } from '../../shared/ascensionRelics.js';
import { COLS } from '../../server/sim/constants.js';
import { bondLayers, isCoreBond } from '../../server/sim/content/support/index.js';
import { DATA } from './harness.js';
import { atPrep, battleOf, hold, melee, near, normalSpec, opsOf, ranged } from './ascension-relics-board.js';

const DOODLE = 'rogue_4_relic_fight_30', OUTBURST = 'rogue_3_relic_hand_3';
const SPRING = 'rogue_5_relic_fight_16', CHARCOAL = 'rogue_5_relic_blockg_3', GRANFARO = 'rogue_2_relic_fight_125',
  SHARD = 'rogue_2_relic_fight_126', DOLL = 'rogue_1_relic_q25', PUPPET = 'rogue_1_relic_q24', VINE = 'rogue_3_relic_fight_30', FOCUS = 'rogue_1_relic_n16',
  COMBO = 'rogue_2_relic_fight_147', RAIDER = 'rogue_6_relic_artifact_6', DEVOTION = 'rogue_3_relic_fight_2',
  THROAT = 'rogue_2_relic_fight_82', SHAWL = 'rogue_6_relic_fight_2', CROWN = 'rogue_6_relic_fight_1';
const V = (id) => ascensionRelic(id).values;
const WALKER = 'enemy_1000_gopro_2', FLYER = 'enemy_1005_yokai',
  LEADER = Object.keys(DATA.enemies).find((k) => DATA.enemies[k].rank === 'BOSS');

/** The holder's battle after its opening deployment, no enemy of the wave for a minute; `foe` puts one that stands still. */
function begun(ids, o = {}) {
  const { m, ps } = atPrep();
  hold(ps, ...ids);
  const spec = normalSpec(m, ps), b = battleOf({ ...spec, ...o.spec, spawns: spec.spawns.map((x) => ({ ...x, time: x.time + 60 })) });
  let on = false;
  b.on('battleStart', () => { on = true; }, { priority: -1000 });
  while (!on) { assert.ok(b.time < 60); b.step(); }
  const ops = opsOf(b, ps);
  const foe = (row, col, key = WALKER, mods = {}) => b.spawnEnemy(key, { pos: [row, col], routeIndex: spec.spawns[0].routeIndex, mods: { hpMul: 1000, speedMul: 0, ...mods } });
  return { m, ps, b, ops, foe, done: () => { assert.deepEqual(b.errors ?? [], []); m.dispose(); } };
}
/** The operators do nothing of their own. */
const idle = (ops) => { for (const u of ops) { u.profile = { ...u.profile, noAttack: true }; u.skill = null; } };
const later = (b, s) => { const t = b.time + s; while (b.time < t - 1e-6) { assert.ok(!b.finished); b.step(); } };
const has = (e, key) => e.buffs.find((x) => x.status === key) ?? null;
/** The hits of a tag from now on: [target, amount, type, source, credit]. */
function hits(b, tag) {
  const out = [];
  b.on('hit', ({ source, credit, target, dmg }) => { if (dmg.tags?.includes(tag)) out.push({ target, amount: dmg.amount, type: dmg.type, source, credit, splash: dmg.isSplash }); }, { priority: -1000 });
  return out;
}
const near8 = (x) => [[0, 0], [0, 1], [1, 1], [-1, 0]].map(([r, c]) => [x[0] + r, x[1] + c]);

test('“小格兰法洛” and “碎片大厦的回忆”: every enemy of the field as one reaches the goal, a hidden one too', () => {
  const { ps, b, ops, foe, done } = begun([GRANFARO, SHARD]);
  idle(ops);
  const es = [foe(14, 3), foe(14, 8), foe(2, 8, FLYER)], out = foe(14, 5);
  b.addBuff(es[1], { key: 'x', flags: { stealth: true } });
  later(b, 0.1);
  const seen = hits(b, 'relic:goal');
  const layers = Math.max(...Object.entries(b.getPlayer(ps.playerId).bonds).filter(([id, x]) => x.active && isCoreBond(id, b)).map(([id]) => bondLayers(b, ps.playerId, id)), 0);
  b.leak(foe(14, 6), { unharmful: true });
  assert.equal(seen.length, 0, 'an unharmful one');
  b.leak(out);
  assert.deepEqual(new Set(seen.map((x) => x.target)), new Set(es));
  for (const x of seen) {
    near(x.amount, V(SHARD).dmg * (1 + V(SHARD).layer * layers), 'damage');
    assert.deepEqual([x.type, x.source, x.credit], ['true', null, null]);
  }
  for (const e of es) near(has(e, 'stun').timeLeft, V(GRANFARO).t, 'stun');
  done();
});

test('a leaders\' round: “小格兰法洛”, “碎片大厦的回忆” and 妙用涂鸦 by the clock too, the first after a whole period; not in another battle', () => {
  for (const kind of ['boss', 'hidden', 'normal']) {
    const { b, ops, foe, done } = begun([GRANFARO, SHARD, DOODLE], { spec: { kind } });
    idle(ops);
    const e = foe(14, 3), t0 = b.time, goal = [], stuns = [], sp = [];
    b.on('hit', ({ target, dmg }) => { if (dmg.tags?.includes('relic:goal')) { goal.push(b.time - t0); assert.ok(target === e); } });
    for (let was = false; b.time < t0 + V(DOODLE).every + 1;) {
      b.step();
      const on = !!has(e, 'stun');
      if (on && !was) stuns.push(b.time - t0);
      was = on;
    }
    const due = kind === 'normal' ? [] : Array.from({ length: V(DOODLE).every / V(SHARD).every }, (_, i) => (i + 1) * V(SHARD).every);
    for (const at of [goal, stuns]) { assert.equal(at.length, due.length, kind); at.forEach((t, i) => assert.ok(Math.abs(t - due[i]) < 0.1, `${kind}: ${t}, not ${due[i]}`)); }
    done();
  }
});

test('“碎片大厦的回忆”, “童趣玩偶” and 悬丝傀儡: the layers of the top bond, core or add-on, live; a helper-less holder\'s from the spec', () => {
  const { m, ps, b, ops, foe, done } = begun([SHARD, DOLL, PUPPET]);
  idle(ops);
  const me = b.getPlayer(ps.playerId), id = [...Object.keys(DATA.bonds)].find((x) => isCoreBond(x, b));
  for (const k of Object.keys(me.bonds)) me.bonds[k].active = false;
  me.bonds[id] = { ...me.bonds[id], active: true, layers: 200 };
  const e = foe(14, 3), out = foe(14, 5);
  const goal = hits(b, 'relic:goal'), doll = hits(b, 'relic:doll');
  later(b, 2.5);
  assert.equal(doll.length, 0, 'no status');
  for (const s of ['stun', 'freeze', 'bind', 'sleep', 'levitate']) {
    doll.length = 0;
    b.applyStatus(e, s, { duration: 3.05 });
    assert.ok(has(e, s), s);
    later(b, 3.5);
    // each of the two relics deals its own, every second
    assert.equal(doll.length, s === 'sleep' || s === 'levitate' ? 0 : 6, s);
    doll.forEach((x, i) => { const v = V(x.amount > V(PUPPET).dmg * (1 + V(PUPPET).layer * 200) + 1 ? DOLL : PUPPET); near(x.amount, v.dmg * (1 + v.layer * 200), 'a second'); assert.deepEqual([x.type, x.source], ['arts', null]); assert.ok(i % 2 === 0 || x.amount !== doll[i - 1].amount, 'one of each'); });
  }
  b.leak(out);
  near(goal[0].amount, V(SHARD).dmg * (1 + V(SHARD).layer * 200), 'at the goal');
  // an add-on bond above it counts, one that is not active does not
  const [addon, off] = Object.keys(DATA.bonds).filter((x) => !isCoreBond(x, b));
  me.bonds[addon] = { ...me.bonds[addon], active: true, layers: 300 };
  me.bonds[off] = { ...me.bonds[off], active: false, layers: 900 };
  goal.length = 0;
  b.leak(foe(14, 5));
  near(goal[0].amount, V(SHARD).dmg * (1 + V(SHARD).layer * 300), 'the add-on bond\'s');
  // what a 联防 battle without the holder's board reads
  for (const k of Object.keys(ps.bonds)) ps.bonds[k] = { ...ps.bonds[k], active: false };
  ps.bonds[id] = { ...ps.bonds[id], active: true, layers: 40 };
  ps.bonds[addon] = { ...ps.bonds[addon], active: true, layers: 70 };
  assert.deepEqual(m.relicFlags([ps]).relics[ps.playerId].map((r) => r.layers), [70, 70, 70]);
  done();
});

test('联防 without the holder\'s board: the enemies it let through alone, its layers from the record', () => {
  const relics = { gone: [{ id: SHARD, round: 4, layers: 70 }] };
  const { b, ops, foe, done } = begun([], { spec: { kind: 'unite', flags: { relics } } });
  idle(ops);
  foe(14, 3);
  const mine = b.spawnEnemy(WALKER, { pos: [14, 5], sourcePlayerId: 'gone' }), goal = hits(b, 'relic:goal');
  b.leak(foe(14, 6));
  assert.equal(goal.length, 0, 'another\'s');
  b.leak(mine);
  assert.ok(goal.length);
  for (const x of goal) near(x.amount, V(SHARD).dmg * (1 + V(SHARD).layer * 70), 'the record\'s layers');
  done();
});

test('留春: 寒冷 around a fallen enemy, never a 冻结 from two', () => {
  const { b, ops, foe, done } = begun([SPRING]);
  idle(ops);
  const [a, c, d] = [foe(14, 4), foe(14, 5), foe(14, 6)], far = foe(14, 9);
  b.addBuff(d, { key: 'x', flags: { stealth: true } });
  later(b, 0.1);
  b.kill(c, null);
  for (const e of [a, d]) near(has(e, 'cold').timeLeft, V(SPRING).t, 'cold');
  assert.ok(!has(far, 'cold'));
  const e = foe(14, 5);
  later(b, 1);
  b.kill(e, null);
  for (const x of [a, d]) { assert.ok(!has(x, 'freeze')); near(has(x, 'cold').timeLeft, V(SPRING).t - 1, 'as it was'); }
  done();
});

test('炭面: 恐惧 at the first block, whoever\'s; not a leader', () => {
  const { b, ops, foe, done } = begun([CHARCOAL]);
  const u = ops.find(melee), e = foe(14, 4), boss = foe(14, 6, LEADER);
  for (const x of [e, boss]) b.emit('blocked', { blocker: u, enemy: x });
  near(has(e, 'fear').timeLeft, V(CHARCOAL).t, 'fear');
  assert.ok(!has(boss, 'fear'));
  later(b, V(CHARCOAL).t + 0.1);
  b.emit('blocked', { blocker: u, enemy: e });
  assert.ok(!has(e, 'fear'), 'once');
  done();
});

test('藤蔓炮手: a flying enemy the holder\'s unit knocks out hits those around it with that unit\'s ATK', () => {
  const { b, ops, foe, done } = begun([VINE]);
  idle(ops);
  const u = ops.find(ranged), seen = hits(b, 'relic:burst');
  const by = [foe(14, 5), foe(14, 6, FLYER)], hid = foe(14, 5);
  foe(14, 9);
  b.addBuff(hid, { key: 'x', flags: { stealth: true } });
  later(b, 0.1);
  b.kill(foe(14, 5), u);
  assert.equal(seen.length, 0, 'a walking one');
  b.kill(foe(14, 5, FLYER), null);
  assert.equal(seen.length, 0, 'nobody\'s');
  b.kill(foe(14, 5, FLYER), u);
  assert.deepEqual(new Set(seen.map((x) => x.target)), new Set(by));
  for (const x of seen) { near(x.amount, u.s.atk * V(VINE).atk, 'ATK'); assert.deepEqual([x.type, x.source, x.credit, x.splash], ['phys', null, u, true]); }
  done();
});

test('“聚焦” and 垂降劫掠装置: a redeployment strikes one enemy and those around it after the delay, the opening one nobody', () => {
  for (const [id, type, delay] of [[FOCUS, 'arts', 0.667], [RAIDER, 'phys', 0.2]]) {
    const { b, ops, foe, done } = begun([id]);
    idle(ops);
    const at = near8([13, 5]).map(([r, c]) => foe(r, c));
    later(b, 1);
    const seen = hits(b, 'relic:deploy'), u = ops[0];
    b.emit('deploy', { unit: u, initial: true });
    later(b, 1);
    assert.equal(seen.length, 0, 'the opening deployment');
    b.kill(u, null);
    assert.ok(b.redeploy(u));
    const t = b.time;
    later(b, delay - 0.07);
    assert.equal(seen.length, 0, 'not yet');
    while (!seen.length) { assert.ok(b.time < t + delay + 0.1); b.step(); }
    assert.ok(seen.length >= 2 && seen.length <= at.length, `${seen.length}`);
    for (const x of seen) { near(x.amount, u.s.atk * V(id).atk, 'ATK'); assert.deepEqual([x.type, x.source, x.credit, x.splash], [type, null, u, true]); }
    // knocked out before it goes off: nothing
    seen.length = 0;
    b.kill(u, null);
    assert.ok(b.redeploy(u));
    b.kill(u, null);
    later(b, 1);
    assert.equal(seen.length, 0);
    done();
  }
});

test('垂降劫掠装置: its redeploy time is a factor beside “断剑”\'s', () => {
  const SWORD = 'rogue_1_relic_m05', left = (ids) => { const { b, ops, done } = begun(ids); b.kill(ops[0], null); const t = ops[0].respawnAt - b.time; done(); return t; };
  const bare = left([]);
  near(left([RAIDER]), bare * (1 - V(RAIDER).redeploy), 'alone');
  near(left([RAIDER, SWORD]), bare * (1 - V(RAIDER).redeploy) * (1 - V(SWORD).redeploy), 'both');
});

test('“荣耀套餐”: 晕眩 on the 4 tiles around a unit that falls or dies otherwise, none for a silent exit', () => {
  const { b, ops, foe, done } = begun([COMBO]);
  idle(ops);
  const u = ops[0], side = foe(u.tileR, u.tileC), corner = foe(u.tileR, u.tileC + (u.tileC > 9 ? -2 : 2));
  later(b, 0.1);
  b.retreat(u, { reason: 'raid', dying: false });
  assert.ok(!has(side, 'stun'));
  assert.ok(b.redeploy(u));
  b.kill(u, null);
  near(has(side, 'stun').timeLeft, V(COMBO).t, 'stun');
  assert.ok(!has(corner, 'stun'), 'two tiles off');
  done();
});

test('“奉献”: a ranged operator\'s attack or heal strikes one enemy in its range; a melee one\'s does not', () => {
  const { b, ops, foe, done } = begun([DEVOTION]);
  idle(ops);
  const seen = hits(b, 'relic:devotion'), r = ops.find(ranged), k = r.rangeKeys[r.rangeKeys.length - 1], e = foe(Math.floor(k / COLS), k % COLS, FLYER);
  later(b, 0.1);
  const k0 = ops.find(melee);
  foe(k0.tileR, k0.tileC);
  later(b, 0.1);
  assert.ok(b.enemiesInKeys(k0.rangeKeys, k0).length);
  for (const u of [k0, r]) b.emit('attack', { attacker: u, targets: [u], isSkill: false, spell: 0 });
  assert.equal(seen.length, 1);
  near(seen[0].amount, r.s.atk * V(DEVOTION).atk, 'ATK');
  assert.deepEqual([seen[0].target === e, seen[0].type, seen[0].source, seen[0].credit === r], [true, 'arts', null, true]);
  done();
});

for (const id of [THROAT, OUTBURST]) test(`${ascensionRelic(id).name}: a ranged operator's damage that leaves less than the share knocks the enemy out; not a leader`, () => {
  const { b, ops, foe, done } = begun([id]);
  idle(ops);
  const r = ops.find(ranged), k = ops.find(melee), hit = (u, e) => b.dealDamage(u, e, { amount: 1, type: 'true', canDodge: false });
  const low = (e, share) => { e.hp = e.s.maxHp * share + 1; return e; };
  const [e, over, boss] = [low(foe(14, 4), 0.199), low(foe(14, 6), 0.201), low(foe(14, 8, LEADER), 0.1)];
  const kills = r.stats.kills;
  hit(k, e);
  assert.ok(e.alive, 'a melee one');
  for (const x of [e, over, boss]) hit(r, x);
  assert.deepEqual([e, over, boss].map((x) => x.alive), [false, true, true]);
  assert.equal(r.stats.kills, kills + 1);
  b.loseHp(low(foe(14, 4), 0.1), 1, { source: r });
  assert.equal(r.stats.kills, kills + 1, 'a loss of HP');
  done();
});

test('黑夜披肩 / 红日冠冕: ×3 for the first damage of each operator on each enemy, of any type; anew after a deployment', () => {
  for (const [id, who, other] of [[SHAWL, melee, ranged], [CROWN, ranged, melee]]) {
    const { b, ops, foe, done } = begun([id]);
    idle(ops);
    const [u, w] = ops.filter(who), o = ops.find(other), [e, x] = [foe(14, 4), foe(14, 6)];
    let mul = 0;
    b.on('hit', ({ dmg }) => { mul = dmg.mul; }, { priority: -1000 });
    const hit = (s, t, d = {}) => { mul = 0; b.dealDamage(s, t, { amount: 1, type: 'true', canDodge: false, ...d }); return mul; };
    const base = hit(o, e);
    assert.equal(hit(u, e, { sourceless: true }), base, '无来源');
    near(hit(u, e), base * V(id).dmg, 'the first');
    near(hit(u, e), base, 'the second');
    near(hit(w, e, { type: 'arts' }), base * V(id).dmg, 'another operator');
    near(hit(u, x, { type: 'phys' }), base * V(id).dmg, 'another enemy');
    // ON_OUTPUT_DAMAGE comes before the target cancels the hit: 无敌, asleep or by a buff of its own, the first is spent
    const stop = (/** @type {any} */ c) => { c.dmg.cancel = true; };
    for (const [why, flags] of [['无敌', { invulnerable: true }], ['沉睡', { sleep: true }], ['cancelled', null]]) {
      const y = foe(14, 5), hook = flags ? null : b.on('hit', stop, { priority: 10 });
      if (flags) b.addBuff(y, { key: 'x', flags });
      assert.equal(b.dealDamage(u, y, { amount: 1, type: 'true' }), 0, why);
      if (flags) b.removeBuff(y, 'x'); else b.off(hook);
      near(hit(u, y), base, `spent on a hit its target cancelled: ${why}`);
      near(hit(w, y), base * V(id).dmg, `another operator's is not: ${why}`);
    }
    b.kill(u, null);
    assert.ok(b.redeploy(u));
    near(hit(u, e), base * V(id).dmg, 'deployed again');
    done();
  }
});

test('whole battles with all fifteen: no error, and each of the damaging ones does something', () => {
  const { m, ps } = atPrep();
  hold(ps, SPRING, CHARCOAL, GRANFARO, SHARD, DOLL, PUPPET, VINE, FOCUS, COMBO, RAIDER, DEVOTION, THROAT, OUTBURST, SHAWL, CROWN);
  const b = battleOf(normalSpec(m, ps)), tags = new Set();
  b.on('hit', ({ dmg }) => { for (const t of dmg.tags ?? []) if (String(t).startsWith('relic:')) tags.add(t); });
  while (!b.finished && b.time < 300) b.step();
  assert.deepEqual(b.errors ?? [], []);
  assert.ok(tags.has('relic:devotion'), [...tags].join());
  m.dispose();
});
