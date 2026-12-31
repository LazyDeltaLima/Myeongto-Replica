#!/usr/bin/env python3
"""The official projectiles of the operators' normal attacks, per attack mode, from the local client.

A mode's normal attack (the ability its UnitMode's `_attack` points at — `<id>/Modes/<mode>/Body/Attack`, a heal `Body/Heal`, a
fortress' `Body/Attack/RangedAttack`, 小满 S2's `Body/S2` …; pointed())
names its projectile prefab in `_projectileKey` on the ability MonoBehaviour; an attack ability without one deals its
hit at the strike (能天使's Default attack, 夕, 白面鸮's heal: no projectile — the client's attack event lands it). An
operator that blocks attacks the enemies it blocks with its `Body/Combat` ability instead (CombatState; 拉普兰德's has no
projectile while her Attack shoots `projectile_whitew_atk`). The projectile's movement is read as
tools/local-extract/enemy_projectiles.py reads the enemies' (AdvancedMovement `_speed`, ParacurveMovement — the horizontal
speed —, AttachToTarget …; OTHER: a movement behaviour it does not read). The sim (server/sim/ai.js opShot) flies an operator's shot by these numbers and the renderer
draws it over the same time (render/fx/speeds.js opProjSpeed). Writes tools/assets/local-op-projectiles.json, which
tools/build-data.mjs folds into data/chess.json / data/backups.json (`shot`):

  { "projectiles": { "projectile_silent": { "move": "PARACURVE", "speed": 5, "height": 1 }, … },
    "ops": { "char_140_whitew": { "modes": ["Default", "S2"],
                                  "attack": [ { "key": "projectile_whitew_atk", "mount": "MUZZLE" }, { … } ],
                                  "combat": [1, 1] } } }

`attack[i]` = the projectile of mode i's ranged (unblocked) attack, null when that attack has none, absent (no entry in
the list: None) when the mode has no attack ability read; `combat[i]` 1 = the mode has a blocked attack (`Body/Combat`,
a fortress' `Body/Attack/BlockedMeleeAttack`) without a projectile; `melee` = { mode i: { key, mount } } where a fortress'
blocked attack fires one of its own (号角 S2's `BlockedRangedAttack`); `drone` = { mode i: [{ key, mount }] } of a 驭械术师's attached drones (drones()), also on
a skill's entry (至简 S2 `Funnel_s2`); `signals` = { mode i: { ability: { key, mount, face, end | anim } } } the other abilities of
its attack group that shoot a projectile of their own (siblings(): 蕾缪安 S2's Aim, 涤火杰西卡 S3's ExtraBomb). `modes` is the prefab's `_modes` order, as
tools/local-extract/attack_timing.py writes it. `skills` = { skill prefabId: { key, mount, anim, combat } }: the projectile a skill's
own ability fires (battle/prefabs/[uc]skills.ab, the shallowest that names one) — the attack of a skill with no mode
of its own and no table duration fires it (能天使 S1's projectile_angel); `anim` = that ability's `_animKey` (absent when
it plays none), `combat` 1 = the prefab strikes a blocked enemy with an ability of its own that has no projectile
(号角 S1's `BlockedMeleeAttack`, clip Skill_1_A beside the shot's Skill_1_B).
`emits` = { buffKey: { key, mount | group, loop, mp, start } } on an operator's entry (its charpack's buffs: talents, modes) and
on a skill's (its prefab's buffs) — the buffs an ability holds and those it hands to its targets (BUFF_LISTS: 风絮 S2's
taraxa_s2[splash] in her attack's `_activeBuffs`) and the buffs their templates hand on (an AddBuff's `_buff`): the projectiles a
buff template shoots with an EmitProjectileUseAbilitySelector or an EmitProjectile node (buff_emits — the key in the buff's blackboard
`projectile`; 逻各斯 T1 logos_t_1's projectile_chr_logos_t from a random one of SPECIAL_0–5, S1 logos_s_1[kill]'s
projectile_chr_logos_s1_2 from the executed enemy's HIT point, `start` BUFF_OWNER; 无言为真's mantra_s_3[enemy_trigger] from the
holder's FOOT). A projectile record's `scatter` = the projectile its ScatteredProjectileHitBehaviour shoots on its reach (空弦 S1,
client_projectiles), whose record is read with it. A record's `radius` = the radius of the CircleCollider2D on its root
or a child (`Selector`, `Range`: what its hit behaviour overlaps — 新约能天使 S3's projectile_chr_angel2_s3_start 1.8,
涤火杰西卡 S3's projectile_chr_jesca2_s3_bomb/Selector 0.5), with `roff` [x, y] for a circle off the root's centre (波登可 S2's
spores) and `load` 'scale' / 'set' when a hit behaviour resizes that circle from its blackboard as the projectile is made
(its `_rangeToLoad`: × `projectile_range` for a `_scaleble` CircleRange, else that value — shared/tier1.js shotCollider), and
`cached` 1 when the abilities that fire it use the ATK of the shot (cached_flags);
a projectile with several different circles stops the run (collider_radii). An operator's modules add their parts'
buffs and projectiles to her entry (battle/prefabs/[uc]equips.ab, the roots battle_equip_table's parts name as `resKey`;
module_parts): their `emits` beside hers (hers win on one buff key — 逻各斯 CCR-Δ's logos_t_1 is the same key and
points) and their `named` (引星棘刺 ALC-Y's thorn2_e_003_deploy throws projectile_chr_thorn2_e003_s1 / _s2 / _s3 to a tile).
The summons' skills in data/ are read as `skills` rows too (token_skills: 白铁's 铁钳号·原型机 sktok_ironmn_pile3), with the
`mp` / `wait` + `pre` of their ability (skill_shots) — tools/build-data.mjs tokenSkillShots. A `skills` row's `face` = its
ability's facing flag when not 1 (skill_shots; 2 `_faceToDefault`: W S3, 莉瑟尔 S2). `named` on an operator's entry and a
skill's = the projectiles its abilities name (named_keys) and those its buffs' templates shoot to a tile (buff_emits TILE_EMIT:
机械师 S3's charge; an EmitProjectile to a blackboard's tile, `_targetPosFromBB`: 引星棘刺 ALC-Y's special unit), by key —
tools/build-data.mjs opShot `shot.named`.
`tokens` = { summon id: row }: the summons' own prefabs (pkgrps/btl_pfb_tokens_*.ab, token_entries) read as an operator's
(`modes`, `attack`, `combat` … — 打字机's projectile_chr_bgsnow_subbow, 流形's attacks none), with `talents` { talent number:
{ key, mount, mp, anim? } } of a talent's ability outside the modes that fires one (流形's split projectile_chr_mlyss_wtrman)
— tools/build-data.mjs tokenShot.

Usage (from the repo root; --client = an Arknights_Data folder, repeatable: the first client that has an operator's pack,
a skill or a projectile prefab decides it — by default the EN client, then the CN one for what the EN one lacks
(client_path.py); an operator or skill neither client has keeps the row of the earlier run, with its projectiles):
  .venv-extract/bin/python tools/local-extract/op_projectiles.py [--client <EN …/Arknights_Data>] [--client <CN …/Arknights_Data>] [--id char_…]…
--id reads only those operators, their skills and their summons (and the projectiles they fire), `--id token_…` only that
summon and its skills: every other row stays as the earlier run wrote it.
Everything read is (c) Hypergryph; only these names and numbers are kept.
"""
import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from char_points import token_files  # noqa: E402
from char_modes import load_tree, skills_tree, char_skill_prefabs, buff_templates, END_ABILITY, chess_records, body_id, TARGET_BUFF_KEYS  # noqa: E402
from client_path import clients, earlier, kept, kept_all, skills_of  # noqa: E402
from attack_timing import mode_paths, mode_pointers, under, pick, all_char_ids, chan_fields, charpack, FACE_FLAGS  # noqa: E402
import enemy_projectiles as ep  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'tools/assets/local-op-projectiles.json'

