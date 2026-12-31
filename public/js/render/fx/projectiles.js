// public/js/render/fx/projectiles.js — FxSystem shots, boomerangs, mortar shells and impacts.
// Installed on FxSystem.prototype by ./system.js (a method container: never instantiated; `this` is the effect system).

/**
 * @import { FxSystem } from './system.js'
 * @import { Camera } from '../projection.js'
 * @typedef {{ [key: string]: any }} Proj a flying shot's record (any: one pooled record for every look, its fields set per look — not split yet) (pooled with its sprites; render/fxgame.js's trail records
 *   are read by lobZ / flightSink the same way)
 * @typedef {{ lookupDef?: (info: FxView['info']) => unknown } | null | undefined} DefCtx the effect context's data lookup
 * @typedef {{ x: number, y: number, z?: number, hover?: number, _headTiles?: number, id?: string | number, isEnemy?: boolean,
 *   flags?: number, facing?: number, visFacing?: number, dir?: string | null, face?: import('../../../../shared/faceTurn.js').FaceState | null,
 *   info?: { skillIndex?: number, dir?: string, side?: string, form?: string | null, [key: string]: unknown } | null, _fxSkillOn?: boolean,
 *   _fxCombat?: boolean, _fxShotMode?: string | null, _fxShotSig?: string | null }} FxView a unit view as these read it (render/units.js UnitView), or a bare place
 * @typedef {{ look: string, tint: number, glow: number, len: number, width: number, head: number, trail?: number,
 *   muzzle?: number, hit?: string, arc?: number, smoke?: number }} ProjSpec a projectile kind's look (style.js PROJ)
 */

import { PROJ } from '../style.js';
import { SHOT_HEIGHT, bodyZ, feetZ, liftX } from './camera.js';
import { clamp } from '../util.js';
import { projSpeed, enemyProjSpeed, opProjSpeed, opShot } from './speeds.js';
import { shotOf } from './shotslow.js';
import { UF } from '../../../../shared/constants.js';
import { shotEnds } from '../../../../shared/shotFlight.js';
import { loadedTexture } from '../url-texture.js';
import { boomerangThrown, boomerangCaught } from '../heldWheel.js'; // local patch: the 回环射手's held boomerang

const MAX_PROJ = 260;

/** Trail particles (and boomerang afterimages) per real second of one flying projectile (cosmetic). */
const TRAIL_HZ = 36;

/** Real seconds a shot lingers after arriving: the tracer shrinks into the target, the head fades (short shots read). */
const SHOT_FADE = 0.08;

/** Boomerang: spin (rad per real s), sideways bow of each leg (tiles, at ≥ 2 tiles range), safety lifetime (real s). */
const BOOM_SPIN = 22, BOOM_BOW = 0.35, BOOM_MAX_T = 6;

/** Bombard shell: share of its flight spent rising from the shooter, and the height it climbs / falls from (tiles). */
const SHELL_RISE = 0.34, SHELL_UP = 5.5;

/** 蕾缪安 S3 shell (fx 'bombardShell'); `look` 'mortar' is its own flight (_stepMortar). */
const BOMBARD_SHELL = Object.freeze({ look: 'mortar', tint: 0xfff2d8, glow: 0xff9c33, trail: 0xffb35c, smoke: 0x3a3430, len: 1.3, width: 0.3, head: 0.56 });

/**
 * 2026-10-24 (maintainer report: 流星's normal attack flew a glowing light, not an arrow): the client's generic arrow
 * projectile_arrow (data/chess.json `shot` key) plays no effect (`_mainEffect` empty); its Body's SpriteRenderer draws the
 * sprite projectile_arrow_new (battle/[pack]common, 100 px per unit, point to the right) at scale 0.4 — a thin dark arrow
 * without glow, trail or muzzle flash, turned to its flight on its parabola (ParacurveMovement). Drawn as that sprite from
 * the local extract (data/local-assets.json battle/common); without it the tracer stays.
 */
const ARROW_KEY = 'projectile_arrow';
const ARROW_SPEC = Object.freeze({ ...PROJ.arrow, look: 'sprite', muzzle: 0 });
const ARROW_TILES_PER_PX = 0.4 / 100;

/** The skill a view's unit has (UnitInfo `skillIndex`), 0 without one or without a view. @param {{ info?: { skillIndex?: unknown } | null } | null | undefined} src */
export function skillIdx(src) {
  const i = src?.info?.skillIndex;
  return typeof i === 'number' && Number.isInteger(i) ? i : 0;
}

/**
 * The shot record view `src` attacks with now (speeds.js opShot: its mode's; a summon's skill one by UnitInfo `skillId`, a
 * summon's prefab mode one by `_fxShotMode` — the mode its last 'atk' named, `_fxShotSig` the ability it named: render/fxgame.js onEvent).
 * @param {unknown} def @param {FxView} src
 */
function viewShot(def, src) {
  const id = src.info?.skillId;
  return opShot(def, !!src._fxSkillOn, skillIdx(src), typeof id === 'string' ? id : null, src._fxShotMode ?? null, src._fxShotSig ?? null);
}

/**
 * 2026-10-16: the speed of operator view `src`'s shot at `tgt` the sim flies (render/fx/speeds.js opProjSpeed: its
 * data/chess.json `shot` of the mode it attacks in, render/fxgame.js keeping `_fxSkillOn`), 0 = no flight, null = not read.
 * @param {DefCtx} ctx @param {FxView} src @param {FxView} tgt @param {number} dist
 */
export function shotSpeedOf(ctx, src, tgt, dist) {
  let def;
  try { def = ctx?.lookupDef?.(src.info) ?? null; } catch { def = null; }
  // the swing's own word that its main target is an enemy it blocks (render/fxgame.js `_fxCombat`, the sim's 'swing' 7th field), and
  // this target blocked within reach: another target of that swing the sim flies at is held by someone else or stands apart
  const blockedNear = !!(src._fxCombat && tgt && tgt.isEnemy && ((tgt.flags ?? 0) & UF.BLOCKED) && dist <= 1.2);
  const skillId = typeof src.info?.skillId === 'string' ? src.info.skillId : null;
  return opProjSpeed(def, { skillOn: !!src._fxSkillOn, skillIndex: src.info?.skillIndex, skillId, mode: src._fxShotMode ?? null, signal: src._fxShotSig ?? null, blockedNear });
}

/**
 * 2026-11-18 (official client — BasicMovement.OnInit / ParacurveMovement.OnInit; docs/rules/sim.md 「투사체의 출발·도착 점」): how
 * far the sim flies operator view `src`'s shot at `tgt` — from its muzzle (opShot `from`) to `tgt`'s hit point (its record's
 * `hitAt`, in attack mode `mode`) on the board, shared/shotFlight.js shotEnds as the sim's server/sim/ai.js takes it — or
 * null when the data has no muzzle (unit to unit, as the sim then flies it).
 * @param {DefCtx} ctx @param {FxView} src @param {FxView} tgt @param {string | null} [mode]
 */
export function shotFlightOf(ctx, src, tgt, mode = null) {
  let def;
  try { def = ctx?.lookupDef?.(src.info) ?? null; } catch { def = null; }
  return recFlightOf(ctx, viewShot(def, src), src, tgt, mode);
}

