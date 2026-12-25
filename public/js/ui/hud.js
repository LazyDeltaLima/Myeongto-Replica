// In-match top bar (research 06 §11.1): exit + ping (left); round box, phase capsule (prep label /
// kills n/m / boss HP bar), LP tower, match-info and enemy-preview buttons (centre, bracket frame);
// 7-segment countdown with gauge and the 准备就绪 toggle (right).
// The two 🔍 buttons follow the official HUD bindings (research 09 §2.1 / §6.2 item 3):
//   left  btn_check_player  — mint [🔍] opens the 本局信息 dialog (ui/enemyDrawer.js; its 敌方情报 tab is the secondary
//                             enemy list); in the pen view it becomes [🔍◀◀] (btn_check_player_back) and returns the camera;
//   right btn_check_enemy   — amber [🔍▶▶] pans the camera to the enemy preview pen (休整期 only); in the pen view (and
//                             outside prep) it is the grey [🔍] (btn_check_enemy_unfold) — pressing it in the pen returns too.
// Official sprites (local ui/battle extraction) when installed, CSS look-alikes otherwise.
// Boss rounds (最终攻势 / 隐秘核心): the countdown is the level's 120 s maxPlayTime (m.public.deadline, gauge total from
// gameLogic phaseTotalSeconds) and the overtime warning under it keys off m.public.overtimeAt (ui/matchStatus.js
// overtimeState): "NN 秒后全队生命值开始流失" once the level time ran out, then a live "生命值 −1/秒" indicator while the
// merged team LP drains (the LP tower turns red). Solo battles: a pause / resume button beside the countdown (g.pause);
// while m.public.paused every clock here is frozen at the pause moment (`frozenAt`).
// Normal rounds (user playtest #3 item 2): the LP tower's −N tick grows as the own battle's enemies enter the blue
// gate — min(lpCapPerRound, counted leaks), 联防中 while a 联防 may still save part of it (liveLp; the leaks come from the
// local battle runner, else m.public players[].pendingLp); the number keeps the settled LP until the settlement lands,
// like the client (upstream #479: `AutoChessHUDStageInfoModel` draws the synced player HP and the battle's
// `lostHpDisplay` beside it, never their difference). Boss rounds: the merged team LP as it stood when the boss phase
// began, the tick the team LP lost since (bossLp; the client's `BossBattleRoundStatus.lostHpDisplay` = playerTotalHp −
// battleTeamHp, no round cap). 联防 (user playtest #6 item 7; PRTS
// 卫戍协议/帮助 "防卫失败的玩家可通过上方信息栏确认自身所属敌人的剩余数量"): a leaker's phase capsule carries the official
// runner tag ×N (research 09 `tag_miss`; art ui/battle bg_miss_enemy [ASSUMED]) = its enemies still standing on the 联防
// field, uncapped and live — falling as the helpers kill them, rising when one splits or summons (the local 联防
// replica's runner state().uniteLeft, else m.public players[].uniteLeft); the LP tower's tick is min(lpCapPerRound, N).
// The same MissTag sits in the leakers' team rows (ui/teamPanel.js), its tooltip naming the teammate there (missTip).
// 准备就绪 is refused while the temp overflow row (临时整备区) holds pieces: the reason shows under the button
// (user playtest #3 item 3; the row's own label is ui/underframe.js TempRowNotice).

import { useMemo, useRef } from '../../vendor/hooks.module.js';
import { Spectators, spectatorCount } from './spectators.js';
import { CapsuleTransHost, PingPanel, ModePanel, battleArt, modePanelArt } from './battleArt.js';
import { PHASE } from '../../../shared/constants.js';
import { html, Button, Icon, PingPill, Countdown, Tooltip, MicroLabel, DifficultyTag, useTicker, hasDeadline } from './components.js';
import { packSlot } from './prefab/theme.js';
import { RegHudBand, RegReadyFace, RegDeadlineCountdown, packHud, cornerOffset } from './prefab/hud.js';
import { Sprite, LpTower, GIcon, LocalSprite } from './gameComponents.js';
import { data, localAsset } from '../data.js';
import { uiUrl } from './assetUrls.js';
import { serverNow, createStore, useStore } from '../store.js';
import { isCombatPhase, isBossPhase, prepCapsuleLabel, bossFrac, bossPctText, fmtNum, shopBlockReason, countdownWarnAt, overflowOf } from './gameLogic.js';
import { overtimeState, overtimeDrainPerSec, remainAt } from './matchStatus.js';
import { hotkeyLabelOf } from './settings.js';
import { BuffButton } from './effectsList.js';
import { t, tParts } from '../../../shared/i18n.js';
import { SurrenderButton } from './surrender.js';

/**
 * @typedef {import('./gameLogic/shared.js').Pub} Pub
 * @typedef {import('./gameLogic/shared.js').Bag} Bag
 */

/** @param {...unknown} p */
const cx = (...p) => p.flat().filter(Boolean).join(' ');

/**
 * The battle on screen's HUD numbers (gameLogic snapHud: kills, total, DP, boss pool), at most 5× a second from its
 * frames (screens/game.js). A store of their own so only the capsule and the DP counter redraw with them, not the whole
 * match screen: on a phone each of those redraws cost 2–10 ms, 5× a second in battle (`render.md` 「성능 표시」).
 */
export const battleHud = createStore(/** @type {{ hud: Bag | null }} */ ({ hud: null }));

/** Whether two HUD frames draw the same phase capsule (the DP alone moving leaves it as it is). @param {Bag | null | undefined} a @param {Bag | null | undefined} b */
export const sameCapsule = (a, b) => a === b || (!!a && !!b && a.resolved === b.resolved && a.killed === b.killed
  && a.total === b.total && a.boss?.hp === b.boss?.hp && a.boss?.max === b.boss?.max);

