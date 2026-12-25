"""Where the local Arknights client is, for the tools in tools/local-extract/.

The client's `Arknights_Data` folder (e.g. …/Arknights_EN/Arknights_Data) is taken from, in order:
  1. SP_CLIENT in the environment,
  2. a `SP_CLIENT=…` line in <repo>/.env (git-ignored; `export`, quotes and `#` comments allowed),
  3. <repo>/.client/Arknights_Data (`.client` = a link to the install folder, git-ignored).
Each tool's --client / --game still overrides this per call.

The CN client (`SP_CLIENT_CN`, the same three places with `.client-cn`) is optional. The CN client gets operators before
the EN one; the tools that write one table for all operators (attack_timing.py, op_projectiles.py, skill_cast.py,
skill_hud.py) read the EN client first and the CN client for what the EN one lacks (`clients`), and keep the rows of
an earlier run that neither client has (`kept`), so a run on the EN client alone does not drop the CN-only operators.
"""
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ENV_KEY = 'SP_CLIENT'
CN_KEY = 'SP_CLIENT_CN'


def ensure_extract_env(argv=None):
    """Run under the extraction environment: with lz4 and UnityPy missing, start over with <repo>/.venv-extract/bin/python, or stop and
    say what is missing. Without this a driver run under another python gets through a dozen steps, each failing on its own."""
    try:
        import lz4.block  # noqa: F401
        import UnityPy  # noqa: F401
        return
    except ImportError as err:
        missing = err
    venv = ROOT / '.venv-extract/bin/python'
    if venv.exists() and os.environ.get('SP_EXTRACT_REEXEC') != '1':
        print(f'[{missing}] → {venv.relative_to(ROOT)}', file=sys.stderr, flush=True)
        os.environ['SP_EXTRACT_REEXEC'] = '1'
        os.execv(str(venv), [str(venv), *(sys.argv if argv is None else argv)])
    sys.exit(f'{missing}: the extraction tools need lz4 and UnityPy (python -m venv .venv-extract, then '
             '.venv-extract/bin/pip install -r tools/local-extract/requirements.txt)')


def _from_dotenv(path=ROOT / '.env', name=ENV_KEY):
    try:
        lines = path.read_text(encoding='utf-8').splitlines()
    except OSError:
        return None
    for line in lines:
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        if line.startswith('export '):
            line = line[len('export '):].lstrip()
        key, sep, value = line.partition('=')
        if not sep or key.strip() != name:
            continue
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in '"\'':
            value = value[1:-1]
        return value or None
    return None


def skin_keys():
    """{ charId: { animKey: clip name } } of the operators' skins (`.cache/anim-keys.json`, anim_keys.py; {} without it): the
    client plays a clip by key only, through the skin's key table."""
    import json
    path = ROOT / '.cache/anim-keys.json'
    if not path.exists():
        return {}
    ops = json.loads(path.read_text(encoding='utf-8')).get('ops') or {}
    return {c: (v.get('skin') or {}).get('keys') or {} for c, v in ops.items()}


def skin_mixes():
    """{ charId: { 'mix': [[source clip, target clip, mix clip]], 'pairs': { mode name: { animKey: animKey } },
    'ends': { mode name: { animKey: endAnimKey } } } } of the operators' default skins (`.cache/anim-keys.json`, anim_keys.py
    `skin.mix` — chararts `SpineAnimator._mixSettings` —, each mode's `_replaceAnimPairs` and the `_endAnimKey` of its
    abilities by their `_animKey`; {} without it)."""
    import json
    path = ROOT / '.cache/anim-keys.json'
    if not path.exists():
        return {}
    ops = json.loads(path.read_text(encoding='utf-8')).get('ops') or {}
    return {c: {'mix': (v.get('skin') or {}).get('mix') or [], 'pairs': {m.get('name'): m.get('pairs') or {} for m in v.get('modes') or []},
                'ends': {m.get('name'): {a['key']: a['end'] for a in (m.get('abilities') or {}).values() if a.get('key') and a.get('end')}
                         for m in v.get('modes') or []}}
            for c, v in ops.items()}


def skin_speeds():
    """{ charId: { animKey: speed } } of the operators' skin key-table rows whose playback speed is not 1
    (`.cache/anim-keys.json` `skin.speed`, anim_keys.py; {} without it — docs/rules/render.md 「적 키 표의 재생 배율」)."""
    import json
    path = ROOT / '.cache/anim-keys.json'
    if not path.exists():
        return {}
    ops = json.loads(path.read_text(encoding='utf-8')).get('ops') or {}
    return {c: sp for c, v in ops.items() if (sp := (v.get('skin') or {}).get('speed'))}


def client_data(*sub):
    """The client's Arknights_Data folder (joined with `sub`), as a string."""
    base = os.environ.get(ENV_KEY) or _from_dotenv() or str(ROOT / '.client' / 'Arknights_Data')
    return str(Path(os.path.expanduser(base)).joinpath(*sub))


