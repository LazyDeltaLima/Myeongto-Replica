// Bottom shop bar (research 06 §11.2 / D3): LEVEL card (upgrade price hex, 升级), 3–5 operator cards
// (tier chip, price hex with discount/markup colours, portrait, bonds — a bond the mode never activates struck through,
// 本局禁用 — class, frozen overlay, sold state,
// merge progress), the item card, the funds card with ✕ 收起; above it 剩余可放置角色, 冻结/解冻 and 刷新.
// Buying and upgrading take two taps (research 09 §5 / §6.5, official `EventOnFirstClick` → `EventOnConfirm` /
// `EventOnUpgrade`): the first tap selects a card — it lifts and enlarges, its detail opens and it shows 确认购买
// (无法购买 + the reason when it cannot be bought) — and a second tap on the same card buys it; the LEVEL card's first
// tap arms 确认升级 and the second upgrades (已满级 at level 6). A tap anywhere else, a shop change or the end of the
// editable phase disarms. A tap anywhere on a card is the card's tap — its 确认购买 strip included (it takes no
// pointer): there is no ⓘ corner (the official cards have none; user playtest #6 item 10 — on phones its invisible
// 44 px touch area covered the card's bottom-right quarter, half the strip, and a second tap there only re-opened the
// detail); a card that cannot be bought right now (the bar is not editable: ready, round start) opens its detail. The
// D / R / F keys stay one-press shortcuts. There is no drag-to-sell zone: selling is the 出售 +N button of a tapped
// unit's underframe (ui/underframe.js). After a promotion the operator cards are replaced by
// the 晋升奖励 cards (3 free operators, pick 1 — also two taps) until picked or put off (稍后 → rewardOverlay.js pill);
// a special refresh (凯瑟琳 定向投放's 3 items, 娜仁图亚, 寻呼模块, 信标, 松果) takes the same place under its own name, an
// item slot drawn as an item card (player report #6 after 0.1.0).
// A tap anywhere else also closes the detail a card opened, armed or not (maintainer report 2026-10-10).
// Every operator card shows the skill it will fight with — the player's 干员调配 loadout (m.private.loadout, DESIGN
// §16): the skill icon above the name, mint-framed with 已调配 in its title when it is not the default skill (and the
// module type of an elite card, with its official type icon when the local-client art has it). A chess the player does
// not own (0.2.0 补位, m.private.standIns) shows its stand-in — portrait, name, class and its backup skill, the one that
// fights — with the chess's bonds, tier and price and a small ice 「替补」 mark (the owner's recall of the official mode,
// 2026-10-06; the replaced operator's name is in the mark's title and on the detail card the first tap opens). A 自选
// piece (0.2.0, m.private.diy — a DIY slot the player filled, only ever in its own shop) shows the operator — name,
// portrait, class, the bonds of its factions, the pick's skill and module — with no badge (maintainer decision 2026-10-08:
// upstream 0def7bab's 「自选」 badge removed, docs/LOCAL-PATCH.md 「0.2.0 병합」).

import { useEffect, useRef, useState } from '../../vendor/hooks.module.js';
import { html, Icon, HexBadge, TierChip, Tooltip, MicroLabel, roman } from './components.js';
import { Img, BondGlyph, CoinGlyph, GIcon, RichText } from './gameComponents.js';
import { priceTone, completesMerge, mergeTarget, shopBlockReason, chessLoadout, offerHeader, bondOffTip, ownStandIn, standInLoadout, standInLabel, standInTip, standInForText, ownDiyRecord, diyGetter } from './gameLogic.js';
import { chessPortraitUrl, itemIconUrl, profIconUrl, uiUrl, skillIconUrl, skillRecordIconUrl, moduleTypeIconUrl } from '../assetUrls.js';
import { skinArt, skinPic } from './skins.js';
import { data } from '../data.js';
import { shopArt, shopFoldArt, shopLockArt, garrisonMarkUrl, ironLevelUp, cardTriple, ironRoll } from './shopArt.js'; // local patch: the official shop look (css/shop-art.css)
import { RollFx } from './shopRollFx.js';
import { ParticleHolder } from './prefab/particles.js';
import { useGroupPack } from './prefab/view.js';
import { hotkeyLabelOf } from './settings.js';
import { t } from '../../../shared/i18n.js';
import { onRefreshBusy } from './gameActions.js';
import { cx } from '../util.js';
import { reducedMotion } from './device.js';

/**
 * @typedef {{ id: string, price?: number, basePrice?: number, kind?: string, sold?: boolean, frozen?: boolean,
 *   [key: string]: unknown }} ShopSlot  a slot of m.private shop.slots or of a pick-one offer
 * @typedef {{ slots?: (ShopSlot | null)[], kinds?: string[], frozen?: boolean, level?: number, maxLevel?: number,
 *   upgradePrice?: number, freeRefreshes?: number, refreshes?: number, refreshBoost?: boolean, refreshPrice?: number,
 *   [key: string]: unknown }} ShopState  m.private.shop
 * @typedef {{ shop?: ShopState, funds?: number, deployCap?: number, deployCount?: number, loadout?: unknown, ops?: unknown,
 *   [key: string]: unknown }} ShopPriv  m.private, read for the bar
 * @typedef {{ slots: (ShopSlot | null)[], seq?: number, [key: string]: unknown }} RewardOffer  a pick-one offer
 * @typedef {(id: string, kind?: string, hint?: string | null) => void} OnDetail
 * @typedef {(kind: string, idx: number, slot: ShopSlot, detailKind: string, reason: string | null,
 *   buy: (idx: number) => void) => void} TapCard  the bar's two-tap handler of a card
 */

/**
 * The card's price: the official card (AutoChessBattleShopCardView) always renders its cost view
 * (AutoChessBattleShopCostView.Render(price, coins): the number and the enough / not-enough toggle, 공식 클라에서 확인) —
 * it has no free state, so a pick-one offer's card shows its price 0 in the same hexagon, coloured as a discount
 * (shopArt.js PRICE_COLOURS; docs/rules/ui.md 「상점 화면」).
 * @param {{ slot: ShopSlot, poor?: boolean }} props
 */
