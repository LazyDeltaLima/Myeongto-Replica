// server/sim/buffs.js — Buff model, mod keys, status catalogue and immunities (DESIGN §5.3).
//
// Buff = { key, source, duration (s, Infinity), timeLeft, stacks, maxStacks, refresh, mods, flags, onTick,
//          interval, onExpire, onRemove, tags[], shield, shieldHits, persist, status, visible, group, groupPrio }
// refresh: 'replace' (default: new instance replaces the old one), 'extend' (keep the longer remaining time,
// take the new mods), 'stack' (stacks+1 up to maxStacks, timer reset), 'independent' (separate instances with
// their own timers, at most maxStacks alive — the oldest is dropped), 'keep' (ignore when already present).
// Additive mod keys scale with stacks (value × stacks); *Mul keys multiply (value ^ stacks).

import { COLD_ASPD, COLD_FREEZE_DURATION, FREEZE_RES_DOWN, RESIST_DEFAULT, RESIST_PALSY_DECAY } from './constants.js';
import { powi } from './detmath.js';
/** @import { Battle } from './Battle.js' */
/** @import { Unit } from './units.js' */
/** @import { StatusTpl, Buff } from './battle/status.js' */
/**
 * What a buff's callbacks get (battle/status.js: the tick pass, expiry and removeBuff): the battle, the unit, the buff
 * and, for onTick, the time since the last call.
 * @typedef {{ battle: Battle, unit: Unit, buff: Buff, dt: number }} BuffTickCtx
 * @typedef {{ battle: Battle, unit: Unit, buff: Buff }} BuffEndCtx
 */

/** 抵抗: "麻痹等状态每5秒流失1层" — tick of the resist buff; of several 抵抗 buffs (each source's own) one alone does it. @param {{ battle: Battle, unit: Unit, buff: Buff }} c */
function resistPalsyDecay({ battle, unit, buff }) {
  if (/** @type {Buff[]} */ (unit.buffs).find((b) => b.onTick === resistPalsyDecay) !== buff) return;
  const p = /** @type {{ stacks: number } | null} */ (unit.findBuff('palsy'));
  if (!p) return;
  if (--p.stacks <= 0) battle.removeBuff(unit, p);
  else { unit.markDirty(); battle.fx('stacks', { x: unit.x, y: unit.y, id: unit.id, buff: 'palsy', n: p.stacks }); }
}

/**
 * Additive mod keys (summed; × stacks). `atkFinal` / `defFinal` = 最终加算 (FINAL_ADDITION): added after the percentages
 * (units.js _recalc). `aspdPct` =
 * an ATTACK_SPEED MULTIPLIER: (base + Σ`aspd`) × (1 + Σ`aspdPct`), as the attribute formula multiplies every other one. `hpRegenPct` = the
 * MULTIPLIER of both 生命回复速度 attributes, the flat and the max-HP one.
 */
export const ADD_KEYS = Object.freeze([
  'atkFlat', 'atkPct', 'atkFinal', 'defFlat', 'defPct', 'defFinal', 'hpFlat', 'hpPct', 'resFlat', 'aspd', 'aspdPct', 'batPct', 'blockCnt',
  'rangeExtend', 'defIgnoreFlat', 'defIgnorePct', 'resIgnoreFlat', 'resIgnorePct', 'dodgePhys', 'dodgeArts',
  'spRecoveryFlat', 'maxTargets', 'taunt', 'hpRegen', 'hpRegenRatio', 'hpRegenPct', 'spCostFlat', 'moveFlat', 'massFlat',
  // 阻挡半径倍率 (PRTS 数值范围 BLOCK_RADIUS_SCALE, default 1): the air-block radius 0.8944 × (1 + Σ) — Battle._searchBlockees
  'blockRadiusScale',
]);
/**
 * Multiplicative mod keys (product; ^ stacks). `atkBaseMul` / `defBaseMul` / `hpBaseMul` / `resBaseMul` scale the base attribute alone
 * (units.js _recalc); those of a `rune` buff are no part of the product (aggregateMods `runes`).
 */
