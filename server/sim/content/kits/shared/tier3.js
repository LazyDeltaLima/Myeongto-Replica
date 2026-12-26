// server/sim/content/kits/shared/tier3.js — helpers and notes of the hand-authored kits for the 21 tier-3 chess (19
// visible + 见行者/巫恋 hidden; formerly tier3.js — the kits live one per file in ../ops/).
//
// export default { [charId]: (bb, chess, def) => Kit } (docs/SIM.md §7.2). `bb` is the skill blackboard at the
// chess's level (normal Lv4 `_a` / elite Lv7 `_b`), `chess` the data/chess.json record (talents incl. module upgrades,
// trait incl. module trait bb), `def` the normalised def. Every number comes from a blackboard; the few values that
// only exist in the text ("三连击", "至多5个", "初始两只", "至多3只") are parsed from the description with fallbacks.
// Profession defaults (server/sim/professions.js) are kept and extended: fastshot fly bonus, instructor, reaperrange,
// hunter ammo, funnel ramp, phalanx guard, merchant drain, tactician reinforcement, underminer module weaken.
// Summons: the match hands 伺夜's 狼群 and 巫恋's 诅咒娃娃 to the player as placeable board pieces (tokens.js kits);
// 伺夜's kit adopts his pack piece instead of adding a second pack, 巫恋's S2 brings her placed doll onto its tile
// (tokens.js releaseSkillSummon), and every summon tile avoids the home tile of an ally that has not (re)deployed yet
// (freeTile). Offensive skills whose own range differs from the attack
// range trigger on that skill range (CUSTOM_RANGE: 松果 shortened range, 见行者 push row — research 03 §1.4).
//
// Client VFX (battle.fx kinds used here, all `{x, y, id, …extra}`): 'aoe' (radius, dmgType), 'strike' (special single
// hit), 'volley' (multi-target shot), 'push', 'pull', 'summon' (token), 'coin' (n), 'dp' (n), 'revive', 'buff',
// 'shield', 'shieldBreak', 'camouflage', 'explode'.
//
// Operator loadouts (DESIGN §16): the kit is built for the SELECTED skill (`bb`, `chess.skill`, `def.skill`) and module
// (talents / trait bb). `skills: { [skillId]: SkillSpec }` holds every selectable skill of the visible chess, the default
// one written inline, the others (altSkills) each built from its OWN record at the chess's level (skillData: Lv4 normal /
// Lv7 elite blackboard, range, charges) — the loader picks the selected one. Talents / trait / install are shared: the
// parts that belong to one skill only (琳琅诗怀雅 bombs, 菲莱 counters, 雪猎 special bullets…) check the selected skill id.
// Triggers come from the data record of each skill (skills[i].trigger: tools/build-data.mjs resolveTrigger — the official
// 技能策略: the class rows for every MANUAL skill, else the basic strategy DEFAULT — on the skill's rangeId box when it has
// one, client AutoChessBattleTrigger, maintainer decision 2026-10-11; 薄绿 S1 keeps the 阵法术师 SEARCH), except the kits' own automatic casts (雪猎 special bullets, 伺夜 S1 / S2's pack check).
// Non-default modules: 能天使 MAR-Y (ASPD vs ground), 琳琅诗怀雅 MER-Y (ATK per payment), 斯卡蒂 DRE-X (× vs blocked), 瑕光 GUA-X (heal × under 50 %), 伺夜 TAC-Y (×165 % trait, pack-blocked enemies taunt +1),
// 空弦 MAR-X (fly ×, profession layer). No in-battle effect here: 忍冬 SOL-Y "首次部署时部署费用-4" (the initial
// deployment is free) and the 集成战略-only ISW-A modules of 琳琅诗怀雅 / 空弦 (their stats and trait cost still apply).

import { absoluteRangeKeys, canTargetEnemy, professionTakes, sortEnemyTargets } from '../../../targeting.js';
import { COLS } from '../../../constants.js';
import { autoPriority, leadsGroup } from '../../../buffs.js';
import { bodyInRange } from '../../../body.js';
import { normalizeChess, normalizeSkill } from '../../../simdata.js';
import { tacticalPoint as sharedTacticalPoint } from '../../tokens.js';
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { KitChess, KitDef, Bb, Grid, Tile, KitSkill } from './tier1.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/**
 * A skill's normalised record (skillData).
 * @typedef {ReturnType<typeof skillData>} SkillData
 */