/** A view as shotFlightOf takes it. @typedef {Parameters<typeof shotFlightOf>[1]} ShotView */

/**
 * The spot an 'atk' with no target fires its projectile at — where its target stood as the swing began (the 13th and 14th fields:
 * server/sim/ai.js shootAt) — as the target of a shot at no unit, or null.
 * @param {ArrayLike<unknown>} e @returns {{ x: number, y: number, z: number, alive: false } | null}
 */
export function atkSpot(e) {
  return e[2] == null && Number.isFinite(e[12]) && Number.isFinite(e[13]) ? { x: Number(e[12]), y: Number(e[13]), z: 0, alive: false } : null;
}

/** A unit record's hit points (`hitAt`), or null. @param {unknown} def */
const hitAtOf = (def) => (def && typeof def === 'object' ? /** @type {{ hitAt?: unknown }} */ (def).hitAt ?? null : null);

/** Whether view `v` is an enemy's (its model faces `visFacing`, the sim's ai.js modelLr). @param {ShotView} v */
const enemyView = (v) => !!(v.isEnemy || v.info?.side === 'enemy');

/**
 * The ends of shot record `p` (data/chess.json `shot.base` / `skills[i]`: its `from`) from view `src` at unit view `tgt` as
 * shared/shotFlight.js shotEnds takes them — the target's hit point by its record's `hitAt` in attack mode `mode` — or null
 * without the record's muzzle or a target. Each end on the side its model faces now, as the sim's ai.js shotEnd: an
 * operator's / summon's `face`, an enemy's `visFacing` (its walk, casts, swings and pushes turned it, render/units.js).
 * @param {DefCtx} ctx @param {Parameters<typeof shotEnds>[0] | undefined} p @param {ShotView} src @param {ShotView} tgt @param {string | null} [mode]
 */
function endsOf(ctx, p, src, tgt, mode = null) {
  if (!p || !p.from || !tgt) return null;
  let tdef;
  try { tdef = tgt.info ? ctx?.lookupDef?.(tgt.info) ?? null : null; } catch { tdef = null; }
  const enemy = enemyView(tgt);
  // (the shooter's and the target's model side as the events turned them — `face` / `visFacing`, kept the sim's way: shared/faceTurn.js)
  return shotEnds(p, { x: src.x, y: src.y, dir: src.dir ?? src.info?.dir, face: src.face ?? null, lr: !src.face && enemyView(src) ? src.visFacing ?? null : null },
    { x: tgt.x, y: tgt.y, dir: enemy ? null : tgt.dir ?? tgt.info?.dir, face: enemy ? null : tgt.face ?? null, lr: enemy ? tgt.visFacing ?? null : null, hitAt: hitAtOf(tdef), mode });
}

/**
 * 2026-12-14: shotFlightOf for a given shot record `p` — a kit's own projectile (render/fxgame.js skillShotOut: data/chess.json
 * `shot.skills[i]`, as the kit's shotPath flies it), or null without its muzzle.
 * @param {DefCtx} ctx @param {Parameters<typeof shotEnds>[0] | undefined} p @param {ShotView} src @param {ShotView} tgt @param {string | null} [mode]
 */
export function recFlightOf(ctx, p, src, tgt, mode = null) {
  const e = endsOf(ctx, p, src, tgt, mode);
  return e ? Math.hypot(tgt.x + e.to[0] - src.x - e.from[0], tgt.y + e.to[1] - src.y - e.from[1]) : null;
}

/**
 * 2026-12-14: how far an enemy's normal-attack shot flies, as the sim's ai.js enemyShotEnds — from its model point at the strike
 * of the ability it swings (data/enemies.json `attackAnim` of prefab mode `emode`, its `combat` one when `combat`: the record's
 * `from`, a DuoRangedAttack's `second` shot its `duo.from`; tools/build-data.mjs enemyShotFroms) to the hit point of `tgt`
 * (its record by `ctx`, in attack mode `tmode`) — or null without the point (unit to unit). `point`: the index in the record's
 * mount group (`fromGroup.pts`) of the point the sim shot from (the 'atk' event's 11th field, ai.js mountGroupFrom: 假想敌：茧),
 * which stands for its `from`.
 * @typedef {{ from?: unknown, combat?: ERec | null, duo?: { from?: unknown } | null, fromGroup?: { pts?: unknown[] } | null }} ERec an
 *   enemy attack record (its `from`)
 * @param {DefCtx} ctx @param {{ attackAnim?: ERec & { modes?: Record<string, ERec | null> | null } } | null | undefined} def the
 *   shooter's data/enemies.json record
 * @param {ShotView} src @param {ShotView} tgt
 * @param {string | null} emode @param {boolean} combat @param {boolean} second @param {string | null} [tmode] @param {number | null} [point]
 */
export function enemyFlightOf(ctx, def, src, tgt, emode, combat, second, tmode = null, point = null) {
  const a = def?.attackAnim;
  if (!a || typeof a !== 'object') return null;
  /** @type {ERec | null | undefined} */
  let r = emode != null && a.modes && typeof a.modes === 'object' && emode in a.modes ? a.modes[emode] : a;
  if (combat && r?.combat) r = r.combat;
  const pts = r?.fromGroup?.pts;
  const gp = Number.isInteger(point) && Array.isArray(pts) ? pts[/** @type {number} */ (point)] : null;
  const from = gp ?? (second && r?.duo ? r.duo.from : r?.from);
  // (the model on the side it faces now: its swing turned it toward its target as it started — ai.js enemyEnds)
  return from ? recFlightOf(ctx, { from }, { x: src.x, y: src.y, isEnemy: src.isEnemy, visFacing: src.visFacing, info: null }, tgt, tmode) : null;
}

/**
 * 2026-12-16: the skill projectile record an enemy kit flies under an 'atk' event of its own kind — 暴鸰's 'droneBomb'
 * (server/sim/content/enemies/fly.js kitBombd: its boomb `proj`, data/enemies.json `skills[i].proj` with its `from` and
 * `speed`) — the record's only skill projectile, or null (none, or more than one: the kind's speed, unit to unit).
 * @param {unknown} def the shooter's data/enemies.json record
 * @returns {{ from?: unknown, speed?: number } | null}
 */
export function enemyKitShotOf(def) {
  const sk = def && typeof def === 'object' ? /** @type {{ skills?: unknown }} */ (def).skills : null;
  if (!Array.isArray(sk)) return null;
  /** @type {{ from?: unknown, speed?: number } | null} */
  let out = null;
  for (const s of sk) {
    const p = s && typeof s === 'object' ? s.proj : null;
    if (!p || typeof p !== 'object') continue;
    if (out) return null;
    out = p;
  }
  return out;
}

/**
 * 2026-12-14 (official client — AdvancedMovement.Comeback / ParacurveMovement.Comeback: back to the thrower's hitMountPoint): how
 * far a 回环射手's boomerang flies back — from the hit point of `tgt` it reached (its spot when the data has no muzzle: the throw
 * flew unit to unit) to thrower `src`'s own hit point, as the sim's ai.js throwBoomerang.
 * @param {DefCtx} ctx @param {ShotView} src @param {ShotView} tgt @param {string | null} [mode]
 */
