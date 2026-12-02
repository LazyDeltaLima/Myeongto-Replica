// Operator loadout model (DESIGN §16) — pure logic of the 干员调配 screen (screens/loadout.js), shared with the sync
// (ui/loadoutSync.js) and usable by the in-match UI (shop cards / detail panel: `effectiveChoice`, `selectedSkill`).
//
// The per-browser loadout is `{ [baseChessId]: { skill?: skillIndex, module?: uniEquipId | 'none' } }`, persisted in
// localStorage (`sp.pref.loadout` = { v: 1, entries }) and sent with C2S `room.loadout { entries }`. Only choices that
// differ from the chess's defaults are kept. The legal choices come from data/chess.json (DESIGN §16): every chess has
// `skills[]` (SkillRecord at its own skill level — the normal chess Lv4, the elite Lv7) and elites `modules[]`
// (ModuleRecord: uniEquipId, name, typeName, attr, traitOverride, talentChanges, isDefault) — while the data lacks
// them only the default skill / module is offered. The option rules are shared with the server
// (shared/protocol.js loadoutOptions / checkLoadout), so a sanitised loadout is always accepted.
// 潜能 / 练度 (0.2.2, the owner's decision of 2026-10-08): `ops` = `{ [charId]: { potential?: 1–6, cultivate?: 0–3 } }` —
// per operator, so the normal, elite and 自选 forms share them; only values that differ from the defaults (潜能 6,
// 精英2 Lv.60) are kept; stored beside the entries (`sp.pref.loadout` = { v: 1, entries, ops }; an older stored loadout
// has none = the defaults) and sent with `room.loadout { entries, ops }` (shared/protocol.js checkLoadoutOps).

import { loadoutOptions, checkLoadout, checkLoadoutOps, resolveLoadout, MODULE_NONE, LOADOUT_LIMITS, SKIN_LIMITS, isCharId, isSkinId } from '../../../shared/protocol.js';
import { isPotential, isCultivate, POTENTIAL_DEFAULT, CULTIVATE_DEFAULT } from '../../../shared/potential.js';
import { t, N_ } from '../../../shared/i18n.js';
/** @import { SkillRecord, ModuleRecord, ChessRecord, TraitRecord } from '../../../shared/loadoutRecord.js' */
/**
 * @typedef {{ skill?: number, module?: string }} LoadoutEntry one chess's stored choice
 * @typedef {Record<string, LoadoutEntry>} LoadoutEntries `{ [baseChessId]: LoadoutEntry }` (room.loadout.entries)
 * @typedef {{ potential?: number, cultivate?: number }} OpsEntry one operator's 潜能 / 练度
 * @typedef {Record<string, OpsEntry>} LoadoutOps `{ [charId]: OpsEntry }` (room.loadout.ops)
 * @typedef {(id: string) => ChessRecord | null | undefined} ChessGetter a chess record by id (null: not in the data)
 */

export { MODULE_NONE };

/** localStorage key (store.js loadPref/savePref prefix `sp.pref.`) and format version. */
export const LOADOUT_PREF = 'loadout';
export const LOADOUT_VERSION = 1;

export const PROF_ORDER = ['PIONEER', 'WARRIOR', 'TANK', 'SNIPER', 'CASTER', 'MEDIC', 'SUPPORT', 'SPECIAL'];
export const PROF_NAME = Object.freeze({ PIONEER: N_('先锋'), WARRIOR: N_('近卫'), TANK: N_('重装'), SNIPER: N_('狙击'), CASTER: N_('术师'), MEDIC: N_('医疗'), SUPPORT: N_('辅助'), SPECIAL: N_('特种') });
export const SP_TYPE = Object.freeze({ INCREASE_WITH_TIME: N_('自动回复'), INCREASE_WHEN_ATTACK: N_('攻击回复'), INCREASE_WHEN_TAKEN_DAMAGE: N_('受击回复'), ON_DEPLOY: N_('被动'), 8: N_('被动') });
/** Module attribute keys (ModuleRecord.attr / battle_equip attributeBlackboard) → label + unit. */
export const ATTR_LABEL = Object.freeze({
  maxHp: [N_('生命上限'), ''], max_hp: [N_('生命上限'), ''], atk: [N_('攻击力'), ''], def: [N_('防御力'), ''], res: [N_('法术抗性'), ''],
  magic_resistance: [N_('法术抗性'), ''], aspd: [N_('攻击速度'), ''], attack_speed: [N_('攻击速度'), ''], cost: [N_('部署费用'), ''],
  blockCnt: [N_('阻挡数'), ''], block_cnt: [N_('阻挡数'), ''], respawnTime: [N_('再部署时间'), N_('秒')], respawn_time: [N_('再部署时间'), N_('秒')],
  baseAttackTime: [N_('攻击间隔'), N_('秒')], base_attack_time: [N_('攻击间隔'), N_('秒')], moveSpeed: [N_('移动速度'), ''], hpRecoveryPerSec: [N_('每秒回复'), ''],
});

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** @param {unknown} v @returns {v is number} */
const isInt = (v) => Number.isInteger(v);
/** id keys a parsed payload must never inject into an entry map: `{ "__proto__": … }` would rewrite the prototype. */
const UNSAFE_IDS = new Set(['__proto__', 'constructor', 'prototype']);

