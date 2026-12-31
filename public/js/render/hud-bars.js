// render/hud-bars.js — local patch (docs/LOCAL-PATCH.md 「전투 화면 UI」): the official battle HUD of units (bars, prep chip).
//
// The client's unit HUD (EN client arts/ui/[uc]battlecommon.ab, battle/[pack]common.ab `hud_unit`) is a screen-space
// canvas: its size does not follow the camera or the unit's depth — in the CN capture (2000×1125) the bars of both
// operator rows are 128–129 px wide for the prefab's 125 (≈ 2000 / 1920 px per unit), though the rows' tiles are 168
// and 177 px apart. One unit here = min(width / 1920, height / 1080) CSS px of the view ([추정] the fit for other aspect
// ratios: no CanvasScaler value found). Every size below is in those units, from `hud_unit`'s centre (prefab offsets).
// The client puts that centre on the unit's own point (UIUnitHUD.Attach follows the unit's `_uiMountPoint`, empty in the
// prefabs, so the unit's transform). An operator's, token's or enemy's model stands ≈ 0.16 tile lower on screen (its prefab place,
// fxpoints.js modelPlace). An ally's two rows stand at 51 / 58 under hud_unit and a single row at 54.5 (the prefab's
// slider grid centres the rows it shows): the HP bar's centre is ≈ 28 units under the shoes in official 1920×1080
// captures (2026-12-27: point → HP centre 47.4–48.1 px for eight operators with two rows, 1 unit 0.965 px there). A unit
// whose model still stands on its point (devices; enemies until 2026-10-24) draws hud_unit HUD_ANCHOR units over it instead,
// fitted to captures (≈ 30 units under the shoes) on 2026-10-07 before the model places were drawn.
//
// Allies (char_hp_slider / char_sp_slider / char_sp_cast_slider / char_bullet_bar / char_slider_background):
//   HP 125×7 #49b2e3 α.7 over its delayed loss (white α.7, `slider_back`), SP 125×7 right under it (the two centred on
//   y 54.5) — charging #caec46
//   α.7, a running skill's remaining duration #ffa800 α.7 — on one black α.5 plate. The plate is `sprite_bg` (9-sliced,
//   borders 4 / 5): a black α .70 core with a 4–5 px feathered shadow, laid out 8.6 × 10.32 units larger than the bars (the
//   prefab's 133.6 × (14 + 10.32) around 125 × 14) — i.e. the core (α .35 with the tint) under the bars and only the soft
//   shadow outside: 「불투명도가 들어간 바 위에 색 바」 (user, capture 14; a hard 1-unit margin read as an outline). Without
//   the sprite (local client art): a plain α .35 rect under the bars. The bullet bar (b.snap `ammo`, server/sim/local-hud.js
//   bulletView — a running ammo skill's bullets left, or a bullet-mode skill's SP such as 琳琅诗怀雅's coins) replaces the SP
//   row: one block per bullet on a #e56d00 α.31 track (`char_bullet_bar`), the blocks laid out by code (UIBulletBar) —
//   their colour the material's _BulletColor #ebaa2d (`ui_battle_ally_bullet_bar`; the shader Torappu/UI/BulletBar outputs
//   it as is, the fill Image is white — official client), their gaps by the shader's rule (bulletCells; captures: 7 bullets
//   16–17 px blocks 2 px apart, 19 bullets ~4.5 px blocks). From BULLET_NO_GAP (40) bullets the client draws no gaps
//   (UIBulletBar.ShowBulletCount: IGNORE_GAP_COUNT), i.e. one bar of the share left; so does a block under 1 px. No glow when
//   the SP is full (maintainer decision 2026-10-07: none in the captures, the skills fire at once).
//   A 过载 skill (data `overload`: the prefab's `_isOverloadSkill`; b.snap `ovl`) splits its run at the client's overload
//   ratio (BasicSkill.get_overloadRatio: 0.5) — overloadBar. Before it the cast slider shows only the first half's share
//   left (UIHudCharSpCastSlider._GetOverloadSpProgress: clamp01((r − ½) / ½) of the remaining progress r, #ffa800 α.7) and
//   `char_sp_overload_tint_cast_slider` the spent rest, #bd5a00 α.4 from the right (Slider direction RightToLeft, value
//   1 − that); from it (r ≤ ½) `char_overload_sp_cast_slider` alone, #d04500 opaque, r / ½ (get_remainingOverloadProgress).
//   An ammo one with the bullet flag (号角 S2) likewise: the bullet bar shows max(0, left − ½·max) of (1 − ½)·max bullets
//   (UIHudCharBulletBar.UpdatePlugin), then `char_overload_bullet_bar` left of ½·max on a #4b4b4b α.31 track in the
//   overload material's _BulletColor #d04500 (UIHudCharOverloadBulletBar, hidden at 0 left).
// Tier chip: the official shows none in battle (CN captures) and `shop_hud`'s chess_level_icon (autochess_level_N,
//   rect 42, scale 1.25, at (-45.5, +127.75) from the feet) over a piece in prep. That sprite is only 38 px (looked blurry
//   at its 1.25× size, maintainer check 2026-10-07); img_chess_level_N (45 px, the shop card's) is the same design — numeral
//   0.53 × 0.70 of the dark interior in both, CN capture 4: 0.51 × 0.69 — so it is drawn instead, its 39-px interior at
//   the official's 30 × 1.25 = 37.5 units (capture 4: 39 px at 2000 wide = 37.4). Web manifest shopCard/ first, then the
//   local client (ui/battle), then autochess_level_N; none: units.js keeps the drawn chip.
// Equipment bar (prep, maintainer capture 2026-10-07: 「장착된 아이템이 있을 때만, 하나만 장착되면 한 칸만」): `shop_hud`'s equip_bg
//   (74×30, at (13, 29.4) in shop_hud — right of the chip) with equip_0 / equip_1 (23×6 at ±12.8 / 13) — a white pill
//   (equip_normal_icon) per item, [추정] the glowing gold pill (equip_gold_icon, 31×14 drawn at its own size) for a golden
//   item; hidden without items. Sprites: local client ui/battlecommon (tools/local-extract/extract.py); none: item pips.
// Redeploy countdown over a knocked-out operator (the same prefab's battle_state, AutoChessDummyHud._UpdateBattleState):
//   while the card is not available, countdown_bg (countdown_background: the red clock disc, 85 × 0.7 at (0, 105)) with
//   countdown_fill (a white ring, 47) as an Image Filled Radial360 from the top, clockwise, fillAmount = 1 − the card's
//   respawnProgress — the time left drains; no number. Once available, cost_lack (the same disc with the cost glyph) while
//   the card is not readyToSpawn (DP short, or no deploy slot left), else nothing — readyToSpawn has no tile check, so an
//   operator waiting for its taken tile shows none. Sprites as above; none: units.js keeps its drawn ring.
// Enemies (shown once hurt, at full HP too with the prefab's `_alwaysShowHp` — data `showHp`, units.js fullHpBar —, the giant panel
// always):
//   - `enemy_hp_slider`: 105×7 #ea4800 α.7 over the white α.7 loss, the sprite_bg plate 8 × 8.55 larger
//     (enemy_slider_background), 55.3 under hud_unit (CN captures: ≈ 110 px at 2000 wide); an enemy whose SP is its ammo
//     (prefab `_showSpAsBulletMode`: 圣堂剑士, the 寻路者 trio) has `enemy_bullet_bar` under it while a bullet is left: 105×7,
//     one #ebc9ff block per bullet (`ui_battle_enemy_bullet_bar`'s _BulletColor) and no track image, straight on the one
//     plate behind both rows, which stand at 51.8 / 58.8 (official client);
//   - `enemy_boss_hp_slider` (an enemy of `levelType` BOSS without the giant panel: 铳, 卢西恩, 碎骨 …): 130×9 #ea2727 α.8, 43 under hud_unit, its
//     sprite_bg plate 10 × 8 larger and the boss emblem (sprite_enemy_boss_hud_small 57×65, 7 under the bar's centre) behind
//     the bar; its SP (`enemy_boss_sp_slider` 130×6 #ebc9ff α.7, plate 10 × 7 larger) right under it [추정 place];
//   - the giant boss panel (`EnemyGiantBoss`, battle/[pack]common.ab panel_enemy_boss_info — the 卫戍协议 bosses whose prefab
//     has `_bossHudScale`, maintainer: 「위수협의 모드에서만 넓게」): HP 798×10 × the prefab's x scale (0.35 → 279, CN capture 8 of
//     假想敌：管 ≈ 281 × 9.3 units) #ff2b2b α.8 over the white α.7 loss, a black α.39 plate (800×12) and a white α.39 frame
//     (sprite_enemy_boss_hp_bg, 9-sliced, 816×28: a grey α .76 core edged with dark lines); its SP (default_sp_slider
//     798×8 #cab2d4 α.8, plate 800×12, frame 816×24) 15 under the HP bar's centre; the emblem (`avatar_small`: sprite_enemy_boss_hud_large,
//     59×67 × 1.5, not narrowed) behind it, its centre 11.6 lower; a hit flash (hit_effect: sprite_bar_glow, 9-sliced, 818×31,
//     #ff0000 α.78 — maintainer decision 2026-10-07) at each hit; how it comes up and flashes: GIANT_ANIM. Its place (official client:
//     UIEnemyGiantBossInfoPanel, UIFollower): the panel's top centre is on the boss's unit point, moved by the prefab's
//     `_bossHudOffset` in the UI camera's world units (uiWorldPx: 100 units of a 1080-high canvas — not tiles), and the HP
//     bar hangs 85 units under that (panel 200 high, hp_slider 15 over its middle). 萨米的意志 / 昆图斯 up 1.4 / 1.02, 管 II
//     right 1.4 (docs/rules/ui.md 「거대 보스 패널의 자리」).
//   Boss SP: the official enemy SP (enemy_database spData INCREASE_WITH_TIME — 管 0/50 +1/s, PRTS 「技力 0/50 自动回复」;
//   阿利斯泰尔 25), b.snap `bsp` (server/sim/local-hud.js); only the bosses with SP show the bar (maintainer decision 2026-10-07).
//   While its SP skill casts, the giant panel shows the cast's time left (default_sp_cast_slider) in that row's place.
//   An enemy's record on our side (炎佑, the walkers) has the same bars — the client's class is Enemy — in the ally blue.

import { drawnFace, loadPoints, pointSides } from './fxpoints.js'; // the model's head point (the stored-charge mark)
import { loadedTexture as texOf, textureFailed } from './url-texture.js';
import { clamp, nowMs } from './util.js';

/**
 * The view's asset store, by the members read here (render/assets.js): a local client sprite's url, a web manifest one.
 * @typedef {{ localUrl?: (group: string, name: string | null) => string | null | undefined,
 *   ui?: (key: string) => string | null | undefined } | null | undefined} HudAssets
 */

