// server/sim/content/kits/ops/op-archet.js — 空弦 (char_332_archet) kit, tier 3.
// Conventions of the tier-3 kits: ../shared/tier3.js; kit contract and rules: ../README.md.

import { canTargetEnemy } from '../../../targeting.js';
import { hypot } from '../../../detmath.js';
import {
  num, defOf, talentBb, moduleTalentBb, altSkills, instantKindOf, groundAspd, alive, fx, enemiesOn, isLeader, giveSp,
} from '../shared/tier3.js';
import { shotPath } from '../shared/tier1.js';
/** @import { KitFns, KitSpec, KitSkill } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

/** The unit's own profile damage multiplier on `target` (fastshot fly bonus …) for damage a kit deals itself. @param {Battle} battle @param {Unit} unit @param {Unit} target */
function profileMul(battle, unit, target) {
  const f = unit.profile?.dmgMul;
  const m = typeof f === 'function' ? f(battle, unit, target) : f;
  return typeof m === 'number' && Number.isFinite(m) ? m : 1;
}
/**
 * Targetable enemies around (x, y) as her arrows' NearestRangeSelector over a PhysicsRange circle of `r` tiles finds them,
 * nearest first, excluding `skip` (checked against the official client — docs/rules/sim.md 「투사체의 출발·도착 점」 키트가
 * 직접 쏘는 투사체): in the circle by a 2D physics overlap with their collider (foesInColliderRadius), ordered by the squared
 * distance of each one's map position to the point (spawn order breaks ties).
 * @param {Battle} battle @param {Unit} unit @param {number} x @param {number} y @param {number} r @param {Set<Unit> | null} [skip]
 */
function enemiesAround(battle, unit, x, y, r, skip = null) {
  const out = battle.foesInColliderRadius(x, y, r).filter((/** @type {Unit} */ e) => !(skip && skip.has(e)) && canTargetEnemy(unit, e, { canHitFly: true }));
  const d = (/** @type {Unit} */ e) => hypot(e.x - x, e.y - y);
  return out.sort((a, b) => d(a) - d(b) || (a.spawnSeq ?? a.id) - (b.spawnSeq ?? b.id));
}
/** 周围 (around a target) for 空弦's scatter / bounce arrows: the selector circle of projectile_chr_archet_s1 (S1's
 *  ScatteredProjectileHitBehaviour) and of projectile_chr_archet_s2 (S2's BounceHitBehaviour), r 1.5 with `_ignoreRangeScale`
 *  in both — official client. */
const AROUND_R = 1.5;
/** 空弦 S2: the hits on one enemy after the first come this far apart (projectile_chr_archet_s2's BounceHitBehaviour
 *  `_perDamageInterval` with `_bounceTimesAsDamageTimes`, no blackboard key in skchr_archet_2 — official client). */
const PURSUIT_HIT_IV = 0.15;
/** 空弦 S2's projectile: each of its hits carries it as the 'dmg' moment (its `_effectsWhenHit` per hit — official client). */
const S2_PROJECTILE = 'projectile_chr_archet_s2';

