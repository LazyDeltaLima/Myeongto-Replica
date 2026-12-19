// 커스텀 규칙 설정 창 (maintainer decisions 2026-10-18): the settings of the custom 규칙 모드 — seven tabs (盟约 · 干员 ·
// 回合 · 敌人类型 · 领袖 · 战场 · 进程; 敌人类型 = the 特训敌人 types, maintainer decision 2026-11-15; 回合 = the round count and
// each round's 机变 and enemy effect, maintainer decisions 2026-12-04 / 2026-12-07; 干员 = each operator always out or
// in, maintainer decision 2026-12-18), the preset row on top (ui/customRulesStore.js: 预设 picker, 保存 · 新建 · 改名 · 删除, the count of
// settings that differ from the official ones and the unsaved mark, 复制代码 · 粘贴代码) and 休闲值 / 官方值 / 取消 / 应用.
// The ⚙ of the 规则 switch opens it (ui/ruleset.js): in the lobby it edits the lobby's settings, in a room the host's
// edit the room's (room.setRuleset), anybody else sees them read-only with 保存为我的预设.
// Every setting reaches the match: the match flow (bonds, leader and stage bans, rounds, prep, 目标生命值, the shop pool
// sizes) through its GameData, the battle settings (enemy and leader stats, 限伤, the layer cap) through the spawn mods
// and the spec flags.
//
// The lists come from the season's data (data.js follows the room's season): its bonds, 特训敌人 types, leaders and
// stages; a 规程等级 room (`grade`) compares with that grade's mode, the bond ban counts keep the season's range
// (customBanLimits), and 收录上半战场 shows only where this season's data has those stages.
//
//   openCustomRules({ rules, readonly, roomMode, difficulty, grade, size, players, onApply })   CustomRulesDialog (mounted by the lobby and the room)

import { useEffect, useRef, useState } from '../../vendor/hooks.module.js';
import { html, Icon, Button, Modal, confirmDialog, Roman, roman, Dropdown, TierChip } from './components.js';
import { Img, bondDropdownItems } from './gameComponents.js';
import { skinAvatarUrl } from './skins.js';
import { bondIconUrl, enemyIconUrl, factionIconUrl, lentTypeIconUrl } from './assetUrls.js';
import { createStore, useStore, loadPref, savePref } from '../store.js';
import { data, useData, getMode, localAsset } from '../data.js';
import { copyText } from './clipboard.js';
import { toast } from './toasts.js';
import {
  customRulesStore, setDraft, selectPreset, addPreset, savePreset, renamePreset, deletePreset, presetOf, nextPresetName,
  encodeCustomCode, decodeCustomCode, CUSTOM_NAME_MAX,
} from './customRulesStore.js';
import {
  sanitizeCustom, customDiffs, customRoundPlan, customPrepSeconds, customStagePool, customPoolCount, poolMultipliers, CUSTOM_OFFICIAL, CUSTOM_CASUAL,
  CUSTOM_LIMITS, CUSTOM_FIRST_HALF_STAGES, OFFICIAL_TYPE_COUNT, officialBans, customBanLimits, seasonOfficialOptions, customEnemyRows,
  customPlanMode, customBaseMode, customSpDefault, customSpRound, customSpCards, withCustomRound, enemyEffectStep, enemyEffectBuffs, enemySupplyBuff,
  ENEMY_FOLD_START, customMatchRows, CUSTOM_SP_FAMILIES, CUSTOM_SP_MIN_FAMILIES, customOperators,
} from '../../../shared/ruleset.js';
import { BASE_LABELS, SP_SHORT, weightPct, fxVals } from './customSummary.js';
import { borrowSeasons, fitCustomToSeason, lendableBoss, lendableEffect, lendableStage, lendableType, sameField } from '../../../shared/seasonBorrow.js';
import { seasonInfo } from '../../../shared/seasons.js';
import { modeIdFor, DIFFICULTIES, LARGE_SEATS, LARGE_MIN_PLAYERS, isGrade, gradeDifficulty, largeShareOf } from '../../../shared/constants.js';
import { t, N_ } from '../../../shared/i18n.js';

/** @import { CustomSettings, BanCounts, CustomRound, SpWeights, PlanRound, EffectMode } from '../../../shared/ruleset.js' */
/** @import { Bag } from './gameLogic/shared.js' */
/** @typedef {Readonly<CustomSettings>} Rules */
/** @typedef {Exclude<keyof CustomSettings, 'v'>} RuleSection */
/**
 * What every tab gets (CustomRulesBody's `ctx`): the settings on screen, their setters, the mode record and the
 * official values the settings compare with.
 * @typedef {{ work: Rules, set: (sec: RuleSection, k: string, v: unknown) => void,
 *   setWork: (next: Rules | ((w: Rules) => Rules)) => void, readonly: boolean, solo: boolean, mode: Bag | null, bans: BanCounts | null,
 *   banLimits: ReturnType<typeof customBanLimits>, base: { bans: BanCounts | null, rounds: number | null }, difficulty: string,
 *   size: number, players: number | null, config: Bag | null, modeId: string, graded: boolean }} PaneProps
 */
/** @typedef {Event & { target: HTMLInputElement }} InputEv */

/** @param {...unknown} p */
const cx = (...p) => p.flat().filter(Boolean).join(' ');

/**
 * The tabs: id, name, the settings paths it counts (customDiffs prefixes, `not` the paths another tab counts). The 回合
 * tab keeps the id `enemies` (the stored tab pref) and has the round count of 进程 (maintainer decision 2026-12-07).
 * @type {{ id: string, name: string, micro: string, keys: string[], not?: string[] }[]}
 */
const TABS = [
  { id: 'bonds', name: N_('盟约'), micro: 'BONDS', keys: ['bonds.'] },
  { id: 'ops', name: N_('干员'), micro: 'OPERATORS', keys: ['ops.'] },
  { id: 'enemies', name: N_('回合'), micro: 'ROUNDS', keys: ['enemies.', 'flow.rounds'] },
  { id: 'types', name: N_('敌人类型'), micro: 'ENEMY TYPES', keys: ['types.'] },
  { id: 'bosses', name: N_('敌方领袖'), micro: 'LEADERS', keys: ['bosses.', 'leaders.'] },
  { id: 'stages', name: N_('战场'), micro: 'BATTLEFIELD', keys: ['stages.'] },
  { id: 'flow', name: N_('进程'), micro: 'FLOW', keys: ['flow.', 'pool.'], not: ['flow.rounds'] },
];

/**
 * @typedef {{ open: boolean, seq: number, rules: Rules | null, readonly: boolean, live: (() => unknown) | null,
 *   roomMode: string, difficulty: string, grade: number | null, size?: number, players?: (() => number) | null,
 *   onApply: ((rules: Rules) => void) | null }} DialogState
 */
export const customDialogStore = createStore(/** @type {DialogState} */ ({ open: false, seq: 0, rules: null, readonly: false, live: null, roomMode: 'coop', difficulty: 'FUNNY', grade: null, onApply: null }));

/**
 * Open the settings. `onApply(rules)` runs after 应用 (the lobby picks custom, a room's host sends room.setRuleset).
 * `live` (read-only): a function giving the settings to show now — a room's, which its host may change meanwhile.
 * `size`: the room's seat count (an 8-seat room compares with the 8-player official values — shared/ruleset.js officialBans).
 * `players`: a function giving the seats a room has filled now — an 8-seat room's shop pool follows its head count
 * (PoolSec); without it an 8-seat room shows the full eight.
 * `grade`: a 规程 solo room's 规程等级 (its mode and difficulty are the grade's), null elsewhere.
 * @param {{ rules: unknown, readonly?: boolean, live?: (() => unknown) | null, roomMode?: 'solo'|'coop', difficulty?: string,
 *   grade?: number | null, size?: number, players?: (() => number) | null, onApply?: ((rules: Rules) => void) | null }} opts
 */
export function openCustomRules({ rules, readonly = false, live = null, roomMode = 'coop', difficulty = 'FUNNY', grade = null, size = 4, players = null, onApply = null }) {
  const graded = roomMode === 'solo' && isGrade(grade);
  customDialogStore.set((s) => ({ open: true, seq: s.seq + 1, rules: sanitizeCustom(rules), readonly, live: readonly ? live : null, roomMode,
    difficulty: graded ? gradeDifficulty(/** @type {number} */ (grade)) : DIFFICULTIES.includes(difficulty) ? difficulty : 'FUNNY', grade: graded ? grade : null, size, players, onApply }));
}

export const closeCustomRules = () => customDialogStore.set({ open: false, onApply: null, live: null });

/** The settings dialog (one per screen that has the ⚙; leaving the screen closes it). */
export function CustomRulesDialog() {
  const st = useStore((s) => s, Object.is, customDialogStore);
  useEffect(() => closeCustomRules, []);
  if (!st.open) return null;
  return html`<${CustomRulesBody} key=${st.seq} init=${st.rules} readonly=${st.readonly} live=${st.live} roomMode=${st.roomMode}
    difficulty=${st.difficulty} grade=${st.grade} size=${st.size} players=${st.players ?? null} onApply=${st.onApply} />`;
}

/** @param {number} n */
const fmt = (n) => Number(n).toLocaleString('en-US');

// ---- controls ----------------------------------------------------------------------------------------------------

/**
 * − value + with a typed value; `suffix` after the number (%), `prefix` before it (×); `scale`: the value is shown and
 * typed divided by it, with two decimals (the step multipliers: 120 → ×1.20).
 * @param {{ value: number, min: number, max: number, step?: number, onChange: (v: number) => void, disabled?: boolean,
 *   suffix?: string, prefix?: string, scale?: number, wide?: boolean, testid?: string }} p
 */
function Stepper({ value, min, max, step = 1, onChange, disabled, suffix = '', prefix = '', scale = 1, wide = false, testid }) {
  const [text, setText] = useState(/** @type {string | null} */ (null));
  /** @param {number} v */
  const clamp = (v) => Math.min(max, Math.max(min, Math.round(v)));
  // the value the last click asked for, until the new props arrive: two clicks before a render both count
  const last = useRef({ prop: value, cur: value });
  if (last.current.prop !== value) last.current = { prop: value, cur: value };
  /** @param {number} d */
  const bump = (d) => { const v = clamp(last.current.cur + d); last.current.cur = v; onChange(v); };
  const commit = () => {
    if (text == null) return;
    const v = Number(String(text).replace(/[^\d.-]/g, '')) * scale;
    setText(null);
    if (Number.isFinite(v)) onChange(clamp(v));
  };
  return html`<span class=${cx('crx-step', wide && 'crx-step--wide')} data-testid=${testid}>
    <button type="button" aria-label="−" disabled=${disabled || value <= min} onClick=${() => bump(-step)}><${Icon} name="minus" /></button>
    <input class="num" type="text" inputmode=${scale === 1 ? 'numeric' : 'decimal'} disabled=${disabled}
      value=${text ?? `${prefix}${scale === 1 ? fmt(value) : (value / scale).toFixed(2)}${suffix}`}
      onFocus=${(/** @type {InputEv} */ e) => { setText(scale === 1 ? String(value) : (value / scale).toFixed(2)); requestAnimationFrame(() => e.target.select?.()); }}
      onInput=${(/** @type {InputEv} */ e) => setText(e.target.value)} onBlur=${commit}
      onKeyDown=${(/** @type {KeyboardEvent & InputEv} */ e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }} />
    <button type="button" aria-label="+" disabled=${disabled || value >= max} onClick=${() => bump(step)}><${Icon} name="plus" /></button>
  </span>`;
}

/** @param {{ on: boolean, onChange: (v: boolean) => void, disabled?: boolean, testid?: string }} p */
function Switch({ on, onChange, disabled, testid }) {
  return html`<button type="button" role="switch" aria-checked=${on ? 'true' : 'false'} class=${cx('crx-sw', on && 'is-on')}
    disabled=${disabled} data-testid=${testid} onClick=${() => onChange(!on)}></button>`;
}

/** `onRepeat` runs when the chosen option is pressed again. @param {{ options: { v: string, label: unknown }[], value: string, onChange: (v: string) => void, onRepeat?: (v: string) => void, disabled?: boolean }} p */
function Seg({ options, value, onChange, onRepeat, disabled }) {
  return html`<span class="crx-seg" role="radiogroup">${options.map((o) => html`<button key=${o.v} type="button" role="radio"
    aria-checked=${o.v === value ? 'true' : 'false'} class=${o.v === value ? 'is-on' : ''} disabled=${disabled}
    onClick=${() => (o.v !== value ? onChange(o.v) : onRepeat?.(o.v))}>${o.label}</button>`)}</span>`;
}

/** @param {{ label: unknown, note?: string | null, official?: string | null, children?: unknown, locked?: boolean, cls?: string }} p */
function Row({ label, note, official, children, locked, cls }) {
  return html`<div class=${cx('crx-row', locked && 'is-locked', cls)}>
    <div class="crx-row__l"><span>${label}</span>${note ? html`<em>${note}</em>` : null}</div>
    ${official ? html`<span class="crx-official">${official}</span>` : null}
    ${children}
  </div>`;
}

/** @param {{ title: string, sub?: string | null, children?: unknown }} p */
const Sec = ({ title, sub, children }) => html`<section class="crx-sec">
  <h3 class="crx-sec__h">${title}${sub ? html`<small>${sub}</small>` : null}</h3>
  ${children}
</section>`;

// ---- the dialog --------------------------------------------------------------------------------------------------

