#!/usr/bin/env python3
"""Normal-attack timing fields of the operators' and enemies' attack abilities, from the local client.

The client times a normal attack from its attack ability (`AbstractAnimatedAbility` → `EasyToStartAbility`, the
MonoBehaviour on `<id>/Modes/<mode>/Body/Attack` or `…/Combat`): its clip `_animKey` is played at the speed that fits the
attack time — scale = clamp(attack time / clip length, 0.1, `_maxAnimScale`) (−1 = no upper bound), speed = 1 / scale,
the swing lasts scale × clip (the client's `AbstractAnimatedAbility.UpdatePlaybackSpeed`) —, the damage lands on the
clip's OnAttack event when `_waitForAttackEvent` is 1 (else `_preDelay` × scale after the swing starts), and
`_selectTargetTiming` says whether the targets are taken again at the strike (docs/rules/sim.md 「일반 공격 타이밍」),
and the ability's facing flags say where the unit turns as the swing starts (`AbstractAnimatedAbility.DealWithFaceDirection`,
the first flag set wins: `_faceToTarget` → `face` 1 its main target, `_faceToDefault` 2 its deploy direction,
`_faceToFront` 3 front, `_faceToFirstCastTarget` 4 its first cast target; 0 none: it keeps its facing — docs/rules/render.md
「공격 방향」).
The sim (server/sim/ai.js) and the renderer need those per operator mode and per enemy; the clip lengths and OnAttack
frames themselves come from the Spine skeletons (data/assets.json). This script writes
tools/assets/local-attack-timing.json, which tools/build-data.mjs folds into data/chess.json / data/backups.json
(`attackAnim`) and data/enemies.json (`attackAnim.max` …):

  { "ops": { "char_4100_caper": { "modes": ["Default", "S2", "S2[Down]"],
                                  "attack": [ { "anim": "Attack", "max": 1, "pre": 0, "wait": 1, "sel": 0, "dead": 0,
                                                "time": 0, "face": 1, "det": 0 }, … ] } },   (+ "begin", "esc": a ThreePart attack; "combat": the mode's separate Combat ability)
    "enemies": { "enemy_1001_bigbo": { "combat": { … }, "attack": { … } },
                 "enemy_2025_syufo": { "attack": { … }, "mode0": "Fly", "modes": { "Normal": { "combat": { … } } } } },
    "tokens": { "token_10015_dusk_drgn": { "modes": ["Default"], "attack": [ { … } ] } } }

`attack[i]` = the attack ability of mode i (null when the mode has none), its clip renamed by the mode's
`_replaceAnimPairs` (`mix` / `mixEnd`: the default skin's `_mixSettings` clip from the mode's Idle clip into it / back, which a
swing from rest plays first — main(), from `.cache/anim-keys.json`); a summon's the same, from its prefab in pkgrps/btl_pfb_tokens_*.ab (data/tokens.json and the summons of
data/backups.json); an enemy's `combat` / `attack` = the abilities of
its first mode used while blocked / unblocked — the abilities its UnitMode's `_combat` / `_attack` point at (either may be
missing; `combat` null: no blocked swing of its own; `empty` 1: an EmptyAnimatedAbility, a swing that deals nothing) —, `emptyAttack` = the class of that mode's `_attack`
when it plays no clip ('active' / 'passive', '?' unknown: empty_attack); `modes` =the same of each later mode of a prefab
with several (`mode0` = the first one's name). An enemy ability's `anim` is a key: `clip` beside it is the clip the prefab
animator's key table plays for it when that is another name ('' = the table lacks the key: no clip — anim_table). An
ability that is an AbilityRandomGroup has `alts` = its children's clips and `pick`, how each cast takes one (random_turns).
`skills` = {skill name: its cast (enemy_skills)}, a record's `modeClips` = the clip another mode's hooker makes it play
(hooked_skill).
`die` (any row, only when the prefab's root unit has `_useSpecificDeadAnim`) = {mode name: the clip its 「Die」 key plays in
that mode} and `dieSpeed` its key-table speed when not 1: the unit is recycled that clip's length after its death, not 1 s
(dead_keys; tools/build-data.mjs recycleDelay). An enemy's `roles` = {idle, move, die}: the clips its first mode's Idle /
Move / Die keys play (base_roles; the view's model roles, tools/assets/spine.mjs loadEnemyAttackClips); `moveScale` =
how its walk clip follows its move speed when not the common way ({keep: 1} | {bySpeed: 1, range?: [lo, hi]}: move_scale);
`height` = its root unit's `_height` when not 0 (root_height: the tiles its body is drawn above the ground), `spineLike` 1
when its root unit has `_useSpineLikeHeightUpdate` (spine_like: that height is drawn along its model's plane), `showHp` /
`hideHp` 1 when it has `_alwaysShowHp` / `_alwaysHideHp` (enemy_bars: its HP bar at full HP / never). A summon's
`noModel` 1 = its prefab draws no skeleton (no_model); `hideHp` / `hideSp` 1 = its prefab never shows its HP / SP bar,
`showHp` 1 = its HP bar shows at full HP too, `modeHide` a mode's own setting of the two hides (token_bars); `born` = the
clip its 「Born」 key plays, '' for none (born_clip). `realBorn` 1 (an operator's or a summon's) = its born state lasts its
Born clip, not 1 s (real_born; the view's clip speed: tools/assets/spine.mjs overlayRealBorn).
An operator's `animSpeed` = {key: {clip, speed}} of its default skin's key-table rows whose playback speed is not 1
(anim_keys.py `skin.speed`, as an enemy's `animSpeed` from its prefab animator: anim_speeds).

Usage (from the repo root; --client = an Arknights_Data folder, repeatable: the first client that has an operator's pack
or an enemy decides it — by default the EN client, then the CN one for what the EN one lacks (client_path.py); an
operator or enemy neither client has keeps the row of the earlier run):
  .venv-extract/bin/python tools/local-extract/attack_timing.py [--client <EN …/Arknights_Data>] [--client <CN …/Arknights_Data>] [--id char_…]…
--id reads only those operators (no enemies): every other row stays as the earlier run wrote it. --season-new reads only
the enemies a season's data/seasons/<id>/enemies.json adds (the CN client's for those EN lacks), the other rows as they were.
Everything read is (c) Hypergryph; only these numbers are kept.
"""
import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from char_modes import load_tree, pool_char_ids  # noqa: E402
from char_points import token_files  # noqa: E402
from client_path import skin_keys, skin_mixes, skin_speeds  # noqa: E402
from client_path import bundle, bundle_files, clients, earlier, enemy_keys, kept, kept_all  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'tools/assets/local-attack-timing.json'

# MonoBehaviour field → output key
FIELDS = {
    '_animKey': 'anim', '_maxAnimScale': 'max', '_preDelay': 'pre', '_waitForAttackEvent': 'wait',
    '_selectTargetTiming': 'sel', '_interuptIfTargetDead': 'dead', '_timeMode': 'time',
    # 1: a mode switch that detaches the ability cuts its swing (`Ability.DoDetach`); 0: the swing plays out
    '_interruptAbilityOnDetach': 'det',
}
# abilities that are no normal attack (talents, skill-triggered and general abilities; op_projectiles.py)
NOT_ATTACK = re.compile(r'(^|/)(GeneralAbilities|Talents|Trigger|Skills|CommonAbilities)(/|$)')
# the facing flags in the order DealWithFaceDirection tests them → `face` 1..4 (0: none set)
FACE_FLAGS = ('_faceToTarget', '_faceToDefault', '_faceToFront', '_faceToFirstCastTarget')


def num(v):
    f = float(v)
    return int(f) if f == int(f) else round(f, 4)


def ability(d):
    """The timing fields of an attack ability MonoBehaviour, or None when it is no animated ability."""
    if not isinstance(d, dict) or '_animKey' not in d or '_maxAnimScale' not in d or '_timeMode' not in d:
        return None
    out = {}
    for k, o in FIELDS.items():
        v = d.get(k)
        if k == '_animKey':
            out[o] = v if isinstance(v, str) else ''
        elif isinstance(v, (int, float)):
            out[o] = num(v)
    if any(f in d for f in FACE_FLAGS):
        out['face'] = next((i + 1 for i, f in enumerate(FACE_FLAGS) if d.get(f)), 0)
    # a MultiMeleeAttack / MultiRangedAttack: its spells after the first (`_additionalTimes` → `times`; a blackboard `times`
    # replaces it with times − 1 — Multi*Attack.DoSetData), `_triggerDelta` apart (`delta`, × the swing's scale —
    # Multi*Attack.OnWaitForTriggerDelta waits `m_animScale` × it), or each at the clip's next OnAttack event instead
    # (`_waitAttackEventForAllAttacks` → `allEv` 1: it waits for that event, up to its cast's length)
    if isinstance(d.get('_additionalTimes'), (int, float)) and d['_additionalTimes'] > 0:
        out['times'] = num(d['_additionalTimes'])
        if isinstance(d.get('_triggerDelta'), (int, float)) and d['_triggerDelta'] > 0:
            out['delta'] = num(d['_triggerDelta'])
        if d.get('_waitAttackEventForAllAttacks'):
            out['allEv'] = 1
    # a heal ability (`Heal` and its subclasses) with `_isCont`: its heal node builds every heal flagged IS_CONTINUOUS
    # (`Heal.NewHealNode` → `ApplyHeal` → `Modifier.NewHeal(isCont)`), and `Entity.OnAppliedModifier` sounds no
    # ON_MODIFIER_HEAL for such a heal (docs/rules/audio.md 「선발 소리 뱅크 커버리지」 지속 치료) — 白面鸮, 医疗探机
    if d.get('_isCont'):
        out['cont'] = 1
    # `_allowNoTarget`: a strike that finds none of its cast targets alive goes on without one (`noT` 1 —
    # AbilityStandard.DoOnHasNoTarget; otherwise the ability ends TARGET_DEAD there: docs/rules/sim.md 「일반 공격 타이밍」)
    if d.get('_allowNoTarget'):
        out['noT'] = 1
        # … and fires its projectile at the input position, where its target stood as the cast began (`toPos` 1 —
        # RangedAttack.DoCastOnTargets, `_emitToInputPosWhenTargetIsInvalid`: 「대상 없는 타격의 투사체」 there)
        if d.get('_emitToInputPosWhenTargetIsInvalid'):
            out['toPos'] = 1
    return out


def pick(cands, ptr):
    """The record of the ability a mode's pointer `ptr` (mode_pointers) names among `cands` (under()), or None for one that
    is no animated ability and holds none (EmptyAbility, EmptyActiveAbility, an aura heal). A pointed ability without a clip
    of its own (维什戴尔 S3 `Body/Attack`, a selector over MainAttack / AimEff; 琳琅诗怀雅 S1 `Body/Trigger`, HealAlly before
    Attack) gives way to the abilities below it: the shallowest first, those named Attack / Combat first (年
    `Body/Attack/children/Attack_1`; alternatives such as 维什戴尔 Attack_A/B/C: the first by name stands for all)."""
    if not ptr:
        return None
    rel, pid, _ = ptr
    a = cands.by_pid.get(pid)
    if a is not None and a.get('anim'):
        return a
    sub = [r for r in cands if r.startswith(rel + '/') and cands[r].get('anim')]
    # (`FirstAttack`: only while its buff holds, branch_s_2[first] — the mode's other attacks are the child beside it)
    sub.sort(key=lambda r: (r.count('/'), r.rsplit('/', 1)[-1] == 'FirstAttack', not re.search(r'attack|combat', r.rsplit('/', 1)[-1], re.I), r))
    return cands[sub[0]] if sub else a