/**
 * The phase capsule on the live HUD numbers (battleHud) — a `hud` prop (a fixed frame) wins.
 * @param {{ pub:Pub, hud?:Bag|null, miss?:number|null }} props
 */
export function LiveCapsule({ pub, hud, miss = null }) {
  const live = useStore((s) => s.hud, sameCapsule, battleHud);
  return PhaseCapsule({ pub, hud: hud === undefined ? live : hud, miss });
}

/**
 * Phase capsule: prep label, kills n/m (combat/unite), kills + boss HP bar (boss rounds).
 * @param {{ pub:Pub, hud:Bag|null|undefined, miss?:number|null }} props
 */
export function PhaseCapsule({ pub, hud, miss = null }) {
  const phase = pub?.phase;
  // the official stage change of the round bar (player_info_view trans_*, ui/battleArt.js), over the pill
  const tr = html`<${CapsuleTransHost} phase=${phase} />`;
  if (isBossPhase(phase)) {
    // the battle on screen first: its snapshot carries the live pool (the local simulation's own damage on top of the
    // server's b.pool, or the server's 20 Hz stream); m.public.bossHp refreshes at ~1 Hz and lags the leader's death
    const boss = hud?.boss || pub.bossHp || null;
    const frac = bossFrac(boss);
    return html`<div class=${cx('capsule', 'capsule--boss')} role="status">${tr}
      <${Sprite} k="hudPanel/icon_boss" class="capsule__icon" fallback=${html`<${GIcon} name="skull" class="capsule__icon" />`} />
      ${hud?.total != null ? html`<span class="capsule__kills num"><b>${hud.resolved ?? hud.killed ?? 0}</b>/${hud.total}</span>` : null}
      <div class="bossbar" title=${boss ? `${fmtNum(boss.hp)} / ${fmtNum(boss.max)}` : t('敌方领袖')}>
        <div class="bossbar__fill" style=${`width:${frac == null ? 100 : frac * 100}%`}></div>
        <span class="bossbar__txt num">${frac == null ? t('敌方领袖') : bossPctText(frac)}</span>
      </div>
    </div>`;
  }
  if (isCombatPhase(phase) || (phase === PHASE.SETTLE && hud?.total != null)) {
    return html`<div class=${cx('capsule', 'capsule--combat', phase === PHASE.UNITE && 'capsule--unite')} role="status">${tr}
      <${Sprite} k=${phase === PHASE.UNITE ? 'hudPanel/icon_coop' : 'hudPanel/icon_battle'} class="capsule__icon"
        fallback=${html`<${Icon} name="sword" class="capsule__icon" />`} />
      <span class="capsule__kills num"><b>${hud?.resolved ?? hud?.killed ?? 0}</b>/${hud?.total ?? '--'}</span>
      ${phase === PHASE.UNITE ? html`<span class="capsule__tag">${t('联防')}</span>` : null}
      ${phase === PHASE.UNITE && Number.isFinite(miss) ? html`<${MissTag} n=${miss} />` : null}
    </div>`;
  }
  return html`<div class=${cx('capsule', 'capsule--prep')} role="status">${tr}
    <${Sprite} k="hudPanel/icon_rest" class="capsule__icon" fallback=${html`<${Icon} name="rook" class="capsule__icon" />`} />
    <span class="capsule__label">${prepCapsuleLabel(phase)}</span>
  </div>`;
}

/**
 * Tooltip of a MissTag: the own tag speaks to the player ("你漏过的…"), a teammate's row names that teammate (the viewer
 * may be one of the helpers fighting those enemies).
 * @param {number} n enemies still standing @param {string|null} [name] the leaker's name (null = the viewer)
 */
export function missTip(n, name = null) {
  if (n > 0) return name ? t('{name} 漏过的敌人还剩 {n} 个（联防中）', { name, n }) : t('你漏过的敌人还剩 {n} 个（队友正在迎战）', { n });
  return name ? t('{name} 漏过的敌人已全部被击倒', { name }) : t('你漏过的敌人已全部被击倒');
}

/**
 * The official escaped-enemy tag (research 09: the 联防 capsule's orange runner tag ×N, node `tag_miss`; drawn with
 * ui/battle `bg_miss_enemy` — [ASSUMED] that sprite is its art: an orange pill with a runner and ×, the number after it):
 * during 联防 a leaker's enemies still standing on the 联防 field (user playtest #6 item 7) — the own in the phase capsule
 * and the own team row, a teammate's in that teammate's row (`name`). CSS look-alike without the art.
 * @param {{ n: number, name?: string|null }} props name: the leaker's name on a teammate's row (null = the viewer)
 */
export function MissTag({ n, name = null }) {
  const v = Math.max(0, Math.trunc(Number(n) || 0));
  const art = localAsset('ui/battle', 'bg_miss_enemy');
  return html`<span class=${cx('misstag', art && 'has-art', v === 0 && 'is-clear')} data-testid="miss-tag"
      title=${missTip(v, name)} aria-label=${t('剩余敌人 {v}', { v })}
      style=${art ? `background-image:url("${art}")` : null}>
    ${art ? null : html`<span class="misstag__icon" aria-hidden="true"><${GIcon} name="skull" />×</span>`}<b class="misstag__n num">${v}</b>
  </span>`;
}

// ---- live LP of the own battle (user playtest #3 item 2) --------------------------------------------------------

/** Phases whose leaks are still to be charged at settlement (normal rounds: the own battle, then 联防). */
/** @type {Set<string>} */
const LEAK_PHASES = new Set([PHASE.COMBAT, PHASE.UNITE]);

