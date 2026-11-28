// The 规程 「协议启动！」 VS screen (public/js/ui/battleReady.js, docs/rules/ui.md 「협의 가동 VS 화면」): the hand table of
// 特训敌人 type → enemy (shared/battleReady.js) kept whole against the season's factions, every card operator's body with
// a battle Front Idle, the server's players[].card on the real match path (the waiting room's default card), and who the
// screen draws (humans only — up to eight, five or more in two rows and two card columns —, the leader then the types
// but 特异).
import { describe, test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { startServer } from '../../server/index.js';
import { TestClient } from '../helpers/wsClient.js';
import { getData } from '../../server/data.js';
import { VS_TYPE_ENEMIES, VS_SKIP_TYPE, vsTypeEnemies } from '../../shared/battleReady.js';
import { cardPool, defaultCard, hash32 } from '../../shared/cardOperators.js';

const STATE_FILM = new URL('../../public/assets/local/season/act3autochess/battleready/film_autochess_battle_ready_state.json', import.meta.url);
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

  test('the humans only, at most eight, in order; a player\'s card is the server\'s, else the seat card\'s default', () => {
    const players = [{ playerId: 'p1', isBot: false }, { playerId: 'ai_2', isBot: true }, { playerId: 'p3' }, { playerId: 'p4' }, { playerId: 'p5' }, { playerId: 'p6' }];
    assert.deepEqual(mod.vsPeople(players).map((p) => p.playerId), ['p1', 'p3', 'p4', 'p5', 'p6']);
    const nine = [{ playerId: 'ai_0', isBot: true }, ...Array.from({ length: 9 }, (_, i) => ({ playerId: `h${i + 1}` }))];
    assert.deepEqual(mod.vsPeople(nine).map((p) => p.playerId), ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8'], 'an 8-seat room: eight, the ninth left out');
    assert.equal(mod.vsCard({ playerId: 'p1', card: 'char_291_aglina' }, cards, SEASON).charId, 'char_291_aglina');
    const pool = cardPool(cards.operators, SEASON);
    assert.equal(mod.vsCard({ playerId: 'p9' }, cards, SEASON).charId, pool[hash32('p9') % pool.length].charId);
  });

  // five or more people (docs/rules/ui.md 「협의 가동 VS 화면」 「칸에 드는 사람」): a back row and a second card column
  test('five or more people: the back row root_5… (half a slot right, one slot up, 0.8), two card columns; four keep the official layout', () => {
    // the prefab's player slots (film order: root_4 first, so root_1 lies on top), group_player 510 wide from x 0
    const slot = (i, x) => ({ p: `group_spine/group_player/root_${i}`, active: true, amin: [0.5, 0.5], amax: [0.5, 0.5], pos: [x, -113], size: [100, 100], piv: [0.5, 0.5], scale: [1, 1] });
    const prefab = [{ p: 'group_spine', pos: [0, 0], size: [0, 0], scale: [1, 1] }, { p: 'group_spine/group_player', pos: [0, 0], size: [510, 386], scale: [1, 1] },
      slot(4, 148), slot(3, 48), slot(2, -52), slot(1, -152), { p: 'group_spine/group_enemy', pos: [0, 0], size: [510, 386], scale: [1, 1] }];
    const real = existsSync(STATE_FILM) ? JSON.parse(readFileSync(STATE_FILM, 'utf8')).nodes : null;
    if (real) { // the extracted film has the same four slots (absent without the local extracts: the hand copy above runs)
      const rows = (ns) => ns.filter((n) => n.p.startsWith('group_spine/group_player/')).map((n) => [n.p, n.pos, n.size, n.scale]);
      assert.deepEqual(rows(real), rows(prefab), 'film_autochess_battle_ready_state: the player slots root_1…4');
    }
    for (const nodes0 of real ? [prefab, real] : [prefab]) {
      const copy = JSON.stringify(nodes0);
      assert.deepEqual(mod.vsBackNodes(nodes0, 4), nodes0, 'four people: the nodes as they are');
      const nodes = mod.vsBackNodes(nodes0, 8);
      assert.equal(JSON.stringify(nodes0), copy, 'the shared film is not changed');
      assert.equal(nodes.length, nodes0.length + 4);
      const at = (p) => nodes.findIndex((n) => n.p === p);
      const fronts = [1, 2, 3, 4].map((i) => at(`group_spine/group_player/root_${i}`));
      for (let i = 5; i <= 8; i++) {
        const b = nodes[at(`group_spine/group_player/root_${i}`)], f = nodes[at(`group_spine/group_player/root_${i - 4}`)];
        assert.deepEqual([b.pos[0] - f.pos[0], b.pos[1] - f.pos[1], ...b.scale, ...b.size, ...b.amin, ...b.piv], [50, 100, 0.8, 0.8, ...f.size, ...f.amin, ...f.piv], `root_${i}`);
        // the slot centre (= the feet): group_player's centre 255 + pos — front 103 / 203 / 303 / 403, back 153 / 253 / 353 / 453
        assert.equal(255 + b.pos[0], 153 + (i - 5) * 100, `root_${i} centre`);
        assert.ok(fronts.every((j) => at(`group_spine/group_player/root_${i}`) < j), `root_${i} drawn under the front row`);
      }
      const back6 = mod.vsBackNodes(nodes0, 6).filter((n) => /group_player\/root_[5-8]$/.test(n.p)).map((n) => n.p).sort();
      assert.deepEqual(back6, ['group_spine/group_player/root_5', 'group_spine/group_player/root_6'], 'six people: two back slots');
    }
    assert.deepEqual(mod.VS_BACK, { dx: 50, dy: 100, k: 0.8 });
    // the cards: one column of rows; with five or more the second column follows the first column's names
    const cardNodes = [{ p: '', pos: [0, 0], size: [206, 60], amin: [0, 0], amax: [0, 0], piv: [0.5, 0.5], scale: [1, 1] },
      { p: 'group_left', pos: [0, 0], size: [206, 60], amin: [0.5, 0.5], amax: [0.5, 0.5], piv: [0.5, 0.5], scale: [1, 1] },
      { p: 'group_left/text_name', pos: [-48, 7], size: [226.5, 28], amin: [0.5, 0.5], amax: [0.5, 0.5], piv: [0, 0.5], scale: [1, 1], text: { size: 19, align: 3 } },
      { p: 'group_left/card_deco_left', pos: [-9, -11], size: [76, 12], amin: [0.5, 0.5], amax: [0.5, 0.5], piv: [0.5, 0.5], scale: [1, 1] }];
    const CARD_FILM = new URL('film_autochess_ready_name_card_item.json', STATE_FILM);
    const realCard = existsSync(CARD_FILM) ? JSON.parse(readFileSync(CARD_FILM, 'utf8')).nodes : null;
    for (const ns of realCard ? [cardNodes, realCard] : [cardNodes]) {
      assert.deepEqual(mod.vsCardGeom(ns), { nameLeft: 55, nameBox: 226.5, nameSize: 19, decoRight: 132 }, 'the card film: name at 55, 226.5 wide, 19; decoration to 132');
    }
    const g = mod.vsCardGeom(cardNodes);
    assert.equal(mod.vsColumnLeft(g, 19, 226.5), 281.5, 'at most the name box\'s right end (the 12-character limit)');
    assert.equal(mod.vsColumnLeft(g, 19, 300), 281.5);
    assert.equal(mod.vsColumnLeft(g, 19, 120), 55 + 120 + 5, 'the widest name\'s end + the list\'s left padding');
    assert.equal(mod.vsColumnLeft(g, 19, 20), 132 + 5, 'never over the first column\'s decoration');
    assert.equal(mod.vsColumnLeft(g, 14, 120), 55 + 120 + 5, 'a name size under the prefab\'s counts as the prefab\'s');
    const k = 25.85 / 19; // a phone: the name grown to 14 px = 25.85 units
    assert.ok(Math.abs(mod.vsColumnLeft(g, 25.85, 226.5) - (55 + 226.5 * k)) < 1e-9 && Math.abs(55 + 226.5 * k - 363.2) < 0.1, 'a phone: at most 363');
    assert.ok(Math.abs(mod.vsColumnLeft(g, 25.85, 120) - (55 + 120 * k + 5)) < 1e-9, 'a phone: the grown name');
    assert.equal(mod.vsColumnLeft(null, 19, 120), 206 + 5, 'no card film: next to the card');
    assert.deepEqual(mod.vsCardCell(3, 4, 200), { left: 5, top: 21 + 3 * 59, w: 206, h: 60 }, 'four people: one column');
    assert.deepEqual(mod.vsCardCell(4, 8, 180), { left: 5 + 180, top: 21, w: 206, h: 60 });
    assert.deepEqual(mod.vsCardCell(7, 8, 180), { left: 5 + 180, top: 21 + 3 * 59, w: 206, h: 60 });
    assert.deepEqual(mod.vsCardCell(2, 6, 180), { left: 5, top: 21 + 2 * 59, w: 206, h: 60 });
    // the entry: person i with its front partner i mod 4
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(mod.vsEntryIndex), [0, 1, 2, 3, 0, 1, 2, 3]);
  });

  test('the leader first, then the types but 特异, each as its table enemy', () => {
    const gd = { boss: (id) => (id === 'boss_11' ? { enemyKey: 'enemy_9029_acfnc', name: '가상적: 기계' } : null),
      factions: { types: { DOT: { name: '특훈 적 - 지속', icon: 'dot_icon' }, TIMES: { name: '특훈 적 - 빈도', icon: 'times_icon' } } } };
    const list = mod.vsEnemyList({ bossId: 'boss_11', factions: ['SPECIAL', 'DOT', { type: 'TIMES' }] }, gd, SEASON);
    assert.deepEqual(list.map((e) => [e.enemy, e.leader, e.icon]), [['enemy_9029_acfnc', true, 'autochess_icon_boss'],
      ['enemy_9006_actoxi', false, 'dot_icon'], ['enemy_9010_acpupp', false, 'times_icon']]);
  });
});

