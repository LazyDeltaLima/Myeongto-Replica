// test/match/ascension-cards.test.js — what the 编成 and 来袭 cards of a 飞升 match do to a player's own waves (feat;
// server/match/waves.js cardWave, match/combat.js waveFor; docs/rules/sim.md 「승천 세 회차의 카드」): every rule over many
// drawn waves, a card's units beside a bounty's, and the real match — the preview and the battle of the holder only, in the
// card's own rounds only, never on a leader round.
// A card is put into ps.enemyCards here: the tests rely on what a player holds, not on what it was offered.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_CARDS, enemyCard } from '../../shared/ascensionCards.js';
import { buildNormalWave, cardWave, isFlyKey, replacedCount, setupMatchWaves, withBounties } from '../../server/match/waves.js';
import { GameData } from '../../server/match/gamedata.js';
import { createRng, deriveSeed } from '../../server/sim/rng.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';
import { DATA, makeMatch } from './harness.js';

const ASC = { mode: 'solo', difficulty: 'ABYSS', ruleset: 'ascension', ascension: 1 };
const gd = new GameData(DATA, 'mode_single_abyss');
/** The enemies of the 来袭 cards, all walkers; FLIER: the rule for one that flies. */
const RAIDERS = [...new Set(ENEMY_CARDS.flatMap((c) => (c.rule.kind === 'raid' ? [c.rule.enemy] : [])))], FLIER = 'enemy_1042_frostd';
const [UBBA, SENTINEL, HERALD] = ['enemy_10196_ubba', 'enemy_1073_dscout', 'enemy_1080_sotidp'];
const total = (spawns) => spawns.reduce((n, s) => n + s.count, 0);
/** Every normal wave of `seeds` drawn matches in rounds 4–13. */
function* waves(seeds) {
  for (let seed = 1; seed <= seeds; seed++) {
    const { factions } = setupMatchWaves(gd, createRng(deriveSeed(seed, 'setup')));
    for (let r = 4; r <= 13; r++) yield { r, wave: buildNormalWave(gd, createRng(seed), factions, r), at: `seed ${seed} R${r}` };
  }
}
const act = (wave, s) => wave.actions.find((a) => a.index === s.actionIndex);
const cls = (wave, s) => gd.factions.generation.placeholders[act(wave, s).tplKey]?.cls;

/** Run `check(wave, changed, at)` on every drawn wave; the shared wave is never edited, and the parts of a changed wave agree. */
function sweep(rule, check) {
  let n = 0;
  for (const { wave, at } of waves(60)) {
    const before = structuredClone(wave);
    const out = cardWave(gd, wave, rule);
    assert.deepEqual(wave, before, `${at}: the shared wave is not edited`);
    assert.equal(out.spawns.length, wave.spawns.length);
    out.spawns.forEach((s, i) => {
      const was = wave.spawns[i], a = act(out, s);
      assert.ok(a.key === s.enemyKey && a.count === s.count, `${at}: the action of a spawn says the same`);
      assert.ok(s.time === was.time && s.routeIndex === was.routeIndex, `${at}: the action keeps its start and route`);
      assert.equal(isFlyKey(gd, s.enemyKey), isFlyKey(gd, was.enemyKey), `${at}: the motion stays`);
      assert.ok(s.count >= 1 && (s.count - 1) * s.interval <= Math.max(a.window, 0) + 1e-9, `${at}: the units fit the window`);
      assert.equal(s.preview.elite, gd.enemy(s.enemyKey).rank !== 'NORMAL', `${at}: the preview is the new enemy's`);
      if (s.enemyKey !== was.enemyKey || s.count !== was.count) n++;
    });
    check(wave, out, at);
  }
  assert.ok(n > 100, `the rule changed ${n} actions`);
}

test('编成：增援: one unit more in every placeholder action, five at most', () => {
  sweep({ kind: 'count', add: 1 }, (wave, out, at) => out.spawns.forEach((s, i) => {
    const was = wave.spawns[i];
    assert.equal(s.enemyKey, was.enemyKey);
    assert.equal(s.count, cls(wave, s) && was.count < 5 ? was.count + 1 : was.count, at);
  }));
});

