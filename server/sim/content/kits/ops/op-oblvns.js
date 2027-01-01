// server/sim/content/kits/ops/op-oblvns.js — 丰川祥子 (char_4182_oblvns) 自选 operator kit — local patch: this fork's 선발
// kit (formerly kits/diy.js, docs/LOCAL-PATCH.md 「선발 오퍼레이터」) on upstream's 自选 framework. A collab operator upstream
// leaves out of the 自选 pool; the owner takes her in (shared/local-diy.js LOCAL_DIY_PICKS, tools/build-data.mjs). Kit
// contract: ../README.md ("How to add an operator (自选)"); `chess` = the composed 自选 record (shared/diy.js diyRecordOf).
// fx kinds the client draws / sounds from (render/fxgame.js / fxmap.js; its sound keys `k`, noteSound): 'oblvnsNote' (each note's
// born / track / free / hit / gone, its mode `m`), 'sunBurst' (Fever), 'burst' (S1 note hits), 'spGain' (S2 timbre).
//
// 丰川祥子 (领主) — 颂乐音符 / 毋畏遗忘; S1 新月的苏醒, S2 满月的舞会, S3 残月的余响; Fever
//
// Trait (branch): ranged attacks at 80 % ATK. 颂乐音符: her attacks are homing notes; each note alive gives her (the only
// Ave Mujica member on a remake field) def_penetrate_ratio DEF / magic_resist_penetrate_ratio RES ignore, ≤ max_cnt.
// Notes (local patch 2026-10-06, EN client [uc]projectiles.ab projectile_chr_oblvns* + PRTS 备注; NOTE below): every
// note is simulated here (noteStep) — the engine projectile of a normal attack is taken over (its own onHit = the
// engine's resolveHit lands when the note arrives, with the ATK cached at the shot), skill / blank notes are the kit's. A note flies free (her facing ±20°,
// S1: a ±angle fan) for ≥ `switch` s, then traces its target's hit point (the attack's target; else the nearest selectable enemy
// within `seek` tiles of the NOTE, searched every `tick` s — PRTS "选择自身一定范围内距离音符自身最近的可选目标"); a target that
// dies sends it back to free flight. It ends on a hit, after `delay` (talent bb, client passby_delay 1 s) continuous s
// outside her attack range without a target (PRTS "音符位于自身攻击范围外时，若连续1s以上不存在跟踪目标则消失" — so notes
// fly past the range edge before they go). No timed lifetime: the prefabs' `_lifeTime` 10 has `_lifeTimeType` 2, a type
// that 57 client projectiles use with `_lifeTime` 0 (shields, rays living until their logic ends) — so not a timer
// [inference]; NOTE_SAFETY only bounds a note that could chase forever (a sim guard, not a game rule).
// When she leaves, every note not tracing is cleared (PRTS "自身退场时，清除所有不处于【跟踪移动】状态的音符"). The note
// count is the live notes (client: oblvns_t_1[cnt] +1 on a note's birth, −1 on its end). One note per attack, 8 per S1
// cast S1_GAP apart; S3: 2 piano + 2 organ notes (S3_GAP); S2 in Fever: a second note FEVER_GAP later (FEVER_GAP below). Each note change is a battle.fx 'oblvnsNote' event
// for the client's official note effect (render/fxgame.js).
// 持续攻击 (talent 1, local patch 2026-10-05; namu 4.6 / PRTS 备注): with no enemy in range she keeps attacking at her
// attack interval — each such attack recovers attack-type SP and plays an untargeted note (counts for the stacks), which
// hits whatever it finds near it with the ATK cached at its attack ("所有音符强制使用缓存攻击力与攻击倍率"). No note (and
// no attack) while the tile in front of her has 通行类型 无 (PRTS 备注). Client: 持续攻击 = "RangedAlways" abilities —
// projectile_chr_oblvns_talent (no skill), _s2_t / _s2_slow_t (S2), _s3_phy + _s3_mag (S3).
// Module LOR-Y stage 2+ (talent 1 fromModule): "技能期间远程攻击不再降低攻击力" — no 80 % cut while a skill is active, and
// never one with S2 equipped (PRTS S2 备注 "强化后的第一天赋始终将自身视为技能期间").
// 毋畏遗忘: every damage instance of hers on an enemy (notes too): Fever +cnt; operators inside her current attack range,
// herself included (namu 4.6 "자신을 포함한"; S3's wider range counts), get ASPD +attack_speed (the 范围延伸 to other
// Ave Mujica members has nobody to apply to). Fever (gamedata_const: "Fever累计至450点时，任意一位Ave Mujica成员手动
// 触发技能后，在场所有Ave Mujica成员20秒内会持续释放当前技能"): a skill cast at ≥ 450 starts 20 s in which her skill
// recasts as soon as it ends, SP-free; S2 attacks fire a second note (FEVER_GAP); under S3 a fatal hit does not knock her out until it ends.
// S2 满月的舞会 (a `ToggleSkill`, no duration): piano (from every deployment: ATK +attack@atk, phys) ↔ organ (ASPD
// +attack@attack_speed, arts). The automatic operations cast it once a deployment — `AutoChessBattleTrigger._DoDefaultCheck` →
// `_CheckToggleSkill` refuses a toggled skill —, so the organ stays until she leaves (maintainer decision 2027-01-01, docs/rules/diy.md
// 「사키코 S2」). Her SP fills again all the same: its ability (`PassiveBuffAbility`) is attached, never cast, so the skill is not
// `isAffecting`. A cast by another operator's buff (冻河's S2, `TriggerSkill`) asks `IsTriggerable` only, not the toggle: it switches back.

import { COLS, FATAL_PRIO } from '../../../constants.js';
import { dirVec } from '../../../dir.js';
import { sortEnemyTargets, canTargetEnemy } from '../../../targeting.js';
import { attackTiming, laterSpell, shotEnd } from '../../../ai.js';
import { shotEnds } from '../../../../../shared/shotFlight.js';
import { talentBb, alliesInGridOf, installAura, onDamagedOrVoid, instantKind } from '../shared/tier1.js';
import { hypot, atan2, sin, cos } from '../../../detmath.js';
import { live, selectedSkill, skillGridOf, enemiesIn, ANY } from '../shared/tier6.js';
import { finite as num } from '../../../../../shared/values.js';
import { REACH, CLIENT_TICK } from '../../../projectiles.js';
/** @import { KitFns, KitFn, KitSkill } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { ProfiledUnit } from '../../../professions.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { Projectile } from '../../../projectiles.js' */

