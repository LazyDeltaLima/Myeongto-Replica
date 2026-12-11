// server/sim/content/kits/ops/op-glady.js — 歌蕾蒂娅 (char_474_glady) kit, tier 4.
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import { bodyDist } from '../../../body.js';
import {
  AURA, num, tbb, moduleBb, grid, batFlat, enemyHasTag, targetsInRange, whileDeployed, pulse, alt, instantKind,
  pullToFront, withDefaults,
} from '../shared/tier4.js';
import { hasPower } from '../shared/powers.js';
import { canUseAttack } from '../shared/funnel.js';
import { hypot } from '../../../detmath.js';
import { pulseTurns } from '../../../projectiles.js';
import { TICK, PULL_STOP_RADIUS } from '../../../constants.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

const isAbyssal = (/** @type {Unit} */ u) => hasPower(u, 'abyssal');

export default withDefaults({
  // ===== 歌蕾蒂娅 (hookmaster) S3 缺水的碎漩狂舞 — bind a far target, tornado (r 1.5): slow, 85 % arts pulses + pull,
  //       final pull (the 捕网, r 1); no normal attacks meanwhile
  //       S1 缺水的大洋裂断 (charges: next attack pulls the target to her front, 150 %/180 %); S2 缺水的掌握怒海 (BAT +0.5 s,
  //       wider range, ≤ 2 targets — blocked first — at 135 %/150 % and pulled to her front); module HOK-Y (淡金坠饰):
  //       a pull towards herself of an enemy farther than 2.5 tiles is one force level stronger
  char_474_glady: (bb, chess, def) => {
    const t0 = tbb(def, 0), t1 = tbb(def, 1), mb = moduleBb(def);
    const tb = def.traitBb || {};
    // S3 radii (no blackboard key) — PRTS 备注: 「龙卷风半径1.5」 (slow, pulses) and 「技能结束时的拖拽为捕网，捕网半径为1，无伤害」
    // (the skill-end pull; until 0.2.2 it reused the tornado's 1.5 — GitHub #324, PR #329)
    const R = 1.5, NET_R = 1;
    // the tornado forms 3 fixed frames after the cast (docs/rules/sim.md 「글래디아 S3 시작 순서」, official client): the
    // automatic cast runs in the battle's coroutine pass; Chant (`_timeMode` 1, `_waitForAttackEvent` 0, `_preDelay` 0) waits
    // one frame before its spell casts ChantAttack1 / 2 directly, each waits one more before its spell sends its projectile,
    // and a projectile made in a frame first ticks in the next — there AttachToTarget (`_immediatelyReach`) reaches at once
    const TORNADO_DELAY = 3 * TICK;
    // The closing FinalAttack (docs/rules/sim.md 「글래디아 S3 끝 FinalAttack」, official client): its channel's times — the
    // 捕网 on Skill_3_Begin's OnAttack, the action, the scale of its clips — come from the prefab and the skeleton (data
    // `cast.close`, server/sim/skills.js closeTiming)
    const force = num(bb.force, num(bb['attack@force'], 0));
    // the steps between the tornado's hits: its timer starts over from the whole interval (projectiles.js pulseTurns: 1.5 s → 46)
    const gap = pulseTurns(1, Math.max(0.1, num(bb.interval, 1.5))).gap;
    const g = grid(def.skill?.rangeGrid);
    const dragDmg = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {Unit} */ e, /** @type {number} */ moved) => { // module: dragged enemies take arts damage ∝ distance
      if (!(moved > 0) || !(num(tb.value, 0) > 0) || !e.alive) return;
      battle.dealDamage(unit, e, { amount: num(tb.value) * moved / Math.max(1e-6, num(tb.dist, 1)), type: 'arts', isSkill: true, tags: ['drag'], k: [] });
    };
    // module HOK-Y: "向自身拖拽较远的敌人时力度提升一个等级"
    const farR = num(mb['skill@range_radius'], num(mb['attack@range_radius'], 0)), farF = num(mb['skill@delta_force'], num(mb['attack@delta_force'], 0));
    const selfForce = (/** @type {Unit} */ unit, /** @type {Unit} */ e, /** @type {number} */ f) => (farR > 0 && farF > 0 && hypot(e.x - unit.x, e.y - unit.y) > farR + 1e-9 ? f + farF : f);
    // her pulls toward herself ride projectiles (HarpoonProjectile projectile_chr_glady_s1 / _s2, the S3 捕网
    // NetCatcherProjectile projectile_chr_glady_s3_3 — netPull below): one stopping on a living target makes her search at once
    const pullSelf = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {Unit} */ e, /** @type {number} */ f) => {
      if (!e || !e.alive) return;
      dragDmg(battle, unit, e, pullToFront(battle, unit, e, selfForce(unit, e, f)));
      if (e.alive) battle.searchBlockeeImmediate(unit);
    };
    // the closing 捕网 (NetCatcherProjectile projectile_chr_glady_s3_3, one per enemy within NET_R of the net's place — its
    // selector has no `_limitTargetNum`, so `_maxNum` 3 does not cap it: AdvancedSelector.SetData takes 128; docs/rules/sim.md
    // 「글래디아 S3 시작 순서」): its second pull aims `_secondPullSourceOffset` 0.5 + a random 0–`_maxRandomOffset` 0.3 tiles in
    // front of her (OnInit, a battle-random draw per projectile) and stops 0.05 short of that point or inside her block range
    // (`_DoPull`: CheckDistance 0.05, CheckTargetWithinBlockRange) — not at the fixed 0.5 of her harpoons
    const NET_OFFSET = 0.5, NET_RANDOM = 0.3, NET_ARRIVE = 0.05;
    const netPull = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {Unit} */ e) => {
      if (!e || !e.alive) return;
      const f = Array.isArray(unit.fwd) ? unit.fwd : [0, 1];
      const off = NET_OFFSET + battle.rng.range(0, NET_RANDOM);
      const tx = unit.x + f[1] * off, ty = unit.y + f[0] * off;
      const dx = e.x - tx, dy = e.y - ty, d = hypot(dx, dy);
      const to = d > NET_ARRIVE ? { x: tx + dx / d * NET_ARRIVE, y: ty + dy / d * NET_ARRIVE } : { x: e.x, y: e.y };
      dragDmg(battle, unit, e, battle.pull(e, selfForce(unit, e, force), { to, center: unit, stop: PULL_STOP_RADIUS }));
      if (e.alive) battle.searchBlockeeImmediate(unit);
    };
    // one hit of the S3 tornado (projectile_chr_glady_s3_2 VortexMultiHitBehaviour, every `interval`): 85 % ATK arts to each enemy
    // in it and "小力地拖拽至中心" — a pull to the marked point (PRTS 推与拉: its 6 tornado pulls stop 0.05 from it); its
    // `_castEffect` with each hit
    const strike = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {{ x: number, y: number }} */ T) => {
      for (const e of battle.foesInRadius(T.x, T.y, R)) {
        if (!e.alive || e.s.flags.untargetable) continue;
        battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale, 0.85), type: 'arts', isSkill: true, tags: ['skill', 'tornado'], k: 'glady:s3hit' });
        if (e.alive) dragDmg(battle, unit, e, battle.pull(e, force, { to: T, stop: 0.05 }));
      }
      battle.fx('tornadoPulse', { x: T.x, y: T.y, id: unit.id, r: R });
    };
    return {
      skills: {
        ...alt(def, {
          skchr_glady_1: () => ({
            kind: instantKind(def),
            attack: { atkScale: num(bb.atk_scale, 1.5), onHit({ battle, unit, target }) { pullSelf(battle, unit, target, num(bb.force, 1)); } },
          }),
          skchr_glady_2: () => ({
            kind: 'duration',
            mods: { batPct: batFlat(def, bb.base_attack_time) },
            // (target sorting already puts the enemies she blocks first)
            targeting: { ...(g ? { rangeGrid: g } : {}), maxTargets: Math.max(1, Math.floor(num(bb['attack@max_target'], 2))) },
            attack: { atkScale: num(bb['attack@atk_scale'], 1.35), onEachHit({ battle, unit, target }) { pullSelf(battle, unit, target, num(bb['attack@force'], 1)); } },
            onStart({ battle, unit }) { battle.fx('wake', { x: unit.x, y: unit.y, id: unit.id }); },
          }),
        }),
        skchr_glady_3: {
          kind: 'duration',
          // no normal attack while it runs: she holds the S3 mode's Skill_3_Chant (charpack skchr_glady_3 `_switchToState` 1,
          // the unit's Skill state; maintainer decision 2026-10-14)
          attack: { noAttack: true },
          // The closing FinalAttack keeps her in the Skill state for its action (`closeTiming`: 2.667 s at her own attack time
          // 1.8 s, shorter when her attack speed is up); `scale` makes the view play its begin / end clips as fast
          // — none when she cannot use her attack as it is cast (`_checkCanUseAbilityFlag`: canUseAtkOrCbt false — stunned, frozen,
          // asleep, 缴械 … — finishes it at once, no 捕网)
          endHolds: (/** @type {{ unit: Unit, skill: { closeTiming(): { action: number, scale: number } | null } }} */ { unit, skill }) => (
            canUseAttack(unit) ? skill.closeTiming() : { action: 0 }),
          // 2026-10-29, official client (docs/rules/sim.md 「글래디아 S3 시작 순서」): the skill ability is a sequence group —
          // FinalAttack, then Chant (the tornado: ChantAttack1 / 2), the S3 mode, FinalAttack again (the 捕网 at the end). FinalAttack
          // is a RangedAttackWithDoubleConfirm: its first call only keeps the target's place and finishes (no cast, no clip), the
          // second casts there — so the opening waits on Chant alone: the tornado forms 3 frames after the cast (TORNADO_DELAY),
          // its first pulse — damage and pull — at once (VortexMultiHitBehaviour: the hit timer does not wait its first period)
          onStart({ battle, unit, skill }) {
            const foes = targetsInRange(battle, unit).sort((a, b) => bodyDist(b, unit.x, unit.y) - bodyDist(a, unit.x, unit.y) || a.id - b.id);
            const t = foes[0];
            unit.mem.tornado = null;
            if (!t) return;
            // `net`: where the closing 捕网 lands — the first FinalAttack keeps the target's place as the skill is cast
            // (RangedAttackWithDoubleConfirm `m_cachedPosition`; the second casts there: `_useCachedPositionForced`)
            const seq = unit.deploySeq, at = { x: t.x, y: t.y };
            // the Chant's ON (p_skill_seasummon) sounds at its spell, one frame after the cast — two before the tornado forms
            // (docs/rules/audio.md 「스킬 시전 능력 소리」)
            battle.after(TICK, () => {
              if (unit.deploySeq === seq && unit.alive && skill.active && unit.skill === skill) battle.fx('kitHit', { x: unit.x, y: unit.y, id: unit.id, k: 'glady:s3' });
            }, { owner: unit });
            battle.after(TORNADO_DELAY, () => {
              if (unit.deploySeq !== seq || !unit.alive || !skill.active || unit.skill !== skill) return;
              const T = { ...(t.alive ? { x: t.x, y: t.y } : at), next: battle.tickCount + gap, net: at };
              unit.mem.tornado = T;
              const left = Math.max(0, skill.timeLeft);
              if (t.alive) battle.applyStatus(t, 'bind', { duration: left, source: unit });
              // `tgt`: the target of the client's opening ability (skchr_glady_3/Chant), which carries glady_s3[effect] (render only)
              battle.fx('tornado', { x: T.x, y: T.y, id: unit.id, tgt: t.alive ? t.id : null, r: R, duration: left });
              strike(battle, unit, T);
            }, { owner: unit });
          },
          onTick({ battle, unit }) {
            const T = unit.mem.tornado;
            if (!T) return;
            for (const e of battle.foesInRadius(T.x, T.y, R)) pulse(battle, e, `glady:slow:${unit.id}`, { moveMul: Math.max(0, 1 + num(bb.move_speed, -0.5)) });
            if (battle.tickCount < T.next) return;
            T.next += gap;
            strike(battle, unit, T);
          },
          onEnd({ battle, unit, skill, reason }) {
            const T = unit.mem.tornado;
            unit.mem.tornado = null;
            if (!T || reason === 'death' || !unit.alive) return;
            // `_checkCanUseAbilityFlag`: she cannot use her attack as the closing FinalAttack is cast → it ends with no 捕网
            if (!canUseAttack(unit)) return;
            const N = T.net;
            const net = () => {
              const foes = battle.foesInRadius(N.x, N.y, NET_R);
              for (const e of foes) netPull(battle, unit, e);   // the 捕网
              battle.fx('pull', { x: N.x, y: N.y, id: unit.id, kn: 'glady:s3net', kc: foes.length });   // `kn`: its projectile's HIT on each
            };
            if (reason !== 'duration') { net(); return; }
            // the closing FinalAttack throws it on Skill_3_Begin's OnAttack (`closeTiming`); a stun meanwhile ends the Skill state and loses it
            const seq = unit.deploySeq;
            battle.after(skill.closeTiming()?.strike ?? 0, () => {
              if (unit.alive && unit.deploySeq === seq && unit.canAct && /** @type {number} */ (unit.skillStateUntil) > battle.time + 1e-9) net();
            }, { owner: unit });
          },
        },
      },
      talents: [
        { install(battle, unit) { // 阿戈尔的波涛: 深海猎人 regen 2.5 %/s, −25 % phys/arts damage from 海怪
          whileDeployed(battle, unit, AURA, () => {
            for (const a of battle.allies(unit.ownerId)) if (isAbyssal(a)) pulse(battle, a, 'glady:tide', { hpRegenRatio: num(t0.hp_recovery_per_sec_by_max_hp_ratio, 0.025) });
          });
          battle.on('hit', (c) => {
            if (!c.target.findBuff?.('glady:tide') || !enemyHasTag(c.source, 'seamonster') || (c.dmg.type !== 'phys' && c.dmg.type !== 'arts')) return;
            c.dmg.mul *= 1 - num(t0.damage_resistance, 0.25);
          }, { owner: unit });
        } },
        { install(battle, unit) { // 弱肉强食: ×1.3 against enemies of weight ≤ 3
          battle.on('hit', (c) => {
            if (c.source === unit && c.dmg.isAttack && c.target.side === 'enemy' && c.target.s.massLevel <= num(t1.value, 3)) c.dmg.mul *= num(t1.atk_scale, 1.3);
          }, { owner: unit });
        } },
      ],
    };
  },
});
