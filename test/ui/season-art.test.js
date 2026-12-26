// A later season's own UI art (public/js/ui/seasonArt.js; tools/local-extract/season_ui.py writes the manifest groups
// `season/<id>/…`): 盟约 never asks for it, a season without the extract gets null (the page keeps its 盟约 art), the
// Korean page takes the logo written over in Korean (maintainer decision 2026-11-08), and the loading pictures 规程
// renamed reach the 盟约 file they are a copy of.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const S = 'act3autochess';
const entry = (p) => ({ path: p, w: 10, h: 10, kind: 'Sprite' });
let local = {
  version: 1,
  groups: {
    [`season/${S}/backdrop`]: { title: entry(`/assets/local/season/${S}/backdrop/title.jpg`) },
    [`season/${S}/logo`]: {
      title_season: entry(`/assets/local/season/${S}/logo/title_season.png`),
      title_season_ko: entry(`/assets/local/season/${S}/logo/title_season_ko.png`),
      season_logo_settle_game: entry(`/assets/local/season/${S}/logo/season_logo_settle_game.png`),
    },
  },
};
const assets = { ui: { 'loading/loading_ac_core': '/assets/ui/loading/loading_ac_core.png', 'loading/loading_ac_hard': '/assets/ui/loading/loading_ac_hard.png' } };
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.endsWith('/local-assets.json')) return { ok: true, status: 200, json: async () => local };
  if (u.endsWith('/assets.json')) return { ok: true, status: 200, json: async () => assets };
  return { ok: false, status: 404, json: async () => ({}) };
};

