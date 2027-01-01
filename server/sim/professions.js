// server/sim/professions.js — default combat behaviour per profession / subProfessionId (DESIGN §5.6 traits).
//
// A *profile* describes how a unit attacks. It is resolved once per unit:
//   PROFESSION_DEFAULTS[profession] → SUB[subProfessionId] → trait-text / trait-blackboard tunables (TUNE[sub]) →
//   data fields (dmgType/attackKind/projectile/canHitFly/targetPriority from data/chess.json) → kit.trait overrides.
// Profile fields:
//   attack 'melee'|'ranged'   dmgType 'phys'|'arts'|'true'|'heal'|'none'
//   projectile 'none'|'beam'|'arrow'|'bolt'|'bomb'|'lob'|'orb'|'drone'|'boomerang' ('beam': an instant hit drawn as a
//                             line; 'boomerang': out to the target and back to the thrower, ai.js throwBoomerang)
//                             boomerang bool (回环射手: keeps 'boomerang')
//   canHitFly bool            maxTargets n (≥1)          hitAllBlocked bool ("同时攻击阻挡的所有敌人": up to the block count of
//                             targets, blocked ones first — ai.js targetCount)
//   allInRange bool (every enemy on the range at once)   splashRadius tiles (around the struck target)
//   rangeTiles bool (its range lists the units standing on its tiles, not those whose collider overlaps them — Battle.enemiesInKeys)
//   hitLater (battle, unit, target) => seconds (this target is struck that long after the strike, as a later spell — ai.js strikeAll)
//   rangeAoe bool (a 锁定攻击范围 AoE without a projectile — SUB table or kit trait, applied by resolveProfile after
//                  every override: allInRange + instant 'beam' hits on a ranged profile; only selectable enemies are
//                  struck — a stealthed one is not, unless revealed or blocked; PRTS 作战机制 §AOE伤害判定)
//   splashScale (× damage for splash victims)
//   splashBlocked bool (the splash takes the enemies the unit blocks too, wherever they stand)
//   splashOthersOnly bool     groundOnly bool            hits n (damage instances per attack)
//   chain {count, falloff, radius, sluggish}              heal {mode:'single'|'multi'|'chain', count, falloff, farMul, elementHealRatio,
//                                                               scaleOn(battle, unit, target) → {hp, ep} (× that heal's HP / element recovery)}
//   priority 'fly'|'lowDef'|'ranged'|'lowestHp'|'highestHp'|'nearest'|'farthest'|'notBurst'|null
//   noAttack bool (never attacks)   noAttackUnlessSkill bool (attacks only while its skill is active)
//   noHeal bool (cannot be healed by others)   blockFly bool   onHitStatus {key, duration | (target) → s, value} (on the main
//                   target before its damage: the client's `_activeBuffs`)   outputWeaken {duration, value} (underminer module)
//   alliesToo bool (the attack also selects the allies of its range, after the enemies — ai.js acquireTargets; a
//                   kit's skill attack: “暴躁铁皮” S1)
//   dmgMul(battle, unit, target) → number (the scale of the attack ability itself: its own hits only — 领主's ranged ×0.8)
//   calcMul(battle, unit, target) → number (an attack multiplier of the unit's damage calculation, the client's buff with
//                     ON_CALCULATE_DAMAGE AtkScaleUp and no filter of the damage: every damage calculated from the unit on that
//                     enemy, an item's or a bond's added one too — battle/players.js _setupUnit; docs/rules/sim.md 「공격 배율과 피해 배율」)
//   afterHit(battle, unit, target, {dealt,x,y})
//   afterHeal(battle, unit, target, {amount}) (a heal attack's heal has reached `target`, its own chain done — Mon3tr)
//   funnelMul(battle, unit, target, info) → number (drone ramp, separate from the caster's attack multiplier, read as each
//                     attached drone is cast — ai.js droneShots. info: the
//                     hit's { isSkill, index, attackId } as hitsFn — `index` = the target's place in the attack)
//   funnelK the sound of its attached drone's own hit (its projectile's HIT bank, an `sfx.kit` key — damage.js SoundKeys; a
//     skill whose mode has another drone names its own, null for none): the 'dmg' event's 10th field
//   strikeK the sounds each of its strikes starts beside the attack's cues (蕾缪安's attack-end buff): the 'atk' event's 9th
//   swingK  the ones its swing starts with (维什戴尔 S3's mark on the target): the 'swing' event's 11th
//   hitK    the one its shot makes on the unit it was aimed at (洛洛 S2's buff there), beside the impact: the 'dmg' 10th
//   healK   the ones its heal makes on each unit it heals (结城理 S1): the 'heal' event's 7th (a value only)
//   deployK the ones it enters the field with beside its deploy sound (黑键's passive): the 'deploy' event's 5th
//   storeK  the ones a 秘术师's store starts as its cast starts (深靛): the fx 'mysticStore' `k`
//   endK    one key its attack ability's end sounds (ON_ABILITY_END, 送葬人 S2's reload): on the 'swing' event with the cast's length (cut sooner: 'swingCut')
//     (each a value or a function (battle, unit, prof) → value | null, asked at that moment — damage.js soundsOf)
//   strike0 n (a later spell's shot sent as an attack of its own: its hits are numbered from n — the 'dmg' event's strike —,
//                     so the view gives them that spell's hit effects: 至简 S2)
//   funnelOnce true (the drones of one attack share one step of the ramp: 荒芜拉普兰德's MultiFunnelTrait
//                     `_normalAttackMultiFunnelsButSingleAbility`)
//   canAttack(battle, unit) → bool             afterAttack(battle, unit, targets)
//   attackTurn(battle, unit) → AttackTurn | null (the ability the unit's attack group casts this turn instead of its attack,
//                             with or without an enemy: ai.js startTurn — 琳琅诗怀雅 S1's heal, S2's bomb)
//   noTargetTurn(battle, unit) → AttackTurn | null (the child of the unit's attack group that takes the turn when the attack
//                             finds no target, the unit staying in its attack state: ai.js startTurn — 遥's ShieldOnly bubble,
//                             丰川祥子's RangedAlways note)
//   skipEnemy(enemy, unit) → bool (an enemy the unit never selects — targeting.js canTargetEnemy; 嵯峨 "不攻击重伤单位")
//   healThrough(healer, ally) → bool (a healer that selects and heals that ally through its 禁疗 — Battle
//                             injuredAlliesInKeys, damage.js heal; 凯尔希 on her Mon3tr)
//   hitsFn(battle, unit, info) → n (info: the hit's { isSkill, index, attackId, energy })
//   hitDmgMul n (伤害倍率 of each of the `hits` instances on the main target: DamageInfo `mul`, applied after DEF / RES
//                and the damage multipliers, not 攻击倍率 — a 频次 enemy still loses 1 per instance; the instances after
//                the first carry `noSp`, no 受击回复: 砾's two 50 % hits, PRTS 砾 特性备注 — ai.js resolveHit)
//   install(battle, unit) — per-unit hooks, called once at setup
//   storeEnergy(battle, unit) → bool / releaseEnergy(battle, unit) → n (秘术师: the attack check found no valid target ⇒
//                             store one energy, false when full; the energies leaving with an attack — installMystic)
//   dollNoAttack bool (傀儡师: its <替身> makes no normal attack and casts no skill — 归溟幽灵鲨, kit trait)
//   dollMods mods | null (傀儡师: the attribute items of its <替身> mode's own buff — 风丸, 归溟幽灵鲨, kit trait)
//   dollHitsFly bool (傀儡师: its <替身> state targets flyers — 风丸, kit trait; read by targeting.js canTargetEnemy)
//   dollRangeGrid grid | null (傀儡师: the <替身> mode's attack range, the trait's own when its blackboard flags
//                   talent_override_rangeid_flag — 风丸; TUNE.dollkeeper, installDollkeeper)
//   tb — the unit's trait blackboard (data `trait.bb`), used for tunables (module upgrades included on elites)
// Behaviour per subprofession is documented in docs/SIM.md §Professions. Front / side tests use the unit's direction
// (`dir`, sim/dir.js): offsets are compared in its facing-RIGHT frame.

import { toLocal, frontOf } from './dir.js';
import { isHpLoss, soundsOf } from './damage.js';
import { absoluteRangeKeys } from './targeting.js';
import { bodyKeys, bodyInRange, bodyInRangeTile } from './body.js';
import { COLS, CHAIN_RADIUS, FATAL_PRIO } from './constants.js';
import { shotRadius } from './projectiles.js';
import { numOr as num } from '../../shared/values.js';
import { DOLL_SWITCH } from '../../shared/constants.js';
import { SUBPROF_ATTACK } from '../../shared/subprofessions.js';
/** @import { Battle } from './Battle.js' */
/** @import { Unit, ProfessionState } from './units.js' */
/** @import { HitEv, DamagedEv } from './content/support/index.js' */
/** @import { Buff } from './battle/status.js' */

/**
 * The hit a profile callback is told about (ai.js resolveHit / performAttack): its { isSkill, index, attackId } and, for
 * a 秘术师, the energies that leave with it; `afterHit` also gets { dealt, x, y } and the profile the shot was fired with.
 * @typedef {{ isSkill?: boolean, index?: number, attackId?: number, energy?: number, dealt?: number, x?: number, y?: number,
 *   profile?: Profile, [key: string]: unknown }} HitInfo
 */

