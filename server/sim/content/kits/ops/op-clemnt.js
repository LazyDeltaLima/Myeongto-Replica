// 克莱门莎 (char_4231_clemnt), 本源近卫. Official CN tables 2026-10-08 (client 2.7.81),
// PRTS 克莱门莎, 2026-10-09: all skills at ranks 4/7 and both potential-sensitive talents.
// https://prts.wiki/w/克莱门莎 . No module was released with her.
// PRTS still marks several launch-day details unknown: [ASSUMED] carriage's unresolved 放逐 combination =
// cannot walk/attack/be blocked, but remains damageable;
// its boundary clearance 0.4, carriage updates once per sim tick, vortex ends with the skill.
// (S3 is the official client's since 2026-10-29: the bombardment timing SHELL_FIRST, the stop when she leaves shellsStop, and
// launched shells surviving the skill's end — only a FinishManagedProjectiles node ends her shells, and S2's carriage alone has one.)
// These pending confirmations are listed in docs/rules/diy.md 「선발 추가 3명 (2026-10-11)」; keep each assumption local to this kit.

import { num, talentBb, skillRec, up } from '../shared/tier1.js';
import { canTargetEnemy } from '../../../targeting.js';
import { bodyInRange, hitRect } from '../../../body.js';
import { dirVec } from '../../../dir.js';
import { COLS, TICK } from '../../../constants.js';
import { pulseTurns } from '../../../projectiles.js';
import { hasHp } from '../../../damage.js';
/** @import { KitFns, KitChess } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { SkillCtx, SkillRuntime } from '../../../skills.js' */
/** @import { Scheduled } from '../../../battle/hooks.js' */

const S1 = 'skchr_clemnt_1', S2 = 'skchr_clemnt_2', S3 = 'skchr_clemnt_3';
const GROUND = Object.freeze({ canHitFly: false, groundOnly: true });
const AIR = Object.freeze({ canHitFly: true });
const SPEED = 2, DISTANCE = 3, CATCH_HALF = 0.55, VORTEX_RADIUS = 1.5;
const SPLASH_RADIUS = 1.1; // PRTS 2026-10-10: collision test (foesInColliderRadius); four secondary targets take 100% ATK.
// S3's shell (CN client clemnt_s3[emit_projectile] → projectile_chr_clemnt_s3): it reaches at once (`_immediatelyReach`), and
// its SelectorHitBehaviour's timer waits its first period (`_waitFirstPeriod`, `_interval` 1, `_firstPeriod` unset) — hits 1 s
// after it reached (the step after it is fired), then every 1 s, `audio_trigger_cnt` (3) times (`_limitedHitTimesBbKey`): in
// its turns 31, 62 and 93 (projectiles.js pulseTurns). Until 2026-10-29 0.5 s [ASSUMED].
const SHELL_PULSE = pulseTurns(1, 1, 1);
const SHELL_FIRST = SHELL_PULSE.first * TICK, SHELL_GAP = SHELL_PULSE.gap * TICK;
// The shell stops when its source is no longer valid (projectile_chr_clemnt_s3 `_stopWhenSourceInvalid`): her knock-out or
// withdrawal ends the hits still due (and `_clearReachedEffectWhenStop` clears its reach effect, the render's 'die').
/** @param {Unit} unit */
const shellsStop = (unit) => { for (const s of unit.mem.clemntShells ?? []) s.cancel(); unit.mem.clemntShells = []; };
const CAST = 'clemnt:cast', CARRY = 'clemnt:carry:';
/** @param {KitChess} raw @param {string} id */
const skillBb = (raw, id) => skillRec(raw, id)?.bb ?? {};
/** @param {Unit} u */
const tile = (u) => [Math.round(u.y), Math.round(u.x)];
/** @param {Unit} e */
const immunity = (e) => e.def?.raw?.stats?.otherImmunities ?? [];
// No current mode enemy has the three named teleport immunities. Also honour explicit normalized flags for custom data.
// A giant boss (`def.giantBoss`) is never carried, as 余 S2 / 黍 S3 never move one [ASSUMED, CN-only: the cabin's own mover exists in the
// CN client only, so its giant boss test is not read; every giant boss but 假想敌：管 (自缚) weighs 9+ anyway] — docs/rules/sim.md 「거대 보스」.
/** @param {Unit} e */
const cannotCarry = (e) => e.s.flags.selfBound || e.def?.giantBoss || e.def?.immune?.has('exile') || e.def?.immune?.has('teleport')
  || immunity(e).some((/** @type {unknown} */ s) => /teleport|transmit|exile/i.test(String(s)));

