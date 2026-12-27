// server/match/clientResult.js — what the server accepts of a client-run battle (DESIGN §14):
//   specBounds(spec, gd) / validateClientResult(spec, result, { gd })
//                                          a client's b.result is accepted only when it is plausible for its spec;
//                                          the returned result is rebuilt from whitelisted fields (never the raw object)
//   uniteBillBounds(spawns, gd)            联防: per leaker, the live ×N clamp — what the escaped wave sent in
//                                          (keySourceCounts only; settlement bills that same set)
// server/match/fields.js re-exports these names.
import { layerGainRoom, layerCapOf } from '../../shared/constants.js';
import { prebuiltSeconds } from '../sim/spec.js';
import { freeLeaks } from '../sim/content/relics.js';
import { diyTokenOwner, diyRecordOf } from '../../shared/diy.js';
/** @import { GameData } from './gamedata.js' */
/** @import { DiyPick } from '../../shared/diy.js' */
/** @import { BattleResult, PlayerResult, UnitEnd, UnitStat, Unspawned } from '../sim/battle/lifecycle.js' */
/** @import { LeakEntry } from '../sim/battle/deploy.js' */
/**
 * The fields of a BattleSpec (server-built, sim/spec.js) read here.
 * @typedef {{ enemyKey?: string, count?: number, sourcePlayerId?: string | null, countInTotal?: boolean, tag?: string | null,
 *   bounty?: { coins?: number } | null, mods?: { bountyCoins?: number, [key: string]: unknown } | null,
 *   [key: string]: unknown }} SpecSpawn
 * @typedef {{ uid?: number, kind?: string, tokenId?: string, chessId?: string, standIn?: boolean, diy?: DiyPick | null,
 *   items?: unknown[], [key: string]: unknown }} SpecUnit
 * @typedef {{ playerId?: string, bonds?: Record<string, { layers?: number } | null> | null, playerEffects?: unknown,
 *   bandId?: string, units?: (SpecUnit | null)[], bandChests?: ({ id?: string, coin?: number } | null)[],
 *   [key: string]: unknown }} SpecPlayer
 * @typedef {NonNullable<Parameters<typeof freeLeaks>[0]['flags']> & { noLayerCap?: unknown, layerGainsEnabled?: boolean }} SpecFlags
 * @typedef {{ spawns?: (SpecSpawn | null)[], players?: (SpecPlayer | null)[], round?: number, timeLimit?: number | null,
 *   kind?: string, flags?: SpecFlags | null, [key: string]: unknown }} Spec
 * A garrison record's fields that bound a layer gain.
 * @typedef {{ eventType?: string, effectKey?: string, bb?: Record<string, unknown> | null,
 *   bbStr?: { bond_type?: unknown, bond_id?: unknown, give_garrison_id?: unknown } | null }} GarrisonRec
 * The client's b.result payload as it arrives: every field is unknown until checked.
 * @typedef {{ perPlayer?: unknown, reason?: unknown, time?: unknown, errors?: unknown, resolved?: unknown,
 *   unspawned?: unknown }} RawResult
 * @typedef {{ killed?: unknown, total?: unknown, leaked?: unknown, perfect?: unknown, layerGains?: unknown,
 *   tempLayerGains?: unknown, coins?: unknown, unitsEnd?: unknown, unitStats?: unknown, damageDealt?: unknown,
 *   bossDamage?: unknown, healingDone?: unknown, deaths?: unknown, bandChestsGone?: unknown, resolved?: unknown }} RawPlayer
 * @typedef {{ enemyKey?: unknown, counted?: unknown, mods?: Record<string, unknown> | null, sourcePlayerId?: unknown,
 *   lpr?: unknown, uniteRuntime?: unknown, tag?: unknown, boss?: unknown }} RawLeak
 * One entry of `unitsEnd` or `unitStats`.
 * @typedef {{ uid?: unknown, defId?: unknown, kind?: unknown, hpPct?: unknown, sp?: unknown, skillActive?: unknown,
 *   alive?: unknown, respawnLeft?: unknown, dmg?: unknown, kills?: unknown, heal?: unknown, taken?: unknown,
 *   attacks?: unknown, boss?: unknown, byType?: unknown, bossByType?: unknown, assist?: unknown, ownerUid?: unknown }} RawUnit
 * The result as rebuilt here: the sim's BattleResult, without what only the sim holds (`resolved` may be absent).
 * @typedef {Pick<PlayerResult, 'killed' | 'total' | 'leaked' | 'perfect' | 'layerGains' | 'tempLayerGains' | 'coins'
 *   | 'damageDealt' | 'bossDamage' | 'healingDone' | 'deaths' | 'resolved'> & {
 *   unitsEnd: Omit<UnitEnd, 'id'>[], unitStats: Omit<UnitStat, 'id'>[], bandChestsGone?: string[] }} CheckedPlayer
 * @typedef {Pick<BattleResult, 'time' | 'reason' | 'killed' | 'total' | 'errors' | 'unspawned'>
 *   & { perPlayer: Record<string, CheckedPlayer>, resolved?: number }} CheckedResult
 */

export const HARD_CAP_SECONDS = 3700;

const derivedCache = new WeakMap();
const ENEMY_KEY_RE = /enemy_[A-Za-z0-9_]+/g;

/**
 * Enemy keys a spawned enemy's data record mentions (summons, splits, transformations): content may spawn them.
 * @param {GameData | null} gd @param {string} key @returns {string[]}
 */
