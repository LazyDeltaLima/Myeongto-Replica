// Custom rules summary — what a 自定义 match changes from the official rules, as short lines for the match screens (feat,
// maintainer decision 2026-10-18): the briefing's right column, the strategy draft's 本局信息 dialog (both through
// ui/matchInfo.js MatchInfo) and the in-game 本局信息 tab (ui/enemyDrawer.js). One line per setting group, in the settings
// dialog's tab order (ui/customRules.js: the round count, the base order and the rounds set by hand under 回合, the
// leaders' percents under 敌方领袖), with the value it takes (not the official one: the lines stay short). A round's
// enemy effect carries what it changes, and the 最终攻势 / 隐秘核心 multipliers against the room's official order follow
// (maintainer request 2026-12-07).
// The co-op-only settings (prep, 目标生命值) are left out of a solo match, where they do nothing (gamedata.js).
// customSummary is pure (unit-tested); CustomRulesInfo draws it. Styles: css/screens/custom-rules.css (.crs-*).

import { html, MicroLabel, Icon } from './components.js';
import { useState } from '../../vendor/hooks.module.js';
import {
  sanitizeCustom, CUSTOM_OFFICIAL, CUSTOM_FIRST_HALF_STAGES, OFFICIAL_TYPE_COUNT, CUSTOM_SP_FAMILIES,
  customRoundPlan, customPlanMode, customMatchRows, enemyEffectStep, enemyEffectBuffs, enemySupplyBuff, ENEMY_FOLD_START, customOperators,
} from '../../../shared/ruleset.js';
import { t, N_ } from '../../../shared/i18n.js';
import { enemyTypeName } from './gameLogic.js';

/** @type {Readonly<Record<string, string>>} */
const STAT_LABELS = { hp: N_('生命值'), atk: N_('攻击力'), def: N_('防御力'), res: N_('法术抗性'), speed: N_('移动速度') };

/** @param {number} n */
export const fmt = (n) => Number(n).toLocaleString('en-US');

/** The most operator names a summary line lists (the rest are counted). */
const OP_NAMES_MAX = 10;

/**
 * The display names of the operators a custom ruleset can set (shared/ruleset.js customOperators) by charId, for
 * customSummary's `name('op', id)`. @param {unknown} chess data/chess.json @param {unknown} backups data/backups.json
 * @returns {Map<string, string>}
 */
export const customOpNames = (chess, backups) => new Map(customOperators(chess, backups).map((o) => [o.charId, o.name]));

/** The enemies' base orders (enemies.base), short — the 回合 tab's 基础顺序 and the summary line. @type {Readonly<Record<string, string>>} */
export const BASE_LABELS = { FUNNY: N_('标准'), NORMAL: N_('险境'), HARD: N_('绝境'), ABYSS: N_('终极'), none: N_('清空') };
/** The 机变 families' short names (the 回合 tab's round strip and weights, the summary line). @type {Readonly<Record<string, string>>} */
export const SP_SHORT = { bounty: N_('悬赏'), supply: N_('补给'), shop: N_('商店'), tactic: N_('战术') };

/**
 * 随机 weights (enemies.rounds[r].w) → whole percents summing to 100 (largest remainders first).
 * @param {Readonly<Record<string, number>>} w @returns {Record<string, number>}
 */
export function weightPct(w) {
  const tot = CUSTOM_SP_FAMILIES.reduce((a, f) => a + (w[f] || 0), 0) || 1;
  const raw = CUSTOM_SP_FAMILIES.map((f) => ((w[f] || 0) * 100) / tot), fl = raw.map(Math.floor);
  let rest = 100 - fl.reduce((a, b) => a + b, 0);
  for (const i of raw.map((v, j) => [v - fl[j], j]).sort((a, b) => b[0] - a[0]).map(([, j]) => j)) {
    if (rest <= 0) break;
    if (raw[i] > 0) { fl[i]++; rest--; }
  }
  return Object.fromEntries(CUSTOM_SP_FAMILIES.map((f, i) => [f, fl[i]]));
}

