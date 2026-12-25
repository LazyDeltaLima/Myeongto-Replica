// The 「协议启动！」 VS screen (public/js/ui/battleReady.js, docs/rules/ui.md 「협의 가동 VS 화면」): the hand table of
// 特训敌人 type → enemy (shared/battleReady.js) kept whole against 规程's factions and covering 盟约's, every card operator's body with
// a battle Front Idle, the server's players[].card on the real match path (the waiting room's default card), and who the
// screen draws (humans only — up to eight, five or more in two rows and two card columns —, the leader then the types
// but 特异).
import { describe, test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { startServer } from '../../server/index.js';
import { TestClient } from '../helpers/wsClient.js';
import { getData } from '../../server/data.js';
import { VS_TYPE_ENEMIES, VS_SKIP_TYPE } from '../../shared/battleReady.js';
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
    const table = VS_TYPE_ENEMIES;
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
  });

  test('the 盟约 season uses the same table: each of its types is a 规程 type with the same name and icon', () => {
    const act2 = json('data/factions.json');
    const types = Object.keys(act2.types).filter((k) => k !== VS_SKIP_TYPE);
    assert.ok(types.length >= 6, `${types.length} 盟约 types`);
    for (const k of types) {
      assert.ok(VS_TYPE_ENEMIES[k], `盟约 type ${k} has no VS enemy: the one table of shared/battleReady.js no longer covers it — `
        + `the 盟约 VS screen would leave the type out (${RULES})`);
      assert.equal(act2.types[k].icon, factions.types[k]?.icon, `${k}: the 盟约 type icon differs from 规程's (${RULES})`);
      assert.equal(act2.types[k].name, factions.types[k]?.name, `${k}: the 盟约 type name differs from 规程's (${RULES})`);
    }
  });
});

