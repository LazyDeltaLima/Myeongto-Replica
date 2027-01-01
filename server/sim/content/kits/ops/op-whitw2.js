// server/sim/content/kits/ops/op-whitw2.js — 荒芜拉普兰德 (char_1038_whitw2) kit, tier 6.
// Conventions of the tier-6 kits: ../shared/tier6.js; kit contract and rules: ../README.md.

import { canTargetEnemy, staysStill } from '../../../targeting.js';
import { rotateOffset } from '../../../dir.js';
import { bodyDist } from '../../../body.js';
import { num, tbb, hasPower, ANY, selectedSkill, skillGridOf, bstate, aura } from '../shared/tier6.js';
import { hypot, sin, cos, atan2 } from '../../../detmath.js';
import { TICK } from '../../../constants.js';
import { stopSteps } from '../../../projectiles.js';
import { restoreTime, restoreLeft, droneOut, droneWaits, dronePeriod, droneTurn, funnelHitScale, funnelStopRamp } from '../shared/funnel.js';
import { onDamagedOrVoid } from '../shared/tier1.js';
/** @import { KitFns, KitFn, KitSkill } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/**
 * An S3 drone (unit.mem.drones): position, heading, speed, phase, target, attack clock and funnel ramp, orbit centre.
 * @typedef {{ x: number, y: number, hx: number, hy: number, v: number, age: number, phase: string, t: Unit | null,
 *   cd: number, rampId: Unit['id'] | null, ramp: number, orbit: { cx: number, cy: number } | null }} Whitw2Drone
 * @typedef {(e: Unit | null | undefined) => unknown} DroneOk
 */

// ------------------------------------------------------------------------------------------------------------------
// 荒芜拉普兰德 chess_char_6_18 (驭械术师) — S3 终幕·浩劫; 头狼; 叙拉古的荣幸

/**
 * S3 终幕·浩劫's drone flight — PRTS 荒芜拉普兰德 S3 备注 "技能流程": ① for `attack@times` (1.3) s after the cast, or after
 * a drone is added ("补充浮游单元"), the drones spread evenly outward from her, one along her facing ("散开的方向始终包括
 * 自身的朝向"): 初速度 0.1, 加速度 1.9, 最大速度 2.0 — [ASSUMED] after an addition (头狼 stage 3 mid-skill) only the added
 * drone spreads, along her facing, while the others carry on; ② then each picks the target nearest to itself, ties
 * nearest to her ("距离自身最近>距离本体最近"), anywhere on the field, and flies at it: 初速度 2.0, 加速度 1.0, 最大速度
 * 4.0, restarting at 2.0 whenever its target leaves or turns unselectable on the way; ③ once there it stays on the target
 * and attacks it like a normal drone ("此状态下的攻击行为同正常浮游单元"); when that target leaves / turns unselectable it
 * reappears at a random point of the 1.5-side square around it and picks again (②). With no selectable target it circles
 * (radius 0.9, 1.0 tiles/s, counter-clockwise) with its heading as the tangent, the circle on its left. Speeds in tiles/s.
 */
const WHITW2_SPREAD = Object.freeze({ v0: 0.1, acc: 1.9, max: 2 });
const WHITW2_CHASE = Object.freeze({ v0: 2, acc: 1, max: 4 });
const WHITW2_REAPPEAR_SIDE = 1.5;
const WHITW2_ORBIT = Object.freeze({ r: 0.9, v: 1 });
/**
 * 2026-10-29: the S3 'drones' fx's `k` — each released wolf's cruise projectile BORN (`n` of them, one at least), every one
 * played (public/js/audio.js kitKeys).
 * @param {number} n
 */
const wolvesBorn = (n) => Array.from({ length: Math.max(1, n) }, () => 'whitw2:s3born');