/** Reference canvas of the battle HUD (CSS px per unit = min(w / W, h / H)). */
export const HUD_REF = Object.freeze({ w: 1920, h: 1080 });

/** CSS px per HUD unit for a view `vp` ({ width, height } CSS px); 1 without one. @param {{ width?: unknown, height?: unknown } | null} [vp] */
export function hudUnit(vp) {
  const w = Number(vp?.width), h = Number(vp?.height);
  if (!(w > 0 && h > 0)) return 1;
  return Math.min(w / HUD_REF.w, h / HUD_REF.h);
}

/** World units the client's battle UI camera shows top to bottom (`ui_camera`, orthographic size 5.4). */
export const UI_WORLD_H = 10.8;

/** CSS px per world unit of the battle UI camera for a view `vp`: the unit of `_bossHudOffset`; 100 without one. @param {{ height?: unknown } | null} [vp] */
export function uiWorldPx(vp) {
  const h = Number(vp?.height);
  return (h > 0 ? h : HUD_REF.h) / UI_WORLD_H;
}

/** Units from the unit's point up to `hud_unit`'s centre for a model that stands on its point (see header). */
export const HUD_ANCHOR = 24.5;
/**
 * Screen y (px) of `hud_unit`'s centre for the unit's point at `y`, `anchor` units under it, with `u` px per unit.
 * @param {number} y @param {number} u @param {number} [anchor]
 */
export const hudAnchorY = (y, u, anchor = HUD_ANCHOR) => y - anchor * u;

/** Ally bars (see header), in HUD units (y: the centre of the rows shown, below hud_unit's centre). */
export const ALLY_BAR = Object.freeze({
  w: 125, h: 7, y: 54.5, grow: Object.freeze([8.6, 10.32]),
  hp: 0x49b2e3, sp: 0xcaec46, cast: 0xffa800, alpha: 0.7, ghost: 0xffffff,
  plateAlpha: 0.5,
  bullets: Object.freeze({ color: 0xebaa2d, gapFactor: 0.06, track: 0xe56d00, trackAlpha: 0.31 }),
  // 过载 (see header): char_overload_sp_cast_slider, char_sp_overload_tint_cast_slider, char_overload_bullet_bar
  over: 0xd04500, overAlpha: 1, overTint: 0xbd5a00, overTintAlpha: 0.4,
  overBullets: Object.freeze({ color: 0xd04500, gapFactor: 0.06, track: 0x4b4b4b, trackAlpha: 0.31 }),
  shield: 0xbcdbdf, shieldAlpha: 1,
});

/**
 * The HP bar with a barrier (屏障 / 护盾), as the client: UIHudCharHpSlider.UpdatePlugin reads the unit's
 * shieldUIController.shieldToShow `s` and sets the slider to (hp + s) / (maxHp + s), the split (UIHpFillImage.splitValue)
 * to s / (hp + s); the fill's material ui_battle_ally_hp_bar (shader Torappu/UI/Hp) draws the part of the fill past
 * uv.x > 1.003 − split in `_Color2` #bcdbdf, opaque (not the fill's #49b2e3 α.7). Allies only: the enemies' HP sliders
 * have no such material or call. Returns `{ hp, ghost, split }` (shares 0..1 of the bar; `split` of the filled part).
 * @param {number} hp @param {number} maxHp @param {number} ghostHp the delayed-loss HP @param {number} shield
 */
export function shieldedBar(hp, maxHp, ghostHp, shield) {
  const s = Number(shield) > 0 ? Number(shield) : 0;
  const tot = Math.max(1e-9, (Number(maxHp) || 0) + s);
  const h = clamp(Number(hp) || 0, 0, Number(maxHp) || 0);
  const k = clamp((h + s) / tot, 0, 1);
  const g = Math.max(k, clamp(((Number(ghostHp) || 0) + s) / tot, 0, 1));
  return { hp: k, ghost: g, split: s > 0 && h + s > 0 ? s / (h + s) : 0 };
}

/**
 * Prep tier chip (`shop_hud` chess_level_icon), in HUD units: centre from hud_unit's centre; the dark interior's size.
 * y: the prefab's 128 lowered with the models (053283a1 drew them 0.864× — 1/320 → 0.0027) to 107.3 (maintainer 2026-10-08
 * 「작아진 크기에 맞춰 레벨칩 높이도 낮춰줘」), then matched to the maintainer's official video crop of 望 (maintainer's notes 2026-10-07
 * user-issues-3/wang-chip-10.png vs our wang-chip-9.png, measured in chip-size units): chip centre above the eyes
 * 53.7 official vs 45.8 ours → +7.7 → 115.
 */
export const PREP_CHIP = Object.freeze({ x: -45.5, y: 115, interior: 37.5 });
/**
 * Prep equipment bar (`shop_hud` equip_bg, root scale 1.25), in HUD units: centre from hud_unit's centre, size, slots.
 * y: the prefab puts the bar in the chip's row (equip_bg 29.4, chess_level_icon 28.2), so it keeps that 1.2 over
 * PREP_CHIP.y, which the maintainer lowered from the prefab's 128 — at the prefab's (29.4 + 74.2) × 1.25 = 129.5 it
 * stood 14.5 units over the chip (an official video capture shows the white pill level with the tier chip).
 * rise: the next pill of an operator with more than two slots, this far above the last [추정·화면].
 */
export const PREP_EQUIP = Object.freeze({ x: 14.75, y: PREP_CHIP.y + (29.4 - 28.2) * 1.25, w: 92.5, h: 37.5, rise: 30, slots: Object.freeze([-16, 16.25]), slotW: 28.75, slotH: 7.5, scale: 1.25 });
/**
 * A hand token stack's count (`shop_hud` token_bg: token_cnt_bg 76×31 × 0.75 at (13, 29), where an operator's equip bar
 * sits; its token_cnt NotoSansHans-Medium 22 white, MiddleCenter, "X{0}"), root scale 1.25, in HUD units: plate centre
 * from hud_unit's centre, plate size, the text's height. y: the prefab puts the plate in the chip's row (token_bg 29,
 * chess_level_icon 28.2), so it keeps that 0.8 over PREP_CHIP.y, which the maintainer lowered from the prefab's 128 —
 * at the prefab's (29 + 74.2) × 1.25 it stood 14 units over the chip (maintainer check 2026-11-16 against an official
 * capture: 「X7」 level with the chip).
 */
export const PREP_TOKEN = Object.freeze({ x: (13 - 1.2) * 1.25, y: PREP_CHIP.y + (29 - 28.2) * 1.25, w: 76 * 0.75 * 1.25, h: 31 * 0.75 * 1.25, font: 22 * 0.75 * 1.25 });

/**
 * Redeploy countdown over a knocked-out operator (the dummy HUD's battle_state, root scale 1.25), in HUD units: centre
 * above hud_unit's centre (countdown_bg / cost_lack at (0, 105)), the disc (85 × 0.7) and the fill ring in it (47 × 0.7).
 */
export const RESPAWN_HUD = Object.freeze({ y: 105 * 1.25, size: 85 * 0.7 * 1.25, fill: 47 * 0.7 * 1.25 });

/**
 * The style of an enemy's bars (ENEMY_BAR, BOSS_BAR, GIANT_BAR): the parts only some have are optional.
 * @typedef {{ name: string, w: number, h: number, dy: number }} BarEmblem
 * @typedef {{ h: number, dy: number, color: number, alpha: number, grow: readonly number[], frameGrow?: readonly number[], frameAlpha?: number }} BarSp
 * @typedef {{ name: string, grow: readonly number[], alpha: number, border: readonly number[] }} BarFrame
 * @typedef {{ name: string, grow: readonly number[], tint: number, alpha: number, border: readonly number[] }} BarHit
 * @typedef {{ color: number, gapFactor: number, track?: number, trackAlpha?: number }} BulletStyle a bullet bar: its blocks' colour
 *   (the material's _BulletColor), its prefab's `_gapFactor` (bulletCells), the track image under the blocks (an ally's only)
 * @typedef {{ w: number, h: number, y: number, hp: number, alpha: number, plateAlpha: number, grow: readonly number[],
 *   hard?: boolean, bullets?: BulletStyle, emblem?: BarEmblem, sp?: BarSp, cast?: BarSp, frame?: BarFrame, hit?: BarHit }} EnemyBarStyle
 */

/** Enemy bars (see header), in HUD units (`hp` / `alpha`: the client sets the fill's colour by side and rank as the bar is
 * attached — UIHudEnemyHpSlider, ColorRes — over the prefab's own); y: below hud_unit's centre (normal / boss) or the unit's point (giant). @type {EnemyBarStyle} */
export const ENEMY_BAR = Object.freeze({ w: 105, h: 7, y: 55.3, hp: 0xea4800, alpha: 0.7, plateAlpha: 0.5, grow: Object.freeze([8, 8.55]), bullets: Object.freeze({ color: 0xebc9ff, gapFactor: 0.04 }) });
/** @type {EnemyBarStyle} */
export const BOSS_BAR = Object.freeze({
  w: 130, h: 9, y: 43, hp: 0xea2727, alpha: 0.8, plateAlpha: 0.5, grow: Object.freeze([10, 8]),
  emblem: Object.freeze({ name: 'sprite_enemy_boss_hud_small', w: 57, h: 65, dy: 7 }),
  sp: Object.freeze({ h: 6, dy: 7.5, color: 0xebc9ff, alpha: 0.7, grow: Object.freeze([10, 7]) }),
});
/** @type {EnemyBarStyle} */
export const GIANT_BAR = Object.freeze({
  w: 798, h: 10, y: 85, hp: 0xff2b2b, alpha: 0.8, plateAlpha: 0.39, grow: Object.freeze([2, 2]), hard: true,
  frame: Object.freeze({ name: 'sprite_enemy_boss_hp_bg', grow: Object.freeze([18, 18]), alpha: 0.39, border: Object.freeze([11, 10, 11, 10]) }),
  sp: Object.freeze({ h: 8, dy: 15, color: 0xcab2d4, alpha: 0.8, grow: Object.freeze([2, 4]), frameGrow: Object.freeze([18, 16]) }),
  cast: Object.freeze({ h: 8, dy: 15, color: 0xffffff, alpha: 0.784, grow: Object.freeze([2, 0]), frameGrow: Object.freeze([18, 16]), frameAlpha: 1 }),
  hit: Object.freeze({ name: 'sprite_bar_glow', grow: Object.freeze([20, 21]), tint: 0xff0000, alpha: 0.784, border: Object.freeze([18, 12, 18, 12]) }),
  emblem: Object.freeze({ name: 'sprite_enemy_boss_hud_large', w: 59 * 1.5, h: 67 * 1.5, dy: 11.6 }),
});
/** A giant boss's element ring (the panel's own `ep_slider`): units under the unit's point (moved by the panel's offset too), scale. */
export const GIANT_EP = Object.freeze({ y: 135, scale: 1.8 });
/**
 * How the giant panel comes up and flashes (official client: UIEnemyGiantBossInfoPanel), in game seconds, every tween on
 * DOTween's default ease (OutQuad): the plates spread from the middle over `spread` while the emblem fades in; then the fill
 * grows from its left end over `fill`, coming from α `from` to its own over `fillFade`, and the glow flashes once (up over
 * the first half of `flash`, down over the second); the SP row is there from the start, from α `from` over `spFade`. A hit
 * restarts the glow at α `hitFrom`: to its own α by half of `flash`, gone by the end.
 */
