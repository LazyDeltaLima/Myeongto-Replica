// 机变 draft overlay (research 06 §4.4 / §11.5): family title | description, "倒计时结束后仍未选定将自动分配",
// whose turn ("当前轮到你决策" / "{name} 正在决策…") with countdown, pick order with ✓ / ⌛ / … / door,
// and a 3×2 grid (solo: 3 cards) of cards in the official layout (the official 悬赏 / 机密商店 / 战术 screenshots): a
// framed icon at the top-left with the bold name beside it (tags under the name), the effect text across the card under
// both, left-aligned; the tier chip on the icon's corner and the taker's round avatar alone at the top-right (their
// name is its tooltip and part of the card's accessible name; a taken card's name wraps before it). The effect text
// is the official rich text of the item / effect (items.json / effects.json `descRaw` — the detail card's text — while it
// says what the server card's plain `desc` says: cardText), whole, in the card's scroll view (CardScroll), and it fits the card on phones too (user
// playtest #6 item 6: at 756×366 it used to sit below a large centred icon, clipped away). Picking takes two taps, like
// buying in the shop (user playtest #4 item 2 — extra enemies, items and tactics were picked by a slip of the finger;
// research 09 §5 EventOnFirstClick → EventOnConfirm): the first tap on an available card selects it (it lifts with a
// gold frame and a 确认选择 · 再次点击 strip; the header shows 确认选择), a second tap on the same card — or 确认选择 —
// sends g.choice; a tap on another card moves the selection, a tap elsewhere or Esc drops it. Cards are buttons (Tab /
// Enter work the same way). While the pick is in flight the card shows a "选择中" strip with a sweeping bar (never a
// spinner over its text — user playtest #3 item 9), dropped as soon as the pick shows in m.public (spBusy itself resets
// when the request settles, ≤ 8 s, or the phase moves on). Untimed drafts (solo, a single-human match: sp.untimed) show
// no countdown and say so.
// The 8-player mode (maintainer decisions 2026-10-16, 2026-10-19): 12 cards in a 4×3 grid (spov__grid--12, a smaller unit
// in the official look) and the eight-name pick order wrapping (spov__order is-8) [추정: the official draft has 6 cards].
// 收起 (maintainer decision 2026-11-15, the official 机密商店 has it — upstream 7a9d225f / d4dd2318; the look is ours, the
// mockup the maintainer picked): a button just right of the cards folds the overlay away so the board shows; a 展开 button
// at the screen's right edge (ChoicePill: the family's name, glowing while it is the viewer's turn) opens it again, and
// a new draft opens unfolded. The folded look is ours: the official one is in the CN panel's prefab (docs/rules/ui.md 「임기응변 창 접기·펼치기」).
// The 临界 picks (maintainer decisions 2026-12-24, docs/rules/ui.md 「임계 고르기 화면」): the same screen for the enemy card and the relic
// after it, with a row of the two steps over the cards, the grade as colour and bars (ui/ascensionPicks.js), and what the
// end of the step's own time does at the top right. Both done and a teammate still choosing (maintainer decision
// 2026-12-28): the screen stays (PicksDoneOverlay) with the two cards taken and a row of where every player is. Under the relics
// the 重新抽取 button (RerollButton) draws the three again, once a match and on its second tap (maintainer decision 2026-12-31).

import { useEffect, useRef, useState } from '../../vendor/hooks.module.js';
import { html, Icon, TierChip, Countdown, MicroLabel, Button, useScrollEdges } from './components.js';
import { Img, RichText, PlayerAvatar, GIcon, itemSkillIconUrl } from './gameComponents.js';
import { itemIconUrl, enemyIconUrl, uiUrl, bandIconUrl } from '../assetUrls.js';
import { bandSkillText } from './bandSkill.js';
import { richTextPlain } from './richText.js';
import { ascensionStep, sortedPlayers } from './gameLogic.js';
import { GradeMark, PickArt, enemyCardRounds, enemyCardText, relicText } from './ascensionPicks.js';
import { ASCENSION_RELIC_REROLLS, enemyCard } from '../../../shared/ascensionCards.js';
import { ascensionRelic } from '../../../shared/ascensionRelics.js';
import { data, localAsset } from '../data.js';
import { phaseArt, useTurnFlash, YourTurn } from './phaseArt.js'; // local patch: the official look (css/phase-art.css)
import { t, tName } from '../../../shared/i18n.js';
import { playerName } from '../../../shared/botNames.js';
import { sentText } from './lang.js';
import { fillShowTag, itemShowValue } from '../../../shared/showTag.js';
import { RegDeadlineCountdown, packHud } from './prefab/hud.js';
import { RegYourTurn, packBanners } from './prefab/banners.js';
import { cx } from '../util.js';
/** @typedef {import('./prefab/view.js').Pack} Pack */

