// server/sim/content/kits/ops/op-demetr.js — 贝洛内 (char_4037_demetr) 自选 operator kit: 6★ 斗士 (近卫), an owned-6★ pick of
// the tier-5 and tier-6 自选 slots; every skill, both talents, the trait, his module at every form and his summon 牵绊.
// Kit contract and the 自选 rules: ../README.md ("How to add an operator (自选)").
//
// Forms (data/backups.json units.char_4037_demetr, the DIY slot statuses): normal = E2 Lv1, skills at rank 4, no module;
// elite = E2 Lv60, rank 7, FGT-Y (his only module) at stage 1 (tier 5) or 3 (tier 6) or none. Full potential (the owner's
// decision of 2026-10-07). Sources: character_table / skill_table / battle_equip_table (zh_CN, as built into backups.json; the 牵绊 token
// record backups.json tokens.token_10065_demetr_dmtpos); PRTS 贝洛内 (家族手段 备注 "防御减少效果于贝洛内每次普通攻击时，计算伤害前
// 施加（可影响当次攻击）…防御减少方式为最终乘算…多个贝洛内之间的【手段】间仅防御减少量最高者生效…每0.1秒自然更新一次；当具有≥6层层数
// 的【手段】自然更新/响应更新时，若该【手段】的来源（贝洛内）不处于2技能状态或已离场，层数将强制变回5层…增伤效果为线性提升，可对任何来自
// 贝洛内的伤害（不止普通攻击）生效"; 街头直觉 备注 "部署时立刻获得80%物理/法术闪避，之后每秒衰减2%（至多衰减20次），最终变为40%";
// 家主的余裕 备注 "可触发两次第一天赋"; 军师的手段 备注; 清算 备注 — the 牵绊 rules, "每次移动的目标地块必须为合法、可部署、未部署有
// 牵绊/贝洛内自己以外单位的地面地块", "在受到致命伤害结算后立即结束技能，因返回而部署时获得短暂的不死", "若技能开启时，若存在目标则会立刻
// 尝试移动；否则会尝试原地移动一次", "技能结束时，若不位于初始位置且场上不存在牵绊，贝洛内将被强制撤退"); PRTS 牵绊 备注 (无敌, 孤立,
// 晕眩 / 冻结 / 寒冷 / 沉睡 免疫); PRTS 卫戍协议/帮助 特殊策略 (【清算】 "在自定义范围内存在敌人时释放技能", x-2); gamedata_const
// ba.addash 移动 "不退场，以当前血量在目标位置部署"; the client's battle data — charpack char_4037_demetr (every attack ability
// carries demetr_t1[def_dec]; S2 mode `demetr_s2[mark]`; S3 modes), skchr_demetr_3 (FlyToTarget / FlyToTargetSecond: the
// x-2 selector around his located tile, buildable melee low-ground tiles empty but for him and his token; RespawnEnd), buff
// _template_data `demetr_t1[def_dec]` / `[def_dec_core]` / `[dmg_inc]`, `demetr_t2[evade]`, `demetr_s3[bonus]` / `[target_timer]`
// / `[timer]` / `[elite_finish_listener]` / `[undeadable]` / `[restore]`; his skeleton (Skill_3_Back 0.5 s).
// - Trait (斗士) "能够阻挡一个敌人": the profession default (block 1, melee, ground only). Module FGT-Y “实用的工具” "生命值高于
//   50%时攻击速度+10" (trait bb attack_speed / hp_ratio): ASPD while HP > hp_ratio.
// - T1 家族手段 (bb attack@def / attack@limited_stack_cnt / attack@s2_limited_stack_cnt / attack@def_dec_duration,
//   min/max_hp_ratio, min/max_add_on_scale): each of his attack hits puts 【手段】 on its target before the damage (it counts
//   for that hit): one stack more (at most limited_stack_cnt, s2_limited_stack_cnt while S2 runs), DEF ×(1 − |def| × stacks)
//   (FINAL_SCALER), def_dec_duration s from the last hit; at s2_limited_stack_cnt stacks the target is 停顿 (sluggish) for as
//   long as it keeps them; every 0.1 s a 【手段】 above limited_stack_cnt whose 贝洛内 is not in S2 (or not on the field) drops
//   back to limited_stack_cnt, keeping its time. Several 贝洛内 (a shared field): each keeps his own stacks and time on the
//   enemy (demetr_t1[def_dec] tells its sources apart), and of their DEF reductions only the strongest acts (the derived
//   demetr_t1[def_dec_core]: one per enemy, `priorityBBKeys` def — PRTS 备注 "多个贝洛内之间的【手段】间仅防御减少量最高者生效");
//   停顿 while any of them is at his S2 cap. And every damage of his ×(1 + add-on), the add-on linear from min_add_on_scale at min_hp_ratio of the target's HP to
//   max_add_on_scale at max_hp_ratio and below (DamageScaleAccordingToHpRatio, the target's HP before the hit). FGT-Y stage 3:
//   8 % per stack, +50 % at most.
// - T2 街头直觉 (bb init_prob / dec_prob / trig_cnt): from every deployment — a 【移动】 is one (demetr_s3_t[born_sync]) —
//   physical and arts dodge init_prob, −dec_prob each second trig_cnt times (80 % → 40 %), then stays.
// - S1 家主的余裕 (AUTO, attack SP 4; data DEFAULT): the next attack strikes its target twice for atk_scale × ATK physical
//   (skchr_demetr_1: MultiMeleeAttack, `_additionalTimes` 1, `_waitAttackEventForAllAttacks` on; its clip Skill_1 carries two
//   OnAttack events, 0.233 / 0.433 s): the second strike lands SECOND_STRIKE after the first, one hit of the same attack, at
//   the same target while it lives and he can act (as 赫拉格 S1 — official client: with the flag on, the wait between strikes is
//   the clip's next attack event); each strike adds a 【手段】 stack.
// - S2 军师的手段 (MANUAL, 15 / 18 s; data DEFAULT: an enemy in its 3-13 box): range 3-13, ASPD +attack_speed, every attack strikes
//   attack@max_target targets for attack@atk_scale × ATK physical; 【手段】 up to s2_limited_stack_cnt and 停顿 at the cap. Its
//   attack is a projectile (projectile_chr_demetr_s2, TRACE_TARGET 10 — the extracted shot): each hit lands as it arrives (as
//   蒂比's attack, docs/rules/sim.md 「오퍼레이터 공격 형태」); ground targets only, as every attack of his (selector targetMotion 1).
// - S3 清算 (MANUAL, 30 s; data CUSTOM_RANGE on x-2): ATK +atk, ASPD +attack_speed, each damage instance attack@…prob to be
//   ×prob_atk_scale (AtkScaleUp: on the attack's ATK, before DEF). At the cast he 【移动】s (Battle.moveRedeploy: no exit, HP
//   and the skill kept, his other buffs ending with the old character, deploy effects again — 街头直觉's 80 %) onto the tile of the first ground enemy of the x-2 around
//   his located tile (his tile at the cast) whose tile he may take — a melee-buildable low-ground tile of the field, nobody
//   on it but his 牵绊 or himself, no knocked-out operator, no other piece's reserved tile — in the usual target order
//   (sortEnemyTargets); without one he moves in place once. He takes another target the same way when the elite / leader
//   enemy he attacked last (within attack@finish_listener_duration s) is knocked out, and whenever 1 s (interval × time_stack)
//   passed without him dealing damage — retried every interval while no target exists, never while he cannot act. Leaving his
//   located tile he leaves 牵绊 there (when none of his is up); moving back onto it retreats 牵绊 first. A lethal hit while it
//   runs does not knock him out: 不死, untargetable, blocking nothing, 禁疗 (demetr_s3[undeadable]) and the skill ends on the
//   next tick. At the end he returns (official client, DemetrS3CastSkill._RespawnToLocatedPos): on his located tile or with
//   牵绊 of his on it he casts the RespawnEnd ability where he stands — for its cast (its clip Skill_3_ReStart_Begin, 0.2 s:
//   respawnEndTime) invulnerable, blocking nothing, gaining no SP, no attack, stun / freeze immune (demetr_s3[respawn_end]:
//   INVINCIBLE, BLOCK_FREE, SP_RECOVER_STOPPED, SKILL_NOT_ACTIVATABLE, abnormalImmunes / Antis STUNNED FROZEN; PRTS
//   "因返回而部署时获得短暂的不死") — and at its cast end 牵绊 is retreated and he 【移动】s onto his located tile (in place when he
//   is there), which empties his SP; the guard ends with that cast, so none is left after the move. Otherwise ⇒ forced
//   retreat ('retreat').
//   Each move is instant here, at the end of the FlyToTarget / FlyToTargetSecond ability's clip (`_waitForAttackEvent`,
//   `_timeMode` 1, clip Skill_3_ReStart_Begin 0.2 s with no event: its wait ends at the limit). FlyToTargetSecond's cast
//   interrupts nothing but takes his animator: the swing under way strikes only at its attack time's end (startFly), the
//   move cuts it (docs/rules/sim.md 「즉발 스킬의 시전」).
// - 牵绊 (token_10065_demetr_dmtpos, S3 only — its variant bySkill 2): "贝洛内技能结束时返回该位置，并且其他干员不能部署" — it holds
//   his located tile; 无敌, untargetable, 孤立, no attack, blocks nothing (blockCnt 0) — PRTS 牵绊 备注.
// Melee, ground-only (data canHitFly false: no anti-air); ground enemies target him normally (no 起飞 / 迷彩 / 隐匿).