# a 要塞's attack group: its ranged children before the blocked and point-blank ones (号角 S2 RangedAttack before
# BlockedRangedAttack / SelfRangedAttack; ranged())
MELEE_NAME = re.compile(r'Melee|Blocked|Combat|Self', re.I)
# a 驭械术师's attached drone: its own ability beside the attack (`[Funnel]`, which the trait's buff triggers, TriggerAbility) or
# one of a MultiFunnelsNormalAttack's `_funnelActions` (荒芜拉普兰德's Default)
DRONE = re.compile(r'(^|/)(Funnel\d*|Funnel_s\d+)$')


def abilities(tree, base):
    """{path relative to the mode: (has an attack ability, its projectile key or '')} of the mode's attack abilities —
    a MonoBehaviour with an `_animKey` (an animated ability) or a `_projectileKey`."""
    out = {}
    for gp, d, _ in tree:
        if not gp.startswith(base + '/'):
            continue
        rel = gp[len(base) + 1:]
        if '_animKey' not in d and '_projectileKey' not in d:
            continue
        key = d.get('_projectileKey') if isinstance(d.get('_projectileKey'), str) else ''
        prev = out.get(rel)
        out[rel] = (True, (prev[1] if prev and prev[1] else key))
    return out


def drones(tree, base, default):
    """[projectile rec] of the mode's attached drones in order. A released drone's ability (cast once, its projectile stays on
    the target: `_waitForProjectileInvalid` in a skill mode — 卡达 S2, 耶拉 S2) is none: its kit runs it."""
    out, seen = [], set()
    for gp, d, _ in tree:
        key = d.get('_projectileKey')
        if not gp.startswith(base + '/') or gp in seen or not isinstance(key, str) or not key or not DRONE.search(gp[len(base):]):
            continue
        if not default and d.get('_waitForProjectileInvalid'):
            continue
        seen.add(gp)
        out.append((gp, shot_rec(key, d)))
    return [r for _, r in sorted(out, key=lambda x: x[0])]


def face_of(d):
    """{'face': n} of ability `d`'s facing flag when not 1 (attack_timing.py FACE_FLAGS as it writes them), {} without the fields."""
    face = next((i + 1 for i, f in enumerate(FACE_FLAGS) if d.get(f)), 0) if any(f in d for f in FACE_FLAGS) else 1
    return {'face': face} if face != 1 else {}


def siblings(tree, p, group, attack, key):
    """{ability name: shot rec + `end` | `anim`} of the other abilities of mode `p`'s attack group (the direct children of `group`, the
    GameObject its `_attack` points at) that shoot a projectile of their own beside the attack's (`attack` its path, `key` its
    projectile) — not an attached drone (drones()) nor a blocked blow (`melee`). `end`: a channel of its own, its
    ThreePartChannelingAnimation's end clip, whose OnAttack event the ability waits for (蕾缪安 S2's M2Attack/Aim beside its Normal);
    `anim`: the clip its `_animKey` plays in this mode (its `_replaceAnimPairs`) where it is not the attack's own ('' = it plays none:
    丰川祥子's RangedAlways) — 涤火杰西卡 S3's ExtraBomb Skill_3_Skill; neither: it leaves as the attack does (维伊's
    AttackWithMergeBall, 凯尔希·思衡托 S2's HealAlly). One that waits for no event stops the run."""
    pairs = {r['fromAnimKey']: r['toAnimKey'] for gp, d, _ in tree if gp == p for r in d.get('_replaceAnimPairs') or []}
    clip = lambda d: pairs.get(d.get('_animKey') or '', d.get('_animKey') or '')
    own = next((clip(d) for gp, d, _ in tree if gp == f'{p}/{attack}' and isinstance(d.get('_projectileKey'), str)), None)
    out = {}
    for gp, d, _ in tree:
        k = d.get('_projectileKey')
        rel = gp[len(p) + 1:] if gp.startswith(p + '/') else ''
        head, _, name = rel.rpartition('/')
        if not group or head != group or not isinstance(k, str) or not k or k == key or 'Funnel' in name or MELEE_NAME.search(name):
            continue
        if not d.get('_waitForAttackEvent'):
            raise SystemExit(f'{gp}: shoots {k} without waiting for its clip\'s event — read when it leaves')
        ch = chan_fields([x for g, x, _ in tree if g == gp])
        at = {'end': ch['end']} if ch and ch.get('end') else {} if clip(d) == own else {'anim': clip(d)}
        out[name] = {**shot_rec(k, d), **face_of(d), **at}
    return dict(sorted(out.items()))


def shot_rec(key, d):
    mount = ep.enum(ep.MOUNTS, d.get('_mountPointType')) if isinstance(d.get('_mountPointType'), int) else None
    return {'key': key, **({'mount': mount} if mount else {})}


