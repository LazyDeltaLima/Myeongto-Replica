// server/sim/skills.js — skill runtime: SP, charges, trigger rules, kinds, SkillSpec interpretation (DESIGN §5.6).
//
// SP types: 'time' (+spRecovery/s), 'attack' (+1 per attack), 'hurt' (+1 per hit taken), 'none'.
// No SP gain while a duration/ammo/toggle skill is active (not a switch one) or an instant one's skill ability is cast (_spHeld), or while the unit has the noSp flag (阻回: no SP gain of any
// kind — time, attack, hurt or granted). A stunned / frozen / levitated unit (canAct false) neither attacks nor casts, but
// its time SP keeps recovering (PRTS: only 阻回 pauses the SP cooldown; 晕眩 does not — community report #18).
// Charges (maxCharges > 1): SP fills to spCost → +1 charge (SP restarts) until charges == max (SP stays full); a cast spends
// one charge, or all of them and the SP with `cast.spClear` (_spend).
// Trigger rules (the official 技能策略, PRTS 卫戍协议/帮助 §作战阶段 技能操作; data: tools/build-data.mjs resolveTrigger):
//   DEFAULT — the basic strategy: ready + about to attack/heal + enemy / injured ally in the INITIAL range (or blocked by
//   a melee unit) — or, checked every tick, an enemy inside one of the content trigger ranges added with
//   addTriggerRange: 海嗣, 流形;
//   SKILL_RANGE — a MANUAL skill with a 技能范围 of its own: "不通过普通攻击/治疗触发技能，仅在技能范围内存在敌人（无视其
//   不可选中）时释放技能": any living enemy on the trigger grid (the skill range; stealthed / untargetable / flying ones
//   too), checked every tick, no attack needed. Kit option `trigger.allies` (+ `hpAtMost`, default 1): a healable,
//   injured ally of the grid whose HP ratio is at most that instead (an AUTO heal skill's own rule — 古米 S1 waits in
//   its heal mode until it has healed);
//   ACTIVE_RANGE — a kit rule (the data's until maintainer decision 2026-10-11: the owner's rule of 2026-10-05 for a MANUAL
//   skill whose running attack range strictly contains the unit's own range; kits still set it) checks the DEFAULT condition on that larger range (trigger grid = the running
//   range, grown by the unit's permanent rangeExtend unless the skill ignores 攻击距离), every tick, no attack needed —
//   an enemy the unit can target there (or one it blocks), a heal skill an injured ally;
//   TAKE_DAMAGE (ready + just took a hit, cast on the hit: 重装 "不受技能范围影响，受到伤害时释放技能"; client born buff
//   `autochess_trigger_skill[on_take_damage]`), SP_FULL/ALWAYS (as soon as ready),
//   CUSTOM_RANGE (enemy inside the custom trigger grid), SEARCH (an enemy inside the INITIAL range, checked every tick
//   without waiting for an attack: "不受基础策略影响，在初始攻击范围内存在敌人时释放技能" — not any enemy on the field,
//   which burnt the skill on enemies that had just spawned), GDGLOW_SKILL_2 ("全场存在可选目标时释放技能": any enemy on the
//   field — the client's `_GdglowSearchEnemy` counts `UnitManager.enemyCnt`, targetable or not), NEVER/MANUAL (never
//   auto-cast: the kit calls skill.activate() itself); any unknown rule falls back to DEFAULT. Units that never attack
//   (noAttack profiles) evaluate DEFAULT every tick instead.
// MANUAL skills (def.skillType) are cast by the battle's automatic operations (the client's `AutoChessBattleTrigger`;
//   maintainer decision 2026-10-11): every 0.2 s one pass (Battle._autoTriggerPass → autoTrigger below) checks the rules
//   above and casts at once — the first cast ends the pass (one per pass in the whole battle) and blocks its unit for
//   BLOCK_SKILL_TICK passes (`blockTicks`; a charged skill spends its charges ≈ 2.2 s apart); for BORN_TIME after any
//   deployment the unit is in its born state (`bornUntil`), when only the few skills whose prefab refuses it wait
//   (`cast.bornWait`, `CastSkill.UseSkill`) and a 'state' cast ends it. DEFAULT for a MANUAL skill (`_DefaultTriggerSkill`): with a trigger
//   grid (its rangeId) a selectable enemy, ground or air, there; without one, the unit attacking (an attack target in its
//   initial range or one it blocks — its ATTACK / COMBAT state); a kit may narrow the grid's enemies (`triggerProfile`,
//   also CUSTOM_RANGE's) or move its centre (`triggerAt`). TAKE_DAMAGE: the hit itself (onDamaged), or one the cast
//   could not use, seen by the next pass — and every pass SEARCH's condition too (the client sends type 12 down SEARCH's
//   branch, `_TrySearchTarget`: the unit's attack trigger finds a target).
//   AUTO skills are not operations: an AUTO CastSkill / AttachOrDetachSkill (data `cast`, any mode but 'replace': autoCast)
//   is cast on its own tick, as soon as it is available and its prefab's trigger finds a target — at once when the prefab has
//   none —, whatever `trigger` says but NEVER (the kit casts it itself); an AUTO ReplacementSkill (`cast.mode` 'replace',
//   autoReplace) is cast by its prefab's trigger too — on its own tick, its 技力 spent at once, and as an attack starts —, or
//   with none as an attack starts (_replaceTick, onAboutToAttack). A kit with its own automatic
//   cast checks `opCooling`; a cast made by activate() directly is not held back (it still starts the block). While a cast
//   "next attack" waits for its attack, no further charge is cast; a swing of it that ends without its attack (cut, a
//   whiff) spends it (ai.js dropNextAttack).
// Kinds: duration (mods for `duration` s), ammo (mods until `ammo` attacks were made and the last one's cast is over: ammoSpent; optional duration cap),
//   instant (onStart + optional one-shot attack override for the next attack), charges (= instant with charges),
//   passive (always on from deployment, no SP; `affecting`: the client's skill is cast as the operator appears and its
//   effect never ends, `BasicSkill.isAffecting` — a PassiveSkill has none), toggle (stays on until death once activated: an endless buff),
//   switch (data `cast.toggle`, whatever the kit says: the client's ToggleSkill — every cast flips `toggled`; the automatic operations never
//   cast one that is on, so it stays on until its unit leaves, but another unit's TriggerSkill switches it off. Its ability is attached, not
//   cast: no `isAffecting`, so the SP fills again meanwhile and `inUse` is false; `cast.toggle` 2 (AdvancedToggleSkill) is affecting while on and pays
//   its SP as it goes off. Hooks: 'skillToggle' and 'skillSucceed', never 'skillCast' / 'skillStart' / 'skillEnd'. docs/rules/sim.md 「토글 스킬」).
// SkillSpec fields (all optional): ownModes (bool: a 'switch' skill whose kit draws and applies its two modes: never `active`), kind, duration, ammo, spCost, initSp, charges, spType, trigger,
//   castCheck(ctx) (→ bool: replaces the skill prefab's own target trigger, which the automatic operations search before a
//   cast — the client's CastSkill.get_canCastCheck, `_trigger.Search`, read from data `cast.trig` (_trigFound); false: no cast
//   whatever the rule says; of a 'replace' skill the search of its waiting attack too — hookSearch. A summon's trigger
//   (`trig.sel` 'token') answers with the unit it found, its target),
//   mods, flags, targeting {maxTargets, rangeGrid, priority, allInRange, rangeExtend, noRangeExtend (the range ignores
//   the unit's 攻击距离), showOwnRange (rangeGrid only selects targets: the detail card keeps the unit's own range)},
//   attack {dmgType, atkScale, splashRadius, splashScale, hits, projectile, maxTargets, dmgMul, onHit, heal…},
//   heal (bool: heal-type skill for the trigger rule), castHolds (bool: a timed skill's 'state' cast holds the unit's
//   attacks through its skill clip's action), durationAfterCast (bool: its `duration` starts as that action ends), endHolds (bool: that clip comes
//   last in its sequence group, so its action holds the attacks from the end of the skill's `duration`; a number: those seconds;
//   a closing channel: skill.closeCast), onStart(ctx), onEnd(ctx), onHit(ctx), onAttack(ctx), onTick(ctx),
//   onStrike(ctx) / onCastEnd(ctx) (a `castHolds` skill: its skill clip's OnAttack frame and that clip's end; a stun before them loses them, calling onCastCut(ctx) instead; no client cast known: at once;
//   an instant / charge skill's onStrike: the same frame of its 'state' cast, onStart then being what comes as the cast starts, as picking targets for `_selectTargetTiming` 0: skill.castPick),
//   onLead(ctx) (the spell of the group's first ability, a frame after the cast of a skill whose buffs are its next one's — data `cast.buff` 3;
//   false: it found no target),
//   castCarriesOn (bool: its sequence group does not interrupt the clip's ability, `_alsoInterruptCurrentSubAbility` 0: a stun loses no stage, the OnAttack frame is then the clip's end),
//   modsAfterCast (bool: mods / attack come from the ability after the clip, so a stun that loses that ability loses them),
//   durationFromCastWhenCut (bool: the group's time is its longest ability's, `_useLongestAbilityCooldown`: a stun that loses the buff leaves `duration` from the cast).
// ctx passed to spec callbacks: { battle, unit, skill, bb, target?, dealt?, targets?, dt?, reason? }; onAttack's ctx
//   also carries `noAmmo` (set it to true: this attack spends no ammo). onEnd runs while the skill's mods / range are
//   still applied (`active` is already false); they are removed right after it (unless onEnd re-activated the skill).

import { absoluteRangeKeys, canTargetEnemy, trigFirst, trigAllyFirst, trigAllyOrder, ALLY_TRIG_SORTS, elemTaken, professionTakes } from './targeting.js';
import { SEARCH_TARGET_TICKS, attackSearch, castFace, castTurn, clipSide, facingAfter, noteAttackEnd, ownTileFoes, timesOut } from './ai.js';
import { atRootTile } from './body.js';
import { openBareCast, openClosingCast, openLinkCast } from './linkcast.js';
import { stopSteps } from './projectiles.js';
import { BLOCK_SKILL_TICK, COLS, MIN_ANIM_SCALE, TICK } from './constants.js';
/** @import { Battle } from './Battle.js' */
/** @import { Unit } from './units.js' */
/** @import { Buff } from './battle/status.js' */

/**
 * A skill prefab's target trigger (data `cast.trig`, simdata.js normSkillTrig) and the range box cached for it
 * (_trigBoxKeys).
 * @typedef {NonNullable<NonNullable<ReturnType<typeof import('./simdata.js').normSkillCast>>['trig']>} SkillTrig
 * @typedef {{ tile: number, dir: Unit['dir'], ext: number, grid: ReadonlyArray<ReadonlyArray<number>>, keys: number[],
 *   set: Set<number> | null }} TrigBox
 * A content trigger range (addTriggerRange): its entries are ally units, tile-key lists or `{ keys, profile }`.
 * @typedef {(battle: Battle, unit: Unit) => Iterable<any> | null | undefined} TriggerRangeFn — any: entries of three shapes told apart field by field (_extraTriggerSatisfied)
 * A `castHolds` / instant cast's stages (_tickCast, _strikeCast); `late` / `seq`: its place in the coroutine turn (battle/hooks.js _runScheduled).
 * @typedef {{ strikeAt: number | null, endAt: number, late: boolean, seq: number, instant?: boolean, loose?: boolean, cut?: boolean, buffAt?: number, freeTill?: number }} CastStage
 * A 'state' cast playing its begin clip (_beginCast).
 * @typedef {{ until: number, reason: string, free: boolean, late: boolean, seq: number }} BeginCast
 * A timed skill cast whose buff ability waits for its spell (_awaitSpell).
 * @typedef {{ until: number, reason: string, late: boolean, seq: number, lead?: () => void }} SpellWait
 * The ctx a SkillSpec callback gets (header): the battle, the unit, the skill, its blackboard and the call's own fields.
 * @typedef {{ battle: Battle, unit: Unit, skill: SkillRuntime, bb: Record<string, any>, [key: string]: any }} SkillCtx — any: a kit's blackboard and its call fields are read field by field across the kits
 */

const TICK_RULES = new Set(['SP_FULL', 'SEARCH', 'CUSTOM_RANGE', 'SKILL_RANGE', 'ACTIVE_RANGE', 'GDGLOW_SKILL_2']);
/** True when a SkillSpec `targeting` changes the unit's range while the skill runs (Battle._refreshRange). */
/** @param {Record<string, unknown> | null | undefined} tg */
const changesRange = (tg) => !!(tg && (tg.rangeGrid || tg.rangeExtend || tg.noRangeExtend));
/** Enemies that satisfy a content trigger range (any targetable enemy, flyers included). */
const TRIGGER_PROFILE = Object.freeze({ canHitFly: true });
// a skill prefab trigger's selector motion (`_targetMotion`): ground only, air only (_trigFound)
const TRIG_GROUND = Object.freeze({ groundOnly: true });
// an ally selector that takes a 孤立 ally too (_trigAllies)
const FREE_ALLY = Object.freeze({ ignoreAllyTargetFree: true });
const TRIG_AIR = Object.freeze({ canHitFly: true, skipEnemy: (/** @type {Unit} */ e) => !e.isFlying });
/** The selector profile of a skill prefab trigger `t`: by its motion (_trigFound). */
/** @param {SkillTrig} t */
const trigProfile = (t) => ((t.motion & 3) === 1 ? TRIG_GROUND : (t.motion & 3) === 2 ? TRIG_AIR : TRIGGER_PROFILE);
/** An enemy range selector the engine searches (_trigFound, trigTarget): 'range' / 'blocked', enemy side, no subclass filter. */
/** @param {SkillTrig} t */
const trigModelled = (t) => (t.sel === 'range' || t.sel === 'blocked') && t.side === 2 && !t.filter && t.hpAtMost == null;
/** An ally range selector the engine searches (_trigAllies): no filter it does not read, a `_postFilter` it sorts by. */
/** @param {SkillTrig} t */
const trigAllyModelled = (t) => t.sel === 'range' && t.side === 1 && !t.filter && ALLY_TRIG_SORTS.has(t.post);
/** An ally range selector the engine can count (_trigFound): a modelled one, or HP_RATIO_NOT_FULL_ASC (3) — it drops a full ally. */
/** @param {SkillTrig} t */
const trigAllyCounted = (t) => trigAllyModelled(t) || (t.sel === 'range' && t.side === 1 && !t.filter && t.post === 3);
/**
 * The 'skill' animation window the sim reports to the client: `unit.skillAnimUntil` (snapshot.js `animOf` → ANIM.SKILL,
 * and the `['skill', id, 1]` / `0` events). An instant cast and a deploy-time passive both use it.
 */
const SKILL_ANIM_WINDOW = 0.5;

/** gainSp reasons the client recovers through the SpController (`_RecoverMp`): no 「SP n」 over the unit. */
const SP_RECOVERY = new Set(['time', 'attack', 'hurt']);