// ---- storage -----------------------------------------------------------------------------------------------------

/**
 * Parse a stored loadout (any junk → {}): keeps structurally valid entries only (ids, skill ints, module ids).
 * @param {unknown} raw `{ v, entries }` (or a bare entries map from an older build)
 * @returns {Record<string, { skill?: number, module?: string }>}
 */
export function parseStored(raw) {
  const src = isObj(raw) && isObj(raw.entries) ? raw.entries : isObj(raw) && raw.v == null ? raw : null;
  /** @type {Record<string, { skill?: number, module?: string }>} */
  const out = {};
  if (!src) return out;
  for (const [id, e] of Object.entries(src)) {
    if (Object.keys(out).length >= LOADOUT_LIMITS.entries) break;
    if (UNSAFE_IDS.has(id) || !/^[A-Za-z0-9_\-.:]{1,64}$/.test(id) || !isObj(e)) continue;
    /** @type {{ skill?: number, module?: string }} */
    const x = {};
    if (isInt(e.skill) && e.skill >= 0 && e.skill <= LOADOUT_LIMITS.skillIndex) x.skill = e.skill;
    if (typeof e.module === 'string' && /^[A-Za-z0-9_\-.:]{1,64}$/.test(e.module)) x.module = e.module;
    if (Object.keys(x).length) out[id] = x;
  }
  return out;
}

/**
 * Parse the stored per-operator 潜能 / 练度 (0.2.2; any junk → {}): structurally valid entries only, defaults dropped.
 * An older stored loadout (no `ops`) gives {} — every operator at the defaults.
 * @param {unknown} raw `{ v, entries, ops }`
 * @returns {Record<string, { potential?: number, cultivate?: number }>}
 */
export function parseStoredOps(raw) {
  const src = isObj(raw) && isObj(raw.ops) ? raw.ops : null;
  /** @type {Record<string, { potential?: number, cultivate?: number }>} */
  const out = {};
  if (!src) return out;
  for (const [id, e] of Object.entries(src)) {
    if (Object.keys(out).length >= LOADOUT_LIMITS.ops) break;
    if (UNSAFE_IDS.has(id) || !/^[A-Za-z0-9_\-.:]{1,64}$/.test(id) || !isObj(e)) continue;
    /** @type {OpsEntry} */
    const x = {};
    if (isPotential(e.potential) && e.potential !== POTENTIAL_DEFAULT) x.potential = /** @type {number} */ (e.potential);
    if (isCultivate(e.cultivate) && e.cultivate !== CULTIVATE_DEFAULT) x.cultivate = /** @type {number} */ (e.cultivate);
    if (Object.keys(x).length) out[id] = x;
  }
  return out;
}

/**
 * Serialised form for localStorage (`ops`: the per-operator 潜能 / 练度, 0.2.2).
 * @param {LoadoutEntries | null | undefined} entries @param {LoadoutOps | null} [ops]
 */
export const toStored = (entries, ops = {}) => ({ v: LOADOUT_VERSION, entries: entries || {}, ops: ops || {} });

// ---- 潜能 / 练度 (0.2.2) ------------------------------------------------------------------------------------------------

/**
 * The effective 潜能 / 练度 of operator `charId` under the stored settings (the defaults for a missing entry or field).
 * @param {LoadoutOps|null|undefined} ops @param {string|null|undefined} charId
 * @returns {{ potential: number, cultivate: number, changed: boolean }}
 */
export function opsOf(ops, charId) {
  const e = charId && isObj(ops) && Object.hasOwn(ops, charId) && isObj(ops[charId]) ? ops[charId] : null;
  const potential = e && isPotential(e.potential) ? /** @type {number} */ (e.potential) : POTENTIAL_DEFAULT;
  const cultivate = e && isCultivate(e.cultivate) ? /** @type {number} */ (e.cultivate) : CULTIVATE_DEFAULT;
  return { potential, cultivate, changed: potential !== POTENTIAL_DEFAULT || cultivate !== CULTIVATE_DEFAULT };
}

/**
 * Set (part of) one operator's 潜能 / 练度; an entry equal to the defaults is removed. Returns a new map.
 * @param {LoadoutOps} ops @param {string} charId @param {OpsEntry} patch
 */
export function setOps(ops, charId, patch) {
  if (typeof charId !== 'string' || !charId) return ops;
  const cur = opsOf(ops, charId);
  const potential = patch && isPotential(patch.potential) ? patch.potential : cur.potential;
  const cultivate = patch && isCultivate(patch.cultivate) ? patch.cultivate : cur.cultivate;
  const out = { ...(ops || {}) };
  delete out[charId];
  /** @type {{ potential?: number, cultivate?: number }} */
  const e = {};
  if (potential !== POTENTIAL_DEFAULT) e.potential = potential;
  if (cultivate !== CULTIVATE_DEFAULT) e.cultivate = cultivate;
  if (Object.keys(e).length) out[charId] = e;
  return out;
}

