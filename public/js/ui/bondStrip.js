// Bond strip (active-bond discs under the top bar) and the bond detail popup: the key facts first (user playtest #2
// item 9: name, members in play / the members it needs (the bond's one activeCount, as the client — bondRequireCount),
// layers, reached tier and its threshold row, the current effect with layer-resolved numbers), then the full
// description and the member list with owned / on-board state — operators that are members through 变形同构体 included
// (tagged 同构, gameLogic bondMembers; such a row opens the wearer's card with its items: the pair and the granted chip),
// so the list's count agrees with 在场 (a bond the mode never activates says 本局禁用 — gameLogic modeOffBonds). A core bond
// whose count holds 调和's +1 (the view entry's `harmony`, sent by the server — server/match/bondsMeta.js; never
// re-derived here) says so: 在场 n（含调和 +1）, and a 调和 row heads the member list naming the 调和 operators on that board
// (gameLogic harmonyMembers: 缪尔赛思 …; a tap opens the first one's card) — the +1 used to read as a miscount (GitHub
// issue #1, DESIGN §21.26). Opened from the detail panel's bond chips it docks beside that panel (`beside`: the panel's
// side).
// Research 06 §11.1: round mint discs, stack count over the disc, name below, sorted by stacks; grey =
// present but inactive; in 联防 / boss rounds outside 规程 the strip is dimmed ("层数叠加已禁用"; gameLogic bondLayersPaused). A bond the mode never activates
// that the player has members of (the server's `off` entry — server/match/bondsMeta.js offBondCounts: 标准's 投资人 奇迹
// 突袭 独行 …) comes last as a grey disc with ✕ and 本局禁用 under it instead of its count (community reports
// 「投资人等在休整区就能生效的盟约不生效」 / 「…不会触发斯卡蒂与异德的突袭」: the bond just vanished, 0.1.3). The popup's 成员
// header counts the hand members too for a bond that counts the hand (投资人 远见 奇迹: gameLogic memberHeadCount), as 在场
// already did; a member row is lit (is-on) when on the board, or owned anywhere for those three (gameLogic memberLit).
// Watching a teammate (DESIGN §20.15, ui/watchBonds.js) the strip and the popup show THAT player's bonds and layers:
// the strip carries an amber "👁 name" tag (`owner`, the observing pill's spelling, research 09 §3.1) and amber rings,
// the popup a "👁 name 的盟约" line; its member list reads the teammate's operators on the field — in prep their bench
// too, counted like their own popup counts it (ui/watchBonds.js ownerBoard: hand / temp by the scout's `area`, GitHub
// #385); a battle sends no bench.
// 0.2.0 补位: a member the player fields as its stand-in (the own m.private.standIns; a teammate's unit that says so —
// UnitInfo `standInFor`) is drawn as the stand-in — avatar, name, a small 「替补」 mark on the thumbnail — and its row
// opens the stand-in's card (gameLogic memberStandIn; the owner's recall of the official mode, 2026-10-06).
// 0.2.1 自选编队 (the owner's report of 2026-10-07): each 自选 pick of the player (m.private.diy) is a row of every bond its
// operator carries — the operator's name and portrait (upstream's 「自选」 tag is left out: docs/rules/upstream.md J-2),
// dimmed until owned (not bought, or not in the shop yet), left out when all its bonds are off this match (m.private.diyBanned), as banned members are — and opens the operator's card; a watched
// teammate's 自选 pieces on the field are rows too (their picks are not sent), opening THEIR operator's card (the unit's
// pick goes with onMember: never the empty 甄选干员 slot's card).
// 规程: a strategy that switches a bond's direction for its holder (m.private.bandSkill.bondSwaps, the server's word —
// server/match/match/bandSkill.js _bandBondSwaps) makes the popup show that direction's effect (its effects.json name
// and text) under a line naming the strategy (maintainer decision 2026-11-12).

import { html, BondDisc, Icon, MicroLabel, Tooltip } from './components.js';
import { RichText, UnitThumb, BondGlyph, GIcon } from './gameComponents.js';
import { sortBonds, bondMembers, nextThreshold, bondRequireCount, bondTier, harmonyMembers, HARMONY_BOND, memberHeadCount, memberLit, briefingBondTip, diyGetter, diyRecordFor, memberStandIn, standInForText } from './gameLogic.js';
import { formatBondEffect } from './richText.js';
import { bondIconUrl, uiUrl } from './assetUrls.js';
import { store } from '../store.js';
import { seasonFeature } from '../../../shared/seasons.js';
import { isAscensionStep } from '../../../shared/constants.js';
import { ASCENSION_DEPUT, ascensionDeputAspd } from '../../../shared/ruleset.js';
import { data } from '../data.js';
import { bondBoardStyle, bondBoardOf, hudArt } from './hudArt.js'; // local patch
import { fitLinesRef } from './fitLine.js';
import { PickArt, bondRelics } from './ascensionPicks.js';
import { t, tc, tParts, tName } from '../../../shared/i18n.js';

