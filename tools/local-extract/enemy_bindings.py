#!/usr/bin/env python3
"""Enemy effect bindings from the local client (2026-10-10, docs/rules/fx.md 「적 이펙트 바인딩」).

The official client binds an enemy's effects in its battle prefab (battle/enm_pfb_*.ab), the same way as an operator's
charpack: the root's `_startEffect` / `_deadEffect` (born / death; a UnitMode's `_overrideStartEffect` /
`_overrideDeadEffect`), each ability's emitters (`_castEffects` on the caster from `_startEvent` to `_endEvent`,
`_hitEffects` / `_inputTargetEffects` / `_castTargetEffects` on its targets, `_attachEffects` while attached), its
projectile (`_projectileKey` fired from `_mountPointType`: the projectile prefab's `_mainEffect` trail, `_effectsWhenHit`,
`_effectsWhenReached` …, battle/prefabs/[uc]projectiles.ab) and its buffs (`overrideEffectKey`, or the buff template's
`effectKey` / CreateEffect nodes — config/buff_template_holder.ab). The model points (Graphic animator `_muzzleTransform`,
`_hitTransform`, `_headTransform`, `_specialPointN`) are read like tools/local-extract/char_points.py. The enemy-side tokens a
boss puts down (data/waves.json template devices, data/enemies.json `devices[]`: 子代, 黄金回响) are read the same way from
pkgrps/btl_pfb_tokens_*.ab, with their skill prefabs of battle/prefabs/[uc]skills.ab (2026-10-15, docs/rules/fx.md
「보스 토큰·장비 이펙트」).

Writes
  tools/assets/local-enemy-bindings.json     the bindings per enemy id of data/enemies.json and token key (review copy, git)
  public/assets/local/fx/enemy-modes.json    the render table (render/fxgame.js): per enemy its modes (attack clip names,
                                             melee / ranged cast + hit effects, projectile), born / death, skills by
                                             name, auras and points; `$fx` = every effect name (lower case) → [bundle,
                                             prefab] where it is extracted
and with --extract the effect prefabs into public/assets/local/fx/<bundle>/ through fx_extract.py (new files only; their
list goes to public/assets/local/fx/enemy-index.json, the operators' index.json is left as it is). Bundles: an effect of
battle/prefabs/effects/<name>.ab → `<name>`, of pkgrps/btl_pfb_fx_<x>.ab → `pfx_<x>`. Effect names are matched without case
(the enemy prefabs name `…_B_hit_01`, the bundles' containers are lower case — the client looks them up lower-cased
[추정: by the names]).

Usage (from the repo root):
  .venv-extract/bin/python tools/local-extract/enemy_bindings.py [--game <Arknights_Data>] [--cache <dir>] [--extract]
                           [--all] [--id enemy_…]… [--other-game <CN Arknights_Data> [--other-cab-index <json>]]
The enemies are those of data/enemies.json and of every season's data/seasons/<id>/enemies.json (2026-11-10: 规程's
enemies). --other-game (the CN client) fills in what --game lacks — enemy prefabs (规程's battle/enm_pfb_36 / 37), projectiles,
effect bundles (pkgrps/btl_pfb_fx_enemy_17…) and buff templates — read the same way; what --game has stays its own, so
the enemies bound before keep their bindings. A record from it says `client: 'other'`, and --extract takes its effects
from that client with --other-cab-index.
--cache keeps the slow reads (enemy prefabs, projectiles, points, the effect name index: ~5 min) as pickles / JSON there;
--extract without --all extracts the effects of the enemies that appear (data/waves.json, data/bosses.json, the random
squads' template slots) — --all every enemy. --id reads only those enemies: their rows of both tables, the projectiles the
tables lack and (with --extract) their effects; every other row stays as the earlier run wrote it, even one no data of this
checkout names. --table reads no client: it writes the render table again from the bindings table in git (an uncommitted copy an
earlier checkout wrote goes stale when the bindings change). Everything is (c) Hypergryph; private fan use only.
"""
import argparse
import copy
import json
import pickle
import re
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from client_path import bundle, bundle_copies, bundle_files, client_data, earlier, kept_all, kit_only, plain_bundle_name  # noqa: E402
from char_modes import load_tree  # noqa: E402
from char_points import MODEL_FRAME, frame_offset, frame_scale, point_turns  # noqa: E402
from enemy_projectiles import reach_ground  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'tools/assets/local-enemy-bindings.json'
FX_DIR = ROOT / 'public/assets/local/fx'
FX_OUT = FX_DIR / 'enemy-modes.json'
ENEMY_INDEX = 'enemy-index.json'
EMIT_KEYS = ('_castEffects', '_hitEffects', '_attachEffects', '_inputTargetEffects', '_castTargetEffects')
# AbilityStandard.Event / UberEffectEmitter DirectionType / Entity.MountPointType / AdvancedMovement.MoveType (the client's enum values)
EVENTS = ['ON_ATTACHED', 'ON_DETACHED', 'ON_CAST_START', 'ON_CAST_END', 'ON_SPELL_ON', 'ON_SPELL_END', 'ON_ATTACK_FINISH',
          'ON_ATTACK_CHECK_POINT', 'ON_OVERLOAD']
MOUNTS = ['FOOT', 'HIT', 'MUZZLE', 'HEAD', 'UI', 'SPECIAL_0', 'SPECIAL_1', 'GROUND'] + [f'SPECIAL_{i}' for i in range(2, 16)]
MOVES = ['NONE', 'TRACE_TARGET_WITH_SPEED', 'TRACE_TARGET_WITHIN_TIME', 'TWO_POINTS', 'FIXED_DIRECTION', 'FIXED_DISTANCE',
         'FUNC_ANGLE_AND_TIME']
SKIP_KEYS = {'m_GameObject', 'm_Script', 'm_Enabled', 'm_Name', 'm_EditorHideFlags', 'm_EditorClassIdentifier'}
BUFF_KEYS = ('_buffs', '_activeBuffs', '_passiveBuffs', '_projectileBuffs', '_buffsWhenReachedTarget', '_buffsToBlockee')
PROJ_FX = (('_mainEffect', 'trail'), ('_effectsWhenStart', 'start'), ('_effectsWhenReached', 'reached'), ('_effectsWhenHit', 'hit'),
           ('_effectsToTargetWhenStart', 'targetStart'), ('_effectsToTileWhenStart', 'tileStart'), ('_effectsWhenStop', 'stop'),
           ('_effectOnTrigger', 'trigger'))
# (2026-10-21) the ability classes that hold buffs, by MonoScript PathID (EN client, the same ids as fx_extract.py's script
# constants are read): where a buff goes and when. PassiveBuffAbility's `_buffs` are its passive buffs (`GetPassiveBuffs`)
# — on its owner from its Attach to its Detach: a talent / common ability's for the whole life, a mode's while
# that mode is on (Unit.ActivateMode attaches the mode's abilities). The others add theirs at a moment (RebornTalent at the
# rebirth, a Toggleable… when its condition turns on, BuffAfterAffecting after the ability) or on other units (AuraAbility,
# GlobalAuraAbility): never an aura of the enemy itself.
BUFF_CLASSES = {
    3800760148018415462: 'passive',            # Torappu.Battle.Abilities.PassiveBuffAbility
    5578302910068743633: 'toggle',             # Torappu.Battle.Abilities.ToggleablePassiveBuffAbility
    -4310938555973424352: 'toggleOnce',        # Torappu.Battle.Abilities.ToggleableOnlyOncePassiveBuffAbility
    -4458530021321694031: 'reborn',            # Torappu.Battle.RebornTalent
    -9067469794004961147: 'reborn',            # (2026-10-23) ManualTriggerRebornTalent — the only RebornTalent subclass, no field of
    #                                            its own (the 逐火 ember's RebornToDefault); the id is the MonoScript bundle's
    9073738633337710967: 'aura',               # Torappu.Battle.Abilities.AuraAbility (onto the units in its range)
    -5793748974791823428: 'globalAura',        # Torappu.Battle.Abilities.GlobalAuraAbility
    7085803614365642631: 'afterAffecting',     # Torappu.Battle.Abilities.BuffAfterAffecting
    # (2026-11-12) not a buff holder: an enemy skill's behaviour that shows `_effect` on its owner while the skill is ready
    # (ReadyEnemySkillEffect.OnTick creates it when none is alive and the skill can cast; cleared at the cast's finish, at the
    # cast's start when `_stopBeforeCast`, and at the detach)
    4462941303057647761: 'ready',              # Torappu.Battle.ReadyEnemySkillEffect
}
# statuses render/fxstatus.js already draws from the sim's status events (STATUS_FX): not an enemy's own aura
STATUS_DRAWN = {'common_invisible', 'common_buff_micai_01', 'common_levitate_01'}
# a hit's buff effect fxstatus.js draws from the sim's status (its stun: buff_stun — 子代's 摄食 trap_tentac_s[stun]): not
# bound again as the hit's buff (two marks on one unit; the client holds one per name, `Entity.AddBuffEffect`)
STATUS_HIT_DRAWN = {'buff_stun'}


def cached(cache, name, build):
    """build() once, kept as `name` (a pickle) in the --cache folder."""
    if cache is None:
        return build()
    p = cache / name
    if p.exists():
        with open(p, 'rb') as f:
            return pickle.load(f)
    v = build()
    with open(p, 'wb') as f:
        pickle.dump(v, f)
    return v


def read_enemies(game):
    trees, src = {}, {}
    for _rel, f in bundle_files(game, 'battle/enm_pfb*.ab').items():
        roots = defaultdict(list)
        for gp, d, pid in load_tree(f)[0]:
            roots[gp.split('/')[0]].append((gp, d, pid))
        for r, lst in roots.items():
            trees[r], src[r] = lst, str(f.relative_to(game))
    return {'trees': trees, 'src': src}


def read_tokens(game, keys):
    """The enemy-side tokens a boss puts on the field (`keys`: data/waves.json template devices, data/enemies.json
    `devices[]` — 子代 trap_039_dstnta, 黄金回响 trap_185_vtlntw): their prefabs in pkgrps/btl_pfb_tokens_*.ab (the hot
    update's PersistentData copy wins), read like an enemy's."""
    trees, src = {}, {}
    for _rel, f in bundle_files(game, 'pkgrps/btl_pfb_tokens_*.ab').items():
        roots = defaultdict(list)
        for gp, d, pid in load_tree(f)[0]:
            r = gp.split('/')[0]
            if r in keys:
                roots[r].append((gp, d, pid))
        for r, lst in roots.items():
            trees[r], src[r] = lst, str(f.relative_to(game))
    return {'trees': trees, 'src': src}


def read_skill_prefabs(game, keys):
    """{skill prefab: [(path, MonoBehaviour, pathId)]} of battle/prefabs/[uc]skills.ab — a token's skills (sktok_dstnta: 子代's
    摄食) are prefabs of their own there, not abilities of the token prefab."""
    out = {}
    for _rel, f in bundle_files(game, 'battle/prefabs/[[]uc[]]skills.ab').items():
        for gp, d, pid in load_tree(f)[0]:
            r = gp.split('/')[0]
            if r in keys:
                out.setdefault(r, []).append((gp, d, pid))
    return out


def data_files(name):
    """data/<name> and every season's data/seasons/<id>/<name> that exist, the base first."""
    return [p for p in [ROOT / 'data' / name, *sorted((ROOT / 'data' / 'seasons').glob(f'*/{name}'))] if p.exists()]


def enemy_table():
    """{enemy id: record} of data/enemies.json, then the ids only a season's enemies.json has, then the enemies only a kit
    keeps (data/kit-only.json: client_path.py kit_only — bound by their own prefab, as before a table left them out)."""
    E = {}
    for p in data_files('enemies.json'):
        for k, v in json.loads(p.read_text(encoding='utf-8')).items():
            E.setdefault(k, v)
    for k, v in kit_only(ROOT)['enemies'].items():
        E.setdefault(k, v)
    return E


STAGE_DEVICE_KEYS = ('trap_196_cnnon',)   # 2026-11-12: 盐坨子炮 (docs/rules/fx.md 「규정 대포 「염괴포」」)


def device_keys():
    """{token key: [skill prefab, …]} of the enemy-side tokens of data/waves.json (template `devices[]`) and data/enemies.json
    (`devices[]`), the seasons' too — build-data's templateDevice records (`skill.prefabId` / `skillId`)."""
    acc = {}

    def take(d):
        if isinstance(d, dict) and isinstance(d.get('key'), str) and d['key'].startswith('trap_'):
            sk = d.get('skill') or {}
            p = sk.get('prefabId') or sk.get('skillId') if isinstance(sk, dict) else None
            lst = acc.setdefault(d['key'], [])
            if p and p not in lst:
                lst.append(p)

    def walk(o):
        if isinstance(o, dict):
            for d in o.get('devices') or [] if isinstance(o.get('devices'), list) else []:
                take(d)
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    for name in ('waves.json', 'enemies.json'):
        for p in data_files(name):
            walk(json.loads(p.read_text(encoding='utf-8')))
    # the enemy-side stage devices the sim runs by their key (content/devices.js: 规程 m10's 盐坨子炮), read like a boss's
    # token; the other stage devices (crates, platforms, blowers …) are left out — their effects are the board's
    for p in data_files('stages.json'):
        doc = json.loads(p.read_text(encoding='utf-8'))
        for st in (doc.get('stages') or doc).values() if isinstance(doc, dict) else []:
            for d in (st.get('devices') or []) if isinstance(st, dict) and isinstance(st.get('devices'), list) else []:
                if isinstance(d, dict) and d.get('key') in STAGE_DEVICE_KEYS:
                    take(d)
    return acc


CHAR_TABLE = ROOT / '.cache/gamedata/excel/character_table.json'


def fielded_devices():
    """The stage-device ids (`trap_<n>_<name>`, without `#…`) any data file of this mode names: stages, waves, enemies."""
    acc = set()

    def walk(o):
        if isinstance(o, dict):
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
        elif isinstance(o, str):
            for part in o.split('|'):
                m = re.match(r'^(trap_\d+_[a-z0-9]+)(#|$)', part)
                if m:
                    acc.add(m.group(1))
    for name in ('stages.json', 'waves.json', 'enemies.json'):
        for p in data_files(name):
            walk(json.loads(p.read_text(encoding='utf-8')))
    return acc


def mark_never(res):
    """(2026-11-26) `never` on a selectable group's child (`needBuffs`) that this mode never casts: a buff it needs is a stage
    device's (`trap_<name>_…`, the device `trap_<n>_<name>` of character_table) that no stage of this mode fields, and no
    enemy here holds a buff of that key — 自制投石机's Special needs 入戏 trap_pirene_func[enemy][real], given only by
    喷泉水池 trap_279_pirene. Any other needed buff stays (its child is merged with the others, as before)."""
    need = {k for r in res.values() for a in r.get('abilities') or [] for k in a.get('needBuffs') or []}
    if not need:
        return
    if not CHAR_TABLE.exists():
        sys.exit(f'{CHAR_TABLE.relative_to(ROOT)} is missing (node tools/build-data.mjs): needed to tell a stage device\'s buff')
    traps = defaultdict(set)
    for k in json.loads(CHAR_TABLE.read_text(encoding='utf-8')):
        m = re.match(r'^trap_\d+_([a-z0-9]+)$', k)
        if m:
            traps[m.group(1)].add(k)
    here = fielded_devices()
    held = {b.get('key') for r in res.values() for a in r.get('abilities') or [] for kk in BUFF_KEYS + ('_uniqueBuffs',)
            for b in a.get(kk.strip('_')) or []}
    for r in res.values():
        for a in r.get('abilities') or []:
            for k in a.get('needBuffs') or []:
                m = re.match(r'^trap_([a-z0-9]+)_', k)
                devs = traps.get(m.group(1)) if m else None
                if devs and not devs & here and k not in held:
                    a['never'] = sorted(devs)[0]
                    break


def read_projectiles(game):
    roots = {}
    for f in bundle_copies(game, 'battle/prefabs/[uc]projectiles.ab'):
        seen = set()
        for gp, d, _ in load_tree(f)[0]:
            r = gp.split('/')[0]
            if r in roots and r not in seen:
                continue
            seen.add(r)
            roots.setdefault(r, []).append((gp, d))
    return roots


