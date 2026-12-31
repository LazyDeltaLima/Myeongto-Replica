// server/sim/content/enemies/archetypes.js — ability archetypes of the enemy kits (split from content/enemies.js; the
// module map is in its header): stealth, splashAttack, deathBoom, refraction, float, prisoner, reborn, frontGuard,
// unbalanced, artsBarrier, husk, statue, bleed, pollution, dmgZone, skill(), blinkForward … and the archetype kits
// reused by several keys (kitEp, kitTimes …).

import { MOVE_SCALE, COLS, ALLY_COLLIDER_RADIUS } from '../../constants.js';
import {
  HUSK_REBIRTH, BOOM_RADIUS, POLLUTION_INTERVAL, stOf, safe, num, T, elem, hurt,
  areaAllies, areaAlliesInTiles, zone, spawnChildren, stepToward, setHits, hitCount, setForm, absorbArts, auraBuff,
  unbalancedNow, mode, allTargets, byPriority, castMissed
} from './helpers.js';
import { hypot } from '../../detmath.js';
import { planLeg } from '../../ai.js';
import { boardOffset } from '../../../../shared/shotFlight.js';
import { expectedFinal, modelLr, NO_TARGET, BLEED_TAG } from './helpers.js'; // local patch: blocked numbers
import { mitigate, periodicDamage } from '../../damage.js'; // local patch: blocked numbers
import { damageNumberFlag, blockedEvent } from '../../local-hud.js'; // local patch: blocked numbers
/** @import { Battle } from '../../Battle.js' */
/** @import { Unit } from '../../units.js' */
/** @import { AttackProfile } from '../../ai.js' */
/** @import { AbState, AbSkill, AbList, AbFn, AbKit, EnemyAbility, EnemyKit, DamageRec } from '../enemies.js' */
/** @import { SpawnChildOpts, BuffTick } from './helpers.js' */
/** @import { BuffRec } from '../bonds/shared.js' */

/** enemy_dead_spawn's SummonEnemiesFollowMyRoute `_randomOffsetBound` and `_randomDelayRange` (deadSpawnSpot). */
const DEAD_SPAWN_BOUND = 0.5, DEAD_SPAWN_DELAY = 0.7;

// ---------------------------------------------------------------------------------------------------------------
// archetypes

/**
 * 隐匿: permanent stealth. Blocked it is lifted; it hides again its restore time after the block ends (buff
 * `data.stealthRestore`; Battle._stealthSwitch): the enemy's data `stealth` — its prefab's 隐匿 toggle, whose checker
 * (AdvancedCompoundToggleChecker) takes the ability blackboard's `delay` (the talent bb `<node>.delay`, a stage override
 * included) else the prefab's `_restoreDelay` (공식 클라에서 확인; 3 for most, 0 / 1 where the enemy page says
 * 「解除阻挡N秒后恢复」). Without the data row: the general constants.js STEALTH_RESTORE. Whoever spawned it — a 鸭爵 swap too — the same
 * time (docs/rules/sim.md 「은신이 돌아오는 시간」).
 * @returns {EnemyAbility}
 */
const stealth = () => ({
  spawn(b, e, a, ab) {
    const row = /** @type {{ node?: string, delay?: number } | undefined} */ (e.def?.raw?.stealth);
    const n = row ? T(ab, `${row.node}.delay`) ?? row.delay : undefined;
    b.addBuff(e, { key: 'ab:stealth', flags: { stealth: true }, persist: true, data: Number.isFinite(n) ? { stealthRestore: n } : {} });
  },
});

/**
 * "受到伤害时开始奔跑，移动速度+N%" (鸭爵 `run.attack@move_speed`): the first damage it takes ⇒ move speed +v (MULTIPLIER) for good —
 * PRTS 鸭爵 天赋 "移动速度+400%" for v 4, PRTS 卫戍协议：盟约 下半/PRTS盟约记录 鸭爵 备注 "受伤后移动速度+300%" for the act2 v 3.
 */
// (鸭爵's Run mode: its passive duckmi_speed_up carries an audioSignal — a sound-only kitHit as it starts). The switch is
// enemy_duckmi_t's ON_TAKE_DAMAGE SwitchMode 1 (`_restartFSM`): mode Run, whose hooker plays Run for Move (render/units.js
// FORMS 'Run')
/** @param {number} v @returns {EnemyAbility} */
const runWhenHit = (v) => ({ taken(c, b, e, a) {
  if (a.on || !(v > 0)) return;
  a.on = true;
  if (mode(b, e, 'Run')) setForm(b, e, 'Run');
  b.addBuff(e, { key: 'ab:duckRun', persist: true, mods: { movePct: v } });
  b.fx('kitHit', { x: e.x, y: e.y, id: e.id, k: 'duckmi:run' });
} });

/**
 * 频次 (the 14 器物 keys, kitTimes): maxHp = hits = the data's max HP × the spawn's HP multiplier. The round effects reach
 * these units like any enemy (攻坚装备 / II / III leave out only 炎佑), but not 补给线 / 补给线II, whose `enemy_exclude` lists
 * exactly these 14 keys (activity_table aceffect_enemy_2 / 2_2, data/effects.json): that share (`mods.supplyHpMul`, co-op
 * 终极 R5–R15) comes out again — a 频次 enemy's death spawn inherits the parent's mods, so it travels with them. Whole hits:
 * setHits takes the ceiling (the client's PropLikeEnemy.DoApplyModifier: 1 HP per instance off an unrounded max HP —
 * 2.16 HP takes 3 hits; the 0.2.1 port rounded). Until 0.2.1 the count was the data's whatever the difficulty (PR #272).
 * @param {boolean} [artsOnly] @returns {EnemyAbility}
 */
const times = (artsOnly = false) => ({
  spawn(b, e) {
    const s = Number(e.mods && e.mods.supplyHpMul);
    setHits(e, e.base.maxHp / (Number.isFinite(s) && s > 0 ? s : 1));
    hitCount(b, e, true, artsOnly);
  },
});

/** "只能被阻挡数大于等于N的单位阻挡". @param {number} n @returns {EnemyAbility} */
const blockWeight = (n) => ({ spawn(b, e) { e.blockWeight = n; } });

/** @param {number | undefined} n @returns {EnemyAbility} */
const taunt = (n) => ({ spawn(b, e) { if (n) b.addBuff(e, { key: 'ab:taunt', mods: { taunt: n }, persist: true }); } });

/** @param {number} n @returns {EnemyAbility} */
const maxTargets = (n) => ({ spawn(b, e) { if (n > 1) /** @type {AttackProfile} */ (e.profile).maxTargets = n; } });

/**
 * Element damage on every attack hit, a missed or evaded one too (AbstractBasicAttack puts an AlwaysNext before the element
 * node, and `Entity.OnTakeEPDamage` asks for no miss): ATK × ratio — the talent's `<name>.attack@ep_damage_ratio`, its Attack ability's: a hit
 * of an SP skill's cast (spSkill, tag SP_SKILL_HIT) carries its skill's own ratio instead.
 * @param {string} el @param {number} ratio @param {boolean} [sil] @returns {EnemyAbility}
 */
const ep = (el, ratio, sil = false) => ({ sil, struck(c, b, e) { if (ratio > 0 && !c.dmg?.tags?.includes(SP_SKILL_HIT)) elem(b, e, c.target, el, e.s.atk * ratio); } });

/**
 * Status on every attack hit (`dur` undefined: none): the normal attack's `_activeBuffs`, on its target before the damage — a
 * dodged and a killing hit leave it too (ai.js enemyHit; docs/rules/sim.md 「타격의 버프는 그 피해보다 먼저 붙는다」).
 * @param {string} key @param {number | undefined} dur @param {number} [value] @returns {EnemyAbility}
 */
const onHitStatus = (key, dur, value) => ({ spawn(b, e) { if (/** @type {number} */ (dur) > 0) /** @type {AttackProfile} */ (e.profile).onHitStatus = { key, duration: dur, value }; } });

/**
 * The other buffs an enemy's attacks carry (`_activeBuffs`): `fn(b, e, target)` on the unit each attack hits, before its damage
 * as onHitStatus, a skill's attack included.
 * @param {(b: Battle, e: Unit, u: Unit) => unknown} fn @returns {EnemyAbility}
 */
const beforeHit = (fn) => ({ hitOut(c, b, e) { if (c.dmg.isAttack && c.target.side === 'ally') fn(b, e, c.target); } });

/**
 * What a normal attack's projectile does past its first target (ChainLightningHitBehaviour): `fn(b, e, target)` after that
 * target's damage, dodged or not — ChainedSelector picks the whole chain without asking what a hit did.
 * @param {(b: Battle, e: Unit, u: Unit) => unknown} fn @returns {EnemyAbility}
 */
const afterMain = (fn) => ({ spawn(b, e) { /** @type {AttackProfile} */ (e.profile).onEachHit = fn; } });

/**
 * A normal attack that splashes around its target (PRTS: "对主目标造成…普通伤害，对溅射目标造成…溅射伤害"): 碎骨's grenade,
 * “巨大的丑东西” / “墓碑”'s unblocked ranged attack, 烹泉 / 沏虹's attack, 集团军重型火炮's shell. Its mode is fixed when the
 * attack starts (`before`): `unblocked` = only an attack begun while not blocked splashes (the others are the plain melee
 * hit at `meleeScale`). The main target takes the engine's attack at `scale` × ATK (e.profile.atkScale, a normal attack:
 * on-hit effects apply); when it lands (the main hit's 'hit', before its dodge) the others around the target take
 * `scale` × ATK as a splash — an area selection (areaAllies / areaAlliesInTiles: no 隐匿 ally, the blocker included
 * (GitHub #97), no airborne 起飞 one for a ground enemy; 迷彩 is not checked — DESIGN §22.12). `tiles` 1 = the target's tile and
 * its 8 neighbours (格子判定), else `radius` around the target (中点判定). `noAir`: "不可对空" (a flying ally — the 炎佑
 * dragon — is skipped; without it "可溅射飞行单位"). `onEach(b, e, u)` runs on every unit hit, before its damage (the
 * projectile's buffs).
 * @param {{ scale?: number, meleeScale?: number, unblocked?: boolean, tiles?: number, radius?: number, noAir?: boolean, fxKind?: string, onEach?: ((b: Battle, e: Unit, u: Unit) => unknown) | null }} [opts] @returns {EnemyAbility}
 */
function splashAttack({ scale = 1, meleeScale = 1, unblocked = true, tiles = 0, radius = 0, noAir = false, fxKind = 'splash', onEach = null } = {}) {
  return {
    before(c, b, e, a) { a.splash = !unblocked || !e.blockedBy; /** @type {AttackProfile} */ (e.profile).atkScale = a.splash ? scale : meleeScale; },
    hitOut(c, b, e, a) {
      const t = c.target;
      if (!a.splash || !c.dmg.isAttack || !t) return;
      b.fx('explode', { x: t.x, y: t.y, r: tiles > 0 ? tiles + 0.5 : radius, kind: fxKind, ...(tiles > 0 ? { tiles: 'box' } : {}) });
      const area = tiles > 0 ? areaAlliesInTiles(b, e, t.tileR, t.tileC, 'box', tiles) : areaAllies(b, e, t.x, t.y, radius);
      for (const u of area) {
        if (u === t || (noAir && u.isFlying)) continue;
        if (onEach) onEach(b, e, u);
        hurt(b, e, u, e.s.atk * scale, c.dmg.type, { tags: ['splash'] });
      }
      if (onEach) onEach(b, e, t);
    },
  };
}

