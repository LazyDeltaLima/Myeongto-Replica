// server/sim/content/kits/ops/op-texas2.js — 缄默德克萨斯 (char_1028_texas2) kit, tier 4.
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import { TICK } from '../../../constants.js';
import { sortEnemyTargets } from '../../../targeting.js';
import { cutSwingClip, faceIdle } from '../../../ai.js';
import {
  AURA, num, tbb, grid, targetsInGrid, whileDeployed, toggleBuff, resCut, isSel, alt, lonely, withDefaults,
} from '../shared/tier4.js';
import { onDamagedOrVoid, dropSword } from '../shared/tier1.js';
/** @import { KitFns, KitSkill } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { SkillRuntime } from '../../../skills.js' */
/** @import { Scheduled } from '../../../battle/hooks.js' */

// S3 剑雨滂沱 timings (EN client prefab skchr_texas2_3, see the kit note): AppearSwordRain `_preDelay` / `_triggerDelta`,
// the rain buff's `firstTriggerInterval` (s); the rain sword, whose times its record holds (dropSword)
const S3_APPEAR_PRE = 0.6, S3_APPEAR_DELTA = 0.2, S3_RAIN_FIRST = 0.4, S3_SWORD = 'projectile_chr_texas2_s3_sword_rain';
// S2 阵雨连绵's deploy burst: the `Damage` ability's `_preDelay`, 0.16667 s = 5 frames (the client waits whole frames)
const S2_BURST_PRE = 5 * TICK;
// the sequence's first step `1Frame` (AnimatedActionToOwnerAbility: no clip, `_timeMode` 2, `_cooldown` 0, no action): one frame
// waited before its spell and one after it (max(1, round(time ÷ frame)) each); the burst ability is cast as it ends (s)
const FIRST_STEP = 2 * TICK;
// the deploy burst's casting (S2 `Damage` / S3 `AppearSwordRain`: `_timeMode` 2, `_cooldown` 1, no `_animKey` — the cast
// lasts its cooldown, the post delay included: EasyToStartAbility.get_postDelay); the next step of the skill's
// sequence (S2 `Duration`, S3 `ModeWithSwordRain`: ActiveBuffAbility) is cast after it, its buffs a frame later (s)
const BURST_CAST = 1;
// the OnAttack frame of the burst ability's opening clip, s: S2 Start_2, S3 Start_3 / Start_3_2 (the skeleton's events)
const S2_OPEN_HIT = 5 * TICK, S3_OPEN_HIT = 4 * TICK;