/**
 * @typedef {import('./damage.js').SoundKeys | null | ((battle: Battle, unit: Unit, prof: Profile) => import('./damage.js').SoundKeys | null)} ProfileSounds
 * An attack profile (the fields above; a kit's trait adds its own): the callbacks the profession tables give are typed,
 * the rest is read field by field.
 * @typedef {{
 *   [key: string]: any, // any: a kit's trait adds fields of its own, read field by field across ai.js / targeting.js / the kits
 *   install?(battle: Battle, unit: ProfiledUnit): void,
 *   dmgMul?(battle: Battle, unit: ProfiledUnit, target: Unit): number,
 *   calcMul?(battle: Battle, unit: ProfiledUnit, target: Unit): number,
 *   afterHit?(battle: Battle, unit: ProfiledUnit, target: Unit, info: HitInfo & { dealt: number, x: number, y: number }): void,
 *   canAttack?(battle: Battle, unit: ProfiledUnit): boolean,
 *   attackTurn?(battle: Battle, unit: ProfiledUnit): import('./units.js').AttackTurn | null,
 *   noTargetTurn?(battle: Battle, unit: ProfiledUnit): import('./units.js').AttackTurn | null,
 *   afterAttack?(battle: Battle, unit: ProfiledUnit, targets?: Unit[], at?: { x: number, y: number }): void,
 *   funnelMul?(battle: Battle, unit: ProfiledUnit, target: Unit, info?: HitInfo): number,
 *   storeEnergy?(battle: Battle, unit: ProfiledUnit): boolean, storeK?: ProfileSounds, endK?: string,
 *   releaseEnergy?(battle: Battle, unit: ProfiledUnit): number,
 *   hitsFn?(battle: Battle, unit: ProfiledUnit, info?: HitInfo): number,
 *   funnelK?: import('./damage.js').SoundKeys | null,
 *   ownSpell?: { bb: Record<string, number> | null, cast(battle: Battle, e: Unit, target: Unit | null, at: { x: number, y: number }, i: number): void } | null,
 *   strikeK?: ProfileSounds, swingK?: ProfileSounds, hitK?: ProfileSounds, deployK?: ProfileSounds,
 *   healK?: import('./damage.js').SoundKeys | null,
 * }} Profile
 * A unit whose profile is resolved (battle/players.js _setupUnit): what the install helpers and the profile callbacks
 * get. An install helper that sets its own `trait` fields first takes the unit with them set (`LibratorUnit` …).
 * @typedef {Unit & { profile: Profile }} ProfiledUnit
 * @typedef {ProfiledUnit & { trait: ProfessionState & { ramp: number, rampBuff?: () => void } }} LibratorUnit
 * @typedef {ProfiledUnit & { trait: ProfessionState & { ammo: number, reloading: boolean, reloadCd: number } }} HunterUnit
 * A trait blackboard (`def.traitBb`, data `trait.bb`).
 * @typedef {Record<string, unknown>} TraitBb
 */

/** @param {Profile} o @returns {Readonly<Profile>} */
const P = (o) => Object.freeze(o);

/** @type {Readonly<Record<string, Readonly<Profile>>>} */
const PROFESSION_DEFAULTS = Object.freeze({
  SNIPER: P({ attack: 'ranged', dmgType: 'phys', projectile: 'arrow', canHitFly: true }),
  CASTER: P({ attack: 'ranged', dmgType: 'arts', projectile: 'bolt', canHitFly: true }),
  MEDIC: P({ attack: 'ranged', dmgType: 'heal', projectile: 'orb', canHitFly: true, heal: { mode: 'single' } }),
  SUPPORT: P({ attack: 'ranged', dmgType: 'arts', projectile: 'bolt', canHitFly: true }),
  TANK: P({ attack: 'melee', dmgType: 'phys', projectile: 'none', canHitFly: false }),
  WARRIOR: P({ attack: 'melee', dmgType: 'phys', projectile: 'none', canHitFly: false }),
  PIONEER: P({ attack: 'melee', dmgType: 'phys', projectile: 'none', canHitFly: false }),
  SPECIAL: P({ attack: 'melee', dmgType: 'phys', projectile: 'none', canHitFly: false }),
  TOKEN: P({ attack: 'melee', dmgType: 'phys', projectile: 'none', canHitFly: false }),
});

// --------------------------------------------------------------------------------------------------------------
// install helpers (per-unit hooks). All use engine helpers only; tunables come from unit.profile.

/**
 * 武者 (musha) trait "每次攻击到敌人后回复自身N生命" (bb value) with the branch rules of PRTS 分支特性信息 武者: "特性治疗于干员每次
 * 输出伤害时触发（不局限于攻击）" and "常态持有禁疗；通过自身特性/天赋/技能产生的作用于自身的治疗效果会无视自身的禁疗". The official
 * trait buffs (buff_template_data `utage_trait`, `helage_trait`, `zuole_trait`) fire on ON_OUTPUT_DAMAGE: one heal per damage
 * instance the unit deals to an enemy — every hit of a normal attack (the second hit of a double strike, a splash or
 * chain victim) and every skill / item / bond damage instance credited to it — a dodged or 无敌-cancelled one too: the
 * source's ON_OUTPUT_DAMAGE runs before the target can cancel (its 'voidHit'; rules/sim.md 「무적·수면 대상에게 간 피해의 계산」).
 * Not a 流失 (no damage dealt), not an element 损伤 (a gauge fill, no HP damage — as 咒愈师), not a buff-made damage
 * (talent / DoT tags: attackType BUFF — [ASSUMED] as before; only 隐德来希's template filters it and no 武者 kit deals such
 * damage). The heal ignores 禁疗 (`ignoreHealFree`: an abnormal flag is one switch whoever set it — PRTS 异常效果).
 */
/** @param {Battle} battle @param {ProfiledUnit} unit */
const installMushaHeal = (battle, unit) => {
  /** @param {DamagedEv | HitEv} c @param {string} type */
  const heal = (c, type) => {
    if (c.source !== unit || !unit.alive || !c.target || c.target.side !== 'enemy') return;
    const dmg = c.dmg;
    if (!dmg || isHpLoss(dmg) || type === 'element') return;
    const tags = dmg.tags || [];
    if (tags.includes('talent') || tags.includes('dot') || tags.includes('periodic')) return;
    battle.heal(unit, unit, unit.profile.selfHeal ?? 50, { self: true, ignoreHealFree: true });
  };
  battle.on('damaged', (c) => heal(c, c.type), { owner: unit, priority: -10 });
  battle.on('voidHit', (c) => heal(c, c.dmg.type), { owner: unit, priority: -10 });
};

/**
 * 收割者 (reaper) self-heal ("每次攻击到敌人回复自身50生命，最大生效数等于阻挡数"). Normal attacks arrive as one 'attack' event
 * whose `targets` are every enemy hit.
 *
 * The official trait is a buff ON the operator that fires on ON_OUTPUT_DAMAGE — buff_template_data `etlchi_trait`,
 * `excu2_trait` react to any damage the unit outputs, and 隐德来希's filters the attackType BUFF out (damage produced by a
 * buff/talent — e.g. her own 萃血 DoT). So skill damage heals too: 隐德来希's S2 blood sickles restore her life although the
 * skill stops her attacks (`attack: { noAttack: true }`) — the sickle's AOEDamage nodes are attackType NORMAL and PRTS 备注
 * says "伤害来源始终视为隐德来希". Every such hit arrives as one 'damaged' event per enemy, so the reaper cap ("最大生效数") is
 * applied per instant here: the official `[heal_fake]` window is 0.05 s and its stack count is the block number
 * (`SetStackCountViaBlockNum`; PRTS 分支特性信息 收割者 "触发后的0.05s内最多只能累加等于自身阻挡数的治疗次数"). [ASSUMED] the sim uses
 * the same `battle.time` as its window, so simultaneous hits (both 血镰, an AoE) share the block-count cap; a normal attack
 * has its own event and its own cap, as before. Like the 武者's, the heal ignores 禁疗 (PRTS 分支特性信息 收割者 "通过自身特性/
 * 天赋/技能产生的作用于自身的治疗效果会无视自身的禁疗").
 */
/** @param {Battle} battle @param {ProfiledUnit} unit */
const installReaperHeal = (battle, unit) => {
  // moment 'trait': the trait heal's effect moment (render/fx/kitofficial.js `hit`: 休谟斯's humus_trait[heal][effect])
  const heal = (/** @type {number} */ n) => { if (n > 0 && unit.alive) battle.heal(unit, unit, (unit.profile.selfHeal ?? 50) * n, { self: true, ignoreHealFree: true, moment: 'trait' }); };
  battle.on('attack', (ctx) => {
    if (ctx.attacker !== unit || !unit.alive) return;
    heal(Math.min(ctx.targets.length, Math.max(1, unit.s.blockCnt)));
  }, { owner: unit, priority: -10 });
  battle.on('damaged', (c) => {
    if (c.source !== unit || !unit.alive || !c.target || c.target.side !== 'enemy') return;
    const dmg = c.dmg;
    if (!dmg || dmg.isAttack || isHpLoss(dmg)) return; // normal attacks: the 'attack' hook; a 流失 is not damage dealt
    const tags = dmg.tags || [];
    if (tags.includes('talent') || tags.includes('dot') || tags.includes('periodic')) return; // attackType BUFF
    const mem = unit.mem;
    if (mem.selfHealAt !== battle.time) { mem.selfHealAt = battle.time; mem.selfHealN = 0; }
    if (mem.selfHealN >= Math.max(1, unit.s.blockCnt)) return;
    mem.selfHealN++;
    heal(1);
  }, { owner: unit, priority: -10 });
};

