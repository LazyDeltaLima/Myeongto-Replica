// test/match/ascension-leader-cards.test.js — the enemy cards of a 临界 match in the leader rounds, 最终攻势 and 隐秘核心 (feat,
// maintainer decision 2026-12-26; docs/rules/sim.md 「리더 라운드의 카드」): the third pick's card on the escorts that cross its
// holder's half first (server/match/waves.js escortWave / escortGrants, shared/ascensionCards.js escortRule), never on the
// leader or its parts, and the leaders' HP by the grade of every card (leaderHpOf, server/match/finalAssault.js leaderHpMul).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_CARDS, LEADER_COUNT, LEADER_HP, enemyCard } from '../../shared/ascensionCards.js';
import { ascensionRelic } from '../../shared/ascensionRelics.js';
import { buildBossWave, escortGrants, escortWave, isFlyKey, setupMatchWaves } from '../../server/match/waves.js';
import { bossPoolHp } from '../../server/match/finalAssault.js';
import { GameData } from '../../server/match/gamedata.js';
import { fieldModel } from '../../server/match/bot.js';
import { createRng, deriveSeed } from '../../server/sim/rng.js';
import { createBattleFromSpec } from '../../server/sim/spec.js';
import { DATA, makeMatch } from './harness.js';

const ASC = { mode: 'solo', difficulty: 'ABYSS', ruleset: 'ascension', ascension: 1 };
const FROST = 'enemy_1042_frostd';
const LAST = ENEMY_CARDS.filter((c) => c.pick === 3);
const total = (spawns) => spawns.reduce((n, s) => n + s.count, 0);
/** The half a route crosses first: the column of its first point off the middle gate. */
const half = (r) => ([r.start, ...(r.checkpoints ?? []), r.end].find((p) => p[1] !== 10)[1] < 10 ? 'L' : 'R');
const isLeader = (s) => s.tag === 'boss' || s.tag === 'part';

/** Every leader wave of `seeds` drawn matches: every leader of its round, on a lone and on a pair field. */
function* leaderWaves(seeds) {
  for (const [solo, gd] of [[true, new GameData(DATA, 'mode_single_abyss')], [false, new GameData(DATA, 'mode_multi_abyss')]]) {
    for (let seed = 1; seed <= seeds; seed++) {
      const { factions } = setupMatchWaves(gd, createRng(deriveSeed(seed, 'setup')));
      for (const round of [gd.bossRound, gd.hiddenRound]) for (const bossId of Object.keys(gd.roundCfg(round).bossTemplates)) {
        yield { gd, solo, round, wave: buildBossWave(gd, createRng(seed), factions, round, { bossId, solo }), at: `seed ${seed} R${round} ${bossId} ${solo ? 'alone' : 'pair'}` };
      }
    }
  }
}