export const GIANT_ANIM = Object.freeze({ spread: 0.5, fill: 0.7, from: 0.4, fillFade: 3, spFade: 1.5, flash: 1.5, hitFrom: 0.85 });
/** DOTween's default ease (OutQuad) of the share `t` / `d` of a tween. @param {number} t @param {number} d */
const eased = (t, d) => { const k = clamp(t / d, 0, 1); return k * (2 - k); };
/** α of the glow `t` s into a flash that starts at `a0` and peaks at `a1`. @param {number} t @param {number} a0 @param {number} a1 */
function flashAlpha(t, a0, a1) {
  const k = eased(t, GIANT_ANIM.flash);
  return k <= 0.5 ? a0 + (a1 - a0) * 2 * k : a1 * (2 - 2 * k);
}
/**
 * The giant boss panel of an enemy record (data/enemies.json `giantBoss` { sx, off, delay? }: its prefab root is the client's
 * EnemyGiantBoss — `_bossHudScale.x` and `_bossHudOffset` in UI world units (uiWorldPx), `_hudDelayToAppear` the game seconds it comes after the boss —, read by
 * tools/local-extract/enemy_bindings.py), or null.
 * @typedef {{ sx: number, off: number[], delay?: number }} GiantBoss
 * @param {{ giantBoss?: { sx?: unknown, off?: unknown, delay?: unknown } | null } | null | undefined} rec
 * @returns {GiantBoss | null}
 */
export function giantBossOf(rec) {
  const g = rec && rec.giantBoss;
  if (!g || !(Number(g.sx) > 0)) return null;
  const off = Array.isArray(g.off) ? g.off : [0, 0];
  return { sx: Number(g.sx), off: [Number(off[0]) || 0, Number(off[1]) || 0], delay: Number(g.delay) || 0 };
}

/** The client's overload ratio of a 过载 skill (BasicSkill.get_overloadRatio): the share of its run left when it overloads. */
export const OVERLOAD_RATIO = 0.5;

/** Narrowest bullet block drawn (px): with more bullets than fit, the bullets left share the track as one bar. */
const AMMO_BLOCK_MIN = 1;
/** From this many bullets the client's bullet bar has no gaps (UIBulletBar IGNORE_GAP_COUNT): one bar of the share left. */
export const BULLET_NO_GAP = 40;

/**
 * The blocks of a bullet bar of `max` bullets, as shares of its length: block i fills [i × pitch + from, i × pitch + from +
 * size]. UIBulletBar.ShowBulletCount hands the shader (Torappu/UI/BulletBar) gap = (max / 5 + 1) × the prefab's `_gapFactor`
 * — none for one bullet or from BULLET_NO_GAP — which is the share of a pitch left empty, the last block ending at the bar's
 * end; from 10 bullets (USE_SMOOTH_COUNT) the blocks' edges are soft, half drawn 0.025 pitch inside.
 * @param {number} max @param {number} gapFactor
 */
export function bulletCells(max, gapFactor) {
  const key = max * 100 + gapFactor, kept = cellsOf.get(key);   // (asked every frame by every bar shown)
  if (kept) return kept;
  const gap = max === 1 || max >= BULLET_NO_GAP ? 0 : Math.min(1, (max / 5 + 1) * gapFactor);
  const pitch = 1 / (max - gap), soft = max >= 10 && max < BULLET_NO_GAP ? 0.025 : 0;
  const c = Object.freeze({ pitch, from: soft * pitch, size: (1 - gap - 2 * soft) * pitch });
  cellsOf.set(key, c);
  return c;
}
/** @type {Map<number, { pitch: number, from: number, size: number }>} */
const cellsOf = new Map();

/** A tinted white rect sprite anchored at its left middle. @param {typeof PIXI} P @param {PIXI.Container} parent @param {number} color @param {number} alpha @returns {PIXI.Sprite} */
function rect(P, parent, color, alpha) {
  const s = new P.Sprite(P.Texture.WHITE);
  s.tint = color;
  s.alpha = alpha;
  s.anchor.set(0, 0.5);
  parent.addChild(s);
  return s;
}

/** Plate sprites: `sprite_bg` (bars) and the giant panel's frame; [left, top, right, bottom] 9-slice borders (texture px). */
const PLATE = Object.freeze({ name: 'sprite_bg', border: Object.freeze([4, 5, 4, 5]), core: 179 / 255 });

/**
 * A plate around a bar box: the 9-sliced sprite `name` (local client ui/battlecommon) drawn with its texture px at `u`
 * (× `sx` across, as the giant panel's scaled canvas) — `grow` units larger than the box — tinted `tint` α `alpha`; a
 * plain rect of the box at `bare` alpha while the sprite is not there (`bare` null: nothing).
 */
class Plate {
  /**
   * @param {typeof PIXI} P @param {PIXI.Container} parent
   * @param {{ name: string | null, border: readonly number[], tint?: number, alpha: number, bare?: number | null }} opts
   */
  constructor(P, parent, { name, border, tint = 0x000000, alpha, bare = null }) {
    this.P = P; this.name = name; this.bare = bare;
    this.rect = bare != null ? rect(P, parent, tint, bare) : null;
    this.slice = P.NineSlicePlane ? new P.NineSlicePlane(P.Texture.WHITE, ...border) : null;
    if (this.slice) { this.slice.tint = tint; this.slice.alpha = alpha; this.slice.visible = false; parent.addChild(this.slice); }
  }

  /**
   * Around the box centred (cx, cy) px, `wU` × `hU` units (× `sx` across), sprite `grow` [x, y] units larger.
   * @param {HudAssets} assets @param {number} cx @param {number} cy @param {number} wU @param {number} hU
   * @param {readonly number[]} grow @param {number} u @param {number} [sx]
   */
  update(assets, cx, cy, wU, hU, grow, u, sx = 1) {
    const t = this.slice ? texOf(this.P, localUrl(assets, 'ui/battlecommon', this.name)) : null;
    if (this.slice) this.slice.visible = !!t;
    if (t) {
      const o = this.slice;
      if (o.texture !== t) o.texture = t;
      o.scale.set(u * sx, u);
      o.width = wU + grow[0]; o.height = hU + grow[1];
      o.position.set(cx - (wU + grow[0]) * u * sx / 2, cy - (hU + grow[1]) * u / 2);
    }
    if (this.rect) {
      this.rect.visible = !t;
      if (!t) { this.rect.position.set(cx - wU * u * sx / 2, cy); this.rect.width = wU * u * sx; this.rect.height = hU * u; }
    }
  }
}

/**
 * The HP / SP / ammo bars of one allied unit (operator or summon), drawn into `parent` (the view's HUD container).
 * `update` places them; `hide` hides them; they go with the parent.
 */
export class AllyBars {
  /** @param {typeof PIXI} P @param {PIXI.Container} parent */
  constructor(P, parent) {
    this.P = P;
    this.anchor = HUD_ANCHOR; // hud_unit's centre over the unit's point (units.js: 0 for a model at its prefab place)
    const B = ALLY_BAR;
    this.root = new P.Container();
    parent.addChild(this.root);
    this.plate = new Plate(P, this.root, { ...PLATE, alpha: B.plateAlpha, bare: B.plateAlpha * PLATE.core });
    this.ghost = rect(P, this.root, B.ghost, B.alpha);
    this.hp = rect(P, this.root, B.hp, B.alpha);
    this.shield = rect(P, this.root, B.shield, B.shieldAlpha); // the barrier's end of the HP fill (shieldedBar)
    this.shield.visible = false;
    this.sp = rect(P, this.root, B.sp, B.alpha);
    this.spTint = rect(P, this.root, B.overTint, B.overTintAlpha); // a 过载 skill's spent first half (overloadBar)
    this.spTint.visible = false;
    this.ammoTrack = rect(P, this.root, B.bullets.track, B.bullets.trackAlpha);
    /** @type {PIXI.Sprite[]} */
    this.blocks = [];
    this.root.visible = false;
  }

  hide() { this.root.visible = false; }