test('编成：精英 and 编成：升格: which actions change, into what, and how many units', () => {
  for (const [share, keep, chain] of [[0.5, true, false], [1, false, false], [1, false, true], [0.5, false, true]]) {
    sweep({ kind: 'elite', share, keep, chain }, (wave, out, at) => {
      let normals = 0;
      out.spawns.forEach((s, i) => {
        const was = wave.spawns[i], a = act(wave, was), c = cls(wave, was);
        const to = c === 'normal' ? (share === 1 || ++normals % 2 === 0 ? wave.pick.elite : null) : c === 'elite' && chain ? wave.pick.key : null;
        if (!to || isFlyKey(gd, to) !== isFlyKey(gd, was.enemyKey)) { assert.ok(s === was, `${at}: an action the card leaves`); return; }
        assert.equal(s.enemyKey, to, at);
        const n = replacedCount(gd, a.tplKey, a.tplCount, to);
        assert.equal(s.count, to === was.enemyKey ? was.count : keep ? Math.max(n, was.count) : n, at);
      });
    });
  }
});

test('来袭, swapped in: one normal action of the enemy\'s motion, the count by the formula; a wave without one stays', () => {
  let none = 0, some = 0;
  for (const enemy of RAIDERS) sweep({ kind: 'raid', mode: 'swap', enemy, count: 1 }, (wave, out, at) => {
    const own = wave.spawns.filter((s) => cls(wave, s) === 'normal' && !isFlyKey(gd, s.enemyKey));
    const changed = out.spawns.filter((s, i) => s !== wave.spawns[i]);
    assert.equal(changed.length, own.length ? 1 : 0, at);
    if (!own.length) { none++; return; }
    some++;
    const a = act(wave, changed[0]);
    assert.ok(changed[0].enemyKey === enemy && changed[0].count === replacedCount(gd, a.tplKey, a.tplCount, enemy), at);
  });
  assert.ok(none > 0 && some > 0, `waves without a ground action ${none}, with one ${some}`);
});

test('来袭, added: the units stand among their host action\'s like a bounty\'s, but are no bounty; a real bounty fits beside them', () => {
  const bounty = { id: 'b1', card: { enemyKey: 'enemy_1045_hammer', count: 1, coin: 3 } };
  for (const enemy of [...RAIDERS, FLIER]) for (const { r, wave, at } of waves(10)) {
    const out = cardWave(gd, wave, { kind: 'raid', mode: 'add', enemy, count: 2 });
    assert.ok(out.spawns === wave.spawns, 'the wave\'s own actions stay');
    const list = withBounties(gd, r, out, [], 'p_0');
    assert.equal(total(list), total(wave.spawns) + 2, at);
    const asBounty = withBounties(gd, r, wave, [{ id: 'x', card: { enemyKey: enemy, count: 2 } }], 'p_0');
    assert.deepEqual(list.map((s) => [s.time, s.enemyKey, s.count, s.routeIndex]), asBounty.map((s) => [s.time, s.enemyKey, s.count, s.routeIndex]), `${at}: a bounty's timing and route`);
    for (const s of list) assert.ok(s.tag === undefined && s.ownerPlayerId === undefined && !('bountyId' in s.mods) && !s.bounty, `${at}: a plain unit of the wave`);
    const both = withBounties(gd, r, out, [bounty], 'p_0');
    assert.equal(total(both), total(wave.spawns) + 3, at);
    assert.equal(both.filter((s) => s.tag === 'bounty').length, 1, at);
  }
});

test('来袭: the season\'s data has every card\'s enemy as an enemy a wave spawns, on the ground', () => {
  assert.deepEqual([...RAIDERS].sort(), [UBBA, SENTINEL, HERALD].sort());
  for (const k of RAIDERS) {
    const e = DATA.enemies[k];
    assert.ok(e, `${k}: not in data/enemies.json (tools/build-data.mjs collectEnemyKeys)`);
    assert.equal(e.tokenOnly, false, `${k}: a token (联防 would route it as one)`);
    assert.equal(isFlyKey(gd, k), false);
  }
});

