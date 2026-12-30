// server/sim/content/enemies.js — enemy special types (特训敌人) and individual enemy abilities (DESIGN §7).
//
// Battle side: install(battle) registers ONE set of global dispatch hooks per battle (ensureInstalled — idempotent,
// bosses.js calls it too) and attaches an ability list to every spawned enemy whose key has a kit in KITS.
// Every number comes from the enemy's talent / skill blackboard (data/enemies.json, merged with the wave template's
// `overrides[key].talents/skills` — the engine only applies `overrides.stats`). Numbers that exist nowhere in the
// data are named constants (enemies/helpers.js when several kit families use them, else in the family's file), marked
// [ASSUMED] or sourced from the official term table (gamedata_const termDescriptionDict) / PRTS.
//
// Runtime model: `enemy.mem.ab = { key, t (talent bb), tS (talent bbStr), sk {prefabKey → {cd, icd, sp, bb, bs}},
//   list [abilities], times, hitShield, atkType, immune, … }`. An ability is a plain object with optional methods
//   spawn(b,e,a,ab) · dealt(c,…) ('damaged' by one of e's ATTACKS on an ally, non-element) · taken(c,…) ('damaged' on e,
//   non-element) · gauge(c,…) ('damaged' on e by an element gauge hit, 元素损伤) · healed(c,…) ('heal' on e, natural
//   regeneration aside; `c.amount` before the max-HP clamp) · hitIn(c,…) ('hit' on e, late: after every other hit
//   handler) · hitOut(c,…) ('hit' from e, early: on a 无敌 target and for a missed attack too — the client's ON_CALCULATE_DAMAGE,
//   ON_OUTPUT_DAMAGE and `_activeBuffs` come before the target cancels; the damage it adds in the attack misses with it,
//   a part left to `b.after` through helpers.js inCast) · struck(c,…) (after an attack of e hit an ally, whatever became of its damage) ·
//   (`c.source` is null for 无来源 damage — element bursts; target-side reactions that must still fire, e.g. damage
//   sharing, read `c.source || c.credit`, `credit` naming the unit that filled the gauge) ·
//   castStart(c,…) (enemyBeforeAttack of e: the client's ON_BEFORE_ATTACK, as a swing — or, `c.skill`, a skill in the
//   attack slot — is about to start) · before(c,…) (beforeAttack of e, at the strike) · attack(c,…) · blocked(c,…) · killed(c,…) (return true = revived; the kill is then
//   hidden from later 'kill' handlers) · death(c,…) · status(c,…) (statusApplied on e) · burst(c,…) (elementBurst on e)
//   · tick(b,e,a,dt) every `iv` s (every tick when iv is 0) · skill: `cd`/`left`(=icd)/`cond`/`fire` (cooldown runs
//   continuously; fires when ready, the enemy can act and `cond` holds — a skill of the enemy's table on an armed enemy
//   only at an attack slot, in place of the normal attack: onSkillSlot). `sil: true` = 沉默 disables the ability: for a
//   skill of the prefab, unless its EnemySkill has `_ignoreSilence` (set by enemies/helpers.js attach from skillCast
//   `ignoreSil` — the kit gives none); for another ability (a talent), the kit's own when its handbook line is flagged
//   SILENCE (and 萨卡兹枯朽战士 / 组长's 死亡爆炸, a NORMAL line whose client template checks 沉默: archetypes.js
//   kitPolluted); stun / freeze / sleep block skills. Enemy SP skills ("数次攻击后…"): SP +1 per attack, the (spCost+1)-th attack is the skill attack (official
//   粉碎攻坚手 text: spCost 2 = "攻击2次后，下一次攻击").
// Shared mechanics: reborn() — "首次被击倒后重生 / 第二形态" (the first KO is hidden from kill credit and bounty; a
//   rebirth of Reborn.duration s, untargetable and inert, then the new form); artsBarrier() — "吸收法术伤害的屏障"
//   (absorbs arts after RES); frontGuard() — "来自正面的伤害降低" (facing = walking direction, or the side `faceLr` a kit keeps);
//   unbalanced() — the end of a 失衡; hitsWall() — a 失衡 slide touching high ground;
//   husk() — "被击倒时暂时变为…，一段时间后重生" (Revive[Trigger]: every knock-out of the first form ⇒ 1 s 重生 ⇒ a walking
//   hit-count husk — 隐匿 逐火 embers, the unblockable 再生 puppet — until the real death or its revival); every 重生
//   (reborn / husk / statue) clears the enemy's statuses and the buffs allies gave it (rebirthCleanse, PRTS 特殊机制
//   §重生 "清空自身身上除白名单外所有Buff"); a data-unarmed
//   enemy armed by a form (转译基底) sets `e.profile` noAttack / melee / dmgType / maxTargets and attacks through the
//   engine (ai.js enemyAttack); float() — 近地悬浮 (an air unit that
//   keeps its ground path, Unit.isFlying; kitSyufo / kitParrot lose it when stunned). `e.profile.canTarget(ally)` = the
//   enemy's own target rule (只攻击地面单位 …), applied by the engine to the candidates before its priority order; a
//   special priority (优先攻击防御力最高的… / 生命上限最高的…) sorts by its key, ties by taunt then latest deployed
//   (targeting.js aggroCmp — PRTS 索敌: 特殊优先级 → 仇恨值). Area effects — splash, blasts, area skills and statuses,
//   pulses, the zones an enemy leaves, chain / bounce jumps, 周围四格 additions, whole-column / whole-field skills —
//   select with areaAllies / areaAlliesInTiles / fieldAllies (targeting.js areaSelectable; PRTS 作战机制 §AOE伤害判定
//   "AOE的判定是对攻击范围内的每个可以被选中的敌人进行判定"): no 隐匿 ally, the one blocking the enemy included (GitHub #97), no untargetable
//   or sleeping one, no airborne 起飞 one for a ground enemy; 迷彩 is not checked (splash-type, 中点判定 / 格子判定 and
//   aura effects ignore it — ba.camou "无法躲避溅射类攻击", PRTS 异常效果 迷彩; the sites with no such reading are
//   [ASSUMED] in DESIGN §22.12). Buff auras select with auraAllies (auraSelectable: 隐匿 kept out, 起飞 not). A locked
//   target (an attack's, a channel's, a C4's) is hit as a direct pick, only the others around it as an area
//   (targetAndArea). Until 0.1.2 they took every ally in the area (GitHub issue #32 item 6; DESIGN §22.12). An airborne ally
//   (起飞, flag `liftoff`) is no target of a ground enemy (对地规避, targeting.js evadesGround): targetsNear / allTargets
//   skip it through canTargetAlly, the area selectors through areaSelectable, and the engine refuses a ground enemy's
//   damage and statuses on it. Not selections, so they still reach it (`ignoreSelect`): abilities PRTS marks "无视无法
//   选择 / 无视(目标)可选性" (【污染秽蚀】, 【盲信之誓】, 萨卡兹悖谬暴虐兵长's 暴击 splash, 假想敌：淤困's burst spread),
//   direct picks of the attacker (碎铳之簧's counter — PRTS 异常效果 "'直接选中'的能力…不受这些仅在选择时生效的异常效果
//   制约"), the blasts of flying units credited to a ground leader (刺胄之弹, 斩胄之剑 / 破胄之锤) and the ticks of a debuff
//   already on it (出血, 沙狱, “庞贝”'s burning, 淤困, 【自然涌动】 — a tick selects nobody). Ground enemies' buff auras
//   (深池伙友卫队, 扎罗's 远古威慑) and the sourceless 毒雾 of 假想敌：蚀裂 still reach it [ASSUMED, §21.22] while keeping
//   a 隐匿 ally out; 寒霜's aura (PRTS: its debuff "无视隐匿状态起作用") and map / tile effects (“墓碑” — PRTS: a map effect —,
//   【国度】, the chimera's 源石污染区 [ASSUMED]) reach every ally.
//
// Special types (factions.json):
//   FLY        — engine (FLY motion, ranged-only targeting). Flyer kits in enemies/fly.js (御4, 护障, 寒霜, 萨科塔之翼/眼, 黑云 …).
//   TIMES 频次 — "需要N次伤害击倒": maxHp := N hits; engine buff flag hitCount — every damage instance (any type, element
//                bursts included) removes exactly 1 on its own DamageInfo (茶器 hitCountArts: arts and true only); HP loss
//                (loseHp) bypasses the rule. The faction's enemies
//                create those units (death spawns, embers, blades, 再生).
//   ELEMENT    — element damage on hit = ATK × ep_damage_ratio into the ally's gauge. 侵蚀 (erosion) is an engine
//                gauge whose burst is the official one (termDescription ba.dt.erosion: "永久降低100点防御力并受到800点物理伤害").
//   DOT        — damage zones (污染秽蚀: true damage, one tick per second however many cover a unit, "可对空，无视无法选择"
//                — `ignoreSelect`, 起飞 / 隐匿 allies included; 燃烧区域: the enemy's area selection — PRTS 集团军重型火炮
//                "碰撞不受迷彩制约，不可对空", no 无视无法选择 —, so no 起飞 or 隐匿 ally; 假想敌：蚀裂's sourceless
//                毒雾 skips a 隐匿 ally, not a 起飞 one), bleeding (removed by healing), pulsing damage around an enemy
//                (area selection).
//   INVISIBLE  — permanent `stealth` flag (engine: untargetable unless blocked or revealed). An operator's radius area
//                damage skips an unblocked one too (Battle.foesInRadius: profession splash around a struck target,
//                skill circles — PRTS 作战机制 §AOE伤害判定 "对攻击范围内的每个可以被选中的敌人进行判定"; until 0.1.1 it
//                still hit it); tile selectors (enemiesInKeys) always skipped it. After a block it hides again only
//                its prefab's restore time later (data `stealth`: 3 s for most, the "（解除阻挡N秒后恢复）" 0 / 1 s
//                of some PRTS pages; 清明's veil 0 s) — Battle._stealthSwitch / targeting.js enemyStealthed (until 0.1.2: at once).
//                The mirror rule for an ally's 隐匿 — enemy area effects skip it even when it blocks the enemy (0.1.3, GitHub #97) — is areaAllies.
//   REFLECTION — 折射 (ba.refraction "生效时，法术抗性+70"): RES +refracting.magic_resistance while NOT silenced
//                (the ability line is SILENCE-flagged: silencing turns it off); 镜膜 also gets max HP +100 % until its first silence, which permanently stops its fan.
//   REBORN 复苏 (规程) — "首次被击倒后会重生": the main story's 萨卡兹子裔 summon a 重生造物 on their first knock-out
//                (enemies/reborn.js; its header has the official templates).
//   CRITIC 精锐 (规程) — main-story enemies with no rule of the type's own: enemies/critic.js.
//   SPECIAL    — mostly stats; prisoners, 穿刺手, 暴虐兵长, 镜卫, 动力装甲 … in enemies/special.js.
// Every enemy key of data/enemies.json is either in KITS (this file), BOSS_KEYS (bosses.js) or STATS_ONLY (with the
// reason) — pinned by test/content/enemies_bosses.test.js. Bounty (悬赏) leaders are included: multi-form ones
// (巨大的丑东西, 杰斯顿, 自在, 锏, 扎罗) get their second form; event-only mechanics (芦苇, 摄影区, 狂欢时刻, 悬索桥, 唤血祭坛,
// 封冻/供暖器, 赘生甲壳, 锁链, 血债账款, 晦明) have no counterpart in this mode and are listed where they apply.
//
// fx kinds emitted (battle.fx(kind, {x, y, …})): 'explode' {r, kind} · 'zone' {r, dur, kind} · 'telegraph' {r, dur,
//   kind, tiles?, id?, form?} (delayed strikes, charges, 'reborn' with form 'reborn') · 'beam' {from, to, kind} ·
//   'summon' {id, key} · 'ember' {id, hits?, dur, form: 'fallen' | 'husk'} · 'revive' {id, kind?, form?: 'form2' | 'revived' | 'fly'}
//   · 'stone' {id, dur, form: 'stone'} · 'blink' {id, fx, fy} · 'charge' {id, tx, ty} · 'expose' {id} · 'shieldBreak'
//   {id} · 'liberate' {id, form: 'liberty'} · 'phase' {id, kind, dur?, form?} (form changes — 掠海漂移体 'crawl', 暴鸰
//   'bombed', translator_*, a prisoner's 'warning' — and barrier / charge states) · 'lpLoss' {value, reason} · 'steal' · 'ignite'. Forms go through
//   setForm(): the unit keeps it (`e.form`, UnitInfo `form`) and the fx's `form` is the model's clip set from then on
//   (render/app.js → UnitView.setForm, units.js FORMS); the client keeps every fx with a `form` through catch-ups and
//   hidden tabs (shared/protocol.js fxForm).
// Custom hook: 'lpLoss' {amount, reason, source} — leader "扣除目标生命" effects; also summed into result.lpLoss.
//
// Code layout (0.2.0): this file installs the battle-wide dispatch hooks (ensureInstalled), runs the global
// dispatchers, builds KITS from the kit families and lists STATS_ONLY; the rest lives in server/sim/content/enemies/ —
//   helpers.js      constants several families use, per-battle state, ability bookkeeping (abOf / attach / dispatch, T,
//                   canCast …), selection and damage helpers (elem, hurt, areaAllies & friends, zone, spawnChildren,
//                   setForm, lpLoss, expose, absorbArts …)
//   archetypes.js   ability building blocks (stealth, splashAttack, deathBoom, refraction, float, reborn, husk, statue,
//                   artsBarrier, bleed, pollution, dmgZone, skill(), blinkForward …) and the archetype kits reused by
//                   several keys (kitEp, kitStealth, kitTimes, kitRefraction, kitPrisoner, kitDeathSpawn, kitStun3 …)
//   invisible.js, times.js, element.js, dot.js, reflection.js, reborn.js, critic.js, fly.js, special.js — one file per special type
//                   (factions.json): its kits, its kit-only constants and its part of KITS
//   bounty.js       the main-story enemies only 规程's 悬赏 cards bring (not the bounty leaders below)
//   leaders.js      bounty (悬赏) leaders: kitLeaderMisc (single form) and the multi-form kits
//   grants.js       the effects a 临界 match's 赋予 cards give an enemy, whatever its key (`mods.grant`)
// Every name this file exported before the split is still exported from here.

