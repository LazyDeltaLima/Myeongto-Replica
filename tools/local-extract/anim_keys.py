#!/usr/bin/env python3
"""The clip keys of this server's operators, from the local client (docs/rules/render.md 「Spine 클립 커버리지」).

The client plays a Spine clip by key only. Abilities, modes and skill prefabs name keys; the skin's key table
(chararts `DefaultSkin` SpineAnimator `_animations`: animKey → animName) turns each into a clip name, and its
`_mixSettings` put a clip between two others. tools/assets/anim-keys.mjs builds the render roles from these keys
(tools/assets/spine.mjs). What is read, per operator:

  skin    { keys: { animKey: animName } (the pairs whose name differs), mix: [[source, target, mix]],
            speed?: { animKey: speed } (the rows whose playback speed is not 1) }
  modes   [ { name, pairs: { from: to } (`_replaceAnimPairs` of the mode's animator hooker), exclude: [keys],
              combat: <ability path> (UnitMode `_combat`), abilities: { <path under the mode>: ability } } ]
  skills  [ { id, begin?, beginDown?, end? (the skill's `_beginAnim` when `_playSkillBeginAnim`, `_beginAnimDown`, `_endAnim`),
              defaultMode? (`_defaultModeIndex` ≥ 0), mode? (the switch_mode its buff names),
              downMode?, downBy? (the mode its buff template switches to when the owner faces down: down_modes),
              later? { mode, downMode?, downBy? } (the same from its second cast of a deployment on, where that differs: later_modes),
              first? (the children of its root AbilityFirstSucceedGroup in `_abilities` order: the first that can cast plays),
              abilities: { <path under the prefab, '' = its root>: ability } } ]
  ability { key ('' = no clip), end, down, downEnd, up, upEnd, charge (AbstractAnimatedAbility `_animKey` …, the other
            empty ones left out), dby (when down / downEnd play: down_by),
            three: { begin, oneshot, end, first, down? { begin, oneshot, end, by } } (ThreePartOneshotAnimation, its
            `_down` bundle under `_overrideDownAnimation`), chan: { begin, loop, end, down?, wait? }
            (a ThreePart channel's `_default`, its `_down` likewise; wait 1 = `_waitForAttachFinishEvent`: its loop lasts until
            the owner's attack-finish event, not `m_loopTime`), fin: { proj, life } (beside a waiting channel: the ability's
            RangedAttack sends that event as its projectile `proj` ends, `_waitForProjectileInvalid` with
            `_fireAttackFinishWhenProjectileInvalid` — `life` the projectile prefab's LIMITED `_lifeTime`), emit: [keys] (AnimationEmitBehaviour `_settings[].anim`), emitOn: [ability
            event of each, `_settings[].ev`: 2 ON_CAST_START, 4 ON_SPELL_ON …], pre (`_preDelay` when > 0),
            hook: { from: to } (its `_hookSettings`), src (`_sourceAnimKey`),
            turns: { anims: [keys], loop } (UberAnimationEffectEmitter `_replaceGroup[].anim`, `_loopType` 0 LOOP / 1 RANDOM),
            turnsDown: the same of the emitter on its down key (put_turns),
            group: { of: [child paths], method?, diff?, seq? } (AbilityRandomGroup `_abilities` / `_selectMethod` /
            `_diffFromLastOneIfNotFirst`, AbilitySelectableGroup `_abilityConfigs[]._ability` / `_selectAbilitySequentially`) }

Summons (`tokens`): the same `modes` and `skin` from their token prefabs (pkgrps/btl_pfb_tokens_*.ab), for the summons of
data/assets.json (a web or a local model) whose prefab has modes; `skills` (by the owner's skill index) only of those whose
skill abilities have facing-down clips; `downMode`: per mode, the mode it is in when deployed facing down
(char_modes.token_down_modes).

Skins (`skins`): { <skin key>: { owner, keys, mix } } — the key table of each skin model public/assets/local/spine/skin/
skins.json lists (skin_extract.py), from its own prefab in skinpack/<owner>.ab: a skin model plays the owner's ability keys
through its own table (`keyRoles({ ...ops[owner], skin: skins[key] }, <its skeleton's clips>)`). Display only: the battle
timing (attack_timing.py through client_path.skin_keys) reads the default `skin` alone (docs/rules/render.md 「스킨 모델
소재」).

The output is client-only data and is never tracked (maintainer decision 2026-10-22): .cache/anim-keys.json.

Usage (from the repo root; ~2 min): .venv-extract/bin/python tools/local-extract/anim_keys.py [--client <EN Arknights_Data>]
  [--cn <CN Arknights_Data>] [--out <file>]
Operators and skills the EN client lacks are read from --cn when given (`cn: true`).
Everything read is (c) Hypergryph; private fan use only.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from client_path import bundle, client_data  # noqa: E402
from char_modes import load_tree, char_skill_prefabs, skills_tree, skill_switch_modes, pool_char_ids  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / '.cache/anim-keys.json'
# the buff templates (public datasets, en_US first: tools/build-data.mjs), for the modes a skill switches to by facing
TEMPLATE_DATA = [ROOT / '.cache/gamedata-en/battle/buff_template_data.json', ROOT / '.cache/gamedata/battle/buff_template_data.json']
# AbstractAnimatedAbility field → output key
KEYS = {'_animKey': 'key', '_endAnimKey': 'end', '_downAnimKey': 'down', '_downEndAnimKey': 'downEnd', '_upAnimKey': 'up',
        '_upEndAnimKey': 'upEnd', '_chargeAnimKey': 'charge'}


def s(v):
    return v if isinstance(v, str) and v else None


def down_by(d):
    """When an ability plays its `_downAnimKey` / `_downEndAnimKey` (AbstractAnimatedAbility.CheckDownAttack): 'face' = its
    owner faces down as it casts (`_faceToTarget`), 'deploy' = the owner was deployed facing down; '+face' = also when
    it faces its first cast target downward (`_faceToFirstCastTarget` with `_checkFaceToFirstCastTargetDownAttack`)."""
    by = 'face' if d.get('_faceToTarget') else 'deploy'
    if by == 'deploy' and d.get('_faceToFirstCastTarget') and d.get('_checkFaceToFirstCastTargetDownAttack'):
        by += '+face'
    return by


def down_modes(tpl, bb=None):
    """(mode index, 'deploy' | 'face') that buff template `tpl` switches to when its owner was deployed facing down
    (CheckCharacterDefaultDirection) or faces down (CheckFaceDirection) — an IfElse on DOWN whose branch is a SwitchMode
    (跃跃 S2 `caper_s_2` → `S2[Down]`), or an IfConditions on DOWN whose branch copies a value of the buff's blackboard `bb` to
    the `mode` that a SwitchMode reads (谬因 S1 / S3 `aphris_sk3_switch_mode`: `mode_down` → `Sk1_Down` / `Sk3_Down`) — or None."""
    found = []
    by_check = {'CheckCharacterDefaultDirection': 'deploy', 'CheckFaceDirection': 'face'}

    def kind(o):
        return str(o.get('$type', '')).split(',')[0].split('+')[-1]

    def walk(o):
        if isinstance(o, dict):
            c = o.get('_conditionNode')
            if kind(o) == 'IfElse' and isinstance(c, dict) and c.get('_direction') == 'DOWN' and not c.get('_useBB'):
                by = by_check.get(kind(c))
                sw = [n for n in o.get('_succeedNodes') or [] if isinstance(n, dict) and kind(n) == 'SwitchMode'
                      and not n.get('_loadModeFromBlackboard') and isinstance(n.get('_modeIndex'), int)]
                if by and sw:
                    found.append((sw[0]['_modeIndex'], by))
            if kind(o) == 'IfConditions':
                cs = [x for x in o.get('_conditionsNode') or [] if isinstance(x, dict)]
                by = by_check.get(kind(cs[0])) if len(cs) == 1 and cs[0].get('_direction') == 'DOWN' and not cs[0].get('_useBB') else None
                keys = [n.get('_inputKey') for n in o.get('_succeedNodes') or [] if isinstance(n, dict)
                        and kind(n) == 'CalculateBlackboardValueViaParams' and n.get('_outputKey') == 'mode'] if by else []
                if keys:
                    if not isinstance((bb or {}).get(keys[0]), (int, float)):
                        raise SystemExit(f'anim_keys: {tpl.get("templateKey")}: no `{keys[0]}` in the blackboard of the buff that '
                                         'switches to it facing down')
                    found.append((int(bb[keys[0]]), by))
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)

    walk(tpl)
    return found[0] if found else None


def buff_mode(tpl, bb):
    """The mode a buff of template `tpl` with blackboard `bb` switches to as it starts when its owner does not face down: the
    mode its SwitchMode nodes name beside the facing-down one, else the blackboard's `mode` for a template of the switch_mode
    family (char_modes.skill_switch_modes) — or None."""
    down = down_modes(tpl, bb)
    own = [n for n in switch_modes(((tpl or {}).get('eventToActions') or {}).get('ON_BUFF_START')) if not down or n != down[0]]
    if own:
        return own[0]
    fam = 'switch_mode' in str((tpl or {}).get('templateKey')) and isinstance(bb.get('mode'), (int, float))
    return int(bb['mode']) if fam else None


def later_modes(sid, comps, templates):
    """{ mode, downMode?, downBy? } that skill `sid` switches to from its second cast of a deployment on, or None when that is
    the first cast's: ActiveOneOfBuffAbility gives `_buffs` at its first cast and the `_extraBuffs` group of the cast's number
    after it, the last group from then on (提丰 S2: S2, then S2+ — facing down S2+[DOWN]). Stops at a skill whose later groups
    switch to different modes: a cast has only two sets of clips here."""
    def modes(buffs):
        for b in buffs or []:
            tpl = templates.get(b.get('templateKey'))
            bb = {x['key']: x.get('value', 0) for x in b.get('blackboard') or [] if s(x.get('key'))}
            m = buff_mode(tpl, bb)
            if m is not None:
                dm = down_modes(tpl, bb)
                return {'mode': m, **({'downMode': dm[0], 'downBy': dm[1]} if dm else {})}
        return None

    for _, d, _ in comps:
        if not d.get('_extraBuffs'):
            continue
        first, groups = modes(d.get('_buffs')), [modes(g.get('buffDatas')) for g in d['_extraBuffs']]
        if any(g != groups[0] for g in groups):
            raise SystemExit(f'anim_keys: {sid}: its casts after the first switch to different modes ({groups})')
        if groups[0] and groups[0] != first:
            return groups[0]
    return None


def skill_templates(comps):
    """{ buff template key: the blackboard of the buff that names it ({ key: value }) } of a skill prefab's [(GameObject path,
    MonoBehaviour, path id)], in order; the buffs of a later cast (`_extraBuffs`) are later_modes'."""
    out = {}

    def walk(o):
        if isinstance(o, dict):
            tk = o.get('templateKey')
            if isinstance(tk, str) and tk and tk not in out:
                out[tk] = {x['key']: x.get('value', 0) for x in o.get('blackboard') or [] if isinstance(x, dict) and s(x.get('key'))}
            for k, v in o.items():
                if k != '_extraBuffs':
                    walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)

    for _, d, _ in comps:
        walk(d)
    return out


