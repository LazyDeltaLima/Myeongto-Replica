// render/fxmap.js — which extracted effect plays for which battle event (local patch, docs/LOCAL-PATCH.md).
//
// Effect bundles are named after the operator (battle/prefabs/effects/<name>.ab, the charId without its char_NNN_
// prefix: char_1050_chen3 → chen3) and the prefabs follow the client's naming: <name>_attack_start_01 / _attack_hit_01,
// <name>_skill_0N_start_01 / _buff_01 / _hit_01, <name>_birth_01_start. Skin / collab variants carry a suffix
// (_iteration#4, _sale#14, _avemujica#1 …) and are left out: the remake draws the default skin.
// [ASSUMED] the mapping by name; the client binds effects per ability in its charpack prefabs (`_startEffect` …).

import { skillModeIndex, FORM_HELD_MODES } from '../../../shared/skill-modes.js';
import { cite } from './fx/cite.js';
import { whenPlays } from './fx/conds.js';

/** @import { FxSpec, Plays, ReadyFx } from './fxstatus.js' */
/**
 * The fields of a modes.json entry (tools/local-extract/char_modes.py; the header of the attack-mode bindings below) these
 * lookups read — the lists are per attack mode (index into `modes`).
 * @typedef {{ cast?: string[], hit?: string[], trail?: string[] }} RoleLists
 * @typedef {{ s: number, e: number, o: number, d?: number, once?: number, t?: number, p?: number, f?: number, m?: number }} CastOpt
 * @typedef {{ anim?: string, cast?: string[], hit?: string[], start?: string[] }} AltGroup
 * @typedef {{ groups?: AltGroup[], combat?: unknown, pick?: string, from?: unknown }} AltFx
 * @typedef {{ cast?: string[], castLoop?: string[], close?: string[], castOpt?: Record<string, CastOpt | undefined>, buff?: string[], target?: string[], castTgt?: string[], targetBuff?: string[],
 *   end?: { cast?: string[], hit?: string[] }, zone?: { fx?: string[], aura?: string[] }, ready?: { fx?: string[], stop?: unknown },
 *   channel?: string[], shot?: string[] }} SkillFx
 * @typedef {object} ModeBind
 * @property {string[]} [modes]
 * @property {number} [base]
 * @property {(number | null)[] | null} [skillMode]
 * @property {string[][]} [cast]
 * @property {string[][]} [hit]
 * @property {string[][]} [trail]
 * @property {string[][]} [attach]
 * @property {string[][]} [input]
 * @property {string[][]} [tgtStart]
 * @property {string[][]} [chain]
 * @property {string[][]} [attachFoe]
 * @property {(Record<string, CastOpt> | null)[]} [castOpt]
 * @property {({ melee?: RoleLists, ranged?: RoleLists } | null)[]} [fortress]
 * @property {({ combat?: RoleLists, attack?: RoleLists } | null)[]} [combatSplit]
 * @property {(Record<string, RoleLists> | null)[]} [talentAtk]
 * @property {({ ally?: RoleLists, foe?: RoleLists } | null)[]} [sideFx]
 * @property {(AltFx | null)[]} [altFx]
 * @property {({ loop?: number, groups?: { anim: string, cast?: string[], hit?: string[] }[] } | null)[]} [clipFx]
 * @property {(SkillFx | null)[]} [skills]
 * @property {Record<string, number>} [hitLoop]
 * @property {(string | null)[]} [modeStart]
 * @property {string} [start]
 * @property {string} [dead]
 * @property {string[]} [common]
 * @property {({ idle?: string[], back?: string[] } | null)[][]} [funnels]
 */
/** @typedef {'cast' | 'hit' | 'trail' | 'attach' | 'input' | 'tgtStart' | 'chain'} BindRole a mode's bound list (boundEffects) */
/** @typedef {Readonly<Record<string, Readonly<Record<number, { forms: Readonly<Record<string, string>>, also: readonly string[] }>>>>} HeldModeTable */
/** @typedef {Readonly<{ tpl: string | readonly string[], face?: boolean }>} HeldKey a client key (or keys) */
/** @typedef {Readonly<{ tpl: string, born?: readonly string[], bySkill?: boolean }>} TalentKey */

/** Effect bundle of an operator (charId without its numeric prefix). @param {unknown} charId */
export const fxBundleOf = (charId) => String(charId || '').replace(/^char_\d+_/, '');

/** A skin / collab variant of a prefab (not the default skin). @param {string} name */
export const isVariant = (name) => /#\d+|_sale|_iteration|_avemujica|_cn_topolect/i.test(name);

/**
 * Prefabs of a bundle grouped by use: attack, skill1..3, birth, other (variants dropped).
 * @param {string[]} prefabs
 */
/** The name after the operator key (whitw2_… : the key itself must not match "hit"). @param {string} p */
const tail = (p) => p.slice(p.indexOf('_'));
/** A mode variant (_combat_: 仇白's other attack) only when the plain attack effect is missing. @param {string[]} list */
const plainFirst = (list) => { const plain = list.filter((p) => !/_combat_/i.test(p)); return plain.length ? plain : list; };
/** A second / third alternative version of an attack effect (_b, _c, _B; the first one is kept). */
const ALT_RE = /_[bcBC](_|$)/;

/** A copy of an effect for an up / down / left / back facing (the remake draws units facing left or right). @param {string} name */
export const isDirectional = (name) => /_(up|down|left|back)(_|$)/i.test(name);

/** @param {readonly string[] | null | undefined} prefabs @returns {Record<string, string[]>} */
export function effectGroups(prefabs) {
  /** @type {Record<string, string[]>} */
  const g = { attack: [], skill1: [], skill2: [], skill3: [], birth: [], other: [] };
  for (const p of prefabs || []) {
    if (isVariant(p) || isDirectional(p)) continue;
    const m = /_skill_?0?(\d)/i.exec(p); // _skill_03_ / _skill_3_ (angel2) / skill3_ (yu)
    if (m && g[`skill${m[1]}`]) g[`skill${m[1]}`].push(p);
    else if (/_attack/i.test(p) || /^[a-z0-9]+_hit_\d/i.test(p)) g.attack.push(p); // yu_hit_01 / whitw2_hit_01: the attack's hit
    else if (/_birth|_born/i.test(p)) g.birth.push(p);
    else g.other.push(p);
  }
  for (const k of Object.keys(g)) g[k].sort();
  return g;
}

/**
 * Effects of a battle event for an operator, from its bundle's prefab list:
 *   'attackStart' (on the attacker), 'attackHit' (on the target), 'skillStart' / 'skillBuff' (looping while the skill
 *   is active) / 'skillHit' (on the target, during the skill) of skill index `skillIndex` (0-based), 'birth'.
 * @param {readonly string[] | null | undefined} prefabs
 * @param {string} kind
 * @param {number} [skillIndex]
 * @returns {string[]} prefab names (several play together: e.g. _start_01 and _start_02)
 */
export function effectsFor(prefabs, kind, skillIndex = 0) {
  const g = effectGroups(prefabs);
  const s = g[`skill${skillIndex + 1}`] || [];
  switch (kind) {
    // normal attacks: _attack_start_01, _attack_01_start, _attack_a_start, yu_attack_01 … (hits: _attack_hit_01,
    // _attack_01_hit, yu_hit_01); an operator with alternative versions (_a/_b/_c, _A/_B: one per attack or per mode)
    // keeps the first one; trails / ranges / lines are a projectile's or a mode's, not the attack's
    case 'attackStart': return plainFirst(g.attack.filter((p) => !/hit|trail|range|line/i.test(tail(p)) && !ALT_RE.test(p)));
    case 'attackHit': return plainFirst(g.attack.filter((p) => /hit/i.test(tail(p)) && !ALT_RE.test(p))).slice(0, 1);
    case 'skillStart': return s.filter((p) => /_start/i.test(p));
    // local patch: plus one lasting range display (`…_range` / `…_range_0N`, not a `_start` / `_end` / `_hit` one-shot) — the skills
    // without mode bindings (사리아 skgoat_skill_01_range); the bound ones get theirs from modes.json `attach`
    case 'skillBuff': return [...s.filter((p) => /_buff/i.test(p) && !/_[BF]_/.test(p)).slice(0, 2),
      ...s.filter((p) => /_range(_0\d)?$/i.test(p)).slice(0, 1)];
    case 'skillHit': return s.filter((p) => /_hit/i.test(p)).slice(0, 1);
    case 'skillTrail': return s.filter((p) => /_trail_01$/i.test(p)).slice(0, 1);
    case 'birth': return g.birth.filter((p) => /start|_01/.test(p)).slice(0, 1);
    default: return [];
  }
}