/**
 * Custom settings fitted to the season on screen (shared/seasonBorrow.js fitCustomToSeason): its own files (the dialog
 * has them loaded) and the files of the seasons that lend to it, loaded first. `from` = the season a share code names.
 * @param {unknown} rules @param {string | null} from
 */
async function fitToSeason(rules, from) {
  const season = data.season();
  const lenders = borrowSeasons(season).map((sid) => [sid, data.seasonStore(sid)]).filter(([, st]) => st);
  await Promise.all(lenders.flatMap(([, st]) => ['stages', 'factions', 'bosses', 'effects'].map((n) => st.load(n))));
  const own = Object.fromEntries(['bonds', 'bosses', 'stages', 'factions', 'config', 'effects', 'chess', 'backups'].map((n) => [n, data.getRaw(n)]));
  /** @type {[string, { stages?: unknown, factions?: unknown, bosses?: unknown, effects?: unknown }][]} */
  const foreign = lenders.map(([sid, st]) => [sid, { stages: st.getRaw('stages'), factions: st.getRaw('factions'), bosses: st.getRaw('bosses'), effects: st.getRaw('effects') }]);
  return fitCustomToSeason(rules, own, foreign, { season, from });
}

/**
 * @param {{ init: Rules, readonly: boolean, live: (() => unknown) | null, roomMode: string, difficulty: string,
 *   grade: number | null, size: number, players: (() => number) | null, onApply: ((rules: Rules) => void) | null }} p
 */
function CustomRulesBody({ init, readonly, live, roomMode, difficulty, grade, size, players, onApply }) {
  useData('config', 'bonds', 'bosses', 'stages', 'factions', 'assets', 'local', 'effects', 'choices', 'items', 'chess', 'backups');
  const [own, setWork] = useState(init);
  // read-only: what the room has now (its host may change it while this is open)
  const liveRules = useStore(() => (live ? live() : null));
  const work = readonly && liveRules ? sanitizeCustom(liveRules) : own;
  // the room's filled seats now (an 8-seat room's shop pool follows them; people join and leave while this is open)
  const seated = useStore(() => (players ? players() : null));
  const [tab, setTabState] = useState(() => { const v = loadPref('customRules.tab', 'bonds'); return TABS.some((x) => x.id === v) ? v : 'bonds'; });
  const [renaming, setRenaming] = useState(/** @type {string | null} */ (null));
  const [paste, setPaste] = useState(/** @type {{ text: string, copy?: boolean } | null} */ (null));
  const store = useStore((/** @type {ReturnType<typeof customRulesStore.get>} */ s) => s, Object.is, customRulesStore);
  /** @param {string} v */
  const setTab = (v) => { setTabState(v); savePref('customRules.tab', v); };

  const solo = roomMode === 'solo';
  const config = data.get('config');
  const modeId = modeIdFor(solo ? 'solo' : 'coop', difficulty, solo ? grade : null);
  const mode = getMode(modeId);
  const bans = officialBans(config, difficulty, size);
  const banLimits = customBanLimits(config);
  const base = { bans, rounds: Number.isInteger(mode?.lastRound) ? mode.lastRound : null, difficulty: mode?.difficulty ?? null };
  const diffs = customDiffs(work, base);
  /** @param {{ keys: string[], not?: string[] }} tb */
  const tabCount = (tb) => diffs.filter((d) => tb.keys.some((k) => d.startsWith(k)) && !tb.not?.some((k) => d.startsWith(k))).length;
  const active = presetOf(store.active);
  const dirty = !!active && JSON.stringify(active.rules) !== JSON.stringify(work);

  /**
   * set(section, key, value) — every edit goes through sanitizeCustom
   * @param {RuleSection} sec
   * @param {string} k
   * @param {unknown} v
   */
  const set = (sec, k, v) => setWork((w) => sanitizeCustom({ ...w, [sec]: { ...w[sec], [k]: v } }));

  const close = closeCustomRules;
  const apply = () => {
    setDraft(work);
    try { onApply?.(work); } finally { close(); }
  };
  const save = () => {
    // @ts-expect-error 'ok' is not a toast kind (ui/toasts.js TOAST_KINDS): the toast shows as 'info'
    if (active) { savePreset(active.id, work); toast(t('已保存预设「{name}」', { name: active.name }), 'ok'); return; }
    newPreset();
  };
  const newPreset = (name = nextPresetName(t('预设'))) => {
    const id = addPreset(name, work);
    // @ts-expect-error 'ok' is not a toast kind (ui/toasts.js TOAST_KINDS): the toast shows as 'info'
    if (id) toast(t('已保存预设「{name}」', { name: presetOf(id)?.name ?? name }), 'ok');
    else toast(t('预设已满，请先删除不用的预设'), 'warn');
  };
  const remove = async () => {
    if (!active) return;
    const ok = await confirmDialog({ title: t('删除预设'), text: t('确定删除预设「{name}」吗？', { name: active.name }), okText: t('删除'), danger: true });
    if (ok) deletePreset(active.id);
  };
  /** @param {string} id */
  const pick = (id) => {
    const rules = selectPreset(id || null);
    if (rules) setWork(rules);
  };
  const copyCode = async () => {
    const code = await encodeCustomCode(work, data.season());
    // @ts-expect-error 'ok' is not a toast kind (ui/toasts.js TOAST_KINDS): the toast shows as 'info'
    if (await copyText(code)) toast(t('已复制规则代码'), 'ok');
    else setPaste({ text: code, copy: true });
  };
  const readCode = async () => {
    const r = await decodeCustomCode(paste?.text);
    if (!r.ok) { toast(t('无法读取这个规则代码'), 'error'); return; }
    // a code made in another season names its bonds, leaders, stages and types: keep what this season can use
    const { rules, dropped } = await fitToSeason(r.rules, r.season);
    setWork(rules);
    setPaste(null);
    if (r.newer) toast(t('已读取规则代码（来自更新的版本，本版本没有的设置保持官方值）'), 'warn');
    else if (dropped) toast(t('已读取规则代码（本赛季用不到的 {n} 项设置已去除）', { n: dropped }), 'warn');
    // @ts-expect-error 'ok' is not a toast kind (ui/toasts.js TOAST_KINDS): the toast shows as 'info'
    else toast(t('已读取规则代码'), 'ok');
  };
  const saveMine = () => newPreset(nextPresetName(t('房间规则')));

  const presetRow = readonly
    ? html`<div class="crx-presets">
        <span class="crx-ro">${t('由创建者设置 · 仅可查看')}</span>
        <span class="crx-presets__sp"></span>
        <span class="crx-diff" data-testid="custom-diff-count">${t('与官方不同的设置 {n} 项', { n: diffs.length })}</span>
        <${Button} variant="secondary" size="sm" icon="copy" onClick=${saveMine}>${t('保存为我的预设')}<//>
      </div>`
    : html`<div class="crx-presets">
        <span class="crx-presets__k">${t('预设')}</span>
        ${renaming != null
          ? html`<input class="crx-name" type="text" maxLength=${CUSTOM_NAME_MAX} value=${renaming} data-autofocus
              onInput=${(/** @type {InputEv} */ e) => setRenaming(e.target.value)}
              onKeyDown=${(/** @type {KeyboardEvent & InputEv} */ e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } if (e.key === 'Escape') { e.stopPropagation(); setRenaming(null); } }}
              onBlur=${() => { if (active && renaming != null) renamePreset(active.id, renaming); setRenaming(null); }} />`
          : html`<${Dropdown} class="crx-presetsel" ariaLabel=${t('预设')} value=${active ? active.id : ''} set=${false} data-testid="custom-preset-select"
              onChange=${(/** @type {string} */ v) => pick(v)}
              items=${[{ value: '', label: t('（未选择预设）') }, ...store.presets.map((p) => ({ value: p.id, label: p.name }))]} />`}
        <${Button} variant="secondary" size="sm" icon="check" class="crx-hi" onClick=${save}>${t('保存')}<//>
        <${Button} variant="secondary" size="sm" icon="plus" class="crx-wide" onClick=${() => newPreset()}>${t('新建预设')}<//>
        <${Button} variant="secondary" size="sm" icon="edit" class="crx-wide" disabled=${!active} onClick=${() => setRenaming(active?.name ?? '')}>${t('改名')}<//>
        <${Button} variant="secondary" size="sm" icon="trash" class="crx-wide crx-danger" disabled=${!active} onClick=${remove}>${t('删除')}<//>
        <span class="crx-presets__sp"></span>
        <span class="crx-diff" data-testid="custom-diff-count">${t('与官方不同的设置 {n} 项', { n: diffs.length })}${dirty ? html` · ${t('未保存')} <i class="crx-dot"></i>` : null}</span>
        <${Button} variant="secondary" size="sm" icon="copy" onClick=${copyCode}>${t('复制代码')}<//>
        <${Button} variant="secondary" size="sm" icon="paste" onClick=${() => setPaste({ text: '' })}>${t('粘贴代码')}<//>
      </div>`;

  const pasteRow = paste ? html`<div class="crx-paste">
      <textarea rows="2" class="num" readonly=${!!paste.copy} value=${paste.text} placeholder=${t('在此粘贴规则代码')} data-autofocus
        onInput=${(/** @type {Event & { target: HTMLTextAreaElement }} */ e) => setPaste({ text: e.target.value })} onFocus=${(/** @type {Event & { target: HTMLTextAreaElement }} */ e) => paste.copy && e.target.select()}></textarea>
      ${paste.copy ? html`<span class="crx-note">${t('无法自动复制，请手动复制上面的代码')}</span>`
        : html`<${Button} variant="primary" size="sm" icon="check" disabled=${!paste.text.trim()} onClick=${readCode}>${t('读取')}<//>`}
      <${Button} variant="secondary" size="sm" icon="close" onClick=${() => setPaste(null)}>${t('关闭窗口')}<//>
    </div>` : null;

  const ctx = { work, set, readonly, solo, mode, bans, banLimits, base, difficulty, size, players: seated, config, setWork, modeId, graded: grade != null };
  const Pane = PANES[tab];

  const actions = readonly
    ? html`<span class="crx-foot__sp"></span><${Button} variant="primary" onClick=${close}>${t('关闭窗口')}<//>`
    : html`<${Button} variant="secondary" size="sm" icon="refresh" onClick=${() => setWork(CUSTOM_CASUAL)}>${t('设为休闲值')}<//>
      <${Button} variant="secondary" size="sm" icon="refresh" onClick=${() => setWork(CUSTOM_OFFICIAL)}>${t('设为官方值')}<//>
      <span class="crx-foot__sp"></span>
      <${Button} variant="secondary" onClick=${close}>${t('取消')}<//>
      <${Button} variant="primary" icon="check" onClick=${apply} data-testid="custom-apply">${t('应用此规则')}<//>`;

  return html`<${Modal} open=${true} title=${t('自定义规则')} micro="CUSTOM RULES" onClose=${close} class="crx" closeOnBackdrop=${false} actions=${actions}>
    ${presetRow}${pasteRow}
    <div class="crx-main">
      <nav class="crx-tabs" role="tablist">${TABS.map((tb) => {
        const n = tabCount(tb);
        return html`<button key=${tb.id} type="button" role="tab" aria-selected=${tab === tb.id ? 'true' : 'false'} data-tab=${tb.id}
          class=${cx('crx-tab', tab === tb.id && 'is-on')} onClick=${() => setTab(tb.id)}>
          <span>${t(tb.name)}<small>${tb.micro}</small></span>${n ? html`<b class="num">${n}</b>` : null}
        </button>`;
      })}</nav>
      <div class="crx-pane" role="tabpanel" data-pane=${tab}>${config ? html`<${Pane} ...${ctx} />` : null}</div>
    </div>
  <//>`;
}

// ---- tabs --------------------------------------------------------------------------------------------------------

/** @type {Readonly<Record<string, string>>} */
const PICK_LABELS = { random: N_('随机'), ban: N_('禁用'), allow: N_('允许') };

