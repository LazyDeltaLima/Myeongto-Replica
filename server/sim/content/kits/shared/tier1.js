// server/sim/content/kits/shared/tier1.js — the general kit helpers (formerly tier1.js's named exports; the tier-1
// and tier-2 kits use them) and the notes of the Tier 1 operator kits, which live one per file in ../ops/.
//
// export default { [charId]: (bb, chess, def) => Kit } (docs/SIM.md §7.2). `bb` = skill blackboard at the chess's
// level (normal Lv4 / elite Lv7), `chess` = raw data/chess.json record (talents with their own bb, trait.bb incl. the
// elite module upgrade, module{active}), `def` = normalised def (def.skill.rangeGrid, def.skill.description …).
// Every number comes from a blackboard; the few constants below exist nowhere in data and are documented.
// Profession defaults (professions.js) are reused: kits only add what the trait text / module says beyond them.
//
// Covered (normal + elite): 1_01 隐现 1_02 角峰 1_03 惊蛰 1_04 深巡 1_05 红豆(H) 1_06 刺玫 1_07 普罗旺斯 1_08 德克萨斯
// 1_09 跃跃 1_10 古米 1_11 地灵(H) 1_12 艾丝黛尔 1_13 波登可 1_14 格雷伊 1_16 锡人(H) 1_17 深靛
// 1_18 宴 1_19 野鬃 1_20 雷蛇.  (H = hidden in the shop pool, still authored.) 1_15 盟约·辅助干员(H) is registered
// with the tier-6 kits.
// Operator loadouts (DESIGN §16): every selectable skill of the 16 visible chess is authored in the kit's
// `skills: { [skillId]: SkillSpec }` map, a non-default one from its own SkillRecord (skillRec / skillBbOf — Lv4 normal, Lv7 elite);
// talents / traits read the resolved record, so a module choice ('none' ⇒ traitBase / talentsBase, module.active
// false) is honoured. Per-skill triggers come from data (the official 技能策略: every MANUAL 重装 skill ⇒ TAKE_DAMAGE —
// the deviations of DESIGN §21.29 are gone since maintainer decision 2026-10-28 —, every other MANUAL skill the basic
// strategy DEFAULT, which with a rangeId checks that box for an enemy and without one the attack state (client
// AutoChessBattleTrigger, maintainer decision 2026-10-11), AUTO skills keep their own rule); the few spec rules are
// documented at the skill (冲锋号令 AUTO ⇒ SP_FULL, 花香疗法 heal-type DEFAULT).
// Tests: test/content/kits_alt_t1.test.js.
//
// fx kinds emitted (battle.fx(kind, {x, y, …})): aoe {radius, id, skill} · zone {radius, dur, id, skill} ·
// counter {id} · crit {id} · dp {n, id} · heal {id} · taunt {id} · summon {id, token} · pull {id} · sonic {radius} ·
// shield {id} · overload {id} · takeoff {id} · sleep {id} · buff {id, kind} · reveal {id} · dodge (engine kind).

import { COLS, TICK } from '../../../constants.js';
import { absoluteRangeKeys, sortEnemyTargets } from '../../../targeting.js';
import { bodyTileReach, bodyInRange } from '../../../body.js';
import { hasHp, isHpLoss } from '../../../damage.js';
import { toLocal } from '../../../dir.js';
import { hypot } from '../../../detmath.js';
import { attachShot, lifeTurns, stopSteps, shotRadius } from '../../../projectiles.js';
import { shotEnds } from '../../../../../shared/shotFlight.js';
import { parseNum as num } from '../../../../../shared/values.js';
import { shotEnd } from '../../../ai.js';
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { ChessRecord, TalentRecord, ModuleState } from '../../../../../shared/loadoutRecord.js' */
/** @import { ChessDef } from '../../../simdata.js' */
/** @import { HitEv, DamagedEv, DeployEv } from '../../support/index.js' */
/** @import { Scheduled } from '../../../battle/hooks.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { SkillCtx } from '../../../skills.js' */
/** @import { Buff } from '../../../battle/status.js' */
/** @import { Profile } from '../../../professions.js' */
/**
 * The kit helpers' shared types: the raw (loadout-resolved) chess record a kit takes, maybe absent; a blackboard read by
 * key; a damage record as the `hit` / `damaged` hooks carry it; a tile [r, c]; the normalised def a kit takes (absent:
 * rebuilt from the record).
 * @typedef {ChessRecord | null | undefined} KitChess
 * @typedef {ChessDef | null | undefined} KitDef
 * @typedef {NonNullable<TalentRecord['bb']>} Bb
 * @typedef {HitEv['dmg']} DmgRec
 * @typedef {[number, number]} Tile
 * @typedef {ReadonlyArray<ReadonlyArray<number>>} Grid range offsets [dRow, dCol] (a data RangeGrid or a kit's own list)
 *
 * A kit as a kit file of ../ops/ writes it (content/index.js Kit, the contract of its header), with the callbacks the
 * engine calls typed: a SkillSpec's hooks take the SkillCtx (skills.js `_call`), its `attack` hooks the same ctx with the
 * target (ai.js; the rest of `attack` overrides the profile's fields, so its callbacks are the profile's — `funnelMul: null`
 * turns the profile's drone ramp off), a talent's and
 * the kit's `install` the battle and the unit (battle/players.js `_setupUnit`), the trait is a profile (professions.js). The rest of a spec is read field by field. A kit file's default export is a `KitFns`:
 * a JSDoc `@type {KitFns}` on `export default` types every builder's `(bb, chess, def)` and what it returns.
 * @typedef {(ctx: SkillCtx) => unknown} SkillHook
 * @typedef {import('../../../damage.js').SoundKeys | null | ((ctx: SkillCtx) => import('../../../damage.js').SoundKeys | null)} SkillSounds
 * @typedef {{ [key: string]: unknown, onHit?: SkillHook, onEachHit?: SkillHook, beforeEachHit?: SkillHook, dmgMul?: number | Profile['dmgMul'],
 *   afterHit?: Profile['afterHit'], canAttack?: Profile['canAttack'], afterAttack?: Profile['afterAttack'],
 *   funnelMul?: Profile['funnelMul'] | null, hitsFn?: Profile['hitsFn'], pickEnemies?: (cands: Unit[]) => Unit[],
 *   boomerangOnward?: (ctx: BoomerangCtx) => void,
 *   passShot?: { speed: number, life: number, radius: number },
 *   boomerangStop?: (ctx: { battle: Battle, unit: Unit, x: number, y: number }) => void }} KitAttack
 * A boomerang's flight after its first hit, as an attack's `boomerangOnward` takes it over (ai.js throwBoomerang): `hit`
 * strikes with this attack's profile, `comeBack` sends it back from there (once; the return projectile, or null: it stops
 * there, its thrower gone). `boomerangStop`: it ended uncaught, its thrower gone.
 * `passShot`: the attack sends a projectile straight through every enemy on its way (ai.js throwPassShot).
 * @typedef {{ battle: Battle, unit: Unit, profile: Profile, target: Unit | null, x: number, y: number,
 *   attackId: number, isSkill: boolean, home: () => boolean, comeBack: (x: number, y: number) => unknown,
 *   hit: (target: Unit | null, x: number, y: number) => unknown }} BoomerangCtx
 * @typedef {{ [key: string]: unknown, attack?: KitAttack | null, onStart?: SkillHook, onEnd?: SkillHook, onTick?: SkillHook,
 *   onHit?: SkillHook, onAttack?: SkillHook, onStrike?: SkillHook, onCastEnd?: SkillHook, onCastCut?: SkillHook, onLead?: (ctx: Parameters<SkillHook>[0]) => boolean | void, onCastStart?: SkillHook,
 *   onBeginLost?: SkillHook, autoTrigger?: SkillHook, castCheck?: SkillHook, castVariant?: SkillHook,
 *   startK?: SkillSounds, endK?: SkillSounds }} KitSkill
 * @typedef {{ [key: string]: unknown, install?: (battle: Battle, unit: Unit) => void }} KitTalent
 * @typedef {{ [key: string]: unknown, skill?: KitSkill | null, skills?: Record<string, KitSkill>,
 *   talents?: Array<KitTalent | null | false | undefined>, trait?: Profile | null,
 *   install?: (battle: Battle, unit: Unit) => void }} KitSpec
 * @typedef {(bb: Bb, chess: ChessRecord, def: ChessDef) => KitSpec} KitFn
 * @typedef {Record<string, KitFn>} KitFns
 * What a kit's helper of a hook takes when it reads only the battle and the unit (a SkillCtx and a buff's ctx have both).
 * @typedef {{ battle: Battle, unit: Unit }} BattleUnit
 */

