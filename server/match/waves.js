// server/match/waves.js — per-match enemy setup and per-round spawn generation: the OFFICIAL generator decoded from
// the client (`RandomEnemyGenerater`, research 08 §2; DESIGN §14 "Corrections from research 08/09"). No custom balance:
// counts, kinds, timing and stat scaling are the official ones.
//
// Per match (setupMatchWaves):
//   * stage: weighted (stages[id].weight) among mode.stages that are active with weight > 0 — official mode data:
//     标准 (FUNNY) / 入门 = 战场#01 only, 险境 = 8 stages, 绝境 / 终极 = 7 (no 战场#01), weight 50 each, so the match seed
//     picks uniformly (test/match/stagepick.test.js); a custom 规则 match may add other seasons' stages (stages.extra)
//   * factions: `specialEnemyNum` (3) distinct types among the involveRandom ones (FLY/TIMES/ELEMENT/DOT/INVISIBLE/
//     REFLECTION, 规程 also CRITIC/REBORN), uniform (shuffle, take 3); a custom 规则 match's 特训敌人 settings choose the
//     count, the types never / always drawn and other seasons' types joining the draw (shared/ruleset.js
//     customEnemyTypes, shared/seasonBorrow.js)
//   * type schedule: each chosen type owns `count` (3) of the `maxLevelCnt` (15) round slots, SPECIAL fills the other 6;
//     the slots are shuffled — typeSlots[r-1] = the ONE type of round r (the briefing shows the 3 types, the order
//     stays hidden)
//   * picks: for every round 1..15, generated now (so the preview and every battle agree): half = r ≤ 7; a weighted
//     (entry.weight) special entry of the round's type and half whose SPECIAL key is not in the mode's
//     inactiveEnemyKeys (attached keys are never filtered); normal / elite = a random attached key; no candidate → no
//     pick for that round (client `_GenerateRandomEnemyData`: no retry with another type)
//   * boss: weighted mode.bossWeights; hidden boss: weighted mode.hiddenBossWeights (independent)
// Per round (buildNormalWave / buildBossWave; one composition shared by every player):
//   * every template SPAWN action whose key is a placeholder (N/E/S walk, NF/EF/SF fly) becomes the pick's
//     normal / elite / special key — or is SKIPPED (not spawned, not previewed) when the new key's movement class differs
//     from the placeholder's (ground rounds drop NF/EF/SF, FLY rounds drop N/E/S), and likewise when the round has no
//     pick or the picked key has no enemy data (client `_DoReplaceActionDataClient`: a template enemy left over is
//     isValid = false — never spawned as the placeholder itself);
//     n' = clamp(roundHalfEven(f32(f32(n·P(tpl))/f(tpl)) / f32(P(new)/f(new))), 1, 5) per ACTION (P = enemies.json
//     attrPower, f = beFactor; P(new) = 0 → 0 units, skipped), unit i spawning at time + i·max(n·interval/n',
//     0.05·n·interval) (same window);
//     literal keys (R1 源石虫, leader escorts) and T/TF tokens are kept; 炎佑 (enemy_9012_acloon) is never an enemy
//   * leader / hidden rounds use the pick of their own slot (14, 15; solo 标准 9), so only E or EF escorts spawn
//   * stat scaling: mods = config.modes[m].enemyScale[r] (the PRTS table = the ENEMY effects 攻坚装备 / 补给线 / 急行军,
//     which hit every enemy but 炎佑 — no other multiplier), also for bounty enemies and leader parts; the leader takes
//     the ATK / speed multipliers but never HP (its HP is the shared server pool); a custom 规则 match shapes both with
//     its curve and percents (GameData.enemyScale / leaderScale: the leader its own 敌方领袖 ones, plus DEF / RES)
//   * every SpawnSpec = one action ({ time, enemyKey, routeIndex, count, interval, mods, actionIndex, preview }):
//     `mods.slot` (placeholder class) lets 联防 route leaks, `preview` = { gate, start, fly, elite, boss } feeds previewOf
// Bounties (bountySpawns / withBounties): each bounty unit joins the round template's first `lrsldr` (walker) / `yokai`
// (flyer) action (else action 0), inserted among that action's own units at floor((i+1)·len/(n+1)), and the whole list
// is spread over the action window (client `_InsertSpActionToNormal` + `_CalculateActionPredelay`, decoded).
// 临界 cards (cardWave; feat): a player's 编成 / 来袭 card changes that player's copy of a normal round's wave before the bounties
//   join it — never the 联防 one. A 赋予 card marks the finished list instead (grantSpawns), and its effect stays on a
//   leaked enemy. A leader round's escorts: escortWave and escortGrants.
// 联防 (buildUniteWave): walkers → the escaped template's `lrsldr` action, flyers → `yokai`, tokens → `gopro_2` /
// `lazerd` (else action 0); owner k starts 0.5·k s after the action, units step min(max(W/M, 0.05·W), 5 s) with M the
// largest owner group (client `_CalculateActionPredelayConsiderUid`, decoded).

import { createRng, deriveSeed } from '../sim/rng.js';
import { gateOf } from '../../shared/constants.js';
import { bossHalfOf } from '../../shared/bossHalf.js';
import { widenRoute, wideHalves } from '../sim/wideStage.js';
import { keepUnbanned, customStagePool, customEnemyTypes, CUSTOM_FIRST_HALF_STAGES, CUSTOM_FIRST_HALF_WEIGHT_OF } from '../../shared/ruleset.js';
import { KEEP_HP_CAP, ONE_KIND_COUNT, delayBarred, escortRule, oneEliteMore, ruleInRound } from '../../shared/ascensionCards.js';
import { posIntOr } from '../../shared/values.js';
/** @import { EnemyCard } from '../../shared/ascensionCards.js' */
/** @import { GameData } from './gamedata.js' */
/** @import { Rng } from './pool.js' */
/**
 * One spawn action of a battle (a BattleSpec `spawns` entry, the header's SpawnSpec): the round's template action, a
 * bounty's or a 联防 leak's.
 * @typedef {{ time: number, enemyKey: string, routeIndex: number, count: number, interval: number, mods?: SpawnMods,
 *   actionIndex?: number, preview?: SpawnPreview, tag?: string, countInTotal?: false, bounty?: { coins: number, ownerPlayerId: string },
 *   ownerPlayerId?: string, sourcePlayerId?: string }} SpawnSpec
 */
/** @typedef {{ gate: string, start: number[] | null, fly: boolean, elite: boolean, boss: boolean, added?: number, swapped?: boolean }} SpawnPreview */
/** @typedef {NonNullable<ReturnType<typeof pickRoundEntry>>} RoundPick */
/**
 * What the round builders take for the match's factions: setupMatchWaves().factions (an array carrying the schedule as
 * its hidden `schedule`), the setup object (`picks`), or a plain factions array.
 * @typedef {string[] & { schedule?: Schedule } | { factions?: string[], picks?: Array<RoundPick | null>, schedule?: Schedule }} WaveFactions
 * @typedef {{ typeSlots: string[], picks: Array<RoundPick | null> }} Schedule
 */
/** A spawn's `mods`: the round's multipliers (roundMods), its slot class and what its source marks on it. @typedef {{ hpMul?: number, atkMul?: number, speedMul?: number, slot?: string, [key: string]: unknown }} SpawnMods */
/**
 * The data records read here, the fields this file reads (data/waves.json, factions.json, stages.json).
 * @typedef {{ motion?: string, start?: number[], end?: number[], [key: string]: unknown }} WaveRoute
 * @typedef {{ action?: unknown, key?: string, enemyKey?: string, time?: number, count?: number, interval?: number, routeIndex?: number,
 *   slot?: string, tag?: string | null, group?: unknown, [key: string]: unknown }} TemplateSpawn
 * @typedef {{ kind?: string, spawns?: TemplateSpawn[], routes?: WaveRoute[], [key: string]: unknown }} WaveTemplate
 * @typedef {{ type: string, key: string, weight?: number, firstHalf?: boolean, fly?: boolean, N?: unknown, E?: unknown, [key: string]: unknown }} TypeEntry
 * @typedef {{ weight?: number, active?: boolean, borrowed?: boolean, [key: string]: unknown }} StageRecord
 * @typedef {{ slot?: string, cls: string, fly: boolean }} Placeholder
 * @typedef {{ minReplacedEnemyCount?: number, maxReplacedEnemyCount?: number, maxLevelCnt?: number, firstHalfMaxRound?: number,
 *   specialEnemyNum?: number, fillType?: string, alwaysIncludedType?: string, placeholders?: Record<string, Placeholder>,
 *   beFactors?: { atk?: number, hp?: number, def?: number, res?: number }, [key: string]: unknown }} Generation
 */