/**
 * 咒愈师 (incantationmedic) trait "攻击造成法术伤害，攻击敌人时为攻击范围内一名友方干员治疗相当于50%伤害的生命值".
 *
 * The official trait is a buff ON the operator that fires on ON_AFTER_OUTPUT_DAMAGE — buff_template_data `vendla_tr`,
 * `reed2_tr` and `titi_tr` all are (`IsDamage` → `AssignDamageValueToBlackboard` → heal through an ability selector),
 * i.e. the heal follows EVERY damage the operator deals, not only a normal attack. The 咒愈师 skills that damage without
 * an attack say so themselves: 焰影苇草 S2 "每1.5秒对一名敌人造成…法术伤害并仅对该干员触发焰影苇草特性", 刺玫 S2
 * "…造成攻击力20%的法术伤害并仅对该角色触发刺玫特性" — the official text only makes sense if damage (not an attack)
 * triggers the trait.
 *
 * The sim used to heal from the attack path only (`profile.afterHit`, ai.js), so 缇缇's per-second 凝固的时光 ticks and
 * every other non-attack damage healed nothing. A damage instance may name the one ally it triggers for
 * (`DamageInfo.traitAlly`, the skills' "仅对该角色/干员触发特性"): the heal then goes to that operator instead of the
 * lowest-HP ally in range.
 */
/** @param {Battle} battle @param {ProfiledUnit} unit */
const installIncantation = (battle, unit) => {
  battle.on('damaged', (c) => {
    const t = c.target;
    if (c.source !== unit || !unit.alive || !t || t.side !== 'enemy' || !(c.amount > 0)) return;
    // a gauge fill (元素损伤) removes no HP and is not "伤害" for the heal; a 流失 is not damage dealt either
    if (c.type === 'element' || c.type === 'elemental') return;
    const ally = (c.dmg && c.dmg.traitAlly) || battle.lowestHpAllyInRange(unit);
    // moment 'trait': the trait heal's effect moment (render/fx/kitofficial.js `hit`: 焰影苇草's reed2_tr_heal[effect])
    if (ally) battle.heal(unit, ally, c.amount * (unit.profile.healRatio ?? 0.5), { tags: ['incantation'], moment: 'trait' });
  }, { owner: unit });
};

/**
 * The 削弱者 module's ATK cut (`outputWeaken`): the client's buff output_attr_down[atk] (ON_OUTPUT_DAMAGE → attr_down[atk] on
 * the target), so every damage the operator deals gives it — skills and area hits too, a cancelled hit as well — before the
 * target loses HP. (docs/rules/sim.md 「타격의 버프는 그 피해보다 먼저 붙는다」)
 * @param {Battle} battle @param {ProfiledUnit} unit
 */
const installUnderminer = (battle, unit) => {
  battle.on('hit', ({ source, target, dmg }) => {
    const w = unit.profile.outputWeaken;
    if (!w || source !== unit || target.side !== 'enemy' || dmg.type === 'element') return;
    battle.applyStatus(target, 'weaken', { duration: w.duration, value: w.value, source: unit });
  }, { owner: unit, priority: -100, calc: true });
};

/** @param {Battle} battle @param {ProfiledUnit} unit */
const installHpDrain = (battle, unit) => {
  battle.every(1, () => {
    if (!unit.alive || !unit.deployed) return;
    const loss = unit.s.maxHp * (unit.profile.hpDrain ?? 0.03);
    // non-lethal: the drain never knocks the operator out on its own
    if (unit.hp - loss < 1) unit.hp = Math.min(unit.hp, 1);
    else battle.loseHp(unit, loss, { source: unit, silent: true });
  }, { owner: unit });
};

/** @param {Battle} battle @param {ProfiledUnit} unit */
const installMerchant = (battle, unit) => {
  const iv = unit.profile.merchantInterval ?? 3;
  const cost = unit.profile.merchantCost ?? 3;
  battle.every(iv, () => {
    if (!unit.alive || !unit.deployed) return;
    if (!battle.getPlayer(unit.ownerId)) return;
    // `merchantPay` { unit, cost, cancel }: content may change the payment or waive it (cancel)
    const ctx = battle.hasHook('merchantPay') ? battle.emit('merchantPay', { unit, cost, cancel: false }) : null;
    if (!unit.alive || !unit.deployed || (ctx && ctx.cancel)) return;
    const c = ctx && Number.isFinite(ctx.cost) ? Math.max(0, ctx.cost) : cost;
    if (battle.canPayDp(unit.ownerId, c)) {   // strong_tr CheckCost `_considerNegativeCost`
      battle.addDp(unit.ownerId, -c);
      if (c > 0) battle.headText(unit, 'cost', -c);   // strong_tr, nothin_tr, lmlee_tr …: `_forceToDisplayNegativeNumber`
    } else battle.retreat(unit, { reason: 'merchant', dying: false });
  }, { owner: unit });
};

/** @param {Battle} battle @param {ProfiledUnit} unit */
const installCharger = (battle, unit) => {
  battle.on('kill', (ctx) => {
    if (ctx.killer !== unit || ctx.victim.side !== 'enemy') return;
    const n = unit.profile.dpOnKill ?? 1;
    battle.addDp(unit.ownerId, n);
    battle.headText(unit, 'cost', n);   // kill_to_add_cost
  }, { owner: unit });
};

/**
 * 傀儡师 (dollkeeper) trait "受到致命伤时不撤退，切换成<替身>作战（替身阻挡数为0），持续20秒后自身再次替换<替身>" with the
 * branch rules of PRTS 分支特性信息 傀儡师: a lethal hit on the <本体> (one it survives with 不死 does not count: "受到足以致命的
 * 伤害且未持有不死的情况下") starts a switch animation — the trait is a talent buff, so it answers the hit before a
 * 坚固维式重锤 the operator carries, which is spent by the same hit (constants.js FATAL_PRIO) —, after which the operator fights as its <替身> for the
 * trait's 20 s (bb duration) holding 阻回; then it switches back the same way. A switch animation clears the operator's
 * Buffs and its 技力 and resets its HP to the max of the form it switches to; during one the operator holds 不死, 无敌, 阻回,
 * 禁疗, 孤立, 强制缴械 and is immune to 眩晕 / 冻结 / 睡眠 (official client: `ghost2_switchbegin` / `kazema_switchbegin` /
 * `makoto_switchbegin` ClearAllBuffs + InterruptCharacterSkill + OnRallyPointLikeReborn + ClearCharacterSp; the 替身's
 * `*_standin[switch]` buff SP_RECOVER_STOPPED). The buffs are cleared and the global buffs taken anew twice per switch —
 * as it starts (`*_switchbegin`) and as it ends (`*_switchend`: ClearAllBuffs + OnRallyPointLikeReborn + SwitchMode) —,
 * so four times from the lethal hit to the 本体 fighting again: Battle.clearAllBuffs, Battle.rejoinGlobalBuffs (hook
 * `rejoin`; docs/rules/sim.md 「인형사의 교대」).
 * The 替身 blocks nothing from the start of the switch to it until the switch back starts; a lethal hit on it knocks the
 * operator out. Content may switch the operator at once (hook `dollSwitch` { unit, reason, done }: 归溟幽灵鲨 S2 "技能结束
 * 后立刻切换为<替身>"). A kit's `dollNoAttack` profile flag (归溟幽灵鲨, PRTS 特性备注 "<替身>不进行普通攻击") disarms the 替身
 * and keeps it from casting — no rule could cast there anyway: the switch empties the 技力 and the 替身 recovers none
 * (above); 风丸's 替身 attacks (PRTS: "<替身>状态下可对空").
 * The form is the unit's model state (`unit.form` 'doll', snapshot.js unitInfo; fx 'substitute' / 'swap' / 'dollEnd' with
 * `form`, shared/protocol.js fxForm): the client draws the 替身 on the skeleton's *_B clips (render/units.js FORMS).
 * The 替身 is a mode of the same character (`*_switchend` SwitchMode, mode 1): its attack, defence and max HP are the
 * operator's own (공식 클라에서 확인 — nothing in the switch rewrites the attributes; 风丸's 纸偶 token is S2's summon only).
 * What the mode adds is the buff of its own talent, `*_standin[switch]`: the trait blackboard's `atk` / `max_hp` as
 * MULTIPLIER items (0 without a module; elite PUM-X ATK +15 %, 归溟幽灵鲨's PUM-Y max HP +20 %) for the 替身's time — a
 * kit's `dollMods` profile entry, put on as the mode comes (buff 'trait:standin') and taken off as the switch back starts.
 * A switch animation lasts DOLL_SWITCH = 2 s, also on a direct switch (`dollSwitch`): the client's switch is a sequence
 * ability (charpack CommonAbilities `kazema[switch2stand]` / `[switch2normal]`, `ghost2[…]` the same) — SwitchBegin puts on
 * the protection buff (`*_switchbegin`, INFINITY), then a death clip and a birth clip each last their clip (`_timeMode` 1,
 * `_maxAnimScale` 1: 风丸 Die_2 → Start_B, back Die_B → Born; 归溟幽灵鲨 Die → Start_B, back Die_B → Start_2, all 1 s), and
 * the birth step's `BuffAfterAffecting` puts on `*_switchend` once that clip has ended, which clears the protection and
 * switches the mode.
 * The 替身's attack range is the trait's own range when its blackboard sets `talent_override_rangeid_flag` (风丸 x-4, the 8
 * tiles around her; also 维荻, 双月, 若叶睦 in the official tables): official client `Character.GetModeRangeId` takes, after a
 * skill range, the rangeId of a talent valid in the current mode (`BasicTalent.CheckValidModeTalent`: its parent mode) whose
 * `GetOverrideAttackRangeID` reads that flag; the trait's parent mode is the 替身's, as the 本体 keeps its own range (1-1). It
 * comes with the mode, at the end of the switch animation, and goes at the end of the switch back or the knock-out
 * (profile `dollRangeGrid`, TUNE.dollkeeper). 无敌 is damage immunity only (as for every ally 无敌 here — PRTS's
 * "无法被不同阵营选中" is not modelled for it).
 */