export function backFlightOf(ctx, src, tgt, mode = null) {
  let def;
  try { def = ctx?.lookupDef?.(src.info) ?? null; } catch { def = null; }
  const at = endsOf(ctx, viewShot(def, src), src, tgt, mode)?.to ?? [0, 0];
  const home = shotEnds(null, { x: 0, y: 0 }, { x: src.x, y: src.y, dir: src.dir ?? src.info?.dir, face: src.face ?? null, hitAt: hitAtOf(def) }).to;
  return Math.hypot(src.x + home[0] - tgt.x - at[0], src.y + home[1] - tgt.y - at[1]);
}

/**
 * 2026-10-23 (official client): the raise height of an operator's shot that flies a parabola (opShot `move` PARACURVE,
 * ParacurveMovement `_raiseHeight` — 灰毫's shell 1), or null (a straight / unread one: the kind's stand-in arc).
 * @param {DefCtx} ctx @param {FxView} src
 */
export function shotArcOf(ctx, src) {
  return shotLobOf(ctx, src)?.arc ?? null;
}

/**
 * The lob of an operator's shot: { arc: `_raiseHeight`, noRaise: `_noRaiseHeightThreshold` } of its PARACURVE shot record
 * (tools/local-extract/enemy_projectiles.py reads both), or null (a straight / unread one).
 * @param {DefCtx} ctx @param {FxView} src
 */
export function shotLobOf(ctx, src) {
  let def;
  try { def = ctx?.lookupDef?.(src.info) ?? null; } catch { def = null; }
  const p = viewShot(def, src);
  return lobOf(p);
}

/**
 * { arc, noRaise } of a projectile record that flies a parabola (data/chess.json / enemies.json shot `move` PARACURVE with
 * `height` and `noRaise`; an enemy binding's projectile with `raise` and `noRaise`), or null when it rises nothing. For a
 * trail record (render/fxgame.js placeTrail, lobZ).
 * @param {{ move?: unknown, height?: unknown, raise?: unknown, noRaise?: unknown } | null | undefined} p
 * @returns {{ arc: number, noRaise: number } | null}
 */
export function lobOf(p) {
  if (!p) return null;
  const h = p.move === 'PARACURVE' ? Number(p.height) : p.move == null || p.move === 'OTHER' ? Number(p.raise) : NaN;
  if (!(h > 0)) return null;
  return { arc: h, noRaise: Number(p.noRaise) };
}

/**
 * [height, d height / d k] of trail record `rec` (render/fxgame.js placeTrail) at flight fraction `k`. A straight one
 * (`arc` 0) runs the line z0 → tz.
 * 2026-10-30 (maintainer report: 号角's and 灰毫's lobs looked off; official client, ParacurveMovement.OnInit): a lob
 * rises `_raiseHeight` H above its start (not above the line's middle) and falls under constant gravity to the target's
 * height — D = max(0, z0 + H − tz), g = 2(√H + √D)² / T², upward speed √(2Hg): an uneven arc, steeper as it comes down;
 * `_inverseParacurve` (a negative `arc`, 跃跃's second boomerang) runs it with g and its speed turned (v − gT). Within
 * `_noRaiseHeightThreshold` of its target at launch it does not rise (H 0: it leaves level and drops to the target's
 * height): `rec.noRaise`, the projectile's own (lobOf: 1.3 tiles for most, 0.8 for “帝国的甲胄”'s projectile_enemy_vtsk, 0.2 for
 * projectile_enemy_acfnc / acrefd); `noRaise` only for a record without one — a hand-written lob (a kit's play, 跃跃's
 * boomerangs, a kind's stand-in arc). In fractions of the flight (T = 1) here; what the arc cannot reach (a target above
 * its top) is closed along the line.
 * @param {Proj} rec @param {number} k @param {number} [noRaise]
 * @returns {number[]}
 */
export function lobZ(rec, k, noRaise = 1.3) {
  const z0 = rec.z0 ?? 0, tz = rec.tz ?? 0;
  if (!rec.arc) return [z0 + (tz - z0) * k, tz - z0];
  if (rec.flat == null) rec.flat = Math.hypot(rec.tx - rec.x0, rec.ty - rec.y0) <= (Number.isFinite(rec.noRaise) ? rec.noRaise : noRaise);
  const H = rec.flat ? 0 : Math.abs(rec.arc), D = Math.max(0, z0 + H - tz), s = Math.sqrt(H) + Math.sqrt(D);
  let G = 2 * s * s, v = 2 * Math.sqrt(H) * s;
  if (rec.arc < 0) { v -= G; G = -G; }
  const miss = tz - (z0 + H - D);   // 0 unless the target is above the arc's top
  return [z0 + v * k - 0.5 * G * k * k + miss * k, v - G * k + miss];
}

/**
 * 深水区 (docs/rules/fx.md 「심해 구역의 바닥 자르기」): how far under the road a flying shot's floor lies — the lowest of its
 * two ends and of its target's feet, never rising again in flight (`prev`). 0 on any other ground, where it is cut at the
 * road as before; only a shot at or from a sunk body goes lower.
 * @param {Proj} rec @param {number} [prev]
 */
export function flightSink(rec, prev = 0) {
  return Math.min(prev, rec.z0 ?? 0, rec.tz ?? 0, rec.tgt?.z ?? 0);
}

/**
 * 2026-11-16 (official client — EffectBehaviour.OnProjectileReached): the reach effects of the projectile an operator's shot
 * flies now that are made on the ground under it where it reached (opShot `ground`: an EffectBehaviour with
 * `_forceReachTargetGround` / `_followTargetGround`, tools/local-extract/enemy_projectiles.py reach_ground — 灰毫's and 号角's
 * shells), or null.
 * @param {DefCtx} ctx @param {FxView} src
 */
export function shotGroundOf(ctx, src) {
  let def;
  try { def = ctx?.lookupDef?.(src.info) ?? null; } catch { def = null; }
  const p = viewShot(def, src);
  return Array.isArray(p?.ground) && p.ground.length ? p.ground : null;
}

/** 2026-10-24: the key of the projectile an operator's shot flies now (opShot `key`), or null. @param {DefCtx} ctx @param {FxView} src */
export function shotKeyOf(ctx, src) {
  let def;
  try { def = ctx?.lookupDef?.(src.info) ?? null; } catch { def = null; }
  const p = viewShot(def, src);
  return p && typeof p.key === 'string' ? p.key : null;
}

/**
 * World columns to add when drawing a point at height `z` over unit `v`'s point (x, y): a shot leaves and meets a model at
 * a drawn height, and a raised point drifts off the upright model toward the board's edges (camera.js liftX). Its flight
 * (time, homing, the boomerang's legs) stays on the units' columns; only the drawing moves.
 */
/** @param {Camera} cam @param {{ z?: number, hover?: number }} v @param {number} x @param {number} y @param {number} z */
const liftDX = (cam, v, x, y, z) => liftX(cam, x, y, (v.z || 0) + (v.hover || 0), z) - x;

export class FxProjectiles {
  // ---- helpers ------------------------------------------------------------------------------------------

