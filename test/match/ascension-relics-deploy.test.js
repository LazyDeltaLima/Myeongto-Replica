// test/match/ascension-relics-deploy.test.js — the 14 临界 relics of 屏障, 护盾 and deployment (feat; server/sim/content/
// relics.js, docs/rules/sim.md 「임계의 유물」), in the battles a match builds. The numbers are read from
// shared/ascensionRelics.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ascensionRelic } from '../../shared/ascensionRelics.js';
import { atPrep, battleOf, everyone, hold, melee, near, normalSpec, opsOf, ranged } from './ascension-relics-board.js';

const VEST = 'rogue_6_relic_fight_9', BROOCH = 'rogue_1_relic_n09', SWORD = 'rogue_1_relic_m05', GAG = 'rogue_2_relic_fight_129', SCALES = 'rogue_3_relic_fight_13',
  TRIAL = 'rogue_2_relic_fight_138', SPECIAL = 'rogue_2_relic_fight_139', FORTRESS = 'rogue_2_relic_fight_133',
  WOOD = 'rogue_3_relic_fight_12', SHELTER = 'rogue_6_relic_fight_7', FLOWER = 'rogue_5_relic_custog_8',
  LEXICON = 'rogue_6_relic_fight_12', POLICY = 'rogue_6_relic_fight_8', FERTILIZER = 'rogue_6_relic_fight_13';
const V = (id) => ascensionRelic(id).values;
const buffOf = (u, id) => u.buffs.find((x) => x.key === `relic:${id}`) ?? null;
const forOf = (u, id) => u.buffs.find((x) => x.key === `relic:${id}:for`) ?? null;
const HIT = { amount: 50, type: 'true', canDodge: false };

/** The holder's battle once it began (battleStart), its waves a minute late: nothing hits an operator but the test. */
function begun(m, ps, ids) {
  hold(ps, ...ids);
  const spec = normalSpec(m, ps), b = battleOf({ ...spec, spawns: spec.spawns.map((x) => ({ ...x, time: x.time + 60 })) });
  let on = false;
  b.on('battleStart', () => { on = true; }, { priority: -1000 });
  while (!on) { assert.ok(b.time < 60); b.step(); }
  const ops = opsOf(b, ps);
  assert.ok(ops.length === 7 && ops.every((u) => u.deployed) && ops.some(melee) && ops.some(ranged));
  return { b, ops };
}
const later = (b, s) => { const t = b.time + s; while (b.time < t - 1e-6) { assert.ok(!b.finished); b.step(); } };
/** Knocked out and deployed again. */
const again = (b, u) => { b.kill(u, null); assert.ok(!u.alive && b.redeploy(u)); };
/** The 突袭 jump, as its bond makes it (bonds/addon/battle.js raidRedeploy). */
const jump = (b, u) => { b.retreat(u, { reason: 'raid', dying: false }); assert.ok(b.redeploy(u, { tile: [u.homeR, u.homeC], keepSp: true })); };
const noErrors = (b) => assert.deepEqual(b.errors ?? [], []);

test('活木甲 and “庇护”: a 屏障 of the melee / the ranged operators as the battle starts, none at a redeployment', () => {
  const { m, ps } = atPrep();
  const { b, ops } = begun(m, ps, [WOOD, SHELTER]);
  for (const [id, who] of [[WOOD, melee], [SHELTER, ranged]]) {
    for (const u of ops) {
      if (who(u)) near(buffOf(u, id).shield, u.s.maxHp * V(id).shield, u.defId);
      else assert.equal(buffOf(u, id), null, u.defId);
    }
    const u = ops.find(who), hp = u.hp;
    b.dealDamage(null, u, HIT);
    assert.equal(u.hp, hp);
    near(buffOf(u, id).shield, u.s.maxHp * V(id).shield - HIT.amount, 'what is left');
    again(b, u);
    assert.equal(buffOf(u, id), null, 'the battle starts once');
  }
  noErrors(b);
  m.dispose();
});

