// The settings' 主题 tab and its full-screen picker (maintainer decisions 2026-11-15 and 2026-11-29; docs/rules/ui.md
// 「우르수스 단결단 테마 HUD」): the official UI themes this server lists — the default 卫戍协议终端 (ac_n_initial, the
// setting `uiTheme` '') and 乌萨斯齐心团 (ac_n_iron) — read from the theme season's config `uiThemes` (tools/build-data.mjs
// uiThemesOf: activity_table autoChessData.skinDataDict, no table here), their pictures from the season UI extract
// (season/<id>/themeselect, tools/local-extract/season_ui.py).
//
//   ThemeSection({ worn, onWear })  the tab: the two official list cards (auto_chess_variant_skin_list_item — one press
//                                    wears that theme, the check moves), 主题预览 (opens the picker on the worn theme)
//                                    and the one-line note that the themes apply to 规程 only; each time it opens it reads
//                                    the art manifest again (rereadGroups) and a worn theme no longer served falls back
//                                    to the default with the broken notice (upstream f2fea2d80, prefab/theme.js recheckTheme)
//   rereadGroups(fetchImpl?)         data/local-assets.json `groups`, asked of the server again (no-cache); null on a failure
//   ThemePicker(o)                   the full screen (auto_chess_variant_skin_list_state at the HUD unit): the preview of
//                                    the theme looked at, the card list (a press looks at it), the bottom bar — its name
//                                    and text, 卫戍语音, 设置主题 / 使用中 — and the back tile (our exit tile, no ping)
//
// Every box comes from the official prefabs' RectTransforms (css/theme-picker.css, generated from their layout); the
// picker leaves out what this server has no use for (maintainer decision 2026-11-29): the 更新时间 sort box (two themes),
// 效果预览 (its state is not extracted), the lock and the 「new」 mark (every theme is open), the 可露希尔 card (never offered).

import { useEffect, useMemo, useReducer, useRef, useState } from '../../vendor/hooks.module.js';
import { createPortal } from '../../vendor/preact.module.js';
import { html, Modal, Button, MicroLabel, Icon } from './components.js';
import { data, localAsset, useData } from '../data.js';
import { OFFICIAL_THEMES, THEME_IDS, canWearTheme, recheckTheme } from './prefab/theme.js';
import { usePrefabPack } from './prefab/view.js';
import { THEME_VOICE_TRIGGERS, themeVoiceTable } from './themeVoice.js';
import { audio } from '../audio.js';
import { t } from '../../../shared/i18n.js';

/**
 * @typedef {{ id: string, name: string, desc: string, sortId: number, thumbnail: string, preview: string, voice: string }} UiTheme
 *   config `uiThemes[id]` (docs/DATA.md)
 */

/** The season whose config lists the themes (the seasons of OFFICIAL_THEMES: 规程). */
const THEME_SEASON = Object.values(OFFICIAL_THEMES)[0]?.seasons[0] || '';

/** The picker's sprites (season/<id>/themeselect): CSS variable → extract name (css/theme-picker.css var(--tpa-…)). */
const SPRITES = Object.freeze(['list_bottom_mask', 'variant_skin_bottom_bg', 'variant_skin_btn_small', 'variant_skin_voice_icon',
  'variant_skin_btn_confirm', 'variant_skin_btn_selected', 'variant_skin_panel_back', 'variant_skin_item_name_bg',
  'variant_skin_applied_icon', 'variant_skin_select_frame']);

/** @param {string} name */
const art = (name) => (THEME_SEASON ? localAsset(`season/${THEME_SEASON}/themeselect`, name) : null);

/** The style that hands the sprites to css/theme-picker.css ('' without the extract: the CSS stand-ins). */
function spriteVars() {
  return SPRITES.map((n) => { const u = art(n); return u ? `--tpa-${n.replace(/_/g, '-')}:url("${u}")` : ''; }).filter(Boolean).join(';');
}

/** The setting `uiTheme` of a theme id: '' for the default (an id that is not an official theme of ui/prefab/theme.js). @param {string} id */
export const themeSetting = (id) => (id && THEME_IDS.includes(id) ? id : '');

/**
 * The listed themes in the table's order (sortId), from the config record (null fields and foreign keys dropped).
 * @param {unknown} rec config `uiThemes`
 * @returns {UiTheme[]}
 */
