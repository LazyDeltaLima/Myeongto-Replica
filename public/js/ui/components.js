// Design-system components (Preact + htm, no build step). Styles live in css/components.css.
//
// Exports: html (bound htm), Icon, Button, Panel, MicroLabel, Chevrons, HexBadge, TierChip,
// BondDisc, SevenSeg, Countdown, Modal, confirmDialog/alertDialog + DialogHost, Tooltip +
// TooltipLayer, Dropdown, ProgressBar, Tabs, Spinner, AvatarFrame, PhaseBanner, ResultDialog, PingPill, OnlinePill, DifficultyTag,
// DifficultyIcon, TextField, UiHosts (mount once: dialogs + tooltips), useTicker, secondsLeft/hasDeadline,
// roman(), doctorNo(), remPx().
//
// Look: research 06 §11–§12 — near-black green-grey panels, 1px lines, mint accents, bracket
// corners, hexagon badges, roman tier chips, bond discs with segmented rings, 7-segment countdown
// (orange ≤10 s), chevron phase banners. Motion 150–250 ms. All sizes are rem (1rem = 100 design
// px at 1920×1080, see css/theme.css).

import { h, Fragment, createPortal } from '../../vendor/preact.module.js';
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from '../../vendor/hooks.module.js';
import htm from '../../vendor/htm.module.js';
import { DIFFICULTY_NAMES, DIFFICULTY_COLORS, FAST_GRADE, gradeDifficulty, isAscensionStep } from '../../../shared/constants.js';
import { modeGrade } from '../../../shared/seasons.js';
import { doctorNo } from '../../../shared/doctorNo.js';
import { t } from '../../../shared/i18n.js';
import { serverNow } from '../store.js';
import { data, useData, localAsset } from '../data.js';
import { uiUrl } from '../assetUrls.js';
import { cx } from '../util.js';

/**
 * h() for htm with its static-subtree cache switched off. htm keeps the vnode it built for a fully static subtree in
 * the template's op list and hands the SAME object out on every render; Preact mounts that shared vnode (it gets
 * its DOM node and parent chain written into it), so after the screen unmounts the module-level template cache
 * still points at the detached DOM, its listeners and the old component tree — whole stale screens pile up over a
 * session. `this[0] = 3` marks the element dynamic (htm's documented opt-out), so every render gets fresh vnodes.
 * @this {unknown[] | undefined} htm's op list of the element
 * @param {any} type any: whatever the template names (a tag or a component), handed to Preact's h() overloads as is
 * @param {Record<string, any>} props any: the template's props, whatever each element takes
 * @param {...any} children any: the template's children, as Preact's h() takes them
 * @returns {any} a vnode — any: templates stay unchecked (htm's result is any)
 */
export function hFresh(type, props, ...children) {
  if (this && typeof this === 'object') this[0] = 3;
  return h(type, props, ...children);
}

/** Tagged-template JSX replacement bound to Preact's h() (no shared static vnodes, see hFresh). */
export const html = htm.bind(hFresh);
export { h, Fragment };

/**
 * Close on a press outside the element of the returned ref, or on Escape, while `open` (a drop-down, a folded block).
 * The Escape goes on to the page's other handlers; a window that keeps it for itself has its own.
 * @param {boolean} open @param {(open: false) => void} setOpen
 */