import { TICK, BUFF_PRIO } from '../constants.js';
import { blockHit } from '../damage.js';
import { attackMotionOf, motionTakes } from '../targeting.js';
import { afterCast, stOf, abOf, attach, safe, dispatch, canCast, elem, alliesInTiles, castLength, castView, castStrikeAt, castClip, strikeOver, NO_TARGET, BLEED_TAG, T, spAmmo, castMiss } from './enemies/helpers.js';
import { INVISIBLE_KITS } from './enemies/invisible.js';
import { TIMES_KITS } from './enemies/times.js';
import { ELEMENT_KITS } from './enemies/element.js';
import { DOT_KITS } from './enemies/dot.js';
import { REFLECTION_KITS } from './enemies/reflection.js';
import { REBORN_KITS } from './enemies/reborn.js';
import { CRITIC_KITS } from './enemies/critic.js';
import { FLY_KITS } from './enemies/fly.js';
import { SPECIAL_KITS } from './enemies/special.js';
import { BOUNTY_KITS } from './enemies/bounty.js';
import { LEADER_KITS } from './enemies/leaders.js';
import { grantAbilities } from './enemies/grants.js';
import { hypot } from '../detmath.js';
import { SEARCH_TARGET_TICKS, enemyHasAttack, enemyCastStand, interruptEnemyCast, stillCasts, palsyInterrupt, enemyTurnToward, enemyFaceFront } from '../ai.js';

export {
  EROSION, EROSION_BURST, HUSK_REBIRTH, nthOf, abOf, attach, T, silenced, canCast, unbalancedNow, elem, hurt, shoot, attachShot, alliesInTiles,
  targetsNear, allTargets, areaAllies, areaAlliesInTiles, fieldAllies, auraAllies, targetAndArea, byPriority, zone,
  remainingRoute, spawnChildren, stepToward, setHits, hitCount, isHitCount, setForm, lpLoss, expose,
  expectedFinal, absorbArts,
  // a skill's cast length and the frame of its effect (kept beside atCastEvent, which the kits time their parts with)
  castLength, castStrikeAt, castView, multiHitTimes, multiHitsAt, atMultiHits, strikeOver, NO_TARGET,
} from './enemies/helpers.js';
export { BOMBD_RELEASE, BOMBD_POST_DELAY } from './enemies/fly.js';
export { HOVER_KEYS, blinkForward } from './enemies/archetypes.js';

