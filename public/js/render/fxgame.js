// render/fxgame.js — the official battle effects in the game's battle view (local patch, docs/LOCAL-PATCH.md).
//
// render/app.js calls three hooks: onEvent(e, views) for every battle event it handles, update(dt, cam, vp) each frame,
// clear() when a battle ends. Effects play only for operators whose effect bundle was extracted from a local client
// (tools/local-extract/fx_extract.py → /assets/local/fx/index.json) and — 2026-10-10 — for enemies bound in
// /assets/local/fx/enemy-modes.json (tools/local-extract/enemy_bindings.py; their prefabs in enemy-index.json bundles: see
// 「the enemies' official effects」 below); everyone else keeps the procedural FX of render/fx.js, which also keep playing
// for these units (damage numbers, projectiles without an official trail, hit flashes).
//
// Bindings (2026-10-07, docs/LOCAL-PATCH.md 「스킬 중 공격 이펙트」): when /assets/local/fx/modes.json (tools/local-extract/
// char_modes.py: the character prefab's attack modes with the effects their attacks cast / hit) lists the operator, its
// attacks play their mode's effects — the running skill's mode (shared/skill-modes.js) on EVERY attack of the skill, like the
// official client (its `_castEffects` sit on the skill mode's attack ability; the activation itself shows only the buff
// loop, plus the mode's own buff effects — `attach`, e.g. 丰川祥子 S3's range), and the impacts that mode's hit effects
// (≤ 2). A skill that switches no mode keeps the name mapping below.
// Trails (local patch 2026-10-07): a ranged attack whose mode binds a projectile `trail` (the projectile's `_mainEffect`) flies
// that prefab from the shooter to its (moving) target over the sim's flight time (fx.js projSpeed — it lands with the damage,
// lobbed shots on fx.js's arc) instead of render/fx.js's procedural shot (arrowKind 'officialTrail'); a trail's first shot
// keeps the procedural one while its file loads, and past MAX_TRAILS live trails the procedural shot stays.
// In a skill without a mode of its own: the skill's shot on its first attack, else the Default mode's trail (takeShot).
// Clock: every effect, its gaps and its end run on the battle clock (`rate`, the game speed — the official effects use
// scaled time), not only the notes.
// Event → effect (render/fxmap.js effectsFor, by the client's prefab names):
//   'skill' on   → <op>_skill_0N_start_* on the caster, <op>_skill_0N_buff_* looping on it until 'skill' off / death
//   'swing'      → (2026-10-10) the attack's cast effects of ON_CAST_START on the attacker, as its swing starts
//                  (swingFx; modes.json castOpt) — or <op>_attack_start_* by name without bindings
//   'atk'        → its ON_SPELL_ON cast effects (strikeFx); the swing's own when no 'swing' came before it; a later spell
//                  (its 8th field, or a numbered strike of the 'dmg') the cast's ON_SPELL_ON ones again (spellFx)
//   'dmg'        → <op>_attack_hit_01 / <op>_skill_0N_hit_01 on the target of that attacker's last attack (≤ HIT_GAP_S; local
//                  patch: once per attack — the first damage after it)
//   'voidHit'    → (2026-12-09) the same as a 'dmg', for a hit whose damage was dodged, cancelled or all shielded
//   'deploy'     → (2026-10-11) the operator's / token's deploy effect (flushDeploys); 'die' 'killed' → its dead effect
//                  and (2026-10-16) its always-on effects (modes.json `common`), until its 'die'
//   fx 'palsy'   → (2026-10-11) the enemy's cast cut by 麻痹 ends its effects (cutCast); (2026-10-31) its 麻痹震颤
//                  common_061_numb_hit_01 (palsyFx)
// Effects follow their unit's rendered position and facing.
//
// Cost: nothing is loaded (three.js, the player, the files) until an operator with an extracted bundle acts; the layer
// is two transparent canvases (pointer-events none) — the effects on the caster (buff loops, local patch: its cast / skill
// start too) under the units canvas (the operator on top; above it on the 2D board, whose backdrop is opaque), the hits on
// targets, trails and notes over it — each drawn only while one of its
// effects is alive, at most
// at device pixel ratio 1.5 (1 at 'medium'); quality 'low' turns the layer off. render/fxplayer.js caps particles; the
// effects alive are capped here per kind (trimLive: MAX_INSTANCES short ones, MAX_LASTING lasting ones — the oldest of
// that kind ends). The view's adaptive load level (render/app.js adaptLoad, as render/fx.js
// drops its extras at level ≥ 2): from level 2 'high' plays as 'medium'; no level leaves an official effect out (2026-11-14,
// docs/rules/render.md 「적응 부하 단계」: leaving the normal attacks' out at level 3 saved 3 % of this layer).
// stats() → { live, loaded, updateMs, renderMs, calls, particles, notes } (view.stats().fxGame); perfTop(n) → the effects whose
// players took the most time since the last call (the perf HUD); perfSkips() → why official effects did not play since
// the last call (the layer not up, the trail cap) and the files fetched (the perf HUD); preload(views) loads
// the effect files of a boss round's prep before its battle (PRELOAD_GAP_MS). `trace` (tests): called with
// { kind, names, by, at } for every effect play() starts, before it loads (node has no WebP, so nothing is drawn there), and
// { kind: 'spawn', names, by, on, tag, facing, arc? } for every extracted prefab spawn() starts, { kind: 'status', names, by } for every
// status effect statusOn() starts on `by` (render/fxstatus.js, 2026-10-21). `dry` (tests, 2026-10-20): nothing ever
// loads and the layer never fails — every event takes the path it takes in a browser up to the load, so `trace` sees them all
// (without it node's missing WebP fails the layer at the first load and the later events skip the official effects); it
// reads each started prefab's JSON alone to trace what that prefab creates once it plays (dryFollow, 2026-10-21).
// 丰川祥子's notes (kits/ops/op-oblvns.js, battle.fx 'oblvnsNote' born / track / free / hit / gone): each note is her client trail
// prefab (fxmap.js NOTE_FX) flown here between the sim's events — free flight on its heading (the 扩张正弦 weave drawn
// around it), tracing the target's view, the hit prefab on arrival (a piano note flies on 0.5 s); w = 2 draws two notes.
// While they play, her 'atk' arrow of render/fx.js is not drawn (the event's projectile kind is replaced); without the
// official effects (quality low, no WebP, no bundle) the arrow stays.

import { syncThreeCamera, OFFICIAL } from './projection.js';
import { fxBundleOf, effectsFor } from './fxmap.js';
import { noteEffects, NOTE_FLIGHT } from './fxmap.js';
import { attackMode, boundEffects, fortressEffects, KIT_CAST, KIT_HIT, modelessTrail } from './fxmap.js'; // local patch: the mode bindings (modes.json)
import { activationEffects, attackEffects, FACE_DOWN_MODES, readySpecs, skillEndCast, VARIANT_MODES, variantFx, variantModes } from './fxmap.js'; // local patch: a skill activation's effects (2026-11-03: a cast's mode by its variant)
import { castTiming, castPhase, CAST_EVENT } from './fxmap.js'; // 2026-10-10: cast timings
import { clipGroup, hitLoopEnd, deployEffect, deadEffect } from './fxmap.js'; // 2026-10-11: clip variants, looping hits, deploy / dead effects
import { castEnd, commonEffects, isStepCast, skillEdge, skillHeld } from './fxmap.js'; // 2026-10-16: the always-on effects of the common abilities (2026-10-24: a skill's own held buffs, its start / end effects)
import { altGroup, combatEffects } from './fxmap.js'; // 2026-10-21: ability group children, the COMBAT state's effects
import { heldMode, heldModes, modePart, DOLL_SWITCH_FX } from './fxmap.js'; // 2026-10-21: a mode talent's attack, a per-side child of the attack (2026-11-12: a 傀儡师 switch's own effects)
import { defaultModeEffects } from './fxmap.js'; // 2026-10-21: the Default mode's own effects
import { projSpeed } from './fx.js'; // local patch: the trails' flight time (the sim's projectile speeds)
import { bodyZ, bodyPoint, liftX } from './fx.js'; // local patch: status effects at a unit's head / body (fxstatus.js)
import { wornPrefabs } from './fxstatus.js';
import { wallTiles } from './fx.js'; // local patch: 余 S3's wall tiles
import { fxSpec } from './fx.js'; // local patch: the stand-in archetype of a kit fx event (standInOff)
import { SHOT_HEIGHT } from './fx.js'; // local patch: a trail's start without a muzzle point
import { boneMissing, drawnFace, heldAt, liftedPoint, loadPoints, mountSpawn, onModelPlane, planePoint, pointFlips, pointKey, pointOn, pointScale, pointTurn, pointUp, screenOffset } from './fxpoints.js'; // local patch: the model points of _spawnLocation 3 / 8…
import { GRAPHIC_TILT, takesGraphicTurn } from './fxpoints.js'; // 2026-10-22: an effect on a unit takes its Graphic's X −30°
import { STANDARD_PLACE, modelOffset } from './fxpoints.js'; // 2026-10-22: 望's 棋子 model stands at its prefab's place (the ball)
import { SKIN_EFFECTS_URL, SKIN_POINTS_URL, skinEffect, skinFile, skinShot } from './fxskin.js'; // 2026-11-17: a unit drawn in a skin
import { enemyProjSpeed, enemyShot } from './fx/speeds.js'; // 2026-10-10: an enemy shot's record / flight time (data/enemies.json `proj`)
import { shotOf, MAX_SLOWED } from './fx/shotslow.js';
import { shotSpeedOf, shotFlightOf, recFlightOf, enemyFlightOf, backFlightOf, shotLobOf, lobOf, shotKeyOf, shotGroundOf, lobZ, flightSink, skillIdx, atkSpot } from './fx/projectiles.js'; // 2026-10-16: an operator shot's flight time (data/chess.json `shot`); 2026-10-27 its key (bodyTurn)
import { opShot } from './fx/speeds.js'; // 2026-10-21: a skill's own shot record (skillShotOut)
import { chanRec } from './units.js';   // an ability's channel record (echanFinishAt), the one its clips play by
import { boomerangThrown, boomerangCaught } from './heldWheel.js'; // local patch: a 回环射手's boomerang leaves / is back in her hand
import { sideOffset } from './fx/sidecurve.js'; // 2026-12-09: 娜仁图亚 S3's boomerangs swing to the side
import { PROJ } from './style.js';
import { ABILITY_SHOT_ATKS, CHAIN_KINDS } from '../../../shared/faceTurn.js';
import { aglGlideBack } from '../../../shared/aglnaGlide.js'; // 予愿安洁莉娜 S2: when her model is back home
import { bodyTurn, DIR_DEG, effectTurn, FOUR_WAYS, faceSwitchCopy, followDir, cappedSpeed, playSpeed, upwardMajor } from './fx/face.js'; // 2026-10-11 (maintainer decision 15): `_usePlaybackSpeed` / `_limitedPlaybackSpeed`; 2026-10-22 FollowDirection, SwitchableEffectByFaceDirection; 2026-10-27 a projectile body's turn
import { kitOfficialPlan, kitOperator, KIT_NO_STAND_IN, MANIFOLD_SWITCH, MANIFOLD_BORN_TRIGGER } from './fx/kitofficial.js'; // 2026-10-16: kit events the buff templates draw
import { rangeEdges } from './fx/edges.js'; // 2026-11-10: a range's edge lines (RangeLineEffectHandler)
import { CANNON_KEY, cannonLane, cannonStats } from '../../../shared/stage-cannon.js'; // 盐坨子炮: the sim's lane and period
import { DIR_STEP, DIR_VEC, DIRS, isDir } from '../../../shared/dir.js';
import { DOLL_SWITCH, GEO, UF } from '../../../shared/constants.js'; // local patch: the views' skill flag (skillByFlag)
import { enemyCard } from '../../../shared/ascensionCards.js'; // the 赋予 cards' range effects (eauraFx)
import { dieIsDeath } from '../../../shared/protocol.js';
import { netFollow } from '../../../shared/shotFlight.js'; // 2026-12-14: a 捕网's follow target, picked as the sim picks it
import { enemyRecordMode, isOwnSubMode, SKILL_SUB_MODES, skillModeIndex } from '../../../shared/skill-modes.js'; // 2026-10-23: an ally from an enemy record (炎佑)
import { animPause, backSide, viewHoldsBuff, clipOf, facesBack, idlePause, immuneTo, movePause, pauseIfNow, unitModeFinishes } from './fx/pause.js'; // 2026-10-21: the client's pause / finish behaviours

/**
 * @import * as THREE from '../../vendor/three.module.js'
 * @import { UnitView, ItemView, DeviceView, UnitInfo, UnitDef } from './units.js'
 * @import { FxInstance, FxDef, FxLibrary, FlightBatch, TileBatch } from './fxplayer.js'
 * @import { FxSubmit } from './fxsubmit.js'
 * @import { BattleEvent } from './interp.js'
 * @import { ModeBind } from './fxmap.js'
 * @import { Plays, EnemyBuffs, PlaySpec, ReadyFx } from './fxstatus.js'
 * @import { StageRec } from './tiles.js'
 * @import { Dir, Step } from '../../../shared/dir.js'
 * @typedef {UnitView | ItemView | DeviceView} View a view of render/app.js's `views` map
 * @typedef {Map<unknown, View>} Views the `views` map (unit id → view)
 * @typedef {{ id?: unknown, src?: unknown, tgt?: unknown, caster?: unknown, by?: unknown, owner?: unknown, target?: unknown,
 *   on?: unknown, from?: unknown, to?: unknown, t?: unknown, aim?: unknown, skill?: unknown, mode?: unknown, dir?: unknown,
 *   tiles?: unknown, targets?: unknown, cells?: unknown, zone?: unknown, d?: unknown, key?: string, kind?: string,
 *   ability?: string, prefabKey?: string, e?: string, token?: string, name?: string, form?: string | null, sub?: string, axis?: string,
 *   axes?: string[], dur?: number, duration?: number, life?: number, speed?: number, rate?: number, r?: number,
 *   radius?: number, n?: number, i?: number, w?: number, tx?: number, ty?: number, fromX?: number, fromY?: number,
 *   r0?: number, dist?: number, x?: number, y?: number, follower?: boolean, buff?: string, broke?: unknown,
 *   [key: string]: unknown }} FxRec an 'fx'
 *   event's record (`e[4]`: the kit's fields, by the names these effects read)
 * @typedef {BattleEvent & { 4: FxRec & { buff: string } }} ParryEv a parry fx event (sim damage.js absorbShields: { id, buff, whole, broke })
 * @typedef {keyof typeof NOTE_FLIGHT} NoteMode a note's flight (fxmap.js NOTE_FLIGHT)
 * @typedef {{ id: unknown, owner: unknown, mode: NoteMode, fan: number, x: number, y: number, z: number, dx: number,
 *   dy: number, tx: number, ty: number, state: 'free' | 'track' | 'pass', tgt: unknown, age: number, weave: number, pass: number, ended: boolean,
 *   copies: { pos: Pt, sign: number, inst: FxInstance | null }[] }} NoteRec one of 丰川祥子's notes (`notes`: noteFx)
 * @typedef {{ l: Promise<LiveEntry | null> | null, end: () => void, gone: boolean }} OxiFire a 簇火's trail (`oxiFires`)
 * @typedef {BattleEvent & { 4?: FxRec }} Ev a b.ev entry, `[kind, …]` (an 'fx' event's record at 4; the other kinds test
 *   their 5th field before reading it)
 * @typedef {{ [key: string]: unknown }} Rec a record read by key (an event's extra record, a binding row)
 * @typedef {{ x: number, y: number, z: number }} Pt a point of the battle frame
 * @typedef {{ kind: string, names: unknown[], [key: string]: unknown }} TraceRec what the layer tells a test (createFxLayer `trace`)
 * @typedef {{ enemyMode?(id: unknown, defId: string, mode: number | null, prev: number | null | undefined): void }} FxAudio the
 *   sound calls the layer makes (createFxLayer `audio`)
 * @typedef {{ bundle: string, name: string, x: number, y: number, turn?: readonly number[] | null, device?: boolean }} TileFx
 *   a stage tile's effect (stageTileFx)
 * @typedef {{ t: TileFx, l: LiveEntry | null, off: boolean, loading: boolean, none: boolean }} TileFxRec a tile effect held
 *   (`stageTiles`)
 * @typedef {{ bundles: Record<string, string[]>, emitted?: Record<string, string[]>,
 *   sources?: Record<string, { pack?: unknown, [key: string]: unknown } | undefined>, equips?: Record<string, string[] | undefined>,
 *   [key: string]: unknown }} FxIndex
 *   index.json + enemy-index.json (mergeIndex)
 * @import { SkillFx, CastOpt, BindRole } from './fxmap.js'
 * @typedef {{ hold?: string[][], exHold?: string[][], release?: string[][], exRelease?: string[][] }} ChargeMode
 * @typedef {{ byMode?: Record<string, ChargeMode | undefined>, mergeSize?: number, cast?: string[], merged?: string[][],
 *   hold?: string[][], release?: string[][], mergedRelease?: string[][] }} ChargeBind a charge ability (modes.json `charge`)
 * @typedef {{ idle?: string[], back?: string[], hide?: string[], show?: string[], proj?: unknown, lock?: unknown, from?: number,
 *   attach?: unknown, speed?: number, delay?: unknown, wait?: unknown, trail?: string[], hit?: string[], seq?: string[][],
 *   overSeq?: string[][], [key: string]: unknown }} Funnel a drone (modes.json `funnels[mode][i]`)
 * @typedef {SkillFx & { hitGroups?: HitGroups | null, shotHit?: string[], castTgtOpt?: Record<string, CastOpt | undefined> | null, chain?: Rec | null,
 *   zone?: { fx?: string[], aura?: string[], onProj?: boolean }, throw?: string[] }} FxSkill a skill's row (modes.json `skills[i]`)
 * @typedef {Omit<ModeBind, 'funnels' | 'skills'> & { owner?: string, charge?: ChargeBind, dollBack?: string[], dollBorn?: string[],
 *   turn?: string[], hitAim?: string[], dirs?: { t: number, s: string[] }[], castTgt?: string[], funnels?: Funnel[][],
 *   clipFx?: ({ loop?: number, groups?: { anim: string, cast?: string[], hit?: string[] }[] } | null)[],
 *   shotFrom?: (number | null)[], aura?: Record<string, string[] | undefined>, hitGroups?: (HitGroups | null)[], chainHit?: (number | null)[],
 *   skills?: (FxSkill | null)[], [key: string]: unknown }} ModeRow an operator's modes.json entry
 * @typedef {{ t: number, hitAt: number, end: number | null, speed: number, mode: number, fired: Set<string>,
 *   struckAt: number | null, skip: boolean, first: boolean, cut?: boolean, over?: boolean, held?: boolean, group?: { hit?: string[], start?: string[],
 *   cast?: string[], replace?: boolean, [key: string]: unknown } | null, sig?: string | null, inTgt?: View | null,
 *   inputLate?: string[] | null, ctLate?: string[] | null, spell?: number, part?: EPart, [key: string]: unknown }} FxCast an attack's cast
 *   (beginCast)
 * @typedef {{ part: EPart, t: number, hold: unknown, until: number | null, held: Set<unknown> | null, inPlace: boolean, late?: number,
 *   tgtStart?: Set<unknown>, swing?: boolean, castEnd?: number | null, endDue?: string[] | null, cut?: boolean,
 *   own?: Set<string> | null }} ESkillRec
 *   an enemy's skill cast (eskillFx): `castEnd` its end, `endDue` its ON_CAST_END effects still to come and `cut` its
 *   'enemySkillEnd' come (a cast that is no channel cut short: its spell's effects never come); `own` the `bundle/prefab`
 *   of its own buff effects it played that no status has taken over yet (statusOn)
 * @typedef {{ key?: string, reached?: string[], hit?: string[], trail?: string[], stop?: string[], targetStart?: string[],
 *   move?: string, hook?: unknown, mount?: unknown, link?: number, speed?: number, raise?: number, noRaise?: number,
 *   start?: string[], tileStart?: string[], ground?: string[], sub?: (EProj | null)[], rope?: string, onSrc?: number,
 *   boxLine?: string, boxLineZ?: number, [key: string]: unknown }} EProj an enemy shot (enemy-modes.json `proj`)
 * @typedef {{ proj?: EProj | null, cast?: string[], hit?: string[], summon?: string[],
 *   hopt?: Record<string, { once?: boolean | number, e?: number } | undefined>,
 *   opt?: Record<string, CastOpt | undefined>, dirs?: { t: number, s: string[] }[], buff?: string[], attach?: string[],
 *   tile?: string[], hitBuff?: string[], hitBuffLife?: Record<string, number | undefined>, ready?: string[], readyEarly?: number,
 *   anim?: string, aim?: string[], dying?: string[], blink?: { from?: string[], to?: string[] }, line?: { fx?: string, life?: number }[],
 *   tileFx?: { fx: string, at: number }[], castTgt?: string[], castTgtOpt?: Record<string, CastOpt | undefined>,
 *   pick?: { side?: number, keys?: string[], cast?: string[], castTgt?: string[] }[], [key: string]: unknown }} EPart an enemy attack or ability's effects (enemy-modes.json)
 * @typedef {{ name?: string, ranged?: EPart | null, melee?: EPart | null, aura?: string[], skills?: Record<string, EPart | undefined>,
 *   anim?: string[], dead?: string, [key: string]: unknown }} EMode an
 *   enemy mode
 * @typedef {{ modes?: (EMode | null)[], skills?: Record<string, EPart | undefined>, aura?: string[], camera?: string[],
 *   points?: PtsTable, _buffMemo?: Map<string, EnemyBuffs | null>, buffFx?: Record<string, string[] | undefined>,
 *   buffEnd?: Record<string, string[] | undefined>, buffOnce?: string[],
 *   passenger?: string[], ownerEnd?: string[], tileMark?: { ability: string, fx: string[] }, tileBind?: Record<string, string[] | undefined>, born?: string[], start?: string, dead?: string, _animSkill?: Map<string, string>, buffBlocked?: Record<string, string[] | undefined>, buffEnable?: Record<string, string[] | undefined>, buffDisable?: Record<string, string[] | undefined>, buffEvent?: Record<string, Record<string, string[] | undefined> | undefined>,
 *   auraEnd?: Record<string, string | undefined>, reborn?: { fx: string[], mode?: number | null, to?: number, clear?: number }[],
 *   rebornAbility?: (EPart & { mode?: number | null, to?: number, buffs?: { fx: string, ev: number, once?: unknown }[] })[],
 *   [key: string]: unknown }} ERow an enemy's
 *   enemy-modes.json entry
 * @typedef {{ l: LiveEntry | null, over: boolean }} HeldRec one unit's effect of a kit plan's `held` play (heldPlay): its live entry once loaded, `over` when it was let go
 * @typedef {{ key: string, n: number, k: number, ls: LiveEntry[][], locks: Map<number, { tid: unknown, [key: string]: unknown }>,
 *   seq: Map<number, number> }} DroneRec a unit's drones (droneIdle)
 * @typedef {{ key: unknown, lives: LiveEntry[], pending: number, t: number }} AuraRec an aura's effects (auraFx)
 * @typedef {{ pending: boolean, live: LiveEntry | null, t: number }} BountyMark a bounty's mark (bountyFx)
 * @typedef {{ key: string }} Mode0Rec the Default mode's own effects shown (defaultModeFx)
 * @typedef {{ canvas: HTMLCanvasElement, renderer: THREE.WebGLRenderer, scene: THREE.Scene, n: number, sub?: FxSubmit,
 *   kept?: number }} FxCanvas a layer canvas (its live count `n`)
 * @typedef {{ scene: THREE.Scene, n: number }} FxSplit the scene drawn on both canvases, or the battle HUD's
 * @typedef {{ x: number, y: number, on: boolean }} HudSpot a place on the battle HUD (CSS px), kept in step by its owner; `on` while it is drawn
 * @typedef {{ THREE: typeof THREE, fxp: typeof import('./fxplayer.js') }} FxMods the modules the layer loads (ensure)
 * @typedef {{ name: string, bundle: string, unit: Spot, on: boolean, entry: LiveEntry | null, beh?: boolean, force?: boolean,
 *   sync?: boolean, oneShot?: boolean, once?: boolean, test: (u: Spot) => unknown, fixed?: boolean, loading?: boolean,
 *   checked?: boolean }} FaceSwitch a back / right switch of a live effect (backSwitch, rightSwitch)
 * @typedef {{ x: number, y: number, z?: number, hover?: number, rot?: number | null, flip?: number | null,
 *   invalid?: boolean, scale?: readonly number[] | null, alive?: boolean, remove?: boolean, id?: unknown, info?: UnitInfo,
 *   placed?: boolean }} Anchor what an
 *   effect follows besides a view: a point, a lifted or once-placed point of a unit (lifted)
 * @typedef {View | (Anchor & Partial<Pick<UnitView, 'face' | 'dir' | 'visFacing' | 'facing'>>)} Spot a view or an anchor
 *   (which has no facing of its own: read as a view's, absent)
 * @typedef {{ inst: FxInstance, layer: FxCanvas | FxSplit, view?: Anchor | null, owner?: unknown, unit?: View | null,
 *   buff?: boolean, onCaster?: boolean, keep?: boolean, pinned?: boolean, camera?: boolean, game?: boolean, mover?: boolean,
 *   held?: boolean, hidden?: boolean, stopped?: boolean, followed?: boolean, skill?: boolean, until?: number | null,
 *   castFx?: string, finishAt?: number | null, speed?: number, life?: number, tag?: string | null, status?: string, cast?: Rec | null,
 *   again?: (() => void) | null, posCell?: number[] | null, backSw?: FaceSwitch | null, rightSw?: FaceSwitch | null,
 *   backOf?: LiveEntry, sinkFrom?: View | Anchor | null, shotEnd?: number | null, offHeld?: boolean, paused?: boolean, frozen?: boolean,
 *   pzSelf?: boolean, pzBy?: Set<LiveEntry>, pzBeh?: Set<unknown>, tileZ?: number, fly?: Fly | null, flight?: ShotRec,
 *   bbSw?: BbSwitch, on?: unknown, hud?: HudSpot, tiled?: boolean, ownerHold?: boolean, ownBuff?: string, ownIn?: Set<string>,
 *   [key: string]: unknown }} LiveEntry a live effect (addLive): its instance, what it follows, whose it is, when it ends;
 *   `ownBuff` / `ownIn`: an enemy cast's own buff effect (its `bundle/prefab`) and the cast's set of those not taken over
 *   by a status (ESkillRec `own`)
 * @typedef {{ from: THREE.Vector3 | null, to: THREE.Vector3 | null, dur: number, real: boolean, t: number,
 *   ease: (t: number) => number, begin?: (() => void) | null }} Fly a FlyToPredefinedLocation flight (startFly; `begin`: not off yet)
 * @typedef {{ inst: FxInstance | null, tgt: View | null | undefined, x0: number, y0: number, z0?: number, tx: number, ty: number,
 *   tz?: number, k: number, dur: number, arc?: number, key?: string | null, src?: View, back?: number, rate?: number,
 *   phase?: number, ride?: View, d0?: number, gx?: number, gy?: number, still?: boolean, sink?: number,
 *   flown?: boolean, lost?: boolean, lostHold?: number, hx?: number, hy?: number, side?: SideCurve | null, sideD?: number,
 *   stay?: number, [key: string]: unknown }} ShotRec a flying trail (`trails`: trailShot, launchTrail, stepTrails; `stay`: s it
 *   still stays where it leaves — planShots)
 * @typedef {{ t: number, run: () => void, esrc?: unknown, etgt?: unknown, rate?: number }} Delayed a delayed run on the
 *   battle clock (`castsDelayed`)
 * @typedef {{ src: View, names: string[], buff: boolean, t: number, done?: Set<unknown> }} Pend a hit waiting for its
 *   'dmg' (`pending`: expect)
 * @typedef {{ src: View, t: number, mode: number, kind?: string | null, shot?: boolean, combat?: boolean, sig?: string | null,
 *   hitT?: number, n?: number, cast?: FxCast | null, spellHit?: number, reach?: boolean, epart?: EPart, ground?: unknown,
 *   [key: string]: unknown }} AtkRec an attack's record on its target (`lastAtk`, `healAtk`; its `mode` attackModeOf's)
 * @typedef {{ g: string[][], base?: string[], starts?: string[][], shots?: string[][], dt?: number, loop?: boolean | number,
 *   rand?: boolean | number, side?: (SideCurve | null)[] }} HitGroups an attack's per-strike hits (modes.json `hitGroups[mode]`, skills[i].hitGroups: strikeGroups)
 * @typedef {{ at: Pt, onProj: boolean, vx: number, vy: number, sx: number, sy: number, st: number, until: number, r0: number,
 *   list: LiveEntry[], aura: Set<LiveEntry> }} ZoneRec a skill projectile's reach effects (`zones`: zoneFx)
 * @typedef {{ x: number, y: number, hits: string[][], marks: LiveEntry[], shell: LiveEntry | null, done: boolean }} EMortar
 *   an enemy's shell fired at a spot (`emortars`: emortarFx)
 * @typedef {{ x: number, y: number, id: unknown, pr: EProj, src: View, marks: LiveEntry[], done: boolean }} DShell an enemy
 *   projectile lying on a spot until its blast (`dshells`: dshellFx, eprojTelegraph, eprojDrop)
 * @typedef {{ r: number, c: number, z: number, dir: string, pax: LiveEntry | null, paxOn: boolean, laid: boolean, t0: number,
 *   idle: LiveEntry[], dead: boolean, far: { x: number, y: number } | null, every: number, rest: boolean, next: number,
 *   lands: { at: number, x: number, y: number }[] }} Cannon a 盐坨子炮 on the field (`cannons`: setCannons; `idle` the effects
 *   it holds — its idle effect and its target mark on `far` —, `dead` broken — cannonBroken; `rest` one of the rest
 *   phase, shooting by itself every `every` s: `next` its next shot, `lands` its shells in the air — stepCannons)
 * @typedef {{ at: Pt, ang: number, speed: number, rad: number, l: LiveEntry | null, done: boolean, hit: string[] }} SoulBall
 *   a fireball circling its caster (`soulBalls`: soulFx 'orbit')
 * @typedef {{ l: LiveEntry | null, from: Pt, to: Pt, done: boolean }} SoulLine a soul mage's laser line (`soulLines`)
 * @typedef {{ from: unknown, to: unknown, half: number, z: number, until: number, l: LiveEntry | null, done: boolean, pts: Pt[],
 *   ax: number, ay: number, bx: number, by: number }} BoxLine
 *   冲击之械's 【威光冲击】 box outline (`boxLines`: eboxLineFx)
 * @typedef {{ sMount: number, eMount: number, sOff?: unknown, eOff?: unknown, tween?: number, start?: unknown, gonePause?: unknown,
 *   endDead?: string, [key: string]: unknown }} LineDyn a line's mount points and ends (fx_extract.py `lineDyn` / `lineEm`)
 * @typedef {{ src: View | Anchor, tgt: View | Anchor, until: number, l: LiveEntry | null, sp: Pt | null, dyn: LineDyn,
 *   ended: boolean, tag: string | null, owner: unknown, skill: boolean, spLive?: LiveEntry, ep?: Pt | null, epLive?: LiveEntry,
 *   fade?: number, t0?: number,
 *   held?: boolean, heldWait?: number | null, head?: Anchor, key?: string }} ELine a line between two units (`elines`:
 *   startLine; its `dyn` is set as its prefab loads, with `l`)
 * @typedef {{ tgt: View, l: LiveEntry | null, until: number, done: boolean }} BreathRec 炎佑's 祛恶之焰 on its target (`ebreath`)
 * @typedef {{ x: number, y: number, l: LiveEntry | null, loading: boolean, none: boolean, stood: boolean, key: string }}
 *   SandFloor a 流沙 tile's floor (`sandFloors`)
 * @typedef {{ x: number, y: number, by: string, key: string, l: LiveEntry | null, loading: boolean, none: boolean }}
 *   BindTile a tile-binding global buff's tile (`bindTiles`): enemy `by`'s binding names its effect (`tileBind[key]`)
 * @typedef {{ fx: string[], iv?: unknown, buff: string, [key: string]: unknown }} SwBB a blackboard switch (fx_extract.py `swBB`)
 * @typedef {{ view: View, bundle: string, key: string, frac: number | 'own', sw: SwBB, cur: number | null, next: number }}
 *   BbSwitch a status effect switched by its blackboard value (`bbSwitches`)
 * @typedef {{ t: number, x: number, y: number, skill: unknown, axes: string[], by: unknown, name: string, done: Set<unknown>,
 *   hook: View | null }} StoneHit a stone blast's hit effects to come (`stoneHits`)
 * @typedef {{ F?: { bone?: string, at?: number[] }, B?: { bone?: string, at?: number[] } }} PointEntry a model point
 *   (points.json: its bone or spot on the front / back skeleton)
 * @typedef {Record<string, PointEntry | undefined>} PtsTable a model's points by key (muzzle, hit, sp0 …)
 * @typedef {{ beh?: unknown, pre?: number, back?: number, finish?: unknown, start?: unknown, anims?: string[], update?: unknown,
 *   effect?: string, ownerGone?: unknown, animEnd?: unknown, invert?: unknown, valid?: string[], invalid?: string[],
 *   restore?: unknown, front?: unknown, [key: string]: unknown }} PauseRec a pause / finish behaviour's record
 *   (fx_extract.py pause_scripts)
 * @typedef {{ k: 'pauseOther', rec: PauseRec, held?: Set<LiveEntry>, at?: number | null, done?: boolean }} PzOther
 * @typedef {{ k: 'pauseGone', rec: PauseRec, held?: boolean, wait?: number | null }} PzGone
 * @typedef {{ k: 'pauseIf' | 'pauseIdle' | 'pauseMove' | 'pauseMenu' | 'pauseAnim' | 'pauseSpine' | 'finishIf' | 'freezeIf', rec: PauseRec,
 *   on?: boolean | null, was?: boolean | null, at?: number | null, back?: number | null }} PzOwn
 * @typedef {PzOther | PzGone | PzOwn} Pauser an FxInstance `pausers` entry with the state stepPauses keeps on it
 * @typedef {{ effects?: unknown[], pre?: number, if?: { motion?: unknown } | null, srcPos?: unknown, keepPause?: unknown,
 *   clear?: unknown, effPos?: unknown, [key: string]: unknown }} EmitPlay an OnPlayEmitter(If) / OnFinishEmitter record
 * @typedef {{ o: THREE.Object3D, play: EmitPlay | null, finish: EmitPlay | null, kids?: (LiveEntry | null | Promise<LiveEntry | null>)[],
 *   paused?: boolean, ended?: boolean }} OnEmit an FxInstance `onEmit` entry with what stepOnEmit keeps on it
 * @typedef {{ if?: { motion?: unknown } | null, effects?: string[] }} DryEmit
 * @typedef {{ nodes?: { onPlay?: { effects?: string[] }, onFinish?: { effects?: string[] }, onPlayIf?: DryEmit[],
 *   emit?: DryEmitter }[] }} DryDef a prefab's JSON as dryFollow reads it
 * @typedef {{ at?: View | Anchor | null, buff?: boolean, names?: string[] | null, tag?: string | null, until?: number | null,
 *   speed?: number, aim?: View | Anchor | null, cast?: Rec | null, held?: SkillFxCast | null }} PlayOpts play()'s options
 * @typedef {{ t: number, hitAt: number, end: number | null, fin: number | null, open: number, over: boolean,
 *   loops: ReadonlySet<string>, opt: Readonly<Record<string, CastOpt | undefined>> }} SkillFxCast a skill ability's cast (skillCastFx):
 *   its end and its ON_ATTACK_FINISH (null: not known yet; `open`: what ends it, 1 its projectiles, 2 the skill), its loop effects, their timings
 * @typedef {{ deg?: number | null, owner?: unknown, under?: boolean, bundle?: string, keep?: boolean }} PlayAtOpts
 *   playAt()'s options
 * @typedef {{ over?: boolean, facing?: 1 | -1 | null, drop?: ShotRec | null, aim?: View | Anchor | null,
 *   dir?: { x: number, y: number } | null, floor?: number | null, hook?: View | null }} SpawnOpts spawn()'s options
 * @typedef {{ bundle: string, prefabs: string[], summon?: boolean }} FxBundle a unit's effect bundle (bundleOf)
 * @typedef {{ count?: number, effect: string }} DryEmitter a RandomEmitter node's record as dryFollow reads it
 * @typedef {Readonly<Record<string, Readonly<Record<string, { fx?: readonly { n: string, at: number }[], mode?: number } | undefined>>
 *   | undefined>>} DollFx fxmap.js DOLL_SWITCH_FX by charId and fx kind
 * @import { Camera } from './projection.js'
 * @import { SkinFxDoc } from './fxskin.js'
 * @import { TileRect, StageTile as GridTile } from './tiles.js'
 * @import { KitPlay } from './fx/kitofficial.js'
 * @import { SideCurve } from './fx/sidecurve.js'
 * @typedef {{ k?: string, slot: number, p: Promise<LiveEntry | null> }} ChargeHeld a held energy's effect (`charges`)
 * @typedef {{ n: number, subs: (Promise<LiveEntry | null> | null)[], ghost: Promise<LiveEntry | null> | null,
 *   ready: Promise<LiveEntry | null> | null, subsT?: number, readyOn?: boolean, standAt?: number | null }} PackRec 伺夜's wolf pack (`packs`)
 * @typedef {{ n: number, l: LiveEntry | null, src: unknown, ended: boolean }} LemMark a locked target's mark (`lemMarkFx`)
 * @typedef {{ l: LiveEntry | null, pts: Pt[], done: boolean }} EdgeLoop one loop's line of an edge set
 * @typedef {{ name: string, ls: EdgeLoop[] }} EdgeSet a range's edge lines (`edgeSets`: edgeLines)
 * @typedef {{ n: number, e?: number, mode?: number | null, held: ChargeHeld[] }} ChargeRec a unit's stored energies (`charges`:
 *   chargeStore, chargeCounts)
 */

/**
 * local patch (maintainer report): `names` with each directional emitter entry of `groups` (char_modes.py `dirs` [{ t, s }])
 * replaced by its copy for facing `d` (0 UP, 1 RIGHT, 2 DOWN, 3 LEFT; `left` = drawn facing left; `back` = the owner shows
 * its Back model, the client's `faceToBack` — by default while it faces up) — see dirPick in createFxLayer. Exported for
 * the tests.
 * @param {Array<{t: number, s: string[]}>|null|undefined} groups
 * @param {string[]} names
 * @param {number} d
 * @param {boolean} left
 * @param {boolean} [back]
 * @returns {{ names: string[], unflip: Set<string> }}
 */
export function dirCopies(groups, names, d, left, back = d === 0) {
  const unflip = new Set();
  if (!Array.isArray(groups) || !groups.length || !names.length) return { names, unflip };
  let out = names;
  for (const g of groups) {
    const s = Array.isArray(g?.s) ? g.s : [];
    if (!out.some((n) => s.includes(n))) continue;
    // (2026-10-10, official client: UberEffectEmitter.EffectOptions.TryGetEffect) 2 U_OR_D slot 0 while the owner shows
    // its Back model (`faceToBack`), else slot 2; 4 UD_OR_LR the same, and the left / right slot when that one is empty;
    // 5 FOUR_DIR_FIXED slot 0 while back, else slot 2 facing down, else the left / right slot (2026-11-07: by the model
    // shown, not the facing — a Back model turned to a side keeps it, render.md 「공격 방향」); a type outside the enum
    // plays nothing
    const lr = left ? 3 : 1;
    const slot = g.t === 0 ? 0 : g.t === 1 ? lr : g.t === 2 ? (back ? 0 : 2)
      : g.t === 4 ? (back ? (s[0] ? 0 : lr) : s[2] ? 2 : lr) : g.t === 3 ? d
        : g.t === 5 ? (back ? 0 : d === 2 ? 2 : lr) : -1;
    const pick = s[slot] || '';
    const at = out.findIndex((n) => s.includes(n));
    out = out.filter((n, i) => i === at || !s.includes(n));
    out = pick ? out.map((n, i) => (i === at ? pick : n)) : out.filter((_, i) => i !== at);
    if (pick && s[1] && s[3] && s[1] !== s[3]) unflip.add(pick);
  }
  out = out.filter((n, i) => out.indexOf(n) === i);
  return { names: out, unflip };
}

/**
 * (maintainer re-report 2026-10-08, docs/rules/fx.md 「관리자 제보 (2026-10-07 밤)」) the official effects of a 望 stone's blast (createFxLayer stoneFx) — `at`:
 * played at the stone (S1 sktok_wang_1 / S3 sktok_wang_3 `_castEffects`, S2 ExplodeRow·Col·Cross `_effectKey` once per
 * activated axis, a 跟子's `_effectOnTrigger`); `target`: on each enemy it damages (S2 ExplodeRow `_hitEffects` / a 跟子's
 * `_effectsWhenHit`; S3 a 跟子 only). token_wang_skill_03_hit_03 is referenced by nothing in the client: never played.
 * @param {unknown} skill
 * @param {boolean} [follower]
 */
export function stoneBlastFx(skill, follower = false) {
  if (skill === 2) return { at: ['token_wang_skill_02_hit'], target: 'token_wang_skill_02_hit_02' };
  if (skill === 3) return { at: ['token_wang_skill_03_hit'], target: follower ? 'token_wang_skill_03_hit_02' : null };
  return { at: ['token_wang_skill_01_hit'], target: null };
}

/**
 * 望's link line (fxgame stone effects): the unbroken run of stones through tile (x, y) along axis 'h' (x) or 'v' (y) —
 * client WangStoneTriggerManager._FilterContinuousCharacters — as its two end tiles' keys `x,y` (first =
 * the lower), or null for a stone alone on it. `tiles` has a key per stone tile (Set or Map).
 * @param {{ has(key: string): boolean }} tiles
 * @param {number} x
 * @param {number} y
 * @param {string} axis
 * @returns {[string, string] | null}
 */
export function linkRun(tiles, x, y, axis) {
  const dx = axis === 'h' ? 1 : 0, dy = axis === 'h' ? 0 : 1;
  let lo = 0, hi = 0;
  while (tiles.has(`${x + (lo - 1) * dx},${y + (lo - 1) * dy}`)) lo--;
  while (tiles.has(`${x + (hi + 1) * dx},${y + (hi + 1) * dy}`)) hi++;
  return hi > lo ? [`${x + lo * dx},${y + lo * dy}`, `${x + hi * dx},${y + hi * dy}`] : null;
}

/** Whether an enemy `dx`, `dy` tiles from a stone lies on its blast (kits/ops/op-wang.js trigger): S2 its activated link
 *  axes ('h' / 'v') ≤ 3 tiles each way, S3 the x-1 diamond (radius 2), S1 the stone's own tile.
 * @param {unknown} skill
 * @param {readonly string[] | null | undefined} axes
 * @param {number} dx
 * @param {number} dy
 */
export function inStoneBlast(skill, axes, dx, dy) {
  const c = Math.round(dx), r = Math.round(dy);
  if (skill === 2) return (axes || ['h']).some((a) => (a === 'v' ? c === 0 && Math.abs(r) <= 3 : r === 0 && Math.abs(c) <= 3));
  if (skill === 3) return Math.abs(c) + Math.abs(r) <= 2;
  return c === 0 && r === 0;
}

const INDEX_URL = '/assets/local/fx/index.json';
const MODES_URL = '/assets/local/fx/modes.json';   // effect bindings per attack mode (tools/local-extract/char_modes.py)
const PLAYS_URL = '/assets/local/fx/plays.json';   // 2026-10-23: the kit plans' client keys → prefabs (tools/build-fx-plays.mjs)
// 2026-10-10: the enemies' effect bindings and the bundles extracted for them (tools/local-extract/enemy_bindings.py)
const ENEMY_MODES_URL = '/assets/local/fx/enemy-modes.json';
const ENEMY_INDEX_URL = '/assets/local/fx/enemy-index.json';
const MAX_HIT_FX = 2;
const MAX_TRAILS = 12;      // official projectile trails in flight at once (then fx.js's procedural shots)
const HIT_GAP_S = 0.12;        // one hit effect per attacker → target pair within this time (multi-hit skills)
const ESKILL_HOLD_CAP = 40;    // 2026-10-15: a held enemy skill's effects without its end event (子代 lives 35 s) [추정]
// 2026-11-14: the sim's stand-in beams of the enemy channels whose link projectile's line the view draws (elassoStart) —
// not drawn while that line shows; test/render/eskill-lasso-coverage.test.js checks each such kit's beams are here
export const LASSO_BEAMS = new Set(['jazzFire', 'deathEye', 'deathEyeEnd']);
const REBORN_HOLD_CAP = 60;    // 2026-10-31: a rebirth ability's held effects without the rebirth's end (扎罗's lasts 40 s) [추정·자료 없음: a lost end]
const ATTACK_GAP_S = 0.2;
/** @type {Promise<boolean> | null} */
let webpPromise = null;
/** Whether the browser decodes (lossy + alpha) WebP — a 1×1 probe image. */
const webpOk = () => (webpPromise ||= new Promise((resolve) => {
  if (typeof Image === 'undefined') { resolve(false); return; }
  const img = new Image();
  img.onload = () => resolve(img.width === 1);
  img.onerror = () => resolve(false);
  img.src = 'data:image/webp;base64,UklGRkoAAABXRUJQVlA4WAoAAAAQAAAAAAAAAAAAQUxQSAwAAAARBxAR/Q9ERP8DAABWUDggGAAAABQBAJ0BKgEAAQAAAP4AAA3AAP7mtQAAAA==';
}));
/**
 * What an effect layer draws on (createFxLayer `stage`): `ready` = whether it can show the extracted textures, `canvas` =
 * one of its two canvases with its renderer and scene, `lost` called when that canvas loses its context. The page's is
 * WEBGL_STAGE; a test gives one that draws nothing (test/helpers/fxStage.js), and the layer loads, steps and ends its
 * effects in node as on a page: it has no clock of its own, whoever calls update() is its ticker.
 * @typedef {{ ready: () => Promise<boolean>, canvas: (three: typeof THREE, at: StageAt, lost: () => void) => FxCanvas }} FxStage
 * @typedef {{ host: HTMLElement, above: HTMLCanvasElement, side: 'under' | 'over' }} StageAt under or over the units canvas `above`
 */
/** @type {FxStage} */
const WEBGL_STAGE = {
  // the extracted textures are WebP (tools/local-extract/fx_extract.py): a browser without it (iOS Safari < 14) keeps
  // the procedural FX
  ready: () => webpOk(),
  canvas(THREE, { host, above, side }, lost) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    // under: z 1 like the units canvas and before it in the DOM (above the 3D board's z 0)
    Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', display: 'none', pointerEvents: 'none', zIndex: side === 'under' ? '1' : '2' });
    // premultiplied: the page adds an additive effect's light and lets the alpha (fxplayer.js blendSrcAlpha) cover
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    canvas.addEventListener('webglcontextlost', lost);
    host.insertBefore(canvas, side === 'under' ? above : above.nextSibling);   // after the renderer: a context that cannot be made leaves no canvas behind
    return { canvas, renderer, scene: new THREE.Scene(), n: 0 };
  },
};
/** @param {string} url @returns {Promise<unknown>} a fetched JSON file (null when missing) */
const getJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
/**
 * 2026-11-06, official client (MergeableChargeUberEffectEmitter `_CheckNextNeedMerged`, `_GetNextSlotIndex`): the slot the
 * n-th store fills, `size` = `_mergeSize`. Every size-th store merges into merged slot n / size − 1; the others sit after
 * the merged slots. size 3: 0, 1, merged 0, 1, 2, merged 1, 2, 3, merged 2.
 * @param {number} n the stores so far, this one included (≥ 1)
 * @param {number} size
 * @returns {{slot: number, merge: boolean}}
 */
export function mergeableSlot(n, size) {
  const merge = n % size === 0;
  return { slot: merge ? n / size - 1 : Math.floor(n / size) - 1 + n % size, merge };
}

/**
 * 2026-10-10: the operators' index.json and the enemies' enemy-index.json as one { bundles } (a bundle in both —
 * `common` — lists the prefabs of both). Exported for the tests.
 * @param {FxIndex | null | undefined} a
 * @param {FxIndex | null | undefined} b
 * @returns {FxIndex | null}
 */
export function mergeIndex(a, b) {
  if (!b || !b.bundles) return a || null;
  if (!a || !a.bundles) return b;
  const bundles = { ...a.bundles };
  for (const [k, list] of Object.entries(b.bundles)) bundles[k] = bundles[k] ? [...new Set([...bundles[k], ...list])] : list;
  // (2026-10-21) their `emitted` lists (fx_extract.py set_emitted) the same way
  const emitted = { ...(a.emitted || {}) };
  for (const [k, list] of Object.entries(b.emitted || {})) emitted[k] = emitted[k] ? [...new Set([...emitted[k], ...list])] : list;
  return { ...a, bundles, emitted };
}
/** @type {Promise<FxIndex | null> | null} */
let indexPromise = null;
const loadIndex = () => (indexPromise ||= Promise.all([getJson(INDEX_URL), getJson(ENEMY_INDEX_URL)]).then(([a, b]) => mergeIndex(/** @type {FxIndex | null} */ (a), /** @type {FxIndex | null} */ (b))));
/** @type {Promise<unknown> | null} */
let modesPromise = null;
const loadModes = () => (modesPromise ||= getJson(MODES_URL));
/** @type {Promise<unknown> | null} */
let playsPromise = null;
const loadPlays = () => (playsPromise ||= getJson(PLAYS_URL));
/** @type {Promise<unknown> | null} */
let enemyModesPromise = null;
const loadEnemyModes = () => (enemyModesPromise ||= getJson(ENEMY_MODES_URL));
/**
 * 2026-10-23 (docs/rules/fx.md 「적 상태의 버프 이펙트」): the client mode a sim form stands for, per enemy id — sim form
 * (UnitInfo `form`, the forms render/units.js FORMS draws) → its battle prefab's `_modes` name. Most of these modes attack
 * on the same clip, so the attack clip cannot tell them apart (fxgame.js emodeOf falls back to it for unlisted forms). A
 * rebirth switches at its end (Enemy.States.RebornState → DoReborn → Unit.SwitchMode to the RebornTalent's `_modeIndex`):
 * the second form ('form2'), not the 重生 ('reborn') itself.
 */
const PRISONER_MODES = Object.freeze({ warning: 'R', liberty: 'L' });
const EMBER_MODES = Object.freeze({ husk: 'Prop' });   // ('fallen', its 重生 before, is still the warrior's mode: Unit.DoReborn switches at its end)
/** The forms a husk goes through (server content/enemies/archetypes.js husk). */
const HUSK_FORMS = new Set(['fallen', 'husk', 'revived']);
const STATUE_MODES = Object.freeze({ stone: 'Stone', fly: 'Fly' });
const HEADSHOT_MODES = Object.freeze({ HeadShot: 'HeadShot' });
/** 2026-11-11: the sim's 'explode' kinds that are an enemy's official shot bursting where it touched (fxgame eshotBlast). */
const SHOT_BLASTS = new Set(['bomb', 'cansld', 'wingnt', 'mnctpt']);
/**
 * 2026-11-14 (docs/rules/fx.md 「W의 폭탄 C4」): 'telegraph' / 'explode' kinds of an enemy skill's projectile that sits on its
 * target for its life and stops there (fxgame estuckFx) → the ability. W's C4: projectile_enemy_cqbw_s1 (AttachToTarget,
 * `_lifeTime` 3.2 s) — the sim's 'telegraph' { x, y, dur, kind, tgt } as it is put on, 'explode' { x, y, kind, caster, tgt }
 * as it stops (on time, or at once when the cast is cut), its damage right after.
 */
/** @type {Readonly<Record<string, string | undefined>>} */
const STUCK_SHOTS = Object.freeze({ c4: 'C4' });
/** 2026-11-11: 'explode' kinds whose official blast has no effect of its own — the ability's cast effects draw it. */
const CAST_BLASTS = new Set(['ltndruAoe']);
/**
 * 2026-11-26 (docs/rules/fx.md 「적 범위 공격의 경고 칸」): the sim's 'telegraph' kinds with `tiles` (an enemy ability's area
 * on the tiles) → that ability (the prefab's Skills/<name>, as the sim's ab.sk names it; enemy-modes.json skills keys are its lower
 * case). The official game lays no tile warning for them: the ability's
 * own effects show the moment (its cast, its hits' range effects, the buff it puts on its target), so an enemy that binds
 * the ability draws no stand-in tile flash (etileWarn) and no stand-in blast at its 'explode' of that kind (etilePart). Two of them have an effect of that moment no other event draws:
 * 帝国的甲胄's 回忆里的誓死 (Appear: the marker its empty shot puts on the target, `hitBuff` enemy_vtsk_skill_01_marker_01,
 * 5.8 s) and 阿利斯泰尔's 王权号令 (equip: projectile_enemy_vtlionk_s1's `_effectsToTargetWhenStart`
 * enemy_vtlionk_skill_01_hit_01) — the sim's events name neither the ability nor the target, so they are played here.
 * A kind missing here keeps the red tile flash (test/render/enemy-tile-warn.test.js sweeps the sim's kinds).
 */
export const TILE_WARN_SKILLS = Object.freeze(/** @type {Readonly<Record<string, string | undefined>>} */ ({
  barrage: 'Appear', royalDecree: 'equip', driftSand: 'DriftSand', xiCross: 'CrossAttack', chargeAttack: 'ChargeAttack', blastArrow: 'TripleAttack',
}));
/**
 * 2026-11-12 (docs/rules/fx.md 「규정 수배 카드 적」): 'atk' kinds that are the shot of the enemy's running ability, not its plain
 * attack — 破城者's SkyProjectile missiles (bounty.js kitUareap, MultiRangedAttack of projectile_enemy_uareap_skill): no
 * plain-attack effects; the projectile shows only at its burst ('explode', AREA_SHOT_BLASTS). The kinds: shared/faceTurn.js ABILITY_SHOT_ATKS.
 */
/**
 * 2026-11-12: 'explode' kinds of an ability's projectile bursting where it reached (eprojAreaFx) whose units hit get the
 * projectile's `_effectsWhenHit` only (dblastHit) — not its reach effects again, nor the enemy's plain hit: 破城者's missile
 * (projectile_enemy_uareap_skill: AttachToTarget `_delayToStart` 0.6 on the spot, `_effectsWhenReached` enemy_uareap_skill_hit_01,
 * no hit effect).
 */
/** @type {Set<unknown>} */
const AREA_SHOT_BLASTS = new Set(['uareap']);
/**
 * 2026-11-12 (docs/rules/fx.md 「규정 살카즈 후예 무리」): an enemy skill whose strike (its clip's attack event) the sim sends
 * as 'explode' of a kind: its cast effects of ON_SPELL_ON (enemy-modes.json opt `s` 4) play there, not at its 'enemySkill',
 * and the blast draws no stand-in (its hits are the skill's, eskillHit) — defId → { ability: kind }. 萨卡兹子裔责罚者 /
 * 惩戒者's StunAttack (reborn.js kitDfat: its Skill clip, the strike 0.567 s in): enemy_dfat_skill_start_01.
 */
const DFAT_STUN = Object.freeze({ StunAttack: 'dfatStun' });
/** @type {Readonly<Record<string, Readonly<Record<string, string>> | undefined>>} */
const SPELL_BLASTS = Object.freeze({ enemy_1362_dfat: DFAT_STUN, enemy_1362_dfat_2: DFAT_STUN });
/**
 * 2026-12-11 (docs/rules/fx.md 「적 범위 공격의 경고 칸」 주문·시전 끝): 'atk' kinds (ABILITY_SHOT_ATKS) that are each one spell of a
 * MultiRangedAttack — defId → { ability: kind }: the cast effects of ON_SPELL_ON play at every one of them (the client raises it per
 * spell), not at the 'enemySkill'. “帝国的甲胄”'s Appear: its eight empty shots, enemy_vtsk_skill_01_trail_01 each.
 */
/** @type {Readonly<Record<string, Readonly<Record<string, string>> | undefined>>} */
const SPELL_SHOTS = Object.freeze({ enemy_10027_vtsk: Object.freeze({ Appear: 'vtskShot' }) });
/**
 * 2026-12-11: TILE_WARN_SKILLS kinds whose area is a projectile of its own (a child of the ability's group) that strikes
 * again and again → that child's key in enemy-modes.json: each 'explode' of the kind plays the projectile's `_effectsWhenHit`
 * on the unit it hits (dblastHit), the enemy dead or not. “帝国的甲胄”'s projectile_enemy_vtsk_s: enemy_vtsk_skill_01_hit_01.
 */
/** @type {Readonly<Record<string, string | undefined>>} */
const TILE_AREA_SHOTS = Object.freeze({ barrage: 'appear/projectile' });
/**
 * 2026-11-12 (docs/rules/fx.md 「규정 재생 무리」): an enemy kit's moment (the sim's fx 'kitHit' { id, k }) whose client buff
 * creates an effect once on that enemy — k → the buff key in the enemy's binding `buffFx` (ekitHitFx): 元核孽生者 / 异形孽生者
 * breaking a 赘生甲壳 (element.js kitNucleus 'dslntf:break': dslntf_s_1[block]'s CreateEffect enemy_dslntf_buff_02, BUFF_SOURCE
 * — the 孽生者).
 */
/** @type {Readonly<Record<string, string | undefined>>} */
const EKIT_HIT_FX = Object.freeze({ 'dslntf:break': 'dslntf_s_1[block]' });
/** @type {Readonly<Record<string, Readonly<Record<string, string>> | undefined>>} */
const FORM_MODES = Object.freeze({
  enemy_1116_liprr: PRISONER_MODES, enemy_1116_liprr_2: PRISONER_MODES, enemy_1118_lidbox_2: PRISONER_MODES,
  enemy_1119_vofsd: PRISONER_MODES, enemy_1121_lifbos: PRISONER_MODES, enemy_1121_lifbos_2: PRISONER_MODES,
  enemy_1172_dugago: STATUE_MODES, enemy_1172_dugago_2: STATUE_MODES,
  enemy_1288_duskls: EMBER_MODES, enemy_1288_duskls_2: EMBER_MODES, enemy_1292_duskld: EMBER_MODES, enemy_9010_acpupp: EMBER_MODES,
  enemy_2025_syufo: Object.freeze({ crawl: 'Normal' }),
  // 2026-11-26: 咸鳞汁推荐者 with the smash to come swings BlockedBoom's Attack, no clip of a mode — it is in M2 all the same
  enemy_10044_wintun: Object.freeze({ M2boom: 'M2', M2: 'M2' }),
  enemy_1438_dspred: Object.freeze({ 1: '1' }),   // 2026-11-12: its B_Attack is the binding's mode-1 Attack (the hooker's pair)
  enemy_1439_dslntf: Object.freeze({ 1: '1' }), enemy_1439_dslntf_2: Object.freeze({ 1: '1' }),
  enemy_1509_mousek: Object.freeze({ noShield: 'NoShield' }),   // its last barrier layer's end (archetypes.js artsBarrier brokeForm)
  enemy_1516_jakill: Object.freeze({ form2: 'R' }),
  enemy_1535_wlfmster: Object.freeze({ form2: 'M2' }),
  enemy_1512_mcmstr: Object.freeze({ form2: 'Bird' }),
  enemy_1517_xi: Object.freeze({ form2: 'Reborn' }),
  enemy_1525_blkswb: Object.freeze({ form2: 'Reborn' }),
  enemy_1539_reid: Object.freeze({ form2: 'Reborn' }),
  enemy_9007_acelem: Object.freeze({ parasitic: 'Parasitic' }),
  enemy_9011_acrefr: Object.freeze({ stopped: 'NoRef' }),
  enemy_9017_achunt: Object.freeze({ charge: 'S1' }),
  // 2026-11-14: the blades' copy (server kitBlade → form 'backEnd'): mode Back_End — its own BornAnim (enemy-modes.json
  // modes[2].skills['2']: enemy_acstma_back_end on its Back_End clip); 2026-12-17: their dive ('dive') is mode Skill
  enemy_9014_acstma: Object.freeze({ backEnd: 'Back_End', dive: 'Skill' }), enemy_9015_acstmb: Object.freeze({ backEnd: 'Back_End', dive: 'Skill' }),
  enemy_1040_bombd: Object.freeze({ bombed: 'S1' }),
  enemy_9024_acsgnt: Object.freeze({ Giant: 'Giant', SnowyMountain: 'SnowyMountain' }),   // 谢拉格's giant (a walking ally)
  // 2026-11-11: 规程's 寻路者 trio (ammo mode) and 无畏掷弹兵 after its bombs (render/units.js FORMS)
  enemy_1213_mtrsnp: HEADSHOT_MODES, enemy_1216_cansld: HEADSHOT_MODES, enemy_1219_mtrbty: HEADSHOT_MODES,
  enemy_1405_boomer_2: Object.freeze({ Light: 'Light' }),
  // 2026-11-12: 神勇的帕拉杜利斯's charge (critic.js → form 'Run'): the prefab mode Run — its aura's enemy_mnctur_move_1 on it
  enemy_10163_mnctur_2: Object.freeze({ Run: 'Run' }),
  // 2026-11-12: “投石机” / “榴弹炮” after the first throw (critic.js kitSnowballer → form 'Normal'): the prefab mode Normal
  enemy_1388_wingnt: Object.freeze({ Normal: 'Normal' }), enemy_1388_wingnt_2: Object.freeze({ Normal: 'Normal' }),
  // 圆仔 walking backwards (leaders.js kitYuanzai): its box effect is that mode's
  enemy_2085_skzjxd: Object.freeze({ Shield_Back: 'Shield_Back' }), enemy_2085_skzjxd_2: Object.freeze({ Shield_Back: 'Shield_Back' }),
  enemy_10081_mpplai: Object.freeze({ translator_fuchou: 'ModeB', translator_youling: 'MoveC', translator_shushi: 'ModeD' }),
});

/**
 * Whether a kit 'fx' zone event is a lasting ground area away from its operator's view `v` — 引星棘刺's 炼金单元 (S1 / S3
 * on allies, S2 drifting and re-sent each second under its `key`: upstream f1e462ef), 锡人's charges, 歌蕾蒂娅's 漩涡, 号角's
 * flare, 异客's storm. The client draws it with the skill's `…_token` / `…_range` prefabs at the area, which nothing here
 * plays there (the skill's effects play on the caster), so standInOff keeps its 2D zone (render/fx/zones.js) — 
 * 2026-10-08 (before, an operator with official effects drew nothing at the area). Short bursts and areas on the
 * operator itself (莫斯提马 S2) stay official-only.
 * @param {Ev | null | undefined} e
 * @param {View | null | undefined} v
 */
export function areaAway(e, v) {
  const o = e && e[4];
  if (!o || typeof o !== 'object' || !v) return false;
  if (!(o.key != null || Number(o.duration ?? o.dur) > 1)) return false;
  return Math.hypot(Number(e[2]) - Number(v.x), Number(e[3]) - Number(v.y)) > 0.5;
}

/**
 * 2026-12-14: an anchor on the ground carried from (x, y) at (vx, vy) tiles / s of clock `now` for `life` s (a projectile's
 * `_mainEffect` whose way turns mid-flight on news the sim sends as it happens — 司霆惊蛰 S3's currents, which rebound off
 * her tile only while she is on the ground). `set` starts it again from a new point, velocity and life.
 * @param {() => number} now @param {number} x @param {number} y @param {number} vx @param {number} vy @param {number} life
 */
export function drifter(now, x, y, vx, vy, life) {
  let x0 = x, y0 = y, dx = vx, dy = vy, t0 = now(), end = life;
  const k = () => Math.min(end, Math.max(0, now() - t0));
  return {
    get x() { return x0 + dx * k(); },
    get y() { return y0 + dy * k(); },
    z: 0,
    alive: true,
    /** @param {number} nx @param {number} ny @param {number} nvx @param {number} nvy @param {number} nlife */
    set(nx, ny, nvx, nvy, nlife) { x0 = nx; y0 = ny; dx = nvx; dy = nvy; t0 = now(); end = nlife; },
  };
}

/**
 * 2026-11-14 (docs/rules/render.md 「적응 부하 단계」): which frames the layer steps and draws. At load level ≥ 3 every
 * `n`-th one, on the time of the frames it held (summed, so its clock and the effects keep the battle's pace); a frame
 * held in between leaves the canvases' last picture up. The camera (`version`) or the viewport changing draws at once —
 * a held picture would slide against the board while the player pans or zooms. Returns the seconds to step, or null to
 * hold the frame. Our measure, not the official game's (most of the layer's time is its draw submission, which no
 * cheaper path removes: half the frames is about half the layer).
 */
export function fxFrameGate(n = 2) {
  let held = 0, frames = 0, /** @type {unknown} */ camV, w = -1, h = -1;
  /**
   * @param {number} dt @param {number} level @param {{ version?: unknown } | null | undefined} cam
   * @param {{ width?: number, height?: number } | null | undefined} vp @returns {number | null}
   */
  return (dt, level, cam, vp) => {
    held += dt;
    const vw = /** @type {number} */ (vp?.width) | 0, vh = /** @type {number} */ (vp?.height) | 0;
    if (level >= 3 && ++frames < n && cam?.version === camV && vw === w && vh === h) return null;
    const out = held;
    held = 0; frames = 0; camV = cam?.version; w = vw; h = vh;
    return out;
  };
}

/** Seconds left that make an effect lasting (liveOverCap) — longer than any hit / cast prefab plays. */
export const LASTING_S = 5;
/**
 * Whether live entry `l` is a lasting effect at battle time `now`: a buff loop, one with no end, or one with > LASTING_S left.
 * @param {LiveEntry | null | undefined} l @param {number} now
 */
export const isLasting = (l, now) => !!(l && (l.buff || l.keep || l.until == null || l.until - now > LASTING_S));
/**
 * The bundles of the 临界 relics' effects (docs/rules/fx.md 「임계 유물의 이펙트」): every unit of a full board may wear several from its
 * deployment on, so they are pinned — under the lasting cap the oldest of them went out for good, or put out the others'.
 */
const RELIC_BUNDLES = new Set(['relic', 'rogue']);
/**
 * The live effects to end (oldest first) so that at most `capShort` short ones (hits, casts, trails) and `capLasting`
 * lasting ones (isLasting) stay — each kind ends its own oldest (2026-10-10, maintainer report: 赤刃明霄陈 S3's
 * self-buff, 余 S3's fire wall and other lasting effects showed and vanished, or never showed, in a full battle: one list
 * capped at 24 ended the oldest effect, nearly always a buff loop or a wall piece started with the skill — the hits and
 * casts of a few attackers fill 24 within a second).
 * A `pinned` entry (2026-10-16: an operator's always-on effects, alwaysOn — a few per unit on the board; 2026-11-26: a skill
 * area's effects, zoneFx — they end at their own `until`) is never ended here.
 * @param {readonly LiveEntry[]} list
 * @param {number} now
 * @param {number} capShort
 * @param {number} capLasting
 * @returns {LiveEntry[]}
 */
export function liveOverCap(list, now, capShort, capLasting) {
  let nLasting = 0, nPinned = 0;
  for (const l of list) if (l?.pinned) nPinned++; else if (isLasting(l, now)) nLasting++;
  let nShort = list.length - nLasting - nPinned;
  const out = [];
  for (const l of list) {
    if (nShort <= capShort && nLasting <= capLasting) break;
    if (l?.pinned) continue;
    if (isLasting(l, now)) { if (nLasting > capLasting) { out.push(l); nLasting--; } }
    else if (nShort > capShort) { out.push(l); nShort--; }
  }
  return out;
}

/**
 * Kit fx 'buffProgress' { id, key, r } on the live effects: those of unit `id` that read buff `key` (`animSrc`) take the
 * remaining share `r`; at 0 the buff is spent and they end now, as their timed end does (2026-10-23: 纯烬艾雅法拉 S2 —
 * agoat2_s_2[shield]'s ON_BUFF_TRIGGER, its `value` spent, interrupts the ability skchr_agoat2_2/Shield/Aura whose `_effects`
 * is the range effect; it had stayed its whole `duration`).
 * @param {readonly LiveEntry[]} list
 * @param {{ id?: unknown, key?: string, r?: unknown }} o
 * @param {number} now
 */
export function buffProgressOn(list, o, now) {
  for (const l of list) {
    if (!((l.owner === o.id || l.view?.id === o.id) && l.inst.def?.animSrc?.some((s) => s.buff === o.key))) continue;
    l.inst.setBuffProgress(/** @type {string} */ (o.key), o.r);
    if (!(Number(o.r) > 0) && (l.until == null || l.until > now)) l.until = now;
  }
}

/**
 * The turn of the 土石结构's SpecialPoint0 (prefab trap_032_mound/Graphic/Mesh/SpecialPoint0, local rotation; Graphic and Mesh
 * do not turn, `_enableRotate` 0) — its sand marks are created at that point WITH its turn, not its 0.01 scale (maintainer
 * report 2026-10-18: drawn without it, map_desert_02_down blew right to left; the four directional copies differ only in their
 * static_offset turn, which lines up with the wind — down / up along the rows, left / right along the columns — only under
 * this one).
 */
export const MOUND_SP0_TURN = Object.freeze([-0.5, -0.5, 0.5, 0.5]);
/** Columns of the battle grid: a stage's 21, the 8-player mode's wide 联防 field up to 37. */
const BATTLE_COLS = GEO.WIDE_COLS;
/** tan of half the client battle camera's vertical field of view (projection.js OFFICIAL.fovY 40°) — a camera effect's frame. */
const TAN_CLIENT_HALF_FOV = Math.tan((OFFICIAL.fovY * Math.PI) / 360);
/** 战场#06's 沙尘暴: its direction → the camera effect (EN template sand_storm[camera_effect]: DOWN → up_to_down …). */
export const STORM_SCREEN = Object.freeze(/** @type {Readonly<Record<string, string | undefined>>} */ ({ DOWN: 'screen_desert_up_to_down', UP: 'screen_desert_down_to_up', LEFT: 'screen_desert_right_to_left', RIGHT: 'screen_desert_left_to_right' }));
/**
 * The sand marks of a 沙尘暴 on the 土石结构 (EN template sand_storm[trap]): every mound `{ r, c, z }` in a span `{ c0, c1,
 * dir }` of `storm` (m.field `storm`, sim content/devices.js stormView) with no other mound against the wind up to the map
 * edge (its HasCertainCharacterInFrontOfMe: sim stormSheltered) wears storm_ally_mark's map_desert_02_<dir> (DOWN → _down).
 * Every mound is strengthened on 战场#06, which spares it the damage, not the mark. → [{ r, c, z, name }]
 * @param {{c0: number, c1: number, dir: string}[]|null|undefined} storm
 * @param {{r: number, c: number, z?: number}[]} mounds
 */
export function stormMarks(storm, mounds) {
  /** @type {{ r: number, c: number, z: number, name: string }[]} */
  const out = [];
  if (!Array.isArray(storm) || !Array.isArray(mounds)) return out;
  const at = new Set(mounds.map((m) => `${m.r},${m.c}`));
  for (const m of mounds) {
    const s = storm.find((x) => x && m.c >= x.c0 && m.c <= x.c1 && isDir(x.dir));
    if (!s) continue;
    const [dr, dc] = /** @type {Step} */ (DIR_VEC[s.dir]);
    let sheltered = false;
    for (let r = m.r - dr, c = m.c - dc; r >= 0 && r < GEO.ROWS && c >= 0 && c < BATTLE_COLS; r -= dr, c -= dc) if (at.has(`${r},${c}`)) { sheltered = true; break; }
    if (!sheltered) out.push({ r: m.r, c: m.c, z: Number(m.z) || 0, name: `map_desert_02_${s.dir.toLowerCase()}` });
  }
  return out;
}
/** 余 S3's piece offset toward his front (yu_skill3_range_01_root `_offset`). */
export const YU_WALL_OFFSET = 0.4;
/**
 * 余 S3 灶里乾坤's fire wall as the client assembles it (2026-10-10, maintainer report: the flames stand on his tile's
 * front edge — facing right, on its right edge; official client): his skill's buff effect yu_skill3_range_01_source
 * (YuS3EffectBehaviour `_effectEachGrid`, OnPlay) creates yu_skill3_range_01_root at the centre of every
 * tile of his line across the map; each root (YuS3EffectWithEdgeBehaviour._InitPlayersIfNot) plays its pieces at
 * the tile centre + SharedConsts.FOUR_WAYS[his direction] × `_offset` 0.4 — on the tile's front edge: facing UP / DOWN
 * its row piece `_effectWhenHorizontal` yu_skill3_range_01 (HorizontalEffectPlayer.EffectNeedPlay: direction 0 /
 * 2); facing LEFT / RIGHT the column piece of its screen side, `_effectVerticalWhenAtWorldRight` _r or `…Left` _l
 * (VerticalEffectPlayer.IsWorldRight: its x right of the camera's); and at an end of the line (the next tile
 * invalid) the end piece as well — _L_end / _R_end along a row, _l / _r + _U_end / _D_end along a column.
 * @param {string} dir his direction (UP | RIGHT | DOWN | LEFT)
 * @param {Array<[number, number]>} tiles the line's tiles [[row, col]] in order (render/fx.js wallTiles)
 * @param {number} midX the camera's column: a column piece right of it is the _r copy
 * @returns {Array<{ name: string, x: number, y: number }>} client names (the extracted files differ in case: _R)
 */
export function yuWallPieces(dir, tiles, midX) {
  const [dr, dc] = DIR_VEC[dir] || DIR_VEC.RIGHT;
  const col = dc !== 0;   // facing LEFT / RIGHT: the wall runs along his column
  /** @type {{ name: string, x: number, y: number }[]} */
  const out = [];
  if (!Array.isArray(tiles) || !tiles.length) return out;
  const ends = col
    ? { lo: Math.min(...tiles.map((t) => t[0])), hi: Math.max(...tiles.map((t) => t[0])) }
    : { lo: Math.min(...tiles.map((t) => t[1])), hi: Math.max(...tiles.map((t) => t[1])) };
  for (const [r, c] of tiles) {
    out.push({ name: 'yu_skill3_range_01_root', x: c, y: r });
    const x = c + dc * YU_WALL_OFFSET, y = r + dr * YU_WALL_OFFSET;
    if (col) {
      const side = x > midX ? 'r' : 'l';
      out.push({ name: `yu_skill3_range_01_${side}`, x, y });
      if (r === ends.hi) out.push({ name: `yu_skill3_range_01_${side}_U_end`, x, y });   // row up = +row (dir.js)
      if (r === ends.lo) out.push({ name: `yu_skill3_range_01_${side}_D_end`, x, y });
    } else {
      out.push({ name: 'yu_skill3_range_01', x, y });
      if (c === ends.lo) out.push({ name: 'yu_skill3_range_01_L_end', x, y });
      if (c === ends.hi) out.push({ name: 'yu_skill3_range_01_R_end', x, y });
    }
  }
  return out;
}

/**
 * 2026-10-30 (preload): every string an enemy's enemy-modes.json binding holds outside its model points — its modes'
 * cast / hit / trail names, its skills', auras', start and dead effects (the caller keeps those `$fx` knows), once each.
 * @param {unknown} binding
 * @returns {string[]}
 */
export function bindingNames(binding) {
  /** @type {Set<string>} */
  const out = new Set();
  /** @param {unknown} o */
  const walk = (o) => {
    if (typeof o === 'string') out.add(o);
    else if (Array.isArray(o)) for (const x of o) walk(x);
    else if (o && typeof o === 'object') for (const k of Object.keys(o)) if (k !== 'points') walk(/** @type {Record<string, unknown>} */ (o)[k]);
  };
  walk(binding);
  return [...out];
}

/**
 * 2026-10-31 (first-shot trails): the trail prefabs an operator's modes.json binding names — every string under a `trail`
 * key (its modes' `trail`, a talent part's `T.1.trail`, a side's `sideFx[].ally.trail`, a drone's `funnels[][].trail`), once
 * each. A skill's own shot list (`skills[i].shot`) is warmShot's.
 * @param {unknown} binding
 * @returns {string[]}
 */
export function trailNames(binding) {
  /** @type {Set<string>} */
  const out = new Set();
  /** @param {unknown} o */
  const take = (o) => {
    if (typeof o === 'string') { if (o) out.add(o); } else if (Array.isArray(o)) for (const x of o) take(x);
  };
  /** @param {unknown} o */
  const walk = (o) => {
    if (Array.isArray(o)) for (const x of o) walk(x);
    else if (o && typeof o === 'object') for (const k of Object.keys(o)) if (k === 'trail') take(/** @type {Record<string, unknown>} */ (o)[k]); else walk(/** @type {Record<string, unknown>} */ (o)[k]);
  };
  walk(binding);
  return [...out];
}

/**
 * 2026-11-12 (official client: a tile prefab's `_effect`, played by the Tile on its tile for as long as the map stands — the
 * EN and CN `[uc]tiles.ab` agree): the map effects of a stage's tiles, by tileKey. Of the tiles our stages use, 规程's 草地
 * (m09) and the 泥沼 of 规程 m06 and act2autochess_m02 have one drawn here; tile_start / tile_end are the 3D board's gates and
 * tile_infection its InfectionFx (board3d/scene.js); tile_smog's `tile_smog` is not extracted (the 3D board's smog
 * material stands in). The mud's prefab is not extracted yet either (not found in the client bundles searched so far).
 */
/** @type {Readonly<Record<string, readonly string[]>>} */
export const TILE_FX = Object.freeze({
  tile_duel_grassland: Object.freeze(['mapeff', 'mapeff_079_dikuai_01']),
  tile_mire: Object.freeze(['mapeff', 'mapeff_mud_ground_01']),
});

/**
 * 2026-11-15 (official client: skill prefab sktok_blower of [uc]skills.ab — its ally AuraAbility `_effects` tile_wind_01 with
 * `_createEffectOnDummy`; the blower's default skin skin_blower_default keeps that name, skin_blower_blackforest swaps it for
 * tile_wind_02 through its CharacterSkinHooker): 战场#05's 源石流发生装置 (trap_013_blower) blows tile_wind_01 from its tile
 * for as long as it stands. The prefab blows along its own −x over four tiles (its floor quad `di` from 0.35 behind the
 * device to 3.65 ahead, the particles' velocity −x) — the device's tile and the three of its range (rangeGrid [0,0]…[0,3]) —
 * so it is turned onto the device's direction: a turn about the map's z (Unity frame; LEFT none, DOWN +90°)
 * [추정·화면: the dummy's turn read from the effect's own reach, not yet set beside an official screen].
 */
export const BLOWER_KEY = 'trap_013_blower';
const S45 = Math.SQRT1_2;
/** @type {Readonly<Record<string, readonly number[] | null>>} */
export const BLOWER_TURN = Object.freeze({
  LEFT: null, RIGHT: Object.freeze([0, 0, 1, 0]), DOWN: Object.freeze([0, 0, S45, S45]), UP: Object.freeze([0, 0, -S45, S45]),
});

/**
 * The tile effects of a stage record (data/stages.json: `rows` of glyphs, `tiles` their legend): [{ bundle, name, x, y,
 * turn?, device? }] — TILE_FX by tileKey, then the active blowers' wind (`device`: on the device's tile surface, `turn`).
 * @param {StageRec | null | undefined} stage
 * @returns {{ bundle: string, name: string, x: number, y: number, turn?: readonly number[] | null, device?: boolean }[]}
 */
export function stageTileFx(stage) {
  const out = [];
  for (const d of Array.isArray(stage?.devices) ? stage.devices : []) {
    if (d?.key !== BLOWER_KEY || !Array.isArray(d.pos) || !(typeof d.active === 'boolean' ? d.active : !d.hidden)) continue;
    const [r, c] = d.pos;
    if (!Number.isInteger(r) || !Number.isInteger(c)) continue;
    const dir = d.dir in BLOWER_TURN ? d.dir : 'UP';
    out.push({ bundle: 'tile', name: 'tile_wind_01', x: c, y: r, turn: BLOWER_TURN[dir], device: true });
  }
  const legend = stage && typeof stage.tiles === 'object' && stage.tiles ? stage.tiles : {};
  const fx = new Map();
  for (const [g, d] of Object.entries(legend)) if (TILE_FX[d?.tileKey]) fx.set(g, TILE_FX[d.tileKey]);
  if (!fx.size || !Array.isArray(/** @type {StageRec} */ (stage).rows)) return out;
  /** @type {unknown[]} */ (/** @type {StageRec} */ (stage).rows).forEach((line, r) => {
    if (typeof line !== 'string') return;
    for (let c = 0; c < line.length; c++) {
      const e = fx.get(line[c]);
      if (e) out.push({ bundle: e[0], name: e[1], x: c, y: r });
    }
  });
  return out;
}

/**
 * 2026-11-12 (docs/rules/fx.md 「규정 대포 「염괴포」」, official client: token prefab trap_196_cnnon of pkgrps/btl_pfb_tokens_2.ab):
 * 规程 m10's 盐坨子炮, an enemy-side stage device the sim runs by its key (content/devices.js tickCannon) — its unit has no model
 * (render/units.js `noModel`, by shared/stage-cannon.js CANNON_KEY: the board draws the cannon), so its effects are the board's (createFxLayer setCannons / cannonFx). Its muzzle (`Graphic/Mesh/FixedMuzzle`, the MeshAnimator's
 * `_muzzleTransform`: local (0, −0.138, −0.456), the mesh facing DOWN) stands 0.456 above the cannon and 0.138 along its
 * barrel; its SpecialPoint0 (`_specialPoint0`, the mesh node trap_196_cnnon) is at the root with the turn of the
 * 土石结构's (the same quaternion, MOUND_SP0_TURN) — every 盐坨子炮 of the data faces DOWN, the only turn read.
 */
export { CANNON_KEY };
export const CANNON_MUZZLE = Object.freeze({ fwd: 0.138, up: 0.456 });

/**
 * The 盐坨子炮 of a stage on the battle `rect` ({ r0, r1, c0, c1 }; none = the whole stage, the rest phase): [{ r, c, dir,
 * far, every }] — active ones whose lane (its tile and the four ahead) reaches the rect, as the sim's buildCannons takes
 * them through the same shared/stage-cannon.js: `far` the last tile of the lane there (where its shells fall and its
 * target mark lies), `every` the seconds between its shots under the stage's runes.
 * @param {StageRec | null | undefined} stage
 * @param {{ r0: number, r1: number, c0: number, c1: number } | null | undefined} rect
 * @returns {{ r: number, c: number, dir: string, far: { x: number, y: number }, every: number }[]}
 */
export function stageCannons(stage, rect) {
  const out = [];
  for (const d of Array.isArray(stage?.devices) ? stage.devices : []) {
    if (d?.key !== CANNON_KEY || !Array.isArray(d.pos) || !(typeof d.active === 'boolean' ? d.active : !d.hidden)) continue;
    const [r, c] = d.pos, dir = /** @type {Dir} */ (isDir(d.dir) ? d.dir : 'DOWN'), [sx, sy] = DIR_STEP[dir];
    if (!Number.isInteger(r) || !Number.isInteger(c)) continue;
    const far = cannonLane(r, c, sy, sx, rect ? (rr, cc) => rr >= rect.r0 && rr <= rect.r1 && cc >= rect.c0 && cc <= rect.c1 : null).at(-1);
    if (far) out.push({ r, c, dir, far: { x: far[1], y: far[0] }, every: cannonStats(d.stats, stage?.runes).every });
  }
  return out;
}

/**
 * 2026-11-16 (official client `LineEffectEmitterDynamic._UpdateMountPoint`): how far a `_tweenEndPosition` line's end has
 * grown out of its start `t` s after its OnPlay — clamp(t / `_tweenDuration`); 1 without a tween.
 * @param {number} duration
 * @param {number} t
 */
export function lineTween(duration, t) {
  return duration > 0 ? Math.min(1, Math.max(0, t / duration)) : 1;
}
/**
 * The grown end: lerp(start point `s`, end point `e`, `k`) + the end offset `off` ([x, up]: Unity +x, +y → the scene's x, z,
 * as elinePoint), written into `e`.
 * @param {Pt} s
 * @param {Pt} e
 * @param {number} k
 * @param {unknown} off
 * @returns {Pt}
 */
export function lineTweenEnd(s, e, k, off) {
  e.x = s.x + (e.x - s.x) * k; e.y = s.y + (e.y - s.y) * k; e.z = s.z + (e.z - s.z) * k;
  if (Array.isArray(off)) { e.x += Number(off[0]) || 0; e.z += Number(off[1]) || 0; }
  return e;
}

/**
 * @param {{ host: HTMLElement, above: HTMLCanvasElement, quality: () => string, load?: () => number, under?: () => boolean,
 *   rate?: () => number, fieldRect?: () => TileRect | null, grid?: () => GridTile[][] | null,
 *   enemyDef?: (id: string | undefined) => unknown, unitDef?: (info: unknown) => UnitDef | null | undefined,
 *   audio?: () => FxAudio | null, standIn?: (kind: string, x: number, y: number, extra?: Rec) => void,
 *   hudPx?: () => number, trace?: ((p: TraceRec) => void) | null, dry?: boolean, stage?: FxStage }} o
 *   load: the view's adaptive load level 0–3 (render/app.js); under: whatever lies below the units canvas shows through
 *   it (the 3D board is on — the 2D board paints an opaque backdrop on the units canvas itself); fieldRect: the battle
 *   field's tile rect (local patch: 余 S3's wall runs across it, fx.js wallTiles); enemyDef: an enemy's data/enemies.json
 *   record (2026-10-10: its shot's speed, `proj`); unitDef: a unit's data record by its UnitInfo (render/app.js lookupDef;
 *   2026-10-16: an operator shot's speed, data/chess.json `shot`); audio: the sound object (2026-10-10: `enemyMode?.(unitId, defId, mode,
 *   previous mode)` when an enemy's official mode changes — stepEnemies); standIn: render/fx.js simFx(kind, x, y, extra) for a
 *   procedural stand-in this layer times itself (2026-10-10: the 冰凌's pillars tile by tile — ecolumnFx); hudPx: CSS px per
 *   world unit of the client's UI camera (units.js hudWorld — playHud)
 */
export function createFxLayer({ host, above, quality, load = () => 0, under = () => false, rate = () => 1, fieldRect = () => null, grid = () => null, enemyDef = () => null, unitDef = () => null, audio = () => null, standIn = () => {}, hudPx = () => 100, trace = null, dry = false, stage = WEBGL_STAGE }) {
  /** @type {FxIndex | null} */
  let index = null, /** @type {Record<string, ModeRow | undefined> | null} */ modes = null, /** @type {Record<string, ERow | undefined> | null} */ emodes = null, /** @type {Plays | null} */ plays = null;
  // 2026-11-15: whether the index fetch has ended (`index` stays null without extracted effects): until then the stand-ins
  // that wait for an official effect draw nothing (deviceTileStandIn)
  let indexDone = typeof fetch !== 'function';
  if (typeof fetch === 'function') {
    // (2026-10-23) the index with the plays: what waits for the index (the status layer, a deploy's always-on effects, the
    // notes) finds the client keys' prefabs already there
    Promise.all([loadIndex(), loadPlays()]).then(([i, p]) => { plays = p && typeof p === 'object' ? /** @type {Plays} */ (p) : null; index = i; }).finally(() => { indexDone = true; });
    loadModes().then((m) => { modes = /** @type {Record<string, ModeRow | undefined> | null} */ (m); });
    loadEnemyModes().then((m) => { emodes = m && typeof m === 'object' ? /** @type {Record<string, ERow | undefined>} */ (m) : null; });
  }
  /** @type {FxMods | null} */
  let mod = null, /** @type {Promise<void> | null} */ loading = null, failed = false;
  // 2026-10-28 (#10 investigation, docs/rules/render.md): `gen` counts the layers taken down (teardown) — a load that ends
  // after its layer went makes nothing; `destroyed` ends the layer for good; a failed load or a lost context leaves the
  // procedural FX until the next prep tries again (prewarm), MAX_TRIES loads a page; a browser without WebP never does
  let gen = 0, destroyed = false, tries = 0, noWebp = false;
  const MAX_TRIES = 3;
  /** @type {THREE.ShaderMaterial[] | null} */
  let variants = null, warmNext = 2, /** @type {ReturnType<typeof setTimeout> | 0} */ warmTimer = 0;   // 2026-10-27: the shader variants (ensure) and prewarm's next link
  const WARM_GAP_MS = 400;
  /** @type {boolean | null} */
  let webp = null;   // the stage's answer once known (the note layer decides synchronously)
  stage.ready().then((v) => { webp = v; });
  /** @type {THREE.PerspectiveCamera} */
  let camera = /** @type {never} */ (null), /** @type {FxLibrary} */ lib = /** @type {never} */ (null), /** @type {THREE.Vector2 | null} */ size = null;
  // 2026-12-26 (docs/rules/fx.md 「이펙트 층의 기록 수명」): what the layer keeps is declared with how long it lives —
  // `perBattle`: until clear() (a unit id is another unit's in the next battle), `perLibrary`: until teardown() (the
  // prefabs loaded go with their library). `end` runs before the collection is emptied. A hand list in clear() had missed 20
  /** @typedef {{ c: { clear(): void } | unknown[], end: (() => void) | null }[]} StateList */
  const battleState = /** @type {StateList} */ ([]), libraryState = /** @type {StateList} */ ([]);
  /** @template {{ clear(): void } | unknown[]} T @param {T} c @param {(() => void) | null} [end] @returns {T} */
  const perBattle = (c, end = null) => { battleState.push({ c, end }); return c; };
  /** @template {{ clear(): void } | unknown[]} T @param {T} c @returns {T} */
  const perLibrary = (c) => { libraryState.push({ c, end: null }); return c; };
  /** @param {StateList} list */
  const emptyState = (list) => { for (const { c, end } of list) { end?.(); if (Array.isArray(c)) c.length = 0; else c.clear(); } };
  // two canvases: the effects on the caster (a skill's looping buff; local patch: its cast / skill start too) under the
  // units canvas, so the operator stays on top of them; the hits on targets, the trails and the moving 剑气 over it.
  // Without a see-through units canvas (2D board) the lower one moves above too.
  // (the canvases are there while `mod` is: a null one is never read)
  // `hud`: the effects on the battle HUD (playHud), drawn last on the upper canvas by `hudCam`, the client's UI camera —
  // orthographic, one scene unit = one unit of its world — so their size on screen hangs on the view alone, as the bars' does
  /** @type {THREE.OrthographicCamera} */
  let hudCam = /** @type {never} */ (null);
  /** @type {{ under: FxCanvas, over: FxCanvas, split: FxSplit, hud: FxSplit }} */
  const layers = { under: /** @type {never} */ (null), over: /** @type {never} */ (null), split: /** @type {never} */ (null), hud: /** @type {never} */ (null) };   // { canvas, renderer, scene, n: live count }
  // local patch (maintainer report 2026-10-07): `split` is a scene drawn on both canvases — each renderer of its effects
  // on the side its Unity sorting puts it (fxplayer.js FxInstance split: sortingOrder > 0 / fudge < 0 in front of the units,
  // the rest behind; 마터호른 S2's dome has a back and a front copy). The effects on units go there at quality 'high'; at
  // 'medium' (one upload per effect, not two) they keep the old rule: the caster's under the units, the rest over.
  /** @type {LiveEntry[]} */
  const live = perBattle([], () => { for (const l of live) dropLive(l); });                   // { inst, view: followed view | null, owner: unit id, buff: boolean, layer }
  const lastAtk = perBattle(new Map());         // target id → { src view, t }
  // 2026-10-31: `${attacker}:${target}` → the same record: another unit's attack on the target replaces its lastAtk entry
  // before a hit that lands later (迷迭香 S2's shots, 1.2 s: data `shot.land`), so that hit finds its own attack here
  const ownAtk = perBattle(new Map());
  const healAtk = perBattle(new Map());         // ally id → { src view, t, mode, kind, shot }: the heal shot on its way to it (healHit)
  const lastHit = perBattle(new Map());         // `${src}:${tgt}` → t
  const lastAttackFx = perBattle(new Map());    // src id → t
  const movers = perBattle(new Map());          // caster id → { inst, at, t } — effects carried along a kit's moving fx
  /** @type {Map<unknown, NoteRec>} */
  const notes = perBattle(new Map(), () => { for (const rec of notes.values()) rec.ended = true; });           // 丰川祥子's notes: sim note id → { pos, dx, dy, mode, state, … } (noteFx)
  let clockS = 0;
  let stormGen = 0;                  // 2026-10-18: the battle (or prep) now: clear() ends it, and what was loading for it is not drawn in the next (setStorm, spawn, play …)
  /**
   * An effect of the board itself at `at` (no owner) on the upper layer, for battle `gen` (setStorm / strengthenMounds):
   * `extra` its live entry's options (`camera`: on the camera), `turn` the point's turn (Unity frame) on its root.
   * @param {number} gen
   * @param {string} bundle
   * @param {string} name
   * @param {Pt} at
   * @param {Partial<LiveEntry> | null | undefined} extra
   * @param {readonly number[] | null} [turn]
   */
  async function boardFx(gen, bundle, name, at, extra, turn = null) {
    if (!index?.bundles?.[bundle]?.includes(name)) return;
    if (trace) trace({ kind: 'storm', names: [name], by: null, at: null }); // tests: the board's effects (no owner)
    if (dry) { dryFollow(bundle, name, null, null); return; }
    const def = await lib.load(bundle, name);
    if (!mod || !def || gen !== stormGen) return;
    const inst = new mod.fxp.FxInstance(def, { quality: q(), pinned: !!extra?.pinned });
    inst.object.position.set(at.x, at.y, at.z || 0);
    if (turn) inst.nodes[0]?.quaternion.set(turn[0], turn[1], turn[2], turn[3]);
    addLive(inst, { view: extra?.camera ? null : at, owner: null, tag: 'storm', ...extra }, layers.over);
  }
  /** @type {Views | null} */
  let lastViews = null;               // the views map of the last event (the notes trace their targets' views)
  /** @type {{ updateMs: number, renderMs: number, calls: number, merged?: number, tiled?: number }} */
  const perf = { updateMs: 0, renderMs: 0, calls: 0 };
  // 2026-10-30 (the perf HUD, perfSkips): since the last call — the normal attacks of units with official effects that
  // came while the layer was not up (`off`: loading → late, failed or lost → procedural), the official trails the MAX_TRAILS cap refused
  // (`trail`), the effect files fetched (`files`, their summed / longest wait in ms) and the lost contexts (`lost`)
  const skips = { off: 0, trail: 0, files: 0, waitMs: 0, waitMax: 0, lost: 0, first: 0 };   // first: 2026-10-31, a shot procedural while its trail loads
  // the perf HUD's top effects: each effect's player update time (ms) and instances by prefab name since the last perfTop()
  /** @type {Map<string, { ms: number, k: number }>} */
  const perfBy = new Map();
  let perfFrames = 0;
  /** @param {string} name @param {number} ms */
  const notePerf = (name, ms) => { const e = perfBy.get(name); if (e) { e.ms += ms; e.k++; } else perfBy.set(name, { ms, k: 1 }); };
  /** @type {{ n: string, t: number, seq: number }[]} */
  const recent = []; // local patch: the last prefabs started ({ n: name, t: battle clock, seq }) — stats().recent, /debug.html's log
  let recentSeq = 0;

  const level = () => { try { return load() || 0; } catch { return 0; } };
  // 2026-11-14: load level 3 steps and draws the layer every second frame (fxFrameGate); a dry layer (tests) draws nothing
  // and keeps every step
  let frameGate = fxFrameGate();
  /** @returns {'high' | 'medium' | 'low'} */
  const q = () => {
    const v = quality();
    if (v === 'low') return 'low';
    return v === 'medium' || level() >= 2 ? 'medium' : 'high';
  };
  /** @param {View | null | undefined} v @returns {FxBundle | null} */
  const bundleOf = (v) => {
    const id = v && v.info && (v.info.spine || v.info.defId);
    const b = id ? fxBundleOf(id) : null;
    if (b && index && index.bundles && index.bundles[b]) return { bundle: b, prefabs: index.bundles[b] };
    const tb = id ? summonBundle(id) : null;
    return tb ? { bundle: tb, prefabs: /** @type {FxIndex} */ (index).bundles[tb], summon: true } : null;
  };
  // 2026-11-07 (docs/rules/fx.md 「소환물의 공격 이펙트」): a summon whose modes.json row holds attack bindings of its own
  // (char_modes.py token_modes: 工程蓄水炮, 打字机, 小自在 …) plays them on the operators' attack path, from the bundle that holds
  // them — its owner's `<code>_token` (pkgrps/btl_pfb_fx_token_*.ab) or the owner's own (风笛's 影子: kazema). Such a bundle (`summon`)
  // plays only the names a binding gives: the name rules would start its owner's effects (伺夜's attack starts on her wolves)
  const summonMemo = new Map();
  /** @param {string} id */
  function summonBundle(id) {
    const row = modes?.[id];
    if (!row || !row.owner || !Array.isArray(row.modes) || !index?.bundles) return null;
    const memo = summonMemo.get(id);
    if (memo && memo.row === row && memo.index === index) return memo.b;
    const names = new Set([...(row.cast || []), ...(row.hit || []), ...(row.trail || [])].flat().filter((n) => typeof n === 'string'));
    const ob = fxBundleOf(row.owner);
    const b = [`${ob}_token`, ob].find((x) => /** @type {FxIndex} */ (index).bundles[x]?.some((n) => names.has(n))) ?? null;
    summonMemo.set(id, { row, index, b });
    return b;
  }
  // (2026-10-21) the bundle's prefabs another of its prefabs creates (index.json `emitted`, fx_extract.py set_emitted: OnPlayEmitter /
  // OnFinishEmitter — stepOnEmit): the name rules leave them to it (they started 歌蕾蒂娅 S2's buff_02_front, 苏尔特 S3's buff_02,
  // 望 S3's range … with the skill besides, and 华法琳 S2's buff_end for the whole skill); a client binding naming one still plays it
  const emittedSets = new Map();
  /** @param {string} bundle */
  const emittedIn = (bundle) => {
    let s = emittedSets.get(bundle);
    if (!s || s.of !== index) { s = new Set(index?.emitted?.[bundle] || []); s.of = index; emittedSets.set(bundle, s); }
    return s;
  };
  // (2026-10-21) and the prefabs packed in from another bundle (index.json `sources` with a `pack`, fx_extract.py --pack):
  // only the client bindings that name them play them — the `_attack` name rule took common.ab's common_ignite_attack (a
  // skill's activation buff) for the normal attack's cast of an operator with none bound (艾丝黛尔, 地灵: on every attack)
  const packedSets = new Map();
  /** @param {string} bundle */
  const packedIn = (bundle) => {
    let s = packedSets.get(bundle);
    if (!s || s.of !== index) {
      s = new Set(Object.entries(index?.sources || {}).filter(([k, v]) => v?.pack && k.startsWith(`${bundle}/`)).map(([k]) => k.slice(bundle.length + 1)));
      s.of = index; packedSets.set(bundle, s);
    }
    return s;
  };

  async function ensure() {
    if (destroyed || q() === 'low') return false;
    if (mod) return true;   // (after 'low': update takes a layer already made down)
    if (failed || dry) return false;
    if (!(await stage.ready())) { failed = noWebp = true; return false; }
    if (!loading && !destroyed) {
      const g = gen;
      tries++;
      loading = Promise.all([import('../../vendor/three.module.js'), import('./fxplayer.js'), import('./fxsubmit.js')]).then(([THREE, fxp, fxs]) => {
        if (g !== gen) return;   // taken down (destroy, quality low) while the modules loaded: contexts made now would leak
        // a lost context (GPU memory, the browser's context limit, the app sent to the background) takes the layer down for
        // the procedural FX: three.js alone draws nothing until a restore that may never come
        const lost = () => {
          if (g !== gen || destroyed) return;   // our own forceContextLoss (teardown)
          console.warn('[fx] effect context lost');
          skips.lost++;
          teardown();
          failed = true;
        };
        layers.under = stage.canvas(THREE, { host, above, side: 'under' }, lost);
        layers.over = stage.canvas(THREE, { host, above, side: 'over' }, lost);
        layers.split = { scene: new THREE.Scene(), n: 0 };
        layers.hud = { scene: new THREE.Scene(), n: 0 };
        // far off and with a far plane much farther: its effects' depth is next to 0, in front of whatever the board's passes left
        hudCam = new THREE.OrthographicCamera(0, 1, 0, -1, 1, 1e6);
        hudCam.position.z = 500;
        occ = makeOccluders(THREE, [layers.under.scene, layers.over.scene, layers.split.scene]);
        camera = new THREE.PerspectiveCamera();
        size = new THREE.Vector2();
        lib = new fxp.FxLibrary('/assets/local/fx/');
        const load0 = lib.load.bind(lib);   // the files fetched and their waits (perfSkips)
        lib.load = (bundle, n) => {
          const at = skinAt(bundle, n);   // a skin effect's prefab is in the skin folder (skinAt)
          if (at) [bundle, n] = at;
          const fresh = !lib.defs.has(`${bundle}/${n}`), t = performance.now(), p = load0(bundle, n);
          if (fresh) {
            skips.files++;
            p.then(() => { const ms = performance.now() - t; skips.waitMs += ms; if (ms > skips.waitMax) skips.waitMax = ms; });
          }
          return p;
        };
        // the effect shader linked before the first effect (compile() only queues the link: the browser links it while the
        // effect's file loads), its other variants by prewarm(). Their materials are never disposed: three.js also drops a
        // shader's source entry with its last material, and the next material's new entry id makes a new program key, a
        // pinned program or not
        try {
          variants = fxp.programVariants();
          for (const L of [layers.under, layers.over]) { L.renderer.compile(variants[0], camera); keepPrograms(L); }
        } catch (err) { variants = null; console.warn('[fx] shader precompile failed', err); }
        // load study C (docs/rules/render.md 「이펙트 그리기 전용 경로」): the canvases' draws without three.js's per-draw
        // path, three.js's own programs with the material values in one uniform block. Without the probes, three.js draws
        // (and a stage's renderer that is not WebGL draws by itself)
        if (variants && layers.over.renderer.isWebGLRenderer) for (const L of [layers.under, layers.over]) { L.sub = new fxs.FxSubmit(THREE, L.renderer, { probes: variants, occMaterial: occ.meshes[0].material }); }
        mod = { THREE, fxp };
      }).catch((err) => {
        if (g !== gen) return;
        teardown();   // what it made before the error (a canvas, the first context)
        failed = true;
        console.warn('[fx] official effects unavailable', err);
      });
    }
    await loading;
    return !!mod;
  }

  // 2026-10-30 (docs/rules/fx.md 「보스 정비 때 미리 받기」): the effect files of the units a boss round's prep shows
  // (own board, the pair partner's, the boss and its escorts in the pen; a spectator's scouted board), loaded one at a
  // time PRELOAD_GAP_MS apart before the battle — a co-op boss fight fetched and parsed 70–180 files in its first
  // seconds (the perf report's `files`), its effects late and its first shots procedural meanwhile, its frames slow
  // enough to raise the load level. An operator queues its whole bundle (which skill and talent effects a battle plays
  // is decided there) with its `<bundle>_token` and the shared `common` / `bond` bundles; an enemy the prefabs its
  // enemy-modes.json binding names. Only the definitions and meshes (FxLibrary.load): the textures still load with the
  // first instance, so no GPU memory is taken for effects that never play. preload(null) pauses it (a real battle's own
  // loads first); the queue is kept and goes on at the next preload().
  const PRELOAD_GAP_MS = 16;
  const SHARED_BUNDLES = ['common', 'bond'];
  /** @type {string[]} */
  const preQueue = perLibrary([]);               // `bundle/prefab` keys not loaded yet, in queue order
  const preKeys = perLibrary(new Set());         // every key queued (the queue never takes one twice)
  const preSeen = perLibrary(new Set());         // the bundles / enemy ids already queued
  const preTrails = perLibrary(new Set());       // 2026-10-31: the queued keys that are trails (at the queue's head)
  let preTimer = 0, preOn = false, preTrailsOnly = false;
  /** @param {string} bundle @param {string} n */
  function preQueueKey(bundle, n, trail = false) {
    const k = `${bundle}/${n}`;
    if (preKeys.has(k)) return;
    preKeys.add(k);
    if (trail) { preTrails.add(k); preQueue.unshift(k); } else preQueue.push(k);
  }
  // 2026-10-31 (first-shot trails): a unit's trail prefabs go first — trailShot / eshotFx draw a shot's official trail only
  // once its prefab is in `trailReady` (the procedural shot meanwhile), which the queue now fills as it loads them; an
  // enemy's from its enemy-modes.json binding
  /** @param {View} v */
  function preQueueUnit(v, trailsOnly = false) {
    const b = bundleOf(v), bind = b && bindOf(v), tk = bind && `trails:${b.bundle}`;
    if (bind && !preSeen.has(tk)) {
      preSeen.add(tk);
      for (const n of trailNames(bind)) if (b.prefabs.includes(n)) preQueueKey(b.bundle, n, true);
    }
    const tb = ebindOf(v), te = tb && `etrails:${v.info.defId}|${v.info.spine || ''}`;
    if (tb && !preSeen.has(te)) {
      preSeen.add(te);
      for (const n of trailNames(tb)) { const r = efx(n); if (r) preQueueKey(r[0], r[1], true); }
    }
    if (trailsOnly) return;
    if (b) {
      for (const bn of [b.bundle, `${b.bundle}_token`, ...SHARED_BUNDLES]) {
        if (preSeen.has(bn)) continue;
        preSeen.add(bn);
        for (const n of /** @type {FxIndex} */ (index).bundles[bn] || []) preQueueKey(bn, n);
      }
    }
    const eb = ebindOf(v), id = eb && `enemy:${v.info.defId}|${v.info.spine || ''}`;
    if (!eb || preSeen.has(id)) return;
    preSeen.add(id);
    for (const n of bindingNames(eb)) { const r = efx(n); if (r) preQueueKey(r[0], r[1]); }
  }
  function pumpPreload() {
    if (preTimer || !preOn || !preQueue.length || destroyed) return;
    if (preTrailsOnly && !preTrails.has(preQueue[0])) return;   // a battle: its trails only, the rest waits for the next prep
    preTimer = setTimeout(async () => {
      if (!preOn || destroyed || !(await ensure())) { preTimer = 0; return; }
      const k = /** @type {string} */ (preQueue.shift()), i = k.indexOf('/');
      await loadTrail(k.slice(0, i), k.slice(i + 1));   // a key loaded already: its cached promise. 2026-10-31: a trail of it flies the official prefab from its first shot
      preTimer = 0;
      pumpPreload();
    }, PRELOAD_GAP_MS);
  }

  /**
   * 2026-10-28: take the layer down — its effects, textures, meshes and occluders while the contexts still live, then both
   * contexts at once like the 3D board (scene.js destroy) — for destroy, quality 'low', a lost context or a failed load; a
   * later ensure() makes a new one.
   */
  function teardown() {
    const sand = sandFloors.splice(0);   // 2026-11-16: the battle's 流沙 tiles outlive the layer (their stand-ins, a later layer's floors)
    const binds = [...bindTiles];   // 2026-11-26: so do a tile-binding global buff's tiles (bindTiles)
    api.clear();
    for (const [k, rec] of binds) { rec.l = null; rec.loading = false; rec.none = false; bindTiles.set(k, rec); }
    for (const rec of sand) { rec.l = null; rec.loading = false; sandFloors.push(rec); }   // (their stand-ins stay: another layer)
    sandWait = sandFloors.length > 0;
    flightBatch?.dispose(); flightBatch = null;
    tileBatch?.dispose(); tileBatch = null;
    gen++;
    loading = null; variants = null; warmNext = 2;
    clearTimeout(warmTimer); warmTimer = 0;
    clearTimeout(preTimer); preTimer = 0;
    emptyState(libraryState);   // the library goes: load again

    // local patch (maintainer request 2026-10-10, docs/rules/render.md 「이펙트 렌더러 정리」): renderer.dispose() alone left
    // the contexts, 45–170 MB of textures each match, to a GC that never came while anything held the old view
    try { lib?.dispose(); } catch { /* ignore */ }
    try { occ?.geo.dispose(); occ?.meshes[0]?.material.dispose(); } catch { /* ignore */ }
    for (const L of [layers.under, layers.over]) {
      try { L?.sub?.dispose(); } catch { /* ignore */ }
      try { L?.renderer.dispose(); } catch { /* ignore */ }
      try { L?.renderer.forceContextLoss(); } catch { /* ignore */ }
      L?.canvas.remove();
    }
    layers.under = layers.over = layers.split = layers.hud = /** @type {never} */ (null);
    occ = null; occKey = ''; occGrid = null; occTiles = []; // local patch
    mod = null;
  }

  // units that left the field: an effect bound to one (buff / one-shot on it) whose file finished loading after its
  // 'die' would never be stopped — a 棋子 placed and used up in the same tick kept its looping cross for good
  const gone = perBattle(new Set());
  // 2026-11-20 (official client `Enemy.isDisappeared`; docs/rules/fx.md 「사라진 적의 이펙트 멈춤」): the enemies the sim hides
  // (['hide', id, 1|0] — a DISAPPEAR leg, a 驮兽 passenger), whose views leave the board as a leaked one's would
  const disappeared = perBattle(new Set());
  // 2026-10-27 (official client `ParticleEffect.OnBeforePlay` → `ParticleEffectManager.CheckEffectByPos`, effect bundle W2d;
  // docs/rules/fx.md 「이펙트 개수 상한」): a looping effect the manager counts (fx_extract.py `posCap`: `_isLoop`, not
  // `_ignoredByParticleEffectManager`) is finished at once, unplayed, when its prefab already plays `effectPositionMaxCount`
  // (3) times in its place — the cell of floor(p / 1) and the cell of floor((p − 0.5) / 1) (`effectPositionThreshold` 1, the
  // three axes) both; else it counts there until it finishes (`UnregisterParticleEffect`). Our map units are the client's
  // world units [추정·엔진: the same origin — a cell edge on the tile centres or between them moves which effects share a cell]
  const POS_MAX = 3;
  /** @param {{ x: number, y: number, z?: number }} p */
  const posCells = (p) => [Math.floor(p.x), Math.floor(p.y), Math.floor(p.z || 0), Math.floor(p.x - 0.5), Math.floor(p.y - 0.5), Math.floor((p.z || 0) - 0.5)];
  /** @param {FxInstance} inst */
  function posCapped(inst) {
    if (!inst.def?.posCap) return false;
    const c = posCells(inst.object.position), name = inst.def.name;
    let a = 0, b = 0;
    for (const l of live) {
      const k = l.posCell;
      if (!k || l.inst.stopping || l.inst.def?.name !== name) continue;
      if (k[0] === c[0] && k[1] === c[1] && k[2] === c[2]) a++;
      if (k[3] === c[3] && k[4] === c[4] && k[5] === c[5]) b++;
    }
    if (a >= POS_MAX && b >= POS_MAX) return true;
    inst.posCell = c;
    return false;
  }
  /**
   * @param {FxInstance} inst
   * @param {Partial<LiveEntry>} entry
   * @param {FxCanvas | FxSplit} layer
   * @returns {LiveEntry | null}
   */
  function addLive(inst, entry, layer) {
    if (entry.owner != null && gone.has(entry.owner) && (entry.buff || entry.onCaster)) { inst.dispose(); return null; }
    if (entry.cast?.cut) { inst.dispose(); return null; } // 2026-10-11: its cast was cut (cutCast) while the file loaded
    // 2026-12-10: an enemy cast's own buff effect that a status of that buff took over while the file loaded (statusOn)
    if (entry.ownIn && !entry.ownIn.has(/** @type {string} */ (entry.ownBuff))) { inst.dispose(); return null; }
    if (posCapped(inst)) { inst.dispose(); return null; }
    recent.push({ n: inst.def?.name ?? inst.name ?? '?', t: clockS, seq: ++recentSeq }); if (recent.length > 24) recent.shift(); // local patch
    layer.scene.add(inst.object);
    layer.n++;
    const l = { inst, ...entry, layer, posCell: inst.posCell || null };
    // 2026-12-09 (official client: a buff's effect lives until FinishMe): a lasting effect (a buff, or no end of its own) whose
    // root only emits others is held as playStatus holds one (emitsOnly) — Mon3tr S3_Reborn's monstr[free_jump] wrapper
    // monstr_skill_03_buff_01_root was `done` as it was made, so it played only its OnFinishEmitter `_dspr` set at once
    if (l.held === undefined && (l.buff || l.until === null) && emitsOnly(inst)) l.held = true;
    // 2026-11-16 (BuffsKeyAnimatorTrigger, fx_extract.py `animBuff`): the owner's buffs as its view tells them (fx/pause.js viewHoldsBuff)
    if (inst.def?.animBuff) inst.heldBuff = (key) => viewHoldsBuff(entryOwner(l), key);
    live.push(l);
    return l;
  }
  /** @param {LiveEntry} l */
  function dropLive(l) { if (l.inst.pausers?.length) releaseOthers(l); l.inst.dispose(); l.layer.n--; }
  // 2026-10-27 (Firefox stalls): three.js deletes a shader program when the last material using it is disposed
  // (WebGLPrograms.releaseProgram), and an effect disposes its materials as it ends — so the first effect after a moment
  // with none on screen compiled and linked the effect shader again: 0.13–0.29 s frozen on Windows Firefox (ANGLE / D3D11),
  // every few seconds of a battle. A program a layer has used stays until the layer's renderer goes (a handful each).
  /** @param {FxCanvas} L */
  function keepPrograms(L) {
    const ps = L.renderer.info.programs;
    if (!ps || ps.length === L.kept) return;
    for (const p of ps) if (!p.spKept) { p.spKept = true; p.usedTimes++; }
    L.kept = ps.length;
  }
  /** End the oldest effects past their kind's cap (liveOverCap). */
  function trimLive() {
    if (!mod) return;
    for (const l of liveOverCap(live, clockS, mod.fxp.MAX_INSTANCES, mod.fxp.MAX_LASTING ?? mod.fxp.MAX_INSTANCES)) {
      live.splice(live.indexOf(l), 1);
      dropLive(l);
    }
  }
  /** A layer's canvas is shown only while it has a live effect; the lower one sits above the units on the 2D board. */
  function showLayers() {
    let below = false;
    try { below = !!under(); } catch { /* keep it above */ }
    const z = below ? '1' : '2';
    if (layers.under.canvas.style.zIndex !== z) layers.under.canvas.style.zIndex = z;
    for (const L of [layers.under, layers.over]) {
      const d = L.n || layers.split.n || (L === layers.over && layers.hud.n) ? 'block' : 'none'; // split effects draw on both
      if (L.canvas.style.display !== d) L.canvas.style.display = d;
    }
  }

  // `until` (2026-10-10): a one-shot's end on the battle clock instead of its prefab's duration (a cast effect
  // ended by its cast — castFx); one whose end has passed while its file loaded is not started
  // `speed` (2026-10-10, official client): the playback speed — a cast effect plays at its ability's (the attack's
  // anim scale), a hit effect at 1.0 (client `HitEffectOptions.OnCastOnTarget`: CreateEffect(…, 1.0));
  // `aim`: the hit's attacker (an entry with `_useOwnerToTargetDirection`, modes.json `hitAim`); `cast` (2026-10-11): the
  // cast record it belongs to (beginCast — cutCast ends them)
  // Facing (2026-10-11, maintainer decision 「공식대로」 — client `Effect.Play` / `ParticleEffect.FaceTo`):
  // the effect is played with a direction — the caster's drawn side (faceVector, ±x), its four-way facing for an entry with
  // `_useFourDirectionalFace` (modes.json `turn`), attacker → target for `_useOwnerToTargetDirection` (`hitAim`) — and the
  // prefab's `_rotateType` decides what that does (fxplayer.js FxInstance / fx/face.js faceTurn: only FLIP_TWO_SIDE flips,
  // FOUR_DIRECTION turns, NONE does neither). This replaces 「every effect mirrored when facing left」 and its exceptions (the
  // left / right copies of a directional entry, the `right` twins, the turned entries): those prefabs are NONE /
  // FOUR_DIRECTION. A prefab without the record (no ParticleEffect root) keeps the old mirror / turn.
  /** @param {View} view @param {string} kind @param {number} [skillIndex] @param {PlayOpts} [opts] */
  async function play(view, kind, skillIndex = 0, { at = null, buff = false, names: given = null, tag = null, until: endAt = null, speed = 1, aim = null, cast = null, held = null } = {}) {
    const b = bundleOf(view);
    if (!b || (b.summon && !given)) return;
    // local patch (maintainer report): a directional emitter entry plays the copy for the facing (dirPick)
    // (2026-11-07) a skill's hit a kit's moment plays is not the name rule's as well (KIT_OWNED: attackHit falls back here on a mode with no bound hit)
    const { names: picked, unflip } = dirPick(view, given || effectsFor(b.prefabs, kind, skillIndex).filter((n) => !emittedIn(b.bundle).has(n) && !packedIn(b.bundle).has(n) && !(kind === 'skillHit' && KIT_OWNED.has(n))).filter((n) => !(kind === 'attackStart' && KIT_OWNED.has(n))));
    const names = [...picked];
    // 2026-11-17: a unit drawn in a skin plays its skin's effects (skinName) — traced as played
    if (skinOf(view)) await skinTables();
    // tests: what it plays (`pt`: where, when it is a spot and not a unit)
    if (names.length && trace) trace({ kind, names: names.map((n) => skinName(view, n)), by: ownerOf(view), at: at ? ownerOf(at) ?? null : null, ...(at && !at.info ? { pt: [at.x, at.y, at.z || 0] } : null) });
    if (dry) for (const n of names) dryFollow(b.bundle, skinName(view, n), ownerOf(view) ?? null, (at || view).info ? ownerOf(at || view) ?? null : null);
    const scene = stormGen;   // (2026-12-26) clear() ended its battle while a file loaded: not drawn in the next
    if (!names.length || !(await ensure())) return;
    // local patch (maintainer report 2026-10-08: 赤刃明霄陈's S3 dragon twice, over her): a left / right pair (fx_extract.py
    // `right`: the client plays the left copy and swaps in its `_rightEffect` while the owner faces right — rightSwitch) is
    // one effect (all the pairs are `_rotateType` 0: never mirrored); the right copy that the name lookup listed besides is
    // skipped
    // 2026-10-24 (묶음 S7): a right copy listed without its left one (`_left` is a directional name effectsFor skips: 凯尔希·思衡托
    // S3 kalts2_skill_03_buff_02_right_01, 寒檀 S2 sntlla_skill_02_buff_02_right) is that pair — its left copy plays and swaps
    for (let i = 0; i < names.length; i++) {
      const l = names[i].replace(/_right(?=_|$)/, '_left');
      if (l === names[i] || names.includes(l) || !index?.bundles?.[b.bundle]?.includes(l)) continue;
      if ((await lib.load(b.bundle, l))?.right === names[i]) names[i] = l;
    }
    const shown = names.map((n) => skinName(view, n));   // the skin's (its own names), the bindings' sets below keep `names`
    const defs = await Promise.all(shown.map((n) => lib.load(b.bundle, n)));
    const twins = new Set(defs.map((d) => d?.right).filter(Boolean));
    for (let i = 0; i < names.length; i++) {
      let n = shown[i], def = defs[i];
      if (!mod || scene !== stormGen) return;   // destroyed while the file loaded (the view left the battle)
      if (!def || twins.has(n)) continue;
      const sided = typeof def.right === 'string';
      // a one-shot on the caster (not a hit on a target) ends with its prefab's duration even if a system loops —
      // 望's S3 wang_skill_03_range_start (looping 'line1/2', the range cross) stayed on the board for good
      if (!buff && endAt != null && endAt <= clockS) continue;
      // a loop cast effect whose cast finished while the file loaded (endCast, cutCast stop only the ones on screen)
      if (tag === 'castLoop' && cast && (cast.over || cast.cut)) continue;
      const heldOn = held?.loops.has(names[i]) ? names[i] : null;   // a loop effect of its skill ability's cast (skillCastFx)
      if (held && heldOn && (held.over || (skillCastEnd(held, heldOn) ?? Infinity) <= clockS)) continue;
      const ground = at || view;
      // 2026-10-22: its face switch's copy for the owner's facing (faceCopy) plays instead, with the owner's faceVector
      const dur0 = def.duration || 3;
      const copy = faceCopy(def, ground.info ? ground : view, b.bundle);
      let own = false;   // `_oneShot`: the copy lives on by itself, else it ends with this effect
      if (copy) {
        const c = await lib.load(b.bundle, copy);
        if (!mod || scene !== stormGen) return;
        if (c) { own = !!/** @type {NonNullable<FxDef['swFace']>} */ (def.swFace).oneShot; n = copy; def = c; }
      }
      // 2026-10-22: its random group's pick, its owner's module variant (randomPick / equipVariant)
      const pick = await randomPick(def, b.bundle, true);
      if (pick) { n = pick.n; def = pick.def; }
      const variant = await equipVariant(def, view, b.bundle);
      if (!mod || scene !== stormGen) return;
      if (variant?.pause) { def = variant.def; }
      const anchor = lifted(ground, def, buff); // local patch: its _spawnLocation
      const fourWay = !copy && turns(view).has(n === shown[i] ? names[i] : n); // `_useFourDirectionalFace` (local patch, maintainer report 2026-10-07: 野鬃 S2 stood upright)
      const aimed = !copy && !!(aim && at && aimSet(view).has(names[i])); // 2026-10-10: attacker → target
      // only the effects that go to the split scene (on the caster) split — a hit on a target goes to the upper canvas,
      // which draws layer 0 only (split, every blast on a target was invisible at 'high' on the 3D board: 烛煌 S3)
      const split = (buff || !at) && splitOn();
      const side = (view.visFacing ?? view.facing ?? 1) < 0 ? -1 : 1;
      const dir = aimed ? { x: Number(at.x) - Number(aim.x), y: Number(at.y) - Number(aim.y) } : fourWay ? FOUR_WAYS[facingDir(view)] : { x: side, y: 0 };
      // no face record (an old extract / no effect component on the root): the old rule — mirrored when facing left, except
      // the turned entries, the `right` twins and the left / right copies of a directional entry. 2026-11-17 (official
      // client): another root effect class (`bodyFace`: EmptyEffect, SimpleEffect …) turns its body to `dir` instead
      const official = !!def.face || Number.isInteger(def.bodyFace);
      const turnOld = !official && fourWay && def.nodes?.some((d) => d.name === 'rotation_z');
      const facing = official ? side : aimed ? aimFacing(null, def, aim, at) : turnOld || sided || unflip.has(names[i]) ? 1 : side;
      const sp = playSpeed(def.face, speed, gameRate()); // `_usePlaybackSpeed` 0 → 1.0; ≤ `_limitedPlaybackSpeed` ÷ the battle speed
      // local patch: cut at the ground the unit stands on (fxplayer.js floor — a tile's height, not a flyer's hover)
      const opts = { quality: q(), facing, dir, body: facingDir(at && at.info ? at : view), speed: sp, capped: cappedSpeed(def.face, speed, gameRate()), split, floor: ground.z || 0, tilt: tiltOn(ground, def) };
      const inst = new mod.fxp.FxInstance(def, opts);
      if (variant && !variant.pause) inst.adopt(new mod.fxp.FxInstance(variant.def, opts));
      if (turnOld) aimMover(inst, facingDir(view));
      if (aimed && !official) aimAlong(inst, aim, at);
      // its FxDelay / branch delays (inst.lead) come before its prefab's duration, both effect seconds
      const until = own ? clockS + ((def.duration || 3) + inst.lead) / sp + 0.5
        : buff ? null : endAt ?? clockS + ((n === copy ? dur0 : def.duration || 3) + inst.lead) / sp + 0.5;
      inst.object.position.set(anchor.x, anchor.y, anchor.z || 0);
      // local patch (maintainer 2026-10-07: the skill effects covered the operator): every effect on the caster — its cast /
      // skill start as well as its buff loops — goes under the units; the hits on a target stay over
      // (local patch, maintainer report 2026-10-07: 마터호른 S2's dome must cover her) at 'high' the caster's effects split by their renderers' sorting
      const live1 = addLive(inst, { view: anchor, owner: view.id ?? view.info?.id, buff, onCaster: !at, until, tag, speed: sp, cast: own ? null : cast, backSw: backSwitch(def, at || view, b.bundle), rightSw: rightSwitch(def, at || view, b.bundle) }, split ? layers.split : buff || !at ? layers.under : layers.over);
      if (live1 && held && heldOn && !own) { live1.cast = held; live1.castFx = heldOn; holdSkillCast(live1, held, heldOn); }
      trimLive();
    }
  }

  // ---- EmitterRandomGroup · SwitchableWhenContainsEquipment (2026-10-22, effect bundle J; docs/rules/fx.md 「애니메이터 상태」)
  // fx_extract.py random_group `rgroup` (迷迭香 S3's hits): as it plays, the effect stays itself with probability 1 / (n + 1)
  // (`self`), else one of `pick` at random takes its place (the client pauses and finishes it, creating the pick on its
  // owner); nothing without an owner unless `noOwner` / `mainPos`. equip_effects `equipFx` (莫斯提马 S2's ranges): with its
  // owner carrying the module of a hook, that hook's effect plays with it (`pause`: instead of it) and ends with it — the
  // owner's module level is not known here; every hook in the clients lists all three levels [추정: any level].
  /**
   * The def `def` plays as (its random pick, loaded) — { n, def } — or null (itself).
   * @param {FxDef | null | undefined} def
   * @param {string} bundle
   * @param {boolean} owned
   */
  async function randomPick(def, bundle, owned) {
    const g = def?.rgroup;
    if (!g || !Array.isArray(g.pick) || !g.pick.length || (!owned && !g.noOwner && !g.mainPos)) return null;
    if (g.self && Math.random() < 1 / (g.pick.length + 1)) return null;
    const n = g.pick[Math.floor(Math.random() * g.pick.length)];
    const d = hasOther(def, bundle, n) ? await lib.load(bundle, n) : null;
    return d ? { n, def: d } : null;
  }
  /**
   * The module variant of `def` for its owner `owner` (a view), loaded: { def, pause } or null.
   * @param {FxDef | null | undefined} def
   * @param {View | null | undefined} owner
   * @param {string} bundle
   */
  async function equipVariant(def, owner, bundle) {
    const e = def?.equipFx, mid = owner?.info?.equip;   // (2026-11-03) the module in effect (a 自选 pick's on its elite form only)
    const h = e && mid ? (e.hooks || []).find((x) => x[0] === mid) : null;
    const d = h && index?.bundles?.[bundle]?.includes(h[2]) ? await lib.load(bundle, h[2]) : null;
    return d ? { def: d, pause: !!/** @type {NonNullable<FxDef['equipFx']>} */ (e).pause } : null;
  }

  // ---- SwitchableEffectByFaceDirection (2026-10-22, official client; docs/rules/fx.md 「이펙트 방향」) ------------------
  // A prefab with it on its root (fx_extract.py `swFace`: 新约能天使's attack / skill starts, `_down` copies) is swapped as it
  // plays (`_UpdateFace`, from `OnPlay` only): for the owner's `faceDirection` (ParseDirection of faceTo — an
  // attack turns it to its target: face-turn.js `dir4`) DOWN / UP / LEFT with a copy named, the client pauses this effect and
  // creates the copy on the owner with its faceVector; `_oneShot` finishes this one at once (the copy runs its own course),
  // else `OnFinish` finishes the copy with it. Here the copy plays in its place — the paused one draws nothing.
  /**
   * The copy `def`'s face switch plays on `unit` facing as it does now, or null (this one plays).
   * @param {FxDef | null | undefined} def
   * @param {Spot} unit
   * @param {string} bundle
   */
  function faceCopy(def, unit, bundle) {
    const name = unit ? faceSwitchCopy(def?.swFace, facingDir(unit)) : null;
    return name && hasOther(def, bundle, name) ? name : null;
  }

  // ---- SwitchableBackEffect (2026-10-10, official client) -----------------------------------------------------
  // A prefab whose root carries the client's SwitchableBackEffect (fx_extract.py `back`: 비르투오사 S3 cello_skill_03_buff_front_02
  // → cello_skill_03_buff_back_02, and 61 more of 26 operators — 로즈몬티스 `_B` copies, 비질, 휴머스 …) is swapped while its owner faces back:
  // `SwitchableBackEffect._UpdateFace` pauses it and creates `_backEffect` on the owner when the owner's
  // `faceToBack` turns true, and the other way round when it turns back to the front ('common_empty' = nothing while back).
  // Here the owner faces back while its Back model is drawn (UnitView.entryBack; before the model loads, a deploy facing UP);
  // the paused front is not drawn [추정: the pause hides it — a frozen copy beside the back one is not seen in captures].
  // SwitchableThreeFaceEffect (2026-10-22, official client; fx_extract.py `three`: 维什戴尔 S3 wisdel_skill_03_start) is the same
  // swap by `faceToBack` for its up copy — `_UpdateFace` (every frame) shows `_upEffect` while the owner faces
  // back, `_downEffect` while its owner's animator is a ThreeFaceAnimator showing its `_down` face, else itself. No operator
  // model has a third face (their chararts animators have `_front` / `_back` only) and `UnitAnimator.faceToDown` is false, so
  // the down copy never shows: the front copy stays while the unit faces down (docs/rules/fx.md 「이펙트 방향」).
  const faceBack = facesBack;
  /**
   * The back switch of `def` on its unit `unit` (an operator / enemy view), or null.
   * @param {FxDef | null | undefined} def
   * @param {Spot | null | undefined} unit
   * @param {string} bundle
   * @returns {FaceSwitch | null}
   */
  function backSwitch(def, unit, bundle) {
    const b = def?.back || (def?.three?.up ? { effect: def.three.up } : null);
    if (!b || typeof b.effect !== 'string' || !unit || !unit.info) return null;
    // `beh`: the front's pause is its own (SwitchableBackEffect `_useBehaviourPause`; a three-face's as before)
    // `test`: the side the client's `_UpdateFace` reads — predicted from the face vector with `_predictFaceDirection`
    // (fx/pause.js backSide, 2026-11-16), else the Back model drawn
    const back = def?.back;
    return { name: b.effect, bundle, unit, on: false, entry: null, beh: back ? !!back.beh : true,
      force: !!b.force, sync: !!b.sync, oneShot: !!b.oneShot, test: back?.predict ? (u) => backSide(back, u) : faceBack };
  }
  // ---- SwitchableRightEffect (2026-10-27, official client, effect bundle W2d; docs/rules/fx.md 「이펙트 방향」) ---------------
  // The left copy of a left / right pair (fx_extract.py `right`: 赤刃明霄陈 S3, 玛恩纳, 缄默德克萨斯, 蒂比, 凯尔希·思衡托, 寒檀 …)
  // plays and its root's SwitchableRightEffect swaps it: `OnPlay` and then every frame (`Update`; `_onlyCheckOnPlay`
  // `rightOnce`: OnPlay only) `_UpdateFace` reads the owner's `faceLOrR` and, as it turns right (left with
  // `_reverseLeftRight`, `rightRev`), pauses this one (`set_isPaused`) and creates `_rightEffect` on the owner once, then
  // pauses / plays that copy on as the owner turns — the same swap as the back switch's. Before, the copy was picked once.
  const faceRight = (/** @type {Spot} */ u) => (u.visFacing ?? u.facing ?? 1) >= 0, faceLeft = (/** @type {Spot} */ u) => !faceRight(u);
  /**
   * The right switch of `def` on its unit `unit`, or null.
   * @param {FxDef | null | undefined} def
   * @param {Spot | null | undefined} unit
   * @param {string} bundle
   * @returns {FaceSwitch | null}
   */
  function rightSwitch(def, unit, bundle) {
    if (typeof def?.right !== 'string' || !unit || !unit.info) return null;
    return { name: def.right, bundle, unit, on: false, entry: null, beh: false, force: false, sync: false, oneShot: false,
      once: !!def.rightOnce, test: def.rightRev ? faceLeft : faceRight, fixed: true };
  }
  /**
   * The copy of switch `sw` of live effect `l`, made on its owner as `_UpdateFace` does (BattleController.CreateEffect).
   * @param {LiveEntry} l @param {FaceSwitch} sw
   */
  async function startBack(l, sw) {
    if (sw.name === 'common_empty' || !hasOther(l.inst.def, sw.bundle, sw.name)) return;
    sw.loading = true;
    const def = await lib.load(sw.bundle, sw.name);
    sw.loading = false;
    if (!mod || !def || !sw.on || !live.includes(l) || l.inst.stopping) return;
    // `_syncPlayBackSpeed`: at this one's playback speed, else 1.0; a right copy is never mirrored (`fixed`)
    const speed = sw.sync && /** @type {number} */ (l.speed) > 0 ? l.speed : undefined;
    const inst = new mod.fxp.FxInstance(def, { quality: q(), facing: sw.fixed ? 1 : (sw.unit.visFacing ?? sw.unit.facing ?? 1) < 0 ? -1 : 1, speed, split: l.layer === layers.split, floor: sw.unit.z || 0, tilt: tiltOn(sw.unit, def) });
    const at = lifted(sw.unit, def); // created on the owner at its own _spawnLocation / mount point
    inst.object.position.set(at.x, at.y, at.z || 0);
    // a `_oneShot` back copy runs its own course (its front finished); any other ends with its front (OnFinish)
    sw.entry = addLive(inst, { view: at, owner: l.owner, buff: l.buff, onCaster: l.onCaster, until: sw.oneShot ? clockS + (def.duration || 3) / (speed ?? 1) + 0.5 : l.until, tag: l.tag, ...(speed ? { speed } : null), ...(sw.oneShot ? null : { backOf: l }) }, l.layer);
    trimLive();
  }
  /**
   * 2026-10-27 (official client `SwitchableBackEffect` / `SwitchableRightEffect`, `_UpdateFace(force)`; effect bundle W2d): a
   * switch of live effect `l` — forced as it plays (`OnPlay`), then each frame on a change only, or every frame with
   * `_forceCheckInUpdate` (`force`: the pauses written again, a finished copy made again); `_oneShot` / `_onlyCheckOnPlay` check
   * at play only. Turned: this one paused — per behaviour with `_useBehaviourPause` (`hidden`, its own), else the effect's
   * shared flag (`pzSelf`, stepPauses) — and its copy made once, then played on (its shared flag cleared); turned back: this one
   * plays on and the copy is paused, not finished. `_oneShot` finishes this one when it turns.
   * @param {LiveEntry} l @param {FaceSwitch} sw
   */
  function stepSwitch(l, sw) {
    if (l.inst.stopping || l.inst.done) { if (sw.entry && !sw.oneShot && !sw.entry.inst.stopping) sw.entry.inst.stop(); return; }
    const first = !sw.checked;
    if (!first && (sw.once || sw.oneShot)) return;
    sw.checked = true;
    const on = !!sw.test(sw.unit);
    if (!first && !sw.force && on === sw.on) return;
    sw.on = on;
    if (sw.beh) {
      l.hidden = on;
      l.inst.object.visible = !on && !l.offHeld && !l.paused;
    } else { l.pzSelf = on; setPaused(l); }
    if (sw.entry && (sw.entry.inst.stopping || !live.includes(sw.entry))) sw.entry = null;   // finished: made again
    if (sw.entry) { sw.entry.pzSelf = !on; setPaused(sw.entry); }
    else if (on && !sw.loading) startBack(l, sw);
    if (sw.oneShot && on) l.inst.stop();
  }
  /** Swap the switchable effects whose owner turned (each frame, before the players run). */
  function stepBackSwitches() {
    for (const l of live) {
      if (l.backSw) stepSwitch(l, l.backSw);
      if (l.rightSw) stepSwitch(l, l.rightSw);
    }
  }

  // ---- pause / finish behaviours (2026-10-21, official client; docs/rules/fx.md 「이펙트 멈춤·끝 조건」) ----------------
  // An effect pauses as its behaviours ask (FxInstance.pausers, fx_extract.py pause_scripts, render/fx/pause.js): the
  // client's `Effect.set_isPaused` → `ParticleEffect.OnPausedUpdated` switches its particle system off and
  // pauses it, and the unpause plays it on — here it is not drawn and not stepped while `paused`. PauseEffectIf and
  // PauseEffectIfNotIdle write the effect's own flag (`pzSelf`: the last writer wins), PauseEffectWithAnimation /
  // PauseEffectIfSpineEvent / FollowMountPoint / SwitchableBackEffect too or, with `_useBehaviourPause`, pause it per
  // behaviour (`pzBeh`: `SetBehaviourPause` — `Effect.get_isPaused` ORs them), another effect's PauseAnotherEffect holds it
  // (`pzBy`: `SetPausedByOthers`); FinishEffectIf finishes it.
  /** @param {LiveEntry} l @returns {View | null} */
  const entryOwner = (l) => l.unit || (l.owner != null ? lastViews?.get(l.owner) : null) || null;
  /** 2026-10-27: an `immune` term of PauseEffectIf — an enemy owner's record (fx/pause.js immuneTo); another owner: unknown. */
  /** @param {View | null | undefined} u @param {string | number} flag */
  const immuneOf = (u, flag) => (u?.info?.side === 'enemy' ? immuneTo(enemyDef(u.info.defId), flag) : null);

  // ---- FollowDirection (2026-10-22, official client; docs/rules/fx.md 「이펙트 방향」) --------------------------------------
  // A prefab with the client's FollowDirection on its root (fx_extract.py `follow`: 183 operator / 89 enemy prefabs, most
  // of them skill buffs) is turned again as it plays and every frame after (`Update`; once with
  // `_onlyFollowOnPlay`) to its owner's direction (fx/face.js followDir) through the same `ParticleEffect.FaceTo` it was
  // played with (faceTurn) — a FLIP_TWO_SIDE buff mirrors when its operator turns to an enemy behind it, a FOUR_DIRECTION
  // range lies along the deploy direction. The owner is the unit it is created on [추정: the client's `Behaviour.owner` is
  // the entity CreateEffect was given], else its caster
  /** @param {LiveEntry} l */
  function stepFollow(l) {
    const u = /** @type {View | null} */ ((l.view?.info && (lastViews?.get(l.view.id) || l.view)) || entryOwner(l));
    if (!u) return;
    l.followed = true;
    const dir = followDir(l.inst.def.follow, { side: u.visFacing ?? u.facing ?? 1, to: u.face?.to || null, deploy: u.dir || null });
    if (!dir) return;
    const t = effectTurn(l.inst.def, dir);   // 2026-11-17: a root of another effect class turns its body (bodyFace)
    const was = /** @type {NonNullable<FxInstance['turn']>} */ (l.inst.turn);   // (the frame loop steps only a turned effect)
    if (!t || (t.flip === was.flip && t.z === was.z && t.any === was.any)) return;
    l.inst.turn = t;
    l.inst.applyTurn(t);
  }
  // ---- FollowTileHeight (2026-10-22, official client; docs/rules/fx.md 「이펙트 방향」) --------------------------------------
  // A prefab with the client's FollowTileHeight on its root (fx_extract.py `tileH`: 伊内丝's sentry label / range, 圣聆初雪's
  // snow, 凛御银灰 S3's range) keeps its height at the tile under it: `_UpdateHeight` moves its world height
  // toward that tile's (MapUtil.GetTileHightByMapPosition of its own position) by at most `_followTileHeightSpeed` × the
  // frame's time — at once as it plays (`OnPlay`), then every frame (`Update`)
  /** @param {LiveEntry} l @param {number} g */
  function stepTileHeight(l, g) {
    const p = l.inst.object.position, h = tileTop(p.x, p.y);
    if (l.tileZ == null) l.tileZ = h;
    else { const d = h - l.tileZ; l.tileZ += Math.sign(d) * Math.min(Math.abs(d), /** @type {number} */ (l.inst.def.tileH) * g); }
    p.z = l.tileZ;
  }
  /** @param {LiveEntry} l */
  function setPaused(l) {
    const p = !!(l.pzSelf || l.pzBeh?.size || l.pzBy?.size);
    if (p === !!l.paused) return;
    l.paused = p;
    l.inst.object.visible = !p && !l.hidden && !l.offHeld;
  }
  /** @param {LiveEntry} l @param {unknown} pz @param {boolean} on */
  const behPause = (l, pz, on) => { if (on) (l.pzBeh ||= new Set()).add(pz); else l.pzBeh?.delete(pz); };
  /**
   * 2026-10-27 (official client): a PauseEffectWithAnimation / PauseEffectIfSpineEvent pause `pz.on` — its own with
   * `_useBehaviourPause` (`beh`: `SetBehaviourPause`), else the effect's shared flag (`set_isPaused`), written when the
   * behaviour sets it: as `pz.on` changes, or each frame with `now` (`_SetPause` from an event or `Update`).
   * @param {LiveEntry} l @param {PzOwn} pz
   */
  function ownPause(l, pz, now = false) {
    if (pz.rec.beh) { behPause(l, pz, !!pz.on); return; }
    if (pz.on == null || (!now && pz.on === pz.was)) return;
    pz.was = pz.on;
    l.pzSelf = !!pz.on;
  }
  /** The effects `l`'s PauseAnotherEffect holds are given back (it finished, ended or is paused itself). @param {LiveEntry} l */
  function releaseOthers(l) {
    for (const pz of /** @type {Pauser[]} */ (l.inst.pausers)) {
      if (pz.k !== 'pauseOther' || !pz.held) continue;
      for (const o of pz.held) { o.pzBy?.delete(l); if (live.includes(o)) setPaused(o); }
      pz.held.clear();
    }
  }
  /**
   * 2026-11-20: the unit an effect sits on as the client's owner — a status's unit, the target of a hit (play's anchor
   * carries its ground's id), else its owner — for PauseEffectIfDisappeared (`pauseGone`).
   */
  /** @param {LiveEntry} l */
  const sitsOn = (l) => (l.unit ? ownerOf(l.unit) : l.view?.info ? l.view.id : l.on ?? l.owner) ?? null;
  /**
   * PauseEffectIfDisappeared (`Update`: `set_isPaused(isDisappeared)` of an Enemy owner each frame, official client): paused
   * while the enemy it sits on is disappeared (`disappeared`). A paused effect does not run, so its end (`until`) waits by the
   * battle time it stood paused (`dtGame`). As the enemy shows again its view is a new one — the old left the board with it:
   * the effect is put on that view, then plays on (kept paused until the view is there, ≤ 1 s); one whose enemy died
   * meanwhile ends.
   * @param {LiveEntry} l
   * @param {PzGone} pz
   * @param {number} dtGame
   */
  function goneHold(l, pz, dtGame) {
    const id = sitsOn(l);
    if (id != null && disappeared.has(id)) {
      pz.held = true; pz.wait = null;
      if (l.until != null) l.until += dtGame;
      return true;
    }
    if (!pz.held) return false;
    if (gone.has(id)) { pz.held = false; if (!l.inst.stopping) l.inst.stop(); return false; }
    const v = lastViews?.get(id);
    if (v && v.alive !== false && !v.remove) {
      pz.held = false;
      if (l.view?.info && l.view.id === id && !l.unit) l.view = lifted(v, l.inst.def, !!l.buff);
      return false;
    }
    pz.wait ??= clockS + 1;
    if (clockS < pz.wait) { if (l.until != null) l.until += dtGame; return true; }
    pz.held = false;
    return false;
  }
  /** Each frame, before the effect steps: its pause / finish behaviours on its owner (entryOwner); `dtGame` this frame's battle s. @param {LiveEntry} l */
  function stepPauses(l, dtGame = 0) {
    const inst = l.inst, v = entryOwner(l);
    for (const pz of /** @type {Pauser[]} */ (inst.pausers)) {
      const r = pz.rec;
      if (pz.k === 'pauseIf') {
        const x = v ? pauseIfNow(/** @type {Parameters<typeof pauseIfNow>[0]} */ (r), v, immuneOf) : null;
        if (x != null) l.pzSelf = x;
      } else if (pz.k === 'pauseIdle') {
        const x = idlePause(r, v);
        if (x != null) l.pzSelf = x;
      } else if (pz.k === 'pauseMove') {
        const x = movePause(v);
        if (x != null) l.pzSelf = x;
      } else if (pz.k === 'pauseGone') {
        l.pzSelf = goneHold(l, pz, dtGame);
      } else if (pz.k === 'pauseMenu') {
        // 2026-11-01 (CN client, PauseEffectIfCharMenuNotOpen): paused unless the operator menu is open — this mode's battle
        // opens none [ASSUMED·CN: from the class name] (冻河's tocka_skill_01_buff_02 / _skill_02_buff_02)
        l.pzSelf = true;
      } else if (pz.k === 'pauseAnim') {
        // `_DoPause`: after `pre` s ÷ the playback speed, then `finish`; the restore (`_noPauseWhenValid`) after `back`
        const want = animPause(r, clipOf(v));
        if (want === true) {
          pz.back = null;
          if (!pz.on && pz.at == null) pz.at = clockS + (/** @type {number} */ (r.pre) > 0 ? /** @type {number} */ (r.pre) / (/** @type {number} */ (l.speed) > 0 ? /** @type {number} */ (l.speed) : 1) : 0);
        } else if (want === false) {
          pz.at = null;
          if (pz.on && pz.back == null) pz.back = clockS + (/** @type {number} */ (r.back) > 0 ? /** @type {number} */ (r.back) : 0);
        }
        if (pz.at != null && clockS >= pz.at) { pz.at = null; pz.on = true; if (r.finish && !inst.stopping) inst.stop(); }
        if (pz.back != null && clockS >= pz.back) { pz.back = null; pz.on = false; }
        ownPause(l, pz);
      } else if (pz.k === 'pauseSpine') {
        // `_pauseAtStart`; the Spine events come through spineEvent(); outside `anims` it plays (`Update`)
        const start = pz.on == null;
        if (start) pz.on = !!r.start;
        const clip = r.anims?.length ? clipOf(v) : null;
        const outside = !!clip && !/** @type {string[]} */ (r.anims).includes(clip);
        if (outside) pz.on = false;
        ownPause(l, pz, start || outside);
      } else if (pz.k === 'pauseOther') {
        // `OnPlay` / `Update`: the owner's effect named `effect`, after `pre` s; with `update`
        // again each frame, and given back while this one is paused
        pz.held ||= new Set();
        pz.at ??= clockS + (/** @type {number} */ (r.pre) > 0 ? /** @type {number} */ (r.pre) : 0);
        if (inst.stopping || inst.done || l.owner == null) { releaseOthers(l); continue; }
        if (clockS < pz.at || (pz.done && !r.update)) continue;
        pz.done = true;
        if (r.update && l.paused) { releaseOthers(l); continue; }
        for (const o of live) {
          if (o === l || o.owner !== l.owner || o.inst.def?.name !== r.effect || o.inst.stopping || pz.held.has(o)) continue;
          (o.pzBy ||= new Set()).add(l);
          pz.held.add(o);
          setPaused(o);
        }
      } else if (pz.k === 'freezeIf') {
        // 2026-12-03 (CN client, FreezeEffectIfOwnerControlled): drawn but its clock stopped (`frozen`, the frame loop) while its
        // owner is stunned (`stun`) / frozen (`frozen`), once it has played `warm` s [ASSUMED·CN: from the class name and its
        // fields] — 卡尔顿's token_10073_morphs_ghost_01
        const when = [];
        if (r.stun) when.push({ flag: 'STUNNED' });
        if (r.frozen) when.push({ flag: 'FROZEN' });
        l.frozen = !!v && inst.time >= (/** @type {number} */ (r.warm) || 0) && pauseIfNow({ when }, v) === true;
      } else if (pz.k === 'finishIf' && !inst.stopping) {
        const gone = l.owner != null && (!v || v.alive === false || v.remove);
        const clipEnd = r.animEnd && inst.animEnded;
        if ((r.ownerGone && gone) || clipEnd) inst.stop();
      }
    }
    setPaused(l);
  }
  /**
   * Official client (docs/rules/fx.md 「붙는 자리」): FollowMountPoint `_FollowMountPoint` each LateUpdate —
   * after the other behaviours' Update, so its pause is written last. With `_pauseWhenMountPointInvalid` the effect is
   * paused while its point is invalid and unpaused when it is back; `_onlyPauseWhenMountPointInvalid` only pauses it (nothing
   * of its own unpauses it again); `_useBehaviourPause` makes the pause its own. While the point is valid
   * `_followScale` gives the effect its point's scale (fxpoints.js pointScale) — after the clips (render loop).
   * `_pauseWhenFollowScaleNearlyZero` (`pauseWhenSmall`: 赫拉格's 严霜之下 S3 buff) pauses it as well while both sides of that
   * scale are under 0.02 (`_IsLocalScaleNearlyZero`).
   * @param {LiveEntry} l
   */
  function stepMount(l) {
    const m = /** @type {NonNullable<FxDef['mount']>} */ (l.inst.def.mount), bad = !!/** @type {Anchor} */ (l.view).invalid;
    const byScale = !!(m.followScale && m.pauseWhenSmall), sc = byScale && !bad ? /** @type {Anchor} */ (l.view).scale : null;
    const small = !!sc && Math.max(Math.abs(sc[0]), Math.abs(sc[1])) < 0.02;
    /** @param {boolean} on */
    const pause = (on) => { if (m.useBehaviourPause) behPause(l, 'mount', on); else l.pzSelf = on; };
    if (m.pauseWhenInvalid || byScale) pause((!!m.pauseWhenInvalid && bad) || small);
    if (m.onlyPauseWhenInvalid && bad) pause(true);
    setPaused(l);
  }

  // ---- RandomEmitter (2026-10-21, official client) -------------------------------------------------------------
  // A node with the client's RandomEmitter (fx_extract.py node `emit`: common_charge_cost_start_01 → 3 × common_charge_cost_01,
  // 德克萨斯 S1 and four more) plays `count` copies of another prefab: `_DoEmit` waits `_preDelay`, then for
  // each copy takes a random point of the box `from`–`to` through the node's transform (Transform.TransformPoint) and
  // creates the prefab there (BattleController.CreateEffectAtWorldPos: it stays where it was made), `_delayPerEffect` apart.
  // The copies come from the bundle of the prefab that emits them. [ASSUMED: RandomUtil.RandomVector3 is uniform per axis]
  /** @param {FxInstance['emitters'][number]} em */
  const emitAt = (em) => {
    const { from, to } = /** @type {{ from: number[], to: number[] }} */ (em.rec);
    /** @param {number} k */
    const r = (k) => Number(from[k]) + Math.random() * (Number(to[k]) - Number(from[k]));
    em.o.updateWorldMatrix(true, false);
    return new /** @type {FxMods} */ (mod).THREE.Vector3(r(0), r(1), r(2)).applyMatrix4(em.o.matrixWorld);
  };
  /** @param {LiveEntry} l @param {{ effect?: string, [key: string]: unknown }} rec @param {THREE.Vector3} p */
  async function emitCopy(l, rec, p) {
    const bundle = l.inst.def?.bundle;
    if (!bundle || !fxIn(bundle, /** @type {string} */ (rec.effect))) return;
    if (trace) trace({ kind: 'spawn', names: [rec.effect], by: l.owner ?? null, on: null, tag: 'random', facing: 1 }); // tests
    const def = await lib.load(bundle, /** @type {string} */ (rec.effect));
    if (!mod || !def || !layers.under) return;
    const inst = new mod.fxp.FxInstance(def, { quality: q(), split: l.layer === layers.split, floor: l.inst.object.position.z || 0 });
    inst.object.position.copy(p);
    const e = addLive(inst, { owner: l.owner, buff: false, until: clockS + (def.duration || 3) + 0.5 + inst.lead }, l.layer);
    if (e && def.fly) startFly(e);
    trimLive();
  }
  // ---- FlyToPredefinedLocation (2026-10-21, official client) ---------------------------------------------------
  // A prefab with the client's FlyToPredefinedLocation (fx_extract.py `fly`: common_charge_cost_01, the RandomEmitter copies
  // above) moves from where it was made to a HUD place and then finishes: `OnPlay` DOMove(place, `_duration`)
  // with ease `_easeType`, unscaled time when `_isIndependentUpdate`, OnComplete → FinishMe. The place
  // (BattleController.GetPredefinedLocationPosition → UIController.GetPredefinedLocationByUI) is the UI element's screen
  // point taken down to the map height; 卫戍协议's HUD plugin (AutoChessUIPlugin.HookPredefinedUILocation) answers
  // only AUTOCHESS_BOUND_BAR, so COST is the base battle UI's cost counter = our DP counter (`.dpbox`, ui/combatHud.js).
  // [ASSUMED: its centre; the board the viewer looks at is the viewer's side — the client keeps another side's copy where it is]
  /** @type {Readonly<Record<number, string | undefined>>} */
  const FLY_PLACE = {
    0: '.dpbox',          // PredefinedLocation COST
    // AUTOCHESS_BOUND_BAR: the client's BoundBarAnchor (act1 / act2autochess_battle_ui_plugin) is a fixed point, the
    // screen's middle 35 units under its top — the centre of the round bar (34 units under it, css/hud-art.css), over the bond strip
    8: '.gtop__center',
  };
  /** @type {Readonly<Record<number, (t: number) => number>>} */
  const EASE = { 1: (t) => t, 5: (t) => t * t }; // DOTween Linear, InQuad (others fall back to InQuad [ASSUMED])
  /** @param {number} loc */
  function flyTarget(loc) {
    const sel = FLY_PLACE[loc];
    const el = sel && host?.ownerDocument?.querySelector(sel);
    const cv = layers.under?.canvas;
    if (!el || !cv || !camera) return null;
    const r = el.getBoundingClientRect(), c = cv.getBoundingClientRect();
    if (!r.width || !c.width || !c.height) return null;
    const { THREE } = /** @type {FxMods} */ (mod);
    const ndc = new THREE.Vector2(((r.left + r.width / 2 - c.left) / c.width) * 2 - 1, -(((r.top + r.height / 2 - c.top) / c.height) * 2 - 1));
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3()); // the map height
  }
  /** @param {LiveEntry} l */
  function startFly(l) {
    const f = /** @type {NonNullable<FxDef['fly']>} */ (l.inst.def.fly);
    /** @type {Fly} */
    const fly = { from: null, to: null, dur: Math.max(1e-3, Number(f.dur) || 0), real: !!f.real, t: 0, ease: EASE[f.ease] || EASE[5] };
    // the client's `OnPlay` comes after the root's `_delayToPlay`; the place is read then, in a frame: the first effect of a
    // page is made before the camera has its pose. No such place on this screen (the debug arena; 凛御银灰's 战鹰
    // eagle_flyToHand_01, whose Svash2FlyToPredefinedTokenCard flies to his eye's deploy card — a card this HUD has not): it
    // stays, and still finishes then
    fly.begin = () => {
      const from = l.inst.object.position.clone(), to = flyTarget(f.loc);
      if (to) l.view = null;   // a spawn on a unit: the flight moves it, not the unit
      fly.from = f.inv ? to : from;
      fly.to = f.inv ? from : to;
    };
    l.fly = fly;
  }
  /**
   * One frame of a flying effect: `dt` real seconds, `dtGame` battle seconds; at the end it finishes.
   * @param {LiveEntry} l
   * @param {number} dt
   * @param {number} dtGame
   */
  function stepFly(l, dt, dtGame) {
    if (l.inst.wait > 0) return;
    const f = /** @type {Fly} */ (l.fly);
    if (f.begin) { f.begin(); f.begin = null; }
    f.t = Math.min(f.dur, f.t + (f.real ? dt : dtGame));
    if (f.from && f.to) l.inst.object.position.lerpVectors(f.from, f.to, f.ease(f.t / f.dur));
    if (f.t >= f.dur) { l.fly = null; if (!l.inst.stopping) l.inst.stop(); }
  }

  /** Play the copies of a live effect's emitters whose time has come (effect seconds since its node showed). @param {LiveEntry} l */
  function stepEmitters(l) {
    const inst = l.inst;
    if (inst.stopping || inst.wait > 0) return;
    for (const em of inst.emitters) {
      const { count, pre = 0, per = 0 } = /** @type {{ count: number, pre?: unknown, per?: unknown }} */ (em.rec);
      const t = inst.time - (em.o.userData.t0 || 0), sp = /** @type {number} */ (l.speed) > 0 ? /** @type {number} */ (l.speed) : 1;
      while (em.next < count && t >= (Number(pre) + em.next * Number(per)) * sp) {
        em.next++;
        emitCopy(l, em.rec, emitAt(em));
      }
    }
  }

  // ---- OnPlayEmitter / OnFinishEmitter (2026-10-21, official client) ---------------------------------------------
  // A node with the client's OnPlayEmitter (fx_extract.py node `onPlay`; 33 operator and enemy prefabs, all on the root: buffs
  // that add their ground copy — fartth_skill_03_buff_02 → _XZ, skadi2_skill_03_buff_03 → _XZ — or their other parts) creates other
  // prefabs when its effect plays (`_OnPlayInternal`: now when `_instant`, else `_preDelay` s later): `_DoEmit`
  // through BattleController.CreateEffect on the effect's owner — the unit it was created on — each at its own
  // _spawnLocation, or at this node with `_useSourceEffectPos`; `_clearWhenFinish` finishes them when this one finishes
  // (OnFinish). OnFinishEmitter (`onFinish`; 22 prefabs: the `_end` copies of range rings and buffs) creates its prefabs when the
  // effect finishes (OnFinish), on the owner or at the effect's map position (`_useEffectPosition`). Without an owner
  // (an effect on a point) both play at the effect's place. They come from the bundle of the prefab that emits them, played
  // with the owner's facing (the overload without a direction asks the target for one too [추정: its faceVector]).
  /** @param {LiveEntry} l @param {OnEmit} em */
  const onEmitNow = (l, em) => (/** @type {number} */ (/** @type {EmitPlay} */ (em.play).pre) > 0 ? l.inst.time - (em.o.userData.t0 || 0) >= Number(/** @type {EmitPlay} */ (em.play).pre) * (/** @type {number} */ (l.speed) > 0 ? /** @type {number} */ (l.speed) : 1) : true);
  /**
   * Whether OnPlayEmitterIf's checks `cond` (`onPlayIf[].if`) hold for the unit live effect `l` sits on: `motion` its
   * changeableMotionMode (WALK 0, FLY 1 — the view's `flying`). No unit: the client's owner pointer is not valid — nothing plays.
   * @param {LiveEntry} l @param {{ motion?: unknown } | null | undefined} cond
   */
  function onEmitIf(l, cond) {
    if (!cond) return true;
    const unit = l.view?.info && l.view.id != null ? lastViews?.get(l.view.id) || null : null;
    if (!unit) return false;
    return cond.motion == null || (unit.flying ? 1 : 0) === cond.motion;
  }
  /**
   * @param {LiveEntry} l @param {EmitPlay} rec @param {unknown} here
   * @returns {Promise<LiveEntry | null>[]}
   */
  function onEmitPlay(l, rec, here) {
    const bundle = /** @type {string} */ (l.inst.def?.bundle);   // (none: fxIn finds nothing)
    const unit = l.view?.info && l.view.id != null ? lastViews?.get(l.view.id) || null : null;
    const pt = () => { const p = l.inst.object.position; return { x: p.x, y: p.y, z: p.z || 0 }; };
    const at = here || !unit || unit.alive === false || unit.remove ? pt() : unit;
    /** @type {Promise<LiveEntry | null>[]} */
    const kids = [];
    for (const n of /** @type {string[]} */ (rec.effects)) {
      if (!fxIn(bundle, n)) continue;
      // (2026-12-09, official client) a kid the wrapper does not keep (`_clearWhenFinish` off) and that its owner holds
      // (`_holdByOwner` → Entity.HoldEffect) ends with that owner (Entity.OnFinish → ClearHoldEffects: FinishMe at once), not
      // with its prefab's length: `ownerHold` (spawn) — only under a buff, which stopBuffs / stopOwned end with the owner
      kids.push(spawn(bundle, n, at, { owner: l.owner ?? null, buff: !!l.buff, on: unit?.id ?? l.on ?? null, tag: 'emit', until: rec.clear ? l.until : undefined, ...(!rec.clear && unit && l.buff ? { ownerHold: true } : null) },
        { over: l.layer === layers.over, facing: unit ? efacing(unit) : 1 }));
    }
    return kids;
  }
  /**
   * 2026-11-17 (maintainer report: no ice on a frozen enemy since 2026-11-16): a status effect whose root only emits others
   * as it plays — no particle, clip, trail, line or mesh of its own (buff_frozen_to_enemy: an empty root and two
   * OnPlayEmitterIf) — is `done` the moment it is made, so stepOnEmit saw it ending and never played its children, and
   * the status loop made it again every frame. The client's buff effect lives until the buff ends it (FinishMe):
   * such a wrapper is `held` (playStatus) and counts as live until it is stopped; its `clear` children end with it.
   */
  /** @param {FxInstance} inst */
  const emitsOnly = (inst) => !!inst.onEmit?.some((em) => em.play) && !inst.systems.length && !inst.clips.length
    && !inst.sms.length && !inst.trails.length && !inst.lines.length && !inst.holdMeshes;
  /** Whether live effect `l` has ended: its instance done, unless it is a held wrapper not yet stopped. */
  /** @param {LiveEntry} l */
  const ended = (l) => l.inst.done && !(l.held && !l.inst.stopping);
  /**
   * The client's `Effect.FinishMe(false)` on live effect `l`: its behaviours finish and its first system stops
   * (FxInstance.finish), and the pool takes it back its prefab's `_delayToFinish` later (def.finish → the live loop's
   * `finishAt`); none / 0: at once, its particles with it.
   * @param {LiveEntry} l
   */
  function finishMe(l) {
    const fin = Number(l.inst.def?.finish);
    if (fin > 0) { l.inst.finish(); if (!(/** @type {number} */ (l.finishAt) <= clockS + fin)) l.finishAt = clockS + fin; } else l.inst.stop(true);
  }
  /** Play a live effect's OnPlayEmitter prefabs when their time comes and its OnFinishEmitter prefabs when it finishes. @param {LiveEntry} l */
  function stepOnEmit(l) {
    const inst = l.inst, ending = inst.stopping || ended(l);
    for (const em of /** @type {OnEmit[]} */ (inst.onEmit)) {
      if (em.play && !em.kids && !ending && inst.wait <= 0 && onEmitNow(l, em)) {
        // (2026-11-16, official client OnPlayEmitterIf.OnPlay) a conditional one checks its owner once, as it plays: none on a fail
        em.kids = onEmitIf(l, em.play.if) ? onEmitPlay(l, em.play, em.play.srcPos) : [];
      }
      // 2026-10-27 (official client `OnPlayEmitter.OnPaused`, effect bundle W2d): `_keepPauseSync` (`keepPause`) pauses and
      // unpauses the effects it made with this one (their shared flag)
      if (em.play?.keepPause && em.kids && !!l.paused !== !!em.paused) {
        const pz = em.paused = !!l.paused;
        for (const k of em.kids) Promise.resolve(k).then((c) => { if (c && live.includes(c)) { c.pzSelf = pz; setPaused(c); } });
      }
      if (ending && !em.ended) {
        em.ended = true;
        // (2026-11-21, official client) `OnPlayEmitter.OnFinish` → `Effect.FinishEffects`: FinishMe(false) on each kid it kept.
        // A soft stop() left the kid's live particles to run out: an enemy's 冻结 ice (buff_frozen_to_walk, no
        // `_delayToFinish`) stood ~5 s on an enemy already walking again (maintainer report)
        if (em.play?.clear && em.kids) for (const k of em.kids) Promise.resolve(k).then((c) => { if (c && !c.inst.stopping) finishMe(c); });
        if (em.finish) onEmitPlay(l, em.finish, em.finish.effPos);
      }
    }
  }
  // `dry` (tests, 2026-10-21): a dry layer loads no prefab, so what a prefab creates once it plays — its OnPlayEmitter /
  // OnFinishEmitter prefabs (stepOnEmit) and RandomEmitter copies (stepEmitters) — never reached `trace`. Each started
  // prefab's JSON alone is read here and those are traced as the live path traces them (spawn: tag 'emit', on the unit the
  // parent sits on; emitCopy: tag 'random', at a point), then theirs. Whether the parent lives to finish is not followed:
  // its OnFinishEmitter prefabs are traced with the ones it plays.
  const dryDefs = new Map();
  /** @param {string} bundle @param {string} name @param {unknown} by @param {unknown} on @param {Set<string>} [seen] */
  function dryFollow(bundle, name, by, on, seen = new Set()) {
    const key = `${bundle}/${name}`;
    if (!trace || typeof fetch !== 'function' || seen.has(key)) return;
    seen.add(key);
    let p = dryDefs.get(key);
    if (!p) {
      p = fetch(`/assets/local/fx/${encodeURIComponent(bundle)}/${encodeURIComponent(name)}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      dryDefs.set(key, p);
    }
    p.then((/** @type {DryDef | null} */ def) => {
      const has = (/** @type {unknown} */ n) => typeof n === 'string' && !!index?.bundles?.[bundle]?.includes(n);
      for (const node of def?.nodes || []) {
        // (2026-11-16) an OnPlayEmitterIf's by the unit it sits on, when that view is known (both without one)
        const v = on != null ? lastViews?.get(on) : null;
        const ifs = (node.onPlayIf || []).filter((r) => r?.if?.motion == null || !v || (v.flying ? 1 : 0) === r.if.motion);
        for (const n of [...(node.onPlay?.effects || []), ...ifs.flatMap((r) => r.effects || []), ...(node.onFinish?.effects || [])]) {
          if (!has(n)) continue;
          trace({ kind: 'spawn', names: [n], by, on, tag: 'emit', facing: 1 });
          dryFollow(bundle, n, by, on, seen);
        }
        if (/** @type {number} */ (node.emit?.count) > 0 && has(/** @type {DryEmitter} */ (node.emit).effect)) {
          trace({ kind: 'spawn', names: [/** @type {DryEmitter} */ (node.emit).effect], by, on: null, tag: 'random', facing: 1 });
          dryFollow(bundle, /** @type {DryEmitter} */ (node.emit).effect, by, null, seen);
        }
      }
    });
  }

  // local patch (maintainer report 2026-10-08: 赤刃明霄陈's S3 dragon over the 阻隔工事 crate behind her): the client's map and its
  // devices are opaque geometry in the depth buffer, so an effect renderer that tests depth (`_ZTest` 4 — fxplayer.js
  // userData.ztest; her dragon head, most of the 剑气 trail) is hidden inside / behind a crate or a raised tile, while one
  // with `_ZTest` 0 draws over it. The board is another canvas here: its raised tiles (tile tops, `grid()`) and the battle's
  // device boxes (render/units.js DeviceView: crates, turrets) are drawn into each effect canvas's depth only, first.
  /** @type {ReturnType<typeof makeOccluders> | null} */
  let occ = null, occKey = '', /** @type {unknown} */ occGrid = null, /** @type {number[][]} */ occTiles = [], occGridN = 0;
  const OCC_DOWN = 0.05; // tops a little lower: an effect on a unit standing on a high tile is at that height (fxplayer.js floor cut)
  /** @param {typeof import('../../vendor/three.module.js')} THREE @param {THREE.Scene[]} scenes */
  function makeOccluders(THREE, scenes) {
    const geo = new THREE.BufferGeometry();
    // 2026-10-28: a position from the start — three.js keys the program by it, so prewarm links the one syncOccluders' boxes draw with
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    geo.setDrawRange(0, 0);
    const mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, depthTest: true, side: THREE.DoubleSide });
    const meshes = scenes.map((sc) => {
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = -1e9; m.frustumCulled = false; m.layers.enableAll(); m.visible = false;
      sc.add(m);
      return m;
    });
    return { THREE, geo, meshes };
  }
  /** Rebuild the occluder boxes when the raised tiles or the live device boxes changed; none off the 3D board. */
  function syncOccluders() {
    if (!occ) return;
    let on = false;
    try { on = !!under(); } catch { /* 2D board: the units canvas paints the board */ }
    const devs = [];
    let g = null;
    if (on) {
      try { g = grid(); } catch { /* none */ }
      if (g !== occGrid) { // the tile boxes change with the stage only (render/tiles.js rebuilds its grid)
        occGrid = g; occGridN++; occTiles = [];
        if (Array.isArray(g)) for (const row of g) for (const t of row || []) {
          const h = t && t.drawn ? (t.h || 0) + (t.devH || 0) : 0;
          if (h > OCC_DOWN + 0.01) occTiles.push([t.c, t.r, 0.5, h - OCC_DOWN]);
        }
      }
      if (lastViews) for (const v of lastViews.values()) {
        if (!v || !v.spec || !(v.spec.height > 0) || v.alive === false || v.remove || !('box' in v)) continue;
        devs.push([v.x, v.y, (v.spec.size || 0.8) / 2, (v.z || 0) + v.spec.height - OCC_DOWN]);
      }
    }
    const key = on ? `${occGridN}|${devs.map((b) => b.map((x) => Math.round(x * 100)).join(',')).join(';')}` : '';
    const boxes = on ? [...occTiles, ...devs] : [];
    if (key === occKey) return;
    occKey = key;
    const pos = new Float32Array(boxes.length * 36 * 3);
    let k = 0;
    /** @param {number} x @param {number} y @param {number} z */
    const v = (x, y, z) => { pos[k++] = x; pos[k++] = y; pos[k++] = z; };
    /** @param {[number, number, number]} a @param {[number, number, number]} b @param {[number, number, number]} c @param {[number, number, number]} d */
    const quad = (a, b, c, d) => { v(...a); v(...b); v(...c); v(...a); v(...c); v(...d); };
    for (const [x, y, hw, top] of boxes) {
      const x0 = x - hw, x1 = x + hw, y0 = y - hw, y1 = y + hw, z0 = -1, z1 = top;
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
      quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
      quad([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]);
      quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]);
      quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]);
      quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]);
    }
    occ.geo.dispose();
    occ.geo.setAttribute('position', new occ.THREE.BufferAttribute(pos, 3));
    occ.geo.setDrawRange(0, boxes.length * 36);
    for (const m of occ.meshes) m.visible = boxes.length > 0;
  }

  /** local patch: whether the effects on units split by sorting now ('high', a see-through units canvas — the 3D board). */
  function splitOn() {
    if (q() !== 'high') return false;
    try { return !!under(); } catch { return false; }
  }

  /**
   * A skill ended: its loops end. Not the statuses the unit wears (`status`, fxstatus.js): the sim ends those (statusOff);
   * stopped here, their `again` restarted them from the start the next frame (2026-10-16).
   * (2026-10-23, official client) `now` = the client's end of a buff's effect: `BuffContainer._FinishAndRemoveBuff` →
   * `Entity.OnBuffFinish` → `RemoveBuffEffect` → `Effect.FinishMe` (not immediately; a cast's looping effects the same,
   * `CastEffectOptions._ClearEffects`) — its first system stops and its `_inactiveOnFinish` nodes go off (FxInstance.finish),
   * the effect goes its prefab's `_delayToFinish` later (def.finish); none / 0: at once. It stopped every system before.
   * @param {unknown} ownerId
   */
  function stopBuffs(ownerId, now = false) {
    for (const l of live) if (l.buff && !l.status && l.owner === ownerId) endBuffFx(l, now);
    bendEnd(ownerId, true);
  }
  /** One buff's effect ends (stopBuffs' `now`). @param {LiveEntry} l @param {boolean} now */
  function endBuffFx(l, now) {
    const fin = now ? Number(l.inst.def?.finish) : 0;
    if (fin > 0) { l.inst.finish(); if (!(/** @type {number} */ (l.finishAt) <= clockS + fin)) l.finishAt = clockS + fin; } else l.inst.stop(now);
  }
  /**
   * The unit left the field (knocked out / withdrawn): its buffs and the one-shots on it end; hits it made on targets play
   * on — except its cast's looping ones (2026-10-11: `OnCastFinish` clears the `_oneshot` 0 effects, OWNER_DEAD too).
   * @param {unknown} ownerId
   */
  function stopOwned(ownerId) {
    for (const l of live) {
      if (l.owner !== ownerId || !(l.buff || l.onCaster || l.tag === 'castLoop')) continue;
      // (2026-12-09) one a kit plan's `hold` keeps (render/fx/kitofficial.js: 引星棘刺's special unit linked to her S3 area)
      // stays until then, as a timed zone effect: finished at its end, no longer hers to hold again
      if (Number(l.holdUntil) > clockS) { l.onCaster = false; l.tag = null; l.pinned = true; zoneEnd(l, /** @type {number} */ (l.holdUntil), true); continue; }
      l.inst.stop(true);
    }
  }

  // the trail's 'rotation_z' node is the client's heading pivot: the dragon's head points along +x at 0° (the prefab's
  // own 90° = UP); board x = column, y = row (UP = +row). Re-aimed on every 'fx' step, so it turns with the 剑气 at walls
  /** @param {FxInstance} inst @param {string} dir */
  function aimMover(inst, dir) {
    const deg = DIR_DEG[dir];
    const pivot = deg != null && inst.nodes?.find((o) => o && o.name === 'rotation_z');
    if (pivot) pivot.rotation.set(0, 0, (deg * Math.PI) / 180);
  }

  // 望's 棋子 (kits/ops/op-wang.js): its effects are the token's own (pkgrps/btl_pfb_fx_token_3.ab → bundle wang_token).
  // 'zone' with the stone token = it went off (skill 1 取势 / 2 连星 along its link axes / 3 the x-1 diamond);
  // 'wangLink' = it activated (the golden cross, once); 'summon' of a stone = placed. The ground marks (the stone's own
  // looping cross, the link line) go on the lower layer, under the stone's model; the explosions over it. [ASSUMED] which prefab is which,
  // by name; S2's line blast is turned by its 'rotation_z' pivot (h = 0°, v = 90°).
  const STONE = 'token_10064_wang_stone1', STONE_FX = 'wang_token';
  // (maintainer re-report 2026-10-08 「터질 때 직선 파티클이 폭발 범위보다 넓게 나옴」): what the client plays at the
  // stone is its trigger's cast effect only — sktok_wang_1 / sktok_wang_3 `_castEffects`, sktok_wang_2/ExplodeRow·Col·Cross
  // `_effectKey` (the line, turned by `rotation_z`) and the 跟子 projectiles' `_effectOnTrigger` (EN client [uc]skills.ab /
  // [uc]projectiles.ab). The `_02` prefabs are the HIT effects on each enemy hit (ExplodeRow `_hitEffects`, the S3 跟子's
  // `_effectsWhenHit`; stoneBlastFx `target`), and token_wang_skill_03_hit_03 — a copy of the S3 blast 2 tiles off along its
  // `rotation_z` — is referenced by no ability, skill, projectile or table: it is not played (it drew a second blast and
  // its line particles up to ~9 tiles out beside the x-1 diamond).
  // (stoneBlastFx / inStoneBlast below the layer)
  // owner: a stone's id — the effect follows it as a buff and stops on its 'die' (used up / withdrawn); without an
  // owner it is a one-shot, stopped after its prefab's duration even if a system loops (token_wang_birth_01_buff's
  // looping 'sz' kept its cross on the board forever)
  // local patch (maintainer report 2026-10-07, capture: the hand-placed stone glows yellow, the talent's 跟子 has black
  // wisps): a 跟子 is 望's projectile (PRTS 备注; client projectile_chr_wang_stone1/2/3), whose effects are hers (bundle
  // wang): `_effectsToTileWhenStart` wang_passive_01_buff (the black / white / gold rings, andi_lne) and
  // `_triggeredEffect` wang_passive_01_buff_02; the placed token's are its prefab `_startEffect` token_wang_birth_01_buff
  // and sktok_wang_N/TriggeredEffect token_wang_01_buff [추정: TriggeredEffect = 激活, the link]
  // (maintainer re-report 2026-10-08 「바둑알 이펙트 루프가 아직 안 됨」): the activation effect (STONE_ON) is a
  // buff's `overrideEffectKey` (sktok_wang_N/TriggeredEffect `_buffs[0]`) and both it and the 跟子's `_triggeredEffect` are
  // held by their owner (root ParticleEffect raw int #17 = `_holdByOwner` 1, as every status buff; the blasts 0 — official
  // client 2026-10-10: the field order of ParticleEffect, and `Effect._InitLocationFromEntity` ends with entity.HoldEffect;
  // not `_isLoop` as first guessed): their dark / gold wisps (the `line` meshes, dissolved in over 0.6 s by the clip) stay on the stone while it stands —
  // the official capture's upper stone. We dropped them after the clip (~1 s), so they flashed once; and the stones
  // placed linked in the prep never showed them (their 'wangLink' came before the view entered the field — the early
  // buffer, screens/game/early.js keepEarly). Kept now (playAt `keep`), stopped at the stone's 'die' (used up / withdrawn).
  const FOLLOWER_FX = 'wang';
  const STONE_BORN = { stone: 'token_wang_birth_01_buff', follower: 'wang_passive_01_buff' };
  const STONE_ON = { stone: 'token_wang_01_buff', follower: 'wang_passive_01_buff_02' };
  // local patch (maintainer 2026-10-08 「수동, 재능 바둑돌 이펙트가 loop 되지 않고 한번만 나타나고 있어서 모르겠어」): official capture
  // (maintainer's notes 2026-10-07) — a stone's glow / cross / link line sit on its ball, 0.19 tile (on
  // screen) above the shadow; ours drew them on the ground (_spawnLocation 5) under the ball, where the stone's own looping
  // glow (the `sz` systems) hid under its shadow and only the first burst read. The ball centre is 0.18 tile up on screen.
  // (maintainer re-report 2026-10-08 「바둑알 밑의 십자가 모양 이펙트가 타일 위치와 어긋남」): the birth effects' cross
  // (`sz` / `sz1`: flat quads 1 tile long in the ground plane) is a ground mark — in the official capture its arms run edge
  // to edge of the stone's tile, about its middle (8–10 px of a ~250 px tile above it); lifted to the ball it sat 0.15 tile
  // up the tile and slid off it by the perspective, so STONE_BORN plays on the ground again (the 跟子's rings are
  // `_effectsToTileWhenStart` too). The activation wisps and the link line stay on the ball (the wisps wrap it in the capture).
  // 2026-10-22 (docs/rules/render.md 「모델 위치값」): STONE_BALL is the ball above the MODEL's root, and the model stands
  // at its prefab's FaceSwitcher place (units.js modelDY / modelDZ; the stone's is fxpoints.js STANDARD_PLACE) — about
  // 0.16 tile below the stone's point on screen, so the ball is ~0.02 tile above it, where the 跟子's `qizi (1)` is
  const STONE_BALL = 0.18, STONE_FACE = modelOffset(STANDARD_PLACE.face);
  // (maintainer report 2026-10-16: the effects on the balls slid off them toward the board's edges) The ball is drawn
  // straight above the stone's root on screen (an upright billboard), but a point raised in world z drifts away from the
  // screen centre under the perspective camera (≈ 0.04 tile per column off centre at the ball's height): the world point
  // whose projection IS the drawn ball comes from fxpoints.js liftedPoint, as a model point's does.
  const BALL_P = { x: 0, y: 0, s: 0, depth: 0 }, BALL_Q = { x: 0, y: 0, s: 0, depth: 0 };
  /**
   * World point of the ball centre of a stone at (x, y) on ground z0: drawn STONE_BALL tile above its model's root on screen.
   * @param {number} x0 @param {number} y0 @param {number} g0
   */
  const ballAt = (x0, y0, g0, out = { x: 0, y: 0, z: 0 }) => {
    const x = x0 + STONE_FACE.dx, y = y0 + STONE_FACE.dy, z0 = g0 + STONE_FACE.dz;
    if (!camRef || typeof camRef.project !== 'function') { out.x = x; out.y = y; out.z = z0 + STONE_BALL; return out; }
    const r = camRef.project(x, y, z0, BALL_P);
    return liftedPoint(camRef, x, y, z0, r.y, r.x, r.y - STONE_BALL * r.s, out, BALL_Q);
  };
  /**
   * A stone view's ball as an effect anchor (follows the view).
   * @param {View} v
   */
  const ballOf = (v) => {
    const p = { x: 0, y: 0, z: 0 };
    const at = () => ballAt(v.x, v.y, (v.z || 0) + (v.hover || 0), p);
    return {
      get x() { return at().x; }, get y() { return v.y; }, get z() { return at().z; },
      get alive() { return v.alive; }, get remove() { return v.remove; }, id: v.id, info: v.info,
    };
  };
  // (2026-10-08: the 3-second replay of a 跟子's wang_passive_01_buff (a2bd93de, [추정]) is gone — the capture's wisps
  // are its activation effect, kept above; the birth prefab's rings are one-shot systems and its `sz1` cross loops itself)
  /** local patch: whether 望's stone effects play here (render/fx.js then skips its procedural stand-in). */
  const stonesOn = () => !!(index?.bundles?.[STONE_FX] && !failed && q() !== 'low');
  // `keep`: with an owner, the effect stays after its clip and systems end (a loop prefab whose meshes hold — STONE_ON)
  // until the owner's 'die' stops it (update)
  /** @param {string[]} names @param {View | Anchor | Pt} at @param {PlayAtOpts} [opts] */
  async function playAt(names, at, { deg = null, owner = null, under = false, bundle = STONE_FX, keep = false } = {}) {
    const prefabs = index?.bundles?.[bundle];
    const scene = stormGen;
    if (!prefabs || !(await ensure())) return;
    for (const n of names) {
      if (!prefabs.includes(n)) continue;
      const def = await lib.load(bundle, n);
      if (!mod || scene !== stormGen) return;   // destroyed, or its battle ended, while the file loaded
      if (!def) continue;
      const inst = new mod.fxp.FxInstance(def, { quality: q() });
      if (deg != null) { const p = inst.nodes?.find((o) => o && o.name === 'rotation_z'); if (p) p.rotation.set(0, 0, (deg * Math.PI) / 180); }
      inst.object.position.set(at.x, at.y, at.z || 0);
      const until = owner == null ? clockS + (def.duration || 3) + 0.5 : Infinity;
      addLive(inst, { view: owner == null ? null : at, owner, buff: owner != null, until, keep: !!keep && owner != null }, under ? layers.under : layers.over);
      trimLive();
    }
  }
  // ---- local patch (LOCAL-PATCH.md 「전투 화면 UI」 ⑤): status effects (render/fxstatus.js decides which, when) -------------
  // A shared-bundle prefab (battle/prefabs/effects/buff.ab, common.ab) looping on a unit while its status lasts, at `frac`
  // of its drawn height (the prefab's _spawnLocation: feet 0 / body .5 / head 1, through fx.js bodyZ), over the units
  // (the 冻结 block encases the model, the marks float over heads); stopped by statusOff, the unit's death or clear().
  // The prefabs are held by their owner (root `_holdByOwner` 1) though some systems run once (buff_silence: 1 s) — a status
  // effect that ends while its status is still on starts again (update).
  /** @type {Camera | null} */
  let camRef = null;
  // local patch (maintainer report 2026-10-07, video: 史尔特尔's blast sits on the enemy's body): the prefab root's
  // `_spawnLocation` (fx_extract.py spawn: 2 body / HIT point, 4 head; 1 feet, 5 ground centre and the rest stay on the
  // ground) lifts an effect placed on a unit; points stay where they are
  /** @type {Readonly<Record<number, number>>} */
  const SPAWN_FRAC = { 2: 0.5, 4: 1.1 };
  // local patch (maintainer report 2026-10-08: 비르투오사's S3 effect comes out of the cello she holds; generalised by the
  // same day): _spawnLocation 3 / 6 (MUZZLE_POINT) and MP_SPECIAL_N are the model's Muzzle / SpecialPointN (fxpoints.js
  // pointKey; chararts DefaultSkin, mostly Spine bone followers — 비르투오사's SpecialPoint0 follows F_Weapon_Chord /
  // B_Weapon_Chord, her cello). The table (tools/local-extract/char_points.py → points.json) covers the operators; a unit
  // without the point (an enemy, a melee model's muzzle, no table) keeps the old place, the ground
  /** @type {Record<string, PtsTable | undefined> | null} */
  let points = null;
  // 2026-11-17: the skin data pack's two tables (render/fxskin.js), fetched with the first unit drawn in a skin — never otherwise
  /** @type {SkinFxDoc | null} */
  let skinFx = null, /** @type {Record<string, PtsTable | undefined> | null} */ skinPts = null, /** @type {Promise<void> | null} */ skinLoad = null;
  /** @param {string} u @returns {Promise<unknown>} */
  const skinJson = (u) => (typeof fetch !== 'function' ? Promise.resolve(null)
    : fetch(u).then((r) => (r.ok ? r.json() : null)).then((d) => (d && typeof d === 'object' ? d : null), () => null));
  const skinTables = () => (skinLoad ||= Promise.all([skinJson(SKIN_EFFECTS_URL), skinJson(SKIN_POINTS_URL)]).then(([e, p]) => { skinFx = /** @type {SkinFxDoc | null} */ (e); skinPts = /** @type {Record<string, PtsTable | undefined> | null} */ (p); }));
  /**
   * The skin key unit view `v` is drawn in (render/units.js skinKey: the skin gate's answer for its scene), or null.
   * @param {View | null | undefined} v
   */
  const skinOf = (v) => {
    const k = v?.info && typeof v.skinKey === 'string' && v.skinKey ? v.skinKey : null;
    if (k && !skinLoad) skinTables();
    return k;
  };
  /**
   * The effect `v` plays for `name`: its skin's (CharacterSkinHooker `_replaceEffectPairs`, fxskin.js skinEffect) once loaded.
   * @param {View | null | undefined} v
   * @param {string} name
   */
  const skinName = (v, name) => { const k = skinOf(v); return k && skinFx ? skinEffect(skinFx, k, name) : name; };
  /**
   * `skinName` after the tables are loaded (an effect of a unit drawn in a skin waits for them; any other plays at once).
   * @param {View | null | undefined} v
   * @param {string} name
   */
  const skinNameNow = async (v, name) => { if (skinOf(v)) await skinTables(); return skinName(v, name); };
  /**
   * `run(name)` with the status effect `src` plays for `name`: at once, or once the skin tables are in for a source drawn in a skin.
   * @param {View} src
   * @param {string} name
   * @param {(name: string) => void} run
   */
  const statusTrace = (src, name, run) => { if (!trace && !dry) return; if (skinOf(src)) skinNameNow(src, name).then(run); else run(name); };
  /**
   * Where lib.load finds prefab `n` asked of folder `bundle`: [folder, file] in the skin folder when `bundle` lacks it and the
   * skin folder has it (fxskin.js skinFile — a skin's effect, or a prefab a skin prefab creates by name); a prefab a skin
   * prefab names that only a default bundle has comes from there. Null: as asked.
   * @param {string} bundle
   * @param {string} n
   */
  function skinAt(bundle, n) {
    if (!skinFx || index?.bundles?.[bundle]?.includes(n)) return null;
    const f = skinFile(skinFx, n);
    if (f || !String(bundle).startsWith('skin/')) return f;
    const b = anyBundle(n);
    return b ? [b, n] : null;
  }
  /** Whether the prefab `def` was loaded from the skin folder (its names of other prefabs are the skin's). */
  /** @param {FxDef | null | undefined} def */
  const skinDef = (def) => String(def?.bundle || '').startsWith('skin/');
  /**
   * Whether the prefab `n` that `def` (asked of folder `bundle`) names — its random pick, face copy, back or right copy — is
   * extracted: in the default bundle, or in the skin folder when `def` is a skin's.
   * @param {FxDef | null | undefined} def @param {string} bundle @param {string} n
   */
  const hasOther = (def, bundle, n) => !!index?.bundles?.[bundle]?.includes(n) || (skinDef(def) && !!skinFile(skinFx, n));
  /**
   * Whether folder `bundle` has prefab `n` — a skin folder (a skin prefab's `bundle`) through skinAt.
   * @param {string} bundle
   * @param {string} n
   */
  const fxIn = (bundle, n) => !!index?.bundles?.[bundle]?.includes(n) || (String(bundle).startsWith('skin/') && !!skinAt(bundle, n));
  // 2026-10-10: an enemy's points are its enemy-modes.json entry's (enemy_bindings.py, the Graphic animator's
  // _muzzleTransform / _hitTransform / _headTransform / _specialPointN of its battle prefab)
  // 2026-11-17 (docs/rules/render.md 「스킨 모델 소재」): a unit drawn in an operator skin (units.js skinKey) has that skin model's
  // points (skin-points.json, char_points.py) — 274 of the 312 skins move or rename them; until the table is loaded, the default's
  /** @param {View | null | undefined} v */
  const ptsOf = (v) => (!v?.info ? null : efoe(v) ? ebindOf(v)?.points || null
    : (skinPts && skinOf(v) && skinPts[/** @type {string} */ (skinOf(v))]) || (points && points[v.info.spine || v.info.defId]) || null);
  loadPoints().then((/** @type {Record<string, PtsTable | undefined> | null} */ p) => { points = p; });
  /**
   * 2026-11-18: the side unit `v`'s model is drawn on, < 0 mirrored — the sign of its display scale (render/units.js
   * `modelSX`: the facing, an enemy model's `mirrorX` and the turn's width), else its facing. An effect that copies a
   * flipping point's rotation (fxpoints.js pointFlips) is mirrored by it, as the client's skeleton Transform turned y 180°.
   * @param {View | null | undefined} v
   */
  const drawnSide = (v) => (Number.isFinite(v?.modelSX) && /** @type {View} */ (v).modelSX !== 0 ? Math.sign(/** @type {number} */ (/** @type {View} */ (v).modelSX)) : (v?.visFacing ?? v?.facing ?? 1) < 0 ? -1 : 1);
  const boneAt = { x: 0, y: 0 };
  const SP_P = { x: 0, y: 0, s: 0, depth: 0 };
  const statusAt = { x: 0, y: 0, z: 0 };   // a status effect's lifted point (bodyPoint), read at once
  /**
   * The column a unit's model stands on: its x + its view's `modelDX` (render/units.js MODEL_SHIFT — 2026-10-10, [ASSUMED]:
   * 假想敌：管's hidden-core copy is drawn one column right of its tile). Effects placed on a model, shots from / to it and
   * line ends use it; a model point (specialPoint) already follows the drawn body.
   * @param {View} v
   */
  const mx = (v) => Number(v.x) + (Number(v.modelDX) || 0);
  /**
   * The world point of a unit's model point `key` (muzzle, sp0…; the skeleton's drawn now: front, back or down), or null.
   * @param {View} v
   * @param {{ x: number, y: number, z: number }} out
   */
  function specialPoint(v, out, key = 'sp0') {
    const entry = ptsOf(v)?.[key] || null;
    const sp = entry && v.actor?.spine, sk = sp?.skeleton;
    if (!sk || !v.screen?.s || !camRef || !sp.scale) return null;
    const bone = pointOn(entry, sk, drawnFace(v), boneAt);
    if (!bone) return null;
    // the bone in the skeleton's own frame times the model's display scale, from the unit's root + body (not through the
    // display tree: an impostor-drawn model renders its skeleton elsewhere, units.js _updateImpostor). The scale is the
    // view's own (units.js `modelSX` / `modelSY`, facing mirror included): an impostor's skeleton is scaled for its atlas
    // slot without the mirror, or not at all (render/impostor.js draw)
    const kx = Number.isFinite(v.modelSX) ? /** @type {number} */ (v.modelSX) : sp.scale.x, ky = Number.isFinite(v.modelSY) ? /** @type {number} */ (v.modelSY) : sp.scale.y;
    const ox = (v.root?.x ?? v.screen.x) + (v.body?.x || 0), oy = (v.root?.y ?? v.screen.y) + (v.body?.y || 0);
    const g = { x: ox + bone.x * kx, y: oy + bone.y * ky };
    // the world point under it on the model's plane (fxpoints.js planePoint: the official mount point's 3D place — 2026-10-31,
    // it was lifted at the unit's row, about four times as high: the shots' ends first, then the effects at the points)
    return planePoint(camRef, v.x, v.y, (v.z || 0) + (v.hover || 0), v.screen.y, g.x, g.y, out, SP_P);
  }
  /**
   * Where a unit's entity stands (maintainer report 2026-10-12: 予愿安洁莉娜 S2's buff_01 on the ground went along with her
   * gliding model): its model's column (mx), but its tile while the model glides away from it (render/units.js glide —
   * the client carries only the model, on projectile_chr_aglna2_s2_fly; the entity stays). An effect created on the unit
   * without a FollowMountPoint stays with the entity [추정: the client's Effect is held at the entity, not the model]; a
   * mounted one follows its point on the model (specialPoint).
   */
  /**
   * 2026-10-22 (docs/rules/fx.md 「캐릭터 그림의 기울기」): FxInstance `tilt` for prefab `def` created on `on` — its model's
   * `Graphic` rotation when `on` is a unit and the prefab's `_spawnLocation` takes it (fxpoints.js takesGraphicTurn); a
   * board point gets none.
   */
  /** @param {View | Anchor | null | undefined} on @param {FxDef} def */
  const tiltOn = (on, def) => (on && on.info && takesGraphicTurn(def) ? GRAPHIC_TILT : null);
  /** @param {View} v */
  const ex = (v) => (v.glideS ? Number(v.glideS.lx) + (Number(v.modelDX) || 0) : mx(v));
  /** @param {View} v */
  const ey = (v) => (v.glideS ? Number(v.glideS.ly) : v.y);
  // local patch (maintainer report): a prefab with a FollowMountPoint (fx_extract.py `mount`) is placed
  // at and follows its mount point instead of its _spawnLocation; with `pauseWhenInvalid` it is paused (stepMount) while the
  // unit's current skeleton has none of the point's bones.
  // 2026-10-22 (official client; docs/rules/fx.md 「붙는 자리」): any other effect on a unit is put once where its
  // `_spawnLocation` is (`Effect._InitLocationFromEntity`: every location ends at the same tail) and then moves
  // with the unit only when held — `_holdByOwner` (face `hold`: `Entity.HoldEffect`), or `buff`: a buff's effect
  // (`Entity.AddBuffEffect` holds every one it creates, the same parenting inlined); a cast or a hit without
  // `_holdByOwner` stays where it was made (held)
  // 2026-10-25 (official client): FollowOwner (fx_extract.py `followOwner`) puts the effect at its point every frame, held
  // or not; FollowOwnerRootTileHeight (`rootTile`) keeps it at the height its owner stands on (onRootTile)
  /**
   * @overload
   * @param {View | Anchor} v @param {FxDef | null | undefined} def @param {boolean} [buff]
   * @returns {Anchor}
   */
  /**
   * @overload
   * @param {View | Anchor | null | undefined} v @param {FxDef | null | undefined} def @param {boolean} [buff]
   * @returns {Anchor | null | undefined}
   */
  /** @param {View | Anchor | null | undefined} v @param {FxDef | null | undefined} def */
  function lifted(v, def, buff = false) {
    const at = followed(/** @type {View | null | undefined} */ (v), def, buff);   // (a point has no `info`: followed keeps it)
    const r = !v || !v.info || !at || at.placed || def?.mount || buff || def?.face?.hold || def?.followOwner ? at : placedOnce(v, at);
    return def?.rootTile && v && r ? onRootTile(v, r) : r;
  }
  /**
   * `at` at the height unit `v` stands on (its tile's top: the client's map-position height), however it is raised.
   * @param {View | Anchor} v
   * @param {Anchor} at
   */
  function onRootTile(v, at) {
    return {
      get x() { return at.x; }, get y() { return at.y; }, get z() { return v.z || 0; }, get rot() { return at.rot; }, get flip() { return at.flip; },
      get invalid() { return at.invalid; }, get scale() { return at.scale; }, get alive() { return v.alive; }, get remove() { return v.remove; },
      id: v.id, info: v.info, placed: at.placed,
    };
  }
  /**
   * `f` read once, on the first access (its creation), for unit `v` — what a placed, unheld effect keeps.
   * @param {View | Anchor} v
   * @param {Anchor} f
   */
  function placedOnce(v, f) {
    /** @type {{ x: number, y: number, z: number, hover?: number }} */
    let p0 = /** @type {never} */ (null);   // (set on the first access)
    const first = () => { p0 ||= { x: f.x, y: f.y, z: f.z || 0, hover: f.hover }; };
    return {
      get x() { first(); return p0.x; }, get y() { first(); return p0.y; }, get z() { first(); return p0.z; },
      get hover() { first(); return p0.hover; },
      get alive() { return v.alive; }, get remove() { return v.remove; }, id: v.id, info: v.info,
    };
  }
  /** @param {View | null | undefined} v @param {FxDef | null | undefined} def @param {boolean} buff @returns {Anchor | null | undefined} */
  function followed(v, def, buff) {
    const spawn = mountSpawn(def?.mount) ?? def?.spawn;
    const key = pointKey(spawn);
    if (key && v && ptsOf(v)?.[key]) {
      const p = { x: 0, y: 0, z: 0 };
      const at = () => specialPoint(v, p, key) || (camRef ? onModel(v, bodyPoint(camRef, v, 0.5, mx(v))) : v);
      // local patch (maintainer report — 아르케토 S3's cast fan stood upright; maintainer's decision 2026-10-08 「전체 적용」): a
      // FollowMountPoint with `_keepOriginRotation` 0 gives the effect its point's turn too (fxpoints.js pointTurn) — the frame
      // loop turns the prefab root about the Unity frame's z (the board's normal: +x = column, +y = row, as aimMover) by it,
      // inside the mirror its point's flip gives facing left (`flip`: fxpoints.js pointFlips, 2026-11-18): 아르케토's fan (authored pointing +y up the board, its ring round its axis) lies along
      // her shot, opening behind her with its spike toward the enemy (the maintainer's account of the client, 2026-10-08). Every
      // frame (2026-10-10, official client, maintainer decision (2026-10-10)): the client's `FollowMountPoint._FollowMountPoint`
      // (each LateUpdate) takes the point's rotation every frame when `_keepOriginRotation` is 0. From 2026-10-08
      // it was taken once, at the start: 니어 더 래디언트 나이트 S3's light lance (nearl2_skill_03_start `qiang`, on F_Weapon)
      // thrusts forward at 0° while her lance swings back to ~160° in the next 0.5 s, and following it turned the thrust
      // backward (maintainer 2026-10-08 「빛으로 된 창으로 찌르는 이펙트가 허전해」) — the cause is then in that point's angle here
      // (sign / axis of the turn: the client turns the effect in the skeleton's tilted plane, here about the board's normal
      // [추정]), to be checked on screen
      const turns = def?.mount && def.mount.keepOriginRotation === 0;
      if (!def?.mount) return placedAt(v, def, key, spawn, at, buff);
      // 2026-10-27 (official client): `invalid` — none of the point's bones on the current skeleton (`MountPoint.isValid`
      // false) — is what the mount's pause reads (stepMount); `scale` its point's scale for `_followScale` (pointScale)
      const grows = !!def.mount.followScale;
      return {
        get x() { return at().x; }, get y() { return at().y; }, get z() { return at().z; },
        get alive() { return v.alive; }, get remove() { return v.remove; },
        get invalid() { return boneMissing(ptsOf(v)?.[key], v.actor?.spine?.skeleton); },
        get rot() { return turns ? pointTurn(ptsOf(v)?.[key], v.actor?.spine?.skeleton, drawnFace(v)) : null; },
        // 2026-11-18 (official client, maintainer report): the point's y-180° flip facing left mirrors the effect every frame
        get flip() { return turns && pointFlips(ptsOf(v)?.[key], v.actor?.spine?.skeleton, drawnFace(v)) ? drawnSide(v) : null; },
        get scale() { return grows ? pointScale(ptsOf(v)?.[key], v.actor?.spine?.skeleton, drawnFace(v)) : null; },
        id: v.id, info: v.info,
      };
    }
    const frac = SPAWN_FRAC[/** @type {number} */ (spawn)];
    if (!frac || !v || !(v.info || v.screen)) {
      // 2026-10-23 (official client; docs/rules/render.md 「모델 위치값·그림자」): 1 FOOT_POINT is the unit's foot mount
      // point, its animator's `footTransform` — the active face's skeleton node (CharacterAnimator, MultiSpineAnimator;
      // SingleSpineAnimator's skeleton, EmptyAnimator's own node) — so a foot effect stands with the model its prefab
      // places off the unit's point (render/units.js faceDX / modelDY / modelDZ): 余 S3's buff hung 0.16 tile above her
      // feet (maintainer report 2026-10-23, official recording). 0 NONE and the ground centres stay on the point
      const foot = spawn === 1 && v && (v.faceDX || v.modelDY || v.modelDZ) ? v : null;
      const fdx = () => (foot ? Number(foot.faceDX) || 0 : 0), fdy = () => (foot ? Number(foot.modelDY) || 0 : 0);
      const fdz = () => (foot ? Number(foot.modelDZ) || 0 : 0);
      // 2026-10-11: an airborne (起飞) operator's feet are at the flyers' height (render/units.js `liftoff`; the client's
      // _spawnLocation FOOT / NONE is the entity's place, its fly height included) — 予愿安洁莉娜 S3's range ring is authored to
      // come down from there onto her tile (docs/rules/render.md 「이륙 높이」). (2026-10-21) A flying enemy's too (render/units.js
      // `flying`: UnitInfo motion FLY or the snapshot's UF.FLYING, drawn `hover` up): its feet effects stayed on the road under it.
      // (2026-12-15) Any body drawn off the ground (`hover`: an enemy's prefab height — 吉祥物 −0.3 — or a levitation's rise)
      // (2026-12-27) but the ground under it for 5 GROUND_CENTER (the tile's height, official client)
      if (v && spawn !== 5 && (v.liftoff || v.flying || v.hover)) {
        return {
          get x() { return ex(v) + fdx(); }, get y() { return ey(v) + fdy(); }, get z() { return (v.z || 0) + (v.hover || 0) + fdz(); },
          get alive() { return v.alive; }, get remove() { return v.remove; }, id: v.id, info: v.info,
        };
      }
      if (!v || !(v.modelDX || 'glideS' in v || foot)) return v;
      return {   // its feet under the drawn model (MODEL_SHIFT), on its tile while the model glides
        get x() { return ex(v) + fdx(); }, get y() { return ey(v) + fdy(); }, get z() { return foot ? (v.z || 0) + fdz() : v.z; },
        get hover() { return v.hover; },
        get alive() { return v.alive; }, get remove() { return v.remove; }, id: v.id, info: v.info,
      };
    }
    // 2026-10-25: drawn straight above its column on screen (fx/camera.js liftX) — the column kept in world drifted off the
    // model toward the board's edges, as 望's stone balls had (maintainer report 2026-10-16); 2026-10-31 on the model's plane
    // (onModel), as the points of a unit with a points table
    const z = () => (camRef ? bodyZ(camRef, v, frac) : (v.z || 0) + (v.hover || 0) + (v._headTiles || 1.2) * frac);
    const bp = { x: 0, y: 0, z: 0 };
    const at = () => {
      bp.x = liftX(camRef, ex(v), ey(v), (v.z || 0) + (v.hover || 0), z()); bp.y = ey(v); bp.z = z();
      return onModel(v, bp, ey(v));
    };
    return {
      get x() { return at().x; }, get y() { return at().y; },
      get z() { return at().z; },
      get alive() { return v.alive; }, get remove() { return v.remove; },
      id: v.id, info: v.info,
    };
  }
  /**
   * (2026-10-22, official client; docs/rules/fx.md 「이펙트 붙는 자리」) An effect created at a model point without a
   * FollowMountPoint: the client's `Effect._InitLocationFromEntity` puts it once at the point
   * (`at`, read on the first access — its creation), with the point Transform's rotation for 3 MUZZLE_POINT (the muzzle's
   * BoneFollower turns with its bone: fxpoints.js pointTurn; facing left the client turns the skeleton's Transform y 180°, so
   * the effect is mirrored with that turn inside — fxpoints.js pointFlips, 2026-11-18; it had π − θ unmirrored); then `Entity.HoldEffect` for
   * `_holdByOwner` (face `hold`) parents it to the unit's `Effects` Transform, a child of its root — it moves with the unit
   * from where it was made, not with the bone —, and without it the effect stays there. It used to follow the point every
   * frame (2026-10-08) and took no turn: 엑시아's muzzle flash (spawn 3, `_rotateType` 0) kept its authored rightward
   * direction, over her gun when she faced left.
   * @param {View} v
   * @param {FxDef | null | undefined} def
   * @param {string} key
   * @param {number | null | undefined} spawn
   * @param {() => Pt} at
   */
  function placedAt(v, def, key, spawn, at, buff = false) {
    const hold = !!def?.face?.hold || buff;   // 2026-10-22: a buff's effect is always held (lifted)
    const follow = !!def?.followOwner;   // 2026-10-25: FollowOwner — its point (and a muzzle's turn) again every frame
    let p0 = /** @type {Pt | null} */ (null), b0 = /** @type {Pt | null} */ (null), r0 = /** @type {number | null} */ (null), f0 = /** @type {number | null} */ (null), off = /** @type {{ du: number, dv: number } | null} */ (null);
    const h = { x: 0, y: 0, z: 0 };
    const first = () => {
      if (p0 && !follow) return;
      const p = at();
      p0 = { x: p.x, y: p.y, z: p.z || 0 };
      b0 = { x: ex(v), y: ey(v), z: (v.z || 0) + (v.hover || 0) };
      // 2026-10-25: held, it keeps its screen offset from the unit (fxpoints.js heldAt), not its world offset
      off = hold && !follow && camRef ? screenOffset(camRef, b0, p0) : null;
      if (spawn === 3) {
        r0 = pointTurn(ptsOf(v)?.[key], v.actor?.spine?.skeleton, drawnFace(v));
        f0 = r0 != null && pointFlips(ptsOf(v)?.[key], v.actor?.spine?.skeleton, drawnFace(v)) ? drawnSide(v) : null;
      }
    };
    const held = () => heldAt(/** @type {Camera} */ (camRef), { x: ex(v), y: ey(v), z: (v.z || 0) + (v.hover || 0) }, /** @type {{ du: number, dv: number }} */ (off), h);
    return {
      get x() { first(); return off ? held().x : hold ? ex(v) + /** @type {Pt} */ (p0).x - /** @type {Pt} */ (b0).x : /** @type {Pt} */ (p0).x; },
      get y() { first(); return off ? held().y : hold ? ey(v) + /** @type {Pt} */ (p0).y - /** @type {Pt} */ (b0).y : /** @type {Pt} */ (p0).y; },
      get z() { first(); return off ? held().z : hold ? (v.z || 0) + (v.hover || 0) + /** @type {Pt} */ (p0).z - /** @type {Pt} */ (b0).z : /** @type {Pt} */ (p0).z; },
      get rot() { first(); return r0; },
      get flip() { first(); return f0; },
      get alive() { return v.alive; }, get remove() { return v.remove; },
      id: v.id, info: v.info, placed: true,
    };
  }
  /** @param {View | Anchor} v */
  const ownerOf = (v) => v.id ?? v.info?.id;
  /**
   * (2026-10-10, official client — `Effect._InitLocationFromEntity`: with `_overwriteHeight` the effect's
   * height is set to the entity's height + `_heightOffset`; fx_extract.py `height`, only 쏜즈 더 로드스타 S1
   * thorn2_skill_01_range in the pool, offset 0, after its _spawnLocation 7 put it at height 0): `at` at the ground height of
   * its unit / of the tile under it plus `off` [추정: the entity — her S1 projectile where it landed — stands on that tile].
   */
  /** The height of the drawn tile under board point (x, y) (its device included), 0 off the board. @param {number} x @param {number} y */
  function tileTop(x, y) {
    let g = null;
    try { g = grid(); } catch { /* none */ }
    const t = Array.isArray(g) ? g[Math.round(y)]?.[Math.round(x)] : null;
    return t && t.drawn ? (t.h || 0) + (t.devH || 0) : 0;
  }
  /** @param {Anchor} at @param {number} off */
  function overHeight(at, off) {
    const unit = /** @type {View | null} */ (at && at.info ? at : null);   // (a point has no `info`)
    return {
      get x() { return at.x; }, get y() { return at.y; },
      get z() { return (unit ? (unit.z || 0) + (unit.hover || 0) : tileTop(at.x, at.y)) + off; },
      get alive() { return at.alive; }, get remove() { return at.remove; }, id: at.id, info: at.info,
    };
  }
  // what did not load, `${bundle}/${name}` of a status prefab (its units keep the icon: statusReady false) or the bundle of a
  // note trail (notesOn): `noPrefab` a file that is not there, `noPrefabNow` a request that failed — asked again in the next
  // battle or prep, as a layer that failed is (prewarm)
  const noPrefab = perLibrary(new Set()), noPrefabNow = perBattle(new Set());
  /** @param {string} key */
  const cannotPlay = (key) => noPrefab.has(key) || noPrefabNow.has(key);
  /** The load of `bundle`/`name` came back empty: `key` cannot play. @param {string} key @param {string} bundle @param {string} name */
  function loadFailed(key, bundle, name) {
    const [b, n] = skinAt(bundle, name) || [bundle, name];
    (lib.lost(b, n) ? noPrefabNow : noPrefab).add(key);
  }
  /**
   * @param {View} view @param {string} bundle @param {string} name @param {string} key @param {number | 'own'} frac
   * @param {number | null} [hold] @param {boolean} [under] @param {boolean} [once] @param {boolean} [kept] @param {View} [src]
   * @param {BbSwitch | null} [bb]
   */
  async function playStatus(view, bundle, name, key, frac, hold = null, under = false, once = false, kept = false, src = view, bb = null) {
    if (!(await ensure())) return;
    const file = skinOf(src) ? await skinNameNow(src, name) : name;   // 2026-11-17: its source drawn in a skin, the skin's
    const def = /** @type {FxDef} */ (await lib.load(bundle, file));   // (none: the next two lines return)
    if (mod && !def) { loadFailed(`${bundle}/${name}`, bundle, file); view._fxStatusOn?.delete(key); return; }
    if (!mod || !view._fxStatusOn?.has(key)) return;   // destroyed, or turned off while it loaded
    // 2026-11-20: a blackboard switch (fx_extract.py `swBB`) draws nothing itself — its effect for the value plays (stepSwitchBB)
    if (def.swBB && !bb) { if (!bbSwitches.some((x) => x.view === view && x.key === key)) bbSwitches.push({ view, bundle, key, frac, sw: def.swBB, cur: null, next: 0 }); return; }
    if (bb && bb.sw.fx[/** @type {number} */ (bb.cur) - 1] !== name) return;   // the value moved on while its file loaded
    // local patch (maintainer report 2026-10-08: the stun marks stacked over a re-stunned enemy): one effect per unit and
    // status — a status turned off and on again while its file loaded started a second load; the first one lands here too
    if (live.some((l) => l.status === key && l.unit === view && !l.inst.stopping && !ended(l))) return;
    // 2026-10-16: `frac` 'own' (fxstatus.js OWN) — at the prefab's own `_spawnLocation`, special points included, as a kit's play.
    // 2026-10-24: a feet spec (0) of a FOOT prefab (_spawnLocation 1) too — the client's footTransform, the model its prefab
    // lowers (followed): 泥岩's T1 layers, mudrok_buff_0N_start, hung above her feet as 余 S3's buff had (maintainer report)
    const anchor = frac === 'own' || (frac === 0 && def.spawn === 1) ? lifted(view, def, true) : {
      get x() { return frac > 0 && camRef ? bodyPoint(camRef, view, frac, view.x, statusAt).x : view.x; }, get y() { return view.y; },
      // (2026-10-25) FollowOwnerRootTileHeight (`rootTile`: 浮空's common_levitate_01) — at the height it stands on
      get z() { return frac > 0 && camRef ? bodyZ(camRef, view, frac) : (view.z || 0) + (def.rootTile ? 0 : view.hover || 0); },
      get alive() { return view.alive; }, get remove() { return view.remove; },
    };
    // local patch: status prefabs are not split like a caster's effect — their renderers are sortingOrder 0 / fudge 0
    // (the buff_frozen* blocks too), which that split puts behind the unit, while the client sorts them by depth and
    // the 冻结 block covers the model (maintainer capture 9); drawn over the units (the snowflake / fist over heads, capture 10).
    // 2026-10-14 (maintainer report: 伊内丝's / 卡涅利安's bind tinted the whole enemy, YouTube captures: thin red lines / gold
    // sand strands, the glow only around the silhouette): a renderer with sortingOrder < 0 is behind the model (伊内丝 glow -1,
    // 卡涅利安 sand planes -2 / -3) — at 'high' a prefab that has one splits 'backOnly', everything else stays in front.
    // local patch (maintainer request 2026-10-08): `under` (the prep elite glow, fxgolden.js — its glow / sparks are sortingOrder -1,
    // behind the model) splits by sorting at 'high' like a caster's effect, else draws under the units
    const split = !splitOn() ? false : under ? true : mod.fxp.hasBackOrder(def) ? 'backOnly' : false;
    const pinned = RELIC_BUNDLES.has(bundle);
    const inst = new mod.fxp.FxInstance(def, { quality: q(), facing: (view.visFacing ?? view.facing ?? 1) < 0 ? -1 : 1, split, floor: view.z || 0, hold, tilt: tiltOn(view, def), pinned });
    inst.object.position.set(anchor.x, anchor.y, anchor.z);
    // (`once`: finished the frame it lands — FxInstance.finish, then gone def.finish s later — and never started again)
    const fin = once ? Math.max(0, Number(def.finish) || 0) : 0;
    addLive(inst, { view: anchor, owner: ownerOf(view), buff: true, status: key, again: once || kept ? null : () => playStatus(view, bundle, name, key, frac, hold, under, false, false, src), unit: view, held: emitsOnly(inst), ...(pinned ? { pinned } : null),
      ...(once ? { until: clockS, finishAt: clockS + fin } : null), ...(bb ? { bbSw: bb } : null) }, split ? layers.split : under ? layers.under : layers.over);
    trimLive();
  }

  // ---- SwitchableEffectByBlackboardValue (2026-11-20, official client; docs/rules/fx.md 「블랙보드 값으로 고르는 이펙트」) ----
  // A status prefab whose root is the client's SwitchableEffectByBlackboardValue (fx_extract.py `swBB`: 灼藤's enemy_ftsjc_buff,
  // the effect of its ramp buff enemy_ftsjc[first_attack]) draws nothing itself: every `_updateInterval` s (`iv`) its
  // `_UpdateEffect` reads the int `_blackboardKey` of its owner's buff `_buffKey` and, when that changed, creates
  // `_effects[v − 1]` on the owner (none outside 1…count) and finishes the others (Effect.FinishMe). The value here is the
  // sim's count of the status standing for that buff (its `fx` hint 'buff:<key>', the count of a kit's fx 'stacks' —
  // UnitView.onStatusCount; server/sim/content/enemies/element.js kitFlameVine: its effect_level).
  /** @type {BbSwitch[]} */
  const bbSwitches = perBattle([]);   // { view, bundle, key, frac, sw: the `swBB` record, cur: the value shown, next: clockS of the next look }
  /**
   * 2026-12-09: `bundle/prefab` of each effect enemy `v`'s statuses hold now by the client buffs their `fxTag` names
   * ('buff:<keys>' — render/fxstatus.js draws them through api.enemyBuffFx 'key'); empty without one.
   * @param {View} v
   * @returns {Set<string>}
   */
  function statusHeldFx(v) {
    /** @type {Set<string>} */
    const out = new Set();
    if (!v?.statusFrom) return out;
    for (const [k, first] of v.statusFrom) {
      if (!v.statuses?.has(k)) continue;
      for (let from = first; from; from = /** @type {typeof first} */ (from.next)) {
        if (typeof from.fx !== 'string' || !from.fx.startsWith('buff:')) continue;
        for (const s of api.enemyBuffFx(v, 'key', from.fx.slice(5))?.on || []) out.add(`${s[0]}/${s[1]}`);
      }
    }
    return out;
  }
  /**
   * The count of `v`'s status whose `fx` hint names client buff `buff` (0 without one).
   * @param {View | null | undefined} v
   * @param {string} buff
   */
  function bbValue(v, buff) {
    if (!v?.statusFrom) return 0;
    for (const [k, from] of v.statusFrom) {
      if (v.statuses?.has(k) && typeof from?.fx === 'string' && from.fx.startsWith('buff:') && from.fx.slice(5).split(',').includes(buff)) return Number(from.n) || 0;
    }
    return 0;
  }
  function stepSwitchBB() {
    for (let i = bbSwitches.length - 1; i >= 0; i--) {
      const x = bbSwitches[i];
      if (!x.view._fxStatusOn?.has(x.key) || x.view.remove) { bbSwitches.splice(i, 1); continue; }   // (statusOff ended its effect)
      if (clockS < x.next) continue;
      x.next = clockS + (Number(x.sw.iv) > 0 ? Number(x.sw.iv) : 0);
      const v = bbValue(x.view, x.sw.buff);
      if (v === x.cur) continue;
      x.cur = v;
      for (const l of live) {
        if (l.bbSw !== x || l.inst.stopping) continue;
        finishMe(l);
      }
      const n = v >= 1 && v <= x.sw.fx.length ? x.sw.fx[v - 1] : null;
      if (n && fxIn(x.bundle, n)) playStatus(x.view, x.bundle, n, x.key, x.frac, null, false, false, true, x.view, x);
    }
  }

  /**
   * 2026-10-21: a one-shot status prefab on `view` at its own `_spawnLocation` (a buff's end effect: api.statusOnce).
   * @param {View} view
   * @param {string} bundle
   * @param {string} name
   */
  async function playOnce(view, bundle, name, src = view) {
    if (!(await ensure())) return;
    const def = await lib.load(bundle, skinOf(src) ? await skinNameNow(src, name) : name);
    if (!mod || !def || view.remove) return;
    const inst = new mod.fxp.FxInstance(def, { quality: q(), facing: (view.visFacing ?? view.facing ?? 1) < 0 ? -1 : 1, floor: view.z || 0, tilt: tiltOn(view, def) });
    const anchor = lifted(view, def);
    inst.object.position.set(anchor.x, anchor.y, anchor.z);
    const l = addLive(inst, { view: anchor, owner: ownerOf(view), unit: view }, layers.over);
    if (l && def.fly) startFly(l);
    trimLive();
  }

  // (2026-10-22) The link line, token_wang_passive_01_line (three world-space LineRenderers, one 1 s clip): the client's
  // WangStoneTriggerManager._TryTriggerStones runs on a stone's birth — _CollectTmpTiles sorts the stones
  // of its row and of its column and keeps the unbroken run through it (_FilterContinuousCharacters) — and
  // _PlayTriggeredLineEffect makes the line once per run of two or more, on the born stone, with every
  // LineRenderer's point 0 / 1 = the run's first / last stone's `worldPosition` (set once). The sim says 'wangLink' for
  // each stone that gains a link direction, the born one and its neighbours alike: a line per direction new to that
  // stone, the same run drawn once in a moment. The ends: every stone's ground point — `worldPosition` is the unit's
  // `transform.position`, its feet (maintainer decision 2026-10-26 「공식처럼」; a placed 棋子's end sat on its ball before).
  const LINK_LINE = 'token_wang_passive_01_line';
  const linkAxes = perBattle(new Map());   // stone id → the link directions drawn for it
  const linkRuns = perBattle(new Map());   // run key → clockS it was drawn
  /** @param {View} v */
  function linkEnd(v) {
    return { x: Number(v.x), y: Number(v.y), z: (Number(v.z) || 0) + (Number(v.hover) || 0) };
  }
  /** @param {FxRec} o @param {Views} views */
  function linkLines(o, views) {
    const sv = /** @type {View} */ (views.get(o.id));   // (a stone: isStone)
    if (!isStone(sv)) return;
    const seen = linkAxes.get(o.id) || new Set();
    linkAxes.set(o.id, seen);
    const own = sv.info?.ownerUid;
    const at = new Map();
    for (const v of views.values()) {
      if (!isStone(v) || v.alive === false || v.remove) continue;
      if (own != null && v.info?.ownerUid != null && v.info.ownerUid !== own) continue;
      at.set(`${Math.round(v.x)},${Math.round(v.y)}`, v);
    }
    for (const a of Array.isArray(o.axes) ? o.axes : []) {
      if (seen.has(a)) continue;
      seen.add(a);
      const run = linkRun(at, Math.round(sv.x), Math.round(sv.y), a);
      if (!run) continue;
      const key = `${a}:${run[0]}:${run[1]}`;
      if (linkRuns.get(key) === clockS) continue;
      if (linkRuns.size > 64) for (const [k, t] of linkRuns) if (t !== clockS) linkRuns.delete(k);
      linkRuns.set(key, clockS);
      // (a 跟子 is linked as it lands — its 'summon', the client's birth — so no end is still in its throw; 2026-10-31)
      playLine(linkEnd(at.get(run[0])), linkEnd(at.get(run[1])));
    }
  }
  /** @param {Pt} a @param {Pt} b */
  async function playLine(a, b) {
    if (!index?.bundles?.[STONE_FX]?.includes(LINK_LINE) || !(await ensure())) return;
    const def = await lib.load(STONE_FX, LINK_LINE);
    if (!mod || !def) return;
    const inst = new mod.fxp.FxInstance(def, { quality: q() });
    inst.object.position.set(a.x, a.y, a.z || 0);
    inst.setLine(a, b);
    addLive(inst, { view: null, owner: null, buff: false, until: clockS + (def.duration || 1) + 0.5, keep: false }, layers.under);
    trimLive();
  }
  /** @param {Ev} e @param {Views} views */
  function stoneFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]);
    if (!o || typeof o !== 'object') return false;
    const at = { x: Number(e[2]), y: Number(e[3]), z: 0 };
    // local patch (maintainer 2026-10-08): the activation flash on the stones' balls (STONE_BALL); the link line's ends: linkEnd
    const onBall = ballAt(at.x, at.y, 0);
    // local patch (maintainer report 2026-10-07: the old yellow circle / mint hex + pillar under the stones' official effects):
    // render/fx.js draws nothing for a stone event handled here
    const mine = (e[1] === 'zone' && o.token === STONE) || e[1] === 'wangLink' || e[1] === 'wangThrow' || (e[1] === 'summon' && isStone(views.get(o.id)));
    if (mine && stonesOn()) ownFx.add(e);
    if (e[1] === 'wangThrow') { // on the cast tile, at its top (as the landed 跟子's view stands)
      const x = Number(o.c ?? e[2]), y = Number(o.r ?? e[3]);
      throwStart({ x, y, z: tileTop(x, y) }, views.get(o.id));
      if (o.anim) wangSpawnAnim(views.get(o.id));
      return true;
    }
    if (e[1] === 'zone' && o.token === STONE) {
      const fx = stoneBlastFx(o.skill, !!o.follower);
      const axes = Array.isArray(o.axes) && o.axes.length ? o.axes : ['h'];
      if (o.skill === 2) for (const a of axes) playAt(fx.at, at, { deg: a === 'v' ? 90 : 0 });
      else playAt(fx.at, at);
      if (fx.target) stoneHits.push({ t: clockS, x: at.x, y: at.y, skill: o.skill, axes, by: o.target, name: fx.target, done: new Set(), hook: views.get(o.id) ?? null });
      return true;
    }
    if (e[1] === 'wangLink') {
      linkLines(o, views);
      if (o.first) {
        // (2026-10-17) a 跟子 is its effects' stone (units.js drawnByFx): its ball, `qizi (1)`, is on the tile point and the
        // client makes its activation on the projectile there (WangStoneHitBehaviour.PlayStoneTriggeredEffect)
        // — the prefabs' own heights (wisps `line` 0.13–0.2) wrap it; STONE_BALL lifts only to a placed 棋子's model ball
        const flat = !!o.follower && stonesOn();
        // local patch: the activation effect of its own kind (STONE_ON), on the ball, kept while the stone stands
        const sv = /** @type {View} */ (views.get(o.id));   // (a stone: isStone)
        const on = isStone(sv) ? { at: flat ? sv : ballOf(sv), owner: o.id, keep: true } : { at: flat ? at : onBall };
        playAt([o.follower ? STONE_ON.follower : STONE_ON.stone], on.at, { owner: on.owner, keep: on.keep, bundle: o.follower ? FOLLOWER_FX : STONE_FX });
      }
      return true;
    }
    if (e[1] === 'summon') {
      const v = /** @type {View} */ (views.get(o.id));   // (a stone: isStone)
      stoneBirth.delete(o.id);
      if (isStone(v)) {
        // local patch: a 跟子's rings (its own birth effect), a placed stone's gold cross — on the ground
        // (maintainer decision 2026-10-17) a 跟子 is its effects' stone, no model (units.js drawnByFx): the throw's falling
        // `qizi` ('wangThrow', THROW_S before) has hidden at 0.2333 s; its 'summon' is the landing — its tile effect, with the resting `qizi (1)`
        if (o.follower) {
          v.drawnByFx?.(stonesOn);
          playAt([STONE_BORN.follower], v, { owner: o.id, under: true, bundle: FOLLOWER_FX });
        } else playAt([STONE_BORN.stone], v, { owner: o.id, under: true });
        return true;
      }
    }
    return false;
  }
  // The throw of a 跟子: charpack SpawnToken/BuildStone and skchr_wang_3 InstantSpawn `_startEffect` wang_passive_01_start —
  // a CastOnTileAbility's, created on each cast TILE, not on her (`CastOnTileAbility.OnCastStart`:
  // CreateEffect(_startEffect, m_castTiles[i], owner); its clip drops the stone from the sky onto that point), and finished
  // as the stone lands there (`_finishStartEffectsOnCastOnTile`: after the 0.25 s `_preDelay`) — emission stops, the effect
  // goes its `finish` later (Effect.FinishMe, statusOff). The sim's kit fx 'wangThrow' { r, c } is that cast start, its 'summon'
  // of the 跟子 THROW_S later the landing (2026-10-31; before, the throw started at the 'summon' and landed 0.25 s after it)
  // (2026-10-16 maintainer report: it was played on her)
  const THROW_S = 0.25;
  /** @param {Pt} at @param {View | undefined} by */
  function throwStart(at, by) {
    const t0 = clockS;
    spawn(FOLLOWER_FX, 'wang_passive_01_start', at, { owner: null, buff: false }, { over: false, hook: by }).then((l) => {
      if (!l) return;
      l.until = Math.max(clockS, t0 + THROW_S);
      const fin = Number(l.inst.def?.finish);
      l.finishAt = l.until + (fin > 0 ? fin : 0);
    });
  }
  // a stone blast's hit effect on each enemy it damages — the 'dmg' of the same moment on its area
  // (S2: its activated link lines, ≤ 3 tiles each way; S3: the x-1 diamond) — and always the enemy that set it off ('zone'
  // `target`), wherever its view is drawn this frame
  /** @type {StoneHit[]} */
  const stoneHits = perBattle([]);
  /** @param {unknown} tid @param {Views} views */
  function stoneHit(tid, views) {
    while (stoneHits.length && clockS - stoneHits[0].t > PENDING_S) stoneHits.shift();
    const tgt = stoneHits.length ? views.get(tid) : null;
    if (!tgt) return false;
    let claimed = false;
    for (const h of stoneHits) {
      if (h.done.has(tid) || (tid !== h.by && !inStoneBlast(h.skill, h.axes, tgt.x - h.x, tgt.y - h.y))) continue;
      h.done.add(tid);
      claimed = true;
      spawn(STONE_FX, h.name, tgt, { owner: null, buff: false }, { hook: h.hook });   // the stone's (the 'zone' `id`)
    }
    return claimed;
  }
  /** @param {View | null | undefined} v */
  const isStone = (v) => !!(v?.info && (v.info.defId === STONE || v.info.spine === STONE));
  // local patch (maintainer report 2026-10-07, capture: the hand-placed stone keeps its gold glow): the prep's stones come in
  // with the battle start ('spawn', no 'summon' fx — kits/diy.js), yet the token's `_startEffect` plays on every birth —
  // a stone spawned without a 'summon' fx in the same batch is a placed one: its token_wang_birth_01_buff (update)
  const stoneBirth = perBattle(new Set());
  /** @param {Views | null} views */
  function flushStoneBirths(views) {
    if (!stoneBirth.size) return;
    for (const id of stoneBirth) {
      const v = /** @type {View} */ (views?.get(id));   // (a stone: isStone)
      if (isStone(v) && v.alive !== false && stonesOn()) playAt([STONE_BORN.stone], v, { owner: id, under: true }); // on the ground
    }
    stoneBirth.clear();
  }

  // local patch (maintainer report 2026-10-07: "전용 이펙트가 추가된 오퍼레이터들의 스킬 효과 등에는 옛날 공용 이펙트 효과(노란 원형)도
  // 제거"): a kit 'fx' event of an operator whose official effects play (its bundle extracted, not 'low') draws none of
  // render/fx.js's procedural skill stand-ins — the orange zone circle, the blast rings, the mint hex + pillar, the buff
  // sparkle, the shield hex, the pulses. What the client draws for that moment is its skill / hit prefabs (played from the
  // 'skill' / 'atk' / 'dmg' events or kitFx); informational marks stay (crit, locks and marks, beams,
  // displacement arrows, heals). The event's operator: `src`, else `by`, else `id` (an ally token / device keeps them).
  const STAND_IN = new Set(['blast', 'zone', 'wall', 'summon', 'buff', 'wave', 'pillar', 'element', 'healAoe', 'shield', 'shatter', 'strike', 'volley']);
  // local patch (maintainer 2026-10-08, report follow-up: 스펙터 디 언체인드's blue effects after the switch to the 替身 never
  // showed): a 傀儡师's 替身 is its charpack mode 'Stand', whose own Talents buffs' effects (modes.json `attach` minus
  // `attachFoe`: ghost2_beidong_buff_01, the 3×3 circle of ghost2_standin[switch]) last while the form does — from sim fx
  // 'substitute' (professions.js installDollkeeper) until 'swap' (back to the 本体) or 'dollEnd' (knocked out as the 替身) —
  // and its appearance (`dollBorn`, [switch2stand]/StandBorn: ghost2_birth_01_start, the blue swirl) plays once. The
  // enemy-targeted buff's effect (beidong_buff_02, on the enemies 拥抱自我 hits) is not on her (maintainer 2026-10-08 with the
  // official video: 「파란 소용돌이가 잠깐 나왔다가 사라지고, 3x3칸짜리 원형 이펙트도 따로 있어」). The switch back ('swap') plays
  // `dollBack` once ([switch2normal]/StandBorn `_castEffects`: the swirl and ghost2_birth_empty_03). StandBorn is the switch's
  // second clip and casts them as it starts (`_startEvent` ON_CAST_START): half of DOLL_SWITCH in; the mode, and its talent's
  // buff with it, comes as the switch ends. The prefabs' own end effects (beidong_buff_01_end) are not played.
  /** @param {Ev} e @param {Views} views */
  function dollFx(e, views) {
    const id = /** @type {FxRec} */ (e[4]).id, v = views.get(id);
    for (const l of live) if (l.tag === 'doll' && l.owner === id) l.inst.stop(e[1] === 'dollEnd');
    if (!v || personaFx(v, e)) return;
    const sw = v._fxDoll = {};   // this switch: what it still waits for goes with the next one, or a knock-out
    if (e[1] === 'dollEnd') return;
    /** @type {(at: number, names: string[], o?: PlayOpts) => void} */
    const later = (at, names, o = {}) => {
      if (names.length) castsDelayed.push({ t: clockS + at, run: () => { if (v._fxDoll === sw && v.alive !== false && !v.remove && q() !== 'low') play(v, o.buff ? 'skillBuff' : 'skillStart', 0, { ...o, names }); } });
    };
    const b = bindOf(v), pre = bundleOf(v)?.prefabs || [];
    later(DOLL_SWITCH / 2, ((e[1] === 'swap' ? b?.dollBack : b?.dollBorn) || []).filter((x) => pre.includes(x)));
    if (e[1] !== 'substitute') return;
    const n = b?.modes?.indexOf('Stand') ?? -1;
    const foe = new Set(n > 0 ? b?.attachFoe?.[n] || [] : []);
    const names = n > 0 ? bound(v, n, 'attach').filter((x) => !foe.has(x)) : [];
    later(DOLL_SWITCH, names, { buff: true, tag: 'doll' });
  }
  /**
   * 2026-11-12 (docs/rules/fx.md 「유키 마코토 페르소나」): a 傀儡师 whose <替身> is a mode its form holds (fxmap.js
   * FORM_HELD_MODES: 结城理's personas) — the mode's own attach effects are drawn as the Default mode's are (defaultModeFx), from
   * the moment the client switches the mode (DOLL_SWITCH_FX `mode` s after the switch fx: makoto_delayed_switchend, 0.99 s into
   * the switch's SwitchEnd), and end as the switch back starts or he is knocked out; the switch's own one-shots
   * (DOLL_SWITCH_FX `fx`) play `at` s after its fx. true = handled (the shared 'Stand' mode reading is not his).
   * @param {View} v
   * @param {Ev} e
   */
  function personaFx(v, e) {
    const id = v.info?.spine || v.info?.defId;
    if (!/** @type {DollFx} */ (DOLL_SWITCH_FX)[/** @type {string} */ (id)] || !heldModes(bindOf(v), id, skillIdx(v)).length) return false;
    const sw = /** @type {DollFx} */ (DOLL_SWITCH_FX)[/** @type {string} */ (id)]?.[/** @type {string} */ (e[1])], b = bundleOf(v);
    if (sw && b && q() !== 'low' && e[1] !== 'dollEnd') {
      for (const p of sw.fx || []) {
        const run = () => { if (v.alive !== false && !v.remove) { const names = extracted(v, [p.n]); if (names.length) play(v, 'skillStart', 0, { names }); } };
        if (p.at > 0) castsDelayed.push({ t: clockS + p.at, run }); else run();
      }
    }
    const form = e[1] === 'swap' || e[1] === 'dollEnd' ? null : /** @type {FxRec} */ (e[4]).form ?? null;
    const wait = Number(sw?.mode) > 0 ? Number(/** @type {NonNullable<typeof sw>} */ (sw).mode) : 0;
    v._fxHeldWait = clockS + wait;
    if (wait > 0) castsDelayed.push({ t: clockS + wait, run: () => { if (v.form === form && v.alive !== false) defaultModeFx(v, false, form); } });
    else defaultModeFx(v, false, form);
    return true;
  }
  /** @param {Ev} e @param {Views} views */
  function standInOff(e, views) {
    const o = /** @type {FxRec} */ (e[4]);
    if (!o || typeof o !== 'object' || !index || failed || q() === 'low') return false;
    const a = fxSpec(e[1], o).a;
    const v = views.get(kitOperator(o, /** @type {string} */ (e[1])));
    if (!STAND_IN.has(a) && !KIT_NO_STAND_IN.has(`${bundleOf(v)?.bundle}|${e[1]}`)) return false;
    const k = v?.info?.kind;
    if (a === 'zone' && v && areaAway(e, v)) return false; // see areaAway
    return !!(isOp(v) && k !== 'token' && k !== 'device' && k !== 'item' && bundleOf(v));
  }

  // ---- official projectile trails (local patch 2026-10-07, see the header) ----
  /** @type {ShotRec[]} */
  const trails = perBattle([], () => { for (const r of trails) if (r.back && !r.lost) boomerangCaught(r.src); });               // { inst, tgt view, x0, y0, tx, ty, k, dur, arc }
  /** @type {FxInstance[]} */
  const heldFlights = [];          // this frame's held trails' effects (FlightBatch), reused
  /** @type {FlightBatch | null} */
  let flightBatch = null;
  /** @type {FxInstance[]} */
  const tileInsts = [];            // 2026-11-12: this frame's effects laid on tiles (`tiled`, TileBatch), reused
  /** @type {TileBatch | null} */
  let tileBatch = null;
  /** MAX_TRAILS in flight: the shot stays procedural (counted for the perf HUD, perfSkips). */
  // (2026-11-04) a shot 逻各斯 S3 holds stays in the air many times longer: those have their own allowance (MAX_SLOWED)
  const trailFull = () => {
    let held = 0;
    for (const r of trails) if (/** @type {number} */ (r.rate) < 1) held++;
    if (trails.length - Math.min(held, MAX_SLOWED) < MAX_TRAILS) return false;
    skips.trail++;
    return true;
  };
  const trailReady = perLibrary(new Set());    // `bundle/prefab` loaded once: its shots draw the official trail from then on
  /**
   * Load the trail prefab `bundle`/`name`: in `trailReady` once the library that is up has it (not one taken down meanwhile).
   * @param {string} bundle @param {string} name
   */
  async function loadTrail(bundle, name) {
    if (!(await ensure())) return;
    const from = lib;
    if (await from.load(bundle, name) && mod && lib === from) trailReady.add(`${bundle}/${name}`);
  }
  const trailAtks = new WeakSet(); // 'atk' tuples drawn here (fx.js skips its shot: arrowKind)
  /**
   * 2026-10-16: whether an attack in a skill that switches no attack mode (modeNow −1) is the skill's own shot. A skill
   * without duration (an instant cast, charges, the next attack: 号角 S1, 歌蕾蒂娅 S1, 流星 S1 …) shoots its projectile
   * (modes.json `skills[i].shot` / `shotHit`, char_modes.py) with the first attack after its start — the sim's window of such
   * a skill ends with that attack; the attacks of the same moment share it (断崖 S1's two targets). Its trail
   * (fxmap.js modelessTrail) and its hits ('dmg') are the shot's; any other attack of the skill flies the Default mode's trail
   * (the client's attack mode does not change) — before, they all flew render/fx.js's procedural shot.
   * @param {View} src
   */
  function takeShot(src) {
    const s = src._fxShot, sk = skillBind(src), shot = sk?.shot;
    if (!s || !(s.t == null || s.t === clockS) || !((Array.isArray(shot) && shot.length) || sk?.hitGroups?.shots)) return false;
    s.t = clockS;
    return true;
  }
  /**
   * Whether this attack flies its mode's official trail (decided now, synchronously, for arrowKind); loads it otherwise.
   * `tgt`: the unit it is fired at, or the spot of one that is gone (atkSpot: no `info`).
   * @param {Ev} e
   * @param {View} src
   * @param {View | null | undefined} tgt
   * @param {number | null | undefined} mode
   */
  function trailShot(e, src, tgt, mode, shot = false) {
    if (!tgt || mode == null || failed) return false;
    const spec = /** @type {Readonly<Record<string, { arc?: number } | undefined>>} */ (PROJ)[/** @type {string} */ (e[3])];
    let name = null;
    // a boomerang's later strikes fly from here when they leave with the first (娜仁图亚 S3: no `dt`); 跃跃 S2's second one
    // (`dt` 0.1) comes as its own sim event (caperSecond)
    const sg0 = spec ? strikeGroups(src, mode, shot) : null;
    const sg = sg0 && !(e[3] === 'boomerang' && /** @type {number} */ (sg0.dt) > 0) ? sg0 : null;
    if (spec && mode === -1) ({ name, mode } = modelessTrail(bindOf(src), bundleOf(src)?.prefabs, skillIdx(src), shot));
    else if (spec) {
      // 2026-10-21: the trail of the ability cast in place of the attack (modePart: a talent's 'T.1' arrow, 凯尔希·思衡托 S2's
      // per-side shot), else the mode's
      const sig = typeof e[4] === 'string' && e[4] ? e[4] : null;
      name = modePart(bindOf(src), bundleOf(src)?.prefabs, mode, sig, tgt.info?.side ? tgt.info.side !== 'enemy' : null)?.trail[0] || bound(src, mode, 'trail')[0];
    }
    if (!name) return false;
    const b = /** @type {FxBundle} */ (bundleOf(src));   // (its trail is one of its prefabs)
    // 2026-11-17 (docs/rules/render.md 「스킨 모델 소재」): a unit drawn in a skin flies the drawn projectile its skin puts in place
    // of the trail's (CharacterSkinHooker `_fakeProjectileConfigs`: its `_mainEffect`, from its `_fakeMuzzlePoint`) — none
    // drawn when that projectile carries no effect — and every trail through the skin's effect pairs
    const sk = skinFx ? skinOf(src) : null;
    const fake = sk ? skinShot(skinFx, sk, name) : null;
    if (fake && !fake.names.length) { trailAtks.add(e); return true; }
    const drawn = sk ? skinName(src, fake ? fake.names[0] : name) : name;
    const key = `${b.bundle}/${drawn}`;
    if (!trailReady.has(key)) {
      loadTrail(b.bundle, drawn);
      // (2026-12-09) and the later strikes' own trails with it: loaded at their first strike, the next attack only drew them
      for (const s of sg?.shots?.slice(1) || []) { const n0 = Array.isArray(s) ? s.find((x) => b.prefabs.includes(x)) : null; if (n0) loadTrail(b.bundle, sk ? skinName(src, n0) : n0); }
      skips.first++;
      return false;
    }
    if (trailFull()) return false;
    const dx = tgt.x - src.x, dy = tgt.y - src.y, dist = Math.hypot(dx, dy);
    // 2026-10-16: the sim's flight time of this operator's shot (data/chess.json `shot`); none when it lands at the strike
    const v = e[3] === 'boomerang' ? null : shotSpeedOf({ lookupDef: unitDef }, src, tgt, dist);
    if (v === 0) return false;
    trailAtks.add(e);
    const from = shotFrom(src, mode, fake?.muzzle ?? null);
    // (2026-10-23) a PARACURVE shot rises its official height (灰毫's shell), as an enemy's does
    // (2026-11-16) and its own `_noRaiseHeightThreshold` (lobOf `noRaise`, lobZ)
    const lob = e[3] === 'boomerang' ? null : shotLobOf({ lookupDef: unitDef }, src);
    // 2026-10-27 (bundle W2b-2): `key` = the projectile it flies on, for a trail whose body turns on some of its projectiles only
    // 2026-11-18: its flight time the sim's — muzzle → hit point on the board (shotFlightOf), not unit to unit (about 0.09 s
    // longer for 号角: her hit came after the drawn shell had landed)
    // (2026-12-14) a 回环射手's boomerang too, both ways (backFlightOf: from the hit point back to her own, as the sim's throwBoomerang)
    const fly = shotFlightOf({ lookupDef: unitDef }, src, tgt, emodeName(tgt)) ?? dist;
    /** @type {ShotRec} */
    const rec = { inst: null, tgt: tgt.info ? tgt : null, x0: from.x, y0: from.y, z0: from.z, ...aimOf(tgt), k: 0, key: shotKeyOf({ lookupDef: unitDef }, src),
      dur: Math.max(0.04, fly / (v || projSpeed(/** @type {string} */ (e[3])))), ...(lob ?? { arc: /** @type {{ arc?: number }} */ (spec).arc ? /** @type {number} */ (/** @type {{ arc?: number }} */ (spec).arc) * Math.min(1.8, Math.max(0.6, 0.45 + dist * 0.18)) : 0 }) };
    // local patch (maintainer report 2026-10-08: one boomerang that comes back): a 回环射手's trail is the projectile itself
    // both ways — projectile_chr_caper `_comeBack` 1 at `_comeBackSpeedScale` .25 (the sim's BOOMERANG_RETURN_SPEED), its
    // `_mainEffect` kept (`_clearMainEffectWhenReached` 0): it turns at the hit and flies back to her (stepTrails), and the
    // wheel is out of her hand meanwhile (render/heldWheel.js)
    if (e[3] === 'boomerang') {
      rec.src = src; rec.back = Math.max(0.04, (backFlightOf({ lookupDef: unitDef }, src, tgt, emodeName(tgt)) ?? dist) / projSpeed('boomerangReturn')); boomerangThrown(src);
      // 2026-10-10: 跃跃 S2's boomerangs (projectile_chr_caper_s2 / _s2_1, ParacurveMovement `_raiseHeight` 0.3,
      // none under `_noRaiseHeightThreshold` 1.3 tiles) arc; the second one (caperBoomerang2) the other way (`_inverseParacurve`).
      // Hers only (2026-12-09): 娜仁图亚 S2's projectile_chr_narant_s2 moves by NarantS2Movement, an AdvancedMovement — straight
      if (/^caper_skill_02_/.test(name)) rec.arc = caperArc(dist, false);
    }
    // 2026-12-09: a projectile that swings its body to the side (sidecurve.js; its flight's length on the board at launch)
    if (sg?.side?.[0]) { rec.side = sg.side[0]; rec.sideD = Math.hypot(rec.tx - rec.x0, rec.ty - rec.y0); }
    launchTrail(rec, b.bundle, drawn);
    // 2026-10-21: a skill shot's rope (its list's `_line`: 歌蕾蒂娅 S1, 崖心 S1, 溯光星源 S2) from her to the flying head
    if (shot && mode === -1) { const line = shotLine(src, name); if (line) ropeLine(b.bundle, line, src, rec); }
    // 2026-10-16: the attack's later strikes shoot projectiles of their own (strikeGroups `shots`: 伺夜 S3's second and third
    // arrows, 新约能天使 S1's eight) — each `dt` (`_triggerDelta`) after the one before, from where the first left
    // [추정: the sim lands every strike with the first; the client shoots strike n at n × _triggerDelta]
    (sg?.shots?.slice(1) || []).forEach((/** @type {unknown} */ s, /** @type {number} */ k) => {
      const n0 = Array.isArray(s) ? s.find((x) => b.prefabs.includes(x)) : null;
      if (!n0) return;
      const n = sk ? skinName(src, n0) : n0;
      if (!trailReady.has(`${b.bundle}/${n}`)) { loadTrail(b.bundle, n); skips.first++; return; }
      // 2026-12-09: a boomerang strike's own (娜仁图亚 S3's _s3_1 / _s3_2): out of her hand too (heldWheel), its own side swing
      const side = sg?.side?.[k + 1] ?? null;
      const go = () => {
        if (trailFull() || gone.has(ownerOf(tgt))) return;
        const r = { ...rec, inst: null, k: 0, ...aimOf(tgt), side };
        if (side) r.sideD = Math.hypot(r.tx - r.x0, r.ty - r.y0);
        if (r.back) boomerangThrown(src);
        launchTrail(r, b.bundle, n);
      };
      if (/** @type {number} */ (/** @type {HitGroups} */ (sg).dt) > 0) castsDelayed.push({ t: clockS + /** @type {number} */ (/** @type {HitGroups} */ (sg).dt) * (k + 1), run: go }); else go();
    });
    return true;
  }
  // 2026-10-24 (묶음 S9): a bouncing skill shot's later flights — 空弦 S2's projectile_chr_archet_s2 `_replaceMainEffectWhenReach`
  // with `_mainEffectToReplace` archet_skill_02_trail_02 (EN [uc]projectiles.ab); they fly at the speed the sim's event carries
  // (its `_speedAfterFirstReach`, data shot `bounce`: server kits op-archet.js). Keyed by the event's `skill` (2026-12-16: her
  // S1's 'volley' `from` is its scattered arrows, render/fx/kitofficial.js volley). `dmgHits`: the shot's hits are not drawn as
  // it lands — they are the sim's 'dmg' moments, one per hit (kitofficial.js hit: her S2 hits an enemy several times)
  /** @type {Readonly<Record<string, { name: string, dmgHits?: boolean } | undefined>>} */
  const BOUNCE_SHOT = Object.freeze({ archet_2: Object.freeze({ name: 'archet_skill_02_trail_02', dmgHits: true }) });
  const shotLand = new WeakMap();   // view → when the last skill shot drawn at it lands (clockS)
  /**
   * 2026-10-21 (이펙트 연결 전수 ①): a skill's own projectile (modes.json skills[i].shot, char_modes.py — the `_mainEffect`
   * of the projectile its skill prefab's ability shoots) from `src` to `to` (a unit, followed, or a ground point), for the kit
   * events of skills whose window has no attack to carry it (takeShot): 流星 S2 'volley', 崖心 S2 'pull', 波登可 S2 / 锡人 /
   * 引星棘刺 'zone'. At the sim's speed of that skill's shot (data/chess.json shot.skills[i]: speeds.js opShot; none read:
   * 10 tiles / s [추정]) on its PARACURVE `height` arc (a thrown one: its own record's), from her muzzle; a `_line` of the list (崖心's rope) runs from her to
   * the flying head (ropeLine). `land` runs as it lands. `via` { from, name, speed }: a bounce of that shot (BOUNCE_SHOT, at the event's `speed`) from
   * the unit `from` it reached. The flight time (s), or -1 with nothing to fly.
   * @param {View} src
   * @param {View | Anchor | null | undefined} to
   * @param {(() => void) | null} [land]
   * @param {{ from: View, name: string, speed: number } | null} [via]
   * @param {{ name: string, dur: number } | null} [thrown] (2026-12-02) a timed skill's one thrown projectile (modes.json
   *   skills[i].throw — 截云 S2's disc) over the sim's flight time `dur`, in place of the skill's shot
   * @param {number} [time] the sim's flight time (s) of the skill's own shot when its event carries it (引星棘刺's 'zone' `flight`)
   */
  function skillShotOut(src, to, land = null, via = null, thrown = null, time = 0) {
    if (!isOp(src) || !bundleOf(src) || failed || !to) return -1;
    const b = /** @type {FxBundle} */ (bundleOf(src)), i = skillIdx(src);
    const { name: own, shot } = modelessTrail(bindOf(src), b.prefabs, i, true);
    const name = via ? via.name : thrown ? thrown.name : own;
    if (!(shot || thrown) || !name || ((via || thrown) && !b.prefabs.includes(name))) return -1;
    let def;
    try { def = unitDef(src.info) ?? null; } catch { def = null; }
    const s = opShot(def, true, i);
    if (!thrown && s && Number(s.speed) === 0 && s.move !== 'OTHER') return -1;   // no flight: the skill's shot lands at once
    const unit = /** @type {View | null} */ (to.info ? to : null);   // (a point has no `info`)
    // 2026-11-17 (docs/rules/render.md 「스킨 모델 소재」): her skill's projectile is hers — a unit drawn in a skin flies the drawn
    // projectile its skin puts in its place from that one's muzzle (none drawn when it carries no effect) and its effects through
    // the skin's pairs (BattleController.CreateProjectile → source TryHookProjectile, Projectile._CreateMainEffect → TryHookEffect)
    const fake = !via && skinFx && skinOf(src) ? skinShot(skinFx, skinOf(src), name) : null;
    const from = via ? shotTo(via.from) : shotFrom(src, null, fake?.muzzle ?? null);
    const end = unit ? shotTo(unit) : null;
    const tx = end ? end.x : Number(to.x), ty = Number(to.y), tz = end ? end.z : Number(to.z) || 0;
    // the sim's flight: (2026-12-14) a kit's own projectile at a unit flies its muzzle → the unit's hit point, as an attack's
    // shot (the kit's shotPath; recFlightOf), else unit to unit (or point)
    const ox = via ? from.x : src.x, oy = via ? from.y : src.y;
    const span = !via && unit ? recFlightOf({ lookupDef: unitDef }, s, src, unit, emodeName(unit)) : null;
    const dur = thrown || time > 0 ? Math.max(0.04, thrown ? thrown.dur : time) : Math.max(0.04, (span ?? Math.hypot(tx - ox, ty - oy)) / (via ? via.speed : Number(s?.speed) > 0 ? Number(s.speed) : 10));
    // (2026-12-09) on the lob of its record — a thrown one its skill's own (data/chess.json shot.throws[i]: 미스 크리스틴 S2's
    // spirit, PARACURVE `_raiseHeight` 0.6) — with its own `_noRaiseHeightThreshold` (lobOf, lobZ)
    const lob = lobOf(thrown ? /** @type {{ shot?: { throws?: Parameters<typeof lobOf>[0][] } } | null} */ (def)?.shot?.throws?.[i] : s);
    const rec = { inst: null, tgt: unit, x0: from.x, y0: from.y, z0: from.z, tx, ty, tz, k: 0, dur, ...(lob ?? { arc: 0 }) };
    const drawn = fake ? fake.names[0] : name;
    if (drawn) {
      trails.push(rec);
      spawn(b.bundle, drawn, { x: from.x, y: from.y, z: from.z }, { owner: null, buff: false, until: clockS + dur + 5 }, { drop: rec, hook: src })
        .then((l) => { if (!l) { const k = trails.indexOf(rec); if (k >= 0) trails.splice(k, 1); } });
    }
    const line = unit && !via && drawn ? shotLine(src, name) : null;
    if (line) ropeLine(b.bundle, line, src, rec);
    castsDelayed.push({ t: clockS + dur, run: () => land?.() });
    return dur;
  }
  /**
   * 2026-10-23: load the shot list of `v`'s skill (modes.json skills[i].shot) at its deploy, as the client has its effects
   * pooled before a skill fires. Loaded at the first throw, it was ready only after the flight (流星 S2's arrows, 0.3 s; the
   * first load of a prefab and its textures takes longer), and a shot that landed meanwhile is not drawn (spawn `drop`).
   * @param {View | null | undefined} v
   */
  function warmShot(v) {
    const b = bundleOf(v), names = extracted(v, skillBind(v)?.shot);
    if (b && names.length) ensure().then((ok) => (ok ? Promise.all(names.map((n) => lib.load(b.bundle, n))) : null)).catch(() => {});
  }
  const LINE_FX = /_line(_|$)/i;   // char_modes.py LINE_FX: a rope / link of the list, not a projectile
  /**
   * The `_line` of `src`'s running skill's shot list beside its trail `name` (extracted), or null.
   * @param {View | null | undefined} src
   */
  const shotLine = (src, /** @type {string | null} */ name) => (skillBind(src)?.shot || []).find((/** @type {string} */ x) => x !== name && LINE_FX.test(x) && bundleOf(src)?.prefabs.includes(x)) ?? null;
  let ropeSeq = 0;
  /**
   * 2026-10-21 (이펙트 연결 전수 ①): a harpoon's rope — the second line component of the skill's projectile (its `_mainEffect`
   * with `_throwEffect`: projectile_chr_glady_s1 glady_skill_01_line, projectile_slchan_s1 / _s2 slchan_skill_0N_line;
   * 溯光星源 S2's link projectile_chr_halo2_s2_link halo2_skill_02_line_01) — from the shooter's muzzle to the flying head of
   * trail record `rec`, then to where it struck for the projectile's `_linkDuration` (1 s) [추정: the component's class is not
   * checked — its fields read as a rope after the head; 溯光星源's link flies at 1000 tiles / s, drawn here with her shot].
   * @param {string} bundle
   * @param {string} name
   * @param {View} src
   * @param {ShotRec} rec
   */
  function ropeLine(bundle, name, src, rec, link = 1) {
    if (!camRef) return;
    const at = () => {
      const t = rec.tgt;
      if (rec.k >= 1 && t && t.alive !== false && !t.remove) { const p = shotTo(t); return [p.x, p.y, p.z]; }
      const k = Math.min(1, rec.k);
      return [rec.x0 + (rec.tx - rec.x0) * k, rec.y0 + (rec.ty - rec.y0) * k, lobZ(rec, k, LOB_NO_RAISE)[0]];
    };
    const head = { id: `rope:${++ropeSeq}`, alive: true, get x() { return at()[0]; }, get y() { return at()[1]; }, get z() { return at()[2]; } };
    startLine(bundle, name, src, head, rec.dur + link, { sMount: 2, eMount: 7 });
  }
  /**
   * 2026-10-21: the kit events of skills without an attack that shoot their skill's projectile at units — 流星 S2 'volley'
   * { id, targets } (an arrow at each), 崖心 S2 'pull' { src, id } (the harpoon at the enemy it drags): skillShotOut, and the
   * shot's hit (skills[i].shotHit, else its target effects) on each as it lands instead of at the damage of the same moment
   * (the kit sends the event before its damage: pendingHit finds the target taken). true = handled.
   * @param {Ev} e
   * @param {Views} views
   */
  function skillShotFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]);
    if (!o || typeof o !== 'object' || (e[1] !== 'volley' && e[1] !== 'pull')) return false;
    const src = views.get(e[1] === 'pull' ? o.src : o.id);
    const ids = e[1] === 'pull' ? [o.id] : Array.isArray(o.targets) ? o.targets : [];
    // (2026-10-24, 묶음 S9) a bounce ('volley' `from`: the enemy the arrow left — 空弦 S2) flies after the skill's window, once
    // the drawn arrow has reached `from` (shotLand: a drawn flight can end after the sim's reach)
    const own = BOUNCE_SHOT[String(o.skill)] ?? null;
    const trail = o.from != null && Number(o.speed) > 0 ? own : null;
    const bounce = trail ? { name: trail.name, speed: Number(o.speed) } : null, at = bounce ? views.get(o.from) : null;
    if ((!src?._fxSkillOn && !at) || !ids.length || (o.from != null && !at)) return false;
    const sk = skillBind(src), hits = own?.dmgHits ? [] : extracted(src, sk?.shotHit?.length ? sk.shotHit : sk?.target);
    let n = 0;
    for (const id of ids) {
      const tgt = views.get(id);
      if (!tgt) continue;
      const land = () => { if (hits.length && tgt.alive !== false && !tgt.remove) play(/** @type {View} */ (src), 'attackHit', 0, { at: tgt, names: hits, aim: src }); };
      if (at) {
        const fly = () => { const d = skillShotOut(/** @type {View} */ (src), tgt, land, /** @type {{ from: View, name: string, speed: number }} */ ({ ...bounce, from: at })); if (d >= 0) shotLand.set(tgt, clockS + d); };
        const t = shotLand.get(at) ?? 0;
        if (t > clockS) castsDelayed.push({ t, run: fly }); else fly();
        n++;
        continue;
      }
      const dur = skillShotOut(/** @type {View} */ (src), tgt, land, null, null, Number(o.flight) || 0);   // (`flight`: the sim's own, 崖心 S2)
      if (dur < 0) continue;
      shotLand.set(tgt, clockS + dur);
      n++;
      for (const p of pending) if (p.src === src) (p.done ||= new Set()).add(id);   // its hit waits for the landing
    }
    if (!n) return false;
    ownFx.add(e);
    return true;
  }
  /** A held shot's main effect plays at its move scale, when it is a ProjectileEffect (`mainRot`: fx_extract.py projectile_turn). */
  /** @param {ShotRec} rec */
  const effectRate = (rec) => { if (rec.inst?.def?.mainRot) rec.inst.setMoveScale(rec.rate ?? 1); };
  /** The battle clock a flying trail's effect may last to, at its speed now. */
  /** @param {ShotRec} rec @param {FxDef | null | undefined} def */
  const trailEnd = (rec, def) => clockS + rec.dur * (1 - rec.k) / (rec.rate ?? 1) + (def?.duration || 2) + 0.5;
  /**
   * 2026-11-04 (maintainer report: 逻各斯 S3 slowed the enemy shots in the sim, their effects flew on at full speed): sim fx
   * 'shotSlow' (render/fx/shotslow.js, the client's Projectile.RegisterMoveScale) on the official trails — the shot it names
   * flies at `rate` of its speed from now, and the hit effects timed for its landing (eshotFx) move with it; `clear`: the
   * skill's end removed it, no landing (its `_mainEffect` ends as a stopped projectile's does).
   * @param {FxRec} o
   */
  function shotSlowFx(o) {
    const rec = shotOf(trails, o);
    if (rec && o.clear) {
      finishShot(rec.inst);
      trails.splice(trails.indexOf(rec), 1);
    } else if (rec) {
      rec.rate = Number(o.rate);
      effectRate(rec);
      const l = live.find((x) => x.flight === rec);
      if (l) l.until = trailEnd(rec, l.inst.def);
    }
    const land = shotOf(castsDelayed, o);
    if (!land) return;
    const key = `${land.esrc}:${land.etgt}`;
    if (o.clear) {
      castsDelayed.splice(castsDelayed.indexOf(land), 1);
      eshotLand.delete(key);
      return;
    }
    const rate = Number(o.rate);
    land.t = clockS + (land.t - clockS) * (land.rate ?? 1) / rate;
    land.rate = rate;
    eshotLand.set(key, land.t);
  }
  /**
   * A trail record `rec` on its way (stepTrails flies it); the prefab `bundle`/`name` joins it once loaded.
   * @param {ShotRec} rec
   * @param {string} bundle
   * @param {string} name
   */
  function launchTrail(rec, bundle, name) {
    trails.push(rec);
    lib.load(bundle, name).then((def) => {
      if (!mod || !def || !trails.includes(rec)) { const i = trails.indexOf(rec); if (i >= 0) { trails.splice(i, 1); if (rec.back && !rec.lost) boomerangCaught(rec.src); } return; }
      const inst = new mod.fxp.FxInstance(def, { quality: q() });
      rec.inst = inst;
      effectRate(rec);   // slowed while its file loaded
      placeTrail(rec);
      addLive(inst, { view: null, owner: null, buff: false, until: trailEnd(rec, def) + (rec.back || 0), flight: rec }, layers.over);
      trimLive();
    }, () => {});
  }
  // client projectile_chr_caper_s2 / _s2_1 (EN [uc]projectiles.ab): ParacurveMovement `_raiseHeight` 0.3, `_noRaiseHeightThreshold`
  // 1.3 — the second boomerang `_inverseParacurve` 1 (its arc turned, lobZ)
  // ParacurveMovement `_noRaiseHeightThreshold` of the hand-written lobs drawn here (跃跃's boomerangs, a kit's play `arc`, a
  // kind's stand-in arc): their client projectiles' is 1.3. A trail from a projectile record carries its own (lobOf `noRaise`).
  const LOB_NO_RAISE = 1.3;
  /** @param {number} dist @param {boolean} inverse */
  const caperArc = (dist, inverse) => (dist < LOB_NO_RAISE ? 0 : inverse ? -0.3 : 0.3);
  /**
   * 2026-10-10: 跃跃 S2's later boomerang (sim fx 'caperBoomerang2' { id, tgt, n } — no 'atk' of its own, 0.1 s
   * after the attack's) — her S2 mode's trail (projectile_chr_caper_s2_1 `_mainEffect` caper_skill_02_trail) out to its target
   * on the inverse arc and back like the first; the wheel is out of her hand while any is out (render/heldWheel.js counts them).
   * false → render/fx.js draws its procedural boomerang.
   * @param {Ev} e
   * @param {Views} views
   */
  function caperSecond(e, views) {
    const o = /** @type {FxRec} */ (e[4]);
    const src = views.get(o.id);
    // (its target dead: the spot it stood on as the swing began)
    const tgt = views.get(o.tgt) ?? (Number.isFinite(o.tx) ? /** @type {View} */ (/** @type {unknown} */ ({ x: Number(o.tx), y: Number(o.ty) })) : null);
    if (!src || !tgt || !isOp(src) || !bundleOf(src) || failed || trailFull()) return false;   // S2 only
    const mode = modeNow(src);
    const name = bound(src, mode, 'trail')[0];
    const b = /** @type {FxBundle} */ (bundleOf(src));
    if (!name || !trailReady.has(`${b.bundle}/${name}`)) return false;
    const dist = Math.hypot(tgt.x - src.x, tgt.y - src.y), ctx = { lookupDef: unitDef }, tm = emodeName(tgt);
    const from = shotFrom(src, mode);
    // (2026-12-14) muzzle → hit point and back to her hit point, as the sim's throwBoomerang (shotFlightOf, backFlightOf)
    const rec = { inst: null, tgt: tgt.info ? tgt : null, x0: from.x, y0: from.y, z0: from.z, ...aimOf(tgt), k: 0,
      dur: Math.max(0.04, (shotFlightOf(ctx, src, tgt, tm) ?? dist) / projSpeed('boomerang')), arc: caperArc(dist, true), src,
      back: Math.max(0.04, (backFlightOf(ctx, src, tgt, tm) ?? dist) / projSpeed('boomerangReturn')) };
    boomerangThrown(src);
    launchTrail(rec, b.bundle, name);
    ownFx.add(e);
    return true;
  }
  /**
   * 2026-12-09 (bundle fx-V): a boomerang that flies on after its first hit, the same `_mainEffect` all the way — 娜仁图亚's
   * sim fx 'bounce' { id, target, x, y, speed } (S1 旋刃: projectile_chr_narant_s1, a BounceProjectile whose
   * BouncedWithParacurveMovement goes on to the next enemy at `_speedAfterFirstReach` 6, `_raiseHeight` 0 — straight; each
   * bounce hit plays its EffectBehaviour `_effectsWhenHit`, her S1 mode's hit, through `lastAtk` as an attack's does — also
   * with no trail drawn) and
   * 'boomerangAhead' { id, x, y, tx, ty, speed } (S2 恶魇: NarantS2Movement's AHEAD state runs on along its flight for the
   * blackboard's move_ahead_time at `_moveAheadSpeed` 1, then comes back). Her newest trail out leaves where it is now for
   * that enemy or point; at its end it comes back to her hit point (stepTrails, `flown`). false: no trail of hers is out
   * (the stand-in draws).
   * @param {Ev} e
   * @param {Views} views
   */
  function boomerangOn(e, views) {
    const o = /** @type {FxRec} */ (e[4]);
    const src = views.get(o.id);
    const tgt = e[1] === 'bounce' ? views.get(o.target) : null;
    // the bounce's hit is the attack's, its trail drawn or not
    if (tgt && isOp(src)) lastAtk.set(o.target, { src: /** @type {View} */ (src), t: clockS, mode: modeNow(/** @type {View} */ (src)), kind: 'boomerang', shot: false });
    let rec = null;
    for (let i = trails.length - 1; i >= 0 && src; i--) if (trails[i].src === src && trails[i].back) { rec = trails[i]; break; }
    const speed = Number(o.speed);
    if (!rec || !(speed > 0)) return false;
    const ex = Number(e[2]), ey = Number(e[3]);   // where it is in the sim (the event's x / y)
    const dx = (tgt ? tgt.x : Number(o.tx)) - ex, dy = (tgt ? tgt.y : Number(o.ty)) - ey;
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || (e[1] === 'bounce' && !tgt)) return false;
    const k = Math.min(1, rec.k);
    const x = rec.x0 + (rec.tx - rec.x0) * k, y = rec.y0 + (rec.ty - rec.y0) * k, z = lobZ(rec, k, LOB_NO_RAISE)[0];
    rec.flown = true;
    Object.assign(rec, { x0: x, y0: y, z0: z, k: 0, phase: 0, arc: 0, tgt: tgt ?? null, dur: Math.max(0.04, Math.hypot(dx, dy) / speed) });
    delete rec.flat;
    delete rec.lostHold;
    if (tgt) Object.assign(rec, aimOf(tgt));
    else Object.assign(rec, { tx: x + dx, ty: y + dy, tz: z });
    return true;
  }
  // local patch (was TRAIL_Z 0.35 tile at both ends — 空弦's arrows flew at her feet): a trail leaves
  // the shooter's point where it is at the shot and flies to the target's hit point. Client (official client 2026-10-10):
  // `RangedAttack._GetMountPoint` = the shooter's GetMountPoint(`_mountPointType`) — MUZZLE for 210 attacks,
  // a special point or GROUND for 19 (modes.json `shotFrom` per mode: 로즈몬티스 S2 GROUND, 포덴코 S2 SPECIAL_0, 토가와 사키코
  // SPECIAL_3 …) — and `GetTargetLocatable` the target's hitMountPoint. Ours: that point of the model (fxpoints.js;
  // GROUND = its feet on the ground), the Muzzle when it has not that one; the target's hit point (points.json `hit`, the
  // operators) or half its drawn height (enemies: no table). A shooter without a point starts at fx.js's shot height.
  const shotAt = { x: 0, y: 0, z: 0 }, hitAt = { x: 0, y: 0, z: 0 };
  /** @param {View} src @param {number | null} [mode] @param {number | null} [mount] */
  function shotFrom(src, mode = null, mount = null) {
    const mp = Number.isInteger(mount) ? mount : Number.isInteger(mode) ? bindOf(src)?.shotFrom?.[/** @type {number} */ (mode)] : null;
    // MountPointType GROUND; FOOT (0) the Spine transform (Unit.footPoint: the model's root — 莫菲丝's 卡尔顿 rush, 2026-12-15)
    if (mp === 7 || mp === 0) return { x: mx(src), y: src.y, z: (src.z || 0) + (src.hover || 0) };
    const key = Number.isInteger(mp) ? pointKey(mountSpawn({ type: /** @type {number} */ (mp) })) : null;
    const p = (key && specialPoint(src, shotAt, key)) || specialPoint(src, shotAt, 'muzzle');
    return onModel(src, p || bodyPoint(camRef, src, SHOT_HEIGHT.launch, mx(src)));
  }
  /**
   * Where a shot meets unit `t`: its model's hit point, else half its drawn height, both drawn on the model (the column
   * too: a raised point drifts off the model toward the board's edges — fx/camera.js liftX). A new point each call.
   * @param {View} t
   */
  const shotTo = (t) => onModel(t, specialPoint(t, hitAt, 'hit') || bodyPoint(camRef, t, SPAWN_FRAC[2], mx(t), hitAt));
  /**
   * 2026-10-31 (official client: a mount point's height is its own on the model's `Graphic` — fxpoints.js onModelPlane): a
   * shot's end point `p` drawn on unit `v`'s model, moved onto the model's plane (the same spot on screen) — through its root
   * at row `y` (ey: the glide's tile). A new point.
   * @param {View} v
   * @param {{ x: number, y: number, z: number }} p
   */
  const onModel = (v, p, y = v.y) => (typeof camRef?.project === 'function' ? onModelPlane(camRef, v.x, y, (v.z || 0) + (v.hover || 0), p, { x: 0, y: 0, z: 0 }, SP_P) : { x: p.x, y: p.y, z: p.z });
  /** A trail record's end on unit `t` (shotTo). @param {View} t */
  const aimOf = (t) => { const p = t.info ? shotTo(t) : { x: t.x, y: t.y, z: tileTop(t.x, t.y) }; return { tx: p.x, ty: p.y, tz: p.z }; };
  /** A trail at flight fraction k: on the line to the target's current spot (a lob on its arc), turned along it. @param {ShotRec} rec */
  function placeTrail(rec) {
    const t = rec.tgt;
    if (t && t.alive !== false && !t.remove && Number.isFinite(t.x)) Object.assign(rec, aimOf(t));
    const k = Math.min(1, rec.k);
    // 2026-10-22 (maintainer report: 蕾缪안's S3 shells came in at 45°): a stationary projectile (projectile_chr_lemuen_s3_attack
    // has no mover, `_lifeTime 0.25`) stays on its landing point, unturned — the fall is its _mainEffect's own clip (trail_02
    // node `pos` y 7.27 → 0.31 in 0.27 s under static_offset X −30°, straight down on screen); the old 3-tile drop with the
    // root turned 90° added a second fall across it
    if (rec.still) {
      rec.inst?.object.position.set(rec.x0, rec.y0, 0);
      return;
    }
    let x = rec.x0 + (rec.tx - rec.x0) * k, y = rec.y0 + (rec.ty - rec.y0) * k;
    const z = lobZ(rec, k, LOB_NO_RAISE)[0];
    if (!rec.inst) return;
    if (rec.side) {
      // 2026-12-09 (official client NarantS3Movement): the body off the root's line, to the side of where it travels
      const back = rec.phase === 1, ux = back ? rec.x0 - rec.tx : rec.tx - rec.x0, uy = back ? rec.y0 - rec.ty : rec.ty - rec.y0;
      const [ox, oy] = sideOffset(rec.side, rec.sideD ?? Math.hypot(ux, uy), k, back, ux, uy);
      x += ox; y += oy;
    }
    rec.inst.object.position.set(x, y, z);
    rec.inst.setSink(rec.sink = flightSink(rec, rec.sink));   // 深水区 (docs/rules/fx.md 「심해 구역의 바닥 자르기」)
    bodyTurn(rec.inst, /** @type {FxMods} */ (mod).THREE, flightDir(rec, k), undefined, rec.key);
  }
  /**
   * 2026-10-30 (official client: the body's +y = its 3D flight, bodyTurn): the drawn path's tangent at flight fraction `k`
   * — the line's rise (muzzle → hit point) or the lob's (lobZ); `s` −1 for a boomerang on its way back.
   * @param {ShotRec} rec @param {number} k
   */
  const flightDir = (rec, k, s = 1) => [s * (rec.tx - rec.x0), s * (rec.ty - rec.y0), s * lobZ(rec, k, LOB_NO_RAISE)[1]];
  /**
   * 2026-10-11 (user report: 언더플로우's and 애쉬락's projectiles disappear late): a projectile's `_mainEffect` ends as its
   * projectile stops, the client's way (`Effect.FinishMe` on a ProjectileEffect): its first particle system
   * stops and its `_inactiveOnFinish` nodes go off at once (FxInstance.finishMain), and the whole effect is gone `_delayToFinish`
   * s later (`delayToRecycle`, the prefab's `finish`; none = at once) — it used to stop emitting and stay until its last
   * particle died: 언더플로우's bullet (a 5 s particle) sat on the target for up to 5 s, 애쉬락's shell for 1.5 s.
   * @param {FxInstance | null | undefined} inst
   * @param {LiveEntry | undefined} [l]
   */
  function finishShot(inst, l = live.find((x) => x.inst === inst)) {
    if (!inst) return;
    const fin = Number(inst.def?.finish);
    inst.finishMain?.();
    if (l && fin > 0) { if (!(/** @type {number} */ (l.finishAt) <= clockS + fin)) l.finishAt = clockS + fin; } else inst.stop(true);
  }
  /**
   * 2026-12-09 (official client: AdvancedMovement / ParacurveMovement / NarantS3Movement `Comeback` fly back to the
   * thrower's `Entity.hitMountPoint`, a live point, not to the Muzzle it left): a boomerang's way back ends at her hit point
   * (shotTo) — taken again only when she moved.
   * @param {ShotRec} rec @param {View} s
   */
  function backTo(rec, s) {
    if (rec.hx === s.x && rec.hy === s.y) return;
    const p = shotTo(s);
    Object.assign(rec, { x0: p.x, y0: p.y, z0: p.z, hx: s.x, hy: s.y });
  }
  /** s (game time) a boomerang without its thrower waits where it turns for the sim's event that flies it on. */
  const LOST_HOLD = 0.1;
  /** Fly the trails one frame (game time); a trail that arrived ends as its projectile's main effect (finishShot). @param {number} g */
  function stepTrails(g) {
    for (let i = trails.length - 1; i >= 0; i--) {
      const rec = trails[i];
      // a boomerang whose thrower is gone flies on without her (docs/rules/sim.md 「던진 사람이 쓰러진 부메랑」), also once
      // she is set again: to its target, then it stops where it turns, or where she last stood when already on its way back
      if (rec.back && !rec.lost && !(rec.src && rec.src.alive !== false && !rec.src.remove)) { rec.lost = true; boomerangCaught(rec.src); }
      if (rec.phase === 1) {
        if (rec.lostHold != null) {
          rec.lostHold -= g;
          if (rec.lostHold <= 0) { finishShot(rec.inst); trails.splice(i, 1); }
          continue;
        }
        // local patch: a boomerang on its way back, from the hit point to her hit point (backTo) at
        // .25 of its speed, turned to her (`_rotateToTarget`); caught there it is gone at once (its wheel is a 5 s particle:
        // stopped, it hung where it ended)
        if (!rec.lost) backTo(rec, /** @type {View} */ (rec.src));
        rec.k = Math.max(0, rec.k - g / /** @type {number} */ (rec.back));
        placeTrail(rec);
        bodyTurn(rec.inst, /** @type {FxMods} */ (mod).THREE, flightDir(rec, Math.min(1, rec.k), -1), undefined, rec.key);
        if (rec.k <= 0) {
          if (rec.lost) finishShot(rec.inst); else { rec.inst?.stop(true); boomerangCaught(rec.src); }
          trails.splice(i, 1);
        }
        continue;
      }
      if (rec.ride) {
        // 2026-10-31: a projectile that carries an enemy (eshellRide): as far along its line as that unit is, gone with it
        const u = rec.ride;
        if (u.alive === false || u.remove || !Number.isFinite(u.x)) { finishShot(rec.inst); trails.splice(i, 1); continue; }
        rec.k = /** @type {number} */ (rec.d0) > 0 ? Math.max(0, Math.min(1, 1 - Math.hypot(/** @type {number} */ (rec.gx) - u.x, /** @type {number} */ (rec.gy) - u.y) / /** @type {number} */ (rec.d0))) : 1;
        placeTrail(rec);
        continue;
      }
      // a slowed shot whose target fell: the sim's fizzled (the view would crawl on to the empty spot)
      if (/** @type {number} */ (rec.rate) < 1 && rec.tgt && (rec.tgt.alive === false || rec.tgt.remove)) { finishShot(rec.inst); trails.splice(i, 1); continue; }
      // (2026-12-17) one that stays where it leaves (planShots `stay`: a projectile's SetDelayToStart) flies once that is over
      let gs = g;
      if (rec.stay) {
        rec.stay -= g;
        if (rec.stay > 0) { placeTrail(rec); continue; }
        gs = -rec.stay; rec.stay = 0;
      }
      rec.k += gs * (rec.rate ?? 1) / rec.dur;
      placeTrail(rec);
      if (rec.k >= 1 && rec.back) { // local patch: turns back at the hit point
        // (2026-12-09) one that flew on (boomerangOn) comes back from where it is: its way back timed from there
        // (without its thrower it stops here, unless the sim's 'bounce' / 'boomerangAhead' of this moment still takes it on)
        if (rec.lost) { rec.phase = 1; rec.k = 1; rec.tgt = null; rec.lostHold = LOST_HOLD; continue; }
        delete rec.hx;   // (x0 is where it left her or flew on from: her hit point is taken anew)
        if (rec.flown && rec.src) { backTo(rec, rec.src); rec.back = Math.max(0.04, Math.hypot(rec.tx - rec.x0, rec.ty - rec.y0) / projSpeed('boomerangReturn')); }
        rec.phase = 1; rec.k = 1; rec.tgt = null; continue;
      }
      if (rec.k >= 1) { finishShot(rec.inst); trails.splice(i, 1); }
    }
  }

  // ---- 荒芜拉普兰德 S3's wolves (local patch, maintainer report 2026-10-06: no wolf effect) ----
  // The sim's drones are virtual (kits/tier6.js whitw2); a local-patch hook there sends their positions every 0.15 s
  // ('whitw2Drones' {id, d: [x, y, …]}). In the client each S3 drone is a projectile_chr_whitw2_funnel_s3_1…4 whose
  // _mainEffect is whitw2_skill_03_token_trail_01 (EN battle/prefabs/[uc]projectiles.ab) — the wolf; it glides to the
  // latest sample, ends with the skill ('skill' off → stopBuffs) or her 'die'. A drone's attack ('drone') plays
  // whitw2_skill_03_token_hit_01 [ASSUMED: by name — the funnel prefabs carry no hit list].
  const WOLF = { bundle: 'whitw2', fly: 'whitw2_skill_03_token_trail_01', hit: 'whitw2_skill_03_token_hit_01', z: 0.35 };
  const wolves = perBattle(new Map());   // her id → { list: [{ inst, at, to }], pending }
  const wolvesOn = () => !!(index?.bundles?.[WOLF.bundle]?.includes(WOLF.fly) && q() !== 'low' && !failed);
  /** @param {Ev} e */
  function wolfFx(e) {
    const o = /** @type {FxRec} */ (e[4]);
    if (!wolvesOn() || o?.id == null) return false;
    ownFx.add(e);
    const d = Array.isArray(o.d) ? o.d : [];
    let w = wolves.get(o.id);
    if (!w) { w = { list: [], pending: 0 }; wolves.set(o.id, w); }
    for (let i = 0; i < d.length / 2; i++) {
      const to = { x: Number(d[2 * i]), y: Number(d[2 * i + 1]) };
      if (w.list[i]) { w.list[i].to = to; continue; }
      if (i < w.list.length + w.pending) continue;   // still loading
      if (trace) trace({ kind: 'spawn', names: [WOLF.fly], by: o.id, on: null, tag: 'wolf', facing: 1 }); // tests
      w.pending++;   // (a dry layer's never ends: nothing loads)
      if (dry) { dryFollow(WOLF.bundle, WOLF.fly, o.id, null); continue; }
      (async () => {
        const def = (await ensure()) ? await lib.load(WOLF.bundle, WOLF.fly) : null;
        w.pending--;
        if (!def || !mod || wolves.get(o.id) !== w) return;
        const facing = to.x < Number(e[2]) ? -1 : 1;   // [ASSUMED] the wolf faces away from her, left or right
        const inst = new mod.fxp.FxInstance(def, { quality: q(), facing });
        const at = { x: to.x, y: to.y, z: WOLF.z };
        inst.object.position.set(at.x, at.y, at.z);
        w.list.push({ inst, at, to });
        addLive(inst, { view: at, owner: o.id, buff: true }, layers.over);
      })();
    }
    return true;
  }
  /** @param {number} dt */
  function stepWolves(dt) {
    const k = Math.min(1, dt * 8);
    for (const w of wolves.values()) for (const m of w.list) {
      m.at.x += (m.to.x - m.at.x) * k; m.at.y += (m.to.y - m.at.y) * k;
      if (m.inst.time > 6) m.inst.time = 1;   // the prefab lasts 7 s: keep the wolf for the whole skill
    }
  }
  // 2026-10-22 (effect bundle J, official client): her skill's end detaches the funnels — Whitw2Skill3FunnelRangedAttack.
  // OnDetached sets each funnel projectile's `_mainEffect` Animator int 'OnEnd' = 1 (the trail's
  // s3_idle → s3_end01) and the projectiles stop (FinishMe: gone its `_delayToFinish` 0.35 s later); `fade` false (she
  // left the field): they are already gone with her
  /**
   * 2026-10-22 (effect bundle J): kit fx 'buffProgress' { id, key, r } — the remaining share `r` of operator `id`'s buff `key`
   * (纯烬艾雅法拉 S2's barrier agoat2_s_2[shield]: what it can still absorb ÷ its pool), which her effects' BuffProgressFloatSource
   * reads every frame (fx_extract.py `animSrc` → FxInstance.setBuffProgress: the range's level 2 / 1 / 0).
   * @param {FxRec} o
   */
  function buffProgress(o) {
    if (o.id == null || typeof o.key !== 'string') return;
    buffProgressOn(live, o, clockS);
  }
  /**
   * @param {unknown} id
   * @param {boolean} [fade]
   */
  function endWolves(id, fade = true) {
    const w = wolves.get(id);
    wolves.delete(id);
    if (!fade) return;
    for (const m of w?.list || []) {
      const l = live.find((x) => x.inst === m.inst);
      if (!l || m.inst.stopping) continue;
      m.inst.setParam('OnEnd', 1);
      l.buff = false;   // not ended at once with her loops (stopBuffs)
      const fin = Number(m.inst.def?.finish);
      m.inst.finish();
      l.finishAt = clockS + (fin > 0 ? fin : 0);
    }
  }

  // ---- 丰川祥子's notes (see the header) ----
  const gameRate = () => { try { const r = Number(rate()); return r > 0 ? r : 1; } catch { return 1; } };
  /**
   * Whether her notes play as official effects now — decided as the events come, so the arrow can step aside.
   * @param {View} src
   */
  const notesOn = (src) => !!(index && plays && q() !== 'low' && !failed && webp === true && bundleOf(src)
    && !cannotPlay(/** @type {FxBundle} */ (bundleOf(src)).bundle));
  // (a bundle whose note trail failed to load, loadFailed: her attacks fall back to render/fx.js's arrow and hit effect — review
  // 2026-10-06: the arrow was dropped before anything knew the trail could load, her attacks went invisible)
  // 'atk' events whose arrow her note replaces (app.js asks arrowKind; the event tuple itself is left as it came)
  const noteAtks = new WeakSet();
  // sim fx events drawn here with an official effect (赤刃明霄陈 S3 剑气): render/fx.js skips its 2D stand-in
  const ownFx = new WeakSet();
  /**
   * @param {View} src
   * @param {NoteRec} rec
   */
  async function startNote(rec, src) {
    const b = bundleOf(src);
    const fx = noteEffects(rec.mode, rec.fan, plays);
    if (!b || !fx || !b.prefabs.includes(fx.trail)) { if (b) noPrefab.add(b.bundle); return; }
    if (!(await ensure())) return;
    const def = await lib.load(b.bundle, fx.trail);
    if (mod && !def) loadFailed(b.bundle, b.bundle, fx.trail);
    if (!def || !mod || rec.ended) return;
    for (const c of rec.copies) {
      const inst = new mod.fxp.FxInstance(def, { quality: q() });
      inst.object.position.set(c.pos.x, c.pos.y, c.pos.z);
      c.inst = inst;
      addLive(inst, { view: c.pos, owner: rec.owner, buff: false, game: true }, layers.over);
      trimLive();
    }
  }
  /** @param {NoteRec} rec */
  function endNote(rec) {
    rec.ended = true;
    for (const c of rec.copies) finishShot(c.inst); // 2026-10-11: her note is the projectile's `_mainEffect` (finishShot)
    notes.delete(rec.id);
  }
  /** @param {Ev} e @param {Views} views */
  function noteFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]);
    const src = views.get(o.id);
    let rec = notes.get(o.n);
    const x = Number(e[2]), y = Number(e[3]);
    const head = (Number(o.a) || 0) * Math.PI / 180;
    if (o.e === 'born') {
      if (rec || !src || !notesOn(src)) return;
      const w = Math.max(1, Math.min(2, Number(o.w) || 1));
      // (it leaves her muzzle: the sim's event stands at that point's place on the board, the model point gives its height —
      // SPECIAL_3 and MUZZLE are one spot of hers)
      const z = shotFrom(src).z;
      rec = { id: o.n, owner: o.id, mode: /** @type {NoteMode} */ (o.m), fan: Number(o.i) || 0, x, y, z, dx: Math.cos(head), dy: Math.sin(head), tx: 1, ty: 0,
        state: 'free', tgt: o.t ?? null, age: 0, weave: 1, pass: 0, ended: false,
        copies: Array.from({ length: w }, (_, k) => ({ pos: { x, y, z }, sign: k ? -1 : 1, inst: null })) };
      notes.set(o.n, rec);
      startNote(rec, src);
      return;
    }
    if (!rec) return;
    rec.x = x; rec.y = y;   // the sim's position at the change
    // (`a` of a 'track': the direction its tracing starts in)
    if (o.e === 'track') { rec.state = 'track'; rec.tgt = o.t ?? null; rec.tx = Math.cos(head); rec.ty = Math.sin(head); return; }
    if (o.e === 'free') {   // on along the tracing direction: at its length too, but for the 扩张正弦 movements (the sim's noteTick)
      const l = NOTE_FLIGHT[rec.mode]?.sine ? 1 : Math.hypot(rec.tx, rec.ty);
      rec.state = 'free'; rec.tgt = null; rec.dx = Math.cos(head) * l; rec.dy = Math.sin(head) * l;
      return;
    }
    if (o.e === 'hit') {
      const fx = noteEffects(rec.mode, rec.fan, plays), b = src && bundleOf(src);
      const tgt = o.t != null ? views.get(o.t) : null;
      // (on the target's hit point, `_spawnLocation` 2, as every shot's hit)
      if (fx && b && tgt && b.prefabs.includes(fx.hit)) play(/** @type {View} */ (src), 'attackHit', 0, { at: tgt, names: [fx.hit], aim: src });
      const pass = NOTE_FLIGHT[rec.mode]?.pass;
      if (pass) { rec.state = 'pass'; rec.pass = pass.time; rec.tgt = null; rec.dx = rec.tx; rec.dy = rec.ty; return; }   // the piano note flies on through
    }
    endNote(rec);
  }
  /**
   * A hit effect at a bare point of the board (荒芜拉普兰德 S3's wolves).
   * @param {string} bundle
   * @param {string} name
   * @param {Pt} at
   */
  async function playHitAt(bundle, name, at) {
    if (!(await ensure())) return;
    const def = await lib.load(bundle, name);
    if (!def || !mod) return;
    const inst = new mod.fxp.FxInstance(def, { quality: q(), floor: Math.min(0, at.z || 0) });   // 深水区: a hit on a sunk body
    inst.object.position.set(at.x, at.y, at.z || 0);
    addLive(inst, { view: null, owner: null, buff: false, game: true, until: clockS + (def.duration || 2) + 0.5 }, layers.over);
    trimLive();
  }
  /**
   * Fly the notes one frame (game time: the battle clock's rate).
   * @param {number} dt
   * @param {Views | null} views
   */
  function stepNotes(dt, views) {
    if (!notes.size) return;
    const g = dt * gameRate();
    for (const rec of notes.values()) {
      const f = NOTE_FLIGHT[rec.mode] || NOTE_FLIGHT.base;
      rec.age += g;
      let speed = f.up ? Math.min(f.top ?? Infinity, f.free + f.up * rec.age) : f.free, vx = rec.dx, vy = rec.dy;
      if (rec.state === 'pass') {
        speed = f.pass?.speed || f.track;
        if ((rec.pass -= g) <= 0) { endNote(rec); continue; }
      } else if (rec.state === 'track') {
        speed = f.track;
        vx = rec.tx; vy = rec.ty;
        const t = rec.tgt != null ? views?.get(rec.tgt) : null;
        if (t && t.alive !== false) {
          const to = shotTo(t), d = Math.hypot(to.x - rec.x, to.y - rec.y);
          if (d <= speed * g) { speed = 0; rec.x = to.x; rec.y = to.y; rec.z = to.z; }   // there: waits for the sim's hit
          else {   // the sim's noteSteer: toward the target by `turn`, not made a unit vector again
            const k = Math.min(1, f.turn * g), ox = rec.tx, oy = rec.ty;
            rec.tx += ((to.x - rec.x) / d - ox) * k; rec.ty += ((to.y - rec.y) / d - oy) * k;
            vx = rec.tx; vy = rec.ty;
            rec.z += (to.z - rec.z) * Math.min(1, speed * g * Math.hypot(vx, vy) / d);
            if (f.ease && rec.tx * ox + rec.ty * oy < 0) { rec.tx = ox + (rec.tx - ox) * g; rec.ty = oy + (rec.ty - oy) * g; }
          }
        }
      }
      rec.x += vx * speed * g; rec.y += vy * speed * g;
      // the free flight's 扩张正弦: a sideways weave growing with the flight, gone while tracing [ASSUMED shape:
      // 3 waves per second, amplitude up to `sine` after 0.6 s]
      rec.weave += ((rec.state === 'free' ? 1 : 0) - rec.weave) * Math.min(1, 5 * g);
      const amp = (f.sine || 0) * Math.min(1, rec.age / 0.6) * rec.weave;
      const side = amp * Math.sin(rec.age * Math.PI * 2 * 1.5);
      for (const c of rec.copies) {
        const s = side * c.sign + (rec.copies.length > 1 ? c.sign * 0.08 : 0);
        c.pos.x = rec.x - vy * s; c.pos.y = rec.y + vx * s; c.pos.z = rec.z;
      }
      if (rec.age > 60 || rec.copies.every((c) => c.inst && c.inst.done)) endNote(rec);   // a lost event (the sim's NOTE_SAFETY) / the player's cap
    }
  }

  // ---- local patch (maintainer report 2026-10-07): skills that act through damage or kit events --------
  /**
   * Whether `at` is a plain { x, y, z } point (data fields: reading them for the trace changes nothing).
   * @param {View | Anchor | null | undefined} at
   */
  const plainPt = (at) => !!at && !at.info && typeof Object.getOwnPropertyDescriptor(at, 'x')?.value === 'number' && typeof Object.getOwnPropertyDescriptor(at, 'y')?.value === 'number';
  /**
   * One prefab of `bundle` at `at` (a view or point, followed): entry = addLive's { owner, buff, until, on (the unit it sits
   * on: stopped at its 'die') }; `over` puts it over the units; `floor` the height under which it is cut (default: its own
   * for one under the units, else 0). `hook`: the unit that creates it when that is not `entry.owner` (a skill projectile's
   * flight and reach effects, a kit's marks on its targets) — its skin's effect plays. Every call hands it or is listed with
   * why it needs none (test/render/fx-skin.test.js NO_HOOK). Resolves the live entry (null if not played).
   */
  /** The direction an effect created on unit `v` without one plays with (spawn): a buff's its ±x `faceVector`, else its
   * `faceTo` — an operator's face vector (`face.to`), an enemy's drawn side.
   * @param {View} v
   * @param {boolean} buff
   */
  function unitFaceTo(v, buff) {
    const to = buff ? null : v.face?.to, side = (v.visFacing ?? v.facing ?? 1) < 0 ? -1 : 1;
    return to && (Number(to.x) || Number(to.y)) ? { x: Number(to.x) || 0, y: Number(to.y) || 0 } : { x: side, y: 0 };
  }
  /** @param {string} bundle @param {string} name @param {View | Anchor} at @param {Partial<LiveEntry>} entry @param {SpawnOpts} [opts] */
  async function spawn(bundle, name, at, entry, { over = true, facing = null, drop = null, aim = null, dir = null, floor = null, hook = null } = {}) {
    if (!fxIn(bundle, name) && !(hook && skinOf(hook) && skinAt(bundle, name))) return null;
    // 2026-11-17: an effect its owner creates — the owner drawn in a skin — is the skin's (the deploy effect on the unit too);
    // one `hook` creates is `hook`'s (the client hooks every effect by its source: BattleController.CreateEffect → TryHookEffect)
    const ov = /** @type {View | null} */ (hook ?? (entry.owner == null ? null : at?.info && ownerOf(at) === entry.owner ? at : lastViews?.get(entry.owner) ?? null));   // (`at` with `info`: a unit)
    if (skinOf(ov)) name = await skinNameNow(ov, name);
    if (trace) trace({ kind: 'spawn', names: [name], by: entry.owner ?? null, on: at && at.info ? ownerOf(at) ?? null : null, tag: entry.tag ?? null, facing: facing ?? 1, ...(entry.pinned ? { pinned: true } : null), ...(entry.mode != null ? { mode: entry.mode } : null), ...(plainPt(at) ? { pt: [at.x, at.y, at.z || 0] } : null), ...(drop?.arc ? { arc: drop.arc, noRaise: drop.noRaise } : null) }); // tests (`pinned`: never ended by the caps; `pt`: a plain point's place; `arc` / `noRaise`: a flying trail's lob)
    if (dry) dryFollow(bundle, name, entry.owner ?? null, at && at.info ? ownerOf(at) ?? null : null);
    const scene = stormGen;
    if (!(await ensure())) return null;
    let def = await lib.load(bundle, name);
    const pick = await randomPick(def, bundle, entry.owner != null || !!at?.info);   // 2026-10-22: its random group's pick
    if (pick) def = pick.def;
    if (!mod || !def || scene !== stormGen) return null;   // (2026-12-26) its battle ended (clear) while it loaded: not drawn in the next
    // 2026-11-16: a prefab for one unit mode finishes at once in another (fx/pause.js unitModeFinishes) — the mode of its owner,
    // or `entry.mode` when the caller gives it (a dead effect has no owner left; unitModeOf)
    if (def.unitMode && unitModeFinishes(def, entry.mode ?? (at?.info ? unitModeOf(/** @type {View} */ (at)) : null))) return null;
    if (entry.until != null && entry.until <= clockS) return null; // 2026-10-10: its end passed while it loaded
    // 2026-10-23: a shot that landed while it loaded is not drawn (launchTrail's rule) — placed at its end, nothing finished
    // it and it sat on the target for 5 s (流星 S2's first volley: the arrows showed up on the sandbag with their hits)
    if (drop && !trails.includes(drop)) return null;
    if (entry.owner != null && gone.has(entry.owner) && (entry.buff || entry.onCaster)) return null;
    const unit = /** @type {View | null} */ (at && at.info ? at : null);   // (a point has no `info`)
    // an effect on the ground splits by sorting at 'high'; (2026-10-24) one on a unit only when a renderer has sortingOrder < 0,
    // and then as a status effect does (playStatus 'backOnly': that renderer behind the model, the rest in front) — 灵知 S2's
    // charge 1 gnosis_skill_02_buff_01 put its dark backdrop `andi` (order −1) over him, a blue veil (maintainer report)
    const split = !over ? splitOn() : unit && splitOn() && mod.fxp.hasBackOrder(def) ? 'backOnly' : false;
    // 2026-10-10: turned along its attacker → target line; 2026-10-11 (maintainer decision 「공식대로」): played with that
    // direction (else `dir`, else ±x by `facing`) and turned as its prefab's `_rotateType` says (play())
    const official = !!def.face || Number.isInteger(def.bodyFace);   // 2026-11-17: or the base Effect.FaceTo (effectTurn)
    if (aim && !official) facing = aimFacing(null, def, aim, at);
    // 2026-11-18 (official client): with no `aim`, `dir` or `facing` the effect has no direction — FxInstance gives a base
    // FaceTo root EFFECT_DIRECTION (a projectile body always: fx/face.js effectTurn), a ParticleEffect root ±x as before.
    // On a unit, a base root faces as the unit does: `BattleController.CreateEffect(key, target, source)` plays it with
    // the target's `faceTo`, `Entity.AddBuffEffect` with its `faceVector` (±x). The old default `facing` 1 turned every
    // such root to +x: −90° (帝国炮火先兆者's shell fell slanted, maintainer report). A spot on the ground stays up
    // (2026-11-18, official client: every spot the base roots are made on here — range outlines, 谢拉格's snow, a tile's
    // `_effect`, 萨尔贡's 流沙 on its tile — is created without a direction or with an unturned tile's up; docs/rules/fx.md)
    const own = !aim && !dir && facing == null && unit && !def.face && Number.isInteger(def.bodyFace) && !Array.isArray(def.mainRot);
    const d = aim ? { x: Number(at.x) - Number(aim.x), y: Number(at.y) - Number(aim.y) } : own ? unitFaceTo(unit, !!entry.buff) : dir;
    const sp = playSpeed(def.face, entry.speed ?? 1, gameRate());
    const inst = new mod.fxp.FxInstance(def, { quality: q(), facing, dir: d, body: unit ? facingDir(unit) : null, speed: sp, capped: cappedSpeed(def.face, entry.speed ?? 1, gameRate()), split, floor: drop ? null : floor ?? (/** @type {number} */ (at.z) < 0 || !over ? at.z || 0 : 0), tilt: drop ? null : tiltOn(unit, def), pinned: !!entry.pinned });
    if (aim && !official) aimAlong(inst, aim, at);
    if (!drop) at = lifted(at, def, !!entry.buff); // local patch: its _spawnLocation
    if (!drop && Number.isFinite(def.height)) at = overHeight(at, /** @type {number} */ (def.height)); // 2026-10-10: `_overwriteHeight`
    inst.object.position.set(at.x, at.y, at.z || 0);
    // 2026-10-24: a flying shot (`drop`) is moved by stepTrails, not pinned to the point it left (the live loop follows `view`
    // every frame — 流星 S2's arrow sat at her muzzle for the whole flight, maintainer report)
    const e = { view: drop ? null : at, ...entry, speed: sp, backSw: backSwitch(def, unit, bundle), rightSw: rightSwitch(def, unit, bundle), ...(drop ? { flight: drop } : null) };
    if (e.until === undefined) e.until = e.ownerHold && unit && def.face?.hold ? null : clockS + ((def.duration || 3) + inst.lead) / sp + 0.5;
    if (drop) { drop.inst = inst; placeTrail(drop); }
    const l = addLive(inst, e, split ? layers.split : over ? layers.over : layers.under);
    if (l && def.fly) startFly(l);   // 2026-10-24 (묶음 S5): a FlyToPredefinedLocation prefab played on its own flies too
    trimLive();
    return l;
  }
  // ---- 卫戍协议 template effects (2026-10-11, maintainer decision 17 「넣음」) --------------------------------------------
  // The mode's bond / equipment / band buff templates create effects from their graph nodes (`Nodes.CreateEffect`
  // on a unit, `CreateEffectAtScreenPos` on the screen) once when the node runs — 라테라노 클립 bond_laterano_reload_01,
  // 신속 맹약·사막 나침반 bond_charge_battle_01, 에기르 맹약 bond_aegir_eat_01, 증원 map_act1autochess_reinforce_02, 쉐라그 맹약 map_snow_left_2_right
  // (docs/rules/fx.md 「위수 협의 템플릿 이펙트」). The sim names each in the status event ['tplfx', target | null, key,
  // source | null] (docs/SIM.md); a missing prefab or target plays nothing.
  const TPL_BUNDLES = ['bond', 'map', 'common', 'buff'];   // looked in first (the template effects' own bundles)
  let tplIdx = /** @type {Map<string, [string, string]> | null} */ (null), tplIdxOf = /** @type {FxIndex | null} */ (null);
  /**
   * [bundle, prefab] of an extracted effect named `key` (without case; the template bundles first), or null.
   * @param {unknown} key
   * @returns {[string, string] | null}
   */
  function tplPrefab(key) {
    if (typeof key !== 'string' || !key || !index?.bundles) return null;
    if (tplIdxOf !== index) {
      tplIdxOf = index; tplIdx = new Map();
      const all = Object.keys(index.bundles);
      for (const b of [...TPL_BUNDLES.filter((x) => all.includes(x)), ...all.filter((x) => !TPL_BUNDLES.includes(x))]) {
        for (const n of index.bundles[b] || []) if (!tplIdx.has(String(n).toLowerCase())) tplIdx.set(String(n).toLowerCase(), [b, n]);
      }
    }
    return /** @type {Map<string, [string, string]>} */ (tplIdx).get(key.toLowerCase()) || null;
  }
  /**
   * Where a screen-position effect plays (2026-11-17, official client: `Nodes.CreateEffectAtScreenPos` takes the screen point
   * Screen.width × `_screenWidthRatio`, Screen.height × `_screenheightRatio` — 0.5 / 0.5 in the one autochess template that
   * has the node, 谢拉格's `map_snow_left_2_right` — to the map with `Map.GetMapPosByScreenPos` and makes the effect there at
   * height 0, with no source): the ground under the camera's screen centre; before a frame gave the camera, the field's middle.
   */
  function fieldMiddle() {
    const cam = camRef;
    if (cam && typeof cam.unproject === 'function' && cam.cx > 0 && cam.cy > 0) {
      const g = cam.unproject(cam.cx, cam.cy, 0);
      if (g && Number.isFinite(g.x) && Number.isFinite(g.y)) return { x: g.x, y: g.y, z: 0 };
    }
    let rect = null;
    try { rect = fieldRect(); } catch { /* none */ }
    if (rect && [rect.r0, rect.r1, rect.c0, rect.c1].every(Number.isFinite)) return { x: (rect.c0 + rect.c1) / 2, y: (rect.r0 + rect.r1) / 2, z: 0 };
    let g = null;
    try { g = grid(); } catch { /* none */ }
    return Array.isArray(g) && g.length && Array.isArray(g[0]) ? { x: (g[0].length - 1) / 2, y: (g.length - 1) / 2, z: 0 } : null;
  }
  /** @param {Ev} e @param {Views} views */
  function tplFx(e, views) {
    const r = tplPrefab(e[2]);
    if (!r) return;
    if (e[1] == null) { // on the screen: where its centre meets the ground (fieldMiddle)
      const at = fieldMiddle();
      if (at) spawn(r[0], r[1], at, { owner: null, buff: false, tag: 'tplfx' }, { over: true });
      return;
    }
    const tgt = views?.get?.(e[1]);
    if (!tgt) return;
    // played with the target's `faceTo` (2026-11-17, official client: the templates' CreateEffect nodes leave every
    // direction option off, so BattleController.CreateEffect(key, target, source) plays it with the target's faceTo — an
    // operator's face vector, which an attack turns to its target; an enemy's drawn side here)
    const to = tgt.face?.to, dir = to && (Number(to.x) || Number(to.y)) ? { x: Number(to.x) || 0, y: Number(to.y) || 0 } : null;
    // on its target (followed, at its prefab's _spawnLocation), ended with it; on a unit leaving in the same moment (에기르
    // 맹약's devoured operator, an enemy at the goal or knocked out): at that point of it as it stood, not followed
    const left = tgt.alive === false || !!tgt.remove, t0 = clockS, life = TPL_BUFF_S[String(e[2]).toLowerCase()];
    const p = spawn(r[0], r[1], tgt, { owner: null, buff: false, ...(left ? null : { on: tgt.id ?? e[1] }), tag: 'tplfx' }, { over: true, facing: efacing(tgt), dir });
    p.then((l) => {
      if (!l) return;
      if (left) l.view = null;
      if (life != null) zoneEnd(l, Math.max(clockS, t0 + life), true);
      // 2026-12-27 (official client): only what its unit holds ends with it (`Entity.ClearHoldEffects`): a buff's own effect,
      // or a prefab's `_holdByOwner`; any other plays on where it was made
      else if (!l.inst.def?.face?.hold) l.on = undefined;
    });
  }
  // A template effect that is a buff's own (`overrideEffectKey`), not a CreateEffect node: it lasts the buff, then
  // Effect.FinishMe — gone its prefab's `_delayToFinish` later (def.finish). 2026-10-31: 카시미어 맹약 [ex] 파동, the AOEDamage
  // `_buffs` [ex_damage_effect] (LIMITED 0.5 s, buff template; official client) — it played its whole 2.83 s prefab before.
  // 2026-11-11 (묶음 fx-B): 规程's 不退者卫护系统 — act3autochess_equip_acarm148_global_buff[effect] (overrideEffectKey
  // trap_acarm148_buff, LIMITED durationKey attract_duration: 3 on every item that carries it, test/render/season-equip-fx).
  // 2026-12-27: the 临界 relics “奉献” rogue_3_extraDamage[magic] (LIMITED 0.5) and 扼喉之手 pure_damage (IMMEDIATELY: ended as it starts).
  /** @type {Readonly<Record<string, number>>} */
  const TPL_BUFF_S = { common_071_bond_kazimierz_hit_01_new: 0.5, trap_acarm148_buff: 3, rogue_3_relic_fight_2_hit: 0.5, relic_1_p51_attack_01_hit: 0 };
  // A 护盾 layer blocking a hit (sim damage.js absorbShields → fx 'parry' {id, buff}): the client's BlockDamage.Execute
  // plays the buff blackboard's `effect` (GetStringOrDefault, the node's
  // _specifyBlockEffect the default) on the holder, else common_buff_parry_01. Empty in archet_t_2, kalts2_t_2[shield],
  // nearl2_s_2[shield]; 泥岩's layers inherit mudrok_t_1's charpack blackboard `effect` mudrok_buff_01_hit (Talents/1 _buffs
  // [recharge] / [init], whose CreateBuff makes them).
  // 2026-10-23 — what the layer's ON_TAKE_DAMAGE graph creates after its BlockDamage (EN buff templates): 泥岩's three
  // mudrok_t_1[shield_a/b/c] CreateEffect common_heal_hit_01 on her at every block (AFTER_FX; a copy from any bundle that
  // holds it — the prefab is not in hers); “自在”'s layers enemy_xi_s2[shield_normal] / [shield_last] block with
  // _specifyBlockEffect enemy_xi_skill_02_buff_hit, an amount barrier (`dynamic`): only a hit taken whole is cancelled
  // with it (the event's `whole`), and the last layer's break (`broke`: IsBlackboardZero → FinishBuff → CreateEffect)
  // plays enemy_xi_skill_02_buff_03 (BREAK_FX); the enemy 泥岩's enemy_mdrock_s_2 the same with enemy_mdrock_skill_01_buff_hit
  // and enemy_mdrock_skill_buff_05 (sim layers 'ab:rockPower[1..3]'; its artsBarrier's own 'shieldBreak' follows: SHATTERS).
  // 2026-10-24 (묶음 S11): 凛御银灰 S1's 屏障 card svash2_s_1[build] runs the template `shield` (BlockDamage `_useDynamicVar`) with
  // the deck's blackboard `effect` svash2_skill_01_shieldHit_01 (svash2_s_1[deck] EnsureBlackboardDefaultValue)
  // 林's 琉璃璧 lin_t_1 / lin_t_1_s_3: `_specifyBlockEffect` lin_block_01, its key `lin:glass:<林>` read without the id
  // 2026-11-07: 斥罪's barrier judge_t_1 ON_TAKE_DAMAGE BlockDamage `_useDynamicVar` `_specifyBlockEffect` judge_shield_hit_01
  const PARRY = 'common_buff_parry_01';
  const XI_HIT = ['pfx_enemy_14', 'enemy_xi_skill_02_buff_hit'], ROCK_HIT = ['pfx_enemy_8', 'enemy_mdrock_skill_01_buff_hit'];
  /** @type {Readonly<Record<string, string[] | undefined>>} */
  const BLOCK_FX = { 'mudrok:layers': ['mudrok', 'mudrok_buff_01_hit'], 'ab:xiShield[a]': XI_HIT, 'ab:xiShield[b]': XI_HIT, 'ab:xiShield[c]': XI_HIT,
    'ab:rockPower[1]': ROCK_HIT, 'ab:rockPower[2]': ROCK_HIT, 'ab:rockPower[3]': ROCK_HIT, 'svash2:barrier': ['svash2', 'svash2_skill_01_shieldHit_01'],
    'talent:judge:barrier': ['judge', 'judge_shield_hit_01'], 'lin:glass': ['lin', 'lin_block_01'] };
  /** @type {Readonly<Record<string, string | undefined>>} */
  const AFTER_FX = { 'mudrok:layers': 'common_heal_hit_01' };
  /** @type {Readonly<Record<string, [string, string] | undefined>>} */
  const BREAK_FX = { 'ab:xiShield[c]': ['pfx_enemy_14', 'enemy_xi_skill_02_buff_03'], 'ab:rockPower[3]': ['pfx_enemy_8', 'enemy_mdrock_skill_buff_05'] };
  const SHATTERS = new Set(['ab:rockPower[3]']);
  // 2026-11-17 (official tables + client): BlockDamage creates its block effect with a source only when the node's `_useSource`
  // (GetActionTarget `_sourceType`; the default common_buff_parry_01 never has one) — 泥岩's mudrok_t_1[shield_a/b/c] BUFF_OWNER
  // and 斥罪's judge_t_1 SOURCE, both the holder: a skin of hers turns it (spawn `hook`); 林's SOURCE is the 林 who gave it (the id of
  // its key); 凛御银灰's `shield` template has none
  const BLOCK_SRC = new Set(['mudrok:layers', 'talent:judge:barrier']);
  const brokeOwn = perBattle(new Set());   // ids whose barrier break played its official effect this moment
  /** @param {string} n */
  const anyBundle = (n) => Object.keys(index?.bundles || {}).find((b) => /** @type {FxIndex} */ (index).bundles[b].includes(n)) || null;
  /**
   * @param {ParryEv} e @param {Views} views
   */
  function parryFx(e, views) {
    const tgt = views?.get?.(e[4]?.id);
    if (!tgt || failed || q() === 'low') return;
    /** @param {string | null} b @param {string} n @param {View | null} [hook] */
    const at = (b, n, hook = null) => { if (b && index?.bundles?.[b]?.includes(n)) spawn(b, n, tgt, { owner: null, buff: false, on: tgt.id ?? e[4].id, tag: 'parry' }, { over: true, facing: efacing(tgt), hook }); };
    if (e[4].whole !== 0) {
      const [, glass, giver] = /^(lin:glass):(.+)$/.exec(e[4].buff ?? '') ?? [];
      const own = BLOCK_FX[glass ?? e[4].buff];
      if (own && index?.bundles?.[own[0]]?.includes(own[1])) at(own[0], own[1], BLOCK_SRC.has(e[4].buff) ? tgt : glass ? views.get(Number(giver)) ?? null : null);
      else at('common', PARRY);
      const after = AFTER_FX[e[4].buff];
      if (after) at(anyBundle(after), after);
    }
    // the barrier's own 'shieldBreak' of the same hit (content/enemies/archetypes.js artsBarrier) then draws no 2D shatter
    if (e[4].broke) { const br = BREAK_FX[e[4].buff]; if (br && index?.bundles?.[br[0]]?.includes(br[1])) { at(...br); if (SHATTERS.has(e[4].buff)) brokeOwn.add(e[4].id); } }
  }
  // 2026-11-07, official client: 斥罪 T1's judge_t_1 holds judge_shield_all_01 on her as long as she stands (a buff's
  // overrideEffectKey, life INFINITY). The prefab's SetAnimatorIntByBuffStackCnt copies the count of judge_t_1[effect][stack] to
  // its Animator int `level` every `_checkInterval` 0.3 s, and its states show nothing at 0, the small shield at 1, the large at
  // 2. The kit counts that stack (kits/ops/op-judge.js barrierFx, the event's `level`). It is the only prefab with this behaviour.
  const STACK_INT_CHECK_S = 0.3;
  const stackInts = perBattle(new Map());   // unit id → { l: its live entry once loaded, level, next }
  /**
   * @param {Views} views
   * @param {FxRec} o
   */
  function judgeShield(o, views) {
    const v = views?.get?.(o.id);
    if (!v || failed || q() === 'low') return;
    let s = stackInts.get(o.id);
    if (!s || s.l?.inst.stopping) {
      s = { l: null, level: 0, next: clockS };
      stackInts.set(o.id, s);
      const mine = s;
      spawn('judge', 'judge_shield_all_01', v, { owner: o.id, buff: false, onCaster: true, on: o.id, until: Infinity, tag: 'stackInt' }, { over: true, facing: efacing(v) })
        .then((l) => { if (l) mine.l = l; else if (stackInts.get(o.id) === mine) stackInts.delete(o.id); });
    }
    s.level = Number(o.level) || 0;
  }
  function stepStackInts() {
    for (const [id, s] of stackInts) {
      if (!s.l) continue;
      if (s.l.inst.stopping || s.l.inst.done) { stackInts.delete(id); continue; }
      if (clockS >= s.next) { s.next = clockS + STACK_INT_CHECK_S; s.l.inst.setParam('level', s.level); }
    }
  }
  // 2026-10-31: the 暴露 itself (sim fx 'expose' on each operator it lands on, content/enemies/helpers.js expose) is the
  // client buff weak[limit], drawn by its own effect buff_weak[limit] while it lasts (render/fxstatus.js KEY_FX 'ab:exposed'):
  // no 2D reticle while the status layer draws it
  const weakLimitOn = () => !!(index?.bundles?.buff?.includes('buff_weak[limit]') && !failed && q() !== 'low');
  // (2026-10-21) An element burst (sim damage.js resolveBurst → its fx burst {id, element}): the EN buff templates'
  // ep_break_<el>_char / _enemy play one CreateEffect on the BUFF_OWNER at ON_BUFF_START — fire on an enemy
  // common_firedamage_hit (none on an operator: its 灼燃 shows ep_fire_magic_res_down's buff_burn, fxstatus.js), water
  // common_waterElementExplosion / common_waterdamage_hit, dark common_darkdamage_hit on both; 神经 on an operator is
  // ep_break_sanity[epfree]'s overrideEffectKey common_nerve_injury_01_hit, on an enemy none of its own (its palsy[stack] is
  // the 麻痹 status: fxstatus.js STACK_FX) [operator, enemy]. 2026-11-11: 狂躁 (CN) on an enemy, ep_break_anger_enemy's
  // common_maniadamage_hit (CN common.ab); the operators' ep_break_anger_char has no buff template of its own in the
  // tables (and the sim gives operators no 狂躁 yet)
  /** @type {Readonly<Record<string, readonly [string | null, string | null] | undefined>>} */
  const BURST_FX = {
    burn: [null, 'common_firedamage_hit'],
    erosion: ['common_waterElementExplosion', 'common_waterdamage_hit'],
    apoptosis: ['common_darkdamage_hit', 'common_darkdamage_hit'],
    neural: ['common_nerve_injury_01_hit', null],
    rampage: [null, 'common_maniadamage_hit'],
  };
  // 2026-10-31: 麻痹震颤 (sim fx 'palsy' { id }, ai.js) is the client BuffDB buff palsying (gamedata buff_table: duration 0.5,
  // overrideEffectKey common_061_numb_hit_01 — a one-shot at the HIT point, `_delayToFinish` 0.5), played on the enemy
  /** @param {Ev} e @param {Views} views */
  function palsyFx(e, views) {
    const v = views?.get?.(e[4]?.id);
    const n = 'common_061_numb_hit_01';
    if (!v || failed || q() === 'low' || !index?.bundles?.common?.includes(n)) return false;
    spawn('common', n, v, { owner: null, buff: false, on: v.id, tag: 'palsying' }, { over: true, facing: efacing(v) });
    return true;
  }
  /**
   * @param {Ev} e @param {Views} views
   */
  function burstFx(e, views) {
    const tgt = views?.get?.(e[4]?.id);
    const n = BURST_FX[/** @type {string} */ (e[4]?.element)]?.[tgt?.info?.side === 'enemy' ? 1 : 0];
    if (!tgt || !n || failed || q() === 'low' || !index?.bundles?.common?.includes(n)) return false;
    spawn('common', n, tgt, { owner: null, buff: false, on: tgt.id ?? /** @type {FxRec} */ (e[4]).id, tag: 'elemBurst' }, { over: true, facing: efacing(tgt) });
    return true;
  }

  /**
   * A 'dmg' of this moment on `tid` that waiting skill effects claim (expect(); each plays its effect on the target once —
   * 戴菲恩's finisher hit and its last slash's mark come together).
   * @param {Views} views
   * @param {unknown} tid
   * @param {unknown} [by]
   */
  function pendingHit(tid, views, by = null) {
    while (pending.length && clockS - pending[0].t > PENDING_S) pending.shift();
    const tgt = pending.length ? views.get(tid) : null;
    if (!tgt) return false;
    let claimed = false;
    for (const p of pending) {
      // not another unit's hit of the same moment: an attack on it by someone else, or a target out of the skill's reach
      // (a 'dmg' naming the caster is the caster's, whoever else is shooting at that target: 锏 S3's finisher in a crowd)
      const a = lastAtk.get(tid);
      if (a && a.src !== p.src && clockS - a.t < 1 && by !== (p.src.id ?? p.src.info?.id)) continue;
      if (Math.hypot(tgt.x - p.src.x, tgt.y - p.src.y) > PENDING_REACH) continue;
      // (2026-10-21) nor damage on the caster's side (an enemy's hit on an operator), nor another operator's — the 'dmg'
      // attacker (6th field) is the caster, its summon (维什戴尔's shade token_10035_wisdel_wward), or none (无来源); the
      // event golden's `- spawn … → ally` lines (埃拉托·Ayer·塑心 …) were these
      if (tgt.info?.side && tgt.info.side === p.src.info?.side) continue;
      if (by != null && by !== (p.src.id ?? p.src.info?.id) && views.get(by)?.info?.kind === 'op') continue;
      claimed = true;
      p.done ||= new Set();
      if (p.done.has(tid)) continue;   // its second hit of the same moment (德克萨斯 S2: 2 swords)
      p.done.add(tid);
      const b = bundleOf(p.src);
      if (!b) continue;
      const srcId = p.src.id ?? p.src.info?.id;
      if (p.buff) {   // a mark on the target while the skill lasts (once per target): ended with the skill's buffs or its death
        p.src._fxMarked ||= new Set();
        if (p.src._fxMarked.has(tid)) continue;
        p.src._fxMarked.add(tid);
        for (const n of p.names) spawn(b.bundle, n, tgt, { owner: srcId, buff: true, on: tid, until: null });
      } else for (const n of p.names) spawn(b.bundle, n, tgt, { owner: null, buff: false }, { hook: p.src });
    }
    if (claimed) lastAtk.delete(tid);
    return claimed;
  }
  /** @param {View | null | undefined} v */
  const lemuenOn = (v) => !!(v && fxBundleOf(v.info?.spine || v.info?.defId) === 'lemuen' && bundleOf(v) && !failed);
  let SKY_Y = null, skyUp = null; // local patch: skyward beams (update; three.js loads lazily)
  const lemMarks = perBattle(new Map());   // 蕾缪安 id → [[live entries of one lock's beam / reticle / mark]], in lock order (its shells land in that order)
  /** @type {Map<unknown, LemMark>} */
  const lemMarkFx = perBattle(new Map());  // target id → { n: locks holding it, l: its live crosshair_02, src, ended } — the one mark of a locked target
  // its buff ended (the lock phase is over): its systems stop, gone its prefab's `_delayToFinish` later (stopBuffs' end)
  /** @param {LemMark} s */
  function endLemMark(s) {
    if (!s.l || s.l.inst.stopping) return;
    const fin = Number(s.l.inst.def?.finish);
    s.l.inst.finish();
    s.l.finishAt = clockS + (fin > 0 ? fin : 0);
  }
  // ---- 2026-10-11: the 선발 picks only the CN client has — 凯尔希·思衡托 (kalts2), 克莱门莎 (clemnt), 予愿安洁莉娜 (aglna2): their kit
  // events drawn with their official prefabs. Which prefab plays at which moment is read from the CN client's
  // battle/prefabs/[uc]projectiles.ab (`_mainEffect` / `_effectsWhenReached` / `_effectsToTargetWhenStart`) and its buff templates
  // (gamedata battle/buff_template_data `overrideEffectKey` / `_effectKey`) — docs/rules/fx.md 「선발 추가 3명 — 키트 이펙트」.
  /**
   * The extracted bundle of `v` when it is `bundle`'s operator, else null.
   * @param {View | null | undefined} v
   * @param {string} bundle
   */
  const pickOf = (v, bundle) => (!failed && v && bundleOf(v)?.bundle === bundle ? bundleOf(v) : null);
  /**
   * The extracted name of `n` in `b` (the templates' keys differ in case from the bundle's: fly_trail_rightAndLeft_01), or null.
   * @param {FxBundle | null} b
   * @param {string} n
   * @returns {string | null}
   */
  const pickName = (b, n) => (b ? b.prefabs.find((p) => p.toLowerCase() === n.toLowerCase()) || null : null);
  /**
   * An anchor moving from (x0, y0) to (x1, y1) over `dur` battle seconds from now (a projectile's `_mainEffect`), at height z.
   * @param {number} x0
   * @param {number} y0
   * @param {number} x1
   * @param {number} y1
   * @param {number} dur
   * @param {number} [z]
   */
  function glider(x0, y0, x1, y1, dur, z = 0) {
    const t0 = clockS, d = Math.max(0.04, dur);
    const k = () => Math.min(1, (clockS - t0) / d);
    return { get x() { return x0 + (x1 - x0) * k(); }, get y() { return y0 + (y1 - y0) * k(); }, z, alive: true };
  }
  /** (2026-12-14) officialKitFx `drift` plays: `${operator}|${key}` → its anchor, its spawn and the clock it ends. @type {Map<string, { a: ReturnType<typeof drifter>, l: Promise<LiveEntry | null>, end: number }>} */
  const drifts = perBattle(new Map());
  /**
   * A `drift` play (render/fx/kitofficial.js): prefab `name` on the ground at (x, y), carried at the play's velocity and
   * turned along it (bodyTurn, the projectile's `_rotateToTarget`) — one effect per operator and `key`: a later play of the
   * same key moves that one on from its new point, velocity and life (a rebound); at its life's end its main effect
   * finishes (`_clearMainEffectWhenReached`), and it ends as the operator leaves (`_stopWhenSourceInvalid`).
   * @param {string} bundle @param {string} name @param {{ key: string, dx: number, dy: number }} d @param {number} x @param {number} y
   * @param {number} life @param {unknown} opId @param {View | undefined} op
   */
  function driftPlay(bundle, name, d, x, y, life, opId, op) {
    const now = clockS, id = `${opId}|${d.key}`, dx = Number(d.dx) || 0, dy = Number(d.dy) || 0, ang = Math.atan2(dy, dx);
    for (const [k, r] of drifts) if (r.end <= now) drifts.delete(k);
    const turn = (/** @type {LiveEntry | null} */ l) => { if (l) bodyTurn(l.inst, /** @type {FxMods} */ (mod).THREE, ang); };
    const r = drifts.get(id);
    if (r) {
      r.a.set(x, y, dx, dy, life);
      r.end = now + life;
      r.l.then((l) => { if (l && !l.inst.stopping) { l.shotEnd = now + life; l.until = now + life + 5; turn(l); } });
      return true;
    }
    const a = drifter(() => clockS, x, y, dx, dy, life);
    const l = spawn(bundle, name, a, { owner: opId, buff: false, onCaster: true, until: now + life + 5, shotEnd: now + life, tag: 'drift' }, { over: false, hook: op });
    l.then(turn);
    drifts.set(id, { a, l, end: now + life });
    return true;
  }
  const cabinEnd = perBattle(new Map());   // 克莱门莎 id → the clock her S2 carriage stops (its passengers' marks end then)
  /** @type {Map<unknown, Promise<LiveEntry | null>>} */
  const cabinMarks = perBattle(new Map()); // 克莱门莎 id → her carriage mark (_mark_01 / _mark_02): its spawn promise
  /**
   * End 克莱门莎's carriage mark (a buff's effect: FinishMe, its own finish) and put `name` on her until `until`.
   * @param {View | undefined} v
   * @param {FxBundle | null} b
   * @param {string | null} name
   * @param {number} until
   */
  function cabinMark(v, b, name, until) {
    const id = v ? ownerOf(v) : null;
    if (id == null) return;
    const prev = cabinMarks.get(id);
    cabinMarks.delete(id);
    if (prev) prev.then((l) => { if (l) l.inst.stop(); });
    const n = name ? pickName(b, name) : null;
    if (n && until > clockS) cabinMarks.set(id, spawn(/** @type {FxBundle} */ (b).bundle, n, /** @type {View} */ (v), { owner: id, buff: true, until, tag: 'cabinMark' }));
  }
  const aglFlights = perBattle(new Map()); // 予愿安洁莉娜 id → her S3 flight's effects { off, lives } (ended by the 'aglnaFlight' off)
  /** @type {Map<string, OxiFire>} */
  const oxiFires = perBattle(new Map());   // 塔露拉 S3: `<her id>|<wave>|<lane>` → the spawn promise of that 簇火's trail (until it explodes or runs out)
  /** Summons without a model drawn by one held effect (pickFx 'summon'): token id → [bundle, prefab]. */
  const SUMMON_LOOK = Object.freeze(/** @type {Record<string, readonly string[] | undefined>} */ ({
    token_10071_aglna2_agairp: Object.freeze(['aglna2_token', 'token_aglna2_agairp_01']),
    token_10055_phatm2_mndclv: Object.freeze(['phatm2', 'phatm2_skill_03_prison_01']),
  }));
  /** @param {Ev} e @param {Views} views */
  function pickFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]);
    if (!o || typeof o !== 'object') return false;
    const x = Number(e[2]), y = Number(e[3]);
    switch (e[1]) {
      // 克莱门莎 S2 浮游放逐舱: projectile_chr_clemnt_s2_lr / _s2_ud (`_mainEffect` bullet_01 along a row, bullet_02 along a column)
      // runs from her tile to where the sim stops it, in the sim's time
      case 'anchor': {
        const b = pickOf(views.get(o.id), 'clemnt');
        const x0 = Number(o.fromX), y0 = Number(o.fromY), dx = x - x0, dy = y - y0, dur = Math.max(0, Number(o.dur) || 0);
        const n = pickName(b, Math.abs(dx) >= Math.abs(dy) ? 'clemnt_skill_02_bullet_01' : 'clemnt_skill_02_bullet_02');
        if (!n || !Number.isFinite(x0) || !Number.isFinite(y0)) return false;
        ownFx.add(e);
        cabinEnd.set(o.id, clockS + dur);
        if (dur > 0) spawn(/** @type {FxBundle} */ (b).bundle, n, glider(x0, y0, x, y, dur), { owner: o.id, buff: false, until: clockS + dur }, { over: false, facing: dx < 0 ? -1 : 1, dir: { x: Math.sign(dx), y: Math.sign(dy) } });
        // (2026-10-21) clemnt_s2[emit_projectile]'s start puts [mass_not_full_effect] on her — clemnt_skill_02_mark_01 until the
        // carriage stops (its trigger: FinishBuffsById) or is full ('cabinFull')
        cabinMark(views.get(o.id), b, 'clemnt_skill_02_mark_01', clockS + dur);
        return true;
      }
      // … full: [sync_passenger_info] ends _mark_01 and puts [mass_full_effect] clemnt_skill_02_mark_02 on her until it stops
      case 'cabinFull': {
        const b = pickOf(views.get(o.id), 'clemnt');
        if (!pickName(b, 'clemnt_skill_02_mark_02')) return false;
        ownFx.add(e);
        cabinMark(views.get(o.id), b, 'clemnt_skill_02_mark_02', cabinEnd.get(o.id) ?? clockS);
        return true;
      }
      // …and its vortex where it stopped: projectile_chr_clemnt_s2_range (`_mainEffect` bullet_range_01, on the ground) for the
      // rest of the skill (the binding table: clemnt_s2[emit_projectile] fires that projectile, bullet_range_01 its `_mainEffect`)
      case 'tide': {
        const b = pickOf(views.get(o.id), 'clemnt'), n = pickName(b, 'clemnt_skill_02_bullet_range_01');
        if (!n) return false;
        ownFx.add(e);
        cabinMark(views.get(o.id), b, null, clockS);   // (2026-10-21) the stop ends her mark
        spawn(/** @type {FxBundle} */ (b).bundle, n, { x, y, z: 0 }, { owner: o.id, buff: true, until: clockS + Math.max(0.5, Number(o.dur) || 0) }, { over: false });
        return true;
      }
      case 'teleport': {
        // a passenger of the carriage (src = 克莱门莎): clemnt_s2[projectile_hit] puts mark_enemy over its head while it is carried
        if (o.src != null) {
          const b = pickOf(views.get(o.src), 'clemnt'), n = pickName(b, 'clemnt_skill_02_mark_enemy'), v = views.get(o.id);
          if (!n || !v) return false;
          ownFx.add(e);
          if (!(/** @type {number} */ (v._clemntMark) > clockS)) {
            v._clemntMark = Math.max(clockS + 0.2, cabinEnd.get(o.src) || 0);
            spawn(/** @type {FxBundle} */ (b).bundle, n, v, { owner: o.id, buff: true, until: v._clemntMark }, { hook: views.get(o.src) });   // her buff on it: hers
          }
          return true;
        }
        // 凯尔希·思衡托 S3 lands on her anchor's tile: teleport_end_01 (the binding table: buff kalts2_s_3[respawn_anim]'s effect,
        // CommonAbility/RespawnBorn)
        const b = pickOf(views.get(o.id), 'kalts2'), n = pickName(b, 'kalts2_skill_03_teleport_end_01');
        if (!n) return false;
        ownFx.add(e);
        spawn(/** @type {FxBundle} */ (b).bundle, n, views.get(o.id) || { x, y, z: 0 }, { owner: null, buff: false }, { hook: views.get(o.id) });
        return true;
      }
      // 克莱门莎 S3: projectile_chr_clemnt_s3 flies with no effect (its fall is a sound) and `_effectsWhenReached` Mark_all_01, which
      // holds its own three waves (5.25 s) — once a bombardment (the sim's 'lock'); its three 'blast's draw no stand-in.
      // (2026-10-29) `_clearReachedEffectWhenStop`: the shell stops with her ('die', `_stopWhenSourceInvalid`), clearing it
      case 'lock': {
        const b = pickOf(views.get(o.src), 'clemnt'), n = pickName(b, 'clemnt_skill_03_Mark_all_01');
        if (!n) return false;
        ownFx.add(e);
        spawn(/** @type {FxBundle} */ (b).bundle, n, { x, y, z: 0 }, { owner: null, buff: false, on: o.src }, { over: false, hook: views.get(o.src) });
        return true;
      }
      // (2026-11-01) 塔露拉 S3 日冕重烈: each wave's 簇火 (EmitDirectionalMapEdgeProjectileVolley, one projectile a lane:
      // projectile_chr_oxi_s_3_heatwave, `_mainEffect` oxi_skill_03_trail_01) along lanes a..z from `s` to `to` at the sim's
      // wave_speed `v`, turned to its way; the trail ends where its 簇火 explodes ('blast' with its wave and lane: the
      // projectile's ON_HIT action oxi_skill_03_hit_01 there) or runs out past the far edge [추정·화면: on the ground].
      // Every load level draws it (#13: a long boss round rose to level 3, which then left her casts from the second on
      // without 簇火)
      case 'oxiWave': {
        const b = pickOf(views.get(o.id), 'oxi'), n = pickName(b, 'oxi_skill_03_trail_01');
        if (!n) return false;
        ownFx.add(e);
        // (2026-11-15) the sim leaves out the boss field's hand / 装备区 rows (op-oxi.js drawRows): no lane on them, and a
        // fire crossing them is drawn from their edge, entering `d` s after the cast
        const s0 = Number(o.s), s1 = Number(o.to), dur = Math.abs(s1 - s0) / Math.max(0.1, Number(o.v) || 2.3);
        const wait = Math.max(0, Number(o.d) || 0);
        for (let lane = Number(o.a); lane <= Number(o.z); lane++) {
          const [x0, y0, x1, y1] = o.h ? [s0, lane, s1, lane] : [lane, s0, lane, s1];
          const k = `${o.id}|${o.w}|${lane}`, fire = /** @type {OxiFire} */ ({ l: null, end: /** @type {never} */ (null), gone: false });
          const fly = () => {
            if (fire.gone) return;   // it exploded before it reached the field
            const g = glider(x0, y0, x1, y1, dur, 0);
            /** @type {{ x: number, y: number } | null} */
            let stop = null;   // where it exploded: the trail's remains stay there
            const at = { get x() { return stop ? stop.x : g.x; }, get y() { return stop ? stop.y : g.y; }, z: 0, alive: true };
            fire.l = spawn(/** @type {FxBundle} */ (b).bundle, n, at, { owner: null, buff: false, until: clockS + dur + 5, shotEnd: clockS + dur }, { hook: views.get(o.id) })
              .then((r) => { if (r) bodyTurn(r.inst, /** @type {FxMods} */ (mod).THREE, Math.atan2(y1 - y0, x1 - x0)); return r; });
            fire.end = () => { stop = { x: g.x, y: g.y }; };
            castsDelayed.push({ t: clockS + dur, run: () => { if (oxiFires.get(k) === fire) oxiFires.delete(k); } });
          };
          oxiFires.set(k, fire);
          if (wait > 0) castsDelayed.push({ t: clockS + wait, run: fly }); else fly();
        }
        return true;
      }
      case 'blast': {
        if (o.w != null && o.lane != null) {
          const b = pickOf(views.get(o.id), 'oxi');
          if (!b) return false;
          const k = `${o.id}|${o.w}|${o.lane}`, fire = oxiFires.get(k), hit = pickName(b, 'oxi_skill_03_hit_01');
          oxiFires.delete(k);
          if (fire) {
            fire.gone = true;
            if (fire.l) { fire.end(); fire.l.then((l) => { if (l) { l.shotEnd = null; finishShot(l.inst, l); } }); }
          }
          if (hit) spawn(b.bundle, hit, { x, y, z: 0 }, { owner: null, buff: false }, { over: false, hook: views.get(o.id) });
          ownFx.add(e);
          return true;
        }
        if (!pickName(pickOf(views.get(o.id), 'clemnt'), 'clemnt_skill_03_Mark_all_01')) return false;
        ownFx.add(e);
        return true;
      }
      // 凯尔希·思衡托 S2: the 医疗单元 lands — projectile_chr_kalts2_s2_dmg / _s2_heal `_effectsWhenReached` range_damage_01 at an enemy,
      // range_heal_01 at an ally (the sim's `ally`); its 'healAoe' of the same moment draws nothing more. (2026-10-21) Landing,
      // it emits the other half (its ProjectileActionBehaviour ON_HIT_OBJECT EmitProjectile, from the projectile): the
      // damage shot projectile_chr_kalts2_s2_sub_heal, the heal shot _sub_dmg — 0.4 s projectiles whose
      // `_effectsToTargetWhenStart` play there: indicator_damage_01 + range_heal_01_delay / indicator_heal_01 +
      // range_damage_01_delay [추정: the sim lands both halves at once, the client the second at the sub projectile's stop]
      case 'aoe': case 'healAoe': {
        // 酒神 S2's 本能的召唤 leaving (its `id`): token_phatm2_encdool_kill's ON_BUFF_FINISH CreateEffect
        // token_encdool_skill_02_range_02 where it stood (pkgrps/btl_pfb_fx_token_0.ab → bundle phatm2_token)
        if (e[1] === 'aoe' && o.skill === 'phatm2:call') {
          if (failed || !index?.bundles?.phatm2_token?.includes('token_encdool_skill_02_range_02')) return false;
          ownFx.add(e);
          spawn('phatm2_token', 'token_encdool_skill_02_range_02', { x, y, z: 0 }, { owner: null, buff: false }, { over: false, hook: views.get(o.id) });
          return true;
        }
        const b = pickOf(views.get(o.id), 'kalts2');
        if (!b || (e[1] === 'aoe' && o.skill !== 'kalts2:s2')) return false;
        const heal = !!o.ally || e[1] === 'healAoe';
        const n = pickName(b, heal ? 'kalts2_skill_02_range_heal_01' : 'kalts2_skill_02_range_damage_01');
        if (!n) return false;
        ownFx.add(e);
        if (e[1] !== 'aoe') return true;
        for (const m of [n, ...(heal ? ['kalts2_skill_02_indicator_heal_01', 'kalts2_skill_02_range_damage_01_delay'] : ['kalts2_skill_02_indicator_damage_01', 'kalts2_skill_02_range_heal_01_delay'])]) {
          const k = pickName(b, m);
          if (k) spawn(b.bundle, k, { x, y, z: 0 }, { owner: null, buff: false }, { over: false, hook: views.get(o.id) });
        }
        return true;
      }
      // 凯尔希·思衡托 S3 takes off for her anchor: teleport_01 where she leaves (the binding table: buff kalts2_s_3[disarm]'s
      // effect), and projectile_chr_kalts2_s3_2's `_mainEffect` teleport_trail_01 flying to the anchor in the sim's time (at her
      // hit-point height [추정])
      case 'disappear': {
        const src = views.get(o.id), b = pickOf(src, 'kalts2');
        const tx = Number(o.tx), ty = Number(o.ty), dur = Math.max(0.05, Number(o.t) || 0);
        if (!b || !Number.isFinite(tx) || !Number.isFinite(ty)) return false;
        ownFx.add(e);
        const start = pickName(b, 'kalts2_skill_03_teleport_01'), trail = pickName(b, 'kalts2_skill_03_teleport_trail_01');
        if (start) spawn(b.bundle, start, { x, y, z: 0 }, { owner: null, buff: false }, { hook: src });
        const z = src && camRef ? bodyZ(camRef, src, SPAWN_FRAC[2]) - (src.z || 0) : 0.5;
        // turned along its flight, as every projectile's `_mainEffect` (placeTrail)
        if (trail) {
          const z0 = src?.z || 0;   // both ends drawn over their points (fx/camera.js liftX)
          spawn(b.bundle, trail, glider(liftX(camRef, x, y, z0, z0 + z), y, liftX(camRef, tx, ty, z0, z0 + z), ty, dur, z0 + z), { owner: null, buff: false, until: clockS + dur + 5, shotEnd: clockS + dur }, { hook: src })
            .then((l) => { if (l) bodyTurn(l.inst, /** @type {FxMods} */ (mod).THREE, Math.atan2(ty - y, tx - x)); });
        }
        return true;
      }
      // 予愿安洁莉娜 S3's flight ('aglnaFlight' on / off — the sim moves her body; projectile_chr_aglna2_s3_fly has no `_mainEffect`):
      // the S3Move mode's aglna2_s_3[fly_passive] trail aglna2_skill_03_fly_trail_01 and aglna2_s_3[move_mode]'s
      // [move_eff_r] / [move_eff_l] (aglna2_skill_03_buff_right_01 / _left_01, by the side she flies to: CheckFaceLOrR) on her
      // until the flight ends [ASSUMED: the side taken once, at take-off]
      case 'aglnaFlight': {
        const src = views.get(o.id), b = pickOf(src, 'aglna2');
        const prev = aglFlights.get(o.id);
        if (prev) { prev.off = true; for (const l of prev.lives) l.until = clockS; aglFlights.delete(o.id); }
        // landed: her deployment direction after the move (the sim turns her toward her travel, home: her own)
        if (!Number(o.on) && typeof o.dir === 'string') src?.setDir?.(o.dir);
        if (!b) return false;
        ownFx.add(e);
        // (2026-11-16) landed with S3 on: its edge line moves to her range there (render/fx/kitofficial.js AGLNA2_EDGE)
        if (!Number(o.on)) { if (Array.isArray(o.cells)) officialKitFx(e, views); return true; }
        const rec = /** @type {{ off: boolean, lives: LiveEntry[] }} */ ({ off: false, lives: [] });
        aglFlights.set(o.id, rec);
        const side = Number(o.tx) < x ? 'left' : 'right';
        for (const n of /** @type {string[]} */ (['aglna2_skill_03_fly_trail_01', `aglna2_skill_03_buff_${side}_01`].map((k) => pickName(b, k)).filter(Boolean))) {
          spawn(b.bundle, n, /** @type {View} */ (src), { owner: o.id, buff: true, until: null }).then((l) => {
            if (!l) return;
            if (rec.off) l.until = clockS; else rec.lives.push(l);
          });
        }
        return true;
      }
      // 予愿安洁莉娜 S2 (`chant` > 0): aglna2_s_2[flying] on her model while it glides out (projectile_chr_aglna2_s2_fly
      // creates it as it leaves and finishes it as it reaches: `t`; render/units.js glide moves the model) — the glide trail
      // of her direction (rightAndLeft / up / down _01) and fly_range_01 —, then [chant_end] fly_end_01–03 back home (aglGlideBack).
      // The trail follows its mount point on the gliding model; fly_range_01 (_spawnLocation 5, no FollowMountPoint) is a
      // streak on the ground authored from x −0.5 to ~4.3 along its _mainDir RIGHT (FOUR_DIRECTION), the length of the
      // sweep: it stays on her tile, turned to the sweep (maintainer report 2026-10-12: it moved with her model) [추정: played
      // with the projectile's direction of flight]
      case 'dash': {
        const src = views.get(o.id), b = pickOf(src, 'aglna2'), chant = Number(o.chant);
        if (!b || !(chant > 0)) return false;
        const dx = Number(o.tx) - x, dy = Number(o.ty) - y, fly = Math.min(chant, Number(o.t) || 0);
        const way = Math.abs(dx) >= Math.abs(dy) ? 'rightAndLeft' : dy > 0 ? 'up' : 'down';
        ownFx.add(e);
        if (fly > 0) {
          const trail = pickName(b, `aglna2_skill_02_fly_trail_${way}_01`), range = pickName(b, 'aglna2_skill_02_fly_range_01');
          if (trail) spawn(b.bundle, trail, /** @type {View} */ (src), { owner: o.id, buff: true, until: clockS + fly });
          if (range) {
            const at = { x: x + (Number(src?.modelDX) || 0), y, z: Number(src?.z) || 0 };
            spawn(b.bundle, range, at, { owner: o.id, buff: true, until: clockS + fly }, { dir: { x: dx, y: dy } });
          }
        }
        castsDelayed.push({ t: clockS + aglGlideBack(fly, chant), run: () => {
          if (!src || src.alive === false || src.remove || gone.has(o.id)) return;
          // (2026-10-21) not the ones a trail creates as it finishes (fly_trail_rightAndLeft_01's OnFinishEmitter: fly_end_02)
          for (const n of /** @type {string[]} */ (['aglna2_skill_02_fly_end_01', 'aglna2_skill_02_fly_end_02', 'aglna2_skill_02_fly_end_03'].map((k) => pickName(b, k)).filter((k) => k && !emittedIn(b.bundle).has(k)))) {
            spawn(b.bundle, n, src, { owner: o.id, buff: false });
          }
        } });
        return true;
      }
      // 予愿安洁莉娜 S3's “一会儿见！” (on her deployment tile while she is away): its own effect (pkgrps/btl_pfb_fx_token_3.ab
      // token_aglna2_agairp_01 → bundle aglna2_token) on it while it stands; (2026-10-26) 酒神 S3's 迷狂牢笼 likewise, no model
      // either: its passive buff token_phatm2_mndclv[passive] shows phatm2_skill_03_prison_01 (her own bundle)
      case 'summon': {
        const own = SUMMON_LOOK[/** @type {string} */ (o.token)];
        if (!own || failed || !index?.bundles?.[own[0]]?.includes(own[1])) return false;
        const v = views.get(o.id);
        ownFx.add(e);
        spawn(own[0], own[1], v || { x, y, z: 0 }, { owner: o.id, buff: true, until: null }, { over: false });
        return true;
      }
      // 酒神 S2's 本能的召唤 (`src`) 诱导s an enemy: token_phatm2_encdool_target (its `_activeBuffs`, LIMITED for the lure's
      // duration `t`) shows token_encdool_skill_02_debuff_01 on it — ended with the summon (the sim ends the lure then)
      case 'lure': {
        // 2026-11-11: 谢拉格's giant's 【神迹之声】 (server content/bonds/giant.js, no `src`): its Attract ability's range effect
        // is drawn from its 'skill' event (eskillFx, as an enemy's ability) — no stand-in puff over it
        const g = o.src == null ? views.get(o.id) : null;
        if (g?.info?.walks && eOn(g) && eskillPart(g, 'attract')) { ownFx.add(e); return true; }
        if (views.get(o.src)?.info?.defId !== 'token_10054_phatm2_encdool' || failed
          || !index?.bundles?.phatm2_token?.includes('token_encdool_skill_02_debuff_01')) return false;
        const v = views.get(o.id);
        if (!v) return false;
        ownFx.add(e);
        spawn('phatm2_token', 'token_encdool_skill_02_debuff_01', v, { owner: o.src, buff: true, until: clockS + Math.max(0.05, Number(o.t) || 0) }, { over: false });
        return true;
      }
      default: return false;
    }
  }
  /**
   * 2026-10-16: the kit events render/fx/kitofficial.js maps to the prefabs the client's buff templates create at that
   * moment (talent / buff moments no skill or attack binding draws). true = handled (its stand-in skipped); a plan that only
   * ends earlier effects (`pass`) or whose prefabs are not extracted leaves the event to the rest.
   * @param {Ev} e
   * @param {Views} views
   */
  function officialKitFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]), opId = kitOperator(o, /** @type {string} */ (e[1])), op = views.get(opId), b = !failed && q() !== 'low' ? bundleOf(op) : null;
    const ev = views.get(o.id), foe = ev?.info?.side === 'enemy';
    // (`left`: the event's unit faces left — the client's CheckFaceLOrR; 메커니스트 S3's charge picks its projectile by it)
    const left = (ev?.visFacing ?? ev?.facing ?? 1) < 0;
    const plan = b && isOp(op) ? kitOfficialPlan(/** @type {string} */ (e[1]), o, b.bundle, { skill: skillIdx(op), back: faceBack(op), foe, left, plays }) : null;
    if (!plan) return false;
    if (plan.skillFlag) (/** @type {View} */ (op)._fxSkillFlags ||= new Set()).add(plan.skillFlag);   // until the skill ends (洛洛's overDrones)
    for (const tag of plan.stop) {
      for (const l of live) if (l.tag === tag && l.owner === opId) l.inst.stop();
      for (const l of elines.values()) if (l.tag === tag && l.owner === opId) l.until = Math.min(l.until, clockS);   // 2026-10-24: its tagged lines
    }
    const x = Number(e[2]), y = Number(e[3]);
    let n = 0, flight = 0;
    const casts = [];
    bendTrim(opId, plan.play);
    for (const p of plan.play) {
      // (2026-12-09) `hold`: her held effects of that tag outlast her leaving until `life` s from now (stopOwned)
      if (p.hold) {
        const t = clockS + (Number(p.life) || 0);
        for (const l of live) if (l.owner === opId && l.tag === p.hold && l.onCaster) { l.holdUntil = Math.max(Number(l.holdUntil) || 0, t); n++; }
        continue;
      }
      const slot = p.slot != null ? `${opId}|${p.slot}` : null;
      if (slot && p.off) { endSlot(slot, !!p.now); continue; }
      const pb = /** @type {FxBundle} */ (p.bundle ? { bundle: p.bundle, prefabs: index?.bundles?.[p.bundle] || [] } : b);   // (b: a plan needs it)
      const name = pickName(pb, p.n);
      if (!name) continue;
      if (p.cast) { casts.push(name); n++; continue; } // (2026-10-21) the operator's own cast effects, below
      if (p.held) { heldPlay(/** @type {View} */ (op), pb.bundle, name, p.held, [o[p.on]].flat(), views); n++; continue; } // (2026-12-26)
      if (p.edge) { if (edgeLines(slot ?? `${opId}|edge`, pb.bundle, name, o[p.edge], opId, p.life === 'skill')) n++; continue; } // (2026-11-10)
      if (p.drift) { if (driftPlay(pb.bundle, name, p.drift, x, y, Number(p.life) || 0, opId, op)) n++; continue; } // (2026-12-14)
      if (p.bend) { bendPlay(pb.bundle, name, p, /** @type {View} */ (op), opId); n++; continue; }
      if (p.path) { if (pathLine(pb.bundle, name, o[p.path], !!p.loop, Number(/** @type {View} */ (op).z) || 0, Number(p.after) || 0, Number(p.life) || 0, op)) n++; continue; } // (2026-11-19)
      if (slot) {
        const s = slots.get(slot);
        // (2026-10-24, 묶음 S3) a slot play with seconds as `life` lasts that long from its latest play
        const until = typeof p.life === 'number' ? clockS + p.life : null;
        if (s && s.name === name && (s.l ? !s.l.inst.stopping && live.includes(s.l) : !s.done)) { if (s.l && until != null) s.l.until = until; n++; continue; } // kept
        endSlot(slot);
        const onUnit = p.unit != null || (p.on && p.on !== 'point');
        const sv = p.unit != null ? views.get(p.unit) : onUnit ? (p.on === 'op' ? op : views.get(o[p.on])) : null;
        if (onUnit && !sv) continue;
        const rec = /** @type {{ name: string, l: LiveEntry | null, done: boolean }} */ ({ name, l: null, done: false });
        slots.set(slot, rec);
        const pt = sv ? (p.orbit ? orbiter(sv, p.orbit) : sv)
          : Array.isArray(p.at) ? { x: Number(p.at[0]), y: Number(p.at[1]), z: 0 } : { x, y, z: 0 };
        const on = sv ? ownerOf(sv) : undefined;
        spawn(pb.bundle, name, pt, { owner: opId, buff: false, onCaster: true, until, tag: 'slot', on }, { over: !!sv }).then((l) => {
          rec.done = true;
          if (!l) return;
          if (slots.get(slot) === rec) rec.l = l; else l.inst.stop();
        });
        // `ready`: played where an empty slot starts again (a projectile's _coolDownReadyEffectOnProjectilePos)
        const rn = !s && p.ready ? pickName(pb, p.ready) : null;
        if (rn) spawn(pb.bundle, rn, pt, { owner: null, buff: false, on }, { over: !!sv, hook: op });
        n++;
        continue;
      }
      if (p.line) {
        // (2026-10-24, 묶음 S4) one field naming a list: a line through its units in order (溯光星源 S3's locks)
        const ends = p.line.length === 1 ? [o[p.line[0]]].flat().map((id, i, a) => [id, a[i + 1]]).slice(0, -1)
          : [o[p.line[1]]].flat().map((id) => [o[p.line[0]], id]);
        const meta = { ...(p.tag || p.life === 'skill' ? { tag: p.tag ?? null, owner: opId, skill: p.life === 'skill' } : null), hook: op };
        for (const [a, z] of ends) {
          const from = views.get(a), to = views.get(z);
          if (from && to) { startLine(pb.bundle, name, from, to, p.life === 'once' ? -1 : 1e6, { sMount: 1, eMount: 1 }, meta); n++; }
        }
        continue;
      }
      if (p.harpoon) { flight = Math.max(flight, planHarpoon(pb, name, /** @type {View} */ (op), p.harpoon, x, y, o, views)); n++; continue; }
      if (p.fly && (p.to || p.from)) { flight = Math.max(flight, planShots(pb, name, /** @type {View} */ (op), p, o, x, y, views)); n++; continue; }
      if (p.fly || p.flyIn) { // a projectile's `_mainEffect` from the operator to the event's point at `fly` tiles / s, along its flight
        // (2026-12-16) `flyIn` s instead: one that lands that long after it leaves whatever the distance (AdvancedMovement
        // `_onlyReachedInTime`, its speed re-set to the distance left ÷ the time left: 引星棘刺 ALC-Y's special unit)
        // (2026-11-06) `start` [x, y]: a shot that leaves from a ground point of its own (오올헤약 S3's lanes), not the operator;
        // (2026-11-10) `land` [x, y]: one that lands on a point other than the event's, `delay` s after the event (a projectile's
        // `_delayToStart`: 메커니스트 S3's charge, from the 结构性原理's tile to its stop tile)
        const fx0 = Array.isArray(p.start) ? Number(p.start[0]) : /** @type {View} */ (op).x, fy0 = Array.isArray(p.start) ? Number(p.start[1]) : /** @type {View} */ (op).y;
        const x1 = Array.isArray(p.land) ? Number(p.land[0]) : x, y1 = Array.isArray(p.land) ? Number(p.land[1]) : y;
        const wait = Number(p.delay) > 0 ? Number(p.delay) : 0;
        const dur = Number(p.flyIn) > 0 ? Number(p.flyIn) : Math.hypot(x1 - fx0, y1 - fy0) / p.fly, z = camRef ? bodyZ(camRef, /** @type {View} */ (op), SPAWN_FRAC[2]) - (/** @type {View} */ (op).z || 0) : 0.5;
        flight = Math.max(flight, wait + dur);
        const z0 = /** @type {View} */ (op).z || 0;   // both ends drawn over their points (fx/camera.js liftX)
        const shoot = () => spawn(pb.bundle, name, glider(liftX(camRef, fx0, fy0, z0, z0 + z), fy0, liftX(camRef, x1, y1, z0, z0 + z), y1, dur, z0 + z), { owner: p.tag ? opId : null, buff: false, until: clockS + dur + 5, shotEnd: clockS + dur, ...(p.tag ? { tag: p.tag } : {}) }, { hook: op })
          .then((l) => { if (l) bodyTurn(l.inst, /** @type {FxMods} */ (mod).THREE, Math.atan2(y1 - fy0, x1 - fx0)); });
        if (wait > 0) castsDelayed.push({ t: clockS + wait, run: shoot }); else shoot();
        n++;
        continue;
      }
      // (2026-10-21) `unit`: one unit by its id; an `on` field holding a list: each of its units
      const vs = p.unit != null ? [views.get(p.unit)] : p.on === 'op' ? [op] : p.on === 'point' ? [null] : [o[p.on]].flat().map((id) => views.get(id));
      const endName = p.life === 'unit' && p.end ? pickName(pb, p.end) : null;
      for (const v of vs) {
        if (p.on !== 'point' && !v) continue;
        const at = v && p.orbit ? orbiter(v, p.orbit) : v || (Array.isArray(p.at) ? { x: Number(p.at[0]), y: Number(p.at[1]), z: 0 } : { x, y, z: 0 });
        const on = v ? ownerOf(v) : undefined;
        // (2026-10-24, 묶음 S8) a skill-long play may carry a `tag` a later plan's `stop` ends (海霓 S2's stages)
        const entry = p.life === 'skill' ? { owner: opId, buff: true, until: null, on, ...(p.tag ? { tag: p.tag } : {}) }
          : p.life === 'deployed' ? { owner: opId, buff: false, onCaster: true, until: null, on, ...(p.tag ? { tag: p.tag } : {}) }
            : p.life === 'tag' ? { owner: opId, buff: false, onCaster: !!p.leave, until: null, tag: p.tag, on }
              : p.life === 'unit' ? { owner: null, buff: false, until: null, on }
                // (2026-12-09) 'free': made only while she is on the field (`go` below), on its own once made
                : p.life === 'free' ? { owner: null, buff: false, on }
                : typeof p.life === 'number' ? { owner: null, buff: false, until: clockS + p.life, on }
                  : { owner: null, buff: false, on };
        // (2026-11-17) the plan's operator makes it, on whichever unit it sits: her skin's pairs (spawn `hook`)
        // (2026-12-09) `dir` [x, y]: a ground point's effect played with a direction of its own (引星棘刺 T2's tile effects)
        const dir = !v && Array.isArray(p.dir) ? { x: Number(p.dir[0]) || 0, y: Number(p.dir[1]) || 0 } : null;
        const go = () => (p.life === 'free' && gone.has(opId) ? null : spawn(pb.bundle, name, at, entry, { over: p.on !== 'point', facing: v ? efacing(v) : 1, hook: op, ...(dir ? { dir } : null) }));
        // (a number: that many battle seconds later, a token's `_preDelay` — 黑键's 闪回)
        if (p.after === 'fly' && flight > 0) castsDelayed.push({ t: clockS + flight, run: go });
        else if (typeof p.after === 'number' && p.after > 0) castsDelayed.push({ t: clockS + p.after, run: go });
        else go();
        // (2026-10-21) its end effect where the unit stands as it goes ('die': unitEndFx)
        if (endName && on != null) { const l = unitEnds.get(on) || []; l.push({ bundle: pb.bundle, name: endName, by: opId }); unitEnds.set(on, l); }
        n++;
      }
    }
    if (casts.length) play(/** @type {View} */ (op), 'skillStart', 0, { names: casts });
    if (!n || plan.pass) return false;
    ownFx.add(e);
    return true;
  }
  /**
   * (2026-10-24, 묶음 S3) the official effect moments a 'dmg' (9th field) / 'heal' (5th) names — [[key, owner, life?], …]
   * (server/sim/damage.js fxField): each is the kit event 'hit' { k, src: owner, id: the unit hit / healed, by, life, fly: 1
   * when that unit flies (묶음 S6) } of render/fx/kitofficial.js, executed as its other plans are.
   * @param {Views} views
   * @param {unknown[]} list
   * @param {unknown} tid
   * @param {unknown} by
   */
  function hitMoments(list, tid, by, views) {
    const t = views.get(tid);
    if (!t) return;
    for (const m of list) {
      if (!Array.isArray(m) || typeof m[0] !== 'string') continue;
      // 2026-11-12 (docs/rules/fx.md 「규정 특수 적 항목·호위」): 'buff:<client buff key>' owned by an enemy (or a walking ally of
      // an enemy record) — that buff's effect in the owner's binding (enemy-modes.json buffFx: its overrideEffectKey, or an
      // aura buff's template CreateEffect), once on the unit hit: 野性三角兽's crash, 神勇的帕拉杜利斯's collision
      if (m[0].startsWith('buff:')) {
        const o = views.get(m[1]);
        const r = o && (o.isEnemy || o.info?.walks) && eOn(o) ? api.enemyBuffFx(o, 'key', m[0].slice(5)) : null;
        if (r) for (const [b, n] of r.on) api.statusOnce(t, b, n);
        continue;
      }
      officialKitFx(['fx', 'hit', t.x, t.y, { k: m[0], src: m[1], id: tid, by, life: m[2], fly: t.flying ? 1 : 0 }], views);
    }
  }
  /**
   * 2026-10-21 (이펙트 연결 전수 ①): a plan's projectile flights (render/fx/kitofficial.js `fly` with `to` / `from`) on trail
   * records (stepTrails flies them, followed targets): from the operator's muzzle to each unit of the event's field `p.to`
   * (`gap` s apart — 琳琅诗怀雅 S3's coins, RandomGold `_triggerDelta`), or (`from: 'point'`) from the event's point back to
   * the operator (伊内丝 S3's recalled 影哨). On landing `hit` plays on its unit; `rope` runs from the operator to the head
   * (ropeLine — the guard_back projectile's line, `_useEndPointAsStartPos`). (2026-12-17) `stay` (s): each stays where it leaves
   * that long, then flies (a projectile's SetDelayToStart — 维伊 S3's bounces, sent as the bolt reaches the enemy it leaves); its
   * landing comes that much later. (Until 2026-12-17 a `pass` { n, on } played on each unit of the event's field `on` as the
   * head passed it — 伊内丝 S3's recall, whose hits are now the sim's 'dmg' moments.) (2026-11-01) `from` naming another field: from
   * that unit's HIT point instead of the operator's muzzle (冻河 S3's effect moving on from the ally it leaves); with
   * `fromDead` that unit may have just fallen (逻各斯 S1's follow-up from the enemy it executed — the event's point when its
   * view is gone). (2026-11-03) `arc`: a PARACURVE projectile's `_raiseHeight` (tiles), (2026-12-16) `noRaise` its
   * `_noRaiseHeightThreshold` (fx/projectiles.js lobZ; else its default) — both the record's, sent with the event. (2026-11-06) `mount`: the
   * MountPointType it leaves from instead of the muzzle (维伊's stored energies). The longest flight's time (s).
   * @param {Views} views
   * @param {FxBundle} pb
   * @param {string} name
   * @param {View} op
   * @param {KitPlay} p
   * @param {FxRec} o
   * @param {number} x
   * @param {number} y
   */
  function planShots(pb, name, op, p, o, x, y, views) {
    const speed = Number(p.fly) > 0 ? Number(p.fly) : 10;
    const hits = /** @type {string[]} */ ((Array.isArray(p.hit) ? p.hit : []).map((h) => pickName(pb, h)).filter(Boolean));
    const rope = p.rope ? pickName(pb, p.rope) : null;
    const back = p.from === 'point';
    const fromU = p.from && !back ? views.get(o[p.from]) : null;
    const fromPt = !!(p.from && !back && !fromU && p.fromDead);
    if (p.from && !back && !fromPt && (!fromU || (!p.fromDead && (fromU.alive === false || fromU.remove)))) return 0;
    const arc = Number(p.arc) > 0 ? Number(p.arc) : 0, noRaise = p.noRaise != null ? Number(p.noRaise) : NaN;
    const stay = Number(p.stay) > 0 ? Number(p.stay) : 0;
    const tos = /** @type {View[]} */ (back ? [op] : [o[p.to]].flat().map((id) => views.get(id)).filter((u) => u && u.alive !== false && !u.remove));
    let longest = 0;
    tos.forEach((u, k) => {
      const go = () => {
        if (trailFull() || (!back && (u.alive === false || u.remove))) return;
        // (2026-12-15) a shot from another unit with a `mount` (MountPointType) leaves that unit's point (铁钳号·原型机's muzzle), else its hit point
        const from = back || fromPt ? { x, y, z: fromPt && (p.mount === 0 || p.mount === 7) ? 0 : shotTo(op).z } : fromU ? (Number.isInteger(p.mount) ? shotFrom(fromU, null, p.mount) : shotTo(fromU)) : shotFrom(op, null, p.mount);
        const ox = back || fromPt ? x : fromU ? fromU.x : op.x, oy = back || fromPt ? y : fromU ? fromU.y : op.y;
        // (2026-12-14) one shot: the sim's own flight when the event carries it (a kit's shotPath — muzzle → hit point); from another
        // unit too since 2026-12-15 (铁钳号·原型机's — the events of the other `from` shots carry none)
        const tx = mx(u), ty = u.y, dur = Math.max(0.04, !back && tos.length === 1 && Number(o.flight) > 0 ? Number(o.flight) : Math.hypot(tx - ox, ty - oy) / speed);
        const rec = { inst: null, tgt: u, x0: from.x, y0: from.y, z0: from.z, ...aimOf(u), k: 0, dur, arc, ...(arc && Number.isFinite(noRaise) ? { noRaise } : {}), ...(stay ? { stay } : {}) };
        trails.push(rec);
        spawn(pb.bundle, name, { x: from.x, y: from.y, z: from.z }, { owner: null, buff: false, until: clockS + stay + dur + 5 }, { drop: rec, hook: op })
          .then((l) => { if (!l) { const i = trails.indexOf(rec); if (i >= 0) trails.splice(i, 1); } });
        if (rope) ropeLine(pb.bundle, rope, op, rec, 0);
        const land = (/** @type {number} */ t) => { if (hits.length && !back) castsDelayed.push({ t, run: () => { if (u.alive !== false && !u.remove) play(op, 'attackHit', 0, { at: u, names: hits, aim: op }); } }); };
        // (one that stays: its flight timed as it leaves, to where its target is then — the sim's leaves then too)
        const leave = clockS + stay;
        if (stay) castsDelayed.push({ t: leave, run: () => { if (u.alive !== false && !u.remove) rec.dur = Math.max(0.04, Math.hypot(mx(u) - ox, u.y - oy) / speed); land(leave + rec.dur); } });
        else land(clockS + dur);
        return dur;
      };
      const wait = (Number(p.gap) || 0) * k;
      // (2026-12-15) the time `after: 'fly'` waits: the flight go() draws — the sim's when the event carries it, else from where it
      // leaves (another unit's flight from that unit, not from the operator: 혼령의 그림자's line)
      const ox = back || fromPt ? x : fromU ? fromU.x : op.x, oy = back || fromPt ? y : fromU ? fromU.y : op.y;
      const dur = !back && tos.length === 1 && Number(o.flight) > 0 ? Number(o.flight) : Math.hypot(mx(u) - ox, u.y - oy) / speed;
      longest = Math.max(longest, wait + stay + dur);
      if (wait > 0) castsDelayed.push({ t: clockS + wait, run: go }); else go();
    });
    return longest;
  }
  /**
   * 2026-12-14, official client (SnsantSkill2ProjectileEffectBehaviour `Init` / `_HarpoonInit` / `OnProjectileReached` /
   * `OnTick` / `_DoEffectMovement` / `OnProjectileStop`, NetCatcherProjectile.GetEffectFollowTarget): a plan's harpoon
   * (render/fx/kitofficial.js `harpoon` { first, second, offset, moving, reached, follow }: 歌蕾蒂娅 S3's 捕网
   * projectile_chr_glady_s3_3). The sim
   * throws one net per enemy caught (the event's `follow` field: their ids in the cast's order), but only the net on the
   * effect's follow target draws — of them still alive, the first within her block range (BattleUtil.CheckTargetWithinBlockRange:
   * the event's `br`, the sim's PULL_STOP_RADIUS), else the nearest. Its `_harpoonEffect` line runs from her muzzle
   * (`_hookedStartPointType` 2) to the net, which reaches its enemy the step after the throw (AttachToTarget
   * `_immediatelyReach` — that one step, the line on the net's enemy, is not drawn); there it makes its `_effectsWhenReached` and its `_movingEffectsWhenReached` on the net's place
   * (`firstPullBackDestination`: the event's point), and the line ends at the moving effect from then on. That one stays put for
   * the first part (`_firstPartTime`), then goes to the follow target (as it is now: another when it falls) + FOUR_WAYS[her
   * direction] × `_adjustRangeEffectOffset` (`offset`), only ever nearer to her. All of them are finished (FinishMe) as that net
   * stops — the sim's 'netStop' (harpoonStop) — not after a fixed time: a stun, a silence or an early stop ends them sooner.
   * Before 2026-12-14 a head went out to the point in 0.3 s and back to her muzzle in 1 s, the line always 1.3 s.
   * A harpoon with `fly` (乌尔比安 S1's anchors, projectile_chr_ulpia_s1: NetCatcherMovement flies) has no line: `name` is
   * its `_mainEffect`, flown from her muzzle to the point in the event's `flight` (else the distance at `fly` tiles / s) — only
   * on the follow target's anchor (`OnProjectileBorn` turns the others' off) — and the reach effects come as it lands; with
   * `init` (`_initMovingEffectWithMainEffect`) the moving one takes the flown one's turn and the flown one is turned off.
   * The flight time the plan's `after: 'fly'` plays wait for (0).
   * @param {FxBundle} pb
   * @param {string} name
   * @param {View} op
   * @param {{ first?: unknown, second?: unknown, offset?: unknown, moving?: string, reached?: string[], follow?: string, fly?: unknown, init?: boolean }} h
   * @param {number} x
   * @param {number} y
   * @param {FxRec} o
   * @param {Views} views
   */
  function planHarpoon(pb, name, op, h, x, y, o, views) {
    if (!camRef) return 0;
    const ids = h.follow && Array.isArray(o[h.follow]) ? /** @type {unknown[]} */ (o[h.follow]) : [], blockR = Number(o.br) || 0;
    // GetEffectFollowTarget over the cast's targets, as they stand now
    const view = (/** @type {unknown} */ id) => views.get(id);
    const follow = () => netFollow(Number(op.x), Number(op.y), ids, blockR, view);
    const mark = follow();
    if (!mark) return 0;   // (none: no net draws — `m_targetIsMarkedEnemy` false on each)
    const opId = ownerOf(op), first = Math.max(0, Number(h.first) || 0), t0 = clockS, off = Number(h.offset) || 0;
    // (a flown one: its flight, the sim's own, else at its speed)
    const fly = Number(h.fly) > 0 ? Number(h.fly) : 0;
    const dur = fly ? (Number(o.flight) > 0 ? Number(o.flight) : Math.hypot(x - op.x, y - op.y) / fly) : 0, reach = t0 + dur;
    // (none heard: its longest — the flight, the first part, the second, and the second again when its enemy falls while another lives)
    const maxS = dur + first + 2 * Math.max(0, Number(h.second) || 0) + 0.5;
    const dir4 = FOUR_WAYS[facingDir(op)] || { x: 0, y: 0 };
    const pos = { x, y, z: 0 };   // the moving effect's place
    let near = Infinity, seen = -1;
    // (once a frame: the three getters below read it, and nothing is made on a frame that has it)
    const at = () => {
      if (seen === clockS) return pos;
      seen = clockS;
      if (clockS - reach < first) return pos;
      const v = follow();
      if (!v) return pos;
      const px = mx(v) + dir4.x * off, py = Number(v.y) + dir4.y * off, d = (px - op.x) ** 2 + (py - op.y) ** 2;
      if (d < near) { near = d; pos.x = px; pos.y = py; pos.z = Number(v.z) || 0; }
      return pos;
    };
    const head = { id: `rope:${++ropeSeq}`, alive: true, get x() { return at().x; }, get y() { return at().y; }, get z() { return at().z; } };
    harpoonStop({ id: opId });   // (an earlier one of hers still drawn)
    /** @type {Promise<LiveEntry | null>[]} */
    const made = [];
    nets.set(opId, made);
    /** @type {Promise<LiveEntry | null> | null} */
    let flown = null;
    let turn = 0;
    if (fly) {
      // its `_mainEffect` flown as a shot (the plan's `fly` plays), from over her muzzle to over the point
      const z0 = op.z || 0, z = bodyZ(camRef, op, SPAWN_FRAC[2]) - z0;
      turn = Math.atan2(y - op.y, x - op.x);
      flown = spawn(pb.bundle, name, glider(liftX(camRef, op.x, op.y, z0, z0 + z), op.y, liftX(camRef, x, y, z0, z0 + z), y, dur, z0 + z), { owner: null, buff: false, until: reach + 5, shotEnd: reach }, { hook: op })
        .then((l) => { if (l) bodyTurn(l.inst, /** @type {FxMods} */ (mod).THREE, turn); return l; });
      made.push(flown);
    } else startLine(pb.bundle, name, op, head, maxS, { sMount: 2, eMount: 7 }, { tag: 'harpoon', owner: opId, hook: op });
    const land = () => {
      if (nets.get(opId) !== made) return;   // (stopped before it reached: OnProjectileReached never came)
      if (flown && h.init) {
        const f = flown;
        made.splice(made.indexOf(f), 1);
        f.then((l) => { if (l && live.includes(l)) l.inst.stop(true); });
      }
      for (const n of [...(h.reached || []), h.moving]) {
        const nm = n ? pickName(pb, n) : null;
        if (!nm) continue;
        const moving = n === h.moving;
        // (its own end: 2026-10-23, maintainer arena check 「歌蕾蒂娅 S3 끝에 작살로 끌어온 회오리가 조금 오래 남음」 — FinishMe, gone
        // `_delayToFinish` later, not a plain `until` that only stops emitting)
        made.push(spawn(pb.bundle, nm, moving ? head : { x, y, z: 0 }, { owner: null, buff: false, until: moving ? t0 + maxS : null }, { over: !!fly && moving, hook: op })
          .then((l) => {
            if (l && moving) { if (h.init) bodyTurn(l.inst, /** @type {FxMods} */ (mod).THREE, turn); zoneEnd(l, /** @type {number} */ (l.until), true); }
            return l;
          }));
      }
    };
    if (dur > 0) castsDelayed.push({ t: reach, run: land }); else land();
    return 0;
  }
  /** Her net's effects still drawn (planHarpoon), by her id. @type {Map<unknown, Promise<LiveEntry | null>[]>} */
  const nets = perBattle(new Map());
  /**
   * Her drawn net stops (the sim's 'netStop' { id }: the net on the follow target, however it ended): its line, its reach effects
   * and its moving effect are finished (SnsantSkill2ProjectileEffectBehaviour.OnProjectileStop: FinishMe on each).
   * @param {FxRec} o
   */
  function harpoonStop(o) {
    const made = nets.get(o.id);
    if (!made) return;
    nets.delete(o.id);
    for (const l of elines.values()) if (l.tag === 'harpoon' && l.owner === o.id) l.until = Math.min(l.until, clockS);
    for (const p of made) p.then((l) => { if (l && live.includes(l)) finishMe(l); });
  }
  /**
   * 2026-10-21, official client (이펙트 묶음 D): 凛御银灰 S3's eagle. Each attack of his S3 mode triggers BirdAttack
   * (svash2_s_3[trigger_self]), whose buff svash2_s_3[bird_on_self] fires projectile_chr_svash2_s3_bird_self through
   * `Nodes.Svash2EmitProjectileFixedDirection.Execute`: from him (`_startPositionType` BUFF_OWNER) towards the
   * first enemy of his range_id box (`_GetTargetMountPoint` [추정: the attack's target]) for `emit_count` tiles
   * (none in the blackboard: 3.0) — 10 tiles / s, `_lifeTime` 0.3 s. Its Svash2ProjectileEffectBehaviour (`Init`,
   * `_CreateAlignToProjectileEffect`, `OnProjectileStop`) creates `_effectsAlignToProjectileDirection`
   * svash2_skill_03_trail_02 at the start's foot point, turned along start → target, and finishes it when the projectile
   * stops. [추정: at the sim's strike] 2026-12-14: the bird on another operator (S3's 【协同攻击】, kits/ops/op-svash2.js
   * jointTurn) — BirdAttack_Ally's svash2_s_3[bird_on_target] fires projectile_chr_svash2_s3_bird from that operator
   * (`_startPositionType` BUFF_OWNER), whose `_effectsAlignToProjectileDirectionWhenDirRight` svash2_skill_03_trail_right_01
   * plays when its direction's x > 0, else `_effectsAlignToProjectileDirection` _trail_left_01: the sim's fx 'svashBird'
   * { send: 1, ally, dx, dy } (svashAllyBird).
   */
  /**
   * 2026-10-21, official client (이펙트 묶음 D; upstream #633): a 秘术师's stored attack energies on its body. modes.json
   * `charge` (char_modes.py charge_effects: the ChargableAttackGroup's MultiChargeUberEffectEmitter) — each store (sim fx
   * 'mysticStore', `n` stored now) casts `cast` and keeps `hold[n − 1]` on the unit (深靛: a star at SpecialPoint 1 / 3 / 4,
   * where that energy's projectile leaves from); the next attack cast on a target (the release, `OnCastOnTarget`) finishes
   * them all, as does its leaving. The index is the count before this store: the attack sends ON_SPELL_ON, then `Charge`.
   * 2026-11-06, official client (MergeableChargeUberEffectEmitter, 维伊): stores fill slots (mergeableSlot); a store that
   * merges plays `merged[slot]`, and a store clears the slots from its own up (the merge replaces the energies it took). A
   * real attack's ON_CAST_START casts `release[i]` on each held slot, `mergedRelease[i]` on a merged one
   * (`DealWithChargeCastEffectsOnEvent`, through the group's `CastToTarget`).
   */
  /** @type {Map<unknown, ChargeRec>} */
  const charges = perBattle(new Map());   // unit id → { n: the stores counted, held: [{ slot, p: spawn promise }] }
  /**
   * 2026-11-16, official client (MultiExChargeUberEffectEmitter, 黑键): modes.json `charge.byMode` (char_modes.py
   * ex_charge_effects) — each mode's ExChargeAttack ability has a normal emitter (`hold` / `release`, by the trait's
   * energies n) and an ex one (`exHold` / `exRelease`, by the elite energies e). Held: `hold[i]` for i < n and `exHold[i]` for
   * i < e of the mode now; a mode switch detaches the old mode's ability (ON_DETACHED: all end) and attaches the new one's
   * (ON_ATTACHED recreates its groups below the counts — S3's red stages replace the orange ones). The counts come from the
   * sim: 'mysticStore' (`n` all, `e` the elite ones) and 'mysticHeld' { n, e } — a release (the ex emitter ends its own only
   * at an elite or leader target, `ValidateTarget`), S2's spending (`ConsumeChargeTimes`), S3's turning them elite and back.
   * @param {View} v
   * @param {ChargeRec} rec
   */
  function chargeSync(v, rec) {
    const ch = bindOf(v)?.charge, b = bundleOf(v), id = ownerOf(v), m = unitModeOf(v), mode = ch?.byMode?.[m] || null;
    /** @param {ChargeHeld} h */
    const stop = (h) => h.p.then((l) => { if (l) l.inst.stop(); });
    if (rec.mode !== m) { rec.held.forEach(stop); rec.held = []; rec.mode = m; }
    const want = new Set();
    for (const [part, cnt] of /** @type {[keyof ChargeMode, number][]} */ ([['hold', rec.n], ['exHold', rec.e]])) {
      for (let i = 0; i < Math.min(cnt, mode?.[part]?.length || 0); i++) want.add(`${part}:${i}`);
    }
    rec.held = rec.held.filter((h) => { if (want.has(h.k)) return true; stop(h); return false; });
    const have = new Set(rec.held.map((h) => h.k));
    for (const k of want) {
      if (have.has(k) || !b) continue;
      const [part, i] = k.split(':');
      for (const nm of extracted(v, /** @type {Record<string, string[][]>} */ (mode)[part][Number(i)])) {   // (mode: `want` holds nothing without it)
        rec.held.push({ k, slot: Number(i), p: spawn(b.bundle, nm, v, { owner: id, buff: false, onCaster: true, until: null, tag: 'charge' }, { over: false, facing: efacing(v) }) });
      }
    }
  }
  /**
   * 'mysticStore' / 'mysticHeld' of an operator whose charge is by mode (chargeSync).
   * @param {Ev} e
   * @param {Views} views
   * @param {boolean} store
   */
  function chargeCounts(e, views, store) {
    const o = /** @type {FxRec} */ (e[4]), v = views.get(o.id), ch = bindOf(v)?.charge;
    if (!v || !bundleOf(v) || !ch?.byMode || failed || q() === 'low') return false;
    const id = ownerOf(v), rec = charges.get(id) || /** @type {ChargeRec} */ ({ n: 0, e: 0, mode: null, held: [] });
    rec.e = Math.max(0, Number(o.e) || 0);
    rec.n = Math.max(0, (Number(o.n) || 0) - (store ? rec.e : 0));
    charges.set(id, rec);
    chargeSync(v, rec);
    return true;
  }
  /** @param {Ev} e @param {Views} views */
  function chargeStore(e, views) {
    const o = /** @type {FxRec} */ (e[4]), v = views.get(o.id), b = bundleOf(v), ch = bindOf(v)?.charge;
    if (ch?.byMode) return chargeCounts(e, views, true);
    if (!v || !b || !ch || failed || q() === 'low') return false;
    const n = Math.max(1, Number(o.n) || 1), id = ownerOf(v), size = Number(ch.mergeSize) || 0;
    const { slot, merge } = size > 1 ? mergeableSlot(n, size) : { slot: n - 1, merge: false };
    const cast = extracted(v, ch.cast);
    if (cast.length) play(v, 'attackStart', 0, { names: cast });
    const rec = charges.get(id) || /** @type {ChargeRec} */ ({ n, held: [] });
    rec.n = n;
    const names = extracted(v, (merge ? ch.merged : ch.hold)?.[slot]);
    if (size > 1 && names.length) {
      rec.held = rec.held.filter((h) => { if (h.slot < slot) return true; h.p.then((l) => { if (l) l.inst.stop(); }); return false; });
    }
    for (const nm of names) {
      rec.held.push({ slot, p: spawn(b.bundle, nm, v, { owner: id, buff: false, onCaster: true, until: null, tag: 'charge' }, { over: false, facing: efacing(v) }) });
    }
    charges.set(id, rec);
    return true;
  }
  /** @param {View} v */
  function chargeSwing(v) {
    const ch = bindOf(v)?.charge;
    if (ch?.byMode) {
      // each held group of either emitter casts its `_chargeCastGroups` entry (DealWithChargeCastEffectsOnEvent)
      const rec = charges.get(ownerOf(v)), mode = rec ? ch.byMode[/** @type {number} */ (rec.mode)] : null;
      if (!mode || failed || q() === 'low') return;
      for (const [part, cnt] of /** @type {[keyof ChargeMode, number][]} */ ([['release', /** @type {ChargeRec} */ (rec).n], ['exRelease', /** @type {ChargeRec} */ (rec).e]])) {
        for (let i = 0; i < cnt; i++) {
          const names = extracted(v, mode[part]?.[i]);
          if (names.length) play(v, 'attackStart', 0, { names });
        }
      }
      return;
    }
    const rec = ch?.release ? charges.get(ownerOf(v)) : null;
    if (!rec || failed || q() === 'low') return;
    const mergedTop = Math.floor(rec.n / /** @type {number} */ (/** @type {ChargeBind} */ (ch).mergeSize)) - 1;
    for (const slot of new Set(rec.held.map((h) => h.slot))) {
      const names = extracted(v, (slot <= mergedTop ? /** @type {ChargeBind} */ (ch).mergedRelease : /** @type {ChargeBind} */ (ch).release)?.[slot]);
      if (names.length) play(v, 'attackStart', 0, { names });
    }
  }
  /** @param {View | null | undefined} v */
  function chargeRelease(v) {
    const id = v ? ownerOf(v) : null, rec = id != null ? charges.get(id) : null;
    if (!rec || bindOf(v)?.charge?.byMode) return;   // by mode: the sim's 'mysticHeld' says what stays (chargeSync)
    charges.delete(id);
    for (const h of rec.held) h.p.then((l) => { if (l) l.inst.stop(); });
  }
  const SVASH_BIRD = { bundle: 'svash2', name: 'svash2_skill_03_trail_02', right: 'svash2_skill_03_trail_right_01', left: 'svash2_skill_03_trail_left_01', life: 0.3 };
  /**
   * His bird's trail: from `from` (him, or the operator his bird is on) along `dir`, for the projectile's life.
   * @param {View} src @param {View} from @param {{ x: number, y: number }} dir @param {string} name
   */
  function svashTrail(src, from, dir, name) {
    const b = src?._fxSkillOn && skillIdx(src) === 2 ? pickOf(src, SVASH_BIRD.bundle) : null;
    const n = pickName(b, name), d = Math.hypot(dir.x, dir.y);
    if (!n || !(d > 1e-6)) return false;
    const t0 = clockS;
    spawn(/** @type {FxBundle} */ (b).bundle, n, from, { owner: ownerOf(src), buff: false, tag: 'svashBird' }, { over: false, dir: { x: dir.x / d, y: dir.y / d }, hook: src }).then((l) => {
      if (!l) return;
      l.until = Math.max(clockS, t0 + SVASH_BIRD.life);
      const fin = Number(l.inst.def?.finish);
      l.finishAt = l.until + (fin > 0 ? fin : 0);
    });
    return true;
  }
  /** @param {View} src @param {View | null | undefined} tgt */
  function svashBird(src, tgt) {
    if (tgt) svashTrail(src, src, { x: mx(tgt) - mx(src), y: tgt.y - src.y }, SVASH_BIRD.name);
  }
  /** fx 'svashBird' { send: 1, id: him, ally, dx, dy }: the bird leaving the operator it is on. @param {Ev} e @param {Views} views */
  function svashAllyBird(e, views) {
    const o = /** @type {FxRec} */ (e[4]), src = views.get(o.id), from = views.get(o.ally);
    if (!src || !from || failed || q() === 'low') return false;
    const dir = { x: Number(o.dx) || 0, y: Number(o.dy) || 0 };
    return svashTrail(src, from, dir, dir.x > 0 ? SVASH_BIRD.right : SVASH_BIRD.left);
  }
  // officialKitFx `slot` plays: `${operator}|${slot}` → { name, l: its live entry once loaded, done: loading finished }
  /** @type {Map<string, { name: string, l: LiveEntry | null, done: boolean }>} */
  const slots = perBattle(new Map());
  // (2026-10-21) officialKitFx 'unit' plays with an `end`: unit id → [{ bundle, name }] played where it stands at its 'die'
  // (a buff template's ON_OWNER_FINISH CreateEffect: 圣聆初雪's frozen protection point thawing, sbell2_tile_defrost)
  /** @type {Map<unknown, { bundle: string, name: string, by: unknown }[]>} */
  const unitEnds = perBattle(new Map());
  /**
   * @param {View | null | undefined} v
   * @param {unknown} id
   */
  function unitEndFx(id, v) {
    const l = unitEnds.get(id);
    if (!l) return;
    unitEnds.delete(id);
    if (!v || failed || q() === 'low') return;
    for (const x of l) spawn(x.bundle, x.name, { x: v.x, y: v.y, z: v.z || 0 }, { owner: null, buff: false, tag: 'unitEnd' }, { over: false, facing: efacing(v), hook: lastViews?.get(x.by) ?? null });
  }
  /**
   * (2026-12-26) A kit plan's `held` play: the buff `key` the operator `op` has on exactly the units `ids` now — a unit new in
   * the list gets the buff's effect, one no longer in it loses it (Entity.RemoveBuffEffect: endBuffFx), the others keep theirs
   * running; all end with the skill (stopBuffs, dropHeld).
   * @param {View} op @param {string} bundle @param {string} name @param {string} key
   * @param {unknown[]} ids @param {Views} views
   */
  function heldPlay(op, bundle, name, key, ids, views) {
    const held = op._fxHeld ||= new Map(), was = held.get(key);
    /** @type {Map<unknown, HeldRec>} */
    const now = new Map();
    for (const id of ids) {
      const t = views.get(id);
      if (!t) continue;
      const kept = was?.get(id);
      if (kept) { now.set(id, kept); continue; }
      /** @type {HeldRec} */
      const rec = { l: null, over: false };
      now.set(id, rec);
      spawn(bundle, name, t, { owner: ownerOf(op), buff: true, until: null, on: ownerOf(t) }, { hook: op }).then((l) => {
        if (l && rec.over) l.inst.stop(); else rec.l = l;
      });
    }
    for (const [id, rec] of was || []) if (!now.has(id)) { rec.over = true; if (rec.l) endBuffFx(rec.l, true); }
    held.set(key, now);
  }
  /** A skill of `v` starts or ends: its `held` plays are over (the live ones end with stopBuffs), one still loading is not drawn. @param {View} v */
  function dropHeld(v) {
    for (const m of v._fxHeld?.values() || []) for (const rec of m.values()) rec.over = true;
    v._fxHeld = null;
  }
  /**
   * End the effect held in `key` (and one still loading there).
   * @param {string} key
   * @param {boolean} [now]
   */
  function endSlot(key, now = false) {
    const s = slots.get(key);
    if (!s) return;
    slots.delete(key);
    if (s.l) s.l.inst.stop(now);
  }
  /**
   * (2026-11-10, official client RangeLineEffectHandler._RenderLine) a range's edge lines: one effect `name` per loop of the
   * outline of `cells` (render/fx/edges.js rangeEdges), at world zero, each of its LineRenderers through the loop's corners
   * (FxInstance.setPath) `EDGE_Z` over the ground — `_lineOffsetToMapCenter` z −0.1 with `_heightOffset` 0.4 against the
   * default highland offset −0.4 (`get_defaultHighlandOffset`: −highlandHeight). A later call moves the loops it keeps, makes
   * the new ones and ends the rest (the client adds effects up to the loop count, finishes the extra ones, then sets every
   * line). Held as the operator's (`onCaster`): they end as he leaves — and with `skill` (2026-11-16) as his skill ends
   * (stopBuffs: 予愿安洁莉娜 S3's, its ability detached). false when there is nothing to draw.
   */
  const EDGE_Z = 0.1;
  /** @type {Map<string, EdgeSet>} */
  const edgeSets = perBattle(new Map());   // slot → { name, ls: [{ l, pts, done }] }
  /**
   * @param {string} bundle
   * @param {string} slot
   * @param {string} name
   * @param {unknown} cells
   * @param {unknown} opId
   * @param {boolean} [skill]
   */
  function edgeLines(slot, bundle, name, cells, opId, skill = false) {
    /** @type {EdgeSet | null | undefined} */
    let rec = edgeSets.get(slot);
    if (rec && rec.name !== name) { for (const it of rec.ls) it.l?.inst.stop(); rec = null; }
    if (!rec) edgeSets.set(slot, (rec = { name, ls: [] }));
    // a line its owner's leaving ended is made again
    rec.ls = rec.ls.filter((it) => (it.l ? !it.l.inst.stopping && live.includes(it.l) : !it.done));
    const loops = rangeEdges(cells);
    /** @type {EdgeLoop[]} */
    const keep = [];
    loops.forEach((loop, i) => {
      const pts = loop.map(([cx, cy]) => ({ x: cx, y: cy, z: EDGE_Z }));
      const it = rec.ls[i];
      if (it) { it.pts = pts; it.l?.inst.setPath?.(pts); keep.push(it); return; }
      const one = /** @type {EdgeLoop} */ ({ l: null, pts, done: false });
      keep.push(one);
      spawn(bundle, name, { x: pts[0].x, y: pts[0].y, z: 0 }, { owner: opId, buff: skill, onCaster: true, until: null, tag: 'slot' }, { over: false }).then((l) => {
        one.done = true;
        if (!l) return;
        if (edgeSets.get(slot) === rec && rec.ls.includes(one)) { one.l = l; l.inst.setPath?.(one.pts); } else l.inst.stop();
      });
    });
    for (const it of rec.ls.slice(loops.length)) { if (it.l) it.l.inst.stop(); else it.done = true; }
    rec.ls = keep;
    return loops.length > 0;
  }
  /**
   * (2026-11-19, official client Thorn2S3Renderer._SetLineRenderer) effect `name`'s LineRenderers through the ground points
   * `pts` [[x, y]…] at height `z` (FxInstance.setPath; `loop`: back to the first — LineRenderer.loop), made `after` s from now
   * and finished `life` s after that (zoneEnd: the prefab's `_delayToFinish` later). Set once: they follow nothing. false when
   * there is no segment to draw.
   * @param {string} bundle
   * @param {string} name
   * @param {unknown} pts
   * @param {boolean} loop
   * @param {number} z
   * @param {number} after
   * @param {number} life
   * @param {View | null | undefined} hook
   */
  function pathLine(bundle, name, pts, loop, z, after, life, hook) {
    const ps = (Array.isArray(pts) ? pts : []).filter((p) => Array.isArray(p)).map(([x, y]) => ({ x: Number(x) || 0, y: Number(y) || 0, z }));
    if (ps.length < 2) return false;
    if (loop && ps.length > 2) ps.push({ ...ps[0] });
    const go = () => {
      const until = clockS + life;
      // (2026-11-26) pinned as zoneFx's areas: the zone's own line ends at `until`, never by the live caps
      spawn(bundle, name, { ...ps[0] }, { owner: null, buff: false, until, pinned: true }, { over: false, hook }).then((l) => {
        if (!l) return;
        l.inst.setPath?.(ps);
        zoneEnd(l, until, true);
      });
    };
    if (after > 0) castsDelayed.push({ t: clockS + after, run: go }); else go();
    return true;
  }
  /**
   * Line effects and points a `bend` play holds for the operator's skill (kitofficial.js): `${opId}|bend|${slot}` → the effect
   * and where it goes.
   * @type {Map<string, { name: string, op: unknown, slot: string, l: LiveEntry | null, at: { x: number, y: number, z: number }, pts: { x: number, y: number, z: number }[] }>}
   */
  const bends = perBattle(new Map());
  /** A plan's `bend` plays leave out a turn an earlier one held: its effect finishes. @param {unknown} opId @param {import('./fx/kitofficial.js').KitPlay[]} plays */
  function bendTrim(opId, plays) {
    if (!bends.size || !plays.some((p) => p.bend && p.life === 'skill')) return;
    for (const [k, b] of bends) if (b.op === opId && !plays.some((p) => p.bend && p.slot === b.slot)) { bends.delete(k); b.l?.inst.stop(); }
  }
  /**
   * One `bend` play (kitofficial.js; client AbstractLineEffectEmitter: made at world points, cleared at once — FinishMe
   * (immediately) — as the cast that emitted it ends). Held ones move to a later plan's points (`_effectReuse`).
   * @param {string} bundle @param {string} name @param {import('./fx/kitofficial.js').KitPlay} p @param {View} op @param {unknown} opId
   */
  function bendPlay(bundle, name, p, op, opId) {
    let from = null;
    try { from = shotFrom(op); } catch { /* no camera yet: over its feet */ }
    const muzzle = from && [from.x, from.y, from.z].every(Number.isFinite) ? from : { x: op.x, y: op.y, z: (op.z || 0) + 0.5 };
    const pts = /** @type {([number, number, number | null] | null)[]} */ (p.bend).map((q) => (q ? { x: Number(q[0]) || 0, y: Number(q[1]) || 0, z: q[2] == null ? muzzle.z : Number(q[2]) || 0 } : { x: muzzle.x, y: muzzle.y, z: muzzle.z }));
    const keep = p.life === 'skill', key = `${opId}|bend|${p.slot}`, had = keep ? bends.get(key) : null;
    if (had && had.name === name && (!had.l || (!had.l.inst.stopping && live.includes(had.l)))) {
      had.pts = pts;
      Object.assign(had.at, pts[0]);
      if (pts.length > 1) had.l?.inst.setPath?.(pts);
      return;
    }
    const rec = { name, op: opId, slot: p.slot, l: /** @type {LiveEntry | null} */ (null), at: { ...pts[0] }, pts };
    if (keep) bends.set(key, rec);
    const cast = op._fxCast;
    const entry = keep ? { owner: opId, buff: false, onCaster: true, until: null, tag: 'bend' }
      : { owner: opId, buff: false, onCaster: true, until: cast?.end != null && cast.end > clockS ? cast.end : clockS + BEND_S, tag: 'bend' };
    spawn(bundle, name, rec.at, entry, { over: true, hook: op, ...(p.dir === 'face' ? { dir: unitFaceTo(op, false) } : null) }).then((l) => {
      if (!l) return;
      if (keep && bends.get(key) !== rec) { l.inst.stop(true); return; }
      rec.l = l;
      if (rec.pts.length > 1) l.inst.setPath?.(rec.pts);
    });
  }
  const BEND_S = 1;   // … with no known end of the attack (no model yet): past the line clips (0.9 s)
  /** The bends of operator `opId` end at once: its attack's or its skill's end (`held`). @param {unknown} opId @param {boolean} held */
  function bendEnd(opId, held) {
    if (held) for (const [k, b] of bends) if (b.op === opId) { bends.delete(k); b.l?.inst.stop(true); }
    if (!held) for (const l of live) if (l.tag === 'bend' && l.owner === opId && l.until != null) l.inst.stop(true);
  }
  const orbitAt = { x: 0, y: 0, z: 0 };   // an orbiter's centre (bodyPoint), read at once
  /**
   * A point circling unit `v` (a projectile's `_projectileAroundRadius` `r` tiles at `_aroundSpeed` `spd` °/s) at its body
   * height, alive while it is. With `phase` (°) the circle is the unit's own, shared by its orbiters; `ang` (°): where it is
   * now, `dr` the tiles/s its radius moves from `r` to `r1` (the sim's circle: 魔王's motes).
   * @param {View} v
   * @param {{ r: number, spd: number, phase?: number | null, ang?: number, r1?: number, dr?: number }} orbit
   */
  function orbiter(v, { r: r0, spd, phase, ang: a0, r1, dr }) {
    const t0 = phase != null ? (v._fxOrbitT0 ??= clockS) : clockS, w = (spd * Math.PI) / 180, p0 = ((Number(a0 ?? phase) || 0) * Math.PI) / 180;
    const ang = () => w * (clockS - t0) + p0;
    const rad = () => (!dr || r1 == null ? r0 : dr > 0 ? Math.min(r1, r0 + dr * (clockS - t0)) : Math.max(r1, r0 + dr * (clockS - t0)));
    return {
      // round its middle drawn on the model (fx/camera.js liftX)
      get x() { return (camRef ? bodyPoint(camRef, v, SPAWN_FRAC[2], v.x, orbitAt).x : v.x) + rad() * Math.cos(ang()); },
      get y() { return v.y + rad() * Math.sin(ang()); },
      get z() { return camRef ? bodyZ(camRef, v, SPAWN_FRAC[2]) : (v.z || 0) + 0.5; }, get alive() { return v.alive !== false && !v.remove; },
    };
  }
  // ---- 驭械术师 drones (2026-10-16, 이펙트 연결 전수 묶음 3, docs/rules/fx.md 「驭械术师 드론」) -------------------------------------
  // modes.json `funnels[mode]` (char_modes.py funnel_entries): client FunnelEffectEmitter.OnEvent — the idle
  // loops while the mode is attached (its `back` copy while she faces back: the SwitchableBackEffect swap, stepBackSwitches),
  // paused from the attack's cast start with its `hide` effect (`off`: hidden too) and resumed with its `show` effect at the
  // attack's finish (`wait`: when the drone's projectile ends); a Default mode without emitters keeps its drone buff's look
  // (`idle` alone). Each attack also flies a drone's projectile (`trail` from its mount point `from`, `hit` on arrival) —
  // the sim's one 'atk' of a 驭械术师 stands for her shot and the drone's. The hide at the 'atk' (2026-10-21, official client):
  // the drone's ON_CAST_START is its own ability's, which her attack casts from its DoCastOnTargets — after her shot, at
  // her strike (MultiFunnelsNormalAttack / MultiFunnelRemoteAttack: RangedAttack.DoCastOnTargets,
  // then CastToTarget of each active `_funnelActions`). [추정: the show 0.2 s after the shot unless `wait` (no drone with a
  // hide lacks it today); a projectile without `speed` at 10 tiles / s]
  // An `attach` projectile does not fly (AttachToTarget): it hits at once and ends `delay` s later (荒芜拉普兰德's normal
  // attack: her drone comes back 0.5 s after its bite). A `lock` one stays on its target (耶拉 / 洛洛 S2, 荒芜拉普兰德 S1 / S2):
  // its drone hides once, every attack on that target is a hit only, and it comes back when the target is gone (droneLock);
  // its hits end with it (`_clearHitEffectOnStop`). Each hit takes the next of `seq` (`overSeq` while 洛洛 overloads: the
  // kit plan's skillFlag 'overDrones').
  /**
   * @param {View | null | undefined} v
   * @param {number} n
   */
  const funnelsOf = (v, n) => { const f = bindOf(v)?.funnels?.[n]; return Array.isArray(f) ? f : []; };
  /** @param {View} v */
  const funnelMode = (v) => { const m = v._fxSkillOn ? modeNow(v) : 0; return Number.isInteger(m) && m >= 0 ? m : 0; };
  /**
   * Whether `list` are 荒芜拉普兰德's drones shown idle (her Default / S1 modes; S2's have no idle look).
   * @param {View} v
   * @param {Funnel[]} list
   */
  const wolfPair = (v, list) => fxBundleOf(v.info?.spine || v.info?.defId) === 'whitw2' && list.some((x) => x.idle?.length);
  /** How many of a mode's drones act: 荒芜拉普兰德's 1 + S1's passive 浮游单元+1 + 头狼 stage 3 (the sim's profile.hits); every one
   * otherwise. (2026-10-21, official client) the client's MultiFunnelsNormalAttack.UpdateActiveCntIfAdded: min(the
   * `_funnelActions` count, 1 + blackboard `cnt` (M0_1 / S1 attack@cnt 0) + MultiFunnelExtraActiveCntAbility's count by ability
   * name) — AddFunnelAbilityActiveCnt +1 from whitw2_s1[passive] (M0 / M1) and whitw2_t[extra_ability]'s third trigger (M0–M2,
   * WolvesDispersed).
   * @param {View} v
   * @param {Funnel[]} list
   */
  function funnelCount(v, list) {
    if (!wolfPair(v, list)) return list.length;
    return Math.min(list.length, 1 + (skillIdx(v) === 0 ? 1 : 0) + ((/** @type {number} */ (v._fxAlpha) | 0) >= 3 ? 1 : 0));
  }
  /**
   * Start the idle drones of `v`'s mode now (after its deploy, a skill's on / off, a count change); `force` restarts them.
   * @param {View} v
   */
  function droneIdle(v, force = false) {
    const b = bundleOf(v), id = ownerOf(v);
    if (!b || failed || q() === 'low') return;
    const n = funnelMode(v), list = funnelsOf(v, n), k = funnelCount(v, list), key = `${n}|${k}`;
    if (!force && v._fxDrone?.key === key) return;
    for (const l of live) if (l.tag === 'drone' && l.owner === id) { l.inst.stop(true); if (l.backSw?.entry) l.backSw.entry.inst.stop(true); }
    const rec = /** @type {DroneRec} */ ({ key, n, k, ls: list.map(() => []), locks: new Map(), seq: new Map() });
    v._fxDrone = rec;
    list.slice(0, k).forEach((x, j) => (x.idle || []).forEach((name, m) => {
      if (!b.prefabs.includes(name)) return;
      spawn(b.bundle, name, v, { owner: id, buff: false, onCaster: true, until: null, tag: 'drone', pinned: true }, { over: false, facing: efacing(v) }).then((l) => {
        if (!l) return;
        if (v._fxDrone !== rec) { l.inst.stop(true); return; }
        const back = x.back?.[m];
        if (back && !l.backSw) l.backSw = { name: back, bundle: b.bundle, unit: v, on: false, entry: null, test: faceBack };
        rec.ls[j].push(l);
      });
    }));
  }
  /**
   * Pause (`on`) or resume drone `j`'s idle loops (and their back copies). Paused is hidden too (2026-10-21, user report 「쉐라 S2
   * 드론이 그녀에게 그림처럼 고정」): the client's pause (`ParticleEffect.OnPausedUpdated`) switches off the
   * GameObject of the effect's main particle system, and every drone idle prefab (耶拉 F / B / default, 洛洛, 至简, 荒芜拉普兰德)
   * draws all it has under that node (`mainPs` 2 `fixed` / 4 `wolf (1)`) — as `_setActiveFalseWhenPause` (`off`) does
   * with the whole effect; ours froze 耶拉's on her (`off` unset) while the lock's hit effect flew her drone at the target.
   * @param {DroneRec} rec
   * @param {number} j
   * @param {boolean} on
   */
  function holdDrone(rec, j, on) {
    for (const l of rec.ls[j] || []) {
      for (const x of [l, l.backSw?.entry]) {
        if (!x || x.inst.stopping) continue;
        x.held = on;
        x.offHeld = on;
        x.inst.object.visible = !on && !(x === l && l.hidden);
      }
    }
  }
  /**
   * 2026-10-21 (user report: 쉐라 S2's second drone stayed on her): the operators whose kit sends each locked drone's hit
   * ('fx' 'drone' at its target) — their lock drones follow those events, one per drone (the client's Funnel_0 / Funnel_1
   * lock a target each, `_alwaysIncludeTarget`: both on a lone enemy), not her body's attacks, which locked one drone only.
   * 2026-12-14: every operator with a lock drone in any mode (modes.json `funnels` … `lock`, char_modes.py funnel_entries),
   * read from the data instead of a hand list, which had missed 卡达 S2's (her drone drew at her attacks, not at its own hits):
   * 耶拉 / 洛洛 S2, 澄闪's three skills (under S3 she does not attack at all), 荒芜拉普兰德 S1 / S2 (her S3's are the wolves,
   * wolvesOn), 卡达 S2 — each kit's drone hits ('drone') and lets go ('droneBack', droneBackFx).
   * @param {View | null | undefined} v
   */
  const lockByFx = (v) => (bindOf(v)?.funnels || []).some((l) => Array.isArray(l) && l.some((f) => f?.lock));
  /**
   * An attack of `src` on `tgt` in `mode`: its drones' hide / shot / hit / show. `only`: 'lock' — the lock drones (a kit's
   * 'drone' event), 'free' — the others (her attack, when lockByFx).
   * @param {View} src
   * @param {View | null | undefined} tgt
   * @param {number} mode
   * @param {'lock' | 'free' | null} [only]
   */
  function droneShot(src, tgt, mode, only = null) {
    if (!tgt || failed) return;
    const b = bundleOf(src), id = ownerOf(src), tid = ownerOf(tgt);
    const n = Number.isInteger(mode) && mode >= 0 ? mode : funnelMode(src), list = funnelsOf(src, n);
    const shots = list.map((x, j) => /** @type {[Funnel, number]} */ ([x, j])).filter(([x]) => x.proj && (!only || (only === 'lock') === !!x.lock));
    if (!b || !shots.length) return;
    const k = Math.min(shots.length, funnelCount(src, list));
    // the hits of one moment take the next drones (耶拉 S2's two locks, 荒芜拉普兰德 S1 / S2's); her normal attack strikes with
    // every active drone at once (the sim's `hits`)
    const at = src._fxDroneAt?.t === clockS ? src._fxDroneAt : (src._fxDroneAt = { t: clockS, i: 0, used: new Set() });
    const count = only !== 'lock' && wolfPair(src, list) ? k : 1;
    const rec = src._fxDrone?.n === n ? src._fxDrone : null;
    /** @param {string} nm */
    const has = (nm) => b.prefabs.includes(nm);
    for (let c = 0; c < count; c++) {
      let [x, j] = shots[at.i++ % k];
      if (x.lock && rec) {
        // a lock: the drone already on this target, else a free one, else the next (not one this moment took already)
        const free = shots.slice(0, k).filter(([, i]) => !at.used.has(i));
        const pick = free.find(([, i]) => rec.locks.get(i)?.tid === tid) || free.find(([, i]) => !rec.locks.has(i));
        if (pick) [x, j] = pick;
      }
      at.used.add(j);
      const from = droneFrom(src, x.from), to = shotTo(tgt);
      const dur = x.attach ? 0 : Math.hypot(to.x - from.x, to.y - from.y) / (/** @type {number} */ (x.speed) > 0 ? /** @type {number} */ (x.speed) : 10);
      const idleNow = rec && j < rec.k && x.idle?.length;   // a drone of the mode now, shown idle
      const held = x.lock && rec?.locks.get(j)?.tid === tid;
      if (x.lock && rec && !held) droneLock(src, rec, x, j, tgt, tid, idleNow);
      else if (!x.lock && idleNow) {
        for (const nm of (x.hide || []).filter(has)) spawn(b.bundle, nm, src, { owner: null, buff: false, on: id }, { over: false, facing: efacing(src), hook: src });
        holdDrone(rec, j, true);
        const back = x.attach ? Number(x.delay) || 0 : x.wait ? dur : 0.2;
        castsDelayed.push({ t: clockS + back, run: () => { if (src._fxDrone === rec) droneBack(src, rec, x, j); } });
      }
      const trail = !x.attach && (x.trail || []).find(has);
      if (trail) {
        spawn(b.bundle, trail, glider(from.x, from.y, to.x, to.y, dur, from.z), { owner: null, buff: false, until: clockS + dur + 5, shotEnd: clockS + dur }, { hook: src })
          .then((l) => { if (l) bodyTurn(l.inst, /** @type {FxMods} */ (mod).THREE, Math.atan2(to.y - from.y, to.x - from.x)); });
      }
      const groups = (src._fxSkillFlags?.has('overDrones') && x.overSeq) || x.seq;
      const g = groups ? (rec?.seq.get(j) ?? 0) % groups.length : 0;
      if (groups && rec) rec.seq.set(j, g + 1);
      if (x.lock && rec) src._fxDroneHit = { t: clockS, j, g, tid };   // the hit a blast of this moment comes from (droneBlastFx)
      const hits = [...(x.hit || []), ...(groups ? groups[g] : [])].filter(has);
      // a lock's hits are its projectile's: ended with it (its target's 'die', the skill's end: stopBuffs, a re-lock)
      const entry = x.lock ? { owner: id, buff: true, on: tid, tag: `droneHit:${j}`, until: null } : { owner: null, buff: false };
      const hit = () => { if (tgt.alive !== false && !tgt.remove) for (const nm of hits) spawn(b.bundle, nm, tgt, entry, { hook: src }); };
      if (hits.length) { if (dur > 0) castsDelayed.push({ t: clockS + dur, run: hit }); else hit(); }
    }
  }
  /**
   * A kit's locked-drone hit ('fx' 'drone' [x, y] at its target, lockByFx): the next lock drone of this moment on the enemy there.
   * @param {Ev} e
   * @param {Views} views
   */
  function lockDroneFx(e, views) {
    const src = views.get(/** @type {FxRec} */ (e[4]).id);
    if (!src || !lockByFx(src) || !src._fxSkillOn || !bundleOf(src) || !funnelsOf(src, modeNow(src)).some((f) => f.lock)) return false;
    const x = Number(e[2]), y = Number(e[3]);
    let tgt = null, best = 0.6;
    for (const v of views.values()) {
      if (v?.info?.side !== 'enemy' || v.alive === false || v.remove) continue;
      const d = Math.hypot(Number(v.x) - x, Number(v.y) - y);
      if (d < best) { best = d; tgt = v; }
    }
    if (!tgt) return false;
    ownFx.add(e);
    droneShot(src, tgt, modeNow(src), 'lock');
    return true;
  }
  /**
   * A drone let go of a target that still stands ('fx' 'droneBack', `tid` the target: 荒芜拉普兰德 S1's once it walks; every
   * lock kit's once it cannot be targeted — 耶拉 / 洛洛 / 卡达 S2, 澄闪 — the client stops its projectile,
   * MultiFunnelHitBehaviour.StopProjectile): one drone locked on it comes back.
   * @param {Ev} e
   * @param {Views} views
   */
  function droneBackFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]), src = views.get(o.id), rec = src?._fxDrone;
    ownFx.add(e);
    if (!src || !rec) return;
    const tgt = views.get(/** @type {number} */ (o.tid)), tid = tgt && ownerOf(tgt);
    for (const [j, lk] of rec.locks) if (lk.tid === tid) { const x = funnelsOf(src, rec.n)[j]; if (x) droneBack(src, rec, x, j); return; }
  }
  /**
   * 2026-11-29: 澄闪 T1 信标的愤怒's blast ('fx' 'explode' `skill` 'gdglow:blast' at the drone's target, right after its hit) —
   * official client: the skill funnel's GdglowHitBehaviour emits _projectileKeys[i] (…_s12_3–6 under S1 / S2, …_s3_4–7 under
   * S3), its index moving on with each hit from 0 as the hit sequence does, so the blast's look is that hit's slot; the boom
   * projectile's EffectBehaviour `_effectsToTargetWhenStart` plays gdglow_token_exp_<slot> and gdglow_token_explosion_01 on
   * the target, and the drone comes back to her (the kit frees its lock).
   * @param {Ev} e
   * @param {Views} views
   */
  function droneBlastFx(e, views) {
    const src = views.get(/** @type {FxRec} */ (e[4]).id), b = src ? bundleOf(src) : null;
    if (!src || !b || failed || fxBundleOf(src.info?.spine || src.info?.defId) !== 'gdglow') return false;
    const last = src._fxDroneHit?.t === clockS ? src._fxDroneHit : null;
    const rec = src._fxDrone;
    const tgt = last ? [...views.values()].find((v) => ownerOf(v) === last.tid) : null;
    if (!last || !tgt) return false;
    const exp = ['gdglow_token_exp_L_01', 'gdglow_token_exp_L_02', 'gdglow_token_exp_R_01', 'gdglow_token_exp_R_02'][last.g % 4];
    for (const nm of [exp, 'gdglow_token_explosion_01']) if (b.prefabs.includes(nm)) spawn(b.bundle, nm, tgt, { owner: null, buff: false }, { hook: src });
    const x = rec ? funnelsOf(src, rec.n)[last.j] : null;
    if (rec && x) droneBack(src, rec, x, last.j);
    ownFx.add(e);
    return true;
  }
  /**
   * Drone `j` locks `tgt`: the one it held comes back first; it hides once and comes back when `tgt` is gone.
   * @param {View} src
   * @param {View} tgt
   * @param {DroneRec} rec
   * @param {Funnel} x
   * @param {number} j
   * @param {unknown} tid
   * @param {unknown} idleNow
   */
  function droneLock(src, rec, x, j, tgt, tid, idleNow) {
    const b = /** @type {FxBundle} */ (bundleOf(src)), id = ownerOf(src);   // (droneShot checked it)
    if (rec.locks.has(j)) droneBack(src, rec, x, j);
    const lk = { tid };
    rec.locks.set(j, lk);
    if (idleNow) {
      for (const nm of (x.hide || []).filter((s) => b.prefabs.includes(s))) spawn(b.bundle, nm, src, { owner: null, buff: false, on: id }, { over: false, facing: efacing(src), hook: src });
      holdDrone(rec, j, true);
    }
    const watch = () => {
      if (src._fxDrone !== rec || rec.locks.get(j) !== lk) return;
      if (tgt.alive === false || tgt.remove) droneBack(src, rec, x, j);
      else castsDelayed.push({ t: clockS + 0.1, run: watch });
    };
    castsDelayed.push({ t: clockS + 0.1, run: watch });
  }
  /**
   * Drone `j` comes back: its lock (and that lock's hits) ends, its idle loops resume with its `show` effect.
   * @param {View} src
   * @param {DroneRec} rec
   * @param {Funnel} x
   * @param {number} j
   */
  function droneBack(src, rec, x, j) {
    const b = bundleOf(src), id = ownerOf(src);
    if (rec.locks.delete(j)) for (const l of live) if (l.tag === `droneHit:${j}` && l.owner === id) l.inst.stop();
    if (!(j < rec.k && x.idle?.length) || !b) return;
    holdDrone(rec, j, false);
    for (const nm of (x.show || []).filter((s) => b.prefabs.includes(s))) spawn(b.bundle, nm, src, { owner: null, buff: false, on: id }, { over: false, facing: efacing(src), hook: src });
  }
  /**
   * Where a drone's projectile leaves (its ability's `_mountPointType`: the drone's special point), else her muzzle.
   * @param {View} src
   * @param {number | undefined} mp
   */
  function droneFrom(src, mp) {
    const key = Number.isInteger(mp) ? pointKey(mountSpawn({ type: mp })) : null;
    const p = (key && specialPoint(src, shotAt, key)) || specialPoint(src, shotAt, 'muzzle');
    return onModel(src, p || bodyPoint(camRef, src, SHOT_HEIGHT.launch, mx(src)));
  }

  // ---- 伺夜's wolf pack (2026-10-16, 이펙트 연결 전수 묶음 3, docs/rules/fx.md 「伺夜 늑대 무리」) ---------------------------------
  // The token prefab token_10028_vigil_wolf (pkgrps/btl_pfb_tokens_0) and its buff templates draw the pack's other wolves as
  // effects beside the model: vigil_wolf_t_1_enhance[holder] — the first extra wolf vigil_token_sub_start_1, the second _2
  // (INFINITY); a lost one (vigil_wolf_t_1[listener] ON_TAKE_DAMAGE / 41) vigil_token_sub_die_2 or _1; the last one
  // (ON_BEFORE_TRY_SET_HP_ZERO) vigil_token_die and its Recharge mode (vigil_wolf_t_1[trigger] vigil_token_ghost) — the
  // sim's 战术点形态 — until it stands again; [block_cnt] vigil_token_buff_1–4 on its head / body /
  // hands (SPECIAL_0–3) while it stands. Its bite (vigil_wolf_hit_effect): _hit_1 / _2 / _3 by its extra wolves, _extra with
  // 伺夜 S2's gift (vigil_wolf_s_2: vigil_token_skill_02_hint at the cast, _ready until that bite); the extra wolves' cast
  // (_vigilWolfCastEffects) vigil_token_sub_attack_1 / _2; S1 ③'s heal and S2's (at the gifted bite: vigil_wolf_s_2
  // ON_ABILITY_CAST_ON_TARGET) vigil_token_heal. The count comes with the sim's 'summon' / 'revive' / 'wolfShadow' /
  // 'wolfShadowLost' / 'wolfCount' (a board piece's first, 2026-10-21) (`wolves` / `n`); its 战术点 ghost stays at the tile it
  // fell on until it comes back or 'wolfTacEnd' (伺夜 left: the Recharge mode leaves with the token) — 40 s at most otherwise.
  // Its switch cast vigil_wolf_switch (token prefab Modes/Recharge/Body/Talents/1 `_castEffects` ON_CAST_START) plays
  // vigil_token_start as the cast starts: the sim's 'wolfSwitch' — at each deployment, and 1 s before a return stands
  // (2026-12-08; it used to play at the return's deploy only). A deployment's extra wolves and decorations are its combat
  // mode's (Modes/Default/Body/Talents/1: vigil_wolf_t_1[block_cnt], vigil_wolf_t_1_enhance[born] → [holder]), made as that
  // switch ends — the event's `stand` s later (`standAt`, packStand; 2026-12-13); a return stands at its deploy
  const PACK = 'token_10028_vigil_wolf', PACK_FX = 'vigil';
  /** @param {View | Anchor | null | undefined} v */
  const isPack = (v) => !!(v?.info && (v.info.defId === PACK || v.info.spine === PACK));
  const packOn = () => !!(index?.bundles?.[PACK_FX]?.includes('vigil_token_sub_start_1') && q() !== 'low' && !failed);
  /** @type {Map<unknown, PackRec>} */
  const packs = perBattle(new Map());   // wolf id → { n, subs: [live|null, live|null], ghost, ready }
  /**
   * @param {unknown} id
   * @returns {PackRec}
   */
  const packOf = (id) => { let p = packs.get(id); if (!p) packs.set(id, (p = { n: 2, subs: [null, null], ghost: null, ready: null })); return p; };
  /**
   * `facing`: for a point `at` (no view), the wolf's facing (2026-10-21: vigil_token_die is FLIP_TWO_SIDE). `hook` (2026-11-17):
   * the wolf that makes it — `at` when that is the wolf; a skin of the wolf token (伺夜 `epoque#27`'s) turns its vigil_token_*.
   */
  /** @param {string} name @param {View | Anchor} at @param {Partial<LiveEntry>} entry @param {1 | -1} [facing] @param {View | null} [hook] */
  function packFx(name, at, entry, facing = at?.info ? efacing(/** @type {View} */ (at)) : 1, hook = isPack(at) ? /** @type {View} */ (at) : null) {
    return index?.bundles?.[PACK_FX]?.includes(name) ? spawn(PACK_FX, name, at, entry, { over: false, facing, hook }) : Promise.resolve(null);
  }
  /**
   * Its extra wolves for `n` wolves now (the standing view `v`); `lost`: the one gone plays its sub_die.
   * @param {View} v
   * @param {unknown} id
   * @param {number} n
   * @param {boolean} lost
   */
  function packSubs(id, v, n, lost) {
    const p = packOf(id), want = Math.max(0, Math.min(2, n - 1)), off = /** @type {number} */ (p.standAt) > clockS;   // (off: still switching)
    for (let k = 1; k >= 0; k--) {
      const on = k < want;
      if (!on && p.subs[k]) {
        /** @type {Promise<LiveEntry | null>} */ (p.subs[k]).then((l) => l?.inst.stop());
        p.subs[k] = null;
        if (lost && v) packFx(`vigil_token_sub_die_${k + 1}`, v, { owner: null, buff: false });
      }
      if (on && !p.subs[k] && v && !off) {
        p.subsT = clockS;
        p.subs[k] = packFx(`vigil_token_sub_start_${k + 1}`, v, { owner: id, buff: false, onCaster: true, until: null, tag: 'pack' });
      }
    }
  }
  /**
   * Its deploy at clock `t` (flushDeploys): the decorations, the extra wolves; back from the 战术点形态, its ghost ends.
   * @param {View} v
   * @param {unknown} id
   * @param {number} t
   */
  function packDeploy(v, id, t) {
    if (!packOn()) return;
    const p = packOf(id);
    if (p.ghost) { p.ghost.then((l) => l?.inst.stop()); p.ghost = null; }
    if (!(/** @type {number} */ (p.subsT) >= t)) p.subs = [null, null];   // (extra wolves its 'summon' started since are this deployment's)
    if (!(/** @type {number} */ (p.standAt) > clockS)) packStand(v, id);   // (still switching: packStand when it ends)
    if (p.readyOn) p.ready = packFx('vigil_token_skill_02_ready', v, { owner: id, buff: false, onCaster: true, until: null, tag: 'pack' });
  }
  /**
   * Its combat mode begins (its deploy, or a deployment's switch ending): the decorations, the extra wolves.
   * @param {View} v
   * @param {unknown} id
   */
  function packStand(v, id) {
    const p = packOf(id);
    p.standAt = null;
    for (let k = 1; k <= 4; k++) packFx(`vigil_token_buff_${k}`, v, { owner: id, buff: false, onCaster: true, until: null, tag: 'pack' });
    packSubs(id, v, p.n, false);
  }
  /**
   * A pack event (its count / its gift); true when drawn here.
   * @param {Ev} e
   * @param {Views} views
   */
  function packEvent(e, views) {
    const o = /** @type {FxRec} */ (e[4]);
    if (!o || o.id == null || !packOn()) return false;
    const v = views.get(o.id);
    if (e[1] === 'buff') {
      if (o.skill !== 'vigil_2' || !isPack(v)) return false;
      const p = packOf(o.id);
      packFx('vigil_token_skill_02_hint', /** @type {View} */ (v), { owner: null, buff: false });   // (v: a pack's)
      if (!p.readyOn) p.ready = packFx('vigil_token_skill_02_ready', /** @type {View} */ (v), { owner: o.id, buff: false, onCaster: true, until: null, tag: 'pack' });
      p.readyOn = true;
      return true;
    }
    if (e[1] === 'wolfTacEnd') {   // 2026-10-21: its 战术点形态 ends without a return (伺夜 left)
      const p = packs.get(o.id);
      if (!p) return true;
      if (p.ghost) { p.ghost.then((l) => l?.inst.stop()); p.ghost = null; }
      return true;
    }
    if (e[1] === 'wolfSwitch') {   // 2026-12-08: its switch cast starts — on the wolf deployed, or on the tile it waits on (`back`)
      const wolf = isPack(v) ? /** @type {View} */ (v) : null;
      const at = wolf && !o.back ? wolf : { x: Number(e[2]), y: Number(e[3]), z: v?.z || 0 };
      packFx('vigil_token_start', at, { owner: null, buff: false }, v?.info ? efacing(/** @type {View} */ (v)) : 1, wolf);
      const stand = Number(o.stand);
      if (!o.back && stand > 0) {   // 2026-12-13: a deployment's combat mode waits for the switch's end
        const p = packOf(o.id), at1 = (p.standAt = clockS + stand);
        castsDelayed.push({ t: at1, run: () => {
          if (p.standAt !== at1 || packs.get(o.id) !== p) return;
          p.standAt = null;
          const w = lastViews?.get(o.id);
          if (isPack(w) && /** @type {View} */ (w).alive !== false && !gone.has(o.id) && packOn()) packStand(/** @type {View} */ (w), o.id);
        } });
      }
      return true;
    }
    const n = Number(o.wolves ?? o.n);
    if (!Number.isFinite(n) || !(isPack(v) || e[1] === 'wolfShadowLost')) return false;
    const p = packOf(o.id), was = p.n;
    p.n = n;
    if (n === 0) {   // its 战术点形态
      for (let k = 0; k < 2; k++) if (p.subs[k]) { /** @type {Promise<LiveEntry | null>} */ (p.subs[k]).then((l) => l?.inst.stop()); p.subs[k] = null; }
      const at = { x: Number(e[2]), y: Number(e[3]), z: v?.z || 0 }, f = v?.info ? efacing(v) : 1;   // (the place it fell on, as the wolf faced)
      const wolf = isPack(v) ? v : null;
      packFx('vigil_token_die', at, { owner: null, buff: false }, f, wolf);
      if (!p.ghost) p.ghost = packFx('vigil_token_ghost', at, { owner: null, buff: false, until: clockS + 40, tag: 'pack' }, f, wolf);
      return true;
    }
    if (v && v.alive !== false) {
      // (2026-12-13) a deployment not flushed yet (a board piece's 'wolfCount' comes before its 'wolfSwitch'): packDeploy draws
      // them, once its switch ends
      if (!deployed.has(o.id)) packSubs(o.id, v, n, n < was);
      if (e[1] === 'revive' && o.src != null && n === was) packFx('vigil_token_heal', v, { owner: null, buff: false });   // 伺夜 S1 ③
    }
    return e[1] !== 'summon';   // (a summon keeps the rest: the token's deploy effect)
  }
  /**
   * A bite of the pack on `tgt`: the extra wolves' casts, its hit by their number, S2's gift.
   * @param {View} v
   * @param {View | null | undefined} tgt
   */
  function packAtk(v, tgt) {
    if (!packOn()) return;
    const id = ownerOf(v), p = packOf(id), extra = Math.max(0, Math.min(2, p.n - 1));
    for (let k = 1; k <= extra; k++) packFx(`vigil_token_sub_attack_${k}`, v, { owner: null, buff: false });
    if (!tgt) return;
    packFx(`vigil_token_attack_hit_${extra + 1}`, tgt, { owner: null, buff: false }, undefined, v);
    if (p.readyOn) {
      p.readyOn = false;
      packFx('vigil_token_attack_hit_extra', tgt, { owner: null, buff: false }, undefined, v);
      packFx('vigil_token_heal', v, { owner: null, buff: false });   // 2026-10-21: the gift heals on this bite
      if (p.ready) { p.ready.then((l) => l?.inst.stop()); p.ready = null; }
    }
  }

  /**
   * Kit 'fx' events drawn with official prefabs; true = handled here (ownFx: render/fx.js skips its stand-in).
   * @param {Ev} e
   * @param {Views} views
   */
  function kitFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]);
    if (!o || typeof o !== 'object') return false;
    if (pickFx(e, views)) return true;
    if (e[1] === 'svashBird' && o.send) return svashAllyBird(e, views);   // 2026-12-14: 凛御银灰 S3's bird from another operator
    if (officialKitFx(e, views)) return true;
    if (e[1] === 'yanyouFlame' && ebreathFx(e, views)) return true;   // 2026-10-23: 炎佑's 祛恶之焰 (ebreathFx)
    const x = Number(e[2]), y = Number(e[3]);
    // 余 S3 灶里乾坤: the client builds the wall from per-tile pieces along the skill's infinite line (skchr_yu_3/TileRange
    // _isHorizontalInfinite), each on the tile's front edge (yuWallPieces — 2026-10-10, maintainer report: it stood on the
    // tile centres, a row piece turned 90° for a column); ends with the skill
    if (e[1] === 'firewall') {
      const src = views.get(o.id), b = bundleOf(src);
      if (!b || !b.prefabs.includes('yu_skill3_range_01')) return false;
      ownFx.add(e);
      let rect = null;
      try { rect = fieldRect(); } catch { /* the ±4 fallback */ }
      const dir = typeof o.dir === 'string' ? o.dir.toUpperCase() : o.axis === 'row' ? 'UP' : 'RIGHT';
      const midX = rect && Number.isFinite(rect.c0) && Number.isFinite(rect.c1) ? (rect.c0 + rect.c1) / 2 : 10;   // the camera's column [추정: the field's middle]
      /** @param {string} n */
      const file = (n) => b.prefabs.find((p) => p.toLowerCase() === n.toLowerCase()) || null;   // the client looks names up without case (_r → _R)
      for (const p of yuWallPieces(dir, wallTiles(x, y, o.axis === 'row' ? 'row' : 'col', rect), midX)) {
        const n = file(p.name);
        if (n) spawn(b.bundle, n, { x: p.x, y: p.y, z: 0 }, { owner: o.id, buff: true, until: null }, { over: false });
      }
      return true;
    }
    // a blocked shot: skchr_yu_3/Aura/EnemyAura _effectOnEliminatePos
    if (e[1] === 'firewallBlock') {
      const b = bundleOf(views.get(o.id));
      if (!b || !b.prefabs.includes('yu_skill3_annex_01')) return false;
      ownFx.add(e);
      spawn(b.bundle, 'yu_skill3_annex_01', { x, y, z: 0.3 }, { owner: null, buff: false }, { hook: views.get(o.id) });
      return true;
    }
    // local patch (maintainer report 2026-10-07, video: an ink sword falls on each target every second): 缄默德克萨斯 S3 剑雨滂沱's
    // rain — the sim's 'swordRain' on a target (src = her) draws her skill's target effect there (maintainer report,
    // 2026-10-08): ModeWithSwordRain's EmitSword shoots projectile_chr_texas2_s3_sword_rain, whose _effectsToTargetWhenStart
    // is texas2_skill_03_hit_02 (the sword dropping from 5.5 tiles up + its landing) — modes.json skills[2].target
    if (e[1] === 'swordRain' && o.src != null) {
      const src = views.get(o.src), b = bundleOf(src);
      const names = b ? extracted(src, skillBind(src)?.target) : [];
      if (!names.length) return false;
      ownFx.add(e);
      for (const n of names) spawn(/** @type {FxBundle} */ (b).bundle, n, views.get(o.id) || { x, y, z: 0 }, { owner: null, buff: false }, { hook: src });
      return true;
    }
    // 赤刃明霄陈 S2: the slashes are the hits of one cast — the client's spellCnt is 0 at its start (`_DoCast`), so the
    // _hitGroups cycle starts again from _hit_01 every cast (2026-10-31; official client): 'chen3Vanish' is that start
    if (e[1] === 'chen3Vanish') { const v = views.get(o.id); if (v) v._fxStormN = -1; return false; }
    // 丰川祥子's fever (and 耀骑士临光's bursts) play no prefab of theirs, standInOff keeps the 2D ring off: her bundle has no
    // Fever start effect and her Fever buffs (oblvns_*[fever], buff templates) name none — until 2026-10-31 it played
    // oblvns_combat_01_start, her blocked-enemy attack's cast (Body/Combat, modes.json combatSplit)
    if (e[1] === 'sunBurst') return false;
    // local patch (maintainer report 2026-10-07: the old stand-ins go — standInOff): the kit events whose moment has an official
    // prefab draw it instead of nothing — 维什戴尔's 残影 bomb ('explode', by = her) wisdel_bomb_01_hit (wisdel_t_1[projectile_shock]
    // CreateEffect on the marked enemy, 2026-11-07), 赤刃明霄陈 S2's strikes ('swordStorm', id = her) skchr_chen3_2 _hitGroups[0..5] in turn (the
    // n-th slash of a cast: the n-th group, looped)
    // (2026-12-25) the step of her ability sequence that carries the cast effects is cast now (fxmap.js STEP_CASTS: 缄默德克萨斯 S2 / S3)
    if (e[1] === 'swordStorm') {
      const src = views.get(o.id);
      if (src && isStepCast(src.info?.spine || src.info?.defId, skillIdx(src))) {
        if (!bundleOf(src)) return false;   // (`_fxSkillOn` may lag: an opening deployment's skill runs with no event, skillByFlag)
        const { start } = activation(src);
        if (!start.length) return false;
        ownFx.add(e);
        play(src, 'skillStart', skillIdx(src), { names: start });
        return true;
      }
    }
    if (e[1] === 'explode' || e[1] === 'swordStorm') {
      const src = /** @type {View} */ (views.get(e[1] === 'explode' ? o.by : o.id)), b = bundleOf(src);   // (none: no `b` either)
      const n = !b ? null : e[1] === 'explode' ? (b.bundle === 'wisdel' ? 'wisdel_bomb_01_hit' : null)
        : b.bundle === 'chen3' ? `chen3_skill_02_hit_0${((src._fxStormN = ((src._fxStormN ?? -1) + 1) % 6)) + 1}` : null;
      if (!n || !/** @type {FxBundle} */ (b).prefabs.includes(n)) return false;
      ownFx.add(e);
      spawn(/** @type {FxBundle} */ (b).bundle, n, { x, y, z: 0 }, { owner: null, buff: false }, { hook: src });
      return true;
    }
    // local patch: 焰影苇草 S3 — a 灼痕 enemy's death bursts (sim 'scorchBurst', id = her): reed2_debuff_boom_01 there
    if (e[1] === 'scorchBurst') {
      const b = bundleOf(views.get(o.id));
      if (!b || !b.prefabs.includes('reed2_debuff_boom_01')) return false;
      ownFx.add(e);
      spawn(b.bundle, 'reed2_debuff_boom_01', { x, y, z: 0 }, { owner: null, buff: false }, { hook: views.get(o.id) });
      return true;
    }
    // 蕾缪安 S3 ([uc]projectiles.ab projectile_chr_lemuen_s3_aim / _s3_attack): the lock leaves crosshair_02 on the target
    // (its _extraBuffsInTheEnd) until her lock phase ends (her first shell); each shell (_mainEffect trail_02, played on its point — the
    // prefab falls by itself) ends at the sim's flight time and explodes (_effectsWhenReached hit_01). Her S2 aim (the same 'lock') keeps fx.js's reticle.
    if (e[1] === 'lock') {
      const src = views.get(o.src);
      if (!lemuenOn(src) || skillIdx(src) !== 2) return false;
      ownFx.add(e);
      const tgt = views.get(o.id);
      // local patch (maintainer report 2026-10-07, video: each locked enemy keeps a red beam and a shrinking reticle until its shell
      // lands): the aim projectile's _effectsToTargetWhenStart trail_01 (LineRenderer beams) and its _mainEffect
      // crosshair_range, on the target with the lock mark — the beam and the ring stay until that target's shell (official
      // recording, re-checked 2026-10-27: a target's beam and its red glow outlast the other targets' shells, one locked twice
      // keeps them until its second shell); the mark ends earlier, with the lock phase (endLemMark)
      /** @type {{ inst: { stop(now?: boolean): void } }[] & { done?: boolean }} */
      const mark = [];
      const list = lemMarks.get(o.src) || []; list.push(mark); lemMarks.set(o.src, list);
      // the lock's flash: buff lemuen_proj_s3_effect CreateEffect crosshair_01 on the target — that buff lives with the aim
      // projectiles (FinishManagedProjectiles at lemuen_s3_end), so it ends with the mark too (maintainer 2026-10-07: it outlived
      // the bombing by up to 1 s as a 2.65 s one-shot)
      // 2026-10-27 (official client): the aim projectile (AttachToTarget `_attachToMountPoint`, `_mountPointType` GROUND) sits on
      // its target's ground point every tick, turned by BasicMovement.RotateToCertainDirection with `_rotateToTarget`: in this
      // online mode MapUtil.FaceTo3dUpwardMajor(direction, Vector3.forward) — its +y along `direction`, its plane the board's.
      // 2026-10-30 (maintainer report: the ring was tilted): none of the aim's direction flags is set (`_useStartToTarget` 0), so
      // BasicMovement._InitDirectionByStart takes its start's 2D `faceTo` with z = 0 — the muzzle → ground line tilted the ring by
      // the muzzle's height. 2026-11-02 (official client): that start is her muzzle point (RangedAttack `_mountPointType` MUZZLE),
      // whose `faceTo` is its Transform's up on the board — the gun bone's turn at the lock, not the line to the target
      // (fxpoints.js pointUp)
      const ground = tgt && { get x() { return mx(tgt); }, get y() { return tgt.y; }, get z() { return (tgt.z || 0) + (tgt.hover || 0); },
        get alive() { return tgt.alive; }, get remove() { return tgt.remove; }, id: tgt.id };
      const up = tgt && pointUp(ptsOf(src)?.muzzle, /** @type {View} */ (src).actor?.spine?.skeleton, drawnFace(src), drawnSide(src));   // (src: lemuenOn)
      // 2026-11-17 (docs/rules/render.md 「스킨 모델 소재」): all of them, and her shells, are hers (the aim projectile's and her
      // buffs' source) — drawn in a skin, the skin's pairs (spawn `hook`; no fake projectile replaces projectile_chr_lemuen_s3_aim)
      for (const n of ['lemuen_skill_03_crosshair_01', 'lemuen_skill_03_trail_01', 'lemuen_skill_03_crosshair_range', 'lemuen_skill_03_crosshair_02']) {
        const aimFx = n.endsWith('crosshair_range');
        // 2026-10-27 (maintainer report, video: a target locked again kept a brighter glow): the mark is the effect of buff
        // lemuen_proj_s3_effect (`overrideEffectKey`), which every lock puts on its target — one per name per unit (client
        // `Entity.AddBuffEffect` ref count), ended as the last of those buffs ends; a copy per lock stacked its `glow add`
        // (additive, one particle living 5 s) once per lock
        if (n.endsWith('crosshair_02') && tgt) {
          let s = lemMarkFx.get(o.id);
          if (!s || s.ended || s.l?.inst.stopping) {
            const own = s = /** @type {LemMark} */ ({ n: 0, l: null, src: o.src, ended: false });
            lemMarkFx.set(o.id, own);
            spawn(/** @type {FxBundle} */ (bundleOf(src)).bundle, n, tgt, { owner: o.id, buff: true, on: o.id, until: clockS + 30 }, { hook: src }).then((l) => {
              if (!l) return;
              // turned 45° in its own plane: the official recordings show the big wedges as an X and the small ones as a + —
              // the prefab (small wedges' node turned 45°, big ones not), the cone's BurstSpread (k/4 × 360°), the
              // 3D-rotation Velocity quads and the HIT attach (`graphicTransform` rotation, `_rotateType` 0: no FaceTo) all give
              // the opposite [추정·화면: where the official 45° comes from — the client engine build's ShapeModule::Start not checked]
              l.inst.nodes[0]?.rotateZ(Math.PI / 4);
              own.l = l;
              if (!own.n) l.inst.stop();
              else if (own.ended) endLemMark(own);
            });
          }
          const held = s;
          held.n++;
          let out = false;
          mark.push({ inst: { stop(/** @type {boolean | undefined} */ now) {
            if (out) return;
            out = true;
            if (--held.n > 0) return;
            if (lemMarkFx.get(o.id) === held) lemMarkFx.delete(o.id);
            if (!held.ended) held.l?.inst.stop(now);   // (an ended mark runs out its `_delayToFinish`: endLemMark)
          } } });
          continue;
        }
        spawn(/** @type {FxBundle} */ (bundleOf(src)).bundle, n, (aimFx ? ground : tgt) || { x, y, z: 0 }, { owner: o.id, buff: true, on: o.id, until: clockS + 30, skyward: n.endsWith('trail_01') }, { hook: src }).then((l) => {
          if (!l) return;
          if (aimFx && up) upwardMajor(l.inst.object, /** @type {FxMods} */ (mod).THREE, up[0], up[1], 0);
          if (mark.done) l.inst.stop(); else mark.push(l);
        });
      }
      return true;
    }
    if (e[1] === 'bombardShell' && emortarFx(e, views)) return true;   // 2026-10-22: 帝国炮火先兆者's shells (emortarFx)
    if (e[1] === 'bombard' && emortarLand(e)) return true;
    // 2026-11-07: 위셔델 S2's overload shots are her mode's own projectile_chr_wisdel_s2 (`_additionalTimes` 3): no flight and no
    // `_mainEffect`, its hits are the 'dmg' of the moment. Until now 蕾缪安's procedural shell flew for each
    if (e[1] === 'bombardShell' && bundleOf(views.get(o.id))?.bundle === 'wisdel') { ownFx.add(e); return true; }
    if (e[1] === 'bombardShell' || e[1] === 'bombard') {
      const src = views.get(o.id);
      if (!lemuenOn(src)) return false;
      ownFx.add(e);
      if (e[1] === 'bombard') {
        const mark = lemMarks.get(o.id)?.shift();
        if (mark) { mark.done = true; for (const l of mark) l.inst.stop(true); } // its long-lived glow particles go with the shell
        spawn(/** @type {FxBundle} */ (bundleOf(src)).bundle, 'lemuen_skill_03_hit_01', { x, y, z: 0 }, { owner: null, buff: false }, { hook: src });
        return true;
      }
      // 2026-10-27 (maintainer report, official recording: the wedges stop once the shelling starts, the beams stay): the
      // mark's buff lemuen_proj_s3_effect is derived from her skill buff lemuen_s_3 (`AttachAsDerivedBuffById`, ended with
      // its parent), so it ends with the lock phase — her first shell — as the client ends a buff's effect (Effect.FinishMe)
      if (!o.i) for (const s of lemMarkFx.values()) if (s.src === o.id && !s.ended) { s.ended = true; endLemMark(s); }
      const dur = Math.max(0.05, Number(o.t) || 0.5);
      const rec = { inst: null, tgt: null, x0: x, y0: y, tx: x, ty: y, k: 0, dur, arc: 0, still: true };
      trails.push(rec);
      spawn(/** @type {FxBundle} */ (bundleOf(src)).bundle, 'lemuen_skill_03_trail_02', { x, y, z: 0 }, { view: null, owner: null, buff: false, until: clockS + dur + 2 }, { drop: rec, hook: src })
        .then((l) => { if (!l) { const i = trails.indexOf(rec); if (i >= 0) trails.splice(i, 1); } });
      return true;
    }
    // 戴菲恩 S3 (skchr_blkkgt_3): each slash marks its targets (MultiAttack/Damage _activeBuffs → hit_1, while the skill lasts);
    // the finisher (EndAttack, sim fx 'finale') casts end / start_03 / start_04 and hits hit_2 on its targets
    // A slash that says which strike of its cast it is (`i`: 郁金香 S1 / S3, instant skills with no 'atk'): the skill ability's own
    // hits — its `_hitGroups` in turn (skchr_acpion_3 acpion_skill_03_hit_01 … _08), else its `_hitEffects` — on who it strikes
    if (e[1] === 'slash' && Number.isInteger(o.i)) {
      const src = views.get(o.id), sk = src && bundleOf(src) ? skillBind(src) : null;
      if (!src || !sk) return false;
      const g = sk.hitGroups?.g, names = extracted(src, g?.length ? g[Math.min(Number(o.i), g.length - 1)] : sk.target);
      if (!names.length) return false;
      ownFx.add(e);
      expect(src, names);
      return true;
    }
    if (e[1] === 'slash' || e[1] === 'finale') {
      const src = views.get(o.id), sk = src && skillBind(src);
      if (!sk || !bundleOf(src) || !src._fxSkillOn) return false;
      if (e[1] === 'slash') { expect(src, extracted(src, sk.targetBuff), true); return false; }   // its 2D slash stays
      if (!sk.end) return false;
      play(src, 'skillStart', skillIdx(src), { names: extracted(src, sk.end.cast) });
      return false;
    }
    return false;
  }

  /** @param {View | null | undefined} v */
  const isOp = (v) => v && v.info && v.info.side !== 'enemy';
  /** @type {WeakMap<object, Map<string, ReadyFx | null>>} */
  const readyMemo = new WeakMap();   // modes.json → `charId:skill` → readySpecs
  // the attack-mode bindings (modes.json). bound(v, n, role) = the extracted prefabs of mode n's role; modeNow(v) = the mode
  // its attacks use now (the running skill's, Default 0) — null when the operator is not listed, -1 for a running skill that switches no mode (the name mapping)
  /** @param {View | null | undefined} v */
  const bindOf = (v) => { const id = v?.info?.spine || v?.info?.defId; return (id && modes?.[id]) || null; };
  /** @param {View | null | undefined} v @param {number | null} n @param {BindRole} role */
  const bound = (v, n, role) => boundEffects(bindOf(v), bundleOf(v)?.prefabs, n, role);
  // (2026-11-03) the mode the running cast's variant picked (fxmap.js VARIANT_MODES; set by its 'skill' event), or null
  /** @param {View | null | undefined} v */
  const subOf = (v) => (v?._fxSkillOn ? v._fxSub ?? null : null);
  // (2026-11-07) a mode the unit holds instead while it was deployed facing down (modes.json `downMode`, char_modes.py
  // down_switches: 打字机's Default[D] / S3[D], whose cast effects are the `_down` copies)
  /** @param {View | null | undefined} v @param {number | null} n */
  const downOf = (v, n) => { const d = bindOf(v)?.downMode; return Array.isArray(d) && /** @type {number} */ (n) >= 0 && v?.dir === 'DOWN' && Number.isInteger(d[/** @type {number} */ (n)]) ? d[/** @type {number} */ (n)] : n; };
  /**
   * local patch (maintainer report 2026-10-07: 缄默德克萨斯 S2 / S3 drew her normal attacks): a deploy-time passive with a duration
   * runs with no 'skill' event (server/sim/skills.js) — its view's UF.SKILL flag is the only sign. Its start / loops / mode
   * follow that flag (checked on its attacks); a skill the events started is left to them.
   * @param {View} v
   * @param {Views} views
   */
  function skillByFlag(v, views) {
    const on = !!((/** @type {number} */ (v.flags) | 0) & UF.SKILL);
    // a skill the events drive is theirs; and right after an 'off' event the snapshot's flag may still be set for a frame
    // (maintainer 2026-10-07: 缄默德克萨斯 S2's loops came back after the skill and stayed)
    if (v._fxSkillByEvent || clockS - (v._fxSkillOffT ?? -9) < 0.5) return;
    if (on && !v._fxSkillOn) { v._fxSkillFlag = true; api.onEvent(['skill', v.id ?? v.info?.id, 1, 'flag'], views); }
    else if (!on && v._fxSkillOn && v._fxSkillFlag) { v._fxSkillFlag = false; api.onEvent(['skill', v.id ?? v.info?.id, 0], views); }
  }
  // (2026-11-07) the mode an equipped skill holds by the sim form (fxmap.js FORM_HELD_MODES: 丰川祥子 S2), or −1; `form`: a form
  // the event just announced (app.js hands the event to this layer before it sets the view's form)
  /** @param {View | null | undefined} v */
  const heldOf = (v, form = v?.form) => heldMode(bindOf(v), v?.info?.spine || v?.info?.defId, skillIdx(v), form);
  /**
   * 2026-12-16 (docs/rules/sim.md 「투사체의 출발·도착 점」 소환물의 일반 공격 탄): a summon's running skill that switches no mode
   * (attackMode −1) and names no shot of its own (modes.json `skills[i].shot`) is a buff on it, not its attack — 打字机's S1
   * copy sktok_bgsnow_1, an ActiveBuffAbility —, so it attacks with the abilities of the mode it holds (its `base`, the
   * facing-down one by downOf), as the sim's (op-bgsnow.js modeNow). Before, the view read −1 and drew the Default mode's
   * trail and the name rule's stand-ins (no `_down` cast). A summon's attacking copy (打字机's S2: skills[1].shot) keeps −1
   * and its own shot (modelessTrail); an operator's own mode-less skill keeps −1 (fx.md 「모드를 바꾸지 않는 스킬의 공격」).
   * @param {View | null | undefined} v
   */
  const tokenBuffSkill = (v) => v?.info?.kind === 'token' && !(/** @type {unknown[] | undefined} */ (bindOf(v)?.skills?.[skillIdx(v)]?.shot)?.length);
  /** @param {View | null | undefined} v */
  const modeNow = (v) => {
    const h = heldOf(v);
    if (h > 0) return h;
    const t = tmodeOf(v);
    if (t >= 0) return t;
    const bind = bindOf(v), on = !!(/** @type {View} */ (v)._fxSkillOn), n = attackMode(bind, on, skillIdx(v), subOf(v));
    return downOf(v, n === -1 && on && tokenBuffSkill(v) ? attackMode(bind, false, skillIdx(v)) : n);
  };
  /**
   * 2026-11-16 (official client, SpecifyUnitModeEffect): the owner's unit mode index (`Unit.currentModeIndex`, its prefab's
   * `_modes` — the bind's `modes`) a prefab's `unitMode` asks for: 0 unless a skill or form holds another. The sim ends a dying
   * unit's skill before it removes it, so its death reads the mode its skill had just then (`_fxEndMode`, set at the skill's end).
   * @param {View} v
   */
  const unitModeOf = (v, dying = false) => {
    if (dying && !v._fxSkillOn && v._fxEndMode && Math.abs(v._fxEndMode.at - clockS) < 1e-6) return v._fxEndMode.m;
    const m = modeNow(v);
    return Number.isInteger(m) && m > 0 ? m : 0;
  };
  /**
   * 2026-11-07, official client: the mode a summon's copy put it in — 缪尔赛思's 流形 after the kit's 'copy' (`mode` Melee /
   * Range: mlyss_wtrman_switch_melee / _range), and `<mode>_S<n>` while its owner's skill n runs (mlyss_wtrman_switch_*: SwitchMode
   * 5 Melee_S3 / 4 Range_S2 while she holds mlyss_s_3[buff] / mlyss_s_2[buff]; the skill's end switches back) — the rule audio.js
   * tokenModeName sounds; −1 without one.
   * @param {View | null | undefined} v
   */
  function tmodeOf(v) {
    const m = v?._fxTmode, bind = m ? bindOf(v) : null;
    if (!bind || !Array.isArray(bind.modes)) return -1;
    const o = /** @type {View} */ (v)._fxTowner;   // (v: `bind` needs it)
    const sk = o && o._fxSkillOn && o.alive !== false ? bind.modes.indexOf(`${m}_S${skillIdx(o) + 1}`) : -1;
    return sk > 0 ? sk : bind.modes.indexOf(/** @type {string} */ (m));
  }
  /**
   * A summon's prefab mode from now on: 流形's after its copy, or the one its kit names ('tokenMode', 2026-12-10: 悲叹的仆役).
   * @param {View | null | undefined} v @param {{ mode?: unknown, by?: unknown }} o @param {Views} views
   */
  function copyMode(v, o, views) {
    if (!v || typeof o.mode !== 'string') return;
    if (v._fxTmode !== o.mode) endCast(v);
    v._fxTmode = o.mode;
    v._fxTowner = views.get(o.by) ?? null;
  }
  /**
   * 2026-12-08 (official client; docs/rules/fx.md 「소환물의 공격 이펙트」 「유동체의 스킬 버프」): a 流形 coming out of its Recharge
   * mode — born or back from its fall ('manifoldUp': the switch cast's `_preDelay`), or a split copy ('split': its born trigger's
   * interval first; `s3` its S3 cast's, mlyss_wtrman_s3[summon_mark]) — stands at `_fxUpAt`; `by` her, its owner.
   * @param {View | null | undefined} v @param {{ by?: unknown, s3?: unknown }} o @param {number} wait @param {Views} views
   */
  function manifoldStands(v, o, wait, views) {
    if (!v) return;
    v._fxUpAt = clockS + wait;
    v._fxTowner = views.get(o.by) ?? v._fxTowner ?? null;
    if (o.s3) v._fxS3Copy = true;
  }
  /** The state summonFx hands over (one object, rewritten per call). @type {import('./fxstatus.js').SummonState} */
  const SUMMON_STATE = { skill: 0, mode: 0, copy: false };
  // local patch (maintainer report 2026-10-07, 11 items): the skill's own effects (modes.json `skills[i]`, char_modes.py from
  // [uc]skills.ab: cast / castLoop / buff on the caster, target / targetBuff on its targets, end = a finishing ability's)
  /** @param {View | null | undefined} v */
  const skillBind = (v) => bindOf(v)?.skills?.[skillIdx(v)] || null;
  /** @param {View | null | undefined} v @param {unknown} list @returns {string[]} */
  const extracted = (v, list) => (Array.isArray(list) ? list.filter((n) => bundleOf(v)?.prefabs.includes(n)) : []);
  // (official client; docs/rules/fx.md 「모드를 바꾸지 않는 스킬의 공격」): a shared skill (`skcom_*`) is one buff or heal on its owner.
  // Its prefab in [uc]skills.ab names all its effects — 灰毫 S1 skcom_atk_up only common_ignite_attack; an operator's own copy of
  // it (character_table `overridePrefabKey`: 泥岩 S1 skchr_mudrok_1) the same with her own ignite — so the name rule's
  // `<char>_skill_0N_*` stand-ins are never its effects. Told by the skill's id: such a copy has a prefab key of its own
  /** @param {View | null | undefined} v */
  const sharedSkill = (v) => {
    let def;
    try { def = unitDef(v?.info) || null; } catch { def = null; }
    const s = Array.isArray(def?.skills) ? def.skills[skillIdx(v)] : def?.skill;
    return /^skcom_/.test(String(s?.skillId || ''));
  };
  // Such a skill switches no attack mode (attackMode −1) and has no attack ability of its own: its owner stays in the Default
  // mode, whose abilities cast and hit its attacks (the 要塞 melee / ranged split, castOpt timings, input / tgtStart). Before,
  // those attacks read mode −1, found no binding and fell to the name rule — 灰毫 S1 hit with ashlok_skill_01_hit on the target
  // instead of her shell's blast, and swung with no cast. An operator's own mode-less skill keeps −1: its skill ability's hits
  // are what the `skillHit` name rule stands in for (巴别塔 S2 bpipe_skill_02_hit …).
  /** @param {View | null | undefined} v */
  const attackModeOf = (v, n = modeNow(v)) => (n === -1 && Array.isArray(bindOf(v)?.modes) && sharedSkill(v) ? 0 : n);
  /** @param {View | null | undefined} v */
  const turns = (v) => new Set(bindOf(v)?.turn || []);
  // ---- a hit turned along its attacker → target line (2026-10-10, official client) ----------------------------
  // Client `HitEffectOptions.OnCastOnTarget`: dir = `_useOwnerToTargetDirection` ? target.mapPos − owner.mapPos
  // : the owner's facing; modes.json `hitAim` (char_modes.py) names those effects (언더플로우 S2 udflow_skill_02_hit_01). A
  // prefab with the 'rotation_z' heading pivot turns it to that line (as aimMover, any angle); one without is mirrored to the
  // line's left / right side [추정: how Effect turns to `dir` is not read].
  /** @param {View | null | undefined} v */
  const aimSet = (v) => new Set(bindOf(v)?.hitAim || []);
  /** @param {View} src @param {View} tgt */
  /** @param {unknown} _inst @param {FxDef | null | undefined} def @param {Anchor} src @param {Anchor} tgt @returns {1 | -1} */
  const aimFacing = (_inst, def, src, tgt) => (def?.nodes?.some((d) => d.name === 'rotation_z') ? 1 : Number(tgt.x) - Number(src.x) < 0 ? -1 : 1);
  /** @param {FxInstance} inst @param {Anchor} src @param {Anchor} tgt */
  function aimAlong(inst, src, tgt) {
    const pivot = inst.nodes?.find((o) => o && o.name === 'rotation_z');
    if (pivot) pivot.rotation.set(0, 0, Math.atan2(Number(tgt.y) - Number(src.y), Number(tgt.x) - Number(src.x)));
  }
  /**
   * The unit's facing for a turned effect: an operator's 4-way face direction now (`Entity.faceDirection` — an attack
   * turns it to its target, render/face-turn.js), else its deploy direction, left / right as it is drawn now.
   * @param {Spot} v
   */
  const facingDir = (v) => (v.face?.dir4 ? v.face.dir4 : v.dir === 'UP' || v.dir === 'DOWN' ? v.dir : (v.visFacing ?? v.facing ?? 1) < 0 ? 'LEFT' : 'RIGHT');
  /**
   * local patch (maintainer report — 아르케토 S3's `start_02` / `start_02_B` both played; maintainer's decision 2026-10-08 「13명
   * 전체」): an emitter entry's `_effects` is a slot list 0 UP, 1 RIGHT, 2 DOWN, 3 LEFT and its `_directionType` picks the slot
   * for the owner's facing (char_modes.py `dirs` [{ t, s }]) — client `TryGetEffect` (official client 2026-10-10): 0 NONE slot
   * 0; 1 L_OR_R left or right (up / down by the side it is drawn facing); 2 U_OR_D slot 0 while the Back model shows
   * (`faceToBack`: CharacterAnimator m_activeFace == _back — it changes half way through a turn and stays when the turn
   * ends on a side, units.js _wantsBack), else slot 2; 3 FOUR_DIR the facing's own slot; 4 UD_OR_LR slot 0 / 2 like
   * U_OR_D, the left / right slot when that one is empty; 5 FOUR_DIR_FIXED slot 0 while back, slot 2 facing down, else
   * left / right. An empty slot plays nothing. Every name of the entry in
   * `names` gives way to that one copy, at the first one's place. `unflip`: a copy picked from an entry with its own RIGHT
   * and LEFT copies (백파이프 S2 / S3 `_right` / `_left`) is authored for that side — not mirrored again [ASSUMED].
   * @param {View | null | undefined} v
   * @param {string[]} names
   */
  const dirPick = (v, names) => dirCopies(bindOf(v)?.dirs, names, DIRS.indexOf(/** @type {Dir} */ (facingDir(/** @type {View} */ (v)))), (/** @type {View} */ (v).visFacing ?? /** @type {View} */ (v).facing ?? 1) < 0,
    typeof v?._wantsBack === 'function' ? v._wantsBack() : facesBack(v));
  // prefabs a kit event here draws instead (余 S3's wall piece: one per tile along the wall, not one on him)
  const KIT_OWNED = new Set(['yu_skill3_range_01',
    // 雪猎 S2's two shots' hits (kitofficial.js hit.snhunt): her 裂云兽, sent as the skill starts, claimed them
    'snhunt_skill_02_hit',
    // 谬因's line starts, on her muzzle at each strike, and S3's charge, then the skill's look after it (kitofficial.js bentLine, her kitHit):
    // the `_start` / `_buff` name rules drew them at the cast's start, all from the charge on
    'aphris_attack_01_start_01', 'aphris_skill_02_start_01', 'aphris_skill_03_start_01', 'aphris_skill_03_charge_01', 'aphris_skill_03_buff_01',
    // 2026-11-10: 사일런스 더 패러디그매틱 S3's 不死 on the ally it saves (kitofficial.js, its undying plan): the `_buff` name rule drew it on her at the cast
    'slent2_skill_03_buff_02',
    // 2026-12-09: 伊芙利特 S3's tile fire, on each tile of her range from the first strike (kitofficial.js, her S3 ticks): the `_range`
    // name rule drew one on her from the cast
    'ifrit_skill_03_range',
    // 2026-11-10: 메커니스트 S2's 屏障 look, held by the status path while it holds (fxstatus.js KEY_FX): the `_buff` name rule drew it at the cast
    'mcnist_skill_02_buff_01', 'mcnist_skill_02_buff_01_end', 'mcnist_skill_02_buff_01_end_02',   // … and its breaks (kitofficial.js shieldBreak)
    // 2026-11-10: 아미야 의료 형태 S1's range effect, at each damage of her attacks (kitofficial.js kitHit): the `_range` name rule drew it at the cast
    'amiya3_skill_01_range',
    // 2026-11-07: 뮤엘시스's 流形 S3 cast (kitofficial.js 'refresh'), which its sktok_mlyss_wtrman_3 row (char_modes.py token_modes) names too
    'token_10030_mlyss_wtrman_split_start_01',
    // 2026-11-07: 탈룰라 S2's hit on its centre (kitofficial.js 'blast'): `skillTargets` drew it on what the damage of the moment struck
    'oxi_skill_02_hit_01',
    // 2026-12-03: 莫菲丝 S1's hit on every unit its strike damages, her 卡尔顿 too (kitofficial.js 'hit', the kit's moment skchr_morphs_1):
    // `skillTargets` drew it on the enemies only
    'morphs_skill_01_hit_01',
    // 2026-11-07: 키치세이 S2's bind on the enemy (fxstatus.js SOURCE_FX): the `_buff` name rule played it on her at the cast too
    'kichi_skill_02_buff_02',
    // 2026-10-11 (pickFx): the 선발 picks' kit-event prefabs — the `_range` name rule played 克莱门莎's vortex and 予愿安洁莉娜's glide
    // range on the caster for the whole skill besides
    'clemnt_skill_02_bullet_01', 'clemnt_skill_02_bullet_02', 'clemnt_skill_02_bullet_range_01', 'clemnt_skill_02_mark_enemy',
    'clemnt_skill_03_Mark_all_01', 'kalts2_skill_02_range_damage_01', 'kalts2_skill_02_range_heal_01', 'kalts2_skill_03_teleport_01',
    'kalts2_skill_02_range_damage_01_delay', 'kalts2_skill_02_range_heal_01_delay',   // (2026-10-21: the follow-up shot's)
    'kalts2_skill_03_teleport_trail_01', 'kalts2_skill_03_teleport_end_01', 'aglna2_skill_02_fly_trail_rightAndLeft_01',
    'aglna2_skill_02_fly_trail_up_01', 'aglna2_skill_02_fly_trail_down_01', 'aglna2_skill_02_fly_range_01', 'aglna2_skill_02_fly_end_01',
    'aglna2_skill_02_fly_end_02', 'aglna2_skill_02_fly_end_03', 'aglna2_skill_03_fly_trail_01', 'aglna2_skill_03_buff_right_01',
    'aglna2_skill_03_buff_left_01',
    // 2026-10-26: 酒神's — the 迷狂牢笼's look (pickFx 'summon') and the tick of 本能的召唤's exit (kitofficial.js 'hit'), which the
    // skillHit name rule took for S2's hits
    'phatm2_skill_03_prison_01', 'phatm2_skill_02_debuff_hit_01',
    // 2026-10-16 (render/fx/kitofficial.js): 卡涅利安's eff_cond buffs by charge, 泥岩 S3's sleep / wake (mudrok_skill_03_buff_02:
    // 2026-10-21, mudrok_skill_03_buff's OnPlayEmitter creates it — stepOnEmit), 新约能天使 S3's shell landing (the `_range`
    // name rule looped it on her)
    'billro_skill_01_buff_01', 'billro_skill_01_buff_01_02', 'billro_skill_01_buff_02', 'billro_skill_02_buff_01',
    'billro_skill_02_buff_01_02', 'billro_skill_02_buff_02', 'billro_skill_03_buff_01_01', 'billro_skill_03_buff_01_01_02',
    'billro_skill_03_buff_01_02', 'billro_skill_03_buff_02_01', 'billro_skill_03_buff_02_02', 'mudrok_skill_03_awake',
    'mudrok_skill_03_awake_02', 'mudrok_skill_03_sleep', 'mudrok_skill_03_range', 'mudrok_skill_03_buff', 'mudrok_skill_03_buff_02',
    'angel2_skill_3_begin_range_01', 'agoat2_skill_02_range_01',
    // 2026-10-23: 灵知 / 流明 S2's charge stages and 灵知's cast range (kitofficial.js 'charges' — the `_buff` / `_range` name
    // rules looped all of them through the instant cast)
    'gnosis_skill_02_buff_01', 'gnosis_skill_02_buff_02', 'gnosis_skill_02_range_01', 'gnosis_skill_02_range_02',
    'lumen_skill_02_buff', 'lumen_skill_02_buff_02',
    // 2026-10-23: 寒芒克洛丝 S2's warmed state (kitofficial.js 'quadShot': at 40 hits) — the S2 mode's attach list and the `_buff`
    // name rule drew buff_01 / _02 from the skill's start, and the event added all three over them
    'kroos2_skill_02_buff_01', 'kroos2_skill_02_buff_02', 'kroos2_skill_02_buff_03',
    // 2026-10-24 (묶음 S2): 塑心 S3's ATK effect is on the ally it lifts (fxstatus.js 'cello:tango:atk'), not hers (the `_buff` rule)
    'cello_skill_03_buff_03',
    // 2026-10-24 (묶음 S7): 圣约送葬人 S3's front buff is SKILL_HELD's, by the deploy facing (its `_back` copy otherwise)
    'excu2_skill_03_buff_01',
    // 2026-10-24 (묶음 S8): 海霓 S2's stage buffs come with her talent's raises (kitofficial.js 'hit'), not at the skill's start
    'haini_skill_02_buff_01', 'haini_skill_02_buff_02',
    // 2026-11-01: 冻河's — her buffs on the allies (fxstatus.js 'tocka:*': 屏障, S2's ASPD, S3's ATK, the S3 effect's marks), the
    // 触发型效果's start effects, S2's arrival, T1's heal and the S3 effect's move (kitofficial.js 'tockaFx' / 'tockaMove' /
    // 'hit'); the trigger buffs' own (paused) effects and S3's start effects no client row creates — the `_buff` name rule
    // played them on her for the skill
    'tocka_skill_01_buff_01', 'tocka_skill_02_buff_01', 'tocka_skill_03_buff_04', 'tocka_skill_03_buff_01', 'tocka_skill_03_buff_02',
    'tocka_skill_03_buff_03', 'tocka_skill_01_buff_02_start_01', 'tocka_skill_02_buff_02_start_01', 'tocka_skill_03_buff_start_01',
    'tocka_skill_03_buff_start_02', 'tocka_skill_03_buff_start_03', 'tocka_skill_01_buff_02', 'tocka_skill_02_buff_02',
    'tocka_skill_02_hit_01', 'tocka_heal_01_hit_01', 'tocka_skill_03_buff_trail_01',
    // … and 塔露拉's: S2's stacks while they last (fxstatus.js oxi_s_2_stack, not the skill's instant), the footprints, 奥术
    // (kitofficial.js 'zone' / 'stacks'); oxi_skill_02_buff_02, which no client row creates
    'oxi_skill_02_buff_01', 'oxi_skill_02_buff_02', 'oxi_buff_01', 'oxi_buff_02', 'oxi_buff_03',
    // 2026-11-06: 薇薇安娜 S1's 蓄力 state (kitofficial.js 'vvanaCharge'), not the skill's: the `_buff` name rule drew it through a plain cast too
    'vvana_skill_01_S_buff',
    // 2026-11-06: W's 此面向敌, drawn on the mine (modes.json token row, kitofficial.js 'kitHit'): the `_buff` / `_start` name rules drew them on her too
    'cqbw_skill_02_buff', 'cqbw_skill_02_buff_02', 'cqbw_skill_02_start',
    // … and her S1 grenade's hit and S3 bombs' (kitofficial.js 'kitHit'): `skillTargets` drew them again on what the damage of the moment struck
    'cqbw_skill_01_hit', 'cqbw_skill_03_buff', 'cqbw_skill_03_buff_02', 'cqbw_skill_03_buff_03', 'cqbw_skill_03_hit',
    // … and 메테오라이트 S2's shell hit (kitofficial.js 'kitHit' meteo:shell), on the enemy it traces only
    'meteo_skill_02_hit',
    // … and 체르니 S2's FinalAttack, 18.6 s in (kitofficial.js 'kitHit'): modes.json reads it as the cast's
    'pianst_skill_02_end', 'pianst_skill_02_end_range', 'pianst_skill_02_end_hit',
    // 2026-11-07: 真言's S1 / S2 hits, by the target's state (kitofficial.js 'kitHit'): the `_hit` name rule (play) drew S2's on every hit, under them
    'mantra_skill_01_hit_01', 'mantra_skill_02_hit_01',
    // … and 折桠 S2's first attack: FirstAttack's cast on its swing (modes.json talentAtk), SpAttack's hit on what it makes 战栗
    // (kitofficial.js 'aoe' `resolve`), none of them at the cast or on her later hits
    'branch_skill_02_range_01', 'branch_skill_02_start_01', 'branch_skill_02_hit_01',
    // 2026-11-15 (the wiring report's overlap, test/render/fx-overlap.test.js): prefabs a hand table draws on someone else or at
    // another moment, which the `_buff` / `_range` / `_start` / `_hit` name rules also played on the caster at the cast —
    // 新约能天使 S2's 屏障 (fxstatus.js KEY_FX angel2:barrier: _01 on her while it holds, _02 on the ally she steals from); 魔王
    // S2's mote back in place (kitofficial.js motes `ready`, at each mote); 霜叶 S2's / 水月 S2's / 仇白 S1's 束缚 on the enemy
    // (SOURCE_FX bind); 伊内丝 S3's arrival on her once the sentry is back (kitofficial.js beam, after its flight); 流明 S1's
    // heal rain on the shot's target (kitofficial.js healField); 耀骑士临光 S2's first shield layer (LAYER_FX nearl2:shield);
    // 帕拉斯 S3's blessing on its holder (KEY_FX pallas:blessing); 佩佩 S3's range by stacks on the main target (kitofficial.js
    // stacks); 雷柯普 S2's guard on the healed operator (KEY_FX reckpr:guard) — no quoted event names here: test/render/
    // kit-event-fx.test.js reads a quoted one in this file as a handler of that kit event
    'angel2_skill_2_buff_01', 'angel2_skill_2_buff_02', 'cetsyr_skill_02_trail_start', 'frostl_skill_02_buff_02', 'mizuki_skill_02_buff_02',
    'qiubai_skill_01_buff', 'ines_skill_03_getLabel_range_01', 'lumen_skill_01_range', 'nearl2_skill_02_buff_02', 'pallas_skill_03_buff_02',
    'pepe_skill_03_hit_range_01', 'reckpr_skill2_hit_buff',
    // the buffs that hide 寒芒克洛丝 (S1) and 伊内丝 (S2) and, on the enemy, 遥 S3's 浮空, 森蚺 S2's 晕眩 and 缄默德克萨斯 S1's dot: held
    // with the status (fxstatus.js SKILL_HIDDEN, HINT_FX, KEY_FX)
    'kroos2_skill_01_buff', 'ines_skill_02_buff_01', 'haruka_skill_03_hit_buff', 'zumama_skill_02_buff_02', 'texas2_skill_01_hit_buff']);
  // 2026-11-06: with the buffs a kit wears as statuses (fxstatus.js wornPrefabs), which those draw on whoever wears them
  let ownedOf = /** @type {Plays | null} */ (null), ownedSet = KIT_OWNED;
  const ownedNow = () => {
    if (ownedOf !== plays) { ownedOf = plays; ownedSet = new Set([...KIT_OWNED, ...wornPrefabs(plays)]); }
    return ownedSet;
  };
  /**
   * A skill's effects on what the damage of its moment strikes; a prefab a kit's own moment plays is not one (KIT_OWNED).
   * @param {View | null | undefined} v
   */
  const skillTargets = (v) => extracted(v, skillBind(v)?.target).filter((n) => !KIT_OWNED.has(n));
  /**
   * What a skill activation plays on the caster (fxmap.js activationEffects: { start, loops }).
   * @param {View} v
   */
  const activation = (v) => {
    const b = /** @type {FxBundle} */ (bundleOf(v)), em = emittedIn(b.bundle);   // (its callers checked it)
    const id = v?.info?.spine || v?.info?.defId;
    const a = activationEffects(bindOf(v), b.prefabs, skillIdx(v), em.size ? new Set([...ownedNow(), ...em]) : ownedNow(), subOf(v), variantModes(id, skillIdx(v)), !b.summon && !sharedSkill(v));
    // 2026-10-24 (묶음 S2): the skill's own template buffs on the operator (fxmap.js SKILL_HELD)
    const vf = variantFx(id, skillIdx(v), v._fxCastVariant);   // 2026-11-06: the group child this cast picked (薇薇安娜 S1)
    if (vf) a.start = a.start.filter((n) => !vf.others.includes(n));
    const held = skillHeld(v?.info?.spine || v?.info?.defId, skillIdx(v), b.prefabs, plays, faceBack(v)).filter((n) => !a.loops.includes(n));
    // 2026-10-24 (묶음 S5): what its template creates once as it starts (fxmap.js SKILL_EDGE `start`)
    const once = skillEdge(v?.info?.spine || v?.info?.defId, skillIdx(v), 'start', b.prefabs, plays).filter((n) => !a.start.includes(n));
    // a mode held by the form (FORM_HELD_MODES) draws its buffs from the deployment on (defaultModeFx) and its attacks' effects
    // with its attacks (结城理's personas), neither at a cast
    const hm = heldModes(bindOf(v), v?.info?.spine || v?.info?.defId, skillIdx(v));
    if (hm.length) {
      const own = new Set(hm.flatMap((k) => [...bound(v, k, 'attach'), ...attackEffects(bindOf(v), k)]));
      a.start = a.start.filter((n) => !own.has(n));
      a.loops = a.loops.filter((n) => !own.has(n));
    }
    return held.length || once.length ? { start: [...a.start, ...once], loops: [...a.loops, ...held] } : a;
  };
  /**
   * 2026-10-24 (묶음 S5): what a skill's template creates on the operator as it ends (fxmap.js SKILL_EDGE `end`) — 凛御银灰's
   * 战鹰 back on his arm. Created once and kept by its prefab: a loop stays with the operator like its always-on effects
   * (tag 'common': a redeploy's alwaysOn ends it, 'die' too).
   * @param {View} v
   * @param {Set<string> | null} [flags]
   */
  function skillEnd(v, flags = null) {
    const b = bundleOf(v), id = ownerOf(v);
    if (!b || id == null || v.alive === false || failed || q() === 'low') return;
    for (const n of skillEdge(v?.info?.spine || v?.info?.defId, skillIdx(v), 'end', b.prefabs, plays, flags)) {
      spawn(b.bundle, n, v, { owner: id, buff: false, onCaster: true, until: null, tag: 'common', pinned: true }, { over: false, facing: efacing(v) });
    }
    // (2026-11-06) the closing mode's cast (fxmap.js SKILL_END_CAST)
    const close = skillEndCast(v?.info?.spine || v?.info?.defId, skillIdx(v), bindOf(v), b.prefabs);
    if (close?.names.length) play(v, 'skillStart', skillIdx(v), { names: close.names, until: clockS + close.life });
  }
  // effects waiting for the damage of this tick: a skill that hits without an attack event (德克萨斯 S2's sword rain on
  // activation, 戴菲恩 S3's slashes / finisher) — the next 'dmg' events of the same moment are its targets
  /** @type {Pend[]} */
  const pending = perBattle([]);   // { src view, names, buff, t }
  const PENDING_S = 0.02;
  const PENDING_REACH = 4.5;   // tiles: farther targets are not this skill's (its ranges reach ≤ 4)
  /** @param {View} src @param {string[]} names @param {boolean} [buff] */
  function expect(src, names, buff = false) { if (names.length) pending.push({ src, names, buff, t: clockS }); }

  // ---- cast effects on the attack's own clock (2026-10-10, official client; fxmap.js castTiming) ---------------
  // The client starts 87 % of the attacks' `_castEffects` (399 of 466) on ON_CAST_START, raised in AbilityStandard._DoCast
  // before it waits out the pre-delay — as the swing starts, the OnAttack frame × the ability's anim scale before the strike
  // — and the rest on ON_SPELL_ON (the strike). The sim announces each swing (state event ['swing', unit, windup, kind]:
  // `windup` game seconds to its 'atk'); an effect then starts at its own event, a loop one (`_oneshot` 0) ends at its
  // `_endEvent` — ON_CAST_END / ON_ATTACK_FINISH = the cast's end, the swing + windup × clip / OnAttack frame (the cast
  // lasts the anim-scaled clip: AbstractAnimatedAbility.UpdatePlaybackSpeed), ON_SPELL_END ≈ the strike —, at the next
  // swing (OnCastFinish clears it), at a mode switch (ON_DETACHED: 'skill' on / off) or its owner's death.
  // `_delayIfFirstAttack` delays the first attack's effect by that ÷ the ability's playback speed (1 / anim scale) and
  // `_onlyOnce` keeps it to once per cast (`OnCastStart` resets m_casted). Without a 'swing' before an attack (an older
  // server, an attack the sim did not announce) its swing effects start at the 'atk', as before.
  const FIXED_FRAME_S = 1 / 30;   // the client's fixed step (AsyncUtil.InvokeNextFixedFrame)
  const SWING_SLACK = 0.35;   // an 'atk' this late after its swing's strike time still belongs to that swing
  /** @type {Delayed[]} */
  const castsDelayed = perBattle([]);    // { t, run } — first-attack delays (battle clock)
  /**
   * The cast's length and playback speed from the unit's attack clip: windup = anim scale × its OnAttack frame.
   * @param {View | null | undefined} v
   * @param {number} windup
   */
  function castSpan(v, windup) {
    try {
      const a = v?.actor, clip = a?._attackClip?.();
      if (!clip || !(windup > 0)) return null;
      const dur = /** @type {NonNullable<typeof a>} */ (a).dur(/** @type {string} */ (clip.loop)), hit = /** @type {NonNullable<typeof a>} */ (a)._hitTime(/** @type {string} */ (clip.loop), dur);   // (a: its clip)
      if (!(dur > 0) || !(hit > 0)) return null;
      const scale = windup / hit;
      return { len: dur * scale, speed: 1 / scale };
    } catch { return null; }
  }
  /**
   * 2026-11-07, official client: a skill ability's ChannelingEffectEmitter (modes.json `skills[i].channel`, 星熊 S3
   * hsguma_skill_03_start). `OnEvent` creates `_effect` on the caster at ON_SPELL_ON of the first attack, also with no target
   * (`_allowNoTarget`), and holds it until `_stopOnEvent` ON_CAST_END or `_stopOnAttackFinished`: the skill's end here, where
   * stopBuffs ends it. The first strike is the 'skill' event's 5th field; no 'atk' waits on an enemy still being there.
   */
  const channels = perBattle(new Set());
  // ---- a skill ability's cast effects (modes.json skills[i].cast / castLoop / close; docs/rules/fx.md 「스킬 시전 이펙트의 시작과 끝」)
  // The ability's CastEffectOptions run on its own cast, as an attack's do on the swing (castFx): a loop one (`_oneshot` 0) from
  // its `_startEvent` to its `_endEvent`, then FinishMe (`_ClearEffects`: gone the prefab's `finish` s later). The cast is the
  // 'skill' on event's 5th field [strike, action, open] (server/sim/skills.js _evOn). Without one (a buff ability's cast, a
  // skill turned on by its flag) each plays its prefab's length from the skill's start [ASSUMED: that cast's end is not checked].
  /** When loop effect `n` of cast `c` ends, or null while that is not known. @param {SkillFxCast} c @param {string} n */
  const skillCastEnd = (c, n) => (c.opt[n]?.e === CAST_EVENT.ATTACK_FINISH ? c.fin ?? c.end : c.end);
  /** @param {LiveEntry} l @param {SkillFxCast} c @param {string} n */
  function holdSkillCast(l, c, n) {
    const end = skillCastEnd(c, n);
    if (end == null) l.until = null; else zoneEnd(l, end, true);
  }
  /**
   * The cast of `v`'s skill ability: its effects `names`. `timing`: [strike, action, open], s from now.
   * @param {View} v @param {string[]} names @param {unknown} timing
   */
  function skillCastFx(v, names, timing) {
    endSkillCast(v);
    const sk = skillBind(v), opt = sk?.castOpt || {};
    const [strike, action, open] = Array.isArray(timing) ? timing.map(Number) : [];
    if (!names.length) return;
    if (!(action > 0)) { play(v, 'skillStart', skillIdx(v), { names }); return; }
    const c = /** @type {SkillFxCast} */ ({ t: clockS, hitAt: clockS + (strike > 0 ? strike : 0), end: open ? null : clockS + action, fin: null, open: open || 0, over: false,
      loops: new Set([...(sk?.castLoop || []), ...(sk?.close || [])].filter((n) => !opt[n]?.m)), opt });
    v._fxSkillCast = c;
    // a MultiAttack's casts follow the one this event times, when the skill has that one's effects too (艾丽妮 S3); their own end is
    // not sent: their prefab's length
    const after = names.some((n) => opt[n]?.m) && [...c.loops].some((n) => names.includes(n));
    /** @type {Map<number, string[]>} */
    const at = new Map();
    for (const n of names) {
      const o = opt[n], t = o?.m ? (after ? clockS + action : clockS)
        : o?.s === CAST_EVENT.SPELL_ON || o?.s === CAST_EVENT.SPELL_END ? c.hitAt : o?.s === CAST_EVENT.ATTACK_FINISH ? clockS + action : clockS;
      const l = at.get(t);
      if (l) l.push(n); else at.set(t, [n]);
    }
    for (const [t, list] of at) {
      const go = () => { if (!c.over && v.alive !== false) play(v, 'skillStart', skillIdx(v), { names: list, held: c }); };
      if (t > clockS) castsDelayed.push({ t, run: go }); else go();
    }
  }
  /**
   * 望 S3: each BuildStone during it triggers her ability SpawnAnim as its cast starts (ActionToOwner → TriggerAbility, not while
   * that one still casts: `_notInterruptAbilityIfCasting`), a cast of its clip's length (`_timeMode` 1) with its loop effect.
   * @param {View | null | undefined} v
   */
  function wangSpawnAnim(v) {
    if (!v || !bundleOf(v) || (v._fxSkillCast && (v._fxSkillCast.end ?? 0) > clockS)) return;
    let len = 0;
    try { len = Number(v.actor?.dur?.('Skill_3_Attack_A')) || 0; } catch { /* its prefab's length */ }
    skillCastFx(v, extracted(v, skillBind(v)?.castLoop), [0, len]);
  }
  /**
   * `v`'s skill cast is over (cut before its strike, its next swing), or — `rest` — its projectiles are gone: the cast lasts
   * that many seconds more (its end clip).
   * @param {View} v @param {number} [rest]
   */
  function endSkillCast(v, rest = 0) {
    const c = v._fxSkillCast;
    if (!c) return;
    if (rest > 0) { c.fin = clockS; c.end = clockS + rest; c.open = 0; } else {
      c.over = true;
      c.fin = c.end = Math.min(c.end ?? clockS, clockS);
      v._fxSkillCast = null;
    }
    for (const l of live) if (l.cast === c && l.castFx && !l.stopped) holdSkillCast(l, c, l.castFx);
  }
  /**
   * 'skill' off: an open cast's end (`rest`, or the skill's own: a channel), one that had not struck yet is cut. An instant
   * cast's comes at its strike, its effects play on.
   * @param {View} v @param {unknown} rest
   */
  function skillCastOff(v, rest) {
    const c = v._fxSkillCast;
    if (!c) return;
    if (typeof rest === 'number') endSkillCast(v, rest);
    else if (clockS < c.hitAt - SKILL_CUT_S || c.open === 2) endSkillCast(v);
  }
  const SKILL_CUT_S = 0.1;   // (the strike comes in whole steps)
  /** @param {View} v @param {number} strike */
  function channelFx(v, strike) {
    if (!extracted(v, skillBind(v)?.channel).length) return;
    v._fxChannelAt = clockS + strike;
    channels.add(v);
  }
  function stepChannels() {
    for (const v of channels) {
      if (clockS < v._fxChannelAt) continue;
      channels.delete(v);
      v._fxChannelAt = null;
      if (v._fxSkillOn && !v.remove) play(v, 'skillBuff', skillIdx(v), { buff: true, names: extracted(v, skillBind(v)?.channel) });
    }
  }
  /**
   * The unit's current cast ends: its loop cast effects stop, gracefully (`_ClearEffects` — the one-shots play out).
   * @param {View} v
   */
  function endCast(v) {
    if (v._fxCast) v._fxCast.over = true;
    const id = ownerOf(v);
    bendEnd(id, false);
    for (const l of live) if (l.tag === 'castLoop' && l.owner === id && !l.inst.stopping) l.inst.stop();
    v._fxCast = null;
  }
  /**
   * (official client) a running skill switches its owner's mode on the way, at the sim fx of shared/skill-modes.js
   * SKILL_SUB_MODES (贝洛内 S3 → S3_Resapwn and Mon3tr S3 → S3_Reborn at their 【移动】 — monstr_s_3[route] SwitchMode 4 as she
   * lands —, 维什戴尔's 过载 → S2_Overload, 乌尔比安 S3's anchor → S3_Respawn_A, 寒芒克洛丝 S2's 40 hits → S2_Sub):
   * from then until the skill ends its attacks draw that mode's cast / hit / trail (attackMode `sub`) and its buffs
   * (`attach`) join the skill's loops; the old mode's abilities detach (endCast, its first attack again). A landing's
   * deploy effect is that mode's too (flushDeploys runs after the events of the frame: S3_Reborn's `_overrideStartEffect`
   * common_empty, not the S3 mode's monstr_skill_03_start).
   * @param {View | null | undefined} v
   * @param {string} fx
   */
  function followSubMode(v, fx) {
    const bind = bindOf(v);
    const name = v?._fxSkillOn && bind ? /** @type {Readonly<Record<string, Readonly<Record<string, string | undefined>> | undefined>>} */ (SKILL_SUB_MODES)[/** @type {string} */ (v.info?.spine || v.info?.defId)]?.[fx] ?? null : null;
    if (!name || /** @type {View} */ (v)._fxSub === name) return;   // (v, bind: `name` needs them)
    if (!isOwnSubMode(/** @type {string[]} */ (/** @type {ModeRow} */ (bind).modes), /** @type {number} */ (skillModeIndex(/** @type {string[]} */ (/** @type {ModeRow} */ (bind).modes), skillIdx(v), /** @type {ModeRow} */ (bind).skillMode)), name)) return;
    const before = activation(/** @type {View} */ (v)).loops;
    endCast(/** @type {View} */ (v));
    /** @type {View} */ (v)._fxSub = name;
    const added = activation(/** @type {View} */ (v)).loops.filter((n) => !before.includes(n));
    if (added.length) play(/** @type {View} */ (v), 'skillBuff', skillIdx(v), { buff: true, names: added });
  }
  /**
   * (2026-11-04, official client) the mode a skill's 【返回】 brings the operator back in: its mode's `<name>_Restore` (Mon3tr
   * S3 monstr_s_3[route], 贝洛内 S3 demetr_s3_t[born_sync], 乌尔比安 S3 ulpia_s3_switch_mode[born]: SwitchMode to it as they
   * land), whose `_overrideStartEffect` is the return's deploy effect — the skill's off event of the same frame would leave
   * the Default one (flushDeploys). Mode index, or null.
   * @param {View} v
   */
  function returnMode(v) {
    const b = bindOf(v);
    if (!Array.isArray(b?.modes)) return null;
    const base = skillModeIndex(b.modes, skillIdx(v), b.skillMode);
    const k = /** @type {number} */ (base) > 0 ? b.modes.indexOf(`${b.modes[/** @type {number} */ (base)]}_Restore`) : -1;
    return k > 0 ? k : null;
  }
  /**
   * The phase ('swing' / 'strike') of mode `mode`'s cast effect `n`; an older modes.json without timings: the strike.
   * @param {View | null | undefined} v
   * @param {number} mode
   * @param {string} n
   */
  const phaseOf = (v, mode, n) => (bindOf(v)?.castOpt ? castPhase(castTiming(bindOf(v), mode, n)) : 'strike');
  /**
   * A new cast (swing) of `v`: its record { t, hitAt, end, speed, mode, fired, skip, first }. `first`: a first attack — the
   * client's `firstAttack` of the cast (`EffectOptions.isFirstAttack` reads the ability's), true only for the attack that
   * `AttackState.OnEnter` / `CombatState.OnEnter` start: the sim's swing says it (8th field 1 / 2, ai.js updateAlly). A cast
   * with no swing (an older server, an attack the sim did not announce) and an enemy's (no enemy cast effect has
   * `_delayIfFirstAttack`) are none.
   * @param {View} v
   * @param {number} windup
   * @param {number} mode
   * @param {boolean} [first]
   * @returns {FxCast}
   */
  function beginCast(v, windup, mode, first = false) {
    endCast(v);
    const w = Math.max(0, Number(windup) || 0);
    const span = castSpan(v, w);
    const sid = ownerOf(v);
    const skip = clockS - (lastAttackFx.get(sid) ?? -9) < ATTACK_GAP_S;
    if (!skip) lastAttackFx.set(sid, clockS);
    const c = /** @type {FxCast} */ ({ t: clockS, hitAt: clockS + w, end: span ? clockS + span.len : null, speed: span?.speed || 1, mode, fired: new Set(), struckAt: null, skip, first: !!first });
    v._fxCast = c;
    // 2026-10-24 (묶음 S7): its EndAnimEffectEmitter's effects (fxmap.js CAST_END) a fixed frame after the cast's end, unless
    // a new cast began (the client's `isCasting`) or the cast was cut
    const ends = c.end != null && !skip ? castEnd(v?.info?.spine || v?.info?.defId, bindOf(v), mode, bundleOf(v)?.prefabs) : [];
    if (ends.length) castsDelayed.push({ t: /** @type {number} */ (c.end) + FIXED_FRAME_S, run: () => { if (v._fxCast === c && !c.cut && v.alive !== false) play(v, 'attackStart', 0, { names: ends, tag: 'cast' }); } });
    return c;
  }
  /**
   * Play the cast effects `names` of cast `c` (its mode's timings: loop end, first-attack delay, once per cast).
   * @param {View} v
   * @param {FxCast} c
   * @param {string[]} names
   */
  function playCast(v, c, names) {
    const bind = bindOf(v);
    // the facing's copy of each directional entry first (dirPick; play() picks it again, unchanged), so two copies of one
    // entry in the list stay one effect and each copy finds its own timing (castOpt names every slot)
    for (const n of dirPick(v, names).names) {
      const opt = castTiming(bind, c.mode, n);
      if (opt?.once && c.fired.has(n)) continue;
      if (opt?.f && (opt.f === 1) !== c.first) continue;   // `_hookEffectAfterFirstAttack`: another effect from the second attack on
      c.fired.add(n);
      const loop = opt && opt.o === 0;
      const end = !loop ? null : opt.e === CAST_EVENT.SPELL_ON || opt.e === CAST_EVENT.SPELL_END ? Math.max(c.hitAt, clockS) : c.end;
      // (2026-10-10, official client) at the ability's playback speed — only the cast effects (CastEffectOptions), the hits at 1.0
      const go = () => { if (v._fxCast === c && v.alive !== false) play(v, 'attackStart', 0, { names: [n], tag: loop ? 'castLoop' : 'cast', until: end, speed: c.speed, cast: c }); };
      const delay = c.first && /** @type {number} */ (opt?.d) > 0 ? /** @type {{ d: number }} */ (opt).d / c.speed : 0;
      if (delay > 0) castsDelayed.push({ t: clockS + delay, run: go }); else go();
    }
  }

  // ---- input targets, clip variants, looping hits, 麻痹 (2026-10-11, official client, round 2) -------------------
  // InputTargetEffectOptions (modes.json `input`, char_modes.py) is a CastEffectOptions created on the ability's main target
  // instead of the caster (client `InputTargetEffectOptions.CreateEffect`): at its `_startEvent` (4 the
  // strike, 2 the swing start — 시's dusk_attack_01_hit_02 loops on the target from the swing to the strike), at the
  // ability's playback speed, and — `_useInputPos` (castOpt p) — at the target's last place once it died. The main target is
  // the strike's first 'atk' target; a swing-start one goes on the swing's main target (its `face`, 2026-10-31 — the sim's
  // 'swing' names it since 2026-10-26), else on its last attack's target while that one lives (a swing that turns it
  // nowhere or to a direction, `face` absent / 'D' / 'F'), else it starts at the strike.
  /**
   * The main target of `v`'s last strike, while it is on the field.
   * @param {View} v
   */
  function lastTarget(v) {
    const t = v._fxTgt != null ? lastViews?.get(v._fxTgt) : null;
    return t && t.alive !== false && !t.remove ? t : null;
  }
  /**
   * The input-target effects of phase `phase` ('swing' / 'strike'; 'spell': the ON_SPELL_ON ones again, spellFx) of cast `c`
   * (mode `mode`), on its main target.
   * @param {View} v
   * @param {FxCast} c
   * @param {number} mode
   * @param {'swing' | 'strike' | 'spell'} phase
   * @param {View | null} [tgt]
   */
  function inputFx(v, c, mode, phase, tgt = null) {
    let names = bound(v, mode, 'input');
    if (!names.length || c.skip) return;
    names = phase === 'spell' ? names.filter((n) => castTiming(bindOf(v), mode, n)?.s === CAST_EVENT.SPELL_ON)
      : names.filter((n) => phaseOf(v, mode, n) === phase);
    if (phase === 'swing') {
      c.inTgt = tgt || lastTarget(v);
      if (!c.inTgt) { c.inputLate = names; return; }
    } else if (phase === 'strike') {
      c.inTgt ||= tgt;
      if (c.inputLate) { names = [...c.inputLate, ...names]; c.inputLate = null; }
    }
    const tg = c.inTgt;
    if (!tg) return;
    for (const n of names) {
      const opt = castTiming(bindOf(v), c.mode, n);
      if (opt?.once && c.fired.has(n)) continue;
      c.fired.add(n);
      const loop = !!opt && opt.o === 0;
      const end = !loop ? null : opt.e === CAST_EVENT.SPELL_ON || opt.e === CAST_EVENT.SPELL_END ? Math.max(c.hitAt, clockS) : c.end;
      const go = () => {
        if (v._fxCast !== c || v.alive === false) return;
        const dead = tg.alive === false || !!tg.remove;
        if (dead && !opt?.p) return;   // CreateEffect on a dead target: nothing
        const at = dead ? { x: tg.x, y: tg.y, z: tg.z || 0 } : tg;
        play(v, 'attackHit', 0, { at, names: [n], tag: loop ? 'castLoop' : 'cast', until: end, speed: c.speed, cast: c });
      };
      const delay = c.first && /** @type {number} */ (opt?.d) > 0 ? /** @type {{ d: number }} */ (opt).d / c.speed : 0;
      if (delay > 0) castsDelayed.push({ t: clockS + delay, run: go }); else go();
    }
  }
  // 2026-10-26, official client: a CastTargetEffectOptions (modes.json `castTgt`, castOpt t: 2 — char_modes.py
  // cast_target_timing) is a CastEffectOptions created on each live cast target (`CastTargetEffectOptions.PlayEffect`) at
  // its `_startEvent`. The mode's hit lists hold them; an ON_CAST_START one (酒神 phatm2_*_hit_aim_01, the aim mark over
  // her target) plays here as the swing starts, on the swing's target (its 6th field — the attack's first target), else
  // its last attack's while that one lives, else at the strike on the strike's first target [추정: the sim's main target
  // stands for the cast targets]; a strike one (凛御银灰 svash2_attack_hit_01) stays with the hits (hitFx). Before, the
  // hit path played them at the damage, and the two-hit cap (MAX_HIT_FX) dropped 酒神's, the third of her lists.
  /**
   * Whether hit `n` of mode `mode` is a cast-target effect of the swing start (castTgtFx plays it, not the hits).
   * @param {View} v
   * @param {number} mode
   * @param {string} n
   */
  const swingTarget = (v, mode, n) => {
    const opt = castTiming(bindOf(v), mode, n);
    return opt?.t === 2 && castPhase(opt) === 'swing';
  };
  // 2026-10-31, official client: a ranged attack casts on each target as it shoots (RangedAttack.OnCastOnTarget →
  // AbilityStandard.OnCastOnTarget → its behaviours → UberEffectEmitter → HitEffectOptions.OnCastOnTarget), so the hit
  // effects of the emitter beside a shooting ability (castOpt t: 3, char_modes.py) start on the target at the 'atk' — the
  // shot —, not at the projectile's hit: 烛煌 S3's falling fire (also when its target dies before the bolt lands), 录武官,
  // 能天使 S2 / S3. Before, they played at the 'dmg' with the projectile's own hits.
  /**
   * Whether hit `n` of mode `mode` starts at the shot (shotHitFx plays it, not the hits).
   * @param {View} v
   * @param {number} mode
   * @param {string} n
   */
  const shotHit = (v, mode, n) => castTiming(bindOf(v), mode, n)?.t === 3;
  /**
   * The shot ('atk' on `tgt`) of `src` in `mode`: its hits that start at the cast on the target.
   * @param {View} src
   * @param {View | null | undefined} tgt
   * @param {number} mode
   * @param {string | null | undefined} kind
   */
  function shotHitFx(src, mode, kind, tgt) {
    if (!tgt || tgt.alive === false || tgt.remove) return;
    const c = src._fxCast?.mode === mode ? src._fxCast : null;
    const names = withGroup(boundFor(src, mode, 'hit', kind).names, c?.group?.hit).filter((n) => shotHit(src, mode, n));
    if (names.length) hitFx(src, tgt, names.slice(0, MAX_HIT_FX), c);
  }
  // 2026-11-01 (maintainer report 「애쉬락·혼의 투사체도 날아가는 도중에 적이 죽으면 사라진다」, official client): every shell of the
  // 要塞 operators (projectile_chr_ashlok / _s2, projectile_chr_horn / _s2 / _s3: ParacurveMovement) carries its blast as
  // `_effectsWhenReached` alone (`_effectsWhenHit` empty, `_forceReachTargetGround` 1) — the client plays it where the shell
  // reaches the ground (EffectBehaviour.OnProjectileReached), whether its target still lives or not, and the sim lands the
  // splash there (ai.js `hitDead`). The blast played at the target's 'dmg' (attackHit), so a target that died in flight left
  // the shell to vanish without it. Other splash shots keep that path: their hits are `_effectsWhenHit` (格雷伊 projectile_greyy),
  // which the client plays on a live target only.
  // 2026-11-16: which shells do so is the projectile's own data, not the 要塞 sub-profession — its shot record's `ground`
  // (shotGroundOf: the `_effectsWhenReached` of an EffectBehaviour with `_forceReachTargetGround` / `_followTargetGround`,
  // tools/local-extract/enemy_projectiles.py reach_ground), the names among its hits that land on the ground.
  /**
   * The reach effects of `src`'s flying shot of kind `kind` at `tgt` (not a blow at an enemy it blocks) made on the ground, or null.
   * @param {View | null | undefined} src
   * @param {View | null | undefined} tgt
   * @param {string} kind
   */
  function shellGround(src, tgt, kind) {
    if (!src || !tgt || !/** @type {Readonly<Record<string, unknown>>} */ (PROJ)[kind] || kind === 'boomerang') return null;
    return shotGroundOf({ lookupDef: unitDef }, src);
  }
  // 2026-11-16 (official client — EffectBehaviour.OnProjectileReached with `_forceReachTargetGround`, Effect._InitLocation):
  // the shell flies to its target's hit mount point (BasicMovement.OnInit: the target ILocatable's mapPositionV3 — shotTo
  // here, its trail's end) and its reach effects are created at a FixedPosition of the shell's own board x, y there, at the
  // ground (the target's `m_targetGroundPosZ`; GROUND_CENTER, these blasts' `_spawnLocation`, takes the tile's height under
  // it). The hit point stands h cos 30° rows behind the root on the model's plane (fxpoints.js onModelPlane), so the blast
  // sits that far behind the target's feet — not at the feet, where both of these paths put it before.
  /**
   * Where a shell aimed at unit `tgt` makes its ground reach effects: under its trail's end, on the ground the target stands on.
   * @param {View} tgt
   */
  function shellLand(tgt) {
    if (!tgt.info) return { x: tgt.x, y: tgt.y, z: tileTop(tgt.x, tgt.y) };   // (a spot: atkSpot)
    const p = shotTo(tgt);
    return { x: p.x, y: p.y, z: tgt.z || 0 };
  }
  /**
   * The shot ('atk' of kind `kind` on `tgt`, its record `a` on lastAtk — `ground` from its 'atk') of `src`: at its flight's
   * end, its ground reach effects where `tgt` was when `tgt` died in flight and nothing played them on it meanwhile.
   * @param {View} src
   * @param {View} tgt
   * @param {string} kind
   * @param {AtkRec | null | undefined} a
   */
  function reachFx(src, tgt, kind, a) {
    if (!a?.ground) return;
    const dist = Math.hypot(tgt.x - src.x, tgt.y - src.y);
    const v = shotSpeedOf({ lookupDef: unitDef }, src, tgt, dist);
    if (v === 0) return;
    const tid = ownerOf(tgt), key = `${ownerOf(a.src)}:${tid}`;
    const fly = shotFlightOf({ lookupDef: unitDef }, src, tgt, emodeName(tgt)) ?? dist;   // the sim's flight (trailShot)
    castsDelayed.push({ t: clockS + Math.max(0.04, fly / (v || projSpeed(kind))), run: () => {
      if (tgt.alive !== false && !tgt.remove && !gone.has(tid)) return;   // a live target: its 'dmg' plays them
      if ((lastHit.get(key) ?? -9) >= a.t) return;   // already played on it (the shell that killed it)
      attackHit(a, tgt, tid, lastAtk, null, true);
    } });
  }
  /**
   * 2026-11-16, official client (docs/rules/fx.md 「포트리스 포탄의 폭발은 떨어진 자리에」 혼 S2 과부하): the attack `a` (its
   * lastAtk record, marked `reach` at its 'atk') reaching `tgt`, the unit it was fired at — its operator's kit plan
   * 'shellReach' (render/fx/kitofficial.js), once: a projectile's ON_REACHED_TARGET actions run on its trace target. A target
   * that died in flight gets none (reachFx plays the blast alone) [추정·엔진: whether the projectile's ObjectPtr still holds a
   * killed enemy when it reaches].
   * @param {View} tgt
   * @param {Views} views
   * @param {AtkRec} a
   */
  function shellReachFx(a, tgt, views) {
    const by = ownerOf(a.src), id = ownerOf(tgt);
    if (by == null || id == null) return;
    officialKitFx(['fx', 'shellReach', tgt.x, tgt.y, { src: by, id }], views);
  }
  /**
   * The swing-start cast-target effects of cast `c` (mode `mode`, attack kind `kind`) on `tgt`, or at the strike without one.
   * @param {View} v
   * @param {View | null} tgt
   * @param {FxCast} c
   * @param {number} mode
   * @param {string | null | undefined} kind
   * @param {boolean} [strike]
   */
  function castTgtFx(v, c, mode, kind, tgt, strike = false) {
    if (c.skip) return;
    /** @type {string[] | null | undefined} */
    let names;
    if (strike) { names = c.ctLate; c.ctLate = null; } else {
      names = withGroup(boundFor(v, mode, 'hit', kind).names, c.group?.hit).filter((n) => swingTarget(v, mode, n));
      tgt ||= lastTarget(v);
      if (names.length && !tgt) { c.ctLate = names; return; }
    }
    if (!names?.length || !tgt || tgt.alive === false || tgt.remove) return;
    for (const n of names) {
      const opt = castTiming(bindOf(v), c.mode, n);
      if (opt?.once && c.fired.has(n)) continue;
      c.fired.add(n);
      const loop = opt?.o === 0;
      const end = !loop ? null : opt.e === CAST_EVENT.SPELL_ON || opt.e === CAST_EVENT.SPELL_END ? Math.max(c.hitAt, clockS) : c.end;
      const go = () => {
        if (v._fxCast !== c || v.alive === false || tgt.alive === false || tgt.remove) return;
        play(v, 'attackHit', 0, { at: tgt, names: [n], tag: loop ? 'castLoop' : 'cast', until: end, speed: c.speed, cast: c });
      };
      const delay = c.first && /** @type {number} */ (opt?.d) > 0 ? /** @type {{ d: number }} */ (opt).d / c.speed : 0;
      if (delay > 0) castsDelayed.push({ t: clockS + delay, run: go }); else go();
    }
  }
  /**
   * 2026-11-11, official client: a skill ability's swing-start CastTargetEffectOptions (modes.json skills[i].castTgt, timed by
   * castTgtOpt — char_modes.py skill_effects): created on its cast target as the skill's attack starts its cast — 酒神 S1
   * skchr_phatm2_1 (a next-attack skill: the sim's 'skill' on, then that attack's 'swing') puts its aim marks
   * phatm2_skill_01_hit_aim_01 / _hit_02_aim_01 over the target then. Before, they sat in skills[i].target and waited
   * PENDING_S for a damage at the skill's start, half a second before her strike, so they never played.
   * @param {View} v
   * @param {View | null | undefined} tgt
   * @param {FxCast} c
   */
  function skillCastTgtFx(v, c, tgt) {
    if (!v._fxSkillOn || c.skip) return;
    const sk = skillBind(v), names = extracted(v, sk?.castTgt).filter((n) => !KIT_OWNED.has(n));
    tgt ||= lastTarget(v);
    if (!names.length || !tgt || tgt.alive === false || tgt.remove) return;
    for (const n of names) {
      const loop = /** @type {FxSkill} */ (sk).castTgtOpt?.[n]?.o === 0;   // (sk: `names` needs it)
      play(v, 'attackHit', 0, { at: tgt, names: [n], tag: loop ? 'castLoop' : 'cast', until: loop ? c.end : null, speed: c.speed, cast: c });
    }
  }
  /**
   * The clip group of a new cast of `v` (modes.json clipFx[mode], fxmap.js clipGroup — 비나 빅토리아's Attack_1 / Attack_2
   * cast siege2_attack_start_01 / _02): the group of the attack clip its model plays; its extracted cast / hit names. And
   * (2026-10-21) the child of the mode's ability group the attack casts (altFx, fxmap.js altGroup — 迷迭香 Attack_A / _B,
   * 凛御银灰 AttackA / B / C, 仇白's blocked-enemy Combat_A / _B): its own cast / hit / shot-start effects (`start`). And
   * (2026-10-21) the ability cast in place of the mode's attack (fxmap.js modePart): the mode talent of the swing's signal
   * `sig` (寒芒克洛丝's 中的 arrow — `replace`: its cast instead of the attack's), else the per-side child for target `tgt`
   * (凯尔希·思衡托 S2: HealAlly at an ally, AttackEnemy at an enemy; no target: its last one). `part`: such an ability, whose
   * list is the official one even when empty (2026-12-14: 遥's ShieldOnly casts nothing — no name-rule attack start for it).
   * @param {View} v
   * @param {number} mode
   * @param {string | null} [sig]
   * @param {View | null} [tgt]
   */
  function castGroup(v, mode, sig = null, tgt = null) {
    const bind = bindOf(v);
    const cf = Number.isInteger(mode) && mode >= 0 ? bind?.clipFx?.[mode] : null;
    const af = Number.isInteger(mode) && mode >= 0 ? bind?.altFx?.[mode] : null;
    const t = tgt || lastTarget(v);
    const part = modePart(bind, bundleOf(v)?.prefabs, mode, sig, t?.info?.side ? t.info.side !== 'enemy' : null);
    if (part) return { cast: part.cast, hit: [], start: [], replace: part.replace, part: true };
    if (!cf && !af) return null;
    let clip = null;
    try { const a = v.actor, ac = a?._attackClip?.(); clip = ac ? (/** @type {NonNullable<typeof a>} */ (a)._loopOf ? /** @type {NonNullable<typeof a>} */ (a)._loopOf(ac) : ac.loop) : null; } catch { /* none */ }
    const g = cf ? clipGroup(cf, clip, v._fxClipLast ?? -1, Math.random()) : null;
    if (g) v._fxClipLast = g.index;
    const h = af ? altGroup(bind, mode, clip, !!v._fxCombat, v._fxAltLast ?? -1, Math.random()) : null;
    if (h) v._fxAltLast = h.index;
    if (!g && !h) return null;
    return { cast: extracted(v, [...(g?.cast || []), ...(h?.cast || [])]), hit: extracted(v, [...(g?.hit || []), ...(h?.hit || [])]),
      start: extracted(v, h?.start || []) };
  }
  /** @param {string[]} names @param {string[] | null | undefined} more */
  const withGroup = (names, more) => (more?.length ? [...new Set([...names, ...more])] : names);
  /**
   * The cast list of a cast whose own list is `own` and group `g` (castGroup): a `replace` group's alone.
   * @param {string[]} own
   * @param {FxCast['group']} g
   */
  const castOf = (own, g) => (g?.replace ? /** @type {string[]} */ (g.cast) : withGroup(own, g?.cast));
  /**
   * An attack's hits on `tgt` (its mode's hit list): a looping one (modes.json hitLoop) ends at its `_endEvent` — the cast's
   * end for ON_CAST_END / ON_ATTACK_FINISH (엑시아 angle_attack_01_hit, `_convertCastEndToAttachFinish`), at once for
   * ON_SPELL_ON / _END — or with the next cast, a 麻痹 cut or its owner's death; a CastTargetEffectOptions one (castTgt:
   * 실버애쉬 더 레인프로스트 svash2_attack_hit_01) plays at the ability's speed, the others at 1.0.
   * @param {View} src
   * @param {View | Anchor} tgt
   * @param {string[]} names
   * @param {FxCast | null | undefined} c
   */
  function hitFx(src, tgt, names, c) {
    const bind = bindOf(src), fast = new Set(bind?.castTgt || []);
    const plain = /** @type {string[]} */ ([]), quick = /** @type {string[]} */ ([]);
    for (const n of names) {
      const e = hitLoopEnd(bind, n);
      if (e == null) { (fast.has(n) ? quick : plain).push(n); continue; }
      const until = e === CAST_EVENT.SPELL_ON || e === CAST_EVENT.SPELL_END ? clockS : c?.end != null && c.end > clockS ? c.end : undefined;
      play(src, 'attackHit', 0, { at: tgt, names: [n], aim: src, tag: 'castLoop', until, cast: c });
    }
    if (plain.length) play(src, 'attackHit', 0, { at: tgt, names: plain, aim: src });
    if (quick.length) play(src, 'attackHit', 0, { at: tgt, names: quick, aim: src, speed: c?.speed || 1 });
  }
  /**
   * 2026-12-10, official client: a summon's attack that is one ChannelingMeleeAttack cast (the sim's fx 'channel': 悲叹的仆役's
   * 怨火缠身) — its ON_CAST_START cast effects as it starts, held until the cast finishes (castOpt `e` 3: over, cut by a stun, or
   * detached with its mode); its strikes are spells of this one cast (strikeFx `held`), no casts of their own.
   * @param {View | null | undefined} v @param {{ on?: unknown, dur?: unknown }} o
   */
  function castChannel(v, o) {
    if (!v || !isOp(v) || !bundleOf(v)) return;
    if (!Number(o.on)) { if (v._fxCast?.held) endCast(v); return; }
    const mode = attackModeOf(v);
    const c = beginCast(v, 0, mode);
    c.held = true;
    c.skip = false;   // (never throttled after its last attack: ATTACK_GAP_S)
    c.end = clockS + (Number(o.dur) || 0);
    playCast(v, c, boundFor(v, mode, 'cast', null).names.filter((n) => phaseOf(v, mode, n) === 'swing'));
  }
  /**
   * 麻痹 interrupted `v`'s cast (sim fx 'palsy' { id } — client `Enemy.CanDoAbilitySpellOn` → `FinishIfNot(PALSY)`):
   * `EffectOptions.OnCastFinish` with reason PALSY ends every effect that cast's options made, the one-shots
   * too (`_ClearAllEffects`), and the delayed ones never start.
   * @param {View | null | undefined} v
   */
  function cutCast(v) {
    const c = v?._fxCast;
    if (!c) return;
    c.cut = true;
    for (const l of live) if (l.cast === c && !l.inst.stopping) l.inst.stop();
    v._fxCast = null;
  }
  function stepCasts() {
    for (let i = castsDelayed.length - 1; i >= 0; i--) if (clockS >= castsDelayed[i].t) castsDelayed.splice(i, 1)[0].run();
  }
  /**
   * (2026-10-10, maintainer report: 号角's blocked enemies got her ranged blast) the bound `role` effects of mode `mode`
   * for an attack of projectile kind `kind`: a 要塞 mode (modes.json `fortress`, char_modes.py — charpack MeleeAttack /
   * BlockedMeleeAttack vs RangedAttack) casts and hits with its melee abilities' effects while it blocks (the sim's
   * 'swing' / 'atk' kind 'none'), its ranged ones' (+ the projectile's hit) otherwise; any other mode its whole list.
   * `split` tells whether the 要塞 lists answered (then no name-mapped stand-in either).
   * @param {View} v
   * @param {number | null} mode
   * @param {'cast' | 'hit'} role
   * @param {string | null | undefined} kind
   * @param {boolean} [combat]
   */
  function boundFor(v, mode, role, kind, combat = !!v._fxCombat) {
    // 2026-10-21: a mode with a COMBAT state ability: its effects on a swing at an enemy it blocks (fxmap.js combatEffects)
    const cs = combatEffects(bindOf(v), bundleOf(v)?.prefabs, mode, role, combat);
    if (cs) return { names: cs, split: true };
    const f = fortressEffects(bindOf(v), bundleOf(v)?.prefabs, mode, role, kind);
    if (f) return { names: f, split: true };
    const names = mode != null ? bound(v, mode, role) : [];
    const kit = role === 'cast' ? KIT_CAST : role === 'hit' ? KIT_HIT : null;
    return { names: kit ? names.filter((n) => !kit.has(n)) : names, split: false };
  }
  /**
   * A swing starts: the cast effects of ON_CAST_START (the mode's, or the name mapping's attack start without bindings).
   * @param {View} src
   * @param {Views} views
   * @param {number} windup
   * @param {string | null} [kind]
   * @param {string | null} [sig]
   * @param {unknown} [faceId]
   * @param {boolean} [first]
   */
  function swingFx(src, windup, views, kind = null, sig = null, faceId = null, first = false) {
    if (!isOp(src) || !bundleOf(src)) return;
    skillByFlag(src, views);
    const mode = attackModeOf(src);   // 2026-11-16: a mode-less skill's attack swings in the Default mode
    const c = beginCast(src, windup, mode, first);
    if (src._fxSkillCast && src._fxSkillCast.t < clockS) endSkillCast(src);   // (the swing in the 'skill' event's tick is that cast's own)
    const face = faceId != null ? views.get(faceId) || null : null;   // the main target ('D' / 'F': none)
    c.sig = sig;
    c.group = castGroup(src, mode, sig, face);
    if (c.skip) return;
    const { names: own, split } = boundFor(src, mode, 'cast', kind);
    const cast = castOf(own, c.group);
    inputFx(src, c, mode, 'swing', face);
    castTgtFx(src, c, mode, kind, face);
    skillCastTgtFx(src, c, face);
    if (cast.length || split) { playCast(src, c, cast.filter((n) => phaseOf(src, mode, n) === 'swing')); return; }
    // no mode binding: the name mapping's attack start, at the swing like the client's ON_CAST_START majority [추정] — not for an
    // ability the bindings name (castGroup `part`: 遥's ShieldOnly, the bubble with nothing to attack, has no cast effect)
    if (!c.group?.part && (!src._fxSkillOn || sharedSkill(src))) play(src, 'attackStart', 0, { tag: 'cast' });
  }
  /**
   * The strike ('atk' on `tgt`): the cast effects of ON_SPELL_ON / ON_SPELL_END; the swing's own when no swing was
   * announced. Its first target is the cast's main target (input-target effects, lastTarget). `spell` (the 'atk' 8th
   * field, 1, 2 …): a later spell of the cast that struck last, sent as an attack of its own (spellFx) — no cast of its own.
   * @param {View} src
   * @param {number} mode
   * @param {string | null} [kind]
   * @param {View | null} [tgt]
   * @param {string | null} [sig]
   * @param {number} [spell]
   */
  function strikeFx(src, mode, kind = null, tgt = null, sig = null, spell = 0) {
    if (spell > 0) { spellFx(src, src._fxCast, mode, kind, sig, spell); return; }
    let c = /** @type {FxCast} */ (src._fxCast);   // (none or another cast: !same, begun below)
    const same = c && c.mode === mode && (c.held || (clockS <= c.hitAt + SWING_SLACK && (c.struckAt == null || clockS - c.struckAt < 0.03))) && (c.sig ?? null) === sig;
    const { names: own, split } = boundFor(src, mode, 'cast', kind);
    if (!same) {   // no 'swing' for this attack: its swing effects now (the moment they had before)
      c = beginCast(src, 0, mode);
      c.sig = sig;
      c.group = castGroup(src, mode, sig, tgt);
      if (!c.skip) {
        const cast = castOf(own, c.group);
        if (cast.length || split) playCast(src, c, cast.filter((n) => phaseOf(src, mode, n) === 'swing'));
        else if (!src._fxSkillOn && !c.group?.part) play(src, 'attackStart', 0, { tag: 'cast' });
        inputFx(src, c, mode, 'swing', tgt);
        castTgtFx(src, c, mode, kind, tgt);
        skillCastTgtFx(src, c, tgt);
      }
    }
    if (c.struckAt != null && clockS - c.struckAt < 0.03) return;   // another target of the same strike
    c.struckAt = clockS;
    if (tgt) src._fxTgt = ownerOf(tgt);
    if (c.ctLate) castTgtFx(src, c, mode, kind, tgt, true);
    const cast = castOf(own, c.group);
    if (!c.skip && cast.length) playCast(src, c, cast.filter((n) => phaseOf(src, mode, n) === 'strike'));
    inputFx(src, c, mode, 'strike', tgt);
  }
  /**
   * 2026-11-17, official client (`AbilityStandard._DoCast`: after each spell `spellCnt` + 1, and while `CheckAnotherSpell`
   * holds — MultiRangedAttack / MultiMeleeAttack `_additionalTimes` — it waits `_triggerDelta` and calls `OnSpellStart`
   * again, which sends ON_SPELL_ON each time; `CastEffectOptions.OnEvent` plays its effect at every start event but an
   * `_onlyOnce` one's second): spell `n` (1, 2 …) of cast `c` plays the cast's ON_SPELL_ON cast and input-target effects
   * again — the once-per-cast ones not (playCast). The sim sends a later spell either as a numbered strike of the same
   * attack (the 'dmg' 8th field, 能天使 S2 / S3's shots: all with the first) or as an attack of its own (the 'atk' 8th field,
   * 霍尔海雅 S2's nine shots 0.05 s apart); each spell number plays once per cast, whatever the targets. Before, the
   * strikes of one 'atk' played them once, and an 'atk' of its own began another cast (its swing effects again, the loops cut).
   * @param {View} src
   * @param {FxCast | null | undefined} c
   * @param {number} mode
   * @param {string | null | undefined} kind
   * @param {string | null | undefined} sig
   * @param {number} n
   */
  function spellFx(src, c, mode, kind, sig, n) {
    if (!c || c.skip || src._fxCast !== c || c.mode !== mode || (c.sig ?? null) !== (sig ?? null) || c.struckAt == null) return;
    if (!(n > (c.spell ?? 0))) return;
    c.spell = n;
    c.struckAt = clockS;
    // the cast does not end before its last spell (_DoCast: ON_SPELL_END and the post-delay come after it) [추정·엔진: how long
    // the post-delay runs after a later spell — the clip's remainder or a wait of its own — not read]
    if (c.end != null && c.end < clockS) c.end = clockS;
    const bind = bindOf(src);
    /** @param {string} x */
    const on = (x) => castTiming(bind, mode, x)?.s === CAST_EVENT.SPELL_ON;
    const cast = castOf(boundFor(src, mode, 'cast', kind).names, c.group).filter(on);
    if (cast.length) playCast(src, c, cast);
    inputFx(src, c, mode, 'spell');
  }

  /**
   * 2026-10-16: the effects a mode's shot plays on its target as it leaves (modes.json `tgtStart[mode]`, char_modes.py — the
   * projectile's `_effectsToTargetWhenStart`): 银灰's svrash_attack_01_trail, 迷迭香's rosmon_attack_A_hit_01 / S2's
   * rosmon_skill_02_range / S3's rosmon_skill_03_B_hit_01, 溯光星源 S3's halo2_skill_03_trail_01. Before, nothing played them
   * (迷迭香 S2's range looped on her by the `_range` name rule — fxmap.js activationEffects now leaves it to this).
   * @param {View} src
   * @param {View} tgt
   * @param {number} mode
   * @param {boolean} [shot]
   */
  function shotStartFx(src, tgt, mode, shot = false) {
    const sg = strikeGroups(src, mode, shot);
    // an attack whose strikes shoot projectiles of their own: each one's (strikeGroups `starts`), else the mode's shot's
    let names = sg?.starts ? extracted(src, [...new Set(sg.starts.flat())]) : bound(src, mode, 'tgtStart');
    // (2026-10-21) and the shot of the ability group's child this attack cast (castGroup `start`: 迷迭香 Attack_B's)
    const c = src._fxCast?.mode === mode ? src._fxCast : null;
    if (c?.group?.start?.length) names = [...new Set([...names, ...c.group.start])];
    if (names.length) play(src, 'attackHit', 0, { at: tgt, names, aim: src });
  }

  // ---- a skill projectile's lasting reach effects (2026-10-10, official client: 쏜즈 더 로드스타) -------------
  // modes.json skills[i].zone (char_modes.py): the client's `EffectBehaviour.OnProjectileReached` creates
  // the projectile's `_effectsWhenReached` where it lands — parented to its body with `_setReachEffectOnProjectile` (S2's
  // drifting alchemy unit), fixed there otherwise (S1, S3) — and, with `_clearReachedEffectWhenStop`, ends them at
  // `OnProjectileStop`; `ScalableAuraHitBehaviour` makes its `_effectKey` under the projectile's body
  // scaled to its range and ends it at the stop. The sim's area of that projectile is its 'zone' fx event (x, y,
  // r / radius, duration / dur; a `key`-ed one re-sent each second as it drifts and grows): the effects play there and stop
  // when its time is up. The aura's scale follows the radius from the first event's [추정: the prefab is drawn for the
  // thrown radius]. 引星棘刺, 锡人, 号角 S1, 波登可 S2 have such projectiles.
  /** @type {Map<string, ZoneRec>} */
  const zones = perBattle(new Map());   // `${caster}:${key}` → { at, vx, vy, st, until, r0, list: [live entries], aura: Set }
  // 2026-11-16 (official client — EffectBehaviour.OnProjectileReached, Effect.Play(ILocatable), Effect._InitLocation): without
  // `_forceReachTargetGround` / `_followTargetGround` / `_useTraceTargetWhenReach` the reach effects are created on the
  // projectile itself, at its mapPositionV3 where it reached, and a `_spawnLocation` 0 NONE prefab without `_overwriteHeight`
  // stays there. 号角 S1's flare (projectile_chr_horn_s1_light, horn_skill_01_hit_02 / _buff) flies beside the shell
  // (skchr_horn_1 RangedAttack_Light, the same ParacurveMovement) to the target's hit mount point: it stands at the shell's
  // end (its trail's end, shotTo), up in the air over the target — not on the ground under the sim's spot.
  /**
   * The unit the attack's shot of `src` that carried this zone at (x, y) flew to (taken within 3 s, near the spot), once.
   * @param {View} src
   * @param {number} x
   * @param {number} y
   */
  function shotAimOf(src, x, y) {
    const a = src._fxShotAim;
    if (!a || clockS - a.t > 3) return null;
    src._fxShotAim = null;
    const t = a.tgt;
    return Number.isFinite(Number(t?.x)) && Math.hypot(Number(t.x) - x, Number(t.y) - y) < 1 ? t : null;
  }
  // 2026-11-16 (official client — RangedAttack `_projectileDestination` 0, BasicMovement.OnInit / GetTraceTargetMapPosition,
  // EffectBehaviour.OnProjectileReached with `_followTargetGround`): 그레이 더 라이트닝베어러 S2's orb (projectile_chr_greyy2_s2,
  // TRACE_TARGET_WITH_SPEED) traces its target's hit mount point, and its reach effect greyy2_skill_02_range (`_spawnLocation`
  // 5) is made at the orb's board x, y where it reached, on the ground its target stands on — shellLand, as a shell's blast.
  // The kit's 'zone' names the spot of its strike (the target's root then), not the target: the enemy standing there.
  /**
   * The ground enemy within 1 tile of (x, y) a zone of `src` is thrown at, when its skill's shot makes the zone's `fx` on the ground (opShot `ground`), else null.
   * @param {View} src
   * @param {Views} views
   * @param {number} x
   * @param {number} y
   * @param {string[]} fx
   */
  function groundZoneTarget(src, x, y, fx, views) {
    let def;
    try { def = unitDef(src.info) ?? null; } catch { def = null; }
    const g = opShot(def, true, skillIdx(src))?.ground;
    if (!Array.isArray(g) || !fx.some((n) => g.includes(n))) return null;
    let best = null, bd = 1;
    for (const v of views.values()) {
      if (v?.info?.side !== 'enemy' || v.info.motion === 'FLY' || v.alive === false || v.remove) continue;
      const d = Math.hypot(Number(v.x) - x, Number(v.y) - y);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }
  /** @param {Ev} e @param {Views} views */
  function zoneFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]);
    if (!o || typeof o !== 'object' || failed) return false;
    const src = /** @type {View} */ (views.get(o.id));
    if (!isOp(src) || !bundleOf(src)) return false;
    const z = skillBind(src)?.zone;
    const fx = extracted(src, z?.fx), aura = extracted(src, z?.aura);
    if (!fx.length && !aura.length) return false;
    ownFx.add(e);
    const x = Number(e[2]), y = Number(e[3]), dur = Math.max(0, Number(o.duration ?? o.dur) || 0), r = Number(o.r ?? o.radius) || 0;
    // (2026-11-19) `life`: the thrown projectile's own time when it differs from the area's `duration` (引星棘刺 S3's unit,
    // `_clearReachedEffectWhenStop`: its reach effects end as it stops — its reach + projectile_delay_time, kit op-thorn2.js)
    const life = Number(o.life) > 0 ? Number(o.life) : dur;
    const until = clockS + (life > 0 ? life : 3);
    const k = o.key != null ? `${o.id}:${o.key}` : null;
    const rec = k ? zones.get(k) : null;
    if (rec) {
      const dt = clockS - rec.st;
      // (2026-12-11) `v`: one thrown (`flight`) has reached, here, and drifts at `v` tiles / s from now on (引星棘刺 S2)
      const v = Array.isArray(o.v) ? o.v : null;
      if (rec.onProj && (v || dt > 1e-3)) { rec.vx = v ? Number(v[0]) || 0 : (x - rec.sx) / dt; rec.vy = v ? Number(v[1]) || 0 : (y - rec.sy) / dt; rec.at.x = x; rec.at.y = y; }
      rec.sx = x; rec.sy = y; rec.st = clockS; rec.until = until;
      for (const l of rec.list) {
        zoneEnd(l, until, !rec.aura.has(l));
        if (rec.aura.has(l) && rec.r0 > 0 && r > 0) l.inst.object.scale.setScalar(r / rec.r0);
      }
      return true;
    }
    // (2026-12-02) a timed skill's one thrown projectile (modes.json skills[i].throw: 截云 S2's disc, ProjectileToTileAbility
    // `_waitForProjectileInvalid`), sent at the throw with the sim's `flight`: flown to the spot, its reach effects as it lands
    const flight = Number(o.flight) > 0 ? Number(o.flight) : 0;
    const thrown = flight ? extracted(src, skillBind(src)?.throw)[0] ?? null : null;
    // 2026-11-16 (official client): a zone an attack's shot carried (号角 S1's flare) stands where that shot ended (shotAimOf)
    const aim = thrown ? null : shotAimOf(src, x, y);
    // 2026-11-16 (official client): one its skill's shot makes on the ground stands under where the shot reached (groundZoneTarget)
    const foe = aim || thrown ? null : groundZoneTarget(src, x, y, fx, views);
    const at = aim ? shotTo(aim) : { x, y, z: 0 };
    const floor = aim ? Number(aim.z) || 0 : null;
    /** @type {ZoneRec} */
    const nrec = { at, onProj: !!/** @type {{ onProj?: boolean }} */ (z).onProj, vx: 0, vy: 0, sx: x, sy: y, st: clockS, until, r0: r, list: [], aura: new Set() };
    if (k) zones.set(k, nrec);
    const bundle = /** @type {FxBundle} */ (bundleOf(src)).bundle;
    const put = () => {
      if (foe) nrec.at = shellLand(foe);   // as it lands: the orb traced the target there
      for (const n of [...fx, ...aura]) {
        // (2026-11-17) her shot's reach effects are hers: a unit drawn in a skin plays the skin's (spawn `hook`)
        // (2026-11-26, user report 「패신저 S3 장판이 1~3초 만에 사라짐」) pinned: the area ends at its own `until` (zoneEnd), never
        // by the live caps — a 4 s storm is not lasting (isLasting), so it counted as a short effect and its strikes' hits past
        // MAX_INSTANCES ended it first (liveOverCap: the oldest short one), with no finish
        spawn(bundle, n, nrec.at, { owner: null, buff: false, until: nrec.until, pinned: true }, { over: false, floor, hook: src }).then((l) => {
          if (!l) return;
          nrec.list.push(l);
          if (aura.includes(n)) nrec.aura.add(l);
          zoneEnd(l, nrec.until, !nrec.aura.has(l));
        });
      }
    };
    // 2026-10-21: a skill without an attack in its window (锡人, 波登可 S2, 引星棘刺) throws its projectile here first — the reach
    // effects play as it lands (OnProjectileReached); one that an attack already carried (号角 S1: takeShot) does not fly again
    const s = src._fxShot;
    const fly = thrown ? skillShotOut(src, { x, y, z: 0 }, null, null, { name: thrown, dur: flight })
      : !aim && s && (s.t == null || s.t === clockS) ? skillShotOut(src, foe ?? { x, y, z: 0 }, null, null, null, flight) : -1;
    if (fly >= 0) { /** @type {{ t: number | null }} */ (s).t = clockS; castsDelayed.push({ t: clockS + fly, run: put }); } else put();
    return true;
  }
  /**
   * A zone effect's end at `until`. A reach effect (`fx`) is finished as the client's `EffectBehaviour.OnProjectileStop`
   * does (→ `Effect.FinishMe`): gone its prefab's `_delayToFinish` later (def.finish; none: at
   * once) — 2026-10-17 (maintainer report 「패신저 S3 이펙트가 스킬이 끝났는데도 안 사라짐」): stopped, pasngr_skill_03_range's
   * cloud (a 50 s particle) kept the whole field on the board for 46 s more. The aura stops emitting at `until`, as before.
   * @param {LiveEntry} l
   * @param {number} until
   * @param {boolean} finish
   */
  function zoneEnd(l, until, finish) {
    l.until = until;
    if (!finish) return;
    const fin = Number(l.inst.def?.finish);
    l.finishAt = until + (fin > 0 ? fin : 0);
  }
  // ---- a storm's chain strikes (2026-10-16, 异客 S3) -------------------------------------------------------------
  // modes.json skills[i].chain (char_modes.py): projectile_chr_pasngr_s3's chain graphic plays its `_specialHitEffect`
  // (pasngr_skill_03_hit) on the first unit of each strike (`_playSpecialEffectOnFirstOne`) and its `_mainEffect` line
  // (pasngr_attack_line) through the struck units — one line per strike, at their feet (skills[i].chain.hit 0: chainLine
  // below); the projectile's `_effectsWhenHit` (skills[i].target) go on every one. The sim sends each hop as kit fx
  // 'lightning' { id, src, i, from } (i 0: the unit the storm struck). false → render/fx.js's procedural bolt.
  const strikes = perBattle(new Map());   // operator id → its storm strikes so far (one line each)
  /** @param {Ev} e @param {Views} views */
  function chainFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]);
    if (!o || typeof o !== 'object' || failed) return false;
    const src = /** @type {View} */ (views.get(o.src)), tgt = views.get(o.id);
    if (!tgt || !isOp(src) || !bundleOf(src)) return false;
    const sk = skillBind(src), c = sk?.chain;
    if (!c) return false;
    ownFx.add(e);
    const names = [...(Number(o.i) === 0 ? extracted(src, c.first) : []), ...extracted(src, sk.target)];
    if (names.length) play(src, 'attackHit', 0, { at: tgt, names, aim: src });
    if (Number(o.i) === 0) strikes.set(o.src, (strikes.get(o.src) || 0) + 1);
    const from = o.from != null ? views.get(o.from) : null;
    const line = from ? extracted(src, c.line)[0] : null;
    if (line && camRef) chainLine(`storm:${o.src}:${strikes.get(o.src) || 0}`, /** @type {FxBundle} */ (bundleOf(src)).bundle, line, /** @type {View} */ (from), tgt, c.hit === 1, src);
    return true;
  }
  // ---- a chain shot's line (2026-10-16, official client, docs/rules/fx.md 「연쇄 공격」) ------------------------------
  // Client ChainLightningHitBehaviour (DoSelectTargetToHit, OnProjectileReached): the shot reaching
  // its first unit hits every unit of the chain at once — each gets the projectile's `_effectsWhenHit` — and its chain
  // graphic, the projectile's first ChainLightningEffectBehaviour (`get_effect`: GetComponent), draws its
  // `_mainEffect` once (PlayLineEffect): made at the projectile, every LineRenderer of it gets one point per struck
  // unit in order — the shooter is not on it —, set once (they do not follow the units): the unit's hit point
  // (`Entity.hitPoint`) with `_playEffectOnHitPoint`, else its transform's position (modes.json `chainHit[mode]` /
  // skills[i].chain.hit, char_modes.py); the projectile's stop finishes it (OnProjectileStop). The sim sends each
  // bounce as 'atk' [previous unit, next unit, 'chain' | 'chainHeal', null, shooter, the chain's first unit] (ai.js, 溯光星源
  // S1's kit), every bounce of a chain in one moment: they make one line; the next unit's 'dmg' plays the mode's hit
  // effects (lastAtk). Before, a bounce went down the attack path of its previous unit — an enemy's own attack cast effects
  // (estrikeFx), a healed ally's (strikeFx) —, render/fx.js drew a purple beam for it (now only without the line:
  // arrowKind), and then (0a7c6f4d) one line per bounce from hit point to hit point, following the units.
  const CHAIN_LINE_S = 0.5;     // the line prefabs' `_delayToFinish` after the projectile stops (official client, rules/fx.md)
  const aimed = perBattle(new Map());      // `${shooter}:${target}` → { t, mode }: its last attack at that unit (the chain it starts)
  const chainLines = perBattle(new Map()); // `${shooter}:${first unit}` (or the storm strike's) → { t, pts, l }: the line of a chain now
  const chainAtks = new WeakSet(); // bounce 'atk' tuples drawn here (arrowKind)
  /**
   * A struck unit's point on a chain's line: its hit point, or where its entity stands (`transform.position`).
   * @param {View} v
   * @param {boolean} hit
   */
  function chainPoint(v, hit) {
    if (hit) return elinePoint(v, 1, { x: 0, y: 0, z: 0 });
    // [추정: a flying enemy's / lifted operator's entity stays on its tile — the client raises its graphic holder]
    return { x: ex(v), y: ey(v), z: Number(v.z) || 0 };
  }
  /**
   * Chain `key`'s line through `from` (its first unit, for a new chain) and `to`, now.
   * @param {string} bundle
   * @param {string} key
   * @param {string} name
   * @param {View} from
   * @param {View} to
   * @param {boolean} hit
   * @param {View | null} [hook]
   */
  function chainLine(key, bundle, name, from, to, hit, hook = null) {
    let c = chainLines.get(key);
    if (c && c.t !== clockS) c = null;
    if (c) {
      if (c.pts.length < 16) c.pts.push(chainPoint(to, hit));
      c.l?.inst.setPath?.(c.pts);
      return;
    }
    if (chainLines.size > 32) for (const [k, x] of chainLines) if (x.t !== clockS) chainLines.delete(k);
    c = { t: clockS, pts: [chainPoint(from, hit), chainPoint(to, hit)], l: null };
    chainLines.set(key, c);
    spawn(bundle, name, { ...c.pts[0] }, { owner: null, buff: false, until: clockS + CHAIN_LINE_S }, { hook }).then((l) => {
      if (!l) return;
      c.l = l;
      l.inst.setPath?.(c.pts);
    });
  }
  /** @param {Ev} e @param {Views} views */
  function chainHop(e, views) {
    const prev = e[1], next = e[2], src = /** @type {View} */ (views.get(e[5]));
    if (!isOp(src)) return;
    const head = e[6] ?? prev;
    const a = aimed.get(`${e[5]}:${head}`);
    // the mode its shot left in (a skill may have ended while it flew), else the one now
    const mode = a && clockS - a.t <= 2.5 ? a.mode : modeNow(src);
    if (e[3] === 'chain') lastAtk.set(next, { src, t: clockS, mode, kind: e[3], shot: false });
    else healAtk.set(next, { src, t: clockS, mode, kind: e[3], shot: false }); // a chain heal's next ally (healHit)
    const from = views.get(prev), tgt = views.get(next);
    if (!from || !tgt || !bundleOf(src) || failed) return;
    // a skill that switches no attack mode (−1) keeps the Default mode's shot (modelessTrail)
    const m = mode != null && mode >= 0 ? mode : 0;
    const line = bound(src, m, 'chain')[0];
    if (!line) return;
    chainAtks.add(e);
    if (camRef) chainLine(`${e[5]}:${head}`, /** @type {FxBundle} */ (bundleOf(src)).bundle, line, from, tgt, bindOf(src)?.chainHit?.[m] === 1, src);
  }
  /**
   * An operator attack `a` (lastAtk / healAtk record) hitting `tgt`: its mode's hit effects (a 要塞's of the attack it made:
   * boundFor; a skill's shot: its projectile's, takeShot), else the name-mapped hit. One impact per attack: the record leaves
   * `map` (a mark's / DoT's later ticks are no attack's hit; audio.js does the same); null for a hit no record waits for.
   * @param {View} tgt
   * @param {AtkRec} a
   * @param {unknown} tid
   * @param {Map<unknown, AtkRec> | null} map
   * @param {number | null} [strike]
   * @param {boolean} [landed]
   */
  function attackHit(a, tgt, tid, map, strike = null, landed = false) {
    // (2026-12-09) a talent's own attack (`sig`) is an ability of its own: its hit is not thinned by the attack's of the same
    // moment (圣约送葬人's 'T.1' shot after his S2 attack on a target that dodged it — both hit in the client)
    const key = `${a.src.id ?? a.src.info?.id}:${tid}${a.sig ? `:${a.sig}` : ''}`;
    const sg = strikeGroups(a.src, a.mode, a.shot);
    const again = !!sg && (a.hitT === clockS || (strike != null && strike > (a.n ?? -1))); // a later strike of the same attack (strikeGroups)
    if (!again && clockS - (lastHit.get(key) ?? -9) < HIT_GAP_S) return;
    lastHit.set(key, clockS);
    if (sg) { a.n = strike ?? (again ? /** @type {number} */ (a.n) + 1 : 0); a.hitT = clockS; } else map?.delete(tid);
    // (2026-10-21) a talent's own attack (`sig`): that ability's hits instead of the mode's (modePart `replace`)
    const tp = a.sig ? modePart(bindOf(a.src), bundleOf(a.src)?.prefabs, a.mode, a.sig, null) : null;
    // (2026-11-12) the attack's per-side child for this target (sideFx: 结城理 S1 俄耳甫斯's HealAlly_Lt50Per on an ally, its
    // MagicAttack on an enemy; 遥's heal / attack): that child's hits only — none is none (no name-mapped stand-in)
    const sp = !tp?.replace && tgt?.info?.side ? modePart(bindOf(a.src), bundleOf(a.src)?.prefabs, a.mode, null, tgt.info.side !== 'enemy') : null;
    let { names: hitList, split } = tp?.replace ? { names: tp.hit, split: true } : sp ? { names: sp.hit, split: true }
      : sg?.base ? { names: extracted(a.src, sg.base), split: false }   // strikes with shots of their own
      : a.shot ? { names: extracted(a.src, skillBind(a.src)?.shotHit), split: false } : boundFor(a.src, a.mode, 'hit', a.kind, !!a.combat);
    if (sg) hitList = [...new Set([...hitList, ...extracted(a.src, sg.g[strikeIndex(sg, /** @type {number} */ (a.n))])])];
    const c = a.src._fxCast?.mode === a.mode ? a.src._fxCast : null; // 2026-10-11: its cast (clip group, loop end, speed)
    const all = withGroup(hitList, c?.group?.hit);
    const hits = all.filter((n) => !swingTarget(a.src, a.mode, n) && !shotHit(a.src, a.mode, n)).slice(0, MAX_HIT_FX);
    // (2026-11-16) the shell's reach effects made on the ground (its 'atk' record's `ground`: shellGround) where it lands
    // (shellLand), its other hits on the target; at the flight's end of a target that died in flight (reachFx: `landed`)
    // only the ground ones — the others are `_effectsWhenHit`, which the client plays on a live target only
    const g = Array.isArray(a.ground) && (tgt?.info || landed) ? a.ground : null;
    if (hits.length) {
      const land = g ? hits.filter((n) => g.includes(n)) : [];
      const on = landed ? [] : g ? hits.filter((n) => !g.includes(n)) : hits;
      if (land.length) hitFx(a.src, shellLand(tgt), land, c);
      if (on.length) hitFx(a.src, tgt, on, c);
      return;
    }
    if (landed) return;
    if (all.some((n) => shotHit(a.src, a.mode, n))) return;   // its hits started at the shot (shotHitFx)
    if (split || bound(a.src, a.mode, 'input').length) return; // its hits are its input-target effects (inputFx), not a name-mapped one
    // (2026-11-12) a mode the form holds is the client's own reading (FORM_HELD_MODES): its hits are its bindings' and its kit's
    // moments (结城理's personas: render/fx/kitofficial.js hit), never the name rule's (his 本体's makoto_attack_a_hit_01)
    if (a.mode > 0 && heldOf(a.src) === a.mode) return;
    play(a.src, a.src._fxSkillOn && !sharedSkill(a.src) ? 'skillHit' : 'attackHit', skillIdx(a.src), { at: tgt });
  }
  /**
   * 2026-10-16, official client: the per-strike hits of an attack in `mode` (modes.json `hitGroups[mode]`; a skill that
   * switches no mode, −1: its own skills[i].hitGroups — 阿斯卡纶 S1), or null. The client's MultiHitUberEffectEmitter
   * (`OnCastOnTarget`) plays group n on the target of the cast's n-th strike (`spellCnt`, 0 at the cast
   * start), the last group past the end; `loop` n modulo the groups, `rand` a random one (char_modes.py hit_groups). The
   * sim sends an attack's strikes as one 'atk' and its 'dmg's of the same tick (赤刃明霄陈 S1 / S3, 德克萨斯 S2, 锏 …), each
   * numbered by its 8th field `strike` (damage.js; without it, an older sim: the i-th of them). Before, only the first
   * played, and with a name-mapped hit (no mode binding).
   * @param {View | null | undefined} v
   * @param {number | null | undefined} mode
   * @param {boolean} [shot]
   * @returns {HitGroups | null}
   */
  function strikeGroups(v, mode, shot = false) {
    let g = null;
    if (shot) g = skillBind(v)?.hitGroups;
    else if (Number.isInteger(mode) && /** @type {number} */ (mode) >= 0) g = bindOf(v)?.hitGroups?.[/** @type {number} */ (mode)];
    else if (mode === -1) {
      const vf = variantFx(v?.info?.spine || v?.info?.defId, skillIdx(v), /** @type {View} */ (v)._fxCastVariant);   // 2026-11-06: the group child this cast picked
      g = vf ? { g: vf.hits } : skillBind(v)?.hitGroups;
      if (g?.shots) g = null;   // its strikes' shots are its own shot's (takeShot)
    }
    return g && Array.isArray(g.g) && g.g.length ? g : null;
  }
  /**
   * @param {HitGroups} sg
   * @param {number} n
   */
  const strikeIndex = (sg, n) => (sg.rand ? Math.floor(Math.random() * sg.g.length) : sg.loop ? n % sg.g.length : Math.min(n, sg.g.length - 1));
  /**
   * 2026-10-16: a heal shot's hit. The client's heal projectile (赫默 projectile_silent, 莎草 projectile_chr_papyrs …) plays
   * its `_effectsWhenHit` on the ally it reaches (`Projectile.OnHitTarget`, as a damaging shot's on its enemy) — modes.json
   * `hit[mode]` of every 医疗 operator; a chain heal's bounces hit each next ally (chainHop). The sim sends no 'dmg' for a
   * heal: its 'heal' [ally, amount, healer] (damage.js) lands with the shot (ai.js opShot), and the healer's last heal attack
   * on that ally (healAtk, ≤ 2.5 s) is the one hitting. Before, nothing played on the healed ally.
   * @param {Ev} e
   * @param {Views} views
   */
  function healHit(e, views) {
    const tid = e[1], by = e[3] ?? null;
    const a = healAtk.get(tid);
    if (!a || clockS - a.t > 2.5) { if (a) healAtk.delete(tid); pulseHit(tid, by, views); return; }
    if (by != null && ownerOf(a.src) !== by) return; // another unit's heal (a regen, a talent): not that shot's
    const tgt = views.get(tid);
    if (tgt) attackHit(a, tgt, tid, healAtk);
  }
  /**
   * (2026-11-04, official client) the skills whose mode's attack is a heal pulse that the sim's kit runs (a 'heal' with no
   * attack before it): charId → skill index. 塞雷娅 S3 钙质化: Modes/S3/Body/Attack picks allies (`_targetSide` 1, no target
   * limit, `_cooldown` 1) and binds the mode's hit common_heal_hit_01 — her kit heals the area's allies each second.
   * @type {Readonly<Record<string, number | undefined>>}
   */
  const PULSE_HEAL = Object.freeze({ char_202_demkni: 2 });
  /**
   * @param {Views} views
   * @param {unknown} tid
   * @param {unknown} by
   */
  function pulseHit(tid, by, views) {
    const src = /** @type {View} */ (by != null ? views.get(by) : null), tgt = views.get(tid);
    if (!tgt || !isOp(src) || !src._fxSkillOn || PULSE_HEAL[src.info.spine || src.info.defId] !== skillIdx(src) || !bundleOf(src)) return;
    const mode = modeNow(src);
    if (bound(src, mode, 'hit').length) attackHit({ src, t: clockS, mode, kind: null, shot: false }, tgt, tid, null);   // never a name-mapped stand-in
  }
  /** @param {number} g */
  function stepZones(g) {
    for (const [k, rec] of zones) {
      if (clockS > rec.until + 1) { zones.delete(k); continue; }
      if (rec.onProj) { rec.at.x += rec.vx * g; rec.at.y += rec.vy * g; }
    }
  }

  // ---- the enemies' official effects (2026-10-10, docs/rules/fx.md 「적 이펙트 바인딩」) --------------------------
  // enemy-modes.json (tools/local-extract/enemy_bindings.py, from the client's battle/enm_pfb_*.ab — the prefab's root
  // `_startEffect` / `_deadEffect`, its UnitModes' overrides, each ability's emitters, projectile and buffs; the effect
  // prefabs extracted beside the operators' into enemy-index.json bundles): per enemy id
  //   modes[i] = { name, anim: its attack clips, melee / ranged: { cast, opt (castOpt's { s, e, o, d?, once? }), hit, aim?,
  //   dirs?, hitBuff?, proj?: { key, mount, trail, hit, reached, targetStart, speed, raise?, link? } }, start?, dead? },
  //   start?, dead?, skills: { <ability name, lower case>: { cast, opt, hit, buff?, attach?, hitBuff?, proj?, anim? } },
  //   aura?: effect-only buffs of its talents, points: its model points (fxpoints.js shape)
  // and `$fx` = effect name (lower case) → [bundle, prefab]: the client looks effects up without case (the prefabs name
  // `…_B_hit_01`, the bundles' containers are lower case [추정: by the names]).
  // Events: 'swing' → the attack's ON_CAST_START cast effects (Combat for a melee strike, Attack for a shot: the sim's kind
  // 'none' / 'enemy'), 'atk' → its ON_SPELL_ON ones + the projectile's official trail (the procedural orb without one),
  // 'dmg' → its hit effects (+ the projectile's `_effectsWhenHit` / `_effectsWhenReached`) on the target — the attacker
  // named by the sim ('dmg' 6th field) or the last attack on it —, 'spawn' → its start effect + auras, 'die' → its dead
  // effect, 'skill' / 'fx' naming an ability (`prefabKey`, or the clip of a bound skill the model plays) → that ability's
  // effects. Cast effects play at the ability's speed, hits at 1.0 (as the operators').
  // 2026-10-23: an ally built from an enemy record (炎佑, shared/skill-modes.js ENEMY_RECORD_MODES) attacks with its enemy
  // prefab's bindings in its one mode — the attacker's paths below take it as an enemy, a target keeps its real side
  // 2026-11-11: a walking ally built from an enemy record (UnitInfo `walks`: 规程's 莱塔尼亚 summons, 谢拉格's giant —
  // server content/bonds/walker.js) too, in the mode its form stands for (emodeOf) as the enemy would
  /** @param {View | null | undefined} v */
  const erec = (v) => !!(v?.info && v.info.side !== 'enemy' && (v.info.walks || enemyRecordMode(v.info.defId)));
  /** @param {View | null | undefined} v */
  const efoe = (v) => v?.info?.side === 'enemy' || erec(v);
  /**
   * An attack of a unit with official effects the layer did not draw officially (perfSkips `off`).
   * @param {View | null | undefined} src
   */
  function countSkip(src) {
    if (!src || !(bundleOf(src) || efoe(src))) return;
    if (!mod) skips.off++;
  }
  /** @param {View | null | undefined} v */
  const ebindOf = (v) => (efoe(v) && emodes ? emodes[/** @type {View} */ (v).info.defId] || emodes[/** @type {string} */ (/** @type {View} */ (v).info.spine)] || null : null);
  /**
   * [bundle, prefab] of effect `name` when it is extracted (enemy-modes.json `$fx`, without case), or null.
   * @param {unknown} name
   * @returns {string[] | null}
   */
  function efx(name) {
    const r = typeof name === 'string' && name ? emodes?.$fx?.[name.toLowerCase()] : null;
    return Array.isArray(r) && index?.bundles?.[r[0]]?.includes(r[1]) ? r : null;
  }
  /** @param {View | null | undefined} v */
  const eOn = (v) => !!(index && emodes && !failed && q() !== 'low' && ebindOf(v));
  /**
   * The attack mode name an enemy view stands in by its sim form (FORM_MODES: 守墓石像's 'fly' → 'Fly'), for its hit point
   * (data/enemies.json `hitAt.modes`, the sim's `e.mode`), or null.
   * @param {View | null | undefined} v
   */
  function emodeName(v) {
    const id = v?.info?.defId;
    return typeof v?.form === 'string' && id ? (FORM_MODES[id] || FORM_MODES[/** @type {string} */ (v.info.spine)])?.[v.form] ?? null : null;
  }
  /**
   * The enemy's mode now: the one its sim form stands for (FORM_MODES, 2026-10-23), else the one whose attack clip is its
   * clip set's attack (a form switch changes it), else 0.
   * @param {View} v
   */
  function emodeOf(v) {
    const b = ebindOf(v);
    if (!b || !Array.isArray(b.modes) || !b.modes.length) return null;
    const rm = erec(v) ? enemyRecordMode(v.info.defId)?.mode ?? -1 : -1;
    if (rm >= 0) return rm < b.modes.length ? rm : 0;
    const fm = typeof v.form === 'string' ? (FORM_MODES[v.info.defId] || FORM_MODES[/** @type {string} */ (v.info.spine)])?.[v.form] : null;
    if (fm && b.modes.length > 1) {
      const i = b.modes.findIndex((m) => m?.name === fm);
      if (i >= 0) return i;
    }
    const clip = v.actor?.roles?.attack?.loop;
    if (typeof clip === 'string' && b.modes.length > 1) {
      const c = clip.toLowerCase();
      const i = b.modes.findIndex((m) => Array.isArray(m?.anim) && m.anim.some((a) => String(a).toLowerCase() === c));
      if (i >= 0) return i;
    }
    return 0;
  }
  /**
   * { mode, part } of an enemy attack of the sim's kind `kind` ('none' / none: a melee strike — its Combat, else Attack).
   * @param {View} v
   * @param {unknown} kind the event's field, tested against 'none' only
   */
  function epart(v, kind) {
    const b = /** @type {{ modes: (EMode | null)[] }} */ (ebindOf(v)), mode = emodeOf(v);   // (a mode only with its binding)
    const m = mode == null ? null : b.modes[mode];
    if (!m) return null;
    const shot = !!kind && kind !== 'none';
    return /** @type {{ mode: number, part: EPart | null }} */ ({ mode, part: (shot ? m.ranged || m.melee : m.melee || m.ranged) || null });
  }
  /** @param {View} v @returns {1 | -1} */
  const efacing = (v) => ((v.visFacing ?? v.facing ?? 1) < 0 ? -1 : 1);
  /**
   * The directional copies of `names` for the enemy's facing (a part's `dirs`, dirCopies).
   * @param {View} v
   * @param {EPart | null | undefined} part
   * @param {string[] | null | undefined} names
   */
  const edirs = (v, part, names) => dirCopies(part?.dirs, names || [], DIRS.indexOf(/** @type {Dir} */ (facingDir(v))), efacing(v) < 0).names;
  /**
   * Effects `names` of enemy `v`: on it (its cast / born effects: under the units, split at 'high'), or `at` a unit / point
   * (its hits: over them). `until` / `buff` / `tag` / `owner` / `on` / `speed` as spawn()'s entry; `aim`: turned along it → `at`.
   * @param {View} v
   * @param {readonly string[] | null | undefined} names
   * @param {{ at?: View | Anchor | null, over?: boolean, buff?: boolean, tag?: string | null, until?: number | null, owner?: unknown,
   *   on?: unknown, speed?: number, aim?: View | Anchor | null, cast?: Rec | null, ownIn?: Set<string> | null }} [opts]
   * `ownIn`: a cast's own buff effects (ESkillRec `own`) — each entry knows its `bundle/prefab` there (LiveEntry `ownBuff`)
   */
  function eplay(v, names, { at = null, over = !!at, buff = false, tag = null, until, owner, on, speed = 1, aim = null, cast = null, ownIn = null } = {}) {
    for (const n of names || []) {
      const r = efx(n);
      if (!r) continue;
      /** @type {Partial<LiveEntry>} */
      const entry = { owner: owner !== undefined ? owner : at ? null : ownerOf(v), buff, onCaster: !at, tag, speed, cast };
      if (buff) entry.until = until ?? null; else if (until != null) entry.until = until;
      if (on !== undefined) entry.on = on;
      if (ownIn) { entry.ownBuff = `${r[0]}/${r[1]}`; entry.ownIn = ownIn; }
      spawn(r[0], r[1], at || v, entry, { over, facing: efacing(v), aim });
    }
  }
  /**
   * The cast effects `names` of cast `c` (c.part's timings: loop end, first-attack delay, once per cast).
   * @param {View} v
   * @param {FxCast} c
   * @param {string[]} names
   */
  function eplayCast(v, c, names) {
    const part = /** @type {EPart} */ (c.part);
    for (const n of edirs(v, part, names)) {
      const opt = part.opt?.[n] || null;
      if (opt?.once && c.fired.has(n)) continue;
      c.fired.add(n);
      const loop = !!opt && opt.o === 0;
      const end = !loop ? null : opt.e === CAST_EVENT.SPELL_ON || opt.e === CAST_EVENT.SPELL_END ? Math.max(c.hitAt, clockS) : c.end;
      const go = () => { if (v._fxCast === c && v.alive !== false) eplay(v, [n], { tag: loop ? 'castLoop' : 'cast', until: end, speed: c.speed, cast: c }); };
      const delay = c.first && /** @type {number} */ (opt?.d) > 0 ? /** @type {{ d: number }} */ (opt).d / c.speed : 0;
      if (delay > 0) castsDelayed.push({ t: clockS + delay, run: go }); else go();
    }
  }
  /**
   * 2026-11-26, official client (docs/rules/fx.md 「적 범위 공격의 경고 칸」): an enemy ability's CastTargetEffectOptions of
   * ON_CAST_START (enemy-modes.json `castTgt`, timed by `castTgtOpt` — enemy_bindings.py emit_part) on each of its cast's
   * targets as the cast starts: 鼠王's DriftSand sand cross mousek_skill_01_range_02 and SandStorm's mousek_skill_02_range on
   * the unit it casts on (the sim's 'enemySkill' `tgt`), 乌顶巨角卢鲁's enemy_xdelk_buff_03, 假想敌：械's two locks (`tgts`),
   * 自制投石机's lock-on (its 'swing' target), 假想敌：管's (its swing's target, eswingFx). A loop one (`o` 0, to ON_CAST_END)
   * lasts to the cast's end `end`, tagged `tag` on the caster (endCast / an 'enemySkillEnd' stop it); `end` null — a cast
   * whose end the sim does not send — its prefab's own run [추정·자료 없음: 시뮬이 그 시전의 끝을 안 실음]. Until 2026-11-26
   * they sat in `hit` and played on each unit the damage hit, seconds later.
   * @param {View} v
   * @param {EPart | null | undefined} part
   * @param {(View | null | undefined)[]} tgts
   * @param {number | null} end
   * @param {string} tag
   */
  function ecastTgtFx(v, part, tgts, end, tag) {
    const names = part?.castTgt;
    if (!part || !Array.isArray(names) || !names.length) return;
    const aim = new Set(part.aim || []), id = ownerOf(v);
    for (const t of tgts) {
      if (!t || t === v || t.alive === false || t.remove) continue;
      for (const n of edirs(v, part, names)) {
        const loop = part.castTgtOpt?.[n]?.o === 0 && end != null;
        eplay(v, [n], { at: t, owner: id, ...(loop ? { on: ownerOf(t), tag, until: end } : { tag: 'cast' }), aim: aim.has(n) ? v : null });
      }
    }
  }
  /**
   * 2026-11-26, official client (docs/rules/fx.md 「능력 묶음의 자식·COMBAT 상태 공격」): the child of a part's selectable group
   * (enemy-modes.json `pick`, enemy_bindings.py emit_pick) the official casts at `tgt` — AbilitySelectableGroup tries its
   * children in order and casts the first whose trigger's selector takes a unit, so the first whose side (SideType bits
   * from the caster: ALLY 1, ENEMY 2) and enemy keys (`_filterByEnemiesKey`) take `tgt`; null without `pick` or a match.
   * @param {EPart | null | undefined} part
   * @param {View} v
   * @param {View | null | undefined} tgt
   * @returns {{ cast?: string[], castTgt?: string[] } | null}
   */
  function epick(part, v, tgt) {
    const kids = part?.pick;
    if (!Array.isArray(kids) || !tgt?.info) return null;
    const bit = tgt.info.side === v.info?.side ? 1 : 2;
    return kids.find((k) => (Number(k.side) & bit) && (!Array.isArray(k.keys) || k.keys.includes(/** @type {string} */ (tgt.info?.defId)))) || null;
  }
  /**
   * The effects of `names` that start in `phase`. No default list: `undefined` (no `pick` child) read as the part's whole `cast`
   * played every enemy's swing effects twice (2026-12-26).
   * @param {EPart} part
   * @param {string} phase
   * @param {string[] | null | undefined} names (the part's `cast`, or its `pick` child's)
   */
  const phaseIn = (part, phase, names) => (names || []).filter((n) => castPhase(part.opt?.[n] || null) === phase);
  /**
   * An enemy attack's swing: its cast (beginCast, to the attack clip's end) and the ON_CAST_START cast effects on the caster
   * and cast-target effects on the swing's target `tgt`. A part whose selectable group's children differ (`pick`) adds the
   * child the group casts at `tgt` (epick — 2026-11-26, official client: 假想敌：管 at a “余音” enemy_acduml_attack_start, at an
   * operator enemy_acduml_skill_start and the lock-on enemy_acduml_lockon there, which a loop holds to the cast's end; 弦 at
   * a “余音” enemy_acdumm_attack_start). Until 2026-12-16 管 / 弦 sent no swing (bosses.js pipeCore): those played at their
   * kit attack's 'beam' with no cast, the lock-on to its prefab's own length.
   * @param {View} src
   * @param {number} windup
   * @param {unknown} kind (epart)
   * @param {View | null} [tgt] the swing's target (the sim's 'swing' 6th field)
   */
  function eswingFx(src, windup, kind, tgt = null) {
    const p = epart(src, kind);
    if (!p || !p.part) return;
    const c = beginCast(src, windup, p.mode);
    c.part = p.part;
    if (c.skip) return;
    const k = tgt ? epick(p.part, src, tgt) : null;
    eplayCast(src, c, [...phaseIn(p.part, 'swing', p.part.cast), ...phaseIn(p.part, 'swing', k?.cast)]);
    const part = k?.castTgt?.length ? { ...p.part, castTgt: [...(p.part.castTgt || []), ...k.castTgt] } : p.part;
    if (tgt) ecastTgtFx(src, part, [tgt], c.end, 'castLoop'); else if (p.part.castTgt?.length) c.ctLate = p.part.castTgt;
  }
  /**
   * @param {View} src
   * @param {unknown} kind (epart)
   * @param {View | null} [tgt] the attack's target ('atk')
   */
  function estrikeFx(src, kind, tgt = null) {
    const p = epart(src, kind);
    if (!p || !p.part) return null;
    let c = /** @type {FxCast} */ (src._fxCast);   // (none or another cast: !same, begun below)
    const same = c && c.mode === p.mode && c.part === p.part && clockS <= c.hitAt + SWING_SLACK && (c.struckAt == null || clockS - c.struckAt < 0.03);
    if (!same) {   // no 'swing' for this attack: its swing effects now
      c = beginCast(src, 0, p.mode);
      c.part = p.part;
      if (!c.skip) eplayCast(src, c, phaseIn(p.part, 'swing', p.part.cast));
      if (!c.skip && tgt) ecastTgtFx(src, p.part, [tgt], c.end, 'castLoop');
    } else if (c.ctLate && tgt) { c.ctLate = null; if (!c.skip) ecastTgtFx(src, p.part, [tgt], c.end, 'castLoop'); }   // a swing that named no target
    if (c.struckAt != null && clockS - c.struckAt < 0.03) return p;
    c.struckAt = clockS;
    if (!c.skip) eplayCast(src, c, phaseIn(p.part, 'strike', p.part.cast));
    return p;
  }
  /**
   * Where an enemy's shot leaves: its `_mountPointType` point (enemy-modes.json points; GROUND = its feet), its muzzle — or the
   * point `point` (a points key: groupPointKey) when the sim names one.
   * @param {View} src
   * @param {unknown} mount
   * @param {string | null} [point]
   */
  function eshotFrom(src, mount, point = null) {
    const named = point ? specialPoint(src, shotAt, point) : null;
    if (named) return onModel(src, named);
    if (mount === 7) return { x: mx(src), y: src.y, z: (src.z || 0) + (src.hover || 0) };
    const key = Number.isInteger(mount) ? pointKey(mountSpawn({ type: /** @type {number} */ (mount) })) : null;
    const p = (key && specialPoint(src, shotAt, key)) || specialPoint(src, shotAt, 'muzzle');
    return onModel(src, p || bodyPoint(camRef, src, SHOT_HEIGHT.launch, mx(src)));
  }
  /**
   * Tiles per game second of `src`'s shot: data/enemies.json `proj` (what the sim flies it at), else the sim's enemy speed.
   * @param {View} src
   */
  function eshotSpeed(src) {
    let v;
    try { v = enemyProjSpeed(enemyDef(src.info?.defId), src.info?.form); } catch { v = null; }
    return v || projSpeed('enemy');
  }
  /**
   * 2026-12-16: the enemy-modes.json points key of the mount group point the sim shot from (docs/rules/sim.md 「투사체의 출발·도착 점」
   * 적이 쏘는 탄 — 假想敌：茧): index `i` (the 'atk' event's 11th field, the fx 'enemyShot' `pt`) of shot record `shot`'s `group`
   * (data/enemies.json `proj` / a skill's `proj`: SPECIAL_4–7 → sp4–sp7), or null.
   * @param {{ key?: unknown, group?: unknown } | null | undefined} shot @param {unknown} i
   */
  function groupPointKey(shot, i) {
    const g = Number.isInteger(i) && Array.isArray(shot?.group) ? shot.group[/** @type {number} */ (i)] : null;
    const m = typeof g === 'string' ? /^SPECIAL_(\d+)$/.exec(g) : null;
    return m ? `sp${m[1]}` : null;
  }
  /**
   * The data/enemies.json shot record of key `key` that enemy view `v` flies — its attack's `proj` or a skill's — or null.
   * @param {View | null | undefined} v @param {unknown} key
   * @returns {{ key?: unknown, group?: unknown } | null}
   */
  function skillProjOf(v, key) {
    if (!v || typeof key !== 'string') return null;
    let def;
    try { def = enemyDef(v.info?.defId); } catch { def = null; }
    const d = /** @type {{ proj?: { key?: unknown } | null, skills?: unknown } | null} */ (def && typeof def === 'object' ? def : null);
    if (d?.proj?.key === key) return d.proj;
    for (const s of Array.isArray(d?.skills) ? d.skills : []) if (s?.proj?.key === key) return s.proj;
    return null;
  }
  /** @type {WeakMap<View, { t: number, n: number }>} the enemy shots of this frame per shooter (etrailShot: a DuoRangedAttack's second) */
  const eshotN = new WeakMap();
  /**
   * An enemy shot ('atk' kind 'enemy') as its projectile's official trail (`_mainEffect`) from its mount point to the target's
   * hit point over the sim's flight time; false → render/fx.js's orb (no trail prefab, a ray / link projectile, not loaded yet).
   * @param {Ev & { 3?: string }} e an attack event (its 4th field the attack kind)
   * @param {View} src
   * @param {View} tgt
   * @param {EPart | null | undefined} part
   */
  function etrailShot(e, src, tgt, part) {
    let shot;
    try { shot = enemyShot(enemyDef(src.info?.defId), src.info?.form); } catch { shot = undefined; }
    // 2026-11-14: a link shot (玩具独轮车's harpoon — the sim strikes it at once) draws its line (elinkShot)
    if (/** @type {number} */ (part?.proj?.link) > 0 && tgt && (shot == null || shot.link) && (e[3] === 'enemy' || erec(src))) return elinkShot(e, src, tgt, /** @type {EProj} */ (/** @type {EPart} */ (part).proj));
    if (shot === null || (shot && (shot.link || shot.instant || shot.move === 'ATTACH'))) return false; // no flight (the sim: instant)
    const pr = (shot?.key && eprojByKey(src, shot.key)) || (part && part.proj);
    if (!pr || !tgt || (e[3] !== 'enemy' && !erec(src)) || pr.link || failed) return false;
    const r = efx(Array.isArray(pr.trail) ? pr.trail[0] : null);
    if (!r) return false;
    const key = `${r[0]}/${r[1]}`;
    if (!trailReady.has(key)) {
      loadTrail(r[0], r[1]);
      skips.first++;
      return false;
    }
    if (trailFull()) return false;
    trailAtks.add(e);
    const dist = Math.hypot(tgt.x - src.x, tgt.y - src.y);
    // (2026-12-16) a mount group's shot leaves the point the sim took for this target (the 11th field: 假想敌：茧)
    const pi = Number.isInteger(e[10]) ? /** @type {number} */ (e[10]) : null;
    const from = eshotFrom(src, pr.mount, groupPointKey(shot, pi));
    // 2026-12-14: the sim's flight — its model point at the strike → the target's hit point (enemyFlightOf, ai.js enemyShotEnds);
    // the attacks of one spell come in one frame, the odd-numbered one a DuoRangedAttack's second shot
    let c = eshotN.get(src);
    if (!c || c.t !== clockS) eshotN.set(src, (c = { t: clockS, n: -1 }));
    const n = ++c.n;
    const fly = erec(src) ? null : eflightOf(src, tgt, n % 2 === 1, pi);
    launchTrail({ inst: null, esrc: src.id, etgt: tgt.id, tgt, x0: from.x, y0: from.y, z0: from.z, ...aimOf(tgt), k: 0,
      // (an enemy-record ally flies the sim's shot of its kind: the sim gives it an ally's speed)
      dur: Math.max(0.04, (fly ?? dist) / (erec(src) ? projSpeed(/** @type {string} */ (e[3])) : eshotSpeed(src))), ...((shot ? lobOf(shot) : lobOf(pr)) ?? { arc: 0 }) }, r[0], r[1]);
    return true;
  }
  /**
   * How far enemy `src`'s normal-attack shot at `tgt` flies (render/fx/projectiles.js enemyFlightOf: the record of the mode it
   * is in, its `combat` one when its swing was — units.js onSwing `combatHit`; `point` the mount group point the sim took), or
   * null (unit to unit).
   * @param {View} src @param {View} tgt @param {boolean} second @param {number | null} [point]
   */
  function eflightOf(src, tgt, second, point = null) {
    let def;
    try { def = enemyDef(src.info?.defId); } catch { def = null; }
    const m = emodeOf(src);
    const name = m == null ? null : /** @type {{ modes: ({ name?: string } | null)[] }} */ (ebindOf(src)).modes[m]?.name ?? null;
    return enemyFlightOf({ lookupDef: unitDef }, /** @type {Parameters<typeof enemyFlightOf>[1]} */ (def), src, tgt, name, !!src.actor?.combatHit, second, emodeName(tgt), point);
  }
  /**
   * The enemy's bound projectile `key` (enemy-modes.json: a mode's attack or a skill), or null.
   * @param {View} v
   * @param {string} key
   * @returns {EProj | null}
   */
  function eprojByKey(v, key) {
    const b = ebindOf(v);
    for (const m of b?.modes || []) for (const p of [m?.ranged, m?.melee]) if (p?.proj?.key === key) return p.proj;
    for (const p of Object.values(b?.skills || {})) if (p?.proj?.key === key) return p.proj;
    return null;
  }
  // 2026-10-10: the enemies' content-skill shots — the sim's fx 'enemyShot' { id, from?, tgt, key, move, speed, t }
  // (content/enemies/helpers.js shoot, docs/SIM.md): projectile `key`'s `_mainEffect` from the shooter's `_mountPointType`
  // point (a hop leaving another unit — a chain / bounce: that unit's hit point [추정]) to the target's hit point over the
  // sim's flight `t` (a PARACURVE on its `_raiseHeight` arc; TRACE / FIXED_DIRECTION / HARPOON straight [추정: a harpoon's
  // stretched line is drawn as its trail]); its `_effectsToTargetWhenStart` on the target as it leaves, its `_effectsWhenHit` /
  // `_effectsWhenReached` there as it lands (the 'dmg' of that moment then plays only the ability's own hit effects).
  /** @type {Map<string, EProj> | null} */
  let eprojAll = null;   // projectile key → its record in any enemy's bindings (a hop's shooter may bind it under another id)
  /**
   * @param {View | null | undefined} v
   * @param {unknown} key
   * @returns {EProj | null}
   */
  function eprojOf(v, key) {
    if (typeof key !== 'string' || !key) return null;
    const own = v && ebindOf(v) ? eprojByKey(v, key) : null;
    if (own || !emodes) return own;
    if (!eprojAll) {
      eprojAll = new Map();
      for (const [id, b] of Object.entries(emodes)) {
        if (id[0] === '$' || !b || typeof b !== 'object') continue;
        const parts = [...(b.modes || []).flatMap((m) => [m?.ranged, m?.melee]), ...Object.values(b.skills || {})];
        for (const p of parts) {
          if (p?.proj?.key && !eprojAll.has(p.proj.key)) eprojAll.set(p.proj.key, p.proj);
          for (const sp of Array.isArray(p?.proj?.sub) ? p.proj.sub : []) if (sp?.key && !eprojAll.has(sp.key)) eprojAll.set(sp.key, sp);
        }
      }
    }
    return eprojAll.get(key) || null;
  }
  const eshotLand = perBattle(new Map());   // `${shooter id}:${target id}` → battle clock its official shot lands (eskillHit)
  const eshotLast = perBattle(new Map());   // shooter id → { tgt, t } of its latest official shot at a unit (eshotBlast: a dead target)
  const ezoneShots = perBattle(new Map());  // enemy id → the projectile record of its shot that lands as an area (eshotFx `zone`, eprojAreaFx)
  /** @type {Map<unknown, { x: number, y: number, r: number, until: number, part: EPart }[]>} */
  const ezoneHits = perBattle(new Map());   // enemy id → its areas standing in place whose hits show their projectile's hit effects (ezoneHit)
  /**
   * 2026-10-22 (maintainer request): an enemy's shell fired at a spot (content/enemies/fly.js kitShell — 帝国炮火先兆者 /
   * 中枢先兆者: fx 'bombardShell' { id, t } as it fires, 'bombard' at the spot `t` s later) with its projectile's official
   * effects instead of fx.js's procedural mortar out of the shooter. projectile_enemy_emppnt is an AttachToTarget with
   * `_delayToStart` 3 (docs/rules/sim.md): its `_effectsToTargetWhenStart` (enemy_emppnt_attack_01_start, a 3 s reticle) on
   * the spot as it fires, its `_mainEffect` (enemy_emppnt_attack_01_trail) — a shell that falls by itself, clip 0.27 s, like
   * 蕾缪安 S3's — played on the spot EMORTAR_FALL s before the landing so that it touches down then [추정: the client starts
   * it after the delay; when it reaches is not read], and `_effectsWhenReached` (enemy_emppnt_attack_01_hit) at the landing
   * (emortarLand). true = drawn here.
   */
  const EMORTAR_FALL = 0.27;
  /** @type {EMortar[]} */
  const emortars = perBattle([]);   // { x, y, hits: [[bundle, prefab]], marks: [live entries], shell: live entry | null, done }
  /** @param {Ev} e @param {Views} views */
  function emortarFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]), src = views.get(o.id);
    if (!src || !eOn(src)) return false;
    let shot;
    try { shot = enemyShot(enemyDef(src.info?.defId), src.info?.form); } catch { shot = undefined; }
    const pr = shot?.key ? eprojByKey(src, shot.key) : null;
    const trail = efx(Array.isArray(pr?.trail) ? pr.trail[0] : null);
    const hits = /** @type {string[][]} */ ([...new Set([...(pr?.reached || []), ...(pr?.hit || [])])].map(efx).filter(Boolean).slice(0, MAX_HIT_FX));
    const starts = /** @type {string[][]} */ ((pr?.targetStart || []).map(efx).filter(Boolean));
    if (!pr || (!trail && !hits.length && !starts.length)) return false;
    const x = Number(e[2]), y = Number(e[3]), t = Math.max(0.05, Number(o.t) || 0.5);
    /** @type {EMortar} */
    const rec = { x, y, hits, marks: [], shell: null, done: false };
    emortars.push(rec);
    if (emortars.length > 64) emortars.shift();
    ownFx.add(e);
    for (const [b, n] of starts) {
      spawn(b, n, { x, y, z: 0 }, { owner: null, buff: false, until: clockS + t + 0.5 }).then((l) => {
        if (!l) return;
        if (rec.done) l.inst.stop(); else rec.marks.push(l);
      });
    }
    if (trail) {
      castsDelayed.push({ t: clockS + Math.max(0, t - EMORTAR_FALL), run: () => {
        if (rec.done) return;
        spawn(trail[0], trail[1], { x, y, z: 0 }, { owner: null, buff: false, until: clockS + EMORTAR_FALL + 4 }).then((l) => {
          if (!l) return;
          if (rec.done) finishShot(l.inst, l); else rec.shell = l;
        });
      } });
    }
    return true;
  }
  /**
   * fx 'bombard' at the spot of a shell emortarFx drew: its shell ends as it lands, its reticle goes, its hit plays.
   * @param {Ev} e
   */
  function emortarLand(e) {
    const x = Number(e[2]), y = Number(e[3]);
    const i = emortars.findIndex((r) => !r.done && Math.hypot(r.x - x, r.y - y) < 0.05);
    if (i < 0) return false;
    const rec = emortars[i];
    emortars.splice(i, 1);
    rec.done = true;
    ownFx.add(e);
    for (const l of rec.marks) l.inst.stop();
    if (rec.shell) finishShot(rec.shell.inst, rec.shell);
    for (const [b, n] of rec.hits) spawn(b, n, { x, y, z: 0 }, { owner: null, buff: false });
    return true;
  }
  /**
   * 2026-11-11 (docs/rules/fx.md 「규정 살카즈 후예 무리」): 萨卡兹子裔轰击者 / 毁击者's shell (content/enemies/reborn.js kitThrower:
   * fx 'telegraph' { x, y, r, dur, kind: 'dthrowShell', id } where it lands, 'explode' { x, y, r, kind } there `dur` s later,
   * the blast's damage right after it in that tick). projectile_enemy_dthrow (ParacurveMovement `_delayAfterReached`,
   * `_delayTime` 4) lies where it lands: its `_effectsWhenReached` (enemy_dthrow_attack_fire_ground) stands on the spot
   * until it stops (`_clearReachedEffectWhenStop`), then its `_effectsWhenStop` (enemy_dthrow_attack_fire_explode) plays
   * there and its `_effectsWhenHit` (enemy_dthrow_attack_hit) on each unit the blast hits (HitBehaviour
   * `_onlyCheckHitWhenStop`). The flight is its attack's trail ('atk'); the sim cancels that attack's own hit, so nothing
   * lands with it. true = drawn here (no stand-in ring or blast).
   */
  /**
   * Whether the enemy `o.key` an enemy (`o.id`) summons has its own extracted birth effect (enemy-modes.json `start`, or its
   * born_effect buff's `born`); and a split on death (the summoner's skill part with `summon`: deathrattle_sum[walk_only])
   * plays its effects now — 2026-11-11. A summon that comes after its parent fell (the sim's delayed death summons:
   * enemy_dead_spawn's Range(0, 0.7) s, 子裔's `delay` 1 s, 术师快艇's 0.8 s, the split's 0.2 s) finds the parent's view
   * still lying there (its Die clip, 0.733–1.333 s, and the fade after it run at the same rate); one whose view is gone
   * all the same (a field just entered) still leaves the stand-in out by the child's own birth effect — only the split's
   * effects need the parent's binding (2026-11-26, docs/rules/fx.md 「규정 살카즈 후예 무리」).
   * @param {Ev} e
   * @param {Views} views
   */
  function esummonBorn(e, views) {
    const o = /** @type {FxRec} */ (e[4]), parent = o.id != null ? views.get(o.id) : null;
    const c = emodes?.[/** @type {string} */ (o.key)];
    const born = () => (typeof c?.start === 'string' && !!efx(c.start)) || (Array.isArray(c?.born) && c.born.some(efx));
    if (!parent) return !!(c && index && !failed && q() !== 'low') && born();
    if (!parent.info || parent.info.side !== 'enemy' || !eOn(parent)) return false;
    return esplitFx(e, parent, views) || born();
  }
  /**
   * 2026-11-11 (docs/rules/fx.md 「규정 재생 무리」): 变异沙地兽 / 变异岩蛛 / 变异巨岩蛛 splitting where they fell — the sim's fx
   * 'summon' { id: the one that fell, key, n } (content/enemies/reborn.js splitOnDeath) after its 'spawn' of each child. Their
   * talent buff (template deathrattle_sum[walk_only]) runs, for each unit it summons, CreateEffect on its owner (the part's
   * `summon`: enemy_sbeast_skill_start …, where it fell) and EmitProjectile from it (GROUND) to that unit (the part's `proj`:
   * projectile_enemy_sbeast's trail). true = drawn.
   * @param {Ev} e
   * @param {Views} views
   * @param {View} parent
   */
  function esplitFx(e, parent, views) {
    const o = /** @type {FxRec} */ (e[4]), b = ebindOf(parent);
    const part = /** @type {EPart & { summon: string[] } | null | undefined} */ (b?.skills ? Object.values(b.skills).find((p) => Array.isArray(p?.summon) && p.summon.length) : null);
    if (!part || !part.summon.some(efx)) return false;
    const at = { x: Number(e[2]), y: Number(e[3]), z: 0 };
    /** @type {View[]} */
    const kids = [];
    for (const [id, t] of eborn) if (t === clockS && views.get(id)?.info?.defId === o.key) kids.push(/** @type {View} */ (views.get(id)));
    const pr = part.proj, r = efx(Array.isArray(pr?.trail) ? pr.trail[0] : null), speed = Number(pr?.speed) > 0 ? Number(/** @type {EProj} */ (pr).speed) : 0;
    for (let i = 0; i < Math.max(1, kids.length); i++) eplay(parent, part.summon, { at, owner: null, tag: 'split' });
    if (r && speed > 0 && camRef && !trailFull()) {
      for (const k of kids) {
        const dur = Math.max(0.04, Math.hypot(k.x - at.x, k.y - at.y) / speed);
        launchTrail({ inst: null, esrc: parent.id, etgt: k.id, tgt: k, x0: at.x, y0: at.y, z0: 0, ...aimOf(k), k: 0, dur, ...(lobOf(pr) ?? { arc: 0 }) }, r[0], r[1]);
      }
    } else if (r && dry && trace) for (const k of kids) trace({ kind: 'spawn', names: [r[1]], by: ownerOf(parent), on: ownerOf(k), tag: 'splitTrail', facing: 1 });   // tests
    return true;
  }
  /** @type {DShell[]} */
  const dshells = perBattle([]);   // { x, y, id, pr, src, marks: [live entries], done }
  /** @type {Map<unknown, { t: number, rec: Pick<DShell, 'src' | 'pr'> }>} */
  const dblasts = perBattle(new Map());   // thrower id → { t: the battle clock of its blast, rec }
  /** @type {Map<unknown, View>} */
  const edead = perBattle(new Map());   // a fallen enemy's id → its view (eprojAreaFx: a death talent's burst after the view is gone)
  /** @param {unknown} id @param {View} v */
  const edeadKeep = (id, v) => { if (!eOn(v)) return; edead.delete(id); edead.set(id, v); if (edead.size > 64) edead.delete(edead.keys().next().value); };
  /** @type {Map<unknown, { src: View, pr: { hit: string[] } }>} */
  const tileShots = perBattle(new Map());   // enemy id → its running area projectile (TILE_AREA_SHOTS), kept past the enemy's death
  /** @param {Ev} e @param {Views} views */
  function dshellFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]), src = o.id != null ? views.get(o.id) : null;
    if (!src || !eOn(src)) return false;
    let shot;
    try { shot = enemyShot(enemyDef(src.info?.defId), src.info?.form); } catch { shot = undefined; }
    const pr = shot?.key ? eprojByKey(src, shot.key) : null;
    if (!pr || ![...(pr.reached || []), ...(pr.stop || []), ...(pr.hit || [])].some(efx)) return false;
    const x = Number(e[2]), y = Number(e[3]), dur = Math.max(0.05, Number(o.dur) || 0);
    /** @type {DShell} */
    const rec = { x, y, id: o.id, pr, src, marks: [], done: false };
    dshells.push(rec);
    if (dshells.length > 64) /** @type {DShell} */ (dshells.shift()).done = true;
    for (const n of pr.reached || []) {
      const r = efx(n);
      if (!r) continue;
      spawn(r[0], r[1], { x, y, z: 0 }, { owner: null, buff: false, until: clockS + dur + 0.5, tag: 'dshell' }, { over: false }).then((l) => {
        if (!l) return;
        if (rec.done) l.inst.stop(); else rec.marks.push(l);
      });
    }
    return true;
  }
  /**
   * fx 'explode' of a shell dshellFx drew (by its spot): its ground effect goes, its stop effect plays, its hits follow.
   * @param {Ev} e
   */
  function dshellBlast(e) {
    const x = Number(e[2]), y = Number(e[3]);
    const id = e[4]?.id;
    const i = dshells.findIndex((r) => !r.done && (id == null || r.id === id) && Math.hypot(r.x - x, r.y - y) < 0.05);
    if (i < 0) return false;
    const rec = dshells.splice(i, 1)[0];
    rec.done = true;
    for (const l of rec.marks) l.inst.stop();
    for (const n of rec.pr.stop || []) {
      const r = efx(n);
      if (r) spawn(r[0], r[1], { x, y, z: 0 }, { owner: null, buff: false, tag: 'dshell' }, { over: false });
    }
    dblasts.set(rec.id, { t: clockS, rec });
    if (dblasts.size > 64) dblasts.delete(dblasts.keys().next().value);
    return true;
  }
  /**
   * A 'dmg' on `tid` by thrower `by` in the tick of its shell's blast: the projectile's hit effect on it.
   * @param {Views} views
   * @param {unknown} tid
   * @param {unknown} by
   */
  function dblastHit(tid, by, views) {
    const b = dblasts.get(by);
    if (!b) return false;
    if (b.t !== clockS) { dblasts.delete(by); return false; }
    const tgt = views.get(tid);
    if (tgt) eplay(b.rec.src, (b.rec.pr.hit || []).slice(0, MAX_HIT_FX), { at: tgt });
    return true;
  }
  /**
   * 2026-11-11 (docs/rules/fx.md 「규정 정예 무리」): an official projectile of an enemy's ability that appears on a spot and
   * strikes there as its life ends — sim fx 'telegraph' { x, y, r, dur, id, ability } as it appears, 'explode' { …, id, ability }
   * `dur` s later, the strike's damage right after it in that tick (冰原卫法者 / 御法者's Boom, critic.js kitIceGuard:
   * projectile_enemy_krgrg where it fell). Its `_effectsToTargetWhenStart` (enemy-modes.json skills[ability].proj
   * `targetStart`: enemy_krgrg_die_start / _02, one-shot 2.5 s) play on the spot as it appears, its `_effectsWhenHit`
   * (`hit`: enemy_krgrg_die_hit) on each unit the strike hits (dblastHit), its reach effects at the strike (none so far).
   * The enemy's view is gone by the strike: the record keeps what it needs. true = drawn (no stand-in ring or blast).
   * @param {Ev} e
   * @param {Views} views
   */
  function eprojTelegraph(e, views) {
    const o = /** @type {FxRec} */ (e[4]), src = views.get(o.id);
    if (!src || !eOn(src)) return false;
    const pr = eskillPart(src, o.ability)?.proj;
    if (pr?.move === 'TRACE_TARGET_WITHIN_TIME' && Array.isArray(pr.trail) && pr.trail.length) return eprojDrop(e, src, pr);
    if (!pr || Array.isArray(pr.trail) && pr.trail.length) return false;   // one that flies there: its shot draws it
    const start = [...(pr.start || []), ...(pr.targetStart || []), ...(pr.tileStart || [])];
    if (![...start, ...(pr.hit || []), ...(pr.reached || [])].some(efx)) return false;
    const x = Number(e[2]), y = Number(e[3]);
    for (const n of start.slice(0, MAX_HIT_FX)) { const r = efx(n); if (r) spawn(r[0], r[1], { x, y, z: 0 }, { owner: null, buff: false }, { over: false }); }
    dshells.push({ x, y, id: o.id, pr: { stop: pr.reached || [], hit: pr.hit || [] }, src, marks: [], done: false });
    if (dshells.length > 64) /** @type {DShell} */ (dshells.shift()).done = true;
    return true;
  }
  /**
   * 2026-11-26 (docs/rules/fx.md 「적 범위 공격의 경고 칸」): the ability of TILE_WARN_SKILLS kind `kind` that enemy view `src`
   * binds with an extracted effect (its tile effects, cast, hits, buff on its target, projectile), or null — then the stand-in
   * tile flash and blast stay (no binding, not that ability, nothing of it extracted, low quality).
   * @param {View | null | undefined} src
   * @param {unknown} kind
   * @returns {EPart | null}
   */
  function etilePart(src, kind) {
    if (!src || !eOn(src)) return null;
    const part = eskillPart(src, TILE_WARN_SKILLS[/** @type {string} */ (kind)]);
    if (!part) return null;
    const pr = part.proj || {};
    return [...(part.tileFx || []).map((t) => t.fx), ...(part.cast || []), ...(part.hit || []), ...(part.hitBuff || []), ...(pr.trail || []),
      ...(pr.hit || []), ...(pr.reached || []), ...(pr.targetStart || [])].some(efx) ? part : null;
  }
  /**
   * 2026-11-26 (docs/rules/fx.md 「적 범위 공격의 경고 칸」): an enemy ability's area on the tiles — sim fx 'telegraph'
   * { x, y, r, tiles, dur?, kind, id } (TILE_WARN_SKILLS). When the enemy binds that ability, its own effects show the moment
   * and no stand-in tile flash is drawn; the effects of that moment no other event draws play here: the ability's `hitBuff`
   * held `hitBuffLife` s on the unit at the spot (eholdBuff), its projectile's `targetStart` on it (or on the spot).
   * true = drawn by the ability (no stand-in).
   * @param {Ev} e
   * @param {Views} views
   */
  function etileWarn(e, views) {
    const o = /** @type {FxRec} */ (e[4]), src = views.get(o.id);
    const part = etilePart(src, o.kind);
    if (!src || !part) return false;   // nothing of it extracted: the stand-in stays
    const area = eskillPart(src, TILE_AREA_SHOTS[/** @type {string} */ (o.kind)])?.proj;
    if (area && (area.hit || []).some(efx)) {
      tileShots.set(o.id, { src, pr: { hit: area.hit || [] } });
      if (tileShots.size > 64) tileShots.delete(tileShots.keys().next().value);
    }
    const pr = part.proj || {};
    const tileFx = (part.tileFx || []).filter((t) => efx(t.fx));
    const x = Number(e[2]), y = Number(e[3]);
    // the official tile warning: its buff's tile effects on the tile, `at` s after it goes on (Nodes.CreateTileEffect: no source,
    // its own length — '제국의 갑옷' enemy_vtsk_skill_01_range_01, 0.8 s after the marker)
    for (const t of tileFx.slice(0, MAX_HIT_FX)) {
      const run = () => eplay(src, [t.fx], { at: { x: Math.round(x), y: Math.round(y), z: 0 }, over: false });
      if (t.at > 0) castsDelayed.push({ t: clockS + t.at, run }); else run();
    }
    /** @type {View | null} */
    let on = null;
    for (const v of views.values()) {
      if (v?.alive === false || v?.info?.side === 'enemy' || !(Math.abs(v.x - x) < 0.5 && Math.abs(v.y - y) < 0.5)) continue;
      on = v;
      break;
    }
    // (cast on itself: '제국의 갑옷' Appear with no ally to pick)
    if (!on && part.hitBuff?.length && Math.abs(src.x - x) < 0.5 && Math.abs(src.y - y) < 0.5) on = src;
    if (Array.isArray(part.hitBuff) && part.hitBuff.length && on) eholdBuff(src, part, on);
    const start = (pr.targetStart || []).slice(0, MAX_HIT_FX);
    if (start.length) {
      if (on) eplay(src, start, { at: on });
      else eplay(src, start, { at: { x, y, z: 0 }, over: false });
    }
    return true;
  }
  /**
   * 2026-11-12 (docs/rules/fx.md 「규정 수배 카드 적」): an enemy ability's projectile dropped on a spot in a set time — sim fx
   * 'telegraph' { x, y, r, dur, id, ability } as it leaves, 'explode' { …, id, ability } `dur` s later, the burst's damage right
   * after it in that tick (遮天面包机's Bomb, bounty.js kitNsbomb: projectile_enemy_nsbomb, AdvancedMovement TRACE_TARGET_WITHIN_TIME
   * `_onlyReachedInTime` 0.5 to the tile under it). Its `_mainEffect` (proj.trail: enemy_nsbomb_attack_01_trail, cleared as it
   * reaches) flies from its `_mountPointType` point to the spot over `dur`; at the burst its `_effectsWhenReached` (proj.reached:
   * enemy_nsbomb_attack_01_hit_01) play on the spot once (dshellBlast) and its `_effectsWhenHit` (proj.hit: _hit_02) on each
   * unit the burst hits (dblastHit) — not the reach effect again on each. true = drawn (no stand-in ring or blast).
   * @param {Ev} e
   * @param {View} src
   * @param {EProj} pr
   */
  function eprojDrop(e, src, pr) {
    const o = /** @type {FxRec} */ (e[4]), r = efx(/** @type {string[]} */ (pr.trail)[0]);
    if (!r) return false;
    const x = Number(e[2]), y = Number(e[3]), dur = Math.max(0.04, Number(o.dur) || 0);
    if (camRef && !trailFull()) {
      const from = eshotFrom(src, pr.mount);
      launchTrail({ inst: null, esrc: src.id, etgt: null, tgt: null, x0: from.x, y0: from.y, z0: from.z, tx: x, ty: y, tz: 0, k: 0, dur, arc: 0 }, r[0], r[1]);
    } else if (dry && trace) trace({ kind: 'spawn', names: [r[1]], by: ownerOf(src), on: null, tag: 'dropTrail', facing: 1 });   // tests
    dshells.push({ x, y, id: o.id, pr: { stop: pr.reached || [], hit: pr.hit || [] }, src, marks: [], done: false });
    if (dshells.length > 64) /** @type {DShell} */ (dshells.shift()).done = true;
    return true;
  }
  /**
   * 2026-11-11 (docs/rules/fx.md 「규정 정예 무리」): the burst of an enemy's official shot where it touched — sim fx 'explode'
   * { x, y, r, kind: 'bomb' | 'cansld' | 'wingnt', id } (critic.js bombBlast: 马特奥的近卫's projectile_enemy_bdguad, 无畏掷弹兵's
   * projectile_enemy_boomer, both BoomerHitBehaviour; kitPfBreaker: 寻路者破阵者's projectile_enemy_cansld; kitSnowballer:
   * “投石机”'s projectile_enemy_wingnt, its cross of two boxes), its damage right
   * after it in that tick. A straight shot (FIXED_DIRECTION: the bombs) has no landing of its own in eshotFx — its reach
   * effects (`_effectsWhenReached`: enemy_bdguad_skill_01_hit, enemy_boomer_skill_hit) play here once, on the spot; a lobbed
   * one's (the 破阵者's enemy_cansld_skill_01_hit) already played as it landed (eshotFx). The units the burst damages get the
   * projectile's `_effectsWhenHit` only (none of these has one) — not its reach effects again on each. The projectile is the
   * running ability's (the bombs: 'enemySkill' CrossBomb / Bomb), else the shot of the enemy's mode now (the 破阵者's HeadShot).
   * `reach`: every such shot's reach effects come with this event, once each (自制投石机's stones, special.js catapultStone) — on
   * its target `tgt` when it reached one that stands, else on the spot (EffectBehaviour.OnProjectileReached plays them where the
   * projectile is, whoever is there).
   * true = drawn (no stand-in blast or box).
   * @param {Ev} e
   * @param {Views} views
   */
  function eshotBlast(e, views) {
    const o = /** @type {FxRec} */ (e[4]), src = views.get(o.id) || (o.reach ? edead.get(o.id) : undefined);
    if (!src || !eOn(src)) return false;
    let pr = src._fxESkill?.part?.proj;
    if (!pr?.key) {
      let shot;
      try { shot = enemyShot(enemyDef(src.info?.defId), src.info?.form); } catch { shot = undefined; }
      pr = shot?.key ? eprojByKey(src, shot.key) : null;
    }
    if (!pr || ![...(pr.reached || []), ...(pr.hit || []), ...(pr.trail || [])].some(efx)) return false;
    // a straight shot's reach effects here; a lobbed one's played as it landed on its target (eshotFx) — unless that target
    // fell meanwhile and the shell still came down (“投石机”'s `_alwaysHitTraceTargetInTheEnd`): then here, on the spot
    const last = pr.move === 'FIXED_DIRECTION' || o.reach ? null : eshotLast.get(o.id);
    const tv = last && Math.abs(clockS - last.t) < 0.6 ? views.get(last.tgt) : null;
    if (o.reach) {
      const x = Number(e[2]), y = Number(e[3]), on = o.tgt != null ? views.get(o.tgt) : null;
      eplay(src, (pr.reached || []).filter(efx).slice(0, MAX_HIT_FX), { at: on && on.alive !== false && !on.remove ? on : { x, y, z: tileTop(x, y) } });
    } else if (pr.move === 'FIXED_DIRECTION' || (last && Math.abs(clockS - last.t) < 0.6 && (!tv || tv.alive === false || tv.remove))) {
      const at = { x: Number(e[2]), y: Number(e[3]), z: 0 };
      for (const n of (pr.reached || []).slice(0, MAX_HIT_FX)) { const r = efx(n); if (r) spawn(r[0], r[1], at, { owner: null, buff: false }, { over: false }); }
    }
    dblasts.set(o.id, { t: clockS, rec: { src, pr: { hit: pr.hit || [] } } });
    if (dblasts.size > 64) dblasts.delete(dblasts.keys().next().value);
    return true;
  }
  /**
   * A projectile stuck on its target (STUCK_SHOTS): as it is put on ('telegraph'), its `_effectsToTargetWhenStart` on the
   * target, held to its stop — `Projectile.OnProjectileStop` finishes them (`EffectBehaviour.m_effects`, `Effect.FinishMe`;
   * and 1 s after its life whatever comes: a guard, the sim always sends the stop); as it stops ('explode'), its `_effectsWhenReached` where
   * it is — on the target, or on the spot when the target fell or left meanwhile (it still stops there, and the damage
   * that would have drawn them has no target). The damage after it draws no reach effect again (eshotLand). The held effect
   * has no owner (the caster's death does not stop the charge — docs/rules/sim.md 「투사체를 기다리는 적 스킬 넷」; its stop
   * comes even when the target falls), and a stop ends every such effect on that target (two charges on one unit at
   * once: one stop). true = drawn.
   */
  const stuckBy = perBattle(new Map());   // caster id → its view as it put a charge on (it may fall before the charge stops)
  /** @param {Ev} e @param {Views} views */
  function estuckFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]), v = views.get(o.caster) || (e[1] === 'explode' ? stuckBy.get(o.caster) : null);
    if (!v || !eOn(v)) return false;
    if (e[1] === 'telegraph') { stuckBy.set(o.caster, v); if (stuckBy.size > 64) stuckBy.delete(stuckBy.keys().next().value); }
    const pr = eskillPart(v, STUCK_SHOTS[/** @type {string} */ (o.kind)])?.proj;
    if (!pr || ![...(pr.targetStart || []), ...(pr.reached || [])].some(efx)) return false;
    const tv = o.tgt != null ? views.get(o.tgt) : null;
    const on = tv && tv.alive !== false && !tv.remove ? tv : null;
    if (e[1] === 'telegraph') {
      const life = Number(o.dur) > 0 ? Number(o.dur) : 0;
      if (on && pr.targetStart?.length) eplay(v, pr.targetStart, { at: on, owner: null, on: o.tgt, buff: true, tag: 'stuck', until: clockS + life + 1 });
      return true;
    }
    for (const l of live) if (l.tag === 'stuck' && l.on === o.tgt) l.inst.stop();
    const names = (pr.reached || []).filter((n) => efx(n)).slice(0, MAX_HIT_FX);
    if (names.length) eplay(v, names, on ? { at: on } : { at: { x: Number(e[2]), y: Number(e[3]), z: 0 }, owner: null });
    if (o.tgt != null) eshotLand.set(`${o.caster}:${o.tgt}`, clockS);
    return true;
  }
  /**
   * 2026-11-12 (docs/rules/fx.md 「규정 대포 「염괴포」」): the 盐坨子炮 on this battle's field (setCannons) —
   * `${c},${r}` → { c, r, z, dir, pax: the live passenger mark | null, paxOn }. Their rows of enemy-modes.json
   * (enemy_bindings.py: the stage device read as a boss's token): `aura` trap_cnnon_idle, `buffFx` trap_cnnon[born]
   * trap_cnnon_start, `passenger` trap_cnnon_buff, the talent EnemyCannon00D's cast trap_cnnon_attack_start and shell
   * projectile_trap_cnnon_small_death (trail trap_cnnon_trail_1, reach trap_cnnon_explode_1, hit trap_cnnon_explode_hit).
   */
  /** @type {Map<string, Cannon>} */
  const cannons = perBattle(new Map());
  /** (a shell of the rest phase lands on nobody: cannonBlast) @type {Views} */
  const NO_VIEWS = new Map();
  const cannonRow = () => emodes?.[CANNON_KEY] || null;
  const cannonOn = () => !!(index && emodes && !failed && q() !== 'low' && cannonRow());
  /**
   * A point of cannon `k`: `up` above its tile, `fwd` along its barrel.
   * @param {Cannon} k
   * @param {number} [up]
   * @param {number} [fwd]
   */
  const cannonAt = (k, up = 0, fwd = 0) => {
    const [sx, sy] = DIR_STEP[k.dir] || DIR_STEP.DOWN;
    return { x: k.c + sx * fwd, y: k.r + sy * fwd, z: (k.z || 0) + up };
  };
  /** @param {Cannon} k */
  const cannonDir = (k) => { const [x, y] = DIR_STEP[k.dir] || DIR_STEP.DOWN; return { x, y }; };
  /**
   * One effect of a cannon (no owner, for battle `gen`): `turn` its root's turn (SpecialPoint0's), `dir` the direction it
   * is played with (the cannon's: `ParticleEffect.FaceTo`). Resolves its live entry, or null. On the ground as an enemy
   * shell's landing is (dshellFx, spawn `over: false`): split by its renderers' sorting at 'high', else under the units —
   * on the upper layer the target mark trap_cnnon_lockon and the landing covered the operator standing on the tile
   * (maintainer report 2026-12-08).
   * @param {number} gen
   * @param {string} name
   * @param {Pt} at
   * @param {Partial<LiveEntry>} extra
   * @param {{ turn?: readonly number[] | null, dir?: { x: number, y: number } | null }} [opts]
   * @returns {Promise<LiveEntry | null>}
   */
  async function cannonPlay(gen, name, at, extra, { turn = null, dir = null } = {}) {
    const r = efx(name);
    if (!r) return null;
    const lay = splitOn() ? 'split' : 'under';
    if (trace) trace({ kind: 'spawn', names: [r[1]], by: null, on: null, tag: extra.tag, at: { x: at.x, y: at.y, z: at.z }, layer: lay }); // tests
    if (dry) { dryFollow(r[0], r[1], null, null); return null; }
    if (!(await ensure()) || !lib) return null;
    const def = await lib.load(r[0], r[1]);
    if (!mod || !def || gen !== stormGen) return null;
    const inst = new mod.fxp.FxInstance(def, { quality: q(), dir, split: lay === 'split', floor: at.z || 0, pinned: !!extra.pinned });
    inst.object.position.set(at.x, at.y, at.z || 0);
    if (turn) inst.nodes[0]?.quaternion.set(turn[0], turn[1], turn[2], turn[3]);
    return addLive(inst, { view: at, owner: null, ...extra }, layers[lay]);
  }
  /**
   * Every frame: the battle's cannons stand (once each, when the layer and its tables are up): each one's trap_cnnon_a[effect_1] (INFINITY: trap_cnnon_idle at SpecialPoint0, held) and
   * trap_cnnon[born] (lifeTime 5: trap_cnnon_start on the ground, ended with the buff) — the client's token spawns as the
   * battle starts. Its trap_cnnon_a[death_effect] (trap_cnnon_destroyed as it leaves) is cannonBroken (the sim's 'cannon' `dead`).
   */
  function stepCannons() {
    if (!cannons.size || !cannonOn()) return;
    const row = /** @type {ERow} */ (cannonRow()), gen = stormGen;   // (cannonOn tested it)
    for (const k of cannons.values()) {
      // a cannon of the rest phase (setCannons `rest`): no battle runs it, so it shoots by this clock — the same cast,
      // shell and landing as the sim's signals draw, every `every` s from the moment it stood, hitting nobody
      if (k.rest && k.far && !k.dead) {
        if (clockS >= k.next) {
          k.next = Math.max(k.next + k.every, clockS);
          const t = Math.hypot(k.far.x - k.c, k.far.y - k.r) / (Number(row.skills?.enemycannon00d?.proj?.speed) || 5);
          if (cannonFx(['fx', 'cannon', k.c, k.r, { fire: 1, tx: k.far.x, ty: k.far.y, t }])) k.lands.push({ at: clockS + t, x: k.far.x, y: k.far.y });
        }
        while (k.lands.length && k.lands[0].at <= clockS) { const l = /** @type {Cannon['lands'][number]} */ (k.lands.shift()); cannonBlast(['fx', 'explode', l.x, l.y, { kind: 'cnnonShell', hit: [] }], NO_VIEWS); }
      }
      if (k.laid) continue;
      k.laid = true;
      /** @param {LiveEntry | null} l */
      const hold = (l) => { if (!l) return; if (k.dead || gen !== stormGen) { l.keep = false; l.inst.stop(true); } else k.idle.push(l); };
      for (const n of row.aura || []) cannonPlay(gen, n, cannonAt(k), { buff: true, keep: true, pinned: true, tag: 'cannonIdle' }, { turn: MOUND_SP0_TURN, dir: cannonDir(k) }).then(hold, () => {});
      // its target mark: the passive buff cnnon_a[effect_manager] (TargetEffectManager) sends projectile_cnnon_target_mark
      // to SelectNormalTarget's tile as it starts — the tile its shells fall on —, which stays there with its reach effect
      // trap_cnnon_lockon until the cannon stops it (`_managedBySource`; cnnon_t[death] FinishManagedProjectiles): held as
      // its idle effect, in the rest phase and the battle alike
      if (k.far) for (const n of row.tileMark?.fx || []) cannonPlay(gen, n, { x: k.far.x, y: k.far.y, z: tileTop(k.far.x, k.far.y) }, { buff: true, keep: true, pinned: true, tag: 'cannonMark' }).then(hold, () => {});
      // (laid late — the effect files still loading — its born effect only while its 5 s last)
      if (clockS < k.t0 + 5) for (const n of row.buffFx?.['trap_cnnon[born]'] || []) cannonPlay(gen, n, cannonAt(k), { buff: true, until: k.t0 + 5, tag: 'cannonBorn' }, { dir: cannonDir(k) });
    }
  }
  /**
   * Cannon `k` takes a passenger on board (`on`) or lets it go: DurbusAbility `_passengerEffects` on the cannon meanwhile.
   * @param {Cannon} k
   * @param {boolean} on
   */
  function cannonCarry(k, on) {
    if (!on) {
      k.paxOn = false;
      if (k.pax) { k.pax.keep = false; k.pax.inst.stop(true); k.pax = null; }
      if (trace) trace({ kind: 'cannonCarryOff', names: [], by: null, at: null }); // tests
      return;
    }
    if (k.paxOn) return;
    k.paxOn = true;
    const n = cannonRow()?.passenger?.[0], gen = stormGen;
    if (n) cannonPlay(gen, n, cannonAt(k), { buff: true, keep: true, tag: 'cannonPax' }, { dir: cannonDir(k) })
      .then((l) => { if (!l) return; if (!k.paxOn || gen !== stormGen) { l.keep = false; l.inst.stop(true); } else k.pax = l; }, () => {});
  }
  /**
   * Cannon `k` breaks (the sim's 'cannon' `dead`): its token leaves, so the effects its buffs hold end with it (the idle
   * trap_cnnon_a[effect_1], the passenger sign), its shells in the air stop (their `_mainEffect` is cleared as a stopped
   * projectile's — Projectile.OnProjectileStop) and trap_cnnon_a[death_effect]'s ON_OWNER_FINISH creates
   * trap_cnnon_destroyed on it (the row's `ownerEnd`, enemy_bindings.py). Its model: render/app.js → board.setBrokenCannons.
   * @param {Cannon} k
   */
  function cannonBroken(k) {
    if (k.dead) return;
    k.dead = true;
    cannonCarry(k, false);
    for (const l of k.idle) { l.keep = false; l.inst.stop(true); }
    k.idle.length = 0;
    for (let i = trails.length - 1; i >= 0; i--) {
      const rec = trails[i];
      if (rec.cannon !== k) continue;
      finishShot(rec.inst);
      trails.splice(i, 1);
    }
    const gen = stormGen;
    for (const n of /** @type {ERow} */ (cannonRow()).ownerEnd || []) cannonPlay(gen, n, cannonAt(k), { buff: false, tag: 'cannonBroken' }, { dir: cannonDir(k) });
  }
  /**
   * The sim's fx 'cannon' { x, y: the cannon, carry: 1 | 0, pax } (it takes / drops a passenger), { fire: 1, tx, ty: the
   * tile, t: the flight, pax, id: the cannon's unit } (content/devices.js fireCannon) or { dead: 1 } (it breaks:
   * cannonBroken): its cast effect (EffectBehaviour `_effectsWhenStart` trap_cnnon_attack_start, SpecialPoint0 with its
   * turn) and the shell's trail from the muzzle to that tile in `t` (the projectile's `_raiseHeight` 0.7 arc) — a trail a
   * 'shotSlow' of that unit slows or clears (逻各斯 S3: the shell is a projectile of the sim). true = drawn.
   * @param {Ev} e
   */
  function cannonFx(e) {
    const o = /** @type {FxRec} */ (e[4] || {}), k = cannons.get(`${Number(e[2])},${Number(e[3])}`);
    if (!k || !cannonOn()) return false;
    if (o.dead) { cannonBroken(k); return true; }
    if (o.carry != null) { cannonCarry(k, !!o.carry); return true; }
    const part = /** @type {ERow} */ (cannonRow()).skills?.enemycannon00d, pr = part?.proj;
    const tx = Number(o.tx), ty = Number(o.ty), t = Number(o.t);
    if (!o.fire || !pr || !Number.isFinite(tx) || !Number.isFinite(ty)) return false;
    const gen = stormGen;
    for (const n of /** @type {EPart} */ (part).cast || []) cannonPlay(gen, n, cannonAt(k), { buff: false, tag: 'cannonCast' }, { turn: MOUND_SP0_TURN, dir: cannonDir(k) });
    const r = efx(Array.isArray(pr.trail) ? pr.trail[0] : null);
    if (r && t > 0 && t <= 6) {
      const p0 = cannonAt(k, CANNON_MUZZLE.up, CANNON_MUZZLE.fwd);
      if (dry) { if (trace) trace({ kind: 'spawn', names: [r[1]], by: null, on: null, tag: 'cannonShell', at: p0, to: { x: tx, y: ty }, esrc: o.id ?? null }); return true; } // tests
      if (!camRef || trailFull()) return true;
      const rec = { inst: null, esrc: o.id ?? null, etgt: null, tgt: null, cannon: k, x0: p0.x, y0: p0.y, z0: p0.z, tx, ty, tz: tileTop(tx, ty), k: 0, dur: Math.max(0.04, t), ...(lobOf(pr) ?? { arc: 0 }) };
      ensure().then((ok) => { if (ok && lib) launchTrail(rec, r[0], r[1]); }, () => {});
    }
    return true;
  }
  /**
   * The sim's fx 'explode' { x, y, kind: 'cnnonShell', hit: [unit ids] } where a 盐坨子炮's shell lands: its
   * `_effectsWhenReached` on the tile and its `_effectsWhenHit` on each unit it hits. true = drawn (no stand-in blast).
   * @param {Ev} e
   * @param {Views} views
   */
  function cannonBlast(e, views) {
    const pr = cannonOn() ? /** @type {ERow} */ (cannonRow()).skills?.enemycannon00d?.proj : null;
    if (!pr) return false;
    const x = Number(e[2]), y = Number(e[3]), gen = stormGen;
    const at = { x, y, z: tileTop(x, y) };
    for (const n of (pr.reached || []).slice(0, MAX_HIT_FX)) cannonPlay(gen, n, at, { buff: false, tag: 'cannonBlast' });
    const hit = /** @type {string[][]} */ ((pr.hit || []).map((n) => efx(n)).filter(Boolean).slice(0, MAX_HIT_FX));
    for (const id of Array.isArray(e[4]?.hit) ? e[4].hit : []) {
      const v = views.get(id);
      if (!v || v.alive === false || v.remove) continue;
      for (const r of hit) spawn(r[0], r[1], v, { owner: null, buff: false, tag: 'cannonHit' }, { over: true });
    }
    return true;
  }
  /**
   * The projectile record of shot `key` when it can be drawn officially (the layer on, its trail or hit extracted), else null.
   * @param {View | null | undefined} owner
   * @param {unknown} key
   */
  function eshotDrawable(owner, key) {
    if (!owner || !index || !emodes || failed || q() === 'low') return null;
    const pr = eprojOf(owner, key);
    return pr && [...(pr.trail || []), ...(pr.hit || []), ...(pr.reached || [])].some(efx) ? pr : null;
  }
  /**
   * @param {Views} views
   * @param {FxRec} o
   */
  function eshotFx(o, views) {
    const shooter = o.id != null ? views.get(o.id) : null;
    const from = o.from != null ? views.get(o.from) : shooter;
    const tgt = o.tgt != null ? views.get(o.tgt) : null;
    const owner = /** @type {View} */ (shooter || from);   // (eshotDrawable tests it)
    const pr = eshotDrawable(owner, o.key);
    // a straight shot (FIXED_DIRECTION: `dir` + `range`, content/enemies/helpers.js lineShot) flies with or without a target
    const dir = Array.isArray(o.dir) && o.dir.length >= 2 ? [Number(o.dir[0]) || 0, Number(o.dir[1]) || 0] : null;
    // a shot at a tile (`tx`, `ty`: 自制投石机's stone with its target gone, special.js catapultThrow)
    const spot = !tgt && !dir && Number.isFinite(o.tx) && Number.isFinite(o.ty) ? { tx: Number(o.tx), ty: Number(o.ty), tz: tileTop(Number(o.tx), Number(o.ty)) } : null;
    if (!pr || !from || (!tgt && !dir && !spot)) return false;
    // the cast's own effects when no 'enemySkill' came before it (one play per ability and moment: eskillFx)
    if (shooter && typeof o.ability === 'string' && o.ability) eskillFx(shooter, o.ability, { start: false });
    const t = Number(o.t) > 0 ? Number(o.t) : 0;
    // 2026-10-31: its start effects where it leaves (projectile_enemy_actoxi's enemy_actoxi_die_2_start, the only one so far)
    if (Array.isArray(pr.start) && pr.start.length) eplay(owner, pr.start, { at: from });
    if (tgt && Array.isArray(pr.targetStart) && pr.targetStart.length) eplay(owner, pr.targetStart, { at: tgt });
    const r = efx(Array.isArray(pr.trail) ? pr.trail[0] : null);
    if (r && camRef && t > 0 && t <= (dir ? 12 : 6) && !pr.link && !trailFull()) {
      // (2026-12-16) a mount group's shot from the point the sim took (`pt`: 假想敌：茧's Net — its skill's record names the group)
      const p0 = from === shooter ? eshotFrom(from, pr.mount, groupPointKey(skillProjOf(shooter, o.key), o.pt)) : shotTo(from);
      /** @type {ShotRec} */
      let rec;
      if (dir) {
        // straight along `dir` (board axes: +x the next column, +y the next row up) to the predicted first hit, `range` tiles
        // out — the sim's own sweep decides the hit; level at its start height [추정]
        const range = Number(o.range) > 0 ? Number(o.range) : t * (Number(o.speed) || Number(pr.speed) || 5);
        rec = { inst: null, esrc: o.id ?? o.from, etgt: null, tgt: null, x0: p0.x, y0: p0.y, z0: p0.z, tx: p0.x + dir[0] * range, ty: p0.y + dir[1] * range, tz: p0.z, k: 0, dur: Math.max(0.04, t), arc: 0 };
      } else {
        const arc = (o.move ?? pr.move) === 'PARACURVE' || (o.move == null && Number(pr.raise) > 0) ? Math.max(0, Number(pr.raise) || 0) : 0;
        rec = { inst: null, esrc: o.id ?? o.from, etgt: o.tgt, tgt, x0: p0.x, y0: p0.y, z0: p0.z, ...(spot ?? aimOf(/** @type {View} */ (tgt))), k: 0, dur: Math.max(0.04, t), arc, noRaise: Number(pr.noRaise) };
      }
      ensure().then((ok) => { if (ok && lib) launchTrail(rec, r[0], r[1]); }, () => {});
    }
    if (dir) return true;   // its hit: the 'dmg' the sim's sweep makes (eskillHit draws the projectile's hit then)
    if (spot) return true;  // its landing: the 'explode' `reach` (eshotBlast)
    // a shot that lands as an area (`zone`: 假想敌：蚀裂's 毒雾): its reach effects stand there with the fx 'zone' (eprojAreaFx)
    if (o.zone && o.id != null) { ezoneShots.set(o.id, pr); if (ezoneShots.size > 64) ezoneShots.delete(ezoneShots.keys().next().value); }
    const land = [...new Set([...(pr.hit || []), ...(o.zone || o.burst ? [] : pr.reached || [])])].filter((n) => efx(n)).slice(0, MAX_HIT_FX);   // (`burst`: with its 'explode', eshotBlast)
    eshotLand.set(`${o.id ?? o.from}:${o.tgt}`, clockS + t);
    eshotLast.set(o.id ?? o.from, { tgt: o.tgt, t: clockS + t });
    if (eshotLast.size > 64) eshotLast.delete(eshotLast.keys().next().value);
    const go = () => { if (land.length && /** @type {View} */ (tgt).alive !== false && !/** @type {View} */ (tgt).remove) eplay(owner, land, { at: tgt }); };
    if (t > 0) castsDelayed.push({ t: clockS + t, run: go, esrc: o.id ?? o.from, etgt: o.tgt }); else go();   // esrc, etgt: shotSlowFx
    return true;
  }
  /**
   * 2026-10-31: 刺胄之弹 in flight — sim fx 'shell' { id: the shell, aim, tx, ty, ability, caster } of 假想敌：胄's skill 1
   * (content/bosses.js fireShell). Official: the skill's projectile_enemy_acstmr carries the shell (SummonEnemyBehaviour; the
   * shell, a BObjectFollowerEnemy, takes its position every tick), so that projectile's trail (enemy-modes.json
   * skills['1'].proj.trail, enemy_acstmr_move) flies from the boss's mount to the target's hit point as far along as the
   * shell is (stepTrails `ride`), ended as the shell goes — it arrives (its burst: eprojAreaFx) or is shot down. true = drawn.
   * @param {Ev} e
   * @param {Views} views
   */
  function eshellRide(e, views) {
    const o = /** @type {FxRec} */ (e[4]), boss = views.get(o.caster), shell = views.get(o.id);
    if (!boss || !shell || !eOn(boss)) return false;
    const pr = /** @type {EProj} */ (eskillPart(boss, o.ability)?.proj);   // (none: no `r` below)
    const r = efx(Array.isArray(pr?.trail) ? pr.trail[0] : null);
    const gx = Number(o.tx), gy = Number(o.ty);
    if (!r || pr.link || !Number.isFinite(gx) || !Number.isFinite(gy)) return false;
    if (dry) { if (trace) trace({ kind: 'spawn', names: [r[1]], by: ownerOf(shell), on: null, tag: 'ride', facing: 1 }); return true; } // tests
    if (!camRef || trailFull()) return false;
    const tgt = o.aim != null ? views.get(o.aim) || null : null;   // `aim`, not `tgt`: the cast below flies no trail of its own
    const from = eshotFrom(boss, pr.mount);
    const d0 = Math.hypot(gx - Number(e[2]), gy - Number(e[3]));
    const rec = { inst: null, tgt, x0: from.x, y0: from.y, z0: from.z, ...(tgt ? aimOf(tgt) : { tx: gx, ty: gy, tz: 0 }), k: 0,
      dur: d0 / (Number(pr.speed) > 0 ? Number(pr.speed) : 0.45), arc: 0, ride: shell, gx, gy, d0 };
    ensure().then((ok) => { if (ok && lib) launchTrail(rec, r[0], r[1]); }, () => {});
    return true;
  }
  /**
   * 2026-10-31: an enemy's area or burst left by an official projectile of its ability — sim fx 'zone' { x, y, r, dur, kind,
   * id, ability } (content/enemies/helpers.js zone) or 'explode' { x, y, r, kind, id, ability } (archetypes.js deathBoom).
   * That projectile's start / target-start / reach effects (enemy-modes.json skills[ability].proj) play on the spot: an area's
   * until its time is up, finished as a reach effect is (zoneEnd); a burst's once. Areas: 萨卡兹枯朽战士's PollutedDie
   * (projectile_enemy_nhpbr_polluted → enemy_nhpbr_attack_range) and 萨卡兹枯朽战车's PollutedRangedAtk
   * (projectile_enemy_nhtank_polluted → enemy_nhtank_attack_range) 【污染秽蚀】, 刺胄之弹's killed
   * (projectile_enemy_acstmr_s1 → enemy_acstmr_explode_range), 假想敌：蚀裂's 1 (projectile_enemy_actoxi → enemy_actoxi_idle,
   * the 毒雾); bursts: 高能源石虫 / 冰爆源石虫 / 卷心籽's boom (bslime_die_01_start, snslime_die_01_start, enemy_ftzlc_boom_01).
   * A projectile that flew there (a trail: 蚀裂's, eshotFx `zone`) brings its start and hit with the flight — its reach
   * effects alone stand here, from the record its shot left (ezoneShots) when its dead owner's view is gone meanwhile. The
   * procedural zone / ring stays when none is extracted. The 战车's shell flies with its attack (the ranged part's
   * projectile_enemy_nhtank — the polluted projectile has no trail). true = drawn here (ownFx).
   * @param {Ev} e
   * @param {Views} views
   */
  function eprojAreaFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]);
    if (!o || typeof o !== 'object' || o.id == null || typeof o.ability !== 'string' || !o.ability) return false;
    // (2026-12-16) a burst naming the units it hits (`hit`) may come after its fallen owner's view is gone: the view it left
    const v = /** @type {View} */ (views.get(o.id) || (Array.isArray(o.hit) ? edead.get(o.id) : undefined));   // (eOn and `&& v` test it)
    const pr = (eOn(v) ? eskillPart(v, o.ability)?.proj : null) || (e[1] === 'zone' && !failed && q() !== 'low' ? ezoneShots.get(o.id) : null);
    if (e[1] === 'zone') ezoneShots.delete(o.id);
    if (!pr) return false;
    const flew = Array.isArray(pr.trail) && pr.trail.length > 0;
    const names = [...new Set([...(flew ? [] : [...(pr.start || []), ...(pr.targetStart || []), ...(pr.tileStart || [])]), ...(pr.reached || [])])].filter((n) => efx(n));
    const at = { x: Number(e[2]), y: Number(e[3]), z: 0 };
    // 2026-12-16 (docs/rules/fx.md 「쓰러질 때 재능 이펙트」): a burst that names the units it hits (`hit`, not its damage or heal
    // events — a unit healed at full HP has none): its projectile's `_effectsWhenHit` on each (EffectBehaviour.OnHitTarget)
    // — 新手祭司学徒's death heal (projectile_enemy_mncrer_heal → enemy_mncrer_die_hit_1; no effect of its own on the spot)
    const hitOn = e[1] === 'explode' && Array.isArray(o.hit) && v ? /** @type {string[]} */ (pr.hit || []).filter((/** @type {string} */ n) => !!efx(n)).slice(0, MAX_HIT_FX) : [];
    if (hitOn.length) for (const id of /** @type {unknown[]} */ (o.hit)) { const t = views.get(id); if (t && t.alive !== false) eplay(v, hitOn, { at: t }); }
    if (!names.length && hitOn.length) return true;
    // 2026-11-26 (docs/rules/sim.md 「래트킹·'즈자이'의 투사체」 화면): an area that stays where it was put (not flown there) hits
    // the units in it each period with its projectile's `_effectsWhenHit` (EffectBehaviour.OnHitTarget, every hit) — on each
    // unit its 'dmg' hits until it ends (ezoneHit), not only within eskillHit's 3 s of the cast: 鼠王's 沙狱 (projectile_mousek_s2
    // → mousek_attack_01_hit, 15 s)
    const zdur = Math.max(0, Number(o.dur ?? o.duration) || 0);
    if (e[1] === 'zone' && !flew && v && (pr.hit || []).some(efx)) {
      const list = ezoneHits.get(o.id) || [];
      list.push({ x: at.x, y: at.y, r: Math.max(0.5, Number(o.r) || 0) + 0.5, until: clockS + (zdur > 0 ? zdur : 3), part: { proj: { hit: pr.hit } } });
      ezoneHits.set(o.id, list.filter((z) => z.until >= clockS).slice(-8));
      if (ezoneHits.size > 64) ezoneHits.delete(ezoneHits.keys().next().value);
    }
    if (!names.length) {
      // (2026-11-26) a projectile with no effect of its own while it lasts (no start / reach effects) whose ability's cast-target
      // effect is extracted: that effect, played at the cast's start (ecastTgtFx), is the area the client shows — 鼠王's 沙狱
      // (mousek_skill_02_range, a round sandstorm of about 1.4 tiles' radius over the 3 × 3 box it hits): no stand-in zone
      const part = e[1] === 'zone' && eOn(v) ? eskillPart(v, o.ability) : null;
      return !!part && (part.castTgt || []).some(efx);
    }
    if (e[1] !== 'zone') {
      for (const n of names.slice(0, MAX_HIT_FX)) { const r = /** @type {string[]} */ (efx(n)); spawn(r[0], r[1], at, { owner: null, buff: false }, { over: false }); }
      // 2026-11-12: its burst's damage of this tick — the projectile's own hit effects on each unit (AREA_SHOT_BLASTS)
      if (AREA_SHOT_BLASTS.has(o.kind) && v) {
        dblasts.set(o.id, { t: clockS, rec: { src: v, pr: { hit: pr.hit || [] } } });
        if (dblasts.size > 64) dblasts.delete(dblasts.keys().next().value);
      }
      return true;
    }
    const until = clockS + (zdur > 0 ? zdur : 3);
    for (const n of names.slice(0, MAX_HIT_FX)) {
      const r = /** @type {string[]} */ (efx(n));   // (names: the extracted ones)
      spawn(r[0], r[1], at, { owner: null, buff: false, until }, { over: false }).then((l) => { if (l) zoneEnd(l, until, true); });
    }
    return true;
  }
  /**
   * 2026-11-10 (docs/rules/fx.md 「규정 보스 고치·지느러미의 이펙트」): the sim's fx of 假想敌：茧 / 鳍 (content/bosses.js kitSpider,
   * kitWeb, kitEel) that the official effects stand for — true = drawn here (or drawn by the status they come with), no stand-in:
   * - 'phase' acspiderEvade / aceelShield: the buff's own effect (acspdier[evade] → enemy_acspider_buff_mask_01, aceel[shield] →
   *   …_shield_start_loop) is the sim status's (`fxTag`, fxstatus.js) — not the vanish puff as well;
   * - 'phase' aceelShieldEnd: blocked, aceel[shield]'s ON_OWNER_BLOCKEE_CHANGED creates enemy_aceel_skill_01_shield_end on the 鳍
   *   (CheckBlocked → CreateEffect, the buff template; enemy-modes.json `buffBlocked`) once; the strong attack's enemy_aceel_skill_01_shield_buff is
   *   aceel[power-atk]'s, again the status's;
   * - 'link' aceelChain: a jump of the 鳍's shot (`key`: projectile_enemy_aceel, _pwratk while aceel[power-atk] is on) flies from
   *   the unit hit last to the next — its trail and hit as an 'enemyShot' (eshotFx), the hit at the landing;
   * - 'summon' of 淤困之茧: its prefab has no `_startEffect` (no birth effect) and it is drawn by the acweb[vfx] it creates on the
   *   operator it binds (fxstatus.js `viewOf`) — no summon puff.
   * Without the boss's effects extracted, false: the stand-ins stay.
   */
  /** @type {Record<string, string>} */
  const AC_PHASE_BUFF = { acspiderEvade: 'acspdier[evade]', aceelShield: 'aceel[shield]' };
  /** @type {Set<unknown>} */
  const AC_NO_BORN = new Set(['enemy_9036_acweb']);
  // 2026-11-12 (docs/rules/fx.md 「규정 특수 적 항목·호위」): enemies whose sim form change is the client's SwitchMode alone — it
  // creates no effect (stepEnemies), so the 'phase' of their setForm draws no stand-in: 神勇的帕拉杜利斯 into Run and back,
  // 暴走食人花 into Eat and back (whether or not the view says it knows the form: formSwitchOnly is the general rule)
  /** @type {Set<unknown>} */
  const SWITCH_ONLY = new Set(['enemy_10163_mnctur_2', 'enemy_10003_trwlpl_2']);
  /**
   * 2026-11-12 (docs/rules/fx.md 「규정 수배 카드 적」): an enemy skill cast in a mode the sim holds as a form, whose buff's effect
   * lasts while that buff does — held from its 'enemySkill' until the 'phase' leaving that form (or its death): defId →
   * { ability: form }. 暴走食人花's Skills/Eat in mode Eat (bounty.js kitTrwlpl → form 'eat' for its 20 s): enemy_trwlpl_s's
   * effect enemy_trwlpl_idlebuff_02 (a looping prefab).
   */
  /** @type {Readonly<Record<string, Readonly<Record<string, string>> | undefined>>} */
  const FORM_HELD_SKILLS = Object.freeze({ enemy_10003_trwlpl_2: Object.freeze({ Eat: 'eat' }) });
  /**
   * 2026-11-12 (docs/rules/fx.md 「규정 특수 적 항목·호위」): a sim 'phase' { id, kind, form } of an enemy (or a walking ally)
   * into a form its model draws (render/units.js FORMS / SKIN_FORMS: the view's knowsForm — every FORM_MODES form is one), or
   * back (form null) — the client's SwitchMode, which creates no effect: the clip set (and its change clip) is the switch, no
   * stand-in puff on top. A form the model does not draw keeps the puff (nothing else shows it).
   * @param {Views} views
   * @param {FxRec} o
   */
  function formSwitchOnly(o, views) {
    const v = views.get(o.id);
    if (!v?.info || !(v.info.side === 'enemy' || v.info.walks)) return false;
    return typeof v.knowsForm === 'function' && !!v.knowsForm(o.form);
  }
  const BUFF_EV_OWNER_KILLED = 3;   // Buff.Event ON_OWNER_KILLED
  /**
   * 2026-12-07 (docs/rules/render.md 「적 프리팹 모드의 클립 — 액젓 추천자·수둔 닌자」 길조의 비린 `Stun`): a sim 'phase'
   * { id, buff, on } naming the moment one of its own passive buffs is enabled (on) or disabled — what that buff template's
   * ON_BUFF_ENABLE / ON_BUFF_DISABLE (Buff.Event 24 / 25) creates on its owner, once (enemy-modes.json `buffEnable` /
   * `buffDisable` by the buff key, enemy_bindings.py): 吉兆飞鳞's parrot_fly — enemy_parrot_land as a stun grounds it,
   * enemy_parrot_takeoff as it floats again. True when it played one (that is the moment's effect: no stand-in puff).
   * 2026-12-07 (docs/rules/fx.md 「적 이펙트 바인딩」 중첩 버프 템플릿의 사건): an fx { id, buff, ev } (any kind) names the
   * event `ev` (Buff.Event) of a buff its buffs' nodes create — what that event creates on its owner, once (enemy-modes.json
   * `buffEvent` { buff key: { event: [effects] } }): 喷气人's balloon_s[trigger] tick (2) as it takes off, its
   * balloon_s[fly] end (1) as it lands.
   * 2026-12-16 (docs/rules/fx.md 「적 이펙트 바인딩」 쓰러질 때 재능 이펙트): ev 3 (ON_OWNER_KILLED) of a buff it holds — what
   * that template's CreateEffect makes on it as it is killed (`buffEvent` under its own key): 新手祭司学徒's
   * enemy_mncrer_die_start (sim fx 'ownerKilled'), 远眺's enemy_hummbd_die_02 (its 'explode' kind 'expose', whose CreateBuffInCircleRange the
   * sim plays). It comes after its 'die' (stopOwned): played unowned like its dead effect (`_createEffectHoldBySource` false —
   * the falling body does not hold it).
   * @param {Views} views
   * @param {FxRec} o
   */
  function ebuffSwitch(o, views) {
    const v = views.get(o.id);
    if (!eOn(v)) return false;
    const b = ebindOf(v), key = /** @type {string} */ (o.buff);
    const ns = (o.ev != null ? b?.buffEvent?.[key]?.[String(o.ev)] : b?.[o.on ? 'buffEnable' : 'buffDisable']?.[key] || []) || [];
    const play = ns.filter((n) => efx(n));
    if (play.length) eplay(/** @type {View} */ (v), play, Number(o.ev) === BUFF_EV_OWNER_KILLED ? { owner: null, tag: 'dead' } : {});
    return play.length > 0;
  }
  /**
   * @param {Views} views
   * @param {FxRec} o
   */
  function formHeldEnd(o, views) {
    const v = views.get(o.id), m = v ? FORM_HELD_SKILLS[v.info?.defId] : null;
    if (m) for (const [k, f] of Object.entries(m)) if (o.form !== f) eskillFx(/** @type {View} */ (v), k, { on: false });
  }
  /** @param {Ev} e @param {Views} views */
  function acBossFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]);
    if (!o || typeof o !== 'object') return false;
    if (e[1] === 'phase' && 'form' in o && SWITCH_ONLY.has(views.get(o.id)?.info?.defId)) return true;
    if (e[1] === 'phase' && (/** @type {string} */ (o.kind) in AC_PHASE_BUFF || o.kind === 'aceelShieldEnd')) {
      const v = /** @type {View} */ (views.get(o.id));   // (eOn tests it)
      if (!eOn(v)) return false;
      if (o.kind !== 'aceelShieldEnd') return (ebindOf(v)?.buffFx?.[AC_PHASE_BUFF[/** @type {string} */ (o.kind)]] || []).some(efx);
      const ns = (ebindOf(v)?.buffBlocked?.['aceel[shield]'] || []).filter((n) => efx(n));   // enemy-modes.json `buffBlocked`
      if (!ns.length) return false;
      eplay(v, ns);
      return true;
    }
    if (e[1] === 'link' && o.kind === 'aceelChain' && typeof o.key === 'string') {
      return eshotFx({ id: o.id, from: o.from, tgt: o.to, key: o.key, t: Number(o.dur) || 0.2 }, views);
    }
    if (e[1] === 'summon' && AC_NO_BORN.has(o.key)) return !!(emodes?.[/** @type {string} */ (o.key)] && !/** @type {ERow} */ (emodes[/** @type {string} */ (o.key)]).start && eOn(views.get(o.id)));
    if (e[1] === 'zone' && o.kind === 'acspiderRain') return acRainFx(o, views);
    return false;
  }
  /**
   * 2026-11-11 (docs/rules/fx.md 「규정 사르곤 모래 늪」): 规程's 萨尔贡 6 流沙 — sim fx 'zone' { kind: 'sargonSand', x, y, dur }
   * (content/bonds/nation/sargon.js installSand) on the tile a member's skill start lays it on. Its tile listener
   * act3autochess_bond_sargon_tile_listener (CN battle/prefabs/[uc]dynamicabilities) puts its `_effectSettings` effect
   * map_v079_dikuai01 (CN map.ab: static floor meshes, no clip) on that tile once (`castedTimeThreshold` 1,
   * `_dontCreateNewEffectWhenCastedTimesSame`) and keeps it as long as the listener stays — the battle (`_fixClearOnEnd`).
   * The range ability act3autochess_bond_sargon_range (the 2× while a member's skill runs) has no effect of its own.
   * Without the effect extracted (or the layer down) the stand-in zone, drawn from the records below.
   */
  const SARGON_SAND = Object.freeze(['map', 'map_v079_dikuai01']);
  /**
   * 2026-11-16 (user report 「맵이 번쩍하더니 사르곤 장판이 다 없어짐」): the battle's 流沙 tiles, one record each
   * ({ x, y, l: its live floor, loading, none: its spawn gave nothing }), every floor laid from them (stepSand) —
   * - pinned: the lasting cap (liveOverCap, MAX_LASTING) used to end the oldest floors once a burst of skills filled it;
   * - a re-entry (render/app.js enterBattle: a watched field and back, a resync) clears the layer: the field meta's `sand`
   *   (Battle.fieldMeta) gives the list again (setSargonSand) — the sim's 'zone' fx comes once, when a tile is laid;
   * - a lost context, quality 'low' or no extracted floor: the records stay (teardown keeps them) and each gets the
   *   procedural stand-in zone (`standIn`, keyed by its record: drawn again in place, never stacked; faded out when the
   *   official floors come back).
   * The 'zone' fx is always owned here (onEvent, before its index / quality return): the stand-in comes from the records.
   */
  /** @type {SandFloor[]} */
  const sandFloors = perBattle([]);
  let sandWait = false;   // a record has no floor / stand-in yet (or lost it to a clear / teardown)
  /** @type {boolean | null} */
  let sandMode = null;    // sandOfficial() at the last stepSand
  /**
   * @param {number} x
   * @param {number} y
   */
  function addSand(x, y) {
    x = Math.round(Number(x)); y = Math.round(Number(y));
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    sandFloors.push({ x, y, l: null, loading: false, none: false, stood: false, key: `sargonSand:${sandFloors.length}` });
    sandWait = true;
    return true;
  }
  /** Whether the floors can be official now (else the stand-ins draw); null while the effect index still loads. */
  function sandOfficial() {
    if (failed || q() === 'low') return false;
    if (!index) return indexDone ? false : null;
    return !!index.bundles?.[SARGON_SAND[0]]?.includes(SARGON_SAND[1]);
  }
  // (2026-11-14, user report: the stand-in circle in a real match) the tile is the event's x / y (Battle.fx puts them in
  // the tuple, not in its extra)
  /** @param {Ev} e */
  function sargonSandFx(e) {
    if (addSand(/** @type {number} */ (e[2]), /** @type {number} */ (e[3]))) stepSand();
  }
  function stepSand() {
    if (!sandFloors.length) return;
    const mode = sandOfficial();
    if (mode === sandMode && !sandWait) return;
    sandMode = mode;
    if (mode === null) return;   // the index still loads: neither yet
    sandWait = false;
    if (mode === false) {
      for (const rec of sandFloors) {
        if (rec.stood) continue;
        rec.stood = true;
        try { standIn('zone', rec.x, rec.y, { r: 0.5, dur: 1e4, kind: 'sargonSand', tiles: 'box', key: rec.key }); } catch { /* never breaks the view */ }
      }
      return;
    }
    for (const rec of sandFloors) {
      if (!rec.stood) continue;
      rec.stood = false;
      try { standIn('zone', rec.x, rec.y, { r: 0.5, dur: 0.6, kind: 'sargonSand', key: rec.key }); } catch { /* fades out */ }
    }
    let g = null;
    try { g = grid(); } catch { /* the board's floor */ }
    for (const rec of sandFloors) {
      if (rec.l || rec.loading || rec.none) continue;
      const cell = Array.isArray(g) ? g[rec.y]?.[rec.x] : null;
      rec.loading = true;
      const g0 = gen;   // the layer it is laid on (teardown: the records wait for the next one)
      spawn(SARGON_SAND[0], SARGON_SAND[1], { x: rec.x, y: rec.y, z: cell ? (cell.h || 0) + (cell.devH || 0) : 0 },
        { owner: null, buff: true, keep: true, pinned: true, until: Infinity, tag: 'sargonSand' }, { over: false })
        .then((l) => {
          if (g0 !== gen) return;   // (teardown reset the record)
          rec.loading = false;
          // nothing came: its prefab cannot play (none) — or the layer went down meanwhile (quality 'low' before it was
          // made), and the next step decides again
          if (!l) { if (sandOfficial() === true) rec.none = true; else sandWait = true; return; }
          if (!sandFloors.includes(rec)) { l.keep = false; l.inst.stop(true); return; }   // its battle was cleared while it loaded
          rec.l = l;
        }, () => { rec.loading = false; });
    }
  }
  /**
   * 2026-11-26 (docs/rules/fx.md 「적 이펙트 바인딩」 칸 묶음 전역 버프): a tile-binding global buff's tiles — sim fx 'tileBind'
   * { id, by, key, tiles: [[x, y]] } (content/enemies/leaders.js: “邪魔的利刃”'s 【国度】, global buff rogue_3_blackfog[random_tile],
   * the tiles each step adds). SharedRandomTileGlobalBuff.TryAddBindingTiles creates the global buff's `_tileEffect`
   * (enemy-modes.json `tileBind[key]` of enemy `by`: enemy_smgrd_buff_03_range) on each tile as it adds it, and only
   * AbstractBindingTileGlobalBuff.OnReset (the battle's end) finishes them — they stay through the boss's knock-out. One
   * record per tile, laid like the 流沙 floors: pinned (never ended by the caps), laid on tiles (`tiled`: one step's tiles
   * share an effect time and merge in TileBatch), kept through a teardown, given again on a re-entry (m.field `tileBind`,
   * setTileBinds — the fx comes once per tile). No stand-in without the effect: none was drawn for it before.
   */
  /** @type {Map<string, BindTile>} */
  const bindTiles = perBattle(new Map());   // `${key}@${x},${y}` → its record
  /**
   * @param {unknown} by
   * @param {unknown} key
   * @param {unknown} tiles [[x, y]]
   */
  function addBindTiles(by, key, tiles) {
    if (typeof by !== 'string' || typeof key !== 'string' || !Array.isArray(tiles)) return;
    for (const t of tiles) {
      const x = Math.round(Number(t?.[0])), y = Math.round(Number(t?.[1]));
      if (!Number.isFinite(x) || !Number.isFinite(y) || bindTiles.has(`${key}@${x},${y}`)) continue;
      bindTiles.set(`${key}@${x},${y}`, { x, y, by, key, l: null, loading: false, none: false });
    }
  }
  function stepBindTiles() {
    if (!bindTiles.size || failed || q() === 'low') return;
    if (!index || !emodes) { if (!dry) ensure(); return; }
    let g = null;
    try { g = grid(); } catch { /* the board's floor */ }
    for (const rec of bindTiles.values()) {
      if (rec.loading || rec.none || (rec.l && live.includes(rec.l))) continue;
      rec.l = null;
      const r = efx(emodes[rec.by]?.tileBind?.[rec.key]?.[0]);
      if (!r) { rec.none = true; continue; }
      const cell = Array.isArray(g) ? g[rec.y]?.[rec.x] : null;
      rec.loading = true;
      const g0 = gen;   // the layer it is laid on (teardown: the records wait for the next one)
      spawn(r[0], r[1], { x: rec.x, y: rec.y, z: cell ? (cell.h || 0) + (cell.devH || 0) : 0 },
        { owner: null, buff: true, keep: true, pinned: true, tiled: true, until: Infinity, tag: 'tileBind' }, { over: false })
        .then((l) => {
          if (g0 !== gen) return;
          rec.loading = false;
          if (!l) { rec.none = true; return; }
          if (bindTiles.get(`${rec.key}@${rec.x},${rec.y}`) !== rec) { l.keep = false; l.inst.stop(true); return; }   // its battle was cleared while it loaded
          rec.l = l;
        }, () => { rec.loading = false; });
    }
  }
  /**
   * 2026-11-11 (docs/rules/fx.md 「규정 보스 고치·지느러미의 이펙트」): 假想敌：茧 (隐秘核心)'s 【悲惨之雨】 — sim fx 'zone'
   * { kind: 'acspiderRain', id, ability, field, dur, tiles: [r0, r1, c0, c1] }. Its `Left` / `Right` tile listeners
   * (AttachListenerToTileAbility) put their `_effectSettings` effect (enemy-modes.json skills[ability].tile:
   * enemy_acspider_debuff_ground_01) on each tile they cast on, held while the listener stays (`m_castedTileEffect`)
   * [추정·CN: the tiles are the selector's, CN-only — every drawn tile of `tiles`, the field the sim rains on; maintainer
   * decision 2026-11-11]. Each ends at the rain's end or as the 茧 dies (the ability goes with it), finished (its
   * `animFin` `end` → the fading clip). A new rain on the same field ends the one before. false (the stand-in zone) without
   * the effect extracted.
   */
  /** @type {Map<string, { id: unknown, live: LiveEntry[] }>} */
  const acRains = perBattle(new Map());   // `${spider id}:${field}` → { id, live: the floors }
  /** @type {Map<string, { l: LiveEntry | null, off: boolean, at: { x: number, y: number, z: number } }>} */
  const bandTiles = perBattle(new Map(), () => { for (const rec of bandTiles.values()) rec.off = true; }); // 2026-11-12 (setBandTiles): `${bundle}/${name}@${x},${y}` → { l: its live entry once loaded, off }
  /** @param {string} key */
  function acRainOff(key) {
    for (const l of acRains.get(key)?.live || []) if (!l.stopped) zoneEnd(l, Math.min(l.until ?? clockS, clockS), true);
    acRains.delete(key);
  }
  /**
   * @param {Views} views
   * @param {FxRec} o
   */
  function acRainFx(o, views) {
    const v = /** @type {View} */ (views.get(o.id));   // (eOn tests it)
    const t = Array.isArray(o.tiles) && o.tiles.length === 4 ? o.tiles.map(Number) : null;
    if (!eOn(v) || !t || !t.every(Number.isInteger)) return false;
    const names = /** @type {string[][]} */ ([...new Set(eskillPart(v, o.ability)?.tile || [])].map(efx).filter(Boolean));
    if (!names.length) return false;
    const key = `${o.id}:${o.field}`;
    acRainOff(key);
    /** @type {{ id: unknown, live: LiveEntry[] }} */
    const rec = { id: o.id, live: [] };
    acRains.set(key, rec);
    const until = clockS + Math.max(0, Number(o.dur) || 0);
    let g = null;
    try { g = grid(); } catch { /* every tile */ }
    for (let r = t[0]; r <= t[1]; r++) {
      for (let c = t[2]; c <= t[3]; c++) {
        const cell = Array.isArray(g) ? g[r]?.[c] : null;
        if (Array.isArray(g) && !cell?.drawn) continue;   // off the drawn board
        const at = { x: c, y: r, z: cell ? (cell.h || 0) + (cell.devH || 0) : 0 };
        for (const n of names) {
          spawn(n[0], n[1], at, { owner: null, buff: false, until, tag: 'acRain', pinned: true, tiled: true }, { over: false }).then((l) => {
            if (!l) return;
            if (acRains.get(key) !== rec) { zoneEnd(l, clockS, true); return; }   // its rain ended while it loaded
            zoneEnd(l, until, true);
            rec.live.push(l);
          });
        }
      }
    }
    return true;
  }
  /** @param {Views} views */
  function stepAcRains(views) {
    for (const [key, rec] of acRains) {
      const v = views.get(rec.id);
      if (!v || v.alive === false || v.remove) acRainOff(key);
      else if (rec.live.length && rec.live.every((l) => l.stopped)) acRains.delete(key);
    }
  }
  /**
   * 2026-11-12 (docs/rules/fx.md 「규정 영혼의 유해 무리」): 规程's 注能 / 粹影魂灵法骸 and 聚焦 / 棱镜魂灵残迹 (content/enemies/critic.js
   * kitSoulMage / kitSoulWizard). true = drawn here, no stand-in:
   * - the souls it holds: its soulBuff count changes only at the sim's fx 'capture' { id, n } (n held after), 'orbit' (one
   *   spent) and 'laser' (all spent) — counted here per view (`_fxSouls`), and its Common/Effect buff [fx_ctrl] (every
   *   0.3 s) keeps enemy_v050[fx][stack_1 … n] on it (FilterByBuffStackCount GE 1 / 2 / 3, each derived buff created once
   *   and finished as the count drops below: soul_01 … soul_0n together) — fxstatus.js wantedStatusFx (SOUL_TAGS);
   * - 'orbit' { id, n, key, r, ang, speed }: one fireball, projectile `key`'s `_mainEffect` (enemy-modes.json
   *   skills.summonfireball.proj.trail: enemy_Irmzrd_buff_01) circling its caster — RotateAroundMovement: the caster's
   *   world position + `r` along its direction, turned `speed` degrees a second about the map's forward axis (counter-
   *   clockwise, the sim's `ang` in the map frame); 'orbitEnd' { id, n, tgt } ends it (finished as a stopped projectile's
   *   main effect) and its `_effectsWhenHit` (proj.hit: enemy_Irmzrd_skill_hit_01) play on `tgt` when it struck one;
   * - 'laser' { id, x, y, to, key }: projectile `key`'s PositionBasedLineRenderer `_mainEffect` (enemy_lrwzrd_skill_line_01,
   *   world LineRenderers): its first point the caster's muzzle point (`_useMuzzlePointOffset`; `_startWorldOffset` and the
   *   facing's `_extraOffsetLeft` / `_Right` are a few hundredths of a tile — left out), its last the projectile's body —
   *   the HARPOON flies 1000 tiles / s, so at once the map's edge `to`, at the muzzle point's height (the same offset
   *   carried to the end) [추정·미조사: after the projectile reached its end the client adds `_endWorldOffsetWhenNotHit`
   *   (y 100) to the last point — not drawn]; 'laserEnd' { id } finishes it. Its hits on the units it strikes are the
   *   running Laser skill's (eskillHit: proj.hit enemy_lrwzrd_skill_hit_02 per 'dmg').
   */
  const SOUL_KINDS = new Set(['capture', 'orbit', 'orbitEnd', 'laser', 'laserEnd']);
  /** @type {Map<unknown, Map<unknown, SoulBall>>} */
  const soulBalls = perBattle(new Map());   // caster id → Map(ball n → { at, ang, speed, r, l, done })
  /** @type {Map<unknown, SoulLine>} */
  const soulLines = perBattle(new Map());   // caster id → { l, from, to, done }
  /** @param {Ev} e @param {Views} views */
  function soulFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]), kind = e[1];
    const v = /** @type {View} */ (o?.id != null ? views.get(o.id) : null);   // (eOn tests it)
    if (kind === 'capture') { if (v) v._fxSouls = Math.max(0, Number(o.n) || 0); return eOn(v); }
    if (kind === 'orbit' || kind === 'laser') if (v) v._fxSouls = kind === 'laser' ? 0 : Math.max(0, (v._fxSouls || 0) - 1);
    if (kind === 'orbitEnd') return soulBallEnd(o, views);
    if (kind === 'laserEnd') { soulLineEnd(o.id); return true; }
    if (!eOn(v)) return false;
    const pr = /** @type {EProj} */ (eprojOf(v, o.key) || eskillPart(v, kind === 'orbit' ? 'summonFireball' : 'Laser')?.proj);   // (none: no `r` below)
    const r = efx(Array.isArray(pr?.trail) ? pr.trail[0] : null);
    if (!r) return false;
    if (kind === 'orbit') {
      /** @type {SoulBall} */
      const ball = { at: { x: v.x, y: v.y, z: (v.z || 0) + (v.hover || 0) }, ang: Number(o.ang) || 0, speed: Number(o.speed) || 0,
        rad: Number(o.r) || 0, l: null, done: false, hit: pr.hit || [] };
      soulBallPlace(ball, v);
      let m = soulBalls.get(o.id);
      if (!m) soulBalls.set(o.id, m = new Map());
      m.set(o.n, ball);
      spawn(r[0], r[1], ball.at, { owner: null, buff: false, until: clockS + 3600, tag: 'soulBall' }, { over: true }).then((l) => {
        if (!l) return;
        if (ball.done) { finishShot(l.inst, l); return; }
        ball.l = l;
      });
      return true;
    }
    soulLineEnd(o.id);
    const to = Array.isArray(o.to) ? o.to.map(Number) : null;
    if (!to || !to.every(Number.isFinite)) return false;
    let from;
    try { from = eshotFrom(v, pr.mount); } catch { from = null; }   // (no camera yet: at its feet)
    if (!from || ![from.x, from.y, from.z].every(Number.isFinite)) from = { x: v.x, y: v.y, z: (v.z || 0) + (v.hover || 0) };
    const lift = from.z - ((v.z || 0) + (v.hover || 0));
    /** @type {SoulLine} */
    const rec = { l: null, from, to: { x: to[0], y: to[1], z: lift }, done: false };
    soulLines.set(o.id, rec);
    spawn(r[0], r[1], { x: from.x, y: from.y, z: 0 }, { owner: null, buff: false, until: clockS + 3600, tag: 'soulLaser' }, { over: true }).then((l) => {
      if (!l) return;
      if (rec.done) { finishShot(l.inst, l); return; }
      rec.l = l;
      l.inst.setLine?.(rec.from, rec.to);
    });
    return true;
  }
  /**
   * A fireball `ball` at its angle now, about caster `v`'s position.
   * @param {View} v
   * @param {SoulBall} ball
   */
  function soulBallPlace(ball, v) {
    const a = (ball.ang * Math.PI) / 180;
    ball.at.x = v.x + ball.rad * Math.cos(a);
    ball.at.y = v.y + ball.rad * Math.sin(a);
    ball.at.z = (v.z || 0) + (v.hover || 0);
  }
  /**
   * @param {Views} views
   * @param {{ id?: unknown, n?: unknown, tgt?: unknown }} o
   */
  function soulBallEnd(o, views) {
    const m = /** @type {Map<unknown, SoulBall>} */ (soulBalls.get(o.id)), ball = m?.get(o.n);   // (none: no ball)
    if (!ball) return true;
    m.delete(o.n);
    if (!m.size) soulBalls.delete(o.id);
    ball.done = true;
    if (ball.l) finishShot(ball.l.inst, ball.l);
    const tgt = o.tgt != null ? views.get(o.tgt) : null;
    const v = views.get(o.id);
    if (tgt) eplay(v || tgt, ball.hit.slice(0, MAX_HIT_FX), { at: tgt });
    return true;
  }
  /** @param {unknown} id */
  function soulLineEnd(id) {
    const rec = soulLines.get(id);
    if (!rec) return;
    soulLines.delete(id);
    rec.done = true;
    if (rec.l) finishShot(rec.l.inst, rec.l);
  }
  /**
   * The fireballs turn about their casters (game time `g`); a caster gone takes its fireballs and laser with it.
   * @param {Views} views
   * @param {number} g
   */
  function stepSouls(views, g) {
    for (const [id, m] of soulBalls) {
      const v = views.get(id);
      if (!v || v.alive === false || v.remove) { for (const n of [...m.keys()]) soulBallEnd({ id, n, tgt: null }, views); continue; }
      for (const ball of m.values()) { ball.ang += ball.speed * g; soulBallPlace(ball, v); }
    }
    for (const id of [...soulLines.keys()]) { const v = views.get(id); if (!v || v.alive === false || v.remove) soulLineEnd(id); }
  }
  /**
   * 2026-12-14 (docs/rules/fx.md 「적 채널 스킬의 줄 투사체」 충격지계): 冲击之械's 【威光冲击】 laser (its Bound, projectile
   * projectile_enemy_acfnca) — the sim's 'link' { from, to, kind 'acfncaLaser', dur, w } as it starts and every `dur` s while
   * it holds (content/bosses.js kitArmor laser). The projectile's BoxColliderLineEffectBehaviour (`proj.boxLine`:
   * enemy_acfnca_line_01, world-space looping LineRenderers 0.22 / 0.26 wide) draws the projectile's box — LaserHitBehaviour's
   * `_laserWidth` (`w`) wide, from the caster to the other 冲击之械 [추정·CN: a CN-only class, known by its fields only — every
   * LineRenderer through the box's four corners and closed (its `m_Loop`), `_heightOffset` (`boxLineZ`, 0 here) over EDGE_Z]
   * as both move. Each 'link' holds it `dur` + BOX_SLACK s more; either one's fall ends it at once (`_stopWhenSourceInvalid`,
   * `_stopIfTargetDead`: the sim's laser stops then too). true = drawn (no stand-in beam).
   */
  const BOX_SLACK = 0.25;
  /** @type {Map<string, BoxLine>} */
  const boxLines = perBattle(new Map());   // `${from}:${to}` → its record
  /** @param {Ev} e @param {Views} views */
  function eboxLineFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]), v = views.get(o.from), t = views.get(o.to), w = Number(o.w);
    if (!v || !t || v === t || !(w > 0) || !eOn(v)) return false;
    const pr = Object.values(ebindOf(v)?.skills || {}).map((p) => p?.proj).find((p) => typeof p?.boxLine === 'string');
    const r = pr?.boxLine ? efx(pr.boxLine) : null;
    if (!r) return false;
    const k = `${o.from}:${o.to}`, until = clockS + (Number(o.dur) > 0 ? Number(o.dur) : 1) + BOX_SLACK;
    const had = boxLines.get(k);
    if (had && !had.done) { had.until = Math.max(had.until, until); return true; }
    /** @type {BoxLine} */
    const rec = { from: o.from, to: o.to, half: w / 2, z: EDGE_Z + (Number(pr?.boxLineZ) || 0), until, l: null, done: false, pts: [], ax: 0, ay: 0, bx: 0, by: 0 };
    boxLines.set(k, rec);
    boxLinePlace(rec, v, t);
    spawn(r[0], r[1], { ...(rec.pts[0] || { x: v.x, y: v.y, z: rec.z }) }, { owner: null, buff: false, until: null, tag: 'boxLine' }, { over: false, hook: v }).then((l) => {
      if (!l) return;
      if (rec.done) { l.inst.stop(); return; }
      rec.l = l;
      if (rec.pts.length) l.inst.setPath?.(rec.pts);
    });
    return true;
  }
  /**
   * Box line `rec`'s outline between views `v` and `t` now (none while they stand on one point); true when it moved — its
   * points are kept and set again only then (the 冲击之械 stand still between their pushes).
   * @param {BoxLine} rec @param {View} v @param {View} t
   */
  function boxLinePlace(rec, v, t) {
    const dx = t.x - v.x, dy = t.y - v.y, L = Math.hypot(dx, dy);
    if (!(L > 1e-6)) return false;
    if (rec.pts.length && rec.ax === v.x && rec.ay === v.y && rec.bx === t.x && rec.by === t.y) return false;
    rec.ax = v.x; rec.ay = v.y; rec.bx = t.x; rec.by = t.y;
    const nx = (-dy / L) * rec.half, ny = (dx / L) * rec.half, z = rec.z;
    rec.pts = [{ x: v.x + nx, y: v.y + ny, z }, { x: t.x + nx, y: t.y + ny, z }, { x: t.x - nx, y: t.y - ny, z }, { x: v.x - nx, y: v.y - ny, z }, { x: v.x + nx, y: v.y + ny, z }];
    return true;
  }
  /** @param {string} k */
  function boxLineEnd(k) {
    const rec = boxLines.get(k);
    if (!rec) return;
    boxLines.delete(k);
    rec.done = true;
    if (rec.l) finishShot(rec.l.inst, rec.l);
  }
  /**
   * The box lines follow their two 冲击之械; one gone (or no 'link' for `dur` + BOX_SLACK s) ends its line.
   * @param {Views} views
   */
  function stepBoxLines(views) {
    for (const [k, rec] of [...boxLines]) {
      const v = views.get(rec.from), t = views.get(rec.to);
      if (!v || !t || v.alive === false || v.remove || t.alive === false || t.remove || clockS > rec.until) { boxLineEnd(k); continue; }
      if (boxLinePlace(rec, v, t) && rec.l) rec.l.inst.setPath?.(rec.pts);
    }
  }
  /**
   * 2026-10-10: “萨米的意志”'s 冰凌 — sim fx 'column' { x, y, c, id, key, sub, r0, dir, speed, dist, life } once at the strike
   * (content/bosses.js kitDeer, docs/rules/sim.md 「萨米的意志 冰凌」): projectile `key` runs from row `r0` of column `c` along
   * `dir` at `speed` and places projectile `sub` on the tile k·`dist` from the start as it passes (k·dist / speed s after the
   * strike); each sub lives `life` s and then hits that tile. Official: `key`'s `_mainEffect` along the column (the client's
   * projectile_enemy_smdeer has none) and each sub's `_mainEffect` / `_effectsWhenReached` on its tile as it is placed
   * (AttachToTarget `_immediatelyReach` — reached at once [추정: the reach effect plays as it is placed]); its `_effectsWhenHit`
   * belong to the 'dmg' of the hit. Without any of them extracted, render/fx.js's pillar per tile at its hit moment
   * (`standIn`), no longer one for the column at once. Tiles off the drawn field are skipped (their timing kept).
   * Handled even when the official layer is off (the stand-ins' timing). true = drawn here (ownFx).
   * @param {Ev} e
   * @param {Views} views
   */
  function ecolumnFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]);
    const speed = Number(o?.speed);
    if (!o || typeof o !== 'object' || o.r0 == null || !(speed > 0)) return false;
    const c0 = Number(o.c ?? e[2]), r0 = Number(o.r0);
    if (!Number.isFinite(c0) || !Number.isFinite(r0)) return false;
    const dir = Array.isArray(o.dir) && o.dir.length >= 2 ? [Number(o.dir[0]) || 0, Number(o.dir[1]) || 0] : [0, -1];
    const dist = Number(o.dist) > 0 ? Number(o.dist) : 1, life = Number(o.life) > 0 ? Number(o.life) : 1;
    const on = !!(index && emodes && !failed && q() !== 'low');
    const v = views?.get?.(o.id) || null;
    const main = on ? eprojOf(v, o.key) : null, sub = on ? eprojOf(v, o.sub) : null;
    const subFx = /** @type {string[][]} */ (sub ? [...new Set([...(sub.trail || []), ...(sub.reached || []), ...(sub.start || [])])].map(efx).filter(Boolean) : []);
    const mainR = main ? efx(Array.isArray(main.trail) ? main.trail[0] : null) : null;
    let rect = null;
    try { rect = fieldRect(); } catch { /* every tile */ }
    /**
     * @param {number} r
     * @param {number} c
     */
    const shown = (r, c) => !rect || ![rect.r0, rect.r1, rect.c0, rect.c1].every(Number.isFinite)
      || (r >= rect.r0 - 0.5 && r <= rect.r1 + 0.5 && c >= rect.c0 - 0.5 && c <= rect.c1 + 0.5);
    const cells = [];
    for (let k = 0; k < 64; k++) {
      const r = r0 + dir[1] * k * dist, c = c0 + dir[0] * k * dist;
      if (r < -0.5 || c < -0.5 || r > 18.5 || c > BATTLE_COLS - 0.5) break;   // off the grid: the main projectile stops
      cells.push({ r, c, t: (k * dist) / speed });
    }
    const official = !!(subFx.length || mainR);
    if (official) {
      for (const cell of cells) {
        if (!shown(cell.r, cell.c) || !subFx.length) continue;
        const at = { x: cell.c, y: cell.r, z: 0 };
        castsDelayed.push({ t: clockS + cell.t, run: () => { for (const f of subFx.slice(0, MAX_HIT_FX)) spawn(f[0], f[1], at, { owner: null, buff: false }); } });
      }
      if (mainR && cells.length > 1 && camRef && !trailFull()) {
        const last = cells[cells.length - 1];
        const rec = { inst: null, tgt: null, x0: c0, y0: r0, z0: 0, tx: last.c, ty: last.r, tz: 0, k: 0, dur: Math.max(0.04, last.t), arc: 0 };
        ensure().then((ok) => { if (ok && lib) launchTrail(rec, mainR[0], mainR[1]); }, () => {});
      }
    } else if (!official) {
      for (const cell of cells) {
        if (!shown(cell.r, cell.c)) continue;
        castsDelayed.push({ t: clockS + cell.t + life, run: () => { try { standIn('column', cell.c, cell.r, { r: 0.5 }); } catch { /* never breaks the view */ } } });
      }
    }
    ownFx.add(e);
    return true;
  }

  // the sim's procedural stand-in beams that come right before a content shot ('beam' { from, to, kind }, then 'enemyShot'
  // { from, tgt, key }: fly.js FireWeapon, bosses.js 碎铳之簧 / 管 / 弦, leaders.js ChainBuff) → the projectile each stands in
  // for: not drawn when that projectile is drawn officially (eshotFx)
  /** @type {Readonly<Record<string, string | undefined>>} */
  const SHOT_BEAMS = {
    fireWeapon: 'projectile_enemy_acfort_skill', springBullet: 'projectile_enemy_actrpb', springCombo: 'projectile_enemy_actrpc',
    acdumlStrike: 'projectile_enemy_acduml', acdummStrike: 'projectile_enemy_acdumm', chainBuff: 'projectile_enemy_smsha_s',
  };
  /**
   * Damage by `by` on `tid` around the landing of its official shot: the projectile's own hit effects are the shot's.
   * @param {unknown} by
   * @param {unknown} tid
   */
  const eshotHitDone = (by, tid) => Math.abs(clockS - (eshotLand.get(`${by}:${tid}`) ?? -99)) < 0.6;
  /**
   * An attack's / skill's effects on a unit its damage hit: its hit list + its projectile's hit / reach, ≤ MAX_HIT_FX.
   * @param {View} src
   * @param {View} tgt
   * @param {EPart} part
   * @param {boolean} [noProj]
   */
  function ehitFx(src, part, tgt, noProj = false) {
    const pr = /** @type {EProj} */ (noProj ? {} : part.proj || {});
    let names = [...new Set([...(part.hit || []), ...(pr.hit || []), ...(pr.reached || [])])].filter((n) => efx(n)).slice(0, MAX_HIT_FX);
    // (2026-11-16, official client — EffectBehaviour.OnProjectileReached) a flying projectile's reach effects made on the ground
    // where it reached (enemy-modes.json proj.ground: `_forceReachTargetGround`, 烹泉's shell) stand under its end (shellLand), not
    // on the target; an AttachToTarget one (no `move`: 高准度伦蒂尼姆城防自行炮's, 萨卡兹王庭军精锐术师's — `_attachToMountPoint` 0) sits on
    // its target's spot already
    const ground = pr.move && Array.isArray(pr.ground) ? names.filter((n) => /** @type {string[]} */ (pr.ground).includes(n)) : [];
    if (ground.length) { eplay(src, edirs(src, part, ground), { at: shellLand(tgt) }); names = names.filter((n) => !ground.includes(n)); }
    const aim = new Set(part.aim || []);
    const plain = edirs(src, part, names.filter((n) => !aim.has(n)));
    if (plain.length) eplay(src, plain, { at: tgt });
    const aimed = names.filter((n) => aim.has(n));
    if (aimed.length) eplay(src, aimed, { at: tgt, aim: src });
    if (Array.isArray(part.hitBuff) && part.hitBuff.length) eholdBuff(src, part, tgt);
  }
  // 2026-10-11, official client, round 2 — a buff an enemy's attack puts on its target shows its own effect on that target
  // while the buff lasts, one per name per unit: client `Entity.AddBuffEffect` keeps it with a ref count
  // (`BuffEffectHolder.refCounter`) and `RemoveBuffEffect` finishes it as the last buff of that name ends.
  // enemy-modes.json `hitBuffLife` { name: life } (enemy_bindings.py): a LIMITED buff — held `life` s, a hit while it stands
  // renews it (the client's DEFAULT override queues the new buff and the effect stays to the last one's end); IMMEDIATELY (0) —
  // the prefab's own run; a buff whose end the tables
  // do not give (INFINITY / CUSTOM: a stun's, a status's — its end is the sim's) — the prefab's own run as before, but one at
  // a time per name on the unit (no second copy while one plays) [추정].
  /** @type {Map<string, { l: LiveEntry | null, until: number | undefined }>} */
  const ebuffs = perBattle(new Map());   // `${target id}:${prefab}` → { l: live entry | null while it loads, until }
  /**
   * @param {View} src @param {View} tgt
   * @param {EPart} part
   */
  function eholdBuff(src, part, tgt) {
    const tid = ownerOf(tgt);
    for (const n of /** @type {string[]} */ (part.hitBuff).slice(0, 2)) {   // (ehitFx tested it)
      const r = efx(n);
      if (!r) continue;
      const life = /** @type {number} */ (part.hitBuffLife?.[n]);   // (none: undefined — neither 0 nor > 0)
      if (life === 0) { eplay(src, [n], { at: tgt }); continue; }
      if (tgt._fxStatusOn?.has(`${r[0]}/${r[1]}`)) continue;   // a status holds that buff's effect as long as the sim holds the buff
      const until = life > 0 ? clockS + life : undefined;
      const key = `${tid}:${n}`;
      const rec = ebuffs.get(key);
      if (rec && (!rec.l || (!rec.l.stopped && !rec.l.inst.stopping && live.includes(rec.l)))) {
        if (until !== undefined) { rec.until = until; if (rec.l) rec.l.until = until; }
        continue;
      }
      /** @type {{ l: LiveEntry | null, until: number | undefined }} */
      const nr = { l: null, until };
      ebuffs.set(key, nr);
      spawn(r[0], r[1], tgt, { owner: null, buff: false, on: tid, until, tag: 'debuff' }, { over: true, facing: efacing(src) }).then((l) => {
        if (!l) { if (ebuffs.get(key) === nr) ebuffs.delete(key); return; }
        nr.l = l;
        if (nr.until !== undefined) l.until = nr.until;
        if (gone.has(tid) || ebuffs.get(key) !== nr) l.inst.stop(true);
      });
    }
  }
  /**
   * The status of buff effect `n` on unit `tid` came on (statusOn): it is the one its attacker's hit has just started here —
   * one effect per name on a unit (`refCounter`), the status's from now.
   * @param {unknown} tid
   * @param {string} n
   */
  function eholdToStatus(tid, n) {
    const key = `${tid}:${n}`, rec = ebuffs.get(key);
    if (!rec) return;
    ebuffs.delete(key);
    rec.l?.inst.stop(true);
  }
  // 2026-10-10: a buff's line effect (its template's `Nodes.CreateLineEffect` on ON_BUFF_START — client `Execute`:
  // the effect is made on the buff's owner and its LineEffectEmitterDynamic gets start owner = the buff's source,
  // end owner = the owner; fx_extract.py `lineDyn` has the prefab's mount points and start / end effects). 假想敌：胄's attacks
  // (Combat and Attack) put acstmk_line_effect (lifeTime 5) on their target: enemy_acstmk_attack_line runs from its
  // SPECIAL_0 point to the target's HIT point with its `_startEffect` on the start, and ends with the buff
  // (`_finishIfBuffNotExists` + `_buffKeyForFinish`): `life` after the last hit, at the target's death, or when its source is
  // gone; the effect then fades (`_delayToFinish` 0.5: stop()).
  // [추정: the buff goes on with the attack's hit — its 'dmg' — and a hit while it stands refreshes it (maxStackCnt 1)]
  /** @type {Map<unknown, ELine>} */
  const elines = perBattle(new Map());   // `${source id}:${target id}:${prefab}` → { src, tgt, until, l, sp, dyn }
  const lineA = { x: 0, y: 0, z: 0 }, lineB = { x: 0, y: 0, z: 0 }, lineT = { x: 0, y: 0, z: 0 };
  /**
   * A unit's point of Entity.MountPointType `type` (GROUND: its feet; a point its model lacks: half its height).
   * @param {View} v
   * @param {number} type
   * @param {Pt} out
   * @param {unknown} [off]
   * @returns {Pt}
   */
  function elinePoint(v, type, out, off) {
    const key = type === 7 ? null : pointKey(mountSpawn({ type }));
    const p = key ? specialPoint(v, out, key) : null;
    if (!p && type === 7) { out.x = mx(v); out.y = v.y; out.z = v.z || 0; } else if (!p) Object.assign(out, onModel(v, bodyPoint(camRef, v, SPAWN_FRAC[2], mx(v), out)));
    if (Array.isArray(off)) { out.x += Number(off[0]) || 0; out.z += Number(off[1]) || 0; }   // Unity +y = up [추정]
    return out;
  }
  /**
   * The CreateLineEffect lines of the buffs an enemy's attack / skill `part` puts on `tgt` (enemy-modes.json `line`).
   * @param {View} src
   * @param {View} tgt
   * @param {EPart | null | undefined} part
   */
  function elineFx(src, part, tgt) {
    if (!Array.isArray(part?.line) || !camRef) return;
    for (const ln of part.line) {
      const r = efx(ln?.fx);
      if (!r) continue;
      // the buff's life: `life` s (LIMITED), 0 = it ends as it starts (IMMEDIATELY: the line flashes and fades), none = the
      // prefab's own duration [추정: an endless buff's line]
      const life = Number(ln.life) >= 0 && ln.life != null ? Number(ln.life) : -1;
      startLine(r[0], r[1], src, tgt, life, { sMount: 5, eMount: 1 });
    }
  }
  /**
   * Line prefab `bundle`/`name` from unit `src` to `tgt` for `life` s (0: it flashes and fades, < 0: the prefab's duration);
   * `dyn0` = its mount points when the prefab has no `lineDyn`. A line already standing between them is refreshed.
   * @param {string} bundle
   * @param {View | Anchor} src
   * @param {View | Anchor} tgt
   * @param {string} name
   * @param {number} life
   * @param {{ sMount: number, eMount: number }} dyn0
   * @param {{ tag?: string | null, owner?: unknown, skill?: boolean, onSrc?: boolean, hook?: View | null } | null} [meta]
   */
  function startLine(bundle, name, src, tgt, life, dyn0, meta = null) {
    const key = `${ownerOf(src)}:${ownerOf(tgt)}:${name}`;
    const rec = elines.get(key);
    if (rec && rec.fade == null) { rec.until = Math.max(rec.until, clockS + Math.max(0, life)); return; }   // the buff refreshed
    /** @type {ELine} */
    const nrec = { src, tgt, until: clockS + Math.max(0, life), l: null, sp: null, dyn: /** @type {never} */ (null), ended: false, tag: meta?.tag ?? null, owner: meta?.owner ?? null, skill: !!meta?.skill };
    elines.set(key, nrec);
    // (2026-11-14) `meta.onSrc`: made on the shooter, not on the line's end (HarpoonRenderer `_spawnOnSource`, elassoStart)
    const host = meta?.onSrc ? src : tgt;
    // (2026-11-17) its shooter's (or `meta.hook`, the unit that makes it): a skin's pairs
    const hook = meta?.hook ?? (src?.info ? /** @type {View} */ (src) : null);
    spawn(bundle, name, host, { owner: null, buff: true, until: null, on: ownerOf(host) }, { hook }).then((l) => {
      if (!l) { elines.delete(key); return; }
      if (nrec.ended) { l.inst.stop(); return; }
      nrec.l = l;
      l.sinkFrom = src;   // 深水区: a line from a sunk shooter is not cut at the road either
      // (a LineEffectEmitter — fx_extract.py `lineEm` — names its start / end effects but leaves the ends to its maker)
      nrec.dyn = /** @type {LineDyn} */ (l.inst.def?.lineDyn || (l.inst.def?.lineEm ? { ...dyn0, ...l.inst.def.lineEm } : dyn0));
      if (life < 0) nrec.until = clockS + (l.inst.def?.duration || 1);
      stepLine(nrec);
      // 2026-12-09 (official client `LineEffectEmitterDynamic._TryUpdateEffects` / `get_startEffect` / `get_endEffect` /
      // `OnFinish`): its `_startEffect` and `_endEffect` are made at the world point of the line's first and last point
      // (`CreateEffectAtWorldPos`, no owner), moved there whenever that point moves, and finished with the line — two loops
      // (隐德来希 S3's etlchi_skill_03_ghosting_02 on the copied enemy, 蕾缪安 S2's lemuen_skill_02_crosshair_01 on her aim)
      // were never drawn, and a start effect played only its own length. The end effect is also paused while the last two
      // points are one (a zero-length line), which two units never are here.
      for (const end of /** @type {const} */ (['start', 'end'])) {
        const nm = typeof nrec.dyn[end] === 'string' ? /** @type {string} */ (nrec.dyn[end]) : null;
        const r = nm && (efx(nm) || (index?.bundles?.[bundle]?.includes(nm) ? [bundle, nm] : null));
        if (!r) continue;
        const pt = end === 'start' ? { x: lineA.x, y: lineA.y, z: lineA.z } : { x: lineB.x, y: lineB.y, z: lineB.z };
        if (end === 'start') nrec.sp = pt; else nrec.ep = pt;
        const unit = end === 'start' ? src : tgt;
        spawn(r[0], r[1], pt, { owner: null, buff: false, until: null, on: unit?.info ? ownerOf(unit) : null }, { hook }).then((s2) => {
          if (!s2) return;
          if (nrec.ended || !elines.has(key)) { s2.inst.stop(); return; }
          if (end === 'start') nrec.spLive = s2; else nrec.epLive = s2;
          if (nrec.fade != null) s2.until = nrec.fade;
          if (nrec.held) pauseLine(nrec, true);
        });
      }
    });
  }
  /**
   * A line's start / end effects finish with it (official client `LineEffectEmitterDynamic.OnFinish`: FinishMe on both):
   * as the line fades (`until` its fade's end) or at once.
   * @param {ELine} rec
   * @param {number | null} until  null: now
   */
  function lineEndsDone(rec, until) {
    for (const l of [rec.spLive, rec.epLive]) if (l) { if (until == null) l.inst.stop(); else l.until = until; }
  }
  /**
   * 2026-11-16 (official client `LineEffectEmitterDynamic._UpdateMountPoint`, fx-C): with `_tweenEndPosition` (`lineDyn.tween`
   * = `_tweenDuration`) the end grows out of the start — point 1 = lerp(start point, end point, clamp(t / duration)) + the end
   * offset, t counted from the line's `OnPlay` (`m_lerpTime` 0) by the scaled delta time, here the battle clock from its
   * first frame; the start offset is not in the lerp. 逻各斯 S2's lock line `logos_skill2_line_01` (0.2 s).
   * @param {ELine} rec
   */
  function stepLine(rec) {
    if (!rec.l?.inst) return;
    // (an end that is a point, not a unit — linkLine's head —: no model point, its spot; elinePoint reads no view field then)
    const a = elinePoint(/** @type {View} */ (rec.src), rec.dyn.sMount, lineA, rec.dyn.sOff);
    const tw = Number(rec.dyn.tween) || 0;
    if (tw > 0 && rec.t0 == null) rec.t0 = clockS;
    const k = lineTween(tw, tw > 0 ? clockS - /** @type {number} */ (rec.t0) : 0);
    const b = k < 1
      ? lineTweenEnd(elinePoint(/** @type {View} */ (rec.src), rec.dyn.sMount, lineT, null), elinePoint(/** @type {View} */ (rec.tgt), rec.dyn.eMount, lineB, null), k, rec.dyn.eOff)
      : elinePoint(/** @type {View} */ (rec.tgt), rec.dyn.eMount, lineB, rec.dyn.eOff);
    rec.l.inst.setLine?.(a, b);
    if (rec.sp) { rec.sp.x = a.x; rec.sp.y = a.y; rec.sp.z = a.z; }
    if (rec.ep) { rec.ep.x = b.x; rec.ep.y = b.y; rec.ep.z = b.z; }
  }
  /**
   * 2026-10-23 (docs/rules/fx.md 「적 이펙트 바인딩」 적 기록으로 만든 아군): 炎佑's 祛恶之焰 tick (content/tokens.js yanyouKit: fx
   * 'yanyouFlame' { id, target } every game second, the first as the channel starts) drawn with its skill's binding
   * (ENEMY_RECORD_MODES `skill`, enemy-modes.json skills.skill_2) instead of render/fx/beams.js's jet: its link projectile's
   * line (`proj.trail` enemy_acloon_skill_loop_2_line, a LineEffectEmitter whose `_startEffect` enemy_acloon_line_start sits
   * on its start) from the dragon's `proj.mount` point (MUZZLE) to the locked target's HIT point, and the skill buff's effect
   * (`hitBuff` enemy_acloon_skill_hit_range, buff acloon_s_2) on the target. Each tick holds both EBREATH_HOLD s more; the
   * skill's end ('skill' off), the target's or the dragon's ends them. [추정: the projectile's `_linkDuration` 7 s is not
   * used — the line lasts the channel, as the sim's lock does] true = drawn here.
   */
  const EBREATH_HOLD = 1.2;
  /** @type {Map<unknown, BreathRec>} */
  const ebreath = perBattle(new Map());   // dragon id → { tgt, l: its target effect (live entry) | null, until, done }
  /** @param {Ev} e @param {Views} views */
  function ebreathFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]), src = views.get(o.id), tgt = views.get(o.target);
    if (!src || !tgt || !erec(src) || !enemyRecordMode(src.info.defId) || !eOn(src)) return false;
    const part = /** @type {EPart & { proj: EProj }} */ (eskillPart(src, /** @type {{ skill: string }} */ (enemyRecordMode(src.info.defId)).skill));   // (none: no `line`)
    const line = efx(Array.isArray(part?.proj?.trail) ? part.proj.trail[0] : null);
    if (!line) return false;
    ownFx.add(e);
    for (const l of elines.values()) if (l.src === src && l.tgt !== tgt) l.until = Math.min(l.until, clockS);   // a new lock
    startLine(line[0], line[1], src, tgt, EBREATH_HOLD, { sMount: Number.isInteger(part.proj.mount) ? /** @type {number} */ (part.proj.mount) : 2, eMount: 1 });
    const id = ownerOf(src);
    /** @type {BreathRec | null | undefined} */
    let rec = ebreath.get(id);
    if (rec && (rec.tgt !== tgt || rec.done || clockS > rec.until)) { endBreathOn(rec); rec = null; }
    if (!rec) {
      /** @type {BreathRec} */
      const r = { tgt, l: null, until: 0, done: false };
      rec = r;
      ebreath.set(id, r);
      for (const n of part.hitBuff || []) {
        const fx = efx(n);
        if (fx) spawn(fx[0], fx[1], tgt, { owner: null, buff: true, on: ownerOf(tgt), until: clockS + EBREATH_HOLD }, { hook: src }).then((l) => { if (!l) return; if (r.done) l.inst.stop(); else r.l = l; });
      }
    }
    rec.until = clockS + EBREATH_HOLD;
    if (rec.l) rec.l.until = rec.until;
    return true;
  }
  /** @param {BreathRec} rec */
  function endBreathOn(rec) { rec.done = true; if (rec.l) rec.l.until = clockS; }
  /**
   * 祛恶之焰 ended ('skill' off): its line fades now (`_delayToFinish`, stepLines), its target effect stops.
   * @param {View} v
   */
  function endBreath(v) {
    const id = ownerOf(v), rec = ebreath.get(id);
    if (rec) { endBreathOn(rec); ebreath.delete(id); }
    for (const l of elines.values()) if (l.src === v) l.until = Math.min(l.until, clockS);
  }
  /**
   * A line's effects (the line, its start effect) paused or played on (setPaused).
   * @param {ELine} rec
   * @param {boolean} on
   */
  function pauseLine(rec, on) {
    for (const l of [rec.l, rec.spLive, rec.epLive]) if (l) { l.pzSelf = on; setPaused(l); }
  }
  /**
   * 2026-11-20 (official client `LineEffectEmitterDynamic._PauseIfDisappear`, `lineDyn.gonePause`: 隐德来希 S3's line): while
   * either end is a disappeared enemy (`disappeared`) the line and its start / end effects are paused, not finished — its
   * buff runs on (`until` is not moved). As the enemy shows again the end is its new view (the old one left the board with
   * it), the line plays on (held ≤ 1 s for the view to come). true = held this frame.
   * @param {ELine} rec
   */
  function lineHeld(rec) {
    /** @param {View | Anchor | null | undefined} v */
    const idOf = (v) => (v?.info ? ownerOf(v) : null);
    if ([rec.src, rec.tgt].some((v) => idOf(v) != null && disappeared.has(idOf(v)))) {
      rec.held = true; rec.heldWait = null;
      pauseLine(rec, true);
      return true;
    }
    if (!rec.held) return false;
    let ready = true;
    for (const end of /** @type {('src' | 'tgt')[]} */ (['src', 'tgt'])) {
      const v = rec[end], id = idOf(v);
      if (id == null || !(v.alive === false || v.remove)) continue;
      const now = lastViews?.get(id);
      if (now && now.alive !== false && !now.remove) rec[end] = now; else if (!gone.has(id)) ready = false;
    }
    if (!ready && clockS < (rec.heldWait ??= clockS + 1)) return true;
    rec.held = false;
    pauseLine(rec, false);
    return false;
  }
  /**
   * Each frame: the lines follow their two units. One whose buff ended keeps drawing `_delayToFinish` (0.5 s) and then stops
   * (Effect.FinishMe); one of whose units is gone ends at once (its buff goes with it).
   */
  function stepLines() {
    for (const [k, rec] of elines) {
      if (rec.dyn?.gonePause && rec.l && lineHeld(rec)) { if (clockS > rec.until) { rec.ended = true; rec.l.inst.stop(true); lineEndsDone(rec, null); elines.delete(k); } continue; }
      // 2026-10-27 (official client `LineEffectEmitterDynamic.Update`, effect bundle W2d): `_finishIfEitherOfOwnersNotExist`
      // (`endDead` 'alive') also finishes it while an end is in its 重生 (`alive` false there; 'reborn', `aliveOrReborn`,
      // keeps it, as a line without either does)
      const reb = rec.dyn?.endDead === 'alive';
      const gone2 = (/** @type {View | (Anchor & { form?: string | null }) | null | undefined} */ v) => !v || v.alive === false || v.remove || gone.has(ownerOf(v)) || (reb && v.form === 'reborn');
      if (gone2(rec.tgt) || gone2(rec.src)) {
        rec.ended = true;
        rec.l?.inst.stop(true);
        lineEndsDone(rec, null);
        elines.delete(k);
        continue;
      }
      if (clockS > rec.until) {
        if (!rec.l) { if (clockS > rec.until + 2) { rec.ended = true; elines.delete(k); } continue; }   // still loading
        if (rec.fade == null) { rec.fade = clockS + 0.5; rec.l.until = rec.fade; lineEndsDone(rec, rec.fade); }
        if (clockS > rec.fade) { rec.ended = true; elines.delete(k); continue; }
      }
      stepLine(rec);
    }
  }

  /**
   * 2026-11-14 (docs/rules/fx.md 「적 채널 스킬의 줄 투사체」): an enemy channel skill whose projectile is a link
   * (LassoProjectile + HarpoonMovement + HarpoonRenderer, enemy-modes.json `proj.link`: 节日爵士乐手's 狂欢式演奏
   * projectile_enemy_cnvsax, 萨卡兹王庭军精锐术师's 死亡之眼 projectile_enemy_dwlock_line) — from the sim's fx 'enemySkill'
   * { id, ability, tgt, dur | hold } (content/enemies.js castSkill) for the channel's `dur`, or to its 'enemySkillEnd'. The client's
   * HarpoonRenderer makes the `_mainEffect` (`proj.trail`) under the projectile's body, or on the shooter with
   * `_spawnOnSource` (`proj.onSrc`), and each tick sets both points of every LineRenderer of it: the first where the shot
   * left (its `_mountPointType`, `proj.mount`), the second the projectile's body while it extends (`_speed` tiles a second,
   * `proj.speed`) and the target's point once it reached; the projectile's stop (the cast's end — RangedAttack.OnCastEnd
   * with `_waitForProjectileInvalid`) finishes it (Effect.FinishMe: it fades out). The sim's stand-in beams of the channel
   * (LASSO_BEAMS) are not drawn while it shows. true = drawn.
   */
  /** @type {Map<unknown, { rec: ELine, tgt: View, name: string }>} */
  const elassos = perBattle(new Map());   // caster id → { rec: its elines record, tgt, name: its prefab }
  /** @type {Map<unknown, object>} */
  const elassoDue = perBattle(new Map());   // caster id → the token of its line still to leave (elinkLead)
  /**
   * 2026-11-26, official client (docs/rules/fx.md 「적 채널 스킬의 줄 투사체」): s after the cast's start that the link
   * projectile of enemy `v`'s channel ability `key` leaves — the `_preDelay` (data `skillCast.*` `pre`) of the channel's
   * record when that record shoots it (`proj`) without waiting for an attack event (`wait` 0) and is the cast itself or the
   * first child of its sequence (萨卡兹王庭军精锐术师's 死亡之眼: LineAttack 0.6 s — the sim's castStrikeAt, element.js
   * kitDeathEye; its line then reaches the target at `proj.speed` as the sim links). 0 otherwise: the line leaves as the
   * cast starts (节日爵士乐手's `fire`).
   * @param {View} v @param {string} key
   */
  function elinkLead(v, key) {
    const c = /** @type {Record<string, unknown> | null | undefined} */ (unitDef(v.info)?.skillCast?.[key.toLowerCase()]);
    /** @param {unknown} x @returns {Record<string, unknown> | null} */
    const chanOf = (x) => (x && typeof x === 'object' && typeof /** @type {{ chan?: { loop?: unknown } }} */ (x).chan?.loop === 'string' ? /** @type {Record<string, unknown>} */ (x) : null);
    const r = chanOf(c) || (c?.kind === 'seq' && Array.isArray(c.subs) ? chanOf(c.subs[0]) : null);
    if (!r || r.wait !== 0 || !r.proj) return 0;
    const p = Number(r.pre);
    return p > 0 ? p : 0;
  }
  /**
   * A link projectile's line prefab: its HarpoonRenderer's `_mainEffect` (`proj.rope`), else its first trail.
   * @param {EProj | null | undefined} pr
   */
  const ropeOf = (pr) => efx(typeof pr?.rope === 'string' ? pr.rope : Array.isArray(pr?.trail) ? pr.trail[0] : null);
  /** @param {View} v @param {EPart | null | undefined} part @param {View | null | undefined} tgt @param {number} dur */
  function elassoStart(v, part, tgt, dur) {
    const pr = part?.proj;
    if (!pr?.link || !tgt || tgt === v || !(dur > 0) || !camRef) return false;
    const r = ropeOf(pr);
    if (!r) return false;
    elassoEnd(v);
    const rec = linkLine(v, pr, r, tgt, dur);
    if (!rec) return false;
    elassos.set(ownerOf(v), { rec, tgt, name: r[1] });
    return true;
  }
  /**
   * A link projectile's line (HarpoonRenderer, elassoStart) of `v`'s projectile `pr` (its line prefab `r`) to `tgt` for
   * `dur` s, then its fade: its elines record (`head`: the line's moving end), or null. Its start is the shooter's point
   * the renderer hooks every tick (`proj.hook`: HarpoonRenderer `_hookStartPoint` → `_hookedStartPointType`), else the
   * shot's `_mountPointType`.
   * @param {View} v
   * @param {View} tgt
   * @param {EProj} pr
   * @param {string[]} r
   * @param {number} dur
   */
  function linkLine(v, pr, r, tgt, dur) {
    let from;
    try { from = eshotFrom(v, pr.mount); } catch { from = null; }
    if (!from || ![from.x, from.y, from.z].every(Number.isFinite)) from = { x: mx(v), y: v.y, z: (v.z || 0) + (v.hover || 0) };
    from = { x: from.x, y: from.y, z: from.z };
    const speed = Number(pr.speed) > 0 ? Number(pr.speed) : 0, t0 = clockS, p = { x: 0, y: 0, z: 0 };
    const at = () => {
      const q = shotTo(tgt);
      const d = Math.hypot(q.x - from.x, q.y - from.y), k = speed > 0 && d > 0 ? Math.min(1, ((clockS - t0) * speed) / d) : 1;
      p.x = from.x + (q.x - from.x) * k; p.y = from.y + (q.y - from.y) * k; p.z = from.z + (q.z - from.z) * k;
      return p;
    };
    const head = { id: `lasso:${++ropeSeq}`, get alive() { return tgt.alive !== false && !tgt.remove && !gone.has(ownerOf(tgt)); }, get x() { return at().x; }, get y() { return p.y; }, get z() { return p.z; } };
    startLine(r[0], r[1], v, head, dur, { sMount: Number.isInteger(pr.hook) ? /** @type {number} */ (pr.hook) : Number.isInteger(pr.mount) ? /** @type {number} */ (pr.mount) : 2, eMount: 7 }, { onSrc: !!pr.onSrc });
    const key = `${ownerOf(v)}:${head.id}:${r[1]}`, rec = elines.get(key) || null;
    if (rec) { rec.head = head; rec.key = key; }
    return rec;
  }
  /**
   * 2026-11-14 (docs/rules/fx.md 「적 채널 스킬의 줄 투사체」): 假想敌：铳's 【盲信之誓】 (Skills/3, projectile_enemy_achunt_ray:
   * LaserProjectile `_linkDuration` 100000 + HarpoonMovement `_speed` 10, `_stayWhenReached` + HarpoonRenderer
   * `_hookStartPoint`) — the sim's 'link' { from: the gun, to: a “碎铳之簧”, kind 'faithLink', dur } every `interval` s while
   * that spring lives (content/bosses.js). The renderer's line (`proj.rope` enemy_achunt_chain) runs from the gun's HIT point
   * (`proj.hook` 1), extends to the spring and stays; the projectile's body (its own `_mainEffect`, the `proj.trail` that is
   * not the rope: enemy_achunt_chain_end) rides the line's head. Each 'link' holds both `dur` + FAITH_SLACK s more (the
   * spring's or the gun's fall ends the line at once). true = drawn (no stand-in link).
   */
  const FAITH_SLACK = 0.25;
  /** @type {Map<unknown, { rec: ELine, body: LiveEntry | null }>} */
  const faith = perBattle(new Map());   // `${gun}:${spring}` → { rec, body: live entry | null }
  /** @param {Ev} e @param {Views} views */
  function efaithFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]), v = views.get(o.from), sp = views.get(o.to);
    if (!v || !sp || v === sp || !eOn(v) || !camRef || failed) return false;
    const pr = /** @type {EProj} */ (eskillPart(v, '3')?.proj);   // (none: no `r` below)
    const r = pr?.link ? ropeOf(pr) : null;
    if (!r) return false;
    const k = `${o.from}:${o.to}`, until = clockS + (Number(o.dur) > 0 ? Number(o.dur) : 1) + FAITH_SLACK;
    const f = faith.get(k);
    if (f && !f.rec.ended && f.rec.fade == null && f.rec.until >= clockS && elines.get(f.rec.key) === f.rec) {
      f.rec.until = Math.max(f.rec.until, until);
      if (f.body) f.body.until = f.rec.until;
      return true;
    }
    const rec = linkLine(v, pr, r, sp, until - clockS);
    if (!rec) return false;
    /** @type {{ rec: ELine, body: LiveEntry | null }} */
    const nf = { rec, body: null };
    faith.set(k, nf);
    if (faith.size > 32) faith.delete(faith.keys().next().value);
    const bn = (pr.trail || []).find((n) => n !== pr.rope), br = bn ? efx(bn) : null;
    if (br) spawn(br[0], br[1], /** @type {Anchor} */ (rec.head), { owner: null, buff: true, until: rec.until, tag: 'faith' }).then((l) => { if (l) { nf.body = l; l.until = rec.until; } }, () => {});
    return true;
  }
  /**
   * 2026-11-14 (docs/rules/fx.md 「적 채널 스킬의 줄 투사체」): an enemy's plain attack whose projectile is a link — 玩具独轮车's
   * harpoon (projectile_enemy_sgrobh_1 / _2: HarpoonMovement `_speed` 30, `_linkDuration` 0.2, `proj.link`): its line
   * extends to the target and stays `_linkDuration` s after it reached, then fades (the sim strikes at once: its flight is
   * a few hundredths of a second). true = drawn.
   * @param {Ev} e
   * @param {View} src
   * @param {View} tgt
   * @param {EProj} pr
   */
  function elinkShot(e, src, tgt, pr) {
    if (!camRef || failed || tgt === src) return false;
    const r = ropeOf(pr);
    if (!r) return false;
    const speed = Number(pr.speed) > 0 ? Number(pr.speed) : 0;
    const fly = speed > 0 ? Math.hypot(tgt.x - src.x, tgt.y - src.y) / speed : 0;
    if (!linkLine(src, pr, r, tgt, fly + (Number(pr.link) > 0 ? Number(pr.link) : 0))) return false;
    trailAtks.add(e);
    return true;
  }
  /**
   * The channel of enemy `v` ended before its length (its 'enemySkillEnd', a cut 'deathEyeEnd'): its line fades now.
   * @param {View} v
   */
  function elassoEnd(v) {
    const id = ownerOf(v), l = elassos.get(id);
    elassoDue.delete(id);   // (a line still to leave never does)
    if (!l) return;
    elassos.delete(id);
    if (l.rec.until <= clockS) return;   // it already ended at its length
    l.rec.until = clockS;
    if (trace) trace({ kind: 'lassoEnd', names: [l.name], by: id, at: null });   // tests
  }
  /**
   * Whether enemy `v`'s channel drew its link line (its stand-in beams are not drawn then — nor after its target fell).
   * @param {View} v
   */
  const elassoOn = (v) => { const l = v ? elassos.get(ownerOf(v)) : null; return !!l && clockS <= l.rec.until + 0.5; };

  // the enemies' abilities by name (the sim's fx 'enemySkill' { id, ability, n } at a content skill's cast, and `ability` +
  // `caster` on every fx of that cast — docs/SIM.md; the ability = data/enemies.json skills[].prefabKey = the prefab's
  // Skills/<name> without case)
  const eskillSeen = perBattle(new Map());   // `${id}:${key}` → battle clock: one play per ability and moment
  /** @param {View} v @param {unknown} key @returns {EPart | null} */
  function eskillPart(v, key) {
    const b = ebindOf(v), s = b?.skills;
    if (typeof key !== 'string' || !key || !b) return null;
    const k = key.toLowerCase(), k2 = /** @type {string} */ (k.split('/').pop());
    // (2026-11-14) the mode now's own ability of that name first (enemy-modes.json modes[i].skills: one that differs from
    // the first mode's — '斩胄之剑''s BornAnim Skills/2 in Back_End: clip Back_End, enemy_acstma_back_end)
    const ms = b.modes?.[emodeOf(v) ?? -1]?.skills;
    return ms?.[k] || ms?.[k2] || s?.[k] || s?.[k2] || null;
  }
  /**
   * 2026-11-26, official client (docs/rules/fx.md 「적 범위 공격의 경고 칸」 「시전 이펙트의 때」): s after the cast's start that
   * ability `key` of enemy `v` raises ON_ATTACK_FINISH, when the ability plays a three-part channel of `len` s (data
   * `skillCast.*`, itself or a child of its sequence) — null otherwise, or when the channel waits for that event
   * (`chan.wait`: its loop lasts until it). ThreePartChannelingAnimation `_fireAttackFinishEvent` raises it as the end clip
   * starts (`_delayToFireAttackSkillEvent` after `_delaySecond`, 0 in this mode's prefabs: 腐败骑士's ChargeAttack, 重弩突袭者's
   * CrossAttack); begin and end are fitted into `len` as the sim's chanStrikeAt (content/enemies/helpers.js).
   * @param {View} v @param {string} key @param {number} len
   */
  function echanFinishAt(v, key, len) {
    const r = len > 0 ? chanRec(unitDef(v.info)?.skillCast?.[key.toLowerCase()]) : null;
    if (!r || /** @type {{ wait?: unknown }} */ (r.chan).wait) return null;
    const dur = (/** @type {unknown} */ x) => { const d = Number(/** @type {{ dur?: unknown } | null | undefined} */ (x)?.dur); return d > 0 ? d : 0; };
    const bd = dur(r.chanBegin), ed = dur(r.chanEnd);
    const k = bd + ed > len ? len / (bd + ed) : 1;
    return Math.max(bd * k, len - ed * k);
  }
  /**
   * An enemy's ability `key` used now: its cast effects on it, its own buff / attach effects (looping while a 'skill' lasts —
   * `loop`, cut at 20 s [추정: an end the sim does not announce]; once otherwise), its projectile's trail to `target` with its
   * start effects there; the units its damage hits next get its hit effects (eskillHit). true when the enemy binds it.
   * `start` false: a later fx of the cast (its 'explode', a shot that names it) — inside a held cast of that ability still
   * running, only its hits' clock moves to now (2026-11-26: the cast's effects are its start's, never played again).
   * @param {View} v
   * @param {string} key
   * `targets`: its cast's targets (the sim's 'enemySkill' `tgts`, else [`target`]) — its cast-target effects (ecastTgtFx).
   * `swing` (2026-11-26, the sim's 'enemySkill' `swing`): the cast is the enemy's swing now (its kit's `swingClip`: 咸鳞汁推荐者's
   * BlockedBoom) — that swing's strike draws nothing of the plain attack, and its damage none of the ability's hits (what the
   * struck unit shows is the damage's own moment, 'buff:<key>', hitMoments).
   * `spell` / `len` (2026-11-27, the sim's 'enemySkill' `spell` / `len`: content/enemies.js castView): s after the cast's start
   * that its spell comes (ON_SPELL_ON — castStrikeAt) and that a cast that is no channel ends (ON_CAST_END; a held one's is
   * `holdFor` or its 'enemySkillEnd') — the cast effects bound to those moments (opt `s` 4 / 3) wait for them. Unknown, they
   * keep the cast's start as before.
   * @param {{ on?: boolean, loop?: boolean, target?: View | null, targets?: (View | null)[] | null, hold?: boolean, holdFor?: number, cap?: number, start?: boolean, swing?: boolean, spell?: number | null, len?: number | null }} [opts]
   */
  function eskillFx(v, key, { on = true, loop = false, target = null, targets = null, hold = false, holdFor = ESKILL_HOLD_CAP, cap = 20, start = true, swing = false, spell = null, len = null } = {}) {
    const part = eskillPart(v, key);
    if (!part || !eOn(v)) return false;
    const pr0 = part.proj || {};
    if (![...(part.cast || []), ...(part.hit || []), ...(part.castTgt || []), ...(part.buff || []), ...(part.attach || []), ...(pr0.trail || []), ...(pr0.hit || []),
      ...(pr0.reached || []), ...(pr0.targetStart || [])].some(efx)) return false; // nothing of it extracted: the procedural stand-ins stay
    const id = ownerOf(v);
    const cur = /** @type {ESkillRec | undefined} */ (v._fxESkill);
    if (!on) {
      for (const l of live) if (l.tag === 'eskill' && l.owner === id) l.inst.stop();
      if (trace) trace({ kind: 'eskillEnd', names: [key], by: id, at: null });   // tests: its held effects stopped
      // (2026-11-27) its cast effects of the cast's end (ON_CAST_END) not played yet come now — a held cast cut or ended early
      const due = cur && cur.part === part ? cur.endDue : null;
      if (cur) cur.endDue = null;
      // (2026-12-07) and a cast that is no channel, cut (content/enemies.js onSkillCut), never reaches its spell
      if (cur && cur.part === part) cur.cut = true;
      if (due && v.alive !== false) eplay(v, edirs(v, part, due), { tag: 'cast' });
      if (v._fxESkill) { v._fxESkill.hold = false; v._fxESkill.t = -99; v._fxESkill.late = undefined; }   // a held skill's end: its later damage is no hit of it
      return true;
    }
    // (2026-11-27) a cast that is no channel lasts its `len` too: its later fx are no new cast either (假想敌：鳍's 离子环波
    // 'explode' at its spell, 2.4 s in)
    if (!start && cur && cur.part === part && (cur.hold ? clockS <= (cur.until ?? -Infinity) : clockS <= (cur.castEnd ?? -Infinity) + FIXED_FRAME_S)) {
      cur.t = cur.late = clockS;
      // its projectile's start effects on each unit it leaves for (`_effectsToTargetWhenStart`: '萨米的意志''s lassos, 'beam' `to`)
      const ts = part.proj?.targetStart;
      if (target && target !== v && Array.isArray(ts) && !cur.tgtStart?.has(target.id)) { (cur.tgtStart ??= new Set()).add(target.id); eplay(v, ts, { at: target }); }
      return true;
    }
    const k = `${id}:${key.toLowerCase()}`;
    // 2026-10-15: a talent buff's effect held until this ability starts (enemy-modes.json `auraEnd`: 子代's tentac_grow → Grow)
    for (const l of live) if (l.owner === id && l.tag === `aura:${key.toLowerCase()}`) l.inst.stop();
    // 2026-11-12: its ready mark, when it goes as the cast starts (ReadyEnemySkillEffect `_stopBeforeCast`, ereadyFx)
    if (part.readyEarly) for (const l of live) if (l.owner === id && l.tag === `ready:${key.toLowerCase()}`) l.inst.stop();
    const dup = clockS - (eskillSeen.get(k) ?? -9) < 1;
    // (2026-11-27) the same cast told again without its times (the model's skill clip starting, after its 'enemySkill'): the
    // cast's record stays, with its effects still to come
    if (dup && cur && cur.part === part && !hold && spell == null && len == null) { cur.t = clockS; return true; }
    const endT = hold ? holdFor : len;
    const rec = /** @type {ESkillRec} */ ({ part, t: clockS, hold, until: hold ? clockS + holdFor : null, held: hold ? new Set() : null, inPlace: swing || inPlaceOfAttack(v, part),
      castEnd: endT != null && endT > 0 ? clockS + endT : null, ...(swing ? { swing: true } : null) });
    v._fxESkill = rec;
    if (dup) { if (cur?.part === part && cur.own) rec.own = cur.own; return true; }   // (its own buff effects are still the first's)
    eskillSeen.set(k, clockS);
    // Each cast effect at its own events (opt `s` / `e`): (2026-11-26) ON_ATTACK_FINISH (echanFinishAt) starts or ends the
    // ones bound to it — 腐败骑士's gather to it, its three start effects from it —; (2026-11-27) ON_SPELL_ON the ones of the
    // spell (`spell`: '自在''s ShieldBurst enemy_xi_skill_02_hit 14.7 s into its 15 s, 乌顶巨角卢鲁's start loop from its
    // spell to the cast's end, 扎罗's FearCage), ON_CAST_END the ones of the cast's end (`endT`: 卢西恩's blink start, after
    // the blink). Without a moment's time they keep the cast's start and end.
    const t0 = clockS, af = hold ? echanFinishAt(v, key, holdFor) : null;
    const evAt = (/** @type {unknown} */ ev) => ev === CAST_EVENT.ATTACK_FINISH ? af
      : ev === CAST_EVENT.SPELL_ON ? (spell != null && spell > 0 && (endT == null || spell <= endT) ? spell : null)
        : ev === CAST_EVENT.CAST_END ? (endT != null && endT > 0 ? endT : null) : null;
    // a held cast's loops (opt `o` 0) last to their end event, else to the channel's end (ESKILL_HOLD_CAP s at most
    // [추정: a lost end]) — 子代's 摄食 (2026-10-15), a channel of known length (`holdFor`, 2026-11-14)
    const playNow = (/** @type {string[]} */ base) => {
      const names = edirs(v, part, base);
      if (!hold) { eplay(v, names, { tag: 'cast' }); return; }
      const loops = names.filter((n) => part.opt?.[n]?.o === 0);
      eplay(v, names.filter((n) => !loops.includes(n)), { tag: 'cast' });
      /** @type {Map<number, string[]>} */
      const byEnd = new Map();
      for (const n of loops) { const e = evAt(part.opt?.[n]?.e) ?? holdFor; byEnd.set(e, [...(byEnd.get(e) || []), n]); }
      for (const [e, ns] of byEnd) eplay(v, ns, { buff: true, tag: 'eskill', until: t0 + e });
    };
    // (2026-11-12) the strike's own cast effects wait for the strike when the sim signals it (SPELL_BLASTS, SPELL_SHOTS)
    const atBlast = !hold && (!!SPELL_BLASTS[v.info?.defId]?.[key] || !!SPELL_SHOTS[v.info?.defId]?.[key]);
    const names0 = atBlast ? (part.cast || []).filter((n) => part.opt?.[n]?.s !== CAST_EVENT.SPELL_ON) : (part.cast || []);
    /** @type {Map<number, string[]>} */
    const later = new Map();
    /** @type {string[]} */
    const now = [];
    /** @type {string[]} */
    const atEnd = [];
    for (const n of names0) {
      const s = part.opt?.[n]?.s, t = s == null || s === CAST_EVENT.CAST_START ? null : evAt(s);
      if (!(t != null && t > 0)) now.push(n);
      else if (s === CAST_EVENT.CAST_END) atEnd.push(n);
      else later.set(t, [...(later.get(t) || []), n]);
    }
    playNow(now);
    // its end ('enemySkillEnd': hold off; a cast that is no channel — rec.cut — cut by anything the sim cuts it with: a
    // stun, freeze, sleep, 浮空, 失衡, fear, its kit), the enemy's death or a new cast before that moment play none of them
    for (const [t, base] of later) {
      castsDelayed.push({ t: t0 + t, run: () => { if (v._fxESkill === rec && (hold ? rec.hold : !rec.cut) && v.alive !== false && eOn(v)) playNow(base); } });
    }
    // the cast's end comes cut or not (ON_CAST_END: a held cast's 'enemySkillEnd' plays them, above)
    if (atEnd.length) {
      rec.endDue = atEnd;
      castsDelayed.push({ t: t0 + /** @type {number} */ (endT), run: () => { if (v._fxESkill === rec && rec.endDue === atEnd && v.alive !== false && eOn(v)) { rec.endDue = null; playNow(atEnd); } } });
    }
    // (2026-12-09) an effect of its own buffs that a status of it names (`fxTag` 'buff:<keys>', render/fxstatus.js) is that
    // status's, held as long as the sim holds it — 冲击之械's acfnca[vfx] from Launch to FalldownImpl's end —, not played here too;
    // (2026-12-10) one such status that comes after the cast's 'enemySkill' takes over the effect played here (statusOn: “自在”'s
    // ShieldBurst, whose kit adds its three barrier layers as the cast fires)
    const held = statusHeldFx(v);
    const own = [...(part.buff || []), ...(part.attach || [])].filter((n) => { const r = efx(n); return !r || !held.has(`${r[0]}/${r[1]}`); });
    if (own.length) {
      const ownIn = rec.own = new Set(own.flatMap((n) => { const r = efx(n); return r ? [`${r[0]}/${r[1]}`] : []; }));
      eplay(v, own, loop ? { buff: true, tag: 'eskill', until: clockS + cap, ownIn } : { tag: 'cast', ownIn });
    }
    ecastTgtFx(v, part, targets || [target], hold ? clockS + holdFor : null, 'eskill');
    const pr = part.proj;
    if (target && pr && target !== v) {
      if (Array.isArray(pr.targetStart)) { (rec.tgtStart ??= new Set()).add(target.id); eplay(v, pr.targetStart, { at: target }); }
      const r = efx(Array.isArray(pr.trail) ? pr.trail[0] : null);
      const speed = Number(pr.speed) > 0 ? Number(pr.speed) : 0;
      if (r && speed > 0 && !pr.link && !trailFull() && lib) {
        const dist = Math.hypot(target.x - v.x, target.y - v.y);
        if (dist / speed <= 6) {
          const from = eshotFrom(v, pr.mount);
          launchTrail({ inst: null, esrc: v.id, etgt: target.id, tgt: target, x0: from.x, y0: from.y, z0: from.z, ...aimOf(target), k: 0,
            dur: Math.max(0.04, dist / speed), ...(lobOf(pr) ?? { arc: 0 }) }, r[0], r[1]);
        }
      }
    }
    return true;
  }
  /**
   * 2026-11-11: whether ability `part` of walking ally `v` is cast in place of its next attack — its clip is its mode's
   * attack clip (谢拉格's giant's PowerAttack on a frozen enemy, B_Attack: the sim strikes it as an attack after its fx
   * 'enemySkill'). That attack's swing and strike then draw nothing of the plain attack (its hit is the ability's, eskillHit).
   * @param {View | null | undefined} v
   * @param {EPart} part
   */
  function inPlaceOfAttack(v, part) {
    if (!v?.info?.walks || typeof part?.anim !== 'string') return false;
    const m = ebindOf(v)?.modes?.[emodeOf(v) ?? -1];
    return Array.isArray(m?.anim) && m.anim.includes(part.anim);
  }
  /**
   * An enemy kit's moment (EKIT_HIT_FX): its client buff's effects once on that enemy. true = drawn here.
   * @param {Views} views
   * @param {FxRec} o
   */
  function ekitHitFx(o, views) {
    const v = o.id != null ? views.get(o.id) : null;
    if (!v || !eOn(v)) return false;
    const names = ebindOf(v)?.buffFx?.[/** @type {string} */ (EKIT_HIT_FX[/** @type {string} */ (o.k)])];
    if (!Array.isArray(names) || !names.some(efx)) return false;
    eplay(v, names, { tag: 'cast' });
    return true;
  }
  /**
   * A 'dmg' on `tid` by enemy `by` (the sim's attacker field) within 3 s of its ability, or while its cast still runs (`castEnd`:
   * '제국의 갑옷' MultiCombat strikes 3.033 s into its 4.967 s): that ability's hit effects.
   * @param {Views} views
   * @param {unknown} tid
   * @param {unknown} by
   */
  function eskillHit(tid, by, views) {
    const v = /** @type {View} */ (by != null ? views.get(by) : null);   // (none: no `s`, no `tgt`)
    const s = /** @type {ESkillRec} */ (v && v._fxESkill);   // (none: no `tgt`)
    // (2026-11-26) and 3 s from a later fx of a held cast (`late`: its 'explode' — 腐败骑士's hammer), as before that fx moved
    // nothing else
    const tgt = s && ((s.hold ? clockS <= (s.until ?? Infinity) : clockS - s.t <= 3 || (!s.cut && clockS <= (s.castEnd ?? -Infinity))) || clockS - (s.late ?? -99) <= 3) && eOn(v) ? views.get(tid) : null;
    if (!tgt) return false;
    const key = `${by}:${tid}`;
    if (clockS - (lastHit.get(key) ?? -9) < HIT_GAP_S) return true;
    lastHit.set(key, clockS);
    // 2026-10-15: a held skill's `_onlyOnce` hit effects (enemy-modes.json `hopt`): on its first hit of each unit, held there
    // until the skill ends (子代's trap_dstnta_attack_01_hit on the operator it holds, to ON_CAST_END)
    // (2026-11-26: only while it holds and only those that end with the cast — `e` ON_CAST_END; a hit 3 s from a later fx of
    // it past its end (`late`), and 重弩突袭者's enemy_hummbd_buff_01 (to ON_SPELL_ON), are plain hits as before)
    const hopt = /** @type {NonNullable<EPart['hopt']>} */ (s.part.hopt);
    const once = s.hold && clockS <= (s.until ?? Infinity) && hopt ? (s.part.hit || []).filter((n) => hopt[n]?.once && hopt[n]?.e === CAST_EVENT.CAST_END) : [];
    for (const n of once) {
      if (/** @type {Set<unknown>} */ (s.held).has(`${tid}:${n}`)) continue;   // (held: a held skill's)
      /** @type {Set<unknown>} */ (s.held).add(`${tid}:${n}`);
      eplay(v, [n], { at: tgt, owner: ownerOf(v), on: tid, buff: true, tag: 'eskill', until: s.until ?? clockS + ESKILL_HOLD_CAP });
    }
    // (2026-12-11) a cast that is no channel: such an effect on its first hit of the unit only ('제국의 갑옷' MultiCombat's three)
    if (!s.hold && hopt && clockS <= (s.castEnd ?? -Infinity)) {
      for (const n of s.part.hit || []) {
        if (!(hopt[n]?.once && hopt[n]?.e === CAST_EVENT.CAST_END)) continue;
        const k = `${tid}:${n}`, held = s.held ??= new Set();
        if (held.has(k)) once.push(n); else held.add(k);
      }
    }
    ehitFx(v, once.length ? { ...s.part, hit: /** @type {string[]} */ (s.part.hit).filter((n) => !once.includes(n)) } : s.part, tgt, eshotHitDone(by, tid));
    return true;
  }
  /**
   * 2026-11-26: a 'dmg' on `tid` by enemy `by` that no attack or cast of it explains, on a unit inside one of its areas still
   * standing (ezoneHits, eprojAreaFx) — that area's projectile hit effects (鼠王's 沙狱 each second of its 15 s). true = drawn.
   * @param {unknown} tid
   * @param {unknown} by
   * @param {Views} views
   */
  function ezoneHit(tid, by, views) {
    const list = ezoneHits.get(by);
    if (!list) return false;
    const v = /** @type {View} */ (views.get(by)), tgt = views.get(tid);
    const z = tgt && v && eOn(v) ? list.find((a) => a.until >= clockS && Math.hypot(tgt.x - a.x, tgt.y - a.y) <= a.r) : null;
    if (!z) { if (!list.some((a) => a.until >= clockS)) ezoneHits.delete(by); return false; }
    const key = `${by}:${tid}`;
    if (clockS - (lastHit.get(key) ?? -9) < HIT_GAP_S) return true;
    lastHit.set(key, clockS);
    ehitFx(v, z.part, /** @type {View} */ (tgt));
    return true;
  }
  /**
   * The ability key an enemy 'fx' event names (`ability`; `prefabKey`, a string `skill` too), or null.
   * @param {FxRec} o
   */
  const fxAbility = (o) => {
    const k = o.ability ?? o.prefabKey ?? (typeof o.skill === 'string' ? o.skill : null);
    return typeof k === 'string' && k ? k : null;
  };
  // a bound skill whose clip the model starts (render/units.js: a skill flag, a form's change clip — 'Revive', 'Skill_2' …)
  // plays its effects too: the render shows that ability then, whether or not the sim names it
  /**
   * @param {ERow & { modes: (EMode | null)[] }} b
   * @returns {Map<string, string>}
   */
  function animSkill(b) {
    if (b._animSkill) return b._animSkill;
    const atk = new Set(b.modes.flatMap((m) => (m?.anim || []).map((a) => String(a).toLowerCase())));
    const map = new Map();
    // (2026-11-14) a mode's own abilities too ('斩胄之剑''s Back_End clip → its BornAnim '2': eskillPart picks the mode's)
    for (const sk of [b.skills, ...b.modes.map((m) => m?.skills)]) {
      for (const [k, p] of Object.entries(sk || {})) {
        const a = typeof p?.anim === 'string' ? p.anim.toLowerCase() : null;
        if (a && !atk.has(a) && !map.has(a)) map.set(a, k);
      }
    }
    Object.defineProperty(b, '_animSkill', { value: map, enumerable: false });
    return map;
  }
  // ---- deploy / dead effects of operators and tokens (2026-10-11, official client, round 2) ------------------------
  // Client `Character.get_startEffect`: a character's deploy plays its prefab root's `_startEffect` (a mode's
  // `_overrideStartEffect` first — `GetStartEffect`), else common_char_birth_01 — a token common_call_start_01
  // (`DefaultEffects.CHARACTER_BORN` / `TOKEN_BORN`). `PlayBornAnimationAndEffect` plays it, and the module's, at the Born
  // clip's speed (UnitView.bornRate); with `_onlyPlayStartEffectOnce` the one of its last deploy is finished first. Its death
  // plays `_deadEffect`, else common_char_die_01. Here on each 'deploy' (a 【移动】 too — the client redeploys) of an
  // operator / token whose prefab is extracted (its own bundle, else the shared `common` one), and on its 'die' when knocked
  // out ('killed'; a retreat / expiry plays none [추정]). 望's stones keep their own (stoneFx).
  const deployed = perBattle(new Map());   // unit id → battle clock of its 'deploy' (its view may be built right after the event)
  // (2026-11-03) the units deployed and not gone since ('die'): a 'deploy' of one of them is a 【移动】 (moved)
  const onField = perBattle(new Set()), moved = perBattle(new Set());
  const opDead = perBattle(new Set());     // units whose dead effect played (ownsDeath)
  const bornRate = (/** @type {View} */ v) => /** @type {Partial<import('./units.js').UnitView>} */ (v).bornRate?.() ?? 1;   // the speed its deploy's effects play at
  /** @param {View | null | undefined} v */
  const isAlly = (v) => !!(v?.info && v.info.side !== 'enemy' && (v.info.kind === 'op' || v.info.kind === 'token') && !isStone(v));
  /**
   * [bundle, prefab] of a deploy / dead effect of `v`: its own bundle's (a summon's: tokenBundle), else the shared common one; null when not extracted.
   * @param {View} v
   * @param {string} name
   */
  function allyFx(v, name) {
    const b = bundleOf(v);
    if (b?.prefabs.includes(name)) return [b.bundle, name];
    const t = tokenBundle(v, name);
    if (t) return [t, name];
    return index?.bundles?.common?.includes(name) ? ['common', name] : null;
  }
  /**
   * 2026-10-22 (upstream 5209873f's symptom, docs/rules/fx.md 「소환물 스킬 오라」): a summon's own effects — modes.json keyed by
   * its token id (char_modes.py token_auras: { owner, aura: { owner skill index: [prefab…] }, start }) — live in its owner's
   * bundle (诅咒娃娃: vodfox) or in `<owner>_token` (斯卡蒂的海嗣: skadi2_token, pkgrps/btl_pfb_fx_token_2.ab). The bundle of
   * `name`, or null.
   * @param {View | null | undefined} v
   * @param {string | null | undefined} name
   */
  function tokenBundle(v, name) {
    const owner = v?.info?.kind === 'token' ? bindOf(v)?.owner : null;
    if (!owner || !name) return null;
    const ob = fxBundleOf(owner);
    return [ob, `${ob}_token`].find((b) => index?.bundles?.[b]?.includes(name)) ?? null;
  }
  /**
   * The aura a summon's skill keeps on it while it stands (client AuraAbility `_effects`, attached with the token and
   * finished as it leaves: 诅咒娃娃 vodfox_skill_02_buff, 斯卡蒂的海嗣 token_skadi2_skill_0<n>_buff by 浊心斯卡蒂's skill —
   * the token's snapshot `skillIndex` is its owner's). The sim sends no skill event for such a passive: kept by the frame
   * (stepTokenAuras — a view built mid-battle starts it too), restarted on each deploy (`force`), ended by its 'die'
   * (stopOwned) or when it is gone.
   * @param {View | null | undefined} v
   */
  function tokenAura(v, force = false) {
    if (v?.info?.kind !== 'token') return;
    const aura = bindOf(v)?.aura;
    if (!aura || typeof aura !== 'object') return;
    const id = ownerOf(v);
    const list = v.alive !== false && !failed && q() !== 'low' ? aura[String(v.info.skillIndex ?? '')] ?? Object.values(aura)[0] ?? [] : [];
    const names = /** @type {[string, string][]} */ (list.map((n) => [tokenBundle(v, n), n]).filter(([b]) => b));
    const key = names.map(([, n]) => n).join('|');
    const rec0 = /** @type {AuraRec} */ (v._fxAura);   // (none: no key, `rec0?.key`)
    // the same aura still loading or playing (a lost one — its 'die' ended it, the view stands again — comes back after 1 s)
    if (!force && (rec0?.key ?? '') === key && (!key || rec0.pending > 0 || rec0.lives.some((l) => !l.inst.done) || clockS - rec0.t < 1)) return;
    for (const l of live) if (l.tag === 'tokAura' && l.owner === id) l.inst.stop(force);
    /** @type {AuraRec} */
    const rec = { key, lives: [], pending: names.length, t: clockS };
    v._fxAura = rec;
    for (const [b, n] of names) {
      spawn(b, n, v, { owner: id, buff: false, onCaster: true, until: null, tag: 'tokAura', pinned: true }, { over: false, facing: efacing(v) })
        .then((l) => { rec.pending--; if (!l) return; if (v._fxAura !== rec) l.inst.stop(); else rec.lives.push(l); });
    }
  }
  /** @param {Views | null} views */
  function stepTokenAuras(views) {
    if (!views) return;
    for (const v of views.values()) if (v?.info?.kind === 'token' && (v._fxAura || bindOf(v)?.aura)) tokenAura(v);
  }
  /**
   * A 悬赏 card's enemy (UnitInfo `bounty`) wears map_067_reward_01 (CN map.ab: looping, on the HEAD mount — its
   * FollowMountPoint) while it lives, in every season (docs/rules/fx.md 「수배 적 머리 위 표식」). No table starts it, so the
   * frame keeps it (a view built mid-battle too, one more try a second after a failed load); its 'die' ends it (stopOwned).
   */
  const BOUNTY_MARK = Object.freeze(['map', 'map_067_reward_01']);
  /** @param {Views | null} views */
  function stepBountyMarks(views) {
    if (!views || failed || !index?.bundles?.[BOUNTY_MARK[0]]?.includes(BOUNTY_MARK[1])) return;
    for (const v of views.values()) {
      if (!v?.info?.bounty || v.alive === false || v.remove) continue;
      const rec = v._fxBounty;
      if (rec && (rec.pending || rec.live?.inst && !rec.live.inst.done || clockS - rec.t < 1)) continue;
      const id = ownerOf(v), mark = /** @type {BountyMark} */ ({ pending: true, live: null, t: clockS });
      v._fxBounty = mark;
      spawn(BOUNTY_MARK[0], BOUNTY_MARK[1], v, { owner: id, buff: true, onCaster: true, until: null, tag: 'bountyMark', pinned: true }, { over: true, facing: efacing(v) })
        .then((l) => { mark.pending = false; mark.t = clockS; if (!l) return; if (v._fxBounty !== mark || v.alive === false) l.inst.stop(true); else mark.live = l; });
    }
  }
  /** @param {Views | null} views */
  function flushDeploys(views) {
    if (!deployed.size || !views) return;
    for (const [id, t] of deployed) {
      const v = views.get(id);
      if (!v) { if (clockS - t > 2) deployed.delete(id); continue; }
      deployed.delete(id);
      const wasMoved = moved.delete(id);
      if (!isAlly(v) || v.alive === false || failed || q() === 'low') continue;
      const bind = bindOf(v);
      alwaysOn(v, id);
      tokenAura(v, true);   // 2026-10-22: a summon's skill aura
      defaultModeFx(v, true);   // 2026-10-21: the Default mode's own effects
      droneIdle(v, true);   // 2026-10-16: the Default mode's drones
      warmShot(v);   // 2026-10-23: its skill's own shot, ready for the skill's first throw
      if (isPack(v)) packDeploy(v, id, t);   // 2026-10-16: 伺夜's wolf pack
      if (!wasMoved) moduleFx(v, id);   // 2026-11-03: its module's deploy effects
      // (2026-11-07) a return whose own clip and effect already played (units.js onDeploy `quiet`: 체리 3호's ReBorn)
      if (v._fxQuietDeploy) { v._fxQuietDeploy = false; v._fxReturn = false; continue; }
      const back = v._fxReturn ? returnMode(v) : null;   // (2026-11-04) a skill's 【返回】: its `_Restore` mode
      v._fxReturn = false;
      const fx = deployEffect(bind, v.info.kind === 'token', back ?? (v._fxSkillOn ? modeNow(v) ?? 0 : 0));
      // 2026-10-24 (묶음 S4): a summon's own start effect (modes.json `start`: 凯尔希·思衡托's 战术锚点) — 'common_empty' is
      // nothing (乌尔比安's block); one not extracted keeps the token's common one, as before
      const r = fx.name === 'common_empty' || fx.name === '' ? null
        : allyFx(v, fx.name) ?? (v.info.kind === 'token' && !fx.override ? allyFx(v, deployEffect(null, true).name) : null);
      if (!r) continue;
      if (bind?.startOnce) v._fxStart?.then((l) => l?.inst.stop(true));   // `_onlyPlayStartEffectOnce`
      v._fxStart = spawn(r[0], r[1], v, { owner: id, buff: false, onCaster: true, tag: 'born', speed: bornRate(v) }, { over: false, facing: efacing(v) });
    }
  }
  /**
   * (2026-11-03, official client) the module's deploy effects: Character.PlayBornAnimationAndEffect ends with
   * _PlayUniEquipEffect — each BattleUniEquipSetting `_effects` prefab of the modules the operator carries, created on it
   * with its deploy effect (also when the deploy effect is off), on an operator only (not a token) and not after a 【移动】
   * (its finish reason MOVE_LIKE_RESPAWN_SELF). `info.equip` the module in effect (sim/snapshot.js); the prefabs per module
   * are the extracted index's `equips` (fx_extract.py --equips: the shared bundle `uniequip`).
   * @param {View} v
   * @param {unknown} id
   */
  function moduleFx(v, id) {
    const names = v.info.kind === 'op' && v.info.equip ? index?.equips?.[/** @type {string} */ (v.info.equip)] ?? [] : [];
    const have = index?.bundles?.uniequip;
    for (const n of names) {
      if (have?.includes(n)) spawn('uniequip', n, v, { owner: id, buff: false, onCaster: true, tag: 'born', speed: bornRate(v) }, { over: false, facing: efacing(v) });
    }
  }
  /**
   * 2026-10-16, official client: the always-on effects (fxmap.js commonEffects) — client `Unit.AttachCommonAbilities`
   * attaches the root's common abilities with the unit, so their INFINITY buffs' effects stay through every mode and
   * skill. Started on each deploy (a 【移动】 re-attaches them: the old ones end first), ended by its 'die' (stopOwned).
   * Not `buff` entries: stopBuffs ends those with every skill.
   * @param {View} v
   * @param {unknown} id
   */
  function alwaysOn(v, id) {
    const b = bundleOf(v);
    const names = b ? commonEffects(bindOf(v), b.prefabs, ownedNow(), v?.info?.spine || v?.info?.defId, plays, skillIdx(v)) : [];
    if (!names.length) return;
    for (const l of live) if (l.tag === 'common' && l.owner === id) l.inst.stop(true);
    for (const n of names) spawn(/** @type {FxBundle} */ (b).bundle, n, v, { owner: id, buff: false, onCaster: true, until: null, tag: 'common', pinned: true }, { over: false, facing: efacing(v) });
  }
  /**
   * 2026-10-21 (maintainer decision 2026-10-21, official client): the Default mode's own effects (fxmap.js defaultModeEffects).
   * The client attaches a mode's abilities with the mode and detaches them when another mode takes over (Unit.SwitchMode →
   * ActivateMode); a detach ends their effects — an aura's own (AuraAbility.DoDetach → _ClearEffects:
   * Effect.FinishMe(false), it fades) and a buff's (Entity.RemoveBuffEffect). So they show while the operator is deployed and
   * no running skill switched her mode (a skill that switches none, attackMode −1, keeps the Default mode) — through a stun
   * too —, end at a mode-switching skill's start, come back at its end and end with her retreat / death (stopOwned).
   * `force` (a deploy, a 【移动】 too: the client re-attaches) restarts them.
   * (2026-11-07) A mode the equipped skill holds by the sim form (FORM_HELD_MODES: 丰川祥子 S2's 钢琴 / 风琴) is drawn the same
   * way from the deployment on: its own attach list (her oblvns_skill_02_buff_01 / _buff), swapped when the form changes
   * (`form`: the one her 'spGain' event announces).
   * @param {View} v
   */
  function defaultModeFx(v, force = false, form = v?.form) {
    const id = ownerOf(v), b = bundleOf(v);
    // (2026-11-12) a <替身> mode (personaFx) only once the client has switched to it
    const h0 = heldOf(v, form), h = h0 > 0 && (v._fxHeldWait ?? 0) > clockS + 1e-6 ? -1 : h0;
    const m = h > 0 ? h : v._fxSkillOn ? modeNow(v) ?? -1 : 0;
    const on = b && !failed && q() !== 'low' && v.alive !== false;
    const foe = h > 0 ? new Set(bindOf(v)?.attachFoe?.[h] || []) : null;
    const names = !on ? [] : h > 0 ? bound(v, h, 'attach').filter((n) => !/** @type {Set<string>} */ (foe).has(n) && !ownedNow().has(n))
      : !(m > 0) ? defaultModeEffects(bindOf(v), /** @type {FxBundle} */ (b).prefabs, ownedNow()) : [];
    const key = names.join('|');
    if (!force && (v._fxMode0?.key ?? '') === key) return;
    for (const l of live) if (l.tag === 'mode0' && l.owner === id) l.inst.stop(force);
    const rec = { key };
    v._fxMode0 = rec;
    for (const n of names) {
      spawn(/** @type {FxBundle} */ (b).bundle, n, v, { owner: id, buff: false, onCaster: true, until: null, tag: 'mode0', pinned: true }, { over: false, facing: efacing(v) })
        .then((l) => { if (l && v._fxMode0 !== rec) l.inst.stop(); });
    }
  }
  /**
   * The dead effect of an ally's death (shared/protocol.js dieIsDeath: a knock-out or a withdrawal into the DeadState).
   * @param {View} v @param {boolean} dead
   */
  function allyDeathFx(v, dead) {
    if (!dead || !isAlly(v) || failed || q() === 'low') return;
    const r = allyFx(v, deadEffect(bindOf(v)));
    if (!r) return;
    opDead.add(ownerOf(v));
    // 2026-11-16: the mode it died in (a dead effect's SpecifyUnitModeEffect: 유넥티스's zumama_skill_03_end only in S3)
    spawn(r[0], r[1], { x: v.x, y: v.y, z: v.z || 0 }, { owner: null, buff: false, tag: 'dead', mode: unitModeOf(v, true) }, { over: false, facing: efacing(v), hook: v });
  }

  const eborn = perBattle(new Map());   // enemy id → battle clock of its 'spawn' (its view is built right after the event)
  /**
   * The enemies spawned since the last frame: their start effect and auras. The start effect is the prefab root's
   * `_startEffect` only — the client's `Enemy.States.BornState._PlayAnimation` plays `Enemy.get_startEffect`
   *, which returns the root field and never a UnitMode's `_overrideStartEffect` (only `Character.GetStartEffect`
   * — operators and tokens — reads that).
   * @param {Views | null} views
   */
  function flushEnemyBirths(views) {
    if (!eborn.size || !views) return;
    for (const [id, t] of eborn) {
      const v = views.get(id);
      if (!v) { if (clockS - t > 2) eborn.delete(id); continue; }
      eborn.delete(id);
      if (!eOn(v) || v.alive === false) continue;
      const b = /** @type {ERow} */ (ebindOf(v));   // (eOn tested it)
      v._fxEMode = emodeOf(v);
      if (b.start) eplay(v, [b.start], { tag: 'born', speed: bornRate(v) });   // (1 but for 子代, a Character)
      // 2026-11-11: its born_effect buff's CreateEffect (enemy-modes.json `born`: 腐化的原生质's plasm_birth_01_start …)
      if (Array.isArray(b.born) && b.born.length) eplay(v, b.born, { tag: 'born' });
      eauraFx(v, b);
    }
  }
  /**
   * The life-long buff effects of enemy `v` (binding `b`), and the range effect of the 赋予 card it carries: the `aura` of
   * the official enemy that card's effect is of (`rangeOf`, docs/rules/fx.md 「부여 카드의 이펙트」) — once when it has both.
   * @param {View} v
   * @param {ERow} b
   */
  function eauraFx(v, b) {
    if (v._fxLifeAura) return;   // (its view can be stepped before its 'spawn' is)
    v._fxLifeAura = true;
    const own = Array.isArray(b.aura) ? b.aura : [];
    // 2026-10-15: an aura that ends into an ability (`auraEnd`) is tagged by it — eskillFx stops it as that ability starts
    const end = b.auraEnd || {};
    if (own.length) eplay(v, own.filter((n) => !end[n]), { buff: true, tag: 'aura' });
    for (const n of own) if (end[n]) eplay(v, [n], { buff: true, tag: `aura:${end[n]}` });
    const rule = v.info.grant ? enemyCard(v.info.grant)?.rule : null;
    const given = rule?.kind === 'grant' && rule.rangeOf ? emodes?.[rule.rangeOf]?.aura : null;
    if (given) eplay(v, given.filter((n) => !own.includes(n)), { buff: true, tag: 'aura' });
  }
  /**
   * Each frame: an enemy whose mode changed (its clip set's attack) ends the old mode's loop casts (ON_DETACHED) and tells
   * the sound (contract 1 of the 2026-10-10 split: audio.enemyMode(unitId, defId, mode, previous mode)); a bound skill's clip
   * starting plays it. A mode switch plays no effect of its own: the client's `Unit.SwitchMode` runs
   * `InactiveMode` → `ActivateMode` (the new mode's GameObject on, its abilities attached) → `OnSwitchMode`
   * (`Enemy.OnSwitchMode`: its skills detached / attached, `Unit.OnSwitchMode`: the state machine restarted,
   * `BuffContainer.OnUnitSwitchMode`) — none creates an effect, and the mode's `_overrideStartEffect` is not read for an enemy.
   * The mode is tracked whenever the bindings are loaded (the sound needs it at quality 'low' too).
   * @param {Views | null} views
   */
  function stepEnemies(views) {
    camWant.clear();
    for (const n of stageCams) camWant.add(n);   // 2026-11-11: the level's own (setStageCamera), whatever the enemies
    if (!emodes || !views) { if (stageCams.size || camFx.size) syncCameraFx(); return; }
    if (acRains.size) stepAcRains(views);
    for (const v of views.values()) {
      // (2026-11-11: a walking ally from an enemy record too — its form's mode, told to the sound)
      if ((v?.info?.side !== 'enemy' && !v?.info?.walks) || v.alive === false || !ebindOf(v)) continue;
      const cams = !v.remove && eOn(v) ? /** @type {ERow} */ (ebindOf(v)).camera : null;
      if (cams) for (const n of cams) camWant.add(n);
      if (v._fxEMode === undefined) { v._fxEMode = emodeOf(v); v._fxEClip = v.actor?.current; v._fxEForm = v.form ?? null; v._fxRebSeen = v.form === 'reborn'; if (eOn(v)) eauraFx(v, /** @type {ERow} */ (ebindOf(v))); continue; } // on the field before this layer (a teammate's battle opened midway): what it wears for life, not its birth
      // 2026-10-23: a rebirth starting — the 重生 form coming on (a leader's reborn()) — plays its RebornTalent `_effects`;
      // 2026-10-31: and the ability that handles it starts (ON_CAST_START) / ends with the rebirth (ON_CAST_END)
      const form = v.form ?? null;
      if (form !== v._fxEForm) {
        const was = v._fxEForm;
        v._fxEForm = form;
        if (form === 'reborn') {
          v._fxRebSeen = true;
          if (eOn(v)) { erebornFx(v, v._fxEMode); erebornAbility(v, CAST_EVENT.CAST_START); }
        } else if (was === 'reborn') erebornAbility(v, CAST_EVENT.CAST_END);
      }
      const mi = emodeOf(v);
      if (mi !== v._fxEMode) {
        const prev = v._fxEMode;
        v._fxEMode = mi;
        endCast(v);
        try { audio()?.enemyMode?.(ownerOf(v), v.info.defId, mi, prev); } catch { /* the sound never breaks the view */ }
        // 2026-10-31: a rebirth the sim holds no 重生 form for (守墓石像: straight into the statue) — its ability starts and
        // ends as the mode switches to the one the rebirth leads to
        if (!v._fxRebSeen && rebornAbOf(v, prev)?.to === mi && eOn(v)) {
          v._fxRebSeen = true;
          erebornAbility(v, CAST_EVENT.CAST_START, prev);
          erebornAbility(v, CAST_EVENT.CAST_END, prev);
        }
      }
      if (!eOn(v)) continue;
      const clip = v.actor?.current;
      if (clip !== v._fxEClip) {
        v._fxEClip = clip;
        const k = typeof clip === 'string' ? animSkill(/** @type {ERow & { modes: (EMode | null)[] }} */ (ebindOf(v))).get(clip.toLowerCase()) : null;
        if (k) eskillFx(v, k);
        // … or a form's closing clip starting (render/units.js FORMS `end`: the 逐火 ember standing up on Revive — the sim's
        // stand-up comes as that clip ends, the client's rebirth plays its clip and effects from its start)
        const fd = typeof v._formSpec === 'function' ? v._formSpec() : null;
        if (fd?.end && clip === fd.end && form !== 'reborn') erebornFx(v, v._fxEMode);   // (a 重生's own closing clip: started above)
        // 2026-10-31: a 重生's closing clip = the rebirth ability's end clip, where it raises ON_ATTACK_FINISH (扎罗's Reborn_End)
        if (fd?.end && clip === fd.end && form === 'reborn') erebornAbility(v, CAST_EVENT.ATTACK_FINISH);
      }
    }
    syncCameraFx();
  }
  /**
   * 2026-11-10 (docs/rules/fx.md 「규정 보스 고치·지느러미의 이펙트」): the camera effects of the enemies' held talent buffs
   * (enemy-modes.json `camera`) — on while one enemy holding it lives, whichever field it is on: 假想敌：鳍 (隐秘核心)'s
   * aceel[thurder-trigger] adds 1 to the global blackboard aceel[vfx-counter] as it starts and creates
   * screen_act3autochess_aceel_weather at 1 (CreateCameraEffect), takes 1 as it finishes and switches the effect off at 0
   * (ActiveCameraEffect `_active` false: at once). The effect's CameraEffect parents it to the camera (`_spawnOffset` 0,
   * `_maxLifeTime` −1: no end of its own) — played as setStorm's (`camera`). stepEnemies fills `camWant` each frame; an
   * effect starts or ends only when the set changes.
   */
  const camWant = perBattle(new Set());
  /** @type {Map<string, { l: LiveEntry | null, off: boolean, on: boolean }>} */
  const camFx = perBattle(new Map(), () => { for (const c of camFx.values()) c.off = true; });   // effect name → { l: live entry (null while it loads), off }
  /**
   * 2026-11-11 (docs/rules/fx.md 「규정 전장의 화면·맵 이펙트」): the camera effect of the level the board shows — its level
   * prefabs' MapGraphic `_effectSettings.cameraEffect` (规程's ice stages m09 / m11: screen_ICEWILD_frost_01, every sub-level
   * the same), from the official scene (render/app.js onOfficial → setStageCamera). Held as the enemies' are, in prep and
   * battle alike [추정·화면: the official screen not seen beside it]; a clear() drops the live one and the next frame starts it
   * again. Found by name in the extracted effects (tplPrefab).
   */
  const stageCams = new Set();
  /**
   * 2026-11-12: the stage's tile effects (setStageTiles: TILE_FX by tileKey) — one per tile, on the floor layer, in prep and
   * battle alike, pinned (never ended by the caps) and laid on tiles (`tiled`: fxplayer.js TileBatch draws each of their
   * renderers once, 64 draws → 4 for m09's 16 草地). A clear() drops them with the rest; the next frame lays them again, at once
   * (one effect time, so they still merge). A tile off the drawn board has none.
   */
  /** @type {Map<string, TileFxRec>} */
  const stageTiles = new Map();   // `${bundle}/${name}@${x},${y}` → { t: { bundle, name, x, y, turn, device }, l: its live entry once loaded, off, loading, none: its spawn gave nothing (tried again after a clear()) }
  function stepStageTiles() {
    if (!stageTiles.size || failed || q() === 'low') return;
    if (!index) { if (!dry) ensure(); return; }   // the layer is made for them (a stage with tile effects and no effect yet)
    let g = null;
    try { g = grid(); } catch { /* every tile */ }
    for (const rec of stageTiles.values()) {
      if (rec.loading || rec.none || (rec.l && live.includes(rec.l))) continue;
      rec.l = null;
      const t = rec.t, cell = Array.isArray(g) ? g[t.y]?.[t.x] : null;
      if (Array.isArray(g) && !cell?.drawn) continue;
      if (!index.bundles?.[t.bundle]?.includes(t.name)) continue;
      rec.loading = true;
      const scene = stormGen;
      // a device's effect (the blowers' wind) starts on its tile's surface, the device's own map position, and is turned
      // (TileBatch merges only unturned copies, so it is not `tiled`)
      const at = { x: t.x, y: t.y, z: cell ? (cell.h || 0) + (t.device ? 0 : cell.devH || 0) : 0 };
      spawn(t.bundle, t.name, at, { owner: null, buff: true, keep: true, pinned: true, tiled: !t.turn, until: Infinity, tag: 'stageTile' }, { over: false })
        .then((l) => {
          rec.loading = false;
          if (!l) { rec.none = scene === stormGen; return; }   // (cleared while it loaded: laid again next frame)
          if (t.turn) l.inst.nodes[0]?.quaternion.set(t.turn[0], t.turn[1], t.turn[2], t.turn[3]);
          if (rec.off) { l.keep = false; l.inst.stop(true); } else rec.l = l;
        }, () => { rec.loading = false; });
    }
  }
  function syncCameraFx() {
    for (const [n, c] of camFx) {
      if (camWant.has(n)) continue;
      camFx.delete(n);
      c.off = true;
      if (trace && c.on) trace({ kind: 'cameraOff', names: [n], by: null, at: null });
      if (c.l && !c.l.inst.done) c.l.inst.stop(true);
    }
    if (!dry && (destroyed || failed || q() === 'low')) return;   // (no layer to play them on: the procedural view)
    for (const n of camWant) if (!camFx.has(n)) startCameraFx(n);
  }
  /** @param {string} name */
  async function startCameraFx(name) {
    /** @type {{ l: LiveEntry | null, off: boolean, on: boolean }} */
    const c = { l: null, off: false, on: false };
    camFx.set(name, c);
    const r = efx(name) || (stageCams.has(name) ? tplPrefab(name) : null);
    if (!r) { if (!index) camFx.delete(name); return; }   // (the list not loaded yet: tried again next frame)
    const gen = stormGen;
    // 2026-11-14 (user report: "lib is null" spectating from the strategy pick into the game): the layer made first, as every
    // other loader does — a camera effect can be the first effect a page plays: a spectator's seat has no enterPrepMode
    // prewarm, and the stage scene's frost (规程's ice stages, setStageCamera) starts as the scene loads
    if (!dry && (!(await ensure()) || !lib)) { if (camFx.get(name) === c) camFx.delete(name); return; }
    if (c.off || gen !== stormGen) return;
    c.on = true;   // (started: its end is traced)
    if (trace) trace({ kind: 'camera', names: [name], by: null, at: null });
    if (dry) { dryFollow(r[0], r[1], null, null); return; }
    const def = await lib.load(r[0], r[1]);
    if (c.off || gen !== stormGen || !mod || !def) return;
    const inst = new mod.fxp.FxInstance(def, { quality: q(), pinned: true });
    c.l = addLive(inst, { view: null, owner: null, tag: 'camera', camera: true, buff: true, keep: true, pinned: true }, layers.over);
  }
  /**
   * 2026-10-23 (docs/rules/fx.md 「적 상태의 버프 이펙트」): the effects of the rebirth enemy `v` starts in mode `mode` —
   * enemy-modes.json `reborn` (its RebornTalents' `_effects`, the talent outside the modes or in that mode). The client's
   * `Enemy.OnReborn` → `DoFakeDeath` (buffs cleared) → `Enemy.States.RebornState.OnEnter`: created as the rebirth starts, on
   * their own (`BattleController.CreateEffects`) — finished as it ends only with `_clearEffectsAfterReborn`, which none of
   * ours sets (`clear` 0) [추정: such a one would play its own length here too].
   * @param {View} v
   * @param {number | null | undefined} mode
   */
  function erebornFx(v, mode) {
    const b = ebindOf(v);
    for (const rb of Array.isArray(b?.reborn) ? b.reborn : []) {
      if (rb.mode != null && rb.mode !== mode) continue;
      eplay(v, rb.fx, { tag: 'reborn' });
    }
  }
  /**
   * enemy-modes.json `rebornAbility` of enemy `v`'s rebirth from mode `mode` (the talent outside the modes or in it), or null.
   * @param {View} v
   * @param {number | null | undefined} [mode]
   */
  function rebornAbOf(v, mode = v._fxEMode) {
    const lst = ebindOf(v)?.rebornAbility;
    return Array.isArray(lst) ? lst.find((r) => r.mode == null || r.mode === mode) || null : null;
  }
  /**
   * Whether enemy `v`'s rebirth ability has a cast effect extracted (drawn by erebornAbility).
   * @param {View | null | undefined} v
   */
  const rebornAbDrawn = (v) => !!v && eOn(v) && (rebornAbOf(v)?.cast || []).some((n) => efx(n));
  /**
   * 2026-10-31 (docs/rules/fx.md 「적 상태의 버프 이펙트」 재생을 다루는 능력): event `ev` of the ability a RebornTalent with
   * `_useAbilityToHandle` casts at the fake death (`_OnRebornAfterFakeDeath` → `CastDirectly`) — enemy-modes.json
   * `rebornAbility` { cast, opt, dirs?, buffs: [{ fx, ev, once? }], to }. ON_CAST_START as the 重生 starts, ON_ATTACK_FINISH as
   * its closing clip starts (扎罗's Reborn_End), ON_CAST_END as it ends: the ability lasts the rebirth's time in all seven of
   * this mode (the talent blackboard's duration, or shorter with nothing at its end — 巨大的丑东西's 5 s bomb[reborning]), and
   * none sets `_finishHandleAbilityAfterReborn`. Its cast effects start on their `_startEvent`, a loop one held to its
   * `_endEvent`; its BuffToOwner buffs' effects on their `_runActionOnEvent` — an IMMEDIATELY one flashed (finished at once),
   * one put on during the 重生 held to its end, where the sim's own status for that buff takes over (扎罗's
   * `ab:wolfRage` → enemy_wlfmster_m2_eff), any other its own length.
   * @param {View} v
   * @param {number} ev
   * @param {number | null | undefined} [mode]
   */
  function erebornAbility(v, ev, mode = v._fxEMode) {
    const ra = rebornAbOf(v, mode);
    if (!ra) return;
    const id = ownerOf(v);
    // the loops this event ends — every one at the ability's end
    /** @param {unknown} tag */
    const ends = (tag) => tag === `rebornAb:${ev}` || (ev === CAST_EVENT.CAST_END && String(tag).startsWith('rebornAb:'));
    for (const l of live) if (l.owner === id && ends(l.tag) && (l.until == null || l.until > clockS)) l.until = clockS;
    if (!eOn(v)) return;
    for (const n of edirs(v, ra, ra.cast)) {
      const o = ra.opt?.[n];
      if (!o || o.s !== ev) continue;
      eplay(v, [n], o.o === 0 ? { buff: true, tag: `rebornAb:${o.e}`, until: clockS + REBORN_HOLD_CAP } : { tag: 'reborn' });
    }
    for (const b of Array.isArray(ra.buffs) ? ra.buffs : []) {
      if (b.ev !== ev) continue;
      const r = efx(b.fx);
      if (!r) continue;
      if (b.once) {
        spawn(r[0], r[1], v, { owner: id, buff: true, onCaster: true, tag: 'reborn' }, { facing: efacing(v) }).then((l) => {
          if (!l) return;
          const fin = Number(l.inst.def?.finish) || 0;
          l.until = clockS; l.finishAt = clockS + fin;
        });
      } else if (ev !== CAST_EVENT.CAST_END && v.form === 'reborn') eplay(v, [b.fx], { buff: true, tag: `rebornAb:${CAST_EVENT.CAST_END}`, until: clockS + REBORN_HOLD_CAP });
      else eplay(v, [b.fx], { tag: 'reborn' });
    }
  }
  /**
   * An enemy's death: its dead effect where it falls — its mode's `_overrideDeadEffect`, else the root's `_deadEffect`, else
   * common_enemy_die_01 (the client's `Enemy.get_deadEffect`). enemy-modes.json `dead` carries the default
   * already (enemy_bindings.py); '' = none (a `Trap` token without its own: 子代), the fallback only for an entry without it.
   * @param {View} v
   */
  const edeadOf = (v) => {
    const b = ebindOf(v);
    return b ? b.modes?.[v._fxEMode ?? emodeOf(v) ?? 0]?.dead || (b.dead ?? 'common_enemy_die_01') || null : null;
  };
  /** @param {View} v */
  function edeathFx(v) {
    if (!eOn(v)) return;
    const dead = edeadOf(v);
    if (dead) eplay(v, [dead], { owner: null, tag: 'dead' });
    // 2026-11-12: knocked out in a form-held skill (FORM_HELD_SKILLS) — the effects its buff creates as the HP would reach
    // zero (enemy-modes.json skills[…].dying, Buff.Event ON_BEFORE_TRY_SET_HP_ZERO): 暴走食人花 digesting, enemy_trwlpl_end-vomit_01
    const held = FORM_HELD_SKILLS[v.info?.defId];
    if (held) {
      for (const [k, f] of Object.entries(held)) {
        if ((v.form ?? v.info?.form) !== f) continue;
        const dying = eskillPart(v, k)?.dying;
        if (Array.isArray(dying) && dying.length) eplay(v, dying, { owner: null, tag: 'dead' });
      }
    }
  }
  /**
   * 2026-11-12 (docs/rules/fx.md 「규정 수배 카드 적」): an enemy's blink — sim fx 'teleport' { x, y, fromX, fromY, id, ability }
   * (bounty.js kitShkrbt: 聆风猎手's Blink). Its buff's template (enemy-modes.json skills[ability].blink, enemy_bindings.py)
   * creates `from` on it before its BlinkNode — where it leaves (enemy_shkrbt_skill_01_start: no FollowMountPoint, it stays
   * there) — and `to` after it, on it where it lands (enemy_shkrbt_skill_01_end). true = drawn (no stand-in blink).
   */
  /**
   * 2026-11-12 (docs/rules/fx.md 「규정 살카즈 후예 무리」): an enemy skill's ready mark — sim fx 'enemySkillReady' { id, ability,
   * on } (reborn.js kitDfat: on 1 as the SP fills, on 0 as the mark goes). ReadyEnemySkillEffect: `_effect` (enemy-modes.json
   * skills[ability].ready: enemy_dfat_skill_hint) on its owner while the skill is ready, cleared at the cast's finish (at its
   * start when `_stopBeforeCast`: `readyEarly`, eskillFx) and at the detach — a knock-out stops it with the owner's held
   * effects (stopOwned). true = drawn here.
   * @param {Views} views
   * @param {FxRec} o
   */
  function ereadyFx(o, views) {
    const v = /** @type {View} */ (views.get(o.id));   // (eOn tests it)
    if (!eOn(v) || typeof o.ability !== 'string') return false;
    const part = eskillPart(v, o.ability);
    if (!part?.ready?.some(efx)) return false;
    const tag = `ready:${o.ability.toLowerCase()}`, id = ownerOf(v);
    for (const l of live) if (l.owner === id && l.tag === tag) l.inst.stop();
    if (Number(o.on)) eplay(v, part.ready, { buff: true, tag });
    else if (trace) trace({ kind: 'readyEnd', names: part.ready, by: id, at: null });   // tests: its mark stopped
    return true;
  }
  /**
   * 2026-11-26 (docs/rules/fx.md 「규정 대포 「염괴포」」 승객 표시): a carrier's passenger mark — sim fx 'passengers' { id, n }
   * (special.js kitBus: “越长尘” at each change of its count). DurbusAbility `_UpdatePassengerEffect`: the n-th of its
   * `_passengerEffects` (enemy-modes.json `passenger`: enemy_ymtro_buff_01 … _04) on the carrier, made again only when n
   * changes; none with none (`_FinishPassengerEffect`). A knock-out stops it with the owner's held effects (stopOwned).
   * true = drawn here.
   * @param {FxRec} o
   * @param {Views} views
   */
  function epaxFx(o, views) {
    const v = /** @type {View} */ (views.get(o.id));   // (eOn tests it)
    if (!eOn(v)) return false;
    const names = /** @type {ERow} */ (ebindOf(v)).passenger;
    if (!names?.some(efx)) return false;
    const id = ownerOf(v), n = Math.floor(Number(o.n)) || 0;
    for (const l of live) if (l.owner === id && l.tag === 'pax') l.inst.stop();
    const name = n > 0 ? names[n - 1] : null;
    if (name) eplay(v, [name], { buff: true, tag: 'pax' });
    else if (trace) trace({ kind: 'paxEnd', names: [], by: id, at: null });   // tests: its mark stopped
    return true;
  }
  /**
   * The 'explode' of a skill's strike (SPELL_BLASTS): its ON_SPELL_ON cast effects on the caster now.
   * @param {Ev} e
   * @param {Views} views
   */
  function espellBlast(e, views) {
    const o = /** @type {FxRec} */ (e[4]), v = /** @type {View} */ (views.get(o.id));   // (eOn tests it)
    const part = eOn(v) ? eskillPart(v, o.ability) : null;
    if (!part) return false;
    return espellOn(v, o.ability) || (part.hit || []).some(efx);
  }
  /**
   * The ON_SPELL_ON cast effects of `v`'s ability `key` now (a spell the sim signals: SPELL_BLASTS, SPELL_SHOTS); whether it has any.
   * @param {View} v @param {unknown} key
   */
  function espellOn(v, key) {
    const part = eskillPart(v, key);
    const names = part ? (part.cast || []).filter((n) => part.opt?.[n]?.s === CAST_EVENT.SPELL_ON && efx(n)) : [];
    if (part) eplay(v, edirs(v, part, names), { tag: 'cast' });
    return names.length > 0;
  }
  /** @param {Ev} e @param {Views} views */
  function eblinkFx(e, views) {
    const o = /** @type {FxRec} */ (e[4]), v = /** @type {View} */ (views.get(o.id));   // (eOn tests it)
    if (!eOn(v)) return false;
    const bl = eskillPart(v, o.ability)?.blink;
    if (!bl || ![...(bl.from || []), ...(bl.to || [])].some(efx)) return false;
    const fx0 = Number(o.fromX), fy0 = Number(o.fromY);
    if (Number.isFinite(fx0) && Number.isFinite(fy0)) eplay(v, bl.from || [], { at: { x: fx0, y: fy0, z: 0 }, owner: null });
    eplay(v, bl.to || [], {});
    return true;
  }


  const api = {
    /**
     * The projectile kind render/fx.js should draw for an 'atk' event (her note replaces the arrow: 'oblvnsNote').
     * @param {BattleEvent} e
     * @returns {string}
     */
    arrowKind(e) { return noteAtks.has(e) ? 'oblvnsNote' : trailAtks.has(e) || chainAtks.has(e) ? 'officialTrail' : /** @type {string} */ (e[3]); }, // local patch: trails, chain lines
    /**
     * local patch (maintainer 2026-10-07: effects covered the operator): whether a unit's skill activation is shown by its
     * official effects here — render/fx.js then skips its procedural burst (gold pillar, flash, rings over the unit) and
     * keeps only its ground aura.
     * @param {View} v
     */
    ownsSkill(v) {
      // local patch (maintainer report 2026-10-07: "전용 이펙트가 추가된 오퍼레이터들의 스킬 효과 등에는 옛날 공용 이펙트 효과도 제거" —
      // 望 S1's gold pillar + hex): every operator with official effects, also a skill with no start / buff effect of its
      // own (望 S1 skchr_wang_1: no effect key in skills.ab) — its activation shows what the client shows, its own prefabs or none.
      // It used to keep the procedural burst for those (many S1s), so the activation was not silent on screen.
      // A 望 stone too (maintainer reports 2026-10-08): its token passive's 'skill' on comes BEFORE the 'deploy' of a used stone
      // coming back (same id, 2 s after its 'die' during S3) — while the dying view still fades (≤ 2.15 s), so the gold
      // pillar + hex was drawn on it. The client shows the stone's own birth / activation prefabs (stoneFx), no burst.
      if (isStone(v)) return stonesOn();
      // 2026-10-10: an enemy whose skills are bound (enemy-modes.json) — the client draws no gold pillar for it
      if (efoe(v)) return !!(eOn(v) && /** @type {ERow} */ (ebindOf(v)).skills);
      return !!(index && isOp(v) && bundleOf(v) && q() !== 'low' && !failed);
    },
    /**
     * local patch (⑤): whether the shared status prefab `bundle`/`name` can play (index loaded, not 'low', listed).
     * @param {string} bundle
     * @param {string} name
     */
    statusReady(bundle, name) { return !!(index && !failed && q() !== 'low' && index.bundles?.[bundle]?.includes(name) && !cannotPlay(`${bundle}/${name}`)); },
    /** The loaded plays.json (tools/build-fx-plays.mjs: the hand tables' client keys → prefabs), or null: fxstatus.js keyed specs. */
    plays() { return plays; },
    /** Whether status effects can play at all (index loaded, not 'low', no WebP failure): off, units draw their status icons (fxstatus.js). */
    statusLayer() { return !!(index && !failed && q() !== 'low'); },
    /**
     * 2026-11-15 (user report: stand-ins flashed before the official art): whether the status stand-ins draw — the units'
     * status icons (no args, fxstatus.js) or the stand-in of the shared status prefab `bundle`/`name` (the elite ground ring,
     * fxgolden.js): only where the official effect cannot play — quality 'low', a failed layer, no extracted effects, the
     * prefab not listed or failed. While the index still loads, false: neither is drawn (statusLayer / statusReady wait too).
     * @param {string | null} [bundle]
     * @param {string} [name]
     */
    statusStandIn(bundle, name) {
      if (failed || q() === 'low') return true;
      if (!index) return indexDone;
      if (bundle == null) return false;
      return !index.bundles?.[bundle]?.includes(/** @type {string} */ (name)) || cannotPlay(`${bundle}/${name}`);
    },
    /**
     * 2026-11-15: whether the board draws its own stand-in for the device effect of tile (x, y) (setStageTiles `device`: a
     * blower's tile_wind_01 → tiles.js _drawFlow) — only where the official one cannot play: quality 'low', a failed layer
     * (no WebP, a lost context), no extracted effects, the prefab not extracted, its spawn empty, its tile not drawn, or no
     * device effect there. While the index is still loading neither draws (the stand-in used to flash before the official
     * wind). Asked per blower per frame: no allocation.
     * @param {number} x
     * @param {number} y
     */
    deviceTileStandIn(x, y) {
      if (failed || q() === 'low') return true;
      if (!indexDone && !index) return false;
      if (!index) return true;
      for (const rec of stageTiles.values()) {
        const t = rec.t;
        if (!t.device || t.x !== x || t.y !== y) continue;
        if (rec.none || !index.bundles?.[t.bundle]?.includes(t.name)) return true;
        let g = null;
        try { g = grid(); } catch { /* every tile */ }
        return Array.isArray(g) && !g[y]?.[x]?.drawn;
      }
      return true;
    },
    /**
     * 2026-11-06: the ReadySkillEffect of `v`'s skill for fxstatus.js (fxmap.js readySpecs), or null. Asked per unit per frame: kept by operator and skill.
     * @param {View} v
     * @returns {ReadyFx | null}
     */
    readyFx(v) {
      const id = v?.info?.spine || v?.info?.defId;
      if (!id || !modes || !index?.bundles) return null;
      let by = readyMemo.get(modes);
      if (!by) readyMemo.set(modes, (by = new Map()));
      const i = skillIdx(v), at = `${id}:${i}`;
      let r = by.get(at);
      if (r === undefined) by.set(at, (r = readySpecs(modes[id]?.skills?.[i]?.ready, fxBundleOf(id), index.bundles)));
      return r;
    },
    /**
     * 2026-12-08 (docs/rules/fx.md 「소환물의 공격 이펙트」 「유동체의 스킬 버프」): for fxstatus.js SUMMON_FX, the state of a summon
     * whose owner's running skill gives it a buff by its mode — her skill index, its mode index (Default before a copy), an S3
     * split copy — or null: no owner known, her skill off, or still in its Recharge mode (`_fxUpAt`). Asked per unit per frame.
     * @param {View} v
     * @returns {import('./fxstatus.js').SummonState | null}
     */
    summonFx(v) {
      const o = v?._fxTowner;
      if (!o || !o._fxSkillOn || o.alive === false || o.remove || (v._fxUpAt != null && clockS < v._fxUpAt)) return null;
      const bind = bindOf(v);
      if (!bind || !Array.isArray(bind.modes)) return null;
      const t = tmodeOf(v), mode = t >= 0 ? t : bind.modes.indexOf('Default');
      if (mode < 0) return null;
      SUMMON_STATE.skill = skillIdx(o);
      SUMMON_STATE.mode = mode;
      SUMMON_STATE.copy = !!v._fxS3Copy;
      return SUMMON_STATE;
    },
    /**
     * 2026-10-21 (docs/rules/fx.md 「적 이펙트 바인딩」 「적 상태의 버프 이펙트」): an enemy's own buff effects for
     * render/fxstatus.js — the client draws a status by its buff's effect (Entity.AddBuffEffect), and an enemy's buffs are
     * its prefab's (enemy-modes.json `buffFx` / `buffEnd` / `inv` / `stealth`, enemy_bindings.py). `kind` 'key': the buffs
     * the sim's status names (`fxTag` = the client buff keys, 'a|b'; a key one enemy uses in several modes is `<key>#<mode>`
     * and a bare tag takes any of them), 'inv': its rebirth 无敌, 'stealth': its 隐匿, 'mode' (2026-10-23): the passive buffs
     * of the mode it is in (`modes[i].aura` of an enemy with several modes — attached with the mode by Unit.ActivateMode,
     * gone with it; none during a 重生: Unit.DoFakeDeath clears its buffs, the new mode comes at the rebirth's end).
     * { on, ends, once } — the [bundle, prefab, 'own'] specs of the extracted ones and, by `bundle/prefab` of one, what its
     * buff's ON_BUFF_FINISH creates (once) and whether its buff is IMMEDIATELY (`buffOnce`, 2026-10-23: “碎铳之簧”'s
     * achunt_dog_silence as its MoveToHunter mode comes on — flashed, see statusOn) — or null.
     * @param {View} v
     * @param {string} kind
     * @param {string | null} [tag]
     * @returns {EnemyBuffs | null}
     */
    enemyBuffFx(v, kind, tag = '') {
      // (2026-12-24) '<enemy id>/<key>': that enemy's buff whoever wears it — a status an operator has of it, or an enemy of
      // another kind (server/sim/content/enemies/archetypes.js BUFF_OF: the enemy's own ability, or a 赋予 card's copy)
      const [def, key] = kind === 'key' && tag?.includes('/') ? tag.split('/') : [null, tag];
      const b = def ? emodes?.[def] : ebindOf(v);
      if (!b) return null;
      tag = key;
      if (kind === 'mode') {
        if (!Array.isArray(b.modes) || b.modes.length < 2 || v.form === 'reborn') return null;
        tag = String(v._fxEMode ?? emodeOf(v) ?? 0);
      }
      const memo = /** @type {Map<string, EnemyBuffs | null>} */ (b._buffMemo || Object.defineProperty(b, '_buffMemo', { value: new Map(), enumerable: false })._buffMemo);
      const mk = `${kind}:${tag}`;
      if (memo.has(mk)) return /** @type {EnemyBuffs | null} */ (memo.get(mk));
      /** @param {Iterable<string>} names @returns {PlaySpec[]} */
      const specs = (names) => [...new Set(names)].map(efx).filter(Boolean).map((r) => /** @type {PlaySpec} */ ([/** @type {string[]} */ (r)[0], /** @type {string[]} */ (r)[1], 'own']));
      /** @type {string[]} */
      let on = [];
      const ends = new Map();   // `bundle/prefab` of a buff's effect → that buff's end specs
      const once = new Set();   // 2026-10-23: `bundle/prefab` of an IMMEDIATELY buff's effect (`buffOnce`): flashed, not held
      if (kind === 'inv' || kind === 'stealth') on = Array.isArray(b[kind]) ? b[kind] : [];
      else if (kind === 'mode') on = Array.isArray(/** @type {(EMode | null)[]} */ (b.modes)[Number(tag)]?.aura) ? /** @type {string[]} */ (/** @type {EMode} */ (/** @type {(EMode | null)[]} */ (b.modes)[Number(tag)]).aura) : [];
      else if (kind === 'key' && tag) {
        const fx = b.buffFx || {}, fin = b.buffEnd || {}, imm = Array.isArray(b.buffOnce) ? b.buffOnce : [];
        for (const t of String(tag).split('|')) {
          for (const k of Object.keys(fx)) {
            if (k !== t && !k.startsWith(`${t}#`)) continue;
            const mine = specs(fx[k] || []), end = specs(fin[k] || []);
            on = on.concat(fx[k] || []);
            if (end.length) for (const sp of mine) ends.set(`${sp[0]}/${sp[1]}`, end);
            if (imm.includes(k)) for (const sp of mine) once.add(`${sp[0]}/${sp[1]}`);
          }
        }
      }
      const r = { on: specs(on), ends, once };
      memo.set(mk, r.on.length ? r : null);
      return /** @type {EnemyBuffs | null} */ (memo.get(mk));
    },
    /**
     * 2026-10-21: `bundle`/`name` once on `view` at the prefab's own `_spawnLocation` — a buff's end (fxstatus.js `end`).
     * @param {View} view
     * @param {string} bundle
     * @param {string} name
     * @param {View} [src]
     */
    statusOnce(view, bundle, name, src = view) {
      if (!index?.bundles?.[bundle]?.includes(name) || q() === 'low' || failed) return;
      statusTrace(src, name, (n) => {
        if (trace) trace({ kind: 'statusEnd', names: [n], by: ownerOf(view) ?? null, at: null });
        if (dry) dryFollow(bundle, n, ownerOf(view) ?? null, ownerOf(view) ?? null);
      });
      playOnce(view, bundle, name, src);
    },
    /**
     * The extracted effect `name` (a data key: tplPrefab) once on `view`, as statusOnce: a prep piece's 特质 effect (fxtrait.js).
     * @param {View} view
     * @param {string} name
     */
    templateOnce(view, name) {
      const r = tplPrefab(name);
      if (r) this.statusOnce(view, r[0], r[1]);
    },
    /**
     * 2026-10-21: a battle unit's Spine clip event (render/app.js ctx.spineEvent): OnDeactivateEffect / OnActivateEffect
     * pause / unpause its effects' PauseEffectIfSpineEvent (`Entity.Event` ON_DEACTIVATE_EFFECT_EVENT 38 / ON_ACTIVATE 37 →
     * `_OnPauseEffect` / `_OnPlayEffect`; `invert` swaps them).
     * @param {unknown} id
     * @param {string | null} name
     */
    spineEvent(id, name) {
      const off = name === 'OnDeactivateEffect';
      if (id == null || (!off && name !== 'OnActivateEffect')) return;
      for (const l of live) {
        if (l.owner !== id || !l.inst.pausers?.length) continue;
        for (const pz of /** @type {Pauser[]} */ (l.inst.pausers)) if (pz.k === 'pauseSpine') { pz.on = pz.rec.invert ? !off : off; ownPause(l, pz, true); }
        setPaused(l);
      }
    },
    /**
     * local patch (⑤): loop `bundle`/`name` on `view` as its status `key` (once per key) at `frac` of its height.
     * 2026-10-23: `once` — an IMMEDIATELY buff's effect (fxstatus.js ONCE_OF): the client's buff ends as it starts and
     * finishes the effect (Effect.FinishMe), so it is finished at once and gone its `_delayToFinish` later, never looped.
     * @param {View} view
     * @param {string} bundle
     * @param {string} name
     * @param {string} key
     * @param {number | 'own'} [frac] a share of its height, or 'own' (its owner's)
     * @param {number | null} [hold]
     * @param {boolean} [under]
     * @param {boolean} [once]
     * @param {boolean} [kept]
     * @param {View} [src]
     */
    statusOn(view, bundle, name, key, frac = 0, hold = null, under = false, once = false, kept = false, src = view) {
      const on = view._fxStatusOn || (view._fxStatusOn = new Set());
      if (on.has(key)) return;
      on.add(key);
      if (ebuffs.size) eholdToStatus(ownerOf(view), name);
      // 2026-12-10 (docs/rules/render.md 「적 프리팹 모드의 클립 — 액젓 추천자·수둔 닌자」): the status of a client buff whose
      // effect its enemy's cast has just played as the cast's own (eskillFx — the kit added it after the cast's 'enemySkill')
      // is that one buff: its effect is the status's from now, the cast's goes at once (one still loading is not drawn: addLive)
      // — while the cast lasts (its end, a held one's `until`), at least 1 s from its start [ASSUMED·자료 없음: the client has
      // one buff, so no such window; ours matches the sim's two events of it, 1 s being well past the ticks a kit takes to add
      // the status after its 'enemySkill' — the value is ours]
      const rec = /** @type {ESkillRec | undefined} */ (view._fxESkill);
      if (rec?.own?.has(key) && clockS <= (rec.hold ? rec.until ?? Infinity : Math.max(rec.t + 1, rec.castEnd ?? -Infinity)) + FIXED_FRAME_S
        && statusHeldFx(view).has(key)) {
        rec.own.delete(key);
        const id = ownerOf(view);
        for (const l of live) if (l.ownBuff === key && l.owner === id) l.inst.stop(true);
        if (trace) trace({ kind: 'eskillBuffOff', names: [name], by: id ?? null, at: null });   // tests: the cast's copy ended
      }
      statusTrace(src, name, (n) => {
        if (trace) trace({ kind: 'status', names: [n], by: ownerOf(view) ?? null, at: null, ...(once ? { once: true } : null), ...(RELIC_BUNDLES.has(bundle) ? { pinned: true } : null) }); // tests: the status prefab on `view`
        if (dry) dryFollow(bundle, n, ownerOf(view) ?? null, frac === 'own' ? ownerOf(view) ?? null : null);
      });
      playStatus(view, bundle, name, key, frac, hold, under, once, kept, src);   // (`kept`: not started again when it ends by itself, fxmap.js readySpecs)
    },
    /**
     * local patch (⑤): end the status effect `key` on `view`; `now` (render/fxstatus.js): as the client finishes a buff's
     * effect (Entity.OnBuffFinish → RemoveBuffEffect → Effect.FinishMe) — emission stops and the
     * effect is removed its prefab's `_delayToFinish` later (ParticleEffect.get_delayToRecycle; def.finish),
     * at once when that is 0 (buff_stun) — instead of its particles living out their lifetimes.
     * local patch (maintainer report 2026-10-08: the stun marks stacked over a re-stunned enemy): an ended effect never
     * restarts (`again` was still set — the stopped one, done, saw the status on again and started a copy beside the new
     * one, one more per re-stun); buff_stun's mark is one 10 s particle, which hung over the head beside the next stun's.
     * @param {View} view
     * @param {string} key
     * @param {boolean} [now]
     */
    statusOff(view, key, now = false) {
      if (!view._fxStatusOn?.delete(key)) return;
      const id = ownerOf(view);
      for (const l of live) {
        if (l.status !== key || l.owner !== id) continue;
        l.again = null;
        // 2026-10-11 (docs/rules/ui.md ⑤): `now` = the client's Effect.FinishMe — its first system stops (2026-10-23:
        // FxInstance.finish, not every system), the effect goes its prefab's `_delayToFinish` later (def.finish,
        // fx_extract.py); none / 0: at once
        const fin = now ? Number(l.inst.def?.finish) : 0;
        if (fin > 0) { l.inst.finish(); l.finishAt = clockS + fin; } else l.inst.stop(now);
      }
    },
    /**
     * `bundle`/`name` on the board point `at` ({ x, y, z }, followed every frame: the caller moves it), over the units,
     * until its handle's stop() — the Final Assault prep's route preview cursor (render/fxroute.js, LOCAL-PATCH.md
     * 「보스 경로 미리보기」). Resolves { stop(now), alive() } — alive() false once a clear() or the instance cap dropped it —
     * or null when it cannot play (not extracted, quality low, no WebP).
     * @param {string} bundle
     * @param {string} name
     * @param {Pt | null | undefined} at
     */
    async playFree(bundle, name, at) {
      if (!at || !index?.bundles?.[bundle]?.includes(name) || q() === 'low' || failed || !(await ensure())) return null;
      const def = await lib.load(bundle, name);
      if (!mod || !def) return null;
      const inst = new mod.fxp.FxInstance(def, { quality: q() });
      inst.object.position.set(at.x, at.y, at.z || 0);
      addLive(inst, { view: at, owner: null, buff: true, keep: true }, layers.over);
      trimLive();
      return { stop: (now = false) => inst.stop(now), alive: () => live.some((l) => l.inst === inst) };
    },
    /**
     * 2026-10-18: 战场#06's 沙尘暴 over the battle (render/app.js enterBattle: m.field `storm`, `mounds` the active 土石结构
     * { r, c, z }), until the next clear(). The storm device's sand_storm[camera_effect] (ON_BUFF_START, SwitchDirection on
     * its direction) wears screen_desert_<from>_to_<to>_empty, a wrapper (`_effects`) of the looping
     * screen_desert_<from>_to_<to> (`_spawnLocation` 12 CAMERA): played here on the camera, which it follows (update) —
     * [ASSUMED] the camera's position and turn, as Unity parents it, and on while the storm blows over any half; and the
     * mounds the wind reaches wear their sand marks (stormMarks).
     */
    /**
     * 2026-11-12 (docs/rules/fx.md 「규정 액티브 전략의 표식·칸 이펙트」): the prep's tile effects of 规程's tile 指令 —
     * [{ bundle, name, x, y, z }] on the floor (render/fxband.js bandTileFx: 溃心领域's map_v079_dikuai02 on its marked
     * tile), each held until a list without it or the next clear(); one per prefab and tile. Static floor meshes under
     * the units, pinned (never ended by the caps). false while the effect index has not loaded (call again), else true.
     * 2026-12-22: the prep's own tile effects too (render/fxprep.js); an entry with an `id` is one effect that moves with
     * its tile, not a new one per tile.
     * @param {readonly { bundle: string, name: string, x: number, y: number, z?: number, id?: string }[] | null | undefined} list
     */
    setBandTiles(list) {
      const want = new Map();
      for (const t of Array.isArray(list) ? list : []) {
        const x = Number(t?.x), y = Number(t?.y);
        if (!t || typeof t.bundle !== 'string' || typeof t.name !== 'string' || !Number.isFinite(x) || !Number.isFinite(y)) continue;
        want.set(`${t.bundle}/${t.name}@${t.id ?? `${x},${y}`}`, { bundle: t.bundle, name: t.name, x, y, z: Number(t.z) || 0 });
      }
      for (const [k, rec] of bandTiles) {
        const to = want.get(k);
        if (to) Object.assign(rec.at, { x: to.x, y: to.y, z: to.z });   // (the live loop follows `at`)
        if (to && !(rec.l && !live.includes(rec.l))) continue;   // (kept unless a cap or a lost context dropped it)
        rec.off = true;
        if (rec.l) { rec.l.keep = false; rec.l.inst.stop(true); }
        bandTiles.delete(k);
      }
      if (failed) return true;
      if (!index && want.size) return false;
      for (const [k, t] of want) {
        if (bandTiles.has(k) || !index?.bundles?.[t.bundle]?.includes(t.name)) continue;
        /** @type {{ l: LiveEntry | null, off: boolean, at: { x: number, y: number, z: number } }} */
        const rec = { l: null, off: false, at: { x: t.x, y: t.y, z: t.z } };
        bandTiles.set(k, rec);
        spawn(t.bundle, t.name, rec.at, { owner: null, buff: true, keep: true, pinned: true, until: Infinity, tag: 'bandTile' }, { over: false })
          .then((l) => { if (!l) { if (bandTiles.get(k) === rec) bandTiles.delete(k); return; } if (rec.off) { l.keep = false; l.inst.stop(true); } else rec.l = l; });
      }
      return true;
    },
    /**
     * 2026-12-22: `bundle`/`name` once on the board point `at`, on the floor layer, for its own length (render/fxprep.js: a
     * newly gained piece's slot). Nothing while the effects cannot play.
     * @param {string} bundle @param {string} name @param {{ x: number, y: number, z: number }} at
     */
    playOnTile(bundle, name, at) {
      if (failed || !index) return;
      spawn(bundle, name, { x: at.x, y: at.y, z: at.z }, { owner: null, buff: false, tag: 'prepTile' }, { over: false });
    },
    /**
     * `bundle`/`name` once on unit `owner`'s battle HUD at the place `at` (followed; not drawn while it is off), for the
     * client's BattleController.CreateEffectOn with a HUD transform: at speed 1 on the battle clock. Ends with its owner.
     * @param {string} bundle @param {string} name @param {HudSpot} at @param {unknown} owner
     */
    async playHud(bundle, name, at, owner) {
      if (failed || q() === 'low' || !index?.bundles?.[bundle]?.includes(name)) return;
      if (trace) trace({ kind: 'hud', names: [name], by: owner, at: owner });
      const scene = stormGen;
      if (dry || !(await ensure())) return;
      const def = await lib.load(bundle, name);
      if (!mod || !def || scene !== stormGen) return;
      addLive(new mod.fxp.FxInstance(def, { quality: q(), floor: null }), { view: null, owner, onCaster: true, hud: at, until: clockS + (def.duration || 3) + 0.5 }, layers.hud);
      trimLive();
    },
    /**
     * 2026-11-16: the 流沙 tiles a battle already laid when the view entered it (m.field `sand`: [[x, y]] — Battle.fieldMeta),
     * after enterBattle's clear(); the ones laid later come as 'zone' fx. See sandFloors.
     * @param {unknown} list m.field `sand`
     */
    setSargonSand(list) {
      for (const t of Array.isArray(list) ? list : []) if (Array.isArray(t)) addSand(t[0], t[1]);
      stepSand();
    },
    /**
     * 2026-11-26: the tile-binding global buffs' tiles a battle already has when the view enters it (m.field `tileBind`:
     * [{ key, by, tiles: [[x, y]] }] — Battle.fieldMeta), after enterBattle's clear(); the ones added later come as 'tileBind'
     * fx. See bindTiles.
     * @param {unknown} list m.field `tileBind`
     */
    setTileBinds(list) {
      for (const t of Array.isArray(list) ? list : []) addBindTiles(t?.by, t?.key, t?.tiles);
      stepBindTiles();
    },
    /**
     * 2026-11-12: the stage's tile effects ([{ bundle, name, x, y }] — stageTileFx of the stage on the board; [] none), held
     * until a list without them, laid again after a clear() — see stageTiles.
     * @param {readonly TileFx[] | null | undefined} list
     */
    setStageTiles(list) {
      const want = new Map();
      for (const t of Array.isArray(list) ? list : []) {
        const x = Number(t?.x), y = Number(t?.y);
        if (!t || typeof t.bundle !== 'string' || typeof t.name !== 'string' || !Number.isInteger(x) || !Number.isInteger(y)) continue;
        const turn = Array.isArray(t.turn) && t.turn.length === 4 ? t.turn : null;
        want.set(`${t.bundle}/${t.name}@${x},${y}`, { bundle: t.bundle, name: t.name, x, y, turn, device: !!t.device });
      }
      for (const [k, rec] of stageTiles) {
        if (want.has(k)) continue;
        rec.off = true;
        if (rec.l) { rec.l.keep = false; rec.l.inst.stop(true); }
        stageTiles.delete(k);
      }
      for (const [k, t] of want) if (!stageTiles.has(k)) stageTiles.set(k, { t, l: null, off: false, loading: false, none: false });
    },
    /**
     * 2026-11-11: the camera effects of the level on the board (names; [] none) — see stageCams.
     * @param {readonly unknown[] | null | undefined} names
     */
    setStageCamera(names) {
      stageCams.clear();
      for (const n of Array.isArray(names) ? names : []) if (typeof n === 'string' && n) stageCams.add(n);
    },
    /**
     * 2026-11-12: the 盐坨子炮 of the field shown ([{ r, c, z, dir, far, every }] — render/app.js layCannons: stageCannons
     * of the stage; [] none), laid as the phase starts (stepCannons), until the next clear(). `rest`: the rest phase's —
     * no battle signals them, they shoot by themselves (docs/rules/fx.md 「규정 대포 「염괴포」」 정비 중).
     * @param {readonly { r: number, c: number, z?: number, dir: string, far?: { x: number, y: number } | null, every?: number }[] | null | undefined} list
     * @param {{ rest?: boolean }} [opts]
     */
    setCannons(list, { rest = false } = {}) {
      for (const k of cannons.values()) cannonCarry(k, false);
      cannons.clear();
      for (const d of Array.isArray(list) ? list : []) {
        const r = Number(d?.r), c = Number(d?.c);
        if (!Number.isInteger(r) || !Number.isInteger(c)) continue;
        cannons.set(`${c},${r}`, { r, c, z: Number(d.z) || 0, dir: isDir(d.dir) ? d.dir : 'DOWN', pax: null, paxOn: false, laid: false, t0: clockS, idle: [], dead: false,
          far: d.far && Number.isFinite(d.far.x) && Number.isFinite(d.far.y) ? { x: d.far.x, y: d.far.y } : null, every: Math.max(1, Number(d.every) || 1), rest: !!rest, next: clockS + Math.max(1, Number(d.every) || 1), lands: [] });
      }
    },
    /**
     * Seconds until the rest phase's 盐坨子炮 on tile (row, col) shoots next (stepCannons: its own clock); null when no
     * such cannon is laid, it is a battle's (the sim fires it) or the layer draws no cannon effects (it never shoots).
     * @param {number} row @param {number} col
     */
    cannonCountdown(row, col) {
      const k = cannons.get(`${col},${row}`);
      return k && k.rest && k.far && !k.dead && cannonOn() ? Math.max(0, k.next - clockS) : null;
    },
    /**
     * @param {{ c0: number, c1: number, dir: string }[] | null | undefined} storm
     * @param {{ r: number, c: number, z: number }[]} mounds
     */
    async setStorm(storm, mounds) {
      const gen = stormGen;
      if (!Array.isArray(storm) || !storm.length || q() === 'low' || failed || !(dry || await ensure()) || gen !== stormGen) return;
      const dir = storm[0].dir;
      // pinned: never ended by the caps
      /**
       * @param {string} bundle
       * @param {string} name
       * @param {Pt} at
       * @param {Partial<LiveEntry> | null} extra
       * @param {readonly number[] | null} [turn]
       */
      const play = (bundle, name, at, extra, turn = null) => boardFx(gen, bundle, name, at, { buff: true, keep: true, pinned: true, ...extra }, turn);
      const jobs = [];
      if (STORM_SCREEN[dir]) jobs.push(play('screen', STORM_SCREEN[dir], { x: 0, y: 0, z: 0 }, { camera: true }));
      for (const m of stormMarks(storm, mounds)) jobs.push(play('map', m.name, { x: m.c, y: m.r, z: m.z }, null, MOUND_SP0_TURN));
      await Promise.all(jobs);
    },
    /**
     * 2026-11-04 (official client): the 土石结构 strengthened as the battle starts (render/app.js enterBattle: the stage's
     * active mounds whose 风沙掩体 starts with full SP — level 2 on 战场#06, sim.md 「战场#06(上半) 沙尘暴 · 土石结构」). Its
     * strengthening buff mound_s_1[strengthened] (sktok_mound `_buffs`, overrideEffectKey) plays S_desert_wall_02_start once
     * at SpecialPoint0 (`_spawnLocation` 8) with the point's turn, as the sand marks: the effect's wall meshes have no turn
     * of their own and stand only under it (the permanent mound_s_1[mesh_effect] wall, whose mesh turns itself, is baked
     * into the device model). Until the next clear().
     * @param {{ r: number, c: number, z: number }[] | null | undefined} mounds
     */
    async strengthenMounds(mounds) {
      const gen = stormGen;
      if (!Array.isArray(mounds) || !mounds.length || q() === 'low' || failed || !(dry || await ensure()) || gen !== stormGen) return;
      await Promise.all(mounds.map((m) => boardFx(gen, 's', 'S_desert_wall_02_start', { x: m.c, y: m.r, z: m.z }, { buff: false }, MOUND_SP0_TURN)));
    },
    /**
     * 2026-10-10: whether an enemy's death is drawn here with its official dead effect (edeathFx) — render/app.js then skips
     * render/fx.js's procedural death puff (the client plays only the dead effect: `DeadState._PlayAnimation`).
     */
    // 2026-10-11: operators / tokens too (allyDeathFx); 2026-10-15: an enemy-side token bound with no dead effect (子代) owns
    // its death too — the client shows nothing, so no procedural puff either
    /** @param {View | null | undefined} v */
    ownsDeath(v) {
      // a `Trap` token with no dead effect (modes.json `dead` ''): nothing where it falls, no puff either
      if (v?.info?.side !== 'enemy') return !!(v && (opDead.has(ownerOf(v)) || bindOf(v)?.dead === ''));
      if (!eOn(v)) return false;
      const d = edeadOf(v);
      return d ? !!efx(d) : true;
    },
    /**
     * Whether a 'fx' event is drawn here with its official effect (render/fx.js then skips its 2D stand-in).
     * @param {object} e
     */
    ownsFx(e) { return ownFx.has(e); },
    /**
     * 2026-10-10: a unit's attack swing starts, `windup` game seconds before its strike ('atk') — the cast
     * effects of ON_CAST_START. onEvent already does this for the sim's 'swing' state event; for a caller with its own.
     * @param {View | null | undefined} view
     * @param {unknown} windup
     * @param {string | null} [kind]
     */
    onSwing(view, windup, kind) { if (view && index && q() !== 'low') swingFx(view, Number(windup) || 0, lastViews || new Map(), kind); },
    /**
     * A battle event render/app.js handled (the views map resolves unit ids).
     * @param {Ev} e
     * @param {Views} views
     */
    onEvent(e, views) {
      lastViews = views;
      if (Array.isArray(e)) {
        if (e[0] === 'die') { gone.add(e[1]); onField.delete(e[1]); disappeared.delete(e[1]); }
        else if (e[0] === 'hide') { if (e[2]) disappeared.add(e[1]); else disappeared.delete(e[1]); }
        else if (e[0] === 'leak') disappeared.delete(e[1]);
        else if (e[0] === 'deploy') { gone.delete(e[1]); opDead.delete(e[1]); if (e[2] !== 1) deployed.set(e[1], clockS);   // (e[2] 1: a flight's landing, no deploy effect)
          if (onField.has(e[1])) moved.add(e[1]); else { onField.add(e[1]); moved.delete(e[1]); }
          const v = views?.get?.(e[1]); if (v) { v._fxCast = null; if (e[3] === 'back') v._fxReturn = true; } } // 2026-10-11: its deploy effect (flushDeploys); 2026-11-04: a 【返回】 (the sim's deploy key 'back': returnMode)
        else if (e[0] === 'spawn') { gone.delete(/** @type {Rec} */ (e[1])?.id ?? e[1]); disappeared.delete(/** @type {Rec} */ (e[1])?.id ?? e[1]); if (/** @type {Rec} */ (e[1])?.side === 'enemy' && /** @type {Rec} */ (e[1]).id != null) eborn.set(/** @type {Rec} */ (e[1]).id, clockS); } // 2026-10-10: its start effect (flushEnemyBirths)
        else if (e[0] === 'fx' && e[1] === 'summon' && e[4]) gone.delete(e[4].id);
        // 2026-12-16: the prefab mode whose shot record a summon's attack flies (the sim's 'atk' 10th field, ai.js tokenShotMode:
        // 打字机's Default[D] / S3 / S3[D]), and the ability it is of (5th field: 蕾缪安 S2's Aim) — fx/projectiles.js viewShot reads it for this shot, at any quality
        else if (e[0] === 'atk' && !CHAIN_KINDS.has(/** @type {string} */ (e[3]))) { const v = views?.get?.(e[1]); if (v) { v._fxShotMode = typeof e[9] === 'string' ? e[9] : null; v._fxShotSig = typeof e[4] === 'string' ? e[4] : null; } }
        // local patch: a stone spawned (its 'summon' fx of the same moment, if any, takes it off — stoneFx)
        if (e[0] === 'spawn' && e[1] && (/** @type {Rec} */ (e[1]).defId === STONE || /** @type {Rec} */ (e[1]).spine === STONE)) stoneBirth.add(/** @type {Rec} */ (e[1]).id);
      }
      // 2026-10-10: 萨米的意志's 冰凌 tile by tile (official or the staggered stand-in — at quality 'low' too)
      if (Array.isArray(e) && e[0] === 'fx' && e[1] === 'column' && e[4]?.r0 != null) { ecolumnFx(e, views); return; }
      // 2026-11-16: 萨尔贡 6's 流沙 — recorded at any quality and before the index (its stand-in is drawn from the records)
      if (Array.isArray(e) && e[0] === 'fx' && e[1] === 'zone' && e[4]?.kind === 'sargonSand') { ownFx.add(e); sargonSandFx(e); return; }
      // 2026-11-26: a tile-binding global buff's tiles (“邪魔的利刃”'s 【国度】) — recorded at any quality and before the index
      if (Array.isArray(e) && e[0] === 'fx' && e[1] === 'tileBind') { ownFx.add(e); addBindTiles(e[4]?.by, e[4]?.key, e[4]?.tiles); stepBindTiles(); return; }
      if (!index || q() === 'low' || !Array.isArray(e)) return;
      if (e[0] === 'atk' && !CHAIN_KINDS.has(/** @type {string} */ (e[3]))) countSkip(views.get(e[1]));
      switch (e[0]) {
        case 'skill': {
          const v = /** @type {View} */ (views.get(e[1]));   // (isOp tests it)
          // 2026-10-10: an enemy's skill naming its ability (['skill', id, on, prefabKey] — the sim sends fx 'enemySkill' today)
          if (v?.info?.side === 'enemy' || v?.info?.walks) { const k = typeof e[3] === 'string' ? e[3] : e[4]?.prefabKey; if (k) eskillFx(v, k, { on: !!e[2], loop: true }); return; }
          if (erec(v)) { if (!e[2]) endBreath(v); return; }   // 2026-10-23: 炎佑's channel ends (ebreathFx)
          if (!isOp(v) || !bundleOf(v)) return;
          if (e[2] && e[3] !== 'flag') v._fxSkillByEvent = true; // local patch: skillByFlag leaves it alone
          // (the flag's start ends with it: left on, the next 'skill' on read as already started and drew nothing)
          if (!e[2] && e[3] !== 'flag') { v._fxSkillOffT = clockS; v._fxSkillFlag = false; }
          if (e[2] && v._fxSkillFlag && e[3] !== 'flag') { v._fxSkillFlag = false; return; } // already started from its flag (skillByFlag)
          // 2026-10-10: the mode switch detaches the old mode's abilities (ON_DETACHED ends their loop cast
          // effects) and attaches the new one's
          endCast(v); dropHeld(v);
          if (!e[2]) skillCastOff(v, e[4]);
          v._fxShot = e[2] ? { t: null } : null; // 2026-10-16: its shot, not taken yet (takeShot)
          if (e[2]) {
            v._fxSkillOn = true;
            v._fxMarked = null;   // local patch: the targets its marks sit on (pendingHit)
            // (2026-11-03) the cast's variant may pick another of its modes (fxmap.js VARIANT_MODES: 薇薇安娜 S3's second cast on)
            const vid = v.info.spine || v.info.defId;
            v._fxSub = typeof e[3] === 'string' ? VARIANT_MODES[vid]?.[skillIdx(v)]?.[e[3]] ?? null : null;
            // (2026-11-06) or the way it faces as it starts (fxmap.js FACE_DOWN_MODES; the clips' spine.js _facesDown('face'))
            if (!v._fxSub && v.face?.dir4 === 'DOWN') v._fxSub = FACE_DOWN_MODES[vid]?.[skillIdx(v)] ?? null;
            v._fxCastVariant = typeof e[3] === 'string' && e[3] !== 'flag' ? e[3] : null;
            // local patch: the activation's effects (activation(): name mapping + the skill's own, minus the attacks' / targets')
            const { start, loops } = activation(v);
            skillCastFx(v, isStepCast(vid, skillIdx(v)) ? [] : start, e[4]);   // (a later step's: kitFx 'swordStorm')
            if (loops.length) play(v, 'skillBuff', skillIdx(v), { buff: true, names: loops });
            expect(v, skillTargets(v));   // local patch: its damage this tick (德克萨斯 S2)
            channelFx(v, Array.isArray(e[4]) ? Number(e[4][0]) || 0 : 0);
          }
          // local patch (maintainer 2026-10-07: the buffs / range stayed ~1 s after the skill): its loops end with it, at once
          // (and the marks it left on its targets: 戴菲恩 S3's hit_1)
          else {
            const flags = v._fxSkillFlags?.size ? new Set(v._fxSkillFlags) : null;   // (묶음 S8: SKILL_EDGE `if`)
            v._fxEndMode = { at: clockS, m: unitModeOf(v) };   // (2026-11-16) a death in the same moment reads it (unitModeOf)
            const close = Array.isArray(e[4]) ? extracted(v, skillBind(v)?.close) : [];   // the channel its group closes on starts
            if (close.length) { const at = Number(/** @type {unknown[]} */ (/** @type {unknown} */ (e[4]))[0]) || 0; skillCastFx(v, close, [at, at, 1]); }
            v._fxSkillOn = false; v._fxSub = null; v._fxChannelAt = null; channels.delete(v); v._fxSkillFlags?.clear(); endWolves(v.id ?? v.info.id); stopBuffs(v.id ?? v.info.id, true); skillEnd(v, flags);
            for (const l of elines.values()) if (l.skill && l.owner === (v.id ?? v.info.id)) l.until = Math.min(l.until, clockS);   // a plan's `life: 'skill'` lines
          }
          droneIdle(v);   // 2026-10-16: the drones of the mode now
          defaultModeFx(v);   // 2026-10-21: the Default mode's own effects, off while a skill switched her mode
          { const rec = bindOf(v)?.charge?.byMode ? charges.get(ownerOf(v)) : null; if (rec) chargeSync(v, rec); }   // 2026-11-16: the new mode's charge ability attaches
          return;
        }
        // a cast that waited for its projectiles (linkcast.js): they are gone, its end clip plays `rest` s more (0: it was cut)
        case 'endScale': { const v = views.get(e[1]); if (v?._fxSkillCast?.open === 1) endSkillCast(v, Number(e[2]) ? Number(e[3]) || 0 : 0); return; }
        // a skill ability's hit after its cast (server/sim/skills.js castHit): the damage of this moment is its targets'
        case 'castHit': {
          const v = views.get(e[1]);
          if (!v || !bundleOf(v)) return;
          const sk = skillBind(v);
          // 'end' (锏 S3's EndAttack): its hit effects go on the targets it names as it fires, dodged or not (its UberEffectEmitter
          // `_hitEffects`: AbilityStandard.OnCastOnTarget runs the behaviours after the damage either way); its damage stays claimed
          if (e[2] === 'end') {
            const b = bundleOf(v);
            for (const tid of Array.isArray(e[3]) ? e[3] : []) {
              const tgt = views.get(tid);
              if (tgt && b) for (const n of extracted(v, sk?.end?.hit)) spawn(b.bundle, n, tgt, { owner: null, buff: false }, { hook: v });
            }
            pending.push({ src: v, names: [], buff: false, t: clockS });
            return;
          }
          // (a row all a kit's own moment plays still claims the damage, no attack hit on it: 체르니 S2's FinalAttack)
          if (!skillTargets(v).length && extracted(v, sk?.target).length) pending.push({ src: v, names: [], buff: false, t: clockS });
          else expect(v, skillTargets(v));
          return;
        }
        case 'atk': {
          if (CHAIN_KINDS.has(/** @type {string} */ (e[3]))) { chainHop(e, views); return; } // 2026-10-16: a bounce is no attack of its "source"
          const src = /** @type {View} */ (views.get(e[1]));   // (efoe / isOp test it)
          // 2026-10-10: an enemy's attack — its strike's cast effects, its shot's official trail, its hit to come
          if (efoe(src)) {
            if (!eOn(src)) return;
            // the ability's strike (inPlaceOfAttack); a cast that is the swing (`swing`) leaves its damage to that damage's moments
            // (a swing cast cut before its strike — a stun — leaves the next attack to itself: 3 s)
            if (src._fxESkill?.inPlace && !(src._fxESkill.swing && clockS - src._fxESkill.t > 3)) { src._fxESkill.inPlace = false; if (src._fxESkill.swing) src._fxESkill.t = -99; return; }
            if (ABILITY_SHOT_ATKS.has(/** @type {string} */ (e[3]))) {   // 2026-11-12: its ability's shot (破城者's missiles), drawn at its burst
              for (const [sk, k] of Object.entries(SPELL_SHOTS[src.info?.defId] || {})) if (k === e[3]) espellOn(src, sk);
              return;
            }
            const tgt = views.get(e[2]);
            const p = estrikeFx(src, e[3], tgt || null);
            if (tgt && p?.part) {
              lastAtk.set(tgt.id ?? tgt.info?.id, { src, t: clockS, mode: p.mode, epart: p.part });
              etrailShot(e, src, tgt, p.part);
            }
            return;
          }
          if (isPack(src)) { packAtk(src, views.get(e[2])); return; } // 2026-10-16: 伺夜's wolf pack
          if (!isOp(src) || !bundleOf(src)) return;
          skillByFlag(src, views); // local patch
          const tgt = views.get(e[2]);
          // 丰川祥子: her note (the 'oblvnsNote' born event of this attack) replaces render/fx.js's arrow
          // `spot`: no target left, its projectile flies to where the target stood (atkSpot)
          const spot = /** @type {View | null} */ (/** @type {unknown} */ (tgt ? null : atkSpot(e)));
          if ((tgt || spot) && fxBundleOf(src.info.spine || src.info.defId) === 'oblvns' && notesOn(src)) noteAtks.add(e);
          // a later spell of the cast that struck last is the same attack, also once the skill it spent is off (灵知 S1's second shot)
          const spell = Number.isInteger(e[7]) ? /** @type {number} */ (e[7]) : 0, first = spell > 0 ? src._fxSpell0 : null;
          const now = first ? first.now : modeNow(src); // local patch: the mode this attack belongs to (its bound cast / hit effects)
          const shot = first ? first.shot : now === -1 && takeShot(src); // 2026-10-16: a mode-less skill's own shot
          if (!spell) src._fxSpell0 = { now, shot };
          const mode = shot ? now : attackModeOf(src, now); // 2026-11-16: otherwise the Default mode's attack
          if (shot && tgt) src._fxShotAim = { tgt, t: clockS }; // 2026-11-16: where its reach effects stand (zoneFx shotAimOf)
          const sig = typeof e[4] === 'string' && e[4] ? e[4] : null; // 2026-10-21: a talent's own attack ('T.1': modePart)
          if (tgt) lastAtk.set(tgt.id ?? tgt.info?.id, { src, t: clockS, mode, kind: e[3], shot, combat: !!src._fxCombat, sig });
          // 2026-11-16: a kit plan's skillFlag 'shellReach' held as it fires — its 'shellReach' plan at the hit (shellReachFx)
          if (tgt && src._fxSkillFlags?.has('shellReach')) lastAtk.get(tgt.id ?? tgt.info?.id).reach = true;
          // 2026-11-16: the reach effects the shell it fires now makes on the ground where it lands (shellGround, attackHit)
          const ground = shellGround(src, tgt, /** @type {string} */ (e[3]));
          if (ground) lastAtk.get(/** @type {View} */ (tgt).id ?? /** @type {View} */ (tgt).info?.id).ground = ground;
          if (tgt) {
            ownAtk.set(`${src.id ?? src.info?.id}:${tgt.id ?? tgt.info?.id}`, lastAtk.get(tgt.id ?? tgt.info?.id));
            if (ownAtk.size > 512) for (const [k, x] of ownAtk) if (clockS - x.t > 2.5) ownAtk.delete(k);
          }
          // (its `sig` too: 褐果 S2's 'Second' heal shot hits with chnut_skill_02_hit_02 — modePart)
          if (tgt && tgt.info?.side !== 'enemy') healAtk.set(tgt.id ?? tgt.info?.id, { src, t: clockS, mode, kind: e[3], shot, sig }); // healHit
          if (tgt) aimed.set(`${src.id ?? src.info?.id}:${tgt.id ?? tgt.info?.id}`, { t: clockS, mode }); // the chain it may start (chainHop)
          if (aimed.size > 256) for (const [k, x] of aimed) if (clockS - x.t > 2.5) aimed.delete(k);
          if (!noteAtks.has(e)) trailShot(e, src, tgt ?? spot, mode, shot); // local patch: its projectile's official trail
          // local patch: the mode's own cast effects (a skill's on each of its attacks) — since 2026-10-10 on the attack's own
          // clock: those of ON_CAST_START already started at its 'swing', the strike's (ON_SPELL_ON) now (strikeFx); the
          // throttle (ATTACK_GAP_S) skips them (beginCast)
          strikeFx(src, mode, /** @type {string} */ (e[3]), tgt, sig, spell);
          const rec = tgt ? lastAtk.get(tgt.id ?? tgt.info?.id) : null;
          if (rec) rec.cast = src._fxCast;   // the cast whose later strikes are its later spells (spellFx)
          shotHitFx(src, mode, /** @type {string} */ (e[3]), tgt);   // 2026-10-31: the hits that start at the shot
          reachFx(src, /** @type {View} */ (tgt), /** @type {string} */ (e[3]), tgt && lastAtk.get(tgt.id ?? tgt.info?.id));   // 2026-11-01: a shell's ground reach effects where it lands
          if (spot) reachFx(src, spot, /** @type {string} */ (e[3]), { src, t: clockS, mode, kind: /** @type {string} */ (e[3]), shot, combat: false, sig, ground: shellGround(src, spot, /** @type {string} */ (e[3])) ?? undefined });
          svashBird(src, tgt);   // 2026-10-21: 凛御银灰 S3's eagle
          chargeRelease(src);    // 2026-10-21: a 秘术师's stored energies leave with it
          droneShot(src, tgt, mode, lockByFx(src) ? 'free' : null);   // 2026-10-16: its drones (2026-10-21: the locks by 'drone')
          if (tgt) shotStartFx(src, tgt, mode, shot);
          return;
        }
        // (2026-10-10, official client): the sim's swing start ['swing', unit, windup, kind] — an attack's
        // ON_CAST_START cast effects (swingFx). Every state event reaches onEvent, so render/app.js needs no call of its own.
        case 'swing': {
          const src = views.get(e[1]);
          if (efoe(src)) { if (eOn(src) && !/** @type {View} */ (src)._fxESkill?.inPlace) eswingFx(/** @type {View} */ (src), Number(e[2]) || 0, e[3], typeof e[5] === 'number' ? views.get(e[5]) || null : null); return; }
          if (src) src._fxCombat = Number(e[6]) === 1;   // 2026-10-21: at an enemy it blocks (combatEffects, altGroup)
          // (2026-10-21) the 9th field: a talent ability cast in place of the attack; the 6th: its target, when it turns to it; the 8th: a first attack (1 / 2, 2026-11-17: beginCast)
          if (src) swingFx(src, Number(e[2]) || 0, views, /** @type {string | null | undefined} */ (e[3]), typeof e[8] === 'string' && e[8] ? e[8] : null, typeof e[5] === 'number' ? e[5] : null, e[7] === 1 || e[7] === 2);
          if (src) chargeSwing(src);   // 2026-11-06: 维伊's held energies as a real attack starts
          return;
        }
        // 2026-12-09: a hit whose damage was cancelled at its target (dodge, 无敌, a cancel, 限伤) or all taken by shields
        // (sim damage.js voidHitEvent: the 'dmg' fields at the same places) plays the hit effects of a 'dmg' — the official
        // AbilityStandard.OnCastOnTarget runs its behaviours (`_hitEffects`) after the damage without looking at the result,
        // a projectile's EffectBehaviour.OnHitTarget too; it claims a skill's waiting moment (pendingHit) as a 'dmg' does
        case 'voidHit':
        case 'dmg': {
          const tid = e[1];
          // 2026-10-10: the attacker, the 6th field of the sim's damage event (null: 无来源 damage / an older sim)
          const by = e.length >= 6 && e[5] != null ? e[5] : null;
          if (Array.isArray(e[8])) hitMoments(e[8], tid, by, views);   // 2026-10-24 (묶음 S3): its kit effect moments
          if (stoneHit(tid, views)) return; // a 望 stone blast's hit effect
          if (pendingHit(tid, views, by)) return; // local patch: a skill's damage without an attack
          if (by != null && dblasts.size && dblastHit(tid, by, views)) return;   // 2026-11-11: a 轰击者 shell's blast
          let a = lastAtk.get(tid);
          if (a && by != null && ownerOf(a.src) !== by) a = null; // another unit's damage: not that attack's hit
          if (!a && by != null) a = ownAtk.get(`${by}:${tid}`) ?? null; // its own attack, replaced on lastAtk by another unit's
          // an attack with per-strike hits keeps its record for its strikes of the same tick (strikeGroups); a DoT tick is none
          // (2026-10-16: the sim's 8th field numbers them; one without — a talent's extra hit — is no strike; a numbered one
          // after the last is a later strike even on a later tick — a 轰击术师's aftershocks 0.15 s apart)
          const strike = Number.isInteger(e[7]) ? /** @type {number} */ (e[7]) : null;
          const later = !!a && a.hitT != null && strike != null && strike > (a.n ?? -1) && clockS - a.t <= 2.5;
          if (a && a.hitT != null && !later && (a.hitT !== clockS || e[6] === 1 || (e.length >= 8 && e[7] == null))) { if (a.hitT !== clockS) { if (lastAtk.get(tid) === a) lastAtk.delete(tid); ownAtk.delete(`${by}:${tid}`); } a = null; }
          // an enemy ability's hit (2026-10-10); (2026-11-26) else a hit of an area of it still standing (ezoneHit)
          if (!a || clockS - a.t > 2.5) { if (by != null && !eskillHit(tid, by, views)) ezoneHit(tid, by, views); return; }
          const tgt = views.get(tid);
          if (!tgt) return;
          if (a.epart) { // 2026-10-10: an enemy attack's hit effects
            const key = `${ownerOf(a.src)}:${tid}`;
            if (clockS - (lastHit.get(key) ?? -9) < HIT_GAP_S) return;
            lastHit.set(key, clockS);
            lastAtk.delete(tid);
            ehitFx(a.src, a.epart, tgt);
            elineFx(a.src, a.epart, tgt); // 2026-10-10: the line of the buff it puts on the target (CreateLineEffect)
            return;
          }
          if (/** @type {number} */ (strike) > 0 && a.cast) {   // 2026-11-17: a later spell of its cast (spellFx), and its shot's hits on this target again
            spellFx(a.src, a.cast, a.mode, a.kind, a.sig ?? null, /** @type {number} */ (strike));
            if (a.cast === a.src._fxCast && !a.cast.skip && /** @type {number} */ (strike) > (a.spellHit ?? 0)) { a.spellHit = strike; shotHitFx(a.src, a.mode, a.kind, tgt); }
          }
          if (a.reach) { a.reach = false; shellReachFx(a, tgt, views); }   // 2026-11-16: once per shot, on the unit it was fired at
          if (fxBundleOf(a.src.info?.spine || a.src.info?.defId) === 'oblvns' && notesOn(a.src)) return;   // her notes hit on their own
          attackHit(a, tgt, tid, lastAtk, strike);
          return;
        }
        // 2026-10-16: a heal shot reaching its ally — the healer's mode hit effects on it (healHit); 2026-10-24 (묶음 S3): its
        // kit effect moments (5th field)
        case 'heal': healHit(e, views); if (Array.isArray(e[4])) hitMoments(e[4], e[1], e[3] ?? null, views); return;
        case 'fx': { // a kit's moving effect: 赤刃明霄陈 S3 剑气 (kits/ops/op-chen3.js) carries her official trail along its path
          if (e[4]?.id != null && e[4].src == null) {
            const tv = views.get(e[4].id);
            if (e[1] === 'teleport' && e[4].back) { if (tv) tv._fxReturn = true; }   // (the 【返回】: flushDeploys, returnMode)
            else followSubMode(tv, /** @type {string} */ (e[1]));
          }
          if (e[1] === 'palsy' && e[4]?.id != null) { // 2026-10-11: 麻痹 cut its cast; 2026-10-31: its official effect, no 2D mark
            const v = views.get(e[4].id);
            if (v) cutCast(v);
            if (palsyFx(e, views)) { ownFx.add(e); return; }
          }
          if (e[1] === 'copy' && e[4]?.id != null) copyMode(views.get(e[4].id), e[4], views);   // 2026-11-07: 缪尔赛思's 流形
          if (e[1] === 'tokenMode' && e[4]?.id != null) copyMode(views.get(e[4].id), { mode: e[4].mode, by: e[4].src }, views);
          if (e[1] === 'channel' && e[4]?.id != null) castChannel(views.get(e[4].id), e[4]);
          // 蕾缪安 S2's aim is over, shot or cut: her Aim cast's loops end (lemuen_skill_02_start_01, `_endEvent` ON_SPELL_END)
          if (e[1] === 'lemuenAim' && e[4]?.id != null && !Number(e[4].on)) { const v = views.get(e[4].id); if (v?._fxCast?.sig === 'Aim') endCast(v); }
          // 2026-11-14: its split copy is born in its origin's mode (mlyss_wtrman_range[mark] → mlyss_wtrman_switch_range)
          if (e[1] === 'split' && e[4]?.id != null && views.get(e[4].src)?._fxTmode) copyMode(views.get(e[4].id), { mode: /** @type {View} */ (views.get(e[4].src))._fxTmode, by: e[4].by }, views);
          // 2026-12-08: when it stands out of Recharge (its skill buff, summonFx)
          if (e[1] === 'split' && e[4]?.id != null) manifoldStands(views.get(e[4].id), e[4], MANIFOLD_BORN_TRIGGER + MANIFOLD_SWITCH, views);
          if (e[1] === 'manifoldUp' && e[4]?.id != null) manifoldStands(views.get(e[4].id), e[4], MANIFOLD_SWITCH, views);
          if (stoneFx(e, views)) return;
          if (e[1] === 'caperBoomerang2' && e[4]) { caperSecond(e, views); return; } // 2026-10-10: 跃跃 S2's second boomerang
          if ((e[1] === 'bounce' || e[1] === 'boomerangAhead') && e[4]?.id != null && boomerangOn(e, views)) { ownFx.add(e); return; }   // 2026-12-09: 娜仁图亚 S1 / S2
          // 2026-10-10: an enemy content skill's official projectile (eshotFx), and no stand-in beam for a shot drawn so
          if (e[1] === 'enemyShot' && e[4]) { eshotFx(e[4], views); return; }
          if (e[1] === 'shotSlow' && e[4]) { shotSlowFx(e[4]); return; }
          // 2026-10-31: 刺胄之弹's flight — its boss skill's projectile trail rides the shell (then the cast's effects below)
          if (e[1] === 'shell' && e[4]?.caster != null && e[4].id != null && typeof e[4].ability === 'string' && eshellRide(e, views)) ownFx.add(e);
          if (e[1] === 'phase' && e[4]?.id != null && 'form' in e[4]) {
            formHeldEnd(e[4], views);   // 2026-11-12: 暴走食人花's digest
            if (formSwitchOnly(e[4], views)) ownFx.add(e);   // 2026-11-12: a known form's switch, no puff
          }
          // 2026-12-10: a husk's (逐火 ember, 再生: server archetypes.js husk) own fx too — clips and its own effects draw it
          if (e[1] !== 'phase' && e[4]?.id != null && HUSK_FORMS.has(/** @type {string} */ (e[4].form)) && formSwitchOnly(e[4], views)) ownFx.add(e);
          // 2026-12-07: 吉兆飞鳞's 'phase' { buff, on }; any fx { buff, ev } (喷气人's 'telegraph' takeoff, 'phase' landing)
          if ((e[1] === 'phase' || e[4]?.ev != null) && e[4]?.id != null && typeof e[4].buff === 'string' && ebuffSwitch(e[4], views)) ownFx.add(e);
          if (acBossFx(e, views)) { ownFx.add(e); return; }   // 2026-11-10: 假想敌：茧 / 鳍 (规程)
          if (SOUL_KINDS.has(/** @type {string} */ (e[1])) && e[4]?.id != null) { if (soulFx(e, views)) ownFx.add(e); return; }   // 2026-11-12: 魂灵法骸 / 魂灵残迹
          // 2026-11-11: an enemy's summon (fx 'summon' { id: its parent, key }) whose summoned enemy has an extracted
          // `_startEffect` — that child's birth effect is the official one (flushEnemyBirths, on its 'spawn'): no stand-in
          // puff at the parent (萨卡兹子裔's 重生造物 enemy_dzoms_born_01 …)
          if (e[1] === 'summon' && typeof e[4]?.key === 'string' && esummonBorn(e, views)) { ownFx.add(e); return; }
          // 2026-11-11: 萨卡兹子裔轰击者's shell lying where it landed, then its blast (规程)
          if ((e[1] === 'telegraph' || e[1] === 'explode') && e[4]?.kind === 'dthrowShell') {
            if (e[1] === 'telegraph' ? dshellFx(e, views) : dshellBlast(e)) ownFx.add(e);
            return;
          }
          // 2026-11-26: an enemy ability's tile area — its own effects, no stand-in tile flash (etileWarn)
          if (e[1] === 'telegraph' && e[4]?.tiles && e[4].id != null && TILE_WARN_SKILLS[/** @type {string} */ (e[4].kind)]) {
            if (etileWarn(e, views)) ownFx.add(e);
            return;
          }
          // … and its blast after the cast (fx 'explode' { kind, caster }: 쇠퇴한 기사's arrow blast, '제국의 갑옷''s pulses — no
          // `ability`; 부패한 기사's hammer comes inside its cast with it, the ability path below): the ability's own effects show
          // it (its hits' range effects, the buff on its target), no stand-in blast or tile flash when the enemy binds it
          if (e[1] === 'explode' && e[4]?.caster != null && e[4].ability == null && TILE_WARN_SKILLS[/** @type {string} */ (e[4].kind)]) {
            const shot = TILE_AREA_SHOTS[/** @type {string} */ (e[4].kind)] ? tileShots.get(e[4].caster) : null;
            if (shot) dblasts.set(e[4].caster, { t: clockS, rec: shot });   // its damage of this tick: the projectile's hit effects
            if (shot || etilePart(views.get(e[4].caster), e[4].kind)) ownFx.add(e);
            return;
          }
          // 2026-11-11: 冰原卫法者's projectile appearing where it fell, then its strike; the bombs and shells of 规程's CRITIC
          // enemies bursting where they touched (eprojTelegraph, eshotBlast)
          if (e[4]?.id != null && typeof e[4].ability === 'string' && e[4].caster == null
            && (e[1] === 'telegraph' ? eprojTelegraph(e, views) : e[1] === 'explode' && dshellBlast(e))) { ownFx.add(e); return; }
          if (e[1] === 'explode' && e[4]?.id != null && SHOT_BLASTS.has(/** @type {string} */ (e[4].kind))) { if (eshotBlast(e, views)) ownFx.add(e); return; }
          if ((e[1] === 'telegraph' || e[1] === 'explode') && e[4]?.caster != null && STUCK_SHOTS[/** @type {string} */ (e[4].kind)]) { if (estuckFx(e, views)) ownFx.add(e); return; }   // 2026-11-14: W's C4
          if (e[1] === 'link' && e[4]?.kind === 'faithLink') { if (efaithFx(e, views)) ownFx.add(e); return; }   // 2026-11-14: 假想敌：铳's chains
          if (e[1] === 'link' && e[4]?.kind === 'acfncaLaser') { if (eboxLineFx(e, views)) ownFx.add(e); return; }   // 2026-12-14: 冲击之械's 【威光冲击】
          // 2026-11-12: 规程 m10's 盐坨子炮 (cannonFx, cannonBlast)
          if (e[1] === 'cannon') { if (cannonFx(e)) ownFx.add(e); return; }
          if (e[1] === 'explode' && e[4]?.kind === 'cnnonShell') { if (cannonBlast(e, views)) ownFx.add(e); return; }
          // 2026-11-11: 残党乐团鼓手's aoeAttack — its buff enemy_ltndru[AOE]'s AOEDamage creates no effect (`_createEffect`
          // false, no `_hitEffectKey`): the ability's cast effects (its wave, enemy_ltndru_attack_ap_start_02) are the blast
          // 2026-11-12: a skill's strike the sim sends as its blast (SPELL_BLASTS) — the strike's cast effects now, no stand-in
          if (e[1] === 'explode' && e[4]?.id != null && typeof e[4].ability === 'string' && SPELL_BLASTS[/** @type {string} */ (views.get(e[4].id)?.info?.defId)]?.[e[4].ability] === e[4].kind) {
            if (espellBlast(e, views)) ownFx.add(e);
            return;
          }
          if (e[1] === 'explode' && e[4]?.id != null && CAST_BLASTS.has(/** @type {string} */ (e[4].kind)) && typeof e[4].ability === 'string') {
            const v = views.get(e[4].id), part = eOn(v) ? eskillPart(/** @type {View} */ (v), e[4].ability) : null;
            if (part && (part.cast || []).some(efx)) ownFx.add(e);
            return;
          }
          // 2026-10-31: an enemy ability's area (【污染秽蚀】, 毒雾, 刺胄之弹's landing) or death burst — its projectile's
          // effects, else the stand-in zone / ring (not the ability's cast below)
          if ((e[1] === 'zone' || e[1] === 'explode') && e[4]?.id != null && e[4].caster == null && typeof e[4].ability === 'string') { if (eprojAreaFx(e, views)) ownFx.add(e); return; }
          // 2026-11-14: an enemy channel's stand-in beams while its link line shows (elassoStart); a cut ends that line
          if (e[1] === 'beam' && LASSO_BEAMS.has(/** @type {string} */ (e[4]?.kind))) {
            const v = /** @type {View} */ (views.get(/** @type {FxRec} */ (e[4]).from ?? /** @type {FxRec} */ (e[4]).id));   // (elassoOn tests it)
            if (elassoOn(v) || (v && elassoDue.has(ownerOf(v)))) { if (/** @type {FxRec} */ (e[4]).kind === 'deathEyeEnd') elassoEnd(v); ownFx.add(e); return; }
          }
          if (e[1] === 'beam' && e[4] && SHOT_BEAMS[/** @type {string} */ (e[4].kind)]) {
            const o = /** @type {FxRec} */ (e[4]), from = views.get(o.from ?? o.id);
            const pr = from && views.get(o.to) ? eshotDrawable(views.get(o.caster) || from, /** @type {string} */ (SHOT_BEAMS[/** @type {string} */ (o.kind)])) : null;
            if (pr && !pr.link && efx(Array.isArray(pr.trail) ? pr.trail[0] : null)) { ownFx.add(e); return; } // its trail flies instead
          }
          if (e[1] === 'teleport' && e[4]?.id != null && typeof e[4].ability === 'string' && eblinkFx(e, views)) { ownFx.add(e); return; }   // 2026-11-12: 聆风猎手
          if (e[1] === 'enemySkillReady' && e[4]?.id != null) { if (ereadyFx(e[4], views)) ownFx.add(e); return; }   // 2026-11-12: a skill's ready mark
          if (e[1] === 'passengers' && e[4]?.id != null) { if (epaxFx(e[4], views)) ownFx.add(e); return; }   // 2026-11-26: “越长尘”'s passenger mark
          // 2026-10-10: an enemy's skill / special action naming its ability (fx 'enemySkill' and the fx of its cast) — that ability's official
          // effects, and no procedural stand-in for it (standInOff's kinds) when the enemy binds it
          if (e[4] && typeof e[4] === 'object') {
            const o = /** @type {FxRec} */ (e[4]), k = fxAbility(o);
            const v = k ? views.get(o.caster ?? o.id ?? o.src ?? o.by) : null;
            if (v?.info?.side === 'enemy' || v?.info?.walks) {   // (2026-11-11: a walking ally's ability too)
              // 2026-10-15: a held skill's end ('enemySkillEnd' { id, ability } after an 'enemySkill' with `hold`)
              if (e[1] === 'enemySkillEnd') { eskillFx(v, /** @type {string} */ (k), { on: false }); elassoEnd(v); return; }
              // 2026-11-12: a skill whose buff effect lasts with its form (FORM_HELD_SKILLS) — held to that form's end
              if (e[1] === 'enemySkill' && FORM_HELD_SKILLS[/** @type {string} */ (v.info?.defId)]?.[/** @type {string} */ (k)]) { eskillFx(v, /** @type {string} */ (k), { loop: true, cap: ESKILL_HOLD_CAP }); return; }
              const tgt = o.target ?? o.tgt ?? o.to, tv = tgt != null ? views.get(tgt) || null : null;
              // 2026-11-26: every unit the cast is on (`tgts`: 假想敌：械's SommonSquad, the main one first) — its cast-target effects
              const tvs = Array.isArray(o.tgts) ? o.tgts.map((t) => views.get(t) || null) : [tv];
              // 2026-11-14: a channel the sim gives a length (`dur`: content/enemies.js chanView, a kit's own channel) is held
              // that long or to its 'enemySkillEnd' (its ON_CAST_END effects, its hits' effects), and its link projectile's
              // line shows; (2026-11-15) a `hold` one to that end (at most ESKILL_HOLD_CAP)
              const chan = e[1] === 'enemySkill' && Number(o.dur) > 0 ? Number(o.dur) : 0;
              const held = e[1] === 'enemySkill' && (!!o.hold || chan > 0);
              // (2026-11-26) the line leaves with its projectile (elinkLead: 死亡之眼's 0.6 s), not as the cast starts — unless the
              // cast ends, the enemy falls or casts again before that
              if (held) {
                const part = eskillPart(v, /** @type {string} */ (k)), lead = elinkLead(v, /** @type {string} */ (k)), hf = chan || ESKILL_HOLD_CAP;
                if (lead > 0 && lead < hf) {
                  const id = ownerOf(v), tok = {};
                  elassoEnd(v);
                  elassoDue.set(id, tok);
                  castsDelayed.push({ t: clockS + lead, run: () => {
                    if (elassoDue.get(id) !== tok) return;
                    elassoDue.delete(id);
                    if (v.alive !== false && !v.remove) elassoStart(v, part, tv, hf - lead);
                  } });
                } else elassoStart(v, part, tv, hf);
              }
              // (2026-11-26) the cast's other fx ('explode' of 腐败骑士's hammer …) are no new cast (`start`)
              const start = e[1] === 'enemySkill';
              // (2026-11-27) and when its spell and its end come (content/enemies.js castView): the cast effects of those moments
              const spell = start && Number(o.spell) > 0 ? Number(o.spell) : null, len = start && Number(o.len) > 0 ? Number(o.len) : null;
              if (eskillFx(v, /** @type {string} */ (k), { target: tv, targets: tvs, hold: held, holdFor: chan || ESKILL_HOLD_CAP, start, swing: start && !!o.swing, spell, len }) && STAND_IN.has(fxSpec(e[1], o).a)) ownFx.add(e);
              return;
            }
          }
          // 2026-10-10: a skill projectile's reach effects; 2026-10-14: 歌蕾蒂娅 S3's tornado (kit fx 'tornado', its projectile's
          // reach effects glady_skill_03_range / _02 — the 2D zone stood in for them); 2026-10-16: 异客 S3's storm (kit fx
          // 'storm', projectile_chr_pasngr_s3's pasngr_skill_03_range) and its strikes (chainFx)
          // (2026-10-21) and the moment's other official effects (render/fx/kitofficial.js: 歌蕾蒂娅 S3's mark on her target)
          if ((e[1] === 'zone' || e[1] === 'tornado' || e[1] === 'storm') && zoneFx(e, views)) { officialKitFx(e, views); return; }
          if (e[1] === 'lightning' && chainFx(e, views)) return;
          if (e[1] === 'oblvnsNote' && e[4]) { noteFx(e, views); return; }
          // (2026-11-07) a form that moves a held mode (丰川祥子 S2's timbre): that mode's buffs now
          if (e[1] === 'spGain' && e[4] && 'form' in e[4]) { const v = views.get(e[4].id); if (v && heldOf(v, e[4].form) > 0) defaultModeFx(v, false, e[4].form); }
          if (e[1] === 'parry' && e[4]) { parryFx(/** @type {ParryEv} */ (e), views); return; }
          if (e[1] === 'kitHit' && e[4]?.k === 'judge:barrier') judgeShield(e[4], views);
          if (e[1] === 'kitHit' && EKIT_HIT_FX[/** @type {string} */ (e[4]?.k)]) { if (ekitHitFx(/** @type {FxRec} */ (e[4]), views)) ownFx.add(e); return; }
          if (e[1] === 'shieldBreak' && e[4] && brokeOwn.delete(e[4].id)) { ownFx.add(e); return; } // 2026-10-23: its official break drew it (parryFx)
          // 2026-10-31: 巨大的丑东西's self-destruct — its rebirth ability bomb[reborning] draws the official range and blast
          // from the fake death (erebornAbility, ON_CAST_START): not the stand-in ring and blast as well
          if ((e[1] === 'telegraph' || e[1] === 'explode') && e[4]?.kind === 'mechBomb' && rebornAbDrawn(views.get(e[4].id))) { ownFx.add(e); return; }
          if (e[1] === 'expose' && weakLimitOn()) { ownFx.add(e); return; }
          if (e[1] === 'burst' && e[4]?.element) { if (burstFx(e, views)) ownFx.add(e); return; }
          // (2026-10-24, 묶음 S8) and the marks on their targets (render/fx/kitofficial.js)
          if (e[1] === 'whitw2Drones' && e[4]) { wolfFx(e); officialKitFx(e, views); return; }
          if (e[1] === 'buffProgress' && e[4]) { buffProgress(e[4]); ownFx.add(e); return; }
          // 2026-10-16: 伺夜's wolf pack (its count, its gift)
          if (['summon', 'revive', 'wolfShadow', 'wolfShadowLost', 'wolfCount', 'wolfTacEnd', 'wolfSwitch', 'buff'].includes(/** @type {string} */ (e[1])) && packEvent(e, views)) ownFx.add(e);
          // 2026-10-16: 荒芜拉普兰德's 头狼 stage (stage 3: one more drone — droneIdle)
          if (e[1] === 'talent' && e[4]?.name === 'alpha') { const v = views.get(e[4].id); if (v) { v._fxAlpha = Number(e[4].stage) || 0; droneIdle(v); } }
          if (e[1] === 'mysticStore' && e[4] && chargeStore(e, views)) { ownFx.add(e); return; } // 2026-10-21: a 秘术师's stored energy
          if (e[1] === 'mysticHeld' && e[4]) { chargeCounts(e, views, false); ownFx.add(e); return; } // 2026-11-16: 黑键's held ones
          if (skillShotFx(e, views)) return; // 2026-10-21: 流星 S2's arrows, 崖心 S2's harpoon (a skill's own projectile)
          if (kitFx(e, views)) return; // local patch: 余 S3 wall, 蕾缪安 S3 lock / shells, 戴菲恩 S3 slashes / finisher
          if ((e[1] === 'substitute' || e[1] === 'swap' || e[1] === 'dollEnd' || e[1] === 'persona') && e[4]) dollFx(e, views); // local patch: the 替身's own effects (2026-11-12: 结城理's persona change)
          if (standInOff(e, views)) ownFx.add(e); // local patch: no old procedural stand-in for an operator with official effects
          if (e[1] === 'drone' && e[4] && lockDroneFx(e, views)) return;   // 2026-10-21: 耶拉 / 洛洛 S2's locked drones
          if (e[1] === 'droneBack' && e[4]) { droneBackFx(e, views); return; }
          if (e[1] === 'netStop' && e[4]) { harpoonStop(/** @type {FxRec} */ (e[4])); ownFx.add(e); return; }   // 2026-12-14: 歌蕾蒂娅 S3's 捕网, 乌尔比安 S1's anchor stops (planHarpoon)
          if (e[1] === 'explode' && e[4]?.skill === 'gdglow:blast' && droneBlastFx(e, views)) return;   // 2026-11-29: 澄闪 T1's blast
          // 2026-11-29: a lock drone's lock draws nothing of its own — its hide and first hit are the 'drone' that follows (澄闪)
          if (e[1] === 'droneLock' && e[4] && lockByFx(views.get(/** @type {FxRec} */ (e[4]).src)) && bundleOf(views.get(/** @type {FxRec} */ (e[4]).src))) { ownFx.add(e); return; }
          if ((e[1] === 'drone' || e[1] === 'drones') && e[4] && wolvesOn() && wolves.has(e[4].id)) {   // her wolves: no generic puff
            ownFx.add(e);
            if (e[1] === 'drone') playHitAt(WOLF.bundle, WOLF.hit, { x: Number(e[2]), y: Number(e[3]), z: WOLF.z });
            return;
          }
          if (e[1] !== 'chen3Qi' || !e[4]) return;
          const src = views.get(e[4].id);
          if (!src || !bundleOf(src) || failed) return;
          ownFx.add(e);
          const mv = movers.get(e[4].id);
          const at = { x: Number(e[2]), y: Number(e[3]), z: 0.3 };
          if (mv && mv.inst && !mv.inst.done) { mv.at.x = at.x; mv.at.y = at.y; mv.t = clockS; aimMover(mv.inst, /** @type {string} */ (e[4].dir)); return; }
          const names = effectsFor(/** @type {FxBundle} */ (bundleOf(src)).prefabs, 'skillTrail', 2);
          if (!names.length || movers.has(e[4].id)) return;
          movers.set(e[4].id, { pending: true });
          const scene = stormGen;
          (async () => {
            if (!(await ensure())) { movers.delete(/** @type {FxRec} */ (e[4]).id); return; }
            const def = await lib.load(/** @type {FxBundle} */ (bundleOf(src)).bundle, names[0]);
            if (scene !== stormGen) return;   // (its record went with its battle)
            if (!def || !mod) { movers.delete(/** @type {FxRec} */ (e[4]).id); return; }
            const inst = new mod.fxp.FxInstance(def, { quality: q() });   // turned by aimMover, not mirrored
            aimMover(inst, /** @type {string} */ (/** @type {FxRec} */ (e[4]).dir));
            inst.object.position.set(at.x, at.y, at.z);
            const m = { inst, at, t: clockS };
            movers.set(/** @type {FxRec} */ (e[4]).id, m);
            addLive(inst, { view: at, owner: /** @type {FxRec} */ (e[4]).id, buff: true, mover: true }, layers.over);
          })();
          return;
        }
        case 'die': {
          stopOwned(e[1]); endWolves(e[1], false); for (const l of live) if (l.on === e[1]) l.inst.stop(true); // local patch: marks on it
          // 蕾缪安 knocked out / withdrawn mid-S3: no shells follow (kit onEnd 'death'). Her skill buff lemuen_s_3 ends with her:
          // ON_OWNER_FINISH FinishManagedProjectiles interrupts the aim projectiles (`_managedBySource` 1, their beam and ring),
          // and the mark's derived buff ends as it does at her first shell (endLemMark; they are owned by their targets)
          const lm = lemMarks.get(e[1]);
          if (lm) {
            for (const s of lemMarkFx.values()) if (s.src === e[1] && !s.ended) { s.ended = true; endLemMark(s); }
            lemMarks.delete(e[1]);
            for (const mark of lm) { mark.done = true; for (const l of mark) l.inst.stop(true); }
          }
          const v = views.get(e[1]);
          if (v?.info?.side === 'enemy' && e[2] !== 'forcedExit') edeathFx(v); // 2026-10-10: its dead effect
          if (v?.info?.side === 'enemy') edeadKeep(e[1], v); // 2026-12-16: its view, for a death talent's burst after it is gone (eprojAreaFx)
          else if (v) allyDeathFx(v, dieIsDeath(e)); // 2026-10-11: an operator's / token's dead effect
          unitEndFx(e[1], v); // 2026-10-21: a kit plan's end effect where it stood (圣聆初雪's thawing tile)
          charges.delete(e[1]); // (its held charge effects: stopOwned above)
          linkAxes.delete(e[1]); // 望's stone: a stone that comes back links anew
          for (const k of ebuffs.keys()) if (k.startsWith(`${e[1]}:`)) ebuffs.delete(k);
          return;
        }
        case 'leak': stopOwned(e[1]); return; // 2026-10-10: an enemy that got through — its auras end
        case 'tplfx': tplFx(e, views); return; // 2026-10-11: a 卫戍协议 template effect
        default:
      }
    },

    /**
     * @param {number} dt
     * @param {Camera} cam
     * @param {{ width: number, height: number }} vp
     */
    update(dt, cam, vp) {
      camRef = cam; // local patch: status effects' heights (playStatus)
      // local patch: the battle clock (gaps, ends) — the official effects use scaled time. Every frame, a held one too: the
      // events between two drawn frames keep their own tick (the 'dmg' of a blast's tick, the births of one tick)
      clockS += dt * gameRate();
      if (!dry) {
        const t = frameGate(dt, level(), cam, vp);
        // a held frame costs nothing: the means decay as on a frame without effects, so the perf HUD reads per frame
        if (t == null) { perf.updateMs *= 0.9; perf.renderMs *= 0.9; return; }
        dt = t;
      }
      perfFrames++;
      if (mod && q() === 'low') teardown();   // (quality 'low' applies at once)
      // before the returns below: a channel's start waits on the clock with no effect live yet
      if (channels.size) stepChannels();
      if (stackInts.size) stepStackInts();
      stepTrails(dt * gameRate());
      stepCasts(); // delayed first-attack cast effects
      stepZones(dt * gameRate()); // moving projectile reach effects
      if (lastViews && index) for (const v of lastViews.values()) if (isOp(v) && (v._fxSkillOn || ((/** @type {number} */ (v.flags) | 0) & UF.SKILL)) && bundleOf(v)) skillByFlag(v, lastViews);
      stepNotes(dt, lastViews);   // the notes fly on while their trails load
      stepWolves(dt);
      flushStoneBirths(lastViews);
      flushEnemyBirths(lastViews); stepEnemies(lastViews); // the enemies' born effects, modes, skill clips
      stepStageTiles(); // the stage's tile effects (setStageTiles)
      if (sandFloors.length) stepSand(); // 萨尔贡 6's 流沙 floors / stand-ins (sandFloors)
      if (bindTiles.size) stepBindTiles(); // the tile-binding global buffs' tiles (bindTiles)
      stepCannons(); // 规程 m10's 盐坨子炮 (setCannons)
      if (lastViews && (soulBalls.size || soulLines.size)) stepSouls(lastViews, dt * gameRate()); // 魂灵法骸's fireballs
      if (lastViews && boxLines.size) stepBoxLines(lastViews); // 冲击之械's 【威光冲击】 box
      if (index) flushDeploys(lastViews); // the operators' / tokens' deploy effects
      if (index) stepTokenAuras(lastViews); // the summons' skill auras
      if (index) stepBountyMarks(lastViews); // the 悬赏 mark over a bounty enemy's head
      stepLines(); // buff line effects follow their units
      if (bbSwitches.length) stepSwitchBB(); // SwitchableEffectByBlackboardValue
      // a frame without effects costs them nothing: the means decay (they used to stand at the last effect frame's cost)
      if (!mod || !live.length) { perf.updateMs *= 0.9; perf.renderMs *= 0.9; perf.calls = 0; }
      if (!mod) return;
      if (!live.length) { showLayers(); return; }
      const w = Math.max(1, vp.width | 0), h = Math.max(1, vp.height | 0);
      const pr = Math.min(globalThis.devicePixelRatio || 1, q() === 'medium' ? 1 : 1.5);
      for (const L of [layers.under, layers.over]) {
        if (!L.n && !layers.split.n && !(L === layers.over && layers.hud.n)) continue;
        if (L.renderer.getPixelRatio() !== pr) L.renderer.setPixelRatio(pr);
        const s = L.renderer.getSize(size);
        if (s.x !== w || s.y !== h) L.renderer.setSize(w, h, false);
      }
      // 2026-10-18: a camera effect (setStorm) stands 0.9–1.7 in front of the camera — the near plane stays before it
      const onCam = live.some((l) => l.camera);
      syncThreeCamera(cam, camera, w, h, { near: onCam ? 0.3 : Math.max(0.3, cam.dist * 0.08), far: cam.dist + 70 });
      syncOccluders(); // local patch
      const t0 = performance.now();
      for (const [id, m] of movers) {
        if (!m.inst) continue;
        // a mover the player ended (its cap) is replaced by the next 'fx' event instead of holding the slot 0.4 s
        if (m.inst.done || clockS - m.t > 0.4) { m.inst.stop(); movers.delete(id); } else if (m.inst.time > 1.5) m.inst.time = 0.4; // keep the trail running
      }
      const rate2 = gameRate(), hudK = hudPx() || 1;
      stepBackSwitches();
      for (let i = live.length - 1; i >= 0; i--) {
        const l = live[i];
        // 2026-10-18: a camera effect in the camera's frame — Unity's camera looks down +z, three's down −z: the effect's
        // Unity group (z mirrored) maps camera-local (x, y, z) to three's (x, y, −z), so the camera's own transform places it
        // [ASSUMED] scaled across the view by tan(fov / 2) / tan(20°): the client's battle camera has a 40° vertical field of
        // view (projection.js OFFICIAL.fovY) — a fitted camera's narrower one keeps the same framing (the sand along the top)
        if (l.camera) {
          l.inst.object.position.copy(camera.position); l.inst.object.quaternion.copy(camera.quaternion);
          const k = Math.tan((camera.fov * Math.PI) / 360) / TAN_CLIENT_HALF_FOV;
          l.inst.object.scale.set(k, k, 1);
        }
        else if (l.hud) { l.inst.object.position.set(l.hud.x / hudK, -l.hud.y / hudK, 0); l.inst.object.visible = l.hud.on; }
        else if (l.view && l.view.alive !== false && !l.view.remove) {
          const vz = l.view.z || 0;
          l.inst.object.position.set(l.view.x, l.view.y, vz);
          // 深水区 (docs/rules/fx.md 「심해 구역의 바닥 자르기」): what follows a body that sank is cut at its feet, not at the road
          const body = l.view.info ? l.view : l.owner != null ? lastViews?.get(l.on ?? l.owner) : null;
          l.inst.setSink(Math.min(vz, body?.z || 0, l.sinkFrom?.z || 0));
          const r = l.view.rot;   // local patch: its mount point's turn (lifted)
          if (r != null && l.inst.nodes?.[0]) l.inst.nodes[0].rotation.set(0, 0, r);
          // 2026-11-18 (official client): mirrored as its point is flipped (the skeleton's Transform y 180° facing left)
          const f = r != null ? l.view.flip : null;
          if (f && l.inst.unity) l.inst.unity.scale.x = Math.abs(l.inst.unity.scale.x) * f;
        }
        if (l.inst.turn && l.inst.def?.follow && !(l.followed && l.inst.def.follow.once)) stepFollow(l); // FollowDirection
        if (/** @type {number} */ (l.inst.def?.tileH) > 0) stepTileHeight(l, dt * rate2); // FollowTileHeight
        // local patch (maintainer 2026-10-07: 蕾缪安's beams must come straight down from the sky wherever the target stands): the
        // effect's +y turned to the camera's up — a line along it projects to a screen-vertical line at any place
        if (l.skyward) {
          SKY_Y ||= new mod.THREE.Vector3(0, 1, 0); skyUp ||= new mod.THREE.Vector3();
          l.inst.object.quaternion.setFromUnitVectors(SKY_Y, skyUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize());
        }
        if (l.fly) stepFly(l, dt, dt * rate2); // FlyToPredefinedLocation
        // 2026-10-23: an end with a recycle (`finishAt`) is the client's FinishMe — its first system only (FxInstance.finish)
        if (l.until != null && clockS > l.until && !l.stopped) { l.stopped = true; if (l.finishAt != null) l.inst.finish(); else l.inst.stop(l.tag === 'bend'); }
        // 2026-10-27 (official client): the root ParticleEffect's `_maxLifetime` (fx_extract.py `maxLife`) — `_CheckIfAlive`, started
        // by `OnEnable`, waits that many seconds of real time and finishes the effect (`FinishMe(false)`: recycled `finish` s later)
        if (l.inst.def?.maxLife != null && !l.stopped && (l.life = (l.life || 0) + dt) >= l.inst.def.maxLife) {
          l.stopped = true; l.inst.finish(); l.finishAt = clockS + (l.inst.def.finish || 0);
        }
        if (l.shotEnd != null && clockS >= l.shotEnd) { l.shotEnd = null; finishShot(l.inst, l); } // 2026-10-11: a flown main effect arrives
        if (l.finishAt != null && clockS >= l.finishAt) { l.finishAt = null; l.inst.recycle(); }
        if (l.backOf && (l.backOf.inst.stopping || !live.includes(l.backOf)) && !l.inst.stopping) l.inst.stop(); // 2026-10-10: a back copy ends with its front
        if (l.inst.pausers?.length) stepPauses(l, dt * rate2); // the client's pause / finish behaviours
        const mount = l.inst.def?.mount && l.view && typeof l.view.invalid === 'boolean';
        const tu = performance.now();   // the perf HUD's top effects (perfTop): mount, update and scale
        if (mount) stepMount(l); // FollowMountPoint's pause
        if ((!l.hidden && !l.held && !l.paused && !l.frozen) || l.inst.stopping) l.inst.update(dt * rate2 * (/** @type {number} */ (l.speed) > 0 ? /** @type {number} */ (l.speed) : 1));   // local patch: every effect on the battle clock (the notes did already: trail = speed × time); a front paused for its back copy (stepBackSwitches) waits
        if (mount && /** @type {NonNullable<FxDef['mount']>} */ (l.inst.def.mount).followScale && !/** @type {Anchor} */ (l.view).invalid) { const sc = /** @type {Anchor} */ (l.view).scale; if (sc && l.inst.nodes?.[0]) l.inst.nodes[0].scale.set(sc[0], sc[1], 1); } // 2026-10-27: `_followScale`, after the clips (LateUpdate)
        notePerf(l.inst.def?.name ?? '?', performance.now() - tu);
        if (l.inst.emitters?.length) stepEmitters(l); // RandomEmitter copies
        if (l.inst.onEmit?.length) stepOnEmit(l); // OnPlayEmitter / OnFinishEmitter
        if (ended(l) && l.status && l.again && l.unit?._fxStatusOn?.has(l.status) && l.unit.alive !== false) { const a = l.again; l.again = null; a(); } // local patch: a status loops
        // a kept effect (playAt `keep`: 望's stone activation) stays until its owner's 'die' stops it
        // 2026-10-24: a projectile's main effect stays while it flies (`flight`: its trail record) — the client finishes it when
        // the projectile stops (finishShot). One without a clip or particle system (流星 S2's arrow: a mesh and two 0.15 s
        // trails, `duration` 0) was done 0.15 s after it left and vanished mid-flight
        if (ended(l) && !(l.keep && !l.inst.stopping) && !(l.flight && trails.includes(l.flight))) { dropLive(l); live.splice(i, 1); }
      }
      showLayers();
      const t1 = performance.now();
      let calls = 0;
      // 2026-11-04: the shots 逻各斯 S3 holds pile up in the air: those of one prefab are drawn together (fxplayer.js FlightBatch)
      heldFlights.length = 0;
      for (const r of trails) if (/** @type {number} */ (r.rate) < 1 && r.inst) heldFlights.push(r.inst);
      if (heldFlights.length || flightBatch) perf.merged = (flightBatch ||= new mod.fxp.FlightBatch(layers.over.scene)).sync(heldFlights, camera);
      // 2026-11-12: a prefab laid on many tiles at once (规程's 悲惨之雨 floors, the battlefield's tile effects) is drawn once per
      // renderer (fxplayer.js TileBatch) — its copies' own meshes are back after the draws (restore)
      tileInsts.length = 0;
      for (const l of live) if (l.tiled && !l.hidden) tileInsts.push(l.inst);
      if (tileInsts.length || tileBatch) perf.tiled = (tileBatch ||= new mod.fxp.TileBatch()).sync(tileInsts, camera);
      // local patch: the split scene's back renderers after the lower canvas's own, its front ones before the upper's
      const S = layers.split, { FX_BACK, FX_FRONT } = mod.fxp;
      // the dev switch globalThis.__SP_FX_SUBMIT__: false draws through three.js as before, 'check' each pass both ways (FxSubmit.check)
      const sw = globalThis.__SP_FX_SUBMIT__;
      /**
       * @param {FxCanvas} L
       * @param {THREE.Scene} scene
       * @param {number} mask
       * @param {boolean} clear
       * @param {THREE.PerspectiveCamera | THREE.OrthographicCamera} [by]
       */
      const draw = (L, scene, mask, clear, by = camera) => {
        by.layers.set(mask);
        if (L.sub && sw !== false) calls += sw === 'check' ? L.sub.check(scene, by) : L.sub.render(scene, by, clear);
        else { L.sub?.yieldToThree(); L.renderer.autoClear = clear; L.renderer.render(scene, by); calls += L.renderer.info.render.calls; }
        keepPrograms(L);
      };
      if (layers.under.n || S.n) { draw(layers.under, layers.under.scene, 0, true); if (S.n) draw(layers.under, S.scene, FX_BACK, false); }
      if (layers.over.n || S.n) {
        // (2026-10-28, mobile perf) the split scene's second draw keeps the world matrices its first one (just above)
        // computed: nothing moves between the two, and three.js recomputed every node's matrix again
        if (S.n) { S.scene.matrixWorldAutoUpdate = false; try { draw(layers.over, S.scene, FX_FRONT, true); } finally { S.scene.matrixWorldAutoUpdate = true; } }
        draw(layers.over, layers.over.scene, 0, !S.n);
      }
      if (layers.hud.n) {
        hudCam.right = w / hudK; hudCam.bottom = -h / hudK; hudCam.updateProjectionMatrix();
        draw(layers.over, layers.hud.scene, 0, !(layers.over.n || S.n), hudCam);
      }
      tileBatch?.restore();
      camera.layers.set(0);
      perf.updateMs = perf.updateMs * 0.9 + (t1 - t0) * 0.1;
      perf.renderMs = perf.renderMs * 0.9 + (performance.now() - t1) * 0.1;
      perf.calls = calls;
    },

    /**
     * 2026-10-27: make the layer during prep and link the effect shader's other variants (ensure links the first), one link
     * every WARM_GAP_MS — a battle froze 0.14–0.18 s at the first effect of each (a skinned mesh, a one-sided mesh), and at
     * its first effect of all when the layer was made there. Firefox links one at a time on its WebGL thread: spaced, and
     * with no effect waiting for them, nothing waits.
     */
    prewarm() {
      if (warmTimer || destroyed) return;
      if (failed && !noWebp && tries < MAX_TRIES) failed = false;   // 2026-10-28: the next prep tries a failed load again
      const step = () => {
        warmTimer = 0;
        const n = variants ? variants.length * 2 : 0;
        if (!mod || !variants || !layers.under) return;
        if (warmNext >= n + 2) {
          // load study C: then FxSubmit's own programs (fxsubmit.js warm), one link a step too — from the sources just linked
          for (const L of [layers.under, layers.over]) {
            if (!L.sub?.warm()) continue;
            L.renderer.getContext().flush();
            warmTimer = setTimeout(step, WARM_GAP_MS);
            return;
          }
          return;
        }
        const L = warmNext % 2 ? layers.over : layers.under;
        // 2026-10-28: then the occluders' depth-only material (makeOccluders): the first effect on the 3D board linked it in battle
        try {
          L.sub?.yieldToThree();
          if (warmNext < n) L.renderer.compile(variants[warmNext >> 1], camera);
          else if (occ) L.renderer.compile(occ.meshes[0], camera, L.scene);
          L.renderer.getContext().flush(); keepPrograms(L);
        } catch (err) { console.warn('[fx] shader precompile failed', err); return; }
        warmNext++;
        warmTimer = setTimeout(step, WARM_GAP_MS);
      };
      warmTimer = setTimeout(() => { ensure().then((ok) => { if (ok) step(); else warmTimer = 0; }, () => { warmTimer = 0; }); }, WARM_GAP_MS);
    },

    clear() {
      stormGen++;
      frameGate = fxFrameGate();   // the time a held frame kept was the last battle's
      emptyState(battleState);   // (`live` first: what the others name is dropped with it)
      // a re-entry's setSargonSand / setTileBinds / setCannons lay the field's floors, tiles and cannons again
      sandWait = false; sandMode = null;
      for (const rec of stageTiles.values()) { rec.l = null; rec.none = false; }   // 2026-11-12: the stage's tile effects (dropped with `live`; laid again next frame)
      if (mod) showLayers();
    },

    destroy() {
      destroyed = true;
      teardown();
    },

    /**
     * /debug.html: one prefab `bundle/name` of the extracted index on `at` — a unit's view (followed, facing as it does)
     * or a board point { x, y, z } — ended after its duration like play()'s one-shots; on an operator it goes under the
     * units like play()'s caster effects, on an enemy over them. Resolves false when the prefab is not extracted or the layer is off (quality low, no WebP).
     * @param {string} key
     * @param {View} at
     * @param {{ facing?: number | null }} [o]
     */
    async debugPlay(key, at, { facing = null } = {}) {
      const [bundle, name] = String(key || '').split('/');
      if (!at || !index?.bundles?.[bundle]?.includes(name) || !(await ensure())) return false;
      const def = await lib.load(bundle, name);
      if (!mod || !def) return false;
      const f = facing ?? at.visFacing ?? at.facing ?? 1;
      const onOp = at.info?.side !== 'enemy', split = onOp && splitOn(); // local patch: as play() — split at 'high'
      const inst = new mod.fxp.FxInstance(def, { quality: q(), facing: f < 0 ? -1 : 1, split, floor: at.z || 0, tilt: tiltOn(at, def) });
      inst.object.position.set(at.x, at.y, at.z || 0);
      addLive(inst, { view: at, owner: at.id ?? at.info?.id ?? null, buff: false, until: clockS + (def.duration || 3) + 0.5 }, onOp ? (split ? layers.split : layers.under) : layers.over);
      trimLive();
      return true;
    },

    /**
     * The perf HUD: the n effects whose players took the most time since the last call — { name, ms: per frame, k: instances
     * per frame } — then reset.
     */
    perfTop(n = 3) {
      const f = Math.max(1, perfFrames);
      const top = [...perfBy].sort((a, b) => b[1].ms - a[1].ms).slice(0, n).map(([name, e]) => ({ name, ms: e.ms / f, k: e.k / f }));
      perfBy.clear();
      perfFrames = 0;
      return top;
    },

    /**
     * 2026-10-30: queue the effect files of these unit views (a boss round's prep, a scouted board) and load them one at a
     * time (see PRELOAD_GAP_MS); null pauses the queue. → the keys still queued. 2026-10-31: `trailsOnly` (every other
     * prep, and a battle) queues only the units' trail prefabs and loads only those — their first shots fly the official
     * trail; a battle still leaves the rest of a boss prep's queue for later.
     * @param {readonly View[] | null} list
     * @param {{ trailsOnly?: boolean }} [o]
     */
    preload(list, { trailsOnly = false } = {}) {
      if (!list) { preOn = false; return preQueue.length; }
      if (destroyed || dry || q() === 'low' || !index) return preQueue.length;
      preTrailsOnly = trailsOnly;
      for (const v of list) if (v?.info && (!trailsOnly || modes || emodes)) preQueueUnit(v, trailsOnly);
      preOn = true;
      pumpPreload();
      return preQueue.length;
    },

    /**
     * The perf HUD (2026-10-30): the skips counted since the last call (see `skips`, waits rounded to ms), then reset —
     * plus the layer now: 'on', 'loading', 'off' (a failed load or a lost context, until the next prep), 'nowebp', 'none'
     * (not needed yet) — and the loads tried this page.
     */
    perfSkips() {
      const out = { ...skips, waitMs: Math.round(skips.waitMs), waitMax: Math.round(skips.waitMax), tries,
        layer: mod ? 'on' : noWebp ? 'nowebp' : failed ? 'off' : loading ? 'loading' : 'none' };
      for (const k of Object.keys(skips)) skips[/** @type {keyof typeof skips} */ (k)] = 0;
      return out;
    },

    /** Per-frame averages (update = the players, render = the layer's draw), the last frame's draw calls, live particles. */
    stats() {
      return {
        live: live.length, loaded: !!mod, programs: mod ? layers.under.renderer.info.programs.length + layers.over.renderer.info.programs.length : 0, // 2026-10-28: linked (prewarm)
        // 2026-10-31 (perf census): the GL copies the two layers hold (a library texture drawn on both has two) and what the
        // library keeps for the view's lifetime (textures, meshes, effect definitions; freed by destroy)
        gl: mod ? [layers.under, layers.over].reduce((a, L) => [a[0] + (L.renderer.info.memory?.textures ?? 0), a[1] + (L.renderer.info.memory?.geometries ?? 0)], [0, 0]) : null,
        lib: lib ? { tex: lib.textures.size, mesh: lib.meshes.size, defs: lib.defs.size } : null,
        updateMs: Math.round(perf.updateMs * 100) / 100, renderMs: Math.round(perf.renderMs * 100) / 100,
        calls: perf.calls, merged: perf.merged ?? 0, tiled: perf.tiled ?? 0, particles: mod ? mod.fxp.fxStats().particles : 0, notes: notes.size,
        // load study C: the passes each canvas drew itself / through three.js (and why the last went there), the dev check's counts
        submit: mod && layers.under.sub ? [layers.under, layers.over].map((L) => ({ ...(/** @type {FxSubmit} */ (L.sub)).stats, checks: /** @type {FxSubmit} */ (L.sub).checks })) : null,
        recent: recent.slice(), trails: trails.length, preload: preQueue.length, // local patch; 2026-10-30: effect files still queued (preload)
        buffs: live.filter((l) => l.buff && !l.inst.done).map((l) => l.inst.def?.name ?? '?'), // local patch: the looping effects on now
        paused: live.filter((l) => l.paused && !l.inst.done).map((l) => l.inst.def?.name ?? '?'), // 2026-10-21: held by a pause behaviour (stepPauses)
        mode0: live.filter((l) => l.tag === 'mode0' && !l.inst.done && !l.inst.stopping).map((l) => l.inst.def?.name ?? '?'), // 2026-10-21: the Default mode's (defaultModeFx)
        trailAt: trails.map((r) => (r.inst ? [+r.inst.object.position.x.toFixed(2), +r.inst.object.position.y.toFixed(2), +r.k.toFixed(2)] : [r.k])), // local patch
        trailClocks: trails.map((r) => (r.inst ? { k: r.k, moveScale: r.inst.moveScale, time: r.inst.time } : null)), // 2026-11-04: FxInstance.setMoveScale
      };
    },
  };
  return api;
}