import { num, talentBb, traitBb, skillRec, up, onHitBy, toggleBuff, once, onDamagedOrVoid } from '../shared/tier1.js';
import { stepOf, STEP_PER_TICK } from '../shared/bounds.js';
import { isElite } from '../shared/tier6.js';
import { FATAL_PRIO } from '../../../constants.js';
import { absoluteRangeKeys, sortEnemyTargets } from '../../../targeting.js';
import { laterSpell, resolveHit } from '../../../ai.js';
/** @import { KitFns, KitChess, KitSpec } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { SkillCtx, SkillRuntime } from '../../../skills.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { Hook } from '../../../battle/hooks.js' */

const S1 = 'skchr_demetr_1';
const S2 = 'skchr_demetr_2';
const S3 = 'skchr_demetr_3';
export const BOND = 'token_10065_demetr_dmtpos';
/** S3's search area when the data carries none (x-2: the 5 × 5 square around him without its corners). */
const X2 = Object.freeze([[2, -1], [2, 0], [2, 1], [1, -2], [1, -1], [1, 0], [1, 1], [1, 2], [0, -2], [0, -1], [0, 0], [0, 1],
  [0, 2], [-1, -2], [-1, -1], [-1, 0], [-1, 1], [-1, 2], [-2, -1], [-2, 0], [-2, 1]]);