  /**
   * Draw for feet at (x, y) with `u` px per unit: `hp` / `ghost` (shares 0..1 of the max HP; `hp` null: no
   * HP bar — a single row stands at the centre of the two, as the client's slider grid places it), `sp` (share 0..1 or null: no
   * SP bar), `cast` (the skill runs: the SP bar is its remaining duration), `ammo` ([left, max] or null), `split` (the
   * barrier's share of the HP fill's length, shieldedBar — 0: none), `overload` (a 过载 skill runs: overloadBar), `overloaded` (it has overloaded);
   * `assets` for the plate sprite. Returns the bottom edge (px) of the bars.
   * @param {number} x @param {number} y @param {number} u
   * @param {{ hp: number | null, ghost: number, sp?: number | null, cast?: boolean, ammo?: readonly number[] | null, split?: number,
   *   overload?: boolean, overloaded?: boolean }} bar
   * @param {HudAssets} [assets]
   */
  update(x, y, u, { hp, ghost, sp = null, cast = false, ammo = null, split = 0, overload = false, overloaded = false }, assets = null) {
    const B = ALLY_BAR;
    this.root.visible = true;
    const w = B.w * u, h = B.h * u, x0 = x - w / 2;
    const rows = hp == null || (sp == null && !ammo) ? 1 : 2;
    const mid = hudAnchorY(y, u, this.anchor) + B.y * u, hy = mid - ((rows - 1) * h) / 2; // the first row's centre
    this.hp.visible = this.ghost.visible = hp != null;
    this.plate.update(assets, x, mid, B.w, rows * B.h, B.grow, u);
    this.ghost.position.set(x0, hy); this.ghost.width = w * clamp(ghost, 0, 1); this.ghost.height = h;
    this.hp.position.set(x0, hy); this.hp.width = w * clamp(hp ?? 0, 0, 1); this.hp.height = h;
    const sw = hp == null ? 0 : this.hp.width * clamp(split, 0, 1);
    this.shield.visible = sw > 0;
    if (sw > 0) { this.shield.position.set(x0 + this.hp.width - sw, hy); this.shield.width = sw; this.shield.height = h; }
    const sy = hp == null ? hy : hy + h;
    const showAmmo = !!ammo && ammo[1] > 0;
    const ov = overload && cast;
    this.sp.visible = sp != null && !showAmmo;
    this.spTint.visible = false;
    if (this.sp.visible) {
      let k = clamp(/** @type {number} */ (sp), 0, 1), color = /** @type {number} */ (cast ? B.cast : B.sp), alpha = /** @type {number} */ (B.alpha);
      if (ov) {
        const R = OVERLOAD_RATIO;
        if (k > R) {
          k = clamp((k - R) / (1 - R), 0, 1);
          this.spTint.visible = k < 1;
          if (k < 1) { this.spTint.position.set(x0 + w * k, sy); this.spTint.width = w * (1 - k); this.spTint.height = h; }
        } else { k = clamp(k / R, 0, 1); color = B.over; alpha = B.overAlpha; }
      }
      if (this.sp.tint !== color) this.sp.tint = color;
      if (this.sp.alpha !== alpha) this.sp.alpha = alpha;
      this.sp.position.set(x0, sy); this.sp.width = w * k; this.sp.height = h;
    }
    let bullets = showAmmo ? ammo : null, over = false;
    if (!ov) /** @type {number | null} */ this.overShown = null;
    if (bullets && ov) {
      const half = bullets[1] * OVERLOAD_RATIO, left = bullets[0], fits = left <= half + 1e-9;
      over = overloaded || fits;
      // refilled above the ratio once overloaded: UIBulletBar.ShowBulletCount ignores a count above its max, so the overload
      // bar keeps what it last showed (the client's vertex colour)
      if (over && fits) this.overShown = left;
      bullets = over ? (left > 0 ? [fits ? left : this.overShown ?? half, half] : null) : [Math.max(0, left - half), /** @type {readonly number[]} */ (bullets)[1] - half];
    }
    drawBullets(this, bullets, x0, sy, w, h, over ? B.overBullets : B.bullets);
    this.box = { x0, w, top: hy - h / 2 };
    return hy - h / 2 + rows * h;
  }
}

/**
 * Bullet blocks (see header) in `o.blocks` (made on use in `o.root`), on `o.ammoTrack` where the bar has one: `ammo`
 * [left, max] or null (hidden), the row's left `x0`, centre `y`, size `w` × `h` px, the bar's style.
 * @param {{ P: typeof PIXI, root: PIXI.Container, ammoTrack?: PIXI.Sprite, blocks: PIXI.Sprite[] }} o
 * @param {readonly number[] | null | undefined} ammo
 * @param {number} x0 @param {number} y @param {number} w @param {number} h @param {BulletStyle} style
 */
function drawBullets(o, ammo, x0, y, w, h, { color, gapFactor, track, trackAlpha = 1 }) {
  if (o.ammoTrack) o.ammoTrack.visible = !!ammo;
  let used = 0;
  if (ammo) {
    if (o.ammoTrack && track != null) {
      if (o.ammoTrack.tint !== track) { o.ammoTrack.tint = track; o.ammoTrack.alpha = trackAlpha; }
      o.ammoTrack.position.set(x0, y); o.ammoTrack.width = w; o.ammoTrack.height = h;
    }
    const max = Math.max(1, Math.round(ammo[1])), left = clamp(Math.round(ammo[0]), 0, max);
    const c = bulletCells(max, gapFactor), bw = c.size * w;
    const block = (/** @type {number} */ i) => {
      let b = o.blocks[i];
      if (!b) b = o.blocks[i] = rect(o.P, o.root, color, 1);
      else if (b.tint !== color) b.tint = color;
      b.visible = true;
      return b;
    };
    if (bw >= AMMO_BLOCK_MIN && max < BULLET_NO_GAP) {
      for (let i = 0; i < left; i++) { const b = block(i); b.position.set(x0 + (i * c.pitch + c.from) * w, y); b.width = bw; b.height = h; }
      used = left;
    } else if (left > 0) {
      const b = block(0); b.position.set(x0, y); b.width = (w * left) / max; b.height = h;
      used = 1;
    }
  }
  for (let i = used; i < o.blocks.length; i++) o.blocks[i].visible = false;
}

/** One row of an enemy's bars: its plate(s) and fills. @typedef {{ frame?: Plate, plate: Plate, ghost?: PIXI.Sprite, fill: PIXI.Sprite }} BarRow */

/** α of the white delayed loss on an enemy's HP bar. */
const GHOST_ALPHA = 0.7;
/** @param {BarRow | null} row */
function hideRow(row) {
  if (row) for (const o of [row.frame?.slice, row.frame?.rect, row.plate.slice, row.plate.rect, row.fill]) if (o) o.visible = false;
}

/**
 * The HP bar of an enemy (see header): `kind` 'normal' | 'boss' | 'giant' (`giant` = its giantBossOf panel), `ally`: an
 * enemy's record on our side (its HP in the ally blue, ColorRes.COLOR_FOR_ALLY_HP). `hit()` flashes a giant's bar; textures of the emblem / frame / glow come from `assets` once loaded (none: plain bars).
 */
export class EnemyBars {
  /** @param {typeof PIXI} P @param {PIXI.Container} parent @param {string} kind @param {GiantBoss | null} [giant] @param {boolean} [ally] */
  constructor(P, parent, kind, giant = null, ally = false) {
    this.P = P; this.kind = kind; this.giant = giant;
    this.anchor = HUD_ANCHOR;
    const B = this.B = kind === 'giant' ? GIANT_BAR : kind === 'boss' ? BOSS_BAR : ENEMY_BAR;
    this.root = new P.Container();
    parent.addChild(this.root);
    this.emblem = B.emblem ? new P.Sprite(P.Texture.EMPTY) : null;
    if (this.emblem) { this.emblem.anchor.set(0.5); this.emblem.visible = false; this.root.addChild(this.emblem); }
    this.hitGlow = B.hit ? slice(P, this.root, B.hit.border) : null;
    if (this.hitGlow) { this.hitGlow.tint = /** @type {BarHit} */ (B.hit).tint; this.hitGlow.visible = false; }
    // a row: its plate(s) and fills — the giant panel's hard black plate under a white frame, the others' sprite_bg plate
    /** @param {number} color @param {number} alpha @param {boolean} sp */
    const row = (color, alpha, sp) => {
      const r = /** @type {BarRow} */ ({});
      if (B.frame) r.frame = new Plate(P, this.root, { name: B.frame.name, border: B.frame.border, tint: 0xffffff, alpha: B.frame.alpha });
      r.plate = B.hard ? new Plate(P, this.root, { name: null, border: [0, 0, 0, 0], alpha: B.plateAlpha, bare: B.plateAlpha })
        : new Plate(P, this.root, { ...PLATE, alpha: B.plateAlpha, bare: B.plateAlpha * PLATE.core });
      if (!sp) r.ghost = rect(P, this.root, 0xffffff, GHOST_ALPHA);
      r.fill = rect(P, this.root, color, alpha);
      return r;
    };
    this.hpRow = ally ? row(ALLY_BAR.hp, ALLY_BAR.alpha, false) : row(B.hp, B.alpha, false);
    this.hp = this.hpRow.fill; this.ghost = this.hpRow.ghost;
    /** @type {BarRow | null} */
    this.spRow = null;
    /** @type {BarRow | null} */
    this.castRow = null;   // (a giant's cast slider, in the SP row's place)
    /** @type {PIXI.Sprite[]} */
    this.blocks = [];
    this.age = giant ? -(giant.delay || 0) : 0;   // game seconds since a giant's panel came up (GIANT_ANIM)
    this.spAge = 0;
    this.hitAge = Infinity;
    this.root.visible = false;
  }

  hide() { this.root.visible = false; }

  /** A hit: a giant's bar flashes (GIANT_ANIM). */
  hit() { if (this.hitGlow) this.hitAge = 0; }

  /**
   * A row under the HP bar in style `S` — the SP (`old` = `spRow`) or the cast (`castRow`) — at its place for the HP bar's
   * centre (cx, cy), its fill the share `k` at alpha `alpha`; made at its first use. Returns the row.
   * @param {BarRow | null} old @param {BarSp} S @param {number} k @param {number} alpha @param {number} cx @param {number} cy @param {number} u @param {number} sx
   * @param {HudAssets} assets
   */
  _under(old, S, k, alpha, cx, cy, u, sx, assets) {
    const B = this.B, w = B.w * sx * u, sy = cy + S.dy * u;
    let q = old;
    if (!q) {
      const P = this.P;
      q = /** @type {BarRow} */ ({});
      if (B.frame) q.frame = new Plate(P, this.root, { name: B.frame.name, border: B.frame.border, tint: 0xffffff, alpha: S.frameAlpha ?? B.frame.alpha });
      q.plate = B.hard ? new Plate(P, this.root, { name: null, border: [0, 0, 0, 0], alpha: B.plateAlpha, bare: B.plateAlpha })
        : new Plate(P, this.root, { ...PLATE, alpha: S.alpha, bare: S.alpha * PLATE.core });
      q.fill = rect(P, this.root, S.color, S.alpha);
    }
    if (q.frame) q.frame.update(assets, cx, sy, B.w, S.h, /** @type {readonly number[]} */ (S.frameGrow), u, sx);
    q.plate.update(assets, cx, sy, B.w + (B.hard ? S.grow[0] : 0), S.h + (B.hard ? S.grow[1] : 0), B.hard ? [0, 0] : S.grow, u, sx);
    q.fill.visible = true; q.fill.alpha = alpha; q.fill.position.set(cx - w / 2, sy); q.fill.width = w * clamp(k, 0, 1); q.fill.height = S.h * u;
    return q;
  }

