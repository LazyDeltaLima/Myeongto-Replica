// test/match/ascension-picks.test.js — the three picks of a 临界 match (feat, maintainer decisions 2026-12-12 … 2026-12-23;
// shared/ascensionCards.js, server/match/match/ascension.js; docs/rules/sim.md 「임계 세 회차의 카드」): the card table, the
// draw (one card of every grade, three axes, the two filters) over many seeds, and the choice itself in a real Match —
// the phase before the preps of rounds 4 / 7 / 10, the relic choice after the card, each player's own clock, the defaults of
// its end and of the AI playing the seat, a player who leaves, the views, and nothing of it in any other match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASCENSION_GRADES, ASCENSION_PICKS, ASCENSION_PICK_SECONDS, ASCENSION_RELIC_REROLLS, ENEMY_CARDS, ENEMY_CARD_AXES, ascensionPickOf, cardOfRoom, enemyCard } from '../../shared/ascensionCards.js';
import { drawEnemyCards, enemyCardPool } from '../../server/match/match/ascension.js';
import { setupMatchWaves } from '../../server/match/waves.js';
import { GameData } from '../../server/match/gamedata.js';
import { createRng, deriveSeed } from '../../server/sim/rng.js';
import { readFileSync } from 'node:fs';
import { DATA, makeMatch } from './harness.js';

const ASC = { mode: 'solo', difficulty: 'ABYSS', ruleset: 'ascension', ascension: 1 };
const COOP = { ...ASC, mode: 'coop', humans: 2 };
const relicTable = (perGrade) => ASCENSION_GRADES.flatMap((grade) => Array.from({ length: perGrade }, (_, i) => ({ id: `r${grade}_${i + 1}`, grade, name: `r${grade}_${i + 1}` })));
const RELICS = relicTable(4);
/** A match at the picks of `round` with `relics` standing in for the relic table. */
function at(round, opts = {}, relics = RELICS) {
  const h = makeMatch({ seed: 7, ...ASC, ...opts });
  h.m.ascensionRelics = () => relics;
  h.start();
  assert.ok(h.drive(() => h.m.phase === 'ASCENSION_PICK' && h.m.round === round, { picks: false }), `the picks of R${round}`);
  return h;
}
const choose = (h, id, idx) => h.m.handle(id, { t: 'g.choice', idx, choiceId: h.ps(id).personalChoice.id });
const reroll = (h, id) => h.m.handle(id, { t: 'g.reroll', choiceId: h.ps(id).personalChoice?.id ?? 'none' });

