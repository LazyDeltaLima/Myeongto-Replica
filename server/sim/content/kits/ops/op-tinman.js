// server/sim/content/kits/ops/op-tinman.js — 锡人 (char_4151_tinman) kit, tier 2; her one kit, also for 盟约's
// hidden tier-1 chess_char_1_16 and 规程's chess (one kit per operator, keyed by charId).
// Conventions of the tier-2 kits: ../shared/tier2.js; kit contract and rules: ../README.md.

import { num, talentBb, moduleBb, enemiesInGrid, once, spTimeBonus, instantKind } from '../shared/tier1.js';
/** @import { KitFns, KitFn } from '../shared/tier1.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

/** tinman_autochess_delay_min / _max (EnsureBlackboardDefaultValue, `overrideIfExists`). */
const DELAY_MIN = 0, DELAY_MAX = 1;
const EPS = 1e-9;
/**
 * Each tick's sound on its enemy: S2's PlayAudio tinman_s_2[audio] (tinman_s_2[buff] ON_BUFF_TRIGGER, then the damage); S1's
 * tinman_s_1[dot] holds the signal tinman_s_1[audio], whose ON_BUFF_TRIGGER bank is the same sound with the same values.
 */
const TICK_SOUND = 'tinman:s2';
/** How often the effects that last while an enemy is inside (S1's 虚弱, 凋敝魂灵) are refreshed, each a little longer. */
const HOLD = 0.25;

/**
 * One thrown alchemy unit at (x, y) acting for `dur` s: each frame it sees which ground enemies are inside (the
 * projectile's HitBehaviour, `_detachBuffsWhenTargetLeave`), and an enemy that enters gets its own buff — tinman_s_1[creator]
 * → [dot], tinman_s_2[buff] → [damage][autochess] — whose 1 s timer runs from that enemy's entry: in this mode
 * `AssignRandomValueToBB` sets its `first_trigger_interval` to the battle random's Range(tinman_autochess_delay_min, _max)
 * (0 and 1 written over any value) as it starts, and the derived buff takes that blackboard (`Buff.Reset`). An enemy that
 * leaves loses it; coming back draws again. [ASSUMED] the look each frame — engine internals: that HitBehaviour finds them by
 * its collider and has no interval field; how often it looks was not read. `hold(b, e)` keeps what lasts while inside, every HOLD s from the entry;
 * `tick(b, e)` is the 1 s damage; `onFrame(b, f)` runs once per frame after them (f = frames since the throw).
 * @param {Battle} battle @param {Unit} unit
 * @param {{ x: number, y: number, radius: number, dur: number, hold?: (b: Battle, e: Unit) => void,
 *   tick: (b: Battle, e: Unit) => void, onFrame?: (b: Battle, f: number) => void }} o
 */
function alchemyUnit(battle, unit, { x, y, radius, dur, hold, tick, onFrame }) {
  const dt = battle.dt, frames = Math.max(1, Math.round(dur / dt));
  /** @type {Map<Unit, { next: number, hold: number }>} */
  const inside = new Map();
  let f = 0;
  unit.mem.tinZones = (unit.mem.tinZones ?? 0) + 1;
  battle.every(dt, (/** @type {Battle} */ b, sc) => {
    const t = f * dt;
    const now = b.foesInRadius(x, y, radius).filter((e) => !e.isFlying);
    for (const e of [...inside.keys()]) if (!e.alive || !now.includes(e)) inside.delete(e);
    for (const e of now) {
      let st = inside.get(e);
      if (!st) inside.set(e, st = { next: t + DELAY_MIN + (DELAY_MAX - DELAY_MIN) * b.rng(), hold: t });
      if (hold && t >= st.hold - EPS) { st.hold += HOLD; hold(b, e); }
      if (t >= st.next - EPS) { st.next += 1; tick(b, e); }
    }
    if (onFrame) onFrame(b, f);
    if (++f >= frames) { sc.cancel(); unit.mem.tinZones = Math.max(0, (unit.mem.tinZones ?? 1) - 1); }
  }, { immediate: true });
}

/**
 * 锡人 “大拉里” (chess_char_2_19, also 盟约's hidden tier-1 chess_char_1_16): throw an alchemy unit at the current
 * target — for projectile_delay_time s, ground enemies within projectile_range tiles take atk_scale × ATK arts per second,
 * allies there recover hp_recovery_per_sec_ratio × ATK per second. Elite: 凋敝魂灵 (skill@damage_scale: damage-over-
 * time taken by ground enemies inside a unit ×1.2) and the module's +sp_recovery_per_sec SP while a unit exists. Each
 * enemy inside takes the damage on its own 1 s timer from its entry, the first a random 0–1 s after it (alchemyUnit).
 * PRTS 锡人 技能2 备注: the unit caches her ATK at the cast, several can exist and their effects add up, and "生命恢复的
 * 提供方式为增加目标的“生命回复速度”属性，不受治疗加成和禁疗影响" — an hpRegen buff per unit on the allies inside it
 * (no heal: 无法被友方治疗 / 禁疗 units get it too), set at each pulse until the next. The unit's damage is 无来源 and
 * dodgeable: the official tinman_s_1 / tinman_s_2 deal it with NoSourceDamage MAGICAL, which cancels nothing on dodge
 * (`_ignoreCancelReasonMask` NONE) — her damage-dealt multipliers do not scale it, the kill and the stats stay hers.
 * @type {KitFn}
 */
