// 규칙 모드 on the client (shared/ruleset.js; maintainer decisions 2026-10-15, 2026-10-18): the 经典 / 休闲 / 自定义 switch
// the lobby, the room bar and the stats page share (the room's ruleset for its host; the lobby's choice for 创建 and
// 开始匹配, remembered in `lobby.ruleset` — and the last queue preset in `lobby.queueRuleset`, since 同盟匹配 locks
// 自定义), its tooltip — what each preset changes against the official rules — the waiting counts of the matchmaking
// queues (lobby.queueCounts → store ui.queueCounts: { [preset]: { [difficulty]: humans } }, ui/matchQueue.js) and the
// ⚙ beside 自定义 that opens the settings (ui/customRules.js).

import { html, Icon, Tooltip } from './components.js';
import { GIcon } from './gameComponents.js';
import { RULE_OPTIONS, PRESET_LABELS, DEFAULT_PRESET, ASCENSION_PRESET, resolveRuleset, isRulePreset, isQueuePreset, seasonOfficialOptions,
  seasonPresets, ascensionStack, enemyEffectBuffs } from '../../../shared/ruleset.js';
import { MAX_ASCENSION } from '../../../shared/constants.js';
import { ASCENSION_PICKS } from '../../../shared/ascensionCards.js';
import { loadPref, savePref, useStore } from '../store.js';
import { activeSeason } from './season.js';
import { getConfig } from '../data.js';
import { t, N_ } from '../../../shared/i18n.js';

/**
 * What a preset changes against the official rules: the options it turns on, then those it turns off (none for 经典).
 * No colon inside a line: the switch's tooltip already pairs each preset with its line. An option the season's official
 * mode has on (seasonOfficialOptions: 规程's battlefield card) is official there and not listed.
 * @param {string} preset @param {unknown} [season]
 * @returns {string}
 */
export function rulesetTip(preset, season = null) {
  if (preset === 'custom') return t('由创建者逐项设置，不能用于同盟匹配');
  const always = seasonOfficialOptions(season);
  const options = { ...resolveRuleset(preset).options, ...always };
  /** @type {string[]} */
  const on = [];
  /** @type {string[]} */
  const off = [];
  for (const [k, o] of Object.entries(RULE_OPTIONS)) {
    if (options[k] === (always[k] ?? o.official)) continue;
    (options[k] ? on : off).push(t(o.label));
  }
  // 临界: what the preset is, then the options it changes
  const head = preset === ASCENSION_PRESET ? t('终极模拟上逐级增强敌方（1–{n}阶），通关后解锁下一级', { n: MAX_ASCENSION }) : '';
  if (!head && !on.length && !off.length) return t('与官方规则相同');
  return [head, on.length ? t('使用{list}', { list: on.join(t('、')) }) : '', off.length ? t('没有{list}', { list: off.join(t('、')) }) : '']
    .filter(Boolean).join(t('；'));
}

/**
 * The switch's tooltip: one line per preset of the switch, then a footnote for each option a fixed preset changes that
 * has a `note` (what the official rule does, for players who never met it — 限伤).
 * @param {readonly string[]} presets @param {unknown} [season] the season on screen (rulesetTip)
 */
export function rulesetTips(presets, season = null) {
  const lines = presets.map((p) => t('【{name}】{tip}', { name: t(/** @type {Record<string, string>} */ (PRESET_LABELS)[p]), tip: rulesetTip(p, season) }));
  for (const [k, o] of Object.entries(RULE_OPTIONS)) {
    if (!o.note || !presets.some((p) => p !== 'custom' && resolveRuleset(p).options[k] !== o.official)) continue;
    lines.push(t('※ {label}，{note}', { label: t(o.label), note: t(o.note, { n: (o.noteN ?? 0).toLocaleString('en-US') }) }));
  }
  return lines.join('\n');
}

/** The preset's display name. @param {unknown} preset */
export const presetName = (preset) => t(/** @type {Record<string, string>} */ (PRESET_LABELS)[resolveRuleset(preset).preset]);

/** The lobby's remembered preset (the default until the player picks one). */
export function lobbyRuleset() {
  const v = loadPref('lobby.ruleset', DEFAULT_PRESET);
  return isRulePreset(v) ? v : DEFAULT_PRESET;
}

/** The preset 开始匹配 uses: the lobby's, or the last queue preset picked while it is 自定义. */
export function lobbyQueueRuleset() {
  const v = lobbyRuleset();
  if (isQueuePreset(v)) return v;
  const q = loadPref('lobby.queueRuleset', DEFAULT_PRESET);
  return isQueuePreset(q) ? q : DEFAULT_PRESET;
}

