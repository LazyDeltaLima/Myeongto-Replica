// The 队员信息 dialog (the official 规程 autochess_player_detail_dialog; docs/rules/ui.md 「팀원 정보 창」): tapping an
// avatar of the left player list opens one row per player beside the list, in the list's order — the list's own
// avatar first (ui/teamPanel.js keeps it above the dialog and puts the 前往查看 tag on it: watching moved there from the
// avatar tap), then the name card (name #number — the lobby's own DOCTOR #number, components.js doctorNo —, 完美连胜 n,
// the shop level), the player's lit bonds (the HUD strip's .bslot drawn smaller, without the phase mark and n/m —
// maintainer decision 2026-11-15), the operators on their board (tier, elite frame and the field's own equipment bar:
// m.public players[].lineup, server/match/match/views.js _lineupView), in a 临界 match the enemy card that plays now and
// the relics they hold (Picks: up to four picture cells, a press opens the cell's row of the active-effects list —
// maintainer decision 2026-12-24, docs/rules/ui.md 「임계 판 안 표시」) and their strategy's portrait. Every season
// (maintainer decision 2026-11-15: a convenience where the official current season has none). Rows touch (no gap between them, maintainer decision 2026-11-15): each row is the list row's height
// plus the list's gap; the name card and the two lists are as tall as the list's avatar and level with it (maintainer
// report 2026-11-19).
// The official art (CN battle bundle, season/act3autochess/playerdetail; the default theme's playerdetailshoplevel) is
// drawn when the local extract has it, else plain CSS shapes (css/player-detail.css).
// [ASSUMED·화면: only the lit bonds, the board's operators without the 整备区, their order, no click on the strategy
// portrait (its 🔍 likely opens the strategy's details), closing by a tap outside or on an avatar, an eliminated
// player's row under the row_dead_cover, a solo match without the dialog (its list is hidden)]

import { useEffect, useLayoutEffect, useRef, useState } from '../../vendor/hooks.module.js';
import { html, BondDisc, doctorNo } from './components.js';
import { Img, BandTip, bandEffectHead } from './gameComponents.js';
import { sortBonds } from './gameLogic.js';
import { bondIconUrl, bandIconUrl } from './assetUrls.js';
import { bondBoardOf } from './hudArt.js';
import { H_SCROLL } from './bondStrip.js';
import { skinArt, playerSkins, skinAvatarUrl } from './skins.js';
import { settingsStore } from './settings.js';
import { data, localAsset } from '../data.js';
import { t } from '../../../shared/i18n.js';
import { playerName } from '../../../shared/botNames.js';
import { PickArt, PickRow, heldPicks, relicNowText } from './ascensionPicks.js';

const cx = (/** @type {unknown[]} */ ...p) => p.flat().filter(Boolean).join(' ');
/** The official name card's height (part_namecard 257.04 × 78.12): the row's unit is the list avatar's height / this. */
export const CARD_H = 78;
const ROMAN = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ'];
const ART = 'season/act3autochess/playerdetail';

/**
 * @typedef {{ bondId: string, count?: number, layers?: number, tier?: number, active?: boolean, off?: boolean,
 *   [key: string]: unknown }} PdBond  an entry of m.public players[].bonds
 * @typedef {{ char: string, avatar?: string, tier: number, golden?: boolean, equip?: number[], slots?: number }} PdUnit
 *   an entry of m.public players[].lineup
 * @typedef {{ playerId: string, name?: string, alive?: boolean, bandId?: string, shopLevel?: number, winStreak?: number,
 *   bonds?: unknown, lineup?: unknown, [key: string]: unknown }} PdPlayer  a row of m.public players
 */

// operator names by charId (a tooltip only: a 自选 or 补位 body the chess table lacks has none), per loaded chess table
/** @type {WeakMap<object, Map<string, string>>} */
const charNames = new WeakMap();
/** @param {string} char */
function charName(char) {
  const all = data.get('chess');
  if (!all || typeof all !== 'object') return '';
  let names = charNames.get(all);
  if (!names) {
    names = new Map();
    for (const c of data.list('chess')) if (c && c.charId && !names.has(c.charId)) names.set(c.charId, c.name || '');
    charNames.set(all, names);
  }
  return names.get(char) || '';
}