// ---- 丰川祥子's notes (kits/ops/op-oblvns.js NOTE; battle.fx 'oblvnsNote', local patch 2026-10-06) ----------------------------
// The client's note projectiles (EN [uc]projectiles.ab projectile_chr_oblvns*) per sim note mode — their `_mainEffect` is the
// trail, their `_effectsWhenHit` the hit (2026-10-23, 묶음 K2: from the binding table by the projectile key, plays.json
// `trail` / `hit`; tools/build-fx-plays.mjs) —, and their flight (a copy of the sim's NOTE — test/local-patch.test.js keeps
// them equal; `sine` the 扩张正弦 amplitude of the free flight, drawn here only; `pass` the piano note's 【已命中】 flight on
// through its target: PRTS "固定3.0速度当前方向移动，持续0.5s").
/** @param {string | string[]} keys */
const note = (keys) => Object.freeze(cite(keys, { shots: Object.freeze([keys].flat()) }));
export const NOTE_FX = Object.freeze(/** @type {Record<string, Readonly<{ shots: readonly string[] }>>} */ ({
  base: note('projectile_chr_oblvns'),
  talent: note('projectile_chr_oblvns_talent'),   // 持续攻击, no skill
  s1: note([1, 2, 3, 4, 5, 6, 7, 8].map((i) => `projectile_chr_oblvns_s1_${i}`)),   // the fan's own (1–8)
  piano: note(['projectile_chr_oblvns_s2', 'projectile_chr_oblvns_s2_t']),
  organ: note(['projectile_chr_oblvns_s2_slow', 'projectile_chr_oblvns_s2_slow_t']),
  s3: note('projectile_chr_oblvns_s3_phy'),
  s3m: note('projectile_chr_oblvns_s3_mag'),
}));
/** @typedef {{ free: number, up?: number, top?: number, sine?: number, track: number, turn: number, ease?: number, pass?: { speed: number, time: number } }} NoteFlight */
export const NOTE_FLIGHT = Object.freeze(/** @type {Record<'base' | 'talent' | 's1' | 'piano' | 'organ' | 's3' | 's3m', NoteFlight>} */ ({
  base: { free: 2.0, track: 2.0, turn: 5 },
  talent: { free: 1.3, sine: 0.3, track: 2.0, turn: 7 },
  s1: { free: 1.7, up: 0.04, top: 2.0, track: 2.2, turn: 5 },
  piano: { free: 1.9, sine: 0.4, track: 3.5, turn: 15, ease: 1, pass: { speed: 3.0, time: 0.5 } },
  organ: { free: 0.7, sine: 0.15, track: 1.0, turn: 2.5, ease: 1 },
  s3: { free: 0.8, sine: 0.5, track: 1.3, turn: 7.5, ease: 1 },
  s3m: { free: 0.8, sine: 0.5, track: 1.3, turn: 7.5, ease: 1 },
}));
/**
 * Trail / hit prefab of a note (`fan` 1–8: the S1 note's own projectile) from `plays` (the loaded plays.json). null for an
 * unknown mode, without the file, or when its projectile has not one trail and a hit.
 * @param {string} mode
 * @param {number} [fan]
 * @param {Plays | null} [plays]
 * @returns {{ trail: string, hit: string } | null}
 */
export function noteEffects(mode, fan = 0, plays = null) {
  const fx = NOTE_FX[mode];
  const k = fx ? plays?.keys?.[fx.shots[mode === 's1' && fan > 1 && fan <= fx.shots.length ? fan - 1 : 0]] : null;
  return k?.trail?.length === 1 && k.hit?.length ? { trail: k.trail[0], hit: k.hit[0] } : null;
}

// ---- attack-mode bindings (local patch 2026-10-07, docs/LOCAL-PATCH.md 「스킬 중 공격 이펙트」) ---------------------------
// /assets/local/fx/modes.json[charId] = { modes: [Default, S2, …], skillMode?: [mode|null per skill], cast: [[names]…], hit: [[names]…], trail: [[names]…],
//   attach: [[names]…], castOpt?: [{ name: { s, e, o, d?, once? } }…] (castTiming), shotFrom?: [MountPointType|null…] (the
//   shot's start point when not MUZZLE), attachFoe?: [[names]…] (foeEffects) }
// (tools/local-extract/char_modes.py: the character prefab's attack modes and the effects their attacks bind).

/**
 * The attack mode an operator's attack uses: the running skill's mode (shared/skill-modes.js) or Default 0 (a summon's `base`); -1 for a
 * running skill that switches no mode; null without bindings.
 * @overload
 * @param {ModeBind & { modes: string[] }} bind modes.json entry with its modes
 * @param {boolean} skillOn
 * @param {number} skillIndex 0-based
 * @param {string | null} [sub]
 * @returns {number}
 */
/**
 * @overload
 * @param {ModeBind | null | undefined} bind modes.json entry
 * @param {boolean} skillOn
 * @param {number} skillIndex 0-based
 * @param {string | null} [sub]
 * @returns {number | null}
 */
/**
 * @param {ModeBind | null | undefined} bind
 * @param {boolean} skillOn
 * @param {number} skillIndex
 * @param {string | null} [sub]
 * @returns {number | null}
 */
export function attackMode(bind, skillOn, skillIndex, sub = null) {
  if (!bind || !Array.isArray(bind.modes)) return null;
  // (2026-11-07) a summon whose mode 0 is not its attacking one (char_modes.py token_modes `base`: 樱桃三号 Reborn, 流形 Recharge)
  if (!skillOn) return Number.isInteger(bind.base) ? /** @type {number} */ (bind.base) : 0;
  const k = typeof sub === 'string' ? bind.modes.indexOf(sub) : -1;
  return k > 0 ? k : skillModeIndex(bind.modes, skillIndex, bind.skillMode);
}

// (2026-11-07) FORM_HELD_MODES — the modes a form holds — lives in shared/skill-modes.js since 2026-11-13: the sounds read it
// too (tools/assets/skill-mode-sfx.mjs heldModeSets, public/js/audio.js)
export { FORM_HELD_MODES };
/**
 * 2026-11-12 (docs/rules/fx.md 「유키 마코토 페르소나」): a 傀儡师 switch whose <替身> is a mode its form holds
 * (FORM_HELD_MODES; fxgame.js personaFx): charId → the sim's switch fx kind → { fx: one-shots its sequence ability's own buffs
 * create on it, [{ n, at }] `at` s after the fx; mode: s after the fx the client switches the mode }. 结城理, CN client:
 * makoto_delayed_switchend (0.99 s) puts on makoto_switchend, whose SwitchMode switches, 0.99 s into SwitchEnd — 1.99 s into
 * the switch to the <替身>, 1.49 s into S3's change;
 * makoto[switch2stand_s<n>]'s SwitchEnd BuffToOwner (`_runActionOnEvent` 2 ON_CAST_START, after the 1 s SwitchOut)
 * makoto_change_01_effect → makoto_change_01 (BUFF_SOURCE: him); makoto[switch2stand_s3_2]'s the same after the 0.5 s
 * ChangeBegin; makoto[switch2normal_allout] (every way back of his — fxgame dollFx 'swap'): its AlloutAttack
 * makoto_on_enter_normal at once → makoto_allout_attack_effect ON_BUFF_START makoto_talent_finish_01 on him (the 总攻击's
 * own owner; another 结城理 of the group's FinishBuff), and Die2Normal's makoto_switchend2normal_talent_2_effect (lifeTime
 * 0.3 s) ON_BUFF_FINISH makoto_change_01 and makoto_talent_chance_01.
 */
export const DOLL_SWITCH_FX = Object.freeze({
  char_4217_makoto: Object.freeze(cite(['makoto_change_01_effect', 'makoto_allout_attack_effect', 'makoto_switchend2normal_talent_2_effect'], {
    substitute: Object.freeze({ fx: Object.freeze([{ n: 'makoto_change_01', at: 1 }]), mode: 1.99 }),
    persona: Object.freeze({ fx: Object.freeze([{ n: 'makoto_change_01', at: 0.5 }]), mode: 1.49 }),
    swap: Object.freeze({ fx: Object.freeze([{ n: 'makoto_talent_finish_01', at: 0 }, { n: 'makoto_change_01', at: 0.3 }, { n: 'makoto_talent_chance_01', at: 0.3 }]) }),
  })),
});
/**
 * The mode index FORM_HELD_MODES holds `charId` in for skill `skillIndex` (0-based) and sim form `form`, else −1.
 * @param {ModeBind | null | undefined} bind
 * @param {string | null | undefined} charId
 * @param {number} skillIndex
 * @param {unknown} form
 * @returns {number}
 */