export const MUL_KEYS = Object.freeze([
  'atkBaseMul', 'defBaseMul', 'hpBaseMul', 'resBaseMul',
  'atkMul', 'defMul', 'hpMul', 'resMul', 'moveMul', 'dmgDealtMul', 'dmgTakenMul', 'physTakenMul', 'artsTakenMul',
  'trueTakenMul', 'elemTakenMul', 'elementalTakenMul', 'healingDealtMul', 'healingTakenMul', 'spRecoveryMul', 'redeployMul',
  'atkScaleMul', 'physDealtMul', 'artsDealtMul',
]);
/**
 * Boolean flag keys (OR). `taunt` is also accepted as a numeric mod. `liftoff` = 起飞 of an ally (蒂比's skills): blocks
 * no ground enemy (Battle._blockerFor), 对地规避 against ground enemies (targeting.js evadesGround); it stays a ground
 * unit on its tile (`unit.ground` unchanged). `noHeal` = 禁疗 towards others: no heal from another unit and no heal pick of one, unless the heal ignores 禁疗; `healFree`
 * = 禁疗 that also stops the unit's own heals (damage.js heal: only an HP-regen attribute and a heal that "无视禁疗" pass —
 * 史尔特尔's 余烬, which sets both). `stealthOff` = an enemy 隐匿 source switched off after a block (Battle._stealthSwitch).
 */
export const FLAG_KEYS = Object.freeze([
  'stun', 'freeze', 'sleep', 'silence', 'disarm', 'stealth', 'invulnerable', 'unblockable', 'levitate', 'fear',
  'cold', 'reveal', 'bind', 'noHeal', 'untargetable', 'blockFly', 'noMove', 'noSp', 'burstLock', 'hidden',
  'noBlock', 'tremble', 'hitCount', 'hitCountArts', 'attract', 'float', 'noDisplace', 'isolated', 'camou', 'liftoff',
  // 自缚 (the unit's own immobility: 守墓石像's 转换模式, the 自缚 leaders) beside its `noMove` — 束缚 sets noMove too, and
  // only 自缚 makes a unit "不视为可达目标" for 余 S2's teleport (PRTS 余 S2 备注)
  'selfBound', 'healFree', 'stealthOff',
  // 缚地 (status `groundbind`): an enemy air unit counts as a ground unit meanwhile (Unit.isFlying)
  'groundbind',
  // 噩梦 (status `nightmare`): 无法行动 only (units.js derives `stun`); no 无敌 / 不可阻挡, unlike 沉睡
  'nightmare',
  // the client's SKILL_NOT_ACTIVATABLE (规程's 淤困之茧 on the operator it binds): no skill starts meanwhile (skills.js) — a
  // running one goes on, SP still charges, talents are untouched (unlike 沉默)
  'skillLock',
  // a unit of ours on the enemy camp's side (白铁's 铁钳号·原型机, prefab `_sideType` ENEMY): no enemy selection takes it
  // (targeting.js canTargetAlly / auraSelectable), our enemy selections do (Battle.setAllyTarget)
  'enemyCamp',
  // entity category TRAP_OR_ITEM (a token prefab's `_category` 2): no ally selector of `_targetCategory` 1 DEFAULT takes it,
  // whatever its options — 孤立 (`isolated`) alone gives way to `ignoreAllyTargetFree` (Battle.alliesInGrid)
  'trapCategory',
]);

/**
 * The override group of the client's buff `attr_down[atk]` (its table row and `attr_down[atk][inf]`, one override key): every
 * ATK cut given as that buff — 虚弱 (STATUS.weaken), an enemy's 凋亡 burst (damage.js resolveBurst), 河谷祭祈's
 * (content/relics.js) — is in it, and one is on at a time. An ATK cut under a buff key of its own (山's) multiplies with it.
 */
export const ATK_DOWN = 'attr_down[atk]';
/**
 * The override group of the client's 脆弱 buffs (its table rows `weak[inf]` and `weak[limit]`, override key `weak[bonus]`,
 * priority by `damage_scale`): STATUS.fragile and the kits whose own aura gives `weak[inf]` (初雪, 巫恋, 海霓, 灵知) — one is
 * on at a time, whoever gives them.
 */
export const WEAK = 'weak[bonus]';
/**
 * The client's automatic buff priority (`Buff._CalculatePriority`, `priority` −1): |value| × 1000, rounded.
 * @param {number} value
 */
export const autoPriority = (value) => Math.round(Math.abs(value) * 1000);
/** 迟钝 v (the official slow_down template): move speed ×(1 − v), attack interval ×1 / (1 − v). @param {number} v */
export const slowMods = (v) => ({ moveMul: Math.max(0, 1 - v), batPct: v < 0.99 ? v / (1 - v) : 99 });

