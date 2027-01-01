#!/usr/bin/env node
// Where an operator's shot leaves its model: the mount point's spot at the moment the shot is fired, per attack mode.
//
// The official projectile starts at the shooter's mount point (`RangedAttack._GetMountPoint`: the `_mountPointType` of the
// mode's attack, MUZZLE or a special point — data/chess.json `shot.*.mount`) and its flight time is the board distance from
// there to the target's hit point over `_speed` (`BasicMovement.OnInit` / `ParacurveMovement.OnInit`: both points'
// `mapPositionV3`). Those points are Transforms of the battle model that follow a Spine bone (a BoneFollower; the bone's name
// is in tools/assets/local-char-points.json), so where the point is when the shot leaves is where that bone is in the mode's
// attack clip at its strike. The spot saved in the prefab is not that: it is the pose the model was saved in, often the Idle
// frame and for a quarter of the operators behind the model or at its feet (能天使's F_Muzzle is (−144, 76) in Idle and
// (118, 163) at her attack's OnAttack frame).
//
// A skill's own shot (`shot.skills[i]` / `shot.throws[i]` with `clip` / `at`, build-data throwClip) leaves in its ability's clip.
// So this script poses each shooter's default model (the battle Spine Front / Back that tools/fetch-assets.mjs downloads from
// the public fexli/ArknightsResource repository, docs/ASSETS.md — not the local client) in every attack clip that fires a flying shot, at the clip time the
// strike lands (server/sim/ai.js attackTiming: the OnAttack frame `hit`, else the end of the clip; `_preDelay` when the ability
// does not wait for the event), and writes the bone's spot in skeleton units (y up, the Front model facing right) to
// tools/assets/op-mount-poses.json:
//   { <spine id>: { "<clip>@<clip seconds>": { muzzle | sp<N>: { F?: [x, y], B?: [x, y], D?: [x, y] } } } }
// Each side is posed in the clip that side plays, at that clip's own strike (shotSides): the Back skeleton's OnAttack frame may
// be another, a unit facing down may play the ability's down clip (on the Front skeleton) — so a row holds the sides that
// need that clip and time (F the Front skeleton's, B the Back one's, D a three-faced summon's Down one's). tools/build-data.mjs reads it into
// the shots' `from` (opMounts).
//
// The target's end of the flight is its hit point (`Entity.hitMountPoint`). For an enemy whose hit point follows a bone
// (tools/assets/local-enemy-bindings.json `points.hit.*.bone`: 守墓石像, “斩胄之剑”, “破胄之锤”) the client reads the bone
// live; the data takes where it stands in the first frame of each attack mode's attack clip (the stance between swings),
// written under the enemy's prefab key as `"<clip>@0": { hit: { F: [x, y] } }` (an enemy model has one skeleton) and read
// by build-data's enemyHitAt. An enemy's own flying shots (data/enemies.json `proj` / `projModes`, a DuoRangedAttack's second
// one `attackAnim…duo.mount`) leave their point at the strike of each attack clip as an operator's do: written under its
// prefab key as `"<clip>@<clip seconds>": { muzzle | sp<N>: { F: [x, y] } }` (enemyShotPoses) and read by build-data's
// enemyShotFroms; so do its skills' shots (`skills[i].proj`) at the strike of their cast's clip (enemySkillShotPoses,
// build-data enemySkillShotFroms — a fixed-direction one in each way's clip at each spell, fixedShotPoses), and its talents' (`talentProj`, the death blasts that stay where they are made too) in the first frame of its attack clip (enemyTalentShotPoses,
// build-data enemyTalentShotFroms). It reads data/ (the shots and attack clips build-data wrote), so the order after a change is
// build-data → this → build-data. Any shooter it cannot pose (no point record, no such bone or clip, no skeleton on disk)
// stops it with the list.
//
// Usage (repo root, after `npm run assets`): node tools/assets/mount-poses.mjs

import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { multiHitTimes } from '../../server/sim/ai.js';
import { pointSides } from '../../public/js/render/fxpoints.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const MOUNT_POSES_FILE = 'tools/assets/op-mount-poses.json';
const POINTS_FILE = 'tools/assets/local-char-points.json';
const ENEMY_POINTS_FILE = 'tools/assets/local-enemy-bindings.json';

/** The model point a shot's `mount` names (char_points.py keys), or null for one not on the model. */
export function mountKey(mount) {
  if (mount === 'MUZZLE') return 'muzzle';
  const m = /^SPECIAL_(\d+)$/.exec(String(mount));
  return m ? `sp${m[1]}` : null;
}

/** A shot record that flies from a model point (not GROUND: it leaves the feet). */
export function fliesFromPoint(s) {
  return !!s && typeof s.key === 'string' && Number(s.speed) > 0 && s.mount !== 'GROUND';
}

/**
 * An attack mode's shot that leaves a model point: one that flies from it (fliesFromPoint), or one whose movement the extract
 * does not read (`move` OTHER, no speed) — a kit flies it from there itself (丰川祥子's notes, op-oblvns.js spawnNote).
 */
export const leavesPoint = (s) => fliesFromPoint(s) || (!!s && typeof s.key === 'string' && s.move === 'OTHER' && !!mountKey(s.mount));

/**
 * The clip and clip time a flying shot of an attack record leaves at (ai.js attackTiming in clip seconds): a 要塞's ranged
 * swing (`ranged`) fires it; the strike is the OnAttack frame (`hit`, the end of the clip without one), or `_preDelay` when the
 * ability does not wait for the event (`wait` 0). A record with a key-table `speed` (build-data opAttackAnim: `dur` the clip
 * ÷ it, `hit` the frame ÷ its square) is turned back into clip seconds. `side`: 'back' the strike on the Back skeleton, 'down' the
 * one of the ability's facing-down clip, where the record holds another (`faces`, build-data clipFaces; `clip` stays the
 * record's own: sideClips names what that side plays). null without a clip.
 */