/** An official sprite of the dialog as a CSS variable declaration, '' without the local extract. */
const artVar = (/** @type {string} */ name, /** @type {string} */ sprite) => {
  const u = localAsset(ART, sprite);
  return u ? `--pd-${name}:url("${u}");` : '';
};

/** The operator item's frame (char_avatar_frame) as `--pd-frame` for a style, '' without the local extract: the rows that
 *  borrow the item (css/player-detail.css .avfr — the round damage rows, ui/roundDamage.js) set it on their own root. */
export const avatarFrameVar = () => artVar('frame', 'char_avatar_frame');

/**
 * The dialog's bonds of a player: the lit ones (official: a teammate's 1st-round row reads NOINFO while the own row shows
 * its lit 独行 — CN capture 2026-11-15), in the HUD strip's order.
 * @param {unknown} bonds m.public players[].bonds
 * @returns {PdBond[]}
 */
export function detailBonds(bonds) {
  return sortBonds((Array.isArray(bonds) ? bonds : []).filter((/** @type {PdBond | null} */ b) => b && b.active && !b.off), (id) => data.lookup('bonds', id));
}

/**
 * The dialog's operators of a player (m.public players[].lineup), malformed entries dropped.
 * @param {unknown} lineup
 * @returns {PdUnit[]}
 */
export function detailLineup(lineup) {
  return (Array.isArray(lineup) ? lineup : []).filter((/** @type {{ char?: unknown } | null} */ u) => u && typeof u.char === 'string' && u.char);
}

function NoInfo() {
  const u = localAsset(ART, 'icon_noinfo');
  return html`<i class=${cx('pdetail__noinfo', u && 'has-sprite')} style=${u ? `--pd-noinfo:url("${u}")` : undefined}>${u ? null : 'NO INFO'}</i>`;
}

/** @param {{ bonds: PdBond[], unit: string, backs?: import('./prefab/hud.js').BondBacks | null }} props backs: the row player's theme board */
function Bonds({ bonds, unit, backs = null }) {
  const m = data.get('assets');
  if (!bonds.length) return html`<${NoInfo} />`;
  return html`<div class=${cx('pdetail__list', 'pdetail__bonds', backs && 'pdetail__bonds--pf')} style=${`--u:${unit}px`} ...${H_SCROLL}>
    ${bonds.map((b) => {
      const rec = data.lookup('bonds', b.bondId);
      const th = Array.isArray(rec?.thresholds) ? rec.thresholds : [];
      const board = bondBoardOf(th, b.count ?? 0, true, backs);
      return html`<div key=${b.bondId} data-bond=${b.bondId} style=${board.style} data-full=${board.full ? '1' : null} class="bslot is-active">
        <${BondDisc} name=${rec?.name || b.bondId} icon=${bondIconUrl(m, b.bondId)} layers=${rec?.noStack ? undefined : b.layers ?? 0}
          tier=${b.tier ?? 0} maxTier=${Math.max(1, th.length)} active=${true} size="sm" showName=${true} />
      </div>`;
    })}
  </div>`;
}

/** @param {{ lineup: PdUnit[], own: boolean, skins: Record<string, string> | null }} props */
function Operators({ lineup, own, skins }) {
  if (!lineup.length) return html`<${NoInfo} />`;
  const m = data.get('assets');
  const sk = skinArt();
  return html`<div class="pdetail__list pdetail__ops" ...${H_SCROLL}>
    ${lineup.map((u, i) => {
      const rec = { charId: u.char, assets: { avatar: u.avatar || u.char } };
      const name = charName(u.char);
      const src = skinAvatarUrl(m, rec, { own, of: skins }, sk);
      const tier = Math.max(1, Math.min(6, u.tier | 0));
      // the field's equipment bar (render/hud-bars.js EquipBar): equip_bg with a white pill per item, a golden item's
      // gold pill; none without items or past two slots (the field shows none there either)
      const eq = Array.isArray(u.equip) && u.equip.length && !(/** @type {number} */ (u.slots) > 2) ? u.equip.slice(0, 2) : null;
      return html`<span key=${i} class=${cx('pdetail__op avfr', u.golden && 'is-golden')} title=${name || undefined}>
        <span class="avfr__av"><${Img} src=${src} fallback=${html`<i class="pdetail__glyph">${[...(name || '?')][0]}</i>`} /></span>
        <i class="avfr__fr" aria-hidden="true"></i>
        ${u.golden ? html`<i class="pdetail__gg" aria-hidden="true"></i>` : null}
        <b class="pdetail__rk num">${ROMAN[tier]}</b>
        ${eq ? html`<span class="pdetail__eq" aria-label=${`${eq.length}/2`}>${eq.map((g, k) => html`<i key=${k} class=${cx(k ? 'is-r' : 'is-l', g && 'is-gold')}></i>`)}</span>` : null}
      </span>`;
    })}
  </div>`;
}

