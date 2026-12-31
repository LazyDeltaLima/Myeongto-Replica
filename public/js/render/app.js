// render/app.js — battlefield view (DESIGN §9). PixiJS 7 (global PIXI) + pixi-spine (PIXI.spine), loaded on demand
// from /vendor when the page did not include them as classic <script> tags.
//
//   const view = await createFieldView(host, { data, assets, audio, settings, padding, hud })
//   view.setStage(stage)                        procedural tiles + devices (data/stages.json entry)
//   view.setCamera(kind, { rect, side, padding, instant, shop, sideBy, at, ms, turnMs })   'prep'|'normal'|'unite'|'boss'('hidden'); animated
//                                               — the prep cameras (own board / Final Assault half) keep the bench
//                                               and the field clear of `hud(kind, size, { shop })` = { top, bottom } px
//                                               of DOM HUD along the top / bottom edge (projection.js clearHud; user
//                                               playtest #5 item 9: the shop bar covered the bench on phones); `shop:
//                                               false` = the folded shop: the official shop-collapsed prep camera
//                                               (left_prepare / *_boss_prepare) clear of the folded shop's band (public
//                                               issue #5: folding the shop did not grow the board)
//   view.setPrep(privateState, { editable, canPlace })       hand/temp/board pieces; editable enables drag & drop; a
//                                               new board piece flashes (fx.deploy), and so does a card that just arrived in the hand or temp; a merge's elite — on the tile of
//                                               the deployed copy it replaced, or on its bench slot — gets the
//                                               promotion cue instead (render/promote.js, fx.promote)
//   view.enterBattle(fieldMeta)                 m.field { fieldId, kind, rect, stageId, units: [UnitInfo] } — each
//                                               unit through renderInfo(UnitInfo) (an enemy's `form`: a view built
//                                               mid-battle starts in the current model form); `routeCursors` (a local
//                                               battle's official route preview, render/fxroute.js createBattleCursors)
//   view.pushSnapshot(snap); view.pushEvents(ev | { ev, gt })  b.snap / b.ev wire frames as received (game time in
//                                               `gt`; a numeric `t` is accepted for raw Battle snapshots / recordings)
//                                               — 100 ms interpolation buffer; b.snap `down` keeps knocked-out
//                                               operators on the field under a redeploy ring and `elem` draws the
//                                               element gauges (user playtest #4 items 8 / 9, render/units.js); a
//                                               'die' with reason FORCED_EXIT (an operator entering 联防 knocked out,
//                                               user playtest #5 item 2) goes straight to the held pose, no burst; an
//                                               fx with a `form` (shared/protocol.js fxForm) switches the enemy's
//                                               model to that clip set (render/units.js FORMS)
//   view.setLocalFeed({ on, speed })            frames come from the local sim every frame (client-side combat):
//                                               ~2-frame buffer at the battle's game speed
//   view.debugFx(key, unitId) → Promise<bool>   local patch (/debug.html): one official effect prefab on a battle unit
//   view.highlightTiles(tiles, style)          [[r,c]] | [{row,col}]; style 'legal'|'illegal'|'range'|'rangeStand'|
//                                               'hover'|'target'|{color,fill,line,group,heal,skill}; highlightTiles(null) clears all
//                                               (`heal` / `skill`: a heal / skill range — the 3D board stripes it blue / red)
//   view.pickAt(clientX, clientY)              prep: { piece: { uid, kind, area } | null, tile: { row, col } | null } under a
//                                               client point (a DOM drag onto the field: ui/bandSkill.js)
//   view.on(name, fn) → unsubscribe ; view.off(name, fn)
//        pieceDragStart { uid, piece, from } · pieceDrop { uid, piece, from, target } · pieceDragEnd {uid, dropped}
//        pieceClick { uid, piece, button, detail, clientX, clientY } (battle units: { unitId, uid, unit, … })
//        pieceDetail (right-click / long-press) · pieceHover { uid } | { uid: null } (battle: + unitId, unit)
//        tileClick { row, col, x, y } — the ground itself was tapped and nothing stands there (GitHub issue #184:
//        a special terrain tile's own tip; the screen resolves it with gameLogic.terrainInfo)
//        tileHover { row, col, area, idx } | null (while dragging: the drop target — the tile under the pointer)
//   view.pieceScreenRect(uid) → { left, top, right, bottom, width, height, x, y } (client px: the drawn body) | null
//                               (null also until the piece is first drawn)
// Picking (user playtest #4 item 1: the ground is drawn as tiles — a press on a tile is a press on the unit standing
// there): every "which unit is under the pointer" — prep press / click / detail / drag start / hover (pieceAt), battle
// clicks and hover (battleUnitAt), the pen (penUnitAt) — is render/pick.js over the tile under the pointer (groundTile:
// raised tops first); battle enemies, which walk between tiles, by their ground position (flying ones by their drawn
// body; a huge boss also anywhere on its hit area — data/enemies.json `hitArea`, user playtest #5). A dragged piece
// drops on the tile under the pointer (render/drag.js). A dragged unit stands on that tile while it is a legal target
// (a board tile or a bench slot: drag.js dragStandTile; the official deploy drag, the owner's recording of 2026-10-09,
// PR #403's report) and is held under the pointer elsewhere — its drawn feet DRAG_HOLD_TILES below it, the pointer on
// its body; a dragged item stays in its slot, ringed, while a copy follows the pointer (units.js ItemView holdAt). An item
// dropped on a unit's tile equips that unit.
//   Direction step (ui/facingWheel.js, research 09 §1.2):
//   view.tileScreen(row, col) → { x, y, s, poly: [[x,y]×4] } (client px: tile-top centre, px per tile, corners) | null
//   view.holdPiece(uid, {row,col} | null)       keep a dropped prep piece standing on a tile while its direction is
//                                               chosen / the move is in flight (null releases; setPrep then settles it)
//   view.setPieceDir(uid, dir)                  show a prep piece facing UP|RIGHT|DOWN|LEFT (wheel preview / stored dir)
//   view.setSettings({ damageNumbers, quality: 'auto'|'high'|'medium'|'low', frameLimit: 0|30|60|120 }) ; view.resize() ; view.reframe() ; view.destroy()
//   view.isReady() → false while the first frame is held back (its textures go up behind the loading screen); then
//        emits ready (no payload) after the first frame that draws the field ("first frame" below)
//   view.park(on)  a view made ahead behind another screen (ui/fieldHost.js prewarmField; `parked` option from the start):
//        its textures go up, then it draws no frames until park(false), which starts the first-frame gate ("first frame");
//        a prep it is given (setPrep) loads its pieces' models meanwhile and is a page's first state — no drop-in, no
//        placement sound — up to the screen's own first setPrep once shown, and its first camera once shown is instant
//   view.stats() → { fps, frameMs, cpuMs, renderMs, parts, units, particles, impostor, impostorAtlas, itemModels, boardArt, … } (dev / perf)
//   view.census() → { objs, shown, tex, base, ticker, views, pen, gone, fxLive, fxNotes, fxTrails, topUnits, topFx, lodSec,
//        lodSteps, fxSkip, b3, fxGl, fxLib, spine } (perf: what the page holds; since the last call the costliest unit views
//        and effects, the seconds at each load level and its steps, why official effects did not play; the GPU memory of the
//        3D board, the effect layers and library, the spine LRU, and the 3D board's draws / kept pictures)
//
// Enemy preview pen (research 09 §2.2 / 08 §4.2, render/pen.js): in prep the next round's enemies idle in the pen
// (rows 14–18 × cols 7–13; upper-gate enemies rows 17–18, lower-gate rows 14–15; spawn-time order, ≤ 3 per tile,
// ≤ 50 figures, elites / bosses always), facing left, no bars, no simulation. Source: `setPrep(priv)` reads
// `priv.nextEnemies`; a read-only scouting board (`enterBattle({ prep: true, nextEnemies })`) shows the teammate's
// pen; `view.setPen(list | null)` sets it directly. A real battle (enterBattle without `prep`) empties it. A tap on a
// pen enemy emits pieceClick { enemyKey, preview: true, unit: { side: 'enemy', defId, enemyKey, preview: true } }.
//   view.setCamera('pen') pans to the pen in 0.25 s (configBlackBoard move_time); `view.setCamera(kind, opts)` goes
//   back (the same kind without options returns to the exact camera used before the pen).
//   The pen is shown ONLY by the pen camera (user playtest #2 item 6: the battlefield with the waiting enemies above it
//   looked wrong — after 返回战场 and in every battle): the prep, battle, 联防 and boss cameras neither build its 3D
//   area nor draw its 2D rows (`boardArea` / `bandFor`), and its figures hide (`penShown`, kept for the way back); a
//   flight to / from the pen shows both while it lasts.
// The round's leader (community report #12, owner's decision 2026-10-04; research 09 §2.2: in the official Final Assault
// prep image the boss stands on the boss field with its HP bar): a nextEnemies entry with its spawn tile `start`
// (render/prepfield.js leaderStand) stands there — idle, with its (full) HP bar, facing the player's half, a tap shows its
// details like a pen enemy — instead of in the pen, shown by the boss-field prep camera only (`leaderShown`).
// While a unit's range shows (a RANGE_GROUPS highlight: the direction wheel's 'facing', a selected unit's range), in the
// boss-field prep and in battle, a giant boss' own tiles (render/pick.js locateTiles) are striped red beside it, and
// orange-red where the two overlap (LEADER_HIT_STYLE; the client's GridRangeDrawer). Display only.
// Final Assault / Hidden Core prep (research 09 §1.2, render/prepfield.js): `view.setCamera('bossPrep', { side })`
// (or 'prep' with a boss-row rect) shows the prep pieces on the player's half of the boss field — board rows 9–12 →
// boss rows 2–5, bench 7 → 0, temp 8 → 1, side 'R' mirrored col c → 20 − c with RIGHT ↔ LEFT. Every public
// coordinate stays in BOARD space (pieceDrop targets, canPlace, highlightTiles, tileScreen, holdPiece, setPieceDir,
// stored `dir`); `view.prepField()` → { kind, side, mirror } and `tileScreen(...).mirror` tell the direction wheel
// that a screen-right swipe means board LEFT on the mirrored half. The pair partner's board stands on the other half
// (`priv.bossMate` units, already in boss-field coordinates — server/match/match/views.js bossMateView), read-only
// ('m:<uid>' views: never picked or dragged), and the lit rect is the whole boss field: both players of a pair are
// shown together, as in the battle (community report of 2026-10-06, item 51).
// Lost WebGL context of the 3D board: the 2D board takes over at once and the 3D board is rebuilt on a fresh context
// a moment later (up to 3 tries; a context lost again right away counts as a failure; `setBoardMode('2d')` stops it).
//
// Board art: the real 卫戍协议 board textures of the local client are used when installed (render/boardArt.js, crops
// from tools/crop-board-atlas.mjs); otherwise every material is procedural (same geometry, no network errors).
// 3D board (DESIGN §15): with the local art installed and WebGL2 available, the official board is a real three.js
// scene (render/board3d) on a canvas UNDER the (then transparent) Pixi canvas; the TileField keeps only highlights,
// airflow and the grid queries (tiles.setExternal). One camera (render/projection.js) drives both layers — the
// three.js PerspectiveCamera is synced from it every change. Missing art / three / WebGL2, a failed init or a lost
// context fall back to the 2D atlas board. `opts.board`: 'auto' (default) | '3d' | '2d'; `?board=2d|3d` in the URL
// overrides (dev; '3d' also accepts a slow / software GPU). stats().board3d → { on, calls, triangles, cpuMs }.
// three.js is only downloaded when the local-art manifest lists the board atlas. That manifest is awaited with the asset
// manifest (≤ 4 s; the game seeds the store with its own copies, ui/fieldHost.js seedAssets), so an enemy whose model
// only the local client has draws it (assets.js spineEntry). A manifest that arrives later (assets.js onChange) makes
// every view re-resolve its picture and model (UnitView.retryAssets), and so does showing the tab again; battle mode
// holds the Spine cache so a battle begun in a hidden tab keeps its models (holdScene; public issue #8 item 5). The
// built 3D area, the drawn 2D rows and the lit rect follow `viewKind` (a 'prep' camera on the boss rows = the Final
// Assault prep = the boss field).
// Battle device boxes (`ctx.createBox`) follow the board layer (switchableBox), so a 3D ⇄ 2D switch keeps crates.
// Crowds and clipped Spine skeletons render through the shared impostor atlas (render/impostor.js), flushed once per
// frame before the main pass.
// canPlace: `(uid, target, piece) => bool` (the game UI's form: target = {area:'board',row,col}|{area:'hand',idx})
// or `(piece, row, col, target) => bool` (functions declaring ≥ 3 parameters). Throwing ⇒ illegal.
// Piece shape (DESIGN §8.3): { uid, kind: 'chess'|'item'|'token', id, golden, tier, items: [{uid,id}], count, ownerUid }.
// `assets` may be the store from public/js/assets.js or the raw /data/assets.json manifest (it is wrapped);
// `data` is the client data store (public/js/data.js: lookup(file, id)) or plain { chess, tokens, items, enemies } maps.
//
// The helpers live in public/js/render/app/*.js and are re-exported below, so existing imports keep
// working. createFieldView stays here: it is one closure over the view's own state.

import { GEO, ANIM, FORCED_EXIT } from '../../../shared/constants.js';
import { CHAIN_KINDS } from '../../../shared/faceTurn.js';
import { equipSlotsOf as slotsOfRecord } from '../../../shared/drop.js';
import { wideHalves, widenStageData } from '../../../shared/wideField.js';
import { dieIsDeath, fxDir, fxForm, leakIsHarmful } from '../../../shared/protocol.js';
import { Camera, presetCamera, lerpCamera, flyRig, easeInOutCubic, easeOutQuart, pickTile, normRect, SIDE_BY, stageCameraConfig } from './projection.js';
import { SnapshotBuffer, frameTime } from './interp.js';
import { TileField } from './tiles.js';
import { UnitView, ItemView, DeviceView, hasForm, syncView, refreshCountTexts, hudWorld } from './units.js';
import { HOME_MARK } from './home-mark.js';
import { createInfectionMarks, createInfectionTouches } from './infectionMark.js'; // local patch: the red 「!!!」 over units on 活性源石
import { FxSystem, ensureDamageFonts } from './fx.js';
import { atkSpot } from './fx/projectiles.js';
import { createDragController, pieceTile, dragStandTile } from './drag.js';
import { urlTexture } from './url-texture.js';
import { backdropTextures, shadowTexture, refreshTierChips, refreshDownLabels, silhouetteTexture } from './textures.js';
import { TIER_COLORS, COLORS, tileTop } from './style.js';
import { loadBoardArt } from './boardArt.js';
import { ImpostorAtlas } from './impostor.js';
import { ItemModels } from './item-models.js';
import { loadBoard3d, webgl2Available } from './board3d/load.js';
import { createRetry3d } from './app/retry3d.js';
import { createWarnOnce } from './app/warn-once.js';
import { noteRender } from '../diag.js';
import { webgl2Missing } from '../gpu.js';
import { BoardScene } from './board3d/scene.js';
import { loadOfficialScene } from './board3d/official.js'; // local patch
import { unionAreas } from './board3d/layout.js';
import { layoutPen, penSignature, PEN_WORD } from './pen.js';
import { IDENTITY, bossPrepField, tilesToDisp, leaderStand } from './prepfield.js';
import { pickOnTile, pickBattle, hitTiles, locateTiles } from './pick.js';
import { promotionsOf, newElitesOf, remadeOf, placementSoundsOf, dummyTypeOf } from './promote.js';
import { createFxLayer, stageTileFx, stageCannons, CANNON_KEY } from './fxgame.js'; // local patch: official battle effects
import { syncStatusFx, statusSource } from './fxstatus.js'; // local patch: official status effects
import { ensurePixi } from './app/pixi.js';
import { uploadCheck } from './app/gl-check.js';
import { pieceDirOf, pickUnitOf } from './app/pick.js';
import { faceEvent } from './face-turn.js'; // a unit turns as its attack starts (render.md 「공격 방향」)
import { CAMERA_MS, BOARD3D_STABLE_MS, BOARD3D_RETRY_MS, PEN_CAMERA_MS, RANGE_GROUPS, LEADER_HIT_STYLE, LEADER_OVERLAP_STYLE, DRAG_HOLD_TILES, DROP_PENDING_MS } from './app/tune.js';
import { boardPreference, switchableBox, bandFor, fieldRows, boardArea, viewKind, penShown, leaderShown, soloSideStage, sidePenOf } from './app/view.js';
import { renderInfo, showsDeathFx, deviceAsEnemy } from './app/info.js';
import { resolveAssets, makeData, unitRecordOf, withTimeout, capWait, QUALITY_RES, BOARD_RES, releaseGl } from './app/host.js';
import { stripeLayers } from './board3d/tileOverlay.js';
import { createPenLabels } from './penLabels.js';
import { prewarmEpRings, giantBossOf, hudUnit } from './hud-bars.js'; // 2026-11-15: the element ring's sprites asked for ahead
import { autoQuality, autoQualityStepper, onAutoQuality } from '../auto-quality.js'; // settings 「自动」 (render.md 「자동 화면 품질」)
import { frameScale, loadLevelStepper } from './load-level.js'; // 2026-10-30: the adaptive load level's judgement (render.md 「적응 부하 단계」)
import { t } from '../../../shared/i18n.js';
import { syncGoldenFx } from './fxgolden.js'; // local patch: the prep elite glow
import { pageSkinGate } from './skin-gate.js';
import { bandMarksOf, bandMarkFxByUid, bandTileFx, syncBandMarks } from './fxband.js'; // 2026-11-12: 规程's 指令 marks in the prep
import { PREP_FX, PREP_FX_BUNDLE, placeHintTile, deckFrameOn, deckFrameCol, tempWarnTiles } from './fxprep.js'; // 2026-12-22: the prep's tile effects
import { drainTraitFx, traitFxPending } from './fxtrait.js'; // 2026-11-12: 规程's 特质 effect over a prep piece (m.trait)
import { createRouteCursors, createBattleCursors } from './fxroute.js'; // the boss route preview (LOCAL-PATCH.md 「보스 경로 미리보기」); the battle start's official one (render.md 「적 경로 미리보기」)

/**
 * @import { ViewCtx, UnitInfo } from './units.js'
 * @import { BattleEvent, SnapIn, UnitId } from './interp.js'
 * @import { CanPlace, DragSlot, DragOutside, DragPiece } from './drag.js'
 * @import { Padding, RectLike, TileRect } from './projection.js'
 * @import { PrepXf } from './prepfield.js'
 * @import { StageRec, StageDevice } from './tiles.js'
 * @import { HitArea } from './pick.js'
 * @import { Three } from './board3d/materials.js'
 * @import { BoardPack } from './board3d/load.js'
 * @import { SkinInfo } from './skin-gate.js'
 * @import { StatusView } from './fxstatus.js'
 */
/**
 * The records this file reads, by the fields it reads (the rest of each is `unknown`): a piece of m.private (hand /
 * temp / board), the m.private state setPrep takes, a stage as the board holds it, a camera request, the m.field meta
 * enterBattle takes and the battle's kept form, a world point, a prep entry (setPrep's list), the prep piece under a
 * point (pieceAt), a drag controller event, a highlight request, the mount's timer (diag.js mountTimer), the view's
 * public API (createFieldView's result).
 * @typedef {{ uid: number, kind?: string, id: string, tier?: number, golden?: boolean, ownerUid?: unknown,
 *   skin?: unknown, count?: number, items?: unknown, row?: number, col?: number, dir?: unknown, [key: string]: unknown }} PrepPiece
 * @typedef {{ charId?: string, skillIndex?: number | null, uniEquipId?: string | null, [key: string]: unknown }} DiyPick
 * @typedef {{ standIns?: unknown, diy?: Record<string, DiyPick> | null, nextEnemies?: unknown, hand?: unknown, temp?: unknown, board?: unknown,
 *   prepMapChars?: unknown, bossMate?: { units?: unknown } | null, bandSkill?: { chests?: unknown, marks?: unknown } | null,
 *   [key: string]: unknown }} PrivState
 * @typedef {StageDevice & { skill?: { skillId?: string, level: number } | null }} AppDevice
 * @typedef {StageRec & { id?: string, rows: unknown[], _wide?: number, _side?: string, soloSide?: { row0?: unknown, col0?: unknown, rows?: unknown, pen?: unknown } | null, config?: Record<string, unknown> | null, mapChars?: unknown, highlandHeight?: number | null,
 *   platformHeight?: number | null, waterPlatformHeight?: number | null, devices?: AppDevice[] }} AppStage
 * @typedef {{ boss?: unknown, enemyKey?: unknown, start?: unknown, source?: unknown, [key: string]: unknown } | null | undefined} PenItem
 * @typedef {{ rect?: RectLike | null, side?: unknown, half?: unknown, halfOffset?: number | null, shop?: unknown,
 *   fit?: unknown, sideBy?: unknown, at?: { row: number, col: number } | null, padding?: Padding | null,
 *   instant?: unknown, ms?: number, turnMs?: number, [key: string]: unknown }} CamOpts
 * @typedef {{ fieldId?: unknown, kind?: string, rect?: RectLike | null, stageId?: unknown, prep?: unknown, wide?: unknown,
 *   nextEnemies?: unknown, routeCursors?: unknown, units?: unknown, bench?: unknown, storm?: unknown, sand?: unknown,
 *   [key: string]: unknown }} FieldMetaIn
 * @typedef {{ fieldId: unknown, kind: string, rect: TileRect, stageId: unknown, prep: boolean, wide: number }} BattleMeta
 * @typedef {{ x: number, y: number, z: number }} WorldPt
 * @typedef {UnitView | ItemView | DeviceView} AppView a view of the `views` map: a unit, a hand item or a device
 * @typedef {Map<unknown, StatusView>} StatusViews the `views` map as fxstatus.js reads it: a unit view's status fields
 *   (its `charge` is set from the constructor: tsc sees it as possibly unset); a hand item or a device has no `flags`,
 *   which syncStatusFx skips
 * @typedef {{ [key: string]: unknown }} FxExtra a b.ev fx's extra record (`e[4]`)
 * @typedef {[kind: 'fx', fx: unknown, x: unknown, y: unknown, extra: FxExtra, ...rest: unknown[]]} FxEv
 * @typedef {[kind: 'spawn' | 'deploy' | 'swing' | 'atk' | 'dmg' | 'heal' | 'blk' | 'num' | 'text' | 'skill' | 'leak' | 'status' | 'layer'
 *   | 'bounty' | 'endScale', a: unknown, b: unknown, c: unknown, d: unknown, ...rest: unknown[]]} UnitEv
 * @typedef {[kind: 'die', id: unknown, reason: string | null | undefined, ...rest: unknown[]]} DieEv
 * @typedef {FxEv | UnitEv | DieEv} Ev a b.ev entry as handleEvent's switch reads it: the kinds of its cases (another kind falls to
 *   `default`), each case testing what it reads before using it
 * @typedef {{ kind: string, defId: string, golden?: boolean, spine?: string | null, chip?: boolean, tier?: number, skin?: unknown,
 *   dir?: string, icon?: string | null, [key: string]: unknown }} PieceInfo
 * @typedef {{ piece: PrepPiece, area: 'hand' | 'temp' | 'board', uid: number, row?: number, col?: number, idx?: number,
 *   key?: string }} PrepEntry
 * @typedef {{ uid: number, kind?: string, id?: string, area: string, idx?: number, row?: number, col?: number,
 *   piece: PrepPiece, draggable: true }} HitPiece
 * @typedef {{ uid?: unknown, piece?: HitPiece, from?: DragSlot | null, target?: DragSlot | DragOutside | null,
 *   dropped?: unknown, x?: number, y?: number, legal?: unknown, clientX?: number, clientY?: number }} DragEv
 * @typedef {string | { color?: number, fill?: number, line?: number, group?: string, heal?: unknown, skill?: unknown }} HlStyleReq
 * @typedef {ReadonlyArray<readonly number[] | { row?: number, col?: number } | null | undefined>} HlTiles
 * @typedef {{ step(name: string, cut?: boolean): void, part?(name: string): void,
 *   late(name: string, detail?: string | null): void }} MountTiming
 * @typedef {(payload?: unknown) => void} Listener
 * @typedef {{ left: number, top: number, right: number, bottom: number, width: number, height: number, x: number,
 *   y: number }} ScreenRect
 * @typedef {{ x: number, y: number, s: number, poly: Array<[number, number]>, mirror: boolean }} TileScreen
 * @typedef {{
 *   setStage(st: unknown): boolean, setCamera(kind: unknown, options?: CamOpts | null): boolean,
 *   setPrep(ps: unknown, options?: { editable?: unknown, canPlace?: unknown } | null): boolean, isReady(): boolean,
 *   setPen(list: unknown): boolean, enterBattle(meta: FieldMetaIn | null | undefined): boolean,
 *   pushSnapshot(snap: SnapIn | null | undefined): boolean, pushEvents(ev: unknown): number | boolean,
 *   debugFx(key: string, unitId: UnitId, o?: { facing?: null }): Promise<boolean>,
 *   setLocalFeed(o: { on?: unknown, speed?: unknown } | null | undefined): boolean,
 *   highlightTiles(tilesList: HlTiles | null | undefined, style?: HlStyleReq | null): boolean,
 *   on(name: string, fn: Listener): () => void, off(name: string, fn: Listener): void,
 *   pieceScreenRect(uid: unknown): ScreenRect | null, tileScreen(row: number, col: number): TileScreen | null,
 *   pickAt(clientX: number, clientY: number): { piece: { uid: number, kind?: string, area: string } | null,
 *     tile: { row: number, col: number } | null } | null,
 *   stripesUnder(): boolean, prepField(): { kind: string, side: string, mirror: boolean },
 *   cannonCountdown(row: number, col: number): number | null,
 *   holdPiece(uid: number, tile: { row: number, col: number } | null | undefined): boolean,
 *   setPieceDir(uid: unknown, dir: unknown): boolean,
 *   setSettings(s: { damageNumbers?: unknown, eliteBadge?: unknown, otherSkins?: unknown, frameLimit?: unknown,
 *     quality?: unknown } | null | undefined): void,
 *   resize(): void, reframe(): void, park(on: boolean): boolean, setBoardMode(m: string): Promise<boolean>, destroy(): void,
 *   uploadCheck(): (ReturnType<typeof uploadCheck> & { losses: number }) | null, stats(): Record<string, unknown>,
 *   census(): Record<string, unknown>, takePeaks(): { js: number, draw: number, b3: number | null },
 *   readonly mode: string, debug: Record<string, unknown> }} FieldView
 */

export { ensurePixi } from './app/pixi.js';
export { PEN_CAMERA_MS, LEADER_HIT_STYLE, DRAG_HOLD_TILES } from './app/tune.js';
export { viewKind, boardArea, bandFor, fieldRows, penShown, leaderShown, boardPreference, switchableBox, soloSideStage, sidePenOf } from './app/view.js';
export { showsDeathFx, renderInfo } from './app/info.js';
export { releaseGl } from './app/host.js';

/**
 * Whether looking at another player's prep board (a scouted board's pieces) and coming back to the own one sound the
 * pieces' deploy (pieceDeploy → audio.prepDeploy). Off — maintainer decision 2026-10-11 「코드대로」: the client plays the
 * placement sound only in SetCharacter (a piece made or moved), never for a camera switch between boards (the client's
 * AutoChessDummyManager._PlayAudioWhenCharacterPlaced; docs/rules/audio.md 「배치 효과음」 되돌리기). The
 * drop-ins stay. true restores the maintainer decision of 2026-10-08 「남의 보드도 소리 남」.
 */
export const SCOUT_DEPLOY_SFX = false;
/** The smallest battle-HUD zoom on a wide 联防 field (updateHudZoom): the bars stay readable on a phone. */
const HUD_ZOOM_MIN = 0.45;