/** @param {PaneProps} p */
function BondsPane({ work, set, readonly, mode, bans, banLimits }) {
  const m = data.get('assets');
  const inactive = new Set(Array.isArray(mode?.inactiveBondIds) ? mode.inactiveBondIds : []);
  const all = data.list('bonds') || [];
  const core = all.filter((b) => b.isCore && b.weight > 0);
  const addon = all.filter((b) => !b.isCore && b.weight > 0);
  const fixed = all.filter((b) => !(b.weight > 0));
  const pick = work.bonds.pick;
  /**
   * @param {string} id
   * @param {string} v
   */
  const setPick = (id, v) => {
    const next = { ...pick };
    if (v === 'random') delete next[id]; else next[id] = v;
    set('bonds', 'pick', next);
  };
  /**
   * @param {Bag} b
   * @param {boolean} [lock]
   */
  const card = (b, lock) => {
    const v = lock ? null : pick[b.bondId] || 'random';
    const off = inactive.has(b.bondId);
    return html`<div key=${b.bondId} class=${cx('crx-bond', v === 'ban' && 'is-ban', v === 'allow' && 'is-allow', (lock || off) && 'is-lock')} data-bond=${b.bondId}>
      <${Img} src=${bondIconUrl(m, b.bondId)} class="crx-bond__i" />
      <span class="crx-bond__n">${b.name}</span>
      ${lock ? html`<span class="crx-official">${t('不参与抽取')}</span>`
        : off ? html`<span class="crx-official">${t('本难度未启用')}</span>`
        : html`<span class="crx-tri" role="radiogroup">${['random', 'ban', 'allow'].map((k) => html`<button key=${k} type="button" role="radio"
            aria-checked=${v === k ? 'true' : 'false'} class=${v === k ? `on-${k}` : ''} disabled=${readonly}
            onClick=${() => setPick(b.bondId, k)}>${t(PICK_LABELS[k])}</button>`)}</span>`}
    </div>`;
  };
  const nBan = Object.values(pick).filter((v) => v === 'ban').length;
  const nAllow = Object.values(pick).filter((v) => v === 'allow').length;
  const coreN = work.bonds.banCore ?? bans?.core ?? 0;
  const addonN = work.bonds.banAddon ?? bans?.addon ?? 0;
  return html`
    <${Sec} title=${t('盟约禁用抽取')} sub=${t('每局随机禁用的盟约数 — 只从设为「随机」的盟约中抽取')}>
      <${Row} label=${t('核心盟约随机禁用')} official=${t('难度默认 {n}', { n: bans?.core ?? 0 })}>
        <${Stepper} value=${coreN} min=${banLimits.core[0]} max=${banLimits.core[1]} disabled=${readonly} testid="custom-ban-core"
          onChange=${(/** @type {number} */ v) => set('bonds', 'banCore', v === (bans?.core ?? null) ? null : v)} />
      <//>
      <${Row} label=${t('附加盟约随机禁用')} official=${t('难度默认 {n}', { n: bans?.addon ?? 0 })}>
        <${Stepper} value=${addonN} min=${banLimits.addon[0]} max=${banLimits.addon[1]} disabled=${readonly}
          onChange=${(/** @type {number} */ v) => set('bonds', 'banAddon', v === (bans?.addon ?? null) ? null : v)} />
      <//>
      <${Row} label=${t('解除盟约层数上限')} note=${t('官方规则下每个盟约最多 999 层 — 解除后没有上限')} official=${t('官方：{n}', { n: 999 })}>
        <${Switch} on=${work.bonds.noLayerCap} disabled=${readonly} onChange=${(/** @type {boolean} */ v) => set('bonds', 'noLayerCap', v)} />
      <//>
    <//>
    <${Sec} title=${t('逐个盟约设置')}>
      <div class="crx-legend"><span><i class="lg-r"></i>${t('随机：交给抽取')}</span><span><i class="lg-b"></i>${t('禁用：每局缺席')}</span><span><i class="lg-a"></i>${t('允许：不会被抽为缺席')}</span></div>
      <div class="crx-note">${t('核心盟约（{n}）', { n: core.length })}</div>
      <div class="crx-bonds">${core.map((b) => card(b))}</div>
      <div class="crx-note">${t('附加盟约（{n}）', { n: addon.length })}</div>
      <div class="crx-bonds">${addon.map((b) => card(b))}</div>
      <div class="crx-note">${t('不参与官方抽取的盟约（{n}）', { n: fixed.length })}</div>
      <div class="crx-bonds">${fixed.map((b) => card(b, true))}</div>
      <div class="crx-note">${t('始终禁用 {b} · 始终允许 {a} · 随机 {r}（其中核心 {c} · 附加 {d} 个缺席）— 只有缺席盟约的干员不会出现在商店和自选中',
        { b: nBan, a: nAllow, r: core.length + addon.length - nBan - nAllow, c: coreN, d: addonN })}</div>
    <//>`;
}

// ---- 干员: each operator always out or in (maintainer decision 2026-12-18) ----------------------------------------

/** An operator's setting (ops.pick; absent = 默认: its bonds decide). @type {Readonly<Record<string, string>>} */
const OP_PICK_LABELS = { def: N_('默认'), ban: N_('禁用'), allow: N_('允许') };
const OP_TIERS = [1, 2, 3, 4, 5, 6];

/**
 * The 干员 tab: the season's shop operators by tier and its 自选 picks (shared/ruleset.js customOperators), each 默认 /
 * 禁用 / 允许 (ops.pick — shared/seasons.js operatorOff), filtered by tier and bond (the shared Dropdown, their counts
 * following the other filter), 全部 / 已更改 and a name search.
 * @param {PaneProps} p
 */
function OpsPane({ work, set, readonly }) {
  const m = data.get('assets');
  const [tier, setTier] = useState('');
  const [bond, setBond] = useState('');
  const [onlySet, setOnlySet] = useState(false);
  const [query, setQuery] = useState('');
  const pick = work.ops.pick;
  const ops = customOperators(data.get('chess'), data.get('backups'));
  /** @param {string} id @param {string} v */
  const setPick = (id, v) => {
    const next = { ...pick };
    if (v === 'def') delete next[id]; else next[id] = v;
    set('ops', 'pick', next);
  };
  /** @typedef {ReturnType<typeof customOperators>[number]} Op */
  /** @param {Op} o @param {string} tv */
  const inTier = (o, tv) => !tv || (tv === 'diy' ? o.tier == null : String(o.tier) === tv);
  /** @param {Op} o @param {string} bv */
  const inBond = (o, bv) => !bv || o.bonds.includes(bv);
  const q = query.trim().toLowerCase();
  const shown = ops.filter((o) => inTier(o, tier) && inBond(o, bond) && (!onlySet || Object.hasOwn(pick, o.charId)) && (!q || o.name.toLowerCase().includes(q)));
  const byBond = ops.filter((o) => inBond(o, bond));
  const byTier = ops.filter((o) => inTier(o, tier));
  const bonds = (data.list('bonds') || []).filter((b) => ops.some((o) => o.bonds.includes(String(b.bondId))));
  const tierItems = [{ value: '', label: t('全部阶级'), n: byBond.length },
    ...OP_TIERS.map((n) => ({ value: String(n), label: t('{tier}阶', { tier: n }), n: byBond.filter((o) => o.tier === n).length,
      icon: () => html`<${TierChip} tier=${n} size="sm" class="dd__i" />` })),
    { value: 'diy', label: t('自选干员'), n: byBond.filter((o) => o.tier == null).length }];
  const bondItems = bondDropdownItems(m, bonds, { count: (id) => byTier.filter((o) => o.bonds.includes(id)).length });
  /** @param {Op} o */
  const card = (o) => {
    const v = pick[o.charId] || 'def';
    return html`<div key=${o.charId} class=${cx('crx-bond', 'crx-op', v === 'ban' && 'is-ban', v === 'allow' && 'is-allow')} data-op=${o.charId}>
      <${Img} src=${skinAvatarUrl(m, { charId: o.charId, assets: o.avatar ? { avatar: o.avatar } : undefined }, { own: true })} class="crx-bond__i" />
      <span class="crx-op__b">
        <span class="crx-bond__n">${o.name}</span>
        <span class="crx-op__bonds">${o.bonds.map((b) => html`<${Img} key=${b} src=${bondIconUrl(m, b)} />`)}</span>
      </span>
      <span class="crx-tri" role="radiogroup" aria-label=${o.name}>${['def', 'ban', 'allow'].map((k) => html`<button key=${k} type="button" role="radio"
        aria-checked=${v === k ? 'true' : 'false'} class=${v === k ? `on-${k === 'def' ? 'random' : k}` : ''} disabled=${readonly}
        onClick=${() => setPick(o.charId, k)}>${t(OP_PICK_LABELS[k])}</button>`)}</span>
    </div>`;
  };
  /** @param {string} title @param {Op[]} list @param {string} key */
  const group = (title, list, key) => (list.length ? html`<div key=${key} class="crx-opgrp" data-group=${key}>
      <div class="crx-note">${title}</div>
      <div class="crx-bonds crx-ops">${list.map(card)}</div>
    </div>` : null);
  const nBan = Object.values(pick).filter((v) => v === 'ban').length;
  const nAllow = Object.values(pick).filter((v) => v === 'allow').length;
  const diy = shown.filter((o) => o.tier == null);
  return html`<${Sec} title=${t('逐个干员设置')} sub=${t('与盟约禁用分开，逐个设定')}>
    <div class="crx-legend"><span><i class="lg-r"></i>${t('默认：盟约全部缺席时不出现')}</span><span><i class="lg-b"></i>${t('禁用：每局都不出现')}</span><span><i class="lg-a"></i>${t('允许：盟约缺席也会出现')}</span></div>
    <div class="crx-opbar">
      <${Dropdown} class="crx-opsel" ariaLabel=${t('按阶级筛选')} value=${tier} onChange=${setTier} items=${tierItems} data-testid="custom-op-tier" />
      <${Dropdown} class="crx-opsel" ariaLabel=${t('按盟约筛选')} value=${bond} onChange=${setBond} items=${bondItems} data-testid="custom-op-bond" />
      <${Seg} options=${[{ v: 'all', label: t('全部') }, { v: 'set', label: t('已更改 {n}', { n: nBan + nAllow }) }]} value=${onlySet ? 'set' : 'all'}
        onChange=${(/** @type {string} */ v) => setOnlySet(v === 'set')} />
      <input class="crx-name" type="search" value=${query} placeholder=${t('搜索干员名')} aria-label=${t('搜索干员名')} maxLength="24"
        onInput=${(/** @type {InputEv} */ e) => setQuery(e.target.value)} />
    </div>
    ${OP_TIERS.map((n) => group(t('商店 {tier}阶（{n}）', { tier: n, n: shown.filter((o) => o.tier === n).length }), shown.filter((o) => o.tier === n), `t${n}`))}
    ${group(t('自选干员（{n}）— 禁用后无法在确定自选编队中选择', { n: diy.length }), diy, 'diy')}
    ${shown.length ? null : html`<div class="crx-note crx-opnone">${t('没有符合条件的干员')}</div>`}
    <div class="crx-note crx-opsum">${t('始终禁用 {b} 名 · 始终允许 {a} 名', { b: nBan, a: nAllow })}</div>
  <//>`;
}

// ---- 回合: the round count and each round's 机变 and enemy effect (maintainer decisions 2026-12-04 / 2026-12-07) -----

/**
 * The ENEMY effect families by the head of their raw names (effects.json) and their short names on the strip (a
 * family's numeral follows; 急行军 keeps its name).
 */
const FX_FAMILIES = [
  { id: 'tac', head: '攻坚装备', short: N_('战术') }, // i18n-ignore: effects.json raw name heads
  { id: 'sup', head: '补给线', short: N_('补给') }, // i18n-ignore: effects.json raw name heads
  { id: 'march', head: '急行军', short: '' }, // i18n-ignore: effects.json raw name heads
];

/**
 * The ENEMY effects a round of the editor may take (effects.json as getRaw reads it): the season's own, then those only
 * another public season has (maintainer request 2026-12-12, shared/seasonBorrow.js — marked `borrowed: <season>` as
 * the match's data marks them once the room borrows them; their files are fetched, and the dialog re-renders when they
 * arrive). An id both seasons have is the own season's record.
 * @returns {Record<string, Bag>}
 */
function editorEffects() {
  const out = { .../** @type {Record<string, Bag>} */ (data.getRaw('effects') || {}) };
  for (const sid of borrowSeasons(data.season())) {
    const st = data.seasonStore(sid);
    st?.load('effects');
    for (const [id, e] of Object.entries(st?.getRaw('effects') || {})) if (!Object.hasOwn(out, id) && lendableEffect(e)) out[id] = { ...e, borrowed: sid };
  }
  return out;
}

/**
 * A season's ENEMY effect as the round editor shows it: its name, family, numeral and what it changes (the match's
 * own fold, shared/ruleset.js enemyEffectStep — `count`: its max_hp is a 补给线 share the 器物 hit-count keys skip),
 * and `season`, the season that lends it (null: the room's own).
 * @typedef {{ id: string, name: string, fam: string, roman: string, atk: number, hp: number, speed: number, aspdAdd: number, count: boolean, season: string | null }} FxInfo
 */
/** @param {unknown} raw effects.json as the data has it (editorEffects) @returns {FxInfo[]} */
function fxInfos(raw) {
  const buffs = enemyEffectBuffs(raw), supplyOf = enemySupplyBuff(raw);
  const all = raw && typeof raw === 'object' ? Object.entries(/** @type {Record<string, Bag>} */ (raw)) : [];
  return all.filter(([, e]) => e?.effectType === 'ENEMY').map(([id, e]) => {
    const rawName = String(e.name ?? id);
    const fam = FX_FAMILIES.find((f) => rawName.startsWith(f.head)) ?? FX_FAMILIES[0];
    const f = enemyEffectStep(ENEMY_FOLD_START, id, buffs, supplyOf);
    const season = typeof e.borrowed === 'string' ? e.borrowed : null;
    const name = (season ? data.seasonStore(season)?.lookup('effects', id)?.name : null) ?? data.lookup('effects', id)?.name ?? rawName;
    return { id, name, fam: fam.id, roman: rawName.slice(fam.head.length).trim(),
      atk: f.atk, hp: f.hp, speed: f.speed, aspdAdd: f.aspdAdd, count: fam.id === 'tac' && f.supplyHp !== 1, season };
  });
}

/**
 * A round's entry of an official order (config.json enemyEffects: an effect id, or a round's own share no single effect
 * gives — 盟约 多人终极 6 / 7 / 13 / 14, maintainer decision 2026-12-04 5) as the editor names it: full name, values, short.
 * @param {unknown} e @param {Map<string, FxInfo>} byId
 */