/** @import { Pub } from './gameLogic/shared.js' */
/**
 * @typedef {{ idx: number, takenBy: string | null, soldOut?: boolean, kind?: string, effectId?: string, itemId?: string,
 *   id?: string, name?: string, desc?: string, descRaw?: string, tier?: number, team?: boolean, enemyKey?: string,
 *   tacticKind?: string, coin?: number, bandId?: string, bandName?: string, stage?: number, stageCount?: number,
 *   cost?: number, [key: string]: unknown }} SpCard  a normalised card (gameLogic normalizeSp)
 * @typedef {{ sourceItemId?: string | null, ownBandId?: string | null, currentBandId?: string | null,
 *   currentStage?: number | null }} SpCommand  a 更换指令 choice's 指令 (gameLogic normalizePersonalChoice)
 * @typedef {{ family: string | null, name: string | null, desc: string | null, untimed: boolean, cards: SpCard[],
 *   order: string[], turnPid: string | null, pickOf: Map<string, number>, command?: SpCommand,
 *   taken?: string | null, rerolls?: number | null, [key: string]: unknown }} SpView  normalizeSp(...) / normalizePersonalChoice(...)
 * @typedef {{ kind: string, name: string, desc: string, tier: number | null, icon: string | null, skillIcon?: boolean,
 *   team: boolean, coin: number | null, bandName?: string, stage?: { n: number, of: number } | null, cost?: number | null,
 *   pickId?: string, grade?: number, rounds?: string | null, sub?: string | null }} SpCardView
 *   a card's display fields (`skillIcon`: an item card's icon is its skill icon, the plate drawn in); a 临界 pick: `pickId` its record's id, `grade`, the card's `rounds`,
 *   `sub` a second text under the effect (the enemy of a 来袭 card, a relic's co-op rule)
 */

/** @param {unknown} t */
const bare = (t) => String(t || '').replace(/\s+/g, '');

/**
 * A card's effect text: the card's own rich text, else the data's rich text (highlighted numbers, 下场作战, set bonuses,
 * line breaks — the detail card's text) while it says what the server's plain `desc` says, else that plain text (a
 * server-side wording the data does not have wins). The server's texts are Chinese: `rawRich` is the record's Chinese
 * rich text they are compared with, `rich` the same record in the current language (the two are one text in Chinese).
 * @param {{ descRaw?: string, desc?: string }} card @param {string} rich items.json / effects.json descRaw
 * @param {string} [rawRich] its Chinese text (data.lookupRaw)
 */
export function cardText(card, rich, rawRich = rich) {
  if (card.descRaw) return rich && card.descRaw === rawRich ? rich : card.descRaw;
  if (rich && (!card.desc || bare(richTextPlain(rawRich || rich)) === bare(card.desc))) return rich;
  return card.desc || rich || '';
}

/**
 * Resolve an sp card to display fields.
 * @param {SpCard} card normalised card ({ idx, takenBy, effectId?, itemId?, id?, name?, desc?, descRaw?, tier?, team?, enemyKey? })
 * @param {string|null} family 'bounty'|'supply'|'shop'|'tactic'|'command'|'enemyCard'|'relic'
 * @param {{ solo?: boolean }} [o]
 * @returns {SpCardView}
 */
export function resolveSpCard(card, family, { solo = false } = {}) {
  if (family === 'enemyCard' || family === 'relic') return resolveAscensionCard(card, family, solo);
  if (card.kind === 'bandSkill' || family === 'command') return resolveCommandCard(card);
  const choices = data.get('choices');
  const byEffect = (/** @type {unknown} */ list, /** @type {string | null | undefined} */ id) => (Array.isArray(list) && id ? list.find((x) => x && x.effectId === id) : null);
  const effectId = card.effectId || (!card.itemId && typeof card.id === 'string' && data.lookup('effects', card.id) ? card.id : null);
  const eff = effectId ? data.lookup('effects', effectId) : null;
  const itemId = card.itemId || (!effectId && typeof card.id === 'string' && data.lookup('items', card.id) ? card.id : null);
  const item = itemId ? data.lookup('items', itemId) : null;
  const rawRich = (itemId && data.lookupRaw('items', itemId)?.descRaw) || (effectId && data.lookupRaw('effects', effectId)?.descRaw) || '';
  const bounty = byEffect(choices?.cards?.bounty, effectId);
  const tactic = byEffect(choices?.cards?.tactic, effectId);
  const m = data.get('assets');
  const kind = card.kind === 'item' || item ? 'item' : card.kind === 'bounty' || bounty || family === 'bounty' ? 'bounty' : 'tactic';
  const enemyKey = card.enemyKey || bounty?.enemyKey || eff?.params?.enemy_id || null;
  const team = card.team ?? tactic?.team ?? (eff?.decoIconId === 'icon_team_buff');
  // the official card (AutoChessBattleEffectChooseDraftItemView, 공식 클라에서 확인): an item draws its trap's skill icon
  // (_RenderEquipItem — the plate and frame drawn in; itemIconUrl only where the server has no skill icons), a bounty its
  // enemy (_RenderEnemyItem), a 机变 card its effect's effectDecoIconId from the buff icons (_RenderBuffItem)
  const skillIcon = item ? itemSkillIconUrl(m, item) : null;
  let icon = null;
  if (item) icon = skillIcon || itemIconUrl(m, item);
  else if (kind === 'bounty' && enemyKey) icon = enemyIconUrl(m, enemyKey);
  else if (eff?.decoIconId) icon = uiUrl(m, `buffIcon/${eff.decoIconId}`);
  return {
    kind,
    name: tName(card.name) || item?.name || eff?.name || bounty?.name || tactic?.name || t('机变'),
    // (定期存折's 「{showtag_value_1}」: the funds it gives in the round it comes — shared/showTag.js)
    desc: fillShowTag(cardText(card, item?.descRaw || eff?.descRaw || '', rawRich) || item?.desc || eff?.desc || bounty?.desc || tactic?.desc || '', null, itemShowValue(item, 0)),
    tier: Number.isFinite(card.tier) ? card.tier : item?.tier ?? bounty?.tier ?? null,
    icon,
    skillIcon: !!skillIcon,
    team: !!team,
    coin: card.coin ?? bounty?.coin ?? eff?.enemyPrice ?? null,
  };
}