// ---------------------------------------------------------------------------------------------------------------
// helpers

/** @param {unknown} v @param {number} [d] */
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
/** @param {KitChess} chess @param {KitDef} def */
const defOf = (chess, def) => def ?? normalizeChess(/** @type {NonNullable<KitChess>} */ (chess));
/** @param {KitDef} d @param {number} i */
const talentBb = (d, i) => d?.talents?.[i]?.bb ?? {};
/** @param {KitDef} d */
const traitBb = (d) => d?.traitBb ?? {};
/** Module-only talent (data: `hidden && fromModule`, e.g. 空弦 精锐 "范围内存在地面敌人时攻击速度+8"). @param {KitChess} chess */
const moduleTalentBb = (chess) => (chess?.talents ?? []).find((t) => t && t.hidden && t.fromModule)?.bb ?? null;
/** Id of the SELECTED skill the kit is built for (DESIGN §16: `bb`, `chess.skill` and `def.skill` belong to it). @param {KitChess} chess @param {KitDef} d */
const selectedId = (chess, d) => d?.skill?.id ?? chess?.skill?.skillId ?? null;
/**
 * Normalised record (simdata normalizeSkill shape: bb, rangeGrid, maxCharges, duration, description, trigger) of the
 * selectable skill `id` at this chess's level: the selected one is `def.skill` with the kit's `bb`, any other comes
 * from `chess.skills[]` (DATA §2.2) — every spec of `skills` is built from its own numbers whichever skill is selected.
 * @param {KitChess} chess @param {KitDef} d @param {Bb | null | undefined} bb @param {string} id
 */
function skillData(chess, d, bb, id) {
  if (id != null && selectedId(chess, d) === id && d?.skill) return { ...d.skill, bb: bb ?? d.skill.bb ?? {} };
  const rec = (chess?.skills ?? []).find((s) => s && s.skillId === id);
  return (rec && normalizeSkill({ skill: rec })) || { id, bb: {}, rangeGrid: null, maxCharges: 1, duration: 0, description: '' };
}
/**
 * `{ [skillId]: SkillSpec }` of the non-default selectable skills: `builders[id](skillData(id))` each.
 * @param {KitChess} chess @param {KitDef} d @param {Bb | null | undefined} bb @param {Record<string, (s: SkillData) => KitSkill>} builders
 */
function altSkills(chess, d, bb, builders) {
  /** @type {Record<string, KitSkill>} */
  const out = {};
  for (const [id, build] of Object.entries(builders)) out[id] = build(skillData(chess, d, bb, id));
  return out;
}
/** instant, or charges when the skill stores several (可充能N次). @param {{ maxCharges?: number } | null | undefined} s */
const instantKindOf = (s) => ((s?.maxCharges ?? 1) > 1 ? 'charges' : 'instant');
/** Timed stat skill (迅捷打击 / 攻击力强化 / 防御力强化 …): bb atk / def / max_hp / attack_speed on the operator. */
const statSkill = (/** @type {{ bb?: Bb | null }} */ s) => {
  const b = s.bb || {};
  /** @type {Record<string, number>} */
  const mods = {};
  if (num(b.atk)) mods.atkPct = num(b.atk);
  if (num(b.def)) mods.defPct = num(b.def);
  if (num(b.max_hp)) mods.hpPct = num(b.max_hp);
  if (num(b.attack_speed)) mods.aspd = num(b.attack_speed);
  return { kind: 'duration', mods };
};
/**
 * "范围内存在地面敌人时攻击速度+N" (能天使 MAR-Y trait, 空弦 MAR-Y talent): ASPD buff `key` while at least `cnt` ground
 * enemies stand in the current range.
 * @param {string} key @param {number} aspd @param {number} [cnt]
 */