  /** @param {number} x @param {number} y @param {number} z @param {{ x: number, y: number, s: number, depth: number }} [out] @this {FxSystem} */
  _proj(x, y, z, out = /** @type {FxSystem} */ (/** @type {unknown} */ (this))._p) { return this.ctx.cam().project(x, y, z, out); }

  /**
   * Ground decals: on a raised top they are drawn with that block row (tiles.surfaceLayer), else in groundFx.
   * @param {PIXI.Container} sp @param {number} y @param {number} z
   * @this {FxSystem}
   */
  _onGround(sp, y, z) {
    let layer = this.ctx.layers.groundFx;
    if (z > 0.12 && this.ctx.surfaceLayer) layer = this.ctx.surfaceLayer(Math.round(y)) || layer;
    if (sp.parent !== layer) layer.addChild(sp);
  }

  /** @param {FxView} view @param {{ x: number, y: number, s: number, depth: number }} [out] @this {FxSystem} */
  _chest(view, out = /** @type {FxSystem} */ (/** @type {unknown} */ (this))._p) {
    const z = (view.z || 0) + (view.hover || 0) + (view._headTiles ? view._headTiles * 0.45 : 0.5);
    return this._proj(view.x, view.y, z, out);
  }

  /**
   * Screen point `frac` of a unit's drawn model height above its feet (SHOT_HEIGHT: beams, a mortar's muzzle).
   * @param {FxView} view @param {number} frac @param {{ x: number, y: number, s: number, depth: number }} [out]
   * @this {FxSystem}
   */
  _bodyPt(view, frac, out = /** @type {FxSystem} */ (/** @type {unknown} */ (this))._p) {
    const p = this._proj(view.x, view.y, (view.z || 0) + (view.hover || 0), out);
    p.y -= (view._headTiles || 1.2) * frac * p.s;
    return p;
  }

  // ---- projectiles -----------------------------------------------------------------------------------------

  /**
   * b.ev 'atk' visual. src/tgt are views (tgt may be null, or a spot: atkSpot). `opts.inverse` (2026-10-10): a boomerang bowing to
   * the other side — 跃跃 S2's second boomerang (sim fx 'caperBoomerang2', client projectile_chr_caper_s2_1 `_inverseParacurve`).
   * @param {FxView | null} src @param {FxView | null} tgt @param {string} kind @param {{ inverse?: boolean } | null} [opts]
   * @this {FxSystem}
   */
  attack(src, tgt, kind, opts = null) {
    if (!src) return;
    // chain: the source is the previous target of the bounce (sim ai.js), so the arc hops unit to unit
    if (kind === 'chain' || kind === 'chainHeal') { if (tgt && tgt !== src) this._beam(src, tgt, kind === 'chainHeal' ? 0x7dffa8 : 0xc9a2ff, 0.22, 1, true); return; }
    // 'beam' = a 锁定攻击范围 AoE's instant hits (阵法术师, 轰击术师: server/sim/professions.js rangeAoe). 2026-10-22 (maintainer report:
    // 薄绿's and 阿罗玛's attacks still flew the old line at each enemy): an operator whose data says its mode's shot does not
    // fly (data/chess.json `shot` move NONE — the client's attack has no projectile) draws none; its hits are the official ones
    if (kind === 'beam') {
      if (tgt && tgt !== src && (src.isEnemy || shotSpeedOf(this.ctx, src, tgt, Math.hypot(tgt.x - src.x, tgt.y - src.y)) !== 0)) this._beam(src, tgt, src.isEnemy ? 0xff7a5a : 0xffe6a8, 0.18, 0.15);
      return;
    }
    let spec = /** @type {Record<string, ProjSpec | undefined>} */ (PROJ)[kind];
    if (!spec || !tgt) {
      if (kind === 'none' || !kind) /** @type {FxSystem} */ (this)._slashAt = src.id;
      return;
    }
    const dx = tgt.x - src.x, dy = tgt.y - src.y;
    const dist = Math.hypot(dx, dy);
    // 2026-10-10: an enemy's shot at its official speed (data/enemies.json `proj`, the sim's flight time); 2026-10-16: an
    // operator's at its mode's (data/chess.json `shot`) — none drawn when the sim lands it at the strike (no projectile)
    let speed = projSpeed(kind), flight = dist;   // flight: the sim's (operator shots: muzzle → hit point, shotFlightOf)
    if (kind === 'enemy' && src.isEnemy) { try { speed = enemyProjSpeed(this.ctx.lookupDef?.(src.info), src.info?.form) || speed; } catch { /* keep */ } }
    else if (kind === 'droneBomb' && src.isEnemy) {
      // 2026-12-16: 暴鸰's bomb flies its skill record as the sim's kitBombd does — its muzzle at the Attack clip's strike →
      // the target's hit point (the enemy model on the side it faces, as ai.js enemyEnds) at the record's speed
      let p = null;
      try { p = enemyKitShotOf(this.ctx.lookupDef?.(src.info)); } catch { p = null; }
      if (p) {
        if (Number(p.speed) > 0) speed = Number(p.speed);
        flight = recFlightOf(this.ctx, /** @type {Parameters<typeof recFlightOf>[1]} */ (p), { x: src.x, y: src.y, isEnemy: true, visFacing: src.visFacing, info: null }, tgt) ?? dist;
      }
    }
    else if (!src.isEnemy && kind !== 'boomerang') {
      const v = shotSpeedOf(this.ctx, src, tgt, dist);
      if (v === 0) return;
      if (v) speed = v;
      flight = shotFlightOf(this.ctx, src, tgt) ?? dist;
      if (shotKeyOf(this.ctx, src) === ARROW_KEY && this._arrowTex()) spec = ARROW_SPEC;
    }
    const pr = this._takeProj();
    const cam = this.ctx.cam();
    const ux = dist > 1e-6 ? dx / dist : (src.facing || 1) >= 0 ? 1 : -1, uy = dist > 1e-6 ? dy / dist : 0;
    const hand = Math.min(0.28, dist * 0.3);   // the weapon is in front of the body
    const look = spec.look;
    pr.kind = kind; pr.spec = spec; pr.src = src; pr.tgt = tgt; pr.rise = 0; pr.rate = 1; pr.gone = false;
    pr.esrc = src.isEnemy ? src.id : null; pr.etgt = tgt.id;
    pr.x0 = src.x + ux * hand; pr.y0 = src.y + uy * hand; pr.z0 = bodyZ(cam, src, SHOT_HEIGHT.launch);
    pr.tx = tgt.x; pr.ty = tgt.y; pr.tz = look === 'shell' ? feetZ(tgt) : bodyZ(cam, tgt, SHOT_HEIGHT.aim);
    pr.ox0 = liftDX(cam, src, pr.x0, pr.y0, pr.z0); pr.otx = look === 'shell' ? 0 : liftDX(cam, tgt, pr.tx, pr.ty, pr.tz);
    pr.t = 0; pr.fade = 0; pr.hit = false; pr.emit = Math.random(); pr.ang = Math.atan2(-uy, ux);   // ≈ on screen (rows run up)
    pr.dur = clamp(flight / speed / this._ts(), 0.04, 1.5);
    pr.arc = look === 'sprite' ? shotArcOf(this.ctx, src) ?? 0 : spec.arc ? spec.arc * clamp(0.45 + dist * 0.18, 0.6, 1.8) : 0;
    pr.glow = spec.glow;
    pr.trailTint = spec.trail ?? spec.glow;
    // boomerang legs: kinematic, from (bx, by, bz) at constant speed towards the target, then back to the thrower
    pr.phase = 0; pr.bx = pr.x0; pr.by = pr.y0; pr.bz = pr.z0; pr.trav = 0; pr.d0 = Math.max(0.1, dist); pr.ux = ux; pr.uy = uy;
    pr.spin = Math.random() * 6;
    pr.bowSign = opts && opts.inverse ? -1 : 1;
    this._dressProj(pr);
    this.projs.push(pr);
    // local patch (maintainer report): the boomerang leaves her hand until this flight ends (_releaseProj; render/heldWheel.js)
    if (look === 'boomerang') { pr.held = src; boomerangThrown(src); }
    if (this.rich) this._muzzle(pr);
  }

