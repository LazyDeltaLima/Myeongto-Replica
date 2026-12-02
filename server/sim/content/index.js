// server/sim/content/index.js — installs all content into a Battle (DESIGN §7).
//
// installContent(battle, { mode }) — applies the per-battle loadout data view (simdata withUnitLoadouts; DESIGN §16),
//   then mode 'full' (default): hand-authored kits (kits/index.js: one file per kit in kits/ops/) with generic
//   fallback + every domain module's install(battle); 'generic': generic kits only, no domain modules;
//   'none': no kits (units never cast skills) and no modules. Every module install runs inside try/catch:
//   a faulty content module is logged and skipped, never crashing the battle.
// setupUnitKit(battle, unit, mode) — resolves a unit's Kit: kits[baseChessId]?.(bb, chess, def) ?? generic.
//   Battle opts.kits ({ [baseChessId]: kitFn }) take precedence (tests / sandboxes).
//   补位 stand-ins (isStandInDef: the def of simdata getStandIn — the chess's ids, another character's body): the kit is
//   kits[def.charId] (the stand-in's own, kits/ops/standin-<codename>.js), never the chess id's — that is the replaced
//   operator's kit; without one, the generic kit plus the talents it can apply exactly (generic.js genericTalents).
//   A stand-in has no default skill: its kit authors every skill it supports in `skills` (selectSkillSpec).
//   自选 pieces (isDiyDef: the def of simdata getDiy — a DIY slot's ids, the picked operator's body) take their kit the
//   same way: kits[def.charId] (an owned 6★'s kits/ops/op-<codename>.js, a prototype's standin-<codename>.js), else the
//   generic kit plus genericTalents; no default skill either (the pick chooses any of the three).
//   Operator loadouts (DESIGN §16): the def is resolved for the unit's selected skill / module (simdata getChess), so
//   the kit receives `chess.skill` = the SELECTED skill record and `bb` = its blackboard (talents / trait / module of
//   the selected module). Kit contract (backward compatible): `{ skill?, skills?: { [skillId]: SkillSpec }, talents,
//   trait, install? }` — the skill spec is `skills[selectedSkillId]` when the kit authors it, else `skill` only when
//   the selected skill is the one it is written for (a chess kit: its own chess's default skill in the default season,
//   kits/home-skills.js, in every season; other kits: the fielded chess's default one), else the GENERIC spec of the
//   selected skill (its generic install, e.g. counter damage, is chained after the kit's). Talents / trait / install of
//   the kit always apply.
//   syncUnitLoadout (called first, before the battle starts): a unit whose def lacks the loadout of its own input entry
//   (id-only data lookups in a multi-player field; an entry without loadout fields = the default) is given its own
//   def; summon pieces follow their owner (an inline `def` of a token entry is kept). Summons spawned AFTER the start
//   are resolved by Battle (getToken(id, owner.defId, owner.def.loadout)), not here.
// registerAllMeta(registry) — calls each domain module's registerMeta(registry) (prep side, server boot).

import { genericKit, genericTalents } from './generic.js';
import { withUnitLoadouts } from '../simdata.js';
import { isPotential } from '../../../shared/potential.js';
/** @import { Battle } from '../Battle.js' */
/** @import { Unit } from '../units.js' */
/** @import { MetaRegistry } from '../../match/effectsMeta.js' */
/**
 * A unit's Kit (the header's contract) and a normalised operator / token def, read field by field. tokens.js and
 * generic.js import both and read any field of them; they narrow with those files' own `any` clean-up.
 * @typedef {{ [key: string]: any, skill?: any, skills?: Record<string, any>, talents?: any[], install?: (battle: Battle, unit: Unit) => void, generic?: boolean }} Kit any: tokens.js / generic.js read untyped kit fields
 * @typedef {Record<string, any>} Def any: tokens.js / generic.js read untyped def fields
 * A registry of kit builders (kits/index.js KitBuilder).
 * @typedef {Readonly<Record<string, unknown>>} KitRegistry
 * A content module, read field by field.
 * @typedef {{ [key: string]: unknown, reserve?: unknown, install?: unknown, registerMeta?: unknown,
 *   kits?: Record<string, unknown>, default?: Record<string, unknown> }} ContentModule
 */

// Content files are loaded with guarded dynamic imports: a module that fails to load (syntax error, throwing
// top-level code, missing file) is logged and replaced by an empty module instead of breaking the server.
/** @param {string} path @returns {Promise<ContentModule>} */
async function safeImport(path) {
  try {
    return await import(path);
  } catch (/** @type {unknown} */ e) {
    console.error(`[content] failed to load ${path}: ${e instanceof Error && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`);
    return {};
  }
}

