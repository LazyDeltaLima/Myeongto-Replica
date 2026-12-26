#!/usr/bin/env python3
"""Extract a 卫戍协议 season's own UI art from a locally installed client (optional, host-side).

A season after 盟约 has art the public mirror does not carry yet and the EN client lacks: its hub backdrop and logos
(activity/[uc]<season>.ab) and the icons its tables add to the shared autochess UI bundles. This tool reads them from
the client that has the season (the CN one: SP_CLIENT_CN, tools/local-extract/client_path.py) and writes, for a season
id of shared/seasons.js:

  season/<id>/backdrop/title      the season hub's background as the event lays it out (SEASONS[id]['backdrop']: the
                                  layers of its on-season entry panel, back to front, at their offsets, and the UI
                                  meshes of its effect holder drawn between them — their dissolve textures may sit in
                                  another bundle, found through --cab-index), one JPEG; and for the moving hub
                                  (public/js/ui/seasonRays.js) the layers under the meshes (base, JPEG), the ones over
                                  them (front, WebP with alpha), the meshes and their material values (rays, JSON) and
                                  their dissolve textures (tex_<texture>)
  season/<id>/logo/<sprite>       the season's logos as they are (SEASONS[id]['logos'])
  season/<id>/banner/tab          the title's season tab picture (SEASONS[id]['banner']): the event's home activity card
                                  art cut to its picture (the part left of `crop` carries the Chinese logo), one JPEG
  season/<id>/logo/<sprite>_ko    a logo whose Chinese title is written over in Korean (SEASONS[id]['logo_ko']): the
                                  Chinese lines are filled with their own row's plate colour and the Korean of the same
                                  msgids (public/i18n/ko.json) is set in the official UI face — the one Font asset of the
                                  game that has Hangul, read from the EN client (SP_CLIENT); maintainer decision 2026-11-08
  season/<id>/logo/<sprite>_<k>x  the logo at k times its size (SEASONS[id]['logo_scales']), and <sprite>_ko_<k>x its
                                  Korean copy with the words set at that size: from an AI upscale with the official
                                  grain put back (grain_kept), else resampled up. The upscale is made outside this tool
                                  from logo/<sprite>.png — Real-ESRGAN's ncnn build, model realesrgan-x4plus:
                                  `realesrgan-ncnn-vulkan -i title_season.png -o x4.png -n realesrgan-x4plus` — and
                                  given once as --logo-upscaled; it is kept in .cache/season-ui-upscaled/ under the
                                  sprite's pixel hash, so later runs (and a changed sprite: none) find it
  season/<id>/<dir>/<sprite>      every sprite of the icon folders the season's tables point at (SEASONS[id]['icons']),
                                  by folder: one name can be in two folders with two pictures (modeicon / modeselecticon);
                                  the texture as packed (the glyph sizes are computed from it), except an entry marked
                                  {'full': True}: at its sprite rect (bondboardicon — a theme lays the pieces over its
                                  own board by CSS, ui/hudArt.js bondBoardStyle, so each must sit where it is in the rect)
  season/<id>/skin/<sprite>       the sprites of the season's default UI theme bundle (SEASONS[id]['skin']), each at its
                                  sprite rect: a texture packed tight is put back where it sits in the rect; and the
                                  textures its materials draw that no sprite wraps, by texture name (damage_fx_scan_light)
  season/<id>/<group>/<sprite>    every sprite the images of a few screen prefabs show (SEASONS[id]['prefabs']), at its
                                  rect: a plain Image's Sprite, or an atlas image's picture cut from its atlas (the
                                  client's own atlas component: `_initAtlas` + `_initSpriteId`) — the prefab's own
                                  references, so a generic name (none, ban, tips) is the one that screen shows; an
                                  entry marked {'particles': True} also gets the textures its particle systems draw
                                  (`tex_<texture>`)
  season/<id>/<group>/<sprite>    the sprites the client sets at run time on those screens (SEASONS[id]['named']), by
                                  name, at their rect
  season/<id>/bondboard/<max>_<n> the bond disc boards as the theme's bond_icon_view_item lays them (SEASONS[id]
                                  ['bondboard']): bg_active (all lit) or bg_inactive, the ring of every segment in grey
                                  (bg_total) and the n lit segments in the theme's colour (bg_actual), from the white
                                  ring pieces bondboardicon/<max>_<n> — one picture per state, n = 0…max
  season/<id>/entry/film          the event's entry animation (SEASONS[id]['entry']) as data for public/js/ui/clipFilm.js:
                                  the RectTransform tree of the film (and the black cover over it), each node's Image
                                  (sprite, type, colour, material), the CanvasGroup alphas, what each material draws
                                  (read from its shader properties) and every keyframe of the panel's entry clip
                                  (tangents kept: Unity's Hermite curves), the hub's own nodes included — one JSON
  season/<id>/entry/<sprite>      the sprites the film's images show, at their rect, and the textures its flipbook
                                  materials sample (`tex_<texture>`)
  season/<id>/<group>/film_<prefab>  a screen prefab drawn with its clips (SEASONS[id]['films']), one JSON: every node
                                  (RectTransform, local rotation, CanvasGroup alpha; Image sprite, type, fill, colour and
                                  material; RawImage texture, uv and material; Text size, colour, alignment; mask;
                                  particles; the Animation and its clips; every other script by class with its fields —
                                  timings such as a slot's enter delay, the material animation wrapper's properties),
                                  every material it uses (shader name, keywords, floats, colours, textures with scale /
                                  offset) and every clip of its Animations (float curves with their class and script,
                                  position / scale / euler / rotation and PPtr curves, events, wrap, length). Pictures and
                                  textures of other bundles are followed through --cab-index; the pictures sit beside the
                                  film in the same group (textures as `tex_<texture>`, a second picture of one name as
                                  `<name>__2`)

into <out>/season/<id>/… and the groups `season/<id>/…` of data/local-assets.json (the other groups are kept; a full
tools/local-extract/extract.py run keeps these). The page looks them up with localAsset('season/<id>/<group>', name).
A newer copy of a bundle in PersistentData/Bundles (a hot update) wins over StreamingAssets/AB/Windows.

Usage:
  .venv-extract/bin/python tools/local-extract/season_ui.py [--season act3autochess] [--game <CN Arknights_Data>]
      [--font-client <EN Arknights_Data>] [--out public/assets/local] [--manifest data/local-assets.json]
      [--cab-index .cache/fx-cab-index-cn.json] [--only <group>]
`--only <group>` writes that one group of the season's 'prefabs' / 'named' (statusbubble, bossrank …) and leaves every
other file and manifest group as it is.
Everything extracted is (c) Hypergryph; for private, non-commercial fan use only. Nothing extracted is committed.
"""
import argparse
import json
import sys
from io import BytesIO
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from client_path import ROOT, bundle, ensure_extract_env, client_data, client_data_cn  # noqa: E402