def ability_of(d, out):
    """Fold the clip fields of one MonoBehaviour `d` into `out` (the record of its GameObject); True when it had any."""
    got = False
    if '_animKey' in d:
        out['key'] = s(d.get('_animKey')) or ''   # '' = the ability plays no clip (a stance stays on)
        for k, o in KEYS.items():
            if s(d.get(k)):
                out[o] = d[k]
        if s(d.get('_downAnimKey')) or s(d.get('_downEndAnimKey')):
            out['dby'] = down_by(d)
        if isinstance(d.get('_preDelay'), (int, float)) and d['_preDelay'] > 0:
            # its spell (ON_SPELL_ON) `_preDelay` s after the cast starts when it waits for no attack event
            # (EasyToStartAbility.OnWaitForPreDelay) — when a clip it emits on that event plays (Mon3tr S3 RespawnEnd)
            out['pre'] = round(d['_preDelay'], 4)
        got = True
    if s(d.get('_oneshotAnim')):
        out['three'] = {'begin': s(d.get('_beginAnim')), 'oneshot': d['_oneshotAnim'], 'end': s(d.get('_endAnim')),
                        'first': int(bool(d.get('_onlyPlayBeginAnimWhenFirstAttack')))}
        dn = d.get('_down') if isinstance(d.get('_down'), dict) else {}
        if d.get('_overrideDownAnimation') and s(dn.get('oneshotAnim')):
            # ThreePartOneshotAnimation._GetAnimBundle: its `_down` bundle when its owner faces down (`_faceToTarget`) or
            # was deployed facing down
            out['three']['down'] = {'begin': s(dn.get('beginAnim')), 'oneshot': dn['oneshotAnim'], 'end': s(dn.get('endAnim')),
                                    'by': 'face' if d.get('_faceToTarget') else 'deploy'}
        got = True
    df = d.get('_default')
    if isinstance(df, dict) and any(s(df.get(k)) for k in ('beginAnim', 'loopAnim', 'endAnim')):
        out['chan'] = {'begin': s(df.get('beginAnim')), 'loop': s(df.get('loopAnim')), 'end': s(df.get('endAnim'))}
        dn = d.get('_down') if isinstance(d.get('_down'), dict) else {}
        if d.get('_overrideDownAnimation') and any(s(dn.get(k)) for k in ('beginAnim', 'loopAnim', 'endAnim')):
            # ThreePartChannelingAnimation._GetAnimBundle: its `_down` bundle when its owner was deployed facing down
            out['chan']['down'] = {'begin': s(dn.get('beginAnim')), 'loop': s(dn.get('loopAnim')), 'end': s(dn.get('endAnim')), 'by': 'deploy'}
        if d.get('_waitForAttachFinishEvent'):
            # ThreePartChannelingAnimation.DoPlayAnimation: the loop waits for the owner's entity event ON_ATTACK_FINISH (at
            # most 360 s) instead of `m_loopTime`
            out['chan']['wait'] = 1
        got = True
    if d.get('_waitForProjectileInvalid') and d.get('_fireAttackFinishWhenProjectileInvalid') and s(d.get('_projectileKey')):
        # RangedAttack.OnWaitForPostDelay: as its projectiles are no longer valid it sends that event (kept below only beside
        # a waiting channel)
        out['fin'] = {'proj': d['_projectileKey']}
    if isinstance(d.get('_settings'), list) and any(isinstance(x, dict) and 'anim' in x for x in d['_settings']):
        out['emit'] = [x['anim'] for x in d['_settings'] if isinstance(x, dict) and s(x.get('anim'))]
        out['emitOn'] = [x.get('ev') for x in d['_settings'] if isinstance(x, dict) and s(x.get('anim'))]
        hook = {h['fromAnimKey']: h['toAnimKey'] for h in d.get('_hookSettings') or []
                if isinstance(h, dict) and s(h.get('fromAnimKey')) and s(h.get('toAnimKey'))}
        if hook:
            out['hook'] = hook
        got = True
    rg = d.get('_replaceGroup')
    anims = [x['anim'] for x in rg if isinstance(x, dict) and s(x.get('anim'))] if isinstance(rg, list) else []
    if s(d.get('_sourceAnimKey')) or anims:
        out.setdefault('emitters', []).append((s(d.get('_sourceAnimKey')), {'anims': anims, 'loop': d.get('_loopType')} if anims else None))
        got = True
    return got