const cx = (/** @type {unknown[]} */ ...p) => p.flat().filter(Boolean).join(' ');

/**
 * @typedef {{ bondId: string, count?: number, layers?: number, tier?: number, active?: boolean, off?: boolean,
 *   thresholds?: number[], tempLayers?: number, harmony?: number, relic?: number, countsHand?: boolean, [key: string]: unknown }} StripBond
 *   an entry of a bond list (m.private bonds, m.public players[].bonds, ui/watchBonds.js)
 * @typedef {{ phase?: { by: string, at: number[] } | null, [key: string]: unknown }} PhaseRec  a bonds.json / effects.json record
 * @typedef {{ bandSkill?: { bondSwaps?: Record<string, string> | null } | null, bandId?: string, [key: string]: unknown }} PopupPriv
 *   m.private (or a teammate's board: ui/watchBonds.js ownerBoard)
 * @typedef {Event & { currentTarget: HTMLElement }} StripEv
 */

// Keep gesture state on the DOM element across match-driven component renders.
/** @type {WeakMap<HTMLElement, { id: number | null, x: number, left: number, dragging: boolean }>} */
const stripDrags = new WeakMap();
/** @param {PointerEvent & StripEv} e */
function stripPointerDown(e) {
  const el = e.currentTarget;
  stripDrags.delete(el);
  if (e.pointerType !== 'mouse' || e.button !== 0 || el.scrollWidth <= el.clientWidth + 1) return;
  stripDrags.set(el, { id: e.pointerId, x: e.clientX, left: el.scrollLeft, dragging: false });
}
/** @param {PointerEvent & StripEv} e */
function stripPointerMove(e) {
  const el = e.currentTarget;
  const drag = stripDrags.get(el);
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x;
  if (!drag.dragging) {
    if (Math.abs(dx) < 5) return;
    drag.dragging = true;
    el.setPointerCapture(e.pointerId);
    el.classList.add('is-dragging');
  }
  el.scrollLeft = drag.left - dx;
  e.preventDefault();
}
/** @param {PointerEvent & StripEv} e */
function stripPointerEnd(e) {
  const el = e.currentTarget;
  const drag = stripDrags.get(el);
  if (!drag || drag.id !== e.pointerId) return;
  drag.id = null;
  el.classList.remove('is-dragging');
  if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
}
/** @param {PointerEvent & StripEv} e */
function stripPointerLeave(e) {
  if (!stripDrags.get(e.currentTarget)?.dragging) stripDrags.delete(e.currentTarget);
}
/** @param {MouseEvent & StripEv} e */
function stripClick(e) {
  if (!stripDrags.get(e.currentTarget)?.dragging || e.detail === 0) return;
  e.preventDefault();
  e.stopPropagation();
}