export function shotClipAt(anim, side = null) {
  const own = anim?.ranged ?? anim;
  if (!own || typeof own.clip !== 'string' || !(own.dur > 0)) return null;
  const f = side === 'back' ? own.faces?.back : side === 'down' && own.faces?.down ? { hit: own.faces.down.hit } : null;
  const a = f ? { ...own, ...f } : own;
  const s = a.speed > 0 ? a.speed : 1, len = a.dur * s;
  const t = a.wait === 0 ? Math.min(a.pre > 0 ? a.pre * s * s : 0, len) : Number.isFinite(a.hit) ? a.hit * s * s : len;
  return { clip: a.clip, t: Math.round(t * 1e6) / 1e6 };
}

/** The pose key of a clip time ("Attack@0.3"). */
export const poseKey = (clip, t) => `${clip}@${Math.round(t * 1000) / 1000}`;

/**
 * The clips an ability plays in place of `clip` by its unit's facing (`AbstractAnimatedAbility.GetAnimKey`: down, up, else
 * `_animKey`): `up` the Back skeleton's facing-up clip, `downs` the Front skeleton's facing-down ones as [by, clip] in the order they
 * win — of the mode its skill's buff switches to when it faces down (`downMode`: the same ability under that mode's key), then
 * the ability's own — with `by` 'face' as the unit faces, 'deploy' as it was deployed, 'deploy+face' either. `role` / `backRole`: the
 * manifest's roles of the attack or skill on the Front / Back skeleton (data/assets.json `anims`). build-data clipFaces reads the
 * times of the same clips.
 */
export function sideClips(clip, role, backRole) {
  const up = backRole?.up && backRole.loop === clip && typeof backRole.up === 'string' ? backRole.up : null;
  const dm = role?.downMode;
  const downs = [...(dm ? [dm.swap?.[clip], dm.down?.map?.[clip], role.loop === clip ? dm.loop : null].map((n) => [dm.by, n]) : []), [role?.down?.by, role?.down?.map?.[clip]]];
  return { up, downs: downs.filter(([, n]) => !!n) };
}

/**
 * The clip and time each other side of the model lets a shot go at, beside the Front one's `at` { clip, t } → { B?, D? }: B on the Back
 * skeleton (absent when `model` has none or it lacks the clip), D in the facing-down clip on the Front skeleton with `by` (sideClips),
 * or in the same clip on the Down skeleton of a three-faced summon (`on` 'D', `by` 'third': shared/faceTurn.js facesDown).
 * `times` { back?, down? }: where that side's strike differs. `model` = { front, back?, down? } of data/assets.json (their `animations`).
 */
function shotSides(at, times, model, role, backRole, where) {
  if (!at || !model) return {};
  const { up, downs } = sideClips(at.clip, role, backRole);
  const out = {}, side = (clip, t) => ({ clip, t, key: poseKey(clip, t) });
  const b = up ?? at.clip;
  if (model.back?.animations?.[b] > 0) out.B = side(b, times?.back ?? at.t);
  const has = downs.filter(([, n]) => model.front?.animations?.[n] > 0);
  if (has.length) {
    const clips = new Set(has.map(([, n]) => n)), by = new Set(has.flatMap(([w]) => String(w).split('+')));
    if (clips.size > 1 && by.size > 1) throw new Error(`${where}: facing-down clips ${[...clips].join(' / ')} by ${[...by].join(' / ')} — which one plays is not modelled (shotSides)`);
    out.D = { ...side(has[0][1], times?.down ?? at.t), by: ['deploy', 'face'].filter((w) => by.has(w)).join('+') };
    if (!out.D.by) throw new Error(`${where}: a facing-down clip by ${[...by].join(' / ')} — not modelled (shotSides)`);
  }
  if (model.down?.animations?.[at.clip] > 0) {
    if (out.D) throw new Error(`${where}: a facing-down clip and a Down model — which one shows is not modelled (shotSides)`);
    out.D = { ...side(at.clip, at.t), on: 'D', by: 'third' };
    if (model.down.hits?.[at.clip]?.[0] !== model.front.hits?.[at.clip]?.[0]) throw new Error(`${where}: the Down model strikes in ${at.clip} at another time than the Front one — the shot's time is not modelled (shotSides)`);
  }
  return out;
}

/** The pose entry's time fields of an attack record's shot (shotClipAt): the Front side's `clip` / `t` / `key`, and `sides` (shotSides). */
function animPose(anim, model, role, backRole, where) {
  const at = shotClipAt(anim);
  return { clip: at?.clip ?? null, t: at?.t ?? null, key: at ? poseKey(at.clip, at.t) : null,
    sides: shotSides(at, at && { back: shotClipAt(anim, 'back').t, down: shotClipAt(anim, 'down').t }, model, role, backRole, where) };
}

/** The same of a shot that names the clip and time it leaves at (`clip` / `at`, and `atBy` { back?, down? } where a side's differs: build-data throwClip). */
function ownPose(s, model, role, backRole, where) {
  const at = s.clip ? { clip: s.clip, t: s.at } : null;
  return { clip: at?.clip ?? null, t: at?.t ?? null, key: at ? poseKey(at.clip, at.t) : null, sides: shotSides(at, s.atBy, model, role, backRole, where) };
}