function groundAspd(key, aspd, cnt = 1) {
  return (/** @type {Battle} */ battle, /** @type {Unit} */ unit) => {
    let on = false;
    battle.every(0.1, () => {
      const n = alive(unit) ? battle.enemiesInKeys(unit.rangeKeys, unit, { canHitFly: true }).filter((/** @type {Unit} */ e) => !e.isFlying).length : 0;
      const want = n >= Math.max(1, cnt);
      if (want === on && (!want || unit.findBuff(key))) return;
      on = want;
      if (want) battle.addBuff(unit, { key, mods: { aspd } });
      else battle.removeBuff(unit, key);
    }, { owner: unit });
  };
}
/** @param {Unit | null | undefined} u */
const alive = (u) => !!(u && u.alive && u.deployed);
/** @param {Unit} u */
const tileKeyOf = (u) => (u.side === 'ally' ? u.tileR * COLS + u.tileC : Math.round(u.y) * COLS + Math.round(u.x));
/** On a tile of `set`: an ally by its tile, an enemy by its body (every tile a huge enemy occupies — sim/body.js). @param {Unit} x @param {Set<number>} set */
const onTiles = (x, set) => (x.side === 'ally' ? set.has(tileKeyOf(x)) : bodyInRange(x, set));
/** @param {Grid | null | undefined} grid @param {Unit} u @param {number} [ext] */
const gridKeys = (grid, u, ext = 0) => absoluteRangeKeys(grid || [[0, 0]], u.tileR, u.tileC, u.dir, ext);
/** @param {Battle} battle @param {string} kind @param {Unit} u @param {object} [extra] */
const fx = (battle, kind, u, extra = {}) => battle.fx(kind, { x: u.x, y: u.y, id: u.id, ...extra });
/** @param {unknown} g @returns {Tile[] | null} */
const copyGrid = (g) => (Array.isArray(g) && g.length ? g.map((p) => [p[0], p[1]]) : null);
const NINE = [[1, -1], [1, 0], [1, 1], [0, -1], [0, 0], [0, 1], [-1, -1], [-1, 0], [-1, 1]];
/** @type {Record<string, number>} */
const CN_NUM = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
/** Number captured by `re` (arabic or a single chinese numeral) in `text`, else `fallback`. @param {unknown} text @param {RegExp} re @param {number} fallback */
function textNum(text, re, fallback) {
  const m = String(text ?? '').match(re);
  if (!m) return fallback;
  return /^\d+(\.\d+)?$/.test(m[1]) ? +m[1] : (CN_NUM[m[1]] ?? fallback);
}
/**
 * A tile a summon may take: inside the field and not reserved (Battle.isReservedTile: nobody on it, no knocked-out
 * operator lying there, not the home tile of an ally that has not deployed yet / waits to redeploy — the initial
 * deployment runs one unit after another: a summon placed while it runs must not steal a later board unit's tile).
 * @param {Battle} battle @param {number} r @param {number} c @param {Unit | null} [src]
 */
function freeTile(battle, r, c, src = null) {
  return Number.isInteger(r) && Number.isInteger(c) && battle.grid.inRect(r, c) && !battle.isReservedTile(r, c, null, src);
}
/** Walkable ground tile a melee summon can stand on. @param {Battle} battle @param {number} r @param {number} c */
const groundTile = (battle, r, c) => battle.grid.groundPassable(r, c) && battle.grid.canStand(r, c);
/**
 * Tactical point (战术点) of a tactician: `prefer` (the board piece's tile, i.e. the player's choice) when usable —
 * free, standable ground (never 深水区: grid.canStand) inside her initial range ("只能部署在召唤者攻击范围内"; the prep
 * already keeps the piece there, PlayerState._legal) —, else the shared tactical point (tokens.js tacticalPoint =
 * Battle.findTacticalPoint: a free walkable tile of its initial range on an enemy ground path first, then the nearest).
 * @param {Battle} battle @param {Unit} unit @param {Tile | null} [prefer]
 */
function tacticalPoint(battle, unit, prefer = null) {
  const inRange = (/** @type {number} */ r, /** @type {number} */ c) => (unit.baseRangeKeys || unit.rangeKeys || []).includes(r * COLS + c);
  if (prefer && freeTile(battle, prefer[0], prefer[1], unit) && groundTile(battle, prefer[0], prefer[1]) && inRange(prefer[0], prefer[1])) return prefer;
  return sharedTacticalPoint(battle, unit);
}

/**
 * Targetable enemies on `keys`, sorted by the unit's priority (at most `n` when n > 0).
 * @param {Battle} battle @param {Unit} unit @param {readonly number[]} keys @param {number} [n] @param {object | null} [profile]
 * @returns {Unit[]}
 */