/**
 * Create the battlefield view inside `host` (an element sized by CSS; the canvas fills it).
 * @param {HTMLElement} host
 * `deadline` (epoch ms): the caller's own limit (ui/fieldHost.js); the optional waits stop in time for it.
 * @param {{ data?: { subscribe?: (fn: (name: string) => void) => () => unknown, status?: (name: string) => unknown, [k: string]: unknown },
 *           assets?: unknown, audio?: { spineEvent?(id: UnitId, name: string | null, value: unknown): void,
 *             enemyMode?(id: unknown, defId: string, mode: number | null, prev: number | null | undefined): void } | null,
 *           settings?: { damageNumbers?: boolean, quality?: string, eliteBadge?: boolean, otherSkins?: boolean, frameLimit?: number, [k: string]: unknown },
 *           signal?: AbortSignal, deadline?: number, parked?: boolean, timing?: MountTiming | null, skinGate?: ReturnType<typeof pageSkinGate>, board?: string, antialias?: boolean,
 *           padding?: Padding|((kind:string, size:{width:number,height:number}) => Padding | null | undefined),
 *           hud?: {top:number,bottom:number}|((kind:'prep'|'bossPrep', size:{width:number,height:number}, o?:{shop:boolean}) => {top:number,bottom:number}|null) }} [options]
 */