// =================================================================================================================
// shared helpers (named exports; content/index.js only merges the default export)

/** Finite number or `d` (0); blackboard values may be strings. */
export { num };

/**
 * The record of a projectile its skill's prefab ability throws — its `speed` and muzzle `from` — in the piece's
 * `shot.throws[i]` (tools/build-data.mjs opShot) by the projectile's key; a missing record stops the build (no default speed).
 * @param {KitDef} def @param {string} charId @param {string} key
 */
export function thrownShot(def, charId, key) {
  const shot = def?.shot?.throws?.find((x) => x?.key === key);
  if (!shot || !(Number(shot.speed) > 0)) throw new Error(`${charId}: no flying ${key} in its record's shot.throws (tools/build-data.mjs opShot)`);
  return shot;
}

/** Named talent `i` (data index ≥ 0, in order) of a raw chess record. @param {KitChess} chess @param {number} i */
export function talentAt(chess, i) {
  const list = (chess?.talents ?? []).filter((t) => t && t.index !== -1);
  return list[i] ?? null;
}
/** Blackboard of named talent `i` ({} when absent). @param {KitChess} chess @param {number} [i] */
export const talentBb = (chess, i = 0) => talentAt(chess, i)?.bb ?? {};
/** Range grid of named talent `i` (or null). @param {KitChess} chess @param {number} [i] */
export const talentGrid = (chess, i = 0) => talentAt(chess, i)?.rangeGrid ?? null;
/** Merged blackboard of the hidden module talents (data index −1, elite only). @param {KitChess} chess */
export function moduleBb(chess) {
  /** @type {Bb} */
  const o = {};
  for (const t of chess?.talents ?? []) if (t && t.index === -1 && t.bb) Object.assign(o, t.bb);
  return o;
}
/** Trait blackboard (elites include their module's trait upgrade). @param {KitChess} chess */
export const traitBb = (chess) => chess?.trait?.bb ?? {};
/** Elite module active (golden chess). @param {KitChess} chess */
export const moduleOn = (chess) => !!(chess?.module && chess.module.active);

/** The record's active module, or null. @param {KitChess} chess */
export const activeModule = (chess) => (chess?.module?.active ? (chess.modules ?? []).find((m) => m && m.uniEquipId === /** @type {ModuleState} */ (chess.module).id) ?? null : null);
/** A module trait that works 在集成战略中 only (ISW modules): nothing of it applies in this mode. @param {KitChess} chess */
export const roguelikeOnly = (chess) => /集成战略/.test(String(chess?.trait?.moduleDesc ?? ''));
/** First talent of a normalised token def holding `key` (token talents keep no index). @param {{ talents?: Array<{ bb?: Bb, description?: string, desc?: string } | null> } | null | undefined} def @param {string} key */
export const tokTalent = (def, key) => (def?.talents ?? []).find((t) => t && t.bb && t.bb[key] != null) ?? null;
/** A blackboard count: a whole number, at least 1. @param {unknown} v @param {number} d */
export const count = (v, d) => Math.max(1, Math.floor(num(v, d)));

/** A tag of a damage record. @param {{ tags?: unknown } | null | undefined} d @param {string} tag */
export const tagged = (d, tag) => !!d && Array.isArray(d.tags) && d.tags.includes(tag);
/** The unit's skill `id` is running. @param {Unit | null | undefined} u @param {string} id */
export const skillOn = (u, id) => !!(u && u.skill && u.skill.id === id && u.skill.active);
/** A 【术师】 operator (summons are never operators). @param {Unit | null | undefined} a */
export const isCaster = (a) => !!a && a.kind === 'op' && a.def?.profession === 'CASTER';
/** An elite or leader enemy (精英或领袖敌人). @param {Unit | null | undefined} e */
export const isEliteEnemy = (e) => !!e && e.side === 'enemy' && (e.isBoss || e.def?.rank === 'ELITE' || e.def?.rank === 'BOSS');
/** One of the 4 tiles next to `u` (相邻四格). @param {Unit} a @param {Unit} u */
export const adjacent4 = (a, u) => Math.abs(a.tileR - u.tileR) + Math.abs(a.tileC - u.tileC) === 1;
/** @param {Unit | null | undefined} u */
export const up = (u) => !!u && u.alive && u.deployed;
/** Tile key of a unit's position (an enemy: its 判定中心), with no bounds check. @param {Unit} u */
export const posKey = (u) => Math.round(u.y) * COLS + Math.round(u.x);
/** Chebyshev tile distance between two units (a huge enemy: from the nearest tile it occupies — sim/body.js). @param {Unit} a @param {Unit} b */
export const cheb = (a, b) => (b.hitArea ? bodyTileReach(b, Math.round(a.y), Math.round(a.x))
  : a.hitArea ? bodyTileReach(a, Math.round(b.y), Math.round(b.x))
    : Math.max(Math.abs(Math.round(a.y) - Math.round(b.y)), Math.abs(Math.round(a.x) - Math.round(b.x))));
/**
 * `damaged` ctx that sets off a "受到攻击时" counter: a damage instance from an enemy, of any kind — its normal attack, a
 * skill hit, an area pulse (深溟巢涌者's 无途径 法术伤害). The official counters fire on ON_TAKE_DAMAGE from a source of the
 * other side, not on attacks only (ArknightsGameData buff_template_data: inverse_damage / inverse_damage[magic] — 星熊 S2,
 * 年 S2 —, bubble_s_2 / bubble_t_1 — 泡泡 —, vendla_s_2 — 刺玫 —, yu_s_1[inverse_damage] — 余 S1 —, hsgma2_s_1 /
 * hsgma2_e_003_tr_take — 斩业星熊 —, mlynar_t_2[inverse] — 玛恩纳 无动于衷; 菲莱 S2's philae_s_2 checks no source at all).
 * Never a 流失 (PRTS 作战机制 "生命流失…不会触发反伤、受击回复等受到攻击触发的时点"), an element 损伤 (its own event), 无来源 damage
 * (no source to strike back) or another counter / reflection (tags 'counter' / 'reflect': no ping-pong). Community report
 * of 2026-10-06 (item 30): it took enemy attacks only, so 深溟巢涌者's pulse never set a counter off.
 * @param {DamagedEv} ctx
 */
export const byEnemyAttack = (ctx) => {
  const s = ctx.source, d = ctx.dmg;
  if (!s || s.side !== 'enemy' || !d || d.sourceless || ctx.type === 'element' || isHpLoss(d)) return false;
  return !(Array.isArray(d.tags) && (d.tags.includes('counter') || d.tags.includes('reflect')));
};
/**
 * `damaged` ctx of a damage that removed HP and can give 受击回复 SP — the engine's rule (damage.js applyHpLoss: not a 流失
 * (`noSp`, Battle.loseHp), not an element 损伤), whatever its source: an attack, a zone, the 无来源 源石溶剂 tick.
 * @param {DamagedEv} ctx
 */