export { DOLL_SWITCH };
const DOLL_SWITCH_IMMUNE = new Set(['stun', 'freeze', 'sleep']);

/** @param {Battle} battle @param {ProfiledUnit} unit */
const installDollkeeper = (battle, unit) => {
  // the 替身 mode's own buff (header: `*_standin[switch]`'s attribute items — a kit's `dollMods`)
  const standin = () => {
    const m = /** @type {Record<string, number> | null | undefined} */ (unit.profile.dollMods);
    if (m && Object.values(m).some((v) => v)) battle.addBuff(unit, { key: 'trait:standin', mods: { ...m }, tags: ['trait'] });
  };
  const at = (/** @type {Record<string, unknown>} */ extra) => ({ x: unit.x, y: unit.y, id: unit.id, ...extra });
  // the 替身 mode's range (header): put on as the mode comes, the 本体's grid put back as it goes — unless content changed
  // `unit.rangeGrid` meanwhile (then that grid stays)
  const dollGrid = unit.profile.dollRangeGrid ?? null;
  /** @type {ReadonlyArray<ReadonlyArray<number>> | undefined} */
  let ownGrid;
  let dollRanged = false;
  const dollRange = (/** @type {boolean} */ on) => {
    if (!dollGrid || on === dollRanged) return;
    dollRanged = on;
    if (on) { ownGrid = unit.rangeGrid; unit.rangeGrid = dollGrid; } else if (unit.rangeGrid === dollGrid) unit.rangeGrid = ownGrid;
    if (unit.deployed) battle.refreshRange(unit);
  };
  // a switch animation: "切换动画开始时会清除自身一切Buff" (header: the running skill, every timed buff and status — and
  // the global buffs anew, `*_switchbegin`'s node order: clear, interrupt, rejoin, then the 技力), then 2 s of 不死
  // (a 流失 ignores 无敌) 无敌 阻回 禁疗 孤立 强制缴械 and 眩晕 / 冻结 / 睡眠 immunity (beforeStatus below). "切换途中重设自身
  // 生命至最大值": the HP is set to the max at the start (enter / leave) and again when the switch ends, so she always
  // leaves it at full HP — a lethal 流失 inside the switch (无敌 does not stop it, 不死 holds it at 1 HP: a later 阿戈尔
  // devour mark on her) used to leave her the 替身's 20 s at 1 HP (community report #2)
  const startSwitch = () => {
    const sk = unit.skill;
    if (sk && sk.active && sk.kind !== 'passive') sk.end('substitute');
    battle.removeBuff(unit, 'trait:standin');
    battle.clearAllBuffs(unit);
    battle.rejoinGlobalBuffs(unit);
    // the 技力 is emptied (official client: `*_switchbegin` ClearCharacterSp, both ways)
    if (sk && !sk.noSkill && sk.kind !== 'passive') {
      sk.sp = 0;
      sk.charges = sk.spCost <= 0 ? sk.maxCharges : 0;
    }
    unit.trait.dollSwitching = true;
    const done = () => { unit.trait.dollSwitching = false; };
    const ended = () => {
      done();
      if (!unit.alive || !unit.deployed) return;
      // `*_switchend`: what the switch gathered ends, the global buffs anew, then the mode — its range and its own buff
      battle.clearAllBuffs(unit, ['trait:substitute']);
      battle.rejoinGlobalBuffs(unit);
      dollRange(!!unit.trait.doll);
      if (unit.trait.doll) standin();
      unit.markDirty();
      unit.hp = unit.s.maxHp;
    };
    battle.addBuff(unit, {
      key: 'trait:dollSwitching', duration: DOLL_SWITCH, onExpire: ended, onRemove: done,
      // noHeal refuses another unit's heal; healFree is 禁疗 (damage.js: a self-heal is 0 too, regen excepted). The
      // window still ends at full HP — onExpire writes it, it does not heal.
      flags: { undying: true, invulnerable: true, noSp: true, noHeal: true, healFree: true, isolated: true, disarm: true },
    });
  };
  // (the 替身's buff also ends as she leaves the field — battle/deploy.js _remove, after the `death` handlers: the
  // knock-out as the 替身 is the `death` handler's below, which reads the form and leaves this nothing to do)
  const leave = () => {
    if (!unit.trait.doll || !unit.alive) return;
    unit.trait.doll = false;
    unit.form = null;
    if (!unit.deployed) return;
    startSwitch();
    unit.markDirty();
    unit.hp = unit.s.maxHp;
    const fx = battle.fx('swap', at({ form: null }));
    if (battle.hasHook('dollSwap')) battle.emit('dollSwap', { unit, form: null, fx });
  };
  const enter = () => {
    if (unit.trait.doll || !unit.alive || !unit.deployed) return false;
    unit.trait.doll = true;
    startSwitch();
    const dur = DOLL_SWITCH + (unit.profile.dollDuration ?? 20);
    battle.addBuff(unit, {
      key: 'trait:substitute', duration: dur, visible: true, onExpire: leave, onRemove: leave,
      mods: { blockCnt: -99 },
      // 阻回 for the whole form; a 替身 that makes no normal attack casts no skill either (header)
      flags: { noSp: true, ...(unit.profile.dollNoAttack ? { disarm: true, silence: true } : null) },
    });
    battle.releaseBlocked(unit);
    unit.form = 'doll';
    unit.markDirty();
    unit.hp = unit.s.maxHp;
    // `dur`: until the switch back (the client times the 替身's closing clip with it)
    const fx = battle.fx('substitute', at({ form: 'doll', dur }));
    // `dollSwap` { unit, form, fx }: a switch started — to the 替身 ('doll') or back to the 本体 (null); not fired when she is
    // knocked out as the 替身 (不屈 rolls on both switches: PRTS 盟约记录 "切换<替身>与<本体>时"). `fx`: the switch's fx payload,
    // where the operator's kit puts the switch's sound keys (docs/rules/audio.md 「키트가 사건에 싣는 소리 키」)
    if (battle.hasHook('dollSwap')) battle.emit('dollSwap', { unit, form: 'doll', fx });
    return true;
  };
  battle.on('fatal', (ctx) => {
    if (ctx.unit !== unit || ctx.prevented) return;
    if (unit.trait.doll) return;   // the 替身 is knocked out
    ctx.prevented = enter();
  }, { owner: unit, priority: FATAL_PRIO.talent });
  battle.on('dollSwitch', (ctx) => { if (ctx.unit === unit && !ctx.done) ctx.done = enter(); }, { owner: unit });
  battle.on('beforeStatus', (ctx) => {
    if (ctx.target === unit && unit.trait.dollSwitching && DOLL_SWITCH_IMMUNE.has(ctx.status)) ctx.cancel = true;
  }, { owner: unit });
  battle.on('death', (ctx) => {
    if (ctx.unit !== unit) return;
    unit.trait.doll = false;
    unit.trait.dollSwitching = false;
    dollRange(false);
    // knocked out as the 替身: its death clip has played (the 'die' event came first); the redeploy is the 本体 again
    if (unit.form) { unit.form = null; battle.fx('dollEnd', at({ form: null })); }
  }, { owner: unit });
};

/** @param {Battle} battle @param {LibratorUnit} unit */
const installLibrator = (battle, unit) => {
  // ATK ramps linearly to +rampMax (bb atk, default +200 %) over rampTime s (bb max_stack_cnt, default 40) while
  // the skill is inactive; blocks nothing while inactive; everything resets when the skill ends.
  const rampMax = unit.profile.rampMax ?? 2;
  const rampTime = unit.profile.rampTime ?? 40;
  const rampInit = Math.min(rampMax, unit.profile.rampInit ?? 0); // golden module: "部署后获得+100%加成" (init_atk)
  const applyBlock = () => {
    if (unit.skill?.active) battle.removeBuff(unit, 'trait:libratorBlock');
    else { battle.addBuff(unit, { key: 'trait:libratorBlock', mods: { blockCnt: -99 } }); battle.releaseBlocked(unit); }
  };
  unit.trait.ramp = 0;
  // the client counts the ramp as mlynar_tr_atk stacks, one per second (max_stack_cnt): its effects come with the count —
  // from the first, from mid_stack_cnt and at max_stack_cnt (render/fxstatus.js STACK_FX)
  const rampBuff = () => {
    battle.addBuff(unit, { key: 'trait:libratorRamp', mods: { atkPct: unit.trait.ramp }, visible: true });
    const n = Math.round(unit.trait.ramp / (rampMax / rampTime));
    battle.fx('stacks', { x: unit.x, y: unit.y, id: unit.id, buff: 'trait:libratorRamp', n, max: rampTime, ...(unit.profile.rampMid > 0 ? { mid: unit.profile.rampMid } : {}) });
  };
  // a kit that keeps the ramp past the skill's end gives it back through this (司霆惊蛰 S1 while a charge remains: the status
  // and its stack count, so its marks stay as the client's do)
  unit.trait.rampBuff = rampBuff;
  battle.every(1, () => {
    if (!unit.alive || !unit.deployed || unit.skill?.active) return;
    const was = unit.trait.ramp;
    unit.trait.ramp = Math.min(rampMax, unit.trait.ramp + rampMax / rampTime);
    if (unit.trait.ramp !== was) rampBuff();
  }, { owner: unit });
  const applyRamp = () => {
    if (unit.trait.ramp > 0) rampBuff();
    else battle.removeBuff(unit, 'trait:libratorRamp');
  };
  battle.on('deploy', (ctx) => { if (ctx.unit === unit) { unit.trait.ramp = rampInit; applyRamp(); applyBlock(); } }, { owner: unit });
  // the skill's buff starts with an immediate block search (mlynar_s_cast ON_BUFF_START CharSearchBlockeeImmediate — 玛恩纳,
  // the mode's only 解放者): he blocks what stands at him at once, not at his ticker's next turn
  battle.on('skillStart', (ctx) => { if (ctx.unit === unit) { applyBlock(); battle.searchBlockeeImmediate(unit); } }, { owner: unit });
  battle.on('skillEnd', (ctx) => {
    if (ctx.unit !== unit) return;
    unit.trait.ramp = 0;
    applyRamp();
    applyBlock();
  }, { owner: unit });
};