test('药枚 and 鳞皮壳盾: hits stopped at every deployment — the opening one, a redeployment, a 突袭 jump, a 【移动】', () => {
  const { m, ps } = atPrep();
  for (const [id, who] of [[GAG, everyone], [SCALES, ranged]]) {
    const { b, ops } = begun(m, ps, [id]);
    assert.deepEqual(ops.map((u) => buffOf(u, id)?.shieldHits ?? 0), ops.map((u) => (who(u) ? V(id).hits : 0)));
    const u = ops.find(who);
    const spend = (how) => {
      for (let i = 0; i < V(id).hits; i++) { const hp = u.hp; b.dealDamage(null, u, HIT); assert.equal(u.hp, hp, `${how}: hit ${i}`); }
      const hp = u.hp;
      b.dealDamage(null, u, HIT);
      assert.ok(u.hp < hp, `${how}: spent`);
    };
    spend('opening');
    for (const [how, go] of [['redeployed', () => again(b, u)], ['jump', () => jump(b, u)], ['move', () => assert.ok(b.moveRedeploy(u, u.tileR, u.tileC))]]) { go(); spend(how); }
    noErrors(b);
  }
  m.dispose();
});

test('疗养体验卡, 疗养特供卡 and 铁卫-临时要塞: the first seconds of every deployment', () => {
  const { m, ps } = atPrep();
  const mods = { [TRIAL]: { aspd: V(TRIAL).aspd }, [SPECIAL]: { aspd: V(SPECIAL).aspd }, [FORTRESS]: { atkPct: V(FORTRESS).stat, defPct: V(FORTRESS).stat, blockCnt: V(FORTRESS).block } };
  for (const [id, who] of [[TRIAL, everyone], [SPECIAL, everyone], [FORTRESS, melee]]) {
    const { b, ops } = begun(m, ps, [id]);
    assert.deepEqual(ops.map((u) => forOf(u, id)?.mods ?? null), ops.map((u) => (who(u) ? mods[id] : null)));
    const u = ops.find(who);
    later(b, V(id).t + 0.1);
    assert.ok(ops.every((x) => !forOf(x, id)), 'over');
    for (const go of [again, jump]) {
      go(b, u);
      assert.deepEqual(forOf(u, id).mods, mods[id]);
      near(forOf(u, id).timeLeft, V(id).t, 'its whole time');
    }
    assert.ok(ops.every((x) => x === u || !forOf(x, id)), 'the others were not deployed');
    noErrors(b);
  }
  m.dispose();
});

test('皇族金胸针: RES the whole battle, and one hit a deployment', () => {
  const { m, ps } = atPrep();
  const { b, ops } = begun(m, ps, [BROOCH]);
  const bare = begun(m, ps, []).ops, [u, other] = ops;
  ops.forEach((x, i) => near(x.s.res, Math.min(100, bare[i].s.res + V(BROOCH).res), x.defId));
  const lost = () => { const hp = u.hp; b.dealDamage(null, u, HIT); return hp - u.hp; };
  for (const [how, go] of [['opening', () => {}], ['redeployed', () => again(b, u)], ['unused', () => again(b, u)], ['jump', () => jump(b, u)]]) {
    go();
    if (how === 'unused') continue; // … and deployed again: one hit still
    assert.equal(lost(), 0, how);
    assert.ok(lost() > 0, `${how}: used up`);
  }
  assert.equal(buffOf(u, BROOCH).mods.resFlat, V(BROOCH).res);
  assert.equal(other.buffs.find((x) => x.key === `relic:${BROOCH}:hit`).shieldHits, V(BROOCH).hits);
  noErrors(b);
  m.dispose();
});

test('战术背心: a 屏障 as the battle starts, for its seconds, none at a redeployment', () => {
  const { m, ps } = atPrep();
  const { b, ops } = begun(m, ps, [VEST]), v = V(VEST), [u] = ops;
  for (const x of ops) { near(forOf(x, VEST).shield, x.s.maxHp * v.shield, x.defId); assert.ok(Math.abs(forOf(x, VEST).timeLeft - v.t) < 0.1, 'its time'); }
  again(b, u);
  assert.equal(forOf(u, VEST), null);
  later(b, v.t - 0.5);
  assert.ok(ops.slice(1).every((x) => forOf(x, VEST) && x.s.shield > 0));
  later(b, 0.6);
  assert.ok(ops.every((x) => !forOf(x, VEST) && !(x.s.shield > 0)), 'over');
  noErrors(b);
  m.dispose();
});