export const hurtSpDamage = (ctx) => !!ctx.dmg && !ctx.dmg.noSp && ctx.type !== 'element' && ctx.amount > 0;
/**
 * Tell the view a unit's deploy direction changed in mid-battle: its model and facing ring follow (shared/protocol.js fxDir).
 * b.snap carries no direction, so a kit setting `unit.dir` without this turns only the range
 * (test/content/kit-facing.test.js).
 * @param {Battle} battle @param {Unit} u
 */
export const tellDir = (battle, u) => battle.fx('turnDir', { x: u.x, y: u.y, id: u.id, dir: u.dir });
/** A timed skill is running (no SP may be gained). @param {Unit} u */
const skillBusy = (u) => !!u.skill?.running;
/** Give SP unless a timed skill is running (AK: no SP gain during a skill). @param {Unit | null | undefined} u @param {number} n @param {string} [reason] */
export function giveSp(u, n, reason = 'talent') {
  if (!u || !u.skill || u.skill.noSkill || skillBusy(u) || !(n > 0)) return 0;
  return u.skill.gainSp(n, reason);
}

/**
 * 'hit' handler for damage dealt BY `unit` (pre-mitigation; mutate ctx.dmg). `calc`: it stands for what the official
 * client runs before the target can cancel the hit — the source's ON_CALCULATE_DAMAGE / ON_OUTPUT_MODIFIER /
 * ON_OUTPUT_DAMAGE, or a buff the attack puts on its target before the damage (`_activeBuffs`, `_additiveActiveBuffs`) —
 * so it runs on a 无敌 / 沉睡 target too (damage.js unhurtable; rules/sim.md 「무적·수면 대상에게 간 피해의 계산」).
 * @param {Battle} battle @param {Unit} unit @param {(ctx: HitEv) => void} fn @param {number} [priority] @param {boolean} [calc]
 */
export function onHitBy(battle, unit, fn, priority = 0, calc = false) {
  return battle.on('hit', (/** @type {HitEv} */ ctx) => { if (ctx.source === unit && ctx.target && ctx.target.side === 'enemy') fn(ctx); }, { owner: unit, priority, calc });
}
/** 'hit' handler for damage dealt TO `unit`. @param {Battle} battle @param {Unit} unit @param {(ctx: HitEv) => void} fn @param {number} [priority] */
export function onHitOn(battle, unit, fn, priority = 0) {
  return battle.on('hit', (/** @type {HitEv} */ ctx) => { if (ctx.target === unit) fn(ctx); }, { owner: unit, priority });
}
/** 'damaged' handler for damage dealt TO `unit`. @param {Battle} battle @param {Unit} unit @param {(ctx: DamagedEv) => void} fn @param {number} [priority] */
export function onDamagedOn(battle, unit, fn, priority = 0) {
  return battle.on('damaged', (/** @type {DamagedEv} */ ctx) => { if (ctx.target === unit) fn(ctx); }, { owner: unit, priority });
}
/**
 * 'damaged' handler that also runs for a hit its target cancelled ('voidHit': 无敌 / 沉睡, a dodge, a handler's cancel,
 * 限伤 — damage.js voided), for what the official client runs whatever the target does with the hit: the source's
 * ON_CALCULATE_DAMAGE / ON_OUTPUT_MODIFIER / ON_OUTPUT_DAMAGE (`Entity.ApplyModifier` runs them before the target's
 * `OnTakeDamage` cancels), a buff the attack puts on before its damage (`_activeBuffs`, `_additiveActiveBuffs`), a target's
 * ON_TAKE_DAMAGE graph without a FilterDamageModifer (`Entity.OnTakeDamage` runs every buff's after the cancel) — not one
 * that filters cancelled modifiers out (a FilterDamageModifer's or an InverseDamage's `_filterModifierCancelled`,
 * IfModifierTarget), reads the damage value, or is ON_APPLIED_MODIFIER / ON_BEFORE_TARGET_APPLY_MODIFIER
 * (only for a modifier left uncancelled) — rules/sim.md 「무적·수면 대상에게 간 피해의 계산」. A 'voidHit' comes as a
 * `damaged` ctx of `amount` 0 with its `why`. `invulnerable: false` skips the 无敌 / 沉睡 one: a graph whose own damage that
 * cancel takes too, with nothing before it that stays.
 * @param {Battle} battle @param {unknown} owner @param {(ctx: DamagedEv & { why?: string }) => void} fn
 * @param {{ priority?: number, invulnerable?: boolean }} [opts]
 */
export function onDamagedOrVoid(battle, owner, fn, opts = {}) {
  const priority = opts.priority ?? 0, skipInv = opts.invulnerable === false;
  battle.on('damaged', fn, { owner, priority });
  battle.on('voidHit', (/** @type {HitEv & { why: string }} */ ctx) => {
    if (!(skipInv && ctx.why === 'invulnerable')) fn({ ...ctx, amount: 0, type: ctx.dmg.type });
  }, { owner, priority });
}

/**
 * A module's "攻击附带x%攻击力的法术伤害" (LOR-X, buffs `*_e_002_tr`): a buff of its own unit on ON_CALCULATE_DAMAGE with no filter, whose
 * DamageViaAttr (attack type ADDITION: 'addition'; its own damage calculates without the event: `noCalc`) deals `scale` × ATK arts.
 * So it rides every damage of the unit calculated with that event — attacks, skill hits, a bond's or an item's 附加伤害 —
 * and lands before that damage, whatever the target does with it (a dodge); a 无敌 / 沉睡 target cancels the addition as well, so
 * the 'hit' of one is not asked for. `mulOf`: a factor of the ability the damage comes from (0: none). Rules: docs/rules/diy.md
 * 「부가 대미지 되먹임」.
 * @param {Battle} battle @param {Unit} unit @param {number} scale
 * @param {{ mulOf?: () => number, tags?: string[] }} [opts]
 */
export function onCalcAddition(battle, unit, scale, opts = {}) {
  if (!(scale > 0)) return;
  const tags = ['module', 'addition', ...(opts.tags ?? [])];
  onHitBy(battle, unit, ({ target, dmg }) => {
    if (dmg.noCalc || !hasHp(target)) return;
    const mul = opts.mulOf ? opts.mulOf() : 1;
    if (mul > 0) battle.dealDamage(unit, target, { amount: unit.s.atk * scale * mul, type: 'arts', noCalc: true, tags });
  });
}

/**
 * 庇护 (gamedata_const ba.protect "受到的物理和法术伤害降低相应比例（同名效果取最高）"; PRTS 术语释义 庇护): ONE effect per unit
 * whoever grants it — battle.applyStrongest under this key, the strongest value holds and a weaker one resumes when it
 * outlasts it. (遥's bubbles are a separate key, the client's damage_resistance[bonus] — they multiply with it.)
 */
export const PROTECT = 'protect';
/** The mods of a 庇护 value: physical and arts damage taken ×(1 − v). @param {number} v */
export const protectMods = (v) => ({ physTakenMul: 1 - v, artsTakenMul: 1 - v });
/** A hold that outlives one tick and lapses in the next: refreshed every tick while its condition lasts. */
export const PROTECT_TICK_HOLD = 1.5 * TICK;
/**
 * Hold 庇护 `value` on `target` for `duration` s (the shared PROTECT effect).
 * @param {import('../../../Battle.js').Battle} battle @param {import('../../../units.js').Unit} target @param {number} value
 * @param {number} duration @param {import('../../../units.js').Unit | null} [source]
 */
export function holdProtect(battle, target, value, duration, source = null) {
  if (value > 0) battle.applyStrongest(target, PROTECT, { duration, value, mods: protectMods, source });
}

