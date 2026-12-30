// What a player holds in a 临界 match, shown in the match (docs/rules/ui.md 「임계 판 안 표시」, maintainer decision
// 2026-12-24): the server's views carry the value now of the relics that add up (server/sim/content/relics.js relicNow,
// the numbers the battle itself reads), the browser reads the card that plays now and the relics (ui/ascensionPicks.js
// heldPicks) and draws them as rows of the active-effects list and as cells of the 队员信息 dialog.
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
const { heldPicks, relicNowText, PenCardBand, PickRow } = await import('../../public/js/ui/ascensionPicks.js');
const { PlayerDetail } = await import('../../public/js/ui/playerDetail.js');
const { ascensionRelic } = await import('../../shared/ascensionRelics.js');
const { enemyCard } = await import('../../shared/ascensionCards.js');
const { data } = await import('../../public/js/data.js');
await data.loadAll('bands', 'assets', 'enemies');

const ASC = { mode: 'solo', difficulty: 'ABYSS', ruleset: 'ascension', ascension: 1 };
const FRISTON = 'rogue_3_relic_fight_29', COIN = 'rogue_1_relic_q26', GRUDGES = 'rogue_6_relic_artifact_7', HARP = 'rogue_5_relic_legacy_162';
const SURVIVOR = 'rogue_2_relic_fight_158', TIME = 'rogue_1_relic_q35', PLAIN = 'rogue_1_relic_a20';

function* walk(v) {
  if (Array.isArray(v)) { for (const x of v) yield* walk(x); return; }
  if (!v || typeof v !== 'object') return;
  yield v;
  if (typeof v.type === 'function' && /^(PickRow|PickArt|GradeMark)$/.test(v.type.name)) yield* walk(v.type(v.props));
  yield* walk(v.props?.children);
}
const hasClass = (v, c) => typeof v?.props?.class === 'string' && v.props.class.split(/\s+/).includes(c);
const textOf = (v) => (v == null || v === false ? '' : typeof v !== 'object' ? String(v) : Array.isArray(v) ? v.map(textOf).join('') : textOf(v.props?.children));

test('the views carry the value now of the relics that add up, from the holder\'s record; nothing for the others or outside 临界', () => {
  const h = makeMatch({ seed: 7, ...ASC });
  h.start().toPrep(4);
  const ps = h.ps('p_0');
  ps.relics = [];
  for (const id of [PLAIN, FRISTON, COIN]) h.m.takeRelic(ps, ascensionRelic(id));
  assert.deepEqual(h.m.ascensionView(ps).relicNow, {
    [FRISTON]: { stat: 'aspd', value: 0, n: 0, max: 5 },
    [COIN]: { stat: 'aspd', value: ascensionRelic(COIN).values.aspd * Math.floor(ps.round.spent / ascensionRelic(COIN).values.funds) },
  }, 'a relic that does not add up has no entry');
  ps.relics.find((r) => r.id === FRISTON).perfects = 3;
  ps.round.spent = 7;
  ps.dirty();
  h.flushAll();
  const priv = h.lastTo('p_0', 'm.private');
  assert.deepEqual(priv.relicNow, { [FRISTON]: { stat: 'aspd', value: 45, n: 3, max: 5 }, [COIN]: { stat: 'aspd', value: 6 } });
  assert.deepEqual(h.m.publicView().players[0].relicNow, priv.relicNow, 'the row of m.public says the same (the 队员信息 dialog)');
  ps.funds = 10;
  assert.ok(ps.spend(6));
  h.flushAll();
  assert.equal(h.bc.findLast((x) => x.t === 'm.public').players[0].relicNow[COIN].value, 12, 'a payment sends m.public too (markPrivate): the teammates\' rows follow it');

  ps.relics = [{ id: GRUDGES, round: 4, kills: 187 }, { id: HARP, round: 4, lost: 8 }, { id: SURVIVOR, round: 2 }, { id: TIME, round: 4 }];
  let now = h.m.ascensionView(ps).relicNow;
  assert.deepEqual(now[GRUDGES], { stat: 'atk', value: ascensionRelic(GRUDGES).values.atk * 187 }, 'the knock-outs alone: the fixed final ATK is not part of it');
  assert.deepEqual(now[HARP], { stat: 'atkFinal', value: ascensionRelic(HARP).values.atkFinal * 8 });
  assert.deepEqual(now[SURVIVOR], { stat: 'atkDef', value: 0.2 + 0.2 * 2 }, 'a step per round since the pick');
  assert.ok(!(TIME in now), '“时光之末” says nothing until it is used');
  ps.relics[3].used = true;
  ps.relics[1].lost = 99;
  now = h.m.ascensionView(ps).relicNow;
  assert.deepEqual([now[TIME], now[HARP].value], [{ used: true }, ascensionRelic(HARP).values.max], 'used; the cap of the relic');
  ps.relics = [{ id: PLAIN, round: 4 }];
  assert.ok(!('relicNow' in h.m.ascensionView(ps)), 'no key without such a relic');

  const plain = makeMatch({ seed: 7, mode: 'solo', difficulty: 'ABYSS' });
  plain.start().toPrep(2);
  assert.deepEqual(plain.m.ascensionView(plain.ps('p_0')), {}, 'any other match: nothing');
});