/**
 * A 更换指令 card (server bandCommandCard: bandId, stage, stageCount, cost, name, desc): the official card_small_item
 * with the strategy's portrait in its icon frame, the strategy's name and the stage under the 指令's name and the 指令's
 * cost in the card's cost slot (group_cost) — maintainer decision 2026-11-12 (option A); the official game's screen of
 * this choice is not known [추정·화면]. The name and text are the strategy record's (the language pack's), the stage's
 * leading 「【name】」 line dropped (the card shows the name above it).
 * @param {SpCard} card
 * @returns {SpCardView}
 */
export function resolveCommandCard(card) {
  const rec = card.bandId ? data.lookup('bands', card.bandId) || data.lookupRaw('bands', card.bandId) : null;
  const stage = Number.isInteger(card.stage) ? rec?.skills?.[/** @type {number} */ (card.stage)] : null;
  const text = bandSkillText(stage?.descRaw || stage?.desc || card.descRaw || card.desc || '', null);
  const stageCount = Number(card.stageCount) || 0;
  return {
    kind: 'command',
    name: stage?.name || tName(card.name) || rec?.name || t('更换指令'),
    desc: text.replace(/^【[^】\n]*】\s*\n/, ''),
    tier: null,
    icon: bandIconUrl(data.get('assets'), card.bandId),
    team: false,
    coin: null,
    bandName: rec?.name || tName(card.bandName) || '',
    stage: stageCount > 1 && Number.isInteger(card.stage) ? { n: /** @type {number} */ (card.stage) + 1, of: stageCount } : null,
    cost: Number.isFinite(card.cost) ? Math.max(0, /** @type {number} */ (card.cost)) : null,
  };
}

/**
 * A 临界 pick's card: the record of its id (the server sends id, grade and name).
 * @param {SpCard} card @param {'enemyCard' | 'relic'} kind @param {boolean} solo @returns {SpCardView}
 */
function resolveAscensionCard(card, kind, solo) {
  const base = { kind, tier: null, icon: null, team: false, coin: null, pickId: card.id };
  const enemy = kind === 'enemyCard' ? enemyCard(card.id) : null;
  if (enemy) {
    const { text, enemy: sub } = enemyCardText(enemy, { solo });
    return { ...base, name: t(enemy.name), desc: text, sub, grade: enemy.grade, rounds: enemyCardRounds(enemy) };
  }
  const relic = kind === 'relic' ? ascensionRelic(card.id) : null;
  if (!relic) return { ...base, name: tName(card.name) || String(card.id ?? ''), desc: '' };
  const { text, note } = relicText(relic, { solo });
  return { ...base, name: t(relic.name), desc: text, sub: note, grade: relic.grade };
}

/**
 * The two steps of a 临界 pick over its cards: the enemy card, then the relic; at the second one the first shows the card
 * taken (its name, grade and rounds).
 * @param {{ step: number, taken?: string | null }} props
 */
function PickSteps({ step, taken }) {
  const card = step > 1 ? enemyCard(taken) : null;
  return html`<div class="spov__steps">
    <span class=${cx('spov__step', step === 1 ? 'is-now' : 'is-done')} aria-current=${step === 1 ? 'step' : undefined}>
      ${step === 1 ? html`<b class="num">1</b>` : html`<${Icon} name="check" />`}
      <span>${card ? t(card.name) : t('敌人强化卡')}</span>${card ? html`<${GradeMark} grade=${card.grade} /><span>${enemyCardRounds(card)}</span>` : null}</span>
    <${Icon} name="chevronRight" class="spov__steparrow" />
    <span class=${cx('spov__step', step === 2 && 'is-now')} aria-current=${step === 2 ? 'step' : undefined}><b class="num">2</b><span>${t('藏品')}</span></span>
  </div>`;
}

/**
 * The 指令 a 更换指令 choice replaces, for the line over the cards: { name, bandName, bandId } of the current 指令 (the
 * taken one — active or passive —, else the own strategy's active stage), null when the player has none (the own
 * strategy is passive and no 指令 was taken: the pick replaces nothing of it).
 * @param {{ currentBandId?: string|null, currentStage?: number|null, ownBandId?: string|null } | null | undefined} command normalizePersonalChoice(...).command
 */
export function currentCommand(command) {
  const id = command?.currentBandId;
  const rec = id ? data.lookup('bands', id) || data.lookupRaw('bands', id) : null;
  const skills = Array.isArray(rec?.skills) ? rec.skills : [];
  const taken = id !== (command?.ownBandId ?? null);
  if (!rec || !skills.length || (!taken && !skills.some((/** @type {{ type?: string } | null} */ s) => s && s.type === 'ACTIVE'))) return null;
  const stage = skills[/** @type {number} */ (Number.isInteger((/** @type {SpCommand} */ (command)).currentStage) ? (/** @type {SpCommand} */ (command)).currentStage : 0)] || skills.find((/** @type {{ type?: string } | null} */ s) => s && s.type === 'ACTIVE');
  return { bandId: id, bandName: rec.name || '', name: stage?.name || rec.effectName || '' };
}

