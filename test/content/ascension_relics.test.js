// test/content/ascension_relics.test.js — the relics of a 飞升 match (feat; shared/ascensionRelics.js, server/sim/content/
// relics.js; docs/rules/sim.md 「승천의 유물」): the table and its texts, a handler for every relic (or its place on the to-do
// list), and the way a relic reaches its handler — every battle spec the match builds, the prep-side dispatch.
// The picks themselves are test/match/ascension-picks.test.js's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ASCENSION_RELICS, ENEMY_RELIC_COOP_NOTE, ascensionRelic, relicDescParams } from '../../shared/ascensionRelics.js';
import { BATTLE_RELICS, PREP_RELICS, install } from '../../server/sim/content/relics.js';
import { checkTranslation, format } from '../../shared/i18n.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';
import { DataSource } from '../../server/sim/simdata.js';
import { DATA, makeMatch } from '../match/harness.js';

const pack = (lang) => JSON.parse(readFileSync(new URL(`../../public/i18n/${lang}.json`, import.meta.url), 'utf8'));
const of = (topic, ids) => ids.split(' ').map((id) => `rogue_${topic}_relic_${id}`);

/**
 * The relics that do nothing yet, by the code their effect touches. An entry leaves the list in the change that adds the
 * relic's handler; the feature stays hidden (shared/seasons.js HIDDEN_FEATURES) while one is left.
 */
const TODO = {
  // funds, LP, the shop, merges, ASPD from spent funds
  prep: [...of(1, 'r11 r30 n17 r33 r02 r13 r16 r28 q35 q26 q27 q28 q08'), ...of(2, 'grace_54'), ...of(3, 'fight_29')],
  // the numbers of the enemies (relic.weakensEnemies)
  enemies: [...of(1, 'a23 a26 a06 a02 a09 a03 a08 a24 m06 a07 a27 a25 a28 a04 a10'), ...of(2, 'fight_155 fight_42'), ...of(3, 'fight_26')],
  // what is settled as the battle starts
  constant: [...of(1, 'a20 a11 sp05 n05 q13 q14 a21 q16 a31 a13 a22 n04 q17 p10 n11 n18 m10'), ...of(2, 'fight_152 fight_132 fight_158'),
    ...of(3, 'book_5 book_6 fight_6 fight_8'), ...of(4, 'fight_20')],
  // follows neighbours, HP, blocking, distance, the skill being off
  conditional: [...of(1, 'q33 n14'), ...of(2, 'fight_140 fight_141'), ...of(3, 'fight_20'), ...of(4, 'book_5'),
    ...of(5, 'legacy_158 fight_17 blockg_1 blockg_2 legacy_156'), ...of(6, 'fight_14 fight_24 legacy_123 book_4 fight_9')],
  // set off by a kill, a skill, a hit, a dodge, a leak
  triggered: [...of(1, 'q29 q31 q22'), ...of(2, 'fight_131'), ...of(3, 'fight_4'), ...of(4, 'fight_30'),
    ...of(5, 'legacy_162 fight_2 legacy_144 legacy_145'), ...of(6, 'artifact_7 fight_4')],
  // barriers, shields, deployment
  deploy: [...of(1, 'n09 m05'), ...of(2, 'fight_129 fight_138 fight_139 fight_133'), ...of(3, 'fight_12 fight_13'),
    ...of(5, 'custog_8'), ...of(6, 'fight_7 fight_12 fight_8')],
  // new damage and statuses on enemies
  strikes: [...of(1, 'q25 n16'), ...of(2, 'fight_125 fight_126 fight_147 fight_82'), ...of(3, 'fight_30 fight_2'),
    ...of(5, 'fight_16 blockg_3'), ...of(6, 'artifact_6 fight_1 fight_2')],
};