/** Absolute tile keys of a grid (a 技能范围) at the unit's tile and facing: no 攻击距离 extension. @param {Unit} unit @param {Grid} grid */
export const keysOf = (unit, grid) => absoluteRangeKeys(grid, unit.tileR, unit.tileC, unit.dir, 0);
/** The unit's own attack range: the live grid behind its rangeKeys, without the extra keys. @param {Unit} unit */
export const ownRange = (unit) => new Set(keysOf(unit, unit.liveRangeGrid ?? unit.rangeGrid ?? [[0, 0]]));
/** The enemies of the unit's range and the ones it blocks, in its target order (`_targetMotion` 3: air units too). @param {Battle} battle @param {Unit} unit */
export function rangeFoes(battle, unit) {
  const air = { canHitFly: true };
  const pool = battle.enemiesInKeys(unit.rangeKeys, unit, air);
  for (const e of battle.blockedTargets(unit, air)) if (!pool.includes(e)) pool.push(e);
  sortEnemyTargets(battle, unit, pool, null);
  return pool;
}
/**
 * Targetable enemies inside `grid` (relative to the unit; null ⇒ current range), best targets first. `own`: her own range
 * without any 攻击距离 extend instead (a selector whose AutoLoadBoxRange has `_extendable` off: battle.ownRangeKeys).
 * @param {Battle} battle @param {Unit} unit @param {Grid | null | undefined} grid
 * @param {{ n?: number, priority?: string | null, canHitFly?: boolean, groundOnly?: boolean, own?: boolean }} [opts]
 * @returns {Unit[]}
 */
export function enemiesInGrid(battle, unit, grid, { n = 0, priority = null, canHitFly = true, groundOnly = false, own = false } = {}) {
  const keys = own ? [...battle.ownRangeKeys(unit)] : grid ? absoluteRangeKeys(grid, unit.tileR, unit.tileC, unit.dir, 0) : unit.rangeKeys;
  const list = battle.enemiesInKeys(keys, unit, { canHitFly, groundOnly });
  sortEnemyTargets(battle, unit, list, priority ?? unit.profile?.priority ?? null);
  return n > 0 && list.length > n ? list.slice(0, n) : list;
}
/**
 * Deployed allies (no devices) whose tile is inside `grid` relative to `unit` (null ⇒ current range) — never a 孤立 unit
 * (炎佑: Battle.allySelectable), as Battle.alliesInGrid.
 * @param {Battle} battle @param {Unit} unit @param {Grid | null} [grid]
 * @returns {Unit[]}
 */
export function alliesInGridOf(battle, unit, grid = null) {
  const set = grid ? new Set(absoluteRangeKeys(grid, unit.tileR, unit.tileC, unit.dir, 0)) : (unit.rangeKeySet || new Set(unit.rangeKeys || []));
  return battle.allyUnits.filter((/** @type {Unit} */ a) => a.alive && a.deployed && !a.hidden && a.kind !== 'device' && set.has(a.tileR * COLS + a.tileC) && battle.allySelectable(a, unit));
}
/**
 * The ground enemy an alchemy unit cast at `first` is thrown at as its ability strikes: `_selectTargetTiming` 1 picks again there,
 * and `_alwaysIncludeTarget` puts the one it was cast at in the place of the last picked (one target: of the only one) while it
 * lives, in range or not (`AbilityStandard.UpdateTargets`). It is gone: the first of her own range; nobody: where it was
 * (`_emitToInputPosWhenTargetIsInvalid`). @param {Battle} battle @param {Unit} unit @param {Unit} first
 */
export const thrownAt = (battle, unit, first) => (first.alive ? first : enemiesInGrid(battle, unit, null, { n: 1, groundOnly: true, own: true })[0] ?? first);
/** Any targetable enemy in the unit's current range. @param {Battle} battle @param {Unit} unit */
export const enemyInRange = (battle, unit) => battle.enemiesInKeys(unit.rangeKeys, unit, { canHitFly: true }).length > 0;

/** Run `fn` once per battle for `key` (battle-wide handlers shared by several units). */
/** @type {WeakMap<Battle, Set<string>>} */
const ONCE = new WeakMap();
/** @param {Battle} battle @param {string} key @param {() => void} fn */
export function once(battle, key, fn) {
  let s = ONCE.get(battle);
  if (!s) ONCE.set(battle, (s = new Set()));
  if (s.has(key)) return;
  s.add(key);
  fn();
}

/** Permanent talent stat buff (survives death / redeploy). @param {Battle} battle @param {Unit} unit @param {string} key @param {Record<string, number>} mods */
export function statBuff(battle, unit, key, mods) {
  /** @type {Record<string, number>} */
  const m = {};
  for (const [k, v] of Object.entries(mods)) if (Number.isFinite(v) && v !== 0 && !(k.endsWith('Mul') && v === 1)) m[k] = v;
  if (Object.keys(m).length) battle.addBuff(unit, { key, mods: m, persist: true, allowDead: true, tags: ['talent'] });
}

/**
 * Keep buff `key` on `unit` exactly while cond() holds (checked every tick). `mods` may be a function.
 * @param {Battle} battle @param {Unit} unit @param {string} key @param {() => unknown} cond
 * @param {Bb | (() => Bb) | null} mods @param {Bb} [extra]
 */
export function toggleBuff(battle, unit, key, cond, mods, extra = {}) {
  const check = () => {
    const want = up(unit) && !!cond();
    const has = unit.findBuff(key);
    if (want && !has) battle.addBuff(unit, { key, mods: typeof mods === 'function' ? mods() : mods, tags: ['talent'], ...extra });
    else if (!want && has) battle.removeBuff(unit, key);
  };
  battle.on('tick', check, { owner: unit });
  battle.on('battleStart', check, { owner: unit });
  battle.on('deploy', (/** @type {DeployEv} */ ctx) => { if (ctx.unit === unit && battle.started) check(); }, { owner: unit });
}

/**
 * Aura while `unit` is on the field: every `interval` s, allies passing `select(a)` get buff `key` for slightly longer
 * than the interval. Several sources of the same aura never stack: the strongest `value` wins. `visible`: the buff is
 * announced to the view (its official buff carries an effect).
 * @param {Battle} battle @param {Unit} unit
 * @param {{ key: string, select: (a: Unit) => unknown, mods: Bb | ((a: Unit) => Bb), value?: number, interval?: number,
 *   visible?: boolean }} opts
 */
export function installAura(battle, unit, { key, select, mods, value = 0, interval = 0.5, visible = false }) {
  battle.every(interval, () => {
    if (!up(unit)) return;
    for (const a of /** @type {Unit[]} */ (battle.alliesFor(unit))) {
      if (!select(a)) continue;
      const cur = /** @type {BuffRec | null} */ (a.findBuff(key));
      if (cur && cur.source !== unit && (cur.data?.v ?? 0) > value && cur.timeLeft > 0.05) continue;
      battle.addBuff(a, { key, duration: interval + 0.1, mods: typeof mods === 'function' ? mods(a) : mods, source: unit, data: { v: value }, tags: ['aura'], ...(visible ? { visible } : null) });
    }
  }, { owner: unit, immediate: true });
}

/** Extra natural SP recovery (+perSec) while cond() holds (hooks the per-tick 'time' SP gain). @param {Battle} battle @param {Unit} unit @param {number} perSec @param {() => unknown} cond */
export function spTimeBonus(battle, unit, perSec, cond) {
  if (!(perSec > 0)) return;
  battle.on('spGain', (/** @type {{ unit: Unit, reason: string, amount: number }} */ ctx) => {
    if (ctx.unit === unit && ctx.reason === 'time' && cond()) ctx.amount += perSec * battle.dt;
  }, { owner: unit });
}

/** Module "攻击范围内敌人的隐匿效果失效": stealthed enemies inside the current range are revealed. @param {Battle} battle @param {Unit} unit @param {number} [interval] */
export function installReveal(battle, unit, interval = 0.2) {
  battle.every(interval, () => {
    if (!up(unit) || !unit.rangeKeySet) return;
    for (const e of battle.enemies) {
      if (!e.alive || e.hidden || !e.s.flags.stealth || !bodyInRange(e, unit.rangeKeySet)) continue;
      const was = !!e.s.flags.reveal;
      if (battle.applyStatus(e, 'reveal', { duration: interval + 0.1, source: unit }) && !was) battle.fx('reveal', { x: e.x, y: e.y, id: e.id });
    }
  }, { owner: unit });
}

