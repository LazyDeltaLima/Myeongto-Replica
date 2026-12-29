// Render roles from the client's clip keys (docs/rules/render.md 「Spine 클립 커버리지」 J). The client plays a clip by key
// only: an ability, a mode or a skill prefab names a key, the mode's animator hooker renames it (`_replaceAnimPairs`) and
// the skin's key table (chararts DefaultSkin SpineAnimator `_animations`) turns it into the skeleton's clip name. The keys
// come from tools/local-extract/anim_keys.py (.cache/anim-keys.json, client-only and never tracked — maintainer decision
// 2026-10-22); anim-roles.mjs's guess by name stays for the models without them (enemies, tokens).
//
// What the roles take from the keys:
//   idle / deploy / die  the Default mode's Idle / Born / Die (after its pairs)
//   attack               the Default mode's attack ability: a ThreePart attack's begin / oneshot / end, else its key; the
//                        begin / end of a plain key are the skin's mix clips from / to Idle (`_mixSettings`)
//   skills[i]            begin = the skill prefab's `_beginAnim` (`_playSkillBeginAnim`); a channel (`_default`) on the
//                        skill gives begin / loop / end; else loop = the skill's own ability key (an instant cast) or the
//                        attack of the mode the skill switches to (shared/skill-modes.js); idle = that mode's Idle pair;
//                        end = the skin's mix clip from the loop / idle to Idle; the finer rules (first-attack begins,
//                        closing abilities, emitted clips, held and facing modes) are at each step below
//   tables               the rows of the anim-overrides.mjs tables that the keys give (keyTables): attack clips taking
//                        turns, the blocked-enemy clip, facing-up clips, the held default mode's resting clips, the skill
//                        mode's Die / Stun / Born pairs, first-attack begins
import { skillModeIndex } from '../../shared/skill-modes.js';
import { putAlts, putCombat, putEquip, putUp, putFirst, putStates } from './anim-overrides.mjs';

const DIRECT = ['Body/Attack', 'Body/Combat', 'Attack', 'Combat', 'Body/Heal'];
const NESTED = ['Body/Attack/', 'Body/Combat/', 'Attack/'];
const NOT_ATTACK = /(^|\/)(GeneralAbilities|Talents|Trigger|Skills|CommonAbilities)(\/|$)/;
// an ability that opens or closes the others (折桠 S2 mode `FirstAttack`, 锏 S3 `EndAttack`, 乌尔比安 S3 `RespawnEnd`)
const FIRST = /(^|\/)First\w*$/;
const END = /(^|\/)(\w*End\w*|FinalAttack)$/;
// a restart of the operator, not the skill's cast (予愿安洁莉娜 S3 `RestoreAbility`: the flight home, a signal clip)
const RESTORE = /(^|\/)Restore\w*$/;

// the fields of a skill's roles that another mode its buff picks replaces (keyRoles modeOver)
const MODE_FIELDS = ['begin', 'loop', 'end', 'idle', 'firstAttackBegin', 'attackBegin', 'chanBegin', 'attackEnd', 'stance', 'down'];

// (2026-11-10, official client: UberAnimationEffectEmitter.OnCastStart plays its `_replaceGroup` pick's `anim` on the owner when its
// `_sourceAnimKey` is the clip being cast — 赫德雷 S2's Attack becomes Skill_2_Loop_A / _B; elsewhere the key is the first of them)
const turnKey = (ab) => (ab?.turns?.anims?.length && ab.src === ab.key && !ab.turns.anims.includes(ab.key) ? ab.turns.anims[0] : null);
const clipKeyOf = (ab) => ab?.three?.oneshot || ab?.chan?.loop || turnKey(ab) || (typeof ab?.key === 'string' ? ab.key : null);

/**
 * The normal-attack ability of a mode's abilities ({ path: ability }), as tools/local-extract/attack_timing.py picks it:
 * the direct one with a clip, else the shallowest named attack / combat below Body/Attack …, else another ability named
 * attack outside the talents and triggers; the direct one without a clip last (its key '' = no clip: a stance).
 */
export function attackAbility(abilities) {
  const p = attackPath(abilities);
  return p != null ? abilities[p] : null;
}

/** The path of attackAbility's pick in `abilities`, or null. */
export function attackPath(abilities) {
  const ab = abilities || {};
  const direct = DIRECT.find((p) => ab[p]);
  if (direct && clipKeyOf(ab[direct])) return direct;
  for (const pre of NESTED) {
    const sub = Object.keys(ab).filter((r) => r.startsWith(pre) && clipKeyOf(ab[r]));
    sub.sort((x, y) => (x.split('/').length - y.split('/').length) || (Number(FIRST.test(x)) - Number(FIRST.test(y)))
      || (Number(!/attack|combat/i.test(x.split('/').pop())) - Number(!/attack|combat/i.test(y.split('/').pop())))
      || (x < y ? -1 : x > y ? 1 : 0));
    if (sub.length) return sub[0];
  }
  const other = Object.keys(ab).filter((r) => clipKeyOf(ab[r]) && /attack|combat/i.test(r) && !NOT_ATTACK.test(r))
    .sort((x, y) => (x.split('/').length - y.split('/').length) || (x < y ? -1 : 1));
  if (other.length) return other[0];
  // an attack ability without a clip (`_animKey ""` = a stance: 信仰搅拌机 Sk3 `S3Attack`, 小满 S2 `S2`)
  const bare = Object.keys(ab).filter((r) => ab[r]?.key === '' && !ab[r].three && !ab[r].chan && /attack|^Body\/S\d/i.test(r) && !NOT_ATTACK.test(r))
    .sort((x, y) => (x.split('/').length - y.split('/').length) || (x < y ? -1 : 1));
  return direct ?? (bare.length ? bare[0] : null);
}

/**
 * The children of the modes' attack groups (below Body/Attack …, not attackPath's pick) that play no clip — `_animKey ""`, no
 * ThreePart or channel —, by name, the name the sim's 'atk' signal gives (丰川祥子's RangedAlways, the 持续攻击 note of every
 * mode: the client leaves her model in the mode's Idle): the view leaves the clip on the track alone for that attack
 * (render/spine.js attack / windUp, roles `clipless`). A name that plays a clip in another mode stops the build: the list is the
 * model's, not a mode's.
 * @param {object[]} modes the record's modes
 * @returns {string[]}
 */
function cliplessChildren(modes) {
  const blank = new Set(), clipped = new Set();
  for (const md of modes) {
    const abs = /** @type {{ abilities?: Record<string, unknown> } | null | undefined} */ (md)?.abilities || {};
    const pick = attackPath(abs);
    for (const [p, ab] of Object.entries(abs)) {
      if (p === pick || !NESTED.some((pre) => p.startsWith(pre))) continue;
      const name = p.split('/').pop();
      if (ab?.key === '' && !ab.three && !ab.chan) blank.add(name);
      else if (clipKeyOf(ab)) clipped.add(name);
    }
  }
  const both = [...blank].filter((n) => clipped.has(n));
  if (both.length) throw new Error(`anim-keys: attack ${both.join(', ')} plays a clip in one mode and none in another; roles \`clipless\` names the model's (docs/rules/sim.md 「스킬 범위 발동」)`);
  return [...blank].sort();
}

/**
 * An operator's or a summon's record in .cache/anim-keys.json (tools/local-extract/anim_keys.py: `ops[charId]` /
 * `tokens[id]`) — the fields read here, the rest as the extractor wrote them.
 * @typedef {{ skin?: { keys?: Record<string, string>, mix?: unknown[], speed?: Record<string, number> }, modes?: object[],
 *   skills?: object[], switches?: object[], cn?: boolean, [key: string]: unknown }} KeyRecord
 * A clip role this file builds (render/spine.js SpineRole reads it).
 * @typedef {{ begin?: string | null, loop?: string | null, end?: string | string[] | null, endAt?: number, [key: string]: unknown }} KeyRole
 */