/**
 * A row's 临界 cells: the enemy card that plays now, then the relics (ascensionPicks.js heldPicks), each the picture cell
 * of the pick screen with a relic's value now in its corner. A press opens the cell's row of the active-effects list
 * under the cells (above them in the lower rows: `up`); a press elsewhere or Esc closes it and the dialog stays.
 * @param {{ held: import('./ascensionPicks.js').HeldPicks | null, up: boolean }} props held: null = the player holds nothing yet
 */
function Picks({ held, up }) {
  const [open, setOpen] = useState(/** @type {string | null} */ (null));
  const root = useRef(/** @type {HTMLDivElement | null} */ (null));
  const cells = held ? [...(held.card ? [{ kind: 'enemyCard', rec: held.card, now: null }] : []), ...held.relics.map(({ relic, now }) => ({ kind: 'relic', rec: relic, now }))] : [];
  const shown = cells.find((c) => c.rec.id === open) || null;
  useEffect(() => {
    if (!shown) return undefined;
    const away = (/** @type {Event} */ e) => { if (root.current && !root.current.contains(/** @type {Node | null} */ (e.target))) setOpen(null); };
    const esc = (/** @type {KeyboardEvent} */ e) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); setOpen(null); };
    document.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', esc, true); };
  }, [!!shown]);
  // the open window lies over the rows after this one: the row is marked (after every render — the row's own class may be rewritten)
  useLayoutEffect(() => {
    const row = root.current?.closest('.pdetail__row');
    row?.classList.toggle('is-picked', !!shown);
    return () => row?.classList.remove('is-picked');
  });
  return html`<div class=${cx('pdetail__part is-picks', shown && 'is-open')} ref=${root}>
    ${cells.map(({ kind, rec, now }) => {
      const short = relicNowText(now)?.short;
      return html`<button key=${rec.id} type="button" class=${cx('pdetail__pick', shown?.rec.id === rec.id && 'is-on')} data-testid="pdetail-pick" data-pick=${rec.id}
          aria-label=${t(rec.name)} aria-expanded=${String(shown?.rec.id === rec.id)} onClick=${() => setOpen((o) => (o === rec.id ? null : rec.id))}>
        <${PickArt} kind=${kind} id=${rec.id} class="pdetail__pickart" />
        ${short ? html`<b class="pdetail__picknow num">${short}</b>` : null}
      </button>`;
    })}
    ${shown ? html`<ul class=${cx('pdetail__pickpop buffs__list', up && 'is-up')} role="dialog" aria-label=${t(shown.rec.name)}>
      <${PickRow} kind=${shown.kind} id=${shown.rec.id} now=${shown.now} solo=${!!held?.solo} />
    </ul>` : null}
  </div>`;
}

/** The strategy window's place in --u units (like the HUD 查看 detail): its right edge this far left of the pressed 🔍,
 *  its top this far above the 🔍's middle, kept on screen (4 px from the edges). */
const LOOK_GAP = 12, LOOK_LIFT = 80, LOOK_EDGE = 4;