/** The families a weight list draws, short, with their percents (「悬赏 64 % · 商店 18 %」). @param {Readonly<Record<string, number>>} w */
export const weightText = (w) => { const p = weightPct(w); return CUSTOM_SP_FAMILIES.filter((f) => w[f] > 0).map((f) => `${t(SP_SHORT[f])} ${p[f]} %`).join(t('、')); };

/** @param {number} m */
const pctText = (m) => { const p = Math.round((m - 1) * 100); return `${p < 0 ? '−' : '+'}${Math.abs(p)}%`; };
/** What an enemy effect changes (the fold of it alone). @param {{ atk: number, hp: number, speed: number, aspdAdd: number }} f */
export const fxVals = (f) => [f.atk !== 1 && t('攻击力 {v}', { v: pctText(f.atk) }), f.hp !== 1 && t('生命值 {v}', { v: pctText(f.hp) }),
  f.aspdAdd && t('攻击速度 +{n}', { n: f.aspdAdd }), f.speed !== 1 && t('移动速度 {v}', { v: pctText(f.speed) })].filter(Boolean).join(t('、'));

/**
 * The lines of a custom ruleset's differences from the official rules.
 * @param {unknown} raw the custom settings (m.public.ruleset.custom)
 * @param {{ solo?: boolean, bans?: { core?: number, addon?: number } | null, rounds?: number | null, difficulty?: string | null,
 *   name?: (kind: 'bond'|'op'|'boss'|'stage'|'type'|'effect', id: string) => string, hidden?: (bossId: string) => boolean,
 *   mode?: Parameters<typeof customMatchRows>[0], modes?: unknown, effects?: unknown }} [ctx]
 *   solo: a 独立模拟 match (no co-op-only lines); bans / rounds / difficulty: the difficulty's official bond ban counts,
 *   round count and the difficulty the enemies' base order compares with (config.json bans[difficulty],
 *   modes[modeId].lastRound / .difficulty — as customDiffs takes them); name: a display name of a bond, operator (by
 *   charId: customOpNames), leader, stage,
 *   特训敌人 type (factions.json types; its 「特训敌人·」 is dropped here) or ENEMY effect (effects.json);
 *   hidden: whether a leader is a 隐秘核心 one (bosses.json `hidden` — the 假想敌 leaders are in both groups under one name);
 *   mode / modes / effects: the room's mode record, config.json modes and the season's effects.json — without them the
 *   effects carry no values and there are no multiplier lines
 * @returns {SummaryLine[]} `key` = the customDiffs path (or its group)
 */