/**
 * Roles from the keys of one operator for one skeleton.
 * @param {KeyRecord} op its record in .cache/anim-keys.json (`ops[charId]`)
 * @param {Record<string, number>} durations the skeleton's clips
 * @param {{ modes?: string[], skillEnd?: (number | null)[] } | null} [info] the operator's tools/assets/local-char-modes.json entry
 *   (char_modes.py): `skillEnd`, the mode each skill's own buff switches to as it ends (indices into its `modes`)
 * @returns {{ idle: string|null, deploy: string|null, die: string|null, attack: KeyRole | null, skills: Record<string, KeyRole>,
 *   why: Record<string, string>, clipSpeed?: Record<string, number>, clipless?: string[] }} `why`: per skill index, where its clip
 *   came from; `clipSpeed`: the key-table speed of each clip a row that is not 1 plays; `clipless`: cliplessChildren
 */
export function keyRoles(op, durations, info = null) {
  const has = (n) => typeof n === 'string' && Object.hasOwn(durations || {}, n);
  const skin = op?.skin?.keys || {};
  const modes = op?.modes || [];
  const pairs = (m) => modes[m]?.pairs || {};
  // a key through mode m's pairs and the skin table; null when the skeleton lacks the clip
  const J = (key, m = 0) => {
    if (typeof key !== 'string' || !key) return null;
    const k = pairs(m)[key] ?? key;
    const name = skin[k] ?? k;
    return has(name) ? name : null;
  };
  const mix = (from, to) => {
    const e = (op?.skin?.mix || []).find((x) => x[0] === from && x[1] === to && has(x[2]));
    return e ? e[2] : null;
  };
  // the skin's mix row from → to names a clip the skeleton lacks (no row at all: false)
  const mixLost = (from, to) => (op?.skin?.mix || []).some((x) => x[0] === from && x[1] === to && !has(x[2]));
  const idle = J('Idle') ?? (has('Idle') ? 'Idle' : null);
  // the key table's playback speeds by the clip each row plays (`skin.speed`: key → its row's `speed`, the rows that are not
  // 1): the client's SpineAnimator.PlayAnimation plays a key's clip at the speed asked × that speed (docs/rules/render.md
  // 「적 키 표의 재생 배율」 오퍼레이터). Two rows that play one clip at different speeds, or a row whose clip another key of the
  // table plays at 1, stop the build: a role names clips, not keys
  /** @type {Record<string, number>} */
  const clipSpeed = {};
  for (const [k, v] of Object.entries(op?.skin?.speed || {})) {
    const name = skin[k] ?? k;
    if (!has(name) || !(v > 0) || v === 1) continue;
    const other = Object.entries(skin).find(([k2, n]) => n === name && k2 !== k && (op?.skin?.speed?.[k2] ?? 1) !== v);
    if ((clipSpeed[name] != null && clipSpeed[name] !== v) || other) throw new Error(`anim-keys: clip ${name} is played by keys of different key-table speeds (${k} ×${v}${other ? `, ${other[0]}` : ''}); the roles name clips (docs/rules/render.md 「적 키 표의 재생 배율」)`);
    clipSpeed[name] = v;
  }
  const out = { idle, deploy: J('Born'), die: J('Die'), attack: null, skills: {}, why: {}, ...(Object.keys(clipSpeed).length ? { clipSpeed } : null) };
  const abClip = (ab, m) => {
    if (!ab) return null;
    // a ThreePart attack without an `_endAnim` closes on its ability's `_endAnimKey` as the attacks stop (Idle = none)
    if (ab.three) return { begin: J(ab.three.begin, m), loop: J(ab.three.oneshot, m), end: J(ab.three.end, m) ?? (ab.end !== 'Idle' ? J(ab.end, m) : null), first: !!ab.three.first };
    if (ab.chan) return { begin: J(ab.chan.begin, m), loop: J(ab.chan.loop, m), end: J(ab.chan.end, m), chan: true };
    if (typeof ab.key === 'string') { const k = turnKey(ab) ?? ab.key; return { begin: null, loop: k ? J(k, m) : null, end: null, after: J(ab.end, m), stance: ab.key === '' }; }
    return null;
  };
  const a0 = abClip(attackAbility(modes[0]?.abilities), 0);
  if (a0?.loop) {
    out.attack = { begin: a0.begin ?? mix(idle, a0.loop), loop: a0.loop, end: a0.end ?? mix(a0.loop, idle) };
    if (a0.first) out.attack.firstBegin = true;
    // a begin only the skin's mix names plays when the attack clip follows Idle itself (SpineAnimator.PlayAnimation →
    // TryApplyCustomMixAnimSettings: the mix clip, then the attack clip queued after it): a swing from rest (`attackBegin`,
    // render/spine.js _firstBegin — 澄闪 Attack_Start, 耀骑士临光 / 远牙 Attack_Begin)
    else if (!a0.begin && out.attack.begin) out.attack.attackBegin = out.attack.begin;
  }
  const downOf = (...sources) => downClips(sources, J, mix, idle);
  out.attackDown = downOf([modes[0]?.abilities, 0]);
  const blank = cliplessChildren(modes);
  if (blank.length) out.clipless = blank;
  const names = modes.map((m) => m.name);
  // per skill: its mode, whether that mode is the one it holds from the deployment, the ability whose clip is its loop
  const meta = {};
  const skillMode = (op?.skills || []).map((s) => (Number.isInteger(s?.mode) ? s.mode : null));
  // the mode skill i ends in (`info.skillEnd`, char_modes.py skill_end_modes: a SwitchMode on its buff's ON_BUFF_FINISH), by
  // name in this record's modes; -1 when none is known
  const endModeOf = (i) => {
    const n = info?.skillEnd?.[i];
    const name = Number.isInteger(n) ? info?.modes?.[/** @type {number} */ (n)] : null;
    return name ? names.indexOf(name) : -1;
  };
  // the roles of skill s (index i) in its mode, or in mode `force` (the mode its buff switches to when the unit faces down:
  // then without the skill prefab's own begin, which does not depend on the mode)
  const skillRole = (s, i, force = null) => {
    let m = force ?? (names.length ? skillModeIndex(names, i, skillMode) : -1);
    // a mode per facing (灰毫 S2(U) / S2(D) / S2(LR)): the first whose attack this skeleton has — the side one on the front
    // skeleton, the up one on the back
    const dir = force == null && m > 0 ? /^(.*)\((U|D|LR)\)$/.exec(names[m]) : null;
    if (dir) {
      const n = ['LR', 'U', 'D'].map((d) => names.indexOf(`${dir[1]}(${d})`))
        .find((n) => n > 0 && abClip(attackAbility(modes[n]?.abilities), n)?.loop);
      if (n != null) m = n;
    }
    // a skill whose prefab makes its mode the default one (`_defaultModeIndex`, 望 S2) holds that mode from the deployment on:
    // its pairs are the operator's resting clips (anim-overrides.mjs putEquip), not the skill's — unless the skill's own
    // buff switches back to the Default mode (modeEndsWithSkill: 止颂 S2), when the mode is the skill's run
    const held = m > 0 && s?.defaultMode === m && !modeEndsWithSkill(s);
    const abs = s?.abilities || {};
    // the skill's own ability: its root, else the shallowest with a clip (隐德来希 S2 `Self` beside a clip-less `Ally`);
    // an ability that closes the others (`EndAttack`) is the skill's end
    const withClip = (p) => (!!clipKeyOf(abs[p]) || !!abs[p]?.emit?.length) && !RESTORE.test(p);
    // — its own key, or (no key: an EmptyAnimatedAbility) the clip its AnimationEmitBehaviour plays (Mon3tr S3 `RespawnEnd`:
    // Skill_3_End on its spell, the 【返回】's cast — docs/rules/sim.md Mon3tr 【반환】)
    const endKey = (p) => (typeof abs[p]?.key === 'string' && abs[p].key) || (abs[p]?.emit?.length === 1 && abs[p].key === '' ? abs[p].emit[0] : null);
    const endPath = Object.keys(abs).find((p) => p && END.test(p) && endKey(p));
    // … or a closing channel (歌蕾蒂娅 S3 `FinalAttack`: Skill_3_Begin / _Loop / _End played in a row as the skill ends)
    const endChanPath = endPath ? null : Object.keys(abs).find((p) => p && END.test(p) && abs[p]?.chan);
    // — of an AbilityFirstSucceedGroup (`first`) its first child: a later one is cast only when those before it cannot
    const turn = (p) => { const n = (s?.first || []).indexOf(p); return n < 0 ? Infinity : n; };
    const castPath = Object.hasOwn(abs, '') && withClip('') ? ''
      : Object.keys(abs).filter((p) => withClip(p) && p !== endPath && p !== endChanPath)
        .sort((x, y) => (turn(x) === turn(y) ? 0 : turn(x) - turn(y)) || x.split('/').length - y.split('/').length || (x < y ? -1 : 1))[0];
    const cast = castPath != null ? abClip(abs[castPath], m > 0 ? m : 0) : null;
    // a respawn mode beside the skill's own (乌尔比安 S3 `S3_Respawn_A`, Mon3tr S3 `S3_Reborn` — monstr_s_3[route] SwitchMode 4
    // as she lands —, which the skill's 【移动】 puts the unit in; no skill names it): the skill attacks and rests in it
    // — or the `<mode>_…` mode its prefab's own switch_mode names when the name rule picked `<mode>` (贝洛内 S3: demetr_s3
    // [switch_mode] → 3 `S3_Resapwn`, the client's spelling)
    const own = Number.isInteger(s?.mode) && s.mode !== m && m > 0 && String(names[s.mode] || '').startsWith(`${names[m]}_`)
      && !/_(TakeOff|Landing|End|Restore|Down)$/.test(names[s.mode]) ? s.mode : -1;
    const respawn = own > 0 ? own : m > 0 ? names.findIndex((n) => n.startsWith(`${names[m]}_Respawn`) || n.startsWith(`${names[m]}_Reborn`)) : -1;
    const work = respawn > 0 ? respawn : held ? -1 : m;
    const ma = work > 0 ? abClip(attackAbility(modes[work]?.abilities), work) : null;
    // the mode's first-attack ability beside its attack (折桠 S2 `FirstAttack`)
    const firstPath = m > 0 && !held ? Object.keys(modes[m]?.abilities || {}).find((p) => FIRST.test(p) && modes[m].abilities[p]?.key) : null;
    // (a mode without an Idle pair rests on the plain Idle, also where the Default mode pairs it away: 森蚺 Default Idle→Skill_2_Idle,
    // S2 no pair)
    const sIdle = work > 0 && (pairs(work).Idle || pairs(0).Idle) ? J('Idle', work) : null;
    const c = { begin: force == null ? J(s?.begin) : null, loop: null, end: endPath ? J(endKey(endPath), m > 0 ? m : 0) : null, idle: sIdle !== idle ? sIdle : null, index: i };
    let why = [];
    let loopAb = null;
    if (endPath) why.push(`end ${endPath}`);
    // an emitted end plays on its ability's event: ON_CAST_START (2) as the skill ends, ON_SPELL_ON (4) its `_preDelay` later
    // (an EmptyAnimatedAbility that waits for no attack event: EasyToStartAbility.OnWaitForPreDelay — Mon3tr S3 RespawnEnd
    // 0.05 s; render/spine.js _skillEnd holds the clip on till then). Another event stops the build
    const endAb = endPath && !(typeof abs[endPath]?.key === 'string' && abs[endPath].key) ? abs[endPath] : null;
    if (endAb) {
      const ev = endAb.emitOn?.[0];
      if (ev === 4 && endAb.pre > 0) c.endAt = endAb.pre;
      else if (ev !== 2 && ev !== 4) throw new Error(`anim-keys: ${s?.id} ${endPath}: its end clip is emitted on ability event ${ev}, which the renderer does not time (2 ON_CAST_START / 4 ON_SPELL_ON; run tools/local-extract/anim_keys.py for \`emitOn\`)`);
    }
    if (endChanPath) {
      const ec = abs[endChanPath];
      const row = [ec.chan.begin, ec.chan.loop, ec.chan.end].map((k) => J(k, m > 0 ? m : 0)).filter(Boolean);
      if (row.length) c.end = row.length > 1 ? row : row[0];
      // its loop waits for the attack-finish event (`chan.wait`), which its RangedAttack sends as its projectile ends (`fin`):
      // `endProj` s after the begin clip's OnAttack frame (render/spine.js _skillEnd). A wait with nothing known to end it stops
      // the build: the loop would otherwise play for its clip's length
      if (ec.chan.wait && row.length === 3) {
        if (!(ec.fin?.life > 0)) throw new Error(`anim-keys: ${s?.id} ${endChanPath}: its channel waits for an attack-finish event and no projectile life ends it (docs/rules/render.md 「스킬 끝 채널의 루프」)`);
        c.endProj = ec.fin.life;
      }
      why.push(`end chan ${endChanPath}${c.endProj ? ' wait' : ''}`);
    }
    if (respawn > 0) why.push(`respawn ${names[respawn]}`);
    if (held) why.push(`held ${names[m]}`);
    // another ability of the skill with a clip of its own (望 S3 `SpawnAnim` beside its channel)
    const other = Object.keys(abs).find((p) => p !== castPath && p !== endPath && clipKeyOf(abs[p]) && !abs[p].chan);
    if (cast?.chan && other && cast.loop && cast.loop === sIdle) {
      // a channel that holds the mode's Idle pair is the stance; the other ability's clip is the attack
      c.begin ??= cast.begin; c.end ??= cast.end; c.idle = cast.loop; c.loop = abClip(abs[other], m > 0 ? m : 0)?.loop ?? null; loopAb = abs[other];
      why.push(`chan ${castPath || 'root'} stance, attack ${other}`);
    } else if (cast?.chan && sIdle && castPath && ma?.loop && !ma.stance && ma.loop !== out.attack?.loop && ma.loop !== cast.loop) {
      // a charge before a mode that rests and attacks on clips of its own (谬因 S3 `Charge`): it opens the skill — begin, loop and
      // end within its cast time, render/spine.js castCharge —, the mode attacks
      c.begin ??= cast.begin; c.charge = { loop: cast.loop, end: cast.end }; why.push(`chan ${castPath} = begin`);
    } else if (cast?.chan) {
      c.begin ??= cast.begin; c.loop = cast.loop; c.end ??= cast.end; loopAb = abs[castPath]; why.push(`chan ${castPath || 'root'}`);
    } else if (cast?.loop) {
      c.loop = cast.loop; loopAb = abs[castPath]; why.push(`cast ${castPath || 'root'}`);
      // the skill's own ThreePart attack (信仰搅拌机 S1, 雪猎 S2): its begin opens the skill
      if (cast.begin) c.begin ??= cast.begin;
      if (cast.end) c.end ??= cast.end;
      // a one-shot cast before a mode that attacks with a clip of its own (余 S3 `CastAnimation`): the cast is the begin
      // (no `_endAnimKey` either: 森蚺 S3 `Hensin`, whose mode rests on the Idle pair the Default mode has too)
      if (!cast.begin && !cast.end && !c.begin && sIdle && (J(abs[castPath].end, m) === sIdle || respawn > 0 || !abs[castPath].end) && ma?.loop && !ma.stance && ma.loop !== out.attack?.loop && ma.loop !== cast.loop) {
        c.begin = cast.loop; c.loop = null; loopAb = null; why.push('cast = begin');
      } else if (respawn > 0 && c.begin && !cast.begin && !cast.end && ma?.loop && !ma.stance && ma.loop !== cast.loop) {
        // the 【移动】's own clip beside the prefab's begin (贝洛内 S3 FlyToTarget Skill_3_ReStart_Begin): no attack — the mode attacks
        c.loop = null; loopAb = null; why.push('cast = move');
      }
    }
    // the mode attacks with no clip: the skill's clip stays on as the stance (薄绿 S2 / 小满 S2 beside their own channel)
    if (ma?.stance && c.loop) { c.stance = true; why.push(`mode ${names[work]} stance`); }
    if (!c.loop && ma) {
      if (ma.stance) { c.stance = true; why.push(`mode ${names[work]} stance`); }
      else if (ma.loop && ma.loop !== out.attack?.loop) {
        c.loop = ma.loop; loopAb = attackAbility(modes[work]?.abilities); why.push(`mode ${names[work]} attack`);
        // its clip is the mode's attack, no clip of the cast: nothing plays until that attack (spine.js setSkill)
        c.modeAttack = true;
        // an attack channel of the mode beside the skill's own begin (歌蕾蒂娅 S2): its begin / end frame each spell of attacks
        // (`chanBegin`: every swing of the mode plays the channel — render/spine.js _chanOf)
        if (ma.chan && c.begin && ma.begin) { c.attackBegin = ma.begin; c.chanBegin = true; if (ma.end) c.attackEnd = ma.end; }
        // a ThreePart attack's begin opens its first attack only (送葬人 S2), else the skill
        if (ma.begin && ma.first) c.firstAttackBegin = ma.begin;
        else if (ma.begin && !c.begin) c.begin = ma.begin;
        // its end key closes a spell of attacks: back to the skill's own idle when it has one (`attackEnd`, 伺夜 S3
        // `Skill3_ABC_Idle_Into`), else the clip the renderer closes the attacks with (`end`, 送葬人 S2 `Skill_Right_End`)
        if (ma.end && ma.end !== c.loop) { if (c.idle) c.attackEnd = ma.end; else c.end ??= ma.end; }
        if (ma.after && ma.after !== idle && !c.idle) c.idle = ma.after;
      } else if (ma.loop) { c.plain = true; why.push(`mode ${names[work]} plain`); }
    }
    // a clip an ability emits as the skill starts (AnimationEmitBehaviour, 缄默德克萨斯 S2 / S3 `Start_n`) opens it
    const emitted = Object.values(abs).flatMap((a) => a?.emit || []).find((k) => k !== 'Idle' && J(k, m > 0 ? m : 0));
    if (emitted && !c.begin) { c.begin = J(emitted, m > 0 ? m : 0); why.push(`emit ${emitted}`); }
    // a first attack of its own (折桠 S2 `FirstAttack`, a whole attack, not a ThreePart begin): the clip of the swing the sim
    // names with that ability (render/spine.js swing)
    if (firstPath && c.loop && !c.firstAttackBegin && !c.begin) {
      const f = J(modes[m].abilities[firstPath].key, m);
      if (f && f !== c.loop) { c.signals = { [firstPath.split('/').pop()]: f }; why.push(`first ${firstPath}`); }
    }
    if (cast?.loop && cast.loop === out.attack?.loop && !c.begin) {
      // (a CastSkill's own ability on the attack clip plays it at the cast, a ReplacementSkill's in the attack it takes: render/spine.js
      // setSkill knows which from the 'skill' event)
      if (castPath === '' && c.loop === cast.loop) c.castClip = true;
      c.loop = null; loopAb = null; why.push('cast = attack');
    }
    // the clip the cast ability closes on (`_endAnimKey`: AbstractAnimatedAbility.OnCastEnd) is the end of the skill's one clip
    // (`Idle` is the rest it goes back to)
    const closing = (ab) => (ab?.end && ab.end !== 'Idle' ? J(ab.end, m > 0 ? m : 0) : null);
    if (c.loop && c.loop === cast?.loop) c.end ??= closing(abs[castPath]);
    // the group's other children with a clip of their own: the cast's variants, by the child's name (a kit's `castVariant`)
    for (const p of c.loop && castPath != null ? s?.first || [] : []) {
      const alt = p !== castPath ? abClip(abs[p], m > 0 ? m : 0) : null;
      if (alt?.loop && alt.loop !== c.loop) (c.variants ||= {})[p] = { loop: alt.loop, end: closing(abs[p]) };
    }
    const endM = endModeOf(i);
    // no mode of its own, only the pair around it (司霆惊蛰 S1: S1_Landing, whose attack is the strike, and S1_TakeOff, the mode
    // the skill ends in — `skillEnd`): the name rule's pick attacks as the skill casts, so its attack clip also opens the skill
    // (render/spine.js _afterBegin queues no loop that is the begin itself), and the end mode's attack closes it
    const pair = m > 0 && endM > 0 && endM !== m ? /^(.*)_(TakeOff|Landing)$/.exec(names[m]) : null;
    if (pair && names[endM].startsWith(`${pair[1]}_`) && c.modeAttack && !c.begin) {
      c.begin = c.loop; delete c.modeAttack; why.push(`begin ${names[m]}`);
      const ab2 = modes[endM]?.abilities || {};
      const a = abClip(attackAbility(ab2) ?? Object.values(ab2).find((x) => clipKeyOf(x)), endM);
      if (a?.loop && !c.end) { c.end = a.loop; why.push(`end ${names[endM]}`); }
    }
    // the modes around the skill's own (`<mode>_TakeOff` before it, `<mode>_End` / `_Landing` after it: 蒂比 S1, 纯烬艾雅法拉 S3)
    // attack once with its opening / closing clip — the other way round when the skill ends in its `<mode>_TakeOff` (`skillEnd`):
    // it lands first and takes off as it ends (司霆惊蛰 S2 / S3: S2_Landing, S2, S2_TakeOff)
    const upLast = m > 0 && endM > 0 && names[endM] === `${names[m]}_TakeOff`;
    const side = (suffixes, loopSuffix) => {
      // (`<stem>Loop` with `<stem>Start` / `<stem>End` beside it: 风絮 S1_FlyLoop, S1_FlyStart, S1_FlyEnd)
      const stem = m > 0 ? /^(.*)Loop$/.exec(names[m] || '')?.[1] : null;
      for (const suf of [...suffixes, ...(stem ? [null] : [])]) {
        const n = m > 0 ? names.indexOf(suf ? `${names[m]}_${suf}` : `${stem}${loopSuffix}`) : -1;
        const abs2 = modes[n]?.abilities || {};
        const a = n > 0 ? abClip(attackAbility(abs2) ?? Object.values(abs2).find((x) => clipKeyOf(x)), n) : null;
        if (a?.loop) return [a.loop, names[n]];
      }
      return [null];
    };
    const [sb, sbm] = side(upLast ? ['Landing'] : ['TakeOff'], 'Start');
    if (!c.begin && sb) { c.begin = sb; why.push(`begin ${sbm}`); }
    const [se, sem] = side(upLast ? ['TakeOff'] : ['End', 'Landing'], 'End');
    if (!c.end && se) { c.end = se; why.push(`end ${sem}`); }
    // a stance (the mode attacks with no clip) or a mode without an attack: its Idle pair is the skill's clip
    if (!c.loop && c.idle && (c.stance || !ma)) { c.loop = c.idle; if (!c.stance) c.idle = null; }
    // the skin's mix clips between the mode's own Idle pair and its attack (澄闪 S1: Skill_Idle → Skill_Attack via
    // Skill_Start, back via Skill_End) open a swing from that rest and close a spell of attacks, as the plain attack's
    if (c.idle && c.loop && c.idle !== c.loop) {
      const ab = mix(c.idle, c.loop), ae = mix(c.loop, c.idle);
      if (ab && !c.attackBegin) c.attackBegin = ab;
      if (ae && !c.attackEnd) c.attackEnd = ae;
    }
    // (`endMix`: that end is the skin's mix clip back to Idle — the client plays it only as the unit goes to rest (IdleState.OnEnter
    // → PlayAnimation Idle), so an attack that goes on as the skill ends plays over it: render/spine.js _endPlaying)
    if (!c.end) { c.end = mix(c.loop, idle) ?? (c.idle ? mix(c.idle, idle) : null); if (c.end) c.endMix = c.end; }
    if (!c.begin && (c.idle || c.loop)) c.begin = mix(idle, c.idle ?? c.loop) ?? (c.idle && c.loop ? mix(idle, c.loop) : null);
    if (!c.loop && !c.begin && !c.idle) { why.push('attack'); c.via = 'attack'; }
    // no clip of its own for sure: no begin, no ability of its own with a clip but the plain attack's, and no mode or a mode
    // that attacks with the plain key and keeps Idle (白面鸮 S1 skcom_heal_up, 送葬人 S1, 跃跃 S1 — its ability is `Attack`)
    const castPlain = !cast || cast.loop === out.attack?.loop || (!cast.loop && !cast.begin);
    const modePlain = m <= 0 || (ma && !ma.stance && ma.loop === out.attack?.loop && !pairs(m).Idle && !sb && !se);
    if (!s?.begin && !endPath && castPlain && modePlain && !Object.values(abs).some((a) => a?.emit?.length)) c.clipless = true;
    const dn = downOf([abs, m > 0 ? m : 0], ...(work > 0 ? [[modes[work]?.abilities, work]] : []));
    if (dn) c.down = dn;
    if (c.modeAttack && (c.begin || c.stance || (c.idle && c.idle !== c.loop))) delete c.modeAttack;
    return { c, why: why.join(', ') || '-', m, held, respawn, loopAb: c.loop ? loopAb : null };
  };
  // what mode `to` changes in the roles `c` skill `i` has in mode `m` (a mode the skill's buff picks by the facing or the cast), or
  // null: nothing, no such mode, or a skeleton without the clips of its Idle pair
  const modeOver = (s, i, m, c, to) => {
    if (!Number.isInteger(to) || to <= 0 || to === m || !modes[to] || (pairs(to).Idle && !J('Idle', to))) return null;
    const d = skillRole(s, i, to).c;
    const o = {};
    // (the skill prefab's begin does not depend on the mode: a mode without a begin of its own keeps it)
    if (!d.begin) delete d.begin;
    for (const f of MODE_FIELDS) if (Object.hasOwn(d, f) && JSON.stringify(d[f] ?? null) !== JSON.stringify(c[f] ?? null)) o[f] = d[f] ?? null;
    // the mode's abilities replace the other's path by path: a clip the role does not name (号角 S3(D)'s ranged
    // `Skill_Down_3_Loop` for S3's `Skill_3_B_Loop`, a 要塞 pair: render/units.js FORTRESS_CLIPS) swaps by name
    const swap = {};
    const from = m > 0 ? modes[m]?.abilities || {} : {};
    for (const [p, ab] of Object.entries(modes[to].abilities || {})) {
      const a = J(clipKeyOf(from[p]), m);
      const b = J(clipKeyOf(ab), to);
      if (a && b && a !== b) swap[a] = b;
    }
    if (Object.keys(swap).length) o.swap = swap;
    return Object.values(o).some((v) => v != null) ? o : null;
  };
  (op?.skills || []).forEach((s, i) => {
    const r = skillRole(s, i);
    const { c, m, held, respawn, loopAb } = r;
    let why = r.why;
    // the skill prefab's begin when the unit was deployed facing down (BasicSkill.get_beginAnim: `_beginAnimDown`)
    const bd = J(s?.beginDown);
    if (bd && bd !== c.begin) c.beginDown = bd;
    // a facing-down end only the skin's mix table names, from its skill clips back to Idle (클로저 S2 / S3; no such row facing right)
    if (!c.end && c.down?.map) {
      const ed = mix(c.down.map[c.idle], idle) ?? mix(c.down.map[c.loop], idle);
      if (ed) c.endDown = ed;
    }
    // the skill's clips whose skin mix row back to Idle names a clip the skeleton lacks (蕾缪安 S1's Skill_Down_1_Loop → Idle row
    // Skill_Down_1_End): SpineAnimator.PlayAnimation fails on that row and plays nothing, so a skill that ends on one leaves it on
    // the track to play out and hold its last frame (render/spine.js setSkill; docs/rules/sim.md 「스켈레톤에 없는 믹스 클립」)
    const holds = [c.loop, c.idle, ...Object.values(c.down?.map || {})].filter((n, k, all) => has(n) && all.indexOf(n) === k && mixLost(n, idle));
    if (holds.length) c.endHold = holds;
    // the mode its buff switches to when the unit faces down (anim_keys.py down_modes: an IfElse on
    // CheckCharacterDefaultDirection / CheckFaceDirection DOWN before SwitchMode): that mode's roles, by `by`
    // — not on a skeleton without the Idle that mode pairs (the Back one)
    const dm = modeOver(s, i, m, c, s?.downMode);
    if (dm) { c.downMode = { by: s.downBy || 'deploy', ...dm }; why += `, down ${names[s.downMode]}`; }
    // the mode its buff switches to from the second cast of a deployment on (anim_keys.py later_modes: 提丰 S2's S2+, facing
    // down S2+[DOWN]): the cast variant `later` (a kit's `castVariant`), with a facing-down mode of its own
    const lv = modeOver(s, i, m, c, s?.later?.mode);
    if (lv) {
      const ld = modeOver(s, i, s.later.mode, { ...c, ...lv }, s.later.downMode);
      (c.variants ||= {}).later = { ...lv, downMode: ld ? { by: s.later.downBy || 'deploy', ...ld } : null };
      why += `, later ${names[s.later.mode]}${ld ? ` / down ${names[s.later.downMode]}` : ''}`;
    }
    out.skills[i] = c;
    out.why[i] = why;
    meta[i] = { m, held, respawn, loopAb };
  });
  out.tables = keyTables(op, out, meta, { J, pairs, abClip });
  return out;
}