# The hub of 规程 is `panel_act3autochess_on_entry` (the season running; the off-season panel is not used, maintainer
# decision 2026-11-08): bkg_1 bkg_season_on, bkg_2 bg_season_on and bg_front bg_front_season_on, each centred in a
# 1559×960 frame, bg_front 149 units below the centre (its RectTransform pos y −149). Between bkg_1 and bkg_2 the
# effect holder's three UI meshes (effect_season_on/mask/mesh_1–3: the trapezoid mesh_trapezoid in material
# mat_bg_mesh, the red jagged rays behind the statue) are drawn as the client draws them (backdrop_meshes). The client
# scrolls the rays' first dissolve texture by _Dissolve_Speed × _Time (a 10 s loop); the backdrop JPEG is the moment
# `time` of that loop — the one an official CN hub screenshot (2026-11-18) shows —, the page moves it from there with
# the pieces (rays_doc). The smoke / dust particles are not drawn.
SEASONS = {
    'act3autochess': {
        'bundle': 'activity/[uc]act3autochess.ab',
        'backdrop': {'size': (1559, 960), 'layers': [('bkg_season_on', 0), ('bg_season_on', 0), ('bg_front_season_on', -149)],
                     'meshes': {'panel': 'panel_act3autochess_on_entry', 'holder': 'effect_holder', 'after': 'bkg_season_on',
                                # _Time.y in seconds: the rays of that screenshot (mean alpha off by 0.046 over its open
                                # red, against 0.44 at time 0; 2.55–2.70 s all under 0.06)
                                'time': 2.64}},
        # title_season: the hub's logo (root_title of the entry panel); season_logo: the bare emblem; season_logo_settle_game: the result screen's
        'logos': ['title_season', 'season_logo', 'season_logo_settle_game'],
        # group_season_background (1189×494, the home screen's activity card while the season runs): its logo with the
        # Chinese title sits in x < 380, the tab draws the emblem season_logo over the rest (maintainer decision 2026-11-10)
        'banner': {'sprite': 'group_season_background', 'crop': (380, 0, 1189, 494), 'width': 480},
        # 卫戍协议 in 136–217 × 192–215 and 规程 in 236–308 × 192–232 of title_season (its own pixels); x 222 is plate only
        'logo_ko': {'sprite': 'title_season', 'plate_x': 222, 'colour': (211, 195, 141),
                    'lines': [('卫戍协议', (136, 192, 217, 215)), ('规程', (236, 192, 308, 232))]},
        # the official title_season is 395×282, drawn up to ~475 px high on a 1080p title: sharper copies for large and
        # dense screens, the Korean one with its words set at that size (the page picks one by srcset)
        # an AI upscale (UPSCALED_DIR) gives the outlines; `keep` (the pyramid and the small STRONGHOLD PROTOCOL /
        # REGULATION lines, which an AI redraws wrong) stays resampled (maintainer decision 2026-11-13)
        'logo_scales': {'sprite': 'title_season', 'scales': (2, 3), 'keep': [(98, 188, 222, 238)]},
        'icons': [
            ('ui/autochess/[uc]autochesscommon.ab', ['bandicon', 'bondicon', 'shopitemicon', 'modeicon', 'modeselecticon', 'garrisontypeicon']),
            ('ui/autochess/[uc]autochessouter.ab', ['medalicon', 'enemytypeicon', 'diychooselevelsprite', 'shoplevelsprite', 'chesslevelsprite']),
            ('ui/autochess/[uc]autochessbattle.ab', ['bondphaseicon', 'bufficon', 'modeinfotitle']),
            # the white ring pieces of bond_icon_view_item's bg_total / bg_actual (Simple images 75×75 the controller
            # fills at run time): packed tight (3_1 is 27×40 at (10, 10) of its 75×75 rect), so kept at the rect
            ('ui/autochess/[uc]autochessbattle.ab', ['bondboardicon'], {'full': True}),
            # the 队员信息 dialog's shop level (img_shop_rank, set at run time from the theme): the default theme's own
            # folder — its names (shop_level_1…6) are the shop's too, so the theme's `skin` group holds the other picture
            ('ui/autochess/autochessvariantskin/[uc]ac_n_initial.ab', ['playerdetailshoplevel']),
        ],
        # the 3/3 确定自选编队 screen (public/js/screens/diyChoose.js): its state, tier rows and cards, the shared operator
        # card it holds (the out-of-match 干员调配 card) and that card's bond badge
        'prefabs': [
            ('ui/autochess/[uc]autochessouter.ab', 'diychoose', ['auto_chess_diy_choose_state', 'auto_chess_diy_choose_level_view',
                                                                 'auto_chess_diy_choose_char_view', 'auto_chess_deploy_char_item_view',
                                                                 'auto_chess_deploy_char_card_bond_item']),
            # the 1/3 确认本局信息 briefing (public/js/screens/briefing.js, solo 规程): the stage-info view with its two
            # core bond groups, the bond rows and titles, the banned operators, the map preview, the leader and 特训敌人
            ('ui/autochess/[uc]autochessouter.ab', 'stageinfo', ['auto_chess_stage_info_state', 'prefab_auto_chess_stage_info_view',
                                                                  'auto_chess_single_mode_bond_group', 'prefab_auto_chess_stage_info_bond_group',
                                                                  'prefab_auto_chess_stage_info_bond_item', 'prefab_auto_chess_stage_info_perm_bond_title',
                                                                  'prefab_auto_chess_stage_info_temp_bond_title', 'prefab_auto_chess_stage_info_chess_banned_title',
                                                                  'prefab_auto_chess_stage_info_chess_banned_group', 'prefab_auto_chess_stage_info_chess_banned_item',
                                                                  'prefab_auto_chess_stage_info_enemy_leader', 'prefab_auto_chess_stage_info_enemy_type',
                                                                  'prefab_auto_chess_stage_info_map_preview']),
            # the 队员信息 dialog (public/js/ui/playerDetail.js): its shadow, the row, the bond and operator items, and the
            # list's avatar item it shows in its first column (player_status_item: 前往观战's normal_ob_part — btn_ob_other
            # is a new frame-and-tag picture in this client, the EN one a 98 × 98 square — and its ob_arrow)
            ('ui/autochess/[uc]autochessbattle.ab', 'playerdetail', ['autochess_player_detail_dialog', 'autochess_player_detail_row',
                                                                 'autochess_player_detail_bond_item', 'autochess_player_detail_chess_item',
                                                                 'player_status_item']),
            # the system bubbles a 规程 avatar shows to its right (player_status_item's bubble_cont): 完美作战, a 精英
            # (golden) operator, a shop level, 淘汰 and a leader-damage step (its ✗ n%, three looks) — each a 112 × 100
            # bubble holding its autochess_system_emoji_*
            ('ui/autochess/[uc]autochessbattle.ab', 'statusbubble', ['player_status_perfect_battle_bubble',
                                                                     'player_status_golden_char_bubble',
                                                                     'player_status_shop_level_bubble',
                                                                     'player_status_dead_bubble',
                                                                     'player_status_boss_hit_bubble']),
            # the leader ranking of a boss round (public/js/ui/avatarBadges.js BossDamagePanel): the panel's switch and
            # shadow, the row's ✗ and % pictures, frame and elite gradient, and the row light's particle textures
            ('ui/autochess/[uc]autochessbattle.ab', 'bossrank', ['boss_damage_stats_panel', 'boss_damage_stats_item'],
             {'particles': True}),
            # the in-match enemy dialog beside the 本局信息 one (public/js/ui/enemyDrawer.js): its frame, the enemy row's
            # avatar frame and the ability rows' title tag and bullets
            ('ui/autochess/[uc]autochessbattle.ab', 'enemydialog', ['autochess_hud_enemy_dialog', 'autochess_hud_enemy_item',
                                                                    'autochess_hud_enemy_ability_item']),
            # the 自选编队 tab (public/js/screens/diy.js): the lineup window's tier rows (its tags and the diy_icon) and its
            # empty slot pop_diy_item_add — the slot holds the 3/3 card (auto_chess_deploy_char_item_view, in diychoose)
            ('ui/autochess/[uc]autochessouter.ab', 'diylineup', ['auto_chess_deploy_diy_lineup_state', 'auto_chess_deploy_diy_lineup_slot_view']),
            # the 协议启动 screen before the loading (autochess_battle_ready_state: the four players' and the enemies' Spine
            # slots, their name cards, the hologram in the middle) and the result's two pages (personal, then the
            # team's cards) — their glows are sprites of another bundle, read through the CAB index (`ext`)
            ('ui/autochess/[uc]autochessouter.ab', 'battleready', ['autochess_battle_ready_state', 'autochess_battle_ready_player_spine_item',
                                                                   'autochess_battle_ready_enemy_spine_item', 'autochess_ready_name_card_item'],
             {'ext': True}),
            ('ui/autochess/[uc]autochessouter.ab', 'settlegame', ['auto_chess_settle_game_state', 'auto_chess_settle_game_char_item',
                                                                  'auto_chess_settle_game_player_item', 'auto_chess_settle_player_title_item'],
             {'ext': True}),
            # the theme picker (主题: the list state — the preview, the 更新时间 sort box, the bottom bar's 卫戍语音 /
            # 效果预览 / 设置主题 buttons — and its list card: frame, name plate, the applied check, the chosen frame)
            ('ui/autochess/[uc]autochessouter.ab', 'themeselect', ['auto_chess_variant_skin_list_state',
                                                                   'auto_chess_variant_skin_list_item']),
        ],
        # screens drawn with their clips (season/<id>/<group>/film_<prefab>): (bundle, group, prefabs) — every node,
        # clip, material and picture of each prefab, for a page that plays them as the client does
        'films': [
            ('ui/autochess/[uc]autochessouter.ab', 'battleready', ['autochess_battle_ready_state', 'autochess_battle_ready_player_spine_item',
                                                                   'autochess_battle_ready_enemy_spine_item', 'autochess_ready_name_card_item']),
            ('ui/autochess/[uc]autochessouter.ab', 'settlegame', ['auto_chess_settle_game_state', 'auto_chess_settle_game_char_item',
                                                                  'auto_chess_settle_game_player_item', 'auto_chess_settle_player_title_item']),
        ],
        # pictures the client sets at run time, so no prefab names them: (bundle, group, names), each at its rect — the
        # card's left column (obj_left_info_part) shows the promotion phase (img_char_pharse_normal / _golden:
        # char_elite_base_<phase> / char_elite_gold_<phase>, packed tight in the bundle) and the potential
        # (obj_potential: potential_<p - 1>_small)
        'named': [
            ('ui/autochess/[uc]autochessouter.ab', 'diylineup', [f'char_elite_{k}_{n}' for k in ('base', 'gold') for n in range(3)]),
            # the tier on a leader ranking row's portrait (chess_level_root holds common_chess_level, its _levelSprites)
            ('ui/autochess/[uc]autochesscommon.ab', 'bossrank', [f'img_chess_level_{n}' for n in range(1, 7)]),
            ('arts/potential_hub.ab', 'diylineup', [f'potential_{n}_small' for n in range(6)]),
            # the theme picker's card picture (img_thumbnail) and big preview (img_preview): activity_table
            # autoChessData.skinDataDict thumbnailPicId / previewPicId of the themes this server offers — the default and
            # 乌萨斯齐心团, not 可露希尔 (ac_s_closur, never offered: maintainer decision 2026-11-15)
            ('ui/autochess/[uc]autochessouter.ab', 'themeselect', ['thumbnail_ac_n_initial', 'thumbnail_ac_n_iron',
                                                                   'skin_pre_initial', 'skin_pre_iron']),
        ],
        # activity_table autoChessData.skinConsts.defaultAutoChessSkinId
        'skin': 'ui/autochess/autochessvariantskin/[uc]ac_n_initial.ab',
        # bond_icon_view_item of the theme: bg_total #a1a1a1 at 80 % (its prefab colour), bg_actual in the theme's
        # skinColorDataDict skinDarkColor #00FFC4 — the prefab leaves it white and the client tints it at run time; an
        # official CN screen (2026-11-10) shows the lit segments in that field for two themes at once (the default
        # #00FFC4, the purchased ac_s_closur #2E38FF, not its skinLightColor #00D2FF)
        'bondboard': {'pieces': ('ui/autochess/[uc]autochessbattle.ab', 'bondboardicon'), 'total': (161, 161, 161, 0.8), 'actual': (0, 255, 196, 1.0)},
        # the hub panel plays its legacy Animation clip autochess_entry_season_on (3.17 s) as it opens: the film
        # canvas_front/entry_anim_season_on (off at 2.57 s) under the black cover cover_black_in, then the hub's own
        # nodes come in (canvas_back, title_effect/root_title, bottom_view, top_menu, the side panels)
        'entry': {'panel': 'panel_act3autochess_on_entry', 'film': 'canvas_front/entry_anim_season_on', 'cover': 'cover_black_in',
                  'clip': 'autochess_entry_season_on'},
    },
}
# AI upscales of the logos (--logo-upscaled), kept between runs: <pixel_key of the sprite>.png (git-ignored)
UPSCALED_DIR = ROOT / '.cache' / 'season-ui-upscaled'
# the official UI face with Hangul: a Font asset of the EN client's resources.assets
FONT_ASSETS = 'resources.assets'
FONT_NAME = 'SourceHanSansSC-Bold'
# the backdrop is opaque: a JPEG
BACKDROP_JPEG = {'quality': 90, 'optimize': True}
# the backdrop's layers over its meshes (the moving hub): transparent around the statue, its alpha kept exact
BACKDROP_WEBP = {'quality': 90, 'alpha_quality': 100, 'method': 6}


def bundle_path(game, rel):
    """The current file of a bundle (client_path.bundle: a hashed CN name, PersistentData/Bundles — the hot update — first)."""
    return bundle(game, rel)