/**
 * Whether this browser chose a skin for operator `charId` (ui/skins.js `skins` map, keyed by charId, not per season): a
 * setting of the operator like its 潜能 / 练度 — 已调整, and 恢复默认 / 全部恢复默认 clear it (maintainer request 2026-11-17;
 * docs/rules/ui.md 「스킨 고르기」). The stored choice counts even while the skin data is off (it is kept and sent again).
 * @param {Record<string, unknown>|null|undefined} skins @param {string|null|undefined} charId
 */
export function skinSetOf(skins, charId) {
  return !!charId && isObj(skins) && Object.hasOwn(skins, charId) && typeof skins[charId] === 'string' && skins[charId] !== '';
}

/** Remove one operator's 潜能 / 练度 (恢复默认). @param {LoadoutOps | null | undefined} ops @param {string} charId */
export function resetOps(ops, charId) {
  if (!ops || !Object.hasOwn(ops, charId)) return ops;
  const out = { ...ops };
  delete out[charId];
  return out;
}

/**
 * The settings to send (`room.loadout.ops`): every stored entry the server would keep for the loaded data (an operator
 * of the 干员调配 roster or the 自选 owned pool, `isOperator` — shared/protocol.js cultivationCharIds), the rest dropped one
 * by one; defaults dropped.
 * @param {Record<string, { potential?: unknown, cultivate?: unknown } | null | undefined>} ops @param {(charId: string) => boolean} isOperator
 * @returns {Record<string, { potential?: number, cultivate?: number }>}
 */
export function sanitizeOps(ops, isOperator) {
  /** @type {Record<string, { potential?: number, cultivate?: number }>} */
  const out = {};
  for (const [id, e] of Object.entries(ops || {})) {
    if (Object.keys(out).length >= LOADOUT_LIMITS.ops) break;
    /** @type {OpsEntry} */
    const one = {};
    if (isPotential(e?.potential)) one.potential = /** @type {number} */ (e?.potential);
    if (isCultivate(e?.cultivate)) one.cultivate = /** @type {number} */ (e?.cultivate);
    if (!Object.keys(one).length) continue;
    const res = checkLoadoutOps({ [id]: one }, isOperator);
    if (res.ok && res.ops[id]) {
      /** @type {OpsEntry} */
      const x = {};
      if (res.ops[id].potential !== POTENTIAL_DEFAULT) x.potential = res.ops[id].potential;
      if (res.ops[id].cultivate !== CULTIVATE_DEFAULT) x.cultivate = res.ops[id].cultivate;
      out[id] = x;
    }
  }
  return out;
}

// ---- export / import ----------------------------------------------------------------------------------------------

/**
 * `kind` of an exported loadout envelope: what a downloaded file / a copied payload carries. `entries` is exactly
 * `room.loadout.entries`, i.e. what `setEntries` + the sync already accept.
 */
export const LOADOUT_EXPORT_KIND = 'stronghold.loadout';

/** A picked file / pasted payload longer than this is refused before parsing (a real payload is a few KB). */
export const LOADOUT_IMPORT_MAX_BYTES = 256 * 1024;

/**
 * A skin choice as an export carries it: `{ [charId]: skinId }`, the shape `room.skins` accepts (ui/skins.js
 * parseStoredSkins keeps the same pairs) — junk pairs dropped, at most SKIN_LIMITS.entries.
 * @param {unknown} raw @returns {Record<string, string>}
 */
function cleanSkins(raw) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!isObj(raw)) return out;
  for (const [charId, skinId] of Object.entries(raw)) {
    if (Object.keys(out).length >= SKIN_LIMITS.entries) break;
    if (isCharId(charId) && isSkinId(skinId)) out[charId] = /** @type {string} */ (skinId); // a charId is never `__proto__`
  }
  return out;
}

/**
 * Portable payload of a loadout, as downloaded / copied by 导出 — with the per-operator 潜能 / 练度 (`ops`, 0.2.2) and
 * this browser's skin choice (`skins`, ui/skins.js: per operator, not per season); an older build reading it ignores
 * the fields it does not know.
 * @param {Record<string, unknown>} entries `room.loadout.entries`
 * @param {{ now?: number, ops?: Record<string, unknown>, skins?: Record<string, string> }} [o]
 */
export function exportPayload(entries, { now = Date.now(), ops = {}, skins = {} } = {}) {
  /** @type {Record<string, Record<string, unknown>>} */
  const clean = {};
  for (const [id, e] of Object.entries(entries || {})) if (isObj(e)) clean[id] = { ...e };
  /** @type {Record<string, Record<string, unknown>>} */
  const cleanOps = {};
  for (const [id, e] of Object.entries(ops || {})) if (isObj(e)) cleanOps[id] = { ...e };
  return {
    kind: LOADOUT_EXPORT_KIND,
    v: LOADOUT_VERSION,
    exportedAt: new Date(Number.isFinite(now) ? now : Date.now()).toISOString(),
    count: Object.keys(clean).length,
    entries: clean,
    ops: cleanOps,
    skins: cleanSkins(skins),
  };
}