/**
 * Status catalogue: key → template. `value` semantics per status are documented inline. Effects follow the official
 * term table (gamedata_const termDescriptionDict, ba.*). `valued: default` marks "同名效果取最高" statuses: a weaker
 * application never overrides a stronger running one (it resumes if it outlasts it) — see Battle.applyStatus.
 * Content applies statuses with `battle.applyStatus(target, key, { duration, source, value })`.
 * @type {Readonly<Record<string, StatusTpl & { resist?: boolean }>>}
 */
export const STATUS = Object.freeze({
  // 晕眩: 无法移动、阻挡、攻击及使用技能 (a stunned operator releases the enemies it blocks)
  stun: { flags: { stun: true, noBlock: true }, immune: 'stun' },
  // 冻结: 无法移动、攻击及使用技能; 敌方被冻结时，法术抗性-15 (the RES cut applies to enemies only)
  freeze: { flags: { freeze: true, stun: true }, mods: { resFlat: -FREEZE_RES_DOWN }, enemyOnlyMods: true, immune: 'frozen' },
  // 寒冷: ASPD −30. A second cold while this one remains applies 冻结 for max(remaining, incoming)
  // (Battle.applyStatus; PRTS 术语释义 寒冷 「持续时间取双方之中最高」).
  cold: { flags: { cold: true }, mods: { aspd: COLD_ASPD } },
  // 沉睡: 无敌且无法行动 (untargetable, takes no damage — except from `hitSleep` attackers — and blocks nothing); PRTS 异常效果
  // SLEEPING = 无法行动+无敌+不可阻挡: an enemy asleep is not blocked either — its blocker lets go and the slot frees, it
  // stays put until it wakes (the `sleep` flag: Battle._searchBlockees / applyStatus, ai.js updateEnemy; DESIGN §24.9)
  sleep: { flags: { sleep: true, noBlock: true }, immune: 'sleep' },
  // 噩梦 (the client's buff table row `nightmare`: abnormal combo NIGHTMARE, combo immunity SLEEPING; PRTS 异常效果: NIGHTMARE =
  // 无法行动 alone): the unit can be hit and blocked by anyone, and no 沉睡 lands meanwhile (Battle.applyStatus)
  nightmare: { flags: { nightmare: true } },
  // value = fraction of speed removed (0.8 ⇒ moveMul 0.2). Default 0.5.
  slow: { mods: (v) => ({ moveMul: 1 - clamp01(v ?? 0.5) }), valued: 0.5 },
  // 停顿 (sluggish): −80 % move speed.
  sluggish: { mods: { moveMul: 0.2 } },
  bind: { flags: { bind: true, noMove: true }, mods: { moveMul: 0 } },
  // value = extra damage taken (0.3 ⇒ ×1.3). Default 0.3.
  fragile: { mods: (v) => ({ dmgTakenMul: 1 + (v ?? 0.3) }), valued: 0.3, group: WEAK },
  artsFragile: { mods: (v) => ({ artsTakenMul: 1 + (v ?? 0.3) }), valued: 0.3 },
  physFragile: { mods: (v) => ({ physTakenMul: 1 + (v ?? 0.3) }), valued: 0.3 },
  // 元素脆弱 (ba.elementfragile "受到的元素伤害提升相应比例（同名效果取最高）"): 元素伤害 (the 'elemental' HP damage) only —
  // never the element gauge (元素损伤 has its own multiplier, `elemTakenMul`; damage.js)
  elemFragile: { mods: (v) => ({ elementalTakenMul: 1 + (v ?? 0.2) }), valued: 0.2 },
  silence: { flags: { silence: true }, immune: 'silence' },
  // 恐惧: 无法被阻挡并四散逃跑 (no attacks, unblockable; leaves its route and runs to random tiles of the fan away from the
  // source — fear.js, stamped by Battle.applyStatus)
  fear: { flags: { fear: true, unblockable: true }, immune: 'feared' },
  // 战栗: 被阻挡后无法进行普通攻击 — resisted by 战栗免疫 (enemy data `disarmedCombatImmune`; the client's
  // CheckAbnormalImmune DISARMED_COMBAT), not by 恐惧免疫 as before 2026-10-15
  tremble: { flags: { tremble: true }, immune: 'disarmedcombat' },
  disarm: { flags: { disarm: true } },
  // 隐匿 (ba.invisible): 不阻挡时不成为敌方攻击的目标 (an ally: only the enemy it blocks attacks it — targeting.js)
  stealth: { flags: { stealth: true } },
  // 迷彩 (ba.camou): "不阻挡时不成为敌方普通攻击的目标（无法躲避溅射类攻击）" — an ally's camouflage keeps the enemies off
  // it like 隐匿 (only the enemy it blocks attacks it: targeting.js canTargetAlly; shown the same way, snapshot.js), but
  // it is not 隐匿 (叙拉古 / 家族徽章 read `stealth` only) and has its own buff keys
  camou: { flags: { camou: true } },
  reveal: { flags: { reveal: true } },
  invulnerable: { flags: { invulnerable: true } },
  // 浮空: 变为空中单位 (Unit.isFlying)，无法移动、攻击及使用技能; 对重量大于3的单位持续时间减半; the state holds 不可阻挡 +
  // 失衡免疫 (noDisplace: "不会被位移影响", PRTS 异常效果)
  levitate: { flags: { levitate: true, stun: true, unblockable: true, noDisplace: true }, immune: 'levitate' },
  // 缚地 (gamedata_const ba.groundbind "目标变为地面单位，无法移动；使部分近地悬浮敌人掉落；对重量大于3的单位持续时间减半"):
  // an air unit (data flyer, 近地悬浮) counts as a ground unit (Unit.isFlying: melee operators hit it, ground blockers
  // block it) and cannot move; half duration on units with massLevel > 3 (Battle.applyStatus, as 浮空); a 浮空 still
  // lands on it (PRTS 异常效果 "若单位数据上为飞行单位且不持有缚地异常…则Buff取消"). (upstream's 自选 予愿安洁莉娜 S2 used it; no kit applies it here)
  groundbind: { flags: { groundbind: true, noMove: true }, mods: { moveMul: 0 } },
  // 麻痹: value = stacks (default 1, max 3); each stack cancels one enemy normal attack; lasts until consumed; honours
  // 麻痹免疫 (enemy_database palsyImmune, e.g. 假想敌：铳 — PRTS 元素: a 神经 burst gives 麻痹 only "若单位不具有麻痹免疫")
  palsy: { palsy: true, immune: 'palsy' },
  // value = taunt level delta (default +1)
  taunt: { mods: (v) => ({ taunt: v ?? 1 }) },
  // value = ATK fraction removed (default 0.3): the client's buff `attr_down[atk]` (ATK_DOWN), of every kit that gives it
  // (docs/rules/sim.md 「공격력 감소 `attr_down[atk]`」)
  weaken: { mods: (v) => ({ atkMul: 1 - clamp01(v ?? 0.3) }), valued: 0.3, group: ATK_DOWN },
  // value = aspd delta (negative slows attacks), default −30
  aspdDown: { mods: (v) => ({ aspd: v ?? -30 }), valued: -30 },
  // value = DEF fraction removed (default 0.3)
  defDown: { mods: (v) => ({ defMul: 1 - clamp01(v ?? 0.3) }), valued: 0.3 },
  // value = RES flat removed (default 20)
  resDown: { mods: (v) => ({ resFlat: -(v ?? 20) }), valued: 20 },
  unblockable: { flags: { unblockable: true } },
  // 诱导 (ba.attract): 无法被阻挡并向目标位置移动 — the engine walks the enemy (own speed, grid path; flyers straight)
  // to `opts.point` (default: the source's tile) and keeps it there until the status ends, then it resumes its route
  attract: { flags: { attract: true, unblockable: true }, attract: true },
  // 抵抗 (ba.buffres): the RESIST_STATUSES applied to the unit last (1 − value) as long, value default 0.5 (减半);
  // 同名效果不叠加 — several sources never compound (strongest value wins, a weaker one resumes if it outlasts it);
  // a resisting unit also loses one 麻痹 stack every RESIST_PALSY_DECAY s (Battle.applyStatus)
  resist: { resist: true, mods: () => null, valued: RESIST_DEFAULT, buff: Object.freeze({ interval: RESIST_PALSY_DECAY, onTick: resistPalsyDecay }) },
  // element burst states (engine-managed; listed for immunity/visibility)
  burnBurst: { flags: { burstLock: true } },
  neuralBurst: { flags: { burstLock: true } },
  apoptosisBurst: { flags: { burstLock: true } },
  erosionBurst: { flags: { burstLock: true } },
});