export function heldMode(bind, charId, skillIndex, form) {
  const t = charId ? /** @type {HeldModeTable} */ (FORM_HELD_MODES)[charId]?.[skillIndex] : null;
  if (!t || !Array.isArray(bind?.modes)) return -1;
  const i = bind.modes.indexOf(t.forms[typeof form === 'string' ? form : ''] ?? t.forms['']);
  return i > 0 ? i : -1;
}
/**
 * Every mode index of that entry (its forms' and `also`), for what a cast of the skill must not play again.
 * @param {ModeBind | null | undefined} bind
 * @param {string | null | undefined} charId
 * @param {number} skillIndex
 * @returns {number[]}
 */
export function heldModes(bind, charId, skillIndex) {
  const t = charId ? /** @type {HeldModeTable} */ (FORM_HELD_MODES)[charId]?.[skillIndex] : null;
  if (!t || !Array.isArray(bind?.modes)) return [];
  return [...Object.values(t.forms), ...t.also].map((n) => /** @type {string[]} */ (/** @type {ModeBind} */ (bind).modes).indexOf(n)).filter((i) => i > 0);
}
/**
 * (2026-11-03, official client) A skill whose cast picks one of its modes, by the cast's variant (the 'skill' event's 4th
 * field, a kit's `castVariant`): charId → { skill index → { variant: mode name } } — attackMode's `sub` for that cast.
 * 薇薇安娜 S3: vvana_s_3 switches to mode 4 S3_2 while vvana_s_3[check] left vvana_s_3_enhance_mark (from her second cast
 * of a deployment), else to 3 S3_1.
 */
export const VARIANT_MODES = Object.freeze(/** @type {Record<string, Readonly<Record<number, Readonly<Record<string, string>>>>>} */ ({ char_4098_vvana: Object.freeze({ 2: Object.freeze({ later: 'S3_2' }) }) }));
/**
 * (2026-11-06, official client) A skill whose own buff picks its mode by the way the unit faces as it starts: charId → { skill
 * index → the mode when it faces down } — attackMode's `sub` for that cast. 新约能天使 S3: angel2_s_3[switch_mode]
 * CheckFaceDirection DOWN → mode 4 S3_Down (its shots angel2_attack_loop_hit_01 / _trail_01), else 3 S3. The other facing-down
 * modes draw the same effects as their skill's mode and only change clips (anim-keys `downMode`; test/render/mode-switch-list.js).
 */
export const FACE_DOWN_MODES = Object.freeze(/** @type {Readonly<Record<string, Readonly<Record<number, string>> | undefined>>} */ ({ char_1041_angel2: Object.freeze({ 2: 'S3_Down' }) }));
/**
 * (2026-11-06, official client) Closing modes the effect layer draws as a skill ends (its buff's ON_BUFF_FINISH SwitchMode; their
 * attack ability runs at once): charId → { skill index → { mode, life: the seconds its clip lasts, which ends its looping cast
 * effects (`_oneshot` 0, ON_CAST_END) } }. 圣约送葬人 S3_End (excu2_s_3, Skill_3_End), 蒂比 S1_Landing / S2_Landing
 * (tippi_s_1[swtich_mode], tippi_s_2[switch_mode]; Skill_End, Skill_2_End). The others are a kit's event: 琳琅诗怀雅 'coin', 逻各斯
 * 'bulletClear', 风絮 'taraxaFly' …; test/render/mode-switch-list.js says which.
 */
export const SKILL_END_CAST = Object.freeze(/** @type {Record<string, Readonly<Record<number, Readonly<{ mode: string, life: number }>>>>} */ ({
  char_1032_excu2: Object.freeze({ 2: Object.freeze({ mode: 'S3_End', life: 1 }) }),
  char_4191_tippi: Object.freeze({ 0: Object.freeze({ mode: 'S1_Landing', life: 1 }), 1: Object.freeze({ mode: 'S2_Landing', life: 1 }) }),
  char_4165_ctrail: Object.freeze({ 0: Object.freeze({ mode: 'S1_Landing', life: 1 }), 1: Object.freeze({ mode: 'S2_Landing', life: 1 }) }),
}));
/**
 * What `charId`'s skill `skillIndex` draws as it ends: { names: the closing mode's cast effects and one-shot `attach` that are extracted, life }, or null.
 * @param {string | null | undefined} charId
 * @param {number} skillIndex
 * @param {ModeBind | null | undefined} bind
 * @param {readonly string[] | null | undefined} prefabs
 * @returns {{ names: string[], life: number } | null}
 */
export function skillEndCast(charId, skillIndex, bind, prefabs) {
  const end = SKILL_END_CAST[/** @type {string} */ (charId)]?.[skillIndex];
  const n = end && Array.isArray(bind?.modes) ? bind.modes.indexOf(end.mode) : -1;
  if (n <= 0) return null;
  // (n > 0: `bind` has its modes)
  const skillAttach = /** @type {ModeBind} */ (bind).attach?.[/** @type {number} */ (skillModeIndex(/** @type {string[]} */ (/** @type {ModeBind} */ (bind).modes), skillIndex, /** @type {ModeBind} */ (bind).skillMode))] || [];
  // (what its attach list adds to the skill's: 蒂比's common_land_ground; her lines end with the skill's)
  const names = [...new Set([...(/** @type {ModeBind} */ (bind).cast?.[n] || []), ...(/** @type {ModeBind} */ (bind).attach?.[n] || []).filter((x) => !skillAttach.includes(x))])];
  return { names: names.filter((x) => !prefabs || prefabs.includes(x)), life: end.life };
}
/**
 * (2026-12-25, official client) Skills whose opening clip and cast effects are a later step's of their ability sequence, not the
 * activation's: charId → skill indexes. The kit says when that step is cast (its fx 'swordStorm' { id }); until then the skill's
 * mode only stands in its own clips. 缄默德克萨斯 S2 / S3: `1Frame` (two frames) → `Damage` / `AppearSwordRain`, whose
 * AnimationEmitBehaviour plays Start_n on ON_CAST_START and whose `_castEffects` start with it (docs/rules/render.md 「모드 Born 짝」).
 * No other skill prefab has such a sequence.
 */
export const STEP_CASTS = Object.freeze(/** @type {Readonly<Record<string, readonly number[] | undefined>>} */ ({ char_1028_texas2: Object.freeze([1, 2]) }));
/** @param {string | null | undefined} charId @param {number | null | undefined} skillIndex */
export const isStepCast = (charId, skillIndex) => !!STEP_CASTS[/** @type {string} */ (charId)]?.includes(/** @type {number} */ (skillIndex));
/**
 * (2026-11-06, official client) A skill whose ability group's children have effects of their own, picked by the cast's variant (the 'skill' event's
 * 4th field; '' none): charId → { skill index → { variant: { cast, hits } } } — what the group's other children hold is not this cast's. 薇薇安娜 S1:
 * skchr_vvana_1 picks S1_Attack (three strikes) while vvana_s_1_enhance_mark is on (a 蓄力 cast), else S1_Attack2 (two).
 */
export const VARIANT_FX = Object.freeze(/** @type {Record<string, Readonly<Record<number, Readonly<Record<string, Readonly<{ cast: string[], hits: string[][] }>>>>>>} */ ({ char_4098_vvana: Object.freeze({ 0: Object.freeze({
  '': Object.freeze({ cast: ['vvana_skill_01_L_start_01', 'vvana_skill_01_L_start_02'], hits: [['vvana_skill_01_L_hit_01'], ['vvana_skill_01_L_hit_02']] }),
  charged: Object.freeze({ cast: ['vvana_skill_01_S_start_01'], hits: [['vvana_skill_01_S_hit_01'], ['vvana_skill_01_S_hit_02'], ['vvana_skill_01_S_hit_03']] }),
}) }) }));
/**
 * The VARIANT_FX entry of this cast: { cast, hits, others: the cast effects of the other variants }, or null.
 * @param {string | null | undefined} charId
 * @param {number} skillIndex
 * @param {string | null | undefined} variant
 */
export function variantFx(charId, skillIndex, variant) {
  const by = VARIANT_FX[/** @type {string} */ (charId)]?.[skillIndex];
  const own = by?.[variant ?? ''];
  if (!own) return null;
  return { cast: own.cast, hits: own.hits, others: Object.values(/** @type {NonNullable<typeof by>} */ (by)).filter((x) => x !== own).flatMap((x) => x.cast) };
}
/** The mode names VARIANT_MODES gives skill `skillIndex` of `charId` (its casts' other modes), or []. @param {string | null | undefined} charId @param {number} skillIndex */
export const variantModes = (charId, skillIndex) => Object.values(VARIANT_MODES[/** @type {string} */ (charId)]?.[skillIndex] || {});