  /**
   * A pooled projectile record: trail + halo + core sprites (additive, above units) and a ground shadow.
   * @returns {Proj}
   * @this {FxSystem}
   */
  _takeProj() {
    if (this.projs.length >= MAX_PROJ) this._releaseProj(/** @type {Proj} */ (this.projs.shift()));
    let pr = this.projFree.pop();
    if (!pr) {
      const P = this.P;
      /** @param {string} tex @param {number} ax */
      const add = (tex, ax) => {
        const sp = new P.Sprite(this.tex[tex]);
        sp.anchor.set(ax, 0.5);
        sp.blendMode = P.BLEND_MODES.ADD;
        sp.visible = false;
        return sp;
      };
      const trail = add('tracer', 1), halo = add('glow', 0.5), core = add('orb', 0.5);
      this.projLayer.addChild(trail, halo, core);
      const shadow = new P.Sprite(this.tex.soft);
      shadow.anchor.set(0.5);
      shadow.tint = 0x000000;
      shadow.visible = false;
      this.shadowLayer.addChild(shadow);
      const body = new P.Sprite(P.Texture.EMPTY);   // a sprite projectile (ARROW_SPEC), normal blend
      body.anchor.set(0.5);
      body.visible = false;
      this.projLayer.addChild(body);
      pr = { trail, halo, core, shadow, body };
    }
    return pr;
  }

  /** The official arrow sprite (ARROW_SPEC) once loaded, else null (a manifest not read yet is asked again later). @this {FxSystem} */
  _arrowTex() {
    if (!this._arrowT) {
      let url = null;
      try { url = this.ctx.assets?.localUrl?.('battle/common', 'projectile_arrow_new') ?? null; } catch { url = null; }
      this._arrowT = loadedTexture(this.P, url);
    }
    return this._arrowT;
  }

  /** Textures / tints of a projectile's sprites for its look (shown from its first update). @param {Proj} pr @this {FxSystem} */
  _dressProj(pr) {
    const spec = pr.spec, look = spec.look;
    const thin = look === 'tracer' || look === 'dart';
    const { trail, halo, core, shadow, body } = pr;
    const sprite = look === 'sprite';
    trail.texture = this.tex[thin ? 'tracer' : 'streak'];
    trail.tint = thin ? spec.tint : pr.trailTint;
    trail.visible = look !== 'boomerang' && !sprite;
    halo.texture = this.tex.glow;
    halo.tint = pr.glow;
    halo.visible = !sprite;
    core.texture = this.tex[look === 'boomerang' ? 'boomerang' : thin ? 'dot' : 'orb'];
    core.tint = spec.tint;
    core.rotation = 0;
    core.visible = !sprite;
    shadow.visible = look === 'shell' || look === 'boomerang';
    body.visible = sprite;
    if (sprite) body.texture = this._arrowTex() || this.P.Texture.EMPTY;
    trail.alpha = halo.alpha = core.alpha = shadow.alpha = body.alpha = 0;
  }

  /** @param {Proj} pr @this {FxSystem} */
  _releaseProj(pr) {
    pr.trail.visible = pr.halo.visible = pr.core.visible = pr.shadow.visible = pr.body.visible = false;
    if (pr.held) { boomerangCaught(pr.held); pr.held = null; } // local patch: back in her hand
    pr.src = pr.tgt = null;
    this.projFree.push(pr);
  }

  /**
   * Sim fx 'shotSlow' (render/fx/shotslow.js): the shot it names flies at `rate` of its speed from now, or is gone without
   * landing (`clear`). The official trails take the same event (render/fxgame.js).
   * @param {{ from?: unknown, tgt?: unknown, clear?: unknown, rate?: unknown }} o
   * @this {FxSystem}
   */
  shotSlow(o) {
    const pr = shotOf(this.projs, o);
    if (!pr) return;
    if (o.clear) pr.gone = true;
    else pr.rate = Number(o.rate);
  }

  /** @param {number} dt @this {FxSystem} */
  _updateProjs(dt) {
    if (!this.projs.length) return;
    const cam = this.ctx.cam();
    const rich = this.rich;
    let w = 0;
    for (let i = 0; i < this.projs.length; i++) {
      const pr = this.projs[i];
      const look = pr.spec.look;
      const live = pr.gone ? false : look === 'boomerang' ? this._stepBoomerang(pr, dt, cam, rich)
        : look === 'mortar' ? this._stepMortar(pr, dt, cam, rich) : this._stepShot(pr, dt, cam, rich);
      if (!live) { this._releaseProj(pr); continue; }
      this.projs[w++] = pr;
    }
    this.projs.length = w;
  }

  /**
   * Screen point of a straight / lobbed shot at flight fraction k (a parabola of height `arc` over the line).
   * @param {Proj} pr @param {number} k @param {Camera} cam @param {{ x: number, y: number, s: number, depth: number }} out
   * @this {FxSystem}
   */
  _shotPoint(pr, k, cam, out) {
    const x = pr.x0 + (pr.tx - pr.x0) * k, y = pr.y0 + (pr.ty - pr.y0) * k;
    const z = pr.z0 + (pr.tz - pr.z0) * k + (pr.arc ? pr.arc * 4 * k * (1 - k) : 0);
    return cam.project(x + pr.ox0 + (pr.otx - pr.ox0) * k, y, z, out);   // its ends drawn on the models (liftDX)
  }

