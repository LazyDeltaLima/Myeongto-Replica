// server/sim/content/kits/ops/op-rockr.js — 洛洛 (char_4040_rockr) kit, tier 2.
// Conventions of the tier-2 kits: ../shared/tier2.js; kit contract and rules: ../README.md.

import { canTargetEnemy } from '../../../targeting.js';
import { TICK } from '../../../constants.js';
import { num, talentBb, up } from '../shared/tier1.js';
import { funnelFirstTarget, releasesOnOwn, restoreTime, restoreLeft } from '../shared/funnel.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { Profile } from '../../../professions.js' */
/** @import { SkillRuntime } from '../../../skills.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */

export const DRONE_TAG = 'rockr:drone';

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 2_10 洛洛 自负此轭: ASPD +attack_speed. While the skill runs the unreleased drone's additional damage is off and the
  // released drone's own hits are skill damage. Official client (S2 mode MultiFunnelRemoteAttack `_funnelActions` →
  // projectile_chr_rockr_funnel_s2, MultiFunnelHitBehaviour): the drone is released as one of her attacks goes out
  // (DoCastOnTargets), on that attack's target, when it is not out (MultiFunnelTrait.IsFunnelActive); it stays on that
  // enemy, inside her range or not, until the enemy dies or turns invalid (`_targetOptions`), she dies or the skill ends,
  // and the next release waits for her next attack — or, while she cannot attack (stun and the like, 缴械) and her attack
  // cooldown is ready, it goes out at once on its own selector unless it is still restoring the hit timer's time left
  // after its stop (MultiFunnelRemoteAttack.OnTick, MultiFunnelTrait.DelayToRestore; shared/funnel.js). It hits on its own timer: at once as it is placed (`_waitFirstPeriod`
  // 0), then every attack interval of hers less one frame (Init: `Entity.attackTime` − deltaPlayTime), re-timed keeping
  // its progress when that interval changes (OnAttackTimeChanged → ResetButKeepProgress), each hit with the trait's ramp
  // (MultiFunnelTrait.SetFunnelAtkScale: a new target starts over). Its `_maxHitNum` 1 is unused (`_hitNumType` 2, no limit).
  // 过载 (term ba.overdrive "技能进行到一半时触发额外效果"): the second half of the duration — ATK +atk and the funnel cap
  // ×scale; when the skill ends she is stunned as long as the overload lasted. 立于磐石: ATK +atk per `interval` s on the
  // field, up to max_stack_cnt stacks.
  // S1 战术咏唱·γ型 (alt): ASPD +attack_speed; the target lock belongs to 自负此轭 only.
  char_4040_rockr: (bb, chess) => {
    const t = talentBb(chess, 0);
    /**
     * The drone goes out on `e`: placed on it, its first hit in the next step, then every attack interval of hers less
     * one frame. @param {Unit} unit @param {{ lock: Unit | null, cd: number, period: number, rest: number }} d @param {Unit} e
     */
    const place = (unit, d, e) => {
      d.lock = e;
      d.cd = 0;
      d.period = unit.s.interval - TICK;
      d.rest = 0;
      unit.mem.rockLock = e;
    };
    const endOverload = (/** @type {Battle} */ battle, /** @type {Unit} */ unit) => {
      if (unit.mem.rockFunnel) { /** @type {Profile} */ (unit.profile).funnel = unit.mem.rockFunnel; unit.mem.rockFunnel = null; }
      battle.removeBuff(unit, 'rockr:overload');
    };
    const s2Sound = (/** @type {Unit} */ unit, /** @type {string} */ at) => (unit.mem.rockDrone && unit.skill?.active ? `rockr:${at}${unit.mem.rockOver ? 'o' : ''}` : null);
    return {
      // her attached drone's projectile HIT, in S1 too (no mode of its own); off in S2 (its onStart takes `funnelMul` away)
      // S2's own attack: rockr_s_2[attack_start_audio] at her strike (the S2 Attack's BuffToOwnerDuringAbility, `_startEvent`
      // ON_SPELL_ON) and its `_activeBuffs` on the target it hits, the _overload signals while she holds rockr_s_2[overload]
      trait: { funnelK: 'rockr:funnelN', strikeK: (_b, u) => s2Sound(u, 'atk'), hitK: (_b, u) => s2Sound(u, 'hit') },
      skills: {
        skchr_rockr_2: {
          kind: 'duration', mods: { aspd: num(bb.attack_speed) },
          onStart({ battle, unit, skill }) {
            unit.mem.rockOverAt = battle.time + skill.duration / 2;
            unit.mem.rockOver = false;
            // The released drone inherits the trait's ramp; the body still attacks only inside its own range.
            // `funnelMul` separates the addition; older profiles fold it into `dmgMul`. Keep launched shots unchanged.
            const key = typeof /** @type {Profile} */ (unit.profile).funnelMul === 'function' ? 'funnelMul' : 'dmgMul';
            const mul = /** @type {Profile} */ (unit.profile)[key];
            unit.profile = { ...unit.profile, [key]: null };
            unit.mem.rockDrone = { lock: null, cd: 0, period: 0, rest: 0, key, mul,
              target: unit.trait.funnelTarget, scale: unit.trait.funnelScale };
            unit.mem.rockLock = null;
          },
          onAttack({ unit, targets }) {
            const d = unit.mem.rockDrone, t = targets?.[0];
            if (!d || d.lock || !t?.alive || !canTargetEnemy(unit, t, unit.profile)) return;
            place(unit, d, t); // a restoring drone too (IsFunnelActive `ignoreRestoring`)
          },
          onTick({ battle, unit, dt }) {
            if (!unit.mem.rockOver && battle.time + 1e-9 >= unit.mem.rockOverAt) {
              unit.mem.rockOver = true;
              const f = /** @type {Profile} */ (unit.profile).funnel;
              if (f) { unit.mem.rockFunnel = f; /** @type {Profile} */ (unit.profile).funnel = { ...f, max: f.max * num(bb.scale, 1) }; }
              battle.addBuff(unit, { key: 'rockr:overload', mods: { atkPct: num(bb.atk) }, visible: true, tags: ['skill'] });
              battle.fx('overload', { x: unit.x, y: unit.y, id: unit.id, k: 'rockr:ovs' }); // rockr_overload_start
            }
            const d = unit.mem.rockDrone;
            if (!d || !unit.alive || !/** @type {SkillRuntime} */ (unit.skill).active) return;
            // her statuses (stun and the like) do not pause the released drone: its projectile ticks on its own
            d.rest = restoreLeft(d.rest, dt);
            if (d.lock && !canTargetEnemy(unit, d.lock, unit.profile)) { d.lock = null; d.rest = restoreTime(d.cd - TICK); }
            unit.mem.rockLock = d.lock;
            if (d.lock) {
              const p = unit.s.interval - TICK;
              if (p !== d.period) { d.cd = d.period > 0 ? d.cd * (p / d.period) : 0; d.period = p; }
              d.cd = Math.max(0, d.cd - dt);
              if (d.cd <= 1e-9) {
                d.cd = p;
                // Official S2 releases one drone (1 + attack@cnt = 1 at both ranks). The ramp lives on the drone, so a
                // pre-skill projectile that lands later cannot change it.
                const f = /** @type {Profile} */ (unit.profile).funnel;
                d.scale = d.target === d.lock.id ? Math.min(f.max, (d.scale ?? f.init) + f.delta) : f.init;
                d.target = d.lock.id;
                // its hit's sound (`k`, docs/rules/audio.md 「키트가 사건에 싣는 소리 키」; 2026-10-22): rockr_s_2[funnel_hit_audio] on
                // the target — the _overload signal while she holds rockr_s_2[overload]
                battle.fx('drone', { x: d.lock.x, y: d.lock.y, id: unit.id, k: unit.mem.rockOver ? 'rockr:funnelo' : 'rockr:funnel' });
                battle.dealDamage(unit, d.lock, { amount: unit.s.atk * unit.s.atkScaleMul * d.scale,
                  type: 'arts', isSkill: true, isAttack: false, tags: ['skill', 'drone', DRONE_TAG] });
              }
            }
            // its own release, after the hit (a drone placed now first hits in the next step, as one her attack places)
            if (unit.mem.rockDrone === d && unit.alive && !d.lock && !(d.rest > 0) && releasesOnOwn(unit)) {
              const t = funnelFirstTarget(battle, unit);
              if (t) place(unit, d, t);
            }
          },
          endK: ({ unit }) => (unit.mem.rockOver ? 'rockr:ovf' : null),   // rockr_s_2[overload] ON_BUFF_FINISH → rockr_overload_finish
          onEnd({ battle, unit, reason }) {
            const over = unit.mem.rockOver ? battle.time - unit.mem.rockOverAt : 0;
            const d = unit.mem.rockDrone;
            unit.mem.rockDrone = null;
            endOverload(battle, unit);
            if (d) {
              unit.trait.funnelTarget = d.target;
              unit.trait.funnelScale = d.scale;
              unit.profile = { ...unit.profile, [d.key]: d.mul };
            }
            unit.mem.rockOver = false;
            unit.mem.rockLock = null;
            if (over > 0 && reason !== 'death' && unit.alive) battle.applyStatus(unit, 'stun', { duration: over, source: unit });
          },
        },
        'skcom_magic_rage[3]': { kind: 'duration', mods: { aspd: num(bb.attack_speed) } },
      },
      talents: [{ install(battle, unit) {
        const iv = num(t.interval), max = Math.floor(num(t.max_stack_cnt)), v = num(t.atk);
        if (!(iv > 0) || !(max > 0) || !v) return;
        battle.on('tick', () => {
          if (!up(unit)) return;
          const n = Math.min(max, Math.floor((battle.time - unit.deployedAt + 1e-9) / iv));
          const cur = /** @type {BuffRec | null} */ (unit.findBuff('rockr:rock'));
          if ((cur ? cur.stacks : 0) === n) return;
          if (n > 0) {
            battle.addBuff(unit, { key: 'rockr:rock', mods: { atkPct: v }, stacks: n, maxStacks: max, tags: ['talent'], visible: true });
            // rockr_t_1[effect_1] at max_stack_cnt (render/fxstatus.js STACK_FX)
            battle.fx('stacks', { x: unit.x, y: unit.y, id: unit.id, buff: 'rockr:rock', n, max });
          } else battle.removeBuff(unit, 'rockr:rock');
        }, { owner: unit });
      } }],
    };
  },
};