function entryText(e, byId) {
  if (typeof e === 'string') {
    const f = byId.get(e);
    if (!f) return { name: e, vals: '', short: e };
    const fam = FX_FAMILIES.find((x) => x.id === f.fam);
    return { name: f.name, vals: fxVals(f), short: fam?.short ? `${t(fam.short)}${f.roman ? ` ${f.roman}` : ''}` : f.name };
  }
  const o = e && typeof e === 'object' ? /** @type {Record<string, unknown>} */ (e) : {};
  const n = (/** @type {string} */ k) => (typeof o[k] === 'number' ? /** @type {number} */ (o[k]) : 1);
  return { name: t('官方值'), vals: [n('atk') !== 1 && t('攻击力 ×{v}', { v: n('atk').toFixed(2) }), n('hp') !== 1 && t('生命值 ×{v}', { v: n('hp').toFixed(2) })].filter(Boolean).join(t('、')), short: t('官方值') };
}

/** The most round cells one row of the wide strip holds: the official length (14 rounds and the 隐秘核心) fits one row. */
const STRIP_ROW = 15;

/**
 * 回合:the round count (moved from 进程), the base order and the round strip with the picked round's editor — its 机变
 * (none / 随机 with the weights folded under 编辑权重 / one family) and its enemy effect (the picker) —, the rounds set by
 * hand with 还原, and the cumulative multipliers (CumSec). Every edit of a round goes through withCustomRound with the round's defaults (the
 * base order's effect, customSpDefault's kind and weights): a default is never stored.
 * @param {PaneProps} p
 */
function RoundsPane({ work, set, setWork, readonly, mode, base, config, modeId, graded }) {
  const [sel, setSel] = useState(1);
  const [wOpen, setWOpen] = useState(0);
  const [picking, setPicking] = useState(false);
  if (!mode) return null;
  const modes = config?.modes;
  const rawFx = editorEffects();
  const choices = data.get('choices');
  const schedule = data.getRaw('choices')?.schedule;
  const infos = fxInfos(rawFx);
  const byId = new Map(infos.map((f) => [f.id, f]));
  const enemies = work.enemies;
  const set0 = /** @type {Record<string, CustomRound>} */ (enemies.rounds);
  const plan = customRoundPlan(customPlanMode(mode, modes, enemies.base), work.flow.rounds);
  const baseMode = customBaseMode(mode, modes, enemies.base);
  const rows = customEnemyRows(mode, modes, rawFx, enemies, plan);
  const n = plan.rounds.length;
  /** @type {{ r: number, pr: { src: number, fx: number[], kind?: string }, place: string }[]} */
  const cells = [...plan.rounds.map((pr, i) => ({ r: i + 1, pr, place: pr.kind })), ...(plan.hidden ? [{ r: n + 1, pr: plan.hidden, place: 'hidden' }] : [])];
  const cellOf = (/** @type {number} */ r) => cells.find((c) => c.r === r) ?? null;
  const pick = cellOf(sel) ? sel : 1;
  /** the base order's entries the round adds @param {{ fx: number[] }} pr */
  const baseEntries = (pr) => (baseMode ? pr.fx.map((s) => baseMode.enemyEffects?.[s] ?? null).filter((e) => e != null) : []);
  /** the round's default effect: one id, '' for none, undefined when no single effect gives it @param {{ fx: number[] }} pr */
  const dfltFx = (pr) => { const e = baseEntries(pr); return !e.length ? '' : e.length === 1 && typeof e[0] === 'string' ? e[0] : undefined; };
  /** @param {number} r */
  const spDefault = (r) => customSpDefault(schedule, modes, modeId, enemies.base, plan, r);
  /** @param {number} r @returns {CustomRound} */
  const dfltOf = (r) => {
    const c = cellOf(r), d = spDefault(r);
    /** @type {CustomRound} */
    const o = {};
    const fx = c ? dfltFx(c.pr) : undefined;
    if (fx !== undefined) o.fx = fx;
    if (d) { o.sp = d.sp; o.w = /** @type {Record<string, number>} */ (/** @type {unknown} */ (d.w)); }
    return o;
  };
  /** @param {number} r @param {CustomRound} patch */
  const edit = (r, patch) => setWork((w) => sanitizeCustom({ ...w, enemies: { ...w.enemies, rounds: withCustomRound(w.enemies.rounds, r, patch, dfltOf(r)) } }));
  /** @param {string} f */
  const famName = (f) => String(choices?.families?.[f]?.name ?? f);
  /** @param {string} k */
  const kindName = (k) => (k === '' ? t('无') : k === 'random' ? t('随机') : famName(k));
  /** @param {SpWeights} w @param {boolean} [short] */
  const wText = (w, short = false) => {
    const W = /** @type {Record<string, number>} */ (/** @type {unknown} */ (w)), p = weightPct(W);
    return CUSTOM_SP_FAMILIES.filter((f) => W[f] > 0).map((f) => `${short ? t(SP_SHORT[f]) : famName(f)} ${p[f]} %`).join(' · ');
  };
  /** where the default 随机 weights come from @param {{ sp: string, from: number | null }} dd @param {number} src */
  const wBase = (dd, src) => (dd.sp === 'random' && dd.from === src ? t('官方比例')
    : dd.from ? t('默认 = 第 {n} 回合官方', { n: dd.from }) : t('默认（本难度没有官方随机）'));
  /** @param {number} r @returns {SpWeights | null} */
  const weightsOf = (r) => { const d = spDefault(r); return d ? /** @type {SpWeights} */ (/** @type {unknown} */ (set0[r]?.w)) ?? d.w : null; };
  /** the round's 机变 kind now ('' none) @param {number} r */
  const kindOf = (r) => customSpRound(schedule, modes, modeId, enemies, plan, r)?.kind ?? '';
  /** @param {number} r */
  const fxNow = (r) => { const c = cellOf(r); const o = set0[r]?.fx; return o !== undefined ? (o ? [o] : []) : c ? baseEntries(c.pr) : []; };
  /** @param {unknown[]} list */
  const fxName = (list) => (list.length ? list.map((e) => entryText(e, byId).name).join(' + ') : t('无效果'));
  /** @param {unknown[]} list */
  const fxFull = (list) => (list.length ? list.map((e) => { const x = entryText(e, byId); return x.vals ? `${x.name} (${x.vals})` : x.name; }).join(' + ') : t('无效果'));
  /**
   * 道具补给 and 机密商店 side by side (maintainer request 2026-12-07: their official texts are the same): the items a card
   * of round `r` holds, from the official round it is built as (customSpCards) — 道具补给 its `supplyTiers`, 机密商店 the
   * `shopDraft` slots at the rounds the draft lists, else any tier (server/match/choices.js buildCards). '' when a family
   * has no official round to read.
   * @param {number} r
   */
  const itemLine = (r) => {
    const rawCh = data.getRaw('choices');
    const span = (/** @type {number[]} */ ns) => { const lo = Math.min(...ns), hi = Math.max(...ns); return lo === hi ? roman(lo) : `${roman(lo)}–${roman(hi)}`; };
    const at = (/** @type {string} */ f) => customSpCards(schedule, modes, modeId, enemies.base, plan, r, f);
    const sup = at('supply'), shop = at('shop');
    if (!sup || !shop) return '';
    const st = schedule?.[sup.mode]?.rounds?.[String(sup.round)]?.supplyTiers;
    const supply = Array.isArray(st) && st.length === 2 ? t('{a}阶装备', { a: span(st) }) : '';
    const sd = rawCh?.shopDraft;
    /** @type {string[][]} the keys of each slot (tiers, `coin`) */
    const slots = Array.isArray(sd?.slots) && (!Array.isArray(sd.rounds) || sd.rounds.includes(shop.round))
      ? sd.slots.map((/** @type {Record<string, unknown>} */ x) => Object.keys(x ?? {})) : [];
    const tiers = (/** @type {string[][]} */ list) => list.flat().map(Number).filter((n) => Number.isInteger(n) && n > 0);
    const top = tiers(slots.filter((ks) => ks.length === 1)), rest = slots.filter((ks) => ks.length > 1);
    const coin = rest.some((ks) => ks.includes('coin')) && typeof sd?.coin === 'string' ? data.lookup('items', sd.coin)?.name ?? '' : '';
    const shopText = !slots.length ? t('{a}阶装备', { a: span([1, 6]) })
      : top.length && tiers(rest).length ? (coin ? t('以{a}阶为主，其余为{b}阶装备或{coin}', { a: span(top), b: span(tiers(rest)), coin })
        : t('以{a}阶为主，其余为{b}阶装备', { a: span(top), b: span(tiers(rest)) }))
      : t('{a}阶装备', { a: span(tiers(slots)) });
    return supply ? t('道具补给：{supply} / 机密商店：{shop}', { supply, shop: shopText }) : '';
  };
  /** @param {number} r */
  const placeName = (r) => { const c = cellOf(r); return c?.place === 'boss' ? t('最终攻势') : c?.place === 'hidden' ? t('隐秘核心') : ''; };

  // ---- the base order
  const bases = ['FUNNY', 'NORMAL', 'HARD', 'ABYSS'].filter((d) => d === mode.difficulty
    || Object.values(/** @type {Record<string, Bag>} */ (modes || {})).some((m) => m?.type === mode.type && m?.difficulty === d));
  const baseOpts = [...bases, 'none'].map((v) => ({ v, label: t(BASE_LABELS[v]) }));
  const own = String(mode.difficulty ?? '');
  const official = base.rounds ?? 14;

  // ---- the strip
  const strip = cells.map(({ r, pr, place }) => {
    const k = place === 'boss' || place === 'hidden' ? '' : kindOf(r);
    const fx = fxNow(r);
    const label = placeName(r);
    return html`<button key=${r} type="button" data-round=${r} aria-pressed=${r === pick ? 'true' : 'false'}
        class=${cx(`k-${place === 'boss' || place === 'hidden' ? place : k ? 'sp' : 'normal'}`, set0[r] && 'is-over', r === pick && 'is-sel')}
        onClick=${() => { setSel(r); setWOpen(0); }}>
      <b>${r}${label ? ` ${label}` : ''}${place === 'ext' ? html`<small> ←${pr.src}</small>` : null}</b>
      <i>${k === '' ? '\u00a0' : k === 'random' ? t('随机') : t(SP_SHORT[k])}</i>
      <small>${fx.length ? fx.map((e) => entryText(e, byId).short).join('+') : '—'}</small>
    </button>`;
  });
  // a wide screen keeps the cells on rows of at most STRIP_ROW, split evenly (20 rounds: 11 + 10), so a long effect name
  // is not cut; the narrow layout lets the cells wrap by itself (custom-rules.css: the rows there are display: contents)
  const perRow = Math.ceil(strip.length / Math.ceil(strip.length / STRIP_ROW));
  const stripRows = Array.from({ length: Math.ceil(strip.length / perRow) }, (_, i) => strip.slice(i * perRow, (i + 1) * perRow));

  // ---- the picked round's editor
  const c = /** @type {NonNullable<ReturnType<typeof cellOf>>} */ (cellOf(pick));
  const d = spDefault(pick);
  const k = d ? kindOf(pick) : '';
  const o = set0[pick] || {};
  const prev = pick > 1 ? rows.rounds[pick - 2] : null;
  const wNow = weightsOf(pick);
  const wEdited = !!o.w;
  const live = wNow ? CUSTOM_SP_FAMILIES.filter((f) => /** @type {Record<string, number>} */ (/** @type {unknown} */ (wNow))[f] > 0) : [];
  const wSrc = !d ? '' : wEdited ? t('修改后的比例') : wBase(d, c.pr.src);
  const kOpts = ['', 'random', ...CUSTOM_SP_FAMILIES].map((v) => ({ v, label: kindName(v) }));
  const items = k === 'supply' || k === 'shop' || (k === 'random' && wOpen === pick) ? itemLine(pick) : '';
  const weightBlock = d && k === 'random' && wNow ? html`<div class="crx-wline">
      <span class=${cx('crx-wline__t', wEdited && 'is-over')}>${wSrc} · ${wText(wNow)}${wEdited ? html` <i class="crx-dot"></i>` : null}</span>
      <${Button} variant="secondary" size="sm" class="crx-undo" onClick=${() => setWOpen(wOpen === pick ? 0 : pick)} data-testid="custom-weights-toggle">${wOpen === pick ? t('收起') : t('编辑权重')}<//>
    </div>
    ${wOpen === pick ? html`<div class="crx-row crx-wrow">
      <div class="crx-row__l"><span>${t('随机权重')}${wEdited ? html` <i class="crx-dot"></i>` : null}</span><em>${t('按这个比例抽取四种类型 · 0 为不出现')}</em></div>
      <span class="crx-official">${wBase(d, c.pr.src)}: ${wText(d.w, true)}</span>
      ${wEdited ? html`<${Button} variant="secondary" size="sm" icon="refresh" class="crx-undo" disabled=${readonly} onClick=${() => edit(pick, { w: undefined })}>${t('还原')}<//>` : null}
      <div class="crx-wgrid">${CUSTOM_SP_FAMILIES.map((f) => {
        const W = /** @type {Record<string, number>} */ (/** @type {unknown} */ (wNow)), D = /** @type {Record<string, number>} */ (/** @type {unknown} */ (d.w));
        const over = W[f] !== D[f];
        return html`<div key=${f} class=${cx('crx-w', over && 'is-over', !W[f] && 'is-zero')} data-family=${f}>
          <span class="crx-w__n">${famName(f)}${over ? html` <i class="crx-dot"></i>` : null}</span>
          <${Stepper} value=${W[f]} min=${W[f] > 0 && live.length <= CUSTOM_SP_MIN_FAMILIES ? 1 : CUSTOM_LIMITS.weight[0]} max=${CUSTOM_LIMITS.weight[1]} disabled=${readonly}
            testid=${`custom-weight-${f}`} onChange=${(/** @type {number} */ v) => edit(pick, { w: { ...W, [f]: v } })} />
          <span class="crx-w__p">${weightPct(W)[f]} %</span>
        </div>`;
      })}</div>
      ${items ? html`<div class="crx-note crx-wnote" data-testid="custom-item-line">${items}</div>` : null}
      ${live.length <= CUSTOM_SP_MIN_FAMILIES ? html`<div class="crx-note crx-wnote">${t('只剩两种类型，不能再降为 0 — 只剩一种就等于固定为该类型')}</div>` : null}
    </div>` : null}` : null;
  const kNote = k === 'random' ? t('按下面的比例抽取类型') : items || (k ? String(choices?.families?.[k]?.desc ?? '') : t('这个回合前没有选卡'));
  const curFx = o.fx !== undefined ? o.fx : dfltFx(c.pr);
  const fxNowList = fxNow(pick);
  const panel = html`<div class="crx-rpanel" data-testid="custom-round-panel">
    <div class="crx-rpanel__h">${t('第 {n} 回合', { n: pick })}${placeName(pick) ? ` · ${placeName(pick)}` : ''}${set0[pick] ? html` <i class="crx-dot"></i>` : null}</div>
    ${d ? html`<${Row} label=${html`${t('机变回合')}${o.sp !== undefined ? html` <i class="crx-dot"></i>` : null}`} note=${kNote} official=${t('官方：{n}', { n: kindName(d.sp) })}>
      <${Seg} options=${kOpts} value=${k} disabled=${readonly}
        onChange=${(/** @type {string} */ v) => edit(pick, v === 'random' ? { sp: v } : { sp: v, w: undefined })} />
    <//>` : null}
    ${weightBlock}
    <${Row} label=${html`${t('敌方强化效果')}${o.fx !== undefined ? html` <i class="crx-dot"></i>` : null}`}
        note=${t('到第 {n} 回合累计 攻击力 ×{a} · 生命值 ×{h}', { n: pick - 1, a: (prev?.atk ?? 1).toFixed(2), h: (prev?.hp ?? 1).toFixed(2) })}
        official=${t('官方：{n}', { n: fxName(c ? baseEntries(c.pr) : []) })}>
      <button type="button" class="crx-select crx-pickbtn" disabled=${readonly} data-testid="custom-fx-pick" onClick=${() => setPicking(true)}>
        <b>${fxName(fxNowList)}</b><small>${fxNowList.length ? fxNowList.map((e) => entryText(e, byId).vals).join(' + ') : t('不加新效果')}</small>
      </button>
    <//>
  </div>`;

  // ---- the rounds set by hand
  const changes = Object.entries(set0).flatMap(([key, ro]) => {
    const r = Number(key), cc = cellOf(r), dd = spDefault(r);
    const out = [];
    /** @param {string} what @param {string} note @param {string} now @param {CustomRound} undo */
    const line = (what, note, now, undo) => html`<${Row} key=${`${r}-${what}`} label=${html`${t('第 {n} 回合 · {what}', { n: r, what })} <i class="crx-dot"></i>`}
        note=${cc ? note : t('不在当前回合数内')}>
      <span class="crx-now">${now}</span>
      <${Button} variant="secondary" size="sm" icon="refresh" class="crx-undo" disabled=${readonly} onClick=${() => edit(r, undo)}>${t('还原')}<//>
    <//>`;
    if (ro.sp !== undefined) {
      const long = (/** @type {string} */ kk) => (kk === 'random' && dd ? `${t('随机')} (${wText(weightsOf(r) ?? dd.w)})` : kindName(kk));
      out.push(line(t('机变回合'), t('官方：{n}', { n: dd ? (dd.sp === 'random' ? `${t('随机')} (${wText(dd.w)})` : kindName(dd.sp)) : '—' }), long(ro.sp), { sp: undefined, w: undefined }));
    }
    if (ro.w) {
      const ww = /** @type {SpWeights} */ (/** @type {unknown} */ (ro.w));
      out.push(line(t('随机权重'), dd && cc ? `${wBase(dd, cc.pr.src)}: ${wText(dd.w)}` : '—', wText(ww, true), { w: undefined }));
    }
    if (ro.fx !== undefined) out.push(line(t('敌方强化效果'), t('官方：{n}', { n: cc ? fxFull(baseEntries(cc.pr)) : '—' }), fxFull(ro.fx ? [ro.fx] : []), { fx: undefined }));
    return out;
  });

  return html`
    <${Sec} title=${t('回合')} sub=${t('增加时在最终攻势前加入轮换后期波次的追加回合，减少时先去掉敌人能力相同的中期普通回合')}>
      <${Row} cls="crx-rcount" label=${t('回合数')} note=${t('{lo} – {hi} · 追加回合重复后期回合的敌方强化效果', { lo: CUSTOM_LIMITS.rounds[0], hi: CUSTOM_LIMITS.rounds[1] })}
          official=${t('官方 {n}', { n: official })}>
        <${Stepper} value=${work.flow.rounds ?? official} min=${CUSTOM_LIMITS.rounds[0]} max=${CUSTOM_LIMITS.rounds[1]} disabled=${readonly} testid="custom-rounds"
          onChange=${(/** @type {number} */ v) => set('flow', 'rounds', v === official ? null : v)} />
      <//>
    <//>
    <${Sec} title=${t('回合构成')} sub=${t('每个回合的机变（选卡）与敌方强化效果（一直叠加到模拟结束）')}>
      <${Row} cls="crx-rbase" label=${t('基础顺序')} note=${graded ? `${t('机变回合与敌方强化效果都按该难度的官方顺序 — 官方更新时未修改的回合随之改变')} · ${t('单人等级的官方顺序没有资料 [推定·无资料]')}`
          : t('机变回合与敌方强化效果都按该难度的官方顺序 — 官方更新时未修改的回合随之改变')} official=${t('官方：{n}', { n: BASE_LABELS[own] ? t(BASE_LABELS[own]) : own })}>
        <${Seg} options=${baseOpts} value=${enemies.base ?? own} disabled=${readonly}
          onChange=${(/** @type {string} */ v) => set('enemies', 'base', v === own ? null : v)} />
      <//>
      <div class="crx-note">${t('点击回合，修改该回合的机变回合与敌方强化效果')}</div>
      <div class="crx-rstrip" data-testid="custom-round-strip">${stripRows.map((row, i) => html`<div key=${i} class="crx-rstrip__row">${row}</div>`)}</div>
      <div class="crx-legend"><span><i class="lg-sp"></i>${t('机变回合')}</span><span><i class="lg-boss"></i>${t('最终攻势')}</span>
        ${plan.hidden ? html`<span><i class="lg-hid"></i>${t('隐秘核心（满足条件时）')}</span>` : null}<span><i class="lg-ext"></i>${t('已修改')}</span>
        ${plan.rounds.some((r) => r.kind === 'ext') ? html`<span>${t('追加回合（←原波次）')}</span>` : null}</div>
      ${panel}
      <div class="crx-note">${t('已修改的回合 · {n}', { n: changes.length })}</div>
      ${changes}
    <//>
    <${CumSec} work=${work} mode=${mode} />
    ${picking ? html`<${EffectPicker} r=${pick} cur=${curFx} infos=${infos} official=${fxName(baseEntries(c.pr))} hasOfficial=${dfltFx(c.pr) === undefined}
      prev=${prev} modes=${modes} onClose=${() => setPicking(false)}
      onPick=${(/** @type {string | undefined} */ id) => { edit(pick, { fx: id }); setPicking(false); }} />` : null}`;
}