/**
 * Whether a skill whose prefab makes a mode the default one (`_defaultModeIndex` > 0) switches back to the Default mode
 * itself (`mode` 0: the switch_mode its buff names — 止颂 S2 `lessng_s2[switch_mode]`, a SwitchMode to 0 on ON_BUFF_FINISH):
 * the mode lasts the skill's run (the sim's skill window, a PASSIVE skill with a duration started by every deployment), so
 * its clips are the skill's roles — begin, idle, attack, the skin's mix back to Idle as its end, the Born pair as its deploy —
 * and not the unit's resting clips for the whole battle (putEquip). docs/rules/render.md 「Spine 클립 커버리지」 I.
 * @param {{ defaultMode?: unknown, mode?: unknown } | null | undefined} s the skill's anim-keys record
 */
function modeEndsWithSkill(s) {
  return Number.isInteger(s?.defaultMode) && /** @type {number} */ (s?.defaultMode) > 0 && s?.mode === 0;
}

/**
 * The clip rows the keys give (overlayKeyRoles applies them with the anim-overrides.mjs put* appliers, before the hand
 * rows): `alts` (an AbilityRandomGroup / sequential ability group around an attack, an UberAnimationEffectEmitter's
 * `_replaceGroup`), `combat` (the mode's `_combat` where its clip is not the attack's), `up` (an `_upAnimKey`),
 * `equip` (the `_defaultModeIndex` mode's Born / Idle / attack), `states` (the skill mode's Die / Stun / Born
 * pairs), `first` (a ThreePart attack's first-attack begin).
 */