function PriceHex({ slot, poor = false }) {
  const tone = priceTone(slot);
  const price = Number(slot?.price) || 0;
  // like the original (img_bg_price_not_enough) the price turns grey while the funds don't cover it
  return html`<${HexBadge} value=${price} tone=${poor ? 'dark' : tone} size="md" class=${cx('scard__price', poor && 'is-poor')}
    title=${poor ? t('资金不足') : !Number.isFinite(Number(slot.basePrice)) ? t('价格') : tone === 'discount' ? t('折扣价（原价 {basePrice}）', { basePrice: slot.basePrice }) : tone === 'premium' ? t('加价（原价 {basePrice}）', { basePrice: slot.basePrice }) : t('价格')} />`;
}

/**
 * The official card's same-chess light condition (AutoChessBattleShopCardView: `_repeatedFxNode` = canComb && hasSame,
 * 공식 클라에서 확인): the player owns a chess of this very id (the data center counts the player's own chesses by
 * chessId — an elite is another id) on the board, in the hand or the temp area, an item also worn by an operator; and
 * the card can combine — every operator card, an item card when its upgradeNum is under 100.
 * @param {ShopPriv | null | undefined} priv @param {string} id @param {'chess' | 'item'} kind
 */
export function sameChessLit(priv, id, kind) {
  if (kind === 'item') {
    const n = Number(data.lookup('items', id)?.upgradeNum);
    if (!(Number.isFinite(n) && n < 100)) return false;
  }
  for (const area of ['board', 'hand', 'temp']) {
    const list = priv?.[area];
    if (!Array.isArray(list)) continue;
    for (const p of list) {
      if (!p || typeof p !== 'object') continue;
      if (p.id === id) return true;
      if (kind === 'item' && Array.isArray(p.items) && p.items.some((/** @type {unknown} */ it) => it === id || (it && typeof it === 'object' && /** @type {{ id?: unknown }} */ (it).id === id))) return true;
    }
  }
  return false;
}

/**
 * The theme card's same-chess light (shopArt.js cardTriple): its RawImage layers and its particles loop with compositor
 * properties only (transform, opacity); `still` (the theme's motion off, reduce-motion) holds one frame. `idx`, the card's
 * slot, moves the particles of a system without a fixed seed, as each official card's system draws its own random.
 * @param {{ fx: import('./shopArt.js').TripleFx, still?: boolean, idx?: number }} props
 */
function TripleFx({ fx, still = false, idx = 0 }) {
  const ref = useRef(/** @type {HTMLElement | null} */ (null));
  const frozen = still || reducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || frozen || typeof el.animate !== 'function') return undefined;
    // the RawImage layers come first; the particle holder after them runs its own slots (ParticleHolder)
    const runs = fx.layers.map((l, i) => /** @type {HTMLElement | undefined} */ (el.children[i]?.firstElementChild)?.animate(l.frames, { duration: fx.ms, iterations: Infinity }));
    return () => runs.forEach((a) => a?.cancel());
  }, [fx, frozen]);
  return html`<span class="scard__triple" ref=${ref} aria-hidden="true" style=${fx.style}>
    ${fx.layers.map((l) => html`<span class="scard__triple-layer" data-layer=${l.name} style=${l.style}><span class="scard__triple-sweep"
      style=${frozen ? `${l.inner};transform:${l.still.transform};opacity:${l.still.opacity}` : l.inner}></span></span>`)}
    ${fx.particles ? html`<${ParticleHolder} fx=${fx.particles} still=${frozen} phase=${(idx * 0.618034) % 1} className="scard__triple-fx" />` : null}
  </span>`;
}

/**
 * The default look's part extract (data/local-assets.json group): its shop effect nodes (ui/prefab/view.js useGroupPack) —
 * the 规程 default theme's (has-shop-theme), or 盟约's battle bundle's (has-shop-art alone).
 */
const DEFAULT_FX_GROUP = Object.freeze({ theme: 'themes/ac_n_initial', art: 'themes/autochessbattle' });
/**
 * The unfolded bar's height as an empty box at the screen's bottom edge (css/screens/game-shop.css .shopbar-top): the
 * prep camera measures it (ui/fieldHost.js hudBands), so it stays on the match screen while the bar is folded or absent.
 * @param {{ theme?: import('./prefab/view.js').Pack | null }} props the match's official UI theme, as the bar's
 */
export function ShopTop({ theme = null }) {
  return html`<div class=${cx('shopbar-top', shopArt(theme).cls)} aria-hidden="true"></div>`;
}

/**
 * The part extract a shop bar without a theme pack takes its effects from, by the default look's classes (shopArt(null).cls).
 * @param {string} cls @returns {string} the data/local-assets.json group, '' for none (upstream's CSS look)
 */
export function defaultFxGroup(cls) {
  return /(^|\s)has-shop-theme(\s|$)/.test(cls) ? DEFAULT_FX_GROUP.theme : /(^|\s)has-shop-art(\s|$)/.test(cls) ? DEFAULT_FX_GROUP.art : '';
}

/** Data lookups (a merge and its target, the loadout; shopBlockReason ignores them — a full hand refuses every purchase). */
const LOOKUPS = { getChess: (/** @type {string} */ id) => data.lookup('chess', id), getItem: (/** @type {string} */ id) => data.lookup('items', id) };

/**
 * Where a merge-completing buy sends the elite (DESIGN §20.11), null when the card completes no merge: a line of the
 * detail card the first tap opens. The card itself carries no merge chip — the official card prefab has none, the same
 * chess shows by the card's light alone (TripleFx; docs/rules/ui.md 「상점 화면」).
 * @param {ShopPriv | null | undefined} priv @param {string} chessId
 */
export function mergeHint(priv, chessId) {
  if (!completesMerge(priv, chessId, LOOKUPS.getChess)) return null;
  return mergeTarget(priv, chessId, LOOKUPS.getChess) ? t('精锐干员将出现在作战区原位置') : t('精锐干员将进入整备区');
}

/**
 * Whether a shop card shows its frost: its own slot's `frozen` (m.private shop.slots[i].frozen) — the 冻结 toggle copies onto
 * every unsold slot, and 梓兰's 猎头顾问 freezes ONE copied card with every active refresh while the toggle stays off
 * (GitHub #354: the bar drew only the toggle, so the frozen card showed no frost) — or the toggle itself (a frame without
 * per-slot flags). The 冻结 button and the bar's frame keep following the toggle alone.
 * @param {{ frozen?: boolean } | null | undefined} slot @param {boolean} [toggle]
 */