/**
 * Cast effects a mode's list holds for a child ability that fires only on a condition and is the kit's event, not every
 * attack: 涤火杰西卡 S3's ExtraBomb (kitofficial.js 'bombardShell'), 琳琅诗怀雅 S1's HealAlly ('swire2Heal') and S2's SpawnToken
 * ('swire2Throw'). Their swings skip them (fxgame.js boundFor).
 */
export const KIT_CAST = Object.freeze(new Set(['jesca2_skill_03_start_02', 'swire2_skill_01_start', 'swire2_skill_02_start']));
/** The same for a hit: 琳琅诗怀雅 S1's HealAlly lands on the ally it heals ('coin' `heal`), never on an enemy she attacks. */
export const KIT_HIT = Object.freeze(new Set(['swire2_skill_01_hit']));

/**
 * The extracted prefabs mode `n` binds for `role` ('cast' on the attacker, 'hit' on the target, 'trail'), in order; [] for
 * no mode / nothing extracted.
 * @param {ModeBind | null | undefined} bind modes.json entry
 * @param {readonly string[]|null|undefined} prefabs the operator's extracted prefabs (index.json bundles[bundle])
 * @param {number|null} n
 * @param {BindRole} role
 */
export function boundEffects(bind, prefabs, n, role) {
  if (!bind || !Array.isArray(prefabs) || !Number.isInteger(n) || /** @type {number} */ (n) < 0) return [];
  const list = bind[role]?.[/** @type {number} */ (n)];
  return Array.isArray(list) ? list.filter((x) => prefabs.includes(x)) : [];
}

/**
 * (2026-10-16) The trail of an attack in a running skill that switches no attack mode (attackMode −1): the skill's own
 * shot (modes.json `skills[i].shot`, char_modes.py — kept for a skill without duration) while `pending` (the first attack
 * after its start, render/fxgame.js takeShot), else the Default mode's trail. `shot` = it is the skill's.
 * @param {ModeBind | null | undefined} bind modes.json entry
 * @param {readonly string[]|null|undefined} prefabs
 * @param {number} skillIndex 0-based
 * @param {boolean} pending
 * @returns {{ name: string|null, mode: number, shot: boolean }}
 */
export function modelessTrail(bind, prefabs, skillIndex, pending) {
  const list = pending && Array.isArray(prefabs) ? bind?.skills?.[skillIndex]?.shot : null;
  const shot = Array.isArray(list) ? list.filter((x) => /** @type {readonly string[]} */ (prefabs).includes(x)) : [];
  if (shot.length) return { name: shot[0], mode: -1, shot: true };
  return { name: boundEffects(bind, prefabs, 0, 'trail')[0] ?? null, mode: 0, shot: false };
}

/**
 * (2026-10-10, maintainer report: 号角's blocked enemies got her ranged blast) a 要塞 mode's `role` ('cast' / 'hit')
 * effects of one attack, extracted only: modes.json `fortress[n]` (char_modes.py: the charpack's MeleeAttack /
 * BlockedMeleeAttack abilities vs its RangedAttack, + that one's projectile hit) — the melee list for an attack of
 * projectile kind 'none' (the sim's 'swing' / 'atk' while the operator blocks), the ranged one for any other kind.
 * null when mode `n` has no such split (or the kind is unknown): the caller uses the mode's whole list (boundEffects).
 * @param {ModeBind | null | undefined} bind modes.json entry
 * @param {readonly string[]|null|undefined} prefabs
 * @param {number|null} n
 * @param {'cast'|'hit'} role
 * @param {string|null|undefined} kind
 */
export function fortressEffects(bind, prefabs, n, role, kind) {
  if (!bind || !Array.isArray(prefabs) || !Number.isInteger(n) || /** @type {number} */ (n) < 0 || typeof kind !== 'string' || !kind) return null;
  const f = bind.fortress?.[/** @type {number} */ (n)];
  if (!f) return null;
  const list = f[kind === 'none' ? 'melee' : 'ranged']?.[role];
  return Array.isArray(list) ? list.filter((x) => prefabs.includes(x)) : [];
}

/**
 * (2026-10-10, official client): the effects of mode `n`'s own buffs that sit on enemies (modes.json `attachFoe`:
 * the buff's ability targets enemies — `_targetOptions.targetSide` 2 or a `_selector` whose range selectors pick side 2), in
 * order, extracted only. A buff effect's owner is the unit holding the buff (client `Effect.Behaviour.owner`).
 * @param {ModeBind | null | undefined} bind modes.json entry
 * @param {readonly string[]|null|undefined} prefabs
 * @param {number|null} n
 */
export function foeEffects(bind, prefabs, n) {
  if (!bind || !Array.isArray(prefabs) || !Number.isInteger(n) || /** @type {number} */ (n) < 0) return [];
  const list = bind.attachFoe?.[/** @type {number} */ (n)];
  return Array.isArray(list) ? list.filter((x) => prefabs.includes(x)) : [];
}

// ---- cast effect timing (2026-10-10, official client) ----------------------------------------------------------
// The client starts an attack's cast effect on its `_startEvent` and ends a loop one (`_oneshot` 0) on its `_endEvent`
// (`CastEffectOptions.OnEvent`), on the ability's detach, or at the cast's finish (`OnCastFinish`).
// AbilityStandard.Event: 0 ON_ATTACHED, 1 ON_DETACHED, 2 ON_CAST_START — raised in `_DoCast` before the pre-delay
// wait, i.e. as the swing starts —, 3 ON_CAST_END, 4 ON_SPELL_ON (the strike), 5 ON_SPELL_END, 6 ON_ATTACK_FINISH, 7
// ON_ATTACK_CHECK_POINT, 8 ON_OVERLOAD. modes.json `castOpt[mode][name]` = { s: start, e: end, o: oneshot, d?: delay of the
// first attack (s, ÷ the ability's playback speed), once?: once per cast, f?: 1 only on a first attack, 2 only on the others }.
export const CAST_EVENT = Object.freeze({ ATTACHED: 0, DETACHED: 1, CAST_START: 2, CAST_END: 3, SPELL_ON: 4, SPELL_END: 5, ATTACK_FINISH: 6 });
/**
 * The timing of cast effect `name` of mode `n` (modes.json castOpt), or null when the entry carries none (an older
 * modes.json: every cast effect then plays at the strike, as before).
 * @param {ModeBind | null | undefined} bind
 * @param {number|null} n
 * @param {string} name
 * @returns {{ s: number, e: number, o: number, d?: number, once?: number, t?: number, p?: number, f?: number }|null}
 */
export function castTiming(bind, n, name) {
  const m = Number.isInteger(n) && /** @type {number} */ (n) >= 0 ? bind?.castOpt?.[/** @type {number} */ (n)] : null;
  const o = m && typeof m === 'object' ? m[name] : null;
  return o && typeof o === 'object' && Number.isInteger(o.s) ? o : null;
}
/**
 * Which moment of an attack a cast effect starts at: 'swing' (ON_CAST_START: as its swing starts — the sim's 'swing'
 * event) or 'strike' (ON_SPELL_ON / ON_SPELL_END …: the 'atk' event). Without a timing (older modes.json) 'strike'.
 * @param {{ s: number }|null} opt
 * @returns {'swing'|'strike'}
 */
export const castPhase = (opt) => (opt && opt.s === CAST_EVENT.CAST_START ? 'swing' : 'strike');

// ---- input targets, looping hits, clip variants, deploy effects (2026-10-11, official client, round 2) ------------------
// modes.json (char_modes.py): `input[mode]` — InputTargetEffectOptions, a CastEffectOptions created on the ability's main
// target (`InputTargetEffectOptions.CreateEffect`), timed by castOpt (t: 1; p: 1 = `_useInputPos`, on the
// target's last place once it died); `hitLoop` { name: _endEvent } — the `_oneshot` 0 hits (HitEffectOptions.OnEvent /
// OnCastFinish: ended at that event or the cast's finish); `castTgt` — CastTargetEffectOptions hits,
// played at the ability's speed (`PlayEffect`); `clipFx[mode]` { src, loop, groups: [{ anim, cast, hit }] } — an
// UberAnimationEffectEmitter's `_replaceGroup` (`OnCastStart`: the group of the cast's clip adds its options);
// `start` / `startOnce` / `modeStart` / `dead` — the deploy and dead effects (`Character.get_startEffect`).