/** @param {Battle} battle @param {ProfiledUnit} unit */
const installPhalanx = (battle, unit) => {
  const apply = () => {
    if (unit.skill?.active) battle.removeBuff(unit, 'trait:phalanxGuard');
    else battle.addBuff(unit, { key: 'trait:phalanxGuard', mods: { defPct: unit.profile.guardDef ?? 2, resFlat: unit.profile.guardRes ?? 20 } });
  };
  battle.on('deploy', (ctx) => { if (ctx.unit === unit) apply(); }, { owner: unit });
  battle.on('skillStart', (ctx) => { if (ctx.unit === unit) apply(); }, { owner: unit });
  battle.on('skillEnd', (ctx) => { if (ctx.unit === unit) apply(); }, { owner: unit });
  battle.on('skillToggle', (ctx) => { if (ctx.unit === unit) apply(); }, { owner: unit });
};

/** @param {Battle} battle @param {ProfiledUnit} unit */
const installBearer = (battle, unit) => {
  battle.on('skillStart', (ctx) => {
    if (ctx.unit === unit) { battle.addBuff(unit, { key: 'trait:bearer', mods: { blockCnt: -99 } }); battle.releaseBlocked(unit); }
  }, { owner: unit });
  battle.on('skillEnd', (ctx) => { if (ctx.unit === unit) battle.removeBuff(unit, 'trait:bearer'); }, { owner: unit });
};

/** @param {Battle} battle @param {ProfiledUnit} unit */
const installStalker = (battle, unit) => {
  const p = unit.profile.dodge ?? 0.5;
  battle.addBuff(unit, { key: 'trait:stalker', mods: { dodgePhys: p, dodgeArts: p, taunt: -1 }, persist: true, allowDead: true });
};

// The client's attack group of a 猎手 (雪猎's charpack `Attack`: Attack → ReloadAttack → Reload, the first whose
// `HunterBulletTrigger` passes as the group comes ready): with a target and a round it attacks; otherwise, not full, it casts
// `ReloadAnimatedAbility`, targetless — a cast of her ATTACK state like the attack's (ai.js startTurn, asked through the
// profile's `noTargetTurn`), so a skill cast in her attack state (skills.js _autoDefault) runs meanwhile. Its cooldown is the
// table's base attack time + the trait's `reload_interval`, at attack speed 100 (`_CalculateCooldown`: attack speed buffs do
// not touch it); `Reload_Loop` has no OnAttack, so the round comes as that time ends (`snhunt_tr_add`, ON_SPELL_END) — the
// turn's strike. The group's cooldown is the Reload's while it casts (`_updateCooldownBySubAbilityCooldownDuringCasting`:
// `reloadCd`, not the attack interval's `atkCd`), so a target found meanwhile is attacked after it. The attack after a
// Reload is a first attack (the group's `_firstAttackIfAbilityChanged`: ReloadAttack opens on `Reload_Break`, as long as
// `Attack_Begin`). A stun, 缴械 or a skill's Skill state cuts the cast (ai.js cutAllySwing, skills.js _enterSkillState), its
// round lost; its cooldown runs on (`Ability.InterruptIfNot`).
/** @param {Battle} battle @param {HunterUnit} unit */
const installHunter = (battle, unit) => {
  const max = unit.profile.ammoMax ?? 8;
  const period = unit.base.bat + (unit.profile.reloadInterval ?? 0);
  const t = unit.trait;
  t.ammo = max;
  t.reloading = false;
  t.reloadCd = 0;
  let cast = false;
  /** @type {import('./units.js').AttackTurn} */
  const reload = {
    time: { strike: period, action: period },
    first: true,
    start() { t.reloading = true; t.reloadCd = period; cast = true; },
    strike() { t.reloading = false; t.ammo = Math.min(max, t.ammo + 1); },
  };
  t.reload = reload;
  battle.on('tick', (ctx) => {
    if (!unit.alive || !unit.deployed) return;
    if (t.reloading && unit.swing?.turn !== reload) t.reloading = false;   // (cut)
    if (t.reloadCd > 0) t.reloadCd = t.reloadCd - ctx.dt > 1e-9 ? t.reloadCd - ctx.dt : 0;
    // the reload is a model form (雪猎's Reload ability: render/units.js FORMS) — fx 'hunterReload' { form } on each change;
    // `cut` 1: not full, so an attack or an interruption follows (the client's ReloadAttack opens on Reload_Break, no Reload_End).
    // `cast`: the Reload child starts, one for each round (audio.js). Display only.
    const form = t.reloading ? 'reload' : null;
    if ((unit.form ?? null) !== form) {
      unit.form = form;
      battle.fx('hunterReload', { x: unit.x, y: unit.y, id: unit.id, form, ...(form == null && t.ammo < max ? { cut: 1 } : null), ...(cast ? { cast: 1 } : null) });
    } else if (cast) {
      battle.fx('hunterRound', { x: unit.x, y: unit.y, id: unit.id, cast: 1 });
    }
    cast = false;
  }, { owner: unit });
  battle.on('deploy', (ctx) => { if (ctx.unit === unit) { t.ammo = max; t.reloading = false; t.reloadCd = 0; cast = false; } }, { owner: unit });
};

/**
 * 回环射手 (loopshooter) trait "持有回旋投射物时才能够攻击（投射物需要时间回收）": its projectile is a boomerang that
 * flies to the target, hits on arrival and flies back to the thrower (ai.js throwBoomerang, speeds in constants.js);
 * the thrower attacks only while it holds its boomerang — every one it threw must be caught first (PRTS 跃跃 S2 note
 * "必须回收全部回旋投掷物才可以进行下一次攻击") — and once its attack cooldown is ready, so the real interval is the longer
 * of the two ("实际攻击间隔会受投掷物的实际飞行时间影响产生浮动"). A (re)deployed thrower holds a fresh one.
 */
/** @param {Battle} battle @param {ProfiledUnit} unit */
const installLoopshooter = (battle, unit) => {
  unit.trait.boomerangsOut = 0;
  battle.on('deploy', (ctx) => { if (ctx.unit === unit) unit.trait.boomerangsOut = 0; }, { owner: unit });
};

/** @param {Battle} battle @param {ProfiledUnit} unit */
const installTactician = (battle, unit) => {
  const spawn = () => {
    if (!unit.alive || !unit.deployed) return;
    // a 援军 off the fight but kept on the field (not `removed`: a 狼群's 战术点形态, a fallen 流形's Recharge mode —
    // content/tokens.js ensureReinforcement) is still the tactician's: it comes back by its own timer
    const r = unit.trait.reinforcement;
    if (r && (r.alive || !r.removed)) return;
    const tile = battle.findTacticalPoint(unit);
    if (!tile) return;
    unit.trait.reinforcement = battle.spawnToken(unit, 'token_tactician_reinforce', tile[0], tile[1], {
      def: {
        name: '援军', stats: {
          maxHp: unit.base.maxHp * 0.7, atk: unit.base.atk * 0.5, def: unit.base.def, magicResistance: 0,
          blockCnt: 1, baseAttackTime: 1.2, attackSpeed: 100, respawnTime: 999, cost: 0,
        }, rangeGrid: [[0, 0]], dmgType: 'phys', attackKind: 'melee', profession: 'TOKEN',
      },
    });
  };
  battle.on('deploy', (ctx) => { if (ctx.unit === unit) spawn(); }, { owner: unit });
};

/** @param {Battle} battle @param {ProfiledUnit} unit */
const installFunnel = (battle, unit) => {
  // PRTS 分支特性信息 驭械术师: changing the target, or redeploying, resets the drone ramp at once, even against the
  // same living enemy. A 【移动】 (moveRedeploy) resets it too: the ramp is
  // the trait ability's own state (CammouTrait: last target, stack count, set from the ability's blackboard when its data
  // is set), not the card's shared blackboard, and the new character a 【移动】 spawns sets its data anew (checked against
  // the official client; docs/rules/sim.md 「【移动】과 전역 버프」). A drone's shot carries the scale it was cast with (ai.js droneShots).
  const reset = () => {
    unit.trait.funnelTarget = null;
    unit.trait.funnelScale = unit.profile.funnel?.init ?? 0.2;
  };
  reset();
  battle.on('deploy', (ctx) => { if (ctx.unit === unit) reset(); }, { owner: unit });
};