/**
 * 灵知 / 流明 S2's charge stages (2026-10-22, docs/rules/audio.md 「버프·커스텀 트리거 소리」): gnosis_s_2[eff_cond] /
 * lumen_s_2[eff_cond] (every 0.1 s): 1 charge creates [effect1] (audioSignal gnosis_s_2[audio1] / lumen_s_2[audio1]) unless
 * held, 2 charges replace it by [effect2] ([audio2]) unless held; a cast clears both (*_enhance_judge), and 0 charges too.
 * `n` is the kit's 'charges' (-1 at a cast); the stage held is `unit.mem.chargeStage` (cleared by each deployment, as the
 * client's buffs leave with her). Returns the 'charges' event's sound key (`gnosis:s2:1` …) or null.
 * @param {Unit} unit @param {'gnosis' | 'lumen'} who @param {number} n
 */
export function chargeStageKey(unit, who, n) {
  if (n <= 0) { unit.mem.chargeStage = 0; return null; }
  const k = n >= 2 ? 2 : 1;
  if ((unit.mem.chargeStage ?? 0) === k) return null;
  unit.mem.chargeStage = k;
  return `${who}:s2:${k}`;
}

/**
 * The tile of range `keys` closest to straight ahead of `unit`, the farthest first — the farthest tile straight ahead whenever
 * the range has one (PRTS 解构涌潮 备注: no enemy in range → thrown there). S2's Mark `TileSelector` is `_filterType` 29
 * DIST_DES_FRONT_FIRST (공식 클라에서 확인: `TileSelector._DoFilter` sorts the tiles of its range stably by the angle between
 * her facing and the tile, then the farther first, and keeps `_maxNum` 1; its `_options` let every tile through). Her own
 * tile is left out [ASSUMED: the angle of a zero vector is not read; her ranges always reach ahead of her].
 * Users: 引星棘刺 S2's tile (her own range, battle.ownRangeKeys) and her ALC-Y special unit's (`AssignFarthestForwardTileInAnchorRangeToBB`),
 * 锡人 S2's and 旅骨's `HitTile`.
 * @param {Battle} battle @param {Unit} unit @param {Iterable<number>} keys @returns {{ x: number, y: number } | null}
 */
export function farthestForward(battle, unit, keys) {
  let best = null;
  for (const k of keys) {
    const r = Math.floor(k / COLS), c = k % COLS;
    if (!battle.grid.inRect(r, c)) continue;
    const [lat, d] = toLocal(r - unit.tileR, c - unit.tileC, unit.dir);
    const len = hypot(lat, d);
    if (len === 0) continue;
    // a smaller angle = a larger cosine d / len (MathUtil.LT / GT: 1e-5 apart); a tie goes to the farther, then the first
    const cos = d / len;
    if (!best || cos > best.cos + 1e-5 || (cos > best.cos - 1e-5 && len > best.len + 1e-5)) best = { cos, len, x: c, y: r };
  }
  return best ? { x: best.x, y: best.y } : null;
}

/**
 * Whether an alchemy unit of anyone is out, in flight too (the 炼金师 module trait "场上存在炼金单元时": a projectile of
 * `_projectileType` ALCHEMY_UNIT; PRTS "任何来源的任何炼金单元弹道"): 引星棘刺's units in the air (`mem.thrown`) and her areas and
 * 旅骨's units (`mem.zones`), 锡人's units (`mem.tinZones`). @param {Battle} battle
 */
export const alchemyOut = (battle) => battle.allyUnits.some((a) => a.mem && ((a.mem.zones?.length ?? 0) > 0 || (a.mem.tinZones ?? 0) > 0 || (a.mem.thrown ?? 0) > 0));

/**
 * How a kit's projectile `shot` (a record of `shot.skills` / `shot.throws`) flies from `unit` to `t` (a unit or a point):
 * its two ends (shotEnds: the muzzle, a unit's hit point — each on the side its model faces, ai.js shotEnd) and the seconds
 * between them at its `speed`.
 * @param {Unit} unit @param {{ speed?: number, from?: unknown } | null | undefined} shot @param {Unit | { x: number, y: number }} t
 */
export function shotPath(unit, shot, t) {
  const speed = Number(shot?.speed);
  if (!(speed > 0)) throw new Error(`${unit.def?.charId ?? unit.id}: no flying skill shot in its record (tools/build-data.mjs opShot)`);
  const ends = shotEnds(shot, shotEnd(unit), 'side' in t ? shotEnd(t) : { x: t.x, y: t.y });
  return { speed, ends, flight: hypot(t.x + ends.to[0] - unit.x - ends.from[0], t.y + ends.to[1] - unit.y - ends.from[1]) / speed };
}

/**
 * @typedef {{ mount: string, mp: number | null, from?: unknown, skillFrom?: unknown[] }} EmitPoint
 * @typedef {{ key: string, speed: number, move?: string, loop?: string, start?: string, points: EmitPoint[] }} EmitRec
 */
/**
 * The record of projectile `key` a buff of `unit` shoots (data `shot.emits`, by buff key — tools/build-data.mjs opShot from
 * op_projectiles.py buff_emits: a buff template's EmitProjectileUseAbilitySelector). Looked up by the projectile, not the
 * buff key: a buff key written in a kit is read as one the kit draws (tools/build-fx-plays.mjs kitNamedKeys). Throws on
 * one the record lacks or that does not fly.
 * @param {Unit} unit @param {string} key
 * @returns {EmitRec}
 */
export function emitRec(unit, key) {
  const all = /** @type {Record<string, EmitRec>} */ (unit.def?.shot?.emits ?? {});
  const rec = Object.values(all).find((r) => r.key === key);
  if (!(Number(rec?.speed) > 0) || !rec?.points?.length) throw new Error(`${unit.def?.charId ?? unit.id}: no flying ${key} projectile in its shot record (tools/build-data.mjs opShot emits)`);
  return rec;
}

/** @typedef {{ move: string, speed: number, delay?: number, life?: number, height?: number, noRaise?: number }} NamedRec a `shot.named` record (namedRec) */
/**
 * The flight of projectile `key` that `unit`'s prefab names (data `shot.named`, tools/build-data.mjs opShot from op_projectiles.py
 * named_keys: an ability's projectile outside the attack modes too — 维伊's volley, 琳琅诗怀雅's coins, 伊内丝's recalled sentry):
 * { move, speed, delay?, life?, height?, noRaise? } (the data record as built: simdata.js does not normalise it; `delay` its
 * `_delayToStart`, `life` its `_lifeTime`, `height` / `noRaise` a PARACURVE's lob) for a kit that hands the view the speed it
 * flies at (the event's `speed`, render/fx/kitofficial.js `fly`). Throws on one the record lacks or that does not fly.
 * @param {Unit} unit @param {string} key
 * @returns {NamedRec}
 */
export function namedRec(unit, key) {
  const rec = /** @type {Record<string, NamedRec> | undefined} */ (unit.def?.raw?.shot?.named)?.[key];
  if (!rec || !(Number(rec.speed) > 0)) throw new Error(`${unit.def?.charId ?? unit.id}: no flying ${key} projectile in its shot record (tools/build-data.mjs opShot named — tools/local-extract/op_projectiles.py --id)`);
  return rec;
}

/** @typedef {{ key?: string, move?: string, speed?: number, life?: number, radius?: number, roff?: [number, number], load?: 'scale' | 'set', inTime?: number, born?: number }} ShotRecord a projectile record of `unit.def.raw.shot` (shotRecord) */
/**
 * The record of projectile `key` among `unit`'s shot records as built (`unit.def.raw.shot`: `named`, `base`, `skills`, `throws`,
 * `emits` — tools/build-data.mjs opShot from op_projectiles.py; simdata.js normShot keeps neither `life` nor `radius`), flying or
 * not (namedRec takes only a flying one): `life` its `_lifeTime`, `radius` / `roff` its CircleCollider2D (op_projectiles.py
 * collider_radii: the circle its hit behaviour overlaps the units with), `inTime` the `_onlyReachedInTime` of a
 * TRACE_TARGET_WITH_SPEED flight (it reaches its target that long after it is made, whatever the distance), `born` its
 * `_randomDelayToBorn` (the most seconds it waits to be born, none without it). Throws on a key the records lack.
 * @param {Unit} unit @param {string} key
 * @returns {ShotRecord}
 */