/** Remember the lobby's preset. @param {string} preset */
export const saveLobbyRuleset = (preset) => {
  if (!isRulePreset(preset)) return;
  savePref('lobby.ruleset', preset);
  if (isQueuePreset(preset)) savePref('lobby.queueRuleset', preset);
};

/**
 * Humans waiting in a matchmaking queue: one preset and difficulty, or the preset's total when `difficulty` is null.
 * @param {unknown} counts store ui.queueCounts
 * @param {string} preset
 * @param {string | null} [difficulty]
 * @returns {number}
 */
export function queueCountOf(counts, preset, difficulty = null) {
  const raw = counts && typeof counts === 'object' ? /** @type {Record<string, unknown>} */ (counts)[preset] : null;
  if (!raw || typeof raw !== 'object') return 0;
  const row = /** @type {Record<string, number>} */ (raw);
  if (difficulty != null) return Number.isFinite(row[difficulty]) ? row[difficulty] : 0;
  return Object.values(row).reduce((n, v) => n + (Number.isFinite(v) ? v : 0), 0);
}

/**
 * The 经典 / 休闲 (临界) / 自定义 switch (styled like the room's difficulty picker); `presets` the season's by default
 * (shared/ruleset.js seasonPresets of the season on screen and the server's released switches). `counts` = { [preset]: n } shows the waiting
 * Doctors beside each preset (the lobby's 同盟匹配). `onGear` adds the ⚙ after 自定义 (it works for a Doctor who may not
 * pick: the settings open read-only); `customLock` locks 自定义 with that line on top of the tooltip (同盟匹配).
 * @param {{ value: unknown, editable?: boolean, busy?: boolean, onPick: (p: string) => void, counts?: Record<string, number> | null,
 *   class?: string, presets?: readonly string[] | null, onGear?: (() => void) | null, customLock?: string | null }} props
 */
export function RulesetSwitch({ value, editable = true, busy = false, onPick, counts = null, class: cls = '', presets: given = null, onGear = null, customLock = null }) {
  const cur = resolveRuleset(value).preset;
  const season = useStore(activeSeason);
  const features = useStore((s) => s.ui.features);
  const presets = given ?? seasonPresets(season, features);
  const tips = rulesetTips(presets, season);
  return html`<${Tooltip} text=${customLock ? `${customLock}\n${tips}` : tips}>
    <div class=${`dpick rpick ${cls}`.trim()} role="radiogroup" aria-label=${t('规则')}>
      ${presets.map((p) => {
        const locked = p === 'custom' && !!customLock;
        const on = cur === p && !locked;
        const opt = html`<button key=${p} type="button" role="radio" aria-checked=${on ? 'true' : 'false'} data-ruleset=${p}
            class=${`dpick__opt rpick__opt${on ? ' is-active' : ''}${locked ? ' is-locked' : ''}`} disabled=${!editable || !!busy || locked}
            onClick=${() => editable && cur !== p && onPick(p)}>
          ${t(/** @type {Record<string, string>} */ (PRESET_LABELS)[p])}${counts && !locked ? html`<span class="rpick__n num" data-testid=${`queue-total-${p}`}>${counts[p] ?? 0}</span>` : null}
          ${locked ? html`<${Icon} name="lock" class="rpick__lock" />` : null}
        </button>`;
        if (p !== 'custom' || !onGear || locked) return opt;
        return [opt, html`<button key="gear" type="button" class=${`rpick__gear${on ? ' is-active' : ''}`} data-testid="custom-rules-gear"
            title=${t('自定义规则设置')} aria-label=${t('自定义规则设置')} onClick=${onGear}><${GIcon} name="gear" /></button>`];
      })}
    </div>
  <//>`;
}

// ---- 临界 steps on screen (maintainer decisions 2026-12-21; docs/rules/ui.md 「규칙 모드 — 임계」) ----------------------

/** A buff field of an ENEMY effect as the step lines name it: a multiplier (a percent) or an added value. */
const ASC_STAT = Object.freeze({
  atk: { name: N_('攻击力'), mul: true },
  max_hp: { name: N_('生命值'), mul: true },
  attack_speed: { name: N_('攻击速度'), mul: false },
});
/** @param {number} v @param {boolean} mul */
const ascAmount = (v, mul) => (mul ? `+${Math.round((v - 1) * 1000) / 10}%` : `+${Math.round(v * 10) / 10}`);

/**
 * The stats an ENEMY effect of the ladder changes, from its record (config.json `ascension.effects`, the one source the
 * match folds): [{ key, text }] in the record's order, a field the line does not name left out.
 * @param {string} id @param {(id: string) => { bb: Record<string, number> }[]} buffsOf
 */