/**
 * A round's wave as the bounties read it (buildNormalWave / buildBossWave / cardWave), and a bounty's card.
 * @typedef {{ index: number, key: string | null, tplKey: string, slot: string | null, time: number, count: number, tplCount: number,
 *   window: number, routeIndex: number, valid: boolean, server: boolean }} WaveAction
 * @typedef {{ templateId?: string | null, spawns?: SpawnSpec[], routes?: WaveRoute[], actions?: WaveAction[],
 *   raiders?: Raider[], [key: string]: unknown }} RoundWave
 * @typedef {{ enemyKey: string, count: number, host?: ReturnType<typeof hostAction> }} Raider a card's added enemies; `host`: the action they join and whose route they walk, else a bounty's
 * @typedef {{ enemyKey?: string, count?: number, coin?: number, payout?: string, [key: string]: unknown }} BountyCard
 */
/**
 * A round's enemy multipliers (GameData.enemyScale / leaderScale: `supplyHpMul` and `aspdAdd` only when the round has
 * them, `defMul` / `resMul` only when a custom 规则 match sets them).
 * @typedef {{ hpMul: number, atkMul: number, speedMul: number, supplyHpMul?: number, aspdAdd?: number, defMul?: number, resMul?: number }} ScaleMods
 */

const ACLOON = 'enemy_9012_acloon';
/** @type {Readonly<Record<string, { cls: string, fly: boolean }>>} */
const DEFAULT_PLACEHOLDERS = Object.freeze({
  N: { cls: 'normal', fly: false }, E: { cls: 'elite', fly: false }, S: { cls: 'special', fly: false },
  NF: { cls: 'normal', fly: true }, EF: { cls: 'elite', fly: true }, SF: { cls: 'special', fly: true },
});
const MIN_ACTION_INTERVAL_RATIO = 0.05;
/** 联防 timing (client `_CalculateActionPredelayConsiderUid`): owner offset ACTION_INTERVAL_FOR_UID, unit step cap
 * MAX_ACTION_INTERVAL_FOR_UID. */
const UNITE_OWNER_STEP = 0.5;
const UNITE_MAX_UNIT_STEP = 5;

/** Weighted pick of [id, weight] pairs with the rng. @template T @param {Rng} rng @param {Array<[T, unknown]>} pairs @returns {T | null} */
export function weightedPick(rng, pairs) {
  let total = 0;
  for (const [, w] of pairs) total += Math.max(0, Number(w) || 0);
  if (total <= 0) return pairs.length ? pairs[0][0] : null;
  let r = rng() * total;
  for (const [id, w] of pairs) { r -= Math.max(0, Number(w) || 0); if (r < 0) return id; }
  return pairs[pairs.length - 1][0];
}

/** C# Math.Round(double): banker's rounding (half to even). @param {number} x */
export function roundHalfEven(x) {
  const f = Math.floor(x);
  const d = x - f;
  if (d === 0.5) return f % 2 === 0 ? f : f + 1;
  return Math.floor(x + 0.5);
}

/** @param {GameData} gd @returns {Generation} */
const gen = (gd) => (gd.factions.generation && typeof gd.factions.generation === 'object' ? gd.factions.generation : {});

/** @param {unknown} v @param {number} d @returns {number} v when it is an integer, else d */
const whole = (v, d) => (Number.isInteger(v) ? /** @type {number} */ (v) : d);

/** Official movement class of an enemy key (randomEnemyAttributeDict.isFlyEnemy, else its motion). @param {GameData} gd @param {unknown} key @returns {boolean} */
export function isFlyKey(gd, key) {
  const e = gd.enemy(key);
  if (!e) return false;
  if (typeof e.isFlyEnemy === 'boolean') return e.isFlyEnemy;
  return !!(e.stats && e.stats.motion === 'FLY');
}