/**
 * Tile keys of an enemy's path up to its next checkpoint, its own tile included (PRTS “复仇者” 冲锋 "位于自身下个检查点前的后续
 * 路径上(包含自身当前所在地块)"): the tiles its current move leg crosses — the straight segments through the leg's smoothed
 * waypoints (ai.js planLeg; the last one is the leg's checkpoint), sampled every quarter tile.
 * @param {Unit} e @returns {Set<number>}
 */
function pathKeysAhead(e) {
  const keys = new Set([Math.round(e.y) * COLS + Math.round(e.x)]);
  const R = e.route;
  if (!R || !Array.isArray(R.pts)) return keys;
  let x = e.x, y = e.y;
  for (let i = R.ptIdx ?? 0; i < R.pts.length; i++) {
    const p = R.pts[i], n = Math.max(1, Math.ceil(hypot(p.x - x, p.y - y) * 4));
    for (let k = 1; k <= n; k++) keys.add(Math.round(y + ((p.y - y) * k) / n) * COLS + Math.round(x + ((p.x - x) * k) / n));
    x = p.x; y = p.y;
  }
  return keys;
}

/** "不会攻击飞行单位" (an engine candidate filter, ai.js enemyAttack: the 炎佑 dragon is a flying ally). @returns {EnemyAbility} */
const noAirTargets = () => ({ spawn(b, e) { /** @type {AttackProfile} */ (e.profile).canTarget = (/** @type {Unit} */ u) => !u.isFlying; } });

/**
 * 抵抗 (ba.buffres, the engine `resist` status: control durations halved, 麻痹 loses 1 stack every 5 s) + optional
 * immunities. Value from the talent's `Buff.one_minus_status_resistance` when present (−0.5 ⇒ half).
 * @param {string[]} [immune] @returns {EnemyAbility}
 */
const resist = (immune = []) => ({
  spawn(b, e, a, ab) {
    const v = -(T(ab, 'Buff.one_minus_status_resistance') ?? -0.5);
    b.applyStatus(e, 'resist', { source: e, value: v > 0 ? Math.min(1, v) : 0.5 });
    if (immune.length) ab.immune = new Set([...(ab.immune || []), ...immune]);
  },
});

/** @param {...string} keys @returns {EnemyAbility} */
const immuneTo = (...keys) => ({ spawn(b, e, a, ab) { ab.immune = new Set([...(ab.immune || []), ...keys]); } });

/**
 * The client buffs whose effect an official enemy's ability shows on the unit it is put on, as a status's `fxTag`
 * ('buff:<the enemy>/<its client buff key>': render/fxgame.js enemyBuffFx reads that enemy's binding, whoever wears the
 * buff). The enemies' own kits and the 赋予 cards that give the same ability (grants.js) name them from here.
 */
const BUFF_OF = Object.freeze({
  delay: 'buff:enemy_1042_frostd/frostd_t_attack_speed_down',   // 寒霜: the operator slowed
  defUp: 'buff:enemy_1017_defdrn/defdrn_t_defup',               // 御4: the enemy given DEF
  bleed: 'buff:enemy_1270_nhstlk/enemy_nhstlk_talent',          // 逐腐兽: the operator bleeding
  revenge: 'buff:enemy_1025_reveng/reveng_t_atkup',             // 寻仇者: itself at half HP
});

/** Aura on other enemies within r: timed buff refreshed every iv s; `fxTag` (BUFF_OF): the effect it shows on them. @param {number} r @param {string} key @param {Record<string, number>} mods @param {string | null} [fxTag] @param {boolean} [sil] @param {number} [iv] @returns {EnemyAbility} */
const enemyAura = (r, key, mods, fxTag = null, sil = true, iv = 0.5) => ({
  sil, iv,
  tick(b, e) { for (const o of b.enemiesInRadius(e.x, e.y, r)) if (o !== e) auraBuff(b, o, key, iv, mods, null, !!fxTag, fxTag); },
});

/**
 * Aura on allies within r — every ally there, 隐匿 ones included: its one user, 寒霜, is PRTS's own example of an enemy
 * debuff that "无视隐匿状态起作用" (PRTS 作战机制 §隐匿与Buff的关系: "敌方寒霜的攻速下降Debuff").
 * @param {number} r @param {string} key @param {Record<string, number>} mods @param {string | null} [fxTag] @param {boolean} [sil] @param {number} [iv] @returns {EnemyAbility}
 */
const allyAura = (r, key, mods, fxTag = null, sil = true, iv = 0.5) => ({
  sil, iv,
  tick(b, e) { for (const u of b.alliesInRadius(e.x, e.y, r)) auraBuff(b, u, key, iv, mods, null, true, fxTag); },
});

/**
 * A talent's HpRatioToggleChecker on a ToggleablePassiveBuffAbility (공식 클라에서 확인 2026-11-20): on while the HP ratio
 * is ≤ `ratio` (`_maxHpRatio`, or the talent blackboard's `hp_ratio`; MathUtil.Between, its ends included), checked
 * every tick (the checker's OnTick: an HP loss (流失) counts as damage does). Without `_toggleOnce` — every prefab of
 * lowHpBuff / lowHpMode below, `_restoreDelay` 0 — healing back above the ratio toggles it off (ClearPassiveBuffs, the
 * buff finishes) and a new drop on again; `_toggleOnce` would flip it once and keep it.
 * @param {number} ratio @param {(b: Battle, e: Unit) => unknown} on @param {(b: Battle, e: Unit) => unknown} off @returns {EnemyAbility}
 */
const hpToggle = (ratio, on, off) => ({
  tick(b, e, a) {
    const want = e.hpRatio <= ratio;
    if (want === !!a.on) return;
    a.on = want;
    (want ? on : off)(b, e);
  },
});

/** Self buff (`mods`) while HP is at or below ratio (hpToggle). `fxTag` 'buff:<client buff key>': the enemy's own buff
 *  effect the render draws for it (render/fxstatus.js; its prefab's toggled half-HP buff, 2026-10-21). Until 2026-11-20 it
 *  came on at the first hit below the ratio (not by a 流失) and stayed. Not silence-gated: of its users only 鼠王's mousek_t is
 *  isSilenceable, and 鼠王 is silence-immune (docs/rules/sim.md 「적의 모드 전환」).
 * @param {number} ratio @param {Record<string, number>} mods @param {string} [key] @param {string | null} [fxTag] @returns {EnemyAbility} */
const lowHpBuff = (ratio, mods, key = 'ab:lowhp', fxTag = null) => hpToggle(ratio,
  (b, e) => b.addBuff(e, { key, mods, persist: true, visible: true, fxTag }),
  (b, e) => b.removeBuff(e, key));

/**
 * The prefab mode `name` while HP is at or below `ratio` (hpToggle; 공식 클라에서 확인 2026-11-20): the toggled buff is of
 * template `switch_mode_restart_fsm` (blackboard mode 1) — ON_BUFF_START SwitchMode with a state-machine restart, so the
 * swing or skill cast running is cut and the new mode's attack is ready (ai.js enemyMode); ON_BUFF_FINISH (healed back
 * above the ratio) `_restoreDefault`, restarting again. 碎骨 / “墓碑” `Ignite`, W `T1`. Until 2026-11-20 the mode stayed.
 * `form`: the mode has clips of its own (its UnitMode's `_animatorHooker`) — the view is told (setForm, render/units.js
 * FORMS): 碎骨's Ignite walks on Move_Ignite. “墓碑”'s Ignite and W's T1 point at no hooker (2026-11-26, 공식 클라에서 확인).
 * @param {number} ratio @param {string} name @param {boolean} [form] @returns {EnemyAbility}
 */
const lowHpMode = (ratio, name, form = false) => hpToggle(ratio,
  (b, e) => { if (mode(b, e, name) && form) setForm(b, e, name); },
  (b, e) => { if (mode(b, e, null) && form) setForm(b, e, null); });

/** Death spawn ("被击倒后生成N个<X>"). @param {string | null | undefined} key @param {number} cnt @param {SpawnChildOpts} [extra] @returns {EnemyAbility} */
const deathSpawn = (key, cnt, extra = {}) => ({
  death(c, b, e) { if (c.reason === 'killed' && key && cnt > 0) spawnChildren(b, e, key, cnt, extra); },
});

/**
 * Where a talent's projectile that stays where it is made (data/enemies.json `talentProj[name]`, `move` NONE — a death blast)
 * stands: the buff owner's point its emitting node names (`EmitProjectile` `_mountPoint` MUZZLE → `Entity.GetMountPoint`, 공식
 * 클라에서 확인 2026-12-16) — the record's `from` (tools/build-data.mjs enemyTalentShotFroms) on the board from `e`'s spot
 * (shared/shotFlight.js boardOffset; docs/rules/sim.md 「투사체의 출발·도착 점」 적이 쏘는 탄) —, or `e`'s spot without one (a build
 * without the extracted points). A prefab without a Muzzle (恶尘源石虫, 卷心籽, 新手祭司学徒) makes it at its animator's foot — the
 * Spine frame's origin, 0.2 rows below its spot (enemy_bindings.py points_of_bundle `muzzle` { foot }). It fires with no target:
 * the model's side is the one it faces as it falls (helpers.js modelLr — its walk, casts, swings and pushes turned it; until
 * 2026-12-16 the right side whatever it faced).
 * @param {Unit} e @param {string} name @returns {{ x: number, y: number }}
 */
export function talentShotSpot(e, name) {
  const off = boardOffset(e?.def?.raw?.talentProj?.[name]?.from, { lr: modelLr(e), back: false });
  return off ? { x: e.x + off[0], y: e.y + off[1] } : { x: e.x, y: e.y };
}

/**
 * A talent projectile's life, s (data/enemies.json `talentProj[name].life` — its prefab's LIMITED `_lifeTime`): a death blast
 * strikes as it ends. 0 when the data has none (it strikes at once).
 * @param {Unit} e @param {string} name
 */
export function boomLife(e, name) {
  const l = e?.def?.raw?.talentProj?.[name]?.life;
  return Number.isFinite(l) && l > 0 ? l : 0;
}