test('the table: ids, names and cells of the three picks', () => {
  assert.deepEqual(ASCENSION_PICKS.map((p) => [p.round, p.to]), [[4, 6], [7, 9], [10, 13]]);
  assert.deepEqual([3, 4, 7, 10, 13].map(ascensionPickOf), [0, 1, 2, 3, 0]);
  assert.equal(new Set(ENEMY_CARDS.map((c) => c.id)).size, ENEMY_CARDS.length, 'every id once');
  // cards per cell, pick × grade (weakest first) × axis (formation, raid, grant): the maintainer's table of 2026-12-29, without one 精英 of pick 3 (2027-01-01)
  for (const solo of [true, false]) assert.deepEqual(ASCENSION_PICKS.map((_, i) => ASCENSION_GRADES.map((g) => ENEMY_CARD_AXES.map((a) => ENEMY_CARDS.filter((c) => cardOfRoom(c, solo) && c.pick === i + 1 && c.grade === g && c.axis === a).length))), [
    [[1, 2, 8], [3, 2, 1], [0, 2, 2]],
    [[1, 3, 8], [2, 1, 2], [0, 2, 1]],
    [[1, 2, 7], [1, 1, 3], [1, 1, 1]],
  ], solo ? 'solo' : 'co-op');
  // the cards with other numbers in co-op: a solo record and right after it the co-op one, the same card but for its rule
  const pairs = ENEMY_CARDS.flatMap((c, i) => (c.room === 'solo' ? [[c, ENEMY_CARDS[i + 1]]] : []));
  assert.equal(pairs.length, ENEMY_CARDS.filter((c) => c.room === 'coop').length);
  for (const [solo, coop] of pairs) {
    const { id, room, rule, ...same } = solo, { id: coopId, room: coopRoom, rule: coopRule, ...coopSame } = coop;
    assert.deepEqual([coopId, room, coopRoom, coopSame], [`${id}_coop`, 'solo', 'coop', same]);
    assert.notDeepEqual(coopRule, rule, `${id}: the same numbers need no second record`);
  }
  assert.ok(ENEMY_CARDS.every((c) => c.id.endsWith('_coop') === (c.room === 'coop')));
  const [UBBA, SENTINEL] = ['enemy_10196_ubba', 'enemy_1073_dscout'];
  const said = ({ rule: r }) => (r.kind === 'raid' ? [r.enemy, r.spots ?? r.count] : r.kind === 'grant' ? [r.grant, r.value] : [r.kind, r.share]);
  assert.deepEqual(Object.fromEntries(pairs.map(([solo, coop]) => [solo.id, said(coop)])), {
    asc1_2_count: ['count', 2 / 3], asc1_2_delay: ['delay', -0.35],
    asc1_3_breadwinner_add: [UBBA, 1], asc1_3_sentinel_add: [SENTINEL, [[0.5, 2], [1, 3]]], asc1_3_delay: ['delay', -0.45], asc1_3_dodge_all: ['dodge', 0.45],
    asc2_2_breadwinner_add: [UBBA, [[0.5, 1]]], asc2_2_delay: ['delay', -0.3], asc2_2_dodge_all: ['dodge', 0.3],
    asc2_3_breadwinner_add: [UBBA, [[0.5, 1], [1, 1]]], asc2_3_sentinel_add: [SENTINEL, [[0.5, 3], [1, 3]]], asc2_3_delay: ['delay', -0.5],
    asc3_3_breadwinner_add: [UBBA, 3],
  }, 'the co-op numbers: maintainer decision 2026-12-30 (docs/BALANCE.md section 4)');
  const ko = JSON.parse(readFileSync(new URL('../../public/i18n/ko.json', import.meta.url), 'utf8'));
  for (const c of ENEMY_CARDS) {
    assert.ok(enemyCard(c.id) === c && Object.isFrozen(c.rule));
    assert.match(ko[c.name] ?? '', /^(구성|내습|부여): \S/, `${c.id}: a Korean name 「XX: XXX」`);
  }
  const rule = (id) => enemyCard(id).rule;
  assert.deepEqual(rule('asc1_3_delay'), { kind: 'grant', grant: 'delay', who: 'elite', radius: 2.5, value: -0.5, rangeOf: 'enemy_1042_frostd' });
  assert.deepEqual(rule('asc1_3_dodge_all'), { kind: 'grant', grant: 'dodge', who: 'normalElite', value: 0.5 });
  assert.equal(rule('asc3_1_stealth').who, 'eliteGround');
  assert.deepEqual(rule('asc3_2_revenge_every'), { kind: 'grant', grant: 'revenge', who: 'all', value: 1, hpBelow: 0.5 });
  assert.deepEqual(rule('asc1_2_herald_add'), { kind: 'raid', mode: 'add', enemy: 'enemy_1080_sotidp', count: 2 });
});

