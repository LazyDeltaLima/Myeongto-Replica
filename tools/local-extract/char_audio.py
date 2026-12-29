#!/usr/bin/env python3
"""Operator / summon sound signals from the local client (docs/rules/audio.md 「공격 소리 신호」, 2026-10-10).

The client names an ability's sound banks after its signal id: `battle.<EVENT>.<unitId>.<ability>[.<n>][.<k>]`
(the client's UnitMode.GenerateSignalId: `'{base}{suffix}.{index}'` only when the mode sets
`_addIndexToSignalId` and the index is > 0 or `_includeIndexZero`; AbilityRandomGroup.DoSetData: a child
ability of a random / loop group gets `'{parent}.{i + 1}'`; MultiMeleeAttack.DoEmitAudioSignalForSpellOn / ForHit
: `'{signal}.{spellCnt}'` with `_addSpellCntToAllSignalId` / `_addSpellCntToLastSignalId` /
`_addSpellCntToAllHitSignalId`). audio_data.json has the banks but not the prefab facts that say which of them sound
when, so tools/assets/plan.mjs reads them from tools/assets/local-char-audio.json, which this script writes:

  { "<charId | tokenId>": {
      "modes": ["Default", "S2", …],                 the charpack's `_modes` (= local-char-modes.json for operators)
      "sig": [[add, zero], …],                       per mode: `_addIndexToSignalId`, `_includeIndexZero`
      "ab": [{ "attack": {…}, "combat": {…} }, …],   per mode, its Body/Attack and Body/Combat ability:
             g: 'rand' | 'loop' (AbilityRandomGroup `_selectMethod`) | 'all' (a group with a `_mainAbility`: every child
             runs) | 'cond' (`_abilityConfigs`) | 'first' (AbilityFirstSucceedGroup: the first ready child that casts),
             n: its children, names: their GameObject names, diff / once / prob (random group options), spell: 'all' | 'last', hitSpell: 1,
             times: `_additionalTimes`, hit: 'shot' | 'shot1' | 'none' (where its ON_ABILITY_HIT sounds — hit_kind; absent = at
             its judgement moment), kidHit: the same per child (in `names` order)
      "hitRead": 1,                                  (2026-12-02) `hit` / `kidHit` were read (hit_kind): without it an absent
                                                     `hit` says nothing, and tools/assets/skill-mode-sfx.mjs stops on its HIT banks
      "proj": [[key, …], …],                         per mode: every projectile its abilities fire (+ extra / duo keys and
                                                     the sub-projectiles those spawn)
      "skillProj": [[key, …], …],                    per skill (skill order of data/chess.json / backups.json): the projectiles
                                                     of its prefab in battle/prefabs/[uc]skills.ab (+ sub-projectiles)
      "talentProj": [key, …],                        the projectiles of the unit's Talents / other abilities outside its modes
      "idSig": 0..3,                                 (2026-12-08; operators and summons) the root's `_useIdForAudioSignalMask`:
                                                     Character.PlayAudioSignal keys ON_UNIT_BORN (bit 1) / ON_UNIT_DEAD (bit 2)
                                                     by the unit's own id, else by its class (`char` / `token`); an own-id
                                                     signal without a bank is silent (docs/rules/audio.md 「소환물·장치의 죽음 소리」)
      "idSkill": [i, …],                             (2026-12-08) the skills (indices of `skillProj`) whose prefab sets AppearSkill
                                                     `_overrideAudioSignalId`: with such a skill an own-id signal is keyed by the
                                                     skill id instead (Character.PlayAudioSignal); absent = none
      "clipSig": { clip: signal },                   (2026-12-26; operators) the model's AudioWhenPlayAnimation (chararts/<id>.ab):
                                                     the clip sounds `battle.ON_PLAY_ANIMATION.<signal>` wherever it plays, a prep
                                                     dummy's Born too; absent = the model has none
      "skills": { name: [key, …] },                  an enemy's skills (its Skills/<name> GameObjects): their projectiles
      "skillSig": { name: 0 | 1 },                   an enemy skill's EnemySkill `_addEnemyIdToSignalId`: EnemySkill.AssignData
                                                     signals it as `'{enemy id}.{name}'` when 1, as its bare `name` when 0
      "skillHit": { name: 'shot' | … },              (2026-12-25) where an enemy skill's ON_ABILITY_HIT sounds (hit_kind, as
      "skillKidHit": { name: ['shot' | null, …] },   `hit` / `kidHit`); absent = at its judgement moment
      "skillKids": { name: n } } }                   an enemy skill that is an ability group (`_abilities` / `_abilityConfigs`):
                                                     its n children signal `'{signal}.{i + 1}'`; absent = one ability

Usage (from the repo root): .venv-extract/bin/python tools/local-extract/char_audio.py [--client <…/Arknights_Data>]… [--id …]…
Without --id: every operator char_modes.py covers + every summon of the game data (data_tokens). The clients: --client (repeatable), else
the EN client and then the CN one (client_path.clients) — an operator or summon is read from the first that has its prefab
(2026-12-02: the CN-only operators, whose entries an EN-only run left as they were). The enemies: those of data/enemies.json,
of every season's data/seasons/<id>/enemies.json and of data/kit-only.json (the enemies only a kit keeps), the same way.
Everything is (c) Hypergryph; private fan use only.
"""
import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from char_modes import load_tree, pool_char_ids, char_skill_prefabs, skills_tree  # noqa: E402
from client_path import bundle, bundle_copies, bundle_glob, clients, failed_exit, kit_only  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'tools/assets/local-char-audio.json'
# the GameObject an enemy prefab keeps its skills under (the older prefabs' has no s)
ENEMY_SKILL_ROOTS = ('Skills', 'Skill')
PROJ_KEYS = ('_projectileKey', '_duoProjectileKey', '_subProjectileKey', '_childProjectileKey')


