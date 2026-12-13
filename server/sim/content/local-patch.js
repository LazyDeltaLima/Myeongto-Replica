// Local patch, battle side: enemy fixes kept out of the upstream content files so that merging upstream releases
// stays conflict-free. content/index.js loads this file as one more domain module (one line: DOMAIN_NAMES.push), so it
// runs wherever the sim runs — the server and the browser (client-run boss / hidden fields).
//
// 假想敌：胄 死亡集群 vs 限伤: since 0.2.0 upstream's own (Battle.loseHp noHitLimit for the drone share, PR #209); our
// exemptDroneLink is gone.

//
// 圣堂剑士 (enemy_10087_hlchgr, 悬赏·特异II) — 赐我力量！ spends ammo. Official data: spData {maxSp 5, initSp 5, increment 0}
// (弹药上限：5, shown as its SP bar in bullet mode: prefab _showSpAsBulletMode), skill ForeverEnhance spCost 1 {atk_add 0.2,
// move_speed_add 0.2}, talent SkillTrigger {interval 6, max_stack_cnt 10}. Buff templates (zh_CN buff_template_data):
// hlchgr_t[skill_trigger] every `interval` s — while hlchgr_t[stack_mark] < max_stack_cnt — TriggerEnemySkill
// ForeverEnhance (_checkSkillReady: needs the bullet; interrupts the current ability, Skill clip); each cast adds 0.2 to
// the stored atk (AttributeModifier MULTIPLIER) and move_speed (start 1.0, FINAL_SCALER). PRTS 圣堂剑士: "每6s尝试触发
// 一次【赐我力量！】，最多成功触发10次 … 自身移动速度最终提升至(100%+增益层数×20%)；自身攻击力+(增益层数×20%)"; 不可被沉默.
// upstream (content/enemies.js KITS.enemy_10087_hlchgr): the same numbers on a plain 6 s timer, no ammo to see, no cast
// (it also enhances while stunned) and move speed as +20 % base each. Here: the upstream timer is taken out after
// enemies.js builds it (priority 99) and the ammo version attached; the bullets go to the snapshot as SP / SP max
// (`e.lpAmmo`, server/sim/snapshot.js unitTuple 1 line; render/units.js draws an enemy bar only when it has one).
// A trigger while stunned / frozen / asleep fails (no bullet, no count): Enemy.TriggerEnemySkill casts from no stun state
// (StunState.CheckSwitchOut, 공식 클라에서 확인).

import { abOf, attach, T, triggerEnemySkill } from './enemies.js';
import { attackMotionOf, motionTakes } from '../targeting.js';
/** @import { Battle } from '../Battle.js' */
/** @import { Unit } from '../units.js' */
/** @import { AttackProfile } from '../ai.js' */
/** @import { AbState, AbSkill, EnemyAbility } from './enemies.js' */

/** @param {Battle} battle */
export function install(battle) {
  battle.on('enemySpawn', (/** @type {{ enemy: Unit }} */ { enemy }) => { if (enemy && enemy.defId === HLCHGR) patchHlchgr(battle, enemy); }, { priority: 99 });
  // the normal attack's motion filter (docs/rules/sim.md 「적 비행 유닛 공격 전수 조사」): the prefab's UnitMode `_attack`
  // selector `_targetMotion` (data/enemies.json `attackMotion` / `attackMotionModes`, read by tools/local-extract/
  // enemy_projectiles.py — 深池暗影术师 「不会攻击飞行单位」 and the rest of the 2026-10-06 / 2026-11-20 sweeps; 扎罗's M2 only, as its
  // M1 attack never triggers) keeps a flyer out of a ground-only mode's candidates, on top of the kit's own rule (upstream
  // shoots a flyer with every ranged enemy that has none). A 起飞 ally is already out of a ground enemy's reach
  // (targeting.js evadesGround).
  battle.on('enemySpawn', (/** @type {{ enemy: Unit }} */ { enemy: e }) => {
    if (!enemy0(e) || !motionFiltered(e.def)) return;
    const own = /** @type {AttackProfile} */ (e.profile).canTarget;
    /** @type {AttackProfile} */ (e.profile).canTarget = typeof own === 'function'
      ? (/** @type {Unit} */ u) => motionTakes(attackMotionOf(e.def, e.form), u) && own(u)
      : (/** @type {Unit} */ u) => motionTakes(attackMotionOf(e.def, e.form), u);
  }, { priority: 99 });
  // a kit that picks its own attack targets in 'before' (“灵幛” everyone in reach, the 胄 blades, …) bypasses the engine's
  // candidate filter: after content (priority 50) their targets keep to the mode's motion again (an empty list = no attack)
  battle.on('beforeAttack', (c) => {
    const e = c.attacker;
    if (!enemy0(e) || !motionFiltered(e.def)) return;   // (no own field on the enemy: one object shape, feedback1-transform.test.js)
    const mask = attackMotionOf(e.def, e.form);
    c.targets = (c.targets || []).filter((/** @type {Unit | null} */ t) => t && motionTakes(mask, t));
  }, { priority: 49 });
  // skills whose client Trigger / Selector is _targetMotion 1: their target picks (enemies.js allTargets / targetsNear) skip a
  // flyer; an area their projectile then covers keeps its own client filter (鼠王 唱沙 / 沙狱, “自在” 纬地经天: collision 3)
  battle.on('enemySpawn', (/** @type {{ enemy: Unit }} */ { enemy }) => { if (enemy && NO_AIR_PICKS.includes(enemy.defId)) enemy.lpGroundPicks = true; }, { priority: 99 });
}

