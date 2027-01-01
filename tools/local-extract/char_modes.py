#!/usr/bin/env python3
"""Operator attack modes from the local client (local patch, docs/LOCAL-PATCH.md 「스킬 모드 효과음」).

The official client sounds an operator's attacks through its attack mode: a bank `battle.<EVENT>.<charId>.attack.<n>`
where n is the mode's index in the character prefab's `_modes` list (charpack/char_*.ab: Default = 0, then the skill
modes in prefab order, e.g. 维什戴尔 [Default, S2, S2_Overload, S3] → S3's attacks sound `attack.3`). Which skill a mode
belongs to is in its name (`S<n>` + optional suffix), unless the skill's own prefab says otherwise: `skillMode`
[mode | null per skill] from the switch_mode buff in battle/prefabs/[uc]skills.ab (莫斯提马 [Default, S2]: S3 → 1); `skillEnd` [mode | null
per skill] = the mode the skill's buff switches to as it ends (config/buff_template_holder.ab, 蒂比 S2 → S2_Landing). `noRestart` [[mode, …]
per skill] = the modes its buffs switch to without restarting the operator's state machine (skill_no_restarts). audio_data.json does not carry this order, so the asset plan
(tools/assets/plan.mjs) reads it from tools/assets/local-char-modes.json, which this script writes — with the projectile
keys each mode's attack fires (`_projectileKey` under Modes/<name>/: a ranged mode's impact sound is its projectile's bank
`battle.ON_PROJECTILE_HIT.<key>`):
  { "char_1035_wisdel": { "modes": ["Default", "S2", "S2_Overload", "S3"],
                          "proj": [["projectile_chr_wisdel_default"], ["projectile_chr_wisdel_s2"], …] }, … }
`height` = the graphic-holder height moves (height_moves, and a skill prefab's chant-end ones: skill_lift_moves), `heightHigh` a
skill's high-ground height (skill_heights), `ammoEnd` when an ammo skill ends once its last bullet is shot (skill_ammo_ends) and `defaultMode` [mode | null per skill] a skill prefab's default mode
(skill_lift_moves), which tools/build-data.mjs opLift turns into the records' `lift` (docs/rules/render.md 「이륙 높이」).

Usage (from the repo root; --client = the EN client's Arknights_Data folder):
  .venv-extract/bin/python tools/local-extract/char_modes.py [--client <…/Arknights_Data>] [--id char_…]…
Without --id every operator of data/chess.json (and of every other season's data/seasons/<id>/chess.json) + the 선발 picks of
data/backups.json + the seasons' pre-table units (pre_table_operators). Everything is (c) Hypergryph; private fan use only.
"""
import argparse
import functools
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'tools/assets/local-char-modes.json'
# the effect bindings for the game's effect layer (render/fxgame.js), beside the extracted effects (git-ignored like them)
FX_OUT = ROOT / 'public/assets/local/fx/modes.json'
from client_path import bundle, bundle_copies, client_data, failed_exit, kit_only  # noqa: E402
DEFAULT_CLIENT = client_data()  # SP_CLIENT / .env / .client (client_path.py); --client overrides


def diy_operators():
    """{charId: [skill prefabId, …]} of the 自选 operators — local patch (2026-10-08, maintainer's request): upstream 0.2.0 moved
    them from data/diy.json (gone) to data/backups.json `diy.operators` (the picks) with their forms under `units.<charId>.forms`
    (`'<phase>/<level>/<skillLevel>/<equip>'` → { skills }), so the 선발 operators (왕, 첸 더 던스트릭, 위셔델 …) were left out of
    every run since the merge and kept their pre-merge bindings. Skill order of the first form that lists skills."""
    path = ROOT / 'data/backups.json'
    if not path.exists():
        return {}
    d = json.loads(path.read_text(encoding='utf-8'))
    ops = (d.get('diy') or {}).get('operators') or {}
    units = d.get('units') or {}
    out = {}
    for cid in ops:
        if not (isinstance(cid, str) and cid.startswith('char_')):
            continue
        forms = (units.get(cid) or {}).get('forms') or {}
        sk = next((f['skills'] for f in forms.values() if isinstance(f, dict) and isinstance(f.get('skills'), list) and f['skills']), [])
        out[cid] = [x.get('prefabId') or x.get('skillId') for x in sk if isinstance(x, dict)]
    return out


def pre_table_operators():
    """{charId: [skill prefabId, …]} of the units every season's data/seasons/<id>/backups.json marks `preTable` (tools/build-data.mjs
    PRE_TABLE_PIECES: an operator a season's coming update adds, built before its chess record exists — 镜匠 char_4169_caledo).
    No chess record and no 선발 pick names them, so without this no run read their charpack, skills or timing."""
    out = {}
    for path in sorted((ROOT / 'data/seasons').glob('*/backups.json')):
        units = json.loads(path.read_text(encoding='utf-8')).get('units') or {}
        for cid, u in units.items():
            if not (isinstance(cid, str) and cid.startswith('char_') and isinstance(u, dict) and u.get('preTable')) or cid in out:
                continue
            forms = u.get('forms') or {}
            sk = next((f['skills'] for f in forms.values() if isinstance(f, dict) and isinstance(f.get('skills'), list) and f['skills']), [])
            out[cid] = [x.get('prefabId') or x.get('skillId') for x in sk if isinstance(x, dict)]
    return out


def kit_only_operators():
    """{charId: [skill prefabId, …]} of the operators only a kit keeps (data/kit-only.json, client_path.py kit_only: a later
    table left them out — 2026-12-02 鼠 char_4221_ju, 乌有 char_455_nothin). No chess record and no backups.json unit names
    them, so without this a full run dropped their rows (maintainer decision 2026-12-08: their kits stay, so do their effects)."""
    return {cid: [x.get('prefabId') or x.get('skillId') for x in (u.get('skills') or []) if isinstance(x, dict)]
            for cid, u in kit_only(ROOT)['operators'].items() if isinstance(cid, str) and cid.startswith('char_') and isinstance(u, dict)}


def backup_operators():
    """The operators fought from a backups.json unit and not from a chess record: the 선발 picks, then the seasons' pre-table
    units — and the operators only a kit keeps (kit_only_operators), read the same way."""
    out = diy_operators()
    for cid, sk in [*pre_table_operators().items(), *kit_only_operators().items()]:
        out.setdefault(cid, sk)
    return out


def standin_operators():
    """{charId: [skill prefabId, …]} of the 补位 stand-ins (预备干员 and the 卫戍协议 pieces fielded for a chess nobody owns: the
    units of every backups.json with a `standsIn`) in no list above: fought with like any operator, so in the pool of every tool
    (pool_char_ids, char_skill_prefabs)."""
    pool, out = {**backup_operators()}, {}
    pool.update({body_id(c): None for c in chess_records()})
    for path in [ROOT / 'data/backups.json', *sorted((ROOT / 'data/seasons').glob('*/backups.json'))]:
        if not path.exists():
            continue
        for cid, u in (json.loads(path.read_text(encoding='utf-8')).get('units') or {}).items():
            if cid in pool or not (isinstance(u, dict) and u.get('standsIn')):
                continue
            sk = out.setdefault(cid, [])
            for f in (u.get('forms') or {}).values():
                sk.extend(p for x in f.get('skills') or [] if (p := x.get('prefabId') or x.get('skillId')) and p not in sk)
    return out


def chess_records():
    """The chess records of data/chess.json, then of every other 卫戍协议 season's data/seasons/<id>/chess.json
    (tools/build-data.mjs --season: a season's own file, written only when it differs) — a chess only a season being
    built has is extracted like the current season's. The current season's come first (its skill order wins)."""
    for path in [ROOT / 'data/chess.json', *sorted((ROOT / 'data/seasons').glob('*/chess.json'))]:
        if not path.exists():
            continue
        d = json.loads(path.read_text(encoding='utf-8'))
        recs = d.get('chess', d) if isinstance(d, dict) else d
        yield from (c for c in (recs.values() if isinstance(recs, dict) else recs) if isinstance(c, dict))


def body_id(c):
    """The character a chess record is drawn and fought with: its character template when it names one (`tmplId`: 阿米娅's 医疗
    form char_1037_amiya3 — tools/build-data.mjs buildChess), else its `charId`. The client keys that body's charpack, effects,
    skills and art by the template's id, so every tool reads a chess by this id."""
    t = c.get('tmplId')
    return t if isinstance(t, str) and t.startswith('char_') else c.get('charId')


def pool_char_ids():
    """The operators this server fields: every season's chess, the 선발 picks and what backup_operators adds, the stand-ins."""
    ids = set(backup_operators()) | set(standin_operators())
    for c in chess_records():
        b = body_id(c)
        if isinstance(b, str) and b.startswith('char_'):
            ids.add(b)
    return sorted(ids)


def skill_durations():
    """{skill prefabId: table duration} (every season's chess, then the 自选 picks' forms of data/backups.json and the seasons'
    pre-table units and stand-ins): > 0 a timed skill,
    0 / -1 none (an instant cast, charges, the next attack)."""
    out = {}
    skills = [s for c in chess_records() for s in c.get('skills') or []]
    # (the seasons' pre-table units too: pre_table_operators)
    for path in [ROOT / 'data/backups.json', *sorted((ROOT / 'data/seasons').glob('*/backups.json'))]:
        if not path.exists():
            continue
        for cid, u in (json.loads(path.read_text(encoding='utf-8')).get('units') or {}).items():
            if path.parent.name != 'data' and not (isinstance(u, dict) and (u.get('preTable') or u.get('standsIn'))):
                continue
            for f in ((u or {}).get('forms') or {}).values():
                skills += (f.get('skills') or []) if isinstance(f, dict) else []
    # (the operators only a kit keeps: their official skills, data/kit-only.json)
    for u in kit_only(ROOT)['operators'].values():
        skills += (u.get('skills') or []) if isinstance(u, dict) else []
    for s in skills:
        if isinstance(s, dict) and isinstance(s.get('duration'), (int, float)):
            out.setdefault(s.get('prefabId') or s.get('skillId'), s['duration'])
    return out


def char_skill_prefabs():
    """{charId: [skill prefabId, …]} in skill order (every season's chess — chess_records, by its body_id —, then the 선발 picks of data/backups.json
    and the seasons' pre-table units: backup_operators; then the stand-ins: standin_operators)."""
    out = {}
    for c in chess_records():
        b = body_id(c)
        if not isinstance(b, str) or b in out:
            continue
        sk = c.get('skills')
        if isinstance(sk, list) and sk:
            out[b] = [s.get('prefabId') or s.get('skillId') for s in sk if isinstance(s, dict)]
    for cid, sk in [*backup_operators().items(), *standin_operators().items()]:
        if cid not in out and sk:
            out[cid] = sk
    return out


SKILL_MODE_NAME = re.compile(r'^S(?:k|kill)?\d')  # shared/skill-modes.js skillModeIndex: S2, Sk2, Skill2 (奥尔佳)


def skill_bundle(client):
    """battle/prefabs/[uc]skills.ab of an Arknights_Data folder (the hot-update copy under PersistentData first), or None."""
    return bundle(client, 'battle/prefabs/[uc]skills.ab')


def skills_tree(client):
    """[(GameObject path, MonoBehaviour)] of the skill bundle (the skill prefabs; ~1 min to read), [] without it."""
    path = skill_bundle(client)
    return load_tree(str(path))[0] if path else []


def skill_switch_modes(tree):
    """{skill prefabId: mode index} — the mode a skill's own buff switches to (templateKey switch_mode*, blackboard
    `mode`) in battle/prefabs/[uc]skills.ab. Only skills with one such value."""
    found = {}

    def walk(o, sid):
        if isinstance(o, dict):
            tk = o.get('templateKey')
            if isinstance(tk, str) and 'switch_mode' in tk:
                for b in o.get('blackboard') or []:
                    if isinstance(b, dict) and b.get('key') == 'mode':
                        found.setdefault(sid, set()).add(int(b['value']))
            for v in o.values():
                walk(v, sid)
        elif isinstance(o, list):
            for v in o:
                walk(v, sid)

    for gp, d, _pid in tree:
        walk(d, gp.split('/')[0])
    return {k: next(iter(v)) for k, v in found.items() if len(v) == 1}


BUFF_FINISH = 1  # Buff.Event.ON_BUFF_FINISH (the template's eventToActions key)


def buff_templates(client):
    """{templateKey: {event: [action node, …]}} of config/buff_template_holder.ab (PersistentData first), {} without it.
    The nodes are the `$type`-tagged JSON of each event's SerializedState."""
    import aklz4  # noqa: F401  (registers the LZ4AK decoder)
    import UnityPy
    out = {}
    for f in bundle_copies(client, 'config/buff_template_holder.ab'):
        for o in UnityPy.load(str(f)).objects:
            if o.type.name != 'MonoBehaviour':
                continue
            for t in o.read_typetree().get('_templates') or []:
                key = t.get('templateKey')
                if not isinstance(key, str) or key in out:
                    continue
                ev = {}
                for it in (t.get('eventToActions') or {}).get('_items') or []:
                    try:
                        ev[it['key']] = json.loads((it.get('value') or {}).get('SerializedState') or '[]')
                    except (KeyError, TypeError, ValueError):
                        pass
                out[key] = ev
        break
    return out


def skill_end_modes(tree, templates):
    """{skill prefabId: mode index} — 2026-10-29, official client: the mode a skill's own buff switches its owner to as
    it ends (a SwitchMode node with a fixed `_modeIndex` > 0 in the ON_BUFF_FINISH actions of a template its prefab names):
    蒂比 tippi_s_2[switch_mode] → S2_Landing, 蕾缪安 lemuen_s_3 → S3_End. That mode's attack runs at once (its landing / closing
    clip), so its START bank is the skill's end sound (tools/assets/skill-mode-sfx.mjs skillEnds). Only skills with one value.
    The skill's own buffs (`_buffs`) decide when they name one: 安洁莉娜·见遇 S2's own buff aglna2_s_2[mode] → S2_Landing,
    while its chant's end buff (`_buffOnAfterEndAnim` aglna2_s_2[chant_end]) switches to the S2 mode as the chant ends."""
    found, own = {}, {}

    def switches(o, acc):
        if isinstance(o, dict):
            if str(o.get('$type', '')).endswith('+SwitchMode') and not o.get('_loadModeFromBlackboard') and not o.get('_restoreDefault'):
                n = o.get('_modeIndex')
                if isinstance(n, int) and n > 0:
                    acc.add(n)
            for v in o.values():
                switches(v, acc)
        elif isinstance(o, list):
            for v in o:
                switches(v, acc)

    def walk(o, sid, mine=False):
        if isinstance(o, dict):
            tk = o.get('templateKey')
            if isinstance(tk, str) and tk in templates:
                switches(templates[tk].get(BUFF_FINISH) or [], found.setdefault(sid, set()))
                if mine:
                    switches(templates[tk].get(BUFF_FINISH) or [], own.setdefault(sid, set()))
            for k, v in o.items():
                walk(v, sid, mine or k == '_buffs')
        elif isinstance(o, list):
            for v in o:
                walk(v, sid, mine)

    for gp, d, _pid in tree:
        walk(d, gp.split('/')[0])
    return {k: next(iter(own[k] if len(own.get(k) or ()) == 1 else v)) for k, v in found.items()
            if len(own.get(k) or ()) == 1 or len(v) == 1}


def _switch_modes(o, acc):
    """Add to `acc` the fixed `_modeIndex` (> 0) of every SwitchMode node under `o` (not one read from a blackboard, not a
    restore to the default mode)."""
    if isinstance(o, dict):
        if str(o.get('$type', '')).endswith('+SwitchMode') and not o.get('_loadModeFromBlackboard') and not o.get('_restoreDefault'):
            n = o.get('_modeIndex')
            if isinstance(n, int) and n > 0:
                acc.add(n)
        for v in o.values():
            _switch_modes(v, acc)
    elif isinstance(o, list):
        for v in o:
            _switch_modes(v, acc)


def _template_refs(o, templates, acc):
    """Add to `acc` every buff template key named under `o` (a `templateKey`, or a string field that is one)."""
    if isinstance(o, dict):
        for k, v in o.items():
            if isinstance(v, str) and v in templates and 'key' in k.lower():
                acc.add(v)
            else:
                _template_refs(v, templates, acc)
    elif isinstance(o, list):
        for v in o:
            _template_refs(v, templates, acc)


def _skill_parts(stree):
    """{skill prefabId: [MonoBehaviour, …]} of the skill bundle tree, built once per run."""
    if getattr(_skill_parts, '_tree', None) is not stree:
        _skill_parts._tree, _skill_parts._by = stree, {}
        for gp, d, _pid in stree:
            _skill_parts._by.setdefault(gp.split('/')[0], []).append(d)
    return _skill_parts._by


def skill_templates(cid, prefabs, stree, templates):
    """[set of template keys per skill]: the buff templates its prefab names and the templates named after it, each followed
    through the templates it names in turn (skill_switches' walk; 2026-11-10 also down_switches')."""
    code = cid.split('_', 2)[-1]
    by = _skill_parts(stree)
    out = []
    for i, pid in enumerate(prefabs):
        start = set()
        for d in by.get(pid, []) if pid else []:
            _template_refs(d, templates, start)
        own = re.compile(rf'^{re.escape(code)}_(s_?|skill_?){i + 1}(\D|$)')
        start |= {k for k in templates if own.match(k)}
        seen, todo = set(), list(start)
        while todo:
            k = todo.pop()
            if k in seen:
                continue
            seen.add(k)
            nxt = set()
            _template_refs(templates[k], templates, nxt)
            todo += [x for x in nxt if x not in seen]
        out.append(seen)
    return out


def skill_switches(cid, prefabs, stree, templates):
    """[[mode index, …] per skill] — 2026-11-04, official client: every mode a skill's buffs switch the operator to (SwitchMode
    with a fixed `_modeIndex` > 0), its prefab's own switch_mode included, from the buff templates its prefab names and the
    templates named after it (`<codename>_s_3…` / `_s3…` / `_skill_3…` — the charpack's own, which the skill's events reach:
    Mon3tr's monstr_s_3[route] → 4 S3_Reborn as she lands, 3 S3_Restore as she returns), each followed through the templates
    it names in turn. The render must follow each one or list it (test/render/mode-switch-list.js). None when no skill
    switches any."""
    out = []
    for seen in skill_templates(cid, prefabs, stree, templates):
        acc = set()
        for k in seen:
            _switch_modes(templates[k], acc)
        out.append(sorted(acc))
    return out if any(out) else None


def _mode_switches(o, acc):
    """Add (mode, restart, from the blackboard) of every SwitchMode node under `o`: mode 0 = back to Default (`_restoreDefault`, a fixed
    `_modeIndex` 0); from the blackboard: the one its buff names there, `_modeIndex` without one."""
    if isinstance(o, dict):
        if str(o.get('$type', '')).endswith('+SwitchMode'):
            back = bool(o.get('_restoreDefault'))
            acc.add((0 if back else o.get('_modeIndex'), bool(o.get('_restartFSM')), not back and bool(o.get('_loadModeFromBlackboard'))))
        for v in o.values():
            _mode_switches(v, acc)
    elif isinstance(o, list):
        for v in o:
            _mode_switches(v, acc)


