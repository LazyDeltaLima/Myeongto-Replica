// 本局信息 dialog under the top bar (opened by the left 🔍, official btn_check_player / autochess_hud_player_info_dialog,
// research 09 §2.1) with two tabs:
//   本局信息 — own strategy (default), then the match's bonds and banned operators as the strategy draft's 盟约信息 dialog
//              draws them (maintainer decision 2026-11-18): ui/matchInfo.js MatchInfo — the 核心盟约 / 附加盟约 cards with
//              the client's title bars, the legend, 本局禁用干员 grouped by greyed bond (each operator opens its card); a
//              自定义 match's differences from the official rules, 规程 solo's two core bond groups (read-only). The
//              battlefield line is gone (maintainer decision 2026-11-18: the board shows it).
//   敌方情报 — the secondary enemy list: m.private.nextEnemies, for a spectator seat or an eliminated player the followed
//              player's (m.field nextEnemies) (icons, names, counts, tags, 特训 faction tags) + this match's factions and
//              the enemy leader (gameLogic leaderIdOf: the hidden one in the 隐秘核心 round). The primary enemy preview is the pen on the board
//              (the right 🔍▶▶ pans the camera there; tapping an enemy in the pen opens its detail card) — research 09 §6.2.
// The window is the client's (docs/rules/ui.md 「본판 정보의 맹약·결장 오퍼레이터를 공식 정보 화면 모양으로」, 판 안 서랍): the
// frame bg_player_info at the top left and the own strategy as mode_info_group (band_info_board, the TEAM ID / INFO
// tags); the tabs and the × are ours. The sprites are optional: without them the same boxes are drawn in CSS.
// It closes with its ×, the left 🔍, Esc or a press outside it (screens/game.js, gameLogic/shortcuts.js drawerClosesOnPress).

import { html, Icon, Tabs, MicroLabel } from './components.js';
import { Img, UnitThumb, BandIcon, RichText, GIcon, withoutNameHead } from './gameComponents.js';
import { groupEnemies, enemyTypeName, factionTypes, bossRoundOf, isHiddenRound, leaderIdOf } from './gameLogic.js';
import { matchInfoModel, MatchInfo } from './matchInfo.js';
import { grantText } from './ascensionPicks.js';
import { factionIconUrl } from '../assetUrls.js';
import { data, localAsset } from '../data.js';
import { t, tParts, N_ } from '../../../shared/i18n.js';
import { cx } from '../util.js';

/** @type {Record<string, string>} */
const TAG = { boss: N_('领袖'), bounty: N_('悬赏'), escort: N_('护卫') };

/** @import { Pub } from './gameLogic/shared.js' */
/**
 * @typedef {{ bandId?: string, [key: string]: unknown }} DrawerPriv  m.private, read for the drawer
 * @typedef {Array<{ enemyKey: string, count?: number, tag?: string, grant?: string }>} DrawerEnemies  a nextEnemies list
 */

/** @param {{ types: string[] }} props */
function FactionChips({ types }) {
  const f = data.get('factions')?.types || {};
  const m = data.get('assets');
  return html`<div class="fchips">${types.map((t) => html`<span key=${t} class="fchip" title=${f[t]?.desc || ''}>
    <${Img} src=${factionIconUrl(m, f[t]?.icon)} class="fchip__icon" /><span>${f[t]?.name || t}</span></span>`)}</div>`;
}

/**
 * A row's 「赋予：…」 tag names the 临界 card whose effect those enemies carry (docs/rules/ui.md 「임계 적 미리보기」).
 * @param {{ pub: Pub | null | undefined, enemies: DrawerEnemies | null | undefined, onEnemy: (key: string, count: number, grant?: string | null) => void }} props
 */
export function EnemiesTab({ pub, enemies, onEnemy }) {
  const rows = groupEnemies(/** @type {DrawerEnemies} */ (enemies), (k) => data.lookup('enemies', k));
  const types = factionTypes(pub?.factions);
  const f = data.get('factions')?.types || {};
  const total = rows.reduce((s, r) => s + r.count, 0);
  const leader = leaderIdOf(pub);
  const boss = leader ? data.lookup('bosses', leader) : null;
  return html`<div class="edrawer__body">
    <div class="edrawer__sum">
      <span>${tParts('第 {r} 回合，即将迎击 {n} 名敌人', { r: html`<b class="num">${pub?.round ?? '-'}</b>`, n: html`<b class="num">${total}</b>`, count: total })}</span>
      ${types.length ? html`<${FactionChips} types=${types} />` : null}
    </div>
    ${rows.length ? html`<div class="elist">
      ${rows.map((r) => html`<button key=${`${r.enemyKey}|${r.tag}|${r.grant ?? ''}`} type="button" class=${cx('erow', r.tag && `erow--${r.tag}`, `erow--${r.rank.toLowerCase()}`)}
          onClick=${() => onEnemy(r.enemyKey, r.count, r.grant)}>
        <${UnitThumb} kind="enemy" id=${r.enemyKey} size="md" />
        <span class="erow__text">
          <b class="erow__name">${r.name}</b>
          <span class="erow__tags">
            ${r.tag ? html`<span class=${`etag etag--${r.tag}`}>${t(TAG[r.tag] || r.tag)}</span>` : null}
            ${grantText(r.grant) ? html`<span class="etag etag--grant">${grantText(r.grant)?.name}</span>` : null}
            ${r.rank === 'ELITE' ? html`<span class="etag etag--elite">${t('精英')}</span>` : null}
            ${r.fly ? html`<span class="etag etag--fly">${t('空中')}</span>` : null}
            ${r.acTypes.map((/** @type {string} */ ty) => html`<span key=${ty} class="etag etag--faction">${enemyTypeName(f[ty]?.name || ty)}</span>`)}
          </span>
        </span>
        <b class="erow__count num">×${r.count}</b>
      </button>`)}
    </div>` : html`<p class="edrawer__empty"><${GIcon} name="target" />${t('暂无敌方情报')}</p>`}
    ${boss ? html`<div class="eboss">
      <${UnitThumb} kind="enemy" id=${boss.enemyKey} size="md" />
      <div><${MicroLabel}>${t('ENEMY LEADER // 敌方领袖')}</${MicroLabel}><b>${boss.name}</b>
        <span class="t-lo">${isHiddenRound(pub) ? t('第 {r} 回合，隐秘核心', { r: pub?.round ?? '' }) : t('第 {r} 回合，最终攻势', { r: bossRoundOf(/** @type {Pub} */ (pub), data.get('config')?.modes?.[(/** @type {Pub} */ (pub)).modeId]) ?? '' })}</span></div>
    </div>` : null}
  </div>`;
}

