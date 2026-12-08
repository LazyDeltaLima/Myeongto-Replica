#!/usr/bin/env python3
"""How soon each stealthy enemy's 隐匿 comes back after a block ends, from its prefab in the local client.

The official client gives an enemy its 隐匿 by a `ToggleablePassiveBuffAbility` on its prefab (battle/enm_pfb*.ab) whose
buff carries `AbnormalFlag.INVISIBLE` (9) in `attributes.abnormalFlags`. The ability's `_checker` turns it off and on:
an `AdvancedCompoundToggleChecker` with `_disableWhenBlocked` switches it off every tick the enemy is blocked and moves
its next active time to now + `restoreDelay` (`Checker.UpdateNextActiveTime`); unblocked, it switches back on the first
tick the battle time reaches that time (`AdvancedCompoundToggleChecker.OnTick`). `restoreDelay` is the checker's
`LoadData`: the ability blackboard's `delay`, else the prefab's `_restoreDelay` — 3 for most (PRTS 作战机制 §隐匿 「不被阻挡的
3秒后重新进入隐匿」), 0 or 1 where the enemy page says 「隐匿（解除阻挡N秒后恢复）」. No table carries it. This script writes
tools/assets/local-enemy-stealth.json, which tools/build-data.mjs (enemyStealth) turns into the enemies.json `stealth`:

  { "enemies": { "enemy_2034_sythef": { "at": "Talents/Combat", "node": "Combat", "delay": 0 }, … } }

`at` is where the ability sits under the prefab root, `node` its object's name (the prefix of its talent blackboard
keys: a talent bb `<node>.delay` stands for the blackboard's `delay`), `delay` the prefab's `_restoreDelay`. A prefab
whose 隐匿 abilities differ in node or delay, or whose 隐匿 checker is another class, stops the run (the build would not
know which one holds).

Usage (from the repo root; --client = an Arknights_Data folder, repeatable — by default the EN client, then the CN one for
what the EN one lacks, client_path.py; an enemy neither client has keeps the row of the earlier run):
  .venv-extract/bin/python tools/local-extract/enemy_stealth.py [--client <…/Arknights_Data>]…
The class names come from the client's MonoScript bundles through the CAB index (.cache/fx-cab-index.json for EN,
.cache/fx-cab-index-cn.json for CN: fx_extract.py --build-cab-index). Everything read is (c) Hypergryph; only these
numbers are kept.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from attack_timing import enemy_bundles  # noqa: E402
from char_modes import load_tree  # noqa: E402
from client_path import client_data_cn, clients, earlier, enemy_keys, kept  # noqa: E402
from token_abnormal import CAB_INDEX, Scripts  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'tools/assets/local-enemy-stealth.json'
INVISIBLE = 9   # Torappu.AbnormalFlag.INVISIBLE
CHECKER = 'AdvancedCompoundToggleChecker'


def invisible(d):
    """Whether a ToggleablePassiveBuffAbility typetree gives a buff with INVISIBLE."""
    return any(INVISIBLE in ((b.get('attributes') or {}).get('abnormalFlags') or []) for b in d.get('_buffs') or [])


def entry(root, tree, ext, scripts):
    """The row of one prefab root, or None when it has no 隐匿 toggle."""
    by_pid = {pid: (gp, d) for gp, d, pid in tree}
    rows = []
    for gp, d, _ in tree:
        if not (gp == root or gp.startswith(root + '/')) or not isinstance(d.get('_checker'), dict) or not invisible(d):
            continue
        ck = by_pid.get(d['_checker'].get('m_PathID'))
        cls = ck and scripts.name(ext, ck[1].get('m_Script') or {})
        if cls != CHECKER or not isinstance(ck[1].get('_restoreDelay'), (int, float)):
            sys.exit(f'{gp}: a 隐匿 toggle whose checker is {cls or "missing"}, not {CHECKER} with `_restoreDelay` — '
                     'read how it restores and teach this script (docs/rules/sim.md 「은신이 돌아오는 시간」)')
        if not ck[1].get('_disableWhenBlocked'):
            continue   # a 隐匿 no block lifts: nothing restores after a block
        at = gp[len(root) + 1:]
        rows.append({'at': at, 'node': at.split('/')[-1], 'delay': round(float(ck[1]['_restoreDelay']), 4)})
    if not rows:
        return None
    if any((r['node'], r['delay']) != (rows[0]['node'], rows[0]['delay']) for r in rows):
        sys.exit(f'{root}: 隐匿 toggles that differ in node or delay ({rows}) — the build keeps one per enemy')
    return rows[0]


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--client', action='append', help='an Arknights_Data folder (repeatable; default: EN, then CN — client_path.py)')
    ap.add_argument('--out', default=str(OUT))
    args = ap.parse_args()
    prev = (earlier(args.out) or {}).get('enemies') or {}
    wanted = enemy_keys()
    cn = client_data_cn()
    rows, seen = {}, set()
    for client in clients(args.client):
        kind = 'cn' if cn and Path(client).resolve() == Path(cn).resolve() else 'en'
        scripts = Scripts(client, CAB_INDEX[kind])
        n = 0
        for f in enemy_bundles(client).values():
            tree = load_tree(f)[0]
            roots = {gp.split('/')[0] for gp, _, _ in tree} & (wanted - seen)
            if not roots:
                continue
            ext = scripts.externals(f)
            for root in sorted(roots):
                seen.add(root)
                n += 1
                row = entry(root, tree, ext, scripts)
                if row:
                    rows[root] = row
        print(f'{client}: {n} enemy prefabs')
    old = kept(prev, rows, wanted - seen)
    rows.update(old)
    out = {'$comment': 'tools/local-extract/enemy_stealth.py — how soon each stealthy enemy\'s 隐匿 comes back after a block ends (docs/rules/sim.md 「은신이 돌아오는 시간」)',
           'enemies': dict(sorted(rows.items()))}
    Path(args.out).write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'{len(rows)} stealthy enemies → {args.out}' + (f'; kept from the earlier run: {", ".join(old)}' if old else ''))


if __name__ == '__main__':
    main()