def proj_keys(o, out):
    """Every projectile key an ability tree names (its own, extra, duo, sub)."""
    if isinstance(o, dict):
        for k, v in o.items():
            if k in PROJ_KEYS and isinstance(v, str) and v:
                if v not in out:
                    out.append(v)
            elif k == '_extraProjectileKeys' and isinstance(v, list):
                for x in v:
                    if isinstance(x, str) and x and x not in out:
                        out.append(x)
            else:
                proj_keys(v, out)
    elif isinstance(o, list):
        for v in o:
            proj_keys(v, out)
    return out


class Projectiles:
    """[uc]projectiles.ab: key → the projectile keys it spawns (recursively)."""
    def __init__(self, client):
        self.sub = {}
        for rel in ('battle/prefabs/[uc]projectiles.ab',):
            for f in bundle_copies(client, rel):
                seen = set()
                for gp, d, _ in load_tree(str(f))[0]:
                    root = gp.split('/')[0]
                    if root in self.sub and root not in seen:
                        continue
                    seen.add(root)
                    proj_keys(d, self.sub.setdefault(root, []))

    def closure(self, keys):
        out, todo = [], list(keys)
        while todo:
            k = todo.pop(0)
            if k in out:
                continue
            out.append(k)
            todo += [x for x in self.sub.get(k, []) if x != k]
        return out


# (2026-11-01) ability classes whose fields do not tell them apart, by MonoScript PathID (the same ids in the EN and CN
# clients): AbilityFirstSucceedGroup casts the first child that is ready and casts (CastToTarget, in `_abilities` order;
# DoSetData gives child i the signal '{parent}.{i + 1}'); ExtraAbilities is a behaviour of its ability, not a group — its
# `_abilities` are extras, the ability still sounds as itself (실버애쉬 더 레인프로스트 S3 Attack)
FIRST_SUCCEED_GROUP = 9054077595100407899   # Torappu.Battle.Abilities.AbilityFirstSucceedGroup
EXTRA_ABILITIES = 5605707488871161295       # Torappu.Battle.Abilities.ExtraAbilities
GROUP_FIELDS = ('_selectMethod', '_mainAbility', '_abilityConfigs')
unclassified = set()

# (2026-12-02, docs/rules/audio.md 「공격 소리 신호」 「원거리 능력의 HIT도 쏠 때다」) Where an ability's ON_ABILITY_HIT sounds, by
# its class — the official client sounds it in AbilityStandard.OnCastOnTarget only, at the cast (the spell), once per cast
# target. 'shot': a RangedAttack / RangedHeal class calls it and then creates its projectile, so the HIT sounds as it
# shoots, never on the projectile's landing (Projectile.OnHitTarget sounds the projectile's own signals) nor on a splash
# target. 'shot1': a MultiRangedAttack with `_castToFirstRoundTargetLocationsAtProjectileBirth` fires its later spells at the
# first one's spots with no cast target — only its first spell sounds the HIT. 'none': the class never calls it (a cast on
# tiles or projectiles, AroundTargetRangedAttack's ring, Whitw2Skill3FunnelRangedAttack). Every other class here sounds it
# at its judgement moment, as its damage / effect lands (recorded as nothing). An ability component of a class in none of
# these stops the run: read the class first (its OnCastOnTarget / DoCastOnTargets) and add it.
HIT_SHOT = frozenset({
    'RangedAttack', 'MultiRangedAttack', 'MultiRangedAttackWithResetSpellCnt', 'RangedAttackWithExtraActions',
    'RangedAttackWithConditionalActions', 'BurstRangedAttack', 'RangedAttackWithDoubleConfirm', 'ChargeRangedAttack',
    'ExChargeRangedAttack', 'MergeableChargeRangeAttack', 'MultiChargeRangedAttack', 'DuoRangedAttack', 'FunnelNormalAttack',
    'MultiFunnelNormalAttack', 'FunnelRemoteAttack', 'MultiFunnelRemoteAttack', 'MultiFunnelsNormalAttack',
    'RangedHeal', 'ContinuouslyRangedHeal'})