def read_global_buffs(game):
    """{global buff prefab: {'tileEffect': name}} of battle/prefabs/[uc]globalbuffs.ab (2026-11-26) — a tile-binding global
    buff (SharedRandomTileGlobalBuff …, its `_tileEffect`) that an enemy's buff template creates (Nodes.CreateTileBindingGlobalBuff
    `_globalBuffPrefabKey`: '데몬의 칼날''s rogue_3_blackfog[random_tile]). PersistentData (the hot update) wins."""
    out = {}
    for f in bundle_copies(game, 'battle/prefabs/[uc]globalbuffs.ab'):
        seen = set()
        for gp, d, _ in load_tree(f)[0]:
            r = gp.split('/')[0]
            if r in out and r not in seen:
                continue
            seen.add(r)
            if isinstance(d.get('_tileEffect'), str) and d['_tileEffect']:
                out.setdefault(r, {})['tileEffect'] = d['_tileEffect']
    return out


def read_fx_index(game):
    """{effect name (lower case): {bundle, path}} of every effect bundle (battle/prefabs/effects, pkgrps/btl_pfb_fx_*)."""
    import aklz4  # noqa: F401
    import UnityPy
    idx, files = {}, {}
    for pat in ('battle/prefabs/effects/*.ab', 'pkgrps/btl_pfb_fx_*.ab'):
        files.update(bundle_files(game, pat))
    for rel, f in files.items():
        for path in UnityPy.load(str(f)).container.keys():
            if path.endswith('.prefab'):
                idx.setdefault(path.rsplit('/', 1)[-1][:-7].lower(), {'bundle': rel, 'path': path})
    return idx


def read_buff_templates(game):
    """{templateKey: {effectKey, eventToActions: {event: [action, …]}}} of config/buff_template_holder.ab (the EN client's
    own templates; each event's SerializedState is a JSON string)."""
    import aklz4  # noqa: F401
    import UnityPy
    f = None
    f = bundle(game, 'config/buff_template_holder.ab')
    if f is None:
        return {}
    out = {}
    for o in UnityPy.load(str(f)).objects:
        if o.type.name != 'MonoBehaviour':
            continue
        try:
            d = o.read_typetree()
        except Exception:
            continue
        for t in d.get('_templates') or []:
            ev = {}
            for it in (t.get('eventToActions') or {}).get('_items') or []:
                v = it.get('value') or {}
                try:
                    ev[str(it.get('key'))] = json.loads(v.get('SerializedState') or 'null')
                except ValueError as e:   # without the event's nodes the rows of the enemies holding the buff would change
                    raise SystemExit(f'enemy_bindings: buff template {t["templateKey"]}: event {it.get("key")} does not parse ({e})')
            out[t['templateKey']] = {'effectKey': t.get('effectKey') or '', 'eventToActions': ev}
    return out


def points_of_bundle(f):
    """{prefab root: {points: {muzzle|hit|head|sp<N>: {F?/B?: {bone?, rot?, skel?, rz?, sc?, at: [x, y] skeleton units, fo: [dx, dy]}}},
    skeletons: [[sx, sy], …]}} of one enemy bundle — the points as char_points.py reads them (the enemies' SkeletonDataAsset
    sits in another bundle, refs/arts/enm_art_*: its scale is 0.01 for every enemy skeleton the battle prefabs point at — read
    2026-10-31). `sc` [sx, sy] (2026-11-18): the scale of the transforms above the point up to the prefab root (Graphic's),
    only where it is not the standard 0.27 — the point sits `at` × 0.01 × sc from the root on the model's plane
    (tools/build-data.mjs enemyHitAt); `fo` (2026-12-16) the board place of the point's frame from the root in tiles
    (char_points.py frame_offset: an enemy's Graphic place, its FaceSwitcher at 0). Also the animators without a face switcher (EmptyAnimator: 刺胄之弹, 淤困之茧;
    MeshAnimator), whose fields are `_hitTransform`, `_headTransform` and `_muzzle` / `_muzzleTransform`. `ui` {F} (2026-12-16):
    the root unit's `_uiMountPoint` when the prefab sets one (the HUD's point; tools/build-data.mjs enemyUiPoint).
    `skeletons` (2026-12-14): the drawn size of the prefab's Spine model — the product of the transform scales from the
    prefab root (excluded) down to each skeleton renderer (Graphic × FaceSwitcher × Spine, signed: a negative x mirrors
    the model), the distinct ones of the active renderers (of all when none is active: 镭射机关's is switched on in battle);
    [] for a prefab without one. tools/build-data.mjs enemyModelSize reads it."""
    import aklz4  # noqa: F401
    import UnityPy
    env = UnityPy.load(str(f))
    objs = {o.path_id: o for o in env.objects}
    cache = {}

    def tt(pid):
        if pid not in cache:
            cache[pid] = objs[pid].read_typetree()
        return cache[pid]
    go_mbs, anims, tr_of_go, skels = {}, [], {}, []
    for pid, o in objs.items():
        t = o.type.name
        if t == 'Transform':
            tr_of_go[tt(pid)['m_GameObject']['m_PathID']] = pid
        elif t == 'MonoBehaviour':
            try:
                d = tt(pid)
            except Exception:
                continue
            go_mbs.setdefault(d['m_GameObject']['m_PathID'], []).append(d)
            if ('_faceSwitcher' in d and ('_front' in d or '_hitTransform' in d)) or is_plain_animator(d):
                anims.append(d)
            ref = d.get('skeletonDataAsset')
            if isinstance(ref, dict) and ref.get('m_PathID'):
                skels.append(d)

    def root_of(go):
        tr, name = tr_of_go.get(go), None
        while tr in objs:
            d = tt(tr)
            name = tt(d['m_GameObject']['m_PathID'])['m_Name']
            tr = d['m_Father']['m_PathID']
        return name

    def point_of(tr):
        """A point Transform's record (the points' format above)."""
        pos = tt(tr)['m_LocalPosition']
        pt = {}
        for d in go_mbs.get(tt(tr)['m_GameObject']['m_PathID'], []):
            if isinstance(d.get('boneName'), str) and d['boneName']:
                pt['bone'] = d['boneName']
                if d.get('followBoneRotation'):
                    pt['rot'] = 1
                # (2026-10-27) the BoneFollower's scale, as char_points.py: `ls` 1 bone scale / 2 world, `noFlip`
                if d.get('followLocalScale'):
                    pt['ls'] = 2 if d.get('useAppliedLocalScale') else 1
                if not d.get('followSkeletonFlip'):
                    pt['noFlip'] = 1
        # (2026-12-14) whether the skeleton's left-facing turn turns it, and its own turn (char_points.py)
        skel, rz = point_turns(objs, tt, go_mbs, tr, 'rot' in pt)
        if skel:
            pt['skel'] = 1
        if rz:
            pt['rz'] = rz
        sc = frame_scale(objs, tt, tt(tr)['m_Father']['m_PathID'])
        if abs(sc[0] - MODEL_FRAME) > 1e-4 or abs(sc[1] - MODEL_FRAME) > 1e-4:
            pt['sc'] = [round(sc[0], 4), round(sc[1], 4)]
        pt['at'] = [round(pos['x'] / 0.01, 2), round(pos['y'] / 0.01, 2)]
        # (2026-12-16) where that frame stands on the board from the root: the Graphic's own place (char_points.py)
        pt['fo'] = frame_offset(objs, tt, tt(tr)['m_Father']['m_PathID'])
        return pt

    out = {}
    # (a prefab's face-switcher animator before a plain one it may also hold: the first one read wins)
    for an in sorted(anims, key=is_plain_animator):
        root = root_of(an['m_GameObject']['m_PathID'])
        if '_front' in an:
            sides = [('F', an.get('_front') or {}, ''), ('B', an.get('_back') or {}, '')]
            names = {'muzzle': 'muzzlaTransform', 'hit': 'hitTransform', 'head': 'headTransform'}
        else:
            sides = [('FB', an, '_')]
            names = {'muzzle': '_muzzle' if '_muzzle' in an else '_muzzleTransform', 'hit': '_hitTransform', 'head': '_headTransform'}
        pts = {}
        for side, rec, pre in sides:
            fields = dict(names)
            fields.update({f'sp{n}': f'{pre}specialPoint{n}' for n in range(16)})
            for key, fld in fields.items():
                ref = rec.get(fld)
                if not (isinstance(ref, dict) and ref.get('m_FileID') == 0 and ref.get('m_PathID') in objs):
                    continue
                tr = ref['m_PathID']
                pt = point_of(tr)
                for s1 in side:
                    pts.setdefault(key, {})[s1] = pt
        # (2026-12-16) no muzzle Transform: the animator's foot Transform is the muzzle (공식 클라에서 확인 —
        # `Unit.get_muzzlePoint` → `UnitAnimator.FetchMuzzleTransform` → the class's `get_muzzleTransform`, which falls back
        # to `get_footTransform` when the field is empty: SingleSpineAnimator its `_skeleton`'s Transform, CharacterAnimator /
        # MultiSpineAnimator the active face's `skeleton`, EmptyAnimator its own Transform). So a MUZZLE shot of such a prefab
        # starts there, never at a null point (docs/rules/sim.md 「투사체의 출발·도착 점」): `muzzle` { at [0, 0], fo: that
        # Transform's board place, foot: 1 }.
        if 'muzzle' not in pts and root:
            def foot_of(mb):
                ref = mb if isinstance(mb, dict) else None
                if not (ref and ref.get('m_FileID') == 0 and ref.get('m_PathID') in objs):
                    return None
                return tr_of_go.get(tt(ref['m_PathID'])['m_GameObject']['m_PathID'])
            if '_front' in an:
                feet = [('F', foot_of((an.get('_front') or {}).get('skeleton'))), ('B', foot_of((an.get('_back') or {}).get('skeleton')))]
            elif '_skeleton' in an:
                feet = [('FB', foot_of(an['_skeleton']))]
            elif '_effectWhiteList' in an:   # EmptyAnimator: get_footTransform is its own Transform
                feet = [('FB', tr_of_go.get(an['m_GameObject']['m_PathID']))]
            else:   # MeshAnimator: its foot (`_useGraphicFootAsFootTransform` → `_graphicFootTransform`, else its renderer's)
                feet = []   # is not read — no muzzle record, as before (none of the bound enemies: merge_foot check 2026-12-16)
            for side, tr in feet:
                if tr is None:
                    continue
                for s1 in side:
                    pts.setdefault('muzzle', {})[s1] = {'foot': 1, 'at': [0, 0], 'fo': frame_offset(objs, tt, tr)}
        if root and pts:
            out.setdefault(root, {'points': pts})
    # (2026-12-16) the root unit's `_uiMountPoint` where the prefab sets one (开天汽水瓶 / 遮天面包机: Spine/UIPoint): the HUD's
    # point (`UIUnitHUD.Attach` follows `unit.uiPoint`; empty, `Unit.OnAwake` takes the unit's own transform) — `ui` {F}
    # (an enemy model has one skeleton); tools/build-data.mjs enemyUiPoint, docs/rules/ui.md 「전투 화면 UI」 뜨는 높이
    for go, mbs in go_mbs.items():
        for d in mbs:
            ref = d.get('_uiMountPoint')
            if '_height' not in d or not (isinstance(ref, dict) and ref.get('m_FileID') == 0 and ref.get('m_PathID') in objs):
                continue
            root = root_of(go)
            if root:
                out.setdefault(root, {'points': {}})['points']['ui'] = {'F': point_of(ref['m_PathID'])}
    # the skeleton renderers' frames, per root: (active, [sx, sy])
    frames = defaultdict(list)
    for d in skels:
        go = d['m_GameObject']['m_PathID']
        tr, on = tr_of_go.get(go), bool(d.get('m_Enabled', 1))
        t = tr
        while t in objs:
            on = on and bool(tt(tt(t)['m_GameObject']['m_PathID']).get('m_IsActive', 1))
            t = tt(t)['m_Father']['m_PathID']
        if tr in objs:
            sx, sy = frame_scale(objs, tt, tr)
            frames[root_of(go)].append((on, [round(sx, 4), round(sy, 4)]))
    for root, lst in frames.items():
        use = [v for on, v in lst if on] or [v for _on, v in lst]
        out.setdefault(root, {'points': {}})['skeletons'] = [list(v) for v in dict.fromkeys(tuple(v) for v in use)]
    for rec in out.values():
        rec.setdefault('skeletons', [])
    return out


def is_plain_animator(d):
    """An animator without a face switcher that names a hit point: EmptyAnimator (`_effectWhiteList`) or MeshAnimator
    (`_animation`) — the client's `Entity.hitMountPoint` is its `_hitTransform` as for the others."""
    return '_faceSwitcher' not in d and '_hitTransform' in d and ('_effectWhiteList' in d or '_animation' in d)


def read_points(game, pattern='battle/enm_pfb*.ab', keys=None):
    out = {}
    for _rel, f in bundle_files(game, pattern).items():
        for k, v in points_of_bundle(f).items():
            if keys is None or k in keys:
                out[k] = v
    return out


def read_root_physics(game, pattern='battle/enm_pfb*.ab'):
    """{prefab root: {box: {w, h, dx, dy}, r, roff, body}}: the enabled Collider2D (a box, a circle or both) and the
    Rigidbody2D on the root GameObject of each enemy prefab. `body` = its `m_BodyType` (Unity's RigidbodyType2D: 0 Dynamic,
    1 Kinematic, 2 Static) → the record's `bodyType`: pushes and pulls move only a Dynamic one (tools/build-data.mjs
    enemyStaticBody). The colliders (tiles, scaled by the root's local scale as Unity does: a box by x / y, a circle by the
    larger of them; the later bundle wins, as read_enemies) → the record's `hitBox` (a BoxCollider2D) and `hitRadius` (a
    CircleCollider2D's radius; `hitRadiusOff` [x, y] only for a circle off the root's centre, which build-data refuses).
    The root's own collider (layer ENEMY) is what the ranges overlap — the RANGE layer meets only ENEMY / ALLY / NEUTRAL
    (Physics2DSettings), the child `ColliderHolder` is the ENEMY_COLLIDER body for terrain —, so it is the hit body of
    any enemy: a regular enemy's 0.1 circle, 魂灵涡流's (enemy_1428_lrsoul) 0.25 one, the giant bosses' boxes (giant_boss)
    and 冲击之械's (enemy_9027_acfnca, 1 × 2.95)."""
    import aklz4  # noqa: F401
    import UnityPy
    out = {}
    for _rel, f in bundle_files(game, pattern).items():
        env = UnityPy.load(str(f))
        parts = [o for o in env.objects if o.type.name in ('BoxCollider2D', 'CircleCollider2D', 'Rigidbody2D')]
        if not parts:
            continue
        name, father, scale = {}, {}, {}
        for o in env.objects:
            if o.type.name == 'GameObject':
                name[o.path_id] = o.read_typetree().get('m_Name')
            elif o.type.name == 'Transform':
                d = o.read_typetree()
                g = d['m_GameObject']['m_PathID']
                father[g] = d['m_Father']['m_PathID']
                s = d.get('m_LocalScale') or {}
                scale[g] = (abs(s.get('x', 1)), abs(s.get('y', 1)))
        per = {}
        for o in parts:
            d = o.read_typetree()
            g = d['m_GameObject']['m_PathID']
            if father.get(g) != 0 or not d.get('m_Enabled', 1):
                continue
            if o.type.name == 'Rigidbody2D':
                per.setdefault(name[g], {})['body'] = d['m_BodyType']
                continue
            sx, sy = scale.get(g, (1, 1))
            off = d['m_Offset']
            if o.type.name == 'BoxCollider2D':
                size = d['m_Size']
                per.setdefault(name[g], {})['box'] = {'w': round(size['x'] * sx, 3), 'h': round(size['y'] * sy, 3),
                                                    'dx': round(off['x'] * sx, 3), 'dy': round(off['y'] * sy, 3)}
            else:
                c = per.setdefault(name[g], {})
                c['r'] = round(d['m_Radius'] * max(sx, sy), 3)
                if abs(off['x']) > 1e-6 or abs(off['y']) > 1e-6:
                    c['roff'] = [round(off['x'] * sx, 3), round(off['y'] * sy, 3)]
        out.update(per)
    return out


def giant_boss(tree):
    """A prefab whose root is an EnemyGiantBoss (the class with `_bossHudScale`; the client's `isGiantBoss` is true only
    there) → {sx, off, delay?}: its HP panel's scale `_bossHudScale.x`, offset `_bossHudOffset` [x, y] (UI world units) and the
    seconds it appears after the boss (`_hudDelayToAppear`, left out when 0); its hit area is
    the record's `hitBox` (read_root_physics — tools/build-data.mjs stops on a giant boss without one). None for any other."""
    rootmb = next((d for gp, d, _ in tree if isinstance(d.get('_modes'), list)), None)
    s = (rootmb or {}).get('_bossHudScale')
    if not isinstance(s, dict):
        return None
    o = rootmb.get('_bossHudOffset') or {}
    d = rootmb.get('_hudDelayToAppear') or 0
    return {'sx': round(s['x'], 3), 'off': [round(o.get('x', 0), 3), round(o.get('y', 0), 3)], **({'delay': round(d, 3)} if d > 0 else {})}