/** Official attribute power P(k) (float32), enemies.json `attrPower`; derived from the stats when absent. @param {GameData} gd @param {unknown} key @returns {number} */
export function attrPower(gd, key) {
  const e = gd.enemy(key);
  if (!e) return 0;
  if (typeof e.attrPower === 'number' && Number.isFinite(e.attrPower)) return e.attrPower;
  const s = e.stats || {};
  const f = Math.fround;
  const bf = gen(gd).beFactors || {};
  const n = (/** @type {unknown} */ v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  let p = f(f(f(n(s.atk) * (bf.atk ?? 5)) + f(n(s.maxHp) * (bf.hp ?? 1))) + f(n(s.def) * (bf.def ?? 3)));
  p = f(p + f((bf.res ?? 3) * n(s.res)));
  return p;
}

/** @param {GameData} gd @param {unknown} key */
const beFactor = (gd, key) => {
  const v = gd.enemy(key)?.beFactor;
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 1;
};

/**
 * Units a placeholder action of `n` template enemies becomes (client `_CalculateEnemyCountByBattleEffectiveness`):
 * clamp(roundHalfEven(f32(f32(f32(n·P(t))/f(t)) / f32(P(new)/f(new)))), min, max).
 * @param {GameData} gd @param {string} tplKey @param {number} n @param {string} newKey
 */
export function replacedCount(gd, tplKey, n, newKey) {
  const g = gen(gd);
  const min = whole(g.minReplacedEnemyCount, 1);
  const max = whole(g.maxReplacedEnemyCount, 5);
  const f = Math.fround;
  const origin = f(f(n * attrPower(gd, tplKey)) / beFactor(gd, tplKey));
  const unit = f(attrPower(gd, newKey) / beFactor(gd, newKey));
  if (!(unit > 0)) return 0; // the client's `unit == 0` branch: 0 units, no clamp
  const ratio = f(origin / unit);
  return Math.max(min, Math.min(max, roundHalfEven(ratio)));
}

/**
 * Placeholder key → { slot, cls, fly } (factions.generation.placeholders, else built from templateSlots).
 * @param {GameData} gd @returns {Record<string, { slot?: string, cls: string, fly: boolean }>}
 */
function placeholderMap(gd) {
  const g = gen(gd);
  if (g.placeholders && typeof g.placeholders === 'object') return g.placeholders;
  /** @type {Record<string, { slot: string, cls: string, fly: boolean }>} */
  const out = {};
  const ts = gd.factions.templateSlots && typeof gd.factions.templateSlots === 'object' ? gd.factions.templateSlots : {};
  for (const [slot, key] of Object.entries(ts)) if (DEFAULT_PLACEHOLDERS[slot]) out[key] = { slot, ...DEFAULT_PLACEHOLDERS[slot] };
  return out;
}

/** @param {GameData} gd */
const firstHalfMax = (gd) => posIntOr(gen(gd).firstHalfMaxRound, Math.floor(posIntOr(gen(gd).maxLevelCnt, 15) / 2));

/** The special entry list (factions.json entries) sorted by key. @param {GameData} gd @returns {TypeEntry[]} */
function entryList(gd) {
  const e = gd.factions.entries && typeof gd.factions.entries === 'object' ? Object.values(gd.factions.entries) : [];
  return e.filter((x) => x && typeof x.key === 'string').sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/**
 * The round pick of a type (client `_GenerateRandomEnemyData`): weighted entry of that type and half whose SPECIAL key
 * is allowed in the mode, plus a random attached normal / elite key (never filtered by the mode).
 * @param {GameData} gd @param {Rng} rng @param {string | null} type @param {number} round
 * @returns {null | { round: number, type: string, key: string, normal: string|null, elite: string|null, fly: boolean, firstHalf: boolean }}
 */
export function pickRoundEntry(gd, rng, type, round) {
  const half = round <= firstHalfMax(gd);
  /** @param {TypeEntry} e */
  const ok = (e) => e.type === type && !!e.firstHalf === half && e.key !== ACLOON && !!gd.enemy(e.key) && !gd.inactiveEnemies.has(e.key);
  let cands = entryList(gd).filter(ok);
  // no candidate: no pick for the round — its placeholder actions are not spawned (templateSpawns); the client logs
  // "No template enemy for {type} in {round}" (_GenerateRandomEnemyData) and draws nothing else
  if (!cands.length) return null;
  const idx = weightedPick(rng, cands.map((e, i) => [i, e.weight ?? 1]));
  const e = cands[Number(idx) || 0];
  /** @param {unknown} list @returns {string | null} */
  const pickKey = (list) => {
    const keys = (Array.isArray(list) ? list : []).map((x) => (typeof x === 'string' ? x : x && x.key)).filter((k) => typeof k === 'string' && gd.enemy(k) && k !== ACLOON);
    return keys.length ? keys[Math.floor(rng() * keys.length)] : null;
  };
  return { round, type: e.type, key: e.key, normal: pickKey(e.N), elite: pickKey(e.E), fly: typeof e.fly === 'boolean' ? e.fly : isFlyKey(gd, e.key), firstHalf: half };
}

/** Round type schedule: each chosen type × its slot count, filled with SPECIAL to maxLevelCnt, shuffled. @param {GameData} gd @param {Rng} rng @param {string[]} factions */
export function makeTypeSchedule(gd, rng, factions) {
  const g = gen(gd);
  const max = posIntOr(g.maxLevelCnt, 15);
  const fill = typeof g.fillType === 'string' ? g.fillType : (typeof g.alwaysIncludedType === 'string' ? g.alwaysIncludedType : 'SPECIAL');
  const types = gd.factions.types && typeof gd.factions.types === 'object' ? gd.factions.types : {};
  const slots = [];
  for (const t of factions) {
    const n = posIntOr(types[t]?.count, 3);
    for (let i = 0; i < n && slots.length < max; i++) slots.push(t);
  }
  while (slots.length < max) slots.push(fill);
  rng.shuffle(slots);
  return slots;
}

/** @param {Rng} rng */
function scheduleRng(rng) {
  const seed = typeof rng.state === 'function' ? deriveSeed(rng.state(), 'waves:schedule') : Math.floor(rng() * 4294967296);
  return createRng(seed);
}

/**
 * @param {import('./gamedata.js').GameData} gd
 * @param {ReturnType<typeof import('../sim/rng.js').createRng>} rng
 * @returns {{ stageId: string|null, factions: string[], bossId: string|null, hiddenBossId: string|null, typeSlots: string[], picks: Array<RoundPick | null> }}
 *   `factions` also carries the schedule as a non-enumerable `schedule` property ({ typeSlots, picks }), so callers
 *   that keep only the factions array (Match: buildNormalWave(gd, rng, this.factions, r)) get the official rounds.
 */
export function setupMatchWaves(gd, rng) {
  // stage
  // a custom ruleset may add the 上半 stages the sim has (customStagePool: 战场#06, inactive this season, at 战场#01's
  // weight) and leaves its banned stages out (one stays: keepUnbanned) — one weighted pick either way
  // another season's stages it borrows (stages.extra, shared/seasonBorrow.js: in the data as `borrowed`) at the weight
  // of the heaviest of the mode's own [ASSUMED·자료 없음: the official game never drew two seasons' fields together; both
  // weigh theirs 50]
  const stageIds = customStagePool(gd.mode.stages, gd.custom, (id) => { const s = gd.stage(id); return !!s && !s.borrowed; });
  const added = new Set(CUSTOM_FIRST_HALF_STAGES);
  const ownWeight = () => Math.max(0, ...(Array.isArray(gd.mode.stages) ? gd.mode.stages : []).map((/** @type {string} */ id) => Number(gd.stage(id)?.weight) || 0));
  /** @param {string} id @param {StageRecord} s the stage record */
  const weightOf = (id, s) => (s.borrowed ? (gd.custom?.stages?.extra?.includes(id) ? ownWeight() : 0)
    : s.active !== false && Number(s.weight) > 0 ? Number(s.weight)
    : added.has(id) && gd.custom?.stages?.firstHalf ? Number(gd.stage(CUSTOM_FIRST_HALF_WEIGHT_OF)?.weight) || 0 : 0);
  const stagePairs = keepUnbanned(stageIds.map((id) => /** @type {[string, StageRecord | null]} */ ([id, gd.stage(id)])).filter(([id, s]) => s && weightOf(id, s) > 0).map(([id, s]) => /** @type {[string, number]} */ ([id, weightOf(id, /** @type {StageRecord} */ (s))])), ([id]) => id, gd.custom?.stages?.ban);
  let stageId = stagePairs.length ? weightedPick(rng, stagePairs) : null;
  if (!stageId) {
    const any = Object.keys(gd.raw.stages || {}).filter((id) => gd.stage(id) && /** @type {StageRecord} */ (gd.stage(id)).active);
    stageId = any.length ? any.sort()[0] : null;
  }
  // factions
  const types = gd.factions.types && typeof gd.factions.types === 'object' ? gd.factions.types : {};
  const n = whole(gen(gd).specialEnemyNum, 3);
  const random = Object.values(types).filter((t) => t && t.involveRandom && !t.borrowed).map((t) => t.type).sort();
  // a custom ruleset's 特训敌人 settings (types.count / types.pick: shared/ruleset.js customEnemyTypes) pick from the
  // same list — and the other seasons' types it borrows ('allow' / 'force': shared/seasonBorrow.js) — with the same
  // rng; without them the official draw below runs as it always did
  const borrowed = Object.values(types).filter((t) => t && t.borrowed && t.involveRandom).map((t) => t.type).sort();
  const custom = customEnemyTypes(random, n, gd.custom, (list) => rng.shuffle(list), borrowed);
  let chosen = custom;
  if (!chosen) {
    const shuffled = random.slice();
    rng.shuffle(shuffled);
    chosen = shuffled.slice(0, Math.min(n, shuffled.length));
  }
  const factions = chosen.slice().sort((a, b) => (types[a]?.sortId ?? 9) - (types[b]?.sortId ?? 9));
  // bosses
  const bw = gd.bossWeights(false);
  const bossId = bw.length ? weightedPick(rng, bw) : null;
  const hw = gd.bossWeights(true);
  const hiddenBossId = hw.length && gd.hiddenRound ? weightedPick(rng, hw) : null;
  // the 15-round schedule and picks (own rng stream derived from the setup rng's state: the draws above and whatever
  // the caller draws next from `rng` are unchanged)
  const srng = scheduleRng(rng);
  const typeSlots = makeTypeSchedule(gd, srng, chosen);
  /** @type {Array<RoundPick | null>} */
  const picks = [null];
  for (let r = 1; r <= typeSlots.length; r++) picks.push(pickRoundEntry(gd, srng, typeSlots[r - 1], r));
  Object.defineProperty(factions, 'schedule', { value: Object.freeze({ typeSlots: typeSlots.slice(), picks }), enumerable: false });
  return { stageId, factions, bossId, hiddenBossId, typeSlots, picks };
}

/**
 * The pick of round r: from a setup object ({ picks }), a factions array carrying the hidden schedule, or — for a plain
 * factions array (tools, tests) — drawn now: the round's type from the schedule's marginal distribution (each faction
 * 3 of 15 slots, SPECIAL the rest), then its entry.
 * @param {GameData} gd @param {Rng} rng @param {WaveFactions} factionsOrSetup @param {number} round
 * @returns {RoundPick | null}
 */
export function roundPick(gd, rng, factionsOrSetup, round) {
  const src = factionsOrSetup;
  // setupMatchWaves' factions array carries the schedule as a property: the casts keep it past Array.isArray
  const picks = src && !Array.isArray(src) && Array.isArray(src.picks) ? src.picks : (src && /** @type {WaveFactions} */ (src).schedule && Array.isArray(/** @type {WaveFactions} */ (src).schedule.picks) ? /** @type {WaveFactions} */ (src).schedule.picks : null);
  // a custom round plan's round takes its source round's pick (GameData.srcRound)
  if (picks) return picks[gd.srcRound ? gd.srcRound(round) : round] ?? null;
  const factions = Array.isArray(src) ? src : (src && Array.isArray(src.factions) ? src.factions : []);
  const g = gen(gd);
  const types = gd.factions.types && typeof gd.factions.types === 'object' ? gd.factions.types : {};
  const max = posIntOr(g.maxLevelCnt, 15);
  /** @type {Array<[string, number]>} */
  const pairs = factions.map((/** @type {string} */ t) => [t, posIntOr(types[t]?.count, 3)]);
  const used = pairs.reduce((s, [, w]) => s + w, 0);
  pairs.push([typeof g.fillType === 'string' ? g.fillType : 'SPECIAL', Math.max(1, max - used)]);
  return pickRoundEntry(gd, rng, weightedPick(rng, pairs), round);
}

/** Enemy scale mods for round r (bosses excluded by the caller: leaderMods). @param {GameData} gd @param {number} r */
function scaleFor(gd, r) {
  return gd.enemyScale(r);
}

/**
 * The spawn mods of a round's scale for a non-leader enemy: HP / ATK / speed, plus `supplyHpMul` / `aspdAdd` when the
 * round has them and `defMul` / `resMul` when a custom 规则 match sets them (GameData.enemyScale).
 * @param {ScaleMods} scale
 */
export function roundMods(scale) {
  /** @type {ScaleMods} */
  const m = { hpMul: scale.hpMul, atkMul: scale.atkMul, speedMul: scale.speedMul };
  if (scale.supplyHpMul != null) m.supplyHpMul = scale.supplyHpMul;
  if (scale.aspdAdd != null) m.aspdAdd = scale.aspdAdd;
  if (scale.defMul != null) m.defMul = scale.defMul;
  if (scale.resMul != null) m.resMul = scale.resMul;
  return m;
}

/**
 * The spawn mods of a leader (tag 'boss') in round r: the round's ATK / speed / added attack speed but not its HP (the
 * shared pool; the round's effects reach it like any enemy, an added attack speed too) —
 * GameData.leaderScale, which a custom 规则 match shapes with its 敌方领袖 percents (DEF / RES only when it sets them).
 * @param {GameData} gd @param {number} r
 */
export function leaderMods(gd, r) {
  const s = /** @type {ScaleMods} */ (gd.leaderScale(r));
  /** @type {{ atkMul: number, speedMul: number, aspdAdd?: number, defMul?: number, resMul?: number }} */
  const m = { atkMul: s.atkMul, speedMul: s.speedMul };
  if (s.aspdAdd != null) m.aspdAdd = s.aspdAdd;
  if (s.defMul != null) m.defMul = s.defMul;
  if (s.resMul != null) m.resMul = s.resMul;
  return m;
}

/** Slot class of an enemy that has no placeholder slot (literal template keys, bounty adds). @param {GameData} gd @param {unknown} enemyKey */
function classOf(gd, enemyKey) {
  const e = gd.enemy(enemyKey);
  const fly = isFlyKey(gd, enemyKey);
  const elite = !!(e && e.rank === 'ELITE');
  if (fly) return elite ? 'EF' : 'NF';
  return elite ? 'E' : 'N';
}

/** 'upper' | 'lower' preview zone of a route start: shared/constants.js gateOf (鸭爵's lane rule reads it too, upstream #839). */
export { gateOf };

const isLeaderTemplate = (/** @type {WaveTemplate | null} */ tpl) => !!tpl && (tpl.kind === 'boss' || tpl.kind === 'hidden');

/**
 * @param {GameData} gd @param {string} key @param {WaveRoute | null | undefined} route
 * @param {boolean} [boss] @param {boolean} [leader] @returns {SpawnPreview}
 */
function previewInfo(gd, key, route, boss = false, leader = undefined) {
  const e = gd.enemy(key);
  const start = route && Array.isArray(route.start) ? route.start.slice(0, 2) : null;
  return { gate: gateOf(start, leader), start, fly: isFlyKey(gd, key), elite: !!(e && e.rank && e.rank !== 'NORMAL'), boss };
}

/**
 * The actions of a template with the round pick applied.
 * @returns {{ spawns: SpawnSpec[], actions: WaveAction[] }} actions[i] = { index, key, tplKey, slot, time, count, tplCount, window, routeIndex, valid,
 *   server } (`server` = client ShouldActionUpToServer: valid, not the leader, no random spawn group)
 * @param {GameData} gd @param {WaveTemplate} tpl the wave template @param {number} round @param {RoundPick | null} pick
 */
function templateSpawns(gd, tpl, round, pick) {
  const scale = scaleFor(gd, round);
  const lead = leaderMods(gd, round);
  const ph = placeholderMap(gd);
  const routes = Array.isArray(tpl.routes) ? tpl.routes : [];
  const leader = isLeaderTemplate(tpl);
  /** @type {SpawnSpec[]} */
  const spawns = [];
  /** @type {WaveAction[]} */
  const actions = [];
  const list = Array.isArray(tpl.spawns) ? tpl.spawns : [];
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (!s || (s.action && String(s.action).toUpperCase() !== 'SPAWN')) continue;
    const key0 = s.key ?? s.enemyKey;
    if (typeof key0 !== 'string' || key0 === ACLOON) continue;
    const tag = s.tag ?? null;
    const isBoss = tag === 'boss';
    const isPart = tag === 'part';
    const n = Math.max(1, Math.min(50, whole(s.count, 1)));
    const interval = Math.max(0, Number(s.interval) || 0);
    const time = Math.max(0, Number(s.time) || 0);
    const routeIndex = whole(s.routeIndex, 0);
    const window = n * interval;
    let key = key0;
    let count = n;
    let step = interval;
    const p = !isBoss && !isPart ? ph[key0] : null;
    if (p) {
      // client _DoReplaceActionDataClient: a placeholder whose replacement fails is a template enemy left over →
      // isValid = false (not spawned, not sent, not previewed): no pick for the round, a picked key with no enemy data
      // (LogError), the other movement class, or 0 units (a picked key of power 0)
      const newKey = !pick ? null : p.cls === 'special' ? pick.key : p.cls === 'elite' ? pick.elite : pick.normal;
      const ok = typeof newKey === 'string' && !!gd.enemy(newKey) && isFlyKey(gd, newKey) === !!p.fly;
      count = ok ? replacedCount(gd, key0, n, newKey) : 0;
      if (!(count > 0)) {
        actions.push({ index: i, key: null, tplKey: key0, slot: p.slot ?? s.slot ?? null, time, count: 0, tplCount: n, window, routeIndex, valid: false, server: false });
        continue;
      }
      step = Math.max(window / count, MIN_ACTION_INTERVAL_RATIO * window);
      key = /** @type {string} */ (newKey); // count > 0 only when `ok`: a string key
    }
    if (!gd.enemy(key)) continue;
    const slot = s.slot || classOf(gd, key);
    /** @type {SpawnSpec} */
    const spec = {
      time,
      enemyKey: key,
      routeIndex,
      count,
      interval: count > 1 ? step : 0,
      // the round multipliers are ENEMY effects on every enemy but 炎佑 (aceffect_enemy_1–5 `enemy_attribute_mul`,
      // enemy_exclude = enemy_9012_acloon): leader parts take them all; the leader takes ATK / speed but not HP — its HP
      // is the server pool, "领袖单位于服务器的生命值加成不受上述加成影响" (PRTS 下半). `supplyHpMul` (roundMods) rides along for
      // the 器物 hit-count units, which 补给线 / 补给线II leave out (archetypes.js `times`; also a 频次 enemy's death spawn)
      mods: isBoss ? { ...lead, slot } : { ...roundMods(scale), slot },
      actionIndex: i,
      preview: previewInfo(gd, key, routes[routeIndex], isBoss, leader),
    };
    if (tag) spec.tag = tag;
    if (s.unharmful || isPart) spec.countInTotal = false;
    spawns.push(spec);
    // client ShouldActionUpToServer: valid, not the leader, no randomSpawnGroupKey — only those units are in the list a
    // bounty is inserted into (the others spawn locally on their own timing)
    actions.push({ index: i, key, tplKey: key0, slot: s.slot ?? null, time, count, tplCount: n, window, routeIndex, valid: true, server: !isBoss && !s.group });
  }
  return { spawns, actions };
}

/** @param {GameData} gd @param {RoundPick | null} pick */
function entriesView(gd, pick) {
  if (!pick) return { ground: null, fly: null };
  const e = gd.factions.entries && gd.factions.entries[pick.key];
  const view = e ? { ...e, pick } : { key: pick.key, type: pick.type, firstHalf: pick.firstHalf, pick };
  return pick.fly ? { ground: null, fly: view } : { ground: view, fly: null };
}

/**
 * Shared composition of a normal round.
 * @param {GameData} gd @param {Rng} rng
 * @param {WaveFactions} factions setupMatchWaves().factions (carries the schedule), the setup object, or a plain
 *   factions array (the round's type is then drawn with `rng`)
 * @param {number} round
 * @returns {{ templateId: string|null, spawns: SpawnSpec[], routes: WaveRoute[], extraRoutes: WaveRoute[], timeLimit: number,
 *   overrides: object, pick: RoundPick|null, entries: { ground: object|null, fly: object|null }, actions: WaveAction[] }}
 */
export function buildNormalWave(gd, rng, factions, round) {
  const rc = gd.roundCfg(round);
  const templateId = rc && typeof rc.template === 'string' ? rc.template : null;
  const tpl = templateId ? gd.wave(templateId) : null;
  const timeLimit = gd.combatTimeLimit(round);
  if (!tpl) return { templateId, spawns: [], routes: [], extraRoutes: [], timeLimit, overrides: {}, pick: null, entries: { ground: null, fly: null }, actions: [] };
  const pick = roundPick(gd, rng, factions, round);
  const { spawns, actions } = templateSpawns(gd, tpl, round, pick);
  return {
    templateId,
    spawns,
    routes: Array.isArray(tpl.routes) ? tpl.routes : [],
    extraRoutes: Array.isArray(tpl.extraRoutes) ? tpl.extraRoutes : [],
    timeLimit,
    overrides: tpl.overrides && typeof tpl.overrides === 'object' ? tpl.overrides : {},
    pick,
    entries: entriesView(gd, pick),
    actions,
  };
}

/**
 * Boss / hidden round template for one boss field; escorts follow the pick of the round's own slot.
 * @param {GameData} gd @param {Rng} rng @param {WaveFactions} factions @param {number} round
 * @param {{ bossId: string | null, solo: boolean }} opts solo → `_s` template (lone player or solo mode)
 */
export function buildBossWave(gd, rng, factions, round, { bossId, solo }) {
  const rc = gd.roundCfg(round);
  const map = rc && rc.bossTemplates && typeof rc.bossTemplates === 'object' ? rc.bossTemplates : {};
  let templateId = typeof map[/** @type {string} */ (bossId)] === 'string' ? map[/** @type {string} */ (bossId)] : null;
  if (!templateId) {
    const first = Object.values(map).find((v) => typeof v === 'string');
    templateId = first || null;
  }
  if (templateId && solo && !/_s$/.test(templateId) && gd.wave(`${templateId}_s`)) templateId = `${templateId}_s`;
  if (templateId && !solo && /_s$/.test(templateId) && gd.wave(templateId.replace(/_s$/, ''))) templateId = templateId.replace(/_s$/, '');
  const tpl = templateId ? gd.wave(templateId) : null;
  if (!tpl) return { templateId, spawns: [], routes: [], extraRoutes: [], timeLimit: Infinity, overrides: {}, pick: null, entries: { ground: null, fly: null }, actions: [] };
  const pick = roundPick(gd, rng, factions, round);
  const { spawns, actions } = templateSpawns(gd, tpl, round, pick);
  return {
    templateId,
    spawns,
    routes: Array.isArray(tpl.routes) ? tpl.routes : [],
    extraRoutes: Array.isArray(tpl.extraRoutes) ? tpl.extraRoutes : [],
    timeLimit: Infinity,
    overrides: tpl.overrides && typeof tpl.overrides === 'object' ? tpl.overrides : {},
    pick,
    entries: entriesView(gd, pick),
    actions,
  };
}

/**
 * Route index of the first template route with the requested motion (fallback 0). `side` ('L' | 'R') prefers a route
 * that ends on that player's half of a boss field (pair templates route to both goals).
 * @param {WaveRoute[]} routes @param {boolean} fly @param {'L' | 'R' | null} [side]
 */
export function routeByMotion(routes, fly, side = null) {
  /** @param {WaveRoute | null} r */
  const ok = (r) => r && (fly ? r.motion === 'FLY' : r.motion !== 'FLY' && r.motion !== 'E_NUM');
  if (side === 'L' || side === 'R') {
    const j = routes.findIndex((r) => ok(r) && Array.isArray(r.end) && bossHalfOf(r.end[1]) === side);
    if (j >= 0) return j;
  }
  const i = routes.findIndex(ok);
  return i >= 0 ? i : 0;
}

/**
 * The route of an enemy that joins a wave: its host action's (hostAction), or the first of its motion — on the player's
 * `side` of a boss field — when the host's is not one.
 * @param {WaveRoute[]} routes @param {{ routeIndex?: unknown } | null | undefined} host @param {boolean} fly @param {'L' | 'R' | null} [side]
 */
function addedRoute(routes, host, fly, side = null) {
  const at = host && Number.isInteger(host.routeIndex) ? /** @type {number} */ (host.routeIndex) : -1;
  const r = routes[at];
  const motionOk = r && (fly ? r.motion === 'FLY' : r.motion !== 'FLY' && r.motion !== 'E_NUM');
  const sideOk = !(side === 'L' || side === 'R') || (r && Array.isArray(r.end) && bossHalfOf(r.end[1]) === side);
  return motionOk && sideOk ? at : routeByMotion(routes, fly, side);
}

/**
 * The template action an added enemy joins (client `_GetSpEnemyActionData`): the first SPAWN action of the round's
 * ORIGINAL template whose key is the normal placeholder of the enemy's movement class (`templateEnemyNormal` /
 * `…NormalFly`; tokens `templateEnemyToken` / `…TokenFly`), else the first SPAWN action.
 * @param {GameData} gd @param {RoundWave | null} wave @param {{ fly: boolean, token?: boolean }} opts
 */
function hostAction(gd, wave, { fly, token = false }) {
  const tpl = wave && wave.templateId ? gd.wave(wave.templateId) : null;
  const list = tpl && Array.isArray(tpl.spawns) ? tpl.spawns : [];
  const ts = gd.factions.templateSlots || {};
  const want = token ? ts[fly ? 'TF' : 'T'] : ts[fly ? 'NF' : 'N'];
  let first = -1;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (!s || (s.action && String(s.action).toUpperCase() !== 'SPAWN')) continue;
    if (first < 0) first = i;
    if ((s.key ?? s.enemyKey) === want) return { index: i, s };
  }
  return first >= 0 ? { index: first, s: list[first] } : null;
}

