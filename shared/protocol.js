// Normative message catalogue (DESIGN §8). Used by server (validation) and client (building requests).
// Every client→server message is `{ t, rid?, ...fields }`. Unknown `t` or invalid fields ⇒ ERR.BAD_MSG.

import { DIFFICULTIES, isAscensionStep, isGrade, NAME_MAX_LEN, ROOM_CODE_LEN, LARGE_SEATS, ROOM_SIZES, SPECTATOR_SEATS, EMOTES, GEO, DEBUG_LAYER_LEVELS } from './constants.js';
import { isDir } from './dir.js';
import { isDroppableChess } from './standIn.js';
import { diySlotIds, validateDiyPicks } from './diy.js';
import { EMOTE_SETS } from './emote-art.js';
import { CHAT_MAX_LEN, chatFaction } from './chat.js';
import { FEEDBACK_KINDS, FEEDBACK_TEXT_MAX, FEEDBACK_DIAG_MAX, FEEDBACK_BATTLES_MAX } from './feedback.js';
import { isRulePreset, isQueuePreset, CUSTOM_MAX_JSON } from './ruleset.js';
import { isSeasonId, seasonOf } from './seasons.js';
import { cultivatedStats, isPotential, isCultivate, POTENTIAL_DEFAULT, CULTIVATE_DEFAULT } from './potential.js';
import { finite, isId, isObj, isStr, optional, round1, round2 } from './values.js';

/** @import { ChessRecord, SkillRecord } from './loadoutRecord.js' */
/** @import { DiyData } from './diy.js' */
/** @import { Check } from './values.js' */
/** A chess record lookup (normal and golden ids). @typedef {(id: string) => ChessRecord | null | undefined} ChessLookup */

// ---- tiny validators -------------------------------------------------------
// (each takes a wire value: anything JSON can hold; the ones other modules read too are in values.js)
/** @param {unknown} v @param {number} [lo] @param {number} [hi] */
const isInt = (v, lo = -Infinity, hi = Infinity) => Number.isInteger(v) && /** @type {number} */ (v) >= lo && /** @type {number} */ (v) <= hi;
const isBool = (/** @type {unknown} */ v) => typeof v === 'boolean';
const isUid = (/** @type {unknown} */ v) => isInt(v, 1, 2 ** 31);
/** @param {unknown} v @param {number} [lo] @param {number} [hi] */
const isNum = (v, lo = -Infinity, hi = Infinity) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isPlain = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
/** @param {Check} check @returns {Check} */
const nullable = (check) => (v) => v === null || v === undefined || check(v);
/**
 * A plain object with at most `max` own keys, every key passing `key` and every value passing `val`.
 * @param {unknown} v @param {number} max @param {(k: string) => boolean} key @param {Check} val
 */
const isMap = (v, max, key, val) => {
  if (!isPlain(v)) return false;
  const keys = Object.keys(v);
  if (keys.length > max) return false;
  for (const k of keys) if (!key(k) || !val(v[k])) return false;
  return true;
};
/** @param {unknown} v @param {number} max @param {Check} item */
const isList = (v, max, item) => Array.isArray(v) && v.length <= max && v.every(item);
/** One player's b.progress `top` (spec.js bossTopUnits): { s: whole leader damage, r: ≤ 3 × [chess id, damage] }. */
const isBossTopRows = (/** @type {unknown} */ v) => isPlain(v) && Object.keys(v).length === 2 && isNum(v.s, 0, BIG)
  && isList(v.r, 3, (row) => Array.isArray(row) && row.length === 2 && isId(row[0]) && isNum(row[1], 0, BIG));
/** One b.progress `units` row (shared/roundDamage.js packUnitDamage): [uid | 0, ownerUid | 0, damage, healing, 4 × by type]. */
const isUnitDamageRow = (/** @type {unknown} */ v) => Array.isArray(v) && v.length === 8 && isInt(v[0], 0, 2 ** 31) && isInt(v[1], 0, 2 ** 31)
  && v.slice(2).every((x) => isNum(x, 0, BIG));
/** A co-op room size (shared/constants.js ROOM_SIZES). */
const isRoomSize = (/** @type {unknown} */ v) => /** @type {readonly unknown[]} */ (ROOM_SIZES).includes(v);
/** 규칙 모드 custom settings on the wire: a plain object of bounded size; shared/ruleset.js sanitizeCustom reads the rest. */
const isCustomWire = (/** @type {unknown} */ v) => {
  if (!isPlain(v)) return false;
  try { return JSON.stringify(v).length <= CUSTOM_MAX_JSON; } catch { return false; }
};

// ---- client-side combat (DESIGN §14): b.progress / b.result payloads -------------------------------------------

/** Size limits of a b.result payload (the whole frame also obeys the 64 KB inbound limit); `players`: the largest room. */
export const RESULT_LIMITS = Object.freeze({ players: LARGE_SEATS, leaked: 400, unitsEnd: 64, unitStats: 160, layerGains: 40, mods: 16, unspawned: 400 });
const BIG = 1e13;
const isStat = (/** @type {unknown} */ v) => v === undefined || isNum(v, 0, BIG);
const isModVal = (/** @type {unknown} */ v) => v === null || isNum(v, -BIG, BIG) || isStr(v, 64) || isBool(v);
const isLeak = (/** @type {unknown} */ l) => isPlain(l) && isId(l.enemyKey)
  && (l.mods === undefined || l.mods === null || isMap(l.mods, RESULT_LIMITS.mods, (k) => isStr(k, 32), isModVal))
  && optional((v) => isNum(v, 0, 1000))(l.lpr) && nullable(isId)(l.sourcePlayerId) && nullable((v) => isStr(v, 16))(l.tag)
  && optional(isBool)(l.counted) && optional(isBool)(l.boss) && optional(isBool)(l.spawned) && optional(isBool)(l.uniteRuntime);
const isUnitEnd = (/** @type {unknown} */ u) => isPlain(u) && nullable(isUid)(u.uid) && isNum(u.hpPct, 0, 1) && isNum(u.sp, 0, 1e5) && isBool(u.alive)
  && optional(isBool)(u.skillActive) && nullable(isId)(u.defId) && optional((v) => isNum(v, 0, 1e4))(u.respawnLeft);
// `boss` (damage to the shared leader pool), `assist` (联防 knock-outs by leaker) and `ownerUid` (the summoner's board uid)
// feed the settlement's per-operator charts (server/match/unitTally.js)
const isUnitStat = (/** @type {unknown} */ u) => isPlain(u) && nullable(isUid)(u.uid) && nullable(isId)(u.defId) && optional((v) => isStr(v, 16))(u.kind)
  && isStat(u.dmg) && isStat(u.kills) && isStat(u.heal) && isStat(u.taken) && isStat(u.attacks)
  && isStat(u.boss) && (u.byType === undefined || isList(u.byType, 4, isStat)) && (u.bossByType === undefined || isList(u.bossByType, 4, isStat))
  && (u.assist === undefined || isMap(u.assist, RESULT_LIMITS.players, isId, (v) => isInt(v, 0, 1e5)))
  && nullable(isUid)(u.ownerUid);
const isPerPlayer = (/** @type {unknown} */ p) => isPlain(p) && isInt(p.killed, 0, 1e5) && isInt(p.total, 0, 1e5)
  // `resolved` = the HUD capsule's numerator of this player's own field (the round's own scheduled enemies knocked out
  // or leaked: server/sim/battle/deploy.js killedInTotal / leakedInTotal, Battle.resolved). `killed` counts every counted
  // knock-out — a runtime split child / summon too — and may therefore exceed `total`, which counts only the round's own
  // scheduled enemies (server/match/fields.js validateClientResult bounds it against maxTotal instead).
  && optional((x) => isInt(x, 0, 1e5))(p.resolved)
  && isList(p.leaked, RESULT_LIMITS.leaked, isLeak) && isBool(p.perfect)
  && isMap(p.layerGains, RESULT_LIMITS.layerGains, isId, (v) => isNum(v, 0, 1e4))
  // 临时层数 (卫戍协议：规程, Battle.addLayers `temp`): absent when the battle gave none
  && (p.tempLayerGains === undefined || isMap(p.tempLayerGains, RESULT_LIMITS.layerGains, isId, (v) => isNum(v, 0, 1e4)))
  && isStat(p.coins) && isStat(p.damageDealt) && isStat(p.bossDamage) && isStat(p.healingDone) && isStat(p.deaths)
  && isList(p.unitsEnd, RESULT_LIMITS.unitsEnd, isUnitEnd)
  // 宝藏探机's chests touched in the battle (卫戍协议：规程, server/sim/content/bands/battle.js): absent when none fell
  && (p.bandChestsGone === undefined || isList(p.bandChestsGone, RESULT_LIMITS.unitsEnd, (x) => isStr(x, 64)))
  && (p.unitStats === undefined || isList(p.unitStats, RESULT_LIMITS.unitStats, isUnitStat));
const isUnspawned = (/** @type {unknown} */ u) => isPlain(u) && isId(u.enemyKey) && nullable(isId)(u.sourcePlayerId) && nullable((v) => isStr(v, 16))(u.tag)
  && optional((v) => isNum(v, 0, 1e6))(u.time);

/**
 * Structural check of a client BattleResult (DESIGN §5.1 / §14 `b.result`): types, ranges and size limits only —
 * the semantic checks against the battle's spec are the server's (server/match/fields.js validateClientResult).
 * @param {unknown} v
 */
