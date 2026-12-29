#!/usr/bin/env python3
"""Extract an official 卫戍协议 in-match UI theme (AUTOCHESS_SKIN) from the local CN client (optional, host-side).

Only 乌萨斯齐心团 (`ac_n_iron`, the 规程 season's reward theme) is read whole; the default theme `ac_n_initial` is the
page's own hand-built HUD, and 可露希尔 (`ac_s_closur`) is not offered (maintainer decision 2026-11-15). Of the default
theme only parts of the shop are read (PARTS, export_part: the card's same-chess light, the upgrade box's level-up light —
maintainer decision 2026-11-29 — and the folded shop's locked panel): its themes/ac_n_initial/prefabs.json has `part` 1 and
only those prefabs, each the root down to its part nodes. 盟约's default look is read the same way from the EN client's
battle bundle (PARTS autochessbattle → themes/autochessbattle; --game-en, --cab-index-en). Ported by hand
from upstream (sganggs/Stronghold-Protocol v0.4.0 tools/local-extract/autochess_themes.py and ui_components.py), cut to
what the prefab renderer reads: no theme.json / layout.json packs, thumbnails, summary or canvas shop documents.

For each theme of THEMES it reads two bundles of the CN client (SP_CLIENT_CN, tools/local-extract/client_path.py; a
newer copy in PersistentData/Bundles, a hot update, wins over StreamingAssets/AB/Windows) and writes:

  themes/<id>/prefabs.json   one JSON, no indentation: {spPrefabs: 1, id, colors, slots, hubs, fonts, clips, textures,
                             prefabs, voice}
                             - voice: trigger → {probability, cd, priority, lines}: the activity table's
                               skinVoiceTriggerDataDict rows with the theme's lines of skinSoundPreviewDict (placeType =
                               the trigger, voiceId = the clip below), in priority order (theme_voice; the page's
                               ui/themeVoice.js plays them)
                             - colors: the theme's row of the activity table's autoChessData.skinColorDataDict
                               (skinDarkColor, bondIconColor, bondColor, chessNameColor …: key → #RRGGBB[AA]), read
                               from the season's cached table (--activity-table, default
                               .cache/gamedata-<season>/excel/activity_table.json: node tools/build-data.mjs --season
                               <season> downloads it); the page takes the theme's colours from here, not from a table
                               of its own
                             - prefabs: every prefab of the theme bundle by its path under Prefabs/ (lower case:
                               group_hud, panel_countdown, banner/round_start, shop/panel_shop_main …) as a node tree:
                               RectTransform (anchors, pivot, size, position, scale, z rotation; a plain
                               Transform's local position as pos), active flag,
                               CanvasGroup alpha, Image (sprite, its file, type, colour, fill, 9-slice, material),
                               Text (size, colour, alignment, bitmap font, best fit), RawImage, layout groups, fitters,
                               layout elements, masks, sliders, status drivers, tweens, colour groups, Spine graphics,
                               particles (fx: fx_extract.particle_system's record of the node's ParticleSystem, its
                               material's texture in `textures`, its shader's name and the UI-Fx-Common controls
                               fxc; uiParticle: the Coffee UIParticle that draws them), the Animation's clips and
                               every other script's references
                               into the prefab (node ids, ui_components.py controller)
                             - clips: every legacy AnimationClip of the bundle and those its prefabs take from another
                               (ui_components.clip_info)
                             - textures: the effect materials' own textures by name → {file, w, h}
                             - fonts: the bitmap fonts (glyph rects) with their texture's file
                             - slots: skin_config — the client's slot → prefab or sprite of this theme (size, pos,
                               colour, font size); a slot whose asset is another theme's names it in borrowedFrom (the
                               theme lends 连胜 / 首领伤害 / drag-to-sell / the outer countdown from ac_n_initial, which
                               the page draws with its own default pieces)
                             - hubs: the sprite hubs (chess frame per level, level icon, shop level text …): key → file
  themes/<id>/sprites/<n>.webp  every Sprite of the bundle at its rect (lossless WebP; a second sprite of one name is
                             <n>_2 — 乌萨斯齐心团 has two `char` and two `bg_1`, so a node's file comes from the sprite it
                             points at, never from the name), the sprites its prefabs take from other bundles (the shared
                             fxcommon glows and sweeps, ac_n_initial's frozen / disabled card mattes, an autochesscommon
                             icon: image.from names the bundle), and tex_<texture>.webp for a material or font texture no
                             full-size sprite wraps
  themes/<id>/voice/<clip>.mp3  the theme's effect voices (audio/autochess_skin_se/<id>.ab: CN_001 …), MP3 through
                             ffmpeg (--ffmpeg, SP_FFMPEG or ffmpeg on PATH); which trigger plays which clip is
                             prefabs.json `voice`

and the group `themes/<id>` of data/local-assets.json, keyed by the path under the theme folder ('prefabs.json',
'sprites/char_2.webp', 'voice/cn_001.mp3'; the other groups are kept, and a full extract.py run keeps this one).

Another bundle's object is found by its CAB through the CN client's CAB index (--cab-index, default
.cache/fx-cab-index-cn.json: fx_extract.py --game <CN> --build-cab-index …).

The walk stops with an error, not a default, on what it does not know: a component type or script no reader takes and
IGNORED_SCRIPTS does not list, a layout group / tween / clip curve of an unknown script (ui_components.UnknownUI), a
skin_config key or slot asset it cannot place, an unreadable object, a missing activity table or colour row, a colour that
is not #RRGGBB[AA], a voice trigger row or line it cannot read or place (theme_voice). Extend the readers or the lists,
with the reason.

Usage:
  .venv-extract/bin/python tools/local-extract/autochess_themes.py [--theme ac_n_iron] [--part ac_n_initial] [--game <CN Arknights_Data>]
      [--out public/assets/local] [--manifest data/local-assets.json] [--cab-index .cache/fx-cab-index-cn.json]
      [--ffmpeg <ffmpeg>] [--activity-table <activity_table.json>]
Everything extracted is (c) Hypergryph; for private, non-commercial fan use only. Nothing extracted is committed.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from client_path import BUNDLE_ROOTS, ROOT, bundle, ensure_extract_env, client_data, client_data_cn  # noqa: E402
import ui_components as uic  # noqa: E402
import fx_extract  # noqa: E402

THEME_SUB = 'themes'
THEMES = {
    'ac_n_iron': {
        'skin': 'ui/autochess/autochessvariantskin/[uc]ac_n_iron.ab',
        'voice': 'audio/autochess_skin_se/ac_n_iron.ab',
        'season': 'act3autochess',  # its colours are this season's activity table (the 盟约 table has no skin data)
    },
}
# the themes a slot may borrow from: named in a skin_config asset path, never extracted whole here
OTHER_THEMES = ('ac_n_initial', 'ac_s_closur')
# A theme read only in part (export_part): the page draws the default theme's HUD by hand, but the shop effects it shows
# are the official prefab's own nodes, clips and particles (maintainer decision 2026-11-29). theme id → its bundle, its
# colour season (None: no skin colour row), the client it is read from (cn: SP_CLIENT_CN and --cab-index; en: SP_CLIENT
# and --cab-index-en), the asset key prefix its prefabs are keyed under (None: Prefabs/, prefab_key) and {prefab key:
# the paths of its nodes under the prefab root}: each node is walked whole, its ancestors only as the boxes it sits in
# (part_shell). Written as themes/<id>/prefabs.json with `part` set and only those prefabs, with only the sprites,
# materials and clips those nodes use (part_objects).
PARTS = {
    'ac_n_initial': {
        'skin': 'ui/autochess/autochessvariantskin/[uc]ac_n_initial.ab',
        'season': 'act3autochess',
        'client': 'cn',
        'root': None,
        'nodes': {
            # the shop card's same-chess light (AutoChessBattleShopCardView._repeatedFxNode)
            'shop/autochess_shop_card_item': ('root/panel_main/btn_card/state_fx_triple',),
            # the upgrade box's level-up light (AutoChessBattleShopUpgradeView._upgradeAnim), and the folded shop's locked
            # panel (AutoChessBattleShopMainView._enableToggle): its bg_lock is another sprite than the button plate's
            'shop/panel_shop_main': ('state_unfold/panel_unfold/root_layout/group_upgrade/fx_level_up', 'state_disable/btn_disable'),
        },
    },
    # 盟约's default look: the battle bundle of the EN client (the CN client has moved on to 规程) — the same effect nodes,
    # materials, sprites and clip curves as ac_n_initial's, their boxes, particle places and the arrow's curve apart
    # (공식 클라에서 확인); the 盟约 activity table has no skin colour row
    'autochessbattle': {
        'skin': 'ui/autochess/[uc]autochessbattle.ab',
        'season': None,
        'client': 'en',
        'root': 'ui/autochess/[uc]autochessbattle/',
        'nodes': {
            'shop/autochess_shop_card_item': ('root/panel_main/btn_card/state_fx_triple',),
            'shop/autochess_shop': ('main_view/state_unfold/panel_unfold/root_layout/group_upgrade/fx_level_up',
                                    'main_view/state_disable/btn_disable'),
        },
    },
}
BUNDLE_DIRS = BUNDLE_ROOTS  # the hot-update copy first; which file a bundle name is: client_path.bundle
SLOT_KEYS = frozenset({'prefab', 'sprite', 'size', 'pos', 'color', 'fontSize'})
IMAGE_TYPES = {0: 'simple', 1: 'sliced', 2: 'tiled', 3: 'filled'}
# component types with nothing the page draws: CanvasRenderer only says the node renders through its Graphic
PLAIN_TYPES = frozenset({'CanvasRenderer'})
# MonoBehaviours no reader takes, by script path id → why the page does not need them. Any other one stops the walk.
# (Script ids are the same objects in every UI bundle of one client build; the class names are those MonoScripts'.)
IGNORED_SCRIPTS = {
    5350083703478588915: 'Torappu.UI.AnimationWrapper: starts its node\'s Animation clips when a status driver or panel '
                         'asks; the clips are on the node (clips)',
    -9182154752451157865: 'NonDrawingGraphic: a raycast target that draws nothing',
    2866189912293311487: 'Torappu.UI.UIButton: click handling; the page binds its own controls',
    3100614551204952596: 'Torappu.UI.UIButtonKeyBoardConfig: the PC client\'s keyboard shortcut for a button',
    2058841772986282465: 'Torappu.UI.AutoChess.AutoChessStylizedEmptyPanel: a panel class with no fields',
    -2113341588653666510: 'Torappu.UI.TwoStateActiveSwitcher: switches its _activeNode on and off — the controller '
                          'reader records that node when it is set; here it is null',
}
# field-less scripts that still mean something, by script id
SOFT_MASKABLE_SCRIPT = -1823550057183131918  # SoftMasking.SoftMaskable: the node fades by its parent SoftMask
SAFE = re.compile(r'[^A-Za-z0-9_.\-\[\]]+')


class ThemeError(RuntimeError):
    """What this extractor does not know or cannot place: fix the reader or the list, never default it."""


def num(value):
    """3 decimal places; whole numbers stay ints so the JSON does not write 132.0."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return value
    rounded = round(float(value), 3)
    if abs(rounded - round(rounded)) < 1e-9:
        return int(round(rounded))
    return rounded


