// Left team panel (research 06 §11.1, research 09 §3.1): one row per seat — avatar (band icon once picked), name, LP
// tower, status glyph (… acting / ✓ ready / ⌛ deciding / ⚔ combat / door left / ✕ dead), AI badge, "you" marker, the
// field being watched (eye badge), and emote bubbles. In a boss round the viewer's pair is framed in green from the
// round's start (gameLogic teamFrameIds; community report of 2026-10-06, item 51).
// Tapping any avatar opens the 队员信息 dialog beside the list (ui/playerDetail.js, the official 规程 dialog — every
// season, maintainer decision 2026-11-15); a tap outside it or on an avatar again closes it. Watching moved into it: while
// the dialog is open each teammate's avatar wears the official 前往观战 frame — the tag across the avatar's top, the whole
// avatar the button (maintainer report 2026-11-19) — and the other avatars a lit border (client-side combat, `observe` prop: when that teammate
// can be observed now — observeTarget; without `observe`, server-run combat: any teammate still in, the reason of a
// refusal toasted through onWatch). While observing (or, without `observe`, watching another field) the own row shows a
// "返回战场" button.
// Live LP (user playtest #3 item 2): during a normal round's battle each row's tower shows lp and, as a −N tick, the
// loss that player's leaks so far will cost (the number keeps the settled LP, upstream #479): the own row the top bar's
// live value (`self`, ui/hud.js liveLp), a teammate's row
// m.public players[].pendingLp (server/match/match/views.js, ~1 Hz). 联防 (user playtest #6 item 7): a leaker's row adds the
// runner tag ×N — its enemies still standing on the 联防 field, uncapped and live (falling as the helpers kill them,
// rising when one splits) — next to the −min(lpCapPerRound, N) tick: the own row the top bar's value, a teammate's row the
// local 联防 replica's count while it is on screen (`uniteLocal`: the battle runner's state().uniteLeft, the same battle
// the player watches, so the number moves with the kills on screen), else m.public players[].uniteLeft (the authority's
// report, ~1 Hz). The ×N tag sits on the portrait's top edge (the HP pill on its bottom edge), the −N tick on the official
// bg_lose_hp plate against the HP pill, dropped while it reads the ×N tag's number (samePlate); a pending loss tints the
// HP icon and number in the official tweening red (docs/rules/ui.md 「누수 때 위 HP 숫자」, maintainer decision 2026-10-16).
// The 8-player mode (maintainer decisions 2026-10-16, 2026-10-19): more than four rows mark the list `is-8`, which
// shrinks every row (css/hud-art.css: a smaller --u; css/screens/game.css: smaller portraits and gaps) so eight fit
// between the top bar and the shop bar [추정: the official list has four].
// 规程 (ui/avatarBadges.js): the 完美连胜 badge on a portrait's corner, and in a boss round each portrait's glow by its
// player's share of the leader; its avatar bubbles (ui/statusBubbles.js): a player's 完美作战, elite, 调度中心 level, out and
// leader-damage steps beside its avatar, 2.5 s each, in place of the broadcast strip's lines.

import { useEffect, useLayoutEffect, useRef, useState } from '../../vendor/hooks.module.js';
import { PHASE } from '../../../shared/constants.js';
import { html, Icon, Tooltip, useTicker } from './components.js';
import { PlayerAvatar, LpTower, GIcon, LocalSprite } from './gameComponents.js';
import { EmoteBubble } from './emotes.js';
import { STATUS_META, sortedPlayers, teamFrameIds } from './gameLogic.js';
import { MissTag, uniteRemaining } from './hud.js';
import { AvatarBadges } from './avatarBadges.js';
import { StatusBubble, bubbleArt, scheduleBubbles } from './statusBubbles.js';
import { useStore } from '../store.js';
import { PlayerDetail, measureDetail, goFrameStyle, streakTopStyle, nextBandLook } from './playerDetail.js';
import { localAsset } from '../data.js';
import { t } from '../../../shared/i18n.js';
import { playerName } from '../../../shared/botNames.js';

const cx = (/** @type {unknown[]} */ ...p) => p.flat().filter(Boolean).join(' ');

/** @import { Pub, PubPlayer } from './gameLogic/shared.js' */
/**
 * @typedef {{ playerId: string, lp?: number, alive?: boolean, uniteLeft?: number, pendingLp?: number,
 *   [key: string]: unknown }} LpRow  an m.public players[] entry, read for its LP
 */