/** @import { Battle } from '../Battle.js' */
/** @import { Unit } from '../units.js' */
/** @import { HitEv, DamagedEv, AttackEv, KillEv, DeathEv, StatusEv, HealEv, BurstEv } from './support/index.js' */
/** @import { AttackProfile } from '../ai.js' */
/** @import { Buff } from '../battle/status.js' */
/** @import { EnemyShot } from './enemies/helpers.js' */
/** @import { Tpl } from './bosses.js' */
/**
 * The runtime model of the header, as the kits (enemies/*.js, bosses.js) build and read it. A hook gets the engine's
 * payload of its event (support/index.js HitEv, DamagedEv …; the three below are ai.js's and battle/blocking.js's).
 * @typedef {{ attacker: Unit, targets: Unit[], isSkill: boolean, profile: AttackProfile | null, signal?: string | null }} BeforeAttackEv
 * @typedef {{ enemy: Unit, skill: boolean }} EnemyBeforeAttackEv
 * @typedef {{ blocker: Unit, enemy: Unit }} BlockedEv
 * `killed`: a handler that revives the enemy returns true and the dispatcher stops the event (`stopPropagation`).
 * @typedef {KillEv & { stopPropagation?: boolean }} KilledEv
 * A damage instance as the kits read and change it (damage.js dealDamage's record, the `dmg` of 'hit' / 'damaged').
 * @typedef {{ [key: string]: unknown, type: string, amount: number, cancel?: boolean, isAttack?: boolean, isSkill?: boolean,
 *   sourceless?: boolean, tags?: string[], mul?: number, defIgnorePct?: number, defIgnoreFlat?: number, resIgnorePct?: number,
 *   resIgnoreFlat?: number }} DamageRec
 * A payload a kit builds for a part it shares between hooks, read field by field.
 * @typedef {{ [key: string]: unknown, source?: Unit | null, target?: Unit | null, dmg?: DamageRec | null }} AbCtx
 * One skill of the enemy's table (enemies/helpers.js abOf): its prefab key, cooldowns, SP cost, priority, blackboards,
 * projectile and cast record.
 * @typedef {{ name: string, cd: number, icd: number, sp: number, pri: number, bb: Record<string, number>,
 *   bs: Record<string, string>, proj: EnemyShot | null, cast: AbCastRec | null }} AbSkill
 * A skill's cast record (data/enemies.json `skillCast[prefabKey]`, tools/build-data.mjs enemySkillCast; helpers.js
 * castLength reads the kinds): a group's `kind` and `subs`, an animated ability's clip `dur` and times.
 * @typedef {{ [key: string]: unknown, family?: number, kind?: string, subs?: AbCastRec[], one?: boolean, main?: number,
 *   miss?: boolean, dur?: number, time?: number, cd?: number, cdKey?: string, max?: number, wait?: number, pre?: number,
 *   hit?: number, proj?: boolean, projFin?: boolean, chan?: ChanRec | null, chanBegin?: CastClip | null, chanLoop?: CastClip | null,
 *   chanEnd?: CastClip | null, resetMain?: boolean, waitFirst?: boolean, ignoreSil?: boolean, likeAttack?: boolean,
 *   times?: number, delta?: number, allEv?: boolean, hits?: number[], roll?: number, sel?: number, noT?: number | boolean,
 *   trig?: 'main' | 'search' | 'always' | 'never' }} AbCastRec
 * @typedef {{ dur: number, hit?: number }} CastClip
 * A three-part channel (ThreePartChannelingAnimation: its loop clip, `wait` = `_waitForAttachFinishEvent`).
 * @typedef {{ [key: string]: unknown, loop?: unknown, wait?: boolean | number }} ChanRec
 * The cast an attack slot opened (onSkillSlot `ab.casting`).
 * @typedef {{ a: EnemyAbility, cast: AbCastRec, until: number, dur?: number, open: boolean, min?: number, chan?: boolean,
 *   hold?: boolean, fin?: boolean, live?: boolean }} AbCast
 * An enemy's ability state `e.mem.ab` (enemies/helpers.js abOf), plus the fields its kit keeps there.
 * @typedef {{ [key: string]: unknown, key: string, t: Record<string, number>, tS: Record<string, string>,
 *   sk: Record<string, AbSkill>, list: EnemyAbility[], hitShield: number, bornShield: number, atkType: string | null,
 *   immune: Set<string> | null, casting?: AbCast | null, ownAttack?: boolean }} AbState
 * An ability (the header's methods; the kit's own fields beside them).
 * @typedef {{ [key: string]: unknown, name?: string | null, cd?: number, icd?: number, left?: number, iv?: number, sil?: boolean,
 *   atStrike?: boolean | ((b: Battle, e: Unit, a: EnemyAbility) => unknown),
 *   faceTo?(b: Battle, e: Unit, a: EnemyAbility): unknown,
 *   spawn?(b: Battle, e: Unit, a: EnemyAbility, ab: AbState): unknown,
 *   tick?(b: Battle, e: Unit, a: EnemyAbility, dt: number): unknown,
 *   avail?: ((b: Battle, e: Unit, a: EnemyAbility) => unknown) | null,
 *   cond?: ((b: Battle, e: Unit, a: EnemyAbility) => unknown) | null, searchAt?: number,
 *   fire?(b: Battle, e: Unit, a: EnemyAbility): unknown,
 *   refresh?(b: Battle, e: Unit, a: EnemyAbility): unknown,
 *   liberate?(b: Battle, e: Unit, a: EnemyAbility, forced?: boolean): unknown,
 *   pause?(b: Battle, e: Unit): unknown,
 *   projAlive?(b: Battle, e: Unit, a: EnemyAbility): unknown,
 *   onCut?(b: Battle, e: Unit, a: EnemyAbility): unknown,
 *   dealt?: AbHook<DamagedEv>, taken?: AbHook<DamagedEv>, gauge?: AbHook<DamagedEv>, healed?: AbHook<HealEv>,
 *   hitIn?: AbHook<HitEv>, hitOut?: AbHook<HitEv>, struck?: AbHook<HitEv>, castStart?: AbHook<EnemyBeforeAttackEv>, before?: AbHook<BeforeAttackEv>, attack?: AbHook<AttackEv>,
 *   blocked?: AbHook<BlockedEv>, killed?: AbHook<KilledEv>, death?: AbHook<DeathEv>, otherDeath?: AbHook<DeathEv>,
 *   status?: AbHook<StatusEv>, burst?: AbHook<BurstEv>, _acc?: number, casts?: number }} EnemyAbility
 * The hooks an ability may have (dispatch's `name`).
 * @typedef {'dealt' | 'taken' | 'gauge' | 'healed' | 'hitIn' | 'hitOut' | 'struck' | 'castStart' | 'before' | 'attack' | 'blocked' | 'killed'
 *   | 'death' | 'otherDeath' | 'status' | 'burst'} AbHookName
 */
/**
 * A hook method of an ability (dispatch: the payload, then the battle, the enemy, the ability and its state).
 * @template C
 * @typedef {(c: C, b: Battle, e: Unit, a: EnemyAbility, ab: AbState) => unknown} AbHook
 */
/**
 * What a kit returns: its abilities, a falsy entry for one it leaves out (`s1 && { … }`).
 * @typedef {Array<EnemyAbility | null | undefined | false | 0 | ''>} AbList
 * The wave template bosses.js passes a leader's kit (data/waves.json, read field by field there; null in tests and tools).
 * @typedef {Tpl} KitTpl
 * A kit: enemyKey → (ab, e, battle) => its abilities (bosses.js passes the wave template as well).
 * @typedef {(ab: AbState, e: Unit, b: Battle, tpl?: KitTpl) => AbList} EnemyKit
 * A kit that reads only the ability state: another kit can call it with that alone (`kitDeathSpawn()(ab)`).
 * @typedef {(ab: AbState) => AbList} AbKit
 * A part of an ability called with the battle, the enemy and the ability (fire, cond, a split `atStrike` …).
 * @typedef {(b: Battle, e: Unit, a: EnemyAbility) => unknown} AbFn
 */

/** An enemy skill's `_familyMask` bits (client enum `Ability.FamilyGroup` ATTACK 0, COMBAT 1; data/enemies.json `skillCast.family`). */
const FAMILY_ATTACK = 1, FAMILY_COMBAT = 2;

// ---------------------------------------------------------------------------------------------------------------
// per-battle state + installation

/** Register the global dispatch hooks once per battle (idempotent). @param {Battle} b */
export function ensureInstalled(b) {
  const st = stOf(b);
  if (st.installed) return st;
  st.installed = true;
  b.on('enemySpawn', ({ enemy }) => onSpawn(b, enemy), { priority: 100 });
  b.on('enemySpawn', ({ enemy }) => holdAttackMotion(enemy), { priority: 99 });   // on top of the rule its kit just set
  b.on('hit', (c) => onHitOut(b, c), { priority: 200, calc: true });
  b.on('voidHit', (c) => onStruck(b, c));
  b.on('hit', (c) => onHitIn(b, c), { priority: -500 });
  // the chalice's enemy_lrrook[dmgCore] runs at event priority LOWEST: after the hurt enemy's own ON_TAKE_DAMAGE graphs,
  // its shields included — so on what passed them (hpDamage)
  b.on('hpDamage', (c) => chaliceShare(b, c), { priority: BUFF_PRIO.LOWEST });
  b.on('damaged', (c) => onDamaged(b, c), { priority: 50 });
  b.on('beforeAttack', (c) => onBeforeAttack(b, c), { priority: 50 });
  b.on('beforeAttack', (c) => refilterAttackMotion(c), { priority: 49 });   // after the kits' own picks
  b.on('attack', (c) => { if (c.attacker && c.attacker.side === 'enemy') dispatch(b, c.attacker, 'attack', c); }, { priority: 50 });
  b.on('blocked', (c) => dispatch(b, c.enemy, 'blocked', c), { priority: 50 });
  b.on('kill', (c) => onKill(b, c), { priority: 1000 });
  b.on('death', (c) => onDeath(b, c), { priority: 50 });
  b.on('beforeStatus', (c) => {
    const ab = c.target && c.target.mem && c.target.mem.ab;
    if (!ab) return;
    if (ab.immune && ab.immune.has(c.status)) c.cancel = true;
  }, { priority: 50 });
  b.on('statusApplied', (c) => { if (c.target && c.target.side === 'enemy') dispatch(b, c.target, 'status', c); }, { priority: 50 });
  b.on('heal', (c) => {
    // 逐腐兽 bleeding ends when the target receives healing (natural regeneration excluded)
    if (c.amount > 0 && c.target && c.target.side === 'ally' && !(c.opts && c.opts.regen) && c.target.findBuff('ab:bleed')) b.removeBuff(c.target, 'ab:bleed');
    if (c.amount > 0 && c.target && c.target.side === 'enemy' && c.target.mem.ab && !(c.opts && c.opts.regen)) dispatch(b, c.target, 'healed', c);
  }, { priority: -50 });
  // its ticks never take the last HP (NoSourceDamage `_isUndeadable`: Entity.SetHpInternal keeps 1 HP, asked after every buff saver)
  b.on('fatal', (c) => { if (c.dmg?.tags?.includes(BLEED_TAG)) c.prevented = true; }, { priority: BUFF_PRIO.TITI_DOZE - 1 });
  b.on('elementBurst', (c) => onBurst(b, c), { priority: 50 });
  b.on('tick', (c) => onTick(b, c.dt), { priority: 50 });
  b.on('enemySkillSlot', (c) => onSkillSlot(b, c), { priority: 50 });
  b.on('enemyBeforeAttack', (c) => { if (c.enemy.mem.ab) dispatch(b, c.enemy, 'castStart', c); }, { priority: 50 });
  b.on('enemySkillCut', (c) => onSkillCut(b, c), { priority: 50 });
  b.on('battleEnd', ({ result }) => { if (st.lpLoss > 0 && result) result.lpLoss = (result.lpLoss ?? 0) + st.lpLoss; });
  return st;
}