export default withDefaults({
  // ===== 缄默德克萨斯 (executor) S3 剑雨滂沱 (passive) — deploy burst 2×115 % + 1.5 s stun, sword rain 1/s; talents
  //       S1 细雨无声 (passive, for the skill duration: ATK up; hits silence the target 5 s/8 s — 失去特殊能力 — with
  //       260/320 arts per s meanwhile); S2 阵雨连绵 (passive: deploy burst 150 %/180 % arts + RES −15 %/−20 % around her;
  //       for the skill duration ATK up and attacks become arts double hits). Talent 德克萨斯传统 applies to every passive.
  //       The S3 burst and rain hit air units (their selectors' `_targetMotion` ALL; PRTS 备注 "效果可对空"), the S2 deploy burst
  //       ground units only (WALK_ONLY).
  //       S2 / S3 timing (EN client prefabs skchr_texas2_2 / _3, AbilitySequenceGroups 1Frame → burst → last step, each
  //       sub-ability starting when the one before finished its cast — the client's AbilitySequenceGroup._OnSubAbilityFinished):
  //       `1Frame` lasts FIRST_STEP (two frames), then the burst ability casts BURST_CAST (1 s); neither has a clip, so no attack
  //       speed scales their waits (`AbstractAnimatedAbility.UpdatePlaybackSpeed`: `m_animScale` 1). S2 `Damage` takes its targets as it is cast (`_selectTargetTiming` 0) and hits
  //       after `_preDelay` 0.167 s, the RES cut (`_activeBuffs`, one per 缄默德克萨斯: `independentCharacterSource`) before the damage; then `Duration` lasts
  //       `duration` from its cast — the skill `duration` + 1 s + a frame (the sequence's steps run after the units' ticks: the
  //       cooldown that keeps `Duration` affecting counts from the next tick on), while the skill-wide texas2_s_2[atk] (ATK, attack mode) holds from the
  //       start. S3 AppearSwordRain hits after `_preDelay` 0.6 s, twice 0.2 s apart (`_additionalTimes` 1, `_triggerDelta`
  //       0.2), re-selecting its targets each time (`_selectTargetTiming` 1) and stunning before each hit; a frame after its 1 s
  //       ModeWithSwordRain attaches the rain buff texas2_s_3[sword] (`firstTriggerInterval` 0.4, `triggerInterval` 1, life
  //       `duration`): the first rain 0.4 s after that (1.5 s after the deployment), then every second.
  //       Each rain sword (projectile_chr_texas2_s3_sword_rain) is born after its own `_randomDelayToBorn` (0–0.3 s, the
  //       battle rng; from the frame of the rain — the rain buff's trigger casts EmitSword in her turn, its spell a frame of waiting later is that step's coroutine pass) over the target chosen at the rain (EmitSword `_selectTargetTiming` 1) and hits it as its `_lifeTime` 0.1 s
  //       ends (`_alwaysHitTraceTargetInTheEnd`); a sword sent lands even when she recasts or leaves (no `_stopWhenSourceInvalid`). S1 is one buff ability:
  //       `duration` from the cast.
  char_1028_texas2: (bb, chess, def) => {
    const t0 = tbb(def, 0), t1 = tbb(def, 1);
    const tb = def.traitBb || {};
    const g = grid(def.skill?.rangeGrid) || [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 0], [0, 1], [1, -1], [1, 0], [1, 1]];
    const S1 = isSel(def, 'skchr_texas2_1'), S2 = isSel(def, 'skchr_texas2_2');
    const dur = num(def.skill?.duration, S1 ? 11 : S2 ? 8 : 6);
    const castS1 = (/** @type {Battle} */ battle, /** @type {Unit} */ unit) => {
      if (!unit.alive || !unit.deployed) return;
      battle.fx('swordRain', { x: unit.x, y: unit.y, id: unit.id });
    };
    // texas2_recast_not_valid (德克萨斯传统): a kill while the deploy burst casts does not recast (`mem.texasNoRecast`, the
    // talent below) — the S2 `Damage` / S3 `AppearSwordRain` abilities carry it (BuffDuringCasting, INFINITY: from their
    // cast start to OnCastFinish; the skill's own of 0.1 s — BuffDuringSkill — covers `1Frame`; the S3 second hit is inside)
    const noRecastWindow = (/** @type {Battle} */ battle, /** @type {Unit} */ unit) => {
      const w = unit.mem.texasNoRecast = {};
      battle.after(FIRST_STEP + BURST_CAST, () => { if (unit.mem.texasNoRecast === w) unit.mem.texasNoRecast = false; }, { owner: unit });
    };
    // S2 / S3: every pending hit / rain of the current release (cancelled when it ends: recast, retreat, death)
    const stopRelease = (/** @type {Unit} */ unit) => {
      for (const t of unit.mem.texasRelease || []) t.cancel();
      unit.mem.texasRelease = null;
    };
    const release = (/** @type {Battle} */ battle, /** @type {Unit} */ unit) => {
      stopRelease(unit);
      noRecastWindow(battle, unit);
      const timers = unit.mem.texasRelease = /** @type {Scheduled[]} */ ([]);
      const seq = unit.deploySeq;
      const live = () => unit.alive && unit.deployed && unit.deploySeq === seq && unit.mem.texasRelease === timers;
      return { timers, live };
    };
    // the burst ability is cast: its opening clip (Start_2 / Start_3 / Start_3_2) and cast effects start now (render/fxmap.js
    // STEP_CASTS). Its AnimationEmitBehaviour (`_settings`: ON_CAST_START the opening clip, ON_CAST_END `Idle` with
    // `faceToIdleDirection`; `checkCanUseAbilityFlag`, not `checkCannotUseWhenNotIdle`) plays both over whatever she is doing: an
    // attack swung before loses its clip, whose OnAttack event it waits for (cutSwingClip). The born state ends BORN_TIME 1 s after
    // the deployment, two frames before this cast does: an attack she starts at once strikes only as its swing ends
    // (docs/rules/sim.md 「다른 능력이 공격 클립을 끊을 때」)
    const burstCast = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {(() => boolean)} */ live) => {
      battle.fx('swordStorm', { x: unit.x, y: unit.y, id: unit.id });
      if (unit.canAct) cutSwingClip(unit, S2 ? S2_OPEN_HIT : S3_OPEN_HIT);
      return battle.after(BURST_CAST, (/** @type {Battle} */ b) => {
        if (!live() || !unit.canAct) return;
        b.fx('castStepEnd', { x: unit.x, y: unit.y, id: unit.id });
        faceIdle(b, unit);
        cutSwingClip(unit);
      }, { owner: unit });
    };
    const castS2 = (/** @type {Battle} */ battle, /** @type {Unit} */ unit) => {
      if (!unit.alive || !unit.deployed) return;
      const { timers, live } = release(battle, unit);
      const mr = num(bb.magic_resistance, 0);
      /** @type {Unit[]} */
      let foes = [];
      timers.push(battle.after(FIRST_STEP, (/** @type {Battle} */ b) => {
        if (!live()) return;
        timers.push(burstCast(b, unit, live));
        foes = targetsInGrid(b, unit, g).filter((e) => !e.isFlying);
      }, { owner: unit }));
      timers.push(battle.after(FIRST_STEP + S2_BURST_PRE, (/** @type {Battle} */ b) => {
        if (!live()) return;
        for (const e of foes) {
          if (!e.alive) continue;
          if (mr) b.addBuff(e, { key: `texas2:resDown^${unit.uid ?? unit.id}`, duration: num(bb.debuff_duration, 8), refresh: 'extend', mods: resCut(mr), source: unit });
          b.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale, 1.5), type: 'arts', isSkill: true, tags: ['skill', 'burst'] });
        }
      }, { owner: unit }));
    };
    const castS3 = (/** @type {Battle} */ battle, /** @type {Unit} */ unit) => {
      if (!unit.alive || !unit.deployed) return;
      const { timers, live } = release(battle, unit);
      timers.push(battle.after(FIRST_STEP, (/** @type {Battle} */ b) => { if (live()) timers.push(burstCast(b, unit, live)); }, { owner: unit }));
      const appear = (/** @type {Battle} */ b) => {
        for (const e of targetsInGrid(b, unit, g)) {
          b.applyStatus(e, 'stun', { duration: num(bb['appear.stun'], 1.5), source: unit });   // (`_activeBuffs`, as EmitSword's below: before the damage)
          b.dealDamage(unit, e, { amount: unit.s.atk * num(bb['appear.atk_scale'], 1.15), type: 'arts', isSkill: true, tags: ['skill', 'burst'], k: [] });   // (AppearSwordRain has no HIT bank: the bank is the sword rain's)
        }
      };
      const sword = (/** @type {Battle} */ b, /** @type {Unit} */ e) => {
        dropSword(b, unit, S3_SWORD, e, () => {
          b.applyStatus(e, 'stun', { duration: num(bb.stun, 0.2), source: unit });
          b.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale, 0.85), type: 'arts', isSkill: true, tags: ['skill', 'swordRain'] });
        });
      };
      const rain = (/** @type {Battle} */ b, /** @type {Scheduled} */ sched) => {
        if (!live() || !unit.skill?.active) { sched.cancel(); return; }
        const list = targetsInGrid(b, unit, g);
        sortEnemyTargets(b, unit, list, null);
        for (const e of list.slice(0, Math.max(1, Math.floor(num(bb.max_target, 2))))) sword(b, e);
      };
      timers.push(battle.after(FIRST_STEP + S3_APPEAR_PRE, (/** @type {Battle} */ b) => { if (live()) appear(b); }, { owner: unit }));
      timers.push(battle.after(FIRST_STEP + S3_APPEAR_PRE + S3_APPEAR_DELTA, (/** @type {Battle} */ b) => { if (live()) appear(b); }, { owner: unit }));
      // ModeWithSwordRain, cast as AppearSwordRain's casting ends: its rain buff a frame later
      timers.push(battle.after(FIRST_STEP + BURST_CAST + TICK, (/** @type {Battle} */ b) => {
        if (!live()) return;
        const r = b.every(Math.max(0.1, num(bb['texas2_s_3[sword].interval'], 1)), rain, { owner: unit, late: true });   // (the buff's trigger casts `EmitSword`, whose spell comes in that step's coroutine turn)
        r.due = b.time + S3_RAIN_FIRST;
        timers.push(r);
      }, { owner: unit }));
    };
    const cast = S1 ? castS1 : S2 ? castS2 : castS3;
    /** @type {KitSkill} */
    const skill = {
      // S2 / S3: the last step (`Duration` / ModeWithSwordRain, buffs of life `duration`) starts after the burst's casting
      kind: 'duration', activateOnDeploy: true, duration: S1 ? dur : BURST_CAST + TICK + dur, spCost: 0, spType: 'none', trigger: 'NEVER',
      mods: { atkPct: num(t0.atk, 0.2) + (S1 || S2 ? num(bb.atk) : 0) },
      // 德克萨斯传统's recast: the S3 opens on Start_3_2 instead of Start_3 (render: anims skill `variants`)
      castVariant: ({ reason }) => (reason === 'kill' ? 'recast' : null),
      onStart({ battle, unit }) { cast(battle, unit); },
      onEnd({ unit }) { unit.mem.texasNoRecast = false; stopRelease(unit); },
    };
    return {
      skills: {
        skchr_texas2_3: skill,
        ...alt(def, {
          skchr_texas2_1: () => skill,
          skchr_texas2_2: () => skill,
        }),
      },
      // S2: 攻击变为二连击 while the passive lasts
      trait: S2 ? { hitsFn: (b, u) => (u.skill?.active ? 2 : 1) } : undefined,
      talents: [
        { install(battle, unit) { // 德克萨斯传统 (2nd half): first kill of each deployment ⇒ recast + full heal
          // The client (buff templates texas2_t_1[recast] / [recast_after_born] / [conditional_atk], MultiAppearSkill):
          // her first kill (ON_TARGET_KILLED) marks texas2_recast_already — once per deployment — and adds an INFINITY
          // check buff (every 0.03 s) whose first trigger always ends it and the recast effects (`AlwaysNext`), setting the
          // skill pending to cast only without texas2_recast_not_valid: a first kill by the deploy burst (S2 `Damage`, the
          // two S3 `AppearSwordRain` hits) is spent with no recast. The pending skill recasts on a later tick once she can
          // use it (`MultiAppearSkill.OnTick`: alive + `ownerCanUseSkill` — a stun waits), and the full heal is that
          // skill start's (ON_SKILL_START with texas2_recast_already → HealViaMaxHpRatio).
          // (the passive's deploy burst runs inside skill.reset, BEFORE the `deploy` hook: the per-deployment state is
          // therefore reset when she leaves the field, so a kill by the deploy burst itself counts as the first)
          battle.on('death', (c) => {
            if (c.unit !== unit) return;
            unit.mem.texasKilled = unit.mem.texasNoRecast = false;
          }, { owner: unit });
          battle.on('kill', (c) => {
            if (c.killer !== unit || !unit.alive || c.victim.side !== 'enemy' || unit.mem.texasKilled) return;
            unit.mem.texasKilled = true;
            battle.removeBuff(unit, 'texas2:swordplay');
            battle.removeBuff(unit, 'texas2:recast');
            if (unit.mem.texasNoRecast) return;
            const seq = unit.deploySeq;
            battle.every(TICK, (b, sched) => {
              if (!unit.alive || !unit.deployed || unit.deploySeq !== seq) { sched.cancel(); return; }
              if (!unit.canAct) return;
              sched.cancel();
              /** @type {SkillRuntime} */ (unit.skill).end('recast');
              if (/** @type {SkillRuntime} */ (unit.skill).activate('kill', { free: true })) b.heal(unit, unit, unit.s.maxHp * num(t0.hp_ratio, 1), { self: true });
            }, { owner: unit, immediate: true }); // (never inside this kill: the scheduler's next pass at the earliest)
          }, { owner: unit });
        } },
        { install(battle, unit) { // 德克萨斯剑术: until her first kill after each deployment: ASPD +8, −25 % damage taken
          // `visible` for the client's effects (render/fxstatus.js KEY_FX): texas2_t_2 carries texas2_buff_01_start (ended by
          // ON_TARGET_KILLED), and 德克萨斯传统's texas2_t_1[recast_effect] / [recast_effect_02] texas2_buff_02_start / _02_start_02
          // last until the recast after her first kill ('texas2:recast')
          battle.on('deploy', (c) => {
            if (c.unit !== unit || unit.mem.texasKilled) return; // the deploy burst may already have scored the kill
            battle.addBuff(unit, { key: 'texas2:swordplay', mods: { aspd: num(t1.attack_speed, 8), dmgTakenMul: 1 - num(t1.damage_resistance, 0.25) }, visible: true });
            battle.addBuff(unit, { key: 'texas2:recast', visible: true });
          }, { owner: unit });
        } },
      ],
      install(battle, unit) {
        if (S1) {
          // 攻击使命中目标失去特殊能力N秒，期间目标每秒受到X点法术伤害 (landed normal attacks while the passive lasts)
          const sil = num(bb['attack@silence'], 5), dotDur = num(bb['attack@texas2_s_1[dot].duration'], sil);
          const dot = num(bb['attack@texas2_s_1[dot].dot_damage'], 260), dotIv = Math.max(0.1, num(bb['attack@texas2_s_1[dot].interval'], 1));
          // the silence and texas2_s_1[dot] are the S1 attachment's `_additiveActiveBuffs`: put on before the damage, so a
          // dodged or cancelled hit carries them too
          onDamagedOrVoid(battle, unit, (c) => {
            const e = c.target;
            if (c.source !== unit || !c.dmg?.isAttack || e.side !== 'enemy' || !e.alive || !unit.skill?.active) return;
            battle.applyStatus(e, 'silence', { duration: sil, source: unit });
            battle.addBuff(e, { key: `texas2:drizzleDot:${unit.id}`, visible: true, duration: dotDur + 1e-6, interval: dotIv, source: unit, refresh: 'extend', // a re-hit refreshes it, the per-second ticks keep their rhythm
              onTick: ({ unit: t }) => battle.dealDamage(unit, t, { amount: dot, type: 'arts', isSkill: true, noCalc: true, tags: ['skill', 'dot'] }) });   // (FixedValueDamage)
          });
        }
        if (S2) {
          // 攻击…造成法术伤害 while the passive lasts (the double hit is the kit trait's hitsFn)
          battle.on('hit', (c) => {
            if (c.source === unit && c.dmg.isAttack && c.dmg.type === 'phys' && unit.skill?.active) c.dmg.type = 'arts';
          }, { owner: unit, priority: 50, calc: true }); // the skill attack's own damage type
        }
        const a = num(tb.atk, 0); // module (elite): ATK +10 % with no ally on the 4 adjacent tiles
        if (!a) return;
        whileDeployed(battle, unit, AURA, () => toggleBuff(battle, unit, 'texas2:module', lonely(battle, unit), { atkPct: a }));
      },
    };
  },
});