/** The order the picker lists effects in: family, then the bigger buff first. */
const FAM_ORDER = /** @type {Record<string, number>} */ ({ tac: 0, sup: 1, march: 2 });
/** The value the picker's second filter sorts by (削弱: how much it takes off). @type {Readonly<Record<string, ((f: FxInfo) => number) | undefined>>} */
const FX_SORT_KEYS = { atk: (f) => f.atk, hp: (f) => f.hp, down: (f) => Math.max(1 - f.atk, 1 - f.hp), aspd: (f) => f.aspdAdd };
/**
 * Sort by the filter's value (全部: family, then the bigger buff first), descending, or ascending when `asc`: pressing the
 * chosen filter again flips it (maintainer decision 2026-12-07). Ties keep the family order.
 * @param {FxInfo[]} l @param {string} [kind] @param {boolean} [asc]
 */
const fxSorted = (l, kind = 'all', asc = false) => {
  const key = FX_SORT_KEYS[kind], sign = asc ? -1 : 1;
  return l.slice().sort((a, b) => (key ? sign * (key(b) - key(a)) : 0) || FAM_ORDER[a.fam] - FAM_ORDER[b.fam]
    || sign * (b.atk - a.atk || b.hp - a.hp || b.aspdAdd - a.aspdAdd));
};
/** What the picker's second filter keeps. @type {Readonly<Record<string, (f: FxInfo) => boolean>>} */
const FX_KIND_FILTERS = { all: () => true, atk: (f) => f.atk > 1, hp: (f) => f.hp > 1, down: (f) => f.atk < 1 || f.hp < 1, aspd: (f) => f.aspdAdd > 0 };

/**
 * The enemy effect picker of a round (maintainer decision 2026-12-04, the 12-04 mockup's dialog): no effect, the
 * official value when no single effect gives the round, then the season's ENEMY effects — a long list (规程 43) filtered
 * by family and by what it changes, the effects of the official orders first.
 * @param {{ r: number, cur: string | undefined, infos: FxInfo[], official: string, hasOfficial: boolean, prev: { atk: number, hp: number } | null,
 *   modes: unknown, onPick: (id: string | undefined) => void, onClose: () => void }} p
 */
function EffectPicker({ r, cur, infos, official, hasOfficial, prev, modes, onPick, onClose }) {
  const [fam, setFam] = useState('all');
  const [kind, setKind] = useState('all');
  const [asc, setAsc] = useState(false);
  const big = infos.length > 10;
  const used = new Set(Object.values(/** @type {Record<string, EffectMode>} */ (modes || {})).flatMap((m) => Object.values(m?.enemyEffects || {})).filter((e) => typeof e === 'string'));
  const pass = (/** @type {FxInfo} */ f) => (fam === 'all' || f.fam === fam) && FX_KIND_FILTERS[kind](f);
  /** @param {FxInfo} f */
  const card = (f) => html`<button key=${f.id} type="button" class=${cx('crx-bond', 'crx-fxcard', cur === f.id && 'is-allow')} data-fx=${f.id}
      aria-pressed=${cur === f.id ? 'true' : 'false'} onClick=${() => onPick(f.id)}>
    <span class="crx-bond__n">${f.name}${f.count ? html`<span class="crx-stage__tag">${t('计次型除外')}</span>` : null}${f.season
      ? html`<span class="crx-stage__tag" data-testid="custom-fx-season">${t(seasonInfo(f.season).name)}</span>` : null}</span><span class="crx-official">${fxVals(f)}</span>
  </button>`;
  const lead = html`<button type="button" class=${cx('crx-bond', 'crx-fxcard', cur === '' && 'is-allow')} data-fx="" aria-pressed=${cur === '' ? 'true' : 'false'} onClick=${() => onPick('')}>
      <span class="crx-bond__n">${t('无效果')}</span><span class="crx-official">${t('不加新效果')}</span></button>
    ${hasOfficial ? html`<button type="button" class=${cx('crx-bond', 'crx-fxcard', cur === undefined && 'is-allow')} data-fx="official" aria-pressed=${cur === undefined ? 'true' : 'false'} onClick=${() => onPick(undefined)}>
      <span class="crx-bond__n">${t('官方值')}</span><span class="crx-official">${t('无法用一个效果表示的回合')}</span></button>` : null}`;
  const famHead = (/** @type {string} */ id) => infos.find((f) => f.fam === id && !f.roman)?.name ?? id;
  const famOpts = [{ v: 'all', label: `${t('全部')} ${infos.length}` }, ...FX_FAMILIES.map((x) => x.id).filter((id) => infos.some((f) => f.fam === id))
    .map((id) => ({ v: id, label: `${famHead(id)} ${infos.filter((f) => f.fam === id).length}` }))];
  const kindOpts = [{ v: 'all', label: t('全部') }, { v: 'atk', label: t('攻击力') }, { v: 'hp', label: t('生命值') }, { v: 'down', label: t('削弱') }, { v: 'aspd', label: t('攻击速度') }]
    .map((o) => (o.v === kind ? { ...o, label: html`${o.label}<${Icon} name=${asc ? 'chevronUp' : 'chevronDown'} class="crx-sorticon" />` } : o));
  const a = fxSorted(infos.filter((f) => used.has(f.id) && pass(f)), kind, asc), b = fxSorted(infos.filter((f) => !used.has(f.id) && pass(f)), kind, asc);
  return html`<${Modal} open=${true} title=${t('第 {n} 回合的敌方强化效果', { n: r })} micro="ENEMY EFFECT" onClose=${onClose} class=${cx('crx-fxpick', !big && 'crx-fxpick--sm')}
      actions=${html`<span class="crx-foot__sp"></span><${Button} variant="secondary" onClick=${onClose}>${t('取消')}<//>`}>
    <div class="crx-note">${t('官方：{n}', { n: official })} · ${t('到第 {n} 回合累计 攻击力 ×{a} · 生命值 ×{h}', { n: r - 1, a: (prev?.atk ?? 1).toFixed(2), h: (prev?.hp ?? 1).toFixed(2) })}</div>
    ${big ? html`<div class="crx-fxfilters">
      <${Seg} options=${famOpts} value=${fam} onChange=${setFam} />
      <${Seg} options=${kindOpts} value=${kind} onChange=${(/** @type {string} */ v) => { setKind(v); setAsc(false); }} onRepeat=${() => setAsc((x) => !x)} />
    </div>` : null}
    <div class="crx-fxscroll">
      ${big ? html`<div class="crx-note">${t('官方顺序使用的效果 · {n}', { n: a.length })}</div>
        <div class="crx-bonds crx-fxcards">${lead}${a.map(card)}</div>
        <div class="crx-note">${t('官方顺序未使用的效果 · {n}', { n: b.length })}</div>
        <div class="crx-bonds crx-fxcards">${b.map(card)}</div>`
        : html`<div class="crx-bonds crx-fxcards">${lead}${fxSorted(infos).map(card)}</div>`}
      <div class="crx-note">${big ? t('「计次型除外」：该效果的生命值提升不作用于计次型敌人（器物）与两种领袖召唤物 — 补给线系列都是如此')
        : t('补给线系列的生命值提升不作用于计次型敌人（器物）')}</div>
    </div>
  <//>`;
}