/** The skeleton side `side` of a pose entry's `sides` is posed on: the Back one for B, the Front one (its facing-down clip) or the Down one for D. */
const poseOn = (side, s) => s.on ?? (side === 'D' ? 'F' : side);

/**
 * The posed spots of entry `p` (shotPoses / tokenShotPoses) in the table's rows of its model: { F, B?, D? }, or null when one of
 * them is not there (the table is older than the shots or clips).
 */
export function posedSides(rows, p) {
  const F = p.key && p.point ? rows?.[p.key]?.[p.point]?.F : null;
  if (!F) return null;
  const out = { F };
  for (const side of ['B', 'D']) {
    const s = p.sides?.[side];
    if (!s) continue;
    out[side] = rows[s.key]?.[p.point]?.[poseOn(side, s)];
    if (!out[side]) return null;
  }
  return out;
}

/**
 * The attached drones' shot records of `shot` (a mode's `drone`) as [record, the record of the mode it is in, its skill index
 * or -1] — they leave as the mode's strike does. Both this table and build-data opMounts walk them in this order.
 */
export const droneRecs = (shot) => [shot.base, ...(Array.isArray(shot.skills) ? shot.skills : [])]
  .flatMap((s, i) => (Array.isArray(s?.drone) ? s.drone.map((d) => [d, s, i - 1]) : []));

/** The shot records of `shot` that the other abilities of a mode's attack group fire (a mode's `signals`: 蕾缪安 S2's Aim) as [record, skill index or -1, name]; order as droneRecs. */
export const signalRecs = (shot) => [shot.base, ...(Array.isArray(shot.skills) ? shot.skills : [])]
  .flatMap((s, i) => Object.entries(s?.signals ?? {}).map(([name, d]) => [d, i - 1, name]));

/**
 * Every (spine id, pose key, point key) a unit's flying shots need: [{ spine, key, point, clip, t, sides, where }] — `clip` / `t` /
 * `key` the Front skeleton's, `sides` the Back one's and the facing-down clip's (shotSides). `shot` / `attackAnim` as
 * data/chess.json has them; a skill entry null keeps the Default mode's. `model`: the spine record of data/assets.json `chars`.
 */
export function shotPoses(spine, shot, attackAnim, where = spine, model = null) {
  const out = [];
  if (!shot || typeof shot !== 'object') return out;
  const skills = Array.isArray(shot.skills) ? shot.skills : [];
  // the roles whose clips skill `i` (−1 the Default mode) plays: its own, the attack's when it swings by the Default record
  const roles = (i, own) => (i >= 0 && own ? [model?.front?.anims?.skills?.[String(i)], model?.back?.anims?.skills?.[String(i)]] : [model?.front?.anims?.attack, model?.back?.anims?.attack]);
  const pose = (s, i, label) => {
    const rec = i >= 0 ? attackAnim?.skills?.[i] : null;
    // (`clip`: a skill's own shot, build-data throwClip)
    return s?.clip ? ownPose(s, model, ...roles(i, true), label) : animPose(rec ?? attackAnim?.base, model, ...roles(i, !!rec), label);
  };
  for (const [s, i, label] of [[shot.base, -1, 'base'], ...skills.map((s, i) => [s, i, `skill ${i}`])]) {
    if (!leavesPoint(s)) continue;
    const w = `${where} ${label} (${s.mount})`;
    out.push({ spine, point: mountKey(s.mount), ...pose(s, i, w), where: w });
  }
  // a timed skill's own throw carries the clip and time it leaves at (build-data throwClip)
  for (const [i, s] of (Array.isArray(shot.throws) ? shot.throws : []).entries()) {
    if (!fliesFromPoint(s)) continue;
    const w = `${where} throw ${i} (${s.mount})`;
    out.push({ spine, point: mountKey(s.mount), ...ownPose(s, model, ...roles(i, true), w), where: w });
  }
  for (const [d, s, i] of droneRecs(shot)) {
    if (!fliesFromPoint(d)) continue;
    const w = `${where} drone (${d.mount})`;
    out.push({ spine, point: mountKey(d.mount), ...pose(s, i, w), where: w });
  }
  for (const [s, i, name] of signalRecs(shot)) {
    if (!leavesPoint(s)) continue;
    const w = `${where} ${name} (${s.mount})`;
    out.push({ spine, point: mountKey(s.mount), ...pose(s, i, w), where: w });
  }
  // a buff's projectile from the unit (`emits`, build-data opShot; not one that leaves another unit, `start`): each of its points
  // in each attack mode's clip at the strike (`skill` −1 the Default mode) — 逻各斯 T1 leaves as one of his attacks strikes. Last:
  // build-data opMounts reads the entries before these in order
  for (const [bk, e] of Object.entries(shot.emits && typeof shot.emits === 'object' ? shot.emits : {})) {
    if (e?.start || !(Number(e?.speed) > 0) || !Array.isArray(e.points)) continue;
    const modes = [-1, ...(Array.isArray(attackAnim?.skills) ? attackAnim.skills.keys() : [])];
    e.points.forEach((pt, idx) => modes.forEach((i) => {
      if (pt.mount === 'GROUND') return;
      const w = `${where} ${bk} ${i >= 0 ? `skill ${i}` : 'base'} (${pt.mount})`;
      out.push({ spine, point: mountKey(pt.mount), ...pose(null, i, w), where: w, emit: bk, idx, skill: i });
    }));
  }
  return out;
}

