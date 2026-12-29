#!/usr/bin/env python3
"""The abnormal flags (异常效果) the summons hold from deployment, from their prefabs in the local client, and the
entity category of each prefab's root.

The official client gives a summon its 禁疗 (`AbnormalFlag.HEAL_FREE` 7), 孤立 (`ALLY_TARGET_FREE` 15) and the like through
buffs on its own prefab (pkgrps/btl_pfb_tokens_*.ab; 炎佑 and 规程's walking allies, bond summons built from an enemy,
through their enemy prefabs in battle/enm_pfb*.ab): each buff's `attributes.abnormalFlags`. No table carries them. This
script writes tools/assets/local-token-abnormal.json, which tools/build-data.mjs (tokenAbnormal) turns into data/tokens.json /
data/backups.json `tokens[…].abnormal` (and, for an enemy key, its enemies.json record's `abnormal`):

  { "tokens": { "token_10003_cgbird_bird": { "modes": ["Default"],
                  "held": [ { "at": "Modes/Default/Passive", "buff": "bird_c_healfree", "flags": [7], "mode": "Default" } ],
                  "other": [], "root": { "cls": "Character", "category": null } }, … } }

`held` = the buffs the summon holds from the moment the ability that carries them attaches: a `PassiveBuffAbility` with no
selector of its own (its `_buffs` go on the owner as it attaches) and a `BuffToOwner` that runs on `ON_ATTACHED` (0) with no
extra condition. Where the ability sits says when it attaches: `CommonAbilities/…` and `Trait` always; `Modes/<mode>/…`
while that mode is on (`mode`); `Talents/<k>` / `Talent/<k>` when the summon's talent whose prefabKey is k is unlocked
(`talent`; `Talents/-1` is a skill's slot: `other`). `life` is set when the buff does not last forever (`lifeTimeType` 1 LIMITED, with its `template`).
`other` = the flag-carrying buffs of any other ability (a skill, a trigger, a toggle, an event): held only when something
happens, so never read as held — listed for the reader, with the ability class (`cls`).
A flag-carrying held buff in a place none of the above names stops the run (the build would not know when it holds).
`spShow` = the held buffs (flags or not) whose template runs the node `SpShowBuff` on itself (`_isSelf`): the official HUD
draws such a buff's remaining time ÷ its life on the summon's SP bar (`Unit.SetSpShowedBuff` is called by that node alone;
`Character.get_hudPluginMask`: SP when `_isSkillCountDown`, else SP_CAST) — `countDown` is that field. The templates come
from the public buff_template_data (TEMPLATE_DATA); a held buff whose template it lacks is not listed.
`root` = the unit component on the prefab's root object: its class (`cls`) and its `_category` (`Torappu.Battle.EntityCategory`:
NONE 0, DEFAULT 1, TRAP_OR_ITEM 2, OBSTACLE 4; null when the class has no such field). The client's target checks test
`targetCategory & category` before any other option (`BattleUtil.VerifyTarget`): `Token.get_category` gives the category it
was born with (`Token.OnBorn` copies `_category`; `SwitchTokenCategory` may change it), `RallyPoint.get_category` the one its
state switched to (`SwitchRallyPointCategory`), and a `Unit` without the field (`Character`, `Enemy`) is DEFAULT. tools/build-data.mjs
(tokenCategory) reads it; a root with two components holding `_category`, or with none and no `Character` / `Enemy`, stops the run.

Usage (from the repo root; --client = an Arknights_Data folder, repeatable — by default the EN client, then the CN one for
what the EN one lacks, client_path.py; a summon neither client has keeps the row of the earlier run):
  .venv-extract/bin/python tools/local-extract/token_abnormal.py [--client <…/Arknights_Data>]… [--id token_…]…
The class names come from the client's MonoScript bundles through the CAB index (.cache/fx-cab-index.json for EN,
.cache/fx-cab-index-cn.json for CN: fx_extract.py --build-cab-index); a script the index does not find stops the run.
Everything read is (c) Hypergryph; only these flags are kept.
"""
import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from attack_timing import all_token_ids, enemy_bundles, mode_paths  # noqa: E402
from char_modes import load_tree  # noqa: E402
from char_points import token_files  # noqa: E402
from client_path import client_data_cn, clients, earlier, kept, kept_all  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'tools/assets/local-token-abnormal.json'
CAB_INDEX = {'en': ROOT / '.cache/fx-cab-index.json', 'cn': ROOT / '.cache/fx-cab-index-cn.json'}
# Torappu.LifeType: IMMEDIATELY 0, LIMITED 1, INFINITY 2, CUSTOM 3
LIFE = {0: 'immediately', 1: 'limited', 3: 'custom'}
TALENT = re.compile(r'(?:^|/)Talents?/(-?\d+)(?:/|$)')
# the buff templates (public datasets: tools/build-data.mjs), for the enemies a bond summons to the player's side
TEMPLATE_DATA = [ROOT / '.cache/gamedata-en/battle/buff_template_data.json', ROOT / '.cache/gamedata/battle/buff_template_data.json']
BOND_TEMPLATE = re.compile(r'^act\d+autochess_bond_')