export function listThemes(rec) {
  if (!rec || typeof rec !== 'object') return [];
  /** @type {UiTheme[]} */
  const out = [];
  for (const v of Object.values(/** @type {Record<string, unknown>} */ (rec))) {
    if (!v || typeof v !== 'object') continue;
    const r = /** @type {Record<string, unknown>} */ (v);
    if (typeof r.id !== 'string' || !r.id) continue;
    const str = (/** @type {unknown} */ x) => (typeof x === 'string' ? x : '');
    out.push({ id: r.id, name: str(r.name), desc: str(r.desc), sortId: Number(r.sortId) || 0, thumbnail: str(r.thumbnail), preview: str(r.preview), voice: str(r.voice) || 'NONE' });
  }
  return out.sort((a, b) => a.sortId - b.sortId);
}

/** The card id the setting `uiTheme` wears: the theme itself, or the default one (the listed theme the setting cannot name). @param {UiTheme[]} themes @param {string} uiTheme */
export function wornId(themes, uiTheme) {
  if (uiTheme && themes.some((x) => x.id === uiTheme)) return uiTheme;
  return themes.find((x) => !themeSetting(x.id))?.id || '';
}

/**
 * The art manifest's groups, read again past the cache (the data store's copy stays: the page's other art keeps drawing
 * while this is in flight, and a failed re-read changes nothing — upstream loadAssetManifest(refresh)).
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<import('./prefab/view.js').Groups|null>} null when the server did not answer with a manifest
 */
export async function rereadGroups(fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') return null;
  try {
    const res = await fetchImpl('/data/local-assets.json', { cache: 'no-cache' });
    if (!res?.ok) return null;
    const doc = /** @type {{ groups?: unknown } | null} */ (await res.json());
    if (!doc || typeof doc !== 'object') return null;
    const groups = doc.groups;
    return groups && typeof groups === 'object' ? /** @type {import('./prefab/view.js').Groups} */ (groups) : {};
  } catch {
    return null;
  }
}

/** The themes of the theme season's config, re-rendered as its store loads it (the page's own store in that season). */
function useThemes() {
  const st = THEME_SEASON && data.season() !== THEME_SEASON ? (data.seasonStore(THEME_SEASON) ?? data) : data;
  const [, force] = useReducer(/** @type {(c: number, a: void) => number} */ ((c) => c + 1), 0);
  useEffect(() => {
    let alive = true;
    const unsub = st.subscribe((/** @type {string} */ n) => { if (alive && n === 'config') force(); });
    st.load('config');
    return () => { alive = false; unsub(); };
  }, [st]);
  const cfg = /** @type {{ uiThemes?: unknown } | null | undefined} */ (st.get('config'));
  return listThemes(cfg?.uiThemes);
}

/**
 * One list card (auto_chess_variant_skin_list_item): frame, picture, name plate, the worn check (panel_set) and the
 * chosen frame (panel_selected).
 * @param {{ th: UiTheme, worn: boolean, chosen: boolean, onPress: () => void }} props
 */
function ThemeCard({ th, worn, chosen, onPress }) {
  const pic = art(th.thumbnail);
  return html`<div class="tpc tm-card" data-theme=${th.id}>
    <div class="tmn tmn--panel_back_rect"></div>
    <div class="tmn tmn--img_thumbnail" style=${pic ? `background-image:url("${pic}")` : null}></div>
    <div class="tmn tmn--img_name_bg"></div>
    <div class="tmn tmn--text_skin_name">${th.name}</div>
    ${worn ? html`<div class="tmn tmn--panel_set"><div class="tmn tmn--img_applied_icon"></div></div>` : null}
    ${chosen ? html`<div class="tmn tmn--panel_selected"><div class="tmn tmn--img_select_frame"></div></div>` : null}
    <button type="button" class="tmn tmn--btn_click tm-hit" aria-label=${th.name} aria-pressed=${chosen ? 'true' : 'false'}
      data-testid=${`theme-card-${th.id}`} onClick=${onPress}></button>
  </div>`;
}

/**
 * The back: the waiting room's exit tile (matchChrome.js ExitTile, css/components.css .exit-tile — img_return, or the grey
 * CSS tile without the extract) without its ping (maintainer decision 2026-11-29). Its markup is repeated here, not
 * imported: matchChrome.js imports ui/settings.js, which imports this module.
 * @param {{ onClick: () => void }} props
 */
