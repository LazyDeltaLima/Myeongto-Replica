// server/sim/content/kits/ops/op-tinman.js — 锡人 (char_4151_tinman) kit, tier 2; her one kit, also for 盟约's
// hidden tier-1 chess_char_1_16 and 规程's chess (one kit per operator, keyed by charId).
// Conventions of the tier-2 kits: ../shared/tier2.js; kit contract and rules: ../README.md.

import {
  num, talentBb, moduleBb, enemiesInGrid, once, spTimeBonus, instantKind, alchemyOut, farthestForward, thrownAt, throwShot, landedArea, holdStatus,
} from '../shared/tier1.js';
/** @import { KitFns, KitFn } from '../shared/tier1.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

/** 凋敝魂灵's buff (tinman_t_2), one per alchemy unit the enemy stands in. */
const WITHER = 'tinman:wither';
/** tinman_autochess_delay_min / _max (EnsureBlackboardDefaultValue, `overrideIfExists`). */
const DELAY_MIN = 0, DELAY_MAX = 1;
const EPS = 1e-9;
/** `disableOverride`: one instance per unit, none replaced. */
const MANY = 99;
/**
 * Each tick's sound on its enemy: S2's PlayAudio tinman_s_2[audio] (tinman_s_2[buff] ON_BUFF_TRIGGER, then the damage); S1's
 * tinman_s_1[dot] holds the signal tinman_s_1[audio], whose ON_BUFF_TRIGGER bank is the same sound with the same values.
 */
const TICK_SOUND = 'tinman:s2';

/**
 * One alchemy unit thrown at the point `at` (projectile_chr_tinman_s1 / _s2: PARACURVE 3 from her muzzle, following nobody —
 * `_projectileDestination` INPUT_VEC3_WITH_TILE_HEIGHT), acting for `dur` s from its reach (docs/rules/sim.md 「틴맨 연금 장판」).
 * While an enemy is inside (ground only, `_targetOptions`) it holds its own buff — tinman_s_1[creator] → [dot],
 * tinman_s_2[buff] → [damage][autochess] — whose 1 s timer runs from that enemy's entry: in this mode
 * `AssignRandomValueToBB` sets its `first_trigger_interval` to the battle random's Range(tinman_autochess_delay_min, _max)
 * (0 and 1 written over any value) as it starts, and the derived buff takes that blackboard (`Buff.Reset`). An enemy that
 * leaves loses it; coming back draws again. 凋敝魂灵 (tinman_t_2, `wither` > 1) and what `hold` / `allies` keep last exactly
 * while the unit stands inside (공식 클라에서 확인: AuraHitBehaviour, `_detachBuffsWhenTargetLeave`).
 * @param {Battle} battle @param {Unit} unit
 * @param {{ at: { x: number, y: number }, skill: 0 | 1, area: string, radius: number, dur: number, dmg: number, wither: number,
 *   hold?: (e: Unit) => void, regen?: number }} o `skill`: its index; `area`: the zone fx's name; `dmg`: each tick; `regen`: the allies' HP per second
 */
function alchemyUnit(battle, unit, { at, skill, area, radius, dur, dmg, wither, hold, regen = 0 }) {
  const n = unit.mem.tinZoneSeq = (unit.mem.tinZoneSeq ?? 0) + 1;
  unit.mem.tinZones = (unit.mem.tinZones ?? 0) + 1;   // (from the throw: alchemyOut)
  throwShot(battle, unit, unit.def?.shot?.skills?.[skill], at, { dur, key: `tinman:${n}`, zone: { radius, skill: area }, onReach(x, y, life) {
    // its REACH, and its STOP as it ends (docs/rules/audio.md 「스킬·재능 투사체 소리」)
    const sounds = { k: [`tinman:s${skill + 1}reach`, [`tinman:s${skill + 1}stop`, life]] };
    landedArea(battle, {
      dur,
      look: () => battle.foesInRadius(x, y, radius).filter((e) => !e.isFlying),
      enter: (e, f) => ({
        next: f * battle.dt + DELAY_MIN + (DELAY_MAX - DELAY_MIN) * battle.rng(),
        wither: wither > 1 ? battle.addBuff(e, { key: WITHER, refresh: 'independent', maxStacks: MANY, data: { mul: wither }, source: unit }) : null,
      }),
      stay(e, st, f) {
        if (hold) hold(e);
        if (f * battle.dt < st.next - EPS) return;
        st.next += 1;
        if (dmg > 0) battle.dealDamage(unit, e, { amount: dmg, type: 'arts', isSkill: true, sourceless: true, originalSource: true, showSource: true, tags: ['dot', 'zone'], k: TICK_SOUND });
      },
      leave(e, st) { if (st.wither) battle.removeBuff(e, st.wither); },
      stop() { unit.mem.tinZones = Math.max(0, (unit.mem.tinZones ?? 1) - 1); },
    });
    if (!(regen > 0)) return sounds;
    // allies: tinman_s_2[buff] gives one inside tinman_s_2[buff][ally], whose overrideEffectKey tinman_skill_02_heal_01 the
    // client draws ('tinman:zoneAlly', no mods: render/fxstatus.js KEY_FX)
    const regenKey = `tinman:zone:${unit.id}:${n}`;
    landedArea(battle, {
      dur,
      look: () => battle.alliesInRadius(x, y, radius, null).filter((a) => battle.allySelectable(a, unit)),
      enter: (a) => [
        battle.addBuff(a, { key: regenKey, source: unit, mods: { hpRegen: regen } }),
        battle.addBuff(a, { key: 'tinman:zoneAlly', refresh: 'independent', maxStacks: MANY, visible: true, source: unit }),
      ],
      stay() {},
      leave(a, buffs) { for (const b of buffs) if (b) battle.removeBuff(a, b); },
    });
    return sounds;
  } });
}

