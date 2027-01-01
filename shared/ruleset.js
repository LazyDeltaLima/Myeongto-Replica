// shared/ruleset.js — 규칙 모드: which of this remake's conveniences and rule changes a room's matches turn on (feat,
// maintainer decisions 2026-10-15, 2026-10-18). The official 卫戍协议 has none of them; a room picks a preset:
//
//   classic (经典)  every option at its official value — the official mode as it was
//   casual  (休闲)  the conveniences on: the briefing's battlefield card, its 重新抽取 vote, the boss route preview, and
//                   a relaxed 限伤 on leaders (a hit over the limit lands as the limit instead of being cancelled)
//   custom  (自定义) the room's host picks every setting (CUSTOM_OFFICIAL lists them); never in the public matchmaking
//                   (QUEUE_PRESETS): only for 独立模拟 and the rooms made with a code
//   ascension (临界) a season with the switch `ascension` (shared/seasons.js: 盟约) has it in 休闲's
//                   place: classic options on 终极模拟 with a step, and the relaxed 限伤 (feat, maintainer decisions
//                   2026-12-21, 2026-12-23 — the step, the AI seats and the queue are the lobby's, server/lobby.js
//                   「临界」; seasonPresets)
//
// RULE_OPTIONS is the one table of the boolean options. Every option has its official value and its casual value; the
// classic preset is derived from the official values, so a new option keeps classic official by construction. 临界 has
// the official value too unless the option gives its own (`ascension`). A custom
// ruleset reads its options from its settings (optionsOfCustom: each option has one settings field).
//
// The ruleset travels as { preset, options } (room.state.ruleset, m.public.ruleset) — a custom one also as `custom`, its
// settings as sanitizeCustom returns them; options always holds every key. Who reads which option (`scope`):
//   ui     the client only (public/js/screens/briefing.js: battlefieldInfo)
//   match  the server's match flow (server/match/match/phases.js infoReroll, views.js bossRoutePreview)
//   sim    a battle spec flag (simRuleFlags → spec.flags, read by server/sim; set only when it differs from the official
//          value, so a classic battle's spec stays what it was)
// The match reads the custom settings through its GameData (server/match/gamedata.js: the round plan, the bans, the
// prep, the 目标生命值 rules, the layer cap, the enemy and leader stats, the shop pool sizes) and its battles through simRuleFlags (限伤, the
// layer cap). docs/rules/ui.md 「규칙 모드」 has the rules and their evidence.

import { N_ } from './i18n.js';
import { BOSS_HIT_LIMIT, LARGE_SEATS, isAscensionStep } from './constants.js';
import { seasonFeature, seasonOpen } from './seasons.js';
import { isObj, finite, numOr } from './values.js';

/**
 * `note` = one line for players who do not know the rule (the switch's tooltip; `{n}` = the option's `noteN`).
 * @typedef {{ official: boolean, casual: boolean, ascension?: boolean, scope: 'ui'|'match'|'sim', label: string, flag?: string, note?: string, noteN?: number }} RuleOption
 * @type {Readonly<Record<string, Readonly<RuleOption>>>}
 */
export const RULE_OPTIONS = Object.freeze({
  // the briefing's battlefield card (name, pool and preview picture); the official stage-info view has none
  // (client AutoChessStageInfoGroupViewModel.Input: no stage field) — classic shows the 「未知战场」 card instead
  battlefieldInfo: Object.freeze({ official: false, casual: true, scope: 'ui', label: N_('战场信息') }),
  // the briefing's 重新抽取 vote (server/match/match/phases.js voteReroll); the official briefing has no such button
  infoReroll: Object.freeze({ official: false, casual: true, scope: 'match', label: N_('重新抽取') }),
  // the walking leader's route in the boss rounds' prep (server/match/bossPath.js); not in the official game
  bossRoutePreview: Object.freeze({ official: false, casual: true, scope: 'match', label: N_('移动型领袖路线预览') }),
  // 限伤: a hit of ≥ BOSS_HIT_LIMIT on a leader in a boss battle is cancelled (server/sim/damage.js leaderHitLimit); this
  // option lands it as BOSS_HIT_LIMIT instead, which the official game never does. 临界 has it (maintainer decision
  // 2026-12-23): its relics multiply single hits by amounts a player cannot foresee, and a reward that cancels the hit
  // it made bigger is no reward
  bossHitClamp: Object.freeze({ official: false, casual: true, ascension: true, scope: 'sim', label: N_('领袖限伤放宽'), flag: 'bossHitClamp',
    note: N_('对敌方领袖单次造成 {n} 以上的伤害在官方规则下整个无效，放宽后按 {n} 计算'), noteN: BOSS_HIT_LIMIT }),
});

/** The presets of the 规则 switch, in menu order (a season without 临界: seasonPresets). */
export const RULE_PRESETS = Object.freeze(['classic', 'casual', 'custom']);

/** The presets of the public matchmaking (server/matchmaking.js): custom never queues (maintainer decision 2026-10-18). */
export const QUEUE_PRESETS = Object.freeze(['classic', 'casual']);

/** The 临界 preset (header). */
export const ASCENSION_PRESET = 'ascension';

/**
 * The 规则 switch and the queues of a season with 临界 (maintainer decisions 2026-12-21: 临界 takes 休闲's place, the
 * other seasons keep theirs; 临界 queues too).
 */
const ASCENSION_RULE_PRESETS = Object.freeze(['classic', ASCENSION_PRESET, 'custom']);
const ASCENSION_QUEUE_PRESETS = Object.freeze(['classic', ASCENSION_PRESET]);

/** Every preset of any season: what the wire and the stats records take. */
const ALL_PRESETS = Object.freeze(['classic', 'casual', ASCENSION_PRESET, 'custom']);
const ALL_QUEUE_PRESETS = Object.freeze(['classic', 'casual', ASCENSION_PRESET]);

/** A room's preset before anyone picks one, and the ruleset of a match given none (tests, tools, the golden corpus). */
export const DEFAULT_PRESET = 'classic';

/** The presets' names (player-facing, through t()); 临界 is a working name. */
export const PRESET_LABELS = Object.freeze({ classic: N_('经典'), casual: N_('休闲'), [ASCENSION_PRESET]: N_('临界'), custom: N_('自定义') });

/** A preset of some season (the wire's check: the lobby maps it to the room's season, seasonPreset). @param {unknown} v */
export const isRulePreset = (v) => typeof v === 'string' && ALL_PRESETS.includes(v);

/** A queue preset of some season (room.queue; the matchmaker maps it, seasonPreset). @param {unknown} v */
export const isQueuePreset = (v) => typeof v === 'string' && ALL_QUEUE_PRESETS.includes(v);

/**
 * Whether a season runs 临界 on a server (or its page) whose offered hidden switches are `open`
 * (shared/seasons.js seasonOpen, offeredFeatures).
 * @param {unknown} season @param {ReadonlySet<string> | readonly string[] | null | undefined} open
 */
export const hasAscension = (season, open) => seasonOpen(season, 'ascension', open);

/** The 规则 switch of a season (header). @param {unknown} season @param {ReadonlySet<string> | readonly string[] | null | undefined} open */
export const seasonPresets = (season, open) => (hasAscension(season, open) ? ASCENSION_RULE_PRESETS : RULE_PRESETS);

/** The matchmaking presets of a season. @param {unknown} season @param {ReadonlySet<string> | readonly string[] | null | undefined} open */
export const seasonQueuePresets = (season, open) => (hasAscension(season, open) ? ASCENSION_QUEUE_PRESETS : QUEUE_PRESETS);

/**
 * The preset a room or a queue of `season` plays for the one asked: that one when the season has it, else classic — a
 * remembered or handed-over 休闲 in a season with 临界, a 临界 where it is not open (maintainer decisions 2026-12-21).
 * @param {unknown} preset @param {unknown} season @param {ReadonlySet<string> | readonly string[] | null | undefined} open
 * @returns {string}
 */
export function seasonPreset(preset, season, open) {
  const p = typeof preset === 'string' ? preset : DEFAULT_PRESET;
  return seasonPresets(season, open).includes(p) ? p : DEFAULT_PRESET;
}

// ---- custom settings ---------------------------------------------------------------------------------------------

/**
 * The settings' format version (the stored presets and the share codes carry it; sanitizeCustom reads older ones). 2:
 * the enemies' round effects (`enemies.base` / `enemies.rounds`) in place of the stat percents and steps. 3: the
 * operators set one by one (`ops.pick`).
 */
export const CUSTOM_VERSION = 3;

/**
 * The largest custom settings object the wire takes (JSON length; protocol.js isCustomWire): every round set and every
 * operator of a season set one by one too.
 */
export const CUSTOM_MAX_JSON = 16384;

/**
 * The ranges of the numeric settings (maintainer decisions 2026-10-18). The bond ban counts keep the official range of
 * the season (customBanLimits: 盟约 0–3 core, 0–4 add-on; 规程 0–5 each); these two are the widest any season has, what
 * the wire takes.
 */
export const CUSTOM_LIMITS = Object.freeze({
  pct: Object.freeze([10, 1000]),
  banCore: Object.freeze([0, 5]),
  banAddon: Object.freeze([0, 5]),
  rounds: Object.freeze([6, 20]),
  prepSec: Object.freeze([30, 600]),
  hitLimit: Object.freeze([100000, 5000000]),
  /** 特训敌人 types per match: the 15 round slots hold five types of three (factions.json maxLevelCnt / types[].count) */
  types: Object.freeze([0, 5]),
  /** the round numbers enemies.rounds may set: the most rounds and the 隐秘核心 after them */
  round: Object.freeze([1, 21]),
  /** a 机变 family's weight in a 随机 round (enemies.rounds[r].w), the integers of choices.json schedule's weights */
  weight: Object.freeze([0, 100]),
  /** list / map sizes: far above the data's 23 bonds, 10 leaders and 11 stages */
  ids: 48,
  /** the operators set one by one (ops.pick): far above a season's 112 shop and 50 自选 operators */
  ops: 256,
});

/**
 * The base orders of the enemies' round effects (enemies.base, maintainer decision 2026-12-04): a difficulty's official
 * order (config.json modes[m].enemyEffects of the room's type, co-op or solo: customBaseMode) or none at all.
 */
const CUSTOM_ENEMY_BASES = Object.freeze(['FUNNY', 'NORMAL', 'HARD', 'ABYSS', 'none']);
/** The 机变 families a round may be set to (choices.json schedule families: 赏金通缉 / 物资补给 / 机密商店 / 战术决策). */
export const CUSTOM_SP_FAMILIES = Object.freeze(['bounty', 'supply', 'shop', 'tactic']);
/**
 * A round's 机变 setting (enemies.rounds[r].sp, maintainer decision 2026-12-07): none, 随机 (the families by weight),
 * or one family.
 */