def pointed(tree, p):
    """(attack, combat, group) of mode GameObject `p`: attack and combat each the (path relative to `p`, projectile key or '') of the ability that
    swings for its UnitMode's `_attack` / `_combat` (attack_timing.mode_pointers — the abilities the client attaches as the
    mode's attack and blocked attack, never found by name), the one attack_timing.pick times (a group's child:
    年's `Body/Attack/children/Attack_1`, 琳琅诗怀雅 S1 `Body/Trigger/Attack`, 蕾缪安 S2's `Body/M2Attack/Normal` beside its
    aimed shot), None when the field is empty or names no animated ability (EmptyAbility, an aura heal: the kit attacks); a
    `_combat` that is the `_attack` is None; `group` the path `_attack` points at ('' without one). A pointer that leads out of
    the mode stops the run, as in attack_timing."""
    ptrs = mode_pointers(tree, p)
    if ptrs is None:
        raise SystemExit(f'{p}: a mode without a UnitMode, or whose `_attack` / `_combat` lead out of it: read which ability attacks')
    cands = under(tree, p)
    at = {pid: (gp, d) for gp, d, pid in tree}

    shots = sorted((gp[len(p) + 1:], d['_projectileKey']) for gp, d, _ in tree
                   if gp.startswith(p + '/') and isinstance(d.get('_projectileKey'), str) and d['_projectileKey'])
    shots.sort(key=lambda x: (x[0].count('/'), x[0]))

    def below(rel):
        """the first projectile of the abilities below `rel` (the shallowest, then by name)"""
        return next((k for r, k in shots if r.startswith(rel + '/')), '')

    def one(ptr):
        a = pick(cands, ptr)
        pid = next((k for k, v in cands.by_pid.items() if v is a), None) if a is not None else None
        if pid is None:
            # a group whose children shoot without a clip of their own (寒檀 S2's L/M/RAttack): their projectile
            key = below(ptr[0]) if ptr else ''
            return (ptr[0], key) if key else None
        gp, d = at[pid]
        rel = gp[len(p) + 1:]
        key = d.get('_projectileKey')
        # an attack without a projectile of its own whose children shoot (荒芜拉普兰德's / 澄闪 S3's funnels): theirs
        return rel, (key if isinstance(key, str) and key else below(rel))
    a = one(ptrs['attack'])
    c = one(ptrs['combat']) if ptrs['combat'] and ptrs['combat'][1] != (ptrs['attack'] or (None, None))[1] else None
    return a, c, (ptrs['attack'] or ('',))[0]


def ranged(ab, attack, group):
    """(found, key) of the mode's unblocked attack — `attack` of pointed(), key '' = it has no projectile. A 要塞's attack
    group (`group`, the pointed GameObject, with children named for their range — 号角 `Body/Attack/RangedAttack`,
    `BlockedRangedAttack`, `SelfRangedAttack`, `BlockedMeleeAttack`) shoots with its ranged child: attack_timing.modes_entry
    times that one's clip too (`ranged`)."""
    if attack is None:
        return False, ''
    name = lambda r: r.rsplit('/', 1)[-1]
    # (the attack is a ranged child already: 丰川祥子's RangedMulti — her RangedAlways, which needs no target, is a sibling: siblings())
    if 'Ranged' in name(attack[0]) and not MELEE_NAME.search(name(attack[0])):
        return True, attack[1]
    kids = sorted((r for r in ab if r.startswith(group + '/') and r.count('/') == group.count('/') + 1 and 'Ranged' in name(r)),
                  key=lambda r: (bool(MELEE_NAME.search(name(r))), r))
    if kids:
        return True, ab[kids[0]][1]
    return True, attack[1]


# the buff lists of an ability whose templates buff_emits reads: those its owner holds (`_buffs`, `_passiveBuffs`) and those it
# hands to its targets (`_activeBuffs`: 风絮 S2's taraxa_s2[splash] on the unit her heal reaches, whose HIT point it leaves)
BUFF_LISTS = ('_buffs', '_passiveBuffs') + TARGET_BUFF_KEYS


def template_nodes(o):
    """Every action node of a buff template's event lists, nested ones too (an IfElse's branches, a loop's body), but not the
    actions an emitted projectile runs on its hit (an EmitProjectile's `_actions`) nor the template of a buff it hands on."""
    if isinstance(o, list):
        for v in o:
            yield from template_nodes(v)
    elif isinstance(o, dict):
        if '$type' in o:
            yield o
        for k, v in o.items():
            if k not in ('_actions', *HANDED_FIELDS) and isinstance(v, (dict, list)):
                yield from template_nodes(v)


# a node's field that holds a buff it hands on, with its own templateKey and blackboard: an AddBuff / CreateBuff's `_buff`, and
# the `_buffData` of the nodes that give one by data (机械师 S3: mcnist_s_3_projectile → _projectile_token → _projectile_real)
HANDED_FIELDS = ('_buff', '_buffData')


def handed(o):
    """The buffs a buff template hands on (HANDED_FIELDS: 无言为真's mantra_s_3[enemy] gives its holder mantra_s_3[enemy_trigger])."""
    for n in template_nodes(o):
        for f in HANDED_FIELDS:
            b = n.get(f)
            if isinstance(b, dict) and isinstance(b.get('templateKey'), str) and b['templateKey']:
                yield b