// local patch: the official list scrolls sideways past 7 bonds (css/hud-art.css) — a vertical wheel scrolls it too
/** @param {WheelEvent & StripEv} e */
function stripWheel(e) {
  const el = e.currentTarget;
  if (!el || el.scrollWidth <= el.clientWidth + 1 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  el.scrollLeft += e.deltaY;
  e.preventDefault();
}

/**
 * The strip's sideways scrolling for another list that runs over (the 队员信息 dialog's bond and operator lists,
 * ui/playerDetail.js): a vertical wheel scrolls it and a mouse drags it, a drag never clicks; touch keeps the native
 * scroll. Spread on the scrolling element: `<div ...${H_SCROLL}>`.
 */
export const H_SCROLL = Object.freeze({
  onWheel: stripWheel, onPointerDown: stripPointerDown, onPointerMove: stripPointerMove, onPointerUp: stripPointerEnd,
  onPointerCancel: stripPointerEnd, onLostPointerCapture: stripPointerEnd, onPointerLeave: stripPointerLeave,
  onClickCapture: stripClick,
});

const ROMAN = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ'];
// a member's name: char_name_text wraps in 112.39×35.52 and MultilineBestFit takes the font down from 16 until the
// lines fit (a three-line name ran over the next row's portraits); the box is css/hud-art.css's max-height
const fitMemberName = fitLinesRef('.bpop__mname', { sizes: 16 });

/**
 * A bond's phase on the strip and in its dialog (规程, seasonFeature 'bondPhase'): the official table's rule
 * (bonds.json / effects.json `phase`, effectDescParamDataDict phaseType + bondPhaseCountList) — how many of its counts
 * the active bond's members (`by: 'members'`) or stacks (`by: 'layers'`) reached; no rule (独行, 调和, 协防干员) = no
 * mark. Official CN screens: 远见 [80, 150] 12 stacks none, 999 Ⅱ; 奇迹 [0, 100] 267 Ⅱ; 投资人 [0, 100] 382 Ⅱ; 灵巧 and
 * 奇迹 marked from 0 stacks; 乌萨斯 [3, 6] 6 members Ⅱ. 0 = no mark; at most Ⅲ (the theme's bond_level_1~3).
 * @param {{ active?: boolean, count?: number, layers?: number }} b @param {{ by: string, at: number[] }|null|undefined} phase
 */
export function bondPhaseOf(b, phase) {
  if (!b?.active || !phase || !Array.isArray(phase.at)) return 0;
  const v = Math.trunc(Number(phase.by === 'layers' ? b.layers : b.count) || 0);
  return Math.min(phase.at.filter((x) => v >= x).length, 3);
}

/**
 * The phase rule of a bond record, or of the direction a strategy switched it to when that effect carries one.
 * @param {PhaseRec | null | undefined} rec @param {PhaseRec | null | undefined} eff
 */
function phaseRule(rec, eff) {
  return eff && eff.phase !== undefined ? eff.phase : rec?.phase ?? null;
}

/** The "👁 name" tag of a teammate's strip (DESIGN §20.15). @param {{ owner: string }} props */
function OwnerTag({ owner }) {
  return html`<span class="bstrip__owner" title=${t('正在查看 {owner} 的盟约', { owner })} data-owner=${owner}>
    <${GIcon} name="eye" class="bstrip__eye" /><${MicroLabel}>${owner}</${MicroLabel}>
  </span>`;
}

/**
 * @param {{ bonds: StripBond[], layersDisabled?: boolean, onOpen:(bondId:string)=>void, openId?: string|null, max?: number,
 *   owner?: string|null, swaps?: Record<string, string>|null, theme?: import('./prefab/hud.js').BondBacks|null }} props — owner: the
 *   watched teammate's name (null = your own bonds); swaps: your strategy's direction switches (m.private.bandSkill.bondSwaps —
 *   a teammate's are not sent); theme: the board parts of the theme the bonds' player wears (hudArt.js bondBoardStyle; a teammate's: their m.public
 *   players[].theme — screens/game.js seatBacks), null = the default look
 */
export function BondStrip({ bonds, layersDisabled = false, onOpen, openId = null, max = 14, owner = null, swaps = null, theme = null }) {
  // (a plain read, not a hook: the room's season never changes in a match, and tests call these views as functions)
  const phase = seasonFeature(store.get().room?.season, 'bondPhase');
  const sorted = sortBonds(bonds, (id) => data.lookup('bonds', id));
  if (!sorted.length) {
    return html`<div class=${cx('bstrip', 'bstrip--empty', owner && 'is-other')} data-owner=${owner || null}>
      ${owner ? html`<${OwnerTag} owner=${owner} />` : html`<${MicroLabel}>BONDS</${MicroLabel}>`}<span>${owner ? t('{owner} 尚未激活盟约', { owner }) : t('部署干员以激活盟约')}</span></div>`;
  }
  const m = data.get('assets');
  const shown = sorted.slice(0, max);
  const strip = html`<div class=${cx('bstrip', layersDisabled && 'is-frozen', owner && 'is-other')} role="list"
      aria-label=${owner ? t('{owner} 的盟约', { owner }) : t('我的盟约')} data-owner=${owner || null} onWheel=${stripWheel /* local patch */}
      onPointerDown=${stripPointerDown} onPointerMove=${stripPointerMove} onPointerUp=${stripPointerEnd}
      onPointerCancel=${stripPointerEnd} onLostPointerCapture=${stripPointerEnd} onPointerLeave=${stripPointerLeave}
      onClickCapture=${stripClick}>
    ${owner ? html`<${OwnerTag} owner=${owner} />` : null}
    ${shown.map((b) => {
      const rec = data.lookup('bonds', b.bondId);
      const th = Array.isArray(b.thresholds) && b.thresholds.length ? b.thresholds : rec?.thresholds || [];
      if (b.off) {
        // a bond the mode never activates, with members: the briefing's grey ✕ disc, no stack count, 本局禁用 under it
        const name = rec?.name || b.bondId;
        return html`<div key=${b.bondId} role="listitem" data-bond=${b.bondId} data-off="1" style=${bondBoardStyle(th.length, 0, theme).style /* local patch */}
            class=${cx('bslot', 'is-off', openId === b.bondId && 'is-open')}>
          <${BondDisc} name=${name} icon=${bondIconUrl(m, b.bondId)} tier=${0} maxTier=${Math.max(1, th.length)} active=${false}
            disabled=${true} size="sm" showName=${true} layersDisabled=${layersDisabled} onClick=${() => onOpen(b.bondId)}
            title=${t('{tip}，{n} 名成员', { tip: briefingBondTip(name, 'off'), n: b.count ?? 0 })} />
          <span class="bslot__count bslot__off">${t('本局禁用')}</span>
        </div>`;
      }
      const next = nextThreshold(b.count ?? 0, th);
      const need = bondRequireCount(rec, th); // the client's m: the bond's one activeCount (gameLogic bondRequireCount)
      const board = bondBoardOf(th, b.count ?? 0, !!b.active, theme); // local patch: the official disc board (hudArt.js)
      // 临时层数 in the shown count (the battle's live layers: ui/watchBonds.js withLiveLayers `tempLayers`): the official
      // HUD draws the whole count in yellow (CN capture 2026-11-11; docs/rules/ui.md 「임시 중첩 표시」)
      const temp = /** @type {number} */ (b.tempLayers) > 0 && !rec?.noStack ? b.tempLayers : 0;
      const phaseN = phase ? bondPhaseOf(b, phaseRule(rec, swaps?.[b.bondId] ? data.lookup('effects', swaps[b.bondId]) : null)) : 0;
      const phaseArt = phaseN ? uiUrl(m, `bondPhaseIcon/bond_level_${phaseN}`) : null;
      return html`<div key=${b.bondId} role="listitem" data-bond=${b.bondId} data-harmony=${/** @type {number} */ (b.harmony) > 0 ? b.harmony : null} style=${board.style} data-full=${board.full ? '1' : null}
          data-temp=${temp || null} data-phase=${phaseN || null} class=${cx('bslot', b.active && 'is-active', temp && 'has-temp', openId === b.bondId && 'is-open')}>
        ${phaseN ? html`<i class=${cx('bslot__phase', phaseArt && 'has-sprite')} style=${phaseArt ? `--phase:url("${phaseArt}")` : undefined}
          title=${t('阶段 {n}', { n: ROMAN[phaseN] })} aria-hidden="true">${phaseArt ? null : ROMAN[phaseN]}</i>` : null}
        <${BondDisc} name=${rec?.name || b.bondId} icon=${bondIconUrl(m, b.bondId)} layers=${rec?.noStack ? undefined : b.layers ?? 0}
          tier=${b.tier ?? 0} maxTier=${Math.max(1, th.length)} active=${!!b.active} size="sm" showName=${true}
          layersDisabled=${layersDisabled} onClick=${() => onOpen(b.bondId)}
          title=${`${rec?.name || b.bondId} ${b.count ?? 0}/${need ?? '-'}${/** @type {number} */ (b.harmony) > 0 ? t('（含调和 +{harmony}）', { harmony: b.harmony }) : ''}${/** @type {number} */ (b.relic) > 0 ? t('（含藏品 +{relic}）', { relic: b.relic }) : ''}${temp ? `${t('，')}${t('临时层数')} +${temp}` : ''}`} />
        <span class=${cx('bslot__count', 'num', next == null && 'is-max')}>${b.count ?? 0}<small>/${need ?? '-'}</small></span>
      </div>`;
    })}
    ${sorted.length > shown.length ? html`<span class="bstrip__more num">+${sorted.length - shown.length}</span>` : null}
  </div>`;
  return layersDisabled ? html`<${Tooltip} text=${t('层数叠加已禁用')} placement="bottom">${strip}<//>` : strip;
}

/**
 * The bond record with another direction's effect (规程's direction switch): the effect's id, name and text; the
 * placeholders take the effect's own base / per-stack names (effects.json `descParams`, 规程's effectDescParamDataDict)
 * and blackboard, else keep the bond's by index (formatBondEffect).
 * @param {{ effectDescParams?: unknown, bb?: object, effectId?: string, effectName?: string, effectDesc?: string,
 *   effectDescRaw?: string, [key: string]: unknown }} b bonds.json record
 * @param {string} effectId
 * @param {{ desc?: string, descRaw?: string, descParams?: unknown, params?: unknown, name?: string }} eff effects.json record
 */
export function swappedBond(b, effectId, eff) {
  const src = eff.descRaw || eff.desc || '';
  /** @type {Map<number, { index: number, base?: unknown, perStack?: unknown, max?: unknown }>} */
  const byIndex = new Map((Array.isArray(b.effectDescParams) ? b.effectDescParams : []).map((/** @type {{ index: number, base?: unknown, perStack?: unknown, max?: unknown }} */ p) => [p.index, p]));
  const params = [...String(src).matchAll(/\{(\d+)(?::([^{}]+))?\}/g)].map((m) => {
    const i = Number(m[1]);
    // 规程: the effect's own keys (effects.json descParams); 盟约's effects have none and keep the bond's by index
    const own = Array.isArray(eff.descParams) ? eff.descParams[i] : null;
    const p = own || byIndex.get(i);
    return { index: i, format: m[2] || null, base: p?.base ?? null, perStack: p?.perStack ?? null, ...(Number(p?.max) > 0 ? { max: /** @type {{ max?: unknown }} */ (p).max } : {}) };
  });
  // the swapped effect's blackboard first (its keys may be none of the bond's own effect: 维多利亚 _2 share_equip_duration_*)
  const bb = eff.params && typeof eff.params === 'object' ? { ...b.bb, ...eff.params } : b.bb;
  return { ...b, bb, effectId, effectName: eff.name ?? b.effectName, effectDesc: eff.desc ?? b.effectDesc, effectDescRaw: eff.descRaw ?? b.effectDescRaw, effectDescParams: params, swappedFrom: b.effectId };
}

/**
 * 临界's second stage of 助力 in the bond popup (shared/ruleset.js ASCENSION_DEPUT; feat, docs/rules/sim.md 「임계 조력
 * 2단계」): `rule` under 盟约效果, `now` under 当前效果 (its ASPD at `layers`, or what it waits for below the threshold);
 * null for another bond or outside a 临界 match (`step`: m.public `ascension`).
 * @param {string} bondId @param {unknown} step @param {number} layers @param {string} name the bond's shown name
 * @returns {{ rule: string, now: string } | null}
 */
export function ascensionDeputLines(bondId, step, layers, name) {
  if (bondId !== ASCENSION_DEPUT.bond || !isAscensionStep(step)) return null;
  const { minLayers: min, aspdBase: base, aspdPerLayer: per, duration: dur } = ASCENSION_DEPUT;
  const v = ascensionDeputAspd(layers);
  return {
    rule: t('<临界>层数达到{min}层后，【{name}】干员攻击或治疗时，其攻击范围内所有干员攻击速度<@ba.vup>+({base}+{per}×层数)</>，持续{dur}秒（再次触发时刷新）', { min, name, base, per, dur }),
    now: v > 0 ? t('<临界>【{name}】干员攻击或治疗时，其攻击范围内所有干员攻击速度<@ba.vup>+{v}</>，持续{dur}秒', { name, v: Math.round(v * 10) / 10, dur })
      : t('<临界>层数达到{min}层后，【{name}】干员攻击或治疗时，其攻击范围内所有干员攻击速度提升', { min, name }),
  };
}

/**
 * Bond detail popup.
 * @param {{ bondId: string, entry?: StripBond | null, priv?: PopupPriv | null, banned?: string[], onClose: () => void,
 *   onMember?: (chessId:string, items?:string[]|null, standInFor?:string|null, diy?:unknown)=>void,
 *   place?: 'left'|'beside'|'besideR'|'right'|null, over?: boolean, beside?: 'left'|'right'|null, owner?: string|null, off?: boolean,
 *   skins?: Record<string, string>|null, theme?: import('./prefab/hud.js').BondBacks|null, relics?: unknown }} props —
 *   `place`: where it opens (gameLogic bondPopupPlace; `beside: 'left'` = the older spelling of 'beside'); `over`: above the
 *   detail card; `owner`: the watched teammate's name (`entry` / `priv` are then theirs: ui/watchBonds.js); `onMember`
 *   gets a 变形同构体 row's item ids too (its card shows the pair and the granted chip), null for a plain member, and a
 *   stand-in row's `standInFor` (0.2.0 补位: a teammate's card then shows the stand-in too), and a teammate's 自选 row's
 *   pick (`diy`, its unit's: the card composes their operator; the own rows' card reads m.private.diy); `off`: the
 *   mode never activates this bond (gameLogic modeOffBonds — 标准's 10 inactive bonds): 本局禁用 instead of 未激活, with a
 *   note, no 在场 count and no 当前效果 block (its numbers would promise an effect the mode never gives; the bond text stays).
 *   `skins`: the watched teammate's published skin choice (ui/skins.js playerSkins — null with 其他玩家的皮肤 off), which their
 *   rows' icons wear (the own rows wear this browser's); `entry.harmony` (the server's bond views: the +1 调和 added to
 *   `count`): 在场 n（含调和 +1） and the 调和 row; `theme`: the disc board of the theme the bond's player wears (a teammate's:
 *   their m.public players[].theme), null = the default look; `relics`: the ids of the 临界 relics the bond's player
 *   holds (ui/watchBonds.js popupView) — with `entry.relic` (what the relics added to `count`) the relic row shows the
 *   ones whose record names this bond
 */
export function BondPopup({ bondId, entry, priv, banned = [], onClose, onMember, place = null, over = false, beside = null, owner = null, off = false, skins = null, theme = null, relics = null }) {
  const base = data.lookup('bonds', bondId);
  if (!base) return null;
  const swapTo = priv?.bandSkill?.bondSwaps?.[bondId] || null;
  const swapEff = swapTo ? data.lookup('effects', swapTo) : null;
  const b = swapEff ? swappedBond(base, /** @type {string} */ (swapTo), swapEff) : base;
  const swapBand = swapEff ? data.lookup('bands', (/** @type {PopupPriv} */ (priv)).bandId)?.name || '' : null;
  const count = entry?.count ?? 0;
  const layers = entry?.layers ?? 0;
  // the 临时层数 part of `layers` (a battle's live count, ui/watchBonds.js withLiveLayers): the official dialog shows the
  // fixed layers after 层数 and + the temporary ones in yellow under it (CN capture 2026-11-11); the effect text keeps
  // the whole count, as the client's
  const temp = Math.min(layers, Math.max(0, Math.floor(Number(entry?.tempLayers) || 0)));
  const tempTag = () => (temp ? html`<small class="bpop__temp num" title=${t('临时层数')}>+ ${temp}</small>` : null); // (a fresh vnode per use)
  const th = Array.isArray(entry?.thresholds) && entry.thresholds.length ? entry.thresholds : b.thresholds || [];
  const tier = off ? 0 : entry?.tier ?? bondTier(count, th, b.maxCount);
  const active = !off && (entry ? !!entry.active : tier > 0);
  // 规程: 阶段 Ⅱ beside the count pill (autochess_hud_bond_detail_dialog bond_phase/phase_text), as on the strip
  const phaseN = seasonFeature(store.get().room?.season, 'bondPhase') ? bondPhaseOf({ active, count, layers }, phaseRule(base, swapEff)) : 0;
  // (自选 pieces are their operators: the own ones by m.private.diy, a watched teammate's by the pick its unit carries;
  // their rows wear no 「自选」 badge — maintainer decision 2026-10-08, docs/LOCAL-PATCH.md 「0.2.0 병합」)
  const dd = { chess: data.get('chess'), backups: data.get('backups') };
  const getChess = diyGetter((id) => data.lookup('chess', id), priv, dd);
  const pieceRecord = (/** @type {{ id: string, diy?: unknown }} */ p) => (p && p.diy && typeof p.diy === 'object' ? diyRecordFor(data.lookup('chess', p.id), p.diy, dd) : null) || getChess(p.id);
  const members = bondMembers(b, priv, banned, getChess, (id) => data.lookup('items', id), pieceRecord);
  // 补位: the stand-in a row shows (a 自选 row is its operator already)
  const rawChess = (/** @type {string} */ id) => data.lookup('chess', id);
  const siOf = (/** @type {ReturnType<typeof bondMembers>[number]} */ mb) => (mb.diy ? null : memberStandIn(priv, rawChess(mb.id), data.get('backups'), rawChess));
  const countsHand = entry?.countsHand ?? b.countsHand;
  const need = bondRequireCount(b, th); // the client's m (bondRequireCount): 炎 ×4 reads 4/3
  const hasNow = !off && !!(b.effectDescRaw || b.effectDesc);
  const at = place || (beside === 'left' ? 'beside' : 'left');
  // 调和's +1 in this count (the server's word), and the 调和 operators on that board who give it
  const harmony = !off && Number.isInteger(entry?.harmony) && (/** @type {{ harmony: number }} */ (entry)).harmony > 0 ? (/** @type {{ harmony: number }} */ (entry)).harmony : 0;
  const harmonyBy = harmony ? harmonyMembers(priv, getChess).map((x) => {
    const si = memberStandIn(priv, rawChess(x.id), data.get('backups'), rawChess);
    return si ? { ...x, name: si.name } : x;
  }) : [];
  const harmonyName = data.lookup('bonds', HARMONY_BOND)?.name || tName('调和');
  const harmonyText = harmonyBy.length ? t('{names} 在场：核心盟约激活人数 +{harmony}', { names: harmonyBy.map((x) => x.name), harmony })
    : t('{harmonyName}已激活：核心盟约激活人数 +{harmony}', { harmonyName, harmony });
  // 临界's relics that count as members of this bond (the entry's `relic`, in `count`): the row names the ones the
  // bond's player holds (docs/rules/ui.md 「맹약 팝업의 유물 줄」)
  const relic = !off && Number.isInteger(entry?.relic) && (/** @type {{ relic: number }} */ (entry)).relic > 0 ? (/** @type {{ relic: number }} */ (entry)).relic : 0;
  const relicBy = relic ? bondRelics(relics, bondId) : [];
  const relicText = relicBy.length ? t('持有{names}：{bond}激活人数 +{relic}', { names: relicBy.map((r) => t(r.name)), bond: b.name, relic })
    : t('{bond}激活人数 +{relic}', { bond: b.name, relic });
  const board = bondBoardOf(th, count, active, theme);
  const asc = off ? null : ascensionDeputLines(bondId, store.get().match?.public?.ascension, layers, b.name);
  return html`<div class=${cx('bpop', 'brackets', `bpop--${at}`, over && 'is-over', owner && 'is-other', theme && 'bpop--pf')} data-place=${at} data-owner=${owner || null}
      role="dialog" aria-label=${owner ? t('{owner} 的盟约：{name}', { owner, name: b.name }) : t('盟约：{name}', { name: b.name })}>
    <button type="button" class="bpop__close" aria-label=${t('关闭')} onClick=${onClose}><${Icon} name="close" /></button>
    <header class="bpop__head">
      <div class=${cx('bpop__disc', active && 'is-active')} style=${board.style /* local patch */}
          data-full=${active ? '1' : null}><${BondGlyph} bondId=${bondId} /></div>
      <div class="bpop__titles">
        <${MicroLabel} tone="mint">${b.isCore ? t('CORE BOND // 核心盟约') : t('ADD-ON BOND // 附加盟约')}</${MicroLabel}>
        ${owner ? html`<span class="bpop__owner"><${GIcon} name="eye" />${tParts('{owner} 的盟约', { owner: html`<b>${owner}</b>` })}</span>` : null}
        <h3 class="bpop__name">${b.name}</h3>
        ${th.length && !off ? html`<span class=${cx('bpop__need', active && 'is-active')}><i class="bpop__needicon"></i><b class="num"><span class="bpop__needn">${count}</span><span class="bpop__needm">/${need ?? '-'}</span></b>${active ? html`<i class="bpop__needok"></i>` : html`<em>${t('尚未激活')}</em>`}${phaseN ? html`<span class="bpop__phase" data-phase=${phaseN}>${t('阶段 {n}', { n: ROMAN[phaseN] })}</span>` : null}</span>` : null}
        ${b.noStack ? null : html`<span class="bpop__stack">${t('层数')} <b class="num">${layers - temp}</b>${tempTag()}</span>`}${/* local patch: the client's count pill and 层数 (autochess_hud_bond_detail_dialog; css/hud-art.css) */ ''}
        <div class="bpop__facts">
          ${off ? null : html`<span>${t('在场')} <b class="num">${count}</b>${need != null ? html`<small class="num">/${need}</small>` : null}${countsHand ? html`<small>${t('（含整备区）')}</small>` : null}${harmony ? html`<small class="bpop__hnote" data-harmony=${harmony}>${t('（含{harmonyName} +{harmony}）', { harmonyName, harmony })}</small>` : null}${relic ? html`<small class="bpop__hnote" data-relic=${relic}>${t('（含藏品 +{relic}）', { relic })}</small>` : null}</span>`}
          ${b.noStack ? html`<span>${t('层数不显示')}</span>` : html`<span>${t('层数')} <b class="num t-mint">${layers - temp}</b>${tempTag()}</span>`}
          <span class=${active ? 't-mint' : 't-lo'}>${active ? (th.length > 1 ? t('已激活（{tier} 阶）', { tier }) : t('已激活')) : off ? t('本局禁用') : t('未激活')}</span>
        </div>
      </div>
    </header>
    ${off ? html`<p class="bpop__off" role="note">${t('本模式下该盟约不会激活（其干员仍可能因所属的其他盟约出现）')}</p>` : null}
    <div class="bpop__tiers">
      ${th.map((/** @type {number} */ n, /** @type {number} */ i) => html`<span key=${i} class=${cx('bpop__tier', i < tier && 'is-on')}><b class="num">${n}</b><small>${b.maxCount != null ? t('名及以下') : tc('bond-threshold', '名')}</small></span>`)}
    </div>
    ${hasNow ? html`<section class=${cx('bpop__sec', 'bpop__sec--now', active && 'is-active')}>
      ${swapBand != null ? html`<p class="bpop__swap" role="note">⇄ ${t('策略「{band}」：此盟约改为另一方向的效果', { band: swapBand })}</p>` : null}
      <h4>${t('当前效果')} ${b.noStack ? null : html`<small class="num">${t('（{layers} 层）', { layers })}</small>`}</h4>
      <${RichText} as="p" text=${asc ? `${formatBondEffect(b, layers)}\n${asc.now}` : formatBondEffect(b, layers)} class="bpop__desc" />
    </section>` : null}
    <section class="bpop__sec">
      <h4>${t('盟约效果')}</h4>
      <${RichText} as="p" text=${asc ? `${b.descRaw || b.desc}\n${asc.rule}` : b.descRaw || b.desc} class="bpop__desc" />
    </section>
    <section class="bpop__sec">
      <h4>${t('成员')} <small>${memberHeadCount(members, countsHand)}/${members.length}</small></h4>
      ${harmony ? (harmonyBy.length
        ? html`<button type="button" class="bpop__harmony" data-harmony=${harmony} title=${harmonyText} onClick=${() => onMember?.(harmonyBy[0].id, null)}>
          <${BondGlyph} bondId=${HARMONY_BOND} /><b>${harmonyName} +${harmony}</b><span>${harmonyText}</span></button>`
        : html`<div class="bpop__harmony" role="note" data-harmony=${harmony} title=${harmonyText}>
          <${BondGlyph} bondId=${HARMONY_BOND} /><b>${harmonyName} +${harmony}</b><span>${harmonyText}</span></div>`) : null}
      ${relic ? html`<div class="bpop__relic" role="note" data-relic=${relic}>
        ${relicBy.length ? html`<span class="bpop__relicpics">${relicBy.map((r) => html`<${PickArt} key=${r.id} kind="relic" id=${r.id} class="bpop__relicpic" />`)}</span>` : null}
        <b>${t('藏品 +{relic}', { relic })}</b><span>${relicText}</span></div>` : null}
      <div class="bpop__members">
        ${members.map((mb) => {
          const si = siOf(mb);
          const name = si ? si.name : mb.name;
          const items = mb.granted && Array.isArray(mb.items) ? mb.items : null;
          const lit = memberLit(b, mb);
          return html`<button key=${mb.id} type="button" class=${cx('bpop__member', lit && 'is-on', mb.owned && !lit && 'is-owned', mb.granted && 'is-granted', si && 'is-standin')}
              onClick=${() => (si ? onMember?.(mb.id, items, si.standInFor) : mb.pick ? onMember?.(mb.id, items, null, mb.pick) : onMember?.(mb.id, items))}
              data-granted=${mb.granted ? '1' : null} data-standin=${si ? si.charId : null} data-diy=${mb.diy ? mb.rec?.charId || '1' : null}
              title=${`${name}${si ? t('（{note}）', { note: standInForText(mb.name) }) : ''}${mb.granted ? t('（变形同构体：视为本盟约成员）') : ''}${mb.onBoard ? t('（在场）') : mb.owned ? t('（整备区）') : ''}`}>
            <${UnitThumb} kind="chess" id=${mb.id} size="sm" dim=${!mb.owned} rec=${si || (mb.diy ? mb.rec : null)} title=${name} ownSkin=${!owner} skinsOf=${owner ? skins : null} plate=${!hudArt().cls} />
            <span key=${name} class="bpop__mname" ref=${fitMemberName}>${name}</span>
            ${mb.granted ? html`<span class="bpop__iso" aria-hidden="true">${t('同构')}</span>` : null}
          </button>`;
        })}
      </div>
    </section>
  </div>`;
}