/**
 * The official card's connect_status mask (player_status_item, css/hud-art.css `has-hud-card`): 'dead' (mask_dead, the
 * eliminated), 'quit' (mask_quit, left the match — status 'left'), 'reconnect' (mask_reconnect, disconnected for now);
 * null otherwise. And its action_status: 'done' (complete_part ✓ — ready, done) or 'doing' (moving_part, three dots —
 * a battle still running: fighting, or helping in a 联防); null otherwise — the dead, the departed, and a player still
 * deciding or not yet ready shows nothing (maintainer report 2026-10-10: the dots are the battle phase's, for the
 * players whose battle has not ended). 'choosing' (a teammate with a 临界 pick open, the official hourglass; maintainer
 * decision 2026-12-24 — the own pick is on the own screen). A player who left is eliminated too (the server sends alive false with status
 * 'left'): the quit mask, not the dead one.
 * @param {{ alive?: boolean, status?: string, connected?: boolean, isBot?: boolean, choosing?: string } | null | undefined} p m.public players[] entry
 * @param {boolean} [self] the viewer's own row
 * @returns {{ mask: 'dead'|'quit'|'reconnect'|null, action: 'done'|'doing'|'choosing'|null }}
 */
export function cardState(p, self = false) {
  if (p?.status === 'left') return { mask: 'quit', action: null };
  const status = p?.alive === false ? 'dead' : p?.status;
  if (status === 'dead') return { mask: 'dead', action: null };
  const mask = p?.connected === false && !p?.isBot ? 'reconnect' : null;
  if (p?.choosing && !self) return { mask, action: 'choosing' };
  if (status === 'ready' || status === 'done') return { mask, action: 'done' };
  if (status === 'combat' || status === 'helping') return { mask, action: 'doing' };
  return { mask, action: null };
}

/** Official status glyphs (ui/battle) per m.public players[].status; CSS glyph fallback. @type {Record<string, string>} */
const STATUS_SPRITE = { ready: 'icon_complete', deciding: 'icon_waiting', done: 'icon_complete', dead: 'icon_dead' }; // ready = done: the card's complete_part

/**
 * A row's LP tower: the settled LP and the pending loss of the round's battle (0 outside COMBAT / UNITE). The own row
 * takes the top bar's live value when there is one (its m.private lp: the same number as the top bar). `left`: during
 * 联防 a leaker's enemies still standing (the ×N tag), else null — for a teammate the local 联防 replica's count when
 * one is given (`uniteLocal`, the runner's state().uniteLeft: { [playerId]: n }, absent = none left; the pending loss
 * is then min(cap, left)), else m.public players[].uniteLeft / pendingLp.
 * @param {LpRow} p m.public players[] entry @param {Pub | null | undefined} pub m.public
 * @param {{ lp?: number|null, pending: number, unite: boolean, left?: number|null } | null} [self] the own live value (only for the own row)
 * @param {{ uniteLocal?: Record<string, number> | null, cap?: number }} [opts]
 * @returns {{ lp: number|null, pending: number, unite: boolean, left: number|null }}
 */
export function rowLp(p, pub, self = null, { uniteLocal = null, cap = 10 } = {}) {
  const pubLp = Number.isFinite(p?.lp) ? /** @type {number} */ (p.lp) : null;
  if ((pub?.phase !== PHASE.COMBAT && pub?.phase !== PHASE.UNITE) || p?.alive === false) return { lp: pubLp, pending: 0, unite: false, left: null };
  const lp = self && Number.isFinite(self.lp) ? /** @type {number} */ (self.lp) : pubLp;
  const leaker = pub.phase === PHASE.UNITE && Array.isArray(pub.unite?.leakers) && pub.unite.leakers.includes(p.playerId);
  const local = !self && leaker && uniteLocal && typeof uniteLocal === 'object' ? uniteRemaining(uniteLocal[p.playerId] ?? 0, null) : null;
  const rawLeft = pub.phase !== PHASE.UNITE ? null : self ? self.left : local != null ? local : p.uniteLeft;
  const left = Number.isFinite(rawLeft) && /** @type {number} */ (rawLeft) >= 0 ? Math.trunc(/** @type {number} */ (rawLeft)) : null;
  if (lp == null) return { lp, pending: 0, unite: false, left };
  const raw = self ? self.pending : local != null ? Math.min(cap, local) : p.pendingLp;
  const pending = Math.min(lp, Math.max(0, Math.trunc(Number(raw) || 0)));
  return { lp, pending, unite: (pending > 0 || left != null) && (self ? !!self.unite : pub.phase === PHASE.UNITE), left };
}

