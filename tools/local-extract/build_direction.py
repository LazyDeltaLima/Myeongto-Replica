#!/usr/bin/env python3
"""Which units are placed with a direction, from their prefabs in the local client.

The official prep board asks for a direction only when the dropped unit's build condition says so: the drag state, after a
legal drop on a battle-field tile, reads the dummy's `Character.buildCondition.needSpecifyDirection` and, when it is false
(or the drop is on the hand), places the unit at once facing RIGHT (`_OnDirectionSelected(true, RIGHT)`) without showing
the direction selector — official client (`AutoChessDragState._TryMoveToNextState`). The flag is the prefab root's
serialized `Character._buildCondition.needSpecifyDirection` (`get_buildCondition` combines it with an
`AdditionalBuildCondition`, which has no direction field). No table carries it. 赫默's 医疗探机 and 夜莺's 幻影
have it false, every operator of the pool true.

This script writes tools/assets/local-build-direction.json { "units": { <charId | token_… | trap_…>: 0 | 1 } } — 1 when the
prefab asks for a direction — for every operator (charpack/<charId>.ab), summon and item trap (pkgrps/btl_pfb_tokens_*.ab)
this server's data names; tools/build-data.mjs (buildDirection) gives the units with 0 the record field `noDir: true`.

Usage (from the repo root; --client = an Arknights_Data folder, repeatable — by default the EN client, then the CN one for
what the EN one lacks, client_path.py; a unit neither client has keeps the row of the earlier run):
  .venv-extract/bin/python -I tools/local-extract/build_direction.py [--client <…/Arknights_Data>]… [--id <id>]…
Everything read is (c) Hypergryph; only this flag is kept.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from attack_timing import all_token_ids, charpack  # noqa: E402
from char_modes import load_tree  # noqa: E402
from char_points import token_files  # noqa: E402
from client_path import clients, earlier, kept, kept_all  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'tools/assets/local-build-direction.json'


def data_ids():
    """The operators (chess and 선발 data of every season), the summons and the item traps this server's data names."""
    chars, traps = set(), set()
    for d in [ROOT / 'data', *sorted((ROOT / 'data/seasons').glob('*'))]:
        if (d / 'chess.json').exists():
            ch = json.loads((d / 'chess.json').read_text(encoding='utf-8'))
            chars |= {c.get('charId') for c in (ch.get('chess', ch)).values() if isinstance(c, dict) and c.get('charId')}
        if (d / 'backups.json').exists():
            chars |= set(json.loads((d / 'backups.json').read_text(encoding='utf-8')).get('units') or {})
        if (d / 'items.json').exists():
            it = json.loads((d / 'items.json').read_text(encoding='utf-8'))
            traps |= {i.get('trapId') for i in (it.get('items', it)).values() if isinstance(i, dict) and i.get('trapId')}
    return sorted(c for c in chars if c.startswith('char_')), sorted(all_token_ids()), sorted(traps)


def need_direction(tree, root):
    """1 / 0: the root GameObject's Character `_buildCondition.needSpecifyDirection`, or None without one."""
    rows = [d['_buildCondition'] for gp, d, _ in tree if gp == root and isinstance(d.get('_buildCondition'), dict)]
    if len(rows) > 1:
        sys.exit(f'{root}: {len(rows)} build conditions on the prefab root — read which component the client takes')
    return int(bool(rows[0].get('needSpecifyDirection'))) if rows else None


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--client', action='append', help='an Arknights_Data folder (repeatable; default: EN, then CN — client_path.py)')
    ap.add_argument('--out', default=str(OUT))
    ap.add_argument('--id', action='append', default=[], help='only this unit (repeatable): every other row stays as the earlier run wrote it')
    args = ap.parse_args()
    prev = (earlier(args.out) or {}).get('units') or {}
    chars, tokens, traps = data_ids()
    ids = args.id or [*chars, *tokens, *traps]
    rows = {}
    for client in clients(args.client):
        want = [i for i in ids if i not in rows]
        files = {c: f for c in want if c.startswith('char_') and (f := charpack(client, c))}
        files.update(token_files(client, [i for i in want if not i.startswith('char_')]))
        trees = {}
        for uid, f in files.items():
            if f not in trees:
                trees[f] = load_tree(f)[0]
            v = need_direction(trees[f], uid)
            if v is None:
                sys.exit(f'{uid}: no Character._buildCondition on the root of {f} — read where its prefab keeps it')
            rows[uid] = v
        print(f'{client}: {len(files)} units')
    old = kept_all(prev, rows) if args.id else kept(prev, rows, ids)
    missing = sorted(set(ids) - set(rows) - set(old))
    rows.update(old)
    out = {'$comment': 'tools/local-extract/build_direction.py — 1 when the prefab asks for a direction on placement '
                       '(Character._buildCondition.needSpecifyDirection; docs/rules/ui.md 「방향 없이 놓는 유닛」)',
           'units': dict(sorted(rows.items()))}
    Path(args.out).write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    no = sorted(k for k, v in rows.items() if not v)
    print(f'{len(rows)} units, {len(no)} without a direction step: {", ".join(no)} → {args.out}'
          + (f'; kept from the earlier run: {", ".join(old)}' if old else ''))
    if missing:
        sys.exit('no client has: ' + ', '.join(missing))


if __name__ == '__main__':
    main()