function BackTile({ onClick }) {
  const tile = localAsset('ui/outer', 'img_return');
  return html`<div class="exit-tile tm-back" style=${tile ? `--exit-art:url("${tile}")` : null}>
    <button type="button" class=${`exit-tile__btn${tile ? ' has-art' : ''}`} onClick=${onClick} aria-label=${t('离开')} title=${t('离开')}
      data-testid="theme-picker-back">${tile ? null : html`<${Icon} name="exit" />`}</button>
  </div>`;
}

/**
 * The 卫戍语音 lines of a theme, in the trigger table's order (its prefabs.json `voice`, ui/themeVoice.js), each once.
 * @param {string} id the theme looked at
 * @returns {string[]}
 */
function useVoiceLines(id) {
  const groups = /** @type {{ groups?: import('./prefab/view.js').Groups } | null | undefined} */ (data.get('local'))?.groups;
  const pack = usePrefabPack(groups, themeSetting(id));
  return useMemo(() => {
    const table = pack ? themeVoiceTable(/** @type {{ voice?: unknown }} */ (pack.doc), groups?.[pack.group]) : null;
    if (!table) return [];
    return [...new Set(THEME_VOICE_TRIGGERS.flatMap((k) => table[k]?.urls || []))];
  }, [pack]);
}

/**
 * The full-screen picker (auto_chess_variant_skin_list_state), over the settings: a Modal of its own in a portal on the
 * page's body (the settings' scrolling body would hold it otherwise) — the topmost, so Escape and the focus stay in it
 * (components.js modalStack); Escape and the back tile close it, and so does 设置主题 right after it wears the theme
 * (maintainer decision 2026-11-29: back to the settings without the extra press on the back tile).
 * @param {{ themes: UiTheme[], worn: string, onWear: (id: string) => void, onClose: () => void }} props
 */
export function ThemePicker({ themes, worn, onWear, onClose }) {
  const [viewing, setViewing] = useState(worn);
  const th = themes.find((x) => x.id === viewing) || themes[0];
  const lines = useVoiceLines(th?.id || '');
  const next = useRef(0);
  if (!th) return null;
  const inUse = th.id === worn;
  const pic = art(th.preview);
  // 卫戍语音: the theme's lines one by one; hidden for a theme without a voice pack (voicePackType NONE: the default) —
  // [추정·CN: whether the client hides it or greys it there is not seen; there is no line to play]
  const voice = th.voice !== 'NONE' && lines.length > 0;
  const say = () => { audio.themeVoice(lines[next.current % lines.length]); next.current += 1; };
  return html`<${Modal} open=${true} onClose=${onClose} closeOnBackdrop=${false} veilClass="tm-full" class="tm-full__box">
    <div class="tps" role="group" aria-label=${t('主题')} style=${spriteVars() || null} data-testid="theme-picker">
      <div class="tmn tmn--panel_left_preview">
        <div class="tmn tmn--img_preview" style=${pic ? `background-image:url("${pic}")` : null}></div>
        <div class="tmn tmn--obj_topmenu_back">
          <${BackTile} onClick=${onClose} />
        </div>
      </div>
      <div class="tmn tmn--panel_right_list">
        <div class="tmn tmn--img_list_bg"></div>
        <div class="tmn tmn--list_scroll"><div class="tmn tmn--viewport"><div class="tmn tmn--content">
          ${themes.map((x, i) => html`<div key=${x.id} class="tmn tmn--cell" style=${`top:calc(var(--tu) * ${127 * i})`}>
            <${ThemeCard} th=${x} worn=${x.id === worn} chosen=${x.id === th.id} onPress=${() => setViewing(x.id)} />
          </div>`)}
        </div></div></div>
      </div>
      <div class="tmn tmn--panel_bottom_bar">
        <div class="tmn tmn--img_bottom_bg"></div>
        <div class="tmn tmn--panel_owned">
          <div class="tmn tmn--text_skin_name">${th.name}</div>
          <div class="tmn tmn--text_skin_desc">${th.desc}</div>
        </div>
        ${voice ? html`<div class="tmn tmn--obj_voice_preview">
          <div class="tmn tmn--img_bkg"></div>
          <div class="tmn tmn--img_icon"></div>
          <div class="tmn tmn--text_label">${t('卫戍语音')}</div>
          <button type="button" class="tmn tmn--hotspot tm-hit" aria-label=${t('卫戍语音')} data-testid="theme-voice" onClick=${say}></button>
        </div>` : null}
        <div class="tmn tmn--grp_confirm">
          <div class="tmn tmn--toggle_confirm">
            <div class=${`tmn ${inUse ? 'tmn--obj_second_select' : 'tmn--obj_first_select'}`}>
              <div class="tmn tmn--img_bkg"></div>
              <div class="tmn tmn--text_label">${inUse ? t('使用中') : t('设置主题')}</div>
            </div>
          </div>
          <div class="tmn tmn--btn_confirm">
            <button type="button" class="tmn tmn--hotspot tm-hit" aria-label=${inUse ? t('使用中') : t('设置主题')} aria-disabled=${inUse ? 'true' : null}
              data-testid="theme-confirm" onClick=${() => { if (!inUse) { onWear(th.id); onClose(); } }}></button>
          </div>
        </div>
      </div>
    </div>
  <//>`;
}

