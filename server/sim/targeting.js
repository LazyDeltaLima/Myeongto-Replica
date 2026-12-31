// server/sim/targeting.js — range tests, target filters and priorities (DESIGN §3, §5.5).
//
// Grid ranges: `[dRow, dCol]` offsets relative to facing RIGHT, rotated by the unit's direction (sim/dir.js: RIGHT
// (dr,dc), UP (dc,−dr), LEFT (−dr,−dc), DOWN (−dc,dr); row 0 = bottom). An enemy is in an attack range when its 0.1
// collider overlaps one of the absolute range tiles (body.js colliderKeys, constants.js ENEMY_COLLIDER_RADIUS) — a huge
// enemy (巨型单位) when its hit rectangle does (body.js; user playtest #5 item 10); a skill's auto-trigger range tiles and
// the tile rules take the tile containing its position (rounded half to even, detmath roundHalfEven; PRTS 作战机制
// 四舍六入五成双 — Battle.enemiesOnTiles). `rangeExtend` (ability_range_forward_extend) adds N tiles
// past the furthest cell of every row, along +dCol BEFORE rotating (DESIGN §3).
// Operator priority: (1) enemies it blocks (every blocker, ranged ones on melee tiles included — user playtest #6
// follow-up "阻挡了就一定要能打到"; Battle.blockedTargets; a healer's heal attack picks injured allies instead, blocking
// or not — ai.js acquireTargets), (2) profile priority (fly/lowDef/…),
// (3) higher enemy taunt, (4) least remaining path distance to the goal, (5) earliest spawned. Air units
// (Unit.isFlying: FLY, 近地悬浮, 浮空) need a profile that can hit them (`canHitFly`, never `groundOnly`). Enemy
// priority: sortAllyTargets. 起飞 (an ally's flag `liftoff`) = 对地规避: no ground enemy selects it (evadesGround).
// An enemy's area effects select allies with areaSelectable, its buff auras with auraSelectable (no 隐匿 ally, the one
// blocking the source included — GitHub #97; 迷彩 is not checked — DESIGN §22.12).

import { COLS, ROWS } from './constants.js';
import { normDir, rotateOffset } from './dir.js';
import { bodyDist } from './body.js';
import { roundHalfEven } from './detmath.js';

/** @import { Unit } from './units.js' */
/** @import { Battle } from './Battle.js' */
/** @import { Buff } from './battle/status.js' */

/**
 * Build the absolute tile-key list of a grid for a unit standing at (r,c) facing `dir` ('UP'|'RIGHT'|'DOWN'|'LEFT';
 * a legacy facing sign ±1 is read as RIGHT / LEFT).
 * @param {unknown} grid `[dRow, dCol]` offsets (junk is skipped, below) @param {number} r @param {number} c
 * @param {unknown} dir @param {number} [extend]
 * @returns {number[]}
 */
export function absoluteRangeKeys(grid, r, c, dir, extend = 0) {
  /** @type {number[]} */
  const keys = [];
  const seen = new Set();
  const d = normDir(dir);
  const add = (/** @type {number} */ dr, /** @type {number} */ dc) => {
    const [ar, ac] = rotateOffset(dr, dc, d);
    const rr = r + ar, cc = c + ac;
    if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) return;
    const k = rr * COLS + cc;
    if (!seen.has(k)) { seen.add(k); keys.push(k); }
  };
  // kits may hand over junk (a number, a string, [[1,'a']]): ignore anything that is not an integer [dr, dc] pair
  // instead of throwing inside the attack loop every tick
  if (!Array.isArray(grid) || !Number.isInteger(r) || !Number.isInteger(c)) return keys;
  const cells = grid.filter((p) => Array.isArray(p) && Number.isInteger(p[0]) && Number.isInteger(p[1]));
  for (const [dr, dc] of cells) add(dr, dc);
  if (extend > 0 && Number.isFinite(extend)) {
    const maxByRow = new Map();
    for (const [dr, dc] of cells) maxByRow.set(dr, Math.max(maxByRow.get(dr) ?? -Infinity, dc));
    for (const [dr, mx] of maxByRow) for (let k = 1; k <= Math.min(extend, COLS); k++) add(dr, mx + k);
  }
  return keys;
}

// extendedGrid(grid, extend): the relative form of absoluteRangeKeys' rangeExtend — one implementation with the card's
// record range (shared/loadoutRecord.js attackRangeGrid), re-exported here for the battle (Battle._refreshRange).
export { extendedGrid } from '../../shared/loadoutRecord.js';