export const HLCHGR = 'enemy_10087_hlchgr';
/** Has the enemy def a normal attack whose motion leaves some unit out in a mode (data `attackMotion`)? */
/** @param {{ attackMotion?: number, attackMotionModes?: Record<string, number> | null } | null | undefined} d */
const motionFiltered = (d) => !!d && /** @type {number} */ (d.attackMotion) > 0 && (d.attackMotion !== 3 || Object.values(d.attackMotionModes || {}).some((v) => v !== 3));
// skill target picks, client _targetMotion 1: 鼠王 DriftSand / SandStorm / Mark Trigger, 杰斯顿 IronSandStorm Trigger (its
// stuns — PRTS 「禁锢装置/飞行单位以外」), “自在” CrossAttack / Mark Selector. Their area parts: enemies.js (“自在” 破桎而出 and
// “巨大的丑东西”'s 重生 bomb skip flyers there; 唱沙 / 沙狱 / 纬地经天 projectiles keep collision 3 — PRTS 「弹道可对空」)
export const NO_AIR_PICKS = Object.freeze(['enemy_1509_mousek', 'enemy_1516_jakill', 'enemy_1517_xi']);
/** @param {Unit | null | undefined} e */
const enemy0 = (e) => !!e && e.side === 'enemy' && !!e.profile;

/** After content/enemies.js (priority 100): replace its 6 s timer with the ammo skill. */
/** @param {Battle} b @param {Unit} e */
function patchHlchgr(b, e) {
  const ab = /** @type {AbState} */ (abOf(b, e));
  const sk = ab.sk.ForeverEnhance;
  if (!sk) return;
  ab.list = ab.list.filter((a) => !(a.tick && /** @type {number} */ (a.iv) > 0 && !a.lpAmmo)); // upstream's only ability: the plain timer
  const sp = (e.def && e.def.raw && e.def.raw.sp) || {};
  const max = Math.max(1, Math.floor(Number(sp.maxSp) || 0));
  e.lpAmmo = { left: Math.min(max, Math.max(0, Math.floor(Number(sp.initSp ?? max) || 0))), max };
  attach(b, e, [foreverEnhance(ab, sk)]);
}

/**
 * 赐我力量！: every SkillTrigger.interval s (hlchgr_t[skill_trigger], while hlchgr_t[stack_mark] < max_stack_cnt) a forced
 * cast of ForeverEnhance (TriggerEnemySkill `_checkSkillReady` — a bullet left, not while it casts —, `_interruptCurAbility`,
 * `_clearPalsyingBuffBeforeTrigger`; content/enemies.js triggerEnemySkill): it stands for the Skill clip (`_timeMode` 1, 1 s;
 * BuffDuringCastingFixed holds 缴械 meanwhile) and spends its bullet as the cast starts; at the clip's attack event (its
 * BuffToOwner `_runActionOnEvent` ON_SPELL_ON) hlchgr_s[enhance] adds one stack — a cast cut before it (a stun) adds none.
 * 공식 클라에서 확인 (prefab Skills/ForeverEnhance, buff templates hlchgr_t / hlchgr_s). Until 2026-12-13 it enhanced in its
 * tick and stood 0.5 s, no cast.
 */
/** The ability's own field: the stacks so far. @typedef {EnemyAbility & { n?: number }} EnhanceAb */
/** @param {AbState} ab @param {AbSkill} sk @returns {EnemyAbility} */
function foreverEnhance(ab, sk) {
  const maxCasts = T(ab, 'SkillTrigger.max_stack_cnt') ?? Infinity;
  const cost = Math.max(0, sk.sp ?? 1);
  const atk0 = T(ab, 'AttributeStorage.atk') ?? 0, move0 = T(ab, 'AttributeStorage.move_speed') ?? 1;
  return {
    name: sk.name,
    lpAmmo: true,
    iv: T(ab, 'SkillTrigger.interval') ?? 6,
    tick(b, e, a) {
      if ((/** @type {EnhanceAb} */ (a).n ?? 0) >= maxCasts || !(/** @type {{ left: number, max: number }} */ (e.lpAmmo).left >= cost)) return;
      triggerEnemySkill(b, e, a, { clearPalsy: true });
    },
    fire(b, e) { /** @type {{ left: number, max: number }} */ (e.lpAmmo).left -= cost; },
    atStrike(b, e, /** @type {EnhanceAb} */ a) {
      a.n = (a.n ?? 0) + 1;
      b.addBuff(e, { key: 'ab:enhance', persist: true, mods: { atkPct: atk0 + a.n * (sk.bb.atk_add ?? 0), moveMul: move0 + a.n * (sk.bb.move_speed_add ?? 0) } });
    },
  };
}