/**
 * The clip group of one cast (modes.json clipFx[mode]): the group whose `anim` is the clip the model plays (the
 * remake's attack clip), else by the emitter's `_loopType` (`_CalculatePlayIndex`) — 0 LOOP the next group
 * after `last`, 1 RANDOM one at random (`rnd` in [0, 1)). null without groups.
 * @param {{ loop?: number, groups?: Array<{ anim: string, cast?: string[], hit?: string[] }> }|null|undefined} cf
 * @param {string|null|undefined} clip
 * @param {number} last the index the previous cast used (-1: none)
 * @param {number} rnd
 */
export function clipGroup(cf, clip, last = -1, rnd = 0) {
  const g = Array.isArray(cf?.groups) ? cf.groups : null;
  if (!g || !g.length) return null;
  const c = typeof clip === 'string' ? clip.toLowerCase() : null;
  let i = c ? g.findIndex((x) => String(x?.anim || '').toLowerCase() === c) : -1;
  if (i < 0) i = /** @type {{ loop?: number }} */ (cf).loop === 1 ? Math.min(g.length - 1, Math.floor(Math.max(0, rnd) * g.length)) : (last + 1) % g.length;
  return { index: i, ...g[i] };
}

/**
 * 2026-10-21, official client (이펙트 연결 전수 ②): the child of a mode's ability group one attack casts (modes.json
 * altFx[mode], char_modes.py ability_groups — client AbilityRandomGroup, `_GetAbilityInternal`): the group whose
 * `anim` is the clip the model swings (render/spine.js _nextAlt chose it by the same rule), else by `pick` — 'loop' the next
 * after `last` (from `from` when none: the client reads `m_loopIndex` + 1), 'other' any but `last`, 'random' any (`rnd` in
 * [0, 1)). A COMBAT state group (`combat`: Body/Combat) only on a swing at an enemy the unit blocks (`combatNow`, the sim's
 * 'swing' 7th field); another group not on such a swing when the mode has a combatSplit. `{ index, cast, hit, start }` or null.
 * @param {ModeBind | null | undefined} bind modes.json entry
 * @param {number|null} n the mode
 * @param {string|null|undefined} clip
 * @param {boolean} combatNow
 * @param {number} last the index the previous attack used (-1: none)
 * @param {number} rnd
 */
export function altGroup(bind, n, clip, combatNow, last = -1, rnd = 0) {
  const af = Number.isInteger(n) && /** @type {number} */ (n) >= 0 ? bind?.altFx?.[/** @type {number} */ (n)] : null;
  const g = Array.isArray(af?.groups) ? af.groups : null;
  if (!g || !g.length) return null;
  // (`g`: `af` is there)
  if (/** @type {AltFx} */ (af).combat ? !combatNow : combatNow && bind?.combatSplit?.[/** @type {number} */ (n)]) return null;
  const c = typeof clip === 'string' ? clip.toLowerCase() : null;
  let i = c ? g.findIndex((x) => String(x?.anim || '').toLowerCase() === c) : -1;
  if (i < 0) {
    const pool = /** @type {AltFx} */ (af).pick === 'other' && last >= 0 && g.length > 1 ? g.map((_, k) => k).filter((k) => k !== last) : g.map((_, k) => k);
    i = /** @type {AltFx} */ (af).pick === 'loop' ? (last < 0 ? Number(/** @type {AltFx} */ (af).from) || 0 : last + 1) % g.length
      : pool[Math.min(pool.length - 1, Math.floor(Math.max(0, rnd) * pool.length))];
  }
  return { index: i, cast: g[i].cast || [], hit: g[i].hit || [], start: g[i].start || [] };
}

/**
 * 2026-10-21: a mode's `role` ('cast' / 'hit') effects of one attack when it has a COMBAT state ability (modes.json
 * combatSplit[n], char_modes.py — charpack Body/Combat vs Body/Attack): the combat list on a swing at an enemy the unit
 * blocks (`combatNow`), the attack list otherwise; extracted only. null without a split (the caller uses the whole list).
 * @param {ModeBind | null | undefined} bind
 * @param {readonly string[]|null|undefined} prefabs
 * @param {number|null} n
 * @param {'cast'|'hit'} role
 * @param {boolean} combatNow
 */
export function combatEffects(bind, prefabs, n, role, combatNow) {
  if (!bind || !Array.isArray(prefabs) || !Number.isInteger(n) || /** @type {number} */ (n) < 0) return null;
  const f = bind.combatSplit?.[/** @type {number} */ (n)];
  if (!f) return null;
  const list = f[combatNow ? 'combat' : 'attack']?.[role];
  return Array.isArray(list) ? list.filter((x) => prefabs.includes(x)) : [];
}

/**
 * 2026-10-21 (이펙트 연결 전수 ①·②): the ability an attack of mode `n` casts in place of the mode's attack (char_modes.py
 * mode_parts), its `{ cast, trail, hit, replace }` (extracted names only) or null:
 *   - `sig` (the sim's 'swing' 9th / 'atk' 5th field): the mode talent of that signal (talentAtk[n]['T.1'] — 寒芒克洛丝's 中的
 *     arrow, 圣约送葬人's 受选之人 shot). `replace`: the client casts it instead of the attack, so the mode's own cast list
 *     does not play with it.
 *   - else `ally` (the target is an ally: true, an enemy: false, unknown: null): the child of the mode's attack whose
 *     Trigger picks that side (sideFx[n] — 凯尔希·思衡托 S2 HealAlly / AttackEnemy), added to the mode's list.
 * @param {ModeBind | null | undefined} bind modes.json entry
 * @param {readonly string[]|null|undefined} prefabs
 * @param {number|null} n
 * @param {string|null|undefined} sig
 * @param {boolean|null} ally
 * @returns {{ replace: boolean, cast: string[], trail: string[], hit: string[] } | null} (all three lists are there)
 */
export function modePart(bind, prefabs, n, sig, ally) {
  if (!bind || !Array.isArray(prefabs) || !Number.isInteger(n) || /** @type {number} */ (n) < 0) return null;
  /** @param {RoleLists | null | undefined} p @param {boolean} replace @returns {{ replace: boolean, cast: string[], trail: string[], hit: string[] } | null} */
  const pick = (p, replace) => (p ? /** @type {{ replace: boolean, cast: string[], trail: string[], hit: string[] }} */ ({ replace, ...Object.fromEntries(/** @type {('cast' | 'trail' | 'hit')[]} */ (['cast', 'trail', 'hit']).map((r) => [r, (Array.isArray(p[r]) ? p[r] : []).filter((x) => prefabs.includes(x))])) }) : null);
  if (typeof sig === 'string' && sig) {
    const t = bind.talentAtk?.[/** @type {number} */ (n)]?.[sig];
    if (t) return pick(t, true);
  }
  const s = bind.sideFx?.[/** @type {number} */ (n)];
  return s && ally != null ? pick(s[ally ? 'ally' : 'foe'], false) : null;
}

/** The end event of a looping hit effect (modes.json hitLoop), or null for a one-shot. @param {ModeBind | null | undefined} bind @param {string} name @returns {number | null} */
export const hitLoopEnd = (bind, name) => (Number.isInteger(bind?.hitLoop?.[name]) ? /** @type {Record<string, number>} */ (/** @type {ModeBind} */ (bind).hitLoop)[name] : null);

/** Default deploy effects (client `DefaultEffects.CHARACTER_BORN` / `TOKEN_BORN`) and dead effect (`common_char_die_01`). */
export const DEPLOY_FX = Object.freeze(cite(['DefaultEffects.CHARACTER_BORN', 'DefaultEffects.TOKEN_BORN', 'DefaultEffects.CHARACTER_DEAD'], { op: 'common_char_birth_01', token: 'common_call_start_01', dead: 'common_char_die_01' }));
/**
 * The deploy effect of an operator / token: the `_overrideStartEffect` of its mode now, the prefab root's `_startEffect`, else
 * the default for its kind (`Character.get_startEffect` / `GetStartEffect`). With a skill mode on, a
 * `<mode>_…` mode with an override counts as that mode's (乌尔比安 S3 → S3_Respawn_A ulpia_skill_03_bith_01: the client
 * switches to it as she redeploys) [추정: by the name]. `{ name, override }`.
 * @param {ModeBind | null | undefined} bind modes.json entry (null for a token or an unlisted operator)
 * @param {boolean} token
 * @param {number} [mode] the mode index now (0 Default)
 * @returns {{ name: string, override: boolean }}
 */