def put_turns(rec):
    """Fold the UberAnimationEffectEmitters of an ability (`emitters`, ability_of) into its `src` / `turns`, and `turnsDown` from
    the one whose `_sourceAnimKey` is the ability's `_downAnimKey` (谬因 S1: one emitter for Attack, one for Attack_Down)."""
    em = rec.pop('emitters', [])
    down = [e for e in em if len(em) > 1 and e[1] and e[0] and e[0] == rec.get('down')]
    rest = [e for e in em if e not in down]
    if len(down) > 1 or len(rest) > 1:
        raise SystemExit(f'anim_keys: an ability with animation emitters for {[e[0] for e in em]}: only its key and its down key are read')
    for src, turns in rest:
        if src:
            rec['src'] = src
        if turns:
            rec['turns'] = turns
    if down:
        rec['turnsDown'] = down[0][1]


def group_of(d, rel_of):
    """The `group` record of an ability group MonoBehaviour `d` (children by path through `rel_of`: MonoBehaviour path id →
    path), or None."""
    if isinstance(d.get('_abilities'), list) and '_selectMethod' in d:
        of = [rel_of.get((r or {}).get('m_PathID')) for r in d['_abilities']]
        return {'of': of, 'method': d.get('_selectMethod'), 'diff': int(bool(d.get('_diffFromLastOneIfNotFirst')))}
    if isinstance(d.get('_abilityConfigs'), list) and d.get('_selectAbilitySequentially'):
        of = [rel_of.get(((c or {}).get('_ability') or {}).get('m_PathID')) for c in d['_abilityConfigs']]
        return {'of': of, 'seq': 1}
    return None