HIT_NONE = frozenset({
    'AroundTargetRangedAttack', 'Whitw2Skill3FunnelRangedAttack', 'CastOnTileAbility', 'ProjectileToTileAbility',
    'MultiProjectileToTileAbility', 'ProjectileToTileWithExtraActionsAbility', 'AttachListenerToTileAbility',
    'Sbell2AttachListenerToTileAbility', 'SpawnTokenOnTileAbility', 'SpawnTokenOnTileByIDAbility', 'EbnhlzS2SpawnTokenAbility',
    'WangVisualStoneCtrlAbility', 'WangVisualStoneMarkAbility', 'CastOnProjectileAbility', 'EliminateProjectileAbility'})
HIT_STRIKE = frozenset({
    'MeleeAttack', 'AphrisMeleeAttack', 'MultiMeleeAttack', 'ChannelingMeleeAttack', 'MeleeAttackWithSplashDmg', 'MultiMeleeAttackWithSplashDmg',
    'Heal', 'MultiMeleeHeal', 'AbilityChargeableGroup', 'AbilityExChargeGroup', 'AbilityFirstSucceedGroup',
    'AbilityParallelGroup', 'AbilityRandomGroup', 'AbilitySelectableGroup', 'AbilitySequenceGroup', 'BurstAttackGroup',
    'ToggleablePassiveAbilityGroup', 'ActiveAbilityWrapper', 'ActiveBuffAbility', 'ActiveOneOfBuffAbility',
    'Angel2CharacterMenuRelativeAbility', 'AnimatedActionToOwnerAbility', 'AnimatedActionToTargetAbility', 'AuraAbility',
    'AuraAbilityRealCheck', 'AuraWithHostAsSourceAbility', 'BldskTalent_1', 'BoomberangTrait', 'BrownbTalent_1',
    'BslimeTalent_1', 'CammouTrait', 'CharacterSharedTileAuraAbility', 'DummyRangeAbility', 'DurbusAbility', 'EmptyAbility',
    'EmptyActiveAbility', 'EmptyAnimatedAbility', 'EnemyTraceTargetByPriorityAbility', 'GlobalAuraAbility',
    'GloballUniqueBuffAbility', 'InstantActionToOwnerAbility', 'ListenAmmoConsumeAbility', 'LockTargetAbility',
    'MultiFunnelExtraActiveCntAbility', 'MultiFunnelTrait', 'PassiveAttachmentAbility', 'PassiveBuffAbility',
    'PassiveOneOfBuffAbility', 'ProjectileAuraAbility', 'RandomAuraAbility', 'ReloadAnimatedAbility', 'StealAttributeAbility',
    'ToggleablePassiveBuffAbility', 'ToggleablePassiveWrapperAbility', 'TriggerWhenTakenDamageAbility', 'UlpiaS3Ability'})
# '?': a class whose HIT moment is not read (only the CN client has it, whose code is not readable; the last four are enemy
# skills' without a HIT bank, 2026-12-25): recorded as '?', and tools/assets/skill-mode-sfx.mjs stops when such an ability
# has a HIT bank
HIT_UNREAD = frozenset({'TargetCenteredAreaMeleeAttack', 'NoTargetRangedAttack', 'LrwzrdRangedAttack',
                        'RangedAttackWithProjectilesRotatingAround', 'AnimatedAbilityWrapper'})
# a field every ability component serialises (Ability) and no other component of a unit's prefab does
ABILITY_FIELD = '_forceAsDmgOrHealAbility'


def hit_kind(cls, d, where):
    """'shot' | 'shot1' | 'none' | '?' | None (at the judgement moment) of an ability component of class `cls` (see above);
    None for a component that is no ability. Stops on an ability class none of the tables know."""
    if not isinstance(d, dict) or ABILITY_FIELD not in d:
        return None
    if cls in HIT_SHOT:
        return 'shot1' if d.get('_castToFirstRoundTargetLocationsAtProjectileBirth') == 1 else 'shot'
    if cls in HIT_NONE:
        return 'none'
    if cls in HIT_STRIKE:
        return None
    if cls in HIT_UNREAD:
        return '?'
    sys.exit(f'{where}: ability class {cls or "?"} is in none of HIT_SHOT / HIT_NONE / HIT_STRIKE — read where its '
             'ON_ABILITY_HIT sounds (its OnCastOnTarget / DoCastOnTargets) and add it')