/** Is the `i`-th action (from 0) one of the `share` of them a card changes, spread evenly? @param {number} i @param {number} share */
const inShare = (i, share) => Math.floor((i + 1) * share) > Math.floor(i * share);

/** The HP of a wave's enemies by the official table, without the tokens. @param {GameData} gd @param {{ spawns: readonly { enemyKey: string, count: number, tag?: string | null }[] }} wave */
const waveHp = (gd, { spawns }) => spawns.reduce((n, s) => n + (s.tag ? 0 : (gd.enemy(s.enemyKey)?.stats?.maxHp ?? 0) * s.count), 0);

/**
 * A normal round's wave as a player's 临界 card changes it (feat, shared/ascensionCards.js; docs/rules/sim.md 「임계 세
 * 회차의 카드」): the wave itself when the card leaves it as it is (赋予 — grantSpawns —, or nothing to change), else a copy — the wave is
 * shared by the players and is never edited. Only the placeholder actions change (R1's literal enemies and the tokens stay), and an
 * action keeps its window: its units are spread over it as templateSpawns does.
 *   count  the `share` of the actions that have room, spread evenly in the wave's order (¾ = all but the first of every
 *          four), +`add` units each, up to the most the count formula gives (generation.maxReplacedEnemyCount); a round of a
 *          type of `inType` plays that share (ruleInRound)
 *   elite  the `share` of the normal actions, spread evenly in the wave's order (½ = every second one), spawns the round's
 *          elite of the same motion; `keep`: no fewer units than the action had, in a wave whose HP stays within KEEP_HP_CAP
 *          of what it was (waveHp), else by the count formula; `chain`: every elite action spawns the special.
 *          A 折射 or 元素 round and those of `at` play the weaker rule of ruleInRound. Without `chain`, a round whose normal and elite enemies are
 *          one has nothing to replace: ONE_KIND_COUNT's share of the normal actions gets units instead (maintainer decision
 *          2026-12-26)
 *   raid   `swap`: `count` normal actions of the enemy's motion, spread evenly in the order they come (one: the middle
 *          one, the later of two; maintainer decision 2026-12-28), spawn it; in a wave without one — every
 *          enemy of a round flies when its 特训敌人 does — a walker takes the place of flying ones, at their time, on the
 *          ground route an added walker takes (addedRoute; maintainer decision 2026-12-26);
 *          `add`: `raiders`, inserted by bountyPlan like a bounty's units; `spots`: among the units of other actions instead
 *          of a bounty's — of every placeholder action of the enemy's motion in the order they come, 0.5 the middle one, 1
 *          the last (maintainer decision 2026-12-29); a wave without one: the flying ones', on the ground route an added walker takes
 * [ASSUMED·자료 없음: the cards are not the official game's — what was measured is what plays]
 * @template {ReturnType<typeof buildNormalWave>} W
 * @param {GameData} gd @param {W} wave @param {EnemyCard['rule'] | null | undefined} cardRule
 * @param {(route: WaveRoute | null | undefined) => boolean} [onRoute] only the actions of such a route (escortWave)
 * @returns {W & { raiders?: Raider[] }}
 */