/** Tile key of a unit's current position (rounded half to even, as body.js). @param {{ x: number, y: number }} u */
export function tileKeyOf(u) {
  const r = roundHalfEven(u.y), c = roundHalfEven(u.x);
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return -1;
  return r * COLS + c;
}

/** Key of the buff that keeps an enemy's 隐匿 source `sourceKey` switched off after a block (Battle._stealthSwitch). */
export const stealthOffKey = (/** @type {string} */ sourceKey) => `stealthOff:${sourceKey}`;

/**
 * Is enemy `e`'s 隐匿 in effect — no ally selection picks it, operator splash skips it (Battle.foesInRadius), the b.snap
 * stealth bit is set? Not while it is revealed (反隐, flag `reveal`), not while blocked, and not while every 隐匿 source
 * it holds is still switched off after its last block (flag `stealthOff`: PRTS 作战机制 §隐匿 "在被我方单位阻挡后会解除隐匿，
 * 不被阻挡的3秒后重新进入隐匿" — constants.js STEALTH_RESTORE, or the source's own "（解除阻挡N秒后恢复）").
 * @param {Unit} e
 */
export function enemyStealthed(e) {
  const f = e.s.flags;
  if (!f.stealth || f.reveal || e.blockedBy) return false;
  if (!f.stealthOff) return true;
  for (const b of /** @type {Buff[]} */ (e.buffs)) if (b.flags && b.flags.stealth && !e.findBuff(stealthOffKey(b.key))) return true;
  return false;
}

/**
 * The client's `Enemy.IsStayStill`: the enemy is not in its move state (blocked, held by a status, attacking) or waits in it
 * — and is not unbalanced (失衡). Its blinking and being born are `hidden` here (the callers' own check).
 * @param {{ time: number }} battle @param {Unit} e
 */
export function staysStill(battle, e) {
  if (battle.time < /** @type {number} */ (e.unbalanceUntil) - 1e-9) return false;
  const f = e.s.flags;
  return !!e.blockedBy || !e.moving || !(e.s.moveSpeed > 0) || !!(f.stun || f.freeze || f.bind || f.sleep || f.noMove);
}

/**
 * Can `attacker` (ally) target enemy `e` at all (ignoring range)? A profile's own exclusion `skipEnemy(e, attacker)` (a kit trait:
 * 嵯峨 劝善 "嵯峨不攻击重伤单位") keeps such an enemy out of the unit's normal targets, the enemies it blocks
 * (blockedTargets) and the target condition of its skill triggers (they pass `unit.profile`).
 * @param {Unit | null | undefined} attacker @param {Unit} e @param {object | null} [prof]
 */
export function canTargetEnemy(attacker, e, prof) {
  const profile = /** @type {{ hitSleep?: unknown, hitStealth?: unknown, canHitFly?: unknown, dollHitsFly?: unknown, groundOnly?: unknown, skipEnemy?: unknown } | null | undefined} */ (prof);
  if (!e.alive || e.hidden || !e.deployed) return false;
  const f = e.s.flags;
  if (f.untargetable || (f.sleep && !(profile && profile.hitSleep))) return false;
  if (f.stealth && !(profile && profile.hitStealth) && enemyStealthed(e)) return false;
  // `dollHitsFly`: a 傀儡师 whose <替身> state hits air (风丸 — PRTS 特性备注 「<替身>状态下可对空，由技能产生的召唤物不可对空」,
  // an upstream community report of 2026-10-15) targets flyers while substituted (Unit.trait.doll, professions.js installDollkeeper)
  if (e.isFlying && !(profile && (profile.canHitFly || (profile.dollHitsFly && attacker && attacker.trait && /** @type {{ doll?: unknown }} */ (attacker.trait).doll)))) return false;
  if (profile && profile.groundOnly && e.isFlying) return false;
  if (profile && typeof profile.skipEnemy === 'function' && profile.skipEnemy(e, attacker)) return false;
  return true;
}