const KIT_REGISTRY = /** @type {Partial<typeof import('./kits/index.js')>} */ (await safeImport('./kits/index.js'));
const DOMAIN_NAMES = ['tokens', 'devices', 'enemies', 'bosses', 'bonds', 'garrisons', 'items', 'bands', 'choices'];
DOMAIN_NAMES.push('local-patch'); // local patch: enemy fixes (content/local-patch.js)
const DOMAINS = await Promise.all(DOMAIN_NAMES.map((n) => safeImport(`./${n}.js`)));
const tokens = DOMAINS[0];

/**
 * Merged kit registry: baseChessId → (bb, chess, def) => Kit, then the 补位 stand-in kits: stand-in charId → builder
 * (kits/index.js; each kit file is loaded guarded too)
 */
export const KITS = KIT_REGISTRY.KITS ?? Object.freeze({});

/** Domain modules in install order: tokens, devices, enemies, bosses, bonds, garrisons, items, bands, choices. */
export const MODULES = Object.freeze(DOMAIN_NAMES.map((n, i) => /** @type {[string, ContentModule]} */ ([n, DOMAINS[i]])));

/**
 * Whether `def` is a 补位 stand-in: a chess fielded with another character's body (simdata getStandIn — `standInFor` =
 * the replaced operator's charId, `charId` = the stand-in's, which differ).
 * @param {Def | null | undefined} def
 */
export function isStandInDef(def) {
  return !!(def && def.standInFor && def.charId && def.charId !== def.standInFor);
}

/**
 * Whether `def` is a 自选 piece: a DIY slot fielded with a picked operator's body (simdata getDiy — `diyFor` = the slot's
 * base id, `charId` = the operator's).
 * @param {Def | null | undefined} def
 */
export function isDiyDef(def) {
  return !!(def && def.diyFor && def.charId);
}

/** A def whose body is another character than its chess id names (补位 stand-in, 自选 piece): its kit is keyed by charId. */
/** @param {Def | null | undefined} def */
const isOtherBody = (def) => isStandInDef(def) || isDiyDef(def);

/**
 * The kit builder of an operator def in `reg` ({ [key]: (bb, chess, def) => Kit }), or undefined. A stand-in's and a
 * 自选 piece's kit is keyed by its charId (`char_609_acguad`, `char_2027_wang`) and by nothing else: the chess id it keeps
 * names the replaced operator's kit (a DIY slot has none). Any other def: baseId (`…_a`, data/SIM.md), the exact id, or
 * the suffix-less id of DESIGN §5.6's example; failing those, the same operator's chess kit (another season's chess
 * ids, shared/seasons.js: kits/index.js kitKeyOfChar), else its 自选 kit.
 * @param {Def | null | undefined} def @param {KitRegistry | null | undefined} reg
 */
export function kitOf(def, reg) {
  const key = kitKeyOf(def, reg);
  return key != null && reg ? reg[key] : undefined;
}

/**
 * The registry key kitOf resolves `def` to in `reg`, or null.
 * @param {Def | null | undefined} def @param {KitRegistry | null | undefined} reg
 * @returns {string | null}
 */
function kitKeyOf(def, reg) {
  if (!def || !reg) return null;
  if (isOtherBody(def)) return Object.prototype.hasOwnProperty.call(reg, def.charId) ? def.charId : null;
  const bare = String(def.baseId ?? def.id ?? '').replace(/_[ab]$/, '');
  const hit = [def.baseId, def.id, bare].find((k) => k != null && reg[k] !== undefined);
  // a chess kit is its operator's: another season's chess under the same id is mostly another operator (kits/index.js
  // chessKitCode), and takes its own operator's kit below
  const code = hit !== undefined && typeof KIT_REGISTRY.chessKitCode === 'function' ? KIT_REGISTRY.chessKitCode(hit) : null;
  // the body the chess fights with: its character template (`tmplId`, 阿米娅's 医疗 form char_1037_amiya3 — its skills, talents
  // and client data are the template's), else the operator
  const tmpl = def.raw?.tmplId ?? def.tmplId;
  const body = typeof tmpl === 'string' && tmpl ? tmpl : def.charId;
  const other = code != null && typeof body === 'string' && body.replace(/^char_\d+_/, '') !== code;
  if (hit !== undefined && !other) return hit;
  // another season's chess id without a kit file of its operator: the same operator's chess or 自选 kit (kits/index.js kitKeyOfChar)
  const key = typeof KIT_REGISTRY.kitKeyOfChar === 'function' ? KIT_REGISTRY.kitKeyOfChar(body, def.tier) : null;
  return key && reg[key] !== undefined ? key : null;
}