/**
 * demetr_s3[respawn_end] (BuffToOwnerDuringAbility ON_CAST_START → ON_CAST_END) lasts the RespawnEnd ability's cast
 * (official client): an EmptyAnimatedAbility on clip Skill_3_ReStart_Begin with `_timeMode` 0 (FROM_ATTACK_SPEED) and
 * `_maxAnimScale` 1 — the clip's length, or his attack time when that is shorter (AbstractAnimatedAbility.UpdatePlaybackSpeed,
 * the sim's castTiming). RETURN_GUARD: the clip (0.2 s) when the skill carries no clip timing.
 */
export const RETURN_GUARD = 0.2;
/**
 * S3's state for one cast (`unit.mem.demetrS3`): his located tile, 牵绊 there, the next timer move, the cast's activation,
 * the elite he last hit and when, a retarget asked, 不死 (the return under way), the move due at the end of its clip.
 * @typedef {{ home: [number, number], bond: Unit | null, next: number, act: number, lastHit: Unit | null, lastHitAt: number,
 *   retarget: boolean, undead: boolean, flyAt?: number }} DemetrS3
 */
/** @param {SkillRuntime | null | undefined} skill */
const respawnEndClip = (skill) => (skill?.cast?.dur > 0 ? /** @type {SkillRuntime} */ (skill).cast.dur : RETURN_GUARD);   // FlyToTarget's clip: the same Skill_3_ReStart_Begin
/** @param {Unit} unit @param {number} clip */
const respawnEndTime = (unit, clip) => {
  const iv = unit.s?.interval;
  return iv > 0 ? Math.min(iv, clip) : clip;
};
export const RETURN_GUARD_KEY = 'skill:demetr:respawnEnd';
/**
 * S3's respawns are born anew (RespawnCharacter → Character.MoveLikeRespawnSelf, the deployment path), and his prefab plays
 * Born at speed 1 (`_useRealBornTimeFromAnim`): each born state lasts the clip the mode it lands in plays for Born
 * (demetr_s3_t[born_sync] restarts it there) — a move's mode 3 S3_Resapwn: Skill_3_ReStart_End, the return's mode 4
 * S3_Restore: Skill_3_Back. Seconds, the clips' lengths (data/assets.json; test/sim/move-born.test.js holds these to them).
 */
export const MOVE_BORN = 0.3;
export const BACK_BORN = 0.5;
/** S1: the second strike after the first (Skill_1's OnAttack events, s). */
const SECOND_STRIKE = 0.2;
/**
 * 【手段】 on an enemy: the acting one (`data.stacks` / `data.src` of the strongest 贝洛内) and each 贝洛内's own stacks
 * (`meansKeyOf`); its 停顿 at the S2 cap; the 【手段】 refresh tick (PRTS 备注 "每0.1秒自然更新一次").
 */