/** Per-battle state of this kit (by battle): the Fever gauge per player. */
const STATE = new WeakMap();
/** @param {Battle} battle */
const bstate = (battle) => { let s = STATE.get(battle); if (!s) STATE.set(battle, (s = { fever: new Map() })); return s; };

const FEVER_NEED = 450, FEVER_TIME = 20, NOTE_SAFETY = 60;
/**
 * S2 in Fever (charpack modes S2_Fever / S2_Fever_Mag; 2026-12-04 official client check): each of their attack abilities —
 * Combat and Attack/RangedMulti (`MultiRangedAttack`), Attack/RangedAlways (`MultiProjectileToTileAbility`) — has
 * `_additionalTimes` 1 and `_triggerDelta` 0.2: a second spell, a note of its own (one hit), m_animScale × 0.2 s after the
 * first (`OnWaitForTriggerDelta`, `_waitAttackEventForAllAttacks` off), at the target the cast began with (`_selectTargetTiming` 0;
 * `_allowNoTarget` + `_emitToInputPosWhenTargetIsInvalid`: gone → the note flies free and seeks).
 * Until 2026-12-04 one note hit twice (`w` 2). The modes' GeneralAbilities `ExtraAttack` / `ExtraAttackMelee` (organ notes
 * _s2_slow / _s2_slow_t) are cast by nothing in this mode: no buff template (`TriggerAbility` names only S3's
 * `ExtraAttackMagic`), no prefab component, no Ave Mujica member's prefab names them — talent 2's ComposedRangeTalent
 * `_attachedAbilityNames` only lends them its range. The RangedAlways (blank) ability has no `_animKey`: the client's
 * `AbstractAnimatedAbility.UpdatePlaybackSpeed` finds no clip for it and keeps m_animScale 1, so its spell 2 comes 0.2 s
 * after the first, unscaled (official client check 2026-12-06); the swing's own scale is the RangedMulti / Combat one's.
 */
const FEVER_GAP = 0.2;
/** RangedAlways' timing record (no clip, waits for an OnAttack event — none comes: the strike at the end of the attack interval; `_selectTargetTiming` 1). */
/** @type {import('../../../simdata.js').AttackAnim} */
const BLANK_CLIP = Object.freeze({ noClip: true, wait: true, sel: 1, dur: 0, hit: null, max: -1, pre: 0, face: 1, begin: 0, esc: 0, det: true });
/**
 * S1 (skill prefab `skchr_oblvns_1`, an AbilitySelectableGroup; official client check 2026-12-06): `RangedMulti` (an enemy in
 * range at the cast; `_additionalTimes` 7) spaces its 8 spells `_triggerDelta` 0.1 × m_animScale, `RangedAlways` (none:
 * notes to random tiles) 0.04 × m_animScale; both play `Skill_1` (`_maxAnimScale` 1.2), so m_animScale is the cast's clip
 * scale (skills.js castTiming: attack interval ÷ clip within [0.1, 1.2]). Until 2026-12-06 0.06 s flat.
 */
const S1_GAP = Object.freeze({ multi: 0.1, always: 0.04 });
/**
 * S3 (charpack mode `S3`; official client check 2026-12-06): `Attack/RangedMulti` (`MultiRangedAttack`, `_additionalTimes` 1,
 * `_triggerDelta` 0.1 × m_animScale, `_maxAnimScale` 1) fires its 2 piano notes as two spells, one note each, the second
 * at the first spell's target (`_selectTargetTiming` 0; gone → it flies free); `Attack/RangedAlways` (blank, no clip:
 * m_animScale 1) 0.2 s apart. The organ notes are `GeneralAbilities/ExtraAttackMagic` (RangedMulti: DEF_DES target, else
 * RangedAlways: random tile; `_additionalTimes` 1, `_triggerDelta` 0.05, no clip), cast by `oblvns_s_3[trigger_ability_ranged]`'s
 * ON_BUFF_FINISH `TriggerAbility` (`_checkCanUseAblityFlag`). Each attack ability's `BuffToOwnerDuringAbility` adds that buff
 * on ON_SPELL_ON once per cast (`m_buffAdded`, cleared on ON_CAST_END), so one ExtraAttackMagic — 2 organ notes — per attack:
 * RangedMulti's buff is IMMEDIATELY (`Buff.FetchDuration` → `Misc.GetLifeValue` 0) and ends on its first tick, at the first
 * piano spell; RangedAlways' is LIMITED 0.1 s [추론: her ability blackboard has no `duration` key — the S3 blackboard has
 * none —, so the buff's own `lifeTime` 0.1 holds]. Its `_cooldown` 0.1 never blocks a cast (one per attack). [ASSUMED: engine
 * internals — the IMMEDIATELY buff ending in the same step as the spell, not the next frame.] Until 2026-12-06 one piano
 * note hit twice (`w` 2) and the organ notes left 0.1 / 0.2 s after the attack.
 */
const S3_GAP = Object.freeze({ piano: 0.1, blank: 0.2, organ: 0.05, organAfterBlank: 0.1 });
/**
 * Note flight per client projectile prefab (tiles/s, s): `free` the free-flight speed (growing `up`/s to `top`: S1's
 * `_useDynamicSpeed`; `sine`: its 扩张正弦 amplitude, drawn by the client only — the sim flies straight), tracing at `track`
 * turning `turn`/s (noteSteer; PRTS "转向速度 7/30每帧" = 7 at 30 fps; `ease` its second easing), `switch` / `tick` the
 * controller's `_switchToTracingTime` / `_tickTime` (noteStep), target search within `seek` tiles of the note (PRTS
 * 跟踪范围半径), `aim` where the tracing starts along muzzle → target, not her → target turned by the arc (spawnNote).
 * base = projectile_chr_oblvns (an attack with a target), talent = _talent (持续攻击 without a skill), s1 = _s1_1…8,
 * piano = _s2 / _s2_t, organ = _s2_slow / _s2_slow_t, s3 = _s3_phy (piano), s3m = _s3_mag (organ, the same movement).
 */
