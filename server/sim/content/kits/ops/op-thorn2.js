// server/sim/content/kits/ops/op-thorn2.js — 引星棘刺 (char_1039_thorn2) kit, tier 5.
// Conventions of the tier-5 kits: ../shared/tier5.js; kit contract and rules: ../README.md.

import { ROWS, COLS, ALLY_COLLIDER_RADIUS } from '../../../constants.js';
import { hitRect, colliderRadius } from '../../../body.js';
import { sortEnemyTargets, absoluteRangeKeys } from '../../../targeting.js';
import {
  AURA_IV, AURA_DUR, RING1, num, on, talent, talentRec, traitBb, skillGrid, maxCharges, mods, isOp, selectedId, lazySkills,
  instantKind, whileOn, permBuff,
} from '../shared/tier5.js';
import { alchemyOut, farthestForward, landedArea, throwShot, toggleBuff, shotRecord } from '../shared/tier1.js';
import { attachPulses, stopSteps, waitTurns } from '../../../projectiles.js';
import { hypot, roundHalfEven } from '../../../detmath.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */

// ---------------------------------------------------------------------------------------------------------------
// S3 “我的海疆”'s area (official client: skchr_thorn2_3 `PolygonProjectileToTile` → projectile_chr_thorn2_s3_polygon,
// `Thorn2PolygonRange` · `PolygonSelectorHitBehaviour`; docs/rules/sim.md 「스킬 프리팹의 대상 트리거」, 쏜즈 더 로드스타 S3의 영역). One area per cast
// over the tiles of the operators her units went to, taken as it strikes: their convex hull (`_DoCalculateHull`, Graham scan;
// a point inside the others' triangle and the middle one of three in a row drop out — `_OptimizeLineCollider`); two tiles are
// a rectangle `_polygonLineColliderWide` 0.325 wide along their segment (half of it each side — PRTS 备注 says 0.65), three
// a polygon whose edges are pushed out `_polygonColliderOffset` 0.325 (each edge moved along its outer normal; the corners
// stay cut), one tile that point. An enemy is in it when its collider touches it (`DoFindTargets_DISPOSE`: a physics pre-search
// in the box collider's bounds, then `PolygonCircle` / `PolygonRectangle` with the unit's hit colliders). The box is only
// recomputed from three result points (`_GetBoxColliderData`), so one tile keeps the box of the pooled projectile's last
// area of two tiles or more: hits on the point when that box covers her tile, none on a projectile never used before (a
// zero box at the map origin). The kit always takes the first case (PRTS 备注 「仅存在1点时，判定区域为一点」) [추정·엔진: which
// pooled projectile comes out depends on what that client used it for earlier in the match — docs/rules/sim.md 「스킬 프리팹의
// 대상 트리거」, 쏜즈 더 로드스타 S3의 영역].
const SEA_LINE_HALF = 0.325 / 2, SEA_OFFSET = 0.325;
/** `_delayToStart` of its `AttachToTarget`: the area reaches (and starts hitting) in the turn after its wait (projectiles.js waitTurns: the 16th). */
const SEA_DELAY = 0.5;
/**
 * The unit thrown at each operator (projectile_chr_thorn2_s3: `_lifeTime` 0.5 LIMITED): it reaches its tile this long after
 * the throw, then lives the area's time more and stops as the area ends (see the S3 cast below). Its EffectBehaviour
 * `_clearReachedEffectWhenStop` keeps its reach effects (thorn2_token_start, thorn2_skill_03_token) until it stops: the
 * 'zone' fx's `life` SEA_TOKEN_LIFE + the area's time (render/fxgame.js zoneFx; docs/rules/fx.md 「투사체가 멈출 때 끝나는 효과」).
 */
const SEA_TOKEN_LIFE = 0.5;
/**
 * ALC-Y's special unit, the one of her skill (thorn2_e_003_deploy: CheckSkillIndex 0 / 1 / 2 → projectile_chr_thorn2_e003_s1 /
 * _s2 / _s3). Its record's `inTime` (AdvancedMovement TRACE_TARGET_WITH_SPEED `_onlyReachedInTime`: the client's OnTick sets its
 * speed to the distance left ÷ the time left, so it reaches its tile that long after the throw whatever the distance) is when
 * 视界 doubles there, and the 'thorn2Extra' fx's `reach` (render/fx/kitofficial.js: the flight's time).
 * @param {string | null} sid her skill
 */
const extraKey = (sid) => `projectile_chr_thorn2_e003_s${/_([123])$/.exec(sid ?? '')?.[1] ?? '1'}`;

/**
 * The area over tile centres `pts` ([x, y]): `{ point: [x, y] }` for one, else `{ poly, hull }` (convex, counter-clockwise;
 * `hull` the tiles left after `_DoCalculateHull` / `_OptimizeLineCollider`'s drop, before the push — `resultForEffect`, the
 * points `Thorn2S3Renderer` draws its line through: the 'seaArea' fx).
 * @typedef {{ point: number[], poly?: undefined, hull?: undefined }
 *   | { point?: undefined, poly: number[][], hull: number[][] }} SeaArea
 * @param {number[][]} pts @returns {SeaArea | null}
 */
function seaArea(pts) {
  /** @type {number[][]} */
  const u = [];
  for (const p of pts) if (!u.some((q) => q[0] === p[0] && q[1] === p[1])) u.push(p);
  u.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (u.length <= 1) return u.length ? { point: u[0] } : null;
  /** @param {number[]} o @param {number[]} a @param {number[]} b */
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  // (`at` is never undefined there: the loops check two points first)
  for (const p of u) { while (lo.length >= 2 && cross(/** @type {number[]} */ (lo.at(-2)), /** @type {number[]} */ (lo.at(-1)), p) <= 0) lo.pop(); lo.push(p); }
  for (let i = u.length - 1; i >= 0; i--) { const p = u[i]; while (hi.length >= 2 && cross(/** @type {number[]} */ (hi.at(-2)), /** @type {number[]} */ (hi.at(-1)), p) <= 0) hi.pop(); hi.push(p); }
  const h = lo.slice(0, -1).concat(hi.slice(0, -1));   // counter-clockwise, collinear points dropped
  if (h.length === 2) {
    const [a, b] = h, len = hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / len * SEA_LINE_HALF, ny = (b[0] - a[0]) / len * SEA_LINE_HALF;
    return { poly: [[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]], hull: h };
  }
  const poly = [];
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length], len = hypot(b[0] - a[0], b[1] - a[1]);
    const ox = (b[1] - a[1]) / len * SEA_OFFSET, oy = -(b[0] - a[0]) / len * SEA_OFFSET;   // outer normal of a CCW edge
    poly.push([a[0] + ox, a[1] + oy], [b[0] + ox, b[1] + oy]);
  }
  return { poly, hull: h };
}