for (const solo of [true, false]) test(`the draw over 3000 ${solo ? 'solo' : 'co-op'} matches: always one card of every grade on three axes, and the filters`, () => {
  const gd = new GameData(DATA, solo ? 'mode_single_abyss' : 'mode_multi_abyss');
  const mine = ENEMY_CARDS.filter((c) => cardOfRoom(c, solo)), bare = (id) => id.replace(/_coop$/, '');
  const seen = new Set(), dealt = new Set();
  let noDelay = 0, typed = 0, hits = 0;
  /** the grade 3 and the grade 2 card dealt together over a 频次 round of the third pick */
  const pairs = new Set();
  // over a 频次 round: 增援 (the third pick's plays a smaller share there instead, maintainer decision 2026-12-26), the dodge of the normal enemies too, 隐匿 (maintainer decision 2026-12-25) and 迟滞
  const notOverHits = mine.filter((c) => /_(count|dodge_all|stealth|delay)$/.test(bare(c.id)) && c.id !== 'asc3_3_count');
  assert.equal(notOverHits.length, 15);
  for (let seed = 1; seed <= 3000; seed++) {
    const setup = setupMatchWaves(gd, createRng(deriveSeed(seed, 'setup')));
    const waves = { solo, types: setup.factions, typeSlots: setup.typeSlots, picks: setup.picks };
    for (const pick of [1, 2, 3]) {
      const span = ASCENSION_PICKS[pick - 1];
      const pool = enemyCardPool(pick, waves);
      const cards = drawEnemyCards(createRng(deriveSeed(seed, `t:${pick}`)), pool);
      assert.ok(cards, `seed ${seed} pick ${pick}: three cards`);
      assert.deepEqual(cards.map((c) => c.grade), [1, 2, 3]);
      assert.equal(new Set(cards.map((c) => c.axis)).size, 3, `seed ${seed} pick ${pick}: ${cards.map((c) => c.id)}`);
      for (const c of cards) { assert.ok(c.pick === pick && mine.includes(c), c.id); seen.add(c.id); }
      dealt.add(`${pick}:${cards.map((c) => c.axis)}`);
      const grants = pool.map((c) => c.rule.grant);
      for (const [grant, type] of [['stealth', 'INVISIBLE'], ['refraction', 'REFLECTION'], ['bleed', 'DOT']]) {
        if (setup.factions.includes(type)) { typed++; assert.ok(!grants.includes(grant), `${grant} with ${type} in the match`); }
      }
      const rounds = Array.from({ length: span.to - span.round + 1 }, (_, i) => span.round + i);
      const byHits = rounds.some((r) => setup.typeSlots[r - 1] === 'TIMES');
      if (byHits) { hits++; assert.ok(!pool.some((c) => notOverHits.includes(c)), `seed ${seed} pick ${pick}: a 频次 round`); if (pick === 3) pairs.add(`${bare(cards[2].id)} + ${bare(cards[1].id)}`); }
      else assert.ok(pool.some((c) => bare(c.id).endsWith('_dodge_all')), `seed ${seed} pick ${pick}: no 频次 round`);
      const slow = !rounds.some((r) => setup.typeSlots[r - 1] === 'TIMES' || setup.picks[r]?.elite === 'enemy_1042_frostd');
      if (!slow) noDelay++;
      assert.equal(grants.includes('delay'), slow, `seed ${seed} pick ${pick}: 迟滞`);
    }
  }
  assert.ok(noDelay > 1000 && typed > 1000 && hits > 1000, `the filters ran (${noDelay}, ${typed}, ${hits})`);
  assert.deepEqual(mine.filter((c) => !seen.has(c.id)).map((c) => c.id), [], 'every card of the room can come up');
  // the first two picks have no strong 编成 card: four of the six deals each
  assert.equal(dealt.size, 4 + 4 + 6, 'every deal of the axes the table allows comes up in every pick');
  assert.deepEqual([...pairs].sort(), ['asc3_3_breadwinner_add + asc3_2_revenge_every', 'asc3_3_breadwinner_add + asc3_2_upgrade', 'asc3_3_count + asc3_2_revenge_every', 'asc3_3_count + asc3_2_sentinel_swap'], 'over a 频次 round of the third pick');
});