def enum(lst, v):
    return lst[v] if isinstance(v, int) and 0 <= v < len(lst) else v


def strs(v):
    return [x for x in (v if isinstance(v, list) else [v]) if isinstance(x, str) and x]


def emitter(e):
    """One emitter entry (UberEffectEmitter / SpineEffectPreset options) → compact dict; `slots` = the raw slot list (0 UP,
    1 RIGHT, 2 DOWN, 3 LEFT) when a direction type picks one."""
    r = {'fx': strs(e.get('_effects'))}
    if not r['fx']:
        return None
    for k, n in (('_oneshot', 'oneshot'), ('_startEvent', 'start'), ('_endEvent', 'end')):
        if k in e:
            r[n] = e[k]
    if e.get('_directionType'):
        r['dir'] = e['_directionType']
        r['slots'] = [x if isinstance(x, str) else '' for x in (e.get('_effects') or [])]
    if e.get('_useFourDirectionalFace'):
        r['turn4'] = 1
    if e.get('_onlyOnce'):
        r['onlyOnce'] = 1
    if e.get('_delayIfFirstAttack'):
        r['delayIfFirstAttack'] = round(e['_delayIfFirstAttack'], 3)
    if e.get('_useOwnerToTargetDirection'):
        r['aim'] = 1
    return r


def buff(b, by=None):
    r = {'key': b.get('buffKey') or b.get('templateKey')}
    if by:
        r['by'] = by
    if b.get('templateKey') and b.get('templateKey') != r['key']:
        r['tmpl'] = b['templateKey']
    if b.get('overrideEffectKey'):
        r['fx'] = b['overrideEffectKey']
    if b.get('audioSignal'):
        r['audio'] = b['audioSignal']
    # its life (2026-10-10 — how long a buff's line effect stays): BuffData.lifeTimeType LIMITED = 1 → `lifeTime` s,
    # IMMEDIATELY = 0 → 0 (it ends as it starts); INFINITY / CUSTOM: none
    if b.get('lifeTimeType') == 1 and (b.get('lifeTime') or 0) > 0:
        r['life'] = round(b['lifeTime'], 3)
    elif b.get('lifeTimeType') == 0:
        r['life'] = 0
    elif b.get('lifeTimeType') == 1:
        r['limited'] = 1   # LIMITED with its time from the blackboard (`durationKey` / the ability's): it ends, no aura
    # (2026-10-21) the abnormal flags it sets that the render keys an enemy's buff effect by: INVINCIBLE 5, INVISIBLE 9
    # (Torappu.Battle.AbnormalFlag, the 2026-10-14 EN client)
    fl = [x for x in ((b.get('attributes') or {}).get('abnormalFlags') or []) if x in (5, 9)]
    if fl:
        r['flags'] = ['INVINCIBLE' if x == 5 else 'INVISIBLE' for x in fl]
    return r


def walk_strings(o, path, out):
    if isinstance(o, dict):
        for k, v in o.items():
            if k not in SKIP_KEYS:
                walk_strings(v, path + (k,), out)
    elif isinstance(o, list):
        for v in o:
            walk_strings(v, path, out)
    elif isinstance(o, str) and o:
        out.append(('.'.join(path), o))


def enemy_record(root, tree, fx_index, proj_keys, skills=None):
    """The bindings of one prefab `tree` (root `root`); `skills` {skill prefab: tree} adds a token's skill prefabs as its
    abilities `Skills/<prefab>[/…]` (their emitters sit on the prefab's root)."""
    by_pid = {pid: gp for gp, _, pid in tree}
    mb_of = {pid: d for gp, d, pid in tree}
    for st in (skills or {}).values():
        mb_of.update({pid: d for gp, d, pid in st})
    rootmb = next((d for gp, d, _ in tree if isinstance(d.get('_modes'), list)), None)
    rec = {'modes': [], 'abilities': []}
    if rootmb:
        for k in ('_startEffect', '_deadEffect'):
            if rootmb.get(k):
                rec[k.strip('_')] = rootmb[k]
        # a `Trap` root (a token class with fields only Trap has: `_withdrawable`, `_hitRangeId`) — its dead effect has no default
        if '_withdrawable' in rootmb or '_hitRangeId' in rootmb:
            rec['trap'] = 1
        # (2026-12-02) an Enemy root's `_blockVolume`: how much of a blocker's block count it takes (Enemy.blockVolume —
        # Character._CheckBlockable / CheckBlockVolumeNotExceeded). Not the table's blockCnt, which is 1 for every enemy;
        # tools/build-data.mjs enemyBlockVolume reads it (docs/rules/sim.md 「누가 막나」)
        if isinstance(rootmb.get('_blockVolume'), int):
            rec['blockVolume'] = rootmb['_blockVolume']
        # its `_canNotExit` (Enemy.OnReset → m_canNotExit, which Enemy._CheckEnemyCanExit asks): the route's end does not
        # take it off the field; written only where it is set (docs/rules/sim.md 「적이 걷는 법」)
        if rootmb.get('_canNotExit'):
            rec['canNotExit'] = 1
    mode_paths = [by_pid.get(r.get('m_PathID')) for r in (rootmb or {}).get('_modes') or []]
    mode_mb = {gp: d for gp, d, _ in tree if gp in mode_paths and '_overrideStartEffect' in d}
    for i, mp in enumerate(mode_paths):
        d = mode_mb.get(mp) or {}
        m = {'i': i, 'name': (mp or '?').split('/')[-1], 'path': (mp or '?')[len(root) + 1:]}
        for k in ('_overrideStartEffect', '_overrideDeadEffect'):
            if d.get(k):
                m[k[1:]] = d[k]
        if d.get('_addIndexToSignalId'):
            m['addIndexToSignalId'] = 1
        if d.get('_includeIndexZero'):
            m['includeIndexZero'] = 1
        rec['modes'].append(m)
    # the root's `_commonAbilities` (CommonAbilities/…, or elsewhere: 黄金回响's Others/Direction/commonAbility)
    common = {by_pid.get(r.get('m_PathID')) for r in (rootmb or {}).get('_commonAbilities') or [] if isinstance(r, dict)}
    items = [(gp, gp[len(root) + 1:] if gp != root else '', d) for gp, d, _pid in tree]
    for sk, st in (skills or {}).items():
        items += [(None, f'Skills/{sk}' + (gp[len(sk):] if gp != sk else ''), d) for gp, d, _pid in st]
    abil = {}
    for gp, rel, d in items:
        if rel.startswith('Graphic') or rel.startswith('Shadow') or (gp is not None and gp in mode_paths) or not rel:
            continue
        mi = next((k for k, mp in enumerate(mode_paths) if mp and gp and gp.startswith(mp + '/')), None)
        a = abil.setdefault(rel, {'path': rel})
        if mi is not None:
            a['mode'] = mi
        if gp is not None and gp in common:
            a['common'] = 1
        for k in EMIT_KEYS:
            lst = [x for x in (emitter(e) for e in d.get(k) or [] if isinstance(e, dict)) if x]
            if lst:
                a.setdefault(k.strip('_'), []).extend(lst)
        for k in BUFF_KEYS:
            cls = BUFF_CLASSES.get((d.get('m_Script') or {}).get('m_PathID'))
            by = cls if k == '_buffs' else None
            # an AuraAbility's `_buffs` go on the units in its range — its owner too when `_selfOption` is INCLUDE (1; DoAttach
            # puts the owner in its target map), its `_passiveBuffs` on its owner (GetPassiveBuffs)
            if cls in ('aura', 'globalAura') and k == '_buffs' and d.get('_selfOption') == 1:
                by = 'auraSelf'
            if cls in ('aura', 'globalAura') and k == '_passiveBuffs':
                by = 'passive'
            lst = [buff(b, by) for b in d.get(k) or [] if isinstance(b, dict) and (b.get('buffKey') or b.get('templateKey'))]
            # (2026-10-31) a BuffToOwner's `_buffs` go on its owner on its ability's event `_runActionOnEvent`
            # (AbilityStandard.Event: 2 ON_CAST_START, 3 ON_CAST_END, 6 ON_ATTACK_FINISH …)
            if k == '_buffs' and isinstance(d.get('_runActionOnEvent'), int):
                for x in lst:
                    x['ev'] = d['_runActionOnEvent']
            if lst:
                a.setdefault(k.strip('_'), []).extend(lst)
        # (2026-11-26) a GloballUniqueBuffAbility's `_uniqueBuff` (one BuffData, not a list): `_DoUpdateTarget` keeps it on the
        # unit its selector picks first and moves it as that changes (“自在”'s enemy_xi_mark[a] / [b], 鼠王's mousek_mark[a] / [b])
        # — its effect is held on that unit while the buff stays: `uniqueBuffs`, bound by its key like a buff of its own (buffFx;
        # the sim's status names it, `fxTag`, with the enemy as its source)
        u = d.get('_uniqueBuff')
        if isinstance(u, dict) and (u.get('buffKey') or u.get('templateKey')):
            a.setdefault('uniqueBuffs', []).append(buff(u))
        # (2026-10-21) an AuraAbility's own `_effects`: created on its owner as it attaches, finished as it detaches (DoAttach
        # → BattleController.CreateEffect; `_createEffectOnDummy` aside) — its range drawn round the enemy; a GlobalAuraAbility's
        # the same way (DoAttach / DoDetach → _ClearEffects)
        if BUFF_CLASSES.get((d.get('m_Script') or {}).get('m_PathID')) in ('aura', 'globalAura') and strs(d.get('_effects')):
            a['auraFx'] = list(dict.fromkeys(a.get('auraFx', []) + strs(d.get('_effects'))))
        # (2026-10-23) a RebornTalent's `_effects`: the enemy's rebirth state creates them as it starts
        # (Enemy.States.RebornState.OnEnter) and finishes them as it ends when `_clearEffectsAfterReborn`, else they run their
        # own length; the rebirth's end (DoReborn → Unit.SwitchMode) switches to `_modeIndex`
        if BUFF_CLASSES.get((d.get('m_Script') or {}).get('m_PathID')) == 'reborn' and strs(d.get('_effects')):
            a['rebornFx'] = {'fx': strs(d.get('_effects')), 'clear': 1 if d.get('_clearEffectsAfterReborn') else 0,
                             'mode': d.get('_modeIndex') or 0}
        # (2026-10-31) a RebornTalent with `_useAbilityToHandle`: `_OnRebornAfterFakeDeath` casts its attached ability
        # `_abilityName` at the fake death (CastDirectly); `_finishHandleAbilityAfterReborn` interrupts it at the rebirth's end
        if BUFF_CLASSES.get((d.get('m_Script') or {}).get('m_PathID')) == 'reborn' and d.get('_useAbilityToHandle') and d.get('_abilityName'):
            a['rebornHandle'] = {'name': d['_abilityName'], 'finish': 1 if d.get('_finishHandleAbilityAfterReborn') else 0,
                                 'to': d.get('_modeIndex') or 0}
        # (2026-11-12) the skill's ready effect (ReadyEnemySkillEffect `_effect`; `_stopBeforeCast`: gone at the cast's start,
        # else at its finish) — 萨卡兹子裔责罚者's enemy_dfat_skill_hint
        if BUFF_CLASSES.get((d.get('m_Script') or {}).get('m_PathID')) == 'ready' and isinstance(d.get('_effect'), str) and d['_effect']:
            a['readyFx'] = {'fx': d['_effect'], 'early': 1 if d.get('_stopBeforeCast') else 0}
        if d.get('_projectileKey'):
            p = {'key': d['_projectileKey'], 'mount': enum(MOUNTS, d.get('_mountPointType'))}
            ex = strs([x.get('_projectileKey') if isinstance(x, dict) else x for x in d.get('_extraProjectileKeys') or []])
            if ex:
                p['extra'] = ex
            if d.get('_duoProjectileKey'):
                p['duo'] = d['_duoProjectileKey']
            a.setdefault('projectiles', []).append(p)
        for k in ('_addEnemyIdToSignalId', '_addSpellCntToSignalId', '_addSpellCntToAllSignalId', '_addSpellCntToLastSignalId',
                  '_addSpellCntToAllHitSignalId'):
            if d.get(k) and k[1:] not in a.get('signalFlags', []):
                a.setdefault('signalFlags', []).append(k[1:])
        if d.get('_animKey') and 'anim' not in a:
            a['anim'] = d['_animKey']
        # (2026-11-14) what the ability's `_selector` picks: a tile (TileSelector and its subclasses — the ones with
        # `_options`, TileSelector.Options; `_filterType` FilterType: 12 DIST_DES_IN_FRONT_LINE …) or units (the other
        # selectors). 规程's 盐坨子炮 (EnemyCannon00D, a TileSelector) was written as a unit target; test/content/tile-selectors.test.js
        # checks every tile-target ability of an enemy / token the game fields against the sim
        sel = mb_of.get((d.get('_selector') or {}).get('m_PathID')) if isinstance(d.get('_selector'), dict) else None
        if isinstance(sel, dict) and 'sel' not in a:
            opts = sel.get('_options')
            tile = isinstance(opts, dict) and 'tileTypesMask' in opts
            keys = strs(sel.get('_tileOrTokenIdListPreferred')) if tile else []   # ONLY_CERTAIN_TILE_KEY's tiles / tokens
            a['sel'] = {'tile': 1 if tile else 0, **({'filter': sel.get('_filterType') or 0} if tile else {}),
                        'side': sel.get('_targetSide') or 0, **({'keys': keys} if keys else {})}
        found = []
        walk_strings(d, (), found)
        handled = set()
        for k in EMIT_KEYS:
            for e in d.get(k) or []:
                if isinstance(e, dict):
                    handled.update(strs(e.get('_effects')))
        handled.update((a.get('rebornFx') or {}).get('fx', []))
        for k, v in found:
            if v in handled or k.endswith('overrideEffectKey') or k in ('_projectileKey', '_duoProjectileKey'):
                continue
            if v.lower() in fx_index:
                a.setdefault('otherFx', []).append({'field': k, 'fx': v})
            elif v in proj_keys and not k.startswith('_extraProjectileKeys'):
                a.setdefault('otherProjectiles', []).append({'field': k, 'key': v})
    # (2026-11-26, docs/rules/fx.md 「능력 묶음의 자식·COMBAT 상태 공격」) an AbilitySelectableGroup (`_abilityConfigs`) casts the
    # first child whose config trigger passes (AbilityConfigs.TryCastToTarget). A child whose trigger needs its owner to hold
    # buffs gets `needBuffs`: a SelfSelectorInCertainCondition (`_checkContainBuffs`: the owner holds every `_buffKeys`) on the
    # trigger's own GameObject, through a GroupTrigger (`_triggers`; `_checkType` ALL 1 = every one passes, AT_LEAST_ONE 0 =
    # any one). main() marks a child whose buff nothing in this mode gives `never` and render_entry leaves it out — 自制投石机's
    # Special (入戏 from a fountain device) played its lock-on beside the Normal attack's on every attack
    rel_of = {pid: gp[len(root) + 1:] for gp, _d, pid in tree if gp != root}
    for sk, st in (skills or {}).items():
        rel_of.update({pid: f'Skills/{sk}' + (gp[len(sk):] if gp != sk else '') for gp, _d, pid in st})
    go_of = {pid: (d.get('m_GameObject') or {}).get('m_PathID') for pid, d in mb_of.items()}
    on_go = defaultdict(list)
    for pid, g in go_of.items():
        on_go[g].append(mb_of[pid])

    def owner_needs(tpid, depth=0):
        t = mb_of.get(tpid)
        if not isinstance(t, dict) or depth > 8:
            return set()
        if isinstance(t.get('_triggers'), list):
            subs = [owner_needs(x.get('m_PathID'), depth + 1) for x in t['_triggers'] if isinstance(x, dict)]
            if not subs:
                return set()
            return set().union(*subs) if t.get('_checkType') == 1 else set.intersection(*subs)
        return {k for s in on_go.get(go_of.get(tpid)) or [] if '_checkHpRatioCondition' in s and s.get('_checkContainBuffs')
                and not s.get('_checkNotContainBuffs') for k in strs(s.get('_buffKeys'))}
    for _gp, d, _pid in [x for x in tree] + [x for st in (skills or {}).values() for x in st]:
        for c in d.get('_abilityConfigs') or [] if isinstance(d.get('_abilityConfigs'), list) else []:
            child = rel_of.get((c.get('_ability') or {}).get('m_PathID')) if isinstance(c, dict) else None
            need = owner_needs((c.get('_trigger') or {}).get('m_PathID')) if child and isinstance(c.get('_trigger'), dict) else set()
            if need and child in abil:
                abil[child]['needBuffs'] = sorted(need)
    # (2026-11-26, same section) the group's children with their own cast / cast-target effects, in config order: `pick` on
    # the group = [{ path, sel: { side, keys? }, castEffects?, castTargetEffects? }] when they differ. Read per child GameObject
    # (`m_GameObject`), not per path — 假想敌：弦's two children are both named AbilityName; `sel` = the selector its config
    # trigger searches (the trigger's own GameObject's, SelectorTrigger), else the child's `_selector`. 假想敌：管's AttackEnemy
    # (a “余音” of its form: enemy_acduml_attack_start) / AbilityName (an operator: enemy_acduml_skill_start, the lock-on on it)
    # were one part and drew neither (render_entry → `pick`, fxgame.js eswingFx / epick)
    def sel_side(s):
        return {'side': s.get('_targetSide') or 0, **({'keys': strs(s.get('_enemyKey'))} if s.get('_filterByEnemiesKey') else {})}
    for _gp, d, gpid in [x for x in tree] + [x for st in (skills or {}).values() for x in st]:
        cfg = d.get('_abilityConfigs') if isinstance(d.get('_abilityConfigs'), list) else []
        kids = []
        for c in cfg:
            apid = (c.get('_ability') or {}).get('m_PathID') if isinstance(c, dict) else None
            if apid not in mb_of:
                continue
            comps = on_go.get(go_of.get(apid)) or []
            k = {'path': rel_of.get(apid)}
            for key in ('_castEffects', '_castTargetEffects'):
                lst = [x for x in (emitter(e) for s in comps for e in s.get(key) or [] if isinstance(e, dict)) if x]
                if lst:
                    k[key.strip('_')] = lst
            tpid = (c.get('_trigger') or {}).get('m_PathID') if isinstance(c.get('_trigger'), dict) else None
            sel = next((s for s in on_go.get(go_of.get(tpid)) or [] if '_targetSide' in s), None) if tpid else None
            if sel is None and isinstance(mb_of[apid].get('_selector'), dict):
                sel = mb_of.get(mb_of[apid]['_selector'].get('m_PathID'))
            if isinstance(sel, dict):
                k['sel'] = sel_side(sel)
            kids.append(k)
        sig = {(tuple(sorted(x for e in k.get('castEffects') or [] for x in e['fx'])),
                tuple(sorted(x for e in k.get('castTargetEffects') or [] for x in e['fx']))) for k in kids}
        if len(kids) > 1 and len(sig) > 1 and rel_of.get(gpid) in abil:
            abil[rel_of[gpid]]['pick'] = kids
    for _rel, a in abil.items():
        # (an ability with nothing to draw but a tile selector stays: the sim check reads it)
        if len(a) > 1 and (not (set(a) <= {'path', 'mode', 'anim', 'common', 'sel', 'needBuffs'}) or (a.get('sel') or {}).get('tile')):
            rec['abilities'].append(a)
    return rec