/**
 * Can enemy `e` target ally `a`? `ranged` = the attack is a ranged (non-blocked) one. A stealthed ally (隐匿, the
 * 排气格栅 tile) is a target only for the enemy it blocks — PRTS 作战机制 §隐匿 "我方干员并不会因为阻挡而解除隐匿" and 索敌的
 * 概念 "敌人会在自身被干员阻挡情况下强行无视对方可选性发动攻击" (the term text "不阻挡时…" is the short form; 异常效果:
 * "隐匿与'阻挡时解除'没有直接关系"). Devices are never targets (阻隔工事: obstacles nobody can select; “双眼皮”: 迷彩 and
 * off the enemy paths — PRTS). 迷彩 (flag `camou`, term ba.camou "不阻挡时不成为敌方普通攻击的目标") works the same way:
 * PRTS 异常效果 gives both anomalies the note "与'阻挡时解除'没有直接关系" — for this target selection (an attack, a skill
 * pick, a cast condition, a normal attack on every ally in range: PRTS 选择器 "所有触发选择器通常不无视迷彩"); an area
 * effect selects with areaSelectable / auraSelectable, which do not check 迷彩. An airborne ally (起飞, flag `liftoff`) is
 * never a target of a ground enemy (evadesGround). An enemy whose 索敌不受阻挡影响 (profile `blockFree`: 自制投石机, PRTS 天赋)
 * has no blocker exception: a 隐匿 / 迷彩 ally that blocks it is no target either — so, blocked by an operator on the
 * 排气格栅 with nobody else in range, it does not attack (the official game, community report of 2026-10-06, item 24).
 * @param {Unit} e @param {Unit} a @param {boolean} [ranged]
 */
export function canTargetAlly(e, a, ranged) {
  if (!a.alive || !a.deployed || a.hidden || a.kind === 'device') return false;
  const f = a.s.flags;
  if (f.untargetable || f.sleep || f.enemyCamp) return false;   // enemyCamp: 白铁's 铁钳号, a unit of the enemy side
  if (f.trapCategory) return false;   // entity category TRAP_OR_ITEM: outOfCategory (no enemy selector takes it)
  if (ranged && (f.stealth || f.camou) && (e.blockedBy !== a || (e.profile && e.profile.blockFree))) return false;
  if (f.liftoff && evadesGround(e, a)) return false;
  return true;
}

/**
 * The MotionMask (the client's WALK_ONLY 1, FLY_ONLY 2, ALL 3) of the units of the other side the normal attack of enemy
 * record or def `d` takes in mode `form` (data/enemies.json `attackMotion` / `attackMotionModes`: its prefab's UnitMode
 * `_attack` selector — tools/build-data.mjs attackMotion): the mode named like `form` (case aside) when its modes differ,
 * else the one it comes in. 0 = not read (no rule).
 * @param {{ attackMotion?: number, attackMotionModes?: Record<string, number> } | null | undefined} d
 * @param {unknown} [form]
 * @returns {number}
 */
export function attackMotionOf(d, form) {
  const modes = d && d.attackMotionModes;
  if (modes && form != null) {
    const f = String(form).toLowerCase();
    for (const k in modes) if (k.toLowerCase() === f) return modes[k];
  }
  return /** @type {number} */ (d && d.attackMotion) | 0;
}

/** Does MotionMask `mask` take unit `u` (a flying unit needs the FLY bit 2, a ground one WALK 1)? @param {number} mask @param {{ isFlying: boolean }} u */
export function motionTakes(mask, u) {
  return (mask & (u.isFlying ? 2 : 1)) !== 0;
}

/** The client's ProfessionCategory bits: a selector's or a validator's `professionMask`. @type {Readonly<Record<string, number>>} */
export const PROF_BITS = Object.freeze({
  WARRIOR: 1, SNIPER: 2, TANK: 4, MEDIC: 8, SUPPORT: 16, CASTER: 32, SPECIAL: 64, TOKEN: 128, TRAP: 256, PIONEER: 512,
});
/** professionMask 639: every operator profession — no summon (TOKEN), no device (TRAP). */
export const PROF_OPERATORS = 639;
/** professionMask 767: the operator professions and the summons. */
export const PROF_OPERATORS_TOKENS = 767;

/** The id of an ally built from an enemy record — PRTS's 敌人类我方单位 (炎佑 enemy_9012_acloon, the walking allies). */
export const ENEMY_RECORD = /^enemy_/;