/**
 * Every pose a summon's skill shots need (data/tokens.json / backups.json `tokens[id].skillShots`, build-data tokenSkillShots:
 * the projectile its skill's own ability fires — 白铁's 铁钳号·原型机 sktok_ironmn_pile3 —, with the `clip` / `at` it leaves at):
 * [{ point, clip, t, key, sides, where, sid }] for the flying ones from a model point (a HIT one leaves its fixed hit point: no
 * pose). `model`: { front, back?, down? } of its default model (tokenModel).
 */
export function tokenShotPoses(skillShots, where = '', model = null) {
  const out = [];
  for (const [sid, s] of Object.entries(skillShots && typeof skillShots === 'object' ? skillShots : {})) {
    if (!fliesFromPoint(s) || s.mount === 'HIT') continue;
    // (a summon's Front / Back rows carry no `up`; the role whose facing-down map names the clip)
    const { attack, skill } = model?.front?.anims ?? {};
    const role = [attack, skill].find((r) => r?.down?.map?.[s.clip]) ?? attack;
    const w = `${where} ${sid} (${s.mount})`;
    out.push({ point: mountKey(s.mount), ...ownPose(s, model, role, model?.back?.anims?.attack, w), where: w, sid });
  }
  return out;
}

/** A summon's default model record (data/assets.json `tokens[id]`: the client's `spineLocal`, else the public `spine`) as { front, back?, down? }. */
export function tokenModel(tok) {
  const sp = tok?.spineLocal ?? tok?.spine;
  return sp ? { front: sp, ...(sp.back ? { back: sp.back } : {}), ...(sp.down ? { down: sp.down } : {}) } : null;
}

/**
 * A summon record's shots as { name: shot } (tokenShotPoses' input): its skill shots by skill id (`skillShots`) and its own
 * (`shot`, build-data tokenShot: `base`, `mode <name>`, `talent <n>`) — build-data poses the same names.
 */
export function tokenShotRecs(t) {
  const s = t?.shot && typeof t.shot === 'object' ? t.shot : {};
  return { ...(t?.skillShots || {}), ...(s.base ? { base: s.base } : {}), ...Object.fromEntries(Object.entries(s.modes || {}).map(([k, v]) => [`mode ${k}`, v])),
    ...Object.fromEntries(Object.entries(s.talents || {}).map(([k, v]) => [`talent ${k}`, v])) };
}

/** The summons of data/ (each season's too) with shots: [{ id, skillShots, rel }] (`skillShots` all its shots, tokenShotRecs). */
function tokens() {
  const files = ['data/tokens.json', 'data/backups.json'];
  const seasons = join(ROOT, 'data/seasons');
  if (existsSync(seasons)) for (const d of readdirSync(seasons).sort()) files.push(`data/seasons/${d}/tokens.json`, `data/seasons/${d}/backups.json`);
  const out = [];
  for (const rel of files) {
    const abs = join(ROOT, rel);
    if (!existsSync(abs)) continue;
    const d = JSON.parse(readFileSync(abs, 'utf8'));
    for (const [id, t] of Object.entries((rel.endsWith('backups.json') ? d.tokens : d) || {})) if (t?.skillShots || t?.shot) out.push({ id, skillShots: tokenShotRecs(t), rel });
  }
  return out;
}

/**
 * The pose entries of enemy shot `s` at one clip time: one for its `mount`, or one per point of its mount group (`group`,
 * enemy_projectiles.py shot — 假想敌：茧: each with `group` its index, `size`, `loop`; build-data poseFroms writes them into
 * the record's `fromGroup`). `base` is the entry without its point.
 */
function shotPointPoses(s, base, what) {
  if (Array.isArray(s.group)) {
    return s.group.map((m, i) => ({ ...base, point: mountKey(m), group: i, size: s.group.length, loop: s.loop, where: `${what} group ${i} (${m})` }));
  }
  return [{ ...base, point: mountKey(s.mount), where: `${what} (${s.mount})` }];
}

/**
 * The shot of an enemy's attack mode `mode` (data/enemies.json `projModes` by the prefab mode's name, else `proj` — build-data
 * enemyProjectiles), or null.
 */
function enemyModeShot(proj, projModes, mode) {
  if (mode != null && projModes && typeof projModes === 'object') {
    const k = Object.keys(projModes).find((x) => x.toLowerCase() === String(mode).toLowerCase());
    if (k && projModes[k]) return projModes[k];
  }
  return proj ?? null;
}

/**
 * Every pose an enemy's flying normal-attack shots need: [{ rec, point, clip, t, key, where }] — each attack record of
 * data/enemies.json `attackAnim` (its first mode's, its `combat`, each later mode's and its `combat`) whose mode's shot
 * (enemyModeShot) flies from a model point — a `combat` one only when that shot does not say `combat: 1` (the blocked
 * swing has no projectile: build-data enemyProjectiles) —, posed in that record's clip at its strike (shotClipAt: the OnAttack frame, the
 * clip's end without one, `_preDelay` when the ability does not wait); a DuoRangedAttack's record (`duo.mount`, attack_timing.py
 * duo_fields) adds its second projectile's point in the same clip and time, `rec` then the record's `duo`; a shot of a mount
 * group one entry per point of the group (shotPointPoses: `group`, `size`, `loop`). build-data
 * enemyShotFroms writes each one's `from`; the sim reads it through the record it swings (server/sim/ai.js enemyShotEnds).
 * `attackAnim` / `proj` / `projModes` as data/enemies.json has them.
 */