# (2026-12-16) the buff nodes that move an enemy's height target in the client (Enemy.HeightController: AdjustEnemyHeightToRootTile
# → AdjustEnemyHeightByInitial, AddHeightOffsetToSpine → SetEnemyHeightOffset) or mark its next tick to move at once
# (ChangeEnemyLevitateHeightImmediately, MarkEnemyHeightChanged) — docs/rules/render.md 「적 몸의 높이」
HEIGHT_NODES = ('AdjustEnemyHeightToRootTile', 'AddHeightOffsetToSpine', 'ChangeEnemyLevitateHeightImmediately', 'MarkEnemyHeightChanged')


def height_nodes(acts, ev, cond=None):
    """The HEIGHT_NODES in a template event's node list (followed into IfElse branches): { ev, node, its scalar fields (no
    `_` prefix, no target), `if` (an IfElse on Nodes.CheckHeightTypeOfRootTile: its `_heightType`, '!' before it in the fail
    branch), `else` (the other branch's nodes: { node, motion } for a ChangeMotionMode, else { node }) }. 王权号令's pieces'
    enemy_vtmstr_equip_tr: on a HIGHLAND root tile AdjustEnemyHeightToRootTile (`_instant`), else ChangeMotionMode WALK."""
    out = []

    def short(n):
        typ = str((n or {}).get('$type') or '')
        return typ.split('+')[-1].split(',')[0].strip()

    def plain(n):
        r = {'node': short(n)}
        if r['node'] == 'ChangeMotionMode':
            r['motion'] = n.get('_motionMode')
            if n.get('_resetToDefault'):
                r['reset'] = 1
        return r
    for n in acts if isinstance(acts, list) else []:
        if not isinstance(n, dict):
            continue
        name = short(n)
        if name in HEIGHT_NODES:
            h = {'ev': ev, 'node': name}
            for k, v in n.items():
                if k == '$type' or k in ('_target', '_targetType') or isinstance(v, (dict, list)):
                    continue
                h[k.lstrip('_')] = (1 if v else 0) if isinstance(v, bool) else v
            if cond:
                h.update(cond)
            out.append(h)
        elif name == 'IfElse':
            c = n.get('_conditionNode') or {}
            ok, ko = n.get('_succeedNodes') or [], n.get('_failNodes') or []
            ht = c.get('_heightType') if short(c) == 'CheckHeightTypeOfRootTile' else None
            if ht is not None:
                out += height_nodes(ok, ev, {'if': str(ht), 'else': [plain(x) for x in ko if isinstance(x, dict)]})
                out += height_nodes(ko, ev, {'if': '!' + str(ht), 'else': [plain(x) for x in ok if isinstance(x, dict)]})
            else:
                out += height_nodes(ok, ev, dict(cond or {}, cond=short(c)))
                out += height_nodes(ko, ev, dict(cond or {}, cond='!' + short(c)))
        else:
            for k, v in n.items():
                if isinstance(v, list) and k != '$type':
                    out += height_nodes(v, ev, dict(cond or {}, inside=name))
    return out


def template_info(key, BT, FX, proj_keys, depth=0, seen=None, GB=None):
    """A buff template's effects: `fx` (its effectKey + the CreateEffect-like nodes of ON_BUFF_START), `line`
    (CreateLineEffect of ON_BUFF_START: from the buff's source to its owner — not drawn here), `onEvent` { Buff.Event
    number: [effects] } (the nodes of the other events — ON_BUFF_FINISH 1, ON_BUFF_TRIGGER 2, ON_OWNER_KILLED 3,
    ON_TAKE_DAMAGE 10 …: played once when that event runs, `Nodes.CreateEffect.Execute` — not the buff's own
    effect; official client, 2026-10-11: they used to be mixed into `fx`, 머드락's shield heal common_heal_hit_01
    (ON_TAKE_DAMAGE) and 티티's sleeping hit titi_attack_hit_01 (ON_BUFF_TRIGGER) among them), projectiles; nested templates
    followed to depth 3 (the start effects of a buff its nodes create count for the event that creates it, that buff's other
    events go under its key in `subEvent` { buff key: { event: [effects] } }); `tileBind` { global buff prefab:
    [effects] } (Nodes.CreateTileBindingGlobalBuff: the global buff of `GB`, read_global_buffs, puts its `_tileEffect` on
    every tile it adds — SharedRandomTileGlobalBuff.TryAddBindingTiles)."""
    seen = seen if seen is not None else set()
    if not key or key in seen or key not in BT or depth > 3:
        return None
    seen.add(key)
    t = BT[key]
    out = {}

    def add(f, v, ev='0'):
        if ev != '0' and f in ('fx', 'line'):
            lst = out.setdefault('onEvent', {}).setdefault(ev, [])
        else:
            lst = out.setdefault(f, [])
        if v not in lst:
            lst.append(v)
    if t.get('effectKey'):
        add('fx', t['effectKey'])
        if depth == 0:
            add('key', t['effectKey'])   # the buff's own effect (held with it); `fx` also lists its start nodes' effects

    def walk(o, ev):
        if isinstance(o, dict):
            typ = str(o.get('$type') or '')
            # an ability the buff's end casts (ON_BUFF_FINISH 1, Nodes.TriggerAbility: 子代's tentac_grow ends into Grow) — the
            # buff's own effect lasts until that ability starts
            if depth == 0 and ev == '1' and typ.endswith('TriggerAbility') and isinstance(o.get('_abilityName'), str) and o['_abilityName']:
                out.setdefault('finish', o['_abilityName'])
            # (2026-10-21) a node that ends the buff itself (Nodes.FinishBuff naming no other key: a shield layer broken by
            # its ON_TAKE_DAMAGE) — such a buff is no aura held for the enemy's life
            if depth == 0 and typ.endswith('+FinishBuff') and not any(k.startswith('_buffKey') for k in o):
                out['ends'] = 1
            # (2026-10-21) the buffs its nodes finish by key (Nodes.FinishBuffsById: 灼藤's first attack ends
            # enemy_ftsjc[first_attack]) — those are no aura either
            if typ.endswith('+FinishBuffsById') and isinstance(o.get('_buffKey'), str) and o['_buffKey']:
                lst = out.setdefault('kills', [])
                if o['_buffKey'] not in lst:
                    lst.append(o['_buffKey'])
            # (2026-10-21) a buff its nodes create on the owner (Nodes.CreateBuff `_buff`): its key → its own effect
            # (overrideEffectKey, else its template's effectKey) — 泥岩's shield layers, the springs' regenerated shields
            # (2026-11-26) a tile effect (Nodes.CreateTileEffect: the effect on the map position of the event's tile, no
            # source, `_holdIt` false = its own length) as the buff starts, or as a LIMITED buff its start creates ends
            # (`at`: that buff's lifeTime) — '제국의 갑옷' Appear's marker enemy_vtsk_skillRange_start creates
            # enemy_vtsk_skillRange (0.8 s), whose ON_BUFF_FINISH lays enemy_vtsk_skill_01_range_01 on the marked unit's tile
            if depth == 0 and ev == '0' and typ.endswith('+CreateTileEffect') and isinstance(o.get('_effectKey'), str) \
                    and o['_effectKey'].lower() in FX:
                if all(x['fx'] != o['_effectKey'] for x in out.get('tileFx', [])):
                    out.setdefault('tileFx', []).append({'fx': o['_effectKey'], 'at': 0})
            # (2026-11-26) a tile-binding global buff its nodes create (Nodes.CreateTileBindingGlobalBuff: one per key in the
            # battle, the tiles the ability's selector finds added to it): its prefab's `_tileEffect`, created on each tile as
            # it is added and held to the battle's end (TryAddBindingTiles → CreateEffect; AbstractBindingTileGlobalBuff.OnReset
            # finishes them) — '데몬의 칼날''s 【国度】 enemy_smgrd_buff_03_range
            # (2026-12-05) a projectile the buff's start sends to the tile an ability's selector picks (Nodes.EmitProjectile
            # with `_useAbilityTileSelector` + `_useTileAsTarget`: 盐坨子炮's cnnon_a[effect_manager] → projectile_cnnon_target_mark
            # on SelectNormalTarget's tile) — `tileShot` [{ proj, ability }]; render_entry reads a trap's as its `tileMark`
            if depth == 0 and ev == '0' and typ.endswith('+EmitProjectile') and o.get('_useAbilityTileSelector') and o.get('_useTileAsTarget') \
                    and isinstance(o.get('_projectileKey'), str) and o['_projectileKey'] in proj_keys:
                shot = {'proj': o['_projectileKey'], 'ability': str(o.get('_abilityName') or '')}
                if shot not in out.setdefault('tileShot', []):
                    out['tileShot'].append(shot)
            # (2026-12-16) what its ON_OWNER_KILLED (Buff.Event 3) creates on its owner itself (Nodes.CreateEffect, `_targetType`
            # BUFF_OWNER — not an effect on the units a node of the same event hands a buff to, nor one on its TARGET):
            # `killedFx`, read by render_entry into `buffEvent` { buff key: { '3': [...] } }. The list runs in order and stops
            # at a node that fails (ActionUtil.RunActions): 新手祭司学徒's enemy_mncrer_heal_water creates
            # enemy_mncrer_die_start after its EmitProjectile, which returns true even for a projectile with a null start point
            # (BattleController.CreateProjectile returns it; official client) — the sim names the moment (fx { id, buff, ev })
            if depth == 0 and ev == '3' and typ.endswith('+CreateEffect') and o.get('_targetType') == 'BUFF_OWNER' \
                    and isinstance(o.get('_effectKey'), str) and o['_effectKey'].lower() in FX:
                lst = out.setdefault('killedFx', [])
                if o['_effectKey'] not in lst:
                    lst.append(o['_effectKey'])
            gk = o.get('_globalBuffPrefabKey')
            if typ.endswith('+CreateTileBindingGlobalBuff') and isinstance(gk, str) and gk:
                fx = ((GB or {}).get(gk) or {}).get('tileEffect')
                if isinstance(fx, str) and fx.lower() in FX:
                    lst = out.setdefault('tileBind', {}).setdefault(gk, [])
                    if fx not in lst:
                        lst.append(fx)
            b = o.get('_buff')
            if depth == 0 and ev == '0' and typ.endswith('+CreateBuff') and isinstance(b, dict):
                sub = BT.get(b.get('templateKey') or '') or {}
                life = b.get('lifeTime') if b.get('lifeTimeType') in ('LIMITED', 1) else None
                for ev2, at in (('0', 0), ('1', life)):
                    for n in ((sub.get('eventToActions') or {}).get(ev2) or []) if at is not None else []:
                        fx = n.get('_effectKey') if isinstance(n, dict) else None
                        if str(n.get('$type') or '').endswith('+CreateTileEffect') and isinstance(fx, str) and fx.lower() in FX \
                                and all(x['fx'] != fx for x in out.get('tileFx', [])):
                            out.setdefault('tileFx', []).append({'fx': fx, 'at': round(float(at), 3)})
            if typ.endswith('+CreateBuff') and isinstance(b, dict) and b.get('buffKey'):
                eff = b.get('overrideEffectKey') or (BT.get(b.get('templateKey') or '') or {}).get('effectKey')
                if isinstance(eff, str) and eff and eff.lower() in FX:
                    lst = out.setdefault('derived', {}).setdefault(b['buffKey'], [])
                    if eff not in lst:
                        lst.append(eff)
            # (2026-11-26) a buff its nodes hand to other units — Nodes.CreateBuffToBlockee (the owner's blockees: 咸鳞汁推荐者's
            # wintun_m1_s1[real_damage]), CreateBuffUseAbilitySelector (the units an ability's selector picks: 水遁忍者's
            # ymgtop_m1_t[rotate_attack]): its own effect and its template's start effects, created on each unit it goes on —
            # `given` { buff key: [effects] }, bound by that key (the record's buffFx; the sim names the moment on that hit)
            if typ.endswith(('+CreateBuffToBlockee', '+CreateBuffUseAbilitySelector')) and isinstance(b, dict) and b.get('buffKey'):
                sub = template_info(b.get('templateKey'), BT, FX, proj_keys, depth + 1, set(seen), GB) or {}
                names = list(dict.fromkeys(n for n in [b.get('overrideEffectKey')] + list(sub.get('fx') or []) if isinstance(n, str) and n and n.lower() in FX))
                if names:
                    lst = out.setdefault('given', {}).setdefault(b['buffKey'], [])
                    lst += [n for n in names if n not in lst]
            # (2026-12-07) a buff a summon node puts on each enemy it summons (`_buffToEnemy`, unless `_addBuffToEnemy` is
            # false: SummonEnemiesFollowMyRoute …): its own effect is on each summoned unit, held with that buff — `given`, never
            # an effect of this buff's event. 蕴核饲育者's dsfull_tr_1[derived][n] ON_OWNER_KILLED hands the sea monster it breeds
            # dsfull_tr_1[speed_up] (enemy_dsfull_buff_03, for good); 枯朽萃聚使徒's enemy_wdarft[skill] each 枯朽之种
            # enemy_wdarft[summon_fx] (enemy_wdarft_skill_summon, 1 s). Until then the start's one was read as its owner's
            # effect and the other events' were dropped
            bt = o.get('_buffToEnemy')
            if isinstance(bt, dict) and bt.get('buffKey') and o.get('_addBuffToEnemy', True):
                sub = template_info(bt.get('templateKey'), BT, FX, proj_keys, depth + 1, set(seen), GB) or {}
                names = list(dict.fromkeys(n for n in [bt.get('overrideEffectKey')] + list(sub.get('fx') or []) if isinstance(n, str) and n and n.lower() in FX))
                if names:
                    lst = out.setdefault('given', {}).setdefault(bt['buffKey'], [])
                    lst += [n for n in names if n not in lst]
            for k, v in o.items():
                if k == '_buffToEnemy':
                    continue
                if isinstance(v, str) and v:
                    # (2026-12-07) a buff spec's (BuffData: a CreateBuff node's `_buff`) `overrideKey` names its override group,
                    # never an effect, though it may share an effect's name (神勇的帕拉杜利斯's enemy_mnctur_check_target_advance:
                    # common_V069_buff); past the start, its `overrideEffectKey` is the created buff's own effect, held with that
                    # buff (Entity.AddBuffEffect: `derived` / `given`), not one the event creates once (Nodes.CreateEffect).
                    # Until then a tick read them as its effects: 萨卡兹穿刺手's dlancer_t[trigger] (its speed layer's
                    # dlancer_buff_01_start), 狂暴凶豕兽's mhboar_t[trigger], 神勇的帕拉杜利斯's enemy_mnctur_check_target.
                    # So is one a nested template's start creates (depth > 0): it starts with that nested buff, but is held with
                    # its own buff, not created once by the event that creates the nested one — 残党乐团's siwtch_mode_enthu tick
                    # creates buff_enthu, whose start creates depressed_fxx (common_gloomyl_01); until then that read as a tick effect
                    if 'buffKey' in o and (k == 'overrideKey' or (k == 'overrideEffectKey' and (ev != '0' or depth > 0))):
                        continue
                    # (2026-11-10) a camera effect (Nodes.CreateCameraEffect / ActiveCameraEffect: 假想敌：鳍's
                    # screen_act3autochess_aceel_weather) — on the camera while the buff lasts, not on its owner: `camera`
                    # from ON_BUFF_START; the other events' nodes only switch it off (ActiveCameraEffect `_active` false)
                    if 'CameraEffect' in typ and v.lower() in FX:
                        if ev == '0':
                            add('camera', v)
                    elif v.lower() in FX:
                        # (2026-11-26) a tile effect (Nodes.CreateTileEffect) is on a tile, not on the buff's owner: only `tileFx`
                        if not typ.endswith('+CreateTileEffect'):
                            add('line' if 'LineEffect' in typ else 'fx', v, ev)
                    elif v in proj_keys:
                        add('projectiles', v)
                    elif v in BT and v != key:
                        sub = template_info(v, BT, FX, proj_keys, depth + 1, set(seen), GB)
                        # (2026-11-26) which nested template runs here: the template of a buff these nodes create (a `_buff`
                        # spec's templateKey; CreateBuffById's `_buffKey`); a template only named by another node
                        # (FinishBuffsById, AssignBuffBlackboard, a spec's buffKey naming some other template) is not created
                        # here, so its effects do not count for this event (a buff FinishBuffsById ends plays its own end, its
                        # own buffEnd) — only what is bound by a buff key (`derived` / `given` / `tileBind`, drawn as the sim
                        # names that buff) and its projectiles and kills. They used to: '갑주를 베는 검''s / '갑주를 부수는
                        # 해머''s acstmb_s_1[stun_back] ends by finishing special_stun, and that read special_stun's start
                        # effects (its held stun) as an effect of stun_back's end
                        bk = o.get('buffKey') if k == 'templateKey' else v if k == '_buffKey' and typ.endswith('+CreateBuffById') else None
                        for f, lst in (sub or {}).items():
                            # (2026-12-16) a nested template's height nodes run on the unit that buff goes on, at its
                            # own events: kept with `via` (its key) — build-data stops on them until they are read
                            if f == 'height':
                                for h in lst:
                                    h2 = dict(h, via=v) if 'via' not in h else h
                                    if h2 not in out.setdefault('height', []):
                                        out['height'].append(h2)
                                continue
                            if f == 'kills':
                                tgt = out.setdefault('kills', [])
                                tgt += [x for x in lst if x not in tgt]
                                continue
                            if f in ('derived', 'given', 'tileBind'):
                                for dk, dl in lst.items():
                                    tgt = out.setdefault(f, {}).setdefault(dk, [])
                                    tgt += [x for x in dl if x not in tgt]
                                continue
                            if f == 'projectiles' or (bk and f in ('fx', 'line', 'camera')):
                                for x in lst:
                                    add(f, x, ev)
                                continue
                            # (2026-11-26) a nested buff's other events run at its own moments, not at this buff's event of
                            # the same number (enemy_vtsk_skillRange's end is 0.8 s after its marker starts, 제트맨's
                            # balloon_s[trigger] ticks every 0.33 s): `subEvent` { the nested buff's key: { event: [effects] } },
                            # bound by that key (render_entry: its end → buffEnd)
                            if bk and f in ('onEvent', 'subEvent'):
                                for sk, evs in ({bk: lst} if f == 'onEvent' else lst).items():
                                    for e2, l2 in evs.items():
                                        tgt = out.setdefault('subEvent', {}).setdefault(sk, {}).setdefault(e2, [])
                                        tgt += [x for x in l2 if x not in tgt]
                else:
                    walk(v, ev)
        elif isinstance(o, list):
            for v in o:
                walk(v, ev)
    for ev, acts in (t.get('eventToActions') or {}).items():
        walk(acts, str(ev))
        # (2026-12-16) the nodes that move the HeightController's target (HEIGHT_NODES): `height` [{ ev, node, its fields,
        # `if` / `else` }] — tools/build-data.mjs enemyTileLiftOf reads them and stops on one it does not know
        for h in height_nodes(acts, str(ev)):
            if h not in out.setdefault('height', []):
                out['height'].append(h)
    # (2026-11-12) a blink (Nodes.BlinkNode in ON_BUFF_START): the effects its CreateEffect nodes make before it (where the
    # unit leaves) and after it (where it lands) — 聆风猎手's enemy_shkrbt_blink: enemy_shkrbt_skill_01_start, then _end
    acts0 = (t.get('eventToActions') or {}).get('0') or (t.get('eventToActions') or {}).get(0) or []
    if depth == 0 and isinstance(acts0, list) and any(str((n or {}).get('$type') or '').endswith('BlinkNode') for n in acts0):
        side = 'from'
        for n in acts0:
            typ = str((n or {}).get('$type') or '')
            if typ.endswith('BlinkNode'):
                side = 'to'
            elif typ.endswith('+CreateEffect') and isinstance(n.get('_effectKey'), str) and n['_effectKey'].lower() in FX:
                lst = out.setdefault('blink', {}).setdefault(side, [])
                if n['_effectKey'] not in lst:
                    lst.append(n['_effectKey'])
    return out or None