def load(game, rel):
    import UnityPy
    p = bundle_path(game, rel)
    if p is None:
        raise SystemExit(f'{rel}: not in {game} (is this the client that has the season?)')
    return UnityPy.load(str(p))


def sprites_by_name(env, names, full=False):
    """{name: image} of the Sprites called `names` (`full`: at the rect); stops when one is missing."""
    out = {}
    for o in env.objects:
        if o.type.name != 'Sprite':
            continue
        d = o.read()
        if d.m_Name in names and d.m_Name not in out:
            out[d.m_Name] = full_rect(d) if full else d.image.convert('RGBA')
    missing = set(names) - set(out)
    if missing:
        raise SystemExit(f'sprites missing: {", ".join(sorted(missing))}')
    return out


def full_rect(d):
    """A Sprite's picture at its rect: the client packs some textures tight (the transparent margin cut away) and keeps
    where they sit in the rect (m_RD.textureRectOffset, from the bottom left); UnityPy hands the tight texture."""
    from PIL import Image
    im = d.image.convert('RGBA')
    w, h = round(d.m_Rect.width), round(d.m_Rect.height)
    if (im.width, im.height) == (w, h):
        return im
    off = d.m_RD.textureRectOffset
    canvas = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    canvas.alpha_composite(im, (round(off.x), round(h - off.y - im.height)))
    return canvas


def tinted(im, rgba):
    """A white sprite in one colour (Unity's Image colour multiplies it)."""
    from PIL import Image
    r, g, b, a = rgba
    out = Image.new('RGBA', im.size, (r, g, b, 255))
    out.putalpha(im.getchannel('A').point(lambda v: round(v * a)))
    return out


def bond_boards(pieces, active, inactive, spec):
    """{'<max>_<n>': image} for max 1…4 and n 0…max (n = max: the full, active disc)."""
    from PIL import Image
    out = {}
    for mx in range(1, 5):
        if f'{mx}_{mx}' not in pieces:
            continue
        for n in range(0, mx + 1):
            bg = active if n == mx else inactive
            board = Image.new('RGBA', bg.size, (0, 0, 0, 0))
            board.alpha_composite(bg)
            board.alpha_composite(tinted(pieces[f'{mx}_{mx}'], spec['total']))
            if n:
                board.alpha_composite(tinted(pieces[f'{mx}_{n}'], spec['actual']))
            out[f'{mx}_{n}'] = board
    return out


def sprites_by_folder(env, folders, full=False):
    """{folder: {name: image}} of the Sprites whose container path is …/arts/<folder>/<name> (`full`: at the rect)."""
    out = {}
    for path, obj in env.container.items():
        if obj.type.name != 'Sprite':
            continue
        parts = path.split('/')
        if len(parts) < 3 or parts[-3] != 'arts' or parts[-2] not in folders:
            continue
        d = obj.read()
        out.setdefault(parts[-2], {})[d.m_Name] = full_rect(d) if full else d.image.convert('RGBA')
    return out


class External:
    """Objects another bundle holds, found through the client's CAB index (fx_extract.py --build-cab-index): `get(holder,
    ref)` is the object a PPtr of `holder` points at, in its own file or in the bundle its m_FileID names. Stops on a
    CAB the index lacks (an index older than the client: build it again)."""

    def __init__(self, game, cab_index):
        self.game, self.index, self.files = game, cab_index, {}

    def get(self, holder, ref):
        fid, pid = (ref or {}).get('m_FileID', 0), (ref or {}).get('m_PathID', 0)
        if not pid:
            return None
        if fid == 0:
            return holder.assets_file.objects.get(pid)
        cab = holder.assets_file.externals[fid - 1].path.split('/')[-1]
        rel = self.index.get(cab) or self.index.get(cab.upper()) or self.index.get(cab.lower())
        if not rel:
            raise SystemExit(f'{cab} is not in the CAB index (an index older than the client: fx_extract.py --build-cab-index)')
        if rel not in self.files:
            import UnityPy
            p = Path(self.game) / rel
            # a hot update keeps the newer copy of the same bundle in PersistentData/Bundles
            for sub in ('StreamingAssets/AB/Windows/', 'PersistentData/Bundles/'):
                if rel.startswith(sub):
                    p = bundle_path(self.game, rel[len(sub):]) or p
            self.files[rel] = {o.path_id: o for o in UnityPy.load(str(p)).objects}
        return self.files[rel].get(pid)


def prefab_sprites(env, roots, ext=None, particles=False):
    """{name: image} of every picture the images under the GameObjects `roots` show: a plain Image's m_Sprite (at its
    rect), or an atlas image's sprite — the client's atlas component: `_initAtlas` (its `_sprites` name / guid / rect,
    the rect from the bottom left, and `_atlases` textures with a separate alpha texture) and `_initSpriteId` (a guid).
    Only references inside the bundle are followed (a picture of another bundle is drawn by its own screen), unless
    `ext` (an External) is given: then a plain Image's sprite of another bundle is read from there too. `particles`: also
    `tex_<texture>` of every texture the particle systems' materials draw (inside the bundle)."""
    from PIL import Image
    objs = {o.path_id: o for o in env.objects}
    atlases = {}

    def atlas(pid):
        if pid not in atlases:
            t = objs[pid].read_typetree()
            tex = {}
            for a in t['_atlases']:
                im = objs[a['texture']['m_PathID']].read().image.convert('RGBA')
                if a['alpha']['m_PathID']:
                    im.putalpha(objs[a['alpha']['m_PathID']].read().image.convert('RGBA').getchannel('R').resize(im.size))
                tex[a['index']] = im
            atlases[pid] = ({s['guid']: s for s in t['_sprites']}, tex)
        return atlases[pid]

    out = {}

    def picture(ct, co):
        sp = ct.get('m_Sprite')
        if sp and sp['m_FileID'] == 0 and sp['m_PathID'] in objs:
            d = objs[sp['m_PathID']].read()
            return d.m_Name, full_rect(d)
        if sp and sp['m_FileID'] and sp['m_PathID'] and ext is not None:
            o = ext.get(co, sp)
            if o is not None and o.type.name == 'Sprite':
                d = o.read()
                return d.m_Name, full_rect(d)
        ref, sid = ct.get('_initAtlas'), ct.get('_initSpriteId')
        if sid and ref and ref['m_FileID'] == 0 and ref['m_PathID'] in objs:
            sprites, tex = atlas(ref['m_PathID'])
            s = sprites.get(sid)
            if not s:
                return None
            r, im = s['rect'], tex[s['atlas']]
            w, h = (r['h'], r['w']) if s['rotate'] else (r['w'], r['h'])
            top = im.height - r['y'] - h
            cut = im.crop((r['x'], top, r['x'] + w, top + h))
            return s['name'], cut.transpose(Image.ROTATE_90) if s['rotate'] else cut
        return None

    def particle_textures(rt):
        for ref in rt['m_Materials']:
            mat = objs.get(ref['m_PathID']) if ref['m_FileID'] == 0 else None
            for _key, slot in (mat.read_typetree()['m_SavedProperties']['m_TexEnvs'] if mat is not None else ()):
                tex = objs.get(slot['m_Texture']['m_PathID']) if slot['m_Texture']['m_FileID'] == 0 else None
                if tex is not None and tex.type.name == 'Texture2D':
                    d = tex.read()
                    out.setdefault(f'tex_{d.m_Name}', d.image.convert('RGBA'))

    def walk(go):
        t = go.read_typetree()
        children = []
        for c in t['m_Component']:
            co = objs.get(c['component']['m_PathID'])
            if co is None or c['component']['m_FileID'] != 0:
                continue
            if co.type.name in ('RectTransform', 'Transform'):
                children = co.read_typetree()['m_Children']
            elif co.type.name == 'ParticleSystemRenderer':
                if particles:
                    particle_textures(co.read_typetree())
            elif co.type.name == 'MonoBehaviour':
                try:
                    got = picture(co.read_typetree(), co)
                except Exception:  # a component without a type tree
                    got = None
                if got and got[0] not in out:
                    out[got[0]] = got[1]
        for ch in children:
            tr = objs.get(ch['m_PathID'])
            if tr is not None:
                walk(objs[tr.read_typetree()['m_GameObject']['m_PathID']])

    by_name = {}
    for o in env.objects:
        if o.type.name == 'GameObject':
            n = o.read_typetree()['m_Name']
            if n in roots and n not in by_name:
                by_name[n] = o
    missing = set(roots) - set(by_name)
    if missing:
        raise SystemExit(f'prefabs missing: {", ".join(sorted(missing))}')
    for n in roots:
        walk(by_name[n])
    return out


def _r(v, n=4):
    return round(float(v), n)


def _slope(v):
    """A tangent; an infinite one (a stepped key: m_IsActive) is null."""
    v = float(v)
    return None if v != v or abs(v) == float('inf') else round(v, 5)


def material_draw(m):
    """What a UI material of the film draws, from its shader properties (no shader is read): a flipbook sheet
    (_Column × _Row frames of _ParticleTex, the frame picked by the image colour's r, tinted _Color1), a circle
    (_InStep / _OutStep of the UV radius, _AdditionMap = scan lines), a dissolve sweep (_Dissolve1_Tex, with
    _Mask_Tex = masked by scan lines) or a plain image; `add` when it blends One + One."""
    f = dict(m['m_SavedProperties']['m_Floats'])
    tex = dict(m['m_SavedProperties']['m_TexEnvs'])
    col = dict(m['m_SavedProperties']['m_Colors'])
    add = f.get('_DstBlend') == 1 or f.get('_Dst') == 1
    out = {'add': True} if add else {}
    if '_Column' in f and '_Row' in f and '_ParticleTex' in tex:
        c = col.get('_Color1') or {'r': 1, 'g': 1, 'b': 1, 'a': 1}
        out.update(kind='sheet', cols=int(f['_Column']), rows=int(f['_Row']), tint=[_r(c['r']), _r(c['g']), _r(c['b'])])
    elif '_InStep' in f and '_OutStep' in f:
        out.update(kind='ring', inStep=_r(f['_InStep']), inSmooth=_r(f.get('_InSmooth', 0)), outStep=_r(f['_OutStep']),
                   outSmooth=_r(f.get('_OutSmooth', 0)), lines=bool(tex.get('_AdditionMap', {}).get('m_Texture', {}).get('m_PathID')))
    elif '_Dissolve1_Tex' in tex:
        out.update(kind='dissolve', masked=bool(tex.get('_Mask_Tex', {}).get('m_Texture', {}).get('m_PathID')))
    return out


