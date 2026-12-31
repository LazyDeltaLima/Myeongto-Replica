// public/js/render/fx/speeds.js — sim projectile speeds (one module-level table) and the flight-time lookup.

import { PROJ } from '../style.js';

/**
 * The sim's projectile speeds (server/sim/constants.js PROJECTILE_SPEEDS — pure data, served read-only at
 * /sim/constants.js with the rest of the client-side sim, DESIGN §14): a shot's visual flight ends when the sim lands it,
 * i.e. with its damage number. Loaded once in a browser (the game already has the module from its battle runner);
 * until it arrives — and in Node, where '/sim/' is no module path — style.js PROJ speeds (a copy the unit tests keep
 * equal to the sim's) stand in.
 */
/** @type {Record<string, unknown> | null} */
let simSpeeds = null;

/**
 * Use the sim's speeds (tiles per game second): `table` = PROJECTILE_SPEEDS by kind, `boomerangReturn` =
 * BOOMERANG_RETURN_SPEED (the sim's visual kind of a boomerang flying back); null = style.js PROJ only.
 * @param {Record<string, unknown> | null} table
 * @param {unknown} [boomerangReturn]
 */
export function setSimProjectileSpeeds(table, boomerangReturn = null) {
  if (!table || typeof table !== 'object') { simSpeeds = null; return; }
  simSpeeds = Object.assign({}, table);
  if (Number(boomerangReturn) > 0) simSpeeds.boomerangReturn = Number(boomerangReturn);
}

if (typeof window !== 'undefined' && typeof window.location?.origin === 'string') {
  // beside this module (the page's /b/<tag>/ build, server/http/buildTag.js), as battle/runner.js loads the sim
  import(new URL('../../../sim/constants.js', import.meta.url).href).then((m) => { if (m?.PROJECTILE_SPEEDS) setSimProjectileSpeeds(m.PROJECTILE_SPEEDS, m.BOOMERANG_RETURN_SPEED); }, () => {});
}

/**
 * Tiles per game second of a projectile kind ('boomerangReturn': a boomerang's way back): the sim's value, else
 * style.js PROJ (`speed`; the boomerang's `back`), else 15 for a boomerang (the sim's outbound speed) / 12.
 * @param {string} kind
 * @returns {number}
 */
export function projSpeed(kind) {
  const v = simSpeeds ? Number(simSpeeds[kind]) : NaN;
  if (v > 0) return v;
  if (kind === 'boomerangReturn') return PROJ.boomerang?.back > 0 ? PROJ.boomerang.back : projSpeed('boomerang');
  const f = /** @type {Record<string, { speed: number }>} */ (PROJ)[kind]?.speed;
  return f > 0 ? f : kind === 'boomerang' ? 15 : 12;
}

/**
 * A unit's data record as the shot lookups read it (data/chess.json / enemies.json / tokens.json; a stand-in's / 自选 one).
 * @typedef {{ shot?: unknown, skillShots?: unknown, proj?: unknown, projModes?: unknown, [key: string]: unknown } | null | undefined} ShotDef
 */
/** @param {unknown} d @returns {ShotDef} */
const defOf = (d) => (d && typeof d === 'object' ? /** @type {ShotDef} */ (d) : null);
/**
 * A shot record (data `shot.base` / `skills[i]` / `modes[m]`, a summon's `skillShots[id]`, an enemy's `proj`): the fields read.
 * @typedef {{ key?: string, move?: string, speed?: number, combat?: unknown, from?: unknown, face?: number, ground?: unknown, [key: string]: unknown }} ShotRec
 */
/** @param {unknown} x @returns {ShotRec | undefined} */
const rec = (x) => (x && typeof x === 'object' ? /** @type {ShotRec} */ (x) : undefined);

/**
 * 2026-10-10: an enemy's normal-attack shot record — data/enemies.json `proj` ({ key, mount, move, speed, … },
 * the client's projectile prefab), `projModes[<mode>]` for a later mode (its name = the sim form, matched without case).
 * `null` = a ranged attack with no projectile (instant hit), undefined = not read (the old orb).
 * @param {unknown} d data/enemies.json record
 * @param {string|null} [form] the unit's current form (UnitInfo `form`)
 * @returns {ShotRec | null | undefined}
 */
export function enemyShot(d, form = null) {
  const def = defOf(d);
  if (!def) return undefined;
  const pm = def.projModes;
  if (form != null && pm && typeof pm === 'object') {
    const f = String(form).toLowerCase();
    const k = Object.keys(pm).find((x) => x.toLowerCase() === f);
    const m = k ? rec(/** @type {Record<string, unknown>} */ (pm)[k]) : undefined;
    if (m) return m;
  }
  return def.proj === null ? null : rec(def.proj);
}