def emit_rec(n, bb, buff):
    """buff_emits' record of an emitting node `n` of buff `buff` (blackboard `bb`), or None for a node that is no such shot.
    EmitProjectileUseAbilitySelector (Nodes.EmitProjectileUseAbilitySelector.Execute): the projectile is the blackboard's
    `projectile`, else the node's `_projectileKey`; `_CreateProjectileInternal`: it leaves the start entity's point — a point of
    `_mountPointGroup` by its `loopType` (MountPointGroup.GetNextMountPoint: RANDOM = a battle-random one per projectile) when
    `_useMountPointGroup`, else `_mountPoint` —; the start entity is the source unless `_hookStartPoint` names `_startPointTarget`,
    written as `start`. EmitProjectile (Nodes.EmitProjectile.Execute, official client): the projectile is the blackboard's
    `projectile`, else `_projectileKey`; it leaves `_mountPoint` of the source (`_sourceType` BUFF_SOURCE: the buff's caster),
    or with `_useTargetAsStartPoint` of its target (`_targetType`, written as `start`: 无言为真's mantra_s_3[enemy_trigger] from the
    holder's FOOT); one that leaves a projectile, its root tile or a point of the blackboard is not read. An unknown mount name
    stops the run."""
    t = str(n.get('$type', ''))
    if t.endswith('+EmitProjectileUseAbilitySelector'):
        if n.get('_useProjectilePos'):
            return None
        group = n.get('_mountPointGroup') if n.get('_useMountPointGroup') else None
        names = list((group or {}).get('mountPoints') or []) if group else [n.get('_mountPoint')]
        start = {'start': n.get('_startPointTarget')} if n.get('_hookStartPoint') else {}
    elif t.endswith('+EmitProjectile'):
        if n.get('_useSourceProjectileAsStartPoint') or n.get('_startPosFromBB') or n.get('_emitOnRootTile'):
            return None
        if n.get('_useTargetAsStartPoint'):
            start = {'start': n.get('_targetType')}
        elif n.get('_sourceType') == 'BUFF_SOURCE':
            start = {}
        else:
            return None
        group, names = None, [n.get('_mountPoint')]
    else:
        return None
    key = bb.get('projectile') or n.get('_projectileKey')
    if not isinstance(key, str) or not key:
        return None
    bad = [m for m in names if m not in ep.MOUNTS]
    if bad or not names:
        raise SystemExit(f'{buff.get("buffKey")}: an {t.rsplit("+", 1)[-1]} with the mount(s) {bad or names!r} — read which point it leaves')
    # `mp`: the points' Entity.MountPointType values (the view's shotFrom takes them)
    return {'key': key, **({'group': names, 'loop': group.get('loopType')} if group else {'mount': names[0]}), 'mp': [ep.MOUNTS.index(m) for m in names], **start}


# a buff template's node that shoots a projectile to a tile, its `_projectileKey` (机械师 S3's mcnist_s_3_projectile_real: one of
# projectile_chr_mcnist_s3_token[_right / _up / _up_right / _down / _down_right] by the token's direction and side)
TILE_EMIT = '+EmitProjectileToTileUseSelector'


def buff_emits(items, templates):
    """({buffKey: {key, mount | group + loop, mp, start?}}, [projectile key]) of the buffs among `items` ([MonoBehaviour]) — and
    of the buffs their templates hand on (handed()): those whose template shoots with an EmitProjectileUseAbilitySelector or an
    EmitProjectile node (emit_rec; nested nodes too) — a buff with two different such nodes stops the run —, and the keys the
    TILE_EMIT nodes and the EmitProjectile nodes to a blackboard's tile (`_targetPosFromBB`) of their templates shoot (sorted;
    the row's `named`: a kit reads their records by key)."""
    out, tiles = {}, set()
    todo = [b for d in items for f in BUFF_LISTS for b in d.get(f) or [] if isinstance(b, dict)]
    seen = set()
    while todo:
        b = todo.pop(0)
        tk = b.get('templateKey')
        if (b.get('buffKey'), tk) in seen:
            continue
        seen.add((b.get('buffKey'), tk))
        bb = {x.get('key'): x.get('valueStr') for x in b.get('blackboard') or [] if isinstance(x, dict)}
        tpl = templates.get(tk) or {}
        recs = []
        for n in template_nodes(list(tpl.values())):
            if str(n.get('$type', '')).endswith(TILE_EMIT) and isinstance(n.get('_projectileKey'), str) and n['_projectileKey']:
                tiles.add(n['_projectileKey'])
            # an EmitProjectile to the tile its blackboard names (`_targetPosFromBB`: 引星棘刺 ALC-Y's thorn2_e_003_deploy, one
            # projectile per skill behind CheckSkillIndex — emit_rec reads none of them, they leave from BUFF_OWNER)
            tk2 = bb.get('projectile') or n.get('_projectileKey')
            if str(n.get('$type', '')).endswith('+EmitProjectile') and n.get('_targetPosFromBB') and isinstance(tk2, str) and tk2:
                tiles.add(tk2)
            rec = emit_rec(n, bb, b)
            if rec and rec not in recs:
                recs.append(rec)
        if len(recs) > 1:
            raise SystemExit(f'{b.get("buffKey")}: its template {tk} shoots {recs} — read which one is which')
        if recs:
            out[b.get('buffKey') or tk] = recs[0]
        todo += list(handed(list(tpl.values())))
    return out, sorted(tiles)


def op_entry(path, templates=None):
    return tree_entry(load_tree(path)[0], path, templates)


def tree_entry(tree, path, templates=None):
    """op_entry's row of a prefab's tree (an operator's charpack, or one summon's part of a tokens bundle: token_entries)."""
    modes = mode_paths(tree)
    if not modes:
        return None
    attack, combat, melee, drone, signals = [], [], {}, {}, {}

    def rec(p, key):
        d = next((d for gp, d, _ in tree if gp.startswith(p + '/') and d.get('_projectileKey') == key), {})
        return shot_rec(key, d)
    for i, p in enumerate(modes):
        if not p:
            raise SystemExit(f'{path}: a mode outside the file: read which ability attacks')
        ab = abilities(tree, p)
        a, c, group = pointed(tree, p)
        found, key = ranged(ab, a, group)
        attack.append((rec(p, key) if key else None) if found else 'none')
        # the blocked attack: the `_combat` ability, or a 要塞's blocked child in its attack group
        blocked = {r: k for r, (_, k) in ab.items() if group and re.match(re.escape(group) + r'/Blocked[^/]*$', r)}
        if c:
            blocked[c[0]] = c[1]
        combat.append(1 if any(not k and (r == (c or ('',))[0] or 'Melee' in r.rsplit('/', 1)[-1]) for r, k in blocked.items()) else 0)
        near = sorted({k for k in blocked.values() if k and k != key})
        if len(near) > 1:
            raise SystemExit(f'{path} {p}: blocked attacks with several projectiles {near}')
        if near:
            melee[str(i)] = rec(p, near[0])
        more = siblings(tree, p, group, a[0] if a else None, key)
        if more:
            signals[str(i)] = more
        ds = drones(tree, p, i == 0) if p else []
        if ds:
            drone[str(i)] = ds
    emits, tiles = buff_emits((d for _, d, _ in tree), templates or {})
    named = sorted({*named_keys(tree), *tiles})
    return {'modes': [p.split('/')[-1] if p else '?' for p in modes], 'attack': attack, 'combat': combat, **({'melee': melee} if melee else {}), **({'drone': drone} if drone else {}), **({'signals': signals} if signals else {}),
            **({'emits': emits} if emits else {}), **({'named': named} if named else {})}


# an ability's field that names a projectile prefab: `_projectileKey`, 维伊's ChargeAttack `_mergeProjectileKey`, 伊内丝 S3's
# `_extraProjectileKeys` (a list), 黑键's `_exProjectileKey`
NAMED_FIELD = re.compile(r'^_\w*[pP]rojectileKeys?$')


