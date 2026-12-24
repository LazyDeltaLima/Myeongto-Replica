// The settlement of a 临界 match names what every player took (docs/rules/ui.md 「임계 결산의 카드와 유물」, maintainer
// decision 2026-12-24): m.result's rows carry the enemy cards and relics with the round of their pick, the browser's
// record keeps them for the re-viewed settlement (a compacted record does not), and the 卡牌与藏品 tab lists them a row a
// player, a column a pick.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeMatch } from '../match/harness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
globalThis.fetch = async (url) => {
  const name = String(url).split('?')[0].split('/').pop();
  try {
    const body = readFileSync(path.join(ROOT, 'data', name), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body) };
  } catch {
    return { ok: false, status: 404, json: async () => ({}) };
  }
};
const { takenPicks, PickRow } = await import('../../public/js/ui/ascensionPicks.js');
const { PicksTable, hasPicks } = await import('../../public/js/screens/resultPicks.js');
const { normalizeResult } = await import('../../public/js/ui/gameLogic.js');
const { buildRecord, recordToResult, compactRecord } = await import('../../public/js/ui/stats.js');
const { buildResult } = await import('../../server/match/results.js');
const { ascensionRelic } = await import('../../shared/ascensionRelics.js');
const { enemyCard, ASCENSION_PICKS } = await import('../../shared/ascensionCards.js');
const { data } = await import('../../public/js/data.js');
await data.loadAll('bands', 'assets', 'enemies');

const OUT = { victory: false, hiddenReached: false, hiddenCleared: false, reason: 'defeat' };
const CARD1 = 'asc1_3_count', CARD2 = 'asc2_1_sentinel_add', RELIC1 = 'rogue_1_relic_a20', RELIC2 = 'rogue_3_relic_fight_29';

function* walk(v) {
  if (Array.isArray(v)) { for (const x of v) yield* walk(x); return; }
  if (!v || typeof v !== 'object') return;
  yield v;
  if (typeof v.type === 'function' && /^(PickRow|PickArt|GradeMark)$/.test(v.type.name)) yield* walk(v.type(v.props));
  yield* walk(v.props?.children);
}
const hasClass = (v, c) => typeof v?.props?.class === 'string' && v.props.class.split(/\s+/).includes(c);
const textOf = (v) => (v == null || v === false ? '' : typeof v !== 'object' ? String(v) : Array.isArray(v) ? v.map(textOf).join('') : textOf(v.props?.children));

/** A real 临界 match in which p_0 took a card and a relic at round 4 and a card alone at round 7. */
function played() {
  const h = makeMatch({ seed: 7, mode: 'solo', difficulty: 'ABYSS', ruleset: 'ascension', ascension: 2 });
  h.start().toPrep(4);
  const ps = h.ps('p_0');
  ps.personalChoice = null;
  ps.enemyCards = [];
  ps.relics = [];
  h.m.takeEnemyCard(ps, enemyCard(CARD1));
  ps.personalChoice = null;
  h.m.takeRelic(ps, ascensionRelic(RELIC1));
  h.m.round = 7;
  h.m.takeEnemyCard(ps, enemyCard(CARD2));
  ps.personalChoice = null;
  return h;
}

test('m.result: a 临界 row carries the cards and relics taken with the round of their pick; any other match has no such field', () => {
  const h = played();
  const res = buildResult(h.m, OUT);
  assert.deepEqual(res.players[0].enemyCards, [{ id: CARD1, round: 4 }, { id: CARD2, round: 7 }]);
  assert.deepEqual(res.players[0].relics, [{ id: RELIC1, round: 4 }], 'the bare id and round: a relic\'s counters stay on the server');
  h.m.dispose();
  const plain = makeMatch({ seed: 7, mode: 'solo', difficulty: 'ABYSS' });
  plain.start().toPrep(2);
  const row = buildResult(plain.m, OUT).players[0];
  assert.ok(!('enemyCards' in row) && !('relics' in row));
  plain.m.dispose();
});

