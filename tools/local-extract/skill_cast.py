#!/usr/bin/env python3
"""How each pool skill is cast, from the local client's skill prefabs (battle/prefabs/[uc]skills.ab) — the operators'
skills (the 补位 stand-ins' too) and their summons' (data/tokens.json, backups.json `tokens`: sktok_…; tools/build-data.mjs tokenVariant).

A skill prefab's root MonoBehaviour is its skill class (docs/rules/sim.md 「즉발 스킬의 시전」):
  * `ReplacementSkill` (it has `_cancelIfSearchTargetFailed`) — the cast replaces the unit's next attack: that attack goes
    out as the skill ability (the client's `ReplacementSkill.ApplyModification` / `Character.get_attack`);
  * `CastSkill` (it has `_switchToState`) — the skill ability is cast at once; `_switchToState` 1 puts the unit in its
    Skill state until that ability ends (`Character.States.SkillState._StartSkill`), 0 casts it without a state change;
    `_resetAbilityCooldownWhenCastEnd` 1 makes the ability ready again as it ends (`CastSkill.OnCastFinish`).
The skill ability is the animated ability on the root (`AbstractAnimatedAbility`: `_animKey`, `_timeMode`, `_cooldown`,
`_maxAnimScale`, `_preDelay`, `_waitForAttackEvent`), else the first child of the root group (`_abilities` order) with a
clip of its own (见行者 S2 knock_back `Skill`, not the clip-less aura), else the first one below it by path (引星棘刺 S2
Mark / Token, 锡人 S2 HitEnemy / HitTile play one clip) that the skill casts as it starts — through the root's groups, or
triggered by the skill's own buffs as it starts (`cast_extras`, `start_triggered`; an ability a behaviour casts later or no
node names is not: skill_entry) —, else none (a clip-less root ability: the record has no `ability`). Its time (the client's `AbstractAnimatedAbility.get_cooldown` / `DoAttach` /
`UpdatePlaybackSpeed`): `_timeMode` 0 FROM_ATTACK_SPEED = the unit's attack interval, 1 FROM_ANIMATION = its clip length,
2 SPECIFIED = `_cooldown`, 3 LOAD_FROM_BLACKBOARD = the blackboard value `_cooldownKey`; the clip is scaled to that time
within [0.1, `_maxAnimScale`] as an attack's; its facing flags (`face`, as tools/local-extract/attack_timing.py: 1 its
main target, 2 its deploy direction, 3 front, 4 its first cast target, 0 none) say where the unit turns as the cast
starts (`AbstractAnimatedAbility.DealWithFaceDirection`, docs/rules/render.md 「공격 방향」). tools/build-data.mjs folds this, with the clip lengths of data/assets.json,
into every skill record of data/chess.json / data/backups.json (`cast`). `word` 0 = the skill's `_playCharWordVoice` is
off (no 作战中 line as it is cast; the record's `charWord: false`; any skill class). `own` (ReplacementSkill) = the
events of its skill ability on which the root's owner-side components act (`_runActionOnEvent`: 2 ON_CAST_START, 4
ON_SPELL_ON …; 伺夜 S1 / S2's DP and pack effects on 2 — the kits' onCastStart); its ability's `full` (ReplacementSkill) = the
clip its key plays in the mode the skill's full-SP toggle switches to, when that mode's hooker renames the key (full_mode;
斥罪 S1 蓄力 Skill_1_Attack). `spClear` 1 = the skill's own start buffs
empty the SP as it is cast (ClearCharacterSp: all the charges, not one — clears_sp; any skill class). `spAffect` 1 = its
`_allowSpRecoveryWhenAffecting`: the SP recovers while the skill ability is affecting (any skill class). `born` 0 = the cast is refused while the
unit is in its born state after a deployment: `CastSkill.UseSkill` checks `_canSwitchDuringBorn` (`_switchToState` 1) or
`_canCastDuringBorn` (0) against `Character.CheckIsBornState`; the other skill classes do not check it. `range` 0 = the
skill shows no range of its own, so the selection menu has no skill range toggle (`CastSkill.get_rangeToShow`,
docs/rules/ui.md 「선택 메뉴」): CastSkill `_hideRangeToShow`, or `_forceUseBaseShowRange` when the base path ends at the
unit's own mode — no ability `_selector` and no `_rangeIdModeIndex` above 0 (the Default mode); 圣约送葬人 S1 / S3 point
at their skill modes 1 / 3, another range, and keep the toggle. `aim` 0 (CastSkill) = the skill ability is cast at the
unit's own place — no `_trigger` (`CastSkill.DoCast` → `CastDirectly`) or an extra its start buff triggers at the unit —, so its
`_faceToTarget` turns nothing (skill_entry; docs/rules/render.md 「공격 방향」). `aimBy` (CastSkill with a `_trigger` whose root
is an AbilitySelectableGroup) = its configs' triggers in order, as `trig`: the skill ability is cast at the first one's target
that holds one (path_route). `frames` (+ `hold`, a blackboard key) = how long the Skill state of a clipless `_switchToState` 1 cast lasts (clipless_frames). `esc` (CastSkill `_switchToState` 1) = the Skill state's time after the skill ability (escape_time). `keepPre` 1 = a stun before the skill ability's spell does not end that state (predelay_kept). `trig` (a CastSkill or ReplacementSkill with a `_trigger`) = the target
trigger searched before a cast and its selector / range box (trigger_entry; docs/rules/sim.md 「스킬 프리팹의 대상 트리거」),
with a ReplacementSkill's `cancel` and `attackOnly` (replace_trigger). `hit` = { signal suffix: 'shot' | 'shot1' | 'none' }: where the HIT of the abilities its signals
name sounds when not at their judgement moment (skill_hits, char_audio.py hit_kind; docs/rules/audio.md 「공격 소리 신호」). Output
tools/assets/local-skill-cast.json:

  { "skills": { "skchr_thorn2_1": { "cls": "replace", "ability": { "anim": "Skill", "time": 0, "max": 1, "wait": 1, … } },
                "skchr_texas_2": { "cls": "cast", "state": 1, "reset": 0, "ability": { … } },
                "skchr_vendla_2": { …, "group": "seq", "subs": [{ "anim": 1, "wait": 1 }, { "anim": 0, "wait": 0 }] }, … } }

Usage (from the repo root; ~1 min to read a bundle; --client = an Arknights_Data folder, repeatable: the first client
that has a skill decides it — by default the EN client, then the CN one for the operators the EN one lacks
(client_path.py); a skill neither client has keeps the row of the earlier run):
  .venv-extract/bin/python tools/local-extract/skill_cast.py [--client <EN …/Arknights_Data>] [--client <CN …/Arknights_Data>] [--id char_…]…
--id reads only those operators' skills: every other row stays as the earlier run wrote it.
Everything read is (c) Hypergryph; only these flags and numbers are kept.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from attack_timing import link_fields, put_traces  # noqa: E402
from char_modes import _mode_switches, buff_templates, char_skill_prefabs, load_tree, skill_bundle  # noqa: E402
from client_path import clients, earlier, kept, kept_all, skills_of, skin_keys, skin_mixes  # noqa: E402
from char_audio import ABILITY_FIELD, Classes, hit_kind  # noqa: E402
from op_projectiles import summons, token_skills  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'tools/assets/local-skill-cast.json'

# skill-ability MonoBehaviour field → output key
FIELDS = {
    '_animKey': 'anim', '_timeMode': 'time', '_cooldown': 'cd', '_cooldownKey': 'cdKey', '_maxAnimScale': 'max',
    '_preDelay': 'pre', '_waitForAttackEvent': 'wait',
}
# the facing flags in the order DealWithFaceDirection tests them → `face` 1..4 (0: none set)
FACE_FLAGS = ('_faceToTarget', '_faceToDefault', '_faceToFront', '_faceToFirstCastTarget')


def num(v):
    f = float(v)
    return int(f) if f == int(f) else round(f, 4)


def ability(d):
    """The timing fields of an animated ability MonoBehaviour, or None."""
    if not isinstance(d, dict) or '_animKey' not in d or '_timeMode' not in d:
        return None
    out = {}
    for k, o in FIELDS.items():
        v = d.get(k)
        if k in ('_animKey', '_cooldownKey'):
            out[o] = v if isinstance(v, str) else ''
        elif isinstance(v, (int, float)):
            out[o] = num(v)
    if any(f in d for f in FACE_FLAGS):
        out['face'] = next((i + 1 for i, f in enumerate(FACE_FLAGS) if d.get(f)), 0)
    # when it takes its targets (`_selectTargetTiming`: 0 as its cast starts — not written —, 1 / 3 at the strike, 2 again when
    # the main one is dead) and `_allowNoTarget` (`noT` 1): a strike that finds none of them alive goes on without one —
    # otherwise the ability ends TARGET_DEAD there (AbilityStandard.DoOnHasNoTarget; as attack_timing.py's `sel` / `noT`,
    # docs/rules/sim.md 「일반 공격 타이밍」 「대상이 휘두름 중 죽으면」)
    if isinstance(d.get('_selectTargetTiming'), int) and d['_selectTargetTiming']:
        out['sel'] = d['_selectTargetTiming']
    if d.get('_allowNoTarget'):
        out['noT'] = 1
    return out


def group_kind(d):
    """'seq' / 'par' / 'first' for a group ability that casts its `_abilities` (`AbilitySequenceGroup` `_alwaysNext`,
    `AbilityParallelGroup` `_alsoInterruptSubAbilities`, `AbilityFirstSucceedGroup` `_fixAffectingAbilityParam`: the first
    ready child whose cast succeeds), None for the `ExtraAbilities` behaviour (`_useExtraAbilitySignal`: its OnEvent only
    attaches its `_abilities` to the owner as the root ability attaches — it casts none of them, so it is no group; 凛御银灰
    S3's root is its ActiveBuffAbility). Stops on another holder of `_abilities` (a random / chargeable group …): a
    group this tool does not know."""
    if '_alwaysNext' in d:
        return 'seq'
    if '_alsoInterruptSubAbilities' in d:
        return 'par'
    if '_fixAffectingAbilityParam' in d:
        return 'first'
    if '_useExtraAbilitySignal' in d:
        return None
    raise SystemExit(f'skill_cast.py: a root `_abilities` holder of an unknown class ({sorted(k for k in d if k.startswith("_"))})'
                     ' — read its cast in the client and add it to group_kind')


def group_children(sid, comps):
    """(group MonoBehaviour, [child MonoBehaviour in `_abilities` order]) of a skill whose root ability is a group
    (group_kind), else (None, [])."""
    by_pid = {pid: d for _gp, d, pid in comps}
    grp = next((d for gp, d, _pid in comps if gp == sid and isinstance(d.get('_abilities'), list) and d['_abilities']
                and group_kind(d)), None)
    if grp is None:
        return None, []
    kids = [by_pid.get(ref.get('m_PathID')) if isinstance(ref, dict) else None for ref in grp['_abilities']]
    return (grp, kids) if all(k is not None for k in kids) else (None, [])


def group_subs(sid, comps):
    """`group` / `subs` of a skill whose root ability is a group (`_abilities`): the children in that order, which number
    the ability's sound signals (`<skillId>.<i+1>`, the client's group `DoSetData`). `group` 'seq' = an `AbilitySequenceGroup`
    (`_alwaysNext`: each child is cast as the one before it finishes), 'par' = an `AbilityParallelGroup` (every child at once),
    'first' = an `AbilityFirstSucceedGroup` (the first ready child whose cast succeeds; 伊内丝 S3) — group_kind; a child is
    `{ anim: 0|1, wait: 0|1 }` (anim 1 = an animated ability with its own `_animKey`, 0 = no clip: a buff or a clip-less
    attack). A child whose GameObject plays its clips through a ThreePartChannelingAnimation (no `_animKey`: 歌蕾蒂娅 S3's
    closing `FinalAttack`) also carries `chan` (chan_sub): its timing comes from the channel, not from a clip of its own."""
    grp, kids = group_children(sid, comps)
    if grp is None:
        return {}
    at = {pid: gp for gp, _d, pid in comps}
    pids = [ref.get('m_PathID') for ref in grp['_abilities']]
    subs = []
    for d, pid in zip(kids, pids):
        sub = {'anim': int(bool(d.get('_animKey'))), 'wait': int(bool(d.get('_waitForAttackEvent')))}
        sub.update(chan_sub(d, [x for gp, x, _pid in comps if gp == at.get(pid)]))
        subs.append(sub)
    return {'group': group_kind(grp), 'subs': subs}


def chan_sub(d, siblings):
    """The channel of a group child `d` (an animated ability with no `_animKey`) whose GameObject has a
    ThreePartChannelingAnimation among `siblings`, or {}: `time` its `_timeMode` (0 FROM_ATTACK_SPEED: the channel fits its
    begin + end clips into the owner's attack time as the cast starts — `ThreePartChannelingAnimation.UpdatePlaybackSpeed`),
    `chan` {begin, loop, end} clip keys with `wait` 1 when its loop waits for the owner's ON_ATTACK_FINISH
    (`_waitForAttachFinishEvent`) — which a RangedAttack with `_fireAttackFinishWhenProjectileInvalid` sends as its projectile
    `proj` is no longer valid (`life`: put_lives) —, `post` its `_minPostDelayWhenProjectileInvalid` (the ability's wait after
    that, with the anim-end event: `EasyToStartAbility.WaitForNextEvent`)."""
    if d.get('_animKey') or '_timeMode' not in d and '_maxAnimScale' not in d:
        return {}
    ch = next((x for x in siblings if isinstance(x.get('_default'), dict) and x['_default'].get('beginAnim')), None)
    if ch is None:
        return {}
    df = ch['_default']
    out = {'time': int(d.get('_timeMode') or 0),
           'chan': {'begin': df['beginAnim'], 'loop': df.get('loopAnim') or '', 'end': df.get('endAnim') or ''}}
    if ch.get('_waitForAttachFinishEvent'):
        out['chan']['wait'] = 1
    if d.get('_waitForProjectileInvalid') and d.get('_fireAttackFinishWhenProjectileInvalid') and d.get('_projectileKey'):
        out['proj'] = d['_projectileKey']
        out['post'] = num(d.get('_minPostDelayWhenProjectileInvalid') or 0)
    return out


def put_lives(out, clients_):
    """Give each group child's `proj` its projectile's LIMITED life (`life`; enemy_projectiles.projectiles), from the first
    client that has the prefab; a waiting channel with none stops the run (its loop would wait for nothing)."""
    left = [s for e in out.values() for s in e.get('subs') or [] if s.get('proj')]
    if not left:
        return
    import enemy_projectiles as ep
    for client in clients_:
        allp = ep.projectiles(Path(client))
        for s in left:
            p = allp.get(s['proj'])
            if 'life' not in s and p and isinstance(p.get('life'), (int, float)) and p['life'] > 0 and not p.get('lifeBB'):
                s['life'] = num(p['life'])
        if all('life' in s for s in left):
            return
    missing = sorted({s['proj'] for s in left if 'life' not in s and (s.get('chan') or {}).get('wait')})
    if missing:
        sys.exit('skill_cast: no projectile life for ' + ', '.join(missing)
                 + ' (a waiting channel ends with it: docs/rules/sim.md 「즉발 스킬의 시전」)')


# Buff.Event keys of a template's `eventToActions` that run as the skill starts: ON_BUFF_START 0 (a buff of the skill's own
# ability starts with it), ON_SKILL_START 33
START_EVENTS = (0, 33)


def triggered(nodes, out, at_self=None):
    """The `_abilityName` of every TriggerAbility node in `nodes` (nested condition nodes too) → `out`; with `at_self`, the
    names whose node casts the ability at its owner's own place → `at_self` too: `_castDirectly` (`Ability.CastDirectly`,
    the input target is the owner's map position) or `_targetType` BUFF_OWNER (`CastToTarget` the buff's owner — a buff of
    the skill's own ability is on the unit itself; the client's `Nodes.TriggerAbility.Execute`)."""
    if isinstance(nodes, dict):
        if str(nodes.get('$type', '')).endswith('+TriggerAbility') and isinstance(nodes.get('_abilityName'), str):
            out.add(nodes['_abilityName'])
            if at_self is not None and (nodes.get('_castDirectly') or nodes.get('_targetType') == 'BUFF_OWNER'):
                at_self.add(nodes['_abilityName'])
        for v in nodes.values():
            triggered(v, out, at_self)
    elif isinstance(nodes, list):
        for v in nodes:
            triggered(v, out, at_self)
    return out


def cast_extras(sid, sk, comps3, templates, at_self=None):
    """{GameObject path: True|False} of the skill's `_extraAbilities`: True when the skill's own buffs (the `_buffs` of its root
    ability and of its root group's children) trigger that ability as the skill starts (a TriggerAbility naming it by GameObject
    or `namedAsAlias` in their template's ON_BUFF_START / ON_SKILL_START). `BasicSkill.OnBorn` attaches the extra abilities as the
    unit is deployed; they are not the skill's ability (`get_ability`), and the other ones are cast later — at the skill's end
    (灵知 S3, 薄绿 S2 FinalAttack, ON_SKILL_FINISH), every `interval` (车尔尼 S2 FinalAttack, ON_BUFF_TRIGGER), on a hit
    (棘刺 S2 Thorn, ON_TAKE_DAMAGE) —, so they say nothing of how the skill is cast. Those the start triggers (菲莱 S1
    SkillAnimation, 归溟幽灵鲨 S1 ExchangeHp, 贝洛内 S3 FlyToTarget: the cast waits for their clip as for the root's own — docs/rules/sim.md
    「즉발 스킬의 시전」) stand for the skill ability. `at_self` (a set): the paths of those the start casts at the unit's own place
    (triggered)."""
    by_pid = {pid: (gp, d) for gp, d, pid in comps3}
    extras = {}
    for ref in sk.get('_extraAbilities') or []:
        hit = by_pid.get(ref.get('m_PathID')) if isinstance(ref, dict) else None
        if hit:
            gp, d = hit
            extras[gp] = {gp.split('/')[-1], (d.get('_metadata') or {}).get('namedAsAlias') or ''} - {''}
    if not extras:
        return {}
    own = [d for gp, d, _pid in comps3 if gp == sid] + group_children(sid, comps3)[1]
    names, selfs = set(), set()
    for d in own:
        for b in d.get('_buffs') or []:
            tpl = templates.get(b.get('templateKey')) if isinstance(b, dict) else None
            for ev in START_EVENTS:
                triggered((tpl or {}).get(ev), names, selfs)
    if at_self is not None:
        at_self.update(gp for gp, ns in extras.items() if ns & selfs)
    return {gp: bool(ns & names) for gp, ns in extras.items()}


# the fields of a SelectorTrigger (`TargetTrigger`); any other field is a subclass this tool does not know (HunterBulletTrigger …)
SELECTOR_TRIGGER = {'_keepTarget', '_minTargetNum', '_overrideSearchTargetTick'}
# … and those a SelectorTriggerWithCertainCondition adds (trigger_condition)
TRIGGER_CONDITION = {'_checkContainBuffs', '_excludeBuffs', '_isAnd', '_buffKeys', '_checkHasSp', '_checkNotAbnormalFlags', '_abnormalFlags'}
# AdvancedSelector (and subclass) fields that narrow the targets beyond side / motion / range (their default leaves them off)
# and that trigger_entry does not read into `trig` — `filter` 1. `_ignoreTargetFree` / `_onlyIgnoreSomeOfTargetFreeCase`
# are here too: only with both on do `_abnormalFlag` / `_abnormalCombo` count (`TargetOptions._VerifyAdvanced` →
# `Entity.IsStillTargetFreeWithImmuneFlag`); every trigger read so far has them off, so those two fields change nothing.
SELECTOR_FILTERS = {
    '_buffs': [], '_filterTag': '', '_filterTagList': [], '_secondaryFilter': 0,
    '_checkUnitType': 0, '_filterTokenHost': 0, '_ignoreTargetFree': 0, '_onlyIgnoreSomeOfTargetFreeCase': 0,
    '_excludeSomeAbnormalFlags': 0, '_ignoreAllyTargetFree': 0, '_ignoreHealFree': 0, '_abilityInputTargetAsSortSource': 0,
    '_sortByTauntAtLast': 0, '_filterEnemyMassLevel': 0,
}
# `AbnormalFlag` HEAL_FREE (禁疗)
HEAL_FREE = 7
# HunterBulletTrigger's fields besides SelectorTrigger's (trigger_entry)
HUNTER_TRIGGER = {'_triggerValidType', '_checkReloadFlag', '_reloadFlag'}
# the ReplacementSkill classes (replace_trigger) → whether their own tick casts them
REPLACEMENTS = {'ReplacementSkill': True, 'ReplacementSkillFixed': False, 'ReplacementSkillAsAttack': False}
# the fields of the client's `Heal` ability (and its subclasses): the purpose mask of its target trigger holds HEAL (skill_entry)
HEAL_ABILITY = {'_isCont', '_isHpRatio', '_hasNoActionNode', '_ignoreHealFree', '_applyEPHeal', '_applyHealScaleToEPHealScale'}


def ally_filters(d, comps3):
    """The ally selector filters trigger_entry reads (docs/rules/sim.md 「스킬 프리팹의 대상 트리거」), or None for one it does
    not know: `exclSelf` (`_excludeOwner`: `AdvancedSelector.OnPostFilter` drops the owner from an ally selection), `prof`
    (`_needProfessionMask` → `_professionMask`: `TargetOptions._VerifyAdvanced` keeps a character of those professions),
    `notBuff` + `buffSrc` (AdvancedSelectorWithTagAndBuffKey `_buffKeyExcluded` `_buffKey`: `_CheckBuff` drops a unit holding
    it — from the owner only with `_filterBuffSource`), and a FilterBuffTargetValidator of `_validatorFilterSettings`
    (AdvancedSelectorWithValidatorFilter.ValidateTarget: the validator must say `isMatched`; `Validate` = its `_targetOptions`
    — `prof`, `noHeal` for an excluded HEAL_FREE — and, with `_excludeKey`, none of its `_buffs`)."""
    out = {}
    if d.get('_excludeOwner'):
        out['exclSelf'] = 1
    if d.get('_needProfessionMask'):
        out['prof'] = int(d.get('_professionMask') or 0)
    if d.get('_buffKey'):
        if not d.get('_buffKeyExcluded') or d.get('_checkOrInsteadOfAnd'):
            return None
        out['notBuff'] = [d['_buffKey']]
        if d.get('_filterBuffSource'):
            out['buffSrc'] = 1
    by_pid = {p: v for _gp, v, p in comps3}
    for s in d.get('_validatorFilterSettings') or []:
        v = by_pid.get(((s or {}).get('validator') or {}).get('m_PathID'))
        o = (v or {}).get('_targetOptions') or {}
        if (not v or '_excludeKey' not in v or not s.get('isMatched') or s.get('ignoreTargetSide') or v.get('_hostAsTarget')
                or not v.get('_excludeKey') or v.get('_filterBuffSource') or o.get('targetSide') != d.get('_targetSide')
                or o.get('containSomeAbnormalFlags') or o.get('checkUnitType') or o.get('purposeMask')
                or (o.get('excludeSomeAbnormalFlags') and o.get('excludeAbnormalFlag') != HEAL_FREE)):
            return None
        if o.get('professionMask'):
            out['prof'] = int(o['professionMask'])
        if o.get('excludeSomeAbnormalFlags'):
            out['noHeal'] = 1
        out['notBuff'] = out.get('notBuff', []) + [k for k in v.get('_buffs') or [] if isinstance(k, str)]
    return out


def replace_trigger(sid, sk, root, comps3, klass):
    """`trig` of a ReplacementSkill with a `_trigger`, {} without one (docs/rules/sim.md 「스킬 프리팹의 대상 트리거」 자동 다음 공격
    스킬). An AUTO one is cast on its own tick once the trigger's `Search(false)` finds a target (`NextAttackOrCombatSkill.
    DoTick`) — not with `attackOnly` 1, a ReplacementSkillFixed (`DoTick` does nothing) — and as an attack starts once its
    `Search(true)` does (`OnBeforeAttack`; with no `_trigger` at once, and only there). While the cast waits, the attack's
    search is the trigger's (`TryHookSearchTarget`); `cancel` 1 (`_cancelIfSearchTargetFailed`): the cast is dropped when
    that finds nobody (without a `_trigger` the flag does nothing)."""
    tr = trigger_entry(sk, comps3)
    if not tr:
        return {}
    ticks = REPLACEMENTS.get(klass(sk) if klass else None)
    if ticks is None:
        raise SystemExit(f'{sid}: a replacement skill with a trigger of a class replace_trigger does not know ({klass and klass(sk)})')
    if tr.get('sel') in ('range', 'blocked') and any(HEAL_ABILITY <= set(d) for d in root):
        tr['noHeal'] = 1   # (`NextAttackOrCombatSkill.AssignData` → the trigger's Reset with the Heal ability: skill_entry)
    out = {'trig': tr}
    if sk.get('_cancelIfSearchTargetFailed'):
        out['cancel'] = 1
    if not ticks:
        out['attackOnly'] = 1
    return out


def own_fields(d):
    return {k for k in d if k.startswith('_') and k != '_metadata'}


def trigger_condition(trig):
    """The condition a SelectorTriggerWithCertainCondition puts on its owner besides the search (its `Search` = the base's
    and the condition's): `hasBuff` = the buffs it must all hold (`_checkContainBuffs`, `_isAnd`; one key is the same either
    way). None for one this tool does not read (any of several buffs, `_excludeBuffs`, an SP or an abnormal-flag check)."""
    if trig.get('_checkHasSp') or trig.get('_checkNotAbnormalFlags'):
        return None
    if not trig.get('_checkContainBuffs'):
        return None if trig.get('_excludeBuffs') else {}
    keys = [k for k in trig.get('_buffKeys') or [] if isinstance(k, str) and k]
    if not keys or (len(keys) > 1 and not trig.get('_isAnd')):
        return None
    return {'hasBuff': keys}


def range_shape(rng):
    """The range fields of a `trig` / `need` entry from the range component `rng` beside its selector (None: no range, no
    field). A box range (AutoLoadBoxRange, ConstBoxRange) builds its boxes from a range id, so its prefab has no collider:
    `extend` (`_extendable`) and a ConstBoxRange's own `rangeId`. One whose GameObject carries its colliders (`$cols`: a
    PhysicsRange) finds by them: `r` = the radius of its one circle, round the owner. Stops on any other shape — a box, several
    colliders, one off the centre, a circle that grows (`_extendable`) or is sized at run time (CircleRange `_scaleble`)."""
    if rng is None:
        return {}
    cols = rng.get('$cols')
    if cols:
        if len(cols) > 1 or cols[0][0] != 'CircleCollider2D' or cols[0][2:] != (0, 0) or rng.get('_extendable') or '_scaleble' in rng:
            raise SystemExit(f'a skill trigger searches colliders range_shape does not read ({cols}) — read its range class and add the shape (docs/rules/sim.md 「스킬 프리팹의 대상 트리거」)')
        return {'extend': 0, 'r': cols[0][1]}
    out = {'extend': int(bool(rng.get('_extendable')))}
    if isinstance(rng.get('_rangeId'), str) and rng['_rangeId']:
        out['rangeId'] = rng['_rangeId']
    return out


def trigger_entry(sk, comps3):
    """`trig` of a skill with a `_trigger` (a CastSkill's: the target trigger the automatic operations search before a cast,
    `CastSkill.get_canCastCheck` is false when its `Search(false)` is; a ReplacementSkill's: what casts it and what its waiting
    attack searches, replace_trigger — docs/rules/sim.md 「스킬 프리팹의 대상 트리거」), or None
    without one. `sel`: 'never' (NeverTrigger: no field of its own — never finds a target), else the selector the
    SelectorTrigger takes (`Awake`: GetComponent<TargetSelector> — the first selector component of its GameObject, `$comp`):
    'range' (AdvancedSelector and its subclasses: `_targetSide`) / 'blocked' (BlockedOrAdvancedSelector,
    `_limitedMaxTargetNumToBlockedCnt`: the enemies the owner blocks first, in range or not) with `side` (1 ally, 2 enemy), `motion`
    (`_targetMotion` bits: 1 ground, 2 air), `post` (`_postFilter`: the FilterUtil.FilterType that orders the targets — the
    first is `SelectorTrigger.target`, the one the skill ability is cast at), an ally selector's filters (ally_filters) and
    `filter` 1 when a field narrows the targets in a way this tool does not read (SELECTOR_FILTERS); a TileSelector is a
    'range' one too (`tile` 1: HATRED_DES, its tile options left out);
    'tile' = a TileTrigger (`min` = `_minTileNum`: that many tiles of its TileSelector; its target is the owner, `get_target`);
    'token' = a TokenOrHostSelector (the owner's summons, or its host) that must hold `buff` (`_checkBuff`; `noBuff`: must not,
    `_isExcluded`) — both searched by the kit (server/sim/skills.js castCheck);
    'group' (GroupSelector), 'self' (SelfSelector: no field — the owner), 'selfIf'
    (SelfSelectorInCertainCondition: the owner while `notBuff` keys are all absent / its HP ratio is ≤ `hpAtMost`; `cond` 1 =
    another condition). The range box (`_extendable`: `extend` 1 = the unit's 攻击距离 grows it; a ConstBoxRange's own
    `rangeId`, else the skill ability's range — the skill's rangeId, or the unit's own without one, `BasicSkill.AssignData`),
    or the prefab's own circle: `r` (range_shape).
    `min` = `_minTargetNum`; `tick` = `_overrideSearchTargetTick` when it is set (>= 0: the frames between two searches in
    place of the client's SEARCH_TARGET_TICK 3 — server/sim/skills.js trigSearch); `hasBuff` (trigger_condition); `ownTile` 1 =
    only an enemy whose root tile is the owner's (AdvancedSelectorBaseOnOwnerTile.OnPostFilter); `notBurst` 1 = only one in no
    element burst (AdvancedSelectorWithElementBreak `_CheckNotInElementBreak`). '?' = a trigger or selector of a shape this tool does not know (tools/build-data.mjs stops on it)."""
    ref = sk.get('_trigger')
    pid = ref.get('m_PathID') if isinstance(ref, dict) else None
    if not pid:
        return None
    by_pid = {p: (gp, d) for gp, d, p in comps3}
    if pid not in by_pid:
        return {'sel': '?'}
    gp, trig = by_pid[pid]
    f = own_fields(trig)
    if not f:
        return {'sel': 'never'}
    if f == {'_minTileNum'}:
        return {'sel': 'tile', 'min': int(trig['_minTileNum'])}
    if f == SELECTOR_TRIGGER | HUNTER_TRIGGER and sorted(trig['_triggerValidType']) == [0, 1] and not trig['_checkReloadFlag']:
        # a HunterBulletTrigger that asks for a round (`_triggerValidType` FULL, HAS_BULLET_BUT_NOT_FULL) before it searches: the
        # attack its skill replaces has one, or the hunter reloads instead (server/sim/ai.js noTargetTurn)
        f = SELECTOR_TRIGGER
    cond = {} if f == SELECTOR_TRIGGER else trigger_condition(trig) if f == SELECTOR_TRIGGER | TRIGGER_CONDITION else None
    if cond is None:
        return {'sel': '?'}
    out = {'min': int(trig.get('_minTargetNum') or 0), **cond}
    if int(trig.get('_overrideSearchTargetTick', -1)) >= 0:
        out['tick'] = int(trig['_overrideSearchTargetTick'])
    sibs = sorted((d for g, d, p in comps3 if g == gp and p != pid), key=lambda d: d.get('$comp', 1 << 30))
    rng = next((d for d in sibs if '_extendable' in d), None)
    out.update(range_shape(rng))
    for d in sibs:
        if d is rng or '_targetOptions' in d:   # the range, a validator (FilterBuffTargetValidator)
            continue
        return selector_shape(d, out, comps3)
    return {**out, 'sel': '?'}


def selector_shape(d, out, comps3):
    """The selector part of a `trig` (trigger_entry) or `need` (need_entry) entry for the selector component `d`, added to
    `out` (its `min` and range box)."""
    if not own_fields(d):
        return {**out, 'sel': 'self'}
    if d.get('_alwaysAppendSelf'):
        # a selector that adds the owner to whatever it finds (`_alwaysAppendSelf`): it never comes back empty
        return {**out, 'sel': 'self'}
    if '_tileSortType' in d:
        # a TileSelector finds units the way every RangeSelector does (`RangeSelector.DoFindTargets_DISPOSE`: the range
        # box by its own side / motion) and orders them HATRED_DES (`TileSelector.OnPostFilter(List<Entity>)`: FilterType
        # 4, max 128) — its `_options` / `_filterType` choose tiles only (FindTiles)
        e = {**out, 'sel': 'range', 'side': int(d.get('_targetSide') or 0), 'motion': int(d.get('_targetMotion') or 0),
             'post': 4, 'tile': 1}
        if d.get('_needProfessionMask') or d.get('_checkUnitType'):
            e['filter'] = 1
        return e
    if '_maxTargetNum' in d and '_isExcluded' in d:
        e = {**out, 'sel': 'token'}
        if d.get('_checkBuff') and d.get('_buffKey'):
            e['noBuff' if d['_isExcluded'] else 'buff'] = d['_buffKey']
        return e
    if '_rangeSelectorsList' in d:
        return {**out, 'sel': 'group'}
    if '_checkHpRatioCondition' in d:
        e = {**out, 'sel': 'selfIf'}
        if d.get('_checkNotContainBuffs'):
            e['notBuff'] = [k for k in d.get('_buffKeys') or [] if isinstance(k, str)]
        if d.get('_checkHpRatioCondition'):
            e['hpAtMost'] = num(d.get('_maxRatio') or 0)
        if d.get('_checkContainBuffs') or d.get('_checkBuffStackCount'):
            e['cond'] = 1
        return e
    if '_targetSide' in d:
        e = {**out, 'sel': 'blocked' if '_limitedMaxTargetNumToBlockedCnt' in d else 'range',
             'side': int(d.get('_targetSide') or 0), 'motion': int(d.get('_targetMotion') or 0),
             'post': int(d.get('_postFilter') or 0)}
        if '_filterEnemyMassLevel' in d:
            e['ownTile'] = 1
        if d.get('_CheckNotInElementBreak'):
            e['notBurst'] = 1
        skip = set()
        if e['side'] == 1 and d.get('_ignoreAllyTargetFree'):
            e['free'] = 1   # it takes a 孤立 (ALLY_TARGET_FREE) ally too
            skip.add('_ignoreAllyTargetFree')
        if any(k in d and k not in skip and d[k] not in (v, None) for k, v in SELECTOR_FILTERS.items()):
            e['filter'] = 1
        # AdvancedSelectorWithinHpRatio (`ValidateTarget`: the HP ratio ≤ `_maxHpRatio`); a minimum, a strict bound or one
        # read from the blackboard is not read
        if d.get('_filerMaxHp') and not d.get('_maxHpExcludeEqual') and not d.get('_loadMaxHpRatioFromBb'):
            e['hpAtMost'] = num(d['_maxHpRatio'])
        elif d.get('_filerMaxHp'):
            e['filter'] = 1
        if d.get('_filterMinHp'):
            e['filter'] = 1
        ally = ally_filters(d, comps3) if e['side'] == 1 else None
        if ally is None and e['side'] == 1:
            e['filter'] = 1
        elif ally:
            e.update(ally)
        elif d.get('_needProfessionMask') or d.get('_buffKey') or d.get('_validatorFilterSettings'):
            e['filter'] = 1   # an enemy selector's profession / buff filter: not read
        return e
    return {**out, 'sel': '?'}


# `Ability.SelectTargetTiming`: the targets are taken as the cast starts (0) or both then and as it strikes (2) — 1 takes
# them at the strike only
CAST_SELECTS = (0, 2)


def need_entry(sid, comps3):
    """`need` of a CastSkill with no `_trigger` (docs/rules/sim.md 「스킬 범위 발동」 대상 없는 시전): the selectors one of which
    must find a target for the cast to go ahead, or None when nothing refuses it. `CastSkill.DoCast` casts its skill ability
    `CastDirectly` and spends the SP only when that succeeds; `AbilityStandard.CastDirectly` with `_selectTargetTiming` 0 or 2
    asks `UpdateTargets`, false with no target unless `_allowNoTarget` — the ability's `_selector` from the owner's place
    (`_selectTargetSource` 1; another source: '?'). A root group: an `AbilitySequenceGroup` (`_alwaysNext`) casts its first
    child `CastDirectly` and fails with it; an `AbilityParallelGroup` succeeds when one ready child does (`m_remainingJobCnt`),
    so it refuses only when every child would; so does an `AbilityFirstSucceedGroup` (the first ready child whose
    `CastDirectly` succeeds). An `AbilitySelectableGroup` root (`_abilityConfigs`) casts through `_DoCastInternal`: each
    config in order — with `_selectAbilitySequentially` only the current one — by `AbilityConfigs.TryCastDirectly` (its
    ability `isReady`, with `_alwaysUseTrigger` also its `_trigger`'s search, then that ability's `CastDirectly`), the first
    that succeeds being cast: it refuses only when every config would ('?' for a sequential pick or a config's own trigger
    that could refuse it — not modelled). The `ExtraAbilities` behaviour is no group (group_kind): it casts nothing, and the
    root's own ability decides (an ActiveBuffAbility's `allowNoTarget` is true: it never refuses). Each entry is shaped as
    `trig` (selector_shape) with `min` 1; its range box is the ability's (no `_rangeId`: the skill's rangeId, else the unit's
    own range)."""
    by_pid = {p: (gp, d) for gp, d, p in comps3}
    root = [d for gp, d, _p in comps3 if gp == sid]

    def one(d):
        """[entry] when ability `d` refuses a cast without a target, [] when it does not, None for a group / unknown."""
        if '_abilities' in d or '_abilityConfigs' in d:
            return None
        if '_selectTargetTiming' not in d:
            return []   # (not an AbilityStandard: a buff ability, a mode switch — its cast takes no target)
        if int(d.get('_selectTargetTiming') or 0) not in CAST_SELECTS or d.get('_allowNoTarget'):
            return []
        ref = (d.get('_selector') or {}).get('m_PathID')
        if not ref or ref not in by_pid or int(d.get('_selectTargetSource') or 0) != 1:
            return [{'sel': '?'}]
        gp, sel = by_pid[ref]
        rng = next((x for g, x, p in comps3 if g == gp and p != ref and '_extendable' in x), None)
        return [selector_shape(sel, {'min': 1, **range_shape(rng)}, comps3)]

    ab = next((d for d in root if '_selectTargetTiming' in d), None)
    if ab is not None:
        return one(ab) or None
    pick = next((d for d in root if isinstance(d.get('_abilityConfigs'), list) and d['_abilityConfigs']), None)
    if pick is not None:
        seq = bool(pick.get('_selectAbilitySequentially'))
        each = []
        for c in pick['_abilityConfigs']:
            c = c if isinstance(c, dict) else {}
            hit = by_pid.get((c.get('_ability') or {}).get('m_PathID'))
            x = one(hit[1]) if hit else None
            each.append(None if x is not None and c.get('_alwaysUseTrigger') else x)
        if all(x == [] for x in each) or (not seq and any(x == [] for x in each)):
            return None
        if seq or any(x is None for x in each):
            return [{'sel': '?'}]
        return [e for x in each for e in x]
    grp, kids = group_children(sid, comps3)
    if grp is None or not kids:
        return None
    if '_alwaysNext' in grp:
        return one(kids[0]) or None
    each = [one(k) for k in kids]
    if any(not x for x in each):
        return None
    return [e for x in each for e in x]


def path_route(sid, comps3, path):
    """How the skill's root ability reaches the ability at GameObject `path` (an ability found below the root by path —
    skill_entry): 'group' through sequence / parallel groups' `_abilities` (`AbilitySequenceGroup`: `_alwaysNext`,
    `AbilityParallelGroup`: `_alsoInterruptSubAbilities`; both cast a child the way they were cast — `CastDirectly` directly,
    `CastToTarget` at that target, the next child of a sequence too), ('pick', configs) an `AbilitySelectableGroup` config
    (`_abilityConfigs`: `_DoCastInternal` → `AbilityConfigs.TryCastToTarget` casts the first ready config whose own `_trigger`
    holds a target at that target — `_useInputTarget` 0 —, `TryCastDirectly` directly), or None (another way: a buff node, a
    behaviour, the unit's mode)."""
    by_pid = {pid: (gp, d) for gp, d, pid in comps3}

    def walk(gp, seen):
        for g, d, _pid in comps3:
            if g != gp:
                continue
            if isinstance(d.get('_abilityConfigs'), list) and gp == sid:
                for c in d['_abilityConfigs']:
                    hit = by_pid.get((c.get('_ability') or {}).get('m_PathID')) if isinstance(c, dict) else None
                    if hit and hit[0] == path:
                        return ('pick', d['_abilityConfigs'])
            if isinstance(d.get('_abilities'), list) and ('_alwaysNext' in d or '_alsoInterruptSubAbilities' in d):
                for ref in d['_abilities']:
                    hit = by_pid.get(ref.get('m_PathID')) if isinstance(ref, dict) else None
                    if not hit or hit[0] in seen:
                        continue
                    if hit[0] == path:
                        return 'group'
                    if walk(hit[0], seen | {hit[0]}) == 'group':
                        return 'group'
        return None
    return walk(sid, {sid})


def path_names(comps3, path):
    """The names a TriggerAbility node finds the ability at GameObject `path` by: its GameObject name and `namedAsAlias`."""
    d = next((d for gp, d, _pid in comps3 if gp == path and '_animKey' in d), {})
    return {path.split('/')[-1], (d.get('_metadata') or {}).get('namedAsAlias') or ''} - {''}


def start_triggered(sid, comps3, templates):
    """(names, selfs): the abilities the skill's own buffs (`_buffs` of its root abilities and of its root group's children)
    trigger as the skill starts — a TriggerAbility in their template's ON_BUFF_START / ON_SKILL_START —, and those of them it
    casts at the unit's own place (`_castDirectly` or `_targetType` BUFF_OWNER; triggered)."""
    own = [d for gp, d, _pid in comps3 if gp == sid] + group_children(sid, comps3)[1]
    names, selfs = set(), set()
    for d in own:
        for b in d.get('_buffs') or []:
            tpl = templates.get(b.get('templateKey')) if isinstance(b, dict) else None
            for ev in START_EVENTS:
                triggered((tpl or {}).get(ev), names, selfs)
    return names, selfs


def node_type(n):
    """The class name of an action node (`$type` 'Torappu.Battle.Action.Nodes+ClearCharacterSp, Assembly-CSharp' → 'ClearCharacterSp')."""
    return str(n.get('$type', '')).split('+')[-1].split(',')[0] if isinstance(n, dict) else ''


def clears_sp(sid, comps3, templates):
    """1 when the skill's own buffs (the `_buffs` of its root abilities and of its root group's children) empty the unit's SP
    as the skill is cast: a ClearCharacterSp node at the top of their template's ON_BUFF_START / ON_SKILL_START (卡涅利安's
    `billro_talent_enhance_judge`, 灵知 / 流明 S2's `_enhance_judge`, 斥罪 S1's `judge_s_1_enhance_checker`: every cast spends
    all the SP, not one charge — server/sim/skills.js _spend); '?' when one sits inside a condition node, which this tool does
    not read (tools/build-data.mjs stops on it); None otherwise. 薇薇安娜 S1's sits in `vvana_s_1[mode]`, which a toggle of the
    skill's `_extraAbilities` puts only while both charges are stored: not every cast's, so not read here (her kit's 蓄力 mode,
    server/sim/content/kits/ops/op-vvana.js)."""
    own = [d for gp, d, _pid in comps3 if gp == sid] + group_children(sid, comps3)[1]
    top = nested = False
    for d in own:
        for b in d.get('_buffs') or []:
            tpl = templates.get(b.get('templateKey')) if isinstance(b, dict) else None
            for ev in START_EVENTS:
                nodes = (tpl or {}).get(ev) or []
                if any(node_type(n) == 'ClearCharacterSp' for n in nodes):
                    top = True
                elif 'ClearCharacterSp' in json.dumps(nodes):
                    nested = True
    return 1 if top and not nested else '?' if nested else None


def escape_time(sid, sk, comps3):
    """`esc` of a `_switchToState` 1 skill with `_useEscapeTime`: how long its Skill state lasts on after the skill ability has
    ended (`SkillState._StartSkill` reads `BasicSkill.get_escapeTime`; no other cast has a use for it) — the root ability's
    `_escapeTime`, or with a group root the longest of its children's when the group has `_useEscaptime` (`AbilityFirstSucceedGroup
    .DoSetData`; 郁金香 stand-in S3 0.233: its Skill_End) and 0 for a sequence group (it does not override `get_escapeTime`).
    docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 「탈출 시간」."""
    if not sk.get('_switchToState') or not sk.get('_useEscapeTime'):
        return 0
    grp, kids = group_children(sid, comps3)
    if grp is not None:
        return num(max((d.get('_escapeTime') or 0 for d in kids), default=0)) if grp.get('_useEscaptime') else 0
    return num(next((d['_escapeTime'] for gp, d, _pid in comps3 if gp == sid and d.get('_escapeTime')), 0))


def predelay_kept(sid, sk, comps):
    """True when a stun, freeze or sleep before the spell of the skill's root ability leaves the Skill state, and that ability,
    alone: `_uninterruptibleOnAbilityPredelay` (`CastSkill.get_stateUninterruptible` = the root ability's `isPredelay`, true from
    its cast to its spell). A group at the root (`_abilities`, `_abilityConfigs`) casts its children without a coroutine of its own
    (`AbilityStandard._DoCast`, which sets that flag), so it is never in its pre-delay and the field does nothing there."""
    root = [d for gp, d in comps if gp == sid]
    grouped = any((isinstance(d.get('_abilities'), list) and group_kind(d)) or '_abilityConfigs' in d for d in root)
    return bool(sk.get('_uninterruptibleOnAbilityPredelay')) and not grouped


def clipless_wait(d, comps):
    """An animated ability with no clip whose time is that clip's (`_timeMode` 1 FROM_ANIMATION, no `_animKey`, no ThreePart component on
    its GameObject: 迷迭香 S3's `summon`): its time is 0 (`AbstractAnimatedAbility.DoAttach`), so its wait for an OnAttack event runs out
    after one fixed update and the rest of its time after another."""
    if d.get('_timeMode') != 1 or d.get('_animKey') or '_animKey' not in d or '_postDelayChecker' in d:
        return False
    at = next((gp for gp, x, _pid in comps if x is d), None)
    return not any(gp == at and ('_default' in x or '_oneshotAnim' in x) for gp, x, _pid in comps)


def buff_child(sid, d, templates, comps=()):
    """(frames, hold, restart) of a buff ability's cast — an ActiveBuffAbility / ActiveOneOfBuffAbility (`_waitForCasting`) or an
    ActiveAbilityWrapper (`_wrappedAbilities`) —, None for another ability. It waits one fixed update before its spell and one
    after it: 2. One of whose buffs switches the unit's mode with `_restartFSM` (`restart`): `Unit.OnSwitchMode` stops and starts
    the state machine at the spell, and the Skill state entered anew finds the skill not available and goes to IDLE: 1. With
    `_waitForCasting`, or a wrapper, the cast lasts the ability's own time from its start, spell included: the seconds of the
    blackboard key `hold` (古米 S2 `disarm`, 泥岩 S3 `sleep`). An animated ability with no clip and no time (clipless_wait): 2."""
    if '_wrappedAbilities' in d:
        if d.get('_isInfinity') or not d.get('_durationKey'):
            return None
        return 0, d['_durationKey'], False
    if '_waitForCasting' not in d:
        return (2, None, False) if clipless_wait(d, comps) else None
    acc = set()
    for b in d.get('_buffs') or []:
        _mode_switches(templates.get(b.get('templateKey') or b.get('buffKey')) or {}, acc)
    if any(restart and (n != 0 or read) for n, restart, read in acc):
        return 1, None, True
    if not d.get('_waitForCasting'):
        return 2, None, False
    keys = {b.get('durationKey') if b.get('lifeTimeType') == 1 else None for b in d.get('_buffs') or []}
    if len(keys) != 1 or not all(keys):
        raise SystemExit(f'{sid}: a buff ability with `_waitForCasting` whose buffs name no one duration key ({keys}) — read how long its cast lasts')
    return 0, keys.pop(), False


def clipless_frames(sid, sk, comps3, root, templates):
    """{'frames': n} (+ 'hold': a blackboard key, whose seconds come on top) of a `_switchToState` 1 skill whose root ability plays no
    clip: how long its Skill state lasts. A buff ability at the root: buff_child, and its finish callback leaves the state. A
    sequence group casts its next child in the turn the one before it ends, up to the first that restarts the state machine
    (赤刃明霄陈 S3 2 + 1); a parallel group casts them all at once, so one that restarts it ends the state (纯烬艾雅法拉 S1). A
    ToggleSkill (`_switchToMode`) and an AttachOrDetachSkill (`_isInfinity` on the skill class) call that callback as they are cast
    (`DoCast`): 0. {} for a group another ability's cast is part of. docs/rules/sim.md 「즉발 스킬의 시전」 「클립 없는 시전의 스킬 상태」."""
    if '_switchToMode' in sk or '_isInfinity' in sk:
        return {'frames': 0}
    grp, kids = group_children(sid, comps3)
    if grp is None:
        kids = [d for d in root if '_waitForCasting' in d or '_wrappedAbilities' in d][:1]
    elif group_kind(grp) == 'par':
        kids = [d for d in kids if (buff_child(sid, d, templates, comps3) or (0, None, False))[2]][:1]
    total, holds = 0, []
    for d in kids:
        c = buff_child(sid, d, templates, comps3)
        if c is None:
            return {}
        total += c[0]
        if c[1]:
            holds.append(c[1])
        if c[2]:
            break
    if not kids:
        return {}
    if len(holds) > 1:
        raise SystemExit(f'{sid}: two abilities of its sequence group last a time of their own ({holds}) — clipless_frames keeps one')
    return {'frames': total, **({'hold': holds[0]} if holds else {})}


def buff_wait(sid, comps3, root):
    """{'buff': n} of a CastSkill / AppearSkill whose skill ability is a buff ability — its root's ActiveBuffAbility /
    ActiveOneOfBuffAbility or ActiveAbilityWrapper, or the first child of its root sequence group (any child of a parallel one,
    which casts them all): the frames that ability waits before the spell that puts its buffs on (`ActiveBuffAbility.OnWaitForPreDelay`:
    one fixed update, or with `_waitForCasting` its `_preDelay` in whole frames, one at the least; `skchr_angel2_1` 0.3 s). A first
    child whose buffs all end at once (`lifeTimeType` 0: 赤刃明霄陈 S3's projectile sound) puts nothing of the skill's on, nor
    does an ability with no clip and no time (clipless_wait: 迷迭香 S3's `summon`): the next buff ability does, two frames later. 'carry': a stun before the spell ends the Skill state, not the ability — the group leaves
    the child it is casting alone (`AbilitySequenceGroup.OnCastEnd` `_alsoInterruptCurrentSubAbility` with its index in
    `_interruptableSubAbilityIndice`; `AbilityParallelGroup` `_alsoInterruptSubAbilities`). 'nextCan' (with both): the group casts its next
    child only while its owner can use abilities (`_checkCanUseSubAbility`, `_OnSubAbilityFinished`). {} for any other
    skill: a toggle and an AttachOrDetachSkill change the unit as they are cast, an attack or a clip that comes first is the kit's.
    docs/rules/sim.md 「지속형 스킬의 버프는 주문에 붙는다」."""
    grp, kids = group_children(sid, comps3)
    kind, led = group_kind(grp) if grp is not None else None, 0
    if kind == 'seq':
        while led + 1 < len(kids) and '_waitForCasting' in kids[led + 1] and (
                clipless_wait(kids[led], comps3) or (all('_waitForCasting' in d and not d['_waitForCasting'] for d in kids[led:led + 2])
                and kids[led].get('_buffs') and all(not b.get('lifeTimeType') for b in kids[led]['_buffs']))):
            led += 1
        kids = kids[led:]
    ds = (kids if kind == 'par' else kids[:1]) if grp is not None else root
    d = next((d for d in ds if '_waitForCasting' in d or '_wrappedAbilities' in d), None)
    if d is None or any('_switchToMode' in x for x in root):
        return {}
    # (`next`: a sequence group casts its next child as this one ends, a fixed update after its spell)
    after = {'next': 1} if kind == 'seq' and len(kids) > 1 else {}
    if kind == 'par' and not grp.get('_alsoInterruptSubAbilities'):
        after['carry'] = 1
    elif kind == 'seq' and not (grp.get('_alsoInterruptCurrentSubAbility')
                                and any(i in (grp.get('_interruptableSubAbilityIndice') or []) for i in range(led + 1))):
        after['carry'] = 1
        if after.get('next') and grp.get('_checkCanUseSubAbility'):
            after['nextCan'] = 1
    if not d.get('_waitForCasting'):
        return {'buff': 2 * led + 1, **after}
    if d.get('_waitForAttackEvent'):
        raise SystemExit(f'{sid}: a buff ability that waits for an attack event before its spell — read when that comes')
    return {'buff': 2 * led + max(1, round(num(d.get('_preDelay') or 0) * 30)), **after}


def started_at_self(sid, comps3, templates, path):
    """True when the skill's own buffs cast the ability at GameObject `path` at the unit's own place as the skill starts
    (start_triggered; 可露希尔 S1 ApplyShield, 缇缇 S2 GlobalUnique)."""
    return bool(path_names(comps3, path) & start_triggered(sid, comps3, templates)[1])


def skill_hits(sid, comps3, klass):
    """`hit` of a skill: { signal suffix: 'shot' | 'shot1' | 'none' } of the abilities its root signals — the root ability
    ('') and, through groups (`_abilities` / `_abilityConfigs`), child i as '.{i+1}' (the groups' DoSetData) — whose
    ON_ABILITY_HIT does not sound at the judgement moment (char_audio.py hit_kind; docs/rules/audio.md 「공격 소리 신호」)."""
    by_pid = {pid: (gp, d) for gp, d, pid in comps3}
    out = {}

    def walk(gp, d, suf, seen):
        h = hit_kind(klass(d), d, gp)
        if h:
            out[suf] = h
        refs = d.get('_abilities') if isinstance(d.get('_abilities'), list) and d['_abilities'] else [
            c.get('_ability') if isinstance(c, dict) else None for c in d.get('_abilityConfigs') or []]
        for i, r in enumerate(refs):
            hit = by_pid.get(r.get('m_PathID')) if isinstance(r, dict) else None
            if hit and hit[0] not in seen:
                walk(hit[0], hit[1], f'{suf}.{i + 1}', seen | {hit[0]})
    for gp, d, _pid in comps3:
        if gp == sid and ABILITY_FIELD in d:
            walk(gp, d, '', {gp})
    return out


def skill_entry(sid, comps3, templates, klass=None):
    """{cls, state?, reset?, ability, group?, subs?, hit?} of one skill prefab's components [(GameObject path, MonoBehaviour,
    path id)], or None. `templates`: the buff templates (char_modes.buff_templates), for cast_extras. `klass` (d → class
    name): `hit` (skill_hits)."""
    comps = [(gp, d) for gp, d, _pid in comps3]
    root = [d for gp, d in comps if gp == sid]
    sk = next((d for d in root if '_maxTriggerTime' in d), None)
    if sk is None:
        return None
    # BasicSkill `_playCharWordVoice` 0: the skill casts without the operator's 作战中 line (the client's
    # VoicePlayer._OnSkillCasted; 浊心斯卡蒂's skills — their start sound is a dubbed bank instead, soundFxVoiceLang)
    word = {} if sk.get('_playCharWordVoice', 1) else {'word': 0}
    # BasicSkill `_allowSpRecoveryWhenAffecting` 1 (`get_recoverSpWhenAffecting`): the SP keeps recovering while the skill
    # ability is affecting — any other skill stops its owner's SP recovery then (`UpdateSpRecovery`, `get_abnormalFlagMask`;
    # docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」)
    if sk.get('_allowSpRecoveryWhenAffecting'):
        word['spAffect'] = 1
    # `recSp` 1: the cost comes back when the skill ability ends for want of a target before its first spell (CastSkill
    # `_recoverSpIfNoTarget`, ReplacementSkill `_recoverSpIfTargetDead` — their OnCastFinish; server/sim/skills.js strikeNoTarget)
    if sk.get('_recoverSpIfNoTarget') or sk.get('_recoverSpIfTargetDead'):
        word['recSp'] = 1
    if '_cancelIfSearchTargetFailed' in sk:
        e = {'cls': 'replace', **word}
        # `own`: the events on which the root's owner-side components (a `_runActionOnEvent` with buffs or actions —
        # BuffToOwner / ActionToOwner, 伺夜 S1 vigil_s_1[cost] / [enhance]) act, of the skill ability's events: 2
        # ON_CAST_START (as the attack it took over starts: the kit's onCastStart, server/sim/ai.js), 4 ON_SPELL_ON (its
        # strike) … — test/content/replace-cast-start.test.js holds every kit to it (docs/rules/sim.md 「즉발 스킬의 시전」)
        own = sorted({int(d['_runActionOnEvent']) for d in root if '_runActionOnEvent' in d and (
            d.get('_buffs') or str((d.get('_actions') or {}).get('SerializedState') or '[]') != '[]')})
        if own:
            e['own'] = own
        e.update(replace_trigger(sid, sk, root, comps3, klass))
    elif '_switchToState' in sk:
        state = int(sk.get('_switchToState') or 0)
        e = {'cls': 'cast', 'state': state, 'reset': int(sk.get('_resetAbilityCooldownWhenCastEnd') or 0), **word}
        # only CastSkill (and its subclasses) carries the born flags: AppearSkill / ToggleSkill / AttachOrDetachSkill cast in it
        # BasicSkill `_playSkillBeginAnim` with a `_beginAnim` (`_beginAnimDown` for a unit deployed facing down,
        # `get_beginAnim`): the Skill state's OnEnter plays that clip and starts the skill only once it has played
        # (`OnBeforeSkillStart` → `PlayBeginAnimation` → `DoStartSkill`); a `_switchToState` 0 cast starts at once. A skill with
        # a 吟唱 (a ChantBeforeSkill behaviour on its root: `_buffsWhenStartChant`; `BasicSkill.get_hasChant`) runs
        # `ChantBeforeSkill.StartChant` there instead — its own begin / loop / end clips over the chant's time, never `_beginAnim`
        # (予愿安洁莉娜 S2: Skill_2_Takeoff_*, the kit's 吟唱) —, so it has no begin clip here
        chant = any('_buffsWhenStartChant' in d for gp, d in comps if gp == sid)
        if state and not chant and sk.get('_playSkillBeginAnim') and (sk.get('_beginAnim') or sk.get('_beginAnimDown')):
            e['begin'] = sk.get('_beginAnim') or ''
            if sk.get('_beginAnimDown'):
                e['beginDown'] = sk['_beginAnimDown']
        # a ToggleSkill (its own `_useAbilityHandleToggle`): each cast flips `toggled` and its ability is attached or detached, never
        # cast, so the skill is not affecting while it is on — but an AdvancedToggleSkill (`_useOnSkillFinishSignal`), whose
        # `get_isAffecting` is `toggled`: 2. `_endAnim` (ToggleSkillWithEndAnimation) is the begin clip of the cast that switches it off
        if '_useAbilityHandleToggle' in sk:
            if not any('_attachPassiveBuffsOnDummy' in d for d in root):
                raise SystemExit(f'{sid}: a ToggleSkill whose ability is no PassiveBuffAbility — read whether it is affecting (docs/rules/sim.md 「토글 스킬」)')
            e['toggle'] = 2 if '_useOnSkillFinishSignal' in sk else 1
            if 'begin' in e:
                e['off'] = sk.get('_endAnim') or e['begin']
        esc = escape_time(sid, sk, comps3)
        if esc:
            e['esc'] = esc
        if state and predelay_kept(sid, sk, comps):
            e['keepPre'] = 1
        flag = '_canSwitchDuringBorn' if state else '_canCastDuringBorn'
        if flag in sk and not sk.get(flag):
            e['born'] = 0
        selector = any(isinstance(d.get('_selector'), dict) and d['_selector'].get('m_PathID') for d in root)
        if sk.get('_hideRangeToShow') or (sk.get('_forceUseBaseShowRange') and not selector and int(sk.get('_rangeIdModeIndex', -1)) <= 0):
            e['range'] = 0
        tr = trigger_entry(sk, comps3)
        if tr and tr.get('sel') in ('range', 'blocked') and any(HEAL_ABILITY <= set(d) for d in root):
            # the trigger's selector takes its purpose from the skill ability (`CastSkill.OnInit` → `SelectorTrigger.Reset`
            # → `RangeSelector.Reset`: `TargetOptions.purposeMask` = the ability's `purposeMask`), and a Heal ability's
            # holds HEAL (`Heal.GeneratePurposeMask`: the base mask | 2): `TargetOptions._VerifyAdvanced` then drops a
            # 禁疗 (HEAL_FREE) target, the unit itself too — `noHeal`, as a validator's (褐果 S1)
            tr['noHeal'] = 1
        if tr:
            e['trig'] = tr
        elif '_checkHasTargetBeforeDoCast' in sk:   # (CastSkill itself: its DoCast — not ToggleSkill / AppearSkill …)
            need = need_entry(sid, comps3)
            if need:
                e['need'] = need
    else:
        return word or None
    clear = clears_sp(sid, comps3, templates)
    if clear is not None:
        e['spClear'] = clear
    # `aim` 0 (a CastSkill): its skill ability is cast at the unit's own place, so a `_faceToTarget` ability does not turn
    # the unit (docs/rules/render.md 「공격 방향」): `CastSkill.DoCast` casts it `CastToTarget(_trigger.target)` only with a
    # `_trigger` that holds a target, else `CastDirectly` — the input target is `GetCastDirectlyMapPosition`, the owner's
    # own position (a sequence / parallel group casts its children directly too), and `DealWithFaceDirection` →
    # `Entity.FaceToTarget` ignores a point under 0.2 tiles away. A root or root-group ability with no `_trigger`, and an
    # extra the skill's start buffs trigger at the unit (cast_extras at_self), say 0; so does an ability found below the root
    # by path that the root's groups reach with no `_trigger` (path_route) or that the start buffs cast at the unit
    # (started_at_self); one an AbilitySelectableGroup root picks with a `_trigger` names the configs' triggers (`aimBy`); any
    # other says nothing
    trig = isinstance(sk.get('_trigger'), dict) and bool(sk['_trigger'].get('m_PathID'))
    aim = None
    ab = next((a for a in map(ability, root) if a is not None), None)
    if ab is None:
        # a group root: its first child with a clip of its own, in the group's order (执律者 S2: knock_back `Skill`, not the
        # clip-less aura that sorts first by name)
        ab = next((a for a in map(ability, group_children(sid, comps3)[1]) if a is not None and a.get('anim')), None)
    if ab is not None and e['cls'] == 'cast' and not trig:
        aim = 0
    if ab is None:
        at_self = set()
        extras = cast_extras(sid, sk, comps3, templates, at_self)
        later = [gp for gp, now in extras.items() if not now]
        # only an ability the skill itself casts as it starts stands for its skill ability: one its root's groups reach
        # (path_route), an extra or another ability its start buffs trigger (cast_extras, start_triggered). Another one is
        # cast later by something else — a behaviour's field (予愿安洁莉娜 S3 RestoreAbility: `_restoreAbility` of the
        # skill's MoveLikeRespawnByProjectileBehaviour, cast as she flies home) — or by nothing (凯尔希·思衡托 S2 S3_Spawn:
        # a copy of 维什戴尔 S3's, which only her `wisdel_s_3[trigger_spawn]` names); with none left the skill ability is
        # the root's own clip-less one (a buff ability: no clip, no turn — the record has no `ability`)
        names = start_triggered(sid, comps3, templates)[0]
        started = [gp for gp, now in extras.items() if now]

        def cast_at_start(gp):
            return (any(gp == x or gp.startswith(x + '/') for x in started) or bool(path_names(comps3, gp) & names)
                    or path_route(sid, comps3, gp) is not None)
        subs = sorted((gp, a) for gp, a in ((gp, ability(d)) for gp, d in comps if gp != sid and not any(gp == x or gp.startswith(x + '/') for x in later))
                      if a is not None and cast_at_start(gp))
        ab = subs[0][1] if subs else None
        if ab is not None and e['cls'] == 'cast':
            # how the root reaches it (path_route): through groups or an AbilitySelectableGroup — cast directly without a
            # `_trigger`; with one, at that trigger's target (the default: `trig`), or at the first picked config's (`aimBy`) —,
            # or an extra / child ability the skill's start buffs cast at the unit
            path = subs[0][0]
            route = path_route(sid, comps3, path)
            if any(path == x or path.startswith(x + '/') for x in at_self) or started_at_self(sid, comps3, templates, path):
                aim = 0
            elif route is not None and not trig:
                aim = 0
            elif isinstance(route, tuple):
                e['aimBy'] = [trigger_entry({'_trigger': c.get('_trigger')}, comps3) or {'sel': 'never'}
                              if not c.get('_useInputTarget') else {'sel': '?'} for c in route[1]]
    if aim == 0:
        e['aim'] = 0
    # the ThreePart component that plays the clip of an ability with no `_animKey` (ThreePartChannelingAnimation `_default`,
    # ThreePartOneshotAnimation `_beginAnim` / `_oneshotAnim`): the clip's OnAttack frame is what the ability waits for
    if ab is not None and not ab.get('anim'):
        for d in root:
            ch = d.get('_default')
            if isinstance(ch, dict) and ch.get('beginAnim'):
                ab['chan'] = {'begin': ch['beginAnim'], 'loop': ch.get('loopAnim') or '', 'end': ch.get('endAnim') or ''}
                # (`link`: the cast lasts until its projectiles are gone — 崖心 S1 / S2, 歌蕾蒂娅 S1, 乌尔比安 S1)
                # (a group root has no ability of its own to read it from: 王 S3)
                own_ab = next((x for x in root if ability(x) is not None), None)
                if own_ab is not None:
                    ab.update({k: v for k, v in link_fields(own_ab, root).items() if k == 'link'})
            elif d.get('_oneshotAnim'):
                ab['three'] = {'begin': d.get('_beginAnim') or '', 'oneshot': d['_oneshotAnim']}
        if ab.get('link', {}).get('bare'):
            del ab['link']   # (a channel its kit times: skchr_bdhkgt_2, skchr_christ_2)
    elif ab is not None:
        # an ability with a clip that waits for its projectiles, then only for what is left of its time (断崖 S1, W S1 …) — the
        # root's own; one a group root picks (薇薇安娜 S1's S1_Attack) has no root ability to read it from
        own_ab = next((x for x in root if ability(x) is not None), None)
        if own_ab is not None:
            ab.update(link_fields(own_ab, root))
    e['ability'] = ab
    e.update(group_subs(sid, comps3))
    if e['cls'] == 'cast' and e.get('state'):
        # (an ability found below a buff root is one its buffs trigger: the root's own cast is what the Skill state waits for)
        e.update(clipless_frames(sid, sk, comps3, root, templates))
        if ab is None and 'frames' not in e:
            raise SystemExit(f'{sid}: a `_switchToState` 1 skill with no clip whose Skill state this tool cannot time — read its ability in the client and add it to clipless_frames')
    if e['cls'] == 'cast':
        e.update(buff_wait(sid, comps3, root))
    hits = skill_hits(sid, comps3, klass) if klass is not None else {}
    if hits:
        e['hit'] = hits
    return e


def full_mode(sid, comps3, templates):
    """The `_modes` index a ReplacementSkill's full-SP toggle switches its unit to, or None: an `_extraAbilities` ability whose
    `_checker` holds between SP ratio 1 and 1 (SpRatioToggleChecker) and that puts, as it turns on, a buff whose template
    switches the mode named by the buff's blackboard `mode` (ToggleablePassiveBuffAbility `_unmanagedBuffsWhenToggleOn`, the
    template's SwitchMode `_loadModeFromBlackboard` on ON_BUFF_START; 斥罪 S1 `judge_s_1[mode]`, 薇薇安娜 S1, 锏 S1). The buff
    stays until the skill ends, so the attack the cast takes over swings in that mode exactly when the cast spent a full bar
    (server/sim/skills.js castClip; docs/rules/sim.md 「즉발 스킬의 시전」 공격 덮어쓰기의 휘두름 시각)."""
    by_pid = {pid: d for _gp, d, pid in comps3}
    sk = next((d for gp, d, _pid in comps3 if gp == sid and '_maxTriggerTime' in d), None) or {}
    for ref in sk.get('_extraAbilities') or []:
        d = by_pid.get(ref.get('m_PathID')) if isinstance(ref, dict) else None
        chk = by_pid.get(((d or {}).get('_checker') or {}).get('m_PathID')) if d else None
        # (another checker class — no SP ratios — is not the toggle)
        if not chk or chk.get('_minSpRatio') is None or num(chk.get('_minSpRatio')) != 1 or num(chk.get('_maxSpRatio')) != 1:
            continue
        for b in d.get('_unmanagedBuffsWhenToggleOn') or []:
            mode = next((x.get('value') for x in (b or {}).get('blackboard') or [] if x.get('key') == 'mode'), None)
            nodes = (templates.get((b or {}).get('templateKey')) or {}).get(0) or []   # (0: ON_BUFF_START)
            if mode is not None and '"_loadModeFromBlackboard": true' in json.dumps(nodes):
                return int(mode)
    return None


def resolve_clips(entry, keys):
    """The clip names of `entry`'s ability through its operator's skin key table: `clip` (when it is not the key), chan / three;
    the begin clips (`begin`, `beginDown`) and the group children's `chan` too."""
    for k in ('begin', 'beginDown'):
        if entry.get(k):
            entry[k] = keys.get(entry[k], entry[k])
    ab = entry.get('ability')
    if not isinstance(ab, dict):
        return
    if ab.get('anim') and keys.get(ab['anim'], ab['anim']) != ab['anim']:
        ab['clip'] = keys[ab['anim']]
    for part in ('chan', 'three'):
        if isinstance(ab.get(part), dict):
            ab[part] = {k: keys.get(v, v) for k, v in ab[part].items()}
    for sub in entry.get('subs') or []:
        if isinstance(sub.get('chan'), dict):
            sub['chan'] = {k: keys.get(v, v) if isinstance(v, str) else v for k, v in sub['chan'].items()}


def token_keys():
    """{ summon id: { animKey: clip name } } of the summons' default models (`.cache/anim-keys.json` `tokens`, anim_keys.py;
    {} without it), as client_path.py skin_keys's for the operators."""
    path = ROOT / '.cache/anim-keys.json'
    if not path.exists():
        return {}
    toks = json.loads(path.read_text(encoding='utf-8')).get('tokens') or {}
    return {t: (v.get('skin') or {}).get('keys') or {} for t, v in toks.items()}


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--client', action='append', help='an Arknights_Data folder (repeatable; default: EN, then CN — client_path.py)')
    ap.add_argument('--out', default=str(OUT))
    ap.add_argument('--id', action='append', default=[], help='only the skills of this operator (repeatable): every other row stays as the earlier run wrote it')
    args = ap.parse_args()
    pool = char_skill_prefabs()
    want = set()
    for prefabs in pool.values():
        want.update(p for p in prefabs if p)
    # the summons' skills too (data/tokens.json, backups.json `tokens`: 铁钳号·原型机 sktok_ironmn_pile3, 魂灵之影
    # sktok_wisdel_wward …) — a summon's skill is a skill prefab cast the same way; an --id run reads its operators' summons'
    owned = summons()
    if args.id:
        want = skills_of(args.id, pool)
        owned = summons(args.id)
    token_owner = {}
    for tid in sorted(owned):
        for sid in sorted(token_skills({tid: owned[tid]})):
            token_owner.setdefault(sid, tid)
    want |= set(token_owner)
    comps, templates, klass = {}, {}, {}
    for client in clients(args.client):
        for k, v in buff_templates(client).items():
            templates.setdefault(k, v)
        # (`$comp`: the component order, which `SelectorTrigger.Awake`'s GetComponent<TargetSelector> follows — trigger_entry;
        # `$cols`: the colliders of a trigger's PhysicsRange — range_shape)
        bundle = skill_bundle(client)
        tree = load_tree(str(bundle), comp_index=True, colliders=True)[0] if bundle else []
        if not tree:
            print(f'no skill bundle under {client}', file=sys.stderr)
            continue
        found = {}
        for gp, d, _pid in tree:
            root = gp.split('/')[0]
            if root in want and root not in comps:
                found.setdefault(root, []).append((gp, d, _pid))
        comps.update(found)
        kl = Classes(client).of(bundle)
        klass.update({root: kl for root in found})
        print(f'{client}: {len(found)} skills')
    if not comps:
        sys.exit('no skill read')
    out = {}
    table, mixes = {**token_keys(), **skin_keys()}, skin_mixes()
    # (a skill an operator and a summon share — 公用技能 skcom_… — keeps the operator's key table)
    owner = {**token_owner, **{p: cid for cid, prefabs in pool.items() for p in prefabs if p}}
    for sid in sorted(comps):
        e = skill_entry(sid, comps[sid], templates, klass.get(sid))
        if e:
            keys = table.get(owner.get(sid), {})
            # `full`: the clip the skill ability's key plays in the mode its full-SP toggle switches to, when that mode's
            # hooker renames it (`UnitAnimator.GetAnimationTime` / the play by key go through the current mode's
            # `_replaceAnimPairs`; 斥罪 S1 蓄力: Attack → Skill_1_Attack) — full_mode; the pairs come in `_modes` order
            ab, n = e.get('ability'), full_mode(sid, comps[sid], templates) if e.get('cls') == 'replace' else None
            pairs = list(((mixes.get(owner.get(sid)) or {}).get('pairs') or {}).values())
            if isinstance(ab, dict) and ab.get('anim') and n is not None:
                if not 0 < n < len(pairs):
                    raise SystemExit(f'{sid}: its full-SP toggle switches to mode {n}, which .cache/anim-keys.json lacks for {owner.get(sid)} — run anim_keys.py first')
                to = pairs[n].get(ab['anim'], ab['anim'])
                if to != ab['anim']:
                    ab['full'] = keys.get(to, to)
            resolve_clips(e, keys)
            out[sid] = e
    put_lives(out, clients(args.client))
    put_traces([e['ability']['link'] for e in out.values() if (e.get('ability') or {}).get('link')], clients(args.client))
    prev = earlier(args.out).get('skills') or {}
    old = kept_all(prev, comps) if args.id else kept(prev, comps, want)
    out.update(old)
    Path(args.out).write_text(json.dumps({'skills': out}, ensure_ascii=False, indent=1, sort_keys=True) + '\n', encoding='utf-8')
    print(f'{len(out) - len(old)} of {len(want)} skills read -> {args.out}'
          + (f'; the other {len(old)} rows kept' if args.id else f'; kept from the earlier run: {", ".join(old)}' if old else ''))


if __name__ == '__main__':
    main()