def mode_paths(tree):
    """The GameObject paths of the prefab's `_modes` (in order), or None."""
    root = next((d for _, d, _ in tree if isinstance(d.get('_modes'), list) and d['_modes']), None)
    if root is None:
        return None
    by_pid = {pid: gp for gp, _, pid in tree}
    return [by_pid.get(r.get('m_PathID')) or '' for r in root['_modes']]


def link_fields(d, ds):
    """`chan` and `link` of an ability `d` that plays a ThreePartChannelingAnimation among the MonoBehaviours `ds` of its
    GameObject and waits for its projectiles: the clips {begin, loop, end} and { post: `_minPostDelayWhenProjectileInvalid` }.
    Its loop lasts until the attack-finish event (`_waitForAttachFinishEvent`), which the ability sends once none of its
    projectiles is valid (`_waitForProjectileInvalid`, `_fireAttackFinishWhenProjectileInvalid`); the ability then waits for the
    end clip, `post` s at most or what is left of its time (`_waitForAnimEndWhenProjectileInvalid`; RangedAttack.
    OnWaitForPostDelay, docs/rules/sim.md 「투사체를 기다리는 시전」).
    One that waits for them and then only for what is left of its time (no `_waitForAnimEndWhenProjectileInvalid`): `link`
    { bare: 1, proj: its projectile (put_traces turns it into `trace`), keep: 1 = a cast cut short leaves them
    (`_notClearProjectileWhenCastEnd`) } — for the caller to drop when the ability has no clip of its own. {} for any other ability."""
    if d.get('_waitForProjectileInvalid') and d.get('_projectileKey') and not d.get('_waitForAnimEndWhenProjectileInvalid'):
        return {'link': {'bare': 1, 'proj': d['_projectileKey'], **({'keep': 1} if d.get('_notClearProjectileWhenCastEnd') else {})}}
    ch = chan_fields(ds)
    if d.get('_animKey') or not ch or not ch.get('wait') or not all(d.get(f) for f in (
            '_waitForProjectileInvalid', '_fireAttackFinishWhenProjectileInvalid', '_waitForAnimEndWhenProjectileInvalid')):
        return {}
    return {'chan': {k: ch.get(k) or '' for k in ('begin', 'loop', 'end')}, 'link': {'post': num(d.get('_minPostDelayWhenProjectileInvalid') or 0)}}


def put_traces(links, clients_):
    """Turn the `proj` of the bare `links` (link_fields) into `trace` 1 when that projectile hits the target it was aimed at wherever
    it is stopped (`_alwaysHitTraceTargetInTheEnd`: RangedAttack.OnCastEnd → Projectile.Interrupt → _DealHitTraceTarget). Stops
    on a projectile no client has."""
    left = [x for x in links if x.get('proj')]
    if not left:
        return
    import enemy_projectiles as ep
    for client in clients_:
        has = ep.hits_in_the_end(Path(client))
        for x in left:
            if x.get('proj') in has:
                if has[x.pop('proj')]:
                    x['trace'] = 1
        left = [x for x in left if 'proj' in x]
    if left:
        sys.exit('no projectile prefab for ' + ', '.join(sorted({x['proj'] for x in left})))


class Abilities(dict):
    """under(): {path relative to the mode: fields of the first animated ability on that GameObject}; `by_pid` = {PathID: fields}
    of every one (缪尔赛思's 流形 holds its Melee mode's `_attack` and `_combat` on two GameObjects of one name); `random` =
    {PathID: the MonoBehaviour} of the AbilityRandomGroups."""
    def __init__(self):
        super().__init__()
        self.by_pid = {}
        self.random = {}


def random_turns(cands, pid, where):
    """{alts: [animKey, …], pick} of an enemy's AbilityRandomGroup `pid` (the client's `AbilityRandomGroup._GetAbilityInternal`:
    every cast of the group casts one child), {} for any other ability: `pick` 'random' (`_selectMethod` 0), 'other' when it is
    never the child just cast (`_diffFromLastOneIfNotFirst`) — the picks of tools/assets/anim-overrides.mjs putAlts. One record
    stands for all the children, so a child that differs in more than its clip stops the run, and so does another way of choosing
    (docs/rules/render.md 「적 공격 클립은 키 표로」 무작위 저지 공격)."""
    g = cands.random.get(pid)
    if g is None:
        return {}
    kids = [cands.by_pid.get((r or {}).get('m_PathID')) for r in g['_abilities']]
    if g['_selectMethod'] != 0 or g.get('_selectAllAtLeastOnce') or g.get('_isConfigurableProb') or not kids or not all(k and k.get('anim') for k in kids):
        raise SystemExit(f'{where}: an AbilityRandomGroup that is no plain random choice between animated abilities — read how it chooses first')
    if any({**k, 'anim': ''} != {**kids[0], 'anim': ''} for k in kids):
        raise SystemExit(f'{where}: the children of an AbilityRandomGroup differ in more than their clip — one record cannot stand for them')
    return {'alts': [k['anim'] for k in kids], 'pick': 'other' if g.get('_diffFromLastOneIfNotFirst') else 'random'}


def duo_fields(d, tree, where):
    """`duo` of a DuoRangedAttack (`_duoProjectileKey` set) among the MonoBehaviours `tree`: {n: its selector's target count
    (`_maxNum` with `_limitTargetNum`, 0 = no limit), last?: 1, mount: the model point its second projectile leaves from},
    {} for any other ability. Its spell casts on each target, the odd-numbered ones with its second projectile
    (`_duoProjectileKey` from `_duoMountPointType`, Entity.MountPointType as enemy_projectiles.py names it: DuoRangedAttack.
    CreateProjectile on `m_targetCount` odd), and with `_lastTargetDuoAttack` a spell that found one target casts on it once
    more, with that second projectile (DuoRangedAttack.DoCastOnTargets: two shots at once, server/sim/ai.js enemyStrike).
    Stops on what the sim does not read: `_multiProjectilePerTarget` (more shots per target), a second projectile other than
    the first (the sim flies the first's record), a selector it cannot find."""
    if not (isinstance(d.get('_duoProjectileKey'), str) and d['_duoProjectileKey']):
        return {}
    from enemy_projectiles import MOUNTS, enum   # (enemy_projectiles imports this module)
    if (d.get('_multiProjectilePerTarget') or 0) > 0:
        sys.exit(f'{where}: a DuoRangedAttack with _multiProjectilePerTarget {d["_multiProjectilePerTarget"]}: not read (ai.js enemyStrike)')
    if d['_duoProjectileKey'] != d.get('_projectileKey'):
        sys.exit(f'{where}: a DuoRangedAttack whose second projectile {d["_duoProjectileKey"]} is not its first {d.get("_projectileKey")}: '
                 'not read (ai.js enemyStrike flies the first one\'s record)')
    sel = (d.get('_selector') or {}).get('m_PathID')
    sd = next((x for _, x, pid in tree if sel and pid == sel), None)
    if sd is None or '_maxNum' not in sd:
        sys.exit(f'{where}: a DuoRangedAttack whose selector is not found (_selector {sel}): its target count is unknown')
    n = int(sd['_maxNum']) if sd.get('_limitTargetNum') == 1 else 0
    if not isinstance(d.get('_duoMountPointType'), int):
        sys.exit(f'{where}: a DuoRangedAttack without _duoMountPointType: where its second projectile leaves is unknown')
    return {'duo': {'n': n, **({'last': 1} if d.get('_lastTargetDuoAttack') else {}), 'mount': enum(MOUNTS, d['_duoMountPointType'])}}


def under(tree, base, links=False, duo=False):
    """Abilities of the animated abilities below GameObject `base` (`links`: with link_fields; `duo`: with duo_fields)."""
    out, three, turns, recs = Abilities(), {}, {}, []
    for gp, d, pid in tree:
        if not gp.startswith(base + '/'):
            continue
        rel = gp[len(base) + 1:]
        if '_selectMethod' in d and isinstance(d.get('_abilities'), list):
            out.random[pid] = d
        a = ability(d)
        if a is not None:
            a['_esc'] = d.get('_escapeTime')
            if links:
                a.update(link_fields(d, [x for g, x, _ in tree if g == gp]))
            if duo:
                a.update(duo_fields(d, tree, gp))
            out.setdefault(rel, a)
            out.by_pid[pid] = a
            recs.append((rel, a))
        # a ThreePartOneshotAnimation / CycleThreePartAnimation beside it plays the clips and sets their speed
        if isinstance(d.get('_oneshotAnim'), str) and d['_oneshotAnim']:
            three.setdefault(rel, d)
        # an UberAnimationEffectEmitter beside it whose `_sourceAnimKey` is the ability's key plays, on each cast, one
        # `_replaceGroup` entry's `anim` instead (OnCastStart: 赫德雷 S2 Attack → Skill_2_Loop_A / _B)
        rg = d.get('_replaceGroup')
        if isinstance(rg, list) and rg and isinstance(d.get('_sourceAnimKey'), str) and d['_sourceAnimKey']:
            first = next((g.get('anim') for g in rg if isinstance(g, dict) and isinstance(g.get('anim'), str) and g['anim']), None)
            if first:
                turns.setdefault(rel, (d['_sourceAnimKey'], first))
    for rel, a in recs:
        esc = a.pop('_esc', None)
        turn = turns.get(rel)
        if turn and a.get('anim') == turn[0]:
            # the group's first clip stands for all (as the view's anim-keys.mjs reads it)
            a['turn'] = turn[1]
        t = three.get(rel)
        if a.get('link', {}).get('bare') and not a.get('anim') and t is None:
            del a['link']   # (an ability of no clip: a drone's shot, timed by its own rule)
        if t is None or a.get('anim'):
            continue
        # its `_oneshotAnim` is the attack clip; its own `_maxAnimScale` bounds the scale (ThreePartOneshotAnimation.
        # InitAnimation, whose speed UpdatePlaybackSpeed hands the ability); a `_beginAnim` played before the first attack
        # only (`_onlyPlayBeginAnimWhenFirstAttack`) is scaled with it — `begin` + the ability's `_escapeTime` (`esc`: how
        # long the attack state outlasts a lost target, which decides what a first attack is; docs/rules/sim.md
        # 「일반 공격 타이밍」). A begin on every attack and an `_endAnim` are not read: none in the pool has one.
        a['anim'] = t['_oneshotAnim']
        if isinstance(t.get('_maxAnimScale'), (int, float)):
            a['max'] = num(t['_maxAnimScale'])
        if t.get('_onlyPlayBeginAnimWhenFirstAttack') and isinstance(t.get('_beginAnim'), str) and t['_beginAnim']:
            a['begin'] = t['_beginAnim']
            if isinstance(esc, (int, float)) and esc > 0:
                a['esc'] = num(esc)
    return out