describe('season art', () => {
  test('盟约 draws none of it; a later season its backdrop and logos; the Korean page its Korean logo', async () => {
    const { data } = await import('../../public/js/data.js');
    await data.load('local');
    const { seasonBackdrop, seasonLogo, seasonSettleLogo } = await import('../../public/js/ui/seasonArt.js');
    assert.equal(seasonBackdrop('act2autochess'), null);
    assert.equal(seasonLogo('act2autochess', 'ko'), null);
    assert.equal(seasonBackdrop(S), `/assets/local/season/${S}/backdrop/title.jpg`);
    assert.equal(seasonLogo(S, 'ko'), `/assets/local/season/${S}/logo/title_season_ko.png`);
    assert.equal(seasonLogo(S, 'zh'), `/assets/local/season/${S}/logo/title_season.png`);
    assert.equal(seasonLogo(S, 'en'), `/assets/local/season/${S}/logo/title_season.png`);
    assert.equal(seasonSettleLogo(S), `/assets/local/season/${S}/logo/season_logo_settle_game.png`);
  });

  test('a season without the extract falls back (null), the Korean page to the official logo when no Korean copy', async () => {
    const { data } = await import('../../public/js/data.js');
    const { seasonBackdrop, seasonLogo } = await import('../../public/js/ui/seasonArt.js');
    local = { version: 1, groups: { [`season/${S}/logo`]: { title_season: entry('/x/title_season.png') } } };
    await data.invalidate('local'); await data.load('local');
    assert.equal(seasonBackdrop(S), null);
    assert.equal(seasonLogo(S, 'ko'), '/x/title_season.png');
    local = { version: 1, groups: {} };
    await data.invalidate('local'); await data.load('local');
    assert.equal(seasonLogo(S, 'ko'), null);
  });

  test('the logo offers its sharper copies by width, the Korean page its Korean ones; none when only the official size', async () => {
    const { data } = await import('../../public/js/data.js');
    const { seasonLogoSet, seasonLogo, logoSizes } = await import('../../public/js/ui/seasonArt.js');
    const sized = (p, w, h) => ({ path: p, w, h, kind: 'Sprite' });
    local = { version: 1, groups: { [`season/${S}/logo`]: {
      title_season: sized('/l/t.png', 395, 282), title_season_2x: sized('/l/t2.png', 790, 564), title_season_3x: sized('/l/t3.png', 1185, 846),
      title_season_ko: sized('/l/k.png', 395, 282), title_season_ko_3x: sized('/l/k3.png', 1185, 846),
    } } };
    await data.invalidate('local'); await data.load('local');
    const ko = seasonLogoSet(S, 'ko');
    assert.equal(ko?.src, '/l/k.png');
    assert.equal(ko?.srcset, '/l/k.png 395w, /l/k3.png 1185w', 'only the Korean copies, never the Chinese 2x');
    assert.equal(seasonLogoSet(S, 'en')?.srcset, '/l/t.png 395w, /l/t2.png 790w, /l/t3.png 1185w');
    assert.equal(seasonLogo(S, 'ko'), '/l/k.png');
    assert.equal(seasonLogoSet('act2autochess', 'ko'), null);
    assert.equal(logoSizes(ko.aspect, [['(max-height: 520px)', '34vh'], ['', 'min(42vh, 26vw)']]),
      '(max-height: 520px) calc(34vh * 1.401), calc(min(42vh, 26vw) * 1.401)');
    local = { version: 1, groups: { [`season/${S}/logo`]: { title_season: sized('/l/t.png', 395, 282) } } };
    await data.invalidate('local'); await data.load('local');
    assert.equal(seasonLogoSet(S, 'ko')?.srcset, null);
  });

  test("规程's renamed loading pictures show the 盟约 file they copy; a name kept is looked up as it is", async () => {
    const { data } = await import('../../public/js/data.js');
    await data.load('assets');
    const { loadingArt, LOADING_SAME } = await import('../../public/js/ui/battleArt.js');
    assert.equal(loadingArt({ loadingPic: 'loading_ac_normal', code: 'AC-MP-2', name: 'x' })?.pic, '/assets/ui/loading/loading_ac_core.png');
    assert.equal(loadingArt({ loadingPic: 'loading_ac_hard', code: 'x', name: 'x' })?.pic, '/assets/ui/loading/loading_ac_hard.png');
    assert.equal(loadingArt({ loadingPic: 'loading_ac_funny', code: 'x', name: 'x' }), null, 'its 盟约 copy is not in this manifest');
    // every loading picture of the season's modes is the manifest's or a copy of one
    const cfg = JSON.parse(readFileSync(path.join(ROOT, `data/seasons/${S}/config.json`), 'utf8'));
    const have = new Set(['loading_ac_core', 'loading_ac_prototype', 'loading_ac_hard', 'loading_ac_abyss']);
    for (const m of Object.values(cfg.modes)) {
      if (m.type === 'TRAINING' || !m.loadingPic) continue;
      assert.ok(have.has(m.loadingPic) || have.has(LOADING_SAME[m.loadingPic]), `${m.modeId} ${m.loadingPic}`);
    }
  });
});

