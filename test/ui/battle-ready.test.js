// The 规程 「协议启动！」 VS screen (public/js/ui/battleReady.js, docs/rules/ui.md 「협의 가동 VS 화면」): the hand table of
// 特训敌人 type → enemy (shared/battleReady.js) kept whole against the season's factions, every card operator's body with
// a battle Front Idle, the server's players[].card on the real match path (the waiting room's default card), and who the
// screen draws (humans only, the leader then the types but 特异).
import { describe, test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startServer } from '../../server/index.js';
import { TestClient } from '../helpers/wsClient.js';
import { getData } from '../../server/data.js';
import { VS_TYPE_ENEMIES, VS_SKIP_TYPE, vsTypeEnemies } from '../../shared/battleReady.js';
import { cardPool, defaultCard, hash32 } from '../../shared/cardOperators.js';

const json = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const SEASON = 'act3autochess';
const RULES = 'docs/rules/ui.md 「협의 가동 VS 화면」';
const assets = json('data/assets.json');
const cards = json('data/cards.json');
const factions = json(`data/seasons/${SEASON}/factions.json`);

describe('the VS type → enemy table (shared/battleReady.js)', () => {
  test('every 特训敌人 type of the season has its enemy, from its pool, with a battle Spine; no key the season lacks', () => {
    const table = VS_TYPE_ENEMIES[SEASON];
    const types = Object.keys(factions.types).filter((k) => k !== VS_SKIP_TYPE);
    assert.ok(types.length >= 8, `${types.length} types`);
    for (const k of types) {
      const id = table[k];
      assert.ok(id, `type ${k} of ${SEASON} factions.json has no VS enemy in shared/battleReady.js VS_TYPE_ENEMIES — pick one of its pool (${RULES})`);
      assert.ok(factions.types[k].pool.includes(id), `${k} → ${id} is not in that type's pool any more (${RULES})`);
      const e = assets.enemies[id];
      assert.ok(e && (e.spine || e.spineLocal), `${k} → ${id} has no battle Spine in data/assets.json (spine | spineLocal) (${RULES})`);
    }
    for (const k of Object.keys(table)) {
      assert.ok(Object.hasOwn(factions.types, k), `VS_TYPE_ENEMIES has ${k}, which ${SEASON} factions.json no longer has — the season's table changed (${RULES})`);
    }
    assert.equal(vsTypeEnemies('act2autochess'), null, '盟约 keeps the older 协议启动！ screen');
  });
});

describe('the card operators\' bodies (cards.json `body`, data/assets.json)', () => {
  test('every 规程 card operator — pool and picks — fights as a body with a battle Front Idle', () => {
    const list = cards.operators.filter((o) => o.seasons.includes(SEASON));
    assert.ok(list.length > 100, `${list.length} card operators`);
    let amiya = false;
    for (const o of list) {
      const body = o.body || o.charId;
      const idle = assets.chars[body]?.spine?.front?.anims?.idle;
      assert.ok(idle, `${o.charId} (body ${body}): no battle Front Idle in data/assets.json — the VS screen draws the card operator; `
        + `a card-only one gets its Front model from tools/assets/plan.mjs cardOperators (${RULES})`);
      if (o.charId === 'char_002_amiya') { amiya = true; assert.equal(body, 'char_1037_amiya3', '阿米娅 fights as her 规程 form (chess tmplId)'); }
    }
    assert.ok(amiya, '阿米娅 (a body unlike its charId) was checked');
  });
});

describe('who the screen draws (public/js/ui/battleReady.js)', () => {
  let mod;
  before(async () => { mod = await import('../../public/js/ui/battleReady.js'); });

  test('the humans only, at most four, in order; a player\'s card is the server\'s, else the seat card\'s default', () => {
    const players = [{ playerId: 'p1', isBot: false }, { playerId: 'ai_2', isBot: true }, { playerId: 'p3' }, { playerId: 'p4' }, { playerId: 'p5' }, { playerId: 'p6' }];
    assert.deepEqual(mod.vsPeople(players).map((p) => p.playerId), ['p1', 'p3', 'p4', 'p5']);
    assert.equal(mod.vsCard({ playerId: 'p1', card: 'char_291_aglina' }, cards, SEASON).charId, 'char_291_aglina');
    const pool = cardPool(cards.operators, SEASON);
    assert.equal(mod.vsCard({ playerId: 'p9' }, cards, SEASON).charId, pool[hash32('p9') % pool.length].charId);
  });

  test('the leader first, then the types but 特异, each as its table enemy', () => {
    const gd = { boss: (id) => (id === 'boss_11' ? { enemyKey: 'enemy_9029_acfnc', name: '가상적: 기계' } : null),
      factions: { types: { DOT: { name: '특훈 적 - 지속', icon: 'dot_icon' }, TIMES: { name: '특훈 적 - 빈도', icon: 'times_icon' } } } };
    const list = mod.vsEnemyList({ bossId: 'boss_11', factions: ['SPECIAL', 'DOT', { type: 'TIMES' }] }, gd, SEASON);
    assert.deepEqual(list.map((e) => [e.enemy, e.leader, e.icon]), [['enemy_9029_acfnc', true, 'autochess_icon_boss'],
      ['enemy_9006_actoxi', false, 'dot_icon'], ['enemy_9010_acpupp', false, 'times_icon']]);
  });
});