const CUSTOM_SP_KINDS = Object.freeze(['', 'random', ...CUSTOM_SP_FAMILIES]);
/** A 随机 round's weights need this many families above 0 (maintainer decision 2026-12-07: one left is a fixed family). */
export const CUSTOM_SP_MIN_FAMILIES = 2;
/** What a hit of the limit or more on a leader does: cancelled (official), lands as the limit, no limit. */
const CUSTOM_HIT_MODES = Object.freeze(['void', 'clamp', 'none']);
/** The prep length (co-op only): official, ×1.5, ×2, or a fixed number of seconds (`prepSec`). */
const CUSTOM_PREP_MODES = Object.freeze(['official', 'x1.5', 'x2', 'fixed']);
/** A bond's setting: random (absent: left to the draw), always banned (official absence), never drawn. */
const CUSTOM_BOND_PICKS = Object.freeze(['ban', 'allow']);
/**
 * An operator's setting (ops.pick, maintainer decision 2026-12-18): as the bonds leave it (absent: out of the shop and
 * of the 自选 stock once every bond of it is absent — shared/seasons.js operatorOff), out every match, or in every match
 * whatever its bonds.
 */
const CUSTOM_OP_PICKS = Object.freeze(['ban', 'allow']);
/**
 * A 特训敌人 type's setting: random (absent: left to the draw), never drawn, always drawn; 'allow' joins another
 * season's type to the draw (shared/seasonBorrow.js — absent, such a type stays out).
 */
const CUSTOM_TYPE_PICKS = Object.freeze(['ban', 'force', 'allow']);
/** The official number of 特训敌人 types a match draws (factions.json specialEnemyNum, both seasons). */
export const OFFICIAL_TYPE_COUNT = 3;

/**
 * Every custom setting at its official value. `null` = the difficulty's own value (the bond ban counts, the round count).
 *   bonds    banCore / banAddon: bonds drawn absent each match · noLayerCap: no 999-layer cap · pick: { bondId: 'ban'|'allow' }
 *   ops      pick: { charId: 'ban'|'allow' } — a shop operator (customOperators) or a 自选 pick out of the shop / 自选 stock
 *            every match, or in it whatever bonds are absent (CUSTOM_OP_PICKS; the 自选 lineup still takes a banned one)
 *   enemies  the round effects of every enemy, the leaders too (maintainer decisions 2026-12-04, 2026-12-07): base — the
 *            order the rounds take their ENEMY effect from (CUSTOM_ENEMY_BASES, null = the room's difficulty's own) ·
 *            rounds: { [round]: { fx?, sp?, w? } } the rounds set by hand, only the fields set (absent = the base's):
 *            fx an ENEMY effect id ('' = none: customEnemyRows), sp the 机变 kind (CUSTOM_SP_KINDS), w the 随机 weights
 *            { bounty, supply, shop, tactic } (only beside sp 'random' or none; withCustomRound leaves out a default)
 *   leaders  the leaders of 最终攻势 / 隐秘核心 and their summons: percent of hp (the shared pool) / atk / def / res
 *   types    the 特训敌人 types of the match (factions.json types with involveRandom): count — how many are drawn (null =
 *            the official 3) · pick: { type: 'ban'|'force'|'allow' } — never / always drawn, another season's
 *            type joining the draw (customEnemyTypes, shared/seasonBorrow.js)
 *   bosses   ban: leader ids never drawn (one of each group stays) · hitMode / hitLimit: 限伤 · extra: other seasons'
 *            leaders joining the draw of their group (shared/seasonBorrow.js)
 *   stages   info: the briefing's battlefield card · reroll: its 重新抽取 vote · firstHalf: the 上半 stages of
 *            CUSTOM_FIRST_HALF_STAGES join the pool · ban: stage ids never drawn (one stays) · extra: other
 *            seasons' stages joining the pool (shared/seasonBorrow.js)
 *   flow     rounds · prep / prepSec · lpCapOff: no 10-per-round cap · lpShared: one 目标生命值 for the
 *            alliance in every round · routePreview: the walking leader's route · bandDup: teammates may pick the
 *            same strategy (the official draft marks a teammate's pick 队友已选 and refuses it; co-op only — GameData.bandDup)
 *   pool     chess / items: percent of the shared chess pool's copies and of the shop equipment stock (customPoolCount)
 */
/** @type {CustomSettings} */
export const CUSTOM_OFFICIAL = deepFreeze({
  v: CUSTOM_VERSION,
  bonds: { banCore: null, banAddon: null, noLayerCap: false, pick: {} },
  ops: { pick: {} },
  enemies: { base: null, rounds: {} },
  leaders: { hp: 100, atk: 100, def: 100, res: 100 },
  types: { count: null, pick: {} },
  bosses: { ban: [], hitMode: 'void', hitLimit: BOSS_HIT_LIMIT, extra: [] },
  stages: { info: false, reroll: false, firstHalf: false, ban: [], extra: [] },
  flow: { rounds: null, prep: 'official', prepSec: 90, lpCapOff: false, lpShared: false, routePreview: false, bandDup: false },
  pool: { chess: 100, items: 100 },
});

/**
 * Custom settings, every field present (sanitizeCustom; the fields above).
 * @typedef {{
 *   v: number,
 *   bonds: { banCore: number|null, banAddon: number|null, noLayerCap: boolean, pick: Record<string, string> },
 *   ops: { pick: Record<string, string> },
 *   enemies: { base: string|null, rounds: Record<string, CustomRound> },
 *   leaders: { hp: number, atk: number, def: number, res: number },
 *   types: { count: number|null, pick: Record<string, string> },
 *   bosses: { ban: string[], hitMode: string, hitLimit: number, extra: string[] },
 *   stages: { info: boolean, reroll: boolean, firstHalf: boolean, ban: string[], extra: string[] },
 *   flow: { rounds: number|null, prep: string, prepSec: number, lpCapOff: boolean, lpShared: boolean, routePreview: boolean, bandDup: boolean },
 *   pool: { chess: number, items: number },
 * }} CustomSettings
 */
/** One round set by hand (CUSTOM_OFFICIAL `enemies.rounds`). @typedef {{ fx?: string, sp?: string, w?: Record<string, number> }} CustomRound */

/** The settings field of each boolean option (the custom ruleset's options are read from them). */
/** @type {Readonly<Record<string, (c: CustomSettings) => boolean>>} */
const OPTION_FIELDS = Object.freeze({
  battlefieldInfo: (c) => c.stages.info,
  infoReroll: (c) => c.stages.reroll,
  bossRoutePreview: (c) => c.flow.routePreview,
  bossHitClamp: (c) => c.bosses.hitMode === 'clamp',
});

/** The custom settings of the casual preset: the official ones with the casual conveniences (the dialog's 休闲 reset). */
export const CUSTOM_CASUAL = deepFreeze({
  ...CUSTOM_OFFICIAL,
  bosses: { ...CUSTOM_OFFICIAL.bosses, hitMode: 'clamp' },
  stages: { ...CUSTOM_OFFICIAL.stages, info: true, reroll: true },
  flow: { ...CUSTOM_OFFICIAL.flow, routePreview: true },
});

/** @template T @param {T} o @returns {T} */
function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    for (const v of Object.values(o)) deepFreeze(v);
    Object.freeze(o);
  }
  return o;
}

const isIdStr = (/** @type {unknown} */ v) => typeof v === 'string' && v.length > 0 && v.length <= 64 && /^[A-Za-z0-9_\-.]+$/.test(v);
/** @template {number | null} D @param {unknown} v @param {readonly number[]} range @param {D} dflt @returns {number | D} */
const intIn = (v, range, dflt) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(range[1], Math.max(range[0], Math.round(v))) : dflt);
/** @param {unknown} v @param {readonly number[]} range */
const intOrNull = (v, range) => (typeof v !== 'number' || !Number.isFinite(v) ? null : intIn(v, range, null));
/** @template T @param {unknown} v @param {readonly T[]} list @param {T} dflt @returns {T} */
const oneOf = (v, list, dflt) => (/** @type {readonly unknown[]} */ (list).includes(v) ? /** @type {T} */ (v) : dflt);
/** @template T @param {unknown} v @param {T} dflt */
const bool = (v, dflt) => (typeof v === 'boolean' ? v : dflt);
const idList = (/** @type {unknown} */ v) => (Array.isArray(v) ? [...new Set(v.filter(isIdStr))].sort().slice(0, CUSTOM_LIMITS.ids) : []);

/**
 * Custom settings as a match may use them: every field present, each number rounded into its range, unknown values at
 * their official default, unknown keys dropped, the id lists deduplicated and sorted (so equal settings serialize the
 * same: sameRuleset). Ids are only checked for their form here — the match keeps those its data knows. Never throws.
 * @param {unknown} raw
 * @returns {Readonly<typeof CUSTOM_OFFICIAL>} a new frozen object
 */
export function sanitizeCustom(raw) {
  /** @type {Record<string, unknown>} */
  const r = isObj(raw) ? raw : {};
  /** @param {string} k @returns {Record<string, unknown>} */
  const sec = (k) => { const v = r[k]; return isObj(v) ? v : {}; };
  const O = CUSTOM_OFFICIAL;
  const b = sec('bonds'), o = sec('ops'), e = sec('enemies'), l = sec('leaders'), ty = sec('types'), bo = sec('bosses'), s = sec('stages'), f = sec('flow'), p = sec('pool');
  const pct = (/** @type {unknown} */ v, /** @type {number} */ d) => intIn(v, CUSTOM_LIMITS.pct, d);
  /** @param {unknown} m @param {readonly string[]} list @param {number} [max] */
  const picks = (m, list, max = CUSTOM_LIMITS.ids) => {
    /** @type {Record<string, string>} */
    const out = {};
    if (isObj(m)) for (const k of Object.keys(m).filter(isIdStr).sort().slice(0, max)) { const v = m[k]; if (typeof v === 'string' && list.includes(v)) out[k] = v; }
    return out;
  };
  const pick = picks(b.pick, CUSTOM_BOND_PICKS);
  // settings saved before the round effects (their percents, steps and `curve`) read as the official order
  // (maintainer decision 2026-12-04): those fields are dropped like any unknown one
  return deepFreeze({
    v: CUSTOM_VERSION,
    bonds: {
      banCore: intOrNull(b.banCore, CUSTOM_LIMITS.banCore),
      banAddon: intOrNull(b.banAddon, CUSTOM_LIMITS.banAddon),
      noLayerCap: bool(b.noLayerCap, O.bonds.noLayerCap),
      pick,
    },
    ops: { pick: picks(o.pick, CUSTOM_OP_PICKS, CUSTOM_LIMITS.ops) },
    enemies: { base: oneOf(e.base, CUSTOM_ENEMY_BASES, null), rounds: customRounds(e.rounds) },
    leaders: { hp: pct(l.hp, 100), atk: pct(l.atk, 100), def: pct(l.def, 100), res: pct(l.res, 100) },
    types: { count: intOrNull(ty.count, CUSTOM_LIMITS.types), pick: picks(ty.pick, CUSTOM_TYPE_PICKS) },
    bosses: {
      ban: idList(bo.ban),
      hitMode: oneOf(bo.hitMode, CUSTOM_HIT_MODES, O.bosses.hitMode),
      hitLimit: intIn(bo.hitLimit, CUSTOM_LIMITS.hitLimit, O.bosses.hitLimit),
      extra: idList(bo.extra),
    },
    stages: {
      info: bool(s.info, O.stages.info), reroll: bool(s.reroll, O.stages.reroll), firstHalf: bool(s.firstHalf, O.stages.firstHalf),
      ban: idList(s.ban), extra: idList(s.extra),
    },
    flow: {
      rounds: intOrNull(f.rounds, CUSTOM_LIMITS.rounds),
      prep: oneOf(f.prep, CUSTOM_PREP_MODES, O.flow.prep),
      prepSec: intIn(f.prepSec, CUSTOM_LIMITS.prepSec, O.flow.prepSec),
      lpCapOff: bool(f.lpCapOff, O.flow.lpCapOff),
      lpShared: bool(f.lpShared, O.flow.lpShared),
      routePreview: bool(f.routePreview, O.flow.routePreview),
      bandDup: bool(f.bandDup, O.flow.bandDup),
    },
    pool: { chess: pct(p.chess, 100), items: pct(p.items, 100) },
  });
}