export function useOutsideClose(open, setOpen) {
  const ref = useRef(/** @type {HTMLElement | null} */ (null));
  useEffect(() => {
    if (!open) return undefined;
    const close = (/** @type {Event} */ e) => { if (!ref.current?.contains(/** @type {Node | null} */ (e.target))) setOpen(false); };
    const esc = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', close, true); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  return ref;
}

// ---- sizes ---------------------------------------------------------------------------------------

/** The pixel size of 1rem (css/theme.css sizes the root font for the screen); 100 where it cannot be read. */
export function remPx() {
  try { return parseFloat(getComputedStyle(document.documentElement).fontSize) || 100; } catch { return 100; }
}

// ---- icons ---------------------------------------------------------------------------------------

/** 24×24 glyph paths (original, simple geometric shapes). `eo` = even-odd fill rule. */
export const ICONS = {
  check: { d: 'M9.5 16.2 5.3 12l-1.4 1.4 5.6 5.6L20.1 8.4 18.7 7z' },
  close: { d: 'M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4 17.6 5 12 10.6z' },
  exit: { d: 'M20 3H10v2h8v14h-8v2h10zM8.4 7.4 7 6l-6 6 6 6 1.4-1.4L4.8 13H15v-2H4.8z' },
  crown: { d: 'M3 7l4.6 4.2L12 4l4.4 7.2L21 7l-1.8 10H4.8zM5 19h14v2H5z' },
  robot: { d: 'M11 2h2v3h4a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h4zM8.5 9.5a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5zm7 0a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5zM9 15v1.6h6V15zM1 10h2v5H1zm20 0h2v5h-2z', eo: true },
  copy: { d: 'M8 3h11v13h-2V5H8zM5 7h10v14H5zm2 2v10h6V9z', eo: true },
  link: { d: 'M9 7H6.5a5 5 0 0 0 0 10H9v-2H6.5a3 3 0 0 1 0-6H9zm6 0h2.5a5 5 0 0 1 0 10H15v-2h2.5a3 3 0 0 0 0-6H15zM8 11h8v2H8z' },
  plus: { d: 'M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z' },
  minus: { d: 'M4 11h16v2H4z' },
  user: { d: 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21a8 7 0 0 1 16 0z' },
  users: { d: 'M9 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM2 20a7 6.5 0 0 1 14 0zM16.5 5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm.9 8.1A6.5 6 0 0 1 22.5 20H18a8.6 8 0 0 0-2.4-6.1 6 6 0 0 1 1.8-.8z' },
  rook: { d: 'M5 3h3v2h2V3h4v2h2V3h3v5l-2 2v7l2 2v2H5v-2l2-2v-7L5 8z' },
  signal: { d: 'M2 17h3v4H2zm6-4h3v8H8zm6-4h3v12h-3zm6-4h3v16h-3z' },
  // 统计 (the stats page's entry): three columns on a baseline — apart from `signal`, the ping bars
  chart: { d: 'M4 12h4v7H4zm6-6h4v13h-4zm6 3h4v10h-4zM3 20h18v2H3z' },
  refresh: { d: 'M12 4a8 8 0 0 1 7.4 5H17v2h6V5h-2v2.3A10 10 0 0 0 2 12h2a8 8 0 0 1 8-8zm0 16a8 8 0 0 1-7.4-5H7v-2H1v6h2v-2.3A10 10 0 0 0 22 12h-2a8 8 0 0 1-8 8z' },
  snow: { d: 'M11 2h2v4.2l2.3-2.3 1.4 1.4-3.7 3.7v2h2l3.7-3.7 1.4 1.4-2.3 2.3H22v2h-4.2l2.3 2.3-1.4 1.4-3.7-3.7h-2v2l3.7 3.7-1.4 1.4-2.3-2.3V22h-2v-4.2l-2.3 2.3-1.4-1.4 3.7-3.7v-2H9l-3.7 3.7-1.4-1.4L6.2 13H2v-2h4.2L3.9 8.7l1.4-1.4L9 11h2V9L7.3 5.3l1.4-1.4L11 6.2z' },
  chevronRight: { d: 'M8.6 5 7.2 6.4 12.8 12l-5.6 5.6L8.6 19l7-7z' },
  chevronLeft: { d: 'M15.4 5l1.4 1.4-5.6 5.6 5.6 5.6-1.4 1.4-7-7z' },
  chevronDown: { d: 'M19 8.6 17.6 7.2 12 12.8 6.4 7.2 5 8.6l7 7z' },
  chevronUp: { d: 'M5 15.4 6.4 16.8 12 11.2l5.6 5.6 1.4-1.4-7-7z' },
  chevrons: { d: 'M5.6 5 4.2 6.4 9.8 12l-5.6 5.6L5.6 19l7-7zm7 0-1.4 1.4 5.6 5.6-5.6 5.6 1.4 1.4 7-7z' },
  hourglass: { d: 'M6 2h12v2h-1v3.5L13.5 12l3.5 4.5V20h1v2H6v-2h1v-3.5l3.5-4.5L7 7.5V4H6zm3 2v2.8l3 3.9 3-3.9V4zm0 16h6v-2.8l-3-3.9-3 3.9z', eo: true },
  dots: { d: 'M5 10.3a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4zm7 0a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4zm7 0a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4z' },
  key: { d: 'M14.5 3a6.5 6.5 0 1 1-2.6 12.5l-1.1 1.1H9v2H7v2H3v-3.6l5.5-5.5A6.5 6.5 0 0 1 14.5 3zm1.5 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', eo: true },
  search: { d: 'M10 3a7 7 0 0 1 5.6 11.2l5.6 5.6-1.4 1.4-5.6-5.6A7 7 0 1 1 10 3zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10z', eo: true },
  target: { d: 'M11 1h2v4h-2zm0 18h2v4h-2zM1 11h4v2H1zm18 0h4v2h-4zM12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm0 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4z', eo: true },
  info: { d: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1 8v7h2v-7zm0-3v2h2V7z', eo: true },
  warn: { d: 'M12 2 1 21h22zm-1 7v6h2V9zm0 7.5v2h2v-2z', eo: true },
  play: { d: 'M7 4v16l13-8z' },
  mic: { d: 'M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21H8v2h8v-2h-3v-3.1A7 7 0 0 0 19 11z' },
  edit: { d: 'M3 17.2V21h3.8l11-11-3.8-3.8zM20.7 7.1a1 1 0 0 0 0-1.4l-2.4-2.4a1 1 0 0 0-1.4 0l-1.8 1.8 3.8 3.8z' },
  sword: { d: 'M20 3h1v4L10.4 17.6l1.4 1.4-1.4 1.4-2.1-2.1-3.5 3.5-1.4-1.4 3.5-3.5L4.8 14.8l1.4-1.4 1.4 1.4L18 4z' },
  shield: { d: 'M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5z' },
  wifiOff: { d: 'M2 17h3v4H2zm6-4h3v8H8zm6-4h3v12h-3zm6-4h3v16h-3zM2.4 1 23 21.6 21.6 23 1 2.4z' },
  expand: { d: 'M3 3h7v2H5v5H3zm11 0h7v7h-2V5h-5zM3 14h2v5h5v2H3zm16 0h2v7h-7v-2h5z' },
  collapse: { d: 'M8 3h2v7H3V8h5zm6 0h2v5h5v2h-7zM3 14h7v7H8v-5H3zm11 0h7v2h-5v5h-2z' },
  rotate: { d: 'M7 2h8a2 2 0 0 1 2 2v7h-2V4H7v16h4v2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm8 12h5a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2zm0 2v4h5v-4z', eo: true },
  book: { d: 'M2 4h7.5A3.5 3.5 0 0 1 12 5.1 3.5 3.5 0 0 1 14.5 4H22v16h-7.5a1.5 1.5 0 0 0-1.5 1.5h-2A1.5 1.5 0 0 0 9.5 20H2zm2 2v12h5.5c.5 0 1 .1 1.5.3V7.5A1.5 1.5 0 0 0 9.5 6zm10.5 0A1.5 1.5 0 0 0 13 7.5v10.8c.5-.2 1-.3 1.5-.3H20V6z', eo: true },
  // 규칙 모드 custom (ui/ruleset.js, ui/customRules.js): the locked option, a preset's 删除 and 粘贴代码
  lock: { d: 'M7 10V7a5 5 0 0 1 10 0v3h2v12H5V10zm2 0h6V7a3 3 0 0 0-6 0zm2 4v4h2v-4z', eo: true },
  trash: { d: 'M9 3h6v2h5v2H4V5h5zM6 9h12l-1 12H7zm3 2v8h2v-8zm4 0v8h2v-8z', eo: true },
  paste: { d: 'M9 2h6v2h3a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3zm0 4H7v14h10V6h-2v2H9zm2-2v2h2V4zm1 5 4 4h-3v4h-2v-4H8z', eo: true },
  // 观战 (spectator seats; the same eye as gameComponents.js GIcon 'eye')
  eye: { d: 'M12 5c5 0 9 4.5 10 7-1 2.5-5 7-10 7S3 14.5 2 12c1-2.5 5-7 10-7zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4z', eo: true },
  // 대기실 호출 (docs/rules/ui.md): the host's call and 暂离 — no bell or moon sprite in the event's outer bundles
  bell: { d: 'M12 2a1.5 1.5 0 0 1 1.5 1.5v.7A6.5 6.5 0 0 1 18.5 10.5V15l2 2.5V19h-17v-1.5l2-2.5v-4.5A6.5 6.5 0 0 1 10.5 4.2v-.7A1.5 1.5 0 0 1 12 2zm-2.5 18h5a2.5 2.5 0 0 1-5 0z' },
  moon: { d: 'M14.5 2.5a9.5 9.5 0 1 0 7 15.9A8 8 0 0 1 14.5 2.5z' },
};

/**
 * Inline SVG icon.
 * @param {{ name: keyof typeof ICONS, size?: string, class?: string, title?: string }} props
 */
export function Icon({ name, size, class: cls, title }) {
  const ic = /** @type {{ d: string, eo?: boolean } | undefined} */ (ICONS[name]);
  if (!ic) return null;
  return html`<svg class=${cx('icon', cls)} viewBox="0 0 24 24" width=${size || '1em'} height=${size || '1em'}
    aria-hidden=${title ? undefined : 'true'} role=${title ? 'img' : undefined} focusable="false">
    ${title ? html`<title>${title}</title>` : null}
    <path d=${ic.d} fill-rule=${ic.eo ? 'evenodd' : undefined} />
  </svg>`;
}

// ---- small primitives ------------------------------------------------------------------------

/**
 * Tiny uppercase techno label (e.g. "RHODES ISLAND // STRONGHOLD PROTOCOL").
 * @param {{ children?: unknown, class?: string, tone?: string }} props
 */
export function MicroLabel({ children, class: cls, tone }) {
  return html`<span class=${cx('micro', tone && `micro--${tone}`, cls)}>${children}</span>`;
}

/**
 * Row of chevrons (»»») with an optional flowing animation.
 * @param {{ count?: number, dir?: 'right'|'left', tone?: string, animated?: boolean, class?: string }} props
 */
export function Chevrons({ count = 3, dir = 'right', tone = 'mint', animated = true, class: cls }) {
  const n = Math.max(1, Math.min(8, count | 0));
  return html`<span class=${cx('chevrons', `chevrons--${tone}`, dir === 'left' && 'chevrons--left', animated && 'is-animated', cls)} aria-hidden="true">
    ${Array.from({ length: n }, (_, i) => html`<svg key=${i} viewBox="0 0 12 20" style=${`--i:${dir === 'left' ? n - 1 - i : i}`}><path d="M0 0h5l7 10-7 10H0l7-10z" /></svg>`)}
  </span>`;
}

// ---- Button ------------------------------------------------------------------------------------

/**
 * Button. `loading` (a request in flight): disabled and dimmed, and after a short delay a thin bar sweeps along its
 * bottom edge (css .btn__busy) — never a spinning ring or a wait cursor, which read as "this text is still loading from
 * the server" (user playtest #3 item 9); the icon stays.
 * @param {{ variant?: 'primary'|'secondary'|'danger'|'amber'|'ice'|'ghost', size?: 'sm'|'md'|'lg'|'xl',
 *   icon?: string, iconRight?: string, loading?: boolean, disabled?: boolean, block?: boolean, square?: boolean,
 *   active?: boolean, onClick?: Function, type?: string, title?: string, class?: string, children?: unknown }} props
 */
export function Button({
  variant = 'secondary', size = 'md', icon, iconRight, loading = false, disabled = false, block = false,
  square = false, active = false, onClick, type = 'button', title, class: cls, children, ...rest
}) {
  const isDisabled = disabled || loading;
  return html`<button type=${type} title=${title}
    class=${cx('btn', `btn--${variant}`, `btn--${size}`, block && 'btn--block', square && 'btn--square',
      active && 'is-active', loading && 'is-loading', cls)}
    disabled=${isDisabled} aria-busy=${loading ? 'true' : undefined} aria-pressed=${active ? 'true' : undefined}
    onClick=${(/** @type {MouseEvent} */ e) => { if (!isDisabled && onClick) onClick(e); }} ...${rest}>
    ${icon ? html`<${Icon} name=${icon} class="btn__icon" />` : null}
    ${children != null && children !== false ? html`<span class="btn__label">${children}</span>` : null}
    ${iconRight ? html`<${Icon} name=${iconRight} class="btn__icon btn__icon--right" />` : null}
    ${loading ? html`<span class="btn__busy" aria-hidden="true"></span>` : null}
  </button>`;
}

// ---- Panel -------------------------------------------------------------------------------------

/**
 * Framed panel with bracket corners, optional header (title + micro label) and actions.
 * @param {{ title?: unknown, micro?: string, tone?: string, brackets?: boolean, glow?: boolean, pad?: boolean,
 *   actions?: unknown, class?: string, children?: unknown, as?: string }} props
 */
export function Panel({ title, micro, tone = 'mint', brackets = true, glow = false, pad = true, actions, class: cls, children, ...rest }) {
  return html`<section class=${cx('panel', `panel--${tone}`, brackets && 'brackets', glow && 'panel--glow', !pad && 'panel--flush', cls)} ...${rest}>
    ${title || micro || actions ? html`<header class="panel__head">
      <div class="panel__titles">
        ${micro ? html`<${MicroLabel}>${micro}<//>` : null}
        ${title ? html`<h2 class="panel__title">${title}</h2>` : null}
      </div>
      ${actions ? html`<div class="panel__actions">${actions}</div>` : null}
    </header>` : null}
    <div class="panel__body">${children}</div>
  </section>`;
}

// ---- badges & chips ----------------------------------------------------------------------------

/**
 * Hexagon badge (prices, costs, funds). Width grows with content.
 * @param {{ value?: unknown, tone?: 'gold'|'mint'|'red'|'amber'|'ice'|'dark'|'discount'|'premium', size?: 'sm'|'md'|'lg',
 *   icon?: string, class?: string, title?: string, children?: unknown }} props
 */
export function HexBadge({ value, tone = 'gold', size = 'md', icon, class: cls, title, children }) {
  return html`<span class=${cx('hex', `hex--${tone}`, `hex--${size}`, cls)} title=${title}>
    <span class="hex__fill">
      ${icon ? html`<${Icon} name=${icon} class="hex__icon" />` : null}
      <span class="hex__value">${value ?? children}</span>
    </span>
  </span>`;
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
/** @param {number} n 1..10 @returns {string} roman numeral ('' when out of range) */
export const roman = (n) => ROMAN[n | 0] || '';

/**
 * A roman numeral drawn as text in the shop level's face (Krona One, `.roman` in css/theme.css: its plain-bar I is
 * the official roman sprites' shape; maintainer decision 2026-11-19, docs/rules/ui.md 「HUD 숫자 글꼴」). For text
 * that always shows; where an official sprite exists and the text is only its fallback, keep plain text.
 * @param {{ n: number }} props
 */
export function Roman({ n }) {
  return html`<span class="roman">${roman(n)}</span>`;
}

/**
 * Official tier chip sprite URL (a later season's own `chessLevelSprite/chess_level_icon_N` — 规程 redrew them, its
 * theme's chess_level_icon_hub; else the web manifest `shopCard/img_chess_level_N`, else the local-client
 * `ui/battle/img_chess_level_N`), or null (CSS fallback).
 * @param {number} t 1..6
 */
export function tierChipUrl(t) {
  const m = data.get('assets');
  return uiUrl(m, `chessLevelSprite/chess_level_icon_${t}`) || uiUrl(m, `shopCard/img_chess_level_${t}`) || localAsset('ui/battle', `img_chess_level_${t}`);
}

/**
 * Roman tier chip (I–VI): the official octagon sprite, or a CSS octagon in the official tier colours.
 * Golden = elite (精锐) variant (gold glow).
 * @param {{ tier: number, golden?: boolean, size?: 'sm'|'md'|'lg', class?: string }} props
 */
export function TierChip({ tier, golden = false, size = 'md', class: cls }) {
  const n = Math.max(1, Math.min(6, Number(tier) | 0 || 1));
  const src = tierChipUrl(n);
  const [bad, setBad] = useState(null);
  const img = !!src && bad !== src;
  return html`<span class=${cx('tier', `tier--${n}`, `tier--${size}`, golden && 'tier--golden', img && 'tier--img', cls)} aria-label=${t('{tier}阶', { tier: n })}>
    ${img ? html`<img src=${src} alt="" draggable=${false} onError=${() => setBad(src)} />` : roman(n)}
  </span>`;
}

/**
 * Local patch: an image's own pixel size as `--nw` / `--nh` (onLoad). The bond glyph PNGs are the client sprites'
 * tight-packed textures (~100 px) without the 128×128 rect's transparent margin, so css/hud-art.css draws them at
 * natural px × 36 / 128 units — the size Unity gives them in the 36-unit icon box.
 * @param {Event} e
 */
export function natSizeVars(e) {
  const img = /** @type {HTMLImageElement} */ (e.currentTarget);
  img.style.setProperty('--nw', String(img.naturalWidth));
  img.style.setProperty('--nh', String(img.naturalHeight));
}

/**
 * Bond disc: round glyph disc with segmented tier ring, stack count and name.
 * @param {{ name?: string, icon?: string, count?: number, layers?: number, tier?: number, maxTier?: number,
 *   active?: boolean, disabled?: boolean, layersDisabled?: boolean, size?: 'sm'|'md'|'lg', showName?: boolean,
 *   onClick?: Function, class?: string, title?: string }} props
 */
export function BondDisc({
  name = '', icon, count, layers, tier = 0, maxTier = 3, active = false, disabled = false, layersDisabled = false,
  size = 'md', showName = true, onClick, class: cls, title,
}) {
  // Remember which URL failed (a per-URL flag can't race a reset effect).
  const [badSrc, setBadSrc] = useState(/** @type {string | null} */ (null));
  const imgOk = !!icon && badSrc !== icon;
  const n = Math.max(1, Math.min(8, maxTier | 0 || 3));
  const filled = Math.max(0, Math.min(n, tier | 0));
  const R = 46;
  const C = 2 * Math.PI * R;
  const gap = n > 1 ? 5 : 0;
  const seg = C / n - gap;
  const stack = layers ?? count;
  const glyph = (name || '?').trim().charAt(0) || '?';
  const Tag = onClick ? 'button' : 'div';
  return html`<${Tag} type=${onClick ? 'button' : undefined}
      class=${cx('bond', `bond--${size}`, active && 'is-active', disabled && 'is-disabled', layersDisabled && 'is-frozen', onClick && 'is-clickable', cls)}
      onClick=${onClick} title=${title || name}>
    <span class="bond__disc">
      <svg class="bond__ring" viewBox="-50 -50 100 100" aria-hidden="true">
        ${Array.from({ length: n }, (_, i) => html`<circle key=${i} r=${R}
          class=${i < filled ? 'on' : 'off'} stroke-dasharray=${`${seg} ${C - seg}`}
          stroke-dashoffset=${-(i * C) / n - gap / 2} transform="rotate(-90)" />`)}
      </svg>
      <span class="bond__core">
        ${imgOk
          ? html`<img class="bond__icon" src=${icon} alt="" draggable=${false} onLoad=${natSizeVars /* local patch */} onError=${() => setBadSrc(icon)} />`
          : html`<span class="bond__glyph">${glyph}</span>`}
      </span>
      ${stack != null ? html`<span class="bond__count">${stack}</span>` : null}
      ${disabled ? html`<span class="bond__ban" aria-label=${t('禁用')}><${Icon} name="close" /></span>` : null}
    </span>
    ${showName && name ? html`<span class="bond__name">${name}</span>` : null}
  <//>`;
}

// ---- seven-segment display & countdown ---------------------------------------------------------

const SEG_W = 56;
const SEG_H = 100;
const SEG_T = 12;
const SEG_GAP = 2.2;
/** @param {number[][]} arr */
const pts = (arr) => arr.map(([x, y]) => `${x},${y}`).join(' ');
/** @param {number} y */
function hSeg(y) {
  const t = SEG_T / 2;
  const x1 = t + SEG_GAP;
  const x2 = SEG_W - t - SEG_GAP;
  return pts([[x1, y], [x1 + t, y - t], [x2 - t, y - t], [x2, y], [x2 - t, y + t], [x1 + t, y + t]]);
}
/** @param {number} x @param {number} y1 @param {number} y2 */
function vSeg(x, y1, y2) {
  const t = SEG_T / 2;
  return pts([[x, y1], [x + t, y1 + t], [x + t, y2 - t], [x, y2], [x - t, y2 - t], [x - t, y1 + t]]);
}
const SEG_POLYS = /** @type {Record<string, string>} */ ((() => {
  const t = SEG_T / 2;
  const mid = SEG_H / 2;
  return {
    a: hSeg(t), g: hSeg(mid), d: hSeg(SEG_H - t),
    f: vSeg(t, t + SEG_GAP, mid - SEG_GAP), e: vSeg(t, mid + SEG_GAP, SEG_H - t - SEG_GAP),
    b: vSeg(SEG_W - t, t + SEG_GAP, mid - SEG_GAP), c: vSeg(SEG_W - t, mid + SEG_GAP, SEG_H - t - SEG_GAP),
  };
})());
const SEG_ORDER = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
/** @type {Record<string, string>} */
const DIGIT_SEGS = {
  0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg',
  '-': 'g', ' ': '', _: 'd', A: 'abcefg', b: 'cdefg', C: 'adef', d: 'bcdeg', E: 'adefg', F: 'aefg', H: 'bcefg', L: 'def', P: 'abefg', o: 'cdeg', r: 'eg', U: 'bcdef',
};

/** @param {{ ch: string }} props */
function SegChar({ ch }) {
  if (ch === ':') {
    return html`<svg class="seg__char seg__char--colon" viewBox="0 0 20 100" aria-hidden="true">
      <rect class="on" x="4" y="26" width="12" height="12" /><rect class="on" x="4" y="62" width="12" height="12" /></svg>`;
  }
  const on = DIGIT_SEGS[ch] ?? '';
  return html`<svg class="seg__char" viewBox=${`-4 -2 ${SEG_W + 8} ${SEG_H + 4}`} aria-hidden="true">
    <g transform="skewX(-7) translate(6 0)">
      ${SEG_ORDER.map((s) => html`<polygon key=${s} points=${SEG_POLYS[s]} class=${on.includes(s) ? 'on' : 'off'} />`)}
    </g></svg>`;
}

/**
 * Seven-segment text (digits, '-', ':' and a few letters).
 * @param {{ text: string|number, tone?: 'mint'|'orange'|'gold'|'red'|'ice', size?: string, class?: string, flicker?: boolean }} props
 *   size = CSS height (default via --seg-h)
 */
export function SevenSeg({ text, tone = 'mint', size, class: cls, flicker = false }) {
  const s = String(text ?? '');
  return html`<span class=${cx('seg', `seg--${tone}`, flicker && 'is-flicker', cls)} style=${size ? `--seg-h:${size}` : undefined}
      role="img" aria-label=${s}>
    ${[...s].map((ch, i) => html`<${SegChar} key=${i} ch=${ch} />`)}
  </span>`;
}

/**
 * Whether a scroll box has more above / below and whether it overflows at all (scrolls), kept current on scroll and on
 * resize of the box or its children — for the official in-card scroll views (the 机变 cards, the operator card's tabs).
 * `deps` re-measure after content changes the observers cannot see (a tab switch keeps the box).
 * @param {{ current: Element|null }} ref
 * @param {unknown[]} [deps]
 * @returns {{ up: boolean, down: boolean, scroll: boolean }}
 */
export function useScrollEdges(ref, deps = []) {
  const [edges, setEdges] = useState({ up: false, down: false, scroll: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const check = () => {
      const up = el.scrollTop > 1;
      const down = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
      const scroll = el.scrollHeight > el.clientHeight + 1;
      setEdges((m) => (m.up === up && m.down === down && m.scroll === scroll ? m : { up, down, scroll }));
    };
    check();
    el.addEventListener('scroll', check, { passive: true });
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(check) : null;
    ro?.observe(el);
    for (const c of el.children) ro?.observe(c);
    return () => { el.removeEventListener('scroll', check); ro?.disconnect(); };
  }, deps);
  return edges;
}

// Shared ticker so every live countdown re-renders from one interval per period.
/** @type {Map<number, { subs: Set<() => void>, id: ReturnType<typeof setInterval> | null }>} */
const tickers = new Map(); // ms -> { subs:Set, id }
/**
 * Re-render the calling component every `ms` milliseconds (0/undefined = never) — with `shown`, only on the ticks
 * where its value differs from the one of the last render (a countdown checks 5× a second, its number moves once).
 * @param {number} ms
 * @param {(() => unknown)|null} [shown]
 */
export function useTicker(ms, shown = null) {
  const [, force] = useReducer(/** @type {(c: number, a: void) => number} */ ((c) => c + 1), 0);
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const seen = useRef(/** @type {unknown} */ (undefined));
  seen.current = shown ? shown() : undefined;
  useEffect(() => {
    if (!(ms > 0)) return undefined;
    let tk = tickers.get(ms);
    if (!tk) {
      tk = { subs: new Set(), id: null };
      tk.id = setInterval(() => { for (const fn of [.../** @type {{ subs: Set<() => void> }} */ (tk).subs]) fn(); }, ms);
      tickers.set(ms, tk);
    }
    const tick = () => { const fn = shownRef.current; if (!fn || !Object.is(fn(), seen.current)) force(); };
    tk.subs.add(tick);
    return () => {
      tk.subs.delete(tick);
      if (tk.subs.size === 0) { clearInterval(/** @type {ReturnType<typeof setInterval>} */ (tk.id)); tickers.delete(ms); }
    };
  }, [ms]);
}

/**
 * Whether a server deadline is set (servers send 0 / null for untimed phases).
 * @param {unknown} deadline
 * @returns {boolean}
 */
export const hasDeadline = (deadline) => Number.isFinite(deadline) && /** @type {number} */ (deadline) > 0;

/**
 * Seconds left until a server deadline (ceil, ≥ 0), or null when there is no deadline (null / 0).
 * @param {number|null|undefined} deadline server epoch ms
 * @returns {number|null}
 */
export function secondsLeft(deadline) {
  if (!hasDeadline(deadline)) return null;
  return Math.max(0, Math.ceil((/** @type {number} */ (deadline) - serverNow()) / 1000));
}

/**
 * Whether a countdown's cue plays: it just turned orange (client AutoChessCountDownView.SetCountDownNum plays
 * ON_ACT1AUTOCHESS_COUNTDOWN when the view goes from its normal to its emergency state, once; a view that first shows
 * already in emergency plays it too).
 * @param {boolean} wasWarn @param {boolean} warn
 */
export const warnCue = (wasWarn, warn) => !!warn && !wasWarn;

/**
 * 7-segment countdown with "COUNTDOWN" micro label and a 5-bar gauge; turns orange ≤ warnAt s.
 * Untimed (no `seconds` and no deadline — the server sends deadline 0 for every phase outside the battles of a solo
 * match, Match.soloUntimed): renders nothing at all. It used to draw a "--" placeholder with the COUNTDOWN label,
 * which reads as a timer (user playtest #4 item 3; css/screens/loadout.css keeps hiding the old placeholder).
 * @param {{ deadline?: number, seconds?: number, total?: number, warnAt?: number, label?: string,
 *   size?: 'sm'|'md'|'lg', gauge?: boolean, onExpire?: Function, onWarn?: Function, class?: string }} props
 *   deadline: server epoch ms (live); seconds: static value (overrides deadline); total: seconds for the gauge.
 *   onWarn: called once each time a live countdown turns orange (the official countdown cue, warnCue); a static one
 *   (`seconds`, the paused clock) keeps the state it had.
 */
export function Countdown({ deadline, seconds, total, warnAt = 10, label = 'COUNTDOWN', size = 'md', gauge = true, onExpire, onWarn, class: cls }) {
  const live = seconds == null && hasDeadline(deadline);
  useTicker(live ? 200 : 0, live ? () => secondsLeft(deadline) : null); // redrawn when the second changes
  const remain = seconds != null && Number.isFinite(Number(seconds)) ? Math.max(0, Math.floor(Number(seconds))) : live ? secondsLeft(deadline) : null;
  const warn = remain != null && remain <= warnAt;
  const text = remain == null ? '--' : String(Math.min(999, remain)).padStart(2, '0');
  const bars = 5;
  const lit = remain == null ? 0 : Number.isFinite(total) && /** @type {number} */ (total) > 0 ? Math.max(0, Math.min(bars, Math.ceil((remain / /** @type {number} */ (total)) * bars))) : bars;

  const warned = useRef(false);
  useEffect(() => {
    if (!live) return;
    const cue = warnCue(warned.current, warn);
    warned.current = warn;
    if (cue && onWarn) onWarn();
  });

  const expiredFor = useRef(/** @type {number | null | undefined} */ (null));
  useEffect(() => {
    if (!onExpire || !live) return;
    if (remain === 0 && expiredFor.current !== deadline) {
      expiredFor.current = deadline;
      onExpire();
    }
  });

  // untimed phase: no timer on screen (hooks above run unconditionally, so the component may toggle freely)
  if (remain == null) return null;
  return html`<div class=${cx('countdown', `countdown--${size}`, warn && 'is-warn', cls)} role="timer" aria-label=${remain == null ? t('无倒计时') : t('剩余{remain}秒', { remain })}>
    <div class="countdown__main">
      <${SevenSeg} text=${text} tone=${warn ? 'orange' : 'mint'} flicker=${warn && remain > 0} />
      ${label ? html`<span class="countdown__label">${label}</span>` : null}
    </div>
    ${gauge ? html`<div class="countdown__gauge" aria-hidden="true">
      ${Array.from({ length: bars }, (_, i) => html`<i key=${i} class=${bars - i <= lit ? 'on' : ''}></i>`)}
    </div>` : null}
  </div>`;
}

// ---- Modal & dialogs ---------------------------------------------------------------------------

/** @type {object[]} */
const modalStack = []; // open modals, topmost last: only the topmost handles keyboard focus / Escape

/**
 * Modal dialog (declarative). Esc / backdrop click call onClose.
 * @param {{ open: boolean, title?: unknown, hideTitle?: boolean, micro?: string, tone?: string, onClose?: Function, actions?: unknown,
 *   width?: string, closeOnBackdrop?: boolean, class?: string, veilClass?: string, children?: unknown }} props
 */
export function Modal({ open, title, hideTitle = false, micro, tone = 'mint', onClose, actions, width, closeOnBackdrop = true, class: cls, veilClass, children }) {
  const boxRef = useRef(/** @type {HTMLElement | null} */ (null));
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useLayoutEffect(() => {
    if (!open) return undefined;
    const token = {};
    modalStack.push(token);
    const prevFocus = /** @type {HTMLElement | null} */ (typeof document !== 'undefined' ? document.activeElement : null);
    const box = /** @type {HTMLElement} */ (boxRef.current);
    // The independent guide can open above SettingsModal (its z-index is higher than --z-modal).
    const topmost = () => modalStack[modalStack.length - 1] === token && !document.querySelector('.guide');
    const available = (/** @type {HTMLElement} */ el) => !el.matches(':disabled') && !el.closest('[inert]') && el.getClientRects().length > 0
      && getComputedStyle(el).visibility !== 'hidden';
    const tabbable = () => [...box.querySelectorAll(/** @type {'button'} */ ('button, [href], input, select, textarea, [tabindex], summary'))]
      .filter((el) => el.tabIndex >= 0 && available(el));
    const focusFirst = () => (tabbable()[0] || box).focus();
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      if (!topmost()) return;
      if (e.key === 'Escape' && closeRef.current) {
        e.stopPropagation();
        closeRef.current();
      } else if (e.key === 'Tab') {
        const els = tabbable();
        const first = els[0] || box, last = els[els.length - 1] || box;
        if (!els.includes(/** @type {HTMLButtonElement} */ (document.activeElement)) || document.activeElement === (e.shiftKey ? first : last)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
      }
    };
    const onFocus = (/** @type {FocusEvent} */ e) => {
      if (topmost() && !box.contains(/** @type {Node | null} */ (e.target))) focusFirst();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('focusin', onFocus);
    const autofocus = box.querySelector(/** @type {'button'} */ ('[data-autofocus]'));
    if (topmost()) {
      if (autofocus && available(autofocus)) autofocus.focus();
      else focusFirst();
    }
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('focusin', onFocus);
      const i = modalStack.indexOf(token);
      if (i >= 0) modalStack.splice(i, 1);
      prevFocus?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  return html`<div class=${cx('modal', veilClass)} role="presentation"
      onMouseDown=${(/** @type {MouseEvent} */ e) => { if (closeOnBackdrop && e.target === e.currentTarget && onClose) onClose(); }}>
    <div ref=${boxRef} class=${cx('modal__box', 'brackets', `modal__box--${tone}`, cls)} role="dialog" aria-modal="true" tabindex="-1"
         style=${width ? `width:${width}` : undefined}>
      <div class="modal__stripe" aria-hidden="true"></div>
      ${title || micro ? html`<header class="modal__head">
        ${micro ? html`<${MicroLabel}>${micro}<//>` : null}
        ${title ? html`<h2 class=${cx('modal__title', hideTitle && 'sr-only')}>${title}</h2>` : null}
      </header>` : null}
      <div class="modal__body">${children}</div>
      ${actions ? html`<footer class="modal__actions">${actions}</footer>` : null}
    </div>
  </div>`;
}

/**
 * @typedef {{ title?: string, text?: unknown, okText?: string, cancelText?: string, tone?: string, danger?: boolean, micro?: string }} DialogOpts
 * @typedef {{ id: number, kind: string, opts: DialogOpts, resolve: (v: boolean) => void }} QueuedDialog
 */
let dialogSeq = 0;
/** @type {QueuedDialog[]} */
let dialogs = [];
/** @type {Set<() => void>} */
const dialogListeners = new Set();
const emitDialogs = () => { for (const fn of [...dialogListeners]) fn(); };

/** @param {DialogOpts | null | undefined} opts @param {'confirm' | 'alert'} kind @returns {Promise<boolean>} */
function openDialog(opts, kind) {
  return new Promise((resolve) => {
    dialogs = [...dialogs, { id: ++dialogSeq, kind, opts: opts || {}, resolve }];
    emitDialogs();
  });
}
/** @param {number} id @param {boolean} result */
function closeDialog(id, result) {
  const d = dialogs.find((x) => x.id === id);
  if (!d) return;
  dialogs = dialogs.filter((x) => x.id !== id);
  emitDialogs();
  try { d.resolve(result); } catch { /* ignore */ }
}

/**
 * Imperative confirm dialog (requires <UiHosts/> or <DialogHost/> mounted).
 * @param {{ title?: string, text?: unknown, okText?: string, cancelText?: string, tone?: string, danger?: boolean, micro?: string }} opts
 * @returns {Promise<boolean>}
 */
export const confirmDialog = (opts) => openDialog(opts, 'confirm');
/**
 * Imperative alert dialog.
 * @param {{ title?: string, text?: unknown, okText?: string, tone?: string, micro?: string }} opts
 * @returns {Promise<true>}
 */
export const alertDialog = (opts) => /** @type {Promise<true>} */ (openDialog(opts, 'alert'));

/**
 * Dismiss every queued imperative dialog (confirm → false, alert → true) — e.g. the server session was reset and the
 * screen they belonged to is gone.
 */
export function closeAllDialogs() {
  const all = dialogs;
  if (!all.length) return;
  dialogs = [];
  emitDialogs();
  for (const d of all) { try { d.resolve(d.kind !== 'confirm'); } catch { /* ignore */ } }
}

/** Renders queued imperative dialogs (one at a time). */
export function DialogHost() {
  const [, force] = useReducer(/** @type {(c: number, a: void) => number} */ ((c) => c + 1), 0);
  useEffect(() => {
    dialogListeners.add(force);
    return () => dialogListeners.delete(force);
  }, []);
  const d = dialogs[0];
  if (!d) return null;
  const { title = t('确认'), text, okText = t('确认'), cancelText = t('取消'), tone, danger, micro = 'CONFIRMATION' } = d.opts;
  const isConfirm = d.kind === 'confirm';
  // Enter confirms unless a specific button has focus (then the native click decides).
  const onKey = (/** @type {KeyboardEvent & { target: HTMLElement | null }} */ e) => {
    if (e.key === 'Enter' && e.target?.tagName !== 'BUTTON') { e.preventDefault(); closeDialog(d.id, true); }
  };
  return html`<div onKeyDown=${onKey}>
    <${Modal} key=${d.id} open=${true} title=${title} micro=${micro} tone=${tone || (danger ? 'red' : 'mint')}
      onClose=${() => closeDialog(d.id, isConfirm ? false : true)}
      actions=${html`
        ${isConfirm ? html`<${Button} variant="secondary" onClick=${() => closeDialog(d.id, false)}>${cancelText}<//>` : null}
        <${Button} variant=${danger ? 'danger' : 'primary'} icon="check" data-autofocus onClick=${() => closeDialog(d.id, true)}>${okText}<//>`}>
      ${typeof text === 'string' ? html`<p class="modal__text">${text}</p>` : text}
    <//>
  </div>`;
}

// ---- Tooltip -----------------------------------------------------------------------------------

/** @typedef {{ id: number, content: unknown, rect: DOMRect, placement: string, cls?: string }} TipState */
/** @type {TipState | null} */
let tipState = null; // { id, content, rect, placement, cls }
let tipSeq = 0;
/** @type {Set<() => void>} */
const tipListeners = new Set();
/** @param {TipState | null} s */
const setTip = (s) => { tipState = s; for (const fn of [...tipListeners]) fn(); };

const TOUCH_TIP_MS = 450;

/**
 * Hover/focus tooltip around its children. Content renders in <TooltipLayer/> (fixed, viewport-clamped).
 * `tipClass`: a class of the tooltip's box (a wider one).
 * @param {{ text: unknown, placement?: 'top'|'bottom', delay?: number, block?: boolean, class?: string, tipClass?: string, children?: unknown }} props
 */
export function Tooltip({ text, placement = 'top', delay = 120, block = false, class: cls, tipClass, children }) {
  const ref = useRef(/** @type {HTMLElement | null} */ (null));
  const idRef = useRef(0);
  const timer = useRef(/** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined)); // a timer handle (clearTimeout(undefined) is a no-op)
  const textRef = useRef(text);
  const pressed = useRef(false); // pointer pressed inside: the focus that follows is not a keyboard focus
  textRef.current = text;
  if (!idRef.current) idRef.current = ++tipSeq;
  const show = () => {
    clearTimeout(timer.current);
    if (textRef.current == null || textRef.current === '') return;
    timer.current = setTimeout(() => {
      const el = ref.current;
      const content = textRef.current; // the text of the render current when the delay ends (a click may change it)
      if (!el || !el.isConnected || content == null || content === '') return;
      setTip({ id: idRef.current, content, rect: el.getBoundingClientRect(), placement, cls: tipClass });
    }, delay);
  };
  const hide = () => {
    clearTimeout(timer.current);
    if (tipState?.id === idRef.current) setTip(null);
  };
  // A click hides the tooltip until the pointer leaves: the focus it gives the button must not bring it back
  // (with the text of the click's closure) over whatever the click opened. Keyboard focus still shows it.
  // Touch: a tap never shows it (the compatibility mouseenter that follows a tap is ignored); a long press
  // (≥ 450 ms) does, and it goes away shortly after the finger lifts.
  const touchAt = useRef(0);
  const longTimer = useRef(/** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined)); // a timer handle (clearTimeout(undefined) is a no-op)
  const onPointerDown = (/** @type {PointerEvent} */ e) => {
    pressed.current = true;
    hide();
    clearTimeout(longTimer.current);
    if (e && e.pointerType && e.pointerType !== 'mouse') {
      touchAt.current = Date.now();
      longTimer.current = setTimeout(() => { pressed.current = false; show(); }, TOUCH_TIP_MS);
    }
  };
  const onPointerEnd = (/** @type {PointerEvent} */ e) => {
    if (!e || e.pointerType === 'mouse') return;
    touchAt.current = Date.now();
    clearTimeout(longTimer.current);
    if (tipState?.id === idRef.current) { clearTimeout(timer.current); timer.current = setTimeout(hide, 1600); }
  };
  const onMouseEnter = () => { if (Date.now() - touchAt.current > 900) show(); };
  const onFocusIn = () => { if (!pressed.current && Date.now() - touchAt.current > 900) show(); };
  const onLeave = () => { pressed.current = false; if (Date.now() - touchAt.current > 900) hide(); };
  useEffect(() => () => { clearTimeout(longTimer.current); hide(); }, []);
  // Keep the visible tooltip's content fresh when `text` changes (and hide it when text goes away).
  useEffect(() => {
    if (tipState?.id !== idRef.current) return;
    if (text == null || text === '') setTip(null);
    else setTip({ ...tipState, content: text });
  }, [text]);
  return html`<span ref=${ref} class=${cx('tt-anchor', block && 'tt-anchor--block', cls)}
      onMouseEnter=${onMouseEnter} onMouseLeave=${onLeave} onFocusIn=${onFocusIn} onFocusOut=${onLeave} onPointerDown=${onPointerDown}
      onPointerUp=${onPointerEnd} onPointerCancel=${onPointerEnd} onContextMenu=${(/** @type {Event} */ e) => { if (Date.now() - touchAt.current < 900) e.preventDefault(); }}>
    ${children}
  </span>`;
}

/**
 * Where a tooltip box goes: over its anchor (or under it: `placement`), else on the other side of it, else beside it
 * where the screen has more room; always inside the screen.
 * @param {{ left: number, right: number, top: number, bottom: number, width: number, height: number }} r the anchor
 * @param {{ width: number, height: number }} b the box
 * @param {{ width: number, height: number }} view the screen
 * @param {string} placement 'top' | 'bottom'
 * @returns {{ top: number, left: number, place: 'top'|'bottom'|'side' }}
 */
export function tipPosition(r, b, view, placement) {
  const m = 8;
  const inside = (/** @type {number} */ v, /** @type {number} */ size, /** @type {number} */ room) => Math.round(Math.max(m, Math.min(room - size - m, v)));
  const over = r.top - b.height - m;
  const under = r.bottom + m;
  const fits = { top: over >= m, bottom: under + b.height <= view.height - m };
  const [first, second] = /** @type {Array<'top'|'bottom'>} */ (placement === 'bottom' ? ['bottom', 'top'] : ['top', 'bottom']);
  const place = fits[first] ? first : fits[second] ? second : 'side';
  if (place !== 'side') return { top: Math.round(place === 'top' ? over : under), left: inside(r.left + r.width / 2 - b.width / 2, b.width, view.width), place };
  const beside = r.left > view.width - r.right ? r.left - b.width - m : r.right + m;
  return { top: inside(r.top + r.height / 2 - b.height / 2, b.height, view.height), left: inside(beside, b.width, view.width), place };
}

/** Renders the active tooltip. Mount once (UiHosts does). */
export function TooltipLayer() {
  const [, force] = useReducer(/** @type {(c: number, a: void) => number} */ ((c) => c + 1), 0);
  const boxRef = useRef(/** @type {HTMLElement | null} */ (null));
  const [pos, setPos] = useState(/** @type {{ top: number, left: number, place: string, id: number } | null} */ (null));
  useEffect(() => {
    tipListeners.add(force);
    return () => tipListeners.delete(force);
  }, []);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!tipState || !el) { if (pos) setPos(null); return; }
    const next = { ...tipPosition(tipState.rect, el.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }, tipState.placement), id: tipState.id };
    if (!pos || pos.top !== next.top || pos.left !== next.left || pos.id !== next.id || pos.place !== next.place) setPos(next);
  });
  if (!tipState) return null;
  const ready = pos && pos.id === tipState.id;
  return html`<div ref=${boxRef} class=${cx('tooltip', tipState.cls, ready && 'is-shown', ready && `tooltip--${pos.place}`)} role="tooltip"
    style=${ready ? `top:${pos.top}px;left:${pos.left}px` : 'top:-9999px;left:-9999px'}>${tipState.content}</div>`;
}

// ---- Dropdown ----------------------------------------------------------------------------------

/**
 * One choice of a Dropdown: `icon` draws the picture before the label (a function: each place that shows it gets its own
 * vnode), `n` a count after it, `off` an item that cannot be chosen, `lang` / `title` the label's language and tooltip.
 * @typedef {{ value: string, label: string, icon?: () => unknown, n?: number | null, off?: boolean, lang?: string, title?: string }} DropdownItem
 * A Dropdown entry: an item or a group heading (`{ group }`).
 * @typedef {DropdownItem | { group: string }} DropdownEntry
 */

/** @param {DropdownEntry} x @returns {x is DropdownItem} */
const isDropdownItem = (x) => !('group' in x);
let dropdownSeq = 0;

/**
 * The shared select (maintainer decision 2026-12-18): a native <option> cannot hold a picture, so the list is drawn here.
 * The button shows the chosen item (its picture and label, after the optional key `label`); it is at least as wide as the
 * widest item (an invisible copy of every item sizes it, as a native select sizes itself), and the open list is exactly
 * the button's width — where the button is squeezed narrower, the list's labels end in an ellipsis instead. The list
 * opens on <body> (a dialog's overflow does not clip it, its transform does not move it), below the button or, when
 * that does not fit and above has more room, above it; at most 6.4rem tall, scrolled so the chosen item is centred.
 * Keys: ↑ / ↓ / Home / End move, Enter / Space choose, Esc closes (before the dialog's Esc), Tab closes; a press
 * outside, a scroll outside the list and a resize close it. Touch screens: items --tap-min tall, the button keeps its
 * size with an invisible --tap-min hit area (css/devices.css). `size` 'sm' = the compact cell of a list row (no
 * border; `off` marks a value that is not the default). `set` (default: a non-empty value) draws the chosen-filter
 * border. `listClass` marks the open list (it is on <body>, so a screen's own rules cannot reach it otherwise). Other
 * `data-*` props go on the button, with `data-value`.
 * @param {{ items: DropdownEntry[], value: string, onChange?: (value: string) => void, label?: unknown, ariaLabel?: string,
 *   size?: 'md'|'sm', set?: boolean, off?: boolean, disabled?: boolean, title?: string, class?: string, listClass?: string,
 *   [data: `data-${string}`]: unknown }} props
 */
export function Dropdown({ items, value, onChange, label, ariaLabel, size = 'md', set, off = false, disabled = false, title, class: cls, listClass, ...rest }) {
  const btnRef = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const listRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const idRef = useRef('');
  if (!idRef.current) idRef.current = `dd${++dropdownSeq}`;
  const id = idRef.current;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState(/** @type {{ left: number, top: number, width: number, maxHeight: number, up: boolean } | null} */ (null));
  const opts = items.filter(isDropdownItem);
  const hasIcons = opts.some((o) => o.icon);
  const cur = opts.find((o) => o.value === value) || opts[0];
  const curIdx = cur ? opts.indexOf(cur) : -1;
  const isSet = set ?? !!value;
  const close = () => { setOpen(false); setPos(null); };
  const show = () => { if (disabled || !opts.length) return; setActive(curIdx); setOpen(true); };
  /** @param {DropdownItem | undefined} o */
  const choose = (o) => {
    if (!o || o.off) return;
    close();
    if (o.value !== value) onChange?.(o.value);
  };
  /** @param {number} from @param {number} step @returns {number} the next item that can be chosen, or `from` */
  const step = (from, step) => {
    for (let i = from + step; i >= 0 && i < opts.length; i += step) if (!opts[i].off) return i;
    return from;
  };
  const onKey = (/** @type {KeyboardEvent} */ e) => {
    const k = e.key;
    if (!open) {
      if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Enter' || k === ' ') { e.preventDefault(); show(); }
      return;
    }
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (k === 'Tab') close();
    else if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); setActive((a) => step(a, k === 'ArrowDown' ? 1 : -1)); }
    else if (k === 'Home' || k === 'End') { e.preventDefault(); setActive(k === 'Home' ? step(-1, 1) : step(opts.length, -1)); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); choose(opts[active]); }
  };
  useEffect(() => { if (disabled && open) close(); }, [disabled, open]);
  // place the list once it is drawn (off screen first): below or above the button, its width
  useLayoutEffect(() => {
    if (!open || pos) return;
    const btn = btnRef.current, list = listRef.current;
    if (!btn || !list) return;
    const r = btn.getBoundingClientRect(), gap = 4, edge = 8;
    const cap = remPx() * 6.4;
    const below = Math.min(cap, window.innerHeight - r.bottom - gap - edge), above = Math.min(cap, r.top - gap - edge);
    const want = list.scrollHeight;
    const up = !(want <= below || below >= above);
    const maxHeight = Math.max(0, up ? above : below);
    const width = Math.round(r.width);
    const left = Math.max(edge, Math.min(r.left, window.innerWidth - edge - width));
    const top = up ? r.top - gap - Math.min(want, maxHeight) : r.bottom + gap;
    setPos({ left: Math.round(left), top: Math.round(top), width, maxHeight: Math.floor(maxHeight), up });
  });
  // centre the chosen item once placed; keep the keyboard's item in view
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!open || !pos || !list) return;
    const sel = /** @type {HTMLElement | null} */ (list.querySelector('.dd-opt.is-sel'));
    if (sel) list.scrollTop = sel.offsetTop - (list.clientHeight - sel.offsetHeight) / 2;
  }, [open, !!pos]);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!open || !pos || !list || active < 0) return;
    const el = /** @type {HTMLElement | null} */ (list.querySelector(`#${id}-${active}`));
    if (!el) return;
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop;
    else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
  }, [active]);
  useEffect(() => {
    if (!open) return undefined;
    const inside = (/** @type {EventTarget | null} */ t) => t instanceof Node && (!!btnRef.current?.contains(t) || !!listRef.current?.contains(t));
    const onDown = (/** @type {PointerEvent} */ e) => { if (!inside(e.target)) close(); };
    const onScroll = (/** @type {Event} */ e) => { if (!(e.target instanceof Node && listRef.current?.contains(e.target))) close(); };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);
  const pic = (/** @type {DropdownItem} */ o) => (o.icon ? o.icon() : hasIcons ? html`<span class="dd__i"></span>` : null);
  let n = -1;
  const list = open && typeof document !== 'undefined' ? createPortal(html`<div ref=${listRef} id=${id} role="listbox" aria-label=${ariaLabel}
      class=${cx('dd-list', `dd-list--${size}`, pos?.up && 'is-up', listClass)} onMouseDown=${(/** @type {MouseEvent} */ e) => e.preventDefault()}
      style=${pos ? `left:${pos.left}px;top:${pos.top}px;width:${pos.width}px;max-height:${pos.maxHeight}px` : 'left:-9999px;top:-9999px;visibility:hidden'}>
    ${items.map((x, k) => {
      if (!isDropdownItem(x)) return html`<div key=${`g${k}`} class="dd-list__grp" role="presentation">${x.group}</div>`;
      const i = ++n;
      const sel = x.value === cur?.value;
      return html`<div key=${x.value} id=${`${id}-${i}`} role="option" aria-selected=${sel ? 'true' : 'false'} aria-disabled=${x.off ? 'true' : undefined}
          data-value=${x.value} lang=${x.lang} title=${x.title} class=${cx('dd-opt', sel && 'is-sel', x.off && 'is-off', i === active && 'is-active')}
          onClick=${() => choose(x)} onMouseEnter=${() => { if (!x.off) setActive(i); }}>
        ${pic(x)}<span class="dd-opt__l">${x.label}</span>
        ${x.n != null ? html`<span class="dd-opt__n num">${x.n}</span>` : null}
        <${Icon} name="check" class="dd-opt__ck" />
      </div>`;
    })}
  </div>`, document.body) : null;
  return html`<span class=${cx('dd', `dd--${size}`, open && 'is-open', isSet && 'is-set', off && 'is-off', cls)}>
    <button ref=${btnRef} type="button" class="dd__btn" disabled=${disabled} title=${title} aria-label=${ariaLabel}
        aria-haspopup="listbox" aria-expanded=${open ? 'true' : 'false'} aria-controls=${open ? id : undefined}
        aria-activedescendant=${open && active >= 0 ? `${id}-${active}` : undefined} data-value=${value} ...${rest}
        onClick=${() => (open ? close() : show())} onKeyDown=${onKey}>
      ${label != null ? html`<span class="dd__k">${label}</span>` : null}
      <span class="dd__stack">
        <span class="dd__v" lang=${cur?.lang}>${cur?.icon ? cur.icon() : null}<span class="dd__l">${cur?.label}</span></span>
        ${opts.map((o) => html`<span key=${o.value} class="dd__g" lang=${o.lang} aria-hidden="true">${hasIcons ? html`<span class="dd__i"></span>` : null}<span>${o.label}</span>${o.n != null ? html`<span class="dd-opt__n num">${o.n}</span>` : null}<span class="dd-opt__ck"></span></span>`)}
      </span>
    </button>
    ${list}
  </span>`;
}

// ---- ProgressBar, Tabs, Spinner ----------------------------------------------------------------

/**
 * Progress bar.
 * @param {{ value: number, max?: number, tone?: 'mint'|'gold'|'amber'|'orange'|'red'|'ice', segments?: number,
 *   label?: unknown, showValue?: boolean, size?: 'sm'|'md'|'lg', class?: string }} props
 */
export function ProgressBar({ value, max = 100, tone = 'mint', segments = 0, label, showValue = false, size = 'md', class: cls }) {
  const m = Number.isFinite(max) && max > 0 ? max : 100;
  const v = Number.isFinite(value) ? Math.max(0, Math.min(m, value)) : 0;
  const pct = (v / m) * 100;
  return html`<div class=${cx('pbar', `pbar--${tone}`, `pbar--${size}`, cls)}>
    ${label != null || showValue ? html`<div class="pbar__meta">
      <span class="pbar__label">${label}</span>
      ${showValue ? html`<span class="pbar__value">${Math.round(v)}<small>/${Math.round(m)}</small></span>` : null}
    </div>` : null}
    <div class="pbar__track" role="progressbar" aria-valuemin="0" aria-valuemax=${m} aria-valuenow=${v}
         style=${segments > 1 ? `--segs:${segments}` : undefined}>
      <div class="pbar__fill" style=${`width:${pct}%`}></div>
      ${segments > 1 ? html`<div class="pbar__segs"></div>` : null}
    </div>
  </div>`;
}

/**
 * Tabs (controlled).
 * @param {{ items: {id: string, label: unknown, badge?: unknown, disabled?: boolean}[], value: string,
 *   onChange: (id: string) => void, size?: 'sm'|'md', class?: string }} props
 */
export function Tabs({ items = [], value, onChange, size = 'md', class: cls }) {
  const onKey = (/** @type {KeyboardEvent} */ e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const enabled = items.filter((i) => !i.disabled);
    const idx = enabled.findIndex((i) => i.id === value);
    if (idx < 0 || enabled.length === 0) return;
    const next = enabled[(idx + (e.key === 'ArrowRight' ? 1 : enabled.length - 1)) % enabled.length];
    onChange?.(next.id);
    e.preventDefault();
  };
  return html`<div class=${cx('tabs', `tabs--${size}`, cls)} role="tablist" onKeyDown=${onKey}>
    ${items.map((it) => html`<button key=${it.id} type="button" role="tab" aria-selected=${it.id === value ? 'true' : 'false'}
        tabIndex=${it.id === value ? 0 : -1} disabled=${it.disabled} data-tab=${it.id}
        class=${cx('tabs__tab', it.id === value && 'is-active')} onClick=${() => !it.disabled && onChange?.(it.id)}>
      <span>${it.label}</span>
      ${it.badge != null ? html`<span class="tabs__badge">${it.badge}</span>` : null}
    </button>`)}
  </div>`;
}

/**
 * Loading spinner (rotating hexagon).
 * @param {{ size?: 'sm'|'md'|'lg', label?: unknown, tone?: string, class?: string }} props
 */
export function Spinner({ size = 'md', label, tone = 'mint', class: cls }) {
  return html`<span class=${cx('spinner', `spinner--${size}`, `spinner--${tone}`, cls)} role="status">
    <svg viewBox="0 0 50 50" aria-hidden="true">
      <polygon class="spinner__track" points="25,3 44,14 44,36 25,47 6,36 6,14" />
      <polygon class="spinner__arc" points="25,3 44,14 44,36 25,47 6,36 6,14" />
    </svg>
    ${label ? html`<span class="spinner__label">${label}</span>` : html`<span class="sr-only">${t('加载中')}</span>`}
  </span>`;
}

// ---- Avatar frame ------------------------------------------------------------------------------

/**
 * The seat colours (hue of --seat-hue): the four of a co-op room, then four more for the 8-player mode's seats 5–8
 * (rose, lime, blue, vermilion — apart from the first four and from each other) [추정: the official game has 4 seats].
 */
export const SEAT_HUES = Object.freeze([162, 196, 38, 280, 340, 96, 222, 12]);
/** The hue of a seat (wraps past the last). @param {number} seat */
export const seatHue = (seat) => SEAT_HUES[(((seat | 0) % SEAT_HUES.length) + SEAT_HUES.length) % SEAT_HUES.length];
/**
 * Square avatar frame with bracket corners. Falls back to a glyph (first letter / robot).
 * `mark` (local patch): content shown instead of the first letter (ui/faction.js FactionGlyph), when not null.
 * @param {{ name?: string, src?: string, size?: 'sm'|'md'|'lg'|'xl', seat?: number, host?: boolean, bot?: boolean,
 *   self?: boolean, ready?: boolean, offline?: boolean, dead?: boolean, empty?: boolean, mark?: unknown, class?: string }} props
 */
export function AvatarFrame({ name = '', src, size = 'md', seat = 0, host, bot, self, ready, offline, dead, empty, mark = null, class: cls }) {
  const [badSrc, setBadSrc] = useState(/** @type {string | null | undefined} */ (null));
  const imgOk = !!src && badSrc !== src;
  const hue = seatHue(seat);
  const glyph = [...(name || '').trim()][0] || '?';
  return html`<div class=${cx('avatar', `avatar--${size}`, 'brackets', host && 'is-host', bot && 'is-bot', self && 'is-self',
      ready && 'is-ready', offline && 'is-offline', dead && 'is-dead', empty && 'is-empty', cls)} style=${`--seat-hue:${hue}`}>
    <div class="avatar__img">
      ${empty ? html`<${Icon} name="plus" class="avatar__empty" />`
        : imgOk ? html`<img src=${src} alt="" draggable=${false} onError=${() => setBadSrc(src)} />`
        : bot ? html`<${Icon} name="robot" class="avatar__bot" />`
        : mark || html`<span class="avatar__glyph">${glyph}</span>`}
    </div>
    ${host ? html`<span class="avatar__badge avatar__badge--host" title=${t('创建者')}><${Icon} name="crown" /></span>` : null}
    ${self ? html`<span class="avatar__badge avatar__badge--self" title=${t('你')}><${Icon} name="user" /></span>` : null}
    ${bot && !empty ? html`<span class="avatar__tag">AI</span>` : null}
  </div>`;
}

// ---- PhaseBanner -------------------------------------------------------------------------------

/**
 * Chevron phase banner (full-width strip that wipes in horizontally).
 * @param {{ title: unknown, sub?: unknown, micro?: string, tone?: 'mint'|'orange'|'red'|'gold'|'ice', mode?: 'overlay'|'inline',
 *   duration?: number, onDone?: Function, class?: string }} props
 *   mode 'overlay' = fixed over the screen; duration (ms) > 0 auto-hides then calls onDone. Re-key to replay.
 */
export function PhaseBanner({ title, sub, micro, tone = 'mint', mode = 'inline', duration = 0, onDone, class: cls }) {
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!(duration > 0)) return undefined;
    const t1 = setTimeout(() => setLeaving(true), duration);
    const t2 = setTimeout(() => { setGone(true); onDone?.(); }, duration + 260);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [duration]);
  if (gone) return null;
  return html`<div class=${cx('pbanner', `pbanner--${tone}`, `pbanner--${mode}`, leaving && 'is-leaving', cls)} role="status" aria-live="polite">
    <div class="pbanner__band">
      <${Chevrons} count=${4} tone=${tone} class="pbanner__chev pbanner__chev--l" />
      <div class="pbanner__text">
        ${micro ? html`<span class="pbanner__micro">${micro}</span>` : null}
        <span class="pbanner__title">${title}</span>
        ${sub ? html`<span class="pbanner__sub">${sub}</span>` : null}
      </div>
      <${Chevrons} count=${4} tone=${tone} dir="left" class="pbanner__chev pbanner__chev--r" />
    </div>
  </div>`;
}

/**
 * The plain result box (GitHub #235, PR #112 by @Convey123): a centred framed plate — tone-coloured frame and corner
 * ticks, chevrons either side of the title — that opens, holds `duration` ms and closes by itself. Since 2026-10-08 the
 * stand-in of the official round_result_dialog banner (ui/phaseArt.js BattleEndBanner) on a client without its local
 * art; ui/gameLogic/phases.js roundResultBox picks the words, screens/game.js announceBattleEnd the moment.
 * `pointer-events: none`: it never takes a click.
 * @param {{ title: unknown, sub?: unknown, micro?: string, tone?: 'mint'|'orange'|'red', duration?: number, onDone?: Function }} props
 *   duration (ms) > 0 auto-hides then calls onDone. Re-key to replay.
 */
export function ResultDialog({ title, sub, micro, tone = 'mint', duration = 2800, onDone }) {
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!(duration > 0)) return undefined;
    const t1 = setTimeout(() => setLeaving(true), duration);
    const t2 = setTimeout(() => { setGone(true); onDone?.(); }, duration + 300);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [duration]);
  if (gone) return null;
  return html`<div class=${cx('rdialog', `rdialog--${tone}`, leaving && 'is-leaving')} role="status" aria-live="polite">
    <div class="rdialog__box">
      <span class="rdialog__tick rdialog__tick--tl"></span><span class="rdialog__tick rdialog__tick--tr"></span>
      <span class="rdialog__tick rdialog__tick--bl"></span><span class="rdialog__tick rdialog__tick--br"></span>
      ${micro ? html`<span class="rdialog__micro">${micro}</span>` : null}
      <div class="rdialog__row">
        <${Chevrons} count=${3} tone=${tone} class="rdialog__chev" />
        <span class="rdialog__title">${title}</span>
        <${Chevrons} count=${3} tone=${tone} dir="left" class="rdialog__chev" />
      </div>
      ${sub ? html`<span class="rdialog__sub">${sub}</span>` : null}
    </div>
  </div>`;
}

// ---- domain helpers ----------------------------------------------------------------------------

/** Stable 4-digit "博士 #1234" tag for a player id (shared/doctorNo.js: the server's public room list names hosts by it). */
export { doctorNo };

/**
 * Latency pill ("58ms"), coloured by research 06 §3.4 tiers (<60 mint, <200 amber, else red).
 * @param {{ ms?: number|null, online?: boolean, class?: string }} props
 */
export function PingPill({ ms, online = true, class: cls }) {
  const ok = online && Number.isFinite(ms);
  const tier = !ok ? 'off' : /** @type {number} */ (ms) < 60 ? 'low' : /** @type {number} */ (ms) < 200 ? 'medium' : 'high';
  return html`<span class=${cx('ping', `ping--${tier}`, cls)} title=${ok ? t('当前延迟 {ms}ms', { ms }) : t('未连接')}>
    <${Icon} name=${ok ? 'signal' : 'wifiOff'} class="ping__icon" />
    <span class="ping__value">${ok ? Math.min(9999, Math.round(/** @type {number} */ (ms))) : '--'}</span><span class="ping__unit">ms</span>
  </span>`;
}

/** Players online on the server (pong `n`, server/net.js onlineCount): nothing until the first count arrives. @param {{ n?: number | null, class?: string }} props */
export function OnlinePill({ n, class: cls }) {
  if (!Number.isInteger(n) || /** @type {number} */ (n) < 0) return null;
  return html`<span class=${cx('ping', 'ping--online', cls)} title=${t('当前在线博士 {n} 名', { n })}>
    <${Icon} name="users" class="ping__icon" />
    <span class="ping__value">${Math.min(99999, /** @type {number} */ (n))}</span><span class="ping__unit">${t('在线')}</span>
  </span>`;
}

/**
 * Official difficulty glyph (data/assets.json `ui['modeIcon/mode_<difficulty>_icon']`: rook, rook +
 * swords, castle + swords, castle + warning) — the SVG rook while assets are missing or fail to load.
 * Rendered with class "icon" so it sizes like an <Icon/>. `tint`: its shape in the text colour, not its own.
 * @param {{ difficulty: string, class?: string, tint?: boolean }} props
 */
export function DifficultyIcon({ difficulty, class: cls, tint = false }) {
  useData('assets');
  const [badSrc, setBadSrc] = useState(/** @type {string | null} */ (null));
  const ui = /** @type {Record<string, string>} */ (DIFFICULTY_NAMES)[difficulty] ? data.get('assets')?.ui : null;
  const src = ui && typeof ui === 'object' ? ui[`modeIcon/mode_${String(difficulty).toLowerCase()}_icon`] : null;
  if (typeof src === 'string' && src && badSrc !== src) {
    return html`<img class=${cx('icon', 'dicon', tint && 'is-tint', cls)} style=${tint ? `--di:url("${src}")` : null} src=${src} alt="" draggable=${false} onError=${() => setBadSrc(src)} />`;
  }
  return html`<${Icon} name="rook" class=${cls} />`;
}

/** A 规程等级's name (docs/rules/ui.md 「규정 모드」): 极速模拟 or 规程等级 N. @param {number} grade */
export const gradeName = (grade) => (grade === FAST_GRADE ? t('极速模拟') : t('规程等级 {n}', { n: grade }));

/** The name of a 临界 step (「临界 3阶」; feat, docs/rules/ui.md 「규칙 모드 — 임계」). @param {unknown} n */
export const ascensionName = (n) => t('临界 {n}阶', { n: String(n) });

/**
 * The colour a match or a room is drawn in: its difficulty's, the 临界 colour when it carries a step (it plays at 终极模拟,
 * whose red is not its own; docs/rules/ui.md 「규칙 모드 — 임계」). `none`: an unknown difficulty's.
 * @param {string} difficulty @param {unknown} [ascension] m.public / m.result / room `ascension` @param {string} [none]
 */
export const difficultyColor = (difficulty, ascension = null, none = 'var(--amber)') => (isAscensionStep(ascension) ? 'var(--ascension)'
  : /** @type {Record<string, string>} */ (DIFFICULTY_COLORS)[difficulty] || none);

/**
 * Difficulty tag: coloured glyph + name (标准/险境/绝境/终极模拟). With the match's `modeId` (and `season`, else the
 * loaded data's): a 规程等级 mode names its grade (shared/seasons.js modeGrade). With a 临界 step (`ascension`, the
 * match's m.public / m.result `ascension`): 「临界 An」 and the 终极模拟 glyph in the 临界 colour.
 * @param {{ difficulty: string, size?: 'sm'|'md'|'lg', class?: string, code?: string, modeId?: string, season?: string,
 *   ascension?: unknown }} props
 */
export function DifficultyTag({ difficulty, size = 'md', class: cls, code, modeId, season, ascension }) {
  const grade = modeId ? modeGrade(modeId, season || data.season()) : null;
  if (grade !== null) difficulty = gradeDifficulty(grade);
  const asc = isAscensionStep(ascension);
  const name = asc ? ascensionName(ascension) : grade !== null ? gradeName(grade) : /** @type {Record<string, string>} */ (DIFFICULTY_NAMES)[difficulty] ? t(/** @type {Record<string, string>} */ (DIFFICULTY_NAMES)[difficulty]) : difficulty || '—';
  const color = difficultyColor(difficulty, ascension, 'var(--text-lo)');
  return html`<span class=${cx('dtag', `dtag--${size}`, cls)} style=${`--d-color:${color}`}>
    <${DifficultyIcon} difficulty=${difficulty} class="dtag__icon" tint=${asc} />
    <span class="dtag__name">${name}</span>
    ${code ? html`<span class="dtag__code">${code}</span>` : null}
  </span>`;
}

let measureCanvas = null;

/**
 * Whether `text` fits an input's inner width in the input's own ::placeholder font (TextField `placeholderShort`); the
 * letter spacing is added per character, as a canvas measures without it. Where the pseudo-element's style cannot be
 * read the input's own font stands in; where nothing can be measured, it fits (the whole placeholder stays).
 * @param {HTMLInputElement} input
 * @param {string} text
 */
export function placeholderFits(input, text) {
  try {
    let st = null;
    try { st = getComputedStyle(input, '::placeholder'); } catch { st = null; }
    if (!st?.fontSize) st = getComputedStyle(input);
    measureCanvas ||= document.createElement('canvas');
    const ctx = measureCanvas.getContext('2d');
    if (!ctx) return true;
    ctx.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
    const width = ctx.measureText(text).width + (parseFloat(st.letterSpacing) || 0) * [...text].length;
    const cs = getComputedStyle(input);
    return width <= input.clientWidth - parseFloat(cs.paddingLeft || '0') - parseFloat(cs.paddingRight || '0');
  } catch { return true; }
}

/**
 * Bracketed text input.
 * @param {{ label?: unknown, micro?: string, value: string, onInput: (v: string) => void, onEnter?: Function,
 *   placeholder?: string, maxLength?: number, transform?: (v: string) => string, autoFocus?: boolean,
 *   disabled?: boolean, size?: 'md'|'lg'|'code', icon?: string, class?: string, inputRef?: { current: HTMLInputElement | null }, name?: string,
 *   placeholderShort?: string, hint?: unknown, invalid?: boolean, ariaLabel?: string, modalFocus?: boolean }} props
 */
export function TextField({ label, micro, value, onInput, onEnter, placeholder, placeholderShort, maxLength, transform, autoFocus, disabled, size = 'md', icon, class: cls, inputRef, name, hint, invalid, ariaLabel, modalFocus = false }) {
  const localRef = useRef(null);
  const ref = inputRef || localRef;
  const composing = useRef(false);
  useEffect(() => {
    if (autoFocus) setTimeout(() => ref.current?.focus(), 60);
  }, []);
  const handle = (/** @type {Event & { currentTarget: HTMLInputElement }} */ e) => {
    let v = e.currentTarget.value;
    if (!composing.current && transform) {
      const t = transform(v);
      if (t !== v) { v = t; e.currentTarget.value = t; }
    }
    onInput?.(v);
  };
  const id = useMemo(() => `tf-${Math.random().toString(36).slice(2, 8)}`, []);
  const [phShort, setPhShort] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!placeholderShort || !placeholder || !el) { setPhShort(false); return undefined; }
    let live = true;
    const check = () => { if (live) setPhShort(!placeholderFits(el, placeholder)); };
    check();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(check) : null;
    ro?.observe(el);
    const fonts = globalThis.document?.fonts;
    fonts?.addEventListener?.('loadingdone', check);
    return () => { live = false; ro?.disconnect(); fonts?.removeEventListener?.('loadingdone', check); };
  }, [placeholder, placeholderShort]);
  return html`<label class=${cx('field', `field--${size}`, disabled && 'is-disabled', invalid && 'is-invalid', cls)} for=${id}>
    ${label || micro ? html`<span class="field__label">${label}${micro ? html`<span class="micro">${micro}</span>` : null}</span>` : null}
    <span class="field__box brackets">
      ${icon ? html`<${Icon} name=${icon} class="field__icon" />` : null}
      <input id=${id} ref=${ref} class="field__input" name=${name} value=${value} placeholder=${phShort && placeholderShort ? placeholderShort : placeholder}
        aria-label=${ariaLabel} data-autofocus=${modalFocus ? '' : undefined}
        maxLength=${maxLength} disabled=${disabled} autocomplete="off" spellcheck=${false}
        onInput=${handle}
        oncompositionstart=${() => { composing.current = true; }}
        oncompositionend=${(/** @type {Event & { currentTarget: HTMLInputElement }} */ e) => { composing.current = false; handle(e); }}
        onKeyDown=${(/** @type {KeyboardEvent} */ e) => { if (e.key === 'Enter' && !e.isComposing && !composing.current) onEnter?.(e); }} />
    </span>
    ${hint ? html`<span class="field__hint">${hint}</span>` : null}
  </label>`;
}

/** Global overlay hosts for imperative dialogs and tooltips. Mount once near the root. */
export function UiHosts() {
  return html`<${Fragment}><${DialogHost} /><${TooltipLayer} /><//>`;
}
