// render/units.js — per-unit views for battle units and prep pieces (DESIGN §9).
//
// UnitView = shadow sprite (shadow layer) + body container (depth-sorted unit layer: Spine actor or
// the avatar-in-rarity-diamond fallback) + HUD container (bar layer: HP bar with delayed "ghost" damage, SP bar
// with ready glow / draining skill bar, tier chip, status icons, blocked marker). The fallback shows at once and
// cross-fades to the Spine model when it has loaded (the game never blocks on Spine); an optional local-client model
// (assets.js spineEntry `fallback`, DESIGN §13: 灼热源石虫 / 炽焰源石虫) falls back to the web model first; that web alias
// (the plain 源石虫) is drawn tinted toward the slug's own colours (ALIAS_TINT). A model that failed or timed out is
// loaded again after SPINE_RETRY_MS (bounded), and `retryAssets()` re-resolves a view's picture and model when the
// asset manifest arrives after the view was built or the tab is shown again (render/app.js; public issue #8 item 5:
// after a reload whose manifest was slow or failed, every operator stayed the image-less placeholder for good); a load
// begun while the tab was hidden and still in flight SPINE_STUCK_MS after it is shown again is started again
// (assets.js spine.restart: GitHub #68, such a load may never settle — its view stayed the placeholder). Every
// bar is a tinted Texture.WHITE sprite, so HUDs batch into few draw calls.
//
// Placement: feet anchored at world (x, y, z); scale = camera px-per-tile at the feet × UNIT.modelScale, so
// chibis shrink with distance like the original. An enemy's model is also scaled by its official prefab factor
// (enemies.json `modelScale`, user playtest #6 item 9: the official battle prefab shrinks e.g. 威龙 to 0.16 / 0.27 of
// the standard size — tools/build-data.mjs enemyModelSize; `enemyModelScale`). Operators and summons face their deploy direction `dir`
// (research 09 §1.2, DESIGN §3: UP|RIGHT|DOWN|LEFT, chosen with the direction wheel; UnitInfo / piece `dir`, else
// the legacy `facing` ±1): the Back model for UP (when one exists, research 07 §5.5), the Front model for RIGHT and
// DOWN (a three-faced summon's Down model: _wantsDown), mirrored for LEFT; the orange ground wedge "›" of prep board pieces points along `dir` (rotated on the ground
// plane). `setDir(dir)` re-orients a live view (swapping Front ⇄ Back without a fallback flash). In battle an attack turns
// an operator to its target and it faces `dir` again with no target left (`face`, turnTo — render/face-turn.js,
// docs/rules/render.md 「공격 방향」): mirrored toward a target behind it, the Back model for one above it, each change played
// as the client's 0.15 s turn about the upright axis (`turnS`: the model narrows to edge-on, changes, widens). Enemies flip by the
// sign of their horizontal velocity (with hysteresis). A dead or knocked-out operator facing UP falls and lies with its
// Front model — 131 of the 135 Back skeletons have no Die clip (GitHub issue #25: the Back model went on with its
// attack loop under the redeploy ring) — and stands up again with the Back model (`_wantsBack`, `_syncModel`).
//
// Knocked-out operators (user playtest #4 item 9, b.snap `down`): `setDown([id, respawnAt, respawnTime, state, row,
// col])` keeps a dead operator on the tile it lies on (row / col: its home, wherever it fell — sim Battle.restTile,
// player report F5 after 0.1.0) in its knocked-down pose — the client's dead-like dummy (SpineActor.fall: its Stun clip,
// else Die, held on its last frame; the Front model's for one facing UP unless its Back skeleton has such a clip, see
// above), its colour at half (downTint) — with a redeploy ring above its head:
// the client's countdown when its art is installed (hud-bars.js RespawnHud: the time left as a white ring draining
// clockwise on the clock disc, cost_lack while DP is short, nothing once it only waits for its tile); without it a drawn
// one — a dark disc, a mint arc filling as the respawn timer runs and the seconds left; once the timer is done and it still
// waits, a full amber ring with "DP" (not enough DP) or a red ring with "!" (its tile is taken). `onDeploy` (the
// redeploy) plays the deploy clip and restores the normal look; `setDown(null)` on a dead view takes it away.
// An operator that enters a battle already knocked out (联防, user playtest #5 item 2: sim 'die' reason 'forcedExit')
// goes down with `die(true)`: straight to the held end of the clip, no fall.
// Enemy modes (the `form` of a sim fx — shared/protocol.js fxForm — → `setForm(form, fx)`): 掠海漂移体 dropping to 爬行模式
// (user playtest #5 item 1) plays its skeleton's 'Change' clip once, then the crawl set (*_02); 暴鸰 flies on without its
// bomb (*_2) after the drop (feedback D4); 转译基底's forms, the 逐火 embers, 再生's puppet, the leaders' 重生 and 守墓石像
// likewise (user report after 0.1.0) — FORMS; an operator's form is a 傀儡师's 替身 (GitHub issue #44). A view built later
// (`info.form` = UnitInfo `form`, the sim's current form, through render/app.js renderInfo) starts in the mode; a dead
// summon's view keeps the form it died in (`_dieForm`) for a model built while it goes.
// Element gauges (b.snap `elem` → sample `el` / `elFill` / `elUntil` / `elDur`), the official form (PRTS 元素: "模型
// 下部会显示对应的元素图标，并以白条显示剩余的元素值"; enemies "小尺寸图标（不显示元素图标，仅根据元素种类改变背景色）"): a row
// right under the unit's own HP / SP bars and inside their span — the element's disc at the left (operators with its
// glyph, enemies smaller and plain) and a white bar of the remaining 元素值 (1 − fill) that runs out right to left
// like the HP bar above it; during a 爆发冷却 the bar refills over the cooldown (PRTS: "元素条显示缓慢恢复至上限"), drawn in
// the element's colour with the disc pulsing [ASSUMED look], so a refill never reads as 元素值 still left while the
// burst's stun / damage / 凋亡 ticks hit the unit. User playtest #6 (report 11): the v2.3 ring right of the bars sat on
// the next operator's tier chip and bars (drawn under them) and read as that operator's gauge, a shrinking ring reads
// like a filling progress ring, and its refill was the same white as the 元素值 left. The disc comes from the hudRings
// atlas, the bars are tinted Texture.WHITE sprites; built on first use and hidden when idle.
//
// ItemView renders hand items as their equipment model (render/item-models.js) or a floating icon plate; DeviceView renders battle devices (crates) as 3D boxes
// with an HP bar once damaged.
//
// Cost control (low-end devices): a unit whose body is outside the viewport (`ctx.viewport()`, with a margin) is not
// animated or drawn at all (its clock catches up, ≤ 0.5 s, when it comes back); `opts.lod: 'idle'` (the enemy preview
// pen: idle loops only) animates through the impostor atlas every 3rd frame; under the view's adaptive load level
// (`ctx.loadLevel()` 1–3, app.js) small / far units (< ~56 px per tile) animate every 2nd frame, and from level 2 on
// every unit does.
//
// Picking is by tile (render/pick.js, user playtest #4 item 1): views carry no hit shapes; `bounds()` is the drawn body's
// screen rect for tooltips and overlays (view.pieceScreenRect). A dragged (lifted) item plate is drawn centred on its
// ground point, i.e. on the pointer (render/app.js).

import { ANIM, DOWN_STATE, UF } from '../../../shared/constants.js';
import { DIR_STEP, isDir } from '../../../shared/dir.js';
import { SpineActor, bornRateOf } from './spine.js';
import { isStepCast } from './fxmap.js';
import { diamondTexture, shadowTexture, fxAtlas, tierChip, statusTexture, itemTexture, hudRings, ringArc, downLabel, HUD_DISC, ELEMENT_RING } from './textures.js';
import { COLORS, TIER_COLORS, ENEMY_FRAME, UNIT, PROJ, statusIconKey, statusIconSuppressed } from './style.js';
import { drawCrate, rowDepthKey, ROW_KEY, deviceBoxOf, DEVICE_BOX } from './tiles.js';
import { CANNON_KEY } from '../../../shared/stage-cannon.js';
import { FacingMarker, facingTextures } from './facing.js'; // local patch: official facing marker
import { EliteRing, eliteBadgeTexture, ELITE_BADGE } from './elite-mark.js'; // the prep elite ring (low quality) and badge (setting)
import { faceOf, turnFace, turnWidth, dirVector, enemyLr, NEAR_SQ, SWITCH_TIME } from './face-turn.js'; // an operator turns to its target (「공격 방향」)
// an enemy's body way and its walk's turn, by the rules the sim holds it with (ai.js enemyTurnToward, walk.js walkFace)
import { faceWay, WALK_WAY_SQ, WALK_LR_MIN } from '../../../shared/faceTurn.js';
import { aglGlideBack } from '../../../shared/aglnaGlide.js'; // 予愿安洁莉娜 S2's glide: when her model is back
import { syncHeldWeapon } from './heldWheel.js'; // local patch: a 回环射手's boomerang in her hand (Spine skin 'Bullet')
import { loadPlaces, modelPlace, placesVersion, GRAPHIC_TILT } from './fxpoints.js'; // a model's place and shadow in its battle prefab
import { clamp, nowMs } from './util.js';
import { HomeMark, HOME_MARK } from './home-mark.js'; // a dragged piece's greyed, outlined picture left on its tile
import { ElementRing, epRingState, AllyBars, EnemyBars, giantBossOf, hudUnit, uiWorldPx, hudAnchorY, HUD_ANCHOR, prepChip, PREP_CHIP, PREP_TOKEN, tokenCountPlate, EquipBar, equipTextures, RespawnHud, respawnTextures, shieldedBar, SkillMark, HunterBar, HUNTER_BAR } from './hud-bars.js'; // local patch: official battle HUD

loadPlaces(); // the per-unit model places (fxpoints.js); views built before it arrives re-read it
/** Deploy direction of an ally from a UnitInfo / piece: `dir` (any case), else the legacy `facing` sign. @param {{ dir?: unknown, facing?: unknown } | null | undefined} info @returns {string} */
export function unitDir(info) {
  const d = typeof info?.dir === 'string' ? info.dir.toUpperCase() : null;
  if (isDir(d)) return d;
  return info?.facing === -1 ? 'LEFT' : 'RIGHT';
}
/**
 * Official size factor of an enemy's model (enemies.json `modelScale`: its battle prefab's scale / the standard 0.27;
 * 1 when absent or unusable) — applied on top of UNIT.modelScale to the skeleton and to the head (bar) height. A summon's
 * record carries the same field (tokens.json / backups.json `tokens`: tools/build-data.mjs tokenModelSize — 医疗探机 0.4,
 * 香槟炸弹 0.25 …).
 * @param {{ modelScale?: unknown } | null | undefined} rec
 */
export function enemyModelScale(rec) {
  const k = Number(rec && rec.modelScale);
  return Number.isFinite(k) && k > 0.05 && k < 20 ? k : 1;
}
/**
 * Vertical stretch of an enemy's model on top of `enemyModelScale` (enemies.json `modelScaleY`, the official battle
 * prefab's `Graphic` scale sy ÷ sx; 1 when absent or unusable). `modelScale` only carries the horizontal product of
 * Graphic / FaceSwitcher / Spine, so a model whose prefab has a non-uniform scale is drawn too short without this.
 * Two enemies have one — 帝国炮火先兆者 and 帝国炮火中枢先兆者 at 1.2632 (Graphic (0.19, 0.24, 0.24): the official draws
 * them 26 % taller than their width implies); a sweep of all 242 readable enemy prefabs found no other
 * (tools/build-data.mjs enemyModelSize, docs/research/12 §3.1; PR #211 by @xcdoge).
 * @param {{ modelScaleY?: unknown } | null | undefined} rec
 */
export function enemyModelScaleY(rec) {
  const k = Number(rec && rec.modelScaleY);
  return Number.isFinite(k) && k > 0.2 && k < 5 ? k : 1;
}
/**
 * Seconds of the death clip of a manifest Spine entry (`anims.die`, else a 'Die' clip, as SpineActor.dieClip; its
 * `animations` duration), 0 when it has none — 131 of the 135 operator Back models (GitHub issue #25).
 * @param {SpineEntry | null | undefined} entry
 */
export function dieClipDur(entry) {
  const durs = entry && entry.animations && typeof entry.animations === 'object' ? entry.animations : null;
  if (!durs || /** @type {SpineEntry} */ (entry).anims?.die === '') return 0;   // ('': no death clip, putEnemyAttackKeys)
  // (`entry` is set: `durs` came from it)
  const name = (/** @type {SpineEntry} */ (entry).anims && typeof /** @type {SpineEntry} */ (entry).anims.die === 'string' && /** @type {SpineEntry} */ (entry).anims.die) || 'Die';
  const d = Object.hasOwn(durs, name) ? Number(durs[name]) : NaN;
  return Number.isFinite(d) && d > 0 ? d : 0;
}
/**
 * Seconds of the clip a knocked-out operator's model falls on (SpineActor.fall): its `Stun` clip, else its death clip; 0
 * when the manifest entry has neither.
 * @param {SpineEntry | null | undefined} entry
 */
export function fallClipDur(entry) {
  const stun = entry?.anims?.stun?.loop, d = stun && entry?.animations ? Number(/** @type {Record<string, unknown>} */ (entry.animations)[stun]) : NaN;
  return d > 0 ? d : dieClipDur(entry);
}
/**
 * The tint of a knocked-out operator's body `e` s after its fall, on a clip of `clip` s: the client's dead-like dummy
 * keeps its colour for the first half of the clip, then goes to half of it over the second (AutoChessBattleUtil
 * ._FadeDeadDummy: the colour alone — neither its alpha nor its shadow) [ASSUMED: engine — DOTween's default ease, OutQuad].
 * @param {number} e @param {number} clip
 */
export function downTint(e, clip) {
  const half = clip / 2, v = Math.ceil(255 * (1 - 0.5 * (half > 0 ? outQuad(Math.max(0, Math.min(1, (e - half) / half))) : 1)));
  return (v << 16) | (v << 8) | v;
}
/**
 * render/app.js syncBattle's step for one view and its interpolated sample `s` at render time `t`: a living view (or a
 * device) takes the whole sample; a dying one only the position — its DIE window in the snapshots; one shown alive
 * again (redeployed without an event) stands up first.
 * @param {{ alive: boolean, info?: { kind?: string } | null, dying?: number, x: number, y: number,
 *   sync(s: UnitSample, t: number): void, followSample?: (s: UnitSample, t: number) => void, revive?: () => void }} v a view
 * @param {UnitSample} s @param {number} t
 */
export function syncView(v, s, t) {
  if (v.alive || v.info?.kind === 'device') v.sync(s, t);
  // (a hand item has no `dying`: undefined > 0 is false)
  else if (/** @type {number} */ (v.dying) > 0) { if (typeof v.followSample === 'function') v.followSample(s, t); else { v.x = s.x; v.y = s.y; } }
  else if (s.anim !== ANIM.DIE && s.hp > 0) { v.revive?.(); v.sync(s, t); }
}
/** CSS px per battle-HUD unit: the view's (hud-bars.js hudUnit) × the wide 联防 field's zoom (render/app.js updateHudZoom). */
/** @param {ViewCtx} ctx */
const hudU = (ctx) => hudUnit(ctx.viewport?.()) * (ctx.hudZoom?.() ?? 1);
/** CSS px per world unit of the client's UI camera (a giant boss's panel offset), with the same zoom. @param {ViewCtx} ctx */
export const hudWorld = (ctx) => uiWorldPx(ctx.viewport?.()) * (ctx.hudZoom?.() ?? 1);
/** A hand token stack's count (UnitView.setCount): the official token_cnt's face, size and colour; the outline is only
 *  for a server without the plate's art. */
const COUNT_STYLE = Object.freeze({ fontFamily: '"Noto Sans SC", "Noto Sans KR", sans-serif', fontSize: 22, fontWeight: '500', fill: '#ffffff' });
const COUNT_OUTLINE = Object.freeze({ stroke: '#0b0f0e', strokeThickness: 5 });
/** @type {Set<PIXI.Text>} */
const _countTexts = new Set();
/** Redraw the stack counts once web fonts finished loading (Noto Sans SC may land after the first count was drawn). */
export function refreshCountTexts() {
  for (const t of _countTexts) {
    try { t.updateText(false); } catch { /* keep the old glyphs */ }
  }
}
/**
 * local patch (official deploy, maintainer's notes 2026-10-07): an allied unit with a Spine model
 * drops in by its own Start clip (103 of 143 operator skeletons fall from 0.6–7 body heights, landing at ~0.2 s) — no
 * alpha fade-in, no mint pillar (fx.deploy skips a `bornOfficial` view), the ring and shadow before the body (BORN_LEAD_S),
 * and the body starts dark for BORN_TINT_S (the capture's first frame, client `_disableBornTweenColor`;
 * ×(1 − BORN_TINT_K) and the length are [추정]).
 */
const BORN_TINT_S = 0.1;
const BORN_TINT_K = 0.4;
/**
 * Deployed before its model is in (a battle start builds every view and model at once: the models came 0.17–0.31 s after
 * the 'deploy' in a real round 1): the ground ring + shadow show first, the body (model, diamond, bars) at least
 * BORN_LEAD_S later, when the model is in, and Start plays from its start — the official round start shows rings and
 * shadows ~0.1 s before the operators (`11-phase-drop-rings-first`); catching the clip up skipped the whole fall. One not in
 * within BORN_WAIT_MAX_S shows the diamond as before. A model already shown (a prep placement, a redeploy) drops at once.
 */
const BORN_LEAD_S = 0.1;
const BORN_WAIT_MAX_S = 1;
/*
 * The official round start deploys its pieces one by one (maintainer re-report 2026-10-08 2-4). Until 2026-10-10 the view
 * staggered the opening deployment itself (BORN_STAGGER_S 0.12 s a piece, the sim unchanged); since then the sim deploys
 * one piece every 0.2 game s (server/sim/battle/lifecycle.js _prebuiltStep, client `_Prebuilt`) and each 'deploy' event
 * drops its piece at once — docs/rules/render.md 「배치 낙하」.
 */
/** local patch: the most one frame advances a playing drop-in (Start) — a hitch of the battle switch cannot skip it. */
const DEPLOY_MAX_STEP_S = 1 / 30;
/** Frames a held pose's impostor slot (SpineActor.poseHeld) goes without a redraw at most (~4 s at 60 fps): a WebGL
 *  context lost and restored gives the atlas back blank (_updateImpostor). */
export const HELD_REDRAW_FRAMES = 240;
/** Units with no art in the game data drawn as an ice diamond: 圣聆初雪 S2's frozen protection point (保护目标（冻结状态）, PRTS
 *  无头像; data/assets.json has no avatar or model for it, so the token fallback showed 圣聆初雪's own face) — the marker of a
 *  frozen gate. */
const ICE_TOKENS = new Set(['token_10058_sbell2_icetgt']);
const ICE_FRAME = 0x9fe6ff;
/** How long a view waits for its avatar before showing the image-less placeholder diamond. */
const PIC_WAIT_MS = 400;
/**
 * Waits (ms, real time) before a view loads its Spine model again after the load failed or timed out (assets.js, 20 s)
 * — bounded: after the last one the view keeps its diamond until `retryAssets` (a manifest that arrived late, the tab
 * shown again). Counted from the failure; a hidden tab runs no frames, so nothing is retried while hidden.
 */
export const SPINE_RETRY_MS = Object.freeze([2000, 6000, 15000, 30000]);
/**
 * A Spine load begun while the tab was hidden and still in flight this long (ms, real time) after the tab is shown again
 * is started again (`retryAssets` arms it, `update` fires it; GitHub #68: such a load — a request the hidden tab left
 * hanging — may never settle, and the view stayed the placeholder). A load that finishes within it is never doubled.
 * [ASSUMED] the length: a healthy load finishes within a few seconds once the tab is visible.
 */
export const SPINE_STUCK_MS = 5000;

/** Heights above this count as standing on a raised top (bench pads are the lowest raised tiles, 0.16). */
const RAISED_Z = 0.12;
/**
 * Flying units hover this many tiles up (PR #211 by @xcdoge; the owner's decision of 2026-10-06;
 * docs/research/12-flying-visuals-official.md): an enemy flyer above the road (z 0) whatever tile it crosses — a raised
 * block under it is no step (GitHub #277) —, an operator or summon above its tile.
 *
 * The official client's fly offset is a **single constant, `Vector3(0, 0.35f, 0)`**: `Torappu.Battle.CharacterAnimator`'s
 * constructor sets it (0.35 up; x and z are 0), and `_SetFlyMountPointOffset` / `_SetFlyHitOffset` add it to the
 * mount / hit transforms while the unit flies and add its negation when it lands. It is model-independent: nothing but
 * the constructor sets that field.
 *
 * `0.35` is that constant in the client's own (character) space, whose unit is the standard battle-prefab scale **0.27**
 * (our `enemies.json modelScale` is a multiple of it — units.js `enemyModelScale`), so the lift is **0.35 / 0.27 ≈ 1.3
 * tiles** [ASSUMED: the hierarchy that yields the 1 / 0.27 factor]. An official screenshot (帝国炮火先兆者 over a tile)
 * measures the same: the drone's art bottom sits 1.2–1.4 tiles above the ground it crosses.
 *
 * **No per-model term** — (a) the client never rewrites the offset; (b) the battle prefabs carry no per-model vertical
 * correction for flyers (their `Graphic` node sits at local (0,0,0), or at the (0,−0.2,−0.06) their ground-unit prefab
 * family shares — unrelated to how far each model's art hangs below its pivot). So a model whose art hangs below its
 * origin keeps that hang in the official too: 妖怪 flies with its rotors ≈ 0.9 tiles up, 帝国炮火先兆者 with its art
 * bottom ≈ 1.3. It replaced a flat 0.32 (player report 2026-10-05: 无人机等飞行单位位置明显偏低 — every flyer was ~1 tile
 * too low). The shadow stays on the ground under the unit; the HP bar, damage numbers, projectile hits and skill rings
 * ride the body (`hover`); range highlights are tiles.
 */
export const FLY_HOVER = 1.3;
/**
 * An enemy's body height (docs/rules/render.md 「적 몸의 높이」, official client): its prefab root's `Enemy._height` (data
 * `height`, tiles; absent = 0 — 妖怪 1.2, 黑云 1.0, 主's 刃 / 盾 1.5, 刺胄之弹 0, 吉祥物 −0.3) is the target of its
 * `Enemy.HeightController`, which moves the drawn height towards it `DELTA_OFFSET` 0.1 tiles a tick — HEIGHT_SPEED tiles a
 * game second at 30 ticks, straight —, before its alive check, so a dead flyer stays up until it is recycled. A change of
 * motion or mode moves no height (ChangeMotionMode and SwitchMode never touch that target): 主's 刃 / 盾 shot down stay at
 * 1.5, 守墓石像 flies at its 0. FLY_HOVER stays for the flyers no Enemy prefab draws (an airborne ally, a flying summon).
 * [ASSUMED·engine] the drawn height at its spawn is 0 (the entity's `VisualObject.height` before its first tick is not
 * read): it rises at HEIGHT_SPEED — but for a SPINE_LIKE one, whose first tick moves it at once (known).
 */
export const HEIGHT_SPEED = 3;
/**
 * An enemy whose prefab root sets `Enemy._useSpineLikeHeightUpdate` (data `spineLike`: 开天汽水瓶 / 遮天面包机) — docs/rules/render.md
 * 「적 몸의 높이」 몸 기울기, official client. Its `HeightController.OnInit` marks the first tick to move at once, so its root
 * stands at its height from its first tick. Each tick, before the root moves, `_UpdateSpineHeightControl` moves a transform
 * the client puts between the root and its `Graphic` (`Enemy.extraSpineControl`): while it flies, towards (0, h cos θ,
 * h sin θ + R) in Unity's frame — θ its Graphic's turn (GRAPHIC_TILT, X −30°), h its `_height`, R its root's drawn height
 * (`m_curHeight`) — DELTA_OFFSET (`ease`) of the way a tick, at once on that first tick; in any other motion towards 0.
 * The root's own lift cancels out: the model stands h along its own up (h cos 30° rows back, h sin 30° up) where another
 * flyer's stands h straight up — on the 30° camera twice as high on screen. The prefab's `_spineLikeHeightUpdateRatio` only
 * scales a moving tile's shift, which this mode has none of. `cos` / `up` = cos θ / −sin θ (Unity's z points down).
 * [ASSUMED·engine] its first view starts settled: the controller is pooled with the entity (`HeightController.Reset` keeps
 * `m_curHeight`), so a reused one starts there, a new one a tick off and eases back — which a spawn gets is not read.
 */
export const SPINE_LIKE = Object.freeze({
  ease: 0.1,
  cos: 1 - 2 * GRAPHIC_TILT[0] ** 2,
  up: -2 * GRAPHIC_TILT[0] * GRAPHIC_TILT[3],
});
/**
 * A levitated enemy (the client's `Enemy.States.LevitateState._PlayAnimation`): `SetEnemyLevitateOffset(RAISE_HEIGHT_OFFSET
 * 0.65)` raises its height target (HEIGHT_SPEED both ways: it comes down when the state ends or it dies), and its model
 * shakes — `DOShakePosition(5 s, (0.02, 0.02, 0), vibrato 10, randomness 90°, snapping off, fadeOut on)`, looped, starting
 * `SHAKE_DELAY_TIME` 0.2 s in; the state's end puts the model back where it stood (`m_beforePos`). [ASSUMED·engine] the
 * shake's path is stock DOTween's (vibrato × duration points at random turns of the strength, fading, each a step longer
 * than the last), drawn on screen x and height.
 */
export const LEVITATE = Object.freeze({ raise: 0.65, delay: 0.2, dur: 5, strength: Object.freeze([0.02, 0.02]), vibrato: 10, randomness: 90 });
/** One loop of the levitation shake (LEVITATE): its points [x, height] and the time each is reached, shared by every view. */
const LEV_SHAKE = (() => {
  const n = Math.max(2, Math.floor(LEVITATE.vibrato * LEVITATE.dur)), [sx, sy] = LEVITATE.strength;
  let seed = 0x2545f491;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  let mag = Math.hypot(sx, sy), ang = rnd() * 360, sum = 0;
  const decay = mag / n, pts = new Float64Array(2 * n), at = new Float64Array(n);
  for (let i = 0; i < n; i++) { sum += (i + 1) / n; at[i] = sum; }
  for (let i = 0; i < n; i++) at[i] *= LEVITATE.dur / sum;
  for (let i = 0; i < n - 1; i++) {
    if (i > 0) ang = ang - 180 + (rnd() * 2 - 1) * LEVITATE.randomness;
    const turn = ((rnd() * 2 - 1) * LEVITATE.randomness * Math.PI) / 180;   // about the up axis: x shrinks, z is clamped away
    let x = Math.cos((ang * Math.PI) / 180) * Math.cos(turn) * mag, y = Math.sin((ang * Math.PI) / 180) * mag;
    x = Math.max(-sx, Math.min(sx, x)); y = Math.max(-sy, Math.min(sy, y));
    const len = Math.hypot(x, y) || 1;
    pts[2 * i] = (x / len) * mag; pts[2 * i + 1] = (y / len) * mag;
    mag -= decay;
  }
  return { pts, at };
})();
/** The levitation shake's offset [x, height] in tiles `t` game s into the loop, written into `out`. @param {number} t @param {number[]} out */
function levShake(t, out) {
  const { pts, at } = LEV_SHAKE;
  const u = ((t % LEVITATE.dur) + LEVITATE.dur) % LEVITATE.dur;
  let i = 0;
  while (i < at.length - 1 && at[i] < u) i++;
  const t0 = i ? at[i - 1] : 0, k = at[i] > t0 ? (u - t0) / (at[i] - t0) : 1;
  const x0 = i ? pts[2 * i - 2] : 0, y0 = i ? pts[2 * i - 1] : 0;
  out[0] = x0 + (pts[2 * i] - x0) * k; out[1] = y0 + (pts[2 * i + 1] - y0) * k;
  return out;
}
/**
 * An airborne (起飞) operator whose client data sets its own lift (tiles), instead of FLY_HOVER: the trait blackboard's
 * `height_offset` (character_table), which her mode buffs move the model's graphic holder to (ModifyGraphicHolderHeight:
 * aglna2_s_2[chant_end], aglna2_s_3[mode] — the latter 0.4 on a high-ground tile, `high`). 予愿安洁莉娜 0.8 (maintainer
 * report 2026-10-12 「제자리에 돌아왔을 때 이륙 고도가 지금보다 낮다」: she flew at 1.3) [ASSUMED: the offset is in tiles —
 * world space, not the 0.27 character space of the flyers' 0.35].
 */
/**
 * 深水区: a ground enemy on a deep-water tile is drawn this many tiles down (docs/rules/render.md 「심해 구역 잠김」). The
 * client's buff template `trap_sea_drown[enemy]` (the 涨潮控制 device's sea_drown[enemy] buff — devices.js' deep water)
 * moves the model's graphic holder by AddHeightOffsetToSpine on ON_BUFF_START: −0.7, or −0.2 for an enemy holding
 * `buff_swim` (潜水员: UnitInfo `swim`, its record's talent Swim); ON_BUFF_FINISH moves it back only while the owner lives
 * (a body dies sunk). `_instant` false: it eases [ASSUMED: at the feet's usual rate — the client's speed is native and not
 * read]. Drawn by lowering the view's z, so the HP bar and the effects on the body go down with it like they rise with
 * `hover` [ASSUMED]; the shadow is hidden while it is under (DEEP_SHADOW_FADE — maintainer decision 2026-10-14:
 * left on the water it hung above the sunk body).
 */
export const DEEP_SINK = 0.7;
export const DEEP_SINK_SWIM = 0.2;
/** A sunk enemy's shadow fades out over its first this many tiles of depth (and back in as it comes up). */
export const DEEP_SHADOW_FADE = 0.1;
/**
 * How far a view at world (x, y) sinks: the sim's deep-water rule (devices.js terrainFor — ground enemies on the tile
 * round(y), round(x), never allies or flyers) on the stage tile the renderer draws (`ctx.terrainAt`).
 * @param {ViewCtx} ctx @param {UnitInfo | null | undefined} info @param {boolean} airborne @param {number} x @param {number} y
 */
export function deepSink(ctx, info, airborne, x, y) {
  if (info?.side !== 'enemy' || airborne || !ctx.terrainAt) return 0;
  if (ctx.terrainAt(Math.round(y), Math.round(x)) !== 'deepsea') return 0;
  return info.swim ? DEEP_SINK_SWIM : DEEP_SINK;
}
/**
 * The water a sunk body is tinted under (docs/rules/render.md 「심해 구역 잠김」): the deep-water stages' HGSceneWaterEffect
 * (act2 m04 and act1 m05 alike) — profile WE_Static_WEProfiles (spineIntersect on, spineTintColor `tint`, spineHeightTeak
 * `tweak`, spineHeightOffset `offset`) and its _waterSurfaceTransform `surface` tiles below the road. Every Spine there
 * draws with Torappu/Spine/Skeleton-AlphaSplit-Water (Z-Distorted), whose pixel shader takes a pixel's world depth z,
 * squeezes it towards the model's baseline (z' = base + (z − base) × tweak) and, where z' lies below surface − offset,
 * turns its colour into mix(c, tint × α, tint.a) — the top `band` of that (z' within 0.03 × tweak) fades from
 * (0.7, 0.8, 0.9) × α at the water line into the tint. [ASSUMED] the baseline is the sunk feet (AddHeightOffsetToSpine
 * "resets its spine shader") and the depth is measured up the model as drawn here, which stands upright on screen.
 */