/**
 * 锡人 “大拉里” (chess_char_2_19, also 盟约's hidden tier-1 chess_char_1_16): throw an alchemy unit at the current
 * target — for projectile_delay_time s, ground enemies within projectile_range tiles take atk_scale × ATK arts per second,
 * allies there recover hp_recovery_per_sec_ratio × ATK per second. Elite: 凋敝魂灵 (skill@damage_scale: damage-over-
 * time taken by ground enemies inside a unit ×1.2) and the module's +sp_recovery_per_sec SP while a unit exists. Each
 * enemy inside takes the damage on its own 1 s timer from its entry, the first a random 0–1 s after it (alchemyUnit). The unit
 * flies there first and acts from its reach.
 * PRTS 锡人 技能2 备注: the unit caches her ATK at the cast, several can exist and their effects add up, and "生命恢复的
 * 提供方式为增加目标的“生命回复速度”属性，不受治疗加成和禁疗影响" — an hpRegen buff per unit on the allies inside it
 * (no heal: 无法被友方治疗 / 禁疗 units get it too), on while the ally stands in it. The unit's damage is 无来源 and
 * dodgeable: the official tinman_s_1 / tinman_s_2 deal it with NoSourceDamage MAGICAL, which cancels nothing on dodge
 * (`_ignoreCancelReasonMask` NONE) — her damage-dealt multipliers do not scale it, the kill and the stats stay hers.
 * @type {KitFn}
 */
function tinmanKit(bb, chess, def) {
  const dur = num(bb.projectile_delay_time, 10);
  // the unit's AuraHitBehaviour loads its circle from projectile_range (a fixed CircleRange: that radius as is, 1 without the key —
  // docs/rules/diy.md 「투사체 원의 반경」)
  const radius = num(bb.projectile_range, 1);
  const dmgScale = num(bb.atk_scale);
  const healRatio = num(bb.hp_recovery_per_sec_ratio);
  const wither = num(talentBb(chess, 1)['skill@damage_scale'], 1);
  const spBonus = num(moduleBb(chess).sp_recovery_per_sec);
  return {
    skills: {
      skchr_tinman_2: {
        kind: instantKind(def),
        // its ability group: HitEnemy while a ground enemy is in her own range as the cast starts, else HitTile — the tile
        // farthest straight ahead, taken then (flying enemies are no target). HitEnemy throws at that enemy while it
        // lives, else at another of her range, else where it was (thrownAt)
        onStart({ battle, unit, skill }) {
          const e = enemiesInGrid(battle, unit, null, { n: 1, groundOnly: true, own: true })[0];
          skill.castPick = e ? { enemy: e } : { tile: farthestForward(battle, unit, battle.ownRangeKeys(unit)) };
        },
        onStrike({ battle, unit, skill }) {
          const { enemy, tile } = /** @type {{ enemy?: Unit, tile?: { x: number, y: number } | null }} */ (skill.castPick ?? {});
          const at = enemy ? thrownAt(battle, unit, enemy) : tile;
          if (!at) return;
          const atk = unit.s.atk;
          alchemyUnit(battle, unit, { at: { x: at.x, y: at.y }, skill: 1, area: 'tinman', radius, dur, dmg: atk * dmgScale, wither, regen: atk * healRatio });
        },
      },
    },
    talents: [{ install(battle, unit) {
      if (wither > 1) {
        // "持续伤害" = damage over time only: 'dot'-tagged ticks and the per-second ticks of an apoptosis
        // burst — never instantaneous bursts (burn/neural bursts, skill/summon bursts are also tagged 'burst')
        once(battle, WITHER, () => battle.on('hit', (ctx) => {
          if (!ctx.target || ctx.target.side !== 'enemy') return;
          const tags = ctx.dmg.tags || [];
          if (!(tags.includes('dot') || tags.includes('apoptosis'))) return;
          const w = /** @type {BuffRec | null} */ (ctx.target.findBuff(WITHER));
          if (w) ctx.dmg.mul *= w.data?.mul ?? 1;   // tinman_t_2 ON_TAKE_DAMAGE: DamageScale
        }));
      }
      spTimeBonus(battle, unit, spBonus, () => alchemyOut(battle));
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
          // (a 'replace' cast: the ability is cast at the skill trigger's target as the attack starts, and onStart is its strike)
          onCastStart({ skill }) { skill.castPick = skill.aimTarget() ?? null; },
          onStart({ battle, unit, skill }) {
            const first = /** @type {Unit | null} */ (skill.castPick);
            const tgt = first ? thrownAt(battle, unit, first)
              : enemiesInGrid(battle, unit, null, { n: 1, groundOnly: true, own: true })[0] ?? enemiesInGrid(battle, unit, null, { n: 1 })[0];
            const at = tgt ? { x: tgt.x, y: tgt.y } : { x: unit.x + unit.fwd[1], y: unit.y + unit.fwd[0] };
            // 虚弱: tinman_s_1[dot] gives attr_down[atk][inf], which ends with it
            alchemyUnit(battle, unit, { at, skill: 0, area: 'tinman1', radius, dur, dmg: unit.s.atk * dmgScale, wither,
              hold: weak > 0 ? (e) => holdStatus(battle, e, 'weaken', unit, weak) : undefined });
          },
        },
      },
    };
  },
};
