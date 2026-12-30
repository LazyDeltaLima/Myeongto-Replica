// server/sim/content/coverage.js — how much of a season's bond, equipment and 特质 data the content code acts on.
//
// coverage(data, prep) → { bonds, items, garrisons, bands, runes, codes, totals }: one row per (bond, buff template), per
// (item key, buff key), per (特质 event type, effect key), per (strategy, buff key), per stage rune and per table code a
// handler reads, each `ok` / `partial` (`missing` names what is not done) / `none`.
// It asks "is the buff key the handler expects in the record", not "is there a handler for the id": a season that
// reuses an id with other buffs shows up (`wrong` lists the handler keys that run on a record without their buff).
// Battle side: the tables the handler files export; prep side: the season's registry (server/match/effectsMeta.js
// registryFor(data) — passed in, the sim does not import the match). Used by tools/season-coverage.mjs and
// test/content/coverage.test.js.
//
//   bonds      a buff's template is its bbStr.key, else its key; sub-keys (`…[enemy]`, `…[share]`, `…[tile_listener]`)
//              belong to their parent template, `…_power` is a template of its own. BOND_TEMPLATES below lists what
//              the bond files (bonds/dispatch.js) and the match engine handle, for which bonds
//   items      battle runes (env_gbuff_new*, char_dynamic_ability_new) by bbStr.key: items/battle.js stat buffs, the
//              buff-key behaviours (items/effects/*.js), the hammers, or an item-keyed behaviour that reads that key
//              (items/battle.js HANDLED.byItem lists what each reads); a stat buff is `partial` when it carries a number
//              statMods does not read (HANDLED.statParams); the other buffs (prep) by key, a key
//              another season renamed read as the default season's (items/aliases.js): a built-in buff-key handler
//              (server/match/builtinMeta.js) or a content one (items/meta.js PREP_BUFF_KEYS), registered on the item
//   garrisons  IN_BATTLE: garrisons/battle.js BATTLE_GARRISON_KEYS, and the option values it reads (GARRISON_OPTIONS:
//              bond_type, bond_add_type, conditionkey, range_id, garrison_type);
//              SERVER_*: a `garrison:<effectKey>` handler in the registry and a hook for the event type
//   bands      every buff of every 指令 stage (bands.json `skills`, else the band's buffs): battle runes by bbStr.key
//              (bands/battle.js BATTLE_BUFF_KEYS), the others by key — bands/meta.js PREP_BAND_KEYS (registered as
//              `band:<bandId>`), BAND_KEYS_ELSEWHERE below (a global, the bond code); `stages` names the stages a row's
//              key is in, `skill` their skill types (PASSIVE / ACTIVE / NONE)
//   runes      every rune and global buff of the battle level of a stage a match plays (active, or a custom-mode first-half
//              field): `ok` when it changes nothing on that field (`inert`: its tile filter names no tile of the field, or
//              its character filter only aliases — the client matches a rune's `char` against the table key, never an
//              alias) or when devices.js LEVEL_RUNES_READ applies it (each blackboard number read, or `unread` with why);
//              `partial` names the numbers it does not read, `none` a rune nothing applies
//   codes      every code a handler reads through a table of its own (codes.js TABLE_CODES: check_ab_flag, ep_type,
//              add_method, dir, unlockType …): `partial` names each value of the season's records the handler does not
//              know (it does nothing on it), with the records; `values` lists what the season's records carry
//
// What the report does not check — `none 0 · partial 0` does not mean everything is implemented:
//   bonds      the template only, not its numbers: an installer that finds a number missing or under another name does
//              nothing, and the row stays `ok`
//   items      battle: the numbers of a buff-key, item-keyed or hammer behaviour (stat buffs' are checked). Prep: only
//              that a handler is registered for the buff key, not that it reads the record's blackboard — 教鞭 offers the
//              战术特训 cards and “神秘顾客” a band bounty whatever their `choice_event` says, and the two, which share
//              `trap_create_self_choice`, are told apart by the item's other key (trap_disney_special)
//   garrisons  numbers and ids (bond, chess, pool); the prep handlers' enumerated values are the `codes` rows
//   bands      the buff key only, not its numbers