/**
 * @typedef {{ pid: string, by: 'hover' | 'press' }} BandLookState  the strategy window open on a row: by a mouse over
 *   its 🔍 ('hover': it closes as the mouse leaves) or by a press ('press': it stays until a press on the 🔍 again, outside
 *   the window, or Esc)
 * @typedef {'enter' | 'leave' | 'press' | 'close'} BandLookKind  a mouse over / off a 🔍 or the window, a press on a
 *   🔍, a press outside the window or Esc
 * @typedef {(kind: BandLookKind, pid?: string) => void} BandLookAct  ui/teamPanel.js bandLookAct
 */

/**
 * The strategy window after one report: a mouse over a 🔍 opens it until the mouse leaves (as the right HUD's 查看,
 * ui/bandSkill.js), a press on a 🔍 opens it to stay — a press on a hovered one keeps it (a mouse reaches the 🔍 before it
 * presses: a toggle there would close what the press meant to open) — and a press on the 🔍 of a pressed one closes it;
 * 'close' closes it.
 * The 队员信息 dialog under it is never touched. ui/teamPanel.js delays a 'leave' a moment so the mouse can cross from the
 * 🔍 to the window.
 * @param {BandLookState | null} look @param {BandLookKind} kind @param {string} [pid]
 * @returns {BandLookState | null}
 */
export function nextBandLook(look, kind, pid) {
  if (kind === 'enter') return look?.by === 'press' || !pid ? look : { pid, by: 'hover' };
  if (kind === 'leave') return look?.by === 'hover' ? null : look;
  if (kind === 'press') return !pid || (look?.pid === pid && look.by === 'press') ? null : { pid, by: 'press' };
  return null;
}

/**
 * Esc while the window is open: it closes the window alone, before anything else that listens for the key.
 * @param {{ key: string, preventDefault: () => void, stopImmediatePropagation: () => void }} e @param {BandLookAct} act
 */
export function bandLookKey(e, act) {
  if (e.key !== 'Escape') return false;
  e.preventDefault();
  e.stopImmediatePropagation();
  act('close');
  return true;
}

/**
 * The window's markup: the veil (a pressed window only) and the panel. null for a player whose strategy is unknown.
 * @param {{ player: PdPlayer, by: BandLookState['by'], onLook: BandLookAct, box?: { current: HTMLDivElement | null } | null }} props
 */
export function bandLookView({ player, by, onLook, box = null }) {
  const band = player.bandId ? data.lookup('bands', player.bandId) : null;
  if (!band) return null;
  const pid = player.playerId;
  const text = band.descRaw || band.desc || '';
  const mouse = (/** @type {{ pointerType?: string }} */ e) => e.pointerType === 'mouse';
  return [by === 'press' ? html`<i key="veil" class="pdetail__lookveil" aria-hidden="true"
      onPointerDown=${(/** @type {PointerEvent} */ e) => { e.preventDefault(); e.stopPropagation(); onLook('close'); }}></i>` : null,
    html`<div key="look" ref=${box} class="pdetail__lookbox" data-testid="pdetail-look"
        onPointerEnter=${(/** @type {PointerEvent} */ e) => { if (mouse(e)) onLook('enter', pid); }}
        onPointerLeave=${(/** @type {PointerEvent} */ e) => { if (mouse(e)) onLook('leave', pid); }}>
      <i class="pdetail__lookunit" aria-hidden="true"></i>
      <${BandTip} class="pdetail__look" role="dialog" aria-label=${band.name || ''} name=${band.name || ''} text=${text} head=${bandEffectHead(band, text)} />
    </div>`];
}

/**
 * The strategy window of a row's 🔍 (maintainer decision 2026-12-21, mockup C): the right HUD's 查看 detail panel (BandTip)
 * with larger letters, beside the pressed 🔍 over the dialog; a press outside it (its veil) or Esc closes it alone and
 * the dialog stays. The veil is only up for a pressed window: a hovered one closes as the mouse leaves.
 * @param {{ player: PdPlayer, by: BandLookState['by'], onLook: BandLookAct }} props
 */
