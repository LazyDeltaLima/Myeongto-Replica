// Result screen (research 06 §10.6): victory / defeat hero with rounds passed, boss medallions, and a
// card per player — band, final lineup avatars with elite marks, stats, title (评语) with its icon —
// plus 返回同盟 and, local patch, 피드백 보내기 (ui/feedback.js: only on the live screen, while the server keeps feedback). In a
// co-op room the room chat's button stands in the same group (screens/game.js hands it over; floating bottom-left it took
// those buttons' presses).
//
// Expected m.result (free-form in DESIGN §8.2; fields read tolerantly, see gameLogic.normalizeResult):
//   { victory, roundsPassed, lastRound?, hiddenCleared?, bossId?, hiddenBossId?, difficulty?, modeId?, durationMs?,
//     players: [{ playerId, seat, name, isBot, alive, lp, bandId, roundsPassed?,
//                 title: 'comment_1' | { id, name? } | null,
//                 lineup: [{ id /* chessId, golden id if elite */, golden?, tier?, items?: [itemId],
//                            diy? /* 0.2.0 自选编队: a DIY slot's pick { charId, skillIndex, uniEquipId } — the card
//                                    draws the operator (gameLogic diyRecordFor) */,
//                            standInFor? /* 0.2.0 补位: the replaced operator's charId — the card draws the stand-in
//                                           with a small 「替补」 mark (gameLogic standInOf; the owner's recall, 2026-10-06) */ }],
//                 bonds?: [{ bondId, layers, active }],
//                 stats: { dmgDealt, kills, leaks, gold /* funds SPENT */, refreshes, merges, bossDamage?, itemsEquipped?,
//                          activatedLayers?, lpLost?, perfectRounds? },
//                 units?, unite?, faction? /* the 伤害 / 联防 tabs, screens/resultCharts.js */,
//                 enemyCards?, relics? /* 临界: [{ id, round }], the 卡牌与藏品 tab, screens/resultPicks.js */ }],
//     bossPools?, uniteRounds? }
// Beside 同盟成员 (this fork, maintainer decision 2026-10-12): the 伤害 tab and, co-op only, the 联防 tab
// (screens/resultCharts.js) when the payload carries the per-operator numbers; after them the 卡牌与藏品 tab of a 临界 match
// (screens/resultPicks.js, maintainer decision 2026-12-24) — the live screen and the stats page's re-view alike.

import { useEffect, useMemo, useState } from '../../vendor/hooks.module.js';
import { html, Button, Icon, MicroLabel, DifficultyTag, Tabs } from '../ui/components.js';
import { useGameData, Img, FieldedThumb, BandIcon, PlayerAvatar, BondGlyph, LpTower, Sprite } from '../ui/gameComponents.js';
import { normalizeResult, fmtNum, hasUnitCharts, playerColors } from '../ui/gameLogic.js';
import { DamageTab, UniteTab } from './resultCharts.js';
import { PicksTab, hasPicks } from './resultPicks.js';
import { useDocClass } from '../ui/device.js';
import { data } from '../data.js';
import { enemyIconUrl, titleIconUrl, uiUrl } from '../ui/assetUrls.js';
import { store, useStore, emptyMatch } from '../store.js';
import { audio } from '../audio.js';
import { playMatchEndVoice } from '../voice.js'; // local patch: the 结算 line on a won settlement
import { sentText } from '../ui/lang.js';
import { FeedbackButton } from '../ui/feedback.js'; // local patch: the settlement screen's feedback
import { seasonSettleLogo } from '../ui/seasonArt.js';
import { playerSkins } from '../ui/skins.js';
import { settingsStore } from '../ui/settings.js';
import { t, tParts, N_ } from '../../../shared/i18n.js';
import { peekStatsRecords, recordsOfSeason, recordId, roomModeOf, ascensionProgress } from '../ui/stats.js';
import { ascensionTrophyMul } from '../../../shared/ruleset.js';
import { MAX_ASCENSION, isAscensionStep } from '../../../shared/constants.js';