  /**
   * One frame of a tracer / orb / shell / dart: placed by flight time (homing on the target), trail behind the head
   * along the path (never longer than the part flown), an arrival burst, then a SHOT_FADE linger in the target.
   * @param {Proj} pr @param {number} dt @param {Camera} cam @param {boolean} rich
   * @this {FxSystem}
   */
  _stepShot(pr, dt, cam, rich) {
    const spec = pr.spec, look = spec.look;
    pr.t += dt * pr.rate;
    const tg = pr.tgt;
    // a slowed shot whose target fell: the sim's fizzled (the view would crawl on to the empty spot)
    if (pr.rate < 1 && !pr.hit && (!tg || tg.destroyed || tg.alive === false)) return false;
    if (tg && !tg.destroyed && tg.alive !== false) {
      pr.tx = tg.x; pr.ty = tg.y; pr.tz = look === 'shell' ? feetZ(tg) : bodyZ(cam, tg, SHOT_HEIGHT.aim);
      if (look !== 'shell') pr.otx = liftDX(cam, tg, pr.tx, pr.ty, pr.tz);
    }
    const k = Math.min(1, pr.t / pr.dur);
    if (k >= 1 && !pr.hit) { pr.hit = true; pr.fade = 0; this._impact(pr, cam); }
    let fk = 0;
    if (pr.hit) { pr.fade += dt; fk = pr.fade / SHOT_FADE; if (fk >= 1) return false; }
    const p = this._shotPoint(pr, k, cam, this._p);
    const kb = Math.max(0, k - (pr.arc ? 0.12 : 0.25));
    const q = this._shotPoint(pr, kb, cam, this._q);
    const s = p.s, px = p.x, py = p.y;
    const seg = Math.hypot(px - q.x, py - q.y);
    if (seg > 0.5) pr.ang = Math.atan2(py - q.y, px - q.x);
    const thin = look === 'tracer' || look === 'dart';
    const flown = k > kb ? seg * (k / (k - kb)) : 0;
    const L = Math.min(spec.len * s, flown) * (1 - fk);
    const tr = pr.trail;
    tr.position.set(px, py);
    tr.rotation = pr.ang;
    tr.scale.set(Math.max(0.001, L / 128), (spec.width * s) / (thin ? 16 : 20));
    tr.alpha = (thin ? 1 : 0.85) * (1 - fk);
    const hs = spec.head * s;
    const halo = pr.halo;
    halo.position.set(px, py);
    halo.scale.set((hs / 128) * (1 + 0.12 * Math.sin(pr.t * 40)));
    halo.alpha = 0.85 * (1 - fk);
    const core = pr.core;
    core.position.set(px, py);
    if (thin) core.scale.set((hs * 0.5) / 32);
    else if (look === 'shell') { core.rotation = pr.ang; core.scale.set((hs * 0.85) / 64, (hs * 0.55) / 64); }   // a shell along its flight
    else core.scale.set((hs * 0.62) / 64);
    core.alpha = 1 - fk;
    if (look === 'sprite') {
      // the arrow is gone as it reaches (no linger in the target)
      const b = pr.body;
      b.position.set(px, py);
      b.rotation = pr.ang;
      b.scale.set(s * ARROW_TILES_PER_PX);
      b.alpha = pr.hit ? 0 : 1;
    }
    if (look === 'shell') {
      // its shadow on the ground under it: bigger and darker the lower it flies
      const gx = pr.x0 + (pr.tx - pr.x0) * k, gy = pr.y0 + (pr.ty - pr.y0) * k;
      const g = cam.project(gx, gy, this._groundZ(gx, gy) + 0.01, this._g);
      const near = 1 - clamp((pr.arc * 4 * k * (1 - k)) / Math.max(0.3, pr.arc), 0, 1);
      const r = g.s * (0.17 + 0.13 * near);
      const sh = pr.shadow;
      sh.position.set(g.x, g.y);
      sh.scale.set((r * 2) / 128, (r * 0.9) / 128);
      sh.alpha = (0.32 + 0.3 * near) * (1 - fk);
    }
    if (rich && !pr.hit && !thin && look !== 'sprite') {
      pr.emit += dt * pr.rate * TRAIL_HZ;   // by its flight: a held shot leaves no pile of motes
      for (let n = 0; pr.emit >= 1 && n < 2; n++) {
        pr.emit -= 1;
        if (!this._room()) { pr.emit = 0; break; }
        if (look === 'shell') this._puff(px, py, s, pr.trailTint, spec.smoke, n);
        else this._mote(px, py, s, pr.trailTint, spec.width);
      }
    }
    return true;
  }

  /**
   * 回环射手 (sim ai.js throwBoomerang): out to the (moving) target at the boomerang speed, a hit flash, then back to the
   * thrower's current position at the return speed (PRTS 跃跃: 15 out, 3.75 back); gone when caught. Without its thrower
   * (docs/rules/sim.md 「던진 사람이 쓰러진 부메랑」) it stops where it would turn, or where she last stood. Each leg bows sideways (left of its own
   * direction, so out and back form a loop); it spins, leaves afterimages and a shadow.
   * @param {Proj} pr @param {number} dt @param {Camera} cam @param {boolean} rich
   * @this {FxSystem}
   */
  _stepBoomerang(pr, dt, cam, rich) {
    const spec = pr.spec;
    pr.t += dt;
    if (pr.t > BOOM_MAX_T) return false;
    const step = projSpeed(pr.phase ? 'boomerangReturn' : pr.kind) * this._ts() * dt;
    // her hand is free of it as she goes: set again, she holds a fresh one
    const sv = pr.src;
    if (pr.held && (!sv || sv.destroyed || sv.alive === false)) { boomerangCaught(pr.held); pr.held = null; }
    let gx, gy, gz;
    if (pr.phase === 0) {
      const tg = pr.tgt;
      if (tg && !tg.destroyed && tg.alive !== false) { pr.tx = tg.x; pr.ty = tg.y; pr.tz = bodyZ(cam, tg, SHOT_HEIGHT.aim); }
      gx = pr.tx; gy = pr.ty; gz = pr.tz;
    } else {
      if (pr.held && sv) { pr.tx = sv.x; pr.ty = sv.y; pr.tz = bodyZ(cam, sv, SHOT_HEIGHT.launch); }
      gx = pr.tx; gy = pr.ty; gz = pr.tz;
    }
    const dx = gx - pr.bx, dy = gy - pr.by, dz = gz - pr.bz;
    const d = Math.hypot(dx, dy, dz);
    if (d <= step) {
      pr.bx = gx; pr.by = gy; pr.bz = gz;
      if (pr.phase === 1) { if (pr.held) this._catch(pr, cam); return false; }
      this._impact(pr, cam);
      // turn back: the next leg runs from here to the thrower (one already gone: it stops here)
      if (!pr.held || !sv) return false;
      pr.tx = sv.x; pr.ty = sv.y; pr.tz = bodyZ(cam, sv, SHOT_HEIGHT.launch);
      const bx = sv.x - gx, by = sv.y - gy;
      const bd = Math.hypot(bx, by);
      pr.phase = 1; pr.trav = 0; pr.d0 = Math.max(0.1, bd);
      if (bd > 1e-6) { pr.ux = bx / bd; pr.uy = by / bd; } else { pr.ux = -pr.ux; pr.uy = -pr.uy; }
    } else {
      pr.bx += (dx / d) * step; pr.by += (dy / d) * step; pr.bz += (dz / d) * step;
      pr.trav += step;
    }
    const arcK = Math.sin(clamp(pr.trav / pr.d0, 0, 1) * Math.PI);
    const bow = arcK * BOOM_BOW * Math.min(1, pr.d0 / 2) * (pr.bowSign || 1);
    const x = pr.bx - pr.uy * bow, y = pr.by + pr.ux * bow, z = pr.bz + arcK * 0.12;
    const p = cam.project(x, y, z, this._p);
    const px = p.x, py = p.y, hs = spec.head * p.s;
    pr.spin += BOOM_SPIN * dt;
    const core = pr.core;
    core.position.set(px, py);
    core.rotation = pr.spin;
    core.scale.set(hs / 64);
    core.alpha = 1;
    const halo = pr.halo;
    halo.position.set(px, py);
    halo.scale.set((hs * 1.5) / 128);
    halo.alpha = 0.4;
    const g = cam.project(x, y, this._groundZ(x, y) + 0.01, this._g);
    const sh = pr.shadow;
    sh.position.set(g.x, g.y);
    sh.scale.set((g.s * 0.4) / 128, (g.s * 0.18) / 128);
    sh.alpha = 0.22;
    if (rich) {
      pr.emit += dt * TRAIL_HZ;
      if (pr.emit >= 1) {
        pr.emit = Math.min(1, pr.emit - 1);
        if (this._room()) {
          const o = this._o();
          o.tint = spec.glow; o.life = 0.14; o.s0 = hs / 64; o.s1 = (hs / 64) * 0.9; o.a0 = 0.4; o.rot = pr.spin;
          this.particle('boomerang', px, py, o);
        }
      }
    }
    return true;
  }