test('a real match offers the cards of its room: the solo numbers alone, the co-op ones in co-op', () => {
  for (const solo of [true, false]) {
    const other = solo ? 'coop' : 'solo', own = new Set();
    for (let seed = 1; seed <= 40; seed++) {
      const h = makeMatch({ ...(solo ? ASC : COOP), seed });
      for (const pick of [1, 2, 3]) for (const ps of h.m.order) for (const c of h.m.enemyCardOffer(ps, pick)) {
        assert.notEqual(c.room, other, `seed ${seed}: ${c.id} in a ${solo ? 'solo' : 'co-op'} match (server/match/match/ascension.js enemyCardPool)`);
        if (c.room) own.add(c.id);
      }
      h.m.dispose();
    }
    assert.ok(own.size > 8, `cards with numbers of their own came up: ${own.size}`);
  }
});

test('solo: the picks come before the prep of round 4 — the card, then the relics of its grade, untimed, nothing else to do meanwhile', () => {
  const h = at(4), ps = h.ps('p_0');
  const offer = ps.personalChoice;
  assert.equal(offer.kind, 'enemyCard');
  assert.deepEqual(offer.cards.map((c) => c.grade), [1, 2, 3]);
  h.flushAll();
  let priv = h.lastTo('p_0', 'm.private');
  assert.equal(priv.personalChoice.kind, 'enemyCard');
  assert.deepEqual(priv.personalChoice.cards[2], { kind: 'enemyCard', id: offer.cards[2].id, grade: 3, name: offer.cards[2].name });
  assert.equal(priv.canReady, false);
  assert.equal(priv.personalChoice.deadline, undefined, 'no clock');
  assert.equal(h.m.publicView().deadline, 0);
  h.sched.advance(10 * 60e3);
  assert.equal(h.m.phase, 'ASCENSION_PICK');
  assert.equal(h.m.handle('p_0', { t: 'g.refresh' }).ok, undefined, 'no shop before the prep');
  assert.deepEqual([priv.enemyCards, priv.relics], [[], []]);
  assert.equal(h.m.publicView().players[0].choosing, 'enemyCard');
  assert.equal(h.m.handle('p_0', { t: 'g.ready', ready: true }).ok, undefined, 'not Ready with the choice open');
  assert.equal(choose(h, 'p_0', 3).ok, undefined, 'no fourth card');
  h.invariants();

  assert.equal(choose(h, 'p_0', 2).ok, true);
  const relics = ps.personalChoice;
  assert.equal(relics.kind, 'relic');
  assert.notEqual(relics.id, offer.id);
  assert.equal(relics.cards.length, 3);
  assert.ok(relics.cards.every((r) => r.grade === 3), 'relics of the card\'s grade');
  assert.equal(h.m.handle('p_0', { t: 'g.choice', idx: 0, choiceId: offer.id }).ok, undefined, 'the first choice is closed');
  assert.equal(h.m.handle('p_0', { t: 'g.ready', ready: true }).ok, undefined);
  assert.equal(h.m.publicView().players[0].choosing, 'relic');
  h.invariants();

  assert.equal(choose(h, 'p_0', 1).ok, true);
  assert.equal(ps.personalChoice, null);
  assert.deepEqual(ps.enemyCards, [{ id: offer.cards[2].id, round: 4 }]);
  assert.deepEqual(ps.relics, [{ id: relics.cards[1].id, round: 4 }]);
  h.flushAll();
  priv = h.lastTo('p_0', 'm.private');
  assert.deepEqual([priv.enemyCards, priv.relics, priv.personalChoice], [[offer.cards[2].id], [relics.cards[1].id], null]);
  const row = h.m.publicView().players[0];
  assert.deepEqual([row.enemyCards, row.relics, row.choosing], [priv.enemyCards, priv.relics, undefined]);
  assert.deepEqual([3, 4, 6, 7].map((r) => h.m.activeEnemyCard(ps, r)?.id ?? null), [null, offer.cards[2].id, offer.cards[2].id, null]);
  h.invariants();
  h.sched.advance(1);
  assert.equal(h.m.phase, 'PREP', 'the prep starts with the last pick');
  h.invariants();
  assert.equal(h.m.handle('p_0', { t: 'g.ready', ready: true }).ok, true);
  h.m.dispose();
});