  /**
   * Draw for the unit's point (x, y), `u` px per unit, `wu` px per UI world unit (the giant's offset: uiWorldPx), `dt` game s; `hp` / `ghost` shares of
   * the max HP, `sp` a boss's SP share (null: none), `cast` the share left of the SP skill it casts (null: none; a giant's), `ammo` [left, max] (its bullets: 圣堂剑士, the 寻路者 trio); `assets` for the sprites.
   * @param {number} x @param {number} y @param {number} u @param {number} wu @param {number} dt
   * @param {{ hp: number, ghost: number, sp?: number | null, cast?: number | null, ammo?: readonly number[] | null }} bar
   * @param {HudAssets} assets
   */
  update(x, y, u, wu, dt, { hp, ghost, sp = null, cast = null, ammo = null }, assets) {
    const B = this.B;
    if (this.giant) this.age += dt;
    this.root.visible = this.age >= 0;
    const sx = this.giant ? this.giant.sx : 1;
    const w = B.w * sx * u, h = B.h * u;
    let cx = x, cy;
    if (this.giant) { cx += this.giant.off[0] * wu; cy = y - this.giant.off[1] * wu + B.y * u; }
    else cy = hudAnchorY(y, u, this.anchor) + B.y * u;
    // a bullet row while a bullet is left (UIHudEnemyBulletBar.get_needToShow: SP > 0): the prefab's slider grid centres the
    // rows it shows on the single one's place, their one plate behind both
    const bullets = B.bullets && ammo && Math.round(ammo[0]) > 0 ? ammo : null, rows = bullets ? 2 : 1;
    const mid = cy;
    cy -= ((rows - 1) * h) / 2;
    const x0 = cx - w / 2;
    const tex = (/** @type {string} */ n) => texOf(this.P, localUrl(assets, 'ui/battlecommon', n));
    if (this.emblem) {
      const t = tex(/** @type {BarEmblem} */ (B.emblem).name);
      this.emblem.visible = !!t;
      if (t) { this.emblem.texture = t; this.emblem.position.set(cx, cy + /** @type {BarEmblem} */ (B.emblem).dy * u); this.emblem.width = /** @type {BarEmblem} */ (B.emblem).w * u; this.emblem.height = /** @type {BarEmblem} */ (B.emblem).h * u; if (this.giant) this.emblem.alpha = eased(this.age, GIANT_ANIM.spread); }
    }
    if (this.hitGlow) {
      // (a hit during the first flash: the two tweens write the same colour, the hit's is taken [ASSUMED: the engine's order])
      this.hitAge += dt;
      const peak = /** @type {BarHit} */ (B.hit).alpha, first = this.age - GIANT_ANIM.spread;
      const glow = this.hitAge < GIANT_ANIM.flash ? flashAlpha(this.hitAge, GIANT_ANIM.hitFrom, peak) : first > 0 && first < GIANT_ANIM.flash ? flashAlpha(first, 0, peak) : 0;
      const t = glow > 0 ? tex(/** @type {BarHit} */ (B.hit).name) : null;
      this.hitGlow.visible = !!t;
      if (t) {
        const g = /** @type {BarHit} */ (B.hit).grow;
        this.hitGlow.texture = t; this.hitGlow.alpha = glow;
        this.hitGlow.scale.set(u * sx, u); this.hitGlow.width = B.w + g[0]; this.hitGlow.height = B.h + g[1];
        this.hitGlow.position.set(cx - (B.w + g[0]) * u * sx / 2, cy - (B.h + g[1]) * u / 2);
      }
    }
    const r = this.hpRow, lost = /** @type {PIXI.Sprite} */ (r.ghost);
    let open = sx, grown = 1;   // the plates' and the fill's share of their width (a giant's coming up)
    if (this.giant) {
      const filling = this.age - GIANT_ANIM.spread, k = eased(filling, GIANT_ANIM.fillFade);
      open = Math.max(1e-3, eased(this.age, GIANT_ANIM.spread)) * sx;
      grown = eased(filling, GIANT_ANIM.fill);
      r.fill.alpha = GIANT_ANIM.from + (B.alpha - GIANT_ANIM.from) * k;
      lost.alpha = GIANT_ANIM.from + (GHOST_ALPHA - GIANT_ANIM.from) * k;
    }
    if (r.frame) r.frame.update(assets, cx, cy, B.w, B.h, /** @type {BarFrame} */ (B.frame).grow, u, open);
    r.plate.update(assets, cx, mid, B.w + (B.hard ? B.grow[0] : 0), rows * B.h + (B.hard ? B.grow[1] : 0), B.hard ? [0, 0] : B.grow, u, open);
    lost.position.set(x0, cy); lost.width = w * clamp(ghost, 0, 1) * grown; lost.height = h;
    r.fill.position.set(x0, cy); r.fill.width = w * clamp(hp, 0, 1) * grown; r.fill.height = h;
    let bottom = cy + h / 2;
    // a boss's SP row (BOSS_BAR / GIANT_BAR sp) under the HP bar; while a giant's SP skill casts, the cast slider there
    // (UIEnemyGiantBossInfoPanel._UpdateInternal: isSkillAffecting && isSpCostSkill → skillRemainingProgress)
    const C = cast != null ? B.cast : null, S = !C && sp != null ? B.sp : null;
    if (S) {
      if (this.giant && this.age > 0) this.spAge += dt;
      const a = this.giant ? GIANT_ANIM.from + (S.alpha - GIANT_ANIM.from) * eased(this.spAge, GIANT_ANIM.spFade) : S.alpha;
      this.spRow = this._under(this.spRow, S, /** @type {number} */ (sp), a, cx, cy, u, sx, assets);
    } else hideRow(this.spRow);
    if (C) this.castRow = this._under(this.castRow, C, /** @type {number} */ (cast), C.alpha, cx, cy, u, sx, assets); else hideRow(this.castRow);
    const under = C || S;
    if (under) bottom = cy + (under.dy + under.h / 2) * u;
    if (B.bullets) drawBullets(this, bullets, x0, cy + h, w, h, B.bullets);
    if (bullets) bottom += h;
    this.box = { x0, w, top: cy - h / 2 };
    return bottom;
  }
}

/**
 * A 9-sliced sprite (PIXI NineSlicePlane; a plain Sprite where there is none), anchored at its top-left.
 * @param {typeof PIXI} P
 * @param {PIXI.Container} parent
 * @param {readonly number[]} border [left, top, right, bottom]
 */
function slice(P, parent, [l, t, r, b]) {
  const o = P.NineSlicePlane ? new P.NineSlicePlane(P.Texture.WHITE, l, t, r, b) : new P.Sprite(P.Texture.WHITE);
  parent.addChild(o);
  return o;
}

/** @type {(assets: HudAssets, group: string, name: string | null) => string | null | undefined} */
const localUrl = (assets, group, name) => (typeof assets?.localUrl === 'function' ? assets.localUrl(group, name) : null);

/**
 * The official prep tier chip of tier 1..6: `{ tex, k }` — `k` = HUD units per texture px (the interior sized as the
 * official's) — or null while none is installed / loaded (the caller keeps its drawn chip). `assets`: the view's store.
 * @param {typeof PIXI} P @param {HudAssets} assets @param {number} tier
 * @returns {{ tex: PIXI.Texture, k: number } | null}
 */
export function prepChip(P, assets, tier) {
  const t = clamp(tier | 0 || 1, 1, 6);
  const sharp = (typeof assets?.ui === 'function' ? assets.ui(`shopCard/img_chess_level_${t}`) : null) || localUrl(assets, 'ui/battle', `img_chess_level_${t}`);
  let tex = texOf(P, sharp);
  if (tex) return { tex, k: PREP_CHIP.interior / 39 };
  tex = texOf(P, localUrl(assets, 'ui/battle', `autochess_level_${t}`));
  return tex ? { tex, k: PREP_CHIP.interior / 30 } : null;
}

/**
 * The prep equipment bar's textures `{ bg, normal, gold }`, or null while they are not installed / loaded.
 * @typedef {{ bg: PIXI.Texture, normal: PIXI.Texture, gold: PIXI.Texture }} EquipTex
 * @param {typeof PIXI} P @param {HudAssets} assets @returns {EquipTex | null}
 */
export function equipTextures(P, assets) {
  const bg = texOf(P, localUrl(assets, 'ui/battlecommon', 'equip_bg'));
  const normal = texOf(P, localUrl(assets, 'ui/battlecommon', 'equip_normal_icon'));
  const gold = texOf(P, localUrl(assets, 'ui/battlecommon', 'equip_gold_icon'));
  return bg && normal && gold ? { bg, normal, gold } : null;
}

/** The plate under a hand token stack's count (PREP_TOKEN), or null while it is not installed / loaded. @param {typeof PIXI} P @param {HudAssets} assets */
export const tokenCountPlate = (P, assets) => texOf(P, localUrl(assets, 'ui/battlecommon', 'token_cnt_bg'));

/**
 * The prep equipment bar of one piece (see header), drawn into `parent`. An operator with more than two equipment
 * slots (规程's “暴躁铁皮”: 4, elite 6 — the record's `equipSlots`) gets one official pill per two slots, stacked upwards.
 * The field no longer asks for that: such an operator shows no pill at all in the official game (CN player report, maintainer
 * decision 2026-11-14 — UnitView skips the bar).
 * Pills and dashes are made the first time a piece needs them and kept (no allocation in a frame that needs no more).
 */
export class EquipBar {
  /** @param {typeof PIXI} P @param {PIXI.Container} parent */
  constructor(P, parent) {
    this.P = P;
    this.anchor = HUD_ANCHOR;
    this.root = new P.Container();
    /** @type {PIXI.Sprite[]} */
    this.bgs = [];
    /** @type {PIXI.Sprite[]} */
    this.slots = [];
    this._grow(2);
    this.root.visible = false;
    parent.addChild(this.root);
  }

  /** Enough pills and dashes for `n` slots (bgs first, so the dashes draw over every pill). @param {number} n */
  _grow(n) {
    const P = this.P;
    const mk = () => { const s = new P.Sprite(P.Texture.EMPTY); s.anchor.set(0.5); return s; };
    while (this.bgs.length * 2 < n) { const bg = mk(); this.bgs.push(bg); this.root.addChildAt(bg, this.bgs.length - 1); }
    while (this.slots.length < n) { const sl = mk(); this.slots.push(sl); this.root.addChild(sl); }
  }

  hide() { this.root.visible = false; }

  /**
   * Draw for feet at (x, y), `u` px per unit, for `gold` (one boolean per equipped item) on `slots` equipment slots
   * (at least the items; 2 by default) with textures `t`.
   * @param {number} x @param {number} y @param {number} u @param {readonly unknown[]} gold @param {EquipTex} t
   * @param {number} [slots]
   */
  update(x, y, u, gold, t, slots = 2) {
    const E = PREP_EQUIP;
    const n = Math.max(2, slots | 0, gold.length);
    const pills = Math.ceil(n / 2);
    if (this.bgs.length < pills) this._grow(pills * 2);
    this.root.visible = true;
    const cx = x + E.x * u, cy = hudAnchorY(y, u, this.anchor) - E.y * u;
    for (let k = 0; k < this.bgs.length; k++) {
      const bg = this.bgs[k];
      bg.visible = k < pills;
      if (!bg.visible) continue;
      bg.texture = t.bg; bg.position.set(cx, cy - k * E.rise * u); bg.width = E.w * u; bg.height = E.h * u;
    }
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      s.visible = i < gold.length;
      if (!s.visible) continue;
      s.position.set(cx + E.slots[i % 2] * u, cy - Math.floor(i / 2) * E.rise * u);
      if (gold[i]) { s.texture = t.gold; s.width = t.gold.width * E.scale * u; s.height = t.gold.height * E.scale * u; }
      else { s.texture = t.normal; s.width = E.slotW * u; s.height = E.slotH * u; }
    }
  }
}

