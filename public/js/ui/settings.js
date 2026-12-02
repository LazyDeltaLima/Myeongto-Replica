// Player settings (BGM/SFX/voice volume, mute, the chat notification, damage numbers, render quality, the match notices, the shortcut keys): a tiny observable
// store persisted in localStorage (`sp.pref.settings`), applied to the audio manager on every change, plus
// the settings modal, in tabs by function (SETTINGS_TABS: 通用 / 资源 / 声音 / 聊天提示 / 画面 / 主题 / 快捷键 / 问题反馈; the sections of
// maintainer decision 2026-10-14, one tab each since 2026-10-24 as the list had grown long) — 通用 holds the language switch (ui/lang.js; kept apart in `sp.pref.lang`; under it a note
// while the current language's pack is a machine translation, `_meta.machineTranslated`); 资源 the resource download and
// the skin data (resources.js; shown where the download works — maintainer decision 2026-11-16, the approved layout); after
// them come the 快捷键 tab that rebinds the in-match shortcuts (the key map: ui/gameLogic/shortcuts.js; the community request
// 「快捷键可不可以自己设置」, the owner's decision of 2026-10-07) and 问题反馈, which copies the diagnostics of this page
// for a bug report (diag.js: the error log, this browser, optionally the battle on screen; nothing is uploaded). The lobby
// and the room open it from a 设置 button next to 玩法说明 (SettingsButton, GitHub #238); the title screen and the match
// have their own gear.

import { useEffect, useLayoutEffect, useRef, useState } from '../../vendor/hooks.module.js';
import { html, Modal, Button, Icon, MicroLabel, Tabs } from './components.js';
import { GIcon } from './gameComponents.js';
import { createStore, useStore, loadPref, savePref, store } from '../store.js';
import { sanitizeSettings, setNumberUnitMode, numberUnitMode, CHAT_COOLDOWN, FRAME_LIMITS, SIDE_CAMERA_MODES, SCREEN_WAKE_MODES, HOTKEY_ACTIONS, DEFAULT_HOTKEYS, hotkeyLabel, rebindHotkey, isDefaultHotkeys, captureHotkey } from './gameLogic.js';
import { audio } from '../audio.js';
import { openGuide } from './guide.js';
import { detectFeatures, isIOS } from './device.js';
import { ResourceSetting, SkinPackSetting, resStore } from '../resources.js';
import { VoiceSetting } from '../voice.js'; // local patch
import { UiScaleSetting } from './hudArt.js'; // local patch: 界面大小 (the PC client's UI_SCALER)
import { NumberStyleSetting } from './numberStyleSetting.js'; // local patch
import { ThemeSection } from './themePicker.js';
import { LangToggle, machineTranslationNote } from './lang.js';
import { t, tc, N_, langInfo } from '../../../shared/i18n.js';
import { errorCount, currentBattle, diagnosticsText } from '../diag.js';
import { copyText } from './clipboard.js';
import { GpuNote } from './gpuNotice.js';
import { autoQuality, onAutoQuality } from '../render/auto-quality.js';
import { askNotifyPermission, notifyPermission, notifyStore } from './notifyPermission.js';
/** @import { HotkeyAction } from './gameLogic/shortcuts.js' */

/** @param {...unknown} p */
const cx = (...p) => p.flat().filter(Boolean).join(' ');

/** Settings store: { bgm, sfx, voice, muted, damageNumbers, quality, keys }. */
export const settingsStore = createStore(initialSettings());

/**
 * The saved settings. A touch-only device (a phone, a tablet without a mouse) defaults to 画面质量 「自动」, and a saved
 * 「高」 moves to it once (maintainer decision 2026-10-28: the whole settings object is saved, so a 「高」 kept from the old
 * default cannot be told from a chosen one); a 「高」 picked after that stays.
 */
function initialSettings() {
  const raw = loadPref('settings', null);
  const s = sanitizeSettings(raw);
  const f = detectFeatures();
  if (f.coarse && !f.fine && !loadPref('qualityAuto', false)) {
    if (s.quality === 'high') s.quality = 'auto';
    savePref('qualityAuto', true);
  }
  return s;
}

settingsStore.subscribe((s) => {
  savePref('settings', sanitizeSettings(s));
  audio.setVolumes(s);
  setNumberUnitMode(s.numberUnits);
});
audio.setVolumes(settingsStore.get());
setNumberUnitMode(settingsStore.get().numberUnits);

/** @param {Partial<ReturnType<typeof sanitizeSettings>>} patch */
export function updateSettings(patch) {
  settingsStore.set(sanitizeSettings({ ...settingsStore.get(), ...patch }));
}