def _buff_modes(o, acc):
    """Add to `acc` {template key: {blackboard `mode`, …}} of the buffs a skill prefab's typetree `o` names."""
    if isinstance(o, dict):
        tk = o.get('templateKey')
        if isinstance(tk, str):
            for b in o.get('blackboard') or []:
                if isinstance(b, dict) and b.get('key') == 'mode':
                    acc.setdefault(tk, set()).add(int(b['value']))
        for v in o.values():
            _buff_modes(v, acc)
    elif isinstance(o, list):
        for v in o:
            _buff_modes(v, acc)


def skill_no_restarts(cid, prefabs, stree, templates, attack=None):
    """[[mode index, …] per skill], None when every list is empty — the modes a skill's buffs switch the operator to WITHOUT restarting
    her state machine (SwitchMode `_restartFSM` 0; 0 = the switch back to Default as the skill ends): her attack state goes on, so the
    new mode's first swing is no first attack (its ThreePart begin clip is not played). A toggle skill switches by itself
    (ToggleSkill `_switchToMode`, its own `_restartFSM`: 실버애쉬 S2, 마운틴 S2). The common templates are switch_mode (neither
    switch restarts) and switch_mode_restart_fsm (both do). A mode some buff of the skill also switches to with a restart is not
    listed (锡人 S1: his passive buff's restart comes first, the other switch finds him in that mode already). A mode number the
    prefab does not give is the one the skill's attacks read (`attack`: skill_attack_modes), else the node's own (巫恋 S1's switch_mode: 1)."""
    out = []
    for pid, seen in zip(prefabs, skill_templates(cid, prefabs, stree, templates)):
        named, by = {}, _skill_parts(stree)
        for d in by.get(pid, []) if pid else []:
            _buff_modes(d, named)
        stay, again = set(), set()
        for d in by.get(pid, []) if pid else []:
            if isinstance(d.get('_switchToMode'), int) and not d.get('_useAbilityHandleToggle'):
                to = {d['_switchToMode'], 0} | ({d['_downMode']} if d.get('_switchToModeDown') else set())
                (again if d.get('_restartFSM') else stay).update(n for n in to if n >= 0)
        for k in seen:
            acc = set()
            _mode_switches(templates[k], acc)
            for n, restart, read in acc:
                own = (named.get(k) or [(attack or {}).get(pid) or n]) if read else [n]
                (again if restart else stay).update(own)
        out.append(sorted(stay - again))
    return out if any(out) else None


def skill_attack_modes(tree):
    """{skill prefabId: its root's `_attackBlackboardModeIndex`} where that is above 0: the mode its attacks read."""
    return {gp: d['_attackBlackboardModeIndex'] for gp, d, _pid in tree
            if '/' not in gp and isinstance(d.get('_attackBlackboardModeIndex'), int) and d['_attackBlackboardModeIndex'] > 0}


def range_skill_modes(tree):
    """2026-11-16: {skill prefabId: the mode it deploys the operator in} for the skills whose own range is that mode's
    range — the prefab root's `_defaultModeIndex` (≥ 0) is its `_rangeIdModeIndex` or one of its `_extraRangeIdModeIndices`
    (Character.GetModeRangeId: a mode of the skill's range modes takes the skill table's rangeId). With such a skill the
    operator fights with the skill's range from its deployment: 云迹 S1 (`_defaultModeIndex` 7 Default_S1, range modes
    2 + [1, 3, 7]: 2-3 after she lands), 引星棘刺 S3 (1 in [1]). tools/build-data.mjs marks the skill record
    `passiveRange` when it has a rangeId (shared/loadoutRecord.js attackRangeGrid, the prep card and board range)."""
    out = {}
    for gp, d, _pid in tree:
        n = d.get('_defaultModeIndex')
        if '/' in gp or not isinstance(n, int) or n < 0:
            continue
        if n == d.get('_rangeIdModeIndex') or n in (d.get('_extraRangeIdModeIndices') or []):
            out[gp] = n
    return out


def ammo_end(comps):
    """When the bullet counter among a GameObject's components `comps` (AbilityEventCounter) lets its skill end once the last
    bullet is shot — it is ready to reset, and CastSkillWithLimitTimes.OnTick finishes the skill then — or None without one:
      'now'   `_resetImmediatelyWhenProgressEnd`: its next tick
      'shot'  `_resetWhenAttackFinished` beside an ability that sends ON_ATTACK_FINISH itself as its projectiles are gone
              (`_waitForProjectileInvalid`, `_fireAttackFinishWhenProjectileInvalid`); the other sender is a Spine event
              `OnAttackFinished`, which no operator's clip has, so without such an ability it is 'cast'
      'cast'  `_resetAfterEnd`: ON_CAST_END, played out or cut (Ability.FinishIfNot → AbilityStandard.OnCastEnd)
    A counter with none of the three stops the run: its skill would never end."""
    d = next((x for x in comps if '_resetAfterEnd' in x), None)
    if d is None:
        return None
    if d.get('_resetImmediatelyWhenProgressEnd') == 1:
        return 'now'
    if d.get('_resetWhenAttackFinished') == 1 and any(x.get('_waitForProjectileInvalid') == 1 and x.get('_fireAttackFinishWhenProjectileInvalid') == 1 for x in comps):
        return 'shot'
    if d.get('_resetAfterEnd') == 1:
        return 'cast'
    raise SystemExit('char_modes: a bullet counter that never resets (no `_resetAfterEnd` / `_resetImmediatelyWhenProgressEnd`) — '
                     'docs/rules/sim.md 「탄약 스킬의 끝」')


def counters_in(tree, inside):
    """ammo_end of the first counter of `tree` whose GameObject path `inside` accepts, or None."""
    by_go = {}
    for gp, d, _pid in tree:
        if inside(gp):
            by_go.setdefault(gp, []).append(d)
    return next((e for comps in by_go.values() if (e := ammo_end(comps))), None)


def skill_ammo_ends(cid, modes, mode_ends, prefabs, stree, switch, attack):
    """{skill prefabId: ammo_end | 'own'} of the ammo skills (CastSkillWithLimitTimes): the counter of the skill's attack mode
    (`mode_ends`, modes_of), the mode its attacks read (skill_attack_modes), else the one its switch_mode loads, else the one named
    S<n>. 'own' = a counter in the skill prefab itself, on an ability apart from the attack (望 S3's BuildStone, 克莱门蒂 S3's
    rocket: a SPECIFIED time over at its spell, so the kit ends the skill there). An ammo skill without a counter stops the run."""
    limit = {gp for gp, d, _pid in stree if '/' not in gp and d.get('_finishSkillWithProgress') == 1}
    res = {}
    for i, pid in enumerate(prefabs):
        if pid not in limit:
            continue
        own = counters_in(stree, lambda gp: gp == pid or gp.startswith(pid + '/'))
        named = next((k for k, n in enumerate(modes) if n == f'S{i + 1}'), None)
        n = next((x for x in (attack.get(pid), switch.get(pid), named) if isinstance(x, int) and 0 < x < len(modes)), None)
        end = ('now' if own == 'now' else 'own') if own else mode_ends[n] if n is not None else None
        if end is None:
            raise SystemExit(f'char_modes: {cid}: ammo skill {pid} has no bullet counter in mode {n} — docs/rules/sim.md 「탄약 스킬의 끝」')
        res[pid] = end
    return res


def skill_modes_of(modes, prefabs, switch, attack=None):
    """[mode index | None] per skill: its prefab's switch_mode value when that names a skill mode (`S…`); 莫斯提马
    [Default, S2] — S3 switches to mode 1, her S2 none. A mode named plain `Skill` has no skill number for the name rule, so its
    skill is the one whose attacks read it (`attack`: skill_attack_modes; 미틈 S2, its mode number being in the skill table's
    blackboard). None = the name rule (shared/skill-modes.js)."""
    res = []
    for pid in prefabs:
        n = switch.get(pid)
        a = (attack or {}).get(pid)
        if isinstance(n, int) and 0 < n < len(modes) and SKILL_MODE_NAME.match(modes[n]):
            res.append(n)
        else:
            res.append(a if isinstance(a, int) and 0 < a < len(modes) and modes[a] == 'Skill' else None)
    return res if any(x is not None for x in res) else None


DIRECTIONAL = re.compile(r'_(up|down|left|back)(_|$)', re.I)
# sibling attack abilities the Selector picks one of per attack (wisdel Attack_A/B/C, siege2 Attack_1/2): the first stands for all
ALTERNATIVE = re.compile(r'^(attack|combat)_?([a-z]|\d+)$', re.I)
HIT_KEYS = ('_hitEffects', '_inputTargetEffects', '_castTargetEffects')
# 2026-10-11, official client: an attack mode's hits on its targets — `_inputTargetEffects` (InputTargetEffectOptions,
# a CastEffectOptions: on the ability's main target at its `_startEvent`, client `InputTargetEffectOptions.CreateEffect`)
# are the mode's `input`, not hits
MODE_HIT_KEYS = ('_hitEffects', '_castTargetEffects')
# a 要塞's attack abilities (charpack `Modes/<mode>/Body/Attack/`): the melee ones while it blocks, the ranged ones otherwise
# (号角 S2's have shots of their own: BlockedRangedAttack / SelfRangedAttack on Skill_2_A_Loop, RangedAttack on Skill_2_B_Loop)
MELEE_ABILITY = re.compile(r'^((Blocked)?MeleeAttack|BlockedRangedAttack|SelfRangedAttack)$')
RANGED_ABILITY = re.compile(r'^RangedAttack$')
# 号角 S2's Full Burst fires what is left as the skill is closed by hand (skill_table skchr_horn_2), which the auto battle never
# does: its abilities' effects stay out of the mode's attack lists (its projectiles are still listed in `proj`)
MANUAL_BURST = re.compile(r'^Full Burst$')
# 2026-10-21: an attack ability fired at a placed coordinate token (新约能天使 S3FireToToken: her S3's opening strike, _animKey
# Skill_3_Skill, beside its Common attack) is no attack of the mode: the kit sends it as its own event (render/fx/kitofficial.js
# 'airstrike'), so its casts stay out of the mode's attack lists (its projectile is still listed in `proj`)
TOKEN_FIRE = re.compile(r'FireToToken$')
PROJ_HIT_KEYS = ('_effectsWhenHit', '_effectsWhenReached')
# a drone's ability GameObject (Funnel, Funnel_0, Funnel1, S1Funnel2, S2Funnel — not the attack that leads them: M0FunnelsNormalAttack)
FUNNEL = re.compile(r'^(S\d)?Funnel_?\d*$')


def load_tree(path, comp_index=False, colliders=False):
    """[(GameObject path, MonoBehaviour typetree)] of a bundle (unreadable MonoBehaviours skipped). `comp_index`: each
    typetree also gets `$comp`, its index in its GameObject's component list (the order `GetComponent<T>` searches). `colliders`: one whose GameObject has
    enabled 2D colliders also gets `$cols`, [(type, radius (None but for a circle), x offset, y offset)], scaled by the local
    scales up to the root (a circle by the larger of x / y, as Unity does)."""
    import aklz4  # noqa: F401  (registers the LZ4AK decoder)
    import UnityPy
    env = UnityPy.load(str(path))
    go_name, tr_of_go, parent, mb, comp_at = {}, {}, {}, [], {}
    scale, cols = {}, []
    for o in env.objects:
        t = o.type.name
        if t == 'GameObject':
            g = o.read_typetree()
            go_name[o.path_id] = g.get('m_Name')
            if comp_index:
                for i, c in enumerate(g.get('m_Component') or []):
                    comp_at[(c.get('component') or {}).get('m_PathID')] = i
        elif t == 'Transform':
            d = o.read_typetree()
            tr_of_go[d['m_GameObject']['m_PathID']] = o.path_id
            parent[o.path_id] = (d['m_GameObject']['m_PathID'], d['m_Father']['m_PathID'])
            if colliders:
                sc = d.get('m_LocalScale') or {}
                scale[o.path_id] = (abs(sc.get('x', 1)), abs(sc.get('y', 1)))
        elif colliders and t.endswith('Collider2D'):
            d = o.read_typetree()
            if d.get('m_Enabled', 1):
                cols.append((t, d))
        elif t == 'MonoBehaviour':
            try:
                d = o.read_typetree()
            except Exception:
                continue
            mb.append((o.path_id, d))
    cache = {}

    def go_path(go):
        if go in cache:
            return cache[go]
        parts, tr = [], tr_of_go.get(go)
        while tr:
            g, father = parent[tr]
            parts.append(go_name.get(g) or '?')
            tr = father if father in parent else None
        cache[go] = '/'.join(reversed(parts))
        return cache[go]
    if comp_index:
        for pid, d in mb:
            if pid in comp_at:
                d['$comp'] = comp_at[pid]
    if cols:
        cols_of = {}
        for t, d in cols:
            go = d['m_GameObject']['m_PathID']
            sx, sy, tr = 1.0, 1.0, tr_of_go.get(go)
            while tr in parent:
                sx, sy, tr = sx * scale[tr][0], sy * scale[tr][1], parent[tr][1]
            off = d.get('m_Offset') or {}
            r = round(d['m_Radius'] * max(sx, sy), 3) if t == 'CircleCollider2D' else None
            cols_of.setdefault(go, []).append((t, r, round(off.get('x', 0) * sx, 3), round(off.get('y', 0) * sy, 3)))
        for _pid, d in mb:
            go = d.get('m_GameObject', {}).get('m_PathID')
            if go in cols_of:
                d['$cols'] = cols_of[go]
    return [(go_path(d.get('m_GameObject', {}).get('m_PathID')), d, pid) for pid, d in mb], go_name


def effect_names(v):
    """Effect prefab names of an emitter list / projectile field (strings, or entries naming one)."""
    out = []
    items = v if isinstance(v, list) else [v]
    for x in items:
        if isinstance(x, str):
            out.append(x)
        elif isinstance(x, dict):
            if isinstance(x.get('_effects'), list):
                out += [e for e in x['_effects'] if isinstance(e, str)]
            for k in ('_effectKey', 'effectKey', '_key', '_effect'):
                if isinstance(x.get(k), str):
                    out.append(x[k])
    return out


def buff_effects(o, out=None):
    """The `overrideEffectKey` effect names of the buffs a MonoBehaviour declares."""
    out = [] if out is None else out
    if isinstance(o, dict):
        for k, v in o.items():
            if k == 'overrideEffectKey' and isinstance(v, str) and v:
                out.append(v)
            else:
                buff_effects(v, out)
    elif isinstance(o, list):
        for v in o:
            buff_effects(v, out)
    return out


# 2026-10-21 (maintainer decision 2026-10-21, official client): buffs an ability hands to others, not ones its owner holds — an
# attack's `_activeBuffs` (on its targets) and a PassiveAttachmentAbility's `_additiveActiveBuffs` (field tooltip: "added to
# the target ability as active buffs"; its DoAttach, gives them to its AbilityAttachment): 마운틴's talent
# f12yin_t_1[reduceAtk] → buff_weak sits on the enemy her attack hits (the sim's 'weaken' status draws it), never on her
TARGET_BUFF_KEYS = ('_activeBuffs', '_additiveActiveBuffs')


def held_buff_effects(d):
    """The `overrideEffectKey` effects of the buffs an ability puts on its owner / its selection (buff_effects without
    TARGET_BUFF_KEYS)."""
    return buff_effects({k: v for k, v in d.items() if k not in TARGET_BUFF_KEYS}) if isinstance(d, dict) else []


def add(lst, names):
    for n in names:
        if n and not DIRECTIONAL.search(n) and n not in lst:
            lst.append(n)


# 2026-11-10: a mode the operator holds when deployed facing down (机械师 S2_Down, 褐果 S2(Down)) names its `_down` copies as
# its own effects — nothing else to copy them from: kept there when the entry names nothing else (add_mode)
DOWN_MODE = re.compile(r'(_Down|\(Down\))$')


def add_mode(lst, names, mode):
    # an entry with a base name too is a direction slot list (dir_groups, render/fxgame.js dirPick): as everywhere
    if not DOWN_MODE.search(mode or '') or any(n and not DIRECTIONAL.search(n) for n in names):
        return add(lst, names)
    for n in names:
        if n and n not in lst:
            lst.append(n)