def safe_stem(name):
    return SAFE.sub('_', str(name)).strip('._')[:120] or 'unnamed'


def border_slice(border):
    """Unity sprite border (x=left, y=bottom, z=right, w=top) → CSS 9-slice [top, right, bottom, left]; None when 0."""
    if border is None:
        return None
    if isinstance(border, dict):
        left, bottom, right, top = (border.get('x', 0), border.get('y', 0), border.get('z', 0), border.get('w', 0))
    else:
        left, bottom, right, top = border[0], border[1], border[2], border[3]
    parts = [float(top or 0), float(right or 0), float(bottom or 0), float(left or 0)]
    if all(abs(part) < 0.001 for part in parts):
        return None
    return [num(part) for part in parts]


def color_hex(color):
    """Unity 0–1 RGBA → #RRGGBB, or #RRGGBBAA when alpha is not opaque."""
    if not isinstance(color, dict):
        return None

    def channel(key, default):
        try:
            value = float(color.get(key, default))
        except (TypeError, ValueError):
            value = default
        return int(round(min(1.0, max(0.0, value)) * 255))

    red, green, blue, alpha = channel('r', 0), channel('g', 0), channel('b', 0), channel('a', 1)
    if alpha >= 255:
        return f'#{red:02X}{green:02X}{blue:02X}'
    return f'#{red:02X}{green:02X}{blue:02X}{alpha:02X}'


def normalize_hex(value, what='skin_config colour'):
    """A colour (#RRGGBB or #RRGGBBAA) → #RRGGBB when opaque, else #RRGGBBAA; ThemeError when it is not one."""
    text = str(value or '').strip().upper()
    if not isinstance(value, str) or not re.fullmatch(r'#[0-9A-F]{6}([0-9A-F]{2})?', text):
        raise ThemeError(f'{what} {value!r} is not #RRGGBB[AA]')
    return text[:7] if len(text) == 9 and text.endswith('FF') else text


def season_table(season):
    """The season's cached activity table (tools/build-data.mjs --season <season>; tools/gamedata-url.mjs SEASON_GAMEDATA)."""
    return ROOT / '.cache' / f'gamedata-{season}' / 'excel' / 'activity_table.json'


def theme_colors(table, theme_id):
    """The theme's row of autoChessData.skinColorDataDict → {key: #RRGGBB[AA]} in the table's order, autochessSkinId
    left out. table: the activity table (a dict) or its path. ThemeError on a missing table, dict or row, a row of
    another id, a value that is not a colour."""
    if not isinstance(table, dict):
        path = Path(table)
        if not path.exists():
            raise ThemeError(f'{path}: no activity table (node tools/build-data.mjs --season <season> downloads it)')
        table = json.loads(path.read_text(encoding='utf-8'))
    colors = (table.get('autoChessData') or {}).get('skinColorDataDict')
    if not isinstance(colors, dict):
        raise ThemeError('activity table: no autoChessData.skinColorDataDict')
    row = colors.get(theme_id)
    if not isinstance(row, dict):
        raise ThemeError(f'skinColorDataDict has no row {theme_id} (rows: {sorted(colors)})')
    if row.get('autochessSkinId') != theme_id:
        raise ThemeError(f'skinColorDataDict {theme_id}: autochessSkinId is {row.get("autochessSkinId")!r}')
    out = {key: normalize_hex(value, f'skinColorDataDict {theme_id}.{key}')
           for key, value in row.items() if key != 'autochessSkinId'}
    if not out:
        raise ThemeError(f'skinColorDataDict {theme_id} has no colours')
    return out


VOICE_SIGNAL = 'ON_AC_SKIN_SE'  # the audio signal of every theme voice row (audio_data.json battle.ON_AC_SKIN_SE.<id>.<clip>)
VOICE_TRIGGER_KEYS = frozenset({'trigger', 'probability', 'cd', 'priority'})


def _activity(table):
    if not isinstance(table, dict):
        path = Path(table)
        if not path.exists():
            raise ThemeError(f'{path}: no activity table (node tools/build-data.mjs --season <season> downloads it)')
        table = json.loads(path.read_text(encoding='utf-8'))
    return table.get('autoChessData') or {}


def theme_voice(table, theme_id, voices):
    """The theme's effect voices by trigger: autoChessData.skinVoiceTriggerDataDict (probability, cd, priority — the same
    rows for every theme) with the theme's lines of skinSoundPreviewDict (placeType = the trigger, voiceId = the clip)
    → {trigger: {probability, cd, priority, lines: ['voice/cn_001.mp3', …]}} in priority order; a trigger the theme has
    no line for is left out. voices: the voice files export_voice wrote. ThemeError on a missing dict or row, a trigger
    row of unknown keys or values, a line of an unknown trigger, another signal, a clip that was not extracted, or an
    extracted clip no line plays."""
    data = _activity(table)
    rows = data.get('skinVoiceTriggerDataDict')
    if not isinstance(rows, dict) or not rows:
        raise ThemeError('activity table: no autoChessData.skinVoiceTriggerDataDict')
    triggers = {}
    for key, row in rows.items():
        if not isinstance(row, dict) or set(row) != VOICE_TRIGGER_KEYS or row.get('trigger') != key:
            raise ThemeError(f'skinVoiceTriggerDataDict {key}: {row!r} is not {{trigger, probability, cd, priority}}')
        p, cd, pri = row['probability'], row['cd'], row['priority']
        if not all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in (p, cd, pri)) \
                or not 0 < p <= 1 or cd < 0 or pri != int(pri):
            raise ThemeError(f'skinVoiceTriggerDataDict {key}: probability {p!r}, cd {cd!r}, priority {pri!r}')
        triggers[key] = {'probability': p, 'cd': cd, 'priority': int(pri), 'lines': []}
    lines = (data.get('skinSoundPreviewDict') or {}).get(theme_id)
    if not isinstance(lines, list) or not lines:
        raise ThemeError(f'skinSoundPreviewDict has no lines for {theme_id}')
    have = set(voices)
    used = set()
    for line in sorted(lines, key=lambda r: r.get('sortId', 0) if isinstance(r, dict) else 0):
        voice_id = str((line or {}).get('voiceId') or '')
        rel = f'voice/{voice_id.lower()}.mp3'
        where = f'skinSoundPreviewDict {theme_id} {voice_id or repr(line)}'
        if line.get('placeType') not in triggers:
            raise ThemeError(f'{where}: placeType {line.get("placeType")!r} is no skinVoiceTriggerDataDict trigger')
        if line.get('sfxPlaySignal') != VOICE_SIGNAL or line.get('sfxSubSignal') != f'{theme_id}.{voice_id.lower()}':
            raise ThemeError(f'{where}: signal {line.get("sfxPlaySignal")!r} {line.get("sfxSubSignal")!r}')
        if rel not in have:
            raise ThemeError(f'{where}: {rel} is not in the voice bundle')
        triggers[line['placeType']]['lines'].append(rel)
        used.add(rel)
    if have - used:
        raise ThemeError(f'{theme_id}: voices no skinSoundPreviewDict line plays: {sorted(have - used)}')
    return {k: v for k, v in sorted(triggers.items(), key=lambda kv: kv[1]['priority']) if v['lines']}


def asset_key(path):
    """An official asset path (skin_config, a hub value, a container) → lower case, '/' separated, no extension, no dyn/."""
    low = str(path or '').replace('\\', '/').lower()
    low = re.sub(r'\.(png|prefab|asset|anim|mat|fontsettings|json)$', '', low)
    return low[len('dyn/'):] if low.startswith('dyn/') else low


def prefab_key(container_path, root=None):
    """A prefab's key: its path under Prefabs/ (under `root`, an asset key prefix, for a bundle that keeps its prefabs
    elsewhere — 盟约's battle bundle), lower case, no extension (banner/round_start, group_hud, shop/autochess_shop)."""
    low = asset_key(container_path)
    if root is not None:
        if not low.startswith(root):
            raise ThemeError(f'prefab {container_path} is not under {root}')
        return low[len(root):]
    marker = low.rfind('/prefabs/')
    if marker < 0:
        raise ThemeError(f'prefab {container_path} is not under Prefabs/')
    return low[marker + len('/prefabs/'):]


def owner_theme(path, theme_id):
    """The theme a skin_config asset path belongs to: theme_id, one of OTHER_THEMES, or ThemeError."""
    low = asset_key(path)
    for tid in (theme_id, *OTHER_THEMES):
        if f'/[uc]{tid}/' in low:
            return tid
    raise ThemeError(f'skin_config asset {path} names no known theme')


def parse_slots(doc, theme_id, prefab_keys, sprite_of):
    """skin_config → {slot: meta}. meta: size / pos {x, y}, color, fontSize, and the asset — this theme's `prefab` (its
    key in prefabs) or `sprite` (its file), or another theme's in borrowedFrom + its official path. sprite_of(asset key)
    gives this theme's sprite file or None. ThemeError on a key, colour or asset it cannot place."""
    if isinstance(doc, str):
        doc = json.loads(doc)
    if not isinstance(doc, dict):
        raise ThemeError('skin_config is not an object')
    out = {}
    for name, slot in doc.items():
        if not isinstance(slot, dict):
            raise ThemeError(f'skin_config {name} is not an object')
        extra = set(slot) - SLOT_KEYS
        if extra:
            raise ThemeError(f'skin_config {name}: unknown keys {sorted(extra)} (SLOT_KEYS)')
        if slot.get('prefab') and slot.get('sprite'):
            raise ThemeError(f'skin_config {name}: both a prefab and a sprite')
        meta = {}
        for key in ('size', 'pos'):
            if key in slot:
                part = slot[key]
                if not isinstance(part, dict) or set(part) - {'x', 'y'}:
                    raise ThemeError(f'skin_config {name}.{key} is not {{x, y}}')
                meta[key] = {'x': num(float(part.get('x', 0))), 'y': num(float(part.get('y', 0)))}
        if 'color' in slot:
            meta['color'] = normalize_hex(slot['color'])
        if 'fontSize' in slot:
            meta['fontSize'] = num(slot['fontSize'])
        kind = 'prefab' if slot.get('prefab') else 'sprite' if slot.get('sprite') else None
        if kind:
            path = slot[kind]
            owner = owner_theme(path, theme_id)
            if owner != theme_id:
                meta['borrowedFrom'] = owner
                meta['official'] = path
            elif kind == 'prefab':
                key = prefab_key(path)
                if key not in prefab_keys:
                    raise ThemeError(f'skin_config {name}: prefab {path} is not in the theme bundle')
                meta['prefab'] = key
            else:
                file = sprite_of(asset_key(path))
                if not file:
                    raise ThemeError(f'skin_config {name}: sprite {path} is not in the theme bundle')
                meta['sprite'] = file
        out[name] = meta
    return out


