// S.W.E.E.P.报告: the event's report screen, after upstream 0.3.3 (laid out there after the event video 2:17 – 3:03;
// the name and the three tab names are the video's, the KR client's are not known), in this fork's dark tone (maintainer
// decision 2026-11-07), opened from the lobby hub's S.W.E.E.P. plate. Read-only: it shows the data of the season on
// screen (data.js setSeason) and changes nothing. Three tabs, and a fourth in a season with `equipReport` (规程) or with 临界 (盟约) —
//   盟约报告 — 核心盟约 / 附加盟约 tiles (bonds.json isCore), each glyph on the handbook's white disc (ui/handbook
//              img_bond_item_bkg, the official handbook's bond item); the left panel: the disc, the name, 激活所需人数 and the
//              thresholds, the description, 对应干员 (visibleMembers by tier; 替补 on an operator marked 未持有 in 干员持有);
//   策略报告 — the strategies (bands.json) as tiles; the left: icon, name, 初始生命值, the effect, the modes it is offered
//              in and its bonds;
//   敌方资料 — 领袖 (bosses.json, the hidden variants left out) and 战术特训敌人 (factions.json types) tiles; the left: art,
//              name, text and the leader with its escorts / the type's enemies; 查看 opens the enemy codex (全部 / 普通 /
//              精英 / 领袖, a search; per stat the official handbook's letter grade — factions.json handbookLevels, from
//              enemy_handbook_table levelInfoList: E … SS — with the enemy's own number beside it).
// ⓘ opens 玩法说明 at its 进阶图鉴 chapter. The report and the codex are full-screen Modals (focus trap; Esc closes the
// codex first, then the report; the focus returns to the lobby's button). The tab is remembered (sp.pref).
// The upstream drawing is its own: the backdrop, the section heads and the layout are CSS, no official prefab of the
// report (ActAutoChessHandbook*) was read for it. The tiles and the left box draw the official handbook's plates when
// they are extracted (handbookArt: ui/handbook img_list_item_bkg, img_item_bkg_selected, img_left_bkg — maintainer
// decision 2026-12-21), the upstream CSS tiles otherwise. Styles: css/screens/sweep.css (sw-*).
//   装备报告 — 规程 only (shared/seasons.js equipReport; maintainer decision 2026-11-15, after upstream 377fb09c / 2f07ea84 and
//              the official report, BV11NW869ELq part 1 ≈ 33:20): the base (non-golden) equipment of items.json by tier
//              1–6, shopSortId within a tier (shop-excluded pieces stay: the official tier-4 row has one the shop never
//              sells); the left: the icon with its tier chip, the name, 基础效果, 进阶效果 (the goldenId record's text, no
//              block without one) and the flavor line. The icons fit inside their tiles (contain, maintainer's note on the
//              mockup).
//   藏品报告 — a season with 临界 only (feat, maintainer decision 2026-12-28; docs/rules/ui.md 「임계 유물 보고서」): the relics of
//              shared/ascensionRelics.js by grade, the grade as its marks and never a word, with a search over name and
//              effect; the left: the picture, the name, the marks, the effect, the bond it counts for and the co-op rule
//              of a relic that weakens the enemies.

import { useMemo, useState } from '../../vendor/hooks.module.js';
import { html, Icon, Modal, TierChip } from '../ui/components.js';
import { Img, RichText, GIcon, withoutNameHead } from '../ui/gameComponents.js';
import { bondIconUrl, bandIconUrl, enemyIconUrl, factionIconUrl, itemIconUrl } from '../assetUrls.js';
import { rosterIcon } from '../ui/matchInfo.js';
import { BondEmblem, BondText, BondOps, bondKind } from '../ui/bondInfo.js';
import { bondRequireCount, bondRoster, enemyTypeName, fmtNum } from '../ui/gameLogic.js';
import { abilityRows } from '../ui/abilityLines.js';
import { GradeMark, RelicArt, relicText } from '../ui/ascensionPicks.js';
import { data, useData, localAsset } from '../data.js';
import { useStore, loadPref, savePref } from '../store.js';
import { loadoutStore } from '../ui/loadoutSync.js';
import { openGuide, guidePages } from '../ui/guide.js';
import { t, N_ } from '../../../shared/i18n.js';
import { seasonFeature } from '../../../shared/seasons.js';
import { hasAscension } from '../../../shared/ruleset.js';
import { ASCENSION_GRADES, ASCENSION_PICKS } from '../../../shared/ascensionCards.js';
import { ASCENSION_RELICS } from '../../../shared/ascensionRelics.js';
import { cx } from '../util.js';

/** @import { DataJson } from '../data.js' */
/** @import { AscensionRelic } from '../../../shared/ascensionRelics.js' */

const TAB_PREF = 'sweep.tab';
const TABS = [
  { id: 'bonds', name: N_('盟约报告'), icon: () => html`<${Icon} name="link" />` },
  { id: 'bands', name: N_('策略报告'), icon: () => html`<${Icon} name="rook" />` },
  { id: 'enemies', name: N_('敌方资料'), icon: () => html`<${GIcon} name="target" />` },
];
/** 装备报告, the fourth tab of a season with `equipReport` (规程). */
const EQUIP_TAB = { id: 'equip', name: N_('装备报告'), icon: () => html`<${Icon} name="shield" />` };
/** 藏品报告, the fourth tab of a season with 临界 (盟约). */
const RELIC_TAB = { id: 'relics', name: N_('藏品报告'), icon: () => html`<${GIcon} name="bolt" />` };
const ALL_TABS = [...TABS, EQUIP_TAB, RELIC_TAB];
const EQUIP_TIERS = [1, 2, 3, 4, 5, 6];
/**
 * @typedef {{ item: DataJson, golden: DataJson | null }} EquipRow a row of the 装备报告 (equipReportGroups): items.json records
 * @typedef {{ kind: 'boss' | 'type', id: string }} EnemySel the 敌方资料 tile on the left
 * @typedef {{ title: string | null, keys: string[] | null, key: string | null }} CodexOpen what the enemy codex opens on
 */