class Projectiles:
    """Projectile prefabs ([uc]projectiles.ab, PersistentData first): key → { hit: [...], trail: [...], start: [...],
    zone: [...], onProj, aura: [...] } — `hit` = its `_effectsWhenHit`, `_effectsWhenReached` and a shot's
    `_effectsWhenStop`; `zone` = its `_effectsWhenReached` when `_clearReachedEffectWhenStop` is set (they
    last until the projectile stops: client `EffectBehaviour.OnProjectileReached` / `OnProjectileStop`), `onProj` its
    `_setReachEffectOnProjectile` (1: parented to the projectile's body, moving with it), `aura` a ScalableAuraHitBehaviour's
    `_effectKey` (made under the projectile's body, scaled to its range, ended at its stop)."""
    def __init__(self, client):
        self.roots = {}
        for f in bundle_copies(client, 'battle/prefabs/[uc]projectiles.ab'):
            seen = set()
            for gp, d, _ in load_tree(f, comp_index=True)[0]:
                root = gp.split('/')[0]
                if root in self.roots and root not in seen:
                    continue   # the newer bundle already had it
                seen.add(root)
                d['$onRoot'] = gp == root
                self.roots.setdefault(root, []).append(d)

    def effects(self, key):
        out = {'hit': [], 'trail': [], 'start': [], 'zone': [], 'aura': [], 'onProj': 0, 'line': [], 'first': [], 'lineHit': None}
        # the chain graphic the hit plays: ChainLightningHitBehaviour.get_effect = GetComponent — the first
        # ChainLightningEffectBehaviour of the root's components (溯光星源 S1's projectile has two, the first on the hit points)
        graphics = [d for d in self.roots.get(key, []) if '_playSpecialEffectOnFirstOne' in d]
        graphic = min((d for d in graphics if d.get('$onRoot')), key=lambda d: d.get('$comp', 1 << 30), default=None) \
            or (graphics[0] if graphics else None)
        for d in self.roots.get(key, []):
            for k in PROJ_HIT_KEYS:
                add(out['hit'], effect_names(d.get(k)))
            # a chain's graphic (ChainLightningEffectBehaviour, below) is no flying trail: its `_mainEffect` is the line
            if '_playSpecialEffectOnFirstOne' not in d:
                add(out['trail'], effect_names(d.get('_mainEffect')))
            # on the target as the projectile starts (德克萨斯 S2's falling swords: projectile_sword_rain)
            add(out['start'], effect_names(d.get('_effectsToTargetWhenStart')))
            # 2026-10-10, official client: 쏜즈 더 로드스타's token / range lasted the whole battle: the reach
            # effects that end with the projectile, and its scalable aura
            # 2026-10-16: `_effectsWhenStop` play where the projectile stops (client `EffectBehaviour.OnProjectileStop`):
            # a shot stops at its hit (维什戴尔's blasts wisdel_attack_01_hit_02 …). A lasting one's are left out: it stops
            # when it ends, and none of the pool's modes or skills has such (伊内丝's are her talent device's)
            if d.get('_clearReachedEffectWhenStop') == 1:
                add(out['zone'], effect_names(d.get('_effectsWhenReached')))
                out['onProj'] |= 1 if d.get('_setReachEffectOnProjectile') == 1 else 0
            else:
                add(out['hit'], effect_names(d.get('_effectsWhenStop')))
            if '_onlyCheckHitWhenReachTarget' in d and isinstance(d.get('_effectKey'), str) and d['_effectKey']:
                add(out['aura'], [d['_effectKey']])
            # a chain's graphic (ChainLightningEffectBehaviour: 异客 S3 projectile_chr_pasngr_s3, and the chain casters' attack
            # shots projectile_leizi / projectile_chr_pasngr …): `_mainEffect` is one line through the struck units in order
            # (`PlayLineEffect` — the shooter is not on it), `_specialHitEffect` plays on the first one of each
            # chain when `_playSpecialEffectOnFirstOne` is set. 2026-10-16: it was also the trail before, and 异客's attacks /
            # 惊蛰 S2's flew the line as their shot
            # 2026-10-16: only the graphic the hit plays; `lineHit` = its `_playEffectOnHitPoint` (PlayLineEffect: 1 =
            # each unit's hit point, 0 = its transform's position — the feet)
            if d is graphic:
                add(out['line'], effect_names(d.get('_mainEffect')))
                if out['line'] and out['lineHit'] is None:
                    out['lineHit'] = 1 if d.get('_playEffectOnHitPoint') == 1 else 0
                if d.get('_playSpecialEffectOnFirstOne') == 1:
                    add(out['first'], effect_names(d.get('_specialHitEffect')))
            # 2026-12-16, official client: a behaviour's `_projectileKey` (ScatteredProjectileHitBehaviour: 空弦 S1's
            # projectile_chr_archet_s1 → its scattered arrows projectile_chr_archet_s1_2) names a projectile of its own, made by
            # CreateProjectileFromProjectile with its own trail and `_effectsWhenHit` — not this projectile's (render/fx/kitofficial.js
            # 'volley' draws them from plays.json). Until then its effects were merged here: her main arrow flew the scattered
            # arrows' trail and played their hit beside its own
        return out

    def side(self, key):
        """2026-12-09, official client: a NarantS3Movement on the projectile's root (the only mover with `_pitchOffsetBound`:
        娜仁图亚 S3's projectile_chr_narant_s3 / _s3_1 / _s3_2) flies its root straight at the target and moves its body
        sideways — { h: `_curveHeight`, b: `_pitchOffsetBound`, peak: `_timeWhenReachMaxHeight`, min:
        `_noCurveHeightThreshold`, cw: `_clockwiseOffset` } (render/fx/projectiles.js sideOffset reads them). None for any
        other mover and for one that never moves its body (h = b = 0)."""
        for d in self.roots.get(key, []):
            if not d.get('$onRoot') or '_pitchOffsetBound' not in d:
                continue
            h, b = float(d.get('_curveHeight') or 0), float(d.get('_pitchOffsetBound') or 0)
            if h <= 0 and b <= 0:
                return None
            return {'h': round(h, 4), 'b': round(b, 4), 'peak': round(float(d['_timeWhenReachMaxHeight']), 4),
                    'min': round(float(d['_noCurveHeightThreshold']), 4), 'cw': 1 if d.get('_clockwiseOffset') == 1 else 0}
        return None


def hit_groups(d):
    """2026-10-16, official client — a MultiHitUberEffectEmitter's per-strike hits, or None: `MultiHitUberEffectEmitter
    .OnCastOnTarget` plays `_hitGroups[n].effects` on the target of the cast's n-th strike (the ability's
    `spellCnt`: 0 at the cast start, +1 after each strike — AbilityStandard `_DoCast`), the last group past the end;
    `_useLoopHitEffect` n modulo the groups, `_useRandomHitEffect` a random group; the emitter's own `_hitEffects` too only
    with `_keepBaseHitEffect`. { g: [[names] per group], loop?, rand?, keep? }"""
    groups = d.get('_hitGroups')
    if not isinstance(groups, list) or not groups:
        return None
    g = []
    for x in groups:
        names = []
        add(names, effect_names((x or {}).get('effects') or []) if isinstance(x, dict) else [])
        g.append(names)
    if not any(g):
        return None
    out = {'g': g}
    for k, f in (('loop', '_useLoopHitEffect'), ('rand', '_useRandomHitEffect'), ('keep', '_keepBaseHitEffect')):
        if d.get(f) == 1:
            out[k] = 1
    return out


def strike_projectiles(d):
    """2026-10-16, official client — the projectile of each strike of a MultiRangedAttack, or None when every strike shoots
    its `_projectileKey`: `MultiRangedAttack.GetProjectileKey` for strike n (`spellCnt`) of `_additionalTimes`
    + 1 is `_hookTheLastProjectile` on the last one (when set), else `_additionalProjectiles[n − 1]` (clamped) with
    `_useMultiAdditionalProjectiles`, else `_additionalProjectile` for n > 0, else `_projectileKey` (伺夜 S3's three arrows
    projectile_chr_vigil_s3_1 / _2 / _3, 至简 S2's projectile_chr_malist_s1s2 then _s2_2)."""
    base = d.get('_projectileKey')
    if not isinstance(base, str) or not base:
        return None
    times = int(d.get('_additionalTimes') or 0)
    multi = [x for x in d.get('_additionalProjectiles') or [] if isinstance(x, str) and x]
    one, last = d.get('_additionalProjectile') or '', d.get('_hookTheLastProjectile') or ''
    keys = []
    for n in range(times + 1):
        if n == times and last:
            keys.append(last)
        elif d.get('_useMultiAdditionalProjectiles') == 1 and multi and n > 0:
            keys.append(multi[min(n - 1, len(multi) - 1)])
        elif n > 0 and one:
            keys.append(one)
        else:
            keys.append(base)
    return keys if any(k != base for k in keys) else None


def shot_groups(projectiles, keys, base_hits, d=None):
    """hitGroups of a MultiRangedAttack's strikes (strike_projectiles): each strike's projectile hits (`g`), trail
    (`shots`) and effects on the target as it leaves (`starts`: 迷迭香's second shot projectile_chr_rosmon_B
    rosmon_attack_B_hit_01), `base` = the ability's own hits (on every strike)."""
    g, shots, starts = [], [], []
    for k in keys:
        e = projectiles.effects(k)
        g.append([x for x in e['hit'] if x not in e['zone']])
        shots.append([x for x in e['trail'] if x not in e['line']])
        starts.append([x for x in e['start'] if x not in e['zone']])
    out = {'g': g, 'base': base_hits, 'shots': shots}
    if any(starts):
        out['starts'] = starts
    # 2026-12-09: each strike's projectile that swings its body sideways (Projectiles.side: 娜仁图亚 S3's second and third)
    side = [projectiles.side(k) for k in keys]
    if any(side):
        out['side'] = side
    # the time between two strikes (`_triggerDelta`, MultiRangedAttack.OnWaitForTriggerDelta)
    dt = (d or {}).get('_triggerDelta')
    if isinstance(dt, (int, float)) and dt > 0:
        out['dt'] = round(float(dt), 4)
    return out


def group_hit_entries(d):
    """The HitEffectOptions entries of a MultiHitUberEffectEmitter's `_hitGroups` (their loop end / aim, as `_hitEffects`')."""
    return [c for x in d.get('_hitGroups') or [] if isinstance(x, dict) for c in x.get('effects') or [] if isinstance(c, dict)]


def turned(o, out=None):
    """Effect names of the emitter entries that turn to the unit's facing (`_useFourDirectionalFace: 1` — the client turns
    the prefab's 'rotation_z' pivot: 野鬃 S2's thrust is stored pointing up)."""
    out = [] if out is None else out
    if isinstance(o, dict):
        if o.get('_useFourDirectionalFace') == 1 and isinstance(o.get('_effects'), list):
            add(out, [e for e in o['_effects'] if isinstance(e, str)])
        for v in o.values():
            turned(v, out)
    elif isinstance(o, list):
        for v in o:
            turned(v, out)
    return out


def dir_groups(o, out=None):
    """local patch (maintainer report, maintainer's decision 2026-10-08 「13명 전체」): an effect emitter entry's `_effects` is a
    slot list — 0 UP, 1 RIGHT, 2 DOWN, 3 LEFT (스펙터 디 언체인드 S3 `_up` / `_down`, 백파이프 S3 `_right` / `_left`) — and its
    `_directionType` (UberEffectEmitter.EffectOptions.DirectionType: 0 NONE, 1 L_OR_R, 2 U_OR_D, 3 FOUR_DIR, 4 UD_OR_LR,
    5 FOUR_DIR_FIXED — the enum's values in the official client, 2026-10-10; 6 L_OR_R_NOT_UD is another enum's) says which slot
    plays for the owner's facing (render/fxgame.js dirPick). `add()` drops `_up` / `_down` / `_left` / `_back` names and keeps the others side by
    side, so both copies of 아르케토 S3 `start_02` (UP) / `start_02_B` played at once. The entries naming more than one
    effect: [{ t: directionType, s: [up, right, down, left] }]."""
    out = [] if out is None else out
    if isinstance(o, dict):
        eff = o.get('_effects')
        if isinstance(o.get('_directionType'), int) and isinstance(eff, list) and all(isinstance(e, str) for e in eff):
            slots = (list(eff) + ['', '', '', ''])[:4]
            g = {'t': o['_directionType'], 's': slots}
            if len({e for e in slots if e}) > 1 and g not in out:
                out.append(g)
        for v in o.values():
            dir_groups(v, out)
    elif isinstance(o, list):
        for v in o:
            dir_groups(v, out)
    return out


def own_buff_effects(d, key):
    """`overrideEffectKey`s of one buff list (`_buffs` on the caster, `_activeBuffs` on the targets)."""
    return [b['overrideEffectKey'] for b in (d.get(key) or []) if isinstance(b, dict) and isinstance(b.get('overrideEffectKey'), str) and b['overrideEffectKey']]


END_ABILITY = re.compile(r'^End', re.I)
# a rope / link line a projectile stretches between two units (歌蕾蒂娅 S1 glady_skill_01_line, 溯光星源 S2
# halo2_skill_02_line_01), not the shot that flies [ASSUMED: by name — no prefab field tells them apart]
LINE_FX = re.compile(r'_line(_|$)', re.I)


def skill_effects(tree, projectiles=None):
    """{skill prefabId: { cast, castLoop, buff, target, targetBuff, end?, turn? }} from battle/prefabs/[uc]skills.ab — the
    effects a skill binds itself (local patch, maintainer report 2026-10-07: 德克萨斯 S2 / 戴菲恩 S3 showed the wrong ones by name;
    `zone` 2026-10-10: its projectile's reach effects that last until the projectile stops + its aura — Projectiles):
    cast = its abilities' `_castEffects` with `_oneshot 1` (once, on the caster), castLoop = `_oneshot 0` (while it casts),
    buff = its `_buffs`' effects (on the caster while the buff lasts), targetBuff = its `_activeBuffs`' (on each target hit),
    target = its `_hitEffects` + its projectiles' start / hit effects (on the targets), shot = its projectiles' `_mainEffect`
    (2026-10-16: 号角 S1's projectile_chr_horn_s1 flew as a procedural arrow; a chain's line left out, LINE_FX names last — main()
    keeps it for a skill without duration only, see there) and shotHit = the hits of the ability whose projectile shot[0] is
    (its `_hitEffects` + that projectile's start / hit effects); chain = a lasting projectile's chain graphic { line, first,
    hit: 1 its line through the hit points, 0 the feet }. An ability named End… (戴菲恩 S3 EndAttack: the finishing blow
    after the slashes) goes to `end` { cast, hit } instead. Directional copies are left out.
    close = the cast effects of the channel the skill's sequence group closes on (歌蕾蒂娅 S3 FinalAttack: a child ability that
    lasts until its projectiles are gone), cast as the skill ends. castOpt = { name: cast_timing } of the cast / castLoop / close
    effects that do not run from ON_CAST_START to ON_CAST_END; `m` 1: of a group's MultiAttack, an ability that casts over and
    over after the one the skill's cast times."""
    out = {}
    closing = {gp for gp, d, _ in tree if '/' in gp and d.get('_fireAttackFinishWhenProjectileInvalid') == 1}
    for gp, d, _ in tree:
        sid, _, rest = gp.partition('/')
        if not sid.startswith('sk'):
            continue
        e = out.setdefault(sid, {'cast': [], 'castLoop': [], 'buff': [], 'target': [], 'targetBuff': [], 'end': {'cast': [], 'hit': []}, 'turn': [], 'dirs': []})
        end = any(END_ABILITY.match(x) for x in rest.split('/') if x)
        for c in d.get('_castEffects') or []:
            if isinstance(c, dict):
                names = effect_names(c)
                add(e['end']['cast'] if end else e.setdefault('close', []) if gp in closing else e['cast'] if c.get('_oneshot', 1) else e['castLoop'], names)
                t = {k: v for k, v in cast_timing(c).items() if k in ('s', 'e', 'o')}
                if '/MultiAttack' in gp:
                    t['m'] = 1
                if not end and (t['s'] != 2 or t['e'] != 3 or t.get('m')):
                    for x in filter(None, names):
                        e.setdefault('castOpt', {}).setdefault(x, t)
        hg = hit_groups(d)
        # 2026-11-11: a skill ability's swing-start CastTargetEffectOptions (`_startEvent` ON_CAST_START) are created on its
        # cast targets as its cast starts, not at the damage (酒神 S1 skchr_phatm2_1's aim marks phatm2_skill_01_hit_aim_01 /
        # _hit_02_aim_01): `castTgt` with their timing in `castTgtOpt` (cast_target_timing), out of `target` and the shot's hits
        swing_tgt = {} if end else cast_target_swing(d)
        if swing_tgt:
            add(e.setdefault('castTgt', []), list(swing_tgt))
            e.setdefault('castTgtOpt', {}).update({k: v for k, v in swing_tgt.items() if k not in e['castTgtOpt']})
        hit_names = lambda k: [x for x in effect_names(d.get(k) or []) if k != '_castTargetEffects' or x not in swing_tgt]
        if not end:   # (2026-10-21) the hits of every component of this GameObject (shotHit below)
            gh = e.setdefault('_gpHits', {}).setdefault(gp, [])
            for k in HIT_KEYS:
                add(gh, hit_names(k))
        for k in HIT_KEYS:
            if k != '_hitEffects' or not hg or hg.get('keep'):
                add(e['end']['hit'] if end else e['target'], hit_names(k))
        if hg and not end and 'hitGroups' not in e:
            e['hitGroups'] = hg   # 2026-10-16: the skill's per-strike hits (阿斯卡纶 S1 skchr_ascln_1)
        sp = strike_projectiles(d) if projectiles and not end else None
        if sp and 'hitGroups' not in e:
            own = []
            for k in HIT_KEYS:
                add(own, effect_names(d.get(k) or []))
            e['hitGroups'] = shot_groups(projectiles, sp, own, d)   # its strikes' shots (至简 S2)
        add(e['buff'], own_buff_effects(d, '_buffs'))
        # 2026-10-24 (묶음 S4): an aura ability's own `_effects` (AuraAbility, the list token_auras reads for a summon's skill)
        # sit on the caster while the skill holds the ability — 浊心斯卡蒂 S3 skadi2_skill_03_buff_03, 塞雷娅 S3
        # demkni_skill_03_self, 深靛 S2 indigo_skill_02_buff_04, which the `_buff` / `_range` name rule left out
        if isinstance(d.get('_effects'), list) and ('_buffs' in d or '_passiveBuffs' in d):
            add(e['buff'], [x for x in d['_effects'] if isinstance(x, str) and x])
        # 2026-11-06: ReadySkillEffect, on the operator while the skill can be used (render/fxstatus.js readyHolds); `stop`: `_stopBeforeCast`,
        # it ends as the skill starts, else as the skill ends
        if '_stopBeforeCast' in d and isinstance(d.get('_effects'), list) and not end:
            e['ready'] = {'fx': [x for x in d['_effects'] if isinstance(x, str) and x], 'stop': 1 if d['_stopBeforeCast'] else 0}
        add(e['targetBuff'], own_buff_effects(d, '_activeBuffs'))
        # 2026-11-07: ChannelingEffectEmitter with `_playOnEvent` ON_SPELL_ON: `_effect` on the caster from the ability's first strike
        # until it ends (OnEvent `firstAttack`, `_stopOnEvent` / `_stopOnAttackFinished`), not from the skill's start
        if d.get('_playOnEvent') == 4 and isinstance(d.get('_effect'), str) and d['_effect'] and not end:
            add(e.setdefault('channel', []), [d['_effect']])
        if projectiles and isinstance(d.get('_projectileKey'), str) and d['_projectileKey']:
            p = projectiles.effects(d['_projectileKey'])
            add(e['end']['hit'] if end else e['target'], [x for x in p['start'] + p['hit'] if x not in p['zone']])
            if not end:
                fly = [x for x in p['trail'] if x not in p['line']]
                add(e.setdefault('shot', []), fly)
                # (2026-12-02) an ability that waits for its projectile (`_waitForProjectileInvalid`: 截云 S2's disc,
                # ProjectileToTileAbility) throws it once: `throw` keeps it for a timed skill (main(): its `shot` goes)
                if d.get('_waitForProjectileInvalid'):
                    add(e.setdefault('_wait', []), fly)
                hits = []
                for k in HIT_KEYS:
                    add(hits, effect_names(d.get(k) or []))
                add(hits, [x for x in p['start'] + p['hit'] if x not in p['zone']])
                e.setdefault('_shots', []).append((fly, hits, gp))
            if p['zone'] or p['aura']:
                z = e.setdefault('zone', {'fx': [], 'aura': [], 'onProj': 0})
                add(z['fx'], p['zone'])
                add(z['aura'], p['aura'])
                z['onProj'] |= p['onProj']
            if p['zone'] and (p['line'] or p['first']):
                c = e.setdefault('chain', {'line': [], 'first': []})
                add(c['line'], p['line'])
                add(c['first'], p['first'])
                if p['lineHit'] is not None and 'hit' not in c:
                    c['hit'] = p['lineHit']
        add(e['turn'], turned(d))
        dir_groups(d, e['dirs'])
    for e in out.values():
        shots = e.pop('_shots', [])
        wait = e.pop('_wait', [])
        if wait:
            e['throw'] = wait
        gp_hits = e.pop('_gpHits', {})
        if e.get('shot'):
            e['shot'].sort(key=lambda x: 1 if LINE_FX.search(x) else 0)
            # the hits of the projectile the shot is (维什戴尔 S1: S1_Common's, not the aftershocks' S1_Shock); none (号角 S1's
            # shell: its flare's hit comes after) leaves the hit to the name rule. (2026-10-21) With the hits of the effect
            # emitter beside the ability on its GameObject: 能天使 S1 skchr_angel_1's UberEffectEmitter `_hitEffects`
            # angle_attack_02_hit (the ability that shoots projectile_angel has none of its own)
            hit = next((h + [x for x in gp_hits.get(g, []) if x not in h] for fly, h, g in shots if e['shot'][0] in fly), [])
            if hit:
                e['shotHit'] = hit
        else:
            e.pop('shot', None)
        if not e['end']['cast'] and not e['end']['hit']:
            del e['end']
        if not e['turn']:
            del e['turn']
        if not e['dirs']:
            del e['dirs']
    return out