def op_entry(path):
    tree, _ = load_tree(path)
    e = modes_entry(tree)
    # (the keys only: main() turns them into the skin's clips, as it does the attack keys)
    dead = dead_keys(tree, mode_paths(tree))
    if e and dead:
        e['die'] = dead
    if e and real_born(tree):
        e['realBorn'] = 1
    return e


def real_born(tree):
    """Whether a unit's born state lasts its Born clip at its own speed, not the common 1 s the clip is played in
    (`_useRealBornTimeFromAnim`: Character.PlayBornAnimationAndEffect)."""
    return any(d.get('_useRealBornTimeFromAnim') for _, d, _ in tree)


def token_entries(files):
    """{token id: its row as op_entry's} of {token id: its bundle}; one bundle holds many summons."""
    out, trees = {}, {}
    for tid, f in files.items():
        if f not in trees:
            trees[f] = load_tree(f)[0]
        sub = [x for x in trees[f] if x[0] == tid or x[0].startswith(tid + '/')]
        e = modes_entry(sub)
        if e:
            e['born'] = born_clip(sub, tid)
            if real_born(sub):
                e['realBorn'] = 1
            e.update(dead_clips(sub, tid, mode_paths(sub)))
            # no skeleton of its own: drawn by its effect alone (no_model; tools/build-data.mjs summonRecord `noModel`)
            if no_model(sub):
                e['noModel'] = 1
            e.update(token_bars(sub, tid))
            out[tid] = e
    return out


def born_clip(sub, root):
    """The clip a summon's 「Born」 key plays in the mode it is born in (the first of its `_modes`, through that mode's hooker),
    '' for none: a table without the key (the summons a switch ability stands up play 「ReBorn」), a mode that excludes it, or
    an animator without a key table (EmptyAnimator). With no clip `Character.PlayBornAnimationAndEffect` ends the born state
    at once. Whether the model has the clip is the build's to see (tools/build-data.mjs tokenBornTime)."""
    p = (mode_paths(sub) or [None])[0]
    key = 'Born'
    if p:
        if 'Born' in (mode_hooker(sub, p).get('_excludeAnimKeys') or []):
            return ''
        key = mode_renamer(sub, p)({'anim': 'Born'})['anim']
    if key in (anim_speeds(sub, root) or {}):
        raise SystemExit(f'{root}: its key table plays {key} at its own speed: carry it to tools/build-data.mjs tokenBornTime first')
    return (anim_table(sub, root) or {}).get(key, '')


def token_bars(sub, root):
    """When a summon's HUD has its bars: its root Token's `_alwaysHideHp` / `_alwaysHideSp` → `hideHp` / `hideSp` 1 (never),
    `showHp` 1 when its HP bar shows at full HP too — the client's `Token.get_showHpSlider`: not `_alwaysHideHp`, and
    `_alwaysShowHp`, a UNIQUE `_cardPolicy` (1), or an HP or EP that is not full; a root that is no Token is a plain
    Character, whose `get_showHpSlider` is always true (幻影 `token_10003_cgbird_bird`) — docs/rules/ui.md 「전투 화면 UI」 ①,
    and `modeHide` {mode: {hp?, sp?: 0 | 1}} for a mode (`Modes/<name>`) whose own overridable `_alwaysHideHp` /
    `_alwaysHideSp` is defined (重构体's S3 路标形态). tools/build-data.mjs tokenBars; docs/rules/render.md 「규정 새 적 모델」."""
    out, modes = {}, {}
    unit = next((d for gp, d, _ in sub if gp == root and '_alwaysHideHp' in d), None)
    if unit is None and not any(gp == root and '_modes' in d and '_buildCondition' in d for gp, d, _ in sub):
        raise SystemExit(f'{root}: its prefab root is neither a Token nor a Character — read its get_hudPluginMask (token_bars)')
    for field, key in (('_alwaysHideHp', 'hideHp'), ('_alwaysHideSp', 'hideSp')):
        if (unit or {}).get(field):
            out[key] = 1
    if not out.get('hideHp') and (unit is None or unit.get('_alwaysShowHp') or unit.get('_cardPolicy') == 1):
        out['showHp'] = 1
    for gp, d, _ in sub:
        m = re.fullmatch(re.escape(root) + r'/Modes/([^/]+)', gp)
        if not m:
            continue
        for field, key in (('_alwaysHideHp', 'hp'), ('_alwaysHideSp', 'sp')):
            v = d.get(field)
            if isinstance(v, dict) and v.get('isDefined'):
                modes.setdefault(m.group(1), {})[key] = 1 if v.get('value') else 0
    if modes:
        out['modeHide'] = dict(sorted(modes.items()))
    return out


def dead_keys(tree, modes):
    """{mode name: the key its 「Die」 plays} when the prefab's root unit has `_useSpecificDeadAnim`, else None. Such a unit
    is recycled its 「Die」 clip's length after it enters its dead state instead of the common 1 s (`Character` /
    `Enemy.States.DeadState.OnEnter`: `GetAnimationTime("Die")`, when it finds a clip, becomes `m_delayToRecycle`; without the
    flag the clip is stretched to the 1 s). The key goes through the hooker of the mode the unit is in (`UnitAnimator
    .GetAnimationTime` asks the current mode's `_replaceAnimPairs` first: 悲叹的仆役's Default mode Die → Die_2), so one per
    mode of `_modes` (`modes`, mode_paths; a prefab without one: 'Default'). docs/rules/diy.md 「선발 추가 나란투야·골든글로우·
    네크라스·이프리트」 네크라스."""
    root = next((d for gp, d, _ in tree if '/' not in gp and '_useSpecificDeadAnim' in d), None)
    if not (root or {}).get('_useSpecificDeadAnim'):
        return None
    return die_keys(tree, modes)


def die_keys(tree, modes):
    """{mode name: the key its 「Die」 plays} of a prefab with or without the flag (dead_keys, token_die), '' in a mode whose hooker
    excludes it (`_excludeAnimKeys`: the key becomes null and `UnitAnimator.GetAnimationTime` finds no clip — 樱桃三号's Trash)."""
    if not modes:
        return {'Default': 'Die'}
    return {p.split('/')[-1]: '' if 'Die' in (mode_hooker(tree, p).get('_excludeAnimKeys') or [])
            else mode_renamer(tree, p)({'anim': 'Die'})['anim'] for p in modes if p}


def die_clips(table, keys):
    """{mode name: clip} of die_keys / dead_keys `keys` through a key table (anim_table; '' = the table lacks the key: the
    client plays no clip)."""
    return {m: (k if table is None else table.get(k, '')) for m, k in keys.items()}


def dead_clips(sub, root, modes):
    """{'die': {mode name: clip}, 'dieSpeed'?: {mode name: speed}} of a summon's or an enemy's prefab (dead_keys), its keys
    turned into clips (die_clips; '': no clip, the delay stays 1 s) and the key table's speed when it is not 1 (anim_speeds:
    the clip's length is the clip ÷ it); {} without the flag."""
    keys = dead_keys(sub, modes)
    if not keys:
        return {}
    speeds = anim_speeds(sub, root) or {}
    out = {'die': die_clips(anim_table(sub, root), keys)}
    sp = {m: speeds[k]['speed'] for m, k in keys.items() if k in speeds}
    if sp:
        out['dieSpeed'] = sp
    return out


def token_die(sub, tid):
    """{mode name: the clip a summon's 「Die」 plays in that mode, '' for none} — what its dead state shows
    (`Character.States.DeadState`; docs/rules/render.md 「소환물의 쓰러짐」). Every summon of the mode sets `_showDeadTweenColor`,
    so the view tweens them all: a prefab without it stops the run, and so does a key-table speed on the clip."""
    unit = next((d for gp, d, _ in sub if gp == tid and '_useSpecificDeadAnim' in d), None)
    if unit is None:
        return None
    if not unit.get('_showDeadTweenColor'):
        raise SystemExit(f'{tid}: its prefab has no dead colour tween (_showDeadTweenColor 0): carry the flag to the view '
                         '(render/units.js _deadLook) first')
    keys = die_keys(sub, mode_paths(sub))
    fast = sorted(set(anim_speeds(sub, tid) or {}) & set(keys.values()))
    if fast and unit.get('_useSpecificDeadAnim'):
        raise SystemExit(f'{tid}: its key table plays {fast} at its own speed: render/units.js _deadLook plays a flagged Die at 1')
    table = anim_table(sub, tid)
    if table is None:   # (触's trap_039_dstnta names no `_animator` on its root: its one key table is the animator's)
        rows = [d['_animations'] for _, d, _ in sub if isinstance(d.get('_animations'), list)]
        if len(rows) != 1:
            raise SystemExit(f'{tid}: no key table for its Die clip ({len(rows)} tables in the prefab)')
        table = {r['animKey']: r.get('animName') or '' for r in rows[0] if isinstance(r, dict) and r.get('animKey')}
    return die_clips(table, keys)


def all_token_ids():
    """The summons this server's data names (`token_…`: the map characters and 炎佑 have prefabs of another kind)."""
    ids = set()
    # (a season not public yet has its own data/seasons/<id>/tokens.json: a full run would drop its summons' rows)
    for f in [ROOT / 'data/tokens.json', *sorted((ROOT / 'data/seasons').glob('*/tokens.json'))]:
        toks = json.loads(f.read_text(encoding='utf-8'))
        ids |= set(toks.get('tokens', toks))
    ids |= set(json.loads((ROOT / 'data/backups.json').read_text(encoding='utf-8')).get('tokens') or {})
    return sorted(k for k in ids if k.startswith('token_'))


def modes_entry(tree):
    """{ modes, attack } of a prefab's GameObjects: the attack ability of each of its `_modes`, or None without modes. The
    abilities are the ones the mode's UnitMode points at (mode_pointers), never found by name: `_attack` the record, and a
    separate `_combat` its `combat` (its own cooldown and clip, used while the unit blocks: Character._FetchCombatTarget;
    docs/rules/sim.md 「일반 공격 타이밍」 「한 모드의 공격·저지 능력」). None for a mode without `_attack` or one whose `_attack` is
    no animated ability (pick). A mode that never attacks by itself (its `_attackTrigger` a NeverTrigger: a buff casts the
    ability — 杰克 S2's StrikeBack, 信仰搅拌机 S3's S3Attack) has its record all the same: the mode is switched to, and its kit
    says when it strikes."""
    modes = mode_paths(tree)
    if not modes:
        return None
    attack = []
    for p in modes:
        ptrs = mode_pointers(tree, p) if p else None
        if ptrs is None:
            raise SystemExit(f'{p or modes}: a mode without a UnitMode, or whose `_attack` / `_combat` lead out of it: read which ability attacks')
        cands = under(tree, p, links=True)
        a = pick(cands, ptrs['attack'])
        c = pick(cands, ptrs['combat']) if ptrs['combat'] and ptrs['combat'][1] != (ptrs['attack'] or (None, None))[1] else None
        c = c if c and c.get('anim') else None
        if c and not a:
            raise SystemExit(f'{p}: a `_combat` ability beside no `_attack`: read how it attacks before timing it')
        # a 要塞's group: `pick` takes its melee child, a ranged swing plays `Body/Attack/RangedAttack`'s clip
        ranged = cands.get('Body/Attack/RangedAttack')
        if a and ranged and ranged.get('anim') and ranged.get('anim') != a.get('anim'):
            a = {**a, 'ranged': ranged}
        # the mode's `_replaceAnimPairs` (维什戴尔 S2: Attack → Skill_2_Loop) rename the clip it plays
        renamed = mode_renamer(tree, p)
        attack.append({**renamed(a), 'combat': renamed(c)} if a and c else renamed(a))
    return {'modes': [p.split('/')[-1] for p in modes], 'attack': attack}