/** Preact hook: current settings. */
export const useSettings = () => useStore((s) => s, Object.is, settingsStore);

/**
 * The label of the key a rebindable shortcut has right now ('R', 'Space' …) — the HUD's key hints (shop bar, ready /
 * pause, underframe). Read at render: the game screen re-renders when the settings dialog closes.
 * @param {'refresh'|'freeze'|'levelUp'|'shop'|'ready'|'sell'|'viewEnemy'|'retreat'|'pause'} action
 */
export const hotkeyLabelOf = (action) => hotkeyLabel(settingsStore.get().keys?.[action]);

/** @param {{ label: string, micro?: string, value: number, onInput: (v: number) => void, icon: string }} props */
function Slider({ label, micro, value, onInput, icon }) {
  const pct = Math.round(value * 100);
  return html`<label class="set-row">
    <span class="set-row__label"><${Icon} name=${icon} />${label}<${MicroLabel}>${micro}<//></span>
    <input class="set-range" type="range" min="0" max="100" step="5" value=${pct} style=${`--pct:${pct}%`}
      onInput=${(/** @type {Event & { currentTarget: HTMLInputElement }} */ e) => onInput(Number(e.currentTarget.value) / 100)} />
    <span class="set-row__val num">${pct}</span>
  </label>`;
}