/** @param {Battle} battle */
export function install(battle) { ensureInstalled(battle); }

export function registerMeta() {}

// ---------------------------------------------------------------------------------------------------------------
// global dispatchers

/** @param {Battle} b @param {Unit} e */
function onSpawn(b, e) {
  const kit = KITS[e.defId];
  if (typeof kit === 'function') {
    const ab = abOf(b, e);
    attach(b, e, safe(b, e, () => kit(ab, e, b)) || []);
  }
  // a 临界 match's 赋予 card, on top of the enemy's own abilities (enemies/grants.js)
  if (e.mods?.grant) attach(b, e, safe(b, e, () => grantAbilities(e.mods?.grant)) || []);
}

/**
 * Does the normal attack of enemy `e` leave some unit out by its motion in a mode (data `attackMotion` / `attackMotionModes`:
 * the prefab's UnitMode `_attack` selector `_targetMotion`; docs/rules/sim.md 「적 비행 유닛 공격 전수 조사」)?
 * @param {Unit | null | undefined} e
 */
function motionFiltered(e) {
  if (!e || e.side !== 'enemy' || !e.profile || !e.def) return false;
  const d = /** @type {{ attackMotion?: number, attackMotionModes?: Record<string, number> | null }} */ (e.def);
  return /** @type {number} */ (d.attackMotion) > 0 && (d.attackMotion !== 3 || Object.values(d.attackMotionModes || {}).some((v) => v !== 3));
}

/**
 * The attack's motion filter on the engine's candidates, on top of the kit's own `canTarget`: a flyer is no candidate of a
 * ground-only mode. (A 起飞 ally is already out of a ground enemy's reach: targeting.js evadesGround.)
 * @param {Unit} e
 */
function holdAttackMotion(e) {
  if (!motionFiltered(e)) return;
  const p = /** @type {AttackProfile} */ (e.profile), own = p.canTarget;
  p.canTarget = typeof own === 'function'
    ? (/** @type {Unit} */ u) => motionTakes(attackMotionOf(e.def, e.form), u) && own(u)
    : (/** @type {Unit} */ u) => motionTakes(attackMotionOf(e.def, e.form), u);
}

/**
 * A kit that picks its attack's targets itself in `before` (“灵幛” everyone in reach, the 胄 blades …) bypasses the engine's
 * candidates: its picks keep to the mode's motion too (none left = no attack).
 * @param {BeforeAttackEv} c
 */
function refilterAttackMotion(c) {
  const e = c.attacker;
  if (!motionFiltered(e)) return;   // (no own field on the enemy: one object shape, feedback1-transform.test.js)
  const mask = attackMotionOf(e.def, e.form);
  c.targets = (c.targets || []).filter((/** @type {Unit | null} */ t) => t && motionTakes(mask, t));
}

/** @param {Battle} b @param {HitEv} c */
function onHitOut(b, c) {
  const s = c.source;
  if (!s || s.side !== 'enemy' || !s.mem.ab || c.dmg.cancel) return;
  const ab = s.mem.ab, st = c.dmg.activeStatus;
  // a status of the buff table that a miss leaves out (`isDamageMissable`: 晕眩, 寒冷); an ability's own buffs are not (hitOut)
  if (st && !c.dmg.missed) b.applyStatus(c.target, st.key, { duration: st.duration, source: s, value: st.value });
  if (ab.atkType && c.dmg.isAttack && c.dmg.type !== 'element') c.dmg.type = ab.atkType;
  dispatch(b, s, 'hitOut', c);
}

/** @param {Battle} b @param {HitEv} c */
function onHitIn(b, c) {
  const t = c.target;
  if (!t || t.side !== 'enemy' || !t.mem.ab || c.dmg.cancel) return;
  const ab = t.mem.ab;
  dispatch(b, t, 'hitIn', c);
  if (c.dmg.cancel) return;
  const ty = c.dmg.type;
  const born = ab.bornShield > 0;   // (its own talent's comes before one an aura gave it later)
  if ((born || ab.hitShield > 0) && (ty === 'phys' || ty === 'arts')) {
    // "可以抵挡一次物理或法术伤害" / 再生's aura shield: the whole instance is negated
    blockHit(b, t, c.dmg, 'ab:hitShield');   // enemy_lysdb[damage_block_once], enemy_acpupp[aura][interval]: BlockDamage
    if (born) ab.bornShield--;
    else { ab.hitShield--; c.dmg.cancelLater = true; }
    if (!(ab.bornShield > 0) && ab.hitShield <= 0) b.fx('shieldBreak', { x: t.x, y: t.y, id: t.id });
  }
}

/** @param {Battle} b @param {DamagedEv} c */
function onDamaged(b, c) {
  const { source: s, target: t, dmg } = c;
  if (!dmg) return;
  if (dmg.type === 'element') { if (t && t.side === 'enemy' && t.mem.ab) dispatch(b, t, 'gauge', c); return; }
  if (t && t.side === 'enemy' && t.mem.ab) dispatch(b, t, 'taken', c);
  if (s && s.side === 'enemy' && s.mem.ab && dmg.isAttack && t && t.side === 'ally') dispatch(b, s, 'dealt', c);
  onStruck(b, /** @type {HitEv} */ (c));
}

/**
 * `struck`: an enemy's attack hit an ally — landed, or cancelled at it (voidHit: missed, evaded, blocked, 无敌).
 * @param {Battle} b @param {HitEv} c
 */
function onStruck(b, c) {
  const s = c.source;
  if (s?.side === 'enemy' && s.mem.ab && c.dmg.isAttack && c.target.side === 'ally') dispatch(b, s, 'struck', c);
}

/** @param {Battle} b @param {BeforeAttackEv} c */
function onBeforeAttack(b, c) {
  const a = c.attacker;
  if (a && a.side === 'enemy' && a.mem.ab) dispatch(b, a, 'before', c);
}

/** @param {Battle} b @param {KilledEv} c */
function onKill(b, c) {
  const v = c.victim;
  if (!v || v.side !== 'enemy' || !v.mem.ab) return;
  if (dispatch(b, v, 'killed', c) && v.hp > 0) c.stopPropagation = true; // revived: not a kill for anyone else
}

/** @param {Battle} b @param {DeathEv} c */
function onDeath(b, c) {
  const u = c.unit;
  const st = stOf(b);
  if (u && u.side === 'enemy' && u.mem.ab) dispatch(b, u, 'death', c);
  if (st.deathWatch.size) for (const w of [...st.deathWatch]) { if (!w.alive) { st.deathWatch.delete(w); continue; } dispatch(b, w, 'otherDeath', c); }
}

/** @param {Battle} b @param {BurstEv} c */
function onBurst(b, c) {
  const t = c.target;
  if (!t) return;
  if (t.side === 'enemy') { if (t.mem.ab) dispatch(b, t, 'burst', c); return; }
  // 假想敌：淤困 parasite: the host's burst spreads the same element to the 4 neighbouring allies — PRTS 天赋 "（中点判定，
  // 无视目标可选性，不受迷彩制约）": every ally there, 隐匿 / untargetable / airborne 起飞 ones included (`ignoreSelect`)
  const par = /** @type {Buff | null} */ (t.findBuff('ab:parasite'));
  if (par && par.data && par.data.src) {
    const src = par.data.src;
    for (const o of alliesInTiles(b, t.tileR, t.tileC, 'plus', 1)) if (o !== t) elem(b, src, o, c.element, par.data.spread, { ignoreSelect: true });
  }
}

/** @param {Battle} b @param {number} dt */
function onTick(b, dt) {
  const list = b.enemies;
  const n = list.length;
  for (let i = 0; i < n; i++) {
    const e = list[i];
    if (!e || !e.alive || !e.mem.ab) continue;
    const ab = e.mem.ab;
    for (let j = 0; j < ab.list.length; j++) {
      const a = ab.list[j];
      if (!e.alive) break;
      if (a.tick) {
        if (!(a.sil && e.s.flags.silence)) {
          if (!(a.iv > 0)) safe(b, e, () => a.tick(b, e, a, dt));
          else {
            a._acc = (a._acc ?? 0) + dt;
            let k = 0;
            while (a._acc >= a.iv - 1e-9 && k++ < 4 && e.alive) { a._acc -= a.iv; safe(b, e, () => a.tick(b, e, a, a.iv)); }
          }
        }
      }
      if (a.fire && a.cd != null) {
        // `pause(b, e)`: the skill's prefab mode is not the current one — `Enemy.OnSwitchMode` detaches the skills of the mode
        // it leaves (EnemySkill.Detach: disabled) and `Enemy.OnTick` ticks the enabled ones only, so its cooldown stands
        // still until the mode comes back (EnemySkill.Attach keeps the timer; 공식 클라에서 확인 2026-11-14)
        if (!(a.pause && a.pause(b, e))) a.left -= dt;
        // an attack-slot skill waits for its enemy's attack slot (skillSlot); the others fire on their own cooldown
        if (slotSkill(e, ab, a)) continue;
        if (a.left <= 1e-9 && canCast(e, a.sil, b) && (!a.avail || safe(b, e, () => a.avail(b, e, a))) && (!a.cond || safe(b, e, () => a.cond(b, e, a)))) {
          a.left = Math.max(TICK, a.cd);
          castSkill(b, e, a);
        }
      }
    }
    if (ab.casting && ab.casting.open && e.alive) projCastOver(b, e, ab);
    // a held channel's cast played out (castLength: its `until`) — the cuts and the open casts end through onSkillCut
    if (ab.casting && ab.casting.hold && !ab.casting.open && ab.casting.chan && b.time >= ab.casting.until - 1e-9) chanEnd(b, e, ab.casting);
  }
}