/**
 * The weights of a 随机 round in CUSTOM_SP_FAMILIES order (each an integer in CUSTOM_LIMITS.weight, a missing one 0), or
 * null when fewer than CUSTOM_SP_MIN_FAMILIES are above 0 (the default weights then: maintainer decision 2026-12-07).
 * @param {unknown} v @returns {Record<string, number> | null}
 */
function spWeights(v) {
  if (!isObj(v)) return null;
  const w = Object.fromEntries(CUSTOM_SP_FAMILIES.map((f) => [f, intIn(v[f], CUSTOM_LIMITS.weight, 0)]));
  return Object.values(w).filter((n) => n > 0).length >= CUSTOM_SP_MIN_FAMILIES ? w : null;
}

/**
 * The rounds set by hand (enemies.rounds) as sanitizeCustom keeps them: round keys in CUSTOM_LIMITS.round, ascending;
 * `fx` an id of the right form or '' (the match keeps the ENEMY effects its season has), `sp` a CUSTOM_SP_KINDS value,
 * `w` beside an absent or 'random' `sp` only (spWeights); a round with no field left is dropped.
 * @param {unknown} m @returns {Record<string, CustomRound>}
 */
function customRounds(m) {
  /** @type {Record<string, CustomRound>} */
  const out = {};
  if (!isObj(m)) return out;
  const [lo, hi] = CUSTOM_LIMITS.round;
  const keys = Object.keys(m).filter((k) => /^[1-9]\d*$/.test(k) && Number(k) >= lo && Number(k) <= hi).sort((a, b) => Number(a) - Number(b));
  for (const k of keys) {
    const v = m[k];
    if (!isObj(v)) continue;
    /** @type {CustomRound} */
    const o = {};
    if (v.fx === '' || isIdStr(v.fx)) o.fx = /** @type {string} */ (v.fx);
    if (typeof v.sp === 'string' && CUSTOM_SP_KINDS.includes(v.sp)) o.sp = v.sp;
    const w = o.sp === undefined || o.sp === 'random' ? spWeights(v.w) : null;
    if (w) o.w = w;
    if (Object.keys(o).length) out[k] = o;
  }
  return out;
}

/**
 * Round `r` of the rounds set by hand (enemies.rounds) with `patch` applied: a field given `undefined`, or a value equal
 * to the default `dflt` gives for it (the base order's effect, the official 机变 kind, the default weights), is left out
 * — a default is never stored, so the round follows the official data when it changes (maintainer decision
 * 2026-12-07) —, `w` too when `sp` is a fixed family or none, and the round when nothing is left. The dialog's one way
 * to edit a round.
 * @param {unknown} rounds @param {number} r @param {CustomRound} patch @param {CustomRound} [dflt]
 * @returns {Record<string, CustomRound>}
 */
export function withCustomRound(rounds, r, patch, dflt = {}) {
  const all = customRounds(rounds);
  const key = String(r);
  /** @type {Record<string, unknown>} */
  const cur = { ...(all[key] || {}), ...patch };
  const same = (/** @type {string} */ k) => cur[k] === undefined || (/** @type {Record<string, unknown>} */ (dflt)[k] !== undefined
    && JSON.stringify(k === 'w' ? spWeights(cur[k]) : cur[k]) === JSON.stringify(k === 'w' ? spWeights(/** @type {Record<string, unknown>} */ (dflt)[k]) : /** @type {Record<string, unknown>} */ (dflt)[k]));
  for (const k of ['fx', 'sp', 'w']) if (same(k)) delete cur[k];
  delete all[key];
  return customRounds({ ...all, [key]: cur });
}

/**
 * The entries of `list` a custom ban list leaves (stages, the leaders of one group), or `list` itself when the bans would
 * leave none (the settings dialog keeps one; a hand-made code may not). Filtering a weighted list keeps its one draw.
 * @template T @param {T[]} list @param {(x: T) => string} idOf @param {readonly string[] | null | undefined} ban
 * @returns {T[]}
 */
export function keepUnbanned(list, idOf, ban) {
  if (!ban || !ban.length) return list;
  const kept = list.filter((x) => !ban.includes(idOf(x)));
  return kept.length ? kept : list;
}

/**
 * The 规程 band-skill effects that act on the player's own 目标生命值 against the other players' (server/sim/content/bands/
 * meta.js: 信仰搅拌机 献身护卫 `skill_drop_hp_to_low_gain_coin` — refused while the alliance shares one 目标生命值).
 */
export const OWN_LP_BAND_SKILLS = Object.freeze(['skill_drop_hp_to_low_gain_coin']);

/**
 * Whether the custom 「所有回合共享目标生命值」 (flow.lpShared, never solo) leaves a strategy out of the draft: one whose
 * band skill (bands.json `skills[].buffs[].key`) is an OWN_LP_BAND_SKILLS effect would do nothing the whole match — the
 * pool is merged right after the draft (maintainer decision 2026-11-21). The server's GameData.bandAllowed and the
 * client's allowedBands both ask this.
 * @param {{ skills?: unknown } | null | undefined} band a bands.json record
 * @param {boolean} lpShared the match shares one 目标生命值 in every round
 */
export function lpSharedBandOff(band, lpShared) {
  if (!lpShared || !band || !Array.isArray(band.skills)) return false;
  return band.skills.some((/** @type {{ buffs?: Array<{ key?: string } | null> } | null} */ s) => Array.isArray(s?.buffs) && s.buffs.some((b) => OWN_LP_BAND_SKILLS.includes(/** @type {string} */ (b?.key))));
}

/**
 * The 特训敌人 types a custom match draws from the season's `random` ones (factions.json types with involveRandom, sorted)
 * and the `borrowed` ones (other seasons' types its settings pick 'allow' / 'force': shared/seasonBorrow.js, sorted):
 * every 'force' type, then the rest of the count from the types left to the draw, shuffled with `shuffle` (the match's
 * setup rng) — no 'ban' type. The count is the setting's (null: `n`, the official 3), raised to the forced types, at
 * most CUSTOM_LIMITS.types[1] (the 15 round slots); fewer types than the count leave more rounds to 特训敌人·特异 (the
 * schedule fills them: server/match/waves.js makeTypeSchedule). Returns null while the settings change nothing, so the
 * official draw — and its rng stream — stays as it was.
 * @param {readonly string[]} random @param {number} n @param {{ types?: { count?: unknown, pick?: unknown } } | null | undefined} custom
 * @param {(list: string[]) => void} shuffle
 * @param {readonly string[]} [borrowed]
 * @returns {string[] | null}
 */
export function customEnemyTypes(random, n, custom, shuffle, borrowed = []) {
  const ty = custom?.types;
  /** @type {Record<string, unknown>} */
  const pick = ty && isObj(ty.pick) ? ty.pick : {};
  const set = (/** @type {string} */ k) => pick[k] === 'ban' || pick[k] === 'force';
  if (!ty || (ty.count == null && !random.some(set) && !borrowed.length)) return null;
  const all = [...random, ...borrowed.filter((k) => !random.includes(k))];
  const forced = all.filter((k) => pick[k] === 'force');
  const want = Math.min(CUSTOM_LIMITS.types[1], Math.max(forced.length, Number.isInteger(ty.count) ? /** @type {number} */ (ty.count) : n));
  const rest = all.filter((k) => !set(k));
  shuffle(rest);
  return [...forced, ...rest].slice(0, want);
}

/**
 * The 上半 (act1) stages a custom ruleset may add to the pool (stages.firstHalf): those whose mechanics the sim has —
 * 战场#06 沙尘暴/土石结构 (server/sim/content/devices.js). 战场#05 涨潮/特制水上平台 and #07 树丛 wait for theirs (maintainer
 * decision 2026-10-18).
 */
export const CUSTOM_FIRST_HALF_STAGES = Object.freeze(['act1autochess_m06']);
/**
 * The weight of an added 上半 stage: the official act1autochess table weighs 战场#06 as 战场#01–#04 (60 each), so it
 * takes 战场#01's weight in this season's pool [ASSUMED: the two seasons were never drawn together].
 */
export const CUSTOM_FIRST_HALF_WEIGHT_OF = 'act1autochess_m01';

/**
 * The stage ids a match draws from: the mode's pool, then the 上半 stages when custom settings add them and the season
 * has them, then the other seasons' stages they add (stages.extra: shared/seasonBorrow.js) — before the bans:
 * keepUnbanned. `ownStage(id)` says whether the season's own data has a stage (a borrowed record is not its own): an
 * own stage joins only through the mode's pool or the 上半 switch, so settings made in another season (stages.extra
 * naming this season's stage, a share code) never add a stage the difficulty's pool lacks. Required: without it the
 * function throws, so no caller can draw from a pool the server does not.
 * @param {readonly string[] | null | undefined} stageIds @param {{ stages?: { firstHalf?: unknown, extra?: unknown } } | null | undefined} custom
 * @param {(id: string) => boolean} ownStage
 * @returns {string[]}
 */