export class SkillRuntime {
  /**
   * @param {import('./Battle.js').Battle} battle
   * @param {import('./units.js').Unit} unit
   * @param {Record<string, any> | null} def normalised skill def (data) — any: read field by field across this file (a typed def is its own task)
   * @param {Record<string, any> | null} spec SkillSpec from the kit — any: each kit's own fields, read field by field (kits/README.md)
   * @param {Record<string, any>} bb blackboard — any: blackboard values are numbers or strings by key, read per key
   */
  constructor(battle, unit, def, spec, bb = {}) {
    Object.defineProperty(this, 'battle', { value: battle, writable: true, enumerable: false });
    Object.defineProperty(this, 'unit', { value: unit, writable: true, enumerable: false });
    this.def = def || {};
    this.spec = spec || {};
    this.bb = bb;
    const s = this.spec;
    const d = this.def;
    this.id = s.id ?? d.id ?? 'skill';
    this.name = s.name ?? d.name ?? '';
    this.kind = d.cast?.toggle ? 'switch' : s.kind ?? 'instant';
    this.duration = Number.isFinite(+s.duration) ? +s.duration : (d.duration > 0 ? d.duration : 0);
    this.ammo = Math.max(0, Math.floor(+s.ammo || 0));
    this.baseSpCost = Math.max(0, Number.isFinite(+s.spCost) ? +s.spCost : (d.spCost ?? 0));
    this.initSp = Math.max(0, Number.isFinite(+s.initSp) ? +s.initSp : (d.initSp ?? 0));
    this.maxCharges = Math.max(1, Math.floor(s.charges ?? d.maxCharges ?? 1));
    this.spType = s.spType ?? d.spType ?? 'time';
    const trig = typeof s.trigger === 'string' ? { rule: s.trigger } : (s.trigger || d.trigger || {});
    this.rule = String(trig.rule ?? 'DEFAULT').toUpperCase();
    if (this.rule === 'ALWAYS') this.rule = 'SP_FULL';
    if (this.rule === 'MANUAL') this.rule = 'NEVER';
    if (this.rule.startsWith('CUSTOM_RANGE')) this.rule = 'CUSTOM_RANGE';
    this.triggerGrid = trig.grid ?? trig.rangeGrid ?? d.trigger?.grid ?? null;
    // SKILL_RANGE of an official ally row (黍 S3's TRY_SEARCH_ALLY_SKILL): an injured, healable ally of the grid, not an enemy
    this.triggerAllies = !!trig.allies;
    this.healSkill = s.heal ?? (unit.profile && unit.profile.dmgType === 'heal' && !!unit.profile.heal);
    // the official skill strategies automate the manual 开启: only MANUAL skills wait for the operation cooldown
    this.manual = String(d.skillType ?? 'MANUAL').toUpperCase() === 'MANUAL';
    this.blockTicks = 0;          // automatic-operation passes this unit still sits out (BLOCK_SKILL_TICK)
    this._hurt = false;           // TAKE_DAMAGE of an automatic operation: a hit since the unit's last pass
    this.nextCastAt = -Infinity;  // instant / charges with no attack of its own: no cast before (_paceInstant, GitHub #298)
    // how the client casts it (data `cast`, simdata.js normSkillCast; docs/rules/sim.md 「즉발 스킬의 시전」): 'replace' —
    // the cast replaces the unit's next attack; 'state' — the unit stays in its Skill state while the skill ability
    // plays; 'free' — no state change. null (not read): the one-attack-interval rule of #298
    this.cast = d.cast ?? null;
    if (this.autoCast) this.rule = 'SP_FULL';   // (its prefab's trigger asked besides: _trigCast)
    else if (this.autoReplace) this.rule = 'DEFAULT';   // (its prefab's trigger, or the attack: _replaceTick, onAboutToAttack)
    /** @type {BeginCast | null} */
    this._begin = null;           // a 'state' cast playing its begin clip before the skill starts: { until, reason, free } (_beginCast)
    /** @type {SpellWait | null} */
    this._spell = null;           // a timed skill cast whose buffs come with its ability's spell: not `active` yet (_awaitSpell)
    /** @type {{ reason: string } | null} */
    this._replace = null;         // a 'replace' cast waiting for the unit's next attack: { reason }
    if (this.kind === 'passive') this.baseSpCost = 0;
    this._spCostMul = 1;          // content may set spCostMul (e.g. 绝技 ×0.7) — see the accessor below
    this.sp = 0;
    this.charges = 0;
    this.active = false;
    this.toggled = false;         // a 'switch' skill is on
    this.timeLeft = 0;
    this.ammoLeft = 0;
    this.ammoMax = 0;             // ammo kind: the most bullets this activation held (snapshot's draining bar)
    this.ammoRecovered = 0;       // ammo kind: the bullets recoverAmmo gave back this activation
    this.ammoCastUntil = -Infinity;   // ammo kind: the end of a bullet-spending cast its kit makes itself (信仰搅拌机 S3's counter), battle time
    this.pending = false;         // instant/charges: next attack uses spec.attack
    // the charges stored as the last cast went out, before it spent any (_spend): a 蓄力 kit's "cast with every charge
    // stored" (castCharges >= maxCharges — the client's `*_enhance_judge` CompareCharSkillAvailableCnt), which a
    // `cast.spClear` cast's emptied bar no longer shows
    this.castCharges = 0;
    this.activations = 0;
    this.lastStart = -Infinity;
    this._buffKey = `skill:${unit.id}`;
    /** @type {number[] | null} */
    this._trigKeys = null;
    /** @type {Set<number> | null} */
    this._trigSet = null;
    /** @type {Map<SkillTrig, TrigBox> | null} */
    this._trigBox = null;         // _trigBoxKeys' range boxes: Map trigger → { tile, dir, ext, grid, keys }
    this._trigNextTick = 0;       // the battle tick its target trigger may search again (_trigTurn)
    /** @type {TriggerRangeFn[]} */
    this.triggerRanges = [];      // content trigger ranges (addTriggerRange)
    /** @type {null | (() => number[] | null)} content: the [row, col] the trigger grid is centred on instead of the unit's tile (null: no tile) */
    this.triggerAt = null;
    /** @type {null | object} content: the profile a trigger grid's enemy check uses instead of TRIGGER_PROFILE (ground and air) */
    this.triggerProfile = null;
    this.noSkill = !spec;         // unit without any skill spec
  }

  /**
   * Change the trigger rule and grid mid-battle — a kit whose skill's running range changes with its own use (薇薇安娜 S3:
   * "首次技能结束后，本技能的技能范围永久扩大至3-2" — ACTIVE_RANGE on 3-2 from then, DEFAULT again at her next deployment).
   * `grid`: a facing-RIGHT [dRow, dCol] grid (ACTIVE_RANGE / SKILL_RANGE / CUSTOM_RANGE), or null. (0.2.0 WE2, additive.)
   * @param {string} rule @param {number[][]|null} [grid]
   */
  setTrigger(rule, grid = null) {
    this.rule = String(rule ?? 'DEFAULT').toUpperCase();
    this.triggerGrid = Array.isArray(grid) && grid.length ? grid : null;
    this._trigKeys = null;
    this._trigSet = null;
  }

  /**
   * Extra DEFAULT-trigger range (海嗣 "攻击范围视为自身攻击范围的延伸", 流形): `fn(battle, unit)` returns a list whose
   * entries are ally units (their current `rangeKeys` count while they are on the field), arrays of absolute tile
   * keys, or `{ keys, profile }` — tile keys with the enemy profile the effect selects by (`canHitFly` false: ground
   * enemies only — 0.2.0 WV, additive; the summon areas of upstream's 召唤师 自选 kits used it). A targetable enemy (flyers included unless the entry's profile says otherwise) on those tiles
   * satisfies the DEFAULT rule (and unknown DEFAULT-like rules); it is checked every tick, since the unit itself may
   * have nothing to attack. Returns an unregister fn.
   * @param {TriggerRangeFn} fn
   */
  addTriggerRange(fn) {
    if (typeof fn !== 'function') return () => {};
    this.triggerRanges.push(fn);
    return () => { const i = this.triggerRanges.indexOf(fn); if (i >= 0) this.triggerRanges.splice(i, 1); };
  }

  /** An enemy inside one of the content trigger ranges. */
  _extraTriggerSatisfied() {
    const b = this.battle;
    const u = this.unit;
    for (const fn of this.triggerRanges) {
      const list = b._safe(() => fn(b, u), 'skill.triggerRange', u);
      if (!list || typeof list[Symbol.iterator] !== 'function') continue;
      for (const x of list) {
        let keys = null, prof = TRIGGER_PROFILE;
        if (Array.isArray(x)) keys = x;
        else if (x && typeof x === 'object' && x.side === 'ally' && x.alive && x.deployed && !x.hidden) keys = x.rangeKeys;
        else if (x && typeof x === 'object' && Array.isArray(x.keys)) { keys = x.keys; if (x.profile) prof = x.profile; }
        if (keys && keys.length && b.enemiesInKeys(keys, u, prof).length) return true;
      }
    }
    return false;
  }

  get spCost() {
    const c = Math.floor(this.baseSpCost * this.spCostMul + (this.unit.s ? this.unit.s.spCostFlat : 0));
    // content writes spCostMul / spCostFlat: a NaN/Infinity cost would freeze SP forever — use the base cost instead
    return Number.isFinite(c) ? Math.max(0, c) : this.baseSpCost;
  }

  /** SP cost multiplier (content-writable). Invalid values count as 1; SP/charges are re-normalised immediately. */
  get spCostMul() { return this._spCostMul; }
  set spCostMul(v) {
    this._spCostMul = typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 1;
    if (this.unit) this._normalize();
  }

  get ready() { return !this.noSkill && this.kind !== 'passive' && this.charges >= 1; }

  /** Its mods, range and attack hold while it is `active`, not for one cast. */
  get isTimed() { return this.kind === 'duration' || this.kind === 'ammo' || this.kind === 'toggle' || this.kind === 'switch'; }

  /** A timed skill that runs, or is cast and waits for its spell (_awaitSpell): not castable, its SP held. Never a 'switch' one (`toggled`). */
  get running() { return this.isTimed && this.kind !== 'switch' && (this.active || !!this._spell); }

  /** The skill is on, or cast and waiting for its spell: the client's `isAffecting` from ON_SKILL_START on, what a 'skillCast' listener asks. A passive is not, nor a 'switch' skill that is on, but for an AdvancedToggleSkill. */
  get inUse() {
    if (this.kind === 'switch') return this.toggled && this.cast?.toggle === 2;
    return this.kind !== 'passive' && (this.active || !!this._spell);
  }

  /** The running skill's own mods, range and attack are on: not before the buff that ends a sequence group (`modsAfterCast`). */
  get modsOn() { return this.active && !this._castLost; }

  /** @param {Record<string, unknown>} [extra] @returns {SkillCtx} */
  _ctx(extra) { return { battle: this.battle, unit: this.unit, skill: this, bb: this.bb, ...extra }; }

  /** @param {string} fnName @param {Record<string, unknown>} [extra] */
  _call(fnName, extra) {
    const fn = this.spec[fnName];
    if (typeof fn !== 'function') return undefined;
    return this.battle._safe(() => fn(this._ctx(extra)), `skill.${fnName}`, this.unit);
  }

  /**
   * The official 技力 (PRTS 技能: "可充能X次…当前技力上限等于该技能技力需求的X倍"): the stored charges × cost plus the SP
   * towards the next one — what 联防 carries (BattleResult unitsEnd `sp`; reset rebuilds the charges from it).
   */
  get spTotal() {
    if (this.noSkill || this.kind === 'passive') return 0;
    const cost = this.spCost;
    return this.charges >= this.maxCharges ? this.maxCharges * cost : this.charges * cost + this.sp;
  }

  /**
   * Set the official 技力 to `total` (charges rebuilt, nothing fired — a 修改, not a gain): the 联防 carry, applied again
   * once the deployment is done (Battle._deploy). A passive skill, or a timed one that runs already, is left as it is.
   * @param {number} total
   */
  setSpTotal(total) {
    if (this.noSkill || this.kind === 'passive' || this.running || !Number.isFinite(total)) return;
    this.sp = 0;
    this.charges = 0;
    this.gainSp(Math.max(0, total), 'init', true);
    if (this.spCost <= 0) this.charges = this.maxCharges;
  }

  /**
   * Called on every (re)deployment. `carry` = { sp } for unite (联防) helpers: their 技力 at the end of their own combat
   * (unitsEnd `sp` = spTotal, rebuilt into charges here). Nothing else of the skill is carried — PRTS 卫戍协议/帮助 §联防阶段
   * "将对应单位的生命比例、技力修改至与上一阶段结束时相同": a skill that was running enters 联防 switched off, with the SP it
   * had left (spent at its activation: 0 for a one-charge skill — PRTS 技能 "触发技能后…消耗相应的技力").
   * @param {{ sp?: number } | null} [carry]
   */
  reset(carry = null) {
    this.active = false;
    this.toggled = false;   // (`ToggleSkill.OnInit`: every deployment starts switched off)
    this.pending = false;
    this.timeLeft = 0;
    this.ammoLeft = 0;
    this.ammoMax = 0;
    this.charges = 0;
    this.sp = 0;
    this._trigKeys = null;
    this._trigSet = null;
    this._trigNextTick = 0;   // (`SelectorTrigger.Reset`: the period starts over with a search at once)
    this.blockTicks = 0;
    this._hurt = false;
    this.nextCastAt = -Infinity;
    this._replace = null;
    this._begin = null;
    this._spell = null;
    /** @type {CastStage | null} */
    this._castStage = null;
    /** @type {number} */
    this._durationFrom = 0;
    this._castLost = false;
    /** @type {number} the last tick before the first spell of a timed skill whose kit times its own clip ability (keepsState) */
    this._preEnd = -Infinity;
    /** @type {string | null} the reason of a cast whose attack (`spec.attack`) has not started (attackCastStarts) */
    this._attackCast = null;
    /** @type {number} the instant cast's skill ability is cast until then (Infinity: while its Skill state lasts) — _spHeld */
    this._castHeld = 0;
    this._offPending = false;
    /** the end clip's scale a kit's onEnd set (endClipScale), read as the 'skill' off event goes out */
    this._endClipScale = 1;
    /** the s its ability's end clip still plays as the skill ends (endClip) */
    this._endClipRest = 0;
    /** @type {(() => void) | null} the closing channel a kit's onEnd cast (closeCast): what throws its projectiles */
    this._closeFire = null;
    /** @type {any} a kit's own pick of targets as the cast starts (`_selectTargetTiming` 0), in the kit's own shape */ // any: each kit reads its own shape back (Unit, Unit[], tiles — op-blaze2 / op-chnut …)
    this.castPick = null;
    /** The strike of a 'replace' cast's attack is running (fireReplacement): 1, and 2 once the kit found no target there (strikeNoTarget). */
    this._replStrike = 0;
    if (this.unit) this.unit.skillStateUntil = 0;
    if (this.noSkill) return;
    if (this.kind === 'passive') {
      this._startPassive();
      return;
    }
    this.sp = 0;
    this.gainSp(carry && Number.isFinite(carry.sp) ? /** @type {number} */ (carry.sp) : this.initSp, 'init', true);
    // a free (spCost 0) non-passive skill is available once per deployment
    if (this.spCost <= 0) this.charges = this.maxCharges;
    // (not in the stats preview, which counts no skill that runs for a time: Match._unitStatsOf)
    if (this.spec.activateOnDeploy && !this.battle.flags.statsPreview) this.activate('deploy');
  }

  _startPassive() {
    this.active = true;
    this._applyMods();
    // (an AppearSkill: `OnBorn` casts its ability, after the unit has its global buffs — `Character.OnBorn`)
    // `OnBorn` → `UseSkill` → `BasicSkill.Cast` (its `_switchToState` off, as 琳琅诗怀雅 S1 / S2's): the ability's cast start
    // (ON_SKILL_START) and then `OnCastSucceed` (ON_SKILL_CAST_SUCCEED), as any cast that casts its ability at once
    if (this.spec.affecting) this._castStarts('passive');
    this._call('onStart', { reason: 'passive' });
    if (this.spec.affecting) this._castSucceeds('passive');
    // A deploy-time passive (琳琅诗怀雅 S1 仗义疏财 / S2 “见面礼”: kind 'passive' with no duration) never goes through
    // `activate()`, so the client saw no 'skill' event at all and its model never played the skill clip the manifest
    // carries for it (player report follow-up: the 57 instant clips with no Begin / own Idle — 2 of them passives;
    // 凯瑟琳 S1 is `kind: instant` in the sim and already casts). Fire the same bounded window an instant cast uses, so
    // the actor plays that clip once and then goes back to its idle with attacks on the normal clip. A PASSIVE skill WITH a
    // duration (部署后 … for `duration` s: 缄默德克萨斯 S1–S3, 野鬃 S1, 伊内丝 S3, 耀骑士临光 S2, 止颂 S2) is no 'passive' here: its kit
    // writes it as a duration skill every deployment starts (`kind: 'duration', activateOnDeploy`), whose 'skill' events and
    // UF.SKILL tell the view its window (test/sim/deploy-passive-window.test.js).
    if (!this.noSkill && !(this.duration > 0)) {
      const b = this.battle;
      const u = this.unit;
      b._ev(['skill', u.id, 1]);
      u.skillAnimUntil = b.time + SKILL_ANIM_WINDOW;
      b.after(SKILL_ANIM_WINDOW, () => { if (u.alive) b._ev(['skill', u.id, 0]); }, { owner: u });
    }
  }

  _applyMods() {
    const s = this.spec;
    if (s.mods || s.flags) {
      this.battle.addBuff(this.unit, { key: this._buffKey, mods: s.mods || null, flags: s.flags || null, tags: ['skill'] });
    }
    if (changesRange(s.targeting)) this.battle._refreshRange(this.unit);
  }

  _removeMods() {
    this.battle.removeBuff(this.unit, this._buffKey);
    if (changesRange(this.spec.targeting)) this.battle._refreshRange(this.unit);
  }

