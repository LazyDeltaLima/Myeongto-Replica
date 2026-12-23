// The server refuses this page (a browser or IP ban, server/net.js CLOSE.BANNED): it says until when, and nothing about which
// ban or why (maintainer decision 2026-12-23; docs/rules/ui.md 「브라우저 밴과 IP 밴」). net.js does not reconnect by itself.
import { html, Button, Modal } from './components.js';
import { ISSUES_URL } from './settings.js';
import { net } from '../net.js';
import { store, useStore } from '../store.js';
import { getLang, t } from '../../../shared/i18n.js';

/** Month, day and time in the player's language, with the year when it is another one. @param {number} until ms */
export function blockedUntil(until, now = Date.now(), lang = getLang()) {
  const d = new Date(until);
  return new Intl.DateTimeFormat(lang, { ...(d.getFullYear() !== new Date(now).getFullYear() && { year: 'numeric' }), month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
}

export function BlockedNotice() {
  const blocked = useStore((s) => s.ui.blocked);
  const again = () => { store.patch('ui', { blocked: null }); net.connect(); };
  return html`<${Modal} open=${!!blocked} title=${t('访问受限')} closeOnBackdrop=${false}
    actions=${html`<${Button} variant="secondary" data-testid="blocked-contact" onClick=${() => window.open(ISSUES_URL, '_blank', 'noopener')}>${t('联系管理员')}<//>
      <${Button} variant="primary" data-testid="blocked-retry" onClick=${again}>${t('重新连接')}<//>`}>
    <p data-testid="blocked-text">${blocked?.until ? t('{time}之前无法进入游戏。', { time: blockedUntil(blocked.until) }) : t('无法进入游戏。')}</p>
  <//>`;
}