export function enemyShotPoses(attackAnim, proj, projModes, where = '') {
  const out = [];
  if (!attackAnim || typeof attackAnim !== 'object') return out;
  const mode0 = attackAnim.mode0 ?? null;
  const recs = [[attackAnim, mode0, 'attack', false], [attackAnim.combat, mode0, 'combat', true]];
  for (const [m, r] of Object.entries(attackAnim.modes || {})) recs.push([r, m, `mode ${m}`, false], [r?.combat, m, `mode ${m} combat`, true]);
  for (const [r, m, label, blocked] of recs) {
    if (!r || typeof r !== 'object' || r.empty === 1) continue;
    const s = enemyModeShot(proj, projModes, m);
    // (a blocked swing whose shot says `combat: 1` shoots nothing — build-data enemyProjectiles combatOf)
    if (!fliesFromPoint(s) || (blocked && s.combat === 1)) continue;
    const at = shotClipAt(r);
    const base = (rec) => ({ rec, clip: at?.clip ?? null, t: at?.t ?? null, key: at ? poseKey(at.clip, at.t) : null });
    out.push(...shotPointPoses(s, base(r), `${where} ${label}`));
    if (r.duo && typeof r.duo === 'object' && r.duo.mount && r.duo.mount !== 'GROUND') out.push(...shotPointPoses({ mount: r.duo.mount }, base(r.duo), `${where} ${label} duo`));
  }
  return out;
}

/**
 * The clip and clip time an enemy skill's projectile leaves at — its cast record (data/enemies.json `skillCast[<name>]`,
 * build-data enemySkillCast) at the strike (shotClipAt), in a sequence / parallel group the first sub-ability with a clip —, or null
 * for a cast that names none (a channel: its begin / loop / end clips; a buff cast).
 */
export function skillCastClipAt(cast) {
  if (!cast || typeof cast !== 'object') return null;
  if (typeof cast.clip === 'string') return shotClipAt(cast);
  for (const s of Array.isArray(cast.subs) ? cast.subs : []) { const at = skillCastClipAt(s); if (at) return at; }
  return null;
}

/** A shot that flies to its target from a model point: content/enemies/helpers.js shoot (not a FIXED_DIRECTION one, lineShot). */
const homesFromPoint = (s) => fliesFromPoint(s) && s.move !== 'FIXED_DIRECTION' && s.move !== 'ATTACH' && s.move !== 'NONE' && !!mountKey(s.mount);

/**
 * Every pose an enemy's flying skill shots need: [{ rec, point, clip, t, key, where }] — each skill's `proj` (data/enemies.json
 * `skills[i].proj`) that homes from a model point, posed at the strike of its cast's clip (skillCastClipAt; the first strike of
 * a cast that shoots several times). A cast without a clip (the channels and buff casts: every one a HARPOON line the kits draw
 * their own way) is left out: its shot gets no `from`. build-data enemySkillShotFroms writes each one's `from`; the kits fly it
 * through content/enemies/helpers.js shoot. `skills` / `skillCast` as data/enemies.json has them.
 */
export function enemySkillShotPoses(skills, skillCast, where = '') {
  const out = [];
  for (const sk of Array.isArray(skills) ? skills : []) {
    const s = sk?.proj;
    if (leavesFixedFromPoint(s)) { out.push(...fixedShotPoses(sk, skillCast?.[String(sk.prefabKey).toLowerCase()], `${where} skill ${sk.prefabKey}`)); continue; }
    if (!homesFromPoint(s)) continue;
    const at = skillCastClipAt(skillCast?.[String(sk.prefabKey).toLowerCase()]);
    if (!at) continue;
    out.push(...shotPointPoses(s, { rec: s, clip: at.clip, t: at.t, key: poseKey(at.clip, at.t) }, `${where} skill ${sk.prefabKey}`));
  }
  return out;
}

/** A FIXED_DIRECTION shot from a model point: content/enemies/helpers.js lineShot (its start, fixedShotFrom). */
const leavesFixedFromPoint = (s) => fliesFromPoint(s) && s.move === 'FIXED_DIRECTION' && !!mountKey(s.mount);

/**
 * The poses of a fixed-direction skill shot (速射轻弩手 / 马特奥的近卫 直击, 重弩突袭者 直击): [{ rec, point, clip, t, key, way, shot,
 * where }] — the cast plays the clip of the way it faces as it casts (AbstractAnimatedAbility.GetAnimKey: `_downAnimKey` /
 * `_upAnimKey` / `_animKey` — cast `down` / `up` / `clip`; a channel's ThreePartChannelingAnimation `_down` / `_up` /
 * `_default` end clip, the one its spell waits for — chan.end with `chanEnd`), and each of its spells (multiHitTimes: 1 +
 * `times`, or the blackboard's `times`) leaves at its own clip time, from the spell's point of `byShot` (MultiRangedAttack
 * `_mountPointGroup`, past it the shot's `mount`). build-data poseFroms writes them into the shot's `fromWays` { side, DOWN,
 * UP: [each spell's `from`] }; the sim reads it (content/enemies/helpers.js fixedShotFrom). A cast without a clip is listed with
 * no key (mount-poses / build-data stop on it).
 */