function enemiesOn(battle, unit, keys, n = 0, profile = null) {
  const list = battle.enemiesInKeys(keys, unit, profile ?? { canHitFly: true });
  sortEnemyTargets(battle, unit, list, /** @type {{ priority?: string | null } | null} */ (profile ?? unit.profile)?.priority ?? null);
  return n > 0 && list.length > n ? list.slice(0, n) : list;
}

/** Whom an enemy aura takes as it enters: a selectable enemy, on the ground only / in the air too (canTargetEnemy profiles). */
const WALK_ONLY = Object.freeze({ canHitFly: false }), ANY_MOTION = Object.freeze({ canHitFly: true });
/** The client's automatic priority of a buff with these mods: the sum of |attribute change| (buffs.js autoPriority). @param {Bb} mods */
const modsPriority = (mods) => autoPriority(Object.entries(mods).reduce((n, [k, v]) => n + Math.abs(k.endsWith('Mul') ? num(v, 1) - 1 : num(v)), 0));
/**
 * Tile aura (the client's AuraAbility): every `interval` s (0 ⇒ call the returned update() yourself, e.g. from a skill
 * onTick) buffs the units of `side` standing on `tiles()` (filter/mods per unit, mods null ⇒ skipped) and drops the buff from
 * units that left. When the source leaves the field every buff goes at once (`_removeBuffWhenAbilityDetached`, on in every aura of these
 * kits); another moment that detaches it is the kit's to tell, by update(). update.clear() removes everything this aura applied, update.count() is how many living units wear its buff.
 * An enemy is checked (its `_targetValidator`: selectable — no 隐匿 / untargetable one —, `ground`: walking ones only) as it
 * enters; one that fails is tried again while it stays, one that passed keeps the aura until it leaves the tiles, hidden again or not.
 * Each source's buff is its own, `<key>:<unit id>`. `independent` (the client buff's `independentCharacterSource`): several
 * sources' all count; without it they are one override group (`group`, default the key): only the strongest counts.
 * `self: false`: not the source itself (`_selfOption` EXCLUDE). `visible`: the units wearing it send its key to the view (an
 * aura whose client buff has an effect). `tick`: the buff's own trigger, `run(x)` on its wearer `first` s after it is on, then
 * every `every` s (the client buff's `firstTriggerInterval`, `triggerInterval`).
 * @param {Battle} battle @param {Unit} unit
 * @param {{ key: string, side: string, tiles: () => Iterable<number> | Set<number> | null | undefined, interval?: number,
 *   active?: () => unknown, filter?: (x: Unit) => unknown, mods: Bb | null | ((x: Unit) => Bb | null), visible?: boolean, independent?: boolean, group?: string,
 *   ground?: boolean, self?: boolean, tick?: { first: number, every: number, run: (x: Unit) => unknown } }} o
 */
function aura(battle, unit, o) {
  /** @type {Set<Unit>} */
  let cur = new Set();
  /** The enemies on the tiles that passed the entry check. @type {Set<Unit>} */
  let entered = new Set();
  const key = `${o.key}:${unit.id}`, group = o.independent ? null : o.group ?? o.key;
  const entry = o.ground ? WALK_ONLY : ANY_MOTION;
  const iv = o.interval ?? 0.2;
  const dur = Math.max(iv * 2, 0.1) + 0.05;
  const drop = (/** @type {Unit} */ x) => { battle.removeBuff(x, key); };
  const onTrigger = (/** @type {{ unit: Unit }} */ c) => o.tick?.run(c.unit);
  const update = () => {
    /** @type {Set<Unit>} */
    const next = new Set();
    /** @type {Set<Unit>} */
    const inside = new Set();
    if (alive(unit) && (!o.active || o.active())) {
      const keys = o.tiles();
      const set = keys instanceof Set ? keys : new Set(keys || []);
      // (an ally token of the enemy side, 白铁's 铁钳号, is an enemy to it: Battle._pushAllyTargets)
      const list = o.side === 'ally' ? battle.allyUnits : battle._allyTargets?.size ? [...battle.enemies, ...battle.allyTargetsInKeys(set, unit)] : battle.enemies;
      for (const x of /** @type {Unit[]} */ (list)) {
        if (!x.alive || !x.deployed || x.hidden || x.kind === 'device') continue;
        if (o.side === 'ally' && !battle.allySelectable(x, unit)) continue; // never a 孤立 unit (炎佑)
        if ((x === unit && o.self === false) || !onTiles(x, set)) continue;
        if (o.side !== 'ally') {
          if (!entered.has(x) && !canTargetEnemy(unit, x, entry)) continue;
          inside.add(x);
        }
        if (o.filter && !o.filter(x)) continue;
        const mods = typeof o.mods === 'function' ? o.mods(x) : o.mods;
        if (!mods) continue;
        const fresh = o.tick && !x.findBuff(key);
        const b = battle.addBuff(x, { key, duration: dur, refresh: 'extend', mods, source: unit, group, groupPrio: group ? modsPriority(mods) : 0, visible: !!o.visible, tags: ['aura'],
          ...(o.tick ? { interval: o.tick.every, onTick: onTrigger } : null) });
        if (b && o.tick && fresh) b._acc = o.tick.every - o.tick.first;
        next.add(x);
      }
    }
    for (const x of cur) if (!next.has(x)) drop(x);
    cur = next;
    entered = inside;
  };
  update.count = () => { let n = 0; for (const x of cur) if (x.alive) n++; return n; };
  update.clear = () => { for (const x of cur) drop(x); cur = new Set(); entered = new Set(); };
  // immediate: installed at construction ⇒ first runs right after the initial deployment (t = 0), not 1 interval later
  if (iv > 0) battle.every(iv, update, { owner: unit, immediate: true });
  battle.on('death', ({ unit: u }) => { if (u === unit) update(); }, { owner: unit });
  return update;
}