def mode_hooker(tree, p):
    """The animator hooker of the mode whose UnitMode sits on GameObject `p`: the component its `_animatorHooker` points at
    (`Unit.get_animatorHooker` reads that field of the current mode and nothing else), {} without one. The hooker may sit
    on another GameObject (碎骨's Ignite mode: on `Graphic`, Move → Move_Ignite), and one that merely sits on the mode's
    GameObject without the pointer is not used (森蚺's Default mode — anim_keys.py pack_of reads the summons' the same way)."""
    um = next((d for gp, d, _ in tree if gp == p and '_animatorHooker' in d), None)
    ref = (um or {}).get('_animatorHooker') or {}
    if not ref.get('m_PathID') or ref.get('m_FileID'):
        return {}
    return next((d for _, d, pid in tree if pid == ref['m_PathID']), None) or {}


def mode_renamer(tree, p):
    """The clip renames of mode GameObject `p`'s hooker `_replaceAnimPairs` (mode_hooker; 维什戴尔 S2: Attack → Skill_2_Loop):
    ability fields → the same, `anim` renamed, and its alternate-swing key `turn` too (王 S2: Attack_A → Attack_2_A — left
    as it was, the skin's key table turned it into the Default mode's Attack_1_A)."""
    rep = mode_hooker(tree, p).get('_replaceAnimPairs')
    ren = lambda k: next((r['toAnimKey'] for r in rep or [] if isinstance(r, dict) and r.get('fromAnimKey') == k and r.get('toAnimKey')), k)
    return lambda ab: {**ab, 'anim': ren(ab['anim']), **({'turn': ren(ab['turn'])} if isinstance(ab.get('turn'), str) else {}),
                       **({'alts': [ren(k) for k in ab['alts']]} if ab.get('alts') else {})} if ab and ab.get('anim') else ab


def mode_channels(sub, base):
    """{'attack' / 'combat': (path relative to mode GameObject `base`, its channel)} of the abilities its UnitMode's
    `_attack` / `_combat` point at (the abilities the client attaches as the mode's attacks) when such an ability sits below
    `base` in the same file with a three-part channel on its GameObject (chan_fields) — “喷射罐”'s normal attack is
    `Body/Flame`, a channel, which the names `Body/Attack` / `Body/Combat` do not find. Both pointing at the same ability:
    'attack' only (one ability, one cooldown — two records would be a separate `combat` ability). The other abilities the
    pointers name: mode_pointers."""
    by_pid = {pid: gp for gp, _, pid in sub}
    um = next((d for gp, d, _ in sub if gp == base and (isinstance(d.get('_attack'), dict) or isinstance(d.get('_combat'), dict))), None)
    out, seen = {}, set()
    for key in ('attack', 'combat'):
        ref = (um or {}).get('_' + key) or {}
        pid = ref.get('m_PathID') if not ref.get('m_FileID') else None
        gp = by_pid.get(pid) if pid else None
        if not gp or not gp.startswith(base + '/') or pid in seen:
            continue
        seen.add(pid)
        ch = chan_fields([d for g, d, _ in sub if g == gp])
        if ch:
            out[key] = (gp[len(base) + 1:], ch)
    return out


# the MonoScript PathID of EmptyAnimatedAbility (the same in the EN and CN clients): an animated ability whose cast plays
# its clip and runs no action (`GetEventActions` / `GetProjectileActions` give none) — a swing that deals nothing
# (docs/rules/sim.md 「일반 공격 타이밍」 「한 모드의 공격·저지 능력」)
EMPTY_ANIMATED = 8145049199648393782


def mode_pointers(sub, base):
    """{'attack' / 'combat': (path relative to mode GameObject `base`, PathID, whether it is an EmptyAnimatedAbility) of the ability its UnitMode's `_attack` /
    `_combat` points at, None when the field is empty} — the abilities the client attaches as the mode's attack and its
    blocked attack (`UnitMode._InitAbilities`; `Unit.get_attack` / `get_combat` read those fields, `Unit.hasAttack` /
    `hasCombat` whether they are set) —, or None when the mode has no UnitMode or a pointer leads out of `base` (to another
    file or GameObject: not read, the names stand). The pointer may be at a group without a clip of its own (its first
    child stands for it, as for the names: enemy_mode_abilities, pick)."""
    by_pid = {pid: (gp, d) for gp, d, pid in sub}
    um = next((d for gp, d, _ in sub if gp == base and (isinstance(d.get('_attack'), dict) or isinstance(d.get('_combat'), dict))), None)
    if um is None:
        return None
    out = {}
    for key in ('attack', 'combat'):
        ref = um.get('_' + key)
        pid = ref.get('m_PathID') if isinstance(ref, dict) else 0
        if not pid:
            out[key] = None
            continue
        gp, d = by_pid.get(pid, (None, None)) if not ref.get('m_FileID') else (None, None)
        if not gp or not gp.startswith(base + '/'):
            return None
        out[key] = (gp[len(base) + 1:], pid, ((d or {}).get('m_Script') or {}).get('m_PathID') == EMPTY_ANIMATED)
    return out


def enemy_mode_abilities(cands, renamed=lambda ab: ab, chans=None, ptrs=None):
    """{combat, attack} of an enemy mode's animated abilities (under(): `Body/Combat`, `Body/Attack`, else the first child of
    either; else the channel ability the mode's `_combat` / `_attack` points at — `chans`, mode_channels), their clips renamed
    by the mode's `_replaceAnimPairs` (`renamed`: mode_renamer). An ability found through its pointer carries its channel
    (`chan`, the clips; with `wait` 1 its loop lasts until the attack-finish event) and its GameObject's name (`ab`: the
    ability its kit names in the fx 'enemySkill' it sends the view — “喷射罐” `Flame`).
    With the mode's pointers (`ptrs`, mode_pointers — every mode whose UnitMode they do not lead out of) the records are
    the abilities they point at, not the names (`Unit.get_attack` / `get_combat`; docs/rules/sim.md 「일반 공격 타이밍」
    「한 모드의 공격·저지 능력」): `attack` the one `_attack` points at, `combat` the one `_combat` points at — none when
    that is the very ability `_attack` points at (one ability, one cooldown: its `attack` record stands —
    tools/build-data.mjs reads a `combat` beside `attack` as a separate ability), and null beside an `attack` when the
    mode has no blocked swing of its own (`_combat` unset or a clip-less EmptyAbility: 陀螺 M1). An ability only `_combat`
    points at is the `combat` record and there is no `attack` (深池逐火战士: no `_attack`, it strikes only when blocked —
    `Unit.hasAttack`); a `_attack` the names miss is read all the same (暴鸰 `MockCombat`, 泥岩 Tier 1–5's `Body/Combat`
    that `_attack` points at too). An EmptyAnimatedAbility (`empty` 1) swings its clip and does nothing else."""
    e = {}
    found_rel = lambda names: next((n for n in names if n in cands), None) or next(
        (r for r in sorted(cands) if any(r.startswith(n + '/') and '/' not in r[len(n) + 1:] for n in names)), None)
    # (a pointer at a group: its first child, as the names find one)
    at = lambda p: cands.by_pid.get(p[1]) or cands.get(found_rel((p[0],)) or '')
    rel_of = {key: found_rel(names) for key, names in (('combat', ('Body/Combat', 'Combat')), ('attack', ('Body/Attack', 'Attack')))}
    by_name = {key: cands[rel] if rel else None for key, rel in rel_of.items()}
    for key in ('combat', 'attack'):
        a = by_name[key]
        if a is None and not any(by_name.values()) and key in (chans or {}) and chans[key][0] in cands:
            rel, ch = chans[key]
            a = {**cands[rel], 'chan': ch, 'ab': rel.rsplit('/', 1)[-1]}
        if a is not None:
            e[key] = renamed(a)
    if ptrs:
        att, com = ptrs.get('attack'), ptrs.get('combat')

        def by_ptr(key, p):
            a = at(p) if p else None
            if a is None:
                return None
            ch = (chans or {}).get(key)
            a = {**a, 'empty': 1} if p[2] else a
            a = {**a, **random_turns(cands, p[1], p[0])}
            return renamed({**a, 'chan': ch[1], 'ab': ch[0].rsplit('/', 1)[-1]} if ch and ch[0] == p[0] else a)
        e = {}
        a = by_ptr('attack', att)
        same = att and com and att[1] == com[1]
        c = by_ptr('combat', com) if not same else None
        if c is not None or (a is not None and not same):
            e['combat'] = c
        if a is not None:
            e['attack'] = a
    return e


# the clip-less abilities a mode's `_attack` may be, by MonoScript PathID (the same ids in the EN and CN clients; the class
# names from the CN client's MonoScripts) → whether it is an active ability. `Unit.hasAttack` is `UnitMode._attack != null`
# and `Enemy.AttackWrapper.SearchTarget` looks at the enemy's skills only once that main attack `isReady` — attached, of
# category ACTIVE and cooled down: an EmptyActiveAbility (ACTIVE, cooldown 0) is always ready, so its enemy's skills are cast
# at every attack slot without a swing (its `_attackTrigger` NeverTrigger finds nothing); an EmptyAbility (PASSIVE) never
# is, so its enemy has no attack slot (docs/rules/sim.md 「적 스킬 = 일반 공격 차례」 일반 공격이 없는 적)
EMPTY_ATTACK = {-8178746901033412656: 'active', 4865767822664548221: 'passive'}


def empty_attack(sub, base):
    """'active' / 'passive' when mode GameObject `base`'s UnitMode has a `_attack` ability without a clip of its own (no
    `_animKey`: EMPTY_ATTACK), '?' for such an ability of another class, None when the attack has a clip or there is none."""
    by_pid = {pid: d for _, d, pid in sub}
    um = next((d for gp, d, _ in sub if gp == base and isinstance(d.get('_attack'), dict)), None)
    ref = (um or {}).get('_attack') or {}
    if not ref.get('m_PathID') or ref.get('m_FileID'):
        return None
    a = by_pid.get(ref['m_PathID'])
    if a is None or '_animKey' in a:
        return None
    return EMPTY_ATTACK.get(((a.get('m_Script') or {}).get('m_PathID')), '?')