/**
 * Cast skill ability `a` of enemy `e` now (its cooldown already set); `k` = the cast record onSkillSlot just opened
 * (`ab.casting`), null for a skill on its own cooldown (onTick).
 * @param {Battle} b @param {Unit} e @param {EnemyAbility} a @param {AbCast | null} [k]
 */
function castSkill(b, e, a, k = null) {
  a.casts = (a.casts ?? 0) + 1;
  e.skillAnimUntil = b.time + 0.5;
  // the cast's events name the official ability (docs/SIM.md events; the client binds the enemy's effects and
  // sounds by it — the prefab's `Skills/<name>`, research of the client's UnitMode.GenerateSignalId): fx
  // 'enemySkill' { id, ability, n } as it starts, and `ability` / `caster` on every fx the cast makes now. A skill whose
  // ability plays a three-part channel (`skillCast.*.chan`, chanCast) tells the view how long it lasts (chanView). When
  // its fire (the cast's start) returns the unit it casts on — or the units, first the main one — that target is `tgt`
  // (and all of them `tgts` when there are more): the channel's link line and the way it faces, the effects the
  // client plays on the cast's targets as it starts (`_castTargetEffects`, ON_CAST_START — 鼠王's DriftSand / SandStorm,
  // 乌顶巨角卢鲁's skill, 假想敌：械's SommonSquad). A fire that returns `{ faceTo: unit }` names only the unit its ability
  // turns to (`_faceToTarget`): `face` — the way its channel's set is chosen, none of the cast's effects (重弩突袭者's
  // CrossAttack, whose bolt leaves at the spell: the view would fly a target's trail from the cast's start). An ability
  // whose whole fire waits for the spell (a plain `atStrike`) names that unit by its `faceTo(b, e, a)` hook instead, run
  // as the cast starts with no other effect (扎罗's FearCage, “复仇者”'s Rush)
  const s = a.name ? e.mem.ab.sk[a.name] : null;
  const ch = chanCast(s && s.cast);
  const p = a.name ? b.fx('enemySkill', { x: e.x, y: e.y, id: e.id, ability: a.name, n: a.casts, ...(ch ? chanView(e, ch, s.bb) : null), ...(s ? castView(e, s, !ch) : null) }) : null;
  if (ch && k) { k.chan = true; k.hold = !!ch.chan.wait; }
  // `atStrike`: its effect waits for the frame its ability waits for (castStrikeAt) — nothing when the cast is cut, the enemy
  // gone or another cast begun before it. As a function it is that effect, and `fire` the cast's start (what lasts while
  // it casts: BuffDuringCasting's buffs, its target taken)
  const miss = castMiss(b, e, s);   // (its 命中率 is rolled as the cast starts, before its targets are taken)
  const run = (/** @type {AbFn} */ fn) => {
    const prev = b._castAbility, prevMiss = b._castMiss;
    b._castAbility = a.name ? { id: e.id, ability: a.name } : null;
    b._castMiss = miss;
    try { return safe(b, e, () => fn(b, e, a)); } finally { b._castAbility = prev; b._castMiss = prevMiss; }
  };
  // (a skill on its own cooldown, `k` null, casts no attack slot: a plain `atStrike` fires at once, a split one keeps its
  // two parts apart by the same frame, cut only by the enemy's death)
  const part = typeof a.atStrike === 'function' ? a.atStrike : null;
  // (castStrikeAt's null — a parallel group, a sequence after a projectile — compares as no frame, like 0)
  const at = a.atStrike && (k || part) && s ? /** @type {number} */ (castStrikeAt(e, s.cast, s.bb)) : 0;
  // the spell of an attack-slot cast whose EnemySkill has `_castLikeAttack` (an ATTACK family ability): 麻痹 interrupts it as
  // it would a normal attack's strike (ai.js palsyInterrupt) — 假想敌：丛生's Critical
  const likeAttack = !!(k && a.atStrike && s && s.cast && s.cast.likeAttack);
  const spell = (/** @type {AbFn} */ fn) => (likeAttack && palsyInterrupt(b, e) ? null : run(fn));
  // a plain `atStrike` whose ability takes its targets as the cast starts (no `sel`): the unit its `faceTo` names then is its
  // input target — gone at the strike, nobody is struck (strikeOver)
  /** @type {unknown} */
  let aim = null;
  const t = at > 1e-9 && !part ? null : part || !a.atStrike ? run(/** @type {AbFn} */ (a.fire)) : spell(/** @type {AbFn} */ (a.fire));
  if (p) castTargets(p, e, t);
  if (p && a.faceTo && p.face == null && p.tgt == null) castTargets(p, e, { faceTo: aim = run(/** @type {AbFn} */ (a.faceTo)) });
  // (its target named only now: the turn as the cast starts — Battle._ev saw the payload before)
  if (p) enemyCastTurn(b, p);
  if (at > 1e-9) {
    afterCast(b, e, s?.cast, at, () => {
      if (!e.alive || (k && (e.mem.ab.casting !== k || !stillCasts(b, e) || e.castSwing))) return;
      const gone = !part && !(s && s.cast && s.cast.sel) && isUnit(aim) && !(aim.alive && aim.deployed);
      strikeOver(b, e, s, gone ? NO_TARGET : spell(part ?? /** @type {AbFn} */ (a.fire)));
    });
  } else if (part) spell(part);
}

/**
 * Put the target(s) a cast's fire returned on its 'enemySkill' payload `p`: `tgt` the first unit other than the caster, `tgts`
 * every one when there are more (a fire's other return values — an fx payload, a flag — name no target); `{ faceTo: unit }`
 * puts that unit on `face` alone (castSkill).
 * @param {Record<string, unknown>} p @param {Unit} e @param {unknown} t
 */
function castTargets(p, e, t) {
  if (t && typeof t === 'object' && !Array.isArray(t) && 'faceTo' in t) {
    const f = /** @type {{ faceTo: unknown }} */ (t).faceTo;
    if (isUnit(f) && f !== e) p.face = f.id;
    return;
  }
  const ids = (Array.isArray(t) ? t : [t]).filter((u) => isUnit(u) && u !== e).map((u) => /** @type {Unit} */ (u).id);
  if (!ids.length) return;
  p.tgt = ids[0];
  if (ids.length > 1) p.tgts = ids;
}

/**
 * An enemy's cast turns it as it starts (fx 'enemySkill' payload `p` { id, ability, face | tgt, swing }; Battle._ev for every
 * such fx, castSkill again once its fire named the target): the ability's facing flag (`AbstractAnimatedAbility.OnCastStart`
 * → `DealWithFaceDirection`, the data's `face`, none = 1) — 1 toward the unit `face`, else `tgt` (ai.js enemyTurnToward),
 * 3 to its front (enemyFaceFront) — read from the record the view reads it from (render/units.js onEnemySkill): its
 * three-part channel's (chanCast, or the attack's channel `attackAnim.chan` of that ability), else its one clip's
 * (castClip; none when its own swing plays the cast, `swing`), else it turns nowhere. So the clip a fixed-direction shot
 * leaves by (helpers.js fixedShotFrom) is the one the view plays.
 * @param {Battle} b @param {unknown} p
 */
export function enemyCastTurn(b, p) {
  if (!p || typeof p !== 'object') return;
  const o = /** @type {Record<string, unknown>} */ (p);
  const e = o.id != null ? b.unitById(/** @type {number} */ (o.id)) : null;
  if (!e || e.side !== 'enemy' || !e.alive || typeof o.ability !== 'string') return;
  const raw = /** @type {{ skillCast?: Record<string, AbCastRec>, attackAnim?: { face?: unknown, chan?: ChanRec & { ability?: unknown } } }} */ (e.def?.raw || {});
  const sc = raw.skillCast?.[o.ability.toLowerCase()] ?? null;
  const rec = chanCast(sc), ac = raw.attackAnim;
  const one = rec ? rec : ac?.chan && ac.chan.ability === o.ability && typeof ac.chan.loop === 'string' ? ac : o.swing ? null : castClip(e, sc, null)?.rec;
  if (!one) return;
  const face = one.face ?? 1;
  const ft = o.face ?? o.tgt, t = ft != null ? b.unitById(/** @type {number} */ (ft)) : null;
  if (face === 1 && t) enemyTurnToward(e, t.x, t.y);
  else if (face === 3) enemyFaceFront(e);
}

/** Whether `u` is a unit of the battle (an operator, a summon, an enemy). @param {unknown} u @returns {u is Unit} */
const isUnit = (u) => !!u && typeof u === 'object' && 'side' in u && (u.side === 'ally' || u.side === 'enemy') && 'id' in u && u.id != null;

/** The cast record of `cast` that plays a three-part channel — itself, else a child of its sequence (死亡之眼's LineAttack) — or null. @param {AbCastRec | null | undefined} cast @returns {AbCastRec & { chan: ChanRec } | null} */
function chanCast(cast) {
  if (!cast) return null;
  if (cast.chan && cast.chan.loop) return /** @type {AbCastRec & { chan: ChanRec }} */ (cast);
  for (const c of cast.subs || []) { const r = chanCast(c); if (r) return r; }
  return null;
}