/**
 * The skill a chess kit's `skill` spec is written for: its own chess's default skill in the default season (kits/index.js
 * KIT_HOME_SKILLS), or undefined for a key that is no chess kit file's (自选 / stand-in / season kits, injected kits) —
 * their `skill` goes to the fielded chess's default skill.
 * @param {string | null} key
 * @returns {string | undefined}
 */
function homeSkillOf(key) {
  if (key == null || typeof KIT_REGISTRY.chessKitCode !== 'function' || KIT_REGISTRY.chessKitCode(key) == null) return undefined;
  const home = KIT_REGISTRY.KIT_HOME_SKILLS?.[key];
  return typeof home === 'string' ? home : undefined;
}

/** The generic kit of an operator def; a stand-in's / 自选 piece's also carries the talents generic.js can apply exactly. */
/** @param {Record<string, unknown>} bb @param {Def} raw @param {Def} def @returns {Kit} */
function fallbackKit(bb, raw, def) {
  const k = genericKit(bb, raw, def);
  if (!isOtherBody(def)) return k;
  const talents = genericTalents(def);
  return talents.length ? { ...k, talents: [...(k.talents ?? []), ...talents] } : k;
}

/** Resolve the Kit of an ally unit. Never throws (falls back to the generic kit). @param {Battle} battle @param {Unit} unit @param {string} [mode] @returns {Kit} */
export function setupUnitKit(battle, unit, mode = 'full') {
  try { syncUnitLoadout(battle, unit); } catch (e) { battle._handlerError?.('loadout', unit, e); }
  if (mode === 'none') return {};
  const def = unit.def || {};
  const raw = def.raw ?? def;
  const bb = def.skill?.bb ?? {};
  if (unit.kind === 'token') {
    const tk = mode === 'full' ? (tokens.kits?.[def.id] ?? tokens.default?.[def.id]) : null;
    if (typeof tk === 'function') {
      try { const k = tk(bb, raw, def); if (k) return k; } catch (e) { battle._handlerError(`tokenKit:${def.id}`, unit, e); }
    }
    return def.skill ? genericKit(bb, raw, def) : {};
  }
  if (unit.kind !== 'op') return {};
  const injected = battle.opts && battle.opts.kits;
  if (mode === 'full' || injected) {
    const injectedKey = kitKeyOf(def, injected);
    const key = injectedKey ?? (mode === 'full' ? kitKeyOf(def, KITS) : null);
    const f = key == null ? undefined : (injectedKey != null ? injected : KITS)[key];
    if (typeof f === 'function') {
      try {
        const k = f(bb, raw, def);
        if (k) return selectSkillSpec(k, bb, raw, def, homeSkillOf(key));
      } catch (e) {
        battle._handlerError(`kit:${isOtherBody(def) ? def.charId : def.baseId}`, unit, e);
      }
    }
  }
  return fallbackKit(bb, raw, def);
}

/** A unit's own PlayerBattleInput entry (operators: kind ≠ 'token'; tokens: kind 'token'), or null. */
/** @param {Unit} unit */
function inputEntry(unit) {
  const list = unit && unit.player && unit.player.input && Array.isArray(unit.player.input.units) ? unit.player.input.units : null;
  if (!list || unit.uid == null) return null;
  const tok = unit.kind === 'token';
  return list.find((/** @type {{ uid?: unknown, kind?: unknown } | null} */ v) => v && v.uid === unit.uid && (v.kind === 'token') === tok) ?? null;
}

/**
 * The loadout `{ skillIndex, moduleId }` a unit's PlayerBattleInput entry gives; an entry without loadout fields means
 * the DEFAULT loadout (`{}`), never "whatever the data view maps this chess id to" (another player's choice in a
 * multi-player field). `standIn: true` rides along (补位: the stand-in def whatever the skill / module fields say), as
 * do `diy` (自选: the pick of a DIY slot's piece) and `potential` (0.2.2: 1–6, never a stand-in's). Null when the unit
 * has no input entry.
 * @param {Unit} unit
 */
function inputLoadout(unit) {
  const x = inputEntry(unit);
  if (!x) return null;
  const extra = {
    ...(x.standIn === true ? { standIn: true } : null),
    ...(x.diy && typeof x.diy === 'object' ? { diy: x.diy } : null),
    ...(x.standIn !== true && isPotential(x.potential) ? { potential: x.potential } : null),
  };
  if (x.skillIndex == null && x.moduleId == null) return extra;
  return { skillIndex: x.skillIndex ?? null, moduleId: x.moduleId ?? null, ...extra };
}