/**
 * Does the circle (x, y, r) touch the area (`PolygonCircle`: an edge within r, or the centre inside)?
 * @param {SeaArea} area @param {number} x @param {number} y @param {number} r
 */
function seaTouchesCircle(area, x, y, r) {
  const r2 = r * r + 1e-9;
  if (area.point) { const dx = x - area.point[0], dy = y - area.point[1]; return dx * dx + dy * dy <= r2; }
  const P = area.poly;
  let inside = true;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    const ex = b[0] - a[0], ey = b[1] - a[1], px = x - a[0], py = y - a[1];
    if (ex * py - ey * px < 0) inside = false;
    const l2 = ex * ex + ey * ey, t = l2 > 0 ? Math.max(0, Math.min(1, (px * ex + py * ey) / l2)) : 0;
    const dx = px - t * ex, dy = py - t * ey;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return inside;
}

/**
 * Does the rectangle R ({ x0, x1, y0, y1 }) touch the area (`PolygonRectangle`; both convex: no separating axis)?
 * @param {SeaArea} area @param {{ x0: number, x1: number, y0: number, y1: number }} R
 */
function seaTouchesRect(area, R) {
  if (area.point) { const [x, y] = area.point; return x >= R.x0 && x <= R.x1 && y >= R.y0 && y <= R.y1; }
  const P = area.poly, Q = [[R.x0, R.y0], [R.x1, R.y0], [R.x1, R.y1], [R.x0, R.y1]];
  const axes = [[1, 0], [0, 1]];
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; axes.push([a[1] - b[1], b[0] - a[0]]); }
  for (const [ax, ay] of axes) {
    let p0 = Infinity, p1 = -Infinity, q0 = Infinity, q1 = -Infinity;
    for (const [x, y] of P) { const d = x * ax + y * ay; if (d < p0) p0 = d; if (d > p1) p1 = d; }
    for (const [x, y] of Q) { const d = x * ax + y * ay; if (d < q0) q0 = d; if (d > q1) q1 = d; }
    if (p1 < q0 - 1e-9 || q1 < p0 - 1e-9) return false;
  }
  return true;
}

/**
 * The enemies the area hits this moment: every enemy (ground and air, `_targetMotion` 3) whose collider touches it, and the
 * enemies blocked by an ally standing in it — operators and summons, no devices (`SelectorHitBehaviourWithAllyBlockedEnemy`:
 * its `_allySelector`, `_professionMask` 767 = all but TRAP, `_ignoreAllyTargetFree`, finds the allies in the same area and
 * hits each one's `blockedEnemies`; PRTS 备注 「处于判定区域中的我方单位…阻挡敌人时，被阻挡的敌人视为处于判定区域内」).
 * @param {Battle} battle @param {SeaArea} A
 */
function seaTargets(battle, A) {
  const pts = A.point ? [A.point] : A.poly;
  let cx = 0, cy = 0;
  for (const p of pts) { cx += p[0]; cy += p[1]; }
  cx /= pts.length; cy /= pts.length;
  let reach = 0;
  for (const p of pts) reach = Math.max(reach, hypot(p[0] - cx, p[1] - cy));
  const out = new Set();
  // a wide net (a huge enemy's rectangle reaches past its centre), then the exact test
  for (const e of battle.foesInRadius(cx, cy, reach + 3)) {
    const R = e.side === 'enemy' ? hitRect(e) : null;
    if (R ? seaTouchesRect(A, R) : seaTouchesCircle(A, e.x, e.y, e.side === 'enemy' ? colliderRadius(e) : 0)) out.add(e);
  }
  for (const a of battle.allies()) {
    if (!a.blocking || !a.blocking.length || a.hidden || !seaTouchesCircle(A, a.x, a.y, ALLY_COLLIDER_RADIUS)) continue;
    for (const e of a.blocking) if (e.blockedBy === a && e.alive && !e.hidden && !e.s.flags.untargetable) out.add(e);
  }
  return [...out];
}

/**
 * 视界's tiles (2026-12-09, 공식 클라에서 확인: `Thorn2CardTalent.CreateHoldDataModifier` → `Thorn2CardModifier.PreproccesssTileInfo`,
 * once as her card is made; its `OnTick` does nothing): every row of the stage map left to right, then every column
 * bottom to top (`_CheckTileValidRow` / `_CheckTileValidCol`), each maximal straight run of tiles a ground unit may walk
 * (`Map.CheckPassable` WALK — terrain only, not what stands on it) and the map counts (`Map.CheckTileValid`: not
 * `tile_empty`; this mode adds no rule of its own) that is `cnt` (the talent's `cnt`, `_passableCnt` 6) tiles or longer
 * gives all its tiles. The whole map, not the battle's field: a road leaving the field counts its tiles outside too
 * (before: runs inside the field only). `ChoseTileDatas.tilesRow` / `tilesCol` keep the two lists apart — a tile on a long
 * row and a long column is in both — and the talent's tile aura (`CharacterSharedTileAuraAbility`) takes them as they are.
 * @param {Battle} battle @param {number} cnt
 * @returns {{ set: Set<number>, row: number[], col: number[] }} tile keys (row × COLS + col)
 */
function roadTiles(battle, cnt) {
  let byCnt = ROAD_CACHE.get(battle);
  if (!byCnt) ROAD_CACHE.set(battle, (byCnt = new Map()));
  const had = byCnt.get(cnt);
  if (had) return had;
  const g = battle.grid;
  const ok = (/** @type {number} */ r, /** @type {number} */ c) => { const t = g.tile(r, c); return t.key !== 'tile_empty' && t.pass === 'ALL'; };
  /** @type {number[]} */ const row = [];
  /** @type {number[]} */ const col = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS;) {
      if (!ok(r, c)) { c++; continue; }
      let e = c;
      while (e < COLS && ok(r, e)) e++;
      if (e - c >= cnt) for (let k = c; k < e; k++) row.push(r * COLS + k);
      c = e;
    }
  }
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS;) {
      if (!ok(r, c)) { r++; continue; }
      let e = r;
      while (e < ROWS && ok(e, c)) e++;
      if (e - r >= cnt) for (let k = r; k < e; k++) col.push(k * COLS + c);
      r = e;
    }
  }
  const out = { set: new Set([...row, ...col]), row, col };
  byCnt.set(cnt, out);
  return out;
}
/** @type {WeakMap<Battle, Map<number, { set: Set<number>, row: number[], col: number[] }>>} */
const ROAD_CACHE = new WeakMap();