/** The real battle of a player holding the card `id` in round `round`, stepped `each(battle)` until it returns true. */
function raidBattle(id, round, each) {
  const h = makeMatch({ seed: 7, ...ASC });
  h.start().toPrep(round);
  const ps = h.m.alivePlayers()[0];
  ps.personalChoice = null; ps.bounties = [];
  ps.enemyCards = [{ id, round }];
  const battle = createBattleFromSpec(buildBattleSpec({ ...h.m._normalOpts(ps), data: h.m.ds }), undefined, { recordEvents: false, quiet: true });
  let done = false;
  for (let i = 0; i < 30 * 200 && !battle.finished && !done; i++) { battle.step(); done = !!each(battle); }
  assert.ok(done, `${id}: the battle ended before what the test waits for`);
}
const alive = (b, key) => b.enemies.filter((e) => e.alive && (!key || e.defId === key));

test('来袭：搏命养家者: the enemies around one take ×0.75 physical and Arts damage in the holder\'s real battle', () => {
  raidBattle('asc1_3_breadwinner_add', 4, (b) => {
    const [u] = alive(b, UBBA), buff = u?.findBuff(`ab:ubba:${u.id}`);
    if (!buff) return false;
    assert.ok(buff.mods.physTakenMul === 0.75 && buff.mods.artsTakenMul === 0.75);
    return true;
  });
});

test('来袭：萨卡兹哨兵: a first hit it always outlives, then one alarm: ATK and DEF +30 % for every enemy there, for good, a later one without', () => {
  let hurtAt = 0, rung = 0, later = 0, e0 = null;
  const rang = [];
  raidBattle('asc1_3_sentinel_swap', 4, (b) => {
    const [u] = alive(b, SENTINEL);
    if (!hurtAt) {
      if (!u || alive(b).length < 2) return false;
      e0 = u;
      assert.equal(e0.mode ?? null, null);
      b.dealDamage(null, e0, { amount: 1e6, type: 'true' });
      assert.ok(e0.alive && e0.hp >= 1 && e0.hp < 2, `UNDEADABLE until the alarm: ${e0.hp}`);
      hurtAt = b.time;
      return false;
    }
    const key = `ab:dscout:${e0.id}`;
    const ringing = b.enemies.filter((e) => e.findBuff(key));
    if (!rung) {
      if (!ringing.length) { assert.ok(b.time - hurtAt < 1, 'the alarm rings within the watch period, the initial cooldown and an attack slot'); return false; }
      rung = b.time;
      assert.equal(e0.mode, 'Normal');
      assert.ok(!e0.s.flags.undying, 'it can be killed now');
      assert.deepEqual(ringing.map((e) => e.id).sort(), alive(b).map((e) => e.id).sort(), 'every enemy on the field, itself too');
      for (const e of ringing) assert.ok(e.findBuff(key).mods.atkPct === 0.3 && e.findBuff(key).mods.defPct === 0.3);
      rang.push(...ringing.map((e) => e.id));
      b.dealDamage(null, e0, { amount: 1e6, type: 'true' });
      assert.ok(!e0.alive);
      return false;
    }
    for (const e of alive(b)) {
      if (rang.includes(e.id)) assert.ok(e.findBuff(key), 'the buff outlives its giver');
      else { assert.ok(!e.findBuff(key), 'one that comes after the alarm has none'); later++; }
    }
    return later > 0 && b.time > rung + 2;
  });
});

test('来袭：游击队传令兵: every enemy, itself and each newcomer, has ATK +10 % and DEF +100 per 传令兵, until that one leaves', () => {
  let newcomer = false, gone = 0, first = null;
  raidBattle('asc1_2_herald_add', 4, (b) => {
    const hs = alive(b, HERALD);
    if (gone) { for (const e of alive(b)) assert.ok(!e.findBuff(`ab:sotidp:${gone}`), 'its buff went with it'); return true; }
    if (!hs.length) return false;
    first ??= new Set(alive(b).map((e) => e.id));
    for (const e of alive(b)) for (const h of hs) {
      const buff = e.findBuff(`ab:sotidp:${h.id}`);
      assert.ok(buff && buff.mods.atkPct === 0.1 && buff.mods.defFlat === 100, `${e.defId} at ${b.time}`);
      if (e.defId !== HERALD && !first.has(e.id)) newcomer = true;
    }
    if (!newcomer) return false;
    assert.equal(hs[0].s.def, hs[0].base.def + 100 * hs.length, 'its own DEF');
    gone = hs[0].id;
    b.dealDamage(null, hs[0], { amount: 1e7, type: 'true' });
    assert.ok(!hs[0].alive);
    return false;
  });
});