  /** Add SP (fires the `spGain` hook). Ignored while a duration/ammo/toggle skill runs (its bar shows the skill). */
  // ignoreLock is a forced gift: the client's `ModifySp` node with `_forceFlag` (`Entity.DoApplyModifier` adds a forced SP
  // modifier whatever holds the SP recovery; an unforced gain is dropped while SP_RECOVER_STOPPED — the skill's own hold,
  // 阻回). A caller sets it when its buff template's node is forced, never as a convenience (docs/rules/sim.md
  // 「스킬 능력이 시전 중이면 SP가 멈춘다」 lists them); reason 'init' is forced too.
  // A gift that lands shows 「SP n」 over the unit, as the client's ModifySp does; the recoveries (SP_RECOVERY) go through
  // the SpController and show nothing. noText: the gift's node has `_dontShowSpUI` (or the client hides it in code) —
  // docs/rules/ui.md 「머리 위 SP·코스트 글자」.
  /** @param {number} amount @param {string} [reason] @param {boolean} [silent] @param {{ ignoreLock?: boolean, noText?: boolean }} [opts] */
  gainSp(amount, reason = 'time', silent = false, { ignoreLock = false, noText = false } = {}) {
    if (this.noSkill || this.kind === 'passive' || !(amount > 0)) return 0;
    if (this.running && reason !== 'init' && !ignoreLock) return 0;
    // an instant cast's ability holds the recoveries (`SpController._RecoverMp` unforced: time, attack, hurt) and the unforced
    // gifts alike (_spHeld)
    if (reason !== 'init' && !ignoreLock && this._spHeld()) return 0;
    // 阻回 (the operators' 凋亡 burst, damage.js): "停止并阻止任意形式的技力回复" — no SP of any kind (time, attack, hurt, gifts)
    if (reason !== 'init' && !ignoreLock && this.unit.s.flags.noSp) return 0;
    let cost = this.spCost;
    if (this.charges >= this.maxCharges && this.sp >= cost) return 0;
    let amt = amount;
    const b = this.battle;
    if (!silent && b._hooks.spGain) {
      const ctx = { unit: this.unit, amount: amt, reason, skill: this };
      b.emit('spGain', ctx);
      amt = Number.isFinite(ctx.amount) ? ctx.amount : 0;
      if (!(amt > 0)) return 0;
      // handlers may change the cost (spCostMul), end the skill or kill the unit: re-read, never use a stale cost
      if (this.kind === 'passive' || this.noSkill) return 0;
      cost = this.spCost;
      if (this.charges >= this.maxCharges && this.sp >= cost) return 0;
    }
    if (cost <= 0) return 0; // free skills never recharge (see reset)
    this.sp += amt;
    // within 1e-9 of the cost is the cost (the timer tolerance of `timeLeft` below; PR #402): 300 time gains of 1/30 SP
    // add up to 9.999999999999975 in floating point, which held a 10-SP charge one tick
    while (this.sp > cost - 1e-9 && this.charges < this.maxCharges) {
      this.charges++;
      if (this.charges < this.maxCharges) this.sp = Math.max(0, this.sp - cost);
      else this.sp = cost;
    }
    if (this.charges >= this.maxCharges) this.sp = cost;
    if (!silent && !noText && !SP_RECOVERY.has(reason)) b.headText(this.unit, 'sp', amt);
    return amt;
  }

  /**
   * The skill holds its owner's SP recovery: its skill ability is affecting (the client's `BasicSkill.UpdateSpRecovery`, every
   * tick: the skill is its owner's attribute modifier while `isAffecting`, and its `abnormalFlagMask` is SP_RECOVER_STOPPED —
   * docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」). A timed skill affects while it runs; any other while its ability
   * is cast (`Ability.isAffecting` = casting): a 'state' cast until its Skill state ends (its action, the projectiles it waits
   * for; a stun ends it), a 'free' cast for its action, a cast that took the unit's next attack through that attack's swing
   * and recovery (`atkCastSkill`), not while it waits for the attack; a cast with no action of its own for the frame before
   * its spell and the frame after it (the two waits of an `ActiveBuffAbility` / `EmptyAbility`: the unit's ticks of the two
   * frames after the cast see it casting — _instantStrike, _tickCast). Not a skill whose prefab lets the SP recover
   * (`_allowSpRecoveryWhenAffecting`: `cast.spAffect`).
   */
  _spHeld() {
    if (this.cast?.spAffect) return false;
    if (this.running || (this.kind === 'switch' && this.inUse)) return true;
    const u = this.unit;
    if (u.atkCastSkill) return true;
    if (this._castStage?.loose) return true;   // (the ability waits before its spell: _instantStrike)
    const held = /** @type {number} */ (this._castHeld);   // (set by reset)
    if (held > 0) {
      const until = held === Infinity ? /** @type {number} */ (u.skillStateUntil) : held;
      if ((u.canAct || this.keepsState) && until > this.battle.time + 1e-9) return true;
      this._castHeld = 0;
    }
    return false;
  }

  /** Re-establish sp/charges invariants after an SP-cost change (e.g. content sets spCostMul mid-battle). */
  _normalize() {
    if (this.noSkill || this.kind === 'passive') return;
    const cost = this.spCost;
    if (cost <= 0) { if (this.sp > 0) { this.sp = 0; this.charges = this.maxCharges; } return; } // became free
    while (this.sp > cost - 1e-9 && this.charges < this.maxCharges) {   // (the 1e-9 of gainSp)
      this.charges++;
      this.sp = this.charges < this.maxCharges ? Math.max(0, this.sp - cost) : cost;
    }
    if (this.sp > cost) this.sp = cost;
  }

  /**
   * The running skill's part of its unit's tick, after the unit's buffs and before its block search (battle/lifecycle.js
   * _tickAlly): its onTick and its duration. The client counts a skill's duration in its unit's `Entity.OnTick` — the
   * skill ability's timer (`ActiveBuffAbility`: the lifetime is its cooldown, the longest of its buffs' durations;
   * `Ability.OnTick`) and the skill's buffs (`BuffContainer.Tick`), both before `_SearchBlockee`; `BasicSkill.OnTick`
   * then sees the ability no longer affecting and calls `OnSkillEnd`. Here the end comes with the duration.
   * @param {number} dt
   */
  tickActive(dt) {
    if (this.noSkill) return;
    if (this.kind !== 'passive' && this.sp > this.spCost) this._normalize();
    if (this._begin) { this._tickBegin(); return; }
    if (this._spell) { this._tickSpell(); return; }
    if (this._castStage?.instant || (this._castStage && this.active)) this._tickCast();   // (an instant skill itself has ended)
    if (this.active && this.kind !== 'passive') {
      if (this.spec.onTick) this._call('onTick', { dt });
      // (`durationAfterCast`: the skill's buff comes after its cast in a sequence group, 森蚺 S3: its time starts as that clip's action ends. The
      // group's cooldown timer runs from the cast and a stun leaves it alone, so a stun does not bring the end forward: `Ability.FinishIfNot`)
      if (this.spec.durationAfterCast && /** @type {number} */ (this._durationFrom) > this.battle.time + 1e-9) return;
      if (this.kind === 'duration' || (this.kind === 'ammo' && Number.isFinite(this.timeLeft))) {
        this.timeLeft -= dt;
        if (this.timeLeft <= 1e-9) { this.end('duration'); }
      }
    } else if (this.active && this.kind === 'passive' && this.spec.onTick) {
      this._call('onTick', { dt });
    }
  }

  /** The skill's tick after its unit's block search (`BasicSkill.Tick`): SP regen, tick-based triggers. @param {number} dt */
  tick(dt) {
    if (this.noSkill) return;
    const u = this.unit;
    // natural SP recovery stops only under 阻回 (noSp; a skill whose ability is affecting holds it too: _spHeld) — not while 晕眩 / 冻结 / 浮空
    // keep the unit from acting: PRTS 技能 "在阻回状态或技力条已满时，保留剩余冷却时间，计时暂停"; PRTS 异常效果 STUNNED
    // "无法攻击、释放技能、阻挡敌人类单位" says nothing of SP (community report #18: 洛洛's S2 self-stun froze her SP)
    if (this.spType === 'time' && !this._spHeld() && !u.s.flags.noSp && u.alive && u.deployed && !u.hidden) {
      const rate = u.s.spRecovery;
      if (rate > 0) this.gainSp(rate * dt, 'time');
    }
    const due = this._replaceTick();
    if (!u.canAct) return;
    if (!this.ready || u.s.flags.silence || u.s.flags.skillLock) return;
    if (this.running || this.toggled) return;
    // a MANUAL skill is cast by the automatic operations only (Battle._autoTriggerPass → autoTrigger)
    if (this.autoOp) return;
    // a cast "next attack" still waits for its attack: another charge now would be spent on the same attack
    if (this.pending) return;
    // an instant / charge skill with no attack of its own is cast at most once per attack interval of its unit
    // (activate sets nextCastAt; GitHub #298): the casts checked here wait for it — the unit's attacks are not touched
    if (!this.isTimed && !this.spec.attack && this.battle.time < this.nextCastAt - 1e-9) return;
    // (`CastSkill.IsAvailable` asks the ability's cooldown too, before the trigger searches)
    if (this.autoCast) { this._trigCast(); return; }
    if (this.autoReplace) { if (due && this._trigHit()) this.activate('DEFAULT'); return; }
    if (TICK_RULES.has(this.rule)) {
      if (this._tickRuleSatisfied()) this.activate(this.rule);
    } else if (this.rule !== 'TAKE_DAMAGE' && this.rule !== 'NEVER') {
      // DEFAULT (and unknown rules) for units that cannot attack right now: check the initial range every tick;
      // content trigger ranges are checked every tick for everyone (nothing may be in the unit's own range)
      const prof = u.profile;
      if (prof && (prof.noAttack || (prof.noAttackUnlessSkill && !this.active))) {
        if (this._defaultCondition()) this.activate('DEFAULT');
      } else if (this.triggerRanges.length && !this.healSkill && this._extraTriggerSatisfied()) this.activate('DEFAULT');
    }
  }

  /**
   * The attack search of a unit whose 'replace' cast waits for that attack with a target trigger of its own (the client's
   * `ReplacementSkill.TryHookSearchTarget`: 塞雷娅 S1's ally condition, the free tile of 黑键 S2 / W S2 …), asked by the
   * attack loop once the attack is ready (`Character._SearchAttackTarget` asks `get_isReady` first; ai.js tickAlly). With
   * `cast.cancel` (`_cancelIfSearchTargetFailed`) a forced search, no period; nobody found: the cast is dropped, its 技力
   * lost (`UnregisterReplacement`; only a target dying in the wind-up gives it back — ai.js dropNextAttack). Without it the
   * search shares the period of the skill's own tick (_replaceTick), and the cast waits on. Either way a tick that finds
   * nobody has no attack. While the attack cools down the trigger is not asked: a condition that fails and holds again by
   * then changes nothing. Returns whether it found one, null for any other unit (its attack's own search).
   * @returns {boolean | null}
   */
  hookSearch() {
    if (!this.pending || this.cast?.mode !== 'replace' || !this.cast.trig) return null;
    const found = this.trigSearch(this.cast.cancel);
    if (!found && this.cast.cancel) this.end('withdrawn');
    return found;
  }

  /**
   * An AUTO ReplacementSkill the engine casts (a rule NEVER one: its kit does): by its prefab's target trigger on its own
   * tick (_replaceTick) and as an attack starts (onAboutToAttack), with no `_trigger` only there; `trigger` says nothing.
   */
  get autoReplace() { return !this.manual && this.cast?.mode === 'replace' && this.kind !== 'passive' && !this.isTimed && this.rule !== 'NEVER'; }

  /**
   * The tick of an AUTO ReplacementSkill with a target trigger (the client's `NextAttackOrCombatSkill.DoTick`; `cast.attackOnly`:
   * a ReplacementSkillFixed, whose own does nothing): whether that trigger searches this tick. It does before the 技力 is
   * looked at — a skill not ready, a silenced or stunned unit and a cast that already waits spend the period too —, but not
   * while the skill ability is being cast (`isReadyIgnoreAttachAndCooldown`).
   */
  _replaceTick() {
    const c = this.cast;
    if (!this.autoReplace || !c?.trig || c.attackOnly) return false;
    if (this.unit.atkCastSkill && this.unit.castLeft > 0) return false;
    return this._trigTurn();
  }

  /**
   * An AUTO skill cast on its own tick (_trigCast), never before an attack: the client's `CastSkill.OnTick` (its subclasses
   * CastSkillWithLimitTimes, CastSkillWithSuspendable and CastTokenSkill change nothing there) and `AttachOrDetachSkill.OnTick`.
   * Not a ReplacementSkill (`cast.mode` 'replace'), a skill whose cast is not read (`cast` null) or a rule NEVER one (the kit casts it).
   */
  get autoCast() { return !this.manual && !!this.cast && this.cast.mode !== 'replace' && this.rule !== 'NEVER'; }

  /** A skill the battle's automatic operations cast (a MANUAL skill on any rule but NEVER). */
  get autoOp() { return this.manual && !this.noSkill && this.kind !== 'passive' && this.rule !== 'NEVER'; }

  /** The automatic operations of a MANUAL skill are blocked for this unit (BLOCK_SKILL_TICK passes after a cast). */
  _opCooling() { return this.manual && (this.blockTicks > 0 || this._born()); }

  /**
   * The unit is in its born state (constants.js BORN_TIME after a deployment) and this skill may not be cast there: only
   * a `CastSkill` whose prefab flag for its kind of cast is off (`cast.bornWait`: `_canSwitchDuringBorn` for a 'state'
   * cast, `_canCastDuringBorn` else) — `CastSkill.UseSkill` checks `Character.CheckIsBornState`; every other skill class
   * (ReplacementSkill, ToggleSkill, AppearSkill, AttachOrDetachSkill) and nearly every CastSkill is cast there.
   */
  _born() { return !!this.cast?.bornWait && this.battle.time < (this.unit.bornUntil ?? -Infinity) - 1e-9; }

  /**
   * Whether the client's `CastSkill.OnTick` casts this AUTO skill now, for a kit that casts its summon's from its own tick
   * (W's 此面向敌, 黑键's 旧日残影), asked every tick: what tick() and _trigCast ask of the skills the engine casts — a unit able
   * to act and not silenced, a search of its trigger that finds a target, then no born state. No `_trigger`: false.
   */
  trigDue() {
    const u = this.unit, f = u.s.flags;
    return !!this.cast?.trig && u.canAct && !f.silence && !f.skillLock && this.trigSearch() && !this._born();
  }

  /**
   * One automatic-operation check of this unit's MANUAL skill (Battle._autoTriggerPass; the client's
   * `AutoChessBattleTrigger._TryTriggerSkill` → `_DoDefaultCheck` → the rule): ready, able, not held by its skill ability
   * (nextCastAt) and its rule met → cast at once (`UseSkill`: a 'state' cast cuts the swing, a 'replace' one arms the next
   * attack). Returns true when it cast.
   */
  autoTrigger() {
    const hurt = this._hurt;
    this._hurt = false;
    if (!this.autoOp) return false;
    const u = this.unit;
    if (!u.alive || !u.deployed) return false;
    // a rule of the skill's own (流形's MLYSS_WTRMAN token branch, content/tokens.js): it checks what it needs (canAutoCast)
    if (this.spec.autoTrigger) return this._call('autoTrigger', {}) === true;
    if (!this.canAutoCast) return false;
    // the skill's own target trigger: the client's `_DoDefaultCheck` also asks CastSkill.get_canCastCheck, which fails when
    // the skill prefab's `_trigger` finds no target — whatever the rule (SP_FULL too), and a blocked enemy alone does not
    // cast a skill whose trigger looks only in its range box (its search period, trigSearch, is over by every pass: 0.2 s)
    if (!this._trigHit()) return false;
    let ok;
    // TAKE_DAMAGE: a hit the born buff could not cast on (onDamaged), or SEARCH's condition — the client pass sends type 12
    // down SEARCH's branch (`_TryTriggerSkill` jump table: types 2 and 12 → `_DoDefaultCheck` + `_TrySearchTarget`), and
    // `_TrySearchTarget` asks the unit's attack trigger (`Character.attackTrigger.Search(false)`; a NeverTrigger attack:
    // its `rangeToShow` selector) — a target of its attack in range, or one it blocks; no skill-specific part
    if (this.rule === 'TAKE_DAMAGE') ok = hurt || this._searchTarget();
    else if (this.rule === 'SEARCH') ok = this._searchTarget();
    else if (TICK_RULES.has(this.rule)) ok = this._tickRuleSatisfied();
    else ok = this._autoDefault();
    if (!ok) return false;
    // the skill ability finds no target to take as it is cast (_needFound): `CastSkill.DoCast` spends nothing. A 'state' cast
    // has already switched its unit to its Skill state (`CastSkill.UseSkill` → `SwitchToSkillState`, true — the pass counts it
    // as a cast and blocks the unit), whose start fails (`SkillState._StartSkill` → `BasicSkill.Cast` false → `_DoStartSkill`
    // → IDLE): the swing in progress is cut and the unit leaves its attack state; any other cast is refused (`UseSkill` →
    // `BasicSkill.Cast` false) and the pass goes on
    if (!this._needFound()) {
      if (this.cast?.mode !== 'state') return false;
      this._enterSkillState({ action: 0 });
      u.atkSpell = 0;
      u.atkIdleAt ??= this.battle.time;
      return true;
    }
    return this.activate(TICK_RULES.has(this.rule) || this.rule === 'TAKE_DAMAGE' ? this.rule : 'DEFAULT');
  }