def ability_groups(tree, mode_paths, by_pid, projectiles=None):
    """2026-10-21, official client (이펙트 연결 전수 ②): the ability groups of each mode that cast one child per attack —
    client `AbilityRandomGroup` (`_selectMethod`, `_abilities`; `_GetAbilityInternal`): Random (0) any child,
    `_diffFromLastOneIfNotFirst` any but the one just cast (by object), Loop (1) in turn with `m_loopIndex` + 1 read
    first (the first attack after an attach is child 1: `Reset`). Returns (groups, own) — groups[mode] = { pick:
    'random' | 'other' | 'loop', from?: 1, combat?: 1 (a Body/Combat group: the COMBAT state's), groups: [{ anim, cast, hit,
    start }] } with each child's own effects (those not every child has: its `_castEffects`, its hits — `_hitEffects`,
    `_castTargetEffects`, its projectile's hit —, its projectile's `_effectsToTargetWhenStart`), anim = the child's clip key
    (`_animKey`, else its ThreePartOneshotAnimation's `_oneshotAnim`); own[mode] = the set of those names (the mode's lists
    hold the first child's: char_modes reads it as the mode's). castOpt / castTgt of every child go to `timing` / `tgt`."""
    n = len(mode_paths)
    out, own, timing, tgt = [None] * n, [set() for _ in range(n)], [{} for _ in range(n)], []
    for gp, d, _ in tree:
        if not (isinstance(d.get('_selectMethod'), int) and isinstance(d.get('_abilities'), list)):
            continue
        i = next((k for k, mp in enumerate(mode_paths) if mp and (gp == mp or gp.startswith(mp + '/'))), None)
        if i is None:
            continue
        alts = []
        for r in d['_abilities']:
            p = by_pid.get(r.get('m_PathID')) if isinstance(r, dict) else None
            if p and p not in alts:
                alts.append(p)
        if len(alts) < 2:
            continue
        sets = []
        for ap in alts:
            cast, hit, start, anim = [], [], [], ''
            for gq, x, _ in tree:
                if gq != ap and not gq.startswith(ap + '/'):
                    continue
                if gq == ap:
                    for k in ('_animKey', '_oneshotAnim'):
                        if not anim and isinstance(x.get(k), str) and x[k]:
                            anim = x[k]
                add(cast, effect_names(x.get('_castEffects') or []))
                for k in MODE_HIT_KEYS:
                    add(hit, effect_names(x.get(k) or []))
                add(tgt, effect_names(x.get('_castTargetEffects') or []))
                cast_target_timing(x, timing[i])
                for c in x.get('_castEffects') or []:
                    if isinstance(c, dict):
                        for e in c.get('_effects') or []:
                            if isinstance(e, str) and e:
                                timing[i].setdefault(e, cast_timing(c))
                pk = x.get('_projectileKey')
                if projectiles and isinstance(pk, str) and pk:
                    pe = projectiles.effects(pk)
                    add(hit, pe['hit'])
                    add(start, [e for e in pe['start'] if e not in pe['zone']])
            sets.append({'anim': anim, 'cast': cast, 'hit': hit, 'start': start})
        common = {r: set.intersection(*(set(s[r]) for s in sets)) for r in ('cast', 'hit', 'start')}
        groups = [{'anim': s['anim'], **{r: [e for e in s[r] if e not in common[r]] for r in ('cast', 'hit', 'start')}} for s in sets]
        if not any(g['cast'] or g['hit'] or g['start'] for g in groups):
            continue
        for g in groups:
            own[i].update(g['cast'], g['hit'], g['start'])
        loop = d['_selectMethod'] == 1
        other = not loop and d.get('_diffFromLastOneIfNotFirst') == 1 and not d.get('_selectAllAtLeastOnce') and not d.get('_isConfigurableProb')
        e = {'pick': 'loop' if loop else 'other' if other else 'random', **({'from': 1} if loop else {})}
        if '/Body/Combat' in gp[len(mode_paths[i]):]:
            e['combat'] = 1
        e['groups'] = [{k: v for k, v in g.items() if v} for g in groups]
        out[i] = e   # [추정: one group per mode — none has two]
    return out, own, timing, tgt


COND_GROUP_LIST = ROOT / 'test/audio-cond-group-list.js'


@functools.lru_cache(maxsize=None)
def signal_children():
    """2026-12-14: { charId: {child, …} } — the children of an attack group (`_abilityConfigs`) the sim names on a swing ('swing'
    9th / 'atk' 5th field: a kit's `c.signal`, `forceAttack` `{ signal }`, op-haruka.js shieldTurn), read from the 'signal:'
    entries of test/audio-cond-group-list.js — the one list of every such group, pinned against the client by
    test/audio-cond-group.test.js. Stops when it reads none (the list's form changed)."""
    out = {}
    text = COND_GROUP_LIST.read_text(encoding='utf-8') if COND_GROUP_LIST.exists() else ''
    for line in text.splitlines():
        m = re.match(r"^\s*'([^'|]+)\|[^']*':\s*\{.*?\bothers:\s*\{(.*)\}\s*\},?\s*$", line)
        if not m:
            continue
        for x in re.finditer(r"(?:'([^']+)'|([A-Za-z_][\w+]*))\s*:\s*(['\"])signal:", m.group(2)):
            out.setdefault(m.group(1), set()).add(x.group(1) or x.group(2))
    if not out:
        raise SystemExit(f'char_modes: no \'signal:\' child read from {COND_GROUP_LIST.relative_to(ROOT)} — its form changed; '
                         'fix signal_children (docs/rules/fx.md 「능력 묶음의 자식·COMBAT 상태 공격」)')
    return out


def mode_parts(tree, mode_paths, projectiles=None, signals=None):
    """2026-10-21 (이펙트 연결 전수 ①·②): two kinds of ability a mode casts in place of its attack, whose effects are not the
    attack's (before, they went into the mode's lists and played with every attack). Returns (talent, side, gos, projs,
    timing):
      talent[mode] = { 'T.<n>': { cast, trail, hit } } — a mode talent (charpack `Body/Talents/<n>` with `_isModeTalent` 1):
        寒芒克洛丝's 中的 (`_probKey` prob: the client casts it instead of the attack — its arrow projectile_chr_kroos2_2 and
        kroos2_attack_start_02), 圣约送葬人's 受选之人 shot; the sim marks such a swing and its 'atk' events with 'T.<n>'.
      2026-11-06: and a child whose own trigger asks for a buff on the operator (`_buffKey` on a GameObject `Trigger…` under
        it, an `_abilityConfigs` group): 焰尾's Attack_T1 / Attack_T1+ (flamtl_t_1[evade], after a dodge), the sim's swing naming it.
      2026-11-07: and a config group's first attack with its own buff condition: 折桠 S2's FirstAttack (branch_s_2[first]).
      2026-12-14: and a child of the mode's attack group (`Body/Attack/<child>`) the sim names on its swing (`signals`, from
        signal_children), unless it is a side below: 遥's ShieldOnly in S1–S3 (the bubble with nothing to attack) — its own lists,
        empty ones too, so its swing no longer casts the mode's (AttackAndShield/FirstAttack's haruka_skill_01_start …).
      2026-11-01: talent[mode] also holds { '<child>': … } — a child of the mode's attack (`Body/Attack/<child>`) the attack
        casts first only while its own validator holds (`SelfConditionalValidator` in its subtree, under the attack's
        AbilityFirstSucceedGroup): 冻河's T2Attack (her mark tocka_t2[aoe_mark] — projectile_chr_tocka_t2 and its
        tocka_attack_02_range_01); the sim marks such a swing and its 'atk' events with the child's name.
      And every child but the last of an AbilityFirstSucceedGroup of the mode (蕾缪安 S2's Aim, 黍 S3's Attack): the mode's lists
        are the last child's.
      side[mode] = { ally: { cast, trail, hit }, foe: { … } } — the children of the mode's attack (`Body/Attack/<child>`) whose
        own Trigger picks one side (`_targetSide` 1 allies / 2 enemies), when both sides are there: 凯尔希·思衡托 S2 HealAlly /
        AttackEnemy (projectile_chr_kalts2_s2_heal / _dmg, start_heal / start_damage) — the attack takes the one of its target.
        2026-11-12: or whose `_abilityConfigs` trigger (the attack group's config pairing it) searches one side — 结城理 Stand_S1
        HealAlly_Lt50Per / MagicAttack, 遥's heal / attack (config_triggers).
      gos = the GameObject paths of those abilities (and below), projs[mode] = their projectile keys, timing[mode] = their
      cast effects' castOpt."""
    n = len(mode_paths)
    talent, side, projs, timing = [None] * n, [None] * n, [set() for _ in range(n)], [{} for _ in range(n)]
    gos = set()
    by_go = {}
    by_pid = {}
    for gp, d, pid in tree:
        by_go.setdefault(gp, []).append(d)
        by_pid[pid] = gp

    def config_triggers(mp, gp):
        """The GameObjects of the `_trigger`s the mode's attack group (`_abilityConfigs`) pairs with an ability at `gp`."""
        out = []
        for x in by_go.get(mp + '/Body/Attack', []):
            for cfg in x.get('_abilityConfigs') or []:
                if not isinstance(cfg, dict):
                    continue
                ab, tr = (by_pid.get((cfg.get(k) or {}).get('m_PathID')) for k in ('_ability', '_trigger'))
                if ab and tr and (ab == gp or ab.startswith(gp + '/')):
                    out.append(tr)
        return out

    def collect(i, ap):
        cast, hit, trail = [], [], []
        for gq, comps in by_go.items():
            if gq != ap and not gq.startswith(ap + '/'):
                continue
            gos.add(gq)
            for x in comps:
                add(cast, effect_names(x.get('_castEffects') or []))
                for k in MODE_HIT_KEYS:
                    add(hit, effect_names(x.get(k) or []))
                for c in x.get('_castEffects') or []:
                    if isinstance(c, dict):
                        for e in c.get('_effects') or []:
                            if isinstance(e, str) and e:
                                timing[i].setdefault(e, cast_timing(c))
                pk = x.get('_projectileKey')
                if isinstance(pk, str) and pk:
                    projs[i].add(pk)
                    if projectiles:
                        pe = projectiles.effects(pk)
                        add(trail, pe['trail'])
                        add(hit, pe['hit'])
        return {'cast': cast, 'trail': trail, 'hit': hit}

    for i, mp in enumerate(mode_paths):
        if not mp:
            continue
        tal, sides = {}, {}
        for gp, comps in by_go.items():
            sub = gp[len(mp):] if gp.startswith(mp + '/') else None
            if sub is None:
                continue
            parts = sub.strip('/').split('/')
            if len(parts) == 3 and parts[:2] == ['Body', 'Talents'] and parts[2].isdigit() and any(x.get('_isModeTalent') == 1 for x in comps):
                tal[f'T.{parts[2]}'] = gp
            if len(parts) == 3 and parts[:2] == ['Body', 'Attack']:
                ts = [x.get('_targetSide') for x in by_go.get(gp + '/Trigger', []) if x.get('_targetSide') in (1, 2)]
                # 2026-11-12: or, in an `_abilityConfigs` group, the side its config's `_trigger` searches — the selectors on
                # that trigger's GameObject (结城理 Stand_S1: HealAlly_Lt50Per's AdvancedSelectorWithinHpRatio `_targetSide` 1,
                # MagicAttack's AdvancedSelector 2, each beside its SelectorTrigger under the child's own Selector)
                if not ts:
                    ts = [x.get('_targetSide') for tg in config_triggers(mp, gp) for x in by_go.get(tg, []) if x.get('_targetSide') in (1, 2)]
                if ts:
                    sides.setdefault('ally' if ts[0] == 1 else 'foe', gp)
                # (the validator's fields are FilterBuffTargetValidator's too: a group's child whose own Selector requires
                # buffs — `_buffs` with `_excludeKey` 0 — is the conditional one)
                group = any(isinstance(x.get('_abilities'), list) for x in by_go.get(mp + '/Body/Attack', []))
                if group and any(x.get('_buffs') and not x.get('_excludeKey') and '_targetOptions' in x for x in by_go.get(gp + '/Selector', [])):
                    tal[parts[2]] = gp
                configs = any(isinstance(x.get('_abilityConfigs'), list) for x in by_go.get(mp + '/Body/Attack', []))
                if configs and any(x.get('_buffKey') for q, cs in by_go.items() if q.startswith(gp + '/Trigger') for x in cs):
                    tal[parts[2]] = gp
                # (a config group's first attack whose own Selector holds a SelfConditionalValidator on a buff of hers: 折桠 S2's
                # FirstAttack, while branch_s_2[first] holds; its swing is the sim's 'FirstAttack'. 2026-11-11: by its Selector, not
                # its name — 维伊's AttackWithMergeBall while she holds veen_charge_ball_merged, the sim's 'AttackWithMergeBall')
                if configs and any(x.get('_checkContainBuffs') == 1 and x.get('_buffKeys') for x in by_go.get(gp + '/Selector', [])):
                    tal[parts[2]] = gp
        # the children of an AbilityFirstSucceedGroup (`_abilities` in order: the first that can cast does; `_fixAffectingAbilityParam`
        # is its field — anim_keys.py): each but the last, the plain attack the group falls back to, casts its own lists on the swing
        # the sim names after it (蕾缪安 S2's Aim before Normal, 黍 S3's Attack before Heal), wherever the group sits in the mode
        first = set()
        for gp, comps in by_go.items():
            if not gp.startswith(mp + '/Body/'):
                continue
            for x in comps:
                if '_fixAffectingAbilityParam' in x and isinstance(x.get('_abilities'), list):
                    kids = [by_pid.get((r or {}).get('m_PathID')) for r in x['_abilities']]
                    for ap in kids[:-1]:
                        name = ap.rpartition('/')[2] if ap and ap.startswith(gp + '/') else None
                        if name and name not in tal:
                            tal[name] = ap
                            first.add(name)
        # 2026-12-14: a child the sim names on its swing (signals) casts its own lists, empty ones too — the mode's are the
        # plain child's (遥 S1–S3 ShieldOnly: no `_castEffects`, its S3 `_replaceGroup` empty, so the bubble casts nothing).
        # One that is a side (sideFx, 遥 Default) keeps that
        for name in sorted(signals or ()):
            gp = f'{mp}/Body/Attack/{name}'
            if gp in by_go and name not in tal and not (len(sides) == 2 and gp in sides.values()):
                tal[name] = gp
        parts = {k: collect(i, ap) for k, ap in sorted(tal.items())}
        parts = {k: v for k, v in parts.items() if k not in first or any(v.values())}   # (a group's child that shows nothing: 死芒's TrySpawnToken)
        # 2026-11-10: a ContinuouslyRangedHeal's `_secondProjectileKey` — the shot of a heal on the same ally as the attack before
        # it (褐果 S2: projectile_chr_chnut_3, its chnut_skill_02_hit_02); the same ability casts it, so its cast list is the
        # mode's own (empty here), and the sim names that attack 'Second'
        for x in by_go.get(mp + '/Body/Attack', []):
            pk = x.get('_secondProjectileKey')
            if isinstance(pk, str) and pk and projectiles:
                pe = projectiles.effects(pk)
                projs[i].add(pk)
                parts['Second'] = {'cast': [], 'trail': list(pe['trail']), 'hit': list(pe['hit'])}
        if parts:
            talent[i] = parts
        if len(sides) == 2:
            side[i] = {k: collect(i, ap) for k, ap in sorted(sides.items())}
    return talent, side, gos, projs, timing


def cast_timing(c):
    """{ s, e, o, d?, once?, t?, p? } of a CastEffectOptions entry (castOpt): t = an InputTargetEffectOptions (on the main
    target), p = its `_useInputPos`; t 2 = a CastTargetEffectOptions (on each cast target: cast_target_timing); t 3 = a hit
    effect of a shooting ability, started on each target as it shoots (s 4: modes_of)."""
    opt = {'s': c.get('_startEvent', 2), 'e': c.get('_endEvent', 3), 'o': c.get('_oneshot', 1)}
    if isinstance(c.get('_delayIfFirstAttack'), (int, float)) and c['_delayIfFirstAttack'] > 0:
        opt['d'] = round(float(c['_delayIfFirstAttack']), 4)
    if c.get('_onlyOnce') == 1:
        opt['once'] = 1
    if '_useInputPos' in c:
        opt['t'] = 1
        if c.get('_useInputPos') == 1:
            opt['p'] = 1
    return opt


def cast_target_timing(d, out):
    """2026-10-26: the castOpt of ability `d`'s `_castTargetEffects` into `out` { name: timing } with t: 2 — a
    CastTargetEffectOptions is a CastEffectOptions created on each of the ability's cast targets (client
    `CastTargetEffectOptions.PlayEffect`): at its `_startEvent` (酒神 phatm2_attack_hit_aim_01 ON_CAST_START, 凛御银灰
    svash2_attack_hit_01 ON_SPELL_ON), a loop one until its `_endEvent`."""
    for c in d.get('_castTargetEffects') or []:
        if isinstance(c, dict):
            for x in c.get('_effects') or []:
                if isinstance(x, str) and x:
                    out.setdefault(x, {**cast_timing(c), 't': 2})


def cast_target_swing(d):
    """{ name: timing } of ability `d`'s `_castTargetEffects` that start at ON_CAST_START (cast_target_timing's s 2)."""
    t = {}
    cast_target_timing(d, t)
    return {k: v for k, v in t.items() if v['s'] == 2}


HEIGHT_NODE = '+ModifyGraphicHolderHeight'
BUFF_START, OWNER_BORN = 0, 12   # Buff.Event ON_BUFF_START / ON_OWNER_BORN (BUFF_FINISH 1 above)


def _height_nodes(o, acc, high=False):
    """Append to `acc` every ModifyGraphicHolderHeight node under `o` as (node, high): `high` = inside the succeed branch of
    an IfElse on CheckHeightTypeOfRootTile HIGHLAND (the height it sets only on a high-ground tile)."""
    if isinstance(o, dict):
        t = str(o.get('$type', ''))
        if t.endswith(HEIGHT_NODE):
            acc.append((o, high))
        cond = o.get('_conditionNode') if t.endswith('+IfElse') else None
        if isinstance(cond, dict) and str(cond.get('$type', '')).endswith('+CheckHeightTypeOfRootTile') and cond.get('_heightType') == 'HIGHLAND':
            _height_nodes(o.get('_succeedNodes'), acc, True)
            _height_nodes(o.get('_failNodes'), acc, high)
            return
        for v in o.values():
            _height_nodes(v, acc, high)
    elif isinstance(o, list):
        for v in o:
            _height_nodes(v, acc, high)