def entry_film(env, spec):
    """The entry animation of the season's hub panel: (pictures, film JSON). See the module doc, season/<id>/entry/film."""
    objs = {o.path_id: o for o in env.objects}
    cache = {}

    def tt(pid):
        if pid not in cache:
            o = objs.get(pid)
            try:
                cache[pid] = o.read_typetree() if o is not None else None
            except Exception:
                cache[pid] = None
        return cache[pid]

    def local(ref):
        return ref.get('m_PathID') if isinstance(ref, dict) and ref.get('m_PathID') and ref.get('m_FileID', 0) == 0 else None

    root = next((o for o in env.objects if o.type.name == 'GameObject' and (tt(o.path_id) or {}).get('m_Name') == spec['panel']), None)
    if root is None:
        raise SystemExit(f"entry: no {spec['panel']} in the bundle")
    sprite_ids, mats, nodes = {}, {}, []

    def node(go_pid, path):
        go = tt(go_pid)
        n = {'p': path, 'active': bool(go.get('m_IsActive', 1))}
        rt = None
        for c in go.get('m_Component', []):
            pid = c['component']['m_PathID']
            o = objs.get(pid)
            if o is None:
                continue
            t = o.type.name
            if t == 'RectTransform':
                rt = tt(pid)
                n.update(amin=[_r(rt['m_AnchorMin'][a]) for a in 'xy'], amax=[_r(rt['m_AnchorMax'][a]) for a in 'xy'],
                         pos=[_r(rt['m_AnchoredPosition'][a], 3) for a in 'xy'], size=[_r(rt['m_SizeDelta'][a], 3) for a in 'xy'],
                         piv=[_r(rt['m_Pivot'][a]) for a in 'xy'], scale=[_r(rt['m_LocalScale'][a]) for a in 'xy'])
            elif t == 'CanvasGroup':
                n['alpha'] = _r(tt(pid)['m_Alpha'])
            elif t == 'ParticleSystem':
                n['particles'] = True
            elif t == 'MonoBehaviour':
                m = tt(pid)
                if not m or 'm_Sprite' not in m or 'm_Color' not in m:
                    if m and 'm_ShowMaskGraphic' in m or m and 'm_Softness' in m:
                        n['mask'] = True
                    continue
                c = m['m_Color']
                img = {'type': int(m.get('m_Type', 0)), 'color': [_r(c[a]) for a in 'rgba']}
                sp = m['m_Sprite']
                if local(sp):
                    name = tt(sp['m_PathID'])['m_Name']
                    sprite_ids[sp['m_PathID']] = name
                    img['sprite'] = name
                elif isinstance(sp, dict) and sp.get('m_PathID'):
                    img['sprite'] = None  # a sprite of another bundle (the loading bar's flare): not carried
                mp = local(m.get('m_Material', {}))
                if mp:
                    md = tt(mp)
                    if md['m_Name'] not in mats:
                        mats[md['m_Name']] = dict(material_draw(md), _tex=md['m_SavedProperties']['m_TexEnvs'])
                    img['mat'] = md['m_Name']
                n['img'] = img
        nodes.append(n)
        if rt:
            for ch in rt['m_Children']:
                ct = tt(ch['m_PathID'])
                if ct:
                    g = tt(ct['m_GameObject']['m_PathID'])
                    node(ct['m_GameObject']['m_PathID'], f"{path}/{g['m_Name']}" if path else g['m_Name'])

    # walk only the film and the cover (by their paths under the panel)
    def find(go_pid, parts):
        if not parts:
            return go_pid
        go = tt(go_pid)
        for c in go.get('m_Component', []):
            o = objs.get(c['component']['m_PathID'])
            if o is not None and o.type.name == 'RectTransform':
                for ch in tt(o.path_id)['m_Children']:
                    ct = tt(ch['m_PathID'])
                    if ct and tt(ct['m_GameObject']['m_PathID'])['m_Name'] == parts[0]:
                        return find(ct['m_GameObject']['m_PathID'], parts[1:])
        raise SystemExit(f'entry: no {parts[0]} under {go["m_Name"]}')

    for path in (spec['film'], spec['cover']):
        node(find(root.path_id, path.split('/')), path)

    # the flipbook textures, saved beside the sprites
    pictures = {}
    for name, md in mats.items():
        if md.get('kind') == 'sheet':
            ref = dict(md['_tex']).get('_ParticleTex', {}).get('m_Texture', {})
            tp = local(ref)
            if tp:
                tex = objs[tp].read()
                md['tex'] = f'tex_{tex.m_Name}'
                pictures[md['tex']] = tex.image.convert('RGBA')
        del md['_tex']
    sprites = {}
    for pid, name in sprite_ids.items():
        d = objs[pid].read()
        pictures[name] = full_rect(d)
        b = d.m_Border
        sprites[name] = {'w': round(d.m_Rect.width), 'h': round(d.m_Rect.height), 'border': [_r(b.x), _r(b.y), _r(b.z), _r(b.w)]}

    clip = next((o for o in env.objects if o.type.name == 'AnimationClip' and (tt(o.path_id) or {}).get('m_Name') == spec['clip']), None)
    if clip is None:
        raise SystemExit(f"entry: no clip {spec['clip']}")
    c = tt(clip.path_id)
    curves = []
    for cv in c.get('m_FloatCurves', []):
        curves.append({'p': cv['path'], 'a': cv['attribute'],
                       'k': [[_r(k['time'], 5), _r(k['value'], 5), _slope(k['inSlope']), _slope(k['outSlope'])] for k in cv['curve']['m_Curve']]})
    for cv in c.get('m_ScaleCurves', []):
        curves.append({'p': cv['path'], 'a': 'scale',
                       'k': [[_r(k['time'], 5), [_r(k['value'][a], 5) for a in 'xy'], [_slope(k['inSlope'][a]) for a in 'xy'],
                              [_slope(k['outSlope'][a]) for a in 'xy']] for k in cv['curve']['m_Curve']]})
    length = max((k[0] for cv in curves for k in cv['k']), default=0)
    events = [[_r(e['time'], 5), e['functionName'], e.get('data') or ''] for e in c.get('m_Events', [])]
    film = {'version': 1, 'panel': spec['panel'], 'clip': spec['clip'], 'canvas': [1280, 720], 'length': _r(length, 5),
            'film': spec['film'], 'cover': spec['cover'], 'events': events, 'nodes': nodes, 'materials': mats,
            'sprites': sprites, 'curves': curves}
    return pictures, film


def _plain(v, name_of):
    """A script field as JSON: numbers, strings and lists as they are, a PPtr as the name of what it points at (`name_of`;
    None when unset or in another bundle)."""
    if isinstance(v, dict):
        if set(v) == {'m_FileID', 'm_PathID'}:
            return name_of(v)
        return {k: _plain(x, name_of) for k, x in v.items()}
    if isinstance(v, list):
        return [_plain(x, name_of) for x in v]
    if isinstance(v, float):
        return _r(v, 5)
    return v