export const MEANS_KEY = 'talent:demetr:means';
/** @param {Unit} src */
export const meansKeyOf = (src) => `talent:demetr:means@${src.id}`;
/** @param {BuffRec} b */
const isOwnMeans = (b) => b.key.startsWith('talent:demetr:means@');
export const MEANS_SLUG_KEY = 'talent:demetr:means:sluggish';
const MEANS_TICK = 0.1;
export const STREET_KEY = 'talent:demetr:street';
export const UNDEAD_KEY = 'skill:demetr:undeadable';

/** @param {KitChess} chess @param {string} id */
const bbOf = (chess, id) => skillRec(chess, id)?.bb ?? {};
/** S1's onHit: the attack's profile without this callback strikes `target` again SECOND_STRIKE s later, the same attackId. @param {SkillCtx} ctx */
function secondStrike({ battle, unit, target }) {
  if (!target) return;
  const prof = { ...battle.effectiveProfile(unit), skillOnHit: null };
  const attackId = battle._attackSeq;
  laterSpell(battle, unit, SECOND_STRIKE, (b) => {
    if (!target.alive) return;
    resolveHit(b, unit, prof, target, { isSkill: true, index: 0, attackId }, target.x, target.y);
  });
}
/** @param {Unit | null | undefined} u */
const s2On = (u) => !!(u && u.skill && u.skill.active && u.skill.id === S2);
/** @param {Unit | null | undefined} u */
const s3On = (u) => !!(u && u.skill && u.skill.active && u.skill.id === S3);

/** 牵绊's kit (a fresh one per summon): no attack, 无敌 and 孤立 (spawnToken adds untargetable). @returns {KitSpec} */
export function bondKit() {
  return {
    skill: null,
    trait: { noAttack: true },
    install(battle, tok) {
      battle.addBuff(tok, { key: 'token:demetr:bond', flags: { invulnerable: true, isolated: true }, persist: true, allowDead: true });
    },
  };
}

/** Put / refresh `unit`'s 【手段】 on `e` (the stack rule of demetr_t1[def_dec]: his own stacks, his S2 cap while it runs). @param {Battle} battle @param {Unit} unit @param {Unit} e @param {{ pct: number, cap5: number, cap8: number, dur: number }} p */
function applyMeans(battle, unit, e, p) {
  const old = /** @type {BuffRec | null} */ (e.findBuff(meansKeyOf(unit)))?.data?.stacks ?? 0;
  const cap = s2On(unit) ? p.cap8 : p.cap5;
  setMeans(battle, e, unit, { stacks: old < cap ? old + 1 : old, pct: p.pct, cap5: p.cap5, cap8: p.cap8 }, p.dur);
}
/** @param {Battle} battle @param {Unit} e @param {Unit} src @param {{ stacks: number, pct: number, cap5: number, cap8: number }} data @param {number} dur */
function setMeans(battle, e, src, data, dur) {
  battle.addBuff(e, { key: meansKeyOf(src), duration: dur, refresh: 'replace', source: src, data: { ...data, src }, tags: ['talent'], onExpire: ({ battle: b, unit: t }) => syncMeans(b, t) });
  syncMeans(battle, e);
}
/** demetr_t1[def_dec_core] on `e`: the strongest DEF reduction of the 贝洛内 holding 【手段】 there acts; 停顿 while one is at his S2 cap. @param {Battle} battle @param {Unit} e */
function syncMeans(battle, e) {
  let best = null, slug = null;
  for (const b of /** @type {BuffRec[]} */ (e.buffs)) {
    if (!isOwnMeans(b)) continue;
    const d = b.data;
    if (!best || d.pct * d.stacks > best.data.pct * best.data.stacks + 1e-12) best = b;
    if (d.stacks >= d.cap8 && (!slug || b.timeLeft > slug.timeLeft)) slug = b;
  }
  if (!best) { battle.removeBuff(e, MEANS_KEY); battle.removeBuff(e, MEANS_SLUG_KEY); return; }
  const d = best.data;
  // shown (`visible`): demetr_t1[def_dec_core]'s overrideEffectKey demetr_buff_01 on the enemy (render/fxstatus.js KEY_FX)
  battle.addBuff(e, { key: MEANS_KEY, refresh: 'replace', source: d.src, mods: { defMul: Math.max(0, 1 - d.pct * d.stacks) }, data: { stacks: d.stacks, pct: d.pct, src: d.src }, tags: ['talent'], visible: true });
  if (slug) battle.addBuff(e, { key: MEANS_SLUG_KEY, duration: slug.timeLeft, refresh: 'replace', source: slug.data.src, status: 'sluggish', mods: { moveMul: 0.2 }, visible: true, tags: ['talent'] });
  else battle.removeBuff(e, MEANS_SLUG_KEY);
}
/** The 0.1 s update of every 【手段】 (battle-wide, once): above the normal cap without its 贝洛内 in S2 ⇒ back to it. @param {Battle} battle */
function installMeansTick(battle) {
  once(battle, 'demetr:means', () => battle.every(MEANS_TICK, () => {
    for (const e of battle.enemies) {
      if (!e.alive) continue;
      for (const b of /** @type {BuffRec[]} */ (e.buffs).filter(isOwnMeans)) {
        const d = b.data;
        if (!(d.stacks > d.cap5)) continue;
        if (d.src && d.src.alive && d.src.deployed && s2On(d.src)) continue;
        setMeans(battle, e, d.src, { stacks: d.cap5, pct: d.pct, cap5: d.cap5, cap8: d.cap8 }, b.timeLeft);
      }
    }
  }));
}