def _trait_fill(nodes, key):
    """Whether a template fills blackboard `key` from the operator's trait buff (`<codename>_tr`) when its own lacks it
    (AssignBuffBlackboardFromOthers: 予愿安洁莉娜's aglna2_height_ctrl[tween] / aglna2_s_2[chant_end] → aglna2_tr's height_offset)."""
    found = []

    def walk(o):
        if isinstance(o, dict):
            if (str(o.get('$type', '')).endswith('+AssignBuffBlackboardFromOthers') and o.get('_blackboardKey') == key
                    and str(o.get('_buffKey') or '').endswith('_tr')):
                found.append(o)
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(nodes)
    return bool(found)


def _height_move(node, nodes, bb, wait):
    """One graphic-holder height move: `to` / `dur` = the buff blackboard's value of the node's `_OffsetKey` / `_durationKey`
    (a key it lists without a value: 0), else null with the key named (`toKey` / `durKey`: build-data reads it from the
    skill's ability blackboard `<ab>@<key>`, or with `tr` the trait's), or the node's own `_offset` / `_duration` when it
    names no key; `wait` s after the cue."""
    own = {b.get('key'): float(b.get('value') or 0) for b in bb or [] if isinstance(b, dict) and isinstance(b.get('key'), str)}
    mv = {'wait': round(wait, 4)}
    for f, key_f, def_f in (('to', '_OffsetKey', '_offset'), ('dur', '_durationKey', '_duration')):
        k = node.get(key_f) or ''
        if not k:
            mv[f] = round(float(node.get(def_f) or 0), 4)
        elif k in own:
            mv[f] = round(own[k], 4)
        else:
            mv[f] = None
            mv[f + 'Key'] = k
            if _trait_fill(nodes, k):
                mv[f + 'Tr'] = True
    return mv


def height_moves(tree, mode_paths, templates):
    """2026-12-16, official client: the graphic-holder height moves of an operator (the buff template node
    ModifyGraphicHolderHeight, which Unit.SetGraphicHolderHeightOffset tweens from the current height to origin + offset over
    the duration, easeOutQuad in game time — docs/rules/render.md 「이륙 높이」). [{ mode, at, ab?, wait, to, dur, … }]:
    `mode` = the mode index whose ability runs the buff (null: a buff outside the modes, at the operator's birth — `at`
    'born'), `at` = the ability event it runs on (`_runActionOnEvent` 2 ON_CAST_START, 4 ON_SPELL_ON — `wait` then holds the
    ability's `_preDelay`), `ab` = the ability's name (its skill blackboard prefix). A buff template's own nodes count at its
    start (ON_BUFF_START, ON_OWNER_BORN); a buff it creates (CreateBuff, with a copy of its blackboard) at that buff's end
    (ON_BUFF_FINISH) adds the created buff's `lifeTime` (司霆惊蛰 leizi2_t_0 → leizi2_t_0[height], 0.2 s). The ON_CAST_END
    [finish] buffs set the same heights again once the tweens are over and are left out. None when there is none."""
    by_go = {}
    for gp, d, _pid in tree:
        by_go.setdefault((d.get('m_GameObject') or {}).get('m_PathID'), []).append(d)
    out = []
    for gp, d, _pid in tree:
        buffs = d.get('_buffs')
        if not isinstance(buffs, list):
            continue
        ev = d.get('_runActionOnEvent')
        mode = next((i for i, mp in enumerate(mode_paths) if mp and (gp == mp or gp.startswith(mp + '/'))), None)
        if mode is not None and ev not in (2, 4):
            continue   # (ON_CAST_END: the [finish] buffs; a mode's passive buffs move nothing in the pool)
        pre = 0.0
        if ev == 4:
            ab = next((x for x in by_go.get((d.get('m_GameObject') or {}).get('m_PathID'), []) if '_preDelay' in x and x is not d), None)
            pre = float(ab.get('_preDelay') or 0) if ab else 0.0
        for b in buffs:
            tk = b.get('templateKey') if isinstance(b, dict) else None
            t = templates.get(tk) if isinstance(tk, str) else None
            if not t:
                continue
            found = []
            for e in (BUFF_START, OWNER_BORN):
                acc = []
                _height_nodes(t.get(e) or [], acc)
                found += [(n, hi, t.get(e), 0.0) for n, hi in acc]
                # the buffs this one creates: their height at their own end, a copy of this blackboard
                for o in t.get(e) or []:
                    sub = o.get('_buff') if isinstance(o, dict) and str(o.get('$type', '')).endswith('+CreateBuff') else None
                    st = templates.get((sub or {}).get('templateKey'))
                    if st:
                        acc = []
                        _height_nodes(st.get(BUFF_FINISH) or [], acc)
                        found += [(n, hi, st.get(BUFF_FINISH), float(sub.get('lifeTime') or 0)) for n, hi in acc]
            for n, hi, nodes, after in found:
                if hi:
                    continue   # (a high-ground branch: skill_heights)
                mv = {'mode': mode, 'at': ev if mode is not None else 'born', **_height_move(n, nodes, b.get('blackboard'), pre + after),
                      'buff': tk}
                if mode is not None:
                    mv['ab'] = gp.split('/')[-1].lower()
                if mv not in out:   # (one template's branches setting the same height: aglna2_height_ctrl[tween])
                    out.append(mv)
    return out or None


def skill_heights(seen, templates):
    """2026-12-16, official client: [height | null per skill] a skill's own templates set on a high-ground tile (a
    ModifyGraphicHolderHeight in the HIGHLAND branch of CheckHeightTypeOfRootTile: 予愿安洁莉娜 S3 aglna2_s_3[mode] 0.4 where
    elsewhere 0.8). `seen` = skill_templates' sets. None when no skill has one."""
    out = []
    for keys in seen:
        acc = []
        for k in sorted(keys):
            for nodes in templates[k].values():
                _height_nodes(nodes, acc)
        vals = sorted({round(float(n.get('_offset') or 0), 4) for n, hi in acc if hi})
        if len(vals) > 1:
            raise SystemExit(f'char_modes: high-ground heights {vals} in one skill ({sorted(keys)}) — docs/rules/render.md 「이륙 높이」')
        out.append(vals[0] if vals else None)
    return out if any(x is not None for x in out) else None


def skill_lift_moves(pids, stree, templates, n_modes):
    """2026-12-16, official client: what a skill prefab itself adds to an operator's height moves (height_moves) —
    ([mode | null per skill] or None, [move, …]): its default mode (`_defaultModeIndex` > 0, the operator's mode from the
    deployment while that skill is picked: 予愿安洁莉娜 S1 → S1_TakeOff, whose ability lifts her as the born state ends), and
    the height moves of the buffs it gives as its chant's closing clip ends (ChantWithProjectileBeforeSkill
    `_buffOnAfterEndAnim`: her S2 aglna2_s_2[chant_end] → the trait's `height_offset` over `height_duration` 1), as
    { mode: null, at: 'chant', skill: <index>, wait, to, dur, … } (_height_move)."""
    by = _skill_parts(stree)
    modes, moves = [], []
    for si, pid in enumerate(pids):
        parts = by.get(pid, []) if pid else []
        dm = next((d['_defaultModeIndex'] for d in parts if isinstance(d.get('_defaultModeIndex'), int)), None)
        modes.append(dm if dm is not None and 0 < dm < n_modes else None)
        for d in parts:
            for b in d.get('_buffOnAfterEndAnim') or []:
                t = templates.get(b.get('templateKey')) if isinstance(b, dict) else None
                for e in (BUFF_START,):
                    acc = []
                    _height_nodes((t or {}).get(e) or [], acc)
                    for n, hi in acc:
                        mv = {'mode': None, 'at': 'chant', 'skill': si, **_height_move(n, t.get(e), b.get('blackboard'), 0.0),
                              'buff': b['templateKey']}
                        if not hi and mv not in moves:
                            moves.append(mv)
    return (modes if any(x is not None for x in modes) else None), moves