test('no relic of the grade: the card is the whole pick', () => {
  const h = at(4, {}, []);
  assert.equal(choose(h, 'p_0', 0).ok, true);
  assert.equal(h.ps('p_0').personalChoice, null);
  h.sched.advance(1);
  assert.equal(h.m.handle('p_0', { t: 'g.ready', ready: true }).ok, true);
  h.m.dispose();
});

test('co-op: every seat draws its own cards and relics over 300 matches, by the rules of one player\'s three; the same seed offers the same', () => {
  const COUNT = 300, SEATS = 4, TABLE = relicTable(8);
  const ids = (list) => list.map((c) => c.id).join();
  const open = (seed) => {
    const h = makeMatch({ ...COOP, humans: SEATS, seed });
    h.m.ascensionRelics = () => TABLE;
    return h;
  };
  /** Every seat's offers of the three picks, played in the given order of the seats: seat → [cards, relics, cards, …]. */
  const play = (h, order, idx) => {
    const { m } = h, out = m.order.map(() => []);
    for (const { round } of ASCENSION_PICKS) {
      m.round = round;
      for (const seat of order) {
        const ps = m.order[seat], offer = () => ps.personalChoice.cards;
        m.openAscensionPick(ps);
        const cards = offer();
        assert.deepEqual(cards.map((c) => c.grade), [1, 2, 3]);
        assert.equal(new Set(cards.map((c) => c.axis)).size, 3, `three axes: ${ids(cards)}`);
        const pool = enemyCardPool(ascensionPickOf(round), { solo: false, types: m.factions, ...m.factions.schedule });
        assert.ok(cards.every((c) => pool.includes(c)), `the match's filters: ${ids(cards)}`);
        out[seat].push(ids(cards));
        ps.personalChoice = null;
        m.takeEnemyCard(ps, cards[idx(seat)]);
        const relics = offer();
        assert.equal(relics.length, 3);
        assert.ok(relics.every((r) => r.grade === cards[idx(seat)].grade && !ps.relics.some((held) => held.id === r.id)), 'the grade\'s, none held');
        out[seat].push(ids(relics));
        ps.personalChoice = null;
        m.takeRelic(ps, relics[0]);
      }
    }
    m.dispose();
    return out;
  };
  let sameCards = 0, sameRelics = 0, sharedCard = 0, pairs = 0;
  for (let seed = 1; seed <= COUNT; seed++) {
    const first = play(open(seed), [0, 1, 2, 3], () => 1);
    assert.deepEqual(play(open(seed), [3, 1, 0, 2], () => 1), first, `seed ${seed}: the order of the players moves nothing`);
    // another player's picks do not move seat 0's offers
    assert.deepEqual(play(open(seed), [1, 2, 3, 0], (seat) => (seat ? 2 : 1))[0], first[0], `seed ${seed}: nor do the others' picks`);
    for (let pick = 0; pick < 3; pick++) for (let a = 0; a < SEATS; a++) for (let b = a + 1; b < SEATS; b++) {
      const [ca, cb] = [first[a][pick * 2], first[b][pick * 2]];
      pairs++;
      if (ca === cb) sameCards++;
      if (ca.split(',').some((id) => cb.split(',').includes(id))) sharedCard++;
      if (first[a][pick * 2 + 1] === first[b][pick * 2 + 1]) sameRelics++;
    }
  }
  assert.ok(sameCards < pairs * 0.1 && sameRelics < pairs * 0.15, `two seats seldom see the same three: ${sameCards} / ${sameRelics} of ${pairs}`);
  assert.ok(sharedCard > pairs * 0.1, `the pool is not shared out, one card may come to both: ${sharedCard} of ${pairs}`);
});

