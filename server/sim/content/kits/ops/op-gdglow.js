// server/sim/content/kits/ops/op-gdglow.js — 澄闪 (char_377_gdglow) 自选 operator kit: 6★ 驭械术师 (术师), an owned-6★ pick of the
// tier-5 and tier-6 自选 slots; every skill, both talents, the trait and both modules (FUN-X “辛劳之翼”, FUN-Y 梦想终将实现) at every
// form. Kit contract and the 自选 rules: ../README.md ("How to add an operator (自选)").
//
// Forms (data/backups.json units.char_377_gdglow): normal = E2 Lv1, skills at rank 4, no module; elite = E2 Lv60, rank 7, the
// picked module at stage 1 (tier 5) or 3 (tier 6) — the owner's decision of 2026-10-05. Full potential (the owner's decision of 2026-10-07).
// Sources: character_table / skill_table / battle_equip_table (zh_CN, as built into backups.json), PRTS 澄闪 (信标的愤怒 备注:
// "每层1.5%概率，初始1层；未成功自爆时对应浮游单元层数增加1层，叠加至40层后下次攻击必定自爆。对应浮游单元成功自爆后/澄闪部署时层数
// 重置。每个浮游单元自爆概率独立计算", "自爆伤害半径1.1；自爆不计入特性叠加；自爆伤害不受特性影响"; 精准导流 备注 "增加自身法术穿透
// 属性（直接加算）"; S3 备注 "停顿效果可应用于自爆"), PRTS 分支特性信息 驭械术师 ("浮游单元攻击不同目标/干员再部署时，上述的伤害立刻
// 恢复至初始值", "通过技能释放的浮游单元造成技能直接伤害，不受缴械类效果制约"), Arknights Terra Wiki Goldenglow, and the client's
// battle data read from the local install — charpack char_377_gdglow (the skill modes S1 / S2 / S3: an attack whose
// `_funnelActions` S1Funnel1–2 / S2Funnel1–2 / S3Funnel1–3 each throw a persistent funnel projectile at the attack's target
// (`_alwaysIncludeTarget`) and fire again only once it is gone (`_waitForProjectileInvalid`); S3's attack has no projectile
// of its own — "停止攻击" — and its funnels carry `sluggish`; OverrideTrait swaps the trait's Funnel trigger off in every
// skill mode; the talent config copies attack@prob / attack@atk_scale_2 into the skills), the funnel projectiles
// projectile_chr_gdglow_funnel_s1_1 … s3_3 (`_lifeTimeType` 2: until stopped, `_stopWhenSourceInvalid`, its crash
// AdvancedApplyDamage MAGICAL at atk_scale_2) and their s12 / s3 blast projectiles.
// - Trait (驭械术师) "操作浮游单元造成法术伤害；单元攻击同一敌人伤害提升（最高造成干员110%攻击力的伤害）" (trait bb init / delta /
//   max_atk_scale): the engine's funnel profile (professions.js: her normal attack = a body hit plus one drone addition at init → +delta per hit on
//   the same target → max). FUN-X: init 0.35 ("单元初始伤害提高"); FUN-Y: max 1.2. Ranged arts, 3-1, hits air (PRTS "可对空"),
//   blocks 1, ground enemies target her.
// - Skill drones (the three skills "浮游单元+N，释放浮游单元锁定敌人攻击 … 锁敌后直至敌人被击杀、自爆或技能结束后返回干员身边"): while a
//   skill runs every drone is out, 1 + attack@cnt of them; under S1 / S2 she still attacks with her own shot (the S1 / S2
//   modes' attacks fire projectile_chr_gdglow_s1 / _s2, arts at atk_scale 1 — checked against the official client), without
//   the trait's drone addition (OverrideTrait), and only S3 "停止攻击". The skill modes' attack is MultiFunnelRemoteAttack
//   (checked against the official client): a drone that is not out goes out with her next attack, on that attack's target
//   (S3's mode attack fires nothing and plays no clip: a cast every attack interval that releases them the attack time
//   after it starts), or — while she cannot attack — on its own selector's first target once her attack cooldown is ready
//   (droneSpec); it keeps that enemy — in range or not — until it falls or turns unselectable, then waits for the next
//   release. A drone out attacks its enemy every attack interval of hers less one frame (MultiFunnelHitBehaviour.Init; a
//   changed interval keeps its progress), the first as it is placed (its projectile's AttachToTarget sets it on the target,
//   so it is reached on its first tick, and `_waitFirstPeriod` is 0), for ATK × its own ramp: MultiFunnelTrait.SetFunnelAtkScale keeps one
//   record per drone (its funnel ability) across its locks and casts — the trait's init, +delta per hit while the target
//   stays the same, back to init on a different one, ≤ max — cleared at every deployment (MultiFunnelTrait.Reset); the
//   mode's first drone — the first whose hit came since the deployment — is the main one and carries the trait's own ramp
//   (`m_mainFunnelData`: loaded as it hits, given back as it stops). Arts
//   技能直接伤害 (isSkill, no normal attack: on-attack items skip it), and no 缴械 stops it (PRTS), nor do her stun / freeze
//   / silence: a placed drone's projectile ticks on its own and stops only when its target or she is gone or the target
//   turns invalid (`_CheckProjectileInValid`, checked against the official client).
// - T1 信标的愤怒 "技能开启后浮游单元攻击时有10%概率自爆（回到干员身边）对小范围敌人造成澄闪300%攻击力的法术伤害" (full potential:
//   315 %; bb attack@prob / attack@atk_scale_2 / attack@max_stack_cnt; FUN-X stage 3: 375 %): each skill drone (by its slot,
//   S3's third one too) holds a stack count from 1: on each of its attacks it self-destructs with prob × stacks (sure at
//   attack@max_stack_cnt: IBattleRandom.DicePRD per funnel ability, checked against the official client), else +1 stack;
//   the blast takes that attack's place (checked against the official client:
//   GdglowHitBehaviour.DealHitTarget rolls first and on a blast emits the blast projectile and stops the drone — no hit, no
//   ramp step), the drone goes back to her (its lock is free) and its count restarts at 1; the blast projectile sits on
//   the target's spot and stops 0.32 s after it reaches it (`_delayAfterReached`; 11 ticks after the roll, BLAST_LAND), its
//   hit only then (`_onlyCheckHitWhenStop`): atk_scale_2
//   × her ATK arts (isSkill, no ramp) to every enemy within 1.1 of that spot (中点判定, air units too) — checked against the
//   official client; every deployment of hers resets the counts.
// - T2 精准导流 "自身与浮游单元无视敌人15点法术抗性" (full potential: 18; bb magic_resist_penetrate_fixed; FUN-Y stage 3: 23):
//   resIgnoreFlat on her (her drones' damage is hers).
// - S1 火花四溅 (MANUAL, data DEFAULT, 25 s): ATK +atk, ASPD +attack_speed, 2 drones; her own shot goes on (no drone addition).
// - S2 电流翻涌 (AUTO, 持续时间无限 — a toggle): range 3-18 (the skill's grid), ATK +atk, 2 drones. It fires as soon as
//   its SP is full (skills.js autoCast).
// - S3 澄净闪耀 (MANUAL, data GDGLOW_SKILL_2 — "全场存在可选目标时释放技能", the rule named after it; 30 s): "停止攻击", range the
//   whole field, ATK +atk, 3 drones; every drone hit — and every blast (PRTS 备注) — 停顿 attack@sluggish s.

