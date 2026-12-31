#!/usr/bin/env python3
"""Operator model attach points from the local client (local patch, docs/LOCAL-PATCH.md 「이펙트 붙는 자리」).

An effect prefab's root `_spawnLocation` (fx_extract.py `spawn`) names the point of the unit it is created at — the client's
`SpawnLocation` enum values: 0 NONE, 1 FOOT_POINT, 2 HIT_POINT, 3 MUZZLE_POINT, 4 HEAD_POINT, 5 GROUND_CENTER,
6 MUZZLE_POINT_WITHOUT_ROTATION, 7 GROUND_CENTER_WITH_ZERO_HEIGHT, 8 MP_SPECIAL_0 … 11 MP_SPECIAL_3, 12 CAMERA, 13… MP_SPECIAL_4….
The points are Transforms of the battle model (chararts/<charId>.ab `DefaultSkin`, the animator's `_muzzleTransform`,
`_hitTransform`, `_headTransform`, `_specialPoint0~15`): `FaceSwitcher/Front|Back/Muzzle`, `HitPoint`, `SpecialPointN`,
`FaceSwitcher/HeadPoint`. Most follow a Spine bone (a spine-unity BoneFollower: `boneName`, `followBoneRotation`); the rest
sit at a fixed spot of the skeleton. Their local position is in skeleton units × the SkeletonDataAsset `scale` (0.01):
char_245_cello Front/SpecialPoint0 (0.602, 1.785) = bone F_Weapon_Chord (60.2, 178.5) in the Idle pose.

Writes { charId: { muzzle | hit | head | sp<N>: { F?: point, B?: point, D?: point } } } (D: the Down model of a three-faced
summon, the client's ThreeFaceAnimator `_down`) with point = { bone?: name, rot?: 1, ls?: 1 | 2, noFlip?: 1, skel?: 1, rz?: deg, sc?: [sx, sy], at: [x, y], fo: [dx, dy] }
(`at` in skeleton units, y up; `bone` the bone it follows, `rot` when it also turns with the bone, `ls` when it takes the
bone's local scale (2: its world scale), `noFlip` when it does not follow the skeleton's flip; `skel` when it is a child
of the skeleton's own Transform (Front / Back, not the switcher): the client faces a unit left by turning that Transform
y 180° (`SpineAnimator.FlipSkeletonAnimation`), so the point's rotation turns with it even without `rot` — a BoneFollower
without `followBoneRotation` leaves its Transform's rotation alone (`BoneFollower.DoLateUpdate`); `rz` the point's own
z turn in degrees where it does not follow the bone's (the authored local rotation, the client's for an effect that takes
the point's rotation; absent = 0); `sc` the scale of the
transforms above the point up to the prefab root where it is not the standard 0.27 — the point sits `at` × the skeleton's
0.01 × sc on the model's plane from the frame's origin; `fo` that origin's place on the board from the unit's root in
tiles, the Graphic's X −30° turn included — frame_offset; absent in the skins' table) to
tools/assets/local-char-points.json (reviewed in git) and public/assets/local/fx/points.json (read by render/fxgame.js,
git-ignored beside the effects).

Usage (from the repo root; --client = the EN client's Arknights_Data folder):
  .venv-extract/bin/python -I tools/local-extract/char_points.py [--client <…/Arknights_Data>] [--id char_…]…
Without --id every operator with an extracted effect bundle (public/assets/local/fx/index.json) or in data/chess.json +
the 선발 picks of data/backups.json (char_modes.py pool_char_ids), and the tokens of TOKENS. Everything is (c) Hypergryph;
private fan use only.

Skins (2026-11-16): each skin model of public/assets/local/spine/skin/skins.json (skin_extract.py) has its own animator and
points in its prefab of skinpack/<owner>.ab (274 of the 312 differ from the default model's: other bones, other spots). They
go to public/assets/local/fx/skin/skin-points.json { <skin key>: the same record } (git-ignored, client-only like the models;
--no-skins leaves it, --id the owners' rows only) — in the skin data pack's folder: only a unit drawn in a skin reads it.

Tokens (2026-10-16): a token's battle model is a prefab of pkgrps/btl_pfb_tokens_*.ab — one bundle holds many, each with its
own animator, picked by the prefab's root name. Every summon of data/ is read (2026-11-18, token_ids: tools/build-data.mjs
gives each its hit point, where the enemies' shots at it end), the EN client first and the CN one (--cn) for the season
summons it lacks; an animator without a face switcher (EmptyAnimator, MeshAnimator) names its points itself.
"""
import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'tools/assets/local-char-points.json'
FX_OUT = ROOT / 'public/assets/local/fx/points.json'
from client_path import BUNDLE_ROOTS, bundle, bundle_glob, client_data  # noqa: E402
DEFAULT_CLIENT = client_data()  # SP_CLIENT / .env / .client (client_path.py); --client overrides