class Classes:
    """An ability component's class name, from the MonoScript its `m_Script` points at (link_sheet.Scripts, the client's
    CAB index: .cache/fx-cab-index.json, -cn for the CN client)."""
    def __init__(self, client):
        from client_path import client_data_cn
        from link_sheet import Scripts
        cn = client_data_cn()
        cn = bool(cn) and Path(client).resolve() == Path(cn).resolve()
        self.scripts = Scripts(client, str(ROOT / ('.cache/fx-cab-index-cn.json' if cn else '.cache/fx-cab-index.json')))
        self.read = set()

    def of(self, f):
        """The class function of bundle `f`'s components: d → class name."""
        def klass(d):
            pid = (d.get('m_Script') or {}).get('m_PathID')
            if pid not in self.scripts.names and str(f) not in self.read:
                self.read.add(str(f))
                self.scripts.of(f)   # loads the MonoScript bundle this one points at
            return self.scripts.names.get(pid)
        return klass


def ability_info(tree, by_pid, gp, d, klass=None, mb=None):
    """The signal facts of a Body/Attack | Body/Combat ability (see the header). `klass` (d → class name) and `mb` (path id →
    component) add where its HIT sounds (`hit`, hit_kind) and its children's (`kidHit`, in `names` order)."""
    info = {}
    script = (d.get('m_Script') or {}).get('m_PathID')
    if klass is not None:
        h = hit_kind(klass(d), d, gp)
        if h:
            info['hit'] = h
    if script == EXTRA_ABILITIES:
        return info
    if (isinstance(d.get('_abilities'), list) and d['_abilities'] and script != FIRST_SUCCEED_GROUP
            and not any(k in d for k in GROUP_FIELDS) and script not in unclassified):
        unclassified.add(script)
        print(f'unclassified ability group: MonoScript {script} at {gp} (its children sound as one ability)', file=sys.stderr)
    kids = [by_pid.get(r.get('m_PathID')) for r in d.get('_abilities') or [] if isinstance(r, dict)]
    if kids:
        info['names'] = [p.split('/')[-1] if p else '?' for p in kids]
    if '_selectMethod' in d and isinstance(d.get('_abilities'), list):
        info['g'] = 'loop' if d.get('_selectMethod') == 1 else 'rand'
        info['n'] = len(d['_abilities'])
        for k, f in (('_diffFromLastOneIfNotFirst', 'diff'), ('_selectAllAtLeastOnce', 'once'), ('_isConfigurableProb', 'prob')):
            if d.get(k) == 1:
                info[f] = 1
    elif '_mainAbility' in d and isinstance(d.get('_abilities'), list):
        info['g'] = 'all'
        info['n'] = len(d['_abilities'])
    elif script == FIRST_SUCCEED_GROUP and isinstance(d.get('_abilities'), list):
        info['g'] = 'first'
        info['n'] = len(d['_abilities'])
    elif isinstance(d.get('_abilityConfigs'), list) and d['_abilityConfigs']:
        # a conditional group: the first child whose trigger passes casts (blocked / melee / ranged, reload …); child i
        # signals '{parent}.{i + 1}' like a random group's — `names` = the children's GameObject names, in order
        names = []
        for c in d['_abilityConfigs']:
            ref = c.get('_ability') if isinstance(c, dict) else None
            p = by_pid.get(ref.get('m_PathID')) if isinstance(ref, dict) else None
            names.append(p.split('/')[-1] if p else '?')
        info['g'] = 'cond'
        info['n'] = len(names)
        info['names'] = names
        if d.get('_selectAbilitySequentially') == 1:
            info['seq'] = 1
    if d.get('_addSpellCntToAllSignalId') == 1:
        info['spell'] = 'all'
    elif d.get('_addSpellCntToLastSignalId') == 1:
        info['spell'] = 'last'
    if d.get('_addSpellCntToAllHitSignalId') == 1:
        info['hitSpell'] = 1
    if isinstance(d.get('_additionalTimes'), int) and d['_additionalTimes'] > 0:
        info['times'] = d['_additionalTimes']
    if klass is not None and mb is not None:
        refs = d.get('_abilities') if isinstance(d.get('_abilities'), list) and d['_abilities'] else [
            c.get('_ability') if isinstance(c, dict) else None for c in d.get('_abilityConfigs') or []]
        kh = []
        for r in refs:
            k = mb.get(r.get('m_PathID')) if isinstance(r, dict) else None
            kh.append(hit_kind(klass(k), k, by_pid.get(r.get('m_PathID'), gp)) if k is not None else None)
        if any(kh):
            info['kidHit'] = kh
    return info