  /**
   * One frame of a 蕾缪安 bombard shell: a long flight first streaks up out of the shooter (`rise` of it, following
   * her); then it falls onto its spot, faster and faster, its shadow growing there. It ends at the impact — the
   * explosion (and the end of its lock) is the sim's own 'bombard' fx.
   * @param {Proj} pr @param {number} dt @param {Camera} cam @param {boolean} rich
   * @this {FxSystem}
   */
  _stepMortar(pr, dt, cam, rich) {
    const spec = pr.spec;
    pr.t += dt;
    const k = pr.t / pr.dur;
    if (k >= 1) return false;
    let x, y, z, zq;
    if (k < pr.rise) {
      const u = k / pr.rise, ub = Math.max(0, u - 0.25);
      const sv = pr.src;
      if (sv && !sv.destroyed) { pr.x0 = sv.x; pr.y0 = sv.y; pr.ox0 = liftDX(cam, sv, pr.x0, pr.y0, pr.z0); }
      x = pr.x0 + pr.ox0; y = pr.y0;
      z = pr.z0 + SHELL_UP * (1 - (1 - u) * (1 - u));          // out of the barrel fast, slowing as it climbs
      zq = pr.z0 + SHELL_UP * (1 - (1 - ub) * (1 - ub));
    } else {
      const u = (k - pr.rise) / (1 - pr.rise), ub = Math.max(0, u - 0.25);
      x = pr.tx; y = pr.ty;
      z = pr.tz + SHELL_UP * (1 - u * u);                       // falling faster and faster
      zq = pr.tz + SHELL_UP * (1 - ub * ub) + 0.3;
      const g = cam.project(x, y, pr.tz + 0.01, this._g);
      const r = g.s * (0.12 + 0.3 * u);
      const sh = pr.shadow;
      sh.visible = true;
      sh.position.set(g.x, g.y);
      sh.scale.set((r * 2) / 128, (r * 0.9) / 128);
      sh.alpha = 0.12 + 0.36 * u;
    }
    const p = cam.project(x, y, z, this._p);
    const q = cam.project(x, y, zq, this._q);
    const s = p.s, px = p.x, py = p.y;
    const seg = Math.hypot(px - q.x, py - q.y);
    if (seg > 0.5) pr.ang = Math.atan2(py - q.y, px - q.x);
    const tr = pr.trail;
    tr.position.set(px, py);
    tr.rotation = pr.ang;
    tr.scale.set(Math.max(0.001, Math.min(spec.len * s, seg * 1.6) / 128), (spec.width * s) / 20);
    tr.alpha = 0.95;
    const hs = spec.head * s;
    pr.halo.position.set(px, py);
    pr.halo.scale.set((hs / 128) * (1 + 0.15 * Math.sin(pr.t * 50)));
    pr.halo.alpha = 0.95;
    pr.core.position.set(px, py);
    pr.core.rotation = pr.ang;
    pr.core.scale.set((hs * 0.85) / 64, (hs * 0.5) / 64);
    pr.core.alpha = 1;
    if (rich) {
      pr.emit += dt * TRAIL_HZ;
      for (let n = 0; pr.emit >= 1 && n < 2; n++) {
        pr.emit -= 1;
        if (!this._room()) { pr.emit = 0; break; }
        this._puff(px, py, s, spec.trail, spec.smoke, n);
      }
    }
    return true;
  }

  /** Flash at the shooter as a shot leaves (tracers: an oriented muzzle cone). Cosmetic. @param {Proj} pr @this {FxSystem} */
  _muzzle(pr) {
    const spec = pr.spec, look = spec.look;
    if (!spec.muzzle) return;
    const cam = this.ctx.cam();
    const p = cam.project(pr.x0 + pr.ox0, pr.y0, pr.z0, this._g);
    const px = p.x, py = p.y, s = p.s;
    if (look === 'tracer') {
      const q = cam.project(pr.tx + pr.otx, pr.ty, pr.tz, this._q);
      this.particle('muzzle', px, py, { tint: spec.muzzle, life: 0.09, s0: (s / 64) * 0.55, s1: (s / 64) * 0.72, a0: 1, a1: 0, rot: Math.atan2(q.y - py, q.x - px), anchorX: 0.19 });
      this.particle('glow', px, py, { tint: spec.muzzle, life: 0.1, s0: (s / 128) * 0.45, s1: (s / 128) * 0.7, a0: 0.9, a1: 0 });
    } else {
      this.particle('glow', px, py, { tint: pr.glow === spec.glow ? spec.muzzle : pr.glow, life: 0.16, s0: (s / 128) * 0.45, s1: (s / 128) * 0.8, a0: 0.9, a1: 0 });
      if (look === 'shell') this.smoke(px, py, s * 0.28, spec.smoke ?? 0x2a2522, 0.3);
    }
  }