/**
 * Whole-field aura that gives one operator its buff (the client's RandomAuraAbility with `_maxNum` 1, `_removeBuffWhenTargetLeave`
 * and `_removeBuffWhenAbilityDetached`: 能天使 天使的祝福, 迷迭香 感知稳定). It attaches as `unit` is deployed (`active` given: while
 * that holds, checked at each deployment and exit) and ends with her. The first operators it finds, then or later, are its first
 * batch: a frame later one of them is picked by the battle's random. The taken-count only grows until the next attach, so when the picked one
 * leaves nobody else takes the buff, nor does that one back on the field. Taken: an operator (profession mask 639: no summon, no
 * walking ally) of any player of the field, the source aside, that Battle.allySelectable passes and `takes` accepts.
 * The buff's key is `<key>:<unit id>`: several sources' all count. `self`: the source wears it too while the aura is attached.
 * docs/rules/sim.md 「아군 한 명을 고르는 오라」.
 * @param {Battle} battle @param {Unit} unit
 * @param {{ key: string, mods: Bb, active?: () => unknown, takes?: (a: Unit) => unknown, self?: boolean, onTake?: (a: Unit) => void }} o
 */
function randomAura(battle, unit, o) {
  const key = `${o.key}:${unit.id}`;
  const here = (/** @type {Unit | null} */ u) => alive(u) && !u?.removed;
  const found = () => battle.allies().filter((a) => a !== unit && a.kind === 'op' && here(a) && battle.allySelectable(a, unit) && (!o.takes || o.takes(a)));
  let seq = 0, attached = false, taken = false, first = true;
  let batch = /** @type {{ cancel(): void } | null} */ (null);
  let pick = /** @type {Unit | null} */ (null), pickSeq = 0;
  const give = (/** @type {Unit} */ a) => battle.addBuff(a, { key, mods: { ...o.mods }, visible: true, source: unit });
  const take = (/** @type {Unit} */ a) => {
    taken = true;
    pick = a; pickSeq = a.deploySeq;
    give(a);
    o.onTake?.(a);
  };
  const detach = () => {
    attached = false;
    if (batch) { batch.cancel(); batch = null; }
    if (pick) battle.removeBuff(pick, key);
    pick = null;
    if (o.self) battle.removeBuff(unit, key);
  };
  const look = () => {
    if (!attached || taken || batch || battle.flags.statsPreview) return;   // (the prep's stats card names nobody the battle draws)
    const list = found();
    if (!list.length) return;
    if (!first) { take(list[0]); return; }
    batch = battle.after(0, () => {
      batch = null; first = false;
      const c = found();
      if (c.length) take(battle.rng.pick(c));
    }, { owner: unit });
  };
  const check = () => {
    const on = here(unit) && unit.deploySeq === seq && (!o.active || !!o.active());
    if (attached && !on) detach();
    if (pick && !(here(pick) && pick.deploySeq === pickSeq)) { battle.removeBuff(pick, key); pick = null; }
    if (on && !attached) {
      attached = true; taken = false; first = true;
      if (o.self) give(unit);
    }
    look();
  };
  battle.on('deploy', ({ unit: u }) => {
    if (u === unit) { if (attached) detach(); seq = unit.deploySeq; }
    check();
  }, { owner: unit });
  battle.on('death', check, { owner: unit });
  battle.on('tick', look, { owner: unit });   // one that could not be selected as it came (a 傀儡师 switching) is tried again while it stays
}