def bond_summon_ids():
    """The bond summons built from an enemy: those data/tokens.json carries (`kind` bondSummon: 炎佑 enemy_9012_acloon) and
    the enemies a 卫戍协议 bond's buff template brings to the player's side (`SummonEnemyWithRuntimeRoute._enemyKey` in an
    `act<n>autochess_bond_…` template: 规程's walking allies, server/sim/content/bonds/walker.js — their enemy records
    carry the row as `abnormal`, tools/build-data.mjs buildEnemies)."""
    ids = set()
    for f in [ROOT / 'data/tokens.json', *sorted((ROOT / 'data/seasons').glob('*/tokens.json'))]:
        toks = json.loads(f.read_text(encoding='utf-8'))
        ids |= {k for k, v in (toks.get('tokens', toks)).items() if isinstance(v, dict) and v.get('kind') == 'bondSummon'}

    def summoned(o):
        if isinstance(o, dict):
            if 'SummonEnemyWithRuntimeRoute' in str(o.get('$type', '')) and o.get('_enemyKey'):
                yield o['_enemyKey']
            for v in o.values():
                yield from summoned(v)
        elif isinstance(o, list):
            for v in o:
                yield from summoned(v)
    for f in TEMPLATE_DATA:
        if f.exists():
            for k, t in json.loads(f.read_text(encoding='utf-8')).items():
                if BOND_TEMPLATE.match(k):
                    ids |= set(summoned(t))
    return sorted(ids)


def enemy_files(client, ids):
    """{ enemy key: its battle/enm_pfb*.ab } by the root names of each bundle's prefabs."""
    import aklz4  # noqa: F401
    import UnityPy
    out, want = {}, set(ids)
    for f in enemy_bundles(client).values():
        for o in UnityPy.load(str(f)).objects:
            if o.type.name == 'GameObject':
                n = o.read().m_Name
                if n in want and n not in out:
                    out[n] = f
        if want <= set(out):
            break
    return out


class Scripts:
    """The class name of a MonoBehaviour's m_Script, read from the MonoScript bundle the CAB index names."""

    def __init__(self, client, index_path):
        self.client = Path(client)
        self.index_path = index_path
        self.index = json.loads(Path(index_path).read_text(encoding='utf-8')) if Path(index_path).exists() else {}
        self.lower = {k.lower(): v for k, v in self.index.items()}
        self.objs = {}

    def externals(self, bundle):
        import aklz4  # noqa: F401
        import UnityPy
        env = UnityPy.load(str(bundle))
        af = next(iter(env.assets))
        return [e.path.split('/')[-1] for e in af.externals]

    def name(self, externals, ref):
        fid, pid = ref.get('m_FileID'), ref.get('m_PathID')
        if not fid or fid > len(externals):
            sys.exit(f'a script reference ({fid}, {pid}) outside the bundle\'s externals')
        cab = externals[fid - 1]
        if cab not in self.objs:
            import aklz4  # noqa: F401
            import UnityPy
            rel = self.lower.get(cab.lower())
            p = self.client / rel if rel else None
            if not p or not p.exists():
                sys.exit(f'{cab}: {"not in" if not rel else "gone from the folder named by"} the CAB index {self.index_path} — '
                         'rebuild it: fx_extract.py --game <Arknights_Data> --build-cab-index <that file>')
            self.objs[cab] = {o.path_id: o for o in UnityPy.load(str(p)).objects if o.type.name == 'MonoScript'}
        o = self.objs[cab].get(pid)
        if o is None:
            sys.exit(f'script {pid} not in {cab}')
        return o.read_typetree()['m_ClassName']


