// ui/resourceUi.js — what the page shows of the resource pre-download (resources.js: the list, the store and the download):
//
//   <ResourceHost />     consent card + progress pill (title / lobby / room screens only, never over the match HUD)
//   <ResourceSetting />  the settings row: start (or retry) the download any time, e.g. after 以后再说; then 立绘画质
//   <SkinPackSetting />  the settings rows of the skin data: download / pause / turn off, and 其他玩家的皮肤

import { html, MicroLabel } from './components.js';
import { useStore, selectRoute } from '../store.js';
import { resStore, acceptResources, postponeResources, setResourcePack, pauseResourcePack, skinPackState } from '../resources.js';
import { voiceStore, setVoiceLang, VOICE_LANGS, voiceLangLabel } from '../voice.js';
import { illustStore, setIllustFull } from '../illust-res.js';
import { t, tc } from '../../../shared/i18n.js';
import { wholeMb } from '../util.js';
/** @import { GroupSize } from '../resources.js' */

/** 立绘画质 [标准 | 高清] (the consent card, the resource tab): the voice language's two-button control; a choice is saved
 *  at once (setIllustFull), so the card's 以后再说 keeps it. */
function IllustChoice() {
  const hi = useStore((s) => s.hi, Object.is, illustStore);
  return html`<div class="set-seg" role="radiogroup" data-testid="illust-res">
    ${/** @type {[boolean, string][]} */ ([[false, t('标准')], [true, t('高清')]]).map(([v, label]) => html`<button key=${v ? 'hi' : 'lo'} type="button" role="radio"
      aria-checked=${hi === v ? 'true' : 'false'} class=${hi === v ? 'is-on' : ''} onClick=${() => setIllustFull(v)}>${label}</button>`)}
  </div>`;
}

/**
 * The resource tab's note under 立绘画质: how much more the original resolution downloads, from the list (illustDiff) —
 * the files in no pack, and the skin data's in a second sentence when the list has the skin pack.
 * @param {Record<string, number>} d
 */
export function illustNote(d) {
  const n = wholeMb(Math.max(0, d[''] || 0));
  const m = d.skin > 0 ? wholeMb(d.skin) : 0;
  return m ? t('高清为原始尺寸，比标准多下载约 {n} MB。如已下载皮肤数据，还会再多 {m} MB。', { n, m }) : t('高清为原始尺寸，比标准多下载约 {n} MB。', { n });
}

/** Consent card (a corner card; a centered dialog on short landscape phones, where every corner holds a button) /
 *  progress pill; hidden during a match (the HUD corners are taken). */
export function ResourceHost() {
  const r = useStore((s) => s, Object.is, resStore);
  const lang = useStore((s) => s.lang, Object.is, voiceStore);
  const route = useStore(selectRoute);
  if (route === 'game') return null;
  if (r.phase === 'ask') {
    return html`<div class="res-ask-wrap"><aside class="res-ask" role="dialog" aria-label=${t('预先下载游戏资源')}>
      <strong>${t('预先下载游戏资源')}</strong>
      <p>${t('下载后图片会立即显示，不会延迟出现。建议使用 Wi-Fi。')}</p>
      <div class="res-ask__lang"><span>${t('干员语音')}</span><div class="set-seg" role="radiogroup">
        ${VOICE_LANGS.map(([id, label]) => html`<button key=${id} type="button" role="radio" aria-checked=${lang === id ? 'true' : 'false'}
          class=${lang === id ? 'is-on' : ''} onClick=${() => setVoiceLang(id)}>${voiceLangLabel(id, label)}</button>`)}
      </div></div>
      ${r.illust ? html`<div class="res-ask__lang"><span>${t('立绘画质')}</span><${IllustChoice} /></div>` : null}
      <p class="res-ask__size num" data-i18n-skip="">${wholeMb(r.bytesTotal)} MB</p>
      <div class="res-ask__btns">
        <button type="button" class="res-ask__yes" onClick=${acceptResources}>${t('下载')}</button>
        <button type="button" class="res-ask__no" onClick=${postponeResources}>${t('以后再说')}</button>
      </div>
      <p class="res-ask__note">${t('不预先下载时，游戏会在需要时逐个下载并保存在此浏览器中。')}</p>
    </aside></div>`;
  }
  if (r.phase === 'running') {
    const pct = r.bytesTotal ? Math.floor((r.bytesDone / r.bytesTotal) * 100) : 0;
    return html`<div class="res-pill" role="status"><span>${t('资源下载中')}</span> <b class="num" data-i18n-skip="">${pct}%</b></div>`;
  }
  if (r.phase === 'error') {
    return html`<div class="res-pill is-err" role="status">${r.error === 'quota' ? t('浏览器存储空间不足，无法预先下载资源') : t('资源下载中断，下次进入时继续')}</div>`;
  }
  return null;
}

const mbOf = (/** @type {number} */ n) => Math.round(n / 1048576);
const pctOf = (/** @type {GroupSize} */ g) => (g.total ? Math.floor(((g.total - g.left) / g.total) * 100) : 0);

/** Settings → 资源 「预先下载资源」 (ui/settings.js): the files in no pack — their state and size, and a button that starts
 *  or retries the download —, then 立绘画质 (IllustChoice, with illustNote) when the list has 立绘 pairs. A chosen pack's
 *  files are the skin rows' (SkinPackSetting). Hidden where the feature is off (plain http, no list on the server). */