# the standard scale of a battle model's frame (FaceSwitcher / Graphic: tools/build-data.mjs MODEL_SCALE_STANDARD)
MODEL_FRAME = 0.27


def token_ids():
    """Every summon of data/ (tokens.json and backups.json `tokens`, the seasons' too) that is a token prefab (`token_…`)."""
    ids = set()
    for d in [ROOT / 'data', *sorted((ROOT / 'data/seasons').glob('*'))]:
        t = d / 'tokens.json'
        if t.exists():
            ids |= set(json.loads(t.read_text(encoding='utf-8')))
        b = d / 'backups.json'
        if b.exists():
            ids |= set(json.loads(b.read_text(encoding='utf-8')).get('tokens') or {})
    return sorted(i for i in ids if i.startswith('token_'))
# the skin models this server lists (skin_extract.py) and where their points go (git-ignored beside points.json)
SKINS = ROOT / 'public/assets/local/spine/skin/skins.json'
SKIN_FX_OUT = ROOT / 'public/assets/local/fx/skin/skin-points.json'


def skin_list(path=SKINS):
    """{ skin key: its skins.json entry ({ owner, prefab, client 'en' | 'cn', … }) } of the skin models skin_extract.py wrote,
    or None when it has not run on this machine."""
    p = Path(path)
    return json.loads(p.read_text(encoding='utf-8')).get('skins') or {} if p.exists() else None


def skin_prefabs(skins, games, owners=None, log=print):
    """Yield (skin key, entry, env, root, tree) for every skin of `skins` (skin_list), owner by owner: `env` its owner's
    skinpack loaded from the client the model came from (`games`: { 'en' | 'cn': Arknights_Data }), `root` the name of the
    skin prefab's root GameObject there (the container path is lower case, the GameObject keeps the table's case), `tree`
    [(GameObject path, MonoBehaviour, path id)] of that prefab only. A skin whose skinpack or prefab is gone (the client
    changed since skin_extract.py ran) stops the run: its model would be drawn with the default skin's keys and points."""
    import aklz4  # noqa: F401
    import UnityPy
    from char_modes import load_tree
    by_owner = {}
    for key, e in sorted(skins.items()):
        if owners is None or e['owner'] in owners:
            by_owner.setdefault((e['owner'], e['client']), []).append((key, e))
    for (owner, client), rows in sorted(by_owner.items()):
        game = games.get(client)
        f = bundle(game, f'skinpack/{owner}.ab') if game else None   # the hot-update copy first
        if f is None:
            raise SystemExit(f'skin_prefabs: no {client} skinpack/{owner}.ab for {", ".join(k for k, _ in rows)} '
                             '(re-run skin_extract.py after a client update)')
        env = UnityPy.load(str(f))
        tree, _ = load_tree(str(f))
        tops = {gp.split('/')[0] for gp, _, _ in tree}
        for key, e in rows:
            root = [t for t in tops if t.lower() == e['prefab'].lower()]
            if len(root) != 1:
                raise SystemExit(f'skin_prefabs: {key}: {len(root)} root(s) named {e["prefab"]} in {f}')
            root = root[0]
            yield key, e, env, root, [x for x in tree if x[0] == root or x[0].startswith(root + '/')]


def token_files(client, ids):
    """{ token id: its pkgrps/btl_pfb_tokens_*.ab } (PersistentData first), by the root names of each bundle's prefabs."""
    import aklz4  # noqa: F401
    import UnityPy
    out, want = {}, set(ids)
    packs = bundle_glob(client, 'pkgrps/btl_pfb_tokens_*.ab', copies=True)
    for d in BUNDLE_ROOTS:
        for f in [f for _n, f in packs if f.is_relative_to(Path(client) / d)]:
            for o in UnityPy.load(str(f)).objects:
                if o.type.name == 'GameObject':
                    n = o.read().m_Name
                    if n in want and n not in out:
                        out[n] = f
            if want <= set(out):
                return out
    return out