/**
 * 秘术师 (mystic) trait "攻击造成法术伤害，在找不到攻击目标时可以将攻击能量储存起来之后一齐发射（最多3个）" (bb times; 深靛's
 * MSC-X 4) with the branch rules of PRTS 分支特性信息 秘术师: "能量储存与攻击占用相同的攻击间隔：在进行攻击判定时，若范围内存在
 * 有效目标，则进行普通攻击；若无有效目标且能量储存数未满，则改为储存一份攻击能量（属于攻击行为）；仅没有有效目标，且能量储存数已满的
 * 情况下才进入待机状态". The attack loop (ai.js updateAlly) calls the profile's `storeEnergy` at its attack check — the attack
 * ready, the unit able to act and not disarmed (PRTS 异常效果 缴械 "秘术师储存能量同样无法进行") — when it finds no valid target
 * (no target, or the profile's `canAttack` false: a 秘术师 kit's own target rule — 深靛 never picks a bound enemy, so a bind
 * on her only target is no valid target); a stored energy restarts the attack interval, a full store idles (the next
 * valid target is attacked at once). The energies leave with the next attack that happens (`releaseEnergy`, called by
 * performAttack after `beforeAttack`: "攻击被打断且弹道未能成功生成的情况下，储存的能量不会被消耗") with its main target and land
 * with its main hit, one damage instance each (`hitsFn`; "由储存能量形成的弹道造成攻击力100%的法术普通伤害" — each as the
 * main hit). A redeployment holds no energy — each deployment is a new unit in the official client (docs/rules/diy.md
 * 「선발 추가 벨로네·비이·지마 더 레이징 타이드·Mon3tr」) — and neither does a 【移动】: the count is the charge ability's own
 * (ChargeRangedAttack / AbilityChargeableGroup `m_chargeTimes`, 0 when its data is set), not the card's shared
 * blackboard, and the 【移动】's new character sets its data anew (checked against the official client; docs/rules/sim.md
 * 「【移动】과 전역 버프」). Kits with their own store
 * (维伊's 转置能量, 黑键's elite energies) replace `storeEnergy` and release theirs from an `attack` hook.
 */
/** @param {Battle} battle @param {ProfiledUnit} unit */
const installMystic = (battle, unit) => {
  unit.trait.stored = 0;
  battle.on('deploy', (ctx) => { if (ctx.unit === unit) unit.trait.stored = 0; }, { owner: unit });
};

/** Refresh period / lifetime (s) of a bard trait's 生命回复速度 buff: it lapses within BARD_REGEN_DUR once the bard stops. */
const BARD_REGEN_IV = 0.25;
const BARD_REGEN_DUR = 0.5;

/**
 * 吟游者 trait "不攻击，持续恢复范围内所有友军生命（每秒相当于自身攻击力10%的生命）": PRTS 分支特性信息 吟游者 "特性为基于自身攻击力
 * 来增加受益者的“生命回复速度”属性" — an hpRegen buff of `value` (the bard's ATK × ratio) on `ally`, one per bard (two bards
 * add up), which the caller refreshes before it lapses (`duration`, default BARD_REGEN_DUR). No heal: 禁疗 and 无法被友方
 * 治疗 (收割者 / 不屈者 / 武者 noHeal) do not stop it — PRTS 异常效果 禁疗 "增减生命回复速度…的效果不会被识别为治疗类能力"; the
 * regeneration tick is the ally's own (damage.js heal `regen`, no 治疗加成). The `bardRegen` hook { unit (the bard),
 * target, value } may scale one ally's share (魔王's 微尘: "使该干员受到魔王特性效果提升至1.5倍"). Also the 海嗣 range of
 * 浊心斯卡蒂 (content/tokens.js, kits/ops/op-skadi2.js).
 */
/**
 * @param {Battle} battle @param {Unit | null | undefined} bard @param {Unit | null | undefined} ally @param {number} value
 * @param {number} [duration]
 */
export function bardRegen(battle, bard, ally, value, duration = BARD_REGEN_DUR) {
  if (!bard || !ally || !ally.alive || !(value > 0)) return;
  let v = value;
  if (battle.hasHook('bardRegen')) v = num(battle.emit('bardRegen', { unit: bard, target: ally, value: v }).value, 0);
  // `visible`: the bard's AuraHeal buff on the ally may carry an effect (魔王's cetsyr_heal: cetsyr_buff_02; render/fxstatus.js
  // KEY_FX picks by the applier)
  if (v > 0) battle.addBuff(ally, { key: `trait:bard:${bard.id}`, duration, source: bard, mods: { hpRegen: v }, visible: true });
}

/** @param {Battle} battle @param {ProfiledUnit} unit */
const installBard = (battle, unit) => {
  battle.every(BARD_REGEN_IV, () => {
    // Continuous regeneration is an aura, so stun does not stop it.
    if (!unit.alive || !unit.deployed || unit.hidden) return;
    const v = unit.s.atk * (unit.profile.auraRatio ?? 0.1);
    for (const ally of battle.alliesInGrid(unit)) bardRegen(battle, unit, ally, v);
  }, { owner: unit });
};

/** @param {Battle} battle @param {ProfiledUnit} unit */
const installSkywalker = (battle, unit) => {
  battle.addBuff(unit, { key: 'trait:skywalker', flags: { blockFly: true }, persist: true, allowDead: true });
};

/** Target's tile offset from the unit in the unit's facing-RIGHT frame ([dRow, dCol], sim/dir.js toLocal). */
/** The target (its body: a huge enemy's every tile — body.js) on a tile of `grid` around the unit (its facing frame). */
/** @param {Unit} unit @param {Unit} target @param {ReadonlyArray<ReadonlyArray<number>>} grid */
const inTraitGrid = (unit, target, grid) => bodyInRange(target, absoluteRangeKeys(grid, unit.tileR, unit.tileC, unit.dir, 0));

/**
 * 'reaperrange' default front test: the target stands on the unit's own line, at or ahead of it along its facing — a
 * huge enemy when any tile of its body does (body.js).
 */
/** @param {Unit} unit @param {Unit} target */
const onFrontLine = (unit, target) => {
  const [fr, fc] = unit.fwd;
  const lateral = (/** @type {number} */ r, /** @type {number} */ c) => toLocal(r - unit.tileR, c - unit.tileC, unit.dir)[0];
  if (!target.hitArea) {
    return lateral(Math.round(target.y), Math.round(target.x)) === 0 && (target.x - unit.x) * fc + (target.y - unit.y) * fr >= 0;
  }
  for (const k of bodyKeys(target)) {
    const r = Math.floor(k / COLS), c = k % COLS;
    if (lateral(r, c) === 0 && (c - unit.tileC) * fc + (r - unit.tileR) * fr >= 0) return true;
  }
  return false;
};

// --------------------------------------------------------------------------------------------------------------
// subprofession table (how a branch attacks against its position: shared/subprofessions.js, which the generator reads too)