def abilities_under(tree, base):
    """{path relative to `base` ('' = base itself): ability} of the GameObjects at or below `base`."""
    out = {}
    under = [(gp, d, pid) for gp, d, pid in tree if gp == base or gp.startswith(base + '/')]
    rel = lambda gp: gp[len(base) + 1:] if gp != base else ''  # noqa: E731
    rel_of = {pid: rel(gp) for gp, _, pid in under if pid is not None}
    for gp, d, _ in under:
        rec = out.setdefault(rel(gp), {})
        ability_of(d, rec)
        g = group_of(d, rel_of)
        if g and any(x is not None for x in g['of']):
            rec['group'] = g
    for rec in out.values():
        put_turns(rec)
        if 'fin' in rec and not (rec.get('chan') or {}).get('wait'):
            del rec['fin']
    return {k: v for k, v in sorted(out.items()) if v}


def fins(rec):
    """The `fin` records of an operator record's modes and skills."""
    for part in (rec.get('modes') or []) + (rec.get('skills') or []):
        for ab in (part.get('abilities') or {}).values():
            if 'fin' in ab:
                yield ab['fin']


def put_fin_lives(ops, games):
    """Give each `fin` its projectile's life (enemy_projectiles.projectiles: the LIMITED `_lifeTime`), from the first client
    that has the prefab; one no client has, or one without a life, stops the run (its channel would wait for nothing). A
    projectile whose life is the ability's blackboard value (`_getLifeTimeFromBB`, 死芒 S2) gets `lifeBB` instead: the
    generator stops on it only where it needs a number (a closing channel, anim-keys.mjs keyRoles)."""
    left = [f for rec in ops.values() for f in fins(rec)]
    if not left:
        return
    import enemy_projectiles as ep
    for game, _ in games:
        allp = ep.projectiles(Path(game))
        for f in left:
            p = allp.get(f['proj'])
            if 'life' in f or 'lifeBB' in f or not p:
                continue
            if p.get('lifeBB'):
                f['lifeBB'] = 1
            elif isinstance(p.get('life'), (int, float)) and p['life'] > 0:
                f['life'] = round(p['life'], 4)
        if all('life' in f or 'lifeBB' in f for f in left):
            return
    raise SystemExit('anim_keys: no projectile life for ' + ', '.join(sorted({f['proj'] for f in left if 'life' not in f and 'lifeBB' not in f}))
                     + ' (a waiting channel ends with it: docs/rules/render.md 「스킬 끝 채널의 루프」)')