test('co-op: every player has its own offer and its own clock, 30 s for the card and 20 s for the relic from the card on; the end of a step takes its default', () => {
  const h = at(4, { ...COOP, seed: 8 }); // a seed whose two seats draw different cards (seed 7 happens to give both the same)
  const [a, b] = [h.ps('p_0'), h.ps('p_1')];
  for (const ps of [a, b]) assert.deepEqual(ps.personalChoice.cards, h.m.enemyCardOffer(ps, 1));
  assert.notDeepEqual(a.personalChoice.cards.map((c) => c.id), b.personalChoice.cards.map((c) => c.id));
  const S = 1000, t0 = h.sched.now(), { enemyCard: CARD, relic: RELIC } = ASCENSION_PICK_SECONDS;
  assert.deepEqual([CARD, RELIC], [30, 20]);
  assert.deepEqual([a, b].map((ps) => ps.personalChoice.deadline - t0), [CARD * S, CARD * S]);
  assert.equal(h.m.publicView().deadline - t0, (CARD + RELIC) * S, 'the latest the prep can start');
  h.sched.advance(10 * S);
  assert.equal(choose(h, 'p_0', 2).ok, true); // p_0 leaves its relics open, p_1 everything
  const offered = a.personalChoice.cards.map((r) => r.id);
  assert.equal(a.personalChoice.deadline - t0, (10 + RELIC) * S, 'its relic time starts with its card');
  assert.equal(b.personalChoice.deadline - t0, CARD * S, 'the other clock runs on');
  h.sched.advance(20 * S - 1);
  assert.deepEqual([a.relics.length, b.enemyCards.length], [0, 0]);
  h.sched.advance(1);
  assert.deepEqual([a.relics.length, b.enemyCards.length, b.relics.length], [1, 1, 0]);
  assert.deepEqual(h.m.publicView().players.map((p) => [p.choosing, p.status]), [[undefined, 'ready'], ['relic', 'deciding']]);
  assert.equal(h.m.phase, 'ASCENSION_PICK', 'p_0 waits for p_1');
  h.invariants();
  h.sched.advance(RELIC * S - 1);
  assert.equal(b.relics.length, 0, 'the relic step has its whole time after a card taken by the clock');
  h.sched.advance(2);
  assert.equal(h.m.phase, 'PREP');
  assert.ok(Math.abs(h.m.deadline - h.sched.now() - h.m.gd.prepTime(4) * S) <= 2, 'the prep has its whole time');
  assert.deepEqual([a.enemyCards.length, a.relics.length, b.enemyCards.length, b.relics.length], [1, 1, 1, 1]);
  assert.equal(enemyCard(a.enemyCards[0].id).grade, 3);
  assert.ok(offered.includes(a.relics[0].id));
  assert.equal(enemyCard(b.enemyCards[0].id).grade, 1);
  assert.equal(b.relics[0].id[1], '1', 'a relic of the weakest card\'s grade');
  assert.ok(!a.personalChoice && !b.personalChoice);
  assert.deepEqual([a, b].map((ps) => ps.pickLog.map((p) => p.auto ?? 0)), [[0, 1], [1, 1]]);
  h.m.dispose();
});

