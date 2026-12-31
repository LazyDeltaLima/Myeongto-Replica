// Skill-mode attack / impact sounds and mixer groups (local patch, docs/LOCAL-PATCH.md 「스킬 모드 효과음·믹서 볼륨」).
//
// The official client sounds an operator's attacks through its current attack mode (research 2026-10-07,
// maintainer's notes 2026-10-07 §1–2):
//   * banks `battle.ON_ABILITY_START|ON|HIT.<charId>.attack.<n>[.<sub>]`, n = the mode's index in the character prefab's
//     `_modes` list (tools/local-extract/char_modes.py → tools/assets/local-char-modes.json). A skill's mode is the one
//     named `S<k>` (or `S<a>-<b>`, `Sk<k>`, `S<k>_…`) for skill k; a ranged mode's impact is its projectile's bank
//     `battle.ON_PROJECTILE_HIT.<key>` (the projectile keys under the mode in the prefab).
//   * a skill that switches no mode but fires an attack ability of its own sounds `battle.ON_ABILITY_*.<skillId>` on
//     those attacks — only banks on the attack / impact mixer groups count as such (a buff skill's one-shot sits on
//     Battle_UI_Boost / Battle_Skill_Important and stays its start sound).
//   * every bank carries a mixer group (`customMixerGroup`): the client mixes by it (public/js/audioOfficial.js).
// plan.mjs (upstream) calls these through short local-patch lines: sfx.units[id].modes / .grp, sfx.kitGrp.
//
//   modes[i] = { attack?, hit?, mix?: { attack?, hit? }, grp?: { attack?, hit? }, deferStart?: true }  (i = skill index)
//   (+ cues / sel, and sub: { [fx kind]: { cues, sel? } } — 2026-10-29, shared/skill-modes.js SKILL_SUB_MODES)
//   deferStart: the skill's start sound is only a fallback (skill-sfx.mjs, no ON_SKILL_START) and the skill has attack /
//   impact sounds of its own — the client plays that start sound only for a skill that ends without an attack.
//   cast: 1 (2026-11-28, dropCastCues) — a CastSkill without a mode: `cues` sound only its cast's strike, its other attacks
//   are the Default's.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const LOCAL_CHAR_MODES_FILE = 'tools/assets/local-char-modes.json';
/** Mixer groups of an attack / impact (the banks a skill ability without a mode may sound on its attacks). */
const ATTACK_GROUPS = new Set(['Battle_P_SAtk', 'Battle_P_NAtk']);
const IMPACT_GROUPS = new Set(['Battle_P_SImp', 'Battle_P_NImp']);

/** tools/assets/local-char-modes.json → { [charId]: { modes: string[], proj: string[][] } } ({} when absent). */
export function loadCharModes(root = process.cwd()) {
  const f = join(root, LOCAL_CHAR_MODES_FILE);
  if (!existsSync(f)) return {};
  try {
    const doc = JSON.parse(readFileSync(f, 'utf8'));
    delete doc.$comment;
    return doc;
  } catch { return {}; }
}

export { skillModeIndex } from '../../shared/skill-modes.js'; // the same rule as the effect layer (render/fxgame.js)
import { isOwnSubMode, skillModeIndex, SKILL_SUB_MODES, SKILL_CAST_KIDS, FORM_HELD_MODES } from '../../shared/skill-modes.js';

/** Sub-ability order: the plain key first, then deeper keys with numeric parts ascending (audio.mjs abilityOrder). */
const order = (a, b) => (a.split('.').length - b.split('.').length) || a.localeCompare(b, 'en', { numeric: true });

/** The first bank of a unit's table under `key` (exact, else its numbered sub-abilities), or null. */
function unitBank(banks, key) {
  if (!banks) return null;
  if (banks.get(key)?.length) return banks.get(key);
  const sub = [...banks.keys()].filter((k) => k.startsWith(key + '.')).sort(order);
  for (const k of sub) if (banks.get(k)?.length) return banks.get(k);
  return null;
}

const firstNonEmpty = (lists) => lists.find((p) => Array.isArray(p) && p.length) || null;

/**
 * (2026-10-10, docs/rules/audio.md 「START·ON·HIT」): the ON bank of an ability that also has a START bank —
 * the client emits START, ON (AbilityStandard.DoEmitAudioSignalForSpellOn) and HIT
 * (DoEmitAudioSignalForHit) each on its own and the middleware (TorappuAudioMiddleware.PlayEvent)
 * plays every bank of the name: both sound, whatever the ON bank's mixer group (耀骑士临光 S3 attack.3
 * p_atk_goldspear_s + p_imp_goldspear_s). Replaces the 2026-10-08 rule that played an impact-group ON bank as the impact.
 * @param {Map<string, string[]>|undefined} banks a unit's bank table
 * @param {string} ability e.g. 'attack.3' or 'attack'
 * @returns {string[]|null}
 */
export function onBeside(banks, ability) {
  if (!banks || !banks.get(`ON_ABILITY_START.${ability}`)?.length) return null;
  const on = banks.get(`ON_ABILITY_ON.${ability}`);
  return on?.length ? on : null;
}

/**
 * Attack / impact sound paths of mode `n` of an operator.
 * @param {{ unitBanks: Map<string, Map<string, string[]>>, bank: (name: string) => string[] }} audio indexed audio_data
 * @param {string} charId
 * @param {number} n mode index (≥ 1)
 * @param {string[]} [projKeys] the projectile keys the mode fires
 * @returns {{ attack?: string[], hit?: string[] }}
 */
export function modeSounds(audio, charId, n, projKeys = []) {
  const banks = audio.unitBanks.get(charId);
  const keys = Array.isArray(projKeys) ? projKeys : [];
  const attack = unitBank(banks, `ON_ABILITY_START.attack.${n}`) ?? unitBank(banks, `ON_ABILITY_ON.attack.${n}`)
    ?? firstNonEmpty(keys.map((k) => audio.bank(`battle.ON_PROJECTILE_BORN.${k}`)));
  const hit = unitBank(banks, `ON_ABILITY_HIT.attack.${n}`) ?? firstNonEmpty(keys.map((k) => audio.bank(`battle.ON_PROJECTILE_HIT.${k}`)));
  const on = onBeside(banks, `attack.${n}`); // 2026-10-10: START and ON both sound
  const out = {};
  if (attack) out.attack = attack;
  if (on) out.on = on;
  if (hit) out.hit = hit;
  return out;
}

/**
 * Attack / impact sound paths of a skill's own ability (a skill switching no mode), kept only on the attack / impact
 * mixer groups.
 * @param {{ bank: (name: string) => string[], groupOf: (p: string[]) => string|null }} audio
 * @param {string} skillId
 */
export function abilitySounds(audio, skillId) {
  const SUBS = ['', '.0', '.1', '.2', '.0.1', '.1.0'];
  const find = (events, groups) => {
    for (const ev of events) {
      for (const s of SUBS) {
        const p = audio.bank(`battle.${ev}.${skillId}${s}`);
        if (p && p.length && groups.has(audio.groupOf(p))) return p;
      }
    }
    return null;
  };
  const out = {};
  const attack = find(['ON_ABILITY_START', 'ON_ABILITY_ON'], ATTACK_GROUPS);
  const hit = find(['ON_ABILITY_HIT'], IMPACT_GROUPS);
  // 2026-10-10: a START swing's ON bank sounds too (onBeside), on an attack or an impact group
  const on = attack && find(['ON_ABILITY_START'], ATTACK_GROUPS) === attack ? find(['ON_ABILITY_ON'], new Set([...ATTACK_GROUPS, ...IMPACT_GROUPS])) : null;
  if (attack) out.attack = attack;
  if (on && on !== attack) out.on = on;
  if (hit) out.hit = hit;
  return out;
}

/**
 * sfx.units[charId].modes: per skill index, its attack / impact sounds (mode banks, else its own attack ability).
 * @param {object} audio indexed audio_data (audio.mjs indexAudio)
 * @param {string} charId
 * @param {{ index: number, skillId?: string }[]} skills the character's skills (research 07 operators[id].skills)
 * @param {{ modes?: string[], skillMode?: (number|null)[], proj?: string[][] }|undefined} info local-char-modes.json entry
 * @param {(paths: string[]) => any} soundLeaf plan.mjs leaf builder
 * @param {(skillId: string, entry: object) => boolean} startIsFallback the skill's start sound is not its own ON_SKILL_START and this mode's attack sounds it
 * @param {any} [ca] local-char-audio.json entry (soundSet)
 * @param {Record<string, { hit?: Record<string, string> }>|null} [cast] local-skill-cast.json skills: `hit` (abilityCues)
 */
export function skillModes(audio, charId, skills, info, soundLeaf, startIsFallback = () => false, ca = null, cast = null) {
  const out = {};
  for (const s of Array.isArray(skills) ? skills : []) {
    if (!s || !Number.isInteger(s.index)) continue;
    // 2026-11-03: a skill whose ability is a group of casts sounds that ability, never a mode its name matches (SKILL_CAST_KIDS)
    const kids = SKILL_CAST_KIDS[charId]?.[s.index] ?? null;
    const n = info && !kids ? skillModeIndex(info.modes, s.index, info.skillMode) : -1;
    const found = n > 0 ? modeSounds(audio, charId, n, info.proj?.[n]) : s.skillId ? abilitySounds(audio, s.skillId) : {};
    // 2026-10-10, docs/rules/audio.md 「공격 소리 신호」: the mode's attack signals as cues (soundSet) — a skill mode
    // whose signal has no bank and fires no sounding projectile attacks in silence (`cues: []`, the client's middleware has no
    // fallback; 안젤리나 S2 / S3, 사리아 S3 … used to sound the Default); a skill without a mode: its own ability's banks, every
    // sub-key (abilityCues — 혼 S1 skchr_horn_1.2.1, 데겐블레허 S3 .1.1 / .2 / .extra.0)
    const set = ca && n > 0 ? soundSet(audio, charId, ca, n, soundLeaf)
      : ca && s.skillId ? (kids ? castKidCues(audio, s.skillId, kids, soundLeaf) : { cues: abilityCues(audio, s.skillId, soundLeaf, cast?.[s.skillId]?.hit) }) : null;
    if (!found.attack && !found.hit && !(set && (n > 0 || set.cues.length))) continue;
    const e = {};
    if (set && (n > 0 || set.cues.length)) { e.cues = set.cues; if (set.sel) e.sel = set.sel; }
    // 2026-10-29: the modes the skill switches to on the way (SKILL_SUB_MODES), by the sim fx that marks the switch
    if (set && n > 0) {
      const sub = {};
      for (const [fx, name] of Object.entries(SKILL_SUB_MODES[charId] || {})) {
        if (!isOwnSubMode(info.modes, n, name)) continue;
        const ss = soundSet(audio, charId, ca, info.modes.indexOf(name), soundLeaf);
        sub[fx] = ss.sel ? { cues: ss.cues, sel: ss.sel } : { cues: ss.cues };
      }
      if (Object.keys(sub).length) e.sub = sub;
    }
    const mix = {}, grp = {};
    for (const r of ['attack', 'on', 'hit']) { // 2026-10-10: + on
      if (!found[r]) continue;
      e[r] = soundLeaf(found[r]);
      const m = typeof audio.mixOf === 'function' ? audio.mixOf(found[r]) : null;
      if (m) mix[r] = m;
      const g = typeof audio.groupOf === 'function' ? audio.groupOf(found[r]) : null;
      if (g) grp[r] = g;
    }
    if (Object.keys(mix).length) e.mix = mix;
    if (Object.keys(grp).length) e.grp = grp;
    // 2026-11-07, docs/rules/audio.md 「공식 소리 신호 잇기」: only when the mode's own attack sounds that file; a start bank the mode never sounds
    // (b_char_atkboost on a buff skill's ability: 能天使 S2, 霜叶 S2 …) is the ability's START as the skill casts, attacks or none
    if (s.skillId && startIsFallback(s.skillId, e)) e.deferStart = true;
    // local patch (maintainer report 2026-10-08): a mode ability with its own attack bank and no impact bank (缄默德克萨斯 S2
    // attack.2: ON_ABILITY_ON only) — the Default ability's HIT bank does not fire while the mode runs: no impact sound
    if (n > 0 && found.attack && !found.hit) e.noHit = true;
    out[String(s.index)] = e;
  }
  return Object.keys(out).length ? out : null;
}