export function cardWave(gd, wave, cardRule, onRoute = () => true) {
  const { pick } = wave;
  const rule = cardRule && ruleInRound(cardRule, pick);
  if (!rule || rule.kind === 'grant') return wave;
  if (rule.kind === 'raid' && !gd.enemy(rule.enemy)) return wave;
  if (rule.kind === 'raid' && rule.mode === 'add' && !rule.spots) return { ...wave, raiders: [{ enemyKey: rule.enemy, count: rule.count }] };
  const ph = placeholderMap(gd);
  const acts = new Map(wave.actions.map((a) => [a.index, a]));
  const slots = wave.spawns.flatMap((spec, at) => {
    const act = acts.get(spec.actionIndex ?? -1);
    const p = act && !spec.tag ? ph[act.tplKey] : null;
    return act && p && onRoute(wave.routes[spec.routeIndex]) ? [{ at, spec, act, cls: p.cls }] : [];
  });
  const spawns = wave.spawns.slice();
  const actions = wave.actions.slice();
  // `preview.added` / `preview.swapped`: what the card did to the action, for the enemy preview only (previewOf)
  /** @param {typeof slots[number]} slot @param {string} key @param {number} count @param {number} [routeIndex] */
  const put = ({ at, spec, act }, key, count, routeIndex = spec.routeIndex) => {
    const interval = count > 1 ? Math.max(act.window / count, MIN_ACTION_INTERVAL_RATIO * act.window) : 0;
    const mark = key === spec.enemyKey ? { added: count - spec.count } : { swapped: true };
    spawns[at] = { ...spec, enemyKey: key, count, interval, routeIndex, preview: { ...previewInfo(gd, key, wave.routes[routeIndex]), ...mark } };
    actions[actions.indexOf(act)] = { ...act, key, count, routeIndex };
  };
  const max = posIntOr(gen(gd).maxReplacedEnemyCount, 5);
  /** `share` of the actions of `list` that have room, spread evenly, `add` units more. @param {typeof slots} list @param {{ add: number, share: number }} more */
  const grow = (list, { add, share }) => list.filter((s) => s.spec.count < max)
    .forEach((s, i) => { if (inShare(i, share)) put(s, s.spec.enemyKey, Math.min(max, s.spec.count + add)); });
  if (rule.kind === 'count') grow(slots, rule);
  else if (rule.kind === 'elite' && !rule.chain && pick && pick.normal === pick.elite) grow(slots.filter((s) => s.cls === 'normal'), ONE_KIND_COUNT);
  else if (rule.kind === 'raid') {
    const fly = isFlyKey(gd, rule.enemy);
    /** The actions of `list` it may join, in time: those of its motion, any of a wave without one. @param {typeof slots} list */
    const joinable = (list) => {
      const same = list.filter((s) => isFlyKey(gd, s.spec.enemyKey) === fly);
      // a template lists its actions in no order of time: by the list, the middle one is the first to come in rounds 4–7
      return { own: (same.length ? same : list.slice()).sort((a, b) => a.spec.time - b.spec.time),
        other: same.length ? undefined : addedRoute(wave.routes, hostAction(gd, wave, { fly })?.s, fly) };
    };
    if (rule.mode === 'add') {
      const { own, other } = joinable(slots), list = gd.wave(wave.templateId)?.spawns ?? [];
      if (!own.length) return { ...wave, raiders: [{ enemyKey: rule.enemy, count: rule.count }] };
      return { ...wave, raiders: (rule.spots ?? []).map(([at, count]) => {
        const { index } = own[Math.min(own.length - 1, Math.floor(at * own.length))].act, s = list[index];
        return { enemyKey: rule.enemy, count, host: { index, s: other === undefined ? s : { ...s, routeIndex: other } } };
      }) };
    }
    const { own, other } = joinable(slots.filter((s) => s.cls === 'normal'));
    /** The `i`-th of `n` actions spread evenly in time. @param {number} i @param {number} n */
    const nth = (i, n) => own[Math.floor(((i + 0.5) * own.length) / n)];
    const n = Math.min(rule.count, own.length);
    for (let i = 0; i < n; i++) {
      const s = nth(i, n);
      const count = replacedCount(gd, s.act.tplKey, s.act.tplCount, rule.enemy);
      if (count > 0) put(s, rule.enemy, count, other);
    }
  } else {
    let normals = 0;
    for (const s of slots) {
      let to = null;
      if (s.cls === 'normal') {
        if (inShare(normals++, rule.share)) to = pick?.elite;
      } else if (s.cls === 'elite' && rule.chain) to = pick?.key;
      if (!to || to === s.spec.enemyKey || !gd.enemy(to) || isFlyKey(gd, to) !== isFlyKey(gd, s.spec.enemyKey)) continue;
      const count = replacedCount(gd, s.act.tplKey, s.act.tplCount, to);
      if (count > 0) put(s, to, rule.keep ? Math.max(count, s.spec.count) : count);
    }
  }
  const out = { ...wave, spawns, actions };
  if (rule.kind === 'elite' && rule.keep && waveHp(gd, out) > KEEP_HP_CAP * waveHp(gd, wave)) return cardWave(gd, wave, { ...rule, keep: false }, onRoute);
  return out;
}

