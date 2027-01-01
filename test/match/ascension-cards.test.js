// test/match/ascension-cards.test.js — what the enemy cards of a 临界 match do to a player's own waves (feat;
// server/match/waves.js cardWave / grantSpawns, match/combat.js waveFor, sim/content/enemies/grants.js; docs/rules/sim.md
// 「임계 세 회차의 카드」): every rule over many drawn waves, a card's units beside a bounty's, and the real match — the
// preview and the battle of the holder only, in the card's own rounds only (the leader rounds: ascension-leader-cards.test.js); a 赋予 card's effect
// on the enemies it is for, and still on them in 联防; the field model an AI-played seat plans on.
// A card is put into ps.enemyCards here: the tests rely on what a player holds, not on what it was offered.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASCENSION_PICKS, ENEMY_CARDS, KEEP_HP_CAP, ONE_KIND_COUNT, enemyCard, escortRule } from '../../shared/ascensionCards.js';
import { enemyCardPool } from '../../server/match/match/ascension.js';
import { fieldModel } from '../../server/match/bot.js';
import { bountySpawns, buildNormalWave, cardWave, grantSpawns, isFlyKey, replacedCount, setupMatchWaves, withBounties } from '../../server/match/waves.js';
import { GameData } from '../../server/match/gamedata.js';
import { createRng, deriveSeed } from '../../server/sim/rng.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';
import { enemyStealthed } from '../../server/sim/targeting.js';
import { DataSource } from '../../server/sim/simdata.js';
import { DATA, makeMatch, give, chessOfTier, legalTileFor } from './harness.js';

const ASC = { mode: 'solo', difficulty: 'ABYSS', ruleset: 'ascension', ascension: 1 };
const gd = new GameData(DATA, 'mode_single_abyss'), coopGd = new GameData(DATA, 'mode_multi_abyss');
/** The enemies of the 来袭 cards, all walkers; FLIER: the rule for one that flies. */
const RAIDERS = [...new Set(ENEMY_CARDS.flatMap((c) => (c.rule.kind === 'raid' ? [c.rule.enemy] : [])))], FLIER = 'enemy_1042_frostd';
const [UBBA, SENTINEL, HERALD] = ['enemy_10196_ubba', 'enemy_1073_dscout', 'enemy_1080_sotidp'];
const total = (spawns) => spawns.reduce((n, s) => n + s.count, 0);
/** Every normal wave of `seeds` drawn matches (`of`: solo ones, or co-op's game data) in rounds 4–13. */
function* waves(seeds, of = gd) {
  for (let seed = 1; seed <= seeds; seed++) {
    const { factions } = setupMatchWaves(of, createRng(deriveSeed(seed, 'setup')));
    for (let r = 4; r <= 13; r++) yield { r, factions, wave: buildNormalWave(of, createRng(seed), factions, r), at: `seed ${seed} R${r}` };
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
      assert.equal(s.time, was.time, `${at}: the action keeps its start`);
      assert.equal(a.routeIndex, s.routeIndex);
      // only a 来袭 card changes the motion, and the route with it (its own test)
      if (rule.kind !== 'raid') assert.ok(s.routeIndex === was.routeIndex && isFlyKey(gd, s.enemyKey) === isFlyKey(gd, was.enemyKey), `${at}: the action keeps its route and motion`);
      assert.ok(s.count >= 1 && (s.count - 1) * s.interval <= Math.max(a.window, 0) + 1e-9, `${at}: the units fit the window`);
      assert.equal(s.preview.elite, gd.enemy(s.enemyKey).rank !== 'NORMAL', `${at}: the preview is the new enemy's`);
      if (s.enemyKey !== was.enemyKey || s.count !== was.count) n++;
    });
    check(wave, out, at);
  }
  assert.ok(n > 100, `the rule changed ${n} actions`);
}

test('编成：增援: one unit more in the card\'s share of the placeholder actions below five', () => {
  // which such actions grow, in the wave's order, over and over
  const grows = { 1: [1], 0.75: [0, 1, 1, 1], [2 / 3]: [0, 1, 1], 0.5: [0, 1] };
  assert.deepEqual(['asc1_2_count', 'asc1_2_count_coop', 'asc3_3_count'].map((id) => enemyCard(id).rule.share), [0.75, 2 / 3, 1], 'maintainer decisions 2026-12-26, 2026-12-29, 2026-12-30');
  // the card of the third pick gives half in a 频次 round
  const third = enemyCard('asc3_3_count').rule;
  assert.equal(third.inType.TIMES.share, 0.5);
  let byHits = 0;
  for (const rule of [1, 0.75, 2 / 3, 0.5, third].map((r) => (typeof r === 'number' ? { kind: 'count', add: 1, share: r } : r))) sweep(rule, (wave, out, at) => {
    const hits = !!rule.inType && wave.pick?.type === 'TIMES', share = hits ? 0.5 : rule.share;
    if (hits) byHits++;
    let open = 0;
    out.spawns.forEach((s, i) => {
      const was = wave.spawns[i];
      assert.equal(s.enemyKey, was.enemyKey);
      assert.equal(s.count, cls(wave, s) && was.count < 5 ? was.count + grows[share][open++ % grows[share].length] : was.count, `${at} share ${share}`);
    });
  });
  assert.ok(byHits > 50, `频次 rounds ${byHits}`);
});