export function isBattleResult(v) {
  return isPlain(v) && /** @type {unknown[]} */ (['cleared', 'timeout', 'forced']).includes(v.reason) && isNum(v.time, 0, 1e5)
    && optional((x) => isInt(x, 0, 1e5))(v.killed) && optional((x) => isInt(x, 0, 1e5))(v.total)
    && optional((x) => isInt(x, 0, 1e5))(v.resolved)
    && isMap(v.perPlayer, RESULT_LIMITS.players, isId, isPerPlayer) && Object.keys(/** @type {object} */ (v.perPlayer)).length > 0
    && (v.unspawned === undefined || isList(v.unspawned, RESULT_LIMITS.unspawned, isUnspawned))
    && optional((x) => isInt(x, 0, 1e9))(v.errors) && optional((x) => isNum(x, 0, BIG))(v.bossHpLeft);
}

// ---- operator loadout (DESIGN §16): room.loadout { entries } -------------------------------------------------

/**
 * `room.loadout { entries, ops? }`: `entries` = `{ [baseChessId]: { skill?: skillIndex, module?: uniEquipId | 'none' } }`
 * (the per-browser loadout of the 干员调配 screen); `ops` (0.2.2) = `{ [charId]: { potential?: 1–6, cultivate?: 0–3 } }`,
 * the player's per-operator 潜能 and 练度 (shared/potential.js; absent / missing = 潜能 6, 精英2 Lv.60 — the owner's
 * decision of 2026-10-08). Structural limits below; the semantic checks against the game data — known visible chess,
 * legal skill index for the normal AND the elite status, legal module of the elite (`checkLoadout`); an operator of the
 * 干员调配 roster or the 自选 owned pool (`checkLoadoutOps`) — are used by the server (lobby, match) and by the client to
 * sanitise a stored loadout before sending.
 */
export const LOADOUT_LIMITS = Object.freeze({ entries: 160, skillIndex: 9, ops: 256 });
/** The "no module" choice of an elite (模组: 不装备). */
export const MODULE_NONE = 'none';
const isLoadoutEntry = (/** @type {unknown} */ e) => isPlain(e) && Object.keys(e).length > 0 && Object.keys(e).every((k) => k === 'skill' || k === 'module')
  && optional((v) => isInt(v, 0, LOADOUT_LIMITS.skillIndex))(e.skill) && optional(isId)(e.module);
/** Structural check of `room.loadout.entries`. */
export const isLoadoutEntries = (/** @type {unknown} */ v) => isMap(v, LOADOUT_LIMITS.entries, isId, isLoadoutEntry);

/**
 * Skill indexes a chess record offers (data `skills[]`, DESIGN §16; the default skill alone while data lacks it).
 * @param {ChessRecord|null|undefined} c
 */
function skillIndexesOf(c) {
  if (!c || typeof c !== 'object') return [];
  if (Array.isArray(c.skills) && c.skills.length) {
    return [...new Set(c.skills.map((s) => s && s.index).filter((i) => isInt(i, 0, LOADOUT_LIMITS.skillIndex)))].sort((a, b) => a - b);
  }
  return isInt(c.skill?.index, 0, LOADOUT_LIMITS.skillIndex) ? [/** @type {SkillRecord} */ (c.skill).index] : [];
}

/**
 * The 干员调配 default a normal chess record carries in place of the official one, or null: its `loadoutDefault`
 * (`skill` = skill index, `module` = the elite's module, 'none' = no module), which the season's data holds —
 * tools/build-data.mjs LOADOUT_DEFAULTS, maintainer decisions 2026-10-22 for 盟约 and 2026-11-14 for 规程. Only the
 * player's starting choice: the record's `skill` / `module` (the kits' default spec) stay official, the official default
 * a choice.
 * @param {ChessRecord|null|undefined} base normal chess record
 * @returns {{ skill?: number, module?: string } | null}
 */
export function loadoutDeviation(base) {
  const dev = base && typeof base === 'object' ? base.loadoutDefault : null;
  return dev && typeof dev === 'object' ? dev : null;
}

/**
 * What the 干员调配 screen may choose for one chess (DESIGN §16).
 *   skills: skill indexes unlocked at BOTH the normal and the elite status (identical sets in the official data)
 *   defaultSkill: `defaultSkillIndex` (data: the skills[] entry flagged isDefault, else `skill.index`), or the
 *     record's `loadoutDefault` one (loadoutDeviation)
 *   modules: the elite's modules (uniEquipId…) + 'none'; [] when the chess has no elite record
 *   defaultModule: the elite's default module (`defaultUniEquipId`), 'none' for module-less elites, null without elite;
 *     or the record's `loadoutDefault` one
 * @param {ChessRecord|null|undefined} base normal chess record
 * @param {ChessRecord|null} [golden] its elite record (null when absent)
 * @returns {{ skills: number[], defaultSkill: number|null, modules: string[], defaultModule: string|null }}
 */
export function loadoutOptions(base, golden = null) {
  const n = skillIndexesOf(base);
  const g = golden ? skillIndexesOf(golden) : null;
  const skills = g && g.length ? n.filter((i) => g.includes(i)) : n;
  const flagged = Array.isArray(base?.skills) ? base.skills.find((s) => s && s.isDefault && isInt(s.index, 0, LOADOUT_LIMITS.skillIndex)) : null;
  let defaultSkill = flagged ? flagged.index : isInt(base?.skill?.index, 0, LOADOUT_LIMITS.skillIndex) ? /** @type {SkillRecord} */ (/** @type {ChessRecord} */ (base).skill).index : null;
  const dev = loadoutDeviation(base);
  if (dev && dev.skill != null && skills.includes(dev.skill)) defaultSkill = dev.skill;
  if (defaultSkill == null || !skills.includes(defaultSkill)) defaultSkill = skills.length ? skills[0] : defaultSkill;
  /** @type {string[]} */
  let modules = [];
  /** @type {string|null} */
  let defaultModule = null;
  if (golden) {
    let def = null;
    if (Array.isArray(golden.modules)) {
      modules = [...new Set(golden.modules.map((m) => m && m.uniEquipId).filter((id) => isId(id) && id !== MODULE_NONE))];
      const d = golden.modules.find((m) => m && m.isDefault && isId(m.uniEquipId));
      def = d ? d.uniEquipId : null;
    } else if (golden.module && golden.module.active && isId(golden.module.id)) {
      modules = [/** @type {string} */ (golden.module.id)];
    }
    if (def == null && golden.module && golden.module.active && /** @type {(string|null)[]} */ (modules).includes(golden.module.id)) def = golden.module.id;
    modules.push(MODULE_NONE);
    if (dev && dev.module != null && modules.includes(dev.module)) def = dev.module;
    defaultModule = def || MODULE_NONE;
  }
  return { skills, defaultSkill, modules, defaultModule };
}

/**
 * Semantic check + normalisation of a loadout against the game data (DESIGN §16). Strict: any unknown / hidden / elite
 * chess id, illegal skill index or module rejects the whole loadout. Entries equal to the defaults are dropped, the
 * rest are stored complete: `{ skill, module }` (module null for a chess without an elite record).
 * @param {unknown} entries `room.loadout.entries`
 * @param {ChessLookup} getChess chess record lookup (normal and golden ids)
 * @returns {{ ok: true, loadout: Record<string, { skill: number, module: string|null }>, error?: undefined, detail?: undefined }
 *   | { ok?: undefined, loadout?: undefined, error: 'BAD_MSG'|'BAD_TARGET', detail: string }}
 */
export function checkLoadout(entries, getChess) {
  if (!isLoadoutEntries(entries)) return { error: 'BAD_MSG', detail: 'bad loadout entries' };
  const map = /** @type {Record<string, { skill?: number, module?: string }>} */ (entries);
  /** @type {Record<string, { skill: number, module: string|null }>} */
  const out = {};
  for (const id of Object.keys(map)) {
    const e = map[id];
    const base = typeof getChess === 'function' ? getChess(id) : null;
    if (!base || base.isGolden || base.visible === false || base.isHidden || base.isDiy || (base.baseId && base.baseId !== id)) {
      return { error: 'BAD_TARGET', detail: `unknown chess ${id}` };
    }
    const golden = base.goldenId ? getChess(base.goldenId) || null : null;
    const opt = loadoutOptions(base, golden);
    const skill = e.skill ?? opt.defaultSkill;
    if (skill == null || !opt.skills.includes(skill)) return { error: 'BAD_TARGET', detail: `skill ${e.skill} not available for ${id}` };
    if (e.module !== undefined && !golden) return { error: 'BAD_TARGET', detail: `${id} has no elite module` };
    const module = golden ? (e.module ?? opt.defaultModule) : null;
    if (golden && (module == null || !opt.modules.includes(module))) return { error: 'BAD_TARGET', detail: `module ${e.module} not available for ${id}` };
    if (skill === opt.defaultSkill && module === opt.defaultModule) continue;
    out[id] = { skill, module };
  }
  return { ok: true, loadout: out };
}

/**
 * The skill index / module a board chess fights with under a (checked) loadout (DESIGN §16 PlayerBattleInput units):
 * normal chess → `{ skillIndex, moduleId: null }` (normal chess have no module); elite → `moduleId` = uniEquipId or
 * 'none'. Chess the loadout does not mention use their defaults.
 * @param {Record<string, { skill: number, module: string|null }> | null | undefined} loadout
 * @param {ChessRecord | null | undefined} chess the piece's chess record (normal or golden)
 * @param {ChessLookup} getChess
 * @returns {{ skillIndex: number|null, moduleId: string|null }}
 */
export function resolveLoadout(loadout, chess, getChess) {
  if (!chess || typeof chess !== 'object') return { skillIndex: null, moduleId: null };
  const baseId = chess.baseId || chess.chessId || '';
  const base = chess.isGolden ? (getChess(baseId) || chess) : chess;
  const golden = chess.isGolden ? chess : null;
  const opt = loadoutOptions(base, chess.isGolden ? chess : (base.goldenId ? getChess(base.goldenId) || null : null));
  const e = loadout && Object.hasOwn(loadout, baseId) ? loadout[baseId] : null;
  const skillIndex = e && opt.skills.includes(e.skill) ? e.skill : opt.defaultSkill;
  let moduleId = null;
  if (golden) moduleId = e && /** @type {(string|null)[]} */ (opt.modules).includes(e.module) ? e.module : opt.defaultModule;
  return { skillIndex, moduleId };
}