import { buffsOf, itemKeyOf } from './support/index.js';
import { HANDLED as ITEM_BATTLE } from './items/battle.js';
import { PREP_BUFF_KEYS as ITEM_PREP } from './items/meta.js';
import { canonicalBuffKey } from './items/aliases.js';
import { BATTLE_GARRISON_KEYS, GARRISON_OPTIONS, TRIGGERED_KEYS } from './garrisons/battle.js';
import { bondTemplate } from './bonds/shared.js';
import { handledTemplates, bondEffectReplacements, unwrittenTemplates } from './bonds/dispatch.js';
import { BATTLE_BUFF_KEYS as BAND_BATTLE } from './bands/battle.js';
import { PREP_BAND_KEYS as BAND_PREP, bandStages } from './bands/meta.js';
import { LEVEL_RUNES_READ } from './devices.js';
import { CUSTOM_FIRST_HALF_STAGES } from '../../../shared/ruleset.js';
import { TABLE_CODES } from './codes.js';

export { bondTemplate };

/**
 * @typedef {Record<string, any>} SeasonData a season's data (gamedata getData / shared/seasons.js)
 * @typedef {{ bonds: string[] | null, side: string, where: string, partial?: string[], registry?: boolean, src?: string }} BondDecl
 * @typedef {{ registry: { get(key: string): object | null } | null, builtinItemBuffKeys: readonly string[], garrisonHooks: Record<string, string> }} Prep
 * @typedef {{ domain: string, missing: string[], wrong: string[], status: 'ok' | 'partial' | 'none', [key: string]: any }} CoverageRow
 * @typedef {{ ok: number, partial: number, none: number, wrong: number }} Tally
 */

/**
 * Bond buff templates the code handles: template → { bonds (null: any bond), side, where, partial?, registry?, src? },
 * from the TEMPLATES of the bond files (bonds/dispatch.js handledTemplates) and the match engine's rules. `partial` lists what of the template is
 * not written yet; `registry: false`: a prep rule of the match engine, not a registered handler.
 * @type {Readonly<Record<string, BondDecl>>}
 */
export const BOND_TEMPLATES = Object.freeze({
  ...handledTemplates(),
  // the match engine — prep (投资人's ×2 / ×3 获得时 in the dispatcher, 调和's +1 core count in bondsMeta.js)
  bond_layer_char_garrison_bonus: { bonds: ['investShip'], side: 'prep', where: '../../match/effectsMeta.js', src: 'investShip', registry: false },
  other_bond_add_trigger_cnt: { bonds: ['maniShip'], side: 'prep', where: '../../match/bondsMeta.js', src: 'maniShip', registry: false },
});

const RUNE_KEYS = new Set(['env_gbuff_new', 'env_gbuff_new_with_verify', 'char_dynamic_ability_new']);

/** Strategy buff keys handled outside the band's own handler: key → where. @type {Readonly<Record<string, string>>} */
const BAND_KEYS_ELSEWHERE = Object.freeze({
  round_start_all_player_change_enemy_2: 'bands/meta.js duckGlobal (a global)',
});

/** @param {string} domain @param {{ status: CoverageRow['status'], [key: string]: any }} fields @returns {CoverageRow} */
function row(domain, fields) {
  return { domain, missing: [], wrong: [], ...fields };
}

/** @param {SeasonData} data @param {Prep} prep */
function bondRows(data, { registry }) {
  /** @type {CoverageRow[]} */
  const rows = [];
  for (const [bondId, rec] of Object.entries(data?.bonds ?? {})) {
    const seen = new Map();
    for (const b of Array.isArray(rec?.buffs) ? rec.buffs : []) {
      const t = bondTemplate(b);
      if (!t || seen.has(t)) continue;
      const decl = BOND_TEMPLATES[t];
      const mine = decl && (!decl.bonds || decl.bonds.includes(bondId)) ? decl : null;
      const r = row('bonds', { id: bondId, key: t, side: mine?.side ?? (RUNE_KEYS.has(b.key) ? 'battle' : 'prep'), where: mine?.where ?? null, status: 'none' });
      if (mine) {
        r.status = mine.partial?.length ? 'partial' : 'ok';
        if (mine.partial) r.missing.push(...mine.partial);
        if (mine.side === 'prep' && mine.registry !== false && registry && !registry.get(`bond:${bondId}`)) {
          r.status = 'none';
          r.missing.push(`no bond:${bondId} handler in the registry`);
        }
      } else if (decl) r.missing.push(`the template is handled for ${/** @type {string[]} */ (decl.bonds).join(', ')} only`);
      seen.set(t, r);
      rows.push(r);
    }
  }
  return rows;
}