def flagged(buffs):
    """The buffs of a `_buffs` list that carry abnormal flags."""
    return [b for b in buffs if isinstance(b, dict) and ((b.get('attributes') or {}).get('abnormalFlags') or [])]


def held_by_owner(cls, d):
    """Whether the ability's buffs go on its owner as it attaches."""
    if cls == 'PassiveBuffAbility':
        return not (d.get('_selector') or {}).get('m_PathID')
    if cls == 'BuffToOwner':
        return d.get('_runActionOnEvent') == 0 and not d.get('_extraCondition')
    return False


def place(rel):
    """{mode?, talent?} of an ability path under the prefab root, or None when it is no place this script knows."""
    out = {}
    parts = rel.split('/')
    if parts[0] == 'Modes' and len(parts) > 2:
        out['mode'] = parts[1]
    m = TALENT.search(rel)
    if m:
        out['talent'] = m.group(1)
    if out or rel == 'Trait' or rel.startswith('CommonAbilities/') or '/CommonAbilities/' in rel:
        return out
    return None


_SP_SHOW = None


def sp_show_templates():
    """{templateKey: _isSkillCountDown} of the buff templates whose actions run `SpShowBuff` on the buff itself."""
    global _SP_SHOW
    if _SP_SHOW is None:
        _SP_SHOW = {}

        def nodes(o):
            if isinstance(o, dict):
                if 'Nodes+SpShowBuff,' in str(o.get('$type', '')):
                    yield o
                for v in o.values():
                    yield from nodes(v)
            elif isinstance(o, list):
                for v in o:
                    yield from nodes(v)
        for f in TEMPLATE_DATA:
            if f.exists():
                for k, t in json.loads(f.read_text(encoding='utf-8')).items():
                    if k in _SP_SHOW:
                        continue
                    own = [n for n in nodes(t.get('eventToActions') or {}) if n.get('_isSelf') and not n.get('_spShowBuffKey')]
                    if own:
                        _SP_SHOW[k] = bool(own[0].get('_isSkillCountDown'))
    return _SP_SHOW


def root_unit(tid, sub, externals, scripts):
    """{cls, category} of the unit component on the prefab's root object (the module docstring's `root`)."""
    comps = [(scripts.name(externals, d.get('m_Script') or {}), d) for gp, d, _ in sub if gp == tid]
    held = [(c, d['_category']) for c, d in comps if '_category' in d]
    if len(held) > 1:
        sys.exit(f'{tid}: two root components hold `_category` ({", ".join(c for c, _ in held)}) — read which one the unit is')
    if held:
        return {'cls': held[0][0], 'category': held[0][1]}
    units = [c for c, _ in comps if c in ('Character', 'Enemy')]
    if len(units) != 1:
        sys.exit(f'{tid}: no root component holds `_category` and the root has {len(units)} Character / Enemy components '
                 f'({", ".join(c for c, _ in comps)}) — read its class\'s get_category')
    return {'cls': units[0], 'category': None}


_MINUS_ONE = None


def own_talent_keyed_minus_one(tid):
    """Whether the summon's own talent has the prefab key -1 in character_table: `Talents/-1` is then that talent, not a skill's slot
    (谬因's 中继器: its life buff)."""
    global _MINUS_ONE
    if _MINUS_ONE is None:
        table = json.loads((ROOT / '.cache/gamedata/excel/character_table.json').read_text(encoding='utf-8'))
        _MINUS_ONE = {k for k, c in table.items() if k.startswith('token_') and any(str(q.get('prefabKey')) == '-1' for t in (c.get('talents') or []) for q in (t.get('candidates') or []))}
    return tid in _MINUS_ONE