/**
 * Bounty spawns for one player's battle (悬赏 / 战术特训 / 教鞭 / “神秘顾客”): kill bounties pay the killer (Battle
 * bounty), perfect bounties are paid by the match at settlement. No bounty-specific stat change (the solo 70 % is the
 * global base already in enemyScale). Client timing (`GenerateSelfBattleEnemyData` → `_GetSpEnemyActionData` →
 * `_InsertSpActionToNormal` → `_CalculateActionPredelay`, decoded): every bounty unit joins the ORIGINAL template's
 * first `lrsldr` (walker) / `yokai` (flyer) action (else action 0); the n bounty units of a host action are INSERTED
 * among its own n' units — unit i at index floor((i+1)·len/(n+1)), len = the list length so far — (the bounty list
 * alone when the host spawns nothing, e.g. a walker bounty in a FLY round), then the whole list is spread over the
 * action window: unit j at preDelay + j·max(W/total, 0.05·W). Returned here: the bounty specs only (a bounty's
 * consecutive units share a spec); the host action's own units are NOT re-timed — `withBounties` gives the exact
 * combined list. Bounties of several battles (`rounds` > 1: "接下来两场作战", and the multi-round cards, which last
 * choices.js MULTI_ROUND_BOUNTY_BATTLES) spawn in every battle of the player while they last — the Final Assault and the
 * Hidden Core included (`side`: the player's half of the boss field, see routeByMotion). A 临界 card's own units
 * (`wave.raiders`, cardWave) are inserted the same way after them, as plain units of the wave: no bounty, tag or mark.
 * @param {import('./gamedata.js').GameData} gd @param {number} round @param {RoundWave} wave the round's wave
 * @param {Array<{ id: string, card: BountyCard }>} bounties
 * @param {string} playerId @param {{ solo?: boolean, side?: 'L'|'R'|null }} [opts]
 */
export function bountySpawns(gd, round, wave, bounties, playerId, { solo = false, side = null } = {}) { // eslint-disable-line no-unused-vars
  return bountyPlan(gd, round, wave, bounties, playerId, side).specs;
}

/** Runs of consecutive equal markers: [{ v, start, len }]. @template T @param {T[]} list */
function runsOf(list) {
  /** @type {Array<{ v: T, start: number, len: number }>} */
  const out = [];
  for (let j = 0; j < list.length; j++) {
    const last = out[out.length - 1];
    if (last && last.v === list[j]) last.len++;
    else out.push({ v: list[j], start: j, len: 1 });
  }
  return out;
}

/**
 * @param {GameData} gd @param {number} round @param {RoundWave} wave
 * @param {Array<{ id: string, card: BountyCard }>} bounties @param {string} playerId @param {'L' | 'R' | null} side
 */
function bountyPlan(gd, round, wave, bounties, playerId, side) {
  const scale = scaleFor(gd, round);
  const routes = (wave && wave.routes) || [];
  const acts = wave?.actions ?? [];
  const leader = isLeaderTemplate(wave && wave.templateId ? gd.wave(wave.templateId) : null);
  const groups = new Map(); // host action index → { host, items: [{ b, c, fly, at, count }] } (b.id null: a card's raider)
  const raiders = (Array.isArray(wave?.raiders) ? wave.raiders : []).map((card) => ({ id: null, card, host: card.host }));
  for (const b of [...(bounties || []), ...raiders]) {
    /** @type {BountyCard} */
    const c = b && b.card ? b.card : {};
    if (!gd.enemy(c.enemyKey)) continue;
    const fly = isFlyKey(gd, c.enemyKey);
    const own = 'host' in b ? b.host : null;
    const host = own ?? hostAction(gd, wave, { fly });
    const key = host ? host.index : -1;
    if (!groups.has(key)) groups.set(key, { host, items: [] });
    groups.get(key).items.push({ b, c, fly, at: own?.s.routeIndex, count: Math.max(1, Math.min(20, whole(c.count, 1))) });
  }
  /** @type {SpawnSpec[]} */
  const specs = [];
  const retime = new Map(); // host action index → { time, step, ownRuns: [{ start, len }] }
  const OWN = 0;
  for (const { host, items } of groups.values()) {
    const hs = host ? host.s : null;
    const time = hs ? Math.max(0, Number(hs.time) || 0) : 4;
    const window = hs ? Math.max(1, whole(hs.count, 1)) * Math.max(0, Number(hs.interval) || 0) : 0;
    const act = host ? acts.find((a) => a.index === host.index) : null;
    // the host's own units: only a server-sent action has any (a leader / random-group / invalid host spawns the
    // bounty list alone over its window — client _InsertSpActionToNormal finds no normal list for it)
    const own = act && act.valid && act.server !== false ? act.count : 0;
    const sp = [];
    for (const it of items) for (let k = 0; k < it.count; k++) sp.push(it);
    // _InsertSpActionToNormal: insert the bounty units among the action's own units (list.Insert(FloorToInt(...)))
    let list;
    if (own > 0) {
      list = new Array(own).fill(OWN);
      for (let i = 0; i < sp.length; i++) list.splice(Math.floor(((i + 1) * list.length) / (sp.length + 1)), 0, sp[i]);
    } else {
      list = sp.slice();
    }
    const step = window > 0 ? Math.max(window / list.length, MIN_ACTION_INTERVAL_RATIO * window) : 0;
    const runs = runsOf(list);
    if (host && own > 0) retime.set(host.index, { time, step, ownRuns: runs.filter((r) => r.v === OWN) });
    for (const run of runs) {
      if (run.v === OWN) continue;
      const { b, c, fly, at } = run.v;
      const routeIndex = at ?? addedRoute(routes, hs, fly, side);
      /** @type {SpawnSpec} */
      const spec = {
        time: time + run.start * step,
        enemyKey: c.enemyKey,
        routeIndex,
        count: run.len,
        interval: run.len > 1 ? step : 0,
        mods: { ...roundMods(scale), slot: classOf(gd, c.enemyKey), ...(b.id != null ? { bountyId: b.id } : {}) },
        ...(b.id != null ? { tag: 'bounty', ownerPlayerId: playerId } : {}),
        // a card's raiders are all added by it (previewOf `added`)
        preview: { ...previewInfo(gd, c.enemyKey, routes[routeIndex], false, leader), ...(b.id == null ? { added: run.len } : {}) },
      };
      if (host) spec.actionIndex = host.index;
      if (c.payout !== 'perfect' && Number(c.coin) > 0) spec.bounty = { coins: Math.trunc(c.coin), ownerPlayerId: playerId };
      specs.push(spec);
    }
  }
  return { specs, retime };
}