def skin_of(path, tree=None, at='DefaultSkin'):
    """The skin key table of a chararts bundle (or of `tree` at GameObject path `at`: a token prefab's
    `<id>/Graphic/DefaultSkin`): { keys, mix } of its DefaultSkin, or None."""
    if tree is None:
        tree, _ = load_tree(str(path))
    for gp, d, _ in tree:
        if gp == at and isinstance(d.get('_animations'), list):
            keys = {a['animKey']: a['animName'] for a in d['_animations']
                    if isinstance(a, dict) and s(a.get('animKey')) and s(a.get('animName')) and a['animKey'] != a['animName']}
            mix = [[m.get('sourceAnimName'), m.get('targetAnimName'), m.get('mixAnimName')] for m in d.get('_mixSettings') or []
                   if isinstance(m, dict)]
            # the rows' playback speed when not 1 (`SpineAnimator.PlayAnimation`: the clip plays at the speed asked × it;
            # `GetAnimationTimeInternal`: its length is the clip ÷ it — docs/rules/render.md 「적 키 표의 재생 배율」)
            speed = {a['animKey']: round(float(a['speed']), 4) for a in d['_animations']
                     if isinstance(a, dict) and s(a.get('animKey')) and isinstance(a.get('speed'), (int, float)) and abs(a['speed'] - 1) > 1e-6}
            return {'keys': keys, 'mix': mix, **({'speed': speed} if speed else {})}
    return None