const NOTE = Object.freeze({
  base: { free: 2.0, track: 2.0, turn: 5, switch: 0.1, tick: 0.4, seek: 1.0 },
  talent: { free: 1.3, sine: 0.3, track: 2.0, turn: 7, switch: 0.1, tick: 0.4, seek: 1.0 },
  s1: { free: 1.7, up: 0.04, top: 2.0, track: 2.2, turn: 5, switch: 0.6, tick: 0.2, seek: 1.0 },
  piano: { free: 1.9, sine: 0.4, track: 3.5, turn: 15, ease: 1, switch: 0.4, tick: 0.2, seek: 0.8 },
  organ: { free: 0.7, sine: 0.15, track: 1.0, turn: 2.5, ease: 1, switch: 0.4, tick: 0.4, seek: 1.0 },
  s3: { free: 0.8, sine: 0.5, track: 1.3, turn: 7.5, ease: 1, switch: 0.8, tick: 0.4, seek: 1.0, aim: 'muzzle' },
  s3m: { free: 0.8, sine: 0.5, track: 1.3, turn: 7.5, ease: 1, switch: 0.8, tick: 0.4, seek: 1.0, aim: 'muzzle' },
});
/**
 * Free-flight spread around her facing (PRTS: "自身朝向左20°至右20°范围内，随机一个角度"). Skill notes too: the S2 / S3
 * blackboards carry no `angle`, and an attack's `attack@` keys reach its projectile's blackboard unprefixed (the piano
 * note's MovementSwitchControllerOblvns.Init reads `passby_delay` from projectile.blackboard — S2 `attack@passby_delay`),
 * so they read talent 1's `attack@angle` 20 (2026-10-10 client check; the merge itself not read).
 */
const NOTE_ARC = 20;
let noteSeq = 0;
/** Note kinds whose birth has a BORN bank of its own (sfx.kit `oblvns:<kind>Born`). */
const NOTE_BORN = new Set(['talent', 'piano', 'organ', 's3', 's3m']);
/**
 * docs/rules/audio.md 「키트가 사건에 싣는 소리 키」: the sfx.kit key of a note event (`k`) — a note's hit sounds its projectile's
 * HIT (`oblvns:<kind>`); 2026-11-28: its birth sounds its projectile's BORN where it has one — S3's organ notes (_s3_mag) and a
 * 持续攻击 note (_talent, _s2_t, _s2_slow_t, _s3_phy); an attack's own note's BORN is its attack cue (S3's _s3_phy), or it has none.
 * @param {{ mode: string, blank?: boolean }} n @param {string} e
 */
export const noteSound = (n, e) => (e === 'hit' ? { k: `oblvns:${n.mode}` }
  : e === 'born' && (n.blank || n.mode === 's3m') && NOTE_BORN.has(n.mode) ? { k: `oblvns:${n.mode}Born` } : null);
/** A free note's speed at `age` s. @param {{ free: number, up?: number, top?: number }} mv @param {number} age */
const noteFree = (mv, age) => (mv.up ? Math.min(mv.top ?? Infinity, mv.free + mv.up * age) : mv.free);
/**
 * One step of a tracing note toward (px, py) (AdvancedMovement.OnTick, TRACE_TARGET_WITH_SPEED with `_addInertia`): its direction
 * moves toward the target's by `turn` × dt and is NOT made a unit vector again, so a note slows down in a turn and always
 * comes in — one kept at full speed circles a target nearer than its turning circle for good. `ease` (no
 * `_skipSmoothLerpDirection`): a direction that turned past a right angle in the step is kept back (× dt). True when it
 * has reached the point (REACH; the piano notes' 0.8 collider — a SelectorHitBehaviour, `_hitPasserby` 0, no
 * `_waitFirstPeriod` — strikes at once when they have reached it, no sooner).
 * @param {{ x: number, y: number, tx: number, ty: number }} n @param {{ track: number, turn: number, ease?: number }} mv
 * @param {number} px @param {number} py @param {number} dt
 */
function noteSteer(n, mv, px, py, dt) {
  const rx = px - n.x, ry = py - n.y, d = hypot(rx, ry), k = Math.min(1, mv.turn * dt);
  const ox = n.tx, oy = n.ty, ux = d > 0 ? rx / d : 0, uy = d > 0 ? ry / d : 0;
  n.tx += (ux - ox) * k; n.ty += (uy - oy) * k;
  if (mv.track * dt >= d) { n.x = px; n.y = py; } else { n.x += n.tx * mv.track * dt; n.y += n.ty * mv.track * dt; }
  if (mv.ease && n.tx * ox + n.ty * oy < 0) { n.tx = ox + (n.tx - ox) * dt; n.ty = oy + (n.ty - oy) * dt; }
  return hypot(px - n.x, py - n.y) <= REACH;
}
/** The note flight table (render/fxmap.js NOTE_FLIGHT draws with a copy; test/local-patch-diy.test.js compares them). */
export const OBLVNS_NOTE = NOTE;
/** @typedef {keyof typeof NOTE} NoteMode */
/**
 * @typedef {{ id: number, mode: NoteMode, x: number, y: number, dx: number, dy: number, tx: number, ty: number, px: number, py: number, age: number, state: string,
 *   target: Unit | null, own: boolean, tickT: number, outT: number, w: number, hit: (t: Unit, n: OblvnsNote) => unknown, fan: number, blank: boolean }} OblvnsNote
 */

