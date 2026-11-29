// 规程 HUD pieces drawn from the match's official theme (ui/prefab/theme.js: 乌萨斯齐心团; the default look keeps our
// hand-made HUD): the top bar (group_hud), the countdown (panel_countdown, and 乌萨斯齐心团's 机变 pick countdown
// panel_countdown_effect_choose) and the ready button (panel_prep_ready). The values go where the client's own
// controllers put them, found by their field names in prefabs.json (`_roundText`, `_playerHpText`, `_enemyCurCountText`,
// `_bossHpSlider`, `_textCountDown`, …), and each state is the prefab's status driver entry (hud_rest_settled …,
// countdown / cd_color_last / content_timer …) or the ready button's own switch clip, drawn at the end of its clips
// (ui/prefab/anim.js applyStatuses). Hand-ported from upstream v0.4.0 (docs/rules/ui.md 「우르수스 단결단 테마 HUD」).

import { useEffect, useMemo, useRef } from '../../../vendor/hooks.module.js';
import { html, useTicker, secondsLeft, warnCue } from '../components.js';
import { t } from '../../../../shared/i18n.js';
import { PHASE } from '../../../../shared/constants.js';
import { isCombatPhase, isBossPhase, prepCapsuleLabel, bossFrac } from '../gameLogic.js';
import { PrefabView, buildPose, scaled, usePrefabPack } from './view.js';
import { OFFICIAL_THEMES, matchTheme } from './theme.js';
import { scriptRef, layoutPrefab } from './layout.js';
import { parseHex, tintFilter } from './color.js';

/**
 * @typedef {import('./layout.js').PNode} PNode
 * @typedef {import('./view.js').Pack} Pack
 * @typedef {{ on: string, off: string, total: string, lit: string, glyph: string, glyphFilter: string }} BondBacks  a theme's bond disc board parts (themeBondBacks; ui/hudArt.js bondBoardStyle)
 * @typedef {{ resolved?: number, killed?: number, total?: number|null, [key: string]: unknown }} HudFrame  gameLogic snapHud
 * @typedef {{ hp?: number, max?: number, [key: string]: unknown }} BossPool
 */

/**
 * The top bar's mid-screen status for a phase: hud_boss_settled (final assault / hidden core), hud_coop (联防: the
 * prefabs have no settled variant), hud_battle_settled (other combat, and settling with a kill count), else
 * hud_rest_settled.
 * @param {string|undefined} phase @param {HudFrame|null|undefined} hud
 */
export function hudStatus(phase, hud) {
  if (isBossPhase(phase)) return 'hud_boss_settled';
  if (phase === PHASE.UNITE) return 'hud_coop';
  if (isCombatPhase(phase) || (phase === PHASE.SETTLE && hud?.total != null)) return 'hud_battle_settled';
  return 'hud_rest_settled';
}

/** @param {PNode|null|undefined} root @param {number} id @returns {PNode|null} */
function findId(root, id) {
  if (!root) return null;
  if (root.id === id) return root;
  for (const c of root.children || []) {
    const hit = findId(c, id);
    if (hit) return hit;
  }
  return null;
}

/**
 * Text, slider and visibility bindings of group_hud (pure; ids are prefabs.json node ids).
 * @param {PNode} prefab
 * @param {{ phase?: string, round: string, lp: number|null, pending: number, hud: HudFrame|null|undefined, miss: number|null, boss: BossPool|null|undefined }} v
 */