function fixedShotPoses(sk, cast, what) {
  const s = sk.proj, bb = sk.bb && typeof sk.bb === 'object' ? sk.bb : null;
  const chan = cast?.chan && typeof cast.chan === 'object' ? cast.chan : null;
  /** @type {[string, string | null][]} */
  const ways = chan ? [['side', chan.end], ['DOWN', chan.down?.end ?? chan.end], ['UP', chan.up?.end ?? chan.end]]
    : [['side', cast?.clip], ['DOWN', cast?.down ?? cast?.clip], ['UP', cast?.up ?? cast?.clip]];
  // (clip seconds: a channel's spell at its end clip's strike; a clip's spells as the sim times them, at scale 1)
  const at = chan ? (Number.isFinite(cast?.chanEnd?.hit) ? [cast.chanEnd.hit] : null)
    : (() => { const c = shotClipAt(cast); return c ? multiHitTimes(cast, c.t, cast.dur, bb, null, false) : null; })();
  const out = [];
  for (const [way, clip] of ways) {
    (at ?? [null]).forEach((t, i) => {
      const m = Array.isArray(s.byShot) && i < s.byShot.length ? s.byShot[i] : s.mount;
      // (a spell past the clip's last OnAttack frame comes after the clip: its last frame)
      const tt = typeof clip === 'string' && clip && t != null ? Math.round(Math.min(t, chan ? t : cast.dur) * 1000) / 1000 : null;
      out.push({ rec: s, point: mountKey(m), clip: tt != null ? clip : null, t: tt, key: tt != null ? poseKey(clip, tt) : null,
        way, shot: i, where: `${what} ${way} spell ${i} (${m})` });
    });
  }
  return out;
}

/**
 * A talent shot that stays where it is made (`move` NONE: a death blast — `EmitProjectile` creates it at its node's point, and its
 * HitBehaviour strikes inside its collider as its life ends, `OnProjectileStop`) at a model point.
 */
const staysAtPoint = (s) => !!s && typeof s.key === 'string' && s.move === 'NONE' && !!mountKey(s.mount);

/**
 * Every pose an enemy's talent shots need: [{ rec, point, clip, t, key, where }] — each `talentProj` shot (data/enemies.json,
 * build-data enemyProjectiles: the point its buff template's emitting node names, enemy_projectiles.py talent_emits) that homes from
 * a model point or stays at one (staysAtPoint: 高能源石虫's, 冰爆源石虫's and 冰原卫法者's death blasts), posed in the first frame of its
 * first attack mode's clip (the stance between swings, as enemyHitAt's). A talent
 * fires on an event, not in a clip of its own: the client reads the bone where the last drawn frame left it [추정·엔진: the frame
 * before the event — 假想敌：蚀裂's muzzle stands still in its Idle, Move and Attack clips; only its Die clip moves it]. One whose
 * enemy has no attack clip is listed with no key (mount-poses / build-data stop on it). build-data enemyTalentShotFroms writes
 * each one's `from`; the kits fly it through content/enemies/helpers.js shoot, or centre the blast there (archetypes.js talentShotSpot).
 */
export function enemyTalentShotPoses(talentProj, attackAnim, where = '') {
  const out = [];
  const clip = typeof attackAnim?.clip === 'string' ? attackAnim.clip : null;
  for (const [name, s] of Object.entries(talentProj && typeof talentProj === 'object' ? talentProj : {})) {
    if (!homesFromPoint(s) && !staysAtPoint(s)) continue;
    out.push({ rec: s, point: mountKey(s.mount), clip, t: 0, key: clip ? poseKey(clip, 0) : null, where: `${where} talent ${name} (${s.mount})` });
  }
  return out;
}

function units() {
  const files = ['data/chess.json', 'data/backups.json'];
  const seasons = join(ROOT, 'data/seasons');
  if (existsSync(seasons)) for (const d of readdirSync(seasons).sort()) files.push(`data/seasons/${d}/chess.json`, `data/seasons/${d}/backups.json`);
  const out = [];
  for (const rel of files) {
    const abs = join(ROOT, rel);
    if (!existsSync(abs)) continue;
    const d = JSON.parse(readFileSync(abs, 'utf8'));
    const recs = rel.endsWith('backups.json') ? Object.values(d.units || {}) : Object.values(d);
    for (const u of recs) if (u && typeof u === 'object') out.push({ u, rel });
  }
  return out;
}

/** The enemies of data/ (each season's too) as { spine: its attackAnim and shots } — one row per prefab key. */
function enemies() {
  const files = ['data/enemies.json'];
  const seasons = join(ROOT, 'data/seasons');
  if (existsSync(seasons)) for (const d of readdirSync(seasons).sort()) files.push(`data/seasons/${d}/enemies.json`);
  const out = new Map();
  for (const rel of files) {
    const abs = join(ROOT, rel);
    if (!existsSync(abs)) continue;
    for (const [key, e] of Object.entries(JSON.parse(readFileSync(abs, 'utf8')))) {
      const spine = e?.spine ?? key;
      if (!out.has(spine)) out.set(spine, { anim: e?.attackAnim ?? null, proj: e?.proj ?? null, projModes: e?.projModes ?? null, where: `${rel} ${key}`, skills: [] });
      // (its skill and talent shots, of every record on that model)
      out.get(spine).skills.push(...enemySkillShotPoses(e?.skills, e?.skillCast, `${rel} ${key}`),
        ...enemyTalentShotPoses(e?.talentProj, e?.attackAnim, `${rel} ${key}`));
    }
  }
  return out;
}

/** The clips an enemy's hit point is posed in: its attack clip and each attack mode's (build-data enemyHitAt). */
export function enemyHitClips(attackAnim) {
  const clips = new Set();
  if (typeof attackAnim?.clip === 'string') clips.add(attackAnim.clip);
  for (const m of Object.values(attackAnim?.modes || {})) if (typeof m?.clip === 'string') clips.add(m.clip);
  return [...clips].sort();
}

function loadRuntime() {
  const require = createRequire(join(ROOT, 'package.json'));
  const r = require('@pixi-spine/runtime-3.8');
  const base = require('@pixi-spine/base');
  return { r, MixBlend: r.MixBlend ?? base.MixBlend, MixDirection: r.MixDirection ?? base.MixDirection, yDown: base.settings?.yDown !== false };
}