/** @param {SeasonData} data @param {Prep} prep */
function itemRows(data, { registry, builtinItemBuffKeys }) {
  /** @type {CoverageRow[]} */
  const rows = [];
  const items = data?.items ?? {};
  const builtin = new Set(builtinItemBuffKeys ?? []);
  /** item key → { ids, battle: Map(bbKey → the numbers its buffs carry), prep: Set(key) } */
  const byKey = new Map();
  for (const [id, rec] of Object.entries(items)) {
    if (!rec) continue;
    const key = itemKeyOf(id, data);
    let e = byKey.get(key);
    if (!e) { e = { ids: [], battle: new Map(), prep: new Set() }; byKey.set(key, e); }
    e.ids.push(id);
    for (const b of buffsOf(rec)) {
      if (!RUNE_KEYS.has(b.key)) { if (b.key) e.prep.add(b.key); } else if (b.bbKey) {
        let nums = e.battle.get(b.bbKey);
        if (!nums) { nums = new Set(); e.battle.set(b.bbKey, nums); }
        for (const [p, v] of Object.entries(b.p)) if (typeof v === 'number') nums.add(p);
      }
    }
  }
  for (const [key, e] of byKey) {
    const byItem = ITEM_BATTLE.byItem[key];
    const battleAsked = new Set(byItem ?? []);
    const hammer = ITEM_BATTLE.hammerOf(key, data);
    const handler = registry ? registry.get(`item:${key}`) : null;
    const wrongBattle = byItem && battleAsked.size && ![...battleAsked].some((k) => e.battle.has(k))
      ? [`items/battle.js ${key} asks for ${[...battleAsked].join(', ')}`] : [];
    const ids = e.ids.slice().sort();
    for (const bb of [...e.battle.keys()].sort()) {
      // an item-keyed behaviour that asks for no buff (双模机械臂: an empty blackboard) is the item's own: it handles what
      // the buff tables do not
      const ok = ITEM_BATTLE.statBuffs.has(bb) || ITEM_BATTLE.byBuff.includes(bb) || battleAsked.has(bb) || hammer?.bbKey === bb
        || (!!byItem && !battleAsked.size);
      const missing = ITEM_BATTLE.statBuffs.has(bb)
        ? [...(e.battle.get(bb) ?? [])].filter((p) => !ITEM_BATTLE.statParams.includes(p)).sort().map((p) => `stat ${p} is not read`) : [];
      rows.push(row('items', { id: key, key: bb, side: 'battle', ids, status: !ok ? 'none' : missing.length ? 'partial' : 'ok', missing, wrong: wrongBattle }));
    }
    for (const k of [...e.prep].sort()) {
      const c = canonicalBuffKey(k);
      const ok = !!handler && (builtin.has(c) || ITEM_PREP.includes(c));
      rows.push(row('items', { id: key, key: k, side: 'prep', ids, status: ok ? 'ok' : 'none', ...(c !== k ? { alias: c } : null) }));
    }
  }
  return rows;
}