test('“断剑”: a shorter redeployment, less max HP', () => {
  const { m, ps } = atPrep();
  const { b, ops } = begun(m, ps, [SWORD]);
  const { b: b0, ops: bare } = begun(m, ps, []);
  ops.forEach((u, i) => {
    near(u.s.maxHp, bare[i].s.maxHp * (1 - V(SWORD).hp), u.defId);
    for (const [bt, x] of [[b, u], [b0, bare[i]]]) bt.kill(x, null);
    if (!u.alive && !bare[i].alive) near(u.respawnAt - b.time, (bare[i].respawnAt - b0.time) * (1 - V(SWORD).redeploy), u.defId);
  });
  assert.ok(ops.filter((u) => !u.alive).length >= 5);
  noErrors(b);
  m.dispose();
});

test('“见花”: a 屏障 a use of the skill, one at a time, for its seconds, physical and Arts damage alone', () => {
  const { m, ps } = atPrep();
  const { b, ops: [u, other] } = begun(m, ps, [FLOWER]);
  const use = () => b.emit('skillCast', { unit: u, skill: u.skill, reason: 'x' }), size = u.s.maxHp * V(FLOWER).shield;
  use();
  const had = forOf(other, FLOWER);
  near(forOf(u, FLOWER).shield, size, 'the first');
  const hp = u.hp;
  b.dealDamage(null, u, { ...HIT, type: 'arts' });
  assert.ok(u.hp === hp && forOf(u, FLOWER).shield < size);
  b.dealDamage(null, u, HIT);
  assert.ok(u.hp < hp, 'true damage goes through');
  use();
  near(forOf(u, FLOWER).shield, size, 'a whole one again');
  assert.equal(u.buffs.filter((x) => x.key === `relic:${FLOWER}:for`).length, 1);
  assert.equal(forOf(other, FLOWER), had);
  for (const h of [...b._hooks.skillCast]) b.off(h);
  later(b, V(FLOWER).t + 0.1);
  assert.equal(forOf(u, FLOWER), null);
  noErrors(b);
  m.dispose();
});

test('染血辞典: under its share of HP, or by the hit that would knock the operator out — once a battle each', () => {
  const { m, ps } = atPrep();
  const { b, ops } = begun(m, ps, [LEXICON]);
  // operators no kit of their own saves
  const { b: b0, ops: bare } = begun(m, ps, []);
  const plain = ops.filter((_, i) => { b0.dealDamage(null, bare[i], { ...HIT, amount: 1e7 }); return !bare[i].alive; });
  assert.ok(plain.length >= 3);
  const [u, v, w] = plain, deadly = { ...HIT, amount: 1e7 };
  u.hp = u.s.maxHp * (V(LEXICON).hp + 0.05);
  later(b, 0.2);
  assert.equal(buffOf(u, LEXICON), null, 'above it');
  u.hp = u.s.maxHp * (V(LEXICON).hp - 0.01);
  later(b, 0.2);
  near(buffOf(u, LEXICON).shield, u.s.maxHp * V(LEXICON).shield, 'under it');
  b.dealDamage(null, v, deadly);
  assert.ok(v.alive && v.hp === 1);
  near(buffOf(v, LEXICON).shield, v.s.maxHp * V(LEXICON).shield, 'the hit that would knock it out');
  for (const x of [u, v]) {
    b.dealDamage(null, x, deadly);
    assert.ok(!x.alive, 'once');
    assert.ok(b.redeploy(x));
    x.hp = 1;
    later(b, 0.2);
    assert.equal(buffOf(x, LEXICON), null, 'a battle');
  }
  // what something else saved does not use it up
  b.on('fatal', (ev) => { if (ev.unit === w) ev.prevented = true; }, { priority: 5, once: true });
  b.dealDamage(null, w, deadly);
  assert.ok(w.alive && !buffOf(w, LEXICON));
  later(b, 0.2);
  assert.ok(buffOf(w, LEXICON), 'its HP is under the share');
  noErrors(b);
  m.dispose();
});