/**
 * Whether a row's −N tick would repeat its ×N tag (联防, the enemies still standing under the round cap: the same
 * number twice) — the tower then drops the tick and keeps only its pending tint (maintainer decision 2026-10-16).
 * @param {{ pending: number, left: number|null } | null} lp rowLp(...)
 */
export function samePlate(lp) {
  return !!lp && lp.left != null && lp.pending > 0 && lp.left === lp.pending;
}

/**
 * Tooltip of a row's LP tower with a pending loss (null without one).
 * @param {{ lp: number|null, pending: number, unite: boolean, left: number|null } | null} lp rowLp(...)
 * @param {number} [cap] lpCapPerRound
 */
export function rowLpTip(lp, cap = 10) {
  if (!lp || !(lp.pending > 0)) return null;
  if (lp.unite && lp.left != null) {
    return cap === Infinity ? t('目标生命值 {lp}，联防中：漏过的敌人还剩 {left} 个，按现在结算扣除 {pending} 点', { lp: lp.lp, left: lp.left, pending: lp.pending })
      : t('目标生命值 {lp}，联防中：漏过的敌人还剩 {left} 个，按现在结算扣除 {pending} 点（每回合至多 {cap} 点）', { lp: lp.lp, left: lp.left, pending: lp.pending, cap });
  }
  return lp.unite ? t('目标生命值 {lp}，联防中，结算时扣除至多 {pending} 点', { lp: lp.lp, pending: lp.pending })
    : t('目标生命值 {lp}，结算时扣除 {pending} 点', { lp: lp.lp, pending: lp.pending });
}

/**
 * @param {{ pub: Pub | null | undefined, myId: string, watching: string | null,
 *   bubbles: Map<string, { id: string, seq: number, set?: string }>, onWatch: (p: PubPlayer) => void,
 *   compact?: boolean, teamLp?: number|null, self?: { lp?: number|null, pending: number, unite: boolean, left?: number|null } | null,
 *   cap?: number, uniteLocal?: Record<string, number> | null, after?: unknown,
 *   bondBacks?: ((playerId: unknown) => import('./prefab/hud.js').BondBacks | null) | null,
 *   observe?: null | { canObserve: (p: PubPlayer) => { fieldId?: string, reason?: string|null, back?: boolean },
 *     observing: boolean, onBack: () => void } }} props
 *   uniteLocal: the local 联防 replica's per-leaker counts while it is on screen (battle runner state().uniteLeft), else null
 *   after: drawn at the end of the list, positioned against it (the phone's round damage chip, ui/roundDamage.js)
 *   bondBacks: the bond disc board of the theme each player wears (ui/prefab/hud.js useSeatBondBacks), for the 队员信息 rows
 */