/** thorn2_autochess_delay_min / _max (EnsureBlackboardDefaultValue, `overrideIfExists`). */
const DELAY_MIN = 0, DELAY_MAX = 1;
/** `disableOverride`: one instance per alchemy unit, none replaced. */
const MANY = 99;
const EPS = 1e-9;
/** S1's buff on an ally: the client's key (thorn2_s1_buff creates it), which the view draws by itself. */
const GUARD = 'thorns2_s_1[buff]';
/** S2's zone fx is sent again every second, as the unit drifts and grows. */
const RESEND_FRAMES = 30;
/**
 * What her damage over time is: thorn2_s2_damage and thorn2_s3_enemy_buff deal it with NoSourceDamage (MAGICAL, `_attackType`
 * BUFF, `_setOriginalSource` BUFF_SOURCE; `_ignoreCancelReasonMask` NONE: it can be dodged) — nothing of her stats scales it,
 * hooks see no source, the kill and the stats stay hers.
 */
const DOT = Object.freeze({ type: 'arts', isSkill: true, sourceless: true, originalSource: true, showSource: true, ignoreSelect: true });

/**
 * An alchemy unit of S1 / S2 from its reach to its stop (`unit.mem.zones`); `key`: its zone fx's and, S2's, its buff's on allies.
 * GuardZone: S1's, on an ally's tile. DriftZone: S2's, where it is now.
 * @typedef {{ type: 'guard', r: number, c: number, x: number, y: number, dur: number, key: string }} GuardZone
 * @typedef {{ type: 'drift', x: number, y: number, dur: number, key: string }} DriftZone
 * SeaZone: S3's area while it is out; it works on its own (attachPulses, in the cast).
 * @typedef {{ type: 'sea', anchors: Unit[], area: SeaArea, dur: number }} SeaZone
 */