export function deployEffect(bind, token, mode = 0) {
  const ms = Array.isArray(bind?.modeStart) ? bind.modeStart : [];
  let o = Number.isInteger(mode) && mode >= 0 ? ms[mode] : null;
  if (!o && mode > 0 && Array.isArray(bind?.modes)) {
    const pre = `${bind.modes[mode]}_`;
    o = ms.find((x, i) => x && String(/** @type {string[]} */ (/** @type {ModeBind} */ (bind).modes)[i] || '').startsWith(pre)) || null;
  }
  if (o) return { name: o, override: true };
  // `start` '': a `Trap` token without one of its own (Trap.get_startEffect has no default)
  return { name: bind?.start ?? (token ? DEPLOY_FX.token : DEPLOY_FX.op), override: false };
}
/** The dead effect of an operator / token: the root's `_deadEffect`, else common_char_die_01; '' none (a `Trap` token: `Trap.get_deadEffect` has no default). @param {ModeBind | null | undefined} bind */
export const deadEffect = (bind) => bind?.dead ?? DEPLOY_FX.dead;
/**
 * 2026-10-16 (이펙트 연결 전수 묶음 3, docs/rules/fx.md 「재능 버프·시전 이펙트」): talents whose effect is on the operator for
 * as long as it is deployed, unconditionally — an INFINITY buff on itself or an aura's `_effects` (EN charpacks). By the
 * client key (2026-10-23, 묶음 K2): the prefabs its rows hold with no condition (plays.json `held`). `born` (2026-10-24, 묶음 S5):
 * prefabs the key creates once as the operator is deployed (a template's ON_OWNER_BORN CreateEffect) that loop and stay
 * with it — their prefab's own life (`_maxLifetime` −1, `_holdByOwner`), not a held row, so they are named. `bySkill`
 * (2026-10-24, 묶음 S6): the key's held rows behind CheckSkillIndex join them by the operator's skill (conds.js `skill`).
 * @param {string} key
 * @param {string[] | null} [born]
 * @param {boolean} [bySkill]
 * @returns {TalentKey}
 */
const talentKey = (key, born, bySkill = false) => Object.freeze(cite(key, {
  tpl: key, ...(born ? { born: Object.freeze(born) } : {}), ...(bySkill ? { bySkill: true } : {}),
}));
export const TALENT_ALWAYS = Object.freeze(/** @type {Record<string, TalentKey>} */ ({
  char_423_blemsh: talentKey('blemsh_t_2'),   // Talents/2 (仁慈)
  // (2026-11-15) 能天使 T2 天使的祝福: Talents/2 gives angel_t_2 (INFINITY, overrideEffectKey angle_buff_00_start — looping
  // feathers) to her (`_selfOption`) and one ally (`_maxNum` 1); the ally's copy is the sim's 'talent:angel_bless_ally' (fxstatus.js)
  char_103_angel: talentKey('angel_t_2'),
  char_245_cello: talentKey('cello_t_1'),           // Others/Direction/Talents/1 (无词哀歌)
  char_181_flower: talentKey('flower_t_1[eff]'),   // Talents/1 `_passiveBuffs` (熏衣草)
  char_1019_siege2: talentKey('char_1019_siege2/Others/Direction/Talents/1'),   // AuraAbility `_effects` (诸王的叹息)
  char_4051_akkord: talentKey('akkord_t_1'),
  // (2026-12-09) 娜仁图亚 T1 “我见，我得”: Others/Direction/Talents/1's PassiveBuffAbility puts narant_t_1[steal] (INFINITY,
  // overrideEffectKey narant_buff_01) on her from deployment — every form has the talent; the steals themselves create no effect
  char_4138_narant: talentKey('narant_t_1[steal]'),
  // (2026-12-09) 死芒 T2 回光黯淡: Others/Direction/Talents/2 (AuraAbility, as 熏衣草's) holds `_passiveBuffs` necras_t_2 (INFINITY,
  // overrideEffectKey necras_buff_01) on her from deployment; its `_buffs` (on her and her summons) carry no effect
  char_450_necras: talentKey('necras_t_2'),
  // (2026-12-14) 司霆惊蛰: her charpack's Others/Direction/Talents/-1 (`_attachInDummy`: every form, no talent of the table) is a
  // PassiveBuffAbility putting leizi2_t_0 (INFINITY, overrideEffectKey leizi2_fengwei_buff_01) on her from deployment; the
  // template only lifts her picture as she is born (leizi2_t_0[height]) — official client
  char_1043_leizi2: talentKey('leizi2_t_0'),
  // 사일런스 더 패러디그매틱 (규정 기물) Others/Direction/Talents/1: its PassiveBuffAbility puts slent2_t_1[eff] (INFINITY,
  // overrideEffectKey slent2_buff_01: a held floor glow) on herself — not on the allies of her range (2026-11-10)
  char_1031_slent2: talentKey('slent2_t_1[eff]'),   // Others/Direction/Talents/1: akkord_t_1[atk] (ATK, INFINITY) on her (2026-10-24, 묶음 S2)
  // 凛御银灰 Others/Direction/Talents/1 svash2_t_1: ON_OWNER_BORN creates the 战鹰 on his arm unless he is a dummy (no battle unit
  // is); its PauseEffectIf hides it while he holds svash2_s_3[bird_eff] (fx/pause.js SKILL_BUFFS) (2026-10-24, 묶음 S5)
  char_1045_svash2: talentKey('svash2_t_1', ['svash2_eagle_sit_birth_01']),
  // 望 wang_born_effect ON_OWNER_BORN: with S2 (CheckSkillIndex(1)) the derived INFINITY buff wang_born_effect_s2 (wang_birth_02),
  // else wang_born_effect_default (wang_birth_01) (2026-10-24, 묶음 S6)
  char_2027_wang: talentKey('wang_born_effect', null, true),
}));

/**
 * 2026-10-24 (묶음 S2): buffs a client template puts on the operator itself for the run of a skill — created as it starts,
 * finished with it — that no skill binding names. charId → skill index 0–2 (or '*': every skill) → client key (or keys);
 * their `held` prefabs (plays.json) join the activation's loops (skillHeld, fxgame.js activation). `face` (2026-10-24, 묶음 S7):
 * the keys' held rows behind CheckCharacterDefaultDirection join them by the operator's deployed facing (conds.js `back`) —
 * the skill-buff name rule's copy of them is the kit's then (fxgame.js KIT_OWNED).
 */
/** @param {string[]} keys @returns {HeldKey} */
const heldKeys = (keys) => Object.freeze(cite(keys, { tpl: Object.freeze(keys) }));
const ROCKR_HELD = heldKeys(['rockr_s_effetct_1', 'rockr_s_effetct_2']);
/** @param {string[]} keys @returns {HeldKey} */
const faceKeys = (keys) => Object.freeze(cite(keys, { tpl: Object.freeze(keys), face: true }));
export const SKILL_HELD = Object.freeze(/** @type {Record<string, Readonly<Record<string, HeldKey>>>} */ ({
  // 圣约送葬人 Talents/1 excu2_passive[effect]: ON_SKILL_START creates [effect][skill] (excu2_cherub_buff_01), ON_SKILL_FINISH ends it
  char_1032_excu2: Object.freeze({ '*': talentKey('excu2_passive[effect]'),
    // S3 excu2_s_3[trait]: [effect][f] buff_01, or [effect][b] buff_01_back when deployed facing UP (2026-10-24, 묶음 S7)
    2: faceKeys(['excu2_passive[effect]', 'excu2_s_3[trait]']) }),
  // 凯尔希·思衡托 S3 kalts2_s_3_fx[ctrl]: kalts2_s3_fx_2's weapon glow beside its buff_01 / buff_02 (the `_buff` name rule plays those)
  char_1052_kalts2: Object.freeze({ 2: talentKey('kalts2_s3_fx_2') }),
  // 赤刃明霄陈 S2 chen3_s2[respawn_buff] (ON_OWNER_LOCATE): [respawn_effect_2] F_buff_02 beside [respawn_effect]'s buff_01 (the skill's buff)
  char_1050_chen3: Object.freeze({ 1: talentKey('chen3_s2[respawn_effect_2]') }),
  // 洛洛 S1 / S2 (2026-10-24, 묶음 S4): the skill prefab's `_passiveBuffs` rockr_s_effect, whose ON_BUFF_START creates the derived
  // INFINITY buffs rockr_s_effetct_1 / _2 (rockr_skill_buff_01 / _02) on her [추정: they end with the skill's rockr_s_effect]
  char_4040_rockr: Object.freeze({ 0: ROCKR_HELD, 1: ROCKR_HELD }),
  // 逻各斯 S2 (2026-11-03): the S2 mode's Ability0 `_buffs` logos_s_2[effect] creates [effect_1] logos_skill2_buff_02 (the `_buff`
  // name rule plays it) and [effect_2] logos_skill2_buff_03_F (the name rule leaves a `_F` out) on him while it is enabled
  char_4133_logos: Object.freeze({ 1: heldKeys(['logos_s_2[effect_2]']) }),
  // (2026-11-16) 怒潮凛冬 T2 万众巨潮: Talents/2's toggle (CheckContainsBuff headb2_t_2[student], which headb2_skill_judge gives at
  // ON_SKILL_START and finishes at ON_SKILL_FINISH) attaches the aura, whose `_passiveBuffs` headb2_t_2[fx] holds headb2_buff on her
  char_1051_headb2: Object.freeze({ '*': talentKey('headb2_t_2[fx]') }),
}));