export const slotFrozen = (slot, toggle = false) => !!slot?.frozen || !!toggle;

/** The armed (first-tapped) card's confirm strip: 确认购买 / 确认选择, or 无法购买 + why. @param {{ reason?: string | null, free?: boolean }} props */
function ArmedTag({ reason, free }) {
  if (reason) return html`<span class="scard__confirm is-no" role="status"><b>${t('无法购买')}</b><small>${reason}</small></span>`;
  return html`<span class="scard__confirm" role="status"><b>${free ? t('确认选择') : t('确认购买')}</b><small>${t('再次点击')}</small></span>`;
}

/**
 * Operator card (shop and merge reward). `armed`: first tap done (second tap = `onBuy(idx)`).
 * @param {{ slot: ShopSlot, idx: number, priv: ShopPriv | null | undefined, frozen?: boolean, reason?: string | null,
 *   free?: boolean, armed?: boolean, onTap?: ((idx: number) => void) | null, onBuy: (idx: number) => void,
 *   onDetail: OnDetail, offBonds?: Set<string> | null, triple?: import('./shopArt.js').TripleFx | null, tripleStill?: boolean }} props
 *   triple: the theme's same-chess light (shown when sameChessLit), tripleStill: held still
 */
export function ChessCard({ slot, idx, priv, frozen = false, reason = null, free = false, armed = false, onTap = null, onBuy, onDetail, offBonds = null, triple = null, tripleStill = false }) {
  const c0 = data.lookup('chess', slot.id);
  // 0.2.0 自选编队: a DIY slot the player filled is its operator (shared/diy.js, the pick of m.private.diy)
  const diyData = { chess: data.get('chess'), backups: data.get('backups') };
  const dr = c0 ? ownDiyRecord(c0, priv, diyData) : null;
  // 0.2.0 补位: the player's not-owned chess shows its stand-in (art, name, class, its backup skill); the composed record
  // keeps the chess's identity — tier, bonds, price (a DIY slot is never droppable: one or the other)
  const si = c0 && !dr ? ownStandIn(c0, priv, data.get('backups')) : null;
  const c = dr || si || c0;
  const m = data.get('assets');
  // the operator in this browser's chosen skin (its portrait; ui/skins.js skinPic — the default one without the skin data)
  const sk = skinArt();
  const tier = c?.tier ?? 1;
  const hint = mergeHint(priv, slot.id);
  const willMerge = !!hint;
  const bonds = Array.isArray(c?.bonds) ? c.bonds : [];
  const disabled = !!reason;
  const lo = si ? standInLoadout(si, LOOKUPS.getChess, data.get('backups')) : c ? chessLoadout(c, priv?.loadout, dr ? diyGetter(LOOKUPS.getChess, priv, diyData) : LOOKUPS.getChess, { ops: priv?.ops ?? null, effects: data.get('effects') }) : null;
  const tap = () => { if (onTap) onTap(idx); else if (!disabled) onBuy(idx); else onDetail(slot.id, 'chess', hint); };
  const name = `${c?.name || t('干员')}${si ? t('（{note}）', { note: standInForText(c0.name) }) : ''}`;
  const mark = garrisonMarkUrl(c);
  const card = html`<button type="button" class=${cx('scard', `scard--t${tier}`, frozen && 'is-frozen', disabled && 'is-disabled', willMerge && 'is-merge', armed && 'is-armed', si && 'is-standin')} data-slot=${idx}
      onClick=${tap} onContextMenu=${(/** @type {Event} */ e) => { e.preventDefault(); onDetail(slot.id, 'chess', hint); }}
      aria-label=${`${t('{name}，价格 {price}', { name, price: slot.price })}${armed ? (disabled ? t('，无法购买') : t('，再次点击确认')) : ''}`} aria-pressed=${onTap ? String(!!armed) : undefined}>
    <span class="scard__bg" aria-hidden="true"></span>
    <span class="scard__water" aria-hidden="true" style=${mark ? { '--mark': `url("${mark}")` } /* a theme tints it (css/shop-art.css 乌萨斯齐心团) */ : undefined}>${mark ? html`<${Img} src=${mark} class="scard__mark" />` /* 特质 type icon, as the client */ : bonds[0] ? html`<${BondGlyph} bondId=${bonds[0]} />` : null}</span>
    <${Img} src=${(c && skinPic(c, 'portrait', sk, { own: true })) || chessPortraitUrl(m, c)} class="scard__art" />
    <span class="scard__top">
      <${TierChip} tier=${tier} size="md" />
      <${PriceHex} slot=${slot} poor=${reason === t('资金不足')} />
    </span>
    ${si ? html`<span class="scard__standin" data-standin=${si.charId} data-for=${c0.chessId} title=${standInTip(si, c0.name)}>${standInLabel(si)}</span>` : null}
    <span class="scard__body">
      ${lo?.skill ? html`<${SkillBadge} chess=${c} lo=${lo} standIn=${!!si} />` : null}
      <span class="scard__name">${c?.name || slot.id}</span>
      <span class="scard__bonds">
        ${bonds.slice(0, 3).map((/** @type {string} */ b) => {
          const name = data.lookup('bonds', b)?.name || b;
          const off = !!(offBonds && offBonds.has(b)); // a bond this mode never activates (gameLogic modeOffBonds)
          return html`<span key=${b} class=${cx('scard__bond', off && 'is-off')} title=${off ? bondOffTip(name) : undefined}><${BondGlyph} bondId=${b} /><span>${name}</span></span>`;
        })}
      </span>
      <span class="scard__class">
        <${Img} src=${profIconUrl(m, c?.profession)} class="scard__prof" />
        <span>${c?.subProfessionName || ''}</span>
      </span>
    </span>
    ${triple && sameChessLit(priv, slot.id, 'chess') ? html`<${TripleFx} fx=${triple} still=${tripleStill} idx=${idx} />` : null}
    ${frozen ? html`<span class="scard__ice" aria-hidden="true"><${Icon} name="snow" /></span>` : null}
    ${armed ? html`<${ArmedTag} reason=${reason} free=${free} />` : null}
  </button>`;
  return reason && reason !== t('已售出') && !armed ? html`<${Tooltip} text=${reason} block=${true} class="scard-wrap">${card}<//>` : card;
}