test('takenPicks: an entry a pick — the card and relic of its round, null where nothing was taken; null outside 临界', () => {
  const row = { enemyCards: [{ id: CARD1, round: 4 }, { id: CARD2, round: 7 }], relics: [{ id: RELIC2, round: 7 }, { id: 'no_such', round: 4 }] };
  const taken = takenPicks(row);
  assert.deepEqual(taken.map((x) => [x.round, x.card?.id ?? null, x.relic?.id ?? null]), [[4, CARD1, null], [7, CARD2, RELIC2], [10, null, null]]);
  assert.equal(taken.length, ASCENSION_PICKS.length);
  assert.equal(takenPicks({ name: 'x' }), null);
  assert.equal(takenPicks(null), null);
});

test('the record keeps the fields for the re-viewed settlement, bounded; a compacted record and a record of any other match have none', () => {
  const h = played();
  const res = { ...buildResult(h.m, OUT), t: 'm.result' };
  h.m.dispose();
  const rec = buildRecord(res, { myId: 'p_0', roomMode: 'solo', ruleset: 'ascension', now: 1 });
  assert.deepEqual(rec.players[0].enemyCards, [{ id: CARD1, round: 4 }, { id: CARD2, round: 7 }]);
  const again = normalizeResult(recordToResult(JSON.parse(JSON.stringify(rec))), {});
  assert.deepEqual(takenPicks(again.players[0]).map((x) => [x.card?.id ?? null, x.relic?.id ?? null]), [[CARD1, RELIC1], [CARD2, null], [null, null]]);
  assert.ok(hasPicks(again), 'the tab shows on the re-view');
  assert.ok(!('enemyCards' in compactRecord(rec).players[0]), 'compacted: the row is a summary');

  const junk = buildRecord({ ...res, players: [{ ...res.players[0], enemyCards: [{ id: 5 }, null, ...Array.from({ length: 9 }, (_, i) => ({ id: `c${i}`, round: 4, extra: 1 }))], relics: [] }] },
    { myId: 'p_0', roomMode: 'solo', ruleset: 'ascension', now: 2 });
  assert.deepEqual(junk.players[0].enemyCards, [{ id: 'c0', round: 4 }, { id: 'c1', round: 4 }], 'only id and round, the first entries one a pick, an entry without an id dropped');
  const plain = buildRecord({ ...res, players: [{ playerId: 'p_0', seat: 0, name: 'x' }] }, { myId: 'p_0', roomMode: 'solo', now: 3 });
  assert.ok(!('enemyCards' in plain.players[0]) && !('relics' in plain.players[0]));
  assert.ok(!hasPicks(normalizeResult(recordToResult(plain), {})), 'no tab');
  assert.ok(!hasPicks(normalizeResult({ players: [{ playerId: 'a', enemyCards: [], relics: [] }] }, {})), 'a 临界 match nobody picked in: no tab');
});

