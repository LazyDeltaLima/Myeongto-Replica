// server/sim/content/kits/ops/op-glady.js — 歌蕾蒂娅 (char_474_glady) kit, tier 4.
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import { bodyDist } from '../../../body.js';
import {
  num, tbb, moduleBb, grid, batFlat, enemyHasTag, targetsInRange, alt, instantKind,
  withDefaults,
} from '../shared/tier4.js';
import { dragDamage } from '../shared/tier1.js';
import { globalAura } from '../shared/tier3.js';
import { leadsGroup } from '../../../buffs.js';
import { hasPower } from '../shared/powers.js';
import { canUseAttack } from '../shared/funnel.js';
import { hypot } from '../../../detmath.js';
import { attachShot, lifeTurns, pulseTurns, stopSteps } from '../../../projectiles.js';
import { PULL_STOP_RADIUS, TICK } from '../../../constants.js';
import { linkShot } from '../../../linkcast.js';
import { netFollow } from '../../../../../shared/shotFlight.js';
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
    const force = num(bb.force, num(bb['attack@force'], 0));
    // the steps between the tornado's hits: its timer starts over from the whole interval (projectiles.js pulseTurns: 1.5 s → 46)
    const life = num(bb.hit_duration, 9);
    const gap = pulseTurns(1, Math.max(0.1, num(bb.interval, 1.5))).gap;
    const g = grid(def.skill?.rangeGrid);
    // module HOK-Y: "向自身拖拽较远的敌人时力度提升一个等级"
    const farR = num(mb['skill@range_radius'], num(mb['attack@range_radius'], 0)), farF = num(mb['skill@delta_force'], num(mb['attack@delta_force'], 0));
    const selfForce = (/** @type {Unit} */ unit, /** @type {Unit} */ e, /** @type {number} */ f) => (farR > 0 && farF > 0 && hypot(e.x - unit.x, e.y - unit.y) > farR + 1e-9 ? f + farF : f);
    // her pulls toward herself ride projectiles (HarpoonProjectile projectile_chr_glady_s1 / _s2, the S3 捕网
    // NetCatcherProjectile projectile_chr_glady_s3_3 — netPull below): one stopping on a living target makes her search at once
    const pullSelf = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {Unit} */ e, /** @type {number} */ f) => {
      if (e?.alive) linkShot(unit, battle.pullToFront(e, unit, selfForce(unit, e, f), dragDamage(battle, unit, e, tb)));   // (her cast lasts until it lets go)
    };
    // the closing 捕网 (NetCatcherProjectile projectile_chr_glady_s3_3, one per enemy within NET_R of the net's place — its
    // selector has no `_limitTargetNum`, so `_maxNum` 3 does not cap it: AdvancedSelector.SetData takes 128; docs/rules/sim.md
    // 「글래디아 S3 시작 순서」): attached to the enemy (it reaches it the step after), it pulls it to the net's place for
    // `_firstPartTime` 0.3 s, then to her front for `_secondPartTime` 1 s (Battle.netToFront)
    // `onStop()`: once as that net stops, however it ends (the one the render draws: netFollow)
    const netPull = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {Unit} */ e, /** @type {{ x: number, y: number }} */ at, /** @type {Unit[]} */ foes, /** @type {(() => void) | undefined} */ onStop) => {
      const f = selfForce(unit, e, force);
      linkShot(unit, attachShot(battle, unit, e, null, () => {
        // (an enemy fallen meanwhile too: AttachToTarget reaches it all the same, and its net stays on while another lives —
        // netToFront)
        if (unit.alive) linkShot(unit, battle.netToFront(e, unit, f, { at, firstTime: 0.3, time: 1, foes, onStop, ...dragDamage(battle, unit, e, tb) }));
        else onStop?.();
        // (cut in the step it is thrown, before it reaches — a stun: linkcast.js stopLinked — it stops there: OnProjectileStop)
      }, { onWipe: onStop }));
    };
    // 2026-12-14, official client: of the nets, only the one on the effect's follow target (shared/shotFlight.js netFollow, as
    // it is thrown) draws its line and effects (SnsantSkill2ProjectileEffectBehaviour), and they end as it stops: fx 'netStop'
    // then (render/fxgame.js harpoonStop)
    const slowKey = (/** @type {Unit} */ unit) => `glady:slow:${unit.id}`, bindKey = (/** @type {Unit} */ unit) => `glady:bind:${unit.id}`;
    // the two projectiles' buffs end with them (`_detachAllBuffsWhenStopped`; docs/rules/sim.md 「글래디아 S3 시작 순서」):
    // the tornado's slow as it stops, and both as she leaves the field (`DoLink` stops them once their source is gone)
    const detach = (/** @type {Battle} */ battle, /** @type {string} */ key) => { for (const e of battle.enemies) battle.removeBuff(e, key); };
    // one hit of the S3 tornado (projectile_chr_glady_s3_2 VortexMultiHitBehaviour, every `interval`): the slow, for `interval` s
    // wherever the enemy goes (glady_s_3[slow] comes with a hit alone — an enemy that walks in between two has none yet — and no
    // SelectorHitBehaviour tells its projectile that a target left, so `_detachBuffsWhenTargetLeave` does nothing), 85 % ATK
    // arts to each enemy in it and "小力地拖拽至中心" — a pull to the marked point; its `_castEffect` with each hit
    const strike = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {{ x: number, y: number }} */ T) => {
      for (const e of battle.foesInRadius(T.x, T.y, R)) {
        if (!e.alive || e.s.flags.untargetable) continue;
        // (`gap` turns, as the hits: both time `interval` on the client's tick)
        battle.addBuff(e, { key: slowKey(unit), mods: { moveMul: Math.max(0, 1 + num(bb.move_speed, -0.5)) }, duration: gap * TICK, source: unit });
        battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale, 0.85), type: 'arts', isSkill: true, tags: ['skill', 'tornado'], k: 'glady:s3hit' });
        // (`_DoPull`: its first push in the step of the hit, 15 of them in `_pullDuration` 0.5 s)
        if (e.alive) battle.pull(e, force, { to: T, source: unit, turns: 15, first: 0, ...dragDamage(battle, unit, e, tb) });
      }
      battle.fx('tornadoPulse', { x: T.x, y: T.y, id: unit.id, r: R });
    };
    // a tick of the tornado while its projectile's link lasts (`hit_duration` 9 s: LinkProjectile.OnInit), past the skill's end too
    const spin = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {{ x: number, y: number, next: number, end: number }} */ T) => {
      if (battle.tickCount >= T.end) { detach(battle, slowKey(unit)); return; }
      if (battle.tickCount < T.next) return;
      T.next += gap;
      strike(battle, unit, T);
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
          // The cast is in the Skill state: it cuts her swing. The group casts the S3 mode's ability (`_waitForCasting` 1: as long as
          // its buff, `duration`) as Skill_3_Startup ends, so the closing FinalAttack comes that clip after `duration` — the bind has
          // run out by then, the tornado blows on (spin) —, and the group interrupts no child (a stun loses nothing of it)
          castHolds: true,
          durationAfterCast: true,
          castCarriesOn: true,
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
              const T = { ...(t.alive ? { x: t.x, y: t.y } : at), next: battle.tickCount + gap, end: battle.tickCount + stopSteps(life), net: at };
              unit.mem.tornado = T;
              if (t.alive) battle.applyStatus(t, 'bind', { duration: skill.duration, source: unit, buff: { key: bindKey(unit) } });
              // `tgt`: the target of the client's opening ability (skchr_glady_3/Chant), which carries glady_s3[effect] (render only)
              battle.fx('tornado', { x: T.x, y: T.y, id: unit.id, tgt: t.alive ? t.id : null, r: R, duration: life });
              strike(battle, unit, T);
            }, { owner: unit });
          },
          onTick({ battle, unit }) {
            if (unit.mem.tornado) spin(battle, unit, unit.mem.tornado);
          },
          onEnd({ battle, unit, skill, reason }) {
            const T = unit.mem.tornado, N = T?.net, seq = unit.deploySeq;
            unit.mem.tornado = null;
            const rest = () => { if (unit.alive && unit.deploySeq === seq && battle.tickCount <= T.end) { spin(battle, unit, T); battle.after(TICK, rest, { owner: unit }); } };
            if (T) rest();
            // `_checkCanUseAbilityFlag`: the closing FinalAttack finishes at once, with no 捕网, when she cannot use her attack as it
            // is cast (canUseAtkOrCbt false — stunned, frozen, asleep, 缴械 …)
            if (reason === 'death' || !unit.alive || !canUseAttack(unit)) return;
            const net = () => {
              if (!N) return;
              const foes = battle.foesInRadius(N.x, N.y, NET_R), mark = netFollow(unit.x, unit.y, foes, PULL_STOP_RADIUS);
              const stop = () => battle.fx('netStop', { x: N.x, y: N.y, id: unit.id });
              for (const e of foes) netPull(battle, unit, e, N, foes, e === mark ? stop : undefined);   // the 捕网
              // none there: one is put at the place all the same (`_emitToInputPosWhenTargetIsInvalid`), holds nobody and lives its
              // `_lifeTime` out, and the step its empty second part takes (NetCatcherProjectile.ExtraCheckToFinish)
              const life = skill.cast?.close?.life ?? 0;
              if (!foes.length && life > 0) linkShot(unit, attachShot(battle, unit, N, null, () => {}, { turns: lifeTurns(life) + 1 }));
              // `kn`: its projectile's HIT on each; `foes` (render): the enemies caught, in the cast's order, `br` the block range its
              // follow target is picked by (netFollow). None caught: nothing drawn, nothing heard
              if (mark) battle.fx('pull', { x: N.x, y: N.y, id: unit.id, kn: 'glady:s3net', kc: foes.length, foes: foes.map((e) => e.id), br: PULL_STOP_RADIUS });
            };
            // it throws the 捕网 on Skill_3_Begin's OnAttack and keeps her in the Skill state until they let go (linkcast.js)
            if (reason === 'duration') skill.closeCast(net);
            else net();
          },
        },
      },
      install(battle, unit) {
        battle.on('death', (c) => {
          if (c.unit === unit) for (const key of [slowKey(unit), bindKey(unit)]) detach(battle, key);
        }, { owner: unit });
      },
      talents: [
        { install(battle, unit) { // 阿戈尔的波涛: 深海猎人 regen 2.5 %/s, −25 % phys/arts damage from 海怪
          // glady_t_1, a whole-field aura (its validator: `ignoreAllyTargetFree`, `targetCategory` 3): both effects are the one buff's,
          // so several 歌蕾蒂娅 count once
          const regen = num(t0.hp_recovery_per_sec_by_max_hp_ratio, 0.025);
          globalAura(battle, unit, { key: 'glady:tide', mods: { hpRegenRatio: regen }, value: regen, takes: isAbyssal, opts: { ignoreAllyTargetFree: true, trapCategory: true } });
          battle.on('hit', (c) => {
            const tide = c.target.findBuff?.(`glady:tide:${unit.id}`);
            if (!tide || !leadsGroup(c.target.buffs, tide) || !enemyHasTag(c.source, 'seamonster') || (c.dmg.type !== 'phys' && c.dmg.type !== 'arts')) return;
            c.dmg.mul *= 1 - num(t0.damage_resistance, 0.25);
          }, { owner: unit });
        } },
        { install(battle, unit) { // 弱肉强食: ×1.3 against enemies of weight ≤ 3
          // glady_t_2 ON_CALCULATE_DAMAGE (AtkScaleUp, no filter of the damage): every damage calculated from her, S3's tornado too —
          // not the module's drag damage (`noCalc`: ../shared/tier1.js dragDamage)
          battle.on('hit', (c) => {
            if (c.source !== unit || c.dmg.noCalc || c.target.side !== 'enemy') return;
            if (c.target.s.massLevel <= num(t1.value, 3)) c.dmg.amount *= num(t1.atk_scale, 1.3);
          }, { owner: unit, calc: true });
        } },
      ],
    };
  },
});