def proj_record(key, roots):
    if key not in roots:
        return None
    r = {'key': key}
    for _gp, d in roots[key]:
        for k, name in PROJ_FX:
            v = strs(d.get(k))
            if v:
                r.setdefault(name, [])
                r[name] += [x for x in v if x not in r[name]]
        if '_moveType' in d:
            r['move'] = enum(MOVES, d['_moveType'])
            for k in ('_speed', '_distance', '_fallingTime', '_fallingSpeed', '_delayToStart'):
                if d.get(k):
                    r[k[1:]] = round(d[k], 3)
        elif '_speed' in d and 'move' not in r:   # another mover (paracurve, a ray / link): its speed
            r['move'] = 'OTHER'
            r['speed'] = round(d['_speed'], 3)
            if d.get('_raiseHeight'):
                r['raise'] = round(d['_raiseHeight'], 3)
                # its `_noRaiseHeightThreshold`: within it of its target at launch the lob does not rise (render/fx/projectiles.js lobZ)
                if not isinstance(d.get('_noRaiseHeightThreshold'), (int, float)):
                    raise SystemExit(f'{key}: a ParacurveMovement without `_noRaiseHeightThreshold`')
                r['noRaise'] = round(d['_noRaiseHeightThreshold'], 3)
        if d.get('_linkDuration'):
            r['link'] = round(d['_linkDuration'], 3)
        # (2026-11-14) a HarpoonRenderer's `_spawnOnSource`: its `_mainEffect` is made on the shooter (BattleController
        # .CreateEffect on the source entity), not under the projectile's body — 节日爵士乐手's 狂欢式演奏 flame
        if '_mainEffect' in d and d.get('_spawnOnSource'):
            r['onSrc'] = 1
        # (2026-11-14) a HarpoonRenderer (its fields `_hookedStartPointType` …) beside another `_mainEffect` (a LaserProjectile's
        # body: 假想敌：铳's projectile_enemy_achunt_ray — body enemy_achunt_chain_end, line enemy_achunt_chain): `rope` = the
        # line it draws; `hook` = the shooter's MountPointType its line starts at every tick when `_hookStartPoint`
        # (HarpoonRenderer._TryHookStartPoint: the source's GetMountPoint(_hookedStartPointType))
        if '_hookedStartPointType' in d:
            if isinstance(d.get('_mainEffect'), str) and d['_mainEffect']:
                r['rope'] = d['_mainEffect']
            if d.get('_hookStartPoint'):
                r['hook'] = int(d['_hookedStartPointType'])
        # (2026-12-14) a BoxColliderLineEffectBehaviour (CN-only class: `_lineEffectKey` + `_heightOffset`): the line effect it
        # draws along the projectile's box — 冲击之械's projectile_enemy_acfnca, enemy_acfnca_line_01 (render/fxgame.js
        # eboxLineFx); `boxLineZ` its height offset when not 0
        if isinstance(d.get('_lineEffectKey'), str) and d['_lineEffectKey'] and '_heightOffset' in d:
            r['boxLine'] = d['_lineEffectKey']
            if d['_heightOffset']:
                r['boxLineZ'] = round(d['_heightOffset'], 3)
        if '_lifeTime' in d:
            r['lifeTime'] = round(d['_lifeTime'], 3)
        for k in ('_projectileKey', '_subProjectileKey', '_childProjectileKey'):
            if isinstance(d.get(k), str) and d[k]:
                r.setdefault('sub', []).append(d[k])
    # (2026-11-16) its reach effects made on the ground under it where it reached (`_forceReachTargetGround` /
    # `_followTargetGround`: render/fxgame.js shellLand)
    ground = reach_ground([d for _gp, d in roots[key]])
    if ground:
        r['ground'] = ground
    return r


def used_enemies():
    """Enemy ids that appear in the game (every season): data/waves.json (spawns, branches, overrides), data/bosses.json, the leader events'
    首领 (data/choices.json — 2026-10-21; until then their effects were left out), the random
    squads' template slots (data/enemies.json `templateSlot`), and the enemy-side tokens (device_keys)."""
    acc = set()

    def keys_in(o):
        if isinstance(o, dict):
            if isinstance(o.get('key'), str) and o['key'].startswith('enemy_'):
                acc.add(o['key'])
            for v in o.values():
                keys_in(v)
        elif isinstance(o, list):
            for v in o:
                keys_in(v)
        elif isinstance(o, str) and re.match(r'^enemy_\d+_\w+$', o):
            acc.add(o)
    for name in ('waves.json', 'bosses.json', 'factions.json', 'choices.json'):   # choices.json: the leader events' 首领
        for p in data_files(name):   # and each season's
            keys_in(json.loads(p.read_text(encoding='utf-8')))
    E = enemy_table()
    for eid, e in (E.items() if isinstance(E, dict) else []):
        if isinstance(e, dict) and e.get('templateSlot'):
            acc.add(eid)
        for s in (e.get('summons') or []) if isinstance(e, dict) else []:
            k = s.get('key') if isinstance(s, dict) else s
            if isinstance(k, str):
                acc.add(k)
    return acc | set(device_keys())


# ---- the render table ------------------------------------------------------------------------------------------------

def opt_of(em):
    o = {'s': em.get('start', 2), 'e': em.get('end', 3), 'o': em.get('oneshot', 1)}
    if em.get('delayIfFirstAttack'):
        o['d'] = em['delayIfFirstAttack']
    if em.get('onlyOnce'):
        o['once'] = 1
    return o


def uniq(lst):
    return list(dict.fromkeys(x for x in lst if x))


def emit_part(abilities, projs):
    """{cast, opt, hit, castTgt?, castTgtOpt?, aim?, dirs?, proj?, hitBuff?, attach?, tile?} of the abilities of one attack (or one skill)."""
    cast, opt, hit, aim, dirs, attach, hit_buff, lines, hopt, tile, tile_fx = [], {}, [], [], [], [], [], [], {}, [], []
    cast_tgt, ct_opt = [], {}
    buff_life = {}
    proj = None
    for a in abilities:
        for em in a.get('castEffects') or []:
            names = uniq(em['fx'])
            cast += names
            for n in names:
                opt.setdefault(n, opt_of(em))
            if em.get('slots') and len(set(x for x in em['slots'] if x)) > 1:
                dirs.append({'t': em['dir'], 's': em['slots'][:4] + [''] * (4 - len(em['slots'][:4]))})
        for k in ('hitEffects', 'inputTargetEffects', 'castTargetEffects'):
            for em in a.get(k) or []:
                # (2026-11-26, docs/rules/fx.md 「적 범위 공격의 경고 칸」) a CastTargetEffectOptions of ON_CAST_START goes on the
                # cast's targets as the cast starts (`castTgt`, timed by `castTgtOpt`: its end, loop), not on each unit its damage
                # hits — 鼠王's DriftSand mousek_skill_01_range_02, 自制投石机's lock-on; the operators' char_modes.py keeps the
                # same split (cast_target_timing)
                if k == 'castTargetEffects' and em.get('start', 2) == 2:
                    cast_tgt += em['fx']
                    for n in uniq(em['fx']):
                        ct_opt.setdefault(n, opt_of(em))
                else:
                    hit += em['fx']
                # `_onlyOnce`: the first hit of the cast only, held until its end event (子代's 摄食 trap_dstnta_attack_01_hit on
                # the held operator until ON_CAST_END 3)
                if em.get('onlyOnce'):
                    for n in em['fx']:
                        hopt.setdefault(n, {'e': em.get('end', 3), 'once': 1})
                if em.get('aim'):
                    aim += em['fx']
                if em.get('slots') and len(set(x for x in em['slots'] if x)) > 1:
                    dirs.append({'t': em['dir'], 's': em['slots'][:4] + [''] * (4 - len(em['slots'][:4]))})
        for em in a.get('attachEffects') or []:
            attach += em['fx']
        # 2026-11-11: a tile listener's (AttachListenerToTileAbility) `_effectSettings[].effectKey`: one effect on each tile it
        # casts on, held while the tile listener stays (`m_castedTileEffect`) — 假想敌：茧 (隐秘核心)'s 悲惨之雨 floor
        tile += [o['fx'] for o in a.get('otherFx') or [] if o.get('field') == '_effectSettings.effectKey']
        # 2026-11-12: an EffectBehaviour's `_effectsWhenStart` on the ability (盐坨子炮's EnemyCannon00D:
        # trap_cnnon_attack_start) — on the caster as its cast starts
        cast += [o['fx'] for o in a.get('otherFx') or [] if o.get('field') == '_effectsWhenStart' and o['fx'] not in cast]
        # a buff the attack / skill puts on its targets: its own effect (overrideEffectKey, else the template's effectKey) —
        # not the effects its nodes create later (a shield's break, a trap's end)
        for b in a.get('activeBuffs') or []:
            names = [n for n in strs(b.get('fx')) or ((b.get('template') or {}).get('key') or []) if n not in STATUS_HIT_DRAWN]
            hit_buff += names
            # 2026-10-11, official client — `Entity.AddBuffEffect` / `RemoveBuffEffect`: the buff's effect stays on its owner while the buff lasts, one per name (`BuffEffectHolder.refCounter`):
            # `hitBuffLife` { name: the buff's life } (LIMITED `lifeTime` s, IMMEDIATELY 0; none = no limit)
            for n in names:
                if 'life' in b:
                    buff_life.setdefault(n, b['life'])
            # 2026-10-10: its template's CreateLineEffect lines (from the buff's source to its owner, while the buff lasts —
            # the line prefab's LineEffectEmitterDynamic `_buffKeyForFinish`): { fx, life? (the buff's lifeTime) }
            for n in (b.get('template') or {}).get('line') or []:
                if all(x['fx'] != n for x in lines):
                    lines.append({'fx': n, **({'life': b['life']} if 'life' in b else {})})
            # (2026-11-26) its template's tile effects (template_info `tileFx`): on the tile of the unit it goes on, `at` s
            # after it starts
            for x in (b.get('template') or {}).get('tileFx') or []:
                if all(y['fx'] != x['fx'] for y in tile_fx):
                    tile_fx.append(x)
        # 2026-10-31: a talent's buff that fires a projectile (its blackboard `valueStr`: template projectile_on_killed —
        # 萨卡兹枯朽战士's PollutedDie projectile_enemy_nhpbr_polluted, the 源石虫 blasts) counts as the ability's own
        # projectile — its effects were left out of the table and of the extraction
        own = list(a.get('projectiles') or []) + [{'key': x['key'], 'mount': None} for x in a.get('otherProjectiles') or []
                                                   if x.get('field') == '_buffs.blackboard.valueStr']
        # (2026-12-16) … and one its talent buff's template emits by name (EmitProjectile `_projectileKey`, template_info
        # `projectiles`) when it has none of its own: 新手祭司学徒's Boom (enemy_mncrer_heal → projectile_enemy_mncrer_heal, its
        # `_effectsWhenHit` enemy_mncrer_die_hit_1 on each unit it heals — docs/rules/fx.md 「쓰러질 때 재능 이펙트」). The
        # root's talents only: a mode's talent buff (假想敌：鳍's Charge/StackPassive) or a general ability (盐坨子炮's
        # TargetEffectManager) re-emits a projectile its own attack or skill already binds
        if not own and a['path'].startswith('Talents/'):
            own = [{'key': k, 'mount': None} for b in a.get('buffs') or [] for k in (b.get('template') or {}).get('projectiles') or []]
        for p in own:
            if proj is None and p['key'] in projs:
                pr = projs[p['key']]
                proj = {'key': p['key'], 'mount': MOUNTS.index(p['mount']) if p['mount'] in MOUNTS else None}
                # (2026-11-11) `stop`: `_effectsWhenStop`, where it stops — 萨卡兹子裔轰击者's shell blows up there after lying
                # its `_delayTime` (projectile_enemy_dthrow's enemy_dthrow_attack_fire_explode)
                for f in ('trail', 'hit', 'reached', 'targetStart', 'start', 'tileStart', 'stop'):
                    if pr.get(f):
                        proj[f] = pr[f]
                for f in ('move', 'speed', 'raise', 'noRaise', 'link', 'fallingTime', 'onSrc', 'rope', 'hook', 'ground', 'boxLine', 'boxLineZ'):
                    if f in pr:
                        proj[f] = pr[f]
                # 2026-10-10: the sub-projectiles it places (`_subProjectileKey` …: 萨米的意志's 冰凌 projectile_enemy_smdeer leaves a
                # projectile_enemy_smdeer_2 on each tile it passes) with their own effects and life
                subs = []
                for sk in pr.get('sub') or []:
                    sp = projs.get(sk) or {}
                    rec = {'key': sk}
                    for f in ('trail', 'hit', 'reached', 'targetStart', 'start'):
                        if sp.get(f):
                            rec[f] = sp[f]
                    if sp.get('lifeTime'):
                        rec['life'] = sp['lifeTime']
                    if all(x['key'] != sk for x in subs):
                        subs.append(rec)
                if subs:
                    proj['sub'] = subs
    part = {'cast': uniq(cast), 'opt': opt, 'hit': uniq(hit)}
    if cast_tgt:
        part['castTgt'] = uniq(cast_tgt)
        part['castTgtOpt'] = ct_opt
    if aim:
        part['aim'] = uniq(aim)
    if hopt:
        part['hopt'] = hopt
    if dirs:
        part['dirs'] = dirs
    if attach:
        part['attach'] = uniq(attach)
    if tile:
        part['tile'] = uniq(tile)
    if hit_buff:
        part['hitBuff'] = uniq(hit_buff)
        life = {n: buff_life[n] for n in part['hitBuff'] if n in buff_life}
        if life:
            part['hitBuffLife'] = life
    if lines:
        part['line'] = lines
    if tile_fx:
        part['tileFx'] = tile_fx
    if proj:
        part['proj'] = proj
    return part


