// server/sim/content/kits/ops/op-kjera.js — 耶拉 (char_4013_kjera) kit, tier 3.
// Conventions of the tier-3 kits: ../shared/tier3.js; kit contract and rules: ../README.md.

import { COLS, TICK } from '../../../constants.js';
import { canTargetEnemy } from '../../../targeting.js';
import { num, defOf, talentBb, altSkills, statSkill } from '../shared/tier3.js';
import { onHitBy } from '../shared/tier1.js';
import { funnelFirstTarget, releasesOnOwn, restoreTime, restoreLeft, droneOut, droneWaits, dronePeriod, droneTurn, funnelHitScale, funnelStopRamp } from '../shared/funnel.js';
/** @import { KitFns, KitSkill, Bb } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { Profile } from '../../../professions.js' */

export const DRONE_TAG = 'kjera:drone';

/**
 * A drone of 心随意动 (`unit.mem.kjeraRel.drones`): its slot `i` (Funnel_<i>), its lock, its hit timer (`cd` left of
 * `period`), its restoring time left after a stop (`rest`).
 * @typedef {{ i: number, lock: Unit | null, at: number, cd: number, period: number, rest: number }} KjeraDrone
 */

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
 * its own timer (shared/funnel.js droneOut, droneTurn): as it reaches (`_waitFirstPeriod` 0), then every attack interval of
 * hers, re-timed keeping its progress when that interval changes.
 * Each drone ramps on its own record (MultiFunnelTrait.SetFunnelAtkScale, checked against the official client: init, +delta
 * per hit while its target stays the same, back to init on another, ≤ max), kept across its locks and the skill's casts
 * and cleared at every deployment; the mode's first drone to hit carries the trait's single ramp — the one her normal
 * attack's drone writes (MultiFunnelNormalAttack.OnCastOnTarget → SetNormalAtkScale: one last target and scale, the
 * profession's) — and gives it back as it stops (shared/funnel.js funnelHitScale / funnelStopRamp; one kit for every
 * chess of 耶拉 — maintainer decision 2026-12-02, one kit per operator).
 * Her statuses do not pause the released drones (their projectiles tick on their own).
 * The cold roll of a hit is a buff put on before its damage (Projectile.ActionController.OnHitTarget: `_AttachBuffs`, then
 * `_RunActions`) — kjera_s_2, the `_activeBuffs` of the S2 attack, and kjera_funnel_s_2, those of both funnel abilities: the hit
 * that freezes its target already meets the frozen RES, a cancelled hit rolls too, and so does one that kills her
 * (the 余音 echo's pulse as it is hit); the other drone is gone with her (MultiFunnelHitBehaviour._CheckProjectileInValid).
 * @param {Bb} bb
 * @returns {{ skill: KitSkill, install: (battle: Battle, unit: Unit) => void }}
 */
function kjeraRelease(bb) {
  /** @param {Battle} battle @param {Unit} unit @param {KjeraDrone} d @param {Unit} t @param {boolean} [own] */
  const place = (battle, unit, d, t, own = false) => { droneOut(battle, d, t, dronePeriod(unit), own); d.rest = 0; };
  /** A drone out stops, restoring `rest` (< 0: not at all); the main one gives the trait its ramp back. @param {Unit} unit @param {KjeraDrone} d @param {number} rest */
  const stop = (unit, d, rest) => {
    if (!d.lock) return;
    d.lock = null;
    d.rest = restoreTime(rest);
    funnelStopRamp(unit, d.i);
  };
  const n = 1 + Math.max(0, Math.floor(num(bb['attack@cnt'], 0)));
  const prob = num(bb['attack@prob'], 0), cold = num(bb['attack@cold'], 0);
  /** @param {Battle} battle @param {Unit} unit @param {Unit} t */
  const coldRoll = (battle, unit, t) => { if (cold > 0 && battle.rng.chance(prob)) battle.applyStatus(t, 'cold', { duration: cold, source: unit }); };
  return {
    skill: {
      kind: 'duration',
      mods: { atkPct: num(bb.atk) },
      onStart({ unit }) {
        const key = typeof /** @type {Profile} */ (unit.profile).funnelMul === 'function' ? 'funnelMul' : 'dmgMul';
        const mul = /** @type {Profile} */ (unit.profile)[key];
        unit.profile = { ...unit.profile, [key]: null };
        unit.mem.kjeraRel = {
          key, mul,
          drones: Array.from({ length: n }, (_, i) => ({ i, lock: null, at: 0, cd: 0, period: 0, rest: 0 })),
        };
      },
      onAttack({ battle, unit, targets }) {
        const rel = unit.mem.kjeraRel, t = targets?.[0];
        if (!rel || !t?.alive || !canTargetEnemy(unit, t, unit.profile)) return;
        for (const d of rel.drones) if (!d.lock) place(battle, unit, d, t); // a restoring one too (IsFunnelActive `ignoreRestoring`)
      },
      onTick({ battle, unit, dt }) {
        const rel = unit.mem.kjeraRel;
        if (!rel || !unit.alive || !unit.skill?.active) return;
        for (const d of rel.drones) {
          if (unit.mem.kjeraRel !== rel || !unit.alive) return; // the hit of the drone before it killed her
          const i = d.i;
          d.rest = restoreLeft(d.rest, dt);
          if (d.lock && droneWaits(battle, d)) continue;
          if (d.lock && !(d.lock.alive && canTargetEnemy(unit, d.lock, unit.profile))) {
            // MultiFunnelHitBehaviour.StopProjectile: its projectile stops and the drone comes back — on the screen too when the
            // enemy still stands (a fallen one's the client sees by itself; fxgame.js droneBackFx)
            const t = d.lock;
            stop(unit, d, d.cd - TICK);
            if (t.alive) battle.fx('droneBack', { x: t.x, y: t.y, id: unit.id, tid: t.id });
          }
          const t = d.lock; // (her death in the hit clears the lock)
          if (!t || !droneTurn(d, dronePeriod(unit))) continue;
          const scale = funnelHitScale(unit, i, t);
          // `i` the drone (charpack S2 Funnel_<i>: only Funnel_0's projectile has sound banks — its HIT, `k`; 2026-10-29),
          // then its TriggerAudioSignalBehaviour after each hit (`_preDelay` 0.6 s) [추정·엔진: the ability's playback speed,
          // which divides it, taken as 1]
          battle.fx('drone', { x: t.x, y: t.y, id: unit.id, i, ...(i === 0 ? { k: ['kjera:s2', ['kjera:s2end', 0.6]] } : null) });
          coldRoll(battle, unit, t);
          battle.dealDamage(unit, t, {
            amount: unit.s.atk * unit.s.atkScaleMul * scale, type: 'arts',
            isSkill: true, isAttack: false, tags: ['skill', 'drone', DRONE_TAG], k: [],   // its HIT: the fx `drone`
          });
        }
        // their own release, after the hits (a drone placed now first hits in the next step, as one her attack places)
        if (unit.mem.kjeraRel !== rel || !unit.alive || !releasesOnOwn(unit)) return;
        for (const d of rel.drones) {
          if (d.lock || d.rest > 0) continue;
          const t = funnelFirstTarget(battle, unit);
          if (t) place(battle, unit, d, t, true);
        }
      },
      onEnd({ unit }) {
        const rel = unit.mem.kjeraRel;
        unit.mem.kjeraRel = null;
        if (!rel) return;
        for (const d of rel.drones) stop(unit, d, -1);
        if (unit.profile && rel.key) unit.profile = { ...unit.profile, [rel.key]: rel.mul };
      },
    },
    install(/** @type {Battle} */ battle, /** @type {Unit} */ unit) {
      // 自身攻击: one cold roll on the ordinary body hit (the drones' roll in onTick), before its damage and on a cancelled one
      // too: a dodged hit, one on a 无敌 / 沉睡 enemy
      onHitBy(battle, unit, ({ target, dmg }) => {
        if (!unit.mem.kjeraRel || !target.alive || !dmg.isAttack || dmg.isSkill) return;
        const tags = dmg.tags || [];
        if (tags.includes('addition') || tags.includes('funnel') || tags.includes(DRONE_TAG)) return;
        coldRoll(battle, unit, target);
      }, 50, true);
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
      // trait: the profession's single drone ramp (MultiFunnelNormalAttack → MultiFunnelTrait.SetNormalAtkScale: one last
      // target and scale, `m_mainFunnelData`; checked against the official client); its Funnel's projectile HIT, in S1 too (no mode
      // of its own)
      trait: { funnelK: 'kjera:funnel' },
      skills: {
        skchr_kjera_2: rel.skill,
        ...altSkills(chess, d, bb, { 'skcom_atk_up[3]': statSkill }),
      },
      install(battle, unit) {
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