export function customSummary(raw, { solo = false, bans = null, rounds = null, difficulty = null, name = (_k, id) => id, hidden = () => false,
  mode = null, modes = null, effects = null } = {}) {
  const c = sanitizeCustom(raw);
  const O = CUSTOM_OFFICIAL;
  /** @type {SummaryLine[]} */
  const out = [];
  /**
   * @param {string} key
   * @param {string} text
   */
  const add = (key, text) => out.push({ key, tab: key.split('.')[0], text });
  /** @typedef {'bond'|'op'|'boss'|'stage'|'type'|'effect'} NameKind */
  /**
   * @param {NameKind} kind
   * @param {readonly string[]} ids
   */
  const names = (kind, ids) => ids.map((id) => name(kind, id)).join(t('、'));
  // the leaders' names hold a colon of their own (假想敌：胄): each in 「」, no colon after the label
  /**
   * @param {NameKind} kind
   * @param {string[]} ids
   */
  const quoted = (kind, ids) => ids.map((id) => `「${name(kind, id)}」`).join(' ');

  if (c.bonds.banCore !== null && c.bonds.banCore !== bans?.core) {
    add('bonds.banCore', t('核心盟约随机禁用 {n}', { n: c.bonds.banCore }));
  }
  if (c.bonds.banAddon !== null && c.bonds.banAddon !== bans?.addon) {
    add('bonds.banAddon', t('附加盟约随机禁用 {n}', { n: c.bonds.banAddon }));
  }
  if (c.bonds.noLayerCap) add('bonds.noLayerCap', t('解除盟约层数上限'));
  const picks = Object.entries(c.bonds.pick);
  const banned = picks.filter(([, v]) => v === 'ban').map(([id]) => id);
  const allowed = picks.filter(([, v]) => v === 'allow').map(([id]) => id);
  if (banned.length) add('bonds.pick.ban', t('始终禁用盟约：{names}', { names: names('bond', banned) }));
  if (allowed.length) add('bonds.pick.allow', t('始终允许盟约：{names}', { names: names('bond', allowed) }));
  // 干员: the operators set one by one (a long list names the first OP_NAMES_MAX)
  const opPicks = Object.entries(c.ops.pick);
  /** @param {string[]} ids */
  const opNames = (ids) => (ids.length <= OP_NAMES_MAX ? names('op', ids)
    : t('{names} 等 {n} 名', { names: names('op', ids.slice(0, OP_NAMES_MAX)), n: ids.length }));
  const opBan = opPicks.filter(([, v]) => v === 'ban').map(([id]) => id);
  const opAllow = opPicks.filter(([, v]) => v === 'allow').map(([id]) => id);
  if (opBan.length) add('ops.pick.ban', t('始终禁用干员：{names}', { names: opNames(opBan) }));
  if (opAllow.length) add('ops.pick.allow', t('始终允许干员：{names}', { names: opNames(opAllow) }));

  // 回合: the round count, the base order (customDiffs: not when it is the room's own difficulty) and the rounds set by
  // hand under 回合设置, one item per round: its 机变 (随机 with its weights when they were set), then its enemy effect
  // (maintainer decision 2026-12-19: one chip, one block in the copied invitation)
  if (c.flow.rounds !== null && c.flow.rounds !== rounds) add('flow.rounds', t('回合数 {n}', { n: c.flow.rounds }));
  const base = c.enemies.base;
  if (base !== null && base !== difficulty) add('enemies.base', t('{who}：{list}', { who: t('基础顺序'), list: t(BASE_LABELS[base] ?? base) }));
  const set = Object.entries(c.enemies.rounds).map(([r, o]) => /** @type {[number, typeof o]} */ ([Number(r), o])).sort((a, b) => a[0] - b[0]);
  /** @param {string | undefined} sp @param {Record<string, number> | undefined} w */
  const spText = (sp, w) => (sp === '' ? t('无') : sp && sp !== 'random' ? t(SP_SHORT[sp] ?? sp) : w ? `${t('随机')} (${weightText(w)})` : t('随机'));
  const hasSp = (/** @type {typeof set[number][1]} */ o) => o.sp !== undefined || !!o.w;
  // the 隐秘核心 is the round after the plan's last one: named, not numbered
  const plan = mode ? customRoundPlan(customPlanMode(mode, modes, base), c.flow.rounds) : null;
  const where = (/** @type {number} */ r) => (plan?.hidden && r === plan.rounds.length + 1 ? t('隐秘核心') : t('第 {n} 回合', { n: r }));
  const buffs = enemyEffectBuffs(effects), supplyOf = enemySupplyBuff(effects);
  /** @param {string} fx */
  const fxWhat = (fx) => {
    if (!fx) return t('无');
    const vals = fxVals(enemyEffectStep(ENEMY_FOLD_START, fx, buffs, supplyOf));
    return `${name('effect', fx)}${vals ? ` (${vals})` : ''}`;
  };
  const roundItems = set.filter(([, o]) => hasSp(o) || o.fx !== undefined).map(([r, o]) => t('{who}：{list}', { who: where(r), list: [
    hasSp(o) && t('机变 {x}', { x: spText(o.sp, o.w) }),
    o.fx !== undefined && t('敌方效果 {x}', { x: fxWhat(o.fx) }),
  ].filter(Boolean).join(' / ') }));
  if (roundItems.length) {
    add('enemies.rounds', t('回合设置'));
    out[out.length - 1].items = roundItems;
  }
  // the enemies' ATK / HP against the room's official order, at the 最终攻势 (left out while both are ×1.00) and at the
  // 隐秘核心 when it differs from that
  if (mode && effects && difficulty) {
    const off = customMatchRows(mode, modes, effects), cus = customMatchRows(mode, modes, effects, c.enemies, c.flow.rounds);
    /** @typedef {{ atk: number, hp: number }} Mult */
    const ratio = (/** @type {Mult | null | undefined} */ a, /** @type {Mult | null | undefined} */ b) => (a && b
      ? [t('攻击力 ×{v}', { v: (b.atk / a.atk).toFixed(2) }), t('生命值 ×{v}', { v: (b.hp / a.hp).toFixed(2) })].join(t('、')) : null);
    const same = ratio({ atk: 1, hp: 1 }, { atk: 1, hp: 1 });
    const who = t(BASE_LABELS[difficulty] ?? difficulty);
    const final = ratio(off.rounds.at(-1), cus.rounds.at(-1)), core = ratio(off.hidden, cus.hidden);
    if (final && final !== same) add('enemies.cum.final', t('对比官方{difficulty}的最终攻势：{list}', { difficulty: who, list: final }));
    if (core && core !== final) add('enemies.cum.hidden', t('对比官方{difficulty}的隐秘核心：{list}', { difficulty: who, list: core }));
  }

  if (c.types.count !== null && c.types.count !== OFFICIAL_TYPE_COUNT) add('types.count', t('特训敌人类型 {n} 种', { n: c.types.count }));
  /** @param {string[]} ids */
  const typeNames = (ids) => ids.map((id) => enemyTypeName(name('type', id) ?? id)).join(t('、'));
  const typePicks = Object.entries(c.types.pick);
  const forced = typePicks.filter(([, v]) => v === 'force').map(([id]) => id);
  const typeBans = typePicks.filter(([, v]) => v === 'ban').map(([id]) => id);
  if (forced.length) add('types.pick.force', t('固定特训敌人：{names}', { names: typeNames(forced) }));
  if (typeBans.length) add('types.pick.ban', t('禁用特训敌人：{names}', { names: typeNames(typeBans) }));
  const joined = typePicks.filter(([, v]) => v === 'allow').map(([id]) => id);
  if (joined.length) add('types.pick.allow', t('加入抽取的其他赛季特训敌人：{names}', { names: typeNames(joined) }));

  // 敌方领袖: the leaders' percents, then the leader bans
  const lead = /** @type {Record<string, number>} */ (c.leaders), leadO = /** @type {Record<string, number>} */ (O.leaders);
  const stats = Object.keys(STAT_LABELS).filter((k) => k in lead && lead[k] !== leadO[k]);
  if (stats.length) add('leaders.stats', t('{who}：{list}', { who: t('敌方领袖'), list: stats.map((k) => `${t(STAT_LABELS[k])} ${lead[k]}%`).join(t('、')) }));
  const finals = c.bosses.ban.filter((id) => !hidden(id));
  const hiddens = c.bosses.ban.filter((id) => hidden(id));
  if (finals.length) add('bosses.ban.final', t('禁用最终攻势领袖 {names}', { names: quoted('boss', finals) }));
  if (hiddens.length) add('bosses.ban.hidden', t('禁用隐秘核心领袖 {names}', { names: quoted('boss', hiddens) }));
  // other seasons' leaders joining a group's draw (shared/seasonBorrow.js)
  const lentFinals = c.bosses.extra.filter((id) => !hidden(id));
  const lentHiddens = c.bosses.extra.filter((id) => hidden(id));
  if (lentFinals.length) add('bosses.extra.final', t('加入其他赛季的最终攻势领袖 {names}', { names: quoted('boss', lentFinals) }));
  if (lentHiddens.length) add('bosses.extra.hidden', t('加入其他赛季的隐秘核心领袖 {names}', { names: quoted('boss', lentHiddens) }));
  if (c.bosses.hitMode === 'none') add('bosses.hit', t('领袖限伤：不限制'));
  else if (c.bosses.hitMode === 'clamp') add('bosses.hit', t('领袖限伤：{n}（按上限计算）', { n: fmt(c.bosses.hitLimit) }));
  else if (c.bosses.hitLimit !== O.bosses.hitLimit) add('bosses.hit', t('领袖限伤：{n}', { n: fmt(c.bosses.hitLimit) }));

  if (c.stages.info) add('stages.info', t('战场信息预览'));
  if (c.stages.reroll) add('stages.reroll', t('简报「重新抽取」'));
  if (c.stages.firstHalf) add('stages.firstHalf', t('收录上半战场：{names}', { names: names('stage', CUSTOM_FIRST_HALF_STAGES) }));
  if (c.stages.ban.length) add('stages.ban', t('禁用战场：{names}', { names: names('stage', c.stages.ban) }));
  if (c.stages.extra.length) add('stages.extra', t('加入其他赛季战场：{names}', { names: names('stage', c.stages.extra) }));

  if (!solo) {
    if (c.flow.prep === 'fixed') add('flow.prep', t('休整期每回合 {n} 秒', { n: c.flow.prepSec }));
    else if (c.flow.prep !== O.flow.prep) add('flow.prep', t('休整期 {x}', { x: c.flow.prep.replace('x', '×') }));
    if (c.flow.lpCapOff) add('flow.lpCapOff', t('解除每回合目标生命值减少上限'));
    if (c.flow.lpShared) add('flow.lpShared', t('所有回合共享目标生命值'));
    if (c.flow.bandDup) add('flow.bandDup', t('允许重复选择策略'));
  }
  if (c.pool.chess !== O.pool.chess) add('pool.chess', t('干员卡池 {n}%', { n: c.pool.chess }));
  if (c.pool.items !== O.pool.items) add('pool.items', t('装备库存 {n}%', { n: c.pool.items }));
  if (c.flow.routePreview) add('flow.routePreview', t('移动型领袖路线预览'));
  return out;
}