// docs/rules/sim.md 「임계의 유물」 「지금 HP」: the timers of the relics' buffs run in the operator's own ticks (BuffContainer.Tick)
test('the seconds of 染血辞典, 种植者保单 and “永夜的窥视” run in the ticks of the operator itself, from its new deployment on', () => {
  const { m, ps } = atPrep();
  const NIGHT = 'rogue_3_relic_fight_6';
  // (two moments of the knock-out: a clock of the battle's or of the last deployment fits one at most)
  for (const [id, seconds, ratio, before] of [17, 18].flatMap((k) => [[LEXICON, 0.1, V(LEXICON).hp / 2, k], [POLICY, V(POLICY).t, 1, k], [NIGHT, 1, 1, k]])) {
    const { b, ops: [u] } = begun(m, ps, [id]);
    for (let i = 0; i < before; i++) { u.hp = u.s.maxHp; b.step(); }
    b.kill(u, null);
    // deployed in the tick's last phase, as the deployment pass does: that tick is none of its own
    const h = b.on('tick', () => { b.off(h); assert.ok(b.redeploy(u)); });
    b.step();
    let lost = 0, n = 0;
    b.on('damaged', ({ target, dmg }) => { if (target === u && dmg?.tags?.includes('relic:drain')) lost++; });
    while (!(id === NIGHT ? lost : buffOf(u, id)?.shield > 0)) { assert.ok(n++ < 300, id); u.hp = u.s.maxHp * ratio; b.step(); }
    assert.equal(n, Math.round(seconds * 30), `${id} (${before})`);
    noErrors(b);
  }
  m.dispose();
});

test('种植者保单: after its seconds without damage since the deployment or the last hit, a whole one each time', () => {
  const { m, ps } = atPrep();
  const { b, ops } = begun(m, ps, [POLICY]);
  const [u, other] = ops, { t } = V(POLICY), size = () => u.s.maxHp * V(POLICY).shield;
  assert.ok(!buffOf(u, POLICY));
  b.dealDamage(null, u, HIT);
  later(b, t - 0.2);
  assert.ok(!buffOf(u, POLICY) && buffOf(other, POLICY), 'the hit put it off');
  later(b, 0.3);
  near(buffOf(u, POLICY).shield, size(), 'whole');
  b.dealDamage(null, u, HIT);
  later(b, t - 0.2);
  near(buffOf(u, POLICY).shield, size() - HIT.amount, 'a hit the 屏障 took counts');
  b.loseHp(u, 1);
  later(b, 0.3);
  near(buffOf(u, POLICY).shield, size(), 'whole again; a loss of HP is no damage');
  // a dodged hit starts the seconds again
  b.dealDamage(null, u, HIT);
  later(b, t - 0.2);
  b.addBuff(u, { key: 'test:dodge', mods: { dodgePhys: 1 } });
  const hp = u.hp, left = buffOf(u, POLICY).shield;
  b.dealDamage(null, u, { amount: 50, type: 'phys' });
  assert.ok(u.hp === hp && buffOf(u, POLICY).shield === left, 'dodged');
  later(b, 0.4);
  assert.equal(buffOf(u, POLICY).shield, left);
  later(b, t);
  near(buffOf(u, POLICY).shield, size(), 'its seconds after the dodge');
  again(b, u);
  assert.equal(buffOf(u, POLICY), null);
  later(b, t + 0.1);
  near(buffOf(u, POLICY).shield, size(), 'redeployed');
  noErrors(b);
  m.dispose();
});

test('the leaders\' field of two: the holder\'s own operators', () => {
  const { h, m } = atPrep({ mode: 'coop', humans: 2 });
  h.drive(() => m.phase === 'PREP' && m.round === m.gd.bossRound);
  const [a, b] = m.alivePlayers();
  hold(a, GAG, WOOD, SHELTER, SPECIAL, SWORD); hold(b);
  h.drive(() => m.phase === 'FINAL_ASSAULT');
  const bt = battleOf(m.fields[0].spec);
  let on = false;
  bt.on('battleStart', () => { on = true; }, { priority: -1000 });
  while (!on) bt.step();
  const carries = (u) => u.buffs.some((x) => String(x.key).startsWith('relic:'));
  assert.ok(opsOf(bt, a).length && opsOf(bt, a).every((u) => buffOf(u, GAG) && buffOf(u, 'own') && forOf(u, SPECIAL) && buffOf(u, melee(u) ? WOOD : SHELTER)));
  assert.ok(opsOf(bt, b).length && !opsOf(bt, b).some(carries));
  noErrors(bt);
  m.dispose();
});