/** @param {SeasonData} data @param {Prep} prep */
function garrisonRows(data, { registry, garrisonHooks }) {
  /** @type {Map<string, CoverageRow>} */
  const rows = new Map();
  const battleKeys = new Set([...BATTLE_GARRISON_KEYS, 'NONE']);
  const hooks = garrisonHooks ?? {};
  for (const [gid, g] of Object.entries(data?.garrisons ?? {})) {
    if (!g || !g.effectKey) continue;
    const inBattle = g.eventType === 'IN_BATTLE';
    const rk = `${g.eventType}|${g.effectKey}`;
    let r = rows.get(rk);
    if (!r) {
      let /** @type {'ok' | 'none' | undefined} */ status, /** @type {string[]} */ missing = [];
      if (inBattle) status = battleKeys.has(g.effectKey) ? 'ok' : 'none';
      else if (!hooks[g.eventType]) { status = 'none'; missing = [`no hook for ${g.eventType}`]; } else status = registry?.get(`garrison:${g.effectKey}`) ? 'ok' : 'none';
      r = row('garrisons', { id: g.effectKey, key: g.eventType, side: inBattle ? 'battle' : 'prep', ids: [], status, missing });
      rows.set(rk, r);
    }
    r.ids.push(gid);
    if (!inBattle || r.status === 'none') continue;
    const s = g.bbStr ?? {};
    for (const opt of /** @type {const} */ (['bond_type', 'bond_add_type', 'conditionkey', 'range_id', 'garrison_type'])) {
      const v = s[opt];
      if (v == null || v === '') continue;
      /** @type {readonly string[]} */
      const known = opt === 'range_id' ? /** @type {Readonly<Record<string, readonly string[]>>} */ (GARRISON_OPTIONS.range_id)[g.effectKey] ?? [] : GARRISON_OPTIONS[opt];
      if (known.includes(v)) continue;
      const m = `${opt}=${v}`;
      const at = r.missing.find((x) => x.startsWith(`${m} `));
      if (at) r.missing[r.missing.indexOf(at)] = `${at.slice(0, -1)}, ${gid})`;
      else r.missing.push(`${m} (${gid})`);
      r.status = 'partial';
    }
    // 规程 garrison_trigger_buff: the event runs an effect garrison by its key (garrisons/effects/triggered.js)
    const tk = s.garrison_type === 'garrison_trigger_buff' ? s.garrison_trigger_buff_key : null;
    if (tk && !TRIGGERED_KEYS.includes(tk)) {
      const m = `garrison_trigger_buff_key=${tk}`;
      const at = r.missing.find((x) => x.startsWith(`${m} `));
      if (at) r.missing[r.missing.indexOf(at)] = `${at.slice(0, -1)}, ${gid})`;
      else r.missing.push(`${m} (${gid})`);
      r.status = 'partial';
    }
  }
  return [...rows.values()];
}

/** @param {SeasonData} data @param {Prep} prep */
function bandRows(data, { registry }) {
  /** @type {CoverageRow[]} */
  const rows = [];
  const battle = new Set(BAND_BATTLE);
  const prep = new Set(BAND_PREP);
  const effects = data?.effects ?? {};
  const effectOf = (/** @type {string} */ id) => (Object.hasOwn(effects, id) ? effects[id] : null);
  /** @param {string} bandId @param {Record<string, any>} rec @param {string} key @param {boolean} rune */
  const newRow = (bandId, rec, key, rune) => {
    if (key === 'auto_chess_effect_replace') {
      // the bond direction switch (bonds/dispatch.js swapBondRecord): partial while a target direction is unwritten
      const missing = [...bondEffectReplacements(rec)].flatMap(([, to]) => unwrittenTemplates(effectOf(to)).map((t) => `${to}: ${t}`));
      return row('bands', { id: bandId, key, side: 'battle', where: 'bonds/dispatch.js swapBondRecord', status: missing.length ? 'partial' : 'ok', missing });
    }
    if (rune || battle.has(key)) return row('bands', { id: bandId, key, side: 'battle', where: battle.has(key) ? 'bands/battle.js' : null, status: battle.has(key) ? 'ok' : 'none' });
    if (BAND_KEYS_ELSEWHERE[key]) return row('bands', { id: bandId, key, side: 'prep', where: BAND_KEYS_ELSEWHERE[key], status: 'ok' });
    if (!prep.has(key)) return row('bands', { id: bandId, key, side: 'prep', where: null, status: 'none' });
    if (registry && !registry.get(`band:${bandId}`)) return row('bands', { id: bandId, key, side: 'prep', where: null, status: 'none', missing: [`no band:${bandId} handler in the registry`] });
    return row('bands', { id: bandId, key, side: 'prep', where: 'bands/meta.js', status: 'ok' });
  };
  for (const [bandId, rec] of Object.entries(data?.bands ?? {})) {
    const byKey = new Map();
    for (const st of bandStages(rec)) {
      for (const b of buffsOf(st)) {
        const rune = RUNE_KEYS.has(b.key) && !!b.bbKey;
        const key = rune ? b.bbKey : b.key;
        if (!key) continue;
        let r = byKey.get(key);
        if (!r) {
          r = { ...newRow(bandId, rec, key, rune), stages: [], skill: [] };
          byKey.set(key, r);
          rows.push(r);
        }
        if (st.effectId && !r.stages.includes(st.effectId)) r.stages.push(st.effectId);
        if (st.type && !r.skill.includes(st.type)) r.skill.push(st.type);
      }
    }
  }
  return rows;
}