/**
 * One summary line; `items`: a line that lists rounds (回合设置), its `text` the head and one item per round below it.
 * @typedef {{ key: string, tab: string, text: string, items?: string[] }} SummaryLine
 */

/** A 回合设置 chip shows every round up to this many; past it, ROUND_ITEMS_FOLDED and 「另外 n 个」 to unfold. */
export const ROUND_ITEMS_MAX = 4;
const ROUND_ITEMS_FOLDED = 3;

/**
 * The 回合设置 chip: its head, one row per round, folded past ROUND_ITEMS_MAX (maintainer decision 2026-12-19).
 * @param {{ line: SummaryLine }} props
 */
function RoundsChip({ line }) {
  const [open, setOpen] = useState(false);
  const items = line.items ?? [];
  const fold = items.length > ROUND_ITEMS_MAX;
  const shown = fold && !open ? items.slice(0, ROUND_ITEMS_FOLDED) : items;
  return html`<li class=${`crs__i crs__i--${line.tab} crs__i--block`} data-key=${line.key}>
    <span class="crs__head">${line.text}</span>
    ${shown.map((x, i) => html`<span key=${i} class="crs__row">• ${x}</span>`)}
    ${fold ? html`<button type="button" class="crs__more tapx" aria-expanded=${open ? 'true' : 'false'} data-testid="custom-rounds-more"
        onClick=${() => setOpen(!open)}>${open ? t('收起') : t('另外 {n} 个', { n: items.length - ROUND_ITEMS_FOLDED })}<${Icon} name=${open ? 'chevronUp' : 'chevronDown'} /></button>` : null}
  </li>`;
}

/**
 * The custom rules block: the 自定义规则 title and one chip per line (none: 与官方规则相同); a line with rounds is
 * RoundsChip.
 * @param {{ lines: SummaryLine[], class?: string }} props
 */
export function CustomRulesInfo({ lines, class: cls = '' }) {
  return html`<div class=${`crs ${cls}`.trim()} data-testid="custom-rules-info">
    <h3 class="crs__h"><span class="rtag rtag--custom">${t('自定义')}</span><span>${t('自定义规则')}</span><${MicroLabel}>CUSTOM RULES</${MicroLabel}></h3>
    ${lines.length ? html`<ul class="crs__list">${lines.map((l) => (l.items ? html`<${RoundsChip} key=${l.key} line=${l} />`
      : html`<li key=${l.key} class=${`crs__i crs__i--${l.tab}`} data-key=${l.key}>${l.text}</li>`))}</ul>`
      : html`<p class="crs__none">${t('与官方规则相同')}</p>`}
  </div>`;
}