/** @import { StatsRecord } from '../ui/stats.js' */
/** @import { DataJson } from '../data.js' */
/** @import { Bag, Pub } from '../ui/gameLogic/shared.js' */
/** @typedef {ReturnType<typeof normalizeResult>['players'][number]} ResultPlayer */

/** @param {...unknown} p class names, arrays of them and falsy values (left out) */
const cx = (...p) => p.flat().filter(Boolean).join(' ');

// The first seven present are shown (+ remaining LP = a 4×2 grid); the title (评语) stats come first.
// `gold` is the funds a player SPENT (server/match/player/economy.js spend(); the 挥金如土 title stat).
const STAT_ROWS = [
  ['dmgDealt', N_('造成伤害')], ['kills', N_('击倒敌人')], ['bossDamage', N_('领袖伤害')], ['activatedLayers', N_('盟约层数')],
  ['merges', N_('晋升次数')], ['itemsEquipped', N_('配发装备')], ['gold', N_('消耗资金')], ['perfectRounds', N_('完美作战')],
  ['refreshes', N_('刷新次数')], ['leaks', N_('未击倒')], ['lpLost', N_('损失生命')],
];

/**
 * The bonds a result card lists (at most 6): the active ones and those holding layers, most layers first. A bond whose
 * layers the game never shows (bonds.json `noStack`: 调和 协防干员 独行 绝技 — PRTS 卫戍协议：盟约 下半/PRTS盟约记录 「部分盟约不会
 * 显示叠加层数，但是叠加层数的特质/策略/装备等效果仍然对其生效」) counts none for the order and carries no number
 * (`hideLayers`), as on the bond strip since 0.1.4 (PR #66) — the card printed them until 0.2.0 (community report
 * 「独行这种盟约是不能叠层的」).
 * @param {unknown} bonds m.result players[].bonds @param {(bondId: string) => DataJson} bondRec bonds.json record lookup
 */
export function resultBonds(bonds, bondRec = () => null) {
  const list = /** @type {Bag[]} */ (Array.isArray(bonds) ? bonds : []).filter((b) => b && typeof b.bondId === 'string')
    .map((b) => (bondRec(b.bondId)?.noStack ? { ...b, hideLayers: true } : b));
  /** @param {{ hideLayers?: boolean, layers?: number }} b */
  const shown = (b) => (b.hideLayers ? 0 : b.layers || 0);
  return list.filter((b) => b.active || shown(b) > 0).sort((a, b) => shown(b) - shown(a)).slice(0, 6);
}

/**
 * One unit of a final lineup (ui/gameComponents.js FieldedThumb: a 自选 piece draws its operator, a 补位 piece its
 * stand-in). `own`: the viewer's own lineup, drawn in this browser's chosen skins (UnitThumb ownSkin); another player's
 * (`pid`) in the skins they published (m.public players[].skins) while 其他玩家的皮肤 is on (UnitThumb skinsOf;
 * docs/rules/ui.md 「스킨 고르기」).
 * @param {{ u: Parameters<typeof FieldedThumb>[0]['u'], own?: boolean, pid?: string | null }} props
 */
export function LineupThumb({ u, own = false, pid = null }) {
  const skinsOf = own ? null : playerSkins(store.get().match?.public?.players, pid, settingsStore.get().otherSkins !== false);
  return html`<${FieldedThumb} u=${{ ...u, golden: !!u.golden }} ownSkin=${own} skinsOf=${skinsOf} />`;
}