/**
 * Is ally `a` a character of the official client (an operator, a summon, a device)? Not an ally built from an enemy
 * record — the walking ones (`walks`: 莱塔尼亚's “一个小节” / “一个乐部”, 谢拉格's “不眠雪山” — content/bonds/walker.js) and the
 * flying 炎佑 (enemy_9012_acloon, content/tokens.js) —, which the client brings in as an enemy entity on the player's side
 * (the root of their prefabs is an Enemy; our token record of 炎佑 says profession TOKEN, which the client never reads).
 * A validator that reads its target as a character (AdvancedCharacterValidator, OriginCostTargetValidator) refuses it
 * whatever its mask (공식 클라에서 확인). @param {Unit} a
 */
export const isCharacter = (a) => !a.walks && !ENEMY_RECORD.test(a.defId ?? '');

/**
 * A summon the battle's global buffs (`targetCategory` 1: 临界 relics, 药枚实验) never reach though it is of the category DEFAULT:
 * 樱桃三号's 残骸 (its kit sets the mark). docs/rules/sim.md 「전술 포인트를 오가면 버프가 지워진다」. @param {Unit} a
 */
export const missesGlobalBuffs = (a) => !!a.mem.noGlobalBuffs;

/**
 * Does an ally selection of the official client with profession mask `mask` take ally `a` — the profession step of
 * TargetOptions._VerifyAdvanced, which selectors and validators run (공식 클라에서 확인): no mask (0) takes every ally; a
 * character when the bit of its profession is in the mask; an ally that is no character (isCharacter) never under a mask.
 * docs/rules/diy.md 「걷는 아군은 직업 마스크에 걸린다」.
 * @param {number | null | undefined} mask @param {Unit} a
 */
export function professionTakes(mask, a) {
  if (!mask) return true;
  if (!isCharacter(a)) return false;
  return (mask & (PROF_BITS[a.def?.profession] ?? 0)) !== 0;
}

/**
 * May an AREA effect of enemy-side `src` select ally `a` — a splash, a blast, an area skill or status, a pulse, a zone it
 * leaves, a chain / bounce jump, a 周围四格 addition (content/enemies/helpers.js areaAllies / areaAlliesInTiles / fieldAllies)?
 * PRTS 作战机制 §AOE伤害判定 "AOE的判定是对攻击范围内的每个可以被选中的敌人进行判定"; §隐匿 "隐匿效果使得获得该效果的单位无法被
 * 任何敌方的能力索敌选中"; PRTS 异常效果 §无法选择: with 隐匿, 不可选中, 无敌, 塔不可选中 or 对地规避 "常见的、来自不同阵营的
 * “选择”行为将无视这些单位进行（如同范围内不存在这个单位）", and the abilities PRTS marks "无视可选性" are those that skip
 * that check. So not:
 *   - a 隐匿 ally (flag `stealth`: 伪装服, 叙拉古 6, 伊内丝 S2, the 排气格栅 tile), even when it blocks `src`. The blocked
 *     enemy still attacks that blocker (canTargetAlly; PRTS 作战机制 "因为“阻挡优先级最高”的效果，敌人会无视一切可选性对该干员
 *     进行攻击"). Its splash, blast, zone and aura do not (GitHub #97, owner 2026-10-04; the 0.1.2 [ASSUMED] that the
 *     blocker's area also hit is withdrawn). A dead `src` (death blasts) blocks nobody;
 *   - an untargetable (不可选中) or sleeping (沉睡 = 无敌 + 无法行动) ally;
 *   - an airborne 起飞 ally when `src` walks (evadesGround — the same refusal the damage pipeline makes);
 *   - an ally of entity category TRAP_OR_ITEM (flag `trapCategory`, outOfCategory) — `ignoreSelect` damage too.
 * An invulnerable (`invulnerable`, 无敌) ally is still selected, as by canTargetAlly — a known deviation from 无法选择
 * [ASSUMED, DESIGN §21.22] (its damage is 0 anyway). 迷彩 (flag `camou`) is not checked: the area effects that call this
 * are splash-type, 中点判定 / 格子判定, auras or carry a PRTS "无视迷彩" note (gamedata_const ba.camou "（无法躲避溅射类
 * 攻击）"; PRTS 异常效果 迷彩 "所有光环类能力、以及涉及中点判定/格子判定的效果均不受迷彩制约"; PRTS 选择器 "非弹道类型的溅射
 * 攻击会自动无视迷彩") — the few without any of these are listed [ASSUMED] in DESIGN §22.12. `src` null (an effect with no
 * selecting enemy): 隐匿 still applies, 对地规避 not. Abilities PRTS marks "无视无法选择 / 无视(目标)可选性" never call
 * this (【污染秽蚀】, 【盲信之誓】, 萨卡兹悖谬暴虐兵长's 暴击, 假想敌：淤困's burst spread, 远眺's 暴露 — DamageInfo
 * `ignoreSelect`); neither do map / terrain effects nor 寒霜's aura. Enemy buff auras use auraSelectable.
 * @param {Unit | null | undefined} src @param {Unit} a
 */