/** @param {{ label: string, micro?: string, value: unknown, onChange: (v: boolean) => void }} props */
function Toggle({ label, micro = '', value, onChange }) {
  return html`<div class="set-row">
    <span class="set-row__label">${label}${micro ? html`<${MicroLabel}>${micro}<//>` : null}</span>
    <button type="button" class=${`set-toggle${value ? ' is-on' : ''}`} role="switch" aria-label=${label} aria-checked=${value ? 'true' : 'false'}
      onClick=${() => onChange(!value)}><i></i><span>${value ? tc('toggle', '开启') : tc('toggle', '关闭')}</span></button>
  </div>`;
}

/**
 * 聊天提示音: the notification of the others' chat lines (audio.js chatNotification) — on / off, then, while on, its
 * volume (moving it plays the sound), the gap between two notifications and whether a faction pick rings too.
 * @param {{ s: ReturnType<typeof sanitizeSettings> }} props
 */
function ChatSoundSection({ s }) {
  const previewAt = useRef(0);
  const preview = () => {
    const now = Date.now();
    if (now - previewAt.current < 400) return;
    previewAt.current = now;
    audio.chatNotification({ preview: true });
  };
  const { min, max } = CHAT_COOLDOWN;
  const pct = Math.round(((s.chatCooldown - min) / (max - min)) * 100);
  return html`<${Toggle} label=${t('聊天提示音')} micro="CHAT SOUND" value=${s.chatSound}
      onChange=${(/** @type {boolean} */ v) => { updateSettings({ chatSound: v }); if (v) preview(); }} />
    ${s.chatSound ? html`<${Slider} label=${t('提示音音量')} micro="CHAT VOLUME" icon="signal" value=${s.chatVolume}
        onInput=${(/** @type {number} */ v) => { updateSettings({ chatVolume: v }); preview(); }} />
      <label class="set-row">
        <span class="set-row__label"><${Icon} name="hourglass" />${t('提示间隔')}<${MicroLabel}>COOLDOWN<//></span>
        <input class="set-range" type="range" min=${min} max=${max} step="1" value=${s.chatCooldown} style=${`--pct:${pct}%`}
          data-testid="chat-cooldown" onInput=${(/** @type {Event & { currentTarget: HTMLInputElement }} */ e) => updateSettings({ chatCooldown: Number(e.currentTarget.value) })} />
        <span class="set-row__val num">${t('{n}秒', { n: s.chatCooldown })}</span>
      </label>
      <${Toggle} label=${t('阵营选择提示')} micro="FACTION ALERTS" value=${s.chatFactionAlerts} onChange=${(/** @type {boolean} */ v) => updateSettings({ chatFactionAlerts: v })} />
      <p class="set-hint">${t('房间和对局中其他玩家发来新消息时播放表情提示音。提示音播放中或提示间隔内收到的消息不再提示。')}</p>` : null}`;
}

/** 浏览器通知: the permission's words. @type {Readonly<Record<'default'|'granted'|'denied', string>>} */
const PERM_WORDS = { default: N_('未允许'), granted: N_('已允许'), denied: N_('已阻止') };

/**
 * 创建者呼叫提醒 (docs/rules/ui.md 「대기실 호출」): whether the host's call in the waiting room alerts this page
 * (ui/roomNudge.js), then the browser's permission for its system notification — the state, and 允许通知 while the
 * browser has not been asked (a page without notifications has no row).
 * @param {{ s: ReturnType<typeof sanitizeSettings> }} props
 */
function CallAlertSection({ s }) {
  const perm = /** @type {'default' | 'granted' | 'denied' | null} */ (useStore((n) => n.perm, Object.is, notifyStore));
  useEffect(() => { notifyStore.set({ perm: notifyPermission() }); }, []); // changed in the browser's settings meanwhile
  return html`<${Toggle} label=${t('创建者呼叫提醒')} micro="CALL ALERT" value=${s.callAlert} onChange=${(/** @type {boolean} */ v) => updateSettings({ callAlert: v })} />
    ${perm ? html`<div class="set-row" data-testid="call-perm">
      <span class="set-row__label">${t('浏览器通知')}<${MicroLabel}>NOTIFICATION<//></span>
      <span class="set-perm"><span class=${`set-perm__st is-${perm}`}>${t(PERM_WORDS[perm])}</span>
        ${perm === 'default' ? html`<${Button} variant="secondary" onClick=${() => { void askNotifyPermission(); }}>${t('允许通知')}<//>` : null}</span>
    </div>` : null}
    <p class="set-hint">${t('创建者呼叫你时，标签页标题会闪烁并播放提示音。允许浏览器通知后，即使在其他标签页或窗口最小化时也会弹出通知。')}</p>`;
}

/** @type {['auto'|'high'|'medium'|'low', string][]} */
const QUALITY = [['auto', N_('自动')], ['high', N_('高')], ['medium', N_('中')], ['low', N_('低')]];
const QUALITY_LABEL = Object.fromEntries(QUALITY);

/** Under 画面质量 while 「自动」 is chosen: what it does and the preset in effect (render/auto-quality.js). */
function AutoQualityHint() {
  const [q, setQ] = useState(autoQuality);
  useEffect(() => onAutoQuality(setQ), []);
  return html`<p class="set-hint" data-testid="auto-quality"><strong>${t('当前：{q}', { q: t(QUALITY_LABEL[q]) })}</strong>${' · '}${t('自动：画面持续卡顿时降为「中」，恢复流畅后回到「高」。')}</p>`;
}
/** 协议启动画面: the VS scene or the compact cards (settings.vsLoading). @type {[boolean, string][]} */
const VS_SCREEN_LOOKS = [[true, N_('VS 演出')], [false, N_('简洁')]];
/** settings → 画面 「伤害统计样式」 (ui/roundDamage.js; ROUND_DAMAGE_STYLES) @type {['auto'|'full'|'compact', string][]} */
const ROUND_DAMAGE_LOOKS = [['auto', N_('自动')], ['full', N_('详细')], ['compact', N_('简洁')]];

/**
 * 数字单位: how large numbers are shortened (fmtNum: the damage broadcast, the result screen, HP, the stats) — each choice
 * shows 200000 in its style; 万 / 亿 only in a language that names its own units (the Korean 만 / 억, maintainer decision
 * 2026-10-24). The highlighted choice is the one in effect, the language's own while nothing was picked.
 */
function NumberUnitsSetting() {
  const units = langInfo()?.numberUnits;
  const cur = numberUnitMode();
  const opts = /** @type {['myriad'|'thousand'|'full', string][]} */ ([units ? ['myriad', `20${units[0]}`] : null, ['thousand', '200K'], ['full', '200,000']]).filter(Boolean);
  return html`<div class="set-row" data-number-units=${cur}>
    <span class="set-row__label">${t('数字单位')}<${MicroLabel}>NUMBER UNITS<//></span>
    <div class="set-seg" role="radiogroup">
      ${opts.map(([id, label]) => html`<button key=${id} type="button" role="radio" aria-checked=${cur === id ? 'true' : 'false'}
        class=${cur === id ? 'is-on' : ''} onClick=${() => updateSettings({ numberUnits: id })}>${label}</button>`)}
    </div>
  </div>
  <p class="set-hint">${t('伤害播报、结算、生命值等较大数字的显示方式。')}</p>`;
}
/** The rebindable shortcuts' names (msgids), by action. @type {Readonly<Record<string, string>>} */
const HOTKEY_NAMES = { refresh: N_('刷新商店'), freeze: N_('冻结 / 解冻商店'), levelUp: N_('升级调度中心'), retreat: N_('撤退选中干员'),
  sell: N_('出售选中干员'), ready: N_('准备就绪'), viewEnemy: N_('查看敌人'), shop: N_('展开 / 收起商店'), pause: N_('暂停（独立模拟）') };

/**
 * 快捷键: each shortcut with its key. Click its key (or Enter / Space on it) and press the new one: Esc cancels (the
 * dialog stays open), Tab leaves, a key held with Ctrl / Alt / ⌘ or one the interface keeps is refused, a key another
 * shortcut has is swapped — the line under the list says what happened; 恢复默认 restores the keys of 0.1.4. Esc
 * (cancel / close) is fixed. On a touch-only device the section says the keys need a keyboard and folds the list (an
 * attached keyboard still uses it).
 * @param {{ keys: Record<string, string>, touchUi: boolean }} props
 */
function HotkeySection({ keys, touchUi }) {
  const [waiting, setWaiting] = useState(/** @type {HotkeyAction | null} */ (null)); // the action waiting for its new key
  const [note, setNote] = useState(/** @type {{ text: string, warn?: boolean } | null} */ (null));       // { text, warn }: the result line
  // a layout effect: the key listener is on as soon as the key shows that it waits (an Esc right after the click must
  // end the wait, never reach the dialog's own Esc)
  useLayoutEffect(() => {
    if (!waiting) return undefined;
    const name = t(HOTKEY_NAMES[waiting]);
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      const r = captureHotkey(e);
      if (r.kind === 'leave') { setWaiting(null); return; } // Tab: the focus moves on
      // ahead of the dialog's own Esc (it stays open), a focused button's Enter / Space and every other key handler
      e.preventDefault();
      e.stopImmediatePropagation();
      if (r.kind === 'ignore') return;
      const cur = settingsStore.get().keys;
      if (r.kind === 'cancel') {
        setWaiting(null);
        setNote({ text: t('已取消，「{action}」仍是 {key}', { action: name, key: hotkeyLabel(cur[waiting]) }) });
        return;
      }
      if (r.kind === 'refuse') {
        setNote({ warn: true, text: r.reason === 'modifier' ? t('快捷键只能是单个按键，不能搭配 Ctrl、Alt 或 ⌘')
          : t('{key} 不能设为快捷键：Esc、Tab、Enter、方向键和功能键留给界面使用', { key: r.name }) });
        return;
      }
      const res = rebindHotkey(cur, waiting, r.code);
      updateSettings({ keys: res.keys });
      setWaiting(null);
      const key = hotkeyLabel(r.code);
      setNote({ text: res.swapped
        ? t('「{action}」已改为 {key}；「{other}」原来用 {key}，已换成 {old}', { action: name, key, other: t(HOTKEY_NAMES[res.swapped]), old: hotkeyLabel(res.keys[res.swapped]) })
        : t('「{action}」已改为 {key}', { action: name, key }) });
    };
    // a press anywhere but the waiting key ends the wait (another key starts its own)
    const onDown = (/** @type {PointerEvent} */ e) => { if (!(e.target instanceof Element) || !e.target.closest('.set-key.is-waiting')) setWaiting(null); };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onDown, true);
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('pointerdown', onDown, true); };
  }, [waiting]);

  const status = note ? note.text : waiting ? t('请按下「{action}」的新按键（Esc 取消）', { action: t(HOTKEY_NAMES[waiting]) }) : '';
  const list = html`<ul class="set-keys__list">
    ${HOTKEY_ACTIONS.map((a) => {
      const on = waiting === a;
      const label = hotkeyLabel(keys?.[a]);
      return html`<li key=${a} class="set-keys__row">
        <span class="set-keys__name">${t(HOTKEY_NAMES[a])}</span>
        <button type="button" class=${cx('set-key', on && 'is-waiting')} data-action=${a} aria-pressed=${on ? 'true' : 'false'}
          aria-label=${t('更改「{action}」的快捷键（当前：{key}）', { action: t(HOTKEY_NAMES[a]), key: label })}
          onClick=${() => { setNote(null); setWaiting((w) => (w === a ? null : a)); }}>
          ${on ? html`<span class="set-key__wait">${t('按下新按键…')}</span>` : html`<kbd>${label}</kbd>`}
        </button>
      </li>`;
    })}
    <li class="set-keys__row is-fixed">
      <span class="set-keys__name">${t('取消 / 关闭')}</span>
      <span class="set-key is-fixed"><kbd>Esc</kbd><small>${t('不可更改')}</small></span>
    </li>
  </ul>
  <p class=${cx('set-keys__note', note?.warn && 'is-warn')} role="status" aria-live="polite">${status}</p>`;
  return html`<section class="set-keys" aria-labelledby="set-keys-title">
    <div class="set-keys__head">
      <span class="set-row__label" id="set-keys-title">${t('快捷键')}<${MicroLabel}>HOTKEYS<//></span>
      <${Button} variant="ghost" size="sm" icon="refresh" class="set-keys__reset" disabled=${isDefaultHotkeys(keys)}
        onClick=${() => { setWaiting(null); updateSettings({ keys: DEFAULT_HOTKEYS }); setNote({ text: t('已恢复默认快捷键') }); }}>${t('恢复默认')}<//>
    </div>
    ${touchUi ? html`<p class="set-hint">${t('快捷键需要实体键盘；触屏设备连接键盘后可用')}</p>
      <details class="set-keys__more"><summary>${t('查看 / 更改快捷键')}</summary>${list}</details>` : list}
  </section>`;
}