/**
 * 2026-11-06: a skill's ReadySkillEffect (modes.json `skills[i].ready`: { fx, stop }) as status specs: { stop, specs: [[key, [bundle, prefab, 'own']]] }, or
 * null when it has none extracted. A prefab may sit in another operator's bundle (矩 S1 uses totter_skill_01_*): the name's first word says which.
 * The specs' last field `kept`: the client creates them once (`m_effectsCreated`), so one its own behaviours end (薇薇安娜's L_buff, finished by the attack clip's
 * pause rule) is not started again as a status's effect would be: that restarted it every frame of the clip.
 * @param {{ fx?: string[], stop?: unknown } | null | undefined} ready
 * @param {string} bundle
 * @param {Record<string, readonly string[] | undefined>} bundles
 * @returns {ReadyFx | null}
 */
export function readySpecs(ready, bundle, bundles) {
  /** @type {[string, FxSpec][]} */
  const specs = [];
  for (const n of ready?.fx || []) {
    const b = bundles[bundle]?.includes(n) ? bundle : n.split('_')[0];
    if (bundles[b]?.includes(n)) specs.push([`${b}/${n}`, Object.freeze(/** @type {FxSpec} */ ([b, n, 'own', null, true]))]);
  }
  return specs.length ? Object.freeze({ stop: !!/** @type {{ stop?: unknown }} */ (ready).stop, specs: Object.freeze(specs) }) : null;
}

/**
 * The SKILL_HELD prefabs of `charId`'s skill `skillIndex` that are extracted (`prefabs`), from `plays`; `back`: deployed facing UP.
 * @param {string | null | undefined} charId
 * @param {number} skillIndex
 * @param {readonly string[] | null | undefined} prefabs
 * @param {Plays | null | undefined} plays
 * @param {boolean} [back]
 * @returns {string[]}
 */
export function skillHeld(charId, skillIndex, prefabs, plays, back = false) {
  const by = charId ? SKILL_HELD[charId] : null;
  const k = by ? by[skillIndex] ?? by['*'] : null;
  const held = k ? [k.tpl].flat().flatMap((t) => [...(plays?.keys?.[t]?.held || []),
    ...(k.face ? whenPlays(plays?.keys?.[t], { back: !!back }).filter((r) => r.role === 'held').map((r) => r.n) : [])]) : [];
  return [...new Set(held)].filter((n) => !prefabs || prefabs.includes(n));
}

/**
 * 2026-10-24 (묶음 S5): effects a client template creates on the operator once as a skill starts (`start`: the key's `once`
 * plays — an ON_BUFF_START CreateEffect of a buff the skill gives) or ends (`end`: the key's `end` plays — ON_BUFF_FINISH of
 * the skill's buff) that no skill binding names. charId → skill index 0–2 → { start?, end? } client keys. Each lives by its
 * prefab (fxgame.js skillEdge: a looping one stays with the operator).
 */
/**
 * @typedef {Readonly<{ start: string | null, end: string | null, if?: string }>} EdgeKeys
 * @param {string | null} start
 * @param {string | null} end
 * @param {{ if?: string }} [opt]
 * @returns {EdgeKeys}
 */
const edgeKeys = (start, end, opt = {}) => Object.freeze(cite(/** @type {string[]} */ ([start, end].filter(Boolean)), { start, end, ...opt }));
export const SKILL_EDGE = Object.freeze(/** @type {Record<string, Readonly<Record<number, EdgeKeys>>>} */ ({
  // 凛御银灰 S3: skchr_svash2_3 gives svash2_s_3[bird_eff], whose start sends the 战鹰 off his arm (eagle_flyToHand_01 + the
  // eagle_sit_showAndHide_01 flash); svash2_s_3's finish sets it back on his arm (eagle_sit_01, a loop held by him)
  char_1045_svash2: Object.freeze({ 2: edgeKeys('svash2_s_3[bird_eff]', 'svash2_s_3') }),
  // (洛洛 S2's rockr_s_2[overload] finish is no skill edge: it comes a buff check after the skill's end — kitofficial.js kitHit)
}));

/**
 * 2026-10-24 (묶음 S7, official client EndAnimEffectEmitter on an attack ability): effects created on the operator one fixed
 * frame after its cast ends (ON_CAST_END), unless it is casting again by then — 伺夜 S3's vigil_skill_03_ABC_idle_into, the
 * only one in the client data. charId → mode name (modes.json `modes`) → prefabs.
 */
export const CAST_END = Object.freeze(/** @type {Record<string, Readonly<Record<string, readonly string[]>>>} */ ({
  char_427_vigil: Object.freeze({ S3: Object.freeze(cite('char_427_vigil/Modes/S3/Body/Attack', ['vigil_skill_03_ABC_idle_into'])) }),
}));
/**
 * The CAST_END prefabs of `charId`'s mode `mode` (an index into `bind.modes`) that are extracted (`prefabs`).
 * @param {string | null | undefined} charId
 * @param {ModeBind | null | undefined} bind
 * @param {number} mode
 * @param {readonly string[] | null | undefined} prefabs
 * @returns {string[]}
 */
export function castEnd(charId, bind, mode, prefabs) {
  const names = (charId && CAST_END[charId]?.[/** @type {string} */ (bind?.modes?.[mode])]) || [];
  return names.filter((n) => !prefabs || prefabs.includes(n));
}

/**
 * The SKILL_EDGE prefabs of `charId`'s skill `skillIndex` at its `edge` ('start' | 'end') that are extracted, from `plays`. An
 * entry with `if` (a kit plan's skill flag) plays only when `flags` holds it — then its key's rows behind conditions too.
 * @param {string | null | undefined} charId
 * @param {number} skillIndex
 * @param {'start' | 'end'} edge
 * @param {readonly string[] | null | undefined} prefabs
 * @param {Plays | null | undefined} plays
 * @param {Set<string> | null} [flags]
 * @returns {string[]}
 */
export function skillEdge(charId, skillIndex, edge, prefabs, plays, flags = null) {
  const e = charId ? SKILL_EDGE[charId]?.[skillIndex] : null, k = e?.[edge];
  // (`k`: `e` is there)
  if (!k || (/** @type {EdgeKeys} */ (e).if && !flags?.has(/** @type {string} */ (/** @type {EdgeKeys} */ (e).if)))) return [];
  const role = edge === 'start' ? 'once' : 'end', key = plays?.keys?.[k];
  const names = [...(key?.[role] || []), ...(/** @type {EdgeKeys} */ (e).if ? whenPlays(key, { all: true }).filter((r) => r.role === role).map((r) => r.n) : [])];
  return [...new Set(names)].filter((n) => !prefabs || prefabs.includes(n));
}

/**
 * 2026-10-16, official client `Unit.AttachCommonAbilities`: the always-on effects of an operator — the buffs its
 * prefab root's common abilities put on it for good (modes.json `common`, char_modes.py: 新约能天使's wings and halo,
 * 引星棘刺's weapon glow) and its always-on talents (TALENT_ALWAYS, by `charId`, from `plays`; its `born` prefabs too) —
 * that are extracted, minus `kitOwned` (prefabs a kit event draws instead). `skill`: its skill index 0–2 (a `bySkill` talent).
 * @param {ModeBind | null | undefined} bind
 * @param {readonly string[] | null | undefined} prefabs
 * @param {Set<string> | null} [kitOwned]
 * @param {string | null} [charId]
 * @param {Plays | null} [plays]
 * @param {number} [skill]
 * @returns {string[]}
 */
export function commonEffects(bind, prefabs, kitOwned = null, charId = null, plays = null, skill = 0) {
  const talent = /** @type {TalentKey | null | undefined} */ (charId && TALENT_ALWAYS[charId]);
  const bySkill = talent?.bySkill ? whenPlays(plays?.keys?.[talent.tpl], { skill }).filter((r) => r.role === 'held').map((r) => r.n) : [];
  const list = [...(Array.isArray(bind?.common) ? bind.common : []), ...((talent && plays?.keys?.[talent.tpl]?.held) || []), ...(talent?.born || []), ...bySkill];
  return list.filter((n) => typeof n === 'string' && (!prefabs || prefabs.includes(n)) && !kitOwned?.has(n));
}