export function areaSelectable(src, a) {
  return auraSelectable(src, a) && !(a.s.flags.liftoff && evadesGround(src, a));
}

/**
 * May a BUFF AURA of enemy-side `src` (a 光环 refreshed on whoever stands in it — 深池伙友卫队's force field, 扎罗's
 * 远古威慑; content/enemies/helpers.js auraAllies) take ally `a`? PRTS 作战机制 §隐匿与Buff的关系 "隐匿状态下的单位一般无法被敌方的
 * 索敌机制和Buff选择器选中为目标", "目前明日方舟中使用能选中隐匿状态单位的Buff效果一定是无视隐匿状态起作用的" (its example:
 * 寒霜's 攻速下降 Debuff — content/enemies/archetypes.js allyAura keeps that one on every ally): no 隐匿 ally, the one blocking `src`
 * included (GitHub #97), no untargetable or sleeping one; 迷彩 does not protect ("所有光环类能力…均不受迷彩制约"). Unlike areaSelectable it does not
 * apply 对地规避: a ground enemy's aura still reaches an airborne 起飞 ally [ASSUMED, DESIGN §21.20 / §21.22].
 * @param {Unit | null | undefined} src @param {Unit | null | undefined} a
 */
export function auraSelectable(src, a) {
  if (!a || !a.alive || !a.deployed || a.hidden || a.kind === 'device') return false;
  const f = a.s.flags;
  if (f.untargetable || f.sleep || f.stealth || f.enemyCamp || f.trapCategory) return false;   // enemyCamp, trapCategory: as canTargetAlly
  return true;
}

/**
 * Is ally `a` out of reach of an effect from `src` by its entity category? A unit of category TRAP_OR_ITEM (flag
 * `trapCategory`: tokens.json `trapCategory`, read from the summon's prefab, or a RallyPoint summon's switch state) is
 * taken by no selection of the other side: every target check of the official client tests the selector's
 * `targetCategory` mask against the unit's category before the advanced options (so an `ignoreTargetFree` selector — an
 * "无视无法选择" ability — does not take it either), and every enemy selector, projectile, tile and stage device of this
 * mode takes 1 DEFAULT only (공식 클라에서 확인 — docs/rules/diy.md 「선발 추가 제시카 더 리버레이티드·파죰카·에이야퍄들라」 수명
 * 막대 bullet). canTargetAlly and auraSelectable / areaSelectable refuse it; the damage, element and status pipelines and
 * 流失 refuse whatever reaches it from anything but a unit of its own side — DamageInfo / applyStatus `ignoreSelect` and an
 * effect with no source (terrain, a debuff's tick) included. docs/rules/sim.md 「치료 금지와 孤立」 고무 bullet.
 * @param {Unit | null | undefined} src @param {Unit | null | undefined} a
 */
export function outOfCategory(src, a) {
  return !!(a && a.s && a.s.flags.trapCategory && !(src && src.side === a.side));
}