def emit_pick(part, abilities, never):
    """(2026-11-26, docs/rules/fx.md 「능력 묶음의 자식·COMBAT 상태 공격」) `pick` of a part whose selectable group's children
    (enemy_record `pick`, the ones this mode casts) differ: [{ side, keys?, cast, castTgt }] in config order — the cast /
    cast-target (ON_CAST_START) effects only that child has, which leave the part's own `cast` / `castTgt` (their timings stay
    in `opt` / `castTgtOpt`). The renderer plays the first child whose selector takes the attack's target."""
    for a in abilities:
        kids = [k for k in a.get('pick') or [] if k.get('path') not in never]
        if len(kids) < 2:
            continue
        sets = [(uniq(x for em in k.get('castEffects') or [] for x in em['fx']),
                 uniq(x for em in k.get('castTargetEffects') or [] if em.get('start', 2) == 2 for x in em['fx'])) for k in kids]
        if len({(tuple(sorted(c)), tuple(sorted(t))) for c, t in sets}) < 2:
            continue
        every_c = set.intersection(*[set(c) for c, _ in sets])
        every_t = set.intersection(*[set(t) for _, t in sets])
        own_c = {n for c, _ in sets for n in c} - every_c
        own_t = {n for _, t in sets for n in t} - every_t
        part['pick'] = [{**{kk: v for kk, v in (k.get('sel') or {'side': 0}).items()},
                         'cast': [n for n in c if n in own_c], 'castTgt': [n for n in t if n in own_t]} for k, (c, t) in zip(kids, sets)]
        part['cast'] = [n for n in part['cast'] if n not in own_c]
        if part.get('castTgt'):
            part['castTgt'] = [n for n in part['castTgt'] if n not in own_t]
            if not part['castTgt']:
                del part['castTgt']
        break
    return part


def names_of_part(p):
    out = list(p.get('cast', [])) + list(p.get('hit', [])) + list(p.get('castTgt', [])) + list(p.get('attach', [])) + list(p.get('hitBuff', []))
    out += [x for k in p.get('pick', []) for x in k.get('cast', []) + k.get('castTgt', [])]
    out += list(p.get('tile', []))
    out += [x['fx'] for x in p.get('line', []) + p.get('tileFx', [])]
    pr = p.get('proj') or {}
    for f in ('trail', 'hit', 'reached', 'targetStart', 'start', 'tileStart', 'stop'):
        out += pr.get(f, [])
    if pr.get('boxLine'):
        out.append(pr['boxLine'])
    out += p.get('summon', []) + p.get('dying', []) + p.get('ready', [])
    out += [x for side in ('from', 'to') for x in (p.get('blink') or {}).get(side, [])]
    for sp in pr.get('sub', []):
        for f in ('trail', 'hit', 'reached', 'targetStart', 'start'):
            out += sp.get(f, [])
    for d in p.get('dirs', []):
        out += [x for x in d['s'] if x]
    return out


def skill_keys(path):
    """The names an enemy skill / talent ability is looked up by (lower case): the GameObject name under Skills / Skill /
    Talents / CommonAbilities (enemies.json skills[].prefabKey: `boomb` ↔ `Skills/Boomb`), its sub-path, the parent's name."""
    parts = path.split('/')
    for i, p in enumerate(parts):
        if p in ('Skills', 'Skill', 'Talents', 'Talent', 'CommonAbilities', 'CommonAbility', 'GeneralAbilities'):
            rest = parts[i + 1:]
            if not rest:
                return []
            keys = ['/'.join(rest).lower(), rest[-1].lower(), rest[0].lower()]
            return list(dict.fromkeys(keys))
    # a token mode's own ability beside its attack (子代's Modes/Default/Body/Grow — cast by its talent buff's end, its
    # clip Start_02): by its name
    if len(parts) >= 4 and parts[0] == 'Modes' and parts[2] == 'Body' and parts[3] not in ('Combat', 'Attack', 'Passive'):
        rest = parts[3:]
        return list(dict.fromkeys(['/'.join(rest).lower(), rest[-1].lower(), rest[0].lower()]))
    return []


