// server/sim/damage.js — damage & heal pipeline, shields, dodge, element gauges (DESIGN §5.5).
//
// dealDamage order: (element → gauge path) | invulnerable? / 对地规避 (a ground enemy's damage to an airborne 起飞 ally —
//   targeting.js evadesGround; not `ignoreSelect` damage: no selection, e.g. a debuff's tick) / entity category
//   TRAP_OR_ITEM (no damage but its own side's — targeting.js outOfCategory) (无敌 / 沉睡: only the `calc` 'hit' handlers,
//   then voided — unhurtable) → 'hit' hook (mutable DamageInfo, may set cancel)
//   → dodge (phys/arts, canDodge) → mitigation (phys: DEF, arts: RES, true: none)
//   → × source dmgDealtMul (× phys/artsDealtMul) × target dmgTakenMul (not for 元素伤害) × type-taken mul × dmg.mul
//   → 'takeDamage' hook (the calculated value — after DEF / RES and the multipliers — that handlers may scale or read:
//   the client's ON_TAKE_DAMAGE nodes on the damage modifier, DamageScale / ApplyElementDamageBasedOnDamageValue)
//   A 'hit' handler scales `dmg.amount` (the attack value, before DEF / RES) for an attack multiplier and `dmg.mul` (after
//   them) for a damage multiplier: makeDamageInfo.
//   → shields (hit-negating barriers first, then HP shields; a typed one — buff `shieldType` — only its damage type)
//   → 'hpDamage' hook (what passed the shields; handlers may only lower `amount`: the 伤判效果 that act after a
//   barrier — 煌's 紧急除颤 HP floor, 左乐's 庇护 re-applied after his 行险 barrier; 愧悔魂灵圣杯's share, the last of a
//   hurt enemy's ON_TAKE_DAMAGE graphs; `mul`: a DamageScale of the source's ON_BEFORE_TARGET_APPLY_MODIFIER, which comes
//   after all of them — 维娜·维多利亚's second module) → 'beforeApply' hook (that event itself: the hit is not cancelled and
//   about to be applied — not after a dodge, a cancel or a shield that took all of it; beforeApply) → 限伤 (leaders in boss / hidden battles: a hit of ceil(final) ≥ BOSS_HIT_LIMIT
//   is cancelled — 休闲: lands as BOSS_HIT_LIMIT — see leaderHitLimit; the client's game-mode OnEntityApplyModifier,
//   which Entity.ApplyModifier calls after the target's ON_TAKE_DAMAGE graphs) → HP loss (boss pool routing)
//   → 'damaged' hook → SP-on-hurt / TAKE_DAMAGE trigger → fatal/kill.
// Damage-dealt stats (the source's `stats.dmg`, the player's `damageDealt`) count only HP removed from the other side:
// self and friendly damage (a 源石溶剂 drain, an operator's own 流失) is the target's `taken` and keeps the kill credit.
// What a leader's part took and passed on (Battle.loseHp `counted`) is one damage: the leader's loss adds only what exceeds it.
// Phys: max(A − max(0, D×(1−defIgnorePct) − defIgnoreFlat), 5 %·A); Arts: max(A×(1 − R′/100), 5 %·A) with
// R′ = max(0, R×(1−resIgnorePct) − resIgnoreFlat); True: A; Elemental (元素伤害): max(A×(1 − 元素抗性/100), 5 %·A)
// (PRTS 游戏数据基础 DMG_e; 元素抗性 = the target's data `epDamageResistance`: 0 on every enemy in data/enemies.json).
// Element damage ('element' type + element, 元素损伤) fills a gauge instead of HP (1000; enemy leaders 2000):
//   gain = amount × dmg.mul × target elemTakenMul (元素损伤倍率: "受到的元素损伤提高/降低…") × max(5 %, 1 − 损伤抵抗/100)
// with 损伤抵抗 = the target's data `epResistance` (EP_RESISTANCE, a percentage: PRTS 元素 "受到的元素损伤 = 损伤值 ×
// (1 − 损伤抵抗 × 0.01)，后续可应用元素损伤倍率"; the 5 % floor of DMG_e — PRTS 游戏数据基础 "目标受到元素损伤时也可以使用
// 该公式计算，只需要将 D 值改为目标的损伤抵抗即可"; in data/enemies.json only 转译基底·α has 10, every other enemy — 海嗣
// included — 0; newer event enemies of the full enemy_database go up to 15, operators are all 0). No
// source-side multiplier touches it (a kit scales its own amount), no gauge ever decays (EP_RECOVERY_PER_SEC 0), and
// 元素脆弱 (`elementalTakenMul`, "受到的元素伤害提升") never scales it — only 元素伤害.
// A full gauge bursts with the official term-table effects (constants.js ELEMENT), which differ by the side hit:
//   operators (enemy damage):  burn 1200 arts + RES −20 10 s · neural stun 10 s, then 1000 true · apoptosis 15 s: 阻回
//     (noSp) + 静默 (no skill activation), −1 SP/s, 100 arts/s · erosion permanent DEF −100, then 800 phys (10 s).
//   enemies (operator damage, "·我方"): burn 7000 元素伤害 + RES −20 (10 s) · neural 3 麻痹, then 6000 元素伤害 (10 s) ·
//     apoptosis 15 s: 50 % weaken recovering over the burst + 800 元素伤害/s · erosion 5000 元素伤害 + permanent DEF −120 (8 s)
//     · rampage (狂躁, CN) 15 s: ASPD +20 and 160 + 130·n 元素伤害 in its n-th second.
//   operators' 狂躁 (CN ep_break_anger_char): 15 s of ASPD +50 and 无来源 true damage every second, 100 at first and +50
//     for each attack / skill ability the unit casts meanwhile, up to 600 (rampageAlly).
// Burst damage is 无来源 (PRTS 元素 "元素爆发通常造成无来源的伤害"; PRTS 伤害分类: 无来源 = "无法被追溯伤害来源", yet "无来源
// 伤害的击杀也能追溯击杀来源"): DamageInfo `sourceless` — the damage-dealt multipliers and penetration of the unit that
// filled the gauge do not apply (the target's own RES cuts do, "可享受法抗减少效果"), and the `hit` / `damaged` / `fatal`
// hooks get `source: null`, so no content keyed on the attacker (ATK ×1.5 vs 海怪, 精准狙击镜, bond / module 伤害提升,
// reflect, "受到来自…的伤害") touches it; the hook ctx's `credit` and the kill / stats keep the filler ("元素爆发本身来源于
// 造成“爆条”的元素损伤的来源"). The bursts on operators (burn's arts, erosion's phys, apoptosis's arts per second) can be
// dodged like any phys / arts instance: the official ep_break_fire_char / ep_break_water_char / ep_break_anger_char
// NoSourceDamage cancels nothing on dodge (`_ignoreCancelReasonMask` NONE); the enemies' 元素伤害 has no dodge anyway.
// 爆发冷却 (PRTS 元素, "阻回" after a burst): for the burst's duration (the `<el>Burst` buff) NO element of the unit can
// fill or be recovered (reduceElement) — the bursting gauge shows full — and when it ends EVERY gauge of the unit
// resets to 0. The official client keeps one such state per unit, whatever the element (Entity.EPController: one
// `recoveryType` and `isInBreakRecovery`; OnElementBreak refuses while it is set, and setting it adds the EP_FREE_ALL
// flag that refuses every element modifier). A burst that is still resolving counts as locked
// (`unit.burstPending[el]`) during its `elementBurst` hook (the client's ON_EP_BREAK_START handlers run with the state
// set), so a hook that spreads an element back (淤困 parasite hosts next to each other) cannot re-burst the unit
// recursively. Its effects (the `<el>Burst` buff and its first hits) are the one window where the unit is open: the
// client attaches the burst's buffs (`_CreateBrokenBuff`, whose ON_BUFF_START deals burn's arts / erosion's phys hit)
// before it sets the state, so element damage those hits cause on the unit itself (镜匠 S2 converting the hit taken
// into 狂躁损伤) fills its other gauges and can burst a second element inside the first (PRTS 镜匠 S2 备注 "可能会因此出现
// 多种元素损伤同时爆发的情况"); the burst that sets the state is then the inner one, so the unit's burst element
// (burstElementOf, the client's `recoveryType`) is the last one to burst, and the state ends (`elementBurstEnd` once,
// with that element) with the first of the two cooldowns to run out. Each burst's own effects keep their own
// durations. The same element cannot burst again while it resolves (the client would recurse). After the inner burst
// the outer one's remaining effects are locked again.
// The gap after such a pair (the first cooldown over, the other still running): each cooldown is a recovery tween of
// its own (BattleTweenMgr, ticked at the very start of the battle tick, in creation order, linear) that rewrites every
// gauge of the unit, and the first one to finish turns the state off (ON_EP_BREAK_FINISH) whatever tweens still run.
// So the unit is open again — not in a burst (burstElementOf null, flag `burstLock` off) — while the other tween keeps
// rewriting every gauge each tick to gaugeMax × its time left ÷ its duration (`gapWriter`, a scheduled callback at the
// tick's start): element damage of one tick past what is left bursts the unit anew, anything less is wiped at the next
// tick. A tween that finishes ends whatever state is on, a newer one too (its lock then opens like the first).
// The unit's shown gauge (the fullest, "当前损伤元素") and its cooldown travel in b.snap `elem` (elementView).
// 元素伤害 (HP damage of an element) is the DamageInfo type 'elemental' (+ optional `element` for display): no DEF/RES
// (元素抗性 instead), no dodge, × source dmgDealtMul × target elementalTakenMul (元素脆弱) only — the target's
// dmgTakenMul (脆弱 and the other "受到的伤害±" effects) does not scale it: ba.fragile is "受到的物理、法术、真实伤害提升"
// (gamedata_const termDescriptionDict), 元素伤害 has its own ba.elementfragile [ASSUMED for the damage_resistance-type
// cuts, which share the multiplier]. An element fill on a target with no HP left (hasHp: a lethal hit's `damaged` hook
// runs before battle.kill, while the target is still `alive` at 0 HP) is refused, so nothing bursts on a corpse.
// Element healing (reduceElement) lowers every element type by the amount, each on its own (PRTS 菲莱 备注: "清除元素损伤"
// = "一次等同于自身最大元素值的全类型元素损伤治疗"). Sleeping units (沉睡: 无敌) take no damage unless the attacker's profile
// has `hitSleep` or the damage carries `ignoreSleep`.

import { ATK_DOWN, autoPriority } from './buffs.js';
import { MIN_DAMAGE_RATIO, ELEMENT, ELEMENT_ORDER, PALSY_MAX, TICK } from './constants.js';
import { bossHitLimitOf } from '../../shared/constants.js';
import { evadesGround, outOfCategory } from './targeting.js';
import { damageNumberFlag, blockedEvent } from './local-hud.js'; // local patch

/** @import { Unit } from './units.js' */
/** @import { Battle } from './Battle.js' */
/** @import { Buff } from './battle/status.js' */

/**
 * A DamageInfo descriptor as content passes it (makeDamageInfo reads it field by field, a kit adds fields of its own).
 * `cancelLater`, set with `cancel`: what cancelled the hit is a buff its target gained after its birth, so the battle's global
 * buffs on the target ran ON_TAKE_DAMAGE before it (content/bonds/shared.js notCancelledYet; an evasion's: buff `data.later`).
 * `cancelFirst`, set here: a shield that comes before those buffs took all of it (absorbShields `info.first`).
 * `originalSource`: a 无来源 damage whose client node keeps its credited unit as the modifier's original source
 * (NoSourceDamage `_setOriginalSource`); the 伊比利亚 bond asks for it.
 * @typedef {Record<string, any>} DamageIn — any: a kit adds fields of its own, read field by field across the kits
 */
/**
 * A DamageInfo after makeDamageInfo, with the fields the pipeline or a kit sets on it later (`lpNum`, `lpExpected`,
 * `silent`, `origin` …).
 * @typedef {ReturnType<typeof makeDamageInfo> & Record<string, any>} DamageInfo — any: a kit's own fields, as DamageIn
 */

/**
 * The burst lock's extra buff fields (resolveBurst `lock`): mods, flags, the ticking ones and the end callbacks.
 * @typedef {{ mods?: Record<string, number>, flags?: Record<string, boolean>, interval?: number, data?: unknown,
 *   group?: string, groupPrio?: number, onTick?: (x: { buff: Buff }) => void, onExpire?: () => void, onRemove?: () => void }} BurstLockExtra
 * heal's options (see heal).
 * @typedef {{ regen?: boolean, ignoreHealFree?: boolean, noEvent?: boolean, self?: boolean, overheal?: boolean,
 *   overhealDuration?: number, silent?: boolean, cont?: boolean, moment?: unknown, attackId?: number, [key: string]: unknown }} HealOpts
 */