export function hudBinds(prefab, v) {
  /** @type {Map<number, string|null>} */
  const texts = new Map();
  /** @type {Map<number, number>} */
  const alpha = new Map();
  /** @type {Map<number, boolean>} */
  const active = new Map();
  /** @type {Map<number, number>} */
  const sliders = new Map();
  /** @param {number|null} id @param {string|null} text */
  const put = (id, text) => { if (Number.isInteger(id)) texts.set(/** @type {number} */ (id), text); };
  put(scriptRef(prefab, '_roundText'), v.round);
  put(scriptRef(prefab, '_playerHpText'), v.lp == null ? '--' : String(v.lp));
  const lostGrp = scriptRef(prefab, '_loseHpGrp');
  if (Number.isInteger(lostGrp)) alpha.set(/** @type {number} */ (lostGrp), v.pending > 0 ? 1 : 0);
  put(scriptRef(prefab, '_lostHpText'), v.pending > 0 ? `-${v.pending}` : '');
  const killed = String(v.hud?.resolved ?? v.hud?.killed ?? 0);
  const total = v.hud?.total != null ? String(v.hud.total) : '--';
  // the battle, 联防 and boss panels each have their own controller with the same field names
  for (const key of ['_normalPanel', '_helpPanel', '_bossPanel']) {
    const panelId = scriptRef(prefab, key);
    const panel = panelId != null ? findId(prefab, panelId) : null;
    if (!panel) continue;
    put(scriptRef(panel, '_enemyCurCountText'), killed);
    put(scriptRef(panel, '_enemyTotalCountText'), total);
    const miss = scriptRef(panel, '_lostEnemyGrp');
    if (Number.isInteger(miss)) active.set(/** @type {number} */ (miss), v.miss != null && key === '_helpPanel');
    put(scriptRef(panel, '_lostEnemyText'), v.miss != null ? String(v.miss) : '');
    const slider = scriptRef(panel, '_bossHpSlider');
    if (Number.isInteger(slider)) {
      const frac = bossFrac(v.boss);
      sliders.set(/** @type {number} */ (slider), frac == null ? 1 : frac);
    }
  }
  return { texts, alpha, active, sliders };
}

/**
 * Texts that have no controller: the round title, the stage words, the n/m splitter, the ready button (official text
 * ids → the words our hand-made HUD shows in the same place).
 * @param {PNode} node @param {string|null|undefined} phase
 */
export function staticText(node, phase) {
  const id = node?.text?.textId || '';
  if (id.endsWith('HUD_ROUND_TEXT')) return t('回合');
  if (id.endsWith('HUD_REST_STAGE_TIP')) return prepCapsuleLabel(phase);
  if (id.endsWith('HUD_BATTLE_STAGE_TIP')) return t('开始作战');
  if (id.endsWith('HUD_HELP_STAGE_TIP')) return t('联防开始');
  if (id.endsWith('PREP_READY')) return t('准备就绪');
  if (id.endsWith('PREP_CANCEL_READY')) return t('取消准备');
  if (node?.name === 'text_split' || node?.name === 'text_splitter') return '/';
  return null;
}

/**
 * The top bar band drawn from group_hud.
 * @param {{ pack: Pack, phase?: string, round: string, lp: number|null, pending: number, hud: HudFrame|null|undefined, miss: number|null,
 *   boss: BossPool|null|undefined, still?: boolean }} props
 */
export function RegHudBand({ pack, phase, round, lp, pending, hud, miss, boss, still = false }) {
  const prefab = pack?.doc?.prefabs?.group_hud;
  // the settled status on the first drawing (no transition when the HUD appears or a player reconnects); after the first
  // change, the plain one, whose trans_* clip plays as the mid screen switches (ui/prefab/view.js)
  const settled = hudStatus(phase, hud);
  const first = useRef(/** @type {string|null} */ (null));
  const moved = useRef(false);
  if (first.current == null) first.current = settled;
  else if (settled !== first.current) moved.current = true;
  const status = moved.current ? settled.replace(/_settled$/, '') : settled;
  const key = `${round}|${lp}|${pending}|${hud?.resolved ?? hud?.killed}|${hud?.total}|${miss}|${bossFrac(boss)}`;
  const binds = useMemo(() => (prefab ? hudBinds(prefab, { phase, round, lp, pending, hud, miss, boss }) : null), [prefab, key]);
  const textFor = useMemo(() => (/** @type {PNode} */ node) => staticText(node, phase), [phase]);
  if (!prefab || !binds) return null;
  return html`<${PrefabView} pack=${pack} prefab=${prefab} status=${[status]} texts=${binds.texts} alpha=${binds.alpha}
    active=${binds.active} sliders=${binds.sliders} textFor=${textFor} className="pf--hud" still=${still} />`;
}