/**
 * Whether a unit holds a stun of its own (the client's abnormal flag STUNNED): `s.flags.stun` also stands for a freeze, a
 * sleep, a nightmare and a levitation (units.js), and a freeze's or a levitation's buff carries it.
 * @param {Unit} u
 */
export const ownStun = (u) => /** @type {Buff[]} */ (u.buffs).some((b) => b.flags && b.flags.stun && !b.flags.freeze && !b.flags.levitate);

/**
 * The statuses 抵抗 shortens: 晕眩 冻结 寒冷 恐惧 诱导 (maintainer decision 2026-10-11, docs/rules/sim.md 「저항 대상」). The
 * client decides it per buff, not per status (the client's `Buff._InitIsStatusResistable`): `statusResistable` NO / YES,
 * or AUTOMATIC (every buff of the pool's skill prefabs) = resisted when its abnormal flags hold STUNNED, FROZEN, DOZE or
 * ATTRACTED (only the buff's own abnormal flags count, not its abnormal combos). The client's buff table settles the
 * table statuses: 寒冷 (c2e_cold / e2c_cold) and 恐惧 (fear) are YES; 晕眩 (stun) and 冻结 (c2e_freeze[holder] / e2c_freeze)
 * are AUTOMATIC with STUNNED / FROZEN; 沉睡 (sleep: combo SLEEPING, no flag), 停顿 (sluggish), 战栗 (disarmed_combat),
 * 沉默 and 麻痹 are AUTOMATIC without those flags — the same as PRTS 可抵抗状态. 浮空 束缚 缴械 减速 缚地 are AUTOMATIC
 * buffs without those flags (data). Until 2026-10-11 all fourteen were resisted.
 * 麻痹 is stack-based: it decays instead (RESIST_PALSY_DECAY).
 */
