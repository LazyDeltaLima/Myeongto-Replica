// server/sim/content/kits/ops/op-kjera.js — 耶拉 (char_4013_kjera) kit, tier 3.
// Conventions of the tier-3 kits: ../shared/tier3.js; kit contract and rules: ../README.md.

import { COLS, TICK } from '../../../constants.js';
import { canTargetEnemy } from '../../../targeting.js';
import { num, defOf, talentBb, altSkills, statSkill, funnelMap, installFunnelPrune } from '../shared/tier3.js';
import { funnelFirstTarget, releasesOnOwn, restoreTime, restoreLeft } from '../shared/funnel.js';
/** @import { KitFns, KitSkill, Bb } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { FunnelRamp } from '../shared/tier3.js' */
/** @import { Profile } from '../../../professions.js' */

export const DRONE_TAG = 'kjera:drone';

/**
 * A drone of 心随意动 (`unit.mem.kjeraRel.drones`): its lock, its hit timer (`cd` left of `period`), its restoring time
 * left after a stop (`rest`); a funnel profile's ramp.
 * @typedef {{ lock: Unit | null, cd: number, period: number, rest: number }} KjeraDrone
 * @typedef {{ init: number, delta: number, max: number }} FunnelStep
 */

// One step of the per-target ramp. Two drones that hit the same enemy in the same tick share the step (funnelMap).
/** @param {Map<number, FunnelRamp>} ramp @param {number} id @param {number} time @param {FunnelStep} f */
function stepMap(ramp, id, time, f) {
  const prev = ramp.get(id);
  if (prev && prev.t === time) return prev.s;
  const s = prev == null ? f.init : Math.min(f.max, prev.s + f.delta);
  ramp.set(id, { s, t: time });
  return s;
}

/**
 * 心随意动 (skchr_kjera_2): `1 + attack@cnt` drones, ATK +, and a cold roll on her own attack and on each drone hit. The body
 * keeps its ordinary attack inside her range; the unreleased addition is off while the drones are out.
 * Official client (S2 mode MultiFunnelRemoteAttack `_funnelActions` Funnel_0 / Funnel_1 → projectile_chr_kjera_funnel_s2_1
 * / _2, MultiFunnelHitBehaviour): as one of her attacks goes out (DoCastOnTargets) every drone not out is released on
 * that attack's target — both on the same enemy at the start; each stays on its enemy, inside her range or not, until the
 * enemy dies or turns invalid (`_targetOptions`), she dies or the skill ends, then waits for her next attack — or, while
 * she cannot attack (stun and the like, 缴械) and her attack cooldown is ready, goes out at once on its own selector unless
 * it is still restoring the hit timer's time left after its stop (MultiFunnelRemoteAttack.OnTick,
 * MultiFunnelTrait.DelayToRestore; shared/funnel.js). Each hits on
 * its own timer: at once as it is placed (`_waitFirstPeriod` 0), then every attack interval of hers less one frame
 * (Init: `Entity.attackTime` − deltaPlayTime), re-timed keeping its progress when that interval changes
 * (OnAttackTimeChanged → ResetButKeepProgress).
 * The drones continue the per-target ramp (the trait's funnelMap) and that map is restored when the skill ends (one kit
 * for every chess of 耶拉: the hidden chess's own kit, which restarted each drone at the initial scale, is gone —
 * maintainer decision 2026-12-02, one kit per operator).
 * Her statuses do not pause the released drones (their projectiles tick on their own).
 * [ASSUMED·미조사: the released drones share the per-target ramp (init / +delta / cap); the client keeps one ramp per drone
 * (MultiFunnelTrait.SetFunnelAtkScale), not followed until its link with the normal attack's ramp (MultiFunnelNormalAttack) is read]
 * @param {Bb} bb
 * @returns {{ skill: KitSkill, install: (battle: Battle, unit: Unit) => void }}
 */