def named_keys(tree):
    """Every projectile key the abilities of a prefab's tree name (NAMED_FIELD, a string or a list of them), sorted — the modes'
    and those outside them (维伊's Trait/ChargeableGroup volley projectile_chr_veen / _merged / _s2 / _s2_merged, 琳琅诗怀雅's
    CommonAbilities/RandomGold projectile_chr_swire2_s_3, 伊内丝's recalled sentry projectile_chr_ines_guard_back): their records
    (`projectiles`) are what a kit reads the flight of a projectile its ability fires from (tools/build-data.mjs opShot `named`)."""
    out = set()
    for _, d, _ in tree:
        for f, v in d.items():
            if not NAMED_FIELD.match(f):
                continue
            for k in v if isinstance(v, list) else [v]:
                if isinstance(k, str) and k:
                    out.add(k)
    return sorted(out)


def emitted(d):
    """(projectile key, mount name) of the EmitProjectile node an ability's `_actions` runs at its strike (a top-level node of
    its SerializedState that shoots from the caster — `_sourceType` SOURCE, not from its target or a projectile: 冻河 S2's
    projectile_chr_tocka_s2 at Skill_2's OnAttack), or None. An unknown mount name stops the run."""
    acts = d.get('_actions')
    st = acts.get('SerializedState') if isinstance(acts, dict) else None
    if not isinstance(st, str) or 'EmitProjectile' not in st:
        return None
    for n in json.loads(st):
        if not isinstance(n, dict) or not str(n.get('$type', '')).endswith('+EmitProjectile'):
            continue
        key = n.get('_projectileKey')
        if (not isinstance(key, str) or not key or n.get('_sourceType') != 'SOURCE' or n.get('_useTargetAsStartPoint')
                or n.get('_useSourceProjectileAsStartPoint') or n.get('_startPosFromBB') or n.get('_emitOnRootTile')):
            continue
        mount = n.get('_mountPoint')
        if mount not in ep.MOUNTS:
            raise SystemExit(f'{key}: an EmitProjectile node with the mount {mount!r} — read which point it leaves')
        return key, mount
    return None


def summons(cids=None):
    """{summon id: [its data/ records]} (tokens.json and backups.json `tokens`, every season's too) — of the operators `cids`
    only when given (an owner is a chess id, its chess record's body, or a 선발 form `<charId>@…`)."""
    chess = {c.get('chessId'): body_id(c) for c in chess_records()}
    files = [ROOT / 'data/tokens.json', ROOT / 'data/backups.json', *sorted((ROOT / 'data/seasons').glob('*/tokens.json')),
             *sorted((ROOT / 'data/seasons').glob('*/backups.json'))]
    out = {}
    for path in files:
        if not path.exists():
            continue
        d = json.loads(path.read_text(encoding='utf-8'))
        recs = d.get('tokens') or {} if path.name == 'backups.json' else d
        for tid, t in recs.items():
            if not isinstance(t, dict):
                continue
            owners = {o.split('@')[0] if o.startswith('char_') else chess.get(o) for o in t.get('owners') or []}
            if cids is not None and not owners & set(cids):
                continue
            out.setdefault(tid, []).append(t)
    return out


def token_skills(recs):
    """{skill prefabId} of the summons `recs` (summons(): each variant's `skill` and `bySkill[i].skill`). A summon's skill that
    shoots (白铁's 铁钳号·原型机 sktok_ironmn_pile3, projectile_chr_ironmn_pile3 from its muzzle) is read as an operator's
    skill is (skill_shots, `tokens`)."""
    out = set()
    for t in (t for lst in recs.values() for t in lst):
        for v in [t, *(t.get('variants') or {}).values()]:
            for s in [v.get('skill'), *((a or {}).get('skill') for a in (v.get('bySkill') or {}).values())]:
                sid = (s or {}).get('prefabId') or (s or {}).get('skillId')
                if isinstance(sid, str) and sid:
                    out.add(sid)
    return out


# a summon's ability outside its modes that fires a projectile of its own: a talent's (流形's `Others/Direction/Talents/2`,
# its split's projectile_chr_mlyss_wtrman beside the SpawnTokenCommon)
TALENT = re.compile(r'(?:^|/)Talents/(\d+)$')


def token_entries(files, templates=None):
    """{summon id: its row} of {summon id: its pkgrps/btl_pfb_tokens_*.ab} (one bundle holds many): op_entry's row of its
    prefab (`modes`, `attack` … — the projectiles of its normal attacks, as an operator's), and `talents` { talent number:
    { key, mount, mp, anim? } } for a talent's ability outside the modes that fires one (TALENT). Any other ability outside
    the modes that names a projectile stops the run."""
    out, trees = {}, {}
    for tid, f in files.items():
        if f not in trees:
            trees[f] = load_tree(f)[0]
        sub = [x for x in trees[f] if x[0] == tid or x[0].startswith(tid + '/')]
        e = tree_entry(sub, f'{f} {tid}', templates)
        if e is None:
            continue
        talents = {}
        for gp, d, _ in sub:
            key = d.get('_projectileKey')
            if not isinstance(key, str) or not key or gp.startswith(tid + '/Modes/'):
                continue
            m = TALENT.search(gp)
            if not m:
                raise SystemExit(f'{tid}: {gp} fires {key} outside its modes — read what casts it')
            rec = shot_rec(key, d)
            anim = d.get('_animKey')
            talents[m.group(1)] = {**rec, 'mp': d.get('_mountPointType'), **({'anim': anim} if isinstance(anim, str) and anim else {})}
        if talents:
            e['talents'] = talents
        out[tid] = e
    return out