/** @type {KitFns} */
export default {
  char_4037_demetr: (bb, chess) => {
    const tb = traitBb(chess);       // FGT-Y: attack_speed / hp_ratio
    const t0 = talentBb(chess, 0);   // 家族手段 (FGT-Y stage 3: def −0.08, max_add_on_scale 0.5)
    const t1 = talentBb(chess, 1);   // 街头直觉
    const b1 = bbOf(chess, S1), b2 = bbOf(chess, S2), b3 = bbOf(chess, S3);
    const s2 = skillRec(chess, S2), s3 = skillRec(chess, S3);
    const area = s3?.trigger?.customRangeGrid ?? X2;
    const means = {
      pct: Math.abs(num(t0['attack@def'])), cap5: Math.max(1, Math.floor(num(t0['attack@limited_stack_cnt'], 5))),
      cap8: Math.max(1, Math.floor(num(t0['attack@s2_limited_stack_cnt'], 8))), dur: num(t0['attack@def_dec_duration'], 10),
    };
    const hpHi = num(t0.min_hp_ratio, 1), hpLo = num(t0.max_hp_ratio, 0.2);
    const addLo = num(t0.min_add_on_scale), addHi = num(t0.max_add_on_scale);
    const iv = num(b3['attack@demetr_s3[target_timer].interval'], 0.5);
    const idle = iv * Math.max(1, num(b3['attack@demetr_s3[target_timer].time_stack'], 2));
    const listen = num(b3['attack@finish_listener_duration'], 3);
    const prob = num(b3['attack@demetr_s3[bonus].prob']), probScale = num(b3['attack@demetr_s3[bonus].prob_atk_scale'], 1);

    /** A tile he may 【移动】 onto (FlyToTarget selector options, PRTS 备注). @param {Battle} battle @param {Unit} unit @param {DemetrS3} st @param {number} r @param {number} c */
    const tileOk = (battle, unit, st, r, c) => {
      if (!battle.grid.inRect(r, c) || !battle.grid.canStand(r, c) || !battle.grid.isLow(r, c) || battle.downOn(r, c)) return false;
      if (r === unit.tileR && c === unit.tileC) return true;
      const occ = battle.unitAt(r, c);
      if (occ) return occ === st.bond;
      return !battle.isReservedTile(r, c, null, unit);
    };
    /** The first ground enemy of the x-2 around his located tile standing on a tile he may take. @param {Battle} battle @param {Unit} unit @param {DemetrS3} st */
    const pickTarget = (battle, unit, st) => {
      const keys = absoluteRangeKeys(area, st.home[0], st.home[1], unit.dir, 0);
      const list = battle.enemiesInKeys(keys, unit, { canHitFly: false, groundOnly: true })
        .filter((e) => !e.isFlying && tileOk(battle, unit, st, Math.round(e.y), Math.round(e.x)));
      sortEnemyTargets(battle, unit, list, unit.profile?.priority ?? null);
      return list[0] ?? null;
    };
    /** @param {Battle} battle @param {DemetrS3} st */
    const retreatBond = (battle, st) => {
      if (st.bond && st.bond.alive) battle.retreat(st.bond, { reason: 'expired', permanent: true, dying: false });
      st.bond = null;
    };
    /**
     * One 【移动】 of S3 onto (r, c): 牵绊 retreated first when it is his located tile, left there when he leaves it.
     * `second`: a FlyToTargetSecond move (the timer, a fallen elite) — its ability START sounds, FlyToTarget's has no bank
     * (fx `second`, public/js/audio.js).
     * @param {Battle} battle @param {Unit} unit @param {DemetrS3} st @param {number} r @param {number} c @param {boolean} [second]
     */
    const moveTo = (battle, unit, st, r, c, second = false) => {
      const [hr, hc] = st.home;
      const home = r === hr && c === hc;
      if (home && (unit.tileR !== hr || unit.tileC !== hc)) retreatBond(battle, st);
      const fromX = unit.x, fromY = unit.y;
      // (`k`: FlyToTargetSecond sounds its ability START; the first move, FlyToTarget, has no bank)
      // FlyToTarget(Second)'s RespawnCharacter: born anew (Character.MoveLikeRespawnSelf), demetr_s3_t[born_sync] restarting it in
      // mode S3_Resapwn, whose Born is Skill_3_ReStart_End — MOVE_BORN, his prefab playing Born at speed 1
      if (!battle.moveRedeploy(unit, r, c, { born: MOVE_BORN })) return false;
      battle.fx('teleport', { x: unit.x, y: unit.y, id: unit.id, fromX, fromY, ...(second ? { second: 1, k: 'demetr:s3fly' } : null) });
      if (!home && !(st.bond && st.bond.alive)) st.bond = battle.spawnToken(unit, BOND, hr, hc, { untargetable: true, kit: bondKit() });
      return true;
    };
    /**
     * FlyToTarget(Second): move onto the next target's tile; false without one (or when he cannot act). FlyToTarget at the
     * skill's start (demetr_s3[switch_mode]), FlyToTargetSecond after (`second`: demetr_s3[target_timer], the listeners).
     * @param {Battle} battle @param {Unit} unit @param {DemetrS3} st @param {boolean} [second]
     */
    const flyTo = (battle, unit, st, second = true) => {
      if (!up(unit) || !unit.canAct || st.undead) return false;
      const t = pickTarget(battle, unit, st);
      if (!t || !moveTo(battle, unit, st, Math.round(t.y), Math.round(t.x), second)) return false;
      st.next = battle.time + idle;
      return true;
    };
    /** FlyToTargetSecond is cast when there is a target: true then, the move comes at the end of its clip. @param {Battle} battle @param {Unit} unit @param {DemetrS3} st @param {SkillRuntime} skill */
    const startFly = (battle, unit, st, skill) => {
      if (!up(unit) || !unit.canAct || st.undead || !pickTarget(battle, unit, st)) return false;
      st.flyAt = battle.time + skill.castTiming().action;
      // The cast interrupts nothing (TriggerAbilityUseSelector → CastToTarget → OnCastStart only plays its clip), but its clip
      // takes his animator: the swing under way gets no OnAttack event of its clip, so its strike comes only at its wait
      // limit, the end of its attack time (EasyToStartAbility.WaitForNextEvent) — and the move, a new deployment, cuts it first
      // when that is later
      if (unit.swing && !unit.swing.replace) unit.swing.left = Math.max(unit.swing.left, unit.castLeft);
      return true;
    };

    return {
      skills: {
        [S1]: { kind: 'instant', attack: { atkScale: num(b1.atk_scale, 1), onHit: secondStrike } },
        [S2]: {
          kind: 'duration',
          mods: { aspd: num(b2.attack_speed) },
          targeting: { ...(s2?.rangeGrid?.length ? { rangeGrid: s2.rangeGrid } : {}), maxTargets: Math.max(1, num(b2['attack@max_target'], 3)) },
          // a projectile (the shot of the S2 mode: projectile_chr_demetr_s2, TRACE 10): flies as a ranged one does
          attack: { atkScale: num(b2['attack@atk_scale'], 1), attack: 'ranged', projectile: 'arrow', canHitFly: false, groundOnly: true,
            // the S2 mode's Attack BuffToOwner (`_runActionOnEvent` ON_SPELL_ON): demetr_s2[audio] at each shot (no attack bank of its own)
            strikeK: 'demetr:s2atk' },
        },
        [S3]: {
          kind: 'duration',
          castHolds: true,   // FlyToTarget Skill_3_ReStart_Begin: no attack before it ends (skchr_demetr_3 `_switchToState` 1)
          // FlyToTarget picks its target and moves him as its wait for an OnAttack runs out, at the end of Skill_3_ReStart_Begin (no OnAttack; `_selectTargetTiming` 1)
          mods: { atkPct: num(b3['attack@demetr_s3[bonus].atk']), aspd: num(b3['attack@demetr_s3[bonus].attack_speed']) },
          onStart({ battle, unit, skill }) {
            /** @type {DemetrS3} */
            const st = { home: [unit.tileR, unit.tileC], bond: null, next: battle.time + idle, act: skill.activations, lastHit: null, lastHitAt: -Infinity, retarget: false, undead: false };
            unit.mem.demetrS3 = st;
          },
          // "若技能开启时，若存在目标则会立刻尝试移动；否则会尝试原地移动一次"
          onStrike({ battle, unit }) {
            const st = unit.mem.demetrS3;
            if (!flyTo(battle, unit, st, false) && up(unit)) moveTo(battle, unit, st, unit.tileR, unit.tileC);
          },
          onTick({ battle, unit, skill }) {
            const st = unit.mem.demetrS3;
            if (!st) return;
            // FlyToTargetSecond under way: the same clip and wait as FlyToTarget, its target picked as they run out (a new
            // attack may start meanwhile: the cast is outside the Skill state)
            if (st.flyAt != null) {
              if (battle.time + 1e-9 < st.flyAt) return;
              st.flyAt = null;
              flyTo(battle, unit, st);
              return;
            }
            // the elite / leader he attacked last fell: FlyToTargetSecond at once (one try; the idle timer runs on)
            if (st.retarget) {
              st.retarget = false;
              if (startFly(battle, unit, st, skill)) return;
            }
            if (battle.time + 1e-9 < st.next) return;
            // no target (or he cannot act): the timer keeps counting — the next try at its next interval
            if (!startFly(battle, unit, st, skill)) {
              const step = stepOf('attack@demetr_s3[target_timer].interval', iv, 0.5);
              let guard = 0;
              while (st.next <= battle.time + 1e-9 && guard++ < STEP_PER_TICK) st.next += step; // loop-cap: stepOf interval
            }
          },
          onEnd({ battle, unit, skill }) {
            const st = unit.mem.demetrS3;
            unit.mem.demetrS3 = null;
            if (!st) return;
            battle.removeBuff(unit, UNDEAD_KEY);
            if (!unit.alive || !unit.deployed) { retreatBond(battle, st); return; }
            const [hr, hc] = st.home;
            const atHome = unit.tileR === hr && unit.tileC === hc;
            const bondUp = !!(st.bond && st.bond.alive);
            // DemetrS3CastSkill._RespawnToLocatedPos: on his located tile, or 牵绊 of his on it ⇒ the RespawnEnd ability; else
            // "贝洛内将被强制撤退"
            if (!atHome && !bondUp) { retreatBond(battle, st); battle.retreat(unit, { reason: 'retreat', dying: true }); return; }
            // RespawnEnd, cast where he stands: demetr_s3[respawn_end] from its cast start to its cast end, and demetr_s3[effect_1]
            // as FlyToTarget's (fx 'teleport', in place too; `back`; `k`: its own START sound)
            const clip = respawnEndClip(skill);
            const guard = respawnEndTime(unit, clip);
            skill.endClipScale(guard / clip);   // (its clip, the skill's `end` role, fitted into his attack time: the off event's scale)
            battle.fx('teleport', { x: unit.x, y: unit.y, id: unit.id, back: 1, k: 'demetr:s3back' });
            unit.swing = null;
            battle.addBuff(unit, { key: RETURN_GUARD_KEY, duration: guard, refresh: 'replace', flags: { invulnerable: true, noBlock: true, noSp: true, disarm: true }, tags: ['skill'] });
            battle.releaseBlocked(unit);
            // its abnormalImmunes / abnormalAntis STUNNED, FROZEN: none lands meanwhile, and one he carries does not stop the
            // cast (the move below comes whatever he carries)
            const immune = battle.on('beforeStatus', (c) => {
              if (c.target === unit && (c.status === 'stun' || c.status === 'freeze')) c.cancel = true;
            }, { owner: unit });
            // its cast end (ActionToOwner `_runActionOnEvent` ON_CAST_END): WithdrawTokens, then RespawnCharacter onto the
            // located tile (in place when he stands on it) — a 【移动】 that empties the SP (demetr_s3[restore]); the move
            // failing ⇒ InstantKill (a taken tile: unreachable while 牵绊 or he holds it — retreated as above)
            battle.after(guard, () => {
              battle.off(/** @type {Hook} */ (immune));
              battle.removeBuff(unit, RETURN_GUARD_KEY);
              retreatBond(battle, st);
              if (!unit.alive || !unit.deployed) return;
              // (clip: mode S3_Restore's Born pair; born anew as the moves, Born = Skill_3_Back — BACK_BORN)
              if (!battle.moveRedeploy(unit, hr, hc, { clearSp: true, clip: 'back', born: BACK_BORN })) { battle.retreat(unit, { reason: 'retreat', dying: true }); return; }
              battle.releaseBlocked(unit);
            }, { owner: unit });
          },
        },
      },
      talents: [
        { install(battle, unit) { // 家族手段
          installMeansTick(battle);
          battle.on('hit', (c) => {
            if (c.source !== unit || !c.dmg?.isAttack || !c.target || c.target.side !== 'enemy' || !c.target.alive) return;
            if (means.pct > 0) applyMeans(battle, unit, c.target, means);
          }, { owner: unit, priority: 10, calc: true }); // demetr_t1[def_dec]: his attacks' _activeBuffs, on before the damage
          if (addHi || addLo) {
            onHitBy(battle, unit, (c) => {
              const r = c.target.hpRatio;
              const t = hpHi > hpLo ? Math.min(1, Math.max(0, (hpHi - r) / (hpHi - hpLo))) : (r <= hpLo ? 1 : 0);
              c.dmg.mul *= 1 + addLo + (addHi - addLo) * t;
            });
          }
        } },
        { install(battle, unit) { // 街头直觉
          const init = num(t1.init_prob), dec = num(t1.dec_prob), cnt = Math.max(0, Math.floor(num(t1.trig_cnt)));
          if (!(init > 0)) return;
          /** @param {number} p */
          const set = (p) => battle.addBuff(unit, { key: STREET_KEY, mods: { dodgePhys: p, dodgeArts: p }, data: { p }, tags: ['talent'] });
          battle.on('deploy', (ctx) => {
            if (ctx.unit !== unit) return;
            const seq = unit.deploySeq;
            let p = init, n = 0;
            set(p);
            if (!(dec > 0) || !cnt) return;
            battle.every(1, (b, sc) => {
              if (!unit.alive || unit.deploySeq !== seq) { sc.cancel(); return; }
              p = Math.abs(p - dec);
              set(p);
              if (++n >= cnt) sc.cancel();
            }, { owner: unit });
          }, { owner: unit });
        } },
      ],
      install(battle, unit) {
        // FGT-Y: 生命值高于50%时攻击速度+10
        const aspd = num(tb.attack_speed);
        if (aspd) toggleBuff(battle, unit, 'trait:demetr:aspd', () => unit.hpRatio > num(tb.hp_ratio, 0.5), { aspd });
        // S3 清算: ×prob_atk_scale at prob per damage instance (AtkScaleUp: the attack's ATK, before DEF)
        if (prob > 0 && probScale !== 1) {
          onHitBy(battle, unit, (c) => {
            if (s3On(unit) && !c.dmg.noCalc && battle.rng.chance(prob)) c.dmg.amount *= probScale;
          }, 0, true); // demetr_s3[bonus] ON_CALCULATE_DAMAGE (Dice → AtkScaleUp)
        }
        // S3: the target he attacked last (an elite / leader one re-targets him when it falls within `listen` s)
        battle.on('hit', (c) => {
          const st = unit.mem.demetrS3;
          if (!st || c.source !== unit || !c.dmg?.isAttack || !c.target || c.target.side !== 'enemy') return;
          st.lastHit = c.target;
          st.lastHitAt = battle.time;
        }, { owner: unit, calc: true }); // demetr_s3[target_timer] ON_OUTPUT_DAMAGE: before the target can cancel the hit
        // S3: 1 s without output damage re-targets him (the timer restarts with each damage instance he deals: its
        // ON_OUTPUT_DAMAGE, before the target can cancel the hit — a cancelled one too)
        onDamagedOrVoid(battle, unit, (c) => {
          const st = unit.mem.demetrS3;
          if (st && c.source === unit && c.target && c.target.side === 'enemy') st.next = battle.time + idle;
        });
        battle.on('death', (c) => {
          const st = unit.mem.demetrS3;
          if (!st || c.reason !== 'killed' || c.unit !== st.lastHit || !isElite(c.unit) || battle.time - st.lastHitAt > listen + 1e-9) return;
          st.lastHit = null;
          st.retarget = true;   // taken in his next skill tick (the enemy index of that tick sees every enemy)
        }, { owner: unit });
        // S3: 受到致命伤害时不撤退但会结束技能 (demetr_s3[undeadable]); the return's short 不死
        battle.on('fatal', (c) => {
          if (c.unit !== unit) return;   // (no 不死 check in the client's buff: a held one does not keep his skill)
          const st = unit.mem.demetrS3;
          if (st && s3On(unit)) {
            c.prevented = true;
            if (st.undead) return;
            st.undead = true;
            battle.addBuff(unit, { key: UNDEAD_KEY, flags: { undying: true, untargetable: true, noBlock: true, healFree: true }, tags: ['skill'], visible: true });
            battle.fx('undying', { x: unit.x, y: unit.y, id: unit.id });
            const act = st.act;
            battle.after(0, () => { if (unit.mem.demetrS3 === st && s3On(unit) && /** @type {SkillRuntime} */ (unit.skill).activations === act) /** @type {SkillRuntime} */ (unit.skill).end('fatal'); }, { owner: unit });
            return;
          }
        }, { owner: unit, priority: FATAL_PRIO.later });
      },
    };
  },
};