/** Whether a skill mode's entry names the sound file of bank path `path` (its roles, cues and weighted choices; leaves or urls). */
export function modeNamesFile(e, path) {
  const stem = String(path).split('/').pop().replace(/\.\w+$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`/${stem}(?:\\.|")`).test(JSON.stringify(e));
}

/** A unit bank of an attack ability: `ON_ABILITY_START|ON|HIT.attack|combat[.<n>…]`. */
const ATTACK_BANK = /^ON_ABILITY_(?:START|ON|HIT)\.(?:attack|combat)(?:\.(\d+))?(?:\.|$)/;
/** A skill's mode name (`S<k>…`, `Sk<k>…`); talent modes (靛 Default_T1) are normal attacks. */
const SKILL_MODE = /^Sk?\d/i;

/**
 * Normal attacks sound from the Default mode only (maintainer report 2026-10-07: 银灰's S3 p_atk_silver_n on every attack):
 * a unit bank table without the attack banks of its skill modes (`ON_ABILITY_*.attack|combat.<n>…`, modes[n] a skill's
 * mode). `.attack.0…` (Default with `_includeIndexZero`) and talent modes stay. Unchanged without mode info. A Default
 * mode with no attack bank and no projectile bank sounds nothing — 玛恩纳 / 蜜蜡 / 薄绿 / 卡涅利安 / sbell2 (2026-10-10:
 * the client builds the signal id from the mode index, UnitMode.GenerateSignalId, and the middleware
 * has no fallback — their old pick, a skill mode's `_n` file, is gone).
 * @param {Map<string, string[]>|undefined} banks audio.unitBanks.get(charId)
 * @param {{ modes?: string[] }|undefined} info local-char-modes.json entry
 */
export function defaultModeBanks(banks, info) {
  if (!banks || !Array.isArray(info?.modes) || info.modes.length < 2) return banks;
  return new Map([...banks].filter(([k]) => {
    const m = ATTACK_BANK.exec(k);
    return !m || m[1] == null || !SKILL_MODE.test(info.modes[+m[1]] || '');
  }));
}

/**
 * sfx.units[id].grp: the mixer group of each role's bank ({ attack, hit, die, born } of pickUnitSfx, and
 * `skills: { [index]: group }` for the skill start sounds), or null.
 * @param {{ groupOf: (p: string[]) => string|null }} audio
 * @param {Record<string, string[]>} roles pickUnitSfx result
 * @param {Record<string, string[]>} [skillPaths] skill index → start sound paths
 */
export function unitGroups(audio, roles, skillPaths = {}) {
  if (typeof audio.groupOf !== 'function') return null;
  const out = {};
  for (const r of ['attack', 'on', 'hit', 'die', 'born']) { const g = roles?.[r] ? audio.groupOf(roles[r]) : null; if (g) out[r] = g; } // 2026-10-10: + on
  const sk = {};
  for (const [i, p] of Object.entries(skillPaths || {})) { const g = audio.groupOf(p); if (g) sk[i] = g; }
  if (Object.keys(sk).length) out.skills = sk;
  return Object.keys(out).length ? out : null;
}

/** Events of a skill's looping bank (the loop runs while the skill does). */
const LOOP_EVENTS = 'ON_SKILL_START|ON_ABILITY_START|ON_ABILITY_ON|ON_ABILITY_END|ON_BUFF_START|ON_CUSTOM_TRIGGER'; // ON_ABILITY_END: 烛煌 S3's field after its cast

/**
 * sfx.units[charId].loops: per skill index, the official looping bank the skill keeps playing while it runs (丰川祥子 S3's
 * music `ON_BUFF_START.oblvns_s_3[loop]`, the fields `ON_ABILITY_START.skchr_lisa_3` / `ON_SKILL_START.skchr_cello_3` …):
 * { url, grp?, vol?, start? } — `start` = it is also the skill's start sound (the client then plays it only as the loop).
 * @param {{ loopBanks?: { name: string, paths: string[] }[], groupOf?: Function, mixOf?: Function }} audio
 * @param {string} charId
 * @param {{ index: number, skillId?: string }[]} skills
 * @param {(paths: string[]) => any} soundLeaf
 * @param {Record<string, string[]>} [startPaths] skill index → its start sound paths (plan.mjs skillPaths)
 */
export function skillLoops(audio, charId, skills, soundLeaf, startPaths = {}) {
  const banks = Array.isArray(audio.loopBanks) ? audio.loopBanks : [];
  if (!banks.length) return null;
  const short = String(charId).replace(/^char_\d+_/, '');
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const out = {};
  for (const s of Array.isArray(skills) ? skills : []) {
    if (!s || !Number.isInteger(s.index)) continue;
    const res = [];
    if (s.skillId) res.push(new RegExp(`^battle\\.(${LOOP_EVENTS})\\.${esc(s.skillId)}(_loop|\\.\\d+)?(\\[.*\\])?$`));
    res.push(new RegExp(`^battle\\.ON_BUFF_START\\.${esc(short)}_s_${s.index + 1}(\\[.*\\])?$`));
    const b = banks.find((x) => res.some((re) => re.test(x.name)));
    if (!b) continue;
    const e = { url: soundLeaf(b.paths) };
    const g = typeof audio.groupOf === 'function' ? audio.groupOf(b.paths) : null;
    if (g) e.grp = g;
    const m = typeof audio.mixOf === 'function' ? audio.mixOf(b.paths) : null;
    if (m && Number.isFinite(m.vol)) e.vol = m.vol;
    if (startPaths[String(s.index)] === b.paths) e.start = true;
    out[String(s.index)] = e;
  }
  return Object.keys(out).length ? out : null;
}

/** Mixer groups of a skill's own one-shot (not an attack / impact): its start-like sounds. */
const EXTRA_GROUPS = new Set(['Battle_Skill_Important', 'Battle_UI_Boost', 'Battle_P_Field']);
/** The shared start cues (b_char_atkboost / tactboost …): every skill's generic sound, never a skill's own extra (a CastSkill's
 * ability START with one still sounds — castCues). */
const GENERIC_CUE = /^battle\/b_char\//;
/** Two banks that play the same files (a skill start sound and its ability START on b_char_defboost). */
const sameSound = (a, b) => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]));

/**
 * local patch (maintainer report 2026-10-08: 耀骑士临光 S3, 塑心 S3 「스킬 음악이 안 나온다」) sfx.units[charId].extras: per skill
 * index, the official one-shot banks the skill plays as it starts besides its start sound (`skills[i]`) and its loop
 * (`loops[i]`), which plan.mjs never picked:
 *   - its own ability's start `ON_ABILITY_START.<skillId>` on a skill mixer group when the skill also has its own
 *     ON_SKILL_START (耀骑士临光 S3: ON_SKILL_START b_char_atkboost + ON_ABILITY_START p_skill_goldspearboost1, 5.8 s;
 *     塑心 S3 p_skill_shphrtcltrill) — the client fires the skill's ability as the skill starts [추정: same moment];
 *   - a bank a control bank cuts at the skill's end (`ON_SKILL_FINISH|ON_ABILITY_END.<skillId>` ctrlStop): 塑心 S3's
 *     melody `ON_BUFF_START.cello_s_3[audio]` (p_skill_shphrtcltrillmelody 20.4 s, cut 0.2 s), 莫斯提马 S2's layer.
 * [{ url, grp?, vol?, stop? }] — `stop` = the fade (s) the client cuts it with when the skill ends.
 * @param {{ bank: (n: string) => string[], groupOf?: Function, mixOf?: Function, isLoop?: Function, ctrlStops?: { name: string, by: string, fade: number }[] }} audio
 * @param {string} charId
 * @param {{ index: number, skillId?: string }[]} skills
 * @param {(paths: string[]) => any} soundLeaf
 * @param {Record<string, string[]>} [startPaths] skill index → its start sound paths (plan.mjs skillPaths)
 */
export function skillExtras(audio, charId, skills, soundLeaf, startPaths = {}) {
  const groupOf = (p) => (typeof audio.groupOf === 'function' ? audio.groupOf(p) : null);
  const isLoop = (n) => (typeof audio.isLoop === 'function' ? audio.isLoop(n) : false);
  const out = {};
  for (const s of Array.isArray(skills) ? skills : []) {
    if (!s || !Number.isInteger(s.index) || !s.skillId) continue;
    const start = startPaths[String(s.index)];
    const found = new Map(); // bank name → { paths, stop? }
    const own = `battle.ON_ABILITY_START.${s.skillId}`;
    const op = audio.bank(own);
    if (op?.length && op !== start && EXTRA_GROUPS.has(groupOf(op)) && !GENERIC_CUE.test(op[0]) && !isLoop(own)) found.set(own, { paths: op });
    const ends = new Set([`battle.ON_SKILL_FINISH.${s.skillId}`, `battle.ON_ABILITY_END.${s.skillId}`]);
    for (const c of Array.isArray(audio.ctrlStops) ? audio.ctrlStops : []) {
      if (!ends.has(c.by) || isLoop(c.name)) continue;
      const p = audio.bank(c.name);
      if (!p?.length || p === start || GENERIC_CUE.test(p[0])) continue;
      found.set(c.name, { paths: p, stop: Math.max(0, Number(c.fade) || 0) });
    }
    const list = [];
    for (const { paths, stop } of found.values()) {
      const e = { url: soundLeaf(paths) };
      const g = groupOf(paths);
      if (g) e.grp = g;
      const m = typeof audio.mixOf === 'function' ? audio.mixOf(paths) : null;
      if (m && Number.isFinite(m.vol)) e.vol = m.vol;
      if (stop != null) e.stop = stop;
      list.push(e);
    }
    if (list.length) out[String(s.index)] = list;
  }
  return Object.keys(out).length ? out : null;
}