/**
 * Pretty JSON of `exportPayload` — one preset per file / clipboard payload.
 * @param {Record<string, unknown>} entries @param {{ now?: number, ops?: Record<string, unknown>, skins?: Record<string, string> }} [opts]
 */
export function serializeExport(entries, opts) {
  return JSON.stringify(exportPayload(entries, opts), null, 2);
}

// The one-line code (maintainer request 2026-11-17): what 复制 copies and the export box shows — `SPL<v>.` + base64url
// of the deflated compact JSON `{ v, entries, ops, skins }` (`SPL<v>j.` = not compressed, where the browser has no
// CompressionStream), the same scheme as the custom-rules share code (ui/customRulesStore.js). It is the payload itself,
// not a hash of it, so 导入 turns it back: expandLoadoutCode gives parseImport the JSON inside. The file 下载文件 saves
// stays the JSON envelope, and a pasted JSON (an older export) still imports.

const CODE_RE = /^SPL(\d+)(j?)\.([A-Za-z0-9_-]+)$/;
/** Whether pasted text is a one-line code (not JSON): it starts with `SPL<digit>`. @param {unknown} text @returns {text is string} */
const looksLikeCode = (text) => typeof text === 'string' && /^\s*SPL\d/.test(text);

/** @param {Uint8Array} bytes */
const toB64url = (bytes) => {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
/** @param {string} s */
const fromB64url = (s) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
/**
 * The bytes out of `stream` fed with `bytes`; null as soon as they pass `cap` (a code that inflates without end).
 * @param {Uint8Array<ArrayBuffer>} bytes @param {CompressionStream | DecompressionStream} stream @param {number} cap
 * @returns {Promise<Uint8Array<ArrayBuffer> | null>}
 */
async function pipeCapped(bytes, stream, cap) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > cap) { try { await reader.cancel(); } catch { /* already closed */ } return null; }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/**
 * The one-line code of a loadout (what 导出's box shows and 复制 copies): the payload of exportPayload without its
 * `kind` / `exportedAt` / `count` (the prefix says what it is), deflated.
 * @param {Record<string, unknown>} entries @param {{ ops?: Record<string, unknown>, skins?: Record<string, string> }} [o]
 * @returns {Promise<string>}
 */
export async function encodeLoadoutCode(entries, { ops = {}, skins = {} } = {}) {
  const p = exportPayload(entries, { ops, skins });
  const json = new TextEncoder().encode(JSON.stringify({ v: p.v, entries: p.entries, ops: p.ops, skins: p.skins }));
  if (typeof CompressionStream === 'function') {
    try {
      const z = await pipeCapped(json, new CompressionStream('deflate-raw'), Infinity);
      if (z) return `SPL${LOADOUT_VERSION}.${toB64url(z)}`;
    } catch { /* plain below */ }
  }
  return `SPL${LOADOUT_VERSION}j.${toB64url(json)}`;
}

/**
 * What parseImport reads of pasted / picked text: a one-line code becomes the JSON inside it (spaces and line breaks
 * ignored — a chat app may wrap it); anything else, and a code that does not decode (cut short, mistyped, inflating
 * past LOADOUT_IMPORT_MAX_BYTES, or compressed where this browser has no DecompressionStream), comes back as given, so
 * parseImport refuses it with its usual message.
 * @param {unknown} text @returns {Promise<unknown>}
 */
export async function expandLoadoutCode(text) {
  if (!looksLikeCode(text) || text.length > LOADOUT_IMPORT_MAX_BYTES) return text;
  const m = CODE_RE.exec(text.replace(/\s+/g, ''));
  if (!m) return text;
  try {
    /** @type {Uint8Array<ArrayBuffer> | null} */
    let bytes = fromB64url(m[3]);
    if (!m[2]) {
      if (typeof DecompressionStream !== 'function') return text;
      bytes = await pipeCapped(bytes, new DecompressionStream('deflate-raw'), LOADOUT_IMPORT_MAX_BYTES);
      if (!bytes) return text;
    } else if (bytes.length > LOADOUT_IMPORT_MAX_BYTES) return text;
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return text;
  }
}

/**
 * Parse an imported loadout. Tolerant by design: the envelope, the stored `{ v, entries }` form and a bare
 * `{ [chessId]: { skill, module } }` map all work, as does the serialised text of any of them. Parsing is STRUCTURAL
 * only — the caller still runs `sanitizeEntries` against the loaded data, because a preset from another season may name
 * chess / skills / modules this build does not have. `__proto__` / `constructor` keys are skipped (see parseStored).
 * A payload with `ops` (0.2.2) brings the per-operator 潜能 / 练度 too (`ops` in the result — absent when the payload has
 * none: an older export leaves the current settings alone); a payload of settings only imports. A payload with `skins`
 * brings the skin choice the same way (`skins` in the result, absent for an export made before skins were carried).
 * A one-line code goes through expandLoadoutCode first.
 * @param {unknown} input payload object or serialised text
 * @returns {{ ok: true, entries: LoadoutEntries, ops?: LoadoutOps, skins?: Record<string, string>, error?: undefined }
 *   | { ok: false, error: string, entries?: undefined, ops?: undefined, skins?: undefined }}
 */