/**
 * 对地规避 of an airborne ally (起飞, buff flag `liftoff` — 蒂比's skills): true when `src` is an enemy whose 行动方式 is
 * ground, which then cannot select `a` (gamedata_const ba.liftoff "不阻挡地面敌人且不会被地面敌人攻击，可以阻挡飞行敌人";
 * PRTS 术语释义 起飞 "包含对地规避（无法被不同阵营行动方式为地面的单位选中）"; PRTS 异常效果 MOTION_TARGET_FREE, a 无法选择
 * effect that a selector whose 行动方式 is not ground ignores). Flyers, 近地悬浮 and 浮空 enemies (Unit.isFlying — PRTS
 * 行动方式: a hovering unit "是真正的飞行单位", a levitated one is seen as a flyer) still select it; it stays a ground unit
 * itself ("起飞的干员仍然是地面单位"), so they need no 对空 check. Used by every enemy selection (canTargetAlly), the damage
 * pipeline and Battle.applyStatus (a ground enemy's area damage, statuses and hits under way skip it — PRTS 作战机制 "AOE
 * 的判定是对攻击范围内的每个可以被选中的敌人进行判定"), and every enemy area selection (areaSelectable: splash, blasts,
 * chain / bounce jumps, 周围四格 additions, barrages, 沙狱, death blasts). Not selections, so they still reach it:
 * sourceless damage and DamageInfo / applyStatus `ignoreSelect` — abilities that "无视无法选择" (【污染秽蚀】, 【盲信之誓】,
 * 萨卡兹悖谬暴虐兵长's 暴击 splash), direct picks (碎铳之簧's counter on its attacker: PRTS 异常效果 "'直接选中'的能力…不受这些
 * 仅在选择时生效的异常效果制约"), the blasts of flying units credited to a ground leader (刺胄之弹, 斩胄之剑 / 破胄之锤) and
 * the ticks of a debuff a ground enemy put on it before it took off (出血, 沙狱, burning DoTs, 【自然涌动】: a tick selects
 * nobody). A shot already in flight is refused [ASSUMED] (damage.js).
 * @param {Unit | null | undefined} src @param {Unit | null | undefined} a
 */
export function evadesGround(src, a) {
  return !!(a && a.s && a.s.flags.liftoff && src && src.side === 'enemy' && !src.isFlying);
}

/** @type {Record<string, (e: Unit) => number>} */
const PRIORITY_FNS = {
  fly: (e) => (e.isFlying ? 0 : 1),
  lowDef: (e) => e.s.def,
  highDef: (e) => -e.s.def,
  ranged: (e) => (e.base.rangeRadius > 0 && e.def?.applyWay !== 'MELEE' ? 0 : 1),
  lowestHp: (e) => e.hp,
  highestHp: (e) => -e.hp,
  lowestHpRatio: (e) => e.hpRatio,
  highestAtk: (e) => -e.s.atk,
  boss: (e) => (e.isBoss ? 0 : 1),
  // "优先攻击精英或领袖敌人" (upstream's 自选 薇薇安娜 S3): an ELITE / BOSS rank enemy or a leader first
  elite: (e) => (e.isBoss || e.def?.rank === 'ELITE' || e.def?.rank === 'BOSS' ? 0 : 1),
  // "优先攻击攻击力最高的精英及领袖敌人" (奥尔佳 T1): an ELITE / BOSS rank enemy or a leader first, the highest ATK of them first
  eliteAtk: (e) => (e.isBoss || e.def?.rank === 'ELITE' || e.def?.rank === 'BOSS' ? -e.s.atk : Number.MAX_SAFE_INTEGER),
  notBurst: (e) => (e.s.flags.burstLock ? 1 : 0),
  ground: (e) => (e.isFlying ? 1 : 0),
  // 攻城手 trait "优先攻击重量最重的敌人" (upstream's 自选 早露 / 提丰): the highest current 重量等级
  // (Unit.weight: massLevel with 失重 etc.) first, the usual order after that
  heaviest: (e) => -e.weight,
};

/**
 * Sort candidate enemies for an attacker (in place) and return them: the enemies it blocks first (the maintainer's rule after
 * playtest #6, "阻挡了就一定要能打到", for every blocker — DESIGN §20.3), then the special priority, taunt, the remaining
 * route, the spawn order. One exception, the owner's decision of 2026-10-08 (GitHub #220 by TsangAsuna, #205): the 速射手 air priority
 * (trait 优先攻击空中单位 — priority 'fly', a skill's too) comes before its own blocked enemy, so a 速狙 on a melee tile
 * blocking a ground enemy shoots the flyer in its range (PRTS 索敌的概念 「阻挡（近战限定）→特殊优先级→…」); every other
 * priority keeps the blocked enemy first.
 * @param {Battle} battle
 * @param {Unit} attacker ally unit
 * @param {Unit[]} cands enemies
 * @param {string|null} [priority] profile/skill priority key
 */