/**
 * 2026-10-21 (maintainer decision 2026-10-21): the Default mode's own effects — modes.json `attach[0]` (char_modes.py: the
 * effects of the buffs its abilities hold, its UnitMode `_generalAbilities` included, and the ones they attach: 薄绿's talent
 * aura mint_buff_01_range, the 阵法术师 trait buffs of 卡涅利安 / 蜜蜡), shown while the operator stands in that mode
 * (fxgame.js defaultModeFx). Minus its drones' looks (`funnels[0]` idle / back: fxgame.js droneIdle), the always-on ones
 * (`common`: alwaysOn), the ones on enemies (`attachFoe[0]`) and `kitOwned`; extracted only.
 * @param {ModeBind | null | undefined} bind modes.json entry
 * @param {readonly string[]|null|undefined} prefabs
 * @param {Set<string>|null} [kitOwned]
 */
export function defaultModeEffects(bind, prefabs, kitOwned = null) {
  const other = new Set([
    ...(Array.isArray(bind?.funnels?.[0]) ? bind.funnels[0] : []).flatMap((x) => [...(x?.idle || []), ...(x?.back || [])]),
    ...(Array.isArray(bind?.common) ? bind.common : []),
    ...foeEffects(bind, prefabs, 0),
  ]);
  return boundEffects(bind, prefabs, 0, 'attach').filter((x) => !other.has(x) && !kitOwned?.has(x));
}

// ---- a skill activation's effects (local patch, maintainer report 2026-10-07, 11 items) ------------------------------------------
// modes.json[charId].skills[i] = { cast, castLoop, buff, target, targetBuff, end?: { cast, hit }, zone?: { fx, aura, onProj } } — the skill's own effects
// (char_modes.py from battle/prefabs/[uc]skills.ab); turn = the prefabs the client turns to the unit's facing.

/**
 * The effects the attacks of mode `n` play, wherever modes.json keeps them: the mode's lists (`tgtStart`: a shot's on its target
 * as it leaves — 迷迭香 S2's rosmon_skill_02_range) and what left those lists for the one attack that plays it — a child of the
 * mode's ability group (altFx), a clip's group (clipFx: 黑键 S3's ebnhlz_skill_03_start_A / _B / _C), a per-side child (sideFx).
 * @param {ModeBind | null | undefined} bind modes.json entry
 * @param {number} n
 * @returns {string[]}
 */
export function attackEffects(bind, n) {
  const groups = [...(bind?.altFx?.[n]?.groups || []), ...(bind?.clipFx?.[n]?.groups || []), bind?.sideFx?.[n]?.ally, bind?.sideFx?.[n]?.foe];
  return [...[bind?.cast, bind?.hit, bind?.trail, bind?.input, bind?.tgtStart].flatMap((r) => r?.[n] || []),
    ...groups.flatMap((/** @type {{ cast?: string[], hit?: string[], start?: string[], trail?: string[] } | undefined} */ g) => [...(g?.cast || []), ...(g?.hit || []), ...(g?.start || []), ...(g?.trail || [])])];
}

/**
 * What a skill activation plays on the caster: `start` once (each until its prefab ends), `loops` while the skill lasts —
 * the name mapping (effectsFor) ∪ the skill's own effects, minus
 *  - a prefab the operator's modes bind to an attack (attackEffects): that attack's (수르트 S3's range is its hit on the
 *    target, 무에나 S3's range_01 the cast of each attack — 85d83c89's `_range` rule played them on the caster once more),
 *  - a prefab the skill puts on its targets or plays at its end (德克萨斯 S2's falling sword, 戴菲恩 S3's finisher pieces),
 *  - `kitOwned`: prefabs a kit event draws instead (余 S3's wall piece);
 * a prefab the skill itself casts plays once (start), not as a loop.
 * A skill mode with bound cast effects plays those on every attack, not here.
 * @param {ModeBind | null | undefined} bind modes.json entry (or null)
 * @param {readonly string[] | null | undefined} prefabs the operator's extracted prefabs
 * @param {number} skillIndex 0-based
 * @param {Set<string>} [kitOwned]
 * @param {string | null} [sub]
 * @param {readonly string[]} [others]
 * @param {boolean} [nameRules]
 */
export function activationEffects(bind, prefabs, skillIndex, kitOwned = new Set(), sub = null, others = [], nameRules = true) {
  const pre = prefabs || [];
  // (2026-11-07) `nameRules` false: a summon's bundle (fxgame.js summonBundle) — only what its bindings name
  const named = (/** @type {string} */ kind) => (nameRules ? effectsFor(pre, kind, skillIndex) : []);
  const n = attackMode(bind, true, skillIndex, sub) ?? -1;
  const sk = bind?.skills?.[skillIndex] || null;
  const has = (/** @type {readonly string[] | null | undefined} */ list) => (Array.isArray(list) ? list.filter((x) => pre.includes(x)) : []);
  // a skill that switches no mode (−1) attacks in the Default mode: only mode 0's are its attacks' — 能天使 S1's castLoop
  // angle_skill_01_start is S2 / S3's mode cast too, never drawn during S1
  const modeOwn = new Set((n === -1 ? [0] : (bind?.modes || []).map((_, k) => k)).flatMap((k) => attackEffects(bind, k)));
  // (2026-10-10) the effects of its projectile's lasting reach / aura (`zone`: 쏜즈 더 로드스타's token / range) sit at that
  // projectile — render/fxgame.js zoneFx; 85d83c89's `_range` name rule put thorn2_skill_02_range on her for the whole battle
  // (2026-11-06) `ready`: shown while the skill can be used (fxstatus.js readyHolds), not from its start by the `_buff` name rule
  // (2026-11-07) `channel`: from the ability's first strike to its end (fxgame.js channelFx), not once at its start by the `_start` name rule
  // (2026-11-11) `castTgt`: a skill ability's swing-start marks on its cast target (fxgame.js skillCastTgtFx — 酒神 S1's aim)
  const notCaster = new Set([...(sk?.target || []), ...(sk?.castTgt || []), ...(sk?.targetBuff || []), ...(sk?.end?.cast || []), ...(sk?.end?.hit || []),
    ...(sk?.zone?.fx || []), ...(sk?.zone?.aura || []), ...(sk?.ready?.fx || []), ...(sk?.channel || []),
    ...(sk?.close || [])]);   // (`close`: the channel the skill closes on, as it ends — fxgame.js skillCastFx)
  // (2026-10-10) a mode buff whose ability selects enemies (`attachFoe`: 아스트젠 더 라이트체이서 S3's link) is on the enemy, not here
  const foe = new Set(foeEffects(bind, pre, n));
  // (2026-11-03) `others`: the modes another cast of this skill picks (VARIANT_MODES) — their mode buffs are theirs
  for (const name of others) {
    const k = Array.isArray(bind?.modes) ? bind.modes.indexOf(name) : -1;
    if (k > 0 && k !== n) for (const x of boundEffects(bind, pre, k, 'attach')) modeOwn.add(x);
  }
  if (others.length && n > 0 && Array.isArray(bind?.modes)) {   // and the cast's own base mode when a variant picked another
    const base = /** @type {number} */ (skillModeIndex(bind.modes, skillIndex, bind.skillMode));
    if (base > 0 && base !== n) for (const x of boundEffects(bind, pre, base, 'attach')) modeOwn.add(x);
  }
  const keep = (/** @type {string} */ x) => !modeOwn.has(x) && !notCaster.has(x) && !kitOwned.has(x) && !foe.has(x);
  // a prefab the skill casts (`_castEffects`, ending with its cast) is not a loop for the whole skill even if named _buff / _range
  const cast = new Set([...(sk?.cast || []), ...(sk?.castLoop || [])]);
  // (2026-10-24, 묶음 S4: its `buff` holds its aura abilities' `_effects` too — 纯烬艾雅法拉 S2's barrier is the kit's)
  const loops = [...new Set([...named('skillBuff').filter((x) => keep(x) && !cast.has(x)), ...has(sk?.buff).filter((x) => !kitOwned.has(x)),
    ...boundEffects(bind, pre, n, 'attach').filter((x) => !foe.has(x) && !kitOwned.has(x))])];
  const modeCast = boundEffects(bind, pre, n, 'cast');
  const start = [...new Set([...(modeCast.length ? [] : named('skillStart')), ...has(sk?.cast), ...has(sk?.castLoop)])]
    .filter((x) => keep(x) && !loops.includes(x));
  return { start, loops };
}