describe('the card operators\' bodies (cards.json `body`, data/assets.json)', () => {
  test('every card operator of both seasons — pool and picks — fights as a body with a battle Front Idle', () => {
    const list = cards.operators.filter((o) => o.seasons.includes(SEASON) || o.seasons.includes('act2autochess'));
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

  // a maintainer report 2026-12-02: the card showed the default avatar under a skin (docs/rules/ui.md 「협의 가동 VS 화면」)
  test('a card\'s avatar is the skin\'s avatar the slot wears: by the body or the card operator, others\' only with 其他玩家的皮肤', () => {
    const HORN = 'char_4039_horn@test#1', AMIYA = 'char_1037_amiya3@test#2';
    const row = (id, owner) => ({ id, owner, avatar: `/assets/spine/skin/${owner}/${id}.png` });
    const bySkin = new Map([[HORN, row(HORN, 'char_4039_horn')], [AMIYA, row(AMIYA, 'char_1037_amiya3')]]);
    const ctx = { catalog: { bySkin, byOwner: new Map() }, ready: true, cached: () => true };
    const person = (playerId, skinId, body, charId) => ({ playerId, name: playerId, avatar: `/default/${charId}.png`, spine: null, skinId, body, charId });
    const model = { people: [person('me', HORN, 'char_4039_horn', 'char_4039_horn'),
      // 阿米娅 (医疗): the card char_002_amiya fights as char_1037_amiya3, whose skins the picker lists under char_002_amiya
      person('p2', AMIYA, 'char_1037_amiya3', 'char_002_amiya'), person('p3', null, 'char_291_aglina', 'char_291_aglina')], enemies: [] };
    const avatars = (m) => m.people.map((p) => p.avatar);
    assert.deepEqual(avatars(mod.vsSkinAvatars(model, 'me', ctx, true)), [bySkin.get(HORN).avatar, bySkin.get(AMIYA).avatar, '/default/char_291_aglina.png']);
    assert.deepEqual(avatars(mod.vsSkinAvatars(model, 'me', ctx, false)), [bySkin.get(HORN).avatar, '/default/char_002_amiya.png', '/default/char_291_aglina.png'], 'others\' skins off');
    assert.deepEqual(avatars(mod.vsSkinAvatars(model, 'me', { ...ctx, ready: false }, true)), avatars(model), 'no skin data: the default avatars');
    assert.deepEqual(avatars(mod.vsSkinAvatars(model, 'me', { ...ctx, cached: () => false }, true)), avatars(model), 'a picture not cached: the default');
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
    const list = mod.vsEnemyList({ bossId: 'boss_11', factions: ['SPECIAL', 'DOT', { type: 'TIMES' }] }, gd);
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
    // the served-art manifest is a local extract too (git-ignored): read only when the extracted films are here to check
    const local = real.length ? json('data/local-assets.json').groups['season/act3autochess/battleready'] || {} : {};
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
    assert.ok(bad({ floats: { ...HAND.materials.spine_fx_behind.floats, _Distortion: 1 } })?.distortion, 'distortion is a value, drawn (not a keyword)');
    assert.equal(bad({ floats: { ...HAND.materials.spine_fx_behind.floats, _UseUIAlphaClip: 1 } }), null, 'alpha clip: left out');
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

// The graphics under the name cards (docs/rules/ui.md 「협의 가동 VS 화면」 「셰이더 층」): drawn in the backdrop canvas with
// their materials as the CN client's shaders compute them (public/js/ui/uiMaterial.js, fxCommon.js)
describe('the backdrop canvas: every graphic with its official material (public/js/ui/uiMaterial.js)', () => {
  const LAYERS = `${RULES} 「셰이더 층」`;
  let um, fx, br;
  before(async () => {
    um = await import('../../public/js/ui/uiMaterial.js');
    fx = await import('../../public/js/ui/fxCommon.js');
    br = await import('../../public/js/ui/battleReady.js');
  });
  const near = (a, b, msg) => assert.ok(a.every((x, i) => Math.abs(x - b[i]) < 1e-9), `${msg}: ${a.map((x) => +x.toFixed(6))} ≠ ${b.map((x) => +x.toFixed(6))} (${LAYERS})`);
  const sp = (w = 256) => ({ w, h: w, wrap: [1, 1], filter: 1 });

  test('every graphic under the name cards of the extracted state film has a stage this draws, in the prefab\'s order', () => {
    if (!existsSync(STATE_FILM)) return; // the local extracts are absent: the hand cases below run
    const film = JSON.parse(readFileSync(STATE_FILM, 'utf8'));
    const nodes = br.vsBackdropNodes(film.nodes);
    const kinds = {};
    for (const n of nodes) {
      const m = um.graphicMaterial(film, n.img);
      assert.ok(m, `${n.p} (${n.img.mat ?? 'no material'}): uiMaterial.js does not draw it any more — a shader, keyword or setting it does not know came in (${LAYERS})`);
      kinds[m.kind] = (kinds[m.kind] || 0) + 1;
      for (const t of um.materialTextures(m)) assert.ok(film.sprites[t], `${n.p}: its texture ${t} is not in the film`);
    }
    for (const k of ['ui', 'dd', 'ab', 'fx']) assert.ok(kinds[k] > 0, `the film has ${k} graphics (${JSON.stringify(kinds)})`);
    assert.deepEqual([nodes[0].p, nodes[1].p], ['common_bg_matte', 'black_matte'], 'the mattes first');
    assert.ok(nodes.every((n) => !n.p.startsWith('group_name_card') && !n.p.startsWith('group_spine') && !n.p.startsWith('group_title')),
      'nothing at or above the name cards');
    assert.ok(nodes.some((n) => n.p === 'group_chain_line/root_enemy/root_enemy4/point/root_fx/point_fx1'), 'the chain lines\' points too');
    const terrain = um.graphicMaterial(film, film.nodes.find((n) => n.p === 'group_bg/group_map/root_rotate/terrain_map').img);
    assert.ok(terrain.distortion && terrain.d1.distort === 1 && terrain.d2.distort === 0 && terrain.main.tex === 'bg_terrain' && terrain.dist.tex,
      'm_terrain_1: the distortion drawn, the first dissolve on the distorted uv, the sprite as _MainTex');
    assert.ok(um.materialMoves(terrain), 'the terrain moves with the clock (the distortion scrolls)');
  });

  test('UI-DoubleDissolve-Tex: thresholds from vertex R / G, revert, _ColIntensity on all four, _Color not the vertex rgb', () => {
    const film = { sprites: { pic: { w: 32, h: 32 }, d1: sp(), d2: sp() }, materials: { m: { shader: um.DOUBLE_DISSOLVE, keywords: [],
      floats: { _ColIntensity: 1.5, _Dissolve1Clip: -1, _Dissolve1Smooth: 0.5, _Dissolve2Clip: -1, _Dissolve2Smooth: 0.25, _Dst: 10, _ImageControl: 1,
        _Revert1: 1, _Revert2: 0 }, colors: { _Color: [0.2, 0.4, 0.6, 0.1] },
      textures: { _DissolveTex1: { tex: 'd1', scale: [2, 1], offset: [0.1, 0] }, _DissolveTex2: { tex: 'd2', scale: [1, 1], offset: [0, 0] } } } } };
    const p = um.graphicMaterial(film, { type: 0, color: [1, 1, 1, 1], sprite: 'pic', mat: 'm' });
    assert.equal(p.kind, 'dd');
    // the textures: d1.r = its u, d2.r = its v; the picture (0.5, 0.25, 1, 0.8)
    const seen = [];
    const sample = (n, u, v) => { seen.push([n, u, v]); return n === 'pic' ? [0.5, 0.25, 1, 0.8] : n === 'd1' ? [u, 0, 0, 1] : [v, 0, 0, 1]; };
    const vc = [0.6, 0.3, 0.9, 0.5]; // thresholds 2·0.6 − 1 = 0.2 and 2·0.3 − 1 = −0.4
    const px = um.materialPixel(p, vc, 0.1, 0.7, sample);
    const s01 = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
    const m1 = s01((1 - (0.1 * 2 + 0.1) - 0.2) / 0.5), m2 = s01((0.7 + 0.4) / 0.25);
    near(px, [0.5 * 1.5 * 0.2, 0.25 * 1.5 * 0.4, 1 * 1.5 * 0.6, m1 * m2 * 0.8 * 1.5 * 0.5], 'the pixel');
    assert.deepEqual(seen.find(([n]) => n === 'd1').slice(1).map((x) => +x.toFixed(9)), [0.3, 0.7], 'the dissolve texture at uv0 · ST.xy + ST.zw');
    const q = um.materialPixel({ ...p, imageControl: false }, vc, 0.1, 0.7, sample);
    near(q.slice(0, 3), [0.5 * 1.5 * 0.6, 0.25 * 1.5 * 0.3, 1 * 1.5 * 0.9], 'without _ImageControl: the vertex rgb');
    near([q[3]], [s01((0.7 + 1) / 0.5) * s01((0.7 + 1) / 0.25) * 0.8 * 1.5 * 0.5], 'without _ImageControl: the materials\' clips');
    // a sprite's place in its texture: uv0 over the rect (the film's `uv`)
    const placed = um.graphicMaterial({ ...film, sprites: { ...film.sprites, pic: { w: 32, h: 32, uv: [32 / 36, 32 / 36, 1 / 36, 1 / 36] } } },
      { type: 0, color: [1, 1, 1, 1], sprite: 'pic', mat: 'm' });
    seen.length = 0;
    um.materialPixel(placed, vc, 0, 1, sample);
    near(seen.find(([n]) => n === 'd2').slice(1), [1 / 36, 33 / 36], 'the dissolve reads the sprite\'s place in its texture');
    near(seen.find(([n]) => n === 'pic').slice(1), [0, 1], 'the picture over the rect');
  });

  test('AlphaBlend: 2 · picture · vertex colour · _TintColor, alpha saturated, nothing under 0.001; additive saturates before adding', () => {
    const film = { sprites: { glow: { w: 128, h: 128 } }, materials: { m: { shader: um.ALPHA_BLEND, keywords: [], floats: { _DstBlend: 1 },
      colors: { _TintColor: [0.5, 0.5, 0.5, 1] }, textures: {} } } };
    const p = um.graphicMaterial(film, { type: 0, color: [1, 1, 1, 1], sprite: 'glow', mat: 'm' });
    assert.ok(p.kind === 'ab' && p.add, '_DstBlend 1 adds');
    const px = um.materialPixel(p, [0, 0.9, 0.7, 0.6], 0.5, 0.5, () => [0.8, 1, 0.5, 0.5]);
    near(px, [0, 2 * 0.9 * 0.5, 2 * 0.5 * 0.7 * 0.5, 0.5 * 0.6], 'the pixel');
    near(um.materialPixel(p, [1, 1, 1, 0.001], 0.5, 0.5, () => [1, 1, 1, 0.5]), [0, 0, 0, 0], 'c.a under 0.001: dropped');
    // Unity writes to an 8-bit target: 2 · 0.9 = 1.8 lands as 1, then × α
    near(um.blendOver(p, [1.8, 0.5, 0, 0.5], [0.1, 0.1, 0.1]), [0.1 + 0.5, 0.1 + 0.25, 0.1], 'additive: saturate(rgb) · α + dst');
    near(um.blendOver({ add: false }, [1.8, 0.5, 0, 0.5], [0.1, 0.1, 0.1]), [0.5 + 0.05, 0.25 + 0.05, 0.05], 'alpha: saturate(rgb) · α + dst · (1 − α)');
    assert.equal(um.graphicMaterial({ ...film, materials: { m: { ...film.materials.m, colors: {} } } }, { type: 0, color: [1, 1, 1, 1], sprite: 'glow', mat: 'm' }), null,
      'no _TintColor: left out, not guessed');
  });

  test('UI-Fx-Common: the distortion is a value, _MainTex (the sprite) multiplies the base at its uv, the channel switch takes both', () => {
    const film = { sprites: { pic: { w: 100, h: 100 }, dist: { ...sp(), wrap: [0, 0] }, d1: sp(), d2: sp(), base: sp() }, materials: { m: { shader: fx.FX_COMMON, keywords: [],
      floats: { _BaseTex_Channel: 0, _BaseTex_SpeedU: 0.5, _BaseTex_SpeedV: 0, _Dissolve: 1, _Dissolve1_Distortion: 1, _Dissolve1_Smoothness: 1, _Dissolve1_Threshold: 0,
        _Dissolve2_Distortion: 0, _Dissolve2_Smoothness: 1, _Dissolve2_Threshold: 0, _Distortion: 1, _Distortion_Dir: 1, _Distortion_IntensityU: 0.1, _Distortion_IntensityV: 0.2,
        _Distortion_SpeedU: 1, _Distortion_SpeedV: 0, _Dst: 10, _Intensity: 1, _Mask: 0, _RgbCtrl: 1 },
      colors: { _Color: [1, 1, 1, 1], _Dissolve_Speed: [0, 0, 0, 0] },
      textures: { _BaseTex: { tex: 'base', scale: [2, 1], offset: [0, 0] }, _Distortion_Tex: { tex: 'dist', scale: [1, 1], offset: [0, 0] },
        _Dissolve1_Tex: { tex: 'd1', scale: [1, 1], offset: [0, 0] }, _Dissolve2_Tex: { tex: 'd2', scale: [1, 1], offset: [0, 0] } } } } };
    const p = um.graphicMaterial(film, { type: 0, color: [1, 1, 1, 1], sprite: 'pic', mat: 'm' });
    assert.ok(p.kind === 'fx' && p.distortion && p.main.tex === 'pic');
    const at = {};
    const sample = (n, u, v) => { at[n] = [u, v]; return n === 'dist' ? [0.75, 0, 0, 1] : n === 'pic' ? [0.5, 0.5, 0.5, 0.5] : [1, 1, 1, 1]; };
    const vc = [0.4, 0.5, 0.5, 1]; // R scales the distortion (lerp(1, R, _RgbCtrl)); G / B the thresholds 0
    const px = um.materialPixel(p, vc, 0.3, 0.6, sample, 2);
    near(at.dist, [0.3 + 2, 0.6], 'the distortion texture scrolls by its speed · time');
    const s = (2 * 0.75 - 1) * 0.4; // _Distortion_Dir 1: 2s − 1, × vertex R
    const du = 0.3 + 0.1 * s, dv = 0.6 + 0.2 * s;
    near(at.base, [du * 2 + 0.5 * 2, dv], 'the base at the distorted uv · ST + speed · time');
    near(at.pic, at.base, '_MainTex (the sprite) at the base\'s uv');
    near(at.d1, [du, dv], 'the first dissolve (_Dissolve1_Distortion) at the distorted uv');
    near(at.d2, [0.3, 0.6], 'the second at uv0');
    near(px.slice(0, 3), [0.5 * 0.6, 0.5 * 0.5, 0.5 * 0.5], 'rgb = base · main · _Color · (1 − vertex rgb)');
    const ch = um.materialPixel({ ...p, channel: 1 }, vc, 0.3, 0.6, (n) => (n === 'pic' ? [0.5, 0.1, 0.1, 0.9] : n === 'dist' ? [0.5, 0, 0, 1] : [0.8, 0.2, 0.2, 0.3]));
    near([ch[0], ch[1]], [0.8 * 0.5 * 0.6, 0.8 * 0.5 * 0.5], '_BaseTex_Channel 1: the base\'s and the picture\'s red as all four');
  });

  test('a node\'s matrix on the stage: pivot, rotation (Unity z, counter-clockwise), scale, after its parent\'s', () => {
    const out = new Float64Array(6);
    const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    // a 100 × 50 rect at (10, 20), pivot centre, turned 90° counter-clockwise: its top left goes to the bottom left
    const m = br.vsNodeMatrix([1, 0, 0, 1, 0, 0], { left: 10, top: 20, w: 100, h: 50 }, [0.5, 0.5], 90, 1, 1, out);
    near(at(m, 0, 0), [10 + 50 - 25, 20 + 25 + 50], 'the top left corner');
    near(at(m, 50, 25), [60, 45], 'the pivot stays');
    const parent = [2, 0, 0, 2, 5, 5]; // a parent scaled 2 at (5, 5)
    const k = br.vsNodeMatrix(parent, { left: 10, top: 20, w: 100, h: 50 }, [0, 1], 0, 0.5, 0.5, new Float64Array(6));
    near(at(k, 100, 50), [5 + 2 * (10 + 50), 5 + 2 * (20 + 25)], 'scaled about its top-left pivot, then the parent');
  });
});

describe('the CSS the screen paints mid-way: no paint the browser compiles a new raster pipeline for', () => {
  // A CSS gradient, blend mode, filter, clip or rounded shape that first shows while the screen runs makes Chrome's
  // raster (Graphite / Dawn) compile a pipeline in the GPU process: 147 ms for the burst circles' radial gradient under
  // their node transform, one frame of 113–156 ms at about 1.3 s in a browser's first VS (2026-11-29). Such looks are
  // drawn in the canvases with their materials (prewarmBattleReady compiles them); the CSS paints pictures, masks,
  // flat colours and opacity only.
  const WHY = `${RULES} 「끊김 없이 열기」 ⑤`;
  const BAD = /gradient\(|mix-blend|mixBlendMode|(^|[^-])filter\s*[:=]|[Ff]ilter\s*=|box-?[Ss]hadow|border-?[Rr]adius|clip-?[Pp]ath|backdrop-?[Ff]ilter/;
  // the exceptions, with why: the field behind the state is on the page from the mount (its frame-0 paint, not mid-way);
  // the avatar's inset line is four flat rectangles (no radius) — neither made a slow compile in a cold-GPU trace
  const OK_JS = [/^export const VS_BACKDROP_CSS = `radial-gradient\(/];
  const OK_CSS = [/^\.vsr__avatar \{.*box-shadow: 0 0 0 1\.2px rgba\([^)]*\) inset; \}$/];

  test('battleReady.js sets no such style, battle-ready.css declares none (the exceptions say why)', () => {
    const js = readFileSync(new URL('../../public/js/ui/battleReady.js', import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).split('\n').map((l) => l.replace(/\/\/.*$/, '').trim());
    const css = readFileSync(new URL('../../public/css/screens/battle-ready.css', import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
      .replace(/\{[^}]*\}/g, (b) => b.replace(/\n\s*/g, ' ')).split('\n').map((l) => l.trim());
    const bad = [...js.map((l, i) => ['battleReady.js', i, l, OK_JS]), ...css.map((l, i) => ['battle-ready.css', i, l, OK_CSS])]
      .filter(([, , l, ok]) => BAD.test(l) && !ok.some((r) => r.test(l))).map(([f, , l]) => `${f}: ${l.slice(0, 120)}`);
    assert.ok(js.some((l) => OK_JS[0].test(l)) && css.some((l) => OK_CSS[0].test(l)), 'the exceptions still match (else drop them)');
    assert.deepEqual(bad, [], `a CSS look that makes the browser compile a raster pipeline while the VS runs — draw it in the backdrop or Spine canvas with its material (uiMaterial.js) instead (${WHY})`);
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

describe('the work ahead is made again when the skin lists come late (public/js/ui/battleReady.js)', () => {
  let mod;
  before(async () => { mod = await import('../../public/js/ui/battleReady.js'); });
  const WHY = `${RULES} 「끊김 없이 열기」`;

  test('one run per match and look: a late list or catalogue warms again, the same look never twice', () => {
    const plan = mod.createVsWarmPlan();
    let look = 'default';
    const at = (key) => plan.claim(key, () => look);
    const first = at('match1');
    assert.ok(first !== null);
    look = 'skin';
    assert.equal(at('match1'), null, 'a run in flight that has not read its look reads it itself');
    plan.built(first, 'default'); // it built before the lists came (the 1.5 s wait ran out)
    const second = at('match1');
    assert.ok(second !== null && !plan.current(first), `the next store change warms the skins (${WHY})`);
    plan.built(second, 'skin');
    for (let i = 0; i < 3; i++) assert.equal(at('match1'), null, 'the same key and look: no repeat');
    assert.ok(at('match2') !== null, 'another match');
    plan.reset();
    assert.ok(at('match2') !== null, 'the screen took the renderer: warmed again');
  });

  test('a second run makes only the slots whose model changed', async () => {
    const made = [];
    const loads = [], destroyed = [];
    const load = async (e) => { loads.push(e.skel); return {}; };
    const make = (sd, e) => ({ skel: e.skel, destroy: () => destroyed.push(e.skel) });
    const run = (skels, stale = () => false) => mod.vsWarmSpines(skels.map((skel) => (skel ? { skel } : null)), made, load, make, stale);
    assert.equal((await run(['a', 'b', 'boss'])).length, 3);
    loads.length = 0;
    const fresh = await run(['a-skin', 'b', 'boss']);
    assert.deepEqual([loads, fresh.map((s) => s.skel), destroyed], [['a-skin'], ['a-skin'], ['a']], 'the unchanged default models are kept');
    assert.deepEqual(made.map((w) => w.skel), ['a-skin', 'b', 'boss']);
    loads.length = 0;
    assert.deepEqual([await run(['a-skin', 'b', 'boss']), loads], [[], []]);
    assert.equal(await run(['c', 'b', 'boss'], () => true), null, 'a stale run writes nothing more');
    assert.deepEqual(made.map((w) => w.skel), ['a-skin', 'b', 'boss'], 'the slot keeps its model');
    await run(['c']);
    assert.deepEqual(made.map((w) => w.skel), ['c'], 'slots past the count are dropped');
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