/**
 * Death explosion on the allies within r it can select (areaAllies — PRTS 高能源石虫 / 冰爆源石虫 / 卷心籽 死亡爆炸 "…无视迷彩，
 * 不可对空", no 无视无法选择: a 隐匿 ally is spared; the dead enemy blocks nobody). `noAir` (default — all three say so):
 * a flying ally (the 炎佑 dragon) is skipped; until 0.2.1 it took the blast (community report: 炎祐吃到了不该吃到的地面伤害).
 * `ability`: the official talent that fires it (all three: `boom`, its buff's projectile_on_killed) — the fx names it, so the
 * render draws that projectile's effects (render/fxgame.js eprojAreaFx / eprojTelegraph).
 * `proj`: the talent's projectile (data/enemies.json `talentProj[proj]`): the blast is centred where it is made (talentShotSpot)
 * and strikes as its life ends (boomLife); without one, on the enemy's spot at once. 2026-11-14 (공식 클라에서 확인 — projectile_bslime / _snslime / _lrboom 1 s,
 * projectile_enemy_ftzlc 0.4 s): the projectile stays where it is made (no movement), `_alwaysReachInTheEnd` with
 * `_onlyCheckHitWhenReachTarget` and `_hitNumType` INFINITY — it strikes every unit in its circle as its life ends, as
 * 冰原卫法者's (critic.js kitIceGuard): fx 'telegraph' { …, dur } as it appears, 'explode' then; the battle waits for it.
 * The ATK is the one it had as it fell (the action's `_cachedAtkKey` atk). Until 2026-11-14 it struck at the knock-out;
 * until 2026-12-16 its circle stood on the enemy's spot, not its muzzle, and 卷心籽's life was a constant (`delay`).
 * @param {{ scale: number, type?: string, r?: number, status?: { key: string, dur: number, value?: number } | null, sil?: boolean, cond?: ((e: Unit, a: EnemyAbility) => unknown) | null, noAir?: boolean, ability?: string | null, proj?: string | null }} opts @returns {EnemyAbility}
 */
const deathBoom = ({ scale, type = 'phys', r = BOOM_RADIUS, status = null, sil = true, cond = null, noAir = true, ability = null, proj = null }) => ({
  sil,
  death(c, b, e, a) {
    if (c.reason !== 'killed' || (cond && !cond(e, a))) return;
    const { x, y } = proj ? talentShotSpot(e, proj) : e, atk = e.s.atk, tag = { kind: 'deathBoom', id: e.id, ...(ability ? { ability } : {}) };
    const wait = proj ? boomLife(e, proj) : 0;
    const strike = () => {
      b.fx('explode', { x, y, r, ...tag });
      for (const u of areaAllies(b, e, x, y, r)) {
        if (noAir && u.isFlying) continue;
        if (status) b.applyStatus(u, status.key, { duration: status.dur, source: e, value: status.value });   // its projectile's buff (`_projectileBuffs`): before the damage
        if (scale > 0) hurt(b, e, u, atk * scale, type, { tags: ['splash'] });   // its projectile action: `_attackType` SPLASH
      }
    };
    if (!(wait > 0)) { strike(); return; }
    b.fx('telegraph', { x, y, r, dur: wait, ...tag });
    b.after(wait, strike, { holdsBattle: true });
  },
});

/**
 * "失衡移动时损失生命" (talent `unbalanced_bleed`: 弧光锋卫 and 规程's 冰原卫法者 / 冰原御法者 — the buff templates
 * enemy_cbjedi_bleed / enemy_krgrg_bleed are the same graph). PRTS 弧光锋卫 修正 "失衡移动时持续受到真实伤害", 天赋 "处于失衡状态时，
 * 每0.066s受到400点无来源真实持续伤害" (data unbalanced_bleed.damage / .interval; 伤害分类: 弧光锋卫失衡状态下的自残伤害 is BUFF
 * damage): damage, not a 流失 (player report D1 audit) — every `interval` s for as long as the state lasts
 * (battle/displacement.js _unbalance: a push's 位移时间, a pull's force window even after the 急停 or with no movement).
 * 2026-11-14 (공식 클라에서 확인 — the talent's PassiveBuffAbility buff, enemy_cbjedi_bleed / krgrg_t_1[bleed]: `triggerInterval`
 * 1, `waitFirstTriggerInterval`; the templates enemy_cbjedi_bleed / enemy_krgrg_bleed): the state is looked at once a second
 * from the spawn, not every tick — unbalanced then, the bleed buff (periodic_damage_without_modify, NoSourceDamage PURE every
 * `interval` s, the first one `interval` after it starts) begins unless it runs already; not unbalanced, it is finished.
 * So it starts up to 1 s after the state does and runs on up to 1 s after it ends. Until 2026-11-14 it ran exactly while
 * the state held. Until 0.2.2 one hit in proportion to the tiles moved (an assumption), from the position jump.
 */
const BLEED_CHECK = 1;
/** @param {AbState} ab @returns {AbList} */
const unbalancedBleed = (ab) => {
  const v = T(ab, 'unbalanced_bleed.damage') ?? 0, iv = T(ab, 'unbalanced_bleed.interval') ?? 0;
  return [{
    tick(b, e, /** @type {EnemyAbility & { clk?: number, bleed: number }} */ a, dt) {
      if (!(v > 0 && iv > 0)) return;
      a.clk = (a.clk ?? 0) + dt;
      const due = () => {
        while (a.on && a.bleed >= iv - 1e-9 && e.alive) {
          a.bleed -= iv;
          b.dealDamage(null, e, { ...periodicDamage(v), tags: ['dot', 'periodic', 'unbalanced'] });
        }
      };
      // the hits due before this tick's check land first (a check `a.clk` s ago)
      const over = a.clk >= BLEED_CHECK - 1e-9 ? a.clk - BLEED_CHECK : -1;
      if (a.on) { a.bleed += dt - Math.max(0, over); due(); }
      if (over < 0) return;
      a.clk = over;
      const now = unbalancedNow(b, e);
      if (now && !a.on) { a.on = true; a.bleed = 0; }          // begun at the check
      else if (!now) a.on = false;
      if (a.on) { a.bleed += over; due(); }
    },
  }];
};

/**
 * 折射: RES +res while not silenced. 镜膜's optional max HP bonus is permanently lost on the first silence
 * (PRTS 假想敌：镜膜, 天赋: "受沉默影响后失效，无法恢复"); its fan stays in the stopped B_* form afterwards.
 * @param {number} res @param {number} [hpPct] @returns {EnemyAbility}
 */
const refraction = (res, hpPct = 0) => ({
  silAware: true,                                                    // SILENCE-flagged: silence switches it off in tick()
  tick(b, e, a) {
    const on = !e.s.flags.silence;
    if (hpPct && !on && !a.hpLost) {
      a.hpLost = true;
      setForm(b, e, 'stopped');
    }
    if (on === a.on) return;
    a.on = on;
    if (on) b.addBuff(e, { key: 'ab:refraction', mods: hpPct && !a.hpLost ? { resFlat: res, hpPct } : { resFlat: res }, persist: true, visible: true });
    else b.removeBuff(e, 'ab:refraction');
  },
});

/**
 * 近地悬浮 (ba.float "无法被阻挡或近战攻击"; PRTS 术语释义: "此类效果开始时，单位强制解除阻挡，随后行动方式变为飞行（算作空中
 * 单位）… 无论飞行与否，单位只会采用地面寻路"): while floating the enemy carries the 'ab:float' buff — unblockable, an air unit for
 * every targeting / ground-only rule (flag `float` ⇒ Unit.isFlying: melee operators, 迷迭香's ground-only shots and
 * splash, ground traps and terrain skip it; ranged attacks hit it) with 失衡免疫 (`noDisplace`, "初始模式：近地悬浮，失衡
 * 免疫" on the enemies' PRTS pages) — its `motion` stays WALK, so it keeps the ground path (and 浮空 can still lift it:
 * Battle.applyStatus refuses data flyers only). Losing the float is each
 * enemy's own ability (PRTS; 缚地 "使部分近地悬浮敌人掉落" is "实为敌人自身的能力"): kitSyufo, kitParrot. 喷气人's 飞行模式 is
 * the same state for 7 s (its 'ab:takeoff' buff carries the flags; kitLeaderMisc).
 */
const FLOAT_KEY = 'ab:float';

/** @param {Battle} b @param {Unit} e @param {boolean} on */
const setFloat = (b, e, on) => {
  if (on) b.addBuff(e, { key: FLOAT_KEY, flags: { unblockable: true, float: true, noDisplace: true }, persist: true });
  else b.removeBuff(e, FLOAT_KEY);
};

/** @returns {EnemyAbility} */
const float = () => ({ spawn(b, e) { setFloat(b, e, true); } });

/** The enemies whose kit spawns them hovering (float()): the match's bot counts them as air units (bot.js fieldModel). */
export const HOVER_KEYS = Object.freeze(['enemy_2025_syufo', 'enemy_10045_parrot']);

/**
 * "生命值首次降至一半以下时，在数秒内陷入恐惧" (SelfFear; PRTS “萨科塔之翼/之眼/昂首” "生命值首次低于50%时，对自身施加持续5s的恐惧，
 * 在5s内移动速度最终提升至150%"). The fear's source is the enemy itself, so it has no 恐惧可达地块: for SelfFear.fear s it
 * flies to random points of its own tile (±0.25) at ×move_speed — the engine's 恐惧 movement (fear.js; user playtest #6
 * item 13, "小范围乱飞") — then flies on along its route.
 * @param {AbState} ab @returns {EnemyAbility}
 */
const selfFear = (ab) => ({
  taken(c, b, e, a) {
    if (a.done || !(e.hpRatio < 0.5)) return;
    a.done = true;
    const fear = T(ab, 'SelfFear.fear') ?? 0;
    if (fear > 0) b.applyStatus(e, 'fear', { duration: fear, source: e });
    // PRTS “萨科塔之翼/之眼”: "在5s内移动速度最终提升至150%" — move_speed 1.5 is the final multiplier
    const ms = T(ab, 'SelfFear.move_speed') ?? 0, sd = T(ab, 'SelfFear.speed_duration') ?? 0;
    if (ms > 0 && sd > 0) b.addBuff(e, { key: 'ab:fearRun', duration: sd, mods: { moveMul: ms }, flags: { unblockable: true } });
  },
});

/** Prisoners' mode R: enemy_liberty[warning]'s trigger interval, s — the liberty listener comes on this long after the switch. */
const WARNING_LISTEN = 0.05;

/**
 * Prisoners (孤岛风云: 禁锢 → 解放). The official battle prefabs (local client battle/enm_pfb_*.ab) have three modes and the
 * buff templates (buff_template_data enemy_confinement, enemy_confinement[atk_cnt], enemy_liberty_listener[warning]) move
 * between them: the 禁锢终端 starts with `confinement.times` charges; before each attack (ON_BEFORE_ATTACK — the `castStart` hook:
 * not while it holds 麻痹, CheckAbnormalFlag — PRTS 拳师囚犯 "在持有麻痹的情况下，攻击不计数") one is spent, and
 * the one that leaves a single charge switches it to mode R, the warning — still confined, its collar light blinking
 * orange. That switch detaches the attack about to start, so the next tick R's own attack starts instead; R's talent puts
 * on the liberty listener only WARNING_LISTEN s later, so the ON_BEFORE_ATTACK after that one switches to mode L, 【解放】,
 * and L's attack starts the tick after: the times-th attack already hits freed (PRTS "进行第4次攻击前，切换至解放状态";
 * until 0.2.0 it was freed after that attack's damage). The model follows the mode
 * (setForm: UnitInfo `form`, render/units.js FORMS): the manifest's clips are the grey confined set, 'warning' the orange
 * set, 'liberty' the red one — the 'liberate' fx carries it (a community report of 2026-10-06: they came out of the gate
 * drawn freed and never changed).
 * @param {AbState} ab @param {{ freeAll?: boolean }} [opts] @returns {EnemyAbility}
 */