/**
 * The tabs the season on screen has (data.js season).
 * @param {string | null | undefined} season @param {readonly string[] | null} [open] the hidden switches the server runs (store ui.features)
 */
export const reportTabs = (season, open = null) => [...TABS, ...(seasonFeature(season, 'equipReport') ? [EQUIP_TAB] : []), ...(hasAscension(season, open) ? [RELIC_TAB] : [])];

/**
 * The 藏品报告's sections: the relics by grade in the table's order, those whose name or effect — as the screen words
 * them — holds the search; a grade with none is left out.
 * @param {string} [q]
 * @returns {{ grade: number, relics: AscensionRelic[] }[]}
 */
export function relicReportGroups(q = '') {
  const needle = q.trim().toLowerCase();
  /** @param {AscensionRelic} r */
  const hit = (r) => !needle || t(r.name).toLowerCase().includes(needle) || relicText(r, { solo: true }).text.toLowerCase().includes(needle);
  return ASCENSION_GRADES.map((grade) => ({ grade, relics: ASCENSION_RELICS.filter((r) => r.grade === grade && hit(r)) })).filter((g) => g.relics.length);
}

/**
 * The 装备报告's rows: the base (non-golden) EQUIP of items.json, tiers 1–6 in order, `shopSortId` within a tier (then
 * id); shop-excluded pieces stay. `golden` is the `goldenId` record when it exists and is not the item itself (no
 * 进阶效果 block without it).
 * @param {Record<string, DataJson> | DataJson[] | null | undefined} items
 * @returns {{ tier: number, items: EquipRow[] }[]}
 */