/**
 * Countdown statuses: the timer or the 「continue」 picture once the own seat is ready ([추정·CN: what ready_continue is
 * for]), the last-seconds colour from warnAt, the timer or the single picture (no time limit: the solo rest).
 * @param {{ remain: number|null, ready: boolean, warnAt?: number }} v
 */
export function countdownStatus({ remain, ready, warnAt = 10 }) {
  return [
    ready ? 'ready_continue' : 'countdown',
    remain != null && remain <= warnAt && remain > 0 ? 'cd_color_last' : 'cd_color_normal',
    remain == null ? 'content_single_plain' : 'content_timer',
  ];
}

/** [추정·화면] root_sp's hand is a tutorial pointer: the theme's own preview never shows it. */
const CD_HIDE = Object.freeze(['root_sp']);

/**
 * @param {{ pack: Pack, remain: number|null, total?: number|null, ready?: boolean, still?: boolean, warnAt?: number, prefabKey?: string }} props
 *   prefabKey: panel_countdown (the top right), or panel_countdown_effect_choose (乌萨斯齐心团's 机变 pick)
 */
export function RegCountdown({ pack, remain, total = null, ready = false, still = false, warnAt = 10, prefabKey = 'panel_countdown' }) {
  const prefab = pack?.doc?.prefabs?.[prefabKey];
  const frac = remain != null && total != null && Number.isFinite(total) && total > 0 ? Math.max(0, Math.min(1, remain / total)) : 1;
  const binds = useMemo(() => {
    if (!prefab) return null;
    /** @type {Map<number, string|null>} */
    const texts = new Map();
    /** @type {Map<number, number>} */
    const sliders = new Map();
    /** @type {Map<number, number>} */
    const fills = new Map();
    const text = scriptRef(prefab, '_textCountDown');
    if (text != null) texts.set(text, remain == null ? '' : String(Math.min(99, Math.max(0, remain))).padStart(2, '0'));
    const bar = scriptRef(prefab, '_progressBar');
    if (bar != null) sliders.set(bar, frac);
    (function walk(/** @type {PNode} */ n) {
      for (const s of n.scripts || []) {
        const ids = s?.refs?._progressImgsFill;
        if (Array.isArray(ids)) for (const id of ids) fills.set(id, frac);
      }
      for (const c of n.children || []) walk(c);
    })(prefab);
    return { texts, sliders, fills };
  }, [prefab, remain, frac]);
  if (!prefab || !binds) return null;
  return html`<${PrefabView} pack=${pack} prefab=${prefab} status=${countdownStatus({ remain, ready, warnAt })} texts=${binds.texts}
    sliders=${binds.sliders} fills=${binds.fills} hide=${CD_HIDE} className="pf--cd" still=${still} />`;
}

/** The ready button's own switch clip's holder (the controller's `_animationLocation`). @param {PNode} prefab */
function readyClipOn(prefab) {
  /** @type {number|null} */
  let on = null;
  (function walk(/** @type {PNode} */ n) {
    for (const s of n.scripts || []) {
      const at = s?.anims?._animationLocation;
      if (at && Number.isInteger(at.on)) on = /** @type {number} */ (at.on);
    }
    for (const c of n.children || []) walk(c);
  })(prefab);
  return on;
}

/**
 * The ready button's picture: btn_ready_switch at its end when ready (取消准备), at its start when not (准备就绪).
 * The player list under it stays hidden (its rows are another prefab).
 * @param {{ pack: Pack, ready: boolean, still?: boolean }} props
 */