function keyTables(op, out, meta, { J, pairs, abClip }) {
  const modes = op?.modes || [];
  const names = modes.map((md) => md.name);
  const tables = { alts: {}, combat: {}, up: {}, equip: {}, states: {}, first: {} };
  // the turns of an ability: its emitter's `_replaceGroup`, else the group it is a child of
  const turnsOf = (abs, path, m) => {
    const rec = abs?.[path];
    let alts, how;
    if (rec?.turns) {
      alts = rec.turns.anims.map((k) => J(k, m));
      how = { pick: rec.turns.loop === 1 ? 'random' : 'loop' };
    } else {
      const g = Object.values(abs || {}).find((a) => a?.group?.of?.includes(path))?.group;
      if (!g) return null;
      alts = g.of.map((q) => J(clipKeyOf(abs[q]), m));
      // AbilityRandomGroup `_selectMethod` 0 = random (`_diffFromLastOneIfNotFirst`: never the clip just played), 1 = in
      // turn from its second child (render.md B); a sequential AbilitySelectableGroup = in turn from the first
      how = g.seq ? { pick: 'loop' } : g.method === 0 ? { pick: g.diff ? 'other' : 'random' } : g.method === 1 ? { pick: 'loop', from: 1 } : null;
    }
    alts = [...new Set(alts.filter(Boolean))];
    return how && alts.length > 1 ? { alts, ...how } : null;
  };
  const addAlts = (abs, path, m) => {
    const tr = path != null ? turnsOf(abs, path, m) : null;
    if (tr) for (const n of tr.alts) tables.alts[n] ??= tr;
    return tr;
  };
  // a group's own record (仇白 `Body/Combat`) has no key: its children are the clips
  const combatOf = (m, than) => {
    const ab = modes[m]?.abilities || {};
    const cp = modes[m]?.combat;
    if (!cp || !ab[cp]) return null;
    if (ab[cp].group) {
      const g = ab[cp].group;
      const alts = [...new Set(g.of.map((q) => J(clipKeyOf(ab[q]), m)).filter(Boolean))];
      if (alts.length > 1 && g.method === 0) return { alts, pick: g.diff ? 'other' : 'random' };
      return alts.length === 1 && alts[0] !== than ? alts[0] : null;
    }
    const clip = abClip(ab[cp], m)?.loop;
    if (!clip || clip === than) return null;
    // its own `_upAnimKey` (霜叶's Combat_Up: render/spine.js plays a clip's `up` on the Back model)
    const up = ab[cp].up ? J(ab[cp].up, m) : null;
    return up && up !== clip ? { loop: clip, up } : clip;
  };
  modes.forEach((md, n) => addAlts(md.abilities, attackPath(md.abilities), n));
  const a0 = attackAbility(modes[0]?.abilities);
  if (out.attack) {
    const cb = combatOf(0, out.attack.loop);
    if (cb) tables.combat.attack = cb;
    const up = a0?.up ? J(a0.up, 0) : null;
    if (up) tables.up.attack = up;
    if (out.attack.firstBegin) tables.first.attack = { begin: out.attack.begin, end: out.attack.end };
  }
  (op?.skills || []).forEach((s, i) => {
    const c = out.skills[i];
    const { m, held, respawn, loopAb } = meta[i] || {};
    const mm = m > 0 ? m : 0;
    for (const p of Object.keys(s?.abilities || {})) if (s.abilities[p]?.turns) addAlts(s.abilities, p, mm);
    if (c?.loop && !c.via && !c.plain) {
      if (m > 0 && !held) {
        const cb = combatOf(m, c.loop);
        if (cb) (tables.combat.skills ||= {})[i] = cb;
      }
      const up = loopAb?.up ? J(loopAb.up, mm) : null;
      if (up && up !== c.loop) (tables.up.skills ||= {})[i] = up;
    }
    // the mode it holds from the deployment (`_defaultModeIndex`): its resting clips — not when the skill ends it (its roles)
    const dm = Number.isInteger(s?.defaultMode) && s.defaultMode > 0 && !modeEndsWithSkill(s) ? s.defaultMode : null;
    const ap = dm != null && modes[dm] ? attackPath(modes[dm].abilities) : null;
    const at = ap != null ? abClip(modes[dm].abilities[ap], dm) : null;
    if (dm != null && /_TakeOff$/.test(modes[dm]?.name || '')) {
      // a take-off mode (予愿安洁莉娜 S1 `S1_TakeOff`): she deploys on its one attack, the take-off clip
      if (at?.loop && at.loop !== out.deploy) tables.equip[i] = { deploy: at.loop };
    } else if (dm != null && modes[dm]) {
      const e = {};
      const dep = pairs(dm).Born ? J('Born', dm) : null;
      if (dep && dep !== out.deploy) e.deploy = dep;
      const id = J('Idle', dm);
      if (id && id !== out.idle) e.idle = id;
      if (at?.loop && at.loop !== out.attack?.loop) {
        e.attack = { begin: null, loop: at.loop, end: null };
        const tr = turnsOf(modes[dm].abilities, ap, dm);
        if (tr) Object.assign(e.attack, tr);
      }
      if (Object.keys(e).length) tables.equip[i] = e;
    }
    // the skill's mode pairs Die / Stun / Born with clips of its own — its respawn mode's pairs first, the mode the skill
    // spends its time in (Mon3tr S3 `S3_Reborn`: Born → Skill_3_ReStart as she lands, Die → Skill_3_End; her S3 mode is
    // also the prefab's default one, `held`)
    if (m > 0 && (!held || respawn > 0)) {
      const st = {};
      for (const [f, key, base] of [['die', 'Die', out.die], ['stun', 'Stun', null], ['deploy', 'Born', out.deploy]]) {
        const pm = respawn > 0 && pairs(respawn)[key] ? respawn : held ? -1 : m;
        // (a Stun→Die pair, 耀骑士临光 S2, is not drawn: a stun keeps the Stun clip)
        const v = pm > 0 && pairs(pm)[key] && !(key === 'Stun' && pairs(pm)[key] === 'Die') ? J(key, pm) : null;
        if (v && v !== base && v !== key) st[f] = v;
      }
      // the 【返回】 comes back in the skill mode's `<mode>_Restore` (乌尔比安 / 贝洛内 S3): its Born pair, the sim's deploy key 'back'
      const back = names.indexOf(`${names[m]}_Restore`);
      if (back > 0 && pairs(back).Born) st.deploys = { back: J('Born', back) };
      if (Object.keys(st).length) tables.states[i] = st;
    }
  });
  return tables;
}