import { num, talentBb, skillRec, statBuff, shotCollider } from '../shared/tier1.js';
/** @import { KitFns, KitChess, KitSkill, Bb } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
import { WHOLE_FIELD } from '../shared/tier6.js';
import { canTargetEnemy } from '../../../targeting.js';
import { attachStopTime, stopSteps } from '../../../projectiles.js';
import { TICK } from '../../../constants.js';
import { funnelFirstTarget, canUseAttack, releasesOnOwn, restoreTime, restoreLeft, droneOut, droneWaits, dronePeriod, droneTurn, funnelHitScale, funnelStopRamp } from '../shared/funnel.js';

const S1 = 'skchr_gdglow_1';
const S2 = 'skchr_gdglow_2';
const S3 = 'skchr_gdglow_3';
/** 信标的愤怒's blast projectiles, one set under S1 / S2 and one under S3 (each one's collider radius is the blast: PRTS 备注
 *  "自爆伤害半径1.1", no blackboard key; the extracted records carry the same 1.1 on all eight). */
const BLAST_SHOT_S12 = 'projectile_chr_gdglow_funnel_s12_3', BLAST_SHOT_S3 = 'projectile_chr_gdglow_funnel_s3_4';
/** 信标的愤怒's blast projectile stops this long after it reaches the target's spot: its AttachToTarget `_delayTime` (`_delayAfterReached`). */
export const BLAST_DELAY = 0.32;
/**
 * …so its hit lands this long after the drone's roll (checked against the official client): the projectile fired in the
 * roll's step first ticks — and reaches — in the next one, where AttachToTarget starts its Stop as a battle coroutine of
 * round(BLAST_DELAY / tick) = 10 fixed frames (AsyncUtil.WaitForFixedSeconds); the coroutine pass of that same step counts
 * the first, so the stop lands in the coroutine pass (after the units) of the 10th step after the roll — here, a timer at
 * the start of the 11th.
 */