export function customStagePool(stageIds, custom, ownStage) {
  if (typeof ownStage !== 'function') throw new TypeError('customStagePool: ownStage(id) is required');
  const ids = Array.isArray(stageIds) ? [...stageIds] : [];
  if (custom?.stages?.firstHalf) for (const id of CUSTOM_FIRST_HALF_STAGES) if (!ids.includes(id) && ownStage(id)) ids.push(id);
  const extra = custom?.stages?.extra;
  for (const id of Array.isArray(extra) ? extra : []) if (typeof id === 'string' && !ids.includes(id) && !ownStage(id)) ids.push(id);
  return ids;
}

/**
 * The bond ban count ranges of a season (maintainer decision 2026-10-18 「the official range」): 0 to the most any
 * difficulty of its config.json bans draws, within CUSTOM_LIMITS — 盟约 3 core / 4 add-on, 规程 5 / 5. The settings
 * dialog's steppers and the match (GameData.bans) keep to them.
 * @param {{ bans?: unknown } | null | undefined} config data/config.json of the season
 * @returns {{ core: [number, number], addon: [number, number] }}
 */
export function customBanLimits(config) {
  const bans = config?.bans;
  const rows = isObj(bans) ? Object.values(bans).filter(isObj) : [];
  /** @param {string} k @param {readonly number[]} lim */
  const most = (k, lim) => {
    const v = Math.max(0, ...rows.map((b) => { const x = b[k]; return typeof x === 'number' && Number.isInteger(x) ? x : 0; }));
    return /** @type {[number, number]} */ ([lim[0], Math.min(lim[1], v || lim[1])]);
  };
  return { core: most('core', CUSTOM_LIMITS.banCore), addon: most('addon', CUSTOM_LIMITS.banAddon) };
}

/** The boolean options of custom settings. @param {Readonly<typeof CUSTOM_OFFICIAL>} c */
export function optionsOfCustom(c) {
  return Object.freeze(Object.fromEntries(Object.keys(RULE_OPTIONS).map((k) => [k, !!OPTION_FIELDS[k](c)])));
}

/**
 * The official bond ban counts { core, addon } of a difficulty (config.json bans[difficulty]; an 8-seat room's:
 * config.eightPlayer.bans[difficulty] when the config has it — shared/constants.js LARGE_SEATS; it has none, so the same
 * table), null when the config has none. The custom
 * dialog's 「官方值」, its differences (customDiffs `base.bans`) and the summaries compare with it.
 * @param {{ bans?: Record<string, BanCounts>, eightPlayer?: { bans?: Record<string, BanCounts> } } | null | undefined} config
 *   data/config.json
 * @param {string} difficulty @param {number} [size] the room size (4 | 8)
 * @returns {BanCounts | null}
 */
export function officialBans(config, difficulty, size) {
  const big = size === LARGE_SEATS ? config?.eightPlayer?.bans?.[difficulty] : null;
  return big || config?.bans?.[difficulty] || null;
}

/** @typedef {{ core?: number, addon?: number }} BanCounts a difficulty's bond ban counts (config.json bans[difficulty]) */

/**
 * The settings that differ from the official ones, as dotted paths grouped by the dialog's tab (`bonds.banCore`,
 * `bonds.pick.yanShip`, `ops.pick.char_1035_wisdel`, `bosses.ban.boss_5`, `enemies.rounds.6.sp` …: one per bond, operator,
 * leader, stage and round field set).
 * `base` gives the difficulty's own values of the `null` fields (bans { core, addon }, rounds, the difficulty the
 * enemies' base order names): an explicit value equal to them is no difference.
 * @param {unknown} raw
 * @param {{ bans?: { core?: number, addon?: number } | null, rounds?: number | null, difficulty?: string | null }} [base]
 * @returns {string[]}
 */
export function customDiffs(raw, base = {}) {
  const c = sanitizeCustom(raw);
  const O = CUSTOM_OFFICIAL;
  const out = [];
  const same = (/** @type {unknown} */ v, /** @type {unknown} */ dflt) => v === null || (dflt != null && v === dflt);
  if (!same(c.bonds.banCore, base.bans?.core)) out.push('bonds.banCore');
  if (!same(c.bonds.banAddon, base.bans?.addon)) out.push('bonds.banAddon');
  if (c.bonds.noLayerCap !== O.bonds.noLayerCap) out.push('bonds.noLayerCap');
  for (const k of Object.keys(c.bonds.pick)) out.push(`bonds.pick.${k}`);
  for (const k of Object.keys(c.ops.pick)) out.push(`ops.pick.${k}`);
  if (c.enemies.base !== null && c.enemies.base !== base.difficulty) out.push('enemies.base');
  for (const [r, o] of Object.entries(c.enemies.rounds)) for (const k of Object.keys(o)) out.push(`enemies.rounds.${r}.${k}`);
  for (const [k, v] of Object.entries(c.leaders)) if (v !== /** @type {Record<string, unknown>} */ (O.leaders)[k]) out.push(`leaders.${k}`);
  if (!same(c.types.count, OFFICIAL_TYPE_COUNT)) out.push('types.count');
  for (const k of Object.keys(c.types.pick)) out.push(`types.pick.${k}`);
  for (const id of c.bosses.ban) out.push(`bosses.ban.${id}`);
  if (c.bosses.hitMode !== O.bosses.hitMode) out.push('bosses.hitMode');
  if (c.bosses.hitMode !== 'none' && c.bosses.hitLimit !== O.bosses.hitLimit) out.push('bosses.hitLimit');
  for (const id of c.bosses.extra) out.push(`bosses.extra.${id}`);
  if (c.stages.info !== O.stages.info) out.push('stages.info');
  if (c.stages.reroll !== O.stages.reroll) out.push('stages.reroll');
  if (c.stages.firstHalf !== O.stages.firstHalf) out.push('stages.firstHalf');
  for (const id of c.stages.ban) out.push(`stages.ban.${id}`);
  for (const id of c.stages.extra) out.push(`stages.extra.${id}`);
  if (!same(c.flow.rounds, base.rounds)) out.push('flow.rounds');
  if (c.flow.prep !== O.flow.prep) out.push('flow.prep');
  for (const k of /** @type {const} */ (['lpCapOff', 'lpShared', 'routePreview', 'bandDup'])) if (c.flow[k] !== O.flow[k]) out.push(`flow.${k}`);
  for (const k of /** @type {const} */ (['chess', 'items'])) if (c.pool[k] !== O.pool[k]) out.push(`pool.${k}`);
  return out;
}

/**
 * Whether a data/chess.json record is a shop operator: a visible base (normal) chess with a whole tier — not an elite
 * form, a 自选 slot or a hidden twin (server/match/gamedata.js visibleChess; the custom rules' 干员 tab).
 * @param {unknown} c @returns {c is Record<string, unknown>}
 */
export const isShopChess = (c) => isObj(c) && !!c.visible && !c.isGolden && !c.isDiy && !c.isHidden && Number.isInteger(c.tier);

/**
 * The operators a custom ruleset sets one by one (ops.pick) in a season's data: its shop operators (isShopChess) by tier
 * and shopSortId, then its 自选 picks (data/backups.json diy.operators: the picks this server offers) in table order,
 * each charId once. `tier` is null for a 自选 pick. `avatar`: the record's own avatar art (chess.json assets.avatar), for an
 * operator whose art is filed under another id than its charId (阿米娅 char_002_amiya draws char_1037_amiya3); null
 * for a 自选 pick, whose art is its charId's.
 * @param {unknown} chess data/chess.json @param {unknown} backups data/backups.json
 * @returns {{ charId: string, tier: number | null, name: string, bonds: string[], avatar: string | null }[]}
 */
export function customOperators(chess, backups) {
  const seen = new Set();
  /** @type {{ charId: string, tier: number | null, name: string, bonds: string[], avatar: string | null }[]} */
  const out = [];
  /** @param {unknown} id @param {number | null} tier @param {Record<string, unknown>} r */
  const add = (id, tier, r) => {
    if (typeof id !== 'string' || !id || seen.has(id)) return;
    seen.add(id);
    const avatar = isObj(r.assets) && typeof r.assets.avatar === 'string' && r.assets.avatar ? r.assets.avatar : null;
    out.push({ charId: id, tier, name: typeof r.name === 'string' ? r.name : id, bonds: Array.isArray(r.bonds) ? r.bonds.filter((x) => typeof x === 'string') : [], avatar });
  };
  const shop = Object.values(isObj(chess) ? chess : {}).filter(isShopChess);
  shop.sort((x, y) => finite(x.tier) - finite(y.tier) || finite(x.shopSortId) - finite(y.shopSortId) || String(x.chessId).localeCompare(String(y.chessId)));
  for (const c of shop) add(c.charId, /** @type {number} */ (c.tier), c);
  const diy = isObj(backups) && isObj(backups.diy) && isObj(backups.diy.operators) ? backups.diy.operators : {};
  for (const [id, r] of Object.entries(diy)) if (isObj(r)) add(id, null, r);
  return out;
}

/**
 * The shop pools' official multipliers of a match — server/match/gamedata.js poolCopies / itemPoolCopies, and the custom
 * rules' table of a room: operators 1 in 独立模拟, economy.coopPoolMultiplier (2) in a 同盟 match, and in an 8-player match
 * eightPlayer.coopPoolMultiplier (4) at 8 players, linear from the 4-player one by `share` (constants.js largeShareOf);
 * equipment 1, and in an 8-player match eightPlayer.itemPoolMultiplier (2) at 8 players, linear from 1. The caller
 * multiplies the official count and rounds.
 * @param {{ economy?: { coopPoolMultiplier?: unknown } | null, eightPlayer?: { coopPoolMultiplier?: unknown, itemPoolMultiplier?: unknown } | null } | null | undefined} config
 * @param {{ solo: boolean, large: boolean, share: number }} match `large`: an 8-seat co-op match
 * @returns {{ chess: number, items: number }}
 */
export function poolMultipliers(config, { solo, large, share }) {
  /** @param {unknown} v @param {number} d */
  const pos = (v, d) => (Number.isInteger(v) && /** @type {number} */ (v) > 0 ? /** @type {number} */ (v) : d);
  const coop = pos(config?.economy?.coopPoolMultiplier, 1);
  const big = large && !solo && config?.eightPlayer && typeof config.eightPlayer === 'object' ? config.eightPlayer : null;
  /** @param {number} v4 @param {number} v8 */
  const at = (v4, v8) => v4 + (v8 - v4) * share;
  return {
    chess: solo ? 1 : big ? at(coop, pos(big.coopPoolMultiplier, coop)) : coop,
    items: big ? at(1, pos(big.itemPoolMultiplier, 1)) : 1,
  };
}