/**
 * The skin's mix clips into the clips an attack strikes in (chararts SpineAnimator `_mixSettings`, .cache/anim-keys.json
 * `skin.mix` rows [from, to, mix clip]) as { to: { from: mix clip } } — rows whose three clips the skeleton has and whose
 * target has an OnAttack frame (`hits`: the sim times a mix only into such a clip, server/sim/ai.js attackTiming `from`) —, or
 * null when none. The renderer plays one when the sim's 'swing' names the clip it comes from (render/spine.js swing: a mode
 * switch mid-attack, 阿柯尔特 S2 Attack → Skill_2_Begin → Skill_2_Loop; docs/rules/render.md 「Spine 클립 커버리지」 I).
 * @param {unknown} rows @param {Record<string, number> | undefined} durations @param {Record<string, unknown> | undefined} hits
 * @returns {Record<string, Record<string, string>> | null}
 */
export function mixTable(rows, durations, hits) {
  const has = (n) => typeof n === 'string' && Object.hasOwn(durations || {}, n);
  /** @type {Record<string, Record<string, string>>} */
  const out = {};
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!Array.isArray(r) || r[0] === r[1] || !has(r[0]) || !has(r[1]) || !has(r[2])) continue;
    const h = hits?.[r[1]];
    if (!Array.isArray(h) || !h.length) continue;
    (out[r[1]] ??= {})[r[0]] ??= r[2];
  }
  return Object.keys(out).length ? out : null;
}