function main() {
  const assets = JSON.parse(readFileSync(join(ROOT, 'data/assets.json'), 'utf8'));
  const points = JSON.parse(readFileSync(join(ROOT, POINTS_FILE), 'utf8'));
  const need = new Map();   // spine → Map(key → { clip, t, points: Map(point → Set of the skeletons 'F' | 'B' | 'D' it is posed on) })
  const problems = [];
  const want = (spine, p) => {
    if (!p.point) { problems.push(`${p.where}: a mount that is not a model point`); return; }
    if (!p.key) { problems.push(`${p.where}: no clip to pose`); return; }
    const m = need.get(spine) ?? new Map();
    need.set(spine, m);
    for (const [side, at] of [['F', p], ['B', p.sides.B], ['D', p.sides.D]]) {
      if (!at) continue;
      const on = poseOn(side, at);
      const e = m.get(at.key) ?? { clip: at.clip, t: at.t, points: new Map() };
      m.set(at.key, e);
      e.points.set(p.point, (e.points.get(p.point) ?? new Set()).add(on));
    }
  };
  for (const { u, rel } of units()) {
    const spine = u.assets?.spine ?? u.charId;
    for (const p of shotPoses(spine, u.shot, u.attackAnim, `${rel} ${u.chessId ?? u.charId}`, assets.chars?.[spine]?.spine)) want(spine, p);
  }
  // a summon's skill shots and its own (tokenShotPoses), posed on its model as an operator's
  for (const { id, skillShots, rel } of tokens()) {
    for (const p of tokenShotPoses(skillShots, `${rel} ${id}`, tokenModel(assets.tokens?.[id]))) want(id, p);
  }
  const { r, MixBlend, MixDirection, yDown } = loadRuntime();
  const loader = {
    newRegionAttachment: (s, n) => new r.RegionAttachment(n), newMeshAttachment: (s, n) => new r.MeshAttachment(n),
    newBoundingBoxAttachment: (s, n) => new r.BoundingBoxAttachment(n), newPathAttachment: (s, n) => new r.PathAttachment(n),
    newPointAttachment: (s, n) => new r.PointAttachment(n), newClippingAttachment: (s, n) => new r.ClippingAttachment(n),
  };
  const skeletonOf = (url) => {
    if (typeof url !== 'string') return null;
    const abs = join(ROOT, 'public', url.replace(/^\/+/, ''));
    if (!existsSync(abs)) return undefined;
    const data = new r.SkeletonBinary(loader).readSkeletonData(new Uint8Array(readFileSync(abs)));
    return { data, sk: new r.Skeleton(data) };
  };
  const round2 = (x) => Math.round(x * 100) / 100 || 0;
  const out = {};
  // enemies whose hit point follows a bone: that bone in the first frame of each attack clip; enemies whose normal attack
  // shoots: the shot's point in each attack clip at its strike (enemyShotPoses). An enemy model has one skeleton: F only.
  const enemyPoints = JSON.parse(readFileSync(join(ROOT, ENEMY_POINTS_FILE), 'utf8'));
  const localAssets = existsSync(join(ROOT, 'data/local-assets.json')) ? JSON.parse(readFileSync(join(ROOT, 'data/local-assets.json'), 'utf8')) : null;
  for (const [spine, { anim, proj, projModes, where, skills }] of [...enemies()].sort(([a], [b]) => a.localeCompare(b))) {
    const pts = enemyPoints[spine]?.points;
    const h = pts?.hit;
    const p = h?.F ?? h?.B;
    const clips = p?.bone ? enemyHitClips(anim) : [];
    if (p?.bone && !clips.length) { problems.push(`${where}: its hit point follows bone ${p.bone} and it has no attack clip to pose`); continue; }
    const shots = [...enemyShotPoses(anim, proj, projModes, where), ...skills];
    if (!clips.length && !shots.length) continue;
    const e = assets.enemies?.[spine];
    // (the client's model when the build has it — data/local-assets.json lists the files of its `spineLocal` group, as the
    // view loads it: public/js/assets.js localSpineEntry —, else the public one)
    const loc = e?.spineLocal ? localAssets?.groups?.[e.spineLocal.group]?.[e.spineLocal.skel]?.path : null;
    const m = skeletonOf(loc ?? e?.spine?.skel);
    if (!m) { problems.push(`${spine}: no skeleton ${m === undefined ? 'on disk (npm run assets)' : 'in data/assets.json'}`); continue; }
    /** The spot of `pt` (a point record { bone?, at }) in `clip` at `t`, or null (a problem listed). */
    const spot = (pt, clip, t, what) => {
      if (!pt?.bone) {
        if (Array.isArray(pt?.at)) return [round2(pt.at[0]), round2(pt.at[1])];   // a point that follows no bone sits where the prefab put it
        problems.push(`${spine}: no ${what} point in ${ENEMY_POINTS_FILE} (tools/local-extract/enemy_bindings.py)`);
        return null;
      }
      const a = m.data.findAnimation(clip);
      if (!a) { problems.push(`${spine}: its skeleton has no clip ${clip}`); return null; }
      m.sk.setToSetupPose();
      a.apply(m.sk, 0, t, false, null, 1, MixBlend.setup, MixDirection.mixIn);
      m.sk.updateWorldTransform();
      const b = m.sk.findBone(pt.bone);
      if (!b) { problems.push(`${spine}: no bone ${pt.bone} for its ${what} point`); return null; }
      return [round2(b.worldX), round2(yDown ? -b.worldY : b.worldY)];
    };
    const rows = {};
    for (const clip of clips) {
      const at = spot(p, clip, 0, 'hit');
      if (at) rows[poseKey(clip, 0)] = { hit: { F: at } };
    }
    for (const s of shots) {
      if (!s.point) { problems.push(`${s.where}: a mount that is not a model point`); continue; }
      if (!s.key) { problems.push(`${s.where}: no attack clip to pose`); continue; }
      const pt = pts?.[s.point];
      // (a prefab without that point is left unposed, and build-data enemyShotFroms gives the shot no `from` — unit to unit; a
      // prefab without a Muzzle has its foot there, enemy_bindings.py points_of_bundle — a MeshAnimator's is not read)
      if (pts && !pt) continue;
      const at = spot(pt?.F ?? pt?.B, s.clip, s.t, s.point);
      if (at) rows[s.key] = { ...rows[s.key], [s.point]: { F: at } };
    }
    out[spine] = Object.fromEntries(Object.entries(rows).sort(([a], [b]) => a.localeCompare(b)));
  }
  for (const spine of [...need.keys()].sort()) {
    const sp = assets.chars?.[spine]?.spine;
    // (a summon: its default model — the client's when the build has it, `spineLocal` and its `back`, as build-data tokenSpine
    // times it —, else the public one)
    const tok = sp ? null : assets.tokens?.[spine];
    // (its Back / Down model's files are in the group `<group>/back` | `<group>/down`: tools/assets/spine.mjs)
    const local = (name, face = '') => (tok?.spineLocal && name ? localAssets?.groups?.[`${tok.spineLocal.group}${face}`]?.[name]?.path : null);
    const F = skeletonOf(sp ? sp.front?.skel : local(tok?.spineLocal?.skel) ?? tok?.spine?.skel);
    const B = skeletonOf(sp ? sp.back?.skel : local(tok?.spineLocal?.back?.skel, '/back') ?? tok?.spine?.back?.skel);
    const D = skeletonOf(local(tok?.spineLocal?.down?.skel, '/down'));
    if (!F) { problems.push(`${spine}: no Front skeleton ${F === undefined ? 'on disk (npm run assets)' : 'in data/assets.json'}`); continue; }
    const pts = points[spine];
    const rows = {};
    for (const [key, e] of [...need.get(spine)].sort(([a], [b]) => a.localeCompare(b))) {
      const row = {};
      for (const [point, on] of [...e.points].sort(([a], [b]) => a.localeCompare(b))) {
        const entry = pts?.[point];
        if (!entry) { problems.push(`${spine} ${key}: no ${point} point in ${POINTS_FILE} (tools/local-extract/char_points.py)`); continue; }
        const pose = (m, face) => {
          if (!m) return null;
          const anim = m.data.findAnimation(e.clip);
          if (!anim) { problems.push(`${spine}: ${{ F: 'Front', B: 'Back', D: 'Down' }[face]} skeleton has no clip ${e.clip}`); return null; }
          // the point's own side first, then the other sides' bones, as the view follows it
          const sides = pointSides(entry, face), mine = sides[0];
          m.sk.setToSetupPose();
          anim.apply(m.sk, 0, e.t, false, null, 1, MixBlend.setup, MixDirection.mixIn);
          m.sk.updateWorldTransform();
          const b = sides.map((p) => (p?.bone ? m.sk.findBone(p.bone) : null)).find(Boolean);
          if (!b) {
            // a point that follows no bone sits where the prefab put it
            if (!mine?.bone && Array.isArray(mine?.at)) return [round2(mine.at[0]), round2(mine.at[1])];
            problems.push(`${spine} ${face}: no bone ${mine?.bone ?? '(none)'} for ${point}`);
            return null;
          }
          return [round2(b.worldX), round2(yDown ? -b.worldY : b.worldY)];
        };
        const f = on.has('F') ? pose(F, 'F') : null, bk = on.has('B') ? pose(B, 'B') : null, dn = on.has('D') ? pose(D, 'D') : null;
        if (f || bk || dn) row[point] = { ...(f ? { F: f } : {}), ...(bk ? { B: bk } : {}), ...(dn ? { D: dn } : {}) };
      }
      rows[key] = row;
    }
    out[spine] = rows;
  }
  if (problems.length) {
    console.error(`mount-poses: ${problems.length} shooter(s) not posed, nothing written:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  const head = {
    $comment: 'Where each operator\'s flying shot leaves its default model: the mount point\'s bone posed in the clip each '
      + 'side plays at its strike, skeleton units (y up, the Front model facing right; F on the Front skeleton, B on the Back one, D on a three-faced summon\'s Down one); and where an enemy\'s hit point '
      + 'that follows a bone stands in the first frame of each attack clip (enemy prefab keys, `hit`), and where an enemy\'s '
      + 'normal-attack shot leaves its model at the strike of each attack clip (`muzzle` | `sp<N>`). Written by tools/assets/'
      + 'mount-poses.mjs from the public battle Spine models, tools/assets/local-char-points.json and local-enemy-bindings.json; '
      + 'read by tools/build-data.mjs.',
  };
  const lines = [` "$comment": ${JSON.stringify(head.$comment)}`, ...Object.keys(out).sort().map((k) => ` ${JSON.stringify(k)}: ${JSON.stringify(out[k])}`)];
  writeFileSync(join(ROOT, MOUNT_POSES_FILE), `{\n${lines.join(',\n')}\n}\n`);
  console.log(`${Object.keys(out).length} shooter model(s) → ${MOUNT_POSES_FILE}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