function prisoner(ab, { freeAll = false } = {}) {
  /** @param {string} k */
  const t = (k) => T(ab, k) ?? 0;
  const times = Math.max(1, Math.round(T(ab, 'confinement.times') ?? 4));
  // `forced`: freed by another's LibertyOthersAbility (重犯, 杰斯顿) — its enemy_liberty_force (the 'liberate' fx, audio)
  /** @param {Battle} b @param {Unit} e @param {EnemyAbility} a @param {boolean} [forced] */
  const liberate = (b, e, a, forced = false) => {
    if (a.free || !e.alive) return;
    a.free = true;
    b.removeBuff(e, 'ab:confined');
    b.addBuff(e, { key: 'ab:liberty', persist: true, visible: true, mods: {
      atkPct: t('liberty.atk'), defIgnorePct: t('liberty.def_penetrate'), resFlat: t('liberty.magic_resistance'), hpRegen: t('liberty.hp_recovery_per_sec') } });
    setForm(b, e, 'liberty', 'liberate', forced ? { forced: 1 } : null);
    // the prefab's mode L (talent Liberty; R and the first mode hold Confinement): enemy_liberty_listener[warning]'s
    // ON_BEFORE_ATTACK SwitchMode without a state restart — L's attack starts in place of the one it came before (ai.js
    // enemyBeforeAttack); a forced liberation (enemy_liberty_force) restarts the state machine
    mode(b, e, 'L', forced);
    if (freeAll && !stOf(b).freedAll) {
      // "第一次解放时同时解放全场敌人"
      stOf(b).freedAll = true;
      for (const o of b.aliveEnemies()) for (const x of (o.mem.ab ? o.mem.ab.list : [])) if (x.liberate && !x.free) x.liberate(b, o, x, true);
    }
  };
  return {
    liberate,
    spawn(b, e, a) {
      a.n = 0; a.free = false; a.warned = null;
      b.addBuff(e, { key: 'ab:confined', persist: true, visible: true, mods: { aspd: t('confinement.attack_speed'), defFlat: t('confinement.def') } });
    },
    castStart(c, b, e, a0) {
      const a = /** @type {EnemyAbility & { n: number, warned: number | null }} */ (a0);
      if (a.free) return;
      if (a.warned != null && b.time - a.warned >= WARNING_LISTEN) { liberate(b, e, a); return; }
      if (e.hasBuff('palsy') || ++a.n !== times - 1) return;
      a.warned = b.time;
      setForm(b, e, 'warning');
      mode(b, e, 'R', false);   // (enemy_confinement[atk_cnt], no restart)
    },
  };
}

/** Free every confined prisoner on the field (重犯's first liberation, 杰斯顿's killer form). @param {Battle} b */
function freeAllPrisoners(b) {
  for (const o of b.aliveEnemies()) for (const x of (o.mem.ab ? o.mem.ab.list : [])) if (x.liberate && !x.free) x.liberate(b, o, x, true);
}

/**
 * 重生 "清空自身身上除白名单外所有Buff" (PRTS 特殊机制 §重生): at a 重生 (reborn(), husk(), statue()) the enemy loses every
 * buff an operator / summon / device put on it and every source-less catalogue status (晕眩, 减速, 恐惧, 脆弱, 诱导 … —
 * buffs.js STATUS). Kept [ASSUMED: the whitelist]: its talents and traits (`persist` buffs, and what it or another enemy
 * gave it — 锏's 抵抗 is a self-applied status, enemy auras refresh every few tenths of a second anyway) and the field's
 * state buffs without a source (on-tile terrain, airflow — re-applied by position — and element burst locks). Without it
 * a 逐火 knocked out while feared (叙拉古 / 妮芙: 恐惧 makes it unblockable) stayed unblockable — so, 隐匿, untargetable —
 * as an ember until the fear ran out. 活性源石's lasting effect (devices.js touchInfection) is no field state but a timed
 * buff that outlives the tile, so it is cleared like any buff (PRTS 特殊机制 非首次标记: "如无特殊说明，也默认同常规Buff一样
 * 可被重生清除"); contact gives it again while the enemy stands on the tile. Kept, its 1 s ticks — each a hit of a husk's
 * 特殊生命值 — killed a 逐火 ember that had crossed the tile long before it could stand up (review of GitHub #33 item 6).
 */
/**
 * The end of a 重生 (PRTS 特殊机制 §重生 "重生结束时，重置自身的通用技能与当前形态的技能冷却为初始冷却"): every ability with a
 * cooldown starts again from its initial cooldown (until 0.1.1 the countdowns ran on through the 重生).
 * @param {Unit} e
 */
function rebirthCooldowns(e) {
  for (const s of (e.mem.ab && e.mem.ab.list) || []) if (s.cd != null) s.left = num(s.icd, 0);
}

/** devices.js' lasting 活性源石 effect: a timed buff, not field state — cleared at a 重生 (rebirthCleanse). */
const INFECTION_BUFF = 'terrain:infection';

/** @param {Battle} b @param {Unit} e */
function rebirthCleanse(b, e) {
  for (const x of /** @type {BuffRec[]} */ (e.buffs.slice())) {
    if (x.persist || (x.source && x.source.side === 'enemy')) continue;
    if (x.source || x.status || x.key === INFECTION_BUFF) b.removeBuff(e, x);
  }
}

/**
 * "首次被击倒后重生 / 进入第二形态": the first knock-out is hidden (kill credit and bounty wait for the real death) and starts
 * a rebirth of `dur` s — statuses cleared (rebirthCleanse), invulnerable, untargetable, released by its blocker, inert
 * (no move / attack / skill).
 * `onKo(b, e, a)` runs at once (self-destruct, freeing prisoners …), `during(b, e, a, elapsed)` every tick of it; then the
 * enemy stands up with `hpRatio` of its max HP, `onReborn(b, e, a)` switches the form and `invincible` s of 无敌 follow.
 * `a.state`: undefined → 'reborn' → 'form2'; `mode` names the prefab's mode it stands up in (ai.js enemyMode). The 'telegraph' fx of the knock-out carries `form: 'reborn'` and the 'revive'
 * fx `form: 'form2'`: models with those clip sets (render/units.js FORMS — 锏, 扎罗, “复仇者”, 杰斯顿) play them.
 * `invincibleUntargetable` makes that 无敌 untargetable too (`自在`, upstream #510); the engine's `invulnerable` flag stays
 * damage protection only for every other enemy.
 * @param {{ dur?: number, hpRatio?: number, invincible?: number, invincibleUntargetable?: boolean, onKo?: AbFn | null,
 *   during?: ((b: Battle, e: Unit, a: EnemyAbility, elapsed: number) => unknown) | null, onReborn?: AbFn | null,
 *   key?: string, mode?: string | null }} [opts]
 * @returns {EnemyAbility}
 */
function reborn({ dur = 0, hpRatio = 1, invincible = 0, invincibleUntargetable = false, onKo = null, during = null, onReborn = null, key = 'ab:reborn', mode: toMode } = {}) {
  /** @param {Battle} b @param {Unit} e @param {EnemyAbility} a */
  const finish = (b, e, a) => {
    if (!e.alive || a.state !== 'reborn') return;
    a.state = 'form2';
    b.removeBuff(e, key);
    /** @type {AttackProfile} */ (e.profile).noAttack = a.noAtk;
    if (onReborn) safe(b, e, () => onReborn(b, e, a));
    e.hp = Math.max(1, e.s.maxHp * Math.max(0, Math.min(1, hpRatio)));
    if (invincible > 0) b.addBuff(e, { key: `${key}:inv`, duration: invincible, visible: true,
      flags: { invulnerable: true, ...(invincibleUntargetable ? { untargetable: true } : null) } });
    if (e.route) e.route.pts = null;
    e.atkCd = 0;
    rebirthCooldowns(e);
    // the prefab's mode it stands up in (`mode`: its name — Unit.DoReborn's SwitchMode): that mode's attack, ready
    if (toMode !== undefined) mode(b, e, toMode);
    setForm(b, e, 'form2', 'revive', { kind: 'reborn' });
  };
  return {
    killed(c, b, e, a) {
      if (a.state) return false;
      a.state = 'reborn';
      a.t0 = b.time;
      a.noAtk = /** @type {AttackProfile} */ (e.profile).noAttack;
      e.unbalanceUntil = -Infinity;   // a 重生 is a forced state change: it ends a 失衡 (PRTS 失衡位移机制 「例如复活」)
      rebirthCleanse(b, e);
      // `Enemy.DoFakeDeath` calls `ReleaseFromBlocker` first (공식 클라에서 확인, docs/rules/sim.md 深池逐火 余烬 줄): its
      // blocker lets go at the knock-out. Until 2026-12-17 nothing did — the rebirth buff's stun kept ai.js from the release
      // its 不可阻挡 asks for, so it stood up still blocked unless its new form carried a hand-made 不可阻挡
      b._unblock(e);
      e.hp = Math.min(1, e.s.maxHp);
      if (onKo) safe(b, e, () => onKo(b, e, a));
      if (!(dur > 0)) { finish(b, e, a); return true; }
      /** @type {AttackProfile} */ (e.profile).noAttack = true;
      b.addBuff(e, {
        key, duration: dur, visible: true, persist: true,
        flags: { invulnerable: true, untargetable: true, unblockable: true, noMove: true, stun: true },
        onTick: during ? (/** @type {BuffTick} */ { battle }) => during(battle, e, a, battle.time - /** @type {number} */ (a.t0)) : null,
        onExpire: (/** @type {BuffTick} */ { battle }) => finish(battle, e, a),
      });
      setForm(b, e, 'reborn', 'telegraph', { r: 1, dur, kind: 'reborn' });
      return true;
    },
  };
}

/**
 * 正面减伤: phys/arts damage from allies in front of the enemy (`a.facing` side) × (1 − cut); `face` updates a.facing.
 * Front = by grid column, as the official templates of both users (心虚设计师 enemy_crshd_t[shield], skzjxd_t[shield]:
 * ON_TAKE_DAMAGE CheckIfSourceGridPosFaceTargetGridPos, `_faceType` FRONT, `_targetColOffset` 0, `_faceIfSameCol` NONE):
 * the attacker's tile column against the enemy's, and an attacker in the same column is never in front (until
 * 2026-10-29 the exact x, so an offset inside one tile counted).
 * @param {number} cut @param {(b: Battle, e: Unit, a: EnemyAbility) => unknown} face @returns {EnemyAbility}
 */