export function sortEnemyTargets(battle, attacker, cands, priority) {
  if (cands.length <= 1) return cands;
  const pf = priority ? (PRIORITY_FNS[priority] || (priority === 'nearest' || priority === 'farthest' ? null : null)) : null;
  const airFirst = priority === 'fly';
  const ax = attacker.x, ay = attacker.y;
  const keyed = cands.map((e) => ({
    e,
    b: e.blockedBy === attacker ? 0 : 1,
    p: pf ? pf(e) : priority === 'nearest' ? bodyDist(e, ax, ay) : priority === 'farthest' ? -bodyDist(e, ax, ay) : 0,
    t: -(e.s.taunt || 0),
    d: battle.remainingDistance(e),
    s: e.spawnSeq,
  }));
  keyed.sort((a, b) => (airFirst ? a.p - b.p : 0) || a.b - b.b || a.p - b.p || a.t - b.t || a.d - b.d || a.s - b.s);
  for (let i = 0; i < keyed.length; i++) cands[i] = keyed[i].e;
  return cands;
}

/**
 * The `_postFilter` sorts (FilterUtil.FilterType) trigFirst models: ALL 0 (no sort: the range query's first), HATRED_DES 4,
 * DIST_TO_SOURCE_DES 10, DIST_TO_SOURCE_ASC 11, HP_DES 15, MASS_DES 27, HATRED_DES_BLOCKED_FIRST 33. tools/build-data.mjs stops on an
 * enemy skill trigger with another one (docs/rules/sim.md 「스킬 프리팹의 대상 트리거」).
 */
export const TRIG_SORTS = new Set([0, 4, 10, 11, 15, 27, 33]);

/**
 * The first of the enemies `cands` a skill trigger's selector (`_postFilter` `post`) takes — `SelectorTrigger.target` (the
 * first of `TargetSelector.FindTargets`, docs/rules/render.md 「공격 방향」). The client's `FilterUtil.Filter` keeps the
 * candidates of the smallest (prior weight, weight): `_Filter_HatredDes` −`Entity.get_hatred` (taunt level × a large
 * constant − the remaining route), `_Filter_DistToSourceAsc` / `Des` ± the squared distance of the map positions to the unit,
 * `_Filter_HpDes` −HP then −hatred, `_Filter_MassDes` −MASS_LEVEL then −hatred, `_Filter_HatredDesBlockedFirst` an enemy that something blocks then −hatred (공식 클라에서
 * 확인). Ties go by the remaining route, then the spawn order. `post` 0 (ALL): the first candidate as found. null: none.
 * @param {Battle} battle @param {{ x: number, y: number }} src @param {Unit[]} cands @param {number} [post]
 * @returns {Unit | null}
 */
export function trigFirst(battle, src, cands, post) {
  if (!cands.length) return null;
  if (!post) return cands[0];
  /** @type {(x: Unit, y: Unit) => number} */
  const hatred = (x, y) => (y.s.taunt || 0) - (x.s.taunt || 0) || battle.remainingDistance(x) - battle.remainingDistance(y) || x.spawnSeq - y.spawnSeq;
  const d2 = (/** @type {Unit} */ e) => (e.x - src.x) * (e.x - src.x) + (e.y - src.y) * (e.y - src.y);
  /** @type {(x: Unit, y: Unit) => number} */
  const cmp = post === 10 ? (x, y) => d2(y) - d2(x) || hatred(x, y)
    : post === 11 ? (x, y) => d2(x) - d2(y) || hatred(x, y)
      : post === 15 ? (x, y) => y.hp - x.hp || hatred(x, y)
        : post === 27 ? (x, y) => y.weight - x.weight || hatred(x, y)
          : post === 33 ? (x, y) => (x.blockedBy ? 0 : 1) - (y.blockedBy ? 0 : 1) || hatred(x, y)
            : hatred;
  let best = cands[0];
  for (let i = 1; i < cands.length; i++) if (cmp(cands[i], best) < 0) best = cands[i];
  return best;
}

/**
 * The `_postFilter` sorts of an ally skill trigger (skills.js _trigAllies, trigAllyFirst): MAX_HP_DES 19,
 * CREATED_TIME_DES 34, HP_RATIO_ASC_EP_MIN_ASC_FIRST_NOT_ALL_FULL 38, HP_RATIO_ASC_CREATED_TIME_DES_FIRST 39, BLOCK_CNT_ASC_CREATED_TIME_DES 61. Another one is
 * not modelled (the trigger then says true, test/sim/skill-trigger.test.js lists it).
 */
export const ALLY_TRIG_SORTS = new Set([19, 34, 38, 39, 61]);

/** The largest 元素损伤 an ally holds (its lowest element points: `Entity.minEpType`). */
export const elemTaken = (/** @type {Unit} */ a) => Math.max(a.elem.burn, a.elem.neural, a.elem.apoptosis, a.elem.erosion, a.elem.rampage);