def hub_rows(hubs, theme_id, sprite_of):
    """{hub: [[key, file]]} of the sprite hubs (MonoBehaviour `_keys` / `_values`); ThemeError on a value it cannot place."""
    out = {}
    for name, (keys, values) in sorted(hubs.items()):
        if len(keys) != len(values):
            raise ThemeError(f'hub {name}: {len(keys)} keys, {len(values)} values')
        rows = []
        for key, value in zip(keys, values):
            if owner_theme(value, theme_id) != theme_id:
                raise ThemeError(f'hub {name} {key}: {value} is another theme\'s')
            file = sprite_of(asset_key(value))
            if not file:
                raise ThemeError(f'hub {name} {key}: {value} is not in the theme bundle')
            rows.append([key, file])
        out[name] = rows
    return out


def merge_groups(old, new):
    """The manifest groups: `old` with every group of `new` replaced."""
    groups = {g: v for g, v in old.items() if g not in new}
    groups.update(new)
    return dict(sorted(groups.items()))


# ---- Unity side (UnityPy objects; imported only when a theme runs) ----

def _pptr(value):
    if isinstance(value, dict):
        return int(value.get('m_FileID') or 0), int(value.get('m_PathID') or 0)
    if value is None:
        return 0, 0
    return int(getattr(value, 'm_FileID', 0) or 0), int(getattr(value, 'path_id', 0) or getattr(value, 'm_PathID', 0) or 0)


def _vec2(value):
    if not isinstance(value, dict):
        return [0, 0]
    return [num(value.get('x', 0)), num(value.get('y', 0))]


def _tree(obj, what):
    try:
        return obj.read_typetree()
    except Exception as err:  # noqa: BLE001 — every failure is the same stop
        raise ThemeError(f'{what}: {obj.type.name} {obj.path_id} unreadable ({err})') from err


def _local(objects, pointer, what):
    """The object a PPtr names inside this bundle; None for a null pointer; ThemeError when it is outside or missing."""
    file_id, path_id = _pptr(pointer)
    if not path_id:
        return None
    if file_id or path_id not in objects:
        raise ThemeError(f'{what}: points outside the theme bundle ({file_id}, {path_id})')
    return objects[path_id]


def external_cab(objects, file_id):
    """The CAB name of a PPtr's m_FileID (1-based into the serialized file's externals)."""
    assets = next(iter(objects.values())).assets_file
    ext = assets.externals
    if not 0 < file_id <= len(ext):
        raise ThemeError(f'external file {file_id} of {len(ext)}')
    return Path(str(ext[file_id - 1].path).replace('\\', '/')).name.lower()


def _object_name(pointer, objects):
    """m_Name of the object a PPtr points at inside this bundle, or None (null or another bundle's)."""
    file_id, path_id = _pptr(pointer)
    if file_id or not path_id or path_id not in objects:
        return None
    return _tree(objects[path_id], 'name').get('m_Name') or None


class _Ref:
    """A reference to a GameObject of the prefab being walked; becomes its node id once the walk is done."""
    __slots__ = ('pid',)

    def __init__(self, pid):
        self.pid = pid


def _ref_to(pointer, objects, ctx):
    """PPtr (GameObject or any component) → _Ref of its GameObject, or None (null, or outside this bundle)."""
    file_id, path_id = _pptr(pointer)
    if file_id or not path_id or path_id not in objects:
        return None
    obj = objects[path_id]
    if obj.type.name != 'GameObject':
        tree = _tree(obj, 'reference')
        gfile, gpath = _pptr(tree.get('m_GameObject')) if isinstance(tree, dict) else (1, 0)
        if gfile or not gpath:
            return None
        path_id = gpath
    ctx['refs'].add(path_id)
    return _Ref(path_id)


def _resolve_refs(root, ctx):
    """Give every referenced node an id (tree order) and swap each _Ref for it. A ref outside the prefab is dropped."""
    pid_of = {id(node): pid for pid, node in ctx['nodes'].items()}
    ids = {}
    order = [root]
    while order:
        node = order.pop(0)
        pid = pid_of.get(id(node))
        if pid in ctx['refs'] and pid not in ids:
            ids[pid] = len(ids) + 1
            node['id'] = ids[pid]
        order[0:0] = list(node.get('children') or [])

    def sub(value):
        if isinstance(value, _Ref):
            return ids.get(value.pid)
        if isinstance(value, list):
            return [v for v in (sub(v) for v in value) if v is not None]
        if isinstance(value, dict):
            return {k: sub(v) for k, v in value.items() if not (isinstance(v, _Ref) and sub(v) is None)}
        return value

    def fix(node):
        for key in ('slider', 'status', 'colorGroup', 'scripts'):
            if key in node:
                node[key] = sub(node[key])
        if 'slider' in node:
            for part in ('fill', 'handle'):
                if node['slider'].get(part) is None:
                    node['slider'].pop(part, None)
        for child in node.get('children') or []:
            fix(child)

    fix(root)


def _material(tree, objects, what):
    """A graphic's own material (m_Material): uic.material_info with its textures by name, None when it has the default.
    ThemeError on one of another bundle."""
    mat_file, mat_path = _pptr(tree.get('m_Material'))
    if not mat_path:
        return None
    if mat_file or mat_path not in objects:
        raise ThemeError(f'{what} material in another bundle ({mat_file}, {mat_path}): read it as the sprites are '
                         '(Externals)')
    mat = _tree(objects[mat_path], 'material')
    info = uic.material_info(mat, lambda p: _object_name(p, objects))
    if what == 'a RawImage' and info and info.get('fx'):
        # a RawImage's light is its material's base texture (and alpha mask): one in another bundle (the shared fxcommon
        # sweep of the shop card's state_fx_triple) is named by CAB and object here and exported by resolve_externals,
        # never dropped as uic.material_info drops it
        envs = uic._saved(mat, 'm_TexEnvs')
        for slot, key in (('_BaseTex', 'base'), ('_Mask_Tex', 'mask')):
            env = envs.get(slot) or {}
            file_id, path_id = _pptr(env.get('m_Texture'))
            if not (file_id and path_id) or key in info:
                continue
            info[f'{key}External'] = {'cab': external_cab(objects, file_id), 'pid': str(path_id)}
            scale, offset = uic._vec(env.get('m_Scale')), uic._vec(env.get('m_Offset'))
            if key == 'base':
                if scale != [1, 1]:
                    info['tile'] = scale
                if any(offset):
                    info['offset'] = offset
            elif scale != [1, 1]:
                info['maskTile'] = scale
    if info and info.get('fx'):
        # the shader decides what the Image colour means: a material keeps the properties of every shader it once had
        # (m_add carries _ImageControl too), so the double-dissolve controls are kept only once resolve_externals has
        # read the shader's name (they are this material's floats, read here)
        file_id, path_id = _pptr(mat.get('m_Shader'))
        if file_id and path_id:
            floats = uic._saved(mat, 'm_Floats')
            envs = uic._saved(mat, 'm_TexEnvs')
            info['shaderExternal'] = {'cab': external_cab(objects, file_id), 'pid': str(path_id), 'dd': {
                'ctrl': 1 if num(floats.get('_ImageControl', 0)) > 0 else 0,
                'smooth': [num(floats.get('_Dissolve1Smooth', 1)), num(floats.get('_Dissolve2Smooth', 1))],
                'revert': [1 if num(floats.get('_Revert1', 0)) > 0 else 0, 1 if num(floats.get('_Revert2', 0)) > 0 else 0],
                'clip': [num(floats.get('_Dissolve1Clip', 0)), num(floats.get('_Dissolve2Clip', 0))],
                'tex': [1 if _pptr((envs.get(k) or {}).get('m_Texture'))[1] else 0 for k in ('_DissolveTex1', '_DissolveTex2')],
                'k': num(floats.get('_ColIntensity', 1)),
            }}
    return info


# The double-dissolve UI shader (공식 클라에서 확인): two dissolve masks of their own textures (a missing one reads
# white), each threshold the Image colour's red / green (2·v − 1) when _ImageControl is on, else the material's clip;
# the colour is then the material's _Color, not the vertex colour. A material of it keeps `dd` (ui/shopArt.js
# ironLevelUp draws the default theme's level-up outline from it).
DOUBLE_DISSOLVE = 'Torappu/UI/Dissolve/UI-DoubleDissolve-Tex'


# ParticleSystem: read by the effect extractor's own reader (fx_extract.particle_system — the format the field effect
# player plays, so a theme's particles and an operator's are one format); the theme stops on a module that reader does
# not take or the theme's systems never switched on before, so a new one is looked at, never dropped
PS_MODULES = frozenset({'InitialModule', 'ShapeModule', 'EmissionModule', 'SizeModule', 'ColorModule', 'NoiseModule',
                        'VelocityModule', 'ClampVelocityModule'})
PS_RENDER = {0: 'billboard', 5: 'none'}  # ParticleSystemRenderMode: Billboard, None (a holder that draws nothing)