/**
 * The enemies' multipliers per round as the match spawns them (shared/ruleset.js customMatchRows): the room's official
 * order and the custom one (base order, rounds set by hand, round count).
 * @param {Rules} work @param {Bag} mode
 */
function cumRows(work, mode) {
  const modes = data.get('config')?.modes, effects = editorEffects();
  return { off: customMatchRows(mode, modes, effects), cus: customMatchRows(mode, modes, effects, work.enemies, work.flow.rounds) };
}

/** The cumulative table's columns: rounds 5 and 10, the final assault, the 隐秘核心 (when the mode has one). */
const CUM_ROUNDS = [5, 10];

/**
 * 累计倍率 (maintainer decision 2026-12-04, the 12-04 mockup's table and chart): the enemies' ATK and HP multipliers at
 * rounds 5 / 10, the final assault and the 隐秘核心, official and custom (crx-ptable, as 进程's prep table), and the
 * curve of one of them (CurveChart, 生命值 / 攻击力). The HP is the common enemies' (the leaders' HP is their pool).
 * @param {{ work: Rules, mode: Bag | null }} p
 */
function CumSec({ work, mode }) {
  const [stat, setStat] = useState(/** @type {'hp' | 'atk'} */ ('hp'));
  if (!mode) return null;
  const { off, cus } = cumRows(work, mode);
  /** @param {ReturnType<typeof customEnemyRows>} rs @param {number | 'boss' | 'hidden'} at */
  const cell = (rs, at) => {
    const r = at === 'boss' ? rs.rounds[rs.rounds.length - 1] : at === 'hidden' ? rs.hidden : at < rs.rounds.length ? rs.rounds[at - 1] : null;
    return r ? `×${r.atk.toFixed(2)} · ×${r.hp.toFixed(2)}` : '—';
  };
  /** @type {{ at: number | 'boss' | 'hidden', label: string }[]} */
  const cols = [...CUM_ROUNDS.filter((r) => r < Math.max(off.rounds.length, cus.rounds.length)).map((r) => ({ at: r, label: String(r) })),
    { at: 'boss', label: t('最终攻势') }, ...(off.hidden || cus.hidden ? [{ at: /** @type {'hidden'} */ ('hidden'), label: t('隐秘核心') }] : [])];
  const stats = [{ v: 'hp', label: t('生命值') }, { v: 'atk', label: t('攻击力') }];
  return html`<${Sec} title=${t('累计倍率')} sub=${t('敌方强化效果叠加到该回合的值 · 敌方领袖的生命值不受效果的生命值提升影响')}>
    <div class="crx-ptable crx-cum" style=${`--cols:${cols.length}`} data-testid="custom-cum-table">
      <span class="k">${t('回合')}</span>${cols.map((c) => html`<span key=${`r${c.at}`}>${c.label}</span>`)}
      <span class="k">${t('官方（攻击力 · 生命值）')}</span>${cols.map((c) => html`<span key=${`o${c.at}`}>${cell(off, c.at)}</span>`)}
      <span class="k">${t('自定义（攻击力 · 生命值）')}</span>${cols.map((c) => html`<span key=${`c${c.at}`} class="v">${cell(cus, c.at)}</span>`)}
    </div>
    <${Row} cls="crx-cumchart" label=${t('累计倍率图表')} note=${t('虚线为该难度的官方顺序')}>
      <${Seg} options=${stats} value=${stat} onChange=${(/** @type {string} */ v) => setStat(v === 'atk' ? 'atk' : 'hp')} />
    <//>
    <${CurveChart} work=${work} mode=${mode} stat=${stat} />
    <div class="crx-note">${t('补给线系列的生命值提升不作用于计次型敌人（器物）')}</div>
  <//>`;
}

/**
 * One multiplier per round as the match spawns it (cumRows): the official line (dashed) and the custom one — left out
 * while it is the official line itself (maintainer request 2026-10-18).
 * @param {{ work: Rules, mode: Bag | null, stat?: 'hp' | 'atk' }} p
 */