test('every relic of the table has a handler or is on the to-do list, never both', () => {
  const done = new Set([...Object.keys(BATTLE_RELICS), ...Object.keys(PREP_RELICS)]);
  const todo = Object.values(TODO).flat();
  const table = ASCENSION_RELICS.map((r) => r.id);
  assert.equal(new Set(todo).size, todo.length, 'a relic is on the list once');
  assert.deepEqual([...done, ...todo].filter((id) => !table.includes(id)), [], 'no handler and no entry for a relic the table lacks');
  assert.deepEqual(todo.filter((id) => done.has(id)), [], 'these have a handler: take them off the to-do list');
  assert.deepEqual(table.filter((id) => !done.has(id) && !todo.includes(id)), [],
    'these relics do nothing: add a handler to server/sim/content/relics.js (docs/rules/sim.md 「승천의 유물」)');
  assert.deepEqual(TODO.enemies.filter((id) => !ascensionRelic(id).weakensEnemies), []);
});

test('the table: 111 relics, three grades, names of their own, texts whose numbers are the record\'s', () => {
  assert.deepEqual([1, 2, 3].map((g) => ASCENSION_RELICS.filter((r) => r.grade === g).length), [43, 35, 33]);
  for (const key of ['id', 'name']) assert.equal(new Set(ASCENSION_RELICS.map((r) => r[key])).size, 111, key);
  assert.equal(ASCENSION_RELICS.filter((r) => r.weakensEnemies).length, 18);
  const packs = { zh: null, en: pack('en'), ko: pack('ko') };
  for (const [lang, dict] of Object.entries(packs)) {
    if (dict) assert.ok(dict[ENEMY_RELIC_COOP_NOTE], lang);
    const seen = new Map();
    for (const r of ASCENSION_RELICS) {
      assert.match(r.id, /^rogue_[1-6]_relic_\w+$/);
      assert.ok(ascensionRelic(r.id) === r && Object.isFrozen(r) && Object.isFrozen(r.values));
      assert.ok(Object.values(r.values).every((v) => Number.isFinite(v) && v > 0), r.id);
      const params = relicDescParams(r);
      assert.ok(Object.keys(params).every((k) => k in r.values), `${r.id}: ${Object.keys(params)}`);
      if (dict) assert.ok(dict[r.name] && dict[r.desc] && checkTranslation(r.desc, dict[r.desc]).ok, `${lang}: ${r.name}`);
      const text = format(dict ? dict[r.desc] : r.desc, params, { lang });
      assert.doesNotMatch(text, /[{}]|undefined|NaN|\.\d{3}/, `${lang} ${r.id}: ${text}`);
      assert.ok(!seen.has(text), `${lang}: ${r.id} reads like ${seen.get(text)}`);
      seen.set(text, r.id);
    }
  }
  const text = (id) => format(ascensionRelic(id).desc, relicDescParams(ascensionRelic(id)));
  assert.equal(text('rogue_1_relic_q25'), '处于晕眩、冻结、束缚的敌人每秒受到1000点法术伤害，层数最高的核心盟约每有1层，该伤害+1.5%');
  assert.equal(text('rogue_6_relic_artifact_7'), '本局中每击倒1名敌人，所有干员最终攻击力+0.1%（最多+40%）');
});

const ASC = { mode: 'coop', humans: 2, difficulty: 'ABYSS', ruleset: 'ascension', ascension: 1, clientCombat: true };
const HEMOSTAT = { id: 'rogue_1_relic_a20', round: 4 }, SILENCE = { id: 'rogue_1_relic_a10', round: 4 };
const wire = (spec) => JSON.parse(JSON.stringify(spec));