export function shotRecord(unit, key) {
  return defShotRecord(unit.def, key, unit.id);
}

/**
 * `born()` runs as a projectile of record `rec` fired now is born: after its `born` wait (0 to that many s, `battle.rng`) in the
 * whole frames of a battle coroutine (projectiles.js stopSteps; battle/hooks.js after counts the first), at once without one. The wait is the battle's: the shooter's
 * fall does not stop it, nor the target's (Projectile._InitInline → AsyncUtil.InvokeFixedDelayGlobal → _DelayToBorn). A
 * projectile takes its first turn after its birth. docs/rules/sim.md 「투사체가 닿고 멈추는 때」.
 * @param {Battle} battle @param {ShotRecord} rec @param {() => void} born
 */
export function bearShot(battle, rec, born) {
  const most = Number(rec.born) || 0;
  if (most > 0) battle.after(stopSteps(battle.rng.range(0, most)) * TICK, born, { coroutine: true });
  else born();
}

/**
 * An ability of `unit` drops its projectile `key` on `e`: one with no movement, whose hit is `_alwaysHitTraceTargetInTheEnd` as its
 * `_lifeTime` ends (the sword rain of 德克萨斯 S2 and 缄默德克萨斯 S3). Born late (bearShot), seen on `e` as it is
 * (`_effectsToTargetWhenStart`: fx 'swordRain', src — the view draws the skill's own); `hit()` in the turn its life ends, if `e` lives.
 * @param {Battle} battle @param {Unit} unit @param {string} key @param {Unit} e @param {() => void} hit
 */
export function dropSword(battle, unit, key, e, hit) {
  const rec = shotRecord(unit, key);
  bearShot(battle, rec, () => {
    battle.fx('swordRain', { x: e.x, y: e.y, id: e.id, src: unit.id });
    attachShot(battle, unit, e, rec, () => { if (e.alive) hit(); }, { turns: lifeTurns(Number(rec.life)) });
  });
}

/** shotRecord of a def (`def.raw.shot`): a kit's builder has the def before any unit. @param {KitDef} def @param {string} key @param {unknown} [who] @returns {ShotRecord} */
function defShotRecord(def, key, who) {
  /** @typedef {ShotRecord | null | undefined} R */
  const s = /** @type {{ named?: Record<string, ShotRecord>, base?: R, skills?: R[], throws?: R[], emits?: Record<string, ShotRecord> } | undefined} */ (def?.raw?.shot);
  const rec = s?.named?.[key] ?? [s?.base, ...(s?.skills ?? []), ...(s?.throws ?? []), ...Object.values(s?.emits ?? {})].find((r) => r?.key === key);
  if (!rec) throw new Error(`${def?.charId ?? who}: no ${key} projectile in its shot records (tools/build-data.mjs opShot — tools/local-extract/op_projectiles.py --id)`);
  return rec;
}

/**
 * The CircleCollider2D of projectile `key` among `def`'s shot records (shotRecord; the builder of a kit reads it before any
 * unit): `radius` (tiles) and `off`, its centre [x, y] off the projectile's (the record's `roff`, else [0, 0]) — the circle
 * its hit behaviour overlaps the units with (op_projectiles.py collider_radii), for the splash, the cloud or the sweep a
 * kit deals with it. The radius is the one the projectile has once made (projectiles.js shotRadius): a circle its hit
 * behaviour loads takes `bb`'s `<at>projectile_range` (× the prefab radius when it scales) — `bb` the blackboard the
 * projectile carries (the skill's for its ability's shot, with `at` 'attack@' for an attack's shot; null: none), which a
 * loaded record must be given. Throws on a record without a radius, and on a loaded one called without `bb`.
 * @param {KitDef} def @param {string} key @param {Readonly<Record<string, unknown>> | null} [bb] @param {string} [at]
 * @returns {{ radius: number, off: [number, number] }}
 */
export function shotCollider(def, key, bb, at = '') {
  const rec = defShotRecord(def, key);
  if (rec.load != null && bb === undefined) throw new Error(`${def?.charId}: ${key}'s circle is sized from its blackboard (load ${rec.load}) — pass shotCollider the blackboard the projectile carries, null for none (docs/rules/diy.md 「투사체 원의 반경」)`);
  const radius = shotRadius(rec, bb, at);
  if (!(radius > 0)) throw new Error(`${def?.charId}: ${key} without a collider radius in its shot record (tools/local-extract/op_projectiles.py collider_radii)`);
  return { radius, off: rec.roff ? [Number(rec.roff[0]), Number(rec.roff[1])] : [0, 0] };
}

/**
 * The lob of projectile `key` of `unit`'s shot records when it flies a parabola (`move` PARACURVE: `height` its
 * `_raiseHeight`, `noRaise` its `_noRaiseHeightThreshold`), as fields of a kit's fx event for the arc the view draws it on
 * (render/fx/kitofficial.js `evLob` → fxgame.js planShots); none for a straight one or a key the records lack. Read from the
 * data record as built (`unit.def.raw.shot`: `named`, `skills`, `throws`, `emits` — simdata.js normShot keeps no lob).
 * @param {Unit} unit @param {string | null | undefined} key
 * @returns {{ height?: number, noRaise?: number }}
 */
export function shotLob(unit, key) {
  /** @typedef {{ key?: unknown, move?: unknown, height?: unknown, noRaise?: unknown }} LobRec */
  const s = /** @type {{ named?: Record<string, LobRec>, skills?: (LobRec | null)[], throws?: (LobRec | null)[], emits?: Record<string, LobRec> } | undefined} */ (unit.def?.raw?.shot);
  if (!key || !s) return {};
  const rec = s.named?.[key] ?? [...(s.skills ?? []), ...(s.throws ?? []), ...Object.values(s.emits ?? {})].find((r) => r?.key === key);
  const h = rec && rec.move === 'PARACURVE' ? Number(rec.height) : NaN;
  if (!(h > 0)) return {};
  const nr = rec?.noRaise == null ? NaN : Number(rec.noRaise);
  return { height: h, ...(Number.isFinite(nr) ? { noRaise: nr } : {}) };
}

/**
 * Where point `p` of an emit record leaves `unit` now: posed in the attack mode it is in (`skillFrom[i]` under skill i's mode,
 * as ai.js modeShot picks a mode's shot), else in the Default mode's clip (`from`). A shot record for shotPath / shotEnds.
 * @param {Unit} unit @param {EmitPoint} p
 */
export function emitFrom(unit, p) {
  const i = unit.skill && unit.skill.active && !unit.skill.spec?.baseClip ? unit.def?.skill?.index : null;
  return { from: (Number.isInteger(i) && p.skillFrom?.[/** @type {number} */ (i)]) || p.from };
}

/**
 * A skill's projectile thrown at `t` (a unit, followed until it reaches, or where it fell; or a point), which makes an area
 * where it lands: it flies `shot` (the operator's own record, data `shot.skills[i]` / `shot.throws[i]`: TRACE_TARGET_WITH_SPEED or PARACURVE)
 * from the muzzle, does nothing on the way (`_onlyCheckHitWhenReachTarget` / `_hitAfterReached`) and stops `dur` s after its
 * reach (`_delayAfterReached` with `projectile_delay_time`: projectiles.js stopSteps; docs/rules/sim.md 「투사체가 닿고 멈추는
 * 때」). `onReach(x, y, life)` makes the area (`life`: the seconds to its stop). The 'zone' fx (`zone`: its own fields) goes
 * at the throw — the view flies the projectile, `flight` s — and again under the same `key` as it reaches, with what
 * `onReach` returns (its sounds `k`, its drift `v`). Returns the projectile in flight.
 * @param {Battle} battle @param {Unit} unit @param {{ speed?: number, from?: unknown } | null | undefined} shot
 * @param {Unit | { x: number, y: number }} t
 * @param {{ dur: number, key: string, zone: Record<string, unknown>, onReach: (x: number, y: number, life: number) => Record<string, unknown> | void }} o
 */