export const RESIST_STATUSES = Object.freeze(new Set(['stun', 'freeze', 'cold', 'fear', 'attract']));

/** Statuses that should be reported to clients as `['status', id, key, on]`. */
export const VISIBLE_STATUS = new Set(Object.keys(STATUS));

/** @param {number} v */
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

let buffSeq = 0;

/** Normalise a buff descriptor (does not attach it). @param {Record<string, any>} b — any: the Buff type is inferred from this function; a typed descriptor fails some 45 loose callers in 25 files, its own change */
export function makeBuff(b) {
  const duration = b.duration == null ? Infinity : Number(b.duration);
  return {
    key: String(b.key ?? 'buff'),
    source: b.source ?? null,
    duration: Number.isFinite(duration) || duration === Infinity ? duration : Infinity,
    timeLeft: Number.isFinite(duration) || duration === Infinity ? duration : Infinity,
    stacks: Math.max(1, b.stacks ?? 1),
    maxStacks: Math.max(1, b.maxStacks ?? 1),
    refresh: b.refresh ?? 'replace',
    mods: b.mods ?? null,
    flags: b.flags ?? null,
    onTick: /** @type {((c: BuffTickCtx) => unknown) | null} */ (b.onTick ?? null),
    interval: b.interval ?? 0,
    _acc: 0,
    onExpire: /** @type {((c: BuffEndCtx) => unknown) | null} */ (b.onExpire ?? null),
    onRemove: /** @type {((c: BuffEndCtx) => unknown) | null} */ (b.onRemove ?? null),
    // a shield's break — its last hit or amount spent (damage.js absorbShields): the nodes after the break in the official
    // shield graph's ON_TAKE_DAMAGE, at once; its finish (`onRemove`) waits for the next buff check
    onBreak: /** @type {((c: BuffEndCtx) => unknown) | null} */ (b.onBreak ?? null),
    tags: b.tags ?? [],
    shield: b.shield ?? (b.mods && b.mods.shield) ?? 0,
    shieldHits: b.shieldHits ?? 0,
    // a 屏障 that absorbs one damage type only (damage.js absorbShields): 'phys' | 'arts' | 'true' | 'elemental', or a list
    // of them (机械师's 屏障: ['phys', 'arts']); null = every type (PRTS 术语释义 屏障 "若无特殊说明，屏障可吸收全种类伤害") —
    // 夜莺 S2 法术护盾 "能吸收…法术伤害"
    shieldType: b.shieldType ?? null,
    // the official buff's event priority (constants.js BUFF_PRIO; its template's `onEventPriority`): the unit's buff list
    // keeps the higher ones first, equal ones in the order gained — its ticks, its shields (damage.js absorbShields) and,
    // walked backwards, its buff check (battle/status.js addBuff, _checkFinishedBuffs)
    prio: Number(b.prio ?? 0) || 0,
    // an amount layer that is the client's BlockDamage `_useDynamicVar`: its whole-hit blocks and its break are sent as
    // fx 'parry' (damage.js absorbShields); no rule
    blockFx: !!b.blockFx,
    persist: !!b.persist,
    status: b.status ?? null,
    visible: b.visible ?? false,
    // which of the applier's official buffs this is, when only one of them has an effect (qiubai S1's 束缚 's1'): sent
    // with the status for the client's effect (battle/status.js statusOnEvent, render/fxstatus.js SOURCE_FX); no rule
    fxTag: b.fxTag ?? null,
    // the client's override group across our own buff keys (`Buff.OverrideGroup`, DEFAULT): of a unit's buffs with the same
    // `group` only the highest `groupPrio`'s mods count (aggregateMods); null = a buff of its own
    group: b.group ?? null,
    groupPrio: Number(b.groupPrio ?? 0) || 0,
    // its `*BaseMul` mods (it has no others) are the mode's char_attribute_mul: rounded one by one (units.js _recalc)
    rune: !!b.rune,
    k: b.k ?? null,   // the sounds it starts with (damage.js SoundKeys): the 'status' event's 7th field
    data: b.data ?? {},
    seq: ++buffSeq,
  };
}