def particle_system(ps, psr, objects):
    """A ParticleSystem + its renderer → the node's `fx`: fx_extract.particle_system's record with render.mat = the
    material (name, blend, its _MainTex — tex, or texExternal {cab, pid} for resolve_externals). ThemeError on a module,
    render mode or material this does not know."""
    on = sorted(k for k, v in ps.items() if k.endswith('Module') and isinstance(v, dict) and v.get('enabled'))
    unknown = sorted(set(on) - PS_MODULES)
    if unknown:
        raise ThemeError(f'ParticleSystem modules {unknown} switched on (PS_MODULES, with the page reading them)')
    if int(psr.get('m_RenderMode', -1)) not in PS_RENDER:
        raise ThemeError(f'ParticleSystemRenderer mode {psr.get("m_RenderMode")}')
    mat = particle_material(psr, objects) if PS_RENDER[int(psr['m_RenderMode'])] != 'none' else None
    out = fx_extract.particle_system(ps, psr, mat, None)
    if not ps.get('autoRandomSeed'):
        out['seed'] = int(ps.get('randomSeed') or 0)
    return out


def particle_material(tree, objects):
    """A billboard renderer's one material of this bundle → {name, blend?, tint?, tex | texExternal}."""
    mats = [m for m in tree.get('m_Materials') or [] if _pptr(m)[1]]
    if len(mats) != 1 or _pptr(mats[0])[0] or _pptr(mats[0])[1] not in objects:
        raise ThemeError(f'ParticleSystemRenderer materials {mats} (one of this bundle expected)')
    mat = _tree(objects[_pptr(mats[0])[1]], 'particle material')
    info = uic.material_info(mat, lambda p: _object_name(p, objects))
    material = {'name': info.get('name')}
    if info.get('blend'):
        material['blend'] = info['blend']
    env = uic._saved(mat, 'm_TexEnvs').get('_MainTex') or {}
    file_id, path_id = _pptr(env.get('m_Texture'))
    if not path_id:
        raise ThemeError(f'particle material {material["name"]}: no _MainTex')
    if uic._vec(env.get('m_Scale')) != [1, 1] or any(uic._vec(env.get('m_Offset'))):
        raise ThemeError(f'particle material {material["name"]}: a tiled or offset _MainTex')
    if file_id:
        material['texExternal'] = {'cab': external_cab(objects, file_id), 'pid': str(path_id)}
    else:
        material['tex'] = _object_name(env.get('m_Texture'), objects)
    tint = uic._saved(mat, 'm_Colors').get('_Color')
    if tint and color_hex(tint) != '#FFFFFF':
        material['tint'] = color_hex(tint)
    # the shader decides what the vertex colour means (a material keeps the floats of every shader it once had):
    # resolve_externals names it and keeps the UI-Fx-Common controls `fxc` only for that shader
    sh_file, sh_path = _pptr(mat.get('m_Shader'))
    if not (sh_file and sh_path):
        raise ThemeError(f'particle material {material["name"]}: a shader of this bundle or none')
    floats = uic._saved(mat, 'm_Floats')
    envs = uic._saved(mat, 'm_TexEnvs')
    has = lambda key: 1 if _pptr((envs.get(key) or {}).get('m_Texture'))[1] else 0  # noqa: E731
    material['shaderExternal'] = {'cab': external_cab(objects, sh_file), 'pid': str(sh_path), 'fxc': {
        'rgbCtrl': num(floats.get('_RgbCtrl', 0)),
        'intensity': num(floats.get('_Intensity', 1)),
        'dissolve': 1 if num(floats.get('_Dissolve', 0)) > 0 else 0,
        'cut': [{'tex': has(f'_Dissolve{i}_Tex'), 'thr': num(floats.get(f'_Dissolve{i}_Threshold', 0)),
                 'smooth': num(floats.get(f'_Dissolve{i}_Smoothness', 1)),
                 'invert': 1 if num(floats.get(f'_Dissolve{i}_Invert', 0)) > 0 else 0} for i in (1, 2)],
        # what the page does not draw on a particle yet: it refuses the system (ui/prefab/particles.js unsupported)
        'base': has('_BaseTex'), 'mask': 1 if num(floats.get('_Mask', 0)) > 0 else 0,
        'distortion': 1 if num(floats.get('_Distortion', 0)) > 0 else 0,
        'channel': num(floats.get('_BaseTex_Channel', 0)),
        'anim': 1 if num(floats.get('_HG_UI_ANM_ON', 0)) > 0 else 0,
    }}
    return material


# The particle shaders the theme materials use (공식 클라에서 확인 — each pass blends SrcAlpha / its _DstBlend or _Dst,
# the extractor's `blend`): AlphaBlend draws the texture × the vertex colour; UI-Fx-Common draws it as ui/fxCommon.js
# says, its controls kept as `fxc` (with _RgbCtrl the vertex colour's green / blue are the two dissolve thresholds and
# not a tint). Another shader stops the extraction.
PS_SHADERS = frozenset({'Torappu/UI/AlphaBlend', 'Torappu/UI/UI-Fx-Common'})
FX_COMMON = 'Torappu/UI/UI-Fx-Common'


def _image_info(tree, objects, book):
    """An Image (m_Sprite + m_Type): type, colour, fill, material, and the sprite with its own file (by the sprite object,
    so two sprites of one name keep their own pictures). None when the component is no Image."""
    if not isinstance(tree, dict) or 'm_Sprite' not in tree or 'm_Type' not in tree:
        return None
    kind = IMAGE_TYPES.get(int(tree.get('m_Type') or 0))
    if kind is None:
        raise ThemeError(f'Image type {tree.get("m_Type")} (IMAGE_TYPES)')
    info = {'type': kind, 'color': color_hex(tree.get('m_Color'))}
    if kind == 'filled':
        info['fillAmount'] = num(tree.get('m_FillAmount'))
        info['fillMethod'] = tree.get('m_FillMethod')
    info.update(uic.image_extras(tree))
    material = _material(tree, objects, 'an Image')
    if material:
        info['material'] = material
    file_id, path_id = _pptr(tree.get('m_Sprite'))
    if file_id and path_id:
        # a sprite of another bundle (the shared UI atlases): named by its CAB and object, drawn by no theme file
        info['sprite'] = None
        info['external'] = {'cab': external_cab(objects, file_id), 'pid': str(path_id)}
        return info
    sprite = _local(objects, tree.get('m_Sprite'), 'Image sprite')
    if sprite is None:
        info['sprite'] = None
        return info
    if sprite.type.name != 'Sprite':
        raise ThemeError(f'Image sprite is a {sprite.type.name}')
    rec = book.by_pid.get(sprite.path_id)
    if rec is None:
        raise ThemeError(f'Image sprite {sprite.path_id} was not exported')
    info['sprite'] = rec['name']
    info['file'] = rec['file']
    info['w'], info['h'] = rec['w'], rec['h']
    if rec.get('slice'):
        info['slice'] = rec['slice']
    return info


def _text_info(tree, objects):
    if not isinstance(tree, dict):
        return None
    font = tree.get('m_FontData')
    if isinstance(font, dict) and 'm_FontSize' in font and 'm_Text' in tree:
        info = {'fontSize': num(font.get('m_FontSize')), 'color': color_hex(tree.get('m_Color'))}
        info.update(uic.text_extras(tree))
        bitmap = _object_name(font.get('m_Font'), objects)
        if bitmap:
            info['font'] = bitmap
        if font.get('m_BestFit'):
            info['bestFit'] = True
            info['minSize'] = num(font.get('m_MinSize'))
            info['maxSize'] = num(font.get('m_MaxSize'))
        text = tree.get('m_Text')
        if isinstance(text, str) and text and len(text) <= 80:
            info['text'] = text
        if tree.get('m_TextId'):
            info['textId'] = tree.get('m_TextId')
        return info
    if 'm_text' in tree and ('m_fontSize' in tree or 'm_fontAsset' in tree):
        info = {'fontSize': num(tree.get('m_fontSize')), 'color': color_hex(tree.get('m_fontColor') or tree.get('m_color')),
                'tmp': True}
        text = tree.get('m_text')
        if isinstance(text, str) and text and len(text) <= 80:
            info['text'] = text
        return info
    return None


def _clip_names(tree, objects):
    """An Animation's clips: (names of this bundle's, [{cab, pid}] of another bundle's)."""
    names, external = [], []
    for pointer in tree.get('m_Animations') or []:
        file_id, path_id = _pptr(pointer)
        if file_id and path_id:
            external.append({'cab': external_cab(objects, file_id), 'pid': str(path_id)})
            continue
        clip = _local(objects, pointer, 'Animation clip')
        if clip is None:
            continue
        name = _tree(clip, 'clip').get('m_Name')
        if name and name not in names:
            names.append(name)
    return names, external


def _ui_component(node, ctree, script_id, ref, name_of, sprite_ref, objects=None):
    """The UI pieces past Image / Text (ui_components.py). True when ctree was one of them. A RawImage keeps its own
    material (the upgrade box's level-up matte samples its base texture through it; objects: the bundle's)."""
    font = uic.font_binding(ctree)
    if font:
        node['_font'] = font
        return True
    for key, value in (('layout', uic.layout_group(ctree, script_id)), ('grid', uic.grid_group(ctree)),
                       ('fit', uic.size_fitter(ctree))):
        if value is not None:
            node[key] = value
            return True
    element = uic.layout_element(ctree)
    if element is not None:
        if element:
            node['element'] = element
        return True
    mask = uic.rect_mask(ctree) or uic.stencil_mask(ctree)
    if mask is not None:
        node['mask'] = mask
        return True
    for key, value in (('slider', uic.slider(ctree, ref)), ('status', uic.status_driver(ctree, ref))):
        if value is not None:
            node[key] = value
            return True
    value = uic.tween(ctree, script_id)
    if value is not None:
        node.setdefault('tweens', []).append(value)
        return True
    for key, value in (('spine', uic.spine_graphic(ctree, name_of)), ('raw', uic.raw_image(ctree, name_of))):
        if value is not None:
            if key == 'raw' and objects is not None and (material := _material(ctree, objects, 'a RawImage')):
                value['material'] = material
            node[key] = value
            return True
    if uic.is_particles(ctree):
        # Coffee UIParticle: draws the listed systems (its own and its children's, each node's `fx`) into the canvas
        node['uiParticle'] = {'scale': [num(ctree['_scale3D'].get(a, 1)) for a in 'xyz']}
        return True
    value = uic.color_group(ctree, ref)
    if value is not None:
        node['colorGroup'] = value
        return True
    value = uic.mat_anim(ctree)
    if value is not None:
        if value:
            node['matAnim'] = value
        return True
    value = uic.atlas_image(ctree)
    if value is not None:
        node['atlas'] = value
        return True
    value = uic.soft_mask(ctree, sprite_ref)
    if value is not None:
        node['softMask'] = value
        return True
    if script_id == SOFT_MASKABLE_SCRIPT:
        node['softMaskable'] = 1
        return True
    if isinstance(ctree.get('_viewPrefab'), dict):
        # Torappu.UI.SimpleLayoutContent: a list of one item prefab (the bond list's bond icon view of the battle UI)
        node['listOf'] = sprite_ref(ctree['_viewPrefab'], any_type=True)
        return True
    value = uic.controller(ctree, ref, script_id)
    if value is not None:
        node.setdefault('scripts', []).append(value)
        return True
    return False