/**
 * A shop pool size under a custom percent (pool.chess / pool.items): the official count of the match — the room size's
 * multiplier already in it (poolMultipliers) — × pct ÷ 100, rounded, never below 1 while the official count is above 0.
 * No percent: the count.
 * @param {number} n @param {number | null | undefined} pct
 */
export function customPoolCount(n, pct) {
  if (!Number.isFinite(pct) || pct === 100 || !(n > 0)) return n;
  return Math.max(1, Math.round((n * /** @type {number} */ (pct)) / 100));
}

// ---- the custom round plan and the round effects ------------------------------------------------------------------

/**
 * The rounds of a custom round count: for each round 1..n its `src` (the official round whose waves, timers and 机变
 * schedule it uses), `kind` — 'normal', 'sp' (a 机变 round), 'ext' (an added round), 'boss' (最终攻势, always the
 * last) — and `fx`, the official rounds whose ENEMY effects (config.json enemyEffects) it adds: a kept round those
 * of the rounds dropped before it too, so it stands at its official multipliers; `hidden` = the 隐秘核心 after them
 * (src = the mode's), or null. Fewer rounds drop normal rounds from the middle, first those whose stat steps another
 * kept round has (config enemyScale kHp / kAtk; the 机变 rounds, round 1 and the final assault stay); more rounds keep
 * 1..last−1 and add rounds that cycle the three late waves before the final assault (last−3..last−1), each adding the
 * effect of the round it repeats (maintainer decision 2026-12-04), the final assault and the hidden core their own on top.
 * A custom match passes customPlanMode (the base order's 机变 rounds). A round set to a 机变 by hand
 * (enemies.rounds[r].sp, customSpRound) is a place of the plan, not a source round: fewer rounds drop source rounds and
 * never a place before the final assault, so that 机变 round stays too (maintainer decision 2026-12-07 4).
 * @param {{ lastRound?: number, hiddenRound?: number | null, spRounds?: number[], enemyScale?: Record<string, { kHp?: number, kAtk?: number }> }} mode
 * @param {number | null} [n] the custom count (null = the mode's)
 * @returns {{ rounds: PlanRound[], hidden: { src: number, fx: number[] } | null }}
 */
export function customRoundPlan(mode, n = null) {
  const lr = mode?.lastRound;
  const last = typeof lr === 'number' && Number.isInteger(lr) && lr > 0 ? lr : 14;
  const sp = new Set((Array.isArray(mode?.spRounds) ? mode.spRounds : []).filter(Number.isInteger));
  const want = Number.isInteger(n) ? /** @type {number} */ (n) : last;
  /** @type {(r: number) => 'normal'|'sp'|'boss'} */
  const kindOf = (r) => (r === last ? 'boss' : sp.has(r) ? 'sp' : 'normal');
  /** @type {PlanRound[]} */
  let list = [];
  if (want <= last) {
    const kept = Array.from({ length: last }, (_, i) => i + 1);
    const mid = (last + 1) / 2;
    const key = (/** @type {number} */ r) => { const e = mode?.enemyScale?.[r]; return `${finite(e?.kHp)}/${finite(e?.kAtk)}`; };
    while (kept.length > Math.max(1, want)) {
      const removable = kept.filter((r) => kindOf(r) === 'normal' && r !== 1);
      if (!removable.length) break;
      const dup = removable.filter((r) => kept.some((o) => o !== r && key(o) === key(r)));
      const pool = dup.length ? dup : removable;
      pool.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b);
      kept.splice(kept.indexOf(pool[0]), 1);
    }
    list = kept.map((r, i) => ({ src: r, kind: kindOf(r), fx: Array.from({ length: r - (i ? kept[i - 1] : 0) }, (_, j) => r - j).reverse() }));
  } else {
    for (let r = 1; r < last; r++) list.push({ src: r, kind: kindOf(r), fx: [r] });
    const late = [last - 3, last - 2, last - 1].filter((r) => r >= 1);
    for (let i = 1; i <= want - last; i++) {
      const src = late[(i - 1) % late.length] ?? 1;
      list.push({ src, kind: 'ext', fx: [src] });
    }
    list.push({ src: last, kind: 'boss', fx: [last] });
  }
  const h = Number.isInteger(mode?.hiddenRound) ? /** @type {number} */ (mode.hiddenRound) : null;
  return { rounds: list, hidden: h ? { src: h, fx: [h] } : null };
}

/** @typedef {{ src: number, kind: 'normal'|'sp'|'ext'|'boss', fx: number[] }} PlanRound */

/**
 * The fold of the enemies' round effects (config.json enemyScale / enemyEffects; tools/build-data.mjs builds and checks
 * the rows with it): the multipliers from ×1 (`speed`: 1 + the sum of the move speed increases), `kAtk` / `kHp` counting
 * the ATK / HP buffs, `supplyHp` the share of `hp` from the 补给线 buffs (enemySupplyBuff: the 器物 hit-count keys and two
 * leader summons do not take it — archetypes.js `times`, bosses.js supplyExcluded).
 * @typedef {{ atk: number, hp: number, speed: number, kAtk: number, kHp: number, aspdAdd: number, supplyHp: number }} EnemyFold
 */
/** @type {Readonly<EnemyFold>} */
export const ENEMY_FOLD_START = Object.freeze({ atk: 1, hp: 1, speed: 1, kAtk: 0, kHp: 0, aspdAdd: 0, supplyHp: 1 });

/**
 * The fold after one round's effect entry: null (no new effect: the state as it is), an ENEMY effect id — its buffs
 * (`buffsOf(id)`) `enemy_attribute_mul` atk / max_hp multiply in, `env_gbuff_new` enemy_move_speed_mul move_speed and
 * `enemy_attribute_add` attack_speed (`aspdAdd`) add up (the global buff `enemy_move_speed_mul` is a MOVE_SPEED MULTIPLIER
 * with `disableOverride`: two of +15 % and +30 % are ×1.45, docs/rules/sim.md 「이동 속도의 칸」) — or a round's own share
 * `{ atk?, hp?, speed?, supplyHp?, aspdAdd? }` (factors on the state, `speed` 1 + the increase added, `aspdAdd` added: a
 * round no single effect gives). A max_hp buff joins `supplyHp` when `supplyOf(buff)` says the 补给线 exclusions are its
 * own — enemySupplyBuff, for a match, the custom rules' screens and tools/build-data.mjs alike: by the buff's own
 * enemy_exclude, not by its missing ATK, as 规程's HP-only 攻坚装备 XXV / XLVI / XLIX / LI leave the 器物 hit-count keys in.
 * @param {Readonly<EnemyFold>} s @param {unknown} entry
 * @param {(id: string) => readonly EffectBuff[]} buffsOf
 * @param {(b: EffectBuff) => boolean} supplyOf
 * @returns {EnemyFold}
 */
export function enemyEffectStep(s, entry, buffsOf, supplyOf) {
  const n = { ...s };
  if (entry == null) return n;
  if (typeof entry === 'object') {
    const e = /** @type {Record<string, unknown>} */ (entry);
    const f = (/** @type {string} */ k) => (typeof e[k] === 'number' ? /** @type {number} */ (e[k]) : 1);
    n.atk *= f('atk'); n.hp *= f('hp'); n.speed += f('speed') - 1; n.supplyHp *= f('supplyHp');
    n.aspdAdd += typeof e.aspdAdd === 'number' ? e.aspdAdd : 0;
    return n;
  }
  if (typeof entry !== 'string') return n;
  for (const b of buffsOf(entry)) {
    const bb = b.bb || {};
    if (b.key === 'enemy_attribute_mul') {
      if (bb.atk != null) { n.atk *= bb.atk; n.kAtk++; }
      if (bb.max_hp != null) { n.hp *= bb.max_hp; n.kHp++; if (supplyOf(b)) n.supplyHp *= bb.max_hp; }
    } else if (b.key === 'enemy_attribute_add') n.aspdAdd += bb.attack_speed ?? 0;
    else if (b.key === 'env_gbuff_new' && b.bbStr?.key === 'enemy_move_speed_mul') n.speed += bb.move_speed ?? 0;
  }
  return n;
}

/** An effect buff as the fold reads it (effects.json buffs[]). @typedef {{ key?: string, bb?: Record<string, number>, bbStr?: Record<string, string> }} EffectBuff */

/**
 * The buffs of a season's ENEMY effect (effects.json), none for any other id — what enemyEffectStep folds in a match.
 * @param {unknown} effects @returns {(id: string) => EffectBuff[]}
 */
export function enemyEffectBuffs(effects) {
  return (id) => {
    const e = isObj(effects) && Object.hasOwn(effects, id) ? effects[id] : null;
    return isObj(e) && e.effectType === 'ENEMY' && Array.isArray(e.buffs) ? e.buffs : [];
  };
}

/** A buff's enemy_exclude keys. @param {EffectBuff | null | undefined} b */
const excludeKeys = (b) => new Set(String(b?.bbStr?.enemy_exclude ?? '').split('|').filter(Boolean));

/**
 * Whether a max_hp buff of a season's effect is a 补给线 share (enemyEffectStep `supplyOf`): its enemy_exclude list
 * holds every key of the season's 补给线II (`aceffect_enemy_2_2`) one — the 器物 hit-count keys out (the engine takes the
 * share back out of them: archetypes.js `times`); without that effect, an HP-only buff. Within a season the shares'
 * lists are that list itself; another season's effect a custom match borrows (shared/seasonBorrow.js) lists its own
 * season's 器物 too (规程's 补给线 lists 盟约's fifteen and six more).
 * @param {unknown} effects @returns {(b: EffectBuff) => boolean}
 */
export function enemySupplyBuff(effects) {
  const ref = enemyEffectBuffs(effects)('aceffect_enemy_2_2').find((b) => b.key === 'enemy_attribute_mul' && b.bb?.max_hp != null);
  const keys = ref ? [...excludeKeys(ref)] : null;
  return (b) => {
    if (keys == null) return b.bb?.atk == null;
    const own = excludeKeys(b);
    return keys.length ? keys.every((k) => own.has(k)) : own.size === 0;
  };
}

// ---- 临界 ladder -------------------------------------------------------------------------------------------------

/** The season whose ENEMY effects the 临界 ladder plays (规程; tools/build-data.mjs carries their records). */
export const ASCENSION_EFFECT_SEASON = 'act3autochess';