/**
 * Where a report goes (shown as text the player can select; a link may open nothing): our own repository's tracker, not
 * upstream's — this fork's reports are ours to triage (maintainer decision 2026-10-09: this address, before the repository
 * exists — it opens once the repository is created).
 */
export const ISSUES_URL = 'https://github.com/LazyDeltaLima/Myeongto-Replica/issues';

/**
 * 问题反馈: copy the diagnostics of this page (diag.js) for a GitHub issue — the errors recorded since the page opened,
 * this browser and device, where the player is, and, switched on by default while a battle is on screen, that battle's
 * spec (the dev tools replay it). Player names, the room code and the token are replaced; nothing is uploaded. Laid out
 * like 快捷键 (a head with its button, a hint, the result line); the battle switch is the settings' Toggle, and
 * when the clipboard refuses (some in-app browsers), the report is shown selected in a box styled like 干员调配's 导出.
 */
/** The result line of 复制诊断信息, by outcome (msgids: translated when shown, so a language switch reaches it). */
const DIAG_NOTES = { copied: N_('已复制诊断信息，可以粘贴到 GitHub issue 中'), refused: N_('无法写入剪贴板，请手动复制下面的内容') };

function DiagSection() {
  const [attach, setAttach] = useState(true);
  const [note, setNote] = useState(/** @type {'copied' | 'refused' | null} */ (null));       // 'copied' | 'refused' | null: the result line
  const [manual, setManual] = useState(/** @type {string | null} */ (null));   // the report, when the clipboard refused it
  const boxRef = useRef(/** @type {HTMLTextAreaElement | null} */ (null));
  // the box opens selected for a manual copy, scrolled to its first line (select() leaves it at the end)
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (manual && el) { el.focus(); el.select(); el.scrollTop = 0; }
  }, [manual]);
  const n = errorCount();
  const battle = currentBattle();
  const copy = async () => {
    const text = diagnosticsText({ state: store.get(), settings: settingsStore.get(), attachBattle: attach && !!battle });
    const ok = await copyText(text);
    setManual(ok ? null : text);
    setNote(ok ? 'copied' : 'refused');
  };
  return html`<section class="set-diag" aria-labelledby="set-diag-title">
    <div class="set-keys__head">
      <span class="set-row__label" id="set-diag-title">${t('问题反馈')}<${MicroLabel}>DIAGNOSTICS<//></span>
      <${Button} variant="ghost" size="sm" icon="copy" class="set-diag__copy" data-testid="diag-copy" onClick=${copy}>${t('复制诊断信息')}<//>
    </div>
    <p class="set-hint">${t('遇到问题时，复制诊断信息并粘贴到 GitHub issue 中，开发者就能看到出错时的情况。诊断信息只在本机生成，不会自动上传；玩家名和房间号会被替换。')}</p>
    <div class="set-diag__meta">
      <span class="set-diag__stat">${t('已记录的错误')}<b class=${cx('set-diag__count num', n > 0 && 'is-warn')} data-testid="diag-count">${n}</b></span>
      <span class="set-diag__url">${ISSUES_URL.replace(/^https:\/\//, '')}</span>
    </div>
    ${battle ? html`<${Toggle} label=${t('附上本场战斗')} micro="BATTLE DATA" value=${attach} onChange=${setAttach} />
      <p class="set-hint set-diag__battle-hint">${t('开发者可以用附上的战斗数据重现这场战斗。')}</p>` : null}
    ${note ? html`<p class=${cx('set-keys__note', note === 'refused' && 'is-warn')} role="status" aria-live="polite">${t(DIAG_NOTES[note])}</p>` : null}
    ${manual ? html`<textarea ref=${boxRef} class="set-diag__text" data-testid="diag-text" spellcheck=${false} readOnly
      aria-label=${t('诊断信息')} value=${manual}></textarea>` : null}
  </section>`;
}