/**
 * LP a round's leaks cost at settlement — the server rule (server/match/match/settle.js): min(lpCapPerRound, counted
 * leaks), never negative.
 * @param {number} leaks counted leaks so far
 * @param {number} [cap] data/config.json lpCapPerRound
 */
export function pendingLoss(leaks, cap = 10) {
  const n = Math.max(0, Math.trunc(Number(leaks) || 0));
  const c = cap === Infinity ? Infinity : Number(cap) > 0 ? Math.trunc(Number(cap)) : 10;
  return Math.min(c, n);
}

/**
 * The per-round LP cap of a match (server/match/gamedata.js lpCapPerRound): data/config.json lpCapPerRound (10), or
 * Infinity under a co-op custom ruleset's 「解除上限」 (m.public.ruleset).
 * @param {Pub | null | undefined} pub m.public @param {Bag | null | undefined} config data/config.json
 */
export function matchLpCap(pub, config) {
  const solo = typeof pub?.modeId === 'string' && pub.modeId.startsWith('mode_single');
  if (pub?.ruleset?.preset === 'custom' && pub.ruleset.custom?.flow?.lpCapOff === true && !solo) return Infinity;
  return Number(config?.lpCapPerRound) > 0 ? Number(config?.lpCapPerRound) : 10;
}

/**
 * Counted leaks of the own battle so far from its two sources: the local runner's count (state().leaks of the own
 * field — authoritative or a display replica) and the server's m.public players[].pendingLp (the authority's b.progress,
 * ~1 Hz; the recorded result in 联防). Both only grow during a round, so the further one wins: a display replica stands
 * still while the player watches a teammate's field (the server's count moves on), the server's lags the local one by
 * up to a second. Missing / invalid values count as 0.
 * @param {unknown} local @param {unknown} server
 */
export function ownLeaks(local, server) {
  const n = (/** @type {unknown} */ v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.trunc(v) : 0);
  return Math.max(n(local), n(server));
}

/**
 * A leaker's enemies still standing on the 联防 field from its two sources (user playtest #6 item 7): the local 联防
 * replica's count (runner state().uniteLeft[own id] — the same deterministic battle the player is watching, so the tag
 * matches the field on screen) and the server's m.public players[].uniteLeft (the authority's b.progress, ~1 Hz; exact
 * once the field is done). The count falls as the helpers strike enemies down and rises when one splits or summons, so
 * neither source bounds the other: the replica wins while it runs, the server's value fills in without one (not loaded
 * yet, not on screen). null when neither is known (not a leaker, or nothing yet).
 * @param {unknown} local @param {unknown} server
 * @returns {number|null}
 */
export function uniteRemaining(local, server) {
  for (const v of [local, server]) if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return Math.trunc(v);
  return null;
}

/**
 * The own LP while a normal round's battle runs: the loss its counted leaks will cost is shown at once (red, −N)
 * instead of only at settlement. `base` — kept by the caller between renders — is the settled m.private state the
 * pending loss applies to: { round, lp, statsLeaks } as first seen in the round's COMBAT / 联防. The pending part is
 * dropped as soon as the settlement lands — m.private lp or stats.leaks changed (Match.flush sends m.private before the
 * SETTLE m.public) — or the phase leaves COMBAT / UNITE or the round changes, so the loss is never subtracted twice.
 * 联防 (UNITE): a leaker finally loses min(cap, the survivors of the 联防 battle that came from them); `uniteLeft` (its
 * enemies still standing, uniteRemaining — user playtest #6 item 7) replaces the own battle's count, so the loss falls
 * live as the helpers kill them, marked `unite` (联防中) with `left` = that uncapped number for the ×N tag. Without
 * `uniteLeft` (not a leaker, or no count yet) the own battle's count stays on show. The pending part goes when the
 * settlement lands. `shown` stays the settled lp (upstream #479: the client never draws lp − pending). Boss rounds are
 * bossLp's.
 * @param {{ round: unknown, lp: number, statsLeaks: number|null } | null} base
 * @param {{ phase: string | undefined, round: unknown, lp: number | null | undefined, statsLeaks?: number | null, leaks?: number, cap?: number, alive?: boolean, uniteLeft?: number|null }} s
 * @returns {{ base: { round: unknown, lp: number, statsLeaks: number|null } | null, pending: number, shown: number|null, unite: boolean, left: number|null }}
 */
export function liveLp(base, { phase, round, lp, statsLeaks = null, leaks = 0, cap = 10, alive = true, uniteLeft = null }) {
  if (typeof lp !== 'number' || !Number.isFinite(lp)) return { base: null, pending: 0, shown: null, unite: false, left: null };
  if (!phase || !LEAK_PHASES.has(phase) || alive === false) return { base: null, pending: 0, shown: lp, unite: false, left: null };
  const sl = typeof statsLeaks === 'number' && Number.isFinite(statsLeaks) ? statsLeaks : null;
  const b = base && base.round === round ? base : { round, lp, statsLeaks: sl };
  const landed = lp !== b.lp || (sl != null && b.statsLeaks != null && sl !== b.statsLeaks);
  const left = phase === PHASE.UNITE && Number.isFinite(uniteLeft) && /** @type {number} */ (uniteLeft) >= 0 && !landed ? Math.trunc(/** @type {number} */ (uniteLeft)) : null;
  const pending = landed ? 0 : Math.min(lp, pendingLoss(left != null ? left : leaks, cap));
  return { base: b, pending, shown: lp, unite: phase === PHASE.UNITE && (pending > 0 || left != null), left };
}