test('every card of the third pick changes the escorts of its holder\'s half, or plays what stands in for it, and never the leader', () => {
  /** @type {Record<string, number>} */
  const ran = {};
  /** How many escorts more a 增援 gave. @type {Set<number>} */
  const grown = new Set();
  const did = (what) => { ran[what] = (ran[what] || 0) + 1; };
  for (const { gd, solo, round, wave, at } of leaderWaves(25)) {
    const before = structuredClone(wave), { pick } = wave;
    const barred = pick.type === 'TIMES' || pick.elite === FROST;
    for (const card of LAST) for (const side of solo ? [null] : ['L', 'R']) {
      const why = `${at} ${card.id} ${side} (server/match/waves.js escortWave; docs/rules/sim.md 「리더 라운드의 카드」)`;
      const held = [{ card, side }], out = escortWave(gd, round, wave, held), { rule } = card;
      const mine = (s) => side === null || half(wave.routes[s.routeIndex]) === side;
      const more = out.spawns.slice(wave.spawns.length);
      wave.spawns.forEach((was, i) => { if (isLeader(was) || !mine(was)) assert.ok(out.spawns[i] === was, `${why}: spawn ${i} is not the holder's`); });
      const changed = out.spawns.some((s, i) => i < wave.spawns.length && s !== wave.spawns[i]);
      const adds = (enemy, n, what) => {
        assert.ok(!changed && total(more) === n && more.every((s) => s.enemyKey === enemy && !s.tag && s.preview.added === s.count), `${why}: ${n} ${enemy} more, got ${JSON.stringify(more)}`);
        for (const s of more) {
          const lane = wave.spawns.filter((x) => !isLeader(x)).some((x) => x.routeIndex === s.routeIndex) || wave.actions.some((a) => a.routeIndex === s.routeIndex && !a.valid);
          assert.ok(lane, `${why}: on an escort's route, not the leader's`);
          assert.equal(wave.routes[s.routeIndex].motion === 'FLY', isFlyKey(gd, enemy), why);
          if (!mine(s)) { assert.ok(isFlyKey(gd, enemy) && !wave.routes.some((r) => r.motion === 'FLY' && half(r) === side), `${why}: only a half without a route of its motion`); did('other half'); }
        }
        did(what);
      };
      if (rule.kind === 'count') grown.add(total(out.spawns) - total(wave.spawns));
      if (rule.kind === 'grant') {
        assert.ok(out === wave, why);
        const list = escortGrants(held, wave, wave.spawns);
        list.forEach((s, i) => { if (isLeader(s) || !mine(s)) assert.ok(s === wave.spawns[i] && !s.mods.grant, `${why}: not on ${s.enemyKey}`); });
        const n = list.filter((s) => s.mods.grant === card.id).length;
        if (rule.grant === 'delay' && barred) { assert.equal(n, 0, why); did('delay barred'); } else if (n) did(`grant ${rule.grant}`);
      } else if (rule.kind === 'elite' && !rule.chain) adds(pick.elite, 1, 'elite');
      else if (rule.kind === 'raid') adds(rule.enemy, rule.mode === 'swap' ? 1 : rule.count, rule.mode);
      else if (rule.kind === 'count' && changed) { assert.equal(more.length, 0, why); assert.ok(out.spawns.every((s, i) => s.enemyKey === wave.spawns[i].enemyKey), why); did('count'); }
      else if (rule.kind === 'count') adds(pick.elite, 1, 'count: an elite');
      else did(changed ? 'upgrade' : 'upgrade: nothing');
    }
    assert.deepEqual(wave, before, `${at}: the wave given is not edited`);
  }
  for (const what of ['elite', 'swap', 'add', 'count', 'count: an elite', 'upgrade', 'delay barred', ...['delay', 'dodge', 'stealth', 'revenge', 'bleed', 'defUp', 'refraction', 'regen'].map((g) => `grant ${g}`)]) assert.ok(ran[what] > 10, `${what} ran: ${JSON.stringify(ran)}`);
  assert.deepEqual([Math.min(...grown), Math.max(...grown)], [LEADER_COUNT.from, LEADER_COUNT.to], 'the 增援 card\'s text (ui/ascensionPicks.js withLeaderRounds) says how many: set LEADER_COUNT (docs/rules/sim.md 「리더 라운드의 카드」)');
  assert.ok((ran['upgrade: nothing'] || 0) < ran.upgrade / 10, JSON.stringify(ran));
});

/** A match at the prep of a leader round, its seats holding `cards` (one list of ids a seat). */
function leaderPrep(cards, { hidden = false, opts = {}, pick = null } = {}) {
  const h = makeMatch({ seed: 7, ...ASC, ...(cards.length > 1 ? { mode: 'coop', humans: cards.length } : {}), ...opts });
  h.start().toPrep(4);
  const m = h.m, players = m.alivePlayers();
  players.forEach((ps, i) => { ps.bounties = []; ps.relics = []; ps.enemyCards = cards[i].map((id) => ({ id, round: [4, 7, 10][enemyCard(id).pick - 1] })); });
  m.round = hidden ? m.gd.hiddenRound : m.gd.bossRound;
  m.wave = null;
  if (pick) m.factions.schedule.picks[m.round] = { ...m.factions.schedule.picks[m.round], ...pick };
  if (hidden) m.teamLp = 100;
  m._planBossWaves();
  return { h, m, players };
}
const pool = (m) => m.bossPool.maxHp;
const near = (a, b) => assert.ok(Math.abs(a - b) <= 1, `${a} != ${b}`);
/** A plain round 14: neither the 频次 type nor 寒霜. */
const PLAIN = { type: 'SPECIAL', key: 'enemy_1045_hammer_2', normal: 'enemy_1045_hammer', elite: 'enemy_1045_hammer', fly: false };