function derivedKeys(gd, key) {
  if (!gd || typeof gd.enemy !== 'function') return [];
  let m = derivedCache.get(gd);
  if (!m) { m = new Map(); derivedCache.set(gd, m); }
  if (m.has(key)) return m.get(key);
  const out = new Set();
  const rec = gd.enemy(key);
  if (rec) {
    let text = '';
    try { text = JSON.stringify(rec); } catch { text = ''; }
    for (const k of text.match(ENEMY_KEY_RE) || []) if (k !== key && gd.enemy(k)) out.add(k);
  }
  const list = [...out];
  m.set(key, list);
  return list;
}

/**
 * How many `child` enemies one `parent` can leave behind, when its data says so: a talent naming the child
 * (`<X>.enemy_key`) with a count (`<X>.cnt`, e.g. 磨砻 DeadSpawn 2, 烹泉 4, 沉沙's unconsumed blades ≤ 4) or without one
 * (DeathRattle: the 术师 of a 术师快艇 = 1) — the sim's kitDeathSpawn / kitBlades / DeathRattle kits. null when the data
 * gives no such bound (periodic summoners such as 枯朽萃聚使徒's BornBugs, keys a record merely mentions).
 * @param {GameData | null} gd @param {string} parent @param {string} child @returns {number | null}
 */
function offspringPerParent(gd, parent, child) {
  const rec = gd && typeof gd.enemy === 'function' ? gd.enemy(parent) : null;
  const t = rec && rec.talents && typeof rec.talents === 'object' ? rec.talents : null;
  if (!t || !t.bbStr || typeof t.bbStr !== 'object') return null;
  let n = null;
  for (const [k, v] of Object.entries(t.bbStr)) {
    if (v !== child || !k.endsWith('.enemy_key')) continue;
    const prefix = k.slice(0, -'.enemy_key'.length);
    const cnt = Number(t.bb && t.bb[`${prefix}.cnt`]);
    if (Number.isFinite(cnt) && cnt > 0) n = (n || 0) + Math.max(1, Math.ceil(cnt));
    else if (prefix === 'DeathRattle') n = (n || 0) + 1;
    else return null; // a countless summon talent (a boss's endless 余音): no bound from data
  }
  return n;
}

const summonCache = new WeakMap();
/** @param {GameData} gd @returns {{ byOwner: Map<string, string[]>, ownerless: string[] }} */
function summonIndex(gd) {
  let idx = summonCache.get(gd);
  if (idx) return idx;
  idx = { byOwner: new Map(), ownerless: [] };
  const tokens = gd.raw && gd.raw.tokens && typeof gd.raw.tokens === 'object' ? gd.raw.tokens : {};
  for (const [id, t] of Object.entries(tokens)) {
    const owners = t && Array.isArray(t.owners) ? t.owners : [];
    if (!owners.length) idx.ownerless.push(id);
    for (const o of owners) { if (!idx.byOwner.has(o)) idx.byOwner.set(o, []); idx.byOwner.get(o).push(id); }
  }
  summonCache.set(gd, idx);
  return idx;
}
/** Summon (token) ids a chess (normal or elite) can create: its data `tokens` + tokens naming it an owner. @param {GameData} gd @param {unknown} chessId */
function summonsOf(gd, chessId) {
  if (typeof gd.chess !== 'function' || typeof chessId !== 'string') return [];
  const rec = gd.chess(chessId);
  const out = new Set(rec && Array.isArray(rec.tokens) ? rec.tokens : []);
  const idx = summonIndex(gd);
  for (const id of [chessId, rec && rec.baseId, rec && rec.goldenId]) for (const t of (id && idx.byOwner.get(id)) || []) out.add(t);
  return [...out];
}
/**
 * Summon ids a 自选 piece (0.2.0: a DIY slot `slotId` with its `pick`) can create: data/backups.json tokens whose owners
 * name the pick's owner form (`<charId>@<statusKey>`, shared/diy.js diyTokenOwner).
 * @param {GameData} gd @param {unknown} slotId @param {DiyPick | null | undefined} pick
 */
function diySummonsOf(gd, slotId, pick) {
  const tokens = gd.raw && gd.raw.backups && gd.raw.backups.tokens && typeof gd.raw.backups.tokens === 'object' ? gd.raw.backups.tokens : null;
  const slot = typeof gd.chess === 'function' && typeof slotId === 'string' ? gd.chess(slotId) : null;
  if (!tokens || !slot || !pick || typeof pick.charId !== 'string') return [];
  const owner = diyTokenOwner(pick.charId, slot.status);
  return Object.keys(tokens).filter((id) => Array.isArray(tokens[id] && tokens[id].owners) && tokens[id].owners.includes(owner));
}
/** Summons no chess owns (bond / band units every player may field: 炎佑, 预备干员-医疗, Touch). @param {GameData} gd */
function ownerlessSummons(gd) { return summonIndex(gd).ownerless; }

const WORD_RE = /[A-Za-z][A-Za-z0-9_]*/g;
const recJson = (/** @type {unknown} */ rec) => { try { return rec ? JSON.stringify(rec) : ''; } catch { return ''; } };

/**
 * Bonds an IN_BATTLE layer gain of this player can name: its bond snapshot (every bond its lineup counts), plus bonds
 * its band, its effects (机变 cards, 驻守 …), its units and their items mention (content grants layers to those —
 * e.g. 克莱门莎's <阿戈尔>). Anything else is a forged gain.
 * @param {SpecPlayer} p the spec's PlayerBattleInput @param {GameData} gd @returns {Set<string>}
 */
