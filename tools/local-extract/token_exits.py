#!/usr/bin/env python3
"""How an operator's summons leave when the operator itself leaves the field, from the operator's and its skills' prefabs in
the local client.

The client takes no summon away with its host (`Character.OnFinish`, `BattleController.OnCharacterFinished` recycle the cards
only): a summon leaves with its operator when a buff the operator holds runs `KillTokens` (a death) or `WithdrawTokens` (a
death with `_switchToDeadState`, else gone silently) on ON_OWNER_FINISH — the template `die_to_kill_token`, or one of its own
(`necras_t_1[withdraw]`, `siege2_s_3[kill_token]` …) — or on ON_BUFF_FINISH of a buff without a life (`angel2_s_3[card_eff]`):
it ends with its owner alone (`BuffContainer.OnOwnerFinish` → `Clear`). No table says which operators hold one. This script writes
tools/assets/local-token-exits.json, which tools/build-data.mjs (tokenLeaves) turns into the summons' `leavesWithOwner`:

  { "tokens": { "token_10017_skadi2_dedant": { "owner": "char_1012_skadi2", "exit": "dead",
                  "by": [ { "prefab": "char_1012_skadi2", "at": "PassiveAbilities/DieToKillToken", "template": "die_to_kill_token" } ] },
                "token_10003_cgbird_bird": { "owner": "char_179_cgbird", "exit": null, "by": [] }, … } }

`exit` covers every summon of the operator, as both nodes take every one of its tokens; a node that filters them
(`_checkContainsBuff`, `_checkModes`), and an operator whose buffs disagree, stop the run. `exit` null: they stay until their own
end. A buff with a life that takes them as it ends (`nearl2_s_3`, `kazema_s_2`, `slent2_s_2`) is its kit's skill end, not listed here.

Usage (from the repo root; --client = an Arknights_Data folder, repeatable — by default the EN client, then the CN one for
what the EN one lacks, client_path.py; an operator neither has keeps the rows of the earlier run):
  .venv-extract/bin/python tools/local-extract/token_exits.py [--client <…/Arknights_Data>]… [--id char_…]…
Everything read is (c) Hypergryph; only the exit and the buff's place are kept.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from char_modes import buff_templates, char_skill_prefabs, load_tree, skill_bundle, token_records  # noqa: E402
from client_path import bundle, clients, earlier, kept_all  # noqa: E402

OUT = Path(__file__).resolve().parents[2] / 'tools/assets/local-token-exits.json'
BUFF_FINISH, OWNER_FINISH = 1, 4  # Buff.Event.ON_BUFF_FINISH / ON_OWNER_FINISH (the template's eventToActions keys)
INFINITY = 2  # Torappu.LifeType


def template_exit(key, events, event):
    """'dead' | 'silent' | 'some' (a filtered node) | None: how the template's `event` takes its owner's summons."""
    out = set()

    def walk(o):
        if isinstance(o, dict):
            node = str(o.get('$type', '')).split(',')[0].rsplit('+', 1)[-1]
            if node in ('KillTokens', 'WithdrawTokens'):
                out.add('some' if o.get('_checkContainsBuff') or o.get('_checkModes') else 'dead' if node == 'KillTokens' or o.get('_switchToDeadState') else 'silent')
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(events.get(event) or [])
    if len(out) > 1:
        sys.exit(f'{key}: kills and withdraws the summons in one event')
    return next(iter(out), None)


def template_keys(o):
    """(template, whether the buff lasts until its owner leaves) of every buff a component names."""
    if isinstance(o, dict):
        k = o.get('templateKey')
        if isinstance(k, str) and k:
            yield k, o.get('lifeTimeType') == INFINITY
        for v in o.values():
            yield from template_keys(v)
    elif isinstance(o, list):
        for v in o:
            yield from template_keys(v)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--client', action='append', help='an Arknights_Data folder (repeatable; default: EN, then CN — client_path.py)')
    ap.add_argument('--out', default=str(OUT))
    ap.add_argument('--id', action='append', default=[], help='only the summons of this operator (repeatable): every other row stays as the earlier run wrote it')
    args = ap.parse_args()
    owners = {t: c for t, c in token_records()[3].items() if t.startswith('token_') and (not args.id or c in args.id)}
    if args.id:   # an operator being added: build-data stops on its summon until this table has the row, so no built record names its owner yet
        chars = json.loads((Path(__file__).resolve().parents[2] / '.cache/gamedata/excel/character_table.json').read_text(encoding='utf-8'))
        for c in args.id:
            for t in (chars.get(c) or {}).get('displayTokenDict') or {}:
                owners.setdefault(t, c)
    prefabs = char_skill_prefabs()
    by, read = {}, set()
    for client in clients(args.client):
        templates = buff_templates(client)
        exits = {at: {k: e for k, ev in templates.items() if (e := template_exit(k, ev, at))} for at in (OWNER_FINISH, BUFF_FINISH)}
        mine = {}
        for cid in sorted(set(owners.values()) - read):
            path = bundle(client, f'charpack/{cid}.ab')
            if not path:
                continue
            read.add(cid)
            mine.update({p: cid for p in prefabs.get(cid) or [] if p})
            mine[cid] = cid
            scan(load_tree(str(path))[0], {cid: cid}, exits, by)
        sk = skill_bundle(client)
        if sk and mine:
            scan(load_tree(str(sk))[0], mine, exits, by)
        print(f'{client}: {len(set(mine.values()))} operators')
    out = {}
    for tid, cid in sorted(owners.items()):
        if cid not in read:
            continue
        rows = by.get(cid) or []
        if len({r['exit'] for r in rows}) > 1:
            sys.exit(f'{cid}: its buffs disagree on how the summons leave: {rows}')
        if rows and rows[0]['exit'] == 'some':
            sys.exit(f'{cid}: {rows[0]["template"]} takes only some of the summons — one exit per operator cannot say which')
        out[tid] = {'owner': cid, 'exit': rows[0]['exit'] if rows else None, 'by': [{k: r[k] for k in ('prefab', 'at', 'template')} for r in rows]}
    old = kept_all(earlier(args.out).get('tokens') or {}, out)
    missing = sorted(set(owners) - set(out) - set(old))
    if missing:
        sys.exit(f'no client has the operator of {", ".join(missing)}')
    out.update(old)
    Path(args.out).write_text(json.dumps({'tokens': out}, ensure_ascii=False, indent=1, sort_keys=True) + '\n', encoding='utf-8')
    print(f'{len(out) - len(old)} summons read -> {args.out}' + (f'; {len(old)} rows kept' if old else ''))


def scan(tree, roots, exits, by):
    """Add to `by` ({charId: [row]}) the buffs of the prefabs `roots` ({prefab: charId}) whose template is in `exits`."""
    for gp, d, _pid in tree:
        root, _, at = gp.partition('/')
        cid = roots.get(root)
        if not cid:
            continue
        for k, held in template_keys(d):
            how = exits[OWNER_FINISH].get(k) or (exits[BUFF_FINISH].get(k) if held else None)
            row = {'prefab': root, 'at': at, 'template': k, 'exit': how}
            rows = by.setdefault(cid, [])
            if how and row not in rows:
                rows.append(row)


if __name__ == '__main__':
    main()