export function RegReadyFace({ pack, ready, still = false }) {
  const prefab = pack?.doc?.prefabs?.panel_prep_ready;
  const binds = useMemo(() => {
    if (!prefab) return null;
    /** @type {Map<number, boolean>} */
    const active = new Map();
    const player = scriptRef(prefab, '_panelPlayer');
    if (player != null) active.set(player, false);
    return { active, on: readyClipOn(prefab) };
  }, [prefab]);
  const textFor = useMemo(() => (/** @type {PNode} */ node) => staticText(node, null), []);
  if (!prefab || !binds) return null;
  return html`<${PrefabView} pack=${pack} prefab=${prefab} active=${binds.active} textFor=${textFor}
    poses=${[{ on: binds.on, clip: 'btn_ready_switch', at: ready ? 'end' : 'start' }]} className="pf--ready" still=${still} />`;
}

/**
 * Where the ready button sits on the countdown: both prefabs' roots stretch over the same top-right holder in the
 * official HUD ([추정·화면] one point: it puts 乌萨斯齐心团's button under the tubes, as the theme's preview shows). The
 * offset of the ready face's box from the countdown's box, in the HUD unit (view.js scaled).
 * @param {Pack|null} pack
 * @returns {{ x: string, y: string } | null}
 */
export function cornerOffset(pack) {
  const cd = pack?.doc?.prefabs?.panel_countdown;
  const ready = pack?.doc?.prefabs?.panel_prep_ready;
  if (!cd || !ready) return null;
  const skip = (/** @type {PNode} */ n) => !!n.fx;
  const a = layoutPrefab(cd, { skip, pose: buildPose(pack, cd, { status: countdownStatus({ remain: 1, ready: false }), hide: CD_HIDE }) }).bounds;
  const b = layoutPrefab(ready, { skip, pose: buildPose(pack, ready, { poses: [{ on: readyClipOn(ready), clip: 'btn_ready_switch', at: 'start' }] }) }).bounds;
  return { x: scaled(b.left - a.left), y: scaled(b.top - a.top) };
}

/**
 * A countdown that follows a server deadline by itself: ticks every second, calls onWarn once as it reaches warnAt (the
 * countdown cue, ui/components.js warnCue — as the hand-made Countdown does). `frozen`: the seconds a paused solo match
 * shows (no ticking, no cue).
 * @param {{ pack: Pack, deadline?: number|null, frozen?: number|null, total?: number|null, ready?: boolean, still?: boolean,
 *   warnAt?: number, onWarn?: (() => void)|null, prefabKey?: string, untimed?: boolean }} props
 *   untimed: an untimed phase shows the pack's single-player picture (the solo rest) instead of nothing
 */
export function RegDeadlineCountdown({ pack, deadline = null, frozen = null, total = null, ready = false, still = false, warnAt = 10,
  onWarn = null, prefabKey = 'panel_countdown', untimed = false }) {
  const live = frozen == null;
  const remain = live ? secondsLeft(deadline) : frozen;
  useTicker(live && remain != null && remain > 0 ? 250 : 0, live ? () => secondsLeft(deadline) : null);
  const warn = remain != null && remain <= warnAt && remain > 0;
  const warned = useRef(false);
  useEffect(() => {
    if (!live) return;
    const cue = warnCue(warned.current, warn);
    warned.current = warn;
    if (cue && onWarn) onWarn();
  });
  if (remain == null && !untimed) return null;
  return html`<div class="pfclock" role="timer" aria-label=${remain == null ? t('无倒计时') : t('剩余{remain}秒', { remain })}>
    <${RegCountdown} pack=${pack} remain=${remain} total=${total} ready=${ready} still=${still} warnAt=${warnAt} prefabKey=${prefabKey} />
  </div>`;
}

/**
 * The theme's bond disc board parts for ui/hudArt.js bondBoardStyle (bondicon/bond_icon_view_item: img_active `bg_active`
 * while the bond is on, img_inactive `bg_inactive` otherwise — the view's _activeToggle; bg_total's colour for every
 * segment, the theme's skinDarkColor for the lit ones, its bondIconColor for the full disc's glyph and the filter that
 * paints the glyph sprite in it — prefabs.json `colors`, its skinColorDataDict row); null without them.
 * @param {Pack|null} pack
 * @returns {BondBacks|null}
 */