test('the tab: a row a player and a column a pick, the picture cell in the grade\'s colour and the name; a pressed line opens its list row', () => {
  const players = normalizeResult({ players: [
    { playerId: 'a', seat: 0, name: 'A', enemyCards: [{ id: CARD1, round: 4 }, { id: CARD2, round: 7 }], relics: [{ id: RELIC1, round: 4 }, { id: RELIC2, round: 7 }] },
    { playerId: 'b', seat: 1, name: 'B', alive: false, enemyCards: [{ id: CARD1, round: 4 }], relics: [] },
  ] }, {}).players;
  const pressed = [];
  const table = PicksTable({ players, myId: 'a', onOpen: (x) => pressed.push(x) });
  const nodes = [...walk(table)];
  const rows = nodes.filter((n) => hasClass(n, 'rpk__row'));
  assert.equal(rows.length, 3, 'the head and a row a player');
  assert.deepEqual(textOf(rows[0]), ASCENSION_PICKS.map((p) => `第${p.round}-${p.to}回合`).join(''));
  assert.ok(hasClass(rows[1], 'is-mine') && !hasClass(rows[2], 'is-mine'));
  const lines = (row) => [...walk(row)].filter((n) => hasClass(n, 'rpk__line'));
  assert.deepEqual(lines(rows[1]).map((n) => n.props['data-pick']), [CARD1, RELIC1, CARD2, RELIC2], 'card over relic, pick after pick');
  assert.deepEqual(lines(rows[2]).map((n) => n.props['data-pick']), [CARD1], 'an eliminated player: what it took until then');
  assert.equal([...walk(rows[2])].filter((n) => hasClass(n, 'rpk__cell')).length, ASCENSION_PICKS.length, 'empty picks keep their column');
  const first = lines(rows[1])[0];
  assert.equal([...walk(first)].find((n) => hasClass(n, 'pickart')).props['data-grade'], enemyCard(CARD1).grade);
  assert.equal(textOf([...walk(first)].find((n) => hasClass(n, 'rpk__name'))), enemyCard(CARD1).name);
  assert.ok(!nodes.some((n) => hasClass(n, 'rpk__pop')), 'nothing open');
  lines(rows[1])[3].props.onClick();
  assert.deepEqual(pressed, [{ pid: 'a', pick: 1, kind: 'relic' }]);

  const open = [...walk(PicksTable({ players, myId: 'a', open: pressed[0], onOpen: (x) => pressed.push(x) }))];
  const pop = open.filter((n) => hasClass(n, 'rpk__pop'));
  assert.equal(pop.length, 1);
  assert.ok(hasClass(pop[0], 'buffs__list') && !hasClass(pop[0], 'is-up'), 'the list\'s own row, under the first player\'s row');
  assert.equal(textOf([...walk(pop[0])].find((n) => hasClass(n, 'buffs__kind'))), '藏品 / 第7回合获得');
  assert.ok(![...walk(pop[0])].some((n) => hasClass(n, 'buffs__now')), 'no value now: the match is over');
  const on = open.filter((n) => hasClass(n, 'rpk__line') && hasClass(n, 'is-on'));
  assert.deepEqual(on.map((n) => n.props['data-pick']), [RELIC2]);
  on[0].props.onClick();
  assert.equal(pressed.at(-1), null, 'the open line again closes it');
  const low = [...walk(PicksTable({ players, open: { pid: 'b', pick: 0, kind: 'enemyCard' } }))].find((n) => hasClass(n, 'rpk__pop'));
  assert.ok(hasClass(low, 'is-up'), 'the lower rows open upwards');
  assert.equal(textOf([...walk(low)].find((n) => hasClass(n, 'buffs__kind'))), '敌人强化卡 / 第4-6回合');
  assert.equal(textOf([...walk(PickRow({ kind: 'relic', id: RELIC1 }))].find((n) => hasClass(n, 'buffs__kind'))), '藏品', 'in the match: no round');

  const ko = JSON.stringify(JSON.parse(readFileSync(path.join(ROOT, 'public/i18n/ko.json'), 'utf8')));
  const en = JSON.parse(readFileSync(path.join(ROOT, 'public/i18n/en.json'), 'utf8'));
  for (const key of ['卡牌与藏品', '第{round}回合获得']) {
    assert.ok(en[key], `en: ${key}`);
    assert.ok(ko.includes(JSON.stringify(key)), `ko: ${key}`);
  }
});

test('the settlement view offers the tab after the others, and alone when the payload has no per-operator numbers', () => {
  const src = readFileSync(path.join(ROOT, 'public/js/screens/result.js'), 'utf8');
  assert.match(src, /charts \|\| picks \?/, 'tabs with the charts or the picks');
  assert.match(src, /picks \? \[\{ id: 'picks', label: t\('卡牌与藏品'\) \}\] : \[\]/);
  assert.match(src, /shownTab === 'picks' \? html`<\$\{PicksTab\}/);
});