export function equipReportGroups(items) {
  const list = (Array.isArray(items) ? items : items && typeof items === 'object' ? Object.values(items) : []).filter((it) => it && typeof it === 'object');
  const byId = new Map(list.filter((it) => typeof it.id === 'string').map((it) => [it.id, it]));
  /** @param {DataJson} it */
  const sortId = (it) => (Number.isFinite(it.shopSortId) ? it.shopSortId : 1e9);
  const base = list.filter((it) => it.itemType === 'EQUIP' && it.isGolden !== true && typeof it.id === 'string' && EQUIP_TIERS.includes(it.tier))
    .sort((a, b) => a.tier - b.tier || sortId(a) - sortId(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return EQUIP_TIERS.map((tier) => ({
    tier,
    items: base.filter((it) => it.tier === tier).map((item) => {
      const gid = item.goldenId;
      return { item, golden: typeof gid === 'string' && gid && gid !== item.id ? byId.get(gid) || null : null };
    }),
  })).filter((g) => g.items.length);
}

/** @type {Record<string, string>} */
const MODE_NAME = { SINGLE: N_('独立模拟'), MULTI: N_('同盟模拟') };
/** @type {Record<string, string>} */
const RANK = { NORMAL: N_('普通'), ELITE: N_('精英'), BOSS: N_('领袖') };
/** @type {Record<string, string>} */
const APPLY = { MELEE: N_('近战'), RANGED: N_('远程'), ALL: N_('近战 / 远程'), NONE: N_('不攻击') };
/** @type {Record<string, string>} */
const DMG = { phys: N_('物理'), arts: N_('法术'), heal: N_('治疗') };

// ---- enemy grades ------------------------------------------------------------------------------------------------------

/**
 * Letter grade of one stat by the official enemy handbook (factions.json `handbookLevels`, generated from
 * enemy_handbook_table `levelInfoList`: ten grades E … SS, each a [min, max) band per stat; `interval` — the base attack
 * time in seconds — grades the other way round). As the official handbook grades a stat (confirmed in the official
 * client): a grade's band holds `min <= value < max`, a negative max is open-ended, so a value on an edge takes the band
 * that starts there. '—' when the enemy has no such value (no attack, no movement) or the value is in no band.
 * @param {string} key enemies.json stat (maxHp, atk, def, res, moveSpeed, interval, elementRes, elementDmgRes)
 * @param {number|null|undefined} v @param {DataJson[]} [levels] handbookLevels (default: the loaded factions.json)
 * @returns {string}
 */
export function enemyGrade(key, v, levels = data.get('factions')?.handbookLevels) {
  const n = Number(v);
  if (v == null || !Number.isFinite(n) || !Array.isArray(levels)) return '—';
  for (const l of levels) {
    const band = l?.[key];
    if (!Array.isArray(band)) continue;
    const [lo, hi] = band;
    if (n >= lo && (hi == null || n < hi)) return l.level;
  }
  return '—';
}

/**
 * The codex's enemies: every enemy but the summon-only ones, one per 图鉴 number (a hidden boss variant shares its
 * number), by id.
 * @param {DataJson[]} list enemies.json records
 */
export function codexEnemies(list) {
  const seen = new Set();
  const out = [];
  /** @param {string | undefined} k */
  const num = (k) => { const m = /enemy_(\d+)/.exec(k || ''); return m ? Number(m[1]) : 1e9; };
  for (const e of [...(Array.isArray(list) ? list : [])].sort((a, b) => num(a?.key) - num(b?.key) || String(a?.key).localeCompare(String(b?.key)))) {
    if (!e || typeof e.key !== 'string' || e.tokenOnly) continue;
    const id = e.handbookIndex ? `${e.handbookIndex}|${e.name}` : e.key;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(e);
  }
  return out;
}

/** Unique enemy keys of a boss: the leader, then its escorts (every template). @param {DataJson} boss bosses.json record */
export function bossEnemyKeys(boss) {
  const keys = [boss?.enemyKey];
  for (const list of Object.values(boss?.escortsByTemplate || {})) for (const e of Array.isArray(list) ? list : []) keys.push(e?.key);
  return [...new Set(keys.filter((k) => typeof k === 'string' && k))];
}

// ---- small pieces ------------------------------------------------------------------------------------------------------

/**
 * The big square at the top of the left panel (bracket corners, a ring behind a glyph or the art).
 * @param {{ src?: string | null, pic?: unknown, glyph?: boolean, art?: boolean, item?: boolean, name: string, sub?: unknown, fallback?: unknown, mark?: unknown, badge?: unknown }} props `pic`: the picture itself, in `src`'s place
 */
function Hero({ src, pic = null, glyph = false, art = false, item = false, name, sub = null, fallback, mark = null, badge = null }) {
  return html`<div class="sw-hero">
    <span class=${cx('sw-hero__box', glyph && 'is-glyph', art && 'is-art', item && 'is-item', mark && 'is-mark')}>
      <i class="sw-hero__c sw-hero__c--tl"></i><i class="sw-hero__c sw-hero__c--br"></i>${badge}
      ${mark || html`<span class="sw-hero__img">${pic || html`<${Img} src=${src} fallback=${fallback} />`}</span>`}
    </span>
    <h3 class="sw-hero__name">${name}</h3>
    ${sub ? html`<span class="sw-hero__sub">${sub}</span>` : null}
  </div>`;
}

/**
 * A bond's glyph on the handbook's own disc (the event's 盟约报告, activity act2autochess `act_auto_chess_handbook_state`;
 * extracted as ui/handbook): a tile draws the white disc `img_bond_item_bkg` (117 of the 148 tile, 12 above its centre)
 * under a dark glyph in a 72 box (`img_icon_bond` #051b17); the left panel (`hero`) the grey disc
 * `img_left_bond_icon_bkg` (200 × 184) under a white glyph in a 150 box. The glyph is sized from its 128-unit sprite
 * rect (BondGlyph's natSizeVars). Without the art, a light circle.
 * @param {{ bond: DataJson, hero?: boolean }} props
 */
function BondMark({ bond, hero = false }) {
  return BondEmblem({ bondId: bond.bondId, look: 'report', art: localAsset('ui/handbook', hero ? 'img_left_bond_icon_bkg' : 'img_bond_item_bkg'), class: hero && 'sw-disc--hero' });
}

/**
 * One tile of the right grid.
 * @param {{ on: boolean, onClick: () => void, title: string, kind: string, children?: unknown, badge?: unknown }} props
 */
function Tile({ on, onClick, title, kind, children, badge = null }) {
  return html`<button type="button" class=${cx('sw-tile', `sw-tile--${kind}`, on && 'is-on')} onClick=${onClick} title=${title} aria-pressed=${on ? 'true' : 'false'}>
    <span class="sw-tile__in">${children}</span>${badge}
  </button>`;
}

/**
 * A section of the right grid: a glyph above `[ name ]`, then its tiles.
 * @param {{ name: unknown, glyph: unknown, children?: unknown, count?: number | null }} props
 */
function Section({ name, glyph, children, count = null }) {
  return html`<section class="sw-sec">
    <header class="sw-sec__head">
      <span class="sw-sec__glyph">${glyph}</span>
      <span class="sw-sec__name"><i>[</i>${name}${count != null ? html`<small class="num">${count}</small>` : null}<i>]</i></span>
    </header>
    <div class="sw-sec__grid">${children}</div>
  </section>`;
}

/**
 * A small enemy thumbnail with its 图鉴 number in the corner.
 * @param {{ e: DataJson, m: DataJson, on?: boolean, onClick?: (() => void) | null, size?: string }} props
 */
function EnemyThumb({ e, m, on = false, onClick = null, size = 'sm' }) {
  const Tag = onClick ? 'button' : 'span';
  return html`<${Tag} type=${onClick ? 'button' : undefined} class=${cx('sw-eth', `sw-eth--${size}`, on && 'is-on', e.rank === 'BOSS' && 'is-boss', e.rank === 'ELITE' && 'is-elite')}
      onClick=${onClick} title=${e.name}>
    <${Img} src=${enemyIconUrl(m, e.key)} fallback=${html`<${GIcon} name="skull" />`} />
    ${e.handbookIndex ? html`<span class="sw-eth__no">${e.handbookIndex}</span>` : null}
  <//>`;
}

// ---- 盟约报告 ----------------------------------------------------------------------------------------------------------

/** @param {{ bond: DataJson, notOwned: string[] }} props */
function BondPanel({ bond, notOwned }) {
  const off = new Set(Array.isArray(notOwned) ? notOwned : []);
  const members = bondRoster(bond, (id) => data.lookup('chess', id));
  const anyOff = members.some((c) => off.has(c.id));
  const steps = Array.isArray(bond.thresholds) ? bond.thresholds.filter((/** @type {number} */ n) => Number.isFinite(n)) : [];
  return html`<div class="sw-detail">
    <${Hero} glyph=${true} name=${bond.name} mark=${html`<${BondMark} bond=${bond} hero=${true} />`} />
    <div class="sw-facts">
      <span class="sw-pill">${t('激活所需人数')}<b class="num">${bondRequireCount(bond, steps) ?? '—'}</b></span>
      ${steps.length > 1 ? html`<span class="sw-pill sw-pill--ghost" title=${t('达到这些人数时效果增强')}>${t('档位')}<b class="num">${steps.join(' / ')}</b></span>` : null}
      <span class="sw-kind">${bondKind(bond)}</span>
    </div>
    <div class="sw-text">${BondText({ bond, look: 'report' })}</div>
    ${members.length ? html`<div class="sw-box">
      <div class="sw-box__head">
        <span class="sw-box__k"><${Icon} name="user" />${t('对应干员')}<small class="num">${members.length}</small></span>
        ${anyOff ? html`<span class="sw-box__note"><span class="sw-box__swap" aria-hidden="true">⇄</span>${t('未持有的干员由替补干员上场')}</span>` : null}
      </div>
      ${BondOps({ look: 'report', ops: members.map((c) => ({ id: c.id, name: c.name, class: off.has(c.id) && 'is-standin', portrait: rosterIcon(c),
        tag: off.has(c.id) ? html`<span class="sw-op__sub">${t('替补')}</span>` : null })) })}
    </div>` : null}
  </div>`;
}

/** @param {{ sel: string | undefined, onSel: (id: string) => void }} props */
function BondsTab({ sel, onSel }) {
  const all = (data.list('bonds') || []).filter((b) => b && b.bondId).sort((a, b) => (a.identifier ?? 99) - (b.identifier ?? 99));
  const sections = [
    { id: 'core', name: t('核心盟约'), glyph: html`<${GIcon} name="flag" />`, items: all.filter((b) => b.isCore) },
    { id: 'extra', name: t('附加盟约'), glyph: html`<${Icon} name="link" />`, items: all.filter((b) => !b.isCore) },
  ];
  return sections.map((s) => s.items.length ? html`<${Section} key=${s.id} name=${s.name} glyph=${s.glyph} count=${s.items.length}>
    ${s.items.map((b) => html`<${Tile} key=${b.bondId} kind="bond" on=${sel === b.bondId} onClick=${() => onSel(b.bondId)} title=${b.name}>
      <${BondMark} bond=${b} />
      <span class="sw-tile__cap">${b.name}</span>
    <//>`)}
  <//>` : null);
}

// ---- 策略报告 ----------------------------------------------------------------------------------------------------------

/** @param {{ band: DataJson, m: DataJson }} props */
function BandPanel({ band, m }) {
  const modes = (Array.isArray(band.modeTypeList) ? band.modeTypeList : []).filter((/** @type {string} */ k) => MODE_NAME[k]);
  const bonds = (Array.isArray(band.bondIds) ? band.bondIds : []).map((/** @type {string} */ id) => data.lookup('bonds', id)).filter(Boolean);
  return html`<div class="sw-detail">
    <${Hero} src=${bandIconUrl(m, band.bandId)} art=${true} name=${band.name}
      fallback=${html`<span class="sw-hero__txt">${[...(band.name || '?')][0]}</span>`} />
    <div class="sw-facts">
      <span class="sw-pill">${t('初始生命值')}<b class="num">${band.totalHp ?? '—'}</b></span>
      ${modes.map((/** @type {string} */ k) => html`<span key=${k} class="sw-pill sw-pill--ghost">${t(MODE_NAME[k])}</span>`)}
    </div>
    <div class="sw-text">
      ${band.effectName ? html`<h4 class="sw-text__h">${band.effectName}</h4>` : null}
      <${RichText} as="p" text=${band.effectName ? withoutNameHead(band.descRaw || band.desc, band.effectName) : band.descRaw || band.desc || ''} />
      ${bonds.length ? html`<p class="sw-text__bonds">${t('相关盟约')}${bonds.map((/** @type {DataJson} */ b) => html`<span key=${b.bondId} class="sw-chip">
        <${Img} src=${bondIconUrl(m, b.bondId)} />${b.name}</span>`)}</p>` : null}
    </div>
  </div>`;
}

/** @param {{ m: DataJson, sel: string | undefined, onSel: (id: string) => void }} props */
function BandsTab({ m, sel, onSel }) {
  const all = (data.list('bands') || []).filter((b) => b && b.bandId).sort((a, b) => (a.sortId ?? 99) - (b.sortId ?? 99));
  return html`<${Section} name=${t('策略')} glyph=${html`<${Icon} name="rook" />`} count=${all.length}>
    ${all.map((b) => html`<${Tile} key=${b.bandId} kind="band" on=${sel === b.bandId} onClick=${() => onSel(b.bandId)} title=${b.name}>
      <span class="sw-face"><${Img} src=${bandIconUrl(m, b.bandId)} fallback=${html`<span class="sw-face__txt">${[...(b.name || '?')][0]}</span>`} /></span>
      <span class="sw-tile__cap">${b.name}</span>
      <span class="sw-tile__hp num" title=${t('初始生命值')}>${b.totalHp}</span>
    <//>`)}
  <//>`;
}

// ---- 装备报告 (规程) ---------------------------------------------------------------------------------------------------

/** @param {{ row: EquipRow, m: DataJson }} props */
function EquipPanel({ row, m }) {
  const { item, golden } = row;
  const flavor = typeof item.flavor === 'string' ? item.flavor.trim() : '';
  return html`<div class="sw-detail">
    <${Hero} src=${itemIconUrl(m, item)} name=${item.name} item=${true}
      badge=${html`<${TierChip} tier=${item.tier} size="md" class="sw-hero__tier" />`}
      fallback=${html`<span class="sw-hero__txt">${[...(item.name || '?')][0]}</span>`} />
    <div class="sw-text">
      <h4 class="sw-fx">${t('基础效果')}</h4>
      <${RichText} as="p" text=${item.descRaw || item.desc || ''} />
      ${golden ? html`<h4 class="sw-fx">${t('进阶效果')}</h4>
        <${RichText} as="p" text=${golden.descRaw || golden.desc || ''} />` : null}
      ${flavor ? html`<p class="sw-flavor">${flavor}</p>` : null}
    </div>
  </div>`;
}

/** @param {{ m: DataJson, groups: ReturnType<typeof equipReportGroups>, sel: string | undefined, onSel: (id: string) => void }} props */
function EquipTab({ m, groups, sel, onSel }) {
  return groups.map((g) => html`<${Section} key=${g.tier} name=${t('{tier}阶', { tier: g.tier })} count=${g.items.length}
      glyph=${html`<${TierChip} tier=${g.tier} size="sm" />`}>
    ${g.items.map(({ item }) => html`<${Tile} key=${item.id} kind="item" on=${sel === item.id} onClick=${() => onSel(item.id)} title=${item.name}>
      <span class="sw-item"><${Img} src=${itemIconUrl(m, item)} fallback=${html`<span class="sw-item__txt">${[...(item.name || '?')][0]}</span>`} /></span>
    <//>`)}
  <//>`);
}

// ---- 藏品报告 (临界) ---------------------------------------------------------------------------------------------------

/** @param {{ relic: AscensionRelic, m: DataJson }} props */
function RelicPanel({ relic, m }) {
  const { text, note } = relicText(relic, { solo: false });
  const bond = relic.bond ? data.lookup('bonds', relic.bond) : null;
  return html`<div class="sw-detail">
    <${Hero} pic=${html`<${RelicArt} id=${relic.id} />`} name=${t(relic.name)} item=${true} sub=${html`<${GradeMark} grade=${relic.grade} />`} />
    <div class="sw-text">
      <p class="rt">${text}</p>
      ${bond ? html`<p class="sw-text__bonds">${t('相关盟约')}<span class="sw-chip"><${Img} src=${bondIconUrl(m, bond.bondId)} />${bond.name}</span></p>` : null}
      ${note ? html`<p class="sw-text__note">${note}</p>` : null}
    </div>
  </div>`;
}

/** @param {{ groups: ReturnType<typeof relicReportGroups>, sel: string | undefined, onSel: (id: string) => void, q: string, onQ: (q: string) => void }} props */
function RelicsTab({ groups, sel, onSel, q, onQ }) {
  return html`<div class="sw-rbar">
      <b class="rtag--ascension">${t('临界')}</b>
      <span class="sw-rbar__t">${t('第{rounds}回合的休整期前各选择一张敌人强化卡和一件藏品', { rounds: ASCENSION_PICKS.map((p) => p.round) })}</span>
      <label class="sw-search"><${Icon} name="search" /><input type="search" value=${q} placeholder=${t('藏品名称或效果')} onInput=${(/** @type {{ currentTarget: HTMLInputElement }} */ ev) => onQ(ev.currentTarget.value)} /></label>
    </div>
    ${groups.length ? groups.map((g) => html`<${Section} key=${g.grade} name=${html`<${GradeMark} grade=${g.grade} />`} count=${g.relics.length} glyph=${html`<${GIcon} name="bolt" />`}>
      ${g.relics.map((r) => html`<${Tile} key=${r.id} kind="item" on=${sel === r.id} onClick=${() => onSel(r.id)} title=${t(r.name)}>
        <span class="sw-item"><${RelicArt} id=${r.id} /></span>
        <span class="sw-tile__cap">${t(r.name)}</span>
      <//>`)}
    <//>`) : html`<p class="sw-loading">${t('没有符合条件的藏品')}</p>`}`;
}

// ---- 敌方资料 ----------------------------------------------------------------------------------------------------------

/** The enemies tab's entries: { kind: 'boss'|'type', id }. */
const bossList = () => (data.list('bosses') || []).filter((b) => b && b.bossId && !b.hidden).sort((a, b) => (a.sortId ?? 99) - (b.sortId ?? 99));
const typeList = () => Object.values(data.get('factions')?.types || {}).filter((f) => f && f.type).sort((a, b) => (a.sortId ?? 99) - (b.sortId ?? 99));
/** @param {DataJson} f factions.json types record */
const typeKeys = (f) => [...new Set([...(Array.isArray(f?.pool) ? f.pool : []), ...(Array.isArray(f?.entries) ? f.entries : [])])];

/** @param {{ sel: EnemySel, m: DataJson, onCodex: (open: CodexOpen) => void }} props */
function EnemyPanel({ sel, m, onCodex }) {
  if (sel.kind === 'boss') {
    const boss = data.lookup('bosses', sel.id);
    if (!boss) return null;
    const e = data.lookup('enemies', boss.enemyKey);
    const escorts = bossEnemyKeys(boss).slice(1).map((k) => data.lookup('enemies', k)).filter(Boolean);
    return html`<div class="sw-detail">
      <${Hero} src=${enemyIconUrl(m, boss.enemyKey)} art=${true} name=${boss.name} fallback=${html`<${GIcon} name="skull" />`} />
      <div class="sw-text"><${RichText} as="p" text=${e?.descRaw || e?.desc || ''} /></div>
      <div class="sw-box">
        <div class="sw-box__head">
          <span class="sw-box__k"><${GIcon} name="skull" />${t('敌方领袖')}</span>
          <button type="button" class="sw-look" onClick=${() => onCodex({ title: boss.name, keys: bossEnemyKeys(boss), key: boss.enemyKey })}><${Icon} name="search" />${t('查看')}</button>
        </div>
        <div class="sw-ethumbs">
          ${e ? html`<${EnemyThumb} e=${e} m=${m} onClick=${() => onCodex({ title: boss.name, keys: bossEnemyKeys(boss), key: e.key })} />` : null}
          ${escorts.length ? html`<span class="sw-ethumbs__sep">${t('护卫')}</span>` : null}
          ${escorts.map((x) => html`<${EnemyThumb} key=${x.key} e=${x} m=${m} onClick=${() => onCodex({ title: boss.name, keys: bossEnemyKeys(boss), key: x.key })} />`)}
        </div>
      </div>
    </div>`;
  }
  const f = data.get('factions')?.types?.[sel.id];
  if (!f) return null;
  const list = typeKeys(f).map((k) => data.lookup('enemies', k)).filter(Boolean);
  const keys = codexEnemies(list).map((e) => e.key);
  const shown = keys.map((k) => data.lookup('enemies', k));
  return html`<div class="sw-detail">
    <${Hero} src=${factionIconUrl(m, f.icon)} glyph=${true} name=${f.name} fallback=${html`<${GIcon} name="target" />`} />
    <div class="sw-text"><p class="rt">${f.desc || ''}</p></div>
    <div class="sw-box">
      <div class="sw-box__head">
        <span class="sw-box__k"><${GIcon} name="target" />${t('敌方情报')}<small class="num">${shown.length}</small></span>
        <button type="button" class="sw-look" onClick=${() => onCodex({ title: f.name, keys, key: keys[0] })}><${Icon} name="search" />${t('查看')}</button>
      </div>
      <div class="sw-ethumbs sw-ethumbs--grid">
        ${shown.map((x) => html`<${EnemyThumb} key=${x.key} e=${x} m=${m} onClick=${() => onCodex({ title: f.name, keys, key: x.key })} />`)}
      </div>
    </div>
  </div>`;
}

/** @param {{ m: DataJson, sel: Partial<EnemySel>, onSel: (sel: EnemySel) => void, onCodex: (open: CodexOpen) => void }} props */
function EnemiesTab({ m, sel, onSel, onCodex }) {
  const bosses = bossList();
  const types = typeList();
  const total = codexEnemies(data.list('enemies') || []).length;
  return html`
    <${Section} name=${t('领袖')} glyph=${html`<${GIcon} name="skull" />`} count=${bosses.length}>
      ${bosses.map((b) => html`<${Tile} key=${b.bossId} kind="boss" on=${sel.kind === 'boss' && sel.id === b.bossId} onClick=${() => onSel({ kind: 'boss', id: b.bossId })} title=${b.name}>
        <span class="sw-art"><${Img} src=${enemyIconUrl(m, b.enemyKey)} fallback=${html`<${GIcon} name="skull" />`} /></span>
        <span class="sw-tile__cap">${b.name}</span>
      <//>`)}
    <//>
    <${Section} name=${t('战术特训敌人')} glyph=${html`<${GIcon} name="target" />`} count=${types.length}>
      ${types.map((f) => html`<${Tile} key=${f.type} kind="type" on=${sel.kind === 'type' && sel.id === f.type} onClick=${() => onSel({ kind: 'type', id: f.type })} title=${f.name}>
        <span class="sw-glyph"><${Img} src=${factionIconUrl(m, f.icon)} fallback=${html`<${GIcon} name="target" />`} /></span>
        <span class="sw-tile__cap">${enemyTypeName(f.name || f.type)}</span>
      <//>`)}
    <//>
    <button type="button" class="sw-allcodex" onClick=${() => onCodex({ title: null, keys: null, key: null })}>
      <${GIcon} name="skull" /><span><b>${t('敌方图鉴')}</b><small>${t('全部 {n} 种敌人，评级与实际数值', { n: total })}</small></span><${Icon} name="chevronRight" />
    </button>`;
}

// ---- the enemy codex ---------------------------------------------------------------------------------------------------

const STAT_ROWS = [
  ['maxHp', N_('生命值'), 'plus'], ['moveSpeed', N_('移动速度'), 'chevrons'],
  ['atk', N_('攻击力'), 'sword'], ['interval', N_('攻击间隔'), 'hourglass'],
  ['def', N_('防御力'), 'shield'], ['elementRes', N_('元素抗性'), 'snow'],
  ['res', N_('法术抗性'), 'bolt'], ['elementDmgRes', N_('损伤抵抗'), 'warn'],
];

/** @param {DataJson} e enemies.json record @param {string} key */
function statValue(e, key) {
  const s = e?.stats || {};
  if (key === 'interval' || key === 'atk') {
    if (e?.applyWay === 'NONE' && !(Number(s.atk) > 0)) return null; // never attacks
    // the official handbook grades the enemy's baseAttackTime as it is (no attack speed applied)
    return key === 'atk' ? s.atk ?? 0 : s.bat ?? null;
  }
  if (key === 'moveSpeed') return Number(s.moveSpeed) > 0 ? s.moveSpeed : null;
  return s[key] ?? 0;
}
/** @param {string} key @param {number | null} v */
function statText(key, v) {
  if (v == null) return '—';
  if (key === 'interval') return `${Math.round(v * 10) / 10}s`;
  if (key === 'moveSpeed') return String(Math.round(v * 100) / 100);
  return fmtNum(v);
}

/** @param {{ e: DataJson, m: DataJson }} props */
function CodexDetail({ e, m }) {
  const s = e.stats || {};
  const factions = data.get('factions')?.types || {};
  const types = (Array.isArray(e.acTypes) ? e.acTypes : e.acType ? [e.acType] : []).filter((/** @type {string} */ k) => factions[k]);
  const imm = Object.entries(s.immunities || {}).filter(([, v]) => v).map(([k]) => ({ stun: t('晕眩'), silence: t('沉默'), sleep: t('沉睡'), frozen: t('冻结'), levitate: t('浮空') }[k] || k));
  const abil = abilityRows(e.abilities, false);
  const dmg = (Array.isArray(s.dmgTypes) && s.dmgTypes.length ? s.dmgTypes : [s.dmgType]).filter((/** @type {string} */ k) => DMG[k]).map((/** @type {string} */ k) => t(DMG[k]));
  return html`<div class="sw-cd" key=${e.key}>
    <div class="sw-cd__head">
      <span class="sw-cd__cat">${t(RANK[e.rank] || RANK.NORMAL)}${s.motion === 'FLY' ? ` / ${t('空中')}` : ''}</span>
      <h3 class="sw-cd__name">${e.handbookIndex ? html`<span class="sw-cd__no">${e.handbookIndex}</span>` : null}${e.name}</h3>
      <span class="sw-cd__way">${t(APPLY[e.applyWay] || APPLY.MELEE)}${dmg.length ? ` ${dmg.join(' / ')}` : ''}</span>
      <span class="sw-cd__lp" title=${t('漏过时扣除的目标生命值')}><${Icon} name="rook" /><b class="num">${s.lpr ?? 1}</b></span>
      ${types[0] ? html`<span class="sw-cd__mark" aria-hidden="true"><${Img} src=${factionIconUrl(m, factions[types[0]].icon)} /></span>` : null}
    </div>
    <div class="sw-cd__main">
      <div class="sw-cd__art">
        <span class="sw-cd__img"><${Img} src=${enemyIconUrl(m, e.key)} fallback=${html`<${GIcon} name="skull" />`} /></span>
        <span class="sw-cd__mass" title=${t('重量等级：越重越难被推动或拉动')}>${t('重量')}<b class="num">${s.massLevel ?? 0}</b></span>
      </div>
      <div class="sw-cd__stats">${STAT_ROWS.map(([k, label, icon]) => {
        const v = statValue(e, k);
        return html`<span key=${k} class="sw-stat">
          <span class="sw-stat__k"><${GIcon} name=${icon} />${t(label)}</span>
          <small class="sw-stat__v num">${statText(k, v)}</small>
          <b class=${cx('sw-stat__g', `g-${enemyGrade(k, v).replace('+', 'p').replace('—', 'none')}`)}>${enemyGrade(k, v)}</b>
        </span>`;
      })}</div>
    </div>
    ${e.descRaw || e.desc ? html`<${RichText} as="p" text=${e.descRaw || e.desc} class="sw-cd__desc" />` : null}
    ${types.length ? html`<p class="sw-cd__types">${types.map((/** @type {string} */ k) => html`<span key=${k} class="sw-chip"><${Img} src=${factionIconUrl(m, factions[k].icon)} />${factions[k].name}</span>`)}</p>` : null}
    <h4 class="sw-cd__h">${t('能力')}</h4>
    <ul class="sw-cd__abil">
      ${abil.length ? abil.map((a, i) => html`<li key=${i}><${RichText} text=${a.text} /></li>`) : html`<li class="t-dim">${t('无特殊能力')}</li>`}
      ${imm.length ? html`<li>${t('免疫：{list}', { list: imm.join('、') })}</li>` : null}
    </ul>
  </div>`;
}

const RANK_TABS = [['all', N_('全部')], ['NORMAL', N_('普通')], ['ELITE', N_('精英')], ['BOSS', N_('领袖')]];

/**
 * The enemy codex over the report: a list at the left, the detail at the right.
 * @param {{ open: CodexOpen, m: DataJson, onClose: () => void }} props
 */
function EnemyCodex({ open, m, onClose }) {
  const [rank, setRank] = useState('all');
  const [q, setQ] = useState('');
  const [scope, setScope] = useState(/** @type {string[] | null} */ (open.keys));
  const [sel, setSel] = useState(open.key);
  const all = useMemo(() => codexEnemies(data.list('enemies') || []), [data.get('enemies')]);
  const pool = /** @type {DataJson[]} */ (scope ? scope.map((k) => data.lookup('enemies', k)).filter(Boolean) : all);
  const needle = q.trim().toLowerCase();
  const list = pool.filter((e) => (rank === 'all' || e.rank === rank)
    && (!needle || String(e.name || '').toLowerCase().includes(needle) || String(e.handbookIndex || '').toLowerCase().includes(needle)));
  const cur = list.find((e) => e.key === sel) || list[0] || null;
  const counts = Object.fromEntries(RANK_TABS.map(([k]) => [k, pool.filter((e) => k === 'all' || e.rank === k).length]));
  return html`<${Modal} open=${true} onClose=${onClose} class="sw-codex" veilClass="sw-veil" closeOnBackdrop=${false}>
    <div class="sw-codex__top">
      <button type="button" class="sw-back" onClick=${onClose} aria-label=${t('返回')} title=${t('返回 (Esc)')}><${Icon} name="chevronLeft" /></button>
      <span class="sw-codex__title">${t('敌方图鉴')}</span>
      ${scope ? html`<button type="button" class="sw-scope" onClick=${() => setScope(null)} title=${t('显示全部敌人')}>${open.title || t('筛选')}<${Icon} name="close" /></button>` : null}
      <label class="sw-search"><${Icon} name="search" /><input type="search" value=${q} placeholder=${t('名称或编号')} onInput=${(/** @type {{ currentTarget: HTMLInputElement }} */ ev) => setQ(ev.currentTarget.value)} /></label>
    </div>
    <div class="sw-codex__body">
      <div class="sw-codex__list">
        ${list.length ? list.map((e) => html`<${EnemyThumb} key=${e.key} e=${e} m=${m} size="md" on=${cur?.key === e.key} onClick=${() => setSel(e.key)} />`)
          : html`<p class="sw-codex__empty">${t('没有符合条件的敌人')}</p>`}
      </div>
      <div class="sw-codex__side">
        <div class="sw-ranks" role="tablist">
          <span class="sw-ranks__n num" title=${t('当前列表')}>${list.length}</span>
          ${RANK_TABS.map(([k, label]) => html`<button key=${k} type="button" role="tab" aria-selected=${rank === k ? 'true' : 'false'} class=${cx(rank === k && 'is-on')}
            disabled=${k !== 'all' && !counts[k]} onClick=${() => setRank(k)}>${t(label)}</button>`)}
        </div>
        ${cur ? html`<${CodexDetail} e=${cur} m=${m} />` : null}
      </div>
    </div>
  <//>`;
}

// ---- the screen --------------------------------------------------------------------------------------------------------

/**
 * The official handbook's plates (ui/handbook, extract.py): the tile plate `img_list_item_bkg`, its selected frame
 * `img_item_bkg_selected` and the left panel's plate `img_left_bkg`. With all three the body carries `has-hb-art` and
 * the pictures as `--hb-*` variables (css/screens/sweep.css draws them only under that class); without, the CSS tiles
 * and the bracket box stay.
 * @returns {{ cls: string | null, style: string | null }}
 */
function handbookArt() {
  const urls = [['--hb-tile', 'img_list_item_bkg'], ['--hb-sel', 'img_item_bkg_selected'], ['--hb-left', 'img_left_bkg']]
    .map(([k, n]) => [k, localAsset('ui/handbook', n)]);
  if (urls.some(([, u]) => !u)) return { cls: null, style: null };
  return { cls: 'has-hb-art', style: urls.map(([k, u]) => `${k}:url("${u}")`).join(';') };
}

/** First page of 玩法说明's 进阶图鉴 chapter (0 when the pages are not listed). */
function handbookPage() {
  const i = guidePages().findIndex((p) => p.key === 'autochess_handbook_1');
  return i < 0 ? 0 : i;
}

/**
 * The report overlay. @param {{ onClose: () => void }} props
 */
export function SweepReport({ onClose }) {
  const ready = useData('bonds', 'bands', 'bosses', 'factions', 'enemies', 'chess', 'assets');
  useData('local');
  const m = data.get('assets');
  const notOwned = useStore((s) => s.notOwned, Object.is, loadoutStore);
  const itemsReady = useData('items');
  // the season's tabs: a remembered 装备报告 or 藏品报告 falls back to 盟约报告 in a season without it (and comes back with its own)
  const tabs = reportTabs(data.season(), useStore((s) => s.ui.features));
  const [tabPref, setTabState] = useState(() => { const v = loadPref(TAB_PREF, 'bonds'); return ALL_TABS.some((x) => x.id === v) ? v : 'bonds'; });
  const tab = tabs.some((x) => x.id === tabPref) ? tabPref : 'bonds';
  /** @param {string} v */
  const setTab = (v) => { setTabState(v); savePref(TAB_PREF, v); };
  const [itemSel, setItemSel] = useState(/** @type {string | null} */ (null));
  const [relicSel, setRelicSel] = useState(/** @type {string | null} */ (null));
  const [relicQ, setRelicQ] = useState('');
  const [bondSel, setBondSel] = useState(/** @type {string | null} */ (null));
  const [bandSel, setBandSel] = useState(/** @type {string | null} */ (null));
  const [enemySel, setEnemySel] = useState(/** @type {EnemySel | null} */ (null));
  const [codex, setCodex] = useState(/** @type {CodexOpen | null} */ (null));

  // defaults once the data is there: the first tile of each tab
  const bonds = ready ? (data.list('bonds') || []).filter((b) => b && b.bondId).sort((a, b) => (a.identifier ?? 99) - (b.identifier ?? 99)) : [];
  const bands = ready ? (data.list('bands') || []).filter((b) => b && b.bandId).sort((a, b) => (a.sortId ?? 99) - (b.sortId ?? 99)) : [];
  const bond = data.lookup('bonds', bondSel) || bonds[0] || null;
  const band = data.lookup('bands', bandSel) || bands[0] || null;
  const firstBoss = ready ? bossList()[0] : null;
  const eSel = enemySel || (firstBoss ? { kind: 'boss', id: firstBoss.bossId } : null);
  const hb = handbookArt();

  let left = null;
  let right;
  if (!ready) {
    right = html`<p class="sw-loading">${t('正在读取报告…')}</p>`;
  } else if (tab === 'bonds') {
    left = bond ? html`<${BondPanel} key=${bond.bondId} bond=${bond} notOwned=${notOwned} />` : null;
    right = html`<${BondsTab} sel=${bond?.bondId} onSel=${setBondSel} />`;
  } else if (tab === 'bands') {
    left = band ? html`<${BandPanel} key=${band.bandId} band=${band} m=${m} />` : null;
    right = html`<${BandsTab} m=${m} sel=${band?.bandId} onSel=${setBandSel} />`;
  } else if (tab === 'equip') {
    const groups = itemsReady ? equipReportGroups(data.list('items')) : [];
    const rows = groups.flatMap((g) => g.items);
    const row = rows.find((r) => r.item.id === itemSel) || rows[0] || null;
    left = row ? html`<${EquipPanel} key=${row.item.id} row=${row} m=${m} />` : null;
    right = itemsReady ? html`<${EquipTab} m=${m} groups=${groups} sel=${row?.item.id} onSel=${setItemSel} />` : html`<p class="sw-loading">${t('正在读取报告…')}</p>`;
  } else if (tab === 'relics') {
    const groups = relicReportGroups(relicQ);
    const shown = groups.flatMap((g) => g.relics);
    const relic = shown.find((r) => r.id === relicSel) || shown[0] || null;
    left = relic ? html`<${RelicPanel} key=${relic.id} relic=${relic} m=${m} />` : null;
    right = html`<${RelicsTab} groups=${groups} sel=${relic?.id} onSel=${setRelicSel} q=${relicQ} onQ=${setRelicQ} />`;
  } else {
    left = eSel ? html`<${EnemyPanel} key=${`${eSel.kind}:${eSel.id}`} sel=${eSel} m=${m} onCodex=${setCodex} />` : null;
    right = html`<${EnemiesTab} m=${m} sel=${eSel || {}} onSel=${setEnemySel} onCodex=${setCodex} />`;
  }

  // the codex is the report's sibling, not its child: the report's body lifts its children over the backdrop
  // (position: relative), which would pull a nested Modal out of its fixed layer
  return html`<${Modal} open=${true} onClose=${onClose} class="sw" veilClass="sw-veil" closeOnBackdrop=${false}>
    <div class="sw__bg" aria-hidden="true"><i class="sw__mist"></i><i class="sw__lines"></i></div>
    <header class="sw-top">
      <div class="sw-top__left">
        <button type="button" class="sw-back" onClick=${onClose} aria-label=${t('返回')} title=${t('返回 (Esc)')}>
          <${Icon} name="chevronLeft" /><span class="sw-back__mark">S.W.E.E.P.</span>
        </button>
        <button type="button" class="sw-info" onClick=${() => openGuide(handbookPage())} aria-label=${t('进阶图鉴')} title=${t('进阶图鉴：敌人类型、盟约、策略与轮选')}><${Icon} name="info" /></button>
      </div>
      <nav class="sw-tabs" role="tablist" aria-label=${t('S.W.E.E.P.报告')}>
        ${tabs.map((x) => html`<button key=${x.id} type="button" role="tab" aria-selected=${tab === x.id ? 'true' : 'false'} class=${cx('sw-tab', tab === x.id && 'is-on')}
          onClick=${() => setTab(x.id)}><span class="sw-tab__icon">${x.icon()}</span><span>${t(x.name)}</span></button>`)}
      </nav>
    </header>
    <main class=${cx('sw-body', hb.cls)} style=${hb.style} data-tab=${tab}>
      <aside class="sw-left">${left}</aside>
      <div class="sw-right">${right}</div>
    </main>
  <//>
  ${codex ? html`<${EnemyCodex} key=${`${codex.title}|${codex.key}`} open=${codex} m=${m} onClose=${() => setCodex(null)} />` : null}`;
}