export function parseImport(input) {
  let raw = input;
  if (typeof raw === 'string') {
    if (raw.length > LOADOUT_IMPORT_MAX_BYTES) return { ok: false, error: t('内容过长，无法导入') };
    const text = raw.trim();
    if (!text) return { ok: false, error: t('没有可导入的内容') };
    try { raw = JSON.parse(text); } catch { return { ok: false, error: t('无法识别的内容') }; }
  }
  if (!isObj(raw)) return { ok: false, error: t('无法识别的格式') };
  const v = isInt(raw.v) ? raw.v : null;
  // a newer envelope may reshuffle fields — refuse instead of silently reading it as something else
  if (v != null && v > LOADOUT_VERSION) return { ok: false, error: t('这份调配来自更新的版本（v{v}），请先更新游戏', { v }) };
  const kind = typeof raw.kind === 'string' ? raw.kind : null;
  if (kind && kind !== LOADOUT_EXPORT_KIND) return { ok: false, error: t('这不是干员调配的数据') };
  const entries = parseStored(raw);
  const ops = isObj(raw.ops) ? parseStoredOps(raw) : null;
  const skins = isObj(raw.skins) ? cleanSkins(raw.skins) : null;
  if (!Object.keys(entries).length && !(ops && Object.keys(ops).length) && !(skins && Object.keys(skins).length)) {
    return { ok: false, error: t('里面没有有效的调配条目') };
  }
  return { ok: true, entries, ...(ops ? { ops } : {}), ...(skins ? { skins } : {}) };
}

// ---- options & choices ---------------------------------------------------------------------------------------------

/**
 * The chess records of one loadout slot.
 * @param {string} baseId normal chess id
 * @template {ChessRecord} T
 * @param {(id: string) => T | null | undefined} getChess
 * @returns {{ base: T | null, golden: T | null }}
 */
export function recordsOf(baseId, getChess) {
  const base = getChess(baseId) || null;
  const golden = base && base.goldenId ? getChess(base.goldenId) || null : null;
  return { base, golden };
}

/**
 * SkillRecord of a chess record by skill index (data `skills[]`, else the default `skill`).
 * @param {ChessRecord | null | undefined} chess @param {number | null | undefined} index @returns {SkillRecord | null}
 */
export function skillRecord(chess, index) {
  if (!chess) return null;
  if (Array.isArray(chess.skills)) {
    const s = chess.skills.find((/** @type {SkillRecord | null} */ x) => x && x.index === index);
    if (s) return s;
  }
  return chess.skill && chess.skill.index === index ? chess.skill : null;
}

/**
 * Modules the official tables already list but whose chess kit does not read yet: picking one would change nothing in
 * battle, so the loadout screens do not offer them and a stored pick of one falls back to the default and is not sent.
 * The screens only: the server still accepts them (shared/protocol.js loadoutOptions; docs/rules/ui.md 「아직 키트가 읽지
 * 않는 모듈」). Delete an id here in the commit that makes its kit read the module.
 * @type {ReadonlySet<string>}
 */
export const MODULES_PENDING_KIT = new Set([
  'uniequip_003_lemuen', // 르무엔 (chess_char_6_01): its kit reads uniequip_002_lemuen only
  'uniequip_003_thorn2', // 쏜즈 더 로드스타 (chess_char_5_15): its kit reads uniequip_002_thorn2 only
]);

/**
 * loadoutOptions without the modules of MODULES_PENDING_KIT (the default module always stays).
 * @param {ChessRecord|null|undefined} base @param {ChessRecord|null|undefined} golden
 */
function offeredOptions(base, golden) {
  const all = loadoutOptions(base, golden);
  if (!all.modules.some((id) => MODULES_PENDING_KIT.has(id))) return all;
  return { ...all, modules: all.modules.filter((id) => id === all.defaultModule || !MODULES_PENDING_KIT.has(id)) };
}

/**
 * ModuleRecord of an elite by uniEquipId (data `modules[]`, else a minimal record from the default `module`).
 * @param {ChessRecord | null | undefined} golden @param {string | null | undefined} id @returns {ModuleRecord | null}
 */
export function moduleRecord(golden, id) {
  if (!golden || !id || id === MODULE_NONE) return null;
  if (Array.isArray(golden.modules)) {
    const m = golden.modules.find((/** @type {ModuleRecord | null} */ x) => x && x.uniEquipId === id);
    if (m) return m;
  }
  const d = golden.module;
  return d && d.id === id ? { uniEquipId: d.id, name: d.name, typeName: d.type, isDefault: true, attr: null, traitOverride: null, talentChanges: [] } : null;
}

/**
 * Everything the screen shows for one chess: its skill options (normal Lv4 + elite Lv7 records) and module options.
 * @param {ChessRecord | null | undefined} base normal chess record
 * @param {ChessRecord | null | undefined} golden elite record (or null)
 */