/**
 * The loadout's skill (icon; name + 已调配 in the tooltip) and an elite's module type, on an operator card.
 * @param {{ chess: unknown, lo: NonNullable<ReturnType<typeof chessLoadout>>, standIn?: boolean }} props
 */
function SkillBadge({ chess, lo, standIn = false }) {
  const m = data.get('assets');
  const custom = !lo.defaultSkill && !standIn;
  // a chosen skill without an icon in the manifest: its slot letter (S1–S3) instead of the blank skill sprite
  const src = custom ? skillRecordIconUrl(m, lo.skill, { empty: false }) : skillIconUrl(m, chess);
  const slot = Number.isInteger(lo.skill.index) ? `S${lo.skill.index + 1}` : null;
  const mod = lo.module && !lo.module.none ? lo.module : null;
  const tip = `${slot ? t('技能 {slot}：{name}', { slot, name: lo.skill.name || '' }) : t('技能：{name}', { name: lo.skill.name || '' })}${custom ? t('（已调配）') : ''}${mod ? t('，模组：{name}', { name: mod.name }) : lo.module?.none ? t('，未装备模组') : ''}`;
  return html`<span class=${cx('scard__skill', custom && 'is-custom')} title=${tip} aria-label=${tip} data-skill=${lo.skill.skillId || ''}>
    <${Img} src=${src} fallback=${slot ? html`<span class="scard__sglyph num">${slot}</span>` : html`<${GIcon} name="bolt" />`} />
    ${mod && mod.typeName ? html`<span class="scard__mod" data-type=${mod.typeName}><${Img} src=${moduleTypeIconUrl(data.get('local'), mod.typeName)} class="scard__modicon" />${mod.typeName}</span>` : null}
  </span>`;
}

/**
 * Item card (the bar's item slot): the same two taps as an operator card.
 * @param {{ slot: ShopSlot, idx: number, frozen?: boolean, reason?: string | null, free?: boolean, armed?: boolean,
 *   onTap?: ((idx: number) => void) | null, onBuy: (idx: number) => void, onDetail: OnDetail, priv?: ShopPriv | null,
 *   triple?: import('./shopArt.js').TripleFx | null, tripleStill?: boolean }} props  triple: as ChessCard's
 */
export function ItemCard({ slot, idx, frozen = false, reason = null, free = false, armed = false, onTap = null, onBuy, onDetail, priv = null, triple = null, tripleStill = false }) {
  const it = data.lookup('items', slot.id);
  const m = data.get('assets');
  const disabled = !!reason;
  const tap = () => { if (onTap) onTap(idx); else if (!disabled) onBuy(idx); else onDetail(slot.id, 'item'); };
  const card = html`<button type="button" class=${cx('scard', 'scard--item', frozen && 'is-frozen', disabled && 'is-disabled', armed && 'is-armed')} data-slot=${idx}
      onClick=${tap} onContextMenu=${(/** @type {Event} */ e) => { e.preventDefault(); onDetail(slot.id, 'item'); }}
      aria-label=${`${t('{name}，价格 {price}', { name: it?.name || t('装备'), price: slot.price })}${armed ? (disabled ? t('，无法购买') : t('，再次点击确认')) : ''}`}
      aria-pressed=${onTap ? String(!!armed) : undefined}>
    <span class="scard__bg" aria-hidden="true"></span>
    <span class="scard__top">
      <${TierChip} tier=${it?.tier ?? 1} size="md" />
      <${PriceHex} slot=${slot} poor=${reason === t('资金不足')} />
    </span>
    <span class="scard__itemart"><${Img} src=${itemIconUrl(m, it)} fallback=${html`<${GIcon} name="bolt" />`} /></span>
    <span class="scard__body">
      <span class="scard__name">${it?.name || slot.id}</span>
      <span class="scard__idesc"><${RichText} text=${it?.descRaw || it?.desc || ''} /></span>
    </span>
    ${triple && sameChessLit(priv, slot.id, 'item') ? html`<${TripleFx} fx=${triple} still=${tripleStill} idx=${idx} />` : null}
    ${frozen ? html`<span class="scard__ice" aria-hidden="true"><${Icon} name="snow" /></span>` : null}
    ${armed ? html`<${ArmedTag} reason=${reason} free=${free} />` : null}
  </button>`;
  return reason && reason !== t('已售出') && !armed ? html`<${Tooltip} text=${reason} block=${true} class="scard-wrap">${card}<//>` : card;
}

/** A slot a level-up just opened (empty until the next roll): the official empty card, no text. */
function EmptyCard({ item = false }) {
  return html`<div class=${cx('scard', 'scard--sold', 'scard--empty', item && 'scard--item')} aria-label=${t('空')}></div>`;
}

function SoldCard({ item = false }) {
  return html`<div class=${cx('scard', 'scard--sold', item && 'scard--item')} aria-label=${t('已售出')}>
    <span class="scard__soldtxt"><${MicroLabel}>SOLD OUT</${MicroLabel}><span>${item ? t('已购买') : t('已招募')}</span></span>
  </div>`;
}

/**
 * The level-up light over the upgrade box (shopArt.js ironLevelUp — the theme's or the default theme's): played once when the level rises after the
 * box's first render, as the official upgrade view does; hidden (nothing animating) the rest of the time.
 * @param {{ fx: import('./shopArt.js').LvFx, lv: number }} props
 */
function LevelUpFx({ fx, lv }) {
  const ref = useRef(/** @type {HTMLElement | null} */ (null));
  const seen = useRef(0);
  useEffect(() => {
    const was = seen.current;
    seen.current = lv;
    const el = ref.current;
    if (!el || !(was > 0 && lv > was) || reducedMotion() || typeof el.animate !== 'function') return undefined;
    el.hidden = false;
    const runs = [...el.children].map((c, i) => /** @type {HTMLElement} */ (c).animate(fx.layers[i]?.frames || [], { duration: fx.ms, fill: 'both' }));
    let alive = true;
    Promise.all(runs.map((a) => a.finished)).then(() => { if (alive) { el.hidden = true; runs.forEach((a) => a.cancel()); } }, () => {});
    return () => { alive = false; runs.forEach((a) => a.cancel()); el.hidden = true; };
  }, [lv, fx]);
  return html`<span class="lvcard__lvup" ref=${ref} hidden aria-hidden="true" style=${fx.style}>
    ${fx.layers.map((l) => html`<span class="lvcard__lvup-layer" data-layer=${l.name} style=${l.style}></span>`)}
  </span>`;
}