def screen_film(env, root_name, ext):
    """One screen prefab with everything its animations need, for drawing it as the client does: (pictures, film JSON).
    See the module doc, season/<id>/<group>/film_<prefab>. Unlike entry_film it walks the whole prefab, reads pictures
    and materials of other bundles through `ext` (an External), and keeps every clip of every Animation in it."""
    import math
    objs = {o.path_id: o for o in env.objects}
    cache = {}

    def tt(pid):
        if pid not in cache:
            o = objs.get(pid)
            try:
                cache[pid] = o.read_typetree() if o is not None else None
            except Exception:
                cache[pid] = None
        return cache[pid]

    def name_of(ref):
        if not ref.get('m_PathID') or ref.get('m_FileID', 0) != 0:
            return None
        t = tt(ref['m_PathID']) or {}
        if t.get('m_Name'):
            return t['m_Name']
        go = t.get('m_GameObject')
        return (tt(go['m_PathID']) or {}).get('m_Name') if go else None

    scripts = {}

    def class_of(o, mb):
        ref = mb.get('m_Script') or {}
        key = (ref.get('m_FileID'), ref.get('m_PathID'))
        if key not in scripts:
            s = ext.get(o, ref)
            st = s.read_typetree() if s is not None else {}
            scripts[key] = '.'.join(x for x in (st.get('m_Namespace'), st.get('m_ClassName')) if x) or None
        return scripts[key]

    root = next((o for o in env.objects if o.type.name == 'GameObject' and (tt(o.path_id) or {}).get('m_Name') == root_name), None)
    if root is None:
        raise SystemExit(f'film: no {root_name} in the bundle')
    pictures, sprites, sprite_pid, mats, textures, clip_refs, nodes = {}, {}, {}, {}, {}, {}, []

    def sprite(holder, ref):
        o = ext.get(holder, ref)
        if o is None or o.type.name != 'Sprite':
            return None
        key = (id(o.assets_file), o.path_id)
        if key not in sprite_pid:
            d = o.read()
            name = d.m_Name
            n = 2
            while name in sprites:  # two pictures with one name (title_deco 209 × 21 and 208 × 24)
                name, n = f'{d.m_Name}__{n}', n + 1
            sprite_pid[key] = name
            pictures[name] = full_rect(d)
            b = d.m_Border
            sprites[name] = {'w': round(d.m_Rect.width), 'h': round(d.m_Rect.height), 'border': [_r(b.x), _r(b.y), _r(b.z), _r(b.w)]}
        return sprite_pid[key]

    def texture(holder, ref):
        o = ext.get(holder, ref)
        if o is None or o.type.name not in ('Texture2D', 'Sprite'):
            return None
        d = o.read()
        if o.type.name == 'Sprite':
            return sprite(holder, ref)
        key = f'tex_{d.m_Name}'
        if key not in textures:
            textures[key] = (id(o.assets_file), o.path_id)
            st = d.m_TextureSettings
            pictures[key] = d.image.convert('RGBA')
            sprites[key] = {'w': d.m_Width, 'h': d.m_Height, 'wrap': [st.m_WrapU, st.m_WrapV], 'filter': st.m_FilterMode}
        return key

    def material(holder, ref):
        o = ext.get(holder, ref)
        if o is None or o.type.name != 'Material':
            return None
        m = o.read_typetree()
        name = m['m_Name']
        if name in mats:
            return name
        sh = ext.get(o, m.get('m_Shader'))
        shader = None
        if sh is not None:
            try:
                shader = sh.read_typetree()['m_ParsedForm']['m_Name']
            except Exception:
                shader = getattr(sh.read(), 'm_Name', None)
        props = m['m_SavedProperties']
        tex = {}
        for k, v in props['m_TexEnvs']:
            if v['m_Texture'].get('m_PathID'):
                tex[k] = {'tex': texture(o, v['m_Texture']), 'scale': [_r(v['m_Scale'][a]) for a in 'xy'],
                          'offset': [_r(v['m_Offset'][a]) for a in 'xy']}
        kw = m.get('m_ValidKeywords') or (m.get('m_ShaderKeywords') or '').split()
        mats[name] = dict(material_draw(m), shader=shader, keywords=kw, queue=m.get('m_CustomRenderQueue'),
                          floats={k: _r(v, 5) for k, v in props['m_Floats']},
                          colors={k: [_r(v[a], 5) for a in 'rgba'] for k, v in props['m_Colors']}, textures=tex)
        return name

    def colour(c):
        return [_r(c[a]) for a in 'rgba']

    def node(go_obj, path):
        go = tt(go_obj.path_id)
        n = {'p': path, 'active': bool(go.get('m_IsActive', 1))}
        rt = None
        for c in go.get('m_Component', []):
            o = ext.get(go_obj, c['component'])
            if o is None:
                continue
            t = o.type.name
            if t == 'RectTransform':
                rt = o.read_typetree()
                q = rt['m_LocalRotation']
                n.update(amin=[_r(rt['m_AnchorMin'][a]) for a in 'xy'], amax=[_r(rt['m_AnchorMax'][a]) for a in 'xy'],
                         pos=[_r(rt['m_AnchoredPosition'][a], 3) for a in 'xy'], size=[_r(rt['m_SizeDelta'][a], 3) for a in 'xy'],
                         piv=[_r(rt['m_Pivot'][a]) for a in 'xy'], scale=[_r(rt['m_LocalScale'][a]) for a in 'xy'])
                if abs(q['x']) > 1e-6 or abs(q['y']) > 1e-6 or abs(q['z']) > 1e-6:
                    n['rot'] = [_r(q[a], 5) for a in 'xyzw']
            elif t == 'CanvasGroup':
                n['alpha'] = _r(o.read_typetree()['m_Alpha'])
            elif t == 'ParticleSystem':
                n['particles'] = True
            elif t == 'Animation':
                a = o.read_typetree()
                names = []
                for ref in a['m_Animations']:
                    clip = ext.get(o, ref)
                    if clip is not None:
                        cname = clip.read_typetree()['m_Name']
                        names.append(cname)
                        clip_refs.setdefault(cname, (path, clip))
                d = ext.get(o, a['m_Animation'])
                n['anim'] = {'clips': names, 'default': d.read_typetree()['m_Name'] if d is not None else None,
                             'auto': bool(a['m_PlayAutomatically'])}
            elif t == 'MonoBehaviour':
                try:
                    m = o.read_typetree()
                except Exception:
                    m = None
                if not m:
                    continue
                cls = class_of(o, m)
                if 'm_Sprite' in m and 'm_Color' in m:
                    img = {'type': int(m.get('m_Type', 0)), 'color': colour(m['m_Color'])}
                    if m['m_Sprite'].get('m_PathID'):
                        img['sprite'] = sprite(o, m['m_Sprite'])
                    if m.get('m_Material', {}).get('m_PathID'):
                        img['mat'] = material(o, m['m_Material'])
                    if int(m.get('m_Type', 0)) == 3:
                        img['fill'] = {'method': m.get('m_FillMethod'), 'amount': _r(m.get('m_FillAmount', 1)),
                                       'origin': m.get('m_FillOrigin'), 'clockwise': bool(m.get('m_FillClockwise', 1))}
                    if m.get('m_PreserveAspect'):
                        img['preserveAspect'] = True
                    if cls and cls != 'UnityEngine.UI.Image':
                        img['class'] = cls
                    n['img'] = img
                elif 'm_Texture' in m and 'm_UVRect' in m:
                    uv = m['m_UVRect']
                    raw = {'color': colour(m['m_Color']), 'uv': [_r(uv[k]) for k in ('x', 'y', 'width', 'height')]}
                    if m['m_Texture'].get('m_PathID'):
                        raw['tex'] = texture(o, m['m_Texture'])
                    if m.get('m_Material', {}).get('m_PathID'):
                        raw['mat'] = material(o, m['m_Material'])
                    n['raw'] = raw
                elif 'm_FontData' in m and 'm_Text' in m:
                    fd = m['m_FontData']
                    n['text'] = {'size': fd['m_FontSize'], 'align': fd['m_Alignment'], 'style': fd['m_FontStyle'],
                                 'lineSpacing': _r(fd['m_LineSpacing']), 'color': colour(m['m_Color']), 'text': m['m_Text']}
                elif 'm_ShowMaskGraphic' in m or 'm_Softness' in m:
                    n['mask'] = True
                else:
                    fields = {k: _plain(v, name_of) for k, v in m.items()
                              if k not in ('m_GameObject', 'm_Enabled', 'm_Script', 'm_Name', 'm_ObjectHideFlags',
                                           'm_CorrespondingSourceObject', 'm_PrefabInstance', 'm_PrefabAsset', 'm_EditorHideFlags',
                                           'm_EditorClassIdentifier')}
                    for k, v in m.items():  # a texture a script sets on its material (the material animation wrapper)
                        if isinstance(v, dict) and v.get('enable') and isinstance(v.get('texture'), dict) and v['texture'].get('m_PathID'):
                            fields[k]['texture'] = texture(o, v['texture'])
                    n.setdefault('scripts', []).append({'class': cls, 'enabled': bool(m.get('m_Enabled', 1)), 'fields': fields})
        nodes.append(n)
        if rt:
            for ch in rt['m_Children']:
                ct = ext.get(go_obj, ch)
                if ct is None:
                    continue
                g = ext.get(ct, ct.read_typetree()['m_GameObject'])
                node(g, f"{path}/{tt(g.path_id)['m_Name']}" if path else tt(g.path_id)['m_Name'])

    node(root, '')

    def keys(cv, vec=None):
        out = []
        for k in cv['curve']['m_Curve']:
            if vec:
                out.append([_r(k['time'], 5), [_r(k['value'][a], 5) for a in vec], [_slope(k['inSlope'][a]) for a in vec],
                            [_slope(k['outSlope'][a]) for a in vec]])
            else:
                out.append([_r(k['time'], 5), _r(k['value'], 5), _slope(k['inSlope']), _slope(k['outSlope'])])
        return out

    clips = {}
    for cname, (owner, clip) in sorted(clip_refs.items()):
        c = clip.read_typetree()
        curves = []
        for cv in c.get('m_FloatCurves', []):
            row = {'p': cv['path'], 'a': cv['attribute'], 'cls': cv['classID'], 'k': keys(cv)}
            if cv['classID'] == 114 and cv.get('script', {}).get('m_PathID'):
                row['script'] = class_of(clip, {'m_Script': cv['script']})
            curves.append(row)
        for field, attr, vec in (('m_PositionCurves', 'position', 'xyz'), ('m_ScaleCurves', 'scale', 'xyz'),
                                 ('m_EulerCurves', 'euler', 'xyz'), ('m_RotationCurves', 'rotation', 'xyzw')):
            for cv in c.get(field, []):
                curves.append({'p': cv['path'], 'a': attr, 'k': keys(cv, vec)})
        for cv in c.get('m_PPtrCurves', []):
            curves.append({'p': cv['path'], 'a': cv['attribute'], 'cls': cv['classID'],
                           'pptr': [[_r(k['time'], 5), sprite(clip, k['value']) or name_of(k['value'])] for k in cv['curve']]})
        times = [k[0] for cv in curves for k in cv.get('k', cv.get('pptr', []))]
        st = c.get('m_MuscleClip', {})
        stop = st.get('m_StopTime') if isinstance(st, dict) else None
        length = max(times, default=0)
        if isinstance(stop, (int, float)) and math.isfinite(stop) and stop > length:
            length = stop
        clips[cname] = {'owner': owner, 'legacy': bool(c.get('m_Legacy')), 'wrap': c.get('m_WrapMode'),
                        'sampleRate': _r(c.get('m_SampleRate', 60)), 'length': _r(length, 5),
                        'events': [[_r(e['time'], 5), e['functionName'], e.get('data') or '', _r(e.get('floatParameter', 0)),
                                    e.get('intParameter', 0)] for e in c.get('m_Events', [])],
                        'curves': curves}
    film = {'version': 1, 'root': root_name, 'canvas': [1280, 720], 'nodes': nodes, 'materials': mats,
            'sprites': sprites, 'clips': clips}
    return pictures, film