/**
 * S2's cabin (`unit.mem.clemntCabin`, startCabin): where it is and came from, its heading, the way it goes and has gone,
 * the mass it still takes, its passengers, stopped (the vortex), the vortex's 1 s clock, the full-mass effect shown.
 * @typedef {{ x: number, y: number, ox: number, oy: number, dr: number, dc: number, distance: number, moved: number,
 *   mass: number, passengers: Unit[], stopped: boolean, tick: number, full?: boolean }} ClemntCabin
 */

/** Cabin's 1.1 × 1.1 collision square; huge bodies use the engine hit rectangle. @param {Unit} e @param {number} x @param {number} y */
function touches(e, x, y) {
  const r = hitRect(e);
  return r ? r.x1 >= x - CATCH_HALF && r.x0 <= x + CATCH_HALF && r.y1 >= y - CATCH_HALF && r.y0 <= y + CATCH_HALF
    : Math.abs(e.x - x) <= CATCH_HALF + 1e-9 && Math.abs(e.y - y) <= CATCH_HALF + 1e-9;
}

/** @type {KitFns} */
export default {
  char_4231_clemnt: (bb, raw) => {
    const t0 = talentBb(raw, 0), t1 = talentBb(raw, 1);
    const b1 = skillBb(raw, S1), b2 = skillBb(raw, S2), b3 = skillBb(raw, S3);
    /** @param {SkillCtx} ctx @param {number} ratio */
    const rider = ({ battle, unit, target, dealt }, ratio) => {
      if (dealt > 0 && hasHp(target)) battle.dealDamage(unit, target, {
        amount: dealt * ratio, type: 'element', element: 'erosion', isSkill: true, tags: ['skill', 'clemnt:rider'],
      });
    };
    /** @param {Battle} battle @param {Unit} unit */
    const freePassengers = (battle, unit) => {
      const c = unit.mem.clemntCabin;
      if (c) for (const e of c.passengers) battle.removeBuff(e, CARRY + unit.id);
      battle.removeBuff(unit, CAST);
    };
    /** @param {Battle} battle @param {Unit} unit @param {ClemntCabin} c */
    const finishCabin = (battle, unit, c) => {
      if (c.stopped) return;
      c.stopped = true;
      freePassengers(battle, unit);
      // PRTS: vortex at the cabin's actual stopping position, radius 1.5, can hit air.
      c.tick = 0;
      battle.fx('tide', { x: c.x, y: c.y, r: VORTEX_RADIUS, dur: /** @type {SkillRuntime} */ (unit.skill).timeLeft, id: unit.id, k: 'clemnt:s2tide' });
    };
    /** @param {Battle} battle @param {Unit} unit */
    const startCabin = (battle, unit) => {
      const [dr, dc] = dirVec(unit.dir), [r, col] = tile(unit);
      let distance = DISTANCE;
      for (let d = 1; d <= DISTANCE + 1; d++) {
        const rr = r + dr * d, cc = col + dc * d, t = battle.grid.tile(rr, cc);
        if (!battle.grid.groundPassable(rr, cc) || t.height === 'HIGH' || t.key === 'tile_hole') {
          // [ASSUMED] PRTS's provisional rule: stop 0.4 tiles before the impassable edge.
          distance = Math.min(distance, Math.max(0, d - 0.5 - 0.4)); break;
        }
      }
      /** @type {ClemntCabin} */
      const c = unit.mem.clemntCabin = { x: col, y: r, ox: col, oy: r, dr, dc, distance, moved: 0,
        mass: num(b2['attack@max_passenger_mass'], 8), passengers: [], stopped: false, tick: 0 };
      battle.addBuff(unit, { key: CAST, duration: 10, flags: { disarm: true }, tags: ['skill'] });
      battle.fx('anchor', { x: col + dc * distance, y: r + dr * distance, fromX: col, fromY: r, id: unit.id, dur: distance / SPEED, k: 'clemnt:s2cab' });
      if (distance <= 1e-9) finishCabin(battle, unit, c);
    };
    /** @param {Battle} battle @param {Unit} unit @param {number} dt */
    const tickCabin = (battle, unit, dt) => {
      const c = unit.mem.clemntCabin;
      if (!c || !up(unit)) return;
      if (!c.stopped) {
        c.moved = Math.min(c.distance, c.moved + SPEED * dt);
        c.x = c.ox + c.dc * c.moved; c.y = c.oy + c.dr * c.moved;
        // Release before either boarding limit is checked: invalid riders occupy neither a slot
        // nor weight. Return their current weight, including modifiers applied during the ride.
        for (let i = c.passengers.length - 1; i >= 0; i--) {
          const e = c.passengers[i], [er, ec] = tile(e);
          if (!e.alive || e.hidden || cannotCarry(e)
            || !battle.grid.findPath(er, ec, Math.round(c.y), Math.round(c.x))) {
            battle.removeBuff(e, CARRY + unit.id);
            c.passengers.splice(i, 1);
            c.mass += e.weight;
          }
        }
        const cap = num(b2['attack@max_passenger_cnt'], 15);
        for (const e of battle.enemies) {
          if (c.passengers.length >= cap) break;
          if (!e.alive || !e.deployed || e.hidden || e.isFlying || cannotCarry(e) || c.passengers.includes(e)
            || e.weight > c.mass + 1e-9 || !touches(e, c.x, c.y)) continue;
          const [er, ec] = tile(e);
          if (!battle.grid.findPath(er, ec, Math.round(c.y), Math.round(c.x))) continue;
          c.mass -= e.weight;
          c.passengers.push(e);
          battle._unblock(e);
          // [ASSUMED] PRTS has not yet resolved every status in 放逐; no invulnerability or hide is invented.
          battle.addBuff(e, { key: CARRY + unit.id, flags: { noMove: true, disarm: true, unblockable: true }, source: unit, tags: ['skill'] });
          // clemnt_s2[sync_passenger_info]: the boarded mass reaching max_passenger_mass ends [mass_not_full_effect] and
          // puts [mass_full_effect] on her (render: clemnt_skill_02_mark_01 → _mark_02) — once a carriage
          if (!c.full && c.mass <= 1e-9) { c.full = true; battle.fx('cabinFull', { x: c.x, y: c.y, id: unit.id }); }
        }
        for (const e of c.passengers) {
          if (!e.findBuff(CARRY + unit.id)) continue;
          const fromX = e.x, fromY = e.y;
          e.x = c.x; e.y = c.y;
          if (e.route) e.route.pts = null;
          battle.fx('teleport', { x: e.x, y: e.y, fromX, fromY, id: e.id, src: unit.id });
        }
        if (c.moved >= c.distance - 1e-9) finishCabin(battle, unit, c);
        return;
      }
      const foes = battle.enemiesInRadius(c.x, c.y, VORTEX_RADIUS).filter((e) => canTargetEnemy(unit, e, AIR));
      for (const e of foes) battle.addBuff(e, { key: `clemnt:vortex:${unit.id}`, duration: 0.1,
        mods: { moveMul: 1 + num(b2['attack@move_speed'], -0.7) }, source: unit, tags: ['skill'] });
      c.tick += dt;
      if (c.tick < 1 - 1e-9) return;
      c.tick -= 1;
      for (const e of foes) {
        battle.dealDamage(unit, e, { amount: num(b2['attack@water_element'], 200), type: 'element',
          element: 'erosion', isSkill: true, canDodge: false, tags: ['skill', 'dot', 'clemnt:vortex:erosion'] });
        if (hasHp(e)) battle.dealDamage(unit, e, { amount: unit.s.atk * num(b2['attack@physical_atk_scale']),
          type: 'phys', canDodge: false, isSkill: true, tags: ['skill', 'dot', 'clemnt:vortex'] });
      }
    };
    /** @param {Battle} battle @param {Unit} unit @param {Unit} e @param {{ marks: Map<Unit, number>, tiles: Map<number, number> }} m @param {SkillRuntime} skill */
    const bombard = (battle, unit, e, m, skill) => {
      const [r, c] = tile(e), key = r * COLS + c;
      if ((m.tiles.get(key) ?? -1) > battle.time) return false;
      m.tiles.set(key, battle.time + num(b3.projectile_life_time, 5));
      const keys = new Set([[r, c], [r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]].map(([rr, cc]) => rr * COLS + cc));
      const atk = unit.s.atk;
      const hits = Math.max(1, Math.floor(num(b3.audio_trigger_cnt, 3)));
      // `n` the shell's hits (public/js/audio.js sounds its fall 0.5 s before each)
      battle.fx('lock', { x: c, y: r, id: e.id, src: unit.id, dur: SHELL_FIRST, n: hits, k: 'clemnt:s3reach' }); // its falls: audio.js
      const shells = unit.mem.clemntShells = (unit.mem.clemntShells ?? []).filter((/** @type {Scheduled} */ s) => !s.cancelled && s.due > battle.time);
      for (let n = 0; n < hits; n++) shells.push(battle.after(SHELL_FIRST + n * SHELL_GAP, () => {
        battle.fx('blast', { x: c, y: r, r: 1.5, id: unit.id, k: 'clemnt:s3hit' });
        for (const t of battle.enemies) {
          // the 0.1 collider (CN client projectile_chr_clemnt_s3: a selector on an "x-5" box range)
          if (!canTargetEnemy(unit, t, GROUND) || !bodyInRange(t, keys)) continue;
          battle.dealDamage(unit, t, { amount: atk * num(b3.s3_atk_scale), type: 'phys', canDodge: false,
            isSkill: true, tags: ['skill', 'clemnt:bomb'], k: [] });
          if (hasHp(t)) battle.dealDamage(unit, t, { amount: atk * num(b3.ep_damage_scale), type: 'elemental', element: 'erosion',
            canDodge: false, isSkill: true, tags: ['skill', 'clemnt:bomb'], k: [] });
        }
      }, { owner: unit, holdsBattle: true }));
      skill.ammoLeft--;
      battle.emit('ammoUsed', { unit, left: skill.ammoLeft, skill });
      return true;
    };
    return {
      skills: {
        [S1]: { kind: 'instant', attack: { atkScale: num(b1.atk_scale, 1),
          onHit(c) { rider(c, num(b1.ep_damage_ratio)); } } },
        [S2]: {
          kind: 'duration', mods: { aspd: num(b2.attack_speed) },
          targeting: { rangeGrid: skillRec(raw, S2)?.rangeGrid },
          attack: { atkScale: num(b2['attack@aoe_atk_scale'], 1), groundOnly: true,
            onEachHit({ battle, unit, target, kind, attackId }) {
              if (kind !== 'main' || !target) return;
              // Main victim plus at most four neighbours, never every unit in the radius.
              // [ASSUMED] Ties among splash victims follow the engine's stable spawn order.
              const near = battle.foesInColliderRadius(target.x, target.y, SPLASH_RADIUS)
                .filter((e) => e !== target && canTargetEnemy(unit, e, GROUND))
                .slice(0, Math.max(0, num(b2['attack@max_target'], 5) - 1));
              for (const e of near) battle.dealDamage(unit, e, {
                amount: unit.s.atk * unit.s.atkScaleMul, type: 'phys',
                isAttack: true, byAttack: true, isSplash: true, isSkill: true, attackId, tags: ['skill', 'clemnt:splash'],   // (the S2 mode's attack)
              });
            } },
          onStart({ battle, unit }) { startCabin(battle, unit); },
          onTick({ battle, unit, dt }) { tickCabin(battle, unit, dt); },
          onEnd({ battle, unit }) { freePassengers(battle, unit); unit.mem.clemntCabin = null; },
        },
        [S3]: {
          kind: 'ammo', ammo: num(b3.trigger_time, 10),
          targeting: { rangeGrid: skillRec(raw, S3)?.rangeGrid, maxTargets: num(b3['attack@max_target'], 3) },
          attack: { atkScale: num(b3['attack@atk_scale'], 1), onHit(c) { rider(c, num(b3['attack@ep_damage_ratio'])); } },
          onAttack(c) { c.noAmmo = true; },
          onStart({ unit }) { unit.mem.clemntBombs = { marks: new Map(), tiles: new Map() }; },
          onTick({ battle, unit, skill }) {
            const m = unit.mem.clemntBombs;
            if (!m || !unit.canAct) return;
            const choices = [];
            for (const [e, until] of m.marks) {
              if (until < battle.time - 1e-9 || !e.alive || e.hidden) { m.marks.delete(e); continue; }
              if (canTargetEnemy(unit, e, GROUND)) choices.push(e);
            }
            /** @param {Unit} e */
            const dist2 = (e) => { const dx = e.x - unit.x, dy = e.y - unit.y; return dx * dx + dy * dy; };
            choices.sort((a, b) => dist2(a) - dist2(b) || a.spawnSeq - b.spawnSeq);
            for (const e of choices) if (bombard(battle, unit, e, m, skill)) { m.marks.delete(e); break; }
            if (skill.ammoLeft <= 0) skill.end('ammo');
          },
          onEnd({ unit }) { unit.mem.clemntBombs = null; },
        },
      },
      talents: [
        { install(battle, unit) { // 生死定夺: ATK scale BEFORE DEF, per physical damage instance.
          battle.on('hit', ({ source, target, dmg }) => {
            if (source !== unit || dmg.type !== 'phys' || dmg.noCalc || !target || target.side !== 'enemy') return;
            const chance = target.s.def < target.base.def ? num(t0.prob_special) : num(t0.prob_normal);
            if (battle.rng() < chance) {
              dmg.amount *= num(t0.t1_atk_scale, 1);
              // clemnt_t1[dice_damage] ON_AFTER_OUTPUT_DAMAGE: its effect on the target (render: the 'dmg' 9th field)
              // and its PlayAudio clemnt_t1_power_attack_audio
              dmg.moment ||= 'clemnt_t1[dice_damage]';
              dmg.voidK = dmg.k;   // a cancelled hit has no ON_AFTER_OUTPUT_DAMAGE
              dmg.k = 'clemnt:t1';
            }
          }, { owner: unit, calc: true }); // clemnt_t1[dice_damage] ON_CALCULATE_DAMAGE
        } },
        { install(battle, unit) { // 习得性防御: source tile in forward half-plane, plus every enemy she blocks.
          battle.on('hit', ({ source, target, dmg }) => {
            if (target !== unit || !source || (dmg.type !== 'phys' && dmg.type !== 'arts')) return;
            const [dr, dc] = dirVec(unit.dir), [r, c] = tile(source);
            if (source.blockedBy !== unit && (r - unit.tileR) * dr + (c - unit.tileC) * dc < 0) return;
            const sea = source.def?.tags?.includes('seamonster');
            dmg.mul *= 1 - num(sea ? t1.damage_resistance_seamonster : t1.damage_resistance_normal);
          }, { owner: unit });
        } },
      ],
      install(battle, unit) {
        // S2's auto-cast is the data's: the client's basic strategy on its rangeId, a selectable enemy there, ground or air
        // (docs/rules/sim.md 「스킬 범위 발동」) — upstream's extra air trigger range on the grown grid (#467) is not taken.
        battle.on('elementBurst', ({ target, element }) => {
          if (element !== 'erosion' || !up(unit) || !unit.skill?.active || unit.skill.id !== S3
            || !canTargetEnemy(unit, target, GROUND)) return;
          unit.mem.clemntBombs?.marks.set(target, battle.time + num(b3.ep_break_duration, 1));
        }, { owner: unit });
        battle.on('death', ({ unit: u }) => { if (u === unit) shellsStop(unit); }, { owner: unit });
      },
    };
  },
};