/**
 * The 临界 ladder (feat, maintainer decisions 2026-12-18 / 2026-12-21; [ASSUMED·자료 없음: the official game has no such
 * difficulty — the numbers were set on the maintainer's play model]): step n plays the rules of steps 1..n on top of
 * 终极模拟, on every enemy from round 1 to the end — the steps differ only in numbers. A rule is one of
 *   { effect, leaders?, soloOnly? }  an ENEMY effect of ASCENSION_EFFECT_SEASON (its record: config.json
 *                                    `ascension.effects`, tools/build-data.mjs), folded as a round's effect
 *                                    (enemyEffectStep: its max_hp buff skips the 器物 hit-count keys its enemy_exclude
 *                                    lists); `leaders: false` keeps it off the 最终攻势 / 隐秘核心 leaders and their summons
 *                                    (escorts and 特训 enemies take it); an effect a later step names again
 *                                    applies once more (the two multiply); `soloOnly`: a co-op match plays without it —
 *                                    under co-op's own HP scale A1 cost a player as much as A3 + A5 + A7 + A9 together,
 *                                    so co-op's A1 has the picks alone (maintainer decision 2026-12-30, docs/BALANCE.md §4)
 *   { aspdAdd }                      attack speed added to every enemy's, the leaders' too
 *   { leaderHp: { solo, coop } }     the leaders' shared HP pool × that, in place of the earlier step's
 * One table: the match (server/match/gamedata.js ascensionScales), the generator and the measurement tools read it.
 */
export const ASCENSION_LADDER = Object.freeze([
  Object.freeze({ effect: 'aceffect_enemy_19', leaders: false, soloOnly: true }), // A1 攻坚装备XL: ATK +10 %, HP +8 %
  Object.freeze({ leaderHp: Object.freeze({ solo: 1.1, coop: 1.2 }) }), // A2
  Object.freeze({ effect: 'aceffect_enemy_26' }), // A3 攻坚装备XLVII: ATK +5 %
  Object.freeze({ leaderHp: Object.freeze({ solo: 1.2, coop: 1.4 }) }), // A4
  Object.freeze({ aspdAdd: 10 }), // A5
  Object.freeze({ leaderHp: Object.freeze({ solo: 1.3, coop: 1.6 }) }), // A6
  Object.freeze({ effect: 'aceffect_enemy_15' }), // A7 攻坚装备XXXV: HP +4 %, attack speed +5
  Object.freeze({ leaderHp: Object.freeze({ solo: 1.4, coop: 1.8 }) }), // A8
  Object.freeze({ effect: 'aceffect_enemy_26' }), // A9 攻坚装备XLVII once more: ATK +5 % (maintainer decision 2026-12-28)
  Object.freeze({ leaderHp: Object.freeze({ solo: 1.5, coop: 2.0 }) }), // A10
]);

/** The ENEMY effect ids the ladder names, in ladder order (what tools/build-data.mjs carries). */
export const ASCENSION_EFFECT_IDS = Object.freeze([...new Set(ASCENSION_LADDER.flatMap((r) => ('effect' in r ? [r.effect] : [])))]);

/**
 * The rules of 临界 step `step` (steps 1..step of ASCENSION_LADDER) in a solo or co-op match: its effects in order (one two steps name, twice),
 * the attack speed added and the leader HP multipliers; null for no step (anything but 1..ladder length).
 * @param {unknown} step @param {boolean} solo
 * @returns {{ effects: { id: string, leaders: boolean }[], aspdAdd: number, leaderHp: { solo: number, coop: number } } | null}
 */
export function ascensionRules(step, solo) {
  const stack = ascensionStack(step, solo);
  if (!stack) return null;
  /** @type {{ id: string, leaders: boolean }[]} */
  const effects = [];
  let aspdAdd = 0;
  let leaderHp = { solo: 1, coop: 1 };
  for (const { rule: r } of stack) {
    if ('effect' in r) effects.push({ id: r.effect, leaders: !('leaders' in r) || r.leaders !== false });
    if ('aspdAdd' in r) aspdAdd += r.aspdAdd;
    if ('leaderHp' in r) leaderHp = { ...r.leaderHp };
  }
  return { effects, aspdAdd, leaderHp };
}

/** A rule of ASCENSION_LADDER. @typedef {typeof ASCENSION_LADDER[number]} AscensionRule */

/**
 * The ladder rules in force at 临界 step `step` of a solo or co-op match, in ladder order with their steps (1-based):
 * steps 1..step less the leader HP rows a later leader HP row takes the place of, and in co-op the `soloOnly` ones ([] at A1). What ascensionRules folds and what the screens list (the
 * briefing shows only the rules in force, maintainer decision 2026-12-21); null for no step.
 * @param {unknown} step @param {boolean} solo
 * @returns {{ step: number, rule: AscensionRule }[] | null}
 */
export function ascensionStack(step, solo) {
  if (!Number.isInteger(step) || /** @type {number} */ (step) < 1 || /** @type {number} */ (step) > ASCENSION_LADDER.length) return null;
  const rows = ASCENSION_LADDER.slice(0, /** @type {number} */ (step)).map((rule, i) => ({ step: i + 1, rule }))
    .filter(({ rule }) => solo || !('soloOnly' in rule && rule.soloOnly));
  return rows.filter(({ step: n, rule: r }) => !('leaderHp' in r && rows.some(({ step: m, rule: x }) => m > n && 'leaderHp' in x)));
}

/**
 * What 临界 step `step` does to a match (server/match/gamedata.js): `enemy` / `leader` the folds (enemyEffectStep from
 * ENEMY_FOLD_START) every non-leader enemy and the leaders (with their summons) take on top of the round's, `leaderHp`
 * the pool multiplier of a solo or co-op match; null for no step. `asc` is config.json `ascension` (its `effects`
 * records); `supplyOf` the match season's enemySupplyBuff (a borrowed effect folds as the own ones). An effect the
 * records lack stops it: the data was built without the ladder's effects.
 * @param {unknown} step @param {unknown} asc @param {(b: EffectBuff) => boolean} supplyOf @param {boolean} solo
 * @returns {{ enemy: EnemyFold, leader: EnemyFold, leaderHp: number } | null}
 */
export function ascensionScales(step, asc, supplyOf, solo) {
  const rules = ascensionRules(step, solo);
  if (!rules) return null;
  const buffs = enemyEffectBuffs(isObj(asc) ? asc.effects : null);
  for (const e of rules.effects) {
    if (!buffs(e.id).length) throw new Error(`临界 A${step}: config.json ascension.effects has no ENEMY effect ${e.id} (tools/build-data.mjs)`);
  }
  /** @param {boolean} leader @returns {EnemyFold} */
  const fold = (leader) => {
    let s = ENEMY_FOLD_START;
    for (const e of rules.effects) if (!leader || e.leaders) s = enemyEffectStep(s, e.id, buffs, supplyOf);
    return rules.aspdAdd ? enemyEffectStep(s, { aspdAdd: rules.aspdAdd }, buffs, supplyOf) : { ...s };
  };
  return { enemy: fold(false), leader: fold(true), leaderHp: solo ? rules.leaderHp.solo : rules.leaderHp.coop };
}

/**
 * 临界's second stage of 助力 (deputShip; feat, maintainer decisions 2026-12-12 / 2026-12-19, the numbers provisional
 * [ASSUMED·자료 없음: the official 助力 has no such stage — the condition and the numbers were set on the maintainer's play
 * model]): in a 临界 match (any step), while a player's 助力 is active with at least `minLayers` layers (maintainer decision
 * 2027-01-01: 20, the median of the boards with the bond active at round 10 of the live matches), an attack or a
 * heal one of its members makes (not a 生命回复 tick; maintainer decision 2026-12-24: an attack too, for the members
 * that are no healers) gives every operator of that player in the member's attack range ASPD
 * +(aspdBase + aspdPerLayer × layers) for `duration` s, refreshed by the next. One source: the battle
 * (server/sim/content/bonds/addon/battle.js, on the battle flag `ascension` simRuleFlags sets) and the bond popup.
 */
export const ASCENSION_DEPUT = Object.freeze({ bond: 'deputShip', minLayers: 20, aspdBase: 10, aspdPerLayer: 0.3, duration: 5 });

/** 临界 助力's ASPD at `layers` (ASCENSION_DEPUT), 0 below its threshold. @param {number} layers */
export function ascensionDeputAspd(layers) {
  const L = Number(layers) || 0;
  return L >= ASCENSION_DEPUT.minLayers ? ASCENSION_DEPUT.aspdBase + ASCENSION_DEPUT.aspdPerLayer * L : 0;
}

/** What each 临界 step adds to a co-op match's trophies (ascensionTrophyMul). */
const ASCENSION_TROPHY_PER_STEP = 0.05;

/**
 * The trophy multiplier of a co-op 临界 match at `step` (maintainer decisions 2026-12-21: co-op 临界 gives trophies, the
 * 终极模拟 table's × (1 + 0.05 × step), provisional; a solo match gives none, as every solo match): 1 for no step. One
 * source: the settlement (server/match/results.js) and the settlement screen's 临界 box read it.
 * [ASSUMED·자료 없음: the official game has no such difficulty]
 * @param {unknown} step
 */
export function ascensionTrophyMul(step) {
  return ascensionStack(step, false) ? 1 + ASCENSION_TROPHY_PER_STEP * /** @type {number} */ (step) : 1;
}

/** A mode record as the round effects read it (config.json modes[id]). @typedef {{ type?: string, difficulty?: string, spRounds?: unknown, enemyScale?: Record<string, Record<string, number>>, enemyEffects?: Record<string, unknown> }} EffectMode */

/**
 * The mode whose official order the enemies' base (enemies.base) names: the room's own mode for null or its own
 * difficulty, else the first mode of the room's type (co-op / solo) with that difficulty in config.json order (规程's
 * solo grades of one difficulty share one table), the room's own when the season has none; null for 'none'.
 * @param {EffectMode | null | undefined} mode @param {unknown} modes config.json modes @param {unknown} base
 * @returns {EffectMode | null}
 */
export function customBaseMode(mode, modes, base) {
  if (base === 'none') return null;
  const own = mode || {};
  return /** @type {EffectMode | undefined} */ (baseModeEntry(own, modes, base)?.[1]) ?? own;
}

/**
 * The id of the mode customBaseMode names: `modeId` itself for null or the room's difficulty (or when the season has
 * none of that difficulty), null for 'none'.
 * @param {string} modeId @param {unknown} modes config.json modes @param {unknown} base @returns {string | null}
 */
function customBaseModeId(modeId, modes, base) {
  if (base === 'none') return null;
  const own = isObj(modes) && isObj(modes[modeId]) ? /** @type {EffectMode} */ (modes[modeId]) : {};
  return baseModeEntry(own, modes, base)?.[0] ?? modeId;
}

/**
 * The [id, record] of the first mode of `own`'s type with the difficulty `base` in config.json order, null when `base`
 * is no difficulty, is `own`'s own, or the season has none.
 * @param {EffectMode} own @param {unknown} modes @param {unknown} base @returns {[string, EffectMode] | null}
 */