def pack_of(path, tree=None):
    """{ modes, dead? } of a charpack bundle (or of `tree`, a token prefab's components), or None (no `_modes`)."""
    if tree is None:
        tree, _ = load_tree(str(path))
    root = next((d for _, d, _ in tree if isinstance(d.get('_modes'), list) and d['_modes']), None)
    if root is None:
        return None
    gp_of = {pid: gp for gp, _, pid in tree}
    by_pid = {pid: d for _, d, pid in tree}
    modes = []
    for ref in root['_modes']:
        mp = gp_of.get(ref.get('m_PathID')) or ''
        m = {'name': mp.split('/')[-1] if mp else '?', 'pairs': {}, 'exclude': []}
        for gp, d, _ in tree:
            if gp != mp:
                continue
            # only the hooker the UnitMode names (`_animatorHooker`; Unit.get_animatorHooker reads that field of the current
            # mode, nothing else): a hooker component that merely sits on the mode's GameObject is not used (森蚺's
            # Default mode carries an unreferenced Idle→Skill_2_Idle hooker — the robot-only clip)
            if '_animatorHooker' not in d:
                continue
            hook = by_pid.get((d.get('_animatorHooker') or {}).get('m_PathID'))
            if isinstance(hook, dict):
                for p in hook.get('_replaceAnimPairs') or []:
                    if isinstance(p, dict) and s(p.get('fromAnimKey')) and s(p.get('toAnimKey')):
                        m['pairs'][p['fromAnimKey']] = p['toAnimKey']
                for k in hook.get('_excludeAnimKeys') or []:
                    if s(k) and k not in m['exclude']:
                        m['exclude'].append(k)
            cb = gp_of.get((d.get('_combat') or {}).get('m_PathID'))
            if cb and cb.startswith(mp + '/'):
                m['combat'] = cb[len(mp) + 1:]
            # the keys of the mode's own attack and combat abilities, by reference: two of a mode's GameObjects can share a
            # name (缪尔赛思's 流形 Melee: both `Body/wtrman_melee_Attack`), so their paths do not tell them apart
            for f, o in (('_attack', 'attackKey'), ('_combat', 'combatKey')):
                ab = by_pid.get((d.get(f) or {}).get('m_PathID'))
                if isinstance(ab, dict) and s(ab.get('_animKey')):
                    m[o] = ab['_animKey']
        m['abilities'] = abilities_under(tree, mp) if mp else {}
        if not m['exclude']:
            del m['exclude']
        modes.append(m)
    out = {'modes': modes}
    if root.get('_useSpecificDeadAnim'):
        out['dead'] = 1
    return out


def skill_of(sid, comps):
    """{ id, begin?, … abilities } of one skill prefab's [(GameObject path, MonoBehaviour, its path id)]."""
    e = {'id': sid}
    for gp, d, _ in comps:
        if gp != sid:
            continue
        if '_playSkillBeginAnim' in d:
            if d.get('_playSkillBeginAnim') and s(d.get('_beginAnim')):
                e['begin'] = d['_beginAnim']
            if s(d.get('_beginAnimDown')):
                e['beginDown'] = d['_beginAnimDown']
            if s(d.get('_endAnim')):
                e['end'] = d['_endAnim']
        if isinstance(d.get('_defaultModeIndex'), int) and d['_defaultModeIndex'] >= 0:
            e['defaultMode'] = d['_defaultModeIndex']
        if '_fixAffectingAbilityParam' in d:   # AbilityFirstSucceedGroup (skill_cast.py group_kind)
            gp_of = {pid: g for g, _, pid in comps}
            e['first'] = [gp_of[r['m_PathID']][len(sid) + 1:] for r in d['_abilities']]
    e['abilities'] = abilities_under(comps, sid)
    return e


def target_ids():
    """The operators to read: the manifest's and every chess / 선발 operator of the data. Not the manifest alone: a hidden season's
    piece enters it only once its kit is listed and fetch-assets ran, so a run before that left its row out and its clips kept the
    roles of the name rule, with nothing to say so."""
    return sorted(set(json.loads((ROOT / 'data/assets.json').read_text(encoding='utf-8'))['chars']) | set(pool_char_ids()))


def switch_modes(tpl):
    """The mode indices a buff template's SwitchMode nodes name (both branches of an IfElse: 流形's mlyss_wtrman_switch_melee
    → 5 Melee_S3 while her S3 runs, else 2 Melee), in order; a mode read from the blackboard is left out."""
    found = []

    def walk(o):
        if isinstance(o, dict):
            if str(o.get('$type', '')).split(',')[0].endswith('+SwitchMode') and not o.get('_loadModeFromBlackboard') \
                    and isinstance(o.get('_modeIndex'), int) and o['_modeIndex'] not in found:
                found.append(o['_modeIndex'])
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)

    walk(tpl)
    return found