def char_ids(client):
    """Operators to read: the fx bundles' codenames matched to chararts files, plus the pool."""
    from char_modes import pool_char_ids
    files = {}
    for n, f in bundle_glob(client, 'chararts/char_*.ab'):
        files.setdefault(Path(n).stem, f)
    ids = set(pool_char_ids())
    # every unit of data/backups.json too: the 预备干员 are fought with but are no chess of the pool (tools/build-data.mjs
    # opHitAt stops without their points)
    bk = ROOT / 'data/backups.json'
    if bk.exists():
        ids |= {c for c in (json.loads(bk.read_text(encoding='utf-8')).get('units') or {}) if c.startswith('char_')}
    idx = ROOT / 'public/assets/local/fx/index.json'
    if idx.exists():
        bundles = json.loads(idx.read_text(encoding='utf-8')).get('bundles') or {}
        for cid in files:
            if re.sub(r'^char_\d+_', '', cid) in bundles:
                ids.add(cid)
    return sorted(ids), files


def points_of(path, root=None, env=None, outer=None, frame=True):
    """{ key: { F|B|D: point } } of one chararts bundle's DefaultSkin, or None without one; `root`: the animator of that
    prefab (a token bundle and an owner's skinpack hold many); `env`: the bundle already loaded (UnityPy.load); `outer`:
    the charpack Graphic a chararts model is put under (graphic_frame); `frame` False: no `fo` (a skin model, whose
    Graphic is not read — nothing in the battle reads its points' place)."""
    import aklz4  # noqa: F401  (registers the LZ4AK decoder)
    import UnityPy
    if env is None:
        env = UnityPy.load(str(path))
    objs = {o.path_id: o for o in env.objects}
    cache = env.__dict__.setdefault('_sp_typetrees', {})   # (one skinpack serves every skin of its owner)

    def tt(pid):
        if pid not in cache:
            cache[pid] = objs[pid].read_typetree()
        return cache[pid]

    tr_of = {}
    for pid, o in objs.items():
        if root and o.type.name == 'Transform':
            tr_of[tt(pid)['m_GameObject']['m_PathID']] = pid

    def root_name(go):
        t = tr_of.get(go)
        while t and tt(t)['m_Father']['m_PathID'] in objs:
            t = tt(t)['m_Father']['m_PathID']
        return tt(tt(t)['m_GameObject']['m_PathID'])['m_Name'] if t else None

    go_mbs, animator = {}, None
    for pid, o in objs.items():
        if o.type.name == 'MonoBehaviour':
            try:
                d = tt(pid)
            except Exception:
                continue
            go_mbs.setdefault(d['m_GameObject']['m_PathID'], []).append(d)
            plain = '_faceSwitcher' not in d and '_hitTransform' in d and ('_effectWhiteList' in d or '_animation' in d)
            if (('_faceSwitcher' in d and ('_front' in d or '_hitTransform' in d)) or (plain and animator is None)) \
                    and (not root or root_name(d['m_GameObject']['m_PathID']) == root):
                animator = d
    if animator is None:
        return None

    def name_of(tr):
        return tt(tt(tr)['m_GameObject']['m_PathID'])['m_Name']

    # the two-sided animator keeps one record per side (`_front` / `_back`, a ThreeFaceAnimator's `_down` too: muzzlaTransform [sic], hitTransform,
    # headTransform, shadowTransform, specialPoint0…15); the one-sided SingleSpineAnimator (char_1012_skadi2) has the
    # same fields on itself (_muzzleTransform, _hitTransform, _headTransform, _specialPoint0…15), for both sides
    if '_front' in animator:
        sides = [('F', animator.get('_front') or {}, ''), ('B', animator.get('_back') or {}, ''), ('D', animator.get('_down') or {}, '')]
        names = {'muzzle': 'muzzlaTransform', 'hit': 'hitTransform', 'head': 'headTransform'}
    else:
        # (EmptyAnimator / MeshAnimator: no face switcher, the same `_hitTransform`; EmptyAnimator's muzzle is `_muzzle`)
        sides = [('FB', animator, '_')]
        names = {'muzzle': '_muzzle' if '_muzzle' in animator else '_muzzleTransform', 'hit': '_hitTransform', 'head': '_headTransform'}
    out = {}
    for side, rec, pre in sides:
        fields = dict(names)
        fields.update({f'sp{n}': f'{pre}specialPoint{n}' for n in range(16)})
        for key, f in fields.items():
            ref = rec.get(f)
            if not (isinstance(ref, dict) and ref.get('m_FileID') == 0 and ref.get('m_PathID') in objs):
                continue
            tr = ref['m_PathID']
            pos = tt(tr)['m_LocalPosition']
            pt = {}
            for d in go_mbs.get(tt(tr)['m_GameObject']['m_PathID'], []):
                if isinstance(d.get('boneName'), str) and d['boneName']:
                    pt['bone'] = d['boneName']
                    if d.get('followBoneRotation'):
                        pt['rot'] = 1
                    # (2026-10-27) the scale BoneFollower.DoLateUpdate gives the point's Transform each frame:
                    # `followLocalScale` → (bone.scaleX, bone.scaleY) — the bone's world scale with `useAppliedLocalScale` —,
                    # else 1; `followSkeletonFlip` × the sign of the skeleton's scaleX · scaleY on y. A FollowMountPoint with
                    # `_followScale` copies that scale onto its effect (render/fxgame.js followed)
                    if d.get('followLocalScale'):
                        pt['ls'] = 2 if d.get('useAppliedLocalScale') else 1
                    if not d.get('followSkeletonFlip'):
                        pt['noFlip'] = 1
            # (2026-12-14) under the skeleton's own Transform (Front / Back), or beside it (the switcher's HeadPoint, HitPoint)
            skel, rz = point_turns(objs, tt, go_mbs, tr, 'rot' in pt)
            if skel:
                pt['skel'] = 1
            if rz:
                pt['rz'] = rz
            # every point sits in the Front / Back renderer's frame or the switcher's (HeadPoint, HitPoint) — the same
            # skeleton frame (both at the switcher's origin, scale 1)
            fs = frame_scale(objs, tt, tt(tr)['m_Father']['m_PathID'])
            if abs(fs[0] - MODEL_FRAME) > 1e-4 or abs(fs[1] - MODEL_FRAME) > 1e-4:
                pt['sc'] = [round(fs[0], 4), round(fs[1], 4)]
            sc = skeleton_scale(objs, tt, go_mbs, tt(tr)['m_Father']['m_PathID']) or 0.01
            pt['at'] = [round(pos['x'] / sc, 2), round(pos['y'] / sc, 2)]
            # (2026-12-16) where that frame stands on the board from the unit's root (frame_offset)
            if frame:
                pt['fo'] = frame_offset(objs, tt, tt(tr)['m_Father']['m_PathID'], outer)
            for s1 in side:
                out.setdefault(key, {})[s1] = pt
    return {k: {s1: v[s1] for s1 in ('F', 'B', 'D') if s1 in v} for k, v in out.items()} or None