test('重新抽取: once a match, three other relics of the grade, which do not come back in this pick but may in a later one', () => {
  assert.equal(ASCENSION_RELIC_REROLLS, 1);
  const again = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const h = at(4, { seed }, relicTable(6)), ps = h.ps('p_0'), ids = () => ps.personalChoice.cards.map((r) => r.id);
    assert.equal(reroll(h, 'p_0').error, 'BAD_TARGET', 'not the enemy cards');
    choose(h, 'p_0', 2);
    const first = ps.personalChoice, refused = ids();
    h.flushAll();
    assert.equal(h.lastTo('p_0', 'm.private').personalChoice.rerolls, 1);
    assert.equal(h.m.handle('p_0', { t: 'g.reroll', choiceId: 'other' }).error, 'BAD_TARGET');
    assert.deepEqual(reroll(h, 'p_0'), { ok: true });
    const second = ids();
    assert.notEqual(ps.personalChoice.id, first.id);
    assert.deepEqual([...refused, ...second].sort(), ['r3_1', 'r3_2', 'r3_3', 'r3_4', 'r3_5', 'r3_6'], 'the grade\'s other three');
    assert.equal(h.m.handle('p_0', { t: 'g.choice', idx: 0, choiceId: first.id }).error, 'BAD_TARGET', 'the refused three are gone');
    h.flushAll();
    assert.equal(h.lastTo('p_0', 'm.private').personalChoice.rerolls, 0);
    assert.equal(reroll(h, 'p_0').error, 'ALREADY');
    assert.deepEqual(ids(), second);
    h.invariants();
    choose(h, 'p_0', 0);
    assert.deepEqual(ps.relics.map((r) => r.id), [second[0]]);
    assert.deepEqual(ps.pickLog.at(-1), { round: 4, kind: 'relic', offer: second, pick: 0, refused });
    // the next pick: no second one, and the refused relics are in the pool again
    h.m.round = 7;
    h.m.offerRelicChoice(ps, 3);
    for (const id of ids()) if (refused.includes(id)) again.add(seed);
    h.m.phase = 'ASCENSION_PICK';
    assert.equal(reroll(h, 'p_0').error, 'ALREADY', 'once a match, not once a pick');
    h.m.dispose();
  }
  assert.ok(again.size > 0, 'a refused relic comes up in a later pick');
});

test('重新抽取: no relic left to draw keeps the offer and the use', () => {
  const h = at(4, {}, relicTable(3)), ps = h.ps('p_0');
  choose(h, 'p_0', 0);
  const open = ps.personalChoice;
  assert.equal(reroll(h, 'p_0').error, 'BAD_TARGET');
  assert.ok(ps.personalChoice === open && ps.relicRerolls === 0);
  h.m.dispose();
});

test('重新抽取 in co-op: each player\'s own, the relic time starts anew, the end of the time does not use it', () => {
  const h = at(4, { ...COOP, seed: 8 }, relicTable(6)), [a, b] = [h.ps('p_0'), h.ps('p_1')], RELIC = ASCENSION_PICK_SECONDS.relic * 1000;
  choose(h, 'p_0', 1); choose(h, 'p_1', 1);
  const other = b.personalChoice;
  h.sched.advance(15e3);
  assert.deepEqual(reroll(h, 'p_0'), { ok: true });
  assert.equal(a.personalChoice.deadline - h.sched.now(), RELIC, 'the whole time again');
  assert.equal(h.m.publicView().deadline, a.personalChoice.deadline, 'the latest the prep can start follows');
  assert.ok(b.personalChoice === other && b.relicRerolls === 0, 'the other player keeps its offer, its clock and its own use');
  const offered = other.cards.map((r) => r.id), mine = a.personalChoice.cards.map((r) => r.id);
  h.sched.advance(5e3);
  assert.ok(offered.includes(b.relics[0].id), 'the clock took one of the first three');
  assert.equal(b.relicRerolls, 0);
  assert.equal(a.relics.length, 0, 'the old clock of the first offer is off');
  h.sched.advance(15e3);
  assert.ok(mine.includes(a.relics[0].id));
  h.sched.advance(1);
  assert.equal(h.m.phase, 'PREP');
  assert.equal(reroll(h, 'p_0').error, 'WRONG_PHASE');
  h.invariants();
  h.m.dispose();
});

test('co-op: the prep starts at once when everybody has picked, and nobody waits for a player who left', () => {
  const both = at(4, { ...COOP, seed: 8 });
  for (const id of ['p_0', 'p_1']) { choose(both, id, 0); choose(both, id, 0); }
  both.sched.advance(1);
  assert.equal(both.m.phase, 'PREP');
  both.sched.advance(60e3);
  assert.deepEqual(both.m.order.map((ps) => ps.relics.length), [1, 1], 'the clocks of the picks are over');
  both.m.dispose();
  const h = at(4, { ...COOP, humans: 3, seed: 8 });
  for (const id of ['p_0', 'p_1']) { choose(h, id, 0); choose(h, id, 0); }
  h.sched.advance(1);
  assert.equal(h.m.phase, 'ASCENSION_PICK');
  h.m.onLeave('p_2');
  h.sched.advance(1);
  assert.equal(h.m.phase, 'PREP');
  h.invariants();
  h.m.dispose();
});