test('the leaders\' HP in a real match: each card by its grade, added up; in co-op the geometric mean of the players', () => {
  assert.deepEqual(LEADER_HP, { solo: { 1: 0, 2: 0.025, 3: 0.1 }, soloLast: { 1: 0, 2: 0, 3: 0.1 }, coop: { 1: 0, 2: 0.05, 3: 0.15 }, coopLast: { 1: 0, 2: 0, 3: 0.05 }, delay: { 1: 0, 2: 0.05, 3: 0.15 } }, 'maintainer decision 2026-12-26');
  const weak = ['asc1_1_bleed', 'asc2_1_bleed', 'asc3_1_bleed'], strong = ['asc1_3_sentinel_add', 'asc2_3_sentinel_add', 'asc3_3_count'], mid = ['asc1_2_upgrade', 'asc2_2_dodge_all', 'asc3_2_upgrade'];
  for (const hidden of [false, true]) {
    for (const [cards, mul] of [[weak, 1], [mid, 1.075], [strong, 1.4], [[weak[0], mid[1], strong[2]], 1.225], [[strong[0], strong[1], weak[2]], 1.2]]) {
      const { m } = leaderPrep([cards], { hidden, pick: PLAIN });
      m.startFinalAssault(hidden);
      near(pool(m), bossPoolHp(m.gd, hidden ? m.hiddenBossId : m.bossId, 1, mul));
    }
    const { m } = leaderPrep([strong, weak], { hidden, pick: PLAIN });
    m.startFinalAssault(hidden);
    near(pool(m), bossPoolHp(m.gd, hidden ? m.hiddenBossId : m.bossId, 2, Math.sqrt(1.5)));
  }
});

test('the prep of a leader round says what the cards make of the leaders\' HP, the very share the pool then has: relics are not in it, and it follows a player who leaves', () => {
  const strong = ['asc1_3_sentinel_add', 'asc2_3_sentinel_add', 'asc3_3_delay'], some = ['asc1_2_upgrade', 'asc2_1_bleed', 'asc3_3_count'], weak = ['asc1_1_bleed', 'asc2_1_bleed', 'asc3_1_bleed'];
  const say = (m) => { const v = m.publicView(); return [v.leaderHp, ...v.players.map((p) => p.leaderHp)].map((x) => x && Math.round(x * 1e6) / 1e6); };
  const mean = (...muls) => Math.round(muls.reduce((a, b) => a * b) ** (1 / muls.length) * 1e6) / 1e6;
  for (const hidden of [false, true]) {
    const bossOf = (m) => (hidden ? m.hiddenBossId : m.bossId);
    const fight = (m, n, more = 1) => { const { leaderHp } = m.publicView(); m.startFinalAssault(hidden); near(pool(m), bossPoolHp(m.gd, bossOf(m), n, leaderHp * more)); assert.deepEqual(say(m).filter((x) => x !== undefined), [], 'in the prep alone'); };
    for (const [cards, pick, mul] of [[weak, PLAIN, 1], [some, PLAIN, 1.225], [strong, PLAIN, 1.4], [strong, { ...PLAIN, type: 'TIMES' }, 1.55], [strong, { ...PLAIN, elite: FROST }, 1.55]]) {
      const { m, players } = leaderPrep([cards], { hidden, pick });
      assert.deepEqual(say(m), [mul, mul], `${cards} ${JSON.stringify(pick)}`);
      assert.equal(players[0].privateView().leaderHp, m.publicView().players[0].leaderHp);
      fight(m, 1);
    }
    const relic = 'rogue_1_relic_a08', { m, players } = leaderPrep([strong, some, weak], { hidden, pick: { ...PLAIN, type: 'TIMES' } });
    players[0].relics = [{ id: relic, round: 4 }];
    assert.deepEqual(say(m).slice(0, 4), [mean(1.65, 1.25, 1), 1.65, 1.25, 1], 'co-op: the geometric mean, the relic not in it');
    m._quit(players[1]);
    assert.deepEqual(say(m).slice(0, 4), [mean(1.65, 1), 1.65, undefined, 1], 'without the one who left');
    fight(m, 2, (1 - ascensionRelic(relic).values.hp) ** (1 / 2));
  }
  const { m } = leaderPrep([strong]);
  m.bossWaves = null;
  assert.deepEqual(say(m), [undefined, undefined], 'no leader round');
});