/**
 * The key-table speeds (keyRoles `clipSpeed`) of the clips skill role `c` opens and closes with — its begin, its end (one
 * clip or a row) and their facing-down forms — as { clip: speed }, or null when none has one.
 * @param {Record<string, unknown>} c @param {Record<string, number> | undefined} clipSpeed
 */
export function skillClipSpeeds(c, clipSpeed) {
  if (!clipSpeed) return null;
  const dm = /** @type {Record<string, unknown> | undefined} */ (c.downMode);
  const names = [c.begin, c.end, c.beginDown, c.endDown, dm?.begin, dm?.end].flat();
  /** @type {Record<string, number>} */
  const out = {};
  for (const n of names) if (typeof n === 'string' && clipSpeed[n] > 0) out[n] = clipSpeed[n];
  return Object.keys(out).length ? out : null;
}

/**
 * Skills whose clips the keys do not settle yet: the guess by name and the hand tables (anim-overrides.mjs) stay. charId →
 * 0-based skill indices.
 */
export const KEY_ROLE_HOLD = Object.freeze({
  // none left: 乌尔比安 S3 (its respawn mode), 予愿安洁莉娜 S3 (`RestoreAbility`) and 卡涅利安 (the charged cast's `_Enhance` mode:
  // anim-overrides.mjs SKILL_VARIANTS) come from the keys since 2026-10-23
});