  /** Arrival burst of a shot (PROJ `hit`): at the target, or the ground under it for shells. @param {Proj} pr @param {Camera} cam @this {FxSystem} */
  _impact(pr, cam) {
    const spec = pr.spec;
    const p = cam.project(pr.tx + pr.otx, pr.ty, pr.tz, this._g);
    const x = p.x, y = p.y, s = p.s;
    const rich = this.rich;
    switch (spec.hit) {
      case 'arts':
        this.particle('glow', x, y, { tint: pr.glow, life: 0.24, s0: (s / 128) * 0.7, s1: (s / 128) * 1.2, a0: 0.95, a1: 0 });
        this.particle('shock', x, y, { tint: pr.glow, life: 0.26, s0: (s / 128) * 0.25, s1: (s / 128) * 1.05, a0: 0.9, a1: 0 });
        if (rich) this.burst(x, y, s, 4, pr.trailTint, { speed: 2.2, life: 0.3, tex: 'dot', size: 0.35 });
        break;
      case 'heal': {
        this.particle('glow', x, y, { tint: spec.glow, life: 0.3, s0: (s / 128) * 0.6, s1: (s / 128) * 1.1, a0: 0.9, a1: 0 });
        this.particle('flare', x, y, { tint: 0xc8ffd8, life: 0.22, s0: (s / 128) * 0.9, s1: (s / 128) * 0.3, a0: 1, a1: 0, rot: Math.random() });
        const n = rich ? 3 : 1;
        for (let i = 0; i < n; i++) {
          this.particle('plus', x + (Math.random() - 0.5) * s * 0.45, y - Math.random() * s * 0.2, { tint: 0x7dffa8, vy: -s * 0.8, life: 0.6, s0: (s / 64) * 0.26, s1: (s / 64) * 0.14, a0: 0.95, a1: 0, fadeIn: 0.05 });
        }
        break;
      }
      case 'boom': this.explosion(pr.tx, pr.ty, this._groundZ(pr.tx, pr.ty), 1, pr.glow, { smoke: spec.smoke, small: true }); break;
      case 'splash': this.explosion(pr.tx, pr.ty, this._groundZ(pr.tx, pr.ty), 0.7, pr.glow, { smoke: spec.smoke, small: true }); break;
      case 'zap':
        this.particle('flare', x, y, { tint: spec.glow, life: 0.16, s0: (s / 128) * 0.7, s1: (s / 128) * 0.25, a0: 1, a1: 0, rot: Math.random() });
        if (rich) this.burst(x, y, s, 3, spec.glow, { speed: 2.4, life: 0.22, size: 0.35 });
        break;
      case 'enemy':
        this.particle('glow', x, y, { tint: spec.glow, life: 0.2, s0: (s / 128) * 0.6, s1: (s / 128) * 1.0, a0: 0.9, a1: 0 });
        this.particle('flare', x, y, { tint: 0xffb0a0, life: 0.16, s0: (s / 128) * 0.8, s1: (s / 128) * 0.3, a0: 1, a1: 0, rot: Math.random() });
        break;
      default:   // 'spark': bullets, boomerang hits (the hit's own sparks come with its damage number)
        this.particle('flare', x, y, { tint: spec.glow, life: 0.11, s0: (s / 128) * 0.55, s1: (s / 128) * 0.2, a0: 1, a1: 0, rot: Math.random() });
    }
  }

  /** The thrower caught its boomerang: a small flash in its hands. @param {Proj} pr @param {Camera} cam @this {FxSystem} */
  _catch(pr, cam) {
    const p = cam.project(pr.bx, pr.by, pr.bz, this._g);
    this.particle('flare', p.x, p.y, { tint: pr.spec.glow, life: 0.12, s0: (p.s / 128) * 0.6, s1: (p.s / 128) * 0.2, a0: 0.9, a1: 0, rot: Math.random() });
  }

  /**
   * 蕾缪安 S3 shell (fx 'bombardShell'): fired now by `src` (its view, or null) at the spot (x, y), where it lands after
   * `flight` real seconds (_stepMortar; the sim's shells fly 0.3 game s — they drop out of the sky, a launch streak
   * leaving the shooter; a flight ≥ 0.45 real s climbs out of her first). The spot gets a thin ring closing in and
   * brightening plus the blast radius throbbing until the impact. The shell takes the shooter's lock on that spot: the
   * lock ends with this shell's 'bombard' (_landed).
   * @param {FxView | null} src @param {number} x @param {number} y @param {number} r @param {number} flight
   * @this {FxSystem}
   */
  mortar(src, x, y, r, flight) {
    const pr = this._takeProj();
    const gz = this._groundZ(x, y);
    pr.kind = 'bombardShell'; pr.spec = BOMBARD_SHELL; pr.src = src; pr.tgt = null;
    pr.x0 = src ? src.x : x; pr.y0 = src ? src.y : y; pr.z0 = src ? bodyZ(this.ctx.cam(), src, SHOT_HEIGHT.launch) : gz + 0.5;
    pr.tx = x; pr.ty = y; pr.tz = gz;
    pr.ox0 = src ? liftDX(this.ctx.cam(), src, pr.x0, pr.y0, pr.z0) : 0; pr.otx = 0;
    pr.t = 0; pr.dur = clamp(flight, 0.1, 4); pr.fade = 0; pr.hit = false; pr.emit = 0; pr.arc = 0; pr.ang = Math.PI / 2;
    pr.rise = pr.dur >= 0.45 ? SHELL_RISE : 0;
    pr.glow = BOMBARD_SHELL.glow; pr.trailTint = BOMBARD_SHELL.trail;
    const L = this._nearestLock(src ? src.id : null, x, y, 3, true);
    if (L) { L.shell = true; L.sx = x; L.sy = y; }
    this._dressProj(pr);
    pr.shadow.visible = false;
    this.projs.push(pr);
    const rr = Math.max(0.5, r);
    this.ring(x, y, gz, rr, rr * 0.22, 0xff5a3a, pr.dur, 'shock', 'in');
    this.ring(x, y, gz, rr * 0.96, rr, 0xff7a4a, pr.dur, 'ring', 'pulse');
    if (src && this.rich) {
      // the shot leaves her upwards: a muzzle flash and a streak climbing out of sight
      const p = this._bodyPt(src, SHOT_HEIGHT.launch, this._g);
      const s = p.s;
      this.particle('muzzle', p.x, p.y, { tint: 0xffc27a, life: 0.1, s0: (s / 64) * 0.6, s1: (s / 64) * 0.8, a0: 1, a1: 0, rot: -Math.PI / 2, anchorX: 0.19 });
      this.particle('glow', p.x, p.y, { tint: 0xffb35c, life: 0.14, s0: (s / 128) * 0.5, s1: (s / 128) * 0.9, a0: 0.9, a1: 0 });
      this.particle('tracer', p.x, p.y, { tint: 0xffe0b0, life: 0.16, vy: -s * 16, s0: (s * 0.3) / 16, s1: (s * 0.24) / 16, sx: (1.3 * 16) / (0.3 * 128), a0: 1, a1: 0.2, rot: -Math.PI / 2, anchorX: 1 });
    }
    return pr;
  }

  /**
   * fx 'bombard' (the impact) at (x, y) by shooter `src`: the shell falling there has landed (ended now if still in
   * the air) and its lock goes — the lock that shell took, found by the landing point (the sim uses the same spot for
   * both events); a sim without 'bombardShell' releases the shooter's lock nearest to the spot.
   * @param {unknown} src @param {number} x @param {number} y @param {number} r
   * @this {FxSystem}
   */
  _landed(src, x, y, r) {
    for (const pr of this.projs) {
      if (pr.spec !== BOMBARD_SHELL || (src != null && pr.src && pr.src.id !== src)) continue;
      if (Math.hypot(pr.tx - x, pr.ty - y) < 0.05) pr.t = Math.max(pr.t, pr.dur);
    }
    let best = /** @type {import('./locks.js').Lock | null} */ (null), bd = Infinity;
    for (const L of this.locks) {
      if (L.out >= 0 || (src != null && L.src != null && L.src !== src)) continue;
      const d = L.shell ? Math.hypot(L.sx - x, L.sy - y) : Math.hypot(L.x - x, L.y - y) + 0.5;
      if (d < bd) { bd = d; best = L; }
    }
    if (best && bd <= r + 1.5) this._releaseLock(best);
  }
}