test('heldPicks: the card of the round\'s pick, the last pick\'s in a leaders\' round, the relics with their values; null outside 临界 or with nothing held', () => {
  const pub = { round: 11, bossRound: 14, hiddenRound: 15 };
  const holder = { enemyCards: ['asc1_1_bleed', 'asc3_2_delay'], relics: [FRISTON, PLAIN, 'no_such'], relicNow: { [FRISTON]: { stat: 'aspd', value: 45, n: 3, max: 5 } } };
  const held = heldPicks(holder, pub);
  assert.equal(held.card.id, 'asc3_2_delay', 'round 11 is the third pick\'s');
  assert.deepEqual(held.relics.map((r) => [r.relic.id, r.now?.value ?? null]), [[FRISTON, 45], [PLAIN, null]], 'an unknown id is dropped');
  assert.equal(held.size, 3);
  assert.equal(heldPicks(holder, { ...pub, round: 5 }).card.id, 'asc1_1_bleed');
  assert.equal(heldPicks(holder, { ...pub, round: 3 }).card, null);
  assert.deepEqual([14, 15].map((round) => heldPicks(holder, { ...pub, round }).card?.pick), [3, 3], 'the Final Assault and the Hidden Core: the last pick\'s, on the escorts');
  assert.equal(heldPicks({ ...holder, enemyCards: ['asc1_1_bleed'], relics: [] }, { ...pub, round: 14 }), null, 'a leaders\' round without the last pick\'s card: nothing held');
  assert.equal(heldPicks({ bandId: 'x' }, pub), null, 'no fields: not a 临界 match');
  assert.equal(heldPicks({ enemyCards: [], relics: [] }, pub), null);
  assert.equal(heldPicks(null, pub), null);
});