function layerBondsOf(p, gd) {
  const out = new Set(Object.keys(p.bonds && typeof p.bonds === 'object' ? p.bonds : {}));
  if (typeof gd.bond !== 'function') return out;
  const texts = [recJson(p.playerEffects), recJson(p.bonds)];
  const band = p.bandId && typeof gd.band === 'function' ? gd.band(p.bandId) : null;
  if (band) {
    texts.push(recJson(band));
    if (band.effectId && typeof gd.effect === 'function') texts.push(recJson(gd.effect(band.effectId)));
  }
  for (const u of Array.isArray(p.units) ? p.units : []) {
    if (!u) continue;
    if (u.kind === 'token') { if (typeof gd.token === 'function') texts.push(recJson(gd.token(u.tokenId))); continue; }
    if (typeof gd.chess === 'function') texts.push(recJson(gd.chess(u.chessId)));
    for (const it of Array.isArray(u.items) ? u.items : []) if (typeof gd.item === 'function') texts.push(recJson(gd.item(it)));
  }
  for (const t of texts) for (const w of t.match(WORD_RE) || []) if (!out.has(w) && gd.bond(w)) out.add(w);
  return out;
}

/**
 * What the player's IN_BATTLE layer 特质 can add to each bond in one battle on top of the flat 60 + 4·round (DESIGN
 * §21.26): the traits of its units (garrisons with `bond_add_count` / `bond_add_count_multi`) and the ones their ADD_BOND
 * traits hand out (`give_garrison_id`, counted for every operator of the player — "所有【X】" reaches them all), each on
 * the bonds it names (`bond_by_id` ids; `bond_self` / `bond_actived_maxstack`: every bond of the player's snapshot and
 * units), up to the per-battle cap the sim applies (content/garrisons/battle.js: `max_add_count_per_battle` — a handed-out
 * trait's too, 华法琳's 7 / 14, GitHub #175). A trait the data gives no cap (初雪 / 银灰's freeze trait, 菲莱 / 百炼嘉维尔's per-skill
 * 萨尔贡, 斯卡蒂's per-kill …) — or a 魔王, whose +extra on every trait gain counts toward no cap — leaves its bonds bounded
 * only by the room under the layer cap (Infinity here): such boards legitimately gain hundreds of layers a battle.
 * @param {SpecPlayer} p the spec's PlayerBattleInput
 * @param {GameData} gd
 * @returns {Map<string, number>} bondId → extra allowance (Infinity: uncapped)
 */
function layerAllowanceOf(p, gd) {
  const out = new Map();
  if (typeof gd.garrison !== 'function' || typeof gd.chess !== 'function' || typeof gd.bond !== 'function') return out;
  const units = (Array.isArray(p.units) ? p.units : []).filter(/** @returns {u is SpecUnit & { chessId: string }} */ (u) => !!u && u.kind !== 'token' && typeof u.chessId === 'string');
  const lineup = new Set(Object.keys(p.bonds && typeof p.bonds === 'object' ? p.bonds : {}));
  for (const u of units) for (const b of gd.chess(u.chessId)?.bonds || []) lineup.add(b);
  let extra = false;
  /** @param {GarrisonRec} g a garrison record @param {number} times */
  const credit = (g, times) => {
    const bb = g.bb || {};
    if (Number.isFinite(bb.extra_cnt)) { extra = true; return; }
    if (!Number.isFinite(bb.bond_add_count) && !Number.isFinite(bb.bond_add_count_multi)) return;
    const s = g.bbStr || {};
    const bonds = s.bond_type === 'bond_by_id' ? String(s.bond_id ?? '').split(',').map((x) => x.trim()).filter((x) => gd.bond(x)) : [...lineup];
    const cap = Number(bb.max_add_count_per_battle) > 0 ? Number(bb.max_add_count_per_battle) : Infinity;
    for (const b of bonds) out.set(b, (out.get(b) || 0) + cap * times);
  };
  for (const u of units) {
    for (const gid of gd.chess(u.chessId)?.garrisonIds || []) {
      const g = gd.garrison(gid);
      if (!g || g.eventType !== 'IN_BATTLE') continue;
      if (g.effectKey !== 'ADD_BOND') { credit(g, 1); continue; }
      const given = gd.garrison(g.bbStr?.give_garrison_id);
      if (given && given.eventType === 'IN_BATTLE') credit(given, units.length);
    }
  }
  if (extra) for (const b of out.keys()) out.set(b, Infinity);
  return out;
}

/**
 * Bounds of a battle derived from its spec: spawn counts per enemy key, keys content may add, bounty coins, the
 * player ids and each player's unit uids.
 * @param {Spec} spec the field's BattleSpec
 * @param {GameData | null} [gd]
 */