/**
 * The merged team LP of a boss round (最终攻势 / 隐秘核心) as the top bar shows it: the number the team had when the
 * boss phase was first seen, and the loss since — the client's HUD keeps `bossRoundModel.playerTotalHp` and puts the
 * battle's `lostHpDisplay` = `playerTotalHp − battleTeamHp` beside it, without the normal rounds' cap (upstream #479).
 * m.public.teamLp moves live (leaks, the overtime drain); `base` — kept by the caller between renders — is
 * { key: phase:round, lp }. A team LP above the base (never in a fight) restarts it; a reconnect mid-fight starts from
 * the value it sees [ASSUMED]. Outside the boss phases the live value shows.
 * @param {{ key: string, lp: number } | null} base
 * @param {{ phase: string | undefined, round: unknown, teamLp: number | null | undefined }} s
 * @returns {{ base: { key: string, lp: number } | null, lp: number|null, pending: number }}
 */
export function bossLp(base, { phase, round, teamLp }) {
  if (typeof teamLp !== 'number' || !Number.isFinite(teamLp)) return { base: null, lp: null, pending: 0 };
  if (!isBossPhase(phase)) return { base: null, lp: teamLp, pending: 0 };
  const key = `${phase}:${round}`;
  const b = base && base.key === key && teamLp <= base.lp ? base : { key, lp: teamLp };
  return { base: b, lp: b.lp, pending: Math.max(0, Math.trunc(b.lp - teamLp)) };
}

/**
 * Tooltip of an LP tower with a pending loss (null without one).
 * @param {number} lp settled LP @param {number} pending
 * @param {{ unite?: boolean, cap?: number, left?: number|null, boss?: boolean }} [opts]
 */
/**
 * The LP tower's title while a loss is pending (liveLp, bossLp): what the −N tick means — the boss round's team loss, the
 * own battle's leaks, or the 联防 survivors still standing (`left`), with the round's cap.
 * @param {number | null} lp @param {number} pending
 * @param {{ unite?: boolean, cap?: number, left?: number | null, boss?: boolean }} [o]
 */
export function pendingTip(lp, pending, { unite = false, cap = 10, left = null, boss = false } = {}) {
  if (!(pending > 0)) return null;
  if (boss) return t('全队目标生命值 {lp}：本场战斗已损失 {pending} 点，战斗结束后扣除', { lp, pending });
  // no cap (a custom 「解除上限」): the same lines without the cap
  if (cap === Infinity) {
    if (unite && Number.isFinite(left)) return t('目标生命值 {lp}：联防中，你漏过的敌人还剩 {left} 个，队友每击倒一个就少扣 1 点；按现在结算扣除 {pending} 点', { lp, left, pending });
    return unite ? t('目标生命值 {lp}：联防中，队友正在迎战你漏过的敌人，结算时按联防后剩余的敌人扣除（至多 {pending} 点）', { lp, pending })
      : t('目标生命值 {lp}：本回合已有 {pending} 个敌人进入蓝门，结算时扣除 {pending} 点', { lp, pending });
  }
  if (unite && Number.isFinite(left)) {
    const each = /** @type {number} */ (left) > cap ? t('剩余不足 {cap} 个后，队友每击倒一个少扣 1 点', { cap }) : t('队友每击倒一个就少扣 1 点');
    return t('目标生命值 {lp}：联防中，你漏过的敌人还剩 {left} 个，{each}；按现在结算扣除 {pending} 点（每回合至多 {cap} 点）', { lp, left, each, pending, cap });
  }
  return unite
    ? t('目标生命值 {lp}：联防中，队友正在迎战你漏过的敌人，结算时按联防后剩余的敌人扣除（至多 {pending} 点）', { lp, pending })
    : pending >= cap ? t('目标生命值 {lp}：本回合已有 {cap} 个以上敌人进入蓝门，结算时扣除 {pending} 点（每回合至多 {cap} 点）', { lp, pending, cap })
      : t('目标生命值 {lp}：本回合已有 {pending} 个敌人进入蓝门，结算时扣除 {pending} 点（每回合至多 {cap} 点）', { lp, pending, cap });
}

// ---- temp overflow row (临时整备区, user playtest #3 item 3) ---------------------------------------------------

/**
 * Pieces waiting in the temp overflow row (m.private temp): how many, and how many are items.
 * @param {Bag | null | undefined} priv m.private
 * @returns {{ count: number, items: number }}
 */
export function tempInfo(priv) {
  // overflow only: in 规程 the five visible slots are the 装备区 (gameLogic overflowOf)
  const list = overflowOf(priv);
  return { count: list.length, items: list.filter((p) => p.kind === 'item').length };
}

/**
 * Ready toggle (PREP only). Disabled while a personal choice (教鞭) is open — the reason shows under it (not only on
 * hover): "请先完成教鞭选择". Pieces in the temp row do not disable it (the official client asks first, then readies —
 * screens/game.js toggleReady, gameLogic readyOverflowPrompt): "临时整备区 N 个单位待处理" still shows under it as a
 * reminder (maintainer playtest #3 item 3).
 * @param {{ priv:Bag|null|undefined, onToggle:(ready:boolean)=>void, busy?:boolean, readyCount?:number, total?:number,
 *   pack?: import('./prefab/view.js').Pack|null, still?: boolean, corner?: boolean }} props  pack: the match theme's ready face
 *   (ui/prefab/hud.js RegReadyFace; the words stay for screen readers); corner: it sits on the theme's countdown
 */