def skill_shots(C, wanted, templates=None, tokens=()):
    """({skill prefabId: {key, mount, anim, combat}}, {skill prefabId read}) of a client's skill bundle: a skill's own shot
    (battle/prefabs/[uc]skills.ab `<prefabId>/…` `_projectileKey`, or an EmitProjectile node of its `_actions` — emitted() —,
    the shallowest ability that names one, End… abilities aside) — what the attack of a skill without a mode of its own
    fires (能天使 S1's projectile_angel, 号角 S1's projectile_chr_horn_s1, 冻河 S2's projectile_chr_tocka_s2); tools/build-data.mjs
    opShot takes it for a skill without table duration. A summon's skill (`tokens`, token_skills: no skill_cast.py row times it)
    also carries what tools/build-data.mjs tokenSkillShots needs from its ability: `mp` the Entity.MountPointType number (the
    view's point), `wait` 0 + `pre` when it does not wait for its clip's OnAttack frame, and `tm` 1 when its `_timeMode` is 1
    (the ability's cooldown is its clip's length: 工程蓄水炮's sktok_weedy_token — what Ability.get_isReady waits for when
    温蒂's S3 calls it, Character.RemoteTrigSkill → BasicSkill.IsTriggerable). Every row carries `face`, the
    ability's facing flag when not 1 (attack_timing.py FACE_FLAGS as it writes them: 0 none set — it does not turn —,
    2 `_faceToDefault`, 3 `_faceToFront`, 4 `_faceToFirstCastTarget`; an ability without the fields is 1): the side of the
    model the shot leaves (shared/shotFlight.js shotEnds)."""
    found, read, bare, drone, buffs = {}, set(), set(), {}, {}
    for gp, d, _ in skills_tree(C):
        sid, _, rest = gp.partition('/')
        if sid not in wanted:
            continue
        read.add(sid)
        if any(d.get(f) for f in BUFF_LISTS):
            buffs.setdefault(sid, []).append(d)
        key = d.get('_projectileKey')
        if '_animKey' in d and not key and re.match(r'Blocked[^/]*$', rest):
            bare.add(sid)   # it strikes a blocked enemy without a projectile
        node = None if isinstance(key, str) and key else emitted(d)
        if node:
            key = node[0]
        if not isinstance(key, str) or not key or any(END_ABILITY.match(x) for x in rest.split('/') if x):
            continue
        if DRONE.search('/' + rest):
            drone.setdefault(sid, []).append(shot_rec(key, d))
            continue
        rank = (gp.count('/'), gp)
        if sid not in found or rank < found[sid][0]:
            mount = node[1] if node else ep.enum(ep.MOUNTS, d.get('_mountPointType')) if isinstance(d.get('_mountPointType'), int) else None
            anim = d.get('_animKey')
            # `face`: where the ability turns its unit as it fires, when not to its target (every skill's — shotEnds reads it)
            own = face_of(d)
            if sid in tokens:
                own = {**({'mp': ep.MOUNTS.index(mount)} if mount else {}), **own,
                       **({'wait': 0, 'pre': d.get('_preDelay') or 0} if d.get('_waitForAttackEvent') == 0 else {}),
                       **({'tm': 1} if d.get('_timeMode') == 1 else {})}
            found[sid] = (rank, {'key': key, **({'mount': mount} if mount else {}), **({'anim': anim} if isinstance(anim, str) and anim else {}), **own})
    out = {sid: {**v[1], **({'combat': 1} if sid in bare else {}), **({'drone': drone[sid]} if sid in drone else {})} for sid, v in found.items()}
    # a skill's buffs that shoot (buff_emits: 逻各斯 S1's logos_s_1[kill]; `named` the keys they shoot to a tile, 机械师 S3's
    # charge) — on its entry, which may have no shot of its own
    for sid, items in buffs.items():
        em, tiles = buff_emits(items, templates or {})
        if em or tiles:
            out[sid] = {**out.get(sid, {}), **({'emits': em} if em else {}), **({'named': tiles} if tiles else {})}
    return out, read


# a ScatteredProjectileHitBehaviour's serialized fields beside its `_projectileKey` (a HitBehaviour's selector and period: 空弦 S1's
# projectile_chr_archet_s1) — the other root behaviours that name a projectile (BounceHitBehaviour's kin, the enemies'
# `_defaultDirection` ones) have no `_selector`
SCATTER_FIELDS = {'_selector', '_intervalBbKey', '_onlyCheckHitWhenReachTarget', '_projectileKey'}


def cached_flags(trees, flags):
    """`flags` {projectile key: whether every ability that fires it has `_useCachedAtkOnly`} with the abilities of `trees` added.
    That field (RangedAttack / ProjectileToTileAbility NewDamageNode → ApplyCacheAtkDamageFromProjectile, official client) makes
    the damage the ATK its projectile was fired with, and the expected damage of its red number that ATK as it is
    (docs/rules/ui.md 「전투 화면 UI」 ④). A key fired both ways stops the run: the projectile's record cannot say it then."""
    for tree in trees:
        for gp, d, _ in tree:
            key = d.get('_projectileKey')
            if '_useCachedAtkOnly' not in d or not isinstance(key, str) or not key:
                continue
            on = bool(d['_useCachedAtkOnly'])
            if flags.setdefault(key, on) != on:
                raise SystemExit(f'{key}: fired with and without `_useCachedAtkOnly` ({gp}) — `cached` belongs on the shot, not on its projectile')
    return flags


def client_projectiles(C, keys):
    """{key: record} of the projectile prefabs among `keys` that a client has. A root with a movement behaviour this
    reader does not know (`_rotateToTarget` is the ProjectileMovement base's field — 丰川祥子's notes
    `projectile_chr_oblvns_talent`, 安洁莉娜 S2's `projectile_aglina_s2`) is no NONE (an effect carrier at its target,
    银灰's `projectile_svrash`): `move` OTHER, the flight not read (the sim keeps the kind's speed). A root with a
    ScatteredProjectileHitBehaviour (SCATTER_FIELDS; ScatteredProjectileHitBehaviour.EmitScatteredProjectile →
    BattleController.CreateProjectileFromProjectile, official client: on its reach it shoots that projectile from where it is at
    each enemy its selector picks) gets `scatter` = that projectile's key, whose record is read too (空弦 S1's
    projectile_chr_archet_s1 → projectile_chr_archet_s1_2). Two of them on one root stop the run. Each record gets its
    collider's `radius` / `roff` (with_radius)."""
    allp = ep.projectiles(C)
    rotate, scatter, circles = set(), {}, {}
    for f in ep.bundles(C, 'battle/prefabs/[[]uc[]]projectiles.ab').values():
        circles.update(collider_radii(f))
        for gp, d, _ in load_tree(f)[0]:
            if '/' in gp:
                continue
            if '_rotateToTarget' in d:
                rotate.add(gp)
            if SCATTER_FIELDS <= set(d) and isinstance(d['_projectileKey'], str) and d['_projectileKey']:
                scatter.setdefault(gp, set()).add(d['_projectileKey'])
    want = {k for k in keys if k in allp}
    for k in sorted(want & set(scatter)):
        if len(scatter[k]) > 1:
            raise SystemExit(f'{k}: several ScatteredProjectileHitBehaviours {sorted(scatter[k])} — read which one fires when')
        want |= {s for s in scatter[k] if s in allp}
    out = {}
    for k in want:
        r = allp[k]
        if r['move'] == 'NONE' and k in rotate:
            r = {**r, 'move': 'OTHER'}
        if k in scatter:
            r = dict(sorted({**r, 'scatter': next(iter(scatter[k]))}.items()))
        out[k] = with_radius(k, r, circles.get(k))
    return out


