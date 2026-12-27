// A damage bar split by damage type, and its legend: the round damage panel (ui/roundDamage.js) and the settlement's
// 伤害 tab (screens/resultCharts.js). The colours are css/components.css .dty--*.

import { html } from './components.js';
import { t, N_ } from '../../../shared/i18n.js';
import { cx } from '../util.js';

/** The damage types in shared/roundDamage.js's DAMAGE_TYPES order: class and legend word (detailPanel.js DMG; 元素 = 'elemental'). */
export const DAMAGE_TYPE_MARKS = [['phys', N_('物理')], ['arts', N_('法术')], ['true', N_('真实')], ['elem', N_('元素')]];

/** @param {{ class?: string }} props */
export function DamageTypeLegend({ class: cls }) {
  return html`<div class=${cx('dtylegend', cls)}>${DAMAGE_TYPE_MARKS.map(([id, label]) => html`<span key=${id} class=${`dty--${id}`}>${t(label)}</span>`)}</div>`;
}

/** The segments of one bar (its box: class `dtybar`). @param {{ parts: number[] }} props `parts`: damageShares */
export function DamageTypeSegs({ parts }) {
  return DAMAGE_TYPE_MARKS.map(([id], k) => (parts[k] > 0 ? html`<span key=${id} class=${`dty--${id}`} style=${`flex-grow:${parts[k].toFixed(3)}`}></span>` : null));
}