/**
 * Whether a card shows the in-flight pick (g.choice sent, no answer yet): only until the pick lands in m.public — the
 * player's pick is known or the card is taken — so it can never outlive the request's effect.
 * @param {number|null} busyIdx @param {{ idx: number, takenBy?: string|null }} card @param {number|null|undefined} mine
 */
export function pickBusy(busyIdx, card, mine) {
  return busyIdx != null && !!card && busyIdx === card.idx && mine == null && !card.takenBy;
}

/**
 * Whether I may pick a card right now: my turn (solo: always), no pick of mine yet, the card free and no pick in flight.
 * @param {SpView | null | undefined} sp normalizeSp(...) @param {{ idx: number, takenBy?: string|null, soldOut?: boolean } | null | undefined} card
 * @param {{ myId: string, solo: boolean, busyIdx?: number|null }} o
 */
export function cardPickable(sp, card, { myId, solo, busyIdx = null }) {
  if (!sp || !card) return false;
  const myTurn = solo || sp.turnPid === myId;
  return myTurn && sp.pickOf.get(myId) == null && !card.takenBy && !card.soldOut && busyIdx == null;
}

/**
 * Two-tap step of a card tap (like the shop's first tap → confirm): tapping an available card selects it, tapping the
 * selected card again confirms it. A card that cannot be picked changes nothing.
 * @param {number|null} armed the selected card's idx
 * @param {number} idx the tapped card
 * @param {boolean} pickable cardPickable(...) of the tapped card
 * @returns {{ armed: number|null, pick: number|null }} the new selection and the card to send (g.choice) or null
 */
export function spTap(armed, idx, pickable) {
  if (!pickable || !Number.isInteger(idx)) return { armed, pick: null };
  if (armed === idx) return { armed: null, pick: idx };
  return { armed: idx, pick: null };
}

/**
 * The selected card while it can still be picked (my turn, not taken, nothing in flight), else null — a selection
 * never outlives the state that allowed it.
 * @param {number|null} armed @param {SpView | null | undefined} sp @param {{ myId: string, solo: boolean, busyIdx?: number|null }} o
 */
export function armedCard(armed, sp, o) {
  if (armed == null || !sp) return null;
  const card = sp.cards.find((c) => c && c.idx === armed);
  return cardPickable(sp, card, o) ? armed : null;
}

/**
 * The open choice's 收起 state, held by the game screen: folded until 展开; a new draft (another family, round or card
 * set) opens unfolded. The screen shows its HUD (the bond strip, the effects) again while the choice is folded away.
 * @param {{ id?: unknown, family?: string | null, cards?: { idx: number }[] } | null | undefined} sp @param {Pub | null | undefined} pub
 * @returns {[boolean, (folded: boolean) => void]}
 */
export function useChoiceFold(sp, pub) {
  const [folded, setFolded] = useState(false);
  const draftKey = sp ? `${sp.id ?? ''}|${sp.family}|${pubRound(pub)}|${(sp.cards || []).map((c) => c?.idx).join(',')}` : '';
  useEffect(() => { setFolded(false); }, [draftKey]);
  return [folded && !!sp, setFolded];
}

/**
 * The overlay: keeps the two-tap selection — a card or the 重新抽取 button, one at a time — and renders ChoiceView, or the ChoicePill while
 * `folded` (useChoiceFold). `onPick(idx)` sends the confirmed card (g.choice), `onReroll()` the confirmed 重新抽取 (g.reroll).
 * @param {{ pub: Pub | null | undefined, sp: SpView | null | undefined, myId: string, solo: boolean, personal?: boolean,
 *   folded: boolean, onFold: (folded: boolean) => void, onPick: (idx: number) => void, onReroll?: () => void, busyIdx?: number | null, total?: number | null, theme?: Pack | null, themeStill?: boolean }} props
 */