  /**
   * SEARCH's condition in an automatic-operation pass (the client's `AutoChessBattleTrigger._TrySearchTarget`): the unit's
   * attack trigger searches — the same trigger and period as its attack loop's (ai.js attackSearch), so a pass within the
   * period of the last search finds nobody, and one that searches holds the attack loop's back. A unit that does not attack
   * now has a NeverTrigger: its shown range is searched instead, with no period.
   */
  _searchTarget() {
    const p = this.unit.profile;
    const attacks = !!p && !p.noAttack && !(p.noAttackUnlessSkill && !this.active);
    return (!attacks || attackSearch(this.battle, this.unit)) && this._defaultCondition();
  }

  /**
   * The skill ability of a CastSkill with no `_trigger` finds a target to take as it is cast (data `cast.need`, skill_cast.py
   * need_entry; docs/rules/sim.md 「스킬 범위 발동」 대상 없는 시전): `AbilityStandard.CastDirectly` with `_selectTargetTiming` 0 or
   * 2 asks `UpdateTargets`, false with none unless `_allowNoTarget`. One of `need`'s selectors finds a target as _trigFound
   * searches (its range box the skill ability's: the skill's rangeId, else the unit's own range); none: true.
   */
  _needFound() {
    const need = this.cast?.need;
    return !need || need.some((/** @type {SkillTrig} */ t) => this._trigFound(t));
  }

  /**
   * The skill prefab's target trigger finds a target (data `cast.trig`, tools/local-extract/skill_cast.py trigger_entry; the
   * client's `CastSkill.get_canCastCheck` → `SelectorTrigger.Search`: fewer than `_minTargetNum` found → no cast; docs/rules/
   * sim.md 「스킬 프리팹의 대상 트리거」). No `_trigger`: true. 'never' (NeverTrigger): false. 'self': the unit itself. 'selfIf':
   * the unit while it holds none of `notBuff` and its HP ratio is ≤ `hpAtMost`. 'range' / 'blocked' with enemy side: the
   * enemies whose collider overlaps its circle `r`, else the skill ability's range box — a ConstBoxRange's own grid, else the skill's rangeId, else
   * the unit's own range, grown by its 攻击距离 only when the box is `_extendable` —, by the selector's motion (1 ground,
   * 2 air), plus the enemies it blocks for 'blocked' (BlockedOrAdvancedSelector), at least `min` of them and never fewer than one; with ally side the
   * allies of _trigAllies. The selectors the engine does not model say true (test/sim/skill-trigger.test.js lists them): a
   * filter it does not read, a group selector, another self condition.
   */
  /**
   * One search of the skill's target trigger, asked every tick by whatever casts the skill on its tick (_trigCast; a kit
   * that casts its summon's skill itself — 望's 棋子): true when it finds a target (_trigHit). `force`: whatever its period
   * says (`Search(true)`).
   * The client's `SelectorTrigger.Search(false)` finds nothing while its `m_findTargetTicker` runs, and each search, found
   * or not, starts the period over (`CompoundPeriodicTicker`: ai.js SEARCH_TARGET_TICKS, unless the prefab
   * sets its own, `trig.tick`; docs/rules/sim.md 「스킬 프리팹의 대상
   * 트리거」 찾기 주기). A skill with no `_trigger` has no search to wait for: true.
   */
  trigSearch(force = false) {
    if (!this.cast?.trig && !this.spec.castCheck) return true;
    return this._trigTurn(force) && this._trigHit();
  }

  /** Whether the target trigger may search this tick; the search then starts its period over (trigSearch). @param {boolean} [force] */
  _trigTurn(force = false) {
    const now = this.battle.tickCount;
    if (!force && now < this._trigNextTick) return false;
    this._trigNextTick = now + (this.cast?.trig?.tick ?? SEARCH_TARGET_TICKS);
    return true;
  }

  /** The target trigger finds a target now: the kit's `castCheck` says so, else _trigFound. */
  _trigHit() {
    return this.spec.castCheck ? !!this._call('castCheck', {}) : this._trigFound();
  }

  /**
   * The enemies trigger `t`'s range finds — its range box, or the circle `r` round the unit (a PhysicsRange with a
   * CircleCollider2D: `Physics2D.OverlapCircleNonAlloc`, so an enemy whose collider touches it): by its motion, only those rooted on the unit's own tile for `ownTile`, none in
   * an element burst for `notBurst` (AdvancedSelectorWithElementBreak `_CheckNotInElementBreak`). @param {SkillTrig} t
   */
  trigEnemies(t) {
    const u = this.unit;
    const prof = trigProfile(t);
    const found = t.r != null ? this.battle.foesInColliderRadius(u.x, u.y, t.r).filter((/** @type {Unit} */ e) => canTargetEnemy(u, e, prof))
      : this.battle.enemiesInKeys(this._trigBoxKeys(t), u, prof);
    if (!t.ownTile && !t.notBurst) return found;
    return found.filter((/** @type {Unit} */ e) => !(t.ownTile && !atRootTile(e, u.tileR, u.tileC)) && !(t.notBurst && e.s.flags.burstLock));
  }

  /** @param {SkillTrig | null | undefined} [t] the skill's own trigger by default; a `need` selector (_needFound) */
  _trigFound(t = this.cast?.trig) {
    if (!t) return true;
    const u = this.unit;
    if (t.sel === 'never') return false;
    if (!t.hasBuff.every((/** @type {string} */ k) => u.findBuff(k))) return false;
    if (t.sel === 'selfIf') {
      if (t.notBuff.some((/** @type {string} */ k) => u.findBuff(k))) return false;
      return !(t.hpAtMost != null && u.hpRatio > t.hpAtMost + 1e-9);
    }
    if (trigAllyCounted(t)) return this._trigAllies(t).length >= Math.max(1, t.min);
    if (!trigModelled(t)) return true;
    // (`SelectorTrigger.Search` is true only with a target in hand: a `_minTargetNum` 0 trigger still needs one found)
    const min = Math.max(1, t.min);
    const found = this.trigEnemies(t);
    if (found.length >= min) return true;
    if (t.sel !== 'blocked' || !u.blocking.length) return false;
    let n = found.length;
    for (const e of this.battle.blockedTargets(u, trigProfile(t))) if (!found.includes(e) && ++n >= min) return true;
    return false;
  }

  /** The tile keys of trigger `t`'s range box at the unit's tile and direction (_trigFound; cached per trigger). @param {SkillTrig} t */
  _trigBoxKeys(t) {
    const u = this.unit;
    const ext = t.extend ? (u.s.rangeExtend || 0) : 0;
    const grid = t.grid || this.def.rangeGrid || u.rangeGrid || [[0, 0]];
    const tile = u.tileR * COLS + u.tileC;
    const boxes = (this._trigBox ??= new Map());
    const c = boxes.get(t);
    if (c && c.tile === tile && c.dir === u.dir && c.ext === ext && c.grid === grid) return c.keys;
    const keys = absoluteRangeKeys(grid, u.tileR, u.tileC, u.dir, ext);
    boxes.set(t, { tile, dir: u.dir, ext, grid, keys, set: null });
    return keys;
  }

  /**
   * The allies an ally selector of trigger `t` finds (docs/rules/sim.md 「스킬 프리팹의 대상 트리거」, 공식 클라에서 확인): the
   * allies standing in its range box (_trigBoxKeys) — devices aside, by the selector's motion, not a 孤立 one
   * (ALLY_TARGET_FREE, allySelectable) but for `free`, at most `hpAtMost` of its HP (AdvancedSelectorWithinHpRatio) — the unit itself unless `exclSelf` (`AdvancedSelector.OnPostFilter`), under a `prof`
   * mask a character of its professions and no walking ally (`TargetOptions._VerifyAdvanced`: targeting.js professionTakes), no 禁疗 one — the unit itself too — for `noHeal`
   * (FilterBuffTargetValidator's excluded HEAL_FREE, or a Heal skill ability's purpose mask: skill_cast.py skill_entry), none
   * holding a `notBuff` key (placed by the unit itself for `buffSrc`: AdvancedSelectorWithTagAndBuffKey `_CheckBuff`,
   * FilterBuffTargetValidator); `_postFilter` HP_RATIO_ASC_EP_MIN_ASC_FIRST_NOT_ALL_FULL (38) drops an ally at full HP with
   * no 元素损伤 (`FilterUtil.Filter` drops the candidates its weight function refuses).
   * @param {SkillTrig} t
   */
  _trigAllies(t) {
    const u = this.unit;
    const b = this.battle;
    const keys = this._trigBoxKeys(t);
    // (_trigBoxKeys has just cached the box)
    const c = /** @type {TrigBox} */ (/** @type {Map<SkillTrig, TrigBox>} */ (this._trigBox).get(t));
    const set = (c.set ??= new Set(keys));
    const m = t.motion & 3;
    const out = [];
    for (const a of b.allyUnits) {
      if (!a.alive || !a.deployed || a.hidden || a.kind === 'device') continue;
      if (a === u ? t.exclSelf : !b.allySelectable(a, u, t.free ? FREE_ALLY : null)) continue;
      if (t.hpAtMost != null && a.hpRatio > t.hpAtMost + 1e-9) continue;
      if (!set.has(a.tileR * COLS + a.tileC)) continue;
      if ((m === 1 && a.isFlying) || (m === 2 && !a.isFlying)) continue;
      if (!professionTakes(t.prof, a)) continue;
      if (t.noHeal && (a.s.flags.noHeal || a.profile?.noHeal)) continue;
      if (t.notBuff.length && /** @type {Buff[]} */ (a.buffs).some((x) => t.notBuff.includes(x.key) && (!t.buffSrc || x.source === u))) continue;
      if (t.post === 38 && !(a.hp < a.s.maxHp - 1e-6) && !(elemTaken(a) > 0)) continue;
      if (t.post === 3 && !(a.hp < a.s.maxHp - 1e-6)) continue;
      out.push(a);
    }
    return out;
  }

  /**
   * The allies an ally selector shaped as trigger `t` selects for an ability that casts at up to `n` targets (the
   * skill ability's own `_selector` set up as its trigger's — 引星棘刺 S3 Token): _trigAllies in the `_postFilter` order, the
   * first `n` (targeting.js trigAllyOrder). undefined when the engine does not model the selector (trigTarget).
   * @param {SkillTrig | null | undefined} t @param {number} n
   */
  trigAllyTargets(t, n) {
    if (!t || !trigAllyModelled(t)) return undefined;
    return trigAllyOrder(this._trigAllies(t), t.post, n);
  }

  /**
   * The target trigger `t` holds now (`SelectorTrigger.target`: the first of its selector's `FindTargets` as `Search` last
   * ran, no target when fewer than `_minTargetNum` were found — docs/rules/render.md 「공격 방향」): the unit itself for a
   * self selector, else for a modelled enemy selector (trigModelled) the first enemy it blocks (BlockedOrAdvancedSelector:
   * `Character.blockedEnemies` first), else the enemy of its range box its `_postFilter` sorts first (targeting.js trigFirst);
   * null for none ('never' too); for a modelled ally selector the ally of _trigAllies its `_postFilter` sorts first
   * (targeting.js trigAllyFirst); undefined when the engine does not model the selector (a filter it does not read, a group
   * selector — the same ones _trigFound says true for).
   * @param {SkillTrig} t
   */
  trigTarget(t) {
    const u = this.unit;
    if (t.sel === 'self' || t.sel === 'selfIf' || t.sel === 'tile') return u;   // (`TileTrigger.get_target`: the owner)
    if (t.sel === 'never') return null;
    if (t.sel === 'token') { const x = this._call('castCheck', {}); return x && typeof x === 'object' ? x : undefined; }
    if (trigAllyModelled(t)) {
      const found = this._trigAllies(t);
      return found.length >= Math.max(1, t.min) ? trigAllyFirst(found, t.post) : null;
    }
    if (!trigModelled(t)) return undefined;
    const b = this.battle;
    const prof = trigProfile(t);
    const found = this.trigEnemies(t);
    const blocked = t.sel === 'blocked' && u.blocking.length ? b.blockedTargets(u, prof) : null;
    let n = found.length;
    if (blocked) for (const e of blocked) if (!found.includes(e)) n++;
    if (n < Math.max(1, t.min)) return null;
    return blocked && blocked.length ? blocked[0] : trigFirst(b, u, found, t.post);
  }

  /**
   * The input target this CastSkill casts its skill ability at (ai.js castFace turns to it): `cast.aimBy` (the skill ability
   * an AbilitySelectableGroup root picks: the first config whose own trigger holds a target —
   * `AbilitySelectableGroup._DoCastInternal` → `AbilityConfigs.TryCastToTarget`) else `cast.trig` (`CastSkill.DoCast` →
   * `CastToTarget(_trigger.target)`; a sequence / parallel group root passes it to its children — `CastToTarget`). The unit
   * itself, null (none) or undefined (no trigger, or a selector the engine does not model: ai.js castFace keeps its attack
   * target [추정·미조사]).
   */
  aimTarget() {
    const c = this.cast;
    if (!c) return undefined;
    if (c.aimBy) {
      for (const t of c.aimBy) {
        const x = this.trigTarget(t);
        if (x !== null) return x;
      }
      return null;
    }
    return c.trig ? this.trigTarget(c.trig) : undefined;
  }

  /**
   * DEFAULT of a MANUAL skill (the client's `AutoChessBattleTrigger._DefaultTriggerSkill`): a trigger grid (the skill's
   * rangeId, data customRangeGrid) — a selectable enemy, ground or air, on those cells as the unit faces
   * (`LitePhysicsUtil.FindTargetsInBox`, the trigger's ALL-motion options; no 攻击距离 added), content trigger ranges too;
   * none — the unit in its attack or combat state (`Character.isInAttackState || isInCombatState`: ai.js `atkSpell`, set as
   * a swing starts — or a combat state is entered — and cleared once a ready attack finds no target after the last swing
   * and its `_escapeTime`, or by the born, Skill or abnormal state), whatever is in range now: not in the born second, not
   * waiting in IDLE for the cooldown, still after the target is gone until the next ready attack, and with whatever its
   * attack trigger finds (ai.js noTargetTurn). A registered ally target counts
   * like an enemy in the box, a heal skill's too (_allyTargetIn).
   */
  _autoDefault() {
    const b = this.battle;
    const u = this.unit;
    let ok;
    // the rangeId tiles take an enemy by its position's tile (`LitePhysicsUtil._CheckContainsPosition`), not its collider
    // (`triggerProfile`, content: Mon3tr S3 counts ground enemies only — maintainer decision 2026-11-17)
    if (this.triggerGrid) ok = b.enemiesOnTiles(this._triggerKeys(), u, this.triggerProfile || TRIGGER_PROFILE).length > 0 || this._allyTargetIn(this._trigSet) || (this.triggerRanges.length > 0 && this._extraTriggerSatisfied());
    else ok = u.atkSpell > 0;
    return ok;
  }

  /**
   * The automatic operations may cast this skill now, its rule aside (`_DoDefaultCheck` and what `UseSkill` refuses): the
   * unit on the field, able, out of its born state if the skill waits for that (_born), the skill ready, not silenced, not running, not a
   * 'switch' one that is on (`AutoChessBattleTrigger._CheckToggleSkill`), no cast waiting for its
   * attack, and an instant one past its unit's attack interval (nextCastAt).
   */
  get canAutoCast() {
    const u = this.unit;
    if (!u.alive || !u.deployed || u.hidden || !u.canAct || this._born()) return false;
    if (!this.ready || u.s.flags.silence || u.s.flags.skillLock || this.running || this.toggled || this.pending) return false;
    return this.isTimed || !!this.spec.attack || this.battle.time >= this.nextCastAt - 1e-9;
  }

  /** Public form of the operation cooldown, for kits with their own automatic cast of a MANUAL skill. */
  get opCooling() { return this._opCooling(); }

  /**
   * Absolute tile keys of the trigger grid at the unit's current tile and direction (cached, with their Set). ACTIVE_RANGE
   * grows it by the unit's permanent rangeExtend (the range the skill would run with — Battle._refreshRange) unless the
   * skill's range ignores 攻击距离 (targeting.noRangeExtend). `triggerAt` (content) moves the grid's centre to another tile,
   * still turned the unit's way (Mon3tr S3: her 重构体's tile); it returning null leaves no tile.
   */
  _triggerKeys() {
    const u = this.unit;
    const at = this.triggerAt ? this.battle._safe(() => /** @type {() => number[] | null} */ (this.triggerAt)(), 'skill.triggerAt', u) : null;
    if (this.triggerAt && !Array.isArray(at)) {
      this._trigKeys = [];
      this._trigSet = new Set();
      /** @type {number} */
      this._trigTile = -1;
      return this._trigKeys;
    }
    const [r0, c0] = at ?? [u.tileR, u.tileC];
    const tile = r0 * COLS + c0;
    const ext = this.rule === 'ACTIVE_RANGE' && !this.spec.targeting?.noRangeExtend ? (u.s.baseRangeExtend || 0) : 0;
    if (!this._trigKeys || this._trigTile !== tile || this._trigDir !== u.dir || this._trigExt !== ext) {
      this._trigKeys = absoluteRangeKeys(this.triggerGrid, r0, c0, u.dir, ext);
      this._trigSet = new Set(this._trigKeys);
      this._trigTile = tile;
      /** @type {Unit['dir']} */
      this._trigDir = u.dir;
      /** @type {number} */
      this._trigExt = ext;
    }
    return this._trigKeys;
  }