export function throwShot(battle, unit, shot, t, { dur, key, zone, onReach }) {
  const foe = 'side' in t ? t : null, x0 = t.x, y0 = t.y;
  const { speed, ends, flight } = shotPath(unit, shot, t);
  const life = stopSteps(dur) * battle.dt;
  battle.fx('zone', { ...zone, x: x0, y: y0, id: unit.id, duration: flight + life, flight, key });
  return battle.addProjectile({ from: unit, ...(foe ? { target: foe } : { to: { x: x0, y: y0 } }), speed, ends, visual: 'none', source: unit, hitDead: true,
    onHit: (/** @type {{ x: number, y: number }} */ c) => {
      const more = onReach(c.x, c.y, life);
      battle.fx('zone', { ...zone, x: c.x, y: c.y, id: unit.id, duration: life, key, reach: 1, ...more });
    } });
}

/**
 * A cast that waits for its projectile (`_waitForProjectileInvalid`: 截云 S2, Miss.Christine S2) has ended — with it, or
 * before it (her fall, a 【移动】): the projectile goes with the cast, flying or lying there (ProjectileToTileAbility.OnCastEnd
 * interrupts each one left), and what the view holds of it (`key`, its 'zone') ends.
 * @param {Battle} battle @param {Unit} unit @param {ReturnType<Battle['addProjectile']>} shot @param {string} key
 */
export function stopThrown(battle, unit, shot, key) {
  battle.projectiles.stop(shot);
  battle.fx('zone', { x: shot.x, y: shot.y, id: unit.id, duration: battle.dt, key, reach: 1 });
}

/**
 * The area of a projectile that has reached (call it there): who stands in it, until the projectile stops `dur` s later.
 * The client's AuraHitBehaviour / MultiHitBehaviour take a unit in as its collider enters and let it go as it leaves
 * (physics trigger events, `_detachBuffsWhenTargetLeave`; the stop lets all go, `_detachAllBuffsWhenStopped`), from the
 * step after the reach on (the colliders' events come after the step: [ASSUMED] engine internals). So each step `look` is
 * asked who is inside; `enter(u, f)` makes a newcomer's state, `stay(u, state, f)` runs for everyone inside (the step it
 * entered in too), `leave(u, state)` once it is out or down (`f`: steps since the reach), `stop(f)` as the projectile stops.
 * `turns`: it ends at the end of its life instead, that many turns after the reach (projectiles.js lifeTurns − the reach's);
 * `source`: it stops as that one falls too (`_stopWhenSourceInvalid`).
 * @template S
 * @param {Battle} battle @param {{ dur?: number, turns?: number, source?: Unit, look: () => Unit[], enter: (u: Unit, f: number) => S,
 *   stay: (u: Unit, state: S, f: number) => void, leave: (u: Unit, state: S) => void, stop?: (f: number) => void }} o
 */
export function landedArea(battle, { dur = 0, turns, source, look, enter, stay, leave, stop }) {
  // (a life ends in the projectile's own turn, after the units': the step after it is the first without it)
  const end = turns !== undefined ? turns + 1 : stopSteps(dur);
  /** @type {Map<Unit, S>} */
  const inside = new Map();
  let f = 0;
  battle.every(battle.dt, (/** @type {Battle} */ _b, /** @type {Scheduled} */ sc) => {
    const over = ++f >= end || (!!source && !source.alive);
    const now = new Set(over ? [] : look());
    for (const [u, st] of [...inside]) if (!u.alive || !now.has(u)) { inside.delete(u); leave(u, st); }
    if (over) { sc.cancel(); if (stop) stop(f); return; }
    for (const u of now) {
      let st = inside.get(u);
      if (st === undefined) inside.set(u, st = enter(u, f));
      stay(u, /** @type {S} */ (st), f);
    }
  });
}

/** The steps between two hits of a drag's damage: its buff's `triggerInterval` 0.066 s. */
const DRAG_GAP = 2;
/**
 * The damage of a 钩索师's elite module (HOK-X / HOK-Y trait: `value` arts per tile) to an enemy her pull drags — the official
 * buffs slchan_e_trait / glady_e_trait: as the pull takes hold of the enemy (ON_MAKE_ENEMY_UNBALANCED) it gets one rupture buff
 * of hers, which every 0.066 s deals the distance it moved since the last hit × `value`, whatever moved it (DamageByDistance),
 * ends itself once the enemy is out of 失衡, and deals the rest as the pull ends (ON_END_PULLING; docs/rules/sim.md 「끌어당김은
 * 시간에 걸친다」). Give what it returns to the pull (Battle.pull `onStart` / `onEnd`).
 * @param {Battle} battle @param {Unit} unit @param {Unit} e @param {Bb} tb her trait blackboard (no `value`: no module)
 */
export function dragDamage(battle, unit, e, tb) {
  const value = num(tb.value);
  if (!(value > 0)) return {};
  /** @type {Map<Unit, { from: number, timer: Scheduled }>} */
  const drags = (unit.mem.drags ??= new Map());
  const hit = () => {
    const d = drags.get(e), moved = d ? e.slid - d.from : 0;
    if (!d || !(moved > 0) || !e.alive) return;
    d.from = e.slid;
    battle.dealDamage(unit, e, { amount: value * moved, type: 'arts', isSkill: true, noCalc: true, tags: ['drag'], k: [] });   // (dodged as any arts damage: the node's modifier has no `ignoreMissFlag`; calculated without her: DamageByDistance gives CalculateDamage the target alone)
  };
  const end = () => { drags.get(e)?.timer.cancel(); drags.delete(e); };
  return {
    onStart() {
      if (drags.has(e)) return;   // (UNIQUE)
      let n = 0;
      const timer = battle.every(battle.dt, () => {
        if (!e.alive || !(/** @type {number} */ (e.unbalanceUntil) > battle.time)) end();
        else if (++n % DRAG_GAP === 0) hit();
      }, { owner: unit });
      drags.set(e, { from: e.slid, timer });
    },
    onEnd() { hit(); end(); },
  };
}

/** How long a held status outlasts its last hold: the unit's own turn of that step, gone in its next one. */
const HELD = 1.5 * TICK;
/**
 * Keep status `key` on `u` while it stands in an area — call it every step (landedArea `stay`): it ends as the area lets `u`
 * go (the client detaches its endless buff), while one from elsewhere keeps its own time. No 抵抗: that only shortens a time.
 * @param {Battle} battle @param {Unit} u @param {string} key @param {Unit} source @param {number} [value]
 */
export function holdStatus(battle, u, key, source, value) {
  const held = /** @type {Buff[]} */ (u.buffs).find((b) => b.status === key && (value === undefined || b.data?.value === value));
  if (held) held.timeLeft = Math.max(held.timeLeft, HELD);
  else battle.applyStatus(u, key, { duration: HELD, value, source, resistApplied: true });
}

/**
 * A tile a summon may take: inside the field and not reserved (Battle.isReservedTile: nobody on it, no knocked-out
 * operator lying there, not the home tile of a board unit that has not deployed yet / waits to redeploy — a summon
 * there would stop that operator from redeploying until it leaves).
 * @param {Battle} battle @param {number} r @param {number} c @param {Unit | null} [src]
 */
export function summonTileFree(battle, r, c, src = null) {
  return Number.isInteger(r) && Number.isInteger(c) && battle.grid.inRect(r, c) && !battle.isReservedTile(r, c, null, src);
}