/**
 * A drone S1 / S2 releases (one funnel ability): `lock` its target while out with its hit timer (shared/funnel.js
 * DroneTimer), `rest` its restoring time left after a stop; S2's: `cast` the target its ability took and is yet to fire at,
 * `due` the time it fires at the latest, which is also when its ability is over at the earliest.
 * @typedef {{ i: number, lock: Unit | null, at: number, cd: number, period: number, rest: number, cast: Unit | null, due: number }} FreeDrone
 */
export const FREE_TAG = 'whitw2:drone';

/** @type {KitFn} */
function whitw2(bb, chess, def) {
  const t0 = tbb(def, 0), t1 = tbb(def, 1);
  const sid = selectedSkill(chess, def);
  const spreadTime = Math.max(0, num(bb['attack@times'], 1.3)), R = num(bb['attack@range_radius'], 0.9);
  const dmgScale = num(bb['attack@magic_atk_scale'], 1), fear = num(bb['attack@fear']), slow = num(bb['attack@move_speed']);
  const skillGridW = skillGridOf(def);

  // ---- S3 drones (virtual: positions in unit.mem.drones, fx events for the client) --------------------------------
  const droneCount = (/** @type {Unit} */ unit) => 1 + Math.floor(num(bb['attack@cnt'])) + ((unit.mem.wolfStage || 0) >= 3 ? 1 : 0);
  // ① `k` drones leave her evenly spread, the first along her facing (row 0 is the bottom row: angles in the (col, row)
  // plane, counter-clockwise)
  /** @param {Unit} unit @param {number} k */
  const releaseDrones = (unit, k) => {
    const a0 = atan2(unit.fwd[0], unit.fwd[1]);
    for (let i = 0; i < k; i++) {
      const a = a0 + (2 * Math.PI * i) / k;
      unit.mem.drones.push({ x: unit.x, y: unit.y, hx: cos(a), hy: sin(a), v: WHITW2_SPREAD.v0, age: 0, phase: 'spread', t: null, cd: 0, rampId: null, ramp: 0, orbit: null });
    }
  };
  // speed v → v + acc·dt (capped); the distance covered at the mean of the two (exact under constant acceleration)
  /** @param {Whitw2Drone} d @param {{ acc: number, max: number }} lim @param {number} dt */
  const accelerate = (d, lim, dt) => { const v1 = Math.min(lim.max, d.v + lim.acc * dt), s = ((d.v + v1) / 2) * dt; d.v = v1; return s; };
  // (2026-10-24) a drone's target for its marks (render/fx/kitofficial.js 'whitw2Drones'): [id, 0] while it chases it (the
  // ability's `_traceTargetBuff`), [id, 1] once it holds it (the projectile's attached buff), else null
  const markOf = (/** @type {Whitw2Drone} */ d) => (d.t && (d.phase === 'chase' || d.phase === 'lock') ? [d.t.id, d.phase === 'lock' ? 1 : 0] : null);
  // ② the selectable enemy nearest to the drone, ties broken by the one nearest to her. [ASSUMED] distances are measured
  // to every enemy's position (a huge enemy's centre, its 判定中心) — the owner's decision of 2026-10-04: the centre, so
  // leader rounds stay close to 0.1.1; the sim's general convention for operator-side distance picks, the hit rectangle
  // (body.js bodyDist: targeting.js sortEnemyTargets 'nearest', 空弦's enemiesAround, 异客 / 溯光星源's chains), was
  // considered — it made a huge leader (胄, 管) the nearest enemy of every drone around it (DESIGN §22.9)
  /** @param {Battle} battle @param {Unit} unit @param {Whitw2Drone} d @param {DroneOk} ok */
  const pickTarget = (battle, unit, d, ok) => {
    let best = null, bd = Infinity, bh = Infinity;
    for (const e of battle.enemies) {
      if (!ok(e)) continue;
      const de = hypot(e.x - d.x, e.y - d.y), dh = hypot(e.x - unit.x, e.y - unit.y);
      if (de < bd - 1e-9 || (de <= bd + 1e-9 && dh < bh - 1e-9)) { best = e; bd = de; bh = dh; }
    }
    return best;
  };
  // nothing selectable: circle counter-clockwise on its left, its heading the tangent
  /** @param {Whitw2Drone} d @param {number} dt */
  const circle = (d, dt) => {
    const { r, v } = WHITW2_ORBIT;
    if (!d.orbit) d.orbit = { cx: d.x - d.hy * r, cy: d.y + d.hx * r };
    const a = atan2(d.y - d.orbit.cy, d.x - d.orbit.cx) + (v / r) * dt;
    d.x = d.orbit.cx + r * cos(a); d.y = d.orbit.cy + r * sin(a);
    d.hx = -sin(a); d.hy = cos(a);
  };
  // one tick of one drone: spread → (pick) → chase → on the target, attacking like a normal drone. [ASSUMED] its attack
  // clock runs all the time (one attack per interval of hers at most, whatever it chased in between) and its first hit
  // lands as it arrives when the clock is ready; [ASSUMED] a drone on a target sits at its position (a huge enemy's
  // centre, its 判定中心), and it reaches a huge enemy when it touches the hit rectangle. [ASSUMED] the turn rate (PRTS
  // 转向速度 1/6 per frame = attack@projectile_turn_speed × 1/30 s) is not modelled: a chasing drone heads straight at
  // its target. [ASSUMED] the fear's source is her (the enemy flees from her, not from the drone).
  /** @param {Battle} battle @param {Unit} unit @param {Whitw2Drone} d @param {number} dt @param {DroneOk} ok */
  const flyDrone = (battle, unit, d, dt, ok) => {
    d.cd = Math.max(0, d.cd - dt);
    if (d.phase === 'spread') {
      const s = accelerate(d, WHITW2_SPREAD, dt);
      d.x += d.hx * s; d.y += d.hy * s;
      d.age += dt;
      if (d.age + 1e-9 < spreadTime) return;
      d.phase = 'seek';
    }
    if (d.phase === 'lock' && !ok(d.t)) {
      // ③ its target left / is no longer selectable: it reappears at a random point of the square around that spot (the
      // draw taken in her facing-RIGHT frame, so a battle turned with her direction plays the same)
      const h = WHITW2_REAPPEAR_SIDE / 2;
      const [ar, ac] = rotateOffset(battle.rng.range(-h, h), battle.rng.range(-h, h), unit.dir);
      d.x = /** @type {Unit} */ (d.t).x + ac;
      d.y = /** @type {Unit} */ (d.t).y + ar;
      d.t = null; d.phase = 'seek';
    } else if (d.phase === 'chase' && !ok(d.t)) { d.t = null; d.phase = 'seek'; }
    if (d.phase === 'seek') {
      const t = pickTarget(battle, unit, d, ok);
      if (!t) { circle(d, dt); return; }
      d.t = t; d.phase = 'chase'; d.v = WHITW2_CHASE.v0; d.orbit = null;
      // PRTS: the red wolf-eye mark over the target; its sound (`k`, 2026-10-29) whitw2_find_target_mark's show effect
      battle.fx('droneLock', { x: t.x, y: t.y, id: t.id, src: unit.id, k: 'whitw2:mark' });
    }
    const t = /** @type {Unit} */ (d.t);   // (a drone without one returned above)
    if (d.phase === 'chase') {
      const s = accelerate(d, WHITW2_CHASE, dt);
      if (bodyDist(t, d.x, d.y) > s + 1e-9) {
        const dx = t.x - d.x, dy = t.y - d.y, L = hypot(dx, dy);
        if (L > 1e-9) { d.hx = dx / L; d.hy = dy / L; }
        d.x += d.hx * s; d.y += d.hy * s;
        return;
      }
      d.phase = 'lock'; // reached: "追上时使目标恐惧…并锁定其攻击"
      if (fear > 0) battle.applyStatus(t, 'fear', { duration: fear, source: unit });
    }
    d.x = t.x; d.y = t.y;
    if (d.cd > 1e-9 || !ok(t) || !unit.alive) return; // (the fear's hooks could have knocked her out)
    d.cd = unit.s.interval;
    const f = unit.profile?.funnel || { init: 0.2, delta: 0.15, max: 1.1 };
    d.ramp = d.rampId === t.id ? Math.min(f.max, d.ramp + f.delta) : f.init;
    d.rampId = t.id;
    // `lock`: a strike of a locked drone (the client's attached projectile …_funnel_s3_<n>_attach; the 1 s pulse of a
    // drone still roaming below is its cruise projectile) — `k` the attached projectile's HIT (2026-10-29)
    battle.fx('drone', { x: d.x, y: d.y, id: unit.id, lock: 1, k: 'whitw2:s3lock' });
    battle.dealDamage(unit, t, { amount: unit.s.atk * unit.s.atkScaleMul * d.ramp, type: 'arts', tags: ['droneAttack'], k: [] });
  };

  const selectable = (/** @type {Unit} */ unit, /** @type {Unit | null | undefined} */ e) => !!e && e.alive && !e.hidden && canTargetEnemy(unit, e, ANY);
  /**
   * The drones S1 / S2 release — the modes' attacks are MultiFunnelRemoteAttack with `_alwaysUseFunnelSelector` (checked
   * against the official client): her attack fires her own shot only and releases none; every tick, whatever she can do
   * (OnTick), a drone neither out nor restoring goes out on a target of its own selector — random, each drone on its own, so
   * several may take the same enemy. Its projectile sits on that enemy (AttachToTarget, reached at its first turn) and hits
   * on its own timer, ramping on its own record (shared/funnel.js), until the enemy falls, is no longer selectable or —
   * `keep` — no longer fits; then the drone restores its timer's time left. `count`: the drones now (头狼 stage 3 adds one
   * while the skill runs: UpdateActiveCntIfAdded).
   * `swing` (S2): its funnel abilities take her attack time (`_timeMode` 0; S1's are SPECIFIED with none), so the cast waits
   * for her next attack event — her swing's OnAttack frame, which the waiting drones hear too — and at most that long
   * (EasyToStartAbility.WaitForNextEvent), then fires at the target it took if that still stands; it is over her attack
   * time after it began at the earliest, whenever its projectile ended (RangedAttack.OnWaitForPostDelay).
   * @param {{ count: (unit: Unit) => number, pool: (battle: Battle, unit: Unit) => Unit[], keep?: (battle: Battle, e: Unit) => boolean,
   *   swing?: boolean, onHit?: (battle: Battle, unit: Unit, t: Unit) => void, k: (i: number) => string | null }} o
   * @returns {Pick<KitSkill, 'attack' | 'onStart' | 'onTick' | 'onEnd'>}
   */
  const freeDrones = (o) => {
    const fits = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {Unit | null} */ e) => selectable(unit, e) && (!o.keep || o.keep(battle, /** @type {Unit} */ (e)));
    const stop = (/** @type {Unit} */ unit, /** @type {FreeDrone} */ d, /** @type {number} */ rest) => {
      d.lock = null;
      d.rest = restoreTime(rest);
      funnelStopRamp(unit, d.i);
    };
    const fire = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {FreeDrone} */ d) => {
      const t = d.cast;
      d.cast = null;
      if (t?.alive) droneOut(battle, d, t, dronePeriod(unit), true);
    };
    const hit = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {FreeDrone} */ d, /** @type {Unit} */ t) => {
      const scale = funnelHitScale(unit, d.i, t), k = o.k(d.i);
      battle.fx('drone', { x: t.x, y: t.y, id: unit.id, i: d.i, ...(k ? { k } : null) });
      battle.dealDamage(unit, t, { amount: unit.s.atk * unit.s.atkScaleMul * scale, type: 'arts', isSkill: true, byAttack: true, tags: ['skill', 'drone', FREE_TAG], k: [] });   // its HIT: the fx `drone`; the mode's attack releases it (`_funnelActions` take its options)
      if (t.alive) o.onHit?.(battle, unit, t);
    };
    return {
      attack: { funnelMul: null, hits: 1 },   // her own shot: ATK × 1.0 arts on one enemy by her attack's own selector, no attached drone
      onStart({ battle, unit }) {
        unit.mem.freeDrones = [];
        // her attack event: the same coroutine turn ends the wait of the drones cast with hers, their projectiles start with her shot
        if (o.swing) unit.mem.droneEar = battle.on('attackEvent', (/** @type {{ unit: Unit }} */ c) => {
          if (c.unit !== unit) return;
          for (const d of unit.mem.freeDrones ?? []) if (d.cast) fire(battle, unit, d);
        }, { owner: unit });
      },
      onTick({ battle, unit, dt }) {
        /** @type {FreeDrone[] | null} */
        const D = unit.mem.freeDrones;
        if (!D) return;
        for (const n = o.count(unit); D.length < n;) D.push({ i: D.length, lock: null, at: 0, cd: 0, period: 0, rest: 0, cast: null, due: 0 });
        // the drones out: each its own projectile, ticking whatever she does (her stun / 缴械 / silence stop none)
        for (const d of D) {
          if (unit.mem.freeDrones !== D || !unit.alive) return;
          d.rest = restoreLeft(d.rest, dt);
          const t = d.lock;
          if (!t || droneWaits(battle, d)) continue;
          if (!fits(battle, unit, t)) {
            stop(unit, d, d.cd - TICK);
            if (t.alive) battle.fx('droneBack', { x: t.x, y: t.y, id: unit.id, tid: t.id });   // (a fallen one's the client sees by itself)
          } else if (droneTurn(d, dronePeriod(unit))) hit(battle, unit, d, t);
        }
        if (unit.mem.freeDrones !== D || !unit.alive) return;
        const idle = D.filter((d) => !d.lock && !d.cast && !(d.rest > 0) && !(battle.time + 1e-9 < d.due));
        if (!idle.length) return;
        const c = o.pool(battle, unit).filter((e) => fits(battle, unit, e));
        if (!c.length) return;
        for (const d of idle) {
          const t = battle.rng.pick(c);
          if (!o.swing) { droneOut(battle, d, t, dronePeriod(unit), true); continue; }
          d.cast = t;
          d.due = battle.time + unit.s.interval;
          // no event of hers by then: the wait is over in the coroutine turn (docs/rules/sim.md 「전투 코루틴 차례」)
          battle.after(stopSteps(unit.s.interval) * TICK, () => { if (unit.alive && unit.mem.freeDrones === D && d.cast === t) fire(battle, unit, d); }, { owner: unit, coroutine: true });
        }
      },
      onEnd({ battle, unit }) {
        if (unit.mem.droneEar) battle.off(unit.mem.droneEar);
        unit.mem.droneEar = null;
        for (const d of unit.mem.freeDrones || []) if (d.lock) stop(unit, d, -1);
        unit.mem.freeDrones = null;
      },
    };
  };
  const alphaDrone = (/** @type {Unit} */ unit) => ((unit.mem.wolfStage || 0) >= 3 ? 1 : 0);

  /** @type {Record<string, KitSkill>} */
  const skills = {
    // S1 慵怠者悲鸣: passive 浮游单元+1 (trait: one more hit per attack; `whitw2_s1[passive]` adds it to this mode too); toggled on:
    // ATK +atk, her own shot in her own range, and the drones each on a random enemy standing still anywhere on the field
    // (`STAY_STILL_RANDOM`, the field-wide range) until it moves (Whitw2S1HitBehaviour) or falls; none standing still: home
    skchr_whitw2_1: {
      mods: { atkPct: num(bb.atk) },   // (kind 'switch': data `cast.toggle`)
      ...freeDrones({
        count: (unit) => 2 + alphaDrone(unit),
        pool: (battle) => battle.enemies, keep: staysStill,
        k: (i) => (i === 0 ? 'whitw2:funnelS1' : null),   // the S1 mode's S1Funnel1 (S1Funnel2 / 3 have no HIT bank)
      }),
    },
    // S2 逐猎狂飙: 浮游单元+attack@cnt, skill range, ATK +atk: each drone on a random enemy of the range until it falls (also out of
    // the range), its hits fearing it attack@fear s with attack@prob (`whitw2_s[fear]`); her own shot goes on beside them
    skchr_whitw2_2: {
      kind: 'duration',
      mods: { atkPct: num(bb.atk) },
      ...(skillGridW ? { targeting: { rangeGrid: skillGridW } } : {}),
      ...freeDrones({
        count: (unit) => 1 + Math.floor(num(bb['attack@cnt'])) + alphaDrone(unit), swing: true,
        pool: (battle, unit) => {
          // the skill range, plus the enemies she blocks (always her targets, Battle.blockedTargets — DESIGN §20.3)
          const c = battle.enemiesInKeys(unit.rangeKeys, unit, unit.profile);
          for (const e of battle.blockedTargets(unit, unit.profile)) if (!c.includes(e)) c.push(e);
          return c;
        },
        onHit: (battle, unit, t) => {
          if (num(bb['attack@fear']) > 0 && battle.rng() < num(bb['attack@prob'])) battle.applyStatus(t, 'fear', { duration: num(bb['attack@fear']), source: unit });
        },
        k: () => 'whitw2:s2',   // every drone's (projectile_chr_whitw2_funnel_s2_1–6: `_overrideAudioSignal` …_funnel_s2)
      }),
    },
  };
  return {
    skills: {
      ...skills,
      // S3 终幕·浩劫: ATK +atk; 1 + attack@cnt drones (+1 from 头狼 stage 3) fly the PRTS 技能流程 (WHITW2_* above). Her own
      // attack goes on without drones: the client's S3 mode attack (`Body/Attack`, clip Skill_3_Loop, projectile
      // projectile_chr_whitw2_s3) is a plain ranged attack, ATK × 1.0 arts on one enemy of her range, with no
      // `_funnelActions` — the drones are a separate ability (`WolvesDispersed`, S3Funnel1–4) — so the attack keeps one
      // `isAttack` body hit and drops the unreleased-drone addition (`funnelMul` off, `hits` 1 whatever 头狼 stage 3 adds;
      // bug report 2026-10-23). A drone on its target attacks it every attack
      // interval of hers (her live ASPD; [ASSUMED] the first hit as it arrives) for ATK × its OWN funnel ramp — the trait's
      // init, +delta per hit on the same target, the cap (头狼 stage 1 raises it), back to init on a new target (PRTS 分支特性
      // 信息 驭械术师 "浮游单元攻击不同目标…时，上述的伤害立刻恢复至初始值"). That damage is arts and neither a normal attack
      // nor skill damage (PRTS S3 备注 "该技能释放的浮游单元造成的伤害不属于普通攻击/技能直接伤害", which for this skill
      // overrides the branch note "通过技能释放的浮游单元造成技能直接伤害": no 'attack' hook, isAttack / isSkill false — the
      // on-attack items skip it; it is still 普通伤害, so the 叙拉古 6 proc rolls on it, damage.js isNormalDamage), and
      // 缴械 does not stop it (PRTS 驭械术师 "…不受缴械类效果
      // 制约"); [ASSUMED] nor do her stun, freeze or silence (PRTS names only 缴械) — the skill ticks on and so do the drones.
      // Around every drone (attack@range_radius): move speed attack@move_speed and, once per second, attack@magic_atk_scale
      // × ATK arts (不叠加: one hit per enemy whatever the number of drones); [ASSUMED] that area hit keeps `isSkill` (a skill
      // DoT — the 备注 speaks of 直接伤害) and is 持续伤害 (tag dot: PRTS 备注 "持续法术伤害" — no 叙拉古 6 roll, 锡人's
      // 凋敝魂灵 raises it). A knocked-out / withdrawn wolf (onEnd cleared the drones mid-tick, e.g. from a
      // kill hook) deals nothing more in that tick.
      skchr_whitw2_3: {
        kind: 'duration',
        mods: { atkPct: num(bb.atk) },
        attack: { funnelMul: null, hits: 1 },
        onStart({ battle, unit }) {
          unit.mem.drones = [];
          unit.mem.droneAcc = 0;
          releaseDrones(unit, droneCount(unit));
          battle.fx('drones', { x: unit.x, y: unit.y, id: unit.id, n: unit.mem.drones.length, k: wolvesBorn(unit.mem.drones.length) });
        },
        onTick({ battle, unit, dt }) {
          const D = unit.mem.drones;
          if (!D) return;
          const gone = () => !unit.alive || unit.mem.drones !== D;
          // 头狼 stage 3 reached while the skill runs: the extra drone is released (PRTS ① "补充浮游单元"; [ASSUMED] only it spreads)
          const add = droneCount(unit) - D.length;
          if (add > 0) { releaseDrones(unit, add); battle.fx('drones', { x: unit.x, y: unit.y, id: unit.id, n: add, k: wolvesBorn(add) }); }
          const ok = (/** @type {Unit | null | undefined} */ e) => e && e.alive && !e.hidden && canTargetEnemy(unit, e, ANY);
          for (const d of D) {
            if (gone()) return;
            flyDrone(battle, unit, d, dt, ok);
          }
          if (gone()) return;
          if ((unit.mem.dronesFxT = (unit.mem.dronesFxT || 0) + dt) >= 0.15) { unit.mem.dronesFxT = 0; battle.fx('whitw2Drones', { x: unit.x, y: unit.y, id: unit.id, d: D.flatMap((/** @type {Whitw2Drone} */ q) => [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100]), t: D.map(markOf) }); } // local patch: the drones' positions for the official drone effect (fxgame.js); `t` each one's target (markOf)
          const near = new Set();
          for (const d of D) for (const e of battle.foesInRadius(d.x, d.y, R)) if (ok(e)) near.add(e);
          if (slow) for (const e of near) battle.addBuff(e, { key: 'whitw2:slow', duration: 0.2, refresh: 'replace', mods: { moveMul: Math.max(0, 1 + slow) }, source: unit });
          unit.mem.droneAcc += dt;
          if (unit.mem.droneAcc + 1e-9 >= 1) {
            unit.mem.droneAcc -= 1;
            for (const e of near) {
              if (gone()) return;
              if (e.alive) battle.dealDamage(unit, e, { amount: unit.s.atk * dmgScale, type: 'arts', isSkill: true, tags: ['skill', 'drone', 'dot'] });
            }
            // (a drone on its target already pulses with each of its attacks)
            for (const d of D) if (d.phase !== 'lock') battle.fx('drone', { x: d.x, y: d.y, id: unit.id, k: 'whitw2:s3' }); // its cruise projectile's HIT
          }
        },
        onEnd({ unit }) { unit.mem.drones = null; },
      },
    },
    // S1 "被动效果：浮游单元+1": one more drone hit with every normal attack
    // the Default mode's drones (projectile_chr_whitw2_funnel HIT)
    trait: { funnelK: 'whitw2:funnel', funnelOnce: true, ...(sid === 'skchr_whitw2_1' ? { hits: 2 } : null) },
    talents: [
      { install(battle, unit) { // 头狼
        const iv = Math.max(1, num(t0.interval, 20)), cap = num(t0.scale, 1), sil = num(t0['attack@silence_duration']);
        const baseFunnel = unit.profile?.funnel ? { ...unit.profile.funnel } : null;
        const baseHits = Math.max(1, Math.floor(num(unit.profile?.hits, 1)));
        battle.on('deploy', ({ unit: u }) => {
          if (u !== unit) return;
          unit.mem.wolfStage = 0;
          if (unit.profile) { unit.profile.hits = baseHits; if (baseFunnel) unit.profile.funnel = { ...baseFunnel }; }
        }, { owner: unit });
        aura(battle, unit, 1, () => {
          const st = Math.min(3, Math.floor((battle.time - unit.deployedAt + 1e-6) / iv));
          if (st <= (unit.mem.wolfStage || 0)) return;
          unit.mem.wolfStage = st;
          // stage 1: 伤害上限提高10% (funnel cap × scale)
          if (st >= 1 && baseFunnel && unit.profile) unit.profile.funnel = { ...baseFunnel, max: baseFunnel.max * cap };
          // stage 3: 数量+1 — one more drone hits her target with every normal attack (and S3 releases one more)
          if (st >= 3 && unit.profile) unit.profile.hits = baseHits + 1;
          battle.fx('talent', { x: unit.x, y: unit.y, id: unit.id, name: 'alpha', stage: st });
        });
        // stage 2: 造成伤害时使目标特殊能力失效2秒 (= silence) — the drones' damage only: `whitw2_t[try_silenced]` is put on by the
        // funnel abilities of every mode, not by her own attack — their `_activeBuffs`: put on before the damage, so a
        // dodged or cancelled drone hit silences too
        const DRONE_TAGS = ['funnel', 'drone', 'droneAttack'];
        if (sil > 0) onDamagedOrVoid(battle, unit, (ctx) => {
          if (ctx.source !== unit || (unit.mem.wolfStage || 0) < 2 || !ctx.target.alive || ctx.target.side !== 'enemy' || ctx.type === 'element' || !ctx.dmg?.tags?.some((/** @type {string} */ t) => DRONE_TAGS.includes(t))) return;
          battle.applyStatus(ctx.target, 'silence', { duration: sil, source: unit });
        });
      } },
      { install(battle) { // 叙拉古的荣幸: one effect on the 叙拉古 operators of every player (a deck buff: docs/rules/sim.md 「편성 버프」), the strongest copy's numbers
        const S = bstate(battle), cur = S.siracusa;
        const sp = num(t1.sp), as = num(t1.attack_speed);
        if (cur) { cur.sp = Math.max(cur.sp, sp); cur.as = Math.max(cur.as, as); return; }
        const cfg = S.siracusa = { sp, as };
        const sira = (/** @type {Unit | null | undefined} */ u) => u && u.kind === 'op' && hasPower(u, 'siracusa');
        // 初始技力+5: every (re)deployment starts with +5 SP (not on top of the SP a unite helper carries over)
        battle.on('deploy', ({ unit: u, initial }) => {
          if (!(cfg.sp > 0) || !sira(u) || !u.skill) return;
          if (initial && u.carry && Number.isFinite(u.carry.sp)) return;
          u.skill.gainSp(cfg.sp, 'talent');
        });
        // elite: 首次触发技能后攻击速度+10
        const honor = (/** @type {{ unit: Unit }} */ { unit: u }) => {
          if (!cfg.as || !sira(u) || u.mem.siracusaHonor === u.deploySeq) return;
          u.mem.siracusaHonor = u.deploySeq;
          battle.addBuff(u, { key: 'whitw2:honor', mods: { aspd: cfg.as } });
        };
        battle.on('skillCast', honor);   // whitw2_e[attack_speed_up_after_skill] ON_SKILL_START, ON_TOGGLE_SKILL_START
        battle.on('skillToggle', honor);
      } },
    ],
  };
}

/** @type {KitFns} */
export default {
  char_1038_whitw2: whitw2,
};