def skill_sig(out, name, d):
    """(2026-11-28) An enemy skill's signal form, from its EnemySkill component (the one with `_addEnemyIdToSignalId`):
    EnemySkill.AssignData gives its ability the signal `'{enemy id}.{name}'` when the flag is set, else the bare GameObject
    name — “自在”'s CrossAttackMarkReborn (unflagged) sounds battle.ON_ABILITY_START.CrossAttackMarkReborn.1."""
    if '_addEnemyIdToSignalId' not in d:
        return
    v = 1 if d.get('_addEnemyIdToSignalId') == 1 else 0
    sig = out.setdefault('skillSig', {})
    if name in sig and sig[name] != v:
        print(f'skillSig {name}: modes disagree ({sig[name]} / {v}), kept {sig[name]}', file=sys.stderr)
        return
    sig[name] = v


def skill_kids(out, name, d, script=None):
    """(2026-11-28) An enemy skill whose root is an ability group (AbilityParallelGroup / random / first-succeed /
    conditional): its children's count. Their signals are `'{signal}.{i + 1}'` (AbilityParallelGroup.DoSetData and the
    others'), so only such a skill owns the `.<n>` banks of a bare name — 锋盔骑士团学徒's AtkDesWeaken (one
    AnimatedActionToTargetAbility) is not the owner of battle.ON_ABILITY_HIT.AtkDesWeaken.1 / .2."""
    if script == EXTRA_ABILITIES:
        return
    kids = d.get('_abilities') if isinstance(d.get('_abilities'), list) else d.get('_abilityConfigs')
    if isinstance(kids, list) and kids:
        out.setdefault('skillKids', {})[name] = len(kids)


def skill_hit(out, name, d, gp, klass=None, mb=None, by_pid=None):
    """(2026-12-25) Where an enemy skill's ON_ABILITY_HIT sounds (hit_kind, as the attack abilities'): `skillHit[name]` of its
    root ability, `skillKidHit[name]` per child of an ability group — W's C4 is a RangedAttack, so its HIT (the charge's
    countdown) sounds as the charge leaves and only its projectile's REACH as it blows."""
    if klass is None:
        return
    h = hit_kind(klass(d), d, gp)
    if h:
        out.setdefault('skillHit', {})[name] = h
    if name not in out.get('skillKids', {}) or ABILITY_FIELD not in d:
        return
    kids = d.get('_abilities') if isinstance(d.get('_abilities'), list) else d.get('_abilityConfigs')
    kh = []
    for r in kids:
        pid = ((r.get('_ability') if isinstance(r.get('_ability'), dict) else r) or {}).get('m_PathID')
        k = (mb or {}).get(pid)
        kh.append(hit_kind(klass(k), k, (by_pid or {}).get(pid, gp)) if k is not None else None)
    if any(kh):
        out.setdefault('skillKidHit', {})[name] = kh