describe('the work ahead of BATTLE_CHECK (public/js/ui/beforeBattle.js)', () => {
  test('a warmer runs in the briefing, the draft and 确定自选编队 — not in BATTLE_CHECK or later — and stops when told', async () => {
    const { beforeBattle } = await import('../../public/js/ui/beforeBattle.js');
    const { store, emptyMatch } = await import('../../public/js/store.js');
    const seen = [];
    const at = (phase) => store.set({ match: { ...emptyMatch(), public: { phase } } });
    at('INFO_CHECK');
    const stop = beforeBattle((s) => seen.push(s.match.public?.phase));
    assert.deepEqual(seen, ['INFO_CHECK'], 'a warmer registered inside a step runs at once (docs/rules/ui.md 「협의 가동 VS 화면」)');
    for (const p of ['BAND_DRAFT', 'DIY_CHOOSE', 'BATTLE_CHECK', 'ROUND_START', 'PREP']) at(p);
    assert.deepEqual(seen, ['INFO_CHECK', 'BAND_DRAFT', 'DIY_CHOOSE'], 'only the steps before BATTLE_CHECK warm: the screens BATTLE_CHECK opens run then');
    stop();
    at('INFO_CHECK');
    assert.equal(seen.length, 3, 'a stopped warmer is not called again');
    store.set({ match: emptyMatch() });
  });
});

describe('m.public players[].card on the real match path (server/lobby.js matchCard)', () => {
  let srv;
  let url;
  let open = [];
  const errors = [];
  const log = { info() {}, warn() {}, debug() {}, error: (...a) => errors.push(a.map(String).join(' ')) };
  const W = 6000;

  before(async () => {
    srv = await startServer({ port: 0, host: '127.0.0.1', log, seasons: ['act2autochess', SEASON] });
    url = `ws://127.0.0.1:${srv.port}/ws`;
  });
  afterEach(async () => {
    await Promise.all(open.map((c) => c.terminate().catch(() => {})));
    open = [];
  });
  after(async () => {
    await srv?.close();
    assert.deepEqual(errors, [], 'no server errors logged');
  });

  /** A solo 规程 match of a player with card `card` ('' none): its m.public row. */
  const soloRow = async (name, card) => {
    const c = await TestClient.connect(url);
    open.push(c);
    const w = await c.hello(name);
    if (card) assert.equal((await c.request({ t: 'room.card', charId: card }, W)).t, 'ok');
    assert.equal((await c.request({ t: 'room.create', mode: 'solo', difficulty: 'NORMAL', ruleset: 'classic', season: SEASON }, W)).t, 'ok');
    const st = await c.waitFor('room.state', (s) => s.hostId === w.playerId, W);
    assert.equal(srv.lobby.getRoom(st.code).season, SEASON);
    assert.equal((await c.request({ t: 'room.start' }, W)).t, 'ok');
    const pub = await c.waitFor('m.public', (p) => p.players?.some((x) => x.playerId === w.playerId), W);
    return { id: w.playerId, row: pub.players.find((x) => x.playerId === w.playerId) };
  };

  test('no card picked: the default card of the room\'s season — the one the waiting room\'s seat card shows', async () => {
    const { id, row } = await soloRow('A', '');
    const want = defaultCard(cardPool(getData().cards.operators, SEASON), id);
    assert.ok(want, 'the season has a default card pool');
    assert.equal(row.card, want.charId, 'players[].card = shared/cardOperators.js defaultCard (public/js/ui/seatArt.js seatOperator draws the same)');
  });

  test('a picked card rides into the match as it is', async () => {
    const pick = cards.operators.find((o) => o.seasons.includes(SEASON) && o.pool.length === 0)?.charId;
    assert.ok(pick, 'a pickable operator outside the default pool');
    const { row } = await soloRow('B', pick);
    assert.equal(row.card, pick);
  });
});