def is_skeleton(tt, go_mbs, tr):
    """Whether Transform `tr` is a Spine skeleton's own (its GameObject carries a renderer with a `skeletonDataAsset`)."""
    return any(isinstance(d.get('skeletonDataAsset'), dict) and d['skeletonDataAsset'].get('m_PathID')
               for d in go_mbs.get(tt(tr)['m_GameObject']['m_PathID'], []))


def point_turns(objs, tt, go_mbs, tr, follows_rot):
    """(skel, rz) of point Transform `tr`: `skel` True when a skeleton's Transform is above it (the client's left-facing
    y 180° turn of that Transform turns the point too), `rz` its own local z turn in degrees (0.1) where the BoneFollower
    does not overwrite it (`follows_rot`: it does), 0 when none."""
    import math
    p, skel = tt(tr)['m_Father']['m_PathID'], False
    while p in objs and not skel:
        skel = is_skeleton(tt, go_mbs, p)
        p = tt(p)['m_Father']['m_PathID']
    q = tt(tr)['m_LocalRotation']
    rz = 0 if follows_rot else round(math.degrees(2 * math.atan2(q['z'], q['w'])), 1)
    rz = (rz + 180) % 360 - 180 if rz else 0
    return skel, (0 if abs(rz) < 0.05 else rz)