/**
 * The tiles of `keys` (default: `unit`'s range) its skill may put a summon on: free (summonTileFree) and deployable — melee
 * tiles, with `ranged` the ranged ones too.
 * @param {Battle} battle @param {Unit} unit @param {{ ranged?: boolean, keys?: Iterable<number> }} [opts]
 * @returns {Tile[]}
 */
export function summonTiles(battle, unit, { ranged = false, keys = unit.rangeKeys ?? [] } = {}) {
  /** @type {Tile[]} */
  const out = [];
  for (const k of keys) {
    const r = Math.floor(k / COLS), c = k % COLS;
    if (summonTileFree(battle, r, c, unit) && battle.grid.canStand(r, c, { ranged })) out.push([r, c]);
  }
  return out;
}

/**
 * The first `need` of `tiles` ([r, c], free tiles of `unit`'s range) in the order of the official TileSelector filter
 * BETTER_ENEMY_WITH_COLLIDER with `_alwaysRandomInTheEnd` (`TileSelector._DoFilter`; 黑键 S2, W S2, 迷迭香 S3, 蜜蜡 S2, 风丸 S2 — PRTS 备注 "可选敌人中点所在
 * 地块（按地块上所有可选敌人中最高仇恨值降序）>距离其它可选敌人最近地块>其它地块（随机排序）"): ① the tiles a selectable enemy
 * (`profile`) stands on, by the best of them in the hatred order (`_CheckHatredEnemyOnTile`); ② then, for each selectable
 * enemy of `unit`'s range in the hatred order (the selector's own targets: OnPostFilter HATRED_DES), the tile of `tiles`
 * nearest it — none when that one is already taken (`_GetNearestTile` looks at all of them, the first of equal distances);
 * ③ then the rest at random (battle.rng). The list is reordered by swaps, as the client's.
 * `keys`: the selector's own range where it is not the unit's.
 * @template {ReadonlyArray<number>} T
 * @param {Battle} battle @param {Unit} unit @param {T[]} tiles @param {number} need @param {object} profile
 * @param {number[]} [keys]
 * @returns {T[]}
 */
export function betterEnemyTiles(battle, unit, tiles, need, profile, keys = unit.rangeKeys ?? []) {
  const list = tiles.slice();
  const n = Math.min(need, list.length);
  if (!(n > 0)) return [];
  const swap = (/** @type {number} */ a, /** @type {number} */ b) => { const t = list[a]; list[a] = list[b]; list[b] = t; };
  const foes = /** @type {Unit[]} */ (sortEnemyTargets(battle, unit, battle.enemiesInKeys(keys, unit, profile), null));
  /** @type {Map<number, number>} */
  const rank = new Map();
  foes.forEach((e, i) => { const k = posKey(e); if (!rank.has(k)) rank.set(k, i); });
  const rankOf = (/** @type {T} */ [r, c]) => rank.get(r * COLS + c) ?? Infinity;
  let picked = 0;
  for (let i = 0; i < list.length; i++) if (rankOf(list[i]) !== Infinity) swap(picked++, i);   // ①
  const head = list.slice(0, picked).sort((a, b) => rankOf(a) - rankOf(b));
  for (let i = 0; i < picked; i++) list[i] = head[i];
  for (const e of foes) {   // ②
    if (picked >= n) break;
    let best = -1, bd = Infinity;
    for (let i = 0; i < list.length; i++) {
      const dx = list[i][1] - e.x, dy = list[i][0] - e.y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    if (best >= picked) swap(picked++, best);
  }
  if (picked < n) {   // ③
    const rest = list.slice(picked);
    battle.rng.shuffle(rest);
    for (let i = 0; i < rest.length; i++) list[picked + i] = rest[i];
  }
  return list.slice(0, n);
}

/** Skill spec kind for an instant skill with (possible) charges. @param {{ skill?: { maxCharges?: number } | null } | null | undefined} def */
export const instantKind = (def) => ((def?.skill?.maxCharges ?? 1) > 1 ? 'charges' : 'instant');

/**
 * SkillRecord `skillId` of a raw chess record (DESIGN §16 operator loadouts): the selected skill (`chess.skill`) or one of
 * `chess.skills[]` (every skill of the chess at its level — bb, duration, rangeGrid, trigger). Null when absent.
 * A kit's `skills` map builds every entry from its own record, so each spec is right whichever skill is selected.
 * @param {KitChess} chess @param {string} skillId
 */
export function skillRec(chess, skillId) {
  if (chess?.skill && (chess.skill.skillId ?? chess.skill.id) === skillId) return chess.skill;
  return (chess?.skills ?? []).find((s) => s && s.skillId === skillId) ?? null;
}
/** Blackboard of skill `skillId` of a raw chess record ({} when absent). @param {KitChess} chess @param {string} skillId */
export const skillBbOf = (chess, skillId) => skillRec(chess, skillId)?.bb ?? {};

/**
 * Skill blackboard `base_attack_time` → engine batPct of this chess's base attack time. The value is a FLAT change of
 * the base attack time in seconds (AK attribute ADDITION: 送葬人 −0.5 on 2.3 s "少量缩短(-0.5)" ⇒ 1.8 s, 红豆 +0.5
 * "略微增大(+0.5)" — the same convention as the tier-4 / tier-5 kits), except a positive value described as a shortening, which is
 * the new interval ratio (深靛 0.7 "攻击间隔略微缩短" ⇒ ×0.7). The convention is per skill in AK: skills PRTS lists as
 * a ratio (雷蛇 反击电弧 "+70%", 古米 食粮烹制 "+130%", 深靛 灯塔守卫者 "-80%") use batPct = value directly, not this.
 * @param {unknown} v @param {KitChess} [chess] @param {string} [desc]
 */
export function batMod(v, chess = null, desc = '') {
  const x = num(v, 0);
  if (!x) return 0;
  if (x > 0 && x < 1 && /间隔[^，。；]*缩短/.test(desc)) return x - 1;
  const bat = num(chess?.stats?.bat, 1) || 1;
  return Math.max(-0.9, x / bat);
}
/** "周围8格" = Chebyshev ring 1 ⇒ Euclidean radius covering the 8 neighbours. */
export const RING1 = 1.5;

/** The stats a 鼓舞 raises: its buff's key and the stat's 最终加算 mod. */
const INSPIRE = Object.freeze({
  atk: Object.freeze({ key: 'inspire', mod: 'atkFinal' }), def: Object.freeze({ key: 'inspire:def', mod: 'defFinal' }), hp: Object.freeze({ key: 'inspire:hp', mod: 'hpFinal' }),
});

/**
 * 鼓舞 (ba.inspire "获得额外附加的基础属性加成（同类属性取最高）"): +`val` ATK, DEF or max HP as a 最终加算 (the client's templates
 * atk_to_atk / def_to_def / hp_to_hp [final_addition]: after the target's percentages, inside its 最终乘算), the strongest source of each
 * stat alone. A unit flagged `mem.noInspire` (the client's immune_to_encourage, a bard's "自身不受鼓舞影响") never receives it. The
 * caller's aura gives it again before `duration` runs out. docs/rules/sim.md 「고무는 최종 가산」
 * @param {Battle} battle @param {Unit | null | undefined} target @param {number} val @param {Unit} src
 * @param {'atk' | 'def' | 'hp'} stat @param {number} duration
 */
export function inspire(battle, target, val, src, stat, duration) {
  if (!(val > 0) || !target || !up(target) || target.mem.noInspire) return;
  const { key, mod } = INSPIRE[stat], cur = /** @type {BuffRec | null} */ (target.findBuff(key));
  if (cur?.data && cur.data.src !== src.id && cur.data.val > val && cur.timeLeft > 1e-6) return;
  battle.addBuff(target, { key, mods: { [mod]: val }, duration, source: src, visible: true, data: { src: src.id, val } });
}