/** @param {{ shop: ShopState, reason: string | null, armed?: boolean, onTap: () => void, fx?: import('./shopArt.js').LvFx | null }} props */
function LevelCard({ shop, reason, armed = false, onTap, fx = null }) {
  const lv = shop?.level ?? 1;
  const max = lv >= (shop?.maxLevel ?? 6);
  const price = shop?.upgradePrice ?? 0;
  return html`<button type="button" class=${cx('lvcard', max && 'is-max', reason && 'is-disabled', armed && 'is-armed')} data-lv=${lv} onClick=${() => !reason && onTap()}
      title=${reason || (armed ? t('再次点击确认升级（{price} 资金）', { price }) : t('升级调度中心（{price} 资金，{key}）', { price, key: hotkeyLabelOf('levelUp') }))} aria-disabled=${reason ? 'true' : 'false'}
      aria-pressed=${String(!!armed)}>
    ${!max ? html`<${HexBadge} value=${price} tone=${reason && reason !== t('调度中心已达最高等级') ? 'dark' : 'gold'} size="md" class="lvcard__price" />` : null}
    <span class="lvcard__frame">
      <span class="lvcard__micro">LEVEL</span>
      <b class="lvcard__num num">${roman(lv) || lv}</b>
    </span>
    <span class="lvcard__label">${max ? t('已满级') : armed ? t('确认升级') : t('升级')}</span>
    <kbd class="lvcard__key">${hotkeyLabelOf('levelUp')}</kbd>
    ${fx ? html`<${LevelUpFx} fx=${fx} lv=${lv} />` : null}
  </button>`;
}

/**
 * Key of an armed shop card: kind + slot index + the id it showed (a reroll / sale changes it ⇒ disarm).
 * @param {string} kind @param {number} idx @param {{ id?: string } | null | undefined} slot
 */
export const armKey = (kind, idx, slot) => `${kind}:${idx}:${slot?.id ?? ''}`;

/**
 * The slot an armed key names (`c` / `i` shop slots, `r` reward slots), or null (a level card, nothing armed, a stale key).
 * @param {string|null} key
 * @param {(ShopSlot | null)[]} slots the shop's slots
 * @param {(ShopSlot | null)[] | null} rewardSlots the shown reward offer's slots
 */
export function armedSlotOf(key, slots, rewardSlots = null) {
  const m = typeof key === 'string' ? /^([cir]):(\d+):(.*)$/.exec(key) : null;
  if (!m) return null;
  const list = m[1] === 'r' ? rewardSlots : slots;
  const s = Array.isArray(list) ? list[Number(m[2])] : null;
  return s && !s.sold && s.id === m[3] ? s : null;
}

/** The taps that leave the bar's armed card and the detail it opened alone: the cards, the detail panel, a dialog. */
const SHOP_TAP_KEEP = '.scard, .lvcard, .dpanel, .modal';

/**
 * Two-tap state of the bar (first tap arms, second confirms). Disarms on a tap outside the shop / detail panel, on
 * Escape, when the armed card changes or disappears, and when the bar stops being editable.
 * @param {{ editable: boolean, keys: Set<string> }} o the keys that are currently valid
 * @returns {[string | null, (key: string | null) => void]}
 */
export function useTwoTap({ editable, keys }) {
  const [armed, setArmed] = useState(/** @type {string | null} */ (null));
  const valid = armed == null || (editable && keys.has(armed));
  useEffect(() => { if (!valid) setArmed(null); }, [valid]);
  useEffect(() => {
    if (armed == null) return undefined;
    const onDown = (/** @type {Event} */ e) => {
      const t = /** @type {Element | null} */ (e.target);
      if (t && t.closest && t.closest(SHOP_TAP_KEEP)) return;
      setArmed(null);
    };
    const onKey = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') setArmed(null); };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('pointerdown', onDown, true); window.removeEventListener('keydown', onKey); };
  }, [armed]);
  return [valid ? armed : null, setArmed];
}

/**
 * A free pick-one offer in place of the bar's operator cards (pick 1 — g.reward idx — or put it off: 稍后选择 → the
 * normal shop + a reminder pill): the promotion reward (research 00 §3: 3 free operators of tier min(level+1, 6)) and
 * the special refreshes of strategies, items and 特质 — e.g. 凯瑟琳 【定向投放】 "在调度中心刷新随机3件装备，可以选择并获得
 * 其中1件". Each slot is drawn by its kind: an item slot is an item card (icon, name, tier, description, FREE) — player
 * report #6 after 0.1.0, the items used to be drawn as nameless operator cards — and the header names the offer
 * (gameLogic.offerHeader: 晋升奖励 / the strategy's effect name …; "之后还有 N 项" while more offers wait behind it).
 * `rolled`: a new offer just took the row — the client's card_whole_refresh_special plays over its cards (ShopBar);
 * `stars`: the theme's own stars of that clip (shopArt.js ironRoll), `starsStill`: the theme's motion is off.
 * `triple` / `tripleStill`: the same-chess light, as on the normal cards — an offer's goods are the same shop cards (the
 * official special goods, AutoChessBattleShopCardViewModel.UpdateGoods for every goods), so an offered operator or item
 * the player already owns lights the same way (docs/rules/ui.md 「상점 화면」 같은 기물 빛).
 * @param {{ offer: RewardOffer, priv: ShopPriv | null | undefined, editable: boolean, onPick: (idx: number) => void,
 *   onDetail: OnDetail, onLater?: () => void, armed: string | null, onTap: TapCard, offBonds?: Set<string> | null,
 *   rolled?: boolean, stars?: import('./shopArt.js').RollStars | null, starsStill?: boolean,
 *   triple?: import('./shopArt.js').TripleFx | null, tripleStill?: boolean }} props
 */