def compose_backdrop(images, spec, meshes=None, only=None, opaque=True):
    """The backdrop's layers back to front (`only`: just these names) on black, RGB — or on nothing, RGBA, when not
    `opaque`; `meshes` = {layer name: [RGBA frame, …]} drawn right after that layer."""
    from PIL import Image
    w, h = spec['size']
    canvas = Image.new('RGBA', (w, h), (0, 0, 0, 255 if opaque else 0))
    for name, dy in spec['layers']:
        if only is not None and name not in only:
            continue
        im = images[name]
        canvas.alpha_composite(im, ((w - im.width) // 2, round(h / 2 - dy - im.height / 2)))
        for layer in (meshes or {}).get(name, []):
            canvas.alpha_composite(layer)
    return canvas.convert('RGB') if opaque else canvas


def rays_doc(recs, spec):
    """The backdrop meshes as data for public/js/ui/seasonRays.js: each mesh once (its own positions, uv, triangles),
    and per drawn copy the map to the backdrop's pixels (y down: x' = m[0]·(x, y, 1), y' = m[1]·(x, y, 1)), colour,
    alpha and each dissolve texture's settings — the texture itself is the entry `tex_<name>` of the same group."""
    ms = spec['meshes']
    meshes = {}
    for r in recs:
        mesh = {'pos': [round(float(v), 6) for v in r['local'].reshape(-1)],
                'uv': [round(float(v), 6) for v in r['uv'].reshape(-1)],
                'tri': [int(i) for i in r['tri'].reshape(-1)]}
        if meshes.setdefault(r['mesh'], mesh) != mesh:
            raise SystemExit(f"backdrop meshes: two meshes named {r['mesh']}")
    return {'version': 1, 'size': list(spec['size']), 'time': ms['time'], 'meshes': meshes, 'draws': [{
        'name': r['name'], 'mesh': r['mesh'], 'matrix': [[round(v, 6) for v in row] for row in r['matrix']],
        'rgb': [round(v, 6) for v in r['rgb']], 'alpha': round(r['alpha'], 6),
        'dissolve': [{'tex': f"tex_{t['name']}", 'wrap': list(t['wrap']), 'scale': [round(v, 6) for v in t['scale']],
                      'offset': [round(v, 6) for v in t['offset']], 'speed': [round(v, 6) for v in t['speed']],
                      'threshold': round(t['threshold'], 6), 'smoothness': round(t['smoothness'], 6), 'invert': t['invert']}
                     for t in r['dissolve']],
    } for r in recs]}


# Torappu/UI/UI-Fx-Common, as its pixel stage draws with no keyword on (UNITY_UI_CLIP_RECT only clips — the meshes'
# RectMask2D is the backdrop's own size): rgb = _Color · vertex colour (the Graphic's m_Color),
# a = Π smoothstep(saturate((tex.r · tex.a, or 1 − that when _DissolveN_Invert) − _DissolveN_Threshold) ÷
# _DissolveN_Smoothness) over the two dissolve textures (when _Dissolve), each sampled at uv · _ST.xy + _ST.zw +
# _Dissolve_Speed (.xy the first, .zw the second) × _Time.y — the UnityPerCamera clock in this variant, the
# TORAPPU_UI_UNSCALED_TIME ones read _TorappuUnscaledTime instead — × vertex alpha, × _Mask_Tex.a (when _Mask), all ×
# _Intensity, blended SrcAlpha / OneMinusSrcAlpha (_Dst 10). An unset texture is the shader's default white.
FX_COMMON_ZERO = ('_Distortion', '_RgbCtrl', '_BaseTex_Channel', '_Dissolve1_Distortion', '_Dissolve2_Distortion')
FX_COMMON_UNSET = ('_MainTex', '_BaseTex', '_Mask_Tex')


def backdrop_meshes(env, game, spec, cab_index):
    """The UI meshes of the hub panel's effect holder (SEASONS[id]['backdrop']['meshes']) as the client places them in
    the backdrop's frame (UIMeshImage: the mesh scaled by its bounds to its RectTransform's width — _matchRect /
    _matchByWidth —, turned by _targetRotation, y 180 mirroring it; then the node's scale, z rotation and position from
    the frame's centre), with their material's colour and dissolve textures: [{name, pos (pixels, y down), uv, tri, rgb,
    alpha, dissolve: [{name, image, pixels, wrap, scale, offset, speed, threshold, smoothness, invert}]}] — draw_mesh
    draws one at a clock. Stops on any setting this does not draw (another shader form, a keyword, distortion, an
    offset or turned parent, an anchor off the centre)."""
    import math
    import UnityPy
    import numpy as np
    ms = spec['meshes']
    w, h = spec['size']
    objs = {o.path_id: o for o in env.objects}
    cache = {}

    def tt(pid):
        if pid not in cache:
            cache[pid] = objs[pid].read_typetree() if pid in objs else None
        return cache[pid]

    def rect(go):
        for c in go['m_Component']:
            o = objs.get(c['component']['m_PathID'])
            if o is not None and o.type.name == 'RectTransform':
                return tt(o.path_id)
        raise SystemExit(f"backdrop meshes: {go['m_Name']} has no RectTransform")

    def children(go):
        return [tt(tt(ch['m_PathID'])['m_GameObject']['m_PathID']) for ch in rect(go)['m_Children']]

    def find(go, name):
        for ch in children(go):
            if ch['m_Name'] == name:
                return ch
            got = find(ch, name)
            if got:
                return got
        return None

    def centred(rt, where):
        if any(abs(rt[k][a] - 0.5) > 1e-6 for k in ('m_AnchorMin', 'm_AnchorMax', 'm_Pivot') for a in 'xy'):
            raise SystemExit(f'backdrop meshes: {where} is not anchored at its centre')

    root = next((tt(o.path_id) for o in env.objects if o.type.name == 'GameObject' and tt(o.path_id)['m_Name'] == ms['panel']), None)
    holder = root and find(root, ms['holder'])
    if holder is None:
        raise SystemExit(f"backdrop meshes: no {ms['holder']} under {ms['panel']}")

    ext_envs = {}

    def texture(mat_obj, ref):
        """A material's texture as float RGBA rows from v = 0 up, with its wrap mode and name; None when unset."""
        fid, pid = ref.get('m_FileID', 0), ref.get('m_PathID', 0)
        if not pid:
            return None
        if fid == 0:
            o = objs[pid]
        else:
            cab = mat_obj.assets_file.externals[fid - 1].path.split('/')[-1]
            rel = cab_index.get(cab)
            if not rel:
                raise SystemExit(f'backdrop meshes: {cab} is not in the CAB index (give --cab-index)')
            if rel not in ext_envs:
                ext_envs[rel] = {x.path_id: x for x in UnityPy.load(str(Path(game) / rel)).objects}
            o = ext_envs[rel].get(pid)
            if o is None:
                raise SystemExit(f'backdrop meshes: texture {pid} not in {rel}')
        tex = o.read()
        st = tex.m_TextureSettings
        if st.m_WrapU not in (0, 1) or st.m_WrapV not in (0, 1):
            raise SystemExit(f'backdrop meshes: texture {tex.m_Name} wraps by {st.m_WrapU}/{st.m_WrapV} (not repeat / clamp)')
        im = tex.image.convert('RGBA')
        return {'name': tex.m_Name, 'image': im, 'pixels': np.asarray(im, np.float32)[::-1] / 255,
                'wrap': (st.m_WrapU, st.m_WrapV)}

    out = []

    def walk(go, ox, oy, chain):
        """`chain`: the nodes between the holder and this one, which must neither turn nor scale a mesh under them."""
        if not go.get('m_IsActive', 1):
            return
        rt = rect(go)
        x, y = ox + rt['m_AnchoredPosition']['x'], oy + rt['m_AnchoredPosition']['y']
        mb = None
        for c in go['m_Component']:
            o = objs.get(c['component']['m_PathID'])
            if o is not None and o.type.name == 'MonoBehaviour' and '_targetMesh' in (tt(o.path_id) or {}):
                mb = tt(o.path_id)
        if mb and mb.get('m_Enabled', 1):
            for name, prt in chain:
                centred(prt, name)
                q, s = prt['m_LocalRotation'], prt['m_LocalScale']
                if abs(q['w']) < 1 - 1e-6 or any(abs(s[a] - 1) > 1e-6 for a in 'xy'):
                    raise SystemExit(f'backdrop meshes: {name} turns or scales the mesh {go["m_Name"]}')
            centred(rt, go['m_Name'])
            out.append(draw(go, rt, mb, x, y))
        for ch in children(go):
            walk(ch, x, y, chain + [(go['m_Name'], rt)])

    def draw(go, rt, m, cx, cy):
        where = go['m_Name']
        if not (m.get('_matchRect') and m.get('_matchByWidth')) or (m.get('_targetTexture') or {}).get('m_PathID'):
            raise SystemExit(f'backdrop meshes: {where} is not matched by width or has its own texture')
        rot = m.get('_targetRotation') or {'x': 0, 'y': 0, 'z': 0}
        if rot['x'] % 360 or rot['z'] % 360 or rot['y'] % 180:
            raise SystemExit(f'backdrop meshes: {where} turns its mesh by {rot}')
        mat_obj = objs[m['m_Material']['m_PathID']]
        md = tt(mat_obj.path_id)
        p = md['m_SavedProperties']
        f, tex, col = dict(p['m_Floats']), dict(p['m_TexEnvs']), dict(p['m_Colors'])
        if '_Dissolve1_Tex' not in tex or '_Dissolve_Speed' not in col or md.get('m_ValidKeywords') or f.get('_HG_UI_ANM_ON'):
            raise SystemExit(f"backdrop meshes: {where}'s material {md['m_Name']} is not a UI-Fx-Common one without keywords")
        if any(f.get(k, 0) for k in FX_COMMON_ZERO) or any(tex.get(k, {}).get('m_Texture', {}).get('m_PathID') for k in FX_COMMON_UNSET):
            raise SystemExit(f"backdrop meshes: {md['m_Name']} uses distortion, a base / mask texture or vertex-colour control")
        if f.get('_Dst') != 10:
            raise SystemExit(f"backdrop meshes: {md['m_Name']} blends with _Dst {f.get('_Dst')}")
        # the mesh: positions, uv0 (stream 0, float channels), triangles
        mt = tt(m['_targetMesh']['m_PathID'])
        vd = mt['m_VertexData']
        n, raw, ch = vd['m_VertexCount'], bytes(vd['m_DataSize']), vd['m_Channels']
        if mt['m_IndexFormat'] != 0 or any(c['stream'] for c in ch) or ch[0]['format'] or ch[4]['format'] or ch[4]['dimension'] != 2:
            raise SystemExit(f"backdrop meshes: mesh {mt['m_Name']} is not float positions + uv0 in one stream of 16-bit triangles")
        stride = len(raw) // n
        buf = np.frombuffer(raw, np.uint8).reshape(n, stride)
        pos = buf[:, ch[0]['offset']:ch[0]['offset'] + 8].copy().view(np.float32).astype(np.float64)
        uv = buf[:, ch[4]['offset']:ch[4]['offset'] + 8].copy().view(np.float32).astype(np.float64)
        tri = np.frombuffer(bytes(mt['m_IndexBuffer']), np.uint16).reshape(-1, 3)
        k = rt['m_SizeDelta']['x'] / (pos[:, 0].max() - pos[:, 0].min())
        q = rt['m_LocalRotation']
        if abs(q['x']) > 1e-6 or abs(q['y']) > 1e-6:
            raise SystemExit(f'backdrop meshes: {where} turns out of the screen plane')
        th = 2 * math.atan2(q['z'], q['w'])
        c, s = math.cos(th), math.sin(th)
        # mesh → backdrop pixels (y down), one affine map: the y 180 mirror, the width match, the node's scale, its z
        # turn and its place from the frame's centre
        sx = k * rt['m_LocalScale']['x'] * (-1 if rot['y'] % 360 else 1)
        sy = k * rt['m_LocalScale']['y']
        matrix = [[sx * c, -sy * s, w / 2 + cx], [-sx * s, -sy * c, h / 2 - cy]]
        px = matrix[0][0] * pos[:, 0] + matrix[0][1] * pos[:, 1] + matrix[0][2]
        py = matrix[1][0] * pos[:, 0] + matrix[1][1] * pos[:, 1] + matrix[1][2]
        dissolve = []
        if f.get('_Dissolve', 0) > 0:
            sp = col['_Dissolve_Speed']
            for i in (1, 2):
                t = texture(mat_obj, tex[f'_Dissolve{i}_Tex']['m_Texture'])
                if t is None:
                    continue  # white: tex.r · tex.a = 1 everywhere
                sc, off = tex[f'_Dissolve{i}_Tex']['m_Scale'], tex[f'_Dissolve{i}_Tex']['m_Offset']
                dissolve.append({**t, 'scale': (sc['x'], sc['y']), 'offset': (off['x'], off['y']),
                                 'speed': (sp['r'], sp['g']) if i == 1 else (sp['b'], sp['a']),
                                 'threshold': f[f'_Dissolve{i}_Threshold'], 'smoothness': f[f'_Dissolve{i}_Smoothness'],
                                 'invert': bool(f.get(f'_Dissolve{i}_Invert', 0))})
                if dissolve[-1]['smoothness'] <= 0:
                    raise SystemExit(f"backdrop meshes: {md['m_Name']} dissolves with no smoothness")
        k_int = f.get('_Intensity', 1)
        vc = m['m_Color']
        mc = col.get('_Color', {'r': 1, 'g': 1, 'b': 1, 'a': 1})
        return {'name': where, 'mesh': mt['m_Name'], 'local': pos, 'matrix': matrix,
                'pos': np.stack([px, py], 1), 'uv': uv, 'tri': tri.astype(int),
                'rgb': [float(np.clip(mc[a] * vc[a] * k_int, 0, 1)) for a in 'rgb'],
                'alpha': float(vc['a'] * mc['a'] * k_int), 'dissolve': dissolve}

    walk(holder, 0.0, 0.0, [])
    if not out:
        raise SystemExit(f"backdrop meshes: no UI mesh under {ms['holder']}")
    return out


def _sample(t, uv):
    """Bilinear sample of a dissolve texture (backdrop_meshes) at uv, its wrap mode per axis (0 repeat, 1 clamp)."""
    import numpy as np
    a, (wu, wv) = t['pixels'], t['wrap']
    th, tw = a.shape[:2]
    x = (uv[..., 0] % 1 if wu == 0 else np.clip(uv[..., 0], 0, 1)) * tw - 0.5
    y = (uv[..., 1] % 1 if wv == 0 else np.clip(uv[..., 1], 0, 1)) * th - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    ix = (lambda i: i % tw) if wu == 0 else (lambda i: np.clip(i, 0, tw - 1))
    iy = (lambda i: i % th) if wv == 0 else (lambda i: np.clip(i, 0, th - 1))
    g = lambda yy, xx: a[iy(yy), ix(xx)]  # noqa: E731
    return (g(y0, x0) * (1 - fx) + g(y0, x0 + 1) * fx) * (1 - fy) + (g(y0 + 1, x0) * (1 - fx) + g(y0 + 1, x0 + 1) * fx) * fy


def draw_mesh(rec, size, clock):
    """One mesh of backdrop_meshes drawn into a frame of the backdrop's size at the shader clock `clock` (_Time.y, s) —
    the same arithmetic public/js/ui/seasonRays.js runs on the GPU for the moving hub."""
    import math
    import numpy as np
    from PIL import Image
    w, h = size
    px, py = rec['pos'][:, 0], rec['pos'][:, 1]
    uv = rec['uv']
    # each pixel centre takes the uv of the one triangle it falls in (no seam is drawn twice)
    uvb = np.full((h, w, 2), np.nan, np.float32)
    for a, b, d in rec['tri']:
        xs, ys = px[[a, b, d]], py[[a, b, d]]
        x0, x1 = max(math.floor(xs.min()), 0), min(math.ceil(xs.max()), w - 1)
        y0, y1 = max(math.floor(ys.min()), 0), min(math.ceil(ys.max()), h - 1)
        den = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
        if x0 > x1 or y0 > y1 or abs(den) < 1e-12:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        l0 = ((ys[1] - ys[2]) * (gx - xs[2]) + (xs[2] - xs[1]) * (gy - ys[2])) / den
        l1 = ((ys[2] - ys[0]) * (gx - xs[2]) + (xs[0] - xs[2]) * (gy - ys[2])) / den
        l2 = 1 - l0 - l1
        inside = (l0 >= -1e-6) & (l1 >= -1e-6) & (l2 >= -1e-6)
        sub = uvb[y0:y1 + 1, x0:x1 + 1]
        sub[inside] = (l0[..., None] * uv[a] + l1[..., None] * uv[b] + l2[..., None] * uv[d])[inside]
    cover = ~np.isnan(uvb[..., 0])
    uv0 = np.nan_to_num(uvb)
    alpha = cover.astype(np.float32)
    for t in rec['dissolve']:
        v = _sample(t, uv0 * t['scale'] + [t['offset'][0] + t['speed'][0] * clock, t['offset'][1] + t['speed'][1] * clock])
        dv = v[..., 0] * v[..., 3]
        if t['invert']:
            dv = 1 - dv
        x = np.clip((dv - t['threshold']) / t['smoothness'], 0, 1)
        alpha *= x * x * (3 - 2 * x)
    img = np.zeros((h, w, 4), np.float32)
    img[..., :3] = rec['rgb']
    img[..., 3] = np.clip(alpha * rec['alpha'], 0, 1)
    return Image.fromarray((img * 255 + 0.5).astype(np.uint8), 'RGBA')


def official_font(font_client):
    import UnityPy
    p = Path(font_client) / FONT_ASSETS
    if not p.exists():
        raise SystemExit(f'{p}: missing (the EN client carries the UI face with Hangul)')
    for o in UnityPy.load(str(p)).objects:
        if o.type.name == 'Font':
            f = o.read()
            if f.m_Name == FONT_NAME:
                return bytes(f.m_FontData)
    raise SystemExit(f'{FONT_NAME}: no such Font in {p}')


def pixel_key(image):
    """The name an upscale of `image` is kept under in UPSCALED_DIR: a hash of its pixels, so a changed sprite (a hot
    update) never takes the upscale of the old one."""
    import hashlib
    return hashlib.sha256(f'{image.mode}{image.size}'.encode() + image.tobytes()).hexdigest()[:16]


def grain_kept(image, upscaled, keep):
    """An AI upscale of `image` with the official picture's texture back: the AI draws clean outlines but smooths the
    film grain of the flat areas away, so the fine detail of `image` resampled to the same size (its high-pass) is added
    everywhere but on the AI's outlines; the boxes `keep` (the sprite's own pixels) are the resampled picture as it is."""
    import cv2
    import numpy as np
    from PIL import Image
    f = upscaled.width / image.width
    ai = np.asarray(upscaled.convert('RGBA')).astype(np.float32)
    lz = np.asarray(image.resize(upscaled.size, Image.LANCZOS)).astype(np.float32)
    lum = cv2.cvtColor(ai[..., :3].astype(np.uint8), cv2.COLOR_RGB2GRAY)
    edges = cv2.dilate(cv2.Canny(lum, 60, 160), np.ones((5, 5), np.uint8)).astype(np.float32) / 255
    edges = np.clip(cv2.GaussianBlur(edges, (0, 0), 0.6 * f) * 1.6, 0, 1)[..., None]
    out = ai.copy()
    out[..., :3] += (lz[..., :3] - cv2.GaussianBlur(lz[..., :3], (0, 0), f)) * (1 - edges)
    mask = np.zeros(ai.shape[:2], np.float32)
    for x0, y0, x1, y1 in keep:
        mask[round(y0 * f):round(y1 * f), round(x0 * f):round(x1 * f)] = 1
    mask = cv2.GaussianBlur(mask, (0, 0), 1.5 * f)[..., None]
    out = out * (1 - mask) + lz * mask
    return Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8), 'RGBA')