export function CurveChart({ work, mode, stat = 'hp' }) {
  if (!mode) return null;
  const rows = cumRows(work, mode);
  const off = rows.off.rounds.map((r) => r[stat]), cus = rows.cus.rounds.map((r) => r[stat]);
  const same = cus.length === off.length && cus.every((v, i) => Math.abs(v - off[i]) < 1e-9);
  const W = 1000, H = 220, P = 40;
  const nX = Math.max(off.length, cus.length);
  const maxY = Math.max(1.5, ...off, ...cus) * 1.08;
  /** @param {number} i */
  const x = (i) => P + (nX > 1 ? (i * (W - 2 * P)) / (nX - 1) : 0);
  /** @param {number} v */
  const y = (v) => H - P + 6 - (v / maxY) * (H - 2 * P);
  /** @param {number[]} arr */
  const pts = (arr) => arr.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const gridStep = maxY > 12 ? Math.ceil(maxY / 6) : maxY > 6 ? 2 : 1;
  const grid = [];
  for (let g = gridStep; g < maxY; g += gridStep) grid.push(g);
  return html`<svg class="crx-chart" viewBox=${`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label=${t('成长曲线')}>
    ${grid.map((g) => html`<line key=${`g${g}`} x1=${P} x2=${W - P} y1=${y(g)} y2=${y(g)} class="crx-chart__grid" /><text key=${`t${g}`} x=${P - 8} y=${y(g) + 4} text-anchor="end">×${g}</text>`)}
    ${Array.from({ length: nX }, (_, i) => html`<text key=${`x${i}`} x=${x(i)} y=${H - 6} text-anchor="middle">${i + 1}</text>`)}
    <polyline points=${pts(off)} class="crx-chart__off" />
    ${same ? null : html`<polyline points=${pts(cus)} class="crx-chart__cus" />
    <text x=${W - P} y=${P - 6} text-anchor="end" class="crx-chart__lc">${t('自定义')}</text>`}
    <text x=${W - P} y=${P + 14} text-anchor="end">${t('官方')}</text>
  </svg>`;
}

/** @type {Readonly<Record<string, string>>} */
const TYPE_PICK_LABELS = { random: N_('随机'), ban: N_('禁用'), force: N_('固定'), out: N_('不加入'), allow: N_('随机') };
/**
 * a type's order on screen: the season's own (sortId), then its id
 * @param {Bag} a
 * @param {Bag} b
 */
const typeOrder = (a, b) => (a.sortId ?? 9) - (b.sortId ?? 9) || String(a.type).localeCompare(String(b.type));
/**
 * a type's name without the 「特训敌人·」 every one starts with (as the briefing shows them)
 * @param {Bag | null | undefined} ty
 */
const typeName = (ty) => (ty?.name || '').replace(t('特训敌人·'), '');

/**
 * 敌人类型 (maintainer decision 2026-11-15): how many 特训敌人 types a match draws (types.count, 0–5, official 3) and for
 * each type of the season's draw (factions.json types with involveRandom) 随机 / 禁用 / 固定 (types.pick) — the match
 * draws them with shared/ruleset.js customEnemyTypes.
 * @param {PaneProps} p
 */
function TypesPane({ work, set, readonly }) {
  const m = data.get('assets');
  // the season's own draw (a type the room borrows is in the data too: `borrowed`, listed below with its season)
  const types = Object.values(data.get('factions')?.types || {}).filter((ty) => ty && ty.involveRandom && !ty.borrowed).sort(typeOrder);
  const pick = work.types.pick;
  /**
   * @param {string} id
   * @param {string} v
   */
  const setPick = (id, v) => {
    const next = { ...pick };
    if (v === 'random' || v === 'out') delete next[id]; else next[id] = v;
    set('types', 'pick', next);
  };
  const ids = new Set(types.map((ty) => ty.type));
  // other seasons' types (maintainer decision 2026-11-15, shared/seasonBorrow.js): out by default, 'allow' joins the draw
  const lenders = borrowSeasons(data.season()).map((sid) => {
    const st = data.seasonStore(sid);
    st?.load('factions');
    return { sid, list: Object.values(st?.get('factions')?.types || {}).filter((ty) => lendableType(ty) && !ids.has(ty.type)).sort(typeOrder) };
  }).filter((x) => x.list.length);
  const lentIds = new Set(lenders.flatMap((x) => x.list.map((ty) => ty.type)));
  const nForce = Object.entries(pick).filter(([k, v]) => v === 'force' && ids.has(k)).length;
  const nBan = Object.entries(pick).filter(([k, v]) => v === 'ban' && ids.has(k)).length;
  const nLentForce = Object.entries(pick).filter(([k, v]) => v === 'force' && lentIds.has(k)).length;
  const nLentAllow = Object.entries(pick).filter(([k, v]) => v === 'allow' && lentIds.has(k)).length;
  const count = work.types.count ?? OFFICIAL_TYPE_COUNT;
  const drawn = Math.min(CUSTOM_LIMITS.types[1], Math.max(count, nForce + nLentForce));
  /**
   * @param {Bag} ty
   * @param {string} sid
   */
  const lentCard = (ty, sid) => {
    const v = pick[ty.type] === 'force' || pick[ty.type] === 'allow' ? pick[ty.type] : 'out';
    return html`<div key=${ty.type} class=${cx('crx-bond', v === 'out' && 'is-out', v === 'force' && 'is-allow')} data-type=${ty.type} title=${ty.desc || ''}>
      <${Img} src=${lentTypeIconUrl(m, data.get('local'), sid, ty.icon)} class="crx-bond__i crx-type__i" />
      <span class="crx-bond__n">${typeName(ty)}</span>
      <span class="crx-tri" role="radiogroup">${['out', 'allow', 'force'].map((k) => html`<button key=${k} type="button" role="radio"
          aria-checked=${v === k ? 'true' : 'false'} class=${v === k ? `on-${k === 'force' ? 'allow' : k === 'out' ? 'ban' : 'random'}` : ''} disabled=${readonly}
          onClick=${() => setPick(ty.type, k)}>${t(TYPE_PICK_LABELS[k])}</button>`)}</span>
    </div>`;
  };
  return html`
    <${Sec} title=${t('特训敌人类型')} sub=${t('每局抽取的类型 — 即简报中显示的类型')}>
      <${Row} label=${t('每局抽取的类型数')} official=${t('官方 {n}', { n: OFFICIAL_TYPE_COUNT })}
          note=${t('{lo} – {hi} · 每种类型占 15 个回合中的 3 个，其余回合为「特异」', { lo: CUSTOM_LIMITS.types[0], hi: CUSTOM_LIMITS.types[1] })}>
        <${Stepper} value=${count} min=${CUSTOM_LIMITS.types[0]} max=${CUSTOM_LIMITS.types[1]} disabled=${readonly} testid="custom-type-count"
          onChange=${(/** @type {number} */ v) => set('types', 'count', v === OFFICIAL_TYPE_COUNT ? null : v)} />
      <//>
      <div class="crx-legend"><span><i class="lg-r"></i>${t('随机：交给抽取')}</span><span><i class="lg-b"></i>${t('禁用：不会出现')}</span><span><i class="lg-a"></i>${t('固定：每局出现')}</span></div>
      <div class="crx-note">${t('参与抽取的类型 · {n}', { n: types.length })}</div>
      <div class="crx-bonds crx-types">${types.map((ty) => {
        const v = pick[ty.type] || 'random';
        return html`<div key=${ty.type} class=${cx('crx-bond', v === 'ban' && 'is-ban', v === 'force' && 'is-allow')} data-type=${ty.type} title=${ty.desc || ''}>
          <${Img} src=${factionIconUrl(m, ty.icon)} class="crx-bond__i crx-type__i" />
          <span class="crx-bond__n">${typeName(ty)}</span>
          <span class="crx-tri" role="radiogroup">${['random', 'ban', 'force'].map((k) => html`<button key=${k} type="button" role="radio"
              aria-checked=${v === k ? 'true' : 'false'} class=${v === k ? `on-${k === 'force' ? 'allow' : k}` : ''} disabled=${readonly}
              onClick=${() => setPick(ty.type, k)}>${t(TYPE_PICK_LABELS[k])}</button>`)}</span>
        </div>`;
      })}</div>
      <div class="crx-note" data-testid="custom-type-note">${t('固定 {f} · 禁用 {b} · 随机 {r} — 每局 {n} 种：先放入固定类型，其余从随机类型中抽取；固定类型多于类型数时，类型数随之增加',
        { f: nForce + nLentForce, b: nBan, r: types.length - nForce - nBan + nLentAllow, n: drawn })}</div>
    <//>
    ${lenders.map(({ sid, list }) => html`<${Sec} key=${sid} title=${t('其他赛季的特训敌人类型 · {season}', { season: t(seasonInfo(sid).name) })}
        sub=${t('加入本局的抽取 — 本赛季没有的敌人按该赛季的数据出现 · 官方：没有')}>
      <div class="crx-legend"><span><i class="lg-b"></i>${t('不加入：不会出现（默认）')}</span><span><i class="lg-r"></i>${t('随机：加入抽取')}</span><span><i class="lg-a"></i>${t('固定：每局出现')}</span></div>
      <div class="crx-bonds crx-types" data-testid=${`custom-lent-types-${sid}`}>${list.map((ty) => lentCard(ty, sid))}</div>
    <//>`)}`;
}

/** @param {Bag} a @param {Bag} b */
const bossOrder = (a, b) => (a.sortId ?? 99) - (b.sortId ?? 99) || String(a.bossId).localeCompare(String(b.bossId));

/** @param {PaneProps} p */
function BossesPane({ work, set, setWork, readonly, mode }) {
  const m = data.get('assets');
  /**
   * @param {string} k
   * @param {string} label
   * @param {string} [note]
   */
  const pct = (k, label, note) => html`<${Row} label=${label} note=${note} official=${t('官方 100%')}>
    <${Stepper} value=${/** @type {Record<string, number>} */ (work.leaders)[k]} min=${CUSTOM_LIMITS.pct[0]} max=${CUSTOM_LIMITS.pct[1]} step=${10} suffix="%" disabled=${readonly}
      testid=${`custom-leaders-${k}`} onChange=${(/** @type {number} */ v) => set('leaders', k, v)} />
  <//>`;
  // the season's own leaders (a leader the room borrows is in the data too: `borrowed`, listed below with its season)
  const all = (data.list('bosses') || []).filter((/** @type {Bag} */ b) => !b.borrowed);
  const ban = new Set(work.bosses.ban);
  const extra = new Set(work.bosses.extra);
  /** @param {boolean} hidden */
  const weights = (hidden) => (hidden ? mode?.hiddenBossWeights : mode?.bossWeights) || {};
  /** @param {Bag} b */
  const inMode = (b) => (weights(b.hidden)[b.bossId] ?? 0) > 0;
  /** whether the difficulty draws the group at all (no 隐秘核心 in some) @param {boolean} hidden */
  const groupOn = (hidden) => Object.values(weights(hidden)).some((v) => Number(v) > 0);
  // other seasons' leaders (maintainer request 2026-11-25, shared/seasonBorrow.js): a click adds one to its group's draw
  const ownIds = new Set(all.map((b) => b.bossId));
  const lenders = borrowSeasons(data.season()).map((sid) => {
    const st = data.seasonStore(sid);
    st?.load('bosses');
    return { sid, list: (st?.list('bosses') || []).filter((/** @type {Bag} */ b) => lendableBoss(b) && !ownIds.has(b.bossId)).sort(bossOrder) };
  }).filter((x) => x.list.length);
  const lentHidden = new Map(lenders.flatMap((x) => x.list.map((/** @type {Bag} */ b) => /** @type {[string, boolean]} */ ([b.bossId, !!b.hidden]))));
  /** the leaders a group still draws: its own in the difficulty not banned, and the borrowed ones added @param {boolean} hidden */
  const left = (hidden) => all.filter((x) => !!x.hidden === hidden && inMode(x) && !ban.has(x.bossId)).length
    + (groupOn(hidden) ? [...extra].filter((id) => lentHidden.get(id) === hidden).length : 0);
  /** @param {Bag} b */
  const toggle = (b) => {
    if (!ban.has(b.bossId) && inMode(b) && left(!!b.hidden) <= 1) {
      toast(t('至少要保留一名敌方领袖'), 'warn');
      return;
    }
    const next = new Set(ban);
    if (next.has(b.bossId)) next.delete(b.bossId); else next.add(b.bossId);
    set('bosses', 'ban', [...next]);
  };
  /** @param {Bag} b */
  const toggleExtra = (b) => {
    if (extra.has(b.bossId) && groupOn(!!b.hidden) && left(!!b.hidden) <= 1) { toast(t('至少要保留一名敌方领袖'), 'warn'); return; }
    const next = new Set(extra);
    if (next.has(b.bossId)) next.delete(b.bossId); else next.add(b.bossId);
    set('bosses', 'extra', [...next]);
  };
  /** @param {Bag} b */
  const lentCard = (b) => {
    const on = extra.has(b.bossId);
    const off = !groupOn(!!b.hidden);
    return html`<button key=${b.bossId} type="button" class=${cx('crx-boss', (!on || off) && 'is-off')} disabled=${readonly}
        data-boss=${b.bossId} aria-pressed=${on ? 'true' : 'false'} onClick=${() => toggleExtra(b)}>
      <${Img} src=${enemyIconUrl(m, b.enemyKey)} class="crx-boss__i" />
      <span class="crx-boss__n">${b.name}</span>
      <span class="crx-boss__s">${off ? t('本难度没有') : on ? t('加入') : t('不加入')}</span>
    </button>`;
  };
  /** @param {Bag} b */
  const card = (b) => {
    const isBan = ban.has(b.bossId);
    const off = !inMode(b);
    return html`<button key=${b.bossId} type="button" class=${cx('crx-boss', isBan && 'is-ban', off && 'is-off')} disabled=${readonly}
        data-boss=${b.bossId} aria-pressed=${isBan ? 'true' : 'false'} onClick=${() => toggle(b)}>
      <${Img} src=${enemyIconUrl(m, b.enemyKey)} class="crx-boss__i" />
      <span class="crx-boss__n">${b.name}</span>
      <span class="crx-boss__s">${off ? t('本难度没有') : isBan ? t('禁用') : t('出场')}</span>
    </button>`;
  };
  const finals = all.filter((b) => !b.hidden);
  const hiddens = all.filter((b) => b.hidden);
  const hasHidden = Object.keys(mode?.hiddenBossWeights || {}).length > 0;
  const modes = [{ v: 'void', label: t('无效（官方）') }, { v: 'clamp', label: t('按上限计算') }, { v: 'none', label: t('不限制') }];
  return html`
    <${Sec} title=${t('最终攻势敌方领袖')} sub=${t('禁用的领袖不会被抽到 — 至少保留 1 名 · 其余按官方权重抽取')}>
      <div class="crx-bosses">${finals.map(card)}</div>
    <//>
    <${Sec} title=${t('隐秘核心领袖')} sub=${hasHidden ? t('同样的规则') : t('本难度没有隐秘核心')}>
      <div class="crx-bosses">${hiddens.map(card)}</div>
    <//>
    ${lenders.map(({ sid, list }) => html`<${Sec} key=${sid} title=${t('其他赛季的敌方领袖 · {season}', { season: t(seasonInfo(sid).name) })}
        sub=${t('点击加入同组的抽取 — 按本赛季该组最高的权重抽取 · 官方：没有')}>
      ${[[false, t('最终攻势敌方领袖')], [true, t('隐秘核心领袖')]].map(([hidden, label]) => {
        const group = list.filter((/** @type {Bag} */ b) => !!b.hidden === hidden);
        return group.length ? html`<div key=${String(hidden)} class="crx-note">${label}</div>
          <div class="crx-bosses" data-testid=${`custom-lent-bosses-${sid}-${hidden ? 'hidden' : 'final'}`}>${group.map(lentCard)}</div>` : null;
      })}
    <//>`)}
    <${Sec} title=${t('敌方领袖')} sub=${t('最终攻势、隐秘核心的敌方领袖及其召唤物')}>
      ${pct('hp', t('生命值'), t('乘在共享生命值池（按人数）上'))}
      ${pct('atk', t('攻击力'))}
      ${pct('def', t('防御力'))}
      ${pct('res', t('法术抗性'))}
    <//>
    <${Sec} title=${t('领袖限伤')} sub=${t('对敌方领袖单次造成的伤害')}>
      <${Row} label=${t('超过上限的一击')} note=${t('官方：达到上限的一击整个无效 · 按上限计算：只计上限的伤害（与休闲规则相同）')}>
        <${Seg} options=${modes} value=${work.bosses.hitMode} disabled=${readonly} onChange=${(/** @type {string} */ v) => setWork((w) => sanitizeCustom({ ...w, bosses: { ...w.bosses, hitMode: v } }))} />
      <//>
      <${Row} label=${t('上限值')} official=${t('官方 {n}', { n: fmt(CUSTOM_OFFICIAL.bosses.hitLimit) })}
          note=${t('{lo} – {hi} · 更高请选「不限制」', { lo: fmt(CUSTOM_LIMITS.hitLimit[0]), hi: fmt(CUSTOM_LIMITS.hitLimit[1]) })} locked=${work.bosses.hitMode === 'none'}>
        <${Stepper} value=${work.bosses.hitLimit} min=${CUSTOM_LIMITS.hitLimit[0]} max=${CUSTOM_LIMITS.hitLimit[1]} step=${100000} wide=${true}
          disabled=${readonly || work.bosses.hitMode === 'none'} onChange=${(/** @type {number} */ v) => set('bosses', 'hitLimit', v)} />
      <//>
    <//>`;
}

/**
 * The stages of this season, and the 上半 ones the sim has when 「收录上半战场」 is on (CUSTOM_FIRST_HALF_STAGES: 战场#06;
 * #05 and #07 wait for their mechanics, maintainer decision 2026-10-18).
 * @param {Bag} s
 * @param {boolean} firstHalf
 */
const stageShown = (s, firstHalf) => !s.kind && !s.borrowed && (s.active !== false || Number(s.weight) > 0 || (firstHalf && CUSTOM_FIRST_HALF_STAGES.includes(s.id)));