function frontGuard(cut, face) {
  return {
    spawn(b, e, a) { a.facing = -1; a.px = e.x; },
    tick(b, e, a) { face(b, e, a); },
    hitIn(c, b, e, a) {
      const s = c.source, ty = c.dmg.type;
      if (!s || s.side !== 'ally' || (ty !== 'phys' && ty !== 'arts') || !(cut > 0)) return;
      if ((Math.round(s.x) - Math.round(e.x)) * /** @type {number} */ (a.facing) > 0) c.dmg.mul *= Math.max(0, 1 - cut);
    },
  };
}

/** Faces its walking direction (horizontal component; keeps the last one while standing). @param {Battle} b @param {Unit} e @param {EnemyAbility} a */
const faceMove = (b, e, a) => { const dx = e.x - /** @type {number} */ (a.px); if (Math.abs(dx) > 1e-6) a.facing = dx > 0 ? 1 : -1; a.px = e.x; };

/**
 * `onEnd(b, e, a)` as a 失衡 of the enemy ends (the buff templates' ON_BEFORE_EXIT_UNBALANCED_STATE; seen in its next turn, before
 * it acts again).
 * @param {(b: Battle, e: Unit, a: EnemyAbility) => unknown} onEnd @returns {EnemyAbility}
 */
function unbalanced(onEnd) {
  return {
    tick(b, e, /** @type {EnemyAbility & { on?: boolean }} */ a) {
      const was = a.on;
      a.on = unbalancedNow(b, e);
      if (was && !a.on) onEnd(b, e, a);
    },
  };
}

/**
 * `onWall(b, e)` once per 失衡 whose slide touches high ground (ON_COLLIDE_WITH_HIGHLAND: battle/displacement.js `e.wallHits`).
 * @param {(b: Battle, e: Unit) => unknown} onWall @returns {EnemyAbility}
 */
function hitsWall(onWall) {
  return {
    tick(b, e, /** @type {EnemyAbility & { hits?: number }} */ a) {
      const seen = a.hits ?? 0;
      a.hits = e.wallHits;
      if (e.wallHits > seen) onWall(b, e);
    },
  };
}

/** An arts-only barrier ("吸收法术伤害的屏障") of `amount`; `a.left` = what is left, `refresh(b, e)` restores it. `fxTag`: its
 *  client shield buffs' effects (render/fxstatus.js, 2026-10-21).
 *  `layers` (2026-10-21, docs/rules/sim.md 「리더 방벽 층 셋」): the client buff keys of a barrier the client builds from
 *  several shield buffs (鼠王 mousek_shield[a/b/c], 泥岩 enemy_mdrock_s_2[shield_a/b/c]). Each layer holds the whole
 *  `amount` — every buff copies the ability's / parent buff's blackboard into its own (Buff.Reset), and each layer's
 *  BlockDamage spends its own `dynamic` — so the barrier is `amount` × layers; they take damage in the order they were
 *  added (the buff list keeps equal event priorities in that order), the overflow of one going on to the next. Each layer
 *  is its own visible marker buff `<key>[n]` naming its client buff, removed when that layer is spent, so the render
 *  drops that layer's effect; the `whileUp` bonus then carries no effect tag and stays until the last layer breaks.
 *  `blockFx` (2026-10-23): its layers' BlockDamage names its block effect (`_specifyBlockEffect`), and the last one's graph a
 *  break effect — each layer that takes a hit whole (the client cancels it with that effect) or is drained sends fx
 *  'parry' { id, buff: `<key>[n]`, whole, broke } (render/fxgame.js parryFx; damage.js absorbShields for the buff ones).
 *  `brokeForm` (2026-10-23): the form its whole break puts the enemy in (`brokeMode`: its prefab mode, ai.js enemyMode), carried by the 'shieldBreak' fx — 鼠王's last layer
 *  mousek_shield[c] (template mousek_shield_end) switches it to its prefab mode NoShield as it ends (render/fxgame.js
 *  FORM_MODES: that mode's buff effects).
 *  `later`: its client buffs come after the enemy's birth (`DamageIn.cancelLater`).
 * @param {number} amount @param {{ later?: boolean, key?: string, whileUp?: Record<string, number> | null, fxTag?: string | null, layers?: string[] | null, blockFx?: boolean, brokeForm?: string | null, brokeMode?: string | null }} [opts] @returns {EnemyAbility} */
function artsBarrier(amount, { key = 'ab:artsBarrier', whileUp = null, fxTag = null, layers = null, blockFx = false, brokeForm = null, brokeMode = null, later = false } = {}) {
  const n = layers ? layers.length : 1;
  /** @param {number} i */
  const layerKey = (i) => `${key}[${i + 1}]`;
  return {
    refresh(b, e, a) {
      a.left = amount * n;
      a.layers = layers ? layers.map(() => amount) : null;
      b.fx('phase', { x: e.x, y: e.y, id: e.id, kind: 'artsBarrier', value: a.left });
      if (whileUp) b.addBuff(e, { key, persist: true, visible: !layers, mods: whileUp, fxTag: layers ? null : fxTag });
      if (layers) layers.forEach((t, i) => b.addBuff(e, { key: layerKey(i), persist: true, visible: true, fxTag: `buff:${t}` }));
    },
    spawn(b, e, a) { if (amount > 0) /** @type {NonNullable<EnemyAbility['refresh']>} */ (a.refresh)(b, e, a); },   // (its own `refresh`, above)
    hitIn(c, b, e, a0) {
      const a = /** @type {EnemyAbility & { left: number, layers: number[] | null }} */ (a0);
      if (!(/** @type {number} */ (a.left) > 0)) return;
      const lpF = expectedFinal(c.source, e, /** @type {DamageRec} */ (c.dmg)); // local patch: a forced number it stops → blue (local-hud.js)
      const take = absorbArts(c, /** @type {number} */ (a.left));
      /** @type {number} */ (a.left) -= take;
      if (a.layers) {
        let rest = take;
        for (let i = 0; i < n && rest > 0; i++) {
          if (!(a.layers[i] > 0)) continue;
          const d = Math.min(a.layers[i], rest);
          a.layers[i] -= d;
          rest -= d;
          const whole = rest <= 1e-6 && !!c.dmg.cancel, broke = a.layers[i] <= 1e-6;
          if (blockFx && (whole || broke)) b.fx('parry', { x: e.x, y: e.y, id: e.id, buff: layerKey(i), whole: whole ? 1 : 0, broke: broke ? 1 : 0 });
          if (a.layers[i] <= 1e-6 && /** @type {number} */ (a.left) > 1e-6) { a.layers[i] = 0; b.removeBuff(e, layerKey(i)); }
        }
      }
      if (c.dmg.cancel && later) c.dmg.cancelLater = true;
      if (c.dmg.cancel) blockedEvent(b, e, lpF, damageNumberFlag(c.dmg, 1, 0), key); // (0: what it left of the hit, damage.js numberLeft)
      if (/** @type {number} */ (a.left) > 1e-6) return;
      a.left = 0;
      if (a.layers) a.layers.forEach((/** @type {number} */ x, /** @type {number} */ i) => { /** @type {number[]} */ (a.layers)[i] = 0; b.removeBuff(e, layerKey(i)); });
      if (brokeForm) e.form = brokeForm;
      if (brokeMode) mode(b, e, brokeMode, false);   // the prefab's mode after the break (鼠王 NoShield: mousek_shield_end SwitchMode, no restart)
      b.fx('shieldBreak', { x: e.x, y: e.y, id: e.id, ...(brokeForm ? { form: brokeForm } : {}) });
      // the bonus it grants ends once the overflow of the breaking hit has landed (never before: an HP bonus removed
      // first would rescale HP and make the overflow count twice)
      if (c.dmg.cancel) b.removeBuff(e, key); else a.breaking = true;
    },
    taken(c, b, e, a) { if (a.breaking) { a.breaking = false; b.removeBuff(e, key); } },
  };
}

/**
 * "被击倒时暂时变为…，一段时间后重生" (talent Revive[Trigger]: 逐火 embers, 假想敌：再生's puppet). A knock-out of the first form is
 * no kill (credit, bounty and the kill count wait for the real death): HUSK_REBIRTH s of 重生 first — statuses cleared
 * (rebirthCleanse: a feared warrior is no unblockable ember), invulnerable, untargetable, unblockable, immobile, 失衡免疫 —
 * then the husk, which stands another `born` s (its mode's BornAnim cast, the embers' Start clip of 1 s; 再生's has no clip)
 * as guarded as before (PRTS 深池逐火战士 天赋 "被击倒后重生，持续1s，随后变为怨恨的余烬，1s内不移动且持有无敌+无法阻挡+失衡免疫"; PRTS
 * 特殊机制 §重生; the client's RebornState → Unit.DoReborn → SwitchMode → TriggerEnemySkill BornAnim, 2026-12-10) and lasts
 * until `delay` s after its begin: `hits` HP of 特殊生命值机制 (every damage instance removes 1 — PRTS 特殊机制
 * §特殊生命值机制; engine flag hitCount), no attack (缴械), walking its route on — 隐匿 (`stealthy`: targetable only while
 * blocked and for 3 s after the husk's own block ends — targeting.js
 * enemyStealthed; drawn solid meanwhile); 再生's 傀儡 "不可被阻挡" is its mode Prop's BLOCK_FREE passive (data `unblockable`,
 * battle/blocking.js _syncPrefabUnblockable — until 2026-12-17 a hand flag here). Killing the husk is
 * the real death; a husk still standing after `delay` s goes through a second 重生 (the client's SwitchToRebornState: the
 * same HUSK_REBIRTH s, as guarded, its statuses cleared) and stands up in its first form with full HP, and every later
 * knock-out starts it again ("一次又一次地站起").
 * `onHusk(b, e)` runs as the husk begins, after the 重生 ("进入此形态时": 再生's shields).
 * User report after 0.1.0 (#8): the v2.5 ember stood still, stealthed AND unblockable — nobody could ever target it.
 * fx (setForm): 'ember' {id, dur, form: 'fallen'} at the knock-out, 'ember' {id, hits, dur, form: 'husk'} as the husk begins,
 * 'revive' {id, kind: 'rise', form: 'husk'} as its second 重生 does (its sound), 'revive' {id, form: 'revived'} when it stands up (the
 * renderer switches the model's clip set: render/units.js FORMS).
 * @param {{ hits: number | undefined, delay: number | undefined, born?: number, stealthy?: boolean, onHusk?: ((b: Battle, e: Unit) => unknown) | null, key?: string, mode?: string }} opts @returns {EnemyAbility}
 */