/**
 * The first of the allies `cands` an ally skill trigger's selector (`_postFilter` `post`, ALLY_TRIG_SORTS) takes, as
 * trigFirst does for enemies — the client's weights (공식 클라에서 확인): `_Filter_MaxHpDes` −max HP; CREATED_TIME_DES the
 * latest created (the deployment order, a 【移动】 numbered anew — Battle.moveRedeploy); `_Filter_HpRatioAsc
 * EpMinAscFirstNotAllFull` the lowest element points first (the most 元素损伤), then the HP ratio (an ally at full HP and
 * full element points is dropped — skills.js _trigAllies); HP_RATIO_ASC_CREATED_TIME_DES_FIRST the HP ratio, then the latest
 * created; `_Filter_BlockCntAscCreatedTimeDes` the block count, then the
 * latest created. Ties go by the deployment order. null: none.
 * @param {Unit[]} cands @param {number} [post]
 * @returns {Unit | null}
 */
export function trigAllyFirst(cands, post) {
  if (!cands.length) return null;
  const cmp = trigAllyCmp(post);
  if (!cmp) return cands[0];
  let best = cands[0];
  for (let i = 1; i < cands.length; i++) if (cmp(cands[i], best) < 0) best = cands[i];
  return best;
}

/**
 * The order of an ally trigger's `_postFilter` `post` (trigAllyFirst), null for one not modelled.
 * @param {number} [post] @returns {((x: Unit, y: Unit) => number) | null}
 */
function trigAllyCmp(post) {
  return post === 19 ? (x, y) => y.s.maxHp - x.s.maxHp || x.deploySeq - y.deploySeq
    : post === 34 ? (x, y) => y.deploySeq - x.deploySeq
      : post === 38 ? (x, y) => elemTaken(y) - elemTaken(x) || x.hpRatio - y.hpRatio || x.deploySeq - y.deploySeq
        : post === 39 ? (x, y) => x.hpRatio - y.hpRatio || y.deploySeq - x.deploySeq || x.id - y.id
          : post === 61 ? (x, y) => (x.s.blockCnt || 0) - (y.s.blockCnt || 0) || y.deploySeq - x.deploySeq
            : null;
}

/**
 * The first `n` of the allies `cands` in the order of an ally selector's `_postFilter` `post` (`FilterUtil.Filter`
 * with the selector's max target count): trigAllyFirst's order, ties by the deployment order; a copy.
 * @param {Unit[]} cands @param {number | undefined} post @param {number} n
 */
export function trigAllyOrder(cands, post, n) {
  const cmp = trigAllyCmp(post);
  const out = cmp ? cands.slice().sort(cmp) : cands.slice();
  return out.slice(0, Math.max(0, n));
}

/**
 * Enemy target selection among allies (PRTS 作战机制 索敌, 敌方: "阻挡→特殊优先级→仇恨值（更容易被攻击→…→最后部署的目标→
 * 不容易被攻击）→最早出现"): its blocker first → highest taunt level → latest deployed (`aggroSeq`: the deploy order —
 * Battle.start deploys the operators first and ranks the start-of-battle summons after them). Special priorities
 * (优先攻击…) are the enemies' own content: `e.profile.canTarget` filters, key sorts broken by `aggroCmp`.
 * @param {Unit} enemy @param {Unit[]} cands
 */
export function sortAllyTargets(enemy, cands) {
  if (cands.length <= 1) return cands;
  const bl = enemy.profile && enemy.profile.blockFree ? null : enemy.blockedBy;   // 索敌不受阻挡影响: no blocker first
  cands.sort((a, b) => {
    const ba = bl === a ? 0 : 1, bb = bl === b ? 0 : 1;
    return ba - bb || aggroCmp(a, b);
  });
  return cands;
}

/**
 * 仇恨值 order of two allies for an enemy (negative ⇒ `a` first): higher taunt level, then the latest deployed
 * (`aggroSeq`). The tie-break after an enemy's special priority (优先攻击防御力最高的… — PRTS 索敌: 特殊优先级 → 仇恨值).
 * @param {Unit} a @param {Unit} b
 */
export function aggroCmp(a, b) {
  const ta = a.s.taunt || 0, tb = b.s.taunt || 0;
  if (ta !== tb) return tb - ta;
  return (b.aggroSeq || b.deploySeq) - (a.aggroSeq || a.deploySeq);
}