export function themeBondBacks(pack) {
  const prefab = pack?.doc?.prefabs?.['bondicon/bond_icon_view_item'];
  const colors = pack?.doc?.colors;
  const glyphFilter = tintFilter(colors?.bondIconColor);
  if (!pack || !prefab || typeof colors?.skinDarkColor !== 'string' || !glyphFilter) return null;
  const node = (/** @type {string} */ name) => (prefab.children || []).find((c) => c.name === name);
  const on = node('img_active')?.image;
  const off = node('img_inactive')?.image;
  const [r, g, b, a] = parseHex(node('bg_total')?.image?.color);
  const parts = {
    on: on ? pack.sprite(on.sprite, on.file) : '', off: off ? pack.sprite(off.sprite, off.file) : '',
    total: `rgb(${r} ${g} ${b} / ${Number(a.toFixed(3))})`, lit: colors.skinDarkColor,
    glyph: String(colors.bondIconColor), glyphFilter,
  };
  return parts.on && parts.off ? parts : null;
}

/**
 * The official theme each other seat wears (useSeatBondBacks): playerId → theme id, the default look left out — a theme
 * outside the match's season too (matchTheme: 规程 only), whatever the server sent.
 * @param {readonly { playerId?: unknown, theme?: unknown }[]|null|undefined} players m.public players
 * @param {string|null|undefined} season @param {string|null|undefined} myId
 * @returns {Map<unknown, string>}
 */
export function seatThemes(players, season, myId) {
  /** @type {Map<unknown, string>} */
  const worn = new Map();
  for (const p of Array.isArray(players) ? players : []) {
    const theme = p && p.playerId !== myId ? matchTheme(typeof p.theme === 'string' ? p.theme : null, season) : null;
    if (theme) worn.set(p.playerId, theme.id);
  }
  return worn;
}

const BACKS_OF = /** @type {WeakMap<Pack, BondBacks|null>} */ (new WeakMap());
/** themeBondBacks once per pack (the same parts while the pack stays). @param {Pack|null} pack @returns {BondBacks|null} */
function packBondBacks(pack) {
  if (!pack) return null;
  if (!BACKS_OF.has(pack)) BACKS_OF.set(pack, themeBondBacks(pack));
  return BACKS_OF.get(pack) ?? null;
}

/**
 * The bond disc boards of each seat's own theme (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 다른 플레이어): a teammate's
 * m.public players[].theme as the match's season wears it (matchTheme — 规程 only), its pack loaded while someone wears
 * it; the default look → null. Mine is `mine` (my settings' theme at once, not the server's echo of g.theme).
 * @param {import('./view.js').Groups|null|undefined} groups data.get('local').groups
 * @param {readonly { playerId?: unknown, theme?: unknown }[]|null|undefined} players m.public players
 * @param {string|null|undefined} season the room's season @param {string|null|undefined} myId @param {BondBacks|null} mine
 * @returns {(playerId: unknown) => BondBacks|null}
 */
export function useSeatBondBacks(groups, players, season, myId, mine) {
  const worn = seatThemes(players, season, myId);
  const wanted = new Set(worn.values());
  /** @type {Record<string, BondBacks|null>} */
  const byTheme = {};
  // one pack hook per official theme, always in the same order; a theme nobody else wears loads nothing
  for (const id of Object.keys(OFFICIAL_THEMES)) byTheme[id] = packBondBacks(usePrefabPack(groups, wanted.has(id) ? id : null));
  return (playerId) => {
    if (playerId === myId) return mine;
    const id = worn.get(playerId);
    return id ? byTheme[id] ?? null : null;
  };
}

/** Which of these pieces a pack draws. @param {Pack|null} pack */
export function packHud(pack) {
  const p = pack?.doc?.prefabs || {};
  return { band: !!p.group_hud, countdown: !!p.panel_countdown, ready: !!p.panel_prep_ready, choose: !!p.panel_countdown_effect_choose };
}