def walk_gameobject(obj, objects, book, where, seen=None, depth=0, ctx=None):
    """GameObject → prefab node (module docstring). ThemeError on a component no reader takes (IGNORED_SCRIPTS aside)."""
    top = ctx is None
    if top:
        ctx = {'nodes': {}, 'refs': set()}
    seen = set() if seen is None else seen
    if depth > 48:
        raise ThemeError(f'{where}: deeper than 48 levels')
    if obj.path_id in seen:
        raise ThemeError(f'{where}: GameObject {obj.path_id} reached twice')
    seen.add(obj.path_id)
    tree = _tree(obj, where)
    node = {'name': tree.get('m_Name') or ''}
    here = f'{where}/{node["name"]}' if depth else where
    ctx['nodes'][obj.path_id] = node
    if not tree.get('m_IsActive', True):
        node['active'] = False

    def ref(pointer):
        return _ref_to(pointer, objects, ctx)

    def name_of(pointer):
        return _object_name(pointer, objects)

    def sprite_ref(pointer, any_type=False):
        """A sprite (any object with any_type) a script names: this bundle's file / name, or another bundle's {cab, pid}."""
        file_id, path_id = _pptr(pointer)
        if not path_id:
            return None
        if file_id:
            return {'cab': external_cab(objects, file_id), 'pid': str(path_id)}
        obj = _local(objects, pointer, 'reference')
        if obj.type.name == 'Sprite' and obj.path_id in book.by_pid:
            return book.by_pid[obj.path_id]['file']
        if any_type:
            return {'name': _tree(obj, 'reference').get('m_Name'), 'type': obj.type.name}
        raise ThemeError(f'a script points at a {obj.type.name} where a sprite was expected')

    transform = None
    particles = {}
    for entry in tree.get('m_Component') or []:
        cobj = _local(objects, entry.get('component') if isinstance(entry, dict) and 'component' in entry else entry,
                      f'{here} component')
        if cobj is None:
            raise ThemeError(f'{here}: a missing component')
        typ, ctree = cobj.type.name, _tree(cobj, here)
        try:
            if typ in ('RectTransform', 'Transform'):
                if transform is not None:
                    raise ThemeError('two transforms')
                transform = ctree
            elif typ in PLAIN_TYPES:
                pass
            elif typ == 'CanvasGroup':
                if 'alpha' in node:
                    raise ThemeError('two CanvasGroups')
                node['alpha'] = num(ctree.get('m_Alpha'))
            elif typ == 'Animation':
                clips, external = _clip_names(ctree, objects)
                if external:
                    node['clipsExternal'] = external
                if clips:
                    node['clips'] = clips
                    auto = name_of(ctree.get('m_Animation')) if ctree.get('m_PlayAutomatically') else None
                    if auto:
                        node['autoClip'] = auto
            elif typ in ('ParticleSystem', 'ParticleSystemRenderer'):
                if typ in particles:
                    raise ThemeError(f'two {typ}s')
                particles[typ] = ctree
            elif typ != 'MonoBehaviour':
                raise ThemeError(f'component type {typ} (PLAIN_TYPES or a reader)')
            elif 'image' not in node and (image := _image_info(ctree, objects, book)) is not None:
                node['image'] = image
            elif 'text' not in node and (text := _text_info(ctree, objects)) is not None:
                node['text'] = text
            else:
                script = _pptr(ctree.get('m_Script'))[1]
                if not _ui_component(node, ctree, script, ref, name_of, sprite_ref, objects) and script not in IGNORED_SCRIPTS:
                    fields = sorted(k for k in ctree if not k.startswith('m_'))
                    raise ThemeError(f'MonoBehaviour of script {script} no reader takes (fields {fields}); '
                                     'add a reader or an IGNORED_SCRIPTS line with the reason')
        except uic.UnknownUI as err:
            raise ThemeError(f'{here}: {err}') from err
        except ThemeError as err:
            if str(err).startswith(here):
                raise
            raise ThemeError(f'{here}: {err}') from err
    if transform is None:
        raise ThemeError(f'{here}: no transform')
    if particles:
        if len(particles) != 2:
            raise ThemeError(f'{here}: a ParticleSystem without its renderer (or the reverse)')
        try:
            node['fx'] = particle_system(particles['ParticleSystem'], particles['ParticleSystemRenderer'], objects)
        except ThemeError as err:
            raise ThemeError(f'{here}: {err}') from err
    if 'm_SizeDelta' in transform or 'm_AnchorMin' in transform:
        node['rect'] = {
            'anchors': {'min': _vec2(transform.get('m_AnchorMin')), 'max': _vec2(transform.get('m_AnchorMax'))},
            'pivot': _vec2(transform.get('m_Pivot')),
            'sizeDelta': _vec2(transform.get('m_SizeDelta')),
            'anchoredPosition': _vec2(transform.get('m_AnchoredPosition')),
        }
    else:
        # a plain Transform (a particle system under its UIParticle holder) is placed by its local position from the
        # parent's pivot, in the parent's units (z is along the UI camera: not drawn)
        at = transform.get('m_LocalPosition')
        if isinstance(at, dict) and any(abs(float(at.get(axis, 0))) > 0.001 for axis in ('x', 'y', 'z')):
            node['pos'] = [num(at.get('x', 0)), num(at.get('y', 0)), num(at.get('z', 0))]
    scale = transform.get('m_LocalScale')
    if isinstance(scale, dict) and any(abs(float(scale.get(axis, 1)) - 1) > 0.001 for axis in ('x', 'y', 'z')):
        node['scale'] = [num(scale.get('x', 1)), num(scale.get('y', 1)), num(scale.get('z', 1))]
    rot = uic.rotation_z(transform.get('m_LocalRotation'))
    if rot:
        node['rot'] = rot
    children = []
    for child in transform.get('m_Children') or []:
        tobj = _local(objects, child, f'{here} child')
        if tobj is None:
            raise ThemeError(f'{here}: a missing child')
        go = _local(objects, _tree(tobj, here).get('m_GameObject'), f'{here} child')
        if go is None:
            raise ThemeError(f'{here}: a child transform without its GameObject')
        children.append(walk_gameobject(go, objects, book, here, seen, depth + 1, ctx))
    if children:
        node['children'] = children
    font = node.pop('_font', None)
    if font and 'text' in node and not node['text'].get('font'):
        node['text']['font'] = font
    if top:
        _resolve_refs(node, ctx)
    return node


def _save_raster(image, dest):
    """Lossless WebP (exact: the RGB under transparent texels kept, a material may sample it)."""
    if image.mode != 'RGBA':
        image = image.convert('RGBA')
    dest.parent.mkdir(parents=True, exist_ok=True)
    image.save(dest, 'WEBP', lossless=True, quality=100, method=4, exact=True)


def tight_origin(rect_w, rect_h, image_w, image_h, offset_x, offset_y):
    """Top-left of a tight sprite image inside its full rect (textureRectOffset is from the rect's bottom-left); None
    when it does not fit."""
    width, height = int(round(float(rect_w))), int(round(float(rect_h)))
    ox, oy, iw, ih = int(round(float(offset_x))), int(round(float(offset_y))), int(image_w), int(image_h)
    if width <= 0 or height <= 0 or iw <= 0 or ih <= 0:
        return None
    top = height - oy - ih
    if ox < 0 or top < 0 or ox + iw > width or top + ih > height:
        return None
    return width, height, ox, top


def _sprite_raster(sprite):
    """sprite.image at m_Rect: a tight mesh is put back where it sits in the rect."""
    from PIL import Image
    image = sprite.image
    rect = sprite.m_Rect
    size = (int(round(rect.width)), int(round(rect.height)))
    if image.size == size:
        return image
    offset = sprite.m_RD.textureRectOffset
    placed = tight_origin(rect.width, rect.height, image.size[0], image.size[1], offset.x, offset.y)
    if placed is None:
        raise ThemeError(f'sprite {sprite.m_Name}: its {image.size} picture does not fit its {size} rect')
    width, height, ox, top = placed
    canvas = Image.new('RGBA', (width, height), (0, 0, 0, 0))
    canvas.paste(image.convert('RGBA'), (ox, top))
    return canvas


class SpriteBook:
    """The exported sprites: by object (by_pid; another bundle's by (cab, pid) in by_ext), by asset key of their container
    (by_key), and the full-size sprite of a texture (by_texture) that a material or font texture reuses."""

    def __init__(self, dest_dir):
        self.dest_dir = dest_dir
        self.by_pid, self.by_key, self.by_texture, self.by_ext = {}, {}, {}, {}
        self.used = set()

    def file_of(self, key):
        rec = self.by_key.get(key)
        return rec['file'] if rec else None

    def add(self, sprite):
        """Write one Sprite (read) as sprites/<name>[_n].webp; returns its record."""
        if not sprite.m_Name:
            raise ThemeError('a sprite has no name')
        image = _sprite_raster(sprite)
        stem, n = safe_stem(sprite.m_Name), 2
        name = stem
        while name.lower() in self.used:
            name, n = f'{stem}_{n}', n + 1
        self.used.add(name.lower())
        _save_raster(image, self.dest_dir / f'{name}.webp')
        border = sprite.m_Border
        return {'name': sprite.m_Name, 'file': f'sprites/{name}.webp', 'w': num(sprite.m_Rect.width),
                'h': num(sprite.m_Rect.height), 'slice': border_slice((border.x, border.y, border.z, border.w)),
                'size': image.size}


def export_sprites(env, objects, dest_dir, only=None):
    """Every Sprite of the bundle (only those of `only`, a set of path ids) → sprites/<name>[_n].webp. Returns a
    SpriteBook."""
    book = SpriteBook(dest_dir)
    keys = {}
    for path, pointer in env.container.items():
        pid = getattr(pointer, 'path_id', None)
        if pid in objects and objects[pid].type.name == 'Sprite':
            keys[pid] = asset_key(path)
    for obj in sorted((o for o in env.objects if o.type.name == 'Sprite' and (only is None or o.path_id in only)),
                      key=lambda o: o.path_id):
        sprite = obj.read()
        rec = book.add(sprite)
        size = rec.pop('size')
        book.by_pid[obj.path_id] = rec
        if obj.path_id in keys:
            book.by_key[keys[obj.path_id]] = rec
        tex = _pptr(sprite.m_RD.texture)
        if not tex[0] and tex[1] in objects:
            t = objects[tex[1]].read()
            if (t.m_Width, t.m_Height) == size and rec['w'] == t.m_Width and rec['h'] == t.m_Height:
                book.by_texture.setdefault(tex[1], rec)
    return book