function baseModeEntry(own, modes, base) {
  if (typeof base !== 'string' || !CUSTOM_ENEMY_BASES.includes(base) || base === 'none' || own.difficulty === base || !isObj(modes)) return null;
  const hit = Object.entries(modes).find(([, m]) => isObj(m) && m.type === own.type && m.difficulty === base);
  return hit ? /** @type {[string, EffectMode]} */ (hit) : null;
}

/**
 * The enemies' multipliers of each round of a custom match (maintainer decision 2026-12-04: the base order + the rounds
 * set by hand): `rounds` for the plan's rounds 1..n, `hidden` for its 隐秘核心. Each round adds the base order's effects
 * of its plan `fx` rounds (customBaseMode's enemyEffects; 'none': none) — or, set by hand (`enemies.rounds[r].fx`), that
 * one effect or none ('' ) in their place; an id the season's `effects` lacks as an ENEMY effect is ignored. Until the
 * first round set by hand or added, a round takes its base mode's enemyScale row of its `src` as it is (the rows are
 * the folded effects rounded: an untouched round plays the official numbers to the last digit).
 * @param {EffectMode | null | undefined} mode the room's mode @param {unknown} modes config.json modes
 * @param {unknown} effects the season's effects.json @param {{ base?: unknown, rounds?: unknown } | null | undefined} enemies
 * @param {ReturnType<typeof customRoundPlan>} plan
 * @returns {{ rounds: EnemyRow[], hidden: EnemyRow | null }}
 */
export function customEnemyRows(mode, modes, effects, enemies, plan) {
  const baseMode = customBaseMode(mode, modes, enemies?.base);
  const buffs = enemyEffectBuffs(effects), supplyOf = enemySupplyBuff(effects);
  const set = isObj(enemies?.rounds) ? /** @type {Record<string, unknown>} */ (enemies.rounds) : {};
  /** @type {EnemyFold} */
  let s = ENEMY_FOLD_START;
  let exact = true;
  /** @param {EnemyFold} f @returns {EnemyRow} */
  const rowOf = (f) => ({ atk: f.atk, hp: f.hp, speed: f.speed, supplyHp: f.supplyHp, aspdAdd: f.aspdAdd });
  /** @param {{ src: number, fx: number[], kind?: string }} pr @param {number} r */
  const next = (pr, r) => {
    const o = set[String(r)];
    const fx = isObj(o) && typeof o.fx === 'string' && (o.fx === '' || buffs(o.fx).length) ? o.fx : null;
    const row = baseMode ? baseMode.enemyScale?.[pr.src] : { atk: 1, hp: 1, speed: 1 };
    if (fx != null || pr.kind === 'ext') exact = false;
    if (fx != null) s = enemyEffectStep(s, fx || null, buffs, supplyOf);
    else if (exact && isObj(row)) {
      s = { ...ENEMY_FOLD_START, atk: numOr(row.atk, 1), hp: numOr(row.hp, 1), speed: numOr(row.speed, 1), supplyHp: numOr(row.supplyHp, 1), aspdAdd: numOr(row.aspdAdd, 0) };
    } else for (const src of pr.fx) s = enemyEffectStep(s, baseMode?.enemyEffects?.[src] ?? null, buffs, supplyOf);
    return rowOf(s);
  };
  const rounds = plan.rounds.map((pr, i) => next(pr, i + 1));
  return { rounds, hidden: plan.hidden ? next(plan.hidden, plan.rounds.length + 1) : null };
}

/**
 * customEnemyRows over the round plan of a match with these settings (as server/match/gamedata.js reads them) — what the
 * settings dialog and the rules summary show; `enemies` null and `rounds` null = the room's official order.
 * @param {(EffectMode & { lastRound?: number, hiddenRound?: number | null }) | null | undefined} mode the room's mode
 * @param {unknown} modes config.json modes @param {unknown} effects the season's effects.json
 * @param {{ base?: unknown, rounds?: unknown } | null} [enemies] @param {number | null} [rounds] the custom round count
 */
export function customMatchRows(mode, modes, effects, enemies = null, rounds = null) {
  return customEnemyRows(mode, modes, effects, enemies, customRoundPlan(customPlanMode(mode || {}, modes, enemies?.base), rounds));
}

/** A round's enemy multipliers (customEnemyRows; supplyHp 1 / aspdAdd 0 = none). @typedef {{ atk: number, hp: number, speed: number, supplyHp: number, aspdAdd: number }} EnemyRow */

/**
 * The mode a custom match builds its round plan from (customRoundPlan): the room's mode with the 机变 rounds of the
 * order the enemies' base names (customBaseMode's config.json spRounds; 'none': none) — the base order sets the 机变
 * rounds with the round effects (maintainer decision 2026-12-07), and the plan keeps them when it drops rounds.
 * @template {EffectMode} M @param {M} mode @param {unknown} modes config.json modes @param {unknown} base enemies.base
 * @returns {M & { spRounds: number[] }}
 */
export function customPlanMode(mode, modes, base) {
  const b = customBaseMode(mode, modes, base);
  const sp = b && Array.isArray(b.spRounds) ? b.spRounds.filter((n) => typeof n === 'number' && Number.isInteger(n)) : [];
  return { ...mode, spRounds: /** @type {number[]} */ (sp) };
}

// ---- the custom 机变 rounds ----------------------------------------------------------------------------------------

/** The 随机 weights of the four families (enemies.rounds[r].w). @typedef {{ bounty: number, supply: number, shop: number, tactic: number }} SpWeights */
/** A choices.json schedule entry as the custom 机变 reads it. @typedef {{ families?: unknown, [key: string]: unknown }} SpEntry */

/**
 * The 随机 weights of a round that has no official mix (maintainer decision 2026-12-07 3: a difficulty with no 随机
 * round — 盟约 solo 标准 / 险境, 规程 solo grades 5–8 — draws the four families alike).
 */
export const CUSTOM_SP_EVEN = Object.freeze({ bounty: 25, supply: 25, shop: 25, tactic: 25 });

/** A schedule entry's families as the data lists them, [family, weight]. @param {unknown} e @returns {Array<[string, unknown]>} */
const schedFamilies = (e) => (isObj(e) && Array.isArray(e.families)
  ? e.families.filter((f) => isObj(f) && typeof f.family === 'string').map((f) => /** @type {[string, unknown]} */ ([f.family, f.weight])) : []);
/** The families of a schedule entry that can come (a CUSTOM_SP_FAMILIES family above 0). @param {unknown} e */
const liveFamilies = (e) => schedFamilies(e).filter(([f, w]) => CUSTOM_SP_FAMILIES.includes(f) && Number(w) > 0);
/** A mode's schedule rounds (choices.json schedule[id].rounds). @param {unknown} schedule @param {string | null} id @returns {Record<string, SpEntry>} */
const schedRounds = (schedule, id) => {
  const m = isObj(schedule) && id != null ? schedule[id] : null;
  return isObj(m) && isObj(m.rounds) ? /** @type {Record<string, SpEntry>} */ (m.rounds) : {};
};
/**
 * The round of `rounds` nearest to `src` whose entry passes `ok` (the earlier one of two as near), or null.
 * @param {Record<string, SpEntry>} rounds @param {number} src @param {(e: SpEntry) => boolean} ok
 * @returns {{ round: number, dist: number, entry: SpEntry } | null}
 */
function nearestRound(rounds, src, ok) {
  /** @type {{ round: number, dist: number, entry: SpEntry } | null} */
  let best = null;
  for (const [k, e] of Object.entries(rounds)) {
    const round = Number(k);
    if (!Number.isInteger(round) || !ok(e)) continue;
    const dist = Math.abs(round - src);
    if (!best || dist < best.dist || (dist === best.dist && round < best.round)) best = { round, dist, entry: e };
  }
  return best;
}

/**
 * The default of plan round `r`'s 机变 as the base order gives it (maintainer decision 2026-12-07 2·3) — what
 * withCustomRound takes as `dflt` for `sp` and `w`, and what the dialog shows as the official value:
 *   sp    '' (no 机变), 'random' (an official round that mixes families) or the one family of an official 机变 round
 *         of the base mode (customBaseModeId; 'none' has none; the final assault and the added rounds never);
 *   w     the 随机 weights: the round's own official ones when it mixes, else those of the nearest round that mixes in
 *         the base mode's schedule (the room's mode under 'none'; co-op and solo apart, as the schedule's mode ids are),
 *         else CUSTOM_SP_EVEN;
 *   from  the official round `w` comes from (null: CUSTOM_SP_EVEN).
 * Null for a round that cannot be a 机变 round (the final assault, the 隐秘核心, a round past the plan).
 * @param {unknown} schedule choices.json schedule @param {unknown} modes config.json modes @param {string} modeId the room's mode
 * @param {unknown} base enemies.base @param {ReturnType<typeof customRoundPlan>} plan @param {number} r
 * @returns {{ sp: string, w: SpWeights, from: number | null } | null}
 */
export function customSpDefault(schedule, modes, modeId, base, plan, r) {
  const pr = plan?.rounds?.[r - 1];
  if (!pr || pr.kind === 'boss') return null;
  const bId = customBaseModeId(modeId, modes, base);
  const bm = bId && isObj(modes) && isObj(modes[bId]) ? modes[bId] : null;
  const isSp = !!bm && pr.kind !== 'ext' && Array.isArray(bm.spRounds) && bm.spRounds.includes(pr.src);
  const entry = isSp ? schedRounds(schedule, bId)[pr.src] : null;
  const fams = liveFamilies(entry);
  // an official 机变 round the schedule lacks drafts 道具补给 (server/match/choices.js scheduleFor)
  const sp = !isSp ? '' : fams.length >= 2 ? 'random' : fams[0]?.[0] ?? 'supply';
  const mix = fams.length >= 2 && entry ? { round: pr.src, entry } : nearestRound(schedRounds(schedule, bId ?? modeId), pr.src, (e) => liveFamilies(e).length >= 2);
  /** @type {SpWeights} */
  const w = { ...CUSTOM_SP_EVEN };
  if (mix) for (const f of CUSTOM_SP_FAMILIES) w[/** @type {keyof SpWeights} */ (f)] = liveFamilies(mix.entry).filter(([x]) => x === f).reduce((a, [, n]) => a + Number(n), 0);
  return { sp, w, from: mix ? mix.round : null };
}