function BandLook({ player, by, onLook }) {
  const box = useRef(/** @type {HTMLDivElement | null} */ (null));
  const act = useRef(onLook);
  act.current = onLook;
  const pid = player.playerId;
  // placed against the pressed 🔍 after every render (the dialog re-renders on a resize and on m.public)
  useLayoutEffect(() => {
    const el = box.current;
    const host = /** @type {HTMLElement | null} */ (el?.offsetParent || null);
    const cell = host?.querySelector(`.pdetail__row[data-pid="${CSS.escape(pid)}"] .pdetail__band`);
    const unit = el?.querySelector('.pdetail__lookunit');
    if (!el || !host || !cell || !unit) return;
    const u = unit.getBoundingClientRect().width / 100;
    const c = cell.getBoundingClientRect(), h0 = host.getBoundingClientRect();
    const w = el.offsetWidth, h = el.offsetHeight;
    const x = Math.max(LOOK_EDGE, c.left - LOOK_GAP * u - w);
    const y = Math.max(LOOK_EDGE, Math.min(window.innerHeight - h - LOOK_EDGE, c.top + c.height / 2 - LOOK_LIFT * u));
    el.style.left = `${Math.round(x - h0.left)}px`;
    el.style.top = `${Math.round(y - h0.top)}px`;
  });
  // Esc closes the window alone (before anything else that listens for it)
  useEffect(() => {
    const onKey = (/** @type {KeyboardEvent} */ e) => { bandLookKey(e, act.current); };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  return bandLookView({ player, by, onLook, box });
}

/**
 * The dialog: one row per player, at the list rows' places (`geo`, measured by ui/teamPanel.js against the list).
 * @param {{ players: PdPlayer[], myId: string, geo: { left: number, top: number, width: number, height: number, k: number,
 *   rows: Array<{ top: number, height: number, hole: number, at: number, ah: number }> },
 *   bondBacks?: ((playerId: unknown) => import('./prefab/hud.js').BondBacks | null) | null,
 *   look?: BandLookState | null, onLook?: BandLookAct | null,
 *   pub?: { round?: number, bossRound?: number, hiddenRound?: number } | null }} props
 *   pub: m.public, for the round — a 临界 match's rows get the cells of what each player holds (Picks) left of the strategy,
 *   once anyone holds something; in any other match the rows are as they were
 *   look / onLook: the strategy portrait's 🔍 — the official part_team_info team_check_icon, read as opening that player's
 *   strategy detail [ASSUMED·화면: what the official 🔍 opens is not seen; ours opens a small window of that player's
 *   strategy over the dialog (BandLook), docs/rules/ui.md 「팀원 정보 창」]: `look` the window open (ui/teamPanel.js keeps
 *   it), `onLook` what the 🔍 and the window report; null = the portrait only shows
 *   bondBacks: each row's bond discs in the theme its player wears (official: the row's own theme board — docs/rules/ui.md
 *   「우르수스 단결단 테마 HUD」 다른 플레이어; ui/prefab/hud.js useSeatBondBacks), null = the default look for every row
 */
export function PlayerDetail({ players, myId, geo, bondBacks = null, look = null, onLook = null, pub = null }) {
  const others = settingsStore.get().otherSkins !== false;
  const m = data.get('assets');
  const eqArt = (/** @type {string} */ name, /** @type {string} */ sprite) => { const u = localAsset('ui/battlecommon', sprite); return u ? `--pd-${name}:url("${u}");` : ''; };
  const vars = artVar('card', 'name_card_cover') + artVar('combo', 'combo_win_back') + artVar('list', 'detail_list_back')
    + artVar('arrow', 'list_arrow') + avatarFrameVar() + artVar('gold', 'char_avatar_gold_gradient')
    + artVar('tframe', 'team_check_frame') + artVar('tcheck', 'team_check_icon')
    + eqArt('eqbg', 'equip_bg') + eqArt('eqn', 'equip_normal_icon') + eqArt('eqg', 'equip_gold_icon');
  const lookOf = look ? players.find((p) => p.playerId === look.pid && p.bandId) || null : null;
  const held = players.map((p) => heldPicks(p, pub));
  const picks = held.some(Boolean);
  return html`<div class=${cx('pdetail', look?.by === 'press' && lookOf && 'is-looking', picks && 'has-picks', players.length > 4 && 'is-8')} role="dialog" aria-label=${t('同盟成员信息')}
      style=${`left:${geo.left}px;top:${geo.top}px;width:${geo.width}px;height:${geo.height}px;--k:${geo.k};${vars}`}>
    ${players.map((p, i) => {
      const g = geo.rows[i];
      if (!g) return null;
      const own = p.playerId === myId;
      const bonds = detailBonds(p.bonds);
      const lineup = detailLineup(p.lineup);
      const lvl = Math.max(1, Math.min(6, /** @type {number} */ (p.shopLevel) | 0));
      const lvlArt = localAsset('season/act3autochess/playerdetailshoplevel', `shop_level_${lvl}`);
      const band = p.bandId ? data.lookup('bands', p.bandId) : null;
      const bandArt = p.bandId ? bandIconUrl(m, p.bandId) : null;
      const on = look?.pid === p.playerId;
      return html`<div key=${p.playerId} data-pid=${p.playerId} class=${cx('pdetail__row', own && 'is-self', p.alive === false && 'is-dead')}
          style=${`top:${g.top - geo.top}px;height:${g.height}px;--at:${g.at}px;--ah:${g.ah}px`}>
        <i class="pdetail__hole" style=${`width:${g.hole}px`}></i>
        <div class="pdetail__card">
          <span class="pdetail__name"><span class="pdetail__nm">${playerName(p.name) || t('博士')}</span><small class="pdetail__tag num">#${doctorNo(p.playerId)}</small></span>
          ${/** @type {number} */ (p.winStreak) > 0 ? html`<span class="pdetail__combo">${t('完美连胜 {n}', { n: p.winStreak })}</span>` : null}
          <i class=${cx('pdetail__shop', lvlArt && 'has-sprite')} style=${lvlArt ? `--pd-shop:url("${lvlArt}")` : undefined}
            title=${t('调度中心等级 {n}', { n: lvl })}>${lvlArt ? null : html`<small>LEVEL</small>${ROMAN[lvl]}`}</i>
        </div>
        <div class="pdetail__part is-bonds"><${Bonds} bonds=${bonds} unit=${(g.ah * 0.82 / 84).toFixed(3)} backs=${bondBacks ? bondBacks(p.playerId) : null} /><i class="pdetail__more" aria-hidden="true"></i></div>
        <div class="pdetail__part is-ops"><${Operators} lineup=${lineup} own=${own} skins=${own ? null : playerSkins(players, p.playerId, others)} /><i class="pdetail__more" aria-hidden="true"></i></div>
        ${picks ? html`<${Picks} held=${held[i]} up=${i > 0 && i >= players.length / 2} />` : null}
        ${band && onLook ? html`<button type="button" class=${cx('pdetail__band', 'is-look', on && 'is-on')} data-testid="pdetail-band"
            aria-expanded=${String(on)} aria-label=${`${t('查看策略')} (${band.name || ''})`}
            onPointerEnter=${(/** @type {PointerEvent} */ e) => { if (e.pointerType === 'mouse') onLook('enter', p.playerId); }}
            onPointerLeave=${(/** @type {PointerEvent} */ e) => { if (e.pointerType === 'mouse') onLook('leave', p.playerId); }}
            onClick=${() => onLook('press', p.playerId)}>
          <span class="pdetail__bandimg"><${Img} src=${bandArt} /></span>
          <i class="pdetail__bandfr" aria-hidden="true"></i>
          <i class="pdetail__check" aria-hidden="true"></i>
        </button>` : html`<div class="pdetail__band" title=${band?.name || undefined}>
          <span class="pdetail__bandimg"><${Img} src=${bandArt} /></span>
          <i class="pdetail__bandfr" aria-hidden="true"></i>
          <i class="pdetail__check" aria-hidden="true"></i>
        </div>`}
      </div>`;
    })}
    ${lookOf && onLook ? html`<${BandLook} key=${`look:${lookOf.playerId}`} player=${lookOf} by=${/** @type {BandLookState} */ (look).by} onLook=${onLook} />` : null}
  </div>`;
}

/**
 * The win-streak mark above the 前往查看 frame (the official player_status_item draws win_streak_holder after
 * normal_ob_part, so over it — maintainer report 2026-11-19 「연승 삼각형이 더 위로」): the inline style of a box at the
 * avatar button's place in its list row, which ui/teamPanel.js fills with the button's own badges (avatarBadges.js
 * positions them by that box) while the frame is up.
 * @param {{ x: number, y: number, w: number, h: number }} bt the avatar button's box in its row (measureDetail rows[].bt)
 */
export function streakTopStyle(bt) {
  return `left:${bt.x}px;top:${bt.y}px;width:${bt.w}px;height:${bt.h}px`;
}

/**
 * The 前往查看 frame over a teammate's avatar while the dialog is open (the official 规程 player_status_item normal_ob_part:
 * btn_ob_other 93 × 84.6 over the 72 avatar, 4 above its centre — a white frame-and-tag picture the client tints; its
 * ob_text_layout 23.13 tall centred 24.43 above the avatar's centre), as the inline style of ui/teamPanel.js's button:
 * its box in the list row and `--a` = one official unit (the avatar's width / 72).
 * @param {{ x: number, y: number, w: number, h: number }} av the avatar's box in its row (measureDetail rows[].av)
 */
export function goFrameStyle(av) {
  const a = av.w / 72;
  const w = 93 * a, h = 84.6 * (av.h / 72);
  const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
  const art = localAsset(ART, 'btn_ob_other');
  const arrow = localAsset(ART, 'ob_arrow');
  return `left:${r1(av.x + av.w / 2 - w / 2)}px;top:${r1(av.y + av.h / 2 - 4 * a - h / 2)}px;width:${r1(w)}px;height:${r1(h)}px;--a:${r1(a * 1000) / 1000}px;`
    + (art ? `--pd-ob:url("${art}");` : '') + (arrow ? `--pd-obarrow:url("${arrow}");` : '');
}

/**
 * Where the dialog goes: measured against the list (`aside`, the team panel), relative to it — the dialog box from 8 px
 * left of the rows to the side layer's right edge less `margin`, each row the list row's height plus the gap between
 * rows (half above, half below: the rows touch), its first `hole` px left open for the list's avatar, `at` / `ah` the
 * avatar's top within the row and its height (the cards are that tall, level with it), `av` the avatar's box in its list
 * row (ui/teamPanel.js puts the 前往查看 frame over it), `bt` the avatar button's (the win-streak mark goes there above the
 * frame, streakTopStyle); `k` = the avatar's height / CARD_H.
 * @param {HTMLElement} aside @param {number} margin
 */
export function measureDetail(aside, margin) {
  const rows = [...aside.querySelectorAll(':scope > .team__row')];
  if (!rows.length) return null;
  const a = aside.getBoundingClientRect();
  const side = aside.closest('.gm__side')?.getBoundingClientRect();
  const R = rows.map((r) => r.getBoundingClientRect());
  const B = rows.map((r) => (r.querySelector('.team__btn') || r).getBoundingClientRect());
  const A = rows.map((r, i) => r.querySelector('.team__btn .pavatar')?.getBoundingClientRect() || B[i]);
  const gap = R.length > 1 ? Math.max(0, R[1].top - R[0].bottom) : 0;
  const k = A[0].height / CARD_H;
  const left = Math.min(...R.map((r) => r.left)) - 8;
  const right = (side ? side.right : window.innerWidth) - margin;
  const top = R[0].top - gap / 2;
  const bottom = R[R.length - 1].bottom + gap / 2;
  const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
  return {
    left: r1(left - a.left), top: r1(top - a.top), width: r1(right - left), height: r1(bottom - top), k: Math.round(k * 1000) / 1000,
    rows: R.map((r, i) => ({ top: r1(r.top - gap / 2 - a.top), height: r1(r.height + gap), hole: r1(Math.max(B[i].right, A[i].right) - left + 6 * k),
      at: r1(A[i].top - (r.top - gap / 2)), ah: r1(A[i].height),
      av: { x: r1(A[i].left - r.left), y: r1(A[i].top - r.top), w: r1(A[i].width), h: r1(A[i].height) },
      bt: { x: r1(B[i].left - r.left), y: r1(B[i].top - r.top), w: r1(B[i].width), h: r1(B[i].height) } })),
  };
}