test('编成：增援: the card says how many enemies a round of its pick gains', () => {
  const cards = ENEMY_CARDS.filter((c) => c.rule.kind === 'count');
  assert.ok(cards.length > 0);
  /** The waves of the matches of the card's room (a card of both: solo ones) that may offer it, in its own rounds. @param {typeof cards[number]} c */
  function* wavesOf(c) {
    const { round, to } = ASCENSION_PICKS[c.pick - 1], solo = c.room !== 'coop', of = solo ? gd : coopGd;
    for (const { r, wave, factions } of waves(300, of)) {
      if (r >= round && r <= to && enemyCardPool(c.pick, { solo, types: factions, ...factions.schedule }).includes(c)) yield { wave, n: total(cardWave(of, wave, c.rule).spawns) - total(wave.spawns) };
    }
  }
  // the fewest and the most any round gains, a type's rounds included
  for (const c of cards) {
    let least = Infinity, most = 0;
    for (const { n } of wavesOf(c)) { least = Math.min(least, n); most = Math.max(most, n); }
    assert.deepEqual([c.rule.least, c.rule.most], [least, most], `${c.id}: set \`least\` and \`most\` of shared/ascensionCards.js reinforce (docs/rules/ui.md 「임계 고르기 화면」)`);
  }
  // a type with a share of its own has its own range in the text
  for (const [c, only] of cards.flatMap((c) => [null, ...Object.keys(c.rule.inType ?? {})].map((type) => /** @type {const} */ ([c, type])))) {
    const { round, to } = ASCENSION_PICKS[c.pick - 1], says = only ? c.rule.inType[only] : c.rule;
    /** @type {number[]} rounds by the units they gained */
    const gains = [];
    for (const { wave, n } of wavesOf(c)) if (only ? wave.pick?.type === only : !c.rule.inType?.[wave.pick?.type]) gains[n] = (gains[n] || 0) + 1;
    const rounds = gains.reduce((a, n) => a + n, 0);
    assert.ok(rounds > 100);
    // the narrowest range of gains that holds three quarters of the rounds (of equally narrow ones, the fullest)
    let best = { from: 0, to: gains.length - 1, held: rounds };
    for (let lo = 0; lo < gains.length; lo++) {
      for (let hi = lo, held = 0; hi < gains.length; hi++) {
        held += gains[hi] || 0;
        if (held * 4 < rounds * 3) continue;
        if (hi - lo < best.to - best.from || (hi - lo === best.to - best.from && held > best.held)) best = { from: lo, to: hi, held };
        break;
      }
    }
    assert.ok(says.from === best.from && says.to === best.to, `${c.id}${only ? ` in ${only}` : ''}: the card's text (ui/ascensionPicks.js enemyCardText) says ${says.from}~${says.to} more enemies a round, `
      + `three quarters of the waves of rounds ${round}–${to} gain ${best.from}~${best.to}: set \`from\` and \`to\` of shared/ascensionCards.js reinforce to it (docs/rules/ui.md 「임계 고르기 화면」)`);
  }
});