def frame_offset(objs, tt, tr, outer=None):
    """[dx, dy]: where the origin of Transform `tr` (a point's parent: the Front / Back renderer or the face switcher) stands on
    the board from the prefab root, in tiles (x columns, y rows — Unity's world x / y; its z, the height, is left out): the
    local positions, rotations and scales of `tr` and its parents composed up to the root (excluded) — an operator's or a
    token's FaceSwitcher (0, −0.16, −0.1) under the Graphic turned X −30° stands 0.1886 rows toward the camera, an enemy's
    Graphic (FaceSwitcher at 0) at its own place (0, −0.2, −0.06): 0.2 rows. `outer`: the (position, rotation, scale) dicts
    of the Graphic a chararts prefab (DefaultSkin, its root) is put under in the unit's charpack prefab (graphic_frame),
    composed last. The official flight distance runs between the points' map positions (docs/rules/sim.md
    「투사체의 출발·도착 점」), so the frame's place counts as the point's own (tools/build-data.mjs `o`)."""
    def apply(v, p, q, s):
        v = [v[0] * s['x'], v[1] * s['y'], v[2] * s['z']]
        # v rotated by the quaternion q: v + 2w (u × v) + 2 u × (u × v)
        u, w = [q['x'], q['y'], q['z']], q['w']
        c1 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
        c2 = [u[1] * c1[2] - u[2] * c1[1], u[2] * c1[0] - u[0] * c1[2], u[0] * c1[1] - u[1] * c1[0]]
        return [p[a] + v[i] + 2 * w * c1[i] + 2 * c2[i] for i, a in enumerate('xyz')]
    v = [0.0, 0.0, 0.0]
    while tr in objs:
        t = tt(tr)
        if t['m_Father']['m_PathID'] not in objs:
            break
        v = apply(v, t['m_LocalPosition'], t['m_LocalRotation'], t['m_LocalScale'])
        tr = t['m_Father']['m_PathID']
    if outer:
        v = apply(v, *outer)
    return [round(v[0], 4) + 0.0, round(v[1], 4) + 0.0]


def graphic_frame(path, cid):
    """(position, rotation, scale) of `<cid>/Graphic` in the unit's charpack bundle `path` — where the chararts model
    (DefaultSkin) is put (frame_offset `outer`) — or None without one."""
    import aklz4  # noqa: F401
    import UnityPy
    objs = {o.path_id: o for o in UnityPy.load(str(path)).objects}
    trs = {pid: o.read_typetree() for pid, o in objs.items() if o.type.name == 'Transform'}
    name = lambda t: objs[t['m_GameObject']['m_PathID']].read_typetree()['m_Name']  # noqa: E731
    for t in trs.values():
        f = trs.get(t['m_Father']['m_PathID'])
        if f is not None and name(t) == 'Graphic' and f['m_Father']['m_PathID'] not in trs and name(f) == cid:
            return t['m_LocalPosition'], t['m_LocalRotation'], t['m_LocalScale']
    return None


def frame_scale(objs, tt, tr):
    """(sx, sy): the product of the local scales of Transform `tr` and its parents, the prefab root's excluded."""
    sx = sy = 1.0
    while tr in objs:
        t = tt(tr)
        if t['m_Father']['m_PathID'] not in objs:
            break
        sx *= t['m_LocalScale']['x']
        sy *= t['m_LocalScale']['y']
        tr = t['m_Father']['m_PathID']
    return sx, sy


def skeleton_scale(objs, tt, go_mbs, side_tr):
    """The SkeletonDataAsset `scale` the renderer on `side_tr` (Front / Back) draws with, or None (not a renderer)."""
    if side_tr not in objs:
        return None
    go = tt(side_tr)['m_GameObject']['m_PathID']
    for d in go_mbs.get(go, []):
        ref = d.get('skeletonDataAsset')
        if isinstance(ref, dict) and ref.get('m_FileID') == 0 and ref.get('m_PathID') in objs:
            try:
                s = tt(ref['m_PathID']).get('scale')
            except Exception:
                return None
            return float(s) if s else None
    return None