def modes_of(path, projectiles=None, tree=None, templates=None):
    """{ modes, proj, cast, hit, trail } of a charpack (per mode, in `_modes` order), or None:
    modes = the mode GameObject names; proj = the projectile keys under each mode; cast = the effects its attacks cast on
    the attacker; hit = those on the target (the emitters' hit lists + its own projectile's WhenHit / WhenReached); trail =
    that projectile's main effect (hitGroups: the mode's per-strike hits — hit_groups, 2026-10-16; tgtStart: its shot's effects on the target as it leaves; chain: a chain shot's line through its targets, chainHit: 1 when it runs through their hit points, 0 their feet; shotFrom: the MountPointType it leaves from when not MUZZLE; castOpt: each cast effect's
    start / end events — 2026-10-10); attach = the effects of the mode's own (Talents, GeneralAbilities, its UnitMode's
    `_generalAbilities`) buffs — not the ones they hand to others (TARGET_BUFF_KEYS) — and the effects its abilities attach
    (`_attachEffects`, an ability's `_effects`), shown on the operator while it lasts (the Default mode's too: fxmap.js
    defaultModeEffects, 2026-10-21). proj lists the mode's own shot first. Directional copies (_down_ …) are left out; of alternative attack abilities (Attack_A/B/C)
    only the first counts — an ability group's (ability_groups, 2026-10-21) go to altFx with each child's own effects, and a
    mode with a Body/Combat ability splits its casts / hits into combatSplit."""
    # 2026-11-07: `tree` — one summon's part of a token bundle (token_modes), `path` its token id
    if tree is None:
        tree, _ = load_tree(path)
    # 2026-11-19: a range setting the battle does not model stops the run (SystemExit passes main's per-pack `except Exception`),
    # and so does a modelled one gone from the prefab (its kit would then be wrong)
    uid, over = Path(str(path)).stem, range_overrides(tree)
    if over and uid not in RANGE_OVERRIDES_MODELLED:
        raise SystemExit(f'char_modes: {uid}: `_overrideRangeId` on at {", ".join(over)} — a UnitDataFlowConfig setting hands a '
                         'skill or talent the range of its source (Delta.rangeId), which the battle does not do; model it (or its '
                         'kit) and list it in RANGE_OVERRIDES_MODELLED (docs/rules/sim.md 「스킬 프리팹의 대상 트리거」)')
    if not over and uid in RANGE_OVERRIDES_MODELLED:
        raise SystemExit(f'char_modes: {uid}: RANGE_OVERRIDES_MODELLED lists it but its prefab has no `_overrideRangeId` setting '
                         f'any more — recheck {RANGE_OVERRIDES_MODELLED[uid]} (docs/rules/sim.md 「스킬 프리팹의 대상 트리거」)')
    root = next((d for _, d, _ in tree if isinstance(d.get('_modes'), list) and d['_modes']), None)
    if root is None:
        return None
    by_pid = {pid: gp for gp, _, pid in tree}
    mode_paths = [by_pid.get(r.get('m_PathID')) or '' for r in root['_modes']]
    modes = [p.split('/')[-1] if p else '?' for p in mode_paths]
    n = len(modes)
    proj, cast, hit, trail, attach, chain, tgt_start = ([[] for _ in range(n)] for _ in range(7))
    chain_hit = [None] * n
    strikes = [None] * n   # 2026-10-16: per mode, its attack's per-strike hits (hit_groups) or shots (strike_projectiles)
    multi = {}
    turn = []
    dirs = []
    # local patch (maintainer report 2026-10-08: 스펙터 디 언체인드's 替身): `attachFoe` = the part of `attach` from buffs of
    # an ability that targets enemies (`_targetOptions.targetSide` 2 on the same GameObject — ghost2_t_1[stand]'s
    # beidong_buff_02 shows on the enemies it hits, not on her); `dollBorn` = the 替身's appearance (`[switch2stand]/StandBorn`
    # `_castEffects`: ghost2_birth_01_start, the blue swirl)
    foe_go = {d['m_GameObject']['m_PathID'] for _, d, _ in tree
              if isinstance(d.get('_targetOptions'), dict) and d['_targetOptions'].get('targetSide') == 2}
    mb = {pid: d for _, d, pid in tree}

    def selects_foes(d):
        """2026-10-10, official client: 아스트젠 더 라이트체이서 S3: whether an ability's `_selector`
        (`Ability._selector`) picks enemies — every range selector of its `_rangeSelectorsList` (or the selector itself)
        with a `_targetSide` says 2. halo2's S3 LinkEnemy: HasBuff / NewBuff, `_targetSide 2` — its buff's effect
        `halo2_skill_03_buff_02` sits on each enemy it holds (a buff effect's owner is the unit holding the buff; how many:
        the skill's `max_target`, which the selectors' `_maxTargetKey` / `_maxNumBlackboardKey` read over their `_maxNum`)."""
        sel = d.get('_selector')
        sd = mb.get(sel.get('m_PathID')) if isinstance(sel, dict) and sel.get('m_PathID') else None
        if not isinstance(sd, dict):
            return False
        subs = [mb.get(r.get('m_PathID')) for r in sd.get('_rangeSelectorsList') or [] if isinstance(r, dict)]
        sides = [x.get('_targetSide') for x in [sd, *subs] if isinstance(x, dict) and isinstance(x.get('_targetSide'), int)]
        return bool(sides) and all(v == 2 for v in sides)
    attach_foe = [[] for _ in range(n)]

    def mode_buffs(i, d):
        """The effects of the buffs ability `d` of mode `i` holds (attach; attachFoe when the ability targets enemies)."""
        # 2026-11-10: an aura ability's `_buffs` (`_removeBuffWhenTargetLeave`: they go to the units of its range and leave with
        # them — 奥尔佳's Talents/1 alga[check_enemy] → alga_buff on every operator round her) are no buff of its owner: the units
        # that hold one draw it (render/fxstatus.js KEY_FX)
        held = held_buff_effects(d)
        own = held_buff_effects({k: v for k, v in d.items() if k != '_buffs'}) if d.get('_removeBuffWhenTargetLeave') == 1 else held
        add(attach[i], own)
        if d.get('m_GameObject', {}).get('m_PathID') in foe_go or selects_foes(d):
            # (an aura on enemies: its buffs are theirs — 归溟幽灵鲨's ghost2_beidong_buff_02 —, but any ability's `_passiveBuffs`
            # are its owner's: 堕梦's range phatm2_range_01, drawn on the enemies he hit in S2 and never on him until 2026-12-26)
            add(attach_foe[i], held_buff_effects({k: v for k, v in d.items() if k != '_passiveBuffs'}))
    # 2026-10-11, official client (docs/rules/fx.md 「입력 대상·루프 타격·클립별 이펙트·배치 이펙트」):
    #  input   — per mode, the `_inputTargetEffects` (their timing in castOpt with t: 1, p: 1 for `_useInputPos`: on the
    #            target's last place when it died);
    #  hitLoop — { name: _endEvent } of the hit entries with `_oneshot` 0 (HitEffectOptions.OnEvent / OnCastFinish:
    #            ended at that event or the cast's finish — 엑시아 angle_attack_01_hit, end 6);
    #  castTgt — the `_castTargetEffects` names (CastTargetEffectOptions.PlayEffect: at the ability's playback speed);
    #  clipFx  — per mode, an UberAnimationEffectEmitter's `_replaceGroup` (OnCastStart: the group of the attack's
    #            clip adds its cast / hit options to that cast — 비나 빅토리아 Attack_1 / Attack_2): { src, loop, groups:
    #            [{ anim, cast, hit }] }
    inputs = [[] for _ in range(n)]
    hit_loop, cast_tgt = {}, []
    clip_fx = [None] * n
    # 2026-10-10, official client — `CastEffectOptions.OnEvent` / `OnCastStart` / `OnCastFinish`: when
    # each cast effect starts and ends: { name: { s: _startEvent, e: _endEvent, o: _oneshot, d?: _delayIfFirstAttack, once?:
    # _onlyOnce, f?: _hookEffectAfterFirstAttack } } per mode (every slot name of the entry, so a directional copy finds its timing). AbilityStandard.Event:
    # 0 ON_ATTACHED, 1 ON_DETACHED, 2 ON_CAST_START (the swing start), 3 ON_CAST_END, 4 ON_SPELL_ON (the strike), 5
    # ON_SPELL_END, 6 ON_ATTACK_FINISH, 7 ON_ATTACK_CHECK_POINT, 8 ON_OVERLOAD (render/fxgame.js onSwing)
    cast_opt = [{} for _ in range(n)]
    # 2026-10-10, official client — `RangedAttack._GetMountPoint`: the shooter's point a mode's shot
    # leaves from, its `_mountPointType` (MountPointType; MUZZLE 2 is the default and left out)
    shot_mp = {}
    hit_aim = []
    # 2026-10-10 (maintainer report: 号角's blocked enemies got her ranged blast): a mode with both melee and ranged
    # attack abilities (要塞: MeleeAttack / BlockedMeleeAttack vs RangedAttack) casts and hits with the effects of the
    # one it uses — `fortress[mode]` = { melee: { cast, hit }, ranged: { cast, hit } } (ranged: + its projectile's hit)
    split = [{'melee': {'cast': [], 'hit': []}, 'ranged': {'cast': [], 'hit': []}} for _ in range(n)]
    # 2026-10-21 (이펙트 연결 전수 ②): a mode with a COMBAT state ability (`UnitMode._combat`, charpack Body/Combat — the attack
    # on an enemy it blocks, Character._FetchCombatTarget) beside its Body/Attack casts and hits with that one's effects on
    # such a swing (the sim's 'swing' 7th field), the attack's (+ its projectile's hit) otherwise: `combatSplit[mode]`
    cpart = [{'attack': {'cast': [], 'hit': []}, 'combat': {'cast': [], 'hit': []}} for _ in range(n)]
    # 2026-12-08 (official client: UnitMode._InitAbilities attaches the abilities its `_combat` / `_attack` point at): the
    # GameObjects of those two abilities decide first — 뮤엘시스's 流形 Melee / Melee_S3 name both `Body/wtrman_melee_Attack`
    # (Combat clip vs Attack clip), which the path rule below cannot tell apart; the path rule stays for the rest
    go_of = lambda d: (d.get('m_GameObject') or {}).get('m_PathID')   # noqa: E731
    ptr_go = []
    for r in root['_modes']:
        um = mb.get(r.get('m_PathID')) if isinstance(r, dict) else None
        g = {}
        for k in ('combat', 'attack'):
            ref = (um or {}).get('_' + k)
            ab = mb.get(ref.get('m_PathID')) if isinstance(ref, dict) and ref.get('m_PathID') and not ref.get('m_FileID') else None
            g[k] = go_of(ab) if ab else None
        ptr_go.append({g['combat']: 'combat', g['attack']: 'attack'} if g['combat'] and g['attack'] and g['combat'] != g['attack'] else {})
    doll_born, doll_back = [], []
    # 2026-10-16 (이펙트 연결 전수 묶음 3): a 驭械术师's drones — per mode, its `Funnel*` abilities (their projectile and mount
    # point) and their FunnelEffectEmitter (same GameObject), and the drone's idle look of a mode without an emitter: the buffs
    # of the mode's `Effect` GameObjects (funnel_entries below)
    fun_ab, fun_em, fun_idle = [{} for _ in range(n)], [{} for _ in range(n)], [[] for _ in range(n)]
    for gp, d, _ in tree:
        if '[switch2stand]/StandBorn' in gp:
            add(doll_born, effect_names(d.get('_castEffects') or []))
        # 2026-10-24 (묶음 S4): and the switch back to the 本体 ([switch2normal]/StandBorn: ghost2_birth_empty_03)
        if '[switch2normal]/StandBorn' in gp:
            add(doll_back, effect_names(d.get('_castEffects') or []))
    # 2026-10-21: a mode talent / a per-side child of the attack (mode_parts) keeps its effects to itself
    talent, side, part_go, part_proj, part_timing = mode_parts(tree, mode_paths, projectiles, signal_children().get(uid))
    # alternatives: the first sibling (by name) of each parent stands for all
    alt_first = {}
    for gp, _, _ in tree:
        par, _, name = gp.rpartition('/')
        if ALTERNATIVE.match(name):
            alt_first[par] = min(alt_first.get(par, name), name)

    def skipped(gp):
        parts = gp.split('/')
        for k in range(1, len(parts)):
            par, name = '/'.join(parts[:k]), parts[k]
            if ALTERNATIVE.match(name) and alt_first.get(par) != name:
                return True
        return False

    def keys(o, out):
        if isinstance(o, dict):
            for k, v in o.items():
                if k in ('_projectileKey', '_duoProjectileKey') and isinstance(v, str) and v:
                    out.append(v)
                else:
                    keys(v, out)
        elif isinstance(o, list):
            for v in o:
                keys(v, out)
    # 2026-10-31, official client: a ranged attack casts on each target as it shoots (RangedAttack.OnCastOnTarget →
    # AbilityStandard.OnCastOnTarget → each behaviour's OnCastOnTarget → UberEffectEmitter → HitEffectOptions.OnCastOnTarget),
    # so the hit effects of an emitter beside an ability that fires a projectile start on the target at the shot, not when
    # the projectile hits — castOpt t: 3 (烛煌 S3 blaze2_skill_03_hit, 录武官, 能天使 S2 / S3)
    shot_gos = {gp for gp, d, _ in tree if isinstance(d.get('_projectileKey'), str) and d['_projectileKey']}
    for gp, d, _ in tree:
        i = next((k for k, mp in enumerate(mode_paths) if mp and (gp == mp or gp.startswith(mp + '/'))), None)
        if i is None:
            continue
        found = []
        keys(d, found)
        leaf = gp.rpartition('/')[2]
        if FUNNEL.match(leaf):
            if isinstance(d.get('_idleEffect'), list):
                fun_em[i][gp] = d
            elif isinstance(d.get('_projectileKey'), str) and d['_projectileKey']:
                fun_ab[i].setdefault(gp, d)
        if leaf == 'Effect' and i == 0:   # [추정] the drone's own look: only the Default mode's (S2 modes' are skill buffs)
            add(fun_idle[i], buff_effects(d))
        add(turn, turned(d))
        dir_groups(d, dirs)
        for k in found:
            if k not in proj[i]:
                proj[i].append(k)
        if isinstance(d.get('_projectileKey'), str) and d['_projectileKey'] and isinstance(d.get('_mountPointType'), int):
            shot_mp.setdefault((i, d['_projectileKey']), d['_mountPointType'])
        if skipped(gp) or any(TOKEN_FIRE.search(x) or MANUAL_BURST.match(x) for x in gp.split('/')):
            continue
        if gp in part_go:
            continue
        ab = gp.rpartition('/')[2]
        kind = 'melee' if MELEE_ABILITY.match(ab) else 'ranged' if RANGED_ABILITY.match(ab) else None
        if kind and '/Body/Attack/' in gp[len(mode_paths[i]):] + '/':
            part = split[i][kind]
            part['seen'] = True
            add_mode(part['cast'], effect_names(d.get('_castEffects') or []), modes[i])
            for k in MODE_HIT_KEYS:
                add(part['hit'], effect_names(d.get(k) or []))
            if projectiles and isinstance(d.get('_projectileKey'), str) and d['_projectileKey']:
                add(part['hit'], projectiles.effects(d['_projectileKey'])['hit'])
        csub = gp[len(mode_paths[i]):] + '/'
        ck = ptr_go[i].get(go_of(d)) or ('combat' if csub.startswith('/Body/Combat/') else 'attack' if csub.startswith('/Body/Attack/') else None)
        if ck:
            part = cpart[i][ck]
            part['seen'] = True
            add_mode(part['cast'], effect_names(d.get('_castEffects') or []), modes[i])
            for k in MODE_HIT_KEYS:
                add(part['hit'], effect_names(d.get(k) or []))
            if projectiles and isinstance(d.get('_projectileKey'), str) and d['_projectileKey']:
                add(part['hit'], projectiles.effects(d['_projectileKey'])['hit'])
        add_mode(cast[i], effect_names(d.get('_castEffects') or []), modes[i])
        add(inputs[i], effect_names(d.get('_inputTargetEffects') or []))
        add(cast_tgt, effect_names(d.get('_castTargetEffects') or []))
        cast_target_timing(d, cast_opt[i])
        if gp in shot_gos and not hit_groups(d):
            for c in d.get('_hitEffects') or []:
                for x in (c.get('_effects') or []) if isinstance(c, dict) else []:
                    if isinstance(x, str) and x:
                        cast_opt[i].setdefault(x, {'s': 4, 'e': int(c.get('_endEvent', 3)), 'o': int(c.get('_oneshot', 1)), 't': 3})
        for c in [*(d.get('_castEffects') or []), *(d.get('_inputTargetEffects') or [])]:
            if not isinstance(c, dict):
                continue
            opt = cast_timing(c)
            # `_hookEffectAfterFirstAttack` (CastEffectOptions.PlayEffect): that name instead of the entry's own on every attack
            # but a first one — `f` 1 only on a first attack, 2 only on the others (左乐; the stand-ins' own entry is empty)
            hook = c.get('_hookEffectAfterFirstAttack')
            hook = hook if isinstance(hook, str) and hook else None
            for x in c.get('_effects') or []:
                if isinstance(x, str) and x:
                    cast_opt[i].setdefault(x, {**opt, 'f': 1} if hook else opt)
            if hook:
                add(cast[i], [hook])
                cast_opt[i].setdefault(hook, {**opt, 'f': 2})
        hg = hit_groups(d)
        if hg and strikes[i] is None:
            strikes[i] = hg
        sp = strike_projectiles(d)
        if sp and i not in multi:
            multi[i] = (sp, d)
        for c in [*(c for k in MODE_HIT_KEYS for c in d.get(k) or []), *group_hit_entries(d)]:
            if isinstance(c, dict) and c.get('_oneshot', 1) == 0:
                for x in c.get('_effects') or []:
                    if isinstance(x, str) and x:
                        hit_loop.setdefault(x, int(c.get('_endEvent', 3)))
        if isinstance(d.get('_replaceGroup'), list) and d['_replaceGroup'] and clip_fx[i] is None:
            groups = []
            for g in d['_replaceGroup']:
                if not isinstance(g, dict) or not isinstance(g.get('anim'), str):
                    continue
                gc, gh = [], []
                add(gc, effect_names(g.get('effectOptions') or []))
                add(gh, effect_names(g.get('hitEffectOptions') or []))
                for c in g.get('effectOptions') or []:
                    if isinstance(c, dict):
                        for x in c.get('_effects') or []:
                            if isinstance(x, str) and x:
                                cast_opt[i].setdefault(x, cast_timing(c))
                groups.append({'anim': g['anim'], 'cast': gc, 'hit': gh})
            if any(g['cast'] or g['hit'] for g in groups):
                clip_fx[i] = {'src': d.get('_sourceAnimKey') or '', 'loop': int(d.get('_loopType') or 0), 'groups': groups}
        for k in MODE_HIT_KEYS:
            # a MultiHitUberEffectEmitter's own `_hitEffects` play only with `_keepBaseHitEffect` (hit_groups)
            if k != '_hitEffects' or not hg or hg.get('keep'):
                add(hit[i], effect_names(d.get(k) or []))
            # 2026-10-10, official client — `HitEffectOptions.OnCastOnTarget`: a hit effect
            # whose entry has `_useOwnerToTargetDirection` is turned along the attacker → target line (언더플로우 S2
            # udflow_skill_02_hit_01), the others take the attacker's facing (render/fxgame.js `hitAim`)
            for c in d.get(k) or []:
                if isinstance(c, dict) and c.get('_useOwnerToTargetDirection') == 1:
                    add(hit_aim, [x for x in c.get('_effects') or [] if isinstance(x, str) and x])
        for c in group_hit_entries(d):
            if c.get('_useOwnerToTargetDirection') == 1:
                add(hit_aim, [x for x in c.get('_effects') or [] if isinstance(x, str) and x])
        # the mode's own buffs (its Talents abilities: 丰川祥子 S3's oblvns_s_3[eff] → the range effect) show their effect on
        # the operator while the mode lasts; buffs an attack puts on its target (_activeBuffs) are not these. So do the
        # buffs of the mode's GeneralAbilities (local patch, maintainer report: 스펙터 디 언체인드 S2's
        # ghost_s_2[effect] → ghost2_skill_02_buff_02, the red ring on her saw, and buff_03; every operator by the maintainer's
        # decision 2026-10-08 「켜줘」)
        sub = gp[len(mode_paths[i]):] + '/'
        if '/Talents/' in sub or '/GeneralAbilities/' in sub:
            mode_buffs(i, d)
        # effects a mode's abilities attach while they run: an emitter's `_attachEffects`, and an ability's own `_effects`
        # list (비르투오사 S3's GeneralAbilities: cello_skill_03_buff_01 / _front_02 / _range — her range)
        add(attach[i], effect_names(d.get('_attachEffects') or []))
        if isinstance(d.get('_effects'), list) and all(isinstance(x, str) for x in d['_effects']):
            add(attach[i], d['_effects'])
    # 2026-10-21 (maintainer decision 2026-10-21): the abilities a mode attaches with itself are its UnitMode's
    # `_generalAbilities`, wherever they sit — 阵法术师's trait buffs: 卡涅利安 Modes/Default/Trait_Eff and S1_Enhance/Trait_Eff
    # (billro_trait_eff → billro_beidong_buff_03), 蜜蜡 Modes/Default itself (beewax_c_disarmed → beewax_buff_01_start), which
    # the path rule above never saw
    for i, mp in enumerate(mode_paths):
        um = next((x for gp, x, _ in tree if gp == mp and isinstance(x.get('_generalAbilities'), list)), None)
        for r in (um or {}).get('_generalAbilities') or []:
            pid = r.get('m_PathID') if isinstance(r, dict) else None
            if pid and isinstance(mb.get(pid), dict) and not skipped(by_pid.get(pid) or ''):
                mode_buffs(i, mb[pid])
    # the mode's own shot first (projectile_chr_<name>[_default|_s<n>|_<X>]) — drones / talent shots after it; only that
    # projectile's hit / trail effects are the mode's (whitw2's funnels hit with their own when they fire)
    short = re.sub(r'^(char|token)_\d+_', '', Path(path).stem)
    main = re.compile(rf'^projectile_chr_{re.escape(short)}(_default|_s\d+|_[a-z])?$', re.I)
    for i in range(n):
        proj[i].sort(key=lambda k: 0 if main.match(k) else 1)
        own_shot = next((k for k in proj[i] if k not in part_proj[i]), None)   # not a mode talent's / a per-side child's
        if projectiles and own_shot:
            e = projectiles.effects(own_shot)
            add(hit[i], e['hit'])
            add(trail[i], e['trail'])
            add(chain[i], e['line'])
            chain_hit[i] = e['lineHit']
            # 2026-10-16: its `_effectsToTargetWhenStart` — on the target as the shot leaves (client EffectBehaviour, played
            # at the projectile's start): 银灰's svrash_attack_01_trail, 迷迭香's rosmon_attack_A_hit_01 …
            add(tgt_start[i], [x for x in e['start'] if x not in e['zone']])
    if projectiles:
        for i, (keys, ab) in multi.items():
            if strikes[i] is None:
                own = set(x for k in keys for x in projectiles.effects(k)['hit'])
                strikes[i] = shot_groups(projectiles, keys, [x for x in hit[i] if x not in own], ab)
    # 2026-10-21: the alternatives of an ability group (ability_groups): each child's own effects leave the mode's lists (which
    # held the first child's) for altFx — the renderer picks the child of the clip the model swings
    alt_fx, alt_own, alt_timing, alt_tgt = ability_groups(tree, mode_paths, by_pid, projectiles)
    add(cast_tgt, alt_tgt)
    for i in range(n):
        for k, v in alt_timing[i].items():
            cast_opt[i].setdefault(k, v)
        mine = alt_own[i]
        if not mine:
            continue
        for lst in (cast[i], hit[i], tgt_start[i], *(x for p in cpart[i].values() for x in (p['cast'], p['hit']))):
            lst[:] = [x for x in lst if x not in mine]
        sg = strikes[i]
        if isinstance(sg, dict):
            for k in ('g', 'starts', 'shots'):
                if isinstance(sg.get(k), list):
                    sg[k] = [[x for x in g if x not in mine] if isinstance(g, list) else g for g in sg[k]]
            if isinstance(sg.get('base'), list):
                sg['base'] = [x for x in sg['base'] if x not in mine]
    for i in range(n):
        for k, v in part_timing[i].items():
            cast_opt[i].setdefault(k, v)
    shot_from = [shot_mp.get((i, proj[i][0])) if proj[i] else None for i in range(n)]
    ammo = [counters_in(tree, lambda gp, mp=mp: bool(mp) and (gp == mp or gp.startswith(mp + '/'))) for mp in mode_paths]
    res = {'modes': modes, 'proj': proj, 'cast': cast, 'hit': hit, 'trail': trail, 'attach': attach}
    if any(ammo):
        res['ammoMode'] = ammo   # (main turns it into the skills' `ammoEnd`: skill_ammo_ends)
    if any(cast_opt):
        res['castOpt'] = cast_opt
    # 2026-10-16: a chain shot's line through its targets (Projectiles: the chain graphic), per mode
    if any(chain):
        res['chain'] = chain
        res['chainHit'] = [chain_hit[i] if chain[i] else None for i in range(n)]   # 1: the hit points, 0: the feet
    if any(strikes):
        res['hitGroups'] = strikes
    if any(tgt_start):
        res['tgtStart'] = tgt_start
    if any(inputs):
        res['input'] = inputs
    if hit_loop:
        res['hitLoop'] = hit_loop
    if cast_tgt:
        res['castTgt'] = cast_tgt
    if any(clip_fx):
        res['clipFx'] = clip_fx
    if any(alt_fx):
        res['altFx'] = alt_fx
    if any(talent):
        res['talentAtk'] = talent
    if any(side):
        res['sideFx'] = side
    combat_split = [{k: {'cast': p[k]['cast'], 'hit': p[k]['hit']} for k in ('attack', 'combat')}
                    if p['attack'].get('seen') and p['combat'].get('seen') else None for p in cpart]
    if any(combat_split):
        res['combatSplit'] = combat_split
    # 2026-10-11, official client — `Character.get_startEffect`: the deploy effect is the
    # prefab root's `_startEffect`, else common_char_birth_01 (a token: common_call_start_01); a mode's
    # `_overrideStartEffect` comes first (`Character.GetStartEffect`). The dead effect: `_deadEffect`, else
    # common_char_die_01. `startOnce` = `_onlyPlayStartEffectOnce`.
    if isinstance(root.get('_startEffect'), str) and root['_startEffect']:
        res['start'] = root['_startEffect']
    if root.get('_onlyPlayStartEffectOnce') == 1:
        res['startOnce'] = 1
    if isinstance(root.get('_deadEffect'), str) and root['_deadEffect']:
        res['dead'] = root['_deadEffect']
    # 2026-10-16, official client — `Unit.AttachCommonAbilities`: every ability of the prefab root's
    # `_commonAbilities` is attached with the unit, outside its modes. `common` = the effects of the buffs those abilities
    # put on the unit itself for good (`lifeTimeType` 2 INFINITY): 新约能天使's wings and halo, 引星棘刺's weapon
    # glow. An ability that plays a clip, casts effects or picks targets (凯尔希·思衡托's RespawnBorn) is not such a passive.
    common = []
    for r in root.get('_commonAbilities') or []:
        ap = by_pid.get(r.get('m_PathID')) if isinstance(r, dict) else None
        comps = [x for gp, x, _ in tree if ap and gp == ap]
        if not comps or any(x.get('_animKey') or x.get('_castEffects') or (x.get('_selector') or {}).get('m_PathID')
                            or (x.get('_targetValidator') or {}).get('m_PathID') or '_waitForAttackEvent' in x for x in comps):
            continue
        for x in comps:
            add(common, [b['overrideEffectKey'] for b in x.get('_buffs') or []
                         if isinstance(b, dict) and b.get('lifeTimeType') == 2 and isinstance(b.get('overrideEffectKey'), str)])
    if common:
        res['common'] = common
    mode_start = []
    for mp in mode_paths:
        md = next((x for gp, x, _ in tree if gp == mp and '_overrideStartEffect' in x), None)
        v = md.get('_overrideStartEffect') if md else None
        mode_start.append(v if isinstance(v, str) and v else None)
    if any(mode_start):
        res['modeStart'] = mode_start
    if any(x is not None and x != 2 for x in shot_from):
        res['shotFrom'] = [None if x == 2 else x for x in shot_from]
    if turn:
        res['turn'] = turn
    if dirs:
        res['dirs'] = dirs
    if any(attach_foe):
        res['attachFoe'] = attach_foe
    if doll_born:
        res['dollBorn'] = doll_born
    if doll_back:
        res['dollBack'] = doll_back
    if hit_aim:
        res['hitAim'] = hit_aim
    fortress = [{k: {'cast': s[k]['cast'], 'hit': s[k]['hit']} for k in ('melee', 'ranged')}
                if s['melee'].get('seen') and s['ranged'].get('seen') else None for s in split]
    if any(fortress):
        res['fortress'] = fortress
    funnels = [funnel_entries(fun_ab[i], fun_em[i], fun_idle[i], projectiles) for i in range(n)]
    if any(funnels):
        res['funnels'] = funnels
    charge = charge_effects(tree, by_pid) or ex_charge_effects(tree, mode_paths)
    if charge:
        res['charge'] = charge
    range_talents = range_talent_keys(tree)
    if range_talents:
        res['rangeTalents'] = range_talents
    # 2026-12-16: the graphic-holder height moves (height_moves; `templates` = buff_templates, main's runs only)
    heights = height_moves(tree, mode_paths, templates) if templates else None
    if heights:
        res['height'] = heights
    return res