/** One `room.loadout.ops` entry: `{ potential?: 1–6, cultivate?: 0–3 }`, at least one of them. */
const isOpsEntry = (/** @type {unknown} */ e) => isPlain(e) && Object.keys(e).length > 0 && Object.keys(e).every((k) => k === 'potential' || k === 'cultivate')
  && optional(isPotential)(e.potential) && optional(isCultivate)(e.cultivate);
/** Structural check of `room.loadout.ops` (0.2.2): a map of ≤ 256 charIds → `{ potential?, cultivate? }`. */
export const isLoadoutOps = (/** @type {unknown} */ v) => isMap(v, LOADOUT_LIMITS.ops, isId, isOpsEntry);

/**
 * The operators a player sets a potential / 练度 for (0.2.2): the charIds of the 干员调配 roster — the visible normal chess
 * (checkLoadout's targets; a hidden chess shares its visible twin's charId: 锡人, 耶拉 …) — and the owned 6★ 自选 picks
 * (data/backups.json `diy.ownedPool`). A PRESET (特许) operator the player does not own is set by hand (潜能 1, 未精英化:
 * the official 「未持有的特许按1潜」 and +0 %); a 补位 stand-in or a prototype pick takes neither.
 * @param {Record<string, ChessRecord>|null|undefined} chess data/chess.json
 * @param {{ diy?: { ownedPool?: unknown } | null } | null} [backups] data/backups.json
 * @returns {Set<string>}
 */
export function cultivationCharIds(chess, backups = null) {
  const out = new Set();
  for (const c of Object.values(chess && typeof chess === 'object' ? chess : {})) {
    if (c && !c.isGolden && !c.isDiy && c.visible !== false && !c.isHidden && (!c.baseId || c.baseId === c.chessId) && isId(c.charId)) out.add(c.charId);
  }
  for (const id of Array.isArray(backups?.diy?.ownedPool) ? backups.diy.ownedPool : []) if (isId(id)) out.add(id);
  return out;
}

/**
 * Semantic check + normalisation of `room.loadout.ops` (0.2.2) — strict like checkLoadout: an operator `isOperator` does
 * not know (cultivationCharIds) rejects the whole message. Entries equal to the defaults (潜能 6, 练度 3) are dropped, the
 * rest stored complete `{ potential, cultivate }`. `undefined` / `null` = no settings (`{}`).
 * @param {unknown} ops
 * @param {(charId: string) => boolean} isOperator
 * @returns {{ ok: true, ops: Record<string, { potential: number, cultivate: number }>, error?: undefined, detail?: undefined }
 *   | { ok?: undefined, ops?: undefined, error: 'BAD_MSG'|'BAD_TARGET', detail: string }}
 */
export function checkLoadoutOps(ops, isOperator) {
  if (ops == null) return { ok: true, ops: {} };
  if (!isLoadoutOps(ops)) return { error: 'BAD_MSG', detail: 'bad operator settings' };
  const map = /** @type {Record<string, { potential?: number, cultivate?: number }>} */ (ops);
  /** @type {Record<string, { potential: number, cultivate: number }>} */
  const out = {};
  for (const id of Object.keys(map)) {
    if (typeof isOperator !== 'function' || !isOperator(id)) return { error: 'BAD_TARGET', detail: `unknown operator ${id}` };
    const potential = map[id].potential ?? POTENTIAL_DEFAULT;
    const cultivate = map[id].cultivate ?? CULTIVATE_DEFAULT;
    if (potential === POTENTIAL_DEFAULT && cultivate === CULTIVATE_DEFAULT) continue;
    out[id] = { potential, cultivate };
  }
  return { ok: true, ops: out };
}

// ---- operator skins (时装, upstream 0.3.1 / 0.3.2 by hand): room.skins { skins } -------------------------------------

/**
 * `room.skins { skins }`: `skins` = `{ [charId]: skinId }` — the official outfit each operator wears (skin_table
 * `charSkins` key, `char_002_amiya@winter#1`), one entry per OPERATOR, so it covers the normal chess, its elite and a
 * 自选 slot fielding the same operator. Display only: no rule reads it (docs/rules/upstream.md 「오퍼레이터 스킨」).
 * Unlike room.loadout it is PUBLIC (Match.publicView().players[].skins, every unit's UnitInfo.skin): a teammate sees
 * your outfit when their page has the skin data — whether it draws it is the client's (the skin pack, the 「other
 * players' skins」 switch); the server never checks a skinId against an asset catalogue, an unknown one draws the
 * default model there.
 *
 * The wire refuses the whole map on a bad shape (a non-plain object, a key that is not an operator charId, a value
 * that is not a skinId, more than SKIN_LIMITS.entries pairs). Whether the room's content has the operator is
 * `checkSkinSelection`: that entry is dropped, the rest kept.
 */