test('a leader round\'s prep: the card\'s row and band say what the cards make of the leaders\' HP, from the match\'s own messages', () => {
  const lineOf = (v, cls) => { const n = [...walk(v)].filter((x) => hasClass(x, cls)); assert.ok(n.length < 2); return n.length ? textOf(n[0]) : null; };
  const lines = (held) => {
    const row = lineOf(PickRow({ kind: 'enemyCard', id: held.card.id, solo: held.solo, worth: held.leaderHp }), 'buffs__now');
    assert.equal(lineOf(PenCardBand({ id: held.card.id, solo: held.solo, worth: held.leaderHp }), 'penband__now'), row, 'the band says the same');
    return row;
  };
  const prep = (opts, cards) => {
    const h = makeMatch({ seed: 7, ...ASC, ...opts });
    h.start();
    // (LP kept up: the empty boards of these seats would lose the match on the way)
    h.drive(() => { for (const ps of h.m.alivePlayers()) ps.lp = 30; return h.m.phase === 'PREP' && h.m.round === h.m.gd.bossRound; }, { ready: true });
    h.m.alivePlayers().forEach((ps, i) => { ps.enemyCards = cards[i].map((id, k) => ({ id, round: [4, 7, 10][k] })); ps.dirty(); });
    h.m.markPublic();
    h.flushAll();
    return { h, priv: h.lastTo('p_0', 'm.private'), pub: h.bc.findLast((x) => x.t === 'm.public') };
  };
  const weak = ['asc1_1_bleed', 'asc2_1_bleed', 'asc3_1_bleed'], some = ['asc1_2_upgrade', 'asc2_3_delay', 'asc3_2_upgrade'];
  const solo = prep({}, [some]);
  assert.equal(lines(heldPicks(solo.priv, solo.pub)), '当前领袖生命值+15%（3张卡合计）');
  const none = prep({}, [weak]);
  assert.equal(lines(heldPicks(none.priv, none.pub)), null, 'no gain: no line');
  const { priv, pub } = prep({ mode: 'coop', humans: 2 }, [some, weak]);
  assert.equal(lines(heldPicks(priv, pub)), '当前领袖生命值+11.8%（存活全队平均，自己的卡+25%）');
  assert.equal(lines(heldPicks(pub.players[1], pub, { mine: false })), '当前领袖生命值+11.8%（存活全队平均，该博士的卡+0%）', 'a teammate\'s board');
  assert.equal(heldPicks({ ...priv, leaderHp: undefined }, pub).leaderHp, null, 'a player who is out: the cards count no more');
  const ko = readFileSync(path.join(ROOT, 'public/i18n/ko.json'), 'utf8'), en = JSON.parse(readFileSync(path.join(ROOT, 'public/i18n/en.json'), 'utf8'));
  for (const key of ['当前领袖生命值+{value}%（{n}张卡合计）', '当前领袖生命值+{value}%（存活全队平均，自己的卡+{own}%）', '当前领袖生命值+{value}%（存活全队平均，该博士的卡+{own}%）']) {
    assert.ok(en[key], `en: ${key}`);
    assert.ok(ko.includes(JSON.stringify(key)), `ko: ${key}`);
  }
});

test('a value now in words and as the corner figure', () => {
  assert.deepEqual(relicNowText({ stat: 'aspd', value: 45, n: 3, max: 5 }), { text: '当前攻击速度+45（3/5次）', short: '+45' });
  assert.deepEqual(relicNowText({ stat: 'aspd', value: 15 }), { text: '当前攻击速度+15', short: '+15' });
  assert.deepEqual(relicNowText({ stat: 'atk', value: 0.374 }), { text: '当前攻击力+37.4%', short: '+37%' });
  assert.deepEqual(relicNowText({ stat: 'atkFinal', value: 0.16 }), { text: '当前最终攻击力+16%', short: '+16%' });
  assert.deepEqual(relicNowText({ stat: 'atkDef', value: 1 }), { text: '当前最终攻击力与防御力+100%', short: '+100%' });
  assert.deepEqual(relicNowText({ used: true }), { text: '已使用', short: null });
  assert.deepEqual([relicNowText(null), relicNowText({ stat: 'other', value: 1 })], [null, null]);
  const ko = JSON.parse(readFileSync(path.join(ROOT, 'public/i18n/ko.json'), 'utf8'));
  const en = JSON.parse(readFileSync(path.join(ROOT, 'public/i18n/en.json'), 'utf8'));
  for (const key of ['当前攻击速度+{value}', '当前攻击力+{value}%', '当前最终攻击力+{value}%', '当前最终攻击力与防御力+{value}%', '{text}（{n}/{max}次）', '已使用']) {
    assert.ok(en[key], `en: ${key}`);
    assert.ok((ko.ui ?? ko)[key] ?? JSON.stringify(ko).includes(JSON.stringify(key)), `ko: ${key}`);
  }
});