/** Whom a 赋予 card reaches: the spawn's slot class (`mods.slot`; a 悬赏 unit's is its own class). */
const GRANT_SLOTS = Object.freeze({ elite: ['E', 'EF'], eliteGround: ['E'], normalElite: ['N', 'NF', 'E', 'EF'], all: ['N', 'NF', 'E', 'EF', 'S', 'SF'] });

/**
 * Spawn specs with a 赋予 card's effect on the enemies it is for: `mods.grant` = the card's id, which the sim plays
 * (sim/content/enemies/grants.js) and a leak takes along into 联防. Unchanged for any other card. Run it on the finished list:
 * the bounties are in it, a “神秘顾客” swap (no slot) stays out.
 * @template {{ mods?: Record<string, unknown> }} S
 * @param {EnemyCard | null} card @param {S[]} specs @returns {S[]}
 */
export function grantSpawns(card, specs) {
  if (card?.rule.kind !== 'grant') return specs;
  const slots = GRANT_SLOTS[card.rule.who];
  return specs.map((s) => (slots.includes(/** @type {string} */ (s.mods?.slot)) ? { ...s, mods: { ...s.mods, grant: card.id } } : s));
}

/** @typedef {{ card: EnemyCard, side: 'L' | 'R' | null }} EscortCard a 临界 card on a boss field and its holder's half, null: the whole field */

/**
 * The half of a boss field a route crosses first. Every escort of a pair template comes out of the gate in the middle,
 * walks one player's half, vanishes and walks the other's: it is the first one's (maintainer decision 2026-12-26), so the
 * gate's own column, on neither half, is passed over.
 * @param {WaveRoute | null | undefined} route
 */
function firstHalf(route) {
  const points = /** @type {Array<number[] | undefined>} */ (route ? [route.start, ...(Array.isArray(route.checkpoints) ? route.checkpoints : []), route.end] : []);
  for (const p of points) {
    const half = Array.isArray(p) ? bossHalfOf(p[1]) : null;
    if (half) return half;
  }
  return null;
}

/** Is it an escort of a leader template — neither the leader nor its parts? @param {{ tag?: string | null }} s */
const isEscort = (s) => s.tag !== 'boss' && s.tag !== 'part';

/**
 * A leader round's wave as the 临界 cards of the field's players change its escorts (maintainer decision 2026-12-26;
 * docs/rules/sim.md 「리더 라운드의 카드」): each card plays shared/ascensionCards.js escortRule on the escorts that cross its
 * holder's half first. An added enemy joins the first such escort of its motion — its time and route, not the leader's
 * as a bounty may, which waits for minutes in some templates; a half without one takes the other's —, and stands in
 * `spawns`: the wave is the field's, not a player's. The wave itself without a card.
 * @template {ReturnType<typeof buildBossWave>} W
 * @param {GameData} gd @param {number} round @param {W} wave @param {readonly EscortCard[]} cards @returns {W}
 */
export function escortWave(gd, round, wave, cards) {
  const list = /** @type {NonNullable<ReturnType<typeof hostAction>>['s'][]} */ (gd.wave(wave.templateId)?.spawns ?? []);
  const escorts = list.flatMap((s, index) => (s && isEscort(s) ? [{ index, s }] : []));
  let out = wave;
  /** @type {Raider[]} */
  const added = [];
  for (const { card, side } of cards) {
    const mine = (/** @type {WaveRoute | null | undefined} */ route) => side === null || firstHalf(route) === side;
    const rule = escortRule(card, wave.pick);
    let next = cardWave(gd, out, rule, mine);
    // a 增援 that found no action to grow
    if (rule?.kind === 'count' && next.spawns.every((s, i) => s === out.spawns[i])) next = cardWave(gd, out, oneEliteMore(wave.pick));
    if (next === out) continue;
    const { raiders, ...rest } = next;
    out = /** @type {W} */ (/** @type {unknown} */ (rest));
    for (const r of raiders ?? []) {
      const fits = escorts.filter(({ s }) => (wave.routes[s.routeIndex]?.motion === 'FLY') === isFlyKey(gd, r.enemyKey));
      added.push({ ...r, host: fits.find(({ s }) => mine(wave.routes[s.routeIndex])) ?? fits[0] ?? null });
    }
  }
  return added.length ? { ...out, spawns: [...out.spawns, ...bountyPlan(gd, round, { ...out, raiders: added }, [], '', null).specs] } : out;
}

/**
 * A boss field's spawn specs with its players' 赋予 cards on the escorts that cross the holder's half first (grantSpawns):
 * never on the leader or a part, and no 迟滞 in a round of the 频次 type or of 寒霜 (delayBarred). Run it on the finished list.
 * @template {{ mods?: Record<string, unknown>, tag?: string | null, routeIndex?: number }} S
 * @param {readonly EscortCard[]} cards @param {ReturnType<typeof buildBossWave>} wave @param {S[]} specs @returns {S[]}
 */
export function escortGrants(cards, wave, specs) {
  const plays = cards.filter(({ card }) => card.rule.kind === 'grant' && !delayBarred(card, wave.pick));
  if (!plays.length) return specs;
  return specs.map((s) => {
    const own = isEscort(s) && plays.find(({ side }) => side === null || firstHalf(wave.routes[s.routeIndex ?? -1]) === side);
    return own ? grantSpawns(own.card, [s])[0] : s;
  });
}

/**
 * A player's full spawn list for the round, exactly like the client: the wave's specs (copied; the own units of an
 * action that bounties join are re-timed around the inserted bounty units — one spec per run of consecutive own units)
 * followed by the bounty specs. Use it instead of `[...wave.spawns, ...bountySpawns(…)]`, which keeps the host
 * action's own spacing.
 * @param {GameData} gd @param {number} round @param {RoundWave} wave the round's wave
 * @param {Array<{ id: string, card: BountyCard }>} bounties @param {string} playerId @param {{ side?: 'L' | 'R' | null }} [opts]
 * @returns {SpawnSpec[]}
 */
export function withBounties(gd, round, wave, bounties, playerId, { side = null } = {}) {
  const { specs, retime } = bountyPlan(gd, round, wave, bounties, playerId, side);
  /** @type {SpawnSpec[]} */
  const out = [];
  for (const s of wave.spawns || []) {
    const rt = s.tag !== 'bounty' && Number.isInteger(s.actionIndex) ? retime.get(s.actionIndex) : null;
    if (!rt) { out.push({ ...s, mods: s.mods ? { ...s.mods } : undefined }); continue; }
    for (const run of rt.ownRuns) {
      out.push({ ...s, mods: s.mods ? { ...s.mods } : undefined, time: rt.time + run.start * rt.step, count: run.len, interval: run.len > 1 ? rt.step : 0 });
    }
  }
  return out.concat(specs);
}