def anim_table(sub, root):
    """{animKey: animName} of an enemy prefab's animator (the root unit's `_animator`, a SpineAnimator: `_animations`), or
    None when it has none. The client plays a clip by key only: the table turns the key into the model's clip name, and a
    key the table lacks plays nothing and has no length (`SpineAnimator.GetAnimationData` → null,
    `Unit.GetAnimationTime` false — docs/rules/sim.md 「일반 공격 타이밍」)."""
    rows = anim_rows(sub, root)
    if not rows:
        return None
    return {r['animKey']: r.get('animName') or '' for r in rows}


def anim_rows(sub, root):
    """The rows of an enemy prefab's animator key table (the root unit's `_animator` `_animations`), [] without one."""
    by_pid = {pid: d for _, d, pid in sub}
    unit = next((d for gp, d, _ in sub if gp == root and isinstance(d.get('_animator'), dict)), None)
    an = by_pid.get(((unit or {}).get('_animator') or {}).get('m_PathID'))
    rows = (an or {}).get('_animations')
    return [r for r in rows if isinstance(r, dict) and r.get('animKey')] if isinstance(rows, list) else []


def anim_speeds(sub, root):
    """{animKey: {clip, speed}} of the key table's rows whose `speed` is not 1, or None. The client plays a key's clip at
    that speed on top of the one it asks for (`SpineAnimator.PlayAnimation`: the skeleton's timeScale = speed × the row's
    `speed`), and an ability's clip length is the clip ÷ that speed (`GetAnimationTimeInternal`) — the attack abilities
    then ask for it once more (`AbstractAnimatedAbility.UpdatePlaybackSpeed` hands the row's speed back as
    `m_spineAnimSpeed`): docs/rules/render.md 「적 키 표의 재생 배율」."""
    out = {}
    for r in anim_rows(sub, root):
        s = r.get('speed')
        if isinstance(s, (int, float)) and abs(s - 1) > 1e-6:
            out[r['animKey']] = {'clip': r.get('animName') or '', 'speed': round(float(s), 4)}
    return out or None


def move_scale(sub, root):
    """How the prefab's root unit (an `Enemy`) scales its walk clip, when not the common way, or None: `Enemy.PlayMoveAnim`
    plays the `Move` key at the speed asked × the key table's `speed` (anim_speeds), the speed asked being `animSlowDown` ×
    (1 with `_keepMoveAnimScale` → `keep` 1; else the move speed attribute's value ÷ its raw value, or the move speed itself
    with `_scaleMoveBySpeed` → `bySpeed` 1), clamped into `_scaleMoveAnimationRange` when that is not (0, 0) → `range`
    [lo, hi]. docs/rules/render.md 「적 키 표의 재생 배율」 걷기."""
    unit = next((d for gp, d, _ in sub if gp == root and '_keepMoveAnimScale' in d), None)
    if unit is None:
        return None
    out = {}
    if unit.get('_keepMoveAnimScale'):
        out['keep'] = 1
    if unit.get('_scaleMoveBySpeed'):
        out['bySpeed'] = 1
    r = unit.get('_scaleMoveAnimationRange') or {}
    lo, hi = r.get('x') or 0, r.get('y') or 0
    if lo or hi:
        out['range'] = [num(lo), num(hi)]
    return out or None


def root_height(sub, root):
    """The prefab root unit's `Enemy._height` (tiles above the ground, up), 0 without one. The client's
    `Enemy.HeightController` takes it as the body's target height (`OnInit`) and moves the drawn height towards that target
    `DELTA_OFFSET` 0.1 a tick (`_UpdateHeight`); a levitation raises the target by 0.65 (`LevitateState`). docs/rules/render.md
    「적 몸의 높이」."""
    unit = next((d for gp, d, _ in sub if gp == root and '_height' in d), None)
    v = (unit or {}).get('_height') or 0
    return num(v) if v else 0


def spine_like(sub, root):
    """Whether the prefab root unit has `Enemy._useSpineLikeHeightUpdate`: the client's `HeightController
    ._UpdateSpineHeightControl` then moves an extra transform between the root and its `Graphic` so that, while it flies,
    the model stands its height along its own (−30°-turned) up instead of straight up (docs/rules/render.md 「적 몸의 높이」
    몸 기울기). Its `_spineLikeHeightUpdateRatio` only scales a moving tile's shift, which this mode has none of."""
    unit = next((d for gp, d, _ in sub if gp == root and '_height' in d), None)
    return bool((unit or {}).get('_useSpineLikeHeightUpdate'))


def enemy_bars(sub, root):
    """The prefab root unit's `Enemy._alwaysShowHp` / `_alwaysHideHp` → `showHp` / `hideHp` 1. The client's
    `Enemy.get_hudPluginMask` puts the HP slider in the unit's HUD unless `_alwaysHideHp`, or its HP is full and
    `_alwaysShowHp` is off (docs/rules/ui.md 「전투 화면 UI」 ② 적 HP). A mode (`Modes/<name>`) that defines its own
    overridable `_alwaysHideHp` stops the run: no enemy of this mode has one (2026-12-16) — say how the view shows it first."""
    unit = next((d for gp, d, _ in sub if gp == root and '_height' in d), None) or {}
    for gp, d, _ in sub:
        v = d.get('_alwaysHideHp')
        if gp != root and isinstance(v, dict) and v.get('isDefined'):
            raise SystemExit(f'{gp}: a mode that sets its own _alwaysHideHp ({v}) — read it (attack_timing.py enemy_bars)')
    return {k: 1 for f, k in (('_alwaysShowHp', 'showHp'), ('_alwaysHideHp', 'hideHp')) if unit.get(f)}


def no_model(sub):
    """Whether a prefab draws no skeleton of its own: none of its components holds a `skeletonDataAsset` (its animator an
    EmptyAnimator — 一会儿见！'s marker — or a mesh one). tools/build-data.mjs `noModel`; docs/rules/render.md 「규정 새 적 모델」."""
    return not any(isinstance(d.get('skeletonDataAsset'), dict) and d['skeletonDataAsset'].get('m_PathID') for _, d, _ in sub)


def with_clips(o, table):
    """`o` (an enemy row or a part of it) with `clip` beside every ability's `anim` key: the clip the animator's key table
    plays for it when that is another name, '' when the table lacks the key (no clip). A channel's clips (`chan`: keys of
    its ThreePartChannelingAnimation) become the clip names themselves (a key the table lacks is kept as it is). Nothing
    changes without a table."""
    if table is None:
        return o
    if isinstance(o, list):
        return [with_clips(v, table) for v in o]
    if not isinstance(o, dict):
        return o
    out = {k: chan_clips(v, table) if k == 'chan' else with_clips(v, table) if isinstance(v, (dict, list)) else v
           for k, v in o.items()}
    a = o.get('anim')
    if isinstance(a, str) and a and table.get(a) != a:
        out['clip'] = table.get(a, '')
    # an ability's down / up keys (cast_fields) become their clips ('' = the table lacks the key)
    if isinstance(a, str) and a:
        for k in ('down', 'up'):
            if isinstance(o.get(k), str) and o[k]:
                out[k] = table.get(o[k], '')
    # (a random group's children: their clips — random_turns)
    if o.get('alts'):
        out['alts'] = [table.get(k, '') for k in o['alts']]
    return out


def chan_clips(ch, table):
    """A `chan` record ({begin, loop, end, down?, up?}: keys) with each key turned into its clip name by the key table."""
    if not isinstance(ch, dict):
        return ch
    out = {}
    for k, v in ch.items():
        if isinstance(v, dict):
            sub = chan_clips(v, table)
            if sub:
                out[k] = sub
        elif isinstance(v, str) and v:
            # (a key the table lacks stays as it is: the view binds effects to the channel's parts — “自在”'s ShieldBurst
            # begin `Skill_02`, not in its table, plays nothing: the client's UpdatePlaybackSpeed finds no length for it
            # and DoPlayAnimation goes straight to the loop, as the view does for a clip the model lacks)
            out[k] = table.get(v) or v
        elif k == 'wait':
            out[k] = v
    return out


def enemy_entries(path, wanted):
    tree, _ = load_tree(path)
    roots = {gp.split('/')[0] for gp, _, _ in tree}
    out = {}
    for root in sorted(roots & wanted):
        sub = [(gp, d, pid) for gp, d, pid in tree if gp == root or gp.startswith(root + '/')]
        modes = mode_paths(sub)
        base = modes[0] if modes and modes[0] else None
        if base is None:
            # no `_modes` list: the first GameObject holding a Body (enemy_1001_bigbo/Default/Body/Combat)
            bodies = sorted({gp.rsplit('/Body/', 1)[0] for gp, _, _ in sub if '/Body/' in gp})
            base = bodies[0] if bodies else root
        e = enemy_mode_abilities(under(sub, base, duo=True), mode_renamer(sub, base), mode_channels(sub, base), mode_pointers(sub, base))
        empty = empty_attack(sub, base)
        if empty:
            e['emptyAttack'] = empty
        # the prefab's later modes (`_modes` after the first): each attaches its own attack / combat abilities, ready, when
        # the enemy switches to it (`Unit.SwitchMode`; docs/rules/sim.md 「일반 공격 타이밍」) — `modes` {mode name: its
        # abilities as the first mode's, {} = none}
        if modes and len(modes) > 1:
            e['mode0'] = modes[0].split('/')[-1] if modes[0] else '?'
            e['modes'] = {p.split('/')[-1]: enemy_mode_abilities(under(sub, p, duo=True), mode_renamer(sub, p), mode_channels(sub, p), mode_pointers(sub, p)) for p in modes[1:] if p}
        sk = enemy_skills(sub, modes, anim_table(sub, root))
        if sk:
            e['skills'] = sk
        # the key table's playback speeds that are not 1 (anim_speeds; tools/build-data.mjs enemyKeySpeed reads them) — also
        # of an enemy without abilities, whose walk the view plays at it
        sp = anim_speeds(sub, root)
        if sp:
            e['animSpeed'] = sp
        # how its walk clip follows its move speed (move_scale; tools/build-data.mjs `moveScale`, the snapshot's `walk`)
        ms = move_scale(sub, root)
        if ms:
            e['moveScale'] = ms
        # how high its body is drawn above the ground (root_height; tools/build-data.mjs `height`, render/units.js _enemyHeight)
        h = root_height(sub, root)
        if h:
            e['height'] = h
        # that height drawn along the model's plane (spine_like; tools/build-data.mjs `spineLike`, render/units.js _spineLift)
        if spine_like(sub, root):
            e['spineLike'] = 1
        # whether its HP bar shows at full HP / never (enemy_bars; tools/build-data.mjs `showHp` / `hideHp`, render/units.js)
        e.update(enemy_bars(sub, root))
        # its 「Die」 clip per mode when it is recycled that long after its death (dead_clips; `with_clips` leaves it: no `anim`)
        e.update(dead_clips(sub, root, modes or [base]))
        e = with_clips(e, anim_table(sub, root)) if e else e
        # the clips the first mode's Idle / Move / Die keys play (base_roles; tools/assets/anim-overrides.mjs putEnemyAttackKeys
        # puts them on the model's roles in place of the names guessed by anim-roles.mjs)
        roles = base_roles(sub, root, base)
        if roles:
            e['roles'] = roles
        # the modes whose UnitMode points at no `_combat` ability (combatless; tools/build-data.mjs enemyNoCombatOf)
        nc = [p.split('/')[-1] for p in (modes if modes and len(modes) > 1 else [base]) if p and combatless(sub, p)]
        if nc:
            e['noCombat'] = nc
        # the modes in which a passive buff of its prefab holds BLOCK_FREE (block_free; tools/build-data.mjs enemyUnblockableOf)
        bf = block_free(sub, root, modes if modes and len(modes) > 1 else [base])
        if bf:
            e['unblockable'] = bf
        if e:
            out[root] = e
    return out