def client_data_cn(*sub):
    """The CN client's Arknights_Data folder (joined with `sub`), or None when none is set up."""
    link = ROOT / '.client-cn' / 'Arknights_Data'
    base = os.environ.get(CN_KEY) or _from_dotenv(name=CN_KEY) or (str(link) if link.exists() else None)
    return str(Path(os.path.expanduser(base)).joinpath(*sub)) if base else None


def clients(given=None):
    """The Arknights_Data folders a tool reads, in order: `given` (a repeatable --client) or the EN client, then the CN one
    when it is set up and another folder. The first client that has an operator or a skill decides it."""
    if given:
        return list(given)
    out = [client_data()]
    cn = client_data_cn()
    if cn and Path(cn).resolve() != Path(out[0]).resolve():
        out.append(cn)
    return out


# ---------------------------------------------------------------- bundles by name
#
# The tools name a bundle by its plain path under the bundle folders ('battle/prefabs/effects/caledo.ab',
# 'charpack/char_4169_caledo.ab'). Which file that is, is decided here and nowhere else:
#   - the client's current bundles are those PersistentData/Bundles/hot_update_list.json names (`abInfos[].name`); the CN
#     client since 26-11-27 names most of them with a 6-hex hash before `.ab` (`caledo.e68f03.ab`), the EN one not yet;
#   - a plain name stands for the current file whose name is it, or it with the hash taken out;
#   - a file the list does not name is not read (the CN client leaves plain-named copies of older bundles in
#     PersistentData that would shadow the current hashed ones);
#   - a current name may sit in both folders: the PersistentData copy (the hot update) comes first.
# A client without the list (an older install) is read as before: every bundle of both folders, PersistentData first.

BUNDLE_ROOTS = ('PersistentData/Bundles', 'StreamingAssets/AB/Windows')   # the hot-update copy first
LIST_FILE = 'PersistentData/Bundles/hot_update_list.json'
_HASHED = re.compile(r'^(.*)\.[0-9a-f]{6}\.ab$')
_LISTS = {}


def plain_bundle_name(rel):
    """'battle/prefabs/effects/caledo.e68f03.ab' → 'battle/prefabs/effects/caledo.ab' (a name without a hash as it is)."""
    m = _HASHED.match(rel)
    return m.group(1) + '.ab' if m else rel


def client_root(path):
    """The Arknights_Data folder of `path`: the folder itself, or the one above a bundle folder given in its place
    (…/PersistentData/Bundles, …/StreamingAssets/AB/Windows, as some tools' --game takes)."""
    p = Path(path)
    for sub in BUNDLE_ROOTS:
        n = len(Path(sub).parts)
        if p.parts[-n:] == Path(sub).parts:
            return p.parents[n - 1]
    return p


def _current(client):
    """{plain name: listed name} of a client's current bundles, or None for a client without the list."""
    key = str(client_root(client))
    if key not in _LISTS:
        f = Path(key) / LIST_FILE
        if not f.is_file():   # a bundle folder given by itself (macOS …/Documents/Bundles) keeps its list at the top
            f = Path(key) / Path(LIST_FILE).name
        if not f.is_file():
            _LISTS[key] = None
        else:
            names = [a['name'] for a in json.loads(f.read_text(encoding='utf-8')).get('abInfos') or []]
            _LISTS[key] = {plain_bundle_name(n): n for n in names if n.endswith(('.ab', '.bin'))}
    return _LISTS[key]


def _roots(c):
    """The bundle folders of an Arknights_Data folder; a folder that has neither is taken as a bundle folder itself."""
    return [c / d for d in BUNDLE_ROOTS if (c / d).is_dir()] or [c]


def bundle_copies(client, rel):
    """Every file of the current bundle `rel` (a plain name) in a client, the PersistentData copy first ([] without it)."""
    c = client_root(client)
    cur = _current(c)
    name = rel if cur is None else cur.get(plain_bundle_name(rel))
    if name is None:
        return []
    return [p for p in (r / name for r in _roots(c)) if p.is_file()]


def bundle(client, rel):
    """The file of the current bundle `rel` (a plain name) in a client — the PersistentData copy first — or None."""
    return next(iter(bundle_copies(client, rel)), None)


def _matches(rel, pattern):
    from fnmatch import fnmatchcase
    a, b = rel.split('/'), pattern.split('/')
    return len(a) == len(b) and all(fnmatchcase(x, y) for x, y in zip(a, b))


def bundle_glob(client, pattern, copies=False, root_order=False):
    """[(plain name, file)] of the current bundles whose plain name matches the glob `pattern` ('charpack/*.ab',
    'battle/enm_pfb*.ab'; `*` stays within a folder), sorted by name; the PersistentData copy, or with `copies` every copy
    (the PersistentData one first). `root_order`: the bundles whose first copy is in PersistentData first, then the
    StreamingAssets-only ones (each by name) — the order of a walk over one folder after the other."""
    out = _bundle_glob(client_root(client), pattern, copies)
    if root_order:
        roots = _roots(client_root(client))
        first = {}
        for n, f in out:
            first.setdefault(n, next((i for i, r in enumerate(roots) if f.is_relative_to(r)), len(roots)))
        out.sort(key=lambda x: (first[x[0]], x[0]))   # stable: a name's copies keep their order
    return out