def range_talent_keys(tree):
    """2026-11-16: the talents whose own range replaces the operator's default attack range — the prefabKeys `<n>` of the
    charpack's `Talents/<n>` objects with `_overrideDefaultRangeId` 1 (霜叶's 掩护打击: elite 3-12 → its 3-1). The battle
    builds every mode's range from it (Character.GetModeRangeId: the skill's range, else this talent's, else the default);
    tools/build-data.mjs marks the talent record `attackRange` when its candidate has a rangeId (shared/loadoutRecord.js
    attackRangeGrid, the prep card and board range)."""
    keys = set()
    for path, d, _ in tree:
        parts = path.split('/')
        if len(parts) >= 2 and parts[-2] == 'Talents' and d.get('_overrideDefaultRangeId') == 1:
            keys.add(parts[-1])
    return sorted(keys)


# 2026-11-19: the units whose UnitDataFlowConfig `_overrideRangeId` setting the battle models, with where (range_overrides)
RANGE_OVERRIDES_MODELLED = {
    # source SKILL → target TALENT: her 指挥中心's talent 广域覆盖 takes its passive skill's range (x-5 / x-4 / x-6 by her skill)
    'token_10066_closur_ourbase': 'server/sim/content/kits/ops/op-closur.js baseKit: the 指挥中心 range is its skill rangeGrid',
}


def range_overrides(tree):
    """2026-11-19, official client: the settings of a unit prefab that change a skill's or talent's range — a
    UnitDataFlowConfig setting (the root's `_config` list) with `_overrideRangeId` on makes `ModifierConfig.CreateModifier`
    hand its target the rangeId of its source (`_source` / `_target`: TALENT 0, SKILL 1, TRAIT 2; `Delta.rangeId`, taken by
    `BasicSkill.AssignData` over the skill table's). No pool operator's charpack has one (all 133 settings off, EN and CN,
    2026-11-18); of the summons only RANGE_OVERRIDES_MODELLED. The battle has no generic path for it, so modes_of stops on
    any other. → the paths of every dict with the field set, searched through the whole tree so no other place hides one."""
    out = []

    def walk(o, at):
        if isinstance(o, dict):
            if o.get('_overrideRangeId'):
                out.append(at)
            for k, v in o.items():
                walk(v, f'{at}.{k}')
        elif isinstance(o, list):
            for i, v in enumerate(o):
                walk(v, f'{at}[{i}]')
    for gp, d, _ in tree:
        walk(d, gp or '?')
    return out


def charge_effects(tree, by_pid):
    """2026-10-21, official client (이펙트 묶음 D) — a 秘术师's stored attack energies: the charpack's ChargableAttackGroup
    (`_maxChargeTimes`, `_abilities` = its charge abilities) carries a MultiChargeUberEffectEmitter on its GameObject.
    `OnEvent` sets the charge index to `GetChargeTimes()` and, in a charge action (a store),
    `CreateChargeEffects` runs `_chargeEffectGroups[index]`'s entries — ChargeEffectOptions keep what they create
    (`CreateEffect`) until `ClearChargeEffects`: at the next cast on a target that is no store
    (`OnCastOnTarget`, the release) or ON_DETACHED. 深靛: [0] indigo_attack_charge_02 (SPECIAL_1 = mount 6), [1] _03
    (8), [2] _04 (9), [3] _05 (5) — the points the stored projectiles leave from (`_mountPointForProjectiles` [6, 8, 9, 5]).
    Each charge ability's own emitter casts its group's entries with the store (all indigo_attack_charge_01_start).
    2026-11-06, official client — a MergeableChargeUberEffectEmitter (维伊) also has `_mergedChargeEffectGroups`,
    `_mergeSize`, and `_chargeCastGroups` / `_mergedChargeCastGroups`: what each held slot casts as a real attack starts
    (`DealWithChargeCastEffectsOnEvent`). → `merged`, `mergeSize`, `release`, `mergedRelease` (fxgame.js chargeStore).
    Returns { hold: [[names] per index], cast: [names], … } or None."""
    groups = [(gp, d) for gp, d, _ in tree if '_maxChargeTimes' in d and isinstance(d.get('_abilities'), list)]
    if not groups:
        return None
    go_of = lambda d: (d.get('m_GameObject') or {}).get('m_PathID')   # noqa: E731
    emitters = {go_of(d): d for _, d, _ in tree if isinstance(d.get('_chargeEffectGroups'), list)}
    comp_go = {pid: go_of(d) for _, d, pid in tree}

    def names(g):
        out = []
        for opt in (g or {}).get('effects') or []:
            if isinstance(opt, dict):
                add(out, [x for x in opt.get('_effects') or [] if isinstance(x, str) and x])
        return out
    hold, cast, extra = [], [], {}
    for _, g in groups:
        em = emitters.get(go_of(g))
        if em:
            hold = [names(x) for x in em['_chargeEffectGroups']]
            if em.get('_mergedChargeEffectGroups'):
                extra['merged'] = [names(x) for x in em['_mergedChargeEffectGroups']]
                extra['mergeSize'] = em.get('_mergeSize')
                extra['release'] = [names(x) for x in em.get('_chargeCastGroups') or []]
                extra['mergedRelease'] = [names(x) for x in em.get('_mergedChargeCastGroups') or []]
        for r in g['_abilities']:
            sub = emitters.get(comp_go.get(r.get('m_PathID'))) if isinstance(r, dict) else None
            for x in (sub or {}).get('_chargeEffectGroups') or []:
                add(cast, names(x))
    return {'hold': hold, 'cast': cast, **extra} if any(hold) or cast else None


def charge_group_names(g):
    """The effect names of one ChargeEffectGroup / ChargeCastGroup (`effects` = options with `_effects`)."""
    out = []
    for opt in (g or {}).get('effects') or []:
        if isinstance(opt, dict):
            add(out, [x for x in opt.get('_effects') or [] if isinstance(x, str) and x])
    return out


def ex_charge_effects(tree, mode_paths):
    """2026-11-16, official client — a 秘术师 whose every mode stores through its own ExChargeRangedAttack (黑键): the mode's
    attack (`Modes/<mode>/Body/Attack`) names it as `_chargeAbility` (attached and detached with the mode,
    `_attachAndDetach`), and that ability's GameObject carries MultiExChargeUberEffectEmitters. One with `_isExEffectEmitter`
    0 counts the ability's charges (`GetChargeIndex`: the trait's energies) and draws while it stores one of them
    (`IsInChargeAction` and not `IsExChargeAction`); one with 1 counts its ex charges (`GetExChargeTimes`: the elite
    energies) and draws while it stores one of those. Either creates `_chargeEffectGroups[count before the store]`, keeps it
    until its cast on a target that is no store (`OnCastOnTarget` — the ex one only when `ValidateTarget` passes: an elite
    or leader enemy), `ConsumeChargeTimes` (one top group per spent energy) or ON_DETACHED, and recreates the groups below
    its count at ON_ATTACHED (`_chargeEffectStartEvent`): the mode switch; each held group casts its `_chargeCastGroups`
    entry as a real attack starts. → { cast: [], byMode: [{ hold, release, exHold, exRelease } | None per mode] }
    (fxgame.js chargeStore / chargeSync), or None."""
    by_pid = {pid: d for _, d, pid in tree}
    go_of = lambda d: (d.get('m_GameObject') or {}).get('m_PathID')   # noqa: E731
    emitters = {}
    for _, d, _ in tree:
        if isinstance(d.get('_chargeEffectGroups'), list) and '_isExEffectEmitter' in d:
            emitters.setdefault(go_of(d), []).append(d)
    if not emitters:
        return None
    out = []
    for mp in mode_paths:
        att = next((d for gp, d, _ in tree if mp and gp == f'{mp}/Body/Attack' and isinstance(d.get('_chargeAbility'), dict)), None)
        ab = by_pid.get(att['_chargeAbility'].get('m_PathID')) if att else None
        row = {}
        for em in emitters.get(go_of(ab), []) if ab else []:
            ex = em['_isExEffectEmitter']
            if ex not in (0, 1):
                raise ValueError(f'{mp}: _isExEffectEmitter {ex!r}')
            row['exHold' if ex else 'hold'] = [charge_group_names(x) for x in em['_chargeEffectGroups']]
            row['exRelease' if ex else 'release'] = [charge_group_names(x) for x in em.get('_chargeCastGroups') or []]
        out.append(row or None)
    return {'cast': [], 'byMode': out} if any(out) else None


def funnel_entries(abilities, emitters, idle, projectiles):
    """2026-10-16, official client — `FunnelEffectEmitter.OnEvent`: ON_ATTACHED plays its `_idleEffect`
    (and `_idleBackEffect`, shown instead while the owner faces back: `_UpdateIdleEffect`), ON_CAST_START plays its
    `_disappearEffect` and pauses the idle ones (`_setActiveFalseWhenPause`: hidden too), ON_ATTACK_FINISH plays its
    `_appearEffect` and resumes them, ON_DETACHED finishes them; `_PlayEffect` creates each on the owner, facing
    its way. A mode's drones: [{ idle, back, hide, show, over, off, proj, from, speed, trail, hit, seq, overSeq, wait, attach,
    delay, lock }…] by GameObject name, or { idle } first for a mode whose drone is a buff's look (`idle`: its `Effect`
    GameObjects — the 驭械术师 Default modes: 耶拉 kjera_token_default, 洛洛 rockr_token_01, 至简 malist_drone); [] for a mode
    without drones.
    The projectile (2026-10-16, official client): `attach` = its movement is AttachToTarget (set on the target
    each tick, no flight); `delay` = that movement's `_delayTime` with `_delayAfterReached` (OnTick:
    reached, then `EnsureLifeTime(_delayTime)` — it ends that long after its hit); `lock` = its SimpleProjectile
    `_hitNumType` INFINITY (2): it stays on its target and hits on every attack until the target is gone or the skill ends;
    `seq` / `overSeq` = its SequenceEffectBehaviour `_effectGroups` / `_overloadGroups` when there is more than one: each hit
    plays the next group (OnHitTarget steps `m_currentEffectGroupIndex`, back to 0 past the last)."""
    if not abilities and not emitters:
        return []
    out = []
    for gp in sorted(set(abilities) | set(emitters)):
        a, e, x = abilities.get(gp) or {}, emitters.get(gp) or {}, {}
        for k, src in (('idle', '_idleEffect'), ('hide', '_disappearEffect'), ('show', '_appearEffect')):
            if e.get(src):
                x[k] = [v for v in e[src] if isinstance(v, str) and v]
        if e.get('_useIdleBackEffect') == 1 and e.get('_idleBackEffect'):
            x['back'] = [v for v in e['_idleBackEffect'] if isinstance(v, str) and v]
        if e.get('_useOverloadEffect') == 1 and e.get('_overloadIdleEffect'):
            x['over'] = [v for v in e['_overloadIdleEffect'] if isinstance(v, str) and v]
        if e.get('_setActiveFalseWhenPause') == 1:
            x['off'] = 1
        key = a.get('_projectileKey')
        if key:
            x['proj'] = key
            if isinstance(a.get('_mountPointType'), int):
                x['from'] = a['_mountPointType']
            if a.get('_waitForProjectileInvalid') == 1:
                x['wait'] = 1   # its ON_ATTACK_FINISH comes when the projectile ends
            if projectiles:
                pe = projectiles.effects(key)
                x['trail'], x['hit'] = pe['trail'], list(pe['hit'])
                for d in projectiles.roots.get(key, []):
                    if isinstance(d.get('_speed'), (int, float)) and d['_speed'] > 0:
                        x.setdefault('speed', d['_speed'])   # tiles / s
                    if '_followTarget' in d and '_attachToMountPoint' in d:   # AttachToTarget
                        x['attach'] = 1
                        if d.get('_delayAfterReached') == 1 and isinstance(d.get('_delayTime'), (int, float)) and d['_delayTime'] > 0:
                            x['delay'] = round(d['_delayTime'], 4)
                    if '_hitNumType' in d and d['_hitNumType'] == 2:   # SimpleProjectile, LifeType.INFINITY hits
                        x['lock'] = 1
                    for gk, xk in (('_effectGroups', 'seq'), ('_overloadGroups', 'overSeq')):
                        if xk == 'overSeq' and d.get('_enableOverloadEffect') != 1:
                            continue
                        g = [effect_names(e.get('effectsWhenHit') or []) for e in d.get(gk) or [] if isinstance(e, dict)]
                        if len(g) == 1 and xk == 'seq':
                            add(x['hit'], g[0])
                        elif len(g) > 1:
                            x[xk] = g
        out.append(x)
    if idle and not any(x.get('idle') for x in out):
        out.insert(0, {'idle': idle})
    return out


LIFE_INFINITY = 2   # Buff lifeTimeType (fx_bindings.py prints it INFINITY)
LIFE_DURATION = 1   # a talent's buff with no `durationKey` of its own: as long as its token's talent `duration`, its life
# Drawn by hand as the summon's look or a kit event: fxgame.js SUMMON_LOOK, kitofficial.js (小火龙's 冰靶子 sbell2_tile_frozen);
# 全自动造型仪's two layers by the kit's buffs of the same keys (op-robrta.js COUNT_KEYS: a strike takes one off)
TOKEN_FX_BY_HAND = frozenset({'token_aglna2_agairp_01', 'phatm2_skill_03_prison_01', 'sbell2_tile_frozen', 'token_robrta_buff_03', 'token_robrta_buff_04'})


def token_default_mode_path(rel):
    """A token prefab's path (below its root) of an ability it holds in its default mode: under Modes/Default, or outside
    Modes altogether (Others/…/CommonAbilities, a token with no modes' Talents). Another mode attaches it only there."""
    return not rel.startswith('Modes/') or rel.startswith('Modes/Default/')


def token_records():
    """(data/assets.json tokens, data/tokens.json tokens, the other summons' records — data/backups.json tokens and every
    season's data/seasons/<id>/tokens.json —, { token id: its owner's charId })."""
    assets = json.loads((ROOT / 'data/assets.json').read_text(encoding='utf-8')).get('tokens') or {}
    toks = json.loads((ROOT / 'data/tokens.json').read_text(encoding='utf-8'))
    toks = toks.get('tokens', toks)
    owners = {tid: a['owner'] for tid, a in assets.items() if isinstance(a, dict) and a.get('owner')}
    backups = json.loads((ROOT / 'data/backups.json').read_text(encoding='utf-8')).get('tokens') or {}
    # 2026-11-07: a season's own summons (data/seasons/<id>/tokens.json), as tools/build-fx-templates.mjs reads them; their
    # `owners` are chess ids
    char_of = {c.get('chessId'): body_id(c) for c in chess_records() if c.get('chessId') and body_id(c)}
    for f in sorted((ROOT / 'data/seasons').glob('*/tokens.json')):
        for tid, rec in json.loads(f.read_text(encoding='utf-8')).items():
            backups.setdefault(tid, rec)
    for tid, rec in backups.items():
        o = (rec.get('owners') or [None])[0] if isinstance(rec, dict) else None
        if isinstance(o, str) and o:
            o = o.split('@')[0]
            owners.setdefault(tid, char_of.get(o, o))
    return assets, toks, backups, owners


def token_auras(tree, client):
    """2026-10-22 (upstream 5209873f's symptom, docs/rules/fx.md 「소환물 스킬 오라」): the effects a summon's skill keeps on it
    while it stands — the `_effects` of its skill prefab's auras (battle/prefabs/[uc]skills.ab AuraAbility: sktok_vodfox_token/Aura
    vodfox_skill_02_buff, sktok_skadi2_<n>/Aura token_skadi2_skill_0<n>_buff) — and its prefab root's `_startEffect`
    (pkgrps/btl_pfb_tokens_*.ab). A summon's skill follows its owner's skill choice: data/tokens.json `variants[…].skill` /
    `bySkill[i].skill` (its `index` = the owner's skill index, which the unit's snapshot `skillIndex` carries). → { token id:
    { owner, aura?: { owner skill index: [prefab, …] }, start? } } for the tokens with an aura or a start effect.
    2026-10-24 (묶음 S4): every summon's `_startEffect`, not only an aura holder's — 凯尔希·思衡托's 战术锚点
    kalts2_skill_03_indicator_ground_01 (a 自选 summon: data/backups.json tokens, its pack in the CN client only)."""
    assets, toks, backups, owners = token_records()
    eff = {}
    for gp, d, *_ in tree:
        if isinstance(d.get('_effects'), list) and ('_buffs' in d or '_passiveBuffs' in d):
            eff.setdefault(gp.split('/')[0], []).extend(x for x in d['_effects'] if isinstance(x, str) and x)
    switch = skill_switch_modes(tree)
    out = {}
    for tid, a in sorted(assets.items()):
        rec = toks.get(tid)
        if not isinstance(a, dict) or not a.get('owner') or not isinstance(rec, dict):
            continue
        per = {}
        for v in (rec.get('variants') or {}).values():
            for i, sk in [((v.get('skill') or {}).get('index'), v.get('skill') or {})] + [(int(k), b.get('skill') or {}) for k, b in (v.get('bySkill') or {}).items()]:
                pid = sk.get('prefabId') or sk.get('skillId')
                if isinstance(i, int) and pid and eff.get(pid):
                    per.setdefault(str(i), list(dict.fromkeys(eff[pid])))
        if per:
            out[tid] = {'owner': a['owner'], 'aura': dict(sorted(per.items()))}
    from char_points import token_files
    for tid, f in token_files(client, sorted(owners)).items():
        held, own = [], []   # own: held only while the token is in its Default mode
        for gp, d, *_ in load_tree(str(f))[0]:
            if gp == tid and isinstance(d.get('_startEffect'), str) and d['_startEffect']:
                out.setdefault(tid, {'owner': owners[tid]})['start'] = d['_startEffect']
            # 2026-11-07: a `Trap` root: `Trap.get_startEffect` returns the field as it is, so no common_call_start_01
            elif gp == tid and ('_withdrawable' in d or '_hitRangeId' in d):
                out.setdefault(tid, {'owner': owners[tid]})['start'] = ''
            if gp == tid and isinstance(d.get('_deadEffect'), str) and d['_deadEffect']:
                out.setdefault(tid, {'owner': owners[tid]})['dead'] = d['_deadEffect']
            # 2026-11-07: a `Trap` root (fields only Trap has, as enemy_bindings.py): `Trap.get_deadEffect` returns the field as
            # it is, so no common_char_die_01 (사일런스 드론, 저주 인형, 뮤엘시스 분신, 비질 늑대, 클로저 지휘 센터, 체리 3호)
            elif gp == tid and ('_withdrawable' in d or '_hitRangeId' in d):
                out.setdefault(tid, {'owner': owners[tid]})['dead'] = ''
            # 2026-11-04: a passive ability's INFINITY buff with its own effect (`overrideEffectKey`), held on the token while it
            # stands in its default mode — the 重构体's monstr[free_jump] token_monstr_prosts_idle (PassiveBuffAbility: no
            # `_selfOption`; an AuraAbility's `_buffs` go on the units it covers, not on the token)
            if gp.startswith(f'{tid}/') and '_selfOption' not in d and isinstance(d.get('_buffs'), list) and token_default_mode_path(gp[len(tid) + 1:]):
                # 2026-11-06: W's 此面向敌 token_cqbw_born[withdraw] / [effect] (Talents/1, LIFE_DURATION: its 120 s talent `duration`)
                held.extend(b['overrideEffectKey'] for b in d['_buffs'] if isinstance(b, dict)
                            and (b.get('lifeTimeType') == LIFE_INFINITY or (b.get('lifeTimeType') == LIFE_DURATION and '/Talents/' in gp and not b.get('durationKey')))
                            and isinstance(b.get('overrideEffectKey'), str) and b['overrideEffectKey'] and b['overrideEffectKey'] not in TOKEN_FX_BY_HAND)
            # an AuraAbility's `_passiveBuffs` are its owner's (its `_buffs` go on the units it covers): 凯瑟琳's 防护单元
            # catsld_t_1[vfx_self] token_cathy_catsld_buff_01
            if gp.startswith(f'{tid}/') and '_selfOption' in d and isinstance(d.get('_passiveBuffs'), list) and token_default_mode_path(gp[len(tid) + 1:]):
                (own if gp.startswith(f'{tid}/Modes/') else held).extend(
                    b['overrideEffectKey'] for b in d['_passiveBuffs'] if isinstance(b, dict) and b.get('lifeTimeType') == LIFE_INFINITY
                    and isinstance(b.get('overrideEffectKey'), str) and b['overrideEffectKey'] and b['overrideEffectKey'] not in TOKEN_FX_BY_HAND)
            # 2026-10-26: a talent ability of the token prefab that holds `_attachEffects` while it casts — 酒神's 本能的召唤
            # (Others/Direction/Talents/1, its 诱导: token_encdool_skill_02_range_01) casts for as long as it stands
            # [추정: the cast lasts its life]; held like a skill aura, under every owner skill that makes the token
            if gp.startswith(f'{tid}/') and '/Talents/' in gp and isinstance(d.get('_attachEffects'), list):
                for a in d['_attachEffects']:   # { _directionType, _effects: [prefab, …], _onlyAttachOnDummy }
                    held.extend(x for x in (a.get('_effects') or [] if isinstance(a, dict) else []) if isinstance(x, str) and x)
        rec = toks.get(tid) or backups.get(tid)
        if (held or own) and isinstance(rec, dict):
            idx = set()
            for v in (rec.get('variants') or {}).values():
                if isinstance((v.get('skill') or {}).get('index'), int):
                    idx.add(v['skill']['index'])
                idx.update(int(k) for k in (v.get('bySkill') or {}))
            pids = token_skill_ids(rec)
            # (a summon no skill of its owner picks — a backups.json token has no `variants`: fxgame.js tokenAura takes the first list)
            for i in sorted(idx or {0}):
                # (a passive skill that switches its mode takes the Default mode's buffs off at once: 斯卡蒂的海嗣's
                # token_skadi2_buff_01_range, sktok_skadi2_<n>'s switch_mode)
                now = held + (own if not (i < len(pids) and pids[i] in switch) else [])
                if now:
                    aura = out.setdefault(tid, {'owner': owners[tid]}).setdefault('aura', {})
                    aura[str(i)] = list(dict.fromkeys((aura.get(str(i)) or []) + now))
            if (out.get(tid) or {}).get('aura'):
                out[tid]['aura'] = dict(sorted(out[tid]['aura'].items()))
    return {k: out[k] for k in sorted(out)}


