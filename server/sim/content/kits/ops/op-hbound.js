// server/sim/content/kits/ops/op-hbound.js — 旅骨 (char_4232_hbound) kit: 5★ 炼金师 (特种), a tier-3 piece of 规程 (act3autochess)
// (shared/seasons.js `act3autochess`, docs/rules/diy.md 「새 시즌 블루포이즌·하이모어·홈바운드·안드레아나」); both skills, the talent and ALC-X in both forms. CN client only.
//
// Forms (data/seasons/act3autochess/chess.json): normal = E2 Lv1, skills at rank 4, no module; elite = E2 Lv60, rank 7, ALC-X stage 1.
// Sources: the record's tables; PRTS 旅骨 (备注 of T1, S1, S2, ALC-X); skill prefabs skchr_hbound_1 / _2 (group HitEnemy, then HitTile), projectiles projectile_chr_hbound_s1 /
// _s2, buff_template_data hbound_s_1[dot], hbound_s_2[buff] / [weight_detector] / [heavy_damage], hbound_t_1 / [hitrate].
// - The throw (`_switchToState` 1, clip Skill_N): the group casts HitEnemy with a ground enemy in her own range as the cast starts, and it goes at the clip's OnAttack
//   frame to that enemy while it lives (`_alwaysIncludeTarget`), else to the first one there then (`_selectTargetTiming` 1), none left → where it was (`_emitToInputPosWhenTargetIsInvalid`: thrownAt); without one, HitTile: a tile of
//   `_filterType` DIST_DES_FRONT_FIRST (HitTile), the farthest tile straight ahead as 引星棘刺's same selector (PRTS 引星棘刺 备注). The unit flies from her muzzle to that spot
//   (`_projectileDestination` INPUT_VEC3_WITH_TILE_HEIGHT: a point, it follows nobody) and acts from its landing (`_onlyCheckHitWhenReachTarget`) for projectile_delay_time s, its ATK cached at the throw (CacheAtkToBBBehaviour,
//   `_increaseByTime` off, so S2's `value` does not grow anything), after she leaves too (PRTS, T1).
// - Who: ground enemies within projectile_range (`_targetOptions`), each from the step it comes in (AuraHitBehaviour: collider events, shared/tier1.js landedArea; its `_tickInterval` 10
//   looks again only at those its checks refused); leaving, or the unit's stop, ends what they have (`_detachBuffsWhenTargetLeave`,
//   `_detachAllBuffsWhenStopped`).
// - S1 触礁 (hbound_s_1[dot], `disableOverride`: one per unit, they add up; PRTS): MOVE_SPEED FINAL_SCALER; atk_scale × ATK arts every 1 s, NoSourceDamage.
// - S2 座浅 (hbound_s_2[buff], `disableOverride`): atk_scale × ATK likewise. Each 0.1 s (PRTS 3 frames) [weight_detector]: weight ≥ value gives [heavy_damage] (MOVE_SPEED FINAL_SCALER;
//   heavy_atk_scale × ATK arts every 1 s), a lighter weight takes it away.
// - The first tick in this mode (the 2.8.01 templates): hbound_s_1[dot], hbound_s_2[buff] and [heavy_damage] branch on `FilterGameMode` AUTOCHESS — their own trigger
//   does nothing here, and at their start `AssignRandomValueToBB` sets `first_trigger_interval` to the battle random's Range(hbound_autochess_delay_min, _max)
//   (`EnsureBlackboardDefaultValue` writes 0 and 1 over any value) before a derived `[autochess]` buff (`[dot][autochess]`, `[heavy_damage][autochess]`) deals
//   that damage each 1 s; the derived buff takes the parent's blackboard, and `Buff.Reset` runs its timer from that value. So each enemy, each time it enters
//   (and each time [heavy_damage] is given again), takes its first tick a fresh 0–1 s after, not after the template's 0.9 s. The buff timer runs each frame, so the
//   ticks fall on the first engine step (1/30 s) at or after their time; the weight rule (3 frames) keeps its own steps.
// - T1 潜水作业 (hbound_t_1, values taken at the throw): that enemy's physical and arts hit rate × (1 + hitrate), weight ≥ value × (1 + heavy_hitrate), rechecked each 0.1 s; one
//   per enemy, the highest multiplier of several 旅骨 (PRTS). Rolled once per attack as every hit rate here (standin-acsupo.js, PRTS 命中率).
// - ALC-X: +sp_recovery_per_sec while any alchemy unit is out (PRTS "任何来源的任何炼金单元弹道"), in flight too.

import { num, talentBb, moduleBb, skillRec, up, toggleBuff, enemiesInGrid, instantKind, alchemyOut, farthestForward, thrownAt, throwShot, landedArea } from '../shared/tier1.js';
import { MISS_PRIORITY, rollAttackMiss } from '../../../damage.js';
/** @import { KitFns, KitChess, KitSkill } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { Buff } from '../../../battle/status.js' */
/** @import { HitEv } from '../../support/index.js' */