/** @typedef {{ bg: PIXI.Texture, fill: PIXI.Texture, lack: PIXI.Texture }} RespawnTex */
/** @type {RespawnTex | null} */
let _respawnTex = null, /** @type {HudAssets} */ _respawnAssets = null; // the textures once all three are loaded, per asset store
/**
 * The redeploy countdown's textures `{ bg, fill, lack }`, or null while they are not installed / loaded or there is no
 * SimpleMesh (the fill is a RadialFill mesh, as the element ring's).
 * @param {typeof PIXI} P @param {HudAssets} assets @returns {RespawnTex | null}
 */
export function respawnTextures(P, assets) {
  if (!P.SimpleMesh) return null;
  if (_respawnTex && _respawnAssets === assets) return _respawnTex;
  const bg = texOf(P, localUrl(assets, 'ui/battlecommon', 'countdown_background'));
  const fill = texOf(P, localUrl(assets, 'ui/battlecommon', 'countdown_fill'));
  const lack = texOf(P, localUrl(assets, 'ui/battlecommon', 'cost_lack'));
  if (!(bg && fill && lack)) return null;
  _respawnAssets = assets;
  return (_respawnTex = { bg, fill, lack });
}

/** The redeploy countdown of one knocked-out operator (see header), drawn into `parent`. */
export class RespawnHud {
  /** @param {typeof PIXI} P @param {PIXI.Container} parent */
  constructor(P, parent) {
    this.anchor = HUD_ANCHOR;
    this.root = new P.Container();
    const mk = () => { const s = new P.Sprite(P.Texture.EMPTY); s.anchor.set(0.5); return s; };
    this.bg = mk();
    this.root.addChild(this.bg);
    // the fill: the ring sprite as a Radial360 fan mesh (RadialFill: batched with the sprites, no stencil mask, its
    // vertices rewritten only when the share moves), sized in HUD units under a scaled container
    this.fillRoot = new P.Container();
    this.root.addChild(this.fillRoot);
    this.fill = new RadialFill(P, this.fillRoot);
    this.lack = mk();
    this.root.addChild(this.lack);
    this.root.visible = false;
    parent.addChild(this.root);
  }

  hide() { this.root.visible = false; }

  /**
   * Draw for feet at (x, y), `u` px per unit, with textures `t`: `amount` = the fill's share (the client sets
   * 1 − Card.respawnProgress, the time left) on countdown_background, or null for cost_lack alone (the timer is done
   * but the card is not readyToSpawn).
   * @param {number} x @param {number} y @param {number} u @param {number | null} amount @param {RespawnTex} t
   */
  update(x, y, u, amount, t) {
    const R = RESPAWN_HUD;
    this.root.visible = true;
    this.root.position.set(x, hudAnchorY(y, u, this.anchor) - R.y * u);
    const counting = amount != null;
    this.bg.visible = this.fillRoot.visible = counting; this.lack.visible = !counting;
    if (!counting) {
      this.lack.texture = t.lack; this.lack.width = this.lack.height = R.size * u;
      return;
    }
    this.bg.texture = t.bg; this.bg.width = this.bg.height = R.size * u;
    this.fillRoot.scale.set(u);
    this.fill.update(t.fill, R.fill, Number(amount) || 0);
  }
}

// ---- the hunter's bullets --------------------------------------------------------------------------------------------
// A 猎手's rounds stand beside the unit on a bar of their own (client HunterBulletBarPluginTalent → UIFollowHunterBulletSlider,
// arts/ui/[uc]battlecommon.ab `hunter_bullet_bar_plugin`, put into hud_unit's `pluginFromTalents` at its centre): sprite_hunter_bullet
// 22.1 × 52.38 centred 52.9 right of and 6.7 under hud_unit's centre, and in it, 14.73 × 45.02 on the same centre, the
// rounds left as blocks from the bottom up (UIBulletBar upright: material ui_battle_ally_hunter_bullet_bar `_UseVertical`,
// white α .6, `_gapFactor` .09). Checked on an official 1920×1080 capture: frame 51 px high, blocks 6 px at a 7.5 px pitch
// for 2 of 6. It fades in as the born state ends and out when the plugin needs no display, both over `_fadeInTime`: the
// prefab's `_fadeOutTime` 1 is never picked (the client asks whether its talent is there, not whether the bar shows), nor
// does `_targetAddTime` .7 hold the last round back (its tween is finished by the next frame's update).
// As the last round goes in while the bar shows (UpdateCharacter: m_lastCnt < count == max, m_hasDisplayed) it plays `fx`
// (`_effectKey`) on `_effectRoot`, the plugin's `root` 56.5 right of hud_unit's centre: BattleController.CreateEffectOn makes
// it the root's child and Misc.Reset zeroes its place, so the prefab's own root position (−3.1, −6.8) is not used.
export const HUNTER_BAR = Object.freeze({ root: 56.5, fx: Object.freeze(['snhunt', 'common_hunter_bullet_01']), x: 56.5 - 3.6, y: 6.7, w: 22.1, h: 52.38, barW: 14.73, barH: 45.02, color: 0xffffff, alpha: 0.6, gapFactor: 0.09, fade: 0.2, bareAlpha: 0.55 });

/** The rounds of one 猎手 (see above), drawn into `parent`; its sprites are made with the first rounds. */
export class HunterBar {
  /** @param {typeof PIXI} P @param {PIXI.Container} parent */
  constructor(P, parent) {
    this.P = P;
    this.anchor = HUD_ANCHOR;
    this.root = new P.Container();
    this.bg = new P.Sprite(P.Texture.EMPTY); this.bg.anchor.set(0.5);
    this.root.addChild(this.bg);
    /** @type {PIXI.Sprite[]} */
    this.blocks = [];
    this.k = 0;   // the fade, 0..1
    /** @type {number} */ this.left = 0; /** @type {number} */ this.max = 1;   // the rounds drawn last
    this.shown = false;   // whether it had rounds to show at the last update (the client's m_hasDisplayed)
    /** The plugin's `root` on screen (CSS px), kept in step for the effect played on it; `on` while the bar is drawn. */
    this.at = { x: 0, y: 0, on: false };
    this.root.visible = false;
    parent.addChild(this.root);
  }

  /** Off the field: the next deployment fades in anew. */
  hide() { this.k = 0; this.shown = this.at.on = this.root.visible = false; }

  /**
   * Draw for feet at (x, y), `u` px per unit: `rounds` [left, max], or null (no display: what was drawn last fades out);
   * `dt` = battle seconds since the last call.
   * @param {number} x @param {number} y @param {number} u @param {number} dt @param {readonly number[] | null | undefined} rounds
   * @param {HudAssets} [assets]
   * @returns {boolean} whether the last round has just gone in (HUNTER_BAR `fx` plays at `at`)
   */
  update(x, y, u, dt, rounds, assets = null) {
    const H = HUNTER_BAR, was = this.shown;
    this.shown = !!rounds;
    this.k = clamp(this.k + (rounds ? dt : -dt) / H.fade, 0, 1);
    this.at.on = this.root.visible = this.k > 0;
    if (!this.root.visible) return false;
    this.at.x = x + H.root * u; this.at.y = hudAnchorY(y, u, this.anchor);
    this.root.alpha = this.k * (2 - this.k);   // (DOTween's default ease, OutQuad)
    const cx = x + H.x * u, cy = hudAnchorY(y, u, this.anchor) + H.y * u;
    const t = texOf(this.P, localUrl(assets, 'ui/battlecommon', 'sprite_hunter_bullet'));
    const tex = t || this.P.Texture.WHITE;     // without the client's sprite a plain dark plate
    if (this.bg.texture !== tex) { this.bg.texture = tex; this.bg.tint = t ? 0xffffff : 0x000000; this.bg.alpha = t ? 1 : H.bareAlpha; }
    this.bg.position.set(cx, cy); this.bg.width = H.w * u; this.bg.height = H.h * u;
    const had = this.left;
    if (rounds) { this.max = Math.max(1, Math.round(rounds[1])); this.left = clamp(Math.round(rounds[0]), 0, this.max); }
    const { max, left } = this;
    const c = bulletCells(max, H.gapFactor), len = H.barH * u, bottom = cy + len / 2;
    for (let i = 0; i < Math.max(left, this.blocks.length); i++) {
      const b = this.blocks[i] || (this.blocks[i] = rect(this.P, this.root, H.color, H.alpha));
      b.visible = i < left;
      if (!b.visible) continue;
      b.position.set(cx - (H.barW * u) / 2, bottom - (i * c.pitch + c.from + c.size / 2) * len);
      b.width = H.barW * u; b.height = c.size * len;
    }
    return was && !!rounds && left === max && left > had;
  }
}

// ---- the stored-charge mark --------------------------------------------------------------------------------------------
// An AUTO skill that can be charged more than once (可充能N次: 瑕光 / 塞雷娅 S1 …) shows its stored charges over the unit
// (client UIHudCharSkillMarkPanel.UpdatePlugin: the panel's `_autoSkillMark` on while BasicSkill.availableCnt > 0, its
// `_skillCntLabel` that count — sim local-hud.js chargeMark, b.snap `charge`). arts/ui/[uc]battlecommon.ab
// char_skill_mark_panel `auto_skill_ready`: sprite_circle 36×36 #404040 α .39, its child sprite_auto (the ring of arrows)
// 50×50 #ffd900 turning on its TweenRotate (local z 0 → 360 in 10 s, Ease Linear, loop −1 Restart, _ignoreTimeScale:
// ConstructTweener = DORotate(…, RotateMode.LocalAxisAdd), so one turn every 10 s of real time, counter-clockwise on
// screen), and text_skill_cnt (50×40, size 26, centred 3 up, #ffd900, font Novecentowide-Normal, Shadow black α .5 at
// (1, −1): 1 right, 1 down). The ring starts its turn when the mark appears [추정: the tween's phase]. The number sits as
// Unity lays the line: the font asset (Novecentowide-Normal, size 16: m_Ascent 16.8, m_LineSpacing 19.2) centres a line box
// of 1.2 em in the text rect with the baseline 1.05 em under its top, so the baseline is (1.05 − 0.6) × 26 − 3 = 8.7 units
// under the ring's centre and the digit (cap 0.7 em) about centred; Pixi's own box (glyph-measured ascent, the shadow
// added to its size) would leave it high, so the label is placed by its baseline and advance width. The panel follows the unit's head point
// (`_FollowPosition`: the head transform's UI position + (0, 0.3, 0) — m_defaultSkillMarkLocalPositionOffset); here the
// operator's `head` of fxpoints.js (char_points.py `_headTransform`: 400 skeleton units up for 128 of 130 operators) on the
// drawn model, `headUp` units higher [추정: 0.3 of the UI camera's world taken as 30 canvas units]; a unit without a
// points entry or a drawn model uses the prefab's own place, 154.7 over hud_unit.
export const SKILL_MARK = Object.freeze({ y: 154.7, headUp: 30, disc: 36, discColor: 0x404040, discAlpha: 0.39, ring: 50, color: 0xffd900, text: 26, textY: 3, baseline: (1.05 - 1.2 / 2) * 26 - 3, turn: 10 });
const MARK_FONT = ['Novecento Wide', 'Bender', 'sans-serif'];
/** The ring's angle (radians, Pixi: clockwise positive) `t` seconds after the mark appeared: −360° per SKILL_MARK.turn. @param {number} t */
export const markRingAngle = (t) => -((((t % SKILL_MARK.turn) + SKILL_MARK.turn) % SKILL_MARK.turn) / SKILL_MARK.turn) * Math.PI * 2;
const wallSec = () => (globalThis.performance?.now?.() ?? Date.now()) / 1000;
/**
 * The points table of fxpoints.js by the members read here: per model, its head point's place per side.
 * @typedef {{ [model: string]: { head?: { F?: { at?: unknown }, B?: { at?: unknown }, D?: { at?: unknown } } } | undefined }} HeadPoints
 * @typedef {{ info?: { spine?: string | null, defId?: string } | null, entryBack?: unknown, entryDown?: unknown, spineReady?: unknown, modelSY?: number,
 *   root?: { y: number } | null, body?: { y?: number } | null }} HeadView the unit view's members read (render/units.js)
 */