/**
 * Lay the roles from the keys (keyRoles) over the resolver's guess by name (`anims`, mutated): idle / deploy / die where the
 * keys give a clip (they agree with the guess on every operator; the attack's exceptions — 玛恩纳's non-damaging Idle_2,
 * 丰川祥子's Combat first, 灰毫's melee / ranged pair — stay with the guess and units.js), and every skill but KEY_ROLE_HOLD's:
 * one without a clip of its own (`via: 'attack'`, no begin) or whose mode attacks with the plain clip attacks with the attack
 * role; else its begin / loop / end / idle, a mode attack's first-attack begin and spell end; then the table rows of
 * keyTables through the anim-overrides.mjs appliers. The hand tables (anim-overrides.mjs) and the mode-attack rule come after.
 * @param {Record<string, unknown>} anims resolveRoles output
 * @param {ReturnType<typeof keyRoles>} kr
 * @param {string} [charId]
 */
export function overlayKeyRoles(anims, kr, charId = '') {
  if (!anims || !kr) return anims;
  for (const f of ['idle', 'deploy', 'die']) if (kr[f]) anims[f] = kr[f];
  if (kr.clipless) anims.clipless = kr.clipless;
  if (!anims.attack) return anims;
  // the facing-down clips of the Default mode's abilities, on the attack role (a role keyed by clip name: harmless where the
  // attack role stays the guess)
  if (kr.attackDown) anims.attack.down = kr.attackDown;
  // numbered attack clips the name guess took in order, where the skin's key table says which is which (棘刺: key Attack →
  // Attack_2, the blocked enemy's Combat → Attack_1)
  if (kr.attack?.loop && kr.tables?.combat?.attack && anims.attack.via === 'attackAny' && !anims.attack.alts && kr.attack.loop !== anims.attack.loop) {
    const down = anims.attack.down;
    anims.attack = { ...kr.attack, ...(down ? { down } : null) };
  }
  // the skin's mix clips around the attack the name guess also took (澄闪: Attack_Start / Attack_End beside a plain
  // Attack, which the guess leaves without begin / end); before the skills copy the attack role
  // (a ThreePart first-attack begin comes later, as the table row putFirst applies: 斯卡蒂's skills keep no begin of it)
  if (kr.attack?.loop && kr.attack.loop === anims.attack.loop && !kr.attack.firstBegin) {
    for (const f of ['begin', 'end']) if (!anims.attack[f] && kr.attack[f]) anims.attack[f] = kr.attack[f];
    if (kr.attack.attackBegin && kr.attack.attackBegin === anims.attack.begin) anims.attack.attackBegin = kr.attack.attackBegin;
  }
  const hold = KEY_ROLE_HOLD[charId] || [];
  for (const [i, k] of Object.entries(anims.skills ? kr.skills || {} : {})) {
    if (!k || hold.includes(Number(i)) || !Object.hasOwn(anims.skills, i)) continue;
    let c;
    if (k.via === 'attack' || k.plain || (!k.loop && !k.idle)) {
      c = { ...anims.attack, via: 'attack', index: Number(i), idle: null };
      if (k.begin) c.begin = k.begin;
      if (k.end && !k.clipless) c.end = k.end;
      if (k.endMix && c.end === k.endMix) c.endMix = k.endMix;
      if (k.endProj && c.end === k.end) c.endProj = k.endProj;
      if (k.endAt && c.end === k.end) c.endAt = k.endAt;
      if (k.castClip) c.castClip = true;
      if (k.down) c.down = { by: c.down?.by ?? k.down.by, map: { ...k.down.map, ...c.down?.map } };
    } else {
      c = { begin: k.begin, loop: k.loop, end: k.end, idle: k.idle, index: Number(i) };
      for (const f of ['firstAttackBegin', 'attackBegin', 'chanBegin', 'attackEnd', 'down', 'signals', 'modeAttack', 'endProj', 'endAt', 'endMix', 'variants', 'charge']) if (k[f]) c[f] = k[f];
      // the mode attacks with no clip (anim-overrides.mjs applyModeAttacks reads the same from the attack timing file, which
      // has nothing where the mode's attack is not `Body/Attack`: 信仰搅拌机 Sk3, 小满 S2, 薄绿 S2)
      if (k.stance) c.stance = true;
    }
    // facing down: the skill prefab's begin, the mode its buff switches to (keyRoles)
    for (const f of ['beginDown', 'endDown', 'downMode', 'endHold']) if (k[f]) c[f] = k[f];
    // the key-table speeds of the clips the skill opens and closes with (render/spine.js setSkill / _skillEnd play them at
    // it: 崖心 S1 / S2's channel Skill_Start / Skill_End, 安哲拉 S2's Skill2_Begin); an attack clip's is the sim's swing
    // (render/spine.js swing fits its OnAttack frame to the sim's strike)
    const sp = skillClipSpeeds(c, kr.clipSpeed);
    if (sp) c.speeds = sp;
    anims.skills[i] = c;
    if (anims.skill && anims.skill.index === Number(i)) anims.skill = c;
  }
  // the table rows the keys give; a row of the attack role only where the keys' attack is the resolver's (玛恩纳, 丰川祥子,
  // 灰毫 and the 阵法术师 without a Default attack differ: the attack role stays the guess)
  const tb = kr.tables || {};
  const same = !!(kr.attack && anims.attack.loop === kr.attack.loop);
  const skillsOnly = (row) => (row && !same ? { ...row, attack: undefined } : row);
  putAlts(anims, tb.alts || {});
  putCombat(anims, skillsOnly(tb.combat) || {});
  putEquip(anims, tb.equip || {});
  putUp(anims, skillsOnly(tb.up) || {});
  putFirst(anims, skillsOnly(tb.first) || {});
  putStates(anims, tb.states || {});
  return anims;
}

/**
 * The facing-down clips of abilities ([abilities, mode] pairs): AbstractAnimatedAbility `_downAnimKey` / `_downEndAnimKey`
 * (GetAnimKey / OnCastEnd: down, then up, then the plain key), a ThreePart attack's or channel's `_down` bundle
 * (`_overrideDownAnimation`: ThreePartOneshotAnimation / ThreePartChannelingAnimation._GetAnimBundle) —
 * as { by, map: { clip: its facing-down clip } }, with the skin's mix clips from / to Idle of each pair. The renderer swaps
 * a clip for its entry as the ability casts when the unit faces down (`by` 'face': `_faceToTarget`) or was deployed facing
 * down ('deploy'; 'deploy+face' either — render/spine.js _dn)
 * @param {[Record<string, unknown> | undefined, number][]} sources @param {(key: unknown, m: number) => string | null} J clip of a key in a mode
 * @param {(from: string | null, to: string | null) => string | null} mix the skin's mix clip between two clips @param {string | null} idle
 */