test('a 迟滞 of the third pick gives nothing where the leader round is of the 频次 type or its elite is 寒霜: the leaders have more HP instead, but for a weak one', () => {
  for (const pick of [{ type: 'TIMES' }, { elite: FROST }, null]) for (const [id, grade] of [['asc3_1_delay', 1], ['asc3_2_delay', 2], ['asc3_3_delay', 3]]) {
    const { m, players } = leaderPrep([['asc2_3_delay', id]], { pick: { ...PLAIN, ...pick } });
    const granted = m.nextEnemiesFor(players[0]).filter((e) => e.grant);
    assert.equal(granted.length > 0, !pick, `${id} ${JSON.stringify(pick)}`);
    m.startFinalAssault(false);
    near(pool(m), bossPoolHp(m.gd, m.bossId, 1, 1.1 + LEADER_HP.solo[grade] + LEADER_HP.soloLast[grade] + (pick ? LEADER_HP.delay[grade] : 0)));
  }
});

test('co-op: the escorts of a real boss field carry the card of the player whose half they cross first, as the preview shows, and each pair\'s plan is its own', () => {
  const { m, players } = leaderPrep([['asc3_2_revenge_every'], ['asc3_1_bleed'], ['asc3_3_breadwinner_add'], ['asc3_1_elite_half']], { pick: PLAIN, opts: { clientCombat: true } });
  const waves = m.bossWaves.map((w) => structuredClone(w));
  const seen = new Set(), previews = new Map(players.map((ps) => [ps.playerId, m.nextEnemiesFor(ps)]));
  for (const ps of players) seen.add(JSON.stringify(fieldModel(m, ps).routes));
  assert.ok(seen.size > 2, 'the AI\'s field model is the pair\'s own (bot.js fieldModel cache)');
  m.startFinalAssault(false);
  assert.equal(m.fields.length, 2);
  m.fields.forEach((f, i) => {
    const specs = f.spec.spawns;
    assert.ok(Array.isArray(specs) && specs.length, 'the field\'s spawn list');
    const { players: ids, wave } = waves[i];
    const cards = ids.map((id) => enemyCard(m.players.get(id).enemyCards[0].id));
    const tally = (list, key) => { const t = {}; for (const s of list) if (s.tag !== 'part') { const k = `${s.enemyKey} ${key(s) ?? '-'}`; t[k] = (t[k] || 0) + s.count; } return t; };
    for (const id of ids) assert.deepEqual(tally(previews.get(id), (e) => e.grant), tally(specs, (s) => s.mods?.grant), 'the battle is what the preview shows');
    for (const s of specs) {
      const card = cards[half(wave.routes[s.routeIndex]) === 'L' ? 0 : 1];
      if (isLeader(s)) assert.ok(!s.mods.grant, `${s.enemyKey}: the leader has no card`);
      else if (s.mods.grant) assert.equal(s.mods.grant, card.id);
      else if (card.rule.kind === 'grant' && card.rule.who === 'all') assert.fail(`${s.enemyKey}: without ${card.id}`);
    }
    for (const [k, card] of cards.entries()) if (card.rule.kind === 'raid') {
      const own = specs.filter((s) => s.enemyKey === card.rule.enemy);
      assert.ok(total(own) === 4 && own.every((s) => half(wave.routes[s.routeIndex]) === (k ? 'R' : 'L')));
    }
  });
});

test('闪避 and 隐匿 in a leader round: off while an escort dies by hits taken, and on a normal round as before', () => {
  const run = (kind, grant, check) => {
    const { m } = leaderPrep([[]], { pick: PLAIN, opts: { clientCombat: true } });
    m.startFinalAssault(false);
    const b = createBattleFromSpec({ ...m.fields[0].spec, kind }, m.ds, { recordEvents: false, quiet: true });
    b.step();
    const put = (key) => b.spawnEnemy(key, { pos: [3, 8], mods: { grant } });
    const vase = put('enemy_1202_msfzhi'), ember = put('enemy_1288_duskls_2');
    for (let i = 0; i < 3; i++) b.step();
    check(b, vase, ember);
  };
  const on = { asc3_1_dodge: (e) => e.s.dodgePhys > 0, asc3_1_stealth: (e) => !!e.s.flags.stealth };
  for (const [id, has] of Object.entries(on)) {
    run('boss', id, (b, vase, ember) => {
      assert.deepEqual([has(vase), has(ember)], [false, true], id);
      b.dealDamage(null, ember, { amount: 1e7, type: 'true' });
      for (let i = 0; i < 40; i++) b.step();
      assert.ok(ember.alive && ember.s.flags.hitCount && !ember.findBuff(id === 'asc3_1_dodge' ? 'card:dodge' : 'ab:stealth'), `${id}: the ember has none`);
    });
    run('normal', id, (b, vase) => assert.equal(has(vase), true, `${id}: a normal round`));
  }
});