def render_entry(r, projs):
    """enemy-bindings record → the render table entry."""
    # a selectable group's child this mode never casts (mark_never) draws nothing
    never = {a['path'] for a in r['abilities'] if a.get('never')}
    r = dict(r, abilities=[a for a in r['abilities'] if not a.get('never')])
    modes = []
    for m in r['modes']:
        ab = [a for a in r['abilities'] if a.get('mode') == m['i']]
        rel = lambda a, m=m: a['path'][len(m['path']) + 1:] if a['path'].startswith(m['path'] + '/') else a['path']  # noqa: E731
        melee = [a for a in ab if re.match(r'^(Body/)?Combat(/|$)', rel(a))]
        ranged = [a for a in ab if re.match(r'^(Body/)?Attack(/|$)', rel(a))]
        e = {'name': m['name'], 'anim': uniq(a.get('anim') for a in melee + ranged)}
        if melee:
            e['melee'] = emit_pick(emit_part(melee, projs), melee, never)
        if ranged:
            e['ranged'] = emit_pick(emit_part(ranged, projs), ranged, never)
        for k in ('overrideStartEffect', 'overrideDeadEffect'):
            if m.get(k):
                e['start' if k == 'overrideStartEffect' else 'dead'] = m[k]
        att = uniq(x for a in ab if not re.match(r'^(Body/)?(Combat|Attack)(/|$)', rel(a)) and not skill_keys(a['path'])
                   for em in a.get('attachEffects') or [] for x in em['fx'])
        if att:
            e['attach'] = att
        modes.append(e)
    out = {'modes': modes}
    for k in ('startEffect', 'deadEffect'):
        if r.get(k):
            out['start' if k == 'startEffect' else 'dead'] = r[k]
    # 2026-10-10, official client — `Enemy.get_deadEffect` (played by `DeadState._PlayAnimation`): the
    # current mode's `_overrideDeadEffect`, else the root's `_deadEffect`, else common_enemy_die_01; an enemy-side token is a
    # Character — `Character.get_deadEffect`'s default common_char_die_01 — unless it is a `Trap` (`Trap.get_deadEffect`
    # in the 2026-10-14 client returns the field as it is: '' = no dead effect; 子代) (docs/rules/fx.md 「보스 토큰·장비 이펙트」)
    out.setdefault('dead', '' if r.get('trap') else 'common_char_die_01' if r.get('token') else 'common_enemy_die_01')
    skills = {}
    groups = defaultdict(list)
    for a in r['abilities']:
        for k in skill_keys(a['path']):
            groups[k].append(a)
    # (2026-11-14) an ability of the same name in several modes (Modes/<m>/Body/Skills/<k>: '斩胄之剑' / '破胄之锤''s BornAnim
    # Skills/2 — Default: clip Born + enemy_acstma_revive, Back_End: clip Back_End + enemy_acstma_back_end): the first mode's
    # (with the mode-less ones) stays `skills[k]`, another mode's goes to that mode's own `skills[k]` when it differs from it
    # (render/fxgame.js eskillPart reads the mode now first). Until then the modes' effects were merged into one part.
    split = []
    for k, lst in list(groups.items()):
        ms = sorted({a['mode'] for a in lst if a.get('mode') is not None})
        if len(ms) < 2:
            continue
        groups[k] = [a for a in lst if a.get('mode') in (None, ms[0])]
        split += [(m, k, [a for a in lst if a.get('mode') == m]) for m in ms[1:]]
    for m, k, lst in split:
        groups[(m, k)] = lst
    for gk, lst in groups.items():
        m, k = gk if isinstance(gk, tuple) else (None, gk)
        part = emit_part(lst, projs)
        buffs = uniq(x for a in lst for b in (a.get('buffs') or []) + (a.get('passiveBuffs') or [])
                     for x in (strs(b.get('fx')) or ((b.get('template') or {}).get('key') or [])))
        if buffs:
            part['buff'] = buffs
        # (2026-11-11) a split on death (buff template deathrattle_sum[walk_only]: ON_OWNER_KILLED SummonEnemiesFollowMyRoute,
        # then CreateEffect on the BUFF_OWNER and EmitProjectile from it, GROUND, to each unit summoned — their keys the buff's
        # blackboard valueStr): `summon` = that effect on the one that fell (its projectile is the part's `proj`)
        dr = uniq(o['fx'] for a in lst if any(str(b.get('tmpl') or '').startswith('deathrattle_sum') for b in a.get('buffs') or [])
                  for o in a.get('otherFx') or [] if o.get('field') == '_buffs.blackboard.valueStr')
        if dr:
            part['summon'] = dr
        # (2026-11-12) the blink its buff makes (template `blink`: where it leaves / where it lands — 聆风猎手's Blink), and the
        # effects a buff it holds creates as its owner's HP would reach zero (Buff.Event 27 ON_BEFORE_TRY_SET_HP_ZERO:
        # 暴走食人花 killed while digesting, enemy_trwlpl_s → enemy_trwlpl_end-vomit_01) — `dying`
        for a in lst:
            for kk in ('activeBuffs', 'buffs'):
                for b in a.get(kk) or []:
                    bl = (b.get('template') or {}).get('blink') or {}
                    for side in ('from', 'to'):
                        if bl.get(side):
                            tgt = part.setdefault('blink', {}).setdefault(side, [])
                            tgt += [x for x in bl[side] if x not in tgt]
        dying = uniq(x for a in lst for b in a.get('buffs') or [] for x in ((b.get('template') or {}).get('onEvent') or {}).get('27', []))
        if dying:
            part['dying'] = dying
        # (2026-11-12) its ready effect (ReadyEnemySkillEffect): `ready`, `readyEarly` 1 when it goes at the cast's start
        rd = next((a['readyFx'] for a in lst if a.get('readyFx')), None)
        if rd:
            part['ready'] = [rd['fx']]
            if rd['early']:
                part['readyEarly'] = 1
        if any(part.get(f) for f in ('cast', 'hit', 'attach', 'hitBuff', 'buff', 'proj', 'line', 'tile', 'summon', 'blink', 'ready')):
            part['anim'] = next((a['anim'] for a in lst if a.get('anim')), None)
            if part['anim'] is None:
                del part['anim']
            if m is None:
                skills[k] = part
            elif part != skills.get(k):   # (the main parts come first: groups keeps insertion order)
                modes[m].setdefault('skills', {})[k] = part
    if skills:
        out['skills'] = skills
    # (2026-11-11) a passive buff of template born_effect (CreateEffect on its owner as it starts, the key its blackboard
    # valueStr — 变异沙地兽's children 腐化的原生质 / 畸变恶性瘤): `born` = played as it is born, beside the root's _startEffect
    born = uniq(o['fx'] for a in r['abilities'] if any(b.get('tmpl') == 'born_effect' for b in a.get('buffs') or [])
                for o in a.get('otherFx') or [] if o.get('field') == '_buffs.blackboard.valueStr')
    if born:
        out['born'] = born
    # (2026-11-26) the tile-binding global buffs its buffs create (template_info `tileBind`): { global buff prefab: [its
    # `_tileEffect`] } — on each tile the sim adds to that global buff (fx 'tileBind'), held to the battle's end
    tb = {}
    for a in r['abilities']:
        for kk in BUFF_KEYS + ('_uniqueBuffs',):
            for b in a.get(kk.strip('_')) or []:
                for gk, lst in ((b.get('template') or {}).get('tileBind') or {}).items():
                    tgt = tb.setdefault(gk, [])
                    tgt += [x for x in lst if x not in tgt]
    if tb:
        out['tileBind'] = tb
    # an enemy's own buff held while the ability that holds it is attached (2026-10-21, client classes — BUFF_CLASSES): the
    # passive buffs of a PassiveBuffAbility that last (INFINITY, no node of their own that finishes them) — outside the modes
    # for its whole life (`aura`; a talent / common ability, the root's `_commonAbilities` wherever they sit: 黄金回响's
    # Others/Direction/commonAbility trap_vtlntw_buff_01 and _02, two buffs of one key — BuffData.OverrideType DEFAULT keeps
    # both: `Buff.OverrideGroup._DoAddInternal` queues every one, 2026-10-14 client), inside a mode while that
    # mode is on (`modes[i].aura`). Until 2026-10-21 any talent / common ability's buff of template 'empty' was taken: a
    # rebirth's 无敌 (common_invincible_01), a half-HP rage (skulsr_buff_01_start), the buffs an aura puts on operators showed
    # from the birth. The statuses render/fxstatus.js draws are left to it.
    killed = {k for a in r['abilities'] for kk in BUFF_KEYS for b in a.get(kk.strip('_')) or []
              for k in (b.get('template') or {}).get('kills') or []}

    def held(b):
        return (b.get('by') in ('passive', 'auraSelf') and 'life' not in b and not b.get('limited')
                and not (b.get('template') or {}).get('ends') and b.get('key') not in killed)
    own = lambda b: strs(b.get('fx')) or ((b.get('template') or {}).get('key') or [])  # noqa: E731
    # attached with its holder: an ability straight under a container (Talents/X, CommonAbilities/X, a mode's
    # Body/GeneralAbilities/X …), not one nested under another ability that attaches it when it runs (扎罗's
    # CommonAbilities/FearAura/Aura under an ActiveAbilityWrapper: only while 【远古威慑】 is on)
    def direct(a):
        rest = re.sub(r'^Modes/[^/]+/(Body/)?', '', a['path'])
        return bool(a.get('common')) or rest.count('/') <= 1

    # (2026-11-12) an AuraAbility in a talent's plain folder — no ability above it (假想敌：影役's Talents/Aura holds its
    # Invisible and its Aura side by side) — is attached with the talent: its own `_effects` are held like a direct one's
    # (CommonAbilities/… wrappers, 扎罗's FearAura, stay nested: the wrapper attaches them while it runs)
    ab_paths = {a['path'] for a in r['abilities']}

    # (a mode's too: 神勇的帕拉杜利斯's Modes/Run/Body/Talents/CollideChar/Aura, whose `_passiveBuffs` enemy_mnctur_run_fx holds
    # enemy_mnctur_move_1 on it for the Run mode)
    def talent_aura(a):
        parts = a['path'].split('/')
        rest = re.sub(r'^Modes/[^/]+/(Body/)?', '', a['path']).split('/')
        aura_like = bool(a.get('auraFx')) or any(b.get('by') in ('aura', 'globalAura') for b in a.get('buffs') or [])
        return (aura_like and rest[0] in ('Talents', 'Talent') and len(rest) > 2
                and not any('/'.join(parts[:i]) in ab_paths for i in range(2, len(parts))))

    def held_of(lst):
        lst = [a for a in lst if direct(a) or talent_aura(a)]
        return uniq([x for a in lst for b in (a.get('buffs') or []) + (a.get('passiveBuffs') or []) if held(b)
                     for x in own(b) if x not in STATUS_DRAWN] + [x for a in lst for x in a.get('auraFx', [])])
    aura = held_of([a for a in r['abilities'] if a.get('mode') is None])
    for m, e in zip(r['modes'], modes):
        ma = held_of([a for a in r['abilities'] if a.get('mode') == m['i']])
        if ma and len(modes) == 1:
            aura += ma         # the only mode: on for the enemy's whole life
        elif ma:
            e['aura'] = ma     # [추정 for the render: not drawn — the attack clip does not tell these modes apart; the sim's
            #                    status that stands for the buff names it through `buffFx`]
    ab_aura = [a for a in r['abilities'] if a.get('common') or re.match(r'^(Talents?|CommonAbilit(y|ies))/', a['path'])]
    # a talent buff whose end casts one of its abilities (its template's ON_BUFF_FINISH TriggerAbility): its effect is held
    # until that ability starts — `auraEnd` { effect: ability key } (子代's tentac_grow: trap_dstnta_idle_01_start until Grow)
    aura_end = {}
    for a in ab_aura:
        for b in a.get('buffs') or []:
            fin = (b.get('template') or {}).get('finish')
            if fin and b.get('fx') and b['fx'] not in STATUS_DRAWN:
                aura.append(b['fx'])
                aura_end.setdefault(b['fx'], fin.lower())
    aura = uniq(aura)
    if aura:
        out['aura'] = aura
    if aura_end:
        out['auraEnd'] = aura_end
    # (2026-11-10) the camera effects of its held talent buffs' ON_BUFF_START (template `camera`): on the camera while one such
    # enemy lives — the client counts them on a global blackboard (假想敌：鳍's aceel[thurder-trigger] and aceel[vfx-counter]:
    # created at the first, switched off as the last one's buff finishes; render/fxgame.js stepCameraFx)
    camera = uniq(x for a in ab_aura   # (Talents/Weather/PassiveTrigger: a talent's part, attached with it)
                  for b in (a.get('buffs') or []) + (a.get('passiveBuffs') or []) if held(b)
                  for x in (b.get('template') or {}).get('camera') or [])
    if camera:
        out['camera'] = camera
    # (2026-10-23) an AuraAbility's own `_effects` under another ability (扎罗's CommonAbilities/FearAura/Aura: its range,
    # on while 【远古威慑】 runs): held by the sim's status that stands for that ability (render/fxstatus.js KEY_FX)
    nested = uniq(x for a in r['abilities'] if not direct(a) and not talent_aura(a) for x in a.get('auraFx', []) if x not in STATUS_DRAWN)
    if nested:
        out['auraNested'] = nested
    # (2026-10-21) every other buff of its own with an effect, by the client's buff key: the sim's status that stands for that
    # buff names it (`fxTag`, render/fxstatus.js enemy buffs) — a rebirth's 无敌, a shield's layers, a toggled rage
    held_names = set(aura)
    buff_fx, inv, stealth = {}, [], []
    # a key used in several modes (杰斯顿's jakill_enhance: 狱警 and 杀手) is told apart by the mode: `<key>#<mode index>`
    modes_of = defaultdict(set)
    for a in r['abilities']:
        for kk in ('buffs', 'activeBuffs', 'passiveBuffs', 'uniqueBuffs'):
            for b in a.get(kk) or []:
                if b.get('key') and own(b):
                    modes_of[b['key']].add(a.get('mode'))
    for a in r['abilities']:
        for kk in ('buffs', 'activeBuffs', 'passiveBuffs', 'uniqueBuffs'):
            for b in a.get(kk) or []:
                names = [x for x in own(b) if x not in STATUS_DRAWN]
                if names and b.get('key') and not (held(b) and set(names) <= held_names):
                    key = f"{b['key']}#{a['mode']}" if len(modes_of[b['key']]) > 1 and a.get('mode') is not None else b['key']
                    lst = buff_fx.setdefault(key, [])
                    lst += [x for x in names if x not in lst]
                    # its own 无敌 / 隐匿 (the sim's rebirth 无敌 `…:inv` and its stealth flag draw these): on itself only
                    if kk == 'buffs' and b.get('by') not in ('aura', 'globalAura'):
                        if 'INVINCIBLE' in (b.get('flags') or []):
                            inv += [x for x in names if x not in inv]
                        if 'INVISIBLE' in (b.get('flags') or []):
                            stealth += [x for x in names if x not in stealth]
    # (2026-11-12) an aura's buff with no effect of its own whose template creates effects (CreateEffect, template `fx`) on the
    # unit it reaches — 神勇的帕拉杜利斯's enemy_mnctur_collide_char: enemy_mnctur_rush_hit on the operator it runs into. Bound
    # by the buff key like an effect of its own; the sim names the moment on that hit (damage.js hitFx 'buff:<key>')
    for a in r['abilities']:
        for b in a.get('buffs') or []:
            names = [x for x in strs((b.get('template') or {}).get('fx')) if x not in STATUS_DRAWN]
            if b.get('by') in ('aura', 'globalAura') and b.get('key') and not own(b) and names:
                lst = buff_fx.setdefault(b['key'], [])
                lst += [x for x in names if x not in lst]
    # the buffs its buffs' nodes create on it (template `derived`), and what a buff's end creates (ON_BUFF_FINISH 1: played
    # once as the sim's status ends — `buffEnd`)
    buff_end = {}
    for a in r['abilities']:
        for kk in ('buffs', 'activeBuffs', 'passiveBuffs'):
            for b in a.get(kk) or []:
                t = b.get('template') or {}
                for dk, dl in (t.get('derived') or {}).items():
                    lst = buff_fx.setdefault(dk, [])
                    lst += [x for x in dl if x not in STATUS_DRAWN and x not in lst]
                fin = [x for x in (t.get('onEvent') or {}).get('1', []) if x not in STATUS_DRAWN]
                if fin and b.get('key') in buff_fx:
                    lst = buff_end.setdefault(b['key'], [])
                    lst += [x for x in fin if x not in lst]
    # (2026-11-26) the end of a buff its buffs' nodes create (template `subEvent`): by that buff's own key, as for its effect
    for a in r['abilities']:
        for kk in ('buffs', 'activeBuffs', 'passiveBuffs'):
            for b in a.get(kk) or []:
                for sk, evs in ((b.get('template') or {}).get('subEvent') or {}).items():
                    fin = [x for x in evs.get('1', []) if x not in STATUS_DRAWN]
                    if fin and sk in buff_fx:
                        lst = buff_end.setdefault(sk, [])
                        lst += [x for x in fin if x not in lst]
    # (2026-11-10) what a buff's ON_OWNER_BLOCKEE_CHANGED (Buff.Event 37) creates on its owner once — 假想敌：鳍's aceel[shield]:
    # CheckBlocked → enemy_aceel_skill_01_shield_end as it is blocked (`buffBlocked`; render/fxgame.js acBossFx); not the
    # effects of the buffs those nodes create (theirs are `buffFx`, held with the sim's status)
    held_fx = {x for lst in buff_fx.values() for x in lst}
    buff_blocked = {}
    for a in r['abilities']:
        for kk in ('buffs', 'activeBuffs', 'passiveBuffs'):
            for b in a.get(kk) or []:
                ev = [x for x in ((b.get('template') or {}).get('onEvent') or {}).get('37', []) if x not in STATUS_DRAWN and x not in held_fx]
                if ev and b.get('key'):
                    lst = buff_blocked.setdefault(b['key'], [])
                    lst += [x for x in ev if x not in lst]
    # (2026-11-26) the buffs its buffs' nodes hand to other units (template `given`): their effects, once on each unit they go
    # on — the sim names that moment on its damage ('buff:<key>', damage.js hitFx): 咸鳞汁推荐者's BlockedBoom on its blocker,
    # 水遁忍者's spin on each unit it hits
    for a in r['abilities']:
        for kk in ('buffs', 'activeBuffs', 'passiveBuffs'):
            for b in a.get(kk) or []:
                for gk, gl in ((b.get('template') or {}).get('given') or {}).items():
                    lst = buff_fx.setdefault(gk, [])
                    lst += [x for x in gl if x not in STATUS_DRAWN and x not in lst]
    # (2026-12-07) what its own passive buff's ON_BUFF_ENABLE / ON_BUFF_DISABLE (Buff.Event 24 / 25) creates on its owner once
    # — 吉兆飞鳞's parrot_fly (template parrot_a[fly]): enemy_parrot_takeoff as it floats again, enemy_parrot_land as a stun
    # grounds it (`buffEnable` / `buffDisable` by the buff key; the sim names the moment: fx 'phase' { buff, on },
    # render/fxgame.js ebuffSwitch)
    switched = {'24': {}, '25': {}}
    for a in r['abilities']:
        for b in a.get('buffs') or []:
            for ev, tbl in switched.items():
                names = [x for x in ((b.get('template') or {}).get('onEvent') or {}).get(ev, []) if x not in STATUS_DRAWN]
                if names and b.get('key') and b.get('by') == 'passive':
                    lst = tbl.setdefault(b['key'], [])
                    lst += [x for x in names if x not in lst]
    if buff_fx:
        out['buffFx'] = buff_fx
    if buff_blocked:
        out['buffBlocked'] = buff_blocked
    # (2026-12-07) the other events of a buff its buffs' nodes create (template `subEvent`, the end of one with an effect of its
    # own aside — that is `buffEnd`): what each creates on its owner once, by that buff's key and the event (`buffEvent`
    # { buff key: { Buff.Event: [effects] } }; the sim names the moment: an fx { id, buff, ev }, render/fxgame.js
    # ebuffSwitch) — 喷气人's balloon_s[trigger] tick (2) that lifts it, enemy_balloon_take_off_01_start_*, and its
    # balloon_s[fly] end (1), enemy_balloon_land_01_start_*
    buff_event = {}
    for a in r['abilities']:
        for kk in ('buffs', 'activeBuffs', 'passiveBuffs'):
            for b in a.get(kk) or []:
                for sk, evs in ((b.get('template') or {}).get('subEvent') or {}).items():
                    for ev, lst0 in evs.items():
                        names = [x for x in lst0 if x not in STATUS_DRAWN]
                        if names and not (ev == '1' and sk in buff_fx):
                            lst = buff_event.setdefault(sk, {}).setdefault(ev, [])
                            lst += [x for x in names if x not in lst]
    # (2026-12-16) and what a buff it holds creates on it as it is killed (template `killedFx`, ON_OWNER_KILLED) — by that
    # buff's own key under '3': 新手祭司学徒's enemy_mncrer_heal_water → enemy_mncrer_die_start, 远眺's enemy_hummbd_t →
    # enemy_hummbd_die_02 (render/fxgame.js ebuffSwitch, played where it falls: not held by it)
    for a in r['abilities']:
        for kk in ('buffs', 'activeBuffs', 'passiveBuffs'):
            for b in a.get(kk) or []:
                names = [x for x in (b.get('template') or {}).get('killedFx') or [] if x not in STATUS_DRAWN]
                if names and b.get('key'):
                    lst = buff_event.setdefault(b['key'], {}).setdefault('3', [])
                    lst += [x for x in names if x not in lst]
    if buff_event:
        out['buffEvent'] = buff_event
    if switched['24']:
        out['buffEnable'] = switched['24']
    if switched['25']:
        out['buffDisable'] = switched['25']
    # (2026-10-23) the IMMEDIATELY ones (life 0): the buff ends as it starts, so its effect is finished at once and goes its
    # `_delayToFinish` later — “碎铳之簧”'s achunt_dog_silence as its MoveToHunter mode comes on (`buffOnce`: their buffFx keys)
    once = [k for a in r['abilities'] for kk in ('buffs', 'activeBuffs', 'passiveBuffs') for b in a.get(kk) or []
            if b.get('life') == 0 for k in (b.get('key'), f"{b.get('key')}#{a.get('mode')}") if k in buff_fx]
    if once:
        out['buffOnce'] = uniq(once)
    if buff_end:
        out['buffEnd'] = buff_end
    if inv:
        out['inv'] = inv
    if stealth and stealth != ['common_invisible']:
        out['stealth'] = stealth
    # what a talent hands to the operators (a `…[char]` buff — the client's naming of a buff for characters): its template's
    # effects, held on the operator (render/fxstatus.js KEY_FX: 阿利斯泰尔's pieces — enemy_vtswd_buff_01 …) [추정: by the name]
    handed = uniq(x for a in r['abilities'] if re.match(r'^Talents?/', a['path'])
                  for b in a.get('buffs') or [] if str(b.get('key') or '').endswith('[char]')
                  for x in (b.get('template') or {}).get('fx') or [])
    if handed:
        out['handed'] = handed
    # 2026-11-12: a DurbusAbility's `_passengerEffects` (盐坨子炮's Eat: trap_cnnon_buff) — the carrier holding n passengers
    # shows the n-th, none with none (`DurbusAbility._UpdatePassengerEffect`, official client)
    pax = [o['fx'] for a in r['abilities'] for o in a.get('otherFx') or [] if o.get('field') == '_passengerEffects']
    if pax:
        out['passenger'] = pax
    # 2026-12-05: a trap has no dead effect of its own (`Trap.get_deadEffect` above); what shows as it breaks is a passive
    # buff's ON_OWNER_FINISH (Buff.Event 4) CreateEffect on its owner — 盐坨子炮's trap_cnnon_a[death_effect]:
    # trap_cnnon_destroyed (`ownerEnd`; render/fxgame.js cannonFx `dead`). Traps only: the one kind it was read on
    if r.get('trap'):
        end = uniq(x for a in r['abilities'] for b in a.get('buffs') or [] if b.get('by') == 'passive'
                   for x in ((b.get('template') or {}).get('onEvent') or {}).get('4', []) if x not in STATUS_DRAWN)
        if end:
            out['ownerEnd'] = end
    # 2026-12-05: the mark a trap keeps on the tile it shoots at — a passive buff whose start sends a projectile to the tile
    # an ability's selector picks (template_info `tileShot`), the projectile staying there with its `_effectsWhenReached`
    # until its source stops it (`_managedBySource`, `_clearReachedEffectWhenStop`): 盐坨子炮's cnnon_a[effect_manager] →
    # projectile_cnnon_target_mark (speed 1000, `_delayAfterReached` 10000 s) → trap_cnnon_lockon on SelectNormalTarget's
    # tile (`tileMark` { ability, fx }; render/fxgame.js stepCannons). Traps only: the one kind it was read on
    if r.get('trap'):
        for a in r['abilities']:
            for b in a.get('buffs') or []:
                for shot in ((b.get('template') or {}).get('tileShot') or []) if b.get('by') == 'passive' else []:
                    pr = projs.get(shot['proj']) or {}
                    fx = [x for x in pr.get('reached') or [] if x not in STATUS_DRAWN]
                    if fx and 'tileMark' not in out:
                        out['tileMark'] = {'ability': shot['ability'].lower(), 'fx': fx}
    # (2026-10-23) its rebirths' effects (RebornTalent `_effects`, enemy_record `rebornFx`): [{ mode: the mode holding the
    # talent (absent: outside the modes), fx, clear: finished as the rebirth ends, to: the mode it reborns into }]
    reborn = [dict({'fx': a['rebornFx']['fx'], 'clear': a['rebornFx']['clear'], 'to': a['rebornFx']['mode']},
                   **({'mode': a['mode']} if a.get('mode') is not None else {}))
              for a in r['abilities'] if a.get('rebornFx')]
    if reborn:
        out['reborn'] = reborn
    # (2026-10-31) the abilities that handle a rebirth (enemy_record `rebornHandle`, render/fxgame.js erebornAbility):
    # [{ mode: the talent's mode (absent: outside the modes), to, finish?, cast, opt, dirs?, buffs: [{ fx, ev, once? }] }] —
    # the ability on the talent's own GameObject, else the one named `…[<_abilityName>]` (巨大的丑东西's
    # CommonAbility/bomb[reborning] for 「Reborning」), as the enemies of this mode pair them; its BuffToOwner buffs' effects
    # with their event, `once` for an IMMEDIATELY buff
    handles = []
    for a in r['abilities']:
        h = a.get('rebornHandle')
        if not h:
            continue
        nm = h['name'].lower()
        own_ab = a.get('castEffects') or any('ev' in b for b in a.get('buffs') or [])
        lst = [a] if own_ab else [x for x in r['abilities'] if x['path'].split('/')[-1].lower().endswith(f'[{nm}]')]
        if not lst:
            print(f'  {r.get("prefab", "?")}: rebirth ability {h["name"]!r} not found', file=sys.stderr)
            continue
        part = emit_part(lst, projs)
        e = {'to': h['to'], 'cast': part['cast'], 'opt': part['opt']}
        if part.get('dirs'):
            e['dirs'] = part['dirs']
        if h['finish']:
            e['finish'] = 1
        e['buffs'] = [dict({'fx': n, 'ev': b['ev']}, **({'once': 1} if b.get('life') == 0 else {}))
                      for x in lst for b in x.get('buffs') or [] if 'ev' in b for n in strs(b.get('fx'))]
        if a.get('mode') is not None:
            e['mode'] = a['mode']
        if e['cast'] or e['buffs']:
            handles.append(e)
    if handles:
        out['rebornAbility'] = handles
    if r.get('points'):
        out['points'] = r['points']
    return out