export function tinmanKit(bb, chess, def) {
  const dur = num(bb.projectile_delay_time, 10);
  const radius = num(bb.projectile_range, 1.5);
  const dmgScale = num(bb.atk_scale);
  const healRatio = num(bb.hp_recovery_per_sec_ratio);
  const wither = num(talentBb(chess, 1)['skill@damage_scale'], 1);
  const spBonus = num(moduleBb(chess).sp_recovery_per_sec);
  const witherKey = 'tinman:wither';
  return {
    skills: {
      skchr_tinman_2: {
        kind: instantKind(def),
        onStrike({ battle, unit }) {   // (HitEnemy `_selectTargetTiming` 1)
          const tgt = enemiesInGrid(battle, unit, null, { n: 1, groundOnly: true })[0] ?? enemiesInGrid(battle, unit, null, { n: 1 })[0];
          const x = tgt ? tgt.x : unit.x + unit.fwd[1], y = tgt ? tgt.y : unit.y + unit.fwd[0];
          const atk = unit.s.atk;
          const regenKey = `tinman:zone:${unit.id}:${unit.mem.tinZoneSeq = (unit.mem.tinZoneSeq ?? 0) + 1}`;
          const zap = { amount: atk * dmgScale, type: 'arts', isSkill: true, sourceless: true, showSource: true, tags: ['dot', 'zone'], k: TICK_SOUND };
          battle.fx('zone', { x, y, radius, dur, id: unit.id, skill: 'tinman' });
          const per = Math.max(1, Math.round(1 / battle.dt));
          alchemyUnit(battle, unit, {
            x, y, radius, dur,
            hold: wither > 1 ? (b, e) => { b.addBuff(e, { key: witherKey, duration: HOLD + 0.05, data: { mul: wither }, source: unit }); } : undefined,
            tick: (b, e) => { b.dealDamage(unit, e, { ...zap }); },
            onFrame(b, f) {
              // allies: refreshed every second from the throw, the buff bridging to the next one (two frames over).
              // 'tinman:zoneAlly' (no mods, one for every zone): tinman_s_2[buff] gives an ally in it tinman_s_2[buff][ally], whose
              // overrideEffectKey tinman_skill_02_heal_01 the client draws (render/fxstatus.js KEY_FX)
              if (!(healRatio > 0) || f % per !== 0) return;
              for (const a of b.alliesInRadius(x, y, radius, null)) {
                if (!b.allySelectable(a, unit)) continue;
                b.addBuff(a, { key: regenKey, duration: 1 + 2 * b.dt, source: unit, mods: { hpRegen: atk * healRatio } });
                b.addBuff(a, { key: 'tinman:zoneAlly', duration: 1 + 2 * b.dt, refresh: 'extend', visible: true });
              }
            },
          });
        },
      },
    },
    talents: [{ install(battle, unit) {
      if (wither > 1) {
        // "持续伤害" = damage over time only: 'dot'-tagged ticks and the per-second ticks of an apoptosis
        // burst — never instantaneous bursts (burn/neural bursts, skill/summon bursts are also tagged 'burst')
        once(battle, witherKey, () => battle.on('hit', (ctx) => {
          if (!ctx.target || ctx.target.side !== 'enemy') return;
          const tags = ctx.dmg.tags || [];
          if (!(tags.includes('dot') || tags.includes('apoptosis'))) return;
          const w = /** @type {BuffRec | null} */ (ctx.target.findBuff(witherKey));
          if (w) ctx.dmg.amount *= w.data?.mul ?? 1;
        }));
      }
      spTimeBonus(battle, unit, spBonus, () => (unit.mem.tinZones ?? 0) > 0);
    } }],
  };
}

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 2_19 锡人 “大拉里”: see tinmanKit.
  // S1 “老科利” (alt, attack SP, needs a target): throws an alchemy unit at the target (ground first); for
  // projectile_delay_time s ground enemies within projectile_range tiles are 虚弱 (weaken −atk) and take atk_scale ×
  // ATK arts per second (ATK cached at the cast; damage over time, so the elite 凋敝魂灵 ×skill@damage_scale applies;
  // the zone counts for the module's SP bonus and outlives her).
  char_4151_tinman: (bb, chess, def) => {
    const k = tinmanKit(bb, chess, def);
    const dur = num(bb.projectile_delay_time, 8), radius = num(bb.projectile_range, 1), dmgScale = num(bb.atk_scale);
    const weak = Math.min(1, Math.max(0, -num(bb.atk)));
    const wither = num(talentBb(chess, 1)['skill@damage_scale'], 1);
    return {
      ...k,
      skills: {
        ...(k.skills || {}),
        skchr_tinman_1: {
          kind: instantKind(def),
          onStart({ battle, unit }) {
            const tgt = enemiesInGrid(battle, unit, null, { n: 1, groundOnly: true })[0] ?? enemiesInGrid(battle, unit, null, { n: 1 })[0];
            const x = tgt ? tgt.x : unit.x + unit.fwd[1], y = tgt ? tgt.y : unit.y + unit.fwd[0];
            const atk = unit.s.atk;
            battle.fx('zone', { x, y, radius, dur, id: unit.id, skill: 'tinman1' });
            alchemyUnit(battle, unit, {
              x, y, radius, dur,
              hold(b, e) {
                if (weak > 0) b.applyStatus(e, 'weaken', { duration: HOLD + 0.05, value: weak, source: unit });
                if (wither > 1) b.addBuff(e, { key: 'tinman:wither', duration: HOLD + 0.05, data: { mul: wither }, source: unit });
              },
              tick(b, e) {
                if (dmgScale > 0) b.dealDamage(unit, e, { amount: atk * dmgScale, type: 'arts', isSkill: true, sourceless: true, showSource: true, tags: ['dot', 'zone'], k: TICK_SOUND });
              },
            });
          },
        },
      },
    };
  },
};