function effectStats(id, buffsOf) {
  /** @type {{ key: string, value: number, mul: boolean }[]} */
  const out = [];
  for (const b of buffsOf(id)) {
    for (const [k, v] of Object.entries(b.bb ?? {})) {
      const s = /** @type {Record<string, { name: string, mul: boolean }>} */ (ASC_STAT)[k];
      if (s && Number.isFinite(v)) out.push({ key: k, value: v, mul: s.mul });
    }
  }
  return out;
}

/**
 * The line of one ladder rule: what it does (`replaced`: the rule it takes the place of shown as old → new, the step
 * list's 「더하는 것」) for a solo or co-op room (the leader HP rows differ).
 * @param {{ step: number, rule: import('../../../shared/ruleset.js').AscensionRule }} row @param {boolean} coop
 * @param {boolean} [replaced] @param {unknown} [config] config.json
 */
export function ascensionRuleLine({ rule: r }, coop, replaced = false, config = getConfig()) {
  if ('leaderHp' in r) return t('领袖生命值 ×{mul}', { mul: (coop ? r.leaderHp.coop : r.leaderHp.solo).toFixed(1) });
  if ('aspdAdd' in r) return t('所有敌人攻击速度 +{n}', { n: r.aspdAdd });
  const asc = /** @type {{ ascension?: { effects?: unknown } } | null} */ (config)?.ascension;
  const buffsOf = /** @type {(id: string) => { bb: Record<string, number> }[]} */ (enemyEffectBuffs(asc?.effects ?? null));
  const old = replaced && 'replaces' in r ? effectStats(r.replaces, buffsOf) : [];
  const parts = effectStats(r.effect, buffsOf).map(({ key, value, mul }) => {
    const name = t(/** @type {Record<string, { name: string }>} */ (ASC_STAT)[key].name);
    const was = old.find((o) => o.key === key);
    return was ? `${name} ${ascAmount(was.value, mul)} → ${ascAmount(value, mul)}` : `${name} ${ascAmount(value, mul)}`;
  });
  let line = parts.length ? t('敌方{list}', { list: parts.join(t('、')) }) : t('敌方强化');
  if ('leaders' in r && r.leaders === false) line += t('（领袖除外）');
  return line;
}

/**
 * What 临界 step `step` adds (the step list's row, ascensionRuleLine with the rule it replaces), '' for no step.
 * @param {number} step @param {boolean} coop @param {unknown} [config] config.json
 */
export function ascensionStepLine(step, coop, config = getConfig()) {
  const stack = ascensionStack(step);
  const row = stack ? stack[stack.length - 1] : null;
  if (!row || row.step !== step) return '';
  const line = ascensionRuleLine(row, coop, true, config);
  const r = row.rule;
  if ('replaces' in r) {
    const was = ascensionStack(step - 1)?.find((x) => 'effect' in x.rule && x.rule.effect === r.replaces);
    if (was) return `${line}${t('（替换{n}阶）', { n: was.step })}`;
  }
  return line;
}

/**
 * The rules in force at 临界 step `step` (shared/ruleset.js ascensionStack): the step each comes from and its line (the
 * briefing's 临界 box, ui/matchInfo.js, draws the step apart).
 * @param {number} step @param {boolean} coop @param {unknown} [config] config.json @returns {{ step: number, text: string }[]}
 */
export function ascensionStackRows(step, coop, config = getConfig()) {
  return (ascensionStack(step) ?? []).map((row) => ({ step: row.step, text: ascensionRuleLine(row, coop, false, config) }));
}

/**
 * The rules every 临界 step has (the briefing box's 「共通」 rows, ui/matchInfo.js; maintainer decision 2026-12-24): the
 * pick rounds and, while the preset relaxes the leader hit limit, that limit. Kept apart from ascensionStackRows, which
 * the lobby's step summary also reads.
 * @returns {string[]}
 */
export function ascensionCommonLines() {
  const lines = [t('第{rounds}回合的休整期各选择一张敌人强化卡和一件藏品', { rounds: ASCENSION_PICKS.map((p) => p.round) })];
  const clamp = RULE_OPTIONS.bossHitClamp;
  if (resolveRuleset(ASCENSION_PRESET).options.bossHitClamp) {
    lines.push(t('{label}：单次造成 {n} 以上的伤害按 {n} 计算', { label: t(clamp.label), n: (clamp.noteN ?? 0).toLocaleString('en-US') }));
  }
  return lines;
}

/**
 * The rules in force at 临界 step `step` (ascensionStackRows), a line each 「{n}阶：…」.
 * @param {number} step @param {boolean} coop @param {unknown} [config] config.json @returns {string[]}
 */
export function ascensionStackLines(step, coop, config = getConfig()) {
  return ascensionStackRows(step, coop, config).map((row) => t('{n}阶：{rule}', { n: row.step, rule: row.text }));
}