def unit_audio(tree, prefab_root='', klass=None):
    """The unit's entry (see the header) from one prefab tree, or None without `_modes`. `klass`: d → class name (Classes.of),
    for where each attack ability's HIT sounds."""
    by_pid = {pid: gp for gp, _, pid in tree}
    mb = {pid: d for _, d, pid in tree}
    root = next((d for gp, d, _ in tree if isinstance(d.get('_modes'), list) and d['_modes']
                 and (not prefab_root or gp == prefab_root)), None)
    if root is None:
        return None
    mode_paths = [by_pid.get(r.get('m_PathID')) or '' for r in root['_modes']]
    n = len(mode_paths)
    out = {'modes': [p.split('/')[-1] if p else '?' for p in mode_paths], 'sig': [[0, 0] for _ in range(n)],
           'ab': [{} for _ in range(n)], 'proj': [[] for _ in range(n)], 'talentProj': []}
    if klass is not None:
        out['hitRead'] = 1
    if '_useIdForAudioSignalMask' in root:   # a Character's (operator / summon) — the enemies' entries drop it below
        out['idSig'] = int(root['_useIdForAudioSignalMask'] or 0)
    body = [{} for _ in range(n)]   # per mode: Body/<name> → its signal facts
    for gp, d, _ in tree:
        if prefab_root and not (gp == prefab_root or gp.startswith(prefab_root + '/')):
            continue
        i = next((k for k, mp in enumerate(mode_paths) if mp and (gp == mp or gp.startswith(mp + '/'))), None)
        if i is None:
            if gp.count('/') >= 1:
                proj_keys(d, out['talentProj'])
            parts = gp.split('/')
            if len(parts) >= 3 and parts[1] in ENEMY_SKILL_ROOTS:   # an enemy's skill ability (its signal suffix = the GameObject name)
                proj_keys(d, out.setdefault('skills', {}).setdefault(parts[2], []))
                if len(parts) == 3:
                    skill_sig(out, parts[2], d)
                    skill_kids(out, parts[2], d, (d.get('m_Script') or {}).get('m_PathID'))
                    skill_hit(out, parts[2], d, gp, klass, mb, by_pid)
            continue
        if gp == mode_paths[i] and '_addIndexToSignalId' in d:
            out['sig'][i] = [1 if d.get('_addIndexToSignalId') == 1 else 0, 1 if d.get('_includeIndexZero') == 1 else 0]
        rel = gp[len(mode_paths[i]) + 1:].split('/')
        if len(rel) == 2 and rel[0] == 'Body':
            body[i].setdefault(rel[1], {}).update(ability_info(tree, by_pid, gp, d, klass, mb))
        # a mode's own enemy skill (炎佑 Modes/2/Body/Skills/Skill_2, 萨卡兹哨兵 Mode/Normal/Skill/Awake): signalled by its name
        # like a root one
        own = rel[1:] if rel[0] == 'Body' else rel
        if len(own) >= 2 and own[0] in ENEMY_SKILL_ROOTS:
            proj_keys(d, out.setdefault('skills', {}).setdefault(own[1], []))
            if len(own) == 2:
                skill_sig(out, own[1], d)
                skill_kids(out, own[1], d, (d.get('m_Script') or {}).get('m_PathID'))
                skill_hit(out, own[1], d, gp, klass, mb, by_pid)
        proj_keys(d, out['proj'][i])
    # the attack abilities: Body/Attack → `attack`, Body/Combat → `combat` (their signal suffix); a mode with neither signals
    # its one Body ability as `attack` (荒芜拉普兰德's M0FunnelsNormalAttack → attack.0)
    go_of = [{} for _ in range(n)]
    for i in range(n):
        for name, info in sorted(body[i].items()):
            if name.lower() in ('attack', 'combat'):
                out['ab'][i][name.lower()] = info
                go_of[i][name] = name.lower()
        if not out['ab'][i] and body[i]:
            name = sorted(body[i])[0]
            out['ab'][i]['attack'] = dict(body[i][name], go=name)
            go_of[i][name] = 'attack'
    # each attack ability's own projectiles (`proj`: its own GameObject's keys), and a group's per child (`kidProj`, in `names`
    # order, the child's whole subtree); sub-abilities of a plain ability (its drones) are not its shots
    for gp, d, _ in tree:
        i = next((k for k, mp in enumerate(mode_paths) if mp and gp.startswith(mp + '/')), None)
        if i is None:
            continue
        rel = gp[len(mode_paths[i]) + 1:].split('/')
        if len(rel) < 2 or rel[0] != 'Body' or rel[1] not in go_of[i]:
            continue
        info = out['ab'][i][go_of[i][rel[1]]]
        names = info.get('names') or []
        if len(rel) == 2:
            proj_keys(d, info.setdefault('proj', []))
        elif rel[2] in names:
            kp = info.setdefault('kidProj', [[] for _ in names])
            proj_keys(d, kp[names.index(rel[2])])
    for m in out['ab']:
        for info in m.values():
            if not info.get('proj'):
                info.pop('proj', None)
            if 'kidProj' in info and not any(info['kidProj']):
                info.pop('kidProj')
    return out


def close_ab(e, projectiles):
    for m in e['ab']:
        for info in m.values():
            if info.get('proj'):
                info['proj'] = projectiles.closure(info['proj'])
            if info.get('kidProj'):
                info['kidProj'] = [projectiles.closure(x) for x in info['kidProj']]