export function specBounds(spec, gd = null) {
  const keyCounts = new Map();
  /** `${enemyKey}|${sourcePlayerId}` → scheduled count (联防: whose leak re-enters) */
  const keySourceCounts = new Map();
  /** spawn keys whose schedule entries may leak without costing LP (countInTotal false, boss / part tags) */
  const uncountedKeys = new Set();
  let spawnCount = 0;
  let bountyCoins = 0;
  const sources = new Set();
  for (const s of Array.isArray(spec && spec.spawns) ? /** @type {(SpecSpawn | null)[]} */ (spec.spawns) : []) {
    if (!s || typeof s.enemyKey !== 'string') continue;
    const n = Math.max(1, Math.min(10_000, Math.floor(Number(s.count) || 1)));
    spawnCount += n;
    keyCounts.set(s.enemyKey, (keyCounts.get(s.enemyKey) || 0) + n);
    const ks = `${s.enemyKey}|${typeof s.sourcePlayerId === 'string' ? s.sourcePlayerId : ''}`;
    keySourceCounts.set(ks, (keySourceCounts.get(ks) || 0) + n);
    if (s.countInTotal === false || s.tag === 'boss' || s.tag === 'part') uncountedKeys.add(s.enemyKey);
    const coins = Math.max(Number(s.bounty && s.bounty.coins) || 0, Number(s.mods && s.mods.bountyCoins) || 0);
    if (coins > 0) bountyCoins += coins * n;
    if (typeof s.sourcePlayerId === 'string') sources.add(s.sourcePlayerId);
  }
  const derived = new Set();
  for (const k of keyCounts.keys()) for (const d of derivedKeys(gd, k)) derived.add(d);
  const maxTotal = spawnCount * 4 + 100;
  // 联防: `${childKey}|${sourcePlayerId}` → how many content-spawned children the enemies that leaker sent in can leave
  // (offspringPerParent per parent; maxTotal when the data gives no bound) — a reported child must belong to a leaker
  // whose own enemies can have produced it, including a child marked `uniteRuntime` (which is not billed)
  const derivedSourceCounts = new Map();
  for (const s of Array.isArray(spec && spec.spawns) ? /** @type {(SpecSpawn | null)[]} */ (spec.spawns) : []) {
    if (!s || typeof s.enemyKey !== 'string' || typeof s.sourcePlayerId !== 'string') continue;
    const n = Math.max(1, Math.min(10_000, Math.floor(Number(s.count) || 1)));
    for (const d of derivedKeys(gd, s.enemyKey)) {
      const per = offspringPerParent(gd, s.enemyKey, d);
      const ks = `${d}|${s.sourcePlayerId}`;
      derivedSourceCounts.set(ks, Math.min(maxTotal, (derivedSourceCounts.get(ks) || 0) + (per == null ? maxTotal : n * per)));
    }
  }
  for (const k of keyCounts.keys()) {
    const rec = gd && typeof gd.enemy === 'function' ? gd.enemy(k) : null;
    if (rec && rec.notCountInTotal) uncountedKeys.add(k);
  }
  const players = new Map();
  for (const p of Array.isArray(spec && spec.players) ? /** @type {(SpecPlayer | null)[]} */ (spec.players) : []) {
    if (!p || typeof p.playerId !== 'string') continue;
    const chess = new Map();
    const all = new Map();
    // the display name of each board unit from the authoritative lineup: a 自选 piece is its pick, a 补位 its stand-in
    // (GitHub #469: a client result named a 自选 piece 「甄选干员」, the empty slot's record)
    const names = new Map();
    // unit types this player can field: its board's chess / tokens, their summons, and the ownerless summons of
    // bonds / bands (炎佑, 预备干员) — the only names a statistic of a unit created in battle (no board uid) may carry
    const defIds = new Set(gd ? ownerlessSummons(gd) : []);
    for (const u of Array.isArray(p.units) ? p.units : []) {
      if (!u || !Number.isInteger(u.uid)) continue;
      const defId = u.kind === 'token' ? u.tokenId : u.chessId;
      all.set(u.uid, defId);
      if (gd) {
        const base = gd.chess?.(defId) || gd.token?.(defId);
        const rec = u.standIn === true ? gd.standIn?.(/** @type {string} */ (defId)) : u.diy && base?.isDiy ? diyRecordOf(base, u.diy, gd.raw) : base;
        if (typeof rec?.name === 'string') names.set(u.uid, rec.name);
      }
      if (typeof defId === 'string') defIds.add(defId);
      if (u.kind !== 'token') {
        chess.set(u.uid, defId);
        if (gd) for (const t of summonsOf(gd, defId)) defIds.add(t);
        if (gd && u.diy) for (const t of diySummonsOf(gd, defId, u.diy)) defIds.add(t);
      }
    }
    // the layers each bond starts the battle with (PlayerBattleInput.bonds): a gain never passes the battle's cap
    const startLayers = new Map();
    for (const [id, b] of Object.entries(p.bonds && typeof p.bonds === 'object' ? p.bonds : {})) {
      const v = Number(b && b.layers);
      if (Number.isFinite(v) && v > 0) startLayers.set(id, v);
    }
    // 宝藏探机's chests (PlayerBattleInput `bandChests`, content/bands/battle.js): each one standing at the end pays its coin;
    // a result may report only these as gone
    const chests = new Set();
    for (const x of Array.isArray(p.bandChests) ? p.bandChests : []) {
      if (!x || typeof x.id !== 'string') continue;
      chests.add(x.id);
      bountyCoins += Math.max(0, Math.floor(Number(x.coin) || 0));
    }
    players.set(p.playerId, { chess, all, names, defIds, chests, bonds: gd ? layerBondsOf(p, gd) : null, startLayers, layerAllow: gd ? layerAllowanceOf(p, gd) : new Map() });
  }
  const round = Number(spec && spec.round) || 0;
  return {
    keyCounts, keySourceCounts, derivedSourceCounts, uncountedKeys, derived, spawnCount, bountyCoins, sources, players,
    // content spawns (splits, summons, boss minions) can add enemies beyond the schedule
    maxTotal,
    layerCap: 60 + 4 * round,
    // + the battle-start deployment before the wave clock (sim/spec.js prebuiltSeconds)
    maxTime: spec && /** @type {number} */ (spec.timeLimit) > 0 ? /** @type {number} */ (spec.timeLimit) + 5 + prebuiltSeconds(/** @type {SpecPlayer[]} */ (spec.players)) : HARD_CAP_SECONDS,
  };
}