/** @type {HeadPoints | null} */
let markPoints = null;
loadPoints().then((/** @type {HeadPoints | null} */ p) => { markPoints = p; });
/**
 * The screen y (px) of a view's head point on its drawn model, or null (no points entry, no model drawn yet).
 * @param {HeadView | null | undefined} v @param {HeadPoints | null} [points]
 */
export function headPointY(v, points = markPoints) {
  const e = v?.info && points?.[/** @type {string} */ (v.info.spine || v.info.defId)]?.head;
  // e is set only for a view (v?.info): the reads below are on that view
  const side = e && pointSides(e, drawnFace(v))[0];
  const at = side?.at;
  if (!Array.isArray(at) || !Number.isFinite(at[1]) || !/** @type {HeadView} */ (v).spineReady || !Number.isFinite(/** @type {HeadView} */ (v).modelSY) || !/** @type {HeadView} */ (v).root) return null;
  return /** @type {{ y: number }} */ (/** @type {HeadView} */ (v).root).y + (/** @type {HeadView} */ (v).body?.y || 0) - at[1] * Math.abs(/** @type {number} */ (/** @type {HeadView} */ (v).modelSY));
}

/** The stored-charge mark of one allied unit (see above), drawn into `parent`. */
export class SkillMark {
  /** @param {typeof PIXI} P @param {PIXI.Container} parent */
  constructor(P, parent) {
    this.P = P;
    this.anchor = HUD_ANCHOR;
    this.root = new P.Container();
    this.disc = new P.Sprite(P.Texture.EMPTY); this.disc.anchor.set(0.5);
    this.ring = new P.Sprite(P.Texture.EMPTY); this.ring.anchor.set(0.5);
    // drawn at 2× the official size and scaled down, so the glyphs stay sharp on a high-DPI view (the shadow's 1 unit = 2 px)
    this.label = new P.Text('', {
      fontFamily: MARK_FONT, fontSize: SKILL_MARK.text * 2, fill: SKILL_MARK.color,
      dropShadow: true, dropShadowColor: '#000000', dropShadowAlpha: 0.5, dropShadowDistance: 2 * Math.SQRT2, dropShadowAngle: Math.PI / 4, dropShadowBlur: 0,
    });
    this.label.anchor.set(0.5);
    this.root.addChild(this.disc, this.ring, this.label);
    this.root.visible = false;
    this.n = 0;
    this.t0 = 0;
    /** @type {{ w: number, top: number, pad: number } | null} */
    this.metric = null;
    parent.addChild(this.root);
    // a number drawn before the font arrived keeps the fallback face: draw (and measure) it again once loaded
    try { globalThis.document?.fonts?.load?.(`${SKILL_MARK.text * 2}px "${MARK_FONT[0]}"`)?.then?.(() => { if (!this.label.destroyed) { this.label.dirty = true; this.metric = null; } }, () => {}); } catch { /* ignore */ }
  }

  /** `{ w, top }` of the label (style px): its advance width, its baseline under the texture's top — as Pixi draws it — or null. */
  _metric() {
    if (this.metric) return this.metric;
    const TM = this.P.TextMetrics, st = this.label.style;
    if (typeof TM?.measureText !== 'function') return null;
    try {
      const m = TM.measureText(this.label.text || ' ', st);
      const pad = (st.padding || 0) + (st.strokeThickness || 0) / 2;
      this.metric = { w: m.lineWidths[0], top: pad + m.fontProperties.ascent, pad };
    } catch { return null; }
    return this.metric;
  }

  /**
   * The number by its baseline (SKILL_MARK.baseline under the ring's centre `cx, cy`) and advance width, `u` px per unit.
   * @param {number} cx @param {number} cy @param {number} u
   */
  _placeLabel(cx, cy, u) {
    const M = SKILL_MARK, k = u / 2, m = this._metric();
    if (!m) { this.label.anchor.set(0.5); this.label.position.set(cx, cy - M.textY * u); return; }
    this.label.anchor.set(0, 0);
    this.label.position.set(cx - (m.pad + m.w / 2) * k, cy + M.baseline * u - m.top * k);
  }

  hide() { this.root.visible = false; }

  /**
   * Draw for feet at (x, y), `u` px per unit, `n` stored charges (≤ 0: hidden), over the head of `view` when its model point
   * is known (headPointY); sprites from `assets` (local client); `now` = wall-clock seconds (the ring ignores game speed).
   * @param {number} x @param {number} y @param {number} u @param {number} n @param {HudAssets} [assets]
   * @param {HeadView | null} [view] @param {number} [now]
   */
  update(x, y, u, n, assets = null, view = null, now = wallSec()) {
    const M = SKILL_MARK;
    if (!(n > 0)) { this.hide(); return; }
    if (!this.root.visible) this.t0 = now;
    this.root.visible = true;
    const head = headPointY(view);
    const cx = x, cy = head != null ? head - M.headUp * u : hudAnchorY(y, u, this.anchor) - M.y * u;
    const disc = texOf(this.P, localUrl(assets, 'ui/battlecommon', 'sprite_circle'));
    const ring = texOf(this.P, localUrl(assets, 'ui/battlecommon', 'sprite_auto'));
    // without the client's sprites a plain dark disc stands for both (the number alone would float)
    this.disc.texture = disc || this.P.Texture.WHITE;
    this.disc.tint = M.discColor; this.disc.alpha = disc ? M.discAlpha : 0.6;
    this.disc.position.set(cx, cy); this.disc.width = this.disc.height = M.disc * u;
    this.ring.visible = !!ring;
    if (ring) { this.ring.texture = ring; this.ring.tint = M.color; this.ring.position.set(cx, cy); this.ring.width = this.ring.height = M.ring * u; this.ring.rotation = markRingAngle(now - this.t0); }
    if (this.n !== n) { this.n = n; this.label.text = String(n); this.metric = null; }
    this._placeLabel(cx, cy, u);
    this.label.scale.set(u / 2);
  }
}

// ---- element (EP) rings ----------------------------------------------------------------------------------------------
// Maintainer request 2026-10-07 (「원소 피해는 원형 바, 가운데 아이콘은 원소 유형에 따라 다르다」). The client's `char_ep_slider` /
// `enemy_ep_slider` (arts/ui/[uc]battlecommon.ab), their UIHudUnitEpSlider `_elementDatas` in ELEMENT_ORDER (neural,
// erosion, burn, apoptosis, and in the CN client a 5th, 狂躁 rampage: #ef2bcc on both rings — sim constants.js):
//   ally: ep_slider ×1.2 at 25.9 under hud_unit — ep_hit_spread (76×78, the element's colour, a pulse on a hit [추정 anim]),
//     ep_center_color (sprite_ep_color 28, the element's colour), ep_back (slider_ep_back 54, α .784), the back slider
//     (slider_ep_fill 28, white α .3: the value a moment ago, like the HP bar's loss) and the fill (slider_ep_fill 28,
//     white) — both Image type Filled, Radial360 from the top clockwise (FillOrigin 2: the empty wedge left of 12 o'clock,
//     as in CN captures 8 / 10) — and ep_icon (14×14: sprite_ep_icon / _water / _fire / _dark);
//   enemy: ×1.2 at 26.5 — ep_back (slider_ep_back_enemy 51), ep_center_color (slider_ep_color_enemy, a 27-px disc in a
//     51 rect), fill_back (slider_ep_fill_back_enemy 17, dark), the fill (slider_ep_fill_enemy 12, #d5d5d5), no icon;
//     on its burst ep_break_spread (41×42, the element's break colour) with ep_break_hint (33) [추정 anim].
// The value is render/units.js elementLeft(): the 元素值 left (PRTS 「以白条显示剩余的元素值」), refilling over a 爆发冷却.
// Sprites: local client ui/battlecommon; without them (or SimpleMesh) units.js keeps its drawn gauge row.

/**
 * @typedef {{ y: number, scale: number, color: Readonly<Record<string, number | undefined>>,
 *   icon: Readonly<Record<string, string | undefined>> }} EpAlly
 * @typedef {{ y: number, scale: number, color: Readonly<Record<string, number | undefined>>,
 *   breakColor: Readonly<Record<string, number | undefined>> }} EpEnemy
 * @typedef {'ally' | 'enemy'} EpSide
 * @type {Readonly<{ ally: EpAlly, enemy: EpEnemy }>}
 */
export const EP = Object.freeze({
  ally: Object.freeze({
    y: 25.9, scale: 1.2,
    color: Object.freeze({ neural: 0x00ffd8, erosion: 0x3da1ff, burn: 0xff4901, apoptosis: 0x474747, rampage: 0xef2bcc }),
    icon: Object.freeze({ neural: 'sprite_ep_icon', erosion: 'sprite_ep_water_icon', burn: 'sprite_ep_fire_icon', apoptosis: 'sprite_ep_dark_icon' }),
  }),
  enemy: Object.freeze({
    y: 26.5, scale: 1.2,
    color: Object.freeze({ neural: 0x149882, erosion: 0x266ad0, burn: 0xe3531a, apoptosis: 0x7c7c7c, rampage: 0xef2bcc }),
    breakColor: Object.freeze({ neural: 0x149882, erosion: 0x266ad0, burn: 0xe3531a, apoptosis: 0x1c1c1c, rampage: 0xef2bcc }),
  }),
});
/** Seconds of a hit pulse / a burst's spread [추정: the clips are animations not read here]. */
export const EP_PULSE = 0.4, EP_BREAK = 0.6;
const FAN = 48;