test('a 赋予 card and an enemy the data lacks leave the wave as it is', () => {
  const { wave } = waves(1).next().value;
  for (const c of ENEMY_CARDS.filter((x) => x.rule.kind === 'grant')) assert.ok(cardWave(gd, wave, c.rule) === wave);
  assert.ok(cardWave(gd, wave, { kind: 'raid', mode: 'swap', enemy: 'enemy_none', count: 1 }) === wave);
  assert.ok(cardWave(gd, wave, null) === wave);
});

test('co-op: each player\'s card changes that player\'s preview and battle alone, and the real battle spawns what the preview shows', () => {
  const h = makeMatch({ seed: 7, ...ASC, mode: 'coop', humans: 2 });
  h.start().toPrep(4);
  const [a, b] = h.m.alivePlayers();
  for (const p of [a, b]) { p.personalChoice = null; p.bounties = []; }
  const plain = h.m.nextEnemiesFor(a);
  assert.deepEqual(h.m.nextEnemiesFor(b), plain, 'no card: the same wave');
  a.enemyCards = [{ id: 'asc1_3_count', round: 4 }];
  b.enemyCards = [{ id: 'asc1_1_elite_all', round: 4 }];
  const wave = structuredClone(h.m.wave);
  const seen = new Set([JSON.stringify(plain)]);
  for (const p of [a, b]) {
    const preview = h.m.nextEnemiesFor(p);
    seen.add(JSON.stringify(preview));
    const opts = h.m._normalOpts(p);
    const tally = (list) => { const m = {}; for (const s of list) m[s.enemyKey] = (m[s.enemyKey] || 0) + s.count; return m; };
    assert.deepEqual(tally(opts.spawns), tally(preview), 'the battle is what the preview shows');
    assert.deepEqual(tally(h.m._normalOpts(p, { preview: true }).spawns), tally(preview), 'the rehearsal too');
    const battle = createBattleFromSpec(buildBattleSpec({ ...opts, data: h.m.ds }), undefined, { recordEvents: false, quiet: true });
    const spawned = {};
    battle.on('enemySpawn', (c) => { spawned[c.enemy.defId] = (spawned[c.enemy.defId] || 0) + 1; });
    for (let i = 0; i < 30 * 200 && !battle.finished; i++) battle.step();
    for (const [key, n] of Object.entries(tally(preview))) assert.ok((spawned[key] || 0) >= n, `${key}: ${spawned[key]} of ${n}`);
  }
  assert.equal(seen.size, 3, 'three different waves');
  assert.deepEqual(h.m.wave, wave, 'the shared wave is not edited');
});

test('solo: a card plays in the rounds of its pick, and never in a leader round', () => {
  const h = makeMatch({ seed: 7, ...ASC });
  h.start().toPrep(4);
  const ps = h.m.alivePlayers()[0];
  const card = enemyCard('asc1_3_count');
  const changed = (round) => {
    h.m.round = round;
    h.m.wave = buildNormalWave(h.m.gd, createRng(1), h.m.factions, round);
    return total(h.m.waveFor(ps).spawns) > total(h.m.wave.spawns);
  };
  ps.enemyCards = [{ id: card.id, round: 4 }];
  assert.deepEqual([3, 4, 5, 6, 7, 13].map(changed), [false, true, true, true, false, false]);
  ps.enemyCards.push({ id: 'asc3_3_count', round: 10 });
  assert.deepEqual([6, 7, 9, 10, 13].map(changed), [true, false, false, true, true]);
  const boss = (cards) => {
    ps.enemyCards = cards;
    h.m.round = h.m.gd.bossRound;
    h.m.wave = null;
    h.m.rngWaves = createRng(3);
    h.m.rngPairs = createRng(3);
    h.m._planBossWaves();
    return h.m.nextEnemiesFor(ps);
  };
  const plain = boss([]);
  assert.ok(plain.length > 0);
  assert.deepEqual(boss([{ id: 'asc3_3_count', round: 10 }]), plain);
  assert.equal(h.m.waveFor(ps), null);
});