/**
 * 联防: the live ×N clamp — how many of a leaker's enemies the escaped wave sent in (`keySourceCounts` only).
 * Settlement bills that same set (`uniteSurvivors` skips `uniteRuntime` children), so the counter must not use the
 * wider sent + offspring ceiling. Match._uniteLeft (user playtest #6 item 7).
 * @param {object[]} spawns the 联防 spawns (unite.js plan.leaked: { enemyKey, sourcePlayerId, … })
 * @param {import('./gamedata.js').GameData | null} [gd]
 * @returns {Map<string, number>} leaker id → bound
 */
export function uniteBillBounds(spawns, gd = null) {
  const B = specBounds({ spawns: Array.isArray(spawns) ? /** @type {SpecSpawn[]} */ (spawns) : [] }, gd);
  const out = new Map();
  for (const [ks, n] of B.keySourceCounts) {
    const pid = ks.slice(ks.lastIndexOf('|') + 1);
    if (pid) out.set(pid, (out.get(pid) || 0) + n);
  }
  return out;
}

/** @param {unknown} v @param {number} lo @param {number} hi @returns {v is number} */
const finiteIn = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** @param {Record<string, unknown> | null} a @param {Record<string, unknown> | null} b */
const sameMods = (a, b) => {
  const ka = a && typeof a === 'object' ? Object.keys(a).filter((k) => a[k] !== undefined).sort() : [];
  const kb = b && typeof b === 'object' ? Object.keys(b).filter((k) => b[k] !== undefined).sort() : [];
  if (ka.length !== kb.length) return false;
  // keys only when the object is there
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i] || /** @type {Record<string, unknown>} */ (a)[ka[i]] !== /** @type {Record<string, unknown>} */ (b)[kb[i]]) return false;
  return true;
};

/**
 * Semantic validation of a client's BattleResult against the battle's spec (DESIGN §14 "Result validation"). The
 * payload already passed shared/protocol.js isBattleResult (types, sizes). Checks: every spec player reported and
 * nobody else; killed ≤ bound and total ≤ bound (maxTotal: `killed` counts every counted knock-out — runtime splits
 * and summons included — and may exceed `total`, which counts only the round's own scheduled enemies; PR #157 capsule
 * semantics); each leaked enemy key exists in the spawns (multiset bound; keys content may
 * spawn are bounded by the total) — boss fields excepted (their leaks cost team LP through b.progress); a leak is
 * `counted: false` only for enemies that never count (data notCountInTotal, countInTotal false, boss / part entries,
 * content spawns); 联防: leaks + never-spawned re-entries per (enemy, leaker) ≤ what that leaker sent in, and a split /
 * summon only on a leaker who sent in its parent, ≤ the parents' data offspring count (offspringPerParent); a leak
 * marked `uniteRuntime` is accepted only through that offspring budget (never the scheduled count budget) and the flag
 * is stored only then, and only on a 联防 spec; per-bond layer
 * gains ≤ 60 + 4·round + what the player's layer 特质 can add to that bond (layerAllowanceOf: their per-battle caps, no
 * flat bound when one is uncapped) and ≤ the room left under the spec's layer cap (layerCapOf: 999, none under a custom
 * 规则 match's `noLayerCap`) from the bond's starting layers, only
 * on bonds the player's lineup / band / effects / items name, none when the spec disables gains; coins ≤ the spawns' bounty coins;
 * perfect consistent with the counted leaks; unit states only for the player's own units, within range. `resolved` (the
 * HUD capsule's numerator): the result's own — the FIELD's, what the client's capsule showed — is kept as reported,
 * clamped to the field's `total`, and is what m.public publishes (never the sum of the players': an enemy that crosses
 * the midline of a two-half field is billed to one player's `total` and to the other's leak, so their own numbers
 * clamp it to 0); the players' own (each clamped to their `total`) are the fallback of a result with none; absent when
 * neither is complete.
 * @param {Spec} spec the field's BattleSpec
 * @param {unknown} payload the client's b.result payload, checked here field by field
 * @param {{ gd?: import('./gamedata.js').GameData | null }} [opts]
 * @returns {{ ok: true, result: CheckedResult, reason?: undefined } | { ok: false, reason: string, result?: undefined }}
 */