# the ability classes whose buffs sit on their owner while they are attached, by MonoScript PathID (the same in the EN and
# CN clients; enemy_bindings.py BUFF_CLASSES): a PassiveBuffAbility's `_buffs`, an AuraAbility's `_passiveBuffs`
OWN_BUFFS = {3800760148018415462: '_buffs', 9073738633337710967: '_passiveBuffs'}
BLOCK_FREE = 3   # AbnormalFlag BLOCK_FREE (不可阻挡)


def block_free(sub, root, modes):
    """[mode name]: the modes of the prefab in which an own buff of an attached ability (OWN_BUFFS) carries the abnormal flag
    BLOCK_FREE. One that the root's `_commonAbilities` lists, or that sits straight under the root (Talents/X), is
    attached for the enemy's whole life (every mode); one straight under a mode (its Talent(s)/X, Body/GeneralAbilities/X,
    Body/Talents/X) while that mode is on (Unit.ActivateMode; enemy_bindings.py `direct`). The client's `Enemy.OnTick`
    releases such an enemy from its blocker and `Enemy.CheckBlockable` refuses it (docs/rules/sim.md 「누가 막나」 프리팹의
    「저지 불가」). One nested deeper (under an ability that attaches it while it runs): none in the two seasons — the run
    stops so that it is read first."""
    names = [p for p in modes if p]
    common = {(p or {}).get('m_PathID') for gp, d, _ in sub if gp == root for p in d.get('_commonAbilities') or [] if isinstance(p, dict)}
    always, held = False, set()
    for gp, d, pid in sub:
        field = OWN_BUFFS.get((d.get('m_Script') or {}).get('m_PathID'))
        if not field or not any(isinstance(b, dict) and BLOCK_FREE in (((b.get('attributes') or {}).get('abnormalFlags')) or [])
                                for b in d.get(field) or []):
            continue
        own = next((p for p in names if p != root and gp.startswith(p + '/')), None)
        rest = re.sub(r'^Body/', '', gp[len(own) + 1:]) if own else gp[len(root) + 1:]
        if pid in common or (own is None and rest.count('/') <= 1):
            always = True
        elif own and rest.count('/') <= 1:
            held.add(own)
        else:
            raise SystemExit(f'{root}: a BLOCK_FREE buff of {gp} is neither common nor straight under a mode — read when it is attached first')
    return [p.split('/')[-1] for p in names if always or p in held]


def combatless(sub, base):
    """Whether the UnitMode on mode GameObject `base` points at no `_combat` ability. The client's `Enemy.get_hasCombat` is
    then false in that mode (`Unit.get_hasCombat` = the current mode's `UnitMode.get_hasCombat`, `_combat` set; `Enemy`
    adds: no DISABLE_COMBAT), and `Enemy.CheckBlockableWithoutCheckRange` refuses every blocker — an operator's search,
    a device's, a 牢笼's (docs/rules/sim.md 「누가 막나」). A mode without a UnitMode is not combatless here (not read)."""
    um = next((d for gp, d, _ in sub if gp == base and '_bodyTransform' in d), None)
    if um is None:
        return False
    ref = um.get('_combat')
    return not (isinstance(ref, dict) and ref.get('m_PathID'))


# the keys the enemy's states play by name (`Enemy` idle / move / dead states: `Idle`, `Enemy.PlayMoveAnim` `Move`, `Die`)
ROLE_KEYS = (('idle', 'Idle'), ('move', 'Move'), ('die', 'Die'))


def base_roles(sub, root, base):
    """{idle, move, die}: the clip each of those keys plays in the prefab's first mode — renamed by that mode's hooker
    (mode_hooker), then turned into the clip by the root unit's animator key table (anim_table; '' = the table lacks the
    key: it plays nothing). A key the hooker excludes (`_excludeAnimKeys`: the clip playing goes on) is left out; {} without
    a key table. docs/rules/render.md 「적 공격 클립은 키 표로」 대기·걷기·쓰러짐."""
    table = anim_table(sub, root)
    if table is None:
        return {}
    hook = mode_hooker(sub, base) if base else {}
    pairs = {p['fromAnimKey']: p['toAnimKey'] for p in hook.get('_replaceAnimPairs') or []
             if isinstance(p, dict) and p.get('fromAnimKey') and p.get('toAnimKey')}
    excluded = set(k for k in hook.get('_excludeAnimKeys') or [] if isinstance(k, str))
    out = {}
    for role, key in ROLE_KEYS:
        if key in excluded:
            continue
        k = pairs.get(key, key)
        out[role] = table.get(k, '')
    return out


# EnemySkill MonoBehaviour field → output key (its family mask, whether the main attack's cooldown restarts as its cast
# ends and with what `waitFirstPeriod`, whether a silence or a stun leaves it castable — `_ignoreSilence`, which
# `EnemySkill.CheckAvailable` reads before `isSilencedOrStunned` —, and whether its ability is of the ATTACK family —
# `_castLikeAttack`, `EnemySkill.AssignData` → `get_familyGroup`: ATTACK, else SKILL; a palsy cuts an ATTACK one's spell)
SKILL_FIELDS = {'_familyMask': 'family', '_resetMainAbilityCdWhenCastEnd': 'resetMain', '_resetCdWaitFirstPeriod': 'waitFirst',
                '_ignoreSilence': 'ignoreSil', '_castLikeAttack': 'likeAttack'}


# the target triggers without a serialized field, by MonoScript PathID (the same in the EN and CN clients; told apart by
# their skills: the first one's are cast by `TriggerEnemySkill` alone, the second's as soon as they are ready)
FIELDLESS_TRIGGERS = {248012603862317511: 'never', -2995189732062982133: 'always'}


def skill_trigger(d, by_pid, where):
    """What an EnemySkill `d`'s `_trigger` makes of an attack slot (`EnemySkill.CheckTrigger`, docs/rules/sim.md 「적 스킬 = 일반
    공격 차례」 트리거): 'main' = it has none (an unblocked enemy's: what the attack trigger found this tick; a blocked one's: always);
    'search' = it searches, once every SEARCH_TARGET_TICKS (a SelectorTrigger, a TileTrigger, a GroupTrigger over one);
    'always' = it searches nobody (an AlwaysTrigger, a BuffTrigger, a LevelBranchTrigger); 'never' = a NeverTrigger. Any other
    shape, and a search period of its own, stop the run."""
    pid = (d.get('_trigger') or {}).get('m_PathID')
    if not pid:
        return 'main'
    trig = by_pid.get(pid)
    f = {k for k in trig or {} if k.startswith('_') and k != '_metadata'}
    if trig is not None and not f:
        kind = FIELDLESS_TRIGGERS.get((trig.get('m_Script') or {}).get('m_PathID'))
        if kind:
            return kind
    if '_minTargetNum' in f and trig.get('_overrideSearchTargetTick', -1) < 0:
        return 'search'
    if f == {'_minTileNum'}:
        return 'search'
    if f in ({'_buffKeys', '_checkType'}, {'_branchId', '_isLoop'}):
        return 'always'
    if '_triggers' in f:
        kids = {skill_trigger({'_trigger': r}, by_pid, where) for r in trig['_triggers']}
        if 'search' in kids and kids <= {'search', 'always'}:
            return 'search'
    raise SystemExit(f'{where}: a skill trigger this tool does not know: {sorted(f)}')


def group_kind(d):
    """'seq' / 'par' / 'sel' for an AbilitySequenceGroup / AbilityParallelGroup / AbilitySelectableGroup MonoBehaviour, else None
    (told apart by a serialized field of each class)."""
    if '_alwaysNext' in d and isinstance(d.get('_abilities'), list):
        return 'seq'
    if '_finishAllAbilitiesIfOneFinish' in d and isinstance(d.get('_abilities'), list):
        return 'par'
    if isinstance(d.get('_abilityConfigs'), list) and '_selectAbilitySequentially' in d:
        return 'sel'
    return None


def is_buff_ability(d):
    """An ActiveBuffAbility MonoBehaviour (its `_waitForCasting` beside `_buffs`, no `_timeMode`)."""
    return '_waitForCasting' in d and '_buffs' in d and '_timeMode' not in d


def chan_fields(ds):
    """The clips of a ThreePartChannelingAnimation among MonoBehaviours `ds` (the ability's GameObject): {begin, loop, end}
    of its `_default`, with `down` / `up` the same when `_overrideDownAnimation` / `_overrideUpAnimation` (the set
    `_GetAnimBundle` picks by the body direction), and `wait` 1 with `_waitForAttachFinishEvent` (its loop lasts until the
    ability's attack-finish event, not the ability's time — `DoPlayAnimation`); None without one. Empty names are left out."""
    def part(b):
        if not isinstance(b, dict):
            return {}
        return {k: b[f] for k, f in (('begin', 'beginAnim'), ('loop', 'loopAnim'), ('end', 'endAnim')) if b.get(f)}
    for d in ds:
        if isinstance(d, dict) and isinstance(d.get('_default'), dict) and 'loopAnim' in d['_default']:
            rec = part(d['_default'])
            for k, flag in (('down', '_overrideDownAnimation'), ('up', '_overrideUpAnimation')):
                if d.get(flag) and part(d.get('_' + k)):
                    rec[k] = part(d.get('_' + k))
            if rec and d.get('_waitForAttachFinishEvent'):
                rec['wait'] = 1
            return rec or None
    return None