def entry_names(e):
    out = [e.get('start'), e.get('dead')] + list(e.get('aura', [])) + list(e.get('handed', [])) + list(e.get('auraNested', []))
    out += list(e.get('camera', [])) + list(e.get('born', [])) + list(e.get('passenger', [])) + list(e.get('ownerEnd', []))
    out += [x for lst in (e.get('tileBind') or {}).values() for x in lst] + list((e.get('tileMark') or {}).get('fx', []))
    out += [x for rb in e.get('reborn') or [] for x in rb['fx']]
    out += [x for ra in e.get('rebornAbility') or [] for x in ra['cast'] + [b['fx'] for b in ra['buffs']]]
    for k in ('buffFx', 'buffEnd', 'buffBlocked', 'buffEnable', 'buffDisable'):
        for lst in (e.get(k) or {}).values():
            out += lst
    out += [x for evs in (e.get('buffEvent') or {}).values() for lst in evs.values() for x in lst]
    for m in e['modes']:
        out += [m.get('start'), m.get('dead')] + list(m.get('attach', [])) + list(m.get('aura', []))
        for k in ('melee', 'ranged'):
            if m.get(k):
                out += names_of_part(m[k])
        for p in (m.get('skills') or {}).values():   # (2026-11-14) a mode's own abilities (render_entry)
            out += names_of_part(p) + list(p.get('buff', []))
    for p in (e.get('skills') or {}).values():
        out += names_of_part(p) + list(p.get('buff', []))
    return [x for x in out if x]


def out_bundle(rel):
    """The extracted bundle name of a client effect bundle path."""
    m = re.search(r'btl_pfb_fx_(\w+)\.ab$', rel)
    if m:
        return 'pfx_' + m.group(1)
    return Path(rel).stem.replace('[uc]', '')


def extracted_fx():
    """The extracted effects (operators' index.json + the enemies'): lower-case name → [bundle, name]."""
    have = {}
    for name in ('index.json', ENEMY_INDEX):
        for b, lst in (earlier(FX_DIR / name).get('bundles') or {}).items():
            for n in lst:
                have.setdefault(n.lower(), [b, n])
    return have


def write_render_table(table, have, only=False):
    """enemy-modes.json from the render entries `table`; `only`: the rows of an --id run, the earlier file's others kept. The
    effect names of `table`."""
    names = set()
    for e in table.values():
        names.update(x.lower() for x in entry_names(e))
    fx_map = {n: have[n] for n in sorted(names) if n in have}
    if only:
        was = earlier(FX_OUT)
        fx_map = dict(sorted({**fx_map, **was.pop('$fx', {})}.items()))
        was.pop('$comment', None)
        table = {**kept_all(was, table), **table}
    FX_DIR.mkdir(parents=True, exist_ok=True)
    out = {'$comment': 'Enemy effect bindings for render/fxgame.js (tools/local-extract/enemy_bindings.py; local, not committed).',
           '$fx': fx_map}
    out.update({k: table[k] for k in sorted(table)})
    FX_OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    return names, len(fx_map)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--game', default=client_data(), help='the client\'s Arknights_Data folder (default: client_path.py)')
    ap.add_argument('--cache', help='folder for the slow reads (pickles), reused by later runs')
    ap.add_argument('--cab-index', default=str(ROOT / '.cache/fx-cab-index.json'), help='fx_extract.py CAB index')
    ap.add_argument('--extract', action='store_true', help='extract the effect prefabs not extracted yet (fx_extract.py)')
    ap.add_argument('--all', action='store_true', help='with --extract: every enemy\'s effects, not only the ones that appear')
    ap.add_argument('--id', action='append', default=[], help='only this enemy (repeatable): every other row of both tables stays as the earlier run wrote it')
    ap.add_argument('--other-game', help='a second client (the CN one) for what --game lacks (see above)')
    ap.add_argument('--other-cab-index', default=str(ROOT / '.cache/fx-cab-index-cn.json'), help='--other-game\'s CAB index')
    ap.add_argument('--table', action='store_true', help='only write enemy-modes.json again from the bindings table in git (no client read)')
    a = ap.parse_args()
    if a.table:
        doc = {k: v for k, v in earlier(OUT).items() if k != '$comment'}
        projs = doc.pop('$projectiles', {})
        _, n = write_render_table({k: render_entry(r, projs) for k, r in doc.items() if not r.get('missing')}, extracted_fx())
        print(f'[enemy] {len(doc)} enemies, {n} effects, from {OUT.relative_to(ROOT)} -> {FX_OUT.relative_to(ROOT)}')
        return
    game = a.game
    cache = Path(a.cache) if a.cache else None
    if cache:
        cache.mkdir(parents=True, exist_ok=True)
    E = enemy_table()
    DEV = device_keys()

    def reads(game, cache):
        P = cached(cache, 'enemies.pkl', lambda: read_enemies(game))
        PR = cached(cache, 'proj.pkl', lambda: read_projectiles(game))
        PTS = cached(cache, 'points-3.pkl', lambda: read_points(game))   # (-3, 2026-12-16: fo)
        if cache and (cache / 'fx_index.json').exists():
            FX = {k.lower(): v for k, v in json.loads((cache / 'fx_index.json').read_text()).items()}
        else:
            FX = read_fx_index(game)
            if cache:
                (cache / 'fx_index.json').write_text(json.dumps(FX))
        BT = cached(cache, 'buff_templates.pkl', lambda: read_buff_templates(game))
        TOK = cached(cache, 'tokens.pkl', lambda: read_tokens(game, set(DEV)))
        SKP = cached(cache, 'skill_prefabs.pkl', lambda: read_skill_prefabs(game, {k for v in DEV.values() for k in v}))
        PTS = dict(PTS, **cached(cache, 'token_points-3.pkl', lambda: read_points(game, 'pkgrps/btl_pfb_tokens_*.ab', set(DEV))))
        PHY = cached(cache, 'root_physics.pkl', lambda: read_root_physics(game))
        GB = cached(cache, 'global_buffs.pkl', lambda: read_global_buffs(game))
        return P, PR, PTS, FX, BT, TOK, SKP, PHY, GB
    P, PR, PTS, FX, BT, TOK, SKP, PHY, GB = reads(game, cache)
    from_other = set()   # prefab roots read from --other-game
    if a.other_game:
        ocache = cache / 'other' if cache else None
        if ocache:
            ocache.mkdir(parents=True, exist_ok=True)
        oP, oPR, oPTS, oFX, oBT, oTOK, oSKP, oPHY, oGB = reads(a.other_game, ocache)
        for mine, theirs in ((P, oP), (TOK, oTOK)):   # whole prefabs: only roots --game lacks
            for r, tree in theirs['trees'].items():
                if r not in mine['trees']:
                    mine['trees'][r], mine['src'][r] = tree, theirs['src'][r]
                    from_other.add(r)
                    if r in oPHY:
                        PHY[r] = oPHY[r]
        for mine, theirs in ((PR, oPR), (PTS, oPTS), (BT, oBT), (SKP, oSKP), (GB, oGB)):
            for k, v in theirs.items():
                mine.setdefault(k, v)
        for k, v in oFX.items():
            if k not in FX:
                FX[k] = dict(v, client='other')
        print(f'[enemy] --other-game: {len(from_other)} prefab(s), '
              f'{sum(1 for v in FX.values() if v.get("client") == "other")} effect(s) only there')
    proj_keys = set(PR)
    res, projs = {}, {}
    units = [(eid, eid if eid in P['trees'] else (e.get('spine') or eid), P) for eid, e in sorted(E.items())]
    units += [(k, k, TOK) for k in sorted(DEV) if k not in E]
    if a.id:
        unknown = sorted(set(a.id) - {u[0] for u in units})
        if unknown:
            sys.exit(f'{", ".join(unknown)}: in no enemies.json / device data — build the data first')
        units = [u for u in units if u[0] in a.id]
    for eid, root, src in units:
        tree = src['trees'].get(root)
        # the bundle by its name without the CN client's hash (docs/rules/fx.md 「CN 번들 이름 해시」): the review copy does not
        # change with each CN update's file names
        r = {'prefab': root, 'bundle': src['src'].get(root) and plain_bundle_name(src['src'][root])}
        if root in from_other:
            r['client'] = 'other'
        if src is TOK:
            r['token'] = 1
        if not tree:
            r['missing'] = True
            res[eid] = r
            continue
        sk = {k: SKP[k] for k in DEV.get(eid, []) if k in SKP} if src is TOK else None
        r.update(enemy_record(root, tree, FX, proj_keys, sk))
        gb = giant_boss(tree) if src is P else None
        if gb:
            r['giantBoss'] = gb
        if src is P and root in PHY:
            c = PHY[root]
            if 'body' in c:
                r['bodyType'] = c['body']
            if 'box' in c:
                r['hitBox'] = c['box']
            if 'r' in c:
                r['hitRadius'] = c['r']
            if 'roff' in c:
                r['hitRadiusOff'] = c['roff']
        if (PTS.get(root) or {}).get('points'):
            r['points'] = PTS[root]['points']
        # (2026-12-14) the drawn size of its Spine model (points_of_bundle `skeletons`; tools/build-data.mjs enemyModelSize)
        r['skeletons'] = (PTS.get(root) or {}).get('skeletons', [])
        pk = []
        for ab in r['abilities']:
            for p in ab.get('projectiles') or []:
                pk += [p['key']] + p.get('extra', []) + ([p['duo']] if p.get('duo') else [])
            pk += [x['key'] for x in ab.get('otherProjectiles') or []]
            for kk in ('buffs', 'activeBuffs', 'passiveBuffs', 'projectileBuffs', 'buffsWhenReachedTarget', 'buffsToBlockee', 'uniqueBuffs'):
                for b in ab.get(kk) or []:
                    t = template_info(b.get('tmpl') or b.get('key'), BT, FX, proj_keys, GB=GB)
                    if t:
                        b['template'] = t
                        pk += t.get('projectiles', [])
        todo = list(dict.fromkeys(pk))
        while todo:
            k = todo.pop(0)
            if k in projs:
                continue
            pr = proj_record(k, PR)
            projs[k] = pr or {'key': k, 'missing': True}
            todo += [s for s in (pr or {}).get('sub', []) if s not in projs]
        r['projectileKeys'] = list(dict.fromkeys(pk))
        res[eid] = r
    # --id: the earlier run's rows (`old`) stay as they are; the new ones are marked against all of them
    prev = {k: v for k, v in earlier(OUT).items() if k != '$comment'} if a.id else {}
    projs.update(prev.pop('$projectiles', {}))
    old = kept_all(prev, res)
    mark_never({**copy.deepcopy(old), **res})
    doc = {'$comment': 'Official enemy effect bindings (EN client battle/enm_pfb_*.ab, [uc]projectiles.ab, config/buff_template_holder.ab; '
                       'what it lacks from the CN client, `client: other`). '
                       'Per enemy id of data/enemies.json and the seasons\' enemies.json: prefab root + bundle, modes (UnitMode: _overrideStart/DeadEffect), '
                       'abilities (GameObject path; emitters castEffects/hitEffects/attachEffects/inputTargetEffects/castTargetEffects '
                       'with start/end AbilityStandard.Event, oneshot, dir / slots; buffs with overrideEffectKey (fx) and their template '
                       'effects; projectiles with _mountPointType), points (Graphic mount transforms), giantBoss (an EnemyGiantBoss root: '
                       'HP panel _bossHudScale.x / _bossHudOffset), hitBox / hitRadius (the root BoxCollider2D / CircleCollider2D radius: the hit body), '
                       'blockVolume (the Enemy root\'s _blockVolume: its weight against a blocker\'s block count), canNotExit (its _canNotExit, only where set: it stays at its route\'s end), bodyType (the root Rigidbody2D\'s m_BodyType: 0 Dynamic, 1 Kinematic, 2 Static). Written by '
                       'tools/local-extract/enemy_bindings.py; the render table goes to public/assets/local/fx/enemy-modes.json.',
           '$projectiles': dict(sorted(projs.items()))}
    doc.update(dict(sorted({**old, **res}.items())) if a.id else res)
    lines = [f' {json.dumps(k)}: {json.dumps(v, ensure_ascii=False, separators=(",", ":"))}' for k, v in doc.items()]
    OUT.write_text('{\n' + ',\n'.join(lines) + '\n}\n', encoding='utf-8')

    table = {eid: render_entry(r, projs) for eid, r in res.items() if not r.get('missing')}
    have = extracted_fx()
    if a.extract:
        ids = set(a.id) if a.id else (set(table) if a.all else used_enemies() & set(table))
        want = defaultdict(set)
        for eid in sorted(ids):
            for n in entry_names(table.get(eid) or {'modes': []}):
                if n.lower() in have or n.lower() not in FX:
                    continue
                want[(FX[n.lower()].get('client') or '', FX[n.lower()]['bundle'])].add(n)
        import fx_extract
        exs = {}
        for cl, rel in sorted(want):
            if cl not in exs:
                exs[cl] = fx_extract.Extractor(a.other_game, a.other_cab_index) if cl else fx_extract.Extractor(game, a.cab_index)
            print(f'[enemy] {rel}{" (" + cl + ")" if cl else ""}: {len(want[(cl, rel)])} prefab(s)')
            exs[cl].run(out_bundle(rel), set(want[(cl, rel)]), pack=rel, index=ENEMY_INDEX)
        for x in exs.values():   # (2026-12-14) the textures' wraps, mip levels and filters (tex/wrap.json) — 36 Clamp ones went missing
            fx_extract.merge_wraps(x.wraps)
        have = extracted_fx()
    names, n_fx = write_render_table(table, have, only=bool(a.id))
    missing = sorted(n for n in names if n not in have)
    print(f'[enemy] {len(res)} enemies' + (f' ({len(old)} other rows kept)' if a.id else '') + f', {len(projs)} projectiles; effects {n_fx} extracted / {len(names)} named'
          f' ({len(missing)} not extracted) -> {OUT.relative_to(ROOT)}, {FX_OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