/** @param {{ p: ResultPlayer, myId: string | null, titles: DataJson[], best: Record<string, string>, solo?: boolean, color?: string | null }} props */
function PlayerCard({ p, myId, titles, best, solo = false, color = null }) {
  const gd = useGameData();
  const titleId = p.title?.id;
  const titleRec = p.title ? titles.find((x) => x.id === titleId) || null : null;
  // (the server sends the title's Chinese name: the localized config.titles record when it is that record's)
  const rawTitle = p.title ? (data.getRaw('config')?.titles || []).find((/** @type {DataJson} */ x) => x && x.id === titleId) || null : null;
  const titleName = sentText(p.title?.name, rawTitle?.name, titleRec?.name) || titleRec?.name || null;
  const stats = STAT_ROWS.filter(([k]) => Number.isFinite(p.stats[k])).slice(0, 7);
  const band = p.bandId ? gd.band(p.bandId) : null;
  const lineup = p.lineup.slice(0, 10);
  const bonds = resultBonds(p.bonds, (id) => gd.bond(id));
  return html`<article class=${cx('rcard', p.playerId === myId && 'is-self', p.alive === false && 'is-dead')}>
    <header class="rcard__head">
      <${PlayerAvatar} player=${p} self=${p.playerId === myId} />
      <div class="rcard__who">
        <b class="rcard__name">${p.name}${p.isBot ? html`<span class="rcard__ai">AI</span>` : null}${p.playerId === myId ? html`<span class="rcard__you">${t('你')}</span>` : null}</b>
        <span class="rcard__band">${color ? html`<i class="rch-dot" style=${`background:${color}`} title=${t('图表颜色')}></i>` : null}${band ? html`<${BandIcon} bandId=${band.bandId} size="xs" />${band.name}` : '—'}</span>
      </div>
      <div class="rcard__mid">
        <div class="rcard__lineup">
          ${lineup.length ? lineup.map((u, i) => html`<${LineupThumb} key=${i} u=${u} gd=${gd} own=${p.playerId === myId} pid=${p.playerId} />`)
            : html`<span class="rcard__noinfo">${p.alive === false ? t('阵容已撤离') : 'NO INFO'}</span>`}
        </div>
        ${bonds.length ? html`<div class="rcard__bonds">${bonds.map((b) => html`<span key=${b.bondId} class=${cx('rbond', b.active && 'is-on')} title=${gd.bond(b.bondId)?.name || b.bondId}>
          <${BondGlyph} bondId=${b.bondId} />${b.hideLayers ? null : html`<b class="num">${b.layers ?? 0}</b>`}</span>`)}</div>` : null}
      </div>
      <div class="rcard__round"><${MicroLabel}>ROUNDS</${MicroLabel}><b class="num">${p.roundsPassed}</b>
        ${p.trophies > 0 || p.reward > 0 ? html`<span class="rcard__gain">${p.trophies > 0 ? html`<span title=${t('获得奖杯')}><${Icon} name="crown" /><b class="num">+${p.trophies}</b></span>` : null}${p.reward > 0 ? html`<span title=${t('卫戍认证')}><${Icon} name="shield" /><b class="num">+${p.reward}</b></span>` : null}</span>` : null}
      </div>
      ${titleName ? html`<div class="rcard__title" title=${titleRec?.text || p.title?.text || ''}>
        <${Img} src=${titleIconUrl(gd.m, titleRec?.picId || p.title?.picId || String(titleId || '').replace('comment_', 'comment_icon_'))} class="rcard__ticon" fallback=${html`<${Icon} name="crown" />`} />
        <span><${MicroLabel} tone="gold">${t('评语')}</${MicroLabel}><b>${titleName}</b></span>
      </div>` : html`<span class="rcard__title rcard__title--none" aria-hidden="true"></span>`}
    </header>
    <div class="rcard__stats">
      ${stats.map(([k, label]) => html`<div key=${k} class=${cx('rstat', best[k] === p.playerId && 'is-best')}><span>${t(label)}</span><b class="num">${fmtNum(p.stats[k])}</b></div>`)}
      ${Number.isFinite(p.lp) ? html`<div class="rstat" title=${p.lpShared && !solo ? t('最终攻势起全队共享目标生命值') : ''}><span>${p.lpShared && !solo ? t('同盟剩余生命') : t('剩余生命')}</span><${LpTower} value=${p.lp} size="sm" /></div>` : null}
    </div>
  </article>`;
}