def token_switches(sub, tid, n, templates):
    """[{ key, to: [mode indices], from? }] of a token prefab's abilities that play a clip (`_animKey`) and switch the token's
    mode through their `_activeBuffs`' templates (switch_modes); `from`: the mode the ability sits under (`Modes/<name>/…`),
    absent for one outside the modes (CommonAbilities: from any). 流形: SwitchToMelee Change_A → Melee / Melee_S3 (the
    copy in battle), Recharge's mlyss_wtrman_switch_melee A_Start → the same modes (its reborn); its plain reborn's mode
    comes from the blackboard (`mode` 1) and is read from the buff's blackboard instead."""
    out = []
    for gp, d, _ in sub:
        if not s(d.get('_animKey')) or not isinstance(d.get('_activeBuffs'), list):
            continue
        to = []
        for b in d['_activeBuffs']:
            if not isinstance(b, dict):
                continue
            for i in switch_modes(templates.get(b.get('templateKey')) or {}):
                if i < n and i not in to:
                    to.append(i)
            bb = {x.get('key'): x.get('value') for x in b.get('blackboard') or [] if isinstance(x, dict)}
            tpl = json.dumps(templates.get(b.get('templateKey')) or {})
            if isinstance(bb.get('mode'), (int, float)) and '"_loadModeFromBlackboard": true' in tpl and 0 <= int(bb['mode']) < n:
                if int(bb['mode']) not in to:
                    to.append(int(bb['mode']))
        if not to:
            continue
        e = {'key': d['_animKey'], 'to': to}
        rel = gp[len(tid) + 1:]
        if rel.startswith('Modes/'):
            e['from'] = rel.split('/')[1]
        out.append(e)
    return out


def tokens_of(games, templates, trees_of):
    """{ token id: { modes, skin, cn? } } of the summons in data/assets.json with a Spine model (the web one or the local client's,
    `spineLocal`), read from their token prefabs
    (pkgrps/btl_pfb_tokens_*.ab) as an operator's from its charpack and chararts: the prefab root's `_modes` with each
    mode's animator hooker pairs (pack_of) and `<id>/Graphic/DefaultSkin`'s key table (skin_of) — 缪尔赛思's 流形 rests in
    Idle_1 (Default), A_Idle (Melee), B_Idle (Range) — and the clip its 「Die」 plays per mode (`die`, attack_timing.py
    token_die). Summons without modes are left out (their roles stay the name rule's). `trees_of`: { client: its skills_tree }."""
    from attack_timing import token_die
    from char_modes import buff_templates, token_down_modes, token_records, token_skill_ids
    from char_points import token_files
    assets = json.loads((ROOT / 'data/assets.json').read_text(encoding='utf-8')).get('tokens') or {}
    want = sorted(tid for tid, a in assets.items() if isinstance(a, dict) and (a.get('spine') or a.get('spineLocal')))
    _assets, toks, backups, _owners = token_records()
    out, trees = {}, {}
    for game, cn in games:
        left = [tid for tid in want if tid not in out]
        if not left:
            break
        client_templates = buff_templates(game)   # (the client's own node names, as down_switches reads them)
        for tid, f in sorted(token_files(game, left).items()):
            if f not in trees:
                trees[f] = load_tree(str(f))[0]
            sub = [x for x in trees[f] if x[0] == tid or x[0].startswith(tid + '/')]
            rec = pack_of(None, sub)
            if not rec:
                continue
            rec['skin'] = skin_of(None, sub, f'{tid}/Graphic/DefaultSkin') or {'keys': {}, 'mix': []}
            die = token_die(sub, tid)
            if die:
                rec['die'] = die
            sw = token_switches(sub, tid, len(rec['modes']), templates)
            if sw:
                rec['switches'] = sw
            pids = token_skill_ids(toks.get(tid) or backups.get(tid))
            comps = {p: [x for x in trees_of[game] if x[0].split('/')[0] == p] for p in pids if p}
            skills = [skill_of(p, comps[p]) if p else {'id': None, 'abilities': {}} for p in pids]
            if any(a.get('dby') for e in skills for a in e['abilities'].values()):
                rec['skills'] = skills
            down = token_down_modes(sub + [x for c in comps.values() for x in c], client_templates, len(rec['modes']))
            if down:
                rec['downMode'] = down
            if cn:
                rec['cn'] = True
            out[tid] = rec
    return out