/**
 * Whole-field aura (the client's GlobalAuraAbility): as it attaches it gives its buff to every ally on the field `takes` accepts, the
 * source too, then to each one that comes while it is attached. Each ally is asked once, as the aura attaches or as it comes: one that is
 * 孤立 at that moment (Battle.allySelectable, `opts`) is not tried again, one that has the buff keeps it. Allies of every player of the field: the
 * validator never reads the player side. All the buffs go at once when it detaches or the source leaves. Each source's buff is its own,
 * `<key>:<unit id>`; of one override group (`group`, default the key) only the strongest `value` counts, and the next one takes over at once.
 * It attaches as `unit` is deployed; `manual`: only through the returned attach() / detach() (an ability of a skill's mode, or one
 * cast later). `every` (`_forceTick`, `_interval`): it asks every ally again that often, so one that `takes` no longer accepts loses the
 * buff and one it accepts by now gets it. `unique` (the buff's `overrideType` UNIQUE): an ally that has a buff of the group gets none, and
 * is not tried again while `takes` accepts it. `tick`: the buff's own trigger, `run(a)` on its wearer every `every` s from when it is on,
 * counted only while it is the one of its group that counts;
 * `first` (default `every`): the first one that long after it comes on, 0 = in its first tick (`waitFirstTriggerInterval` off). `buff`: more fields of the buff.
 * docs/rules/sim.md 「필드 전체의 오라」.
 * @param {Battle} battle @param {Unit} unit
 * @param {{ key: string, mods?: Bb, value: number, takes: (a: Unit) => unknown, group?: string, opts?: { ignoreAllyTargetFree?: boolean, trapCategory?: boolean },
 *   manual?: boolean, tags?: string[], every?: number, unique?: boolean, tick?: { every: number, first?: number, run: (a: Unit) => unknown }, buff?: Record<string, unknown> }} o
 */
function globalAura(battle, unit, o) {
  const key = `${o.key}:${unit.id}`, group = o.group ?? o.key, groupPrio = autoPriority(o.value);
  let attached = false;
  let poll = /** @type {{ cancel(): void } | null} */ (null);
  /** The allies whose buff a `unique` group refused. @type {Set<Unit>} */
  const refused = new Set();
  const takes = (/** @type {Unit} */ a) => battle.allySelectable(a, unit, o.opts) && o.takes(a);
  const onTick = (/** @type {{ unit: Unit, buff: BuffRec, dt: number }} */ { unit: a, buff, dt }) => {
    const { every, run } = /** @type {NonNullable<typeof o.tick>} */ (o.tick);
    if (!leadsGroup(a.buffs, buff)) return;
    buff._acc += dt;
    while (buff._acc >= every - 1e-9) { buff._acc -= every; run(a); }
  };
  const deal = (/** @type {Unit} */ a) => {
    if (a.side !== 'ally' || !alive(a) || a.kind === 'device' || a.findBuff(key) || refused.has(a) || !takes(a)) return;
    if (o.unique && /** @type {BuffRec[]} */ (a.buffs).some((b) => b.group === group)) { refused.add(a); return; }
    const b = battle.addBuff(a, { key, mods: o.mods ? { ...o.mods } : null, source: unit, group, groupPrio, tags: o.tags ?? ['aura'], ...(o.tick ? { onTick } : null), ...o.buff });
    if (b && o.tick?.first != null) b._acc = o.tick.every - o.tick.first;
  };
  const look = () => {
    for (const a of battle.allies()) {
      if (!(a.findBuff(key) || refused.has(a)) || takes(a)) continue;
      battle.removeBuff(a, key);
      refused.delete(a);
    }
    for (const a of battle.allies()) deal(a);
  };
  const attach = () => {
    if (attached) return;
    attached = true;
    for (const a of battle.allies()) deal(a);
    if (o.every) poll = battle.every(o.every, look, { owner: unit });
  };
  const detach = () => {
    if (!attached) return;
    attached = false;
    if (poll) { poll.cancel(); poll = null; }
    refused.clear();
    for (const a of battle.allyUnits) if (a.findBuff(key)) battle.removeBuff(a, key);
  };
  battle.on('deploy', ({ unit: u }) => {
    refused.delete(u);
    if (u === unit && !o.manual) attach();
    if (attached) deal(u);
  }, { owner: unit });
  battle.on('death', ({ unit: u }) => { if (u === unit) detach(); }, { owner: unit });
  return { attach, detach };
}

