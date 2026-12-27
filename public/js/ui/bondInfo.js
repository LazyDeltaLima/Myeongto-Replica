// The parts every description of a bond is made of: the disc under its glyph (BondEmblem), 核心 / 附加 (bondKind), its
// effect text (BondText) and its operators (BondOps). Three views are built from them (docs/rules/ui.md 「맹약을 보여 주는
// 공용 부품」): the in-game bond popup (bondStrip.js BondPopup), the match info's tooltip (matchInfo.js BondTip) and the
// S.W.E.E.P. report's panel (screens/sweep.js BondPanel). What is read and in what structure is decided here; a `look`
// only names the CSS classes, because each view follows its own official picture (uimap: the battle dialog, the
// handbook) — and what one view alone has (the counts of a battle, the presses, the stand-in tags) stays in that view.
//
// The parts hold no hooks and are called (`${BondOps({ … })}`), so a view renders as one tree.

import { html } from './components.js';
import { BondGlyph, RichText } from './gameComponents.js';
import { fitLine, fitLinesRef } from './fitLine.js';
import { isAscensionStep } from '../../../shared/constants.js';
import { ASCENSION_DEPUT, ascensionDeputAspd } from '../../../shared/ruleset.js';
import { t } from '../../../shared/i18n.js';
import { cx } from '../util.js';

/** @import { DataJson } from '../data.js' */

/**
 * @typedef {'popup' | 'tip' | 'report'} BondLook
 * @typedef {{ id: string, name: string, class?: string | false | null, portrait: unknown, tag?: unknown, press?: Record<string, unknown> | null }} BondOp
 *   one operator: `portrait` the view's own picture of it, `tag` a mark over it, `press` a button's props (none = not a button)
 */

/**
 * The names' fit. Popup: the client's char_name_text (112.39×35.52 at 16), wrapped, the font one size down at a time until
 * the lines fit (a three-line name ran over the next row's portraits; the box is css/hud-art.css's max-height). Tooltip: smaller while the longest word is wider than the cell, at 7 px broken inside the word.
 * @type {Record<BondLook, { disc: string, desc: string | undefined, ops: string, op: string, name: string | null, fit?: (el: HTMLElement | null) => void }>}
 */
const LOOK = {
  popup: { disc: 'bpop__disc', desc: 'bpop__desc', ops: 'bpop__members', op: 'bpop__member', name: 'bpop__mname', fit: fitLinesRef('.bpop__mname', { sizes: 16 }) },
  tip: { disc: 'bdt__disc', desc: 'bdt__desc', ops: 'bdt__ops', op: 'bdt__op', name: 'bdt__opn', fit: (el) => { if (el) fitLine(el, { min: 7 }); } },
  report: { disc: 'sw-disc', desc: undefined, ops: 'sw-ops', op: 'sw-op', name: null },
};

/**
 * A bond's glyph on its disc. `art`: the disc's picture (`--disc`; none = the CSS disc, .no-art); the popup's disc is
 * drawn by the bond board instead (`board`: hudArt.js bondBoardOf).
 * @param {{ bondId: string, look: BondLook, art?: string | null, board?: { style: string | null | undefined, full: boolean } | null, class?: string | false | null }} props
 */
export function BondEmblem({ bondId, look, art = null, board = null, class: cls = null }) {
  return html`<span class=${cx(LOOK[look].disc, !board && !art && 'no-art', cls)} style=${board ? board.style : art ? `--disc:url("${art}")` : null}
      data-full=${board?.full ? '1' : null}><${BondGlyph} bondId=${bondId} /></span>`;
}

/** 核心盟约 / 附加盟约. @param {DataJson} bond bonds.json record */
export const bondKind = (bond) => (bond.isCore ? t('核心盟约') : t('附加盟约'));

/**
 * What a bond does: its official text, and in a 临界 match (`step`: m.public `ascension`) 助力's second stage after it.
 * @param {{ bond: DataJson, look: BondLook, step?: unknown }} props
 */
export function BondText({ bond, look, step = null }) {
  const text = bond.descRaw || bond.desc || '';
  const deput = ascensionDeputLines(bond.bondId, step, 0, bond.name);
  return html`<${RichText} as="p" text=${deput ? `${text}\n${deput.rule}` : text} class=${LOOK[look].desc} />`;
}

/**
 * A bond's operators, in the order given (gameLogic bondMembers / bondRoster).
 * @param {{ look: BondLook, ops: BondOp[] }} props
 */
export function BondOps({ look, ops }) {
  const l = LOOK[look];
  return html`<div class=${l.ops}>${ops.map((o) => {
    const Tag = o.press ? 'button' : 'span';
    return html`<${Tag} key=${o.id} type=${o.press ? 'button' : null} class=${cx(l.op, o.class)} ...${o.press || {}}>
      ${o.portrait}${l.name ? html`<span key=${o.name} class=${l.name} ref=${l.fit}>${o.name}</span>` : null}${o.tag || null}
    <//>`;
  })}</div>`;
}

/**
 * 临界's second stage of 助力 (shared/ruleset.js ASCENSION_DEPUT; docs/rules/sim.md 「임계 조력 2단계」): `rule` after the
 * bond's effect, `now` under the popup's 当前效果 (its ASPD at `layers`, or what it waits for below the threshold); null
 * for another bond or outside a 临界 match (`step`: m.public `ascension`).
 * @param {string} bondId @param {unknown} step @param {number} layers @param {string} name the bond's shown name
 * @returns {{ rule: string, now: string } | null}
 */
export function ascensionDeputLines(bondId, step, layers, name) {
  if (bondId !== ASCENSION_DEPUT.bond || !isAscensionStep(step)) return null;
  const { minLayers: min, aspdBase: base, aspdPerLayer: per, duration: dur } = ASCENSION_DEPUT;
  const v = ascensionDeputAspd(layers);
  return {
    rule: t('<临界>层数达到{min}层后，【{name}】干员攻击或治疗时，其攻击范围内所有干员攻击速度<@ba.vup>+({base}+{per}×层数)</>，持续{dur}秒（再次触发时刷新）', { min, name, base, per, dur }),
    now: v > 0 ? t('<临界>【{name}】干员攻击或治疗时，其攻击范围内所有干员攻击速度<@ba.vup>+{v}</>，持续{dur}秒', { name, v: Math.round(v * 10) / 10, dur })
      : t('<临界>层数达到{min}层后，【{name}】干员攻击或治疗时，其攻击范围内所有干员攻击速度提升', { min, name }),
  };
}