export const LOCAL_SKILL_CAST_FILE = 'tools/assets/local-skill-cast.json';

/** tools/assets/local-skill-cast.json `skills` (tools/local-extract/skill_cast.py), {} without the file. */
export function loadSkillCast(root = process.cwd()) {
  const p = join(root, LOCAL_SKILL_CAST_FILE);
  if (!existsSync(p)) return {};
  try { return JSON.parse(readFileSync(p, 'utf8')).skills || {}; } catch { return {}; }
}

/** The game data files whose skill records carry `cast` (tools/build-data.mjs): every season's backups and chess. */
const SKILL_DATA_FILES = Object.freeze(['data/backups.json', 'data/chess.json']);
const SIM_TICK = 1 / 30;   // server/sim/constants.js TICK

/**
 * 2026-11-12, docs/rules/audio.md 「스킬 효과음」: skill id → the begin clip a 'state' cast plays before the skill starts, in
 * game seconds as the sim waits it (server/sim/skills.js beginTime: whole ticks, at least one) — from the skill records of
 * data/ (`cast.begin`). The client casts the skill ability once that clip has played (BasicSkill.OnBeforeSkillStart →
 * PlayBeginAnimation → DoStartSkill), so its ON_ABILITY_START sounds that long after the 'skill' event.
 * @returns {Record<string, number>}
 */
export function loadSkillBegin(root = process.cwd()) {
  const files = [...SKILL_DATA_FILES];
  const seasons = join(root, 'data', 'seasons');
  if (existsSync(seasons)) for (const s of readdirSync(seasons)) for (const f of ['backups.json', 'chess.json']) files.push(join('data', 'seasons', s, f));
  const out = {};
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { for (const x of o) walk(x); return; }
    const c = o.cast;
    const id = o.skillId ?? o.prefabId;
    if (c && typeof c === 'object' && c.mode === 'state' && c.begin > 0 && typeof id === 'string') out[id] = Math.round(Math.max(1, Math.round(c.begin / SIM_TICK)) * SIM_TICK * 1000) / 1000;
    for (const v of Object.values(o)) walk(v);
  };
  for (const f of files) {
    const p = join(root, f);
    if (!existsSync(p)) continue;
    try { walk(JSON.parse(readFileSync(p, 'utf8'))); } catch { /* a broken data file leaves its skills out */ }
  }
  return out;
}

/**
 * sfx.units[id].begin — skill index → its begin lead (loadSkillBegin), for the skills whose skill-ability START the
 * manifest sounds at the skill's start (`extras`, castCues 's'); null when none.
 * @param {{ index: number, skillId?: string }[]} skills
 * @param {Record<string, number>} begin loadSkillBegin
 * @param {(index: number) => boolean} used
 */