  _tickRuleSatisfied() {
    const b = this.battle;
    const u = this.unit;
    if (this.rule === 'SP_FULL') return true;
    // SEARCH: an enemy inside the initial attack range, every tick (librators / phalanxes and 安洁莉娜 do not attack
    // while the skill is off, so DEFAULT's "about to attack" never comes)
    if (this.rule === 'SEARCH') return this._defaultCondition();
    // CUSTOM_RANGE (`_TrySearchWithCustomRange_FindEnemy`): the act2autochess skillRangeDict range as the unit faces, an
    // enemy there, ground or air (the trigger's ALL-motion options); a skill missing from the dict casts once not running
    if (this.rule === 'CUSTOM_RANGE') {
      if (!this.triggerGrid) return !this.active;
      return b.enemiesOnTiles(this._triggerKeys(), u, this.triggerProfile || TRIGGER_PROFILE).length > 0 || this._allyTargetIn(this._trigSet);
    }
    if (this.rule === 'SKILL_RANGE') {
      if (!this.triggerGrid) return this._defaultCondition();
      if (this.triggerAllies) { this._triggerKeys(); return b.injuredAlliesInKeys(this._trigSet, u).length > 0; }
      return b.anyEnemyOnTiles(this._triggerKeys());
    }
    if (this.rule === 'ACTIVE_RANGE') return this._defaultCondition(this.triggerGrid ? this._triggerKeys() : null);
    // GDGLOW_SKILL_2 "全场存在可选目标时释放技能" (`_GdglowSearchEnemy`): `UnitManager.enemyCnt > 0` — any enemy on the
    // field, stealthed or untargetable included; no ally variant. The client files a unit under `_enemies` by its side, and a
    // token's side is its prefab's `_sideType` (`initSideType`), so a registered ally target (白铁's 铁钳号·原型机,
    // `_sideType` ENEMY) counts too
    if (this.rule === 'GDGLOW_SKILL_2') return b.enemies.some((e) => e.alive) || this._anyAllyTarget();
    return false;
  }

  /**
   * A registered ally target (Battle.setAllyTarget: 白铁's 铁钳号·原型机) on `keys` (tile keys or a Set). The client's
   * trigger boxes (`FindTargetsInBox` with the trigger's enemy options: side ENEMY, category DEFAULT) take it — its token
   * prefab is `_sideType` ENEMY, `_category` DEFAULT —, a heal skill's box too; without a box a unit attacking it is in
   * its attack state (_defaultCondition). Not in enemiesInKeys / canTargetEnemy: the kits' own selectors keep to enemies.
   * @param {readonly number[] | Set<number> | null | undefined} keys
   */
  _allyTargetIn(keys) {
    const b = this.battle;
    return !!(keys && b._allyTargets && b._allyTargets.size) && b.allyTargetsInKeys(keys, this.unit).length > 0;
  }

  /** A registered ally target anywhere on the field (GDGLOW_SKILL_2's `enemyCnt`), never the unit itself. */
  _anyAllyTarget() {
    const set = this.battle._allyTargets;
    if (!set || !set.size || set.has(this.unit)) return false;
    for (const a of set) if (a.alive && a.deployed) return true;
    return false;
  }

  /**
   * DEFAULT rule condition: an enemy (or injured ally for heal skills) inside the initial range (baseRangeKeys: own
   * grid + permanent rangeExtend) — a registered ally target there too, which the unit's attack selects (ai.js
   * acquireTargets; not for heal skills: 禁疗, no patient) —, or an enemy inside a content trigger range (addTriggerRange; not for heal skills).
   * `range` (ACTIVE_RANGE): those absolute tile keys instead of the initial range.
   * @param {readonly number[] | null} [range]
   */
  _defaultCondition(range = null) {
    const b = this.battle;
    const u = this.unit;
    if (b.rangeChanged(u)) b._refreshRange(u);
    const keys = range || u.baseRangeKeys || u.rangeKeys;
    if (keys) {
      // (a heal that also restores 元素损伤 heals an ally whose HP is full but whose gauge is not: 赫德雷 … PR #459)
      if (this.healSkill) return b.injuredAlliesInKeys(keys, u, !!u.profile?.heal?.elementHealRatio).length > 0;
      // the unit's own attack range: its attack search (colliders, enemiesInKeys); a trigger grid (`range`, ACTIVE_RANGE):
      // the auto-trigger's tile check (the point, enemiesOnTiles)
      if ((range ? b.enemiesOnTiles(keys, u, u.profile) : b.enemiesInKeys(keys, u, u.profile)).length > 0 || this._allyTargetIn(keys)) return true;
    }
    // the enemies a unit blocks are always its targets (Battle.blockedTargets), in range or not — PRTS 卫戍协议/帮助
    // "敌人被近战干员自身阻挡" satisfies the target condition of the basic strategy (a ranged blocker too: user playtest #6)
    if (!this.healSkill && u.blocking.length && b.blockedTargets(u, u.profile).length > 0) return true;
    // a 要塞's attack trigger is the OR of its three attacks' (official client: `Body/Attack`'s GroupTrigger, AT_LEAST_ONE;
    // docs/rules/sim.md 「포트리스(要塞)의 공격 셋」): an unblocked enemy on its own tile counts too
    if (!range && !this.healSkill && u.profile && ownTileFoes(b, u, u.profile).length > 0) return true;
    return !this.healSkill && this.triggerRanges.length > 0 && this._extraTriggerSatisfied();
  }

  /**
   * The tick of an AUTO CastSkill (autoCast; the client's `CastSkill.OnTick`: alive, AUTO, `IsAvailable`, `canCastCheck` →
   * `UseSkill`): cast the moment the skill is ready and its trigger holds a target — with no `_trigger`, the moment it is ready —,
   * a swing in progress is cut by a 'state' cast as by any other (activate). `UseSkill` refuses it in the born state only
   * when the prefab says so (_born) — after the search, which has then spent its turn (trigSearch). tick() has checked the
   * rest (able, ready, not silenced, not running).
   */
  _trigCast() {
    if (!this.trigSearch() || this._born()) return;
    this.activate(this.rule);
  }

  /** Called by the attack loop right before a normal attack/heal. Returns true when the skill fired. */
  onAboutToAttack() {
    if (this.autoCast) return false;   // (cast on its own tick: _trigCast)
    if (!this.ready || this.unit.s.flags.silence || this.unit.s.flags.skillLock) return false;
    if (this.running || this.toggled) return false;
    if (this.rule === 'TAKE_DAMAGE' || this.rule === 'NEVER' || TICK_RULES.has(this.rule)) return false;
    if (this.autoOp || this.pending) return false;   // (a MANUAL skill: the automatic operations — autoTrigger)
    // (a skill read from the client: its skill ability's cooldown and action hold the next cast — _paceInstant)
    if (this.cast && !this.isTimed && !this.spec.attack && this.battle.time < this.nextCastAt - 1e-9) return false;
    // an AUTO ReplacementSkill (the client's `NextAttackOrCombatSkill.OnBeforeAttack`): its trigger's forced search, if any;
    // the attack has its target, nothing else is asked
    if (!(this.autoReplace ? this.trigSearch(true) : this._defaultCondition())) return false;
    this._beforeAttack = true;   // the attack follows this cast in the same check (ai.js updateAlly): attacks pace it
    try { return this.activate('DEFAULT'); } finally { this._beforeAttack = false; }
  }

  /** TAKE_DAMAGE trigger + INCREASE_WHEN_TAKEN_DAMAGE SP. */
  onDamaged() {
    if (this.noSkill) return;
    if (this.spType === 'hurt' && !this.running) this.gainSp(1, 'hurt');
    if (this.rule !== 'TAKE_DAMAGE') return;
    // the hit casts at once, outside the 0.2 s passes: the client's `AutoChessBattleTrigger._OnUnitBorn` gives a
    // TAKE_DAMAGE (12) character the buff `autochess_trigger_skill[on_take_damage]`, whose ON_TAKE_DAMAGE node triggers the
    // skill (`_checkBeforeTrigger`); a hit the cast could not use is still seen by the next pass (_hurt)
    if (this.autoOp) this._hurt = true;
    if (this.ready && !this.pending && !this.running && !this.toggled && this.unit.canAct && !this.unit.s.flags.silence && !this.unit.s.flags.skillLock && !this._born()) this.activate('TAKE_DAMAGE');
  }

  /**
   * The 'skill' on event — `['skill', id, 1, variant]` when the spec's `castVariant(ctx)` names one for this cast: the
   * clip variant the client plays (render: anims skill `variants`, docs/rules/render.md 「Spine 클립 커버리지」 G — 灵知's
   * charged S2, 缄默德克萨斯's S3 recast). A display field: no rule reads it.
   * A CastSkill with a skill ability adds `[strike, action]` (s, castTiming) as the 5th field (variant null without one):
   * when its ability's ON signal sounds and when it ends — the next ability of a sequence group starts then (public/js/audio.js
   * cast cues, docs/rules/audio.md 「스킬 시전 능력 소리」). A display field too. A third entry: the cast does not end then but 1 once its
   * projectiles are gone and its end clip has played (linkcast.js: the 'endScale' event, or the 'skill' off event's 5th field),
   * 2 with the skill, a timed one's channel (docs/rules/fx.md 「스킬 시전 이펙트의 시작과 끝」).
   * The sounds the cast itself starts (the spec's `startK`, damage.js SoundKeys) are the 6th (the two before it null without one).
   * `turn`: where the cast turns the unit right after this event (_castTurn) — its strike is the event of the side it has turned
   * to, as castTiming has it after the turn. A begin clip's event goes out before anything turns: the side shown.
   * @param {string} reason @param {number} [lead] @param {import('./ai.js').CastTurn | null} [turn]
   */
  _evOn(reason, lead = 0, turn = null) {
    const v = typeof this.spec.castVariant === 'function' ? this._call('castVariant', { reason }) : null;
    const c = this.cast;
    const ev = ['skill', this.unit.id, 1];
    if (typeof v === 'string' && v) ev.push(v);
    if (c && c.mode !== 'replace' && c.time != null) {
      const t = this.castTiming(undefined, turn ? facingAfter(this.unit, turn.turn, turn.t) : this.unit.face);
      if (ev.length < 4) ev.push(null);
      // (`lead`: the begin clip the skill ability waits for — its times count from this event)
      const open = c.link && !c.link.bare ? 1 : c.hold && !c.link && this.isTimed ? 2 : 0;
      ev.push([Math.round((lead + t.strike) * 1000) / 1000, Math.round((lead + t.action) * 1000) / 1000, ...(open ? [open] : [])]);
    }
    const k = this._soundK('startK', reason);
    if (k != null) { while (ev.length < 5) ev.push(null); ev.push(k); }
    this.battle._ev(ev);
  }

  /** Where the skill ability this CastSkill casts now turns its unit (ai.js castTurn); a 'replace' cast's turns as its attack starts. */
  _castTurn() {
    const c = this.cast;
    return c && c.mode !== 'replace' && c.time != null ? castTurn(this.battle, this.unit, c, this) : null;
  }

  /**
   * The sounds the spec names for this cast's start (`startK`) or the skill's end (`endK`): the value, or what its function says.
   * @param {'startK' | 'endK'} key @param {string} reason @returns {import('./damage.js').SoundKeys | null}
   */
  _soundK(key, reason) {
    const v = this.spec[key];
    return (typeof v === 'function' ? this._call(key, { reason }) : v) ?? null;
  }

  /**
   * The begin clip a cast of this skill plays before the skill starts (s, whole ticks; 0: none) — data `cast.begin`: a 'state'
   * cast (`_switchToState` 1) whose prefab plays a begin clip (`_playSkillBeginAnim`, `_beginAnim`). The client's
   * `SkillState.OnEnter` → `BasicSkill.OnBeforeSkillStart` runs `PlayBeginAnimation`, which waits the clip's length
   * (`AsyncUtil.WaitForFixedSeconds`) and then `DoStartSkill` (docs/rules/sim.md 「스킬 시작 클립」). A `_switchToState`
   * 0 cast starts at once.
   */
  get beginTime() {
    const c = this.cast;
    if (this.toggled) return c && c.off > 0 ? Math.max(1, Math.round(c.off / TICK)) * TICK : 0;   // (the cast that switches it off: `_endAnim`)
    if (!c || c.mode !== 'state' || !(c.begin > 0)) return 0;
    return Math.max(1, Math.round(clipSide(this.unit, c).begin / TICK)) * TICK;
  }

  /** Activate now (consumes one charge — every one with `cast.spClear`: _spend). Returns true on success. */
  activate(reason = 'manual', { free = false } = {}) {
    if (this.noSkill || this.kind === 'passive') return false;
    if (this._begin) return false;   // (a cast still plays its begin clip)
    if (!free && !this.ready) return false;
    if (this.running) return false;
    const u = this.unit;
    if (!u.alive || !u.deployed) return false;
    this.activations++;
    this.lastStart = this.battle.time;
    this._castHeld = 0;
    if (this.manual) this.blockTicks = BLOCK_SKILL_TICK;
    const begin = this.beginTime;
    if (begin > 0) this._beginCast(reason, begin, free);
    else {
      this._spend(free);
      this._startSkill(reason);
    }
    return true;
  }

  /**
   * The cast's cost: one charge, and the SP when it was the only one or the bar was full (`CastSkill.DoCast` →
   * `BasicSkill.ReduceSp`) — or every charge and the SP with `cast.spClear` (the skill's start buffs' ClearCharacterSp:
   * 卡涅利安, 灵知 / 流明 S2, 斥罪 S1 — docs/rules/sim.md 「충전 스킬의 SP」); `free`: nothing spent (castCharges still noted).
   * @param {boolean} [free]
   */
  _spend(free = false) {
    this.castCharges = this.charges;
    // (`AdvancedToggleSkill.canSkipReduceSp`: switching it on costs nothing)
    if (free || (this.cast?.toggle === 2 && !this.toggled)) return;
    const wasFull = this.charges >= this.maxCharges;
    this.charges--;
    if (this.maxCharges === 1 || wasFull) this.sp = 0;
    if (this.cast?.spClear) { this.charges = 0; this.sp = 0; }
  }

  /**
   * A cast with a begin clip (beginTime): the unit enters its Skill state now — the swing in progress is cut, no attack
   * (ai.js updateAlly) — and the view plays the clip (the 'skill' on event). The skill itself — its cost, its mods,
   * `onStart`, the 'skillStart' hook, its time, its skill ability — starts as the clip ends (_tickBegin): the client's clip
   * waits before `DoStartSkill` → `SkillState._StartSkill` → `BasicSkill.Cast`, whose `CastSkill.DoCast` spends the SP
   * (`ReduceSp`) and whose `OnCastSucceed` stops the SP recovery; until then the bar stays as it was (`BasicSkill.isAffecting`
   * is the skill ability's, not cast yet). A stun, freeze or sleep meanwhile loses the cast and keeps the SP
   * (`SkillState.OnExit` → `BasicSkill.InterruptIfNot` clears the start the clip waits for: `DoStartSkill` then does nothing).
   * @param {string} reason @param {number} begin @param {boolean} [free]
   */
  _beginCast(reason, begin, free = false) {
    const b = this.battle;
    const u = this.unit;
    // (a 'state' cast leaves the born state: see _startSkill)
    if (/** @type {number} */ (u.bornUntil) > b.time) u.bornUntil = b.time;
    this._begin = { until: b.time + begin, reason, free, late: b._inTurn, seq: b.turnSeq() };
    b.awaitCast(this);
    this._enterSkillState({ action: begin });
    u.skillAnimUntil = Math.max(u.skillAnimUntil ?? -Infinity, b.time + SKILL_ANIM_WINDOW);
    if (!this.active) this._evOn(reason, begin);   // (a 'switch' skill going off: the view keeps its mode until it is off)
  }

  /** The begin clip of a cast, in its unit's tick: what cuts it. Its end comes in the coroutine turn (resumeCast). */
  _tickBegin() {
    const g = /** @type {BeginCast} */ (this._begin);   // (tickActive calls it while one plays)
    const u = this.unit;
    const b = this.battle;
    if (!u.alive || !u.deployed) { this._begin = null; return; }
    // (a stun / freeze / sleep has ended the Skill state — ai.js updateAlly clears skillStateUntil)
    if (!u.canAct || /** @type {number} */ (u.skillStateUntil) < g.until - 1e-9) {
      this._begin = null;
      this._call('onBeginLost');
      if (!this.active) b._ev(['skill', u.id, 0]);
    }
  }