/**
 * The 机变 of plan round `r` of a custom match (maintainer decision 2026-12-07 2·3·6), null when it has none: the round's
 * `sp` set by hand (enemies.rounds[r]) or else its default (customSpDefault) — '' none, a family, or 'random' with the
 * weights set by hand (`w`) or the default ones (an untouched official mix keeps the data's own list, so it draws as the
 * official round does). `families` is what the draft picks from by weight; `cards[family]` the official round whose
 * cards it builds (the schedule entry's `cards`, `supplyTiers`, `bountyDraft`, `events` and the 机密商店 / 战术决策
 * rounds of server/match/choices.js): the nearest round of the base mode's schedule (the room's under 'none') where the
 * family comes officially, else the nearest one in another mode of the room's type (a family the difficulty never
 * drafts: another difficulty's), else null (the generic 道具补给 of scheduleFor). Solo rooms read solo modes: 3 cards.
 * @param {unknown} schedule choices.json schedule @param {unknown} modes config.json modes @param {string} modeId
 * @param {{ base?: unknown, rounds?: unknown } | null | undefined} enemies @param {ReturnType<typeof customRoundPlan>} plan
 * @param {number} r
 * @returns {{ kind: string, families: Array<[string, unknown]>, cards: Record<string, { mode: string, round: number } | null> } | null}
 */
export function customSpRound(schedule, modes, modeId, enemies, plan, r) {
  const d = customSpDefault(schedule, modes, modeId, enemies?.base, plan, r);
  if (!d) return null;
  const set = isObj(enemies?.rounds) ? /** @type {Record<string, unknown>} */ (enemies.rounds)[String(r)] : null;
  const o = isObj(set) ? set : {};
  const kind = typeof o.sp === 'string' && CUSTOM_SP_KINDS.includes(o.sp) ? o.sp : d.sp;
  if (!kind) return null;
  const pr = plan.rounds[r - 1];
  const bId = customBaseModeId(modeId, modes, enemies?.base);
  /** @type {Array<[string, unknown]>} */
  let families;
  if (kind !== 'random') families = [[kind, 1]];
  else {
    const w = spWeights(o.w);
    families = !w && d.sp === 'random' ? schedFamilies(schedRounds(schedule, bId)[pr.src])
      : CUSTOM_SP_FAMILIES.map((f) => /** @type {[string, unknown]} */ ([f, (w ?? d.w)[/** @type {keyof SpWeights} */ (f)]])).filter(([, n]) => Number(n) > 0);
  }
  /** @type {Record<string, { mode: string, round: number } | null>} */
  const cards = {};
  for (const [f] of families) if (!Object.hasOwn(cards, f)) cards[f] = customSpCards(schedule, modes, modeId, enemies?.base, plan, r, f);
  return { kind, families, cards };
}

/**
 * The official round whose cards a 机变 of `family` builds at plan round `r` of a custom match (customSpRound `cards`):
 * the nearest round of the base mode's schedule (the room's under 'none') where the family comes officially, else the
 * nearest one in another mode of the room's type, else null. The custom dialog reads it too, to say what a 道具补给 /
 * 机密商店 card of the round holds.
 * @param {unknown} schedule choices.json schedule @param {unknown} modes config.json modes @param {string} modeId
 * @param {unknown} base enemies.base @param {ReturnType<typeof customRoundPlan>} plan @param {number} r @param {string} family
 * @returns {{ mode: string, round: number } | null}
 */
export function customSpCards(schedule, modes, modeId, base, plan, r, family) {
  const pr = plan?.rounds?.[r - 1];
  if (!pr) return null;
  const own = customBaseModeId(modeId, modes, base) ?? modeId;
  const type = isObj(modes) && isObj(modes[modeId]) ? modes[modeId].type : undefined;
  const others = isObj(modes) ? Object.keys(modes).filter((id) => id !== own && isObj(modes[id]) && modes[id].type === type) : [];
  const has = (/** @type {SpEntry} */ e) => liveFamilies(e).some(([x]) => x === family);
  const mine = nearestRound(schedRounds(schedule, own), pr.src, has);
  /** @type {{ mode: string, round: number, dist: number } | null} */
  let hit = mine ? { mode: own, round: mine.round, dist: mine.dist } : null;
  if (!hit) {
    for (const id of others) {
      const h = nearestRound(schedRounds(schedule, id), pr.src, has);
      if (h && (!hit || h.dist < hit.dist)) hit = { mode: id, round: h.round, dist: h.dist };
    }
  }
  return hit ? { mode: hit.mode, round: hit.round } : null;
}

/** The multiplier of each prep length setting (`fixed` takes flow.prepSec instead). */
/** @type {Readonly<Record<string, number>>} */
const CUSTOM_PREP_MUL = Object.freeze({ official: 1, 'x1.5': 1.5, x2: 2 });

/**
 * A co-op round's prep in real seconds under the custom `flow` settings: the official `p` × the setting's multiplier
 * (rounded), or the fixed seconds; an untimed prep (`p` null) stays untimed. The caller leaves 独立模拟 out (its prep is
 * untimed, as the official one).
 * @param {{ prep: string, prepSec: number }} flow @param {number | null} p
 */
export function customPrepSeconds(flow, p) {
  if (!(Number.isFinite(p) && /** @type {number} */ (p) > 0)) return null;
  if (flow.prep === 'fixed') return flow.prepSec;
  return Math.round(/** @type {number} */ (p) * (CUSTOM_PREP_MUL[flow.prep] ?? 1));
}

// ---- resolution --------------------------------------------------------------------------------------------------

/** @typedef {{ preset: string, options: Readonly<Record<string, boolean>>, custom?: Readonly<typeof CUSTOM_OFFICIAL> }} Ruleset */

// 临界 plays an option at its official value (maintainer decision 2026-12-21: classic rules) unless the option has an
// `ascension` value
const PRESET_RULESETS = Object.freeze(Object.fromEntries(ALL_QUEUE_PRESETS.map((preset) => {
  const options = Object.freeze(Object.fromEntries(Object.entries(RULE_OPTIONS).map(([k, o]) =>
    [k, preset === 'casual' ? o.casual : preset === ASCENSION_PRESET ? o.ascension ?? o.official : o.official])));
  return [preset, Object.freeze({ preset, options })];
})));

/** The custom rulesets resolveRuleset made (returned as they are when they come back). */
const resolvedCustom = new WeakSet();

/** @param {unknown} custom @returns {Ruleset} */
function customRuleset(custom) {
  const c = sanitizeCustom(custom);
  const rs = Object.freeze({ preset: 'custom', options: optionsOfCustom(c), custom: c });
  resolvedCustom.add(rs);
  return rs;
}

/**
 * The frozen ruleset of a preset name or a { preset, custom? } object; anything else (missing, unknown, malformed) is
 * the default preset. 'custom' takes its settings from `custom` (sanitizeCustom; none = every official value).
 * @param {unknown} v
 * @returns {Ruleset}
 */
export function resolveRuleset(v) {
  if (v && typeof v === 'object' && resolvedCustom.has(v)) return /** @type {Ruleset} */ (v);
  const o = isObj(v) ? v : null;
  const preset = typeof v === 'string' ? v : o ? o.preset : null;
  if (preset === 'custom') return customRuleset(o ? o.custom : null);
  return PRESET_RULESETS[typeof preset === 'string' && isQueuePreset(preset) ? preset : DEFAULT_PRESET];
}

/**
 * The options a season's official mode has on although RULE_OPTIONS gives them as conveniences: every preset of that
 * season has them on. 规程 (shared/seasons.js stagePreview): its official stage-info view shows the map preview
 * (auto_chess_stage_info_state), so the briefing's battlefield card is no 休闲 convenience there.
 * @param {unknown} season @returns {Readonly<Partial<Record<keyof typeof RULE_OPTIONS, boolean>>>}
 */
export function seasonOfficialOptions(season) {
  return seasonFeature(season, 'stagePreview') ? SEASON_STAGE_PREVIEW : NO_SEASON_OPTIONS;
}
const SEASON_STAGE_PREVIEW = Object.freeze({ battlefieldInfo: true });
const NO_SEASON_OPTIONS = Object.freeze({});

/** Whether two rulesets are the same (preset and, for custom, every setting). @param {unknown} a @param {unknown} b */
export function sameRuleset(a, b) {
  const x = resolveRuleset(a), y = resolveRuleset(b);
  if (x === y) return true;
  return x.preset === y.preset && JSON.stringify(x.custom ?? null) === JSON.stringify(y.custom ?? null);
}

/** The wire form of a ruleset (room.create / room.setRuleset fields, the drain hand-over): { preset, custom? }. */
/** @param {unknown} rs */
export function rulesetWire(rs) {
  const r = resolveRuleset(rs);
  return r.custom ? { preset: r.preset, custom: r.custom } : { preset: r.preset };
}

/**
 * The key a ruleset is counted under: the matchmaking queues (server/matchmaking.js, classic / casual / ascension — a custom
 * room queues alone, filled by quick players) and the stats records (public/js/ui/stats.js: custom matches count apart, maintainer decision 2026-10-18).
 */
export const rulesetKey = (/** @type {unknown} */ rs) => resolveRuleset(rs).preset;

/**
 * The battle spec flags of a ruleset: its `sim` options and a custom ruleset's battle settings, only those that differ
 * from the official value, so a classic battle's spec (and its golden digest) is unchanged. The match puts them on every
 * battle it builds (normal, 联防, boss, the stats preview):
 *   bossHitClamp  true: a leader's hit over the 限伤 lands as the limit (休闲, custom 按上限计算)
 *   bossHitLimit  the custom 限伤 value, 0 = none (custom 不限制) — shared/constants.js bossHitLimitOf
 *   noLayerCap    true: no per-bond layer cap (custom 解除盟约层数上限) — shared/constants.js layerCapOf
 *   ascension     the 临界 step of a match of that preset (`ascension`: Match.ascension, null elsewhere) — what the
 *                 battle plays only there (ASCENSION_DEPUT)
 * (the enemy stat settings reach the battles as spawn mods and `flags.enemyScale`: server/match/gamedata.js enemyScale
 * / leaderScale).
 * @param {unknown} rs @param {unknown} [ascension]
 * @returns {{ bossHitClamp?: true, bossHitLimit?: number, noLayerCap?: true, ascension?: number }}
 */
export function simRuleFlags(rs, ascension = null) {
  const r = resolveRuleset(rs);
  /** @type {{ bossHitClamp?: true, bossHitLimit?: number, noLayerCap?: true, ascension?: number }} */
  const flags = {};
  if (r.preset === ASCENSION_PRESET && isAscensionStep(ascension)) flags.ascension = /** @type {number} */ (ascension);
  for (const [k, o] of Object.entries(RULE_OPTIONS)) {
    if (o.scope === 'sim' && o.flag && r.options[k] !== o.official) /** @type {Record<string, unknown>} */ (flags)[o.flag] = true;
  }
  const c = r.custom;
  if (c) {
    if (c.bosses.hitMode === 'none') flags.bossHitLimit = 0;
    else if (c.bosses.hitLimit !== BOSS_HIT_LIMIT) flags.bossHitLimit = c.bosses.hitLimit;
    if (c.bonds.noLayerCap) flags.noLayerCap = true;
  }
  return flags;
}