/**
 * nextEnemies preview (m.private.nextEnemies): one entry per spawn action (research 08 §4.2 input), in spawn order:
 * `{ enemyKey, count, gate: 'upper'|'lower', t, fly, elite, boss, source: 'wave'|'bounty', tag, start? }` — `tag` 'boss' /
 * 'bounty' / null kept for the drawer's grouping; Σ count = the enemies of the round (HUD). Boss parts are omitted.
 * The client places the models in the gate's pen zone (≤ 50 shown, elites and bosses always) — except a leader: its
 * entry carries its spawn tile `start` ([row, col] on the boss field) and the Final Assault / Hidden Core prep shows it
 * standing there (render/app.js, community report #12; display only).
 * What a 临界 card did, for the preview's marks (feat; docs/rules/ui.md 「임계 적 미리보기」): `added` = how many of
 * `count` the card added (cardWave's 增援 and raiders), `swapped` = the card put this enemy in the action's place,
 * `grant` = the 赋予 card whose effect the enemies carry (grantSpawns' `mods.grant`). Absent without a card.
 * @param {Array<SpawnSpec | null> | null | undefined} spawns
 */
export function previewOf(spawns) {
  /**
   * `paths`: a walking leader's routes, added by the boss-prep view (match/views.js)
   * @type {Array<{ enemyKey: string, count: number, gate: string, t: number, fly: boolean, elite: boolean, boss: boolean,
   *   source: string, tag: string|null, start?: number[], paths?: number[][][],
   *   added?: number, swapped?: boolean, grant?: string, _seq?: number }>}
   */
  const out = [];
  let seq = 0;
  for (const s of spawns || []) {
    if (!s || typeof s.enemyKey !== 'string' || s.tag === 'part') continue;
    const tag = s.tag === 'boss' ? 'boss' : s.tag === 'bounty' ? 'bounty' : null;
    /** @type {Partial<SpawnPreview>} */
    const pv = s.preview && typeof s.preview === 'object' ? s.preview : {};
    const count = Math.max(1, Math.trunc(Number(s.count) || 1));
    const added = Math.min(count, Math.max(0, Math.trunc(Number(pv.added) || 0)));
    out.push({
      enemyKey: s.enemyKey,
      count,
      gate: pv.gate === 'upper' ? 'upper' : 'lower',
      t: Math.max(0, Number(s.time) || 0),
      fly: !!pv.fly,
      elite: !!pv.elite || tag === 'boss',
      boss: tag === 'boss',
      source: tag === 'bounty' ? 'bounty' : 'wave',
      tag,
      ...(tag === 'boss' && Array.isArray(pv.start) && pv.start.length >= 2 && pv.start.every(Number.isFinite) ? { start: [pv.start[0], pv.start[1]] } : {}),
      ...(added ? { added } : {}),
      ...(pv.swapped === true ? { swapped: true } : {}),
      ...(typeof s.mods?.grant === 'string' ? { grant: s.mods.grant } : {}),
      _seq: seq++,
    });
  }
  // every entry has its `_seq` until the loop below
  out.sort((a, b) => a.t - b.t || /** @type {number} */ (a._seq) - /** @type {number} */ (b._seq));
  for (const e of out) delete e._seq;
  return out;
}

/**
 * 联防 spawns from the union of leaked enemies (research 08 §5; client `GenerateHelpBattleEnemyData` /
 * `_GetSpEnemyActionData` / `_CalculateActionPredelayConsiderUid`, decoded): every leak becomes a 1-unit action on the
 * route of the escaped template's host action — walkers the first `lrsldr` action, flyers `yokai`, tokens (enemies
 * only ever summoned — enemies.json tokenOnly, or `isToken` on the leak) `gopro_2` / `lazerd`, else action 0; elites
 * and specials are NOT routed through the E / S actions. Per host action the units are grouped by owner (source
 * player, first-leak order); with W = count·interval of the host action and M = the largest owner group,
 * step = min(max(W / M, 0.05·W), MAX_ACTION_INTERVAL_FOR_UID 5 s), and unit i of the k-th owner spawns at
 * preDelay + k·ACTION_INTERVAL_FOR_UID (0.5 s) + i·step.
 * A wide field of the 8-player mode (3–4 helpers, gd.unite.wideFrom; server/sim/wideStage.js) plays the 2-helper
 * template with every route widened (widenRoute: in at the far right, through every half) [ASSUMED].
 * @typedef {{ enemyKey: string, mods: Record<string, unknown>|null, sourcePlayerId: string, bounty?: { coins: number, ownerPlayerId?: string }|null, isToken?: boolean, tag?: string|null }} Leak
 * @param {Leak[]} leaked
 * @param {GameData} gd
 * @param {number} helperCount 1 | 2 (3 | 4 in an 8-player match)
 * @param {number} [timeLimit]
 * @returns {{ templateId: string|null, spawns: object[], routes: object[], wide: number }} `wide`: the wide field's
 *   halves (3 | 4), else 0
 */
export function buildUniteWave(gd, leaked, helperCount, timeLimit) { // eslint-disable-line no-unused-vars
  const templates = gd.unite.templates;
  const wide = helperCount >= gd.unite.wideFrom ? wideHalves(helperCount) : 0;
  const n = wide ? 2 : helperCount;
  const templateId = templates[String(n)] || templates[n] || null;
  const tpl = templateId ? gd.wave(templateId) : null;
  const routes0 = tpl && Array.isArray(tpl.routes) ? tpl.routes : [];
  const routes = wide ? routes0.map((/** @type {WaveRoute} */ r) => widenRoute(r, wide)) : routes0;
  const ts = gd.factions.templateSlots || {};
  const list = tpl && Array.isArray(tpl.spawns) ? tpl.spawns : [];
  const isSpawn = (/** @type {TemplateSpawn | null | undefined} */ s) => s && !(s.action && String(s.action).toUpperCase() !== 'SPAWN');
  /** client `_GetSpEnemyActionData`: the first action whose key is the class placeholder, else action 0 */
  /** @param {boolean} fly @param {boolean} token */
  const hostIndex = (fly, token) => {
    const want = token ? ts[fly ? 'TF' : 'T'] : ts[fly ? 'NF' : 'N'];
    for (let i = 0; i < list.length; i++) if (isSpawn(list[i]) && (list[i].key ?? list[i].enemyKey) === want) return i;
    return list.length ? 0 : -1;
  };
  const groups = new Map(); // host action index → Map(owner → leaks), insertion order
  const flyOf = new Map();
  for (const l of leaked || []) {
    if (!l || !gd.enemy(l.enemyKey)) continue;
    const fly = isFlyKey(gd, l.enemyKey);
    const token = l.isToken === true || /** @type {{ tokenOnly?: unknown }} */ (gd.enemy(l.enemyKey)).tokenOnly === true;
    const idx = hostIndex(fly, token);
    if (!groups.has(idx)) { groups.set(idx, new Map()); flyOf.set(idx, fly); }
    const owners = groups.get(idx);
    const owner = l.sourcePlayerId ?? '';
    if (!owners.has(owner)) owners.set(owner, []);
    owners.get(owner).push(l);
  }
  /** @type {SpawnSpec[]} */
  const spawns = [];
  for (const [idx, owners] of groups) {
    const a = idx >= 0 ? list[idx] : null;
    const t0 = a ? Math.max(0, Number(a.time) || 0) : 3;
    const window = a ? Math.max(1, Number.isInteger(a.count) ? a.count : 1) * Math.max(0, Number(a.interval) || 0) : 40;
    let most = 1;
    for (const units of owners.values()) most = Math.max(most, units.length);
    const step = Math.min(Math.max(window / most, MIN_ACTION_INTERVAL_RATIO * window), UNITE_MAX_UNIT_STEP);
    let routeIndex = a && Number.isInteger(a.routeIndex) ? a.routeIndex : routeByMotion(routes, flyOf.get(idx));
    if (routeIndex < 0 || routeIndex >= routes.length) routeIndex = 0;
    let k = 0;
    for (const units of owners.values()) {
      const start = t0 + k * UNITE_OWNER_STEP;
      units.forEach((/** @type {Leak} */ l, /** @type {number} */ i) => {
        /** @type {SpawnSpec} */
        const spec = {
          time: start + i * step, enemyKey: l.enemyKey, routeIndex, count: 1, interval: 0,
          mods: l.mods ? { ...l.mods } : { slot: classOf(gd, l.enemyKey) }, sourcePlayerId: l.sourcePlayerId,
          preview: previewInfo(gd, l.enemyKey, routes[routeIndex]),
        };
        if (idx >= 0) spec.actionIndex = idx;
        if (l.bounty && l.bounty.coins > 0) spec.bounty = { coins: l.bounty.coins, ownerPlayerId: l.bounty.ownerPlayerId ?? l.sourcePlayerId };
        if (l.tag === 'bounty') spec.tag = 'bounty';
        spawns.push(spec);
      });
      k++;
    }
  }
  spawns.sort((a, b) => a.time - b.time);
  return { templateId, spawns, routes, wide };
}