test('the list row: the picture cell and bars of the grade, what it is, what it does, a relic\'s value under it', () => {
  const card = enemyCard('asc3_2_delay');
  const row = PickRow({ kind: 'enemyCard', id: card.id });
  const nodes = [...walk(row)];
  assert.ok(hasClass(row, 'buffs__row'), 'a row of the active-effects list');
  assert.equal(nodes.find((n) => hasClass(n, 'pickart'))?.props['data-grade'], card.grade);
  assert.equal(nodes.filter((n) => hasClass(n, 'gmark')).length, 1);
  assert.equal(textOf(nodes.find((n) => hasClass(n, 'buffs__kind'))), '敌人强化卡 / 第10-13回合');
  assert.ok(textOf(nodes.find((n) => hasClass(n, 'buffs__desc'))).startsWith('赋予部分敌人（预览中标为「赋予」）'));
  assert.ok(!nodes.some((n) => hasClass(n, 'buffs__now')));

  const relic = [...walk(PickRow({ kind: 'relic', id: FRISTON, now: { stat: 'aspd', value: 45, n: 3, max: 5 } }))];
  assert.equal(textOf(relic.find((n) => hasClass(n, 'buffs__kind'))), '藏品');
  assert.equal(textOf(relic.find((n) => hasClass(n, 'buffs__now'))), '当前攻击速度+45（3/5次）');
  assert.ok(!/\{\w+\}/.test(textOf(relic.find((n) => hasClass(n, 'buffs__desc')))), 'the description\'s numbers are filled in');
  assert.ok(![...walk(PickRow({ kind: 'relic', id: PLAIN }))].some((n) => hasClass(n, 'buffs__now')), 'no line for a relic that does not add up');
  assert.equal(PickRow({ kind: 'relic', id: 'no_such' }), null);
});

test('the 队员信息 dialog: a 临界 match\'s rows get the cells once anyone holds something, any other match none', () => {
  const players = [
    { playerId: 'p_0', name: 'A', alive: true, shopLevel: 3, bonds: [], lineup: [], enemyCards: ['asc3_2_delay'], relics: [FRISTON], relicNow: { [FRISTON]: { stat: 'aspd', value: 45 } } },
    { playerId: 'p_1', name: 'B', alive: true, shopLevel: 3, bonds: [], lineup: [], enemyCards: [], relics: [] },
  ];
  const geo = { left: -8, top: -10, width: 900, height: 200, k: 1,
    rows: [{ top: -10, height: 100, hole: 98, at: 10, ah: 80 }, { top: 90, height: 100, hole: 98, at: 10, ah: 80 }] };
  const picksOf = (v) => [...walk(v)].filter((n) => n.type?.name === 'Picks');
  const cells = picksOf(PlayerDetail({ players, myId: 'p_0', geo, pub: { round: 11, bossRound: 14, hiddenRound: 15 } }));
  assert.equal(cells.length, 2, 'every row has the part, so the rows line up');
  assert.deepEqual([cells[0].props.held.card.id, cells[0].props.held.relics[0].now.value, cells[1].props.held], ['asc3_2_delay', 45, null]);
  assert.deepEqual([cells[0].props.up, cells[1].props.up], [false, true], 'the lower rows open their row upwards');
  assert.equal(picksOf(PlayerDetail({ players: players.map(({ enemyCards, relics, relicNow, ...p }) => p), myId: 'p_0', geo, pub: { round: 11 } })).length, 0);
  assert.equal(picksOf(PlayerDetail({ players: players.map((p) => ({ ...p, enemyCards: [], relics: [] })), myId: 'p_0', geo, pub: { round: 3 } })).length, 0, 'before the first pick');
  const css = readFileSync(path.join(ROOT, 'public/css/player-detail.css'), 'utf8');
  assert.match(css, /\.pdetail__pick::before \{[^}]*height: max\(100%, var\(--tap-min\)\)/, 'the press area of a cell reaches --tap-min (44 px)');
});