/** The S3 debuffs an enemy has: one thorn2_s3_enemy_buff per hit, its values' step and end. @typedef {{ steps: number, until: number }} SeaHit */

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 引星棘刺 — S2 解构涌潮 (instant / 2 charges elite): throws an alchemy unit at the target: for 12/15 s ground enemies
  // around it get healing and HP regeneration ×0.5 (a buff per unit: thorn2_s2_heal `disableOverride`, they multiply), take
  // 120/140 % ATK arts per second, allies recover 12/15 % ATK per second; the unit drifts
  // along the throw direction and its radius grows, both for `remaining_time` s. S1's and S2's unit flies first (`throwUnit`):
  // its area works, and its `projectile_delay_time` runs, from its reach. T1 心相: ATK +10 %, +3 s when another op is in range.
  // T2 视界: allies ASPD +5, enemies −5 (doubled on straight roads ≥ 6 tiles). Module (elite): +0.1 SP/s with a unit out.
  // S1 度算浪波 (instant): an alchemy unit thrown at the ally in her range with the lowest HP ratio: for
  // projectile_delay_time s (+3 s 心相) allies on the landing tile and the 8 around it get DEF +def and recover
  // hp_recovery_per_sec_ratio × ATK per second. The recovery of S1 / S2 ("每秒回复/恢复相当于攻击力…的生命") is 生命回复速度,
  // an hpRegen buff per alchemy unit, on while the ally stands in it — the wording and blackboard key of 锡人 S2, whose
  // PRTS 备注 says "生命恢复的提供方式为增加目标的“生命回复速度”属性，不受治疗加成和禁疗影响" (the only other 炼金师): 不屈者 and
  // 禁疗 units recover too (community report: 炼金单元无法给不屈者等禁疗的干员提供生命恢复; it was a heal up to 0.2.1).
  // S3 “我的海疆”: passive — her range is the skill range; active
  // (instant) — alchemy units on the max_target_token operators in her range with the lowest block count, and one area over
  // their tiles (seaArea, above): from SEA_DELAY s after the strike, for projectile_delay_time s, it hits every `interval` s the
  // enemies in it and those blocked by an ally in it: atk_scale × ATK arts (two casts' areas add up) and, for `interval` s from
  // the hit, ATK/DEF/RES −, the strongest instance over her casts (不叠加); everything ramps +per_interval a hit up to
  // max_stack_cnt steps.
  char_1039_thorn2: (bb, chess, def) => {
    const t0 = talent(chess, 0), t1 = talent(chess, 1), tm = talent(chess, -1);
    const sid = selectedId(chess, def);
    const baseDur = num(bb.projectile_delay_time, num(bb.remaining_time, 12));
    const r0 = num(bb.projectile_range, 1.1), speed = num(bb.projectile_move_speed);
    // S2's circle grows by `value` × its first radius a second (공식 클라에서 확인: ScalableAuraHitBehaviour.Init — the radius
    // `projectile_range` × `value`, added to the collider's by Range.UpdateExtend); that and the drift last
    // `remaining_time` s from the reach (its and Thorn2S2AdvancedMovement's move timer), which 心相 does not lengthen
    // (thorn2_t_1 writes `projectile_delay_time` alone)
    const grow = r0 * num(bb.value), moveFor = num(bb.remaining_time, baseDur);
    const healMul = Math.max(0, num(bb.heal_scale, 1));
    const regenMul = Math.max(0, 1 + num(bb.hp_recovery_per_sec));   // (HP_RECOVERY_PER_SEC and _BY_MAX_HP_RATIO FINAL_SCALER, the same value)
    // The ATK an alchemy unit works with is hers as it is thrown, kept for its whole life (projectile_chr_thorn2_s1 / _s2 /
    // _s3_polygon each carry `CacheAtkToBBBehaviour`, whose Init stores the owner's ATK as the projectile is made): a buff
    // she gains or loses later does not reach a unit already out. ALC-Y `uniequip_003_thorn2`
    // (CN 2.8.01) 特性 "每次投掷炼金单元的瞬间，攻击力提升至115%": thorn2_e_003[tr] multiplies that cached ATK by atk_up
    // (docs/rules/diy.md 「쏜즈 더 로드스타·르무엔 새 모듈」)
    const atkUp = num(traitBb(chess).atk_up, 1);
    /** @param {Unit} unit */
    const unitAtk = (unit) => unit.s.atk * atkUp;
    // 心相's zone time extension: another operator in her range — the talent's AuraAbility (`_selfOption` EXCLUDE) with a
    // TargetValidator of advanced options, professionMask 639 and `ignoreAllyTargetFree` (a 孤立 operator counts) over an
    // AutoLoadBoxRange whose `_extendable` is off: her own range without any 攻击距离 extend (공식 클라에서 확인; battle.ownRangeKeys)
    /** @param {Battle} battle @param {Unit} unit */
    const extend = (battle, unit) => (battle.alliesInGrid(unit, { own: true, ignoreAllyTargetFree: true }).some((a) => a !== unit && isOp(a)) ? Math.min(num(t0.projectile_extend), num(t0.projectile_extend_max, Infinity)) : 0);
    /**
     * S1 / S2's alchemy unit thrown at `t` (a unit, or S2's tile): projectile_chr_thorn2_s1 / _s2, TRACE_TARGET_WITH_SPEED from
     * her muzzle to `t`'s hit point (the record's own shot). As it reaches — `_onlyCheckHitWhenReachTarget`: nothing on the
     * way — `onReach` makes its area there, which lives `dur` s more (공식 클라에서 확인: AdvancedMovement.DoCheckReached →
     * projectiles.js stopSteps; the time is read from the throw's own blackboard copy, so `dur` is the one of the cast). The
     * 'zone' fx goes at the throw (the view flies the unit: `flight` s) and again, under the same `key`, as it reaches, with
     * its REACH and, as the area ends, its STOP (docs/rules/audio.md 「스킬·재능 투사체 소리」)
     * @param {Battle} battle @param {Unit} unit @param {Unit | { x: number, y: number }} t @param {0 | 1} i its skill
     * @param {{ key: string, r: number, dur: number, onReach: (x: number, y: number, dur: number) => { v?: number[] } | void }} o
     */
    const throwUnit = (battle, unit, t, i, { key, r, dur, onReach }) => {
      unit.mem.thrown = (unit.mem.thrown ?? 0) + 1;
      throwShot(battle, unit, def?.shot?.skills?.[i], t, { dur, key, zone: { r }, onReach: (x, y, life) => {
        unit.mem.thrown = Math.max(0, (unit.mem.thrown ?? 1) - 1);
        return { ...onReach(x, y, life), k: [`thorn2:s${i + 1}`, [`thorn2:s${i + 1}stop`, life]] };
      } });
    };
    // S3 ramp: value after `steps` intervals, clamped towards the max ("效果逐渐提升…15秒后达到最大")
    /** @param {unknown} base @param {unknown} per @param {unknown} max @param {number} steps */
    const ramp = (base, per, max, steps) => {
      const v = num(base) + num(per) * steps;
      return num(max) < num(base) ? Math.max(num(max), v) : Math.min(num(max, v), v);
    };
    /**
     * thorn2_s3_enemy_buff on `e` for `dur` s with the values of step `steps`: each hit gives one of its own (`disableOverride`),
     * the strongest counts (its child thorn2_s3_enemy_hit by `atk_abs`).
     * @param {Battle} battle @param {Unit} unit @param {Unit} e @param {number} steps @param {number} dur
     */
    const seaDebuff = (battle, unit, e, steps, dur) => {
      const refresh = (/** @type {Unit} */ u, /** @type {BuffRec} */ b) => {
        b.data.list = b.data.list.filter((/** @type {SeaHit} */ h) => h.until > battle.time + 1e-9);
        if (!b.data.list.length) { battle.removeBuff(u, b); return; }
        const top = Math.max(...b.data.list.map((/** @type {SeaHit} */ h) => h.steps));
        if (b.data.top === top) return;
        b.data.top = top;
        b.mods = mods({
          atkPct: ramp(bb.atk, bb.atk_per_interval, bb.max_atk, top),
          defPct: ramp(bb.def, bb.def_per_interval, bb.max_def, top),
          resMul: 1 + ramp(bb.magic_resistance, bb.magic_resistance_per_interval, bb.max_magic_resistance, top),
        });
        u.markDirty();
      };
      const b = /** @type {BuffRec | null} */ (e.findBuff('thorn2:sea')
        ?? battle.addBuff(e, { key: 'thorn2:sea', visible: true, source: unit, data: { list: [], top: -1 }, onTick: ({ unit: u, buff }) => refresh(u, buff) }));
      if (!b) return;
      b.data.list.push({ steps, until: battle.time + dur + battle.dt / 2 });   // (to the hit that renews it)
      refresh(e, b);
    };
    /** A zone while it lasts (alchemyOut). @param {Unit} unit @param {GuardZone | DriftZone} z @returns {() => void} its end */
    const openZone = (unit, z) => {
      (unit.mem.zones ??= []).push(z);
      return () => { unit.mem.zones = unit.mem.zones.filter((/** @type {object} */ x) => x !== z); };
    };
    /**
     * S1's unit as it reaches: the allies on its tile and the 8 around hold thorns2_s_1[buff] (DEF and 生命回复速度) exactly while
     * they stand there (AuraHitBehaviour, `_detachBuffsWhenTargetLeave`) — one per unit (`disableOverride`), so two units on one
     * ally add up (PRTS 度算浪波 备注 「效果均可叠加」, GitHub #388). Named after the client's buff and visible: the view draws its
     * overrideEffectKey thorn2_skill_01_buff on the ally (render/fxstatus.js namedSpec), in her skin (`source`;
     * `_hookEffectKeyFromSourceProjectile`).
     * @param {Battle} battle @param {Unit} unit @param {GuardZone} z @param {number} atk the ATK cached as it was thrown (unitAtk)
     */
    const guardArea = (battle, unit, z, atk) => {
      const buffMods = mods({ defFlat: num(bb.def), hpRegen: atk * num(bb.hp_recovery_per_sec_ratio) });
      landedArea(battle, {
        dur: z.dur,
        look: () => battle.alliesFor(unit).filter((a) => Math.abs(a.tileR - z.r) <= 1 && Math.abs(a.tileC - z.c) <= 1),
        enter: (a) => battle.addBuff(a, { key: GUARD, refresh: 'independent', maxStacks: MANY, visible: true, source: unit, mods: buffMods }),
        stay() {},
        leave(a, buff) { if (buff) battle.removeBuff(a, buff); },
        stop: openZone(unit, z),
      });
    };
    /**
     * S2's unit as it reaches: it drifts at (`vx`, `vy`) and grows for `remaining_time` s. A ground enemy inside holds thorn2_s_2:
     * the healing cut, and thorn2_s2_damage whose 1 s timer runs from that enemy's entry — in this mode `AssignRandomValueToBB`
     * sets its `first_trigger_interval` to the battle random's Range(thorn2_autochess_delay_min, _max) as it starts, so the first
     * tick comes a fresh 0–1 s after each entry (docs/rules/sim.md 「틴맨 연금 장판은 적마다 타이머」: the same nodes). An ally
     * inside holds thorn2_s_2[buff][ally], its 生命回复速度. All of it ends as they leave or the unit stops.
     * @param {Battle} battle @param {Unit} unit @param {DriftZone} z @param {number} atk the ATK cached as it was thrown
     * @param {number} vx @param {number} vy
     */
    const driftArea = (battle, unit, z, atk, vx, vy) => {
      const x0 = z.x, y0 = z.y, R = battle.rect;
      let r = r0, f = 0;   // (`f`: landedArea's count of the steps since the reach)
      landedArea(battle, {
        dur: z.dur,
        look: () => {
          f++;
          const t = Math.min(f * battle.dt, moveFor);
          z.x = Math.max(R.c0, Math.min(R.c1, x0 + vx * t));
          z.y = Math.max(R.r0, Math.min(R.r1, y0 + vy * t));
          r = r0 + grow * t;
          if (f % RESEND_FRAMES === 0) battle.fx('zone', { x: z.x, y: z.y, id: unit.id, r, duration: Math.max(0, z.dur - f * battle.dt), key: z.key });
          return battle.foesInRadius(z.x, z.y, r).filter((e) => !e.isFlying);
        },
        enter: (e, n) => ({
          next: n * battle.dt + DELAY_MIN + (DELAY_MAX - DELAY_MIN) * battle.rng(),
          cut: battle.addBuff(e, { key: 'thorn2:rot', refresh: 'independent', maxStacks: MANY, source: unit, mods: { healingTakenMul: healMul, hpRegenMul: regenMul } }),
        }),
        stay(e, st, n) {
          if (n * battle.dt < st.next - EPS) return;
          st.next += 1;
          battle.dealDamage(unit, e, { ...DOT, amount: atk * num(bb.atk_scale), tags: ['dot', 'zone', 'alchemy'], moment: 'thorn2_s2_damage', k: 'thorn2:s2hit',
            // thorn2_s2_damage: NoSourceDamage → CreateEffect → AlwaysNext → PlayAudio — a cancelled damage ends the list at the
            // CreateEffect, before the AlwaysNext: no sound
            voidK: [] });
        },
        leave(e, st) { if (st.cut) battle.removeBuff(e, st.cut); },
        stop: openZone(unit, z),
      });
      const regen = atk * num(bb.hp_recovery_per_sec_ratio_chr);   // 生命回复速度 (see the header)
      if (regen > 0) landedArea(battle, {
        dur: z.dur,
        look: () => battle.alliesInRadius(z.x, z.y, r, null).filter((a) => battle.allySelectable(a, unit)),
        enter: (a) => battle.addBuff(a, { key: `${z.key}:regen`, source: unit, mods: { hpRegen: regen } }),
        stay() {},
        leave(a, buff) { if (buff) battle.removeBuff(a, buff); },
      });
    };
    return {
      skills: lazySkills({
        skchr_thorn2_1: () => ({
          kind: instantKind(chess, def),
          // an AUTO skill (skill_table 自动触发) that throws at an ally: its prefab's trigger (data `cast.trig`) finds an ally of
          // her range, herself included, so it is cast as its SP is full, with or without an enemy (GitHub #124
          // 「引星棘刺一技能不会在满技力时自动释放」)
          onStart({ battle, unit, skill }) {
            // PRTS 备注 「※优先选择生命比例最低>最晚部署的我方单位（不含装置职业单位）」: the lowest HP ratio, a tie to the
            // latest deployment; until 0.2.2 a tie went to more blocking, then the nearer. The skill's selector (공식 클라에서
            // 확인: AdvancedSelector `_professionMask` 767, `_ignoreAllyTargetFree`) takes operators and summons — no device, no
            // ally built from an enemy record, walking or 炎佑 (targeting.js professionTakes) — and a 孤立 ally too (docs/rules/diy.md 「걷는 아군은 직업 마스크에 걸린다」),
            // never one of entity category TRAP_OR_ITEM (its `_targetCategory` 1: Battle.allySelectable),
            // in its AutoLoadBoxRange: `_extendable` off and no skill range id — her own range without any 攻击距离 extend
            // — set up as its trigger's (skills.js trigAllyTargets)
            const t = skill.trigAllyTargets(skill.cast?.trig, 1)?.[0];
            if (!t) return;
            const key = `thorn2:guard:${unit.id}:${unit.mem.zoneSeq = (unit.mem.zoneSeq ?? 0) + 1}`;
            const atk = unitAtk(unit);
            throwUnit(battle, unit, t, 0, { key, r: RING1, dur: num(bb.projectile_delay_time, 6) + extend(battle, unit), onReach: (x, y, dur) => {
              guardArea(battle, unit, { type: 'guard', r: roundHalfEven(y), c: roundHalfEven(x), x, y, dur, key }, atk);
            } });
          },
        }),
        skchr_thorn2_3: () => ({
          kind: instantKind(chess, def),
          // the skill ability (prefab `Token`, a RangedAttack, `_selectTargetTiming` 1: its targets as it strikes) selects
          // with a `Selector` set up as the skill trigger's: the operators in her skill range, the fewest blocked first, then
          // the latest deployed (`_postFilter` 61), up to `max_target_token` (skills.js trigAllyTargets). Its
          // `thorn2_s_3[buff]` filter leaves no one out: no node of the skill, its projectiles, her charpack or the buff
          // templates attaches that buff (docs/rules/sim.md 「스킬 프리팹의 대상 트리거」)
          onStrike({ battle, unit, skill }) {
            const n = Math.max(1, num(bb.max_target_token, 3));
            const ops = skill.trigAllyTargets(skill.cast?.trig, n)
              ?? battle.alliesInGrid(unit, { own: true }).filter(isOp).sort((a, b) => (a.s.blockCnt || 0) - (b.s.blockCnt || 0) || b.deploySeq - a.deploySeq).slice(0, n);
            // `projectile_delay_time` (+ 心相's extension) is the area's time from its reach (`AttachToTarget` `_delayAfterReached`
            // → `EnsureLifeTime`; its own `_lifeTime` 10 is unused: `_lifeTimeType` INFINITY)
            const dur = num(bb.projectile_delay_time, 19) + extend(battle, unit);
            // (nobody to take a unit at the strike — `_selectTargetTiming` 1: the cost comes back, CastSkill `_recoverSpIfNoTarget`,
            // a forced SP modifier; docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 SP 지급)
            if (!ops.length) { skill.strikeNoTarget(); return; }
            // one area over the operators' tiles (`polygonRangeTiles` = the cast targets' tiles), and with ALC-Y stages 2 / 3
            // the tile of her current special unit once it has reached it (`unit.mem.thorn2Extra`, set by 视界 below) as one
            // more point unless it already is one — max_target_token 3 + that one: at most 4 points. Module text
            // "自身离场时，未构成围绕区域的特殊炼金单元消失" (S3 text "围绕区域"), CN names `Thorn2PolygonProjectile.AddRangeTiles` /
            // `_AddTileIfNot` / `m_extraAnchor`, `Thorn2ExtraProjectile.RegisterLink` / `m_links`: the area takes the special
            // unit as an anchor and a linked unit outlives her [추정·CN: their bodies exist only in the CN client's protected
            // code, not read — one point (the current unit, singular `m_extraAnchor`), taken as the polygon projectile is
            // made at the strike (where its range tiles are set), on areas of one or two tiles too (no condition in the
            // names); maintainer decision 2026-12-03: the simplest guess closest to the names. A linked unit staying after
            // she leaves changes no battle here (the area keeps its points from the strike); docs/rules/diy.md
            // 「쏜즈 더 로드스타·르무엔 새 모듈」]
            const pts = ops.slice(0, 4).map((a) => [a.tileC, a.tileR]);
            /** @type {{ x: number, y: number } | null | undefined} */
            const extra = unit.mem.thorn2Extra;
            if (extra && !pts.some(([x, y]) => x === extra.x && y === extra.y)) pts.push([extra.x, extra.y]);
            const area = /** @type {SeaArea} */ (seaArea(pts));   // ops is not empty
            // `atk`: hers at the strike, as the polygon projectile is made (its `CacheAtkToBBBehaviour`), not as it reaches
            const atk = unitAtk(unit), iv = Math.max(0.1, num(bb.interval, 1)), maxSteps = Math.max(0, num(bb.max_stack_cnt, 15));
            // The area (projectile_chr_thorn2_s3_polygon) stays over the tiles it was cast on, with or without its operators and
            // her (PRTS 备注 「生成的炼金单元/区域独立于干员存在」): it reaches after SEA_DELAY and hits in that turn and then every
            // `interval` (PolygonSelectorHitBehaviour, `_ignoreSmallEps`: 1 s = 30 turns) until it stops. Its values
            // (`ProjectileBBIncreaseByTimeBehaviour`, `CacheAtkToBBBehaviour`) go up a step between two hits, so the 15th step — the
            // max — comes 15 s after the reach (docs/rules/sim.md 「투사체가 닿고 멈추는 때」)
            const reach = waitTurns(SEA_DELAY) + 1, stop = reach + stopSteps(dur);
            let hits = 0;
            attachPulses(battle, unit, { x: pts[0][0], y: pts[0][1] }, { delay: SEA_DELAY }, { every: iv, eps: true, turns: stop }, () => {
              const steps = Math.min(maxSteps, hits++), foes = seaTargets(battle, area);
              for (const e of foes) if (e.alive) seaDebuff(battle, unit, e, steps, iv);
              const amount = atk * ramp(bb.atk_scale, bb.atk_scale_per_interval, bb.max_atk_scale, steps);
              for (const e of foes) if (e.alive) battle.dealDamage(unit, e, { ...DOT, amount, tags: ['dot', 'zone', 'mySea'], moment: 'thorn2_s3_enemy_buff' });
            });
            /** @type {SeaZone} */
            const sea = { type: 'sea', anchors: ops, area, dur };
            (unit.mem.zones ??= []).push(sea);   // her units are out until they stop (alchemyOut)
            battle.after(stop * battle.dt, () => { unit.mem.zones = unit.mem.zones.filter((/** @type {object} */ z) => z !== sea); });
            for (const a of ops) {
              // `thrown`: the unit thrown at that operator (skill prefab Token → projectile_chr_thorn2_s3); `duration` the area's
              // time (the stand-in ring), `life` its reach effects' — until it stops (`_clearReachedEffectWhenStop`). Its STOP (`Projectile.StopMe` →
              // `OnProjectileStop`, ON_PROJECTILE_STOP) sounds as her area ends, SEA_TOKEN_LIFE + `dur` after the throw (2026-12-08;
              // official client): its AdvancedMovement TWO_POINTS places it at the throw-to-tile lerp of its time ratio
              // (`GetLerpRatio` returns the ratio), and the battle tick — the client's Fixed Timestep 0.0333333 as fixed point —
              // makes 15 ticks 0.4999995 s, just short of its `_lifeTime`, so `Projectile.OnTick` does not stop it there and the
              // 15th movement tick puts it within 0.1 of its tile (`DoCheckReached`): it reaches, and lives the blackboard's
              // `projectile_delay_time` more (`EnsureLifeTime`) — its blackboard is the Token ability's, the skill's, whose
              // `projectile_delay_time` 心相 raises at the cast as for the area. Hits do not stop it (no `_stopAfterFirstHit` /
              // `_stopAfterMaxHit`), nor her leaving (no `_stopWhenSourceInvalid`). [추정·엔진: a unit within 1.5 of her muzzle
              // point (3D) reaches a tick earlier (0.75: two), its STOP as early — where her muzzle is at the throw is not read]
              battle.fx('zone', { x: a.x, y: a.y, id: unit.id, r: RING1, duration: SEA_DELAY + dur, life: SEA_TOKEN_LIFE + dur, thrown: 1,
                // (with the first, the area's own REACH: projectile_chr_thorn2_s3_polygon, over one tile or more)
                k: [['thorn2:s3', SEA_TOKEN_LIFE + dur], ...(a === ops[0] ? [['thorn2:s3reach', SEA_DELAY]] : [])] });
            }
            // the area's line (projectile_chr_thorn2_s3_polygon's Thorn2S3Renderer `_mainEffect` thorn2_skill_03_line, laid as
            // it reaches): through `pts` (the hull; closed from three, `m_isLoop`), for the area's time; one tile draws none
            // (`resultForEffect` empty: every point of the line is the same) — render/fx/kitofficial.js 'seaArea'
            // (2026-11-28) its sound as it reaches, `delay` s after the strike: PolygonSelectorHitBehaviour.OnProjectileReached
            // sounds its `_audioSignal` thorn2_polygon_appear when the area has two tiles or more (a hull) — `k` [key, delay]
            // (2026-12-09) `link` [x, y]: her special unit this area takes as a point (ALC-Y 2 / 3, `extra` above) — linked to it
            // (`Thorn2ExtraProjectile.RegisterLink` / `m_links`), it stays past her leaving until this area ends (module text
            // "自身离场时，未构成围绕区域的特殊炼金单元消失"): render/fx/kitofficial.js 'seaArea' holds its reach effect that long
            // [추정·CN: the bodies are in the CN client's protected code only — linked whenever the reached unit is a point
            // of the area, its tile already one or not; unlinked as the area stops; docs/rules/diy.md 「쏜즈 더 로드스타·르무엔
            // 새 모듈」]. One tile with a link sends the event too, without a line (`pts` empty) or its sound
            const link = extra ? { link: [extra.x, extra.y] } : null;
            if (area.hull) battle.fx('seaArea', { x: unit.x, y: unit.y, id: unit.id, pts: area.hull.map(([x, y]) => [x, y]), delay: SEA_DELAY, duration: dur, ...link, k: [['thorn2:s3area', SEA_DELAY]] });
            else if (link) battle.fx('seaArea', { x: unit.x, y: unit.y, id: unit.id, pts: [], delay: SEA_DELAY, duration: dur, ...link });
          },
        }),
        skchr_thorn2_2: () => ({
          kind: maxCharges(chess, def) > 1 ? 'charges' : 'instant',
          // The skill's `AbilitySelectableGroup` (공식 클라에서 확인: `_DoCastInternal` tries its configs in order and casts the
          // first whose ability is ready and whose trigger finds a target) holds [0] `Token`, a RangedAttack whose trigger and
          // selector are an `AdvancedSelector` of `_targetMotion` 1 — a ground enemy only —, and [1] `Mark`, a
          // ProjectileToTileAbility behind a self trigger (always found) whose `TileSelector` picks its tile as the cast starts
          // (farthestForward). So a ground enemy in range at the cast's start is the target; with none — no enemy, or flying
          // ones only — the unit goes to the tile, even if a ground enemy steps in before the strike. Both selectors'
          // AutoLoadBoxRange has `_extendable` off and the skill no range id: her own range without any 攻击距离 extend
          // (battle.ownRangeKeys)
          onStart({ battle, unit, skill }) {
            const keys = battle.ownRangeKeys(unit);
            const list = battle.enemiesInKeys([...keys], unit, unit.profile).filter((e) => !e.isFlying);
            sortEnemyTargets(battle, unit, list, null);
            const enemy = list[0] ?? null;
            skill.castPick = { enemy, tile: enemy ? null : farthestForward(battle, unit, keys) };
          },
          onStrike({ battle, unit, skill }) {
            /** @type {{ x: number, y: number } | null} */
            let t = skill.castPick?.tile ?? null;
            /** @type {Unit | null} */
            const pick = skill.castPick?.enemy ?? null;
            if (pick) {
              t = pick.alive ? pick : null;
              if (!t) {
                // Token selects again as it strikes (`_selectTargetTiming` 1 BEFORE_SPELL_START, `_selectTargetSource` 2
                // INPUT_TARGET): its range box moved onto the fallen target (`PhysicsRange.DoFindTargets_DISPOSE` sets the box
                // at the given position) — a ground enemy there takes it; with none the unit goes to the tile under the
                // target's last position (`RangedAttack.DoCastOnTargets`: `_emitToInputRootTileWhenTargetIsInvalid`, the input
                // position updated as it strikes — `UpdateTargets(true)`). 공식 클라에서 확인; the box placed on its tile
                const r = Math.round(pick.y), c = Math.round(pick.x);
                const near = battle.enemiesInKeys(absoluteRangeKeys(unit.rangeGrid || [[0, 0]], r, c, unit.dir, 0), unit, unit.profile).filter((e) => !e.isFlying);
                sortEnemyTargets(battle, unit, near, null);
                t = near[0] ?? { x: c, y: r };
              }
            }
            if (!t) return;
            // `key`: the fx re-sent every second as the unit drifts and grows is this one zone — the client updates it in
            // place instead of stacking a new layer each second (render/fx/zones.js; community report of 2026-10-06)
            const key = `thorn2:${unit.id}:${unit.mem.zoneSeq = (unit.mem.zoneSeq ?? 0) + 1}`;
            const atk = unitAtk(unit), x0 = unit.x, y0 = unit.y;
            throwUnit(battle, unit, t, 1, { key, r: r0, dur: baseDur + extend(battle, unit), onReach: (x, y, dur) => {
              // it drifts away from her deployment tile ("移动方向始终为远离棘刺部署位置中心的方向"): from where she stood at the throw to
              // where it reached (Thorn2S2AdvancedMovement.DealReached)
              const dx = x - x0, dy = y - y0, len = hypot(dx, dy) || 1;
              const vx = (dx / len) * speed, vy = (dy / len) * speed;
              driftArea(battle, unit, { type: 'drift', x, y, dur, key }, atk, vx, vy);
              return { v: [vx, vy] };
            } });
          },
        }),
      }),
      talents: [
        { install(battle, unit) {
          permBuff(battle, unit, 'thorn2:mind', { atkPct: num(t0.atk) });
          // thorn2_t_1 gives thorn2_t_1[effect] (overrideEffectKey thorn2_weapon_buff_05) while projectile_extend_cur reaches
          // projectile_extend_max, and finishes it below: the extension her zones get now, at its cap — a buff without mods
          // for the client's effect (render/fxstatus.js KEY_FX)
          const max = num(t0.projectile_extend_max, Infinity);
          if (Number.isFinite(max) && max > 0) whileOn(battle, unit, AURA_IV, () => {
            if (extend(battle, unit) >= max - 1e-9) battle.addBuff(unit, { key: 'thorn2:full', duration: AURA_DUR, refresh: 'replace', visible: true });
          });
        } },
        { install(battle, unit) { // 视界
          const cnt = num(t1.cnt, 6);
          const ally = num(t1.attack_speed_ally), allyX = num(t1.attack_speed_ally_extra), foe = num(t1.attack_speed_enemy), foeX = num(t1.attack_speed_enemy_extra);
          // ALC-Y `uniequip_003_thorn2` stages 2 / 3 (their talent change of 视界, whose hidden part carries
          // thorn2_e_003_deploy): "自身部署时向攻击范围内正前方最远地块投掷一个特殊炼金单元，处于特殊炼金单元落点与周围8格内…受到的
          // 攻击速度效果翻倍" — as she is born (ON_OWNER_BORN: her last one retired, `RetireThorn2ExtraProjectile`) one unit on the
          // farthest tile straight ahead in her range; the doubled effect also on that tile and the 8 around it while she is
          // on the field, from the moment the unit reaches its tile (its record's `inTime` after the throw: extraKey), not during its flight
          // [추정·CN: Thorn2ExtraProjectile / Thorn2CardTalent exist only in the CN client's protected code, not read — when
          // the tiles join the aura is not settled by their names; maintainer decision 2026-12-03: from the reach. The
          // reached unit is also a point of her S3 area (`unit.mem.thorn2Extra`, read by skchr_thorn2_3 above);
          // docs/rules/diy.md 「쏜즈 더 로드스타·르무엔 새 모듈」]
          const special = chess?.module?.id === 'uniequip_003_thorn2' && !!talentRec(chess, 1)?.fromModule;
          /** the special unit's tile once it has reached it @returns {{ x: number, y: number } | null} */
          const landed = () => unit.mem.thorn2Extra ?? null;
          /** the unit still in flight (cancelled by her next deployment) @type {{ cancel: () => void } | null} */
          let flight = null;
          const roads = roadTiles(battle, cnt);
          /** @param {number} r @param {number} c */
          const doubled = (r, c) => {
            if (roads.set.has(r * COLS + c)) return true;
            const l = landed();
            return !!l && Math.abs(r - l.y) <= 1 && Math.abs(c - l.x) <= 1;
          };
          // the official Talent/2 tiles_ally (CharacterSharedTileAuraAbility `_showEffectWhenAttach`) shows thorn2_buff on the
          // tiles her card chose as she deploys (roadTiles above): `cells` [[x, y, up]…] in its order — the row tiles, then the
          // column tiles with `up` 1 (render/fx/kitofficial.js 'roadTiles')
          battle.on('deploy', (c) => {
            if (c.unit !== unit || c.move) return;
            unit.mem.thorn2Extra = null;
            flight?.cancel();
            flight = null;
            // `AssignFarthestForwardTileInAnchorRangeToBB` (`_useOwnerAsAnchor`): the same pick as S2's tile, in her own range
            // without any 攻击距离 extend [추정·CN: the node's body exists only in the CN client's protected code and its fields
            // name no range — the client's EN nodes that read a unit's attack range (`CreateBuffInRange` `_useAttackRange`)
            // take the ability's range id with no extend, and at her birth no skill runs: her own range, battle.ownRangeKeys]
            const target = special ? farthestForward(battle, unit, battle.ownRangeKeys(unit)) : null;
            // the special unit thrown to its tile (projectile_chr_thorn2_e003_s1 / _s2 / _s3 by her skill, drawn by
            // render/fx/kitofficial.js 'thorn2Extra': its reach effect `reach` s later)
            const reach = target ? Number(shotRecord(unit, extraKey(selectedId(chess, unit.def))).inTime) : 0;
            if (!(reach >= 0)) throw new Error(`${unit.def?.charId}: ${extraKey(selectedId(chess, unit.def))} without its \`inTime\` (tools/local-extract/enemy_projectiles.py)`);
            if (target) battle.fx('thorn2Extra', { x: target.x, y: target.y, id: unit.id, reach });
            // Talent/2 global_ally `_passiveBuffs` thorn2_t_2[audio]: its PlayAudio thorn2_t_2_start as the talent attaches
            battle.fx('kitHit', { x: unit.x, y: unit.y, id: unit.id, k: 'thorn2:t2' });
            const R = battle.rect;
            const cells = [...roads.row.map((k) => [k % COLS, Math.floor(k / COLS)]), ...roads.col.map((k) => [k % COLS, Math.floor(k / COLS), 1])];
            if (cells.length) battle.fx('roadTiles', { x: unit.x, y: unit.y, id: unit.id, cells });
            if (!target) return;
            // as it reaches: its tile and the 8 around it join (the talent's tile aura takes them as its extra tiles —
            // `ChoseTileDatas.extraTiles`, `CharacterSharedTileAuraAbility._RefreshExtraTileEffects`, names only), their
            // thorn2_buff with them (the tiles not already on a straight road)
            flight = battle.after(reach, () => {
              flight = null;
              if (!on(unit)) return;
              const more = [];
              for (let r = Math.max(R.r0, target.y - 1); r <= Math.min(R.r1, target.y + 1); r++) {
                for (let cc = Math.max(R.c0, target.x - 1); cc <= Math.min(R.c1, target.x + 1); cc++) if (!doubled(r, cc)) more.push([cc, r]);
              }
              unit.mem.thorn2Extra = target;
              if (more.length) battle.fx('roadTiles', { x: unit.x, y: unit.y, id: unit.id, cells: more });
            }, { owner: unit });
          }, { owner: unit });
          whileOn(battle, unit, AURA_IV, () => {
            for (const a of battle.alliesFor(unit)) {
              const v = ally + (doubled(a.tileR, a.tileC) ? allyX : 0);
              if (v) battle.addBuff(a, { key: 'thorn2:vision', duration: AURA_DUR, mods: { aspd: v } });
            }
            for (const e of battle.enemies) {
              if (!e.alive || e.hidden) continue;
              const v = foe + (doubled(Math.round(e.y), Math.round(e.x)) ? foeX : 0);
              if (v) battle.addBuff(e, { key: 'thorn2:vision', duration: AURA_DUR, mods: { aspd: v } });
            }
          });
        } },
      ],
      install(battle, unit) {
        const sp = num(tm.sp_recovery_per_sec);
        if (sid === 'skchr_thorn2_3') { // S3 被动效果：攻击范围扩大 (her own range, so also the DEFAULT trigger range)
          const g = skillGrid(chess, def);
          if (g) { unit.rangeGrid = g; battle.refreshRange(unit); }
        }
        if (sp > 0) toggleBuff(battle, unit, 'thorn2:module', () => on(unit) && alchemyOut(battle), { spRecoveryFlat: sp });
      },
    };
  },
};