/** @type {KitFns} */
export default {
  // ---- 3_21 空弦 · 速射手 — S3 箭矢·暴风: ATK +, range +1, 3 hits × 2 targets; 兰登战术: attack-SP snipers +1 SP / 2.5 s;
  //      铁弦: one-hit shield at deployment, +7 SP when it breaks; 精锐 module MAR-Y: ASPD + with ground enemies in range
  //      S1 箭矢·散逸: next attack ×atk_scale + up to max_target−1 other enemies around the target × atk_scale_2;
  //      S2 箭矢·追猎 (charges): an arrow fired at once hits its target `times` times, then bounces to the nearest enemy
  //      around not hit yet with one hit fewer each bounce (5, 4, 3, 2, 1). 精锐 MAR-X: fly × (profession layer);
  //      ISW-A (集成战略 only): no range bonus here.
  char_332_archet: (bb, chess, def) => {
    const d = defOf(chess, def);
    const t0 = talentBb(d, 0), t1 = talentBb(d, 1);
    const mod = moduleTalentBb(chess);
    /** @type {KitSkill} */
    const skill = {
      kind: 'duration',
      mods: { atkPct: num(bb.atk) },
      attack: { hits: Math.max(1, Math.floor(num(bb['attack@times'], 1))) },
    };
    /** @type {Record<string, number>} */
    const tg = {};
    if (num(bb.ability_range_forward_extend) > 0) tg.rangeExtend = Math.round(bb.ability_range_forward_extend);
    if (num(bb['attack@max_target']) > 1) tg.maxTargets = Math.floor(bb['attack@max_target']);
    if (Object.keys(tg).length) skill.targeting = tg;
    // `moment`: the projectile whose `_effectsWhenHit` this hit makes (the 'dmg' moment, render/fx/kitofficial.js 'hit') — on a
    // cancelled hit too (a projectile's OnHitTarget runs its behaviours before the damage)
    const physHit = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {Unit} */ e, /** @type {number} */ scale, /** @type {string} */ tag, /** @type {string | null} */ moment = null) => battle.dealDamage(unit, e, { amount: unit.s.atk * scale * profileMul(battle, unit, e), type: 'phys', isSkill: true, tags: ['skill', tag], ...(moment ? { moment, momentOnVoid: true } : {}) });
    /** @type {KitSpec} */
    const kit = {
      skills: {
        skchr_archet_3: skill,
        ...altSkills(chess, d, bb, {
          skchr_archet_1: (s) => {
            const more = Math.max(0, Math.floor(num(s.bb.max_target, 4)) - 1);
            const sc2 = num(s.bb.atk_scale_2, 1);
            return {
              kind: instantKindOf(s),
              attack: {
                atkScale: num(s.bb.atk_scale, 1),
                onHit({ battle, unit, target, x, y }) {
                  // official (projectile_chr_archet_s1's ScatteredProjectileHitBehaviour on its reach — docs/rules/sim.md 「투사체의
                  // 출발·도착 점」 키트가 직접 쏘는 투사체): its selector takes the `max_target` nearest around the arrow's own spot as it
                  // reached (the target's hit point; its spot when the target is gone), and it scatters to those that are not its
                  // target, at most `max_target` − 1. Each scattered arrow (the S1 record's `scatter`: projectile_chr_archet_s1_2,
                  // EmitScatteredProjectile → BattleController.CreateProjectileFromProjectile) flies from that spot to the enemy's
                  // hit point at its own `_speed` and lands its atk_scale_2 hit there
                  if (!(more > 0)) return;
                  const shot = unit.def?.shot?.skills?.[0];
                  const at = target ? shotPath(unit, shot, target).ends.to : [0, 0];
                  const cx = (target ? target.x : x) + at[0], cy = (target ? target.y : y) + at[1];
                  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;
                  const others = enemiesAround(battle, unit, cx, cy, AROUND_R).slice(0, more + 1).filter((/** @type {Unit} */ e) => e !== target).slice(0, more);
                  if (!others.length) return;
                  // (the normalised shot keeps no `scatter`: the record as data/chess.json has it — tools/build-data.mjs opShot)
                  const scatter = /** @type {{ speed?: number } | undefined} */ (unit.def?.raw?.shot?.skills?.[0]?.scatter);
                  const speed = Number(scatter?.speed);
                  if (!(speed > 0)) throw new Error(`${unit.def?.charId ?? unit.id}: skchr_archet_1's shot has no \`scatter\` record (tools/local-extract/op_projectiles.py client_projectiles — docs/rules/sim.md 「투사체의 출발·도착 점」)`);
                  const from = { x: target ? target.x : x, y: target ? target.y : y };
                  for (const e of others) {
                    battle.addProjectile({
                      from, target: e, speed, ends: { from: at, to: shotPath(unit, shot, e).ends.to }, visual: 'arrow', source: unit, hitDead: true,
                      onHit: (/** @type {{ target: Unit | null }} */ { target: t }) => { if (t && t.alive) physHit(battle, unit, t, sc2, 'archetScatter'); },
                    });
                  }
                  // 'volley' { targets, from, speed }: the scattered arrows leave the enemy the arrow reached (`from`) at `speed`; the
                  // event's point is that enemy's (the client draws from it when its view is gone)
                  fx(battle, 'volley', unit, { targets: others.map((/** @type {Unit} */ e) => e.id), ...(target ? { from: target.id, speed, x: from.x, y: from.y } : {}), skill: 'archet_1' });
                },
              },
            };
          },
          skchr_archet_2: (s) => {
            const times = Math.max(1, Math.floor(num(s.bb.times, 5)));
            const sc = num(s.bb.atk_scale, 1);
            return {
              kind: instantKindOf(s),
              onStrike({ battle, unit, skill }) {   // (`_selectTargetTiming` 1)
                const first = enemiesOn(battle, unit, /** @type {number[]} */ (unit.rangeKeys), 1, unit.profile)[0];
                // (nobody in her range at the strike: the ability ends there, no arrow — skills.js strikeNoTarget)
                if (!first) { skill.strikeNoTarget(); return; }
                const seen = new Set();
                // 'volley' { targets, from?, speed? }: the arrow's flight for the client — from her, then on every bounce from the
                // enemy it left (`from`, at `speed`; projectile_chr_archet_s2 `_mainEffectToReplace` archet_skill_02_trail_02 after
                // the first reach). Checked against the official client (docs/rules/sim.md 「투사체의 출발·도착 점」 키트가 직접 쏘는 투사체):
                // the first leaves her muzzle for the enemy's hit point at the projectile's `_speed` (shot.skills[1]: shotPath); on
                // a reach its BounceHitBehaviour hits that enemy now and schedules the rest of its n hits PURSUIT_HIT_IV apart, then
                // at once turns it (BouncedAdvancedMovement.ChangeTraceTarget) from where it is — the hit point it reached — to the
                // next one's hit point at `_speedAfterFirstReach` (the record's `bounce`)
                const shot = unit.def?.shot?.skills?.[1];
                const bounce = Number(shot?.bounce);
                if (!(bounce > 0)) throw new Error(`${unit.def?.charId ?? unit.id}: skchr_archet_2's shot has no \`bounce\` speed (tools/local-extract/enemy_projectiles.py movement)`);
                const fire = (/** @type {{ x: number, y: number }} */ from, /** @type {Unit} */ target, /** @type {number} */ n, /** @type {{ speed: number, ends: { from: number[], to: number[] } }} */ path) => {
                  seen.add(target);
                  battle.addProjectile({
                    from, target, speed: path.speed, ends: path.ends, visual: 'arrow', source: unit, hitDead: true,
                    onHit: (/** @type {{ target: Unit | null, x: number, y: number }} */ { target: t, x, y }) => {
                      if (t && t.alive) {
                        physHit(battle, unit, t, sc, 'archetPursuit', S2_PROJECTILE);
                        for (let i = 1; i < n; i++) battle.after(i * PURSUIT_HIT_IV, () => { if (t.alive) physHit(battle, unit, t, sc, 'archetPursuit', S2_PROJECTILE); });
                      }
                      if (n <= 1) return;
                      const next = enemiesAround(battle, unit, x, y, AROUND_R, seen)[0];
                      if (!next) return;
                      // from the hit point it reached (that enemy's, as the shot at it aimed) to the next one's
                      const ends = { from: shotPath(unit, shot, target).ends.to, to: shotPath(unit, shot, next).ends.to };
                      fire({ x, y }, next, n - 1, { speed: bounce, ends });
                      fx(battle, 'volley', unit, { targets: [next.id], from: target.id, speed: bounce, skill: 'archet_2' });
                    },
                  });
                };
                const path = shotPath(unit, shot, first);
                fire(unit, first, times, path);
                fx(battle, 'volley', unit, { targets: [first.id], skill: 'archet_2', flight: path.flight });
              },
            };
          },
        }),
      },
      talents: [
        { install(battle, unit) { // 兰登战术
          unit.mem.archetTactics = true;
          battle.every(num(t0.interval, 2.5), () => {
            if (!alive(unit) || !isLeader(battle, unit, 'archetTactics')) return;
            for (const a of battle.allies(unit.ownerId)) {
              if (a.kind === 'op' && a.def?.profession === 'SNIPER' && a.skill?.spType === 'attack') giveSp(a, num(t0.sp, 1), 'talent');
            }
          }, { owner: unit });
        } },
        { install(battle, unit) { // 铁弦
          battle.on('deploy', (ctx) => {
            if (ctx.unit !== unit) return;
            battle.addBuff(unit, {
              key: 'talent:archet_shield', shieldHits: 1, visible: true,
              onRemove: ({ unit: u, buff }) => {
                if (buff.shieldHits > 0 || !u.alive) return;
                giveSp(u, num(t1.sp), 'talent');
                fx(battle, 'shieldBreak', u);
              },
            });
            fx(battle, 'shield', unit);
          }, { owner: unit });
        } },
      ],
    };
    if (mod && num(mod.attack_speed) > 0) kit.install = groundAspd('trait:archet_ground', num(mod.attack_speed));
    return kit;
  },
};