/**
 * A small tag sprite of the client's window (TEAM ID, INFO), or its text on the same 52 × 12 plate when the art is missing.
 * @param {{ art: string, text: string }} props
 */
function BandTag({ art, text }) {
  const src = localAsset('ui/battle', art);
  return html`<span class=${cx('iband__tag', !src && 'no-art')} aria-hidden="true">${src ? html`<img src=${src} alt="" draggable=${false} />` : text}</span>`;
}

/**
 * The 本局信息 tab (hookless). Exported for the tests. `priv` is typed as present: without one `priv.bandId` is read only
 * behind a given `bandId`.
 * @param {{ pub: Pub | null | undefined, priv: DrawerPriv, onChess: (id: string) => void,
 *   bandId?: string | null, bandOwner?: string | null }} props
 */
export function InfoTab({ pub, priv, onChess, bandId = null, bandOwner = null }) {
  const model = matchInfoModel(pub, {
    bonds: data.list('bonds'), chess: (id) => data.lookup('chess', id), mode: data.get('config')?.modes?.[pub?.modeId],
    // the own 自选 pieces this match leaves out of the shop (m.private.diyBanned) — not while scouting a teammate
    priv: bandOwner ? null : priv, diyData: { chess: data.get('chess'), backups: data.get('backups') },
  });
  // while scouting a teammate's prep board the drawer shows THEIR 策略 in place of one's own (user playtest #2 item 2)
  const band = (bandId || priv?.bandId) ? data.lookup('bands', bandId || priv.bandId) : null;
  const label = bandOwner ? t('{bandOwner} 的策略', { bandOwner }) : t('我的策略');
  const board = localAsset('ui/battle', 'band_info_board');
  return html`<div class="edrawer__body">
    ${band ? html`<section class="iband" aria-label=${label}>
      <span class=${cx('iband__board', !board && 'no-art')} style=${board ? `background-image:url("${board}")` : undefined}><${BandIcon} bandId=${band.bandId} size="md" /></span>
      <div class="iband__text">
        ${bandOwner ? html`<span class="iband__owner">${label}</span>` : html`<${BandTag} art="team_info" text="TEAM ID" />`}
        <b class="iband__name">${band.name} <small>${band.effectName}</small></b>
        <${BandTag} art="info" text="INFO" />
        <${RichText} text=${withoutNameHead(band.descRaw || band.desc, band.effectName)} class="iband__desc" />
      </div>
    </section>` : null}
    <${MatchInfo} model=${model} onChess=${onChess} />
  </div>`;
}

/**
 * @param {{ tab:'enemies'|'info', onTab:(t:string)=>void, pub: Pub | null | undefined, priv: DrawerPriv | null | undefined,
 *   enemies: DrawerEnemies | null | undefined, onClose: () => void, onEnemy:(key:string, count:number, grant?: string | null)=>void, onChess:(id:string)=>void,
 *   bandId?: string|null, bandOwner?: string|null }} props
 *   enemies: the coming enemies the 敌方情报 tab lists (game.js: the own, or the followed player's)
 *   bandId / bandOwner: while scouting a teammate's prep board, the watched player's 策略 (m.public players[].bandId)
 *   replaces one's own in the 本局信息 tab (game.js scoutBandId; user playtest #2 item 2)
 */
export function EnemyDrawer({ tab, onTab, pub, priv, enemies, onClose, onEnemy, onChess, bandId = null, bandOwner = null }) {
  const bg = localAsset('ui/battle', 'bg_player_info');
  return html`<div class="edrawer" style=${bg ? `--ed-bg:url("${bg}")` : undefined} role="dialog" aria-label=${tab === 'info' ? t('本局信息') : t('敌方情报')}>
    <div class="edrawer__top">
      <${Tabs} size="sm" value=${tab} onChange=${onTab} items=${[{ id: 'info', label: t('本局信息') }, { id: 'enemies', label: t('敌方情报') }]} />
      <button type="button" class="edrawer__close tapx" aria-label=${t('关闭')} onClick=${onClose}><${Icon} name="close" /></button>
    </div>
    ${tab === 'info' ? html`<${InfoTab} pub=${pub} priv=${priv} onChess=${onChess} bandId=${bandId} bandOwner=${bandOwner} />` : html`<${EnemiesTab} pub=${pub} enemies=${enemies} onEnemy=${onEnemy} />`}
  </div>`;
}