/**
 * How long the view plays a skill's three-part channel (ThreePartChannelingAnimation, `skillCast.*.chan`; render/units.js
 * onEnemySkill reads its clips from the same record): `UpdatePlaybackSpeed` fits begin, loop and end into the ability's
 * time (`get_cooldown` — castLength of the channel's record) → `dur`; with `_waitForAttachFinishEvent` (`chan.wait`) the
 * loop lasts until the owner's attack-finish event instead (`DoPlayAnimation`, at most 360 s) → `hold` 1: its end clip
 * comes on that event ('enemyAttackFinish', projCastOver), and the cast's end sends 'enemySkillEnd' (onSkillCut, onTick),
 * which stops the channel without its end clip (`OnCastFinish` only clears the coroutine). Of the held channels only a
 * RangedAttack with `_fireAttackFinishWhenProjectileInvalid` (`projFin`) sends that event, as its projectile is gone; no
 * clip of theirs has an OnAttackFinished Spine event and no buff of theirs an InterruptAbility `_emitAttackFinishOnly`, so
 * 节日爵士乐手's `fire` (no such flag) loops to its cast's end and plays no end clip. 공식 클라에서 확인.
 * @param {Unit} e @param {AbCastRec & { chan: ChanRec }} ch @param {Record<string, number>} bb
 */
function chanView(e, ch, bb) {
  if (ch.chan.wait) return { hold: 1 };
  const dur = castLength(e, ch, bb);
  return dur > 0 ? { dur: Math.round(dur * 1000) / 1000 } : null;
}

/**
 * The cast of cast record `k` (castSkill marked it `chan`) is over — cut, an open cast's projectile gone, or a held
 * channel's (`hold`) time run: 'enemySkillEnd' (once). The view stops the channel there: the client's
 * ThreePartChannelingAnimation.OnCastFinish clears its coroutine, so an end clip it had not reached is not played (a timed
 * channel's comes inside its `dur`, a held one's on its attack-finish event — projCastOver) and the enemy's next state
 * plays its own clip (Enemy AttackState → MOVE: its walk, or Idle). 공식 클라에서 확인.
 * @param {Battle} b @param {Unit} e @param {AbCast} k
 */
function chanEnd(b, e, k) {
  if (!k.chan || !k.a.name) return;
  k.chan = false;
  if (e.alive) b.fx('enemySkillEnd', { x: e.x, y: e.y, id: e.id, ability: k.a.name });
}

/**
 * Whether cooldown ability `a` of enemy `e` is cast at an attack slot: a skill of the enemy's table whose prefab was read
 * (`ab.sk[name].cast`, data/enemies.json `skillCast` — every one of the mode has the ATTACK and / or COMBAT family), on
 * an enemy that makes normal attacks — through the engine (ai.js enemyHasAttack) or through its kit's own attack loop
 * (`ab.ownAttack`: 假想敌：管 / 弦, “萨米的意志”, bosses.js ownAttackTurn — the loop offers its turn through the same hook).
 * An unarmed enemy (applyWay NONE / ATK 0) whose prefab's mode has an Attack ability that can be ready (enemies.json
 * `attackAbility`: one with a clip, or the clip-less EmptyActiveAbility of 枯朽萃聚使徒, cooldown 0) has the slot too,
 * without swinging: the client's `AttackWrapper.SearchTarget` asks `Unit.hasAttack` (= the mode's `_attack` ability), not
 * the table, then whether it `isReady` (a passive EmptyAbility, 圆仔's, never is). One without casts no skill at the
 * attack slot: the mode's other enemies of that kind (圆仔 `Show`, 转译基底·α `ChangeTo*`, 刺胄之弹 `Boom`) have their
 * skills cast by their talents' `TriggerEnemySkill`, which their kits model as their own triggers (공식 클라에서 확인).
 * @param {Unit} e @param {AbState} ab @param {EnemyAbility} a
 */
function slotSkill(e, ab, a) {
  const s = a.name != null ? ab.sk[a.name] : null;
  const slot = enemyHasAttack(e) || !!ab.ownAttack || !!(e.def && e.def.raw && e.def.raw.attackAbility && !(e.profile && e.profile.noAttack));
  return !!(s && s.cast) && slot;
}

/**
 * An attack slot of enemy `e` (the `enemySkillSlot` hook, ai.js enemyAttack; docs/rules/sim.md 「적 스킬 = 일반 공격 차례」):
 * the client's `Enemy.AttackWrapper.SearchTarget` — with the main attack ready, the enemy's skills of the attack family
 * that are available (`EnemySkill.CheckAvailable`: cooldown over, not silenced unless `_ignoreSilence` (our `sil`),
 * not stunned, its SP — our `avail`) and whose trigger lets them (`CheckTrigger`, `skillCast.trig`: 'main' = without one,
 * what the attack trigger found this tick — `found` —, always when blocked; 'search' = its own search, our `cond`, once
 * every SEARCH_TARGET_TICKS, an unavailable skill searching nobody) are gathered, the highest `priority` wins and ties are drawn
 * (`IBattleRandom.Uniform`) — then `Cast` casts it in place of the normal attack and restarts the main attack's cooldown
 * (`ResetCooldown(true)`). The skill's own cooldown stands still while it casts (`EnemySkill.OnTick`: not while
 * `isCasting`) and restarts as the cast ends (`_OnCastFinish` → `m_cooldownTimer.Reset`): ready again cooldown + cast
 * later. `resetMain` (`_resetMainAbilityCdWhenCastEnd`): the main attack's cooldown restarts as the cast ends too, the
 * full interval (`waitFirst`) or none. Which wrapper looks depends on the block: a blocked enemy is in the COMBAT state
 * (`Enemy.States.MoveState.OnTick` switches to it as soon as `blocker` is set, before `_SearchAttackTarget`) and
 * `CombatWrapper._PickAbility` takes only the COMBAT family, an unblocked one only the ATTACK family (`skillCast.family`
 * = `_familyMask`: bit 1 ATTACK, bit 2 COMBAT; `EnemySkill.CheckFamilyMask`). A cast already started goes on when a block
 * comes (`AttackState.OnTick` does not look at the blocker).
 * @param {Battle} b @param {{ enemy: Unit, found?: boolean, cast: { dur: number, atkCd?: number } | null }} c `found` false: the
 *   attack trigger found nobody this tick
 */
function onSkillSlot(b, c) {
  const e = c.enemy;
  const ab = e && e.mem && e.mem.ab;
  if (!ab || c.cast || !e.alive) return;
  const family = e.blockedBy ? FAMILY_COMBAT : FAMILY_ATTACK;
  const all = ab.list.filter((/** @type {EnemyAbility} */ a) => a.fire && a.cd != null && slotSkill(e, ab, a));
  const pri = (/** @type {EnemyAbility} */ a) => ab.sk[/** @type {string} */ (a.name)].pri;
  all.sort((/** @type {EnemyAbility} */ p, /** @type {EnemyAbility} */ q) => pri(q) - pri(p));
  /** Whether `a` is available and its trigger lets it cast (`EnemySkill.CheckTrigger`; `force`: a search out of its period). */
  const takes = (/** @type {EnemyAbility} */ a, force = false) => {
    if (!(/** @type {number} */ (a.left) <= 1e-9) || !canCast(e, a.sil, b)) return false;
    // a skill of a mode the enemy is not in is detached (`EnemySkill.Detach` → `isEnabled` false: `CheckAvailable` refuses it)
    if (a.pause && safe(b, e, () => /** @type {NonNullable<EnemyAbility['pause']>} */ (a.pause)(b, e))) return false;
    const cast = ab.sk[/** @type {string} */ (a.name)].cast;
    if (!((cast.family ?? FAMILY_ATTACK | FAMILY_COMBAT) & family)) return false;
    if (a.avail && !safe(b, e, () => /** @type {AbFn} */ (a.avail)(b, e, a))) return false;
    if (cast.trig === 'never' || (cast.trig === 'main' && family === FAMILY_ATTACK && c.found === false)) return false;
    if (cast.trig === 'search') {
      if (!force && b.tickCount < (a.searchAt ?? 0)) return false;
      a.searchAt = b.tickCount + SEARCH_TARGET_TICKS;
    }
    return !a.cond || !!safe(b, e, () => /** @type {AbFn} */ (a.cond)(b, e, a));
  };
  const first = all.find((/** @type {EnemyAbility} */ a) => takes(a));
  if (!first) return;
  // the others of its priority: an unblocked enemy's search again whatever their period (`AttackWrapper.SearchTarget` forces
  // them, those before it too), a blocked one's are asked once (`CombatWrapper._PickAbility`)
  const at = all.indexOf(first);
  const best = [first, ...all.filter((/** @type {EnemyAbility} */ a, /** @type {number} */ i) => a !== first && pri(a) === pri(first)
    && (family === FAMILY_ATTACK || i > at) && takes(a, family === FAMILY_ATTACK))];
  const a = best.length > 1 ? b.rng.pick(best) : best[0];
  const cast = ab.sk[a.name].cast;
  // a cast that waits for its projectile (`proj`) and whose kit tells when that projectile is gone (`a.projAlive`): open,
  // until onTick sees it gone (projCastOver) and the ability's own time has run (`min`), at most PROJ_WAIT_MAX
  const open = !!(a.projAlive && waitsProj(cast));
  const own = castLength(e, cast, ab.sk[a.name].bb);
  const dur = open ? PROJ_WAIT_MAX : own;
  a.left = Math.max(TICK, a.cd + dur);
  c.cast = { dur, atkCd: cast.resetMain && !open ? dur + (cast.waitFirst ? e.s.interval : 0) : e.s.interval };
  ab.casting = dur > 0 ? { a, cast, until: b.time + dur, dur, open, min: open ? b.time + own : 0 } : null;
  castSkill(b, e, a, ab.casting);
  // a skill whose spell casts another one at once (TriggerEnemySkill with `_interruptCurAbility`, e.g. 复核洋流使者's
  // `0` → `1`): its fire hands that cast back (`a.next` = { dur }) and the slot plays it instead, cut like any skill cast
  const nx = /** @type {{ dur: number, a?: EnemyAbility, cast?: AbCastRec } | null | undefined} */ (a.next);
  if (nx) {
    a.next = null;
    c.cast = { dur: nx.dur, atkCd: e.s.interval };
    ab.casting = nx.dur > 0 ? { a: nx.a ?? a, cast: nx.cast ?? cast, until: b.time + nx.dur, open: false } : null;
  }
}