/** @type {Readonly<Record<string, Readonly<Profile>>>} */
export const SUB = Object.freeze({
  // --- SNIPER
  // (the modules' airforce_enhance)
  fastshot: P({ priority: 'fly', calcMul: (b, u, t) => (t.isFlying ? (u.profile.flyScale ?? 1) : 1) }),
  closerange: P({}),
  longrange: P({ priority: 'lowDef' }),
  // 炮手 "攻击造成群体物理伤害": every enemy within 1.0 of the struck one — the official client: the normal attack projectile
  // of each 炮手 (projectile_meteo, projectile_chr_cqbw) explodes on a Range CircleCollider2D of radius 1.0; PRTS 溅射半径一览 1.0
  aoesniper: P({ splashRadius: 1.0, projectile: 'bomb' }),
  // PRTS 溅射半径一览 (特性): 投掷手 0.9, 扩散术师 1.1 (格雷伊 1.0, TUNE below), 链术师 1.7 jumps; 炮手 1.0
  bombarder: P({ splashRadius: 0.9, projectile: 'bomb', groundOnly: true, canHitFly: false,
    afterHit: (battle, unit, target, info) => {
      // aftershocks: (times − 1) extra hits at append_atk_scale × ATK (default one hit at 50 %) — strike i of the attack
      // (the client's MultiRangedAttack `_additionalProjectile`: 迷迭香's projectile_chr_rosmon_after_shock; 'dmg' [7]),
      // `_triggerDelta` 0.15 s apart in every 迷迭香 mode; `shockTogether`: all 0.15 s after it reaches, as the shot stops (承曦格雷伊's
      // hit behaviours on one projectile); the profile the hit was fired with (info.profile: a shot that lands later carries
      // it) and its `shockTags` on their damage
      const p = info.profile ?? unit.profile;
      const n = Math.max(1, (p.shockTimes ?? 2) - 1);
      const tags = p.shockTags ? ['aftershock', ...p.shockTags] : ['aftershock'];
      for (let i = 1; i <= n; i++) {
        battle.after(p.shockTogether ? 0.15 : 0.15 * i, () => {
          for (const e of battle.foesInColliderRadius(info.x, info.y, p.splashRadius || 1)) { // its projectile's circle collider, as the splash
            if (e.isFlying) continue;
            battle.dealDamage(unit, e, { amount: unit.s.atk * (p.shockScale ?? 0.5), type: 'phys', isSplash: true, tags, strike: i, hitOf: info.attackId });
          }
        });
      }
    } }),
  hunter: P({ install: installHunter,
    canAttack: (battle, unit) => (unit.trait.ammo ?? 8) > 0 && !(/** @type {number} */ (unit.trait.reloadCd) > 0),
    // (no target, or no round: the Reload when not full and its cooldown is over — installHunter)
    noTargetTurn: (battle, unit) => (unit.trait.ammo ?? 8) < (unit.profile.ammoMax ?? 8) && !(/** @type {number} */ (unit.trait.reloadCd) > 0) ? unit.trait.reload ?? null : null,
    dmgMul: (b, u) => u.profile.ammoScale ?? 1.2,
    afterAttack: (battle, unit) => { unit.trait.ammo = Math.max(0, (unit.trait.ammo ?? 8) - 1); } }),
  loopshooter: P({ projectile: 'boomerang', boomerang: true, install: installLoopshooter,
    canAttack: (battle, unit) => !(/** @type {number} */ (unit.trait.boomerangsOut) > 0) }),
  // (excu_tr, aosta_tr, pinecn_tr, kichi_tr[listener]: a target that carries the mark of the trait's aura on the front row)
  reaperrange: P({ allInRange: true,
    calcMul: (battle, unit, target) => {
      const grid = unit.profile.frontGrid;
      const front = grid ? inTraitGrid(unit, target, grid) : onFrontLine(unit, target);
      return front ? (unit.profile.frontScale ?? 1.5) : 1;
    } }),
  // --- CASTER
  // "群体法术伤害" names two shapes: the 扩散术师 splash 1.1 tiles around the struck target (PRTS 溅射半径一览; Arknights
  // Terra Wiki, Splash Caster), while the 轰击术师 ("超远距离的群体法术伤害") and the 阵法术师 strike every enemy inside the
  // attack range at once, the same damage near and far — community report E3 after 0.1.0. Primary for the 轰击术师: PRTS
  // 作战机制 §AOE伤害判定 names 伊芙利特's 炎爆 a 锁定攻击范围 AoE, and 炎爆 is her next-attack skill ("下次攻击造成…",
  // PRTS 伊芙利特 S2); for the 阵法术师: Terra Wiki, Phalanx Caster (secondary) and PRTS 林 S3 备注. PRTS 溅射半径一览
  // documents no splash radius for either (supporting only: it omits the 撼地者 too)
  splashcaster: P({ splashRadius: 1.1 }),
  blastcaster: P({ rangeAoe: true }),
  chain: P({ chain: { count: 3, falloff: 0.15, radius: CHAIN_RADIUS, sluggish: 0.5 } }),
  funnel: P({ projectile: 'drone', install: installFunnel,
    funnelMul: (battle, unit, target) => {
      const f = unit.profile.funnel || { init: 0.2, delta: 0.15, max: 1.1 };
      if (unit.trait.funnelTarget === target.id) unit.trait.funnelScale = Math.min(f.max, (unit.trait.funnelScale ?? f.init) + f.delta);
      else { unit.trait.funnelTarget = target.id; unit.trait.funnelScale = f.init; }
      return /** @type {number} */ (unit.trait.funnelScale);
    } }),
  mystic: P({ install: installMystic,
    storeEnergy: (battle, unit) => {
      const n = unit.trait.stored ?? 0;
      if (n >= (unit.profile.storeMax ?? 3)) return false;
      unit.trait.stored = n + 1;
      // the store is an attack behaviour of its own in the client (深靛: Attack_Charge) — the client plays its clip
      // (render/units.js: an fx `signal` → the role's `signals` clip)
      // `n`: the energies stored now (render: the ChargableAttackGroup's charge effect of index n − 1 held on her)
      const k = soundsOf(unit.profile.storeK, battle, unit, unit.profile);
      battle.fx('mysticStore', { x: unit.x, y: unit.y, id: unit.id, signal: 'store', n: n + 1, ...(k ? { k } : null) });
      return true;
    },
    releaseEnergy: (battle, unit) => { const n = unit.trait.stored ?? 0; unit.trait.stored = 0; return n; },
    hitsFn: (battle, unit, info) => 1 + (info?.energy ?? 0) }),
  phalanx: P({ ...SUBPROF_ATTACK.phalanx, rangeAoe: true, install: installPhalanx }),
  primcaster: P({}),
  corecaster: P({}),
  // --- MEDIC
  physician: P({ heal: { mode: 'single' } }),
  ringhealer: P({ heal: { mode: 'multi', count: 3 } }),
  chainhealer: P({ heal: { mode: 'chain', count: 3, falloff: 0.25 } }),
  healer: P({ heal: { mode: 'single', farMul: 0.8, nearDist: 2 } }),
  wandermedic: P({ heal: { mode: 'single', elementHealRatio: 0.5 } }),
  incantationmedic: P({ dmgType: 'arts', projectile: 'bolt', heal: null, install: installIncantation }),
  // --- SUPPORT
  slower: P({ onHitStatus: { key: 'sluggish', duration: 0.8 } }),
  underminer: P({ install: installUnderminer }),
  bard: P({ ...SUBPROF_ATTACK.bard, dmgType: 'heal', heal: null, install: installBard }),
  ritualist: P({}),
  craftsman: P({ attack: 'melee', dmgType: 'phys', projectile: 'none', canHitFly: false }),
  summoner: P({}),
  // --- TANK
  protector: P({}),
  guardian: P({}),
  shotprotector: P({ ...SUBPROF_ATTACK.shotprotector, projectile: 'arrow' }),
  primprotector: P({}),
  unyield: P({ noHeal: true }),
  duelist: P({}),
  fortress: P({ ...SUBPROF_ATTACK.fortress, fortress: true, splashRadius: 1.0, projectile: 'bomb', groundOnly: true }),
  // --- WARRIOR
  centurion: P({ hitAllBlocked: true }),
  crusher: P({ hitAllBlocked: true }),
  fearless: P({}),
  fighter: P({}),
  hammer: P({ splashRadius: 1.0, splashScale: 0.5, splashOthersOnly: true }),
  // (support_warrior_trait, alga_tr: a target she does not block)
  instructor: P({ calcMul: (battle, unit, target) => (target.blockedBy === unit ? 1 : (unit.profile.unblockedScale ?? 1.2)) }),
  librator: P({ ...SUBPROF_ATTACK.librator, install: installLibrator }),
  lord: P({ ...SUBPROF_ATTACK.lord,
    dmgMul: (battle, unit, target) => {
      if (target.blockedBy === unit) return 1;
      const [fr, fc] = frontOf(unit.tileR, unit.tileC, unit.dir);
      return bodyInRangeTile(target, unit.tileR, unit.tileC) || bodyInRangeTile(target, fr, fc) ? 1 : (unit.profile.rangedScale ?? 0.8);
    } }),
  musha: P({ noHeal: true, install: installMushaHeal }),
  reaper: P({ noHeal: true, allInRange: true, install: installReaperHeal }),
  sword: P({ hits: 2 }),
  artsfghter: P({ dmgType: 'arts' }),
  // --- PIONEER
  pioneer: P({}),
  charger: P({ install: installCharger }),
  tactician: P({ install: installTactician,
    // (vigil_tr, mlyss_tr …: CheckBlocked `_checkBlockedBySourceToken`, a target any summon of the unit's blocks)
    calcMul: (battle, unit, target) => {
      const by = target.blockedBy;
      return by && (by === unit.trait.reinforcement || (by.kind === 'token' && by.ownerUnit === unit)) ? (unit.profile.reinforceScale ?? 1.5) : 1;
    } }),
  agent: P({ ...SUBPROF_ATTACK.agent }),
  counsellor: P({}),
  bearer: P({ install: installBearer }),
  // --- SPECIAL
  alchemist: P({ attack: 'ranged', canHitFly: true, projectile: 'lob' }),
  dollkeeper: P({ install: installDollkeeper }),
  executor: P({}),
  geek: P({ install: installHpDrain }),
  hookmaster: P({ ...SUBPROF_ATTACK.hookmaster }),
  merchant: P({ install: installMerchant }),
  pusher: P({ hitAllBlocked: true }),
  skywalker: P({ ...SUBPROF_ATTACK.skywalker, blockFly: true, install: installSkywalker }),
  stalker: P({ allInRange: true, install: installStalker }),
  traper: P({ attack: 'ranged', canHitFly: false, projectile: 'none' }),
});

/**
 * The unit def fields resolveProfile and the tunables read (Unit `def`: the normalised chess / token / enemy / device).
 * @typedef {{ profession: string, subProf?: string | null, traitBb?: TraitBb, trait?: string | null, charId?: string,
 *   raw?: { charId?: string, trait?: { rangeGrid?: unknown }, shot?: { base?: { key?: unknown, radius?: unknown, load?: unknown } | null } | null } | null,
 *   attackKind?: string | null, dmgType?: string | null,
 *   projectile?: string | null, canHitFly?: boolean | null, targetPriority?: string | null, splashRadius?: number | null,
 *   type?: string, stats: { atk: number }, [key: string]: unknown }} ProfileDef
 */
/**
 * Trait tunables per subprofession, read from the trait text and the trait blackboard (`def.traitBb`, data
 * `trait.bb`; elites include their module upgrade). Returns profile overrides.
 */
/**
 * A trait's own range (data `trait.rangeGrid`, the trait candidate's rangeId) that its blackboard says replaces the
 * attack range: a flagged trait without one is a data error (tools/build-data.mjs writes the grid), never a silent default.
 * @param {unknown} grid @param {ProfileDef} def @returns {ReadonlyArray<ReadonlyArray<number>>}
 */
const traitRangeGrid = (grid, def) => {
  if (Array.isArray(grid) && grid.length && grid.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) return grid;
  throw new Error(`${def.charId ?? def.raw?.charId ?? '?'}: the trait sets talent_override_rangeid_flag but its data has no trait.rangeGrid (professions.js installDollkeeper)`);
};