test('编成：精英 and 编成：升格: which actions change, into what, and how many units', () => {
  /** @type {Record<string, number>} changed actions by the round's type */
  const changed = {};
  /** which normal actions change, in the wave's order, over and over: by the share */
  const takes = { 0: [0], 0.25: [0, 0, 0, 1], 0.5: [0, 1] };
  const hpOf = (w) => w.spawns.reduce((n, s) => n + (s.tag ? 0 : gd.enemy(s.enemyKey).stats.maxHp * s.count), 0);
  const CLOUD = 'enemy_9009_acfort', lighter = { elite: [CLOUD], elite_half: [], upgrade: [CLOUD, 'enemy_1439_dslntf', 'enemy_1112_emppnt'] };
  /** rounds of a 特训敌人 with its own rule (`at`), and rounds over the cap of a card that keeps the units */
  const own = new Set();
  let capped = 0;
  for (const card of ENEMY_CARDS.filter((c) => c.rule.kind === 'elite')) {
    const { share: cardShare, keep: keepUnits, chain, at: atEnemy } = card.rule, key = card.id.replace(/^asc\d_\d_/, '');
    assert.equal(cardShare, 0.5, `${card.id}: half of the normal actions (maintainer decision 2027-01-01)`);
    const light = card.id === 'asc3_1_elite_half' ? [CLOUD] : lighter[key];
    assert.deepEqual(Object.keys(atEnemy ?? {}), light, `${card.id}: the rounds of these enemies play a quarter`);
    sweep(card.rule, (wave, out, at) => {
      const quarter = light.includes(wave.pick?.key);
      // a round of the 折射 / 元素 type plays less (maintainer decision 2026-12-25; docs/rules/sim.md 「임계 세 회차의 카드」)
      const type = wave.pick?.type, refracted = type === 'REFLECTION';
      const share = quarter ? 0.25 : refracted && chain ? 0 : cardShare;
      let keep = keepUnits && !refracted && type !== 'ELEMENT';
      let normals = 0;
      // nothing to replace: a card without the chain adds units there (its own test)
      if (!chain && wave.pick?.normal === wave.pick?.elite) return;
      if (quarter) own.add(`${key} ${wave.pick.key}`);
      if (keep) {
        // with the units kept the wave may not pass the cap (KEEP_HP_CAP): then the count formula
        let i = 0;
        const kept = wave.spawns.map((s) => {
          const change = cls(wave, s) === 'normal' && takes[share][i++ % takes[share].length] && isFlyKey(gd, wave.pick.elite) === isFlyKey(gd, s.enemyKey);
          return change ? { ...s, enemyKey: wave.pick.elite, count: Math.max(s.count, replacedCount(gd, act(wave, s).tplKey, act(wave, s).tplCount, wave.pick.elite)) } : s;
        });
        if (hpOf({ spawns: kept }) > KEEP_HP_CAP * hpOf(wave)) { keep = false; capped++; }
      }
      out.spawns.forEach((s, i) => {
        const was = wave.spawns[i], a = act(wave, was), c = cls(wave, was);
        const to = c === 'normal' ? (takes[share][normals++ % takes[share].length] ? wave.pick.elite : null) : c === 'elite' && chain && !quarter ? wave.pick.key : null;
        if (!to || isFlyKey(gd, to) !== isFlyKey(gd, was.enemyKey)) { assert.ok(s === was, `${at}: an action the card leaves`); return; }
        assert.equal(s.enemyKey, to, at);
        const n = replacedCount(gd, a.tplKey, a.tplCount, to);
        assert.equal(s.count, to === was.enemyKey ? was.count : keep ? Math.max(n, was.count) : n, at);
        if (s !== was) changed[type] = (changed[type] || 0) + 1;
      });
    });
  }
  assert.ok(changed.REFLECTION > 100 && changed.ELEMENT > 100, `the rounds of both types ran: ${JSON.stringify(changed)}`);
  assert.deepEqual([...own].sort(), ['elite enemy_9009_acfort', 'elite_half enemy_9009_acfort', ...lighter.upgrade.map((k) => `upgrade ${k}`)].sort(), 'a round of every enemy with its own rule ran');
  assert.ok(capped > 20, `rounds over KEEP_HP_CAP ran: ${capped}`);
  // the escorts of a leader round are no normal actions: 升格 changes them there whatever the 特训敌人
  for (const key of lighter.upgrade) assert.equal(escortRule(enemyCard('asc3_2_upgrade'), { key, type: 'FLY', elite: null }).at, undefined);
});