/**
 * Every (record id, key, value of field) a code declaration of codes.js reads in the season's data.
 * @param {SeasonData} data @param {typeof TABLE_CODES[number]} decl
 */
function codeValues(data, decl) {
  /** @type {{ id: string, key: string, v: any }[]} */
  const out = [];
  const val = (/** @type {any} */ v) => (v == null || v === '' ? null : v);
  if (decl.table === 'garrisons') {
    for (const [gid, g] of Object.entries(data?.garrisons ?? {})) {
      if (!g || !g.effectKey) continue;
      if (decl.keys ? !decl.keys.includes(g.effectKey) : decl.event === '!IN_BATTLE' ? g.eventType === 'IN_BATTLE' : g.eventType !== decl.event) continue;
      const v = val(g.bb?.[decl.field] ?? g.bbStr?.[decl.field]);
      if (v != null) out.push({ id: gid, key: g.effectKey, v });
    }
    return out;
  }
  for (const [bandId, rec] of Object.entries(data?.bands ?? {})) {
    for (const st of bandStages(rec)) {
      if (decl.table === 'bandNext') {
        const v = val(st?.next?.[decl.field]);
        if (v != null) out.push({ id: st.effectId ?? bandId, key: bandId, v });
      } else for (const b of buffsOf(st)) if (/** @type {readonly string[]} */ (decl.keys).includes(b.key) || /** @type {readonly string[]} */ (decl.keys).includes(b.bbKey)) { const v = val(b.p[decl.field]); if (v != null) out.push({ id: st.effectId ?? bandId, key: b.bbKey ?? b.key, v }); }
    }
  }
  if (decl.table !== 'buffs') return out;
  for (const name of ['items', 'bonds', 'effects']) {
    for (const [id, rec] of Object.entries(data?.[name] ?? {})) {
      for (const b of buffsOf(rec)) if (/** @type {readonly string[]} */ (decl.keys).includes(b.key) || /** @type {readonly string[]} */ (decl.keys).includes(b.bbKey)) { const v = val(b.p[decl.field]); if (v != null) out.push({ id, key: b.bbKey ?? b.key, v }); }
    }
  }
  return out;
}

/** @param {SeasonData} data @param {Prep} prep */
function codeRows(data, { garrisonHooks }) {
  const events = Object.keys(garrisonHooks ?? {});
  return TABLE_CODES.map((decl) => {
    const knownOf = (/** @type {string} */ key) => (decl.known === 'garrisonEvents' ? events : typeof decl.known === 'function' ? decl.known(key) : decl.known).map(String);
    const unknown = new Map();
    const seen = new Set();
    for (const { id, key, v } of codeValues(data, decl)) {
      seen.add(String(v));
      if (knownOf(key).includes(String(v))) continue;
      const m = `${decl.field}=${v}`;
      if (!unknown.has(m)) unknown.set(m, new Set());
      unknown.get(m).add(id);
    }
    const missing = [...unknown].map(([m, list]) => `${m} (${[...list].sort().join(', ')})`);
    return row('codes', { id: decl.where, key: decl.field, side: decl.side, ids: decl.keys ? [...decl.keys] : [], values: [...seen].sort(), status: missing.length ? 'partial' : 'ok', missing });
  });
}