describe('the full local extract keeps the season groups', () => {
  test('extract.py keeps season/* and themes/* of the previous manifest on a run without --only', () => {
    const src = readFileSync(path.join(ROOT, 'tools/local-extract/extract.py'), 'utf8');
    assert.match(src, /if not args\.only:\n(\s+#[^\n]*\n)+\s+old = \{g: v for g, v in old\.items\(\) if g\.startswith\(\('season\/', 'themes\/'\)\)\}/);
  });
});

describe("a later season's own icons", () => {
  const icons = {
    [`season/${S}/bandicon`]: { icon_gvial2: entry('/s/band/icon_gvial2.png'), icon_amiya: entry('/s/band/icon_amiya.png') },
    [`season/${S}/bondicon`]: { icon_ursusShip: entry('/s/bond/icon_ursusShip.png') },
    [`season/${S}/shopitemicon`]: { trap_1126_acarm126: entry('/s/item/trap_1126_acarm126.png') },
    [`season/${S}/medalicon`]: { trophy_level6_icon: entry('/s/medal/6.png'), trophy_level1_icon: entry('/s/medal/1.png') },
    [`season/${S}/modeicon`]: { mode_hard_icon: entry('/s/mode/hard.png') },
    [`season/${S}/bondboardicon`]: { '1_1': entry('/s/board/1_1.png') },
  };
  const base = {
    bands: { band_amiya: '/assets/band/band_amiya.png' }, bonds: { yanShip: '/assets/bond/yanShip.png' }, items: {},
    ui: { 'medalIcon/trophy_level1_icon': '/en/1.png', 'modeIcon/mode_hard_icon': '/en/hard.png', 'bondBoardIcon/1_1': '/en/1_1.png' },
  };
  const records = {
    bands: [{ bandId: 'band_survive', iconId: 'icon_gvial2' }, { bandId: 'band_amiya', iconId: 'icon_amiya' }, { bandId: 'band_none', iconId: 'icon_none' }],
    bonds: [{ bondId: 'ursusShip', iconId: 'icon_ursusShip' }, { bondId: 'yanShip', iconId: 'icon_yanShip' }],
  };

  test('the season takes its strategy, bond, equipment and medal icons by its records; mode and bond-ring art stay', async () => {
    const { withSeasonArt, bandIconUrl, bondIconUrl, itemIconUrl, uiUrl, effectIconUrl } = await import('../../public/js/ui/assetUrls.js');
    const m = withSeasonArt(base, { groups: icons }, S, records);
    assert.equal(bandIconUrl(m, 'band_survive'), '/s/band/icon_gvial2.png', 'by the record, not the band id');
    assert.equal(bandIconUrl(m, 'band_amiya'), '/s/band/icon_amiya.png', "the season's own copy first");
    assert.equal(bandIconUrl(m, 'band_none'), null);
    assert.equal(effectIconUrl(m, { iconKind: 'band', iconId: 'icon_gvial2' }), '/s/band/icon_gvial2.png');
    assert.equal(bondIconUrl(m, 'ursusShip'), '/s/bond/icon_ursusShip.png');
    assert.equal(bondIconUrl(m, 'yanShip'), '/assets/bond/yanShip.png', 'a record the extract lacks keeps its icon');
    assert.equal(itemIconUrl(m, { iconId: 'trap_1126_acarm126' }), '/s/item/trap_1126_acarm126.png');
    assert.equal(uiUrl(m, 'medalIcon/trophy_level6_icon'), '/s/medal/6.png');
    assert.equal(uiUrl(m, 'medalIcon/trophy_level1_icon'), '/s/medal/1.png');
    assert.equal(uiUrl(m, 'modeIcon/mode_hard_icon'), '/en/hard.png');
    assert.equal(uiUrl(m, 'bondBoardIcon/1_1'), '/en/1_1.png');
    assert.equal(base.bands.band_amiya, '/assets/band/band_amiya.png', 'the manifest itself is not changed');
    assert.ok(withSeasonArt(base, { groups: {} }, S, records) === base, 'no extract: the manifest as it is');
  });

  test("the data store hands 盟约 the file and a later season its view, rebuilt as the extract and records arrive", async () => {
    const { createDataStore } = await import('../../public/js/data.js');
    const files = {
      'assets.json': base, 'local-assets.json': { groups: icons },
      [`s/${S}/bands.json`]: records.bands, [`s/${S}/bonds.json`]: records.bonds,
      'bands.json': [{ bandId: 'band_amiya', iconId: 'icon_amiya' }], 'bonds.json': [],
    };
    const fetch = async (url) => {
      const k = String(url).replace(/^\/data\//, '');
      return Object.hasOwn(files, k) ? { ok: true, status: 200, json: async () => files[k] } : { ok: false, status: 404, json: async () => ({}) };
    };
    const store = createDataStore({ fetch, timeoutMs: 0 });
    const told = [];
    store.subscribe((n) => told.push(n));
    await store.loadAll('assets', 'bands', 'bonds');
    assert.ok(store.get('assets') === base, '盟约 reads the file');
    await store.setSeason(S);
    assert.equal(store.get('assets').bands.band_survive, undefined, 'no extract loaded yet');
    told.length = 0;
    await store.load('local');
    assert.ok(told.includes('assets'), "the extract's arrival re-renders the art readers");
    assert.equal(store.get('assets').bands.band_survive, '/s/band/icon_gvial2.png');
    assert.ok(store.get('assets') === store.get('assets'), 'built once per input');
    assert.ok(store.getRaw('assets') === base);
    told.length = 0;
    await store.setSeason('act2autochess');
    assert.ok(told.includes('assets'));
    assert.ok(store.get('assets') === base);
  });
});

describe("阿米娅's 医疗 form: a body with its E2 art alone", () => {
  const m = { chars: { char_1037_amiya3: { avatarE2: '/a/amiya3_2.png', portraitE2: '/p/amiya3_2.png' } } };
  const rec = (golden) => ({
    charId: 'char_002_amiya', tmplId: 'char_1037_amiya3', isGolden: golden,
    assets: { avatar: golden ? 'char_1037_amiya3_2' : 'char_1037_amiya3', portrait: `char_1037_amiya3_${golden ? 2 : 1}` },
  });

  test('draws that art at every level, the card as the body', async () => {
    const { chessAvatarUrl, chessPortraitUrl } = await import('../../public/js/ui/assetUrls.js');
    for (const golden of [false, true]) {
      assert.equal(chessAvatarUrl(m, rec(golden)), '/a/amiya3_2.png', `avatar golden=${golden}`);
      assert.equal(chessPortraitUrl(m, rec(golden)), '/p/amiya3_2.png', `portrait golden=${golden}`);
    }
    const { data } = await import('../../public/js/data.js');
    await data.load('local');
    const { cardArt } = await import('../../public/js/ui/detailArt.js');
    local = { version: 1, groups: { chararts: { char_1037_amiya3: { path: '/c/amiya3.webp', w: 1, h: 1, kind: 'Illust', frame: { x: 0, y: 0, w: 1, h: 1 } } } } };
    await data.invalidate('local'); await data.load('local');
    assert.equal(cardArt(m, rec(false)).src, '/c/amiya3.webp', "the card's 立绘 is the body's");
  });
});

describe("规程's default UI theme in its shop and HUD (maintainer decision 2026-11-10: its sizes and art, that season only)", () => {
  const skin = {};
  for (const n of ['chess_frame_normal', 'chess_frame_level_five', 'chess_frame_level_six', 'bg_close', 'refresh_bg_normal', 'bg_black', 'level', 'mask_char', 'btn_check_enemy']) skin[n] = entry(`/s/skin/${n}.png`);
  const groups = {
    [`season/${S}/skin`]: skin,
    [`season/${S}/bondboard`]: { '3_0': entry('/s/bb/3_0.png'), '3_2': entry('/s/bb/3_2.png'), '3_3': entry('/s/bb/3_3.png') },
    [`season/${S}/chesslevelsprite`]: { chess_level_icon_5: entry('/s/lv/5.png') },
  };
  const base = { ui: {
    'shopCard/frame_lv1': '/en/f1.png', 'shopCard/frame_lv2': '/en/f2.png', 'shopCard/frame_lv3': '/en/f3.png', 'shopCard/bg_black': '/en/black.png',
    'shopPanel/bg_close': '/en/close.png', 'shopPanel/refresh_bg_normal': '/en/refresh.png', 'shopPanel/level': '/en/level.png',
    'shopCard/img_chess_level_5': '/en/lv5.png', 'bondBoardIcon/3_2': '/en/3_2.png', 'bondBoardIcon/1_0': '/en/1_0.png',
  } };
  const withData = async (m, fn) => {
    const { data } = await import('../../public/js/data.js');
    const get = data.get;
    data.get = (n) => (n === 'assets' ? m : n === 'local' ? { groups: {} } : get.call(data, n));
    try { await fn(); } finally { data.get = get; }
  };

  test('the season view carries the theme sprites and the composed bond boards', async () => {
    const { withSeasonArt, uiUrl } = await import('../../public/js/ui/assetUrls.js');
    const m = withSeasonArt(base, { groups }, S);
    assert.equal(uiUrl(m, 'seasonSkin/chess_frame_normal'), '/s/skin/chess_frame_normal.png');
    assert.equal(uiUrl(m, 'seasonBondBoard/3_0'), '/s/bb/3_0.png');
    assert.equal(uiUrl(base, 'seasonSkin/chess_frame_normal'), null, '盟约 has none');
  });

  test('the shop takes the theme frames (by tier), its sprites by name and has-shop-theme; 盟约 stays on its own', async () => {
    const { withSeasonArt } = await import('../../public/js/ui/assetUrls.js');
    const { shopArt } = await import('../../public/js/ui/shopArt.js');
    await withData(withSeasonArt(base, { groups }, S), async () => {
      const a = shopArt();
      assert.match(a.cls, /has-shop-art/);
      assert.match(a.cls, /has-shop-theme/);
      assert.match(a.style, /--sa-card-frame1:url\("\/s\/skin\/chess_frame_normal\.png"\)/);
      assert.match(a.style, /--sa-card-frame2:url\("\/s\/skin\/chess_frame_level_five\.png"\)/);
      assert.match(a.style, /--sa-card-frame3:url\("\/s\/skin\/chess_frame_level_six\.png"\)/);
      assert.match(a.style, /--sa-card-black:url\("\/s\/skin\/bg_black\.png"\)/);
      assert.match(a.style, /--sa-card-mask:url\("\/s\/skin\/mask_char\.png"\)/);
      assert.match(a.style, /--sa-up-level:url\("\/en\/level\.png"\)/, "the theme's `level` is another sprite");
    });
    await withData(base, async () => {
      const a = shopArt();
      assert.doesNotMatch(a.cls, /has-shop-theme/);
      assert.match(a.style, /--sa-card-frame1:url\("\/en\/f1\.png"\)/);
      assert.doesNotMatch(a.style, /--sa-card-mask/);
    });
  });

  test("tier chips, bond boards and the 🔍 buttons take the season's own where it has them", async () => {
    const { withSeasonArt } = await import('../../public/js/ui/assetUrls.js');
    const { tierChipUrl } = await import('../../public/js/ui/components.js');
    const { bondBoardStyle } = await import('../../public/js/ui/hudArt.js');
    const { checkSprite } = await import('../../public/js/ui/hud.js');
    await withData(withSeasonArt(base, { groups }, S), async () => {
      assert.equal(tierChipUrl(5), '/s/lv/5.png');
      assert.deepEqual(bondBoardStyle(3, 2), { style: '--bb:url("/s/bb/3_2.png");--bb-sz:93.75%', full: false });
      assert.deepEqual(bondBoardStyle(3, 0), { style: '--bb:url("/s/bb/3_0.png");--bb-sz:93.75%', full: false }, 'its unlit board keeps the segments');
      assert.equal(bondBoardStyle(3, 3).full, true);
      assert.deepEqual(checkSprite('btn_check_enemy'), { url: '/s/skin/btn_check_enemy.png', theme: true });
      assert.equal(checkSprite('btn_check_player_back').theme, false, 'a state the theme lacks keeps its own');
    });
    await withData(base, async () => {
      assert.equal(tierChipUrl(5), '/en/lv5.png');
      assert.deepEqual(bondBoardStyle(3, 2), { style: '--bb:url("/en/3_2.png")', full: false });
      assert.deepEqual(bondBoardStyle(3, 0), { style: '--bb:url("/en/1_0.png")', full: false });
      assert.equal(checkSprite('btn_check_enemy').theme, false);
    });
  });
});

describe('the 3/3 确定自选编队 art', () => {
  test("盟约's 3/3 screen and 自选编队 tab draw 规程's extract (withDiyChooseArt), only those folders; 规程 keeps its view", async () => {
    const { withDiyChooseArt, withSeasonArt, uiUrl, bandIconUrl } = await import('../../public/js/ui/assetUrls.js');
    const ext = { groups: {
      [`season/${S}/diychoose`]: { doc_color: entry('/s/dc/doc_color.png'), btn_confirm: entry('/s/dc/btn_confirm.png') },
      [`season/${S}/diychooselevelsprite`]: { diy_choose_level_icon_5_c: entry('/s/dcl/5_c.png') },
      [`season/${S}/diylineup`]: { pop_diy_item_add: entry('/s/dl/pop_diy_item_add.png') },
      [`season/${S}/bandicon`]: { icon_amiya: entry('/s/band/icon_amiya.png') },
      [`season/${S}/medalicon`]: { trophy_level1_icon: entry('/s/medal/1.png') },
    } };
    const base = { bands: { band_amiya: '/assets/band/band_amiya.png' }, ui: { 'medalIcon/trophy_level1_icon': '/en/1.png' } };
    const m = withDiyChooseArt(base, ext);
    const why = "盟约 took the 3/3 step without a client screen of its own: see docs/rules/ui.md 「규정 선발 편성 확정 화면」";
    assert.equal(uiUrl(m, 'diyChooseArt/doc_color'), '/s/dc/doc_color.png', why);
    assert.equal(uiUrl(m, 'diyChooseLevelSprite/diy_choose_level_icon_5_c'), '/s/dcl/5_c.png', why);
    assert.equal(uiUrl(m, 'diyLineupArt/pop_diy_item_add'), '/s/dl/pop_diy_item_add.png', "the 自选编队 tab's lineup draws the same card in both seasons (docs/rules/ui.md 「선발 편성 탭」)");
    assert.equal(uiUrl(m, 'medalIcon/trophy_level1_icon'), '/en/1.png', "盟约's other art stays its own");
    assert.equal(bandIconUrl(m, 'band_amiya'), '/assets/band/band_amiya.png');
    assert.ok(withDiyChooseArt(base, ext) === m, 'built once per manifest and extract');
    assert.equal(uiUrl(base, 'diyChooseArt/doc_color'), null, 'the manifest itself is not changed');
    const season = withSeasonArt(base, ext, S);
    assert.ok(withDiyChooseArt(season, ext) === season, "规程's view already has it");
    assert.ok(withDiyChooseArt(base, { groups: {} }) === base, 'no extract: the CSS fills');
  });

  test('the screen reads its art through withDiyChooseArt', () => {
    const src = readFileSync(path.join(ROOT, 'public/js/screens/diyChoose.js'), 'utf8');
    assert.match(src, /const m = withDiyChooseArt\(gd\.m, data\.get\('local'\)\);/, "盟约's 3/3 would draw the CSS fills (docs/rules/ui.md 「규정 선발 편성 확정 화면」)");
  });
});

describe("the leader ranking's art (ui/avatarBadges.js RANK_ART)", () => {
  const manifest = path.join(ROOT, 'data/local-assets.json');
  const group = existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')).groups?.[`season/${S}/bossrank`] : null;

  test('the css asks for no --bd-* sprite the page does not set', async () => {
    const { RANK_ART } = await import('../../public/js/ui/avatarBadges.js');
    const css = readFileSync(path.join(ROOT, 'public/css/screens/game-panels.css'), 'utf8');
    const used = new Set([...css.matchAll(/var\(--bd-([a-z0-9]+)/g)].map((m) => m[1]));
    assert.deepEqual([...used].sort(), Object.keys(RANK_ART).sort());
  });

  test('the extract holds every sprite: one missing and the whole list falls back to its CSS shapes', { skip: !group && 'no bossrank extract' }, async () => {
    const { RANK_ART } = await import('../../public/js/ui/avatarBadges.js');
    assert.deepEqual(Object.values(RANK_ART).filter((n) => !group[n]), [], 'season_ui.py --only bossrank (docs/rules/ui.md 「순위 창의 그림」)');
  });
});