export function chessOptions(base, golden) {
  const opt = offeredOptions(base, golden);
  const skills = opt.skills.map((index) => ({
    index,
    normal: skillRecord(base, index),
    elite: skillRecord(golden, index),
    isDefault: index === opt.defaultSkill,
  }));
  const modules = opt.modules.map((id) => ({
    id,
    rec: moduleRecord(golden, id),
    isDefault: id === opt.defaultModule,
  }));
  return { ...opt, skillOptions: skills, moduleOptions: modules };
}

/**
 * The effective choice of a chess under a stored loadout (defaults for missing / unavailable choices).
 * @param {LoadoutEntries | null | undefined} entries @param {ChessRecord | null | undefined} base @param {ChessRecord | null | undefined} golden
 * @returns {{ skill: number|null, module: string|null, changed: boolean }}
 */
export function effectiveChoice(entries, base, golden) {
  const opt = offeredOptions(base, golden);
  const e = base?.chessId && entries && Object.hasOwn(entries, base.chessId) ? entries[base.chessId] : null;
  const skill = e && isInt(e.skill) && opt.skills.includes(e.skill) ? e.skill : opt.defaultSkill;
  const module = golden ? (e && typeof e.module === 'string' && opt.modules.includes(e.module) ? e.module : opt.defaultModule) : null;
  return { skill, module, changed: skill !== opt.defaultSkill || module !== opt.defaultModule };
}

/**
 * Set (part of) one chess's choice; an entry equal to the defaults is removed. Returns a new entries map.
 * @param {LoadoutEntries} entries
 * @param {ChessRecord | null | undefined} base @param {ChessRecord | null | undefined} golden
 * @param {{ skill?: number, module?: string }} patch
 */
export function setChoice(entries, base, golden, patch) {
  if (!base) return entries;
  const opt = offeredOptions(base, golden);
  const cur = effectiveChoice(entries, base, golden);
  const skill = patch && patch.skill !== undefined && opt.skills.includes(patch.skill) ? patch.skill : cur.skill;
  const module = golden && patch && patch.module !== undefined && opt.modules.includes(patch.module) ? patch.module : cur.module;
  const out = { ...(entries || {}) };
  const id = String(base.chessId);
  delete out[id];
  /** @type {{ skill?: number, module?: string }} */
  const e = {};
  if (skill !== opt.defaultSkill && skill != null) e.skill = skill;
  if (golden && module !== opt.defaultModule && module != null) e.module = module;
  if (Object.keys(e).length) out[id] = e;
  return out;
}

/** Remove one chess's entry (恢复默认). @param {LoadoutEntries | null | undefined} entries @param {string} baseId */
export function resetChoice(entries, baseId) {
  if (!entries || !Object.hasOwn(entries, baseId)) return entries;
  const out = { ...entries };
  delete out[baseId];
  return out;
}

/**
 * The entries to send (`room.loadout.entries`): every stored entry that is still legal for the loaded data, the
 * rest dropped one by one (a stale browser loadout never gets the whole message refused). Defaults are dropped.
 * @param {Record<string, { skill?: unknown, module?: unknown } | null | undefined>} entries
 * @param {ChessGetter} getChess
 * @returns {LoadoutEntries}
 */
export function sanitizeEntries(entries, getChess) {
  /** @type {Record<string, { skill?: number, module?: string }>} */
  const out = {};
  for (const [id, e] of Object.entries(entries || {})) {
    if (Object.keys(out).length >= LOADOUT_LIMITS.entries) break;
    /** @type {{ skill?: number, module?: string }} */
    const one = {};
    if (isInt(e?.skill)) one.skill = e.skill;
    if (typeof e?.module === 'string' && !MODULES_PENDING_KIT.has(e.module)) one.module = e.module;
    if (!Object.keys(one).length) continue;
    const res = checkLoadout({ [id]: one }, getChess);
    if (!res.ok) {
      // keep the part that is still legal (e.g. the skill when a module disappeared)
      for (const k of /** @type {const} */ (['skill', 'module'])) {
        if (one[k] === undefined) continue;
        const r = checkLoadout({ [id]: { [k]: one[k] } }, getChess);
        if (r.ok && r.loadout[id]) out[id] = { ...(out[id] || {}), [k]: one[k] };
      }
      continue;
    }
    if (res.loadout[id]) out[id] = one;
  }
  return out;
}

/**
 * Selected SkillRecord of a board / shop chess under a loadout (the elite gets its Lv7 record).
 * @param {Parameters<typeof resolveLoadout>[0]} loadout @param {ChessRecord | null | undefined} chess @param {ChessGetter} getChess
 * @returns {SkillRecord | null}
 */
export function selectedSkill(loadout, chess, getChess) {
  const r = resolveLoadout(loadout, chess, getChess);
  return skillRecord(chess, r.skillIndex) || chess?.skill || null;
}

/**
 * Selected ModuleRecord of an elite under a loadout (null: none / normal chess).
 * @param {Parameters<typeof resolveLoadout>[0]} loadout @param {ChessRecord | null | undefined} chess @param {ChessGetter} getChess
 */