/** Stages a match can be fought on: the pool's (active) and the custom mode's first-half fields. @param {SeasonData} data @returns {Record<string, any>[]} */
function playedStages(data) {
  return Object.values(data.stages || {}).filter((st) => st && (st.active || CUSTOM_FIRST_HALF_STAGES.includes(st.id)));
}

/** @param {SeasonData} data */
function runeRows(data) {
  /** @type {CoverageRow[]} */
  const rows = [];
  for (const st of playedStages(data)) {
    const tileKeys = new Set(Object.values(st.tiles || {}).map((t) => t?.tileKey).filter(Boolean));
    for (const [kind, list] of [['rune', st.runes], ['globalBuff', st.globalBuffs]]) {
      for (const rune of Array.isArray(list) ? list : []) {
        const bbStr = rune.bbStr || {};
        /** @type {string[] | null} */
        const chars = typeof bbStr.char === 'string' ? bbStr.char.split('|') : null;
        /** @type {string[] | null} */
        const tiles = typeof bbStr.tile === 'string' ? bbStr.tile.split('|') : null;
        const target = chars ? bbStr.char : tiles ? bbStr.tile : null;
        const r = row('runes', { id: st.id, side: 'battle', kind, key: rune.key, target, status: 'none', inert: null, where: null });
        if (tiles && !tiles.some((t) => tileKeys.has(t))) r.inert = 'no tile of its filter on the field';
        else if (chars && chars.every((c) => c.includes('#'))) r.inert = 'its character filter is aliases only (the client matches table keys)';
        if (r.inert) { r.status = 'ok'; rows.push(r); continue; }
        const read = chars?.map((c) => LEVEL_RUNES_READ[`${rune.key}@${c}`]).find(Boolean) ?? LEVEL_RUNES_READ[rune.key] ?? null;
        if (read) {
          r.where = read.where;
          r.missing = Object.keys(rune.bb || {}).filter((k) => !read.reads.includes(k) && !(k in (read.unread || {})));
          r.status = r.missing.length ? 'partial' : 'ok';
        } else r.missing = [`${rune.key} is applied nowhere (${Object.keys(rune.bb || {}).join(', ') || 'no numbers'})`];
        rows.push(r);
      }
    }
  }
  return rows;
}

/** @param {CoverageRow[]} rows */
function tally(rows) {
  /** @type {Tally} */
  const t = { ok: 0, partial: 0, none: 0, wrong: 0 };
  for (const r of rows) { t[r.status]++; if (r.wrong.length) t.wrong++; }
  return t;
}

/**
 * The coverage of a season's data. The prep side comes from the match (passed in: the sim does not import it):
 * `registry` the season's prep registry (effectsMeta.js registryFor(data)), `builtinItemBuffKeys` the buff keys the
 * built-in item handlers act on (builtinMeta.js BUILTIN_ITEM_BUFF_KEYS), `garrisonHooks` the 特质 event types with a
 * hook (effectsMeta.js GARRISON_HOOK) — tools/season-coverage.mjs coverageOf passes all three. Without them the prep
 * side reads as not handled.
 * @param {SeasonData} data a season's data (gamedata getData / shared/seasons.js)
 * @param {{ registry?: { get(key: string): object | null } | null, builtinItemBuffKeys?: readonly string[], garrisonHooks?: Record<string, string> }} [prep]
 */
export function coverage(data, prep = {}) {
  const p = { registry: prep.registry ?? null, builtinItemBuffKeys: prep.builtinItemBuffKeys ?? [], garrisonHooks: prep.garrisonHooks ?? {} };
  const bonds = bondRows(data, p);
  const items = itemRows(data, p);
  const garrisons = garrisonRows(data, p);
  const bands = bandRows(data, p);
  const runes = runeRows(data);
  const codes = codeRows(data, p);
  return { bonds, items, garrisons, bands, runes, codes, totals: { bonds: tally(bonds), items: tally(items), garrisons: tally(garrisons), bands: tally(bands), runes: tally(runes), codes: tally(codes) } };
}