def skin_tables(games):
    """{ skin key: { owner, keys, mix } } — the key table of every skin model of skins.json (skin_extract.py), read from its
    own prefab in the owner's skinpack as skin_of reads DefaultSkin (the skin's SpineAnimator `_animations` /
    `_mixSettings`); None when skins.json is missing. A skin plays its own clips by the abilities' keys through this table:
    15 skins map a key to another clip than the default model does (the render roles of a skin model are built from it)."""
    from char_points import skin_list, skin_prefabs
    skins = skin_list()
    if skins is None:
        print('no skins.json (skin_extract.py): skin key tables skipped')
        return None
    out = {}
    for key, e, _, root, tree in skin_prefabs(skins, games):
        t = skin_of(None, tree, root)
        if t is None:
            raise SystemExit(f'anim_keys: skin {key}: no SpineAnimator `_animations` at {root}')
        out[key] = {'owner': e['owner'], **t}
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--client', default=client_data())
    ap.add_argument('--cn', default=None, help='the CN client Arknights_Data (for what the EN client lacks)')
    ap.add_argument('--out', default=str(OUT))
    a = ap.parse_args()
    games = [(a.client, False)] + ([(a.cn, True)] if a.cn else [])
    ids = target_ids()
    prefabs = char_skill_prefabs()
    ops, missing = {}, []
    for cid in ids:
        for game, cn in games:
            pk, sk = bundle(game, f'charpack/{cid}.ab'), bundle(game, f'chararts/{cid}.ab')
            if not pk:
                continue
            rec = pack_of(pk) or {'modes': []}
            rec['skin'] = (skin_of(sk) if sk else None) or {'keys': {}, 'mix': []}
            if cn:
                rec['cn'] = True
            ops[cid] = rec
            break
        else:
            missing.append(cid)
    templates = {}
    for f in reversed(TEMPLATE_DATA):   # en_US last: it wins
        if f.exists():
            templates.update(json.loads(f.read_text(encoding='utf-8')))
    trees_of = {game: skills_tree(game) for game, _cn in games}
    for game, cn in games:
        # (a `skcom_*` prefab is several operators' skill: every operator that carries it gets its row)
        cids = [cid for cid, ps in prefabs.items() if cid in ops and bool(ops[cid].get('cn')) == cn and any(ps)]
        want = {p for cid in cids for p in prefabs[cid] if p}
        if not want:
            continue
        tree = trees_of[game]
        switch = skill_switch_modes(tree)
        comps = {}
        for gp, d, pid in tree:
            r = gp.split('/')[0]
            if r in want:
                comps.setdefault(r, []).append((gp, d, pid))
        for cid in cids:
            out = []
            for p in prefabs[cid]:
                e = skill_of(p, comps.get(p, [])) if p else {'id': None, 'abilities': {}}
                if p in switch:
                    e['mode'] = switch[p]
                dm = next(filter(None, (down_modes(templates.get(k), bb) for k, bb in skill_templates(comps.get(p, [])).items())), None)
                if dm:
                    e['downMode'], e['downBy'] = dm
                later = later_modes(p, comps.get(p, []), templates)
                if later:
                    e['later'] = later
                out.append(e)
            ops[cid]['skills'] = out
    put_fin_lives(ops, games)
    toks = tokens_of(games, templates, trees_of)
    from client_path import client_data_cn
    skins = skin_tables({'en': a.client, 'cn': a.cn or client_data_cn()})   # (a CN skin model is read from the CN client)
    doc = {'$comment': 'Clip keys of the operators (abilities, modes, skill prefabs, the skin key table) and of the summons '
                       '(their prefab modes and skin key table), and the key table of each skin model (`skins`), written by '
                       'tools/local-extract/anim_keys.py from the local client. Client-only, never tracked.',
           'ops': ops, 'tokens': toks}
    if skins is not None:
        doc['skins'] = skins
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps(doc, ensure_ascii=False, indent=1, sort_keys=True) + '\n', encoding='utf-8')
    print(f'{len(ops)} operators, {len(toks)} summons' + (f', {len(skins)} skins' if skins is not None else '') + f' -> {a.out}'
          + (f'; no charpack: {", ".join(missing)}' if missing else ''))


if __name__ == '__main__':
    main()