/** @type {KitFn} */
function sakiko(bb, chess, def) {
  const t0 = talentBb(chess, 0), t1 = talentBb(chess, 1);
  const sid = selectedSkill(chess, def);
  const perDef = num(t0.def_penetrate_ratio, 0.03), perRes = num(t0.magic_resist_penetrate_ratio, 0.02), maxNotes = num(t0.max_cnt, 10);
  const noteDelay = num(t0.delay, 1);
  /** The movement key of her current attack notes (the client's projectile of the ability she attacks with). @param {Unit} unit @param {boolean} [blank] */
  const modeOf = (unit, blank = false) => (s3On(unit) ? 's3' : S2 ? (unit.mem.timbre === 'organ' ? 'organ' : 'piano') : blank ? 'talent' : 'base');
  const S2 = sid === 'skchr_oblvns_2';
  const skillNoRangedCut = !!(chess?.talents ?? []).find((t) => t && t.index === 0)?.fromModule; // LOR-Y stage 2+
  /** LOR-Y's 技能期间: a skill runs, or S2 is equipped (header). @param {Unit} unit */
  const duringSkill = (unit) => S2 || !!unit.skill?.active;
  /** @param {Unit} unit */
  const s3On = (unit) => !!unit.skill?.active && unit.skill.id === 'skchr_oblvns_3';
  /** @param {Battle} battle @param {Unit} unit */
  const feverOf = (battle, unit) => {
    const m = bstate(battle).fever;
    let f = m.get(unit.ownerId);
    if (!f) m.set(unit.ownerId, (f = { gauge: 0, until: -1 }));
    return f;
  };
  /** @param {Battle} battle @param {Unit} unit */
  const inFever = (battle, unit) => feverOf(battle, unit).until > battle.time;
  /** A cast of S2, on or off: the timbre switches. @param {{ battle: Battle, unit: Unit, reason?: string }} ctx */
  const switchTimbre = ({ battle, unit }) => {
    startFeverIfFull(battle, unit);
    // oblvns_s_2[switch]: a cast that sets the Fever off keeps the timbre (S2_Atk → S2_Fever, S2_AttackSpeed →
    // S2_Fever_Mag), and the Fever's end gives that timbre's own mode back
    if (inFever(battle, unit)) return;
    unit.mem.timbre = unit.mem.timbre === 'piano' ? 'organ' : 'piano';
    unit.mem.applyTimbre?.();
    // the organ is a model form (charpack S2_AttackSpeed / S2_Fever_Mag: Idle→Skill_2_Idle_B, Attack→Skill_2_Loop_B;
    // render/units.js FORMS); the piano is her S2 default mode (render anims `equip`)
    unit.form = unit.mem.timbre === 'organ' ? 'organ' : null;
    battle.fx('spGain', { x: unit.x, y: unit.y, id: unit.id, form: unit.form });
  };
  /** S2's Fever modes: every attack a second spell (FEVER_GAP). @param {Battle} battle @param {Unit} unit */
  const feverTwice = (battle, unit) => S2 && inFever(battle, unit);
  /** @param {Battle} battle @param {Unit} unit */
  const startFeverIfFull = (battle, unit) => {
    const f = feverOf(battle, unit);
    if (f.gauge >= FEVER_NEED && f.until <= battle.time) {
      f.gauge = 0; f.until = battle.time + FEVER_TIME;
      battle.fx('sunBurst', { x: unit.x, y: unit.y, id: unit.id });
    }
  };
  // Fever "持续释放当前技能": the skill is cast again, SP-free, as soon as its skill ability is available again (client
  // `CastSkill.IsAvailable` → `Ability.isReady`: S1's cooldown of one attack interval and its Skill_1 action — the engine's
  // `skill.nextCastAt`, set right after this onEnd), not on a fixed short delay (that recast S1 every 0.05 s, cutting
  // every swing in its skill state and doubling the casts)
  /** @type {KitSkill} */
  const recastInFever = { onEnd({ battle, unit, reason }) {
    if (reason === 'stopped' || !inFever(battle, unit) || !live(unit)) return;
    const seq = unit.deploySeq;
    const tryCast = () => {
      if (unit.deploySeq !== seq || !live(unit) || !unit.skill || unit.skill.active || !inFever(battle, unit)) return;
      const wait = (unit.skill.nextCastAt ?? 0) - battle.time;
      if (wait > 1e-9) { battle.after(wait, tryCast, { owner: unit }); return; }
      unit.skill.gainSp(999, 'fever', false, { ignoreLock: true, noText: true });   // oblvns_s_1[fever]: a forced ModifySp, _dontShowSpUI
      unit.skill.activate?.('fever');
    };
    battle.after(0.05, tryCast, { owner: unit });
  } };
  // ---- notes: see the header. A note: { id, mode, x, y, dx, dy (its free flight's direction), tx, ty (its tracing movement's),
  // px, py (where its target's hit point was last), age, state 'free'|'track', target, own (the target is the attack's: kept between
  // searches), tickT, outT, w (count: 2 = a two-hit note), hit(target) }
  /** @param {Unit} unit @returns {OblvnsNote[]} */
  const notesOf = (unit) => unit.mem.noteList || (unit.mem.noteList = []);
  /** @param {Battle} battle @param {Unit} unit @param {OblvnsNote} n @param {string} e @param {Record<string, unknown> | null} [extra] */
  const noteFx = (battle, unit, n, e, extra = null) => battle.fx('oblvnsNote', {
    x: n.x, y: n.y, id: unit.id, n: n.id, e, m: n.mode, a: Math.round((n.state === 'track' ? atan2(n.ty, n.tx) : atan2(n.dy, n.dx)) * 180 / Math.PI),
    ...(n.target ? { t: n.target.id } : null), ...(n.w > 1 ? { w: n.w } : null), ...(n.fan ? { i: n.fan } : null), ...(n.blank ? { b: 1 } : null),
    ...noteSound(n, e), ...extra,
  });
  /** Where a note tracing `t` flies: `t`'s hit point on the board (Entity.hitMountPoint); a bare place itself. @param {Unit} unit @param {Unit | { x: number, y: number }} t */
  const hitSpot = (unit, t) => { if (!('side' in t)) return [t.x, t.y]; const { to } = shotEnds(null, unit, shotEnd(t)); return [t.x + to[0], t.y + to[1]]; };
  /**
   * A new note from her muzzle (MUZZLE and SPECIAL_3 are one spot that stands still in every clip of hers, so the Default mode's
   * `from` serves all — test/sim/mount-points.test.js): `deg` its free-flight heading off her facing (default: random
   * ±NOTE_ARC), `target` the attack's target (traced after the free flight), `hit(target)` its damage, `w` how many notes it
   * stands for, `blank` a 持续攻击 note (fx `b` 1: its birth sounds its projectile's BORN, noteSound).
   * Its tracing movement keeps a direction of its own, set at the birth (BasicMovement._InitDirectionByStart; the switch to it
   * inherits nothing): her → its target, turned by the arc as the free flight's is, or muzzle → target (NOTE `aim`). `lost`: the
   * target that was gone by then, or the place it was at; neither: a tile of her range (MultiProjectileToTileAbility) [추정·미조사: an even pick].
   * @param {Battle} battle @param {Unit} unit @param {{ mode: NoteMode, target?: Unit  |  null, lost?: Unit | { x: number, y: number } | null, hit: (t: Unit, n: OblvnsNote) => unknown, w?: number, deg?: number  |  null, fan?: number, blank?: boolean }} opts
   */
  const spawnNote = (battle, unit, { mode, target = null, lost = null, hit, w = 1, deg = null, fan = 0, blank = false }) => {
    const [dr, dc] = dirVec(unit.dir);
    const arc = () => ((deg ?? (battle.rng() * 2 - 1) * NOTE_ARC) * Math.PI) / 180;
    const head = atan2(dr, dc) + arc();
    const foe = target ?? lost, keys = unit.rangeKeys ?? [];
    const key = foe || !keys.length ? null : battle.rng.pick(keys);
    const [px, py] = foe ? hitSpot(unit, foe) : key != null ? [key % COLS, Math.floor(key / COLS)] : [unit.x + dc, unit.y + dr];
    const { from } = shotEnds(unit.def?.shot?.base, shotEnd(unit), { x: px, y: py });
    const x = unit.x + from[0], y = unit.y + from[1];
    const trace = 'aim' in NOTE[mode] ? atan2(py - y, px - x) : atan2(py - unit.y, px - unit.x) + arc();
    const live0 = !!target && target.alive;
    const n = { id: ++noteSeq, mode, x, y, dx: cos(head), dy: sin(head), tx: cos(trace), ty: sin(trace), px, py, age: 0, state: 'free',
      target: live0 ? target : null, own: live0, tickT: 0, outT: 0, w, hit, fan, blank };
    notesOf(unit).push(n);
    noteFx(battle, unit, n, 'born');
    return n;
  };
  /** @param {Unit | null | undefined} t */
  const noteTargetOk = (t) => !!t && t.alive && !t.hidden && t.deployed !== false && canTargetEnemy(null, t, ANY);
  /** The nearest selectable enemy within the note's reach. @param {Battle} battle @param {OblvnsNote} n */
  const seekFoe = (battle, n) => {
    let best = null, bd = Infinity;
    for (const e of battle.foesInRadius(n.x, n.y, NOTE[n.mode].seek, true)) {
      if (!noteTargetOk(e)) continue;
      const d = hypot(e.x - n.x, e.y - n.y);
      if (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && best && e.spawnSeq < best.spawnSeq)) { bd = d; best = e; }
    }
    return best;
  };
  /**
   * The note's controller (MovementSwitchControllerOblvns), at its birth and every `tick` s: a free note takes its target — the
   * attack's, else the nearest one now — and traces it once `switch` s have passed; a tracing one whose target is gone flies
   * free on along its tracing direction. Between two ticks it flies on to where the target was last.
   * @param {Battle} battle @param {Unit} unit @param {OblvnsNote} n
   */
  const noteTick = (battle, unit, n) => {
    if (n.state === 'track') {
      if (noteTargetOk(n.target)) return;
      n.state = 'free'; n.target = null; n.own = false; n.dx = n.tx; n.dy = n.ty;
      // (the 扩张正弦 movements take the heading alone [추정·미조사: their calculator is not read])
      const l = hypot(n.dx, n.dy);
      if ('sine' in NOTE[n.mode] && l > 1e-6) { n.dx /= l; n.dy /= l; }
      noteFx(battle, unit, n, 'free');
      return;
    }
    if (!n.own || !noteTargetOk(n.target)) { n.own = false; n.target = seekFoe(battle, n); }
    if (n.target && n.age >= NOTE[n.mode].switch) { n.state = 'track'; noteFx(battle, unit, n, 'track'); }
  };
  /** One sim step of her notes (the 'tick' hook, after the projectiles phase). @param {Battle} battle @param {Unit} unit @param {number} dt */
  const noteStep = (battle, unit, dt) => {
    const list = /** @type {OblvnsNote[] | undefined} */ (unit.mem.noteList);
    if (!list || !list.length) return;
    const home = live(unit);
    const keys = home ? unit.rangeKeySet || new Set(unit.rangeKeys || []) : null;
    for (let i = list.length - 1; i >= 0; i--) {
      const n = list[i], mv = NOTE[n.mode];
      /** @param {string} e @param {Record<string, unknown>} [extra] */
      const end = (e, extra) => { list.splice(i, 1); noteFx(battle, unit, n, e, extra); };
      if (!home && n.state !== 'track') { end('gone'); continue; }   // she left: only the tracing notes stay
      n.age += dt;
      if ((n.tickT -= CLIENT_TICK) <= 0) { n.tickT += mv.tick; noteTick(battle, unit, n); }
      if (n.state === 'track') {
        const on = noteTargetOk(n.target);
        if (on) [n.px, n.py] = hitSpot(unit, /** @type {Unit} */ (n.target));
        if (noteSteer(n, mv, n.px, n.py, dt)) {
          if (!on) { end('gone'); continue; }   // (it reached where its lost target was: nobody to hit)
          const t = /** @type {Unit} */ (n.target);
          end('hit'); battle._safe(() => n.hit(t, n), 'oblvns.note', unit); continue;
        }
      } else {
        const speed = noteFree(mv, n.age);
        n.x += n.dx * speed * dt; n.y += n.dy * speed * dt;
      }
      if (n.age >= NOTE_SAFETY) { end('gone'); continue; }   // the sim guard only (see the header)
      const inside = home && /** @type {NonNullable<typeof keys>} */ (keys).has(Math.round(n.y) * COLS + Math.round(n.x));
      n.outT = inside || n.target ? 0 : n.outT + dt;
      if (n.outT >= noteDelay) end('gone');
    }
  };
  /** Her cast's m_animScale (skills.js castTiming: the skill clip scaled to its time). @param {Unit} unit */
  const castScale = (unit) => {
    const sk = unit.skill, dur = num(sk?.cast?.dur);
    return sk && dur > 0 ? sk.castTiming().action / dur : 1;
  };
  /**
   * S3: ExtraAttackMagic, `wait` s from now (S3_GAP) — 2 organ notes (_s3_mag, arts, attack@atk_scale with the ATK cached as
   * each leaves) S3_GAP.organ apart, at the highest-DEF enemy of her range picked as it casts (none: they fly free).
   * @param {Battle} battle @param {Unit} unit @param {number} wait
   */
  const s3Organ = (battle, unit, wait) => {
    const seq = unit.deploySeq;
    const ok = () => unit.deploySeq === seq && live(unit) && unit.canAct && s3On(unit);
    /** @param {Unit | null} target */
    const one = (target) => {
      const cached = unit.s.atk, amount = cached * num(bb['attack@atk_scale'], 1.8) * num(unit.s.atkScaleMul, 1);
      spawnNote(battle, unit, { mode: 's3m', target: target && noteTargetOk(target) ? target : null, lost: target,
        hit: (t) => battle.dealDamage(unit, t, { amount, type: 'arts', isAttack: true, byAttack: false, expect: { cached }, tags: ['note'], k: [] }) });   // (GeneralAbilities: the GENERAL family)
    };
    const cast = () => {
      if (!ok()) return;
      const pool = enemiesIn(battle, unit);
      const target = pool.length ? [...pool].sort((a, b) => num(b.s?.def) - num(a.s?.def))[0] : null;
      one(target);
      battle.after(S3_GAP.organ, () => { if (ok()) one(target); }, { owner: unit });
    };
    if (wait > 0) battle.after(wait, cast, { owner: unit });
    else cast();
  };
  /**
   * 持续攻击 (talent 1; namu 4.6, PRTS 备注) — RangedAlways, the second child of every mode's attack group (charpack
   * `Body/Attack`, an AbilitySelectableGroup whose trigger is an OR of the enemy selector and an `AlwaysTrigger`; official
   * client): when her attack finds no target (and she blocks nobody) it takes the turn in that same check (ai.js noTargetTurn
   * → startTurn), so she stays in her attack state (S1 / S2's automatic cast). No note while the tile in front of her has
   * 通行类型 无 (PRTS 备注). The ability has no `_animKey` and plays `Idle` as it starts (its PlayAnim setting), so its swing
   * is the attack interval and its `_waitForAttackEvent` waits for an OnAttack event no Idle clip of hers has: the note
   * leaves at the end of the interval (`BLANK_CLIP`, ai.js attackTiming `noClip` — docs/rules/sim.md 「일반 공격 타이밍」). Until
   * 2026-12-13 a tick hook after the automatic cast pass shot it at once as the attack was ready.
   * @param {Battle} battle @param {Unit} unit
   */
  const blankTurn = (battle, unit) => {
    if (unit.blocking.length) return null;
    const [dr, dc] = dirVec(unit.dir);
    const fr = unit.tileR + dr, fc = unit.tileC + dc;
    if (!battle.grid.inRect(fr, fc) || battle.grid.tile(fr, fc).pass === 'NONE') return null;   // PRTS: no note to play
    return { clip: BLANK_CLIP, strike: () => blankAttack(battle, unit) };
  };
  /** RangedAlways' strike: the blank note(s), attack-type SP. @param {Battle} battle @param {Unit} unit */
  const blankAttack = (battle, unit) => {
    // the skill-applied profile (ai.js effectiveProfile — S3's atk_scale / hits / phys are a skill override; review
    // 2026-10-06: unit.profile is the base one, so S3 blank notes were 1 hit at 1.0 × ATK)
    const prof = battle.effectiveProfile(unit);
    // no target; 'RangedAlways' (the 'atk' 5th field) names the attack group's child the client casts here — it has no
    // ability bank: an empty `k` (the 9th field), only the note's birth sounds (fx `b`)
    battle._ev(['atk', unit.id, null, prof.projectile || 'arrow', 'RangedAlways', null, null, null, []]);
    // the cached ATK × attack scale of this attack; S2 organ: arts (its profile copy); S3: phys
    const cached = unit.s.atk, atk = cached * num(prof.atkScale, 1) * num(unit.s.atkScaleMul, 1);
    const type = prof.dmgType === 'arts' ? 'arts' : 'phys', hits = Math.max(1, num(prof.hits, 1));
    /** @param {number} amount */
    const blankHit = (amount) => (/** @type {Unit} */ t) => {
      const dm = prof.dmgMul;
      const cut = num(typeof dm === 'function' ? dm(battle, /** @type {ProfiledUnit} */ (unit), t) : dm, 1);
      for (let h = 0; h < hits && t.alive; h++) battle.dealDamage(unit, t, { amount: amount * cut, type, isAttack: true, expect: { cached }, tags: ['note', 'blankNote'], k: [] });
    };
    const blankMode = modeOf(unit, true);
    spawnNote(battle, unit, { mode: blankMode, w: hits, blank: true, hit: blankHit(atk) });
    // S2 in Fever / S3: RangedAlways' spell 2 (FEVER_GAP / S3_GAP.blank — no clip, so unscaled)
    const s3 = s3On(unit), gap2 = feverTwice(battle, unit) ? FEVER_GAP : s3 ? S3_GAP.blank : 0;
    if (gap2 > 0) {
      laterSpell(battle, unit, gap2, () => {
        spawnNote(battle, unit, { mode: blankMode, w: hits, blank: true, hit: blankHit(unit.s.atk * num(prof.atkScale, 1) * num(unit.s.atkScaleMul, 1)) });
      });
    }
    if (s3) s3Organ(battle, unit, S3_GAP.organAfterBlank);   // S3: + 2 organ notes (_s3_mag) as its buff ends
    const sk = unit.skill;   // attack-type SP, as for any attack that is not a skill attack (skills.js onAttackPerformed)
    if (sk && !sk.noSkill && sk.spType === 'attack' && !(sk.active && sk.isTimed)) sk.gainSp(1, 'attack');
  };
  /** Live notes (the 颂乐音符 count). @param {Unit} unit */
  const noteCount = (unit) => /** @type {OblvnsNote[]} */ (unit.mem.noteList || []).reduce((a, n) => a + n.w, 0);
  return {
    // every damage of hers lands from a note, whose HIT sounds once as it arrives (fx 'oblvnsNote', noteSound)
    trait: { hitK: [], noTargetTurn: blankTurn },
    skills: {
      // 新月的苏醒 (charges 2): 8 notes, arts, decreasing scales, fanned over the enemies of her range
      skchr_oblvns_1: {
        kind: instantKind(def),
        onStart({ battle, unit }) {
          startFeverIfFull(battle, unit);
          // the group picks its ability as the cast starts: RangedMulti with an enemy in range, else RangedAlways (S1_GAP)
          unit.mem.s1Gap = (enemiesIn(battle, unit).length ? S1_GAP.multi : S1_GAP.always) * castScale(unit);
        },
        onStrike({ battle, unit }) {   // (RangedAlways / RangedMulti `_selectTargetTiming` 1)
          const scales = [bb.atk_scale, bb.atk_scale_2, bb.atk_scale_3, bb.atk_scale_4, bb.atk_scale_5, bb.atk_scale_6, bb.atk_scale_7, bb.atk_scale_8].map((v) => num(v));
          // (the cast's Skill state ended before its action ran out — a stun, a freeze —: the notes still to come end with it)
          const seq = unit.deploySeq, until = unit.skillStateUntil ?? 0, fanAngle = num(bb.angle, 15), gap = num(unit.mem.s1Gap, S1_GAP.multi * castScale(unit));
          // local patch 2026-10-06: 8 notes (client projectile_chr_oblvns_s1_1…8), one spell each S1_GAP apart: each spell
          // picks again (`_selectTargetTiming` 1 BEFORE_SPELL_START) the one enemy her attack would (selector HATRED_DES,
          // `_maxNum` 1 — until 2026-12-06 the notes went round the enemies of her range), the
          // damage (ATK cached at the cast) when it arrives. Their free flight fans around her facing (2026-10-10, client
          // code BasicMovement._InitDirectionByStart with `_useSourceDirectionArcAngleWithRatio`): angle × (2·ratio − 1),
          // ratio = `_sourceDirectionArcAngleRatio` (2i+1)/16, angle = the skill blackboard `angle` (15) → ±13.125° in
          // 3.75° steps (until then (2i+1)/16 of a full turn [ASSUMED]). The side: the client's LitePhysicsUtil.Rotate
          // = Quaternion.AngleAxis(a, up) · dir with up (0,0,−1), so a negative a turns counter-clockwise —
          // note 1 (a = −13.125°, the 1.0× one) leaves to the LEFT of her facing, note 8 to the right (maintainer decision
          // 2026-10-11: the official sign; until then the mirror image). [ASSUMED: battle world x = column, y = row (screen
          // up), height −z — the premise of that sign, not checked on screen.] Here + = counter-clockwise (spawnNote).
          scales.forEach((s, i) => battle.after(gap * i, () => {
            if (unit.deploySeq !== seq || !live(unit) || !unit.canAct || (unit.skillStateUntil ?? 0) < until) return;
            const pool = enemiesIn(battle, unit);
            const cached = unit.s.atk, amount = cached * s;
            spawnNote(battle, unit, { mode: 's1', target: pool.length ? sortEnemyTargets(battle, unit, pool, null)[0] : null, deg: -fanAngle * (2 * ((2 * i + 1) / 16) - 1), fan: i + 1,
              hit: (t) => {
                battle.fx('burst', { x: t.x, y: t.y, id: unit.id });
                battle.dealDamage(unit, t, { amount, type: 'arts', isSkill: true, expect: { cached }, tags: ['skill', 'note'], k: [] });
              } });
          }, { owner: unit }));
        },
        ...recastInFever,
      },
      // 满月的舞会: a cast flips the toggle and switches the timbre (piano first)
      skchr_oblvns_2: {
        // (kind 'switch', data `cast.toggle`; its two modes are the timbres, which the Fever keeps: not the engine's on / off)
        ownModes: true,
        // no automatic cast in Fever (oblvns_s_2[fever_eff]: SKILL_NOT_ACTIVATABLE)
        castCheck: ({ battle, unit }) => !inFever(battle, unit),
        // the cast's clip (render): `_beginAnim "Skill_2_Trans_B"`, which the piano mode (S2_Atk) pairs to Skill_2_Trans_A
        castVariant: ({ unit }) => (unit.mem.timbre === 'organ' ? 'fromOrgan' : null),
        onStart: switchTimbre,
        onEnd: switchTimbre,
      },
      // 残月的余响: range 3-21; each attack: 2 piano notes (phys) at the highest-RES enemy + 2 organ notes (arts) at the
      // highest-DEF one, attack@atk_scale each — each note its own spell, one hit (S3_GAP)
      skchr_oblvns_3: {
        kind: 'duration',
        targeting: { rangeGrid: skillGridOf(def), showOwnRange: true },
        attack: { atkScale: num(bb['attack@atk_scale'], 1.8), dmgType: 'phys' },
        onStart({ battle, unit }) { startFeverIfFull(battle, unit); },
        ...recastInFever,
      },
    },
    talents: [
      { install(battle, unit) { // 颂乐音符: DEF / RES ignore per live note; 持续攻击; module: no ranged cut during a skill
        // local patch 2026-10-06: her attack's engine projectile becomes a note — taken off the projectile list the moment
        // it is fired (ai.js performAttack emits 'attack' right after adding it) and flown by noteStep; its own onHit
        // (resolveHit: profile damage type, hits, ranged cut, attackId) lands when the note arrives, on the note's target
        // then, with her ATK and 攻击倍率 multiplier at the shot: every attack ability of her charpack has RangedAttack
        // `_useCachedAtkOnly` (her shots' record `cached`, ai.js performAttack).
        battle.on('attack', (c) => {
          if (c.attacker !== unit) return;
          const P = battle.projectiles;
          const mine = P.list.filter((p) => p.source === unit && p.age === 0 && p.onHit);
          if (!mine.length) return;
          P.list = P.list.filter((p) => !mine.includes(p));
          const mode = modeOf(unit), w = Math.max(1, num(battle.effectiveProfile(unit)?.hits, 1));
          const twice = feverTwice(battle, unit), s3 = s3On(unit);
          // (S3's organ notes: its first spell's buff ends at once, S3_GAP — with no target left too, `OnEvent(ON_SPELL_ON)`)
          if (s3) s3Organ(battle, unit, 0);
          for (const p of mine) {
            // (no target: the swing's was gone at the strike — ai.js shootAt —, and the note flies free and seeks)
            spawnNote(battle, unit, { mode, target: p.target, lost: { x: p.tx, y: p.ty }, w, hit: (t, n) => p.onHit?.({ battle, projectile: p, target: t, x: n.x, y: n.y }) });
            // S3: the RangedMulti's spell 2 (S3_GAP.piano × the swing's scale) — its own note, at the same target, the ATK cached as it leaves
            if (s3) laterSpell(battle, unit, S3_GAP.piano * attackTiming(unit).scale, () => {
              const again = { cachedAtk: { atk: unit.s.atk, atkScaleMul: unit.s.atkScaleMul } };
              spawnNote(battle, unit, { mode, target: p.target && noteTargetOk(p.target) ? p.target : null, lost: p.target,
                hit: (t, n) => p.onHit?.({ battle, projectile: again, target: t, x: n.x, y: n.y }) });
            });
            // S2 in Fever: the spell 2 of the same attack (FEVER_GAP) — its own note, with the ATK cached as it leaves
            if (twice) laterSpell(battle, unit, FEVER_GAP * attackTiming(unit).scale, () => {
              const target = p.target && noteTargetOk(p.target) ? p.target : null;
              const again = { cachedAtk: { atk: unit.s.atk, atkScaleMul: unit.s.atkScaleMul } };
              spawnNote(battle, unit, { mode, target, lost: p.target, hit: (t, n) => p.onHit?.({ battle, projectile: again, target: t, x: n.x, y: n.y }) });
            });
          }
        }, { owner: unit });
        // the notes fly every step here (owner-bound hooks stay after she leaves: tracing notes still land)
        battle.on('tick', () => { noteStep(battle, unit, battle.dt); }, { owner: unit });
        // LOR-Y stage 2+: "技能期间远程攻击不再降低攻击力" — no cut by the trait during a skill (the scale of the attack itself:
        // a damage that is not hers from the trait has nothing to undo)
        const cut = unit.profile?.dmgMul;
        if (skillNoRangedCut && typeof cut === 'function') {
          unit.profile = { .../** @type {ProfiledUnit['profile']} */ (unit.profile), dmgMul: (/** @type {Battle} */ b, /** @type {ProfiledUnit} */ u, /** @type {Unit} */ t) => (duringSkill(u) ? 1 : cut(b, u, t)) };
        }
        battle.every(0.25, () => {
          const n = Math.min(maxNotes, noteCount(unit));
          if (unit.mem.notes === n) return;
          unit.mem.notes = n;
          battle.addBuff(unit, { key: 'oblvns:notes', duration: Infinity, mods: { defIgnorePct: perDef * n, resIgnorePct: perRes * n } });
        }, { owner: unit });
      } },
      { install(battle, unit) { // 毋畏遗忘: Fever per damage instance on an enemy; ASPD to the operators of her range
        const gain = num(t1.cnt, 3);
        // oblvns_t_2[fever] ON_OUTPUT_DAMAGE AddFeverBySourceIfNotFull: before the target can cancel the damage, so a dodged one,
        // one a shield takes whole and one on a 无敌 / 沉睡 enemy count too ('voidHit')
        onDamagedOrVoid(battle, unit, (c) => {
          if (c.source !== unit || c.target?.side !== 'enemy') return;
          const f = feverOf(battle, unit);
          if (f.until <= battle.time) f.gauge = Math.min(FEVER_NEED, f.gauge + gain);
        });
        // local patch: her current attack range (S3's wider one too), herself included (namu 4.6)
        installAura(battle, unit, {
          key: 'oblvns:aspd', mods: { aspd: num(t1.attack_speed, 12) }, value: num(t1.attack_speed, 12),
          select: (a) => a.kind === 'op' && alliesInGridOf(battle, unit, null).includes(a),
        });
      } },
    ],
    install(battle, unit) {
      // module trait: ASPD while 2+ enemies are in range
      const mAspd = num(chess?.trait?.bb?.attack_speed, 0);
      if (mAspd) {
        battle.every(0.25, () => {
          if (!live(unit)) return;
          const want = enemiesIn(battle, unit).length >= 2;
          const has = /** @type {BuffRec[]} */ (unit.buffs).some((b) => b.key === 'oblvns:mod');
          if (want && !has) battle.addBuff(unit, { key: 'oblvns:mod', duration: Infinity, mods: { aspd: mAspd } });
          else if (!want && has) battle.removeBuff?.(unit, 'oblvns:mod');
        }, { owner: unit });
      }
      if (S2) {
        // the timbre (piano by default once she is on the field): mods + damage type (Fever's second note: FEVER_GAP).
        // local patch 2026-10-06: the damage type lives on her own profile (a copy of the resolved one, like
        // tier5.js) — ai.js performAttack never reads back a `beforeAttack` ctx.profile, so organ stayed phys and the
        // Fever double hit never happened. Re-applied when Battle._setupUnit resolves a fresh profile.
        unit.mem.timbre = 'piano';
        // every deployment is a new character (`ToggleSkill.OnInit`: not toggled, her default mode): the piano again
        battle.on('deploy', (c) => {
          if (c.unit !== unit || c.move) return;
          unit.mem.timbre = 'piano';
          unit.mem.timbreKey = null;   // (its buff went with her last life)
          if (unit.form) { unit.form = null; battle.fx('spGain', { x: unit.x, y: unit.y, id: unit.id, form: null }); }
          unit.mem.applyTimbre?.();
        }, { owner: unit });
        // every step (scheduled phase, before the allies attack) and at once when S2 switches (review 2026-10-06: at
        // 0.2 s the first attacks after a switch kept the old damage type)
        const applyTimbre = unit.mem.applyTimbre = () => {
          if (!live(unit)) return;
          const piano = unit.mem.timbre !== 'organ';
          const k = piano ? 'p' : 'o';
          if (unit.mem.timbreKey === k && unit.profile === unit.mem.timbreProfile) return;
          if (unit.mem.timbreKey !== k) {
            unit.mem.timbreKey = k;
            battle.addBuff(unit, { key: 'oblvns:timbre', duration: Infinity, mods: piano ? { atkPct: num(bb['attack@atk'], 0.75) } : { aspd: num(bb['attack@attack_speed'], 110) } });
          }
          if (unit.profile !== unit.mem.timbreProfile) unit.mem.timbreBase = unit.profile;
          const base = unit.mem.timbreBase;
          if (!base) return;
          unit.profile = unit.mem.timbreProfile = { ...base, dmgType: piano ? 'phys' : 'arts' };
        };
        battle.every(battle.dt, applyTimbre, { owner: unit, immediate: true });
      }
      if (sid === 'skchr_oblvns_3') {
        // S3 targets: the piano notes at the highest-RES enemy; the organ notes (arts) at the highest-DEF one
        // (as the swing starts: `_selectTargetTiming` 0)
        battle.on('swing', (ctx) => {
          if (ctx.unit !== unit || !unit.skill?.active || unit.skill.id !== 'skchr_oblvns_3') return;
          const pool = enemiesIn(battle, unit);
          if (!pool.length) return;
          ctx.targets.splice(0, ctx.targets.length, [...pool].sort((a, b) => num(b.s?.res) - num(a.s?.res))[0]);   // RangedMulti's MAGIC_RESIST_DES
        }, { owner: unit });
        // Fever: a fatal hit does not knock her out while S3 runs in Fever; she leaves when the Fever ends
        battle.on('fatal', (c) => {
          if (c.unit !== unit || c.prevented || !unit.skill?.active || unit.skill.id !== 'skchr_oblvns_3' || !inFever(battle, unit)) return;
          c.prevented = true;
          if (!unit.mem.feverLeave) {
            unit.mem.feverLeave = true;
            const f = feverOf(battle, unit);
            battle.after(Math.max(0.05, f.until - battle.time), () => { unit.mem.feverLeave = false; if (live(unit)) battle.retreat(unit, { reason: 'retreat', dying: true }); }, { owner: unit });
          }
        }, { owner: unit, priority: FATAL_PRIO.lowest });
      }
    },
  };
}

/** @type {KitFns} */
export default {
  char_4182_oblvns: (bb, chess, def) => sakiko(bb, chess, def),
};