function husk({ hits, delay, born = 0, stealthy = true, onHusk = null, key = 'ab:ember', mode: toMode }) {
  /** @param {Battle} b @param {Unit} e @param {EnemyAbility} a */
  const revive = (b, e, a) => {
    if (!e.alive || a.state !== 'husk') return;
    a.state = null;
    hitCount(b, e, false);
    e.base.maxHp = a.max;
    e.markDirty();
    void e.s;
    e.hp = e.s.maxHp;
    /** @type {AttackProfile} */ (e.profile).noAttack = a.noAtk;
    b.removeBuff(e, key);
    b.removeBuff(e, `${key}:reborn`);
    if (e.route) e.route.pts = null;
    e.atkCd = 0;
    if (toMode !== undefined) mode(b, e, null);   // back to its first mode, its attack ready
    setForm(b, e, 'revived', 'revive');
  };
  /** Guarded and standing: through a 重生 (no `t`: until begin / revive take it off) or for `t` s. @param {Battle} b @param {Unit} e @param {EnemyAbility} a @param {number} [t] */
  const guard = (b, e, a, t) => {
    a.rebornUntil = t ? b.time + t : Infinity;
    const flags = { invulnerable: true, untargetable: true, unblockable: true, noMove: true, noDisplace: true };
    b.addBuff(e, t ? { key: `${key}:inv`, visible: true, duration: t, flags } : { key: `${key}:reborn`, persist: true, flags });
  };
  /** The husk begins (the client's Unit.DoReborn). @param {Battle} b @param {Unit} e @param {EnemyAbility} a */
  const begin = (b, e, a) => {
    if (!e.alive || a.state !== 'husk') return;
    rebirthCooldowns(e);
    if (toMode !== undefined) mode(b, e, toMode);   // the husk's prefab mode; its blocked swing, if any, is an empty one — 逐火 embers' Prop `_combat`, data `attackAnim.modes.Prop.empty` —, and the husk is disarmed besides
    b.addBuff(e, { key, visible: true, persist: true, flags: { disarm: true, ...(stealthy ? { stealth: true } : {}) } });
    // its 无敌 is the status of the ember's own INVINCIBLE buff (the client's Prop-mode BornAnim enemy_duskls_invincible →
    // enemy_duskls_revive_2; render/fxstatus.js draws a `…:inv` status by the enemy's `inv` effects, 2026-10-23)
    if (born > 0) guard(b, e, a, born); else a.rebornUntil = b.time;
    b.removeBuff(e, `${key}:reborn`);
    setForm(b, e, 'husk', 'ember', { hits, dur: /** @type {number} */ (delay) + HUSK_REBIRTH });
    if (onHusk) onHusk(b, e);
    b.after(/** @type {number} */ (delay), () => rise(b, e, a), { owner: e });
  };
  /** Its second 重生 (the client's SwitchToRebornState, Enemy.DoFakeDeath again). @param {Battle} b @param {Unit} e @param {EnemyAbility} a */
  const rise = (b, e, a) => {
    if (!e.alive || a.state !== 'husk') return;
    e.unbalanceUntil = -Infinity;
    rebirthCleanse(b, e);
    b._unblock(e);
    guard(b, e, a);
    if (e.route) e.route.pts = null;
    b.fx('revive', { x: e.x, y: e.y, id: e.id, kind: 'rise', form: e.form });
    b.after(HUSK_REBIRTH, () => revive(b, e, a), { owner: e });
  };
  return {
    killed(c, b, e, a) {
      // an HP loss (流失 bypasses 无敌) during a 重生 (or the husk's born clip) cannot cut it short
      if (a.state === 'husk' && b.time < /** @type {number} */ (a.rebornUntil)) { e.hp = e.s.maxHp; return true; }
      if (a.state === 'husk' || !(/** @type {number} */ (hits) > 0) || !(/** @type {number} */ (delay) > 0)) return false;   // the husk's knock-out is the real death
      a.state = 'husk';
      e.unbalanceUntil = -Infinity;   // a 重生 is a forced state change: it ends a 失衡 (PRTS 失衡位移机制 「例如复活」)
      a.noAtk = /** @type {AttackProfile} */ (e.profile).noAttack;
      a.max = a.max ?? e.base.maxHp;
      rebirthCleanse(b, e);
      // the warrior's block ends before the ember gains its 隐匿 (upstream PR #465). The client: `Enemy.DoFakeDeath` calls
      // `ReleaseFromBlocker` first; the ember's mode — with its `Invisible` talent (`AdvancedCompoundToggleChecker`: on at
      // attach, off while blocked, back `_restoreDelay` 3 s after a block) — comes later, at `Unit.DoReborn` → `SwitchMode`.
      // So a fresh ember is 隐匿 unless something blocks it again; only its own block opens the 3 s window.
      b._unblock(e);
      /** @type {AttackProfile} */ (e.profile).noAttack = true;
      e.lastAttackAt = -Infinity;                         // the snapshot shows no attack of the fallen warrior
      setHits(e, /** @type {number} */ (hits));
      hitCount(b, e, true);
      guard(b, e, a);
      if (e.route) e.route.pts = null;
      setForm(b, e, 'fallen', 'ember', { dur: HUSK_REBIRTH });
      b.after(HUSK_REBIRTH, () => begin(b, e, a), { owner: e });
      return true;
    },
  };
}

/**
 * 守墓石像 / 愤怒的守墓石像 (PRTS 天赋): 地面模式 — melee attacks only while blocked; the first defeat is an instant 重生
 * (statuses cleared: rebirthCleanse) to 100 % HP into 转换模式 for stone.duration s — "无法被阻挡，自缚，失衡免疫，免疫浮空。
 * 防御力增加800，法术抗性增加30", no attack [ASSUMED: PRTS lists none] — then 飞行模式, "变为飞行单位，失衡免疫": a flyer
 * no push or pull moves, whose ranged attacks (the data's 1.6 radius) deal arts damage and never target flyers; the HP is
 * not refilled again. Its pages list no 静态刚体 (data `staticBody` stays off), so the 失衡免疫 of the flight is a persistent
 * `noDisplace` buff. 浮空 is refused from the statue on (`ab.immune`; data flyers refuse it anyway). [ASSUMED] a 浮空 it
 * already carries at the knock-out runs out. fx forms 'stone' / 'fly' (its Sleep and *_2 clips, render/units.js FORMS).
 * <破碎支柱> (an event device) has no counterpart in this mode.
 * @param {AbState} ab @returns {EnemyAbility}
 */
function statue(ab) {
  const dur = T(ab, 'stone.duration') ?? 0;
  return {
    spawn(b, e) { /** @type {AttackProfile} */ (e.profile).melee = true; },
    killed(c, b, e, a, ab2) {
      if (a.done || !(dur > 0)) return false;
      a.done = true;
      a.noAtk = /** @type {AttackProfile} */ (e.profile).noAttack;
      rebirthCleanse(b, e);                                 // "进行重生。重生瞬间完成"
      rebirthCooldowns(e);
      /** @type {AttackProfile} */ (e.profile).noAttack = true;
      e.hp = e.s.maxHp;
      ab2.immune = new Set([...(ab2.immune || []), 'levitate']);
      setForm(b, e, 'stone', 'stone', { dur });
      mode(b, e, 'Stone');   // (the prefab's mode 1; its Talent/stone holds BLOCK_FREE — data `unblockable` —, its melee Combat finds no target)
      b.addBuff(e, {
        key: 'ab:stone', duration: dur, visible: true, flags: { noMove: true, selfBound: true, noDisplace: true },
        mods: { defFlat: T(ab, 'stone.def') ?? 0, resFlat: T(ab, 'stone.magic_resistance') ?? 0 },
        onExpire: (/** @type {BuffTick} */ { battle }) => {
          if (!e.alive) return;
          e.motion = 'FLY';
          Object.assign(/** @type {AttackProfile} */ (e.profile), { noAttack: a.noAtk, melee: false, dmgType: 'arts', canTarget: (/** @type {Unit} */ u) => !u.isFlying });
          battle.addBuff(e, { key: 'ab:flight', persist: true, flags: { noDisplace: true } });
          if (e.route) e.route.pts = null;
          mode(battle, e, 'Fly');   // enemy_dugago_t[fly] SwitchMode 2: its ranged Attack
          setForm(battle, e, 'fly', 'revive', { kind: 'fly' });
        },
      });
      return true;
    },
  };
}

/**
 * Bleeding on hit (逐腐兽): `dmg` arts damage per second for `dur` s, removed by healing. A tick selects nobody
 * (`ignoreSelect`): it keeps hurting an ally that took off (起飞) after the bleed landed; so do the other enemy debuff DoTs
 * (沙狱, burnDot, 淤困). The attack's `_activeBuffs` enemy_nhstlk_t[bleeding]: its ticks are 无来源 and never take the last HP
 * (NoSourceDamage `_isUndeadable`; content/enemies.js ensureInstalled).
 * @param {number} dmg @param {number} dur @returns {EnemyAbility}
 */
function bleedOnHit(dmg, dur) {
  return beforeHit((b, e, u) => {
    if (!(dmg > 0 && dur > 0)) return;
    b.addBuff(u, {
      key: 'ab:bleed', duration: dur, refresh: 'replace', interval: 1, visible: true, fxTag: BUFF_OF.bleed,
      onTick: (/** @type {BuffTick} */ { battle, unit }) => battle.dealDamage(e, unit, { amount: dmg, type: 'arts', ignoreSelect: true, sourceless: true, tags: ['enemyAbility', BLEED_TAG] }),
    });
  });
}

/** 逐腐兽's own bleed. @param {AbState} ab @returns {EnemyAbility} */
const bleed = (ab) => bleedOnHit(T(ab, 'Bleeding.attack@bleeding_damage') ?? 0, T(ab, 'Bleeding.attack@duration') ?? 0);

/**
 * 【污染秽蚀】 zone (PRTS 萨卡兹枯朽战士 / 萨卡兹枯朽战车: "范围内位于低地/高地的我方干员和召唤物每秒受到50/25点真实普通伤害
 * （可对空，无视无法选择、迷彩；同名效果不叠加）"): `low` true damage per second on low ground, `high` on high ground, to every
 * ally inside (flyers, stealthed, untargetable and airborne 起飞 ones included — `ignoreSelect`; an airborne 蒂比 stands on
 * her low tile: `low`); a unit inside several zones takes one tick per second (`mem.pollutedAt`: the last tick it took).
 * `ability`: the official ability that leaves it (zone: the render draws its projectile's effects).
 * @param {Battle} b @param {Unit | null} src @param {number} x @param {number} y @param {number} r @param {number} life @param {number} low @param {number} high @param {string | null} [ability]
 */
function pollution(b, src, x, y, r, life, low, high, ability = null) {
  zone(b, { x, y, r, life, iv: POLLUTION_INTERVAL, kind: 'pollution', src, ability, tick(units) {
    for (const u of units) {
      // the client's polluted_area buff: IfElse(CheckHeightTypeOfCharacterRootTile LOWLAND) → polluted_damage_low / _high —
      // the tile under the unit, no motion check: a flyer (炎佑, unit.ground false) over a low tile takes `low` too
      const v = (u.isFlying ? b.grid.isLow(u.tileR, u.tileC) && !b._elevated?.has(u.tileR * COLS + u.tileC) : u.ground) ? low : high;
      if (!(v > 0) || b.time - (u.mem.pollutedAt ?? -Infinity) < POLLUTION_INTERVAL - 1e-6) continue;
      u.mem.pollutedAt = b.time;
      hurt(b, src, u, v, 'true', { tags: ['pollution'], ignoreSelect: true });
    }
  } });
}