test('the default relic is one of the three by the match seed, not always the same place', () => {
  const places = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const m = makeMatch({ ...ASC, seed }).m;
    m.round = 4;
    const pending = { kind: 'relic', cards: RELICS.slice(0, 3) };
    const i = m.ascensionDefaultPick(m.order[0], pending);
    assert.equal(m.ascensionDefaultPick(m.order[0], pending), i, 'the same match, the same relic');
    places.add(i);
    m.dispose();
  }
  assert.deepEqual([...places].sort(), [0, 1, 2]);
});

test('a match the AI plays (托管): three picks at 4, 7 and 10, the weakest card each, three different relics', () => {
  const h = makeMatch({ seed: 7, ...ASC, bots: 0 });
  h.m.ascensionRelics = () => RELICS;
  h.autoHumans();
  h.start();
  const ps = h.ps('p_0');
  h.run(() => { if (ps.alive && ps.lp > 0 && ps.lp < 300) ps.lp = 400; return h.ended != null || (h.m.phase === 'COMBAT' && h.m.round === 10); });
  assert.equal(h.m.round, 10);
  assert.deepEqual(ps.enemyCards.map((c) => c.round), [4, 7, 10]);
  assert.ok(ps.enemyCards.every((c) => enemyCard(c.id).grade === 1));
  assert.equal(new Set(ps.relics.map((r) => r.id)).size, 3);
  h.invariants();
  h.m.dispose();
});

test('托管 switched on with the choice open: the AI resolves both steps, the other seat still chooses', () => {
  const h = at(4, COOP);
  assert.equal(h.m.handle('p_1', { t: 'g.autoplay', on: true }).ok, true);
  const b = h.ps('p_1');
  const weakest = b.personalChoice.cards[0].id;
  assert.ok(h.run(() => !b.personalChoice));
  assert.equal(b.enemyCards[0].id, weakest, 'of the seat\'s own offer');
  assert.deepEqual([enemyCard(b.enemyCards[0].id).grade, b.relics.length, b.personalChoice], [1, 1, null]);
  assert.equal(h.ps('p_0').personalChoice.kind, 'enemyCard', 'the other seat still chooses');
  h.invariants();
  h.m.dispose();
});

test('重新开始 with a choice open ends the match; the next one starts with nothing taken and draws by its own seed', () => {
  const h = at(4);
  const before = h.ps('p_0').personalChoice.cards.map((c) => c.id);
  assert.equal(h.m.handle('p_0', { t: 'g.restart', op: 'propose' }).ok, true);
  h.sched.advance(10);
  assert.equal(h.ended?.reason, 'restart');
  const offers = new Set([before.join()]);
  for (let seed = 8; seed < 16; seed++) {
    const m = makeMatch({ ...ASC, seed }).m;
    assert.deepEqual([m.order[0].enemyCards, m.order[0].relics, m.order[0].personalChoice], [[], [], null]);
    offers.add(m.enemyCardOffer(m.order[0], 1).map((c) => c.id).join());
    m.dispose();
  }
  assert.ok(offers.size > 4, 'the seed decides the offer');
});

test('any other match has no pick and no field of it', () => {
  const h = makeMatch({ seed: 7, mode: 'solo', difficulty: 'ABYSS' }).start().toPrep(4);
  const ps = h.ps('p_0');
  assert.equal(ps.personalChoice, null);
  h.flushAll();
  for (const v of [h.lastTo('p_0', 'm.private'), h.m.publicView().players[0]]) for (const k of ['enemyCards', 'relics', 'choosing']) assert.ok(!(k in v), k);
  h.invariants();
  h.m.dispose();
});