def data_tokens():
    """{ tokenId: its record } of every summon the game data names: data/tokens.json and the `tokens` of data/backups.json
    (the 自选 picks' summons: 네크라스's 해골, 모피어스's 卡尔顿), then the same two of every data/seasons/<id>/ (2026-12-02:
    the full run read data/tokens.json only, and a summon outside it kept no entry or an old one). The first record with a
    `skill` wins (its skill prefab's projectiles, `skillProj`)."""
    def of(path):
        j = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
        return (j.get('tokens') or {}) if path.name == 'backups.json' else j.get('tokens', j)
    files = [ROOT / 'data/tokens.json', ROOT / 'data/backups.json']
    for d in sorted(p for p in (ROOT / 'data/seasons').glob('*') if p.is_dir()):
        files += [d / 'tokens.json', d / 'backups.json']
    out = {}
    for f in files:
        for tid, t in (of(f) or {}).items():
            if not tid.startswith('token_'):
                continue
            if tid not in out or (not (out[tid] or {}).get('skill') and (t or {}).get('skill')):
                out[tid] = t
    return out


def main():
    from link_sheet import clip_signals
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--client', action='append', default=None,
                    help='an Arknights_Data folder (repeatable; default: the EN client, then the CN one)')
    ap.add_argument('--id', action='append', default=[])
    a = ap.parse_args()
    cls = clients(a.client)
    ctx = {}
    failed = []   # the units and packs that could not be read or found

    def of(client):
        """(projectiles, classes, skill prefab → its projectile keys) of a client, read once ([uc]skills.ab, ~1 min)."""
        if client not in ctx:
            sk_proj = {}
            for gp, d, _ in skills_tree(client):
                proj_keys(d, sk_proj.setdefault(gp.split('/')[0], []))
                if d.get('_overrideAudioSignalId') == 1:   # AppearSkill (2026-12-08: 槐琥 S1, 弑君者 S2 / S3 in EN 1014)
                    id_skill.add(gp.split('/')[0])
            ctx[client] = (Projectiles(client), Classes(client), sk_proj)
        return ctx[client]
    id_skill = set()   # the skill prefabs that key their unit's own-id signals by the skill id (`idSkill`)

    def skill_ids(e, pids):
        """`idSkill` of an entry: the indices of `pids` (its skill prefabs, `skillProj` order) in id_skill."""
        hit = [i for i, pid in enumerate(pids) if pid in id_skill]
        if hit:
            e['idSkill'] = hit
    prefabs = char_skill_prefabs()
    out = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
    out.pop('$comment', None)
    tokens = data_tokens()
    ids = a.id or (pool_char_ids() + sorted(tokens))
    chars = [i for i in ids if i.startswith('char_')]
    toks = [i for i in ids if i.startswith('token_')]
    for cid in chars:
        client, f = next(((c, f) for c in cls for f in [bundle(c, f'charpack/{cid}.ab')] if f), (None, None))
        if not f:
            print(f'no charpack: {cid}', file=sys.stderr)
            failed.append(cid)
            continue
        projectiles, classes, sk_proj = of(client)
        try:
            e = unit_audio(load_tree(str(f))[0], '', classes.of(f))
        except Exception as err:  # keep the old entry
            print(f'FAIL {cid}: {err}', file=sys.stderr)
            failed.append(cid)
            continue
        if not e:
            continue
        if client != cls[0]:
            print(f'{cid}: from {client}', file=sys.stderr)
        mode_keys = {k for lst in e['proj'] for k in lst}
        e['proj'] = [projectiles.closure(lst) for lst in e['proj']]
        close_ab(e, projectiles)
        e['skillProj'] = [[k for k in projectiles.closure(sk_proj.get(pid) or []) if k not in mode_keys] for pid in (prefabs.get(cid) or [])]
        skill_ids(e, prefabs.get(cid) or [])
        art = bundle(client, f'chararts/{cid}.ab')
        clips = dict(clip_signals(art, classes.scripts)) if art else {}
        if clips:
            e['clipSig'] = clips
        e['talentProj'] = [k for k in projectiles.closure(e['talentProj']) if k not in mode_keys]
        out[cid] = e
    if toks:
        want = set(toks)
        for client in cls:
            read = set()   # this client's summons; one an earlier client had is not read again
            for base in (Path(client) / 'PersistentData/Bundles', Path(client) / 'StreamingAssets/AB/Windows'):
                for f in [str(f) for _n, f in bundle_glob(client, 'pkgrps/btl_pfb_tokens_*.ab', copies=True) if f.is_relative_to(base)]:
                    try:
                        tree = load_tree(f)[0]
                    except Exception as err:
                        print(f'FAIL {f}: {err}', file=sys.stderr)
                        failed.append(f)
                        continue
                    roots = {gp.split('/')[0] for gp, _, _ in tree} & want
                    for tid in sorted(roots):
                        if tid in out and out[tid].get('_from') == 'persistent':
                            continue
                        projectiles, classes, sk_proj = of(client)
                        e = unit_audio([x for x in tree if x[0] == tid or x[0].startswith(tid + '/')], tid, classes.of(f))
                        if not e:
                            continue
                        if client != cls[0]:
                            print(f'{tid}: from {client}', file=sys.stderr)
                        sk = (tokens.get(tid) or {}).get('skill') or {}
                        sid = sk.get('skillId') if isinstance(sk, dict) else None
                        mode_keys = {k for lst in e['proj'] for k in lst}
                        e['proj'] = [projectiles.closure(lst) for lst in e['proj']]
                        close_ab(e, projectiles)
                        e['skillProj'] = [[k for k in projectiles.closure(sk_proj.get(sid) or []) if k not in mode_keys]] if sid else []
                        skill_ids(e, [sid] if sid else [])
                        e['talentProj'] = [k for k in projectiles.closure(e['talentProj']) if k not in mode_keys]
                        if 'PersistentData' in str(base):
                            e['_from'] = 'persistent'
                        out[tid] = e
                        read.add(tid)
            want -= read
    # enemies: battle/enm_pfb_*.ab (PersistentData first), root = the enemy id, else its base id (`_2` variants); those of
    # data/enemies.json and every season's data/seasons/<id>/enemies.json, each from the first client that has its prefab
    def of_json(path):
        j = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
        return j.get('enemies', j)
    enemies = dict(of_json(ROOT / 'data/enemies.json'))
    for p in sorted((ROOT / 'data/seasons').glob('*/enemies.json')):
        enemies.update(of_json(p))
    for k, v in kit_only(ROOT)['enemies'].items():   # the enemies only a kit keeps (data/kit-only.json)
        enemies.setdefault(k, v)
    eids = [i for i in ids if i.startswith('enemy_')] if a.id else sorted(enemies)
    for client in cls:
        if not eids:
            break
        roots, files = {}, {}
        projectiles, classes, _sk = of(client)
        for base in (Path(client) / 'StreamingAssets/AB/Windows', Path(client) / 'PersistentData/Bundles'):
            for f in [str(f) for _n, f in bundle_glob(client, 'battle/enm_pfb*.ab', copies=True) if f.is_relative_to(base)]:
                try:
                    tree = load_tree(f)[0]
                except Exception as err:
                    print(f'FAIL {f}: {err}', file=sys.stderr)
                    failed.append(f)
                    continue
                per = {}
                for x in tree:
                    per.setdefault(x[0].split('/')[0], []).append(x)
                roots.update(per)   # PersistentData last: the newer copy wins
                files.update({r: f for r in per})
        left = []
        for eid in eids:
            m = re.match(r'^(enemy_\d+_[a-z0-9]+?)_\d+$', eid)
            rid = eid if eid in roots else (m.group(1) if m and m.group(1) in roots else None)
            if not rid:
                left.append(eid)
                continue
            try:
                e = unit_audio(roots[rid], rid, classes.of(files[rid]))
            except Exception as err:
                print(f'FAIL {eid}: {err}', file=sys.stderr)
                failed.append(eid)
                continue
            if not e:
                continue
            if client != cls[0]:
                print(f'{eid}: from {client}', file=sys.stderr)
            e['proj'] = [projectiles.closure(lst) for lst in e['proj']]
            close_ab(e, projectiles)
            e['skills'] = {k: projectiles.closure(v) for k, v in (e.get('skills') or {}).items()}
            e.pop('talentProj', None)
            if rid != eid:
                e['prefab'] = rid
            out[eid] = e
        eids = left
    if eids:
        print(f'no prefab: {", ".join(eids)}', file=sys.stderr)
        failed.extend(eids)
    for k, e in out.items():
        e.pop('_from', None)
        if not k.startswith('enemy_'):
            e.pop('skills', None)
            e.pop('skillSig', None)
            e.pop('skillKids', None)
            e.pop('skillHit', None)
            e.pop('skillKidHit', None)
        else:
            e.pop('idSig', None)
    doc = {'$comment': 'Sound signal facts of the operators and summons (mode signal flags, attack ability groups, the '
                       'projectiles of each mode / skill / talent). Written by tools/local-extract/char_audio.py from the '
                       'local client; read by tools/assets/plan.mjs (skill-mode-sfx.mjs). docs/rules/audio.md 「공격 소리 신호」.'}
    doc.update({k: out[k] for k in sorted(out)})
    lines = [f' {json.dumps(k)}: {json.dumps(v, ensure_ascii=False, separators=(",", ":"))}' for k, v in doc.items()]
    OUT.write_text('{\n' + ',\n'.join(lines) + '\n}\n', encoding='utf-8')
    print(f'{len(out)} unit(s) → {OUT.relative_to(ROOT)}')
    return failed_exit(failed)


if __name__ == '__main__':
    sys.exit(main())