def _bundle_glob(c, pattern, copies):
    cur = _current(c)
    if cur is None:
        found = {}
        for r in _roots(c):
            for f in sorted(r.glob(pattern)):
                if f.is_file():
                    found.setdefault(f.relative_to(r).as_posix(), []).append(f)
        names = sorted(found)
        return [(n, f) for n in names for f in (found[n] if copies else found[n][:1])]
    out = []
    for n in sorted(k for k in cur if _matches(k, pattern)):
        files = bundle_copies(c, n)
        out += [(n, f) for f in (files if copies else files[:1])]
    return out


def bundle_files(client, pattern):
    """{plain name: file} of the current bundles matching `pattern`, the PersistentData copy winning, in the order of a
    dict filled from StreamingAssets and then PersistentData: the names StreamingAssets has, then the PersistentData-only
    ones (each by name)."""
    copies = {}
    for rel, f in bundle_glob(client, pattern, copies=True):
        copies.setdefault(rel, []).append(f)
    sa = _roots(client_root(client))[-1]
    in_sa = [r for r, fs in copies.items() if any(f.is_relative_to(sa) for f in fs)]
    return {r: copies[r][0] for r in in_sa + [r for r in copies if r not in in_sa]}


def is_current_bundle(client, path):
    """Whether a file under a client's bundle folders is a current bundle (the list names it; True for a client without
    the list): a walker over the folders skips the others."""
    c = client_root(client)
    cur = _current(c)
    if cur is None:
        return True
    p = Path(path)
    for r in _roots(c):
        try:
            rel = p.relative_to(r).as_posix()
        except ValueError:
            continue
        return cur.get(plain_bundle_name(rel)) == rel
    return True


def kit_only(root=None):
    """<root, default the repository>/data/kit-only.json (tools/build-data.mjs writeKitOnly): {'operators': {charId: record}, 'enemies': {id: record}} —
    the units a kit keeps that no season's data holds (a later table left them out). A tool that reads per unit reads
    these too, so a full run keeps their rows (maintainer decision 2026-12-08: their kits stay, so do their effects)."""
    p = Path(root or ROOT) / 'data/kit-only.json'
    j = json.loads(p.read_text(encoding='utf-8')) if p.exists() else {}
    return {'operators': j.get('operators') or {}, 'enemies': j.get('enemies') or {}}


def enemy_keys(season_new=False):
    """The enemy keys a tool reads (their record keys and the `prefabKey` / `spine` they name): those of data/enemies.json,
    of every season's data/seasons/<id>/enemies.json and of data/kit-only.json (kit_only). `season_new`: only the seasons'
    enemies data/enemies.json lacks (a run that adds a season's new enemies and leaves every row of the current one as it
    is)."""
    def of(path):
        if not path.exists():
            return {}
        j = json.loads(path.read_text(encoding='utf-8'))
        return j.get('enemies', j)
    base = of(ROOT / 'data/enemies.json')
    recs = {}
    for p in sorted((ROOT / 'data/seasons').glob('*/enemies.json')):
        recs.update({k: v for k, v in of(p).items() if not (season_new and k in base)})
    if not season_new:
        recs.update(base)
        recs.update({k: v for k, v in kit_only(ROOT)['enemies'].items() if k not in recs})
    out = set(recs)
    for e in recs.values():
        if isinstance(e, dict):
            for f in ('prefabKey', 'spine'):
                if isinstance(e.get(f), str):
                    out.add(e[f])
    return out


def earlier(path):
    """The JSON table an earlier run wrote at `path`, {} without one."""
    p = Path(path)
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else {}


def kept(old, read, wanted):
    """{id: row} of `old` (the table an earlier run wrote) for the ids in `wanted` that no client read this run, sorted."""
    return {k: old[k] for k in sorted(set(old) & set(wanted) - set(read))}


def kept_all(old, read):
    """{id: row} of `old` for every id not read this run, sorted: an --id run reads only its operators and leaves every
    other row as the earlier run wrote it (even one no data names any more)."""
    return {k: old[k] for k in sorted(set(old) - set(read))}


def skills_of(ids, prefabs):
    """The skill prefab ids of the operators `ids` ({charId: [prefabId, …]}: char_modes.py char_skill_prefabs); an
    operator no data names has none (told on stderr)."""
    out = set()
    for cid in ids:
        if cid not in prefabs:
            print(f'{cid}: in no chess / 선발 data — its skills are not read', file=sys.stderr)
        out.update(p for p in prefabs.get(cid) or [] if isinstance(p, str) and p)
    return out


def failed_exit(failed):
    """The exit code of an extractor that goes on past a unit it cannot read (its old row stays): 1, with the units named in
    one last line, when `failed` holds any — the run's other rows are written either way."""
    if failed:
        print(f'FAILED ({len(failed)}, their old rows kept): {", ".join(failed)}', file=sys.stderr)
    return 1 if failed else 0