test('编成：精英 in a round whose normal and elite enemies are one: every second normal action below five gets a unit', () => {
  const cards = ENEMY_CARDS.filter((c) => c.rule.kind === 'elite' && !c.rule.chain);
  assert.equal(cards.length, 5, 'both 精英 cards of picks 1 and 2, the one of pick 3');
  /** @type {Record<string, number>} rounds seen by the 特训敌人 */
  const seen = {};
  const gains = new Set();
  for (const { r, wave, at } of waves(300)) {
    if (!wave.pick || wave.pick.normal !== wave.pick.elite) continue;
    const before = structuredClone(wave);
    for (const c of cards.filter((x) => r >= ASCENSION_PICKS[x.pick - 1].round && r <= ASCENSION_PICKS[x.pick - 1].to)) {
      const out = cardWave(gd, wave, c.rule);
      let open = 0;
      out.spawns.forEach((s, i) => {
        const was = wave.spawns[i], more = cls(wave, was) === 'normal' && was.count < 5 && open++ % 2 === 1;
        assert.ok(s.enemyKey === was.enemyKey && s.count === was.count + (more ? 1 : 0), `${at} ${c.id}: action ${i}`);
        if (more) assert.equal(s.preview.added, 1, `${at} ${c.id}: the preview says the unit is added`);
      });
      const n = total(out.spawns) - total(wave.spawns);
      assert.ok(n > 0, `${at} ${c.id}: the card changes nothing in a round of ${wave.pick.key}, whose normal and elite enemies are one (waves.js cardWave, ONE_KIND_COUNT; docs/rules/sim.md 「임계 세 회차의 카드」)`);
      gains.add(n);
      seen[wave.pick.key] = (seen[wave.pick.key] || 0) + 1;
    }
    assert.deepEqual(wave, before, `${at}: the shared wave is not edited`);
  }
  assert.equal(Object.keys(seen).length, 5, `the five 特训敌人 with one companion were seen: ${JSON.stringify(seen)}`);
  assert.deepEqual([Math.min(...gains), Math.max(...gains)], [ONE_KIND_COUNT.from, ONE_KIND_COUNT.to], 'the card\'s text (ui/ascensionPicks.js enemyCardText) says how many: set `from` and `to` of ONE_KIND_COUNT');
});