  /**
   * A stun, freeze or sleep leaves the Skill state of this cast alone now, and its ability with it: the skill ability has not spelled
   * yet (`isPredelay`: from its cast to its spell) and the prefab says so (`cast.keepPre`: `CastSkill.get_stateUninterruptible`,
   * which `SkillState.OnTick` asks). Its clip plays on, so its OnAttack comes at its time; the unit's next tick after the spell
   * ends the state. Not during the begin clip, before the ability is cast. docs/rules/sim.md 「즉발 스킬의 시전」.
   */
  get keepsState() {
    const c = this.cast, u = this.unit;
    if (!c?.keepPre || this._begin || !u.alive || !u.deployed || u.hidden) return false;
    if (this._spell) return true;
    const s = this._castStage;
    // (with a buff ability at the root a clip's stage is another ability's, cast after it)
    if (s) return s.strikeAt != null && (!!s.loose || !c.buff);
    return this.active && this.battle.time < /** @type {number} */ (this._preEnd) + 1e-9;
  }

  /** The place in the coroutine turn of the cast's wait (0: it waits for nothing). */
  get waitSeq() { return this._begin?.seq ?? this._spell?.seq ?? this._castStage?.seq ?? 0; }

  /** Whether a stage of the cast is due now, in this part of the coroutine turn (battle/hooks.js _runScheduled). @param {boolean} late */
  waitDue(late) {
    const now = this.battle.time + 1e-9;
    const w = this._begin ?? this._spell;
    if (w) return w.late === late && w.until <= now;
    const c = this._castStage;
    return !!c && c.late === late && (c.strikeAt ?? c.buffAt ?? c.endAt) <= now;
  }

  /**
   * A wait of the cast is over: its begin clip's (the skill starts), its buff ability's (its buffs come on), or a stage's of its skill ability (_strikeCast). The ability does
   * not ask about its owner's state then (`AbilityStandard._DoCast`): a stun that came after the unit's tick of this step cuts
   * nothing before the next one (_tickBegin, _tickCast); leaving the field ends its coroutines (`Entity.OnFinish`).
   */
  resumeCast() {
    const u = this.unit;
    if (!u.alive || !u.deployed) { this._begin = null; this._spell = null; this._castStage = null; return; }
    const g = this._begin;
    if (!g && this._spell) { const { reason } = this._spell; this._spell = null; this._startTimed(reason); return; }
    if (!g) { this._strikeCast(); return; }
    this._begin = null;
    this._spend(g.free);
    this._startSkill(g.reason, true);
  }

  /** The skill starts (activate, or the end of its begin clip — `begun`: its 'skill' on event went out with the cast). */
  /** @param {string} reason @param {boolean} [begun] */
  _startSkill(reason, begun = false) {
    if (this.kind === 'switch') { this._switch(reason, begun); return true; }
    const u = this.unit;
    const b = this.battle;
    if (this.isTimed) {
      if (/** @type {number} */ (this.cast?.buff) > 0) { this._awaitSpell(reason, begun); return true; }
      this._timedOn();
    } else {
      // instant / charges
      this.active = true;
      this.pending = !!this.spec.attack;
      // (a targeting-only instant skill must still switch to its skill range for the pending attack)
      if (this.spec.mods || this.spec.flags || this.spec.targeting) this._applyMods();
      // a ReplacementSkill (the client's `ReplacementSkill.ApplyModification` → `Character.RegisterReplacement`): the SP
      // is spent now, the skill goes out as the unit's next attack — ai.js startReplacement, fireReplacement below
      if (!this.pending && this._replacesAttack()) {
        this.pending = true;
        this._replace = { reason };
        this._castSucceeds(reason);
        return true;
      }
    }
    // a 'state' cast leaves the born state (`Character.SwitchToSkillState` switches the state machine to SKILL, which hands
    // over to IDLE as it ends): the unit's attacks are no longer held for the rest of BORN_TIME (ai.js updateAlly)
    if (this.cast?.mode === 'state' && /** @type {number} */ (u.bornUntil) > b.time) u.bornUntil = b.time;
    const turn = this._castTurn();
    if (!begun) this._evOn(reason, 0, turn);
    u.skillAnimUntil = b.time + SKILL_ANIM_WINDOW;
    if (!this.pending) this._enterBuffState();
    // a CastSkill casts its skill ability now: the unit turns by its flags (ai.js castFace; a 'replace' cast turns as
    // its attack starts — ai.js startReplacement / swingFace)
    castFace(b, u, this.cast, this, turn);
    // (a cast that goes out as the unit's next attack: as that attack starts — ai.js updateAlly)
    if (this.pending) this._attackCast = reason;
    else this._castStarts(reason);
    if (this.isTimed) { this._timedRuns(reason, true); return true; }
    this._call('onStart', { reason });
    this._castSucceeds(reason);
    if (b._hooks.skillStart) b.emit('skillStart', { unit: u, skill: this, reason });
    b._buffCheck(u);   // OnSkillStart (battle/status.js _buffCheck)
    if (!this.pending) {
      const n = this.activations;
      this.end('instant');
      // (a cast onEnd opened again owns its own gap)
      if (!this.active && !this.spec.attack && u.alive) this._paceInstant();
      if (this.spec.onStrike && this.activations === n && u.alive) this._instantStrike();
      else this._sendOff();
    }
    return true;
  }

  /**
   * The cast of a 'switch' skill (the client's `ToggleSkill.DoCast`): off → on, its ability attached (the kit's `onStart`), or on → off, detached
   * (`onEnd`). `Character.OnToggleSkillStart` raises ON_TOGGLE_SKILL_START, the hook 'skillToggle' — neither ON_SKILL_START nor ON_SKILL_FINISH —,
   * then the cast succeeds. @param {string} reason @param {boolean} begun
   */
  _switch(reason, begun) {
    const u = this.unit;
    const b = this.battle;
    const on = !this.toggled, own = !!this.spec.ownModes;
    if (this.cast?.mode === 'state' && /** @type {number} */ (u.bornUntil) > b.time) u.bornUntil = b.time;
    const turn = this._castTurn();
    if ((on || own) && !begun) this._evOn(reason, 0, turn);
    u.skillAnimUntil = b.time + SKILL_ANIM_WINDOW;
    this._enterBuffState();
    castFace(b, u, this.cast, this, turn);
    if (on) {
      this.toggled = true;
      if (!own) this._timedOn();
      this._call('onStart', { reason });
    } else this._switchOff(reason);
    if (own) b._ev(['skill', u.id, 0]);
    if (b._hooks.skillToggle) b.emit('skillToggle', { unit: u, skill: this, on, reason });
    b._buffCheck(u);   // OnToggleSkillStart (battle/status.js _buffCheck)
    this._castSucceeds(reason);
  }

  /** A 'switch' skill goes off: by a cast (_switch), or with its unit. @param {string} reason */
  _switchOff(reason) {
    if (!this.toggled) return;
    const shown = this.active;
    this.toggled = false;
    this.active = false;
    this._call('onEnd', { reason });
    this._removeMods();
    if (shown) this.battle._ev(['skill', this.unit.id, 0]);
  }

  /**
   * A timed skill cast whose skill ability is a buff ability (data `cast.buff`): the ability is cast now and puts the skill's
   * buffs on with its spell, `cast.buff` frames later (`ActiveBuffAbility.OnWaitForPreDelay` → `DoOnSpellStart`, whose
   * `Ability.UpdateCooldown` starts the lifetime there), in the coroutine turn (resumeCast). Until then the unit swings and
   * strikes with its old profile, the skill is not `active`, and it is `running`: no other cast, no SP. The cast's own events — the
   * hooks 'skillCast' and 'skillSucceed', the view's 'skill' on, the Skill state that cuts the swing — are now; the mods, `onStart`,
   * 'skillStart' and the time are the spell's (_startTimed). docs/rules/sim.md 「지속형 스킬의 버프는 주문에 붙는다」.
   * @param {string} reason @param {boolean} begun
   */
  _awaitSpell(reason, begun) {
    const u = this.unit;
    const b = this.battle;
    const c = /** @type {NonNullable<SkillRuntime['cast']>} */ (this.cast);
    const wait = c.buff * TICK;
    if (c.mode === 'state' && /** @type {number} */ (u.bornUntil) > b.time) u.bornUntil = b.time;
    const turn = this._castTurn();
    if (!begun) this._evOn(reason, wait + (c.next ? TICK : 0), turn);
    u.skillAnimUntil = b.time + SKILL_ANIM_WINDOW;
    this._enterBuffState();
    castFace(b, u, c, this, turn);
    if (this._holdsState()) this._enterSkillState({ action: this._held(wait + this.castTiming().action) });
    /** @type {SpellWait} */
    const spell = { until: b.time + wait, reason, late: b._inTurn, seq: b.turnSeq() };
    this._spell = spell;
    b.awaitCast(this);
    // the group's first ability has a spell of its own, a frame after the cast (迷迭香 S3's `summon`): one that finds no target ends there,
    // a frame sooner than one that spells, and the group casts the next at once
    if (this.spec.onLead) {
      spell.lead = () => {
        spell.lead = undefined;
        if (this._call('onLead', { reason }) !== false) return;
        spell.until -= TICK;
        u.skillStateUntil = Math.max(b.time, /** @type {number} */ (u.skillStateUntil) - TICK);
      };
      b.after(TICK, () => { if (this._spell === spell) spell.lead?.(); }, { owner: u, coroutine: true });
    }
    this._castStarts(reason);
    this._castSucceeds(reason);
  }

  /** The wait for the spell, in the unit's tick: a stun, freeze or sleep ends the Skill state (not with `cast.keepPre`) and, unless `cast.carry`, its ability with it — the skill is lost. */
  _tickSpell() {
    const u = this.unit;
    // (an ability cast outside the Skill state runs on, and so does one its root group does not interrupt: `cast.carry`)
    if (u.canAct || this.cast?.mode !== 'state' || this.cast.carry || this.keepsState) return;
    u.skillStateUntil = this.battle.time;
    this.dropSpell('interrupted');
  }

  /** The cast ends before its spell (_tickSpell, or its unit leaves the field): no buff came on, and the skill is over. @param {string} reason */
  dropSpell(reason) {
    if (!this._spell) return;
    const u = this.unit;
    const b = this.battle;
    this._spell = null;
    b._ev(['skill', u.id, 0]);
    if (b._hooks.skillEnd) b.emit('skillEnd', { unit: u, skill: this, reason });
  }

  /** The spell of a timed skill's buff ability (_awaitSpell). @param {string} reason */
  _startTimed(reason) {
    this._timedOn();
    this._timedRuns(reason, false);
  }

  /** A timed skill whose kit has a clip ability hold the unit in its CastSkill's Skill state (`castHolds`). */
  _holdsState() {
    const c = this.cast;
    return !!this.spec.castHolds && this.isTimed && c?.mode === 'state' && c.time != null && /** @type {number} */ (c.dur) > 0;
  }

  /**
   * The seconds a Skill state of `action` s keeps the unit from attacking: whole frames, from the coroutine turn the ability is cast in to the
   * one its cast ends in; the unit's tick in that last frame comes before the turn, so a cast in the turn holds one tick more than
   * one in the unit's own tick, whose frame's turn is its first. @param {number} action
   */
  _held(action) { return action > 0 ? (stopSteps(action) + (this.battle._inTurn ? 1 : 0)) * TICK : 0; }

  /** A timed skill's buffs come on: it is `active`, its time and bullets start, its mods are applied (`modsAfterCast`: _strikeCast). */
  _timedOn() {
    this.active = true;
    this.timeLeft = this.kind === 'duration' ? Math.max(0.01, this.duration) : (this.kind === 'ammo' && this.duration > 0 ? this.duration : Infinity);
    this.ammoLeft = this.kind === 'ammo' ? Math.max(1, this.ammo) : 0;
    this.ammoMax = this.ammoLeft;
    this.ammoRecovered = 0;
    this._castLost = !!this.spec.modsAfterCast && this._holdsState();
    if (!this._castLost) this._applyMods();
  }

  /** The rest of a timed skill's start: the kit's `onStart`, the hook 'skillStart', its clip's stages. @param {string} reason @param {boolean} cast its ability is cast now */
  _timedRuns(reason, cast) {
    const u = this.unit;
    const b = this.battle;
    this._call('onStart', { reason });
    if (cast) this._castSucceeds(reason);
    if (b._hooks.skillStart) b.emit('skillStart', { unit: u, skill: this, reason });
    b._buffCheck(u);   // OnSkillStart (battle/status.js _buffCheck)
    // bullets added in skillStart (拉特兰's round(ammo × (0.05 + 0.015 × layers)), 逃犯引渡手续, talents): the bar's full mark
    // (community report #35: the extra bullets sat above a full bar until fewer than the base count were left)
    if (this.active && this.ammoLeft > this.ammoMax) this.ammoMax = this.ammoLeft;
    if (!this.active) return;
    // a timed skill whose kit says so enters the Skill state of its CastSkill the same way: no attack until its skill clip's
    // action ends (森蚺 S3's Hensin; `_paceInstant` below, docs/rules/sim.md 「즉발 스킬의 시전」)
    if (this._holdsState()) {
      const t = this.castTiming();
      const gap = this.cast?.next ? TICK : 0;   // (its clip's ability is the sequence group's next: cast as the buff ability ends)
      this._enterSkillState({ action: this._held(t.action + gap) });
      this._durationFrom = b.time + (stopSteps(t.action) + (b._inTurn ? 0.5 : 0)) * TICK;   // (behind her tick of the clip's last frame, cast in the coroutine turn)
      if (this.spec.onStrike || this.spec.onCastEnd || this.spec.durationAfterCast) {
        this._castStage = this._stage(t, gap);
        // (a stun that comes before the group casts the clip's ability cuts neither the ability before it nor, later, this one)
        if (gap && this.cast?.carry && !this.cast.nextCan) this._castStage.freeTill = b.time + gap;
      }
    } else {
      // (its first tick after the coroutine turn of the spell, where a kit's own clock strikes)
      if (this.cast?.keepPre && !this.cast.buff && this.cast.time != null) this._preEnd = b.time + (stopSteps(this.castTiming().strike) + 1) * TICK;
      this._call('onStrike');
      if (this.active) this._call('onCastEnd');
    }
  }

  /**
   * The effect of an instant / charge skill's cast (`onStrike`): a 'state' cast with a clip waits for its OnAttack frame, in `_tickCast` — the
   * client casts the skill ability at once and that ability waits for the frame (`_waitForAttackEvent`, or `_preDelay` without it).
   * Any other cast — no clip, no Skill state ('free'), no animated ability at all — waits too, one frame at the least (`loose`):
   * every ability waits before its spell, an animated one for its OnAttack event or its `_preDelay` in whole fixed frames
   * (`AsyncUtil.WaitWhileForFixedSeconds` / `WaitForFixedSeconds`: max(1, round(time ÷ frame))), a buff-only or empty one
   * (`ActiveBuffAbility` without `_waitForCasting`, `EmptyAbility`) for one fixed update. The effect comes in the coroutine turn
   * (resumeCast), after every unit of its frame has ticked.
   * docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 「주문은 시전 한 프레임 뒤부터」.
   */
  _instantStrike() {
    const b = this.battle;
    const t = this.castTiming();
    const c = this._castStage = this._stage(t);
    c.instant = true;
    if (!(this.cast?.mode === 'state' && this.cast.dur > 0 && /** @type {number} */ (this.unit.skillStateUntil) > b.time)) {
      c.loose = true;
      c.endAt = /** @type {number} */ (c.strikeAt);
    }
  }

  /**
   * The stages of a cast timed `t` that starts now: its strike in whole frames, one at the least — an event's in the step after the
   * late tick that brings it, a wait's `stopSteps` coroutine turns on —, its action's end.
   * @param {{ action: number, strike: number, event?: boolean }} t @param {number} [gap] s before its ability is cast
   * @returns {CastStage}
   */
  _stage(t, gap = 0) {
    const b = this.battle, late = !!t.event || b._inTurn;
    b.awaitCast(this);
    return { strikeAt: b.time + (t.event ? b.eventTurns(t.strike, gap) * TICK : gap + stopSteps(t.strike) * TICK), endAt: b.time + gap + (t.action > 0 ? stopSteps(t.action) * TICK : 0), late, seq: b.turnSeq() };
  }

  /** The view's skill off of an instant cast whose effect has come or been lost. */
  _sendOff() {
    if (!this._offPending) return;
    this._offPending = false;
    this.battle._ev(['skill', this.unit.id, 0]);
  }