class Externals:
    """The bundles a theme's prefabs point into (the shared fxcommon atlas, ac_n_initial, autochesscommon), found by CAB
    through a CAB index (fx_extract.py --build-cab-index): their sprites are written beside the theme's own, their clips
    join `clips`. ThemeError when a CAB is not in the index or its object is not what the prefab expects."""

    def __init__(self, game, index_path):
        self.game = Path(game)
        self.index_path = index_path
        self.index = None
        self.envs = {}
        self.used = {}
        self.shaders = {}

    def bundle(self, cab):
        if cab not in self.envs:
            import UnityPy
            if self.index is None:
                if not self.index_path or not Path(self.index_path).exists():
                    raise ThemeError(f'{cab}: the prefabs point into other bundles; give --cab-index (the CN client\'s '
                                     'fx_extract.py --build-cab-index)')
                self.index = {k.lower(): v for k, v in json.loads(Path(self.index_path).read_text(encoding='utf-8')).items()}
            rel = self.index.get(cab)
            if not rel or not (self.game / rel).exists():
                raise ThemeError(f'{cab}: not in the CAB index {self.index_path} or gone from the client (rebuild it)')
            env = UnityPy.load(str(self.game / rel))
            self.envs[cab] = (rel, {o.path_id: o for o in env.objects})
        return self.envs[cab]

    def obj(self, ref, kind):
        rel, objects = self.bundle(ref['cab'])
        obj = objects.get(int(ref['pid']))
        if obj is None or obj.type.name != kind:
            raise ThemeError(f'{rel} {ref["pid"]}: not a {kind}')
        self.used[ref['cab']] = rel
        return rel, obj

    def texture(self, ref, dest_dir, done):
        """A Texture2D of another bundle → its {name, file, w, h, from}, written as sprites/tex_<name>.webp. `done` (the
        theme's own texture cache) keys it by (CAB, object), so its manifest entry is written with the theme's."""
        key = (ref['cab'], ref['pid'])
        if key not in done:
            rel, obj = self.obj(ref, 'Texture2D')
            tex = obj.read()
            file = f'sprites/tex_{safe_stem(tex.m_Name)}.webp'
            _save_raster(tex.image, Path(dest_dir) / Path(file).name)
            done[key] = {'name': tex.m_Name, 'file': file, 'w': tex.m_Width, 'h': tex.m_Height, 'from': rel}
        return done[key]

    def shader(self, ref):
        """A Shader of another bundle (the client's shaders bundle) → its name."""
        key = (ref['cab'], ref['pid'])
        if key not in self.shaders:
            rel, obj = self.obj(ref, 'Shader')
            tree = _tree(obj, rel)
            self.shaders[key] = (tree.get('m_ParsedForm') or {}).get('m_Name') or tree.get('m_Name') or ''
        return self.shaders[key]

    def sprite(self, ref, book):
        key = (ref['cab'], ref['pid'])
        if key not in book.by_ext:
            rel, obj = self.obj(ref, 'Sprite')
            rec = book.add(obj.read())
            rec.pop('size')
            rec['from'] = rel
            book.by_ext[key] = rec
        return book.by_ext[key]


def resolve_externals(prefabs, clips, ext, book, dest_dir=None, done=None, textures=None):
    """Swap every reference into another bundle for what it names (Externals): an Image's sprite, a SoftMask's sprite,
    an Animation's clip, a list's item prefab (by name only: the page builds its own list), a RawImage material's base
    texture and mask (exported beside the theme's own, named in `textures` as material_textures names them), a graphic
    material's shader (only to keep the double-dissolve controls `dd` of a DOUBLE_DISSOLVE material)."""

    def walk(node):
        pmat = ((node.get('fx') or {}).get('render') or {}).get('mat') or {}
        ref = pmat.pop('shaderExternal', None)
        if ref is not None:
            shader = ext.shader(ref)
            if shader not in PS_SHADERS:
                raise ThemeError(f'{node.get("name")}: particle shader {shader!r} (PS_SHADERS, with the page reading it)')
            pmat['shader'] = shader
            if shader == FX_COMMON:
                pmat['fxc'] = ref['fxc']
        if 'texExternal' in pmat:
            if dest_dir is None or done is None or textures is None:
                raise ThemeError(f'{node.get("name")}: a particle texture in another bundle, but nowhere to write it')
            tex = ext.texture(pmat.pop('texExternal'), dest_dir, done)
            have = textures.get(tex['name'])
            if have and have['file'] != tex['file']:
                raise ThemeError(f'two material textures named {tex["name"]}')
            textures[tex['name']] = {k: tex[k] for k in ('file', 'w', 'h')}
            pmat['tex'] = tex['name']
        for graphic in ('raw', 'image'):
            gmat = (node.get(graphic) or {}).get('material') or {}
            ref = gmat.pop('shaderExternal', None)
            if ref is not None and ext.shader(ref) == DOUBLE_DISSOLVE:
                gmat['dd'] = ref['dd']
        material = (node.get('raw') or {}).get('material') or {}
        for key in ('base', 'mask'):
            ref = material.pop(f'{key}External', None)
            if ref is None:
                continue
            if dest_dir is None or done is None or textures is None:
                raise ThemeError(f'{node.get("name")}: a RawImage texture in another bundle, but nowhere to write it')
            tex = ext.texture(ref, dest_dir, done)
            have = textures.get(tex['name'])
            if have and have['file'] != tex['file']:
                raise ThemeError(f'two material textures named {tex["name"]}')
            textures[tex['name']] = {k: tex[k] for k in ('file', 'w', 'h')}
            material[key] = tex['name']
        image = node.get('image') or {}
        if isinstance(image.get('external'), dict):
            rec = ext.sprite(image.pop('external'), book)
            image.update({'sprite': rec['name'], 'file': rec['file'], 'w': rec['w'], 'h': rec['h'], 'from': rec['from']})
            if rec.get('slice'):
                image['slice'] = rec['slice']
        mask = node.get('softMask') or {}
        if isinstance(mask.get('sprite'), dict):
            mask['sprite'] = ext.sprite(mask['sprite'], book)['file']
        for ref in node.pop('clipsExternal', []):
            rel, obj = ext.obj(ref, 'AnimationClip')
            tree = _tree(obj, rel)
            try:
                info = uic.clip_info(tree)
            except uic.UnknownUI as err:
                raise ThemeError(f'{rel}: {err}') from err
            name = tree.get('m_Name')
            if info is None:
                raise ThemeError(f'{rel} clip {name} is not a legacy clip')
            if name in clips and clips[name] != info:
                raise ThemeError(f'two clips named {name} ({rel} and the theme bundle)')
            clips[name] = info
            node.setdefault('clips', []).append(name)
        listed = node.get('listOf')
        if isinstance(listed, dict) and 'cab' in listed:
            rel, objects = ext.bundle(listed['cab'])
            obj = objects.get(int(listed['pid']))
            if obj is None:
                raise ThemeError(f'{rel} {listed["pid"]}: missing')
            ext.used[listed['cab']] = rel
            node['listOf'] = {'name': _tree(obj, rel).get('m_Name'), 'type': obj.type.name, 'from': rel}
        for child in node.get('children') or []:
            walk(child)

    for node in prefabs.values():
        walk(node)


def export_texture(objects, pointer, dest_dir, book, done, what):
    """A Texture2D of this bundle → its {name, file, w, h}: the full-size sprite that wraps it, else
    sprites/tex_<name>.webp. `done` caches by object."""
    obj = _local(objects, pointer, what)
    if obj is None:
        return None
    if obj.type.name != 'Texture2D':
        raise ThemeError(f'{what}: a {obj.type.name}, not a Texture2D')
    if obj.path_id in done:
        return done[obj.path_id]
    tex = obj.read()
    rec = book.by_texture.get(obj.path_id)
    if rec:
        out = {'name': tex.m_Name, 'file': rec['file'], 'w': rec['w'], 'h': rec['h']}
    else:
        file = f'sprites/tex_{safe_stem(tex.m_Name)}.webp'
        _save_raster(tex.image, dest_dir / Path(file).name)
        out = {'name': tex.m_Name, 'file': file, 'w': tex.m_Width, 'h': tex.m_Height}
    done[obj.path_id] = out
    return out


def material_textures(env, objects, dest_dir, book, done, only=None):
    """{texture name: {file, w, h}} of every texture the bundle's Materials (those of `only`, a set of path ids) sample
    (ui/prefab/view.js draws a material's base / mask / addition / sheet by name). ThemeError when two textures share a
    name."""
    out = {}
    for obj in env.objects:
        if obj.type.name != 'Material' or (only is not None and obj.path_id not in only):
            continue
        tree = _tree(obj, 'material')
        for slot, rec in uic._saved(tree, 'm_TexEnvs').items():
            ptr = (rec or {}).get('m_Texture') or {}
            file_id, path_id = _pptr(ptr)
            if not path_id or file_id:
                continue  # unset, or the engine's built-in texture
            tex = export_texture(objects, ptr, dest_dir, book, done, f'material {tree.get("m_Name")} {slot}')
            have = out.get(tex['name'])
            if have and have['file'] != tex['file']:
                raise ThemeError(f'two material textures named {tex["name"]}')
            out[tex['name']] = {k: tex[k] for k in ('file', 'w', 'h')}
    return dict(sorted(out.items()))


def merge_textures(own, external):
    """The theme's material textures with those of other bundles its RawImages sample (resolve_externals), by name."""
    for name, rec in external.items():
        if name in own and own[name]['file'] != rec['file']:
            raise ThemeError(f'two material textures named {name}')
    return dict(sorted({**own, **external}.items()))