# 2026-11-07: the attack parts of a summon's modes.json row (token_modes); its deploy / dead / held effects stay token_auras'
TOKEN_ATTACK_FIELDS = ('modes', 'skillMode', 'base', 'downMode', 'attach', 'cast', 'castOpt', 'input', 'hit', 'hitGroups', 'tgtStart', 'hitLoop',
                       'castTgt', 'clipFx', 'altFx', 'talentAtk', 'sideFx', 'combatSplit', 'trail', 'chain', 'chainHit', 'shotFrom',
                       'hitAim', 'fortress', 'skills', 'turn', 'dirs')


def down_switches(o, acc):
    """2026-11-07, official client: the mode switches of a template's `CheckCharacterDefaultDirection` DOWN IfElse —
    { the mode it switches to otherwise (0 without a fail branch: the mode the unit started in): the mode when the unit was
    deployed facing down }. 打字机's bgsnow_subbow_direction (ON_BUFF_START: 0 → 1 Default[D]) and bgsnow_subbow_s3[switch]
    (its S3: 2 S3 / 3 S3[D], and back 0 / 1)."""
    if isinstance(o, dict):
        c = o.get('_conditionNode')
        if isinstance(c, dict) and str(c.get('$type', '')).endswith('CheckCharacterDefaultDirection') and c.get('_direction') == 'DOWN':
            pick = lambda nodes: next((x['_modeIndex'] for x in nodes or [] if isinstance(x, dict) and str(x.get('$type', '')).endswith('+SwitchMode')
                                       and isinstance(x.get('_modeIndex'), int) and not x.get('_loadModeFromBlackboard')), None)
            a, b = pick(o.get('_succeedNodes')), pick(o.get('_failNodes'))
            # (2026-11-10: a fail branch that switches only through another check — 灰毫 S2 ashlok_s_2's UP / DOWN / LEFT / RIGHT
            # chain — names no mode it leaves: nothing to record, not "the mode it started in")
            if a is not None and (b is not None or not o.get('_failNodes')):
                acc[b if b is not None else 0] = a
        for v in o.values():
            down_switches(v, acc)
    elif isinstance(o, list):
        for v in o:
            down_switches(v, acc)
    return acc


def token_skill_ids(rec):
    """The skill prefab ids of a summon by its owner's skill index (None where it has none), from its record's variants."""
    by_idx = {}
    for v in ((rec or {}).get('variants') or {}).values() if isinstance(rec, dict) else []:
        sk = v.get('skill') or {}
        if isinstance(sk.get('index'), int) and (sk.get('prefabId') or sk.get('skillId')):
            by_idx.setdefault(sk['index'], sk.get('prefabId') or sk.get('skillId'))
        for k, b in (v.get('bySkill') or {}).items():
            sk = b.get('skill') or {}
            if sk.get('prefabId') or sk.get('skillId'):
                by_idx.setdefault(int(k), sk.get('prefabId') or sk.get('skillId'))
    return [by_idx.get(i) for i in range(max(by_idx) + 1)] if by_idx else []


def token_down_modes(comps, templates, n):
    """Per mode of a summon (`n` of them), the mode it is in when deployed facing down (down_switches of the buffs its prefab
    and its skill prefabs — `comps` — give it); None when no buff switches by the direction."""
    keys = set()
    for _gp, d, _ in comps:
        for b in d.get('_buffs') or [] if isinstance(d.get('_buffs'), list) else []:
            if isinstance(b, dict) and isinstance(b.get('templateKey'), str):
                keys.add(b['templateKey'])
    down = {}
    for k in sorted(keys):
        down_switches(templates.get(k) or {}, down)
    return [down.get(i, i) if i not in down.values() else i for i in range(n)] if down else None


def token_modes(client, projectiles, stree, templates, sk_fx, switch, attack_modes):
    """2026-11-07 (docs/rules/fx.md 「소환물의 공격 이펙트」): a summon's attack bindings, read from its token prefab
    (pkgrps/btl_pfb_tokens_*.ab) as an operator's from its charpack (modes_of), and its skill prefabs' effects (sktok_*,
    skill_effects) by its owner's skill index — the attack path of render/fxgame.js plays them as an operator's (工程蓄水炮's
    shell, 打字机's shots by facing and skill). `base`: the mode its attacks use outside a skill when mode 0 is not `Default`
    (樱桃三号 Reborn, 流形 Recharge: a template switches it on); `downMode`: per mode, the mode it is in when deployed facing
    down (down_switches). → { token id: fields } for the summons whose modes cast, hit or fire effects of their own."""
    _assets, toks, backups, owners = token_records()
    from char_points import token_files
    trees, out = {}, {}
    for tid, f in sorted(token_files(client, sorted(owners)).items()):
        if f not in trees:
            trees[f] = load_tree(str(f))[0]
        sub = [x for x in trees[f] if x[0] == tid or x[0].startswith(tid + '/')]
        m = modes_of(Path(tid), projectiles, sub)
        if not m:
            continue
        n = len(m['modes'])
        rec = toks.get(tid) or backups.get(tid)
        pids = token_skill_ids(rec)
        sm = skill_modes_of(m['modes'], [p or '' for p in pids], switch, attack_modes) or [None] * len(pids)
        # (a summon's mode its skill prefab switches to, whatever its name: 琳琅诗怀雅's 金币陷阱 sktok_swire2_gdtrap → 1 M2)
        sm = [x if x is not None else (switch.get(p) if p and isinstance(switch.get(p), int) and 0 < switch[p] < n else None) for x, p in zip(sm, pids)]
        if any(x is not None for x in sm):
            m['skillMode'] = sm
        sks = [{k: v for k, v in (sk_fx.get(p) or {}).items() if k not in ('turn', 'dirs', 'throw')} if p else {} for p in pids]
        if any(any(x.values()) for x in sks):
            m['skills'] = sks
            for p in pids:
                add(m.setdefault('turn', []), (sk_fx.get(p) or {}).get('turn') or [])
                m.setdefault('dirs', []).extend(g for g in (sk_fx.get(p) or {}).get('dirs') or [] if g not in m['dirs'])
        # an entry of `_directionType` 0 NONE plays its slot 0 whatever the facing (TryGetEffect): 打字机's Default[D] / S3[D] name
        # their `_down` copy there and a placeholder no bundle holds (token_10026_bgsnow_subbow_attack_start_01) in the others; the
        # mode's own groups are the ones whose names its castOpt lists
        for i in range(n):
            opt = set((m.get('castOpt') or [{}] * n)[i] or {})
            for g in m.get('dirs') or []:
                slots = [x for x in g['s'] if x]
                if g['t'] == 0 and g['s'][0] and slots and set(slots) <= opt:
                    m['cast'][i] = list(dict.fromkeys(g['s'][0] if x in slots else x for x in m['cast'][i]))
        if 'Default' in m['modes'] and m['modes'].index('Default') > 0:
            m['base'] = m['modes'].index('Default')
        # the buffs a skill's mode holds (`attach`, looped through the skill: the trap's M2 token_gdtrap_passive[eff]
        # token_swire2_buff_01_start); the others' held effects are token_auras'
        own = {x for x in m.get('skillMode') or [] if isinstance(x, int)}
        m['attach'] = [lst if i in own else [] for i, lst in enumerate(m.get('attach') or [])]
        down = token_down_modes(sub + [x for x in stree if x[0].split('/')[0] in pids], templates, n)
        if down:
            m['downMode'] = down
        # (only a summon that attacks with effects of its own: the skill effects of the others are their auras — token_auras — or
        # a kit's events, 斯卡蒂的海嗣 · 诅咒娃娃 · 望's 棋子 …)
        if any(m['cast']) or any(m['hit']) or any(m['trail']):
            out[tid] = {k: m[k] for k in TOKEN_ATTACK_FIELDS if m.get(k) and (k != 'attach' or any(m[k]))}
            out[tid]['owner'] = owners[tid]
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--client', default=DEFAULT_CLIENT)
    ap.add_argument('--id', action='append', default=[])
    ap.add_argument('--out', default=str(OUT))
    ap.add_argument('--fx-out', default=str(FX_OUT), help='the effect bindings (default: beside the extracted effects; the rows an earlier run wrote are read there)')
    a = ap.parse_args()
    out_p, fx_p = Path(a.out), Path(a.fx_out)
    ids = a.id or pool_char_ids()
    out = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
    out.pop('$comment', None)
    missing, failed = [], []
    projectiles = Projectiles(a.client)
    prefabs = char_skill_prefabs()
    stree = skills_tree(a.client)
    switch = skill_switch_modes(stree)
    attack_modes = skill_attack_modes(stree)
    range_modes = range_skill_modes(stree)
    templates = buff_templates(a.client)
    end = skill_end_modes(stree, templates)
    sk_fx = skill_effects(stree, projectiles)
    durations = skill_durations()
    for cid in ids:
        f = bundle(a.client, f'charpack/{cid}.ab')   # the hot-update copy first: a new CN operator's charpack is only there
        if f is None:
            missing.append(cid)
            continue
        try:
            m = modes_of(f, projectiles, templates=templates)
        except Exception as e:  # a pack that fails to load is reported, the old entry kept
            print(f'FAIL {cid}: {e}', file=sys.stderr)
            failed.append(cid)
            continue
        if m:
            sm = skill_modes_of(m['modes'], prefabs.get(cid) or [], switch, attack_modes)
            if sm:
                m['skillMode'] = sm
            ae = skill_ammo_ends(cid, m['modes'], m.pop('ammoMode', None) or [None] * len(m['modes']), prefabs.get(cid) or [], stree, switch, attack_modes)
            if ae:
                m['ammoEnd'] = ae
            se = [end.get(pid) if isinstance(end.get(pid), int) and end[pid] < len(m['modes']) else None for pid in prefabs.get(cid) or []]
            if any(x is not None for x in se):
                m['skillEnd'] = se
            rs = [p for p in prefabs.get(cid) or [] if range_modes.get(p, len(m['modes'])) < len(m['modes'])]
            if rs:
                m['rangeSkills'] = rs
            # (with the mode the prefab's own switch_mode loads from its blackboard: skill_switch_modes)
            pids = prefabs.get(cid) or []
            sw = [sorted({*x, *([switch[p]] if isinstance(switch.get(p), int) and switch[p] > 0 else [])})
                  for x, p in zip(skill_switches(cid, pids, stree, templates) or [[] for _ in pids], pids)]
            if any(sw):
                m['switchTo'] = [[n for n in x if n < len(m['modes'])] for x in sw]
            # (2026-12-16) the height a skill's templates set on a high-ground tile (skill_heights: 予愿安洁莉娜 S3)
            hh = skill_heights(skill_templates(cid, pids, stree, templates), templates)
            if hh:
                m['heightHigh'] = hh
            # (2026-12-16) a skill prefab's own part of the height moves: its default mode and its chant's end (skill_lift_moves)
            dm, chant = skill_lift_moves(pids, stree, templates, len(m['modes']))
            if chant:
                m['height'] = (m.get('height') or []) + chant
            if dm and m.get('height'):
                m['defaultMode'] = dm
            nr = skill_no_restarts(cid, pids, stree, templates, attack_modes)
            if nr:
                m['noRestart'] = [[n for n in x if n < len(m['modes'])] for x in nr]
            # (2026-11-10) the mode a skill's template picks when the operator was deployed facing down (down_switches: 机械师
            # mcnist_s_2_mode 2 S2 / 3 S2_Down, 褐果 chnut_s_2[switch_mode]) — fxgame.js downOf, as a summon's
            down = {}
            for seen in skill_templates(cid, pids, stree, templates):
                for k in sorted(seen):
                    down_switches(templates[k], down)
            down = {a: b for a, b in down.items() if a < len(m['modes']) and b < len(m['modes'])}
            if down:
                m['downMode'] = [down.get(i, i) if i not in down.values() else i for i in range(len(m['modes']))]
            # local patch: the skills' own effects (skills.ab), in skill order; a skill's turned effects join the operator's
            # a skill's shot (skill_effects) flies with its first attack after the cast (render/fxgame.js trailShot): a skill
            # without duration only — a timed one's projectile is an ability of its own (焰影苇草 S2's fireballs, the kit's 'strike')
            # (2026-12-02) and the projectile a timed skill throws once and waits for (`throw`, skill_effects): flown by the kit's
            # 'zone' with its `flight` (fxgame.js zoneFx) — 截云 S2's disc; an untimed skill's is its `shot`
            timed = lambda pid: durations.get(pid, 0) > 0
            sks = [{k: v for k, v in (sk_fx.get(pid) or {}).items()
                    if (k not in ('shot', 'shotHit') or not timed(pid)) and (k != 'throw' or timed(pid))}
                   for pid in (prefabs.get(cid) or [])]
            if any(sks):
                m['skills'] = [{k: v for k, v in x.items() if k not in ('turn', 'dirs')} for x in sks]
                turn = list(m.get('turn') or [])
                dirs = list(m.get('dirs') or [])
                for x in sks:
                    add(turn, x.get('turn') or [])
                    dirs += [g for g in x.get('dirs') or [] if g not in dirs]
                if turn:
                    m['turn'] = turn
                if dirs:
                    m['dirs'] = dirs
            out[cid] = m
    doc = {'$comment': 'Operator attack modes (charpack _modes order: index n = audio bank attack.<n>) with their projectiles and '
                       'effect bindings (cast / hit / trail). Written by tools/local-extract/char_modes.py from the local client '
                       '(local patch); read by tools/assets/plan.mjs. The effect part also goes to public/assets/local/fx/modes.json.'}
    doc.update({k: out[k] for k in sorted(out)})
    out_p.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    if fx_p.parent.exists():
        fx = {k: {f: v[f] for f in ('modes', 'skillMode', 'cast', 'castOpt', 'input', 'hit', 'hitGroups', 'tgtStart', 'hitLoop', 'castTgt', 'clipFx', 'altFx', 'talentAtk', 'sideFx', 'combatSplit', 'trail', 'chain', 'chainHit', 'shotFrom', 'attach', 'attachFoe', 'dollBorn', 'dollBack', 'hitAim', 'fortress', 'funnels', 'charge', 'skills', 'turn', 'dirs', 'start', 'startOnce', 'modeStart', 'dead', 'common', 'downMode') if f in v} for k, v in sorted(out.items())}
        # the summons' skill auras and start effects, keyed by token id (render/fxgame.js tokenAura, flushDeploys); a summon
        # whose pack this client lacks keeps the entry an earlier run wrote (凯尔希·思衡托's, from the CN client)
        old = json.loads(FX_OUT.read_text(encoding='utf-8')) if FX_OUT.exists() else {}
        fx.update({k: v for k, v in old.items() if k.startswith('token_')})
        for tid, row in token_auras(stree, a.client).items():
            fx[tid] = row
        # 2026-11-07: and their attack bindings (an earlier run's attack fields are replaced: token_modes reads every summon)
        for tid, row in token_modes(a.client, projectiles, stree, templates, sk_fx, switch, attack_modes).items():
            fx[tid] = {**{k: v for k, v in (fx.get(tid) or {}).items() if k not in TOKEN_ATTACK_FIELDS}, **row}
        fx_p.write_text(json.dumps(dict(sorted(fx.items())), ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'{len(out)} operator(s) → {out_p}' + (f' + {fx_p}' if fx_p.parent.exists() else '')
          + f'; no charpack: {", ".join(missing) or "none"}')
    return failed_exit(failed)


if __name__ == '__main__':
    sys.exit(main())