def collider_radii(f):
    """{projectile key: [(radius, x offset, y offset)]} of the enabled CircleCollider2Ds of each prefab of bundle `f`, on its root
    or a child (`Selector`, `Range`, `Selector/Selector0`), scaled by their GameObjects' local scales up to the root (a circle by
    the larger of x / y, as Unity does) — the circle the projectile's hit behaviour overlaps the units with (MathUtil.CheckDistance
    against the unit's own collider: shared/tier1.js shotRecord `radius`) — and how the projectile sizes it as it is made
    (official client: HitBehaviour.Init / AuraHitBehaviour.Init → Range.Reset → CircleRange.InitCollidersIfNot): a circle
    whose GameObject's CircleRange is some hit behaviour's `_rangeToLoad` gets 'scale' (`_scaleble`: radius = the
    blackboard's `projectile_range` × this radius) or 'set' (radius = that value, this one unused); None for a circle no hit
    behaviour loads (kept as drawn). Each entry: (radius, x offset, y offset, load)."""
    import aklz4  # noqa: F401  (registers the LZ4AK decoder)
    import UnityPy
    env = UnityPy.load(str(f))
    name, father, scale, go_of_tr = {}, {}, {}, {}
    cols, ranges, loaded = [], {}, set()
    for o in env.objects:
        t = o.type.name
        if t == 'GameObject':
            name[o.path_id] = o.read_typetree().get('m_Name')
        elif t == 'Transform':
            d = o.read_typetree()
            g = d['m_GameObject']['m_PathID']
            go_of_tr[o.path_id] = g
            father[g] = d['m_Father']['m_PathID']
            sc = d.get('m_LocalScale') or {}
            scale[g] = (abs(sc.get('x', 1)), abs(sc.get('y', 1)))
        elif t == 'CircleCollider2D':
            cols.append(o)
        elif t == 'MonoBehaviour':
            try:
                d = o.read_typetree()
            except Exception:
                continue
            if '_scaleble' in d:   # a CircleRange (its fields: `_extendable`, `_scaleble`)
                ranges[d['m_GameObject']['m_PathID']] = (o.path_id, d['_scaleble'])
            r = d.get('_rangeToLoad')
            if isinstance(r, dict) and r.get('m_PathID'):
                loaded.add(r['m_PathID'])
    out = {}
    for o in cols:
        d = o.read_typetree()
        if not d.get('m_Enabled', 1):
            continue
        g = d['m_GameObject']['m_PathID']
        sx, sy, root = 1.0, 1.0, g
        while root is not None:
            a, b = scale.get(root, (1, 1))
            sx, sy = sx * a, sy * b
            up = father.get(root)
            if not up:
                break
            root = go_of_tr.get(up)
        off = d.get('m_Offset') or {}
        rng = ranges.get(g)
        load = ('scale' if rng[1] else 'set') if rng and rng[0] in loaded else None
        out.setdefault(name.get(root), []).append((round(d['m_Radius'] * max(sx, sy), 3), round(off.get('x', 0) * sx, 3), round(off.get('y', 0) * sy, 3), load))
    return out


def with_radius(key, r, circles):
    """Record `r` of projectile `key` with its collider's `radius` (and `roff` [x, y] off the root's centre, `load` 'scale' / 'set'
    when a hit behaviour loads it: shared/tier1.js shotCollider), from collider_radii's `circles` of it; unchanged without one.
    Several different circles stop the run (read which one its hit behaviour uses)."""
    c = sorted(set(circles or []), key=repr)
    if not c:
        return r
    if len(c) > 1:
        raise SystemExit(f'{key}: several CircleCollider2Ds {c} — read which one its hit behaviour overlaps (op_projectiles.py collider_radii)')
    rad, dx, dy, load = c[0]
    return dict(sorted({**r, 'radius': rad, **({'roff': [dx, dy]} if dx or dy else {}), **({'load': load} if load else {})}.items()))


def module_parts(cids):
    """{charId: [part resKey]} of the operators `cids`' modules (uniequip_table charEquip → battle_equip_table phases' parts):
    the roots of battle/prefabs/[uc]equips.ab a module adds to her (引星棘刺 ALC-Y's thorn2_equip_2_2_p2 / _2_3_p2, whose
    PassiveBuffAbility holds thorn2_e_003_deploy)."""
    excel = ROOT / '.cache/gamedata/excel'
    try:
        uni = json.loads((excel / 'uniequip_table.json').read_text(encoding='utf-8'))
        battle = json.loads((excel / 'battle_equip_table.json').read_text(encoding='utf-8'))
    except OSError as err:
        raise SystemExit(f'{err}: the module tables (node tools/build-data.mjs downloads them into .cache/gamedata/excel/)')
    out = {}
    for cid in cids:
        keys = []
        for eid in (uni.get('charEquip') or {}).get(cid) or []:
            for ph in (battle.get(eid) or {}).get('phases') or []:
                for part in ph.get('parts') or []:
                    k = part.get('resKey')
                    if isinstance(k, str) and k and k not in keys:
                        keys.append(k)
        if keys:
            out[cid] = keys
    return out


def equip_roots(C, want):
    """{part resKey: [(GameObject path, MonoBehaviour, …)]} of the roots `want` a client's battle/prefabs/[uc]equips.ab has."""
    out = {}
    if not want:
        return out
    for f in ep.bundles(Path(C), 'battle/prefabs/[[]uc[]]equips.ab').values():
        for x in load_tree(f)[0]:
            root = x[0].split('/')[0]
            if root in want:
                out.setdefault(root, []).append(x)
    return out


def add_modules(e, parts):
    """Operator row `e` with what her modules' parts `parts` ([(their equip_roots rows, the buff templates of that client)])
    shoot: their buffs' `emits` beside hers (hers win on one buff key) and the keys their abilities name or their buffs
    throw to a tile in her `named`."""
    emits, named = dict(e.get('emits') or {}), set(e.get('named') or [])
    for rows, templates in parts:
        em, tiles = buff_emits((d for _, d, _ in rows), templates)
        for k, v in em.items():
            emits.setdefault(k, v)
        named |= {*named_keys(rows), *tiles}
    if emits:
        e['emits'] = emits
    if named:
        e['named'] = sorted(named)
    return e