function kjeraRelease(bb) {
  /** @param {Unit} unit @param {KjeraDrone} d @param {Unit} t */
  const place = (unit, d, t) => { d.lock = t; d.cd = 0; d.period = unit.s.interval - TICK; d.rest = 0; };
  const n = 1 + Math.max(0, Math.floor(num(bb['attack@cnt'], 0)));
  const prob = num(bb['attack@prob'], 0), cold = num(bb['attack@cold'], 0);
  return {
    skill: {
      kind: 'duration',
      mods: { atkPct: num(bb.atk) },
      onStart({ unit }) {
        const key = typeof /** @type {Profile} */ (unit.profile).funnelMul === 'function' ? 'funnelMul' : 'dmgMul';
        const mul = /** @type {Profile} */ (unit.profile)[key];
        unit.profile = { ...unit.profile, [key]: null };
        const ramp = new Map();
        if (unit.trait.funnelMap) {
          for (const [id, v] of unit.trait.funnelMap) ramp.set(id, { s: v.s, t: v.t });
        }
        unit.mem.kjeraRel = {
          key, mul, ramp,
          target: unit.trait.funnelTarget ?? null,
          scale: unit.trait.funnelScale,
          drones: Array.from({ length: n }, () => ({ lock: null, cd: 0, period: 0, rest: 0 })),
        };
      },
      onAttack({ unit, targets }) {
        const rel = unit.mem.kjeraRel, t = targets?.[0];
        if (!rel || !t?.alive || !canTargetEnemy(unit, t, unit.profile)) return;
        for (const d of rel.drones) if (!d.lock) place(unit, d, t); // a restoring one too (IsFunnelActive `ignoreRestoring`)
      },
      onTick({ battle, unit, dt }) {
        const rel = unit.mem.kjeraRel;
        if (!rel || !unit.alive || !unit.skill?.active) return;
        const f = /** @type {Profile} */ (unit.profile).funnel || { init: 0.2, delta: 0.15, max: 1.1 };
        const p = unit.s.interval - TICK;
        for (const [i, d] of rel.drones.entries()) {
          d.rest = restoreLeft(d.rest, dt);
          if (d.lock && !(d.lock.alive && canTargetEnemy(unit, d.lock, unit.profile))) { d.lock = null; d.rest = restoreTime(d.cd - TICK); }
          if (!d.lock) continue;
          if (p !== d.period) { d.cd = d.period > 0 ? d.cd * (p / d.period) : 0; d.period = p; }
          d.cd = Math.max(0, d.cd - dt);
          if (d.cd > 1e-9) continue;
          d.cd = p;
          const scale = stepMap(rel.ramp, d.lock.id, battle.time, f);
          // `i` the drone (charpack S2 Funnel_<i>: only Funnel_0's projectile has sound banks — its HIT, `k`; 2026-10-29),
          // then its TriggerAudioSignalBehaviour after each hit (`_preDelay` 0.6 s) [추정·엔진: the ability's playback speed,
          // which divides it, taken as 1]
          battle.fx('drone', { x: d.lock.x, y: d.lock.y, id: unit.id, i, ...(i === 0 ? { k: ['kjera:s2', ['kjera:s2end', 0.6]] } : null) });
          battle.dealDamage(unit, d.lock, {
            amount: unit.s.atk * unit.s.atkScaleMul * scale, type: 'arts',
            isSkill: true, isAttack: false, tags: ['skill', 'drone', DRONE_TAG],
          });
          if (d.lock.alive && cold > 0 && battle.rng.chance(prob)) {
            battle.applyStatus(d.lock, 'cold', { duration: cold, source: unit });
          }
        }
        // their own release, after the hits (a drone placed now first hits in the next step, as one her attack places)
        if (unit.mem.kjeraRel !== rel || !unit.alive || !releasesOnOwn(unit)) return;
        for (const d of rel.drones) {
          if (d.lock || d.rest > 0) continue;
          const t = funnelFirstTarget(battle, unit);
          if (t) place(unit, d, t);
        }
      },
      onEnd({ unit }) {
        const rel = unit.mem.kjeraRel;
        unit.mem.kjeraRel = null;
        if (!rel) return;
        unit.trait.funnelTarget = rel.target;
        unit.trait.funnelScale = rel.scale;
        unit.trait.funnelMap = rel.ramp;
        if (unit.profile && rel.key) unit.profile = { ...unit.profile, [rel.key]: rel.mul };
      },
    },
    install(/** @type {Battle} */ battle, /** @type {Unit} */ unit) {
      // 自身攻击: one cold roll on the ordinary body hit. Drone hits roll in onTick, so they are not rolled again.
      battle.on('damaged', (ctx) => {
        if (!unit.mem.kjeraRel || ctx.source !== unit || !ctx.target?.alive || !ctx.dmg) return;
        if (!ctx.dmg.isAttack || ctx.dmg.isSkill) return;
        const tags = ctx.dmg.tags || [];
        if (tags.includes('addition') || tags.includes('funnel') || tags.includes(DRONE_TAG)) return;
        if (!(cold > 0) || !battle.rng.chance(prob)) return;
        battle.applyStatus(ctx.target, 'cold', { duration: cold, source: unit });
      }, { owner: unit });
    },
  };
}

/** @type {KitFns} */
export default {
  // ---- 3_20 耶拉 · 驭械术师 — S2 心随意动: +1 drone (2 locks; a lone enemy gets both), ATK +, cold procs; 低眉: ATK +
  //      (more with ≥cnt ground tiles in range). S1 攻击力强化·γ型: ATK + only (one unreleased drone, the trait ramp).
  char_4013_kjera: (bb, chess, def) => {
    const d = defOf(chess, def);
    const t0 = talentBb(d, 0);
    const rel = kjeraRelease(bb);
    return {
      trait: { funnelMul: funnelMap },
      skills: {
        skchr_kjera_2: rel.skill,
        ...altSkills(chess, d, bb, { 'skcom_atk_up[3]': statSkill }),
      },
      install(battle, unit) {
        installFunnelPrune(battle, unit);
        rel.install(battle, unit);
      },
      talents: [{ install(battle, unit) {
        battle.on('deploy', (ctx) => {
          if (ctx.unit !== unit) return;
          let low = 0;
          for (const k of unit.baseRangeKeys || []) {
            const r = (k / COLS) | 0, c = k % COLS;
            if (battle.grid.inRect(r, c) && battle.grid.isLow(r, c)) low++;
          }
          const atk = low >= num(t0.cnt, 2) ? num(t0['kjera_t_1[high].atk'], num(t0.atk)) : num(t0.atk);
          battle.addBuff(unit, { key: 'talent:kjera_brow', mods: { atkPct: atk } });
        }, { owner: unit });
      } }],
    };
  },
};