/**
 * A forced cast of skill ability `a` of enemy `e` — the client's `Nodes.TriggerEnemySkill` (a talent buff's node) →
 * `Enemy.TriggerEnemySkill`, 공식 클라에서 확인: `_checkSkillReady` asks `EnemySkill.CheckAvailable` (its cooldown over — `a.cd`
 * when the kit gives one —, not silenced unless `_ignoreSilence`, and its ability `isReady`: not while it casts);
 * `_clearPalsyingBuffBeforeTrigger` (`clearPalsy`) takes the 麻痹 buff off first (the palsy state then lets it go —
 * `PalsyState.CheckSwitchOut`); `_interruptCurAbility` (`interrupt`) cuts the swing or skill cast running. The cast goes
 * through the attack wrapper (the combat one when blocked — the skill's `_familyMask` must hold that family), from any
 * state but a stun's (`StunState.CheckSwitchOut`): `AttackWrapper.Cast` restarts the main attack's cooldown, the enemy
 * stands for the cast (castLength) and the skill's cooldown restarts as it ends — as an attack slot's cast (onSkillSlot).
 * Returns true when it casts.
 * @param {Battle} b @param {Unit} e @param {EnemyAbility} a @param {{ interrupt?: boolean, clearPalsy?: boolean }} [opts]
 */
export function triggerEnemySkill(b, e, a, { interrupt = true, clearPalsy = false } = {}) {
  const ab = e && e.mem && e.mem.ab;
  const s = ab && a.name ? ab.sk[a.name] : null;
  if (!ab || !s || !s.cast || !e.alive) return false;
  if ((a.cd != null && !((a.left ?? 0) <= 1e-9)) || (ab.casting && ab.casting.a === a && e.castLeft > 0 && !e.castSwing)) return false;
  if (a.pause && safe(b, e, () => /** @type {NonNullable<EnemyAbility['pause']>} */ (a.pause)(b, e))) return false;
  if (!canCast(e, a.sil, b)) return false;
  if (!((s.cast.family ?? FAMILY_ATTACK | FAMILY_COMBAT) & (e.blockedBy ? FAMILY_COMBAT : FAMILY_ATTACK))) return false;
  if (clearPalsy) {
    const p = e.buffs.length ? e.findBuff('palsy') : null;
    if (p) b.removeBuff(e, p);
    e.palsyUntil = -Infinity;
  } else if (b.time < /** @type {number} */ (e.palsyUntil) - 1e-9) return false;
  if (interrupt) {
    if (e.castLeft > 0 && !e.castSwing) interruptEnemyCast(b, e);
    else if (e.swing || e.castSwing) { e.swing = null; e.castLeft = 0; e.castCuts++; }
    e.atkStandUntil = -Infinity;
  }
  const cast = s.cast, dur = castLength(e, cast, s.bb);
  if (a.cd != null) a.left = Math.max(TICK, a.cd + dur);
  e.atkCd = cast.resetMain ? dur + (cast.waitFirst ? e.s.interval : 0) : e.s.interval;
  ab.casting = dur > 0 ? { a, cast, until: b.time + dur, dur, open: false } : null;
  enemyCastStand(b, e, dur);
  castSkill(b, e, a, ab.casting);
  return true;
}

/** Does cast record `cast` wait for a projectile — itself, or a child of its sequence (死亡之眼's LineAttack)? */
/** @param {AbCastRec | null | undefined} cast @returns {boolean} */
const waitsProj = (cast) => !!cast && (!!cast.proj || (cast.kind === 'seq' && (cast.subs || []).some(waitsProj)));

/**
 * The longest an open cast (projCastOver) lasts, s: a finite bound standing for the client's `LARGE_TIME` wait — the
 * cast's end is sent as a cut stand (snapshot `standCut`) when the projectile goes; every kit's channel ends far earlier.
 */
const PROJ_WAIT_MAX = 60;

/**
 * The open cast of enemy `e` (onSkillSlot: a ranged ability with `_waitForProjectileInvalid` whose kit gives
 * `projAlive(b, e, a)`) ends as soon as its projectile is gone and the ability's own time is over — the client's
 * `RangedAttack.<OnWaitForPostDelay>` waits while `_CheckProjectileValid` (`AsyncUtil.WaitWhileForFixedSeconds`), then,
 * without `_waitForAnimEndWhenProjectileInvalid` (none of the kits that open one; `_minPostDelayWhenProjectileInvalid` is
 * read only with it), waits what is left of the ability's duration (`m_cachedDuration` − the time since the cast began,
 * when positive — our castLength: W `C4`'s clip 4.8 s outlasts its 3.2 s charge, a channel without a clip has its attack
 * time, the enemy's attack interval for `_timeMode` 0) and finishes: the enemy walks and attacks again and the skill's
 * cooldown restarts then (`EnemySkill._OnCastFinish`; the finish runs through the same path as a cut, interruptEnemyCast →
 * onSkillCut). 공식 클라에서 확인 2026-11-14.
 * @param {Battle} b @param {Unit} e @param {AbState} ab
 */
function projCastOver(b, e, ab) {
  const k = ab.casting;
  if (!k || !k.open) return;
  const early = b.time < /** @type {number} */ (k.min) - 1e-9;
  // (a held channel whose ability sends the attack-finish event as its projectile goes is watched before its own time too —
  // from its projectile's leaving: the client waits for it only after the spell, `live`)
  const fin = !!(k.chan && k.hold && !k.fin && chanCast(k.cast)?.projFin);
  if (early && !fin) return;
  if (safe(b, e, () => /** @type {AbFn} */ (k.a.projAlive)(b, e, k.a))) { k.live = true; return; }
  if (fin && early && !k.live) return;
  if (fin) {
    // `_fireAttackFinishWhenProjectileInvalid`: the event comes as the projectile is gone (RangedAttack.<OnWaitForPostDelay>);
    // the channel's loop ends on it and its end clip plays while the cast waits out the rest of its time — when nothing
    // is left the cast finishes in the same tick and the channel's coroutine is cleared before it sees the event: no end
    // clip (CoroutineSimulator: a nested routine that ends resumes its parent at once). 공식 클라에서 확인.
    k.fin = true;
    if (early) {
      if (e.alive && k.a.name) b.fx('enemyAttackFinish', { x: e.x, y: e.y, id: e.id, ability: k.a.name });
      return;
    }
  }
  interruptEnemyCast(b, e);
  if (ab.casting === k) ab.casting = null;   // the cast was no longer playing (castLeft cut elsewhere)
}

/**
 * Enemy `e`'s skill cast was cut short (the `enemySkillCut` hook: ai.js cutEnemySwing — a stun, freeze, sleep, 浮空, 失衡,
 * fear, leaving the field, or its kit's interruptEnemyCast). The client finishes the ability INTERRUPTED and
 * `EnemySkill._OnCastFinish` runs for any reason: the skill's cooldown restarts now (`m_cooldownTimer.Reset`, paused while
 * it cast), the main attack's too with `resetMain` (`ResetCooldown(_resetCdWaitFirstPeriod)`); the ability's `onCut` ends
 * what lasted only while it cast (BuffDuringCasting's buffs). The view hears the cut as 'enemySkillEnd' — a channel's
 * through chanEnd, a cast that is no channel here: `AbilityStandard.OnCastEnd` raises ON_CAST_END whatever the finish
 * reason and its ON_SPELL_ON never comes (`OnSpellStart` runs only in a cast still going), so its cast effects of the end
 * come now and those of its spell not at all — whatever cut it (a 浮空, 失衡, fear or kit cut shows no view flag; an open
 * cast's end, projCastOver, comes this way too; 공식
 * 클라에서 확인, docs/rules/fx.md 「적 범위 공격의 경고 칸」 주문·시전 끝).
 * @param {Battle} b @param {{ enemy: Unit }} c
 */
function onSkillCut(b, c) {
  const e = c.enemy;
  const ab = e && e.mem && e.mem.ab;
  const k = ab && ab.casting;
  if (!k) return;
  ab.casting = null;
  if (!(b.time < k.until - 1e-9)) return;
  if (k.chan) chanEnd(b, e, k);
  else if (!chanCast(k.cast) && e.alive && k.a.name) b.fx('enemySkillEnd', { x: e.x, y: e.y, id: e.id, ability: k.a.name });
  k.a.left = Math.max(TICK, k.a.cd);
  if (k.cast.resetMain) e.atkCd = k.cast.waitFirst ? e.s.interval : 0;
  if (k.a.onCut) safe(b, e, () => k.a.onCut(b, e, k.a));
}