export function ResourceSetting() {
  const r = useStore((s) => s, Object.is, resStore);
  if (r.phase === 'off') return null;
  const g = r.sizes[''] || { total: 0, left: 0 };
  const running = r.phase === 'running' && r.runGroups.includes('');
  return html`<div class="res-group">GAME</div>
  <div class="set-row res-set" data-testid="res-general">
    <span class="set-row__label">${t('预先下载资源')}<${MicroLabel}>RESOURCES<//></span>
    <div class="res-set__body">
      ${running
        ? html`<span class="res-set__state"><span>${t('资源下载中')}</span> <b class="num" data-i18n-skip="">${pctOf(g)}%</b></span>`
        : g.left > 0
          ? html`<button type="button" class="res-set__btn" onClick=${acceptResources}>
              <span>${r.phase === 'error' || r.failed ? t('重新下载') : t('下载')}</span> <span class="num" data-i18n-skip="">${wholeMb(g.left)} MB</span></button>`
          : html`<span class="res-set__state is-done">${t('已全部下载')}</span><span class="res-set__size num" data-i18n-skip="">${wholeMb(g.total)} MB</span>`}
      ${r.phase === 'error' ? html`<span class="res-set__err">${r.error === 'quota' ? t('浏览器存储空间不足，无法预先下载资源') : t('资源下载中断，下次进入时继续')}</span>` : null}
    </div>
  </div>
  <p class="set-hint res-set__hint">${t('下载战场、干员、特效和语音等全部资源。新赛季加入时一并下载。语音语言在「声音」标签中选择。')}</p>
  ${r.illust ? html`<div class="set-row res-set" data-testid="res-illust">
    <span class="set-row__label">${t('立绘画质')}<${MicroLabel}>ILLUSTRATION<//></span>
    <div class="res-set__body"><${IllustChoice} /></div>
  </div>
  <p class="set-hint res-set__hint">${illustNote(r.illust)}</p>` : null}`;
}

/**
 * Settings → 资源 「皮肤数据」 and 「其他玩家的皮肤」 (ui/settings.js; the approved layout of the resource packs' plan): the
 * skin pack turned on (downloads it, resourceWanted) or off (deletes it, resourceKept), its download's progress with a
 * pause for this page, and the switch that draws the skins other players chose — usable once the pack is chosen. Hidden
 * when the list has no skin pack.
 * @param {{ others: boolean, onOthers: (on: boolean) => void }} props
 */
export function SkinPackSetting({ others, onOthers }) {
  const r = useStore((s) => s, Object.is, resStore);
  const g = r.sizes.skin;
  if (r.phase === 'off' || !g) return null;
  const st = skinPackState(r);
  const on = st !== 'off';
  const toggle = html`<button type="button" class=${`set-toggle${on ? ' is-on' : ''}`} role="switch" aria-checked=${on ? 'true' : 'false'}
    data-testid="skin-pack" onClick=${() => setResourcePack('skin', !on)}><i></i><span>${on ? tc('toggle', '开启') : tc('toggle', '关闭')}</span></button>`;
  const progress = (/** @type {string} */ label) => html`<span class="res-set__state"><span>${label}</span> <b class="num" data-i18n-skip="">${pctOf(g)}%</b></span>
    <span class="res-set__bar" aria-hidden="true"><i style=${`width:${pctOf(g)}%`}></i></span>
    <span class="res-set__size num" data-i18n-skip="">${mbOf(g.total - g.left)} / ${wholeMb(g.total)} MB</span>`;
  const pause = (/** @type {boolean} */ stop) => html`<button type="button" class="res-set__mini" data-testid="skin-pause"
    onClick=${() => pauseResourcePack('skin', stop)}>${stop ? t('暂停') : t('继续下载')}</button>`;
  return html`<div class="res-group">SKIN</div>
  <div class="set-row res-set" data-testid="res-skin">
    <span class="set-row__label">${t('皮肤数据')}<${MicroLabel}>SKIN<//></span>
    <div class="res-set__body">
      ${st === 'off' ? html`${toggle}<span class="res-set__size">${t('约 {n} MB', { n: wholeMb(g.total) })}</span>`
        : st === 'running' ? html`${progress(t('皮肤下载中'))}${pause(true)}`
          : st === 'paused' ? html`${toggle}${progress(t('皮肤下载已暂停'))}${pause(false)}`
            : st === 'left' ? html`${toggle}<span class="res-set__size num" data-i18n-skip="">${mbOf(g.total - g.left)} / ${wholeMb(g.total)} MB</span>`
              : html`${toggle}<span class="res-set__size num" data-i18n-skip="">${wholeMb(g.total)} MB</span>`}
    </div>
  </div>
  <p class="set-hint res-set__hint">${st === 'off' ? t('下载后可以选择自己的皮肤，也能看到其他玩家选择的皮肤。不下载时所有人都显示为默认皮肤。')
    : st !== 'done' ? t('下载完成前显示为默认皮肤，下载完成后从下一场战斗开始显示皮肤。')
      : t('关闭后删除已下载的皮肤数据，所有人都显示为默认皮肤。')}</p>
  <div class="set-row res-set" data-testid="res-others">
    <span class="set-row__label">${t('其他玩家的皮肤')}<${MicroLabel}>OTHERS<//></span>
    <div class="res-set__body">
      <button type="button" class=${`set-toggle${others ? ' is-on' : ''}`} role="switch" aria-checked=${others ? 'true' : 'false'} disabled=${!on}
        onClick=${() => onOthers(!others)}><i></i><span>${others ? tc('toggle', '开启') : tc('toggle', '关闭')}</span></button>
    </div>
  </div>
  <p class="set-hint res-set__hint">${on ? t('关闭后其他玩家显示为默认皮肤，自己的皮肤照常显示。') : t('下载皮肤数据后可用。')}</p>`;
}