test('液体化肥: HP lost past the 屏障 and never the last point, a 屏障 that adds up to its cap; once an attack or a skill', () => {
  const { m, ps } = atPrep();
  const { b, ops } = begun(m, ps, [FERTILIZER]);
  const v = V(FERTILIZER), [u, other] = ops, shield = (x = u) => buffOf(x, FERTILIZER)?.shield ?? 0, others = shield(other);
  const attack = (o = {}) => b.emit('attack', { attacker: u, targets: [], isSkill: false, spell: 0, ...o });
  b.removeBuff(u, `relic:${FERTILIZER}`);
  u.hp = u.s.maxHp;
  let hurt = 0;
  b.on('hit', ({ target }) => { if (target === u) hurt++; });
  attack();
  assert.deepEqual([u.s.maxHp - u.hp, shield()], [v.lose, v.shield]);
  attack({ spell: 1 });
  assert.equal(shield(), v.shield, 'a later spell of the same attack');
  b.emit('skillCast', { unit: u, skill: u.skill, reason: 'x' });
  assert.deepEqual([u.s.maxHp - u.hp, shield()], [2 * v.lose, 2 * v.shield], 'a skill; the loss passes the 屏障');
  u.atkCastSkill = true;
  attack();
  u.atkCastSkill = false;
  assert.equal(shield(), 2 * v.shield, 'the attack the skill goes out as: counted as the skill');
  assert.equal(hurt, 0, 'no hit');
  for (const type of ['true', 'phys', 'arts']) {
    const hp = u.hp, had = shield();
    b.dealDamage(u, u, { amount: 20, type, noCalc: true, canDodge: false });
    assert.equal(u.hp, hp, type);
    assert.ok(shield() < had || type !== 'true', type);
  }
  for (let i = 0; i < Math.ceil(u.s.maxHp / v.shield) + 2; i++) attack();
  near(shield(), u.s.maxHp * v.cap, 'its most');
  u.hp = v.lose / 2;
  attack();
  attack();
  assert.ok(u.alive && u.hp === 1, 'the last point stays');
  b.dealDamage(null, u, { ...HIT, amount: shield() });
  assert.ok(u.alive && u.hp === 1);
  attack();
  assert.equal(shield(), v.shield, 'spent: from none again');
  assert.equal(shield(other), others, 'the others did not attack');
  again(b, u);
  assert.equal(shield(), 0, 'deployed again');
  attack();
  b.rejoinGlobalBuffs(u);
  assert.equal(shield(), 0, 'its global buffs anew');
  noErrors(b);
  m.dispose();
});

test('液体化肥 in a whole battle: each attack of an operator that is not its skill\'s cast, and each cast, sets it off', () => {
  const { m, ps } = atPrep();
  hold(ps, FERTILIZER);
  const b = battleOf(normalSpec(m, ps)), v = V(FERTILIZER), key = `relic:${FERTILIZER}`;
  let grown = 0;
  const add = b.addBuff;
  b.addBuff = function (u, x) { if (x.key === key) { grown++; assert.ok(u.kind === 'op' && x.shield >= Math.min(v.shield, u.s.maxHp) && x.shield <= u.s.maxHp * v.cap + 1e-6); } return add.call(this, u, x); };
  let abilities = 0;
  const mine = (u) => u.kind === 'op' && u.ownerId === ps.playerId && u.alive && u.deployed;
  b.on('attack', ({ attacker: u, spell }) => { if (mine(u) && !(spell > 0) && !u.atkCastSkill) abilities++; }, { priority: 1 });
  b.on('skillCast', ({ unit }) => { if (mine(unit)) abilities++; }, { priority: 1 });
  while (!b.finished && b.time < 60) b.step();
  assert.ok(grown > 20, `${grown}`);
  assert.equal(grown, abilities);
  noErrors(b);
  m.dispose();
});