export function TeamPanel({ pub, myId, watching, bubbles, onWatch, compact = false, observe = null, self: selfLive = null, cap = 10, uniteLocal = null, after = null, bondBacks = null }) {
  const [detail, setDetail] = useState(false);
  // a 队员信息 row's strategy window (ui/playerDetail.js BandLook, over the dialog, which stays open under it)
  const [look, setLook] = useState(/** @type {import('./playerDetail.js').BandLookState | null} */ (null));
  const lookOff = useRef(/** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined));
  /** @type {import('./playerDetail.js').BandLookAct} */
  const bandLookAct = (kind, pid) => {
    clearTimeout(lookOff.current);
    // a mouse leaving the 🔍 or the window closes it a moment later: time to cross the gap between them
    if (kind === 'leave') lookOff.current = setTimeout(() => setLook((l) => nextBandLook(l, 'leave')), 150);
    else setLook((l) => nextBandLook(l, kind, pid));
  };
  useEffect(() => () => clearTimeout(lookOff.current), []);
  const [geo, setGeo] = useState(/** @type {ReturnType<typeof measureDetail>} */ (null));
  const [resized, setResized] = useState(0);
  const asideRef = useRef(/** @type {HTMLElement | null} */ (null));
  const phaseKey = `${pub?.phase}:${pub?.round}`;
  // [ASSUMED·화면: the dialog closes when the phase or round changes, or the view moves]
  useEffect(() => { setDetail(false); }, [phaseKey, watching, observe?.observing]);
  const players = sortedPlayers(pub);
  const open = detail && players.length > 1;
  useEffect(() => { if (!open) { clearTimeout(lookOff.current); setLook(null); } }, [open]);
  // 规程's avatar bubbles from the broadcast lines (re-rendered while one shows or waits its turn)
  const season = useStore((s) => s.room?.season);
  const lines = useStore((s) => s.ticker);
  const art = players.length > 1 ? bubbleArt(season) : null;
  const sched = art ? scheduleBubbles(lines, Date.now(), pub?.round ?? null) : null;
  useTicker(sched && (sched.shown.size || sched.pending) ? 250 : 0);
  // the dialog's place follows the list's rows (measured after each render while open: m.public, a resize)
  useLayoutEffect(() => {
    const aside = asideRef.current;
    if (!open || !aside) { if (geo) setGeo(null); return; }
    const g = measureDetail(aside, compact || window.innerWidth < 1000 ? 8 : 20); // the right margin: 8 px on a phone (the chosen mockup)
    if (JSON.stringify(g) !== JSON.stringify(geo)) setGeo(g);
    // the more-arrow of a bond / operator list that scrolls — again on the next frame and once the fonts are in (a
    // check before the web fonts load left the arrow on lists that fit)
    const more = () => {
      for (const el of aside.querySelectorAll('.pdetail__part')) {
        const list = el.querySelector('.pdetail__list');
        el.classList.toggle('is-more', !!list && list.scrollWidth > list.clientWidth + 1);
      }
    };
    more();
    const raf = requestAnimationFrame(more);
    document.fonts?.ready?.then(() => { if (aside.isConnected) more(); });
    return () => cancelAnimationFrame(raf);
  });
  useEffect(() => {
    if (!open) return undefined;
    // above the HUD panels while open (css/player-detail.css), and re-measured on a resize
    const side = asideRef.current?.closest('.gm__side');
    side?.classList.add('has-pdetail');
    const onResize = () => setResized((n) => n + 1);
    window.addEventListener('resize', onResize);
    return () => { side?.classList.remove('has-pdetail'); window.removeEventListener('resize', onResize); };
  }, [open]);
  void resized;
  if (!players.length) return null;
  // a boss round: the viewer's pair framed in green from the round's start (item 51 — the official bg_team_border,
  // tinted like the official green; a plain green ring without the local art)
  const team = teamFrameIds(/** @type {Pub} */ (pub), myId);
  const frameArt = team.size ? localAsset('ui/battle', 'bg_team_border') : null;
  // a teammate's 前往查看 tag in the dialog: observable now (observeTarget), or without `observe` any teammate still in
  const canGo = (/** @type {PubPlayer} */ p) => (observe ? !!(observe.canObserve(p) || {}).fieldId : p.alive !== false && p.status !== 'left');
  const go = (/** @type {PubPlayer} */ p) => { setDetail(false); onWatch(p); };
  const watchedAny = !!watching && players.some((p) => watching === p.fieldId || watching === `n:${p.playerId}`);
  return [open ? html`<div key="veil" class="pdetail-veil" aria-hidden="true" onPointerDown=${(/** @type {Event} */ e) => { e.preventDefault(); setDetail(false); }}></div>` : null,
    html`<aside key="team" ref=${asideRef} class=${cx('team', compact && 'team--compact', watchedAny && 'has-watched', players.length === 1 && 'is-solo' /* local patch: css/hud-art.css */, players.length > 4 && 'is-8' /* the 8-player mode: smaller rows */, open && 'has-pdetail')} aria-label=${t('同盟成员')}>
    ${players.map((p, i) => {
      const self = p.playerId === myId;
      const card = cardState(p, self);
      const status = p.alive === false ? 'dead' : card.action === 'choosing' ? 'deciding' : p.status;
      const meta = (/** @type {Record<string, (typeof STATUS_META)[keyof typeof STATUS_META]>} */ (STATUS_META))[status] || STATUS_META.acting;
      const watched = watching && (watching === p.fieldId || watching === `n:${p.playerId}`);
      const bubble = bubbles?.get(p.playerId);
      const offline = p.connected === false && !p.isBot && status !== 'left';
      const av = open && geo ? geo.rows[i]?.av : null;
      const goTag = !!av && !self && !watched && canGo(p);
      const bt = goTag && p.winStreak > 0 ? (/** @type {NonNullable<typeof geo>} */ (geo)).rows[i]?.bt : null;
      const back = self && (observe ? observe.observing : !!watching && watchedAny && !watched);
      const title = playerName(p.name) || t('博士');
      const lp = rowLp(p, pub, self ? selfLive : null, { uniteLocal, cap });
      const inTeam = team.has(p.playerId);
      const sb = sched?.shown.get(p.playerId);
      return html`<div key=${p.playerId} class=${cx('team__row', self && 'is-self', inTeam && 'is-team', watched && 'is-watched', p.alive === false && 'is-dead', goTag && 'has-go')}>
        <button type="button" class="team__btn" onClick=${() => setDetail((d) => !d)} title=${inTeam && !self ? `${title} (${t('与你在同一战场')})` : title} aria-expanded=${players.length > 1 ? String(open) : undefined}>
          <${PlayerAvatar} player=${p} self=${self} />
          ${inTeam ? html`<span class=${cx('team__frame', !frameArt && 'team__frame--plain')} style=${frameArt ? `--frame:url("${frameArt}")` : undefined} aria-hidden="true"></span>` : null}
          <span class="team__seat num">P${(p.seat ?? 0) + 1}</span>
          ${p.isBot ? html`<span class="team__ai">AI</span>` : null}
          ${self ? html`<span class="team__you"><${Icon} name="user" /></span>` : null}
          ${card.mask ? html`<span class=${`team__mask is-${card.mask}`} aria-hidden="true"><i></i></span>` : null}
          ${watched && !self ? html`<span class="team__watch" aria-hidden="true"></span>` : null}
          ${lp.left != null ? html`<${MissTag} n=${lp.left} name=${self ? null : playerName(p.name) || t('博士')} />` : null}
          <${AvatarBadges} player=${p} phase=${pub?.phase} />
          ${sb && art ? html`<${StatusBubble} key=${sb.id} b=${sb} art=${art} self=${self} players=${pub?.players || []} />` : null}
        </button>
        <div class="team__info">
          <span class="team__name">${playerName(p.name) || t('博士')}</span>
          <div class="team__line">
            <${LpTower} value=${lp.lp} size="sm" tone=${Number.isFinite(lp.lp) && /** @type {number} */ (lp.lp) - lp.pending <= 5 ? 'danger' : null} pending=${lp.pending}
              plate=${!samePlate(lp)} tint tip=${rowLpTip(lp, cap)} />
            <${Tooltip} text=${offline ? t('连接已断开') : t(meta.text)} placement="right">
              <span class=${cx('team__status', `is-${meta.tone}`, offline && 'is-offline', `is-act-${card.action || 'none'}`, (offline || STATUS_SPRITE[status]) && localAsset('ui/battle', offline ? 'icon_reconnect' : STATUS_SPRITE[status]) && 'has-sprite')} aria-label=${t(meta.text)}>
                ${offline ? html`<${LocalSprite} name="icon_reconnect" fallback=${html`<${Icon} name="wifiOff" />`} />`
                  : STATUS_SPRITE[status] ? html`<${LocalSprite} name=${STATUS_SPRITE[status]} fallback=${html`<${GIcon} name=${meta.glyph} />`} />`
                  : html`<${GIcon} name=${meta.glyph} />`}
                ${card.action === 'doing' ? html`<i class="team__dots" aria-hidden="true"><i></i><i></i><i></i></i>` : null}
              </span>
            <//>
            ${watched && !self ? html`<span class="team__eye" title=${t('正在查看')}><${GIcon} name="eye" /></span>` : null}
          </div>
          ${back ? html`<button type="button" class="btn btn--secondary btn--sm team__back"
            onClick=${() => { setDetail(false); if (observe) observe.onBack(); else onWatch(p); }}><span class="btn__label">${t('返回战场')}</span></button>` : null}
        </div>
        ${goTag ? html`<button type="button" class="team__ob pdetail__go" style=${goFrameStyle(av)} title=${t('查看 {name} 的战场', { name: title })}
          onClick=${() => go(p)}><span class="pdetail__gobar"><i class="pdetail__goarrow" aria-hidden="true"></i><span class="btn__label">${t('前往查看')}</span></span></button>` : null}
        ${bt ? html`<span class="pdetail__streak" style=${streakTopStyle(bt)} aria-hidden="true"><${AvatarBadges} player=${p} /></span>` : null}
        ${bubble ? html`<${EmoteBubble} key=${bubble.seq} id=${bubble.id} set=${bubble.set} class="team__bubble" />` : null}
      </div>`;
    })}
    ${open && geo ? html`<${PlayerDetail} players=${players} myId=${myId} geo=${geo} bondBacks=${bondBacks} look=${look} onLook=${bandLookAct} pub=${pub} />` : null}
    ${after}
  </aside>`];
}