/**
 * Damage zone (`amount` per tick, tagged `kind`). Unlike 【污染秽蚀】 it does not ignore 无法选择: it ticks on the allies
 * its area selection takes (areaAllies: no unblocking 隐匿, untargetable or sleeping ally; no airborne 起飞 one for a ground
 * enemy — PRTS 集团军重型火炮 【燃烧区域】 "碰撞不受迷彩制约，不可对空": 迷彩 only). A sourceless zone (`src` null: 假想敌：蚀裂's
 * 毒雾, an enemy's 死亡爆炸 with no 无视可选性 note on PRTS) selects as an effect with no selecting enemy: 隐匿 kept out, an
 * airborne 起飞 ally reached (§21.22; until 0.1.2 it took everyone inside). `noAir`: "不可对空" — a flying ally (the 炎佑
 * dragon) is skipped too (集团军重型火炮's 【燃烧区域】, since 0.1.3). `by` + `ability`: the enemy whose official ability
 * leaves it, apart from the damage source (假想敌：蚀裂's sourceless 毒雾 — zone: the render draws that ability's projectile).
 * @param {Battle} b @param {Unit | null} src @param {number} x @param {number} y @param {number} r @param {number} life @param {number} iv @param {number} amount @param {string} [type] @param {string} [kind] @param {string | null} [el] @param {number} [elAmount] @param {{ noAir?: boolean, by?: Unit | null, ability?: string | null }} [opts]
 */
function dmgZone(b, src, x, y, r, life, iv, amount, type = 'arts', kind = 'zone', el = null, elAmount = 0, { noAir = false, by = null, ability = null } = {}) {
  zone(b, { x, y, r, life, iv, kind, src: by, ability, pick: (zx, zy, zr) => areaAllies(b, src, zx, zy, zr).filter((u) => !(noAir && u.isFlying)), tick(units) {
    for (const u of units) {
      hurt(b, src, u, amount, type, { tags: [kind] });
      if (el && elAmount > 0) elem(b, src, u, el, elAmount, { tags: [kind] });
    }
  } });
}

/**
 * A cooldown skill ability (`id` labels it for tests / other abilities; `name` = the official ability name of its data
 * skill `s` — content/enemies.js onTick puts it on the cast's events). `atStrike`: `fire` is the ability's spell, which an
 * attack-slot cast runs at the frame its ability waits for (content/enemies.js castStrikeAt; docs/rules/sim.md 「적 스킬 =
 * 일반 공격 차례」 효과가 나는 때) — not at all when the cast is cut before it. A function `atStrike(b, e, a)` is that spell and
 * `fire` the cast's start (what it holds while it casts, the target it takes then). Returns the ability (a plain object
 * the kit may give more hooks — `onCut`, `projAlive`, `pause` …, content/enemies.js header), or null without a skill.
 * `sil` only for an ability that is no prefab skill read (no `s`, or `s.cast` null): a prefab skill's comes from its
 * `_ignoreSilence` (enemies/helpers.js attach).
 * @param {AbSkill | null | undefined} s
 * @param {AbFn | null | undefined | false} fire
 * @param {{ cond?: AbFn | null, sil?: boolean, cd?: number | null, icd?: number | null, id?: string | null,
 *   atStrike?: boolean | AbFn | null, avail?: AbFn | null }} [opts] `avail`: content/enemies.js onSkillSlot
 * @returns {EnemyAbility | null}
 */
const skill = (s, fire, { cond = null, sil = false, cd = null, icd = null, id = null, atStrike = false, avail = null } = {}) => (s || cd != null) && fire ? ({
  id: id ?? null, name: s?.name ?? null, sil, cd: cd ?? /** @type {AbSkill} */ (s).cd, icd: icd ?? /** @type {AbSkill} */ (s).icd, cond, fire, ...(avail ? { avail } : {}), ...(atStrike ? { atStrike: typeof atStrike === 'function' ? atStrike : true } : {}),
}) : null;

/**
 * Ability `a` (a skill's, or null) with a `faceTo` hook: the unit its ability turns to as the cast starts (`_faceToTarget`,
 * its input target), for a cast whose whole fire waits for the spell (a plain `atStrike`) — content/enemies.js castSkill
 * names it on the fx 'enemySkill' as `face`, with no other effect.
 * @param {AbFn} faceTo @param {EnemyAbility | null} a @returns {EnemyAbility | null}
 */
const faced = (faceTo, a) => (a ? Object.assign(a, { faceTo }) : null);

/** The tag on the hits of an SP skill's cast (spSkill): the kits' every-attack hooks (ep, a second hit) leave them alone. */
const SP_SKILL_HIT = 'spSkillHit';

/**
 * An enemy skill whose SP fills by its attacks (enemy_database spData INCREASE_WHEN_ATTACK; PRTS 「攻击N次后，下一次攻击…」 —
 * 粉碎攻坚手 `stuncombat`, 萨卡兹子裔责罚者 `StunAttack`, 无胄盟清扫小队 / 澪 `PowerAttack` …), as the official client casts it
 * (공식 클라에서 확인): every normal attack gives 1 SP (`Entity.SpController.OnOutputAttackOrHeal` → `_RecoverMp`, which stops
 * only for SP_RECOVER_STOPPED — a silence does not), up to its cost; with the SP full the prefab's `Skills/<name>` (a
 * MeleeAttack / RangedAttack / MultiMeleeAttack + EnemySkill) is cast at the next attack slot in place of the normal attack
 * (content/enemies.js onSkillSlot: `EnemySkill.CheckAvailable` asks the SP; its own clip, length and strike — skillCast),
 * spending the SP as it starts (`CastToTarget`). Its trigger is the prefab's (skillCast `trig`; most have none and take the main attack's find):
 * `pick(b, e)` = the units it takes as the cast starts, none = no cast; `strike(b, e, units)` = its spell at the clip's attack
 * event (archetypes skill `atStrike`: not at all when the cast is cut before it) on those still alive — its hits tagged
 * SP_SKILL_HIT. `ready`: the prefab's ReadyEnemySkillEffect — fx 'enemySkillReady' { ability, on: 1 } as the SP fills, on 0
 * as the cast finishes or is cut (`OnCastFinish` / `OnDetach`; a `_stopBeforeCast` one the view clears at the cast's start,
 * enemy-modes.json `readyEarly`). A silence holds the cast unless the prefab's EnemySkill has `_ignoreSilence` (skillCast
 * `ignoreSil`, enemies/helpers.js attach). Until
 * 2026-12-13 most of these kits made the (cost+1)-th normal attack stronger — the attack's clip and timing, no ready mark.
 * @param {AbSkill | null | undefined} s
 * @param {(b: Battle, e: Unit) => Unit[]} pick
 * @param {(b: Battle, e: Unit, units: Unit[]) => unknown} strike
 * `pool` (spPool): the enemy's one SP when it has several SP skills (the client's SP is the entity's, `Entity.m_sp`, and
 * each `EnemySkill` spends its cost from it) — the first spSkill made with the pool counts the attacks, a cast takes its
 * cost off it (`TryReduceSp`). `on(b, e)`: the skill's prefab mode is the current one (`Enemy.OnSwitchMode` attaches a
 * mode's skills and detaches the others: a detached skill is not cast and its cooldown stands, `pause`). `whileCasting`:
 * the ability's BuffDuringCasting buff (a buff record without its duration) on the caster from the cast's start to its
 * end, taken off when the cast is cut.
 * @param {{ ready?: boolean, pool?: SpPool | null, on?: ((b: Battle, e: Unit) => boolean) | null,
 *   whileCasting?: { key: string, [k: string]: unknown } | null }} [opts]
 * @returns {AbList}
 */
const spSkill = (s, pick, strike, { ready = false, pool = null, on = null, whileCasting = null } = {}) => {
  const cost = s && s.sp > 0 ? s.sp : 0;
  if (!s || !cost) return [];
  const S = pool || spPool();
  /** @type {{ lit: number, n: number, hit: Unit[] }} */
  const P = { lit: 0, n: 0, hit: [] };
  const me = {};
  if (!S.gain) S.gain = me;   // (the pool's attacks are counted once)
  const attached = (/** @type {Battle} */ b, /** @type {Unit} */ e) => !on || on(b, e);
  const mark = (/** @type {Battle} */ b, /** @type {Unit} */ e, /** @type {number} */ lit) => { if (ready) b.fx('enemySkillReady', { x: e.x, y: e.y, id: e.id, ability: s.name, on: lit }); };
  const fill = (/** @type {Battle} */ b, /** @type {Unit} */ e) => { if (S.sp >= cost && !P.lit && attached(b, e)) { P.lit = ++P.n; mark(b, e, 1); } };
  const off = (/** @type {Battle} */ b, /** @type {Unit} */ e, /** @type {number} */ n) => { if (n && P.lit === n) { P.lit = 0; mark(b, e, 0); } };   // once per fill
  const cast = /** @type {EnemyAbility} */ (skill(s, (b, e) => {
    S.sp = Math.max(0, S.sp - cost);
    const k = e.mem.ab && e.mem.ab.casting, n = P.lit;
    if (k) e.skillAnimUntil = k.until;
    if (k && k.until > b.time) b.after(k.until - b.time, () => off(b, e, n), { owner: e }); else off(b, e, n);
    if (whileCasting && k && k.until > b.time) b.addBuff(e, { ...whileCasting, duration: k.until - b.time });
    P.hit = pick(b, e);
    // the unit its ability turns to as the cast starts (`_faceToTarget`): the first it takes
    return P.hit[0] ? { faceTo: P.hit[0] } : null;
  }, { avail: (b, e) => attached(b, e) && S.sp >= cost, cond: (b, e) => pick(b, e).length > 0, atStrike: (b, e) => {
    const left = P.hit.filter((u) => u.alive && u.deployed);
    if (!left.length) return NO_TARGET;
    strike(b, e, left);
  } }));
  return [{
    spawn(b, e) { if (S.gain === me) S.sp = Math.min(cost, Number(e.def?.raw?.sp?.initSp) || 0); fill(b, e); },
    attack(_c, b, e) { if (S.gain === me && S.sp < cost) S.sp++; fill(b, e); },
  }, {
    ...cast, ...(on ? { pause: (/** @type {Battle} */ b, /** @type {Unit} */ e) => !on(b, e) } : null),
    onCut(b, e) { off(b, e, P.lit); if (whileCasting) b.removeBuff(e, whileCasting.key); },
  }];
};

/** @typedef {{ sp: number, gain: object | null }} SpPool One enemy's SP shared by its SP skills (spSkill `pool`): `gain` = the skill that counts the attacks. */
/** A new SpPool. @returns {SpPool} */
const spPool = () => ({ sp: 0, gain: null });

