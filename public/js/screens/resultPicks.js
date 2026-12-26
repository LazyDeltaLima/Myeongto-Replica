// screens/resultPicks.js — the settlement's 卡牌与藏品 tab of a 临界 match (feat, maintainer decision 2026-12-24;
// docs/rules/ui.md 「임계 결산의 카드와 유물」): a row a player, a column a pick, in each the enemy card and the relic taken
// (m.result players[] `enemyCards`, `relics` — ui/ascensionPicks.js takenPicks). A press on a line opens its row of the
// active-effects list (PickRow: name, grade, what it is, what it does) under the player's row; a press elsewhere or Esc
// closes it. The picture cell and the texts are the pick screen's (ui/ascensionPicks.js). Looks: css/screens/result.css 「卡牌与藏品」.

import { useEffect, useRef, useState } from '../../vendor/hooks.module.js';
import { html } from '../ui/components.js';
import { PickArt, PickRow, takenPicks } from '../ui/ascensionPicks.js';
import { ASCENSION_PICKS } from '../../../shared/ascensionCards.js';
import { t } from '../../../shared/i18n.js';

/** @typedef {{ playerId: string, name?: unknown, [key: string]: unknown }} PicksPlayer  a row of normalizeResult's players */
/** @typedef {{ pid: string, pick: number, kind: 'enemyCard' | 'relic' }} OpenLine  the line whose description is open */

/** @param {...unknown} p class names and falsy values (left out) */
const cx = (...p) => p.filter(Boolean).join(' ');

/** A 临界 result with something to show: some player took a card or a relic. @param {{ players: PicksPlayer[] }} r normalizeResult's */
export const hasPicks = (r) => r.players.some((p) => takenPicks(p)?.some((x) => x.card || x.relic));

/**
 * The table itself, hookless: `open` is the line whose description shows, `onOpen(line | null)` a press on a line (the
 * open one again: null).
 * @param {{ players: PicksPlayer[], myId?: string | null, open?: OpenLine | null, onOpen?: (line: OpenLine | null) => void }} props
 */
export function PicksTable({ players, myId = null, open = null, onOpen = () => {} }) {
  const last = ASCENSION_PICKS.length - 1;
  return html`<div class="rpk" data-testid="result-picks" style=${`--rpk-n:${ASCENSION_PICKS.length}`}>
    <div class="rpk__row is-head"><span></span>${ASCENSION_PICKS.map(({ round, to }) => html`<span key=${round}>${t('第{from}-{to}回合', { from: round, to })}</span>`)}</div>
    ${players.map((p, i) => {
      const taken = takenPicks(p) || [];
      const mine = open && open.pid === p.playerId ? open : null;
      const shown = mine ? taken[mine.pick] : null;
      const rec = mine && shown ? (mine.kind === 'enemyCard' ? shown.card : shown.relic) : null;
      return html`<div key=${p.playerId} class=${cx('rpk__row', p.playerId === myId && 'is-mine')} data-pid=${p.playerId}>
        <b class="rpk__who">${p.name}</b>
        ${taken.map(({ card, relic }, k) => html`<div key=${k} class="rpk__cell">
          ${[/** @type {const} */ (['enemyCard', card]), /** @type {const} */ (['relic', relic])].map(([kind, x]) => {
            if (!x) return null;
            const on = !!mine && mine.pick === k && mine.kind === kind;
            return html`<button key=${kind} type="button" class=${cx('rpk__line', on && 'is-on')} data-pick=${x.id} aria-expanded=${String(on)}
                onClick=${() => onOpen(on ? null : { pid: p.playerId, pick: k, kind })}>
              <${PickArt} kind=${kind} id=${x.id} class="rpk__art" /><span class="rpk__name">${t(x.name)}</span>
            </button>`;
          })}
        </div>`)}
        ${mine && rec && shown ? html`<ul class=${cx('rpk__pop buffs__list', i > 0 && i >= players.length / 2 && 'is-up')} role="dialog" aria-label=${t(rec.name)}
            style=${`--rpk-at:${last ? mine.pick / last : 0}`}>
          <${PickRow} kind=${mine.kind} id=${rec.id} round=${shown.round} solo=${players.length < 2} />
        </ul>` : null}
      </div>`;
    })}
  </div>`;
}

/**
 * The tab: the table and which line is open. A press outside the table's lines and windows or Esc closes the open one
 * (Esc stops there: the re-viewed settlement of the stats page stays).
 * @param {{ r: { players: PicksPlayer[] }, myId?: string | null }} props r: normalizeResult's
 */
export function PicksTab({ r, myId = null }) {
  const [open, setOpen] = useState(/** @type {OpenLine | null} */ (null));
  const root = useRef(/** @type {HTMLDivElement | null} */ (null));
  useEffect(() => {
    if (!open) return undefined;
    const away = (/** @type {Event} */ e) => {
      const el = e.target instanceof Element ? e.target : null;
      if (!el || !root.current?.contains(el) || !el.closest('.rpk__line, .rpk__pop')) setOpen(null);
    };
    const esc = (/** @type {KeyboardEvent} */ e) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); setOpen(null); };
    document.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', esc, true); };
  }, [!!open]);
  return html`<div class="rpk-wrap" ref=${root}><${PicksTable} players=${r.players} myId=${myId} open=${open} onOpen=${setOpen} /></div>`;
}