export function ReadyToggle({ priv, onToggle, busy, readyCount, total, pack = null, still = false, corner = false }) {
  const ready = !!priv?.ready;
  const temp = tempInfo(priv);
  const choice = !!priv?.personalChoice;
  const reason = !ready ? shopBlockReason('ready', { priv, editable: true }) : null;
  const why = !ready && (choice || temp.count > 0);
  const face = !!pack && packHud(pack).ready;
  const btn = html`<button type="button" class=${cx('readybtn', 'tapx', ready && 'is-on', busy && 'is-busy', face && 'readybtn--pf')} disabled=${!!reason || busy}
      aria-pressed=${ready ? 'true' : 'false'} aria-describedby=${why ? 'readywrap-why' : undefined} onClick=${() => onToggle(!ready)}>
    ${face && pack ? html`<${RegReadyFace} pack=${pack} ready=${ready} still=${still} />` : html`<span class="readybtn__box">${ready ? html`<${Icon} name="check" />` : null}</span>`}
    <span class="readybtn__label">${ready ? t('取消准备') : t('准备就绪')}</span>
    <kbd class="readybtn__key">${hotkeyLabelOf('ready')}</kbd>
  </button>`;
  return html`<div class=${cx('readywrap', ready && 'is-ready', corner && 'readywrap--pf')}>
    ${reason ? html`<${Tooltip} text=${reason} placement="bottom">${btn}<//>` : btn}
    ${why ? html`<span class="readywrap__why" id="readywrap-why" role="status" data-testid="ready-why">
      <${Icon} name="warn" />${choice ? html`<span>${reason}</span>`
        : html`<span>${tParts('临时整备区 {n} 个单位待处理', { n: html`<b class="num">${temp.count}</b>`, count: temp.count })}</span>`}</span>` : null}
    ${Number.isFinite(total) && /** @type {number} */ (total) > 1 ? html`<span class="readywrap__count">${t('已就绪')} <b class="num">${readyCount}</b>/<span class="num">${total}</span></span>
      <span class="readywrap__bars" aria-hidden="true">${Array.from({ length: Math.min(4, /** @type {number} */ (total)) }, (_, k) => html`<i key=${k} class=${k < /** @type {number} */ (readyCount) ? 'is-ready' : ''}></i>`)}</span>` : null}
  </div>`;
}

/**
 * Sprite + look of the two 🔍 HUD buttons for a state (pure; tested in test/ui/uiFixes.test.js).
 * @param {{ pen: boolean, penAvail: boolean, penWait?: string | null, infoOpen: boolean }} st penWait: why it is off within
 *   the 休整期 (gameLogic pickWait)
 * @returns {{ left: { sprite: string, back: boolean, label: string, tip: string }, right: { sprite: string, grey: boolean, label: string, tip: string } }}
 */
export function checkButtons({ pen, penAvail, penWait = null, infoOpen }) {
  const left = pen
    ? { sprite: 'btn_check_player_back', back: true, label: t('返回'), tip: t('返回战场') }
    : { sprite: infoOpen ? 'btn_check_player_unfold' : 'btn_check_player_normal', back: false, label: t('本局信息'), tip: t('本局信息（策略 / 禁用盟约 / 干员）') };
  const right = pen
    ? { sprite: 'btn_check_enemy_unfold', grey: true, label: t('返回'), tip: t('返回') }
    : penAvail
      ? { sprite: 'btn_check_enemy', grey: false, label: t('敌方情报'), tip: t('查看即将迎击的敌方单位') }
      : { sprite: 'btn_check_enemy_unfold', grey: true, label: t('敌方情报'), tip: penWait || t('休整期可以查看即将迎击的敌方单位') };
  return { left, right };
}

/** 🔍 button state → the skin_config slot of the match theme that draws it (the theme has no slot for the other states). */
const CHECK_SLOT = Object.freeze({ btn_check_player_normal: 'img_check_player', btn_check_enemy: 'img_check_enemy' });

/** @param {import('./prefab/view.js').Pack|null|undefined} pack @param {string} sprite @returns {string} */
function packCheckSprite(pack, sprite) {
  const slot = Object.hasOwn(CHECK_SLOT, sprite) ? /** @type {Record<string, string>} */ (CHECK_SLOT)[sprite] : '';
  return (slot && packSlot(pack, slot)?.url) || '';
}

/**
 * The sprite of a 🔍 button state: a later season's UI theme's own (`seasonSkin/*`: 规程 has btn_check_player_normal and
 * btn_check_enemy, drawn with no bg_check_btn plate — the theme's skin_config img_check_player / img_check_enemy, 73×41
 * 6 units down), else the local-client one. The states the theme lacks keep theirs.
 * A match's own UI theme (乌萨斯齐心团) comes first, for the two states its skin_config has.
 * @param {string} sprite @param {import('./prefab/view.js').Pack|null} [pack] @returns {{ url: string|null, theme: boolean }}
 */
export function checkSprite(sprite, pack = null) {
  const own = packCheckSprite(pack, sprite);
  if (own) return { url: own, theme: true };
  const theme = uiUrl(data.get('assets'), `seasonSkin/${sprite}`);
  return theme ? { url: theme, theme: true } : { url: localAsset('ui/battle', sprite), theme: false };
}

/**
 * One official 🔍 button: the sprite when installed, a CSS look-alike (icon + chevrons) otherwise; `hotkey` = the key label under it.
 * @param {{ sprite: string, cls?: string, label: string, chev?: string | null, on?: boolean, disabled?: boolean, onClick?: Function,
 *   testid?: string, hotkey?: string | null, pack?: import('./prefab/view.js').Pack|null }} props
 */
function CheckBtn({ sprite, cls, label, chev, on, disabled, onClick, testid, hotkey = null, pack = null }) {
  const { url, theme } = checkSprite(sprite, pack);
  return html`<button type="button" class=${cx(cls, 'tapx', url && 'has-sprite', chev && 'is-wide', on && 'is-on', theme && 'is-theme')}
      style=${url ? `--chk-sprite:url("${url}")` : ''} aria-label=${label} aria-disabled=${disabled ? 'true' : 'false'}
      data-sprite=${sprite} data-testid=${testid} onClick=${onClick}>
    ${url ? null : html`<${Icon} name="search" />${chev ? html`<span class="enemybtn__chev">${chev}</span>` : null}`}
    ${hotkey ? html`<kbd class="enemybtn__key" aria-hidden="true">${hotkey}</kbd>` : null}
  </button>`;
}

/**
 * The overtime (damage over time) warning of a boss round (pure view of ui/matchStatus.js overtimeState).
 * @param {{ ot: ReturnType<typeof overtimeState> }} props
 */
export function OvertimeWarning({ ot }) {
  if (!ot) return null;
  if (ot.state === 'pending') {
    return html`<div class="otwarn otwarn--pending" role="alert" data-state="pending">
      <${LocalSprite} name="icon_warn" class="otwarn__icon" fallback=${html`<${Icon} name="warn" class="otwarn__icon" />`} />
      <span class="otwarn__txt">${tParts('{n} 秒后全队生命值开始流失', { n: html`<b class="num">${ot.secs}</b>`, count: ot.secs })}</span>
    </div>`;
  }
  return html`<div class="otwarn otwarn--drain" role="alert" data-state="drain">
    <span class="otwarn__blood">
      <${LocalSprite} name="blood_icon" class="otwarn__icon" fallback=${html`<${Icon} name="rook" class="otwarn__icon" />`} />
    </span>
    <span class="otwarn__txt">${tParts('超时：生命值 {n}/秒', { n: html`<b class="num">−${ot.perSec}</b>` })}</span>
    ${/** @type {number} */ (ot.lost) > 0 ? html`<span class="otwarn__lost">${t('已流失')} <b class="num">${ot.lost}</b></span>` : null}
    <span key=${ot.secs} class="otwarn__tick num" aria-hidden="true">−${ot.perSec}</span>
  </div>`;
}

/** Two-bar pause glyph (the official battle pause button). */
function PauseGlyph() {
  return html`<svg class="pausebtn__glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4.5v16H6zm7.5 0H18v16h-4.5z" /></svg>`;
}

/**
 * Solo pause / resume control (g.pause): pressed while paused. Its tooltip anchor (`.pausebtn-anchor`) is what the top
 * bar's clock row lays out, so a rule that places the button in that row names the anchor.
 * @param {{ paused: boolean, busy?: boolean, onToggle: () => void }} props
 */
export function PauseButton({ paused, busy = false, onToggle }) {
  const label = paused ? t('继续作战') : t('暂停');
  const key = hotkeyLabelOf('pause'); // the pause key (Space unless rebound: 设置 → 快捷键)
  return html`<${Tooltip} class="pausebtn-anchor" text=${paused ? t('继续作战（{key}）', { key }) : t('暂停作战（{key}）', { key })} placement="bottom">
    <button type="button" class=${cx('pausebtn', 'tapx', paused && 'is-on', busy && 'is-busy')} aria-pressed=${paused ? 'true' : 'false'}
        aria-label=${label} disabled=${busy} data-testid="pause" onClick=${() => onToggle?.()}>
      ${paused ? html`<${Icon} name="play" class="pausebtn__glyph" />` : html`<${PauseGlyph} />`}
    </button>
  <//>`;
}

/**
 * Top bar.
 * @param {{ pub:Pub|null|undefined, priv:Bag|null|undefined, hud?:Bag|null, total:number|null, drawer:string|null, onExit:Function, onDrawer:(tab:string)=>void,
 *   onReady:(r:boolean)=>void, readyBusy?:boolean, readyCount?:number, playerCount?:number,
 *   pen?:boolean, penAvail?:boolean, penWait?:string|null, onPen?:(on:boolean)=>void, config?: Bag|null, frozenAt?: number|null, onTimerWarn?: Function,
 *   pause?: { show: boolean, paused: boolean, busy?: boolean, onToggle: () => void } | null,
 *   live?: { pending: number, unite: boolean, left?: number|null } | null, myId?: string|null, spectator?: boolean,
 *   effects?: unknown[]|null, watchingOther?: boolean, theme?: import('./prefab/view.js').Pack|null, themeStill?: boolean,
 *   picks?: import('./ascensionPicks.js').HeldPicks|null }} props
 *   picks: the 临界 card and relics of the player whose effects show (the 强化效果 list's first rows)
 *   theme: the match's official UI theme (ui/prefab/theme.js): its own band (group_hud) replaces the round box, the phase
 *     capsule and the LP tower, its countdown and ready button the hand-made ones (ui/prefab/hud.js); themeStill: 主题动画 off
 *   frozenAt: the server time every clock shows while the solo match is paused (null = live)
 *   onTimerWarn: the countdown turned orange at the phase's warning time (countdownWarnAt) — the countdown cue
 *   live: the own battle's pending LP loss (liveLp): the tower shows lp with a −N tick, 联防中 during 联防;
 *     `left` (a leaker in 联防): its enemies still standing — the capsule's ×N tag
 */
export function TopBar({ pub, priv, hud, total, drawer, onExit, onDrawer, onReady, readyBusy, readyCount, playerCount, pen = false, penAvail = false, penWait = null, onPen = () => {},
  config = null, frozenAt = null, pause = null, live = null, spectator = false, onTimerWarn, effects = null, myId = null, watchingOther = false,
  theme = null, themeStill = false, picks = null }) {
  const phase = pub?.phase;
  const boss = isBossPhase(phase);
  const warnAt = countdownWarnAt(pub, config);
  // boss rounds: the team LP as the phase began and what it lost since (bossLp); normal rounds: the settled LP and the
  // own battle's leaks so far (liveLp)
  const bossBaseRef = useRef(/** @type {{ key: string, lp: number } | null} */ (null));
  const team = bossLp(bossBaseRef.current, { phase, round: pub?.round, teamLp: pub?.teamLp });
  bossBaseRef.current = team.base;
  // a custom 「共享」 match (m.public teamLp outside the boss rounds): the tower is the alliance's one LP, the −N tick the
  // own battle's leaks so far (each teammate's row keeps its own)
  const shared = !boss && team.lp != null;
  const ownLp = priv?.lp;
  const lp = (boss || shared) && team.lp != null ? team.lp : typeof ownLp === 'number' && Number.isFinite(ownLp) ? ownLp : null;
  const pending = lp == null ? 0 : boss ? (team.lp != null ? team.pending : 0)
    : live && live.pending > 0 ? Math.min(lp, live.pending) : 0;
  const round = Number(pub?.round) || 0;
  const hidden = phase === PHASE.HIDDEN_CORE || (Number.isFinite(pub?.lastRound) && round > Number(pub?.lastRound));
  const roundText = hidden ? '??' : round > 0 ? String(round) : '--';
  // a spectator seat (no m.private, community report #26) never readies
  const showReady = phase === PHASE.PREP && !spectator && priv?.alive !== false;
  // boss rounds: the overtime warning follows the clock (4 Hz while live; frozen while paused)
  const otLive = boss && Number(pub?.overtimeAt) > 0;
  useTicker(otLive && frozenAt == null ? 250 : 0);
  const now = Number.isFinite(frozenAt) ? frozenAt : serverNow();
  const ot = otLive ? overtimeState(pub, /** @type {number} */ (now), { perSec: overtimeDrainPerSec(config, pub) }) : null;
  const draining = ot?.state === 'drain';
  const lowLp = (lp != null && lp - pending <= 5) || draining;
  const cap = matchLpCap(pub, config);
  const frozenSecs = Number.isFinite(frozenAt) ? remainAt(pub?.deadline, /** @type {number} */ (frozenAt)) : null;
  const btn = checkButtons({ pen, penAvail, penWait, infoOpen: !!drawer });
  const onLeft = () => (pen ? onPen(false) : onDrawer('info'));
  const onRight = () => (pen ? onPen(false) : penAvail ? onPen(true) : null);
  // the exit button as the official panel_back (btn_exit); the mode badge over the ping beside it (盟约 too, maintainer
  // decision 2026-11-18, with its own mode icons); the tag only without a picture
  const exitArt = battleArt('exit');
  const modeArt = modePanelArt(pub?.modeId);
  // the spectator button (PR #19) only while someone watches; `has-spectators` narrows the bar for it on small phones
  const watchers = useStore((s) => spectatorCount(s.room));
  // the match theme's own pieces (ui/prefab/hud.js); the ready face sits on its countdown where both prefabs' roots meet
  const pf = packHud(theme);
  const corner = useMemo(() => (pf.countdown && pf.ready ? cornerOffset(theme) : null), [theme, pf.countdown, pf.ready]);
  const miss = !boss && Number.isFinite(live?.left) ? /** @type {{ left: number }} */ (live).left : null;
  const lpTip = pendingTip(lp, pending, { unite: !boss && !!live?.unite, cap, left: live?.left ?? null, boss });
  // untimed: the solo rest shows the theme's single-player picture (content_single_plain); elsewhere nothing, as the
  // hand-made countdown
  const untimed = phase === PHASE.PREP && (playerCount ?? 1) <= 1;
  const cornerReady = !!corner && showReady && (hasDeadline(pub?.deadline) || untimed);
  return html`<header class=${cx('gtop', pen && 'is-pen', pf.band && 'gtop--pf')}>
    <div class=${cx('gtop__left', (pub?.players?.length ?? 0) > 4 && 'is-8' /* the 8-player list (ui/teamPanel.js) starts higher */)}>
      <${Button} variant="danger" size="lg" square=${true} icon="exit" onClick=${onExit} aria-label=${t('离开')} title=${t('离开 / 暂离')}
        class=${cx('gtop__exit', exitArt.cls)} style=${exitArt.style}>
        ${exitArt.cls ? html`<i class="gtop__exitart" aria-hidden="true"></i>` : null}
      <//>
      <div class=${cx('gtop__meta', modeArt && 'has-mode')}>
        ${modeArt ? html`<${ModePanel} modeId=${pub?.modeId} art=${modeArt} difficulty=${pub?.difficulty} ascension=${pub?.ascension} />` : null}
        <${LivePing} />
        ${!modeArt && pub?.difficulty ? html`<${DifficultyTag} difficulty=${pub.difficulty} modeId=${pub.modeId} ascension=${pub.ascension} size="sm" />` : null}
      </div>
    </div>

    <div class=${cx('gtop__center brackets', watchers > 0 && 'has-spectators')}>
      <${BuffButton} effects=${effects} theme=${theme} picks=${picks} />
      <${Tooltip} text=${btn.left.tip} placement="bottom">
        <${CheckBtn} sprite=${btn.left.sprite} cls=${cx('gtop__iconbtn', btn.left.back && 'is-back')} label=${btn.left.label}
          chev=${btn.left.back ? '◀◀' : null} on=${!!drawer && !pen} onClick=${onLeft} testid="check-player" pack=${theme} />
      <//>
      ${pf.band && theme ? html`<div class="gtop__band--pf" role="status" title=${lpTip || undefined}
          aria-label=${`${t('回合')} ${roundText}${t('，')}${t('目标生命值')} ${Number.isFinite(lp) ? lp : '--'}`}>
        <${LiveRegBand} pack=${theme} pub=${pub} hud=${hud} round=${roundText} lp=${Number.isFinite(lp) ? lp : null} pending=${pending}
          miss=${phase === PHASE.UNITE ? miss : null} still=${themeStill} />
      </div>` : html`<div class="roundbox">
        <span class="roundbox__label">${t('回合')}</span>
        <b class="roundbox__num num">${roundText}</b>
      </div>
      <${LiveCapsule} pub=${pub} hud=${hud} miss=${miss} />
      <${LpTower} value=${lp} size="lg" tone=${lowLp ? 'danger' : boss || shared ? 'team' : null} pending=${pending}
        note=${pending > 0 && !boss && live?.unite ? t('联防中') : null} tip=${lpTip} />`}
      <${Tooltip} text=${btn.right.tip} placement="bottom">
        <${CheckBtn} sprite=${btn.right.sprite} cls=${cx('enemybtn', btn.right.grey && 'is-grey')} label=${btn.right.label}
          chev=${btn.right.grey ? null : '▶▶'} disabled=${btn.right.grey && !pen} onClick=${onRight} testid="check-enemy"
          hotkey=${hotkeyLabelOf('viewEnemy')} pack=${theme} />
      <//>
      ${watchers > 0 ? html`<${Spectators} />` : null}
    </div>

    <div class="gtop__right">
      <div class=${cx('gtop__clock', pf.countdown && 'gtop__clock--pf')} style=${corner ? { '--pf-rx': corner.x, '--pf-ry': corner.y } : null}>
        ${pf.countdown && theme
          ? html`<${RegDeadlineCountdown} pack=${theme} deadline=${pub?.deadline} frozen=${frozenSecs} total=${total} warnAt=${warnAt}
              ready=${showReady && !!priv?.ready} still=${themeStill} onWarn=${onTimerWarn ?? null} untimed=${untimed} />`
          : frozenSecs != null
            ? html`<${Countdown} seconds=${frozenSecs} total=${total ?? undefined} warnAt=${warnAt} size="md" label="PAUSED" />`
            : html`<${Countdown} deadline=${pub?.deadline} total=${total ?? undefined} warnAt=${warnAt} onWarn=${onTimerWarn} size="md" />`}
        ${pause && (pause.show || pause.paused) ? html`<${PauseButton} paused=${!!pause.paused} busy=${pause.busy} onToggle=${pause.onToggle} />` : null}
        ${cornerReady ? html`<${ReadyToggle} priv=${priv} onToggle=${onReady} busy=${readyBusy} readyCount=${readyCount} total=${playerCount}
          pack=${theme} still=${themeStill} corner=${true} />` : null}
      </div>
      <${OvertimeWarning} ot=${ot} />
      ${showReady && !cornerReady ? html`<${ReadyToggle} priv=${priv} onToggle=${onReady} busy=${readyBusy} readyCount=${readyCount} total=${playerCount}
        pack=${pf.ready ? theme : null} still=${themeStill} />` : null}
      ${!spectator && !watchingOther ? html`<${SurrenderButton} pub=${pub} myId=${myId} />` : null}
    </div>
  </header>`;
}

/**
 * The match theme's band (ui/prefab/hud.js RegHudBand) on the live HUD numbers (battleHud), as LiveCapsule — a `hud` prop
 * (a fixed frame) wins.
 * @param {{ pack: import('./prefab/view.js').Pack, pub: Pub|null|undefined, hud?: Bag|null, round: string, lp: number|null, pending: number,
 *   miss: number|null, still: boolean }} props
 */
function LiveRegBand({ pack, pub, hud, round, lp, pending, miss, still }) {
  const liveHud = useStore((s) => s.hud, sameCapsule, battleHud);
  const h = hud === undefined ? liveHud : hud;
  return html`<${RegHudBand} pack=${pack} phase=${pub?.phase} round=${round} lp=${lp} pending=${pending} hud=${h} miss=${miss}
    boss=${h?.boss || pub?.bossHp || null} still=${still} />`;
}

/** The ping on the connection store: a heartbeat (every 4 s) redraws only this, not the top bar or the match screen. */
function LivePing() {
  const ms = useStore((s) => s.connection?.ping);
  const online = useStore((s) => s.connection?.status === 'online');
  return battleArt('ping').cls ? html`<${PingPanel} ms=${ms} online=${online} />` /* the official panel_ping */
    : html`<${PingPill} ms=${ms} online=${online} />`;
}

/** DP counter shown at the right edge during combat: `dp`, else the live HUD's (battleHud). @param {{ dp?: number | null }} props */
export function DpCounter({ dp }) {
  const live = useStore((s) => (Number.isFinite(s.hud?.dp) ? Math.floor(s.hud.dp) : null), Object.is, battleHud);
  if (dp === undefined) dp = live;
  if (!Number.isFinite(dp)) return null;
  return html`<div class="dpbox" title=${t('部署费用（再部署消耗）')}>
    <${GIcon} name="dp" class="dpbox__icon" /><b class="num">${Math.floor(/** @type {number} */ (dp))}</b><${MicroLabel}>COST</${MicroLabel}>
  </div>`;
}

/**
 * Hook: stable callback ref helper.
 * @template T
 * @param {T} v
 */
export function useLatest(v) {
  const r = useRef(v);
  r.current = v;
  return r;
}