def cast_fields(d, by_pid, depth=0, by_go=None):
    """How long ability MonoBehaviour `d` casts, as data/enemies.json `skillCast` reads it (docs/rules/sim.md 「적 스킬 =
    일반 공격 차례」 시전 길이):
      an animated ability — its clip (`anim`, `max`, `wait`, `pre`), `time` = `_timeMode` (the attack time it plays to, the
        client's `AbstractAnimatedAbility.get_cooldown`: 0 the enemy's attack time, 1 the clip, 2 `_cooldown` → `cd`, 3 the
        blackboard's `_cooldownKey` → `cdKey`), `face` its facing flag as the attack's (ability), `proj` 1 when it waits for its projectile to vanish (RangedAttack
        `_waitForProjectileInvalid`; `projFin` 1 when it then sends the attack-finish event,
        `_fireAttackFinishWhenProjectileInvalid`);
      `roll` = the damage type (1 physical, 2 arts) whose 命中率 its cast rolls: an attack class (AbstractBasicAttack — MeleeAttack,
        RangedAttack and theirs, known by its field `_deliveryParaWhenReplaceActionNode`) rolls it as the cast starts
        (`OnCastStart` → `damageMissFlag`); left out where its own damage is of the BUFF kind (`_attackType` 4), which
        `Entity._VerifyAbilityDamageMiss` lets through (docs/rules/sim.md 「명중률 감소는 한 우선순위에서 굴린다」);
      `sel` = `_selectTargetTiming` (0 left out: the targets are taken as the cast starts), `noT` 1 when its strike goes on
        with no target (`_allowNoTarget`, or an ability cast at its owner, with no target of its own): without it a strike
        that finds nobody ends the cast (`AbilityStandard.DoOnHasNoTarget`);
      `kind` 'buff' — an ActiveBuffAbility (`wfc` 1 with `_waitForCasting`: it waits out its life time, else one tick before
        and one after its spell);
      `kind` 'seq' / 'par' / 'sel' — a group, `subs` = its children's records in `_abilities` order (a selectable
        group's: `_abilityConfigs[i]._ability`, `seqSel` 1 with `_selectAbilitySequentially`); a parallel group with
        `_finishAllAbilitiesIfOneFinish` has `one` 1 and `main` = the index of its `_mainAbility` among `subs` (none: the
        first child to finish ends them all — the client's `AbilityParallelGroup._OnSubAbilityFinished`)."""
    kind = group_kind(d)
    if kind:
        rec = {'kind': kind}
        refs = d['_abilities'] if kind != 'sel' else [(c or {}).get('_ability') for c in d['_abilityConfigs']]
        refs = [r for r in refs if isinstance(r, dict) and r.get('m_PathID') in by_pid]
        if depth < 4:
            rec['subs'] = [cast_fields(by_pid[r['m_PathID']], by_pid, depth + 1, by_go) for r in refs]
        if kind == 'sel' and d.get('_selectAbilitySequentially'):
            rec['seqSel'] = 1
        if kind == 'par' and d.get('_finishAllAbilitiesIfOneFinish'):
            rec['one'] = 1
            main = (d.get('_mainAbility') or {}).get('m_PathID')
            idx = [r['m_PathID'] for r in refs].index(main) if main in [r['m_PathID'] for r in refs] else -1
            if idx >= 0:
                rec['main'] = idx
        return rec
    if is_buff_ability(d):
        return {'kind': 'buff', **({'wfc': 1} if d.get('_waitForCasting') else {})}
    rec = {}
    a = ability(d)
    if a and a.get('anim'):
        rec.update({k: a[k] for k in ('anim', 'max', 'wait', 'pre') if k in a})
        # the keys it plays instead when its owner faces down / up as it casts (`_downAnimKey` / `_upAnimKey`:
        # AbstractAnimatedAbility.GetAnimKey — down, then up, then `_animKey`; 速射轻弩手's and 马特奥的近卫's 直击 sets, whose
        # shots leave the muzzle where that clip puts it: tools/assets/mount-poses.mjs enemySkillShotPoses)
        for k, f in (('down', '_downAnimKey'), ('up', '_upAnimKey')):
            if isinstance(d.get(f), str) and d[f]:
                rec[k] = d[f]
    # where it turns as its cast starts (`face`, as the attack's: AbstractAnimatedAbility.OnCastStart → DealWithFaceDirection
    # — 1 its target, 0 not at all: 萨卡兹子裔工匠's charge_gunctrl, “自在”'s ShieldBurst); the view turns a channel by it
    if a and 'face' in a:
        rec['face'] = a['face']
    # a MultiMeleeAttack / MultiRangedAttack: `times` / `delta` / `allEv` as the attack's (ability)
    if a:
        rec.update({k: a[k] for k in ('times', 'delta', 'allEv') if k in a})
    if '_deliveryParaWhenReplaceActionNode' in d and d.get('_attackType') != 4 and d.get('_damageType') in (1, 2):
        rec['roll'] = num(d['_damageType'])
    if d.get('_selectTargetTiming'):
        rec['sel'] = num(d['_selectTargetTiming'])
    if d.get('_allowNoTarget') or '_selectTargetTiming' not in d:
        rec['noT'] = 1
    if '_timeMode' in d:
        rec['time'] = num(d['_timeMode'])
        if rec['time'] == 2:
            rec['cd'] = num(d.get('_cooldown') or 0)
        elif rec['time'] == 3:
            rec['cdKey'] = d.get('_cooldownKey') or 'duration'
    if d.get('_waitForProjectileInvalid'):
        rec['proj'] = 1
        # `_fireAttackFinishWhenProjectileInvalid`: as its projectile is gone it sends its owner the attack-finish event
        # (RangedAttack.<OnWaitForPostDelay>, entity event ON_ATTACK_FINISHED_EVENT) — the one a channel with
        # `_waitForAttachFinishEvent` holds its loop for (死亡之眼 LineAttack; 节日爵士乐手 fire has none)
        if d.get('_fireAttackFinishWhenProjectileInvalid'):
            rec['projFin'] = 1
    # its three-part channel clips (a ThreePartChannelingAnimation on the same GameObject: 节日爵士乐手 fire, 死亡之眼 LineAttack)
    ch = chan_fields(by_go.get((d.get('m_GameObject') or {}).get('m_PathID'), [])) if by_go is not None else None
    if ch:
        rec['chan'] = ch
        # a channel plays no clip of the ability's own: whether its spell waits for an OnAttack event of the channel's clips
        # (`_waitForAttackEvent`) or comes after `_preDelay` (EasyToStartAbility.<OnWaitForPreDelay>)
        if 'anim' not in rec and '_waitForAttackEvent' in d:
            rec['wait'] = num(d.get('_waitForAttackEvent') or 0)
            if not rec['wait'] and num(d.get('_preDelay') or 0) > 0:
                rec['pre'] = num(d['_preDelay'])
    return rec


def mode_hooks(sub, modes):
    """[(mode GameObject path, {fromAnimKey: toAnimKey}, excluded keys)] of the prefab's `_modes` in order: the renames and
    `_excludeAnimKeys` of each mode's hooker (mode_hooker)."""
    out = []
    for p in modes or []:
        if not p:
            continue
        h = mode_hooker(sub, p)
        pairs = {r['fromAnimKey']: r['toAnimKey'] for r in h.get('_replaceAnimPairs') or []
                 if isinstance(r, dict) and r.get('fromAnimKey') and r.get('toAnimKey')}
        out.append((p, pairs, set(k for k in h.get('_excludeAnimKeys') or [] if isinstance(k, str))))
    return out


def hooked_skill(rec, where, hooks, own, table):
    """Cast record `rec` (cast_fields) of the skill at GameObject `where` with its clip keys as its mode plays them: every
    key of a skill passes the current mode's hooker before the key table (`UnitAnimator.GetAnimationTime` / the play by key:
    `hooker` = `Unit.get_animatorHooker`, the current mode's — docs/rules/render.md 「적 스킬의 한 클립」 모드 훅). A skill
    under a mode's GameObject (`own`) is cast in that mode only (its hooker renames `anim`); one outside every mode in each
    mode: `anim` = the first mode's, `modeClips` = {later mode name: the clip its hooker and the key table make of it ('' =
    it plays nothing: the table lacks the key or the hooker excludes it)} where that is another clip than the first mode's
    (假想敌：械 `SommonSquad` Skill_1: A_Skill_1, WithArmor B_Skill_1). A channel key (`chan`) that one of those hookers
    renames or excludes, or a key its own mode's hooker excludes: none in the two seasons — the run stops so that it is
    read first."""
    base = next((h for h in hooks if h[0] == own), None) or (hooks[0] if hooks and own is None else None)
    others = [h for h in hooks if h is not base] if own is None else []
    clip = lambda k: table.get(k, '') if table is not None else k
    def walk(r):
        if not isinstance(r, dict):
            return r
        r = {**r, **({'subs': [walk(s) for s in r['subs']]} if isinstance(r.get('subs'), list) else {})}
        keys = [v for c in [r.get('chan') or {}] for part in [c, c.get('down') or {}, c.get('up') or {}]
                for v in (part.get('begin'), part.get('loop'), part.get('end')) if isinstance(v, str) and v]
        # (an ability's down / up keys too: renamed by no hooker in the two seasons)
        keys += [r[k] for k in ('down', 'up') if isinstance(r.get(k), str) and r[k]]
        for p, pairs, ex in ([base] if base else []) + others:
            if any(k in pairs or k in ex for k in keys):
                raise SystemExit(f'{where}: mode {p} hooks a channel or down / up key of {keys} — read how its channel plays first')
        a = r.get('anim')
        if not isinstance(a, str) or not a:
            return r
        if base and a in base[2]:
            raise SystemExit(f'{where}: its own mode {base[0]} excludes its key {a} — read what it plays first')
        key = base[1].get(a, a) if base else a
        r['anim'] = key
        mc = {}
        for p, pairs, ex in others:
            c = '' if a in ex else clip(pairs.get(a, a))
            if c != clip(key):
                mc[p.split('/')[-1]] = c
        if mc:
            r['modeClips'] = mc
        return r
    return walk(rec)


def enemy_skills(sub, modes, table=None):
    """{skill GameObject name: fields} of an enemy prefab's EnemySkill components (the MonoBehaviour with `_familyMask`,
    `<root>/Modes/<mode>/Skills/<name>`): its family mask and main-attack reset flags, and the clip of the animated ability
    on the same GameObject (`anim`, `max`, `wait`, `pre` as for the attack; none when the ability plays no clip) and its
    `_timeMode` (`time`; with `cd` = `_cooldown` for 2, `cdKey` = `_cooldownKey` for 3). The
    client casts such a skill in place of a normal attack (the client's `Enemy.AttackWrapper.SearchTarget` / `Cast`) and
    restarts its cooldown when the cast ends (`EnemySkill._OnCastFinish`). A name in several modes: the first mode's
    (the prefab's `_modes` order), the others only when they differ (`alt`). Its keys as its mode's hooker renames them,
    `modeClips` where another mode plays another clip (hooked_skill; `table` = the key table, anim_table)."""
    hooks = mode_hooks(sub, modes)
    order = {p: i for i, p in enumerate(modes or []) if p}
    rank = lambda gp: min((i for p, i in order.items() if gp.startswith(p + '/')), default=len(order))
    by_gp = {}
    for gp, d, _ in sub:
        by_gp.setdefault(gp, []).append(d)
    by_pid = {pid: d for _, d, pid in sub}
    by_go = {}
    for _, d, _ in sub:
        by_go.setdefault((d.get('m_GameObject') or {}).get('m_PathID'), []).append(d)
    out = {}
    for gp in sorted((gp for gp, ds in by_gp.items() if any('_familyMask' in d for d in ds)), key=lambda g: (rank(g), g)):
        ds = by_gp[gp]
        s = next(d for d in ds if '_familyMask' in d)
        rec = {o: num(s[k]) if isinstance(s.get(k), (int, float)) else 0 for k, o in SKILL_FIELDS.items()}
        rec['trig'] = skill_trigger(s, by_pid, gp)
        # the skill's ability: a group, an ActiveBuffAbility or an animated ability (cast_fields)
        raw = next((d for d in ds if isinstance(d, dict) and (group_kind(d) or is_buff_ability(d))), None) \
            or next((d for d in ds if isinstance(d, dict) and '_timeMode' in d), None)
        if raw is not None:
            own = next((p for p in order if gp.startswith(p + '/')), None)
            rec.update(hooked_skill(cast_fields(raw, by_pid, 0, by_go), gp, hooks, own, table))
        name = gp.rsplit('/', 1)[-1]
        if name not in out:
            out[name] = rec
        elif rec != out[name] and rec not in out[name].get('alt', []):
            out[name].setdefault('alt', []).append(rec)
    return out