test('来袭, swapped in: one normal action, the count by the formula — of the enemy\'s motion, and in a round of flyers one of theirs, on the route a walking bounty takes', () => {
  let flyers = 0, ground = 0;
  for (const enemy of RAIDERS) sweep({ kind: 'raid', mode: 'swap', enemy, count: 1 }, (wave, out, at) => {
    const i = out.spawns.findIndex((s, k) => s !== wave.spawns[k]), s = out.spawns[i], was = wave.spawns[i];
    assert.equal(out.spawns.filter((x, k) => x !== wave.spawns[k]).length, 1, `${at}: the card plays in every round (docs/rules/sim.md 「임계 세 회차의 카드」)`);
    const a = act(wave, was);
    assert.equal(cls(wave, was), 'normal', at);
    assert.ok(s.enemyKey === enemy && s.count === replacedCount(gd, a.tplKey, a.tplCount, enemy), at);
    const normals = wave.spawns.filter((x) => act(wave, x) && cls(wave, x) === 'normal'), walkers = normals.filter((x) => !isFlyKey(gd, x.enemyKey));
    const times = (walkers.length ? walkers : normals).map((x) => x.time).sort((p, q) => p - q);
    assert.equal(s.time, times[Math.floor(times.length / 2)], `${at}: the middle one in time, not in the template's list (server/match/waves.js cardWave; docs/rules/sim.md 「임계 세 회차의 카드」)`);
    if (!isFlyKey(gd, was.enemyKey)) { ground++; assert.equal(s.routeIndex, was.routeIndex, at); return; }
    flyers++;
    assert.ok(wave.spawns.every((x) => isFlyKey(gd, x.enemyKey)), `${at}: a walker takes a flyer's place only in a round without walkers`);
    const [bounty] = bountySpawns(gd, 4, wave, [{ id: 'x', card: { enemyKey: enemy, count: 1 } }], 'p_0');
    assert.equal(s.routeIndex, bounty.routeIndex, at);
    assert.ok(!['FLY', 'E_NUM'].includes(wave.routes[s.routeIndex].motion), `${at}: a ground route`);
    assert.ok(s.preview.swapped && !s.preview.fly && s.preview.gate === bounty.preview.gate, `${at}: the preview stands at that route's gate`);
  });
  assert.ok(flyers > 50 && ground > 50, `rounds of flyers ${flyers}, of walkers ${ground}`);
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

test('来袭, added at more than one time: each part joins the action that far through the wave in time, the last ones the last action', () => {
  const cards = ENEMY_CARDS.filter((c) => c.rule.kind === 'raid' && c.rule.spots);
  assert.deepEqual(cards.map((c) => [c.id, c.rule.enemy, c.rule.count, c.rule.spots]),
    [['asc1_3_breadwinner_add', 'enemy_10196_ubba', 2, [[0.5, 1], [1, 1]]], ['asc1_3_sentinel_add', SENTINEL, 6, [[0.5, 3], [1, 3]]], ['asc1_3_sentinel_add_coop', SENTINEL, 5, [[0.5, 2], [1, 3]]],
      ['asc2_2_breadwinner_add_coop', UBBA, 1, [[0.5, 1]]], ['asc2_3_breadwinner_add_coop', UBBA, 2, [[0.5, 1], [1, 1]]],
      ['asc2_3_sentinel_add', SENTINEL, 8, [[0.5, 4], [1, 4]]], ['asc2_3_sentinel_add_coop', SENTINEL, 6, [[0.5, 3], [1, 3]]]], 'maintainer decisions 2026-12-29, 2026-12-30');
  let ground = 0, flyers = 0;
  for (const { rule } of cards) for (const { r, wave, at } of waves(60)) {
    const before = structuredClone(wave);
    const list = withBounties(gd, r, cardWave(gd, wave, rule), [], 'p_0'), mine = list.filter((s) => s.enemyKey === rule.enemy);
    assert.deepEqual(wave, before, `${at}: the shared wave is not edited`);
    assert.ok(total(mine) === rule.count && total(list) === total(wave.spawns) + rule.count, at);
    const slots = wave.spawns.filter((s) => cls(wave, s)).sort((a, b) => a.time - b.time), walkers = slots.filter((s) => !isFlyKey(gd, s.enemyKey));
    const own = walkers.length ? walkers : slots;
    if (walkers.length) ground++; else flyers++;
    const why = `${at} (server/match/waves.js cardWave; docs/rules/sim.md 「임계 세 회차의 카드」)`;
    for (const [i, [, units]] of rule.spots.entries()) {
      const slot = own[i ? own.length - 1 : Math.floor(own.length / 2)], part = mine.filter((s) => s.actionIndex === slot.actionIndex), { window } = act(wave, slot);
      assert.equal(total(part), units, `${why}: ${i ? 'the last' : 'the middle'} action`);
      for (const s of part) {
        assert.ok(s.time >= slot.time && s.time <= slot.time + window, why);
        if (walkers.length) assert.equal(s.routeIndex, slot.routeIndex, why);
        else assert.notEqual(wave.routes[s.routeIndex].motion, 'FLY', `${why}: a walker keeps to the ground`);
      }
    }
  }
  assert.ok(ground > 50 && flyers > 20, `rounds of walkers ${ground}, of flyers ${flyers}`);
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
function cardBattle(id, round, each, { unit = false } = {}) {
  const h = makeMatch({ seed: 7, ...ASC });
  // (an empty board loses round 4: a later round is set by hand)
  h.start().toPrep(Math.min(round, 4));
  if (h.m.round !== round) { h.m.round = round; h.m.wave = buildNormalWave(h.m.gd, createRng(1), h.m.factions, round); }
  const ps = h.m.alivePlayers()[0];
  ps.bounties = []; ps.relics = [];
  ps.enemyCards = [{ id, round }];
  if (unit) {
    const chess = chessOfTier(1, (c) => c.position === 'MELEE').find((x) => h.m.pool.has(x));
    assert.ok(give(h.m, ps, chess, 'board', legalTileFor(h.m, ps, chess)));
  }
  const battle = createBattleFromSpec(buildBattleSpec({ ...h.m._normalOpts(ps), data: h.m.ds }), undefined, { recordEvents: false, quiet: true });
  let done = false;
  for (let i = 0; i < 30 * 200 && !battle.finished && !done; i++) { battle.step(); done = !!each(battle); }
  assert.ok(done, `${id}: the battle ended before what the test waits for`);
}
const alive = (b, key) => b.enemies.filter((e) => e.alive && (!key || e.defId === key));

test('来袭：搏命养家者: the enemies around one take ×0.75 physical and Arts damage in the holder\'s real battle', () => {
  cardBattle('asc1_3_breadwinner_add', 4, (b) => {
    const [u] = alive(b, UBBA), buff = u?.findBuff(`ab:ubba:${u.id}`);
    if (!buff) return false;
    assert.ok(buff.mods.physTakenMul === 0.75 && buff.mods.artsTakenMul === 0.75);
    return true;
  });
});

test('来袭：萨卡兹哨兵: a first hit it always outlives, then one alarm: ATK and DEF +30 % for every enemy there, for good, a later one without', () => {
  let hurtAt = 0, rung = 0, later = 0, e0 = null;
  const rang = [];
  cardBattle('asc1_3_sentinel_add', 4, (b) => {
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
  cardBattle('asc1_2_herald_add', 4, (b) => {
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

const GRANTS = ENEMY_CARDS.filter((c) => c.rule.kind === 'grant');
const grantCard = (grant) => GRANTS.find((c) => c.rule.grant === grant && !['normalElite', 'all'].includes(c.rule.who));

test('赋予: the effect goes to the elites\' actions, 隐匿 to the ground ones, the one dodge card to the normal ones too, the third pick\'s 复仇 to every enemy; a bounty counts by its own class', () => {
  const SLOTS = { elite: 'E EF', eliteGround: 'E', normalElite: 'N NF E EF', all: 'N NF E EF S SF' };
  const seen = {};
  const bounty = { id: 'b1', card: { enemyKey: 'enemy_1042_frostd', count: 1, coin: 3 } };
  for (const card of GRANTS) for (const { r, wave, at } of waves(10)) {
    const plain = withBounties(gd, r, wave, [bounty], 'p_0'), before = structuredClone(plain);
    const out = grantSpawns(card, plain);
    assert.deepEqual(plain, before, `${at}: the list given is not edited`);
    out.forEach((s, i) => {
      const slot = plain[i].mods.slot, mine = SLOTS[card.rule.who].split(' ').includes(slot);
      assert.deepEqual(s, mine ? { ...plain[i], mods: { ...plain[i].mods, grant: card.id } } : plain[i], `${card.id} ${at} ${slot}`);
      if (mine) seen[`${card.rule.who} ${slot}`] = true;
      if (s.tag === 'bounty') assert.equal(slot, 'EF');
    });
  }
  assert.deepEqual(Object.keys(seen).sort(), ['all E', 'all EF', 'all N', 'all NF', 'all S', 'all SF', 'elite E', 'elite EF', 'eliteGround E', 'normalElite E', 'normalElite EF', 'normalElite N', 'normalElite NF']);
  const { wave } = waves(1).next().value;
  assert.ok(grantSpawns(null, wave.spawns) === wave.spawns && grantSpawns(enemyCard('asc1_2_count'), wave.spawns) === wave.spawns);
});

const near = (a, b) => Math.abs(a - b) < 1e-6;
const steps = (b, n) => { for (let i = 0; i < n; i++) b.step(); };
/** The first granted enemy of the holder's real battle, alone with one operator: `check(battle, enemy, operator)`. */
function granted(id, check) {
  let ran = false;
  cardBattle(id, ENEMY_CARDS.find((c) => c.id === id).pick * 3 + 1, (b) => {
    const e = b.enemies.find((x) => x.alive && !x.hidden && x.mods?.grant === id), u = b.allyUnits.find((x) => x.alive);
    if (!e || !u) return false;
    for (const x of alive(b)) if (x !== e) b.dealDamage(null, x, { amount: 1e7, type: 'true' });
    b.addBuff(u, { key: 'test:quiet', persist: true, flags: { disarm: true, undying: true } });
    e.base.moveSpeed = 0; e.markDirty();
    ran = true;
    check(b, e, u);
    return true;
  }, { unit: true });
  assert.ok(ran);
}
const atUnit = (e, u, d = 0.3) => { e.x = u.x + d; e.y = u.y; };

test('赋予 in the holder\'s real battle: 迟滞, 坚固, 抗魔 are auras of the card\'s radius and value', () => {
  granted('asc1_2_delay', (b, e, u) => {
    const base = u.s.aspd;
    atUnit(e, u);
    steps(b, 20);
    assert.ok(near(u.findBuff('card:delay').mods.aspdPct, -0.4) && near(u.s.aspd, base * 0.6), `${base} -> ${u.s.aspd}`);
    // a weaker card's aura beside it (联防, another player's leak) changes nothing, a stronger one takes over
    const other = b.spawnEnemy(e.defId, { pos: [u.y, u.x], mods: { ...e.mods, grant: 'asc1_1_delay' } });
    for (let i = 0; i < 40; i++) { atUnit(e, u); atUnit(other, u); b.step(); assert.ok(near(u.s.aspd, base * 0.6)); }
    const strong = b.spawnEnemy(e.defId, { pos: [u.y, u.x], mods: { ...e.mods, grant: 'asc1_3_delay' } });
    for (let i = 0; i < 20; i++) { atUnit(strong, u); b.step(); }
    assert.ok(near(u.s.aspd, base * 0.5));
    for (const x of [e, other, strong]) b.dealDamage(null, x, { amount: 1e7, type: 'true' });
    steps(b, 30);
    assert.equal(u.s.aspd, base, 'gone with its givers');
  });
  for (const [grant, stat, value] of [['defUp', 'def', 300], ['resUp', 'res', 30]]) granted(grantCard(grant).id, (b, e) => {
    const far = b.spawnEnemy('enemy_1007_slime', { pos: [e.y, e.x], mods: null });
    const was = far.base[stat];
    for (let i = 0; i < 20; i++) { far.x = e.x + 1; far.y = e.y; b.step(); }
    assert.equal(far.s[stat], was + value, grant);
    assert.equal(e.findBuff(`card:${grant}`), null, 'the other enemies, not its own');
    for (let i = 0; i < 30; i++) { far.x = e.x - 3; b.step(); }
    assert.equal(far.s[stat], was, `${grant} out of its radius`);
  });
});

test('赋予 in the holder\'s real battle: 隐匿, 闪避, 折射, 流血, 复仇', () => {
  granted('asc1_1_stealth', (b, e) => {
    assert.ok(e.motion !== 'FLY' && e.s.flags.stealth && enemyStealthed(e));
    steps(b, 30 * 20);
    assert.ok(!e.alive || e.blockedBy || enemyStealthed(e), 'no time limit');
  });
  for (const [id, v] of [['asc1_1_dodge', 0.4], ['asc1_3_dodge_all', 0.5]]) granted(id, (b, e) => assert.ok(near(e.s.dodgePhys, v) && near(e.s.dodgeArts, v)));
  granted('asc1_1_refraction', (b, e) => {
    steps(b, 2);
    assert.equal(e.s.res, Math.min(100, e.base.res + 70));
    b.applyStatus(e, 'silence', { duration: 1 });
    steps(b, 2);
    assert.equal(e.s.res, e.base.res, 'not while silenced');
  });
  granted('asc1_1_bleed', (b, e, u) => {
    b.dealDamage(e, u, { amount: 1, type: 'phys', isAttack: true, canDodge: false });
    const buff = u.findBuff('ab:bleed');
    assert.ok(buff && near(buff.duration, 10) && buff.interval === 1);
    let arts = 0;
    b.on('damaged', (c) => { if (c.target === u && c.dmg.tags?.includes('bleed')) arts = c.dmg.amount; });
    steps(b, 32);
    assert.equal(arts, 150);
    b.heal(u, u, 1);
    assert.ok(!u.findBuff('ab:bleed'), 'a heal ends it');
  });
  granted('asc1_1_revenge', (b, e) => {
    e.hp = e.s.maxHp * 0.51;
    b.step();
    assert.ok(near(e.s.atk, e.base.atk));
    e.hp = e.s.maxHp * 0.5;
    b.step();
    assert.ok(near(e.s.atk, e.base.atk * 2));
  });
});

test('赋予：再生: 200 HP a second, never on an enemy that dies by hits taken — the 频次 type, or a warrior\'s ember while it is one', () => {
  granted('asc2_1_regen', (b, e, u) => {
    steps(b, 2);
    assert.equal(e.s.hpRegen, (e.base.hpRecoveryPerSec || 0) + 200);
    e.hp = 100;
    steps(b, 30);
    assert.ok(e.hp >= 100 + e.s.hpRegen - 10 && e.hp <= 100 + e.s.hpRegen + 5, `${e.hp}`);
    const mods = e.mods;
    const vase = b.spawnEnemy('enemy_1202_msfzhi', { pos: [u.y, u.x], mods });
    const ember = b.spawnEnemy('enemy_1288_duskls_2', { pos: [u.y, u.x], mods });
    steps(b, 2);
    assert.equal(vase.s.hpRegen, 0);
    assert.equal(ember.s.hpRegen, 200);
    b.dealDamage(null, ember, { amount: 1e7, type: 'true' });
    steps(b, 40);
    assert.ok(ember.alive && ember.s.flags.hitCount && ember.s.hpRegen === 0, 'the ember has none');
  });
});

test('co-op: the enemies a holder leaks enter 联防 with the card\'s effect, through the browser\'s result and the server\'s check of it', () => {
  const h = makeMatch({ seed: 7, ...ASC, mode: 'coop', humans: 2, clientCombat: true });
  h.start().toPrep(4);
  const [a, b] = h.m.alivePlayers();
  for (const p of [a, b]) { p.bounties = []; p.enemyCards = []; p.relics = []; }
  const card = 'asc1_3_dodge_all';
  a.enemyCards = [{ id: card, round: 4 }];
  b.enemyCards = [{ id: 'asc1_1_bleed', round: 4 }];
  // the second player's field is empty: nothing to leak, so it is the helper
  const waveFor = h.m.waveFor;
  h.m.waveFor = function (ps) { const w = waveFor.call(this, ps); return ps === b && w ? { ...w, spawns: [], actions: [] } : w; };
  h.drive(() => h.m.phase === 'UNITE');
  assert.equal(h.m.phase, 'UNITE');
  const { leaked, leakers } = h.m.unitePlan;
  assert.deepEqual(leakers.map((p) => p.playerId), [a.playerId]);
  const carry = leaked.filter((l) => l.mods.grant === card);
  assert.ok(carry.length > 3 && leaked.every((l) => carry.includes(l) === ['N', 'NF', 'E', 'EF'].includes(l.mods.slot)), JSON.stringify(leaked.map((l) => l.mods)));
  const { spec } = h.m.fields[0];
  assert.equal(spec.kind, 'unite');
  const battle = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), new DataSource(DATA, null), { recordEvents: false, quiet: true });
  let met = 0;
  battle.on('enemySpawn', ({ enemy: e }) => { if (e.mods.grant === card && near(e.s.dodgePhys, 0.5) && near(e.s.dodgeArts, 0.5)) met++; }, { priority: -1000 });
  for (let i = 0; i < 30 * 120 && !battle.finished; i++) battle.step();
  assert.equal(met, carry.length);
});

test('co-op: each player\'s card changes that player\'s preview and battle alone, and the real battle spawns what the preview shows', () => {
  const h = makeMatch({ seed: 7, ...ASC, mode: 'coop', humans: 2 });
  h.start().toPrep(4);
  const [a, b] = h.m.alivePlayers();
  for (const p of [a, b]) { p.bounties = []; p.enemyCards = []; p.relics = []; }
  const plain = h.m.nextEnemiesFor(a);
  assert.deepEqual(h.m.nextEnemiesFor(b), plain, 'no card: the same wave');
  a.enemyCards = [{ id: 'asc1_2_count', round: 4 }];
  b.enemyCards = [{ id: 'asc1_1_elite', round: 4 }];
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

test('the AI playing a seat plans on that seat\'s own wave: its field model has the enemies of the card, an added one too', () => {
  const h = makeMatch({ seed: 7, ...ASC, mode: 'coop', humans: 2 });
  h.start().toPrep(4);
  const m = h.m;
  const [a, b] = m.alivePlayers();
  for (const p of [a, b]) { p.bounties = []; p.enemyCards = []; p.relics = []; }
  const raid = ENEMY_CARDS.find((c) => c.rule.kind === 'raid' && c.rule.mode === 'add');
  const count = (model) => model.routes.reduce((n, r) => n + r.n, 0);
  const plain = fieldModel(m, b);
  assert.equal(count(plain), total(m.wave.spawns));
  for (const id of ['asc1_2_count', 'asc1_1_elite', raid.id]) {
    a.enemyCards = [{ id, round: 4 }];
    const model = fieldModel(m, a), coming = m._normalOpts(a).spawns;
    assert.equal(count(model), total(coming), `${id}: as many enemies as the battle spawns`);
    // the DEF / RES pairs, by their share of the wave's HP
    const hp = new Map();
    for (const s of coming) { const st = gd.enemy(s.enemyKey).stats, k = `${st.def || 0}|${st.res || 0}`; hp.set(k, (hp.get(k) || 0) + st.maxHp * s.count); }
    const sum = [...hp.values()].reduce((x, y) => x + y, 0);
    assert.equal(model.armor.length, hp.size, id);
    for (const { def, res, w } of model.armor) assert.ok(near(w, hp.get(`${def}|${res}`) / sum), `${id}: DEF ${def} RES ${res}`);
    assert.notDeepEqual([model.routes, model.armor], [plain.routes, plain.armor], `${id}: not the shared wave`);
    const other = fieldModel(m, b);
    assert.deepEqual([other.routes, other.armor], [plain.routes, plain.armor], `${id}: the teammate's stays the shared wave`);
  }
});

test('solo: a card plays in the rounds of its pick, and the wave of a normal round is none in a leader round', () => {
  const h = makeMatch({ seed: 7, ...ASC });
  h.start().toPrep(4);
  const ps = h.m.alivePlayers()[0];
  const card = enemyCard('asc1_2_count');
  const changed = (round) => {
    h.m.round = round;
    h.m.wave = buildNormalWave(h.m.gd, createRng(1), h.m.factions, round);
    return total(h.m.waveFor(ps).spawns) > total(h.m.wave.spawns);
  };
  ps.enemyCards = [{ id: card.id, round: 4 }];
  assert.deepEqual([3, 4, 5, 6, 7, 13].map(changed), [false, true, true, true, false, false]);
  ps.enemyCards.push({ id: 'asc3_3_count', round: 10 });
  assert.deepEqual([6, 7, 9, 10, 13].map(changed), [true, false, false, true, true]);
  h.m.round = h.m.gd.bossRound;
  h.m.wave = null;
  assert.equal(h.m.waveFor(ps), null);
});