/**
 * The units an attack-slot skill's own trigger takes from the enemy's place (a SelectorTrigger with its CircleRange: the
 * enemy's attack reach — its range radius and the ally collider), as its attack takes them (`profile.canTarget`, the
 * attack's order), the first `n`.
 * @param {Battle} b @param {Unit} e @param {number} n @returns {Unit[]}
 */
const reachTargets = (b, e, n) => {
  const own = e.profile && typeof e.profile.canTarget === 'function' ? e.profile.canTarget : null;
  return byPriority(e, allTargets(b, e).filter((a) => hypot(a.x - e.x, a.y - e.y) <= (e.base.rangeRadius || 0) + ALLY_COLLIDER_RADIUS + 1e-9 && (!own || own(a)))).slice(0, n);
};

/**
 * One hit of an SP skill's cast (spSkill): ATK × `scale` of the enemy's damage type, an attack (`_attackType` 1, as its
 * normal attack's) — its projectile's when `isProjectile`.
 * @param {Battle} b @param {Unit} e @param {Unit} u @param {number} scale @param {boolean} [isProjectile]
 */
const spSkillHit = (b, e, u, scale, isProjectile = false) => {
  const t = (e.profile && e.profile.dmgType) || e.def.dmgType;
  return b.dealDamage(e, u, { amount: e.s.atk * scale, type: t === 'heal' ? 'arts' : t, isAttack: true, byAttack: false, isProjectile, tags: [SP_SKILL_HIT] });
};

/** The unit blocking enemy `e`, the only one its MeleeAttack takes (spSkill's `pick`). @param {Battle} _b @param {Unit} e @returns {Unit[]} */
const blockerOnly = (_b, e) => (e.blockedBy && e.blockedBy.alive ? [e.blockedBy] : []);

/**
 * A MeleeAttack SP skill that stuns what it hits (`_activeBuffs` stun, the skill's `stun` s): its blocker, ATK × `atk_scale`
 * (粉碎攻坚手 / 码头水手 `stuncombat`, 纠缠藤蔓 `StunAttack`).
 * `missable`: a cast that misses gives no stun — the buff table's (`isDamageMissable`); 码头水手's prefab carries a stun of its own without it.
 * @param {AbSkill | null | undefined} s @param {{ ready?: boolean, missable?: boolean, fxTag?: string | null }} [opts] `fxTag`: the stun's own effect (render/fxstatus.js) @returns {AbList}
 */
const stunSkill = (s, { ready = false, missable = true, fxTag = null } = {}) => spSkill(s, blockerOnly, (b, e, units) => {
  const dur = (s && s.bb.stun) || 0;
  for (const u of units) {
    // before the hit: one it knocks out and redeploys at once — 不屈, M3茧甲 — is another deployment, without the stun
    // (docs/rules/sim.md upstream 0.2.3 「N번째 공격마다 기절」)
    if (dur > 0 && (!missable || !castMissed(b))) b.applyStatus(u, 'stun', { duration: dur, source: e, fxTag });
    spSkillHit(b, e, u, (s && s.bb.atk_scale) ?? 1);
  }
}, { ready });

/** Blink past the blocker along the path (弑君者 / 卢西恩). Returns the start position. @param {Battle} b @param {Unit} e @param {number} dist @returns {{ x: number, y: number } | null} */
export function blinkForward(b, e, dist) {
  if (unbalancedNow(b, e)) return null;                              // 失衡: 「无法…使用技能」 — no blink meanwhile
  const from = { x: e.x, y: e.y };
  const R = e.route;
  let left = dist;
  // a route whose path was dropped (a displacement, the block slide: route.pts = null) is re-planned from where the
  // enemy stands, so the blink follows the path round the walls instead of a straight line to the checkpoint
  const L0 = R && R.legs && R.legs[R.legIdx];
  if (R && !R.pts && L0 && L0.t === 'move' && L0.r != null) planLeg(b, e, L0);
  if (R && R.pts && R.ptIdx < R.pts.length) {
    let i = R.ptIdx;
    while (left > 1e-9 && i < R.pts.length) {
      const p = R.pts[i];
      const d = hypot(p.x - e.x, p.y - e.y);
      if (d <= left) { e.x = p.x; e.y = p.y; left -= d; i++; } else { stepToward(e, p.x, p.y, left); left = 0; }
    }
  } else if (R && R.legs && R.legs[R.legIdx] && R.legs[R.legIdx].r != null) {
    const L = R.legs[R.legIdx];
    stepToward(e, L.c + (L.dc ?? 0), L.r + (L.dr ?? 0), dist);
  }
  // never end inside a wall
  if (!b.grid.groundPassable(Math.round(e.y), Math.round(e.x)) && e.motion !== 'FLY') { e.x = from.x; e.y = from.y; return null; }
  b.addBuff(e, { key: 'ab:blink', duration: 1, flags: { invulnerable: true, unblockable: true } });
  if (R) R.pts = null;
  b.fx('blink', { x: e.x, y: e.y, id: e.id, fx: from.x, fy: from.y });
  return from;
}

// ---------------------------------------------------------------------------------------------------------------
// kits by archetype (functions reused by several keys)

/** @param {string} el @param {...string} keys @returns {AbKit} */
const kitEp = (el, ...keys) => (ab) => [ep(el, T(ab, ...keys) ?? 0)];

/** @returns {AbList} */
const kitStealth = () => [stealth()];

/** @param {boolean} [artsOnly] @returns {AbKit} */
const kitTimes = (artsOnly = false) => () => [times(artsOnly)];

/** @type {AbKit} */
const kitRefraction = (ab) => [refraction(T(ab, 'refracting.magic_resistance', 'Refracting.magic_resistance') ?? 0)];

/** @param {boolean} [freeAll] @returns {AbKit} */
const kitPrisoner = (freeAll = false) => (ab) => [prisoner(ab, { freeAll })];

/**
 * Where and when the `DeadSpawn` talents' children come (공식 클라에서 확인 2026-11-20): their buff template enemy_dead_spawn
 * (磨砻 … 清明; 沉沙 / 新硎's enemy_dead_spawn[sfji] the same node) is SummonEnemiesFollowMyRoute with `_useMapPosition` on,
 * `_randomOffsetBound` 0.5 (the blackboard `offset_bound` over it — none of them has one) and `_useRandomDelay` with
 * `_randomDelayRange` 0.7: each child waits Range(0, 0.7) s, then stands where its host fell ± 0.5 on each axis when a
 * ground unit walks there, else on that spot (spawnChildren `spot`; docs/rules/sim.md 「사망 소환물의 자리」). Until
 * 2026-11-20 they came at once, 0.2 apart side by side.
 * @param {AbState} ab
 */
const deadSpawnSpot = (ab) => ({ map: true, bound: T(ab, 'DeadSpawn.offset_bound') ?? DEAD_SPAWN_BOUND, delay: DEAD_SPAWN_DELAY });

/** @param {AbList} [extra] @returns {AbKit} */
const kitDeathSpawn = (extra = []) => (ab) => [deathSpawn(ab.tS['DeadSpawn.enemy_key'], T(ab, 'DeadSpawn.cnt') ?? 0, { spot: deadSpawnSpot(ab) }), ...extra];

/** 粉碎攻坚手 / 码头水手 · `stuncombat` (spSkill: its clip is its attack's; the prefab's ReadyEnemySkillEffect). @type {EnemyKit} */
const kitStun3 = (ab, e) => stunSkill(ab.sk.stuncombat, { ready: true, missable: !e.defId.startsWith('enemy_1160_hvyslr'), fxTag: e.defId.startsWith('enemy_1160_hvyslr') ? 'buff:stun' : null });

/** @type {AbKit} */
const kitSelfFear = (ab) => [selfFear(ab)];

/** 深池逐火战士 / 精锐战士 / 护卫: knock-out ⇒ 1 s 重生 ⇒ 1 s of its born clip ⇒ a walking, 隐匿, disarmed 余烬 / 火灰 of prop_max_hp hits for `interval` s
 *  (PRTS 深池逐火战士 天赋: "基础最大生命值临时变为5…具有特殊生命值机制，不进行攻击，获得隐匿、缴械，10s后若未被击倒则变回战士形态并恢复所有
 *  生命"); blocking it lifts the 隐匿, so its blocker (and every operator in range) can beat it — also during the 3 s
 *  after the ember's own block ends (Battle._stealthSwitch). The warrior's former block ends before this new
 *  隐匿 source is added, so an unblocked fresh ember starts hidden (client prefab talent `Invisible`, see husk()).
 * @type {AbKit} */
const kitEmber = (ab) => [husk({ hits: T(ab, 'Revive[Trigger].prop_max_hp'), delay: T(ab, 'Revive[Trigger].interval'), born: ab.sk.BornAnim?.cast?.dur ?? 0, mode: 'Prop' })];

/**
 * 萨卡兹枯朽战士 / 组长 · death: 【污染秽蚀】 (PRTS 天赋 "{{特殊机制|死亡爆炸}}（释放半径2.0，持续8s的【污染秽蚀】）"). Silenced at its
 * death it releases nothing: PRTS 特殊机制 死亡爆炸 "如无特殊说明，此能力默认可沉默…若不处于沉默状态，将会…释放", and the
 * client agrees — its PollutedDie ability is a buff of template `projectile_on_killed` (battle prefab
 * enemy_1267_nhpbr / _2), whose ON_OWNER_KILLED first checks `CheckAbnormalFlag SILENCED` (unset) before it emits the
 * pollution projectile — the template of 高能源石虫's SILENCE-flagged blast too. Its handbook line alone is NORMAL, the one
 * exception to the handbook rule of content/enemies.js (community report of 2026-10-06, item 10: until 0.2.0 a
 * silenced one still poisoned its blockers).
 * @type {AbKit}
 */
const kitPolluted = (ab) => [{
  sil: true,
  death(c, b, e) {
    if (c.reason !== 'killed') return;
    pollution(b, e, e.x, e.y, T(ab, 'PollutedDie.projectile_range') ?? 1, T(ab, 'PollutedDie.projectile_life_time') ?? 0,
      T(ab, 'PollutedDie.polluted_damage_low') ?? 0, T(ab, 'PollutedDie.polluted_damage_high') ?? 0, 'PollutedDie');
  },
}];

// used by the other enemy modules (content/enemies.js and content/enemies/*.js)
export {
  BUFF_OF, stealth, runWhenHit, blockWeight, taunt, maxTargets, ep, onHitStatus, beforeHit, afterMain, splashAttack, pathKeysAhead,
  noAirTargets, resist, immuneTo, spSkill, spPool, spSkillHit, stunSkill, blockerOnly, reachTargets, enemyAura, allyAura, lowHpBuff, lowHpMode,
  deathBoom, refraction, setFloat, float, selfFear, freeAllPrisoners, reborn, frontGuard, faceMove,
  unbalanced, hitsWall, unbalancedBleed, artsBarrier, husk, statue, bleed, bleedOnHit, pollution, dmgZone, skill, faced, kitEp, kitStealth, kitTimes, kitRefraction,
  kitPrisoner, kitDeathSpawn, deadSpawnSpot, kitStun3, kitSelfFear, kitEmber, kitPolluted,
};