  /**
   * The strike of this cast's skill ability found none of its targets alive — a kit's `onStrike` asks, before its first
   * spell: the targets it took as the cast started (`_selectTargetTiming` 0) are all gone, or its selection at the strike
   * (1 / 3, or 2 with the main target dead) found nobody. False: the ability allows a strike without a target
   * (`cast.noT`, `_allowNoTarget` — whenever it takes them: `AbilityStandard.UpdateTargets` at the strike is true with
   * nobody found then, and `DoOnHasNoTarget` runs the spell on no target) and the kit goes on, at where they stood.
   * True: the ability ends there (the client's `AbilityStandard.OnSpellStart` → `DoOnHasNoTarget` →
   * `Ability.FinishIfNot(TARGET_DEAD)`), and with it
   * - its cooldown comes back (`m_cooldownTimer.Reset(false)` before the first spell): castable again at once;
   * - the skill ends (`BasicSkill.OnCastFinish`: no longer affecting → `OnSkillEnd`), so the SP recovers again (_spHeld);
   * - a 'state' cast's Skill state ends (the cast's finish callback of `SkillState._StartSkill` switches to IDLE): the unit
   *   attacks again — after the ability's escape time when the prefab uses it (`cast.esc`, docs/rules/sim.md 「탈출 시간」). A cast that waits for its projectiles (`cast.link`) has
   *   thrown none and ends here as any other: the wait is the ability's post delay, which an ended cast never reaches, and
   *   `ThreePartChannelingAnimation.OnCastFinish` only drops the channel, with no end clip;
   * - the cost comes back when the prefab says so (`cast.recSp`: `CastSkill.OnCastFinish` `_recoverSpIfNoTarget` → a forced
   *   SP modifier).
   * A cast that went out as the unit's next attack and picks its own targets ('replace', fireReplacement — the kit asks
   * from its onStart / onStrike there): true, and fireReplacement ends the cast as that attack's ability ends — nothing more
   * of the kit's runs, the charge comes back when the prefab says so (`ReplacementSkill.OnCastFinish`
   * `_recoverSpIfTargetDead`, `cast.recSp`) and the attack's cooldown with it (ai.js allyStrike). A 'replace' cast with an
   * attack override is the engine's (ai.js dropNextAttack): false there.
   * No cast record with a skill ability: false, the kit's own rule stands. docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가
   * 멈춘다」 「타격 때 대상 없음」.
   */
  strikeNoTarget() {
    const c = this.cast;
    if (!c || c.time == null || c.noT) return false;
    if (c.mode === 'replace') {
      if (!this._replStrike) return false;
      this._replStrike = 2;
      return true;
    }
    const b = this.battle;
    const u = this.unit;
    if (c.link && u.linkCast?.skill && !u.linkCast.shots.length) u.linkCast = null;
    if (!c.link || !u.linkCast) {
      if (c.mode === 'state' && /** @type {number} */ (u.skillStateUntil) > b.time) {
        u.skillStateUntil = b.time + c.esc;
        if (/** @type {number} */ (u.skillAnimUntil) > b.time + SKILL_ANIM_WINDOW) u.skillAnimUntil = b.time + SKILL_ANIM_WINDOW;
      }
      if (this.nextCastAt > b.time) this.nextCastAt = b.time;
      this._castHeld = 0;
      // a timed skill's clip ability is the first of a sequence group that goes on whatever ended it (`_alwaysNext`,
      // `AbilitySequenceGroup._OnSubAbilityFinished`): the ability after the clip — its buff, `duration` — comes now
      if (this._castStage && this.spec.castHolds) {
        this._castStage.endAt = b.time;
        this._durationFrom = b.time;
      }
    }
    if (c.recSp) this.gainSp(this.spCost, 'refund', false, { ignoreLock: true, noText: true });   // (CastSkill._RecoverSp hides it)
    return true;
  }

  /** A 'replace' cast of this unit: an instant / charge skill with no attack override, cast by a unit that attacks. */
  _replacesAttack() {
    const p = this.unit.profile;
    return this.cast?.mode === 'replace' && !this.spec.attack && !this.isTimed && !!p && !p.noAttack && !p.noAttackUnlessSkill;
  }

  /** A 'replace' cast waits for the unit's next attack (ai.js updateAlly). */
  get replacing() { return this.pending && !!this._replace; }

  /**
   * The time of the skill ability for this unit now (the client's `AbstractAnimatedAbility.get_cooldown` / `DoAttach` /
   * `UpdatePlaybackSpeed`): its time `t` — `time` 0 FROM_ATTACK_SPEED the unit's attack interval, 1 FROM_ANIMATION its
   * clip (`DoAttach` writes `Entity.GetAnimationTime(_animKey)` into `_cooldown` — 0 for no key or a key the skeleton
   * lacks: `SpineAnimator.GetAnimationTimeInternal`; 沙之碑's `sktok_beewax`), 2 / 3 `cd` — is its cooldown; its clip plays scaled to `t` within [MIN_ANIM_SCALE,
   * `max`] as an attack's (ai.js attackTiming): `action` = scale × clip (no clip known: `t`), `strike` = its OnAttack
   * frame × scale (`wait` off: `pre` × scale; no OnAttack frame: the action's end, or the Born clip's event a clipless ability
   * cast at the deployment hears before that: `hear`). No skill ability: all 0. `scale`: the
   * clip's (`m_animScale`, the clip plays at 1 / scale; 1 without a clip). `event`: the strike waits for a clip's OnAttack event, not
   * for a time.
   * @param {{ action: number, strike: number, cooldown: number, scale?: number, event?: boolean }} [out]
   * @param {import('../../shared/faceTurn.js').FaceState | null} [to] its facing once the cast has turned it, when that is still to come (ai.js clipSide)
   * @returns {{ action: number, strike: number, cooldown: number, scale?: number, event?: boolean }}
   */
  castTiming(out = { action: 0, strike: 0, cooldown: 0, scale: 1 }, to = this.unit.face) {
    const c = this.cast;
    const iv = this.unit.s?.interval > 0 ? this.unit.s.interval : 0;
    out.scale = 1;
    out.event = false;
    if (!c || c.time == null) { out.action = 0; out.strike = 0; out.cooldown = 0; return out; }
    // (a cast that turned the model this step: its length is the side's before — ai.js clipSide)
    const u = this.unit, was = u.sideTurnAt === this.battle?.time ? u.sideWas : u.face?.ud;
    const { dur, hit } = clipSide(u, this.castClip ?? c, to, was);
    const t = c.time === 1 ? (dur ?? 0) : c.time === 2 || c.time === 3 ? c.cd : iv;
    let action = t, strike;
    if (dur) {
      let scale = t / dur;
      if (!(scale >= MIN_ANIM_SCALE)) scale = MIN_ANIM_SCALE;
      if (scale > c.max) scale = c.max;
      action = c.hold ? t : scale * dur;
      strike = c.wait ? (hit != null ? hit * scale : action) : Math.min(action, c.pre * scale);
      out.scale = scale;
      out.event = !!c.wait && hit != null;
    } else {
      strike = Math.min(action, c.wait ? c.hear ?? action : c.pre);
      out.event = !!c.wait && c.hear != null && c.hear < action;
    }
    if (out.event && timesOut(strike, action, this.battle?._inTurn || this.battle?._fromLine)) { out.event = false; strike = action; }
    out.action = action;
    out.strike = strike;
    out.cooldown = t;
    return out;
  }

  /**
   * How long after now the skill ability cast now strikes, for `battle.after(wait, …, { ...opts })`: the coroutine turn that sees its
   * clip's event, or its wait as castTiming has it. A kit that times its strike itself reads this, not `castTiming().strike`.
   * @returns {{ wait: number, opts: { coroutine?: boolean, late?: boolean } }}
   */
  strikeWait() {
    const t = this.castTiming();
    return t.event ? { wait: this.battle.eventWait(t.strike), opts: { coroutine: true, late: true } } : { wait: t.strike, opts: {} };
  }

  /**
   * The clip the skill ability plays when it is not the cast record's own (castTiming): `cast.full` — a 'replace' cast that
   * spent a full bar (castCharges ≥ maxCharges) swings in the mode its full-SP toggle put the unit in, whose hooker renames
   * the ability's key (`UnitAnimator.GetAnimationTime` / the play by key ask the current mode's `_replaceAnimPairs` first;
   * the mode buff lasts until the skill ends): 斥罪 S1 蓄力 `Attack` → `Skill_1_Attack`. null otherwise (docs/rules/sim.md
   * 「즉발 스킬의 시전」 공격 덮어쓰기의 휘두름 시각).
   * @returns {{ dur: number, hit: number | null, clip: string | null, faces?: import('./simdata.js').ClipFaces | null } | null}
   */
  get castClip() {
    const f = this.cast?.full;
    return f && this.castCharges >= this.maxCharges ? f : null;
  }

  /**
   * After an instant / charge cast with no attack of its own (a throw, a heal, a buff, DP …): when may it be cast again,
   * and does the unit stop attacking meanwhile (docs/rules/sim.md 「즉발 스킬의 시전」, maintainer decision 2026-10-11:
   * the client's classes). The skill ability must be ready again (`CastSkill.IsAvailable` → `Ability.isReady`: its
   * cooldown from the cast and not casting): 'free' (`_switchToState` 0) waits its cooldown only and leaves the unit's
   * attacks alone; 'state' (`_switchToState` 1, `Character.States.SkillState`) also cuts the swing in progress (the
   * attack cooldown is kept and keeps running) and keeps the unit from attacking until the skill ability's action ends
   * and its escape time after it (`cast.esc`) are over (`unit.skillStateUntil`; a stun / freeze ends it — `SkillState.OnTick`), the next cast waiting for that end and the
   * cooldown — only for the end with `resetCd` (`CastSkill.OnCastFinish` resets the ability). A buff-only cast (no
   * animated ability; `ActiveBuffAbility.cooldown` = its buffs' lifetime, instant ones here) waits for nothing but SP; its
   * Skill state is _enterBuffState's.
   * Not read from the client (no `cast`): one attack interval of its unit before it is cast again from the tick
   * (GitHub #298, the rule up to 2026-10-11), a cast right before an attack (DEFAULT) paced by those attacks.
   */
  _paceInstant() {
    const b = this.battle;
    const u = this.unit;
    const c = this.cast;
    if (!c) {
      if (!this._beforeAttack && u.s.interval > 0) this.nextCastAt = b.time + u.s.interval;
      return;
    }
    if (c.time == null) return;
    const t = this.castTiming();
    if (c.mode === 'state') {
      this._enterSkillState({ action: this._held(t.action) });
      u.skillStateUntil = /** @type {number} */ (u.skillStateUntil) + c.esc;
      if (c.link?.bare) openBareCast(b, u, c.link, t.action, c.resetCd ? 0 : t.cooldown);
      else if (c.link) openLinkCast(b, u, c.link, /** @type {number} */ (c.dur), true);
      this.nextCastAt = c.link ? Infinity : b.time + (c.resetCd ? t.action : Math.max(t.action, t.cooldown));
      this._castHeld = Infinity;
    } else {
      this.nextCastAt = b.time + t.cooldown;
      this._castHeld = b.time + t.action;
    }
  }

  /**
   * The Skill state of a 'state' cast whose abilities play no clip — they only put buffs on, or switch a toggle (`cast.frames`, null =
   * the kit's own): the swing in progress is cut as for any other, and no attack starts for `frames` ticks of the unit after the
   * coroutine turn it is cast in, then for the escape time (`cast.esc`, whole ticks of `SkillState.OnTick`: 유키 마코토 S1 / S3).
   * That turn is this one's (`_inTurn`), else the one between the unit's tick just past and its next (a cast in its own tick, or
   * the end of a begin clip that one started). docs/rules/sim.md 「즉발 스킬의 시전」
   * 「클립 없는 시전의 스킬 상태」.
   */
  _enterBuffState() {
    const c = this.cast;
    if (!c || c.mode !== 'state' || c.frames == null) return;
    const b = this.battle;
    const held = c.frames + Math.ceil(c.esc / TICK - 1e-6);
    const ticks = held > 0 ? held - (b._inTurn ? 0 : 1) + 0.5 : 0;   // (half a tick past the last one held)
    this._enterSkillState({ action: Math.max(0, ticks) * TICK });
    const u = this.unit;
    u.atkSpell = 0;   // (out of its attack state: the next attack is a first one)
    u.atkIdleAt ??= b.time;
  }

  /** The Skill state of a `_switchToState` 1 cast for its action `t.action`: the swing in progress is cut, no attack until it ends (ai.js updateAlly). @param {{ action: number }} t */
  _enterSkillState(t) {
    const b = this.battle;
    const u = this.unit;
    u.swing = null;
    u.castLeft = 0;
    u.castCuts++;
    noteAttackEnd(b, u);   // (the cut attack's ON_AFTER_ATTACK, now)
    u.skillStateUntil = b.time + t.action;
    u.idleNext = true;   // (it hands over to IDLE as it ends, one that ends at once too: ai.js tickAlly)
    if (t.action > SKILL_ANIM_WINDOW) u.skillAnimUntil = b.time + t.action;
  }

  /**
   * The projectiles its cast waited for are gone, or it was cut (linkcast.js): castable again from `ready`, and the view plays the
   * end clip, fitted to `scale`; `rest`: the seconds its cast still lasts (0: cut), the 'skill' off event's 5th field.
   * @param {number} ready @param {number} scale @param {number} [rest]
   */
  linkEnd(ready, scale, rest = 0) {
    this.nextCastAt = ready;
    if (!this._offPending) return;
    this._offPending = false;
    const k = Math.round(scale * 1e4) / 1e4;
    this.battle._ev(['skill', this.unit.id, 0, k < 1 ? k : null, Math.round(rest * 1e3) / 1e3]);
  }

  /**
   * What cuts the stages of a `castHolds` / instant cast, in its unit's tick (the client's state machine). The stages come in the
   * coroutine turn (_strikeCast): the skill clip's OnAttack frame (`AbstractAnimatedAbility` waits for it,
   * `_waitForAttackEvent`), then the clip's end (the next ability of a sequence group, `_extraActionEvent` ON_CAST_END). A stun, freeze
   * or sleep ends the Skill state (`SkillState.OnTick` → `OnExit` → `BasicSkill.InterruptIfNot` → `Ability.InterruptIfNot`): what has
   * not come yet is lost, as an interrupted swing's strike is — and the skill runs on: `BasicSkill.OnTick` ends it when the ability stops
   * affecting, and a sequence group affects while its cooldown timer runs, from the cast, untouched by the interrupt (but reset by
   * `CastSkill.OnCastFinish` with `cast.resetCd`: the kit ends the skill then — 艾丽妮 S3).
   * With `cast.keepPre` none of that before the strike (keepsState).
   * `castCarriesOn`: the group's `AbilitySequenceGroup.OnCastEnd` leaves the clip's ability running and `_DoCast` does not ask about its
   * owner, so the stages come anyway; the stun cut the clip, so the wait for its OnAttack runs out at the clip's end.
   */
  _tickCast() {
    const c = /** @type {CastStage} */ (this._castStage);   // (tickActive calls it while one runs)
    const u = this.unit;
    if (!u.canAct && this.keepsState) return;
    if (c.loose) {
      // (a Skill state the unit was thrown out of takes its ability along: `SkillState.OnExit`; a cast outside that state runs on)
      if (this.cast?.mode === 'state' && !u.canAct) { this._castStage = null; this._call('onCastCut'); }
      return;
    }
    if (!c.cut && (!u.canAct || /** @type {number} */ (u.skillStateUntil) < c.endAt - 1e-9)) {
      c.cut = true;
      this._call('onCastCut');
      if (!this.spec.castCarriesOn && !(/** @type {number} */ (c.freeTill) > this.battle.time - 1e-9)) {
        this._castStage = null;
        this._sendOff();
        if (c.buffAt != null) this._durationFrom = c.endAt;
        if (this.spec.durationFromCastWhenCut) this._durationFrom = 0;
        return;
      }
      if (c.strikeAt != null) c.strikeAt = c.endAt;
    }
  }