def skin_points(games, owners=None, log=print):
    """Write SKIN_FX_OUT: { skin key: { muzzle | hit | head | sp<N>: { F?, B? } } } — each skin model's own attach points
    (its prefab's animator, as points_of reads DefaultSkin), for the skins of skin_list(); `owners`: only theirs, the other
    rows kept. Returns (rows written, rows whose points differ from the owner's default), or None without skins.json."""
    skins = skin_list()
    if skins is None:
        log(f'no {SKINS.relative_to(ROOT)} (skin_extract.py): skin points skipped')
        return None
    old = json.loads(SKIN_FX_OUT.read_text(encoding='utf-8')) if owners and SKIN_FX_OUT.exists() else {}
    out = {k: v for k, v in old.items() if k in skins and skins[k]['owner'] not in owners} if owners else {}
    base = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
    differ = 0
    for key, e, env, root, _ in skin_prefabs(skins, games, owners, log):
        pts = points_of(None, root, env, frame=False)
        if pts is None:
            raise SystemExit(f'skin_points: {key}: no animator under {root}')
        out[key] = {k: pts[k] for k in sorted(pts)}
        differ += out[key] != base.get(e['owner'])
    if SKIN_FX_OUT.parent.parent.exists():   # the extracted effects' folder (fx/); skin/ is made here when it is not yet
        SKIN_FX_OUT.parent.mkdir(exist_ok=True)
        SKIN_FX_OUT.write_text(json.dumps(dict(sorted(out.items())), ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    return len(out), differ


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--client', default=DEFAULT_CLIENT)
    ap.add_argument('--cn', default=None, help='the CN client Arknights_Data (the skins whose model came from it; default: client_path.py)')
    ap.add_argument('--id', action='append', default=[])
    ap.add_argument('--no-skins', action='store_true', help='leave public/assets/local/fx/skin/skin-points.json as it is')
    a = ap.parse_args()
    ids, files = char_ids(a.client)
    ids = a.id or ids + token_ids()
    toks = token_files(a.client, [i for i in ids if i.startswith('token_')])
    lack = [i for i in ids if i.startswith('token_') and i not in toks]
    if lack:   # the season summons the EN client does not have yet
        from client_path import client_data_cn
        cn = a.cn or client_data_cn()
        if cn and Path(cn).is_dir():
            toks.update(token_files(cn, lack))
    out = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
    out.pop('$comment', None)
    missing = []
    for cid in ids:
        f = toks.get(cid) or files.get(cid)
        if not f:
            missing.append(cid)
            continue
        try:
            if cid in toks:
                pts = points_of(f, cid)
            else:
                # an operator's chararts model sits under its charpack prefab's Graphic (frame_offset `outer`)
                pack = bundle(a.client, f'charpack/{cid}.ab')
                outer = graphic_frame(pack, cid) if pack else None
                if outer is None:
                    raise ValueError(f'no Graphic of charpack/{cid}.ab (the place of its model: frame_offset)')
                pts = points_of(f, None, outer=outer)
        except Exception as e:  # a bundle that fails to load is reported, the old entry kept
            print(f'FAIL {cid}: {e}', file=sys.stderr)
            continue
        if pts:
            out[cid] = {k: pts[k] for k in sorted(pts)}
    doc = {'$comment': 'Operator model attach points (chararts DefaultSkin: Muzzle / HitPoint / HeadPoint / SpecialPointN, '
                       'Front F / Back B / a three-faced summon\'s Down D): the Spine bone each follows and its spot in skeleton units (y up). Written by '
                       'tools/local-extract/char_points.py from the local client (local patch); the same table goes to '
                       'public/assets/local/fx/points.json for render/fxgame.js (an effect\'s _spawnLocation 3 / 8…).'}
    # one operator per line (a reviewable diff when the client changes)
    lines = [f' {json.dumps(k)}: {json.dumps(v, ensure_ascii=False, separators=(",", ":"))}' for k, v in doc.items()]
    lines += [f' {json.dumps(k)}: {json.dumps(out[k], ensure_ascii=False, separators=(",", ":"))}' for k in sorted(out)]
    OUT.write_text('{\n' + ',\n'.join(lines) + '\n}\n', encoding='utf-8')
    if FX_OUT.parent.exists():
        FX_OUT.write_text(json.dumps({k: out[k] for k in sorted(out)}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'{len(out)} operator(s) → {OUT.relative_to(ROOT)}' + (f' + {FX_OUT.relative_to(ROOT)}' if FX_OUT.parent.exists() else '')
          + f'; no chararts: {", ".join(missing) or "none"}')
    if not a.no_skins:
        from client_path import client_data_cn
        got = skin_points({'en': a.client, 'cn': a.cn or client_data_cn()}, set(a.id) or None)
        if got:
            print(f'{got[0]} skin(s) → {SKIN_FX_OUT.relative_to(ROOT)} ({got[1]} with points other than the default model\'s)')


if __name__ == '__main__':
    main()