/**
 * What a won 临界 match (m.result `ascension`) did to this browser's 临界 progress (ui/stats.js ascensionProgress; feat,
 * maintainer decisions 2026-12-21): the step cleared, the next step unlocked and the new best, set against the records
 * before this match — main.js stores m.result's record first, so this match's own (recordId) is left out. `coop`: the
 * room's trophies are the 终极模拟 table's × ascensionTrophyMul. Null for a defeat or a match without a step.
 * @param {unknown} res m.result @param {string | null} myId @param {StatsRecord[]} records this browser's records
 * @param {string} season the season on screen
 * @returns {{ step: number, coop: boolean, unlock: number | null, best: { from: number, to: number } | null, mul: number } | null}
 */
export function ascensionOutcome(res, myId, records, season) {
  const r = /** @type {{ victory?: unknown, ascension?: unknown, modeId?: unknown }} */ (res && typeof res === 'object' ? res : {});
  const step = r.ascension;
  if (r.victory !== true || !isAscensionStep(step)) return null;
  const n = /** @type {number} */ (step);
  const own = recordId(res, myId);
  const before = ascensionProgress(recordsOfSeason(records, season).filter((x) => x.id !== own));
  return {
    step: n,
    coop: roomModeOf(typeof r.modeId === 'string' ? r.modeId : null, null) === 'coop',
    unlock: n < MAX_ASCENSION && n + 1 > before.unlocked ? n + 1 : null,
    best: n > before.best ? { from: before.best, to: n } : null,
    mul: ascensionTrophyMul(n),
  };
}

/**
 * The settlement's 临界 box (the briefing's rule box, .crs, in the 临界 colour): over the 同盟成员 cards of the live
 * screen only — a stored match re-viewed has no 「before」 to compare with.
 * @param {{ res: unknown, myId: string | null }} props
 */
function AscensionResult({ res, myId }) {
  const o = useMemo(() => ascensionOutcome(res, myId, peekStatsRecords(), data.season()), [res, myId]);
  if (!o) return null;
  return html`<div class="crs crs--asc" data-testid="asc-result">
    <h3 class="crs__h"><span class="rtag rtag--ascension">${t('临界')}</span><span>${t('{n}阶通关', { n: o.step })}</span><${MicroLabel}>CRITICAL</${MicroLabel}></h3>
    <ul class="crs__list">
      ${o.unlock ? html`<li class="crs__i"><b>${t('{n}阶已解锁', { n: o.unlock })}</b>${o.coop ? ` ${t('（同盟全员）')}` : null}</li>` : null}
      ${o.best ? html`<li class="crs__i">${o.best.from ? tParts('最高记录 {from} → {to}', { from: t('{n}阶', { n: o.best.from }), to: html`<b>${t('{n}阶', { n: o.best.to })}</b>` })
        : tParts('最高记录 {to}', { to: html`<b>${t('{n}阶', { n: o.best.to })}</b>` })}</li>` : null}
      ${o.coop ? html`<li class="crs__i">${t('奖杯：终极模拟奖励 ×{mul}', { mul: o.mul.toFixed(2) })}</li>` : null}
    </ul>
  </div>`;
}

/** RESULT screen of the match on screen: reads the store; 返回同盟 / 返回大厅 drops the match. @param {{ chat?: unknown }} props `chat`: the co-op room's chat button */
export function ResultScreen({ chat = null }) {
  const res = useStore((s) => s.match.result);
  const pub = useStore((s) => s.match.public);
  const myId = useStore((s) => s.me.playerId);
  const hasRoom = useStore((s) => !!s.room);
  const back = () => store.set({ match: emptyMatch() });
  return html`<${ResultView} res=${res} pub=${pub} myId=${myId} backLabel=${hasRoom ? t('返回同盟') : t('返回大厅')} onBack=${back}
    chat=${chat} extra=${html`<${FeedbackButton} />`} top=${html`<${AscensionResult} res=${res} myId=${myId} />`} />`;
}