/**
 * 2026-10-10: the speed of an enemy's shot (tiles per game second; a PARACURVE's over the horizontal distance)
 * the sim flies it at — enemyShot's `speed` — or null (none read, a link / instant one: the sim's PROJECTILE_SPEEDS.enemy).
 * @param {unknown} def data/enemies.json record
 * @param {string|null} [form]
 * @returns {number|null}
 */
export function enemyProjSpeed(def, form = null) {
  const p = enemyShot(def, form);
  const v = p && typeof p === 'object' ? Number(p.speed) : NaN;
  return v > 0 ? v : null;
}

/**
 * 2026-10-16: an operator's normal-attack shot record — data/chess.json `shot` (tools/build-data.mjs opShot: { base,
 * skills }) of the mode it attacks in: its running skill's (`skillOn`, skill `skillIndex`) when that skill has a mode of
 * its own, else the Default one — the sim's choice (server/sim/ai.js opShot). undefined = not read (the kind's speed).
 * A summon's: the record of the prefab mode its attack flies in (`shot.modes[mode]` — the sim's 'atk' 10th field, server/sim/ai.js
 * tokenShotMode: 打字机's Default[D], S3, S3[D]), else while its skill runs the projectile its skill's ability fires when the data
 * has one under its skill id (`skillShots[skillId]`, UnitInfo `skillId`: 打字机's S2 copy, server/sim/ai.js tokenSkillShot), else
 * its `shot.base`. `signal`: the ability the shot is of (the 'atk' event's 5th field) — its own record when the mode has one
 * (`signals`: 蕾缪安 S2's Aim).
 * @param {unknown} d data/chess.json record (or a stand-in's / 自选 one, a summon's)
 * @param {boolean} skillOn
 * @param {number} skillIndex
 * @param {string | null} [skillId] a summon's skill (UnitInfo `skillId`)
 * @param {string | null} [mode] a summon's prefab mode its attack flies in (the 'atk' event's 10th field)
 * @param {string | null} [signal]
 * @returns {any} any: render/fxgame.js skillShotOut reads its `speed` after an optional chain (`Number(s?.speed) > 0 ? s.speed`), which a ShotRec | undefined does not narrow — typed once that line is
 */
export function opShot(d, skillOn, skillIndex, skillId = null, mode = null, signal = null) {
  const def = defOf(d);
  const ms = typeof mode === 'string' && def?.shot && typeof def.shot === 'object' ? /** @type {{ modes?: unknown }} */ (def.shot).modes : null;
  const byMode = ms && typeof ms === 'object' ? rec(/** @type {Record<string, unknown>} */ (ms)[/** @type {string} */ (mode)]) : undefined;
  if (byMode) return byMode;
  const ss = def ? def.skillShots : null;
  const tok = skillOn && typeof skillId === 'string' && ss && typeof ss === 'object' ? rec(/** @type {Record<string, unknown>} */ (ss)[skillId]) : undefined;
  if (tok) return tok;
  const s = def ? /** @type {{ skills?: unknown, base?: unknown } | null | undefined} */ (def.shot) : null;
  if (!s || typeof s !== 'object') return undefined;
  const own = skillOn && Array.isArray(s.skills) ? rec(s.skills[skillIndex]) : undefined;
  const r = own ?? rec(s.base), sig = typeof signal === 'string' && r?.signals && typeof r.signals === 'object' ? r.signals : null;
  return (sig ? rec(/** @type {Record<string, unknown>} */ (sig)[/** @type {string} */ (signal)]) : undefined) ?? r;
}

/**
 * 2026-10-16: the speed (tiles per game second) the sim flies an operator's shot at (opShot `speed`), 0 when it does
 * not fly — no projectile, an AttachToTarget / NONE one, or a mode whose blocked attack has none (`combat`) aimed at
 * an enemy it holds (`blockedNear`: render/fx/projectiles.js shotSpeedOf) —, or null (not read, or a
 * movement the extract does not know — `move` OTHER: the kind's PROJECTILE_SPEEDS).
 * @param {unknown} def
 * @param {{ skillOn?: boolean, skillIndex?: number, skillId?: string | null, mode?: string | null, signal?: string | null, blockedNear?: boolean }} [o]
 * @returns {number|null}
 */
export function opProjSpeed(def, o = {}) {
  const p = opShot(def, !!o.skillOn, Number.isInteger(o.skillIndex) ? /** @type {number} */ (o.skillIndex) : 0, o.skillId ?? null, o.mode ?? null, o.signal ?? null);
  if (!p || p.move === 'OTHER') return null;
  if (p.combat && o.blockedNear) return 0;
  const v = Number(p.speed);
  return v > 0 ? v : 0;
}