export const DEEP_WATER = Object.freeze({ surface: 0.1409, offset: 0, tweak: 0.8, band: 0.03, tint: Object.freeze([0, 0.5431, 0.7721, 0.547]) });
/** Height above the feet of a body `depth` tiles under the road where its water line lies (≤ 0: nothing under water). @param {number} depth */
export function waterLineAbove(depth) {
  return (depth - (DEEP_WATER.surface - DEEP_WATER.offset)) / DEEP_WATER.tweak;
}
const WATER_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#endif
varying vec2 vTextureCoord;
uniform sampler2D uSampler;
uniform vec4 inputSize;
uniform vec4 outputFrame;
uniform float uLine;
uniform float uBand;
uniform vec4 uTint;
void main(void) {
  vec4 c = texture2D(uSampler, vTextureCoord);
  float y = vTextureCoord.y * inputSize.y + outputFrame.y;
  if (y <= uLine) { gl_FragColor = c; return; }
  vec3 col = mix(c.rgb, uTint.rgb * c.a, uTint.a);
  if (y < uBand) col = mix(col, vec3(0.7, 0.8, 0.9) * c.a, clamp((uBand - y) / max(uBand - uLine, 1e-3), 0.0, 1.0));
  gl_FragColor = vec4(col, c.a);
}`;
const WATER_LINE_P = { x: 0, y: 0, s: 0, depth: 0 };
const WATER_BAND_P = { x: 0, y: 0, s: 0, depth: 0 };
/**
 * A push / pull slide (推拉, PR #380 by @xcdoge). The sim displaces at once — server/sim/battle/displacement.js walks its
 * 0.1-tile steps inside one call — and then holds the enemy in its 失衡 (UNBALANCE) state (PR #392's idea): a push for the
 * 位移时间 of its 受力等级 (PRTS 游戏数据基础 推力-位移近似对应表: 0.2 … 35/30 game s), a pull for its force window (推与拉:
 * 0.5 / 1 s). The snapshots only ever show the destination, so the view slides there under a constant deceleration
 * (UnitView.slideTo) for that same span: the `displace` fx carries it (`dur`, game seconds) and the view divides it by the
 * playback rate (ctx.animRate — 2 game s per real second by default: a 0.8 s push slides 0.4 real s) — it lands as the
 * sim's state ends. v0 = 2D/T, a = v0/T then run the distance in exactly T. DISPLACE_SLIDE (real s per √tile, kept in
 * 0.12–0.45 s) is only the fallback for an fx without `dur` (a recording made before 0.2.2) [ASSUMED].
 */
export const DISPLACE_SLIDE = 0.14;
/**
 * Terrain friction factor of a slide: 1 = normal land, < 1 = slippery (ICE_LAND) slides longer. Every tile of this mode
 * is normal land (its 11 maps have no ice or slime), so it is always 1.
 */
export const SLIDE_FRICTION = 1;
/**
 * Seconds of the death fade that follows the Die clip in `dying` (die(): the clip, then this tail). A flying unit keeps
 * its lift for the whole clip and drops only inside this tail (PR #380: the official client removes its fly offset in
 * `CharacterAnimator.OnFinish`, when the finish state ends — docs/research/14-death-animations.md).
 */
const DIE_FADE_TAIL = 0.55;
/**
 * Longest Die clip a death plays out (s): the longest enemy Die clip of data/assets.json is 盐风主教昆图斯's 7.97 s (234
 * enemy Die clips; the old 1.6 s cap cut 25 of them short — the bosses' most). It only bounds a view whose data lies. An
 * enemy or a summon that is no board piece no longer comes this way (UnitView._deadLook, 2026-12-10: the client fits its
 * clip into the 1 s recycle delay unless its prefab sets `_useSpecificDeadAnim`, which plays it out).
 */
export const DIE_CLIP_MAX = 8;

export { DOWN_STATE };
/** Knocked-down look: the model tint it ends on (downTint); redeploy ring colours per state; ring size (tiles) and height. */
/** @type {Readonly<{ tint: number, ring: Readonly<Record<number, number>>, size: number, height: number }>} */
export const DOWN_LOOK = Object.freeze({
  tint: 0x808080,
  ring: Object.freeze({ [DOWN_STATE.COUNTING]: 0x4ed8af, [DOWN_STATE.WAIT_DP]: 0xffc600, [DOWN_STATE.WAIT_TILE]: 0xff4b3e }),
  size: 0.42, height: 1.02,
});
/**
 * An enemy drawn with another enemy's web model because its own is only in the local client (manifest `spineAliasOf`
 * + `spineLocal`: 灼热 / 炽焰源石虫 → the plain 源石虫's skeleton, feedback D3 after 0.1.0): a multiply tint toward its own
 * lava colours (orange / red-orange), so it reads apart from the plain slug where the local art was not extracted
 * (research 07 §5.6 "a hue shift") [ASSUMED look]. Never on its official (local) model; status tints win over it.
 */
/** @type {Readonly<Record<string, number>>} */
export const ALIAS_TINT = Object.freeze({ enemy_1305_mhslim: 0xffc48a, enemy_1305_mhslim_2: 0xff9070 });
/**
 * Element gauge row under the bars (see header): the disc's diameter in tiles and its pixel clamp (enemies × `enemy`),
 * the gap under the bars (px). The white bar is as tall as the SP bar and fills the rest of the bars' width. During a
 * 爆发冷却 the refilling bar takes the element's colour (textures.js ELEMENT_RING `tint`) and the disc's alpha pulses
 * between `pulse` and 1 at `pulseHz` (real time).
 */
export const EL_BAR = Object.freeze({ icon: 0.15, min: 8, max: 15, enemy: 0.8, gap: 1, pulse: 0.45, pulseHz: 1.5 });

/** The share of a model's height a bar is placed above (the head is not the very top of the silhouette). */
export const HEAD_TOP_K = 0.92;
/** Enemies whose model is taller than this many tiles keep their bar at the cap — a bar must stay on screen. */
export const HEAD_TILES_CAP = 2.2;
export const HEAD_TILES_CAP_BOSS = 3.2;

/**
 * Tiles above the feet where a unit's HP bar / name tag sits.
 *
 * Operators and tokens are uniform chibis (UNIT.headroom). Enemies vary: with a known model they use **how far the model
 * reaches above its own origin** (spine.js `top` = `bounds.y + bounds.height`, not the box's raw height — a body whose
 * origin sits mid-model, 逐腐兽, would otherwise push its bar ~a tile too high), scaled by the official model factor and
 * the vertical-stretch quirk; without bounds they fall back to the chibi headroom × that factor.
 * @param {{ isEnemy:boolean, isBoss:boolean, spineShown:unknown, bounds?:{y?:number,height?:number}|null, modelK:number, modelKY:number }} o
 * @returns {number} tiles
 */
export function headTilesForUnit(o) {
  const k = (Number.isFinite(o.modelK) ? o.modelK : 1) * (Number.isFinite(o.modelKY) ? o.modelKY : 1);
  if (!o.isEnemy) return UNIT.headroom;
  const cap = o.isBoss ? HEAD_TILES_CAP_BOSS : HEAD_TILES_CAP;
  // (the cast: `y` and `height` are read only once Number.isFinite passed them)
  const b = /** @type {{ y: number, height: number } | null | undefined} */ (o.spineShown ? o.bounds : null);
  if (b && Number.isFinite(b.height) && b.height > 20) {
    // how far the box reaches *above the origin*: 猎狗pro −3.7, 大鲍勃 −2.6 (feet-anchored, ≈ height), 逐腐兽 −404.7 of
    // 722.6 and 锏 −798 of 1183 (origin mid-body). Using the raw height there put the bar about a tile too high.
    const top = Number.isFinite(b.y) ? b.y + b.height : b.height;
    return clamp(Math.min(Math.max(top, 20), 900) * UNIT.modelScale * k * HEAD_TOP_K, 0.55, cap);
  }
  if (o.isBoss) return HEAD_TILES_CAP;
  if (o.spineShown) return clamp(UNIT.headroom * k, 0.55, HEAD_TILES_CAP);
  return UNIT.headroom;
}

/**
 * Enemy modes drawn with another clip set of the same skeleton (the `form` of a sim fx — shared/protocol.js fxForm —
 * → UnitView.setForm), per Spine id; the mode's roles override the manifest's (data/assets.json anims), `change` plays
 * once first:
 * - 掠海漂移体 (PRTS: 受晕眩/沉睡/冻结影响后进入爬行模式 — for good) crawls on its *_02 clips after 'Change';
 * - 假想敌：骨刺 (GitHub #296, PR #365): not an fx — its form follows the snapshot's stealth bit (STEALTH_FORMS): the
 *   manifest's *_A (the three-headed snake) while its 隐匿 is on, 'revealed' *_B the moment it is blocked or revealed, *_A
 *   again when the 隐匿 is back; no change clip, a running attack / stun pose carried over (SpineActor.syncFormPose);
 * - 暴鸰 flies on its bomb-less *_2 clips once its one bomb left (the official prefab's mode S1: Move→Move_2, Idle→Idle_2,
 *   Die→Die_2; user feedback after 0.1.0, D4: the bomb used to stay under the drone — no change clip, the drop is its
 *   Attack clip);
 * - 转译基底·α (user report after 0.1.0, #5): its 2 s change clip A_Die_B / _C / _D, then 寻仇者 B_*, 幽灵 C_* (no attack
 *   clip: it never attacks) or 特战术师 D_* — its manifest roles are the original form's A_Idle / A_Move;
 * - 深池逐火战士 / 精锐战士 / 护卫 (#8): knocked out → 'Die' (the 1 s 重生: form 'fallen'), the 余烬's 'Start' (1 s, form 'husk'),
 *   then the 余烬 on Idle_2 / Move_2 and its death on
 *   Die_2 (also while 'Revive' plays: the ember can still be beaten); standing up again → 'Revive', then the warrior's
 *   manifest clips;
 * - 假想敌：再生: knocked out → A_Die, the 傀儡 on B_Idle / B_Move / B_Die; back → B_Revive, then the A_* manifest clips;
 *   (both: the stand-up clip (`end`) is timed from the husk's 'ember' fx's `dur` to end as the husk stands up — the 'revive'
 *   fx then only lands in the manifest clips);
 * - the leaders' 重生 (sim reborn(): forms 'reborn' → 'form2'): 锏 Revive1, Revive2 held, Revive3, then B_*; 扎罗 A_revive_1 /
 *   _2 / _3, then B_* (its double-hit attack); “复仇者” Revive_Begin / _Loop / _End; 杰斯顿 C1_Die (its 4 s 重生), then
 *   C2_* — their manifests mix the forms (锏 / 扎罗 died on B_Die from the A model, the look of report #5). The closing
 *   clip (`end`) is timed from the 重生's `dur` (the 'telegraph' fx) to end with it, so the second form walks and
 *   attacks on its own clips at once (a view that missed the timing — built mid-重生 — skips the closing clip);
 * - 守墓石像 (forms 'stone' → 'fly'): the statue on Sleep [ASSUMED by name], then the flyer's *_2 clips.
 * - the 孤岛风云 prisoners (sim content/enemies/archetypes.js prisoner: forms 'warning' → 'liberty'), as their official
 *   battle prefabs' modes: confined on the manifest's clips (the grey collar light: 普通囚犯 / 老练囚犯 Idle3 … through
 *   tools/assets/spine.mjs PREFAB_SPINE_ROLES, 强壮囚犯 Idle …, 拳师囚犯 / 重犯 / 传奇重犯 *_grey), mode R — the warning
 *   before the last confined attack — on the blinking orange set (*2, *_orange), mode L — 【解放】 — on the red set
 *   (普通囚犯 / 老练囚犯 Idle …, 强壮囚犯 *3, the others *_red); no change clip (the prefab switches the set at once).
 * - the 傀儡师 operators' <替身> (sim professions.js installDollkeeper: form 'doll' from the start of the switch to it
 *   until the switch back starts, GitHub issue #44): the skeletons draw it on their *_B clips (their own slots — the
 *   本体's are hidden). 归溟幽灵鲨: Die → Start_B (charpack CommonAbilities ghost2[switch2stand]: Die2Stand `_animKey Die`,
 *   StandBorn `Start_B`), Idle_B (it never attacks), the 本体 back on Die_B → Start_2 ([switch2normal]: Die2Normal `Die_B`,
 *   StandBorn `Start_2`; `leave`: played when the form ends); knocked out as the 替身 it collapses on Die_B_2 and stays down
 *   so. 风丸: Die_2 → Start_B
 *   (charpack CommonAbilities kazema[switch2stand]), then Idle_B / Attack_B (her 替身 attacks), Die_B as its death; the
 *   本体 comes back on Die_B → Start ([switch2normal]: Die_B → Born) — two clips in a row each way, as long as the sim's
 *   switch (professions.js DOLL_SWITCH, 2 s). Facing
 *   UP: 归溟幽灵鲨's Back skeleton has only Idle_B and Start_2, 风丸's Start_B, Idle_B and Attack_B — the clips a Back
 *   skeleton lacks are skipped. A 替身 knocked out lies as the 本体 (the dead-like dummy, SpineActor.fall) on the Front
 *   model, like every knocked-out operator facing UP (_wantsBack); the sim resets the form right after the 'die' event.
 * - 烛煌 (char_1040_blaze2) 绝处重燃 (her kit: fx 'downed' → form 'downed', 'revive' → null): downed on Revive_Begin, lying on
 *   Revive_Idle (her charpack talent mode), up again on Revive_End (`leave`). Knocked out while downed she falls on Die and the
 *   form ends with the knock-out (`endsOnDeath`: the sim clears it without an fx).
 * - a skill's sub-mode (`endsWithSkill`: the view drops the form as the skill ends, after its End clip is chosen — the
 *   sim clears unit.form without an fx), drawn as the skill's clips of that mode (charpack modes, docs/rules/render.md
 *   「Spine 클립 커버리지」 D): 寒芒克洛丝 S2's 4 shots after 40 hits (fx 'quadShot' → 'quad': mode S2_Sub Skill_Loop_2),
 *   维什戴尔 S2's overload, the second half (fx 'wisdelOverload': mode S2_Overload — Skill_2_Overload_Begin, then
 *   Skill_2_Overload_Idle / _Loop, closing on Skill_2_Overload_End instead of Skill_2_End: the skin's mix clips), 佩佩 S3 at
 *   its full range (fx 'rangeMax': Skill_3_Loop_B for Skill_3_Loop_A, buff pepe_s3_range_max).
 * - 赤刃明霄陈 S2 (her kit's 'chen3Vanish' fx → form 'vanish', 'chen3Respawn' → null): skchr_chen3_2 `_animKey
 *   "Skill_2_Begin"` — gone (`hold`: its last frame, which draws nothing, stays, mode 'held') while she slashes; its
 *   `_endAnimKey "Skill_2_Disappear"`, as empty, would play for the two frames before she lands —, back on Start_2
 *   (`leave`: mode S2Respawn Born→Start_2), then her plain clips.
 * - 雪猎's reload (the sim's 猎手 reload, professions.js installHunter: fx 'hunterReload' → form 'reload', null when full or —
 *   `cut` — when an attack ends it): charpack Attack/Reload `_beginAnim "Reload_Begin"`, `_oneshotAnim "Reload_Loop"` (held as
 *   the idle while she reloads), out on Reload_End (the skin's mix Reload_Loop→Idle); an attack meanwhile is ReloadAttack:
 *   Reload_Break, then Attack_Loop (the form's attack role, its first-attack begin).
 * - 丰川祥子 S2's organ timbre (her kit's 'spGain' fx → form 'organ', null back to the piano): charpack S2_AttackSpeed
 *   Idle→Skill_2_Idle_B, Attack→Skill_2_Loop_B over the piano that S2 sets from the deployment (anims `equip`).
 * - 薇薇安娜 S1's 蓄力 (her kit's 'vvanaCharge' fx → form 'charged', null as the skill ends; vvana_s_1[mode] → mode S1): Idle→Skill_1_Idle,
 *   entered on the skin's mix Idle→Skill_1_Idle = Skill_1_Begin; no mix back.
 * - 泥岩 (char_311_mudrok) S3's 10 s sleep (her kit: fx 'stone' → form 'dormant', 'rockfall' → null; skchr_mudrok_3
 *   SleepAura `_default`): Skill_2_Begin, asleep on Skill_2_Sleep, Skill_2_Awake as she wakes (`leave`), then the S3 mode's
 *   Skill_2_Idle / Skill_2_Attack. Her Back skeleton has none of the three: asleep on Skill_2_Idle (a role `idle` may list
 *   clips, the first the skeleton has).
 * A kind without a clip set of this skeleton (barriers, charges, …) changes nothing. 吉兆飞鳞's 晕眩模式 is its Stun clip.
 */
/**
 * Enemy forms that follow the snapshot's stealth bit (UF.STEALTH: the sim sends it only while the enemy's 隐匿 is on —
 * not blocked, not revealed) instead of a sim fx, per Spine id: the FORMS kind drawn while the bit is OFF; the manifest's
 * clips while it is on. Switched at once (UnitView.sync, and for a model loaded later the load callback).
 */
/** @type {Readonly<Record<string, string>>} */
export const STEALTH_FORMS = Object.freeze({ enemy_9008_acbunn: 'revealed' });
/**
 * Enemy forms drawn as a Spine skin of the same skeleton and clips (UnitView.setForm → SpineActor.setSkin), per Spine id:
 * form → skin. 伊利昂的木驮兽 (server/sim/content/enemies/special.js kitBus, docs/rules/sim.md 「나무 버든비스트 승객」): its
 * buff enemy_mntrjn_mark picks the skin by the passenger stacks — the default skin (the bike and its driver), Half from
 * `half_cnt` 2 (two riders, GuysB / GuysD), Full at `max_cnt` 5 (five, GuysB–GuysF).
 */
/** @type {Readonly<Record<string, Readonly<Record<string, string>>>>} */
export const SKIN_FORMS = Object.freeze({ enemy_10159_mntrjn: Object.freeze({ half: 'Half', full: 'Full' }) });
/**
 * The longest a channel waiting for its ability's attack-finish event loops (ThreePartChannelingAnimation
 * `_waitForAttachFinishEvent`: `DoPlayAnimation` waits at most 360 s) — the sim's fx 'enemySkill' `hold`, closed by its
 * 'enemySkillEnd'.
 */
const CHAN_WAIT_MAX = 360;
/** The record of cast record `c` (data `skillCast.*`: itself, else a child of its sequence) that plays a three-part channel, or null. @param {SkillCast | null | undefined} c @returns {SkillCast & { chan: EnemySkillChan } | null} */
export function chanRec(c) {
  if (!c || typeof c !== 'object') return null;
  if (c.chan && typeof c.chan.loop === 'string') return /** @type {SkillCast & { chan: EnemySkillChan }} */ (c);
  for (const s of Array.isArray(c.subs) ? c.subs : []) { const r = chanRec(s); if (r) return r; }
  return null;
}
/**
 * The record of cast record `c` (data `skillCast.*`: itself, else the first of its children, depth first) that plays one
 * clip (`clip` with its `dur`), or null — the clip its animated ability plays as the cast starts (AbstractAnimatedAbility);
 * the sim times the same record (content/enemies/helpers.js castClip — test/render/eskill-clip.test.js holds them to one).
 * @param {SkillCast | null | undefined} c @returns {SkillCast & { clip: string, dur: number } | null}
 */
export function clipRec(c) {
  if (!c || typeof c !== 'object' || c.chan) return null;
  if (typeof c.clip === 'string' && Number(c.dur) > 0) return /** @type {SkillCast & { clip: string, dur: number }} */ (c);
  for (const s of Array.isArray(c.subs) ? c.subs : []) { const r = clipRec(s); if (r) return r; }
  return null;
}
// The way an enemy faces a spot (shared/faceTurn.js faceWay — the sim's body way too: content/enemies/helpers.js
// fixedShotFrom reads it)
export { faceWay };

/**
 * 要塞 (fortress) operators whose blocked and unblocked attacks are two clips of one role, per Spine id: [melee, ranged]
 * pairs (SpineActor.fortressClips; the latest attack's kind picks — the sim's 'swing' / 'atk' projectile 'none' while it
 * blocks). Client prefabs `<id>/Modes/<mode>/Body/Attack/`: MeleeAttack / BlockedMeleeAttack / BlockedRangedAttack play
 * the first, RangedAttack the second (maintainer report 2026-10-10: 号角 played Attack_A for her ranged attacks too, and
 * 灰毫 played her ranged Attack01 while blocking). 号角's S1 splits the same way in the skill prefab `skchr_horn_1`:
 * MeleeAttack / BlockedMeleeAttack Skill_1_A, RangedAttackGroup/RangedAttack Skill_1_B.
 */
/** @type {Readonly<Record<string, ReadonlyArray<readonly string[]>>>} */
export const FORTRESS_CLIPS = Object.freeze({
  char_4039_horn: Object.freeze([['Attack_A', 'Attack_B'], ['Skill_1_A', 'Skill_1_B'], ['Skill_2_A_Loop', 'Skill_2_B_Loop'], ['Skill_3_A_Loop', 'Skill_3_B_Loop']]),
  char_431_ashlok: Object.freeze([['Attack02', 'Attack01']]),
});
/**
 * Enemy models drawn this many columns right of their unit (body and shadow; the HP bar keeps its own giant offset), by
 * enemy key. [ASSUMED] 假想敌：管's hidden-core copy (enemy_9021_acduml_2, boss_10): its level stands it on (row 3, col 9) —
 * one column left of the normal 管 (act1autochess_h07_03, col 10) — while its prefab moves the hit box one column right
 * (BoxCollider2D m_Offset x 1; the normal one 0) and the boss HP bar 1.4 right (`_bossHudOffset`); the Spine data, the
 * Graphic node, the level's map and camera are the same as the normal copy's, so nothing found in the client moves the
 * model. User report 2026-10-10: the hidden-core 管 looks shifted left while the normal one is right → drawn over its hit
 * box (col 10). 假想敌：弦 (its partner on the same tile) has no such offsets and stays.
 */
/** @type {Readonly<Record<string, number>>} */
export const MODEL_SHIFT = Object.freeze({ enemy_9021_acduml_2: 1 });
/**
 * A skill's 【移动】 after which the operator shows its Front model until her next deployment, whatever its direction:
 * charId → the deploy key (the sim's 'deploy' event 4th field). Mon3tr S3 — monstr_s_3[route] runs
 * ForceCharacterAnimatorFaceFront with its SwitchMode to S3_Reborn as she lands on her 重构体's tile (official client; her
 * Back model has none of that mode's clips); she stays in that mode through the RespawnEnd cast after the skill (its
 * Skill_3_End) until the 【返回】's RespawnCharacter makes her anew, 0.4 s after the skill's end (2026-12-09; before: the
 * skill's end).
 */
/** @type {Readonly<Record<string, string>>} */
export const FACE_FRONT_DEPLOYS = Object.freeze({ char_4179_monstr: 'reborn' });
/** @param {string} name @param {string | null} [via] */
const loop =(name, via = null) => Object.freeze(via ? { begin: null, loop: name, end: null, via } : { begin: null, loop: name, end: null });
/** @param {string} idle @param {string} move @param {string} die @param {string | null} [attack] */
const clipSet = (idle, move, die, attack = null) => Object.freeze({
  idle, deploy: idle, die, move: loop(move),
  attack: attack ? loop(attack, 'attackAny') : null,
  skill: attack ? Object.freeze({ begin: null, loop: attack, end: null, via: 'attack', index: 0, idle: null }) : null,
});
/** 圆仔 walking away from the side it faces: its mode's hooker renames Move to Move_2. */
const YUANZAI = Object.freeze({ Shield_Back: Object.freeze({ change: null, roles: clipSet('Idle', 'Move_2', 'Die') }) });
// (2026-12-10, official client: Enemy.States.RebornState plays the key Reborn = Die in the warrior's mode, fitted to its 1 s;
// then the switch to mode Prop, whose Skills/BornAnim plays Start; at its end RebornState again, Reborn → Revive by Prop's hooker)
const EMBER = Object.freeze({
  fallen: Object.freeze({ change: 'Die', hold: true, roles: clipSet('Idle_2', 'Move_2', 'Die_2') }),
  husk: Object.freeze({ change: 'Start', end: 'Revive', endLen: 1, next: 'revived', roles: clipSet('Idle_2', 'Move_2', 'Die_2') }),
  revived: Object.freeze({ change: null, roles: Object.freeze({}) }),
});
/** A 重生 held on `hold` (also while the sim reports the rebirth's stun) after `begin`, closing on `end` as the 重生 ends,
 *  then the second form.
 * @param {string} begin @param {string} hold @param {string} end @param {SpineRoles} [form2] */
const rebirth = (begin, hold, end, form2 = Object.freeze({})) => Object.freeze({
  reborn: Object.freeze({ change: begin, end, next: 'form2', roles: Object.freeze({ idle: hold, deploy: hold, move: loop(hold), stun: loop(hold), attack: null, skill: null }) }),
  form2: Object.freeze({ change: null, roles: form2 }),
});
const STATUE = Object.freeze({
  stone: Object.freeze({ change: null, roles: Object.freeze({ idle: 'Sleep', deploy: 'Sleep', move: loop('Sleep'), stun: loop('Sleep'), attack: null, skill: null }) }),
  fly: Object.freeze({ change: null, roles: clipSet('Idle_2', 'Move_2', 'Die_2', 'Attack_2') }),
});
const JAKILL2 = clipSet('C2_Idle', 'C2_Move', 'C2_Die', 'C2_Attack');
const HEADSHOT_B = Object.freeze({
  HeadShot: Object.freeze({ change: null, roles: Object.freeze({ attack: loop('Attack_B', 'attackAny'), skill: Object.freeze({ begin: null, loop: 'Attack_B', end: null, via: 'attack', index: 0, idle: null }) }) }),
});
/** A prisoner's 'warning' (mode R) and 'liberty' (mode L) clip sets: the clip-name suffix of each (see the list above). */
/** @param {string} warn @param {string} free */
const prisoner = (warn, free) => Object.freeze({
  warning: Object.freeze({ change: null, roles: clipSet(`Idle${warn}`, `Move${warn}`, `Die${warn}`, `Attack${warn}`) }),
  liberty: Object.freeze({ change: null, roles: clipSet(`Idle${free}`, `Move${free}`, `Die${free}`, `Attack${free}`) }),
});
const PRISONER = prisoner('2', '');
const PRISONER_COLOURED = prisoner('_orange', '_red');
/** A skill's clips in one of its sub-modes (FORMS `endsWithSkill`): skill slot `index`, attack clip `loop`. */
/** @param {number} index @param {string} loop @param {{ begin?: string, end?: string, idle?: string }} [o] */
const skillRoles = (index, loop, o = {}) => Object.freeze({ begin: null, end: null, idle: null, ...o, loop, index });
/** A 傀儡师's 替身 roles: idle `idle`, death `die`, attack `attack` (null: none), no skill clip of its own. */
/** @param {string} idle @param {string} die @param {string | null} [attack] */
const dollRoles = (idle, die, attack = null) => Object.freeze({
  idle, deploy: idle, die, attack: attack ? Object.freeze({ begin: null, loop: attack, end: null }) : null, attackDown: null, skill: null,
});
/**
 * 2026-11-12: 结城理 (char_4217_makoto, 自选; his kit server/sim/content/kits/ops/op-makoto.js) — his <替身> is a persona per
 * picked skill, each a charpack mode whose SimpleUnitAnimatorHooker `_replaceAnimPairs` swap his clips (CN client):
 * Stand_S1 俄耳甫斯 Idle / Attack / Die / Stun / SwitchOut → Doll_Skill_1_*, Stand_S2 塔纳托斯 Idle → Doll_Skill_2_Loop (its
 * MeleeAttack has no `_animKey`: it strikes after `_preDelay` 0.8 s on its idle — no attack clip), Stand_S3_1 塔纳托斯
 * Doll_Skill_3_P1_* (its attack's UberAnimationEffectEmitter `_replaceGroup` takes Attack_A and Attack_B in turns, as his
 * Default attack does), Stand_S3_2 俄耳甫斯 Doll_Skill_3_P2_* (no attack). makoto[switch2stand_s<n>]: Die2Stand
 * `_animKey` SwitchOut in his Default mode, SwitchEnd Doll_Skill_<n>_SwitchIn (S3: Doll_Skill_3_P1_SwitchIn) — 1 s each,
 * the sim's 2 s switch (professions.js DOLL_SWITCH). The way back is makoto[switch2normal_allout] (every 自选 form of his
 * has S.E.E.S.队长, and a <替身> knocked out is a death, not a switch): StandBorn SwitchOut in the persona's mode
 * (Doll_Skill_<n>_SwitchOut, 1 s), then mode Switch2Normal (Idle → Skill_AllOutAttack_Loop) closing on its Allout_LoopEnd
 * Skill_AllOutAttack_End [ASSUMED·CN: how long the mode holds — makoto_on_enter_normal's `enter_normal_duration` has no
 * value; the loop clip once, so the closing clip runs over the 总攻击's strike 1.6 s in]. makoto[switch2stand_s3_2] (a lethal
 * hit on the S3 塔纳托斯: the kit's form 'orpheus', fx 'persona') is Doll_Skill_3_P1toP2_ChangeBegin 0.5 s, then
 * Doll_Skill_3_P1toP2_ChangeEnd 1 s, the kit's S3_CHANGE. His Back skeleton has only the idle and attack clips: the others
 * are skipped there (SpineActor._changeClips).
 */
/** @param {string} out */
const MAKOTO_LEAVE = (out) => Object.freeze([out, 'Skill_AllOutAttack_Loop', 'Skill_AllOutAttack_End']);
/** @param {string | null} into @param {string} out @param {string} idle @param {SpineRoles} [o] */
const makotoPersona = (into, out, idle, o = {}) => Object.freeze({
  change: Object.freeze(/** @type {string[]} */ (['SwitchOut', into].filter(Boolean))),
  leave: MAKOTO_LEAVE(out),
  roles: Object.freeze({ idle, deploy: idle, attack: null, attackDown: null, skill: null, ...o }),
});
const MAKOTO = Object.freeze({
  // form 'doll' (the shared 傀儡师 switch) is the persona of the picked skill (UnitInfo skillIndex 0 / 1 / 2)
  doll: Object.freeze({
    bySkill: Object.freeze([
      makotoPersona('Doll_Skill_1_SwitchIn', 'Doll_Skill_1_SwitchOut', 'Doll_Skill_1_Idle', {
        die: 'Doll_Skill_1_Die', stun: loop('Doll_Skill_1_Stun'), attack: loop('Doll_Skill_1_Attack', 'attackAny') }),
      makotoPersona('Doll_Skill_2_SwitchIn', 'Doll_Skill_2_SwitchOut', 'Doll_Skill_2_Loop', {
        die: 'Doll_Skill_2_Die', stun: loop('Doll_Skill_2_Stun') }),
      makotoPersona('Doll_Skill_3_P1_SwitchIn', 'Doll_Skill_3_P1_SwitchOut', 'Doll_Skill_3_P1_Idle', {
        stun: loop('Doll_Skill_3_P1_Stun'),
        attack: Object.freeze({ begin: null, loop: 'Doll_Skill_3_P1_Attack_A', end: null, via: 'attackAny',
          alts: Object.freeze(['Doll_Skill_3_P1_Attack_A', 'Doll_Skill_3_P1_Attack_B']), pick: 'loop' }) }),
    ]),
  }),
  orpheus: Object.freeze({
    ...makotoPersona(null, 'Doll_Skill_3_P2_SwitchOut', 'Doll_Skill_3_P2_Loop', { die: 'Doll_Skill_3_P2_Die', stun: loop('Doll_Skill_3_P2_Stun') }),
    change: Object.freeze(['Doll_Skill_3_P1toP2_ChangeBegin', 'Doll_Skill_3_P1toP2_ChangeEnd']),
  }),
});
/**
 * 子代 (trap_039_dstnta, 盐风主教昆图斯's 断裂生殖 — server/sim/content/bosses.js kitBrood): its token prefab's Graphic
 * table (Born → Start_01, Idle → Idle_01, Die → Die_01; GrowUp mode replaces Idle / Die with Idle_02 / Die_02; its Grow
 * ability plays Start_02, 摄食 Attack_Begin → Attack_Loop → Attack_End). 'larva' as it appears, 'grown' as 隐匿 ends,
 * 'feed' while it holds an operator, 'fed' after.
 */
const BROOD_GROWN = Object.freeze({ idle: 'Idle_02', deploy: 'Idle_02', die: 'Die_02', attack: null, skill: null });
const BROOD = Object.freeze({
  larva: Object.freeze({ change: 'Start_01', born: true, roles: Object.freeze({ idle: 'Idle_01', deploy: 'Idle_01', die: 'Die_01', attack: null, skill: null }) }),
  grown: Object.freeze({ change: 'Start_02', roles: BROOD_GROWN }),
  feed: Object.freeze({ change: 'Attack_Begin', roles: Object.freeze({ ...BROOD_GROWN, idle: 'Attack_Loop', stun: loop('Attack_Loop') }) }),
  fed: Object.freeze({ change: 'Attack_End', roles: BROOD_GROWN }),
});
/**
 * 樱桃三号 (token_10037_mitm_trshrb, her kit server/sim/content/kits/ops/op-mitm.js), the prefab's modes: Trash its 残骸 (Idle,
 * Start → Waste; `_excludeAnimKeys` Die: it just fades), Skill S2's (Idle → Skill_Loop, the skin's mixes Skill_Begin /
 * Skill_End); its 战术点形态 (mode Reborn) is the manifest's (waitForms).
 */
const OFF_ATTACK = Object.freeze({ attack: null, skill: null });
const CAR = Object.freeze({
  waste: Object.freeze({ change: null, roles: Object.freeze({ idle: 'Waste', deploy: 'Waste', die: '', stun: loop('Stun_3'), ...OFF_ATTACK }) }),
  skill: Object.freeze({ change: 'Skill_Begin', leave: 'Skill_End', roles: Object.freeze({ idle: 'Skill_Loop', deploy: 'Skill_Loop', die: 'Die', ...OFF_ATTACK }) }),
});
/**
 * 2026-12-10 (official client: the token prefabs, docs/rules/render.md 「Spine 클립 커버리지」): the forms of a fallen summon that
 * waits on its tile to stand again — a RallyPoint (缪尔赛思's 流形, 伺夜's 狼群, 樱桃三号) in its prefab's first mode —, from the
 * manifest's `wait` (tools/assets/anim-keys.mjs tokenKeyRoles): the mode itself ('Recharge', 'Reborn'), its model staying
 * there off the fight (`stands`) on that mode's Idle (`die`: its Die there, when its owner leaves), entered on the skin's `_mixSettings` clip from the one it fell on
 * (`mix`; none, e.g. from a stun: a cut), and 'rise_<mode>', the switch cast out of it (its clip through the cast's
 * `_preDelay`, resting in the mode it comes back in), which is its return (`quiet`). The sim names them (`unit.form` and the
 * fx's `form`). Null for a model without one.
 * @param {{ idle?: unknown, wait?: Record<string, TokenWait> | null, tmodes?: Record<string, TokenMode> | null } | null | undefined} anims
 * @returns {Readonly<Record<string, FormMode>> | null}
 */
export function waitForms(anims) {
  const w = anims?.wait;
  if (!w) return null;
  let forms = WAIT_FORMS.get(w);
  if (!forms) {
    /** @type {Record<string, FormMode>} */
    const out = {};
    for (const [mode, { idle, die, mix, rise }] of Object.entries(w)) {
      out[mode] = Object.freeze({ change: null, stands: true, mix, roles: Object.freeze({ idle, deploy: idle, die, stun: loop(idle), ...OFF_ATTACK }) });
      for (const [to, change] of Object.entries(rise)) {
        const rest = /** @type {string} */ (anims.tmodes?.[to]?.roles.idle ?? anims.idle);
        out[`rise_${to}`] = Object.freeze({ change, stands: true, quiet: true, roles: Object.freeze({ idle: rest, deploy: rest, ...OFF_ATTACK }) });
      }
    }
    WAIT_FORMS.set(w, forms = Object.freeze(out));
  }
  return forms;
}
/** @type {WeakMap<object, Readonly<Record<string, FormMode>>>} */
const WAIT_FORMS = new WeakMap();
/**
 * Whether the model `id` draws form `k`: a clip set of FORMS, a skin of SKIN_FORMS, or a waiting form of its manifest entry.
 * @param {string} id @param {string} k @param {{ spineEntry?: (id: string, o: { back: boolean }) => { anims?: Parameters<typeof waitForms>[0] } | null } | null | undefined} assets
 */
export function hasForm(id, k, assets) {
  return !!(FORMS[id]?.[k] || /** @type {Record<string, Record<string, unknown> | undefined>} */ (SKIN_FORMS)[id]?.[k] || waitForms(assets?.spineEntry?.(id, { back: false })?.anims)?.[k]);
}
/**
 * 全自动造型仪 (token_10018_robrta_mach, op-robrta.js): mode Default Idle → Default, mode Running its Idle while its DEF
 * buff stands on someone (robrta_mach_t[mode]). Graphic: Die → End, Born → Start.
 */
const MACH = Object.freeze({
  rest: Object.freeze({ change: null, roles: Object.freeze({ idle: 'Default', die: 'End', ...OFF_ATTACK }) }),
  running: Object.freeze({ change: null, roles: Object.freeze({ idle: 'Idle', die: 'End', ...OFF_ATTACK }) }),
});
const WINGNT_NORMAL = Object.freeze({ Normal: Object.freeze({ change: null, roles: clipSet('B_Idle', 'B_Move', 'B_Die', 'B_Attack') }) });
const CHIMERA_ORIGINIUM = Object.freeze({ Originium: Object.freeze({ change: 'Skill', roles: clipSet('Idle_2', 'Move_2', 'Die_2', 'Attack_2') }) });
const DSLNTF_AWAKE = Object.freeze({ 1: Object.freeze({ change: null, roles: clipSet('Skill_Idle', 'Skill_Move', 'Die', 'Skill_Attack') }) });
/** 乌顶巨角卢鲁's Fail / Fail_stun stand: the channel's loop (its hooker leaves Idle / Move / Attack nothing to play). */
const XDELK_FAIL = Object.freeze({ idle: 'Stun', deploy: 'Stun', move: loop('Stun'), attack: null, skill: null });
const AVENGER_RUSH = Object.freeze({ change: null, roles: Object.freeze({ move: loop('Skill_Loop') }) });
const MACHINE_ARMOR = Object.freeze({
  WithArmor: Object.freeze({
    change: null,
    roles: Object.freeze({
      idle: 'B_Idle', deploy: 'B_Idle', die: 'B_Die', attack: loop('B_Attack', 'attackAny'),
      skill: Object.freeze({ begin: null, loop: 'B_Attack', end: null, via: 'attack', index: 0, idle: null }),
    }),
  }),
});
// (`face` 1: the copy's buff acstma_s_1 / acstmb_s_1[copy_health] ends with SetBodyDirection RIGHT `_onlyChangeFace`
// `_force` — Entity.FaceTo(RIGHT, force) —, and Back_End's attack (`_faceToDefault`: FaceToDirection) keeps it there)
// 2026-12-17 (official client, prefab + acstma_s_1): its dive (server kitBlade → form 'dive') is mode Skill — the buff's
// TriggerAbility Launch_End plays that common ability's clip once over the flight (a cast clip: a stun or a walk replayed
// cuts it, `castOver`, as 假想敌：淤困's Start), then the mode's own Move (its hooker maps only Die → Back_Begin)
const BLADE_BACK = Object.freeze({
  backEnd: Object.freeze({ change: 'Back_End', face: 1, roles: Object.freeze({ idle: 'Idle_B', deploy: 'Idle_B', move: loop('Idle_B') }) }),
  dive: Object.freeze({ change: 'Launch_End', castOver: true, roles: Object.freeze({ move: loop('Move'), die: 'Back_Begin' }) }),
});
/** A manifest token mode (anims `tmodes[name]`) → its FORMS-shaped specs (UnitView._tmodeSpec). */
/** @type {WeakMap<TokenMode, { loud: FormMode, quiet: FormMode }>} */
const TMODE_SPECS = new WeakMap();
/** @type {Readonly<Record<string, Readonly<Record<string, FormSpec>>>>} */
export const FORMS = Object.freeze({
  trap_039_dstnta: BROOD,
  // 2026-11-11: 规程's 谢拉格 6 giant 「不眠雪山」 (enemy_9024_acsgnt, a walking ally — server content/bonds/giant.js, forms
  // 'Giant' / 'SnowyMountain' as its modes): Giant is the manifest's A_* set; SnowyMountain the B_* set, which has no walk
  // (it stands) and plays 【神迹之声】 on B_Skill; A_Change into the mountain, B_Change back (the model's clips, 1 s each)
  enemy_9024_acsgnt: Object.freeze({
    Giant: Object.freeze({ change: 'B_Change', roles: Object.freeze({}) }),
    SnowyMountain: Object.freeze({
      change: 'A_Change',
      roles: Object.freeze({ idle: 'B_Idle', deploy: 'B_Idle', die: 'B_Die', move: loop('B_Idle'), stun: loop('B_Idle'), attack: loop('B_Attack'), skill: skillRoles(0, 'B_Skill') }),
    }),
  }),
  token_10037_mitm_trshrb: CAR,
  token_10018_robrta_mach: MACH,
  // 黄金盟誓 as 维娜·维多利亚's S3 ends or she leaves (op-siege2.js 'lionFall'): siege2_s_3[die] makes the Die key Die_2 before
  // KillTokens; one an enemy knocks out keeps Die_1 (2026-12-10, 공식 클라에서 확인: docs/rules/render.md 「소환물의 쓰러짐」)
  token_10040_siege2_vlion: Object.freeze({ KillToken: Object.freeze({ change: null, roles: Object.freeze({ die: 'Die_2' }) }) }),
  // 假想敌：淤困 attached to its blocker (server kitParasite → form 'parasitic', null when the block ends): the client prefab's
  // mode Parasitic — its Anim ability plays Parasitic once, `_replaceAnimPairs` Idle → Idle_2 while attached
  // 假想敌：铳 【最终之罚】 (server kitGun → form 'charge', null as it ends): the client prefab's mode S1, `_replaceAnimPairs`
  // Move → Skill_1 while it charges
  enemy_9017_achunt: Object.freeze({
    charge: Object.freeze({ change: null, roles: Object.freeze({ move: loop('Skill_1') }) }),
  }),
  // 萨卡兹哨兵 once hurt (server kitSentinel → form 'Normal'): the client prefab's mode Normal, `_replaceAnimPairs`
  // Move → Skill_Move, Idle → Skill_Idle
  enemy_1073_dscout: Object.freeze({
    Normal: Object.freeze({ change: null, roles: Object.freeze({ idle: 'Skill_Idle', move: loop('Skill_Move') }) }),
  }),
  // 2026-12-07: 假想敌：械 with its 冲击之械 (bosses.js kitMachine → form 'WithArmor', null as it launches them or loses
  // them): the prefab mode WithArmor — its hooker Idle / Die / Skill_1 → B_*, its attack abilities' B_Attack (it never walks)
  enemy_9029_acfnc: MACHINE_ARMOR, enemy_9029_acfnc_2: MACHINE_ARMOR,
  // 冲击之械 (kitArmor): flying, mode MoveMode (Idle → Move_A_Loop; its walk is Move_A_Loop already; null back as it lands
  // in AfterFalldown, whose hooker is empty); the one KillArmorAura touches, mode SpecialDie (Die → Die_2) right before
  // they all go
  enemy_9027_acfnca: Object.freeze({
    MoveMode: Object.freeze({ change: null, roles: Object.freeze({ idle: 'Move_A_Loop' }) }),
    SpecialDie: Object.freeze({ change: null, roles: Object.freeze({ die: 'Die_2' }) }),
  }),
  // 2026-11-14: the Combat cast before it (server kitParasite → form 'cast', null if it is cut): mode Default's Combat
  // `_animKey` Parasitic — the clip plays twice, once casting, once more as mode Parasitic's Anim on the attachment;
  // 2026-12-13: as the attachment ends (form 'detached') mode Default's Reborn plays Start once, the walk going on under it;
  // 2026-12-14: a cast clip, so the state machine's own clips cut it (`castOver`): a stun / freeze / levitation entered
  // meanwhile, its walk played again as its move speed or slow changes (Enemy.OnAttributeDirty → MoveState.UpdateMoveAnimation)
  enemy_9007_acelem: Object.freeze({
    cast: Object.freeze({ change: 'Parasitic', roles: Object.freeze({}) }),
    parasitic: Object.freeze({ change: 'Parasitic', roles: Object.freeze({ idle: 'Idle_2', deploy: 'Idle_2' }) }),
    detached: Object.freeze({ change: 'Start', castOver: true, roles: Object.freeze({}) }),
  }),
  // 假想敌：镜膜: the first silence stops its fan for good (server refraction → form 'stopped'): the B_* clip set
  // (upstream #481, upstream PR #613)
  enemy_9011_acrefr: Object.freeze({
    stopped: Object.freeze({ change: null, roles: clipSet('B_Idle', 'B_Move', 'B_Die', 'B_Attack') }),
  }),
  char_1023_ghost2: Object.freeze({
    doll: Object.freeze({ change: Object.freeze(['Die', 'Start_B']), leave: Object.freeze(['Die_B', 'Start_2']), roles: dollRoles('Idle_B', 'Die_B_2') }),
  }),
  char_1040_blaze2: Object.freeze({
    downed: Object.freeze({ change: 'Revive_Begin', leave: 'Revive_End', endsOnDeath: true, roles: Object.freeze({ idle: 'Revive_Idle', deploy: 'Revive_Idle', move: loop('Revive_Idle'), stun: loop('Revive_Idle'), attack: null, skill: null }) }),
  }),
  char_1021_kroos2: Object.freeze({
    quad: Object.freeze({ change: null, endsWithSkill: true, roles: Object.freeze({ skill: skillRoles(1, 'Skill_Loop_2', { begin: 'Skill_Begin', end: 'Skill_End', idle: 'Skill_Idle' }) }) }),
  }),
  char_1035_wisdel: Object.freeze({
    overload: Object.freeze({ change: 'Skill_2_Overload_Begin', endsWithSkill: true, roles: Object.freeze({ skill: skillRoles(1, 'Skill_2_Overload_Loop', { end: 'Skill_2_Overload_End', idle: 'Skill_2_Overload_Idle' }) }) }),
  }),
  char_4058_pepe: Object.freeze({
    rangeMax: Object.freeze({ change: null, endsWithSkill: true, roles: Object.freeze({ skill: skillRoles(2, 'Skill_3_Loop_B', { begin: 'Skill_3_Begin', end: 'Skill_3_End', idle: 'Skill_3_Idle' }) }) }),
  }),
  char_1050_chen3: Object.freeze({
    vanish: Object.freeze({ change: 'Skill_2_Begin', hold: true, leave: 'Start_2', endsWithSkill: true, endsOnDeath: true, roles: Object.freeze({ attack: null }) }),
  }),
  char_4211_snhunt: Object.freeze({
    reload: Object.freeze({
      change: 'Reload_Begin', leave: 'Reload_End', endsOnDeath: true,
      roles: Object.freeze({ idle: 'Reload_Loop', attack: Object.freeze({ begin: 'Reload_Break', loop: 'Attack_Loop', end: 'Attack_End', firstBegin: true }) }),
    }),
  }),
  char_4182_oblvns: Object.freeze({
    organ: Object.freeze({ change: null, roles: Object.freeze({ idle: 'Skill_2_Idle_B', attack: loop('Skill_2_Loop_B') }) }),
  }),
  char_4098_vvana: Object.freeze({
    charged: Object.freeze({ change: 'Skill_1_Begin', roles: Object.freeze({ idle: 'Skill_1_Idle' }) }),
  }),
  char_311_mudrok: Object.freeze({
    dormant: Object.freeze({ change: 'Skill_2_Begin', leave: 'Skill_2_Awake', endsOnDeath: true, roles: Object.freeze({ idle: Object.freeze(['Skill_2_Sleep', 'Skill_2_Idle']), deploy: 'Skill_2_Sleep', stun: loop('Skill_2_Sleep'), attack: null, skill: null }) }),
  }),
  char_4217_makoto: MAKOTO,
  char_4016_kazema: Object.freeze({
    doll: Object.freeze({ change: Object.freeze(['Die_2', 'Start_B']), leave: Object.freeze(['Die_B', 'Start']), roles: dollRoles('Idle_B', 'Die_B', 'Attack_B') }),
  }),
  enemy_1040_bombd: Object.freeze({
    bombed: Object.freeze({
      roles: Object.freeze({
        idle: 'Idle_2', deploy: 'Idle_2', die: 'Die_2',
        move: Object.freeze({ begin: 'Move_Begin_2', loop: 'Move_Loop_2', end: 'Move_End_2' }),
      }),
    }),
  }),
  enemy_2025_syufo: Object.freeze({
    crawl: Object.freeze({ change: 'Change', roles: clipSet('Idle_02', 'Move_02', 'Die_02', 'Attack_02') }),
  }),
  enemy_9008_acbunn: Object.freeze({
    revealed: Object.freeze({ change: null, roles: clipSet('Idle_B', 'Move_B', 'Die_B', 'Attack_B') }),
  }),
  // 2026-11-11: 规程's 寻路者 trio in their ammo mode (server content/enemies/critic.js pathfinder → form 'HeadShot', null back):
  // the prefab mode HeadShot, whose attack ability plays Attack_B (破阵者 / 传令兵 — the sim times it from the same clip,
  // enemies.json attackAnim.modes.HeadShot); 狙击手's HeadShot attacks on its plain Attack, so only its effects change
  // (fxgame.js FORM_MODES)
  enemy_1216_cansld: HEADSHOT_B,
  enemy_1219_mtrbty: HEADSHOT_B,
  enemy_1213_mtrsnp: Object.freeze({ HeadShot: Object.freeze({ change: null, roles: Object.freeze({}) }) }),
  // 2026-11-11: 无畏掷弹兵 after its 4 bombs (critic.js kitGrenadier → form 'Light'): the prefab mode Light's clip set
  enemy_1405_boomer_2: Object.freeze({
    Light: Object.freeze({ change: null, roles: clipSet('Idle_2', 'Move_2', 'Die_2', 'Attack_2') }),
  }),
  // 2026-11-12: “投石机” / “榴弹炮” after the first throw (critic.js kitSnowballer → form 'Normal'): the prefab mode Normal's
  // B_* clip set (SwitchMode, no change clip; the sim times its melee from B_Attack, enemies.json attackAnim.modes.Normal)
  enemy_1388_wingnt: WINGNT_NORMAL,
  enemy_1388_wingnt_2: WINGNT_NORMAL,
  // 2026-11-12: 复核洋流使者 after it eats a 赘生甲壳 (reborn.js kitShellEater → form '1'): the prefab mode 1's
  // SimpleUnitAnimatorHooker (Idle / Default / Move / Die / Attack → B_*); SwitchMode, no change clip
  enemy_1438_dspred: Object.freeze({ 1: Object.freeze({ change: null, roles: clipSet('B_Idle', 'B_Move', 'B_Die', 'B_Attack') }) }),
  // 2026-11-14: “裂管之音” / “断弦之音” in its dark form (bosses.js setEchoForm → form 'Depression', null back as it turns
  // gold): the prefab mode Depression — its SimpleUnitAnimatorHooker Idle / Move / Die → Idle_2 / Move_2 / Die_2 and its
  // Combat `_animKey` Attack_2, which the animator's key table plays as Idle_B / Move_B / Die_B / Attack_B (the sim's
  // enemies.json attackAnim.modes.Depression). The table's A-B (0.033 s) is not played here
  enemy_9023_acdums: Object.freeze({ Depression: Object.freeze({ change: null, roles: clipSet('Idle_B', 'Move_B', 'Die_B', 'Attack_B') }) }),
  // 2026-11-14 (GitHub #14): 咸鳞汁推荐者 blocked (special.js → form 'M2boom', then 'M2'): the prefab mode M2's hooker
  // (Idle / Move / Die / Default → B_*; SwitchMode, no change clip) — its first swing is the barrel smash, Skills/BlockedBoom's
  // Attack, every later one (and one while silenced) the Combat's B_Attack
  enemy_10044_wintun: Object.freeze({
    M2boom: Object.freeze({ change: null, roles: clipSet('B_Idle', 'B_Move', 'B_Die', 'Attack') }),
    M2: Object.freeze({ change: null, roles: clipSet('B_Idle', 'B_Move', 'B_Die', 'B_Attack') }),
  }),
  // 2026-11-14: 水遁忍者 spinning (special.js → form 'M1', null back): Skills/BeginAnim plays Skill_Begin into Skill_Loop,
  // the mode's hooker turns Idle / Move / Default into Skill_Loop (no attack ability there), and coming back Default's
  // Skills/EndAnim plays Skill_End
  enemy_10116_ymgtop: Object.freeze({
    M1: Object.freeze({
      change: 'Skill_Begin', leave: 'Skill_End',
      roles: Object.freeze({ idle: 'Skill_Loop', deploy: 'Skill_Loop', move: loop('Skill_Loop'), attack: null, skill: null }),
    }),
  }),
  // 2026-11-14 (official client: each prefab mode's SimpleUnitAnimatorHooker `_replaceAnimPairs` and the Graphic's animKey →
  // clip table, docs/rules/render.md 「적 프리팹 모드의 클립 — 액젓 추천자·수둔 닌자」):
  // 卷心籽 ignited (element.js kitFlameVine → form 'OnFire'): Skills/onfire plays Skill = 1to2, mode OnFire 2_Idle / 2_Move /
  // 2_Die / 2_Attack
  enemy_10065_ftzlc: Object.freeze({ OnFire: Object.freeze({ change: '1to2', roles: clipSet('2_Idle', '2_Move', '2_Die', '2_Attack') }) }),
  // 拥霜羽兽 losing its egg (leaders.js → form 'Speed'): Skills/switch plays Skill = Die_3, mode Speed Idle_2 / Move_2 / Die_2
  // (Default → Default_2 = Idle_2; no attack ability there)
  enemy_10141_xdpeng_2: Object.freeze({ Speed: Object.freeze({ change: 'Die_3', roles: clipSet('Idle_2', 'Move_2', 'Die_2') }) }),
  // 沸血骑士团精锐 at its stack cap (reborn.js kitBloodKnight → form 'Rage'): mode Rage's Combat MeleeAttack `_animKey` Skill
  enemy_1103_wdkght_2: Object.freeze({ Rage: Object.freeze({ change: null, roles: Object.freeze({ attack: loop('Skill', 'attackAny') }) }) }),
  // 潜水员 in deep water (element.js kitDeepsea → form 'Swim'): mode Swim Attack_2 / Idle_2 / Move_2 = Attack02 / Idle02 / Move02
  enemy_1158_divman: Object.freeze({ Swim: Object.freeze({ change: null, roles: clipSet('Idle02', 'Move02', 'Die', 'Attack02') }) }),
  // 泥岩 from 5 / 6 charge stacks (leaders.js → form 'Tier 4' / 'Tier 5'): those modes' Combat `_animKey` Attack_2 (Tier 1–3
  // keep Attack_1); its Skills (Occupy Skill_1, RefreshShield Skill_2) are outside the modes
  enemy_1511_mdrock: Object.freeze({
    'Tier 4': Object.freeze({ change: null, roles: Object.freeze({ attack: loop('Attack_2', 'attackAny') }) }),
    'Tier 5': Object.freeze({ change: null, roles: Object.freeze({ attack: loop('Attack_2', 'attackAny') }) }),
  }),
  // 喷气人 flying (leaders.js → form 'Fly'): mode Fly Move → Fly = Move_02, Die → Die_02 (Idle stays). The skeleton's
  // `Take off` / `Land` are played by nothing: enemy_balloon_s[trigger] / [fly] switch the mode and create effects only
  enemy_2004_balloon: Object.freeze({ Fly: Object.freeze({ change: null, roles: Object.freeze({ move: loop('Move_02'), die: 'Die_02' }) }) }),
  // 雪孩子 while 失衡 holds (leaders.js → form 'Unbalanced'): mode Unbalanced Die → Die_2
  // 圆仔 walking away from the side it faces (leaders.js kitYuanzai → form 'Shield_Back'): that mode's hooker Move → Move_2
  enemy_2085_skzjxd: YUANZAI,
  enemy_2085_skzjxd_2: YUANZAI,
  enemy_10138_xdsnow: Object.freeze({ Unbalanced: Object.freeze({ change: null, roles: Object.freeze({ die: 'Die_2' }) }) }),
  // 吉兆飞鳞 grounded (special.js kitParrot → form 'Stun' until it floats again): mode Stun Die → Stun_Die; its hooker excludes
  // Idle / Move / Default (UnitAnimator.PlayAnimation plays nothing for them), so the clip running goes on — the Stun clip of
  // the mode's own 8 s stun (talent parrot_stun, STUNNED), also once a 缚地 or a sleep holds it down past that; no attack
  // ability there. Running after its first hit (special.js → form 'Run', null as it ends): parrot_m0_t[speed_up_core]'s
  // ModifyAnimatorHookerReplacePair Move → Move_2_A on its mode (Fly), cleared as the buff ends
  enemy_10045_parrot: Object.freeze({
    Stun: Object.freeze({ change: null, roles: Object.freeze({ idle: 'Stun', deploy: 'Stun', move: loop('Stun'), die: 'Stun_Die', attack: null, skill: null }) }),
    Run: Object.freeze({ change: null, roles: Object.freeze({ move: loop('Move_2_A') }) }),
  }),
  // 鸭爵 (and its 神秘顾客 form, the same model) once hurt (archetypes.js runWhenHit → form 'Run' for good): mode Run Move → Run
  enemy_2001_duckmi: Object.freeze({ Run: Object.freeze({ change: null, roles: Object.freeze({ move: loop('Run') }) }) }),
  // 枯朽之种 killing itself as its attack ends (fly.js → form 'DieMode' right before the kill): mode DieMode Die → Die_2
  enemy_1269_nhfly: Object.freeze({ DieMode: Object.freeze({ change: null, roles: Object.freeze({ die: 'Die_2' }) }) }),
  // 2026-11-26: 碎骨 at half HP (archetypes.js lowHpMode → form 'Ignite', null when healed back): its mode Ignite's hooker
  // (on the Graphic, the mode's `_animatorHooker`) Move → Move_Ignite, the key table's Move_01 (Default's Move is Move_02)
  enemy_1500_skulsr: Object.freeze({ Ignite: Object.freeze({ change: null, roles: Object.freeze({ move: loop('Move_01') }) }) }),
  // 2026-11-26: 乌顶巨角卢鲁 after a cut charge (leaders.js kitElk → form 'Fail' / 'Fail_stun' as its stand starts, `dur` its
  // length, null as it ends): that mode's attack and combat ability, an always-on ThreePartChannelingAnimation —
  // Fail Skill_Break → Stun → Stun_End, Fail_stun Stun → Stun_End, the end clip closing with the stand; the mode's
  // hooker excludes Idle / Move / Attack (UnitAnimator.PlayAnimation plays nothing for them), so the channel is all it shows
  enemy_10144_xdelk_2: Object.freeze({
    Fail: Object.freeze({ change: 'Skill_Break', end: 'Stun_End', roles: XDELK_FAIL }),
    Fail_stun: Object.freeze({ change: null, end: 'Stun_End', roles: XDELK_FAIL }),
  }),
  // 2026-11-26: 复仇者 on its 【冲锋】 (leaders.js → form 'Default_Rush' / 'Reborn_Rush', back to none / the reborn's
  // 'form2'): each rush mode's hooker Move → Skill_Loop
  enemy_1539_reid: Object.freeze({ ...rebirth('Revive_Begin', 'Revive_Loop', 'Revive_End'), Default_Rush: AVENGER_RUSH, Reborn_Rush: AVENGER_RUSH }),
  // 简饲源石虫 below half HP (special.js → form 'Run' for good): its Skills/StartRun (the switch itself) plays Skill_Begin,
  // then mode Run Idle_B / Move_B / Die_B / Attack_B
  enemy_10001_trslim: Object.freeze({ Run: Object.freeze({ change: 'Skill_Begin', roles: clipSet('Idle_B', 'Move_B', 'Die_B', 'Attack_B') }) }),
  // 孽罪奇美拉 / 渎罪奇美拉 activated on 源石污染区 (special.js kitChimera → form 'Originium'): Skills/triggerAnim's Skill, then
  // mode Originium Idle_2 / Move_2 / Die_2 / Attack_2
  enemy_1425_lrcmra: CHIMERA_ORIGINIUM,
  enemy_1425_lrcmra_2: CHIMERA_ORIGINIUM,
  // 2026-11-12: 元核孽生者 / 异形孽生者 in their 临战 state (element.js kitNucleus → form '1'): the prefab mode 1's hooker
  // (Move → Skill_Move, Idle → Skill_Idle; Die stays) and its Combat's Skill_Attack; SwitchMode, no change clip
  enemy_1439_dslntf: DSLNTF_AWAKE,
  enemy_1439_dslntf_2: DSLNTF_AWAKE,
  // 2026-11-12: 神勇的帕拉杜利斯's charge (critic.js kitParadulis → form 'Run', null as Skill_End ends): the prefab mode Run,
  // whose SimpleUnitAnimatorHooker plays Skill for Idle and Move (its run); no change clip (SwitchMode — Skill_Begin and
  // Skill_End are the rush / rushEndNormal skills' own clips)
  enemy_10163_mnctur_2: Object.freeze({
    Run: Object.freeze({ change: null, roles: Object.freeze({ idle: 'Skill', deploy: 'Skill', move: loop('Skill') }) }),
  }),
  // 2026-11-12: 暴走食人花 digesting (bounty.js kitTrwlpl → form 'eat' for 20 s, null back): the prefab mode Eat — its
  // SimpleUnitAnimatorHooker leaves out Move and turns Die into Attack_Die, its Skills/Eat a ThreePartChannelingAnimation
  // looping Attack_Idle and closing on Attack_End; the switch (SwitchMode) has no clip of its own
  enemy_10003_trwlpl_2: Object.freeze({
    eat: Object.freeze({
      change: null, leave: 'Attack_End',
      roles: Object.freeze({ idle: 'Attack_Idle', deploy: 'Attack_Idle', move: loop('Attack_Idle'), stun: loop('Attack_Idle'), die: 'Attack_Die', attack: null, skill: null }),
    }),
  }),
  enemy_10081_mpplai: Object.freeze({
    translator_fuchou: Object.freeze({ change: 'A_Die_B', roles: clipSet('B_Idle', 'B_Move', 'B_Die', 'B_Attack') }),
    translator_youling: Object.freeze({ change: 'A_Die_C', roles: clipSet('C_Idle', 'C_Move', 'C_Die') }),
    translator_shushi: Object.freeze({ change: 'A_Die_D', roles: clipSet('D_Idle', 'D_Move', 'D_Die', 'D_Attack') }),
  }),
  enemy_1288_duskls: EMBER,
  enemy_1288_duskls_2: EMBER,
  enemy_1292_duskld: EMBER,
  enemy_9010_acpupp: Object.freeze({
    fallen: Object.freeze({ change: 'A_Die', hold: true, roles: clipSet('B_Idle', 'B_Move', 'B_Die') }),
    husk: Object.freeze({ change: null, end: 'B_Revive', endLen: 1, next: 'revived', roles: clipSet('B_Idle', 'B_Move', 'B_Die') }),   // (its BornAnim has no clip)
    revived: Object.freeze({ change: null, roles: Object.freeze({}) }),
  }),
  enemy_1525_blkswb: rebirth('Revive1', 'Revive2', 'Revive3', clipSet('B_Idle', 'B_Move', 'B_Die', 'B_Attack')),
  enemy_1535_wlfmster: rebirth('A_revive_1', 'A_revive_2', 'A_revive_3', clipSet('B_Idle', 'B_Move', 'B_Die', 'B_Attack')),
  // 重生 on the skeleton's own Revive clip (PR #275 by @xcdoge; content/enemies/leaders.js kitUglyThing / kitXi): 巨大的丑东西
  // — Revive 8.67 s of the 10 s 重生 (its self-destruct 2.17 s in), then the fleeing 大祭司 (Idle_2 / Move_2 / Stun_2;
  // 不进行攻击) holding its idle while the sim still holds the 重生 (reported as a stun); 自在 — Revive_01 5.33 s for the
  // 5 s 重生, then the same model, stronger (reborn.atk)
  enemy_1512_mcmstr: Object.freeze({
    reborn: Object.freeze({ change: 'Revive', next: 'form2', roles: Object.freeze({ idle: 'Idle_2', deploy: 'Idle_2', move: loop('Idle_2'), stun: loop('Idle_2'), attack: null, skill: null }) }),
    form2: Object.freeze({ change: null, roles: Object.freeze({ ...clipSet('Idle_2', 'Move_2', 'Die'), stun: loop('Stun_2') }) }),
  }),
  // 自在 reborn (form2): mode Reborn (no hooker) — its attack and combat DuoRangedAttack `_animKey` Attack_02 (the sim times it
  // from the same clip, enemies.json attackAnim.modes.Reborn)
  enemy_1517_xi: Object.freeze({
    reborn: Object.freeze({ change: 'Revive_01', next: 'form2', roles: Object.freeze({}) }),
    form2: Object.freeze({ change: null, roles: Object.freeze({ attack: loop('Attack_02', 'attackAny') }) }),
  }),
  enemy_1516_jakill: Object.freeze({
    reborn: Object.freeze({ change: 'C1_Die', roles: JAKILL2 }),
    form2: Object.freeze({ change: null, roles: JAKILL2 }),
  }),
  // 2026-11-14: '斩胄之剑' / '破胄之锤''s copy after its 【瘫痪】 or dive (server kitBlade → form 'backEnd'): the prefab's mode
  // Back_End — its BornAnim Skills/2 plays Back_End (not the first mode's Born), `_replaceAnimPairs` Idle / Move → Idle_B
  enemy_9014_acstma: BLADE_BACK,
  enemy_9015_acstmb: BLADE_BACK,
  enemy_1172_dugago: STATUE,
  enemy_1172_dugago_2: STATUE,
  enemy_1116_liprr: PRISONER,
  enemy_1116_liprr_2: PRISONER,
  enemy_1119_vofsd: prisoner('2', '3'),
  enemy_1118_lidbox_2: PRISONER_COLOURED,
  enemy_1121_lifbos: PRISONER_COLOURED,
  enemy_1121_lifbos_2: PRISONER_COLOURED,
});

/**
 * The left / right (±1) an enemy model `v` faces in its form: the FORMS mode's `face` (a mode entered with the model
 * turned one way: '斩胄之剑''s copy, BLADE_BACK), else `lr` as it is.
 * @param {UnitView} v @param {number} lr
 */
function formFace(v, lr) {
  const f = v.enemyModel && v.form ? FORMS[v.info.spine || v.info.defId]?.[v.form] : null;
  return f && !('bySkill' in f && f.bySkill) && /** @type {FormMode} */ (f).face || lr;
}

/**
 * Keep `obj` in the right layer: the surface container of block row round(y) when it lies on a raised top at
 * height `z` (drawn after that row's blocks), else `fallback`. Reparents only on change.
 * @param {ViewCtx} ctx @param {PIXI.Container} obj @param {PIXI.Container} fallback @param {number} y @param {number} z
 */
export function placeOnGround(ctx, obj, fallback, y, z) {
  let layer = fallback;
  if (z > RAISED_Z && ctx.surfaceLayer) layer = ctx.surfaceLayer(Math.round(y)) || fallback;
  if (obj.parent !== layer) layer.addChild(obj);
}

/** Standing height of a world point (tile top incl. raised devices); 0 off-grid / without a stage. @param {ViewCtx} ctx @param {number} x @param {number} y */
export function groundZ(ctx, x, y) {
  if (!ctx.heightAt) return 0;
  const h = ctx.heightAt(Math.round(y), Math.round(x));
  return Number.isFinite(h) && h > 0 ? h : 0;
}

/** Enemy Spine models face right by default like operators (verified by eye on Ark-Models skeletons). */
export const ENEMY_MODEL_FACES_LEFT = false;

/** @type {PIXI.Texture | null} */
let _whiteTex = null;
const white = () => (_whiteTex || (_whiteTex = globalThis.PIXI.Texture.WHITE));

/** @param {typeof PIXI} P @param {PIXI.Container} parent @param {number} color @param {number} [alpha] @returns {PIXI.Sprite} */
function bar(P, parent, color, alpha = 1) {
  const s = new P.Sprite(white());
  s.tint = color;
  s.alpha = alpha;
  s.anchor.set(0, 0.5);
  parent.addChild(s);
  return s;
}

/**
 * @import { SpineEntry, SpineRoles, SpData } from './spine.js'
 * @import { Camera, Projected, Viewport } from './projection.js'
 * @import { UnitId, UnitSample, DownEntry } from './interp.js'
 * @import { FaceState } from './face-turn.js'
 * @import { ImpostorAtlas, ImpSlot } from './impostor.js'
 * @import { ItemModels, ItemEntry, ItemRef, ItemSnap } from './item-models.js'
 * @import { FxSystem } from './fx/system.js'
 */
/**
 * The records the views read, by the fields they read (the rest of each is `unknown`), and the views' own records.
 * @typedef {{ id: UnitId, uid?: number | null, kind?: string, side?: string, defId: string, spine?: string | null, avatar?: string | null,
 *   tier?: number, golden?: boolean, facing?: number, maxHp?: number, boss?: boolean, motion?: string, name?: string,
 *   dir?: string, x?: number, y?: number, walks?: unknown, skin?: unknown, form?: string | null, skillIndex?: number, skillToggle?: number,
 *   chip?: unknown, diy?: { charId?: string } | null, color?: number, icon?: string | null, trapId?: string | null,
 *   [key: string]: unknown }} UnitInfo a view's unit as app.js hands it (UnitInfo, a prep piece's info, a pen figure)
 * @typedef {{ modelScale?: unknown, modelScaleY?: unknown, mirrorX?: unknown, giantBoss?: { sx?: unknown, off?: unknown } | null,
 *   stats?: { moveSpeed?: unknown, bat?: number, aspd?: number } | null, skillCast?: Record<string, SkillCast | undefined> | null,
 *   attackAnim?: { chan?: EnemySkillChan | null, face?: unknown, [key: string]: unknown } | null,
 *   [key: string]: unknown }} UnitDef a unit's data record (app.js lookupDef: data/enemies.json, the chess / token tables)
 * @typedef {SpineEntry & { fallback?: unknown, local?: unknown }} ViewEntry a manifest Spine entry as a view loads it:
 *   `fallback` the optional local-client model's entry, `local` from it
 * @typedef {{ key?: string, front: ViewEntry, back?: ViewEntry | null, down?: ViewEntry | null }} SkinModel a skin's model (render/skin-gate.js
 *   model): its key and the entries of its two sides
 * @typedef {{ picture: (key: unknown) => string | null | undefined,
 *   image: (url: string) => Promise<HTMLImageElement | null>,
 *   imageNow: (url: string) => HTMLImageElement | null,
 *   spineEntry: (id: string, o: { back: boolean, down?: boolean }) => ViewEntry | null | undefined,
 *   hasBack: (id: string) => boolean, hasDown?: (id: string) => boolean, realBorn?: (id: string) => boolean,
 *   spine: { acquire(entry: ViewEntry, o?: { retry: boolean }): Promise<SpData>, release(entry: ViewEntry): void,
 *     restart?: (entry: ViewEntry) => void },
 *   itemSpine: (trapId: string) => ItemEntry | null | undefined,
 *   ui: (key: string) => string | null | undefined, localUrl: (group: string, name: string | null) => string | null | undefined,
 *   [key: string]: unknown }} ViewAssets the asset store (public/js/assets.js createAssets; app.js always hands one), by the
 *   members the views call
 * @typedef {{ x: number, y: number, z: number, size: number, height: number, top: string, side: string, alpha: number,
 *   key: string | undefined, clip: { name: string, t: number } | null, tint: number }} DeviceBoxIn
 * @typedef {{ mesh?: PIXI.Mesh | null, update(cam: Camera, b: DeviceBoxIn): void, destroy(): void,
 *   clipDur?: (name: string) => number }} DeviceBox a battle device's box (app.js ctx.createBox — view.js switchableBox)
 * @typedef {{ P: typeof PIXI, layers: { shadow: PIXI.Container, units: PIXI.Container, bars: PIXI.Container,
 *     groundFx: PIXI.Container, [key: string]: PIXI.Container },
 *   assets: ViewAssets, cam: () => Camera, heightAt: (r: number, c: number) => number, fx: FxSystem | null,
 *   time?: () => number, settings: { damageNumbers?: unknown, quality?: unknown, eliteBadge?: unknown, [k: string]: unknown },
 *   shadowTex: PIXI.Texture, animRate: () => number, timeScale: () => number, lookupDef: (info: unknown) => UnitDef | null | undefined,
 *   crowded: () => boolean, renderer: PIXI.Renderer, frameNo: () => number, impostorInterval: () => number,
 *   impostorSlot: () => number, clipAllowed: () => boolean, viewport: () => Viewport, hudZoom: () => number,
 *   loadLevel: () => number, surfaceLayer: (row: number) => PIXI.Container | null | undefined,
 *   terrainAt: (r: number, c: number) => string | null | undefined,
 *   spineEvent: (id: UnitId, name: string | null, value?: unknown) => void,
 *   hudFx?: (bundle: string, name: string, at: { x: number, y: number, on: boolean }, owner: UnitId) => void,
 *   skinModel: (info: UnitInfo, base: (back: boolean) => ViewEntry | null | undefined) => unknown,
 *   createBox?: () => DeviceBox, impostors?: ImpostorAtlas, itemModels?: ItemModels, [key: string]: unknown }} ViewCtx
 *   the shared context handed to every view by app.js (the views still test the members they call: the tests hand
 *   them a part)
 * @typedef {{ key: string, color: number, img: HTMLImageElement | null, state: 'none' | 'wait' | 'img', shown: string | null,
 *   t0: number }} PicState the fallback diamond's picture (_loadPicture)
 * @typedef {{ x1: number, y1: number, sx: number, sy: number, ux: number, uy: number, D: number, done: number, v: number,
 *   a: number, t: number, dur: number, at: number, live: boolean, lx: number, ly: number, ox: number, oy: number,
 *   run: boolean, wait: number, face: 'push' | 'keep' | null }} Slide a push / pull slide (slideTo)
 * @typedef {{ lx: number, ly: number, dx: number, dy: number, t: number, travel: number, back: number }} Glide
 * @typedef {{ until: number, total: number, state: number }} DownState knocked out, waiting to redeploy (setDown)
 * @typedef {{ sprite: PIXI.Sprite, slot: ImpSlot | null, rt: PIXI.Texture | null, sc: number, acc: number, phase: number,
 *   dirty: boolean, last: number }} Impostor the skeleton drawn through the impostor atlas (_updateImpostor)
 * @typedef {{ x0: number, y0: number, w: number, h: number }} ImpBox
 * @typedef {{ x0: number, w: number, top: number }} BarBox the official bars' HP bar box (hud-bars.js `box`, set by their update)
 * @typedef {{ x: number, y: number, width: number, height: number }} LocalBounds the skeleton's local bounds (_impBox)
 * @typedef {{ root: PIXI.Container, model: PIXI.Sprite | null, plate: PIXI.Sprite, shadow: PIXI.Sprite, g: { x: number, y: number, z: number } }} ItemCopy
 *   a hand item's dragged copy (ItemView._makeCopy)
 * @typedef {{ src?: string | null, id?: unknown, fx?: unknown, n: number, max?: number, mid?: number, next?: StatusFrom | null }} StatusFrom
 *   a status's source (onStatus; fxstatus.js statusSource) and its layer count
 * @typedef {{ change?: string | readonly string[] | null, end?: string | null, endLen?: number, next?: string | null,
 *   leave?: string | readonly string[] | null, hold?: boolean, stands?: boolean, quiet?: boolean, endsWithSkill?: boolean,
 *   endsOnDeath?: boolean, mix?: Readonly<Record<string, string>>, face?: number, castOver?: boolean, born?: boolean, roles: SpineRoles,
 *   bySkill?: undefined }} FormMode a FORMS mode of a model
 *   (`castOver`: the change clip is an ability's cast clip over the unit's state — a control state entered or the walk
 *   played again cuts it, SpineActor.setForm `cut`;
 *   `born`: the change clip is the unit's Born clip, at SpineActor.bornRate;
 *   `endLen`: the seconds the closing clip is fitted to — a 重生's, RebornState's playback clip ÷ time;
 *   `mix`: a `stands` form's change clip by the clip the unit fell on — the skin's `_mixSettings` into its idle;
 *   `face`: an enemy model's left / right (±1) as it enters the form — formFace)
 * @typedef {FormMode | { bySkill: readonly FormMode[], roles?: undefined }} FormSpec a FORMS mode, or one per picked skill
 * @typedef {{ delay: number, tween: boolean }} DeadLook the client's dead state of a unit: its recycle delay (s), and whether its colour tween runs (_deadLook)
 * @typedef {{ change?: string | null, roles: SpineRoles }} TokenMode a manifest token mode (anims `tmodes[name]`)
 * @typedef {{ idle: string, die: string, mix: Readonly<Record<string, string>>, rise: Readonly<Record<string, string>> }} TokenWait the
 *   manifest mode a fallen summon waits in (anims `wait[name]`, waitForms)
 * @typedef {readonly [number, number, number]} LiftStep a height move: [height, wait, duration] in tiles and game s from
 *   its cue (the record's `lift` `born` / `start` / `end`)
 * @typedef {{ height: number, high?: number, highSkill?: number, born?: LiftStep, start?: readonly (LiftStep | null)[],
 *   end?: readonly (LiftStep | null)[], chant?: readonly number[] }} LiftHeight an operator's take-off height (its data
 *   record's `lift`, tools/build-data.mjs opLift — the charpack's and skill prefabs' ModifyGraphicHolderHeight moves):
 *   `height` while airborne; with `start` / `end` its height moves on its own clock — `born` from the deployment, `start`
 *   from a skill's start (from its chant's end for a skill in `chant`) and `end` from its end (both by UnitInfo
 *   skillIndex); `highSkill` the skill that moves her (【移动】): where it lands her she is at once at `high` on a
 *   high-ground tile, else `height`, and its end lands her only on the tile she started it on (_liftTween)
 * @typedef {{ begin?: string | null, loop?: string | null, end?: string | null }} ChanPart
 * @typedef {ChanPart & { down?: ChanPart | null, up?: ChanPart | null, ability?: string }} EnemySkillChan an enemy ability's three-part channel
 *   (`ability`: the ability it is, on a normal attack's `attackAnim.chan`)
 * @typedef {{ chan?: EnemySkillChan | null, face?: unknown, subs?: unknown, [key: string]: unknown }} SkillCast a data `skillCast.*` record
 *   (`face` beside a channel or a clip: where its ability turns as it starts — abilityFace, none = 1 its target)
 */

export class UnitView {
  /**
   * @param {ViewCtx} ctx
   * @param {UnitInfo} info UnitInfo-like: { id, uid?, kind, side, defId, spine, avatar, tier, golden, facing, maxHp, boss?, motion?, name? }
   * @param {{ prep?: boolean, lod?: 'idle', chip?: boolean, still?: boolean }} [opts]
   */
  constructor(ctx, info, opts = {}) {
    const P = ctx.P;
    this.ctx = ctx;
    this.P = P;
    this.info = { ...info };
    this.id = info.id;
    this.uid = info.uid ?? null;
    this.prep = !!opts.prep;
    this.lodIdle = opts.lod === 'idle';
    this._noChip = opts.chip === false; // no tier chip at all (规程's battle bench, app.js setBattleBench)
    // 规程's battle bench (app.js setBattleBench): greyed like a knocked-out operator (DOWN_LOOK.tint) and standing still on
    // its idle clip's first frame — the official battle draws the waiting pieces so (maintainer report 2026-11-13)
    this._still = !!opts.still;
    /** @type {boolean | undefined} (undefined: decided again on the next update — app.js shows a hidden pen figure) */
    this.culled = false;          // outside the viewport this frame (not animated, not drawn)
    this._offDt = 0;              // animation time skipped while culled
    this._far = false;            // small on screen (adaptive LOD, with hysteresis)
    this.isEnemy = info.side === 'enemy';
    // a walking ally built from an enemy record (UnitInfo `walks`: 规程's 莱塔尼亚 summons and 谢拉格's giant — server
    // content/bonds/walker.js): drawn as the enemy it is made of — that model's size and quirks, facing its travel and its
    // target, its clip per attack, standing on the road —, with an ally's bars and colours (isEnemy stays the side)
    this.enemyModel = this.isEnemy || !!info.walks;
    this.isBoss = !!info.boss;
    // enemies: the official prefab's size factor (1 for operators, summons and enemies at the standard size)
    const rec = ctx.lookupDef ? ctx.lookupDef(info) : null;
    const def = this.enemyModel ? rec : null;
    // (an enemy's or a summon's record: its prefab's size; an operator's comes with its place, _applyPlace)
    this.modelK = this.enemyModel || info.kind === 'token' ? enemyModelScale(rec) : 1;
    // a fast enemy walks on its model's own Run cycle when it has one (PR #275 by @xcdoge: 猎狗pro, moveSpeed 1.9, Run_Loop
    // 0.53 s next to Move_Loop 0.80 s; also 深池侦察犬 1.7). [ASSUMED] the threshold: faster than the standard 1
    this.moveFast = this.enemyModel && Number(def?.stats?.moveSpeed) > 1;
    // the official's own model quirks (enemies.json, read from its battle prefabs — tools/build-data.mjs enemyModelSize,
    // PR #211): a vertical stretch (its Graphic scale's sy / sx, the two 帝国炮火先兆者 at 1.2632) and a mirrored X scale
    // (the Graphic's sx is negative, so the official draws the authored model flipped: 木制瑞印)
    this.modelKY = this.enemyModel ? enemyModelScaleY(def) : 1;
    this.modelDX = this.enemyModel ? MODEL_SHIFT[info.defId] || 0 : 0; // MODEL_SHIFT [ASSUMED]
    this.modelDrop = 0;           // the model's feet below the unit's point on screen, in tiles (update)
    this._placeV = -1;
    this._applyPlace();
    this.mirrorX = this.enemyModel && !!(def && def.mirrorX);
    this.isToken = info.kind === 'token';
    // bars it never shows: its prefab's `_alwaysHideHp` / `_alwaysHideSp` (the record's `hideHp` / `hideSp`, tools/build-data.mjs
    // tokenBars — 香槟炸弹, 一会儿见！'s marker …)
    this.noHp = !!rec?.hideHp;
    // whether its HP bar shows at full HP too (docs/rules/ui.md 「전투 화면 UI」 ①·②, the client's `get_hudPluginMask`): an
    // operator's (a map character's) always; an enemy's (one on our side too: 炎佑, the walkers) only with its prefab's
    // `_alwaysShowHp` — a boss is no exception, but a giant boss's panel is drawn apart (_buildHud sets it) —; a summon's with
    // `_alwaysShowHp` or a UNIQUE card (the record's `showHp`, tools/build-data.mjs enemyBarsOf / tokenBars). The others'
    // shows while the HP is not full — a summon's while its element gauge is not, too (_updateHud)
    const id = String(info.defId ?? '');
    const enemyRecord = this.enemyModel || id.startsWith('enemy_');
    /** Its HUD is the client's Enemy one (hud-bars.js EnemyBars, the enemy ring): an enemy's record, on whichever side. */
    this.enemyHud = enemyRecord;
    this.fullHpBar = !!rec?.showHp || !(enemyRecord || id.startsWith('token_'));
    // its HUD's point on its body (the record's `uiPoint` [du, dv]: its prefab root's `_uiMountPoint`, tools/build-data.mjs
    // enemyUiPoint — 开天汽水瓶 / 遮天面包机), else the unit's point (`screen`) — docs/rules/ui.md 「전투 화면 UI」 뜨는 높이
    const uiPt = this.enemyModel ? /** @type {{ uiPoint?: unknown } | null | undefined} */ (rec)?.uiPoint : null;
    /** @type {[number, number] | null} */
    this.uiPoint = Array.isArray(uiPt) && uiPt.length === 2 && uiPt.every(Number.isFinite) ? [uiPt[0], uiPt[1]] : null;
    // its take-off height and clock (the record's `lift`, tools/build-data.mjs opLift; none: drawn on its tile — 凯尔希·思衡托)
    const lift = /** @type {{ lift?: LiftHeight | null } | null | undefined} */ (rec)?.lift;
    /** @type {LiftHeight | null} */
    this.liftRec = lift && typeof lift === 'object' && Number.isFinite(lift.height) ? lift : null;
    // (an ally built from an enemy record shows no SP: `Enemy.get_hudPluginMask` has none without bullets or a buff's flag)
    this.noSp = !!rec?.hideSp || (enemyRecord && !this.isEnemy);
    // a summon's life on its SP bar drawn as a running skill's (the official cast slider: 机动盾牌; sim snapshot.js unitInfo lifeBar)
    this.lifeCast = info.lifeBar === 'cast';
    this.golden = !!info.golden;
    this.tier = clamp(Number(info.tier) || 1, 1, 6);
    this.x = Number(info.x) || 0; this.y = Number(info.y) || 0; this.z = 0;
    this.zTarget = null;          // battle: standing height the feet ease towards (tile top under the unit; 0 for enemies, −sink on deep water)
    this.hauled = 0;              // battle s it is still being pulled (the 'haul' fx): its facing stays (client Enemy.StillPull)
    /** @type {Slide | null} */
    this.slide = null;            // a push / pull slide (slideTo): held, then easing into the sim's position (update)
    /** @type {Glide | null} */
    this.glideS = null;           // a model glide away from its tile and back (glide): it owns the drawn position meanwhile
    /** @type {number|null} */
    this.shadowZ = null;          // an enemy flyer's shadow height (the tile top under it), else null: the shadow is at z
    /** @type {number|null} */
    this.shadowZTarget = null;
    this.flying = info.motion === 'FLY';
    this.hover = 0;               // flying: body height above the road / the ground under it
    this.sink = 0;                // 深水区: how far an enemy is drawn below the road (deepSink; z eases to −sink, its shadow fades out)
    this.liftoff = false;         // an airborne (起飞) operator: drawn at the flyers' height too (shared/constants.js UF.LIFTOFF)
    // a unit an Enemy prefab draws (an enemy, a walker, 炎佑 — its record's `assets.isEnemyModel`): its prefab's body height
    // (the record's `height`, absent = 0; HEIGHT_SPEED), whatever motion a kit gives it; null without such a record (FLY_HOVER)
    /** @type {number | null} */
    this.prefabH = rec && (this.enemyModel || /** @type {{ isEnemyModel?: unknown } | undefined} */ (rec.assets)?.isEnemyModel) ? Number(rec.height) || 0 : null;
    // its height drawn along its model's plane (the record's `spineLike`, SPINE_LIKE): the root at its height from the first
    // frame, the body off it by (spineDY rows, spineDZ up) — settled at the start
    this.spineLike = this.prefabH != null && rec?.spineLike === true;
    // lifted onto a high-ground root tile at its start (the record's `tileLift`, tools/build-data.mjs enemyTileLiftOf — 王权号令's
    // pieces): `tileZ` that tile's top, added to its height target (_ownHeight) at once on its first sync
    this.tileLift = this.prefabH != null && !!rec?.tileLift;
    this.tileZ = 0;
    this.spineDY = 0; this.spineDZ = 0;
    if (this.spineLike) { this.hover = /** @type {number} */ (this.prefabH); if (this.flying) this._spineLift(1); }
    this.levT = -1;               // game s since a levitation began (LEVITATE: its shake), −1 while none
    this.levShake = [0, 0];        // the levitation shake's offset this frame [x, height] in tiles
    /** @type {{ from: number, to: number, wait: number, dur: number, t: number, chant: number, away: boolean } | null} */
    this.liftTw = null;           // a clocked `lift`'s height move in progress (_liftTween)
    this.liftHX = NaN; this.liftHY = NaN;   // where her `highSkill` started (_liftTween: the client's located tile)
    this.liftLX = NaN; this.liftLY = NaN;   // her position the frame before (_liftTween: landed = still on a tile)
    this.liftMoved = false;       // her `highSkill` has moved her off that tile
    /** @type {boolean | null | undefined} */
    this.liftOn = undefined;      // its skill state last seen (undefined: never — shown at once; null: deployed — `born`)
    this.modelSX = NaN;           // the Spine model's display scale (x with the facing mirror) — render/fxgame.js specialPoint
    this.modelSY = NaN;
    this.bodyless = false;        // drawn by its effect only, no shadow either: 望's 跟子 while its effect says so (drawnByFx)
    // a summon placed without a direction (its record's `noDir`, ui/gameLogic/facing.js hasFacing) shows no facing chevron
    this.noDir = !!rec?.noDir;
    // no model and no avatar diamond: its prefab draws no skeleton (the record's `noModel` — an EmptyAnimator: 刺胄之弹,
    // 淤困之茧, 一会儿见！'s marker …), or the 3D board draws its mesh (盐坨子炮); its shadow is the prefab's (modelPlace: none
    // for 刺胄之弹 and the marker), its bars as the record says (`hideHp` / `hideSp`; docs/rules/render.md 「규정 새 적 모델」)
    this.noModel = !!rec?.noModel || info.defId === CANNON_KEY;
    this.dir = this.enemyModel ? null : unitDir(info);
    // whether the direction is known (UnitInfo / piece `dir`), not just the legacy ±1: battle and scouting views show
    // the ground wedge only then (a derived RIGHT would mislabel an UP / DOWN operator)
    this.hasDir = !this.enemyModel && typeof info.dir === 'string' && isDir(info.dir.toUpperCase());
    this.facing = this.dir === 'LEFT' ? -1 : 1;
    this.visFacing = this.enemyModel ? -1 : this.facing;
    // an enemy its walk does not turn (UnitInfo.faceLr, then its 'face' events: enemyFaceTo): the side ±1 the sim says it
    // faces; 0 = its walk turns it
    this.ownFace = this.enemyModel && (info.faceLr === -1 || info.faceLr === 1) ? info.faceLr : 0;
    if (this.ownFace) this.visFacing = this.ownFace;
    // an enemy's body direction (Entity.direction) as its walk last turned it: UP / DOWN / 'side' (onEnemySkill)
    this.moveWay = 'side';
    // an operator's / summon's facing while it fights (render/face-turn.js): the mirror `lr`, Back / Front `ud`, `dir4`;
    // its deploy direction until an attack turns it (turnTo); `faceUd` the half shown (Back / Front: a turn changes it
    // edge-on, half way through — `turnS` { t, shown } the turn under way)
    this.face = this.enemyModel ? null : faceOf(/** @type {string} */ (this.dir));   // (an ally's `dir` is set)
    this.faceUd = this.face?.ud;
    this.faceThird = !!this.face?.third;   // the Down face of a three-faced model, shown as `faceUd` is
    /** @type {{ t: number, shown: boolean } | null} */
    this.turnS = null;
    this.hp = Number(info.maxHp) || 1; this.maxHp = Number(info.maxHp) || 1;
    this.ghost = 1;   // the delayed loss behind the HP bar, a share of the max HP as the bar's: one max HP may give way to another of a wholly different size (an ember's 5 hits after its warrior's 5000)
    this.sp = 0; this.spMax = 0;
    this.flags = 0; this.anim = /** @type {number} */ (ANIM.IDLE);
    this.statuses = new Set();
    /** @type {Set<string> | undefined} */
    this._fxTint = undefined;     // its status effects that colour the model (fxstatus.js syncStatusFx)
    this.alive = true;
    this.dying = 0;               // seconds left of the death fade (0 = not dying)
    this.dieT = 0;                // seconds since die() (the Die clip's clock; a late Spine model catches up)
    /** @type {{ delay: number, tween: boolean } | null} */
    this.deadLook = null;         // an enemy's / a summon's death in the client's DeadState (_deadLook), else null (the fade tail)
    /** @type {{ dur: number, t: number } | null} */
    this._chan = null;            // its channel running now (onChannel), `t` game s in
    /** @type {string | null} */
    this._skillVariant = null;    // the clip variant of the skill that runs (setSkill)
    this.remove = false;          // set when the death fade ended (owner removes the view)
    /** @type {DownState | null} */
    this.down = null;             // knocked out, waiting to redeploy: { until, total, state } (setDown) — no fade meanwhile
    // a unit that is not alive keeps its shadow only while it lies down (setDown) or stands in a `stands` form; else the
    // shadow goes the moment it ends (update: the shadow)
    this.shadowKept = false;
    this.lies = false;            // an operator down in a stun, or in a freeze over it (sync)
    this._fallT = 0;              // seconds of the clip a knocked-out operator fell on (_actorDie), its colour's clock (downTint)
    this.gameT = 0;               // battle game time of the frame (render clock), for the redeploy ring's countdown and the element bar's refill
    this.el = null; this.elFill = 0; this.elUntil = 0; this.elDur = 0;   // shown element gauge (sync)
    /** @type {{ root: PIXI.Container, disc: PIXI.Sprite, bg: PIXI.Sprite, fill: PIXI.Sprite } | null} */
    this._elBar = null;           // { root, disc, bg, fill } sprites of the element gauge row, built on first use
    /** @type {{ root: PIXI.Container, disc: PIXI.Sprite, track: PIXI.Sprite, arc: PIXI.Sprite, text: PIXI.Sprite, label: string | null, res: number } | null} */
    this._downRing = null;        // { disc, track, arc, text } sprites (text: the shared label, textures.js downLabel), built on first use
    /** @type {RespawnHud | null} */
    this._respawnHud = null;      // the official redeploy countdown (hud-bars.js RespawnHud) instead, when its art is installed
    this.alpha = 1; this.fadeIn = this.prep ? 1 : 0;
    this.bornOfficial = false; this._bornT = 0; this._bornWait = -1; // local patch: official drop-in (onDeploy; -1 = not waiting)
    this.lunge = 0; this.lungeDir = { x: 1, y: 0 };
    this.flash = 0;
    this.bob = Math.random() * Math.PI * 2;
    this.hovered = false; this.dimmed = false; this.lift = 0;
    this.lastAtk = -1; this.atkInterval = defaultInterval(ctx, info);
    this.shake = 0;
    this.screen = /** @type {Projected & { top: number }} */ ({ x: 0, y: 0, s: 1, top: 0 });
    // the screen point hud_unit stands on (the HUD, the damage numbers — num-official.js): `screen`, or the body's for a uiPoint
    /** @type {Projected} */
    this.hudPt = this.uiPoint ? { x: 0, y: 0, s: 1, depth: 0 } : this.screen;
    this.placed = false;          // set by the first update's projection: until then `screen` is not on screen (bounds)
    this.destroyed = false;
    this.form = typeof info.form === 'string' ? info.form : null;   // the unit's model form: an enemy's mode, a 傀儡师's 替身 (setForm, FORMS)
    this.visFacing = formFace(this, this.visFacing);
    /** @type {string | null} */
    this._deployKey = null;       // the latest deploy clip key (onDeploy): a model swapped mid-deploy plays the same clip
    this._faceFront = false;      // the Front model whatever the direction, until the skill ends (FACE_FRONT_DEPLOYS)
    this._dieSkill = false;       // it died in a skill's mode (die): a model built while it lies down plays that skill's death
    /** @type {FormMode | null | undefined} */
    this._dieForm = null;         // the form it died in (die): a model built while it lies down shows that form's death

    // --- display objects
    this.shadow = new P.Sprite(ctx.shadowTex || shadowTexture());
    this.shadow.anchor.set(0.5);
    this.shadow.alpha = 0.55;
    ctx.layers.shadow.addChild(this.shadow);

    this.root = new P.Container();
    this.root.sortableChildren = false;
    ctx.layers.units.addChild(this.root);

    // an elite piece's prep marks (render/elite-mark.js): made on first use; `goldenFallback` is set by fxgolden.js
    /** @type {EliteRing | null} */
    this._eliteRing = null;
    this._eliteBadge = null;
    this.goldenFallback = false;
    this.body = new P.Container();
    this.root.addChild(this.body);
    this.fallback = new P.Sprite(P.Texture.EMPTY);
    this.fallback.anchor.set(0.5, 1);
    this.body.addChild(this.fallback);
    /** @type {SpineActor | null} */
    this.actor = null;
    /** the speed its walk clip is asked for (b.snap `walk`, sync) */
    this.walkScale = 1;
    this.spineReady = false;
    this._modelDirty = false;            // died / stood up since the last frame: update() checks Front ⇄ Back (_syncModel)
    this._spineBusy = false;             // a Spine load of this view is in flight
    this._spineTries = 0;                // failed loads since the last model (SPINE_RETRY_MS)
    this._retryAt = 0;                   // when the next retry is due (ms, performance clock; 0 = none)
    this._spineHidden = false;           // the load in flight began while the tab was hidden (SPINE_STUCK_MS)
    this._stuckAt = 0;                   // when that load is started again unless it settled (ms; 0 = none)
    this.baseTint = 0xffffff;            // the drawn model's own tint (ALIAS_TINT), under the status tints
    this.overlapped = false;             // greyed under a piece dropped on its tile for the direction step (setOverlap)

    this.hud = new P.Container();
    ctx.layers.bars.addChild(this.hud);
    this._buildHud();

    /** @type {PIXI.Sprite | null} */
    this.facingArrow = null;
    this._loadPicture();
    this._loadSpine();
  }

  // ---- loading ---------------------------------------------------------------------------------------------

  _frameColor() {
    if (this.isEnemy) return this.isBoss ? ENEMY_FRAME.boss : this.tier >= 2 ? ENEMY_FRAME.elite : ENEMY_FRAME.normal;
    if (ICE_TOKENS.has(this.info.defId)) return ICE_FRAME;
    if (this.golden) return 0xffc600;
    return TIER_COLORS[this.tier] || TIER_COLORS[1];
  }

  // The fallback portrait (avatar in a rarity diamond, a 160×160 canvas cached by textures.js) is built lazily, on
  // the first frame it is actually visible: never for a unit whose Spine model is ready before that, and never as
  // an image-less placeholder that the avatar replaces a moment later (the placeholder only shows when the avatar
  // is missing or still loading after PIC_WAIT_MS).
  _loadPicture() {
    const a = this.ctx.assets;
    // (an ICE_TOKENS unit takes no picture: the token fallback would be its owner's face — assetUrls.js tokenAvatarUrl)
    const url = ICE_TOKENS.has(this.info.defId) ? null : a && (a.picture ? a.picture(this.info.avatar) || a.picture(this.info.defId) || a.picture(this.info.spine) : null);
    /** @type {PicState} */
    this._pic = { key: String(this.info.avatar || this.info.defId || 'unknown'), color: this._frameColor(), img: null, state: 'none', shown: null, t0: nowMs() };
    if (!url || !a.image) return;
    const cached = typeof a.imageNow === 'function' ? a.imageNow(url) : null;
    if (cached) { this._pic.img = cached; this._pic.state = 'img'; return; }
    this._pic.state = 'wait';
    const pic = this._pic;
    Promise.resolve().then(() => a.image(url)).then((img) => {
      if (img) { pic.img = img; pic.state = 'img'; } else pic.state = 'none';
    }, () => { pic.state = 'none'; });
  }

  /** Put the right diamond on the fallback sprite (called while the fallback is visible). */
  _ensurePicture() {
    const pic = this._pic;
    if (!pic || this.destroyed) return;
    /** @type {string | null} */
    let want = pic.state === 'img' ? 'img' : 'placeholder';
    if (pic.state === 'wait' && nowMs() - pic.t0 < PIC_WAIT_MS) want = null;
    if (!want || pic.shown === want) return;
    this.fallback.texture = diamondTexture(pic.key, want === 'img' ? pic.img : null, pic.color, { enemy: this.isEnemy, golden: this.golden, ice: ICE_TOKENS.has(this.info.defId) });
    pic.shown = want;
  }

  /**
   * The skin model this view draws (`{ front, back }`), or null for the default model: its player's skin when the skin
   * gate lets it (render/skin-gate.js through ctx.skinModel; docs/rules/render.md 「스킨 렌더 게이트」). Judged once per
   * view, so a Front ⇄ Back swap or a reload never changes the outfit mid-scene.
   */
  _skinModel() {
    if (this._skinM === undefined) {
      const a = this.ctx.assets, id = this.info.spine || this.info.defId;
      const gate = typeof this.ctx.skinModel === 'function' && this.info.skin && id ? this.ctx.skinModel : null;
      // (render/skin-gate.js model: `{ key, front, back }` or null)
      this._skinM = /** @type {SkinModel | null} */ ((gate && gate(this.info, (back) => (typeof a?.spineEntry === 'function' ? a.spineEntry(id, { back }) : null))) || null);
    }
    return this._skinM;
  }

  /**
   * 2026-11-17: the skin key this view is drawn in (skins.json; a summon's own skin key), or null for the default model —
   * the effect layer reads that skin's model points and effect / projectile replacements by it (render/fxgame.js skinOf;
   * docs/rules/render.md 「스킨 모델 소재」).
   */
  get skinKey() { return this._skinModel()?.key ?? null; }

  /** The Spine entry of a side of the model this view draws (its skin's, else the manifest's). @param {boolean} back @param {boolean} [down] @returns {ViewEntry | null | undefined} */
  _entryFor(back, down = false) {
    const sk = this._skinModel();
    if (sk) return back && sk.back ? sk.back : down && sk.down ? sk.down : sk.front;
    const a = this.ctx.assets, id = this.info.spine || this.info.defId;
    return a && typeof a.spineEntry === 'function' && id ? a.spineEntry(id, down ? { back, down } : { back }) : null;
  }

  /** @param {boolean} [retry] load again even after a remembered failure (assets.js acquire `{ retry }`) */
  _loadSpine(retry = false) {
    const a = this.ctx.assets;
    if (!a || !a.spineEntry || !a.spine) return;
    const id = this.info.spine || this.info.defId;
    // Front/Back rule (research 07 §5.5 / 09 §1.2): Front facing right/down (mirrored for left), Back facing up — while
    // standing (a knocked-out operator lies with the model that has a fall: _wantsBack).
    this._syncDownMode();
    const back = this._wantsBack(), down = !back && this._wantsDown();
    const entry = id ? this._entryFor(back, down) : null;
    if (!entry || this.ctx.settings?.quality === 'low' && this.isEnemy && !this.isBoss && this.ctx.crowded?.()) return;
    this.entryBack = back;
    this.entryDown = down;
    this._acquireSpine(entry, id, retry);
  }

  /**
   * Re-resolve what this view could not draw yet (public issue #8 item 5): the picture when it has none (no avatar URL —
   * the asset manifest arrived after the view was built — or the image failed) and, at once, the Spine model when none
   * is shown and none is loading (no manifest entry then, or a load that failed / timed out). render/app.js calls it for
   * every view when a manifest arrives (assets.js onChange) and when the tab is shown again. A load still in flight that
   * began while the tab was hidden gets SPINE_STUCK_MS from now (the tab visible) to finish, then `update` starts it again
   * (GitHub #68). Nothing to do otherwise.
   */
  retryAssets() {
    if (this.destroyed) return;
    if (!this._pic || this._pic.state === 'none') this._loadPicture();
    if (this.actor) return;
    if (!this._spineBusy) { this._retryAt = 0; this._loadSpine(true); return; }
    if (this._spineHidden && !this._stuckAt && !globalThis.document?.hidden) this._stuckAt = nowMs() + SPINE_STUCK_MS;
  }

  /**
   * Load `entry` and show it. Every acquire is paired with exactly one release: a superseded / failed / post-destroy
   * load releases its own entry; the displayed model's entry (`_actorEntry`) is released when that model is replaced or
   * destroyed. A model that fails to load falls back to the entry's `fallback` (an optional local-client model,
   * assets.js spineEntry: DESIGN §13) when it names one; otherwise the view keeps its fallback diamond and — while no
   * model is shown — loads again after SPINE_RETRY_MS (a timed-out or failed download used to stay a diamond for good).
   * @param {ViewEntry} entry @param {string} id @param {boolean} [retry]
   */
  _acquireSpine(entry, id, retry = false) {
    const a = this.ctx.assets;
    this.entry = entry;
    const req = this._spineReq = (this._spineReq || 0) + 1;
    this._spineBusy = true;
    this._spineHidden = !!globalThis.document?.hidden;
    this._stuckAt = 0;
    a.spine.acquire(entry, retry ? { retry: true } : undefined).then((data) => {
      if (req === this._spineReq) { this._spineBusy = false; this._stuckAt = 0; }
      if (this.destroyed || req !== this._spineReq) { this._releaseEntry(entry); return; }
      this._spineTries = 0;
      this._retryAt = 0;
      /** @type {SpineActor | null} */
      let actor = null;
      try {
        actor = new SpineActor(data, entry);
        actor.setSkillIndex(this.info.skillIndex);
        actor.stepCast = isStepCast(this.info.spine || this.info.defId, this.info.skillIndex);
        actor.setRunMode(this.moveFast);
        // enemies play their attack clip once per attack, then walk on (GitHub #58: the sim stands them for that clip)
        actor.clipPerAttack = this.enemyModel;
        actor.fortressClips = FORTRESS_CLIPS[id] || null;
        actor.realBorn = !!a.realBorn?.(id);
        // the facing its facing-down clips go by (render/spine.js _facesDown): the deploy direction, the facing now (`face`
        // turns as an attack starts, before the swing picks its clip — render/app.js faceEvent)
        if (!this.enemyModel) actor.downs = () => ({ deploy: this.dir === 'DOWN', face: this.face?.dir4 === 'DOWN' });
        // its clip events go to the audio (render/app.js ctx.spineEvent); `null` first = this unit now has a model that
        // reports them (the audio drops its stand-in for it)
        if (this.ctx.spineEvent) {
          const uid = this.info.id;
          actor.onEvent = (name, value) => { if (!this.destroyed && actor === this.actor) this.ctx.spineEvent(uid, name, value); };
          this.ctx.spineEvent(uid, null);
        }
      } catch (err) {
        console.warn('[render] spine build failed', id, /** @type {{ message?: unknown } | null} */ (err)?.message || err);
        this._releaseEntry(entry);
        return;
      }
      // a Front ⇄ Back swap (setDir, an attack's turn — turnTo —, or knocked out / standing again: _syncModel) replaces the previous model in place:
      // no fallback diamond in between; a deploy clip it was playing goes on on the new model (an operator facing UP
      // redeployed: its Back model takes over from the Front model it lay down with)
      const swap = !!this.actor;
      // (`swap`: there is one)
      const deployed = swap && this.alive ? /** @type {SpineActor} */ (this.actor).deployElapsed() : null;
      const swung = swap && this.alive ? /** @type {SpineActor} */ (this.actor).swingElapsed?.() ?? null : null;   // and a swing it had begun
      const cut = swap && this.alive ? /** @type {SpineActor} */ (this.actor).cutUntil - /** @type {SpineActor} */ (this.actor).clock : 0;   // or one whose clip was replaced
      // local patch: deployed before its model loaded (a battle start) — shown at once, no cross-fade from the diamond;
      // update() starts its Start clip (BORN_LEAD_S)
      const late = !swap && this._bornWait >= 0 && this.alive;
      if (swap) this._dropActor();
      this.actor = actor;
      if (cut > 0) actor.cutUntil = actor.clock + cut;
      this._actorEntry = entry;
      this.baseTint = (!entry.local && ALIAS_TINT[id]) || 0xffffff;   // the web alias of a local-only model
      this.body.addChild(this.actor.spine);
      this.spineReady = true;
      this.swapT = swap || late ? 1 : 0;
      this.actor.spine.alpha = swap || late ? 1 : 0;
      // a mode the unit is already in (a model built or rebuilt after the change): its clip set, no change clip — a dead
      // one lies in the form it died in (a 替身 knocked out: the sim resets the form at once, but the Front model it lies
      // down with facing UP, §22.1, is built a frame later; a model rebuilt while it is down)
      const f = this._formSpec() || (this.alive ? null : this._dieForm);
      if (f) this.actor.setForm(f.roles);
      const skins = SKIN_FORMS[id];
      if (skins && this.form) this.actor.setSkin(skins[this.form] ?? null);
      // replay current state (a dead model resumes its Die clip where it would be — a knocked-down one holds its end)
      if (!this.alive && this._formSpec()?.stands) this.actor.stand(/** @type {FormMode} */ (this._formSpec()).roles);
      else if (!this.alive) {
        const d = this._actorDie();
        const at = Math.min(d, this.dieT * (this.ctx.animRate?.() || 1));
        if (at > 0) this.actor.update(at);
      } else {
        if (this.flags & UF.SKILL) this.actor.setSkill(true, this._skillVariant);
        if (this.enemyModel) this.actor.setWalkScale(this.walkScale);
        this.actor.setBase(this._baseFromAnim(), this._stunPose());
        if (deployed != null) { this.actor.deploy(this._deployKey); if (deployed > 0) this.actor.update(deployed); }
        else if (this._chan) this._playChannel(this._chan);
        else if (swung) {
          this.actor.combatHit = !!swung.combat;
          if (this.actor.swing(/** @type {number} */ (swung.windup), swung.alt, swung.first, swung.signal, swung.scale, swung.clip, swung.from) && swung.elapsed > 0) this.actor.update(swung.elapsed);   // (a swing has its windup)
        }
        // a stealth-driven form (STEALTH_FORMS): the pose of the clip set in force now, even under a frozen stun
        if (STEALTH_FORMS[id]) this.actor.syncFormPose();
        // 规程's battle bench (opts.still): its idle clip's first frame, held
        if (this._still) this.actor.standStill();
      }
    }, () => {
      if (req === this._spineReq) { this._spineBusy = false; this._stuckAt = 0; }
      this._releaseEntry(entry);
      if (this.destroyed || req !== this._spineReq) return;
      if (entry.fallback) { this._acquireSpine(/** @type {ViewEntry} */ (entry.fallback), id, retry); return; }
      // keep the fallback diamond (or the model already shown: a failed Front ⇄ Back swap) — and try again later
      if (!this.actor && this._spineTries < SPINE_RETRY_MS.length) this._retryAt = nowMs() + SPINE_RETRY_MS[this._spineTries++];
    });
  }

  /** The mode the model draws now (FORMS, a token mode), or none. @returns {FormMode | null | undefined} */
  _formSpec() {
    const f = this.form ? FORMS[this.info.spine || this.info.defId]?.[this.form] || this._tmodeSpec(this.form) || this._waitSpec(this.form) : null;
    // a form drawn per picked skill (结城理's personas): the equipped skill's, else the first
    // (the cast: tsc without strictNullChecks does not narrow `f` by `bySkill`)
    return f?.bySkill ? f.bySkill[/** @type {number} */ (this.info.skillIndex) | 0] || f.bySkill[0] : /** @type {FormMode | null | undefined} */ (f);
  }

  /**
   * 2026-11-12: whether this model draws form `k` itself (FORMS / SKIN_FORMS of its skeleton; null: back from one of them) —
   * fxgame.js then draws no stand-in puff for the mode switch (docs/rules/fx.md 「규정 특수 적 항목·호위」).
   * @param {string | null | undefined} k
   */
  knowsForm(k) {
    const id = this.info.spine || this.info.defId;
    return k == null ? !!(FORMS[id] || SKIN_FORMS[id] || this._waitForms()) : !!(FORMS[id]?.[k] || SKIN_FORMS[id]?.[k] || this._waitSpec(k));
  }

  /** The forms a fallen summon of this model waits in (waitForms), or null: the manifest's, read once it is there. */
  _waitForms() {
    if (this._waitSet === undefined) {
      const anims = this.enemyModel ? {} : this._entryFor(false)?.anims;
      if (!anims) return null;
      /** @type {ReturnType<typeof waitForms>} */
      this._waitSet = waitForms(anims);
    }
    return this._waitSet;
  }

  /** The waiting form `k` of this model (waitForms), or null. @param {string} k @returns {FormMode | null} */
  _waitSpec(k) { return this._waitForms()?.[k] || null; }

  /**
   * The unit changed mode (the `form` of a sim fx — shared/protocol.js fxForm; `fx` = that fx's extra): the mode's clip
   * set (FORMS) after its change clip, and its closing clip (`end`, landing in the `next` form's clips) timed to end
   * `fx.dur` game s later — the unit is still in this mode while it plays (an ember can be beaten in its last second),
   * so this mode's death clip stays until the next mode's fx; null goes back to the manifest clips (through the old
   * mode's `leave` clip when it has one: a 替身's 本体 coming back); a kind this skeleton has no clip set for (an arts
   * barrier, a broken charge …) changes nothing. Kept for a model built later.
   * @param {unknown} kind @param {{ dur?: unknown, late?: unknown, cut?: unknown, [key: string]: unknown } | null} [fx]
   */
  setForm(kind, fx = null) {
    const k = typeof kind === 'string' ? kind : null;
    if (k === this.form) return;
    const id = this.info.spine || this.info.defId;
    if (k && !FORMS[id]?.[k] && !SKIN_FORMS[id]?.[k] && !this._tmodeSet?.[k] && !this._waitSpec(k)) return;
    const prev = this._formSpec();
    this.form = k;
    this.info.form = k;
    const lr = formFace(this, this.visFacing);
    if (lr !== this.visFacing) { this.visFacing = lr; if (this.imp) this.imp.dirty = true; }
    const f = this._formSpec();
    // `stands`: a form the unit is in off the fight: no fade while it lasts, the fade when it ends without a return
    if (!this.alive && f?.stands) { this.dying = 0; this.remove = false; this.alpha = 1; this.shadowKept = true; }
    else if (!this.alive && prev?.stands) {
      // it leaves for good from the mode it waited in (a rally point killed there with its owner): that mode's dead state
      this.shadowKept = false;
      this.dieT = 0;
      this.deadLook = this._deadLook();
      if (!this.deadLook) { this.dying = DIE_FADE_TAIL; this.dieDur = DIE_FADE_TAIL; }
      else {
        this._dieForm = prev;   // (a model built while it goes: its death clip)
        this._dieIn(this.deadLook);
        return;
      }
    }
    if (!this.actor) return;
    if (!this.alive && f?.stands) { this.actor.stand(f.roles, !fx ? null : f.mix ? f.mix[this._dieFrom ?? ''] ?? null : f.change || null); return; }
    if (SKIN_FORMS[id]) this.actor.setSkin(SKIN_FORMS[id][/** @type {string} */ (k)] ?? null);   // (null: no skin of that name)
    const dur = /** @type {number} */ (fx && Number(fx.dur));   // (no fx: null, never > 0)
    let next = f && f.next ? FORMS[this.info.spine || this.info.defId]?.[f.next]?.roles || null : null;
    if (next && typeof /** @type {FormMode} */ (f).roles.die === 'string') next = { ...next, die: /** @type {FormMode} */ (f).roles.die };   // (`next` came from `f`)
    // an fx handed out late (render/app.js: a stall, a hidden tab) skips a change clip that would already have ended
    // (and, of clips in a row, the ones that would have ended: 归溟幽灵鲨's Die of Die → Start_B)
    const late = fx && Number(fx.late) > 0 ? Number(fx.late) : 0;
    /** @param {string | readonly string[] | null | undefined} c @returns {string | readonly string[] | null} */
    const unlate = (c) => {
      if (!c || !(late > 0)) return c || null;
      // (`this.actor` is set: checked above)
      const born = f?.born ? /** @type {SpineActor} */ (this.actor).bornRate(c) : 1;
      if (!Array.isArray(c)) return late >= (/** @type {SpineActor} */ (this.actor).dur?.(c) ?? Infinity) / born ? null : c;
      let t = 0;
      const rest = c.filter((n) => { const d = /** @type {SpineActor} */ (this.actor).has?.(n) ? /** @type {SpineActor} */ (this.actor).dur?.(n) ?? Infinity : 0; t += d; return t > late; });
      return rest.length ? rest : null;
    };
    const change = f ? unlate(f.change) : null;
    if (f) this.actor.setForm(f.roles, change, f.end && dur > 0 ? { clip: f.end, in: dur, roles: next, len: f.endLen } : null, !!f.hold, !!f.castOver, !!f.born);
    // (`cut`: the form ended by something that plays its own clip — 雪猎's reload cut by an attack: no `leave` clip)
    else if (prev) this.actor.setForm(null, prev.leave && !fx?.cut ? unlate(prev.leave) : null);
  }

  /**
   * 2026-11-14 (official client: the token prefab's modes, docs/rules/render.md 「Spine 클립 커버리지」): a summon's prefab mode
   * drawn as a form — the manifest's `tmodes` (data/assets.json, tools/assets/anim-keys.mjs tokenKeyRoles). 缪尔赛思's 流形
   * rests in its Default mode (Idle_1) until it copies (sim fx 'copy' `mode` Melee / Range, `by` her: SwitchToMelee /
   * SwitchToRange play Change_A / Change_B, then the A_* / B_* set); a split copy (fx 'split', `quiet`) is born in its
   * origin's mode on that mode's own birth clip (B_Start); while her S2 / S3 runs the mode is `<mode>_S<n>` where the
   * prefab has one (Range_S2 attacks on B_Attack_2: mlyss_wtrman_switch_range / _melee switch to it while she holds the
   * skill's buff, at once — no clip). Returns whether this model has that mode.
   * @param {string} mode @param {{ quiet?: boolean, by?: UnitView|null }} [o]
   */
  setTokenMode(mode, { quiet = false, by = null } = {}) {
    if (this._tmodeSet === undefined) {
      const id = this.info.spine || this.info.defId;
      const tm = id ? this._entryFor(false)?.anims?.tmodes : null;
      this._tmodeSet = /** @type {Record<string, TokenMode> | null} */ (tm && typeof tm === 'object' ? tm : null);
    }
    if (!this._tmodeSet?.[mode]) return false;
    /** @type {string} */
    this._tmode = mode;
    this._tby = by;
    this._tmodeSwitch(this._tmodeKind(), !quiet);
    return true;
  }

  /** The mode the summon draws now: its copy's, or `<mode>_S<n>` while its owner's skill n runs and the prefab has it. */
  _tmodeKind() {
    const o = this._tby;
    const n = o && !o.destroyed && o.alive && (o.flags & UF.SKILL) ? (Number.isInteger(o.info?.skillIndex) ? /** @type {number} */ (o.info.skillIndex) : 0) + 1 : 0;
    if (n !== this._tmodeN || this._tmodeAt !== this._tmode) {   // (a name built only when the owner's skill changes)
      /** @type {number} */
      this._tmodeN = n;
      /** @type {string} */
      this._tmodeAt = this._tmode;
      const sk = n ? `${this._tmode}_S${n}` : null;
      /** @type {string} */
      this._tmodeNow = sk && this._tmodeSet?.[sk] ? sk : this._tmode;
    }
    return /** @type {string} */ (this._tmodeNow);
  }

  /** Into token mode `k`: through its change clip (`loud`), else at once — a deploy still playing restarts on its birth clip. @param {string | null} k @param {boolean} loud */
  _tmodeSwitch(k, loud) {
    if (k === this.form) return;
    this._tmodeQuiet = !loud;
    try { this.setForm(k); } finally { this._tmodeQuiet = false; }
    if (!loud && this.alive && this.actor?.mode === 'deploy') this.actor.deploy(this._deployKey);
  }

  /** The FORMS-shaped spec of token mode `k` (setTokenMode), or null. @param {string} k @returns {FormMode | null} */
  _tmodeSpec(k) {
    const t = this._tmodeSet?.[k];
    if (!t) return null;
    let s = TMODE_SPECS.get(t);
    if (!s) TMODE_SPECS.set(t, s = { loud: Object.freeze({ change: t.change || null, roles: t.roles }), quiet: Object.freeze({ change: null, roles: t.roles }) });
    return this._tmodeQuiet ? s.quiet : s.loud;
  }

  // ---- HUD -------------------------------------------------------------------------------------------------

  _buildHud() {
    const P = this.P, h = this.hud;
    this.hpBg = bar(P, h, COLORS.hpBack, 0.85);
    this.hpGhost = bar(P, h, COLORS.hpGhost, 0.9);
    this.hpFill = bar(P, h, this.isEnemy ? (this.isBoss ? COLORS.hpBoss : COLORS.hpEnemy) : COLORS.hpAlly);
    this.spBg = bar(P, h, COLORS.hpBack, 0.85);
    this.spFill = bar(P, h, COLORS.sp);
    this.spGlow = new P.Sprite(fxAtlas().tex.glow);
    this.spGlow.anchor.set(0.5);
    this.spGlow.tint = COLORS.spReady;
    this.spGlow.blendMode = P.BLEND_MODES.ADD;
    h.addChild(this.spGlow);
    // nothing shows until the first HUD update decides (a culled or prep view never draws bars)
    for (const b of [this.hpBg, this.hpGhost, this.hpFill, this.spBg, this.spFill, this.spGlow]) b.visible = false;
    // local patch: official bars (hud-bars.js) — allies, enemies, bosses and the 卫戍协议 giant bosses
    const rec = this.enemyHud && this.ctx.lookupDef ? this.ctx.lookupDef(this.info) : null;
    const giant = this.isEnemy ? giantBossOf(rec) : null;
    if (giant) this.fullHpBar = true;   // the giant boss panel is no HUD slider: it stands from the start
    // (the two take different update arguments: enemyHud picks the call, _updateHud)
    /** @type {AllyBars | EnemyBars} */
    this.lpBars = (!this.enemyHud ? new AllyBars(P, h) : new EnemyBars(P, h, giant ? 'giant' : this.isBoss || rec?.rank === 'BOSS' ? 'boss' : 'normal', giant, !this.isEnemy));
    this.lpMark = !this.enemyHud ? new SkillMark(P, h) : null; // the official stored-charge mark (b.snap `charge`)
    // (`hudAnchor`: _applyPlace set it before, from the constructor)
    this.lpBars.anchor = /** @type {number} */ (this.hudAnchor);
    if (this.lpMark) this.lpMark.anchor = /** @type {number} */ (this.hudAnchor);
    this.ammo = null;
    /** @type {readonly number[] | null} */
    this.hunt = null;
    /** @type {HunterBar | null} */
    this.lpHunter = null;
    this.charge = 0;
    this.overload = false;
    this.overloaded = false;
    this.barrier = 0;
    this.chip = null;
    // operators only: summon tokens have no tier (hand and field alike) — local patch (maintainer request 2026-10-08): a prep
    // summon wears its owner's chip (app.js pieceInfo `chip`; official: same level chip as the operator)
    // (`opts.chip: false`: none at all — 规程's battle bench, app.js setBattleBench: the official battle shows the waiting
    // pieces bare)
    if (!this.isEnemy && (!this.isToken || this.info.chip) && this.info.kind !== 'device' && !this._noChip) {
      this.chip = new P.Sprite(tierChip(this.tier, this.golden));
      this._chipTex = this.chip.texture; // local patch: the drawn chip, when the official one is not installed (hud-bars.js)
      this.chip.anchor.set(0.5);
      h.addChild(this.chip);
    }
    /** @type {PIXI.Sprite[]} */
    this.icons = [];
    for (let i = 0; i < 4; i++) {
      const s = new P.Sprite(P.Texture.EMPTY);
      s.anchor.set(0.5);
      s.visible = false;
      h.addChild(s);
      this.icons.push(s);
    }
    this.blockIcon = new P.Sprite(statusTexture('blocked'));
    this.blockIcon.anchor.set(0.5);
    this.blockIcon.visible = false;
    this.ctx.layers.groundFx.addChild(this.blockIcon);
    this.countText = null;
    this.countPlate = null; // the official token_cnt_bg under the count (setCount)
    /** @type {PIXI.Sprite[]} */
    this.itemPips = [];
  }

  /**
   * Show a stack count (token stacks in the hand): the official `shop_hud` token_cnt — "X{n}" (a Latin X) in
   * NotoSansHans-Medium (Noto Sans SC 500), white, on its token_cnt_bg plate (hud-bars.js PREP_TOKEN); without the
   * plate's art, outlined at the piece's lower right (docs/rules/ui.md 「HUD 숫자 글꼴」). One Text per stack, rasterised
   * only when the count or the plate changes.
   * @param {number} n
   */
  setCount(n) {
    const P = this.P;
    if (!(n > 1)) {
      if (this.countText) this.countText.visible = false;
      if (this.countPlate) this.countPlate.visible = false;
      return;
    }
    if (!this.countText) {
      this.countPlate = new P.Sprite(P.Texture.EMPTY);
      this.countPlate.anchor.set(0.5);
      this.countPlate.visible = false;
      this.countText = new P.Text('', { ...COUNT_STYLE, ...COUNT_OUTLINE });
      this.countText.anchor.set(0.5);
      this._countOnPlate = false;
      this.hud.addChild(this.countPlate, this.countText);
      _countTexts.add(this.countText);
    }
    const text = `X${n}`;
    if (this.countText.text !== text) this.countText.text = text;
    this.countText.visible = true;
  }

  /** Equipped item pips (prep): list of item icon URLs. */
  /** local patch (LOCAL-PATCH.md 「전투 화면 UI」): the equipped items' golden flags and the operator's equipment slots
   *  (2 unless its record says more — 规程's “暴躁铁皮” 4 / 6), for the official prep equip bar (hud-bars.js).
   * @param {unknown} gold @param {number} [slots] */
  setEquip(gold, slots = 2) { this._equip = Array.isArray(gold) ? gold.map(Boolean) : []; this._equipSlots = Number.isInteger(slots) && slots > 0 ? slots : 2; }

  /** @param {unknown} urls */
  setItems(urls) {
    const P = this.P;
    const list = Array.isArray(urls) ? urls.slice(0, 2) : [];
    while (/** @type {PIXI.Sprite[]} */ (this.itemPips).length > list.length) /** @type {PIXI.Sprite[]} */ (this.itemPips).pop().destroy();
    list.forEach((u, i) => {
      let s = /** @type {PIXI.Sprite[]} */ (this.itemPips)[i];
      if (!s) { s = new P.Sprite(P.Texture.EMPTY); s.anchor.set(0.5); this.hud.addChild(s); /** @type {PIXI.Sprite[]} */ (this.itemPips)[i] = s; }
      if (s._url === u) return;
      s._url = u;
      const a = this.ctx.assets;
      s.texture = itemTexture(u || 'none', null, 0x4ed8af);
      if (u && a?.image) a.image(u).then((img) => { if (!s.destroyed && s._url === u) s.texture = itemTexture(u, img, 0x4ed8af); }, () => {});
    });
  }

  // ---- state input ---------------------------------------------------------------------------------------

  /** The resting state. A control state is the sim's word (ANIM.STUN), not the flags': they are on while a born state or a protected cast still plays its clip. */
  _baseFromAnim() {
    if (this.anim === ANIM.STUN) return 'stun';
    if (this.anim === ANIM.MOVE) return 'move';
    return 'idle';
  }

  /**
   * Which control state the unit shows (SpineActor._enterStun; docs/rules/render.md 「아군 기절 모션」), in the order the
   * client's states take over from each other: an ally's sleep, its stun, a freeze; an enemy's levitation, its stun or sleep
   * (null: its Stun clip, else the clip stops), a freeze. Null also while it is in none (_baseFromAnim).
   * @returns {'fall' | 'hold' | 'doze' | 'idle' | null}
   */
  _stunPose() {
    if (this.anim !== ANIM.STUN) return null;
    const f = this.flags;
    if (this.enemyModel && this.statuses.has('levitate')) return 'idle';
    if (!this.enemyModel && f & UF.SLEEP) return 'doze';
    if (f & (UF.STUNNED | UF.SLEEP)) return this.enemyModel ? null : 'fall';
    return f & UF.FROZEN ? 'hold' : null;
  }

  /**
   * 深水区: tint the part of a sunk body under the water (DEEP_WATER — the client's Skeleton-AlphaSplit-Water pixel shader)
   * with a screen-space filter on `body` (Spine model, impostor or fallback alike), on only while there is water above
   * its feet. The line is the point `waterLineAbove(depth)` up from the feet, projected like every other height.
   * @param {Camera} cam @param {number} bx
   */
  _updateWater(cam, bx) {
    const P = this.ctx.P;
    const up = this.enemyModel && this.z < -1e-3 ? waterLineAbove(-this.z) : 0;
    const layer = this.root.parent;
    if (!(up > 0) || !P?.Filter || !layer) {
      if (this.body.filters) this.body.filters = null;
      return;
    }
    let f = this._waterFilter;
    if (!f) {
      const tint = DEEP_WATER.tint;
      f = this._waterFilter = new P.Filter(undefined, WATER_FRAG, { uLine: 0, uBand: 0, uTint: new Float32Array(tint) });
      f.resolution = this.ctx.renderer?.resolution || 1;
    }
    const line = cam.project(this.x, this.y, this.z + up, WATER_LINE_P);
    const band = cam.project(this.x, this.y, this.z + Math.max(0, up - DEEP_WATER.band), WATER_BAND_P);
    // the filter reads global (stage) coordinates; the projection is the units layer's own
    f.uniforms.uLine = layer.toGlobal({ x: bx, y: line.y }).y;
    f.uniforms.uBand = layer.toGlobal({ x: bx, y: band.y }).y;
    if (this.body.filters?.[0] !== f) this.body.filters = [f];
  }

  /** Apply an interpolated sample (render/interp.js); `t` = the render clock's game time (ring countdowns). @param {UnitSample | null | undefined} s @param {number} t */
  sync(s, t) {
    if (!s) return;
    if (Number.isFinite(t)) this.gameT = t;
    // the element gauge shown (b.snap `elem`): element, fill 0..1, cooldown end (game s) and length
    this.el = typeof s.el === 'string' ? s.el : null;
    this.elFill = this.el ? s.elFill || 0 : 0; this.elUntil = this.el ? s.elUntil || 0 : 0; this.elDur = this.el ? s.elDur || 0 : 0;
    this.followSample(s, t);
    this.flying = !!(s.flags & UF.FLYING) || this.info.motion === 'FLY';
    this.liftoff = !!(s.flags & UF.LIFTOFF);
    // enemies keep to the road plane: ground enemies only ever walk low tiles (a rounding step onto a block edge must not
    // pop them up), and a flyer hovers its height (_ownHeight) above the road whatever tile it crosses — the official lift is one
    // constant over the route (docs/research/12), so a block under it is no step (GitHub #277: a flyer passing over one
    // high-ground / forbidden block rose and dropped like stairs). Its shadow still lies on the tile top under it.
    // While sliding, the floor is read under the view's own (mid-flight) position, not the destination's.
    const floor = this.slide ? groundZ(this.ctx, this.x, this.y) : groundZ(this.ctx, s.x, s.y);
    // 深水区 (deepSink): a ground enemy on deep water sinks — its body, HP bar and the effects on it go down, its shadow
    // fades out (update, DEEP_SHADOW_FADE); a body that dies there stays down (the client moves it back only while it lives)
    if (this.alive) this.sink = this.slide ? deepSink(this.ctx, this.info, this.flying || this.liftoff, this.x, this.y)
      : deepSink(this.ctx, this.info, this.flying || this.liftoff, s.x, s.y);
    const gz = !this.enemyModel ? floor : this.sink ? -this.sink : 0;
    if (this.zTarget == null) {
      this.z = gz;
      // a flyer lifted onto its high-ground root tile as it starts (the record's `tileLift`, docs/rules/render.md 「적 몸의 높이」;
      // the sim made it walk on any other tile): its body at its prefab height above that tile's top from its first frame
      if (this.tileLift && this.flying) { this.tileZ = floor; this.hover = this._ownHeight(); }
    }
    this.zTarget = gz;
    this.shadowZTarget = !this.enemyModel ? null : this.flying ? floor : this.sink || this.z < 0 ? 0 : null;
    if (this.shadowZTarget == null) this.shadowZ = null;
    else if (this.shadowZ == null) this.shadowZ = this.z;
    if (s.maxHp > 0) this.maxHp = s.maxHp;
    const hp = clamp(s.hp, 0, this.maxHp);
    if (hp < this.hp - 0.5 && this.isBoss) this.shake = 0.25;
    if (hp < this.hp - 0.5 && /** @type {{ hit?: () => void } | undefined} */ (this.lpBars)?.hit) /** @type {EnemyBars} */ (this.lpBars).hit(); // local patch: a giant boss's hit flash
    this.hp = hp;
    this.sp = s.sp; this.spMax = s.spMax;
    this.ammo = s.ammo || null; // local patch: official bullet bar (b.snap `ammo`)
    this.charge = s.charge || 0; // an AUTO charge skill's stored charges (b.snap `charge`, hud-bars.js SkillMark)
    this.overload = !!s.ovl; // a running 过载 skill (b.snap `ovl`, hud-bars.js overloadBar)
    this.overloaded = s.ovl === 2; // … that has overloaded
    this.barrier = Number(s.shield) > 0 ? Number(s.shield) : 0; // the barrier on the HP bar (b.snap `shield`, hud-bars.js shieldedBar)
    this.bsp = s.bsp || null;   // local patch: a boss's official SP (b.snap `bsp`)
    this.hunt = s.hunt || null; // a 猎手's rounds (b.snap `hunt`, hud-bars.js HunterBar)
    // the speed its walk clip is asked for (b.snap `walk`: its move speed buffs and slows — the client's Enemy.PlayMoveAnim)
    this.walkScale = s.walk ?? 1;
    if (this.enemyModel && this.actor) this.actor.setWalkScale(this.walkScale);
    const prevFlags = this.flags;
    this.flags = s.flags | 0;
    this.anim = s.anim | 0;
    // a stealth-driven form (STEALTH_FORMS: 假想敌：骨刺) follows this snapshot's stealth bit at once — before a DIE in the
    // same snapshot, so it dies in the form it had
    const stealthForm = this.isEnemy && this.alive ? STEALTH_FORMS[this.info.spine || this.info.defId] : null;
    if (stealthForm) {
      const form = this.flags & UF.STEALTH ? null : stealthForm;
      if (form !== this.form) {
        this.setForm(form);
        this.actor?.syncFormPose();
        if (this.imp) this.imp.dirty = true;
      }
    }
    // its walk turns its body too (Enemy._MoveByCursor: FaceTo its next direction while the next checkpoint is over 0.25
    // tiles away → OnFaceChanged); the view knows only the walk's velocity (shared/faceTurn.js WALK_WAY_SQ / WALK_LR_MIN, as
    // the sim's walk.js walkFace)
    if (this.enemyModel && s.vx * s.vx + s.vy * s.vy > WALK_WAY_SQ) this.moveWay = faceWay(s.vx, s.vy);
    if (this.enemyModel && !this.ownFace && !this.slide?.face && !(this.hauled > 0) && Math.abs(s.vx) > WALK_LR_MIN) this.visFacing = s.vx < 0 ? -1 : 1;
    // an operator on a kit's flight (snapshot anim MOVE: 予愿安洁莉娜 S3, whose flight `_faceToMoveDirection`) faces its
    // travel, and its own direction again once it stands
    else if (!this.enemyModel && (s.anim | 0) === ANIM.MOVE && Math.abs(s.vx) > 0.08) this.visFacing = s.vx < 0 ? -1 : 1;
    else if (!this.enemyModel && (this.anim | 0) === ANIM.MOVE && (s.anim | 0) !== ANIM.MOVE) this.visFacing = this.face ? this.face.lr : this.facing;
    if ((prevFlags ^ this.flags) & UF.SKILL) this.setSkill(!!(this.flags & UF.SKILL));
    if (this.anim === ANIM.DIE && this.alive) this.die();
    const pose = this._stunPose();
    // an operator's stun lies down on its Front model's Die clip and stands up on its Back model again (_wantsBack) once
    // no control state is left: a freeze that outlives the stun holds it down (IdleState turns it back to its direction)
    const lies = pose === 'fall' || (this.lies && pose !== null);
    if (lies !== this.lies) { this.lies = lies; this._modelDirty = true; }
    if (this.actor && this.alive) this.actor.setBase(this._baseFromAnim(), pose);
  }

  /** @param {number} x @param {number} y @param {number} [z] */
  setWorld(x, y, z = 0) { this.x = x; this.y = y; this.z = z; }

  /**
   * The sampled position: the view's — unless a push / pull slide owns it (slideTo), which only anchors where it eases
   * to on it, from the snapshot that carries the destination on (`at`; before that the sample is still sliding or
   * snapping there). sync() starts with it; a dying view gets nothing else (syncView: the DIE window of the snapshots),
   * so a unit killed on the step of its push still lands where the sim put the body (Grok's review of fb7-render).
   * @param {{ x: number, y: number }} s @param {number} t
   */
  followSample(s, t) {
    if (this.glideS) { this.glideS.lx = s.x; this.glideS.ly = s.y; return; }
    const sl = this.slide;
    if (!sl) { this.x = s.x; this.y = s.y; }
    else if (!(t < sl.at)) { sl.lx = s.x; sl.ly = s.y; sl.live = true; }
  }

  /**
   * Slide to a displacement's destination (推拉, the `displace` fx at (x, y)) instead of appearing there: `opts.dur` = the
   * fx's 失衡 time in game seconds (real seconds = dur / ctx.animRate), else the DISPLACE_SLIDE·√D fallback.
   * `at` (game s): the time of the snapshot that carries the destination — render/app.js starts the slide as soon as the
   * interpolator shows the interval before it, and until the render clock reaches `at` the view holds where it stood
   * (the sample in between is a lerp or a snap towards the destination). From then on it eases from there into the
   * sampled position — the destination, and the walk the enemy resumes from it —, so it lands without a jump. Without
   * `at` the destination counts as shown. A unit that dies on the way finishes the slide: its body lies where the push
   * put it (the sim's position); a dead one is placed there, a knocked-down one is left to setDown.
   * @param {number} x @param {number} y @param {{ friction?: number, dur?: number, face?: unknown, at?: number }} [opts]
   */
  slideTo(x, y, opts = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    // already on the way there: app.js starts the slide ahead of the event, then the event itself asks again
    if (this.slide && this.slide.x1 === x && this.slide.y1 === y) return;
    if (this.down) { this.slide = null; return; }
    const dx = x - this.x, dy = y - this.y;
    const D = Math.hypot(dx, dy);
    if (!this.alive || !(D > 0.05)) { this.x = x; this.y = y; this.slide = null; return; }
    const f = Number.isFinite(opts.friction) && /** @type {number} */ (opts.friction) > 0 ? /** @type {number} */ (opts.friction) : SLIDE_FRICTION;
    // the sim's 失衡 time (game s) at the playback rate; a slippery tile (f < 1) slides longer
    const rate = this.ctx.animRate?.() || 1;
    const T = Math.max(0.05, (/** @type {number} */ (opts.dur) > 0 ? /** @type {number} */ (opts.dur) / rate : clamp(DISPLACE_SLIDE * Math.sqrt(D), 0.12, 0.45)) / f);
    // v0 = 2D/T and a = v0/T run the distance in exactly T with the velocity reaching 0 there, integrated in update().
    // The slide owns an enemy's facing until it lands (the snapshot's vx points back down the route it resumes):
    // `face` 'push' — it faces the pusher, against its travel (client `Enemy.KnockBack` → `FaceTo(-direction)`; a push
    // with no left / right part leaves it as it was), 'keep' — a pull leaves it as it was (client `DragTowardSource`,
    // hook pulls); none (a raw displacement) — it faces its travel. battle/displacement.js push / pull.
    const face = opts.face === 'push' || opts.face === 'keep' ? opts.face : null;
    if (this.enemyModel && face === 'push') { if (Math.abs(dx) > 1e-3) this.visFacing = dx < 0 ? 1 : -1; }
    else if (this.enemyModel && !face && !this.ownFace) this.visFacing = dx < 0 ? -1 : 1;
    const v0 = 2 * D / T;
    const at = Number.isFinite(opts.at) ? /** @type {number} */ (opts.at) : -Infinity;
    this.slide = {
      x1: x, y1: y, sx: this.x, sy: this.y, ux: dx / D, uy: dy / D, D, done: 0, v: v0, a: v0 / T, t: 0, dur: T,
      at, live: at === -Infinity, lx: x, ly: y, ox: 0, oy: 0, run: false, wait: 0, face,
    };
  }

  /**
   * 予愿安洁莉娜 S2's 吟唱 (the 'dash' fx with `chant`, server kit op-aglna2.js): her model rides the sweep — the client
   * carries it on projectile_chr_aglna2_s2_fly (follower `_restoreOnEnd` 1) — from her tile to (tx, ty) in `travel` game s,
   * stays there and is back on her tile as the `chant` game s end; her tile and the sim's position never move (PRTS 备注
   * "期间模型向前方移动（不改变所在地块及中心坐标）"). Clips: Skill_2_Takeoff_Begin / _Loop / _End over the 吟唱 (the
   * skill's ChantBeforeSkill `_animation`; the End clip — her take-off upward — as she reaches the end), then back home
   * as it ends (shared/aglnaGlide.js aglGlideBack) on Skill_2_Begin (`_afterEndAnim`, SpineActor.chant). She glides low and rises
   * to her airborne height once home (aglna2_s_2[chant_end], `_buffOnAfterEndAnim`: her `lift` S2 start step, counted from
   * the glide's end — _liftTween). [ASSUMED: constant speed (the movement's speed curve ≈0.95–1.13 not modelled).]
   * @param {number} tx
   * @param {number} ty
   * @param {{ travel?: number, chant?: number }} [o]
   */
  glide(tx, ty, { travel, chant } = {}) {
    if (!Number.isFinite(tx) || !Number.isFinite(ty) || !(/** @type {number} */ (chant) > 0) || !this.alive || this.down) return;
    const g = this.glideS;
    const lx = g ? g.lx : this.x, ly = g ? g.ly : this.y;
    this.slide = null;
    const fly = Math.max(1e-3, Number(travel) || 0), back = aglGlideBack(fly, /** @type {number} */ (chant));
    this.glideS = { lx, ly, dx: tx - lx, dy: ty - ly, t: 0, travel: fly, back };
    if (this.actor && this.spineReady) {
      this.actor.chant({ begin: 'Skill_2_Takeoff_Begin', loop: 'Skill_2_Takeoff_Loop', end: 'Skill_2_Takeoff_End', endAt: fly, total: back, after: 'Skill_2_Begin' });
    }
  }

  /**
   * A clocked `lift` (LiftHeight `start` / `end`: an operator whose charpack moves her model at each skill's start and end)
   * moves `hover` itself while she lives: on its own clock from the cue — deployment (`born`), a skill's start (also one
   * already on as she is deployed: 予愿安洁莉娜 S1, ON_DEPLOY), its end —, easing out (the client's
   * Unit.SetGraphicHolderHeightOffset: a battle tween from the current height to origin + offset, Interpolator easeOutQuad,
   * in game time; no duration = at once). The cue is the skill flag (UF.SKILL), not the sim's 起飞 flag, which follows the
   * take-off and landing clips. A skill in `chant` rises as her glide ends (glide: aglna2_s_2[chant_end] is given as the
   * chant's closing clip ends). `highSkill` (予愿安洁莉娜 S3, docs/rules/render.md 「이륙 높이」): where its 【移动】 lands her
   * (the client respawns her there and aglna2_s_3[mode] sets the height at once — `high` on high ground, else `height`)
   * and, as it ends away from the tile she started it on, no landing until she is back there (aglna2_height_ctrl[tween]
   * moves her only when her root tile is the skill's located one) [ASSUMED: the landing then runs — the respawn at home
   * is CN-only and unread]. Returns whether it did (false: the usual hover path runs).
   * @param {number} gdt game seconds since the last frame @returns {boolean}
   */
  _liftTween(gdt) {
    const row = this.flying || !this.alive ? null : this.liftRec;
    if (!row?.start || !row.end) return false;
    const on = !!(this.flags & UF.SKILL);
    const si = /** @type {number} */ (this.info.skillIndex) | 0;
    const rest = row.born?.[0] ?? 0;   // her height while no skill runs
    const mover = row.high != null && si === row.highSkill;
    const home = Math.abs(this.x - this.liftHX) < 1e-3 && Math.abs(this.y - this.liftHY) < 1e-3;
    const still = this.x === this.liftLX && this.y === this.liftLY;
    this.liftLX = this.x; this.liftLY = this.y;
    if (on !== this.liftOn) {
      const was = this.liftOn;
      const step = was === undefined ? null : was === null && !on ? row.born : (on ? row.start : row.end)[si];
      this.liftOn = on;
      const to = on ? row.start[si]?.[0] ?? this.hover : step ? step[0] : rest;
      this.liftTw = { from: this.hover, to, wait: step?.[1] ?? 0, dur: step?.[2] ?? 0, t: 0,
        chant: on && step && row.chant?.includes(si) ? 0 : -1, away: !on && !!step && mover && this.liftMoved };
      if (on) { this.liftHX = this.x; this.liftHY = this.y; this.liftMoved = false; }
    } else if (on && mover && !Number.isNaN(this.liftHX)) {
      if (!home) this.liftMoved = true;
      // landed by its 【移动】 (still on a tile, moved off her start this activation): at once, as the client's respawn
      if (this.liftMoved && still && Math.abs(this.x - Math.round(this.x)) < 1e-3 && Math.abs(this.y - Math.round(this.y)) < 1e-3) {
        this.hover = (this.zTarget ?? this.z) > RAISED_Z ? /** @type {number} */ (row.high) : row.height;
        this.liftTw = null;
        return true;
      }
    }
    const w = this.liftTw;
    if (!w) return true;   // held where the last move left it (the sim's flags come back only after the clips)
    if (w.chant === 0) { if (this.glideS) w.chant = 1; return true; }   // the chant's glide has not begun: held
    if (w.chant === 1) { if (this.glideS) return true; w.chant = -1; }   // … nor ended; the rise counts from its end
    if (w.away) { if (!(home && still)) return true; w.away = false; this.liftMoved = false; w.from = this.hover; }
    w.t += gdt;
    const k = w.t < w.wait ? 0 : w.dur > 0 ? Math.min(1, (w.t - w.wait) / w.dur) : 1;
    this.hover = w.from + (w.to - w.from) * (1 - (1 - k) * (1 - k));
    if (k >= 1) this.liftTw = null;
    return true;
  }

  /** How high this unit hovers when it flies or is airborne: its own height (_ownHeight), or its take-off height (`lift`). */
  /** @returns {number} */
  _liftHeight() {
    const h = !this.flying && this.liftoff ? this.liftRec : null;
    return h ? h.height : this._ownHeight();
  }

  /**
   * The body height of a flyer or of a unit an Enemy prefab draws: its prefab's (`prefabH`, HEIGHT_SPEED) in any motion —
   * the client's ChangeMotionMode leaves the HeightController's target alone —, plus its root tile's top when its start
   * lifted it there (`tileZ`: AdjustEnemyHeightToRootTile), else FLY_HOVER for a flyer and 0 on the ground.
   * @returns {number}
   */
  _ownHeight() {
    if (this.prefabH == null) return this.flying ? FLY_HOVER : 0;
    return this.prefabH + this.tileZ;
  }

  /**
   * An Enemy prefab's drawn height this frame (the client's Enemy.HeightController, HEIGHT_SPEED): straight towards its
   * target — `_ownHeight`, LEVITATE.raise more while levitated — at 0.1 tiles a tick, alive or dead; and the levitation
   * shake (`levShake`) from LEVITATE.delay in. @param {number} gdt game seconds since the last frame
   */
  _enemyHeight(gdt) {
    const lev = this.alive && this.statuses.has('levitate');
    this.levT = lev ? (this.levT < 0 ? 0 : this.levT + gdt) : -1;
    if (this.spineLike) this._spineLift(gdt);   // before the root moves (the client reads m_curHeight first)
    const to = this._ownHeight() + (lev ? LEVITATE.raise : 0), step = HEIGHT_SPEED * gdt;
    this.hover = Math.abs(to - this.hover) <= step ? to : this.hover + Math.sign(to - this.hover) * step;
    if (this.levT >= LEVITATE.delay) levShake(this.levT - LEVITATE.delay + (Number(this.id) || 0) * 0.37, this.levShake);
    else { this.levShake[0] = 0; this.levShake[1] = 0; }
  }

  /**
   * A SPINE_LIKE enemy's body offset from its root (`spineDY` rows back, `spineDZ` up): while it flies towards its height
   * along its model's up less its root's (`hover`), else towards 0, SPINE_LIKE.ease of the way a tick (30 a game second:
   * HEIGHT_SPEED / ease). @param {number} gdt game seconds since the last frame (1: settle at once)
   */
  _spineLift(gdt) {
    const h = this.prefabH || 0;
    const ty = this.flying ? SPINE_LIKE.cos * h : 0, tz = this.flying ? SPINE_LIKE.up * h - this.hover : 0;
    const k = gdt >= 1 ? 1 : 1 - Math.pow(1 - SPINE_LIKE.ease, (gdt * HEIGHT_SPEED) / SPINE_LIKE.ease);
    this.spineDY += (ty - this.spineDY) * k; this.spineDZ += (tz - this.spineDZ) * k;
  }

  /** @param {unknown} f */
  setFacing(f) {
    if (this.enemyModel) { this.facing = f === -1 ? -1 : 1; return; }
    // the legacy ±1 only speaks about left / right: an UP / DOWN operator keeps its direction
    if (f === -1) this.setDir('LEFT');
    else if (this.dir === 'LEFT') this.setDir('RIGHT');
  }

  /**
   * Whether this unit should show its Back model: facing UP and a Back model exists — while it stands. A dead, knocked-out
   * or stunned (`lies`) one keeps the Back model only when that skeleton has the fall clip (7 of the Back models); for the
   * others the Front model shows the fall and the held knocked-down pose (GitHub issue #25: the Back model went on with its
   * attack loop under the redeploy ring) — the client's CharacterAnimator.PlayAnimationInternal turns the unit to its other
   * face for a clip the face shown lacks (docs/rules/render.md 「쓰러진 오퍼레이터의 몸」).
   */
  _wantsBack() {
    const a = this.ctx.assets;
    const id = this.info.spine || this.info.defId;
    if (this.enemyModel || this._faceFront || (this.face ? this.faceUd : this.dir) !== 'UP' || !id || !a) return false;
    const sk = this._skinModel(); // a skin has a Back model of its own, or none (52 of the 312)
    if (sk ? !sk.back : (typeof a.hasBack !== 'function' || !a.hasBack(id))) return false;
    return (this.alive && !this.lies) || fallClipDur(this._entryFor(true)) > 0;
  }

  /**
   * Whether the unit shows a third, Down model (the client's ThreeFaceAnimator: 铁钳号·原型机): deployed facing down, or
   * turned since and not facing up (render/face-turn.js `third`; docs/rules/render.md 「소환물의 뒷모습·아랫모습」).
   */
  _wantsDown() {
    const a = this.ctx.assets, id = this.info.spine || this.info.defId;
    if (this.enemyModel || this._faceFront || !this.faceThird || !id || !a) return false;
    const sk = this._skinModel();
    return sk ? !!sk.down : typeof a.hasDown === 'function' && a.hasDown(id);
  }

  /**
   * The mode a summon's buff puts it in when it is deployed facing down (manifest anims `downMode`: 打字机's Default[D],
   * Idle_Down …; on the prep board too — the ability carries `_attachPassiveBuffsOnDummy`), or its Default mode again when
   * a new placement faces another way. docs/rules/render.md 「소환물의 뒷모습·아랫모습」.
   */
  _syncDownMode() {
    const to = !this.isToken ? null : /** @type {Record<string, string> | undefined} */ (this._entryFor(false)?.anims?.downMode);
    if (!to) return;
    if (this.dir === 'DOWN') { if (to.Default) this.setTokenMode(to.Default, { quiet: true }); return; }
    if (!this.form || !Object.values(to).includes(this.form)) return;
    this._tmode = '';
    this.setForm(null);
  }

  /**
   * Load the model the unit wants when it is not the one shown or loading (Front ⇄ Back: its direction, or it went down /
   * stood up again). A swap replaces the model in place (_acquireSpine: no diamond in between; a fall or a deploy clip
   * goes on where it is). Nothing before the first model was asked for (no manifest entry yet).
   */
  _syncModel() {
    if (!this.entry) return;
    const back = this._wantsBack();
    if (back !== !!this.entryBack || (!back && this._wantsDown()) !== !!this.entryDown) this._loadSpine();
  }

  /**
   * Re-orient an operator / summon (UP|RIGHT|DOWN|LEFT, any case; the direction wheel's live preview and the stored
   * m.private `dir`). Mirrors for LEFT, swaps to the Back model for UP (and back) when the model differs.
   * @param {unknown} dir
   */
  setDir(dir) {
    if (this.enemyModel || this.destroyed) return;
    const d = unitDir({ dir, facing: this.facing });
    if (typeof dir !== 'string' || d === this.dir) return;
    this.dir = d;
    this.info.dir = d;
    this.hasDir = true;
    this.facing = d === 'LEFT' ? -1 : 1;
    this.face = faceOf(d);
    this.faceUd = this.face.ud;
    this.faceThird = !!this.face.third;
    this.turnS = null;
    this.visFacing = this.face.lr;
    if (this.imp) this.imp.dirty = true;
    if (this.entry) this._syncDownMode();
    this._syncModel();
  }

  /**
   * An attack turns this operator / summon toward world point (x, y) as its swing starts (sim 'swing' with its main
   * target, render/app.js; the client's `Entity.FaceToTarget`: nothing within 0.2 tiles; `Entity.FaceTo`: not while
   * stunned, frozen or asleep). Mirrors it toward a target behind it, takes the Back model for one above it
   * (render/face-turn.js). docs/rules/render.md 「공격 방향」.
   * @param {number} x @param {number} y
   */
  turnToward(x, y) {
    const dx = x - this.x, dy = y - this.y;
    if (!(dx * dx + dy * dy > NEAR_SQ)) return;
    this.turnTo(dx, dy);
  }

  /**
   * Turn toward the vector (dx, dy) (`idle`: the way back to the deploy direction, FaceToDirection(idle)). The change
   * shows half way through a SWITCH_TIME turn (the client's `FaceSwitcher._DoSwitchFaceInternal`, update → turnWidth); a
   * turn under way completes first (`_KillLastTween` → Kill(true)); a unit with no model drawn turns at once.
   * @param {number} dx @param {number} dy @param {boolean} [idle]
   */
  turnTo(dx, dy, idle = false) {
    if (!this.face || !this.alive || this.down || this.destroyed) return;
    if (this._controlled()) return;
    if (!turnFace(this.face, dx, dy, idle)) return;
    if (this.turnS && !this.turnS.shown) this._showFace();
    if (!(this.actor && this.spineReady)) { this.turnS = null; this._showFace(); return; }
    this.turnS = { t: 0, shown: false };
  }

  /** Show the facing `face` holds: the mirror and the Front / Back model (a turn's half way, or at once). */
  _showFace() {
    if ((this.anim | 0) !== ANIM.MOVE) this.visFacing = /** @type {FaceState} */ (this.face).lr;   // a kit's flight faces its travel until it lands
    if (this.imp) this.imp.dirty = true;
    const f = /** @type {FaceState} */ (this.face);
    if (this.faceUd !== f.ud || this.faceThird !== !!f.third) { this.faceUd = f.ud; this.faceThird = !!f.third; this._syncModel(); }
  }

  /**
   * Face the deploy direction again (sim 'face': no target left, blocking nobody — the client's `TryFaceToIdleDirection`
   * → `FaceToDirection(idle)`; `idle` false: an attack whose ability faces its default direction, `_faceToDefault`).
   */
  faceDeploy(idle = true) {
    if (idle) this.actor?.enterIdle?.();
    const [dx, dy] = dirVector(/** @type {string} */ (this.dir));
    this.turnTo(dx, dy, idle);
  }

  /** Stand in the deploy direction outright (a (re)deployment: Character.OnBorn → FaceTo(direction)). */
  _resetFace() {
    if (!this.face) return;
    const was = this.faceUd, third = this.faceThird;
    this.face = faceOf(/** @type {string} */ (this.dir));
    this.faceUd = this.face.ud;
    this.faceThird = !!this.face.third;
    this.turnS = null;
    this.visFacing = this.face.lr;
    if (this.imp) this.imp.dirty = true;
    if (was !== this.face.ud || third !== this.faceThird) this._syncModel();
  }

  /** @param {ViewEntry} entry */
  _releaseEntry(entry) {
    try { this.ctx.assets?.spine?.release(entry); } catch { /* ignore */ }
  }

  /** Destroy the current Spine actor (and its impostor) and release its asset entry (model swap / destroy). */
  _dropActor() {
    if (this.imp) {
      try { if (this.imp.slot) this.ctx.impostors?.free(this.imp.slot); this.imp.sprite.destroy(); if (this.imp.rt) this.imp.rt.destroy(true); } catch { /* ignore */ }
      this.imp = null;
    }
    this._box = null;
    /** @type {{ x0: number, y0: number, x1: number, y1: number } | null | undefined} */
    this._boxExt = null;
    /** @type {Map<string, number> | null | undefined} */
    this._boxClips = null;
    /** @type {number | undefined} */
    this._tint = undefined;   // the next model gets the current tint on its first frame (a knocked-down one its grey)
    const old = this.actor;
    this.actor = null;
    this.spineReady = false;
    if (old) { try { old.destroy(); } catch { /* ignore */ } }
    if (this._actorEntry) this._releaseEntry(this._actorEntry);
    this._actorEntry = null;
  }

  /** An attack was made (b.ev 'atk'). `target` = view or null. */
  /**
   * An fx `signal` of this unit (秘术师 'store', 凯尔希·思衡托 S3 'takeoff'): the role's clip for it over `t` game s (the fx's),
   * else over its attack interval (SpineActor.signalSwing); `strike` (焰尾 'riposte'): from its strike frame; `on` (1 / 0:
   * 蕾缪安 S2 'aim'): a channel held from on to off (SpineActor.holdSignal) when the role names one for the signal — else `on`
   * is the fx's own (予愿安洁莉娜's 'aglnaFlight' on 1 with 'comeback': the clip as without it); `own` (凛御银灰 S3 'birdAura'):
   * the clip at speed 1, held `t` game s at most, and with `on` 0 over now (SpineActor.signalOver: his IdleAnim).
   * @param {unknown} signal @param {number | null} [t] @param {unknown} [strike] @param {unknown} [on] @param {unknown} [own]
   */
  onSignal(signal, t = null, strike = false, on = null, own = false) {
    if (!this.alive || !this.actor || typeof signal !== 'string') return;
    // (2026-12-14: every `on` went to holdSignal, and a signal with no channel played nothing — 予愿安洁莉娜's way home since
    // 2026-10-23, 凛御银灰's Skill_3_Deploy)
    if (on != null && this.actor.holdSignal(signal, !!Number(on))) return;
    if (on != null && !Number(on)) { if (own) this.actor.signalOver(signal); return; }
    // `strike`: the attack struck now — the clip from its strike frame (as an 'atk' event's signal: SpineActor._signalStrike)
    if (strike) this.actor.attack(this.atkInterval, false, signal);
    else if (own) this.actor.signalSwing(signal, /** @type {number} */ (t) > 0 ? /** @type {number} */ (t) : 0, true);
    else this.actor.signalSwing(signal, /** @type {number} */ (t) > 0 ? /** @type {number} */ (t) : this.atkInterval);
  }

  /**
   * An fx of the sim that carries a `signal` for this unit (render/app.js): its fields for onSignal — `t` the clip's game s
   * (none: over the attack interval), `strike`, `on`, `own`.
   * @param {{ signal?: unknown, t?: unknown, strike?: unknown, on?: unknown, own?: unknown }} o
   */
  onSignalFx(o) {
    this.onSignal(o.signal, Number(o.t) > 0 ? Number(o.t) : null, !!o.strike, o.on ?? null, !!o.own);
  }

  /**
   * 2026-12-10: a summon's attack that is one channel (the sim's fx 'channel': 悲叹的仆役's 怨火缠身) starts (`on`, over `dur`
   * game s, shown `late` s late) or is over or cut — no end clip then, its resting state: the client's
   * ThreePartChannelingAnimation.OnCastFinish only clears its coroutine, and the cut one is not cast again within the skill.
   * @param {boolean} on @param {number} [dur] @param {number} [late]
   */
  onChannel(on, dur = 0, late = 0) {
    this._chan = on && this.alive && dur > late ? { dur, t: late } : null;
    if (!this.alive || !this.actor) return;
    if (this._chan) this._playChannel(this._chan); else this.actor.chantStop();
  }

  /** @param {{ dur: number, t: number }} c the running channel, from where it is (a model built meanwhile) */
  _playChannel(c) {
    const a = /** @type {SpineActor} */ (this.actor);
    if (c.t < c.dur && a.castChannel(c.dur) && c.t > 0) a.update(c.t);
  }

  /**
   * 2026-11-12: an enemy ability cast now (the sim's fx 'enemySkill' { id, ability, dur?, hold?, len?, swing? }; `late` = game
   * s the fx is shown late; `o`: { dur: its channel's game s, hold: it lasts until its 'enemySkillEnd', len: the cast's game s,
   * swing: the cast is its own swing's, aim: { x, y } of its target }): its three-part channel — the data's
   * (`skillCast.*.chan` of the enemy's record, 2026-11-15; `attackAnim.chan` when the ability is its normal attack) — over
   * `dur` (or held) in the way it faces `aim` (within 0.2 tiles of `aim`, the way it last walked), or its one clip
   * (`skillCast.*.clip`, the first child's of a group, 2026-12-10; `modeClips[form]` in a mode whose hooker renames it)
   * once over `len` (none: the clip as it is), unless that would
   * have ended already — a group child's over its own `clipLen`, `clipAt` s after the cast starts (the sim's castView /
   * castClip: a sequence's earlier children first). The ability turns the model's left / right to `aim` as its cast starts
   * when it turns to its target (`face` 1, the data's default); to its front (3) it keeps its side (enemyFaceFront). True
   * when it plays.
   * @param {unknown} ability @param {number} [late] @param {{ dur?: unknown, hold?: unknown, len?: unknown, clipAt?: unknown, clipLen?: unknown, swing?: unknown, aim?: { x: number, y: number } | null } | null} [o]
   */
  onEnemySkill(ability, late = 0, o = null) {
    // (a walking ally on an enemy model too — “一个乐部”'s Sk1, server content/bonds/nation/lethania.js; 2026-12-13)
    if (!this.enemyModel || !this.alive || !this.actor) return false;
    const def = this.ctx.lookupDef ? this.ctx.lookupDef(this.info) : null;
    // (a normal attack that is a channel: the data's `attackAnim.chan`, named by its ability — “喷射罐”'s Flame)
    const ac = def?.attackAnim?.chan;
    const sc = def?.skillCast?.[String(ability).toLowerCase()];
    const rec = chanRec(sc);
    const atk = !rec && ac && ac.ability === ability && typeof ac.loop === 'string' ? ac : null;
    const spec = rec?.chan || atk;
    if (!spec) {
      // its one clip — not when its own swing plays the cast (`swing`: 咸鳞汁推荐者's BlockedBoom, FORMS M2boom)
      const one = o?.swing ? null : clipRec(sc);
      if (!one) return false;
      if ((one.face ?? 1) === 1 && o?.aim) this.enemyTurnToward(o.aim.x, o.aim.y);
      else if (one.face === 3) this.enemyFaceFront();
      // the clip its key plays in the mode the unit is in (the data's `modeClips` by the form named as the prefab mode —
      // the mode's hooker renames the key: 假想敌：械 WithArmor's B_Skill_1; '' plays nothing), else the record's
      const mcs = one.modeClips && typeof one.modeClips === 'object' ? /** @type {Record<string, unknown>} */ (one.modeClips) : null;
      const mc = this.form && mcs ? mcs[this.form] : undefined;
      // the clip its body's way plays (`AbstractAnimatedAbility.GetAnimKey`: `_faceToTarget` — the data's `down` / `up` —
      // takes the down / up key when the body faces DOWN / UP, after the turn above; the same way picks the sim's muzzle,
      // helpers.js fixedShotFrom)
      const way = this.moveWay === 'DOWN' ? one.down : this.moveWay === 'UP' ? one.up : null;
      const clip = typeof mc === 'string' ? mc : typeof way === 'string' && way && this.actor.has(way) ? way : one.clip;
      if (!clip || !this.actor.has(clip)) return false;
      const dur = this.actor.dur(clip);
      // the record's cast length (castLength — `UpdatePlaybackSpeed` plays the clip × clamp(attack time / clip, 0.1, max)):
      // a group child's `clipLen`, the cast's `len` when the cast is that record alone, else the clip's own; it starts
      // `clipAt` after the cast (2026-12-10: 破城者 SkyProjectile's F_Skill after its buff's two ticks) — the model keeps
      // the clip it plays meanwhile [ASSUMED·미조사: the buff ability has no clip; whether the enemy's attack state plays one
      // on entering was not read — two ticks], attacks wait (mode 'chant')
      const len = Number(o?.clipLen) > 0 ? Number(o?.clipLen) : one === sc && Number(o?.len) > 0 ? Number(o?.len) : dur;
      const at = Number(o?.clipAt) > 0 ? Number(o?.clipAt) : 0;
      if (!(dur > 0) || late >= at + len) return false;
      // (2026-12-07) its cast cut short ('enemySkillEnd': a 浮空, fear, its kit — content/enemies.js onSkillCut) stops it too
      const ok = this.actor.chant({ loop: clip, total: len, speed: dur / len, delay: at - late });
      this._eskill = ok ? ability : null;
      return ok;
    }
    // the channel's ability turns it as its cast starts (AbstractAnimatedAbility.OnCastStart → DealWithFaceDirection; the
    // data's `face`, abilityFace — none = 1): `_faceToTarget` → Entity.FaceToTarget, only beyond 0.2 tiles (NEAR_SQ), and
    // the face turns both its body the FOUR_WAYS way (Enemy.SetBodyDirectionWithPolicy, DEFAULT_FOUR_WAYS: the set of
    // clips) and its model's left / right (its Spine animator's OnFaceChanged: enemyLr); 0 (萨卡兹子裔工匠's charge_gunctrl,
    // “自在”'s ShieldBurst) keeps both — nearer or without a target, the walk's way stays. It turned even when the fx is
    // shown too late for its clips.
    const face = rec ? rec.face ?? 1 : def?.attackAnim?.face ?? 1;
    if (face === 1 && o?.aim) this.enemyTurnToward(o.aim.x, o.aim.y);
    else if (face === 3) this.enemyFaceFront();
    const total = (o?.hold ? CHAN_WAIT_MAX : Number(o?.dur)) - late;
    if (!(total > 0)) return false;
    const way = this.moveWay;
    const set = (way === 'DOWN' ? spec.down : way === 'UP' ? spec.up : null) || spec;
    const a = this.actor;
    const ok = a.chant({ begin: set.begin, loop: set.loop, end: set.end, total });
    this._eskill = ok ? ability : null;
    return ok;
  }

  /**
   * 2026-11-14: the cast of enemy ability `ability` is over before its channel's `dur`, or a held channel's cast is over
   * (the sim's fx 'enemySkillEnd': a cut, the projectile gone, its time run): the channel stops now with no end clip it
   * has not reached — the client's ThreePartChannelingAnimation.OnCastFinish only clears its coroutine, and the enemy's
   * next state plays its own clip (SpineActor.chantStop; 2026-11-26, docs/rules/sim.md 「투사체 채널 스킬은 채널 동안
   * 시전이다」). True when it stopped one.
   * @param {unknown} ability
   */
  onEnemySkillEnd(ability) {
    if (!this.actor || this._eskill !== ability) return false;
    this._eskill = null;
    return this.actor.chantStop();
  }

  /**
   * 2026-11-26: the attack-finish event of enemy ability `ability` while its cast goes on (the sim's fx
   * 'enemyAttackFinish': 萨卡兹王庭军精锐术师's line gone before the ability's time): a held channel's loop ends on its end
   * clip (SpineActor.chantCut) — its cast's 'enemySkillEnd' cuts that clip if it still plays. True when it closed one.
   * @param {unknown} ability
   */
  onEnemyAttackFinish(ability) {
    if (!this.actor || this._eskill !== ability) return false;
    return this.actor.chantCut();
  }

  /**
   * An enemy's ability turns it toward world point (x, y) as its cast starts (`AbstractAnimatedAbility.OnCastStart` →
   * `DealWithFaceDirection`, `_faceToTarget`: `Entity.FaceToTarget`, nothing within 0.2 tiles — NEAR_SQ): its body the
   * FOUR_WAYS way (`Enemy.SetBodyDirectionWithPolicy`, DEFAULT_FOUR_WAYS: the channel clip set, moveWay) and its model's
   * left / right (its Spine animator's OnFaceChanged → `UnitAnimator.CalculateDirection`: enemyLr). Called for a channel's
   * cast (onEnemySkill) and a normal attack's swing — or the strike of an attack with no swing (a kit's own) — by
   * render/app.js faceEvent. docs/rules/sim.md 「투사체 채널 스킬은 채널 동안 시전이다」 좌우도 돈다.
   * @param {number} x @param {number} y
   */
  enemyTurnToward(x, y) {
    const dx = x - this.x, dy = y - this.y;
    if (!(Number.isFinite(dx) && Number.isFinite(dy) && dx * dx + dy * dy > NEAR_SQ)) return;
    this.moveWay = faceWay(dx, dy);
    const lr = enemyLr(dx, dy, this.visFacing);
    if (lr !== this.visFacing) { this.visFacing = lr; if (this.imp) this.imp.dirty = true; }
  }

  /**
   * An enemy its walk does not turn faces the side `lr` (±1) now (the sim's event 'face': 圆仔, the side with more operators).
   * @param {number} lr
   */
  enemyFaceTo(lr) {
    this.ownFace = lr;
    if (lr !== this.visFacing) { this.visFacing = lr; if (this.imp) this.imp.dirty = true; }
  }

  /**
   * An enemy's ability turns it to its front as its cast starts (`_faceToFront`: `Entity.FaceToFront` = FaceTo(FOUR_WAYS[
   * faceLOrR] × 0.5 + DOWN), faceLOrR its model's side now): `UnitAnimator.CalculateDirection` takes that vector's x sign,
   * so the model keeps its left / right, and its body turns DOWN (`Enemy.SetBodyDirectionWithPolicy`, DEFAULT_FOUR_WAYS:
   * the channel clip set, moveWay). Called for a swing's 'F' (render/face-turn.js faceEvent) and a cast whose record's
   * `face` is 3 (onEnemySkill). docs/rules/sim.md 「투사체 채널 스킬은 채널 동안 시전이다」 좌우도 돈다.
   */
  enemyFaceFront() {
    this.moveWay = 'DOWN';
  }

  /** One attack hit now (b.ev 'atk'); `signal` = its 5th field: the client ability it is (a talent's own attack 'T.1'). @param {{ x: number, y: number } | null | undefined} target @param {number} now @param {unknown} kind @param {unknown} [signal] */
  onAttack(target, now, kind, signal = null) {
    if (!this.alive) return;
    // a one-off cast (PROJ[kind].once: 暴鸰's bomb drop) is no attack rhythm: its clip plays once at its own speed
    const once = !!/** @type {Readonly<Record<string, { once?: unknown } | undefined>>} */ (PROJ)[/** @type {string} */ (kind)]?.once;
    if (!once) {
      if (this.lastAtk >= 0) {
        const d = now - this.lastAtk;
        if (d > 0.05 && d < 6) this.atkInterval = this.atkInterval * 0.6 + d * 0.4;
      }
      this.lastAtk = now;
    }
    if (target && !this.enemyModel && this.info.kind !== 'device') {
      // operators turn at their swing's start instead (turnTo; render/app.js), not at the strike; enemies too (enemyTurnToward)
    } else if (target && this.enemyModel && !this.isEnemy) {   // a walking ally on an enemy model: at the strike
      const dx = target.x - this.x;
      if (Math.abs(dx) > 0.1) this.visFacing = dx < 0 ? -1 : 1;
    }
    if (target) {
      const dx = target.x - this.x, dy = target.y - this.y, len = Math.hypot(dx, dy) || 1;
      this.lungeDir.x = dx / len; this.lungeDir.y = dy / len;
    }
    this.lunge = 1;
    this._atkKind(kind);
    if (this.actor) this.actor.attack(this.atkInterval, once, typeof signal === 'string' ? signal : null); // game seconds: the actor's clock runs in game time
    if (this.imp) this.imp.dirty = true;
  }

  /**
   * This unit starts a normal attack's swing now (b.ev 'swing'); its strike comes `windup` game seconds later: the Spine
   * attack clip plays from its start at the official speed (render/spine.js swing). True when the clip was started.
   * `kind` = the swing's projectile kind (its 4th field); `base` = its 5th field: the attack plays the Default attack clip
   * although a skill is on (赤刃明霄陈 S3 before its mode switch, kits/ops/op-chen3.js s3Spec); `combat` = its 7th: the main
   * target is an enemy this unit blocks (the role's `combat` clip, render/spine.js _swingClip); `signal` = its 9th: the child
   * ability cast in its place (render/spine.js swing); `scale` = its 12th: the clip scale of a swing that strikes off its
   * clip's OnAttack frame (render/spine.js swing); `clip` / `from` = its 13th / 14th: the clip the sim timed the swing on (a
   * 'replace' cast's skill ability) and the clip whose skin mix clip it opens on (a mode switch).
   * @param {number} windup @param {unknown} kind @param {unknown} [base] @param {unknown} [combat] @param {unknown} [first] @param {unknown} [signal] @param {unknown} [scale]
   * @param {unknown} [clip] @param {unknown} [from]
   */
  onSwing(windup, kind, base = false, combat = false, first = false, signal = null, scale = null, clip = null, from = null) {
    if (!this.alive || !this.actor || !this.spineReady) return false;
    this._atkKind(kind);
    this.actor.baseClip = !!base;
    this.actor.combatHit = !!combat;
    const ok = this.actor.swing(windup, null, first, signal, scale, clip, from);
    if (ok && this.imp) this.imp.dirty = true;
    return ok;
  }

  /**
   * An attack by this unit is `lead` game seconds ahead in the snapshot buffer: start the Spine attack wind-up now
   * so the strike frame lines up with the attack. True once started (then stop calling for that attack). `kind` = the
   * 'atk' projKind (a one-off cast winds up at the clip's own speed).
   * @param {number} lead @param {unknown} kind @param {unknown} [signal]
   */
  windUp(lead, kind, signal = null) {
    if (!this.alive || !this.actor || !this.spineReady) return false;
    this._atkKind(kind);
    const ok = this.actor.windUp(this.atkInterval, lead, !!/** @type {Readonly<Record<string, { once?: unknown } | undefined>>} */ (PROJ)[/** @type {string} */ (kind)]?.once, typeof signal === 'string' ? signal : null);
    if (ok && this.imp) this.imp.dirty = true;
    return ok;
  }

  /** The coming attack's projectile kind ('none' = melee): a 要塞's clip of it (FORTRESS_CLIPS). @param {unknown} kind */
  _atkKind(kind) {
    if (this.actor?.fortressClips && typeof kind === 'string' && kind) this.actor.atkRanged = kind !== 'none';
  }

  onHit() { this.flash = 1; }

  /** The closing channel's end clip comes now, at scale `k`, for `rest` s (the 'endScale' event — SpineActor.setEndScale). @param {number} k @param {number} [rest] */
  setEndScale(k, rest = 0) { this.actor?.setEndScale?.(k, rest); }

  /**
   * The skill turned on / off (`variant`: the cast's clip variant, the sim's 'skill' event 4th field — anims skill `variants`;
   * `endScale`: an off event's 4th field, the closing channel's clip scale; `cast`: an on event with a skill ability — SpineActor.setSkill).
   * @param {boolean} on @param {string | null} [variant] @param {number} [endScale] @param {boolean} [cast]
   */
  setSkill(on, variant = null, endScale = 1, cast = false) {
    if (on) this.statuses.add('skill'); else this.statuses.delete('skill');
    // (kept for a model built while the skill runs — a Front ⇄ Back swap; the snapshot flag, after the event, names none)
    if (!on) this._skillVariant = null; else if (variant) this._skillVariant = variant;
    if (this.actor) this.actor.setSkill(on, variant, endScale, cast);
    // (the Front model of FACE_FRONT_DEPLOYS stays past the skill's end: until the next deployment — Mon3tr's 【返回】 0.4 s later)
    // a skill's sub-mode (FORMS `endsWithSkill`) ends with it — its End clip was chosen in that mode just above
    if (!on && this._formSpec()?.endsWithSkill) {
      this.form = null;
      this.info.form = null;
      this.actor?.setForm(null);
    }
  }

  /** The step of its skill's ability sequence that plays the opening clip is cast now (fxmap.js STEP_CASTS, SpineActor.castStep). */
  onCastStep() {
    if (!this.actor) return;
    if (!this.actor.skillOn) this.setSkill(true);   // (an opening deployment's skill runs with no 'skill' event: its snapshot flag may come later)
    if (!this._controlled()) this.actor.castStep();
  }

  /** That step's cast ends: SpineActor.castStepEnd. */
  onCastStepEnd() { if (!this._controlled()) this.actor?.castStepEnd(); }

  /** It cannot use abilities (the client's `checkCanUseAbilityFlag`), whether or not its pose shows the control state yet. */
  _controlled() { return !!(this.flags & (UF.STUNNED | UF.FROZEN | UF.SLEEP)); }

  /**
   * The charge that opens its skill starts (the kit's fx, `total` game s, shown `late` of them late): SpineActor.castCharge.
   * @param {number} total @param {number} [late]
   */
  onSkillCharge(total, late = 0) {
    if (!this.actor || !this.alive || !(total > late)) return;
    if (!this.actor.skillOn) this.setSkill(true);   // (as onCastStep)
    if (this.actor.castCharge(total) && late > 0) this.actor.update(late);
  }

  /**
   * A (re)deployment; `key`: the deploy clip's key (the sim's 'deploy' event 4th field — SpineActor.deploy). Returns
   * whether the official drop-in plays.
   * @param {string | null} [key] @returns {boolean}
   */
  onDeploy(key = null) {
    const official = !this.enemyModel && !!this.entry; // local patch: the official drop-in (BORN_LEAD_S, BORN_TINT_S)
    this.bornOfficial = official;
    this.fadeIn = official ? 1 : 0;
    this._deployKey = typeof key === 'string' ? key : null;
    // `quiet`: its change clip was the return (the 小车's ReBorn): no drop-in, no deploy clip, no deploy effect
    if (!this.alive && this._formSpec()?.quiet) { this.fadeIn = 0; this.revive(); this._fxQuietDeploy = true; return official; }
    const front = !this.enemyModel && !!this._deployKey && FACE_FRONT_DEPLOYS[this.info.spine || this.info.defId] === this._deployKey;
    if (front !== this._faceFront) { this._faceFront = front; this._modelDirty = true; }
    if (!this.alive) this.revive();
    this._resetFace();
    this._bornStart(official);
    if (this.liftRec?.start) { this.liftOn = null; this.liftTw = null; this.hover = 0; this.liftMoved = false; } // rises by its `born` step
    return official;
  }

  /**
   * 望's 跟子 (render/fxgame.js, the 'summon' fx `follower`): a projectile in the client (projectile_chr_wang_stone1/2/3: no
   * `_mainEffect`, no token birth) whose stone is drawn by effects only — the throw's wang_passive_01_start drops `qizi`
   * onto the tile, the tile effect wang_passive_01_buff holds `qizi (1)` and its shadow `andi` (built-in Quads). While
   * `on()` holds (those effects play) the view draws no model, diamond or shadow (maintainer decision 2026-10-17).
   * @param {unknown} on
   */
  drawnByFx(on) { this._fxBody = typeof on === 'function' ? on : null; }

  /**
   * The speed its Born clip plays at (SpineActor.bornRate), which its deploy effects get too (fxgame.js flushDeploys): the
   * latest deploy's; before its model is in, its model entry's Born clip's. An enemy's is 1, but for one that appears on a
   * `born` change clip (FORMS: 子代, a Character in the client).
   */
  bornRate() {
    if (!this.enemyModel && this.actor?.deployRate) return this.actor.deployRate;
    const id = this.info.spine || this.info.defId, a = this.entry?.anims;
    const clip = this.enemyModel ? /** @type {FormMode | undefined} */ (Object.values(FORMS[id] || {}).find((f) => 'born' in f && f.born))?.change : a?.deploy !== a?.idle ? a?.deploy : null;
    return typeof clip === 'string' ? bornRateOf(Number(this.entry?.animations?.[clip]), !!this.ctx.assets?.realBorn?.(id)) : 1;
  }

  /** A model already shown drops in at once; none yet (a battle start builds every view then): the ring and
   *  shadow first, update() plays Start once the model is in (BORN_LEAD_S).
   * @param {boolean} official
   */
  _bornStart(official) {
    if (official && !this.actor) { this._bornWait = 0; this._bornT = 0; }
    else if (this.actor) { this.actor.deploy(this._deployKey); if (official) this._bornT = BORN_TINT_S; }
  }

  /** Whether an effect whose prefab colours the model (its ColorModifier: fxstatus.js COLOR_MODIFIER_FX) is on. */
  _fxGreyed() {
    if (this._fxTint?.size) for (const k of this._fxTint) if (this._fxStatusOn?.has(k)) return true;
    return false;
  }

  /** `from` (fxstatus.js statusSource: applier's fx code, buff hint, layer count) picks the buff's own effect. @param {unknown} key @param {unknown} on @param {Record<string, unknown> | null} [from] */
  onStatus(key, on, from = null) {
    if (typeof key !== 'string') return;
    if (on) this.statuses.add(key); else this.statuses.delete(key);
    if (on && from) (this.statusFrom ||= new Map()).set(key, from);
    else this.statusFrom?.delete(key);
  }

  /** A layer of the status `key` was used up (fx 'parry'): fxstatus.js LAYER_FX draws one fewer. @param {string} key */
  onStatusHit(key) {
    const from = this.statusFrom?.get(key);
    if (from && from.n > 0) from.n--;
  }

  /** The status `key` now has `n` layers / stacks (a kit's fx 'stacks'): fxstatus.js LAYER_FX / STACK_FX. @param {unknown} key @param {unknown} n @param {{ max?: unknown, mid?: unknown } | null} [o] */
  onStatusCount(key, n, o = null) {
    if (typeof key !== 'string' || !this.statuses.has(key)) return;
    const from = (this.statusFrom ||= new Map()).get(key) || { src: null, fx: null, n: 0 };
    from.n = Math.max(0, Number(n) || 0);
    // the bounds of fxstatus.js STACK_FX ('max' / 'mid') come with the count
    if (o && Number(o.max) > 0) from.max = Number(o.max);
    if (o && Number(o.mid) > 0) from.mid = Number(o.mid);
    this.statusFrom.set(key, from);
  }

  /**
   * The unit died: its Die clip plays, then it fades (unless it stays down, setDown). `instant`: it starts on the held
   * end of the clip — a unit that is already down (a field joined mid-battle, an operator entering 联防 knocked out).
   * An operator facing UP whose Back model has no Die clip (GitHub issue #25) falls with its Front model: the swap is
   * made by this frame's update (`_modelDirty` → _syncModel, after every event and snapshot of the frame, so a death
   * and a redeploy in one frame — a 突袭 jump, a 不屈 revive, a backlog after a hidden tab — load nothing); meanwhile the
   * Back model holds still (SpineActor.fall), and the Front model's clip times the fade. An operator falls as itself,
   * whatever form (a 傀儡师's 替身) or skill it was in: the dead-like dummy is a new model in its own mode. A summon dies
   * in its mode (`_dieForm`, `_dieSkill`: also for a model built while it goes). `quiet`: an end that is no death
   * (shared/protocol.js dieIsDeath) — a summon is recycled at once, with no DeadState: gone on the next frame (a summon
   * that goes to wait on its tile: setForm, right after, keeps it).
   */
  die(instant = false, quiet = false) {
    if (!this.alive) return;
    this.alive = false;
    this.shadowKept = false;   // its shadow goes now (update: the shadow; setDown gives it back to a body lying down)
    this._modelDirty = true;
    this._dieForm = this._formSpec();
    // a form that ends with a knock-out (`endsOnDeath`: 烛煌 downed) — the death clip still comes from it (_dieForm)
    if (this._dieForm?.endsOnDeath) { this.form = null; this.info.form = null; }
    // a skill's mode it dies in (SpineActor.skillDying: its own Die pair) — kept for the model built for the knock-out
    this._dieSkill = this.actor ? this.actor.skillDying() : !!(this.flags & UF.SKILL);
    // the clip it fell on: a `stands` form's `mix` goes on from it (the 流形's puddle)
    /** @type {string | null} */
    this._dieFrom = this.actor ? this.actor.current || null : null;
    const rate = this.ctx.animRate?.() || 1;
    this.dieT = 0;
    if (quiet && this.info.kind === 'token') { this.deadLook = null; this.dying = 1e-3; this.dieDur = 1e-3; return; }
    this.deadLook = instant ? null : this._deadLook();
    if (this.deadLook) { this._dieIn(this.deadLook); return; }
    let d = this.actor ? this._actorDie() : 0;
    if (this.actor && !d) d = this._fallDur();
    this._fallT = d;
    this.dying = clamp(d / rate, 0.35, DIE_CLIP_MAX) + DIE_FADE_TAIL;
    this.dieDur = this.dying;
    if (instant) { this.dieT = 30; if (this.actor) this.actor.update(30); }
  }

  /**
   * The model's death: an operator's is the dead-like dummy (SpineActor.fall), an enemy's or a summon's its dead state
   * (_deadLook). Returns the seconds of the clip.
   */
  _actorDie() {
    const a = /** @type {SpineActor} */ (this.actor);
    if (this.enemyModel || this.info.kind === 'token') return a.die(!!this._dieSkill, this.deadLook?.tween ? this.deadLook.delay : 0, this.enemyModel);
    const d = a.fall();
    if (d > 0) this._fallT = d;
    return d;
  }

  /** Into the client's DeadState (_deadLook): its Die clip, then gone after the recycle delay (game seconds), no fade tail. @param {DeadLook} look */
  _dieIn(look) {
    if (this.actor) this.actor.die(!!this._dieSkill, look.tween ? look.delay : 0, this.enemyModel);
    // (a delay of 0 — 卡尔顿, whose Die key plays the 0 s Default pose: gone on the next frame)
    this.dying = Math.max(1e-3, look.delay / (this.ctx.animRate?.() || 1));
    this.dieDur = this.dying;
  }

  /**
   * A death as the client's `Enemy.States.DeadState` / `Character.States.DeadState` shows it (2026-12-10, 공식 클라에서 확인 —
   * docs/rules/render.md 「적의 쓰러짐」·「소환물의 쓰러짐」): an enemy, a walking ally made of an enemy's record, or a summon
   * (a token piece of the board too: the dead-like dummy is for operators' cards alone); null for any other unit (an
   * operator: that dummy, _actorDie). Its prefab's root unit with `_useSpecificDeadAnim` (data `recycle`: its Die clip's length; a
   * summon's per prefab mode, as battle/deploy.js recycleDelay reads it) plays the clip at its own speed and is recycled
   * when it ends, with no colour tween (`tween` false). Every other one is recycled after the engine's delay
   * (DEVICE_RECYCLE_DELAY, 1 s): its Die clip is fitted into it — none: the clip that was playing goes on (SpineActor.die
   * `fit`) — under the dead colour tween (deviceDeath: a wait, to black, then the alpha, a third each).
   * @returns {DeadLook | null}
   */
  _deadLook() {
    if (this.down || !(this.enemyModel || this.info.kind === 'token')) return null;
    const def = this.ctx.lookupDef ? this.ctx.lookupDef(this.info) : null;
    const rec = /** @type {number | Record<string, number> | null | undefined} */ (def?.recycle);
    const r = Number(rec && typeof rec === 'object' ? rec[this.form ?? ''] ?? rec.Default : rec ?? NaN);
    return r >= 0 ? { delay: r, tween: false } : { delay: DEVICE_RECYCLE_DELAY, tween: true };
  }

  /** Seconds of the fall of the model the unit wants now (its manifest entry's Stun / Die clip), 0 without one. */
  _fallDur() {
    const back = this._wantsBack();
    return fallClipDur(this._entryFor(back, !back && this._wantsDown()));
  }

  /** Standing again (a redeploy, a revive): an operator facing UP gets its Back model back (this frame's update). */
  revive() {
    this.alive = true;
    this._modelDirty = true;
    if (this._formSpec()?.stands) { this.form = null; this.info.form = null; this.actor?.setForm(null); }
    // a model built while it lay in a form's death pose (_dieForm) stands up on the unit's own clips
    if (this._dieForm && this.actor && !this._formSpec()) this.actor.setForm(null);
    // a summon back in its prefab mode (setTokenMode: a 流形's copy), at once — its rise clip was the change
    if (this._tmode) this._tmodeSwitch(this._tmodeKind(), false);
    this._dieForm = null;
    this._dieSkill = false;
    this.dying = 0; this.remove = false; this.alpha = 1; this.deadLook = null;
    this.down = null; this.shadowKept = false;
    this.hp = this.maxHp; this.ghost = 1;
    if (this.actor) this.actor.revive();
  }

  /**
   * Knocked-out state (b.snap `down` entry `[id, respawnAt, respawnTime, state, row?, col?]`, render/interp.js downAt)
   * or null; `t` = the render clock's game time. A living view is knocked down first (its Die clip plays; `instant`: a
   * view made for a unit that is already down — a field joined mid-battle — starts on the held end of the clip). While
   * down the view never fades: the Die clip's last frame stays on the tile the entry names (the view moves there when
   * it stands elsewhere: a body that went back to its home, a view built from the unit's deploy info) under the
   * redeploy ring. null on a view still down (it left for good) takes it away at once; the redeploy itself comes through
   * onDeploy / revive.
   * @param {DownEntry | null | undefined} d @param {number} t @param {boolean} [instant]
   */
  setDown(d, t, instant = false) {
    if (Number.isFinite(t)) this.gameT = t;
    if (!d) {
      if (!this.down) return;
      this.down = null;
      // (`Entity.FinishWithNoReason`: the dummy is recycled at once, body and shadow)
      if (!this.alive) { this.dying = 1e-3; this.dieDur = this.dying; this.deadLook = { delay: 0, tween: false }; }
      return;
    }
    if (this.alive) this.die(instant);
    if (Number.isInteger(d[4]) && Number.isInteger(d[5]) && (this.x !== d[5] || this.y !== d[4])) {
      this.x = /** @type {number} */ (d[5]); this.y = /** @type {number} */ (d[4]);
      this.z = this.zTarget = groundZ(this.ctx, this.x, this.y);
    }
    if (this.zTarget == null) this.z = this.zTarget = groundZ(this.ctx, this.x, this.y); // never synced: its tile top
    this.dying = 0; // no death fade while down
    this.shadowKept = true;   // the dead-like dummy is a new character with its own shadow, until it goes
    const dn = this.down || (this.down = { until: 0, total: 0, state: /** @type {number} */ (DOWN_STATE.COUNTING) });
    dn.until = Number(d[1]) || 0;
    dn.total = Math.max(0, Number(d[2]) || 0);
    dn.state = d[3] | 0;
  }

  // ---- per frame -------------------------------------------------------------------------------------------

  /**
   * A unit's place in its battle prefab (fxpoints.js modelPlace, docs/rules/render.md 「모델 위치값·그림자」): the model is
   * drawn off its unit's point by its skeleton node's place (`faceDX`, `modelDY`, `modelDZ` — the body only; `modelDX`
   * moves the whole unit), the shadow where and as large as the prefab's sprite (none when it has none), an operator's
   * model at the node's scale (an enemy's and a summon's are their records' `modelScale`). Read again when the local table arrives
   * (placesVersion).
   */
  _applyPlace() {
    this._placeV = placesVersion;
    const info = this.info;
    this.modelPlace = this.enemyModel ? modelPlace([info.spine, info.defId], 'enemy', info.motion === 'FLY')
      : modelPlace([info.diy?.charId, info.spine, info.defId], info.kind);
    const off = this.modelPlace?.off;
    this.faceDX = off ? off.dx : 0;
    this.modelDY = off ? off.dy : 0;
    this.modelDZ = off ? off.dz : 0;
    // (an operator's size is its place's; an enemy's and a summon's are their records' — the constructor)
    if (this.modelPlace?.own && !this.enemyModel && info.kind === 'op') this.modelK = this.modelPlace.k;
    // hud_unit's centre over the unit's point (hud-bars.js header): on it, as the client, once the model stands at its
    // prefab place; HUD_ANCHOR over it while the model stands on the point
    /** @type {number} */
    this.hudAnchor = this.modelPlace ? 0 : HUD_ANCHOR;
  }

  /** @param {number} dt real seconds @param {Camera} cam camera @param {number} t real clock */
  update(dt, cam, t) {
    if (this.destroyed) return;
    if (this._placeV !== placesVersion) this._applyPlace();
    if (this._tmode && this.alive) this._tmodeSwitch(this._tmodeKind(), false);   // its owner's skill began / ended
    if (this.hauled > 0) this.hauled -= dt * (this.ctx.animRate?.() || 1);
    // a displacement's slide (slideTo): held where it stood until the snapshot with the destination is shown, then
    // eased into the sampled position (sync keeps `lx, ly` current) under a constant deceleration
    if (this.slide) {
      const sl = this.slide;
      if (this.down) this.slide = null;   // a knocked-down view lies on its tile (setDown)
      else if (!sl.live) {
        this.x = sl.sx; this.y = sl.sy;
        // the destination's snapshot never shown (the unit left the snapshots, a stalled stream): it slides to the
        // destination the fx named
        if ((sl.wait += dt) > 0.5) sl.live = true;
      } else {
        if (!sl.run) { sl.run = true; sl.ox = sl.sx - sl.lx; sl.oy = sl.sy - sl.ly; }
        const step = Math.min(dt, 0.1);                // a hidden tab's catch-up frame must not overshoot
        const v0 = sl.v;
        sl.v = Math.max(0, sl.v - sl.a * step);        // friction: the velocity decays every frame
        // the step's mean velocity — exact under a constant deceleration (the end-of-step speed fell ~D·dt/T short:
        // 9 % of a 0.18 s slide at 60 fps, then a jump onto the end)
        sl.done = Math.min(sl.D, sl.done + (v0 + sl.v) / 2 * step);
        sl.t += step;
        if (this.enemyModel && !sl.face && !this.ownFace) this.visFacing = sl.ux < 0 ? -1 : 1;
        const k = 1 - sl.done / sl.D;                  // the share of the way still to go
        this.x = sl.lx + sl.ox * k; this.y = sl.ly + sl.oy * k;
        // the clock or the spent velocity lands it on the sampled position
        if (sl.t >= sl.dur - 1e-9 || sl.done >= sl.D - 1e-9 || sl.v <= 1e-9) { this.x = sl.lx; this.y = sl.ly; this.slide = null; }
      }
    }
    // a glide (glide): out along its way, held at its end, back on the tile as it ends — the lift then rises (_liftTween)
    if (this.glideS) {
      const g = this.glideS;
      g.t += dt * (this.ctx.animRate?.() || 1);
      if (g.t >= g.back || !this.alive || this.down) {
        this.glideS = null;
        this.x = g.lx; this.y = g.ly;
      } else {
        const k = Math.min(1, g.t / g.travel);
        this.x = g.lx + g.dx * k; this.y = g.ly + g.dy * k;
      }
    }
    const P = this.P;
    if (this._chan) this._chan.t += dt * (this.ctx.animRate?.() || 1);
    // a turn (turnTo) runs in battle time; the change shows half way, and a unit down or dead turns no further
    let turnK = 1;
    if (this.turnS) {
      const ts = this.turnS;
      ts.t += dt * (this.ctx.animRate?.() || 1);
      if (!ts.shown && (ts.t >= SWITCH_TIME / 2 || !this.alive || this.down)) { ts.shown = true; this._showFace(); }
      if (ts.t >= SWITCH_TIME || !this.alive || this.down) this.turnS = null;
      else turnK = turnWidth(ts.t);
    }
    // the model for the state the frame's events and snapshot left (Front ⇄ Back when it went down / stood up: die, revive)
    if (this._modelDirty) { this._modelDirty = false; this._syncModel(); }
    // a failed / timed-out model load is tried again once its wait is over (SPINE_RETRY_MS; frames only: never hidden)
    if (this._retryAt && nowMs() >= this._retryAt) { this._retryAt = 0; if (!this.actor && !this._spineBusy) this._loadSpine(true); }
    // a load begun in a hidden tab and still in flight SPINE_STUCK_MS after it came back: started again (GitHub #68)
    if (this._stuckAt && nowMs() >= this._stuckAt) {
      this._stuckAt = 0;
      if (!this.actor && this._spineBusy && this.entry) { this._spineHidden = false; this.ctx.assets?.spine?.restart?.(this.entry); }
    }
    if (this.zTarget != null && this.z !== this.zTarget) {
      const d = this.zTarget - this.z;
      this.z = Math.abs(d) < 1e-3 ? this.zTarget : this.z + d * Math.min(1, dt * 12);
    }
    if (this.shadowZTarget != null && this.shadowZ !== this.shadowZTarget) {
      const d = this.shadowZTarget - /** @type {number} */ (this.shadowZ);
      this.shadowZ = Math.abs(d) < 1e-3 ? this.shadowZTarget : /** @type {number} */ (this.shadowZ) + d * Math.min(1, dt * 12);
    }
    // a flyer keeps its lift through the Die clip and drops only as it fades out: the client removes the fly offset in
    // CharacterAnimator.OnFinish, when the finish state ends; a knocked-down flyer lies on the ground. An airborne (起飞)
    // operator rises to the same height and comes down when it lands (maintainer decision 2026-10-11, docs/rules/render.md
    // 「이륙 높이」); its shadow stays on its tile. A unit in its DeadState (_deadLook) stays up until it is recycled: the
    // client's `Enemy.HeightController` holds the height its prefab gave it, and nothing of its death sets another
    const aloft = this.deadLook ? this.dying > 0 : this.dying > DIE_FADE_TAIL;
    const hoverTo = (this.flying || this.liftoff) && !this.glideS && (this.alive || (aloft && !this.down)) ? this._liftHeight() : 0;
    if (this.prefabH != null && !this.liftoff && !this.glideS) this._enemyHeight(dt * (this.ctx.animRate?.() || 1));
    else if (this._liftTween(dt * (this.ctx.animRate?.() || 1))) { /* a clocked lift moved it */ }
    else if (this.hover !== hoverTo) this.hover = Math.abs(hoverTo - this.hover) < 1e-3 ? hoverTo : this.hover + (hoverTo - this.hover) * Math.min(1, dt * 6);
    const p = cam.project(this.x, this.y, this.z + this.hover + this.lift, this.screen);
    this.placed = true;
    const s = p.s;
    if (this._fxBody) { this.bodyless = !!this._fxBody(); this.body.visible = !this.bodyless; } // 望's 跟子 (drawnByFx)
    // fades
    if (this.fadeIn < 1) this.fadeIn = Math.min(1, this.fadeIn + dt * 4);
    if (this._bornT > 0) this._bornT = Math.max(0, this._bornT - dt); // local patch: the dark first frames (BORN_TINT_S)
    if (this._bornWait >= 0) { // local patch: the body waits BORN_LEAD_S (and for its model) before Start plays
      this._bornWait += Math.min(dt, 0.25); // a hitch of the battle switch does not use up the wait (DEPLOY_MAX_STEP_S)
      if (this.actor && this.spineReady && this._bornWait >= BORN_LEAD_S && this.alive) { this._bornWait = -1; this.actor.deploy(this._deployKey); this._bornT = BORN_TINT_S; }
      else if (this._bornWait >= BORN_WAIT_MAX_S || !this.alive) this._bornWait = -1;
    }
    this.body.alpha = this._bornWait >= 0 ? 0 : 1;
    let alpha = this.fadeIn;
    if (this.down) {
      // knocked down: the Die clip ends and holds its last frame (the actor keeps its clock), no fade
      this.dieT += dt;
    } else if (this.dying > 0) {
      this.dieT += dt;
      this.dying -= dt;
      const tail = DIE_FADE_TAIL;
      // a unit in its DeadState (_deadLook): the colour tween's alpha (the tint below), or none — it is recycled whole
      if (this.deadLook) { if (this.deadLook.tween) alpha *= deviceDeath(this.dieT * (this.ctx.animRate?.() || 1), 0).alpha; }
      else if (this.dying < tail) alpha *= Math.max(0, this.dying / tail);
      if (this.dying <= 0) { this.dying = 0; this.remove = true; alpha = 0; }
    }
    // local patch (⑤): a 隐匿 drawn by its official effect takes the prefab's ColorModifier — grey (.5) at α .894
    // (fxstatus.js COLOR_MODIFIER_FX; allies too since maintainer report 2026-10-07). Every other effect that hides a unit has none:
    // the model stays as it is. The 45 % ghost stands in only where the effects do not play (`_statusIcons`: not told to be off)
    const lpInvis = this._fxGreyed();
    if (this.flags & UF.STEALTH && (lpInvis || this._statusIcons !== false)) alpha *= lpInvis ? 0.894 : 0.45;
    if (this.dimmed) alpha *= 0.35;
    this.alpha = alpha;

    // body placement — the 0.12-tile jolt toward the target on an attack stands in for the avatar diamond's missing attack
    // clip; a Spine model plays its own and keeps its place (GitHub #61: every ranged attack shoved the model aside)
    const lungeK = this.lunge > 0 && !(this.actor && this.spineReady) ? Math.sin(this.lunge * Math.PI) * 0.12 : 0;
    this.lunge = Math.max(0, this.lunge - dt * 5);
    // (+ a levitation's shake, + a SPINE_LIKE enemy's body off its root: spineDY / spineDZ)
    const lx = this.lungeDir.x * lungeK + this.levShake[0], ly = this.lungeDir.y * lungeK + this.spineDY, lz = this.levShake[1] + this.spineDZ;
    let bx = p.x, by = p.y;
    if (lungeK || lx || ly || lz || this.modelDX || this.faceDX || this.modelDY || this.modelDZ) { const q = cam.project(this.x + this.modelDX + /** @type {number} */ (this.faceDX) + lx, this.y + /** @type {number} */ (this.modelDY) + ly, this.z + /** @type {number} */ (this.modelDZ) + this.hover + this.lift + lz, LG_P); bx = q.x; by = q.y; }
    // how far the model's feet are drawn below the unit's point, in tiles on screen (fx/camera.js bodyZ: the body and head
    // anchors without a model point follow the model)
    if (!lungeK) this.modelDrop = this.modelPlace && s > 0 ? (by - p.y) / s : 0;
    this.root.position.set(bx, by);
    // the HUD rides the body where the prefab puts its UI point there (uiPoint): the body's origin (as placed above, without
    // the lunge and the levitation's shake, which move the drawn model alone) + the point on the model's plane
    if (this.uiPoint) {
      const [du, dv] = this.uiPoint, fx = this.visFacing < 0 ? -1 : 1;
      cam.project(this.x + this.modelDX + /** @type {number} */ (this.faceDX) + du * fx, this.y + /** @type {number} */ (this.modelDY) + this.spineDY + dv * SPINE_LIKE.cos,
        this.z + /** @type {number} */ (this.modelDZ) + this.hover + this.lift + this.spineDZ + dv * SPINE_LIKE.up, this.hudPt);
    }
    this.root.alpha = alpha;
    this.body.rotation = cam.lean || 0; // the side camera: the model stands turned with the board, its HUD does not (projection.js)
    this.root.zIndex = unitDepthKey(cam, this.x, this.y, this.lift);
    if (this._homeMark) this._homeMark.place(cam, unitDepthKey(cam, this._homeMark.at.x, this._homeMark.at.y, 0));
    // off-screen: nothing to animate or draw (bounds / hit-testing still follow `screen`)
    if (this._cull(bx, by, s, dt)) return;
    this._updateWater(cam, bx);
    const flip = (this.enemyModel ? (ENEMY_MODEL_FACES_LEFT ? -this.visFacing : this.visFacing) : this.visFacing) * (this.mirrorX ? -1 : 1) * turnK;

    // shadow (on a raised top it is drawn with that block row, else in the shadow layer under everything); an enemy
    // flyer's lies on the tile under it while its body hovers from the road (shadowZ, GitHub #277)
    const shz = this.shadowZ ?? this.z;
    placeOnGround(this.ctx, this.shadow, this.ctx.layers.shadow, this.y, shz);
    const ps = this.modelPlace?.shadow;
    const shadowless = !!this.modelPlace && !ps;   // the prefab draws none (凛御银灰's 风雪之眼)
    const sh = cam.project(this.x + this.modelDX + (ps ? ps.at[0] : 0), this.y + (ps ? ps.at[1] : 0), shz, SH_P);
    this.shadow.position.set(sh.x, sh.y);
    if (ps) {
      // the prefab's shadow sprite lies on the board: its width in tiles, its depth along the rows as the camera shows it
      const tex = this.shadow.texture, far = cam.project(this.x + this.modelDX + ps.at[0], this.y + ps.at[1] + ps.h / 2, shz, SH_Q);
      this.shadow.scale.set((ps.w * sh.s) / tex.width, (2 * Math.abs(sh.y - far.y)) / tex.height);
    } else {
      const shw = s * (this.isBoss ? 1.6 : 0.95) / this.shadow.texture.width;
      this.shadow.scale.set(shw, shw * (this.shadow.texture === shadowTexture() ? 1 : 1.05));
    }
    // 深水区: hidden under the water (DEEP_SHADOW_FADE)
    const dry = this.enemyModel && this.z < 0 ? Math.max(0, 1 + this.z / DEEP_SHADOW_FADE) : 1;
    // a unit that ended (died, withdrew, expired, leaked) has no shadow from that moment while its Die clip plays: the
    // client's `Unit.OnFinish` turns the shadow off unless the prefab sets `_hideShadowOnRecycle`, which no operator,
    // summon or enemy prefab does (docs/rules/render.md 「끝난 유닛의 그림자」); a body lying down or a `stands` form keeps it
    const ended = !this.alive && !this.shadowKept;
    this.shadow.alpha = this.bodyless || shadowless || ended ? 0 : 0.5 * alpha * (this.lift > 0 ? 0.6 : 1) * dry;

    // model / fallback
    const spineShown = this.actor && this.spineReady;
    if (spineShown) {
      syncHeldWeapon(this.actor, this); // local patch (maintainer report): the held boomerang, off while one flies
      if (this.swapT < 1) this.swapT = Math.min(1, this.swapT + dt * 5);
      this.fallback.alpha = 1 - this.swapT;
      this.fallback.visible = this.swapT < 1;
      const sc = s * UNIT.modelScale * this.modelK;
      // what the skeleton is drawn at, whether directly or through an impostor (whose skeleton is scaled for its slot)
      this.modelSX = sc * flip; this.modelSY = sc * this.modelKY;
      const flashK = this.flash > 0 ? this.flash : 0;
      let tint = this.baseTint;
      if (this.down) tint = downTint(this.dieT * (this.ctx.animRate?.() || 1), this._fallT);
      else if (this._still) tint = DOWN_LOOK.tint;
      else if (this.flags & UF.FROZEN && !this._fxStatusOn?.has('freeze')) tint = 0x9fd4ff; // local patch: not under the official ice block
      else if (this.flags & UF.COLD && !this._fxStatusOn?.has('cold')) tint = 0xcfe6ff;
      else if (lpInvis) tint = 0x808080; // the ColorModifier's (.5, .5, .5)
      if (flashK > 0) tint = mixTint(tint, 0xff8a80, flashK * 0.8);
      if (this._bornT > 0) tint = mixTint(tint, 0x000000, BORN_TINT_K * (this._bornT / BORN_TINT_S)); // local patch
      if (this.overlapped) tint = mulTint(tint, HOME_MARK.tint);
      // a unit in its DeadState's colour tween (_deadLook): the colour × 1 → 0, to black
      if (this.deadLook?.tween && this.dying > 0) {
        const v = Math.round(255 * deviceDeath(this.dieT * (this.ctx.animRate?.() || 1), 0).tint);
        tint = mulTint(tint, (v << 16) | (v << 8) | v);
      }
      let animDt = dt * (this.ctx.animRate?.() || 1);
      // local patch (maintainer 2026-10-08 「작전 시작할때 배치 효과음은 나오는데 배치 연출이 안나오고 있어」, not reproduced here [추정]):
      // the drop-in (Start, landing at ~0.2 s) is never swallowed — no off-screen catch-up while it plays, and a long
      // frame (the battle switch building the field) advances it by at most DEPLOY_MAX_STEP_S
      const falling = /** @type {SpineActor} */ (this.actor).mode === 'deploy';
      if (this._offDt > 0) { if (!falling) animDt += Math.min(0.5, this._offDt); this._offDt = 0; }
      if (falling) animDt = Math.min(animDt, DEPLOY_MAX_STEP_S * (this.ctx.animRate?.() || 1));
      let interval = this.ctx.impostorInterval ? this.ctx.impostorInterval() : 0;
      if (this.lodIdle) interval = Math.max(interval, 3);
      const lvl = this.ctx.loadLevel ? this.ctx.loadLevel() : 0;
      if (lvl > 0) {
        this._far = this._far ? s < 60 : s < 52;
        if (lvl >= 2 || this._far) interval = Math.max(interval, 2);
      }
      let clipFlip = false;
      if (/** @type {SpineActor} */ (this.actor).clipped) {
        const clip = this.ctx.clipAllowed ? this.ctx.clipAllowed() : true;
        const was = /** @type {SpineActor} */ (this.actor).clipOn;
        /** @type {SpineActor} */ (this.actor).setClipping(clip);
        clipFlip = was !== /** @type {SpineActor} */ (this.actor).clipOn;
        if (clip && this.ctx.impostors) interval = Math.max(1, interval);
      }
      // a pose that cannot change (a knocked-out operator lying in its held Die pose, a frozen model) is neither re-posed
      // nor redrawn — it would draw the same pixels again; the actor's clock still runs
      const held = !clipFlip && /** @type {SpineActor} */ (this.actor).poseHeld();
      // local patch: no impostor while an unclipped model falls in (its slot is sized from the standing pose)
      if (interval > 0 && this.ctx.renderer && !(/** @type {SpineActor} */ (this.actor).mode === 'deploy' && !/** @type {SpineActor} */ (this.actor).clipped)) {
        if (clipFlip && this.imp) this.imp.dirty = true;   // masks on / off: the slot is redrawn either way
        this._updateImpostor(sc, flip, tint, animDt, interval, held);
      } else {
        if (this.imp) this._leaveImpostor();
        /** @type {SpineActor} */ (this.actor).spine.alpha = this.swapT;
        /** @type {SpineActor} */ (this.actor).spine.scale.set(sc * flip, sc * this.modelKY);
        if (held) /** @type {SpineActor} */ (this.actor).clock += animDt;
        else /** @type {SpineActor} */ (this.actor).update(animDt);
        if (this._tint !== tint) { this._tint = tint; /** @type {SpineActor} */ (this.actor).spine.tint = tint; }
      }
    }
    // the diamond is only needed while no model shows (a cross-fade keeps whatever diamond was already up); a unit whose
    // prefab draws no skeleton (`noModel`) shows none — only its effect —, nor does 望's 跟子 while its effect draws it
    if (this.bodyless || this.noModel) this.fallback.visible = false;
    else if (!spineShown) this._ensurePicture();
    if (!spineShown || this.swapT < 1) {
      const size = s * UNIT.diamond * (this.isBoss ? 1.5 : 1);
      const bob = this.alive ? Math.sin(t * 2.4 + this.bob) * s * 0.03 : 0;
      this.fallback.scale.set(size / 160);
      this.fallback.position.set(0, -s * 0.08 + bob);
      const ft = this.down || this._still ? DOWN_LOOK.tint : this.flash > 0 ? mixTint(0xffffff, 0xff8a80, this.flash) : (this.flags & UF.FROZEN ? 0x9fd4ff : 0xffffff);
      this.fallback.tint = this.overlapped ? mulTint(ft, HOME_MARK.tint) : ft;
      if (!this.alive) this.fallback.alpha = Math.max(0, this.fallback.alpha);
    }
    this.flash = Math.max(0, this.flash - dt * 6);

    // facing chevron on the ground, like the original's orange › (research 09 §1.2: prep and combat): own prep pieces
    // on the board (app.js sets _showFacing; bench pieces have none); battle / scouting allies whose dir is known
    let wedge = this._showFacing !== undefined ? this._showFacing && this.prep : this.hasDir && this.info.kind !== 'device';
    if (wedge && (this.noDir || this.bodyless)) wedge = false; // summons placed without a facing
    if (wedge && this.flying) wedge = false; // a flying ally (炎佑) has no deploy tile nor facing
    // local patch (LOCAL-PATCH.md 「전투 화면 UI」): the official ring + arrow on the ground when the art is there (facing.js)
    const facingTex = wedge && this.alive ? facingTextures(P, this.ctx.assets) : null;
    if (facingTex) {
      if (!this._facing) this._facing = new FacingMarker(P, facingTex);
      placeOnGround(this.ctx, this._facing.root, this.ctx.layers.groundFx, this.y, this.z);
      this._facing.root.visible = this.lift <= 0;
      this._facing.update(cam, this.x, this.y, this.z + 0.01, DIR_STEP[/** @type {string} */ (this.dir)] || DIR_STEP.RIGHT, alpha);
      if (this.facingArrow) this.facingArrow.visible = false;
    } else if (this._facing) this._facing.root.visible = false;
    if (wedge && this.alive && !facingTex) {
      if (!this.facingArrow) {
        this.facingArrow = new P.Sprite(fxAtlas().tex.chevron);
        this.facingArrow.anchor.set(0.5);
        this.facingArrow.tint = 0xff9c33;
        this.ctx.layers.groundFx.addChild(this.facingArrow);
      }
      placeOnGround(this.ctx, this.facingArrow, this.ctx.layers.groundFx, this.y, this.z);
      // on the ground ring, 0.36 tile out along the deploy direction; rotated to the projected direction and
      // foreshortened along it (the chevron texture points right: local x = the pointing axis)
      const [sx, sy] = DIR_STEP[/** @type {string} */ (this.dir)] || DIR_STEP.RIGHT;
      const c0 = cam.project(this.x, this.y, this.z + 0.01, FA_C);
      const fa = cam.project(this.x + 0.36 * sx, this.y + 0.36 * sy, this.z + 0.01, FA_P);
      const vx = fa.x - c0.x, vy = fa.y - c0.y;
      const len = Math.hypot(vx, vy) || 1;
      this.facingArrow.visible = this.lift <= 0;
      this.facingArrow.position.set(fa.x, fa.y);
      this.facingArrow.rotation = Math.atan2(vy, vx);
      const fs = (s * 0.22) / 64;
      const along = clamp(len / (s * 0.36 || 1), 0.35, 1.2);
      this.facingArrow.scale.set(fs * along, fs * (sy ? 1 : 0.8));
      this.facingArrow.alpha = 0.9 * alpha;
    } else if (this.facingArrow) this.facingArrow.visible = false;

    // elite ground ring: the prep stand-in for the official glow while it cannot play (render/elite-mark.js)
    const ring = this.golden && this.prep && this.goldenFallback && this.alive && this.lift <= 0;
    if (ring) {
      if (!this._eliteRing) this._eliteRing = new EliteRing(P);
      placeOnGround(this.ctx, this._eliteRing.mesh, this.ctx.layers.groundFx, this.y, this.z);
      this._eliteRing.update(cam, this.x + this.modelDX, this.y, this.z, alpha, t);
    }
    if (this._eliteRing) this._eliteRing.mesh.visible = ring;

    // keep the original short-circuit: many views never build an actor (prep chips, diamonds, tests), so the model
    // only counts when a spine is actually shown
    const actor = spineShown ? this.actor : null;
    const headTiles = this._headTiles = headTilesForUnit({
      isEnemy: this.enemyModel, isBoss: this.isBoss, spineShown,
      bounds: actor && actor.entry ? actor.entry.bounds : null,
      modelK: this.modelK, modelKY: this.modelKY,
    });
    this.screen.top = by - headTiles * s;
    const hm = this._homeMark;
    if (hm) {
      // the official prep HUD (tier chip, equip bar) stays on the character left on its tile and the carried dummy has
      // none (docs/rules/ui.md 「배치 UI」): while the mark stands the HUD is drawn at its point
      const a = /** @type {{ x: number, y: number, z: number }} */ (this._homeAt), at = cam.project(a.x, a.y, a.z, this._hudAt);   // (markHome set it)
      this._updateHud(dt, hm.p.s, hm.p.x, hm.p.y - headTiles * hm.p.s, alpha, t, at);
    } else this._updateHud(dt, s, bx, by - headTiles * s, alpha, t, this.screen);
  }

  /**
   * Viewport culling: true (and everything hidden) while the unit's body lies outside the viewport with a margin.
   * Dying units are never culled (their fade must finish and remove the view).
   * @param {number} bx @param {number} by @param {number} s @param {number} dt
   */
  _cull(bx, by, s, dt) {
    const vp = this.ctx.viewport ? this.ctx.viewport() : null;
    let off = false;
    if (vp && !(this.dying > 0) && !this.lift) {
      const m = s * 1.3;
      off = bx < -m || bx > vp.width + m || by < -m * 0.5 || by - s * 3.6 > vp.height;
    }
    if (off !== this.culled) {
      this.culled = off;
      this.root.visible = !off;
      this.hud.visible = !off;
      this.shadow.visible = !off;
      if (off) { if (this.facingArrow) this.facingArrow.visible = false; if (this._facing) this._facing.root.visible = false; if (this._eliteRing) this._eliteRing.mesh.visible = false; this.blockIcon.visible = false; }
    }
    if (off) this._offDt += dt * (this.ctx.animRate?.() || 1);
    return off;
  }

  /**
   * The elite badge (render/elite-mark.js) right of the prep tier chip, while the settings toggle `eliteBadge` is on;
   * none in battle (maintainer decision 2026-10-17).
   * @param {boolean} prep
   */
  _updateEliteBadge(prep) {
    const chip = this.chip;
    const tex = this.golden && prep && this.ctx.settings?.eliteBadge && chip && chip.visible && !this.isToken
      ? eliteBadgeTexture(this.P, typeof this.ctx.assets?.ui === 'function' ? this.ctx.assets.ui(ELITE_BADGE.ui) : null) : null;
    if (!tex) { if (this._eliteBadge) this._eliteBadge.visible = false; return; }
    if (!this._eliteBadge) {
      this._eliteBadge = new this.P.Sprite(tex);
      this._eliteBadge.anchor.set(0.5);
      this.hud.addChild(this._eliteBadge);
    }
    const b = this._eliteBadge;
    if (b.texture !== tex) b.texture = tex;
    const w = chip.height * ELITE_BADGE.width;
    b.scale.set(w / tex.width);
    b.position.set(chip.x + chip.width / 2 + w * ELITE_BADGE.gap, chip.y);
    b.visible = true;
  }

  /** `at` = the screen point of the unit the prep HUD stands on: `screen`, or its home tile's while it is dragged. @param {number} dt @param {number} s @param {number} x @param {number} y @param {number} alpha @param {number} t @param {{ x: number, y: number }} [at] */
  _updateHud(dt, s, x, y, alpha, t, at = this.screen) {
    const prep = this.prep;
    const hs = this.hudPt;   // hud_unit's point: the unit's, or its body's (uiPoint)
    const showBars = !prep && this.alive && this.info.kind !== 'item';
    const damaged = this.hp < this.maxHp - 0.5;
    const epDown = this.isToken && !!this.el && this.elementLeft() < 1;   // (`Token.get_showHpSlider`; an enemy's asks its HP alone)
    const showHp = showBars && (damaged || epDown || this.fullHpBar) && !this.noHp;
    // an ally's SP row stands without its HP bar too (the client's mask turns the two on apart: a summon at full HP)
    const spAlone = showBars && !showHp && !this.isEnemy && !this.noSp && (this.spMax > 0 || !!this.ammo);
    const bw = clamp(s * (this.isBoss ? UNIT.bossBarWidth : UNIT.barWidth), 24, this.isBoss ? 260 : 96);
    const bh = clamp(s * (this.isBoss ? 0.12 : 0.075), 3, this.isBoss ? 12 : 7);
    // a knocked-down operator's HUD is its redeploy ring alone, drawn at full strength over the greyed model
    this.hud.alpha = this._bornWait >= 0 ? 0 : this.down ? this.fadeIn : this.dying > 0 ? 0 : alpha; // local patch: bars with the body
    let sx = this.shake > 0 ? Math.sin(t * 90) * this.shake * 10 : 0;
    this.shake = Math.max(0, this.shake - dt);
    const x0 = x - bw / 2 + sx;
    let cy = y - 4;
    // local patch (LOCAL-PATCH.md 「전투 화면 UI」): allies draw the official bars under their feet, screen-fixed (hud-bars.js)
    const lp = !!this.lpBars;
    let lpBottom = 0;
    // HP
    this.hpBg.visible = this.hpFill.visible = this.hpGhost.visible = showHp && !lp;
    const k = this.maxHp > 0 ? clamp(this.hp / this.maxHp, 0, 1) : 0;
    const g = this.ghost = Math.max(k, this.ghost - dt * 0.9);   // (followed while the bar is hidden too: the first loss shown starts from the HP before it)
    if (showHp || (lp && spAlone)) {
      if (lp && this.enemyHud) {
        // (an enemy's SP is its bullets: sim/content/enemies/helpers.js spAmmo)
        lpBottom = /** @type {EnemyBars} */ (this.lpBars).update(hs.x, hs.y, hudU(this.ctx), hudWorld(this.ctx), dt * (this.ctx.animRate?.() || 1),
          { hp: k, ghost: g, cast: this.bsp?.[2] ?? null, ammo: this.spMax > 0 && !this.noSp ? [this.sp, this.spMax] : null, sp: this.bsp ? clamp(this.bsp[0] / this.bsp[1], 0, 1) : null }, this.ctx.assets);
      } else if (lp) {
        // the bullet bar whenever the sim lists it (b.snap `ammo`, sim local-hud.js bulletView): a running ammo skill, or a
        // bullet-mode skill while it is affecting — a passive one (琳琅诗怀雅's coins) carries no UF.SKILL
        const u = hudU(this.ctx), active = (!!(this.flags & UF.SKILL) && !this.info.skillToggle) || this.lifeCast;
        const sp = this.spMax > 0 && !this.noSp ? clamp(this.sp / this.spMax, 0, 1) : null;
        const bar = shieldedBar(this.hp, this.maxHp, g * this.maxHp, /** @type {number} */ (this.barrier));
        lpBottom = /** @type {AllyBars} */ (this.lpBars).update(hs.x + sx, hs.y, u, { hp: showHp ? bar.hp : null, ghost: bar.ghost, split: bar.split, sp, cast: active, ammo: this.ammo, overload: this.overload, overloaded: this.overloaded }, this.ctx.assets);      }
      this.hpBg.position.set(x0 - 1, cy); this.hpBg.width = bw + 2; this.hpBg.height = bh + 2;
      this.hpGhost.position.set(x0, cy); this.hpGhost.width = bw * g; this.hpGhost.height = bh;
      this.hpFill.position.set(x0, cy); this.hpFill.width = bw * k; this.hpFill.height = bh;
      if (!this.isEnemy) this.hpFill.tint = k < 0.3 ? COLORS.hpAllyLow : COLORS.hpAlly;
    } else if (lp) /** @type {AllyBars | EnemyBars} */ (this.lpBars).hide();
    // a barrier is a share of an ally's HP bar (hud-bars.js shieldedBar) and nothing else here: the client's UIHudEnemyHpSlider
    // sets hpToShow / maxHp alone, and a hit-count 护盾 layer has no amount (BlockDamage `_showShieldUI` false) — those show by
    // their buff's effect on the body and the block's parry (fxstatus.js, fxgame.js parryFx; docs/rules/ui.md 「전투 화면 UI」)
    // the official stored-charge mark over the unit (hud-bars.js SkillMark): an AUTO skill of several charges, while one is stored
    if (this.lpMark) { if (showBars && /** @type {number} */ (this.charge) > 0) this.lpMark.update(hs.x + sx, hs.y, hudU(this.ctx), /** @type {number} */ (this.charge), this.ctx.assets, this); else this.lpMark.hide(); }
    // a 猎手's rounds beside it (hud-bars.js HunterBar), made with the first ones it shows
    if (this.hunt && !this.lpHunter) { this.lpHunter = new HunterBar(this.P, this.hud); this.lpHunter.anchor = /** @type {number} */ (this.hudAnchor); }
    if (this.lpHunter) {
      if (!showBars) this.lpHunter.hide();
      else if (this.lpHunter.update(hs.x + sx, hs.y, hudU(this.ctx), dt * (this.ctx.animRate?.() || 1), this.hunt, this.ctx.assets)) this.ctx.hudFx?.(HUNTER_BAR.fx[0], HUNTER_BAR.fx[1], this.lpHunter.at, this.id);
    }
    // SP
    const showSp = showBars && this.spMax > 0 && !this.noSp; // (an enemy sends SP only for its bullets: sim/content/enemies/helpers.js spAmmo)
    this.spBg.visible = this.spFill.visible = showSp && !lp; // local patch: allies' SP is in their official bars
    const spH = Math.max(2, bh * 0.6);
    let ready = false;
    if (showSp) {
      const active = (!!(this.flags & UF.SKILL) && !this.info.skillToggle) || this.lifeCast;
      const k = clamp(this.sp / this.spMax, 0, 1);
      ready = !active && k >= 0.999 && !this.isEnemy && !lp; // local patch: bullets, not a charged skill; no glow on the official bars
      const sy = cy + bh / 2 + spH / 2 + 1.5;
      this.spBg.position.set(x0 - 1, sy); this.spBg.width = bw + 2; this.spBg.height = spH + 2;
      this.spFill.position.set(x0, sy); this.spFill.width = bw * k; this.spFill.height = spH;
      this.spFill.tint = active ? COLORS.spActive : ready ? COLORS.spReady : COLORS.sp;
      this._spY = sy;
    }
    this.spGlow.visible = ready;
    if (ready) {
      const pulse = 0.55 + 0.35 * Math.sin(t * 6);
      this.spGlow.position.set(x0 + bw, this._spY);
      this.spGlow.scale.set((spH * 5) / 128);
      this.spGlow.alpha = pulse;
    }
    // tier chip (left of the bars in battle; above the head in prep)
    if (this.chip) {
      // local patch (LOCAL-PATCH.md 「전투 화면 UI」): no chip in battle (official); in prep the official autochess_level_N
      // sprite at `shop_hud`'s place when the local client art is installed (hud-bars.js PREP_CHIP)
      const off = prep ? prepChip(this.P, this.ctx.assets, this.tier) : null;
      if (off) {
        const u = hudU(this.ctx);
        if (this.chip.texture !== off.tex) this.chip.texture = off.tex;
        this.chip.scale.set(off.k * u);
        this.chip.visible = this.alive;
        this.chip.position.set(at.x + PREP_CHIP.x * u, hudAnchorY(at.y, u, this.hudAnchor) - PREP_CHIP.y * u);
      } else {
      if (this.chip.texture !== this._chipTex) this.chip.texture = this._chipTex;
      const cs = clamp(s * (prep ? 0.24 : 0.19), 11, 28) / 44;
      this.chip.scale.set(cs);
      this.chip.visible = this.alive && (prep || !lp);
      if (prep) this.chip.position.set(x, y - this.chip.height / 2 + 2);
      else this.chip.position.set(x0 - this.chip.width / 2 - 1, cy + (showSp ? spH / 2 : 0));
      }
    }
    this._updateEliteBadge(prep);
    // status icons row above the bars
    const icons = this._iconKeys();
    const isz = clamp(s * 0.26, 12, 26);
    const iy = cy - bh / 2 - isz / 2 - 3;
    for (let i = 0; i < /** @type {PIXI.Sprite[]} */ (this.icons).length; i++) {
      const ic = /** @type {PIXI.Sprite[]} */ (this.icons)[i];
      const key = icons[i];
      if (!key || !this.alive || prep) { ic.visible = false; continue; }
      const tex = statusTexture(key);
      if (!tex) { ic.visible = false; continue; }
      ic.texture = tex;
      ic.visible = true;
      ic.width = ic.height = isz;
      ic.position.set(x - ((icons.length - 1) * (isz + 2)) / 2 + i * (isz + 2), iy);
    }
    // element gauge row under the bars (b.snap `elem`); redeploy ring above a knocked-down operator (b.snap `down`)
    if (lp) { // local patch: the official element ring at the feet (hud-bars.js ElementRing); without its art the row under the bars
      const u = hudU(this.ctx), w = (this.enemyHud ? 105 : 125) * u, side = this.enemyHud ? 'enemy' : 'ally';
      const want = showBars && !!this.el;
      // 2026-11-15: the row stands in only where the ring's art cannot come ('none'); while it loads, neither
      const art = want && !this._elRing ? epRingState(this.P, this.ctx.assets, side) : null;
      if (art === 'ready') { this._elRing = new ElementRing(this.P, this.hud, side); this._elRing.anchor = /** @type {number} */ (this.hudAnchor); if (this.enemyHud) this._elRing.giant = /** @type {EnemyBars} */ (this.lpBars).giant; }
      const ring = want && !!this._elRing && this._elRing.update(this.ctx.assets, /** @type {string} */ (this.el), this.elementLeft(), this.elementCooling(), hs.x, hs.y, u, dt, hudWorld(this.ctx));
      if (!ring && this._elRing) this._elRing.hide();
      this._updateElementBar(want && !ring && art !== 'loading', lpBottom ? /** @type {{ box: BarBox }} */ (this.lpBars).box.x0 : hs.x - w / 2, lpBottom ? /** @type {{ box: BarBox }} */ (this.lpBars).box.w : w,
        lpBottom || hudAnchorY(hs.y, u, this.hudAnchor) + 59 * u, 7 * u, s, t);
    }
    else this._updateElementBar(showBars && !!this.el, x0, bw, cy + bh / 2 + (showSp ? spH + 1.5 : 0) + 1, spH, s, t);
    this._updateDownRing(!prep && !!this.down && !this.alive, x, hs.y - DOWN_LOOK.height * s, s, t);
    // blocked marker at the feet (enemies held by a blocker)
    const blocked = !prep && this.alive && this.isEnemy && (this.flags & UF.BLOCKED);
    this.blockIcon.visible = !!blocked;
    if (blocked) {
      const f = this.screen;
      this.blockIcon.position.set(f.x + (this.visFacing < 0 ? -1 : 1) * s * 0.34, SH_P.y - s * 0.04);
      this.blockIcon.scale.set(clamp(s * 0.22, 9, 22) / 32 * (this.visFacing < 0 ? -1 : 1), clamp(s * 0.22, 9, 22) / 32);
      this.blockIcon.alpha = 0.85 * alpha;
    }
    // count badge & item pips (prep)
    if (this.countText && this.countText.visible) {
      const plate = tokenCountPlate(this.P, this.ctx.assets);
      if (!!plate !== this._countOnPlate) { // the outline only without the plate (one re-raster when the art lands)
        this._countOnPlate = !!plate;
        this.countText.style = plate ? { ...COUNT_STYLE } : { ...COUNT_STYLE, ...COUNT_OUTLINE };
      }
      if (plate) {
        const u = hudU(this.ctx), T = PREP_TOKEN;
        const cx = at.x + T.x * u, cy = hudAnchorY(at.y, u, this.hudAnchor) - T.y * u;
        if (this.countPlate.texture !== plate) this.countPlate.texture = plate;
        this.countPlate.visible = true;
        this.countPlate.width = T.w * u; this.countPlate.height = T.h * u;
        this.countPlate.position.set(cx, cy);
        this.countText.scale.set(T.font * u / COUNT_STYLE.fontSize);
        this.countText.position.set(cx, cy);
      } else {
        this.countPlate.visible = false;
        this.countText.scale.set(clamp(s / 90, 0.5, 1.2));
        this.countText.position.set(x + s * 0.32, at.y - s * 0.12);
      }
    } else if (this.countPlate) this.countPlate.visible = false;
    // local patch (LOCAL-PATCH.md 「전투 화면 UI」): in prep the official equip bar stands for the item pips when installed
    const eqTex = prep && this._equip?.length && this.alive ? equipTextures(this.P, this.ctx.assets) : null;
    // an operator with more than two equipment slots (规程's “暴躁铁皮” 4 / 6) shows no pill at all in the official game (CN player
    // report 2026-11-14; maintainer decision 2026-11-14) — nor the old item pips in its place
    const bar = eqTex && !(/** @type {number} */ (this._equipSlots) > 2);   // (no setEquip yet: undefined, not > 2)
    if (bar && !this._equipBar) { this._equipBar = new EquipBar(this.P, this.hud); this._equipBar.anchor = /** @type {number} */ (this.hudAnchor); }
    if (bar) /** @type {EquipBar} */ (this._equipBar).update(at.x, at.y, hudU(this.ctx), /** @type {boolean[]} */ (this._equip), eqTex, this._equipSlots);
    else if (this._equipBar) this._equipBar.hide();
    for (let i = 0; i < /** @type {PIXI.Sprite[]} */ (this.itemPips).length; i++) {
      const pip = /** @type {PIXI.Sprite[]} */ (this.itemPips)[i];
      const ps = clamp(s * 0.26, 12, 30);
      pip.width = pip.height = ps;
      pip.position.set(at.x - s * 0.36 + i * (ps + 1), at.y - s * 0.05);
      pip.visible = this.alive && !eqTex; // local patch: the equip bar instead
    }
  }

  /** True while the shown gauge is in its 爆发冷却 (b.snap `elem` carries the cooldown's end and length). */
  elementCooling() {
    return !!this.el && this.elDur > 0 && this.elUntil > 0;
  }

  /**
   * The share of the element bar drawn (0..1): the remaining 元素值 (1 − fill), or during a 爆发冷却 the part of the
   * cooldown already run (the bar refills to full, PRTS 元素 "元素条显示缓慢恢复至上限"). 0 without a gauge.
   */
  elementLeft() {
    if (!this.el) return 0;
    if (this.elementCooling()) return clamp(1 - (this.elUntil - this.gameT) / this.elDur, 0, 1);
    return clamp(1 - this.elFill, 0, 1);
  }

  /**
   * Element gauge row (see header) under the bars spanning x0 … x0 + bw, its top at `top`: the element's disc at the
   * left (operators with its glyph; enemies plain, × EL_BAR.enemy) and, beside it to the bars' right end, a bar of
   * `elementLeft()` on a dark track `h` px tall — white for the 元素值 left; in the element's colour, the disc pulsing
   * (clock `t`), while it refills over a 爆发冷却. Built on the first gauge, hidden while there is none.
   * @param {boolean} show @param {number} x0 @param {number} bw @param {number} top @param {number} h @param {number} s @param {number} [t]
   */
  _updateElementBar(show, x0, bw, top, h, s, t = 0) {
    let r = this._elBar;
    if (!show) { if (r) r.root.visible = false; return; }
    const tex = hudRings();
    if (!r) {
      const P = this.P;
      const root = new P.Container();
      const bg = bar(P, root, COLORS.hpBack, 0.85);
      const fill = bar(P, root, 0xffffff);
      const disc = new P.Sprite(tex.disc.burn);
      disc.anchor.set(0.5);
      root.addChild(disc);
      r = this._elBar = { root, disc, bg, fill };
      this.hud.addChild(root);
    }
    const d = clamp(s * EL_BAR.icon, EL_BAR.min, EL_BAR.max) * (this.isEnemy ? EL_BAR.enemy : 1);
    const cy = top + EL_BAR.gap + d / 2;
    r.disc.texture = (this.isEnemy ? tex.discEnemy : tex.disc)[/** @type {string} */ (this.el)] || tex.disc.burn;
    r.disc.width = r.disc.height = d / HUD_DISC;   // the disc fills HUD_DISC of its atlas cell
    r.disc.position.set(x0 + d / 2, cy);
    const bx = x0 + d + 2, w = Math.max(4, x0 + bw - bx);
    r.bg.position.set(bx - 1, cy); r.bg.width = w + 2; r.bg.height = h + 2;
    const k = this.elementLeft();
    r.fill.visible = k > 0;
    r.fill.position.set(bx, cy); r.fill.width = w * k; r.fill.height = h;
    if (this.elementCooling()) {
      r.fill.tint = (/** @type {Readonly<Record<string, { tint: number } | undefined>>} */ (ELEMENT_RING)[/** @type {string} */ (this.el)] || ELEMENT_RING.burn).tint;
      r.disc.alpha = EL_BAR.pulse + (1 - EL_BAR.pulse) * (0.5 + 0.5 * Math.cos(t * Math.PI * 2 * EL_BAR.pulseHz));
    } else {
      r.fill.tint = 0xffffff;
      r.disc.alpha = 1;
    }
    r.root.visible = true;
  }

  /**
   * Redeploy ring above a knocked-down operator (see header), centred on (cx, cy): a mint arc filling as its respawn
   * timer runs with the seconds left; a full pulsing amber ring with "DP" / red ring with "!" once it only waits.
   * @param {boolean} show @param {number} cx @param {number} cy @param {number} s @param {number} t
   */
  _updateDownRing(show, cx, cy, s, t) {
    let r = this._downRing;
    // the official countdown (hud-bars.js RespawnHud) when its art is installed: the time left drains clockwise, no
    // number; cost_lack while it waits for DP; nothing once the card is ready (the client's readyToSpawn: no tile check)
    const rt = show ? respawnTextures(this.P, this.ctx.assets) : null;
    if (rt) {
      if (r) r.root.visible = false;
      const h = this._respawnHud || (this._respawnHud = new RespawnHud(this.P, this.hud));
      h.anchor = /** @type {number} */ (this.hudAnchor);
      const dn = /** @type {DownState} */ (this.down), u = hudU(this.ctx);   // (`show`: it is down)
      if (dn.state === DOWN_STATE.COUNTING) h.update(this.screen.x, this.screen.y, u, dn.total > 0 ? Math.max(0, dn.until - this.gameT) / dn.total : 0, rt);
      else if (dn.state === DOWN_STATE.WAIT_DP) h.update(this.screen.x, this.screen.y, u, null, rt);
      else h.hide();
      return;
    }
    if (this._respawnHud) this._respawnHud.hide();
    if (!show) { if (r) r.root.visible = false; return; }
    const tex = hudRings();
    if (!r) {
      const P = this.P;
      const root = new P.Container();
      const mk = (/** @type {PIXI.Texture} */ tx) => { const sp = new P.Sprite(tx); sp.anchor.set(0.5); root.addChild(sp); return sp; };
      const disc = mk(tex.downDisc), track = mk(tex.track), arc = mk(tex.arcs[0]);
      const text = mk(P.Texture.EMPTY);
      r = this._downRing = { root, disc, track, arc, text, label: null, res: 0 };
      this.hud.addChild(root);
    }
    const dn = /** @type {DownState} */ (this.down);   // (`show`: it is down)
    const counting = dn.state === DOWN_STATE.COUNTING;
    const left = Math.max(0, dn.until - this.gameT);
    r.arc.texture = ringArc(counting ? (dn.total > 0 ? clamp(1 - left / dn.total, 0, 1) : 1) : 1);
    const color = DOWN_LOOK.ring[dn.state] ?? DOWN_LOOK.ring[DOWN_STATE.COUNTING];
    r.arc.tint = color;
    const label = counting ? String(Math.ceil(left - 1e-6)) : dn.state === DOWN_STATE.WAIT_DP ? 'DP' : '!';
    const res = this.ctx.renderer?.resolution || 1;
    if (r.label !== label || r.res !== res) {
      r.label = label;
      r.res = res;
      r.text.texture = downLabel(label, counting ? '#ffffff' : '#' + color.toString(16).padStart(6, '0'), res);
    }
    const d = clamp(s * DOWN_LOOK.size, 22, 52);
    const k = d / tex.size;
    r.disc.scale.set(k); r.track.scale.set(k); r.arc.scale.set(k);
    r.text.scale.set((d * (label.length > 2 ? 0.34 : 0.44)) / 32);
    r.root.position.set(cx, cy);
    r.root.alpha = counting ? 1 : 0.72 + 0.28 * Math.sin(t * 5);
    r.root.visible = true;
  }

  // ---- impostor mode (crowded fields, clipped skeletons): the skeleton is rendered into a slot of the shared
  // impostor atlas (render/impostor.js) every `interval` frames (staggered per unit; every frame for clipped
  // skeletons, whose stencil masks must stay out of the main pass) and shown as one sprite. Without a free atlas
  // slot the unit keeps a private RenderTexture (same visuals, one extra framebuffer switch).

  _impBox() {
    // the box holds every pose seen so far: each clip's local bounds are watched through its first play and a pose
    // reaching past the box grows it (maintainer report 2026-10-12: the box was the first pose's only, so 안젤리나 더 멜로우
    // 위시's S2 staff and take-off were cut off at its edge — a straight cut that read as a raised tile drawn over her; any
    // skill pose reaching farther than the idle one was cut the same way). The falling-in Start is not watched (its
    // height is the deploy room of _renderImpostor)
    const a = /** @type {SpineActor} */ (this.actor), clip = a.current || '';   // (an impostor draws a model)
    const seen = this._boxClips || (this._boxClips = new Map());
    let until = seen.get(clip);
    if (until === undefined) { until = clip ? a.clock + Math.min(6, a.dur(clip) || 0) : -Infinity; seen.set(clip, until); }
    if (this._box && (a.mode === 'deploy' || !(a.clock <= until))) return this._box;
    // (typed as the bounds: a failed read leaves null, which makes `ok` false, and `b` is read only where `ok` holds)
    /** @type {LocalBounds} */
    let b;
    try { b = a.spine.getLocalBounds(); } catch { b = /** @type {LocalBounds} */ (/** @type {unknown} */ (null)); }
    const ok = b && Number.isFinite(b.width) && b.width > 10 && b.height > 10;
    const e = this._boxExt;
    if (this._box && (!ok || (e && b.x >= e.x0 && b.y >= e.y0 && b.x + b.width <= e.x1 && b.y + b.height <= e.y1))) return this._box;
    let x0 = -220, y0 = -420, x1 = 220, y1 = 40;
    if (ok) {
      const u = this._boxExt = e ? { x0: Math.min(e.x0, b.x), y0: Math.min(e.y0, b.y), x1: Math.max(e.x1, b.x + b.width), y1: Math.max(e.y1, b.y + b.height) }
        : { x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height };
      const w = u.x1 - u.x0, h = u.y1 - u.y0;
      const padX = Math.max(60, w * 0.3), padY = Math.max(50, h * 0.22);
      x0 = Math.min(u.x0 - padX, -140); x1 = Math.max(u.x1 + padX, 140);
      y0 = Math.min(u.y0 - padY, -260); y1 = Math.max(u.y1 + padY * 0.4, 30);
    }
    /** @type {ImpBox | null | undefined} */
    this._box = { x0, y0, w: x1 - x0, h: y1 - y0 };
    return this._box;
  }

  /** @param {number} sc @param {number} flip @param {number} tint @param {number} animDt @param {number} interval @param {boolean} [held] */
  _updateImpostor(sc, flip, tint, animDt, interval, held = false) {
    const P = this.P;
    const atlas = this.ctx.impostors || null;
    if (!this.imp) {
      const sprite = new P.Sprite(P.Texture.EMPTY);
      if (/** @type {SpineActor} */ (this.actor).spine.parent) /** @type {SpineActor} */ (this.actor).spine.parent.removeChild(/** @type {SpineActor} */ (this.actor).spine);
      if (atlas) atlas.park(/** @type {SpineActor} */ (this.actor).spine);
      this.body.addChild(sprite);
      /** @type {Impostor | null} */
      this.imp = { sprite, slot: null, rt: null, sc: 0, acc: 0, phase: (Math.random() * 64) | 0, dirty: true, last: 0 };
    }
    const imp = /** @type {Impostor} */ (this.imp);   // (made above)
    imp.acc += animDt;
    const frame = this.ctx.frameNo ? this.ctx.frameNo() : 0;
    // the view's slot in this frame's update order (app.js impostorSlot) spreads the refreshes evenly over the interval;
    // a context without slots keeps the random phase. A unit whose slot keeps moving with the frame (the units before it
    // culled on and off in step) is still refreshed after 2 intervals at the latest.
    const turn = this.ctx.impostorSlot ? this.ctx.impostorSlot() : imp.phase;
    const rescale = Math.abs(sc - imp.sc) > imp.sc * 0.12;
    // a held pose (SpineActor.poseHeld) keeps the image its slot already shows; only its clock moves on. It is still
    // redrawn every HELD_REDRAW_FRAMES: a slot's pixels live in a render texture, which a lost and restored WebGL context
    // (a phone short of memory, a tab switch) gives back blank, and nothing else would draw the lying model again
    const still = held && !imp.dirty && !rescale && frame - imp.last < HELD_REDRAW_FRAMES;
    if (still) { /** @type {SpineActor} */ (this.actor).clock += imp.acc; imp.acc = 0; }
    const due = !still && (imp.dirty || interval <= 1 || (frame + turn) % interval === 0 || frame - imp.last >= 2 * interval || rescale);
    if (due) {
      /** @type {SpineActor} */ (this.actor).update(imp.acc);
      imp.acc = 0;
      imp.dirty = false;
      imp.last = frame;
      this._renderImpostor(sc, atlas);
    }
    const k = imp.sc > 0 ? sc / imp.sc : 1;
    imp.sprite.scale.set(k * flip, k);
    imp.sprite.alpha = this.swapT;
    imp.sprite.tint = tint;
  }

  /** @param {number} sc @param {ImpostorAtlas | null} atlas */
  _renderImpostor(sc, atlas) {
    const P = this.P, R = this.ctx.renderer, imp = /** @type {Impostor} */ (this.imp);   // (_updateImpostor made it)
    const yK = this.modelKY; // the vertical stretch is baked into the impostor (the flip is the sprite's)
    let box = this._impBox();
    // local patch: a clipped model stays an impostor while it falls in — room for its Start clip's height above (≤ 7 H)
    if (/** @type {SpineActor} */ (this.actor).mode === 'deploy') box = { x0: box.x0, y0: box.y0 - box.h * 7, w: box.w, h: box.h * 8 };
    const w = Math.max(8, Math.ceil(box.w * sc)), h = Math.max(8, Math.ceil(box.h * sc * yK));
    const sp = /** @type {SpineActor} */ (this.actor).spine;
    sp.alpha = 1;
    if (this._tint !== 0xffffff) { this._tint = 0xffffff; sp.tint = 0xffffff; }
    const ox = -box.x0 * sc, oy = -box.y0 * sc * yK;
    if (atlas) {
      let slot = imp.slot;
      const clip = !!(/** @type {SpineActor} */ (this.actor).clipped && /** @type {SpineActor} */ (this.actor).clipOn);
      if (!slot || w > slot.w || h > slot.h || w < slot.w * 0.6 || h < slot.h * 0.6 || slot.clip !== clip) {
        if (slot) atlas.free(slot);
        slot = imp.slot = atlas.alloc(w, h, { clip });
        if (slot && imp.rt) { imp.rt.destroy(true); imp.rt = null; }
      }
      if (slot) {
        atlas.draw(slot, sp, { a: sc, d: sc * yK, tx: ox, ty: oy });
        if (imp.sprite.texture !== slot.tex) imp.sprite.texture = slot.tex;
        imp.sprite.anchor.set(ox / slot.w, oy / slot.h);
        imp.sc = sc;
        return;
      }
    }
    // private render target (no atlas / atlas full)
    let rt = imp.rt;
    if (!rt || w > rt.width || h > rt.height || w < rt.width * 0.6 || h < rt.height * 0.6) {
      if (rt) rt.destroy(true);
      rt = imp.rt = P.RenderTexture.create({ width: Math.ceil(w / 8) * 8, height: Math.ceil(h / 8) * 8, resolution: R.resolution });
      imp.sprite.texture = rt;
    }
    const parent = sp.parent;
    sp.position.set(0, 0);
    sp.scale.set(1, 1);
    sp.visible = true;
    const m = this._m || (this._m = new P.Matrix());
    m.set(sc, 0, 0, sc * yK, ox, oy);
    try { R.render(sp, { renderTexture: rt, clear: true, transform: m }); } catch { /* lost context etc. */ }
    if (parent === atlas?.parked) sp.visible = false;
    imp.sprite.anchor.set(ox / rt.width, oy / rt.height);
    imp.sc = sc;
  }

  _leaveImpostor() {
    const imp = this.imp;
    this.imp = null;
    if (!imp) return;
    const atlas = this.ctx.impostors || null;
    if (imp.slot && atlas) atlas.free(imp.slot);
    imp.sprite.destroy();
    if (imp.rt) imp.rt.destroy(true);
    if (this.actor && this.actor.spine) {
      if (atlas) atlas.unpark(this.actor.spine);
      this.actor.spine.visible = true;
      this.actor.spine.position.set(0, 0);
      this.body.addChild(this.actor.spine);
    }
  }

  _iconKeys() {
    const out = ICON_TMP;
    out.length = 0;
    const f = this.flags;
    const push = (/** @type {string | null | undefined} */ k) => { if (k && !out.includes(k) && out.length < 4) out.push(k); };
    // The official game draws no status icons: its buffs show their own effects (fxstatus.js). The icons stand in only
    // while the effect layer is off (quality 'low', no WebP, no extracted effects: `_statusIcons`, set each frame by
    // fxstatus.js syncStatusFx; maintainer decision 2026-10-14)
    if (this._statusIcons === false) return out;
    if (f & UF.FROZEN) push('freeze');
    else if (f & UF.STUNNED) push('stun');
    if (f & UF.SLEEP || this.statuses.has('nightmare')) push('sleep');   // (噩梦: no flag of its own, the closest drawn icon)
    if (f & UF.COLD && !(f & UF.FROZEN)) push('cold');
    // local patch (maintainer report 2026-10-07, official capture: 望's stones carry no badge; then "소환물 위에 붙어 있는 노란 방패
    // 모양 아이콘을 제거해줘"): no shield icon over a summon — a trap's standing invulnerability is no status, and the view
    // cannot tell a skill's short one from it (only the UF.INVULN flag) [추정: summons show none]
    if (f & UF.INVULN && !this.isToken) push('invuln');
    if (f & UF.STEALTH) push(f & UF.CAMOU ? 'camou' : 'stealth'); // local patch: 迷彩 (위장) has its own icon
    for (const k of this.statuses) {
      if (out.length >= 4) break;
      if (k === 'skill') continue;
      // a burst's lock ('burnBurst', 'neuralBurst' … — the 爆发冷却) is shown by the element gauge row under the bars
      // (b.snap `elem`); only a feed without gauges (an older recording) shows it as a status
      if (this.el && k.endsWith('Burst')) continue;
      if (statusIconSuppressed(k, this.statuses)) continue; // 折射 while silenced
      const icon = statusIconKey(k);
      // flag-driven states are authoritative (a stale 'stun' status must not outlive the flag)
      if (!icon || icon === 'stun' || icon === 'freeze' || icon === 'sleep' || icon === 'stealth' || icon === 'invuln') continue;
      if (icon === 'camou') continue; // local patch: flag-driven too (UF.CAMOU)
      if (icon === 'cold' && (f & UF.FROZEN)) continue;
      push(icon);
    }
    return out;
  }

  /** Canvas-space bounds (CSS px) of the body: 0.7 tile wide, from its head (UNIT.headroom; enemies: their model) down
   * to just below the feet — tooltips and overlays (view.pieceScreenRect), not picking (render/pick.js is by tile). */
  bounds() {
    const s = this.screen.s || 1;
    const h = (this._headTiles || UNIT.headroom) * s;
    const w = s * 0.7;
    return { x: this.screen.x - w / 2, y: this.screen.y - h, width: w, height: h + s * 0.1 };
  }

  /** @param {unknown} on */
  setHover(on) { this.hovered = !!on; }

  /**
   * Leave the view's picture on the tile it stands on, greyed and outlined, while it is dragged away and its direction
   * chosen (render/home-mark.js; render/app.js keeps it until the piece is let go); again only after clearHome.
   */
  markHome() {
    if (this.destroyed || this._homeMark) return;
    const cam = this.ctx.cam?.();
    const s = this.screen.s;
    if (!this.placed || !cam) return;
    const at = { x: this.x + this.modelDX + /** @type {number} */ (this.faceDX), y: this.y + /** @type {number} */ (this.modelDY), z: this.z + /** @type {number} */ (this.modelDZ) + this.hover };
    this._homeMark = HomeMark.draw(this.P, this.ctx.renderer, this.body, at, s, this.ctx.layers.units);
    if (!this._homeMark) return;
    this._homeMark.place(cam, unitDepthKey(cam, at.x, at.y, 0));
    // the point the HUD stands on (`screen` of the unit at home, without the drag's lift): update → _updateHud
    this._homeAt = { x: this.x, y: this.y, z: this.z + this.hover };
    if (!this._hudAt) this._hudAt = /** @type {Projected} */ ({ x: 0, y: 0, s: 0 });
  }

  clearHome() {
    if (this._homeMark) { this._homeMark.destroy(); this._homeMark = null; }
  }

  /**
   * Grey the model while another piece is held on its tile for the direction step (the client's `_DoBattleOverlap`:
   * the body colour times `_overlapColor`, no outline — render/app.js holdPiece); false gives the colour back.
   */
  /** @param {unknown} on */
  setOverlap(on) { this.overlapped = !!on; }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this._dropActor();
    this.clearHome();
    this.shadow.destroy();
    this.blockIcon.destroy();
    if (this.facingArrow) this.facingArrow.destroy();
    if (this._facing) this._facing.destroy(); // local patch
    if (this._eliteRing) this._eliteRing.destroy();
    if (this.countText) _countTexts.delete(this.countText);
    this.hud.destroy({ children: true });
    this.root.destroy({ children: true });
  }
}

const SH_P = { x: 0, y: 0, s: 0, depth: 0 };
const SH_Q = { x: 0, y: 0, s: 0, depth: 0 };
const FA_P = { x: 0, y: 0, s: 0, depth: 0 };
const FA_C = { x: 0, y: 0, s: 0, depth: 0 };
const LG_P = { x: 0, y: 0, s: 0, depth: 0 };
/** @type {string[]} */
const ICON_TMP = [];

/**
 * Unit-layer zIndex of a unit / piece whose feet are at (x, y): farther rows first (so raised block rows, keyed by
 * tiles.rowDepthKey, hide units behind them); lifted (dragged) pieces on top; ties broken by column.
 * @param {Camera} cam @param {number} x @param {number} y @param {number} [lift]
 */
export function unitDepthKey(cam, x, y, lift = 0) {
  // +40 (< one row of depth at the official 30° pitch, 100·sin 30° = 50): a lifted piece never ties with the unit one
  // row in front of it (a tie flickers with the column tie-break)
  return -cam.depthOf(x, y, 0) * 100 + (lift > 0 ? 40 : 0) + x * 0.001;
}

/** Multiply two tints channel by channel (a colour modified by another, as Unit.ModifyDefaultColor does). @param {number} a @param {number} b */
function mulTint(a, b) {
  const r = ((a >> 16) & 255) * ((b >> 16) & 255), g = ((a >> 8) & 255) * ((b >> 8) & 255), c = (a & 255) * (b & 255);
  return (Math.round(r / 255) << 16) | (Math.round(g / 255) << 8) | Math.round(c / 255);
}

/** @param {number} a @param {number} b @param {number} k */
function mixTint(a, b, k) {
  const t = clamp(k, 0, 1);
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return ((ar + (br - ar) * t) << 16) | ((ag + (bg - ag) * t) << 8) | ((ab + (bb - ab) * t) | 0);
}

/** Attack interval from data (bat × 100 / aspd), game seconds. @param {ViewCtx} ctx @param {UnitInfo} info */
function defaultInterval(ctx, info) {
  try {
    const rec = ctx.lookupDef ? ctx.lookupDef(info) : null;
    const st = rec?.stats;
    if (st && /** @type {number} */ (st.bat) > 0) return clamp((/** @type {number} */ (st.bat) * 100) / (/** @type {number} */ (st.aspd) > 0 ? /** @type {number} */ (st.aspd) : 100), 0.2, 6);
  } catch { /* ignore */ }
  return 1.2;
}

// =============================================================================================================

/**
 * Hand item: the item's equipment model (the client's Spine model of its trap prefab — render/item-models.js, a still
 * snapshot shared by every view of the same model) standing on its slot, else — no extracted model, still loading, or
 * one of the magic items whose prefab draws none — an icon plate floating above it.
 * While dragged (`holdAt`, render/app.js moveDragVisual) the item stays in its slot ringed in COLORS.heldOutline and an
 * outline-less copy with its own shadow follows the pointer, the pointer at the copy's lower right (the model's box: its
 * right edge and its bottom), as on the official prep screen (CN recording 2026-11-11, docs/rules/render.md 「손 칸 장비
 * 모델」); it drops on (and equips the unit on) the tile under the pointer, the item flying there from the copy.
 * The model's size is the prefab's (the standard 0.27 character scale = UNIT.modelScale), standing still on the ground
 * like the prefab's single 0 s Default clip — on the floor and not bobbing, as on the official prep screen (maintainer
 * check 2026-11-11).
 * An elite (golden) item wears the elite glow in the prep like an elite operator (render/fxgolden.js — the client's
 * CreateDummy runs _CreateGoldEffectIfNeed for every chess type), else the gold ground ring while the glow cannot play.
 * It wears the operators' prep tier chip (I–VI) at their place over its point (`chip`, update).
 */
export class ItemView {
  /** @param {ViewCtx} ctx @param {UnitInfo} info */
  constructor(ctx, info) {
    const P = ctx.P;
    this.ctx = ctx; this.P = P;
    this.info = { ...info };
    this.id = info.id; this.uid = info.uid ?? null;
    this.x = info.x || 0; this.y = info.y || 0; this.z = 0;
    this.alive = true; this.remove = false; this.lift = 0; this.dimmed = false;
    // the elite glow (fxgolden.js syncGoldenFx): a hand item is a prep piece
    this.isItem = true; this.prep = true; this.isEnemy = false; this.isToken = false;
    this.golden = !!info.golden;
    this.goldenFallback = false;
    this._eliteRing = null;
    this.bob = Math.random() * 6;
    this.screen = /** @type {Projected & { top: number }} */ ({ x: 0, y: 0, s: 1, top: 0 });
    this.placed = false;
    this.shadow = new P.Sprite(ctx.shadowTex || shadowTexture());
    this.shadow.anchor.set(0.5);
    ctx.layers.shadow.addChild(this.shadow);
    this.root = new P.Container();
    ctx.layers.units.addChild(this.root);
    this.plate = new P.Sprite(itemTexture(String(info.defId || 'item'), null, info.color || 0x9aa5a0));
    this.plate.anchor.set(0.5, 1);
    this.root.addChild(this.plate);
    this.info.icon = null;
    this.setIcon(info.icon);
    this.model = null;      // Sprite of the model's snapshot, once drawn
    /** @type {ItemSnap | null} */
    this.snap = null;
    /** @type {ItemRef | null} */
    this._modelRef = null;
    this._loadModel();
    this.hud = null;
    // the prep tier chip (I–VI), the operators' sprite at their place: the client gives every prep dummy on a tile or in
    // the hand the same shop_hud with displayChessLevel and the piece's itemLevel (AutoChessUIPlugin._SetDummyHud) — an
    // equipped item has no dummy, so no chip (docs/rules/ui.md 「전투 화면 UI」 기물 레벨)
    this.tier = clamp(/** @type {number} */ (info.tier) | 0 || 1, 1, 6);
    this.chip = new P.Sprite(tierChip(this.tier, this.golden));
    this._chipTex = this.chip.texture;   // the drawn chip, while the official one is not installed
    /** @type {{ tex: PIXI.Texture, k: number } | null} */
    this._chipOff = null;                // the official chip `{ tex, k }` once resolved (hud-bars.js prepChip)
    this.chip.anchor.set(0.5);
    this.chip.visible = false;
    ctx.layers.bars.addChild(this.chip);
    /** @type {{ x: number, y: number } | null} */
    this.held = null;       // { x, y } canvas px of the pointer while dragged (holdAt), else null
    /** @type {ItemCopy | null} */
    this.copy = null;       // the dragged copy: { root, model, plate, shadow, g } — made on the first drag
    this.ring = null;       // the outline Sprite behind the model while dragged
  }
  /** Start / move the drag: the item stays, its copy follows the pointer (canvas px). @param {number} x @param {number} y */
  holdAt(x, y) { this.held = { x, y }; }
  /**
   * End the drag: the copy goes; returns the world point it stood on (the drop flies the item from there), or null.
   * @returns {{ x: number, y: number, z: number }|null}
   */
  endHold() {
    const g = this.held && this.copy?.g ? { ...this.copy.g } : null;
    this.held = null;
    if (this.copy) { this.copy.root.visible = false; this.copy.shadow.visible = false; }
    if (this.ring) this.ring.visible = false;
    return g;
  }
  _makeCopy() {
    const P = this.P, root = new P.Container();
    const plate = new P.Sprite(this.plate.texture);
    plate.anchor.set(0.5, 1);
    root.addChild(plate);
    const shadow = new P.Sprite(this.shadow.texture);
    shadow.anchor.set(0.5);
    this.ctx.layers.shadow.addChild(shadow);
    this.ctx.layers.units.addChild(root);
    root.zIndex = 1e9;      // over every unit, as the official copy is drawn over the operator it is held above
    this.copy = { root, model: null, plate, shadow, g: { x: 0, y: 0, z: 0 } };
  }
  /** The copy's frame (update, while held): the pointer at its box's lower right, its shadow under its ground point. @param {Camera} cam @param {ItemSnap | null} sn */
  _placeCopy(cam, sn) {
    if (!this.copy) this._makeCopy();
    const c = /** @type {ItemCopy} */ (this.copy), h = /** @type {{ x: number, y: number }} */ (this.held);   // (made above; held: update)
    c.root.visible = true; c.shadow.visible = true;
    const g0 = cam.unproject(h.x, h.y, this.z);
    const s = g0 ? cam.scaleAt(g0.x, g0.y, this.z) : cam.scale;
    let gx, gy;
    if (sn) {
      if (!c.model) { c.model = new this.P.Sprite(sn.texture); c.root.addChild(c.model); }
      c.model.texture = sn.texture;
      c.model.visible = true; c.plate.visible = false;
      const k = s / sn.k, side = sn.texture.width * k;
      c.model.scale.set(k);
      c.model.anchor.set(sn.ax, sn.ay);
      // the box's right edge and bottom at the pointer: the ground point left of it by half the box and its offset
      gx = h.x - ((0.5 - sn.ax) * side + (sn.width * side) / 2);
      gy = h.y - (sn.bottom - sn.ay) * side;
    } else {
      if (c.model) c.model.visible = false;
      c.plate.visible = true;
      c.plate.texture = this.plate.texture;
      const size = s * 0.62;
      c.plate.scale.set(size / 128);
      gx = h.x - size / 2; gy = h.y;
    }
    c.root.position.set(gx, gy);
    const w = cam.unproject(gx, gy, this.z);
    if (w) { c.g.x = w.x; c.g.y = w.y; c.g.z = this.z; }
    const sh = cam.project(c.g.x, c.g.y, c.g.z, SH_P);
    c.shadow.position.set(sh.x, sh.y);
    c.shadow.scale.set((s * 0.55) / c.shadow.texture.width);
    c.shadow.alpha = 0.35;
    placeOnGround(this.ctx, c.shadow, this.ctx.layers.shadow, c.g.y, c.g.z);
  }
  /** The ring behind the model while held (render/item-models.js outline, drawn once per model). @param {ItemSnap} sn @param {number} k */
  _placeRing(sn, k) {
    if (!this.ring) {
      const tex = this.ctx.itemModels?.outline?.(sn, COLORS.heldOutline);
      if (!tex) return;
      this.ring = new this.P.Sprite(tex);
      this.root.addChildAt(this.ring, 0);
    }
    this.ring.visible = true;
    this.ring.scale.set(k);
    this.ring.anchor.set(sn.ax, sn.ay);
  }
  /** Show the item's icon (an URL; the plain plate until it loads) — again when the asset manifest named it late. @param {string | null | undefined} url */
  setIcon(url) {
    if (this.destroyed || !url || url === this.info.icon) return;
    this.info.icon = url;
    const a = this.ctx.assets;
    if (a?.image) a.image(url).then((img) => { if (!this.destroyed && img && this.info.icon === url) this.plate.texture = itemTexture(String(this.info.defId), img, this.info.color || 0x9aa5a0); }, () => {});
  }
  /** Take the equipment model's snapshot when the local-art manifest lists the model (assets.js itemSpine). */
  _loadModel() {
    const models = this.ctx.itemModels, a = this.ctx.assets;
    if (this.destroyed || this.model || this._modelRef || !models || !a?.itemSpine || !this.info.trapId) return;
    const entry = a.itemSpine(this.info.trapId);
    const ref = entry ? models.acquire(entry) : null;
    if (!ref) return;
    this._modelRef = ref;
    /** @type {Promise<ItemSnap | null>} */ (ref.ready).then((snap) => {   // (a fresh reference has it)
      if (this.destroyed || ref !== this._modelRef) return;
      if (!snap) { models.release(ref); this._modelRef = null; return; }
      this.snap = snap;
      this.model = new this.P.Sprite(snap.texture);
      this.model.anchor.set(snap.ax, snap.ay);
      this.root.addChild(this.model);
      this.plate.visible = false;
    }, () => {});
  }
  /** The local-art manifest arrived late or the tab is shown again (render/app.js): the model, when it has none. */
  retryAssets() { this._loadModel(); this._chipOff = null; }
  /** @param {number} x @param {number} y @param {number} [z] */
  setWorld(x, y, z = 0) { this.x = x; this.y = y; this.z = z; }
  /** A battle snapshot sample (syncBattle syncs every unit of the field): a hand item on a scouted prep board rides
   *  the units as kind 'item' (Match.prepFieldMeta) — follow its position, there is nothing else to animate.
   * @param {{ x: number, y: number }} s
   */
  sync(s) { this.x = s.x; this.y = s.y; }
  /** @param {number} dt @param {Camera} cam @param {number} t */
  update(dt, cam, t) {
    const sn = this.model ? this.snap : null;
    const z = sn ? this.z : this.z + 0.12 + Math.sin(t * 2 + this.bob) * 0.03;
    const p = cam.project(this.x, this.y, z, this.screen);
    this.placed = true;
    this.root.position.set(p.x, p.y);
    this.root.zIndex = unitDepthKey(cam, this.x, this.y, 0);
    this.root.alpha = this.dimmed ? 0.35 : 1;
    // while dragged the item left in its slot is greyed like an operator's (the drag state's `_overlapColor`: render/
    // home-mark.js); its copy keeps its own colours
    const tint = this.held ? HOME_MARK.tint : 0xffffff;
    if (this.model && this.model.tint !== tint) this.model.tint = tint;
    if (this.plate.tint !== tint) this.plate.tint = tint;
    if (sn) {
      // the snapshot was drawn at sn.k px per tile
      const k = p.s / sn.k, side = sn.texture.width * k;
      this.model.scale.set(k);
      this.model.anchor.set(sn.ax, sn.ay);
      /** @type {{ w: number, h: number, dx: number, up: number, down: number } | null} */
      this._box = { w: sn.width * side, h: (sn.bottom - sn.top) * side, dx: (0.5 - sn.ax) * side, up: (sn.ay - sn.top) * side, down: (sn.bottom - sn.ay) * side };
      this.screen.top = p.y - this._box.up;
      if (this.held) this._placeRing(sn, k);
      else if (this.ring) this.ring.visible = false;
    } else {
      const size = p.s * 0.62;
      this.plate.scale.set(size / 128);
      this.plate.anchor.set(0.5, 1);
      this._box = null;
      this.screen.top = p.y - size;
    }
    if (this.held) this._placeCopy(cam, sn);
    // tier chip: PREP_CHIP from the item's point, hud_unit on it as for an operator at its prefab place (the client
    // mounts the HUD on the dummy's transform); the drawn chip at the same place while the official one is missing
    {
      const u = hudU(this.ctx), c = this.chip;
      const off = this._chipOff || (this._chipOff = prepChip(this.P, this.ctx.assets, this.tier));
      const tex = off ? off.tex : this._chipTex;
      if (c.texture !== tex) c.texture = tex;
      c.scale.set(off ? off.k * u : (PREP_CHIP.interior / 38) * u); // the drawn plate is 38 px high (textures.js tierChip)
      c.position.set(p.x + PREP_CHIP.x * u, hudAnchorY(p.y, u, 0) - PREP_CHIP.y * u);
      c.alpha = this.root.alpha;
      c.visible = this.alive;
    }
    // elite ground ring: the prep stand-in for the official glow while it cannot play (render/elite-mark.js)
    const ring = this.golden && this.goldenFallback && this.alive;
    if (ring) {
      if (!this._eliteRing) this._eliteRing = new EliteRing(this.P);
      placeOnGround(this.ctx, this._eliteRing.mesh, this.ctx.layers.groundFx, this.y, this.z);
      this._eliteRing.update(cam, this.x, this.y, this.z, this.root.alpha, t);
    }
    if (this._eliteRing) this._eliteRing.mesh.visible = ring;
    placeOnGround(this.ctx, this.shadow, this.ctx.layers.shadow, this.y, this.z);
    const sh = cam.project(this.x, this.y, this.z, SH_P);
    this.shadow.position.set(sh.x, sh.y);
    this.shadow.scale.set((p.s * 0.55) / this.shadow.texture.width);
    this.shadow.alpha = 0.35;
  }
  /** Canvas-space bounds (CSS px) of the model / plate in its slot (where it stays while its copy is dragged). */
  bounds() {
    const b = this._box;
    if (b) return { x: this.screen.x + b.dx - b.w / 2, y: this.screen.y - b.up, width: b.w, height: b.h };
    const w = (this.screen.s || 1) * 0.62;
    return { x: this.screen.x - w / 2, y: this.screen.y - w, width: w, height: w };
  }
  setHover() {}
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this._modelRef) { this.ctx.itemModels?.release(this._modelRef); this._modelRef = null; }
    if (this._eliteRing) { this._eliteRing.destroy(); this._eliteRing = null; }
    this.chip.destroy();   // the chip textures are shared (the drawn atlas, the official sprites): the sprite only
    if (this.copy) {
      this.copy.shadow.destroy();
      this.copy.root.destroy({ children: true, texture: false });
      this.copy = null;
    }
    this.shadow.destroy();
    // the snapshot texture is shared (render/item-models.js): the sprite goes, the texture stays
    if (this.model) { this.model.destroy({ texture: false }); this.model = null; }
    this.root.destroy({ children: true });
  }
}

// =============================================================================================================

/**
 * Battle device unit (kind 'device': crates, “双眼皮” turrets, unknown stage devices): a textured 3D box (the tile
 * atlas, render/tiles.js BoxMesh — the real crate / device plates when the board art is installed), a turret head
 * that turns to its target and flashes on attack, HP bar once damaged, and a break-apart on death.
 */
const GENERIC_DEVICE = Object.freeze({ size: 0.7, height: 0.36, top: 'platformTop', side: 'forbidSide' });
/**
 * A device's death with an official Die clip (赘生甲壳; 2026-11-12, 공식 클라에서 확인): Character.States.DeadState.OnEnter
 * plays the animator's Die at speed clip / delayToRecycle (`_useSpecificDeadAnim` off: m_delayToRecycle stays 1 s, the
 * object is recycled then), and `_showDeadTweenColor` runs a DOTween sequence over that delay in thirds — a wait, the
 * colour × 1→0 (to black), then the alpha 1→0. [ASSUMED·엔진: the thirds' ease — DOTween's default OutQuad]
 * Enemies and summons do the same without `_useSpecificDeadAnim` (UnitView._deadLook; 2026-12-10, 공식 클라에서 확인): one
 * delay and one tween for all.
 */
export const DEVICE_RECYCLE_DELAY = 1;
/** @param {number} u */
const outQuad = (u) => 1 - (1 - u) * (1 - u);
/** At `e` s after death, for a Die clip of `clip` s: { t: the clip's time, tint: the colour factor, alpha }. @param {number} e @param {number} clip */
export function deviceDeath(e, clip) {
  const D = DEVICE_RECYCLE_DELAY, third = D / 3;
  const x = Math.max(0, Math.min(D, e));
  const seg = (/** @type {number} */ i) => outQuad(Math.max(0, Math.min(1, (x - i * third) / third)));
  return { t: x * (clip / D), tint: 1 - seg(1), alpha: 1 - seg(2) };
}

export class DeviceView {
  /** @param {ViewCtx} ctx @param {UnitInfo} info */
  constructor(ctx, info) {
    const P = ctx.P;
    this.ctx = ctx; this.P = P;
    this.info = { ...info };
    this.id = info.id; this.uid = null;
    this.isEnemy = false;
    this.spec = deviceBoxOf(info.defId) || GENERIC_DEVICE;
    this.turret = this.spec === DEVICE_BOX.turret;
    this.x = Number(info.x) || 0; this.y = Number(info.y) || 0; this.z = 0;
    this.hp = Number(info.maxHp) || 100; this.maxHp = this.hp;
    this.alive = true; this.remove = false; this.dying = 0; this.flags = 0;
    // an official model's legacy clips (the 3D board's box.clipDur: 赘生甲壳's MeshAnimator Born = Appear, Die = Break):
    // seconds since it appeared, and the Die clip's length while it plays (0: the generic break below)
    this.bornT = 0; this.dieClip = 0;
    this.facing = info.facing === -1 ? -1 : 1;
    this.aim = this.facing > 0 ? 0 : Math.PI; this.aimTo = this.aim; this.fire = 0;
    this.screen = /** @type {Projected & { top: number }} */ ({ x: 0, y: 0, s: 1, top: 0 });
    this.placed = false;
    this._headTiles = this.spec.height + 0.2;
    this.box = ctx.createBox ? ctx.createBox() : null;
    this.gfx = new P.Graphics();       // fallback body (no tile field) and the turret head
    ctx.layers.units.addChild(this.gfx);
    this.hud = new P.Container();
    ctx.layers.bars.addChild(this.hud);
    this.hpBg = bar(P, this.hud, COLORS.hpBack, 0.85);
    this.hpFill = bar(P, this.hud, this.turret ? COLORS.hpAlly : 0xe0b877);
    this.camVersion = -1;
  }
  /** @param {UnitSample | null | undefined} s */
  sync(s) {
    if (!s) return;
    this.x = s.x; this.y = s.y; this.z = groundZ(this.ctx, s.x, s.y);
    if (s.maxHp > 0) this.maxHp = s.maxHp;
    this.hp = clamp(s.hp, 0, this.maxHp); this.flags = s.flags | 0;
  }
  /** @param {number} x @param {number} y @param {number} [z] */
  setWorld(x, y, z = 0) { this.x = x; this.y = y; this.z = z; }
  /** @param {{ x: number, y: number } | null | undefined} target */
  onAttack(target) {
    if (!this.alive) return;
    if (target) this.aimTo = Math.atan2(target.y - this.y, target.x - this.x);
    this.fire = 1;
  }
  windUp() { return false; }
  onHit() { this.shake = 0.2; }
  onDeploy() {}
  onStatus() {}
  setSkill() {}
  setFacing() {}
  die() {
    if (!this.alive) return;
    this.alive = false;
    // a model with a Die clip: the client's Character DeadState — the clip fitted into the recycle delay, the dead colour
    // tween over it (deviceDeath); no debris of its own
    const clip = this.box?.clipDur?.('Die') || 0;
    if (clip > 0) { this.dieClip = clip; this.dying = DEVICE_RECYCLE_DELAY; return; }
    this.dying = 0.45;
    this.ctx.fx?.crateBreak?.(this.x, this.y, this.z, this.turret ? 0x6c777d : null);
  }
  revive() { this.alive = true; this.dying = 0; this.dieClip = 0; this.remove = false; }
  /** @param {number} dt @param {Camera} cam @param {number} t */
  update(dt, cam, t) {
    const shake = this.shake > 0 ? Math.sin(t * 80) * this.shake * 0.05 : 0;
    this.shake = Math.max(0, (this.shake || 0) - dt);
    const clipped = this.dieClip > 0;
    const dead = clipped ? deviceDeath(DEVICE_RECYCLE_DELAY - this.dying, this.dieClip) : null;
    const k = this.dying > 0 ? (dead ? dead.alpha : Math.max(0, this.dying / 0.45)) : 1;
    let clip = null;
    if (dead) clip = { name: 'Die', t: dead.t };
    else if (this.alive && this.bornT < (this.box?.clipDur?.('Born') || 0)) clip = { name: 'Born', t: this.bornT };
    this.bornT += dt;
    if (this.dying > 0) { this.dying -= dt; if (this.dying <= 0) this.remove = true; }
    const zKey = rowDepthKey(cam, Math.round(this.y)) + ROW_KEY.devices;
    const kk = clipped ? 1 : k;   // a clip keeps the model's size
    const size = this.spec.size * (0.6 + 0.4 * kk), height = this.spec.height * kk;
    const g = this.gfx;
    if (this.box) {
      this.box.update(cam, { x: this.x + shake, y: this.y, z: this.z, size, height, top: this.spec.top, side: this.spec.side, alpha: k, key: this.info.defId, clip, tint: dead ? dead.tint : 1 });
      if (this.box.mesh) {
        if (!this.box.mesh.parent) this.ctx.layers.units.addChild(this.box.mesh);
        this.box.mesh.zIndex = zKey;
      }
    }
    const redraw = !this.box || this.turret || cam.version !== this.camVersion || shake || this.dying > 0 || this._lastShake;
    if (redraw) {
      this.camVersion = cam.version;
      this._lastShake = !!shake;
      g.clear();
      if (!this.box) drawCrate(g, cam, this.x + shake, this.y, this.z, size, height, 1);
      if (this.turret && height > 0.05) this._drawHead(g, cam, dt, height, k);
    }
    g.zIndex = zKey + 0.001;
    g.alpha = k;
    const p = cam.project(this.x, this.y, this.z + this.spec.height + 0.35, this.screen);
    this.placed = true;
    const show = this.alive && this.hp < this.maxHp - 0.5;
    this.hud.visible = show;
    if (show) {
      const bw = clamp(p.s * 0.7, 24, 90), bh = clamp(p.s * 0.06, 3, 6);
      this.hpBg.position.set(p.x - bw / 2 - 1, p.y); this.hpBg.width = bw + 2; this.hpBg.height = bh + 2;
      this.hpFill.position.set(p.x - bw / 2, p.y); this.hpFill.width = bw * clamp(this.hp / this.maxHp, 0, 1); this.hpFill.height = bh;
    }
    this.screen.top = p.y;
  }
  /** Turret head: a squat dome with a barrel aimed at the last target; muzzle flash on attack. @param {PIXI.Graphics} g @param {Camera} cam @param {number} dt @param {number} height @param {number} k */
  _drawHead(g, cam, dt, height, k) {
    let d = this.aimTo - this.aim;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.aim += d * Math.min(1, dt * 10);
    this.fire = Math.max(0, this.fire - dt * 5);
    const z = this.z + height;
    const c = cam.project(this.x, this.y, z + 0.08);
    const s = c.s;
    const ex = Math.cos(this.aim), ey = Math.sin(this.aim);
    const recoil = this.fire * 0.06;
    const tip = cam.project(this.x + ex * (0.42 - recoil), this.y + ey * (0.42 - recoil), z + 0.12);
    g.lineStyle(0);
    g.beginFill(0x1c2124, 0.95 * k); g.drawEllipse(c.x, c.y, s * 0.2, s * 0.13); g.endFill();
    g.lineStyle(Math.max(2, s * 0.07), 0x39444a, k);
    g.moveTo(c.x, c.y - s * 0.05); g.lineTo(tip.x, tip.y - s * 0.03);
    g.lineStyle(Math.max(1, s * 0.03), 0x9aa7ad, k);
    g.moveTo(c.x, c.y - s * 0.06); g.lineTo(tip.x, tip.y - s * 0.04);
    g.lineStyle(0);
    g.beginFill(0x4b565c, k); g.drawEllipse(c.x, c.y - s * 0.07, s * 0.14, s * 0.09); g.endFill();
    g.beginFill(this.fire > 0 ? 0xffd27a : 0xff5a4a, (0.6 + 0.4 * this.fire) * k); g.drawCircle(c.x, c.y - s * 0.09, s * 0.035); g.endFill();
    if (this.fire > 0.2) { g.beginFill(0xfff0c0, this.fire * 0.8 * k); g.drawCircle(tip.x, tip.y - s * 0.03, s * 0.08 * this.fire); g.endFill(); }
  }
  bounds() { const s = this.screen.s; return { x: this.screen.x - s * 0.45, y: this.screen.y, width: s * 0.9, height: s }; }
  /** @param {number} x @param {number} y */
  hitTest(x, y) { const b = this.bounds(); return this.alive && x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height; }
  setHover() {}
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.box) this.box.destroy();
    this.gfx.destroy();
    this.hud.destroy({ children: true });
  }
}