export function selectedModule(loadout, chess, getChess) {
  if (!chess || !chess.isGolden) return null;
  const r = resolveLoadout(loadout, chess, getChess);
  return moduleRecord(chess, r.moduleId);
}

// ---- roster & filters ------------------------------------------------------------------------------------------------

/**
 * Visible normal chess (the loadout slots), in shop order: tier, then shopSortId.
 * @param {ChessRecord[]} list data.list('chess')
 */
/** Whether a chess record is a loadout slot (a visible normal chess — what the server's checkLoadout accepts). @param {ChessRecord | null | undefined} c @returns {c is ChessRecord} */
export const isLoadoutSlot = (c) => !!c && !c.isGolden && c.visible !== false && !c.isHidden && !c.isDiy && (!c.baseId || c.baseId === c.chessId);

/** @template {ChessRecord} T @param {T[] | null | undefined} list @returns {T[]} */
export function rosterOf(list) {
  return (Array.isArray(list) ? list : [])
    .filter(isLoadoutSlot)
    .sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0) || (a.shopSortId ?? 0) - (b.shopSortId ?? 0) || String(a.chessId).localeCompare(String(b.chessId)));
}

/**
 * Apply the screen's filters.
 * @template {ChessRecord} T
 * @param {T[]} roster rosterOf(...)
 * @param {{ tier?: number|null, prof?: string|null, bond?: string|null, query?: string, changedOnly?: boolean }} f
 * @param {LoadoutEntries} entries stored loadout (for changedOnly)
 * @param {ChessGetter} getChess
 * @param {(id: string) => { name?: string } | null | undefined} [getBond] bond lookup (the search also matches bond names)
 * @param {LoadoutOps|null} [ops] the per-operator 潜能 / 练度 (changedOnly counts them too)
 * @param {Record<string, unknown>|null} [skins] this browser's skin choice (changedOnly counts it too, skinSetOf)
 */