/** Put a def on a not-yet-deployed ally (the fields Battle._makeAlly takes from the def). */
/** @param {Unit} unit @param {Def} def */
function swapDef(unit, def) {
  const st = def.stats;
  unit.def = def;
  unit.defId = def.id;
  unit.name = def.name;
  unit.rangeGrid = def.rangeGrid;
  Object.assign(unit.base, {
    maxHp: st.maxHp, atk: st.atk, def: st.def, res: st.res, aspd: st.aspd, bat: st.bat, blockCnt: st.blockCnt,
    spRecovery: st.spRecovery, tauntLevel: st.tauntLevel, massLevel: st.massLevel, hpRecoveryPerSec: st.hpRecoveryPerSec,
    cost: st.cost, respawnTime: st.respawnTime,
  });
  unit.markDirty?.();
  unit.hp = unit.s ? unit.s.maxHp : st.maxHp;
}

/**
 * Loadout exactness (DESIGN §16) before the battle starts: an operator whose def does not carry the loadout of its own
 * PlayerBattleInput entry (the per-battle data view resolves id-only lookups per chess id — two players of one field
 * may give the same chess different loadouts) gets the def of its own loadout — an entry without loadout fields means
 * the default — and a summon piece follows its owner's (unless its entry carries an inline `def`). A no-op when the def
 * already matches (Battle passing the unit's loadout to getChess / getToken).
 * @param {Battle} battle @param {Unit} unit
 */
export function syncUnitLoadout(battle, unit) {
  if (!battle || battle.started || !unit || unit.deployed || !unit.def || !battle.data) return;
  if (unit.kind === 'op') {
    const lo = inputLoadout(unit);
    if (!lo || typeof battle.data.getChess !== 'function') return;
    // an entry without loadout fields only needs a look when the def carries a non-default loadout
    if (!Object.keys(lo).length && !(unit.def.loadout && unit.def.loadout.isDefault === false)) return;
    const want = battle.data.getChess(unit.def.id, lo);
    if (want && want !== unit.def && want.id === unit.def.id) swapDef(unit, want);
  } else if (unit.kind === 'token' && unit.ownerUnit && unit.ownerUnit.kind === 'op' && typeof battle.data.getToken === 'function') {
    // an explicit inline def of the input entry (Battle `_tokenDef(id, owner, inp.def)`) is never replaced
    if (inputEntry(unit)?.def) return;
    const owner = unit.ownerUnit;
    syncUnitLoadout(battle, owner);
    if (!owner.def || !owner.def.loadout) return;
    const want = battle.data.getToken(unit.def.id, owner.def.id, owner.def.loadout);
    if (want && want !== unit.def && want.id === unit.def.id) swapDef(unit, want);
  }
}

/** Id of the selected skill of an operator def (null without a skill). */
/** @param {Def | null | undefined} def */
const selectedSkillId = (def) => def?.skill?.id ?? def?.raw?.skill?.skillId ?? null;

/**
 * True when the def's selected skill is the chess's default skill (no loadout info ⇒ default). Never for a stand-in:
 * the skill it fields is the one its chess names (S2 on one chess, S3 on another), so its kit authors each in `skills`;
 * nor for a 自选 piece (the pick chooses any of its skills).
 */
/** @param {Def | null | undefined} def */
const skillIsDefault = (def) => !isOtherBody(def) && (!def?.loadout || def.loadout.skillIsDefault !== false);

/**
 * Whether the kit's `skill` spec is the one of the def's selected skill: a chess kit's is written for its own chess's
 * default skill (`home`, homeSkillOf), the same skill in every season — 规程 fields 盟约's operators under other chess
 * whose default skill may differ (卡涅利安: S3 there, S2 in 盟约), and keying it on the fielded chess's default gave
 * 卡涅利安's S2 there the generic spec, binding on every attack. Without a `home`, the fielded chess's default skill.
 * @param {Def | null | undefined} def @param {string | undefined} home
 */
const kitSkillFits = (def, home) => (home !== undefined ? !isOtherBody(def) && selectedSkillId(def) === home : skillIsDefault(def));

/**
 * The kit with the skill spec of the SELECTED skill (see header): `kit.skills[id]` → `kit.skill` (the skill it is written
 * for — a chess kit's own chess's default skill `home`, else the fielded chess's default; never for a stand-in:
 * kitSkillFits) → the generic spec. Returns the kit itself when nothing changes; `kit.skillSource` tells which one was
 * used ('skills' | 'kit' | 'generic').
 * @param {Kit} kit hand-authored kit @param {Record<string, unknown>} bb @param {Def} raw @param {Def} def
 * @param {string} [home] the skill a chess kit's `skill` is written for (homeSkillOf)
 * @returns {Kit}
 */