/**
 * "技力光环（同类效果取最高）" (白面鸮, 莫斯提马, 铃兰): a globalAura giving the client's buff `spRecover` (its table row: one override group,
 * priority `sp_recovery_per_sec`) to the allies of `professionMask`.
 * @param {Battle} battle @param {Unit} unit @param {number} value SP per second @param {number} professionMask targeting.js PROF_BITS
 */
function spAura(battle, unit, value, professionMask) {
  if (value > 0) globalAura(battle, unit, { key: 'aura:spRecovery', mods: { spRecoveryFlat: value }, value, takes: (a) => professionTakes(professionMask, a) });
}

/**
 * Deck buff (the client's DeckBuffTalent): from the start of the battle every operator `takes` accepts has it, deployed or not, whether or
 * not the source is on the field. The client merges the deck modifiers of all players before a battle, so it reaches every player's
 * operators. Two sources' are one override group (only the strongest is put on); `independent` (the buff's `disableOverride`): each counts, under
 * `<key>:<unit id>`. docs/rules/sim.md 「편성 버프」.
 * @param {Battle} battle @param {Unit} unit @param {{ key: string, mods: Bb, takes: (a: Unit) => unknown, independent?: boolean }} o
 */
function deckBuff(battle, unit, o) {
  const key = o.independent ? `${o.key}:${unit.id}` : o.key, groupPrio = modsPriority(o.mods);
  if (!(groupPrio > 0)) return;
  const give = () => {
    for (const a of battle.allyUnits) {
      if (a.kind !== 'op' || !o.takes(a) || num(/** @type {BuffRec | null} */ (a.findBuff(key))?.groupPrio) >= groupPrio) continue;
      battle.addBuff(a, { key, mods: { ...o.mods }, groupPrio, persist: true, allowDead: true, source: unit, tags: ['talent'] });
    }
  };
  if (battle.started) give();
  else battle.on('battleStart', give, { owner: unit });
}

/** Buff present exactly while `cond()` holds (checked every tick). @param {Battle} battle @param {Unit} unit @param {string} key @param {() => unknown} cond @param {Bb | (() => Bb)} mods */
function whileTrue(battle, unit, key, cond, mods) {
  battle.on('tick', () => {
    const on = alive(unit) && cond();
    const has = !!unit.findBuff(key);
    if (on && !has) battle.addBuff(unit, { key, mods: typeof mods === 'function' ? mods() : mods });
    else if (!on && has) battle.removeBuff(unit, key);
  }, { owner: unit });
}

/** Team-wide talents never stack: only the lowest-id living carrier of `tag` of this player applies them. @param {Battle} battle @param {Unit} unit @param {string} tag */
function isLeader(battle, unit, tag) {
  /** @type {Unit | null} */
  let best = null;
  for (const a of battle.allyUnits) if (alive(a) && a.ownerId === unit.ownerId && a.mem[tag] && (!best || a.id < best.id)) best = a;
  return best === unit;
}

/** SP gain that respects "no SP while a timed skill runs". @param {Unit | null | undefined} u @param {number} n @param {string} [reason] */
function giveSp(u, n, reason = 'talent') {
  const sk = u?.skill;
  if (!sk || sk.noSkill || !(n > 0) || (sk.active && sk.isTimed)) return 0;
  return sk.gainSp(n, reason);
}

export {
  num, defOf, talentBb, traitBb, moduleTalentBb, selectedId, altSkills, instantKindOf, statSkill, groundAspd, alive,
  onTiles, gridKeys, fx, copyGrid, NINE, textNum, freeTile, groundTile, tacticalPoint, enemiesOn, aura, randomAura, globalAura, spAura, deckBuff, whileTrue,
  isLeader, giveSp,
};