export function validateClientResult(spec, payload, { gd = null } = {}) {
  const raw = /** @type {RawResult | null | undefined} */ (payload);
  /** @param {string} reason @returns {{ ok: false, reason: string }} */
  const bad = (reason) => ({ ok: false, reason });
  try {
    if (!spec || !raw || typeof raw !== 'object' || !raw.perPlayer || typeof raw.perPlayer !== 'object') return bad('shape');
    const B = specBounds(spec, gd);
    const bossLike = spec.kind === 'boss' || spec.kind === 'hidden';
    if (!['cleared', 'timeout', 'forced'].includes(/** @type {string} */ (raw.reason))) return bad('reason');
    if (!finiteIn(raw.time, 0, B.maxTime)) return bad('time');
    const perRaw = /** @type {Record<string, RawPlayer | null>} */ (raw.perPlayer);
    const pids = Object.keys(perRaw);
    if (pids.length !== B.players.size || pids.some((pid) => !B.players.has(pid))) return bad('players');
    const spawnMods = new Map();
    for (const s of spec.spawns || []) {
      if (!s || typeof s.enemyKey !== 'string') continue;
      if (!spawnMods.has(s.enemyKey)) spawnMods.set(s.enemyKey, []);
      spawnMods.get(s.enemyKey).push(s);
    }
    const leakCount = new Map();
    let free = freeLeaks(spec);
    // 联防: (enemyKey, leaker) budget shared by the helpers' leaks and the never-spawned re-entries
    const sourceLeft = new Map(B.keySourceCounts);
    const derivedLeft = new Map(B.derivedSourceCounts);
    /** @param {Map<string, number>} left @param {string} key @param {string | null} src */
    const takeFrom = (left, key, src) => {
      const ks = `${key}|${src || ''}`;
      const n = left.get(ks) || 0;
      if (n <= 0) return false;
      left.set(ks, n - 1);
      return true;
    };
    /** @param {string} key @param {string | null} src */
    const takeSource = (key, src) => takeFrom(sourceLeft, key, src);
    // a content-spawned enemy (split, summon): billed only to a leaker who sent in a parent, within its offspring bound
    /** @param {string} key @param {string | null} src */
    const takeDerived = (key, src) => B.derived.has(key) && takeFrom(derivedLeft, key, src);
    let coinsSum = 0;
    /** @type {Record<string, CheckedPlayer>} */
    const perPlayer = {};
    for (const pid of pids) {
      const p = perRaw[pid];
      if (!p || typeof p !== 'object') return bad('player');
      const own = B.players.get(pid);
      const killed = /** @type {number} */ (p.killed), total = /** @type {number} */ (p.total); // numbers once Number.isInteger passed
      // `killed` counts every counted knock-out — a runtime split child / summon too — while `total` counts only the
      // enemies the round scheduled, so `killed ≤ total` no longer holds (PR #157 capsule semantics): bound it by
      // maxTotal (the spec's content-spawn allowance) instead, exactly like `total`
      if (!Number.isInteger(killed) || !Number.isInteger(total) || killed < 0 || killed > B.maxTotal || total > B.maxTotal) return bad('counts');
      /** @type {LeakEntry[]} */
      const leaked = [];
      for (const l of /** @type {(RawLeak | null)[]} */ (Array.isArray(p.leaked) ? p.leaked : [])) {
        if (!l || typeof l.enemyKey !== 'string') return bad('leak');
        const key = l.enemyKey;
        if (gd && typeof gd.enemy === 'function' && !gd.enemy(key) && !B.keyCounts.has(key)) return bad('leak key');
        const counted = l.counted !== false;
        if (!bossLike) {
          if (!B.keyCounts.has(key) && !B.derived.has(key)) return bad('leak key');
          const n = (leakCount.get(key) || 0) + 1;
          leakCount.set(key, n);
          const bound = (B.keyCounts.get(key) || 0) + (B.derived.has(key) ? B.maxTotal : 0);
          if (n > bound) return bad('leak multiset');
          // a leak costs LP unless the enemy never counts (data notCountInTotal, countInTotal false, boss / part
          // entries); content-spawned keys (summons, splits) may carry their own flag, and a 临界 relic frees the first
          if (!counted && !B.uncountedKeys.has(key) && !B.derived.has(key) && --free < 0) return bad('uncounted leak');
        }
        // mods / tag / source come from the spawn schedule (a leak re-enters 联防 with them). An enemy content spawned
        // (a split, a summon) carries its parent's mods — the round multipliers, a bounty id — so the leak's mods may
        // equal another schedule entry's: keep those (dropping them would re-enter it weaker and lose its bounty)
        const cands = spawnMods.get(key) || [];
        const match = cands.find((/** @type {SpecSpawn} */ s) => sameMods(s.mods ?? null, l.mods ?? null)) || null;
        const src = match || cands[0] || null;
        const parent = match ? null : (spec.spawns || []).find((s) => s && typeof s.enemyKey === 'string' && sameMods(s.mods ?? null, l.mods ?? null)) || null;
        const modsOf = (/** @type {SpecSpawn | null | undefined} */ s) => (s && s.mods ? { ...s.mods } : null);
        const mods = match ? modsOf(match) : parent ? modsOf(parent) : modsOf(src);
        let sourcePlayerId = typeof l.sourcePlayerId === 'string' ? l.sourcePlayerId : null;
        // set only after a 联防 `uniteRuntime` leak spends the offspring budget below — never copied off another field
        let keepRuntime = false;
        if (spec.kind === 'unite') {
          if (!sourcePlayerId || !B.sources.has(sourcePlayerId)) sourcePlayerId = src && typeof src.sourcePlayerId === 'string' ? src.sourcePlayerId : null;
          // whose LP a surviving enemy costs. An unflagged leak spends the wave that leaker sent in, then the offspring
          // those enemies' data allow (enemy_database talentBlackboard DeadSpawn.enemy_key / .cnt). `uniteRuntime`
          // exempts a runtime child from LP (spawns.js) and spends only `takeDerived`: copying the flag after `takeSource`
          // would let every scheduled body pay 0 LP. An impossible flag refuses the result, so the server re-simulates
          // even with SP_VERIFY off. Residual [ASSUMED]: this budget cannot prove origin — a key that is both a scheduled
          // body and another enemy's child can still be flagged within that offspring cap; only SP_VERIFY=all closes it.
          if (l.uniteRuntime === true) {
            if (!takeDerived(key, sourcePlayerId)) return bad('unite runtime');
            keepRuntime = true;
          } else if (!takeSource(key, sourcePlayerId) && !takeDerived(key, sourcePlayerId)) return bad('leak source');
        } else if (sourcePlayerId !== pid && !B.players.has(sourcePlayerId)) sourcePlayerId = pid;
        const lpr = finiteIn(l.lpr, 0, 1000) ? l.lpr : 1;
        /** @type {LeakEntry & { spawned: true }} */
        const e = { enemyKey: key, mods, lpr, sourcePlayerId, tag: src ? (src.tag ?? null) : (typeof l.tag === 'string' ? l.tag : null), counted, spawned: true };
        if (keepRuntime) e.uniteRuntime = true; // stored only after the derived take succeeded, and only for a 联防 spec
        if (l.boss) e.boss = true;
        leaked.push(e);
      }
      const countedLeaks = leaked.filter((l) => l.counted !== false).length;
      // `total` is the round's own scheduled enemies; the leaks may include content-spawned children (a split / summon),
      // which the spec bounds by maxTotal (the same allowance `killed` is checked against above)
      if (!bossLike && countedLeaks > total + B.maxTotal) return bad('leaks > total');
      if (typeof p.perfect !== 'boolean' || p.perfect !== (countedLeaks === 0)) return bad('perfect');
      /** @type {Record<string, number>} */
      const layerGains = {};
      for (const [bondId, n] of Object.entries(/** @type {Record<string, unknown>} */ (p.layerGains || {}))) {
        // ≤ 60 + 4·round + what the player's layer 特质 can add to the bond (layerAllowanceOf; uncapped ones: no flat
        // bound), and never past the spec's cap from the layers the bond started with (Battle.addLayers clamps)
        const bound = Math.min(B.layerCap + (own.layerAllow.get(bondId) || 0), layerGainRoom(own.startLayers.get(bondId) || 0, Infinity, layerCapOf(spec.flags)));
        if (!finiteIn(n, 0, bound)) return bad('layer bound');
        if (n > 0 && spec.flags && spec.flags.layerGainsEnabled === false) return bad('layers disabled');
        if (gd && typeof gd.bond === 'function' && !gd.bond(bondId)) return bad('bond');
        if (n > 0 && own.bonds && !own.bonds.has(bondId)) return bad('layer bond');
        if (n > 0) layerGains[bondId] = n;
      }
      // 临时层数 (规程): only under the cap with the fixed gains — no flat bound (a kill gives some, 乌萨斯), as the match
      // keeps only what a 特质 converts (SERVER_CONVERT_TEMP_BOND*: a few per round)
      /** @type {Record<string, number> | null} */
      let tempLayerGains = null;
      for (const [bondId, n] of Object.entries(/** @type {Record<string, unknown>} */ (p.tempLayerGains || {}))) {
        const room = layerGainRoom((own.startLayers.get(bondId) || 0) + (layerGains[bondId] || 0), Infinity, layerCapOf(spec.flags));
        if (!finiteIn(n, 0, room)) return bad('temp layer bound');
        if (n > 0 && spec.flags && spec.flags.layerGainsEnabled === false) return bad('layers disabled');
        if (gd && typeof gd.bond === 'function' && !gd.bond(bondId)) return bad('bond');
        if (n > 0 && own.bonds && !own.bonds.has(bondId)) return bad('layer bond');
        if (n > 0) (tempLayerGains ??= {})[bondId] = n;
      }
      const coins = Number(p.coins) || 0;
      if (!finiteIn(coins, 0, B.bountyCoins + 1e-6)) return bad('coins');
      coinsSum += coins;
      /** @type {CheckedPlayer['unitsEnd']} */
      const unitsEnd = [];
      const seen = new Set();
      for (const u of /** @type {(RawUnit | null)[]} */ (Array.isArray(p.unitsEnd) ? p.unitsEnd : [])) {
        // units the sim created during the battle (no board uid) or not on this player's board carry nothing the match uses
        // (the board's operators and summon pieces: 联防 carries an operator's HP ratio and SP, a summon's SP — unite.js)
        if (!u || !Number.isInteger(u.uid) || !own.all.has(u.uid) || seen.has(u.uid)) continue;
        const uid = /** @type {number} */ (u.uid);
        seen.add(uid);
        if (!finiteIn(u.hpPct, 0, 1) || !finiteIn(u.sp, 0, 1e5)) return bad('unit state');
        /** @type {CheckedPlayer['unitsEnd'][number]} */
        const e = { uid, defId: own.all.get(uid), hpPct: u.hpPct, sp: u.sp, skillActive: !!u.skillActive, alive: !!u.alive && u.hpPct > 0 };
        // a knocked-out operator's rest of its redeploy timer (规程's 联防 inherits it, unite.js)
        if (u.respawnLeft !== undefined) {
          if (!finiteIn(u.respawnLeft, 0, 1e4)) return bad('unit state');
          if (!e.alive) e.respawnLeft = u.respawnLeft;
        }
        unitsEnd.push(e);
      }
      /** @type {CheckedPlayer['unitStats']} */
      const unitStats = [];
      for (const u of /** @type {(RawUnit | null)[]} */ (Array.isArray(p.unitStats) ? p.unitStats : [])) {
        if (!u) continue;
        const uid = Number.isInteger(u.uid) ? /** @type {number} */ (u.uid) : null;
        const onBoard = uid !== null && own.all.has(uid);
        const defId = onBoard ? own.all.get(uid) : (typeof u.defId === 'string' ? u.defId : null);
        if (!defId) continue;
        // a unit created in battle (summon) is one this player's lineup can field — never another player's operator
        if (!onBoard && gd && !own.defIds.has(defId)) continue;
        const rec = gd ? (gd.chess?.(defId) || gd.token?.(defId)) : null;
        if (gd && !rec) continue;
        /** @type {CheckedPlayer['unitStats'][number]} */
        const us = {
          uid, defId, name: (onBoard && own.names.get(uid)) || (typeof rec?.name === 'string' ? rec.name : defId), kind: u.kind === 'token' ? 'token' : 'op',
          dmg: Math.max(0, Number(u.dmg) || 0), kills: Math.min(B.maxTotal, Math.max(0, Math.trunc(Number(u.kills) || 0))), heal: Math.max(0, Number(u.heal) || 0),
          taken: Math.max(0, Number(u.taken) || 0), attacks: Math.max(0, Math.trunc(Number(u.attacks) || 0)),
        };
        // the settlement charts' fields (server/match/unitTally.js, which also caps a player's units at what the server
        // credited the player): leader damage on boss fields only, 联防 knock-outs only of a leaker of this field, a
        // summoner only on this player's board
        const types = (/** @type {unknown} */ l) => (Array.isArray(l) && l.length === 4 ? l.map((v) => Math.max(0, Number(v) || 0)) : null);
        const byType = types(u.byType), bossByType = types(u.bossByType);
        if (bossLike && Number(u.boss) > 0) { us.boss = Number(u.boss); if (bossByType) us.bossByType = bossByType; }
        if (byType) us.byType = byType;
        if (spec.kind === 'unite' && u.assist && typeof u.assist === 'object') {
          /** @type {Record<string, number>} */
          const a = {};
          for (const [src, n] of Object.entries(u.assist)) if (src !== pid && B.sources.has(src) && Number.isInteger(n) && /** @type {number} */ (n) > 0) a[src] = Math.min(/** @type {number} */ (n), B.maxTotal);
          if (Object.keys(a).length) us.assist = a;
        }
        if (Number.isInteger(u.ownerUid) && own.all.has(u.ownerUid)) us.ownerUid = /** @type {number} */ (u.ownerUid);
        unitStats.push(us);
      }
      /** @param {unknown} v @returns {number} */
      const stat = (v) => (finiteIn(v, 0, 1e13) ? v : 0);
      perPlayer[pid] = {
        killed, total, leaked, perfect: countedLeaks === 0, layerGains, ...(tempLayerGains ? { tempLayerGains } : {}), coins,
        damageDealt: stat(p.damageDealt), bossDamage: stat(p.bossDamage), healingDone: stat(p.healingDone), deaths: Math.trunc(stat(p.deaths)),
        unitsEnd, unitStats,
      };
      const gone = Array.isArray(p.bandChestsGone) ? [...new Set(p.bandChestsGone.filter((id) => own.chests.has(id)))] : [];
      if (gone.length) perPlayer[pid].bandChestsGone = gone;
      // the HUD capsule's numerator: kept only when the client reported one (an absent value must stay absent — the
      // teammate UI then falls back to `killed`, never to a fabricated 0); clamped to the denominator
      if (Number.isInteger(p.resolved) && /** @type {number} */ (p.resolved) >= 0) perPlayer[pid].resolved = Math.min(total, /** @type {number} */ (p.resolved));
    }
    if (coinsSum > B.bountyCoins + 1e-6) return bad('coins');
    /** @type {CheckedResult} */
    const result = { time: raw.time, reason: /** @type {string} */ (raw.reason), perPlayer, killed: 0, total: 0, errors: Math.max(0, Math.trunc(Number(raw.errors) || 0)) };
    let ownResolved = 0, ownKnown = pids.length > 0;
    for (const pid of pids) {
      result.killed += perPlayer[pid].killed;
      result.total += perPlayer[pid].total;
      if (Number.isInteger(perPlayer[pid].resolved)) ownResolved += /** @type {number} */ (perPlayer[pid].resolved); else ownKnown = false;
    }
    // The FIELD's capsule numerator (Battle.resolved, what the client's own capsule showed), kept as reported and clamped
    // to the field's total — NOT the sum of the players' own numbers: an enemy that spawns on one half and leaks on the
    // other (the 联防 lane, the boss pair's crossing routes) is billed to one player's `total` and to the other's
    // `leakedInTotal`, so each player's own min(total, …) clamps it away (0 and 0 for an enemy the field resolved). The sum
    // is only the fallback of a result with no field-level number; none of either stays absent (the teammate UI then
    // falls back to `killed`, never to a fabricated 0).
    if (Number.isInteger(raw.resolved) && /** @type {number} */ (raw.resolved) >= 0) result.resolved = Math.min(result.total, /** @type {number} */ (raw.resolved));
    else if (ownKnown) result.resolved = Math.min(result.total, ownResolved);
    if (spec.kind === 'unite' && Array.isArray(raw.unspawned)) {
      /** @type {Unspawned[]} */
      const unspawned = [];
      for (const u of /** @type {({ enemyKey?: unknown, sourcePlayerId?: unknown, tag?: unknown, time?: unknown } | null)[]} */ (raw.unspawned)) {
        if (!u || typeof u.enemyKey !== 'string' || !B.keyCounts.has(u.enemyKey)) return bad('unspawned');
        const src = typeof u.sourcePlayerId === 'string' && B.sources.has(u.sourcePlayerId) ? u.sourcePlayerId : null;
        if (!takeSource(u.enemyKey, src)) return bad('unspawned source');
        unspawned.push({ enemyKey: u.enemyKey, sourcePlayerId: src, tag: typeof u.tag === 'string' ? u.tag : null, time: Number(u.time) || 0 });
      }
      if (unspawned.length > B.spawnCount) return bad('unspawned');
      if (unspawned.length) result.unspawned = unspawned;
    }
    return { ok: true, result };
  } catch (e) {
    return bad(`exception: ${e && /** @type {Error} */ (e).message}`);
  }
}