const clamp01 = (/** @type {number} */ v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Alive AND still has HP (a boss: its pool's HP). A `damaged` hook sees a lethal hit before `battle.kill`, while the
 * target is still `alive` at 0 HP — element riders attached to that damage (and applyElement itself) skip such a
 * target, or a burst resolves on the corpse (a second fatal, 烛煌 熔点引爆's heal, 妮芙's stack …).
 * @param {Unit | null | undefined} u
 */
export function hasHp(u) {
  return !!u && u.alive && (u.bossPool ? u.bossPool.hp > 0 : u.hp > 0);
}

/**
 * The 6th field of the 'dmg' event: the id of the unit that dealt the damage — a normal attack, a kit's skill damage
 * (`battle.dealDamage(u, …)` in content), a DoT tick credited to its applier, a summon's own id — so the client can bind
 * the attacker's official hit effect / sound to damage that has no 'atk' event (docs/SIM.md, docs/rules/sim.md
 * 「공식 바인딩용 이벤트 필드」). null for 无来源 damage (element bursts, `periodicDamage`: no attacker in the client's
 * DamageInfo either) and for damage without a source unit — except 无来源 damage marked `showSource`, whose credited
 * unit plays its own effect for it (锡人's alchemy unit ticks: the client's tinman_s_2[audio] custom trigger).
 * @param {Unit | null} source @param {DamageIn} dmg
 */
function attackerId(source, dmg) {
  return source && (!dmg.sourceless || dmg.showSource) && source.id != null ? source.id : null;
}

/**
 * The 7th field of the 'dmg' event (2026-10-11, user report: 아스카론's 死亡拘审 ticks sounded as her attack): 1 = a damage-over-time
 * tick (tags 'dot': 持续伤害, the client's attackType BUFF — a buff's ON_BUFF_TRIGGER damage node such as `ascln_t_1[debuff]`
 * DamageViaAttr, which plays no sound and is no ability's HIT), else 0. The client plays no impact sound for it
 * (public/js/audio.js, docs/rules/audio.md 「지속 피해 틱」).
 * 2026-10-29: 2 = an unreleased drone's additional damage on its 驭械术师's attack (ai.js resolveHit, tags 'funnel'): the client's
 * Funnel ability with its own projectile, whose HIT bank sounds instead of the attack's (docs/rules/audio.md 「스킬·재능 투사체 소리」)
 * — and (2026-12-10) a drone's hit of a drone-only volley (荒芜拉普兰德 S2).
 * 2026-11-04: 3 = an HP loss (Battle.loseHp, tag 'hpLoss'): no ability's hit, whoever its source is — it sounds no impact.
 */
const dotFlag = (/** @type {DamageIn | null} */ dmg) => (!Array.isArray(dmg?.tags) ? 0 : dmg.tags.includes('dot') ? 1 : dmg.tags.includes('funnel') ? 2 : dmg.tags.includes('hpLoss') ? 3 : 0);

/**
 * The 9th field of the 'dmg' event and the 5th of the 'heal' event (2026-10-24): the official effect moments this hit / heal
 * is, `[[key, ownerId, life?], …]` — a kit's `moment` key on the DamageInfo / heal options (owned by the source: the moment of
 * 引星棘刺 S2's ticks, 休谟斯's trait heal …) and the ones `battle.hitFx` adds afterwards for the target's side of it (an
 * ON_TAKE_DAMAGE graph: 泡泡 T1's 尖刺盾 on its attacker). Absent without one. A field only: events are counted, never
 * hashed, so no golden digest moves (render/fx/kitofficial.js `hit` draws them; docs/SIM.md).
 */
const fxField = (/** @type {unknown} */ key, /** @type {Unit | null} */ owner) => (typeof key === 'string' && key ? [[key, owner ? owner.id ?? null : null]] : null);

/**
 * The sounds a kit names on an attack or a hit (docs/rules/audio.md 「키트가 사건에 싣는 소리 키」): one `sfx.kit` key, or a list of
 * them in the order they sound, an entry `[key, s]` sounding `s` game seconds later — the value of an fx event's `extra.k`.
 * Display only, as the moments above.
 * @typedef {string | ReadonlyArray<string | readonly [string, number]>} SoundKeys
 */
/**
 * The sounds of a profile field (`swingK` / `strikeK` / `hitK` / `deployK`, professions.js): its value, or what its function says for
 * the unit at that moment (a running skill's, its 过载).
 * @template P
 * @param {SoundKeys | ((battle: Battle, unit: Unit, prof: P) => SoundKeys | null) | null | undefined} k
 * @param {Battle} b @param {Unit} u @param {P} prof @returns {SoundKeys | null}
 */
export const soundsOf = (k, b, u, prof) => (typeof k === 'function' ? k(b, u, prof) : k) ?? null;
/** The `k` of a hit that has no sound at all. @type {SoundKeys} */
const SILENT_HIT = Object.freeze(/** @type {string[]} */ ([]));
/**
 * A bond's or an item's own damage (tags `bond:…` / 'item', items/shared.js procTags): a buff's damage in the client, so neither its
 * source's attack nor the skill that source runs has a HIT for it.
 */
const isProc = (/** @type {DamageIn | null} */ dmg) => Array.isArray(dmg?.tags) && dmg.tags.some((t) => t === 'item' || String(t).startsWith('bond:'));
/** The `k` of a skill's hit landing after that skill has ended (its shot still flying, its strike at the end clip): still that skill's HIT. */
const SKILL_HIT = 'skill';
/**
 * What a hit that names no sound of its own says: nothing for a proc's, nor for a damage node's of a buff graph (`noCalc`: DamageViaAttr
 * and the like — no ability or projectile makes it, so no HIT); the skill's HIT for an operator's skill damage (`isSkill`, no
 * 持续伤害) while that skill is not running — the client sounds a projectile's HIT as it hits, whatever its source does by then
 * (docs/rules/audio.md 「키트가 사건에 싣는 소리 키」). While it runs the client view knows by itself.
 * @param {DamageIn | null} dmg @param {Unit} source @returns {SoundKeys | null}
 */
const unnamedSound = (dmg, source) => (isProc(dmg) || dmg?.noCalc ? SILENT_HIT : dmg?.isSkill && source.side === 'ally' && source.skill && !source.skill.active && !dotFlag(dmg) ? SKILL_HIT : null);
/**
 * Push the last fields of a 'dmg' / 'voidHit' event, up to the last one there is: the 9th its effect moments, the 10th the sounds
 * the hit names, the 11th the number of the attack it is of (`attackId`, else `hitOf`: its 'atk' events' 12th field).
 * @param {unknown[]} ev @param {unknown} fx @param {SoundKeys | null} k @param {number | undefined} attackId
 */
function pushTail(ev, fx, k, attackId) {
  if (fx || k != null || attackId) ev.push(fx);
  if (k != null || attackId) ev.push(k);
  if (attackId) ev.push(attackId);
}
/**
 * pushTail of the 'dmg' event of `dmg`: its moment (fxField) and the sounds its DamageInfo names (`k`).
 * @param {unknown[]} ev @param {DamageIn | null} dmg @param {Unit | null} source
 */
const pushMoment = (ev, dmg, source) => pushTail(ev, fxField(dmg?.moment, source), dmg?.k ?? (source ? unnamedSound(dmg, source) : null), dmg?.attackId || dmg?.hitOf);

/**
 * Add the effect moment `key` (owned by `owner`, `life` s when the sim knows it) to the 'dmg' event `target` took this tick
 * — for a target-side handler (`damaged`, `voidHit`, an attack's `onEachHit`) that runs after the event was sent. Nothing
 * without one. `onVoid`: the effect does not wait for the damage, so it goes on the 'voidHit' event of a cancelled hit too —
 * a buff's own effect put on by the hit (its `overrideEffectKey`: 棘刺 T1's poison, 望 S3's 跟子 burst), a CreateEffect of a
 * graph that runs before the cancel (the source's ON_CALCULATE_DAMAGE / ON_OUTPUT_DAMAGE, the target's ON_TAKE_DAMAGE: 泡泡
 * T1) or before its own damage node; not one after a damage node, which a cancelled damage stops (makeDamageInfo
 * `momentOnVoid`; docs/rules/fx.md 「공식 전투 이펙트」 취소된 피해의 타격).
 * @param {Battle} battle @param {Unit | null} target @param {unknown} key @param {Unit | null} owner @param {number} [life]
 * @param {boolean} [onVoid]
 */
export function hitFx(battle, target, key, owner, life, onVoid = false) {
  const ev = target ? target._dmgEv : null;
  if (!ev || ev[1] !== /** @type {Unit} */ (target).id || typeof key !== 'string' || !key) return;
  if (ev[0] === 'voidHit' ? !onVoid || /** @type {Unit} */ (target)._voidAt !== battle.time : /** @type {Unit} */ (target).lastHitAt !== battle.time) return;
  const one = [key, owner ? owner.id ?? null : null];
  if (Number.isFinite(life) && /** @type {number} */ (life) > 0) one.push(/** @type {number} */ (life));
  ev[8] = [...(Array.isArray(ev[8]) ? ev[8] : []), one];
}

/**
 * Normalise a DamageInfo descriptor.
 * @param {DamageIn} [d]
 */
export function makeDamageInfo(d = {}) {
  const type = d.type ?? 'phys';
  return {
    _norm: true,
    // `amount` is the attack value (the client's AttackInfo.GetFinalAtk = ATK × atkScale + atkAddition, the damage's `originAtk`)
    // and `mul` the multiplier of the damage it comes to. Which of the two a 'hit' handler scales goes by the event of its buff
    // graph (rules/sim.md 「공격 배율과 피해 배율」): ON_CALCULATE_DAMAGE / ON_BEING_CALCULATE_DAMAGE nodes (AtkScaleUp: ×,
    // AtkAdditionUpBeforeCalcDamage: +) change `amount`, before DEF / RES, and skip `noCalc` damage; every later node (DamageScale,
    // ModifierScaleUp, DamageScaleBaseOnDistance, a BlockDamage's cut, in ON_OUTPUT_DAMAGE / ON_TAKE_DAMAGE / ON_APPLYING_MODIFIER)
    // changes `mul`. What hands the attack value on (AssignModifierOriginAtkToBB) reads `amount`.
    amount: Number.isFinite(+d.amount) ? +d.amount : 0,
    type,
    element: d.element ?? null,
    atkScale: d.atkScale ?? 1,
    defIgnoreFlat: d.defIgnoreFlat ?? 0,
    defIgnorePct: d.defIgnorePct ?? 0,
    resIgnoreFlat: d.resIgnoreFlat ?? 0,
    resIgnorePct: d.resIgnorePct ?? 0,
    mul: d.mul ?? 1,
    canDodge: d.canDodge ?? (type === 'phys' || type === 'arts'),
    isSkill: !!d.isSkill,
    isSplash: !!d.isSplash,
    isAttack: !!d.isAttack,
    // a unit's normal attack made it (byAttackOf); null = dealDamage reads it from the rest, a kit gives it where that is wrong
    byAttack: typeof d.byAttack === 'boolean' ? d.byAttack : /** @type {boolean | null} */ (null),
    isProjectile: !!d.isProjectile,
    tags: d.tags ?? [],
    cancel: false,
    // the attack or cast this damage belongs to missed (its enemy's 命中率, castMisses): dealDamage reads it from Battle._castMiss
    missed: !!d.missed,
    activeStatus: d.activeStatus ?? null,   // an enemy attack's `_activeBuffs` status (ai.js enemyHit, content/enemies.js onHitOut)
    noSp: !!d.noSp,
    ignoreSleep: !!d.ignoreSleep,
    // no selection 无法选择 effects stop (an ability that "无视无法选择" such as PRTS 【污染秽蚀】, a direct pick, a flying
    // unit's blast credited to a ground leader, the tick of a debuff already on the unit): reaches an airborne 起飞 ally
    // whatever the source's 行动方式
    ignoreSelect: !!d.ignoreSelect,
    sourceless: !!d.sourceless,
    // damage with a source that the client calculates without its source's ON_CALCULATE_DAMAGE: the nodes FixedValueDamage
    // (unless `_triggerOnCalculateDamage`), DamageViaAttr and DamageViaMaxHpRatio, and an AOEDamage of a blackboard value
    // (`BattleUtil.CalculateDamageByAtkWithSourceNoOnCalDmg`). The source's `hit` handlers that stand for that event (an
    // AtkScaleUp, a Dice in front of one) skip it; ON_OUTPUT_DAMAGE ones do not. AdvancedApplyDamage and an AOEDamage of the
    // source's ATK calculate with the event (`CalculateDamageBySource`), whatever their attack type (rules/sim.md
    // 「주는 쪽의 계산 사건이 돌지 않는 피해」)
    noCalc: !!d.noCalc,
    // what the client expects of it (Modifier.originValue, against which a red number is judged — expectedOf), where that is not
    // the rule of its other fields: 'own' = the damage calculated from a value handed to it, with its source's event (the nodes
    // FixedValueDamage `_triggerOnCalculateDamage`, AdvancedApplyDamage `_forceUseProjectileCachedAtk` or `_baseOnHostAtk`);
    // { cached } = the ATK its projectile was fired with (`_useCachedAtkOnly`); { atk } = the ATK of the unit that deals it in
    // the client, where our source's is another (a summon that hits with its owner's ATK)
    expect: d.expect ?? null,
    originalSource: !!d.originalSource,
    showSource: !!d.showSource, // 无来源 damage that still names its credited unit in the 'dmg' event (attackerId)
    attackId: d.attackId ?? 0,
    // display only: the attack whose shot this damage is, where it is no instance of that attack for the rules above (a 轰击术师's
    // aftershock, professions.js): the event names it as an `attackId`
    hitOf: d.hitOf ?? 0,
    // the strike of its attack (0, 1 …: an attack of several hits — profile `hits` / `hitsFn`, ai.js resolveHit), else null:
    // the 'dmg' event's 8th field — the renderer plays that strike's official hit / shot by it (render/fxgame.js strikeGroups)
    strike: Number.isInteger(d.strike) ? d.strike : null,
    // the client ability its attack is when not the normal one (a talent's own attack, 'T.1' — ai.js performAttack `signal`)
    signal: typeof d.signal === 'string' && d.signal ? d.signal : null,
    // 咒愈师 skills whose damage triggers their trait for ONE named ally ("并仅对该角色/干员触发…特性"): the instance
    // carries that ally, and the trait hook (professions.js installIncantation) heals it instead of the lowest-HP ally
    // in range. null = the ordinary target of the trait.
    traitAlly: d.traitAlly ?? null,
    // a kit's official effect moment for this hit: the 'dmg' event's 9th field (fxField)
    moment: typeof d.moment === 'string' && d.moment ? d.moment : null,
    // its moment plays on a cancelled hit too (the 'voidHit' event's 9th field): the effect does not wait for the damage — an
    // ability's `_hitEffects`, a projectile's `_effectsWhenHit` / `_effectsWhenReached`, an AOEDamage node's effect, a buff
    // the hit puts on before its damage, a CreateEffect before the damage node or in ON_CALCULATE_DAMAGE. Absent: a CreateEffect
    // after the damage node of its buff graph, which a cancelled damage stops (the list ends at a failed node)
    momentOnVoid: !!d.momentOnVoid,
    k: d.k ?? null,   // the sounds this hit itself makes: the 'dmg' event's 10th field (SoundKeys)
    // what it sounds instead when its damage is cancelled (the 'voidHit' event's): a PlayAudio after the damage node of its buff
    // graph does not run then (null: nothing of its own, `[]`: no sound at all). Absent: the same as `k` — an ability's or a
    // projectile's HIT, a buff the hit puts on, a PlayAudio before the damage node or right behind an AlwaysNext that follows it
    // (an AlwaysNext further on is never reached: the node before it is already skipped)
    voidK: /** @type {SoundKeys | null | undefined} */ (d.voidK),
  };
}

/**
 * DamageInfo of the official `periodic_damage` template — 源石溶剂 (PRTS 盟约记录: "受到60真实伤害", 修正 "并非流失", 备注
 * "造成无来源真实持续环境伤害"), 狂暴宿主组长 ("自身每秒受到500无来源真实伤害"): 无来源 true 持续 damage (PRTS 伤害分类: attack
 * type BUFF, "自残类型"). A damage instance, not a 流失 (Battle.loseHp skips every damage event — PRTS 作战机制 "生命流失不会
 * 触发反伤、受击回复"): shields, damage-taken multipliers and target-side `hit` effects apply, and it is a "受到伤害" for
 * 受击回复 SP and the 重装 TAKE_DAMAGE trigger. Tagged 'dot' (a fixed-value DoT: ATK multipliers skip it; 锡人's 持续伤害
 * boost takes it) and 'periodic'. The caller passes the credit (the carrier / null) as the dealDamage source.
 * @param {number} amount
 */
export function periodicDamage(amount) {
  return makeDamageInfo({ amount, type: 'true', canDodge: false, sourceless: true, tags: ['dot', 'periodic'] });
}

/**
 * Is this the DamageInfo of a 流失 (Battle.loseHp, tag 'hpLoss')? Its `damaged` hook still runs (stats, leader parts,
 * HP thresholds), but a 流失 is not "受到伤害": "受到伤害时" content (heals, counters, 未受伤害 timers, 反伤 chances)
 * skips it — PRTS 作战机制 "生命流失…跳过所有结算与伤判效果…不会触发反伤、受击回复等受到攻击触发的时点".
 * @param {DamageIn | null | undefined} dmg
 */
export function isHpLoss(dmg) {
  return !!dmg && Array.isArray(dmg.tags) && dmg.tags.includes('hpLoss');
}

/**
 * Is this DamageInfo 普通伤害 — the attack type NORMAL? The client's mask is NORMAL 1 · SPLASH 2 · BUFF 4 (持续伤害) ·
 * ADDITION 8, and graphs that want 普通伤害 filter ON_OUTPUT_DAMAGE with FilterDamageModifer `_attackTypeFilter` NORMAL
 * (the bit test (type & NORMAL) == NORMAL; act2autochess_bond_eff_siracusa[ex][buff], kazimierz[ex], acarm122 [end] /
 * [ex]). PRTS 盟约记录 叙拉古: "※仅在造成普通伤害时尝试造成来源为干员自身的
 * 真实附加伤害和恐惧", "每次造成普通伤害时尝试触发" — 普通伤害 is the attack type NORMAL (PRTS 伤害分类: the default type,
 * group damage included unless it is 溅射), not "a normal attack" (community report 「叙拉古盟约真伤概率数值没有正确递增
 * 成长」, GitHub #79: it rolled on normal attacks only). So skill hits roll — 德克萨斯 剑雨, 缄默德克萨斯's bursts and
 * sword rain, 阿罗玛 S1 / S2, 忍冬 S1 / S2, 伺夜 S3 — and so do 荒芜拉普兰德's S3 drone attacks (PRTS 备注 "不属于普通攻击/
 * 技能直接伤害": neither an attack nor skill damage, still 普通伤害). Not: 溅射 (`isSplash`); 持续伤害 (tags dot / periodic:
 * 荒芜拉普兰德's S3 pulse, PRTS 备注 "持续法术伤害"; 缄默德克萨斯 S1, "伤害分类为法术持续伤害"); 附加伤害 (tag `addition`:
 * 拉普兰德's module, 忍冬's 追凶 — PRTS "法术附加伤害"; the bonds' riders, 叙拉古's own proc included: `_attackType` ADDITION in their
 * graphs, where 卡西米尔 6's pulse is NORMAL) and item procs (tag `item`); element damage; 无来源 damage (坚守's thorns); 流失.
 * @param {DamageIn | null | undefined} dmg
 */
export function isNormalDamage(dmg) {
  return !!dmg && !dmg.isSplash && !dmg.sourceless && dmg.type !== 'element' && dmg.type !== 'elemental' && !isBuffDamage(dmg);
}

/**
 * Is this DamageInfo what a buff's graph deals beside its source's attacks and skills — 持续伤害, another damage of the
 * attack type BUFF (tag `buff`), 附加伤害, an item's,
 * a 流失: not the attack type NORMAL (isNormalDamage)? It says nothing of the source's ON_CALCULATE_DAMAGE, which
 * goes by the node that deals the damage (makeDamageInfo `noCalc`).
 * @param {DamageIn} dmg
 */
function isBuffDamage({ tags }) {
  return Array.isArray(tags) && tags.some((t) => t === 'dot' || t === 'periodic' || t === 'buff' || t === 'addition' || t === 'item' || t === 'hpLoss');
}

/**
 * Is a damage of a unit's normal attack being dealt right now? The client keeps the running ability on a stack
 * (`Battle.Context`): every graph that runs inside an ability's damage — the rider a buff adds to it, the reflection of
 * the unit it hits — still sees that ability, whoever deals it; a buff's own tick runs with none. dealDamage is
 * synchronous, so one variable restored on the way out is that stack. An attack's strike and each of its hits hold it too
 * (ai.js performAttack, resolveHit, enemyStrike: enterAttack / leaveAttack), for what a kit deals beside the attack's damage.
 */
let attackRuns = false;

/**
 * Unit `source`'s attack ability runs from here to leaveAttack(its result). `a`: what its damage carries.
 * @param {Unit} source @param {{ isSkill?: boolean, tags?: readonly string[] | null, signal?: string | null }} a @returns {boolean}
 */
export function enterAttack(source, a) {
  const outer = attackRuns;
  attackRuns = attackFamily(source, !!a.isSkill, a.tags ?? [], a.signal);
  return outer;
}
/** @param {boolean} outer enterAttack's */
export function leaveAttack(outer) { attackRuns = outer; }

/** Skills whose own ability counts as the normal attack: 灵知 S1 (`ReplacementSkillAsAttack`), 慕斯 S1 (`NextAtkAdditionSkill`: the attack itself, with the skill's buff). */
const ATTACK_SKILLS = new Set(['skchr_gnosis_1', 'skchr_frncat_1']);

/**
 * Does the client's `FilterAbilityFamily` ATTACK_OR_COMBAT let this damage through (docs/rules/sim.md 「능력 계열」)? The attack of
 * a unit's mode does (`UnitMode.OnInit`: ATTACK / COMBAT), during a lasting skill too; a skill's own ability — a next-attack
 * or an instant skill's strike, its bursts — does not (`BasicSkill.familyGroup` SKILL), nor a talent's. What is dealt inside
 * another damage goes by that one (attackRuns).
 * @param {Unit | null} source @param {DamageInfo} dmg @returns {boolean}
 */
function byAttackOf(source, dmg) {
  if (dmg.byAttack != null) return dmg.byAttack;
  // an attached drone: its attack ability's own with several (荒芜拉普兰德, profile `funnelOnce`), else a GENERAL ability its trait casts
  if (!dmg.isAttack) return dmg.tags.includes('funnel') ? !!source?.profile?.funnelOnce : attackRuns;
  return attackFamily(source, dmg.isSkill, dmg.tags, dmg.signal);
}

/**
 * byAttackOf of an attack's own damage. `signal` 'T.<n>': the talent ability a mode casts in the attack's place (`Body/Talents/<n>`,
 * `_isModeTalent`) is of the TALENT family (`BasicTalent.AssignData`).
 * @param {Unit | null} source @param {boolean} isSkill @param {readonly string[]} tags @param {string | null | undefined} signal
 */
function attackFamily(source, isSkill, tags, signal) {
  if (tags.includes('skill') || signal?.startsWith('T.')) return false;
  const sk = isSkill ? source?.skill : null;
  return !sk || sk.isTimed || sk.kind === 'passive' || ATTACK_SKILLS.has(sk.id);
}

/**
 * 沉睡 (ba.sleep "无敌且无法行动"): only attackers whose profile has `hitSleep` (or `ignoreSleep` damage) reach a sleeper.
 * @param {Unit} target @param {Unit | null} source @param {DamageIn} dmg
 */
function sleepBlocks(target, source, dmg) {
  return !!target.s.flags.sleep && !dmg.ignoreSleep && !(source && source.profile && source.profile.hitSleep);
}

/**
 * 起飞 (flag `liftoff`): a ground enemy's damage never reaches the airborne ally — it cannot select it (对地规避, PRTS 作战机制
 * "AOE的判定是对攻击范围内的每个可以被选中的敌人进行判定"), so its splash, area abilities and element fills skip it, and a shot
 * already in flight when it took off lands on nothing [ASSUMED: PRTS 伤害流程 7 "取消掉隐匿/无敌状态下的攻击" read for
 * 对地规避]. Checked before the `hit` hook only: 蒂比 S2 takes off inside the hook of the hit that set it off, which then
 * resolves as usual (dodged if physical / arts — PRTS 备注). Sourceless damage and `ignoreSelect` damage still land: no
 * selection (targeting.js evadesGround) — 无视无法选择 abilities, direct picks, flying units' blasts, and the ticks of a
 * debuff already on it (PRTS 异常效果: 无法选择 effects "仅在选择时生效"; the debuff's mods stay too).
 * @param {Unit} target @param {Unit | null} source @param {DamageIn} dmg
 */
function liftoffEvades(target, source, dmg) {
  return !!target.s.flags.liftoff && !dmg.ignoreSelect && evadesGround(source, target);
}

/**
 * 命中率 (PRTS 命中率: 物理 / 法术 attacks only): whether what enemy `e` casts now misses, one roll per source of a cut. The client's
 * attack classes roll as they are cast, whatever their target (`AbstractBasicAttack.OnCastStart` → `damageMissFlag`; nothing else sets
 * that flag): a normal attack as its swing starts (ai.js enemyAttack), a skill of an attack class as its cast does (`skillCast.roll`),
 * a kit's own attack or a talent's (content/enemies/helpers.js attackMiss). Every damage dealt inside that attack then has the result
 * (Battle._castMiss, inCast): `Entity.OnTakeDamage` cancels it (reason HIT_FAILED) after the source's ON_CALCULATE_DAMAGE /
 * ON_OUTPUT_DAMAGE and the attack's `_activeBuffs` — the `calc` handlers (resolveDamage; docs/rules/sim.md 「명중률 감소는 한
 * 우선순위에서 굴린다」).
 * @param {Battle} battle @param {Unit} e @param {number} roll the damage type it rolls: 1 physical, 2 arts @returns {boolean}
 */
export function castMisses(battle, e, roll) {
  const ctx = { source: e, type: roll === 2 ? 'arts' : 'phys', missed: false };
  if (battle._hooks.castRoll) battle.emit('castRoll', ctx);
  return ctx.missed;
}

/**
 * One source of a 命中率 cut (castMisses): `chanceOf` = the miss chance of an attack of `enemy` cast now, null = no draw. Sources do
 * not share a roll. `opts` as Battle.on's (`owner`).
 * @param {Battle} battle @param {(enemy: Unit, type: 'phys' | 'arts') => number | null} chanceOf @param {{ owner?: Unit }} [opts]
 */
export function cutHitRate(battle, chanceOf, opts = {}) {
  battle.on('castRoll', (/** @type {{ source: Unit, type: 'phys' | 'arts', missed: boolean }} */ c) => {
    const p = c.missed ? null : chanceOf(c.source, c.type);
    if (p !== null && battle.rng() < p) c.missed = true;
  }, opts);
}

/** `fn` as a part of the attack or cast running now, or of `miss` (Battle._castMiss), whenever it runs. What a buff's own trigger or
 *  timer does is no part of it: the client's damage asks the running projectile or ability alone (`Entity._VerifyAbilityDamageMiss`).
 *  @template T @param {Battle} b @param {() => T} fn @param {{ id: number, missed: boolean } | null} [miss] @returns {() => T} */
export function inCast(b, fn, miss = b._castMiss) {
  return () => {
    const prev = b._castMiss;
    b._castMiss = miss;
    try { return fn(); } finally { b._castMiss = prev; }
  };
}

/**
 * A hit evaded by its target's own buff, from a kit's `hit` handler (the client's `Evade` node: cancel reason MISS): cancels it
 * and names the reason for the head text (`voided`). A buff whose template is a BlockDamage calls blockHit instead.
 * @param {Battle} battle @param {{ source: Unit | null, credit?: Unit | null, target: Unit, dmg: DamageIn }} ctx the `hit` event
 */
export function evadeHit(battle, { source, credit, target, dmg }) {
  if (!dmg.cancel) dmg.cancelBy = 'miss';   // (Modifier.Cancel: the first reason stays)
  dmg.cancel = true;
  evaded(battle, credit ?? source, target, dmg);
}

/**
 * Every evade of the target's own, by its dodge stat or a kit's buff: the client's `Evade` node always calls `Entity.OnEvadeDamage`
 * (ON_EVADE_DAMAGE, hook `dodge`). `source`: the unit credited with the hit, a 无来源 one's too. A miss of the attacker's 命中率 is none.
 * @param {Battle} battle @param {Unit | null} source @param {Unit} target @param {DamageIn} dmg
 */
function evaded(battle, source, target, dmg) {
  battle.fx('dodge', { x: target.x, y: target.y, id: target.id });
  if (battle._hooks.dodge) battle.emit('dodge', { source, target, dmg });
}

/**
 * A hit blocked whole by its target's own buff, from a `hit` handler (the client's `BlockDamage` node without a barrier value:
 * cancel reason BLOCKED): cancels it, plays the node's block effect and sound on the holder (fx 'parry', as a shield's layer) and
 * names the reason for the head text (`voided`). A hit cancelled before is left alone, as the node does.
 * @param {Battle} battle @param {Unit} target @param {DamageIn} dmg @param {string | null} key the block's buff key; null: a
 * `CancelModifier` with the reason BLOCKED — no effect or sound, and the hit's value stays
 */
export function blockHit(battle, target, dmg, key) {
  if (dmg.cancel) return;
  dmg.cancelBy = key === null ? 'blockedOnly' : 'block';
  dmg.cancel = true;
  if (key !== null) battle.fx('parry', { x: target.x, y: target.y, id: target.id, buff: key });
}

/**
 * A hit cancelled whole by its target's own buff, from a `hit` handler (the client's `CancelModifier` node in ON_TAKE_DAMAGE, reason
 * UNHURTABLE / INTERRUPT / NONE): the damage was calculated, so a critical or forced one shows a red 0 (`voided`). A handler that
 * sets `cancel` alone shows nothing: for an attack that makes no damage in the client (a stolen bullet, a shell on its way).
 * @param {DamageIn} dmg
 */
export function cancelHit(dmg) {
  if (!dmg.cancel) dmg.cancelBy = 'number';   // (Modifier.Cancel: the first reason stays)
  dmg.cancel = true;
}

/**
 * Pure mitigation formula (exported for tests). `target` = the target's stats; `ign.elementalRes` = its 元素抗性
 * (epDamageResistance) for 'elemental' damage. 穿透 order: the flat ignore first (0 floor), then the percentage —
 * client `BattleFormula.CalculateDamageInternal`: phys `max(atk×floor, atk − max(0, def − flat) × (1 − pct))`, arts
 * `max(atk×floor, atk × max(0, 100 − max(0, res − flat) × (1 − pct)) / 100)` (PRTS 伤害公式 reads the same).
 * @param {number} amount @param {string} type @param {{ def?: number, res?: number }} target
 * @param {{ defIgnoreFlat?: number, defIgnorePct?: number, resIgnoreFlat?: number, resIgnorePct?: number, elementalRes?: number }} [ign]
 */
export function mitigate(amount, type, target, ign = {}) {
  if (type === 'phys') {
    const D = target.def ?? 0;
    const eff = Math.max(0, D - (ign.defIgnoreFlat ?? 0)) * (1 - clamp01(ign.defIgnorePct ?? 0));
    return Math.max(amount - eff, MIN_DAMAGE_RATIO * amount);
  }
  if (type === 'arts') {
    const R = target.res ?? 0;
    const eff = Math.max(0, R - (ign.resIgnoreFlat ?? 0)) * (1 - clamp01(ign.resIgnorePct ?? 0));
    return Math.max(amount * (1 - Math.min(100, eff) / 100), MIN_DAMAGE_RATIO * amount);
  }
  if (type === 'elemental') {
    const D = Math.max(0, Math.min(100, Number.isFinite(ign.elementalRes) ? /** @type {number} */ (ign.elementalRes) : 0));
    return Math.max(amount * (1 - D / 100), MIN_DAMAGE_RATIO * amount);
  }
  return amount;
}

/**
 * 限伤 — the official boss-hit limit (shared/constants.js BOSS_HIT_LIMIT, docs/research/11-limits-official.md §2;
 * client `AutoChessStepModeManager._OnBossEnemyTakeDamage`: `d = ceil(value); if (d >= 300000) modifier.Cancel()`).
 * Returns the HP of the hit of `amount` about to land on `target` that does land: `amount` unless the target is a leader
 * (`isBoss`: the tag-'boss' units — data/bosses.json enemyKey, the official IsBossEnemy list — and their mirrored copies;
 * never a part, escort, drone or other minion), the battle is a boss / hidden one (the client's step mode: every boss
 * battle outside training) and ceil(amount) ≥ BOSS_HIT_LIMIT. Such a hit is cancelled whole (0: no HP / pool loss, no
 * credit); a 'hitCap' fx event `{ id, n: ceil(amount) }` marks it for the client, which draws nothing. A critical or forced
 * one still shows its value (resolveDamage: the cancel comes after the client's number event). With the battle's `flags.bossHitClamp` (the 休闲 ruleset, shared/ruleset.js;
 * maintainer decision 2026-10-15) it lands as the limit instead — not in the official game — and no event is sent. A
 * custom 规则 match sets the limit (`flags.bossHitLimit`: its value, 0 = none; shared/constants.js bossHitLimitOf;
 * maintainer decision 2026-10-18).
 * Every HP-damage kind is checked as the official `modifier.isDamage` (phys, arts, true, 元素伤害 incl. element bursts,
 * DoT ticks — they all come through dealDamage — and losses passed on to a leader through Battle.loseHp, except the 胄
 * drone link's pool share: `noHitLimit`, DESIGN §25.13.4); element 损伤 (gauge fill, 'element') removes no HP and is
 * never checked. Deterministic (Math.ceil of the same double on every engine).
 * @param {Battle} battle @param {Unit | null} target @param {number} amount
 */
export function leaderHitLimit(battle, target, amount) {
  if (!target || !target.isBoss || (battle.kind !== 'boss' && battle.kind !== 'hidden')) return amount;
  const limit = bossHitLimitOf(battle.flags);
  if (!(Math.ceil(amount) >= limit)) return amount;
  // 규칙 모드 休闲 (shared/ruleset.js bossHitClamp → spec.flags.bossHitClamp): the hit lands as the limit
  if (battle.flags && battle.flags.bossHitClamp === true) return Math.min(amount, limit);
  battle.fx('hitCap', { x: target.x, y: target.y, id: target.id, n: Math.ceil(amount) });
  return 0;
}

/** absorbShields' `info` of the buff that absorbs. @param {{ key?: string, first?: boolean }} info @param {Buff} b */
function told(info, b) {
  info.key = b.key;
  info.first = b.prio > 0 || !!b.data?.born;
}

/**
 * Absorb damage with shields on `target`. Returns the remaining amount. `type` = the damage type: a shield buff with a
 * `shieldType` absorbs only that type (夜莺 S2 "屏障能吸收…法术伤害") — or, a list of types, only those (“自在”'s barrier
 * layers enemy_xi_s2[shield_*]: BlockDamage with `_filterDamageType` and `_damageMask` PHYSICAL_AND_MAGICAL, ['phys', 'arts']);
 * one without absorbs every type (PRTS 术语释义 屏障 "若无特殊说明，屏障可吸收全种类伤害"; a BlockDamage whose
 * `_filterDamageType` is off does not read its mask — 机械师's mcnist_t_2 / mcnist_s_2_shield). In the buff list's order: the higher event
 * priority first (`prio`: 休谟斯's 再回收 humus_t_1 +2000 before the others, 斥罪's judge_t_1 −1000 after them), equal ones
 * the older first ("优先消耗先生成的屏障") — the client runs a unit's ON_TAKE_DAMAGE graphs down its buff list
 * (`SortedDoubleBufferedBuffList.Add`; battle/status.js addBuff).
 * A shield spent here (no hits and no amount left) is broken: a plain one (no mods, no flags) is marked finished —
 * the official shield graph's `FinishBuff` after its BlockDamage —, so its status end and `onRemove` (the client's
 * ON_BUFF_FINISH) wait for the target's next buff check: the one after this hit's ON_TAKE_DAMAGE (applyHpLoss), or
 * the fatal one before it. Its `onBreak` — the nodes after the break in that same ON_TAKE_DAMAGE graph (“自在”'s
 * InterruptEnemyAbility, 机械师's S2 burst) — runs here, once the walk is done (docs/rules/sim.md 「버프 끝 표시와 다음
 * 버프 검사」).
 * @param {Battle} battle @param {Unit} target @param {number} amount @param {string | null} [type]
 * @param {{ key?: string, first?: boolean } | null} [info] `first`: that buff comes before the global buffs on the unit — a higher
 * event priority, or a talent's own passive gained before them (`data.born`)
 */
export function absorbShields(battle, target, amount, type = null, info = null) { // local patch: `info` gets the absorbing buff's key
  if (amount <= 0) return 0;
  let changed = false;
  let rest = amount;
  /** @type {Buff[] | null} */
  let broken = null;
  const absorbs = (/** @type {Buff} */ b) => !b.shieldType || (Array.isArray(b.shieldType) ? b.shieldType.includes(type) : b.shieldType === type);
  // BlockDamage `_useFixedValue` (林's lin_t_1): up to `blockFixed` of this hit, the layer unspent; a hit over it goes on in its
  // graph (`dynamic` < 0 → the break)
  const blockFixed = (/** @type {Buff} */ b) => {
    if (rest > b.blockFixed && b.onBreak) (broken ??= []).push(b);
    rest = Math.max(0, rest - b.blockFixed);
    if (info) told(info, b);
    if (!(rest > 0)) battle.fx('parry', { x: target.x, y: target.y, id: target.id, buff: b.key, whole: 1 });
  };
  // (a layer above the default priority comes before the counted ones too)
  for (const b of /** @type {Buff[]} */ (target.buffs)) if (rest > 0 && b.blockFixed > 0 && b.prio > 0 && absorbs(b)) blockFixed(b);
  for (let i = 0; i < target.buffs.length && rest > 0; i++) {
    const b = /** @type {Buff} */ (target.buffs[i]);
    if (b.shieldHits > 0 && absorbs(b)) {
      b.shieldHits--;
      rest = 0;
      if (info) told(info, b);
      // the client's block effect: BlockDamage.Execute cancels the hit, then plays the blackboard `effect`
      // (_specifyBlockEffect) or else common_buff_parry_01 on the holder (render/fxgame.js 'parry')
      battle.fx('parry', { x: target.x, y: target.y, id: target.id, buff: b.key });
      if (b.shieldHits <= 0 && !(b.shield > 0)) {
        if (b.onBreak) (broken ??= []).push(b);
        if (!b.mods && !b.flags) { battle._markFinished(target, i, false); i--; }
      }
      changed = true;
      break;
    }
  }
  for (let i = 0; i < target.buffs.length && rest > 0; i++) {
    const b = /** @type {Buff} */ (target.buffs[i]);
    if (b.blockFixed > 0 && !(b.prio > 0) && absorbs(b)) { blockFixed(b); continue; }
    if (b.shield > 0 && absorbs(b)) {
      const take = Math.min(b.shield, rest);
      if (info) told(info, b);
      b.shield -= take;
      rest -= take;
      changed = true;
      // 2026-10-23: an amount layer that is the client's BlockDamage `_useDynamicVar` (`blockFx`: “自在”'s barrier) — the hit
      // it takes whole is cancelled with its block effect (BlockDamage `_AssignDynamicVar`: the rest ≤ 0 → Cancel), and
      // its graph goes on to break it once `dynamic` is 0 (IsBlackboardZero → FinishBuff …): fx 'parry' with `whole` /
      // `broke` (render/fxgame.js parryFx)
      if (b.blockFx && (rest <= 1e-9 || b.shield <= 1e-9)) {
        battle.fx('parry', { x: target.x, y: target.y, id: target.id, buff: b.key, whole: rest <= 1e-9 ? 1 : 0, broke: b.shield <= 1e-9 ? 1 : 0 });
      }
      if (b.shield <= 1e-9) {
        b.shield = 0;
        if (!(b.shieldHits > 0)) {
          if (b.onBreak) (broken ??= []).push(b);
          if (!b.mods && !b.flags) { battle._markFinished(target, i, false); i--; }
        }
      }
    }
  }
  if (changed) target.markDirty();
  if (broken) for (const b of broken) battle._safe(() => /** @type {NonNullable<Buff['onBreak']>} */ (b.onBreak)({ battle, unit: target, buff: b }), 'buff.onBreak', target);
  return rest;
}

/**
 * A damage instance that reached its target and was cancelled there — 无敌 / 沉睡, a `hit` handler's cancel (a dodge,
 * a block), the target's own dodge, the 限伤 cut — still reaches the target's 受到伤害 effects in the official client:
 * `Entity.OnTakeDamage` cancels the modifier (unhurtable, miss) and then runs every buff's ON_TAKE_DAMAGE graph anyway
 * (`BuffContainer.OnTakeDamage` skips only finished buffs), so a graph without a FilterDamageModifer node counts it (老鲤
 * S2 `lmlee_s_2[paper]`). Hook `voidHit` hands it to such a counter, `why` = 'invulnerable' (无敌 / 沉睡: cancelled before
 * any of the target's buffs runs, after the source's `calc` ones — unhurtable), 'cancel' (a `hit` handler's), 'dodge' (the target's dodge), 'limit' (限伤); it costs nothing while no one listens.
 * @param {Battle} battle @param {Unit | null} hs @param {Unit} target @param {DamageInfo} dmg @param {Unit | null} source
 * @param {'invulnerable' | 'cancel' | 'dodge' | 'limit'} why
 */
function voided(battle, hs, target, dmg, source, why) {
  voidHitEvent(battle, target, dmg, source);
  // 「miss」 over its head — or the 0 the cancel left of it — where the hit would have shown a red number (UIUnitHUD._ShowDamageText;
  // docs/rules/ui.md 「전투 화면 UI」 ④, 「머리 위 SP·코스트 글자」); a 'limit' one has shown its value already
  const by = why === 'dodge' ? 'miss' : why === 'cancel' ? dmg.cancelBy : why === 'invulnerable' ? 'number' : null;
  if (by && !dmg.silent && dmg.type !== 'element') {
    const value = calculated(source, target, dmg);
    if (by === 'block') numberLeft(dmg, 0);
    if (by === 'block' || by === 'blockedOnly') blockedEvent(battle, target, value, dmg.lpNum, null);
    else if (by === 'number') redNumber(battle, target, dmg);
    else if (dmg.lpNum > 0) battle.headText(target, by);
  }
  if (battle._hooks.voidHit) battle.emit('voidHit', { source: hs, target, dmg, credit: source, why });
  if (target._finishedBuffs) battle._checkFinishedBuffs(target);   // BuffContainer.OnTakeDamage ends with its buff check
  return 0;
}

/**
 * A hit on a 无敌 / 沉睡 target: the official damage node calculates first (`Nodes.AdvancedApplyDamage.Execute` →
 * `BattleUtil.CalculateDamageBySource` → the source's `Entity.OnCalculateDamage`, its buffs' ON_CALCULATE_DAMAGE) and the
 * target cancels it after (`Entity.ApplyModifier` → `OnTakeDamage`: `IsUnhurtableWithModifier`). So the source's 'hit'
 * handlers registered as `calc` (ON_CALCULATE_DAMAGE, ON_OUTPUT_MODIFIER, ON_OUTPUT_DAMAGE: 结城理 S3's 弱点伤害 and its effect moment, 艾雅法拉's
 * CCR-Y SP) still run — then the source's buff check — and the hit is voided; the other 'hit' handlers do not. The target's
 * ON_BEING_CALCULATE_DAMAGE runs before the cancel too (`BattleFormula.CalculateDamage`): 逻各斯 T2's addition is `calc` as well.
 * A target's ON_TAKE_DAMAGE multiplier never is: `DamageScale` leaves a cancelled hit alone (rules/sim.md 「무적·수면 대상에게 간 피해의 계산」).
 * @param {Battle} battle @param {Unit | null} hs @param {Unit} target @param {DamageInfo} dmg @param {Unit | null} source
 */
function unhurtable(battle, hs, target, dmg, source) {
  const list = battle._hooks.hit;
  const calc = !!(hs && list && list.some((/** @type {{ calc: boolean }} */ h) => h.calc));
  if (calc || hs?._finishedBuffs) {
    if (calc) battle.emit('hit', { source: hs, target, dmg, credit: source, calcOnly: true });
    battle._buffCheck(hs);
    if (!target.alive || !target.deployed) return 0;
    if (dmg.cancel) return voided(battle, hs, target, dmg, source, 'cancel');   // (its source made no damage of it: a stolen bullet, a shell on its way)
  }
  return voided(battle, hs, target, dmg, source, 'invulnerable');
}

/**
 * The 'voidHit' event (2026-12-09): a hit whose damage never reaches the HP — cancelled at the target (`voided`: 无敌 /
 * 沉睡, a `hit` handler's cancel, a dodge, 限伤) or all of it taken by shields or a handler — still hits its target in the
 * official client: `AbilityStandard.OnCastOnTarget` runs its behaviours (an UberEffectEmitter's `_hitEffects`) after the
 * damage action without looking at the result, and a projectile's `Projectile.OnHitTarget` its `EffectBehaviour.OnHitTarget`
 * (alive target only). The tuple carries the 'dmg' event's fields a hit is bound by, at the same places —
 * `['voidHit', tgt, 0, type, 0, attackerId, dot, strike, null?, k?, n?]` — so the renderer plays the hit effects a 'dmg' would
 * (render/fxgame.js) and the hit sounds too (public/js/audio.js: the client sounds an ability's and a projectile's HIT whatever
 * the damage comes to); no damage number. The 10th field is the 'dmg' one, the sounds of the hit itself, or its DamageInfo's
 * `voidK` where the kit gives one (makeDamageInfo); the 9th, the effect moment, only where its DamageInfo says `momentOnVoid`
 * (2026-12-13): the client's buff graph stops at a damage node whose damage was cancelled (`Entity.ApplyModifier` false), before
 * a CreateEffect after it, but an effect that does not wait for the damage still plays (makeDamageInfo). Not for a hit of no
 * damage at all (`amount` 0) nor a silent one. Display only.
 * @param {Battle} battle @param {Unit} target @param {DamageIn} dmg @param {Unit | null} source
 */
function voidHitEvent(battle, target, dmg, source) {
  target._dmgEv = null; // hitFx: this hit's event or none
  if (dmg.silent || !(dmg.amount > 0) || dmg.type === 'element') return;
  /** @type {unknown[]} */
  const ev = ['voidHit', target.id, 0, dmg.type, 0, attackerId(source, dmg), dotFlag(dmg), dmg.strike];
  const fx = dmg.momentOnVoid ? fxField(dmg.moment, source) : null;
  const k = (dmg.voidK === undefined ? dmg.k : dmg.voidK) ?? (source ? unnamedSound(dmg, source) : null);
  pushTail(ev, fx, k, dmg.attackId || dmg.hitOf);
  battle._ev(ev);
  target._dmgEv = ev; target._voidAt = battle.time; // hitFx `onVoid`
}

/**
 * applyHpLoss of a damage instance that reached its target: one whose `amount` sends no 'dmg' event (shields took it all,
 * a handler cut it to nothing, a 频次 unit's refused type) still sends its hit (voidHitEvent).
 * @param {Battle} battle @param {Unit | null} source @param {Unit} target @param {number} amount @param {DamageInfo} dmg
 */
function landHit(battle, source, target, amount, dmg) {
  const sent = !(amount >= 0.5) && target.alive;
  if (sent) voidHitEvent(battle, target, dmg, source);
  return applyHpLoss(battle, source, target, amount, dmg, sent);
}

/**
 * The damage the client expects of a hit (`Modifier.originValue`; a hit ≥ 1.5 × it is critical — local-hud.js damageNumberFlag).
 * The function that made the damage gives it (docs/rules/ui.md 「전투 화면 UI」 ④):
 * - `BattleUtil.CalculateDamageBySource` (an ability's own damage, AdvancedApplyDamage, AOEDamage, SplashDamage): the source's ATK
 *   × 1 through the target's DEF / RES, without the skill's multiplier, the source's 穿透 and its ON_CALCULATE_DAMAGE;
 * - `CalculateCachedAtkDamageFromProjectile` (`expect.cached`): the ATK its shot was fired with, as it is;
 * - `CalculateDamageByAtk…` (a value handed to the node: `noCalc`, no source, `expect` 'own'): `calc`, the damage itself.
 * @param {Unit['s'] | null} ss the source's stats (null: no source) @param {Unit} target @param {DamageInfo} dmg
 * @param {number} calc the damage after DEF / RES, before the multipliers that come after the calculation
 */
function expectedOf(ss, target, dmg, calc) {
  const x = dmg.expect;
  if (x && typeof x === 'object' && x.cached !== undefined) return x.cached;
  if (x === 'own' || (!x && (dmg.noCalc || !ss))) return calc;
  // (`expectAdd`: an addition of the target's ON_BEING_CALCULATE_DAMAGE, which runs for the expected damage too — 逻各斯 T2)
  const atk = (x ? x.atk : /** @type {Unit['s']} */ (ss).atk) + (dmg.expectAdd ?? 0);
  return mitigate(atk, dmg.type, target.s, { elementalRes: dmg.type === 'elemental' ? (target.def?.epDamageResistance ?? 0) : 0 });
}

/**
 * The calculated damage of a hit on `target` — mitigation, 脆弱, the damage multipliers —, before what the target's
 * ON_TAKE_DAMAGE handlers and shields leave of it; sets its number flag `lpNum`. Draws no random number.
 * @param {Unit | null} source @param {Unit} target @param {DamageInfo} dmg @returns {number}
 */
function calculated(source, target, dmg) {
  const type = dmg.type, ts = target.s;
  // 无来源 damage (element bursts) takes nothing from its source's stats; the source still gets the credit below
  const ss = source && source.s && !dmg.sourceless ? source.s : null;
  let final = mitigate(dmg.amount, type, ts, {
    defIgnorePct: dmg.defIgnorePct + (ss ? ss.defIgnorePct : 0),
    defIgnoreFlat: dmg.defIgnoreFlat + (ss ? ss.defIgnoreFlat : 0),
    resIgnorePct: dmg.resIgnorePct + (ss ? ss.resIgnorePct : 0),
    resIgnoreFlat: dmg.resIgnoreFlat + (ss ? ss.resIgnoreFlat : 0),
    elementalRes: type === 'elemental' ? (target.def?.epDamageResistance ?? 0) : 0,
  });
  dmg.lpExpected = expectedOf(ss, target, dmg, final);
  // 脆弱 / "受到的伤害±" (dmgTakenMul) scale 物理、法术、真实 only; 元素伤害 takes 元素脆弱 alone (header)
  let mul = dmg.mul * (type === 'elemental' ? 1 : ts.dmgTakenMul);
  if (ss) mul *= ss.dmgDealtMul * (type === 'phys' ? ss.physDealtMul : type === 'arts' ? ss.artsDealtMul : 1);
  mul *= type === 'phys' ? ts.physTakenMul : type === 'arts' ? ts.artsTakenMul : type === 'elemental' ? ts.elementalTakenMul : ts.trueTakenMul;
  final *= mul;
  if (!(final > 0) || !Number.isFinite(final)) final = 0;
  dmg.lpNum = damageNumberFlag(dmg, dmg.lpExpected, final);
  return final;
}

/**
 * The number flag of a hit whose value the target's ON_TAKE_DAMAGE graphs changed to `left`: the client judges a critical by the
 * value they leave (`Modifier.get_isCritical` reads `value`, the UI event comes after them), and BlockDamage writes what it
 * leaves — 0 for a hit it took whole — so only a forced number still says anything there (docs/rules/ui.md 「머리 위 SP·코스트 글자」).
 * @param {DamageInfo} dmg @param {number} left
 */
function numberLeft(dmg, left) {
  dmg.lpNum = damageNumberFlag(dmg, dmg.lpExpected, left);
}

/**
 * The red number of a critical or forced hit (`lpNum`) whose HP loss does not say it: an event of its own ('num' [id, value, flag],
 * display only); the 'dmg' one, if any, then carries no flag. `value` 0 (the default): the target cancelled the hit in
 * `Entity.OnTakeDamage`, before the UI event — `Modifier.finalDelta` is 0, while `isCritical` still reads the calculated value.
 * @param {Battle} battle @param {Unit} target @param {DamageIn | null | undefined} dmg @param {number} [value]
 */
export function redNumber(battle, target, dmg, value = 0) {
  if (!dmg || dmg.silent || !(dmg.lpNum > 0)) return;
  battle._ev(['num', target.id, Math.round(value), dmg.lpNum]);
  dmg.lpNum = 0;
}

/**
 * The red number of a hit on a 频次 unit: the client's `PropLikeEnemy` turns the damage into 1 HP (or refuses its type) in
 * `DoApplyModifier`, after `Entity.OnTakeDamage` has sent the UI event, so a critical or forced hit shows its calculated value.
 * With `hitReplaced` its buff cancels the hit instead, before the event, and deals the 1 HP itself (刺胄之弹): a 0.
 * @param {Battle} battle @param {Unit | null} source @param {Unit} target @param {DamageInfo} dmg
 */
function countedNumber(battle, source, target, dmg) {
  const value = calculated(source, target, dmg);
  redNumber(battle, target, dmg, target.mem.hitReplaced ? 0 : value);
}

/**
 * The 'beforeApply' event: the source's ON_BEFORE_TARGET_APPLY_MODIFIER, which `Entity.ApplyModifier` runs once the target's
 * ON_TAKE_DAMAGE graphs left the hit uncancelled (`BlockDamage` cancels one it takes whole) and before the game mode's 限伤
 * and the HP loss: what it puts on is there before a killing hit kills. Returns whether the target still stands.
 * @param {Battle} battle @param {Unit | null} hs @param {Unit} target @param {DamageInfo} dmg @param {Unit | null} source
 */
function beforeApply(battle, hs, target, dmg, source) {
  if (!battle._hooks.beforeApply) return true;
  battle.emit('beforeApply', { source: hs, target, dmg, credit: source });
  return target.alive && target.deployed;
}

/**
 * Full damage pipeline. Returns the HP actually removed (0 when dodged/cancelled/absorbed).
 * @param {Battle} battle @param {Unit | null} source @param {Unit | null} target @param {DamageIn} dmgIn
 * @returns {number}
 */
export function dealDamage(battle, source, target, dmgIn) {
  if (!target || !target.alive || target.removed || target.hidden || !target.deployed) return 0;
  const dmg = /** @type {DamageInfo} */ (dmgIn && dmgIn._norm ? dmgIn : makeDamageInfo(dmgIn));
  const cast = battle._castMiss;
  if (cast?.missed && source && source.id === cast.id && !dmg.sourceless) dmg.missed = true;
  const outer = attackRuns;
  attackRuns = dmg.byAttack = byAttackOf(source, dmg);
  try { return resolveDamage(battle, source, target, dmg); } finally { attackRuns = outer; }
}

/** dealDamage of a normalised DamageInfo. @param {Battle} battle @param {Unit | null} source @param {Unit} target @param {DamageInfo} dmg @returns {number} */
function resolveDamage(battle, source, target, dmg) {
  // 远程途径: damage dealt as a projectile lands (an engine shot or a content one) flew (PRTS 作战机制 远近途径 "有弹道的攻击固定为10")
  if (battle.projectiles?.landing > 0) dmg.isProjectile = true;
  if (dmg.type === 'element') return applyElement(battle, source, target, dmg);
  // 无来源 (dmg.sourceless, element bursts): hooks see no source — nothing keyed on "damage dealt by X" (ATK-up vs a
  // tag, 伤害提升 items / bonds / modules, reflect, "受到来自…的伤害") can recognise it; `credit` names the unit that still
  // gets the stats and the kill (PRTS 伤害分类 无来源 ③)
  const hs = dmg.sourceless ? null : source;
  let ts = target.s;
  if (liftoffEvades(target, hs, dmg)) return 0;
  // entity category TRAP_OR_ITEM: nothing of the other side (or of no side) reaches it, `ignoreSelect` included (credit:
  // a 无来源 hit still comes from its credited unit's selection — targeting.js outOfCategory)
  if (outOfCategory(source, target)) return 0;
  if (ts.flags.invulnerable || sleepBlocks(target, hs, dmg)) return unhurtable(battle, hs, target, dmg, source);
  // the damage calculation (OnCalculateDamage of the source, OnBeingCalculateDamage of the target) ends with their buff checks
  if (battle._hooks.hit || hs?._finishedBuffs || target._finishedBuffs || dmg.missed) {
    if (battle._hooks.hit) battle.emit('hit', { source: hs, target, dmg, credit: source, calcOnly: dmg.missed });
    battle._buffCheck(hs);
    battle._buffCheck(target);
    if (!target.alive || !target.deployed) return 0;
    if (dmg.missed && !dmg.cancel) {   // Entity._VerifyAbilityDamageMiss
      dmg.cancel = true;
      dmg.cancelBy = 'hitFailed';
      battle.fx('dodge', { x: target.x, y: target.y, id: target.id });
    }
    if (dmg.cancel) return voided(battle, hs, target, dmg, source, 'cancel');
    if (dmg.type === 'element') return applyElement(battle, source, target, dmg);
    ts = target.s; // handlers may have changed the target's buffs (fragile, invulnerable, dodge…): never use stale stats
    if (ts.flags.invulnerable || sleepBlocks(target, hs, dmg)) return voided(battle, hs, target, dmg, source, 'invulnerable');
  }
  const type = dmg.type;
  // dodge
  if (dmg.canDodge && (type === 'phys' || type === 'arts')) {
    const p = type === 'phys' ? ts.dodgePhys : ts.dodgeArts;
    if (p > 0 && battle.rng() < p) {
      evaded(battle, source, target, dmg);
      return voided(battle, hs, target, dmg, source, 'dodge');
    }
  }
  // 频次 units (flags hitCount / hitCountArts): every damage instance removes exactly 1 HP (maxHp = hits needed);
  // hitCountArts counts arts and true instances only (茶器 "需要4次法术或真实伤害击倒": the official client's
  // PropLikeEnemy with `_acceptSpecificDamageType` takes PURE and its `_acceptDamageType` MAGICAL, refusing physical and
  // 元素伤害). The instance keeps its own DamageInfo, so `damaged`
  // handlers still recognise their own (tagged) damage — never re-create such a loss with a fresh loseHp.
  if (ts.flags.hitCount || ts.flags.hitCountArts) {
    const counts = ts.flags.hitCount || type === 'arts' || type === 'true';
    const left = absorbShields(battle, target, counts ? 1 : 0, type);
    if (left > 0 || !counts) {
      countedNumber(battle, source, target, dmg);
      // (the client refuses a damage type, or makes it 1 HP, in DoApplyModifier: after the event; `hitReplaced`: cancelled before it)
      if (!target.mem.hitReplaced && !beforeApply(battle, hs, target, dmg, source)) return 0;
    }
    return landHit(battle, source, target, left, dmg);
  }
  let final = calculated(source, target, dmg);
  const value = final;
  // ON_TAKE_DAMAGE on the calculated value (header): a handler may change `amount` (a DamageScale: 镜匠 S2's 30 % less)
  // or derive from it before it does (ApplyElementDamageBasedOnDamageValue: her S2's 狂躁 from the value before that cut)
  if (final > 0 && battle._hooks.takeDamage) {
    const tctx = { source: hs, target, amount: final, dmg, credit: source };
    battle.emit('takeDamage', tctx);
    if (!target.alive || !target.deployed) return 0;
    final = Number.isFinite(tctx.amount) && tctx.amount > 0 ? tctx.amount : 0;
  }
  /** @type {{ key?: string, first?: boolean, whole?: boolean }} */
  const lpShield = {}, lpBefore = final; // local patch: a forced number stopped by a shield → blue / BLOCK (local-hud.js)
  final = absorbShields(battle, target, final, type, lpShield);
  if (final !== value) numberLeft(dmg, final);
  if (lpBefore > 0 && !(final > 0)) {
    lpShield.whole = true;
    if (lpShield.first) dmg.cancelFirst = true;
    blockedEvent(battle, target, lpBefore, dmg.lpNum, lpShield.key ?? null);
  }
  // 伤判效果 after the barriers (header): a handler may lower what reaches the HP — never raise it (a 流失 skips this)
  if (final > 0 && battle._hooks.hpDamage) {
    const hctx = { source: hs, target, amount: final, dmg, credit: source, mul: 1 };
    battle.emit('hpDamage', hctx);
    if (Number.isFinite(hctx.amount)) final = Math.max(0, Math.min(final, hctx.amount));
    if (Number.isFinite(hctx.mul) && hctx.mul > 0) final *= hctx.mul;   // (the source's ON_BEFORE_TARGET_APPLY_MODIFIER, after the target's graphs)
  }
  if (!lpShield.whole && !beforeApply(battle, hs, target, dmg, source)) return 0;
  // 限伤 on what the ON_TAKE_DAMAGE graphs left (header; the client's game-mode OnEntityApplyModifier comes after the
  // target's _OnApplyingModifier): a leader's hit of ≥ BOSS_HIT_LIMIT in a boss / hidden battle is cancelled before it
  // reaches the HP — what ran before it (the attack, its SP, `hit` hook effects, shields, a 愧悔魂灵圣杯's share,
  // separate element 损伤) stays; nothing after it happens. 休闲 (flags.bossHitClamp): it goes on as BOSS_HIT_LIMIT
  if (final > 0) {
    const landed = leaderHitLimit(battle, target, final);
    if (!(landed > 0)) {
      redNumber(battle, target, dmg, final);   // cancelled after the client's number event: a critical shows what it would have dealt
      return voided(battle, hs, target, dmg, source, 'limit');
    }
    final = landed;
  }
  return landHit(battle, source, target, final, dmg);
}

/**
 * A unit's `stats.byType` / `bossByType` slot of a damage type (shared/roundDamage.js DAMAGE_TYPES): only the round damage panel
 * and the settlement's charts read them.
 * @type {Readonly<Record<string, number>>}
 */
const TYPE_SLOT = Object.freeze({ phys: 0, arts: 1, true: 2, elemental: 3 });
/**
 * A loss a leader's part passed on (Battle.loseHp `from`: 碎铳之簧, 斩胄之剑 / 破胄之锤) counts as the type of the damage the
 * part took, an element gauge hit as elemental: the operator dealt that type, and the tally is what the player reads
 * (maintainer decision 2026-12-30). The loss itself stays 'true' to every rule.
 * @param {DamageIn | null} dmg none, or a 流失 of its own = true damage
 * @returns {number}
 */
const typeSlot = (dmg) => {
  const origin = /** @type {{ origin?: DamageIn | null } | null} */ (dmg)?.origin;
  if (origin) return origin.type === 'element' ? TYPE_SLOT.elemental : typeSlot(origin);
  return (dmg && TYPE_SLOT[dmg.type]) ?? TYPE_SLOT.true;
};

/**
 * Remove HP (after mitigation) and run damaged/fatal/kill bookkeeping. Also used by `battle.loseHp` (流失).
 * @param {Battle} battle @param {Unit | null} source @param {Unit} target @param {number} amount @param {DamageIn | null} dmg
 * @param {boolean} [voidSent] landHit sent this hit's 'voidHit': it stays the event its `damaged` handlers' hitFx find
 */
export function applyHpLoss(battle, source, target, amount, dmg, voidSent = false) {
  if (!target.alive) return 0;
  let dealt = 0;
  const hs = dmg && dmg.sourceless ? null : source; // the source hooks see (无来源: none; `credit` keeps it)
  if (target.bossPool) {
    const pool = target.bossPool;
    const before = pool.hp;
    const pid = source && source.side === 'ally' ? source.ownerId : null;
    if (amount > 0) {
      try { pool.damage(pid, amount); } catch (e) { battle._internalError('bossPool.damage', e); pool.hp = Math.max(0, pool.hp - amount); }
    }
    dealt = Math.max(0, before - pool.hp);
    if (!Number.isFinite(dealt)) dealt = 0; // a misbehaving pool (NaN hp) must not poison damage stats
    if (pid != null) { const pp = battle._pp(pid); if (pp) pp.bossDamage += dealt; const st = /** @type {Unit} */ (source).stats; if (st) { st.boss += dealt; if (st.bossByType) st.bossByType[typeSlot(dmg)] += dealt; } }
    battle._syncBossHp(target);
  } else {
    const before = target.hp;
    target.hp -= amount;
    if (target.hp <= 0) {
      target.hp = 0;
      // 不死 (flag `undying`) holds before any saver runs; the savers still see the hit (constants.js FATAL_PRIO)
      const undying = !!target.s.flags.undying;
      if (undying || battle._hooks.fatal) {
        const fctx = { unit: target, source: hs, credit: source, dmg, amount, prevented: undying };
        battle.emit('fatal', fctx);
        if (fctx.prevented && target.alive) { if (target.hp < 1) target.hp = Math.min(1, target.s.maxHp); }
      }
      battle._buffCheck(target);   // OnBeforeTrySetHpZero / OnPostTrySetHpZero
    }
    dealt = Math.max(0, before - Math.max(0, target.hp));
  }
  // damage dealt (unit stats, the results screen's 造成伤害) never counts a unit's own side — its own drain or 流失 (源石溶剂,
  // 史尔特尔 S3 …), friendly damage; `taken` and the kill credit do
  if (source && source.side !== target.side) {
    const own = Math.max(0, dealt - (Number(/** @type {{ counted?: number } | null} */ (dmg)?.counted) || 0));
    source.stats.dmg += own;
    const byType = source.stats.byType; // a Unit's; a stand-in source may have none, and a tally must never cost a hit
    if (byType) byType[typeSlot(dmg)] += own;
    if (source.side === 'ally' && source.ownerId != null) { const pp = battle._pp(source.ownerId); if (pp) pp.damageDealt += own; }
  }
  target.stats.taken += dealt;
  target.lastHitAt = battle.time;
  if (dmg && !dmg.silent && amount >= 0.5) {
    const shown = dmg.type === 'element' ? dmg.element : dmg.type === 'elemental' ? (dmg.element || 'true') : dmg.type;
    const ev = ['dmg', target.id, Math.round(amount), shown, dmg.lpNum || 0, attackerId(source, dmg), dotFlag(dmg), dmg.strike]; // local patch: 5th = number flag (local-hud.js)
    pushMoment(ev, dmg, source);
    battle._ev(ev);
    target._dmgEv = ev; // hitFx
  } else if (!voidSent && target._dmgEv) target._dmgEv = null;
  // `dealt`: the HP removed (`amount` less the overkill)
  if (battle._hooks.damaged) battle.emit('damaged', { source: hs, target, amount, dealt, type: dmg ? dmg.type : 'true', dmg, credit: source });
  // BuffContainer.OnTakeDamage: the buffs' ON_TAKE_DAMAGE, then its buff check (battle/status.js _checkFinishedBuffs)
  if (target._finishedBuffs) battle._checkFinishedBuffs(target);
  battle._buffCheck(hs);   // the source's OnAfterOutputDamage
  if (target.side === 'ally' && target.skill && dmg && !dmg.noSp && dmg.type !== 'element') battle._skills.onDamaged(target);
  const dead = target.bossPool ? target.bossPool.hp <= 0 : target.hp <= 0;
  if (dead && target.alive) battle.kill(target, source);
  return dealt;
}

/**
 * Units whose burst is applying its effects right now (header: the window before the client sets its break state).
 * Only ever filled inside one synchronous resolveBurst.
 * @type {WeakSet<Unit>}
 */
const BURST_OPEN = new WeakSet();

/**
 * The unit's break state (header): a burst inside another's effects shares the outer one's, so the state ends —
 * `elementBurstEnd`, the client's ON_EP_BREAK_FINISH, fired once with `el` (the client's `recoveryType`: the last to
 * burst) — with the first of their locks to run out; a burst in the gap after them starts a new one.
 * @typedef {{ ended: boolean, el: string }} BurstState
 * @type {WeakMap<Unit, BurstState>}
 */
const BURST_STATE = new WeakMap();

/**
 * The unit's burst locks in the order of the client's recovery tweens (header): pushed when a burst has applied its
 * effects, so an inner burst's comes before the outer one's. Only the ones still on the unit count.
 * @type {WeakMap<Unit, Buff[]>}
 */
const TWEENS = new WeakMap();

/**
 * The scheduled callback rewriting a unit's gauges in the gap (header), while one runs.
 * @type {WeakMap<Unit, { cancel?: () => void }>}
 */
const GAP_WRITER = new WeakMap();

/**
 * In the gap (no lock up, a tween still running; header): every gauge of `u` = gaugeMax × the newest running tween's time
 * left ÷ its duration. Returns false once no tween runs (or the unit is gone). Under a lock it leaves the gauges alone.
 * @param {Unit} u
 */
function writeGap(u) {
  const list = TWEENS.get(u);
  if (list) for (let i = list.length; i--;) if (!u.buffs.includes(/** @type {Buff} */ (list[i]))) list.splice(i, 1);
  if (!list || !list.length || !u.alive) return false;
  if (burstLocked(u)) return true;
  const tw = /** @type {Buff} */ (list[list.length - 1]);
  const v = u.gaugeMax * (tw.duration > 0 ? clamp01(tw.timeLeft / tw.duration) : 0);
  for (const k of ELEMENT_ORDER) if (k in u.elem) u.elem[k] = v;
  return true;
}

/**
 * `u`'s break state just ended (header): the locks still running stop locking (their effects stay) and their tweens
 * rewrite the gauges from now until the last one ends — now, then at the start of every tick.
 * @param {Battle} battle @param {Unit} u
 */
function openGap(battle, u) {
  let any = false;
  for (const b of /** @type {Buff[]} */ (u.buffs)) if (b.flags && b.flags.burstLock) { b.flags = { ...b.flags, burstLock: false }; any = true; }
  if (!any) return;
  u.markDirty();
  if (!writeGap(u) || GAP_WRITER.has(u)) return;
  const s = battle.every(TICK, () => { if (!writeGap(u)) { s.cancel?.(); GAP_WRITER.delete(u); } }, { owner: u });
  GAP_WRITER.set(u, s);
}

/**
 * Are `target`'s element gauges locked (爆发冷却, see header): a burst's `<el>Burst` lock is up (any element — the lock
 * holds every gauge of the unit), or a burst of the unit is resolving right now — except while that burst applies its
 * effects (BURST_OPEN). The element argument of older callers is ignored.
 * @type {(target: Unit, el?: string) => boolean}
 */
export function burstLocked(target) {
  if (BURST_OPEN.has(target)) return false;
  const p = target.burstPending;
  if (p) for (const k in p) if (p[k]) return true;
  return !!target.s.flags.burstLock;
}

/**
 * The burst lock buff (爆发冷却) running on `u`, or null.
 * @param {Unit} u
 */
function burstLockOf(u) {
  let best = null;
  for (const b of /** @type {Buff[]} */ (u.buffs)) if (b.flags && b.flags.burstLock && (!best || b.timeLeft > best.timeLeft)) best = b;
  return best;
}

/**
 * The element whose burst `u` is in (its 爆发冷却 — the client's IsTargetInEPBreakRecovery — or one still resolving), or
 * null: what a 「自身处于元素爆发状态时」 condition asks (镜匠's talent: which element tells its two rates apart).
 * @param {Unit} u
 * @returns {string | null}
 */
export function burstElementOf(u) {
  const p = u.burstPending;
  if (p) for (const k in p) if (p[k]) return k;
  if (!u.s.flags.burstLock) return null;
  const lock = burstLockOf(u);
  return lock && lock.key.endsWith('Burst') ? lock.key.slice(0, -5) : null;
}

/**
 * The element gauge a unit shows (b.snap `elem`, render/units.js): null when every gauge is empty and no burst
 * cooldown runs. Official display (PRTS 元素): one icon, the "当前损伤元素" — the fullest gauge, i.e. the least 元素值
 * left (ties: the lower official element id, constants.js ELEMENT_ORDER) — with a white bar of its remaining 元素值;
 * during a 爆发冷却 the bursting element, refilling over the cooldown. Returns `[el, fill, cooldownEnd (game s),
 * cooldown (s)]`; the two cooldown numbers are 0 outside a cooldown. `fill` has 2 decimals and is rounded DOWN
 * (0.01–0.99 while no burst runs, 1 during one), so the remainder shown (1 − fill) is never less than what is left —
 * except that a first chip of less than 1 % (under 10 元素值 of 1000) already shows as 1 % taken — and the bar only
 * runs out when the gauge bursts (user playtest #6). `now` = the battle time.
 * @param {Unit} u @param {number} now
 */
export function elementView(u, now) {
  const e = u.elem;
  if (!e) return null;
  const lock = u.s.flags.burstLock ? burstLockOf(u) : null;
  if (lock) {
    const el = lock.key.endsWith('Burst') ? lock.key.slice(0, -5) : 'burn';
    const dur = Number.isFinite(lock.duration) && lock.duration > 0 ? lock.duration : 0;
    const left = Number.isFinite(lock.timeLeft) ? Math.max(0, lock.timeLeft) : 0;
    return [el in e ? el : 'burn', 1, Math.round((now + left) * 100) / 100, Math.round(dur * 100) / 100];
  }
  let best = null, bv = 0;
  for (const k of ELEMENT_ORDER) { const v = e[k]; if (v > bv) { bv = v; best = k; } }
  if (!best) return null;
  // rounded down (1e-9: 290 / 1000 × 100 is 28.999…), kept inside 1–99 %: a sliver shows, an empty bar = a burst
  const fill = Math.min(0.99, Math.max(0.01, Math.floor((bv / u.gaugeMax) * 100 + 1e-9) / 100));
  return [best, fill, 0, 0];
}

/**
 * The share of an element hit that reaches `target`'s gauge (header): its 元素损伤倍率 (`elemTakenMul`) × max(5 %,
 * 1 − 损伤抵抗 / 100) — the factor applyElement uses after the `elementHit` hook, exported for content that previews a
 * gauge gain.
 * @param {Unit} target
 */
export function elementIntake(target) {
  const res = Number(target && target.def ? target.def.epResistance : 0) || 0;
  return target.s.elemTakenMul * Math.max(MIN_DAMAGE_RATIO, 1 - clamp01(res / 100));
}

/**
 * Element gauge accumulation + burst. Fires `elementHit` { source, target, dmg } first (mutable amount/mul, cancel).
 * @param {Battle} battle @param {Unit | null} source @param {Unit} target @param {DamageInfo} dmg
 * @returns {number}
 */
export function applyElement(battle, source, target, dmg) {
  const el = dmg.element;
  if (!el || !(el in target.elem)) return 0;
  if (!hasHp(target)) return 0; // a killing blow's rider: the target is dead, nothing fills or bursts (header)
  if (target.s.flags.invulnerable || sleepBlocks(target, source, dmg)) return 0;
  if (liftoffEvades(target, dmg.sourceless ? null : source, dmg)) return 0;
  if (outOfCategory(source, target)) return 0;   // entity category TRAP_OR_ITEM (as dealDamage)
  if (burstLocked(target, el)) return 0;
  if (battle._hooks.elementHit) {
    battle.emit('elementHit', { source, target, dmg });
    if (dmg.cancel || !target.alive || !target.deployed || burstLocked(target, el)) return 0;
    if (dmg.type !== 'element') return dealDamage(battle, source, target, dmg); // a handler converted it
  }
  const max = target.gaugeMax;
  // 元素损伤倍率 × max(5 %, 1 − 损伤抵抗 %) — official EP_RESISTANCE = data epResistance
  let amt = dmg.amount * dmg.mul * elementIntake(target);
  if (!(amt > 0) || !Number.isFinite(amt)) return 0;
  target.elem[el] = Math.min(max, target.elem[el] + amt);
  const ev = ['dmg', target.id, Math.round(amt), el, 0, attackerId(source, dmg), dotFlag(dmg), null];
  pushMoment(ev, dmg, source);   // (2026-10-24) a kit's effect moment for this element hit (余's 灼燃损伤)
  battle._ev(ev);
  if (source) /** @type {{ elem?: number }} */ (source.stats).elem = (/** @type {{ elem?: number }} */ (source.stats).elem ?? 0) + amt;
  if (battle._hooks.damaged) battle.emit('damaged', { source, target, amount: amt, type: 'element', dmg });
  battle._buffCheck(target);   // OnTakeEPDamage
  battle._buffCheck(dmg.sourceless ? null : source);   // the source's OnAfterOutputElementDamage
  if (target.elem[el] >= max && target.alive) elementBurst(battle, source, target, el);
  return amt;
}

/**
 * A burst (see header): side-aware official effects; the `<el>Burst` buff is the 爆发冷却 that locks every gauge of the
 * unit for its duration. The unit is marked `burstPending[el]` while the burst resolves (hook, lock, hits): locked
 * during the hook, open while the effects apply (another element may burst inside), locked again after them.
 * @param {Battle} battle @param {Unit | null} source @param {Unit} target @param {string} el
 */
export function elementBurst(battle, source, target, el) {
  if (!/** @type {Readonly<Record<string, unknown>>} */ (ELEMENT)[el] || !target.alive || burstLocked(target)) return;
  const pending = target.burstPending || (target.burstPending = {});
  if (pending[el]) return;   // the same element is still resolving (inside its own effects)
  pending[el] = true;
  const state = (BURST_OPEN.has(target) && BURST_STATE.get(target)) || { ended: false, el };
  state.el = el;
  BURST_STATE.set(target, state);
  BURST_OPEN.delete(target);   // an inner burst's hook runs locked, like the outer one's
  try { resolveBurst(battle, source, target, el); } finally { pending[el] = false; BURST_OPEN.delete(target); }
}

/** @param {Battle} battle @param {Unit | null} source @param {Unit} target @param {string} el */
function resolveBurst(battle, source, target, el) {
  const cfg = /** @type {Readonly<Record<string, any>>} */ (ELEMENT)[el]; // any: each element's sides have their own fields (constants.js ELEMENT), read per branch
  target.elem[el] = target.gaugeMax;
  // the cooldown's end restores every element of the unit ("随后单位所有种类的元素值恢复至最大值")
  const reset = () => { for (const k of ELEMENT_ORDER) if (k in target.elem) target.elem[k] = 0; };
  battle.fx('burst', { x: target.x, y: target.y, id: target.id, element: el });
  if (battle._hooks.elementBurst) battle.emit('elementBurst', { source, target, element: el });
  battle._buffCheck(target);   // OnEPBreakStart
  if (!target.alive) { reset(); return; }
  BURST_OPEN.add(target);   // the effects below: the client's `_CreateBrokenBuff`, before its break state is set (header)
  const tags = ['burst', el];
  // 无来源 damage credited to `source` (header)
  const hit = (/** @type {number} */ amount, /** @type {string} */ type) => battle.dealDamage(source, target, { amount, type, element: el, sourceless: true, tags });
  // the lock's end (expiry or removal) is its tween's: the gauges reset, and the unit's break state, if on, ends —
  // `elementBurstEnd` handlers (ON_EP_BREAK_FINISH) once per state, the other locks open into the gap (header)
  const end = () => {
    reset();
    const cur = BURST_STATE.get(target);
    if (!cur || cur.ended) return;
    cur.ended = true;
    openGap(battle, target);
    if (battle._hooks.elementBurstEnd) battle.emit('elementBurstEnd', { target, element: cur.el });
    battle._buffCheck(target);   // OnEPBreakFinish
  };
  /** @type {Buff | null} */
  let made = null;
  const lock = (/** @type {number} */ duration, /** @type {BurstLockExtra} */ extra = {}) => {
    if (!(duration > 0)) { reset(); return null; }
    return (made = battle.addBuff(target, { key: `${el}Burst`, duration, visible: true, onExpire: end, onRemove: end, ...extra, flags: { burstLock: true, ...(extra.flags || {}) } }));
  };
  const enemy = target.side === 'enemy';
  const c = enemy ? cfg.enemy : cfg.ally;
  if (el === 'burn') {
    lock(c.duration, { mods: { resFlat: -c.resDown } });
    if (enemy) hit(c.elemDamage, 'elemental'); else hit(c.damage, c.type);
  } else if (el === 'neural') {
    // PRTS 元素: the status first ("立刻获得等时长的眩晕" / "获得3层麻痹"), then the hit
    lock(c.duration);
    if (enemy) {
      battle.applyStatus(target, 'palsy', { value: c.palsy, source });
      if (target.alive) hit(c.elemDamage, 'elemental');
    } else {
      battle.applyStatus(target, 'stun', { duration: c.stun, source, force: true });
      if (target.alive) hit(c.damage, c.type);
    }
  } else if (el === 'apoptosis') {
    if (enemy) {
      // 50 % 虚弱, 800 元素伤害 per second; each second the 虚弱 loses 50 % × 1 s ÷ 总持续时间 (PRTS 元素 「剩余时间 ÷ 总持续时间」;
      // the template's `atk_divid`).
      // The 虚弱 is the client's buff `attr_down[atk]` (template ep_break_dark[ratio_atk] makes it anew each second, its
      // priority the cut's): in the override group of the operators' 虚弱, where only the strongest is on
      // (buffs.js ATK_DOWN)
      const weak = (/** @type {number} */ seconds) => {
        const cut = c.weaken * Math.max(0, c.duration - seconds) / c.duration;
        return { mods: { atkMul: 1 - cut }, groupPrio: autoPriority(cut) };
      };
      let n = 0;
      lock(c.duration, {
        ...weak(0), group: ATK_DOWN, interval: 1,
        onTick: (/** @type {{ buff: Buff }} */ { buff }) => {
          Object.assign(buff, weak(++n));
          target.markDirty();
          hit(c.elemDps, 'elemental');
        },
      });
    } else {
      // 15 s of 阻回 ("停止并阻止任意形式的技力回复": noSp) + 静默 (no skill activation), −1 SP and 100 arts damage per second.
      // The loss is of the official 技力 (Skill.spTotal: the stored charges × cost + the SP towards the next) — PRTS 技能
      // 可充能 "当持有者的技力流失时，充能次数也会实时降低": taking it from the partial bar alone left a full skill every
      // charge it had (a one-charge skill stayed ready through the burst; PR #262). setSpTotal rebuilds the charges
      // silently (no spGain) and leaves a running timed skill alone, whose SP was spent at its cast: the client takes the
      // loss then too (`Entity.DoApplyModifier`: the skill's SP_RECOVER_STOPPED blocks increases only), from the SP left
      // — 0 for a one-charge skill — and never from the skill's own duration (its ability timer); docs/rules/sim.md.
      lock(c.duration, {
        flags: { silence: true, noSp: true }, interval: 1,
        onTick: () => {
          const sk = target.skill;
          if (sk && !sk.noSkill && sk.kind !== 'passive' && !(sk.active && sk.isTimed) && sk.spTotal > 0) sk.setSpTotal(Math.max(0, sk.spTotal - c.spLossPerSec));
          hit(c.dps, c.dpsType);
        },
      });
    }
  } else if (el === 'erosion') {
    // the permanent DEF cut lands first, then the hit; both sides then have their cooldown (operators 10 s, enemies 8 s)
    lock(c.duration);
    battle.addBuff(target, { key: 'erosionDown', refresh: 'stack', stacks: 1, maxStacks: 1e6, mods: { defFlat: -c.defDown }, visible: true });
    if (enemy) hit(c.elemDamage, 'elemental'); else hit(c.damage, c.type);
  } else if (el === 'rampage' && enemy) {
    // 狂躁 on an enemy (constants.js ELEMENT.rampage): ASPD + for the burst, and the n-th second's 元素伤害 is
    // base + n × step (160 + 130·n: 290 … 2110 at the 15th, the term's 「最多2110」)
    let n = 0;
    lock(c.duration, { mods: { aspd: c.aspd }, interval: 1, onTick: () => { n += 1; hit(c.dpsBase + c.dpsStep * n, 'elemental'); } });
  } else if (el === 'rampage') {
    rampageAlly(battle, target, c, lock, hit, end);
  }
  // its recovery tween starts now, after the effects (header: an inner burst's tween comes first)
  if (made && target.buffs.includes(made)) {
    const list = TWEENS.get(target) ?? [];
    for (let i = list.length; i--;) if (!target.buffs.includes(/** @type {Buff} */ (list[i]))) list.splice(i, 1);
    list.push(made);
    TWEENS.set(target, list);
  }
}

/**
 * `fn(unit)` once for each ability of a unit's that `FilterAbilityFamily` ATTACK_OR_SKILL lets through (ON_ABILITY_SPELL_ON with a
 * mark of the ability's start): an attack, a heal included, whatever it hits and however often it strikes, or the cast of a skill —
 * one that goes out as the unit's attack is that one ability. The hooks, for a listener that ends before the battle does.
 * @param {Battle} battle @param {(u: Unit) => void} fn @param {{ owner?: object }} [opts]
 */
export function onAttackOrSkill(battle, fn, opts) {
  return [
    battle.on('attack', (/** @type {{ attacker: Unit, spell?: number }} */ { attacker: u, spell }) => { if (!(Number(spell) > 0) && !u.atkCastSkill) fn(u); }, opts),
    battle.on('skillCast', (/** @type {{ unit: Unit }} */ { unit }) => fn(unit), opts),
  ];
}

/**
 * 狂躁 on an operator / summon / device (CN ep_break_anger_char, constants.js ELEMENT.rampage.ally): ASPD + for the
 * burst; every second (the first one a second in) 无来源 true damage of `value`; each attack or skill ability the unit
 * casts during the burst adds `dpsAdd` while `value` < `dpsMax` — once per ability (ON_ABILITY_SPELL_ON behind the
 * derived [mark] buff, which ON_ABILITY_START clears): one `attack` event per attack ability (a later spell of the
 * same ability, `spell` > 0, is not a new one) and one per skill ability's cast ('skillCast'; a cast that goes out as the
 * unit's attack is that one ability — its `attack` event is not counted again). The counters live only while the burst runs (owner-held hooks).
 * @param {Battle} battle @param {Unit} target @param {typeof ELEMENT.rampage.ally} c
 * @param {(duration: number, extra?: BurstLockExtra) => Buff | null} lock
 * @param {(amount: number, type: string) => unknown} hit @param {() => void} end the lock's end (gauges reset, hook)
 */
function rampageAlly(battle, target, c, lock, hit, end) {
  const own = {};
  const st = { value: c.dps };
  const done = () => { battle.offOwner(own); end(); };
  const buff = lock(c.duration, { mods: { aspd: c.aspd }, interval: 1, data: st, onTick: () => { hit(st.value, c.dpsType); }, onExpire: done, onRemove: done });
  if (!buff) return;
  const count = () => {
    if (!target.alive || !target.buffs.includes(buff)) { battle.offOwner(own); return; }
    if (st.value < c.dpsMax) st.value += c.dpsAdd;
  };
  onAttackOrSkill(battle, (u) => { if (u === target) count(); }, { owner: own });
}

/**
 * Add `n` 麻痹 stacks (at most PALSY_MAX).
 * @param {number} n
 */
export function palsyBuff(n) {
  const stacks = Math.max(1, Math.min(PALSY_MAX, Math.floor(Number.isFinite(n) ? n : 1)));
  return { key: 'palsy', refresh: 'stack', stacks, maxStacks: PALSY_MAX, visible: true, status: 'palsy' };
}

/**
 * Element healing (e.g. wandermedic "回复元素损伤"): lowers element `el`, or — without `el` — EVERY element type, each
 * by `amount` on its own (PRTS 菲莱 备注: clearing = "一次等同于自身最大元素值（通常为1000）的全类型元素损伤治疗").
 * Returns the total removed. Nothing recovers during a burst cooldown ("爆发冷却状态下，单位所有类型的元素值均无法损失、
 * 无法被其他手段回复").
 * @param {Unit | null} target @param {number} amount @param {string | null} [el]
 */
export function reduceElement(target, amount, el = null) {
  let removed = 0;
  if (!target || !target.elem || burstLocked(target) || !(amount > 0)) return 0;
  const els = el ? [el] : Object.keys(target.elem);
  for (const k of els) {
    const take = Math.min(target.elem[k] || 0, amount);
    if (take > 0) { target.elem[k] -= take; removed += take; }
  }
  return removed;
}

/**
 * Heal pipeline. Returns the HP actually restored. The client has one flag, HEAL_FREE (禁疗): 埃斯特尔's 「不再成为其他角色的治疗目标」 is
 * it too. `noHeal` stops heals from others (`self` heals pass) unless the heal ignores it (`ignoreHealFree`); `healFree` (禁疗,
 * PRTS 异常效果 HEAL_FREE "受到的治疗量变为0") stops the unit's own too — except an HP-regeneration attribute (`regen`:
 * "增减生命回复速度或生命回复速度（百分比）属性的效果不会被识别为治疗类能力") and a heal that ignores it (`ignoreHealFree`:
 * 史尔特尔 S3's start heal, PRTS "无视禁疗"). `noEvent`: no `heal` hook at all — a client heal node with `_skipModifierEvent`
 * (休眠子裔's HealViaMaxHpRatio), which fires no modifier event for the heal-counting graphs (有限加速器).
 * A heal that 禁疗 refuses fires 'voidHeal' instead (not with `noEvent`): the healer's output graphs still count it.
 * A `regen` tick (Battle status: the unit's own 生命回复速度, `s.hpRegen` — 吟游者 / 调香师 / 瑕光 S2 / 铃兰 S3 / 锡人 add to it
 * with an hpRegen buff, PRTS 备注 "不受治疗加成和禁疗影响") is no 治疗: no 治疗加成 scales it — neither the healing
 * multipliers nor a `heal` handler (handlers still see it, with `opts.regen`; a change they make to its amount is
 * ignored).
 * A healer whose profile names the target in `healThrough(healer, target)` heals it through its 禁疗 — the `noHeal` flag
 * a summon's 禁疗 sets and the flag `healFree` (never a profile's `noHeal`, 无法被友方治疗: nothing passes that): 凯尔希 on her Mon3tr (PRTS
 * Mon3tr(凯尔希的召唤物) "持有禁疗（可被凯尔希…无视）"; her heal selection takes it too, Battle.injuredAlliesInKeys).
 * @param {Battle} battle @param {Unit | null} source @param {Unit | null} target @param {number} amount
 * @param {object} [optsIn] the HealOpts above
 */
export function heal(battle, source, target, amount, optsIn = {}) {
  const opts = /** @type {HealOpts} */ (optsIn);
  if (!target || !target.alive || target.removed || !target.deployed || target.bossPool) return 0;
  const self = source === target || !!opts.self;
  const through = !!(source && source.profile && typeof source.profile.healThrough === 'function' && source.profile.healThrough(source, target));
  const regen = !!opts.regen;
  if ((!self && ((target.s.flags.noHeal && !through && !opts.ignoreHealFree) || (target.profile && target.profile.noHeal)))
    || (target.s.flags.healFree && !regen && !opts.ignoreHealFree && !through)) {
    // The client cancels a heal on a HEAL_FREE target in the target's Entity.OnTakeHeal, after Entity.ApplyModifier ran
    // the healer's ON_OUTPUT_MODIFIER (有限加速器 counts it): hook 'voidHeal'. Not for a 孤立 target (`noHeal` with
    // `isolated`): no ally selector takes it, so no heal is made (rules/sim.md 「무적·수면 대상에게 간 피해의 계산」)
    if (source && battle._hooks.voidHeal && !opts.noEvent && !target.s.flags.isolated) battle.emit('voidHeal', { source, target, amount: 0, opts });
    return 0;
  }
  let amt = regen ? amount : amount * (source && source.s ? source.s.healingDealtMul : 1) * target.s.healingTakenMul;
  if (!(amt > 0) || !Number.isFinite(amt)) return 0;
  if (battle._hooks.heal && !opts.noEvent) {
    const ctx = { source, target, amount: amt, opts };
    battle.emit('heal', ctx);
    if (!regen) amt = Number.isFinite(ctx.amount) ? Math.max(0, ctx.amount) : 0;
    // a handler may have killed / retreated the target: healing a dead unit would leave it "dead with hp > 0"
    if (!target.alive || !target.deployed) return 0;
  }
  const max = target.s.maxHp;
  const actual = Math.max(0, Math.min(amt, max - target.hp));
  target.hp = Math.min(max, target.hp + actual);
  if (opts.overheal && amt > actual) {
    // overheal becomes a shield (capped at max HP) so hp stays within [0, maxHp]
    const cur = /** @type {Buff | null} */ (target.findBuff('overheal'));
    const val = Math.min(max, (cur ? cur.shield : 0) + (amt - actual));
    battle.addBuff(target, { key: 'overheal', shield: val, duration: opts.overhealDuration ?? Infinity });
  }
  if (source) {
    source.stats.heal += actual;
    if (source.side === 'ally' && source.ownerId != null) { const pp = battle._pp(source.ownerId); if (pp) pp.healingDone += actual; }
  }
  // + the healer (null without one): the renderer plays a heal shot's hit effects on its ally by it
  // (2026-10-24) + its effect moments (fxField: a kit's `moment` key, owned by the healer)
  // + `cont` 1 (6th field): a heal of a heal ability with `_isCont` (opts.cont, ai.js doHeal), flagged IS_CONTINUOUS — the
  // client sounds no common heal sound for it (Entity.OnAppliedModifier; docs/rules/audio.md 「선발 소리 뱅크 커버리지」)
  if (actual >= 0.5 && !opts.silent) {
    const fx = fxField(opts.moment, source);
    const ev = ['heal', target.id, Math.round(actual), source ? source.id : null];
    if (fx || opts.cont || opts.k != null || opts.attackId) ev.push(fx ?? null);
    if (opts.cont || opts.k != null || opts.attackId) ev.push(opts.cont ? 1 : 0);
    if (opts.k != null || opts.attackId) ev.push(opts.k ?? null);   // the sounds this heal itself makes (SoundKeys)
    if (opts.attackId) ev.push(opts.attackId);   // the heal attack it is of (its 'atk' events' 12th field)
    battle._ev(ev);
  }
  battle._buffCheck(target);   // OnAppliedModifier
  battle._buffCheck(source);   // the healer's OnAfterOutputHeal
  return actual;
}