/**
 * 圣堂剑士 (enemy_10087_hlchgr, 悬赏·特异II) — 赐我力量！ spends ammo (docs/rules/sim.md 「성당 검사」, 공식 클라에서 확인: prefab
 * Skills/ForeverEnhance, buff templates hlchgr_t / hlchgr_s). The bullets are its SP (spData maxSp / initSp, increment 0; prefab
 * `_showSpAsBulletMode`), sent as its SP bar (`e.lpAmmo`, snapshot.js unitTuple). Every SkillTrigger.interval s
 * (hlchgr_t[skill_trigger], while hlchgr_t[stack_mark] < max_stack_cnt) a forced cast of ForeverEnhance (TriggerEnemySkill
 * `_checkSkillReady` — a bullet left, not while it casts —, `_interruptCurAbility`, `_clearPalsyingBuffBeforeTrigger`;
 * triggerEnemySkill — stunned / frozen / asleep: no cast, no bullet, no count): it stands for the Skill clip (`_timeMode` 1,
 * 1 s; BuffDuringCastingFixed holds 缴械 meanwhile) and spends its bullet as the cast starts; at the clip's attack event (its
 * BuffToOwner `_runActionOnEvent` ON_SPELL_ON) hlchgr_s[enhance] adds one stack — atk_add to the stored atk (MULTIPLIER),
 * move_speed_add to the stored move_speed (start 1, FINAL_SCALER) —, a cast cut before it (a stun) none.
 * Kept here, not in enemies/special.js: that file cannot import triggerEnemySkill from this one.
 * @type {EnemyKit}
 */
const kitForeverEnhance = (ab) => {
  const sk = ab.sk.ForeverEnhance;
  if (!sk) return [];
  const maxCasts = T(ab, 'SkillTrigger.max_stack_cnt') ?? Infinity;
  const cost = Math.max(0, sk.sp ?? 1);
  const atk0 = T(ab, 'AttributeStorage.atk') ?? 0, move0 = T(ab, 'AttributeStorage.move_speed') ?? 1;
  let ammo = { left: 0, max: 0 };
  let n = 0;   // the stacks so far
  return [{
    name: sk.name,
    iv: T(ab, 'SkillTrigger.interval') ?? 6,
    spawn(b, e) {
      ammo = spAmmo(e);
    },
    tick(b, e, a) {
      if (n >= maxCasts || !(ammo.left >= cost)) return;
      triggerEnemySkill(b, e, a, { clearPalsy: true });
    },
    fire() { ammo.left -= cost; },
    atStrike(b, e) {
      n++;
      b.addBuff(e, { key: 'ab:enhance', persist: true, mods: { atkPct: atk0 + n * (sk.bb.atk_add ?? 0), moveMul: move0 + n * (sk.bb.move_speed_add ?? 0) } });
    },
  }];
};

// ---------------------------------------------------------------------------------------------------------------
// KITS: enemyKey → (ab, e, battle) => ability list. One line per key (name · what), in the family files
// (enemies/*.js); spread here in the original order — the same keys in the same order as before the split.

export const KITS = /** @type {Readonly<Record<string, EnemyKit>>} */ (Object.freeze({
  ...INVISIBLE_KITS,
  ...TIMES_KITS,
  ...ELEMENT_KITS,
  ...DOT_KITS,
  ...REFLECTION_KITS,
  ...REBORN_KITS,
  ...CRITIC_KITS,
  ...FLY_KITS,
  ...SPECIAL_KITS,
  ...BOUNTY_KITS,
  ...LEADER_KITS,
  enemy_10087_hlchgr: kitForeverEnhance,                             // 圣堂剑士 · spends ammo (every 6 s, 5 bullets) for permanent speed/ATK
}));

/** Keys deliberately left to their data stats (reason). */
export const STATS_ONLY = Object.freeze({
  enemy_1000_gopro_2: 'plain melee', enemy_1001_bigbo: 'plain leader (bounty)', enemy_1005_yokai: 'FLY, no attack (engine)',
  enemy_1005_yokai_2: 'FLY ranged (engine)', enemy_1005_yokai_3: 'FLY ranged (engine)', enemy_1006_shield: 'heavy defender',
  enemy_1006_shield_2: 'heavy defender', enemy_1006_shield_3: 'heavy defender', enemy_1007_slime: 'plain',
  enemy_1010_demon: 'plain', enemy_1010_demon_2: 'plain', enemy_1041_lazerd: 'FLY arts (engine)', enemy_1041_lazerd_2: 'FLY arts (engine)',
  enemy_1043_zomsbr: 'regen is data (hpRecoveryPerSec 80)', enemy_1061_zomshd: 'regen is data (hpRecoveryPerSec 200)',
  enemy_1046_agent: 'plain', enemy_1071_dftman: 'plain', enemy_1092_mdgint: 'plain (bounty)',
  enemy_1251_lysyta: 'R-series armour interaction absent', enemy_1251_lysyta_2: 'same',
  enemy_1252_lysytb_2: 'same', enemy_1254_lypa_2: 'no listed ability', enemy_1325_cbgpro: 'plain', enemy_1325_cbgpro_2: 'plain',
  enemy_1381_winman: 'plain', enemy_1381_winman_2: 'plain', enemy_1387_winshd: '封冻/供暖器 zones absent', enemy_1415_mmkabi_2: 'chains absent',
  enemy_1137_plasm: 'plain', enemy_1433_dsbasi: 'plain', enemy_1433_dsbasi_2: 'plain',
  enemy_2002_bearmi: 'plain', enemy_2002_bearmi_2: 'plain',
  enemy_9012_acloon: '炎佑 is a bond summon (bonds.js)', enemy_9024_acsgnt: '“不眠雪山” is a bond summon (bonds/giant.js)',
  enemy_10040_cnvbln: '狂欢时刻 absent', enemy_10043_sailor: 'no rope bridge on a battle field; its speed-up as the 盐坨子炮 drops it is devices.js fireCannon',
  enemy_10073_mpcar: 'plain', enemy_10124_uashld_2: 'taunt is data; 矿工游击队 absent',
  enemy_10018_sgrobh: 'its two targets are its DuoRangedAttack (data `attackAnim…duo`, ai.js enemyTargets); its gem-tile Global mode needs an event system absent here',
  // 规程's update of 2026-12-02: two new escorts with no talent and no skill in their records (乌萨斯突击者队长's block weight
  // 2 is its prefab's `_blockVolume`, data `blockVolume`)
  enemy_1111_ucommd_2: 'plain (no talent or skill in its record)', enemy_1401_pogpro_2: 'plain (no talent or skill in its record)',
  // 规程's own units of our side, named only by its enemy effects' `enemy_exclude` (they are no enemy there): 莱塔尼亚's
  // summons (bonds/walker.js) and 宝藏探机's chest (bands/battle.js)
  enemy_9025_aclts: '“一个小节” is a bond summon (bonds/walker.js)', enemy_9026_acltm: '“一个乐部” is a bond summon (bonds/walker.js)',
  enemy_9038_achest: '“模拟宝藏” is a 指令 device of our side (bands/battle.js)',
});

// 圣杯 damage sharing (PRTS 愧悔魂灵圣杯: "令半径1.7范围内未受其他…圣杯影响的行动方式为地面的敌方单位受到的伤害降低至5%
// （…对斩杀伤害无效，不可对空），以此减少的伤害以真实伤害的形式由自身承担"; official buff enemy_lrrook[dmgCore] ON_TAKE_DAMAGE:
// skip a damage flagged INSTANT_KILL_LIKE_DAMAGE → CheckMotionMode WALK → DamageScale (ANY_ATTACK, × takeDmg.damage_scale,
// the removed part to `delta_damage`) → FixedValueDamage PURE of |delta_damage| on the chalice): a ground enemy near a
// living chalice keeps `share` (0.05) of the damage, the chalice takes the rest as true damage; the first chalice in
// range takes it. Until upstream 0f88afbb the enemy kept 95 % and the chalice took 5 % of the same type.
// Event priority LOWEST (−3000; the CreateBuff of enemy_lrook[dmgCtrl] and the chalice prefab override it — official
// client): it runs after every other buff of the hurt enemy, and its DamageScale refuses a damage already cancelled — an
// enemy's own evade / hit shield (onHitIn) or dodge comes first and leaves the chalice nothing. It scales the damage
// modifier as the graphs before it left it (official client): built after the calculation (DEF / RES, the source's
// ON_CALCULATE_DAMAGE ATK scale-ups and ON_OUTPUT_DAMAGE scales, the hurt enemy's taken multipliers — our `final`), then
// cut by the hurt enemy's shields (BlockDamage, higher priority) — the hook `hpDamage`. 限伤 (the game mode's
// OnEntityApplyModifier) comes after it, on the kept part.
/** @param {Battle} b @param {{ source: Unit | null, target: Unit, amount: number, dmg: HitEv['dmg'], credit: Unit | null }} c */
function chaliceShare(b, c) {
  const st = stOf(b);
  if (!(st.chalices != null && st.chalices > 0)) return;
  const t = c.target;
  if (!t || t.side !== 'enemy' || t.isFlying || !(c.amount > 0)) return;
  if (c.dmg.tags && (c.dmg.tags.includes('chalice') || c.dmg.tags.includes('execute'))) return; // (斩杀: 洛格斯 S1)
  for (const o of b.enemies) {
    if (!o.alive || o === t || o.defId !== 'enemy_1430_lrrook' || !o.mem.ab) continue;
    const a = o.mem.ab.list[0];
    if (!a || !(a.share > 0) || hypot(o.x - t.x, o.y - t.y) > a.r) continue;
    const kept = c.amount * a.share;
    const part = c.amount - kept;
    c.amount = kept;
    // a 无来源 burst's share stays 无来源, credited like the burst (damage.js)
    b.dealDamage(c.dmg.sourceless ? /** @type {Unit | null} */ (c.credit) : c.source, o, { amount: part, type: 'true', canDodge: false, sourceless: c.dmg.sourceless, tags: [...(c.dmg.tags || []), 'chalice'] });
    // enemy_lrrook[dmgCore] gives the hurt enemy enemy_lrrook[audio] (audioSignal enemy_lrrook_take_dmg) — a sound only
    b.fx('kitHit', { x: t.x, y: t.y, id: o.id, k: 'lrrook:share' });
    break;
  }
}