export function ChoiceOverlay(props) {
  const { sp, myId, solo, busyIdx = null, onPick, onReroll, folded, onFold } = props;
  const [sel, setSel] = /** @type {[number | null, (v: number | null) => void]} */ (useState(null));
  const armed = armedCard(sel, sp, { myId, solo, busyIdx });
  const [rerollSel, setRerollSel] = /** @type {[boolean, (v: boolean) => void]} */ (useState(false));
  const rerollArmed = rerollSel && canReroll(sp, busyIdx);
  const disarm = () => { setSel(null); setRerollSel(false); };
  const turnFlash = useTurnFlash(!props.personal && !solo && !!sp && sp.turnPid === myId && sp.pickOf?.get?.(myId) == null); // local patch (a personal pick — 教鞭 — never flashes 「轮到你」: decision 13, 2026-10-09)
  // a selection whose card cannot be picked any more (taken, the turn moved on, a pick in flight) is dropped
  useEffect(() => { if (sel != null && armed == null) setSel(null); }, [sel, armed]);
  useEffect(() => {
    if (armed == null && !rerollArmed) return undefined;
    const onKey = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') disarm(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [armed, rerollArmed]);
  if (!sp) return null;
  const tap = (/** @type {number} */ idx) => {
    const card = sp.cards.find((c) => c && c.idx === idx);
    const r = spTap(armed, idx, cardPickable(sp, card, { myId, solo, busyIdx }));
    setSel(r.armed);
    setRerollSel(false);
    if (r.pick != null) onPick(r.pick);
  };
  const tapReroll = () => {
    setSel(null);
    setRerollSel(!rerollArmed);
    if (rerollArmed) onReroll?.();
  };
  if (folded) return html`<${ChoicePill} sp=${sp} myId=${myId} solo=${solo} personal=${!!props.personal} onExpand=${() => onFold(false)} />`;
  return html`<${ChoiceView} ...${props} armed=${armed} onTap=${tap} turnFlash=${turnFlash}
    onConfirm=${() => { if (armed != null) tap(armed); }} onDisarm=${disarm} onCollapse=${() => { disarm(); onFold(true); }}
    rerollArmed=${rerollArmed} onReroll=${tapReroll} />`;
}

const pubRound = (/** @type {Pub | null | undefined} */ pub) => (pub && Number.isFinite(pub.round) ? pub.round : '');

/**
 * The folded draft (收起): one button at the screen's right edge that opens it again — the family's name and 展开; it
 * glows while the viewer still has to pick.
 * @param {{ sp: SpView | null | undefined, myId: string, solo: boolean, personal?: boolean, onExpand: () => void }} props
 */
export function ChoicePill({ sp, myId, solo, personal = false, onExpand }) {
  if (!sp) return null;
  const fam = data.get('choices')?.families?.[/** @type {string} */ (sp.family)] || null;
  const rawFam = data.getRaw('choices')?.families?.[/** @type {string} */ (sp.family)] || null;
  const step = ascensionStep(sp.family);
  const name = step ? t(step.name) : sentText(sp.name, rawFam?.name, fam?.name) || fam?.name || t('机变');
  const myTurn = (personal || solo || sp.turnPid === myId) && sp.pickOf?.get?.(myId) == null;
  return ExpandPill({ name, turn: myTurn, onExpand });
}

/** The 展开 button itself. @param {{ name: string, turn?: boolean, onExpand: () => void }} props */
function ExpandPill({ name, turn = false, onExpand }) {
  return html`<button type="button" class=${cx('spov-pill', turn && 'is-turn')} data-testid="sp-expand" onClick=${onExpand}
      aria-label=${t('展开{name}', { name })}>
    <${Icon} name="chevronLeft" /><span class="spov-pill__name">${name}</span><b>${t('展开')}</b>
  </button>`;
}

/**
 * A card's content (head + effect text) in the official card's vertical scroll view (card_small_item group_layout: a
 * ScrollRect over icon, name and text, clamped, no scrollbar): a long text — the set-bonus items such as 家族徽章 or
 * 黄沙罗盘 — scrolls inside the card instead of running past its plate (maintainer decision 2026-10-12). The official
 * view's arrow slots are empty; here ▲ / ▼ show while there is more above / below (the maintainer chose this option), so
 * a cut text is visible as such. Wheel and touch drags scroll it; a tap still picks the card (a drag never clicks).
 * @param {{ children?: unknown }} props
 */
function CardScroll({ children }) {
  const ref = useRef(/** @type {HTMLElement | null} */ (null));
  const more = useScrollEdges(ref);
  // the tier chip (common_chess_level) is part of the official scrolled content: it leaves once the text scrolls
  useEffect(() => {
    const card = /** @type {HTMLElement | null | undefined} */ (ref.current?.closest('.spcard'));
    if (!card) return;
    if (more.up) card.dataset.scrolled = ''; else delete card.dataset.scrolled;
  }, [more.up]);
  return html`<span class=${cx('spcard__scroll', more.up && 'has-up', more.down && 'has-down')}>
    <span class="spcard__body" ref=${ref}>${children}</span>
    <span class="spcard__more spcard__more--up" aria-hidden="true"></span>
    <span class="spcard__more spcard__more--down" aria-hidden="true"></span>
  </span>`;
}

/** What a card says, in its scroll view: the icon, the name and what stands under it, the effect text. @param {SpCardView} r */
const cardFace = (r) => html`<${CardScroll}>
  <span class="spcard__head">
    ${r.pickId ? html`<${PickArt} kind=${r.kind} id=${r.pickId} class="spcard__icon" />` : html`<span class=${cx('spcard__icon', r.skillIcon && 'is-skill')}><${Img} src=${r.icon} fallback=${r.kind === 'command' ? html`<span class="spcard__glyph">${[...(r.bandName || r.name || '?')][0]}</span>` : html`<${GIcon} name=${r.kind === 'bounty' ? 'target' : 'bolt'} />`} /></span>`}
    <span class="spcard__title">
      <b class="spcard__name">${r.name}</b>
      ${r.grade ? html`<span class="spcard__meta"><${GradeMark} grade=${r.grade} />${r.rounds ? html`<span>${r.rounds}</span>` : null}</span>` : null}
      ${r.kind === 'command' && (r.bandName || r.stage) ? html`<span class="spcard__band">${r.bandName}${r.stage ? html`${r.bandName ? t('，') : ''}<b>${t('{n}/{total}阶段', { n: r.stage.n, total: r.stage.of })}</b>` : null}</span>` : null}
      ${r.team || (r.kind === 'bounty' && r.coin) ? html`<span class="spcard__tags">
        ${r.team ? html`<span class="spcard__tag spcard__tag--team">${t('全队获得')}</span>` : null}
        ${r.kind === 'bounty' && r.coin ? html`<span class="spcard__tag spcard__tag--coin">${t('赏金 {coin}', { coin: r.coin })}</span>` : null}
      </span>` : null}
    </span>
  </span>
  <${RichText} text=${r.desc} class="spcard__desc" />
  ${r.sub ? html`<span class="spcard__sub">${r.sub}</span>` : null}
</${CardScroll}>`;

/** 收起 beside the cards. @param {() => void} onCollapse */
const collapseButton = (onCollapse) => html`<button type="button" class="spov__collapse" data-testid="sp-collapse" onClick=${onCollapse} title=${t('收起，查看战场')}>
  <${Icon} name="chevronRight" /><span>${t('收起')}</span></button>`;

/** Whether the relics on the screen can be drawn again now. @param {SpView | null | undefined} sp @param {number | null} [busyIdx] */
export const canReroll = (sp, busyIdx = null) => Number(sp?.rerolls) > 0 && busyIdx == null;

/**
 * 重新抽取 under the relics of a 临界 pick: the plate of 收起 with the shop's 刷新 icon and how often a match allows it: a
 * count of what is left reads as this pick's own, and a touch screen has no tooltip to say otherwise. The first tap arms it, the
 * second draws. Used up it stays, off, so a later pick says so too.
 * @param {{ sp: SpView, busyIdx?: number | null, armed?: boolean, onTap?: () => void }} props
 */
function RerollButton({ sp, busyIdx = null, armed = false, onTap }) {
  const icon = localAsset('ui/battle', 'refresh_icon');
  const about = t('重新抽取三件藏品，每局限一次。现在的三件在本次选择中不会再次出现');
  return html`<button type="button" class=${cx('spov__reroll', armed && 'is-armed')} data-testid="relic-reroll" disabled=${!canReroll(sp, busyIdx)} aria-pressed=${String(armed)}
      title=${about} onClick=${onTap}>
    ${icon ? html`<i class="spov__rricon" style=${{ '--rr-icon': `url("${icon}")` }} aria-hidden="true"></i>` : html`<${Icon} name="refresh" />`}
    ${armed ? html`<span>${t('再次点击确认')}</span>` : html`<span>${t('重新抽取')}</span><span class="spov__rrleft">${Number(sp.rerolls) > 0 ? t('每局{n}次', { n: ASCENSION_RELIC_REROLLS }) : t('本局已使用')}</span>`}
  </button>`;
}

/** @typedef {NonNullable<ReturnType<typeof import('./gameLogic.js').normalizePicksDone>>} PicksDone */

/**
 * The 临界 picks done, a teammate still choosing: the choice screen with the two cards taken, over them every player still
 * in and the step they are at, and the latest the prep can start; folded away, the board with its band (ui/battleArt.js
 * PICKS_DONE) and the button back.
 * @param {{ pub: Pub | null | undefined, done: PicksDone | null, myId: string, folded: boolean, onFold: (folded: boolean) => void, total?: number | null }} props
 */
export function PicksDoneOverlay({ pub, done, myId, folded, onFold, total = null }) {
  if (!done) return null;
  if (folded) return html`<${ExpandPill} name=${t('选择完成')} onExpand=${() => onFold(false)} />`;
  const art = phaseArt('choose'), glass = localAsset('ui/battle', 'icon_waiting');
  return html`<div class=${cx('spov', 'spov--picks', 'spov--done', art.cls)} style=${art.style || undefined} role="dialog" aria-label=${t('选择完成')}>
    <div class="spov__veil" aria-hidden="true"></div>
    <div class="spov__inner">
      <header class="spov__head">
        <div class="spov__titles">
          <h2 class="spov__title"><span class="spov__name">${t('选择完成')}</span><span class="spov__bar">|</span><span class="spov__desc">${t('等待队友选择')}</span></h2>
          <p class="spov__notice">${t('所有人选择完成后立即进入休整期')}</p>
        </div>
        <div class="spov__turn">${pub?.deadline > 0 ? html`<${Countdown} deadline=${pub?.deadline} total=${total ?? undefined} size="sm" />` : null}</div>
      </header>
      <div class=${cx('spov__order', done.players.length > 4 && 'is-8')} role="status">
        ${done.players.map((p) => html`<div key=${p.playerId} class=${cx('spov__who', !p.step && 'is-done', p.playerId === myId && 'is-self')}>
          <span class="spov__wname">${playerName(p.name) || t('博士')}</span>
          <span class="spov__wstate">${!p.step ? html`<${Icon} name="check" />` : glass ? html`<img src=${glass} alt="" draggable=${false} />` : html`<${Icon} name="hourglass" />`}</span>
          <span class="spov__wstep">${p.step ? t(p.step.name) : t('完成')}</span>
        </div>`)}
      </div>
      <div class="spov__grid spov__grid--3">
        ${done.cards.map((card) => { const r = resolveSpCard({ ...card, takenBy: null }, card.kind); return html`<div key=${card.idx} class=${`spcard spcard--${r.kind}`}>${cardFace(r)}</div>`; })}
        ${collapseButton(() => onFold(true))}
      </div>
    </div>
  </div>`;
}

/**
 * The overlay's view (pure: no hooks — test/ui renders it as a function).
 * @param {{ pub: Pub | null | undefined, sp: SpView | null | undefined, myId: string, solo: boolean, personal?: boolean,
 *   busyIdx?: number | null, total?: number | null, armed?: number | null, onTap?: (idx: number) => void, onConfirm?:()=>void, onDisarm?:()=>void, turnFlash?:boolean,
 *   onCollapse?:(() => void)|null, rerollArmed?: boolean, onReroll?: () => void, theme?: Pack | null, themeStill?: boolean }} props  theme: the match's official UI theme
 *   (ui/prefab/theme.js): 乌萨斯齐心团's own 机变 countdown (panel_countdown_effect_choose) and turn banner
 *   (effect_choose_self_select) in place of the hand-made ones
 */
export function ChoiceView({ pub, sp, myId, solo, personal = false, busyIdx = null, total = null, armed = null, onTap = () => {}, onConfirm = () => {}, onDisarm = () => {}, turnFlash = false, onCollapse = null,
  rerollArmed = false, onReroll = () => {}, theme = null, themeStill = false }) {
  if (!sp) return null;
  const art = phaseArt('choose'); // local patch: the official look (ui/phaseArt.js)
  const fam = data.get('choices')?.families?.[/** @type {string} */ (sp.family)] || null;
  const rawFam = data.getRaw('choices')?.families?.[/** @type {string} */ (sp.family)] || null;
  const players = new Map(sortedPlayers(pub).map((p) => [p.playerId, p]));
  const myTurn = solo || sp.turnPid === myId;
  const mine = sp.pickOf.get(myId);
  const turnName = playerName(players.get(/** @type {string} */ (sp.turnPid))?.name) || t('队友');
  const special = /_s$/.test(String(sp.family || ''));
  const command = sp.family === 'command' ? sp.command || {} : null;
  const step = ascensionStep(sp.family); // a 临界 pick
  const screen = step ? t(step.name) : command ? t('更换指令') : t('教鞭选择'); // a personal choice's name
  const now = command ? currentCommand(command) : null;
  const source = command ? (command.sourceItemId ? data.lookup('items', command.sourceItemId)?.name : data.lookup('bands', command.ownBandId)?.name) || '' : '';
  const order = personal || solo ? [] : sp.order;
  const deadline = step ? Number(sp.deadline) || 0 : pub?.deadline; // a 临界 pick: the player's own step
  const timed = personal ? deadline > 0 : !solo && !sp.untimed;
  const themeClock = !!(theme && packHud(theme).choose); // the theme's own countdown hangs from the screen's top right corner (css/prefab-theme.css)
  const armedCardRec = armed != null ? sp.cards.find((c) => c && c.idx === armed) : null;
  const armedName = armedCardRec ? resolveSpCard(armedCardRec, sp.family, { solo }).name : null;
  // a press anywhere but a card, the confirm button or 重新抽取 drops the selection
  const onDown = (/** @type {Event} */ e) => {
    if (armed == null && !rerollArmed) return;
    const t = /** @type {Element | null} */ (e.target);
    if (t && typeof t.closest === 'function' && t.closest('.spcard, .spov__confirm, .spov__collapse, .spov__reroll')) return;
    onDisarm();
  };
  return html`<div class=${cx('spov', step && 'spov--picks', armed != null && 'has-armed', art.cls)} style=${art.style || undefined} role="dialog" aria-label=${personal ? screen : t('机变阶段')} onPointerDown=${onDown}>
    <div class="spov__veil" aria-hidden="true"></div>
    ${timed && themeClock ? html`<div class="spov__clock--pf"><${RegDeadlineCountdown} pack=${theme} deadline=${deadline} total=${total} still=${themeStill} prefabKey="panel_countdown_effect_choose" /></div>` : null}
    <div class="spov__inner">
      <header class=${cx('spov__head', timed && themeClock && 'has-pfclock')}>
        <div class="spov__titles">
          <${MicroLabel} tone="mint">${personal ? screen : t('CONTINGENCY // 机变阶段')}</${MicroLabel}>
          <h2 class=${cx('spov__title', special && 'is-special')}><span class="spov__name">${sentText(sp.name, rawFam?.name, fam?.name) || fam?.name || t('机变')}</span><span class="spov__bar">|</span><span class="spov__desc"><${RichText} text=${sentText(sp.desc, rawFam?.desc, fam?.desc) || fam?.desc || t('选择一项')} /></span></h2>
          <p class="spov__notice">${step ? t(step.notice) : command ? [source, t('被动效果保留')].filter(Boolean).join(t('，')) : t('选择后不可更改')}</p>${/* local patch: the official notice (css/phase-art.css; hidden without the art) */ ''}
          <p class="spov__sub">${timed ? (step ? t(step.timeout) : personal ? t('休整期结束时未选择将自动选定') : t('倒计时结束后仍未选定将自动分配')) : t('选择一项（无时间限制）')}${mine == null && myTurn ? `${t('。')}${t('点击卡牌选中，再次点击确认')}` : ''}</p>
        </div>
        <div class="spov__turn">
          ${personal ? html`<span class="spov__turntxt is-personal">${step ? (timed ? t(step.timeout) : t('没有时间限制')) : command ? t('从候选中选择一项指令') : t('从候选中选择一项战术特训')}</span>`
            : mine != null ? html`<span class="spov__turntxt is-done"><${Icon} name="check" />${t('已完成选择')}</span>`
            : myTurn ? html`<span class="spov__turntxt is-mine">${t('当前轮到你决策')}</span>`
            : html`<span class="spov__turntxt">${t('{turnName} 正在决策…', { turnName })}<${Icon} name="hourglass" /></span>`}
          ${armed != null ? html`<${Button} variant="primary" size="lg" icon="check" class="spov__confirm" data-testid="sp-confirm"
              title=${armedName ? t('确认选择「{armedName}」（再次点击卡牌亦可）', { armedName }) : t('确认选择')} onClick=${onConfirm}>${t('确认选择')}<//>` : null}
          ${timed && !themeClock ? html`<${Countdown} deadline=${deadline} total=${total ?? undefined} size="sm" />` : null}
        </div>
      </header>
      ${order.length ? html`<div class=${cx('spov__order', order.length > 4 && 'is-8')} aria-label=${t('决策顺序')}>
        ${order.map((pid, i) => {
          const p = players.get(pid);
          const picked = sp.pickOf.has(pid);
          const cur = sp.turnPid === pid && !picked;
          const left = p?.status === 'left';
          return html`<div key=${pid} class=${cx('spov__who', cur && 'is-cur', picked && 'is-done', pid === myId && 'is-self')}>
            <span class="spov__idx num">${i + 1}</span>
            <${PlayerAvatar} player=${p || { name: '?' }} size="sm" self=${pid === myId} />
            <span class="spov__wname">${playerName(p?.name) || t('博士')}</span>
            <span class="spov__wstate">${left ? html`<${Icon} name="exit" />` : picked ? html`<${Icon} name="check" />` : cur ? html`<${Icon} name="hourglass" />` : html`<${Icon} name="dots" />`}</span>
          </div>`;
        })}
      </div>` : null}
      ${step ? html`<${PickSteps} step=${step.n} taken=${sp.taken} />` : null}
      ${command ? html`<div class="spov__now">${now ? html`<${Img} src=${bandIconUrl(data.get('assets'), now.bandId)} class="spov__nowicon" fallback=${html`<span class="spov__nowicon is-glyph">${[...(now.bandName || '?')][0]}</span>`} />
          <span>${t('当前指令')} <b>${now.name}</b>${t('，')}${now.bandName}</span><em>${t('→ 将被替换')}</em>`
        : html`<span>${t('当前没有指令')}</span>`}</div>` : null}
      ${turnFlash && theme && packBanners(theme).yourTurn ? html`<div class="spov__pfturn"><${RegYourTurn} pack=${theme} still=${themeStill} /></div>`
        : turnFlash && art.cls ? html`<${YourTurn} />` : null}
      <div class=${cx('spov__grid', sp.cards.length <= 3 && 'spov__grid--3', sp.cards.length > 6 && 'spov__grid--12')}>
        ${sp.cards.map((card) => {
          const r = resolveSpCard(card, sp.family, { solo });
          const taker = card.takenBy ? players.get(card.takenBy) : null;
          const can = cardPickable(sp, card, { myId, solo, busyIdx });
          const busy = pickBusy(busyIdx, card, mine);
          const isArmed = can && armed === card.idx;
          const takerName = taker ? (card.takenBy === myId ? t('你') : playerName(taker.name)) : null;
          return html`<button key=${card.idx} type="button" class=${cx('spcard', `spcard--${r.kind}`, (card.takenBy || card.soldOut) && 'is-taken', card.takenBy === myId && 'is-mine', can && 'is-pickable', isArmed && 'is-armed', busy && 'is-busy')}
              aria-busy=${busy ? 'true' : undefined} aria-pressed=${can ? String(isArmed) : undefined} disabled=${!can} onClick=${() => can && onTap(card.idx)}
              aria-label=${isArmed ? t('{name}，已选中，再次点击确认', { name: r.name }) : takerName ? t('{name}，{takerName}已选择', { name: r.name, takerName }) : r.name} title=${[r.name, richTextPlain(r.desc), r.sub].filter(Boolean).join('\n')}>
            <span class="spcard__glow" aria-hidden="true"></span>
            ${cardFace(r)}
            ${card.soldOut && !taker ? html`<span class="spcard__busy spcard__busy--soldout" role="status">${t('库存不足')}</span>` : null}
            ${r.kind === 'command' && r.cost != null ? html`<span class="spcard__cost num" aria-label=${t('指令消耗资金 {cost}', { cost: r.cost })}>${r.cost}</span>` : null}
            ${r.tier ? html`<${TierChip} tier=${r.tier} size="md" class="spcard__tier" />` : null}
            ${taker ? html`<span class="spcard__taker" title=${t('{name} 已选择', { name: playerName(taker.name) })}><${PlayerAvatar} player=${taker} size="sm" /></span>` : null}
            ${isArmed ? html`<span class="spcard__confirm" role="status"><b>${t('确认选择')}</b><small>${t('再次点击')}</small></span>` : null}
            ${busy ? html`<span class="spcard__busy" role="status">${t('选择中')}</span>` : null}
          </button>`;
        })}
        ${sp.rerolls != null ? html`<${RerollButton} sp=${sp} busyIdx=${busyIdx} armed=${rerollArmed} onTap=${onReroll} />` : null}
        ${onCollapse ? collapseButton(onCollapse) : null}
      </div>
    </div>
  </div>`;
}