/**
 * The 主题 tab's theme rows (ui/settings.js): the worn theme's name, the two cards (a press wears it, maintainer decision
 * 2026-11-29), 主题预览 (the picker, on the worn theme) and the note that the themes are 规程's. The settings' 主题动画 row
 * follows in settings.js. Each opening (the tab mounts it) reads the manifest again: a worn theme whose group is no longer
 * served falls back to the default with the broken notice (upstream bootUiThemes → revalidateActiveTheme), a press on a
 * theme not served is refused (upstream prepareTheme 'missing') with the same notice — upstream lists only served themes,
 * this tab lists the table's, so the refusal says why — and a valid press clears it.
 * @param {{ uiTheme: string, onWear: (setting: string) => void }} props
 */
export function ThemeSection({ uiTheme, onWear }) {
  useData('local');
  const themes = useThemes();
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  /** the groups of this opening's re-read (null until it answers) */
  const served = useRef(/** @type {import('./prefab/view.js').Groups|null} */ (null));
  const current = useRef(uiTheme);
  current.current = uiTheme;
  useEffect(() => {
    let live = true;
    rereadGroups().then((groups) => {
      if (!live || !groups) return;
      served.current = groups;
      const r = recheckTheme(current.current, groups);
      if (r.broken) { onWear(r.uiTheme); setBroken(true); }
    });
    return () => { live = false; };
  }, []);
  const worn = wornId(themes, uiTheme);
  const wornTheme = themes.find((x) => x.id === worn);
  // a theme the manifest does not serve is not worn (the notice says why); a valid choice clears the notice
  const wear = (/** @type {string} */ id) => {
    const setting = themeSetting(id);
    const groups = served.current ?? /** @type {{ groups?: import('./prefab/view.js').Groups } | null | undefined} */ (data.get('local'))?.groups ?? null;
    if (!canWearTheme(setting, groups)) { setBroken(true); return; }
    onWear(setting);
    setBroken(false);
  };
  return html`<div class="set-row tm-head">
      <span class="set-row__label">${t('主题')}<${MicroLabel}>UI THEME<//></span>
      <span class="tm-cur">${wornTheme?.name || ''}</span>
    </div>
    ${themes.length ? html`<div class="tm-cards" style=${spriteVars() || null}>
      ${themes.map((x) => html`<div key=${x.id} class="tm-cell">
        <${ThemeCard} th=${x} worn=${x.id === worn} chosen=${x.id === worn} onPress=${() => wear(x.id)} />
      </div>`)}
    </div>` : null}
    ${broken ? html`<p class="set-keys__note is-warn" role="status" data-testid="theme-broken">${t('这个主题已损坏，已回到卫戍协议终端。')}</p>` : null}
    <div class="tm-foot">
      <p class="set-hint">${t('仅适用于规程模拟。')}</p>
      ${themes.length ? html`<${Button} variant="primary" class="tm-open" onClick=${() => setOpen(true)} data-testid="theme-preview">${t('主题预览')}<//>` : null}
    </div>
    ${open ? createPortal(html`<${ThemePicker} themes=${themes} worn=${worn} onWear=${wear} onClose=${() => setOpen(false)} />`, document.body) : null}`;
}