const S1 = 'skchr_hbound_1';
const S2 = 'skchr_hbound_2';
const HITRATE = 'hbound_t_1[hitrate]';
const HEAVY = 'hbound_s_2[heavy_damage]';
/** `disableOverride`: one instance per unit, none replaced. */
const MANY = 99;
/** hbound_s_2[weight_detector] and T1's recheck: 0.1 s (PRTS 3 frames), from each enemy's entry. */
const WEIGHT_FRAMES = 3;
/** hbound_autochess_delay_min / _max (EnsureBlackboardDefaultValue, `overrideIfExists`). */
const DELAY_MIN = 0, DELAY_MAX = 1;
const EPS = 1e-9;
const STATE = new WeakMap();   // battle → the last roll per enemy
/** A derived `[autochess]` buff's first tick: AssignRandomValueToBB → the battle random's Range(min, max). @param {Battle} battle */
const firstDelay = (battle) => DELAY_MIN + (DELAY_MAX - DELAY_MIN) * battle.rng();
/** @param {KitChess} chess @param {string} id */
const bbOf = (chess, id) => skillRec(chess, id)?.bb ?? {};

/**
 * One thrown unit (`unit.mem.zones`, from the throw to its stop: throwSpec) and an enemy's state inside it (`in`): its next
 * 1 s tick, the weight rule's own tick, the frames and the time inside, its slow and its weight slow.
 * @typedef {{ next: number, heavyNext: number | null, f: number, t: number, slow: Buff | null, heavy: Buff | null }} HbZoneIn
 * @typedef {{ x: number, y: number, r: number, sound: string, reached: boolean,
 *   in: Map<Unit, HbZoneIn>, atk: number, scale: number, slow: number, moment: string, heavyAt: number | null,
 *   heavySlow: number, heavyScale: number, hitAt: number, cut: number, heavyCut: number }} HbZone
 */

/** One 'hit' handler per battle: an attack of an enemy holding the buff misses by one roll. No owner: the unit acts after she leaves. @param {Battle} battle */
function installHitRate(battle) {
  if (STATE.has(battle)) return;
  const rolls = new WeakMap();
  STATE.set(battle, rolls);
  battle.on('hit', (/** @type {HitEv & { stopPropagation?: boolean }} */ c) => {
    const held = /** @type {BuffRec | null} */ (c.source?.findBuff(HITRATE));
    if (held && rollAttackMiss(battle, rolls, c, () => held.data.cut)) c.stopPropagation = true;
  }, { priority: MISS_PRIORITY });
}

/** The first ground enemy of her own range (both selectors' AutoLoadBoxRange is not `_extendable`). @param {Battle} battle @param {Unit} unit */
const firstGround = (battle, unit) => enemiesInGrid(battle, unit, null, { n: 1, groundOnly: true, own: true })[0];

/** @param {Battle} battle @param {Unit} unit @param {HbZone} z @param {Unit} e */
function enter(battle, unit, z, e) {
  /** @type {HbZoneIn} */
  const st = { next: firstDelay(battle), heavyNext: null, f: 0, t: 0, slow: null, heavy: null };   // (this frame counts as its start)
  z.in.set(e, st);
  if (z.slow < 1) st.slow = battle.addBuff(e, { key: z.moment, source: unit, refresh: 'independent', maxStacks: MANY, mods: { moveMul: z.slow }, tags: ['skill'] });
  return st;
}

/** @param {Battle} battle @param {HbZone} z @param {Unit} e @param {HbZoneIn} st */
function leave(battle, z, e, st) {
  z.in.delete(e);
  if (st.slow) battle.removeBuff(e, st.slow);
  if (st.heavy) battle.removeBuff(e, st.heavy);
}

/** @param {Battle} battle @param {Unit} unit @param {Unit} e @param {number} amount @param {string} moment @param {string | null} k its PlayAudio */
function arts(battle, unit, e, amount, moment, k) {
  battle.dealDamage(unit, e, { amount, type: 'arts', isSkill: true, sourceless: true, showSource: true, ignoreSelect: true, tags: ['dot', 'zone'], moment, k, voidK: null });
}