describe('the Spine slots\' light columns: the UI-Fx-Common shader (public/js/ui/fxCommon.js)', () => {
  const COLUMNS = `${RULES} 「빛 기둥」`;
  // the player slot film's behind column as extracted (season_ui.py screen_film): material, textures, the clip's offset
  const HAND = {
    nodes: [{ p: '', raw: null }, { p: 'root_fx_behind', raw: null },
      { p: 'root_fx_behind/fx', raw: { color: [1, 1, 1, 1], mat: 'spine_fx_behind' } }, { p: 'root_spine', raw: null },
      { p: 'root_fx_front', raw: null }, { p: 'root_fx_front/fx', raw: { color: [1, 1, 1, 0.8], mat: 'spine_fx_front' } }],
    materials: Object.fromEntries(['spine_fx_behind', 'spine_fx_front'].map((m) => [m, { shader: 'Torappu/UI/UI-Fx-Common', keywords: [],
      floats: { _BaseTex_Channel: 0, _BaseTex_SpeedU: 0, _BaseTex_SpeedV: 0, _ClampV: 0, _Dissolve: 1, _Dissolve1_Invert: 0,
        _Dissolve1_Smoothness: 1, _Dissolve1_Threshold: -0.06, _Dissolve2_Invert: 0, _Dissolve2_Smoothness: m.endsWith('front') ? 1 : 0.3,
        _Dissolve2_Threshold: -0.17, _Distortion: 0, _Dst: 1, _HG_UI_ANM_ON: 0, _Intensity: 1, _Mask: 1, _Mask_Invert: 1, _RgbCtrl: 0, _UseUIAlphaClip: 0 },
      colors: { _Color: [0.28627, 0.83922, 0.6902, 1], _Dissolve_Speed: [0, 0, 0, 0] },
      textures: { _BaseTex: { tex: 'tex_img_uifx_sweep_03', scale: [1, 0.5], offset: [0, 0.25] },
        _Dissolve1_Tex: { tex: 'tex_img_uifx_basicmask_01', scale: [1, 1], offset: [0, 0] },
        _Dissolve2_Tex: { tex: 'tex_img_uifx_basicmask_05', scale: [1, 1], offset: [0, 0] },
        _Mask_Tex: { tex: 'tex_img_uifx_alphamask_01', scale: [1, 20], offset: [0, 0.03] } } }])),
    sprites: Object.fromEntries(['tex_img_uifx_sweep_03', 'tex_img_uifx_basicmask_01', 'tex_img_uifx_basicmask_05', 'tex_img_uifx_alphamask_01']
      .map((n) => [n, { w: 256, h: 256, wrap: [1, 1], filter: 1 }])),
    offset: [[0, -0.4], [0.05, -0.29844], [0.1, -0.01], [0.21667, 0.42601], [0.5, 0.732]], // _textureProperty1.offset.y
  };
  const FILMS = ['player', 'enemy'].map((s) => new URL(`film_autochess_battle_ready_${s}_spine_item.json`, STATE_FILM));
  let fx, br;
  before(async () => { fx = await import('../../public/js/ui/fxCommon.js'); br = await import('../../public/js/ui/battleReady.js'); });

  test('both slot materials are drawn as the shader (additive, the four textures), the model between behind and front', () => {
    const real = FILMS.filter((u) => existsSync(u)).map((u) => JSON.parse(readFileSync(u, 'utf8')));
    const local = json('data/local-assets.json').groups['season/act3autochess/battleready'] || {};
    let n = 0;
    for (const film of [HAND, ...real]) {
      const raws = film.nodes.filter((x) => x.raw);
      assert.equal(raws.length, 2, 'a slot has its behind and front column');
      for (const x of raws) {
        const p = fx.fxCommonParams(film, x.raw.mat);
        assert.ok(p, `${x.p} (${x.raw.mat}): fxCommon.js no longer draws this material — a setting it does not know came in (${COLUMNS})`);
        assert.equal(p.add, true, `${x.raw.mat}: _Dst 1 is additive`);
        assert.deepEqual(fx.fxTextures(p).sort(), ['tex_img_uifx_alphamask_01', 'tex_img_uifx_basicmask_01', 'tex_img_uifx_basicmask_05', 'tex_img_uifx_sweep_03']);
        if (film !== HAND) for (const t of fx.fxTextures(p)) assert.ok(local[t], `${t} is not in data/local-assets.json — the column cannot be drawn`);
        n++;
      }
      assert.equal(br.spineIndex(film, raws), 1, 'root_spine sits between root_fx_behind and root_fx_front: the model between the columns');
      if (film !== HAND) {
        const c = film.clips.autochess_show_spine.curves.find((k) => k.p === 'root_fx_behind/fx' && k.a === '_textureProperty1.offset.y');
        assert.deepEqual(c.k.map((k) => [k[0], k[1]]), HAND.offset, 'the clip moves the base texture\'s v offset as the hand copy says');
        assert.equal(film.nodes.find((x) => x.p === 'root_fx_behind/fx').scripts[0].fields._textureProperty1.name, '_BaseTex');
      }
    }
    assert.ok(n >= 2, 'the hand copy was checked');
    const bad = (patch) => fx.fxCommonParams({ ...HAND, materials: { m: { ...HAND.materials.spine_fx_behind, ...patch } } }, 'm');
    assert.equal(bad({ keywords: ['_HG_UI_ANM_ON'] }), null, 'a keyword it does not draw: left out');
    assert.equal(bad({ floats: { ...HAND.materials.spine_fx_behind.floats, _Distortion: 1 } }), null, 'distortion: left out');
  });

  test('the light sweeps down: its bright edge falls as the clip raises the base texture\'s v offset (maintainer report 2026-11-29)', () => {
    const p = fx.fxCommonParams(HAND, 'spine_fx_behind');
    // the textures' profiles (Unity v from the bottom row): sweep_03 rises 0 → 1 by v 0.18, then falls to 0 at 1;
    // basicmask_01 r = 1 − v; basicmask_05 a bell across u; alphamask_01 a = 1 − v; all clamped
    const cl = (x) => Math.min(1, Math.max(0, x));
    const tex = { tex_img_uifx_sweep_03: (u, v) => (v < 0.18 ? cl(v / 0.18) : cl((1 - v) / 0.82)),
      tex_img_uifx_basicmask_01: (u, v) => 1 - cl(v), tex_img_uifx_basicmask_05: (u) => Math.sin(Math.PI * cl(u)), tex_img_uifx_alphamask_01: (u, v) => 1 - cl(v) };
    const sample = (name, u, v) => (name === 'tex_img_uifx_alphamask_01' ? [1, 1, 1, tex[name](u, v)] : [tex[name](u, v), tex[name](u, v), tex[name](u, v), 1]);
    const brightest = (offY) => {
      let best = -1, at = -1;
      for (let v = 0; v <= 1.0001; v += 0.01) { const [, g] = fx.fxPixel(p, [1, 1, 1, 1], 0.5, v, offY, sample); if (g > best) { best = g; at = v; } }
      return at;
    };
    const vs = HAND.offset.slice(1, 4).map(([, o]) => brightest(o));
    assert.ok(vs[0] > vs[1] && vs[1] > vs[2], `the brightest row at the clip's keys ${vs.map((v) => v.toFixed(2))}: top to bottom (${COLUMNS})`);
    const src = readFileSync(new URL('../../public/js/ui/fxCommon.js', import.meta.url), 'utf8');
    const reads = src.match(/texture2D\([^;]*/g) || [];
    assert.ok(reads.length >= 3 && reads.every((r) => r.includes('im(')),
      `every texture read of the shader flips v (Unity v runs up from the bottom row, PIXI uploads the top row first) — without it the sweep runs upwards (${COLUMNS})`);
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

  test('an 8-seat co-op room of eight Doctors: every row has its card (the VS screen\'s eight slots)', async () => {
    const cs = [];
    for (let i = 0; i < 8; i++) {
      const c = await TestClient.connect(url);
      open.push(c);
      cs.push({ c, id: (await c.hello(`E${i + 1}`)).playerId });
    }
    const [host] = cs;
    assert.equal((await host.c.request({ t: 'room.create', mode: 'coop', difficulty: 'NORMAL', ruleset: 'classic', season: SEASON, size: 8 }, W)).t, 'ok');
    const st = await host.c.waitFor('room.state', (x) => x.hostId === host.id, W);
    assert.equal(st.size, 8);
    for (const [i, g] of cs.slice(1).entries()) {
      assert.equal((await g.c.request({ t: 'room.join', code: st.code }, W)).t, 'ok');
      assert.equal((await g.c.request({ t: 'room.ready', ready: true }, W)).t, 'ok');
      await host.c.waitFor('room.state', (x) => x.seats[i + 1]?.playerId === g.id && x.seats[i + 1].ready, W);
    }
    assert.equal((await host.c.request({ t: 'room.start' }, W)).t, 'ok');
    const pub = await host.c.waitFor('m.public', (x) => x.players?.length === 8, W);
    const pool = cardPool(getData().cards.operators, SEASON);
    for (const { id } of cs) {
      const row = pub.players.find((x) => x.playerId === id);
      assert.equal(row?.card, defaultCard(pool, id)?.charId, `${id}: players[].card`);
    }
    const mod = await import('../../public/js/ui/battleReady.js');
    assert.equal(mod.vsPeople(pub.players).length, 8, 'the screen draws all eight');
  });

  test('a picked card rides into the match as it is', async () => {
    const pick = cards.operators.find((o) => o.seasons.includes(SEASON) && o.pool.length === 0)?.charId;
    assert.ok(pick, 'a pickable operator outside the default pool');
    const { row } = await soloRow('B', pick);
    assert.equal(row.card, pick);
  });
});