def read_fonts(env, objects, dest_dir, book, done):
    """The bitmap fonts: name, glyphs, their texture's file."""
    fonts = []
    for obj in env.objects:
        if obj.type.name != 'Font':
            continue
        tree = _tree(obj, 'font')
        glyphs = uic.font_glyphs(tree)
        if not glyphs:
            raise ThemeError(f'font {tree.get("m_Name")}: no glyphs (not a bitmap font)')
        pointer = tree.get('m_Texture')
        if not _pptr(pointer)[1]:
            # a bitmap font made in the editor keeps its page in its default material's _MainTex
            mat = _local(objects, tree.get('m_DefaultMaterial'), f'font {tree.get("m_Name")} material')
            pointer = ((uic._saved(_tree(mat, 'font material'), 'm_TexEnvs').get('_MainTex') or {}).get('m_Texture')
                       if mat is not None else None)
        tex = export_texture(objects, pointer, dest_dir, book, done, f'font {tree.get("m_Name")}')
        if tex is None:
            raise ThemeError(f'font {tree.get("m_Name")}: no texture')
        fonts.append({'name': tree.get('m_Name'), 'glyphs': glyphs, 'file': tex['file'], 'w': tex['w'], 'h': tex['h']})
    return fonts


def read_clips(env, names=None):
    """{name: clip_info} of every AnimationClip of the bundle, or only of those named in `names` (a part: 盟约's battle
    bundle holds clips of the whole match UI, some with curves no reader takes — switch_synergy_list's m_BlocksRaycasts)."""
    clips = {}
    for obj in env.objects:
        if obj.type.name != 'AnimationClip':
            continue
        tree = _tree(obj, 'clip')
        name = tree.get('m_Name')
        if names is not None and name not in names:
            continue
        try:
            info = uic.clip_info(tree)
        except uic.UnknownUI as err:
            raise ThemeError(str(err)) from err
        if info is None:
            raise ThemeError(f'clip {name} is not a legacy clip (the Animation component plays legacy clips)')
        if name in clips:
            raise ThemeError(f'two clips named {name}')
        clips[name] = info
    return dict(sorted(clips.items()))


def read_hubs(env):
    """{hub name: (keys, values)} of the sprite hub MonoBehaviours (a name with 'hub', `_keys` / `_values` lists)."""
    hubs = {}
    for obj in env.objects:
        if obj.type.name != 'MonoBehaviour':
            continue
        tree = _tree(obj, 'hub')
        name = tree.get('m_Name') or ''
        if 'hub' not in name.lower():
            continue
        keys, values = tree.get('_keys'), tree.get('_values')
        if not isinstance(keys, list) or not isinstance(values, list):
            raise ThemeError(f'hub {name} has no _keys / _values lists')
        hubs[name] = (keys, values)
    return hubs


def text_named(env, name):
    for obj in env.objects:
        if obj.type.name == 'TextAsset':
            asset = obj.read()
            if asset.m_Name == name:
                raw = asset.m_Script
                raw = raw.encode('utf-8', 'surrogateescape') if isinstance(raw, str) else bytes(raw)
                return raw.decode('utf-8-sig')
    raise ThemeError(f'TextAsset {name} missing')


def index_prefabs(env, objects, root=None):
    """{key: root GameObject} of every prefab container of the bundle (prefab_key, under `root` when given)."""
    out = {}
    for path, pointer in env.container.items():
        if not str(path).lower().endswith('.prefab'):
            continue
        obj = objects.get(getattr(pointer, 'path_id', None))
        if obj is None or obj.type.name != 'GameObject':
            raise ThemeError(f'prefab {path}: its container does not name a GameObject')
        key = prefab_key(path, root)
        if key in out:
            raise ThemeError(f'two prefabs keyed {key}')
        out[key] = obj
    return dict(sorted(out.items()))


def find_ffmpeg(given=None):
    exe = given or os.environ.get('SP_FFMPEG') or shutil.which('ffmpeg')
    if not exe or not (shutil.which(exe) or Path(exe).is_file()):
        raise ThemeError('no ffmpeg for the voices: pass --ffmpeg or set SP_FFMPEG')
    return exe


def export_voice(bundle, dest_dir, ffmpeg):
    """The bundle's AudioClips → voice/<clip lower case>.mp3 (MP3 quality 4, as the page's other sounds). Returns the
    relative paths. ffmpeg reads and writes pipes, so a Windows ffmpeg.exe works from WSL too."""
    import UnityPy
    env = UnityPy.load(str(bundle))
    out = []
    for obj in env.objects:
        if obj.type.name == 'AssetBundle':
            continue
        if obj.type.name != 'AudioClip':
            raise ThemeError(f'voice bundle: a {obj.type.name}')
        clip = obj.read()
        samples = clip.samples
        if len(samples) != 1:
            raise ThemeError(f'voice {clip.m_Name}: {len(samples)} samples')
        stem = safe_stem(clip.m_Name).lower()
        run = subprocess.run([ffmpeg, '-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-codec:a', 'libmp3lame',
                              '-q:a', '4', '-f', 'mp3', 'pipe:1'],
                             input=next(iter(samples.values())), capture_output=True, timeout=120)
        if run.returncode or not run.stdout:
            raise ThemeError(f'voice {clip.m_Name}: ffmpeg failed ({run.stderr.decode("utf-8", "replace").strip()})')
        dest_dir.mkdir(parents=True, exist_ok=True)
        (dest_dir / f'{stem}.mp3').write_bytes(run.stdout)
        out.append(f'voice/{stem}.mp3')
    if not out:
        raise ThemeError(f'voice bundle {bundle}: no clips')
    return sorted(out)


def bundle_path(game, rel):
    p = bundle(game, rel)
    if p:
        return p
    raise ThemeError(f'{rel}: not in {game} (is this the CN client with the 规程 season?)')


def export_theme(theme_id, game, out_root, ffmpeg, cab_index, log=print, table=None):
    """Write themes/<theme_id>/ (module docstring); returns its manifest group {rel: entry}. table: the activity table's
    path (default: the theme season's cached one, season_table)."""
    import aklz4  # noqa: F401  (registers the client's LZ4 variant with UnityPy)
    import UnityPy
    spec = THEMES[theme_id]
    colors = theme_colors(table or season_table(spec['season']), theme_id)  # first: a missing table stops before the bundles
    group = f'{THEME_SUB}/{theme_id}'
    dest = Path(out_root) / THEME_SUB / theme_id
    tmp = dest.with_name(dest.name + '.part')
    if tmp.exists():
        shutil.rmtree(tmp)
    skin = bundle_path(game, spec['skin'])
    log(f'{theme_id}: {skin}')
    env = UnityPy.load(str(skin))
    objects = {o.path_id: o for o in env.objects}
    sprites = tmp / 'sprites'
    book = export_sprites(env, objects, sprites)
    done = {}
    prefabs = {key: walk_gameobject(go, objects, book, key) for key, go in index_prefabs(env, objects).items()}
    clips = read_clips(env)
    ext = Externals(game, cab_index)
    ext_textures = {}
    resolve_externals(prefabs, clips, ext, book, sprites, done, ext_textures)
    doc = {
        'spPrefabs': 1,
        'id': theme_id,
        'colors': colors,
        'slots': parse_slots(text_named(env, 'skin_config'), theme_id, set(prefabs), book.file_of),
        'hubs': hub_rows(read_hubs(env), theme_id, book.file_of),
        'fonts': read_fonts(env, objects, sprites, book, done),
        'clips': dict(sorted(clips.items())),
        'textures': merge_textures(material_textures(env, objects, sprites, book, done), ext_textures),
        'prefabs': prefabs,
    }
    voices = export_voice(bundle_path(game, spec['voice']), tmp / 'voice', ffmpeg)
    doc['voice'] = theme_voice(table or season_table(spec['season']), theme_id, voices)
    (tmp / 'prefabs.json').write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    if dest.exists():
        shutil.rmtree(dest)
    tmp.rename(dest)
    entries = {'prefabs.json': {'path': f'/assets/local/{group}/prefabs.json', 'kind': 'TextAsset'}}
    sprite_recs = [*book.by_pid.values(), *book.by_ext.values()]
    files = {rec['file']: (rec, 'Sprite') for rec in sprite_recs}
    for rec in done.values():
        files.setdefault(rec['file'], (rec, 'Texture2D'))
    for rel, (rec, kind) in sorted(files.items()):
        entries[rel] = {'path': f'/assets/local/{group}/{rel}', 'w': rec['w'], 'h': rec['h'], 'kind': kind}
    for rel in voices:
        entries[rel] = {'path': f'/assets/local/{group}/{rel}', 'kind': 'AudioClip'}
    log(f'{theme_id}: {len(prefabs)} prefabs, {len(book.by_pid)} sprites + {len(book.by_ext)} from '
        f'{", ".join(sorted(ext.used.values())) or "no other bundle"}, {len(doc["textures"])} material textures, '
        f'{len(doc["clips"])} clips, {len(voices)} voices -> {dest}')
    return {group: entries}


def _go_children(go, objects, where):
    """A GameObject's RectTransform tree and its child GameObjects by name (ThemeError on two of one name)."""
    tree = _tree(go, where)
    transform = None
    for entry in tree.get('m_Component') or []:
        cobj = _local(objects, entry.get('component') if isinstance(entry, dict) and 'component' in entry else entry,
                      f'{where} component')
        if cobj is not None and cobj.type.name in ('RectTransform', 'Transform'):
            transform = _tree(cobj, where)
    if transform is None:
        raise ThemeError(f'{where}: no transform')
    kids = {}
    for child in transform.get('m_Children') or []:
        tobj = _local(objects, child, f'{where} child')
        cgo = _local(objects, _tree(tobj, where).get('m_GameObject'), f'{where} child')
        name = _tree(cgo, where).get('m_Name') or ''
        if name in kids:
            raise ThemeError(f'{where}: two children named {name}')
        kids[name] = cgo
    return tree, transform, kids


def part_shell(go, objects, where):
    """An ancestor of a part's effect node: its name, active flag, rect and layout element — the box the node sits in
    (the page places the node in its parent's box and the upgrade box takes its LayoutElement size). Its other
    components are not read: the page draws the ancestors by hand."""
    tree, transform, _kids = _go_children(go, objects, where)
    node = {'name': tree.get('m_Name') or ''}
    if not tree.get('m_IsActive', True):
        node['active'] = False
    node['rect'] = {
        'anchors': {'min': _vec2(transform.get('m_AnchorMin')), 'max': _vec2(transform.get('m_AnchorMax'))},
        'pivot': _vec2(transform.get('m_Pivot')),
        'sizeDelta': _vec2(transform.get('m_SizeDelta')),
        'anchoredPosition': _vec2(transform.get('m_AnchoredPosition')),
    }
    for entry in tree.get('m_Component') or []:
        cobj = _local(objects, entry.get('component') if isinstance(entry, dict) and 'component' in entry else entry,
                      f'{where} component')
        if cobj is not None and cobj.type.name == 'MonoBehaviour':
            element = uic.layout_element(_tree(cobj, where))
            if element:
                node['element'] = element
    return node