/** A texture drawn Filled Radial360 from the top, clockwise (Unity Image fill origin Top): a fan mesh over its square. */
class RadialFill {
  /** @param {typeof PIXI} P @param {PIXI.Container} parent */
  constructor(P, parent) {
    this.n = FAN + 2;
    this.v = new Float32Array(this.n * 2);
    this.uv = new Float32Array(this.n * 2);
    const idx = new Uint16Array(FAN * 3);
    for (let i = 0; i < FAN; i++) { idx[i * 3] = 0; idx[i * 3 + 1] = i + 1; idx[i * 3 + 2] = i + 2; }
    this.mesh = new P.SimpleMesh(P.Texture.WHITE, this.v, this.uv, idx);
    this.amount = -1; this.size = -1;
    parent.addChild(this.mesh);
  }

  /** Texture `t`, `size` local units across, fill `amount` 0..1. @param {PIXI.Texture} t @param {number} size @param {number} amount */
  update(t, size, amount) {
    const m = this.mesh;
    if (m.texture !== t) m.texture = t;
    amount = clamp(amount, 0, 1);
    if (Math.abs(amount - this.amount) < 1e-4 && size === this.size) return;
    this.amount = amount; this.size = size;
    const v = this.v, uv = this.uv;
    v[0] = 0; v[1] = 0; uv[0] = 0.5; uv[1] = 0.5;
    const end = amount * Math.PI * 2;
    for (let i = 0; i <= FAN; i++) {
      const a = -Math.PI / 2 + Math.min(end, (i / FAN) * Math.PI * 2);   // screen y down: increasing angle = clockwise
      const c = Math.cos(a), s = Math.sin(a), k = 0.5 / Math.max(Math.abs(c), Math.abs(s));
      uv[(i + 1) * 2] = 0.5 + c * k; uv[(i + 1) * 2 + 1] = 0.5 + s * k;
      v[(i + 1) * 2] = c * k * size; v[(i + 1) * 2 + 1] = s * k * size;
    }
    m.geometry.getBuffer('aTextureCoord').update(uv);
    m.vertices = v;
    m.visible = amount > 0;
  }
}

/** The sprites of an element ring per side (`ui/battlecommon`). */
const EP_NAMES = Object.freeze({
  ally: Object.freeze(['sprite_ep_hit_spread', 'sprite_ep_color', 'slider_ep_back', 'slider_ep_fill', 'sprite_ep_icon', 'sprite_ep_water_icon', 'sprite_ep_fire_icon', 'sprite_ep_dark_icon']),
  enemy: Object.freeze(['slider_ep_back_enemy', 'slider_ep_color_enemy', 'slider_ep_fill_back_enemy', 'slider_ep_fill_enemy', 'sprite_ep_break_spread', 'sprite_ep_break_hint']),
});

/**
 * The textures of an element ring for `side` 'ally' | 'enemy' (all of them, or null while any is missing).
 * @param {typeof PIXI} P @param {HudAssets} assets @param {EpSide} side @returns {Record<string, PIXI.Texture> | null}
 */
function epTextures(P, assets, side) {
  /** @type {Record<string, PIXI.Texture>} */
  const out = {};
  for (const n of EP_NAMES[side]) { const t = texOf(P, localUrl(assets, 'ui/battlecommon', n)); if (!t) return null; out[n] = t; }
  return out;
}

/**
 * 2026-11-15 (user report: the drawn gauge row flashed before the official ring at an element's first hit): how long an
 * installed ring sprite may load before the row stands in for it (a slow network still shows the gauge), in ms.
 */
export const EP_WAIT_MS = 3000;
/** @type {Map<string, number>} */
const _texAsked = new Map();        // url → when it was first asked for (performance.now)

/**
 * One sprite's load state: 'ready' | 'loading' | 'none' (no url, failed, or loading past EP_WAIT_MS).
 * @param {typeof PIXI} P @param {string | null | undefined} url
 */
function texState(P, url) {
  if (!url) return 'none';
  if (!_texAsked.has(url)) _texAsked.set(url, nowMs());
  if (texOf(P, url)) return 'ready';
  if (textureFailed(url)) return 'none';
  return nowMs() - /** @type {number} */ (_texAsked.get(url)) > EP_WAIT_MS ? 'none' : 'loading';
}

/**
 * 2026-11-15: the element ring's art for `side`: 'ready' (draw the ring), 'loading' (installed, still loading: draw
 * neither — the gauge row used to flash before the ring) or 'none' (no SimpleMesh, not installed, a failed load, or
 * loading past EP_WAIT_MS: the gauge row under the bars stands in). Asked per frame only until a unit has its ring.
 * @param {typeof PIXI} P @param {HudAssets} assets @param {EpSide} side
 */
export function epRingState(P, assets, side) {
  if (!P.SimpleMesh) return 'none';
  let loading = false;
  for (const n of EP_NAMES[side]) {
    const st = texState(P, localUrl(assets, 'ui/battlecommon', n));
    if (st === 'none') return 'none';
    if (st === 'loading') loading = true;
  }
  return loading ? 'loading' : 'ready';
}

/**
 * 2026-11-15: ask for both sides' ring sprites ahead (render/app.js, entering prep and battle): an element's first hit finds them loaded.
 * @param {typeof PIXI} P @param {HudAssets} assets
 */
export function prewarmEpRings(P, assets) {
  if (!P?.SimpleMesh) return;
  for (const side of /** @type {EpSide[]} */ (['ally', 'enemy'])) for (const n of EP_NAMES[side]) texState(P, localUrl(assets, 'ui/battlecommon', n));
}

/** One unit's element ring (see above), in `parent` (the view's HUD container). */
export class ElementRing {
  /** @param {typeof PIXI} P @param {PIXI.Container} parent @param {EpSide} side */
  constructor(P, parent, side) {
    this.P = P; this.side = side;
    this.anchor = HUD_ANCHOR;
    /** @type {GiantBoss | null} */
    this.giant = null; // a giant boss's panel: the ring hangs there (GIANT_EP), not under hud_unit
    this.root = new P.Container();
    parent.addChild(this.root);
    const spr = () => { const s = new P.Sprite(P.Texture.EMPTY); s.anchor.set(0.5); this.root.addChild(s); return s; };
    if (side === 'ally') {
      this.spread = spr(); this.disc = spr(); this.back = spr();
      this.ghostFill = new RadialFill(P, this.root); this.ghostFill.mesh.alpha = 0.3;
      this.fill = new RadialFill(P, this.root);
      this.icon = spr();
    } else {
      this.back = spr(); this.disc = spr();
      this.fillBack = new RadialFill(P, this.root);
      this.fill = new RadialFill(P, this.root); this.fill.mesh.tint = 0xd5d5d5;
      this.spread = spr(); this.hint = spr();
    }
    this.ghost = 1; this.last = 1; this.pulse = 0; this.burst = 0; this.cooling = false;
    this.root.visible = false;
  }

  hide() { this.root.visible = false; this.ghost = 1; this.last = 1; this.cooling = false; }

  /**
   * Draw the gauge of element `el` (sim key) at value `k` 0..1 (elementLeft) for feet (x, y), `u` px per unit, `dt` s;
   * `cooling`: in its 爆发冷却 (a burst just started when it turns on).
   * @param {HudAssets} assets @param {string} el @param {number} k @param {boolean} cooling @param {number} x @param {number} y
   * @param {number} u @param {number} dt @param {number} [wu] px per UI world unit (uiWorldPx: the giant's offset)
   */
  update(assets, el, k, cooling, x, y, u, dt, wu = 100 * u) {
    const E = EP[this.side], t = epTextures(this.P, assets, this.side);
    if (!t) { this.hide(); return false; }
    this.root.visible = true;
    const G = this.giant;
    if (G) this.root.position.set(x + G.off[0] * wu, y - G.off[1] * wu + GIANT_EP.y * u);
    else this.root.position.set(x, hudAnchorY(y, u, this.anchor) + E.y * u);
    this.root.scale.set((G ? GIANT_EP.scale : E.scale) * u);
    const col = E.color[el] ?? E.color.burn;
    if (k < this.last - 1e-4 && !cooling) this.pulse = EP_PULSE;            // a hit: the spread pulses
    if (cooling && !this.cooling) this.burst = EP_BREAK;                      // the burst
    this.cooling = cooling; this.last = k;
    this.pulse = Math.max(0, this.pulse - dt); this.burst = Math.max(0, this.burst - dt);
    // the back slider follows the value down with a delay (as the HP bar's loss), at once up
    this.ghost = k >= this.ghost ? k : Math.max(k, this.ghost - dt * 0.9);
    /** @param {PIXI.Sprite} s @param {PIXI.Texture} tex @param {number} w @param {number} h @param {number} [tint] @param {number} [alpha] */
    const set = (s, tex, w, h, tint = 0xffffff, alpha = 1) => { s.texture = tex; s.width = w; s.height = h; s.tint = tint; s.alpha = alpha; s.visible = alpha > 0; };
    if (this.side === 'ally') {
      const p = this.pulse / EP_PULSE;
      set(this.spread, t.sprite_ep_hit_spread, 76 * (1 - p), 78 * (1 - p), col, p);
      set(this.disc, t.sprite_ep_color, 28, 28, col);
      set(this.back, t.slider_ep_back, 54, 54, 0xffffff, 0.784);
      /** @type {RadialFill} */ (this.ghostFill).update(t.slider_ep_fill, 28, this.ghost);
      this.fill.update(t.slider_ep_fill, 28, k);
      const ic = t[EP.ally.icon[el] ?? 'sprite_ep_icon'];
      set(this.icon, ic, ic.width, ic.height);
    } else {
      set(this.back, t.slider_ep_back_enemy, 51, 51);
      set(this.disc, t.slider_ep_color_enemy, t.slider_ep_color_enemy.width, t.slider_ep_color_enemy.height, col);
      /** @type {RadialFill} */ (this.fillBack).update(t.slider_ep_fill_back_enemy, 17, 1);
      this.fill.update(t.slider_ep_fill_enemy, 12, k);
      const b = this.burst / EP_BREAK, bc = EP.enemy.breakColor[el] ?? col;
      set(this.spread, t.sprite_ep_break_spread, 41 * (1 - b * 0.5) * 1.5, 42 * (1 - b * 0.5) * 1.5, bc, b);
      set(this.hint, t.sprite_ep_break_hint, 33, 33, 0xffffff, b);
    }
    return true;
  }
}