export function selectSkillSpec(kit, bb, raw, def, home) {
  const id = selectedSkillId(def);
  const map = kit && kit.skills && typeof kit.skills === 'object' ? kit.skills : null;
  if (id && map && Object.prototype.hasOwnProperty.call(map, id)) return { ...kit, skill: map[id] ?? null, skillSource: 'skills' };
  if (kitSkillFits(def, home)) return kit;
  const g = genericKit(bb, raw, def);
  const own = typeof kit.install === 'function' ? kit.install : null;
  const gen = typeof g.install === 'function' ? g.install : null;
  /** @type {Kit} */
  const out = { ...kit, skill: g.skill ?? null, skillSource: 'generic' };
  if (own && gen) out.install = (battle, unit) => { own(battle, unit); gen(battle, unit); };
  else if (gen) out.install = gen;
  return out;
}

/**
 * Whether the kit of `def` has a hand-authored spec for its selected skill (tools/kit-coverage.mjs, tests): `skills`
 * entry, or the kit's `skill` for the default skill when the kit is not the generic fallback. Never throws.
 * @param {Def} def @param {KitRegistry} [kits]
 * @returns {'skills'|'kit'|'generic'|'none'} where the spec comes from ('none' = no kit function at all)
 */
export function skillSpecSource(def, kits = KITS) {
  const key = kitKeyOf(def, kits);
  const f = key == null ? undefined : kits[key];
  if (typeof f !== 'function') return 'none';
  let k = null;
  try { k = f(def.skill?.bb ?? {}, def.raw ?? def, def); } catch { return 'generic'; }
  if (!k || k.generic) return 'generic';
  const id = selectedSkillId(def);
  if (id && k.skills && Object.prototype.hasOwnProperty.call(k.skills, id)) return 'skills';
  return kitSkillFits(def, homeSkillOf(key)) && k.skill !== undefined ? 'kit' : 'generic';
}

/**
 * Install kits for every ally unit and (mode 'full') every domain module. First, a Battle constructed without the spec
 * path (server-run fields, bot rehearsals, tests) gets the same per-battle loadout data view createBattleFromSpec uses
 * (simdata withUnitLoadouts over its players' inputs), so summons spawned during the battle (`getToken(id, owner)`)
 * and every other id-only lookup resolve the owner's selected skill / module there too (DESIGN §16).
 * @typedef {Array<((b: Battle) => void) | { install?: (b: Battle) => void }>} ExtraContent modules a test or a sandbox adds
 * @param {Battle} battle @param {{ mode?: string, extra?: ExtraContent | null }} [opts]
 */
export function installContent(battle, { mode = 'full', extra = null } = {}) {
  try {
    const view = withUnitLoadouts(battle.data, (battle.players || []).map((p) => p && p.input));
    if (view && view !== battle.data) battle.data = view;
  } catch (e) { battle._handlerError?.('loadoutView', null, e); }
  // reserve operators first (a module's `reserve(battle)`: 整备区 pieces content may field — battle/players.js
  // createReserveAlly), so every module's install below sees them as it sees the board's operators
  if (mode === 'full') {
    for (const [name, mod] of MODULES) {
      if (typeof mod.reserve !== 'function') continue;
      try { mod.reserve(battle); } catch (e) { battle._handlerError(`content:${name}.reserve`, null, e); }
    }
  }
  for (const u of battle.allyUnits) {
    if (u.kit) continue;
    try { battle._setupUnit(u); } catch (e) { battle._handlerError('setupUnit', u, e); }
  }
  if (mode === 'full') {
    for (const [name, mod] of MODULES) {
      if (typeof mod.install !== 'function') continue;
      try { mod.install(battle); } catch (e) { battle._handlerError(`content:${name}`, null, e); }
    }
  }
  for (const m of extra || []) {
    try { (typeof m === 'function' ? m : m.install)?.(battle); } catch (e) { battle._handlerError('content:extra', null, e); }
  }
}

/**
 * Prep-side registration of every domain module (server boot). `data`: the season's data whose records some handlers
 * are built from (shared/seasons.js; absent: the default season's).
 * @param {MetaRegistry} registry @param {Readonly<Record<string, unknown>>} [data]
 */
export function registerAllMeta(registry, data) {
  for (const [name, mod] of MODULES) {
    if (typeof mod.registerMeta !== 'function') continue;
    try { mod.registerMeta(registry, data); } catch (e) { console.error(`[content] ${name}.registerMeta failed:`, e); }
  }
}