/** An enemy's step inside a landed unit. @param {Battle} battle @param {Unit} unit @param {HbZone} z @param {Unit} e @param {HbZoneIn} st */
function stay(battle, unit, z, e, st) {
  const look = st.f % WEIGHT_FRAMES === 0;
  st.t = st.f++ * battle.dt;
  const weight = e.weight;
  if (look && z.heavyAt != null) {
    if (weight >= z.heavyAt && st.heavyNext == null) {
      st.heavyNext = st.t + firstDelay(battle);
      st.heavy = battle.addBuff(e, { key: HEAVY, source: unit, refresh: 'independent', maxStacks: MANY, visible: true, mods: { moveMul: z.heavySlow }, tags: ['skill'] });
    } else if (weight < z.heavyAt && st.heavyNext != null) {
      st.heavyNext = null;
      battle.removeBuff(e, /** @type {Buff} */ (st.heavy));
      st.heavy = null;
    }
  }
  const cut = z.hitAt > 0 && weight >= z.hitAt ? z.heavyCut : z.cut;
  if (look && cut > 0) {
    const held = /** @type {BuffRec | null} */ (e.findBuff(HITRATE));
    if (!held || cut <= held.data.cut + EPS) battle.addBuff(e, { key: HITRATE, source: unit, duration: 2 * WEIGHT_FRAMES * battle.dt + EPS, data: { cut }, tags: ['talent'] });
  }
  if (st.t >= st.next - EPS) {
    st.next += 1;
    arts(battle, unit, e, z.atk * z.scale, z.moment, z.sound === 's1' ? 'hbound:s1dot' : null);   // (hbound_s_2[buff] has no PlayAudio)
    if (!e.alive) return;
  }
  if (st.heavyNext != null && st.t >= st.heavyNext - EPS) {
    st.heavyNext += 1;
    arts(battle, unit, e, z.atk * z.heavyScale, HEAVY, 'hbound:s2dot');
  }
}

/** The unit of skill `i` (0 / 1) thrown: S2 has its weight rule (`heavy`). @param {KitChess} chess @param {string} id @param {number} i @returns {KitSkill} */
function throwSpec(chess, id, i) {
  const heavy = i === 1;
  const b = bbOf(chess, id), t0 = talentBb(chess, 0);
  return {
    kind: instantKind({ skill: { maxCharges: num(skillRec(chess, id)?.maxChargeTime, 1) } }),
    // the child of its ability group, picked as the cast starts: HitEnemy with a ground enemy there, else HitTile and its tile
    onStart({ battle, unit, skill }) {
      const e = firstGround(battle, unit);
      skill.castPick = e ? { enemy: e } : { tile: farthestForward(battle, unit, battle.ownRangeKeys(unit)) };
    },
    onStrike({ battle, unit, skill }) {
      const { enemy, tile } = /** @type {{ enemy?: Unit, tile?: { x: number, y: number } | null }} */ (skill.castPick ?? {});
      const at = enemy ? thrownAt(battle, unit, enemy) : tile;
      if (!at) return;
      const dur = num(b.projectile_delay_time), r = num(b.projectile_range);
      const mv = Math.max(0, 1 + num(b.move_speed));
      /** @type {HbZone} */
      const z = {
        x: at.x, y: at.y, r, sound: heavy ? 's2' : 's1', reached: false,
        in: new Map(), atk: unit.s.atk,
        scale: num(b.atk_scale), slow: heavy ? 1 : mv, moment: heavy ? 'hbound_s_2[buff]' : 'hbound_s_1[dot]',
        heavyAt: heavy ? num(b.value) : null, heavySlow: mv, heavyScale: heavy ? num(b.heavy_atk_scale) : 0,
        hitAt: num(t0.value), cut: Math.abs(num(t0.hitrate)), heavyCut: Math.abs(num(t0.heavy_hitrate)),
      };
      // (it acts after she falls too: nothing below is hers to cancel)
      (unit.mem.zones ??= []).push(z);
      const sound = (/** @type {string} */ ev) => battle.fx('kitHit', { x: z.x, y: z.y, id: unit.id, k: `hbound:${z.sound}${ev}` });   // its projectile's REACH / STOP
      const key = `unit${unit.mem.hboundSeq = (unit.mem.hboundSeq ?? 0) + 1}`;
      throwShot(battle, unit, unit.def?.shot?.skills?.[i], { x: at.x, y: at.y }, { dur, key, zone: { r }, onReach() {
        z.reached = true;
        sound('reach');
        landedArea(battle, {
          dur,
          look: () => battle.foesInRadius(z.x, z.y, z.r).filter((e) => !e.isFlying),
          enter: (e) => enter(battle, unit, z, e),
          stay: (e, st) => stay(battle, unit, z, e, st),
          leave: (e, st) => leave(battle, z, e, st),
          stop() {
            sound('stop');
            unit.mem.zones = unit.mem.zones.filter((/** @type {HbZone} */ o) => o !== z);
          },
        });
      } });
      // the group's second child HitTile has an ON bank (`.2`), HitEnemy none
      if (!enemy) battle.fx('kitHit', { x: unit.x, y: unit.y, id: unit.id, k: `hbound:${z.sound}on` });
    },
  };
}

/** @type {KitFns} */
export default {
  char_4232_hbound: (bb, chess) => {
    const sp = num(moduleBb(chess).sp_recovery_per_sec);
    return {
      skills: { [S1]: throwSpec(chess, S1, 0), [S2]: throwSpec(chess, S2, 1) },
      install(battle, unit) {
        installHitRate(battle);
        if (sp > 0) toggleBuff(battle, unit, 'hbound_e_t_10', () => up(unit) && alchemyOut(battle), { spRecoveryFlat: sp });
      },
    };
  },
};