export async function createFieldView(host, options = {}) {
  if (!host || typeof host.appendChild !== 'function') throw new TypeError('createFieldView: host element required');
  const opts = options && typeof options === 'object' ? options : {};
  const signal = opts.signal;
  signal?.throwIfAborted();
  // The optional waits below (manifests, fonts, board art, 3D board) add up to more than the caller's limit (fieldHost
  // 12 s): each is cut to what is left before `deadline`, so a slow download (an empty cache, a phone) never costs the
  // whole engine — the art and the 3D board attach when they arrive. Without a deadline each wait keeps its own cap.
  const waitCap = (/** @type {number} */ ms) => capWait(ms, /** @type {number} */ (opts.deadline));
  // `timing` (diag.js mountTimer, from ui/fieldHost.js): each stage's time for the report's `mount:` line — `cut` when
  // the deadline ended a wait, not the thing arriving; the art, the 3D board and the stage scene note when they arrive
  const timing = opts.timing || null;
  /** @param {string} name @param {unknown} p @param {number} ms */
  const waitStep = async (name, p, ms) => {
    let came = false;
    await withTimeout(Promise.resolve(p).then(() => { came = true; }, () => { came = true; }), ms, signal);
    timing?.step(name, !came);
  };
  const P = await withTimeout(ensurePixi(), null, signal);
  timing?.step('pixi');
  signal?.throwIfAborted();
  const assets = resolveAssets(opts.assets);
  const data = makeData(opts.data);
  /** An operator's equipment slots for the prep equip bar: its record's (shared/drop.js equipSlotsOf). */
  const equipSlotsOf = (/** @type {unknown} */ chessId) => slotsOfRecord(data.chess(chessId));
  const settings = { damageNumbers: true, quality: 'high', ...(opts.settings || {}) };
  // operator skins (render/skin-gate.js, docs/rules/render.md 「스킨 렌더 게이트」): which model an ally's skin draws, judged
  // per scene (scene() at each prep / battle entry); `otherSkins` false = the other players' units in their default model
  const skinGate = opts.skinGate || pageSkinGate(() => settings.otherSkins !== false);
  // its lists before the first scene (waited for with the art below), or that whole scene draws the default models
  const skinsReady = typeof skinGate.ready === 'function' ? skinGate.ready() : null;
  // 「自动」: settings.quality is the preset in effect (what every quality check below reads), stepped by auto-quality.js
  let autoPick = settings.quality === 'auto';
  if (autoPick) settings.quality = autoQuality();
  // the 3D board (three.js + the official art) loads in parallel with everything else; three.js (~2 MB) is fetched only
  // when the local-art manifest lists the board atlas. A failed GPU check or load is tried again (try3d below).
  const boardPref = boardPreference(opts.board);
  const want3d = boardPref !== '2d';
  const gpu3d = () => webgl2Available(boardPref === '3d');
  let load3d = want3d && gpu3d() ? loadBoard3d(assets).catch((err) => ({ status: 'retry', why: String(err?.message || err) })) : null;
  // the manifest, and the optional local-art manifest in parallel: unit views pick an enemy's local-client model by it
  // (assets.js spineEntry, DESIGN §13 — 灼热源石虫 / 炽焰源石虫); absent or slow, they draw the web models
  await waitStep('manifests', Promise.all([assets.ready ? assets.ready() : null, assets.local ? assets.local() : null]
    .map((p) => Promise.resolve(p).catch(() => {}))), waitCap(4000));
  signal?.throwIfAborted();
  // web fonts for the bitmap damage numbers / tier chips, and the token stack counts' Noto Sans SC 500 (its Latin subset; never block long)
  try { if (document.fonts?.load) await waitStep('fonts', Promise.all([document.fonts.load('700 40px Bender'), document.fonts.load('700 40px Oxanium'), document.fonts.load('500 22px "Noto Sans SC"', 'X0123456789')]), waitCap(1500)); } catch { /* optional fonts */ }
  signal?.throwIfAborted();

  const size = () => ({ width: Math.max(1, host.clientWidth || 1), height: Math.max(1, host.clientHeight || 1) });
  const dpr = () => Math.min(globalThis.devicePixelRatio || 1, /** @type {Record<string, number>} */ (QUALITY_RES)[settings.quality] || 2);
  const boardDpr = () => Math.min(globalThis.devicePixelRatio || 1, /** @type {Record<string, number>} */ (BOARD_RES)[settings.quality] || 2);
  const s0 = size();
  // Construction is synchronous until the complete view can own cancellation. If setup throws,
  // dispose only the resources acquired by this attempt, never another view's host contents.
  const setupCleanup = [];
  const warnOnce = createWarnOnce();
  let destroyed = false;
  /** Made ahead behind another screen (park): no frames once its textures are up, the first-frame gate not started. */
  let parked = !!opts.parked;
  /** @type {FieldView | null} */
  let view = null;
  /** @type {(() => void) | undefined} */
  let onAbort;
  try {
  const app = new P.Application({
    // MSAA only where it pays: dense (DPR ≥ 1.5) screens are sharp enough without it and it would cost 4× the fill
    // transparent: the 3D board canvas shows through (the 2D board paints an opaque backdrop itself)
    width: s0.width, height: s0.height, antialias: opts.antialias ?? (settings.quality === 'high' && (globalThis.devicePixelRatio || 1) < 1.5), backgroundColor: 0x0a0e0d, backgroundAlpha: 0,
    resolution: dpr(), autoDensity: true, powerPreference: 'high-performance',
  });
  const canvas = app.view;
  // the field's own WebGL context lost / given back (PIXI restores it and uploads every texture again): the report
  // (reports #27·#28 — textures drawn from a canvas came up transparent)
  const pixiCtx = { losses: 0 };
  const onPixiLost = () => { pixiCtx.losses++; noteRender('pixi lost'); };
  const onPixiRestored = () => noteRender('pixi restored');
  canvas.addEventListener('webglcontextlost', onPixiLost);
  canvas.addEventListener('webglcontextrestored', onPixiRestored);
  // the parts of the synchronous setup for the report's `mount:` line (`setup 9.5 (app …, fonts …, rest …)`)
  timing?.part?.('app');
  setupCleanup.push(() => {
    canvas.removeEventListener('webglcontextlost', onPixiLost);
    canvas.removeEventListener('webglcontextrestored', onPixiRestored);
    releaseGl(app.renderer);
    try { app.destroy(true, { children: true, texture: false, baseTexture: false }); }
    finally { canvas.remove(); }
  });
  const fxGame = createFxLayer({ host, above: canvas, quality: () => settings.quality, load: () => loadLevel, under: () => !!board3d, rate: () => (mode === 'battle' ? interp.rate : 1), fieldRect: () => (mode === 'battle' && battleMeta ? battleMeta.rect : null), grid: () => tiles.grid, enemyDef: (id) => data.enemy(id), unitDef: (info) => ctx.lookupDef(info), audio: () => opts.audio || null, standIn: (k, x, y, ex) => fx.simFx(k, x, y, ex), hudPx: () => hudWorld(ctx) }); // local patch; 2026-10-10: audio.enemyMode, staggered stand-ins
  setupCleanup.push(() => fxGame.destroy());
  timing?.part?.('fx layer');
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.touchAction = 'none';
  canvas.style.userSelect = 'none';
  canvas.setAttribute('aria-label', t('战场'));
  canvas.style.position = 'relative';
  canvas.style.zIndex = '1';
  host.appendChild(canvas);

  // ---- layers ---------------------------------------------------------------------------------------------
  const stage = app.stage;
  const backdrop = new P.Container();
  const world = new P.Container();
  const layers = {
    ground: new P.Container(), anim: new P.Container(), overlay: new P.Container(), shadow: new P.Container(),
    groundFx: new P.Container(), fxNormal: new P.Container(), units: new P.Container(), fxAdd: new P.Container(),
    bars: new P.Container(), text: new P.Container(), screen: new P.Container(),
  };
  layers.units.sortableChildren = true;
  world.addChild(layers.ground, layers.anim, layers.overlay, layers.shadow, layers.groundFx, layers.fxNormal, layers.units, layers.fxAdd, layers.bars, layers.text);
  stage.addChild(backdrop, world, layers.screen);

  const bg = backdropTextures();
  const bgGrad = new P.Sprite(bg.gradient);
  const bgGrid = new P.TilingSprite(bg.grid, s0.width, s0.height);
  bgGrid.alpha = 0.9;
  const bgMountains = new P.TilingSprite(P.Texture.EMPTY, s0.width, 236);
  bgMountains.tint = 0x1d2b28;
  bgMountains.alpha = 0.9;
  const bgMountains2 = new P.TilingSprite(P.Texture.EMPTY, s0.width, 236);
  bgMountains2.tint = 0x121a18;
  bgMountains2.alpha = 1;
  const bgVignette = new P.Sprite(bg.vignette);
  backdrop.addChild(bgGrad, bgMountains, bgMountains2, bgGrid, bgVignette);
  let mountainsAsked = false;
  /** The backdrop's mountain silhouette (optional art; asked again when the manifest arrives late). */
  function loadMountains() {
    const mountainUrl = !mountainsAsked && assets.ui ? assets.ui('entry/bg_mountains_tiled') : null;
    if (!mountainUrl || !assets.image) return;
    mountainsAsked = true;
    assets.image(mountainUrl).then((/** @type {HTMLImageElement | null} */ img) => {
      if (!img || destroyed) return;
      try { const mt = silhouetteTexture(img); bgMountains.texture = mt; bgMountains2.texture = mt; } catch { /* optional art */ }
    }, () => {});
  }
  loadMountains();
  timing?.part?.('backdrop');

  // ---- state ----------------------------------------------------------------------------------------------
  const listeners = new Map();
  /** @param {string} name @param {unknown} [payload] */
  const emit = (name, payload) => {
    const set = listeners.get(name);
    if (!set) return;
    for (const fn of [...set]) { try { fn(payload); } catch (err) { console.error(`[render] ${name} listener failed`, err); } }
  };

  let mode = 'idle';          // 'idle' | 'prep' | 'battle'
  /** @type {AppStage | null} */
  let stageRec = null;
  /** @type {AppStage | null} */
  let stageBase = null; // the stage as set (stageRec: as shown — widened on a wide 联防 field, showStage)
  /** @type {{ base: AppStage | null, halves: number, out: AppStage | null }} */
  let wideMemo = { base: null, halves: 0, out: null };
  /** The stage shown with its enemy area beside the own field (showStage; app/view.js soloSideStage). @type {{ base: unknown, out: unknown }} */
  let soloMemo = { base: null, out: null };
  let cam = presetCamera('prep', { width: s0.width, height: s0.height, padding: defaultPadding('prep', s0) }, { hud: hudBands('prep', s0) });
  /** @type {Camera | null} */
  let camFrom = null, /** @type {Camera | null} */ camTo = null, camT0 = 0, camKind = 'prep', /** @type {CamOpts} */ camOpts = {}, camMs = CAMERA_MS, /** @type {number | undefined} */ camTurnMs = 0;
  let hudZoom = 1, /** @type {{ key: string, stage: AppStage | null, px: number }} */ hudRef = { key: '', stage: null, px: 1 }; // the battle HUD's zoom on a wide 联防 field (updateHudZoom)
  /** @type {{ band: number[], focus: TileRect, field: number[], area: ReturnType<typeof boardArea>, pen: boolean, leader: boolean } | null} */
  let pendingView = null;     // tile band/focus to apply when the camera transition ends
  /** @type {Map<unknown, AppView>} */
  const views = new Map();    // key → view (prep: 'p:'+uid; battle: unit id)
  /** @type {PrepEntry[]} */
  let prepPieces = [];        // { uid, piece, area, idx, row, col, key }
  // the last prep pieces before a battle / scouting board emptied prepPieces: a merge completed between two preps (a band
  // or 机变 grant at ROUND_START, a SETTLE merge) is still recognised by the next setPrep (QA 6b)
  /** @type {PrepEntry[]} */
  let promoBase = [];
  // local patch (maintainer report 2026-10-07): a prep sync already ran in this view — with nothing before it (round 1's
  // empty board and bench) the next piece is a new arrival, not the first build of a loaded / reconnected page
  let prepSynced = false;
  // a view made ahead (parked: ui/fieldHost.js prewarmField) takes its prep as a page's first state — no drop-in, no
  // placement sound, no promotion cue, pieces set on their slots — and so does the screen's own first setPrep once it is
  // shown: the state a view mounted at that moment would have been given first (its models were read while it was parked)
  let quietPrep = parked;
  // and its first camera once shown is set at once, as a view just mounted (mode 'idle') takes it
  let firstShownCam = parked;
  // a scouted prep board's pieces as last shown { fieldId, at: Map(id → 'x,y'), prev } — re-entering the same board (the
  // teammate moved a piece: a new m.field) drops in only what is new or moved
  /** @type {{ fieldId: unknown, at: Map<unknown, string>, prev: Map<unknown, string> | null } | null} */
  let scoutSeen = null;
  // a real battle (not a scouted prep board) was entered since the own prep was last shown: the prep that follows rebuilds
  // the lineup (the client's SetCharacter) and sounds it; back from a scouted board it only drops in (SCOUT_DEPLOY_SFX)
  let battleSincePrep = false;
  /** @type {{ uid: number, id: unknown, area: string, row: number | null, col: number | null, idx: number | null, copies: number }[]} */
  const promotions = [];      // the last merges cued by setPrep (fx.promote): { uid, id, area, row, col, idx, copies } — dev / tests
  /** @type {BattleMeta | null} */
  let battleMeta = null;
  /** @type {(() => void) | null} */
  let sceneHold = null;       // release function of the Spine cache hold of battle mode (holdScene)
  const infos = new Map();    // battle unit id → UnitInfo
  // battle ids whose view finished its death / leak fade: a snapshot may still list them for a moment (the sim keeps
  // dead units for DIE_ANIM_TIME), which must not bring the view back; a spawn / deploy / live sample clears it
  const gone = new Set();
  const woundUp = new WeakSet(); // atk event tuples whose attack wind-up already started
  const swingStrikes = new Map(); // unit id → game time of the strike of its latest 'swing' (windUpAttacks)
  const interp = new SnapshotBuffer({ delay: 0.1, rate: 2 });
  const sample = new Map();
  const meleePending = new Map(); // target id → { src, t }
  const consumedIds = new Set();  // battle ids used up by their own effect (fx `consumed`): no death particles
  /** @type {Function | null} */
  let canPlaceFn = null;
  let editable = false;
  /** @type {{ uid: unknown, key: string, view: AppView, from: DragSlot | null | undefined, home: WorldPt } | null} */
  let dragState = null;       // { uid, key, view, from, home: {x,y,z} }
  const pending = new Map();  // key → { t, home } dropped pieces awaiting the server
  const held = new Map();     // uid → world { x, y, z }: prep pieces pinned to a tile by the direction step (holdPiece)
  const overlaps = new Map(); // uid of a held piece → the view key of the piece it stands over, greyed (holdPiece)
  /** @type {AppView | null} */
  let hoverUnit = null;
  let frameMs = 16, fps = 60, lastNow = performance.now();
  // prep field (render/prepfield.js): identity on the own board, the boss-field half in the Final Assault prep
  let prepXf = IDENTITY;
  /** @type {{ ps: unknown, o: { editable?: unknown, canPlace?: unknown } } | null} */
  let lastPrep = null;        // { ps, o } of the last setPrep (re-applied when the prep field changes)
  // 2026-11-12 (render/fxband.js): 规程's 指令 marks of the round — uid → the prefabs over that operator, the tile floors
  // ({ bundle, name, x, y, z } in world space); `bandSync` one more sync pass after the marks went
  /** @type {ReturnType<typeof bandMarkFxByUid>} */
  let bandMarkUids = new Map(), /** @type {{ bundle: string, name: string, x: number, y: number, z: number }[]} */ bandTiles = [], bandSync = false, bandTilesWait = false;
  // the drag the place hint and the bench frame show for (render/fxprep.js) — `tile` the hinted one; it outlives the drop
  // only through the direction step (stepPrepDrag); the warned tiles
  /** @type {{ uid: unknown, tile: ReturnType<typeof placeHintTile>, deck: boolean } | null} */
  let prepDrag = null;
  /** @type {ReturnType<typeof tempWarnTiles>} */
  let warnTiles = [];
  const hlReq = new Map();    // highlight group → { tiles (board space), style } requested through highlightTiles
  const overlayTone = new Map(); // 3D overlay group → 'heal' (blue stripes) | 'skill' (red); absent = orange
  const overlay3d = new Map(); // local patch: highlight group → display tiles drawn by the 3D board overlay (drawHighlight)
  /** @type {{ uid: unknown, tiles: number[][] } | null} */
  let legalKeep = null;        // local patch: { uid, tiles } — the deploy tiles of a board drop, lit again by its holdPiece
  // enemy preview pen (render/pen.js): figure key → UnitView (own map: never touched by the battle sync)
  /** @type {Map<string, UnitView>} */
  const penViews = new Map();
  /** @type {string | null} */
  let penSig = null;
  let penHidden = true;       // the pen's figures are shown only by the pen camera (setPenHidden)
  // the word under a figure a 临界 card touched (render/penLabels.js), in the mode's colour (css/theme.css --ascension)
  /** @type {ReturnType<typeof createPenLabels> | null} */
  let penLabels = null;
  /** @type {PenItem[] | null | undefined} */
  let penList = null;
  /** @type {PenItem[] | null} */
  let ownPen = null;          // the own m.private.nextEnemies (fallback composition of a scouted teammate's pen)
  /** @type {string[]} */
  let standInList = [];       // the own m.private.standIns (0.2.0 补位): pieces of these chess draw the stand-in
  /** @type {Record<string, DiyPick>} */
  let diyPicks = {};          // the own m.private.diy (0.2.0 自选编队): pieces of these DIY slots draw the operator
  /** @type {{ kind: string, opts: CamOpts } | null} */
  let camBeforePen = null;    // { kind, opts } the camera the pen returns to
  /** @type {{ key: string | null, view: UnitView, stand: NonNullable<ReturnType<typeof leaderStand>>, area: HitArea | null } | null} */
  let leader = null;          // { key, view, stand, area } the round leader standing on the boss field in the prep (setLeader)
  let leaderHidden = true;    // shown only by the boss-field prep camera (leaderShown)

  const heightAt = (/** @type {number} */ r, /** @type {number} */ c) => (tiles ? tiles.heightAt(r, c) : 0);
  /** @type {ViewCtx} */
  const ctx = {
    P, layers, assets, settings, fx: null, shadowTex: shadowTexture(),
    cam: () => cam, heightAt,
    animRate: () => (mode === 'battle' ? interp.rate : 1),
    timeScale: () => (mode === 'battle' ? interp.rate : 1),
    lookupDef: (/** @type {unknown} */ info) => unitRecordOf(data, info), // app/host.js: stand-ins, 自选 picks, walkers
    crowded: () => views.size > 90,
    renderer: app.renderer,
    frameNo: () => frameNo,
    impostorInterval: () => impInterval,
    impostorSlot: () => impSlot++,
    clipAllowed: () => clipAllowed,
    viewport: () => vp,
    hudZoom: () => hudZoom,
    loadLevel: () => loadLevel,
    surfaceLayer: (/** @type {number} */ row) => tiles.surfaceLayer(row),
    terrainAt: (/** @type {number} */ r, /** @type {number} */ c) => (tiles ? tiles.tile(r, c).mat : null),   // the stage tile's material ('deepsea': units.js deepSink)
    // a battle unit's Spine clip event (render/spine.js onEvent; null = its model is up) → its official sound
    // (audio.js spineEvent, docs/rules/audio.md 「공격 소리 신호」); not on a scouted prep board or the pen
    /** @param {UnitId} id @param {string | null} name (null: its model is up) @param {unknown} value */
    spineEvent: (id, name, value) => { if (mode === 'battle' && !battleMeta?.prep) { opts.audio?.spineEvent?.(id, name, value); fxGame.spineEvent(id, name); } },
    // an effect on a unit's battle HUD (hud-bars.js HunterBar)
    hudFx: (/** @type {string} */ bundle, /** @type {string} */ name, /** @type {{ x: number, y: number, on: boolean }} */ at, /** @type {UnitId} */ owner) => fxGame.playHud(bundle, name, at, owner),
    // an ally's skin model or null (render/units.js UnitView._skinModel)
    skinModel: (/** @type {SkinInfo | null | undefined} */ info, /** @type {((back: boolean) => unknown) | undefined} */ base) => skinGate.model(info, base),
  };
  const tiles = new TileField({ ground: layers.ground, overlay: layers.overlay, props: layers.units, anim: layers.anim });
  setupCleanup.push(() => tiles.destroy());
  // 2026-11-15: the blowers' airflow streaks stand in for the official wind only where it cannot play (tiles.js _drawFlow)
  tiles.windStandIn = (r, c) => fxGame.deviceTileStandIn(c, r);
  timing?.part?.('tiles');
  const fx = new FxSystem({
    P, layers, cam: () => cam, settings, assets, heightAt, redVignette: bg.red, surfaceLayer: ctx.surfaceLayer,
    timeScale: () => ctx.timeScale(),
    loadLevel: () => loadLevel,
    // the official damage / heal numbers size by it (num-official.js hudUnit); without it they kept the 1920×1080 size
    // on every screen — 2.6× too big on a 412 px high phone
    viewport: ctx.viewport,
    fieldRect: () => (mode === 'battle' && battleMeta ? battleMeta.rect : null),
    // a unit's data record (2026-10-16: the shots' official speeds — fx/projectiles.js enemyProjSpeed / shotSpeedOf; the
    // enemy one, there since 2026-10-10, had no record to read until then)
    lookupDef: (info) => ctx.lookupDef(info),
    subProfOf: (defId, info = null) => ((info && info.standInFor && data.standIn(defId)) || (info && info.diy && data.diy(defId, info.diy)) || data.chess(defId))?.subProfessionId || null,
    view: (id) => views.get(id) || null,
    screenSize: size,
  });
  setupCleanup.push(() => fx.destroy());
  ctx.fx = fx;
  // the walking leader's route preview cursor in the boss-field prep (render/fxroute.js; our feature, not official — no voice
  // line, 관리자 결정 (2026-10-10)); without the official effect a
  // trail of red motes
  const routeMote = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => { const p = fx._proj(x, y, z); fx._mote(p.x, p.y, p.s, 0xff3a24, 0.45); };
  const routeCursors = createRouteCursors({ fxGame, heightAt, fallback: routeMote });
  setupCleanup.push(() => routeCursors.clear());
  // 관리자 결정 (2026-10-10): the official route preview cursors of a battle's start (m.field routeCursors, render/fxroute.js
  // createBattleCursors); each spawn is the client's ON_PREVIEW_CURSOR_SPAWND → 'routePreview' (screens/game.js; its 行动开始 is silent in 卫戍协议)
  const battleCursors = createBattleCursors({ fxGame, heightAt, fallback: routeMote, onSpawn: () => emit('routePreview', { fieldId: battleMeta?.fieldId ?? null }) });
  setupCleanup.push(() => battleCursors.clear());
  // battle devices (crates / turrets as sim units): the official crate mesh in the 3D scene, else a Pixi box
  ctx.createBox = () => switchableBox({ board: () => board3d, pixi: () => tiles.createBox() });
  const impostors = new ImpostorAtlas(app.renderer);
  setupCleanup.push(() => impostors.destroy());
  timing?.part?.('effects');
  ctx.impostors = impostors;
  // the hand items' equipment models: one still snapshot per model in a shared page (render/item-models.js)
  const itemModels = new ItemModels(app.renderer, assets);
  setupCleanup.push(() => itemModels.destroy());
  ctx.itemModels = itemModels;
  tiles.setView(bandFor('prep'), camRect(), fieldRows('prep'));
  // the real board art of the local client (optional): wait briefly so the first frame already uses it; a late
  // arrival swaps the atlas in place
  const artPromise = loadBoardArt(assets).then((art) => {
    if (art && !destroyed) { tiles.setArt(art); tiles.project(cam, true); timing?.late('art'); wakeParked(); }
    return art;
  }, () => null);

  // ---- 3D board layer (render/board3d, DESIGN §15) -----------------------------------------------------------
  /** @type {BoardScene | null} */
  let board3d = null;          // BoardScene while the 3D board is on
  /** The 盐坨子炮 broken in the battle shown (`${col},${row}`): board3d.setBrokenCannons. @type {Set<string>} */
  const brokenCannons = new Set();
  /** @type {HTMLCanvasElement | null} */
  let board3dCanvas = null;
  /** @type {string | null | undefined} */
  let board3dError = null;
  // the THREE module + art pack once loaded, when the board last came up, the 2D board chosen, context losses so far
  /** @type {{ THREE: Three | null | undefined, pack: BoardPack | null | undefined, since: number, off: boolean, count: number }} */
  const recover = { THREE: null, pack: null, since: 0, off: false, count: 0 };
  const retry3d = createRetry3d({ delays: BOARD3D_RETRY_MS, hidden: () => globalThis.document?.visibilityState === 'hidden' });
  setupCleanup.push(() => { retry3d.cancel(); disable3d(); });
  /** @param {Three | null | undefined} THREE @param {BoardPack | null | undefined} pack */
  function enable3d(THREE, pack) {
    if (destroyed || board3d || !THREE || !pack) return false;
    recover.THREE = THREE; recover.pack = pack;
    try {
      try { if (getComputedStyle(host).position === 'static') host.style.position = 'relative'; } catch { /* ignore */ }
      const c3 = document.createElement('canvas');
      c3.setAttribute('aria-hidden', 'true');
      Object.assign(c3.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', display: 'block', pointerEvents: 'none', zIndex: '0' });
      host.insertBefore(c3, canvas);
      board3dCanvas = c3;
      const b = new BoardScene(THREE, pack, {
        canvas: c3, antialias: settings.quality !== 'low' && (globalThis.devicePixelRatio || 1) < 2, shadows: settings.quality !== 'low',
        // local patch: the official per-stage scenes (docs/local/official-scenes.md); ?officialBoard=0 keeps the procedural board
        loadOfficial: (id, o) => loadOfficialScene(assets, id, o),
        onOfficialMissing: (id, why, n) => noteRender('3d scene retry', `${id} try ${n}: ${why}`),
        // the official scene's tile heights (style.js tileTop): the units, picking and highlights follow them
        onOfficial: (info) => {
          timing?.late('scene');
          wakeParked();
          fxGame.setStageCamera(info?.camera ? [info.camera] : []); // 2026-11-11: the level's camera effect (规程's ice stages)
          const h = info?.highland ?? null;
          const p = info?.platform ?? null;  // the official 射击台 model's plate (style.js tileTop 'platform')
          const w = info?.waterPlatform ?? null;  // the official 特制水上平台 deck (tiles.js devH)
          if (!stageRec || ((stageRec.highlandHeight ?? null) === h && (stageRec.platformHeight ?? null) === p && (stageRec.waterPlatformHeight ?? null) === w)) return;
          const { highlandHeight: _drop, platformHeight: _dropP, waterPlatformHeight: _dropW, ...base } = stageBase || stageRec;
          setStage({ ...base, ...(h != null ? { highlandHeight: h } : {}), ...(p != null ? { platformHeight: p } : {}), ...(w != null ? { waterPlatformHeight: w } : {}) });
        },
        official: !/[?&]officialBoard=0\b/.test(globalThis.location?.search || ''),
      });
      const sz = size();
      b.resize(sz.width, sz.height, boardDpr());
      board3d = b;
      b.setBrokenCannons(brokenCannons);
      // local patch: the client's attack-range stripes (battle/[pack]common.ab sprite_attack_range) for the 3D range overlay
      try {
        const su = assets.localUrl?.('battle/common', 'sprite_attack_range');
        if (su && assets.image) assets.image(su).then((/** @type {HTMLImageElement} */ img) => { if (board3d === b) b.overlay?.setStripeImage(img); }, () => {});
      } catch { /* the procedural stripes stay */ }
      // local patch (LOCAL-PATCH.md 「공식 맵 렌더링」): the 活性源石 tile effect's textures (tools/local-extract/boardfx_extract.py)
      try {
        const fu = assets.localUrl?.('board/fx', 'flow_26'), mu = assets.localUrl?.('board/fx', 'mask_123');
        if (fu && mu && assets.image) Promise.all([assets.image(fu), assets.image(mu)]).then(([flow, mask]) => { if (board3d === b) b.infectionFx?.setImages({ flow, mask }); }, () => {});
      } catch { /* no tile effect */ }
      b.setArea(boardArea(viewKind(camKind, camOpts), shownWide(), sidePen()));
      if (stageRec) b.setStage(stageRec);
      b.setFocus(camRect());
      b.setBattleRect(mode === 'battle' && battleMeta ? battleMeta.rect : null);
      recover.since = performance.now();
      board3dError = null;
      // the 2D board stays on screen and the 3D one is not drawn until its shaders and textures are ready for a stage
      // (warm3d): its first frame compiled them all at once, a stall right after the field appeared (an iPhone report)
      b.warming = true;
      c3.style.visibility = 'hidden';
      return warm3d(b).then(() => true);
    } catch (err) {
      board3dError = String(/** @type {{ message?: unknown } | null | undefined} */ (err)?.message || err);
      console.warn('[render] 3D board unavailable, using the 2D board:', err);
      noteRender('3d failed', board3dError);
      disable3d();
      return false;
    }
  }
  /**
   * Warm a hidden 3D board (board.warm) and show it once warm for the stage it holds. A board without a stage stays
   * hidden: the game sets the stage after the mount, and setStage warms it again. Resolves when this warm is done.
   * @param {BoardScene} b
   */
  function warm3d(b) {
    const key = b.stageKey;
    return b.warm().then(() => {
      // replaced or switched off meanwhile: that path (lost context, 2D chosen, teardown) has handled it
      if (board3d !== b || !b.warming || !b.stage || b.stageKey !== key) return;
      b.warming = false;
      /** @type {HTMLCanvasElement} */ (board3dCanvas).style.visibility = '';
      tiles.setExternal(true);
      backdrop.visible = false;
      tiles.project(cam, true);
      noteRender('3d on', recover.count ? `after ${recover.count} lost` : null);
      timing?.late('3d');
      wakeParked();
      for (const [g, r] of hlReq) drawHighlight(r.tiles, r.style, g);
      syncLeaderHits();
    });
  }
  function disable3d() {
    const b = board3d;
    board3d = null;
    try { b?.destroy(); } catch { /* ignore */ }
    try { board3dCanvas?.remove(); } catch { /* ignore */ }
    board3dCanvas = null;
    if (!destroyed) {
      tiles.setExternal(false); backdrop.visible = true; tiles.project(cam, true);
      for (const [g, r] of hlReq) drawHighlight(r.tiles, r.style, g);
      syncLeaderHits();
    }
  }
  /**
   * The 3D board's WebGL context was lost (GPU reset, driver, too many contexts, a phone's page in the background): the
   * 2D board takes over at once and a fresh 3D board (new canvas + context) is built a moment later. A board that loses
   * its context again within BOARD3D_STABLE_MS counts as a failed try; after BOARD3D_RETRY_MS.length failures the view
   * stays on the 2D board until the page is shown again (retry3d.wake in onVisible).
   */
  function onBoard3dLost() {
    console.warn('[render] WebGL context of the 3D board lost: 2D board until it can be rebuilt');
    const quick = performance.now() - recover.since < BOARD3D_STABLE_MS;
    disable3d();
    recover.count++;
    board3dError = 'context lost';
    noteRender('3d lost', quick ? 'again within 10 s' : null);
    if (!quick) retry3d.reset();
    again3d();
  }
  function again3d() {
    if (destroyed || recover.off || board3d) return;
    if (!retry3d.schedule(() => { try3d(true); })) noteRender('3d waits', `${board3dError || 'failed'}; tries again when the page is shown`);
  }
  /**
   * Bring up the 3D board: the GPU check, three.js + the art (once loaded, kept for the rebuilds), the board itself. Any
   * failure but a host without board art is tried again on the retry3d schedule. `retry`: load again what failed.
   * @param {boolean} retry
   */
  async function try3d(retry) {
    if (destroyed || recover.off || board3d) return !!board3d;
    if (!recover.THREE || !recover.pack) {
      const pending = load3d;
      load3d = null;
      /** @type {{ status: string, why?: string, THREE?: Three, pack?: BoardPack }} */
      const r = pending ? await pending
        : gpu3d() ? await loadBoard3d(assets, { retry }).catch((err) => ({ status: 'retry', why: String(err?.message || err) }))
          : { status: 'retry', why: webgl2Missing() };
      if (destroyed || recover.off || board3d) return !!board3d;
      if (r.status !== 'ok') {
        board3dError = r.why;
        noteRender('3d failed', r.why);
        if (r.status === 'retry') again3d();
        return false;
      }
      recover.THREE = r.THREE; recover.pack = r.pack;
    } else if (!gpu3d()) {
      board3dError = webgl2Missing();
      noteRender('3d failed', board3dError);
      again3d();
      return false;
    }
    if (await enable3d(recover.THREE, recover.pack)) return true;
    again3d();
    return false;
  }
  // Attach the board only after synchronous setup completes; enable3d also guards late arrivals.
  const boardReady = want3d ? try3d(false).catch(() => false) : Promise.resolve(false);
  timing?.part?.('3d');
  // the official soft shadow sprite replaces the procedural one once loaded (may already be cached; asked again when the
  // manifest arrives late)
  let shadowAsked = false;
  /** @type {(() => void) | null} */
  let offShadow = null;
  setupCleanup.push(() => offShadow?.());
  function loadShadow() {
    const shadowUrl = !shadowAsked && assets.ui ? assets.ui('battle/sprite_shadow') : null;
    if (!shadowUrl) return;
    shadowAsked = true;
    try {
      const t = urlTexture(P, shadowUrl);
      if (!t) return;
      const use = () => {
        if (destroyed) return;
        ctx.shadowTex = t;
        for (const v of views.values()) if (v.shadow && !v.destroyed) v.shadow.texture = t;
        for (const v of penViews.values()) if (v.shadow && !v.destroyed) v.shadow.texture = t;
      };
      if (t.baseTexture.valid) use();
      else {
        t.baseTexture.once('loaded', use);
        offShadow = () => t.baseTexture.off('loaded', use);
      }
    } catch { /* optional */ }
  }
  loadShadow();
  ensureDamageFonts();
  timing?.part?.('fonts');
  // web fonts may land after the first chips / redeploy-ring labels / stack counts were drawn
  if (document.fonts?.ready) document.fonts.ready.then(() => { if (!destroyed) { refreshTierChips(); refreshDownLabels(); refreshCountTexts(); penLabels?.refresh(); } }).catch(() => {});

  // ---- camera ---------------------------------------------------------------------------------------------

  /** @param {string} kind @param {{ width: number, height: number }} sz @returns {Padding} */
  function defaultPadding(kind, sz) {
    if (typeof opts.padding === 'function') { try { const p = opts.padding(kind, sz); if (p) return p; } catch { /* ignore */ } }
    if (opts.padding && typeof opts.padding === 'object') return opts.padding;
    const w = sz.width, h = sz.height;
    if (kind === 'prep' || kind === 'bossPrep') return { top: h * 0.1, bottom: h * 0.24, left: Math.min(170, w * 0.09), right: w * 0.05 };
    if (kind === 'boss' || kind === 'unite') return { top: h * 0.13, bottom: h * 0.1, left: Math.min(150, w * 0.08), right: w * 0.02 };
    return { top: h * 0.13, bottom: h * 0.12, left: Math.min(170, w * 0.09), right: w * 0.05 };
  }

  // the HUD bands the prep cameras keep the bench / field clear of (projection.js clearHud; user playtest #5 item 9):
  // `opts.hud` = (kind, size, { shop }) => { top, bottom } | null, or a fixed object; none → the plain official framing.
  // `shop: false` asks for the folded shop's band (the camera request's `shop: false`, public issue #5)
  /** @param {string} kind @param {{ width: number, height: number }} sz @param {{ shop: boolean }} [o] */
  function hudBands(kind, sz, o) {
    if (kind !== 'prep' && kind !== 'bossPrep') return null;
    if (typeof opts.hud === 'function') { try { return opts.hud(kind, sz, o) || null; } catch { return null; } }
    return opts.hud && typeof opts.hud === 'object' ? opts.hud : null;
  }

  function camRect() {
    const k = viewKind(camKind, camOpts);
    if (k === 'pen') return sidePen() || { r0: 14, r1: 18, c0: 7, c1: 13 };
    // prep lights the bench (hand row 7 / temp row 8) with the field, like the official prep view
    if (camOpts.rect) { const r = normRect(camOpts.rect); return k === 'prep' ? { ...r, r0: Math.min(r.r0, GEO.HAND_ROW) } : r; }
    // the boss round's prep lights the whole boss field: the pair partner's half is shown with its pieces (item 51)
    if (k === 'bossPrep') return { ...GEO.BOSS_RECT };
    return k === 'boss' ? { ...GEO.BOSS_RECT } : k === 'unite' ? { ...GEO.UNITE_RECT } : k === 'prep' ? { r0: 7, r1: 12, c0: 0, c1: 10 } : { ...GEO.NORMAL_RECT };
  }

  /** @param {string} kind @param {CamOpts} o */
  function targetCamera(kind, o) {
    const sz = size();
    const k = kind === 'hidden' ? 'boss' : (['prep', 'normal', 'unite', 'boss', 'bossPrep', 'pen'].includes(kind) ? kind : 'normal');
    let rect = o.rect ? normRect(o.rect) : null;
    if (k === 'prep') rect = rect ? { ...rect, r0: Math.min(rect.r0, GEO.HAND_ROW) } : null;
    // official configBlackBoard framing (render/projection.js presetCamera); the padding only matters for the
    // fitted fallback (custom rects, portrait viewports); a prep camera keeps the bench and the field clear of the HUD
    // — `shop: false` (the folded shop, public issue #5) = the official shop-collapsed camera, clear of the folded
    // shop's HUD band (re-evaluated on resize: camOpts keep the flag)
    const vk = viewKind(kind, o); // (a 'prep' camera on the boss rows = the Final Assault prep)
    // `sideBy` / `at`: the official side camera of a held or selected piece (or a battle's selected unit); `at` is a board tile, the camera's a shown one
    // (a battle's unit stands on the field's own tiles: `prepXf` is still the last prep's there)
    const at = o.at && (vk === 'prep' || vk === 'bossPrep') ? prepXf.toDisp(o.at.row, o.at.col) : o.at || null;
    return presetCamera(k, { width: sz.width, height: sz.height, padding: o.padding || defaultPadding(k, sz) }, {
      rect, side: o.side, half: !!o.half, halfOffset: o.halfOffset, shop: o.shop, fit: !!o.fit, config: stageCameraConfig(stageRec), pen: sidePen(),
      sideBy: !!o.sideBy, at,
      hud: hudBands(vk, sz, { shop: o.shop !== false && !o.at }), // a selected piece folds the bar, not the camera's height
      benchTop: tileTop('bench', stageRec), // (the official scene's pads stand higher than ours)
    });
  }

  /** The camera in use (or the one it flies to) again: the viewport, the HUD bands or the bench's height changed. */
  function reframe() {
    if (destroyed) return;
    const target = targetCamera(camKind, camOpts);
    if (camTo) camTo = target; else cam = target;
    tiles.project(cam, true);
  }

  // rows drawn per camera kind: module `bandFor`; the active field rows: module `fieldRows`

  /** @param {unknown} kind @param {CamOpts | null} [options] */
  function setCamera(kind, options) {
    if (destroyed) return false;
    /** @type {CamOpts} */
    let o = options && typeof options === 'object' ? options : {};
    const prevView = viewKind(camKind, camOpts);
    const prevBand = bandFor(prevView, sidePen()), prevField = fieldRows(prevView, sidePen());
    const nextKind = typeof kind === 'string' ? kind : 'normal';
    // the enemy pen is a detour of the prep camera: remember where it came from; the same kind asked again without
    // framing options goes back to exactly that camera (Final Assault half, shop state…)
    const framing = (/** @type {CamOpts} */ x) => Object.keys(x).some((k) => k !== 'instant' && k !== 'ms' && k !== 'turnMs' && x[k] !== undefined);
    if (viewKind(nextKind, o) === 'pen') {
      if (prevView !== 'pen') camBeforePen = { kind: camKind, opts: { ...camOpts, instant: undefined, ms: undefined, turnMs: undefined } };
    } else if (prevView === 'pen' && camBeforePen && nextKind === camBeforePen.kind && !framing(o)) {
      o = { ...camBeforePen.opts, instant: o.instant, ms: o.ms, turnMs: o.turnMs };
    }
    camKind = nextKind;
    camOpts = { ...o };
    // the field actually shown (a 'prep' camera on the boss rows is the Final Assault prep: boss field built / drawn)
    const vk = viewKind(camKind, camOpts);
    if (vk === 'prep') setPrepField(IDENTITY);
    else if (vk === 'bossPrep') setPrepField(bossPrepField(camOpts.side === 'R' ? 'R' : 'L'));
    const target = targetCamera(camKind, camOpts);
    const band = bandFor(vk, sidePen());
    const field = fieldRows(vk, sidePen());
    const focus = camRect();
    board3d?.setFocus(focus);
    camMs = Number.isFinite(o.ms) && /** @type {number} */ (o.ms) >= 0 ? /** @type {number} */ (o.ms) : (vk === 'pen' || prevView === 'pen' ? PEN_CAMERA_MS : CAMERA_MS);
    // the official rig's two clocks (stepCamera); the pen's flight is one of them
    camTurnMs = Number.isFinite(o.turnMs) && /** @type {number} */ (o.turnMs) > 0 ? o.turnMs : vk === 'pen' || prevView === 'pen' ? SIDE_BY.turnMs : 0;
    const first = firstShownCam;
    if (!parked) firstShownCam = false;
    if (o.instant || camMs === 0 || (mode === 'idle' || first) && !camTo) {
      board3d?.setArea(boardArea(vk, shownWide(), sidePen()));
      cam = target; camFrom = camTo = null;
      tiles.setView(band, focus, field);
      setPenHidden(!penShown(vk, null, sidePen()));
      setLeaderHidden(!leaderShown(vk));
      pendingView = null;
    } else {
      camFrom = cam.clone();
      camTo = target;
      camT0 = performance.now();
      // keep both fields drawn (and lit) while the camera flies between them
      tiles.setView([Math.min(prevBand[0], band[0]), Math.max(prevBand[1], band[1])], focus, [Math.min(prevField[0], field[0]), Math.max(prevField[1], field[1])]);
      board3d?.setArea(unionAreas(boardArea(prevView, shownWide(), sidePen()), boardArea(vk, shownWide(), sidePen())));
      setPenHidden(!penShown(vk, prevView, sidePen()));
      setLeaderHidden(!leaderShown(vk, prevView));
      pendingView = { band, focus, field, area: boardArea(vk, shownWide(), sidePen()), pen: penShown(vk, null, sidePen()), leader: leaderShown(vk) };
    }
    return true;
  }

  /**
   * Where the prep pieces stand (render/prepfield.js): the own board, or the player's half of the boss field in the
   * Final Assault prep. A change re-homes the pieces and re-draws the board-space highlight requests.
   * @param {PrepXf | null | undefined} xf
   */
  function setPrepField(xf) {
    const next = xf || IDENTITY;
    if (next.kind === prepXf.kind && next.side === prepXf.side) return;
    prepXf = next;
    if (mode !== 'prep') return;
    layCannons();   // (规程 m10: the rest phase's 盐坨子炮 are the prep field's)
    if (lastPrep) applyPrep(lastPrep.ps, lastPrep.o, true);
    for (const e of prepPieces) {
      const v = views.get(e.key);
      if (e.area === 'board' && v && typeof v.setDir === 'function') v.setDir(prepXf.dirToDisp(pieceDirOf(e.piece) || 'RIGHT'));
    }
    for (const [group, req] of hlReq) drawHighlight(req.tiles, req.style, group);
    faceLeader();
    syncLeaderHits();
  }

  /** @param {number} now */
  function stepCamera(now) {
    if (!camTo) return;
    const k = camMs > 0 ? Math.min(1, (now - camT0) / camMs) : 1;
    if (!cam || cam === camFrom) cam = new Camera();
    if (camTurnMs) flyRig(/** @type {Camera} */ (camFrom), camTo, easeOutQuart(k), easeOutQuart((now - camT0) / camTurnMs), cam);
    else lerpCamera(/** @type {Camera} */ (camFrom), camTo, easeInOutCubic(k), cam);
    drag.refresh(); // a held piece: the tile under a pointer that did not move changes with the camera
    if (k >= 1) {
      cam = camTo; camFrom = camTo = null;
      if (pendingView) {
        tiles.setView(pendingView.band, pendingView.focus, pendingView.field);
        board3d?.setArea(pendingView.area);
        setPenHidden(!pendingView.pen);
        setLeaderHidden(!pendingView.leader);
        pendingView = null;
        tiles.project(cam, true);
      }
    }
  }

  // ---- backdrop -------------------------------------------------------------------------------------------

  function layoutBackdrop() {
    const { width, height } = size();
    bgGrad.width = width; bgGrad.height = height;
    bgVignette.width = width; bgVignette.height = height;
    bgGrid.width = width; bgGrid.height = height;
    bgMountains.width = width; bgMountains2.width = width;
  }

  /** @param {number} t */
  function updateBackdrop(t) {
    const { height } = size();
    // horizon ≈ projection of the far rows; mountains sit behind the board
    const horizon = Math.max(0, cam.project(cam.tx, cam.ty + 16, 0).y);
    bgMountains.position.set(0, Math.min(height * 0.35, horizon) - 150);
    bgMountains2.position.set(0, Math.min(height * 0.35, horizon) - 95);
    bgMountains.tilePosition.x = -cam.tx * 12 + t * 2;
    bgMountains2.tilePosition.x = -cam.tx * 22 + 300;
    bgMountains2.tileScale.set(1.25);
    bgGrid.tilePosition.set(-cam.tx * 30, -cam.ty * 10);
  }

  // ---- stage ----------------------------------------------------------------------------------------------

  /**
   * The halves (3 | 4) of the wide 联防 field on screen (8-player mode, shared/wideField.js), else 0: the board then
   * shows the stage widened (widenStageData); every other view shows it as given.
   */
  function shownWide() {
    return mode === 'battle' && battleMeta && battleMeta.kind === 'unite' ? battleMeta.wide : 0;
  }
  /**
   * 规程: is one field on screen (the prep, a normal battle, a scouted board, the boss field) — the stage is then shown
   * with the enemy area beside the own field (app/view.js soloSideStage), as the official game does — or the two fields
   * of a 联防 battle, which stand side by side as in the frame?
   */
  function soloShown() {
    return !(mode === 'battle' && battleMeta && battleMeta.kind === 'unite');
  }
  /** The pen rect of the stage on the board when its enemy area stands beside the own field, else null (app/view.js sidePenOf). */
  function sidePen() {
    return sidePenOf(stageRec);
  }

  /** @param {{ rows?: unknown, [key: string]: unknown } | null | undefined} st */
  function setStage(st) {
    if (!st || typeof st !== 'object' || !Array.isArray(st.rows)) return false;
    stageBase = /** @type {AppStage} */ (st);
    return showStage();
  }
  /** The stage record the screen last set (view.setStage) while it is the one on the board (null: the view chose another). */
  let stageGiven = /** @type {unknown} */ (null);
  /**
   * view.setStage: the same record set again changes nothing — the board, the official scene's heights laid over it
   * and the pen stay (a view made ahead was given the stage before the screen sets it: its pen was laid out again,
   * a Spine model rebuilt per figure, on the VS screen's first frames).
   * @param {{ rows?: unknown, [key: string]: unknown } | null | undefined} st
   */
  function setStageShown(st) {
    if (destroyed) return false;
    if (st && st === stageGiven && stageBase) return true;
    const ok = setStage(st);
    stageGiven = ok ? st : null;
    return ok;
  }

  /**
   * The battle HUD's zoom (render/hud-bars.js hudUnit × this): the official HUD is screen-fixed for the official cameras,
   * so the wide 联防 field's whole-field camera (8-player mode, its tiles far smaller) shrinks it by its tile size over the
   * official 2-helper 联防 camera's [ASSUMED: no official wide field]; 1 everywhere else (a half view keeps the official zoom).
   */
  function updateHudZoom() {
    if (!shownWide() || !cam) { hudZoom = 1; return; }
    const sz = size(), key = `${sz.width}x${sz.height}`;
    const mid = (/** @type {TileRect} */ r) => [(r.c0 + r.c1) / 2, (r.r0 + r.r1) / 2];
    if (hudRef.key !== key || hudRef.stage !== stageRec) {
      const [x, y] = mid(GEO.UNITE_RECT);
      hudRef = { key, stage: stageRec, px: targetCamera('unite', {}).scaleAt(x, y) };
    }
    const [x, y] = mid(camRect());
    const k = cam.scaleAt(x, y) / hudRef.px;
    hudZoom = Number.isFinite(k) && k > 0 ? Math.min(1, Math.max(HUD_ZOOM_MIN, k)) : 1;
  }

  /** Columns of the board on screen: 21, or the wide 联防 field's 29 / 37 (tile picks reach its last column). */
  function boardCols() {
    return tiles.grid?.[0]?.length || 21;
  }

  /** Put stageBase on the board — widened while a wide 联防 field is on screen (shownWide). */
  function showStage() {
    let st = stageBase;
    if (!st) return false;
    const halves = shownWide();
    if (halves) {
      // one widened record per stage set (the game screen sets the same stage again on every change)
      if (wideMemo.base !== st || wideMemo.halves !== halves) wideMemo = { base: st, halves, out: widenStageData(st, halves) };
      st = /** @type {AppStage} */ (wideMemo.out);
    } else if (soloShown() && st.soloSide) {
      // 规程: one field on screen = the enemy area beside it (one record per stage set, like the widened one)
      if (soloMemo.base !== st) soloMemo = { base: st, out: soloSideStage(st) };
      st = /** @type {AppStage} */ (soloMemo.out);
    }
    const sideWas = stageRec?._side || '';
    const benchWas = tileTop('bench', stageRec);
    // local patch: a stage drawn from its official scene stands on the scene's tile heights (style.js tileTop)
    const hl = board3d?.highlandFor?.(/** @type {string} */ (st.id)) ?? null;
    if (hl != null && st.highlandHeight !== hl) st = { ...st, highlandHeight: hl };
    const ph = board3d?.platformFor?.(/** @type {string} */ (st.id)) ?? null;
    if (ph != null && st.platformHeight !== ph) st = { ...st, platformHeight: ph };
    const wh = board3d?.waterPlatformFor?.(/** @type {string} */ (st.id)) ?? null;
    if (wh != null && st.waterPlatformHeight !== wh) st = { ...st, waterPlatformHeight: wh };
    stageRec = st;
    tiles.setStage(st);
    fxGame.setStageTiles(stageTileFx(st)); // 2026-11-12: the tiles' map effects (规程's 草地, the 泥沼 — fxgame.js TILE_FX)
    if (mode === 'prep' && cannonStage !== (st.id ?? null)) layCannons();   // (a stage that arrives after the rest phase began)
    tiles.setBattleRect(mode === 'battle' && battleMeta ? battleMeta.rect : null);
    if (board3d) {
      board3d.setStage(st); board3d.setBattleRect(mode === 'battle' && battleMeta ? battleMeta.rect : null);
      if (board3d.warming) warm3d(board3d);
    }
    // the official scene that lands late raises the bench: the prep camera's band ends at its top
    const vkNow = viewKind(camKind, camOpts);
    if (tileTop('bench', st) !== benchWas && (vkNow === 'prep' || vkNow === 'bossPrep')) reframe(); else tiles.project(cam, true);
    // a pen laid out before the stage arrived (setPrep / a scouting board first) used the default zones and the old
    // tile heights: lay it out again on this stage
    if (penList) { const l = penList; clearPen(); setPenList(l); }
    // the pen moved with the side (规程: beside the own field ↔ above it): the built area, the drawn rows and whether the
    // pen's figures show follow the stage now on the board
    if ((st._side || '') !== sideWas) {
      const vk = viewKind(camKind, camOpts);
      board3d?.setArea(boardArea(vk, shownWide(), sidePen()));
      tiles.setView(bandFor(vk, sidePen()), camRect(), fieldRows(vk, sidePen()));
      setPenHidden(!penShown(vk, null, sidePen()));
    }
    return true;
  }

  // ---- views ----------------------------------------------------------------------------------------------

  /** @param {unknown} key */
  function dropView(key) {
    const v = views.get(key);
    if (!v) return;
    views.delete(key);
    if (hoverUnit === v) hoverUnit = null;
    // its looping status effects end with it: syncGoldenFx / syncStatusFx only see the views still in the map, so a sold or
    // rebuilt elite's prep glow kept looping where it stood (maintainer report 2026-10-09); outside a battle the particles go at once
    if (v._fxStatusOn?.size) for (const k of [...v._fxStatusOn]) fxGame.statusOff(v, k, mode !== 'battle');
    try { v.destroy(); } catch (err) { console.warn('[render] view destroy', err); }
  }

  /** @param {string} [prefix] */
  function clearViews(prefix) {
    for (const k of [...views.keys()]) if (prefix == null || String(k).startsWith(prefix)) dropView(k);
  }

  // ---- prep -----------------------------------------------------------------------------------------------

  /**
   * local patch (maintainer report 2026-10-07): an own operator / summon piece dropped in by the prep sync (bought, a
   * server-given reward, bench → board; the board again when the prep returns after a battle — not board → bench) —
   * screens/game.js plays its deploy sound. A merge's elite too, after its promotion cue. An item arriving in the hand / the
   * temp row (规程's 装备区) sounds too — bought, a reward, a strategy's grant, a "神秘顾客" handed over: the client's
   * placement sound by item type (audio.js prepDeploy; docs/rules/audio.md 「배치 효과음」). Collected while setPrep walks
   * the state and emitted after it (flushDeploys): the client sounds only the last dummy of each item type it builds for
   * one state (render/promote.js placementSoundsOf); the others are emitted `queued` (no placement sound, the rest stays).
   * An operator dropped in on a battle-field tile says its 部署 line too, whatever put it there (`built`: screens/game.js;
   * docs/rules/audio.md 「오퍼레이터 음성」) — but not the lineup restored when the own prep comes back on screen.
   * @param {PrepEntry} e @param {unknown} info
   */
  function prepDeployed(e, info) {
    deployBatch.push({ e, info });
  }
  /** @type {Array<{ e: PrepEntry, info: unknown }>} this setPrep's drop-ins with a sound (prepDeployed) */
  let deployBatch = [];
  /** @param {boolean} restored the lineup is drawn again after a battle or a scouted board (setPrep backFromBattle) */
  function flushDeploys(restored) {
    const batch = deployBatch;
    deployBatch = [];
    const sounding = placementSoundsOf(batch.map(({ e, info }) => ({ uid: e.uid, area: e.area, type: dummyTypeOf(/** @type {{ kind?: string }} */ (info)) })));
    for (const { e, info } of batch) emit('pieceDeploy', { uid: e.uid, area: e.area, unit: info, queued: !sounding.has(e.uid), built: !restored });
  }

  /** @param {PrepPiece} piece @param {string} area @param {Map<number, PrepPiece> | null} [byUid] @returns {PieceInfo} */
  function pieceInfo(piece, area, byUid = null) {
    const kind = piece.kind;
    // board pieces face their stored dir (the server default RIGHT when absent), drawn through the prep field (mirrored
    // on the right half of the Final Assault prep); bench pieces face right
    const dir = area === 'board' ? dispDir(pieceDirOf(piece) || 'RIGHT') : undefined;
    if (kind === 'item') {
      const rec = data.item(piece.id);
      const tier = rec?.tier || piece.tier || 1;
      const url = assets.itemIcon ? assets.itemIcon(rec ? { trapId: rec.trapId, iconId: rec.iconId } : piece.id) : null;
      return { kind: 'item', defId: piece.id, trapId: rec?.trapId || null, itemType: rec?.itemType || null, tier, icon: url, golden: !!(piece.golden || rec?.isGolden), color: (piece.golden || rec?.isGolden) ? 0xffc600 : TIER_COLORS[tier] || TIER_COLORS[1] };
    }
    if (kind === 'token') {
      const rec = data.token(piece.id);
      // local patch (maintainer request 2026-10-08): a summon wears its owner operator's level chip (units.js `chip`)
      const owner = Number.isInteger(piece.ownerUid) ? byUid?.get(/** @type {number} */ (piece.ownerUid)) : null;
      const orec = owner?.kind === 'chess' ? data.chess(owner.id) : null;
      // (`skin`: its owner's skinId, pieceView.skin — `mine`: an own piece, drawn in its skin whatever otherSkins says)
      return { kind: 'token', side: 'ally', defId: piece.id, spine: rec?.assets?.spine || piece.id, avatar: rec?.assets?.avatar || piece.id, tier: orec?.tier || piece.tier || 1, golden: false, chip: !!orec, dir,
        ...(typeof piece.skin === 'string' && piece.skin ? { skin: piece.skin, mine: true } : null) };
    }
    const chess = data.chess(piece.id);
    // 0.2.0 补位: a piece of a chess the player does not own (m.private.standIns) is its stand-in's model, in the hand,
    // the 临时整备区 and on the board alike (the owner's recall of the official mode, 2026-10-06)
    const si = chess && standInList.includes(chess.baseId || chess.chessId) ? data.standIn(piece.id) : null;
    // 0.2.0 自选编队: a DIY slot the player filled is its operator, on the board and on the bench alike
    const pick = chess && chess.isDiy ? diyPicks[chess.baseId || chess.chessId] : null;
    const dr = pick ? data.diy(piece.id, pick) : null;
    const rec = si || dr || chess;
    return {
      kind: 'op', side: 'ally', defId: piece.id,
      spine: rec?.assets?.spine || rec?.charId || null, avatar: rec?.assets?.avatar || rec?.charId || null,
      tier: chess?.tier || piece.tier || 1, golden: !!(piece.golden || chess?.isGolden), dir,
      ...(si ? { standInFor: si.standInFor } : null),
      ...(dr ? { diy: { charId: /** @type {DiyPick} */ (pick).charId, skillIndex: /** @type {DiyPick} */ (pick).skillIndex ?? null, uniEquipId: /** @type {DiyPick} */ (pick).uniEquipId ?? null } } : null),
      // operator skins: the outfit the player chose for the body drawn (pieceView.skin, server PlayerViews.pieceSkin)
      ...(typeof piece.skin === 'string' && piece.skin ? { skin: piece.skin, mine: true } : null),
    };
  }

  /** Board-space direction → the direction drawn (mirrored on the right half of the Final Assault prep). @param {string | undefined} d */
  function dispDir(d) { return d ? prepXf.dirToDisp(d) : d; }
  /** Board-space tile → world point of its top (the prep field transform applied). @param {number} row @param {number} col @param {boolean} [bench] @returns {WorldPt} */
  function boardWorld(row, col, bench = false) {
    const d = prepXf.toDisp(row, col);
    return { x: d.col, y: d.row, z: bench ? tileTop('bench', stageRec) : heightAt(d.row, d.col) };
  }
  /** The tile under a canvas point in BOARD space (null off-grid; an impossible tile off the player's half). @param {number} x @param {number} y */
  function pickBoardTile(x, y) {
    const t = pickTile(cam, x, y, heightAt, tiles.levels, 19, boardCols());
    if (!t || prepXf === IDENTITY) return t;
    const b = prepXf.toBoard(t.row, t.col);
    return b ? { ...t, row: b.row, col: b.col } : { row: -1, col: -1, x: t.x, y: t.y };
  }

  /** @param {PrepEntry} p @returns {WorldPt | null} */
  function slotWorld(p) {
    const h = held.get(p.uid);
    if (h) return h;
    const t = pieceTile(p);
    if (!t) return null;
    return boardWorld(t.row, t.col, p.area === 'hand' || p.area === 'temp');
  }

  /** @param {unknown} ps @param {{ editable?: unknown, canPlace?: unknown } | null} [options] */
  function setPrep(ps, options) {
    return applyPrep(ps, options, false);
  }
  /**
   * setPrep, and its re-applies from inside the view (`again`: the prep field, late assets or data changed — they keep a
   * quiet first state quiet, quietPrep).
   * @param {unknown} ps @param {{ editable?: unknown, canPlace?: unknown } | null | undefined} options @param {boolean} again
   */
  function applyPrep(ps, options, again) {
    if (destroyed) return false;
    const quiet = quietPrep;
    /** @type {{ editable?: unknown, canPlace?: unknown }} */
    const o = options && typeof options === 'object' ? options : {};
    if (mode !== 'prep') enterPrepMode();
    lastPrep = { ps, o };
    editable = !!o.editable;
    canPlaceFn = typeof o.canPlace === 'function' ? o.canPlace : null;
    drag.setCanPlace(canPlaceFn ? adaptCanPlace(canPlaceFn) : null);
    drag.setEditable(editable);
    /** @type {PrepEntry[]} */
    const list = [];
    const addList = (/** @type {unknown} */ arr, /** @type {'hand' | 'temp' | 'board'} */ area) => {
      if (!Array.isArray(arr)) return;
      arr.forEach((pc, i) => {
        if (area === 'temp' && i >= GEO.TEMP_SIZE) return; // the hidden overflow queue waits for a visible slot (upstream 92b97ecb)
        if (!pc || typeof pc !== 'object' || !Number.isInteger(pc.uid)) return;
        if (area === 'board') {
          if (!Number.isInteger(pc.row) || !Number.isInteger(pc.col)) return;
          list.push({ piece: pc, area, row: pc.row, col: pc.col, uid: pc.uid });
        } else list.push({ piece: pc, area, idx: i, uid: pc.uid });
      });
    };
    /** @type {PrivState} */
    const src = ps && typeof ps === 'object' ? /** @type {PrivState} */ (ps) : {};
    // a page's first state (quietPrep): nothing before it — no drop-in, sound, promotion or elite cue below
    if (quiet) { prepPieces = []; promoBase = []; prepSynced = false; }
    standInList = Array.isArray(src.standIns) ? src.standIns.filter((x) => typeof x === 'string') : [];
    diyPicks = src.diy && typeof src.diy === 'object' ? src.diy : {};
    ownPen = Array.isArray(src.nextEnemies) ? src.nextEnemies : null;
    setPenList(ownPen);
    addList(src.hand, 'hand');
    addList(src.temp, 'temp');
    addList(src.board, 'board');
    const seen = new Set();
    const prevBoard = new Set(prepPieces.filter((p) => p.area === 'board').map((p) => p.uid));
    // merges since the last state (render/promote.js): new elite uid → where its consumed copies stood (their views
    // still exist until the sweep below) — the elite gets the promotion cue instead of the deploy flash
    const promoFrom = new Map();
    // back in the own prep after a battle or a scouted board (the views were cleared, the pieces before it kept in
    // promoBase): the lineup drops in again; after a battle the board pieces sound their deploy (maintainer 2026-10-08
    // 「라운드 종료 후, 배치 단계 진입할때도 배치음이 나오는게 맞아」), back from a scouted board not (SCOUT_DEPLOY_SFX)
    const backFromBattle = !prepPieces.length && promoBase.length > 0;
    const backSounds = backFromBattle && (battleSincePrep || SCOUT_DEPLOY_SFX);
    battleSincePrep = false;
    scoutSeen = null; // the next look at a teammate's board drops it in again
    const before = prepPieces.length ? prepPieces : promoBase;
    promoBase = [];
    for (const [uid, copies] of promotionsOf(before, list, (id) => data.chess(id))) {
      // the consumed copies' views (gone after a battle rebuilt the scene: their slots instead) — the streaks' origins
      promoFrom.set(uid, copies.map((g) => {
        const cv = views.get(g.key);
        if (cv && !cv.destroyed) return { x: cv.x, y: cv.y, z: cv.z || 0 };
        const w = slotWorld(g);
        return w ? { x: w.x, y: w.y, z: w.z || 0 } : null;
      }).filter(Boolean));
    }
    // every elite operator piece new to the own prep (a merge's, one bought or granted elite; render/promote.js
    // newElitesOf) → screens/game.js plays ON_ACT1AUTOCHESS_CHAR_BONUS, once each, before its placement sound — the
    // client's ChessMapInfo._OnSelfGainedNewChess (docs/rules/audio.md 「배치 효과음」 「정예 합성음」). Not the first state
    // of a page (the same gate as the bench arrivals below)
    if (before.length || prepSynced) for (const uid of newElitesOf(before, list, (id) => data.chess(id))) emit('eliteGained', { uid });
    const byUid = new Map(list.map((e) => [e.uid, e.piece])); // local patch: summon → owner (pieceInfo chip)
    // kept pieces the client builds again (render/promote.js remadeOf): an in-place promotion, a board → board move or
    // turn, a move to another hand slot or back from the board — they drop in and sound their placement
    // (docs/rules/audio.md 「합성 정예의 배치음」)
    const remade = remadeOf(before, list);
    deployBatch = [];
    for (const e of list) {
      if (seen.has(e.uid)) continue; // duplicate uid in bad state: keep the first
      seen.add(e.uid);
      const key = 'p:' + e.uid;
      e.key = key;
      const info = pieceInfo(e.piece, e.area, byUid);
      // (the model is part of it: a piece whose body changes — a merge, an own 补位 / 自选 setting arriving — is rebuilt)
      // (and its skin: a skin chosen in the prep rebuilds the piece — the gate then judges it, render/skin-gate.js)
      const sig = `${info.kind}|${info.defId}|${info.golden ? 1 : 0}|${info.spine || ''}${info.chip ? '|' + info.tier : ''}${info.skin ? '|' + info.skin : ''}`; // local patch: a summon's owner chip
      /** @type {AppView | null | undefined} */
      let v = views.get(key);
      if (v && v._sig !== sig) { dropView(key); v = null; }
      const w = slotWorld(e);
      if (!w) continue;
      // a piece new to the player on a bench or overflow slot (ON_SELF_GAIN_NEW_CHESS, a merge's elite too): the slot's flash
      if ((before.length || prepSynced) && e.area !== 'board' && !before.some((g) => g.uid === e.uid)) fxGame.playOnTile(PREP_FX_BUNDLE, PREP_FX.gain, w);
      if (!v) {
        // board pieces are built facing their stored dir (no Front → Back swap after every round's rebuild)
        const full = { ...info, id: key, uid: e.uid, x: w.x, y: w.y, facing: info.dir === 'LEFT' ? -1 : 1, maxHp: 1 };
        v = info.kind === 'item' ? new ItemView(ctx, full) : new UnitView(ctx, full, { prep: true });
        v._sig = sig;
        v.setWorld(w.x, w.y, w.z);
        views.set(key, v);
        if (promoFrom.has(e.uid)) {
          // a merge's elite: on the tile of the deployed copy it replaced, or on its bench slot; its placement sound
          // after the cue (a new instance's new dummy: ON_UNIT_BORN, docs/rules/audio.md 「합성 정예의 배치음」)
          if (e.area === 'board') v.onDeploy?.();
          fx.promote(v, promoFrom.get(e.uid).filter((/** @type {WorldPt} */ f) => Math.abs(f.x - w.x) + Math.abs(f.y - w.y) > 1e-3));
          prepDeployed(e, info);
          promotions.push({ uid: e.uid, id: e.piece.id, area: e.area, row: e.row ?? null, col: e.col ?? null, idx: e.idx ?? null, copies: promoFrom.get(e.uid).length });
          if (promotions.length > 20) promotions.shift();
        } else if (e.area === 'board' && ((prevBoard.size && !prevBoard.has(e.uid)) || (prepSynced && !before.length))) { v.onDeploy?.(); fx.deploy(v); prepDeployed(e, info); }
        else if ((before.length || prepSynced) && (e.area === 'hand' || e.area === 'temp') && !before.some((g) => g.uid === e.uid)) { v.onDeploy?.(); fx.deploy(v); prepDeployed(e, info); } // local patch: onDeploy — a bench arrival drops in too
        else if (remade.has(e.uid)) { v.onDeploy?.(); fx.deploy(v); prepDeployed(e, info); } // its body changed: an in-place promotion
        // the whole lineup drops in again (maintainer 2026-10-08 「공식은 배치 연출이 있어」; the bench too [추정: the client's
        // prep pieces are dummies made on their tile / slot]), the board pieces with their sound
        else if (backFromBattle) { v.onDeploy?.(); fx.deploy(v); if (e.area === 'board' && backSounds) prepDeployed(e, info); }
      } else {
        const prevHome = v._home;
        const moved = !prevHome || prevHome.x !== w.x || prevHome.y !== w.y || prevHome.z !== w.z;
        if (quiet) {
          // a page's first state (quietPrep): kept from the parked prep, set on its slot without a slide or drop-in
          pending.delete(key);
          v._tween = null; v.lift = 0; v.x = w.x; v.y = w.y; v.z = w.z;
        } else if (dragState && dragState.key === key) {
          dragState.home = w;                       // being dragged: only its home slot changes
          if (v instanceof ItemView) { v.x = w.x; v.y = w.y; v.z = w.z; } // an item stays in its slot (its copy is dragged)
        } else if (pending.has(key) && !moved && !splitLanded(e, pending.get(key).board, list) && !(e.area === 'board' && !prevBoard.has(e.uid)) && !remade.has(e.uid)) {
          // dropped, but this state predates the server applying the move: stay at the drop target. Not a piece this
          // state shows newly on the board — the move was applied (the direction wheel's holdPiece already made the
          // tile its home, so `moved` is false): it drops in with its sound below (maintainer 2026-10-08 「오퍼를 벤치에서
          // 보드에 배치시, 배치 효과음이 안나와」); nor one moved or turned on the board against the previous state (remade)
        } else {
          pending.delete(key);
          if (moved || Math.abs(v.x - w.x) + Math.abs(v.y - w.y) > 1e-3) v._tween = { fx: v.x, fy: v.y, fz: v.z, tx: w.x, ty: w.y, tz: w.z, t: 0 };
          v.lift = 0;
          /** @type {boolean | void} */
          let dropped = false; // local patch: the official drop-in (units.js onDeploy → true)
          if (e.area === 'board' && !prevBoard.has(e.uid) && v.onDeploy) { dropped = v.onDeploy(); fx.deploy(v); prepDeployed(e, info); }
          // a board → board move, a swap, a turn, a move to another hand slot, a return from the board: the client's new
          // dummy on its tile (remade) drops in with its sound (an item has no drop-in: its flash and sound)
          else if (remade.has(e.uid)) { dropped = v.onDeploy?.(); fx.deploy(v); prepDeployed(e, info); }
          // local patch: the drop-in starts on the target tile — no slide from where it was
          if (dropped === true) { v._tween = null; v.x = w.x; v.y = w.y; v.z = w.z; }
        }
      }
      v._home = w;
      v.dimmed = false;
      if (info.kind === 'item' && v.setIcon) v.setIcon(info.icon); // an icon the manifest named late (onAssets)
      // (a token piece always carries its count: server match/player/views.js)
      if (v.setCount) v.setCount(e.piece.kind === 'token' ? /** @type {number} */ (e.piece.count) : 0);
      if (v.setItems) v.setItems(Array.isArray(e.piece.items) ? e.piece.items.map((it) => { const r = data.item(it?.id); return assets.itemIcon ? assets.itemIcon(r ? { trapId: r.trapId, iconId: r.iconId } : it?.id) : null; }) : []);
      if (v.setEquip) v.setEquip(Array.isArray(e.piece.items) ? e.piece.items.map((it) => !!data.item(it?.id)?.isGolden) : [], equipSlotsOf(e.piece.id)); // local patch: official equip bar (hud-bars.js)
      v._showFacing = e.area === 'board';
      // the stored facing (a piece held by the direction step shows the wheel's preview instead)
      if (e.area === 'board' && info.dir && !held.has(e.uid) && typeof v.setDir === 'function') v.setDir(info.dir);
    }
    flushDeploys(backFromBattle); // the placement sounds of this state: the last of each item type (prepDeployed)
    for (const k of [...views.keys()]) if (String(k).startsWith('p:') && !seen.has(Number(String(k).slice(2)))) dropView(k);
    // the 外勤医疗 reserve medic stands on the field in prep but is no board piece (upstream PR #451): its board-space
    // slot goes to the displayed half like the own pieces; the boss round's pair partner's board on its half of the boss
    // field (item 51) is already in field coordinates — both display only
    const mapChars = Array.isArray(src.prepMapChars) ? src.prepMapChars.map((u) => {
      if (!u || !Number.isInteger(u.x) || !Number.isInteger(u.y)) return null;
      const p = prepXf.toDisp(u.y, u.x), dir = prepXf.dirToDisp(u.dir);
      return { ...u, x: p.col, y: p.row, dir, facing: dir === 'LEFT' ? -1 : 1 };
    }).filter(Boolean) : [];
    syncMates([...mapChars, ...(prepXf.kind === 'bossPrep' && src.bossMate && Array.isArray(src.bossMate.units) ? src.bossMate.units : [])]);
    // 2026-11-12 (render/fxband.js, docs/rules/fx.md 「규정 액티브 전략의 표식·칸 이펙트」): 规程's marks — the operators'
    // effects (synced every frame), the tiles' floors, and 宝藏探机's chests standing on their tiles
    const marks = bandMarksOf(src);
    bandMarkUids = bandMarkFxByUid(marks);
    bandTiles = bandTileFx(marks).map((t) => ({ bundle: t.bundle, name: t.name, ...boardWorld(t.row, t.col) }));
    warnTiles = tempWarnTiles(list, src.bag);
    bandSync = true;
    syncChests(Array.isArray(src.bandSkill?.chests) ? src.bandSkill.chests : []);
    prepPieces = list.filter((e) => e.key && views.has(e.key));
    if (prepPieces.length === seen.size) prepSynced = true; // local patch: every piece found its slot (the scene is up)
    if (dragState && !views.has(dragState.key)) { drag.reset(); endDragVisual(false); }
    holdScene(false); // the prep pieces reference their models now (a battle's hold ends here)
    if (!parked && !again) quietPrep = false; // the screen's own first state was this one
    wakeParked(); // parked: the new pieces' models load and their textures go up (firstFrames)
    return true;
  }

  /**
   * 2026-11-12 (docs/rules/fx.md 「규정 액티브 전략의 표식·칸 이펙트」): 宝藏探机's chests on the own board in the prep
   * (m.private.bandSkill.chests [{ row, col, enemyId }], board space) — read-only 'c:<row>,<col>' views drawn as their enemy
   * record's model (deviceInfo), never picked or dragged; rebuilt when the record changes.
   * @param {({ row: number, col: number, enemyId: string } | null | undefined)[]} list
   */
  function syncChests(list) {
    const keep = new Set();
    for (const ch of list) {
      if (!ch || !Number.isInteger(ch.row) || !Number.isInteger(ch.col) || typeof ch.enemyId !== 'string') continue;
      const w = boardWorld(ch.row, ch.col);
      const id = `c:${ch.row},${ch.col}`;
      keep.add(id);
      /** @type {AppView | null | undefined} */
      let v = views.get(id);
      if (v && v._sig !== ch.enemyId) { dropView(id); v = null; }
      if (v) { v.setWorld(w.x, w.y, w.z); continue; }
      v = new UnitView(ctx, deviceInfo({ id, kind: 'device', side: 'ally', defId: ch.enemyId, x: w.x, y: w.y, facing: 1, maxHp: 1 }), { prep: true });
      v._sig = ch.enemyId;
      v.setWorld(w.x, w.y, w.z);
      v._showFacing = false;
      views.set(id, v);
    }
    for (const k of [...views.keys()]) if (String(k).startsWith('c:') && !keep.has(k)) dropView(k);
  }
  /**
   * 2026-11-12: a device made of an enemy record (宝藏探机's chest, enemy_9038_achest: an ally unit of the client) is drawn
   * as that enemy's model — the walking-ally path (UnitInfo `walks`: the record's model, size and bindings, an ally's
   * bars) — with the record's names; any other device stays a DeviceView box.
   * @param {UnitInfo} info
   */
  function deviceInfo(info) {
    return deviceAsEnemy(info, info.kind === 'device' && info.defId ? data.enemy(info.defId) : null);
  }

  /**
   * The 外勤医疗 reserve medic (m.private prepMapChars) and the pair partner's pieces in the Final Assault / Hidden Core
   * prep (m.private bossMate units: UnitInfo in boss-field coordinates, facing as the battle will place them): read-only
   * 'm:<uid>' views — not prep pieces, so they are never picked, dragged or swept with the own ones; a view is rebuilt
   * when its body, tile or facing changes.
   * @param {({ uid?: unknown, [key: string]: unknown } | null | undefined)[]} units
   */
  function syncMates(units) {
    const keep = new Set();
    for (const u of units) {
      const info = u && Number.isInteger(u.uid) ? renderInfo({ ...u, id: `m:${u.uid}` }) : null;
      if (!info) continue;
      keep.add(info.id);
      const sig = `${info.defId}|${info.golden ? 1 : 0}|${info.spine || ''}|${info.x},${info.y}|${info.dir || ''}|${(info.items || []).join(',')}`;
      /** @type {AppView | null | undefined} */
      let v = views.get(info.id);
      if (v && v._sig !== sig) { dropView(info.id); v = null; }
      if (v) continue;
      v = new UnitView(ctx, { ...info, maxHp: 1 }, { prep: true });
      v._sig = sig;
      v.setWorld(info.x, info.y, heightAt(info.y, info.x));
      if (info.dir && typeof v.setDir === 'function') v.setDir(info.dir);
      v._showFacing = true;
      if (v.setItems && Array.isArray(info.items) && info.items.length) {
        v.setItems(info.items.map((it) => { const r = data.item(it); return assets.itemIcon ? assets.itemIcon(r ? { trapId: r.trapId, iconId: r.iconId } : it) : null; }));
        // the official equip bar like the own pieces (LOCAL-PATCH.md 「전투 화면 UI」; 0.2.0 merge)
        if (v.setEquip) v.setEquip(info.items.map((it) => !!data.item(it)?.isGolden), equipSlotsOf(info.defId));
      }
      views.set(info.id, v);
    }
    for (const k of [...views.keys()]) if (String(k).startsWith('m:') && !keep.has(k)) dropView(k);
  }

  /**
   * A summon stack of several copies (凯瑟琳's 2 devices, user playtest #6) dropped on a board tile stays in the hand
   * and one copy — a new piece of the same token — lands there: the state already shows the move, the stack goes home.
   * @param {PrepEntry} e @param {{ row: number, col: number } | null | undefined} tile @param {PrepEntry[]} list
   */
  function splitLanded(e, tile, list) {
    if (!tile || !e || e.piece?.kind !== 'token' || e.area === 'board') return false;
    return list.some((x) => x.area === 'board' && x.uid !== e.uid && x.piece?.kind === 'token' && x.piece.id === e.piece.id && x.row === tile.row && x.col === tile.col);
  }

  /** @param {Function} fn @returns {CanPlace} */
  function adaptCanPlace(fn) {
    if (fn.length >= 3) return (piece, row, col, target) => !!fn(piece, row, col, target);
    return (piece, row, col, target) => !!fn(piece.uid, target, piece);
  }

  function enterPrepMode() {
    mode = 'prep';
    held.clear();
    overlaps.clear();
    clearViews();
    skinGate.scene(); // the skins of this prep are judged by the cache and the setting as they are now
    infos.clear();
    gone.clear();
    battleMeta = null;
    if (stageRec?._wide || (!!stageRec?.soloSide && stageRec._side !== 'solo')) showStage();
    interp.reset();
    fx.clear(); fxGame.clear(); // local patch
    fxGame.prewarm(); // 2026-10-27: the effect layer and its shaders ready before the battle (render/fxgame.js)
    prewarmEpRings(P, assets); // 2026-11-15: an element's first hit finds the official ring loaded (no stand-in row first)
    battleCursors.clear();
    meleePending.clear();
    swingStrikes.clear();
    consumedIds.clear();
    tiles.setBattleRect(null);
    board3d?.setBattleRect(null);
    clearHl();
    layCannons();   // 2026-12-05: 规程 m10's 盐坨子炮 shoot through the rest phase too (no damage)
  }

  // ---- enemy preview pen (render/pen.js) -----------------------------------------------------------------------

  /** Show a preview list (m.private.nextEnemies shape) in the pen; null / [] empties it. Unchanged lists are kept. @param {PenItem[] | null | undefined} list */
  function setPenList(list) {
    const sig = Array.isArray(list) && list.length ? penSignature(list) : '';
    if (sig === penSig) return;
    clearPen();
    penSig = sig;
    penList = sig ? list : null;
    if (!sig) return;
    // the leader with a spawn tile stands on the boss field (setLeader), not in the pen
    const stand = leaderStand(list, (k) => data.enemy(k)?.hitArea ?? null, hitTiles);
    setLeader(stand);
    const pen = layoutPen(stand ? /** @type {PenItem[]} */ (list).filter((e) => e !== stand.entry) : list, { stage: stageRec });
    for (const f of pen.figures) {
      const rec = data.enemy(f.enemyKey);
      const rank = rec?.rank;
      const info = {
        id: 'e:' + f.key, kind: 'enemy', side: 'enemy', defId: f.enemyKey, enemyKey: f.enemyKey, preview: true, name: rec?.name || f.enemyKey,
        tier: f.boss || rank === 'BOSS' ? 3 : f.elite || rank === 'ELITE' ? 2 : 1, golden: false,
        spine: rec?.spine || f.enemyKey, avatar: rec?.iconId || rec?.avatar || f.enemyKey,
        x: f.x, y: f.y, facing: -1, maxHp: 1, boss: !!f.boss, motion: f.fly ? 'FLY' : undefined,
        grant: f.grant || undefined,   // the 赋予 card on it: its detail card names the effect (ui/detailPanel.js)
      };
      const v = new UnitView(ctx, info, { prep: true, lod: 'idle' });
      v.setWorld(f.x, f.y, heightAt(f.row, f.col));
      v.fadeIn = 0;
      penViews.set(info.id, v);
      if (penHidden) hidePenView(v, true);
      if (f.mark) {
        if (!penLabels) {
          const hex = /^#([0-9a-f]{6})$/i.exec(getComputedStyle(document.documentElement).getPropertyValue('--ascension').trim());
          penLabels = createPenLabels(P, layers.bars, hex ? { color: parseInt(hex[1], 16) } : {});
        }
        penLabels.add(v, t(PEN_WORD[f.mark]));
      }
    }
  }

  /** Hide (or show again) the pen's figures: only the pen camera shows them (see the header). @param {unknown} hidden */
  function setPenHidden(hidden) {
    penHidden = !!hidden;
    for (const v of penViews.values()) hidePenView(v, penHidden);
  }
  /** @param {UnitView} v @param {boolean} hidden */
  function hidePenView(v, hidden) {
    if (!v || v.destroyed) return;
    if (hidden) {
      for (const k of /** @type {const} */ (['root', 'hud', 'shadow', 'facingArrow', 'blockIcon'])) if (v[k]) v[k].visible = false;
    } else {
      v.culled = undefined; // viewport culling decides the visibility again — now (fresh screen geometry for hit tests)
      try { v.update(0, cam, clock); } catch { /* the next frame retries */ }
    }
  }

  function clearPen() {
    penLabels?.clear();
    for (const v of penViews.values()) { try { v.destroy(); } catch { /* ignore */ } }
    penViews.clear();
    penSig = null;
    penList = null;
    clearLeader();
  }

  /**
   * The round's leader standing on the boss field in the Final Assault / Hidden Core prep (`stand`: prepfield.js
   * leaderStand; see the header) or none. Kept while the same leader stands on the same tile.
   * @param {ReturnType<typeof leaderStand>} stand
   */
  function setLeader(stand) {
    const key = stand ? `${stand.entry.enemyKey}@${stand.row},${stand.col}` : null;
    if ((leader ? leader.key : null) === key) return;
    clearLeader();
    if (!stand) return;
    const k = stand.entry.enemyKey;
    const rec = data.enemy(k);
    // not a prep view: a giant boss shows its panel (full: the round has not begun); another boss at full HP has no bar
    const v = new UnitView(ctx, {
      id: 'leader:' + k, kind: 'enemy', side: 'enemy', defId: k, enemyKey: k, preview: true, name: rec?.name || k, tier: 3, golden: false,
      spine: rec?.spine || k, avatar: rec?.iconId || rec?.avatar || k, x: stand.col, y: stand.row, facing: -1, maxHp: 1, boss: true,
    });
    v.setWorld(stand.col, stand.row, heightAt(stand.row, stand.col));
    v.fadeIn = 0;
    leader = { key, view: v, stand, area: rec?.hitArea ?? null };
    faceLeader();
    if (leaderHidden) hidePenView(v, true);
    syncLeaderHits();
  }
  /** The leader faces the player's half of the boss field (left half → left) [ASSUMED look]. */
  function faceLeader() { if (leader) leader.view.visFacing = prepXf.side === 'R' ? 1 : -1; }
  function clearLeader() {
    if (!leader) return;
    try { leader.view.destroy(); } catch { /* ignore */ }
    leader = null;
    syncLeaderHits();
  }
  /** @param {unknown} hidden */
  function setLeaderHidden(hidden) {
    leaderHidden = !!hidden;
    if (leader) hidePenView(leader.view, leaderHidden);
    syncLeaderHits();
  }
  /**
   * The giant boss on the field: the leader standing in the boss-field prep, in battle the last one to come that is
   * alive (the client records one, from its entry to its end) → its tiles, or [].
   * @returns {number[][]}
   */
  function giantBossTiles() {
    /** @param {string} key @param {number} x @param {number} y */
    const of = (key, x, y) => { const rec = data.enemy(key); return giantBossOf(rec) ? locateTiles(x, y, rec?.hitArea) : []; };
    if (mode === 'prep') return leader && !leaderHidden && prepXf.kind === 'bossPrep' ? of(leader.stand.entry.enemyKey, leader.stand.col, leader.stand.row) : [];
    /** @type {number[][]} */
    let out = [];
    if (mode === 'battle') for (const v of views.values()) if (v.isEnemy && v.alive) { const t = of(v.info.defId, v.x, v.y); if (t.length) out = t; }
    return out;
  }
  /** A giant boss' tiles striped while a unit's range shows (LEADER_HIT_STYLE; docs/rules/render.md 「거대 보스가 차지하는 칸」). */
  function syncLeaderHits() {
    if (!tiles) return;
    const { group } = LEADER_HIT_STYLE, over = LEADER_OVERLAP_STYLE.group;
    const list = [...hlReq.keys()].some((g) => RANGE_GROUPS.has(g)) ? giantBossTiles() : [];
    if (board3d?.overlay) {
      tiles.clearHighlights(group); tiles.clearHighlights(over);
      const had = overlay3d.delete(group);
      if (list.length) overlay3d.set(group, list);
      if (had || list.length) syncOverlay3d();
      return;
    }
    if (!list.length) { tiles.clearHighlights(group); tiles.clearHighlights(over); return; }
    const inRange = new Set([...hlReq.keys()].filter((g) => RANGE_GROUPS.has(g)).flatMap((g) => tiles.highlights.get(g)?.tiles || []).map(String));
    const hit = (/** @type {number[]} */ t) => inRange.has(String(t));
    tiles.setHighlights(list.filter((t) => !hit(t)), LEADER_HIT_STYLE, group, { stripes: true });
    tiles.setHighlights(list.filter(hit), LEADER_OVERLAP_STYLE, over, { stripes: true });
  }
  /** The leader under a canvas point (its drawn body or hit area, like a battle enemy), or null. @param {number} x @param {number} y */
  function leaderAt(x, y) {
    if (!leader || leaderHidden) return null;
    const u = pickUnitOf(leader.view, true, leader.area);
    return u && pickBattle([u], groundTile(x, y), x, y) ? leader.view : null;
  }

  /** The pen enemy under a canvas point: a figure on the tile under it (render/pick.js; ≤ 3 idle per pen tile). @param {number} x @param {number} y */
  function penUnitAt(x, y) {
    if (penHidden) return null;
    const units = [];
    for (const v of penViews.values()) { const u = pickUnitOf(v); if (u) units.push(u); }
    const hit = pickOnTile(units, groundTile(x, y));
    return hit ? hit.ref : null;
  }

  /** @param {{ info: Record<string, unknown> }} v @param {{ button: number, clientX: number, clientY: number }} e */
  function emitPenClick(v, e) {
    const info = { ...v.info };
    emit('pieceClick', { enemyKey: info.enemyKey, preview: true, unit: info, unitId: null, uid: null, button: e.button, detail: e.button === 2, clientX: e.clientX, clientY: e.clientY });
  }

  // ---- drag & pointer ----------------------------------------------------------------------------------------

  /** The display tile under a canvas point (raised tops first) and the point on its top (world x, y), or null. @param {number} x @param {number} y */
  function groundTile(x, y) {
    const t = pickTile(cam, x, y, heightAt, tiles.levels, 19, boardCols());
    return t ? { row: t.row, col: t.col, x: t.x, y: t.y } : null;
  }

  /** The prep piece under a canvas point: the one on the tile under it (render/pick.js; board, bench and temp rows). @param {number} x @param {number} y @returns {HitPiece | null} */
  function pieceAt(x, y) {
    if (mode !== 'prep') return null;
    const units = [];
    for (const e of prepPieces) {
      const u = pickUnitOf(views.get(e.key));
      if (u) units.push(Object.assign(u, { entry: e }));
    }
    const best = pickOnTile(units, groundTile(x, y))?.entry;
    if (!best) return null;
    return { uid: best.uid, kind: best.piece.kind, id: best.piece.id, area: best.area, idx: best.idx, row: best.row, col: best.col, piece: best.piece, draggable: true };
  }

  const drag = createDragController({
    hitPiece: (x, y) => pieceAt(x, y),
    pickTile: (x, y) => pickBoardTile(x, y),
    isOverCanvas: (cx, cy) => {
      try { const el = document.elementFromPoint(cx, cy); return !el || el === canvas; } catch { return true; }
    },
    emit: (name, payload) => onDragEvent(name, /** @type {DragEv} */ (payload)),
  });

  /** @param {HitPiece | null | undefined} p */
  function publicPiece(p) {
    if (!p) return p;
    return { ...p.piece, area: p.area, idx: p.idx, row: p.row, col: p.col };
  }

  /** @param {string} name @param {DragEv} payload */
  function onDragEvent(name, payload) {
    const out = payload && payload.piece ? { ...payload, piece: publicPiece(payload.piece) } : payload;
    switch (name) {
      case 'pieceDragStart': startDragVisual(payload); break;
      case 'pieceDragMove': moveDragVisual(/** @type {DragEv & { x: number, y: number }} */ (payload)); return; // internal
      case 'pieceDrop': dropDragVisual(payload); break;
      case 'pieceDragEnd': if (!payload.dropped) endDragVisual(true); else clearHl('dragTarget'); break;
      case 'pieceHover': {
        for (const e of prepPieces) { const v = views.get(e.key); if (v) v.setHover(e.uid === payload.uid); }
        break;
      }
      default: break;
    }
    emit(name, out);
    // after the UI's own handlers: a drop that opened the direction wheel (holdPiece) keeps the piece's home mark
    if (name === 'pieceDragEnd' && payload) releaseHome(payload.uid);
  }

  /**
   * Take away a prep piece's home mark (UnitView.markHome) once it is neither dragged nor held by the direction wheel:
   * the official drag state's exit (the drop with no direction to choose, the direction chosen or the step cancelled).
   * @param {unknown} uid
   */
  function releaseHome(uid) {
    if (held.has(uid) || (dragState && dragState.uid === uid)) return;
    const v = views.get('p:' + uid);
    if (v && typeof v.clearHome === 'function') v.clearHome();
  }

  /** Give the piece a held one stood over (holdPiece) its colour back: the client's `_RevertBattleOverlap`. @param {unknown} uid */
  function unOverlap(uid) {
    const k = overlaps.get(uid);
    if (k == null) return;
    overlaps.delete(uid);
    const v = views.get(k);
    if (v && typeof v.setOverlap === 'function') v.setOverlap(false);
  }

  /** Group key of a highlight request (render/tiles.js setHighlights rule). @param {HlStyleReq | null | undefined} style @param {string | null} [group] @returns {string} */
  function hlKey(style, group) {
    return group || (typeof style === 'object' && style ? style.group : null) || (typeof style === 'string' ? style : 'custom');
  }
  /**
   * Draw a BOARD-space highlight group: range previews never light the bench / temp pads (rows 7–8: no battle
   * happens there), the prep field transform maps the tiles onto the boss field in the Final Assault prep, and the 2D
   * board stripes range previews under the units (the 3D board gets them from the direction wheel's layer).
   * @param {HlTiles | null | undefined} list @param {HlStyleReq} style @param {string | null} [group]
   */
  function drawHighlight(list, style, group) {
    const key = hlKey(style, group);
    const range = RANGE_GROUPS.has(key) || style === 'range';
    let t = tilesToDisp(IDENTITY, list);
    if (range) t = t.filter(([r]) => r !== GEO.HAND_ROW && r !== GEO.TEMP_ROW);
    if (mode === 'prep' && prepXf !== IDENTITY) t = tilesToDisp(prepXf, t);
    // local patch (LOCAL-PATCH.md 「배치 UI」): on the 3D board the deploy tiles and the range previews are the official
    // overlays drawn in the board itself (board3d/tileOverlay.js); the white drop-target / drag-origin marks are not shown
    if (board3d?.overlay && (key === 'legal' || (range && key !== 'rangeStand') || key === 'dragFrom' || (key === 'dragTarget' && style !== 'illegal'))) {
      tiles.clearHighlights(key);
      if (key === 'dragFrom' || key === 'dragTarget') return;
      overlay3d.set(key, t);
      // a heal range (a medic's: the style's `heal`) is striped blue, a skill's range (`skill`) red
      // (board3d/tileOverlay.js STRIPES)
      const tone = style && typeof style === 'object' ? (style.skill ? 'skill' : style.heal ? 'heal' : null) : null;
      if (tone) overlayTone.set(key, tone); else overlayTone.delete(key);
      syncOverlay3d();
      return;
    }
    if (overlay3d.delete(key)) syncOverlay3d();
    tiles.setHighlights(t, style, key, { stripes: range && key !== 'rangeStand' && !board3d });
  }
  /** local patch: the 3D overlay groups → the board's tint ('legal') and stripes (every range group). */
  function syncOverlay3d() {
    const o = board3d?.overlay;
    if (!o) return;
    // local patch: the bench slots get their own (teal) tint — rows 7 / 8 are the bench only in the normal prep (the Final Assault
    // prep maps the board onto the boss field and drops them)
    const legal = overlay3d.get('legal') || [];
    const isBench = (/** @type {number[]} */ [r]) => prepXf === IDENTITY && (r === GEO.HAND_ROW || r === GEO.TEMP_ROW);
    o.setTint(legal.filter((/** @type {number[]} */ t) => !isBench(t)), heightAt);
    o.setBenchTint?.(legal.filter(isBench), heightAt);
    const ranges = [];
    for (const [g, t] of overlay3d) if (g !== 'legal' && g !== LEADER_HIT_STYLE.group) ranges.push({ tiles: t, tone: overlayTone.get(g) });
    const { attack, heal, skill, overlap } = stripeLayers(ranges, overlay3d.get(LEADER_HIT_STYLE.group));
    o.setStripes(attack, heightAt, heal, skill, overlap);
  }
  /** @param {string} [group] */
  function clearHl(group) {
    if (group) hlReq.delete(group); else hlReq.clear();
    if (group ? overlay3d.delete(group) : overlay3d.size) { // local patch: the 3D overlay groups (a clear-all keeps the
      if (!group) { //                                            deploy tiles of a piece held by the direction step)
        overlay3d.clear();
        if (legalKeep && held.has(legalKeep.uid) && !dragState) overlay3d.set('legal', legalKeep.tiles);
      }
      syncOverlay3d();
    }
    tiles.clearHighlights(group);
    syncLeaderHits();
  }

  /** Every tile effect of the prep now, in world space: 规程's marks, the overflow warnings, the drag's hint and bench frame. */
  function prepTileFx() {
    /** @type {{ bundle: string, name: string, x: number, y: number, z: number, id?: string }[]} */
    const out = [...bandTiles];
    for (const t of warnTiles) out.push({ bundle: PREP_FX_BUNDLE, name: PREP_FX.warning, ...boardWorld(t.row, t.col, true) });
    const t = prepDrag?.tile;
    if (t) out.push({ bundle: PREP_FX_BUNDLE, name: PREP_FX.place, id: 'drag', ...boardWorld(t.row, t.col, t.bench) });
    if (prepDrag?.deck) out.push({ bundle: PREP_FX_BUNDLE, name: PREP_FX.deck, ...boardWorld(GEO.HAND_ROW, 0, true), x: deckFrameCol(prepXf.toDisp) });
    return out;
  }
  /**
   * The drag's tile effects go as the piece is neither dragged nor held by the direction step (the client's drag state's
   * exit). A drop's own handlers open that step (holdPiece) before the next frame, so a drop that opens none — a summon
   * placed without a direction — ends them at once.
   */
  function stepPrepDrag() {
    if (!prepDrag || dragState || held.has(prepDrag.uid)) return;
    prepDrag = null; bandSync = true;
  }

  /** @param {DragPiece} piece */
  function legalTiles(piece) {
    const fn = canPlaceFn ? adaptCanPlace(canPlaceFn) : null;
    if (!fn) return [];
    const out = [];
    const F = GEO.FIELD;
    for (let r = F.r0; r <= F.r1; r++) for (let c = F.c0; c <= F.c1; c++) {
      try { if (fn(piece, r, c, { area: 'board', row: r, col: c })) out.push([r, c]); } catch { /* illegal */ }
    }
    // the official drag lights every hand tile, whatever it may take (AutoChessGameMode.TrySetTileHighlightType)
    for (let i = 0; i < GEO.HAND_SIZE; i++) out.push([GEO.HAND_ROW, i]);
    return out;
  }

  /** @param {DragEv} p */
  function startDragVisual(p) {
    const key = 'p:' + p.uid;
    const v = views.get(key);
    if (!v) return;
    prepDrag = { uid: p.uid, tile: null, deck: deckFrameOn(prepPieces, p.uid) };
    bandSync = true;
    dragState = { uid: p.uid, key, view: v, from: p.from, home: v._home || { x: v.x, y: v.y, z: v.z } };
    if (v instanceof ItemView) {
      // an item stays in its slot, ringed, while an outline-less copy follows the pointer (official prep screen;
      // units.js ItemView holdAt)
      v.holdAt(p.x ?? v.screen.x, p.y ?? v.screen.y);
    } else {
      // the official drag keeps the character on its tile, greyed and outlined, while an opaque copy is carried (render/
      // home-mark.js; docs/rules/ui.md 「배치 UI」): ours moves the view itself and leaves its picture there
      if (typeof v.markHome === 'function') v.markHome();
      v.lift = 0.3;
      v._tween = null;
    }
    const t = pieceTile(p.piece);
    if (t) drawHighlight([[t.row, t.col]], 'hover', 'dragFrom');
    drawHighlight(legalTiles(/** @type {HitPiece} */ (p.piece)), 'legal', 'legal');
  }

  /** @param {DragEv & { x: number, y: number }} p */
  function moveDragVisual(p) {
    if (!dragState) return;
    const v = dragState.view;
    const item = v instanceof ItemView;
    if (item) v.holdAt(p.x, p.y);
    // a unit over a legal drop target — the tile under the pointer, on the board or the bench (render/drag.js
    // dragStandTile) — stands on it, lifted, as in the official deploy drag (the owner's recording of 2026-10-09): the
    // world point the drop tween goes to (boardWorld, the prep field transform applied), set at once, no tween
    const stand = item ? null : dragStandTile(p);
    if (item) { /* the copy is placed by the view itself (ItemView _placeCopy) */ } else if (stand) {
      const w = boardWorld(stand.row, stand.col, stand.bench);
      v.x = w.x; v.y = w.y; v.z = w.z;
    } else {
      // otherwise held under the pointer (the player still sees what they carry): a unit with its drawn (lifted) feet
      // DRAG_HOLD_TILES of its own px per tile below it (the scale at the pointer's ground, refined once at the feet)
      const g = cam.unproject(p.x, p.y, 0);
      const hold = DRAG_HOLD_TILES;
      const s0 = g ? cam.scaleAt(g.x, g.y, 0) : cam.scale;
      const t = pickTile(cam, p.x, p.y + hold * s0, heightAt, tiles.levels, 19, boardCols());
      const z = t ? heightAt(t.row, t.col) : 0;
      const up = z + (v.lift || 0) + (v.hover || 0);
      let w = cam.unproject(p.x, p.y + hold * s0, up);
      if (w) w = cam.unproject(p.x, p.y + hold * cam.scaleAt(w.x, w.y, up), up) || w;
      if (w) {
        v.x = Math.max(-1, Math.min(21, w.x));
        v.y = Math.max(-1, Math.min(19, w.y));
        v.z = z;
      }
    }
    const hint = placeHintTile(p, dragState.from);
    if (prepDrag && (hint?.row !== prepDrag.tile?.row || hint?.col !== prepDrag.tile?.col)) { prepDrag.tile = hint; bandSync = true; }
    // the drop target (p.target, highlighted) is the tile under the pointer
    if (p.target && p.target.area !== 'temp') {
      const r = p.target.area === 'board' ? p.target.row : GEO.HAND_ROW;
      const c = p.target.area === 'board' ? p.target.col : /** @type {{ idx: number }} */ (p.target).idx;
      drawHighlight([[r, c]], p.legal ? 'target' : 'illegal', 'dragTarget');
    } else clearHl('dragTarget');
  }

  /** @param {DragEv} p */
  function dropDragVisual(p) {
    if (!dragState) return;
    const v = dragState.view;
    /** the drop target (`onTile`: a board tile or a hand slot) */
    const t = /** @type {DragSlot} */ (p.target);
    const onTile = !!(t && (t.area === 'board' || t.area === 'hand'));
    if (t?.area !== 'board' || v instanceof ItemView) prepDrag = null; // (else its direction step may follow: stepPrepDrag)
    bandSync = true;
    if (v instanceof ItemView) {
      // the copy goes; dropped on a tile, the item flies there from where the copy stood, else it never left its slot
      const g = v.endHold();
      if (onTile && g) { v.x = g.x; v.y = g.y; v.z = g.z; }
    }
    if (onTile) {
      const row = t.area === 'board' ? t.row : GEO.HAND_ROW, col = t.area === 'board' ? t.col : t.idx;
      const w = boardWorld(row, col, t.area === 'hand');
      v._tween = { fx: v.x, fy: v.y, fz: v.z, tx: w.x, ty: w.y, tz: w.z, t: 0 };
      pending.set(dragState.key, { t: performance.now(), view: v, board: t.area === 'board' ? { row, col } : null });
    } else {
      const h = dragState.home;
      v._tween = { fx: v.x, fy: v.y, fz: v.z, tx: h.x, ty: h.y, tz: h.z, t: 0 };
    }
    v.lift = 0;
    // local patch: like the official client the deploy tiles stay lit while the direction is chosen (holdPiece null clears)
    const keepLegal = !!(board3d?.overlay && t && t.area === 'board' && overlay3d.get('legal'));
    legalKeep = keepLegal ? { uid: dragState.uid, tiles: overlay3d.get('legal') } : null;
    clearHl('dragFrom'); clearHl('dragTarget'); clearHl('legal');
    if (keepLegal) { const k = legalKeep; setTimeout(() => { if (legalKeep === k && !held.has(/** @type {NonNullable<typeof legalKeep>} */ (k).uid)) legalKeep = null; }, 400); }
    dragState = null;
  }

  /** @param {boolean} cancelled */
  function endDragVisual(cancelled) {
    if (dragState) {
      const v = dragState.view;
      const h = dragState.home;
      if (v instanceof ItemView && !v.destroyed) v.endHold();
      if (cancelled && v && !v.destroyed) v._tween = { fx: v.x, fy: v.y, fz: v.z, tx: h.x, ty: h.y, tz: h.z, t: 0 };
      if (v) v.lift = 0;
    }
    const uid = dragState?.uid;
    dragState = null;
    prepDrag = null;
    bandSync = true;
    if (uid != null) releaseHome(uid);
    clearHl('dragFrom'); clearHl('dragTarget'); clearHl('legal');
  }

  /** @param {{ clientX: number, clientY: number }} e */
  function canvasPoint(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  /** @param {PointerEvent} e */
  function evPayload(e) {
    const p = canvasPoint(e);
    return { pointerId: e.pointerId, pointerType: e.pointerType, button: e.button, x: p.x, y: p.y, clientX: e.clientX, clientY: e.clientY };
  }

  /** The battle unit under a canvas point (render/pick.js: an ally on the tile under it, an enemy near its ground). @param {number} x @param {number} y */
  function battleUnitAt(x, y) {
    const units = [];
    for (const v of views.values()) {
      // (a 盐坨子炮's unit is a stage device too: the tap goes to its tile, the screen opens the device's card)
      if (!v.info || v.info.kind === 'device' || v.info.defId === CANNON_KEY) continue;
      const enemy = v.info.side !== 'ally';
      // a huge boss: its hit area (data/enemies.json `hitArea`, the sim's hit rectangle) is pickable too
      const u = pickUnitOf(v, enemy, enemy ? data.enemy(v.info.defId)?.hitArea ?? null : null);
      if (u) units.push(u);
    }
    const hit = pickBattle(units, groundTile(x, y), x, y);
    return hit ? hit.ref : null;
  }

  /**
   * The ground itself was tapped: nothing stands there, so the TILE explains itself — a special terrain tile (活性源石,
   * 沼泽, 排气格栅, 深水区, 红/蓝门, 传送) opens its own card (GitHub issue #184; screens/game.js `tileClick` →
   * gameLogic.terrainInfo, which says nothing about an ordinary floor / road / wall tile).
   * The tile is picked as a BOARD tile (`pickBoardTile`, i.e. through `prepXf.toBoard`): on a Final Assault / Hidden Core
   * PREP the board draws the boss field's own rows (stage 2–5 as board 9–12), and the screen maps board → stage once more
   * with `gameLogic.fieldTile` — reporting the DRAWN tile here would be converted twice and explain the wrong tile
   * (review on #185).
   * @param {{ x: number, y: number }} ev @param {PointerEvent} e
   */
  function emitTileClick(ev, e) {
    const t = pickBoardTile(ev.x, ev.y);
    if (!t || !(t.row >= 0) || !(t.col >= 0)) return;    // outside the board this field draws
    emit('tileClick', { row: t.row, col: t.col, button: e.button, clientX: e.clientX, clientY: e.clientY });
  }

  const onPointerDown = (/** @type {PointerEvent} */ e) => {
    if (destroyed) return;
    const ev = evPayload(e);
    if (mode === 'battle') {
      const v = battleUnitAt(ev.x, ev.y);
      if (v) {
        const info = infos.get(v.id) || v.info;
        const payload = { unitId: v.id, uid: info?.uid ?? null, unit: info, button: e.button, detail: e.button === 2, clientX: e.clientX, clientY: e.clientY };
        emit('pieceClick', payload);
        if (e.button === 2) emit('pieceDetail', payload);
        return;
      }
      const pv = penViews.size ? penUnitAt(ev.x, ev.y) : null;
      if (pv) emitPenClick(pv, e);
      else emitTileClick(ev, e);
      return;
    }
    if (drag.pointerDown(ev)) { try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ } return; }
    if (mode === 'prep') { const lv = leaderAt(ev.x, ev.y); if (lv) { emitPenClick(lv, e); return; } }
    if (penViews.size && mode === 'prep') {
      const pv = penUnitAt(ev.x, ev.y);
      if (pv) { emitPenClick(pv, e); return; }
    }
    emitTileClick(ev, e);
  };
  const onPointerMove = (/** @type {PointerEvent} */ e) => {
    if (destroyed) return;
    const ev = evPayload(e);
    if (mode === 'battle') {
      if (e.pointerType === 'touch') return;
      const v = battleUnitAt(ev.x, ev.y);
      if (v !== hoverUnit) {
        hoverUnit = v;
        const info = v ? infos.get(v.id) || v.info : null;
        emit('pieceHover', v ? { unitId: v.id, uid: info?.uid ?? null, unit: info, clientX: e.clientX, clientY: e.clientY } : { uid: null, unitId: null });
      }
      return;
    }
    drag.pointerMove(ev);
  };
  const onPointerUp = (/** @type {PointerEvent} */ e) => { if (!destroyed && mode !== 'battle') drag.pointerUp(evPayload(e)); try { canvas.releasePointerCapture(e.pointerId); } catch { /* ignore */ } };
  const onPointerCancel = (/** @type {PointerEvent} */ e) => { if (!destroyed) drag.pointerCancel(evPayload(e)); };
  const onPointerLeave = (/** @type {PointerEvent} */ e) => { if (!destroyed && !drag.dragging) drag.pointerLeave(evPayload(e)); if (hoverUnit) { hoverUnit = null; emit('pieceHover', { uid: null, unitId: null }); } };
  const onContext = (/** @type {Event} */ e) => e.preventDefault();
  // A finger is handled through the pointer events above only. The compatibility mouse events + click of a tap come
  // after touchend, hit-tested at the finger again — where the tap may just have opened DOM UI: a tap on a unit's tile
  // selects it and its underframe opens over the tile (clamped under the top bar on a phone), and the click pressed
  // 撤退 / 出售 (user playtest #4 item 1 on a phone). Cancelling touchend drops them.
  const onTouchEnd = (/** @type {TouchEvent} */ e) => { if (e.cancelable) e.preventDefault(); };
  // The canvas is a click target too (a no-op listener). The browser's touch adjustment moves a tap onto a nearby
  // element that responds to clicks (click / mousedown listeners, buttons, links; pointer listeners do not count) when the
  // finger's contact area reaches one, so a tap on the back row right under the bond strip's discs (row 12 at 844×390 once
  // the 收起 toggle of PR #149 moved the discs one button to the right) opened the bond popup instead of selecting the
  // unit. As a click target that holds the finger's point the canvas wins: a tap on the board stays on the tile under it.
  const onTapTarget = () => {};
  const removeInput = () => {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerCancel);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('contextmenu', onContext);
    canvas.removeEventListener('touchend', onTouchEnd);
    canvas.removeEventListener('click', onTapTarget);
  };
  setupCleanup.push(removeInput);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('contextmenu', onContext);
  canvas.addEventListener('touchend', onTouchEnd, { passive: false });
  canvas.addEventListener('click', onTapTarget);
  timing?.part?.('input');

  // ---- battle ---------------------------------------------------------------------------------------------

  /**
   * Battle mode holds the Spine cache (assets.js `spine.hold()`, its memory policy): the battle's views are built in
   * animation frames, which a hidden tab does not run — a battle that began in a background tab referenced no skeleton, and
   * the quiet budget emptied the cache ≈ 18 s later, so back in the tab every unit was an avatar diamond until its model
   * downloaded again (public issue #8 item 5). Released once the prep pieces reference their models (setPrep) and on
   * destroy; the idle budget still applies meanwhile.
   * @param {boolean} on
   */
  function holdScene(on) {
    if (on) { if (!sceneHold && typeof assets.spine?.hold === 'function') sceneHold = assets.spine.hold(); return; }
    const release = sceneHold;
    sceneHold = null;
    if (release) { try { release(); } catch { /* ignore */ } }
  }

  /** The stage whose 盐坨子炮 the rest phase laid (layCannons; showStage lays them again only for another stage). @type {unknown} */
  let cannonStage = null;
  /**
   * 规程 m10's 盐坨子炮 of the field shown (fxgame.js setCannons: their idle, born and target-mark effects), laid anew as
   * each phase is entered — the official token is made again between the rest phase and the battle, so its born effect
   * plays and its shots count from 0 each time (maintainer, on the official screen 2026-12-05). In a battle the sim's
   * 'cannon' signals fire them; in the rest phase (the own board's or the Final Assault prep's boss field's cannons; a
   * scouted board: its field's) they shoot by themselves and hit nobody (docs/rules/fx.md 「규정 대포 「염괴포」」 정비 중).
   */
  function layCannons() {
    const rest = mode !== 'battle' || !!battleMeta?.prep;
    cannonStage = stageRec?.id ?? null;
    // the field the cannons stand at: a battle's or a scouted board's rect; the own rest phase's field — the own board,
    // or the boss field in the Final Assault prep (the official rest phase shows that field's level alone: sub_01 has
    // the own board's cannon only)
    const field = mode === 'battle' && battleMeta ? battleMeta.rect : prepXf.kind === 'bossPrep' ? GEO.BOSS_RECT : GEO.NORMAL_RECT;
    fxGame.setCannons(stageCannons(stageRec, field).map((k) => ({ ...k, z: tiles.grid[k.r]?.[k.c]?.h || 0 })), { rest });
    brokenCannons.clear();   // (every cannon stands again as a field is entered)
    board3d?.setBrokenCannons(brokenCannons);
  }

  /** @param {FieldMetaIn | null | undefined} meta */
  function enterBattle(meta) {
    if (destroyed || !meta || typeof meta !== 'object') return false;
    holdScene(true); // before the prep views go: the cache is never "quiet" across the switch
    drag.reset();
    endDragVisual(false);
    clearViews();
    skinGate.scene(); // this battle's skins: never changed until the next scene (render/skin-gate.js)
    if (prepPieces.length) promoBase = prepPieces;
    prepPieces = [];
    if (meta.prep !== true) battleSincePrep = true;
    infos.clear();
    gone.clear();
    interp.reset();
    fx.clear(); fxGame.clear(); // local patch
    prewarmEpRings(P, assets); // 2026-11-15: (a spectator's or reconnecting seat enters a battle without a prep)
    meleePending.clear();
    swingStrikes.clear();
    consumedIds.clear();
    clearHl();
    renderT0Battle = null;
    mode = 'battle';
    const rect = meta.rect ? normRect(meta.rect) : (meta.kind === 'boss' || meta.kind === 'hidden' ? { ...GEO.BOSS_RECT } : meta.kind === 'unite' ? { ...GEO.UNITE_RECT } : { ...GEO.NORMAL_RECT });
    // prep: true = a read-only scouting board (a teammate's lineup during prep): prep-style pieces, no bars
    // wide: the halves (3 | 4) of an 8-player mode's wide 联防 field (Battle.fieldMeta), 0 elsewhere
    battleMeta = { fieldId: meta.fieldId ?? null, kind: meta.kind || 'normal', rect, stageId: meta.stageId ?? null, prep: meta.prep === true,
      wide: meta.kind === 'unite' ? wideHalves(meta.wide) : 0 };
    // local patch (maintainer 2026-10-08 「협동 모드 중 휴식 기간에 다른 사람을 확인하려 갈때도 배치 연출이 보여」): a scouted board drops in
    if (battleMeta.prep) {
      scoutSeen = { fieldId: battleMeta.fieldId, at: new Map(), prev: scoutSeen && scoutSeen.fieldId === battleMeta.fieldId ? scoutSeen.at : null };
      // 2026-10-28: a spectator's seat spends prep on a scouted board (no m.private, no setPrep → enterPrepMode): the
      // effect shaders linked at each battle's first effects instead — a freeze on Firefox (render/fxgame.js prewarm)
      fxGame.prewarm();
    } else scoutSeen = null;
    // a scouted teammate's board shows THEIR pen (m.field nextEnemies; without it the shared wave composition of the
    // own preview, bounties excluded); a real battle empties the pen (the enemies are about to spawn)
    if (battleMeta.prep) setPenList(Array.isArray(meta.nextEnemies) ? meta.nextEnemies : (ownPen || []).filter((x) => x && x.source !== 'bounty' && x.source !== 'effect'));
    else setPenList(null);
    battleCursors.load(battleMeta.prep ? null : /** @type {Parameters<typeof battleCursors.load>[0]} */ (meta.routeCursors));
    if (meta.stageId && (!stageRec || stageRec.id !== meta.stageId)) {
      const st = data.stage(meta.stageId);
      if (st) { stageGiven = null; setStage(st); }
    } else if ((stageRec?._wide || 0) !== battleMeta.wide || (stageRec?._side === 'solo') !== (soloShown() && !!stageRec?.soloSide)) showStage();
    tiles.setBattleRect(rect);
    board3d?.setBattleRect(rect);
    for (const u of Array.isArray(meta.units) ? meta.units : []) addInfo(u);
    if (!battleMeta.prep) setBattleBench(meta.bench, meta.units);
    // 2026-10-18: 战场#06's 沙尘暴 (the camera's sand, the 土石结构's marks — fxgame.js setStorm): the meta's storm spans and
    // the stage's active mounds; 2026-11-04: those whose 风沙掩体 starts with full SP (level 2) strengthen as the battle
    // starts (fxgame.js strengthenMounds)
    const mounds = battleMeta.prep ? [] : (stageRec?.devices || []).filter((d) => d?.role === 'mound' && Array.isArray(d.pos) && (typeof d.active === 'boolean' ? d.active : !d.hidden));
    const moundAt = (/** @type {AppDevice} */ d) => ({ r: d.pos[0], c: d.pos[1], z: tiles.grid[d.pos[0]]?.[d.pos[1]]?.h || 0 });
    if (mounds.length) fxGame.strengthenMounds(mounds.filter((d) => d.skill?.skillId === 'sktok_mound' && d.skill.level >= 2).map(moundAt));
    if (!battleMeta.prep && Array.isArray(meta.storm) && meta.storm.length) fxGame.setStorm(meta.storm, mounds.map(moundAt));
    layCannons();   // 2026-11-12: 规程 m10's 盐坨子炮 on this field
    // 2026-11-16: 萨尔贡 6's 流沙 tiles laid before this entry (m.field `sand`; the clear() above dropped their floors)
    if (!battleMeta.prep) fxGame.setSargonSand(meta.sand);
    // 2026-11-26: the tile-binding global buffs' tiles added before this entry (m.field `tileBind`: “邪魔的利刃”'s 【国度】)
    if (!battleMeta.prep) fxGame.setTileBinds(meta.tileBind);
    return true;
  }

  /** @param {{ [key: string]: unknown }} u */
  function addInfo(u) {
    const info = renderInfo(u);
    if (info) infos.set(info.id, info);
    return info;
  }

  /**
   * 规程's battle bench (m.field `bench`, server views.js battleBench): the players' 整备区 pieces stand still on the bench
   * row through the battle, greyed and on their idle clip's first frame (`still`), like the official battle draws them on the own field and on a watched one
   * (docs/rules/render.md 「규정 전투 중 정비 구역」). Views keyed `b:<uid>` beside the battle's, idle LOD, never in a
   * snapshot (syncBattle leaves them be); a piece already on the field (a switch fielded it before this entry: a
   * battle unit with its uid) is left out, and one fielded later goes at its 'spawn' (dropBenchOf).
   * @param {unknown} list @param {unknown} units
   */
  function setBattleBench(list, units) {
    if (!Array.isArray(list) || !list.length) return;
    const fielded = new Set((Array.isArray(units) ? units : []).map((u) => u && u.uid).filter((x) => x != null));
    for (const u of list) {
      if (!u || u.uid == null || fielded.has(u.uid)) continue;
      const info = renderInfo({ ...u, id: 'b:' + u.uid, facing: 1 });
      if (!info) continue;
      const row = Number(u.y) || 0, col = Number(u.x) || 0;
      const v = new UnitView(ctx, info, { prep: true, lod: 'idle', chip: false, still: true });
      v.setWorld(col, row, heightAt(row, col));
      v._bench = true;
      v._seen = true;
      v.fadeIn = 0;
      infos.set(info.id, info);
      views.set(info.id, v);
    }
  }
  /** A bench piece fielded by a switch (卡西米尔 6, the switch 特质, 消解空间) leaves the bench row. @param {unknown} uid */
  function dropBenchOf(uid) {
    if (uid != null && views.has('b:' + uid)) { dropView('b:' + uid); infos.delete('b:' + uid); }
  }

  // a hand item on a scouted prep board (UnitInfo kind 'item'): the plate's icon and colour resolve client-side,
  // exactly like the own prep bench (pieceInfo)
  /** @param {UnitInfo} info */
  function scoutItemInfo(info) {
    const rec = data.item(info.defId);
    const tier = rec?.tier || info.tier || 1;
    return { ...info, trapId: rec?.trapId || null, tier, golden: !!(info.golden || rec?.isGolden),
      icon: assets.itemIcon ? assets.itemIcon(rec ? { trapId: rec.trapId, iconId: rec.iconId } : info.defId) : null,
      color: (info.golden || rec?.isGolden) ? 0xffc600 : TIER_COLORS[tier] || TIER_COLORS[1] };
  }

  /** @param {unknown} id */
  function battleView(id) {
    let v = views.get(id);
    if (v) return v;
    const info = infos.get(id);
    if (!info || gone.has(id)) return null;
    v = info.kind === 'device' && !deviceInfo(info).walks ? new DeviceView(ctx, info)
      : info.kind === 'item' ? new ItemView(ctx, scoutItemInfo(info))
      : new UnitView(ctx, deviceInfo(info), { prep: !!battleMeta?.prep && info.side === 'ally' });
    // a teammate's operator shows its equipped items like the own prep bench does (item pips; user playtest #2:
    // at the unit, not only in the detail card) — prep surfaces only, the battle HUD stays as it is
    if (v.setItems && battleMeta?.prep && Array.isArray(info.items) && info.items.length) {
      v.setItems(info.items.map((/** @type {unknown} */ it) => { const r = data.item(it); return assets.itemIcon ? assets.itemIcon(r ? { trapId: r.trapId, iconId: r.iconId } : it) : null; }));
      if (v.setEquip) v.setEquip(info.items.map((/** @type {unknown} */ it) => !!data.item(it)?.isGolden), equipSlotsOf(info.defId)); // local patch: official equip bar (hud-bars.js)
    }
    v.setWorld(info.x, info.y, 0);
    v._seen = false;
    v._born = performance.now();
    views.set(id, v);
    for (const [k, from] of info.status) v.onStatus?.(k, true, from);
    // a summon's prefab mode it is already in (a 'copy' / 'split' fx before this view): its clip set, no change clip
    // (`by`: the summon's owner, an operator's view)
    if (info.tmode && v.setTokenMode) v.setTokenMode(info.tmode.mode, { quiet: true, by: info.tmode.by != null ? /** @type {UnitView | null} */ (views.get(info.tmode.by) ?? null) : null });
    // local patch: a scouted prep board's piece drops in when first shown there or moved (scoutSeen); a board piece (not
    // the bench) with its deploy sound only under SCOUT_DEPLOY_SFX (off: maintainer decision 2026-10-11, the client's
    // camera switch makes no SetCharacter)
    if (scoutSeen && battleMeta?.prep && info.side === 'ally' && v instanceof UnitView) {
      const k = `${info.x},${info.y}`;
      scoutSeen.at.set(id, k);
      if (scoutSeen.prev?.get(id) !== k) {
        v.onDeploy?.(); fx.deploy(v);
        if (SCOUT_DEPLOY_SFX && info.y !== GEO.HAND_ROW && info.y !== GEO.TEMP_ROW) emit('pieceDeploy', { uid: info.uid ?? id, area: 'board', unit: info });
      }
    }
    return v;
  }

  /** @param {SnapIn | null | undefined} snap */
  function pushSnapshot(snap) {
    if (destroyed || mode !== 'battle') return false;
    if (battleMeta?.fieldId && snap && snap.fieldId && snap.fieldId !== battleMeta.fieldId) return false;
    return interp.push(snap, performance.now() / 1000);
  }

  /** @param {unknown[] | { fieldId?: unknown, ev?: unknown, gt?: unknown, t?: unknown } | null | undefined} ev */
  function pushEvents(ev) {
    if (destroyed || mode !== 'battle') return 0;
    /** @type {unknown} */
    let list = ev, t;
    if (ev && !Array.isArray(ev) && typeof ev === 'object') {
      if (battleMeta?.fieldId && ev.fieldId && ev.fieldId !== battleMeta.fieldId) return 0;
      list = ev.ev; t = frameTime(ev);
    }
    if (!Array.isArray(list)) return 0;
    // spawn infos are needed as soon as possible (a snapshot may reference the unit first); a placeholder view made
    // for a snapshot unit nobody announced is rebuilt with the real info
    for (const e of list) {
      if (!Array.isArray(e) || e[0] !== 'spawn') continue;
      const info = addInfo(e[1]);
      if (info && views.get(info.id)?._unknown) dropView(info.id);
    }
    return interp.pushEvents(list, performance.now() / 1000, t);
  }

  // attack wind-ups: an 'atk' still queued in the buffer starts its Spine clip early enough for the strike frame to
  // land when the event is rendered (the look-ahead is the interpolation delay, ~0.2 game s) — unless a 'swing' event
  // (the sim's swing start: handleEvent) drives that clip at the official speed: its strike time is noted here when the
  // look-ahead sees it first, and the 'atk' of that strike is left to it
  /** @param {number} renderT */
  function windUpAttacks(renderT) {
    upcomingT = renderT;
    interp.forEachUpcoming(renderT, renderT + 1.5, onUpcoming);
  }
  let upcomingT = 0;
  /** @param {BattleEvent} e @param {number} t */
  function onUpcoming(e, t) {
    if (e[0] === 'swing') { if (Number(e[2]) > 0) swingStrikes.set(e[1], t + Number(e[2])); return; }
    if (e[0] !== 'atk' || woundUp.has(e) || /** @type {ReadonlySet<unknown>} */ (CHAIN_KINDS).has(e[3])) return;
    const at = swingStrikes.get(e[1]);
    if (at != null && Math.abs(at - t) < 0.1) { woundUp.add(e); return; }
    const v = views.get(e[1]);
    if (!v || !v.windUp) return;
    if (v.windUp(t - upcomingT, e[3], e[4])) woundUp.add(e);
  }

  /** @type {BattleEvent[]} */
  const EVS = [];
  /** State events handed out more than 1.5 game s late (a stall, a hidden tab, a field entered late) → how late. */
  const LATE = new Map();
  /** @param {number} renderT */
  function processEvents(renderT) {
    EVS.length = 0;
    LATE.clear();
    interp.takeEvents(renderT, EVS, renderT - 1.5, LATE);
    for (const e of EVS) {
      try { faceEvent(e, renderT, views); } catch (err) { warnOnce('event facing', err, e); } // the facing never breaks the view
      // a swing starts the view's clip first: its effects take the clip group of the clip it chose (spine.js _nextAlt,
      // fxgame.js castGroup) and the swing's Default-clip flag (onSwing base)
      const viewFirst = e[0] === 'swing';
      if (viewFirst) handle(e, renderT);
      try { fxGame.onEvent(e, views); } catch (err) { warnOnce('event effect', err, e); } // official effects never break the view
      // a 盐坨子炮 breaks (the sim's 'cannon' `dead`): its model leaves the 3D board until the next battle
      if (e[1] === 'cannon' && /** @type {{ dead?: unknown } | null | undefined} */ (e[4])?.dead) { brokenCannons.add(`${Number(e[2])},${Number(e[3])}`); board3d?.setBrokenCannons(brokenCannons); }
      if (!viewFirst) handle(e, renderT);
    }
  }
  /** @param {BattleEvent} e @param {number} renderT */
  function handle(e, renderT) {
    try { handleEvent(/** @type {Ev} */ (e), renderT); } catch (err) { warnOnce('event', err, e); }
  }

  /** A 'skill' event on its view: the view's skill state and the procedural start (none over official effects). @param {AppView} v @param {BattleEvent} e */
  function skillEvent(v, e) {
    v.setSkill?.(!!e[2], typeof e[3] === 'string' ? e[3] : null, !e[2] && typeof e[3] === 'number' ? e[3] : 1, !!e[2] && Array.isArray(e[4]));
    fx.skill(v, !!e[2], { burst: !fxGame.ownsSkill(v) }); // local patch: no gold pillar over an operator with official effects
  }

  /** @param {Ev} e @param {number} now */
  function handleEvent(e, now) {
    switch (e[0]) {
      case 'spawn': {
        const info = addInfo(/** @type {FxExtra} */ (e[1]));
        if (!info) break;
        gone.delete(info.id);
        if (info.side === 'ally' && info.uid != null) dropBenchOf(info.uid);
        const v = battleView(info.id);
        if (v && info.side === 'enemy' && renderT0Battle != null && now - renderT0Battle > 0.2) fx.ring(info.x, info.y, 0, 0.1, 0.7, 0xff5a4a, 0.4);
        break;
      }
      case 'deploy': {
        gone.delete(e[1]);
        const v = battleView(e[1]);
        // the battle's opening deployment drops in one by one as the sim deploys it (lifecycle.js _prebuiltStep: a piece
        // every 0.2 game s, docs/rules/render.md 「배치 낙하」) — each 'deploy' event drops its piece at once
        // `e[2]` 1: a unit that flew there itself only lands (sim Battle.moveRedeploy inPlace — 予愿安洁莉娜 S3): no drop-in
        if (v && e[2] !== 1) { v.onDeploy?.(typeof e[3] === 'string' ? e[3] : null); if (v.info?.kind !== 'device') fx.deploy(v); }
        if (v?._skillAtDeploy) { const s = v._skillAtDeploy; v._skillAtDeploy = null; skillEvent(v, s); } // see 'skill'
        break;
      }
      case 'swing': {
        // a normal attack's swing starts (sim ai.js attackTiming): the Spine clip from its start at the official speed,
        // the strike — this unit's next 'atk' events — `e[2]` game s later (docs/rules/render.md 「공격 모션」)
        const w = Number(e[2]);
        if (w > 0) {
          const seen = swingStrikes.get(e[1]);   // (the look-ahead's note carries the event's own time)
          if (!(seen != null && Math.abs(seen - now - w) < 0.2)) swingStrikes.set(e[1], now + w);
          // (`e[11]`: the clip scale of a swing that strikes off its clip's OnAttack frame; `e[12]` / `e[13]`: the clip the sim
          // timed it on and the clip whose skin mix it opens on — spine.js swing)
          views.get(e[1])?.onSwing?.(w, e[3], e[4] === 1, e[6] === 1, e[7] === 1, e[8], e[11], e[12], e[13]);
        }
        break;
      }
      case 'atk': {
        const src = views.get(e[1]) || battleView(e[1]);
        const tgt = views.get(e[2]) || battleView(e[2]);
        // chain / chainHeal bounces: the "source" is the previous target of the bounce, not an attacker
        if (src && !/** @type {ReadonlySet<unknown>} */ (CHAIN_KINDS).has(e[3])) src.onAttack?.(tgt, now, e[3], e[4]);
        if (e[3] === 'none' || !e[3]) { if (tgt && src) meleePending.set(tgt.id, { src, t: now }); }
        fx.attack(src, tgt ?? atkSpot(e), fxGame.arrowKind(e)); // local patch: 丰川祥子's note replaces the arrow (render/fxgame.js)
        break;
      }
      case 'dmg': {
        const v = views.get(e[1]);
        if (!v) break;
        const amt = Number(e[2]) || 0;
        const m = meleePending.get(v.id);
        let src = null;
        if (m && now - m.t < 0.35) { src = m.src; meleePending.delete(v.id); fx._slashAt = src.id; }
        fx.damage(v, amt, e[3], src, Number(e[4]) || 0); // local patch: 5th = official number flag (sim local-hud.js)
        break;
      }
      case 'heal': { const v = views.get(e[1]); if (v) fx.heal(v, Number(e[2]) || 0); break; }
      case 'text': fx.headText(views.get(e[1]), /** @type {'sp' | 'cost' | 'miss' | 'hitFailed'} */ (e[2]), Number(e[3]) || 0); break; // 「SP n」 / 「Cost n」 / 「miss」 (sim Battle.headText)
      case 'num': fx.countedNumber(views.get(e[1]), Number(e[2]) || 0, Number(e[3]) || 0); break;   // a red number that is not the HP lost (sim damage.js redNumber)
      case 'blk': { const v = views.get(e[1]); if (v) fx.blocked(v, Number(e[2]) || 0, !!e[3]); break; } // local patch: blue / BLOCK (sim local-hud.js)
      case 'skill': {
        const v = views.get(e[1]);
        if (!v) break;
        // a unit redeployed under the same id gets its passive's 'skill' before its 'deploy' (sim deploy.js: skill.reset,
        // then 'deploy') while its last death still fades (units.js `dying`, ≤ 2.15 s): the start waits for the unit that
        // comes back instead of drawing the gold pillar over the falling one (docs/rules/fx.md 「돌아오는 돌 위 금빛 기둥」)
        if (v.alive === false) { v._skillAtDeploy = e[2] ? e : null; if (e[2]) break; }
        skillEvent(v, e);
        break;
      }
      // the closing channel's end clip, as its projectiles are gone (sim linkcast.js; 0: the cast was cut)
      case 'endScale': { const v = views.get(e[1]); if (v) /** @type {UnitView} */ (v).setEndScale?.(Number(e[2]) || 0, Number(e[3]) || 0); break; }
      case 'die': {
        const v = views.get(e[1]);
        const used = consumedIds.delete(e[1]);
        if (v && v.alive) {
          // (a battle's 'die' is a unit's or a device's: a hand item stands only on a scouted prep board)
          /** @type {UnitView | DeviceView} */ (v).die(e[2] === FORCED_EXIT, !dieIsDeath(e));
          // 2026-10-10: an enemy whose official dead effect plays (fxgame.js ownsDeath) gets no procedural puff
          if (showsDeathFx(v.info, used, dieIsDeath(e)) && !fxGame.ownsDeath?.(v)) fx.death(v);
        }
        break;
      }
      case 'leak': {
        // (an unharmful enemy's reach exit — 斩胄之剑's dive landing — fades out the same way, without the tile's flash
        // or the screen's: the client hands it to no OnEnemyReachedExit, shared/protocol.js leakIsHarmful)
        const harm = leakIsHarmful(e);
        const v = views.get(e[1]);
        if (v) {
          if (harm) leakFlash(v.x, v.y);
          v.alive = false;
          v.dying = 0.25; v.dieDur = 0.25;
        }
        if (harm) fx.leak();
        break;
      }
      case 'status': {
        const from = e[3] ? statusSource(/** @type {StatusViews} */ (views), e) ?? { src: null, fx: null, n: 0 } : null;
        const held = infos.get(e[1])?.status;   // (kept for a view built later: battleView; one record with the view's, its count too)
        if (e[3]) held?.set(e[2], from); else held?.delete(e[2]);
        views.get(e[1])?.onStatus?.(e[2], !!e[3], from);
        break;
      }
      case 'fx': {
        // a 护盾 layer used up (sim damage.js absorbShields): one fewer layer effect (fxstatus.js LAYER_FX)
        if (e[1] === 'parry' && e[4] && typeof e[4] === 'object' && e[4].buff) views.get(e[4].id)?.onStatusHit?.(/** @type {string} */ (e[4].buff)); // (the sim's buff key)
        // a kit buff's layers / stacks now (泥岩's layer gains, 卡涅利安's S3 mark): fxstatus.js LAYER_FX / STACK_FX
        if (e[1] === 'stacks' && e[4] && typeof e[4] === 'object' && e[4].buff) views.get(e[4].id)?.onStatusCount?.(e[4].buff, e[4].n, e[4]);
        if (e[4] && typeof e[4] === 'object' && e[4].consumed && e[4].id != null) {
          consumedIds.add(e[4].id);
          if (consumedIds.size > 200) consumedIds.delete(consumedIds.values().next().value);
        }
        // 推拉: a push / pull (battle/displacement.js) moves the enemy inside one call; its `displace` fx carries the
        // destination ['fx', 'displace', x, y, { id }] and the view slides there (UnitView.slideTo, PR #380) — normally
        // started already by syncBattle's look-ahead, which this repeats harmlessly
        if (e[1] === 'displace') {
          const d = e[4] && typeof e[4] === 'object' ? e[4] : null;
          const v = d && d.id != null ? views.get(d.id) : null;
          if (v && v.slideTo) v.slideTo(Number(e[2]), Number(e[3]), { ...(Number(/** @type {FxExtra} */ (d).dur) > 0 ? { dur: Number(/** @type {FxExtra} */ (d).dur) } : {}), face: /** @type {FxExtra} */ (d).face });
        }
        // a push or a pull moves it over time (battle/displacement.js _tickPulls): it follows the snapshots, its facing kept (a push
        // turns it to the pusher first: `lr`)
        if (e[1] === 'haul' && e[4] && typeof e[4] === 'object') {
          const v = views.get(e[4].id);
          if (v && 'hauled' in v) { v.hauled = Number(e[4].dur) || 0; if (Number(e[4].lr) && v.enemyModel && !v.ownFace) v.visFacing = Number(e[4].lr) < 0 ? -1 : 1; }
        }
        // an attack behaviour that strikes nothing (fx `signal`, over `t` game s when given: 秘术师 'mysticStore', 凯尔希·思衡托's
        // S3 take-off; `attackTurn`: over the attack interval, the fx's `t` being something else — 涤火杰西卡's shell flight; `own`: at
        // speed 1, held `t` at most — 凛御银灰 S3's BirdAura), a strike just made (`strike`: 焰尾's 前锋剑术) or a channel held while `on` (蕾缪安 S2's aim, `on` 1 / 0)
        // → its role's `signals` clip, UnitView.onSignalFx
        // 2026-11-12: an enemy ability cast in a clip of its own (fx 'enemySkill' { id, ability } — UnitView.onEnemySkill: a
        // skill's three-part channel or its one clip from the data's `skillCast`) — its channel over `dur` or held (`hold`) to
        // its 'enemySkillEnd', its one clip over the cast's `len` (a group child's `clipLen`, `clipAt` after the cast's start;
        // none: `swing`, a cast its own swing plays), in the way it
        // faces its target `tgt` — or `face`, the unit it only turns to (2026-11-26, content/enemies.js castSkill: 重弩突袭者's
        // CrossAttack)
        if (e[1] === 'enemySkill' && e[4] && typeof e[4].ability === 'string' && e[4].id != null) {
          const ft = e[4].face ?? e[4].tgt, t = ft != null ? views.get(ft) : null;
          views.get(e[4].id)?.onEnemySkill?.(e[4].ability, LATE.get(e) || 0, { dur: Number(e[4].dur) || 0, hold: !!e[4].hold, len: Number(e[4].len) || 0, clipAt: Number(e[4].clipAt) || 0, clipLen: Number(e[4].clipLen) || 0, swing: !!e[4].swing, aim: t ? { x: t.x, y: t.y } : null });
        }
        // 2026-11-14: a channel's cast over before its `dur`, or a held one's (节日爵士乐手's 狂欢式演奏), stops it — no end clip;
        // 2026-11-26: a held channel's attack-finish event while the cast goes on closes its loop on its end clip
        if (e[1] === 'enemySkillEnd' && e[4] && typeof e[4].ability === 'string' && e[4].id != null) views.get(e[4].id)?.onEnemySkillEnd?.(e[4].ability);
        if (e[1] === 'enemyAttackFinish' && e[4] && typeof e[4].ability === 'string' && e[4].id != null) views.get(e[4].id)?.onEnemyAttackFinish?.(e[4].ability);
        if (e[4] && typeof e[4] === 'object' && typeof e[4].signal === 'string' && e[4].id != null) views.get(e[4].id)?.onSignalFx?.(e[4]);
        // 2026-12-25: the step of a skill's ability sequence that plays its opening clip is cast (fxmap.js STEP_CASTS)
        if (e[1] === 'swordStorm' && e[4]?.id != null) /** @type {UnitView | undefined} */ (views.get(e[4].id))?.onCastStep?.();
        if (e[1] === 'castStepEnd' && e[4]?.id != null) /** @type {UnitView | undefined} */ (views.get(e[4].id))?.onCastStepEnd?.();
        // 谬因 S3's Charge, 3 s before its mode attacks (UnitView.onSkillCharge)
        if (e[1] === 'kitHit' && e[4]?.k === 'aphris:s3charge' && e[4].id != null) /** @type {UnitView | undefined} */ (views.get(e[4].id))?.onSkillCharge?.(Number(e[4].t) || 0, LATE.get(e) || 0);
        // 2026-12-10: a summon's attack that is one channel starts or ends (悲叹的仆役's 怨火缠身 — UnitView.onChannel)
        if (e[1] === 'channel' && e[4]?.id != null) views.get(e[4].id)?.onChannel?.(!!Number(e[4].on), Number(e[4].dur) || 0, LATE.get(e) || 0);
        // 予愿安洁莉娜 S2's 吟唱: her model glides out along the sweep and back (UnitView.glide; the sim keeps her on her tile)
        if (e[1] === 'dash' && e[4] && typeof e[4] === 'object' && Number(e[4].chant) > 0) {
          const v = e[4].id != null ? views.get(e[4].id) : null;
          if (v && v.glide) v.glide(Number(e[4].tx), Number(e[4].ty), { travel: Number(e[4].t), chant: Number(e[4].chant) });
        }
        // an enemy's mode change — the `form` of a sim setForm fx (shared/protocol.js fxForm: 掠海漂移体 → 爬行模式, user
        // playtest #5 item 1; 转译基底's forms, a 逐火 ember and its revival, the leaders' 重生, 守墓石像 — user report after
        // 0.1.0) — switches the view's clip set (UnitView.setForm; a kind without a clip set of that skeleton changes
        // nothing); the info keeps it for a view built later. No client stage drops these fx: battle/runner.js
        // keepsState (catch-up frames, hidden-tab backlog), screens/game.js keepEarly (the pre-entry buffer) and
        // render/interp.js isCosmeticEvent (stale-event drop, full-queue shed). One handed out late switches the model
        // without its telegraph, its closing clip shortened by the lateness.
        // a kit's mid-battle turn (shared/protocol.js fxDir): the view's model and facing ring follow the unit's deploy
        // direction; the info keeps it for a view built later. It draws nothing itself.
        const turned = fxDir(e);
        if (turned !== undefined) {
          const inf = infos.get(e[4].id);
          if (inf) inf.dir = turned;
          views.get(e[4].id)?.setDir?.(turned);
          break;
        }
        const form = fxForm(e);
        const late = form !== undefined ? LATE.get(e) || 0 : 0;
        if (form !== undefined) {
          const inf = infos.get(e[4].id);
          if (inf && (form === null || hasForm(inf.spine || inf.defId, form, assets))) inf.form = form;
          const x = late > 0 ? { ...e[4], late, ...(Number(e[4].dur) > 0 ? { dur: Math.max(0, Number(e[4].dur) - late) } : {}) } : e[4];
          views.get(e[4].id)?.setForm?.(form, x);
        }
        // 2026-11-14: a summon's prefab mode (UnitView.setTokenMode) — 缪尔赛思's 流形 copying an operator ('copy' `mode`, `by`
        // her) and its split copies born in their origin's mode ('split' `src`); the info keeps it for a view built later
        // 2026-12-10: 'tokenMode' { `mode`, `src` the owner }: a summon's kit names its mode (悲叹的仆役's Dragon / Skill), `born` as it is born
        if ((e[1] === 'copy' || e[1] === 'split' || e[1] === 'tokenMode') && e[4]?.id != null) {
          const inf = infos.get(e[4].id), from = e[1] === 'split' ? infos.get(e[4].src)?.tmode : null;
          const tm = e[1] !== 'split' ? (typeof e[4].mode === 'string' ? { mode: e[4].mode, by: (e[1] === 'copy' ? e[4].by : e[4].src) ?? null } : null) : from || null;
          if (inf && tm) inf.tmode = tm;
          if (tm) views.get(e[4].id)?.setTokenMode?.(tm.mode, { quiet: e[1] !== 'copy', by: tm.by != null ? /** @type {UnitView | null} */ (views.get(tm.by) ?? null) : null });
        }
        if (fxGame.ownsFx(e)) break; // local patch: drawn with its official effect (render/fxgame.js)
        if (late > 0 && e[1] === 'shotSlow' && e[4]) fx.shotSlow(e[4]);   // late, it still changes the shots in the air
        if (!(late > 0)) fx.simFx(/** @type {string} */ (e[1]), Number(e[2]), Number(e[3]), e[4]);
        break;
      }
      // 'bounty' (coins paid in battle) and 'layer' (bond layers gained) draw nothing, only sound (audio.js): docs/rules/fx.md
      // 「수배 적 머리 위 표식」, 「특질 발동 이펙트」
      default: break;
    }
  }

  /** @param {number} x @param {number} y */
  function leakFlash(x, y) {
    if (!stageRec) return;
    const R = battleMeta?.rect || GEO.NORMAL_RECT;
    let best = null, bd = Infinity;
    for (let r = R.r0; r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) {
      if (tiles.tile(r, c).glyph !== 'E') continue;
      const d = (r - y) ** 2 + (c - x) ** 2;
      if (d < bd) { bd = d; best = [r, c]; }
    }
    if (best) { tiles.flashObjective(best[0], best[1]); board3d?.flashObjective(best[0], best[1]); }
  }

  /** syncBattle's look-ahead: a queued `displace` fx ['fx', 'displace', x, y, { id }] starts that view's slide. */
  let slideAt = 0;
  /** @param {Ev} e */
  function startSlide(e) {
    if (!Array.isArray(e) || e[0] !== 'fx' || e[1] !== 'displace') return;
    const extra = e[4] && typeof e[4] === 'object' ? e[4] : null;
    const v = extra && extra.id != null ? views.get(extra.id) : null;
    // `dur`: the push / pull's 失衡 time in game seconds (battle/displacement.js) — the slide's length
    if (v && v.slideTo) v.slideTo(Number(e[2]), Number(e[3]), { at: slideAt, ...(Number(/** @type {FxExtra} */ (extra).dur) > 0 ? { dur: Number(/** @type {FxExtra} */ (extra).dur) } : {}), face: /** @type {FxExtra} */ (extra).face });
  }
  /** @type {number | null} */
  let renderT0Battle = null;   // game time of the first rendered battle frame (spawn puffs skip the initial wave)
  let downSeq = 0;             // syncBattle pass counter: a view still marked down after a pass left the `down` list
  /** @param {number} renderT */
  function syncBattle(renderT) {
    if (renderT0Battle == null) renderT0Battle = renderT;
    // A push / pull's slide starts as soon as the interval sampled below ends on the snapshot that carries the
    // destination: its `displace` fx is due only when renderT reaches that snapshot, and by then sample() has already
    // lerped (≤ teleport) or snapped the enemy most of the way — no frames in between (PR #380). The fx are still queued
    // here (processEvents took only those ≤ renderT); the view holds until `at`, then eases into the sim's position.
    slideAt = interp.nextSnapT(renderT);
    if (slideAt > renderT) interp.forEachUpcoming(renderT, slideAt, /** @type {(e: BattleEvent) => void} */ (startSlide));
    interp.sample(renderT, sample);
    for (const [id, s] of sample) {
      /** @type {AppView | null | undefined} */
      let v = views.get(id);
      if (!v && gone.has(id)) {
        if (s.anim === ANIM.DIE || !(s.hp > 0)) continue; // the tail of its DIE window: stays gone
        gone.delete(id);                                  // alive again (redeployed without an event)
      }
      if (!v) v = battleView(id) || createUnknown(id, s);
      if (!v) continue;
      if (!v._seen) { v._seen = true; v.fadeIn = 0; }
      syncView(v, s, renderT);
    }
    // knocked-out operators waiting to redeploy (b.snap `down`, user playtest #4 item 9): their view stays on the
    // field knocked down under a redeploy ring (UnitView.setDown) — made on the spot for one already down when this
    // field was entered; one that leaves the list without a redeploy fades out
    const down = interp.downAt(renderT);
    downSeq++;
    if (down) {
      for (const d of down) {
        /** @type {AppView | null | undefined} */
        let v = views.get(d[0]);
        let fresh = false;
        if (!v) {
          const info = infos.get(d[0]);
          if (!info || info.side !== 'ally' || info.kind === 'device') continue;
          gone.delete(d[0]);
          v = battleView(d[0]);
          fresh = true;
        }
        if (!v || typeof v.setDown !== 'function') continue;
        v._seen = true;
        v.setDown(d, renderT, fresh);
        v._downSeq = downSeq;
      }
    }
    const now = performance.now();
    for (const [id, v] of views) {
      if (v.down && v._downSeq !== downSeq) v.setDown(null, renderT);
      if (sample.has(id) || v.down || v._bench) continue;
      if (v._seen) {
        // left the snapshot: removed (leaked / hidden / died and its DIE window passed)
        if (v.alive) { v.alive = false; v.dying = 0.25; v.dieDur = 0.25; }
      } else if (now - (v._born || now) > 8000) v.remove = true;
      else if (v.root) v.root.alpha = 0;
    }
  }

  /** @param {unknown} id @param {{ x: number, y: number, maxHp: number }} s */
  function createUnknown(id, s) {
    if (infos.has(id)) return null;
    addInfo({ id, kind: 'enemy', side: 'enemy', defId: null, x: s.x, y: s.y, maxHp: s.maxHp });
    infos.get(id)._unknown = true;
    const v = battleView(id);
    if (v) v._unknown = true;
    return v;
  }

  // ---- frame --------------------------------------------------------------------------------------------------

  let clock = 0;
  let cpuMs = 0;
  let lastJs = 0;   // the last frame's JS (ms): the report's first-frame notes
  let lastDraw = 0; // the last frame's PIXI render (ms): with lastJs, the view's own work (adaptLoad)
  // the longest single frame JS / PIXI render / 3D board draw (ms) since the last takePeaks() (the perf HUD's stalls)
  const peaks = { js: 0, draw: 0, b3: 0 };
  // The frame JS split by section (ms, the same moving mean as cpuMs; stats().parts, the perf HUD's report): misc = camera,
  // HUD zoom and the route cursors; b3 = the 3D board draw; tiles = tile projection, backdrop and tile animation; ev = the
  // battle's events and snapshot sync (prep: pending drops); units = every unit view's update (impostor renders included);
  // inf = the 活性源石 marks; hud = damage numbers (fx.js); status = syncStatusFx + syncGoldenFx; fx = fxGame.update (its
  // own step functions included); imp = the impostor atlas flush. What the sum leaves of cpuMs ran before them.
  const PARTS = ['misc', 'b3', 'tiles', 'ev', 'units', 'inf', 'hud', 'status', 'fx', 'imp'];
  const parts = Object.fromEntries(PARTS.map((k) => [k, 0]));
  const lapMs = Object.fromEntries(PARTS.map((k) => [k, 0]));
  let lapT = 0;
  const lap = (/** @type {string} */ k) => { const t = performance.now(); lapMs[k] += t - lapT; lapT = t; };
  let frameNo = 0;
  let impInterval = 0;
  // Each frame the impostor units take slots 0, 1, 2 … in update order (units.js _updateImpostor): a unit refreshes when
  // (frame + slot) % interval === 0, so a frame refreshes ⌊n/k⌋ or ⌈n/k⌉ of n units. Random per-unit phases left the
  // busiest frame 20–66% above that (16–48 units, intervals 2–6) and set the frame-time peaks of a crowded battle.
  let impSlot = 0;
  let vp = { width: s0.width, height: s0.height };   // viewport (CSS px) of this frame: unit culling
  let culledCount = 0;
  // Adaptive load level 0–3: a device that cannot hold the frame rate with the current work switches crowds to
  // impostors earlier and animates small / far units at a lower rate (units.js); it steps back after a calm spell.
  // The judgement (means over time, the waits) is render/load-level.js.
  let loadLevel = 0;
  const lodStepper = loadLevelStepper();
  // 2026-10-30 (census, the perf HUD): the seconds at each level and the steps since the last census — UTC time, from →
  // to, the ~1 s mean frame interval (up) / ~2 s (down), the ~1 s mean of the view's own work (up), the longest frame of
  // the slow spell that raised it, the views, prep / battle
  const lodSec = [0, 0, 0, 0];
  /** @type {{ wall: number, from: number, to: number, ms: number, work: number | null, worst: number | null, views: number, mode: string }[]} */
  let lodSteps = [];
  /** @param {number} dtRaw */
  function adaptLoad(dtRaw) {
    if (!(dtRaw > 0) || dtRaw > 0.25 || globalThis.document?.hidden) return;
    lodSec[loadLevel] += dtRaw;
    const busy = views.size + penViews.size > 8;
    const worst = lodStepper.worst;
    const scale = frameScale(frameLimit);
    const to = lodStepper.step(dtRaw, busy, lastJs + lastDraw, scale);   // the last frame's work: this one's is not done yet
    if (to != null) {
      const rise = to > loadLevel;
      if (lodSteps.length < 12) lodSteps.push({ wall: Date.now(), from: loadLevel, to, ms: rise ? lodStepper.upMs : lodStepper.downMs, work: rise ? lodStepper.workMs : null, worst: rise ? Math.max(worst, dtRaw) * 1000 : null, views: views.size + penViews.size, mode });
      loadLevel = to;
      impInterval = pickImpostorInterval();
    }
    if (autoPick) stepAuto(dtRaw, loadLevel, busy, frameMs, cpuMs, scale); // a step reaches applyQuality through onAutoQuality
  }
  const stepAuto = autoQualityStepper();
  // settings → 画面 「帧率上限」 (docs/rules/render.md 「프레임 상한」): the whole field view draws on this ticker; the battle
  // runs on its own clock (battle/runner.js), so a limit changes how often it is drawn, never how it plays
  let frameLimit = 0;
  /** @param {number} limit */
  function setFrameLimit(limit) {
    if (limit === frameLimit) return;
    frameLimit = limit;
    app.ticker.maxFPS = limit;
  }
  setFrameLimit(opts.settings?.frameLimit || 0);
  /** @param {string} q */
  function applyQuality(q) {
    if (q === settings.quality) return;
    settings.quality = q;
    board3d?.setQuality?.(q);
    impInterval = pickImpostorInterval(); clipAllowed = pickClipping();
    resize();
  }
  const offAuto = onAutoQuality((q) => { if (autoPick && !destroyed) applyQuality(q); });
  setupCleanup.push(offAuto);
  // Crowded fields render skeletons through staggered RenderTexture impostors (units.js): the interval grows with
  // the number of Spine units so the per-frame vertex work stays roughly constant (hysteresis: re-evaluated
  // every 30 frames). Prep and ordinary fields keep full-rate direct rendering.
  // Spine clipping masks (the eyelids on the current roster) each cost a stencil render-pass break (~2–5 ms of GPU on
  // tiled GPUs): kept only for a lone clipped skeleton at high quality; without them SpineActor hides the eyeball slots a
  // closed lid would cut (GitHub #177, spine.js _eyeMaskFallback)
  let clipAllowed = true;
  function pickClipping() {
    let n = 0;
    for (const v of views.values()) if (v.actor && v.actor.clipped && v.alive !== false) n++;
    return settings.quality === 'high' && n <= 1;
  }
  function pickImpostorInterval() {
    let n = 0;
    for (const v of views.values()) if (v.actor && v.spineReady) n++;
    const q = settings.quality;
    const base = (q === 'low' ? 12 : q === 'medium' ? 26 : 44) / (1 + loadLevel);
    if (n <= base) return 0;
    // a struggling device (load level ≥ 2) may refresh a big crowd more rarely (10 Hz at worst)
    return Math.min(loadLevel >= 2 ? 6 : 4, Math.max(2, Math.ceil(n / (base * 0.75))));
  }
  function frame() {
    if (destroyed) return;
    const now = performance.now();
    try { frameBody(now); } finally {
      const ms = performance.now() - now;
      cpuMs = cpuMs * 0.9 + ms * 0.1;
      if (ms > peaks.js) peaks.js = ms;
      lastJs = ms;
    }
  }
  /** @param {number} now */
  function frameBody(now) {
    frameNo++;
    impSlot = 0;
    if (frameNo % 30 === 1) {
      impInterval = pickImpostorInterval(); clipAllowed = pickClipping();
      culledCount = 0;
      for (const v of views.values()) if (v.culled) culledCount++;
      for (const v of penViews.values()) if (v.culled) culledCount++;
      // 2026-10-30: a boss round's prep (own board, the pair partner's, the boss in the pen) and a scouted board load the
      // effect files of what they show before the battle; a real battle loads only trails, the rest waits (render/fxgame.js preload)
      if ((mode === 'prep' && prepXf.kind === 'bossPrep') || (mode === 'battle' && battleMeta?.prep)) fxGame.preload([...views.values(), ...penViews.values()]);
      // 2026-10-31: every other prep and a battle load only the trails of what they show — first shots fly the official trail
      else if (mode === 'prep' || mode === 'battle') fxGame.preload([...views.values()], { trailsOnly: true });
    }
    const dtRaw = (now - lastNow) / 1000;
    lastNow = now;
    const dt = Math.min(0.1, Math.max(0, dtRaw));
    if (dtRaw < 0.25) frameMs = frameMs * 0.9 + dtRaw * 1000 * 0.1;
    fps = 1000 / Math.max(1, frameMs);
    if (!parked) adaptLoad(dtRaw); // a view made ahead would judge the other screen's frames
    vp.width = Math.max(1, host.clientWidth || 1); vp.height = Math.max(1, host.clientHeight || 1);
    clock += dt;
    if ((globalThis.devicePixelRatio || 1) !== lastDpr) { lastDpr = globalThis.devicePixelRatio || 1; resize(); }
    for (const k of PARTS) lapMs[k] = 0;
    lapT = performance.now();
    try {
      stepCamera(now);
      updateHudZoom();
      lap('misc');
      if (board3d) {
        if (board3d.lost) onBoard3dLost();
        else if (!board3d.warming) {
          const t3 = performance.now();
          board3d.render(cam, clock);
          const ms3 = performance.now() - t3;
          if (ms3 > peaks.b3) peaks.b3 = ms3;
        }
      }
      lap('b3');
      tiles.project(cam);
      updateBackdrop(clock);
      lap('tiles');
      if (mode === 'battle') {
        const renderT = /** @type {number} */ (interp.update(now / 1000));
        if (Number.isFinite(renderT)) {
          processEvents(renderT);
          syncBattle(renderT);
          gate.synced = true; // the battle's units stand on the field (the first frame waits for them)
          windUpAttacks(renderT);
          battleCursors.update(renderT);
        }
      } else if (mode === 'prep') {
        for (const [key, pd] of pending) {
          if (now - pd.t > DROP_PENDING_MS) {
            pending.delete(key);
            const v = views.get(key);
            if (v && v._home && (!dragState || dragState.key !== key)) v._tween = { fx: v.x, fy: v.y, fz: v.z, tx: v._home.x, ty: v._home.y, tz: v._home.z, t: 0 };
          }
        }
      }
      lap('ev');
      for (const [key, v] of views) {
        if (v._tween) {
          const tw = v._tween;
          tw.t = Math.min(1, tw.t + dt / 0.22);
          const k = 1 - (1 - tw.t) * (1 - tw.t);
          v.x = tw.fx + (tw.tx - tw.fx) * k; v.y = tw.fy + (tw.ty - tw.fy) * k; v.z = tw.fz + (tw.tz - tw.fz) * k;
          if (tw.t >= 1) v._tween = null;
        }
        const tv = performance.now();
        v.update(dt, cam, clock);
        v._perfMs = (v._perfMs || 0) + performance.now() - tv;   // census(): the views that cost the most
        if (v.remove) { dropView(key); if (mode === 'battle') gone.add(key); }
      }
      if (!penHidden) for (const v of penViews.values()) v.update(dt, cam, clock);
      penLabels?.update(hudUnit(ctx.viewport()), penHidden);
      if (leader && !leaderHidden) leader.view.update(dt, cam, clock);
      lap('units');
      updateInfectionMarks(); // local patch
      lap('inf');
      tiles.update(dt);
      lap('tiles');
      fx.update(dt);
      lap('hud');
      syncStatusFx(/** @type {StatusViews} */ (views), fxGame, mode === 'battle'); // local patch: official status effects (fxstatus.js)
      syncGoldenFx(views, fxGame, mode === 'prep'); // local patch: the official elite glow in the prep (fxgolden.js)
      if (traitFxPending()) drainTraitFx(views, fxGame, mode === 'prep'); // 2026-11-12: m.trait, once its piece's view is up
      // 2026-11-12: 规程's 指令 marks (fxband.js) in the prep — the operators' every frame while there are some (their views
      // are rebuilt, the layer loads late), the tiles' when they changed or until the effect index is up; a battle or
      // enterPrepMode's clear() takes both with the views and the layer's effects
      stepPrepDrag();
      if (mode === 'prep' && (bandMarkUids.size || bandSync || bandTilesWait)) {
        if (bandMarkUids.size || bandSync) syncBandMarks(views, fxGame, true, bandMarkUids);
        if (bandSync || bandTilesWait) bandTilesWait = !fxGame.setBandTiles(prepTileFx());
        bandSync = false;
      }
      lap('status');
      routeCursors.sync(leader && !leaderHidden && mode === 'prep' && prepXf.kind === 'bossPrep' ? leader.stand.entry.paths : null, leader?.stand.entry.fly ? 'FLY' : 'WALK', dt);
      lap('misc');
      fxGame.update(dt, cam, vp); // local patch
      lap('fx');
      impostors.flush();
      lap('imp');
    } catch (err) {
      warnOnce('frame', err);
    }
    for (const k of PARTS) parts[k] = parts[k] * 0.9 + lapMs[k] * 0.1;
  }
  // What the page holds (the perf HUD reads it every SAMPLE_MS: a count that only grows over a match is a leak) — the PIXI
  // display objects under the stage and those drawn (visible all the way up), the texture caches, the ticker's
  // listeners, the view maps — and since the last call the three unit views whose update() took the most time (ms per
  // frame; boss, impostor-drawn), the three effects whose players did (fxGame.perfTop).
  let censusFrame = 0;
  /** @type {{ board: BoardScene | null, frames: number, skipped: number }} */
  let b3Seen = { board: null, frames: 0, skipped: 0 }; // the 3D board's counts at the last census
  function census() {
    const frames = Math.max(1, frameNo - censusFrame);
    censusFrame = frameNo;
    // (`_perfMs`: unset on a view no frame updated yet, which the filter drops)
    const costly = [...views.values()].filter((v) => /** @type {number} */ (v._perfMs) > 0).sort((a, b) => /** @type {number} */ (b._perfMs) - /** @type {number} */ (a._perfMs)).slice(0, 3)
      .map((v) => ({ id: v.info?.defId ?? String(v.id), ms: /** @type {number} */ (v._perfMs) / frames, boss: !!v.isBoss, imp: !!v.imp }));
    for (const v of views.values()) v._perfMs = 0;
    let objs = 0, shown = 0;
    const walk = (/** @type {PIXI.Container} */ o, /** @type {boolean} */ on) => {
      objs++;
      const vis = on && o.visible !== false && o.renderable !== false;
      if (vis) shown++;
      const cs = o.children;
      if (cs) for (let i = 0; i < cs.length; i++) walk(cs[i], vis);
    };
    walk(app.stage, true);
    const keys = (/** @type {object | null | undefined} */ o) => (o ? Object.keys(o).length : null);
    const fs = fxGame.stats();
    // 2026-10-31: the GPU memory the counts above miss — the 3D board's GL textures / geometries and its draws vs kept
    // pictures since the last census (board3d/scene.js BOARD_REDRAW_MAX_S), the effect layers' GL copies and library
    // (fxGame stats gl / lib), the spine LRU's skeletons and their estimated weight (assets.js spineDataWeight)
    let b3 = null;
    if (board3d) {
      const st = board3d.stats();
      const seen = b3Seen.board === board3d ? b3Seen : { frames: 0, skipped: 0 };
      b3 = { tex: st.textures, geo: st.geometries, drawn: st.frames - seen.frames, kept: st.skipped - seen.skipped };
      b3Seen = { board: board3d, frames: st.frames, skipped: st.skipped };
    }
    const sp = assets.spine?.stats?.() ?? null;
    return {
      objs, shown, tex: keys(P.utils?.TextureCache), base: keys(P.utils?.BaseTextureCache), ticker: app.ticker.count ?? null,
      views: views.size, pen: penViews.size, gone: gone.size, fxLive: fs.live, fxNotes: fs.notes, fxTrails: fs.trails,
      topUnits: costly, topFx: fxGame.perfTop?.(3) ?? [],
      lodSec: lodSec.splice(0, 4, 0, 0, 0, 0), lodSteps: lodSteps.splice(0), fxSkip: fxGame.perfSkips?.() ?? null,
      b3, fxGl: fs.gl ?? null, fxLib: fs.lib ?? null, spine: sp ? { n: sp.size, mb: sp.weight / 2 ** 20, idleMb: sp.idleWeight / 2 ** 20 } : null,
    };
  }
  // local patch (LOCAL-PATCH.md 「공식 맵 렌더링」): the red 「!!!」 of the 活性源石 buff (render/infectionMark.js) — in prep
  // over the board pieces standing on the tile, in battle over every ground unit that has touched one in the battle on
  // screen (the buff outlasts the battle: duration 300 s after the last contact; the sim does not report it)
  /** @type {ReturnType<typeof createInfectionMarks> | null} */
  let infMarks = null;
  const infTouched = createInfectionTouches();
  function updateInfectionMarks() {
    if (!infMarks) {
      if (frameNo % 60 !== 1) return;
      const icon = assets.localUrl?.('board/fx', 'kuangre_01'), glow = assets.localUrl?.('board/fx', 'star_02');
      if (!icon || !glow) return;
      infMarks = createInfectionMarks(P, layers.bars, { icon, glow });
    }
    /** @type {{ x: number, y: number, s: number }[]} */
    const list = [];
    const onTile = (/** @type {{ x: number, y: number }} */ v) => tiles.tile(Math.round(v.y), Math.round(v.x)).mat === 'infection';
    const mark = (/** @type {{ culled?: unknown, screen?: { x: number, top: number, s: number } | null }} */ v) => { if (!v.culled && v.screen) list.push({ x: v.screen.x, y: v.screen.top, s: v.screen.s }); };
    if (mode === 'battle') {
      for (const [key, v] of views) {
        if (!(v instanceof UnitView) || !v.alive || v.flying) continue;
        // a scouted board (a teammate's, or a spectator's seat during prep) is a prep: the pieces standing on the tile now
        if (battleMeta?.prep ? onTile(v) : infTouched.see(battleMeta, key, onTile(v))) mark(v);
      }
    } else {
      infTouched.clear();
      if (mode === 'prep') {
        for (const e of prepPieces) {
          const v = e.area === 'board' ? views.get(e.key) : null;
          if (v instanceof UnitView && !v.lift && !v._tween && onTile(v)) mark(v);
        }
      }
    }
    infMarks.update(list, clock);
  }
  app.ticker.add(frame);
  // render-cost probe (PIXI renders at UPDATE_PRIORITY.LOW = -25)
  let renderT0 = 0, renderMs = 0;
  const preRender = () => { if (!gate.frameNoted) notePending(); renderT0 = performance.now(); };
  const postRender = () => {
    if (!renderT0) return;
    const ms = performance.now() - renderT0;
    renderMs = renderMs * 0.9 + ms * 0.1;
    lastDraw = ms;
    if (ms > peaks.draw) peaks.draw = ms;
    afterRender(ms);
  };
  app.ticker.add(firstFrames, null, -23);
  app.ticker.add(preRender, null, -24);
  app.ticker.add(postRender, null, -26);

  // ---- first frame ----------------------------------------------------------------------------------------------
  // An iPhone report (2026-10-17, a page reopened mid-match): one PIXI render of 11 s right after the mount, the loading
  // screen frozen over it — the first frame that draws the field uploads every texture on it at once (the units' Spine
  // atlases, the board art). Until the view is ready the world layer is not drawn (`renderable`), each frame uploads the
  // textures it holds for UPLOAD_MS at most (one at least), and the game keeps its loading screen (isReady() / 'ready'):
  // ready once the prep is set or the battle's first snapshot has placed its units, no unit model is still loading and
  // every texture is up for two frames in a row — then one frame draws the world and 'ready' fires after it. READY_MAX_MS after the mount it is ready anyway (what
  // is left goes up in that frame, as before). The report's `mount:` line notes the first frame and the field shown.
  const READY_MAX_MS = 6000, UPLOAD_MS = 6;
  /** @type {{ open: boolean, since: number, quiet: number, reveal: boolean, cut: boolean, synced: boolean, n: number, ms: number, max: number, maxOf: string, timer: ReturnType<typeof setTimeout> | 0, frameNoted: boolean, pending: string | null }} */
  const gate = { open: true, since: 0, quiet: 0, reveal: false, cut: false, synced: false, n: 0, ms: 0, max: 0, maxOf: '', timer: 0, frameNoted: false, pending: null };
  world.renderable = false;
  /** A base texture for the report: its source kind and size (`canvas 2048×2048`, `img 1024×512`, `bitmap …`). */
  const textureLabel = (/** @type {PIXI.BaseTexture} */ bt) => {
    const src = bt?.resource?.source;
    const kind = !src ? 'other' : typeof HTMLCanvasElement !== 'undefined' && src instanceof HTMLCanvasElement ? 'canvas'
      : typeof HTMLImageElement !== 'undefined' && src instanceof HTMLImageElement ? 'img'
        : typeof ImageBitmap !== 'undefined' && src instanceof ImageBitmap ? 'bitmap' : 'other';
    return `${kind} ${bt?.realWidth | 0}×${bt?.realHeight | 0}`;
  };
  /**
   * The base textures on the stage not uploaded yet (a Text redraws its canvas when it is drawn: left to that frame);
   * `drawn`: only those the next render draws (the world layer is skipped while it is not renderable).
   */
  function texturesToUpload(drawn = false) {
    const uid = app.renderer.CONTEXT_UID;
    const out = new Set();
    const visit = (/** @type {PIXI.Container} */ o) => {
      if (!o || o.destroyed || o.visible === false || (drawn && o.renderable === false)) return;
      // a Sprite / TilingSprite texture, or a Mesh's (the Spine regions)
      const bt = typeof o.updateText === 'function' ? null : (o._texture || o.shader?.texture)?.baseTexture;
      if (bt && bt.valid && !bt.destroyed && !bt.framebuffer) {
        const gt = bt._glTextures?.[uid];
        if (!gt || gt.dirtyId !== bt.dirtyId) out.add(bt);
      }
      const ch = o.children;
      if (ch) for (let i = 0; i < ch.length; i++) visit(ch[i]);
    };
    visit(app.stage);
    return out;
  }
  const modelsLoading = () => {
    for (const v of views.values()) if (v._spineBusy) return true;
    for (const v of penViews.values()) if (v._spineBusy) return true;
    return !!leader?.view?._spineBusy;
  };
  function firstFrames() {
    if (!gate.open || (!gate.since && !parked) || gate.reveal || destroyed) return;
    const t0 = performance.now();
    const todo = texturesToUpload();
    let up = 0;
    for (const bt of todo) {
      if (up && performance.now() - t0 >= UPLOAD_MS) break;
      const t1 = performance.now();
      try { app.renderer.texture.bind(bt); } catch { /* left to the frame that draws it */ }
      const ms = performance.now() - t1;
      gate.n++;
      gate.ms += ms;
      if (ms > gate.max) { gate.max = ms; gate.maxOf = textureLabel(bt); }
      up++;
    }
    if (parked) {
      // made ahead behind another screen: once what it holds is up for two frames (its prep pieces' models loaded), it
      // draws nothing more until it is shown (park(false) starts the gate) — art that lands meanwhile starts it again
      // (wakeParked)
      gate.quiet = up === todo.size && !modelsLoading() ? gate.quiet + 1 : 0;
      if (gate.quiet >= 2) { gate.quiet = 0; app.ticker.stop(); }
      return;
    }
    // a battle's units come with its first snapshot (enterBattle alone draws an empty field); the prep's with setPrep
    const staged = mode === 'battle' ? gate.synced : mode === 'prep';
    const quiet = up === todo.size && staged && !modelsLoading();
    gate.quiet = quiet ? gate.quiet + 1 : 0;
    if (gate.quiet >= 2) revealWorld(false);
  }
  /** @param {boolean} cut */
  function revealWorld(cut) {
    if (!gate.open || gate.reveal) return;
    gate.reveal = true;
    gate.cut = cut;
    world.renderable = true;
  }
  /** @param {number | null} drawMs */
  function closeGate(drawMs) {
    if (!gate.open) return;
    gate.open = false;
    clearTimeout(gate.timer);
    world.renderable = true;
    timing?.late('shown', [`${gate.n} textures up in ${(gate.ms / 1000).toFixed(1)} s, longest ${Math.round(gate.max)} ms${gate.maxOf ? ` (${gate.maxOf})` : ''}`,
      drawMs != null ? `frame js ${Math.round(lastJs)}, draw ${Math.round(drawMs)} ms` : 'no frame',
      gate.cut ? `cut at ${READY_MAX_MS / 1000} s` : null, board3d?.warming ? '3d still warming' : null].filter(Boolean).join(', '));
    emit('ready');
  }
  /** What the report says about the textures the first PIXI render uploads (taken just before it). */
  function notePending() {
    if (gate.frameNoted || gate.pending) return;
    let n = 0, big = null, px = 0;
    try {
      for (const bt of texturesToUpload(true)) {
        n++;
        const a = (bt.realWidth || 0) * (bt.realHeight || 0);
        if (a > px) { px = a; big = bt; }
      }
    } catch { /* a destroyed object meanwhile: no note */ }
    gate.pending = n ? `${n} new textures, largest ${textureLabel(big)}` : 'no new textures';
  }
  /** @param {number} ms */
  function afterRender(ms) {
    if (!gate.frameNoted) { gate.frameNoted = true; timing?.late('frame', [`js ${Math.round(lastJs)}, draw ${Math.round(ms)} ms`, gate.pending].filter(Boolean).join(', ')); }
    if (gate.reveal) closeGate(ms);
  }
  /** A parked view draws again until what just landed (board art, the 3D board, the stage scene) is up. */
  function wakeParked() {
    if (parked && !destroyed) app.ticker.start();
  }
  /**
   * Made ahead behind another screen (ui/fieldHost.js prewarmField) or shown: parked, the textures go up and the ticker
   * stops (firstFrames); shown, the ticker runs and the first-frame gate starts as for a view just mounted — the game
   * keeps its loading screen until the prep or the battle it is given is up (isReady / 'ready').
   * @param {boolean} on
   */
  function park(on) {
    if (destroyed) return false;
    const next = !!on;
    if (next === parked) return true;
    parked = next;
    gate.quiet = 0;
    if (parked) {
      clearTimeout(gate.timer);
      gate.timer = 0;
      if (gate.open && !gate.reveal) gate.since = 0; // firstFrames uploads, then stops the ticker
      else app.ticker.stop();
      return true;
    }
    timing?.late('unparked');
    app.ticker.start();
    if (gate.open && !gate.since && !gate.reveal) openGate();
    return true;
  }
  /** The mount is done: the gate's clock starts (a page hidden meanwhile draws no frame: the cut closes it). */
  function openGate() {
    gate.since = performance.now();
    gate.timer = setTimeout(() => {
      if (destroyed || !gate.open) return;
      revealWorld(true);
      gate.timer = setTimeout(() => { if (!destroyed) closeGate(null); }, 1000);
    }, READY_MAX_MS);
  }

  // ---- resize ---------------------------------------------------------------------------------------------------

  function resize() {
    if (destroyed) return;
    const sz = size();
    const res = dpr();
    if (app.renderer.resolution !== res) app.renderer.resolution = res;
    app.renderer.resize(sz.width, sz.height);
    board3d?.resize(sz.width, sz.height, boardDpr());
    layoutBackdrop();
    reframe();
  }
  /** @type {ResizeObserver | null} */
  let ro = null;
  if (typeof ResizeObserver === 'function') {
    ro = new ResizeObserver(() => resize());
    setupCleanup.push(() => /** @type {ResizeObserver} */ (ro).disconnect());
    ro.observe(host);
  }
  // a DPR change without a size change (window dragged to another monitor, zoom) must re-rasterise too; polled
  // per frame because not every browser fires a resize / matchMedia change for it
  let lastDpr = globalThis.devicePixelRatio || 1;
  layoutBackdrop();
  timing?.part?.('layout');

  // ---- late assets, hidden tabs (public issue #8 item 5: operators drawn as image-less placeholders) ----------------------
  // The asset manifest (or the local-client one) arrived after views were built — a reload whose manifest fetch was slow or
  // failed (assets.js onChange): every view re-resolves what it could not draw (UnitView.retryAssets) and the prep pieces
  // re-read their item icons. The tab shown again: a manifest still missing is asked for again and views without a model
  // load it again at once (their bounded retries never run while hidden: no frames).
  function onAssets() {
    if (destroyed) return;
    loadShadow();
    loadMountains();
    if (mode === 'prep' && lastPrep) applyPrep(lastPrep.ps, lastPrep.o, true);
    for (const v of views.values()) v.retryAssets?.();
    for (const v of penViews.values()) v.retryAssets?.();
    leader?.view.retryAssets?.();
  }
  const offAssets = typeof assets.onChange === 'function' ? assets.onChange(onAssets) : null;
  setupCleanup.push(() => offAssets?.());
  // the files the prep pieces are read from (pieceInfo) arrived again — a season switch (data.js setSeason) fetches them
  // after the season's game texts, so a prep synced in between read the previous season's chess.json, whose ids are other
  // operators there: the pieces read them again (a piece whose model changed is rebuilt: setPrep `sig`)
  const PREP_FILES = new Set(['chess', 'tokens', 'items', 'backups']);
  const offData = typeof opts.data?.subscribe === 'function' ? opts.data.subscribe((name) => {
    if (destroyed || !PREP_FILES.has(name) || mode !== 'prep' || !lastPrep) return;
    if (typeof /** @type {NonNullable<typeof opts.data>} */ (opts.data).status === 'function' && /** @type {(name: string) => unknown} */ (/** @type {NonNullable<typeof opts.data>} */ (opts.data).status)(name) !== 'ready') return; // not while it is refetched
    applyPrep(lastPrep.ps, lastPrep.o, true);
  }) : null;
  setupCleanup.push(() => offData?.());
  const onVisible = () => {
    if (destroyed || globalThis.document?.visibilityState !== 'visible') return;
    // a 3D board that could not come up (or whose rebuilds were used up) tries again: phones drop the context in the
    // background, and come back with a working GPU
    if (want3d && !board3d && !recover.off && retry3d.wake()) noteRender('3d retry', 'page shown');
    if (assets.loaded === false && typeof assets.ready === 'function') assets.ready();
    for (const v of views.values()) v.retryAssets?.();
    for (const v of penViews.values()) v.retryAssets?.();
    leader?.view.retryAssets?.();
  };
  globalThis.document?.addEventListener?.('visibilitychange', onVisible);
  setupCleanup.push(() => globalThis.document?.removeEventListener?.('visibilitychange', onVisible));

  // ---- public API ---------------------------------------------------------------------------------------------

  view = {
    setStage: setStageShown,
    setCamera,
    setPrep,
    /** False while the first frame is held back behind the loading screen (textures going up); 'ready' ends it. */
    isReady: () => !gate.open,
    park,
    /** Enemy preview pen: a list in m.private.nextEnemies shape, or null to empty it (setPrep does this itself). */
    setPen(list) { if (destroyed) return false; setPenList(Array.isArray(list) ? list : null); return true; },
    enterBattle,
    pushSnapshot,
    pushEvents,
    /**
     * Client-side combat glue (DESIGN §14): battle frames come from the local simulation (public/js/battle/runner.js)
     * every animation frame instead of the network, so the render clock trails them by ~2 frames (not the 100 ms
     * jitter buffer) and runs at the battle's game speed. `{ on: false }` restores the network settings.
     */
    /** local patch: /debug.html plays one official effect prefab (`bundle/prefab`) on a battle unit (render/fxgame.js debugPlay). */
    debugFx(key, unitId, o) { const v = views.get(unitId); return v ? fxGame.debugPlay(key, v, o) : Promise.resolve(false); },
    setLocalFeed(o) {
      const on = !!(o && o.on);
      const speed = Number(o && o.speed) > 0 ? Number(/** @type {{ speed?: unknown }} */ (o).speed) : 2;
      interp.delay = on ? 0.034 : 0.1;
      interp.defaultRate = on ? Math.min(20, speed) : 2;
      interp.maxRate = on ? Math.max(8, speed * 1.5) : 8;
      return true;
    },
    highlightTiles(tilesList, style) {
      if (tilesList == null || (Array.isArray(tilesList) && !tilesList.length && style == null)) { clearHl(); return true; }
      const st = style ?? 'range';
      const key = hlKey(st);
      if (Array.isArray(tilesList) && tilesList.length) hlReq.set(key, { tiles: tilesList, style: st }); else hlReq.delete(key);
      drawHighlight(tilesList, st, key);
      syncLeaderHits();
      return true;
    },
    on(name, fn) {
      if (typeof fn !== 'function') return () => {};
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(fn);
      return () => listeners.get(name)?.delete(fn);
    },
    off(name, fn) { listeners.get(name)?.delete(fn); },
    pieceScreenRect(uid) {
      let v = views.get('p:' + uid);
      if (!v) for (const x of views.values()) if (x.uid === uid || x.info?.uid === uid || x.id === uid) { v = x; break; }
      // a view built this frame is placed by its first update: before that its screen record is still (0, 0)
      if (!v || v.destroyed || !v.placed) return null;
      const b = v.bounds();
      const r = canvas.getBoundingClientRect();
      const left = r.left + b.x, top = r.top + b.y;
      return { left, top, right: left + b.width, bottom: top + b.height, width: b.width, height: b.height, x: left, y: top };
    },
    /**
     * Screen geometry of a BOARD-space tile (in the Final Assault prep: where that board tile is drawn on the boss
     * field). `mirror` = the prep field is mirrored (the right-hand player): a screen-right swipe is board LEFT.
     */
    tileScreen(row, col) {
      if (destroyed || !Number.isInteger(row) || !Number.isInteger(col)) return null;
      const d = mode === 'prep' ? prepXf.toDisp(row, col) : { row, col };
      // Final Assault prep: a board tile that does not land on the boss field (a range reaching past it) has no screen
      // place there (the same rule as the highlights, render/prepfield.js tilesToDisp)
      if (mode === 'prep' && prepXf !== IDENTITY && !tilesToDisp(prepXf, [[row, col]]).length) return null;
      const z = heightAt(d.row, d.col);
      const r = canvas.getBoundingClientRect();
      const c = cam.project(d.col, d.row, z);
      if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) return null;
      const corner = (/** @type {number} */ dx, /** @type {number} */ dy) => { const p = cam.project(d.col + dx, d.row + dy, z); return /** @type {[number, number]} */ ([r.left + p.x, r.top + p.y]); };
      return { x: r.left + c.x, y: r.top + c.y, s: c.s, poly: [corner(-0.5, 0.5), corner(0.5, 0.5), corner(0.5, -0.5), corner(-0.5, -0.5)], mirror: mode === 'prep' && prepXf.mirror };
    },
    /**
     * What lies under a CLIENT point in the prep, judged as the piece drag judges it (render/drag.js): the own piece
     * standing on the tile there and that BOARD-space tile — for a drag that starts in the DOM (ui/bandSkill.js, 规程's
     * 指令). null outside the prep or off the canvas.
     */
    pickAt(clientX, clientY) {
      if (destroyed || mode !== 'prep') return null;
      const r = canvas.getBoundingClientRect();
      const x = clientX - r.left, y = clientY - r.top;
      if (!(x >= 0 && y >= 0 && x <= r.width && y <= r.height)) return null;
      const p = pieceAt(x, y);
      const t = pickBoardTile(x, y);
      return { piece: p ? { uid: p.uid, kind: p.kind, area: p.area } : null, tile: t && t.row >= 0 ? { row: t.row, col: t.col } : null };
    },
    /**
     * True when the view itself stripes range previews ('facing' / 'selRange' / 'range' groups) under the units (the 2D
     * board): the direction wheel then needs no striped overlay of its own (it would cover the units).
     */
    stripesUnder() { return !destroyed && (!board3d || !!board3d.overlay); }, // local patch: the 3D board's own range overlay
    /** Seconds until the rest phase's 盐坨子炮 on stage tile (row, col) shoots next, or null (fxgame.js cannonCountdown). @param {number} row @param {number} col */
    cannonCountdown(row, col) { return destroyed ? null : fxGame.cannonCountdown(row, col); },
    /** Where the prep pieces are shown: { kind: 'board'|'bossPrep', side: 'L'|'R', mirror } (render/prepfield.js). */
    prepField() { return { kind: prepXf.kind, side: prepXf.side, mirror: prepXf.mirror }; },
    holdPiece(uid, tile) {
      if (destroyed || !Number.isInteger(uid)) return false;
      unOverlap(uid);
      if (!tile || !Number.isInteger(tile.row) || !Number.isInteger(tile.col)) {
        held.delete(uid);
        releaseHome(uid);
        if (legalKeep?.uid === uid) { legalKeep = null; if (!dragState) clearHl('legal'); } // local patch: lit through the direction step
        return true;
      }
      const w = boardWorld(tile.row, tile.col);
      // another piece on that battle tile (a swap): it is greyed and the held one stands raised over it (the client's
      // `_TryMoveToNextState` / `_DoBattleOverlap`, docs/rules/ui.md 「배치 UI」); the piece's own tile holds nobody
      // else (the drag took it off its tile: AutoChessDummyManager.MarkLeaving)
      const under = prepPieces.find((e) => e.area === 'board' && e.uid !== uid && e.row === tile.row && e.col === tile.col);
      const uv = under ? views.get(under.key) : null;
      if (uv && typeof uv.setOverlap === 'function') {
        w.z += HOME_MARK.overlapLift;
        uv.setOverlap(true);
        overlaps.set(uid, /** @type {PrepEntry} */ (under).key);
      }
      held.set(uid, w);
      const key = 'p:' + uid;
      const v = views.get(key);
      if (legalKeep?.uid === uid && board3d?.overlay && !dragState) { overlay3d.set('legal', legalKeep.tiles); syncOverlay3d(); } // local patch
      if (v && !v.destroyed && (!dragState || dragState.key !== key)) {
        v._home = w;
        if (Math.abs(v.x - w.x) + Math.abs(v.y - w.y) + Math.abs(v.z - w.z) > 1e-3) v._tween = { fx: v.x, fy: v.y, fz: v.z, tx: w.x, ty: w.y, tz: w.z, t: 0 };
        v.lift = 0;
      }
      return true;
    },
    /** Show a prep piece facing a BOARD-space direction (drawn mirrored on the right half of the Final Assault prep). */
    setPieceDir(uid, dir) {
      const v = views.get('p:' + uid);
      if (!v || v.destroyed || typeof v.setDir !== 'function' || typeof dir !== 'string') return false;
      v.setDir(prepXf.dirToDisp(dir.toUpperCase()));
      return true;
    },
    setSettings(s) {
      if (!s || typeof s !== 'object') return;
      if (typeof s.damageNumbers === 'boolean') settings.damageNumbers = s.damageNumbers;
      if (typeof s.eliteBadge === 'boolean') settings.eliteBadge = s.eliteBadge; // render/elite-mark.js
      if (typeof s.otherSkins === 'boolean') settings.otherSkins = s.otherSkins; // the skin gate, from the next scene
      if (Number.isInteger(s.frameLimit)) setFrameLimit(/** @type {number} */ (s.frameLimit));
      if (s.quality === 'auto') { autoPick = true; applyQuality(autoQuality()); }
      else if (s.quality === 'high' || s.quality === 'medium' || s.quality === 'low') { autoPick = false; applyQuality(s.quality); }
    },
    resize, reframe,
    /** Dev / settings: switch the board layer ('3d' loads three.js + the art when available; '2d' = atlas board). */
    async setBoardMode(m) {
      if (destroyed) return false;
      if (m === '2d') { recover.off = true; retry3d.cancel(); disable3d(); return false; }
      recover.off = false; retry3d.reset();
      if (board3d) return true;
      if (!webgl2Available(true)) return false; // an explicit request: a slow GPU is the caller's choice
      const r = await loadBoard3d(assets, { retry: true }).catch(() => null);
      if (r?.status !== 'ok') return false;
      recover.THREE = r.THREE; recover.pack = r.pack;
      return enable3d(r.THREE, r.pack);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      try { ro?.disconnect(); } catch { /* ignore */ }
      try { offAssets?.(); } catch { /* ignore */ }
      try { offData?.(); } catch { /* ignore */ }
      offAuto();
      globalThis.document?.removeEventListener?.('visibilitychange', onVisible);
      removeInput();
      offShadow?.();
      signal?.removeEventListener('abort', /** @type {() => void} */ (onAbort));
      app.ticker.remove(frame);
      app.ticker.remove(firstFrames);
      app.ticker.remove(preRender);
      app.ticker.remove(postRender);
      clearTimeout(gate.timer);
      retry3d.cancel();
      drag.reset();
      for (const k of [...views.keys()]) dropView(k);
      clearPen();
      holdScene(false); // no scene any more: the quiet budget may free the skeletons (lobby / room / result)
      try { fx.destroy(); } catch { /* ignore */ }
      try { routeCursors.clear(); } catch { /* ignore */ }
      try { battleCursors.clear(); } catch { /* ignore */ }
      try { fxGame.destroy(); } catch { /* ignore */ } // local patch
      try { tiles.destroy(); } catch { /* ignore */ }
      try { impostors.destroy(); } catch { /* ignore */ }
      try { itemModels.destroy(); } catch { /* ignore */ }
      listeners.clear();
      try { board3d?.destroy(); } catch { /* ignore */ }
      board3d = null;
      try { board3dCanvas?.remove(); } catch { /* ignore */ }
      canvas.removeEventListener('webglcontextlost', onPixiLost);
      canvas.removeEventListener('webglcontextrestored', onPixiRestored);
      releaseGl(app.renderer);
      try { app.destroy(true, { children: true, texture: false, baseTexture: false }); } catch { /* ignore */ }
      canvas.remove();
    },
    /** The bug report's upload check of this view's renderer (render/app/gl-check.js; reads pixels back: not per frame). */
    uploadCheck() { return destroyed ? null : { ...uploadCheck(P, app.renderer), losses: pixiCtx.losses }; },
    stats() {
      return {
        fps: Math.round(fps * 10) / 10, frameMs: Math.round(frameMs * 100) / 100, cpuMs: Math.round(cpuMs * 100) / 100, renderMs: Math.round(renderMs * 100) / 100, mode, units: views.size, impostor: impInterval, impostorAtlas: { ...impostors.stats }, itemModels: { ...itemModels.stats }, boardArt: !!tiles.atlas.art,
        board3d: board3d ? { on: true, ...board3d.stats(), losses: recover.count }
          : { on: false, pref: boardPref, error: board3dError, recovering: retry3d.state().pending, waiting: retry3d.state().waiting || retry3d.state().spent, losses: recover.count },
        pen: penViews.size, prepField: prepXf.kind === 'bossPrep' ? prepXf.side : null, lod: loadLevel, culled: culledCount,
        ...fx.counts, spine: assets.spine?.stats ? assets.spine.stats() : null, renderT: interp.renderT, rate: interp.rate,
        buffered: interp.size, camera: cam.params(),
        fxGame: fxGame.stats(), // local patch
        res: app.renderer.resolution, boardRes: board3d ? board3d.size.dpr : null,
        parts: Object.fromEntries(PARTS.map((k) => [k, Math.round(parts[k] * 100) / 100])),
      };
    },
    census,
    /** The longest single frame costs (ms) since the last call, then reset (the perf HUD; b3 null without a 3D board). */
    takePeaks() {
      const p = { js: peaks.js, draw: peaks.draw, b3: board3d ? peaks.b3 : null };
      peaks.js = peaks.draw = peaks.b3 = 0;
      return p;
    },
    get mode() { return mode; },
    /** Dev hooks (demo / tests). */
    debug: {
      app, get cam() { return cam; }, get board3d() { return board3d; }, overlay3d, tiles, views, penViews, get leader() { return leader; }, interp, fx, ctx, drag, get camKind() { return viewKind(camKind, camOpts); },
      promotions,
      // picking (render/pick.js) at canvas px: the prep piece / battle view / pen view there, the ground tile under it
      pick: { pieceAt, battleUnitAt, penUnitAt, groundTile },
    },
  };
  // All teardown dependencies now exist. Aborting during either asset wait immediately releases
  // the renderer, ticker and listeners; late shared asset results see destroyed and do nothing.
  setupCleanup.length = 0;
  onAbort = () => /** @type {FieldView} */ (view).destroy();
  signal?.addEventListener('abort', onAbort, { once: true });
  signal?.throwIfAborted();
  timing?.step('setup');
  await waitStep('art', artPromise, waitCap(2500));
  await waitStep('skins', skinsReady, waitCap(1500));
  if (want3d) await waitStep('3d', boardReady, waitCap(6000));
  signal?.throwIfAborted();
  if (!parked) openGate();
  return view;
  } catch (err) {
    if (view) view.destroy();
    else {
      destroyed = true;
      for (const dispose of setupCleanup.reverse()) { try { dispose(); } catch { /* continue cleanup */ } }
    }
    throw err;
  }
}