def all_char_ids():
    ids = set(pool_char_ids())
    p = ROOT / 'data/backups.json'
    if p.exists():
        units = (json.loads(p.read_text(encoding='utf-8')).get('units') or {})
        ids |= {k for k in units if isinstance(k, str) and k.startswith('char_')}
    return sorted(ids)


def charpack(client, cid):
    """charpack/<cid>.ab of an Arknights_Data folder (the hot-update copy first), or None."""
    return bundle(client, f'charpack/{cid}.ab')


def enemy_bundles(client):
    """{bundle name (plain): path} of an Arknights_Data folder's enemy prefab bundles (PersistentData, the newer copy, wins)."""
    return {rel.rsplit('/', 1)[-1]: f for rel, f in bundle_files(client, 'battle/enm_pfb*.ab').items()}


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--client', action='append', help='an Arknights_Data folder (repeatable; default: EN, then CN — client_path.py)')
    ap.add_argument('--out', default=str(OUT))
    ap.add_argument('--id', action='append', default=[], help='only this operator (repeatable): every other row, the enemies too, stays as the earlier run wrote it')
    ap.add_argument('--season-new', action='store_true', help="only the enemies of data/seasons/*/enemies.json that data/enemies.json lacks and the earlier run has no row for (EN, then CN): every other row stays as the earlier run wrote it")
    args = ap.parse_args()
    if args.season_new and args.id:
        ap.error('--season-new reads enemies only: no --id')
    prev = earlier(args.out)
    cids = [] if args.season_new else [i for i in args.id if not i.startswith('token_')] if args.id else all_char_ids()
    wanted = enemy_keys(season_new=args.season_new)
    if args.season_new:
        wanted -= set(prev.get('enemies') or {})
    ops, read, enemies, tokens = {}, set(), {}, {}
    # (--id token_…: that summon's row only; an operator's id reads the operator)
    token_ids = [] if args.season_new else [i for i in args.id if i.startswith('token_')] if args.id else all_token_ids()
    for client in clients(args.client):
        n_ops, n_enemies = len(ops), len(enemies)
        for cid in cids:
            f = None if cid in read else charpack(client, cid)
            if f is None:
                continue
            read.add(cid)
            e = op_entry(f)
            if e:
                ops[cid] = e
        # an enemy's prefab key is its own: a later client adds only the enemies the earlier ones lack
        for f in ([] if args.id else enemy_bundles(client).values()):
            for k, v in enemy_entries(f, wanted).items():
                if k not in enemies:
                    enemies[k] = v
                else:
                    # a battle rule (who may be blocked) follows the later client's prefab — the CN one, updated first:
                    # 假想敌：铳 (enemy_9017_achunt) has a Default `_combat` there, not in EN (2026-12-16), and its BLOCK_FREE
                    # in the charge mode S1 only, not in a common ability (2026-12-17)
                    for f in ('noCombat', 'unblockable'):
                        if v.get(f) != enemies[k].get(f):
                            enemies[k].pop(f, None)
                            if v.get(f):
                                enemies[k][f] = v[f]
        n_tokens = len(tokens)
        tokens.update(token_entries(token_files(client, [t for t in token_ids if t not in tokens])))
        print(f'{client}: {len(ops) - n_ops} operators, {len(enemies) - n_enemies} enemies, {len(tokens) - n_tokens} summons')
    for cid in sorted(set(cids) - read):
        print('missing', cid, file=sys.stderr)
    part = args.id or args.season_new
    old_ops = kept_all(prev.get('ops') or {}, read) if part else kept(prev.get('ops') or {}, read, cids)
    old_enemies = kept_all(prev.get('enemies') or {}, enemies) if part else kept(prev.get('enemies') or {}, enemies, wanted)
    abs_ = [x for row in [*ops.values(), *tokens.values()] for ab in row.get('attack') or [] for x in (ab, (ab or {}).get('ranged'), (ab or {}).get('combat')) if x]
    put_traces([x['link'] for x in abs_ if x.get('link')], clients(args.client))
    old_tokens = kept_all(prev.get('tokens') or {}, tokens) if part else kept(prev.get('tokens') or {}, tokens, token_ids)
    ops.update(old_ops)
    # `clip`: the clip the key plays when it is not the key itself (the skin's key table; docs/rules/sim.md 「일반 공격 타이밍」).
    # The default model's table only: a skin model is display only and the battle is timed by the default model (the skin
    # models' own tables are anim_keys.py `skins`, for the view — docs/rules/render.md 「스킨 모델 소재」)
    table, speeds, mixes = skin_keys(), skin_speeds(), skin_mixes()
    # (without its keys an operator's row would lack its clips, mixes and end clips in silence, and the next full run would move it)
    keyless = sorted(c for c in read if c in ops and c not in table)
    if keyless:
        sys.exit(f'no row in .cache/anim-keys.json for {", ".join(keyless)}: run tools/local-extract/anim_keys.py first')
    for cid, row in ops.items():
        # the key table's playback speeds that are not 1 ({animKey: {clip, speed}} as an enemy's anim_speeds; tools/build-data.mjs
        # applies them to the attack abilities' keys and the skill casts' clips and stops on any other — docs/rules/render.md
        # 「적 키 표의 재생 배율」)
        row.pop('animSpeed', None)
        if speeds.get(cid):
            row['animSpeed'] = {k: {'clip': table.get(cid, {}).get(k, k), 'speed': v} for k, v in sorted(speeds[cid].items())}
        names = row.get('modes') or []
        for i, ab in enumerate(row.get('attack') or []):
            # the mode's Idle clip (its `_replaceAnimPairs`, then the key table): the clip a unit at rest in that mode plays
            pairs = (mixes.get(cid) or {}).get('pairs', {}).get(names[i] if i < len(names) else None) or {}
            idle = table.get(cid, {}).get(pairs.get('Idle', 'Idle'), pairs.get('Idle', 'Idle'))
            for a in (ab, (ab or {}).get('ranged'), (ab or {}).get('combat')):
                if not a or not a.get('anim'):
                    continue
                key = a.pop('turn', None) or a['anim']
                if table.get(cid, {}).get(key, key) != a['anim']:
                    a['clip'] = table.get(cid, {}).get(key, key)
                # the skin's mix clip between that Idle and this attack's clip (`mix`) and back (`mixEnd`): SpineAnimator.PlayAnimation
                # → TryApplyCustomMixAnimSettings plays it first when the clip playing now is the row's source and queues the asked
                # clip after it, so a swing from rest strikes that much later (server/sim/ai.js attackTiming, docs/rules/sim.md
                # 「일반 공격 타이밍」 스킨 믹스 클립)
                a.pop('mix', None)
                a.pop('mixEnd', None)
                # (a ThreePart attack plays its begin clip itself — ThreePartOneshotAnimation —, so its clip never follows Idle)
                clip, rows = a.get('clip') or a['anim'], (mixes.get(cid) or {}).get('mix') or []
                into = None if a.get('begin') else next((m for src, dst, m in rows if m and src == idle and dst == clip), None)
                if into:
                    a['mix'] = into
                    out = next((m for src, dst, m in rows if m and src == clip and dst == idle), None)
                    if out:
                        a['mixEnd'] = out
        # the clip a mode's attack leaves on the track (`end`: its `_endAnimKey`, renamed by the mode's pairs and the key table —
        # AbstractAnimatedAbility.OnCastEnd plays it after a swing shorter than the cooldown) and the skin's mix clips into each
        # mode's attack clip from another mode's attack or end clip (`mixFrom` {source clip: mix clip}): a mode switch in the
        # attack state leaves that clip playing, so the new mode's swing opens on the mix (ai.js attackTiming `from`,
        # docs/rules/sim.md 「일반 공격 타이밍」 스킨 믹스 클립)
        rows = (mixes.get(cid) or {}).get('mix') or []
        ends = (mixes.get(cid) or {}).get('ends') or {}
        clips = []
        for i, ab in enumerate(row.get('attack') or []):
            if ab:
                ab.pop('end', None)
                ab.pop('mixFrom', None)
            name = names[i] if i < len(names) else None
            pairs = (mixes.get(cid) or {}).get('pairs', {}).get(name) or {}
            hooked = lambda k: table.get(cid, {}).get(pairs.get(k, k), pairs.get(k, k))  # noqa: E731
            if ab and ab.get('anim') == '' and not ab.get('chan') and i == 0:
                # the Default mode's attack that plays no clip leaves its Idle on the track in the attack state (프라마닉스 더 프레리타):
                # a source only — a skill mode's clip-less attack holds the skill's own stance clip instead
                clips.append((None, hooked('Idle')))
                continue
            if not ab or not ab.get('anim'):
                clips.append(None)
                continue
            end = next((e for k, e in (ends.get(name) or {}).items() if k == ab['anim'] or pairs.get(k) == ab['anim']), None)
            clips.append((ab.get('clip') or ab['anim'], hooked(end) if end else None))
        for i, ab in enumerate(row.get('attack') or []):
            if not clips[i] or clips[i][0] is None or ab.get('begin'):
                continue
            own = clips[i]
            if own[1]:
                ab['end'] = own[1]
            other = {c for j, cj in enumerate(clips) if cj and j != i for c in cj if c} - set(own)
            into = {src: m for src, dst, m in rows if m and dst == own[0] and src in other}
            if into:
                ab['mixFrom'] = dict(sorted(into.items()))
        # its 「Die」 key per mode (dead_keys) → the clip the skin's key table plays for it (a key the table does not name
        # plays itself, as the attack keys above)
        if isinstance(row.get('die'), dict) and cid in read:
            row['die'] = {m: table.get(cid, {}).get(k, k) for m, k in row['die'].items()}
    enemies.update(old_enemies)
    tokens.update(old_tokens)
    out = {'ops': dict(sorted(ops.items())), 'enemies': dict(sorted(enemies.items())), 'tokens': dict(sorted(tokens.items()))}
    Path(args.out).write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':'), sort_keys=False) + '\n', encoding='utf-8')
    old = [*old_ops, *old_enemies, *old_tokens]
    print(f'{len(ops)} operators, {len(enemies)} enemies, {len(tokens)} summons → {args.out}'
          + (f'; read {", ".join(sorted(read))}, the other {len(old)} rows kept' if args.id else f'; kept from the earlier run: {", ".join(old)}' if old else ''))


if __name__ == '__main__':
    main()