/** The tabs of the settings modal, by what their rows set (msgids: translated when shown). */
const SETTINGS_TABS = [['general', N_('通用')], ['resources', N_('资源')], ['sound', N_('声音')], ['chat', N_('聊天提示')], ['display', N_('画面')],
  ['theme', N_('主题')], ['keys', N_('快捷键')], ['diag', N_('问题反馈')]];
/** The tab the modal opened on last (this page only): the modal reopens where the player left it. */
let lastTab = 'general';

/**
 * 通用 「保持屏幕常亮」 (upstream PR #574, ported by hand as one three-way choice, maintainer decision 2026-11-13): never,
 * during a match's combat (the default), or whenever the page is shown — full screen or not, so an iPhone (no element
 * fullscreen) gets it too. The lock itself is main.js App's (ui/device.js useScreenWakeLock); on iOS the hint adds what
 * WebKit does there.
 * @param {{ s: ReturnType<typeof sanitizeSettings> }} props
 */
function WakeLockSetting({ s }) {
  const [ios] = useState(() => isIOS());
  const label = (/** @type {string} */ id) => (id === 'off' ? tc('toggle', '关闭') : id === 'combat' ? t('战斗中') : t('始终'));
  return html`<div class="set-row" data-testid="wake-lock">
      <span class="set-row__label">${t('保持屏幕常亮')}<${MicroLabel}>SCREEN WAKE LOCK<//></span>
      <div class="set-seg" role="radiogroup">
        ${SCREEN_WAKE_MODES.map((id) => html`<button key=${id} type="button" role="radio" aria-checked=${s.screenWakeLock === id ? 'true' : 'false'}
          class=${s.screenWakeLock === id ? 'is-on' : ''} onClick=${() => updateSettings({ screenWakeLock: id })}>${label(id)}</button>`)}
      </div>
    </div>
    <p class="set-hint">${t('防止屏幕自动熄灭。战斗中：仅在作战阶段 · 始终：浏览游戏期间一直保持（无需全屏）。需要 HTTPS 和浏览器支持。')}${ios
      ? ` ${t('添加到主屏幕的应用需要 iOS 18.4 或更高版本，低电量模式下可能不生效。')}` : ''}</p>`;
}