/** @type {Record<string, (tb: TraitBb, def: ProfileDef, p: Profile) => Profile>} */
const TUNE = {
  fastshot: (tb) => ({ flyScale: num(tb.atk_scale, 1) }),
  bombarder: (tb) => ({ shockScale: num(tb['attack@append_atk_scale'], 0.5), shockTimes: num(tb['attack@times'], 2) }),
  hunter: (tb) => ({ ammoMax: num(tb.value, 8), ammoScale: num(tb.atk_scale, 1.2), reloadInterval: num(tb.reload_interval, 0) }),
  reaperrange: (tb, def) => ({ frontScale: num(tb.atk_scale, 1.5), frontGrid: def.raw?.trait?.rangeGrid ?? null }),
  funnel: (tb) => ({ funnel: { init: num(tb.init_atk_scale, 0.2), delta: num(tb.delta_atk_scale, 0.15), max: num(tb.max_atk_scale, 1.1) } }),
  mystic: (tb) => ({ storeMax: num(tb.times, 3) }),
  phalanx: (tb) => ({ guardDef: num(tb.def, 2), guardRes: num(tb.magic_resistance, 20) }),
  healer: (tb, def, p) => ({ heal: { ...p.heal, farMul: num(tb.heal_scale, 0.8) } }),
  wandermedic: (tb, def, p) => ({ heal: { ...p.heal, elementHealRatio: num(tb.ep_heal_ratio, 0.5) } }),
  incantationmedic: (tb) => ({ healRatio: num(tb.scale, 0.5) }),
  chainhealer: (tb, def, p) => {
    const o = { ...p.heal };
    const m = String(def.trait || '').match(/在(\d+)个友方单位间跳跃/);
    if (m) o.count = +m[1];
    const f = String(def.trait || '').match(/治疗量降低(\d+)%/);
    if (f) o.falloff = +f[1] / 100;
    if (tb['attack@chain.max_target'] != null) o.count = num(tb['attack@chain.max_target'], o.count);
    if (tb['attack@chain.atk_scale'] != null) o.falloff = 1 - num(tb['attack@chain.atk_scale'], 1 - o.falloff);
    return { heal: o };
  },
  ringhealer: (tb, def, p) => ({ heal: { ...p.heal, count: /同时恢复三个|同时恢复3个/.test(String(def.trait || '')) ? 3 : (p.heal.count ?? 3) } }),
  chain: (tb, def, p) => {
    const o = { ...p.chain };
    const m = String(def.trait || '').match(/在(\d+)个敌人间跳跃/);
    if (m) o.count = +m[1];
    const f = String(def.trait || '').match(/伤害降低(\d+)%/);
    if (f) o.falloff = +f[1] / 100;
    if (tb['attack@max_target'] != null) o.count = num(tb['attack@max_target'], o.count);
    if (tb['attack@sluggish'] != null) o.sluggish = num(tb['attack@sluggish'], o.sluggish);
    if (tb['attack@chain.atk_scale'] != null) o.falloff = 1 - num(tb['attack@chain.atk_scale'], 1 - o.falloff);
    return { chain: o };
  },
  slower: (tb) => ({ onHitStatus: { key: 'sluggish', duration: num(tb.sluggish, 0.8) } }),
  underminer: (tb) => (tb.atk != null && tb.duration != null ? { outputWeaken: { duration: num(tb.duration, 2), value: Math.abs(num(tb.atk, 0.1)) } } : {}),
  bard: (tb) => ({ auraRatio: num(tb['attack@atk_to_hp_recovery_ratio'], 0.1) }),
  hammer: (tb) => ({ splashScale: num(tb['attack@atk_scale_2'], 0.5), splashRadius: num(tb['attack@ability_range_radius'], 1) }),
  instructor: (tb) => ({ unblockedScale: num(tb.atk_scale, 1.2) }),
  librator: (tb) => ({ rampMax: num(tb.atk, 2), rampTime: num(tb.max_stack_cnt, 40), rampInit: num(tb.init_atk, 0), rampMid: num(tb.mid_stack_cnt, 0) }),
  lord: (tb) => ({ rangedScale: num(tb.atk_scale, 0.8) }),
  musha: (tb) => ({ selfHeal: num(tb.value, 50) }),
  reaper: (tb) => ({ selfHeal: num(tb.value, 50) }),
  charger: (tb) => ({ dpOnKill: num(tb.cost, 1) }),
  tactician: (tb) => ({ reinforceScale: num(tb.atk_scale, 1.5) }),
  // the trait's own range for the 替身 mode when the blackboard flags it (installDollkeeper header)
  dollkeeper: (tb, def) => ({
    dollDuration: num(tb.duration, 20),
    dollRangeGrid: num(tb.talent_override_rangeid_flag, 0) > 0 ? traitRangeGrid(def.raw?.trait?.rangeGrid, def) : null,
  }),
  geek: (tb) => ({ hpDrain: num(tb.hp_ratio, 0.03) }),
  merchant: (tb) => ({ merchantInterval: num(tb.interval, 3), merchantCost: Math.abs(num(tb.cost, -3)) }),
  stalker: (tb) => ({ dodge: num(tb.prob, 0.5) }),
};

/** @type {Record<string, string>} */
const PRIORITY_ALIASES = {
  FLY_FIRST: 'fly', fly: 'fly', LOW_DEF: 'lowDef', lowDef: 'lowDef', lowestDef: 'lowDef', RANGED: 'ranged', ranged: 'ranged',
  lowestHp: 'lowestHp', highestHp: 'highestHp', nearest: 'nearest', farthest: 'farthest',
};

/**
 * Resolve the attack profile of a unit def. `kitTrait` (optional) overrides everything.
 * @param {ProfileDef} def @param {Profile | null} [kitTrait]
 * @returns {Profile} mutable profile
 */
export function resolveProfile(def, kitTrait = null) {
  const prof = PROFESSION_DEFAULTS[def.profession] || PROFESSION_DEFAULTS.WARRIOR;
  const sub = (def.subProf && SUB[def.subProf]) || {};
  const tb = def.traitBb || {};
  /** @type {Profile} */
  const p = {
    sub: def.subProf || null,
    attack: 'melee', dmgType: 'phys', projectile: 'none', canHitFly: false, maxTargets: 1,
    hitAllBlocked: false, allInRange: false, splashRadius: 0, splashScale: 1, splashOthersOnly: false,
    groundOnly: false, hits: 1, chain: null, heal: null, priority: null, noAttack: false,
    noAttackUnlessSkill: false, noHeal: false, blockFly: false,
    ...prof, ...sub, tb,
  };
  const tune = def.subProf && TUNE[def.subProf];
  if (tune) Object.assign(p, tune(tb, def, p));
  // a splash is the circle of the normal attack's projectile as it is made (projectiles.js shotRadius: a circle its hit
  // behaviour loads takes the trait's attack@projectile_range — 扩散术师 Pith's fixed 0.9 becomes 1.1), when its record has one;
  // the table's radius above stays for a unit whose record has none
  const base = def.raw?.shot?.base;
  if (p.splashRadius > 0 && base && Number(base.radius) > 0) p.splashRadius = shotRadius(base, tb, 'attack@');
  // data-provided fields (build-data parsed them from trait text) take precedence over table defaults,
  // except for 'none' (no normal attack: phalanx/librator/bard) and 'heal' kinds whose attack shape stays table-defined.
  const ak = def.attackKind ? String(def.attackKind).toLowerCase() : null;
  if (def.dmgType) p.dmgType = def.dmgType;
  if (ak === 'ranged' || ak === 'melee') {
    p.attack = ak;
    if (def.projectile) p.projectile = def.projectile;
    if (def.canHitFly != null) p.canHitFly = !!def.canHitFly;
    else p.canHitFly = p.attack === 'ranged' || p.canHitFly;
  } else if (ak === 'heal') {
    p.attack = 'ranged';
    p.dmgType = 'heal';
  } else if (ak === 'none') {
    if (!p.noAttack && !p.noAttackUnlessSkill) p.noAttackUnlessSkill = true;
  }
  if (def.targetPriority) p.priority = PRIORITY_ALIASES[def.targetPriority] ?? def.targetPriority;
  if (def.splashRadius != null && def.splashRadius > 0) p.splashRadius = def.splashRadius;
  // a boomerang thrower (回环射手) always throws its boomerang: the data's generic ranged projectile ('arrow', a
  // build-data default) would turn the out-and-back flight into a plain shot
  if (p.boomerang && p.attack === 'ranged') p.projectile = 'boomerang';
  if (def.type === 'token') {
    if (p.dmgType === 'heal') p.heal = p.heal || { mode: 'single' };
    if (def.stats.atk <= 0) p.noAttack = true;
  }
  if (p.dmgType === 'heal' && !p.heal && !p.noAttack) p.heal = { mode: 'single' };
  if (p.dmgType !== 'heal' && p.heal) p.heal = null;
  if (p.dmgType === 'none') p.noAttack = true;
  // a 要塞 (fortress) branch throws ground-only splash: the data's generic ranged default would let it hit FLY enemies
  if (p.fortress || p.groundOnly) { p.canHitFly = false; p.groundOnly = true; }
  if (kitTrait) Object.assign(p, kitTrait);
  // a 锁定攻击范围 AoE (阵法术师, 轰击术师) strikes every enemy on its range and has no projectile: they are struck at the
  // same moment ('beam' = instant hits, drawn as a line to each victim — PRTS 作战机制 "在攻击前摇结束时选取范围内的全体
  // 目标，同时造成伤害"); the data's generic ranged projectile ('bolt') would land them one by one
  if (p.rangeAoe) {
    p.allInRange = true;
    if (p.attack === 'ranged') p.projectile = 'beam';
  }
  return p;
}