/** @param {PaneProps} p */
function StagesPane({ work, set, setWork, readonly, mode }) {
  const all = (data.list('stages') || []).filter((s) => stageShown(s, work.stages.firstHalf));
  // the season's own stages (a borrowed record is another season's): the pool takes them only through the mode and the
  // 上半 switch (customStagePool), as the server's draw does
  const ownRaw = Object.values(data.getRaw('stages') || {}).filter((s) => s && !s.kind && !s.borrowed);
  /** @param {string} id */
  const ownStage = (id) => { const s = data.getRaw('stages')?.[id]; return !!s && !s.borrowed; };
  const pool = new Set(customStagePool(mode?.stages, work, ownStage));
  // switching the 上半 stages off drops their bans with them (a ban of a stage the pool lacks means nothing)
  /** @param {boolean} v */
  const setFirstHalf = (v) => setWork((w) => sanitizeCustom({ ...w, stages: { ...w.stages, firstHalf: v, ban: v ? w.stages.ban : w.stages.ban.filter((id) => !CUSTOM_FIRST_HALF_STAGES.includes(id)) } }));
  const firstNames = CUSTOM_FIRST_HALF_STAGES.map((id) => data.get('stages')?.[id]?.name ?? id).join(t('、'));
  // 收录上半战场 adds the 盟约 上半 stages: a season whose data has none of them (规程) shows neither the switch nor the tags
  const hasFirstHalf = CUSTOM_FIRST_HALF_STAGES.some((id) => data.get('stages')?.[id]);
  // 规程's official briefing shows the battlefield anyway (seasonOfficialOptions): the switch stands on, locked
  const infoAlways = !!seasonOfficialOptions(data.season()).battlefieldInfo;
  const ban = new Set(work.stages.ban);
  const used = [...pool].filter((id) => !ban.has(id)).length;
  /** @param {Bag} s */
  const toggle = (s) => {
    if (!ban.has(s.id) && pool.has(s.id) && used <= 1) { toast(t('至少要保留一张战场'), 'warn'); return; }
    const next = new Set(ban);
    if (next.has(s.id)) next.delete(s.id); else next.add(s.id);
    set('stages', 'ban', [...next]);
  };
  /** @param {Bag} s */
  const half = (s) => (/^act1/.test(s.id) ? t('上半') : t('下半'));
  // other seasons' stages (maintainer decision 2026-11-15, shared/seasonBorrow.js): a click adds one to the pool; one that
  // plays as an own field (sameField: 规程 m01–m04 / m06 = 盟约 战场#01–#04 / #06(下半)) is left out (the raw records:
  // the localized ones differ in their names)
  const ownIds = new Set(ownRaw.map((s) => s.id));
  const lenders = borrowSeasons(data.season()).map((sid) => {
    const st = data.seasonStore(sid);
    st?.load('stages');
    const raw = st?.getRaw('stages') || {};
    return { sid, list: (st?.list('stages') || []).filter((/** @type {Bag} */ s) => lendableStage(s, CUSTOM_FIRST_HALF_STAGES) && !ownIds.has(s.id)
      && !ownRaw.some((o) => sameField(o, raw[s.id]))) };
  }).filter((x) => x.list.length);
  const extra = new Set(work.stages.extra);
  /** @param {Bag} s */
  const toggleExtra = (s) => {
    if (extra.has(s.id) && !ban.has(s.id) && used <= 1) { toast(t('至少要保留一张战场'), 'warn'); return; }
    const next = new Set(extra);
    if (next.has(s.id)) next.delete(s.id); else next.add(s.id);
    setWork((w) => sanitizeCustom({ ...w, stages: { ...w.stages, extra: [...next], ban: w.stages.ban.filter((id) => id !== s.id) } }));
  };
  // 盟约's stages keep their 上半 / 下半 tag wherever they are listed
  /**
   * @param {string} _sid
   * @param {Bag} s
   */
  const lentHalf = (_sid, s) => (/^act[12]autochess_/.test(s.id) ? half(s) : null);
  return html`
    <${Sec} title=${t('简报')}>
      <${Row} label=${t('战场信息预览')} note=${infoAlways ? t('本赛季的官方简报始终显示战场') : t('简报中显示本局战场的名称和预览图（关闭时为「未知战场」）')}
          official=${infoAlways ? t('官方：开启') : t('官方：关闭')} locked=${infoAlways}>
        <${Switch} on=${infoAlways || work.stages.info} disabled=${readonly || infoAlways} testid="custom-stage-info" onChange=${(/** @type {boolean} */ v) => set('stages', 'info', v)} />
      <//>
      <${Row} label=${t('简报「重新抽取」')} note=${t('全员同意时重新抽取战场、领袖和缺席盟约')} official=${t('官方：没有')}>
        <${Switch} on=${work.stages.reroll} disabled=${readonly} onChange=${(/** @type {boolean} */ v) => set('stages', 'reroll', v)} />
      <//>
    <//>
    ${hasFirstHalf ? html`<${Sec} title=${t('上半战场')}>
      <${Row} label=${t('收录上半战场')} note=${t('{names} 加入战场池（与战场#01 同权重）', { names: firstNames })} official=${t('官方：关闭')}>
        <${Switch} on=${work.stages.firstHalf} disabled=${readonly} testid="custom-stage-first-half" onChange=${setFirstHalf} />
      <//>
    <//>` : null}
    <${Sec} title=${t('战场池')} sub=${t('使用 {n} / {total} — 点击图片禁用 · 至少保留 1 张', { n: used, total: pool.size })}>
      <div class="crx-stages">${all.map((s) => {
        const off = !pool.has(s.id);
        const isBan = ban.has(s.id);
        return html`<button key=${s.id} type="button" class=${cx('crx-stage', isBan && 'is-ban', off && 'is-off')} disabled=${readonly}
            data-stage=${s.id} aria-pressed=${isBan ? 'true' : 'false'} onClick=${() => toggle(s)}>
          <${Img} src=${localAsset('stage/preview', s.id)} class="crx-stage__i" fallback=${html`<span class="crx-stage__i crx-stage__none"></span>`} />
          ${isBan ? html`<span class="crx-stage__flag is-ban">${t('禁用')}</span>` : off ? html`<span class="crx-stage__flag">${t('本难度没有')}</span>` : null}
          <span class="crx-stage__n"><span>${s.name}</span>${hasFirstHalf ? html`<span class="crx-stage__tag">${half(s)}</span>` : null}</span>
        </button>`;
      })}</div>
    <//>
    ${lenders.map(({ sid, list }) => html`<${Sec} key=${sid} title=${t('其他赛季的战场 · {season}', { season: t(seasonInfo(sid).name) })}
        sub=${t('点击加入本局的战场池 — 与本赛季的战场同权重抽取 · 官方：没有')}>
      <div class="crx-stages" data-testid=${`custom-lent-stages-${sid}`}>${list.map((/** @type {Bag} */ s) => {
        const on = extra.has(s.id);
        return html`<button key=${s.id} type="button" class=${cx('crx-stage', !on && 'is-off')} disabled=${readonly}
            data-stage=${s.id} aria-pressed=${on ? 'true' : 'false'} onClick=${() => toggleExtra(s)}>
          <${Img} src=${localAsset('stage/preview', s.id)} class="crx-stage__i" fallback=${html`<span class="crx-stage__i crx-stage__none"></span>`} />
          <span class=${cx('crx-stage__flag', on && 'is-add')}>${on ? t('加入') : t('不加入')}</span>
          <span class="crx-stage__n"><span>${s.name}</span>${lentHalf(sid, s) ? html`<span class="crx-stage__tag">${lentHalf(sid, s)}</span>` : null}</span>
        </button>`;
      })}</div>
    <//>`)}`;
}


/** @param {PaneProps} p */
function FlowPane({ work, set, readonly, solo, mode, size, players, config }) {
  const plan = mode ? customRoundPlan(customPlanMode(mode, config?.modes, work.enemies.base), work.flow.rounds) : { rounds: [], hidden: null };
  /** @param {number} src */
  const prepOf = (src) => mode?.rounds?.[src]?.prepTime ?? null;
  // the prep table: the first round of each official prep length, then the final assault
  const cols = [];
  /** @type {number | null} */
  let last = null;
  plan.rounds.forEach((r, i) => {
    const p = prepOf(r.src);
    if (r.kind === 'boss' || p == null || p === last) return;
    last = p;
    cols.push({ label: String(i + 1), p });
  });
  const boss = plan.rounds.find((r) => r.kind === 'boss');
  if (boss && prepOf(boss.src) != null) cols.push({ label: t('最终攻势'), p: prepOf(boss.src) });
  /** @param {number | null} p */
  const custom = (p) => customPrepSeconds(work.flow, p);
  const preps = [{ v: 'official', label: t('官方') }, { v: 'x1.5', label: '×1.5' }, { v: 'x2', label: '×2' }, { v: 'fixed', label: t('固定秒数') }];
  return html`
    <${Sec} title=${t('休整期')} sub=${solo ? t('仅同盟 — 独立模拟按官方规则不限时') : t('仅同盟')}>
      <${Row} label=${t('休整期时长')} locked=${solo}>
        <${Seg} options=${preps} value=${work.flow.prep} disabled=${readonly || solo} onChange=${(/** @type {string} */ v) => set('flow', 'prep', v)} />
      <//>
      ${work.flow.prep === 'fixed' ? html`<${Row} label=${t('每回合秒数')} locked=${solo}>
        <${Stepper} value=${work.flow.prepSec} min=${CUSTOM_LIMITS.prepSec[0]} max=${CUSTOM_LIMITS.prepSec[1]} step=${5} suffix=${t('秒')}
          disabled=${readonly || solo} onChange=${(/** @type {number} */ v) => set('flow', 'prepSec', v)} />
      <//>` : null}
      ${!solo && cols.length ? html`<div class="crx-ptable" style=${`--cols:${cols.length}`}>
        <span class="k">${t('回合')}</span>${cols.map((c, i) => html`<span key=${`r${i}`}>${c.label}</span>`)}
        <span class="k">${t('官方')}</span>${cols.map((c, i) => html`<span key=${`o${i}`}>${t('{n} 秒', { n: c.p })}</span>`)}
        <span class="k">${t('自定义')}</span>${cols.map((c, i) => html`<span key=${`c${i}`} class="v">${t('{n} 秒', { n: custom(c.p) })}</span>`)}
      </div>` : null}
    <//>
    <${Sec} title=${t('目标生命值')} sub=${t('仅同盟')}>
      <${Row} label=${t('解除每回合目标生命值减少上限')} note=${t('官方：一回合最多减少 10 — 解除后漏怪多少就减少多少')} official=${t('官方：{n}', { n: 10 })} locked=${solo}>
        <${Switch} on=${work.flow.lpCapOff} disabled=${readonly || solo} onChange=${(/** @type {boolean} */ v) => set('flow', 'lpCapOff', v)} />
      <//>
      <${Row} label=${t('所有回合共享目标生命值')} note=${t('像最终攻势一样，整个同盟共用一个目标生命值（初始值之和）— 不会单独淘汰，归零时全员失败')}
          official=${t('官方：仅最终攻势')} locked=${solo}>
        <${Switch} on=${work.flow.lpShared} disabled=${readonly || solo} onChange=${(/** @type {boolean} */ v) => set('flow', 'lpShared', v)} />
      <//>
    <//>
    ${solo ? null : html`<${Sec} title=${t('策略')}>
      <${Row} label=${t('允许重复选择策略')} note=${t('队友已选的策略也可以选择 — 全队只生效一次的策略（如外勤医疗）多人选择也不会叠加')}
          official=${t('官方：不能重复')}>
        <${Switch} on=${work.flow.bandDup} disabled=${readonly} onChange=${(/** @type {boolean} */ v) => set('flow', 'bandDup', v)} />
      <//>
    <//>`}
    <${PoolSec} work=${work} set=${set} readonly=${readonly} solo=${solo} size=${size} players=${players} config=${config} />
    <${Sec} title=${t('其他便利功能')} sub=${t('休闲规则的项目')}>
      <${Row} label=${t('移动型领袖路线预览')} note=${t('最终攻势休整期中敌方领袖将要走的路线')} official=${t('官方：没有')}>
        <${Switch} on=${work.flow.routePreview} disabled=${readonly} onChange=${(/** @type {boolean} */ v) => set('flow', 'routePreview', v)} />
      <//>
    <//>`;
}

/**
 * The shop pool sizes (pool.chess / pool.items): two percents and the per-tier counts they give in a room of this size
 * and head count — the official count holds the match's multiplier (shared/ruleset.js poolMultipliers, as
 * server/match/gamedata.js poolCopies / itemPoolCopies). An 8-seat room counts its filled seats, never fewer than it
 * starts with (LARGE_MIN_PLAYERS), all eight without `players`.
 * @param {Pick<PaneProps, 'work' | 'set' | 'readonly' | 'solo' | 'size' | 'players' | 'config'>} p
 */
function PoolSec({ work, set, readonly, solo, size, players, config }) {
  const eco = config?.economy || {};
  const large = !solo && size === LARGE_SEATS;
  const heads = large && Number.isInteger(players) ? Math.min(LARGE_SEATS, Math.max(LARGE_MIN_PLAYERS, /** @type {number} */ (players))) : LARGE_SEATS;
  const mul = poolMultipliers(config, { solo, large, share: largeShareOf(heads) });
  const tiers = [1, 2, 3, 4, 5, 6];
  const chess = tiers.map((k) => Math.round((eco.poolCopies?.[k] ?? 0) * mul.chess));
  const items = tiers.map((k) => Math.round((eco.itemPoolCopies?.[k] ?? 0) * mul.items));
  const who = solo ? t('独立模拟') : !large ? t('{n} 人同盟', { n: 4 })
    : heads < LARGE_SEATS ? t('{n} 名博士开局的 8 人同盟', { n: heads }) : t('{n} 人同盟', { n: LARGE_SEATS });
  /**
   * @param {'chess' | 'items'} k
   * @param {string} label
   * @param {string} note
   */
  const pct = (k, label, note) => html`<${Row} label=${label} note=${note} official=${t('官方 100%')}>
    <${Stepper} value=${work.pool[k]} min=${CUSTOM_LIMITS.pct[0]} max=${CUSTOM_LIMITS.pct[1]} step=${10} suffix="%" disabled=${readonly}
      testid=${`custom-pool-${k}`} onChange=${(/** @type {number} */ v) => set('pool', k, v)} />
  <//>`;
  /**
   * @param {string} label
   * @param {unknown[]} list
   */
  const row = (label, list, cls = '') => html`<span class="k">${label}</span>${list.map((n, i) => html`<span key=${i} class=${cls}>${n}</span>`)}`;
  return html`<${Sec} title=${t('商店卡池')} sub=${t('当前人数的官方数量乘以百分比 — 干员：同盟为独立模拟的 ×2、8 人同盟 ×4；装备：8 人同盟 ×2')}>
    ${pct('chess', t('干员卡池'), t('每名干员在共享卡池中的张数（自选干员的个人库存也一样）'))}
    ${pct('items', t('装备库存'), t('每件商店装备全队同时持有的上限'))}
    <div class="crx-note">${t('{who}的每阶数量 — 部分干员和装备的官方数量与本阶不同，同样按比例增减', { who })}</div>
    <div class="crx-ptable" style="--cols:6" data-testid="custom-pool-table">
      ${row(t('阶级'), tiers.map((k) => html`<${Roman} n=${k} />`))}
      ${row(t('干员（官方）'), chess)}
      ${row(t('干员（自定义）'), chess.map((n) => customPoolCount(n, work.pool.chess)), 'v')}
      ${row(t('装备（官方）'), items)}
      ${row(t('装备（自定义）'), items.map((n) => customPoolCount(n, work.pool.items)), 'v')}
    </div>
  <//>`;
}

/** @type {Readonly<Record<string, (p: PaneProps) => unknown>>} */
const PANES = { bonds: BondsPane, ops: OpsPane, enemies: RoundsPane, types: TypesPane, bosses: BossesPane, stages: StagesPane, flow: FlowPane };

/** The tabs' names, for tests. */
export const CUSTOM_TABS = Object.freeze(TABS.map((x) => x.id));
/** The 回合 tab's helpers, for tests. */
export const CUSTOM_ROUNDS_HELPERS = Object.freeze({ weightPct, fxInfos, tabOf: (/** @type {string} */ d) => TABS.find((tb) => tb.keys.some((k) => d.startsWith(k)) && !tb.not?.some((k) => d.startsWith(k)))?.id ?? null });
