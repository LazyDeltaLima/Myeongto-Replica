// ui/voiceSetting.js — the settings row of the voice language (voice.js: the lines, the language store).

import { html, MicroLabel } from './components.js';
import { useStore } from '../store.js';
import { voiceStore, setVoiceLang, VOICE_LANGS, voiceLangLabel } from '../voice.js';
import { t } from '../../../shared/i18n.js';

/** Settings row (ui/settings.js): the voice language (the volume is upstream's 干员语音 slider). */
export function VoiceSetting() {
  const s = useStore((x) => x, Object.is, voiceStore);
  return html`<div class="set-row">
      <span class="set-row__label">${t('语音语言')}<${MicroLabel}>VOICE LANGUAGE<//></span>
      <div class="set-seg" role="radiogroup">
        ${VOICE_LANGS.map(([id, label]) => html`<button key=${id} type="button" role="radio" aria-checked=${s.lang === id ? 'true' : 'false'}
          class=${s.lang === id ? 'is-on' : ''} onClick=${() => setVoiceLang(id)}>${voiceLangLabel(id, label)}</button>`)}
      </div>
    </div>`;
}