export function filterRoster(roster, f = {}, entries = {}, getChess = () => null, getBond = () => null, ops = null, skins = null) {
  const q = String(f.query || '').trim().toLowerCase();
  return roster.filter((c) => {
    if (f.tier && c.tier !== f.tier) return false;
    if (f.prof && c.profession !== f.prof) return false;
    if (f.bond && !(Array.isArray(c.bonds) && c.bonds.includes(f.bond))) return false;
    if (f.changedOnly) {
      const golden = c.goldenId ? getChess(c.goldenId) : null;
      if (!effectiveChoice(entries, c, golden).changed && !opsOf(ops, c.charId).changed && !skinSetOf(skins, c.charId)) return false;
    }
    if (q) {
      const hay = [c.name, c.appellation, c.subProfessionName, t(/** @type {Record<string, string>} */ (PROF_NAME)[c.profession]), ...(c.bonds || []).map((/** @type {string} */ b) => getBond(b)?.name)]
        .filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/** Number of chess whose choice differs from the defaults (only loadout slots of the loaded data count: an entry of a
 *  retired / hidden chess is never sent nor applied) — with `ops` (0.2.2), also those whose operator's 潜能 / 练度 differ,
 *  with `skins` those whose operator wears a chosen skin (skinSetOf).
 * @param {LoadoutEntries | null | undefined} entries @param {ChessGetter} getChess
 * @param {LoadoutOps | null} [ops] @param {ChessRecord[] | null} [roster] @param {Record<string, unknown> | null} [skins] */
export function changedCount(entries, getChess, ops = null, roster = null, skins = null) {
  const ids = new Set(Object.keys(entries || {}));
  const extra = (ops && Object.keys(ops).length) || (isObj(skins) && Object.keys(skins).length);
  if (extra && Array.isArray(roster)) for (const c of roster) if (c.chessId && (opsOf(ops, c.charId).changed || skinSetOf(skins, c.charId))) ids.add(c.chessId);
  let n = 0;
  for (const id of ids) {
    const { base, golden } = recordsOf(id, getChess);
    if (isLoadoutSlot(base) && base.chessId === id
      && (effectiveChoice(entries, base, golden).changed || opsOf(ops, base.charId).changed || skinSetOf(skins, base.charId))) n++;
  }
  return n;
}

// ---- display helpers -----------------------------------------------------------------------------------------------------

/** "S2" style label of a skill index. @param {number | null | undefined} index */
export const skillLabel = (index) => (isInt(index) ? `S${/** @type {number} */ (index) + 1}` : '—');

/** Short type badge of a module ("MAR-X" → "X", "ISW-α" → "α"); 'none' → "—". @param {{ typeName?: string | null, type?: string | null } | null | undefined} rec @param {string | null} [id] */
export function moduleBadge(rec, id = null) {
  if (!rec) return id === MODULE_NONE || id == null ? '—' : '?';
  const t = String(rec.typeName || rec.type || '');
  const m = t.match(/-([^-\s]+)$/);
  return m ? m[1] : t.slice(-1) || '?';
}

/**
 * The two lines of a trait record (data `trait` / `traitBase`, ModuleRecord `traitOverride`, DATA.md §2): `base` = the
 * 特性 the unit fights with — the class trait, or the module's own wording where the module rewrites it (official
 * `overrideDescripton`) — and `added` = the module's extra line (official `additionalDescription`), or null. The extra
 * line comes after the class trait, never instead of it: PRTS flags it 「特性追加」 on every such module, and the sim keeps
 * the class trait with the module equipped (community report of 2026-10-06, item 16.2: until 0.2.0 the 干员调配 module
 * card, its 局内数值 and the detail card showed the extra line alone on 114 of the 164 modules the screen offers).
 * @param {TraitRecord | null | undefined} trait
 * @returns {{ base: string, added: string|null }}
 */
export function traitLines(trait) {
  if (!isObj(trait)) return { base: '', added: null };
  const base = String(trait.descRaw || trait.desc || '');
  const added = trait.moduleDescRaw || trait.moduleDesc || null;
  return { base, added: added ? String(added) : null };
}

/** The whole 特性 text of a trait record: its base line, then the module's extra line (`\n` between; RichText breaks it). @param {TraitRecord | null | undefined} trait */
export function fullTraitText(trait) {
  const { base, added } = traitLines(trait);
  return base && added ? `${base}\n${added}` : base || added || '';
}

/**
 * Module stat bonus as display rows (non-zero entries only).
 * @param {Record<string, number> | null | undefined} attr
 * @returns {Array<{ key: string, label: string, text: string, positive: boolean }>}
 */
export function attrRows(attr) {
  /** @type {Array<{ key: string, label: string, text: string, positive: boolean }>} */
  const out = [];
  if (!isObj(attr)) return out;
  for (const [k, v] of Object.entries(attr)) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v === 0) continue;
    const [label, unit] = /** @type {Record<string, string[]>} */ (ATTR_LABEL)[k] || [k, ''];
    const n = Math.abs(v) < 10 && !Number.isInteger(v) ? Number(v.toFixed(2)) : Math.round(v);
    out.push({ key: k, label: t(label), text: `${v > 0 ? '+' : ''}${n}${t(unit)}`, positive: k === 'cost' || k === 'respawnTime' || k === 'respawn_time' || k === 'baseAttackTime' || k === 'base_attack_time' ? v < 0 : v > 0 });
  }
  return out;
}

/**
 * Tags of a SkillRecord: SP recovery, SP numbers, duration / ammo, charges.
 * @param {SkillRecord | null | undefined} rec
 * @returns {{ sp: string, spKind: 'time'|'atk'|'def'|'passive', init: number|null, cost: number|null, duration: string|null, charges: number|null, passive: boolean }}
 */
export function skillTags(rec) {
  if (!rec) return { sp: '—', spKind: 'time', init: null, cost: null, duration: null, charges: null, passive: false };
  const passive = rec.skillType === 'PASSIVE' || rec.spType === 'ON_DEPLOY' || rec.spType === 8;
  const spKind = passive ? 'passive' : rec.spType === 'INCREASE_WHEN_ATTACK' ? 'atk' : rec.spType === 'INCREASE_WHEN_TAKEN_DAMAGE' ? 'def' : 'time';
  let duration = null;
  if (rec.durationType === 'AMMO') duration = t('弹药');
  else if (Number(rec.duration) > 0) duration = t('{n}秒', { n: Number(rec.duration) });
  return {
    sp: t(/** @type {Record<string, string>} */ (SP_TYPE)[rec.spType]) || (passive ? t('被动') : t('技力')),
    spKind,
    init: passive ? null : Number.isFinite(rec.initSp) ? rec.initSp : 0,
    cost: passive ? null : Number.isFinite(rec.spCost) ? rec.spCost : 0,
    duration,
    charges: Number(rec.maxChargeTime) > 1 ? Number(rec.maxChargeTime) : null,
    passive,
  };
}

/** Compact skill preview; SP and duration come from the selected form's generated record. @param {SkillRecord | null | undefined} rec */
export function quickSkillTags(rec) {
  const tags = skillTags(rec);
  if (!rec) return { ...tags, recovery: '—', duration: '—' };
  // ON_DEPLOY covers constant passives too. A finite duration distinguishes the deploy-and-expire skills;
  // some older records carry it only in the blackboard. Never infer it from a localized description.
  const seconds = Number(rec.duration) > 0 ? Number(rec.duration) : tags.passive ? Number(rec.bb?.duration) : 0;
  const deployment = tags.passive && seconds > 0;
  const recovery = deployment ? '—' : tags.passive ? t('被动') : tags.spKind === 'atk' ? t('攻回') : tags.spKind === 'def' ? t('受回') : t('自回');
  const duration = rec.durationType === 'AMMO' ? t('弹药') : seconds > 0 ? `${seconds}s`
    : tags.passive ? t('常驻') : Number(rec.duration) < 0 ? '∞' : t('瞬发');
  return { ...tags, sp: deployment ? t('部署触发') : tags.sp, recovery, duration };
}