/**
 * The settlement view of one m.result payload — the live screen above, and the stats page's re-view of a stored match
 * (screens/stats.js, which hands it the payload recordToResult rebuilt; `quiet`: no settlement jingle).
 * `extra`: more buttons beside the back button (the live screen's 피드백 보내기); `top`: what goes over the 同盟成员 cards
 * (the live screen's 临界 box); `chat`: the room chat's button, in the back button's group.
 * @param {{ res: Bag | null, pub?: Pub | null, myId?: string|null, backLabel: string, onBack: () => void, quiet?: boolean, chat?: unknown, extra?: unknown, top?: unknown }} props
 */
export function ResultView({ res, pub = null, myId = null, backLabel, onBack, quiet = false, chat = null, extra = null, top = null }) {
  const gd = useGameData();
  const r = normalizeResult(res, pub ?? /** @type {Pub} */ ({}));
  // html.sp-result: toasts move over the hero column (result.css) — at the top centre they covered the tab row
  useDocClass('sp-result');
  const titles = Array.isArray(gd.config?.titles) ? gd.config.titles : [];
  const best = /** @type {Record<string, string>} */ ({});
  for (const [k] of STAT_ROWS) {
    let top = null;
    for (const p of r.players) if (Number.isFinite(p.stats[k]) && p.stats[k] > 0 && (top == null || p.stats[k] > top.v)) top = { v: p.stats[k], id: p.playerId };
    if (top && r.players.length > 1) best[k] = top.id;
  }
  useEffect(() => { if (!quiet) { audio.sfx(r.victory ? 'settlementSucceed' : 'settlementFail'); playMatchEndVoice(r, myId); /* local patch: voice.js */ } }, []);
  const boss = r.bossId ? gd.boss(r.bossId) : null;
  // the Hidden Core medal (and its corrupted leader) only once R15 was actually fought
  const hidden = r.hiddenBossId && r.hiddenReached ? gd.boss(r.hiddenBossId) : null;
  // the 伤害 / 联防 tabs (screens/resultCharts.js): only when the payload carries the per-operator numbers; 联防 co-op only
  const charts = hasUnitCharts(r);
  const solo = r.players.length < 2;
  const colors = useMemo(() => playerColors(r.players), [res]);
  const [tab, setTab] = useState('members');
  // the 卡牌与藏品 tab (screens/resultPicks.js): a 临界 match in which somebody took a card or a relic
  const picks = hasPicks(r);
  const tabs = charts || picks ? [{ id: 'members', label: t('同盟成员') }, ...(charts ? [{ id: 'damage', label: t('伤害') }, ...(solo ? [] : [{ id: 'unite', label: t('联防') }])] : []),
    ...(picks ? [{ id: 'picks', label: t('卡牌与藏品') }] : [])] : null;
  const shownTab = tabs && tabs.some((x) => x.id === tab) ? tab : 'members';
  const bg = uiUrl(gd.m, r.victory ? 'settle/settlemen_teamshow_success' : 'settle/settlemen_teamshow_fail');
  const mins = r.durationMs ? Math.round(r.durationMs / 60000) : null;
  // the season's own result logo (ui/seasonArt.js; a stored record names its season, a live match is the loaded one's)
  const settleLogo = seasonSettleLogo(res?.season || data.season());
  const defaultLogo = html`<${Sprite} k="entry/season_logo_settle" class="result__logoimg" fallback=${html`<${MicroLabel} tone="mint">STRONGHOLD PROTOCOL</${MicroLabel}>`} />`;

  return html`<div class=${cx('screen', 'result', r.victory ? 'is-win' : 'is-lose', chat && 'has-chat')}>
    <div class="result__bg" aria-hidden="true" style=${bg ? `--result-bg:url("${bg}")` : undefined}></div>
    <div class="result__grid" aria-hidden="true"></div>
    <main class="result__main">
      <section class="result__hero">
        <div class="result__logo">${settleLogo ? html`<${Img} src=${settleLogo} class="result__logoimg" fallback=${defaultLogo} />` : defaultLogo}</div>
        ${r.difficulty ? html`<${DifficultyTag} difficulty=${r.difficulty} modeId=${r.modeId} season=${res?.season} ascension=${res?.ascension ?? pub?.ascension} size="lg" />` : null}
        <h1 class="result__headline">${r.victory ? t('模拟完成') : t('模拟失败')}</h1>
        <p class="result__sub">${r.victory ? t('成功卫戍，敌方领袖已被击败') : t('防线已被突破')}</p>
        <div class="result__rounds">
          <span class="result__rlabel">${t('通过回合')}</span>
          <b class="result__rnum num">${r.roundsPassed}</b>
          ${r.roundsPassed <= r.lastRound ? html`<span class="result__rof num">/${r.lastRound}</span>` : null}
        </div>
        <div class="result__medals">
          ${boss ? html`<div class=${cx('medal', r.victory && 'is-done')} title=${boss.name}>
            <${Img} src=${enemyIconUrl(gd.m, boss.enemyKey)} /><span class="medal__check">${r.victory ? html`<${Icon} name="check" />` : html`<${Icon} name="close" />`}</span>
            <span class="medal__label">${t('敌方领袖')}</span></div>` : null}
          ${hidden ? html`<div class=${cx('medal', 'medal--hidden', r.hiddenCleared && 'is-done')} title=${hidden.name}>
            <${Img} src=${enemyIconUrl(gd.m, hidden.enemyKey)} /><span class="medal__check">${r.hiddenCleared ? html`<${Icon} name="check" />` : html`<${Icon} name="close" />`}</span>
            <span class="medal__label">${t('隐秘核心')}</span></div>` : null}
        </div>
        ${mins ? html`<p class="result__time t-lo">${tParts('本局耗时 {n} 分钟', { n: html`<b class="num">${mins}</b>`, mins })}</p>` : null}
        <footer class="result__foot">
          <${Button} variant="primary" size="xl" icon="chevronLeft" onClick=${onBack}>${backLabel}<//>
          ${chat ? html`<div class="result__chat">${chat}</div>` : null}
          ${extra}
        </footer>
      </section>
      <section class=${cx('result__players', tabs && 'has-tabs')}>
        ${tabs ? html`<div class="result__tabs"><${Tabs} items=${tabs} value=${shownTab} onChange=${setTab} size="sm" />
            <${MicroLabel}>${({ members: 'ALLIANCE REPORT', damage: 'DAMAGE', unite: 'UNITE', picks: 'CARDS & RELICS' })[shownTab]}</${MicroLabel}></div>`
          : html`<h2 class="brief-h"><span>${t('同盟成员')}</span><${MicroLabel}>ALLIANCE REPORT</${MicroLabel}></h2>`}
        ${shownTab === 'damage' ? html`<${DamageTab} r=${r} myId=${myId} colors=${colors} Thumb=${LineupThumb} />`
          : shownTab === 'unite' ? html`<${UniteTab} r=${r} myId=${myId} colors=${colors} Thumb=${LineupThumb} />`
          : shownTab === 'picks' ? html`<${PicksTab} r=${r} myId=${myId} />`
          : r.players.length ? [top, ...r.players.map((p) => html`<${PlayerCard} key=${p.playerId} p=${p} myId=${myId} titles=${titles} best=${best} solo=${solo} color=${charts && !solo ? colors.get(p.playerId)?.color : null} />`)]
          : html`<p class="t-dim">${t('暂无结算数据')}</p>`}
      </section>
    </main>
  </div>`;
}