export const BLAST_LAND = attachStopTime(BLAST_DELAY);
export const DRONE_TAG = 'gdglow:drone';
export const BLAST_TAG = 'gdglow:blast';

/**
 * A skill drone (one funnel ability): `lock` its target while out, `cd` / `period` its hit timer, `rest` its restoring time
 * left after a stop.
 * @typedef {{ i: number, lock: Unit | null, at: number, cd: number, period: number, rest: number }} Drone
 */

/** @param {KitChess} chess @param {string} id @returns {Bb} */
const bbOf = (chess, id) => skillRec(chess, id)?.bb ?? {};

/** @type {KitFns} */
export default {
  char_377_gdglow: (bb, chess) => {
    const t0 = talentBb(chess, 0), t1 = talentBb(chess, 1);
    const prob = num(t0['attack@prob']), blastScale = num(t0['attack@atk_scale_2']);
    const maxStack = Math.floor(num(t0['attack@max_stack_cnt'])); // the projectile blackboard's max_stack_cnt (GdglowHitBehaviour.Init)
    const b1 = bbOf(chess, S1), b2 = bbOf(chess, S2), b3 = bbOf(chess, S3);
    const s2 = skillRec(chess, S2);
    /** @param {Bb} b */
    const drones = (b) => 1 + Math.max(0, Math.floor(num(b['attack@cnt'])));

    // The deployment's MultiFunnelTrait state (one record per drone, the mode's first carrying the trait's ramp — a blast
    // reaches no SetFunnelAtkScale): shared/funnel.js funnelRamps.

    /**
     * A drone that is out stops (its target lost, its blast, the skill's end): the lock is free, and the main drone gives its
     * ramp back to the trait (funnelStopRamp). `rest`: its hit timer's time left
     * less one frame (MultiFunnelHitBehaviour.StopProjectile); ≥ 0 keeps it restoring that long (`DelayToRestore`, a battle
     * coroutine of max(1, round(rest ÷ tick)) fixed frames whose first this step counts) — only the release by her
     * attack ignores that (MultiFunnelTrait.IsFunnelActive `ignoreRestoring`).
     * @param {Unit} unit @param {Drone} d @param {number} rest
     */
    const stopDrone = (unit, d, rest) => {
      if (!d.lock) return;
      d.lock = null;
      d.rest = restoreTime(rest);
      funnelStopRamp(unit, d.i);
    };

    /**
     * Drone `d` goes out on `t` (its funnel ability's RangedAttack throws its projectile, whose AttachToTarget sets it on
     * the target), hitting on its own timer (shared/funnel.js droneOut, droneTurn); `own`: released on its own selector.
     * @param {Battle} battle @param {Unit} unit @param {Drone} d @param {Unit} t @param {boolean} [own]
     */
    const place = (battle, unit, d, t, own = false) => {
      droneOut(battle, d, t, dronePeriod(unit), own);
      d.rest = 0;
      battle.fx('droneLock', { x: t.x, y: t.y, id: t.id, src: unit.id });
    };

    /**
     * One drone of `unit` attacks its enemy: a hit, or 信标的愤怒's blast in its place.
     * @param {Battle} battle @param {Unit} unit @param {Drone} d @param {Unit} t @param {number} sluggish
     */
    const droneHit = (battle, unit, d, t, sluggish) => {
      // 信标的愤怒 first (GdglowHitBehaviour.DealHitTarget → IBattleRandom.DicePRD, per funnel ability): the k-th roll since
      // the last blast hits with k × prob, and the attack@max_stack_cnt-th is sure (RandomExtensions.DicePRD: no roll once
      // k reaches the cap); a miss keeps k, a blast restarts it
      if (prob > 0 && blastScale > 0) {
        const st = unit.mem.gdStacks || (unit.mem.gdStacks = []);
        const k = st[d.i] ?? 1;
        if ((maxStack >= 1 && k >= maxStack) || battle.rng.chance(Math.min(1, prob * k))) {
          st[d.i] = 1;
          blast(battle, unit, d, t, sluggish);
          return;
        }
        st[d.i] = k + 1;
      }
      const scale = funnelHitScale(unit, d.i, t); // its own record (MultiFunnelTrait.SetFunnelAtkScale)
      // 2026-11-29: each locked hit sounds her skill's funnel projectile HIT (`_overrideAudioSignal` projectile_chr_gdglow_funnel_s1 /
      // _s2 / _s3, every drone of the skill; docs/rules/audio.md 「키트가 사건에 싣는 소리 키」), then the drone's
      // TriggerAudioSignalBehaviour (`_preDelay` 0.6 s after each hit, as 耶拉's)
      const si = unit.def?.skill?.index;
      const sk = Number.isInteger(si) ? `gdglow:s${/** @type {number} */ (si) + 1}` : null;
      battle.fx('drone', { x: t.x, y: t.y, id: unit.id, ...(sk ? { k: [sk, [`${sk}end`, 0.6]] } : null) });
      if (sluggish > 0) battle.applyStatus(t, 'sluggish', { duration: sluggish, source: unit });   // the funnel ability's `_activeBuffs`: on before the damage
      battle.dealDamage(unit, t, { amount: unit.s.atk * unit.s.atkScaleMul * scale, type: 'arts', isSkill: true, tags: ['skill', 'drone', DRONE_TAG], k: [] });   // its HIT: the fx `drone`
    };

    /**
     * 信标的愤怒's blast at drone `d`'s target; the drone goes back to her at once. The blast projectile
     * (projectile_chr_gdglow_funnel_s12_3…_6 / _s3_4…_7, checked against the official client) is set on the target's spot
     * (AttachToTarget, no follow), reaches it in its first tick and stops BLAST_DELAY s later (`_delayAfterReached`) —
     * BLAST_LAND after the roll; its hit is `_onlyCheckHitWhenStop` — the damage (and S3's 停顿) lands then, on the
     * selectable enemies within 1.1 of that spot at that moment, even if she has left (no `_stopWhenSourceInvalid`), with
     * her ATK of that moment (AdvancedApplyDamage, `_noSource` / `_forceUseProjectileCachedAtk` off → the source's
     * attributes as it lands). Its HitBehaviour's `_ignoreCamouflage` only lifts 迷彩 (HitBehaviour.DealHitTarget's
     * `isCamouflage` check), which foesInRadius does not check anyway. Its effects play as it starts
     * (`_effectsToTargetWhenStart`): the `explode` event now, carrying its STOP sound BLAST_LAND later.
     * @param {Battle} battle @param {Unit} unit @param {Drone} d @param {Unit} t @param {number} sluggish
     */
    const blast = (battle, unit, d, t, sluggish) => {
      const x = t.x, y = t.y, s3 = unit.def?.skill?.index === 2;
      const radius = shotCollider(unit.def, s3 ? BLAST_SHOT_S3 : BLAST_SHOT_S12, bb).radius;
      stopDrone(unit, d, -1); // back to her (stopped as its timer comes due: nothing left, no restoring)
      battle.fx('explode', { x, y, radius, id: unit.id, dmgType: 'arts', skill: 'gdglow:blast',
        k: [[s3 ? 'gdglow:boom3' : 'gdglow:boom12', BLAST_LAND]] }); // its STOP (_s3_boom / _s12_boom)
      battle.after(BLAST_LAND, () => {
        // her ATK as it lands; gone from the field, without her buffs (her finish cleared them — as 老鲤's S2 burst, op-lmlee.js)
        const atk = unit.alive ? unit.s.atk : Math.max(0, unit.s.baseAtk * (unit.cultMul?.atk ?? 1));
        for (const e of battle.foesInRadius(x, y, radius, true)) {
          if (!e.alive) continue;
          if (sluggish > 0) battle.applyStatus(e, 'sluggish', { duration: sluggish, source: unit });   // (the same ability's `_activeBuffs`)
          battle.dealDamage(unit, e, { amount: atk * blastScale, type: 'arts', isSkill: true, tags: ['skill', BLAST_TAG], k: [] });   // no HIT bank: its STOP, the fx `explode`
        }
      });
    };

    /** @param {Unit} unit @param {Unit | null | undefined} e @returns {e is Unit} */
    const ok = (unit, e) => !!e && e.alive && !e.hidden && canTargetEnemy(unit, e, unit.profile);
    /**
     * Her attack releases every drone that is not out (MultiFunnelRemoteAttack.DoCastOnTargets: `IsFunnelActive(…, true)` —
     * a restoring one too) on that attack's target.
     * @param {Battle} battle @param {Unit} unit @param {Unit | null | undefined} t
     */
    const release = (battle, unit, t) => {
      const D = unit.mem.gdDrones;
      if (!D || !ok(unit, t)) return;
      for (const d of D) if (!d.lock) place(battle, unit, d, t);
    };

    /**
     * A skill's drones: `n` of them; S3's carry 停顿 `sluggish` s. The skill modes' attack is MultiFunnelRemoteAttack (checked
     * against the official client): a drone that is not out goes out with her next attack, on its target (`onAttack`) —
     * S3's mode attack (`body` false) fires nothing and plays no clip, so the kit casts it: when its cooldown (her attack
     * interval, ready as the mode starts) is ready and she has a target, a cast that waits the whole attack time for an
     * attack event that never comes (EasyToStartAbility: `_waitForAttackEvent` 1, no clip → the attack time) and then
     * releases them, cut by her stun / 缴械 as any attack. While she cannot attack (`canUseAtkOrCbt` false: stun and the
     * like, 缴械) and that cooldown is ready, a drone neither out nor restoring goes out at once on its own selector's
     * first target (MultiFunnelRemoteAttack.OnTick, `CastDirectly`). `body`: she keeps attacking meanwhile with her own
     * shot only — the S1 / S2 modes' attacks fire projectile_chr_gdglow_s1 / _s2 (arts, atk_scale 1, as her Default shot)
     * and their OverrideTrait turns the trait's drone addition off — so the skill takes the profile's `funnelMul` away (the
     * released-drone pattern of 洛洛 S2) and gives it back at its end.
     * @param {number} n @param {number} sluggish @returns {KitSkill}
     */
    const droneSpec = (n, sluggish, body = false) => ({
      onStart({ battle, unit }) {
        unit.mem.gdDrones = Array.from({ length: n }, (_, i) => ({ i, lock: null, at: 0, cd: 0, period: 0, rest: 0 }));
        unit.mem.gdCast = body ? null : { cd: 0, swing: null };
        if (body && unit.profile && typeof unit.profile.funnelMul === 'function') {
          unit.mem.gdFunnelMul = unit.profile.funnelMul;
          unit.profile = { ...unit.profile, funnelMul: null };
        }
        battle.fx('drones', { x: unit.x, y: unit.y, id: unit.id, n });
      },
      onAttack({ battle, unit, targets }) {
        if (body) release(battle, unit, targets?.[0]);
      },
      onTick({ battle, unit, dt }) {
        const D = unit.mem.gdDrones;
        if (!D) return;
        // the drones out: each its own projectile, ticking whatever she does (her stun / 缴械 / silence stop none)
        for (const d of D) {
          if (unit.mem.gdDrones !== D || !unit.alive) return;
          d.rest = restoreLeft(d.rest, dt);
          if (!d.lock) continue;
          if (droneWaits(battle, d)) continue;
          if (!ok(unit, d.lock)) {
            const t = d.lock;
            stopDrone(unit, d, d.cd - TICK);
            if (t.alive) battle.fx('droneBack', { x: t.x, y: t.y, id: unit.id, tid: t.id });   // it comes back (fxgame.js droneBackFx)
            continue;
          }
          if (droneTurn(d, dronePeriod(unit))) droneHit(battle, unit, d, d.lock, sluggish);
        }
        if (unit.mem.gdDrones !== D || !unit.alive) return;
        const canAttack = canUseAttack(unit);
        const C = unit.mem.gdCast;
        let ready = unit.atkCd <= 1e-9;
        if (C) { // S3's mode attack
          C.cd = C.cd - dt > 1e-9 ? C.cd - dt : 0;
          if (C.swing && !canAttack) C.swing = null;
          if (!C.swing && canAttack && C.cd <= 1e-9) {
            const t = funnelFirstTarget(battle, unit);
            if (t) {
              const sw = C.swing = { t };
              C.cd = unit.s.interval;
              // its wait is over in the coroutine turn (docs/rules/sim.md 「전투 코루틴 차례」)
              battle.after(stopSteps(unit.s.interval) * TICK, () => {
                if (!unit.alive || unit.mem.gdCast !== C || C.swing !== sw) return;
                C.swing = null;
                release(battle, unit, t);
              }, { owner: unit, coroutine: true });
            }
          }
          ready = C.cd <= 1e-9;
        }
        if (!releasesOnOwn(unit, ready)) return;
        for (const d of D) {
          if (d.lock || d.rest > 0) continue;
          const t = funnelFirstTarget(battle, unit);
          if (t) place(battle, unit, d, t, true);
        }
      },
      onEnd({ unit }) {
        for (const d of unit.mem.gdDrones || []) stopDrone(unit, d, -1);
        unit.mem.gdDrones = null;
        unit.mem.gdCast = null;
        if (unit.mem.gdFunnelMul && unit.profile) unit.profile = { ...unit.profile, funnelMul: unit.mem.gdFunnelMul };
        unit.mem.gdFunnelMul = null;
      },
    });

    return {
      trait: { funnelK: 'gdglow:funnel' },   // the attached drone's projectile HIT (off in her skills: droneSpec)
      skills: {
        [S1]: {
          kind: 'duration',
          mods: { atkPct: num(b1.atk), aspd: num(b1.attack_speed) },
          ...droneSpec(drones(b1), 0, true),
        },
        [S2]: {
          kind: 'toggle',
          mods: { atkPct: num(b2.atk) },
          ...(s2?.rangeGrid ? { targeting: { rangeGrid: s2.rangeGrid.map((p) => [p[0], p[1]]) } } : {}),
          ...droneSpec(drones(b2), 0, true),
        },
        [S3]: {
          kind: 'duration',
          mods: { atkPct: num(b3.atk) },
          targeting: { rangeGrid: WHOLE_FIELD },
          attack: { noAttack: true },
          ...droneSpec(drones(b3), num(b3['attack@sluggish'])),
        },
      },
      talents: [
        { install(battle, unit) { // 信标的愤怒: the skill drones' self-destruct (droneHit); counts reset at every deployment
          battle.on('deploy', (ctx) => { if (ctx.unit === unit) unit.mem.gdStacks = []; }, { owner: unit });
        } },
        { install(battle, unit) { // 精准导流: 无视敌人 N 点法术抗性 (her drones' damage is hers)
          statBuff(battle, unit, 'talent:gdglow:pen', { resIgnoreFlat: num(t1.magic_resist_penetrate_fixed) });
        } },
      ],
    };
  },
};