test('co-op: every battle of the match carries what its players hold — the round, the stats preview, 联防 with the leaker\'s, the leaders', () => {
  const h = makeMatch({ seed: 7, ...ASC });
  h.start().toPrep(4);
  const { m } = h;
  const [a, b] = m.alivePlayers();
  for (const p of [a, b]) { p.personalChoice = null; p.bounties = []; p.enemyCards = [{ id: 'asc1_1_bleed', round: 4 }]; }
  assert.ok(!('relics' in m._normalOpts(a).flags), 'nobody holds one: the spec is what it was');
  // the stats preview: a relic taken during the prep is no cached answer
  let previews = 0;
  const newBattle = m.newBattle;
  m.newBattle = function (o) { previews++; assert.deepEqual(o.flags.relics, a.relics.length ? { [a.playerId]: a.relics } : undefined); return newBattle.call(this, o); };
  m._unitStatsOf(a);
  a.relics = [{ ...HEMOSTAT }];
  m._unitStatsOf(a);
  m._unitStatsOf(a);
  assert.equal(previews, 2);
  m.newBattle = newBattle;
  b.relics = [{ ...SILENCE }];
  assert.deepEqual([a, b].map((p) => m._normalOpts(p).flags.relics), [{ [a.playerId]: [HEMOSTAT] }, { [b.playerId]: [SILENCE] }]);
  // the second player's field is empty: it is the helper of the first one's leaks
  const waveFor = m.waveFor;
  m.waveFor = function (ps) { const w = waveFor.call(this, ps); return ps === b && w ? { ...w, spawns: [], actions: [] } : w; };
  h.drive(() => m.phase === 'UNITE');
  assert.deepEqual([m.unitePlan.helpers, m.unitePlan.leakers].map((l) => l.map((p) => p.playerId)), [[b.playerId], [a.playerId]]);
  const spec = wire(m.fields[0].spec);
  assert.deepEqual(spec.flags.relics, { [b.playerId]: [SILENCE], [a.playerId]: [HEMOSTAT] });

  // in the battle: each holder's relics, the leaker without a board; one that throws does not stop the next
  const battle = createBattleFromSpec(spec, new DataSource(DATA, null), { recordEvents: false, quiet: true });
  const ran = [];
  install(battle, {
    [SILENCE.id]: () => { throw new Error('a faulty relic'); },
    [HEMOSTAT.id]: (bt, { playerId, player, relic, held }) => ran.push([bt === battle, playerId, player, relic === ascensionRelic(HEMOSTAT.id), held.round]),
  });
  assert.deepEqual(ran, [[true, a.playerId, null, true, 4]]);
  const seen = [];
  install(battle, { [SILENCE.id]: (bt, { player }) => seen.push(player.playerId) });
  assert.deepEqual(seen, [b.playerId]);

  // the leader field of the pair
  m.waveFor = waveFor;
  for (const p of [a, b]) p.lp = 400;
  h.drive(() => m.phase === 'FINAL_ASSAULT');
  assert.equal(m.phase, 'FINAL_ASSAULT');
  const flags = m.fields[0].spec.flags;
  assert.deepEqual(Object.keys(flags.relics), m.fields[0].players);
  for (const p of [a, b]) {
    assert.equal(p.relics.length, 3, 'the two later picks');
    assert.deepEqual(wire(flags.relics[p.playerId]), p.relics);
  }
});

test('a relic\'s prep handler runs for its holder alone, with the record it holds', () => {
  const h = makeMatch({ seed: 7, ...ASC });
  h.start().toPrep(4);
  const { m } = h;
  const [a, b] = m.alivePlayers();
  const reg = m.dispatcher.registry, key = `relic:${HEMOSTAT.id}`, had = reg.get(key), calls = [];
  reg.relic(HEMOSTAT.id, { onRefresh: (ctx) => { calls.push([ctx.playerId, ctx.source.key, ctx.source.relic?.id, ctx.source.held]); } });
  try {
    a.relics = [{ ...HEMOSTAT }];
    for (const p of [a, b]) m.dispatch(p, 'onRefresh', { free: true });
  } finally { if (had) reg.register(key, had); else reg._h.delete(key); }
  assert.deepEqual(calls, [[a.playerId, key, HEMOSTAT.id, HEMOSTAT]]);
});

test('a match that is no 飞升 one: no flag in its battle spec', () => {
  const h = makeMatch({ seed: 7, mode: 'solo', difficulty: 'ABYSS' });
  h.start().toPrep(4);
  const opts = h.m._normalOpts(h.m.order[0]);
  assert.ok(!('relics' in opts.flags) && !('relics' in buildBattleSpec({ ...opts, data: h.m.ds }).flags));
});