export function RewardCards({ offer, priv, editable, onPick, onDetail, onLater, armed, onTap, offBonds = null, rolled = false, stars = null, starsStill = false,
  triple = null, tripleStill = false }) {
  const head = offerHeader(offer);
  return html`<div class=${cx('shopbar__reward', head.items && 'is-items')} role="group" aria-label=${head.title}>
    <div class="rwtag">
      <${Icon} name=${head.icon} class="rwtag__icon" />
      <b class="rwtag__title">${head.title}</b>
      <span class="rwtag__micro">${head.micro}</span>
      <span class="rwtag__sub">${head.sub}</span>
      ${head.more ? html`<span class="rwtag__sub rwtag__more">${head.more}</span>` : null}
      <button type="button" class="rwtag__later" onClick=${onLater} title=${t('稍后选择（回合结束后消失）')}><${Icon} name="minus" />${t('稍后')}</button>
    </div>
    <div key=${`rwroll${Number(offer.seq) || 0}`} class=${cx('shopbar__rwcards', rolled && 'is-rolled is-special')}>
      ${offer.slots.map((s, i) => {
        if (!s || s.sold) return html`<div key=${`rw${i}`} class=${cx('scard', 'scard--sold', s && s.kind === 'item' && 'scard--item')}><span class="scard__soldtxt"><span>${t('已选择')}</span></span></div>`;
        const kind = s.kind === 'item' ? 'item' : 'chess';
        const reason = shopBlockReason('reward', { priv, editable, slot: s, ...LOOKUPS });
        const props = { slot: { ...s, price: 0 }, idx: i, free: true, reason, armed: armed === armKey('r', i, s), onBuy: onPick, onDetail, priv, triple, tripleStill,
          onTap: (/** @type {number} */ idx) => onTap('r', idx, s, kind, reason, onPick) };
        return kind === 'item' ? html`<${ItemCard} key=${`rw${i}:${s.id}`} ...${props} />` : html`<${ChessCard} key=${`rw${i}:${s.id}`} offBonds=${offBonds} ...${props} />`;
      })}
      ${rolled ? html`<${RollFx} key="rollfx" stars=${stars} still=${starsStill} />` : null}
    </div>
  </div>`;
}

const ROLL_MS = 400; // card_item_refresh lasts 0.233 s (game-shop.css shop-card-rise)
const SPECIAL_ROLL_MS = 1400; // card_whole_refresh_special's particle_ctrl stays on to 80/60 s (shopRollFx.js)

/**
 * The bar.
 * `canExpand` false: the folded tab has no 展开商店 button (a piece is selected or held, the official game shows none).
 * `locked`: the shop is shut (gameLogic shopShut) — folded, with the prefab's locked panel, and a press is `onLocked`.
 * @param {{ priv: ShopPriv | null | undefined, editable: boolean, collapsed: boolean, canExpand?: boolean, locked?: boolean, onLocked?: () => void,
 *   onCollapse: (c: boolean) => void, onBuy: (i: number) => void, onLevel: () => void, onRefresh: () => void,
 *   onFreeze: () => void, onDetail: OnDetail, onDetailClose?: () => void, onRefuse?: (reason: string) => void,
 *   barRef: unknown, reward?: RewardOffer | null, onReward: (idx: number) => void, onRewardLater?: () => void,
 *   onArm?: ((slot: { kind: string, id: string } | null) => void) | null,
 *   offBonds?: Set<string>|null, theme?: import('./prefab/view.js').Pack | null, themeStill?: boolean }} props — offBonds:
 *   the bonds this mode never activates (gameLogic modeOffBonds), struck through on the operator cards; theme: the match's
 *   official UI theme (乌萨斯齐心团), whose shop sprites shopArt hands to css/shop-art.css; themeStill: that theme's motion
 *   is off (设置「主题动画」), so its level-up light does not play
 */