  /** The stages of the cast that are due (_tickCast), in the coroutine turn: its strike, its action's end. */
  _strikeCast() {
    const c = this._castStage;
    if (!c) return;
    const u = this.unit;
    const now = this.battle.time + 1e-9;
    if (c.loose) {
      this._castStage = null;
      // (the ability casts on for the frame after its spell, up to the next coroutine turn: the unit's tick before it holds the SP — _spHeld)
      if (this._castHeld !== Infinity) this._castHeld = Math.max(/** @type {number} */ (this._castHeld), this.battle.time + (c.late ? 2 : 1) * TICK);
      this.active = true;   // (its effect is the skill's, as below)
      this._call('onStrike');
      this.active = false;
      return;
    }
    if (!c.instant && !this.active) { this._castStage = null; return; }
    if (c.strikeAt != null && now >= c.strikeAt) {
      c.strikeAt = null;
      if (c.instant) {
        this._castStage = null;
        this.castHit();   // the damage after it is the skill ability's (the view's effects on its targets)
        // (its effect is the skill's: `skill.active` for the talents that ask, as in onStart)
        this.active = true;
        this._call('onStrike');
        this.active = false;
        if (!u.linkCast || u.linkCast.link.bare) this._sendOff();   // (else its end clip comes once they are gone: linkEnd)
        return;
      }
      this._call('onStrike');
      if (!this.active || this._castStage !== c) return;
    }
    if (c.buffAt == null && now >= c.endAt && this.spec.durationAfterCast) {
      // the sequence group casts its buff ability now: the buffs, and with them the time, come with its spell a frame later
      c.buffAt = this.battle.time + TICK;
      this._durationFrom = Infinity;
      return;
    }
    if (now >= (c.buffAt ?? c.endAt)) {
      this._castStage = null;
      if (c.buffAt != null) this._durationFrom = 0;
      if (this._castLost) { this._castLost = false; this._applyMods(); }
      this._call('onCastEnd');
    }
  }

  /**
   * The event of a cast's hit that comes after its cast: the damage right after it is the skill ability's, so the view puts that ability's
   * effects on the targets (`part` 'end': its closing ability's, as 锏 S3's EndAttack, with `targets` — the unit ids its hit
   * effects go on whether or not its damage lands). A display event: no rule reads it.
   * @param {string | null} [part]
   * @param {readonly number[] | null} [targets]
   */
  castHit(part = null, targets = null) {
    const ev = ['castHit', this.unit.id];
    if (part) ev.push(part);
    if (part && targets) ev.push(targets);
    this.battle._ev(ev);
  }

  /**
   * The skill ability's cast starts: the hook 'skillCast', the client's ON_SKILL_START (`BasicSkill.AssignData` puts
   * `OnSkillStart` on the ability's `onCastStart`). A cast that takes the unit's next attack casts its ability as that attack
   * starts, neither when its SP is spent (`NextAttackOrCombatSkill.DoCast` only registers it) nor at the strike.
   * @param {string} reason
   */
  _castStarts(reason) {
    const b = this.battle;
    if (b._hooks.skillCast) b.emit('skillCast', { unit: this.unit, skill: this, reason });
  }

  /**
   * The cast succeeded: the hook 'skillSucceed', the client's ON_SKILL_CAST_SUCCEED (`BasicSkill.Cast` → `OnCastSucceed` →
   * `Character.OnSkillCastSucceed` → the buffs' event) — right after the SP is spent, also for a cast that waits for the
   * unit's next attack (its ability, and so 'skillCast', starts later, with that attack). A cast that casts its ability
   * at once raises ON_SKILL_START first: 'skillCast', the kit's `onStart`, then this.
   * The older hook 'skillStart' is the sim's own "the skill's effect has started" (after `onStart`: at the strike of a
   * 'replace' cast) — no client event; a listener that stands for a buff event takes one of the two above.
   * @param {string} reason
   */
  _castSucceeds(reason) {
    const b = this.battle;
    if (b._hooks.skillSucceed) b.emit('skillSucceed', { unit: this.unit, skill: this, reason });
  }

  /** The attack that is this cast's (`spec.attack`) starts (ai.js updateAlly). */
  attackCastStarts() {
    const reason = this._attackCast;
    if (reason == null) return;
    this._attackCast = null;
    this._castStarts(reason);
  }

  /** A 'replace' cast's attack starts (ai.js startReplacement): the skill clip plays for its action. @param {number} action */
  beginReplacement(action) {
    const b = this.battle;
    const u = this.unit;
    const reason = this._replace?.reason ?? 'DEFAULT';
    this._castStarts(reason);
    this._evOn(reason);
    u.skillAnimUntil = b.time + (action > SKILL_ANIM_WINDOW ? action : SKILL_ANIM_WINDOW);
  }

  /**
   * The strike of a 'replace' cast's attack (its OnAttack frame): the skill's effect (onStart — the kit picks its own
   * targets, as the client's `ReplacementSkill.TryHookSearchTarget` does: no enemy needed), then the cast ends. The
   * unit's next attack comes one attack interval after this attack's start (`Character.ClearReplacement` hands the skill
   * ability's cooldown, matched to the attack's at the cast, back to the attack). Returns true when it fired; 'noTarget'
   * when the kit found none of the ability's targets there (strikeNoTarget: the ability ends TARGET_DEAD before its first
   * spell) — the cast is spent like a swing that ends without its attack, its charge back by the prefab's flag (the
   * rule of ai.js dropNextAttack), and no skill start is heard.
   * @returns {boolean | 'noTarget'}
   */
  fireReplacement() {
    const r = this._replace;
    if (!r || !this.pending || !this.active) return false;
    this._replace = null;
    this.pending = false;
    const b = this.battle;
    const u = this.unit;
    this._replStrike = 1;
    this._call('onStart', { reason: r.reason });
    if (this._replStrike === 1 && this.spec.onStrike) this._call('onStrike', { reason: r.reason });
    const dead = this._replStrike === 2;
    this._replStrike = 0;
    if (dead) {
      if (this.active && !this.isTimed) {
        this.end('cancel');
        if (this.cast?.recSp) this.addCharge(1);
      }
      return 'noTarget';
    }
    if (b._hooks.skillStart) b.emit('skillStart', { unit: u, skill: this, reason: r.reason });
    b._buffCheck(u);   // OnSkillStart
    if (this.active && !this.isTimed && !this.pending) this.end('instant');
    return true;
  }

  /**
   * Called after each attack/heal performed by the unit. `noAmmo` (Battle.forceAttack opts, or `ctx.noAmmo = true`
   * set by the spec's onAttack) = this attack spends no ammo of a running ammo skill (no `ammoUsed`). The last bullet ends
   * the skill as its attack's cast ends (ammoSpent); an attack made with none left (another cast than the last) spends nothing.
   * @param {Unit[]} targets @param {unknown} usedOverride @param {boolean} [noAmmo]
   */
  onAttackPerformed(targets, usedOverride, noAmmo = false) {
    if (this.noSkill) return;
    const b = this.battle;
    // AK: attacks made by the skill (the "next attack" of an instant/charge skill, every attack of a running timed
    // skill — including the one that ends it) never recover attack-type SP ⇒ a cost-N skill fires every N+1 attacks.
    const skillAttack = this.active && (this.isTimed ? this.kind !== 'switch' : !!usedOverride && this.pending);
    if (this.active && typeof this.spec.onAttack === 'function') {
      const fn = this.spec.onAttack;
      const ctx = this._ctx({ targets, noAmmo: !!noAmmo });
      b._safe(() => fn(ctx), 'skill.onAttack', this.unit);
      noAmmo = !!ctx.noAmmo;
    }
    if (this.active && this.kind === 'ammo' && noAmmo) {
      // an extra attack that spends no bullet
    } else if (this.active && this.kind === 'ammo') {
      if (this.ammoLeft > 0) {
        this.ammoLeft--;
        if (b._hooks.ammoUsed) b.emit('ammoUsed', { unit: this.unit, left: this.ammoLeft, skill: this });
      }
      this.ammoOut();
    } else if (usedOverride && this.pending && !this.isTimed) {
      this.pending = false;
      this.end('instant');
    }
    if (this.spType === 'attack' && !skillAttack && !this.running) this.gainSp(1, 'attack');
  }

  /**
   * Whether the running ammo skill is over for want of bullets: the last one is shot and the cast that shot it has ended, played
   * out or cut (ai.js tickAlly asks each tick). The client's `AbilityEventCounter` is ready to reset at ON_CAST_END
   * (`_resetAfterEnd`), and `CastSkillWithLimitTimes.OnTick` finishes the skill once it is — so the last attack's later spells
   * still land in the skill, and bullets given back before its cast ends (recoverAmmo) keep it running. The data's `ammoEnd`
   * 'shot': already as that cast's projectiles are gone (linkcast.js holds `castLeft` until then), its end clip not waited for;
   * 'now' / 'own': the counter is not the attack's, the kit ends the skill where it spends the bullet
   * (docs/rules/sim.md 「탄약 스킬의 끝」).
   */
  get ammoSpent() {
    if (!this.active || this.kind !== 'ammo' || this.ammoLeft > 0) return false;
    const u = this.unit, end = this.def.ammoEnd;
    if (end === 'now' || end === 'own') return false;
    if (end === 'shot') return u.castLeft !== Infinity;
    return !(u.castLeft > 0) && !(this.ammoCastUntil > this.battle.time + 1e-9 && u.canAct);
  }

  /** A bullet was spent: the skill ends here when it was the last and no cast of its attack plays on (ammoSpent). */
  ammoOut() {
    const end = this.def.ammoEnd;
    if (this.ammoSpent || (this.ammoLeft <= 0 && (end === 'now' || end === 'own'))) this.end('ammo');
  }

  /**
   * End the active skill. onEnd runs while the skill's mods / range are still applied (end-of-skill effects — finishers,
   * bombardments — use the skill's stats and range; `active` is already false), then they are removed and `skillEnd`
   * fires — neither when onEnd re-activated the skill (the new cast owns both).
   */
  end(reason = 'end') {
    if (this.kind === 'switch') { this._switchOff(reason); return; }
    if (!this.active || this.kind === 'passive' && reason !== 'death') return;
    const u = this.unit;
    const b = this.battle;
    this.active = false;
    this.pending = false;
    this._replace = null;
    this._castStage = null;
    this.timeLeft = 0;
    this.ammoLeft = 0;
    this.ammoMax = 0;
    const n = this.activations;
    this._castStage = null;
    this._endClipScale = 1;
    this._endClipRest = 0;
    this._closeFire = null;
    const endK = this._soundK('endK', reason);   // (before onEnd, which clears what the kit kept of the run)
    this._call('onEnd', { reason });
    // onEnd started the next cast (耀骑士临光 S2 retreats on its duration end and 不屈 redeploys her inside that call; the
    // deploy-timed skill starts again, PR #109): that cast owns the mods and its events — a trailing skillEnd would make
    // listeners (骑士戒律) clear the new cast and the client would see the skill off while it runs
    if (this.active || this.activations !== n) return;
    this._removeMods();
    // the rest of a sequence group after the skill's time: the unit stays in the Skill state of its CastSkill (锏 S3's EndAttack,
    // 歌蕾蒂娅 S3's closing FinalAttack: closeCast)
    // (the scale its closing clips play at is the 'skill' off event's 4th field: the channel's, or a closing ability's the kit
    // casts in onEnd itself — endClipScale)
    const hold = this.spec.endHolds;
    const own = this._endClipScale;
    let endScale = own > 0 && own < 1 ? Math.round(own * 1e4) / 1e4 : 1;
    const fire = this._closeFire, close = this.cast?.close, clipRest = this._endClipRest;
    let closing = null;   // the closing channel's OnAttack, s from now: the off event's 5th field
    // those closing clips are still the skill ability's cast (a child of its sequence group, or its own end clip), so the
    // skill is affecting and the SP stays held until that Skill state ends (_spHeld; docs/rules/sim.md 「스킬 능력이 시전
    // 중이면 SP가 멈춘다」 지속형으로 적은 스킬)
    if (fire && close && u.alive) {
      this._enterSkillState({ action: close.begin + close.end });
      const k = openClosingCast(b, u, close, fire);
      endScale = Math.round(k * 1e4) / 1e4;
      closing = [Math.round(close.hit * k * 1e3) / 1e3];
      this._castHeld = Infinity;
    } else if (clipRest > 0 && u.alive) {
      this._enterSkillState({ action: clipRest });
      this._castHeld = Infinity;
    } else if (hold && reason === 'duration' && u.alive && this.cast?.mode === 'state' && this.cast.dur > 0) {
      const t = typeof hold === 'number' ? { action: hold } : this.castTiming();
      if (t.action > 0) {
        this._enterSkillState(t);
        this._castHeld = Infinity;
      }
    }
    if (b._hooks.skillEnd) b.emit('skillEnd', { unit: u, skill: this, reason });
    b._buffCheck(u);   // OnSkillFinish
    // a buff that check ended started the next cast (耀骑士临光 S2's withdraw at the duration's end, and 不屈 redeploying her
    // there): that cast's events are its own, the client must not see the skill off
    if (this.active || this.activations !== n) return;
    // (an instant cast with its effect still to come: the view's skill stays on until then — the impact of its hit is the skill's; _instantStrike)
    if (reason === 'instant' && this.spec.onStrike && this.cast?.mode === 'state' && this.cast.dur > 0) this._offPending = true;
    else if (this.kind !== 'passive') {
      if (endK != null) b._ev(['skill', u.id, 0, endScale < 1 ? endScale : null, closing, endK]);
      else if (closing) b._ev(['skill', u.id, 0, endScale < 1 ? endScale : null, closing]);
      else b._ev(endScale < 1 ? ['skill', u.id, 0, endScale] : ['skill', u.id, 0]);
      if (clipRest > 0) b._ev(['endScale', u.id, 1, Math.round(clipRest * 1e3) / 1e3]);
    }
  }

  /**
   * From onEnd: the skill's end clip (anims skill `end`) plays at 1/k — a closing ability the kit casts itself as the skill
   * ends, its clip fitted into the unit's attack time (`_timeMode` 0, `_maxAnimScale` 1: AbstractAnimatedAbility.
   * UpdatePlaybackSpeed — 乌尔比安 / 贝洛内 S3's RespawnEnd). Goes out as the 'skill' off event's 4th field (render/spine.js
   * _skillEnd).
   * @param {number} k
   */
  endClipScale(k) { this._endClipScale = k; }

  /**
   * From onEnd: the skill is over but its ability's end clip still plays, for `rest` s more: the unit stays in the Skill state so long, and
   * the view cuts the clip there (the 'endScale' event — 死芒 S2, whose links are gone: linkcast.js linkRest).
   * @param {number} rest
   */
  endClip(rest) { this._endClipRest = rest; }

  /**
   * From onEnd: the skill's sequence group goes on to the channel it closes on (data `cast.close`; 歌蕾蒂娅 S3's FinalAttack,
   * docs/rules/sim.md 「글래디아 S3 끝 FinalAttack」). `fire` throws its projectiles on its begin clip's OnAttack frame, each handed
   * to linkShot; the unit stays in the Skill state until they are gone and the end clip has played (linkcast.js).
   * @param {() => void} fire
   */
  closeCast(fire) { this._closeFire = fire; }

  /** The attack override to use for the next attack, or null. */
  attackOverride() {
    if (!this.modsOn) return null;
    if (this.isTimed || this.kind === 'passive') return this.spec.attack || null;
    return this.pending ? (this.spec.attack || null) : null;
  }

  targetingOverride() {
    if (!this.modsOn || !this.spec.targeting) return null;
    if (!this.isTimed && this.kind !== 'passive' && !this.pending) return null;
    return this.spec.targeting;
  }

  // ---- helpers for content -------------------------------------------------------------------------------
  // (non-finite arguments are ignored: a NaN timer/ammo count would keep the skill active forever)
  // (bullets added above the activation's most so far raise the bar's full mark: the bar drains one bullet at a time)
  /** @param {number} n */
  addAmmo(n) {
    if (!this.active || this.kind !== 'ammo' || !Number.isFinite(n)) return;
    this.ammoLeft += n;
    if (this.ammoLeft > this.ammoMax) this.ammoMax = this.ammoLeft;
  }
  /**
   * Bullets given back (AmmoSkillCountModifier `_recoverEventCount` → AbilityEventCounter.RecoverEventCount): never more than
   * were fired, and — unless `skipLimit` (`_recoverSkipLimitCheck`) — at most the activation's full count in all. The max stays;
   * `addAmmo` is the other kind (`_modifyMaxCount`). Returns the bullets given back.
   * @param {number} n @param {boolean} [skipLimit]
   */
  recoverAmmo(n, skipLimit = false) {
    if (!this.active || this.kind !== 'ammo' || !Number.isFinite(n)) return 0;
    const limit = skipLimit ? Infinity : this.ammoMax - this.ammoRecovered;
    const k = Math.max(0, Math.min(n, limit, this.ammoMax - this.ammoLeft));
    if (!skipLimit) this.ammoRecovered += k;
    this.ammoLeft += k;
    return k;
  }
  addCharge(n = 1) { if (!Number.isFinite(n)) return; this.charges = Math.max(0, Math.min(this.maxCharges, this.charges + n)); if (this.charges >= this.maxCharges) this.sp = this.spCost; }
  stop() { this.end('stopped'); }

  [Symbol.for('nodejs.util.inspect.custom')]() {
    return `Skill<${this.id} ${this.kind} sp=${this.sp.toFixed(2)}/${this.spCost} ch=${this.charges}${this.active ? ' active' : ''}>`;
  }
}