export function skillBeginLeads(skills, begin, used) {
  const out = {};
  for (const s of Array.isArray(skills) ? skills : []) {
    const v = s?.skillId ? begin?.[s.skillId] : null;
    if (Number.isInteger(s?.index) && v > 0 && used(s.index)) out[String(s.index)] = v;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * 2026-10-29, docs/rules/audio.md 「스킬 시전 능력 소리」: sfx.units[charId].castCues — per skill index, the sound signals of a
 * CastSkill's own ability (`battle.ON_ABILITY_START|ON|HIT.<skillId>[.<k>]`) that nothing else plays: the client casts that
 * ability as the skill starts (CastSkill.DoCast) and emits START as it starts, ON at its OnAttack frame (wait off: at once),
 * HIT on its targets (AbilityStandard), whatever the bank's mixer group. `.<k>` is the k-th child of a group ability
 * (local-skill-cast.json `subs`); a sequence group casts a child as the one before it finishes, so a child after the
 * animated one starts as the cast ends. Cue `at`: 's' the cast's start, 'a' its strike, 'e' its end — the sim's 'skill'
 * event carries the strike / end (server/sim/skills.js _evOn). Left out: the banks the start sound, skillExtras, skillLoops,
 * a kit key (kit-sfx.mjs KIT_HIT_BANKS: the kit's own moment) and the skill-damage cues (skillHitCues: impact groups) already
 * sound — but the HIT of a cast whose trigger picks allies (local-skill-cast.json `trig.side` 1, SideType ALLY: 冻河 S1's
 * mark, 褐果 S1's heal) lands on an ally and deals no damage, so it sounds at the strike here. 2026-11-28: a skill without a
 * mode kept its ability's START / ON out as the attack cues of its mode entry (abilityCues), and a CastSkill's ability is no
 * attack — the cast ends before any attack of the skill (冻河 S1 / S2, 温蒂 S3, W S1 sounded only their start).
 * @param {ReturnType<import('./audio.mjs').indexAudio>} audio
 * @param {{ index: number, skillId?: string }[]} skills
 * @param {Record<string, any>} cast local-skill-cast.json `skills`
 * @param {(paths: string[]) => any} soundLeaf
 * @param {Record<string, string[]>} [startPaths] skill index → its start sound paths (plan.mjs skillPaths)
 * @param {Set<string>} [kitBanks] the bank names a kit key sounds (kit-sfx.mjs KIT_HIT_BANKS values)
 */
export function castCues(audio, skills, cast, soundLeaf, startPaths = {}, kitBanks = new Set()) {
  const groupOf = (p) => (typeof audio.groupOf === 'function' ? audio.groupOf(p) : null);
  const isLoop = (n) => (typeof audio.isLoop === 'function' ? audio.isLoop(n) : false);
  const names = (ev, sid) => [`battle.${ev}.${sid}`, ...(typeof audio.namesWithPrefix === 'function' ? audio.namesWithPrefix(`battle.${ev}.${sid}.`) : [])];
  const out = {};
  for (const s of Array.isArray(skills) ? skills : []) {
    const c = s?.skillId ? cast?.[s.skillId] : null;
    if (!c || c.cls !== 'cast' || !Number.isInteger(s.index)) continue;
    const start = startPaths[String(s.index)];
    const allyHit = c.trig?.side === 1;
    const list = [];
    for (const [ev, role] of [['ON_ABILITY_START', 's'], ['ON_ABILITY_ON', 'a'], ['ON_ABILITY_HIT', 'd']]) {
      for (const name of names(ev, s.skillId)) {
        const sub = name.slice(`battle.${ev}.${s.skillId}`.length);
        if (sub && !/^\.\d+$/.test(sub)) continue; // `.extra.0` …: another ability's
        const p = audio.bank(name);
        // a shared start cue (b_char_…) is the ability's own signal too (나이팅게일 S3: START b_char_defboost after the field
        // loop) — only the start sound's own file is left out, so one moment never plays the same file twice
        if (!p?.length || sameSound(p, start) || isLoop(name) || kitBanks.has(name)) continue;
        const g = groupOf(p);
        // 2026-12-02: a ranged ability's HIT sounds as it shoots (hitAt — the cast's strike), not with the skill's damage
        const w = role === 'd' ? hitAt(c.hit?.[sub], name, role) : null;
        if (role === 'd' && !w) continue;
        const shot = !!w?.h;
        if (role === 'd' && IMPACT_GROUPS.has(g) && !allyHit && !shot) continue; // skillHitCues
        if (!sub && role === 's' && EXTRA_GROUPS.has(g) && !GENERIC_CUE.test(p[0])) continue; // skillExtras
        let at;
        const r = shot ? 'a' : role;
        if (!sub) at = r === 's' || !c.ability ? 's' : 'a';
        else {
          const k = Number(sub.slice(1));
          const kid = Array.isArray(c.subs) ? c.subs[k - 1] : null;
          if (!kid) continue;
          // after a clip-less attack child (it waits for an OnAttack event — 歌蕾蒂娅 S3's FinalAttack): no known moment, the
          // kit's fx sounds it (kit-sfx.mjs)
          if (c.group === 'seq' && c.subs.slice(0, k - 1).some((x) => !x.anim && x.wait)) continue;
          const late = c.group === 'seq' && c.subs.slice(0, k - 1).some((x) => x.anim);
          at = late ? 'e' : r === 's' || !(kid.anim || kid.wait) ? 's' : 'a';
        }
        const cue = bankCue(audio, name, at, soundLeaf);
        if (cue) list.push(cue);
      }
    }
    if (list.length) out[String(s.index)] = list;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * 2026-11-28, docs/rules/audio.md 「스킬 시전 능력 소리」: the attack cues of a CastSkill without a mode (`modes[i].cues`, its own
 * ability's banks — abilityCues) lose what its cast sounds once: its castCues and its start sound when that is the ability's
 * START (plan.mjs: then never held, deferStart). A kit that strikes the cast as an attack of the skill (鸿雪 S2, 塔露拉 S1) sounded
 * those banks on that attack; with the cast's cues they would sound twice. `cues: []` then: that attack sounds none (its damage
 * still sounds the skill's HIT, kd). In place; returns `modes`.
 * 2026-11-28: such a skill switches no mode, so the attacks it runs are its mode's — the Default's (`Character.get_attack` = the
 * current mode's `_attack`; the cast is no attack): the entry is marked `cast: 1` and its cues sound only the attack the sim
 * names the cast's strike ('swing' 10th field 1 — a kit that strikes the cast as an attack of the skill), its other attacks the
 * Default's cues (audioOfficial.js cueSetOf). Its role sounds (attack / on / hit, mix, grp) go: the role path then sounds the
 * Default's, and the cast's own banks are castCues. Its `cues` is always a list (`[]`: the cast's strike sounds no attack cue).
 * @param {Record<string, any>|null} modes sfx.units[id].modes (skillModes)
 * @param {Record<string, any[]>|null} cast sfx.units[id].castCues (castCues)
 * @param {Record<string, any>} starts skill index → the start sound's leaf, for the skills whose start is the ability's START
 * @param {(index: number) => boolean} owned the skill is a CastSkill without a mode (local-skill-cast.json cls 'cast', skillModeIndex 0)
 */
export function dropCastCues(modes, cast, starts, owned) {
  for (const [i, m] of Object.entries(modes || {})) {
    if (!m || typeof m !== 'object' || !owned(Number(i))) continue;
    const drop = new Set([...(cast?.[i] ?? []).map((c) => JSON.stringify(c.u)), ...(starts[i] != null ? [JSON.stringify(starts[i])] : [])]);
    m.cues = (Array.isArray(m.cues) ? m.cues : []).filter((c) => !drop.has(JSON.stringify(c?.u)));
    for (const k of ['attack', 'on', 'hit', 'mix', 'grp', 'noHit']) delete m[k];
    m.cast = 1;
  }
  return modes;
}

/** The mixer groups outside the BattleGameSound bus a snapshot filters (MainMixer: Independent / _2 under ~FX_VolumeControl). */
const OUTSIDE_GROUPS = new Set(['Independent', 'Independent_2']);
// a plan.mjs template leaf ({ alts: [{ rel }] }, resolved by fetch-assets to `/assets/<rel>` of the alternative it keeps) or
// an already resolved url / list of urls
const leafUrls = (l) => (typeof l === 'string' ? [l] : Array.isArray(l) ? l.flatMap(leafUrls)
  : Array.isArray(l?.alts) ? l.alts.map((a) => (typeof a?.rel === 'string' ? `/assets/${a.rel}` : null)).filter(Boolean) : []);

/** VOICE_DIRS key (tools/assets/audio.mjs) → the dub id of audio_data soundFxVoiceLang. */
const DUB_IDS = Object.freeze({ cn: 'CN_MANDARIN', jp: 'JP', en: 'EN', kr: 'KR' });
const dubBanks = new WeakMap(); // a dub entry → its bank name (snapshotSfx: the dub's own snapshot hook)

/**
 * docs/rules/audio.md 「더빙 효과음」: sfx.units[charId].dub = { [lang]: { born?: e, skills?: { [index]: e } } },
 * e = { url, grp? } — the bank the client plays in place of the character's deploy (ON_UNIT_BORN) / skill start
 * (ON_SKILL_START) sound when its voice is in that dub (audio_data soundFxVoiceLang; the client's
 * BattleController.PlayAudioAtPos → VoiceLangManager.TryHookAudioByFxLang replaces the signal, one bank plays). 浊心斯卡蒂:
 * the tide / deploy sound with her 作战中 / 部署 line mixed in (Voice_KR/char_1012_skadi2/FX_025_3 …), Independent group.
 * @param {{ dubsOf?: (bank: string, charId: string) => Record<string, string>|null, bank: (n: string) => string[],
 *   groupOf?: (paths: string[]) => string|null }} audio audio.mjs indexAudio
 * @param {string} charId
 * @param {{ index: number, skillId?: string }[]} skills
 * @param {string[]} langs the planned dubs (VOICE_DIRS keys)
 * @param {(paths: string[], lang: string) => any} dubLeaf plan.mjs: the dub's files under audio/voice/<lang>/
 */
export function dubbedSfx(audio, charId, skills, langs, dubLeaf) {
  if (typeof audio?.dubsOf !== 'function') return null;
  const entry = (base, lang) => {
    const name = audio.dubsOf(base, charId)?.[DUB_IDS[lang]];
    const paths = typeof name === 'string' ? audio.bank(name) : [];
    const url = paths.length ? dubLeaf(paths, lang) : null;
    if (!url) return null;
    const e = { url };
    const g = typeof audio.groupOf === 'function' ? audio.groupOf(paths) : null;
    if (g) e.grp = g;
    dubBanks.set(e, name);
    return e;
  };
  const out = {};
  for (const lang of [...new Set(langs || [])]) {
    const d = {};
    const born = entry(`battle.ON_UNIT_BORN.${charId}`, lang);
    if (born) d.born = born;
    const sk = {};
    for (const s of Array.isArray(skills) ? skills : []) {
      if (!s?.skillId || !Number.isInteger(s.index)) continue;
      const e = entry(`battle.ON_SKILL_START.${s.skillId}`, lang);
      if (e) sk[String(s.index)] = e;
    }
    if (Object.keys(sk).length) d.skills = sk;
    if (Object.keys(d).length) out[lang] = d;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * local patch (maintainer report follow-up, 归溟幽灵鲨's switch to her 替身): sfx.snap = { hook, outside } —
 *   hook: url → { snap, dur, delay? } for the files of the banks that turn a mixer snapshot on while they play
 *     (audio_data snapshotBanks, audio.mjs indexAudio `snapshots`; only files the manifest plays: built `sfx`);
 *   outside: the urls whose bank sits on a group outside the filtered bus (Independent: the hooks themselves, 浊心斯卡蒂's
 *     deploy / skill starts and their dubs (dubbedSfx), the 替身's held sharpstandspell) — public/js/audioOfficial.js routes them around the snapshot.
 * @param {{ snapshots?: Array<{ hook: string, snap: string, delay: number, dur: number }>, bank: (n: string) => string[] }} audio
 * @param {(paths: string[]) => any} soundLeaf plan.mjs leaf builder
 * @param {{ units?: Record<string, any>, kit?: Record<string, any>, kitGrp?: Record<string, string> }} sfx the built sfx tree
 * @returns {{ hook: Record<string, { snap: string, dur: number, delay?: number }>, outside: string[] }|null}
 */
export function snapshotSfx(audio, soundLeaf, sfx) {
  const outside = new Set();
  const add = (g, l) => { if (OUTSIDE_GROUPS.has(g)) for (const u of leafUrls(l)) outside.add(u); };
  for (const u of Object.values(sfx?.units || {})) {
    const g = u?.grp || {};
    for (const r of ['attack', 'on', 'hit', 'die', 'born']) add(g[r], u[r]);
    for (const [i, gi] of Object.entries(g.skills || {})) add(gi, u.skills ? u.skills[i] : u.skill);
    for (const m of Object.values(u?.modes || {})) for (const r of ['attack', 'on', 'hit']) add(m?.grp?.[r], m?.[r]);
    for (const l of Object.values(u?.loops || {})) add(l?.grp, l?.url);
    for (const list of Object.values(u?.extras || {})) for (const e of list || []) add(e?.grp, e?.url);
    for (const e of Object.values(u?.ends || {})) add(e?.grp, e?.url);
    for (const d of Object.values(u?.dub || {})) for (const e of [d?.born, ...Object.values(d?.skills || {})]) if (e) add(e.grp, e.url);
  }
  for (const [k, g] of Object.entries(sfx?.kitGrp || {})) { add(g, sfx?.kit?.[k]); for (const x of sfx?.kitOr?.[k] || []) add(g, x?.u); }
  const known = new Set();
  const walk = (o) => { if (typeof o === 'string' || o?.alts) for (const u of leafUrls(o)) known.add(u); else if (o && typeof o === 'object') for (const v of Object.values(o)) walk(v); };
  walk(sfx);
  const hook = {};
  for (const s of Array.isArray(audio?.snapshots) ? audio.snapshots : []) {
    const paths = audio.bank(s.hook);
    if (!paths?.length) continue;
    for (const url of leafUrls(soundLeaf(paths))) {
      if (!known.has(url) || hook[url]) continue;
      hook[url] = { snap: s.snap, dur: s.dur, ...(s.delay > 0 ? { delay: s.delay } : {}) };
    }
  }
  // a dub's copy of a hook bank (`…@KR`) turns the same snapshot on (snapshotBanks lists every dub)
  for (const u of Object.values(sfx?.units || {})) {
    for (const d of Object.values(u?.dub || {})) {
      for (const e of [d?.born, ...Object.values(d?.skills || {})]) {
        const s = e && typeof audio?.snapshotOf === 'function' ? audio.snapshotOf(dubBanks.get(e)) : null;
        if (s) for (const url of leafUrls(e.url)) if (!hook[url]) hook[url] = { snap: s.snap, dur: s.dur, ...(s.delay > 0 ? { delay: s.delay } : {}) };
      }
    }
  }
  if (!Object.keys(hook).length) return null;
  return { hook, outside: [...outside].sort() };
}

/**
 * (2026-10-10, docs/rules/audio.md 「스킬 종료음」) sfx.units[charId].ends: per skill index, the bank the client
 * plays as the skill ends — `battle.ON_SKILL_FINISH.<skillId>` (the client's BasicSkill.OnSkillEnd →
 * BattleController.PlayAudioAtPos('ON_SKILL_FINISH', _GenerateSignalId = the skillId unless the skill data names its own
 * signal id) at the owner; also OnOwnerFinish / _OnReceiveAttackFinishEvent / ToggleSkill.DoCast) and the skill ability's
 * own `battle.ON_ABILITY_END.<skillId>` (AbilityStandard.OnCastEnd) unless that is a looping bank (烛煌 S3's
 * field: skillLoops). { url, grp?, vol? }. 银灰 S2 b_char_tactboost, 玛恩纳 S2 / 荒芜拉普兰德 S1 b_char_boostclose, …
 * 2026-10-29, official client: without such a bank, the START bank of the mode the skill's buff switches to as it ends
 * (local-char-modes.json `skillEnd`, char_modes.py skill_end_modes) — that mode's attack runs its closing clip at once:
 * 蒂比 S2 S2_Landing `attack.6` p_skill_pmtjtckdw, 蕾缪安 S3 S3_End `attack.4` (the bombardment's call).
 * @param {{ bank: (n: string) => string[], groupOf?: Function, mixOf?: Function, isLoop?: Function }} audio
 * @param {{ index: number, skillId?: string }[]} skills
 * @param {(paths: string[]) => any} soundLeaf
 * @param {string} [charId]
 * @param {{ skillEnd?: (number|null)[] }} [info] local-char-modes.json entry
 * @param {{ sig?: number[][] }} [ca] local-char-audio.json entry
 */
export function skillEnds(audio, skills, soundLeaf, charId = null, info = null, ca = null) {
  const isLoop = (n) => (typeof audio.isLoop === 'function' ? audio.isLoop(n) : false);
  const out = {};
  for (const s of Array.isArray(skills) ? skills : []) {
    if (!s || !Number.isInteger(s.index) || !s.skillId) continue;
    const n = info?.skillEnd?.[s.index];
    const endMode = charId && Number.isInteger(n) && n > 0 ? `battle.ON_ABILITY_START.${charId}.${signalBase('attack', n, ca?.sig)}` : null;
    const name = [`battle.ON_SKILL_FINISH.${s.skillId}`, `battle.ON_ABILITY_END.${s.skillId}`, endMode].find((x) => x && audio.bank(x)?.length && !isLoop(x));
    if (!name) continue;
    const paths = audio.bank(name);
    const e = { url: soundLeaf(paths) };
    const g = typeof audio.groupOf === 'function' ? audio.groupOf(paths) : null;
    if (g) e.grp = g;
    const m = typeof audio.mixOf === 'function' ? audio.mixOf(paths) : null;
    if (m && Number.isFinite(m.vol)) e.vol = m.vol;
    if (name === endMode) e.mode = 1; // an ability of the end mode: a unit knocked out / withdrawn casts none (audio.js)
    out[String(s.index)] = e;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * (2026-10-10, docs/rules/audio.md 「효과음 재생: 피치·동시 재생 상한」) sfx.bank: url → [minPitch, maxPitch,
 * maxSoundAllowed, popOldest] of the bank each played sound file comes from (audio.mjs bankPlay; the client's
 * SoundFXBank.Play, SoundFXBank.SoundFX._SetAudioChannel). Every sfx leaf of the built tree
 * whose paths `leafPaths` knows (plan.mjs soundLeaf) — the bank's own list, else the bank that sounds its first path.
 * A file two banks share keeps the first bank's values there; 2026-11-28: every other place that plays it from a bank with
 * other values carries its own (sitePlays) — the client caps and pitches by bank, not by file. And every cue carries its
 * bank (cueBanks: `b`), the SfxLimiter list audio.js _playCue holds it to.
 * @param {{ playOf?: (paths: string[]) => [number, number, number, number]|null, nameOf?: (paths: string[]) => string|null }} audio
 * @param {WeakMap<object, string[]>} leafPaths leaf → the path list it was built from
 * @param {object} sfx the built sfx tree (template.audio.sfx); sitePlays and cueBanks write into it
 * @returns {Record<string, [number, number, number, number]>|null}
 */
export function bankPlayTable(audio, leafPaths, sfx) {
  if (typeof audio.playOf !== 'function') return null;
  const out = {};
  /** @type {{ leaf: object, v: number[], path: string[], parent: any, key: string }[]} */
  const sites = [];
  const walk = (o, path, parent, key) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o.alts)) {
      const v = audio.playOf(leafPaths.get(o));
      if (v) {
        for (const u of leafUrls(o)) if (!out[u]) out[u] = v;
        sites.push({ leaf: o, v, path, parent, key });
      }
      return;
    }
    for (const [k, x] of Object.entries(o)) walk(x, [...path, k], o, k);
  };
  walk(sfx, [], null, '');
  // a deploy / death sound is known by its url only (audio.js battleSitePlay): two battle sounds of one file must agree
  const battleUrl = new Map();
  for (const { leaf, v, path } of sites) {
    if (path[0] !== 'battle') continue;
    for (const u of leafUrls(leaf)) {
      if (battleUrl.has(u) && !samePlay(battleUrl.get(u), v)) throw new Error(`bankPlayTable: two battle sounds play ${u} with different bank values — public/js/audio.js battleSitePlay finds a battle sound's values by its url`);
      battleUrl.set(u, v);
    }
  }
  sitePlays(sfx, sites.filter((s) => leafUrls(s.leaf).some((u) => !samePlay(out[u], s.v))));
  cueBanks(audio, leafPaths, sfx);
  return Object.keys(out).length ? Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : null;
}

/**
 * 2026-11-28, docs/rules/audio.md 「효과음 재생: 피치·동시 재생 상한」: the client caps a bank's sounds in the bank
 * (SoundFXBank.Play), so a cue (an object of `sfx.units[id]` with a leaf at `u`: cues, kd, sk, em, spine, castCues, sub, and the
 * weighted files `or` in them) carries the bank its leaf came from (audio.mjs nameOf) as `b`, the bank's place in the sorted
 * list of the cues' bank names — only an identity: the names stay out of the manifest (2,000 of them, 115 KB), audio.js
 * _playCue needs none. It holds the cue to that bank's list (`bank:<b>`), across models too (the bank is one object: an
 * enemy and its `_2` variant share their projectile's): 텍사스's normal impact (its attack's HIT bank) and its skill impact
 * (the sword rain projectile's HIT bank) play the same file under two caps. A skill start's weighted files (`skillOr`) are
 * read by the unit's skill sound, one bank per skill already. A leaf of no known bank (a path-only spec) carries none.
 * 2026-11-28: the sounds outside the cues are numbered in the same list, so one bank is one list wherever it plays — a unit's
 * named sound (`attack` … `skills[i]`, `modes[i].attack|hit|on`, as sitePlays places its `pl`) at the same path of
 * `sfx.units[id].bk` (a shared skill start such as `battle.ON_SKILL_START.skcom_quickattack[3]` is one list for every model
 * that casts it; 텍사스's `hit` and its 'd' cue are one bank and one list), an extra one-shot (`extras[i][k]`, not a held one —
 * startSkillLoop has no cap) and an end sound (`ends[i]`) as their own `b`. A dub's file is another bank (the client hooks it
 * in), so it carries none.
 * @param {{ nameOf?: (paths: string[]) => string|null }} audio @param {WeakMap<object, string[]>} leafPaths
 * @param {{ units?: Record<string, Record<string, unknown>> }} sfx the built sfx tree (its units)
 */
function cueBanks(audio, leafPaths, sfx) {
  if (typeof audio.nameOf !== 'function' || !sfx?.units) return;
  /** @type {{ o: Record<string, unknown>, name: string, key?: string[] }[]} */ // o: the object that carries `b` (a cue, an extra / end entry) or `bk` (a unit)
  const found = [];
  const isLeaf = (l) => !!l && typeof l === 'object' && Array.isArray(l.alts);
  const nameAt = (l) => (isLeaf(l) ? audio.nameOf(leafPaths.get(l)) : null);
  const walk = (o, key) => {
    if (!o || typeof o !== 'object' || key === 'skillOr' || key === 'pl') return;
    if (!Array.isArray(o) && isLeaf(o.u)) {
      const name = nameAt(o.u);
      if (name) found.push({ o, name });
    }
    for (const [k, x] of Object.entries(o)) if (k !== 'u') walk(x, k);
  };
  for (const u of Object.values(sfx.units)) {
    walk(u, '');
    if (!u || typeof u !== 'object') continue;
    const named = (/** @type {unknown} */ l, /** @type {string[]} */ key) => { const name = nameAt(l); if (name) found.push({ o: u, name, key }); };
    for (const r of ['attack', 'hit', 'die', 'born', 'on', 'skill']) named(u[r], [r]);
    for (const [i, l] of Object.entries(u.skills ?? {})) named(l, ['skills', i]);
    for (const [i, m] of Object.entries(u.modes ?? {})) for (const r of ['attack', 'hit', 'on']) named(m?.[r], ['modes', i, r]);
    const own = (/** @type {{ url?: unknown, stop?: unknown } | null | undefined} */ x) => { const name = x && !Number.isFinite(x.stop) ? nameAt(x.url) : null; if (name) found.push({ o: x, name }); };
    for (const l of Object.values(u.extras ?? {})) if (Array.isArray(l)) l.forEach(own);
    for (const x of Object.values(u.ends ?? {})) own(x);
  }
  if (!found.length) return;
  const names = [...new Set(found.map((f) => f.name))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const at = new Map(names.map((n, i) => [n, i]));
  for (const { o, name, key } of found) {
    if (!key) { o.b = at.get(name); continue; }
    let t = (o.bk ||= {});
    for (const k of key.slice(0, -1)) t = (t[k] ||= {});
    t[key[key.length - 1]] = at.get(name);
  }
}

const samePlay = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * 2026-11-28, docs/rules/audio.md 「효과음 재생: 피치·동시 재생 상한」: where a sound plays with its own bank's values beside
 * the file table (`sfx.bank`, the first bank's) — public/js/audio.js reads them before the table (audioOfficial.js sitePlayOf).
 * A cue, a weighted file or a loop / extra / end entry (an object holding the leaf at `u` / `url`): its `pl`. A unit's named
 * sound (`attack` … `skills[i]`, `modes[i].hit` …): `sfx.units[id].pl` at the same path, like its `grp`. A named UI / battle /
 * kit sound: `sfx.pl` at the same path. Any other place stops the build: audio.js would not read it.
 */
const PLAY_SITES = Object.freeze([
  /^units\.[^.]+\.(.+\.)?u$/, // cueFile: cues, kd, sk, em, spine, castCues, sub, or, skillOr
  /^units\.[^.]+\.(loops|ends)\.\d+\.url$/, /^units\.[^.]+\.extras\.\d+\.\d+\.url$/,
  /^units\.[^.]+\.(attack|hit|die|born|on|skill)$/, /^units\.[^.]+\.skills\.\d+$/, /^units\.[^.]+\.modes\.\d+\.(attack|hit|on)$/,
  /^(ui|battle|kit)\.[^.]+$/, /^seasonUi\.[^.]+\.[^.]+$/,
  /^kitOr\.[^.]+\.\d+\.u$/, // audio.js _kitFile → cueFile: a kit key's weighted files
]);

/** @param {any} sfx @param {{ leaf: object, v: number[], path: string[], parent: any, key: string }[]} sites */
function sitePlays(sfx, sites) {
  const put = (root, path, v) => {
    let o = root;
    for (const k of path.slice(0, -1)) o = (o[k] ||= {});
    o[path[path.length - 1]] = v;
  };
  for (const { v, path, parent, key } of sites) {
    const at = path.join('.');
    if (!PLAY_SITES.some((re) => re.test(at))) {
      throw new Error(`bankPlayTable: ${at} plays its bank's values ${JSON.stringify(v)}, not those of the file's first bank in sfx.bank — `
        + 'public/js/audio.js has no reader for this place; give it one and list it in PLAY_SITES (docs/rules/audio.md 「효과음 재생: 피치·동시 재생 상한」)');
    }
    if ((key === 'u' || key === 'url') && parent && !Array.isArray(parent)) parent.pl = v;
    else if (path[0] === 'units') put((sfx.units[path[1]].pl ||= {}), path.slice(2), v);
    else put((sfx.pl ||= {}), path, v);
  }
}

// ---- attack sound signals (2026-10-10, docs/rules/audio.md 「공격 소리 신호」) -----------------------------------
//
// The client sounds an attack through its ability's signal id (UnitMode.GenerateSignalId): the mode's
// `attack` / `combat` + `.<mode index>` when the mode sets `_addIndexToSignalId` (index 0 only with `_includeIndexZero`;
// 텍사스 디 오메르토사 S1 / S3 use the Default's `.attack`); a child of a random / loop / conditional group adds `.<i + 1>`
// (AbilityRandomGroup.DoSetData — Random picks one per attack, Loop in turn; AbilityFirstSucceedGroup.DoSetData alike —
// the first ready child that casts, firstPick); a multi-hit attack adds its spell
// count to ON / HIT (MultiMeleeAttack.DoEmitAudioSignalForSpellOn / ForHit). START sounds as the swing
// starts (AbilityStandard.OnCastStart), ON at the strike, HIT on each target hit, a projectile's BORN as it is fired
// and HIT / REACH as it lands; the middleware plays every bank of the name (TorappuAudioMiddleware.PlayEvent).
// tools/local-extract/char_audio.py → tools/assets/local-char-audio.json has the prefab facts (flags, groups, projectiles).
//
//   set = { cues: [{ at: 's' | 'a' | 'd', u, g?, v?, p?, dl?, or?, ab?, k?, sp? }], sel?: { attack?|combat?: { n, how, … } } }
//   at: 's' the swing (b.ev 'swing'), 'a' the strike ('atk'), 'd' an impact ('dmg'); u = the sound, g its mixer group, v its bank
//   volume, p its play chance (empty assets), dl its delay (s), or = [{ u, w, v?, dl? }] a bank of several files (one drawn by
//   weight); ab 'attack' |
//   'combat' when the mode has both (combat = a melee strike); k = the group child it belongs to (1-based); sp = the spell index.
//   sel[ab] = { n, how: 'rand' | 'loop' | 'all' | 'cond' | 'first' | 'spell', diff?, once?, melee?, ranged?, first?, def?, sig? }
//   (public/js/audio.js).

export const LOCAL_CHAR_AUDIO_FILE = 'tools/assets/local-char-audio.json';

/** tools/assets/local-char-audio.json → { [unitId]: { modes, sig, ab, proj, skillProj, talentProj, skills? } } ({} when absent). */
export function loadCharAudio(root = process.cwd()) {
  const f = join(root, LOCAL_CHAR_AUDIO_FILE);
  if (!existsSync(f)) return {};
  try {
    const doc = JSON.parse(readFileSync(f, 'utf8'));
    delete doc.$comment;
    return doc;
  } catch { return {}; }
}

/**
 * The signal id of mode `n`'s `ab` ability (UnitMode.GenerateSignalId): `ab.<n>` when the mode adds its index (and n > 0
 * or it includes index 0), else `ab`.
 * @param {'attack'|'combat'} ab @param {number} n @param {number[][]} [sig] [[add, zero]] per mode
 */
export function signalBase(ab, n, sig) {
  const f = Array.isArray(sig?.[n]) ? sig[n] : [n > 0 ? 1 : 0, 0];
  return f[0] && (n > 0 || f[1]) ? `${ab}.${n}` : ab;
}

const EV_AT = Object.freeze({ ON_ABILITY_START: 's', ON_ABILITY_ON: 'a', ON_ABILITY_HIT: 'd' });

/**
 * 2026-12-02, docs/rules/audio.md 「공격 소리 신호」 「원거리 능력의 HIT도 쏠 때다」: the HIT banks of an ability whose class the
 * extractor could not read (tools/local-extract/char_audio.py HIT_UNREAD, recorded '?') that stay at their judgement moment —
 * each with why. Any other '?' ability with a HIT bank stops the build.
 */
export const HIT_UNREAD_KEEP = Object.freeze({
  // 塔露拉 S2: TargetCenteredAreaMeleeAttack is only in the CN client, whose code is not readable; a melee attack by its
  // name, whose HIT would sound as it strikes [추정·CN]
  'battle.ON_ABILITY_HIT.skchr_oxi_2': 'CN-only class, melee by name',
});

/**
 * Where the HIT bank `name` of an ability sounds, by the extractor's `hit` for that ability (char_audio.py hit_kind):
 * { at: 'a', h: 1 } at the shot, once per cast target ('shot'; `f: 1` only on its first spell, 'shot1'), null for none
 * ('none': the class never sounds it), else { at } as given (its judgement moment). Throws on '?' outside HIT_UNREAD_KEEP.
 * @param {unknown} kind @param {string} name @param {string} at
 * @returns {{ at: string, h?: number, f?: number } | null}
 */
export function hitAt(kind, name, at) {
  if (kind === 'shot') return { at: 'a', h: 1 };
  if (kind === 'shot1') return { at: 'a', h: 1, f: 1 };
  if (kind === 'none') return null;
  if (kind === '?' && !HIT_UNREAD_KEEP[name]) {
    throw new Error(`${name}: its ability's class is not read (tools/local-extract/char_audio.py HIT_UNREAD) — read where its HIT `
      + 'sounds, or keep it in HIT_UNREAD_KEEP with why (docs/rules/audio.md 「공격 소리 신호」)');
  }
  if (kind != null && kind !== '?') throw new Error(`${name}: unknown hit kind ${String(kind)} (tools/local-extract/char_audio.py hit_kind)`);
  return { at };
}
const PROJ_AT = Object.freeze({ ON_PROJECTILE_BORN: 'a', ON_PROJECTILE_HIT: 'd', ON_PROJECTILE_REACH: 'd' });

/**
 * One cue of bank `name` (null without a sound): its leaf, mixer group, bank volume and chance; a bank of several files
 * lists them with their weights (`or`) — SoundFXBank._GenerateWeightedRandomSound draws one per play.
 */
export function bankCue(audio, name, at, soundLeaf, extra = {}) {
  const paths = audio.bank(name);
  if (!paths?.length) return null;
  const c = { at, u: soundLeaf(paths) };
  const g = typeof audio.groupOf === 'function' ? audio.groupOf(paths) : null;
  if (g) c.g = g;
  const m = typeof audio.mixOf === 'function' ? audio.mixOf(paths) : null;
  if (m && Number.isFinite(m.vol)) c.v = m.vol;
  if (m && Number.isFinite(m.p)) c.p = m.p;
  const snd = typeof audio.soundsOf === 'function' ? audio.soundsOf(name).filter((x) => x.path) : [];
  // the sound's own delay (s; SoundFXBank.Play waits delay / timeScale — 텍사스 디 오메르토사's START 0.27 s): this bank's, not
  // the first bank that shares the file (sfx.bank)
  const d0 = snd.find((x) => x.path === paths[0])?.delay;
  if (d0 > 0) c.dl = d0;
  if (typeof audio.isLoop === 'function' && audio.isLoop(name)) c.loop = 1;   // a looping bank, held until its control bank stops it
  const or = bankOr(audio, name, soundLeaf);
  if (or) c.or = or;
  return Object.assign(c, extra);
}

/**
 * The files of bank `name` with their weights, when it has several (null otherwise): [{ u, w, v?, dl? }] —
 * SoundFXBank._GenerateWeightedRandomSound draws one per play (public/js/audioOfficial.js cueFile). A cue's `or`
 * (bankCue) and a skill start's (plan.mjs sfx.units[id].skillOr, 2026-11-28).
 * @param {{ soundsOf?: (name: string) => { path: string, w: number, vol: number, delay: number }[], fileOf?: (name: string, path: string) => string[] }} audio
 * @param {string|null|undefined} name @param {(paths: string[]) => any} soundLeaf
 */
export function bankOr(audio, name, soundLeaf) {
  if (!name || typeof audio.soundsOf !== 'function') return null;
  const snd = audio.soundsOf(name).filter((x) => x.path);
  const files = [...new Set(snd.map((x) => x.path))];
  if (files.length < 2) return null;
  return files.map((p) => {
    const xs = snd.filter((x) => x.path === p);
    // its own bank's values for this file (audio.mjs fileOf → bankPlayTable), not the first bank that sounds it
    const o = { u: soundLeaf(typeof audio.fileOf === 'function' ? audio.fileOf(name, p) : [p]), w: Math.round(xs.reduce((a, x) => a + x.w, 0) * 1000) / 1000 };
    if (xs[0].vol !== 1) o.v = xs[0].vol;
    if (xs[0].delay > 0) o.dl = xs[0].delay;
    return o;
  });
}

/** The pick rule of a conditional group's children by name (public/js/audio.js: melee strike / ranged / the mode's first attack). */
function condPick(names) {
  const at = (re, not = null) => { const i = names.findIndex((x) => re.test(x) && !(not && not.test(x))); return i >= 0 ? i + 1 : null; };
  // 2026-11-04, official client: a child with a condition (its trigger's buff or target check, e.g. 涤火杰西卡's ExtraBomb on
  // jesca2_s_3_trigger[extra_bomb]) is not the attack's plain sound; the sim names it by `sig` when it takes the swing
  const SPECIAL = /blocked|self|special|first|reload|token|fire_?to|extra|bomb|heal_?ally|buffed|_t\d|shield_?only/i;
  const out = {};
  const melee = at(/melee/i, /blocked/i) ?? at(/melee/i);
  if (melee) out.melee = melee;
  out.ranged = at(/^common$/i) ?? at(/ranged/i, SPECIAL) ?? (names.findIndex((x) => !SPECIAL.test(x) && !/melee/i.test(x)) + 1 || 1);
  const first = at(/^first/i);
  if (first) out.first = first;
  const sig = {};
  names.forEach((x, i) => { if (typeof x === 'string' && x !== '?' && SPECIAL.test(x)) sig[x] = i + 1; });
  if (Object.keys(sig).length) out.sig = sig;
  return out;
}

/**
 * The pick rule of an AbilityFirstSucceedGroup (2026-11-01, official client: CastToTarget casts the first child in order
 * that is ready and casts): the sim names a child that took the attack by its GameObject name — sim 'swing' 9th field
 * `signal` (冻河's T2Attack) — else the last child, the plain attack the others fall back to (`def`).
 */
function firstPick(names, n) {
  const sig = {};
  names.forEach((x, i) => { if (typeof x === 'string' && x !== '?' && i < n - 1) sig[x] = i + 1; });
  return { def: n, ...(Object.keys(sig).length ? { sig } : null) };
}

/**
 * The attack sound set of mode `n` of a unit (see above), from its bank table and its local-char-audio.json entry.
 * @param {ReturnType<import('./audio.mjs').indexAudio>} audio
 * @param {string} owner the id its banks are named after (an enemy's sound owner)
 * @param {any} entry local-char-audio.json entry
 * @param {number} n mode index
 * @param {(paths: string[]) => any} soundLeaf
 * @returns {{ cues: any[], sel?: Record<string, any> }}
 */
export function soundSet(audio, owner, entry, n, soundLeaf) {
  const ab = entry?.ab?.[n] || {};
  const hasFacts = Object.keys(ab).length > 0;
  const kinds = Object.keys(ab).filter((k) => k === 'attack' || k === 'combat');
  if (!kinds.length) kinds.push('attack', 'combat');
  const per = {};
  const sel = {};
  // (2026-12-02) where a HIT bank sounds needs the entry's `hit` facts (char_audio.py writes `hitRead` with them): an entry
  // an earlier run left as it was would put every HIT at its judgement moment, so its HIT bank stops the build
  const hitOf = (kind, name, at) => {
    if (entry?.hitRead !== 1 && audio.bank(name)?.length) {
      throw new Error(`${owner}: HIT bank ${name}, but its tools/assets/local-char-audio.json entry has no hit facts (hitRead) — `
        + 'rerun tools/local-extract/char_audio.py (EN, then CN for a unit the EN client lacks; --id for a summon or enemy outside '
        + 'data/tokens.json / data/enemies.json) (docs/rules/audio.md 「공격 소리 신호」)');
    }
    return hitAt(kind, name, at);
  };
  // 2026-10-16, official client (docs/rules/audio.md 「연쇄 공격 소리」): a chain shot hits every unit of its chain
  // (Projectile.OnHitTarget: ON_PROJECTILE_HIT at each), but ON_PROJECTILE_REACH sounds once, as the shot
  // reaches its first unit (`r`); with two units or more its chain plays ON_PROJECTILE_BEHAVIOUR_TRIGGER once at the last
  // one (ChainLightningHitBehaviour.PlayChainAudio → Projectile.PlayBehaviourAudio): cue `at` 'c'
  const projCues = (keys, extra) => {
    const out = [];
    for (const key of keys || []) {
      for (const [ev, at] of Object.entries(PROJ_AT)) {
        // `o`: its BORN — none where the strike sends no projectile (an empty swing, public/js/audio.js 'atk')
        const own = ev === 'ON_PROJECTILE_REACH' ? { ...extra, r: 1 } : ev === 'ON_PROJECTILE_BORN' ? { ...extra, o: 1 } : extra;
        const c = bankCue(audio, `battle.${ev}.${key}`, at, soundLeaf, own);
        if (c) out.push(c);
      }
      const c = bankCue(audio, `battle.ON_PROJECTILE_BEHAVIOUR_TRIGGER.${key}`, 'c', soundLeaf, extra);
      if (c) out.push(c);
    }
    return out;
  };
  for (const kind of kinds) {
    const info = ab[kind] || {};
    const base = signalBase(kind, n, entry?.sig);
    const cues = [];
    // (2026-12-02) its HIT where the ability's class sounds it (hitAt: a ranged attack's as it shoots)
    const abilityCues = (sig, extra, hit) => {
      for (const [ev, at] of Object.entries(EV_AT)) {
        const name = `battle.${ev}.${owner}.${sig}`;
        const w = ev === 'ON_ABILITY_HIT' ? hitOf(hit, name, at) : { at };
        if (!w) continue;
        const c = bankCue(audio, name, w.at, soundLeaf, { ...extra, ...(w.h ? { h: w.h } : null), ...(w.f ? { f: w.f } : null) });
        if (c) cues.push(c);
      }
    };
    abilityCues(base, {}, info.hit);
    const kids = Number.isInteger(info.n) && info.n > 0 && ['rand', 'loop', 'all', 'cond', 'first'].includes(info.g) ? info.n : 0;
    if (kids) {
      for (let j = 1; j <= kids; j++) {
        abilityCues(`${base}.${j}`, info.g === 'all' ? {} : { k: j }, Array.isArray(info.kidHit) ? info.kidHit[j - 1] : null);
        const kp = Array.isArray(info.kidProj) ? info.kidProj[j - 1] : null;
        if (kp) cues.push(...projCues(kp, info.g === 'all' ? {} : { k: j }));
      }
      if (!Array.isArray(info.kidProj)) cues.push(...projCues(info.proj, {}));
      if (info.g !== 'all') {
        const s = { n: kids, how: info.g };
        if (info.diff) s.diff = 1;
        if (info.once) s.once = 1;
        if (info.g === 'cond') Object.assign(s, condPick(info.names || []));
        if (info.g === 'first') Object.assign(s, firstPick(info.names || [], kids));
        if (info.seq) s.how = 'loop';
        sel[kind] = s;
      }
    } else {
      // numbered sub-banks of the signal: a multi-hit attack's spell counts (`spell` / `hitSpell`), else (no prefab facts,
      // only for a signal that carries a mode index — `attack.<k>` of an index-less Default is another mode's) taken in turn
      const subs = new Set();
      for (const ev of Object.keys(EV_AT)) {
        for (const name of typeof audio.namesWithPrefix === 'function' ? audio.namesWithPrefix(`battle.${ev}.${owner}.${base}.`) : []) {
          const rest = name.slice(`battle.${ev}.${owner}.${base}.`.length);
          if (/^\d+$/.test(rest)) subs.add(Number(rest));
        }
      }
      const spell = info.spell || info.hitSpell;
      if (subs.size && (spell || /\.\d+$/.test(base))) {
        for (const k of [...subs].sort((a, b) => a - b)) {
          for (const [ev, at] of Object.entries(EV_AT)) {
            if (spell && at === 's') continue;
            const name = `battle.${ev}.${owner}.${base}.${k}`;
            const w = ev === 'ON_ABILITY_HIT' ? hitOf(info.hit, name, at) : { at };
            if (!w) continue;
            const c = bankCue(audio, name, w.at, soundLeaf, { ...(spell ? { sp: k } : { k: k - Math.min(...subs) + 1 }), ...(w.h ? { h: w.h } : null), ...(w.f ? { f: w.f } : null) });
            if (c) cues.push(c);
          }
        }
        if (!spell) sel[kind] = { n: subs.size, how: 'loop' };
      }
      // its own shots; without prefab facts for the mode, the mode's main shot by name (projectile_chr_<name>[_default|_s<n>])
      const main = new RegExp(`^projectile_chr_${String(owner).replace(/^char_\d+_/, '')}(_default|_s\d+)?$`);
      cues.push(...projCues(hasFacts ? info.proj : kind === 'attack' ? (entry?.proj?.[n] || []).filter((k) => main.test(k)) : null, {}));
    }
    per[kind] = cues;
  }
  const sounding = Object.keys(per).filter((k) => per[k].length);
  const both = sounding.length > 1;
  const cues = [];
  for (const k of sounding) for (const c of per[k]) cues.push(both ? { ...c, ab: k } : c);
  const out = { cues };
  const s = Object.fromEntries(Object.entries(sel).filter(([k]) => sounding.includes(k)));
  if (Object.keys(s).length) out.sel = s;
  return out;
}

/**
 * The cues of a skill's own attack ability (a skill that switches no mode, `ON_ABILITY_*.<skillId>[.<sub>…]` — every sub-key,
 * not a fixed list): START on an attack group at the swing, ON on an attack / impact group at the strike, HIT on an impact
 * group on the hit. Banks on a skill / UI group are its start sounds (skill-sfx.mjs), not these.
 */
export function abilityCues(audio, skillId, soundLeaf, hits = null) {
  if (!skillId || typeof audio.namesWithPrefix !== 'function') return [];
  const out = [];
  for (const [ev, at] of Object.entries(EV_AT)) {
    const names = [`battle.${ev}.${skillId}`, ...audio.namesWithPrefix(`battle.${ev}.${skillId}.`)].filter((nm) => !nm.includes('@'));
    for (const name of names) {
      // 2026-12-02: its HIT where its class sounds it (hitAt; `hits`: local-skill-cast.json `hit`, by signal suffix) — at
      // the shot, on an attack or impact group as the strike's banks
      const w = ev === 'ON_ABILITY_HIT' ? hitAt(hits?.[name.slice(`battle.${ev}.${skillId}`.length)], name, at) : { at };
      if (!w) continue;
      const ok = w.at === 's' ? ATTACK_GROUPS : w.at === 'a' ? new Set([...ATTACK_GROUPS, ...IMPACT_GROUPS]) : IMPACT_GROUPS;
      const p = audio.bank(name);
      if (!p?.length || !ok.has(audio.groupOf?.(p))) continue;
      const c = bankCue(audio, name, w.at, soundLeaf, { ...(w.h ? { h: w.h } : null), ...(w.f ? { f: w.f } : null) });
      if (c) out.push(c);
    }
  }
  return out;
}

/**
 * 2026-11-03, shared/skill-modes.js SKILL_CAST_KIDS: abilityCues of a skill whose ability is a group of casts — each child's
 * cues (`<skillId>.<k>`) tagged `k`, the pick `first` by the swing signal ({ def, sig }).
 */
export function castKidCues(audio, skillId, kids, soundLeaf) {
  const n = Math.max(kids.def, ...Object.values(kids.sig || {}));
  const cues = [];
  for (const [ev, at] of Object.entries(EV_AT)) {
    const ok = at === 's' ? ATTACK_GROUPS : at === 'a' ? new Set([...ATTACK_GROUPS, ...IMPACT_GROUPS]) : IMPACT_GROUPS;
    for (let j = 0; j <= n; j++) {
      const name = j ? `battle.${ev}.${skillId}.${j}` : `battle.${ev}.${skillId}`;
      const p = audio.bank(name);
      if (!p?.length || !ok.has(audio.groupOf?.(p))) continue;
      const c = bankCue(audio, name, at, soundLeaf, j ? { k: j } : {});
      if (c) cues.push(c);
    }
  }
  return { cues, sel: { attack: { n, how: 'first', def: kids.def, ...(kids.sig ? { sig: { ...kids.sig } } : null) } } };
}

/**
 * The impact sounds of a skill's own damage — damage a kit deals with no attack of its own ('dmg' carrying its attacker,
 * docs/SIM.md): the HIT / REACH banks of the skill prefab's projectiles (local-char-audio.json skillProj), then its ability's
 * HIT banks. [cue] in that order (public/js/audio.js plays the first).
 */
export function skillHitCues(audio, skillId, projKeys, soundLeaf, hits = null) {
  const out = [];
  for (const key of projKeys || []) for (const ev of ['ON_PROJECTILE_HIT', 'ON_PROJECTILE_REACH']) {
    const c = bankCue(audio, `battle.${ev}.${key}`, 'd', soundLeaf);
    if (c) out.push(c);
  }
  // (2026-12-02: a ranged ability's HIT sounds as it shoots — abilityCues 'a' —, never with the skill's damage)
  if (skillId) out.push(...abilityCues(audio, skillId, soundLeaf, hits).filter((c) => c.at === 'd'));
  return out;
}

/**
 * A unit's spine-event sounds (`battle.ON_SPINE_EVENT_TRIGGER.<id>.<event>`, played when its Spine clip reaches that
 * event — 마운틴 S2 / S3 punches, 파투스 reload): { [event]: cue } or null.
 */
export function spineCues(audio, owner, soundLeaf) {
  const banks = audio.unitBanks?.get(owner);
  if (!banks) return null;
  const out = {};
  for (const k of banks.keys()) {
    if (!k.startsWith('ON_SPINE_EVENT_TRIGGER.') || k.includes('@')) continue;
    const ev = k.slice('ON_SPINE_EVENT_TRIGGER.'.length);
    const c = bankCue(audio, `battle.ON_SPINE_EVENT_TRIGGER.${owner}.${ev}`, 'a', soundLeaf);
    if (c) { delete c.at; out[ev] = c; }
  }
  return Object.keys(out).length ? out : null;
}

/** data/enemies.json and every season's → { [enemyId]: skillCast } (its skills' cast records by lower-case name): enemySkillCues `casts`. */
export function loadEnemySkillCasts(root = process.cwd()) {
  const out = {};
  const add = (f) => {
    if (!existsSync(f)) return;
    const doc = JSON.parse(readFileSync(f, 'utf8'));
    for (const [id, e] of Object.entries(doc.enemies || doc)) if (e?.skillCast && !out[id]) out[id] = e.skillCast;
  };
  add(join(root, 'data/enemies.json'));
  const seasons = join(root, 'data/seasons');
  if (existsSync(seasons)) for (const s of readdirSync(seasons).sort()) add(join(seasons, s, 'enemies.json'));
  return out;
}

/** data/tokens.json → { [tokenId]: its skill id } ({} when absent): a summon's skill start sound (plan.mjs tokens). */
export function loadTokenSkills(root = process.cwd()) {
  const f = join(root, 'data/tokens.json');
  if (!existsSync(f)) return {};
  try {
    const doc = JSON.parse(readFileSync(f, 'utf8'));
    const out = {};
    for (const [id, t] of Object.entries(doc.tokens || doc)) if (typeof t?.skill?.skillId === 'string') out[id] = t.skill.skillId;
    return out;
  } catch { return {}; }
}

/**
 * An enemy's skill sounds by ability name (lower case: data/enemies.json `skills[].prefabKey` names the prefab's `Skills/<Name>`
 * — 'boomb' ↔ Boomb): its `battle.ON_ABILITY_START|ON|HIT.<owner>.<Name>[.<sub>…]` banks (any mixer group) and its projectiles'
 * BORN / HIT / REACH, as cues (public/js/audio.js plays them when the sim names the skill — docs/SIM.md). null without any.
 * 2026-11-28: the signal is `<owner>.<Name>` only for a skill whose EnemySkill sets `_addEnemyIdToSignalId`, else the bare
 * `<Name>` (EnemySkill.AssignData; local-char-audio.json `skillSig`, 0 = bare) — “自在”'s CrossAttackMarkReborn sounds
 * battle.ON_ABILITY_START.CrossAttackMarkReborn.1 (a bare skill's `.<k>` banks only up to its group children, `skillKids`). A
 * 2026-12-25 (docs/rules/audio.md 「적 소리」 적 스킬 소리의 때): a ranged ability's HIT is `at: 'a', h: 1`, as each shot leaves
 * (`skillHit` — W's C4 countdown; 凋零骑士's TripleAttack); a projectile's REACH beside its HIT carries `r` (both sound as it
 * lands — 杰斯顿's IronSandStorm); ON_ABILITY_ATTACK_FINISH is `at: 'f'`, `lead` s before the spell: a three-part channel's end
 * clip starts there (`casts`: data/enemies.json skillCast chanEnd.hit — 腐败骑士's ChargeAttack).
 * A skill without its `skillSig` stops the build: guessing the form made the
 * bare-name skills silent before (re-extract the enemy: char_audio.py --id, docs/rules/audio.md 「적 소리」 적 스킬의 신호 id).
 */
export function enemySkillCues(audio, owner, entry, soundLeaf, casts = {}) {
  const out = {};
  const sig = entry?.skillSig && typeof entry.skillSig === 'object' ? entry.skillSig : {};
  for (const [name, proj] of Object.entries(entry?.skills || {})) {
    const cues = [];
    if (sig[name] !== 0 && sig[name] !== 1) {
      throw new Error(`enemySkillCues: ${owner} skill ${name} has no skillSig in tools/assets/local-char-audio.json — re-extract it `
        + `(tools/local-extract/char_audio.py --id <enemy id>; CN-only enemies with --client <CN client>): its signal is `
        + `'<enemy id>.${name}' or the bare '${name}' by its EnemySkill _addEnemyIdToSignalId (docs/rules/audio.md 「적 소리」 적 스킬의 신호 id)`);
    }
    const bare = sig[name] === 0, id = bare ? name : `${owner}.${name}`;
    // a bare name is shared by every enemy's skill of that name: its `.<k>` banks are a group's children (`skillKids`), so a
    // skill that is one ability owns none of them (锋盔骑士团学徒's AtkDesWeaken and battle.ON_ABILITY_HIT.AtkDesWeaken.1 / .2)
    const kids = bare ? Number(entry?.skillKids?.[name]) || 0 : Infinity;
    const own = (nm, base) => { const k = Number(nm.slice(base.length).split('.')[0]); return Number.isInteger(k) && k >= 1 && k <= kids; };
    for (const [ev, at] of Object.entries(EV_AT)) {
      const base = `battle.${ev}.${id}.`;
      const subs = typeof audio.namesWithPrefix === 'function' ? audio.namesWithPrefix(base) : [];
      const names = [`battle.${ev}.${id}`, ...(bare ? subs.filter((nm) => own(nm, base)) : subs)];
      // `loop`: a looping bank (炎佑 Skill_2's ON), held while the skill runs (public/js/audio.js enemyRecordSkill); `k`: the
      // group child a HIT bank `.<k>` is (2026-11-28 — AbilityStandard.OnCastOnTarget signals each child's HIT on its own cast
      // targets: the sim names the child, fx 'enemySkillHit' `sub`; 鼠王's Mark.1 is MaxHpAsc's)
      for (const nm of names) {
        const k = nm.startsWith(base) ? Number(nm.slice(base.length).split('.')[0]) : 0;
        const c0 = bankCue(audio, nm, at, soundLeaf);
        if (!c0) continue;
        const ht = at === 'd' ? hitAt(k >= 1 && entry?.skillKidHit?.[name] ? entry.skillKidHit[name][k - 1] : entry?.skillHit?.[name], nm, at) : { at };
        if (!ht) continue;
        const c = Object.assign(c0, ht, { ...(typeof audio.isLoop === 'function' && audio.isLoop(nm) ? { loop: 1 } : null), ...(at === 'd' && k >= 1 ? { k } : null) });
        cues.push(c);
      }
    }
    const fin = bankCue(audio, `battle.ON_ABILITY_ATTACK_FINISH.${id}`, 'f', soundLeaf);
    if (fin) {
      const lead = casts?.[name.toLowerCase()]?.chanEnd?.hit;
      if (!(lead > 0)) throw new Error(`enemySkillCues: ${owner} skill ${name} has an ON_ABILITY_ATTACK_FINISH bank but no three-part channel whose end clip strikes (data/enemies.json skillCast chanEnd.hit) — read when its ability's attack finishes (docs/rules/audio.md 「적 소리」 적 스킬 소리의 때)`);
      cues.push({ ...fin, lead });
    }
    for (const key of proj || []) for (const [ev, at] of Object.entries(PROJ_AT)) {
      const c = bankCue(audio, `battle.${ev}.${key}`, at, soundLeaf);
      if (c) cues.push(ev === 'ON_PROJECTILE_REACH' && audio.bank(`battle.ON_PROJECTILE_HIT.${key}`)?.length ? { ...c, r: 1 } : c);
    }
    if (cues.length) out[name.toLowerCase()] = cues;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * 2026-10-11, docs/rules/audio.md 「재능·소환물 능력 소리」: a summon's attack sound sets by prefab mode name (`_modes`,
 * local-char-audio.json `modes`) for the modes other than its Default whose set differs from it — 뮤엘시스's 流形 switches
 * to Melee / Range on its copy and to Melee_S3 / Range_S2 while her S3 / S2 runs (buff templates mlyss_wtrman_switch_melee /
 * _range: SwitchMode 5 / 4 when its owner holds mlyss_s_3[buff] / mlyss_s_2[buff], else 2 / 3). { [name]: { cues, sel? } } or
 * null (public/js/audio.js: the sim names the mode — fx 'copy' `mode`, docs/SIM.md).
 */
export function tokenModeSets(audio, owner, entry, soundLeaf, base = null) {
  const names = Array.isArray(entry?.modes) ? entry.modes : [];
  if (names.length < 2) return null;
  const d = Math.max(0, names.indexOf('Default'));
  const same = JSON.stringify(base ?? soundSet(audio, owner, entry, d, soundLeaf));
  const out = {};
  names.forEach((name, i) => {
    if (i === d || typeof name !== 'string') return;
    const set = soundSet(audio, owner, entry, i, soundLeaf);
    if (!set.cues.length || JSON.stringify(set) === same) return;
    out[name] = set.sel ? { cues: set.cues, sel: set.sel } : { cues: set.cues };
  });
  return Object.keys(out).length ? out : null;
}

/**
 * 2026-11-04, docs/rules/audio.md 「재능·소환물 능력 소리」: summons whose skill changes what their attacks sound, by the
 * summon's skill index (its owner's pick — data/backups.json `bySkill`): `mode` = the prefab mode the skill attacks in (the
 * skill prefab's `_attackBlackboardModeIndex`), `proj` = the projectiles of the skill's own attack ability. 鸿雪's 打字机:
 * sktok_bgsnow_2 (RangedAttackWithExtraActions → projectile_chr_bgsnow_subbow_s2; its START signal is the skill id
 * sktok_bgsnow_2 — BasicSkill._GenerateSignalId, no prefab key override — which has no bank) and sktok_bgsnow_3 (mode 2, S3).
 */
export const TOKEN_SKILL_MODES = Object.freeze({
  token_10026_bgsnow_subbow: Object.freeze({
    1: Object.freeze({ proj: Object.freeze(['projectile_chr_bgsnow_subbow_s2']) }),
    2: Object.freeze({ mode: 'S3' }),
  }),
});

/**
 * sfx.units[token].modes of TOKEN_SKILL_MODES — { [skill index]: { cues, sel? } } (public/js/audioOfficial.js cueSetOf, as
 * an operator's skill modes) — or null. `entry` is the summon's local-char-audio.json entry.
 */
export function tokenSkillModes(audio, owner, entry, soundLeaf) {
  const t = TOKEN_SKILL_MODES[owner];
  if (!t) return null;
  const out = {};
  for (const [i, s] of Object.entries(t)) {
    if (s.mode) {
      const n = (entry?.modes || []).indexOf(s.mode);
      if (n < 0) continue;
      const set = soundSet(audio, owner, entry, n, soundLeaf);
      out[i] = set.sel ? { cues: set.cues, sel: set.sel } : { cues: set.cues };
    } else if (s.proj) out[i] = { cues: skillHitCues(audio, null, s.proj, soundLeaf) };
  }
  return Object.keys(out).length ? out : null;
}

/**
 * An enemy's attack sound sets of its prefab modes after mode 0 (`_modes` order, local-char-audio.json `modes`): { [n]: { cues,
 * sel? } } for the modes whose set differs from mode 0's (`cues: []` = that mode attacks in silence — its signal has no bank,
 * as for an operator's skill mode), null when none differs. The client switches modes in `Unit.SwitchMode` (:
 * InactiveMode → ActivateMode, no sound of its own); the mode's abilities then signal `<ability>.<n>` (UnitMode.GenerateSignalId).
 */
/**
 * 2026-11-13, docs/rules/audio.md 「유키 마코토 페르소나 소리」: the attack signals of the modes a 傀儡师's <替身> form holds
 * (shared/skill-modes.js FORM_HELD_MODES — 结城理's personas: form 'doll' → the picked skill's Stand_S<n>, S3's form 'orpheus' →
 * Stand_S3_2): { [skill index]: { [form]: { cues, sel? } } } — public/js/audio.js sounds an attack of that form with them, not
 * the Default's (the skill that switched him has ended at once). Only the entries with a 'doll' form: the sim's 傀儡师
 * switches are what the sounds follow (丰川祥子 S2's held mode is a toggle her kit sounds through sfx.kit).
 * @param {string} charId @param {any} entry tools/assets/local-char-audio.json entry
 * @param {string[]|null|undefined} modes the charpack's `_modes` names (local-char-modes.json)
 */
export function heldModeSets(audio, charId, entry, modes, soundLeaf) {
  const t = FORM_HELD_MODES[charId];
  if (!t || !entry || !Array.isArray(modes)) return null;
  const out = {};
  for (const [i, h] of Object.entries(t)) {
    if (!h?.forms?.doll) continue;
    const per = {};
    for (const [form, name] of Object.entries(h.forms)) {
      const n = form ? modes.indexOf(name) : -1;
      if (n <= 0) continue;
      const set = soundSet(audio, charId, entry, n, soundLeaf);
      per[form] = set.sel ? { cues: set.cues, sel: set.sel } : { cues: set.cues };
    }
    if (Object.keys(per).length) out[i] = per;
  }
  return Object.keys(out).length ? out : null;
}

export function enemyModeSets(audio, owner, entry, soundLeaf, base = null) {
  const n = Array.isArray(entry?.modes) ? entry.modes.length : 0;
  if (n < 2) return null;
  const same = JSON.stringify(base ?? soundSet(audio, owner, entry, 0, soundLeaf));
  const out = {};
  for (let i = 1; i < n; i++) {
    const set = soundSet(audio, owner, entry, i, soundLeaf);
    if (JSON.stringify(set) === same) continue;
    out[String(i)] = set.sel ? { cues: set.cues, sel: set.sel } : { cues: set.cues };
  }
  return Object.keys(out).length ? out : null;
}