def walk_part(root, objects, book, key, path):
    """A prefab root down to its effect node: the ancestors as part_shell nodes with one child each, the node walked
    whole (walk_gameobject). ThemeError when the path is not in the prefab."""
    shells = []
    go, here = root, key
    for name in path.split('/'):
        shells.append(part_shell(go, objects, here))
        _tree_, _transform, kids = _go_children(go, objects, here)
        if name not in kids:
            raise ThemeError(f'{here}: no child {name} (the part path {path})')
        go, here = kids[name], f'{here}/{name}'
    node = walk_gameobject(go, objects, book, here)
    for shell in reversed(shells):
        shell['children'] = [node]
        node = shell
    return node


def merge_part(into, node):
    """Two walk_part trees of one prefab as one: the ancestors they share once (by name, in the order of the paths)."""
    for child in node.get('children') or []:
        same = next((c for c in into['children'] if c['name'] == child['name']), None)
        if same is None:
            into['children'].append(child)
        else:
            merge_part(same, child)
    return into


def walk_parts(root, objects, book, key, paths):
    """A prefab root down to each of its part nodes (walk_part), in one tree."""
    first, *rest = [walk_part(root, objects, book, key, path) for path in paths]
    for node in rest:
        merge_part(first, node)
    return first


def part_objects(root, objects, key, path):
    """{'Sprite': path ids, 'Material': path ids} of this bundle that a part's effect node (root's descendant at path) and
    the nodes under it point at from any component field: a part writes only those (盟约's battle bundle holds the whole
    match UI). The page reads the effect node alone, so nothing else of the bundle is needed."""
    found = {'Sprite': set(), 'Material': set()}

    def scan(value):
        if isinstance(value, dict):
            if 'm_FileID' in value and 'm_PathID' in value:
                file_id, path_id = _pptr(value)
                obj = objects.get(path_id) if not file_id else None
                if obj is not None and obj.type.name in found:
                    found[obj.type.name].add(path_id)
                return
            for v in value.values():
                scan(v)
        elif isinstance(value, list):
            for v in value:
                scan(v)

    go, here = root, key
    for name in path.split('/'):
        _tree_, _transform, kids = _go_children(go, objects, here)
        if name not in kids:
            raise ThemeError(f'{here}: no child {name} (the part path {path})')
        go, here = kids[name], f'{here}/{name}'
    stack = [(go, here)]
    while stack:
        go, here = stack.pop()
        tree, _transform, kids = _go_children(go, objects, here)
        for entry in tree.get('m_Component') or []:
            cobj = _local(objects, entry.get('component') if isinstance(entry, dict) and 'component' in entry else entry,
                          f'{here} component')
            if cobj is not None:
                scan(_tree(cobj, here))
        stack.extend((c, f'{here}/{n}') for n, c in kids.items())
    return found


def part_clip_names(node):
    """The clip names a walked node and its children name (Animation clips, status drivers' anim ops)."""
    names = set()

    def walk(n):
        names.update(n.get('clips') or [])
        for status in n.get('status') or []:
            for op in status.get('ops') or []:
                if isinstance(op.get('anim'), dict) and op['anim'].get('clip'):
                    names.add(op['anim']['clip'])
        for c in n.get('children') or []:
            walk(c)
    walk(node)
    return names


def part_clips(node, clips):
    """The clips a walked node and its children name (part_clip_names) — ThemeError when one is not in the bundle's."""
    names = part_clip_names(node)
    missing = sorted(names - set(clips))
    if missing:
        raise ThemeError(f'{node.get("name")}: clips not in the bundle: {missing}')
    return {k: clips[k] for k in sorted(names)}


def export_part(theme_id, game, out_root, cab_index, log=print, table=None):
    """Write themes/<theme_id>/ for a PARTS theme: prefabs.json with `part` 1, the theme's colours (when its spec names a
    season), only the PARTS prefabs (walk_part), the clips their nodes play, the textures their materials and particles
    sample and the sprites they show (part_objects; no slots, hubs, fonts or voices). `game` is the spec's client.
    Returns its manifest group, as export_theme."""
    import aklz4  # noqa: F401  (registers the client's LZ4 variant with UnityPy)
    import UnityPy
    spec = PARTS[theme_id]
    colors = theme_colors(table or season_table(spec['season']), theme_id) if spec['season'] else None
    group = f'{THEME_SUB}/{theme_id}'
    dest = Path(out_root) / THEME_SUB / theme_id
    tmp = dest.with_name(dest.name + '.part')
    if tmp.exists():
        shutil.rmtree(tmp)
    skin = bundle_path(game, spec['skin'])
    log(f'{theme_id} (part): {skin}')
    env = UnityPy.load(str(skin))
    objects = {o.path_id: o for o in env.objects}
    sprites = tmp / 'sprites'
    roots = index_prefabs(env, objects, spec['root'])
    used = {'Sprite': set(), 'Material': set()}
    for key, paths in spec['nodes'].items():
        if key not in roots:
            raise ThemeError(f'{theme_id}: no prefab {key}')
        for path in paths:
            for kind, pids in part_objects(roots[key], objects, key, path).items():
                used[kind] |= pids
    book = export_sprites(env, objects, sprites, used['Sprite'])
    prefabs = {key: walk_parts(roots[key], objects, book, key, paths) for key, paths in spec['nodes'].items()}
    names = set()
    for node in prefabs.values():
        names |= part_clip_names(node)
    all_clips = read_clips(env, names)
    clips = {}
    for node in prefabs.values():
        clips.update(part_clips(node, all_clips))
    done = {}
    ext = Externals(game, cab_index)
    ext_textures = {}
    resolve_externals(prefabs, clips, ext, book, sprites, done, ext_textures)
    doc = {
        'spPrefabs': 1,
        'id': theme_id,
        'part': 1,
        **({'colors': colors} if colors is not None else {}),
        'clips': dict(sorted(clips.items())),
        'textures': merge_textures(material_textures(env, objects, sprites, book, done, used['Material']), ext_textures),
        'prefabs': prefabs,
    }
    (tmp / 'prefabs.json').write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    if dest.exists():
        shutil.rmtree(dest)
    tmp.rename(dest)
    entries = {'prefabs.json': {'path': f'/assets/local/{group}/prefabs.json', 'kind': 'TextAsset'}}
    files = {rec['file']: (rec, 'Sprite') for rec in [*book.by_pid.values(), *book.by_ext.values()]}
    for rec in done.values():
        files.setdefault(rec['file'], (rec, 'Texture2D'))
    for rel, (rec, kind) in sorted(files.items()):
        entries[rel] = {'path': f'/assets/local/{group}/{rel}', 'w': rec['w'], 'h': rec['h'], 'kind': kind}
    log(f'{theme_id} (part): {len(prefabs)} prefabs, {len(book.by_pid)} sprites + {len(book.by_ext)} from '
        f'{", ".join(sorted(ext.used.values())) or "no other bundle"}, {len(doc["textures"])} material textures, '
        f'{len(clips)} clips -> {dest}')
    return {group: entries}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--theme', action='append', choices=sorted(THEMES), help='a theme id (repeatable; default: all)')
    ap.add_argument('--part', action='append', choices=sorted(PARTS),
                    help='a theme read in part, PARTS (repeatable; default: all, unless only --theme is given)')
    ap.add_argument('--game', help='the CN client\'s Arknights_Data (default: SP_CLIENT_CN, client_path.py)')
    ap.add_argument('--out', default=str(ROOT / 'public/assets/local'))
    ap.add_argument('--manifest', default=str(ROOT / 'data/local-assets.json'))
    ap.add_argument('--cab-index', default=str(ROOT / '.cache/fx-cab-index-cn.json'),
                    help='the CN client\'s CAB index (fx_extract.py --build-cab-index), for the sprites and clips the '
                         'prefabs take from other bundles')
    ap.add_argument('--game-en', help='the EN client\'s Arknights_Data, for the PARTS read from it (default: SP_CLIENT, '
                                      'client_path.py)')
    ap.add_argument('--cab-index-en', default=str(ROOT / '.cache/fx-cab-index.json'),
                    help='the EN client\'s CAB index (fx_extract.py --build-cab-index), for those PARTS')
    ap.add_argument('--ffmpeg', help='the ffmpeg that encodes the voices (default: SP_FFMPEG, else ffmpeg on PATH)')
    ap.add_argument('--activity-table', help='the activity table whose skinColorDataDict gives the colours (default: '
                                             'the theme season\'s cached one, .cache/gamedata-<season>/excel/)')
    args = ap.parse_args(argv)
    ensure_extract_env()
    themes = args.theme or ([] if args.part else sorted(THEMES))
    parts = args.part or ([] if args.theme else sorted(PARTS))
    clients = {'cn': (args.game or client_data_cn(), args.cab_index), 'en': (args.game_en or client_data(), args.cab_index_en)}
    need = {'cn'} if themes else set()
    need |= {PARTS[p]['client'] for p in parts}
    for name in sorted(need):
        game = clients[name][0]
        if not game or not Path(game).is_dir():
            flag, key = ('--game', 'SP_CLIENT_CN') if name == 'cn' else ('--game-en', 'SP_CLIENT')
            print(f'No {name.upper()} client: set {key} (tools/local-extract/client_path.py) or pass {flag}.', file=sys.stderr)
            return 2
    game = clients['cn'][0]
    try:
        ffmpeg = find_ffmpeg(args.ffmpeg) if themes else None  # only the whole themes have voices
        new = {}
        for theme_id in themes:
            new.update(export_theme(theme_id, game, args.out, ffmpeg, args.cab_index, table=args.activity_table))
        for theme_id in parts:
            part_game, part_index = clients[PARTS[theme_id]['client']]
            new.update(export_part(theme_id, part_game, args.out, part_index, table=args.activity_table))
    except ThemeError as err:
        print(f'stopped: {err}', file=sys.stderr)
        return 1
    path = Path(args.manifest)
    old = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
    groups = merge_groups(old.get('groups') or {}, new)
    count = sum(len(v) for v in groups.values())
    doc = {'version': 1, 'source': 'local-client', 'count': count, 'groups': groups}
    path.write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'manifest {path}: {count} entries')
    return 0


if __name__ == '__main__':
    sys.exit(main())