def scaled_logo(image, k, upscaled=None):
    """`image` at k times its size: from `upscaled` (a larger copy of the same picture, e.g. made by an AI upscaler, at
    least k times as large) brought down to it, else resampled up (Lanczos; Pillow premultiplies the alpha)."""
    from PIL import Image
    size = (image.width * k, image.height * k)
    src = image
    if upscaled is not None:
        if abs(upscaled.width / image.width - upscaled.height / image.height) > 0.02 or upscaled.width < size[0]:
            raise SystemExit(f'--logo-upscaled is {upscaled.width}×{upscaled.height}: not a ≥{k}× copy of {image.width}×{image.height}')
        src = upscaled
    return src if src.size == size else src.resize(size, Image.LANCZOS)


def korean_logo(image, spec, font_bytes, ko, k=1):
    """The logo with its Chinese lines written over in Korean; `image` is the sprite at k times its size, the boxes and
    the plate column of `spec` are the sprite's own pixels (scaled here), so the Korean is set at the picture's size."""
    from PIL import ImageDraw, ImageFont
    im = image.copy()
    px = im.load()
    boxes = [(msgid, tuple(v * k for v in box)) for msgid, box in spec['lines']]
    plate_x = spec['plate_x'] * k + k // 2
    for _, (x0, y0, x1, y1) in boxes:
        for y in range(y0, y1):
            plate = px[plate_x, y]
            for x in range(x0, x1):
                px[x, y] = plate
    draw = ImageDraw.Draw(im)
    for msgid, (x0, y0, x1, y1) in boxes:
        text = ko.get(msgid)
        if not isinstance(text, str) or not text:
            raise SystemExit(f'public/i18n/ko.json has no Korean for {msgid}')
        w, h = x1 - x0, y1 - y0
        for size in range(90 * k, 6, -1):  # the largest size that fits the Chinese line's box, centred in it
            font = ImageFont.truetype(BytesIO(font_bytes), size)
            l, t, r, b = draw.textbbox((0, 0), text, font=font)
            if r - l <= w and b - t <= h:
                draw.text((x0 + (w - (r - l)) // 2 - l, y0 + (h - (b - t)) // 2 - t), text, font=font,
                          fill=tuple(spec['colour']) + (255,))
                break
    return im


def main(argv=None):
    ensure_extract_env(argv)
    import aklz4  # noqa: F401  (registers the client's LZ4 variant with UnityPy)
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--season', default='act3autochess', choices=sorted(SEASONS))
    ap.add_argument('--game', help='the Arknights_Data folder of the client that has the season (default SP_CLIENT_CN)')
    ap.add_argument('--font-client', help='the Arknights_Data folder holding the Hangul UI face (default SP_CLIENT)')
    ap.add_argument('--out', default=str(ROOT / 'public/assets/local'))
    ap.add_argument('--manifest', default=str(ROOT / 'data/local-assets.json'))
    ap.add_argument('--logo-upscaled', help="a larger copy of the season's logo (SEASONS[id]['logo_scales'] sprite, as "
                    'written to logo/<sprite>.png), e.g. from an AI upscaler: its sharper copies are cut from it '
                    'instead of resampled')
    ap.add_argument('--cab-index', default=str(ROOT / '.cache/fx-cab-index-cn.json'),
                    help="the CAB index of --game (the bundles the backdrop meshes' textures live in)")
    ap.add_argument('--only', metavar='GROUP', help="write only this group of the season's 'prefabs' / 'named'")
    args = ap.parse_args(argv)
    game = args.game or client_data_cn()
    if not game:
        raise SystemExit('no client with the season: give --game or set SP_CLIENT_CN')
    font_client = args.font_client or client_data()
    spec = SEASONS[args.season]
    base = f'season/{args.season}'
    out_root = Path(args.out)
    groups = {}

    def save(group, name, im, fmt='png'):
        sub = f'{base}/{group}'
        folder = out_root / sub
        folder.mkdir(parents=True, exist_ok=True)
        fname = f'{name}.{fmt}'
        if fmt == 'jpg':
            im.save(folder / fname, 'JPEG', **BACKDROP_JPEG)
        elif fmt == 'webp':
            im.save(folder / fname, 'WEBP', **BACKDROP_WEBP)
        else:
            im.save(folder / fname)
        groups.setdefault(sub, {})[name] = {'path': f'/assets/local/{sub}/{fname}', 'w': im.width, 'h': im.height, 'kind': 'Sprite'}

    def save_json(group, name, doc):
        sub = f'{base}/{group}'
        (out_root / sub).mkdir(parents=True, exist_ok=True)
        (out_root / sub / f'{name}.json').write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        groups.setdefault(sub, {})[name] = {'path': f'/assets/local/{sub}/{name}.json', 'kind': 'Data'}

    cab_cache = []

    def external():
        if not cab_cache:
            cab_path = Path(args.cab_index)
            if not cab_path.exists():
                raise SystemExit(f'{cab_path}: missing (the CAB index of this client: fx_extract.py --build-cab-index)')
            cab_cache.append(External(game, json.loads(cab_path.read_text(encoding='utf-8'))))
        return cab_cache[0]

    def save_prefabs():
        for rel, group, roots, *opt in spec.get('prefabs', []):
            if args.only not in (None, group):
                continue
            ext = external() if opt and opt[0].get('ext') else None
            for name, im in sorted(prefab_sprites(load(game, rel), roots, ext, bool(opt and opt[0].get('particles'))).items()):
                save(group, name, im)

    def save_named():
        for rel, group, names in spec.get('named', []):
            if args.only not in (None, group):
                continue
            for name, im in sorted(sprites_by_name(load(game, rel), set(names), full=True).items()):
                save(group, name, im)

    def write_manifest(mine):
        """Put the written groups in the manifest; the old groups `mine` names are dropped first."""
        man = Path(args.manifest)
        doc = {'version': 1, 'source': 'local-client', 'count': 0, 'groups': {}}
        if man.exists():
            doc = json.loads(man.read_text(encoding='utf-8'))
        old = {k: v for k, v in (doc.get('groups') or {}).items() if not mine(k)}
        doc['groups'] = {**old, **groups}
        doc['count'] = sum(len(v) for v in doc['groups'].values())
        man.write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        n = sum(len(v) for v in groups.values())
        for sub in sorted(groups):
            print(f'  {sub}: {len(groups[sub])}')
        print(f'done: {n} files under {out_root}/{base}, manifest {man} ({doc["count"]} entries)')
        return 0

    if args.only:
        if any(args.only == group for _rel, group, _roots in spec.get('films', [])):
            raise SystemExit(f'--only {args.only}: that group also holds films (run without --only)')
        save_prefabs()
        save_named()
        if not groups:
            raise SystemExit(f"--only {args.only}: no such group in the season's 'prefabs' / 'named'")
        return write_manifest(lambda k: k in groups)

    env = load(game, spec['bundle'])
    names = {n for n, _ in spec['backdrop']['layers']} | set(spec['logos'])
    if spec.get('banner'):
        names.add(spec['banner']['sprite'])
    art = sprites_by_name(env, names)
    bd = spec['backdrop']
    recs, frames = None, None
    if bd.get('meshes'):
        cab_path = Path(args.cab_index)
        if not cab_path.exists():
            raise SystemExit(f'{cab_path}: missing (the CAB index of this client: fx_extract.py --build-cab-index)')
        recs = backdrop_meshes(env, game, bd, json.loads(cab_path.read_text(encoding='utf-8')))
        frames = {bd['meshes']['after']: [draw_mesh(r, bd['size'], bd['meshes']['time']) for r in recs]}
    save('backdrop', 'title', compose_backdrop(art, bd, frames), 'jpg')
    if recs:
        # the moving hub (public/js/ui/seasonRays.js): the layers under the meshes, the meshes as data, the layers over them
        names = [n for n, _ in bd['layers']]
        cut = names.index(bd['meshes']['after']) + 1
        save('backdrop', 'base', compose_backdrop(art, bd, only=names[:cut]), 'jpg')
        save('backdrop', 'front', compose_backdrop(art, bd, only=names[cut:], opaque=False), 'webp')
        textures = {t['name']: t['image'] for r in recs for t in r['dissolve']}
        for name, im in sorted(textures.items()):
            save('backdrop', f'tex_{name}', im)
        save_json('backdrop', 'rays', rays_doc(recs, bd))
    for n in spec['logos']:
        save('logo', n, art[n])
    bn = spec.get('banner')
    if bn:
        from PIL import Image
        im = art[bn['sprite']].crop(bn['crop']).convert('RGB')
        save('banner', 'tab', im.resize((bn['width'], round(im.height * bn['width'] / im.width)), Image.LANCZOS), 'jpg')
    lk = spec.get('logo_ko')
    if lk:
        ko = json.loads((ROOT / 'public/i18n/ko.json').read_text(encoding='utf-8'))
        font = official_font(font_client)
        save('logo', f"{lk['sprite']}_ko", korean_logo(art[lk['sprite']], lk, font, ko))
    ls = spec.get('logo_scales')
    if ls:
        import shutil
        from PIL import Image
        kept = UPSCALED_DIR / f"{pixel_key(art[ls['sprite']])}.png"
        if args.logo_upscaled:
            kept.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(args.logo_upscaled, kept)
        upscaled = None
        if kept.exists():
            upscaled = grain_kept(art[ls['sprite']], Image.open(kept).convert('RGBA'), ls.get('keep', []))
        else:
            print(f"note: no AI upscale of {ls['sprite']} at {kept}: its sharper copies are only resampled "
                  '(--logo-upscaled, see the top of this file)', file=sys.stderr)
        for k in ls['scales']:
            im = scaled_logo(art[ls['sprite']], k, upscaled)
            save('logo', f"{ls['sprite']}_{k}x", im)
            if lk and lk['sprite'] == ls['sprite']:
                save('logo', f"{lk['sprite']}_ko_{k}x", korean_logo(im, lk, font, ko, k))
    for rel, folders, *opt in spec['icons']:
        found = sprites_by_folder(load(game, rel), set(folders), full=bool(opt and opt[0].get('full')))
        for folder in folders:
            if folder not in found:
                print(f'warn: {rel} has no arts/{folder}', file=sys.stderr)
            for name, im in sorted(found.get(folder, {}).items()):
                save(folder, name, im)
    save_prefabs()
    for rel, group, roots in spec.get('films', []):
        fenv = load(game, rel)
        for root_name in roots:
            pictures, film = screen_film(fenv, root_name, external())
            for name, im in sorted(pictures.items()):
                save(group, name, im)
            save_json(group, f'film_{root_name}', film)
    save_named()
    if spec.get('skin'):
        senv = load(game, spec['skin'])
        skin = {}
        for o in senv.objects:
            if o.type.name == 'Sprite':
                d = o.read()
                if d.m_Name not in skin:
                    skin[d.m_Name] = full_rect(d)
                    save('skin', d.m_Name, skin[d.m_Name])
        # the textures the theme's materials draw that no Sprite wraps (the boss-damage glow's scan_light is an Image
        # without a sprite whose material damage_rank_scan_light draws damage_fx_scan_light), by the texture's name
        local = {o.path_id: o for o in senv.objects}
        for o in senv.objects:
            if o.type.name != 'Material':
                continue
            for _key, env_ in o.read_typetree()['m_SavedProperties']['m_TexEnvs']:
                ref = env_['m_Texture']
                tex = local.get(ref['m_PathID']) if ref['m_FileID'] == 0 else None
                if tex is None or tex.type.name != 'Texture2D':
                    continue
                d = tex.read()
                if d.m_Name not in skin:
                    skin[d.m_Name] = d.image.convert('RGBA')
                    save('skin', d.m_Name, skin[d.m_Name])
        if spec.get('bondboard'):
            rel, folder = spec['bondboard']['pieces']
            pieces = sprites_by_folder(load(game, rel), {folder}, full=True).get(folder, {})
            for name, im in sorted(bond_boards(pieces, skin['bg_active'], skin['bg_inactive'], spec['bondboard']).items()):
                save('bondboard', name, im)

    if spec.get('entry'):
        pictures, film = entry_film(env, spec['entry'])
        for name, im in sorted(pictures.items()):
            save('entry', name, im)
        save_json('entry', 'film', film)

    return write_manifest(lambda k: k == base or k.startswith(base + '/'))


if __name__ == '__main__':
    sys.exit(main())