function downClips(sources, J, mix, idle) {
  const map = {};
  let by = null;
  const put = (from, to, b) => { if (from && to && from !== to && from !== idle && !map[from]) { map[from] = to; by ??= b; } };
  for (const [abs, m] of sources) {
    for (const ab of Object.values(abs || {})) {
      for (const [part, loop] of [['three', 'oneshot'], ['chan', 'loop']]) {
        const td = ab?.[part]?.down;
        if (!td) continue;
        for (const f of ['begin', loop, 'end']) put(J(ab[part][f], m), J(td[f], m), td.by);
        const L = J(ab[part][loop], m), D = J(td[loop], m);
        if (L && D) { put(mix(idle, L), mix(idle, D), td.by); put(mix(L, idle), mix(D, idle), td.by); }
      }
      if (!ab?.dby) continue;
      const L = ab.key ? J(ab.key, m) : null;
      const D = J(ab.down, m);
      put(L, D, ab.dby);
      // the clips its emitters play in place of the two keys, turn by turn (谬因 S1: Skill_1_Loop_A / _B, Skill_Down_1_Loop_A / _B)
      const up = ab.src === ab.key ? ab.turns : null;
      if (up && ab.turnsDown) {
        if (up.anims.length !== ab.turnsDown.anims.length || up.loop !== ab.turnsDown.loop) throw new Error(`anim-keys: the facing-down turns ${ab.turnsDown.anims.join(', ')} do not pair with ${up.anims.join(', ')}`);
        up.anims.forEach((k, i) => put(J(k, m), J(ab.turnsDown.anims[i], m), ab.dby));
      }
      put(J(ab.end, m), J(ab.downEnd, m), ab.dby);
      if (L && D) { put(mix(idle, L), mix(idle, D), ab.dby); put(mix(L, idle), mix(D, idle), ab.dby); }
    }
  }
  return Object.keys(map).length ? { by, map } : null;
}

/**
 * Roles from a summon's prefab keys (tools/local-extract/anim_keys.py `tokens[id]`: its modes' hooker pairs, attack / combat
 * keys, the abilities that switch its mode, its skin key table) for one skeleton: { base, tmodes, wait } — `base` the Default mode's
 * clip set (the summon's own roles; a role its keys name no clip for is absent), `base.idle` the Default
 * mode's Idle (the mode a rally-point summon is reborn into; 缪尔赛思's 流形 rests in Idle_1 there, the name guess took the
 * Melee mode's A_Idle — docs/rules/render.md 「Spine 클립 커버리지」), `tmodes` per other mode name the clip set that mode
 * draws as a units.js form: { change?, roles: { idle, deploy?, attack?, channel?, stun?, die? } } — `deploy` the mode's Born clip
 * (悲叹的仆役: Start_2, its special form's Start — the mode switch restarts the born state), `channel` a mode's attack that is one
 * three-part channel (its Skill mode: Skill_Begin / _Loop / _End, `down` its facing-down clips — render/spine.js castChannel),
 * `change` the clip of the ability
 * that switches into it from outside the modes (流形's copy: SwitchToMelee Change_A), `deploy` the clip of the one under
 * the first mode (its reborn / a split copy's birth: A_Start / B_Start), `die` the clip its Die key plays (the record's `die`:
 * the mode's hooker, then the key table — 流形's Default mode Die → Stun), '' when the table or the skeleton has none (the
 * client then plays nothing new: docs/rules/render.md 「소환물의 쓰러짐」). Modes drawing the
 * same as the Default mode and the first mode of a rally point (its puddle) are left out. `wait` is that first mode, which a
 * fallen rally point waits on its tile in (流形, 伺夜's 狼群, 樱桃三号): { [its name]: { idle, die, mix, rise } } — `idle` its Idle,
 * `die` its Die (its owner leaving kills it there), `mix` the skin's clip into it by the clip the unit fell on (one it lacks is a cut), `rise` the clip of the switch cast out of it
 * by the mode it comes back in (ReBorn = Start; render/units.js waitForms); null for any other summon. `downMode`: the mode (of
 * `tmodes`) each mode is in when the summon was deployed facing down, by mode name (打字机: Default → Default[D]); null for a
 * summon no buff switches by its direction. `skillDown`: the facing-down clips of its skill abilities (工程蓄水炮's Skill →
 * Skill_Down), as an attack's `down` (downClips). null without keys.
 * @param {KeyRecord} tok @param {Record<string, number>} durations
 */
export function tokenKeyRoles(tok, durations) {
  const modes = tok?.modes || [];
  if (!modes.length) return null;
  const has = (n) => typeof n === 'string' && Object.hasOwn(durations || {}, n);
  const skin = tok?.skin?.keys || {};
  const J = (key, m) => {
    if (typeof key !== 'string' || !key) return null;
    const k = modes[m]?.pairs?.[key] ?? key;
    const name = skin[k] ?? k;
    return has(name) ? name : null;
  };
  /** @param {number} m */
  const dieOf = (m) => {
    const c = tok.die?.[modes[m].name];
    if (typeof c !== 'string') throw new Error(`anim-keys: no Die clip of a summon's mode ${modes[m].name}: run tools/local-extract/anim_keys.py again`);
    return has(c) ? c : '';
  };
  const mix = (from, to) => (tok?.skin?.mix || []).find((x) => x[0] === from && x[1] === to && has(x[2]))?.[2] ?? null;
  const d = modes.findIndex((m) => m.name === 'Default');
  const base = d >= 0 ? d : 0;
  const rest = base > 0 ? J('Idle', 0) : null;
  const switches = tok?.switches || [];
  const rolesOf = (m) => {
    const idle = J('Idle', m);
    const ak = modes[m].attackKey, ck = modes[m].combatKey;
    const loop = J(ak, m), combat = ck && ck !== ak ? J(ck, m) : null;
    const stun = J('Stun', m);
    const born = J('Born', m);
    const r = { idle, ...(born ? { deploy: born } : null) };
    if (loop) r.attack = { begin: null, loop, end: null, ...(combat && combat !== loop ? { combat: { loop: combat } } : null) };
    const down = loop ? downClips([[modes[m].abilities, m]], J, mix, idle) : null;
    if (down) r.attack.down = down;
    const ch = loop ? null : Object.values(modes[m].abilities || {}).find((ab) => ab.chan)?.chan;
    if (ch && J(ch.loop, m)) {
      const part = (c) => ({ begin: J(c.begin, m), loop: J(c.loop, m), end: J(c.end, m) });
      const own = part(ch), dn = ch.down ? part(ch.down) : null;
      const map = dn ? Object.fromEntries(['begin', 'loop', 'end'].filter((k) => own[k] && dn[k]).map((k) => [own[k], dn[k]])) : {};
      r.channel = { ...own, ...(Object.keys(map).length ? { down: { by: ch.down.by, map } } : null) };
    }
    if (stun) r.stun = { begin: null, loop: stun, end: null };
    r.die = dieOf(m);
    return r;
  };
  const baseRoles = rolesOf(base);
  const tmodes = {};
  for (let m = 0; m < modes.length; m++) {
    if (m === base || (base > 0 && m === 0)) continue;
    const roles = rolesOf(m);
    const sw = (from) => switches.find((s) => s.to.includes(m) && (from ? s.from === from : !s.from));
    const born = base > 0 ? sw(modes[0].name) : null;
    if (born && J(born.key, 0)) roles.deploy = J(born.key, 0);
    if (JSON.stringify(roles) === JSON.stringify(baseRoles)) continue;
    const ch = sw(null);
    tmodes[modes[m].name] = { ...(ch && J(ch.key, base) ? { change: J(ch.key, base) } : null), roles };
  }
  const downMode = Object.fromEntries((tok.downMode || []).flatMap((to, m) => (to !== m && tmodes[modes[to]?.name] ? [[modes[m].name, modes[to].name]] : [])));
  return {
    base: baseRoles, tmodes: Object.keys(tmodes).length ? tmodes : null, wait: rest && rest !== baseRoles.idle ? waitOf() : null,
    downMode: Object.keys(downMode).length ? downMode : null,
    skillDown: downClips((tok.skills || []).map((s) => [s?.abilities, base]), J, mix, baseRoles.idle),
  };
  /** The rally point's first mode (above), or null when no ability switches out of it. */
  function waitOf() {
    const out = switches.filter((s) => s.from === modes[0].name && J(s.key, 0));
    if (!out.length) return null;
    const into = (tok?.skin?.mix || []).filter((x) => x[1] === rest && has(x[0]) && has(x[2]));
    const rise = Object.fromEntries(modes.flatMap((m, i) => { const s = out.find((x) => x.to.includes(i)); return s ? [[m.name, J(s.key, 0)]] : []; }));
    return { [modes[0].name]: { idle: rest, die: dieOf(0), mix: Object.fromEntries(into.map((x) => [x[0], x[2]])), rise } };
  }
}