/**
 * Is `b` the buff of its override group that counts on its wearer: the highest `groupPrio`, the first of equals (as aggregateMods
 * picks it)? What a grouped buff does besides its mods — a tick, a damage hook — asks this first.
 * @param {ReadonlyArray<Record<string, any>>} buffs any: as aggregateMods @param {Record<string, any>} b
 */
export function leadsGroup(buffs, b) {
  if (!b.group) return true;
  let top = null;
  for (const x of buffs) if (x.group === b.group && !(top && top.groupPrio >= x.groupPrio)) top = x;
  return top === b;
}

/**
 * Compute aggregated modifiers of a buff list. Returns `{ add: {k: sum}, mul: {k: product}, flags: {k: bool}, shield,
 * permRangeExtend, runes }` — permRangeExtend = the rangeExtend of persistent never-expiring buffs (talents, modules: part of
 * the initial range, Battle._refreshRange); runes = the mods of the `rune` buffs in their order, left out of `mul` (null: none). Of the buffs of one override group (`group`) only the highest `groupPrio`'s mods
 * count, the first of equals; their flags and shields stay.
 * @param {ReadonlyArray<Record<string, any>>} buffs any: the buff records as makeBuff infers them (see there)
 */
export function aggregateMods(buffs) {
  const add = Object.create(null);
  const mul = Object.create(null);
  const flags = Object.create(null);
  let shield = 0;
  let permRangeExtend = 0;
  /** @type {Array<Record<string, number>> | null} */
  let runes = null;
  // dodge sources are independent rolls: total = 1 − Π(1 − p)^stacks (one single source keeps its exact value)
  /** @type {Record<string, { n: number, p: number, miss: number } | null>} */
  const dodge = { dodgePhys: null, dodgeArts: null };
  /** @type {Record<string, typeof buffs[number]> | null} */
  let tops = null;
  for (let i = 0; i < buffs.length; i++) {
    const b = buffs[i], g = b.group;
    if (g && !(tops?.[g] && tops[g].groupPrio >= b.groupPrio)) (tops ??= Object.create(null))[g] = b;
  }
  for (let i = 0; i < buffs.length; i++) {
    const b = buffs[i];
    const st = b.stacks;
    const m = b.mods;
    if (m && b.rune) (runes ??= []).push(m);
    else if (m && (!b.group || tops?.[b.group] === b)) {
      for (const k in m) {
        const v = m[k];
        if (typeof v !== 'number' || !Number.isFinite(v)) continue;
        if (k === 'shield') continue;
        if (k.endsWith('Mul')) mul[k] = (mul[k] ?? 1) * (st === 1 ? v : powi(v, st));
        else if ((k === 'dodgePhys' || k === 'dodgeArts') && v > 0) {
          const p = Math.min(1, v);
          const d = dodge[k];
          if (!d) dodge[k] = { n: st, p, miss: powi(1 - p, st) };
          else { d.n += st; d.miss *= powi(1 - p, st); }
        } else {
          add[k] = (add[k] ?? 0) + v * st;
          if (k === 'rangeExtend' && b.persist && b.duration === Infinity) permRangeExtend += v * st;
        }
      }
    }
    if (b.flags) for (const k in b.flags) if (b.flags[k]) flags[k] = true;
    if (b.shield > 0) shield += b.shield;
  }
  for (const k of ['dodgePhys', 'dodgeArts']) {
    const d = dodge[k];
    if (d) add[k] = (add[k] ?? 0) + (d.n === 1 ? d.p : 1 - d.miss);
  }
  return { add, mul, flags, shield, permRangeExtend, runes };
}