def scatter_keys(keys, recs):
    """The scattered projectiles (`scatter`, client_projectiles) of the records `recs` of `keys`: kept with them."""
    return {recs[k]['scatter'] for k in keys if isinstance(recs.get(k), dict) and isinstance(recs[k].get('scatter'), str)}


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--client', action='append', help='an Arknights_Data folder (repeatable; default: EN, then CN — client_path.py)')
    ap.add_argument('--out', default=str(OUT))
    ap.add_argument('--id', action='append', default=[], help='only this operator, or this summon (token_…; repeatable): every other row stays as the earlier run wrote it')
    args = ap.parse_args()
    # (--id token_…: that summon's row and its skills only; an operator's id reads the operator and its summons)
    cids = [i for i in args.id if not i.startswith('token_')] if args.id else all_char_ids()
    prefabs = char_skill_prefabs()
    wanted = skills_of(cids, prefabs) if args.id else {sid for lst in prefabs.values() for sid in lst if isinstance(sid, str)}
    owned = summons(cids if args.id else None)
    if args.id:
        owned.update({t: v for t, v in summons().items() if t in args.id})
    tokens = token_skills(owned)   # their summons' skills too (白铁's 铁钳号·原型机)
    wanted |= tokens
    # and the summons' own prefabs (their normal attacks, a talent's projectile: token_entries)
    token_ids = sorted(t for t in owned if t.startswith('token_'))
    order = clients(args.client)
    ops, read, skills, skills_read, toks = {}, set(), {}, set(), {}
    # her modules' parts (module_parts), each from the first client that has it, with that client's buff templates
    equips, parts = module_parts(cids), {}
    cached = {}   # cached_flags of the abilities read this run
    for client in order:
        n_ops, n_skills, n_toks = len(ops), len(skills), len(toks)
        templates = buff_templates(client)
        for k, rows in equip_roots(client, {k for ks in equips.values() for k in ks} - set(parts)).items():
            parts[k] = (rows, templates)
        for cid in cids:
            f = None if cid in read else charpack(client, cid)
            if f is None:
                continue
            read.add(cid)
            e = op_entry(f, templates)
            cached_flags([load_tree(f)[0]], cached)
            if e:
                ops[cid] = e
        shots, sread = skill_shots(Path(client), wanted - skills_read, templates, tokens)
        skills.update(shots)
        skills_read |= sread
        cached_flags([[x for x in skills_tree(Path(client)) if x[0].partition('/')[0] in sread]], cached)
        files = token_files(client, [t for t in token_ids if t not in toks])
        toks.update(token_entries(files, templates))
        cached_flags([[x for x in load_tree(f)[0] if x[0].partition('/')[0] in files] for f in sorted(set(files.values()))], cached)
        print(f'{client}: {len(ops) - n_ops} operators, {len(skills) - n_skills} skill shots, {len(toks) - n_toks} summons')
    for cid in sorted(set(cids) - read):
        print('missing', cid, file=sys.stderr)
    for cid, e in ops.items():
        add_modules(e, [parts[k] for k in equips.get(cid, []) if k in parts])
    for e in [*ops.values(), *toks.values()]:   # JSON: a mode with no attack ability read is null in the list too, told apart by `none`
        e['none'] = [i for i, a in enumerate(e['attack']) if a == 'none']
        e['attack'] = [None if a == 'none' else a for a in e['attack']]
        if not e['none']:
            del e['none']
        if not any(e['combat']):
            del e['combat']
    prev = earlier(args.out)
    shot_keys = lambda o, s: ({a['key'] for e in o.values() for a in [*e['attack'], *(e.get('melee') or {}).values(), *(x for l in (e.get('drone') or {}).values() for x in l),
                                                                    *(e.get('emits') or {}).values(), *(e.get('talents') or {}).values()] if isinstance(a, dict)}
                              | {k for e in o.values() for k in e.get('named') or []}
                              | {a['key'] for v in s.values() for a in [v, *(v.get('drone') or []), *(v.get('emits') or {}).values()] if a.get('key')}
                              | {k for v in s.values() for k in v.get('named') or []})
    fresh = shot_keys({**ops, **toks}, skills)  # the projectiles of the rows read this run
    if args.id:
        old_ops, old_skills = kept_all(prev.get('ops') or {}, read), kept_all(prev.get('skills') or {}, skills_read)
        old_toks = kept_all(prev.get('tokens') or {}, toks)
    else:
        old_ops, old_skills = kept(prev.get('ops') or {}, read, cids), kept(prev.get('skills') or {}, skills_read, wanted)
        old_toks = kept(prev.get('tokens') or {}, toks, token_ids)
    ops.update(old_ops)
    skills.update(old_skills)
    toks.update(old_toks)
    keys = shot_keys({**ops, **toks}, skills)
    old_p = prev.get('projectiles') or {}
    keys |= scatter_keys(keys, old_p)   # a kept projectile's scattered one
    # an --id run reads only its rows' projectiles again; the others keep the earlier run's records
    projectiles = {k: v for k, v in old_p.items() if k in keys and k not in fresh} if args.id else {}
    read_p = {}
    for client in order:
        read_p.update(client_projectiles(Path(client), (fresh if args.id else keys) - set(read_p)))
    projectiles.update({k: {**r, 'cached': 1} if cached.get(k) else r for k, r in read_p.items()})
    keys |= set(read_p)   # (with the scattered ones client_projectiles read)
    # a key no client has: the earlier run's record (a kept row's), else no movement
    projectiles.update({k: old_p.get(k, {'move': 'NONE', 'speed': 0}) for k in keys - set(projectiles)})
    out = {'projectiles': dict(sorted(projectiles.items())), 'ops': dict(sorted(ops.items())), 'skills': dict(sorted(skills.items())),
           'tokens': dict(sorted(toks.items()))}
    Path(args.out).write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    old = [*old_ops, *old_skills, *old_toks]
    print(f'{len(ops)} operators, {len(skills)} skill shots, {len(toks)} summons, {len(projectiles)} projectiles → {args.out}'
          + (f'; read {", ".join(sorted(read))}, the other {len(old)} rows kept' if args.id else f'; kept from the earlier run: {", ".join(old)}' if old else ''))


if __name__ == '__main__':
    main()