export const SKIN_LIMITS = Object.freeze({
  // [ASSUMED·자료 없음: a wire ceiling, no official limit] the practical cap is the room's operator count
  // (checkSkinSelection drops the rest); 256 is above both seasons' operators together
  entries: 256, idLen: 64, charIdLen: 64,
});
/** A skinId. Not `isId`: a skin key carries `@` and `#` (`char_1012_skadi2@boc#4`). */
export const isSkinId = (/** @type {unknown} */ v) => typeof v === 'string' && v.length > 0 && v.length <= SKIN_LIMITS.idLen && /^[A-Za-z0-9_][A-Za-z0-9_@#+.\-]*$/.test(v);
/** An official operator charId, `char_<digits>_<token>` (a chess id such as `chess_char_1_01_a` is not one). */
const CHAR_ID = /^char_[0-9]+_[A-Za-z0-9_]+$/;
export const isCharId = (/** @type {unknown} */ v) => typeof v === 'string' && v.length <= SKIN_LIMITS.charIdLen && CHAR_ID.test(v);
/** Structural check of `room.skins.skins`: a plain object of ≤ SKIN_LIMITS.entries charId → skinId pairs. */
export const isSkinSelection = (/** @type {unknown} */ v) => isMap(v, SKIN_LIMITS.entries, isCharId, isSkinId);

const SKIN_OPS = new WeakMap();
/**
 * The operators a season's content has, as charIds: every chess record (hidden and golden share the base charId), the
 * 补位 stand-in bodies (`backups.units`) and the 自选 operators (`diy.ownedPool`, `diy.operators`).
 * @param {{ chess?: unknown, backups?: { units?: unknown, diy?: { ownedPool?: unknown, operators?: unknown } | null } | null }|null|undefined} data
 * @returns {Set<string>}
 */
export function operatorCharIds(data) {
  if (!data || typeof data !== 'object') return new Set();
  let ids = SKIN_OPS.get(data);
  if (ids) return ids;
  ids = new Set();
  const chess = isPlain(data.chess) ? data.chess : null;
  if (chess) for (const c of Object.values(chess)) if (isPlain(c) && isCharId(c.charId)) ids.add(c.charId);
  const backups = data.backups && typeof data.backups === 'object' ? data.backups : null;
  if (isPlain(backups?.units)) for (const id of Object.keys(backups.units)) if (isCharId(id)) ids.add(id);
  const diy = backups?.diy && typeof backups.diy === 'object' ? backups.diy : null;
  if (Array.isArray(diy?.ownedPool)) for (const id of diy.ownedPool) if (isCharId(id)) ids.add(id);
  if (isPlain(diy?.operators)) for (const id of Object.keys(diy.operators)) if (isCharId(id)) ids.add(id);
  SKIN_OPS.set(data, ids);
  return ids;
}

/**
 * A skin selection to store: the shape is `isSkinSelection` (a failure refuses the whole map); a charId `hasOperator`
 * rejects is dropped and the rest kept.
 * @param {unknown} skins
 * @param {(charId: string) => boolean} [hasOperator]
 * @returns {{ ok: true, skins: Record<string, string>, dropped: number, error?: undefined, detail?: undefined }
 *   | { ok?: undefined, skins?: undefined, dropped?: undefined, error: 'BAD_MSG', detail: string }}
 */
export function checkSkinSelection(skins, hasOperator) {
  if (!isSkinSelection(skins)) return { error: 'BAD_MSG', detail: 'bad skin selection' };
  const map = /** @type {Record<string, string>} */ (skins);
  /** @type {Record<string, string>} */
  const out = {};
  let dropped = 0;
  for (const id of Object.keys(map)) {
    if (typeof hasOperator === 'function' && !hasOperator(id)) { dropped++; continue; }
    out[id] = map[id];
  }
  return { ok: true, skins: out, dropped };
}

// ---- official UI themes (乌萨斯齐心团; docs/rules/ui.md 「우르수스 단결단 테마 HUD」): g.theme { theme } -----------------

/**
 * The official UI themes this server draws (public/js/ui/prefab/theme.js OFFICIAL_THEMES), by official skin id
 * (activity_table autoChessData.skinDataDict) → the seasons whose matches wear it: ac_n_iron is a 规程 skin
 * (maintainer decision 2026-11-15: 规程 only). '' is the default look and is not listed.
 */
export const UI_THEME_SEASONS = Object.freeze({ ac_n_iron: Object.freeze(['act3autochess']) });
/** A `g.theme` value: '' (the default look) or a listed theme id — anything else is refused, never read as ''. */
export const isUiThemeId = (/** @type {unknown} */ v) => v === '' || (typeof v === 'string' && Object.hasOwn(UI_THEME_SEASONS, v));
/**
 * The theme a seat wears in a match of `season`: `theme` when the season wears it, else '' (the default look).
 * @param {unknown} theme @param {unknown} season
 */
export function wornUiTheme(theme, season) {
  if (typeof theme !== 'string' || !theme || !Object.hasOwn(UI_THEME_SEASONS, theme)) return '';
  return UI_THEME_SEASONS[/** @type {keyof typeof UI_THEME_SEASONS} */ (theme)].includes(seasonOf(season)) ? theme : '';
}

// ---- operator ownership (干员持有, 0.2.0 补位): room.ownership { notOwned } -------------------------------------------

/**
 * `room.ownership { notOwned }`: the base chess ids the player marked as not owned on the 干员持有 screen (the
 * per-browser setting next to 干员调配; default: every operator owned ⇒ []). Such a chess keeps its identity (name,
 * bonds, 特质, tier, price, merge) and fights as its official stand-in (shared/standIn.js standInRecord). Structural
 * limit below; the semantic check (`checkNotOwned`) is LENIENT, unlike checkLoadout: an id that is not a droppable chess
 * (unknown, elite, PRESET / 自选, a stale id of another build) is dropped, never the whole list.
 */
export const OWNERSHIP_LIMITS = Object.freeze({ notOwned: 160 });
/** Structural check of `room.ownership.notOwned`: an array of ≤ 160 ids. */
const isNotOwnedList = (/** @type {unknown} */ v) => isList(v, OWNERSHIP_LIMITS.notOwned, isId);

/**
 * Semantic check + normalisation of a not-owned list against the game data: keeps the ids of droppable chess
 * (shared/standIn.js isDroppableChess — NORMAL base chess with a stand-in), deduplicated and sorted; drops the rest.
 * Used by the server (lobby, match) and by the client before it sends or imports a list.
 * @param {unknown} list `room.ownership.notOwned`
 * @param {(id: string) => unknown} getChess chess record lookup (a record of data/chess.json, or nothing)
 * @returns {{ ok: true, notOwned: string[], dropped: number, error?: undefined, detail?: undefined }
 *   | { ok?: undefined, notOwned?: undefined, dropped?: undefined, error: 'BAD_MSG', detail: string }}
 */
export function checkNotOwned(list, getChess) {
  if (!isNotOwnedList(list)) return { error: 'BAD_MSG', detail: 'bad notOwned list' };
  const ids = /** @type {string[]} */ (list);
  const keep = new Set();
  for (const id of ids) {
    const c = typeof getChess === 'function' ? /** @type {ChessRecord | null | undefined} */ (getChess(id)) : null;
    if (c && c.chessId === id && isDroppableChess(c)) keep.add(id);
  }
  const notOwned = [...keep].sort();
  return { ok: true, notOwned, dropped: ids.length - notOwned.length };
}

// ---- 自选编队 (0.2.0 DIY): room.diy { picks } ------------------------------------------------------------------------

/**
 * `room.diy { picks }`: the player's 自选编队 — `{ [slotBaseId]: { charId, skillIndex?, uniEquipId? } | null }` for the
 * season's DIY slots (data/backups.json `diy.slots`: 盟约 two at tier 5 and two at tier 6, 规程 six of each; shared/diy.js
 * — 规程 fields only the ones its 确定自选编队 step chooses, server/match/match/diyChoose.js). An out-of-match setting
 * like 干员持有: stored per session / seat, a match takes the picks its seat had at its start. Structural limit below
 * (room for more slots in a later season); the semantic check (`checkDiyPicks`) is LENIENT, like checkNotOwned: an
 * illegal pick — not a pick of the slot's tier, an operator without a kit, a prototype off its locked skill, an unknown
 * skill / module, the same operator twice in a tier, an owned operator in a second slot, an unknown slot — is dropped,
 * never the whole roster; only malformed input is BAD_MSG.
 */
export const DIY_LIMITS = Object.freeze({ slots: 12 });
const isDiyPickWire = (/** @type {unknown} */ p) => p === null || (isPlain(p) && isId(p.charId)
  && nullable((v) => isInt(v, 0, 9))(p.skillIndex) && nullable(isId)(p.uniEquipId));
/** Structural check of `room.diy.picks`: a map of ≤ 12 slot ids → a pick `{ charId, skillIndex?, uniEquipId? }` or null. */
const isDiyPicks = (/** @type {unknown} */ v) => isMap(v, DIY_LIMITS.slots, isId, isDiyPickWire);

/**
 * Semantic check + normalisation of a 自选 roster against the game data (`{ chess, backups }` or a sim DataSource) and
 * the kit registry (`kitted`: server/sim/content/kits/index.js KITTED_CHARS — an operator without a kit is never fielded):
 * the slots are taken in data order (tier 5, then tier 6), and each pick is kept when the roster so far plus it still
 * passes shared/diy.js validateDiyPicks — so the result always passes it, and of two picks that clash (one owned operator
 * in two slots, one operator twice in a tier) the first slot keeps it. Kept picks are complete
 * (`{ charId, skillIndex, uniEquipId }`: a prototype's locked selection, uniEquipId null = no module).
 * @param {unknown} picks `room.diy.picks`
 * @param {{ data: DiyData | null, kitted?: Iterable<string>|((id: string) => boolean)|null }} opts
 * @returns {{ ok: true, picks: Record<string, { charId: string, skillIndex: number, uniEquipId: string|null }>, dropped: number,
 *     error?: undefined, detail?: undefined }
 *   | { ok?: undefined, picks?: undefined, dropped?: undefined, error: 'BAD_MSG', detail: string }}
 */
export function checkDiyPicks(picks, { data, kitted = null } = { data: null }) {
  if (!isDiyPicks(picks)) return { error: 'BAD_MSG', detail: 'bad 自选 picks' };
  const map = /** @type {Record<string, unknown>} */ (picks);
  const slots = diySlotIds(data);
  /** @type {Record<string, { charId: string, skillIndex: number, uniEquipId: string|null }>} */
  const kept = {};
  let dropped = 0;
  for (const id of Object.keys(map)) if (map[id] != null && !slots.includes(id)) dropped++;
  for (const slotId of slots) {
    const pick = Object.hasOwn(map, slotId) ? map[slotId] : null;
    if (pick == null) continue;
    const res = validateDiyPicks({ ...kept, [slotId]: pick }, { data, kitted });
    if ('ok' in res) kept[slotId] = res.picks[slotId];
    else dropped++;
  }
  return { ok: true, picks: kept, dropped };
}

// ---- unit stats (user playtest #4 item 7): m.unitStats units and the browser battle's live stats ---------------------

/**
 * Attack interval (s) of a stats object: its own `interval`, else bat × 100 / aspd (null without an attack time).
 * @param {StatsIn} x
 */
const intervalOf = (x) => {
  if (finite(x.interval) > 0) return round2(finite(x.interval));
  const bat = finite(x.bat, 0);
  const aspd = finite(x.aspd, 100) > 0 ? finite(x.aspd, 100) : 100;
  return bat > 0 ? round2((bat * 100) / aspd) : null;
};
/** A stats object as unitStatsEntry reads it (numbers by name, `flags.silence`). @typedef {{ flags?: { silence?: unknown } | null, [stat: string]: unknown }} StatsIn */
const statView = (/** @type {StatsIn} */ x) => ({
  maxHp: Math.round(finite(x.maxHp)), atk: Math.round(finite(x.atk)), def: Math.round(finite(x.def)), res: round1(finite(x.res)),
  interval: intervalOf(x), blockCnt: Math.max(0, Math.round(finite(x.blockCnt))), moveSpeed: round2(finite(x.moveSpeed)),
});

/**
 * The detail card's stats of a sim unit (server/sim/units.js Unit): its effective stats `s` (the aggregated `unit.s`,
 * or the last ones the sim computed) next to its own numbers — `unit.base` with its 练度 factor (`unit.cultMul`,
 * 0.2.2: part of the operator's own numbers, as on the record cards; no buffs) — max HP, ATK, DEF, RES, attack interval
 * (s), block, move speed — rounded for display (the sim keeps floats), plus the current HP. The shape of the
 * `m.unitStats` units (Match.unitStats: what the board's units start their next battle with) and of the browser
 * runner's live battle stats (public/js/battle/runner.js unitStats). An ally with a range also carries `range`: the grid
 * (`[dRow, dCol]`, facing RIGHT) it attacks with now — a running skill's range, rangeExtend included, not a kit's
 * target-selection grid (the sim's `unit.liveRangeGrid`, Battle._refreshRange; community report E1 after 0.1.0: 烛煌
 * S3's 4-11 never reached the card). `dir`: the unit's facing now (UP / RIGHT / DOWN / LEFT; UnitInfo.dir is the facing
 * at send time and the snapshot tuples carry none) — the detail card's range overlay rotates by it (GitHub PR #281).
 * An operator also carries `cost`: down, what its next deployment costs now (the sim's `Unit.cardCost`), else its own cost —
 * the official card shows the redeployment cost on a 倒地干员 (PRTS 卫戍协议/帮助 §作战阶段 单位部署).
 * @param {{ id?: number, uid?: number|null, defId?: string, side?: string, kind?: string, hp?: number, alive?: boolean, base?: StatsIn | null, cardCost?: number,
 *   cultMul?: Parameters<typeof cultivatedStats>[1], liveRangeGrid?: unknown, dir?: string } | null} u
 * @param {StatsIn | null} [s] aggregated stats (missing ⇒ the base)
 * @returns {{ id: number|null, uid: number|null, defId: string|null, hp: number, alive: boolean, maxHp: number, atk: number,
 *   def: number, res: number, interval: number|null, blockCnt: number, moveSpeed: number,
 *   base: { maxHp: number, atk: number, def: number, res: number, interval: number|null, blockCnt: number, moveSpeed: number, cost?: number },
 *   cost?: number, range?: Array<[number, number]>, dir?: string, silenced: boolean }}
 */
export function unitStatsEntry(u, s = null) {
  const own = u && u.base && typeof u.base === 'object' ? u.base : {};
  const base = u && u.cultMul ? cultivatedStats(own, u.cultMul) : own;
  const cur = s && typeof s === 'object' ? s : base;
  const range = u?.side !== 'enemy' && Array.isArray(u?.liveRangeGrid)
    ? u.liveRangeGrid.filter((p) => Array.isArray(p) && Number.isInteger(p[0]) && Number.isInteger(p[1])).map((p) => /** @type {[number, number]} */ ([p[0], p[1]]))
    : null;
  const ownCost = u?.kind === 'op' && Number.isFinite(own.cost) ? Number(own.cost) : null;
  return {
    id: Number.isInteger(u?.id) ? /** @type {{ id: number }} */ (u).id : null,
    uid: Number.isInteger(u?.uid) ? /** @type {{ uid: number }} */ (u).uid : null,
    defId: typeof u?.defId === 'string' ? u.defId : null,
    hp: Math.max(0, Math.round(finite(u?.hp))),
    alive: u?.alive !== false,
    ...statView(cur),
    ...(ownCost != null ? { cost: u?.alive === false && Number.isFinite(u.cardCost) ? Number(u.cardCost) : ownCost } : {}),
    base: { ...statView(base), ...(ownCost != null ? { cost: ownCost } : {}) },
    ...(range ? { range } : {}),
    ...(isDir(u?.dir) ? { dir: /** @type {{ dir: string }} */ (u).dir } : {}),
    // the enemy card greys a SILENCE-format line (折射) from this; absent flags ⇒ not silenced
    silenced: !!(cur.flags && cur.flags.silence),
  };
}


/** A move's `from` / `to`: a board tile, a hand slot or a 装备区 slot. @param {{ area?: unknown, row?: unknown, col?: unknown, idx?: unknown }|null|undefined} v */
const target = (v) => {
  if (!v || typeof v !== 'object') return false;
  if (v.area === 'board') return isInt(v.row, 0, GEO.ROWS - 1) && isInt(v.col, 0, GEO.COLS - 1);
  if (v.area === 'hand') return isInt(v.idx, 0, GEO.HAND_SIZE - 1);
  // 规程's 装备区 (the five visible temp slots; the server refuses it outside that season)
  if (v.area === 'temp') return isInt(v.idx, 0, GEO.TEMP_SIZE - 1);
  return false;
};

/**
 * One message's fields: a checker per field, and the fields that may be absent.
 * @typedef {{ $optional?: string[], [field: string]: ((v: any) => boolean) | string[] | undefined }} C2SSpec (any: each one-line checker below narrows its wire value itself; validateC2S calls it as a Check)
 */
/** @type {Record<string, C2SSpec>} */
export const C2S = {
  // session & lobby
  hello: { name: (v) => isStr(v, NAME_MAX_LEN) && v.trim().length > 0, token: (v) => v == null || isStr(v, 64), version: (v) => v == null || isInt(v, 0, 1e6),
    noReplace: isBool, claimAt: (v) => isNum(v, 0, Number.MAX_SAFE_INTEGER), takeover: isBool,
    // the browser id the server issued in an earlier welcome (server/local-moderation.js; an unknown value gets a new one)
    bid: (v) => isStr(v, 64),
    $optional: ['token', 'version', 'noReplace', 'claimAt', 'takeover', 'bid'] },
  ping: { c: (v) => typeof v === 'number' && Number.isFinite(v) },
  // `ruleset`: the room's 규칙 모드 preset (shared/ruleset.js; absent = the default, classic); `custom`: the settings of
  // the custom preset (sanitizeCustom; ignored by the other presets); `size`: a co-op room's seat count (ROOM_SIZES; absent
  // = 4, 8 = the 8-player mode — server/lobby.js); `season`: the 卫戍协议 season (shared/seasons.js; absent = the default;
  // the server refuses one it does not offer); `grade`: a solo room's 规程等级 in a season with them (shared/constants.js
  // MAX_GRADE; absent = the first grade of `difficulty`; refused in any other room); `public`: a co-op room on the
  // public room list (server/lobby.js 「공개방」; absent = private, true in a solo room is refused); `ascension`: a 临界
  // room's step (shared/constants.js MAX_ASCENSION; absent = the first; refused in any other room — server/lobby.js 「临界」),
  // `ascensionOpen` the host's unlocked steps (1..n) its page counted (the guests see them; never checked)
  'room.create': { mode: (v) => v === 'solo' || v === 'coop', difficulty: (v) => DIFFICULTIES.includes(v), ruleset: isRulePreset,
    custom: isCustomWire, size: isRoomSize, season: isSeasonId, grade: isGrade, public: isBool, ascension: isAscensionStep,
    ascensionOpen: isAscensionStep, $optional: ['ruleset', 'custom', 'size', 'season', 'grade', 'public', 'ascension', 'ascensionOpen'] },
  'room.join': { code: (v) => isStr(v, ROOM_CODE_LEN + 2) && /^[A-Za-z0-9]+$/.test(v) },
  'room.leave': {},
  'room.ready': { ready: isBool },
  // `grade` as in room.create (a graded room: absent = the first grade of `difficulty`); `ascension` as in room.create (a
  // 临界 room: absent = its step stays; the difficulty stays 终极模拟), `ascensionOpen` as in room.create (absent = it stays)
  'room.setDifficulty': { difficulty: (v) => DIFFICULTIES.includes(v), grade: isGrade, ascension: isAscensionStep, ascensionOpen: isAscensionStep,
    $optional: ['grade', 'ascension', 'ascensionOpen'] },
  // 규칙 모드 (host, before the match; server/lobby.js setRuleset): room.state.ruleset; `custom` as in room.create
  'room.setRuleset': { preset: isRulePreset, custom: isCustomWire, $optional: ['custom'] },
  // the co-op room option 「AI 队友最后选择」 (GitHub #338; host, before the match): the strategy and 机变 drafts order every
  // human seat before every AI seat (server/match/match/phases.js humansFirst); room.state.aiPicksLast
  'room.setAiPicksLast': { on: isBool },
  // the host switches a co-op room between 4 and 8 seats before the match (server/lobby.js header)
  'room.setSize': { size: isRoomSize },
  'room.addBot': {},
  'room.removeBot': { seat: (v) => isInt(v, 0, LARGE_SEATS - 1) },
  // the host removes another human before the match (server/lobby.js kick; community report #17); playerId = the one the
  // host confirmed — a seat that changed hands meanwhile is refused
  'room.kick': { seat: (v) => isInt(v, 0, LARGE_SEATS - 1), playerId: isId },
  'room.start': {},
  // operator loadout (DESIGN §16): stored per session/seat; accepted until the match leaves INFO_CHECK — `ops` (0.2.2):
  // the per-operator 潜能 / 练度 (absent = none set: every operator at 潜能 6, 精英2 Lv.60)
  // (`season` on these three: the 卫戍协议 season whose settings they are, absent = the default — server/lobby.js settingsOf)
  'room.loadout': { entries: isLoadoutEntries, ops: isLoadoutOps, season: isSeasonId, $optional: ['ops', 'season'] },
  // operator ownership (干员持有, 0.2.0 补位): stored per session / seat; a match takes the list its seat had when it
  // started (an out-of-match setting — during a match it is stored for the next one: ROOM_STARTED)
  'room.ownership': { notOwned: isNotOwnedList, season: isSeasonId, $optional: ['season'] },
  // 自选编队 (0.2.0 DIY): the player's DIY slot picks; stored per session / seat like room.ownership (a match takes the
  // picks its seat had when it started; during a match they are stored for the next one: ROOM_STARTED)
  'room.diy': { picks: isDiyPicks, season: isSeasonId, $optional: ['season'] },
  // 名片干员 (after upstream 0.3.3): the operator on the player's waiting-room seat card, '' for none (server/lobby.js
  // cardCharIds checks it against the data); cosmetic, stored per session / seat, any phase
  'room.card': { charId: (v) => v === '' || isId(v) },
  // operator skins (docs/rules/upstream.md 「오퍼레이터 스킨」): the outfit each operator wears; PUBLIC and display only,
  // so — unlike the loadout — accepted in any phase and handed to a running match at once; not per season
  'room.skins': { skins: isSkinSelection },
  // spectator seats (remake feature, community report #26; MAX_SPECTATORS): take one of a co-op room's spectator seats —
  // in its lobby or while its match runs — never a player seat; the host frees one by playerId (the spectator gets
  // room.closed { reason: 'kicked' }). room.leave / g.leave leave a spectator seat like a player seat.
  'room.spectate': { code: (v) => isStr(v, ROOM_CODE_LEN + 2) && /^[A-Za-z0-9]+$/.test(v) },
  'room.removeSpectator': { playerId: isId },
  // the host moves another Doctor of the room's lobby to a free spectator seat (server/lobby.js header 「Spectator
  // seats」); playerId = the one the host confirmed, as room.kick
  'room.moveToSpectator': { seat: (v) => isInt(v, 0, LARGE_SEATS - 1), playerId: isId },
  // the host picks how many spectator seats the room has (server/lobby.js header)
  'room.setSpectatorSeats': { seats: (v) => SPECTATOR_SEATS.includes(v) },
  // a spectator asks for the next free player seat, or takes that back (server/lobby.js header 「Seat reservation」)
  'room.reserveSeat': { on: isBool },
  // 대기실 호출 (server/lobby.js header 「Room nudge」): every member (player or spectator seat) says whether its page is
  // hidden, in the lobby and during a match; the host calls back a seated Doctor whose page has been hidden for
  // ROOM_AWAY_MS — the confirmed player, as room.kick — before the match, once per NUDGE_COOLDOWN_MS per Doctor
  'room.presence': { hidden: isBool },
  'room.nudge': { seat: (v) => isInt(v, 0, LARGE_SEATS - 1), playerId: isId },
  // a seated Doctor votes to move the host, whose page has been hidden for ROOM_AWAY_MS, to a spectator seat
  // (server/lobby.js header 「Away host」); playerId = the host the Doctor saw
  'room.voteHostAway': { playerId: isId },
  // 공개방 (server/lobby.js header 「공개방」): the host puts a co-op room on the public room list or takes it off (any
  // phase), and turns its auto start on (a public room only) or off; the 연합 매칭 screen subscribes to lobby.rooms while
  // it is open (`z`: the page reads the list as a binary frame, deflate-raw JSON — server/net.js deflateFrame)
  'room.setPublic': { on: isBool },
  'room.setAutoStart': { on: isBool },
  'lobby.watchRooms': { on: isBool, z: isBool, $optional: ['z'] },
  // 랜덤 매칭 (server/matchmaking.js): the per-difficulty co-op queue of four (`size` 8: of eight); queue = alone,
  // unqueue leaves, queueAccept answers room.matchFound (a group, or a public room's offer), queueVote proposes
  // 「바로 시작」 in an 8-player queue of five or more (its vote is answered with queueAccept). A room no longer queues
  // (room.queueRoom is gone, maintainer decision 2026-11-20: a public room takes its place).
  // The custom 규칙 모드 never queues (maintainer decision 2026-10-18): room.queue takes the queue presets only (a quick
  // player may be offered a custom public room). `season`: the 卫戍协议 season's queue (absent =
  // the default; maintainer decision 2026-11-01: every season has queues of its own). A season's queue presets are
  // shared/ruleset.js seasonQueuePresets: a 临界 queue waits for a public room (matchmaking.js 「临界」)
  // quick: 快速匹配, any ruleset and size of the difficulty (server/matchmaking.js header; ruleset / size are then ignored)
  // anySeason: the public rooms of every season are candidates, the queue stays `season`'s (matchmaking.js 「공개방」)
  'room.queue': { difficulty: (v) => DIFFICULTIES.includes(v), ruleset: isQueuePreset, size: isRoomSize, quick: isBool, season: isSeasonId, anySeason: isBool,
    $optional: ['ruleset', 'size', 'quick', 'season', 'anySeason'] },
  'room.unqueue': {},
  'room.queueAccept': { accept: isBool },
  'room.queueVote': {},

  // match
  'g.infoReady': {},
  // the briefing's 重新抽取 vote (server/match/match/phases.js maybeEndInfo): ready OR reroll; `cancel: true` takes a
  // reroll vote back while the vote is open
  'g.infoReroll': { cancel: isBool, $optional: ['cancel'] },
  // 规程 solo's briefing (server/match/match/phases.js pickBondGroup): the core bond group that plays, 0 = left, 1 = right
  // (m.public bondGroups); again while the seat is not ready
  'g.bondGroup': { idx: (v) => isInt(v, 0, 1) },
  // the in-match 重新开始 vote (server/match/match/restart.js): propose it, answer it, or the proposer takes it back
  'g.restart': { op: (v) => v === 'propose' || v === 'yes' || v === 'no' || v === 'cancel',
    target: (v) => v === 'restart' || v === 'room', $optional: ['target'] },
  'g.band': { bandId: isId },
  'g.bandSkip': {},
  // the strategy highlighted in the draft screen (user playtest #4 item 4): a turn that runs out takes it while it is
  // free (Match.timeoutBand); absent / null clears it
  'g.bandFocus': { bandId: nullable(isId), $optional: ['bandId'] },
  // 确定自选编队 (规程 only, server/match/match/diyChoose.js): the 自选 slots of the seat's 自选编队 it brings into this
  // match (the whole choice, replacing the last one; at most GameData.diyChoose.perTier of each tier — 2 + 2), and the
  // seat's 准备就绪 (`cancel: true` = 取消准备, which unlocks the choice again)
  'g.diyChoose': { slots: (v) => isList(v, DIY_LIMITS.slots, isId) },
  'g.diyReady': { cancel: isBool, $optional: ['cancel'] },
  'g.buy': { slot: (v) => isInt(v, 0, 15) },
  'g.refresh': {},
  'g.freeze': {},
  'g.levelUp': {},
  'g.sell': { uid: isUid },
  // dir: the facing chosen on the deploy wheel for a board target (absent ⇒ RIGHT; the piece's own tile ⇒ re-orient)
  'g.move': { uid: isUid, to: target, dir: isDir, $optional: ['dir'] },
  // replaceUid: with both of the target's slots used, the equipped item the replace dialog picked (research 09 §1.2
  // UseEquipUp.unloadInstId; absent ⇒ the oldest; not one of the target's items ⇒ BAD_TARGET)
  'g.equip': { itemUid: isUid, targetUid: isUid, replaceUid: nullable(isUid), $optional: ['replaceUid'] },
  'g.art': { itemUid: isUid, row: (v) => isInt(v, 0, GEO.ROWS - 1), col: (v) => isInt(v, 0, GEO.COLS - 1), dir: isDir, $optional: ['dir'] },
  'g.destroy': { uid: isUid },
  // 规程's active 指令 (server/match/match/bandSkill.js): the strategy's current stage names its target — none (点击使用),
  // an own operator `uid`, a 调度中心 `slot`, or a tile of the own field `row` + `col` (board coordinates); a field the
  // stage does not ask for is BAD_TARGET
  'g.bandSkill': {
    uid: isUid, slot: (v) => isInt(v, 0, 15), row: (v) => isInt(v, 0, GEO.ROWS - 1), col: (v) => isInt(v, 0, GEO.COLS - 1),
    $optional: ['uid', 'slot', 'row', 'col'],
  },
  'g.reward': { idx: (v) => isInt(v, 0, 5) },
  // idx up to 11: an 8-player 机变 draft holds 12 cards (GameData.spDraftCards); the server checks it against the draft
  'g.choice': { idx: (v) => isInt(v, 0, 11), choiceId: isId, $optional: ['choiceId'] },
  // 临界: draw the three relics of the open pick `choiceId` again (server/match/match/ascension.js rerollRelics)
  'g.reroll': { choiceId: isId },
  'g.surrender': { fieldId: isId, battleId: (v) => isStr(v, 256) && v.length > 0,
    op: (v) => ['propose', 'yes', 'no', 'cancel'].includes(v) },
  'g.ready': { ready: isBool },
  // `set`: 'user' pictures (shared/emote-art.js), missing = official
  'g.emote': { id: (v) => EMOTES.includes(v), set: optional((v) => /** @type {readonly unknown[]} */ (EMOTE_SETS).includes(v)) },
  // playerId: the player tapped in the team panel (a 联防 / boss pair field shows two) — what an eliminated viewer or a
  // spectator seat follows from then on (Match.watchPref; community report of 2026-10-06, item 56)
  'g.watch': { fieldId: (v) => isStr(v, 32), playerId: isId, $optional: ['playerId'] },
  'g.autoplay': { on: isBool },
  // solo pause (official PauseUp / ResumeUp, DESIGN §14): freezes the running battle (field clock, deadlines, the
  // browser's local runner) — solo matches only (co-op ⇒ WRONG_PHASE), only while a battle runs; m.public.paused
  'g.pause': { on: isBool },
  // the official UI theme the player's page wears ('' = the default look; UI_THEME_SEASONS): PUBLIC as m.public
  // players[].theme, display only, any phase (server/match/match/intents.js setUiTheme); an unknown id is BAD_MSG
  'g.theme': { theme: isUiThemeId },
  // the stats the own board's units start their next battle with (user playtest #4 item 7; prep phases): answered by
  // the push m.unitStats { seq, round, units: [unitStatsEntry] }; `seq` is echoed so the client keeps the newest answer
  'g.unitStats': { seq: (v) => isInt(v, 0, 2 ** 31), $optional: ['seq'] },
  'g.leave': {},

  // client-side combat (DESIGN §14): the authoritative client of a field reports its battle; a 联防 field adds
  // `left` = { [leakerId]: its enemies still standing (unspawned, alive, or through again) } (server/sim/spec.js
  // uniteLeft; maintainer playtest #6 item 7 — the leakers' live counter). `resolved` = the HUD capsule's numerator: the
  // field's own scheduled enemies that were knocked out **or leaked** (official: 漏一个 1/3, 打死一个 2/3,
  // 打死会分裂的 3/3 — Battle.leakedInTotal; runtime splits / summons stay out of both parts of the capsule).
  // A boss / hidden field adds `leaksBy` = { [playerId]: the cumulative LP the enemies that reached that player's goal
  // cost } — `leaks` minus its sum is the leader's own "扣除目标生命" effects; the server holds the b.result's leaked lists
  // to it (Match._bossLeaksAgree)
  'b.progress': {
    battleId: isId, gt: (v) => isNum(v, 0, 1e5), killed: (v) => isInt(v, 0, 1e5), total: (v) => isInt(v, 0, 1e5),
    resolved: (v) => isInt(v, 0, 1e5),
    leaks: (v) => isNum(v, 0, 1e6), bossDmg: (v) => isNum(v, 0, BIG),
    by: (v) => isMap(v, RESULT_LIMITS.players, isId, (x) => isNum(x, 0, BIG)), done: isBool,
    left: (v) => isMap(v, RESULT_LIMITS.players, isId, (x) => isInt(x, 0, 1e5)),
    leaksBy: (v) => isMap(v, RESULT_LIMITS.players, isId, (x) => isNum(x, 0, 1e6)),
    // a boss / hidden field: each player's operators against the leader (spec.js bossTopUnits: `s` their whole leader
    // damage, `r` their best BOSS_TOP_ROWS pieces as [chess id, damage]) — sent only when it changed since the authority's
    // previous report (the server keeps the last one: f.bossTop). A bare chess id is what a page from before the leader
    // ranking's operator rows sent: still accepted, so its b.progress is not refused, and ignored (reports.js)
    top: (v) => isMap(v, RESULT_LIMITS.players, isId, (x) => isId(x) || isBossTopRows(x)),
    // a boss / hidden pair field: the partner's units (not the authority's own) as shared/roundDamage.js packUnitDamage
    // rows, for the partner's round damage panel (b.unitDmg) — every 0.5 s while they change, and in the last report. A page
    // from before it sends none: the partner's panel then reads its own replica
    units: (v) => isMap(v, RESULT_LIMITS.players, isId, (x) => isList(x, RESULT_LIMITS.unitStats, isUnitDamageRow)),
    $optional: ['resolved', 'leaks', 'bossDmg', 'by', 'done', 'left', 'leaksBy', 'top', 'units'],
  },
  'b.result': { battleId: isId, result: isBattleResult },

  // ---- room chat (server/local-patch.js): room.chat { text } → room.chat { seq, playerId, name, text, at, faction, kind?,
  // spectator? }; room.chatlog { lines } (the recent lines, to a member who joins or resyncs). room.chatFaction { faction }
  // → room.factions { factions: { [playerId]: factionId } } (all members, whenever it changes, and to whoever joins);
  // cleared when the match ends.
  // the server trims a line to CHAT_MAX_LEN code points (UTF-16 ×2 here, plus room for whitespace it collapses)
  'room.chat': { text: (v) => isStr(v, CHAT_MAX_LEN * 4) },
  'room.chatFaction': { faction: (v) => !!chatFaction(v) },
  // ---- 콘솔 모드 (server/local-console.js consoleIntent checks who may send them: a console match's player, or any player in
  // local debug mode; room.setConsole is a solo room's, before its match → room.state `console`)
  'room.setConsole': { on: (v) => typeof v === 'boolean' },
  'con.funds': { on: (v) => typeof v === 'boolean' },
  'con.bandUnlimited': { on: (v) => typeof v === 'boolean' },
  'con.end': { to: (v) => v === 'lobby' || v === 'result', victory: (v) => typeof v === 'boolean', $optional: ['victory'] },
  'con.addDiy': {
    charId: (v) => typeof v === 'string' && /^char_[A-Za-z0-9_]{1,40}$/.test(v),
    tier: (v) => v === 5 || v === 6,
    golden: (v) => typeof v === 'boolean',
    skill: (v) => Number.isInteger(v) && v >= 0 && v <= 2,
    module: (v) => typeof v === 'string' && /^[A-Za-z0-9_\-]{1,64}$/.test(v),
    $optional: ['golden', 'skill', 'module'],
  },
  'con.addChess': {
    chessId: (v) => typeof v === 'string' && /^chess_[A-Za-z0-9_]{1,60}$/.test(v),
    golden: (v) => typeof v === 'boolean',
    $optional: ['golden'],
  },
  'con.addItem': {
    itemId: (v) => typeof v === 'string' && /^[A-Za-z0-9_]{1,80}$/.test(v),
    golden: (v) => typeof v === 'boolean',
    $optional: ['golden'],
  },
  'con.addEnemy': {
    enemyKey: (v) => typeof v === 'string' && /^enemy_[A-Za-z0-9_]{1,60}$/.test(v),
    count: (v) => Number.isInteger(v) && v >= 1 && v <= 20,
    $optional: ['count'],
  },
  'con.clearEnemies': { enemyKey: (v) => typeof v === 'string' && /^enemy_[A-Za-z0-9_]{1,60}$/.test(v), $optional: ['enemyKey'] },
  'con.jumpRound': { round: (v) => Number.isInteger(v) && v >= 1 && v <= 99 },
  'con.presetBoard': {
    bondId: (v) => typeof v === 'string' && /^[A-Za-z0-9_]{1,40}$/.test(v),
    layers: (v) => /** @type {readonly unknown[]} */ (DEBUG_LAYER_LEVELS).includes(v),
    $optional: ['bondId'],
  },
  'con.setBoss': {
    final: (v) => typeof v === 'string' && /^boss_[A-Za-z0-9_]{1,40}$/.test(v),
    hidden: (v) => typeof v === 'string' && /^boss_[A-Za-z0-9_]{1,40}$/.test(v),
    $optional: ['final', 'hidden'],
  },
  'con.setLayers': {
    bondId: (v) => typeof v === 'string' && /^[A-Za-z0-9_]{1,40}$/.test(v),
    layers: (v) => Number.isInteger(v) && v >= 0 && v <= 99999,
  },
  'con.resetLayers': {},
  // ---- feedback: the settlement screen's 피드백 보내기 (server/local-feedback.js checks the sender, cleans the text and stores it
  // in its inbox); welcome `feedback: true` while the inbox is on, `feedbackIssues` (a repository's issue list) while
  // reports sent with `public` become issues there (server/feedback-relay.js)
  'fb.send': {
    id: (v) => typeof v === 'string' && /^[a-z0-9]{8}$/.test(v),
    kind: (v) => /** @type {readonly unknown[]} */ (FEEDBACK_KINDS).includes(v),
    text: (v) => isStr(v, FEEDBACK_TEXT_MAX * 2) && v.trim().length > 0,
    diag: (v) => isStr(v, FEEDBACK_DIAG_MAX),
    battles: (v) => isStr(v, FEEDBACK_BATTLES_MAX) && /^[A-Za-z0-9+/]*={0,2}$/.test(v),
    match: (v) => isStr(v, 32) && /^[a-z0-9-]*$/.test(v),
    public: (v) => v === true,
    $optional: ['diag', 'battles', 'match', 'public'],
  },
};

// Server → client message types (documentation + client dispatch table keys).
export const S2C = [
  // pong { c, s, n }: a socket's first pong also carries `seasons` (the season ids rooms may name) when the server offers
  // several (Lobby.connectInfo: before any hello, for the title's season picker)
  'welcome', 'ok', 'error', 'pong',
  'room.state', 'room.closed',
  // room.nudged { by } — to the Doctor the host called back (server/lobby.js 「Room nudge」): `by` = the host's name;
  // public/js/ui/roomNudge.js alerts by the title, a sound and a system notification. `reason` 'seated' (a reservation
  // seated the hidden page), 'spectated' (the host's room.moveToSpectator) and 'voted' (the away host moved by the
  // room's vote, room.voteHostAway) pick other alerts
  'room.nudged',
  // 랜덤 매칭: room.queueState { queued, difficulty, ruleset, size, season, anySeason?, count?, waitedMs?, reason? } · room.matchFound
  // { difficulty, ruleset, size, season, players, accepted, mine, inMs, room? } (`room`: a public room's offer,
  // { code, host: { name, no }, ruleset: { preset }, custom?, size, seats }) · lobby.queueCounts { counts: { [ruleset]:
  // { [difficulty]: n } }, counts8: the same for the 8-player queues, seasons?: { [season]: { counts, counts8 } } of the
  // other offered seasons, rooms: { [season]: n } the public rooms in LOBBY } (the waiting Doctors of every queue,
  // server/matchmaking.js) · lobby.rooms { rooms: [{ code, season?, host: { name, no }, difficulty, ruleset: { preset },
  // custom?, size, seats: [{ kind: 'human'|'bot'|'empty', host?: true, card?, skin? }], state: 'lobby'|'match', round?,
  // spectators, spectatorSeats, since }] } (the public room list, to the sessions of lobby.watchRooms — server/lobby.js
  // 「공개방」; to a watcher that subscribed with `z`, the binary frame of this JSON compressed with deflate-raw)
  'room.queueState', 'room.matchFound', 'lobby.queueCounts', 'lobby.rooms',
  // m.public: a broadcast after the match's first is a delta (`delta: true`, mergePublic); a one-to-one m.public (a
  // reconnect / resync, a spectator taking a seat) and the match's final broadcast are whole
  'm.public', 'm.private', 'm.field', 'm.toast', 'm.ticker', 'm.emote', 'm.result',
  // m.layer { playerId, bondId, add } — the player's own bond layer gain in ROUND_START / SP_DRAFT / PREP (upstream #482:
  // the layer-up sound); live only, never replayed on a resync
  'm.layer',
  // m.trait { uid, fx } — 规程: the player's own piece `uid` ran a 特质 in the preparation (获得时, 进入休整期时 …): its effect
  // prefab `fx` (map_v079_buff0N, shared/traitFx.js) over it; live only, never replayed on a resync
  'm.trait',
  // m.unitStats { seq, round, units: [unitStatsEntry] } — the answer to g.unitStats (the requester only)
  'm.unitStats',
  // m.roundDmg { round, units: [[uid, dmg, heal, phys, arts, true, elemental], …] } — the round damage panel's settled numbers (server/match/match/
  // settle.js _sendRoundDamage), to the player whose pieces they are; sent again on a resync
  'm.roundDmg',
  // client-side combat (DESIGN §14): b.start { battleId, fieldId, kind, spec, authoritative, startAt, serverNow, elapsed,
  // speed, watch?, aside? (a resync while another field is watched: the own battle, kept off screen) } · b.pool { hp, max, teamLp, acked: { [fieldId]: cumulative boss damage counted },
  // gt: { [fieldId]: game s its authority has simulated (client-run fields only) } } ·
  // b.end { battleId, fieldId, reason } ·
  // b.unitDmg { battleId, units: m.roundDmg's rows } — to a human of a boss / hidden field whose browser runs only a display
  // replica of it: the numbers of whoever runs the battle, for the round damage panel (bossRounds.js _sendUnitDamage)
  'b.start', 'b.pool', 'b.end', 'b.unitDmg',
  // server-run combat streaming (legacy / SP_COMBAT=server only)
  'b.snap', 'b.ev',
  // room chat and chat factions (see C2S room.chat)
  'room.chat', 'room.chatlog', 'room.factions',
  // server.restart { inMs, mark? } (every connected socket; inMs null = called off) + welcome `restart: { inMs }` while a
  // countdown runs — the deploy's server-restart notice (server/local-restart.js)
  'server.restart',
  // server.gen { id, state } (every connected socket when the server starts draining) + welcome `gen: { id, state }` on a
  // named server — deploys that keep running matches (server/local-generation.js)
  'server.gen',
];

/**
 * m.public lists whose entries a delta may name by their key instead of repeating them (a players[] row's bonds, the
 * fields, the 机变 cards): `{ $list: [entry | key] }` — an entry that did not change is its key (server/match/match/
 * messaging.js _publicDelta). Keys are unique within a list.
 */
/** @type {Readonly<Record<string, string>>} */
export const PUBLIC_LIST_KEYS = Object.freeze({ bonds: 'bondId', fields: 'fieldId', cards: 'idx' });

/**
 * One field of a delta over the value held: whole, `{ $list }` (PUBLIC_LIST_KEYS) or `{ $d: 1, …changed, $rm }`.
 * @param {string} k @param {unknown} old @param {unknown} v
 * @returns {unknown}
 */
function patchValue(k, old, v) {
  if (!isPlain(v)) return v;
  if (Array.isArray(v.$list)) {
    const key = PUBLIC_LIST_KEYS[k];
    const was = new Map((Array.isArray(old) ? old : []).filter(isPlain).map((x) => [x[key], x]));
    return v.$list.map((x) => (isPlain(x) ? x : was.get(x)));
  }
  if (v.$d === 1) return patchObject(old, v);
  return v;
}

/** @param {unknown} base @param {Record<string, unknown>} d @returns {Record<string, unknown>} */
function patchObject(base, d) {
  const { $rm, $d, delta, ...changed } = d;
  void $d; void delta;
  const out = { ...(isPlain(base) ? base : {}) };
  for (const [k, v] of Object.entries(changed)) out[k] = patchValue(k, out[k], v);
  if (Array.isArray($rm)) for (const k of $rm) delete out[k];
  return out;
}

/**
 * The whole m.public from a broadcast. After a match's first broadcast it is a delta (`delta: true`, server/match/match/
 * messaging.js _publicDelta): the top-level fields that changed since the previous broadcast (`t`, `serverNow` and
 * `players` always) and `$rm`, the fields that went away (draft, sp, teamLp…); in players[] each row holds its
 * `playerId`, its changed fields and its own `$rm` (pendingLp, uniteLeft, reroll… are left out when 0 / false). A
 * changed field is whole or, when shorter, a delta of its own: an object as `{ $d: 1, …its changed fields, $rm }` (the
 * 机变 draft's picks without its cards), a PUBLIC_LIST_KEYS list as `{ $list }` (a row's bonds: the one bond that
 * changed, the others by id). Most of a broadcast repeated the previous one — the bonds alone were 62 % of an
 * 8-player match's bytes, and an 8-player room sends each broadcast to eight browsers. A frame without `delta` (the
 * first broadcast, a one-to-one resync, the match's final one) is whole.
 * @template {Record<string, unknown>} T
 * @param {T | null | undefined} prev the m.public held (merged; or null) @param {T | null | undefined} next the m.public that arrived
 * @returns {T | null | undefined} `next` itself when whole, else the merged frame (no `delta` / `$rm` / `$d` / `$list` keys)
 */
export function mergePublic(prev, next) {
  if (!next || next.delta !== true || !Array.isArray(next.players)) return next;
  const before = new Map((Array.isArray(prev?.players) ? prev.players : []).filter(isPlain).map((p) => [p.playerId, p]));
  const players = next.players.map((/** @type {unknown} */ d) => (isPlain(d) ? patchObject(before.get(d.playerId), d) : d));
  return /** @type {T} */ (/** @type {unknown} */ ({ ...patchObject(prev, { ...next, players: null }), players }));
}

/**
 * Validate a decoded client message. Returns `null` when valid, otherwise a short reason string.
 * Extra unknown fields are ignored (not copied by handlers).
 * @param {unknown} msg a decoded frame
 * @returns {string|null}
 */
export function validateC2S(msg) {
  if (!isObj(msg)) return 'not an object';
  const spec = typeof msg.t === 'string' && Object.hasOwn(C2S, msg.t) ? C2S[msg.t] : null;
  if (!spec) return `unknown type ${String(msg.t).slice(0, 32)}`;
  if (msg.rid != null && !isInt(msg.rid, 0, 2 ** 31)) return 'bad rid';
  const optional = spec.$optional || [];
  for (const [k, check] of Object.entries(spec)) {
    if (k === '$optional') continue;
    const v = msg[k];
    if (v === undefined && optional.includes(k)) continue;
    if (!(/** @type {Check} */ (check))(v)) return `bad field ${k}`;
  }
  return null;
}

// Event tuple kinds inside `b.ev` (DESIGN §8.2).
export const EV = Object.freeze({
  SPAWN: 'spawn', ATK: 'atk', DMG: 'dmg', HEAL: 'heal', SKILL: 'skill', ENGAGE: 'engage', DIE: 'die', LEAK: 'leak',
  STATUS: 'status', FX: 'fx', LAYER: 'layer', BOUNTY: 'bounty', DEPLOY: 'deploy', SWING: 'swing',
  TPLFX: 'tplfx', FACE: 'face', CAST_HIT: 'castHit', HIDE: 'hide', VOID_HIT: 'voidHit',
});

/**
 * Whether a `b.ev` 'die' tuple ['die', id, reason, 1?] is a death in the client's sense (`Entity.IfReasonIsDeath`): a knock-out
 * ('killed'), or an exit the sim marks (Battle.retreat `dying`: a withdrawal into the DeadState, an InstantKill). Only a death
 * has the DeadState's look, its dead effect and its ON_UNIT_DEAD sound; any other exit leaves at once and without a sound
 * (docs/rules/sim.md 「죽음인 퇴장과 조용한 퇴장」).
 * @param {readonly unknown[]} ev
 */
export const dieIsDeath = (ev) => ev[2] === 'killed' || !!ev[3];

/**
 * Whether a `b.ev` 'leak' tuple ['leak', id, 1?] is a harmful one: the client's `Enemy.OnFinish` hands a REACH_EXIT to
 * `BattleController.OnEnemyReachedExit` (the battle event, the stage alarm ON_ENEMY_REACHED_EXIT, the game mode's
 * escape) only when the enemy is not `unharmful`; an unharmful one (the third field 1: Battle.leak `unharmful`) leaves
 * through its ReachExitState with neither the alarm nor the tile's leak flash (docs/rules/sim.md 「해 없는 경로 끝 퇴장」).
 * @param {readonly unknown[]} ev
 */
export const leakIsHarmful = (ev) => !ev[2];

/**
 * The model form a `b.ev` 'fx' tuple ['fx', kind, x, y, extra] puts its unit in: `extra.form` (sim content/enemies/helpers.js
 * setForm — 转译基底·α's forms, a 逐火 余烬 and its revival, a leader's 重生, 守墓石像's modes, 掠海漂移体's crawl; a 傀儡师's 替身,
 * sim professions.js; a string is that clip set, null the base one), undefined for any other tuple. A form is state, not decoration: a view that misses
 * the fx keeps drawing the old model (player report #5 after 0.1.0), so the client's catch-up frames, its hidden-tab
 * backlog (battle/runner.js) and the events buffered before a field is entered (screens/game.js) keep these tuples.
 * @param {unknown} ev
 */
export function fxForm(ev) {
  if (!Array.isArray(ev) || ev[0] !== EV.FX) return undefined;
  const x = ev[4];
  if (!x || typeof x !== 'object' || x.id == null || !Object.hasOwn(x, 'form')) return undefined;
  return typeof x.form === 'string' ? x.form : null;
}

/**
 * The deploy direction a `b.ev` 'fx' tuple ['fx', 'turnDir', x, y, { id, dir }] gives its unit in mid-battle (a kit setting
 * `unit.dir`: 涤火杰西卡 turning to her 机动盾牌), undefined for any other tuple. State like a form: b.snap tuples carry no
 * direction, and a view that misses it keeps the old model and the old facing ring (render/units.js setDir).
 * @param {unknown} ev
 */
export function fxDir(ev) {
  if (!Array.isArray(ev) || ev[0] !== EV.FX || ev[1] !== 'turnDir') return undefined;
  const x = ev[4];
  return x && typeof x === 'object' && x.id != null && typeof x.dir === 'string' ? x.dir : undefined;
}

/**
 * Whether a `b.ev` 'fx' tuple is kept like state: one that sets a model form (fxForm) or a deploy direction (fxDir), or 望's
 * 'wangLink' — a stone's 激活 effect shows for as long as it stands (render/fxgame.js STONE_ON). The four places that keep state keep these:
 * battle/runner.js keepsState, screens/game/early.js keepEarly, render/interp.js isCosmeticEvent (2026-10-22: the first
 * and the last had no 'wangLink', so a hidden tab or a long stall dropped the stone's activation).
 * @param {unknown} ev
 */
export function stateFx(ev) {
  return fxForm(ev) !== undefined || fxDir(ev) !== undefined || (Array.isArray(ev) && ev[0] === EV.FX && ev[1] === 'wangLink');
}