/**
 * One tab's rows: 通用 (language), 资源 (the resource download, the skin data), 声音, 聊天提示, 画面 (maintainer decision 2026-10-14),
 * 主题 (the official UI themes and 主题动画, ui/themePicker.js — maintainer decision 2026-11-29), 快捷键,
 * 问题反馈 — the last two keep their own heads (each with its button).
 * @param {{ id: string, children?: unknown }} props
 */
function SetPanel({ id, children }) {
  return html`<section class=${`set-sec set-sec--${id}`} role="tabpanel" aria-label=${t(/** @type {string[]} */ (SETTINGS_TABS.find(([k]) => k === id))[1])}
    data-testid=${`set-sec-${id}`}>${children}</section>`;
}

/**
 * Settings modal.
 * @param {{ open: boolean, onClose: Function }} props
 */
export function SettingsModal({ open, onClose }) {
  const s = useSettings();
  const [tested, setTested] = useState(false);
  const [touchUi] = useState(() => detectFeatures().coarse && !detectFeatures().fine);
  const mtNote = machineTranslationNote(); // a pack marked as machine translation says so under the switch
  const [picked, setTabState] = useState(lastTab);
  const setTab = (/** @type {string} */ id) => { lastTab = id; setTabState(id); };
  // 资源: only where the download works (a secure context and a list on the server — resources.js phase 'off' otherwise)
  const resOn = useStore((r) => r.phase !== 'off', Object.is, resStore);
  const tabs = SETTINGS_TABS.filter(([id]) => resOn || id !== 'resources');
  const tab = tabs.some(([id]) => id === picked) ? picked : 'general';
  return html`<${Modal} open=${open} onClose=${onClose} title=${t('设置')} micro="SETTINGS" width="7.4rem"
    actions=${html`<${Button} variant="secondary" icon="book" class="set-guide" onClick=${() => openGuide(0)}>${t('玩法说明')}<//>
      <${Button} variant="primary" icon="check" onClick=${onClose}>${t('完成')}<//>`}>
    <div class="set-list">
      <${Tabs} class="set-tabs" size="sm" value=${tab} onChange=${setTab} items=${tabs.map(([id, label]) => ({ id, label: t(label) }))} />
      ${tab === 'general' ? html`<${SetPanel} id="general">
        <div class="set-row">
          <span class="set-row__label">${t('语言')}<${MicroLabel}>LANGUAGE<//></span>
          <${LangToggle} class="set-lang" />
        </div>
        ${mtNote ? html`<p class="set-hint set-lang-note" data-testid="lang-mt-note">${mtNote}</p>` : null}
        <${WakeLockSetting} s=${s} />
      <//>` : null}
      ${tab === 'resources' ? html`<${SetPanel} id="resources">
        <${ResourceSetting} />
        <${SkinPackSetting} others=${s.otherSkins} onOthers=${(/** @type {boolean} */ v) => updateSettings({ otherSkins: v })} />
      <//>` : null}
      ${tab === 'sound' ? html`<${SetPanel} id="sound">
        <${Slider} label=${t('背景音乐')} micro="BGM" icon="play" value=${s.bgm} onInput=${(/** @type {number} */ v) => updateSettings({ bgm: v })} />
        <${Slider} label=${t('干员语音')} micro="VOICE" icon="mic" value=${s.voice} onInput=${(/** @type {number} */ v) => updateSettings({ voice: v })} />
        <${Slider} label=${t('音效')} micro="SFX" icon="signal" value=${s.sfx}
          onInput=${(/** @type {number} */ v) => { updateSettings({ sfx: v }); if (!tested) { setTested(true); setTimeout(() => setTested(false), 400); audio.sfx('click'); } }} />
        <${VoiceSetting} />${/* local patch */ ''}
        <${Toggle} label=${t('静音')} micro="MUTE" value=${s.muted} onChange=${(/** @type {boolean} */ v) => updateSettings({ muted: v })} />
      <//>` : null}
      ${tab === 'chat' ? html`<${SetPanel} id="chat">
        <${ChatSoundSection} s=${s} />
        <${CallAlertSection} s=${s} />
        <${Toggle} label=${t('显示聊天时间')} value=${s.chatShowTime} onChange=${(/** @type {boolean} */ v) => updateSettings({ chatShowTime: v })} />
        <${Toggle} label=${t('常驻最近 3 条消息')} micro="PIN RECENT" value=${s.chatPinRecent} onChange=${(/** @type {boolean} */ v) => updateSettings({ chatPinRecent: v })} />
        <p class="set-hint">${t('开启后对局中聊天收起时，最近 3 条聊天消息一直显示在聊天按钮上方，不再几秒后消失。')}</p>
      <//>` : null}
      ${tab === 'display' ? html`<${SetPanel} id="display">
        <${Toggle} label=${t('显示伤害数字')} micro="DAMAGE NUMBERS" value=${s.damageNumbers} onChange=${(/** @type {boolean} */ v) => updateSettings({ damageNumbers: v })} />
        ${s.damageNumbers ? html`<${NumberStyleSetting} />` : ''}${/* local patch: 官方 / 全部 numbers */ ''}
        <div class="set-row">
          <span class="set-row__label">${t('画面质量')}<${MicroLabel}>QUALITY<//></span>
          <div class="set-seg" role="radiogroup">
            ${QUALITY.map(([id, label]) => html`<button key=${id} type="button" role="radio" aria-checked=${s.quality === id ? 'true' : 'false'}
              class=${s.quality === id ? 'is-on' : ''} onClick=${() => updateSettings({ quality: id })}>${t(label)}</button>`)}
          </div>
        </div>
        ${s.quality === 'auto' ? html`<${AutoQualityHint} />` : null}
        <div class="set-row">
          <span class="set-row__label">${t('帧率上限')}<${MicroLabel}>FPS LIMIT<//></span>
          <div class="set-seg" role="radiogroup">
            ${FRAME_LIMITS.map((v) => html`<button key=${v} type="button" role="radio" aria-checked=${s.frameLimit === v ? 'true' : 'false'}
              class=${s.frameLimit === v ? 'is-on' : ''} onClick=${() => updateSettings({ frameLimit: v })}>${v ? String(v) : t('无')}</button>`)}
          </div>
        </div>
        <div class="set-row">
          <span class="set-row__label">${t('拿起棋子时侧面镜头')}<${MicroLabel}>SIDE CAMERA<//></span>
          <div class="set-seg" role="radiogroup">
            ${SIDE_CAMERA_MODES.map((id) => html`<button key=${id} type="button" role="radio" aria-checked=${s.sideCamera === id ? 'true' : 'false'}
              class=${s.sideCamera === id ? 'is-on' : ''} onClick=${() => updateSettings({ sideCamera: id })}>${id === 'auto' ? t('自动') : id === 'on' ? tc('toggle', '开启') : tc('toggle', '关闭')}</button>`)}
          </div>
        </div>
        <p class="set-hint">${t('拿起或选中棋子时，镜头侧转观察棋盘。自动：盟约开启，规程关闭（与各赛季的官方画面相同）。')}</p>
        <div class="set-row">
          <span class="set-row__label">${t('协议启动画面')}<${MicroLabel}>LOADING SCREEN<//></span>
          <div class="set-seg" role="radiogroup">
            ${VS_SCREEN_LOOKS.map(([v, label]) => html`<button key=${String(v)} type="button" role="radio" aria-checked=${s.vsLoading === v ? 'true' : 'false'}
              class=${s.vsLoading === v ? 'is-on' : ''} onClick=${() => updateSettings({ vsLoading: v })}>${t(label)}</button>`)}
          </div>
        </div>
        <p class="set-hint">${t('作战前的加载画面。VS 演出：规程赛季的官方画面，我方干员与敌人对峙；简洁：只显示参战者卡片。')}</p>
        <!-- maintainer decision 2026-11-07: no such choice in the official game; the fold always applies.
        <${Toggle} label=${t('拿起棋子时收起商店')} micro="DEPLOY FOLD" value=${s.deployFold} onChange=${(/** @type {boolean} */ v) => updateSettings({ deployFold: v })} />
        -->
        <${NumberUnitsSetting} />
        <${Toggle} label=${t('精锐干员标记')} micro="ELITE BADGE" value=${s.eliteBadge} onChange=${(/** @type {boolean} */ v) => updateSettings({ eliteBadge: v })} />
        <${Toggle} label=${t('回合伤害统计')} micro="ROUND DAMAGE" value=${s.roundDamage} onChange=${(/** @type {boolean} */ v) => updateSettings({ roundDamage: v })} />
        ${s.roundDamage ? html`<div class="set-row">
          <span class="set-row__label">${t('伤害统计样式')}<${MicroLabel}>DAMAGE STYLE<//></span>
          <div class="set-seg" role="radiogroup">
            ${ROUND_DAMAGE_LOOKS.map(([id, label]) => html`<button key=${id} type="button" role="radio" aria-checked=${s.roundDamageStyle === id ? 'true' : 'false'}
              class=${s.roundDamageStyle === id ? 'is-on' : ''} onClick=${() => updateSettings({ roundDamageStyle: id })}>${t(label)}</button>`)}
          </div>
        </div>` : null}
        <p class="set-hint">${t('对局中显示每名干员在自己的作战中造成的伤害和治疗（作战中实时，整备时为上一场作战），召唤物计入召唤者，不含联防。自动：电脑为详细，手机为简洁。')}</p>
        <${Toggle} label=${t('对局通知')} micro="MATCH NOTICES" value=${s.matchNotices} onChange=${(/** @type {boolean} */ v) => updateSettings({ matchNotices: v })} />
        <p class="set-hint">${t('关闭后对局中不再弹出任何通知：获得干员、盟约资金等提示，干员退回整备区、淘汰等警告，以及操作无法执行的原因。')}</p>
        <${UiScaleSetting} />${/* local patch */ ''}
        <${GpuNote} />
      <//>` : null}
      ${tab === 'theme' ? html`<${SetPanel} id="theme">
        <${ThemeSection} uiTheme=${s.uiTheme} onWear=${(/** @type {string} */ v) => updateSettings({ uiTheme: v })} />
        <${Toggle} label=${t('主题动画')} micro="THEME MOTION" value=${s.themeMotion} onChange=${(/** @type {boolean} */ v) => updateSettings({ themeMotion: v })} />
      <//>` : null}
      ${tab === 'keys' ? html`<${SetPanel} id="keys">
        <${HotkeySection} keys=${s.keys} touchUi=${touchUi} />
        <p class="set-hint">${touchUi ? t('触屏操作：点击单位选中（撤退 / 出售）· 长按单位或卡牌查看详情 · 拖动部署后滑动选择朝向') : t('右键查看详情')}</p>
      <//>` : null}
      ${tab === 'diag' ? html`<${SetPanel} id="diag"><${DiagSection} /><//>` : null}
    </div>
  <//>`;
}

/**
 * The 设置 button of the lobby and the room (GitHub #238 — before it the settings were reachable only from the title
 * screen and a running match): the twin of the 玩法说明 button (ui/guide.js GuideButton), with the settings modal behind it
 * (mounted only while open). The same modal as the title screen's and the match's: nothing in it is match-only.
 * @param {{ class?: string, size?: 'sm'|'md'|'lg'|'xl', variant?: string, label?: string, square?: boolean }} props
 */
export function SettingsButton({ class: cls, size = 'sm', variant = 'ghost', label = t('设置'), square = false }) {
  const [open, setOpen] = useState(false);
  // `square`: the gear alone (the lobby's top bar), the name stays title / aria-label — like GuideButton's
  return html`<${Button} variant=${variant} size=${size} square=${square} class=${cx('settings-btn', cls)} onClick=${() => setOpen(true)}
      title=${t('设置')} aria-label=${t('设置')} data-testid="settings-btn"><${GIcon} name="gear" class="btn__icon" />${square ? null : label}<//>
    ${open ? html`<${SettingsModal} open=${true} onClose=${() => setOpen(false)} />` : null}`;
}