export function ShopBar({ priv, editable, collapsed, canExpand = true, locked = false, onLocked, onCollapse, onBuy, onLevel, onRefresh, onFreeze, onDetail, onDetailClose, onRefuse, barRef,
  reward = null, onReward, onRewardLater, onArm = null, offBonds = null, theme = null, themeStill = false }) {
  const shop = /** @type {ShopState} */ (priv?.shop || {});
  const slots = Array.isArray(shop.slots) ? shop.slots : [];
  // the slots in the server's display order (player/economy.js rollShop: the item on the left after a roll; a level-up's
  // new slots open empty on the left) — `shop.kinds` names the kind of an empty one
  const kinds = Array.isArray(shop.kinds) ? shop.kinds : [];
  const ordered = slots.map((s, i) => ({ s, i, kind: s ? (s.kind === 'item' ? 'item' : 'chess') : kinds[i] === 'item' ? 'item' : 'chess' }));
  const hasItemSlot = ordered.some((o) => o.kind === 'item');
  const frozen = !!shop.frozen;
  const funds = Number(priv?.funds) || 0;
  const remaining = Math.max(0, (priv?.deployCap ?? 8) - (priv?.deployCount ?? 0));
  const lvReason = shopBlockReason('levelUp', { priv, editable });
  const refReason = shopBlockReason('refresh', { priv, editable });
  // a 刷新 still waiting for its reply dims the button (upstream #501; the single-flight is ui/gameActions.js onRefreshBusy)
  const [refreshBusy, setRefreshBusy] = useState(false);
  useEffect(() => onRefreshBusy(setRefreshBusy), []);
  const frzReason = editable ? null : shopBlockReason('freeze', { priv, editable });
  const free = Number(shop.freeRefreshes) || 0;
  const showReward = !!(reward && Array.isArray(reward.slots) && reward.slots.length);

  // A completed upgrade changes the level, so its confirmation cannot carry into the next upgrade.
  const levelKey = `lv:${shop.level ?? 1}`;
  // two-tap: the keys that may stay armed right now
  /** @type {Set<string>} */
  const keys = new Set();
  if (!collapsed) {
    if (!lvReason) keys.add(levelKey);
    slots.forEach((s, i) => { if (s && !s.sold) keys.add(armKey(s.kind === 'item' ? 'i' : 'c', i, s)); });
    if (showReward) reward.slots.forEach((s, i) => { if (s && !s.sold) keys.add(armKey('r', i, s)); });
  }
  const [armed, setArmed] = useTwoTap({ editable, keys });
  // the detail a card opened (its first tap, a right click, a card of a bar that is not editable — no arming there)
  // closes on a tap anywhere else, as the armed card disarms (maintainer report 2026-10-10: it stayed open); a bond
  // popup opened from the detail keeps it
  const [shown, setShown] = useState(false);
  const closeRef = useRef(onDetailClose);
  closeRef.current = onDetailClose;
  useEffect(() => {
    if (!shown) return undefined;
    const onDown = (/** @type {Event} */ e) => {
      const t = /** @type {Element | null} */ (e.target);
      if (t && t.closest && t.closest(`${SHOP_TAP_KEEP}, .bpop`)) return;
      setShown(false);
      closeRef.current?.();
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [shown]);
  /** @type {OnDetail} */
  const showDetail = (id, kind, hint) => { setShown(true); onDetail(id, kind, hint); };
  // the armed card's slot (game.js lights the tile a merge's elite will take — gameLogic.mergeTarget); kept before the
  // collapsed tab's early return (hook order)
  const armedSlot = armedSlotOf(armed, slots, showReward ? reward.slots : null);
  const armedSig = armedSlot ? `${armedSlot.kind}:${armedSlot.id}` : '';
  useEffect(() => { onArm?.(armedSlot ? { kind: armedSlot.kind === 'item' ? 'item' : 'chess', id: armedSlot.id } : null); }, [armedSig]);
  useEffect(() => () => onArm?.(null), []);
  // The shop row's refresh clips (the client's AutoChessBattleShopMainView._RenderUnfoldView: when the
  // server's refreshSeq changes, every card plays card_item_refresh at once and the row plays card_whole_refresh_special
  // if the goods are special — isSpecialGoods COMB / BUFF —, else _normal). 刷新 (button and R key alike, the server's
  // refresh count; a strategy's 「特殊刷新」 too — its goods are normal ones): every card rises from below and the row fades
  // in (game-shop.css .shopbar__cards.is-rolled). A new pick-one offer taking the row (晋升奖励 = COMB, a strategy's /
  // item's offer = BUFF; shop.rewardOffer.seq — server/match/player/acquire.js) plays the special clip: the same plus the orange
  // sweep and stars (shopRollFx.js) — once per offer, not again when it is reopened after 稍后. A round start's reroll and
  // the bar's first draw do not play either (whether the official server moves refreshSeq there is server logic, not
  // in the client). The class stays for the clip's length only, so a later remount of the row does not replay it.
  const rolls = Number(shop.refreshes) || 0;
  const roll = useRef(/** @type {{ n: number, until: number } | null} */ (null));
  if (!roll.current) roll.current = { n: rolls, until: 0 };
  else if (roll.current.n !== rolls) roll.current = { n: rolls, until: rolls > roll.current.n ? performance.now() + ROLL_MS : 0 };
  const rolled = performance.now() < roll.current.until;
  const offerSeq = showReward ? Number(reward.seq) || 0 : null;
  const offerRoll = useRef(/** @type {{ seq: number, until: number } | null} */ (null));
  if (!offerRoll.current) offerRoll.current = { seq: offerSeq ?? 0, until: 0 };
  else if (offerSeq != null && offerSeq > offerRoll.current.seq) offerRoll.current = { seq: offerSeq, until: performance.now() + SPECIAL_ROLL_MS };
  const offerRolled = showReward && performance.now() < offerRoll.current.until;
  /** First tap arms + opens the detail; the second buys (or says why it can't). @type {TapCard} */
  const tapCard = (kind, idx, slot, detailKind, reason, buy) => {
    const key = armKey(kind, idx, slot);
    if (armed !== key) { setArmed(key); showDetail(slot.id, detailKind, detailKind === 'chess' ? mergeHint(priv, slot.id) : null); return; }
    if (reason) { onRefuse?.(reason); return; }
    setArmed(null);
    setShown(false);
    onDetailClose?.();
    buy(idx);
  };
  const tapLevel = () => {
    if (armed !== levelKey) { setArmed(levelKey); return; }
    setArmed(null);
    onLevel();
  };

  // the default look's shop effects without a theme — 规程's (has-shop-theme: themes/ac_n_initial) or 盟约's (has-shop-art
  // alone: themes/autochessbattle), the parts tools/local-extract/autochess_themes.py PARTS reads; a hook, so before the
  // folded tab returns
  const defaultFx = useGroupPack(data.get('local')?.groups, theme ? '' : defaultFxGroup(shopArt(null).cls));

  const remain = html`${t('剩余可放置角色：')}<b class=${cx('num', remaining === 0 && 't-orange')}>${remaining}</b>`;
  if (collapsed) {
    const fold = shopFoldArt(theme); // the official folded panel (css/shop-art.css 「the folded shop」), else upstream's CSS tab
    const lock = locked && fold ? shopLockArt(fold.cls.includes('has-shop-iron') ? theme : defaultFx) : null;
    const name = t('展开商店');
    const face = !fold ? html`<${Icon} name="chevronLeft" />${name}` : fold.theme ? html`<span class="shopbar-tab__text">${name}</span>` : funds > 0 ? html`<i class="shopbar-tab__bubble"></i>` : null;
    return html`<div class=${cx('shopbar-tab', fold?.cls, locked && 'is-shut', lock && 'has-lock-art')} style=${lock ? `${fold?.style};${lock}` : fold?.style} ref=${barRef}>
      ${fold ? html`<span class="shopbar-tab__remain">${remain}</span><div class="shopbar-tab__level" data-lv=${shop.level ?? 1}><b class="num">${shop.level ?? 1}</b></div>` : null}
      <div class="shopbar-tab__funds">${fold ? null : html`<${CoinGlyph} />`}<b class="num">${funds}</b></div>
      ${locked ? html`<button type="button" class="shopbar-tab__btn" title=${t('当前无法使用调度中心')} aria-label=${name} aria-disabled="true" onClick=${() => onLocked?.()}>${face}</button>`
        : canExpand ? html`<button type="button" class="shopbar-tab__btn" title=${t('展开商店（{key}）', { key: hotkeyLabelOf('shop') })} aria-label=${name} aria-keyshortcuts=${hotkeyLabelOf('shop')} onClick=${() => onCollapse(false)}>${face}</button>` : null}
    </div>`;
  }

  const art = shopArt(theme); // the official sprites (shopArt.js, css/shop-art.css)
  // the level-up light (shopArt.js ironLevelUp): the theme's, only when its sprites dress the bar and its motion is on,
  // or the default theme's part (reduce-motion alone stops it, LevelUpFx)
  const lvFx = theme && !themeStill && art.cls.includes('has-shop-iron') ? ironLevelUp(theme) : !theme && defaultFx ? ironLevelUp(defaultFx) : null; // cached per pack
  // the card's same-chess light (shopArt.js cardTriple) — the theme's, or the default theme's part: a state of the card,
  // so it stays (still) with the motion off
  const triple = theme && art.cls.includes('has-shop-iron') ? cardTriple(theme) : !theme && defaultFx ? cardTriple(defaultFx) : null; // cached per pack
  // the theme's own stars of the special refresh (shopArt.js ironRoll)
  const rollStars = theme && art.cls.includes('has-shop-iron') ? ironRoll(theme) : null; // cached per pack
  const hk = { refresh: hotkeyLabelOf('refresh'), freeze: hotkeyLabelOf('freeze') }; // the player's keys (设置 → 快捷键)
  return html`<section class=${cx('shopbar', frozen && 'is-frozen', !editable && 'is-locked', showReward && 'has-reward', armed && 'has-armed', art.cls)} style=${art.style} ref=${barRef} aria-label=${t('调度中心')}>
    <div class="shopbar__tools">
      <span class="shopbar__remain">${remain}</span>
      <button type="button" class=${cx('toolbtn', 'toolbtn--ice', frozen && 'is-on')} disabled=${!!frzReason} onClick=${onFreeze}
        title=${frzReason || (frozen ? t('解冻商店（{key}）', { key: hk.freeze }) : t('冻结商店（下回合保留，{key}）', { key: hk.freeze }))}>
        <${Img} src=${uiUrl(data.get('assets'), frozen ? 'shopPanel/frozen_icon2' : 'shopPanel/frozen_icon')} class="toolbtn__img" fallback=${html`<${Icon} name="snow" />`} />
        <span>${frozen ? t('解冻') : t('冻结')}</span><kbd>${hk.freeze}</kbd>
      </button>
      <button type="button" class=${cx('toolbtn', 'toolbtn--amber', shop.refreshBoost && !refReason && 'is-boost')} disabled=${!!refReason || refreshBusy} onClick=${onRefresh} title=${refReason || (refreshBusy ? t('正在刷新…') : t('刷新商店（{key}）', { key: hk.refresh }))}>
        <${Img} src=${uiUrl(data.get('assets'), 'shopPanel/refresh_icon')} class="toolbtn__img" fallback=${html`<${Icon} name="refresh" />`} />
        <span>${t('刷新')}</span>
        ${free > 0 ? html`<span class="toolbtn__free">${t('免费 ×{free}', { free })}</span>` : html`<${HexBadge} value=${shop.refreshPrice ?? 1} tone=${refReason || refreshBusy ? 'dark' : 'gold'} size="sm" />`}
        <kbd>${hk.refresh}</kbd>
      </button>
    </div>
    <div class="shopbar__row">
      <${LevelCard} shop=${shop} reason=${lvReason} armed=${armed === levelKey} onTap=${tapLevel} fx=${lvFx} />
      ${showReward ? html`<${RewardCards} offer=${reward} priv=${priv} editable=${editable} onPick=${onReward} onDetail=${showDetail} onLater=${onRewardLater}
          armed=${armed} onTap=${tapCard} offBonds=${offBonds} rolled=${offerRolled} stars=${rollStars} starsStill=${themeStill}
          triple=${triple} tripleStill=${!!theme && themeStill} />`
        : html`<div key=${`roll${rolls}`} class=${cx('shopbar__cards', rolled && 'is-rolled')}>
        ${hasItemSlot ? null : html`<${SoldCard} key="noitem" item=${true} />`}
        ${ordered.map(({ s, i, kind }) => {
          if (kind === 'item') {
            if (!s) return html`<${EmptyCard} key=${`ie${i}`} item=${true} />`;
            if (s.sold) return html`<${SoldCard} key=${`is${i}`} item=${true} />`;
            const reason = shopBlockReason('buy', { priv, editable, slot: s, ...LOOKUPS });
            return html`<${ItemCard} key=${`i${i}:${s.id}`} slot=${s} idx=${i} frozen=${slotFrozen(s, frozen)} onBuy=${onBuy} onDetail=${showDetail} reason=${reason}
              priv=${priv} triple=${triple} tripleStill=${!!theme && themeStill}
              armed=${armed === armKey('i', i, s)} onTap=${editable ? (/** @type {number} */ idx) => tapCard('i', idx, s, 'item', reason, onBuy) : null} />`;
          }
          if (!s) return html`<${EmptyCard} key=${`e${i}`} />`;
          if (s.sold) return html`<${SoldCard} key=${`s${i}`} />`;
          const reason = shopBlockReason('buy', { priv, editable, slot: s, ...LOOKUPS });
          return html`<${ChessCard} key=${`c${i}:${s.id}`} slot=${s} idx=${i} priv=${priv} frozen=${slotFrozen(s, frozen)} onBuy=${onBuy} onDetail=${showDetail} offBonds=${offBonds}
              triple=${triple} tripleStill=${!!theme && themeStill}
              reason=${reason} armed=${armed === armKey('c', i, s)} onTap=${editable ? (/** @type {number} */ idx) => tapCard('c', idx, s, 'chess', reason, onBuy) : null} />`;
        })}
      </div>`}
      <div class="funds">
        <div class="funds__hex">
          <${CoinGlyph} class="funds__coin" />
          <b class="funds__num num">${funds}</b>
        </div>
        <span class="funds__label">${t('目前资金')}</span>
        <button type="button" class="funds__collapse" title=${t('收起（{key}）', { key: hotkeyLabelOf('shop') })} aria-keyshortcuts=${hotkeyLabelOf('shop')} onClick=${() => onCollapse(true)}><${Icon} name="close" />${t('收起')}</button>
      </div>
    </div>
  </section>`;
}