def entry(tid, tree, externals, scripts):
    sub = [x for x in tree if x[0] == tid or x[0].startswith(tid + '/')]
    modes = [p.rsplit('/', 1)[-1] for p in (mode_paths(sub) or [])]
    held, other, sp_show = [], [], []
    shows = sp_show_templates()
    for gp, d, _ in sub:
        bl = d.get('_buffs')
        if not isinstance(bl, list):
            continue
        shown = [b for b in bl if isinstance(b, dict) and b.get('templateKey') in shows]
        if shown:
            rel = gp[len(tid) + 1:]
            where = place(rel)
            if held_by_owner(scripts.name(externals, d.get('m_Script') or {}), d) and where is not None and (where.get('talent') != '-1' or own_talent_keyed_minus_one(tid)):
                for b in shown:
                    sp_show.append({'at': rel, 'buff': b.get('buffKey'), 'template': b['templateKey'],
                                    'countDown': shows[b['templateKey']], **where})
        if not flagged(bl):
            continue
        rel = gp[len(tid) + 1:]
        cls = scripts.name(externals, d.get('m_Script') or {})
        for b in flagged(bl):
            row = {'at': rel, 'buff': b.get('buffKey'), 'flags': sorted(b['attributes']['abnormalFlags'])}
            where = place(rel)
            # `Talents/-1` is the skill's slot (attached by a skill, as an operator's charpack `Talents/-1`), no talent
            if not held_by_owner(cls, d) or (where or {}).get('talent') == '-1':
                other.append({**row, 'cls': cls})
                continue
            if where is None:
                sys.exit(f'{tid}: the held buff {row["buff"]} {row["flags"]} sits at {rel}, a place this script does not know '
                         '(CommonAbilities / Trait / Modes/<mode> / Talents/<k>) — read when it attaches and add the place')
            life = LIFE.get(b.get('lifeTimeType'))
            if life:
                where = {**where, 'life': life, 'template': b.get('templateKey')}
            held.append({**row, **where})
    return {'modes': modes, 'held': held, 'other': other, **({'spShow': sp_show} if sp_show else {}),
            'root': root_unit(tid, sub, externals, scripts)}


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--client', action='append', help='an Arknights_Data folder (repeatable; default: EN, then CN — client_path.py)')
    ap.add_argument('--out', default=str(OUT))
    ap.add_argument('--id', action='append', default=[], help='only this summon (repeatable): every other row stays as the earlier run wrote it')
    args = ap.parse_args()
    prev = (earlier(args.out) or {}).get('tokens') or {}
    ids = args.id or [*all_token_ids(), *bond_summon_ids()]
    cn = client_data_cn()
    rows = {}
    for client in clients(args.client):
        kind = 'cn' if cn and Path(client).resolve() == Path(cn).resolve() else 'en'
        scripts = Scripts(client, CAB_INDEX[kind])
        want = [t for t in ids if t not in rows]
        files = {**token_files(client, [t for t in want if t.startswith('token_')]),
                 **enemy_files(client, [t for t in want if not t.startswith('token_')])}
        trees, exts = {}, {}
        for tid, f in files.items():
            if f not in trees:
                trees[f] = load_tree(f)[0]
                exts[f] = scripts.externals(f)
            rows[tid] = entry(tid, trees[f], exts[f], scripts)
        print(f'{client}: {len(files)} summons')
    old = kept_all(prev, rows) if args.id else kept(prev, rows, ids)
    for t in sorted(set(ids) - set(rows) - set(old)):
        print('missing', t, file=sys.stderr)
    rows.update(old)
    out = {'$comment': 'tools/local-extract/token_abnormal.py — the abnormal flags each summon\'s prefab gives it and its root\'s entity category (docs/rules/sim.md 「치료 금지와 孤立」)',
           'tokens': dict(sorted(rows.items()))}
    Path(args.out).write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    n = sum(1 for r in rows.values() if r['held'])
    print(f'{len(rows)} summons ({n} with held flags) → {args.out}' + (f'; kept from the earlier run: {", ".join(old)}' if old else ''))


if __name__ == '__main__':
    main()
