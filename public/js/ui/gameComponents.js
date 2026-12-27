// Shared in-match building blocks (Preact + htm): data hook, images with fallbacks, rich text,
// unit thumbnails, LP tower, coin badge, official UI sprites. Styles: css/screens/game*.css.

import { useState, useMemo } from '../../vendor/hooks.module.js';
import { html, Icon, TierChip, natSizeVars, seatHue } from './components.js';
import { data, useData, localAsset } from '../data.js';
import { parseRichText, rtClassName } from './richText.js';
import { FactionGlyph, FactionIcon, useSeatFaction } from './faction.js';
import { t as tr } from '../../../shared/i18n.js';
import { skinArt, skinAvatarUrl } from './skins.js';
import { diyRecordFor } from './gameLogic/diy.js';
import { cardStandIn, standInForText } from './gameLogic/standIn.js';
import {
  uiUrl, itemIconUrl, tokenAvatarUrl, enemyIconUrl, bondIconUrl, bandIconUrl,
} from '../assetUrls.js';
import { cx } from '../util.js';

/**
 * The items of a 盟约 Dropdown (components.js; maintainer decision 2026-12-18): 全部盟约, then the 核心盟约 and the 附加盟约
 * under their headings (the custom rules' 盟约 tab order and names), each with its glyph — the 干员调配 filter
 * (screens/loadout.js) and the custom rules' 干员 tab (ui/customRules.js). `bonds` comes sorted core first; `count`
 * gives an item its number (the 干员 tab: the operators of the bond), `all` the 全部 item's label.
 * @param {unknown} m data/assets.json @param {Array<{ bondId?: unknown, name?: unknown, isCore?: unknown }>} bonds
 * @param {{ count?: ((bondId: string) => number) | null, all?: string, allCount?: number | null }} [opts]
 * @returns {import('./components.js').DropdownEntry[]}
 */
export function bondDropdownItems(m, bonds, { count = null, all = tr('全部盟约'), allCount = null } = {}) {
  /** @param {{ bondId?: unknown, name?: unknown }} b */
  const item = (b) => {
    const id = String(b.bondId), src = bondIconUrl(m, id);
    return { value: id, label: String(b.name), n: count ? count(id) : null,
      icon: () => (src ? html`<img class="dd__i" src=${src} alt="" draggable=${false} />` : html`<span class="dd__i"></span>`) };
  };
  const core = bonds.filter((b) => b.isCore), addon = bonds.filter((b) => !b.isCore);
  return [{ value: '', label: all, n: allCount },
    ...(core.length ? [{ group: tr('核心盟约') }, ...core.map(item)] : []),
    ...(addon.length ? [{ group: tr('附加盟约') }, ...addon.map(item)] : [])];
}

/**
 * The icon the official card draws for an item (the equipped-item row, the item card's skill tab): the skill icon of
 * its trap's skill (items.json `skillIconId` — grey plate `_1`, gold `_2` when merged), plate and frame drawn in; null
 * when the asset manifest lacks it (the caller keeps the bare item picture). docs/rules/ui.md 「장비 아이콘 바탕」.
 * @param {unknown} m data/assets.json @param {unknown} item an items.json record
 */
export function itemSkillIconUrl(m, item) {
  const id = item && typeof item === 'object' ? /** @type {{ skillIconId?: unknown }} */ (item).skillIconId : null;
  const skills = m && typeof m === 'object' ? /** @type {{ skills?: Record<string, unknown> }} */ (m).skills : null;
  const url = typeof id === 'string' && id && skills && Object.hasOwn(skills, id) ? skills[id] : null;
  return typeof url === 'string' && url ? url : null;
}

/** Data files the in-match screens use (`backups`: the 补位 stand-ins' bodies — cards, the board model, the detail card; `cards`: the seat card operators behind the order rows, ui/seatCards.js). */
export const GAME_FILES = ['config', 'assets', 'chess', 'bonds', 'items', 'bands', 'enemies', 'bosses', 'stages', 'tokens',
  'choices', 'effects', 'garrisons', 'factions', 'local', 'backups', 'cards'];

/**
 * @typedef {{ ready: boolean, m: DataJson, config: DataJson, chess: (id:string)=>DataJson, bond: (id:string)=>DataJson, item: (id:string)=>DataJson,
 *   band: (id:string)=>DataJson, enemy: (k:string)=>DataJson, boss: (id:string)=>DataJson, stage: (id:string)=>DataJson, token: (id:string)=>DataJson,
 *   effect: (id:string)=>DataJson, garrison: (id:string)=>DataJson, factions: DataJson, choices: DataJson, backups: DataJson, list: (name:string)=>DataJson[] }} GameLookups
 */
/** @import { DataJson } from '../data.js' */
/** @import { Bag } from './gameLogic/shared.js' */
/**
 * A piece as the thumbnails read it (an m.private Piece, a hand / board / bench entry).
 * @typedef {{ id?: unknown, kind?: unknown, golden?: unknown, tier?: number, skin?: string|null, [key: string]: unknown }} PieceLike
 */

/**
 * Load every in-match data file; returns lookups (sync, null until loaded).
 * @returns {GameLookups}
 */
export function useGameData() {
  const ready = useData(...GAME_FILES);
  // (config / factions / choices are read once per memo: a language switch reads them again in the new locale)
  return useMemo(() => makeLookups(ready), [ready, data.locale()]);
}

/** A 自选 operator's summon record (data/backups.json `tokens`, 0.2.0), or null. @param {string | null | undefined} id */
export function diyToken(id) {
  const t = typeof id === 'string' ? data.get('backups')?.tokens : null;
  return t && Object.hasOwn(t, /** @type {string} */ (id)) ? t[/** @type {string} */ (id)] : null;
}

/** Non-hook lookups (for event handlers). @param {boolean} [ready] @returns {GameLookups} */
export function makeLookups(ready = true) {
  return {
    ready,
    m: data.get('assets'),
    config: data.get('config'),
    chess: (id) => data.lookup('chess', id),
    bond: (id) => data.lookup('bonds', id),
    item: (id) => data.lookup('items', id),
    band: (id) => data.lookup('bands', id),
    enemy: (k) => data.lookup('enemies', k),
    boss: (id) => data.lookup('bosses', id),
    stage: (id) => data.lookup('stages', id),
    // (a 自选 operator's summons are data/backups.json tokens — 0.2.0, the hand piece of a placeable one)
    token: (id) => data.lookup('tokens', id) || diyToken(id),
    effect: (id) => data.lookup('effects', id),
    garrison: (id) => data.lookup('garrisons', id),
    factions: data.get('factions'),
    choices: data.get('choices'),
    backups: data.get('backups'),
    list: (name) => data.list(name),
  };
}

/**
 * <img> that swaps to a fallback node when the URL is missing or fails.
 * @param {{ src?: string|null, class?: string, alt?: string, fallback?: unknown, style?: string, onLoad?: (e: Event) => void }} props
 */
export function Img({ src, class: cls, alt = '', fallback = null, style, onLoad }) {
  const [bad, setBad] = useState(/** @type {string | null} */ (null));
  if (!src || bad === src) return fallback;
  return html`<img class=${cls} src=${src} alt=${alt} draggable=${false} loading="lazy" style=${style} onLoad=${onLoad /* local patch */} onError=${() => setBad(src)} />`;
}

/** Official UI sprite by 'group/key' with a fallback. @param {{ k: string, class?: string, fallback?: unknown }} props */
export function Sprite({ k, class: cls, fallback = null }) {
  return html`<${Img} src=${uiUrl(data.get('assets'), k)} class=${cx('sprite', cls)} fallback=${fallback} />`;
}

/**
 * Official promotion phase from the resolved record's status (not its shop tier or normal / golden form).
 * @param {{ m: DataJson, phase: number, class?: string }} props
 */
export function PromotionIcon({ m, phase, class: cls }) {
  if (!Number.isInteger(phase) || phase < 0 || phase > 2) return null;
  return html`<${Img} src=${uiUrl(m, `elite/elite_${phase}`)} class=${cls}
    fallback=${html`<small class=${cls}>E${phase}</small>`} />`;
}

/**
 * Official sprite from the local-client extraction (data/local-assets.json, DESIGN §13) with a fallback node when the
 * manifest / entry is missing or the image fails.
 * @param {{ group?: string, name: string, class?: string, fallback?: unknown }} props
 */
export function LocalSprite({ group = 'ui/battle', name, class: cls, fallback = null }) {
  return html`<${Img} src=${localAsset(group, name)} class=${cx('lsprite', cls)} fallback=${fallback} />`;
}

/**
 * Rich text (official markup) → spans. Newlines become <br>.
 * @param {{ text: unknown, class?: string, as?: string }} props
 */
export function RichText({ text, class: cls, as = 'span' }) {
  const segs = useMemo(() => parseRichText(text), [text]);
  const Tag = as;
  return html`<${Tag} class=${cx('rt', cls)}>${segs.map((s, i) => (s.br
    ? html`<br key=${i} />`
    : s.cls.length || s.term
      ? html`<span key=${i} class=${cx(s.cls.map((c) => rtClassName(c)), s.term && 'rt-term')}>${s.text}</span>`
      : s.text))}<//>`;
}

/** The heads a description opens with to name its effect: the Chinese 【…】 and the [ … ] the other languages' tables write. */
const nameHeads = (/** @type {string} */ name) => [`【${name}】`, `[${name}]`];

/**
 * Does a description already name `name` as its 【…】 / [ … ] head? (data/i18n: the Korean and English descriptions open
 * with 「[집중 케어]」 / 「[Intensive Monitoring]」, the Chinese with 【重点监护】.)
 * @param {unknown} text @param {unknown} name
 */
export function namesHead(text, name) {
  if (typeof name !== 'string' || !name) return false;
  const s = String(text ?? '');
  return nameHeads(name).some((h) => s.includes(h));
}

/**
 * A description without the 【name】 / [name] head it opens with — for a view that already shows `name` as its title, so
 * the name is not said twice (a strategy's 「协力共进」 title over 「【协力共进】第8、10…」). A head that is not exactly the
 * name stays: 规程's stage heads carry the level (「【溃心领域-1级】」).
 * @param {unknown} text @param {unknown} name
 */
export function withoutNameHead(text, name) {
  const s = String(text ?? '');
  if (typeof name !== 'string' || !name) return s;
  const head = nameHeads(name).find((h) => s.startsWith(h));
  return head ? s.slice(head.length).replace(/^\s+/, '') : s;
}

/**
 * The 【effect】 head in front of a strategy's description, for a view titled with the strategy's own name (the strategy
 * select, the 队员信息 strategy window): '' when the text already opens with it (the Korean and English tables write
 * 「[집중 케어]」 / 「[Intensive Monitoring]」, so a 【…】 head in front of them said the name twice — namesHead).
 * @param {{ effectName?: string }} band @param {string} text
 */
export function bandEffectHead(band, text) {
  const n = band.effectName;
  return !n || namesHead(text, n) ? '' : `【${n}】`;
}

/**
 * A strategy's name over its text: the right HUD's 查看 detail (ui/bandSkill.js, the active 指令's stage) and the
 * 队员信息 strategy window (ui/playerDetail.js, a player's strategy) are this one panel (css/screens/game-panels.css
 * .bskill__detail; the window's larger letters are a modifier class of its own, css/player-detail.css .pdetail__look).
 * @param {{ name: string, text: string, head?: string, class?: string, [key: string]: unknown }} props
 *   text: rich text (a description's descRaw); head: plain text in front of it (bandEffectHead), one
 *   rich text with it (the HUD's markup as it was: one p.rt — .rt alone would collapse the text's line breaks); the rest goes on the
 *   panel (role, aria-label, pointer handlers — a ref does not reach it: Preact keeps a component's ref)
 */
export function BandTip({ name, text, head = '', class: cls, ...rest }) {
  return html`<div class=${cx('bskill__detail', cls)} ...${rest}>
    <b class="bskill__name">${name}</b>
    <${RichText} as="p" class="bskill__desc" text=${`${head}${text}`} />
  </div>`;
}

/**
 * Square unit thumbnail for a piece / chess / item / token / enemy: art + tier chip + elite frame.
 * @param {{ kind?: 'chess'|'item'|'token'|'enemy', id: string, golden?: boolean, size?: 'xs'|'sm'|'md'|'lg', tier?: number,
 *   showTier?: boolean, class?: string, dim?: boolean, badge?: unknown, title?: string, rec?: DataJson, skin?: string|null,
 *   ownSkin?: boolean, skinsOf?: Record<string, string>|null, plate?: boolean }} props
 *   `rec`: the chess record to draw instead of the data's (a 自选 piece's composed record — 0.2.0, gameLogic/diy.js; a
 *   补位 stand-in's — gameLogic/standIn.js: drawn with a small 「替补」 mark in the corner)
 *   `skin` / `ownSkin`: an operator drawn in a skin's avatar (ui/skins.js skinPic) — `skin` the one it wears, `ownSkin`
 *   this browser's choice for it (one's own operator); `skinsOf` another Doctor's published choice for it (ui/skins.js
 *   playerSkins — null with 其他玩家的皮肤 off); the default avatar without the skin data or that picture
 *   `plate`: false draws the picture alone, without this remake's tinted plate, tier border and cut corner — where the
 *   official view puts the avatar or the item icon on no plate of its own (the bond popup's member, the unit card's
 *   equipped item) or on a plate the screen draws itself (the equipment swap dialog's avatart_bg); callers pass false
 *   only while those official views are drawn (their art installed), the plate stays the look of the CSS fallback
 */
export function UnitThumb({ kind = 'chess', id, golden, size = 'md', tier, showTier = true, class: cls, dim = false, badge = null, title, rec = null, skin = null, ownSkin = false, skinsOf = null, plate = true }) {
  const m = data.get('assets');
  const sk = skinArt();
  let src = null;
  let name = '';
  let t = tier;
  let si = null;
  let skillIcon = null;
  if (kind === 'chess') {
    const c = rec || data.lookup('chess', id);
    si = rec && typeof rec.standInFor === 'string' && rec.standInFor ? rec : null;
    src = skinAvatarUrl(m, c, { skin, own: ownSkin, of: skinsOf }, sk);
    name = c?.name || '';
    t = t ?? c?.tier;
    golden = golden ?? !!c?.isGolden;
  } else if (kind === 'item') {
    const it = data.lookup('items', id);
    src = itemIconUrl(m, it);
    skillIcon = itemSkillIconUrl(m, it);
    name = it?.name || '';
    t = t ?? it?.tier;
    golden = golden ?? !!it?.isGolden;
  } else if (kind === 'token') {
    const tk = data.lookup('tokens', id);
    src = tokenAvatarUrl(m, id);
    name = tk?.name || '';
  } else if (kind === 'enemy') {
    const e = data.lookup('enemies', id);
    src = enemyIconUrl(m, id);
    name = e?.name || '';
  }
  const glyph = [...(name || '?')][0] || '?';
  return html`<span class=${cx('uthumb', `uthumb--${size}`, `uthumb--${kind}`, !plate && 'uthumb--bare', skillIcon && 'has-skill-icon', golden && 'is-golden', dim && 'is-dim', t && `uthumb--t${Math.max(1, Math.min(6, t | 0))}`, cls)}
      title=${title ?? name} style=${skillIcon ? `--uthumb-skill:url("${skillIcon}")` : null}>
    <span class="uthumb__art">
      <${Img} src=${src} fallback=${html`<span class="uthumb__glyph">${glyph}</span>`} />
    </span>
    ${showTier && t && kind !== 'enemy' && kind !== 'token' ? html`<${TierChip} tier=${t} golden=${golden} size="sm" class="uthumb__tier" />` : null}
    ${kind === 'token' ? html`<span class="uthumb__tag">${tr('召唤')}</span>` : null}
    ${si ? html`<span class="uthumb__si" data-standin=${si.charId} aria-hidden="true">${tr('替补')}</span>` : null}
    ${badge}
  </span>`;
}

/**
 * The thumbnail of an operator as it fielded, from a row that names its chess id (`u.id`) and what it fielded as: a 自选
 * slot (`u.diy`, the pick) draws its operator; a 补位 piece (`u.standInFor`) its stand-in, with the small 「替补」 mark —
 * the title names the chess it fielded for; a summon row (`u.kind` 'token') its summon. 规程's leader ranking (m.public
 * leaderTop rows) draws through it, the settlement through FieldedCell below: a bare UnitThumb of a 自选
 * slot id draws the slot record, whose art is none (its glyph 「선」). `ownSkin` / `skinsOf` as UnitThumb.
 * @param {{ u: { id: string, kind?: string, diy?: Bag | null, golden?: boolean, tier?: number, [key: string]: unknown }, size?: string,
 *   ownSkin?: boolean, skinsOf?: Record<string, string>|null }} props
 */
export function FieldedThumb({ u, size = 'sm', ownSkin = false, skinsOf = null }) {
  const { chess, si, own } = u.kind === 'token' ? { chess: null, si: null, own: null } : fieldedRecord(u);
  return html`<${UnitThumb} kind=${u.kind === 'token' ? 'token' : 'chess'} id=${u.id} golden=${u.golden} tier=${u.tier} size=${size} rec=${own}
    ownSkin=${ownSkin} skinsOf=${skinsOf} title=${si ? tr('{name}（{note}）', { name: si.name, note: standInForText(chess.name) }) : undefined} />`;
}

/**
 * An operator's cell as the teammates dialog draws it (autochess_player_detail_chess_item: the portrait 56 in the frame 64,
 * a golden piece's frame orange, the tier numeral in the corner), sized by `--avfr` (css/player-detail.css). The frame's
 * art is `--pd-frame` on an ancestor (ui/playerDetail.js avatarFrameVar). Shared by that dialog, the round damage rows and
 * the settlement; `children`: what the caller lays over the portrait.
 * @param {{ src: string | null, name?: string, golden?: boolean, tier?: number | null, title?: string, class?: string, children?: unknown }} props
 */
export function OperatorCell({ src, name = '', golden = false, tier = null, title, class: cls, children = null }) {
  return html`<span class=${cx('avfr', cls, golden && 'is-golden')} title=${title}>
    <span class="avfr__av"><${Img} src=${src} fallback=${html`<b class="avfr__glyph">${[...(name || '?')][0]}</b>`} /></span>
    <i class="avfr__fr" aria-hidden="true"></i>
    ${children}
    ${tier ? html`<b class="avfr__rk num">${TIER_NUMERALS[Math.max(1, Math.min(6, tier | 0))]}</b>` : null}
  </span>`;
}
const TIER_NUMERALS = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ'];

/**
 * FieldedThumb's row (`u`) in the OperatorCell: the settlement's lineups and charts.
 * @param {Pick<Parameters<typeof FieldedThumb>[0], 'u' | 'ownSkin' | 'skinsOf'>} props
 */
export function FieldedCell({ u, ownSkin = false, skinsOf = null }) {
  if (u.kind === 'token') {
    const name = data.lookup('tokens', u.id)?.name || '';
    return html`<${OperatorCell} src=${tokenAvatarUrl(data.get('assets'), u.id)} name=${name} title=${name} />`;
  }
  const { chess, rec, si } = fieldedRecord(u);
  const name = rec?.name || '';
  return html`<${OperatorCell} src=${rec ? skinAvatarUrl(data.get('assets'), rec, { own: ownSkin, of: skinsOf }) : null} name=${name} golden=${!!u.golden} tier=${u.tier ?? rec?.tier}
    title=${si ? tr('{name}（{note}）', { name: si.name, note: standInForText(chess.name) }) : name}>
    ${si ? html`<span class="avfr__si" data-standin=${si.charId} aria-hidden="true">${tr('替补')}</span>` : null}
  <//>`;
}

/** What a fielded row draws: its 自选 pick's record, its 补位 stand-in's (`si`), else the chess. @param {{ id: string, diy?: Bag | null, standInFor?: unknown }} u */
function fieldedRecord(u) {
  const chess = data.lookup('chess', u.id);
  const backups = data.get('backups');
  const dr = u.diy && chess ? diyRecordFor(chess, u.diy, { chess: data.get('chess'), backups }) : null;
  const si = !dr && chess ? cardStandIn(chess, { unit: u, backups }) : null;
  return { chess, rec: dr || si || chess, si, own: dr || si };
}

/**
 * The avatar picture of a fielded unit drawn by id (FieldedThumb's `u`: a 自选 slot's pick, a 补位 stand-in, else the
 * chess), in the skin the viewer's settings give it — for a picture without the thumb's frame and tier (规程's elite
 * bubble, ui/statusBubbles.js). Null without art.
 * @param {{ id: string, diy?: { charId: string, skillIndex?: number, uniEquipId?: string|null } | null, standInFor?: string|null }} u
 * @param {{ ownSkin?: boolean, skinsOf?: Record<string, string> | null }} [worn]
 * @returns {string|null}
 */
export function fieldedAvatarUrl(u, { ownSkin = false, skinsOf = null } = {}) {
  const { rec } = fieldedRecord(u);
  if (!rec) return null;
  return skinAvatarUrl(data.get('assets'), rec, { own: ownSkin, of: skinsOf });
}

/**
 * A regular gear centred in the 24×24 box (even-odd path): `teeth` trapezoid teeth (width tipW at the tip circle
 * rTip, rootW at the root circle rRoot; the first one straight up), arcs along both circles, and a round hole. The
 * settings button's gear (user playtest #5 item 8): the hand-written path it replaces had teeth of different sizes
 * and spacing on a rim that was not round (it bulged at 9 o'clock and was cut flat elsewhere) — a deformed icon.
 * @param {{ teeth?: number, rTip?: number, rRoot?: number, tipW?: number, rootW?: number, rHole?: number }} [o]
 */
export function gearPath({ teeth = 8, rTip = 10, rRoot = 7.4, tipW = 3.2, rootW = 4.4, rHole = 3.3 } = {}) {
  const c = 12;
  const f = (/** @type {number} */ v) => String(Math.round(v * 100) / 100 + 0);
  const pt = (/** @type {number} */ a, /** @type {number} */ r) => `${f(c + r * Math.cos(a))} ${f(c + r * Math.sin(a))}`;
  const at = Math.asin(tipW / 2 / rTip), ar = Math.asin(rootW / 2 / rRoot), step = (2 * Math.PI) / teeth;
  let d = `M${pt(-Math.PI / 2 - ar, rRoot)}`;
  for (let i = 0; i < teeth; i++) {
    const t = -Math.PI / 2 + i * step;
    d += `L${pt(t - at, rTip)}A${f(rTip)} ${f(rTip)} 0 0 1 ${pt(t + at, rTip)}L${pt(t + ar, rRoot)}`
      + `A${f(rRoot)} ${f(rRoot)} 0 0 1 ${pt(t + step - ar, rRoot)}`;
  }
  return `${d}ZM${f(c)} ${f(c - rHole)}A${f(rHole)} ${f(rHole)} 0 1 0 ${f(c)} ${f(c + rHole)}`
    + `A${f(rHole)} ${f(rHole)} 0 1 0 ${f(c)} ${f(c - rHole)}Z`;
}

/** Extra 24×24 glyphs used by the in-match HUD (original shapes). */
export const GLYPHS = Object.freeze({
  gear: gearPath(),
  eye: 'M12 5c5 0 9 4.5 10 7-1 2.5-5 7-10 7S3 14.5 2 12c1-2.5 5-7 10-7zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  emote: 'M8.2 2h7.6L22 8.2v7.6L15.8 22H8.2L2 15.8V8.2zM8.5 8.5v3h2v-3zm5 0v3h2v-3zM7.8 14.2a5.5 5.5 0 0 0 8.4 0l-1.5-1.3a3.5 3.5 0 0 1-5.4 0z',
  dp: 'M13 2 4 13.5h6.2L9 22l11-12.5h-6.4z',
  skull: 'M12 2a8.5 8.5 0 0 0-5 15.4V21h3v-2h1v2h2v-2h1v2h3v-3.6A8.5 8.5 0 0 0 12 2zM8.5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
  sell: 'M12 2 3 7v10l9 5 9-5V7zm-1 5h2v2.1c1.3.3 2.3 1.2 2.4 2.4h-2c-.1-.4-.6-.7-1.4-.7-.9 0-1.3.3-1.3.7 0 .4.3.6 1.6.9 1.9.4 3.2 1 3.2 2.6 0 1.2-1 2.1-2.5 2.4V19h-2v-1.6c-1.4-.3-2.5-1.2-2.6-2.6h2c.1.5.7.9 1.6.9 1 0 1.5-.3 1.5-.8 0-.4-.4-.6-1.8-.9-1.8-.4-3-1-3-2.5 0-1.2 1-2 2.3-2.3z',
  trash: 'M9 2h6l1 2h4v2H4V4h4zM5 7h14l-1.2 15H6.2zm4 3v9h2v-9zm4 0v9h2v-9z',
  back: 'M10 5 3 12l7 7 1.4-1.4L6.8 13H21v-2H6.8l4.6-4.6z',
  flag: 'M5 2h2v20H5zm3 1h11l-2.5 4.5L19 12H8z',
  target: 'M11 2h2v3.1A7 7 0 0 1 18.9 11H22v2h-3.1A7 7 0 0 1 13 18.9V22h-2v-3.1A7 7 0 0 1 5.1 13H2v-2h3.1A7 7 0 0 1 11 5.1zm1 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
});

/** Extra HUD glyph. @param {{ name: string, class?: string, title?: string }} props */
export function GIcon({ name, class: cls, title }) {
  const d = /** @type {Record<string, string>} */ (GLYPHS)[name];
  if (!d) return html`<${Icon} name=${name} class=${cls} title=${title} />`;
  return html`<svg class=${cx('icon', cls)} viewBox="0 0 24 24" width="1em" height="1em" aria-hidden=${title ? undefined : 'true'} focusable="false">
    ${title ? html`<title>${title}</title>` : null}<path d=${d} fill-rule="evenodd" /></svg>`;
}

/**
 * Green LP tower + number. `pending` (> 0): the loss the running battle's leaks will cost at settlement (user
 * playtest #3 item 2) — a −N tick after the number that pops again on every change (keyed); the number itself stays the
 * settled value until the settlement lands, like the client's HUD (`AutoChessBattleUIPlayerInfoView`: `_playerHpText` is
 * the synced player HP, `_lostHpText` the battle's `lostHpDisplay` beside it — no `hp − lost` anywhere; upstream #479);
 * `note` a small tag after it (联防中); `tip` the title text. `plate: false` keeps the pending state (`is-pending`, the
 * tint) without the −N tick (a 联防 team row whose ×N tag already reads the same number); `tint` draws the icon as a mask
 * of icon_hp so CSS can colour it (the team rows: the official player_status_item's normal / tweening HP colours).
 * @param {{ value: unknown, size?: 'sm'|'md'|'lg', class?: string, tone?: string|null, pending?: number, note?: string|null, tip?: string|null,
 *   plate?: boolean, tint?: boolean }} props
 */
export function LpTower({ value, size = 'md', class: cls, tone, pending = 0, note = null, tip = null, plate = true, tint = false }) {
  const lp = typeof value === 'number' && Number.isFinite(value) ? value : null;
  const p = lp != null && Number(pending) > 0 ? Math.min(lp, Math.trunc(Number(pending))) : 0;
  const mask = tint ? uiUrl(data.get('assets'), 'hudPanel/icon_hp') : null;
  return html`<span class=${cx('lp', `lp--${size}`, tone && `lp--${tone}`, p > 0 && 'is-pending', p > 0 && plate && 'has-pend', cls)} title=${tip || tr('目标生命值')}
      data-pending=${p > 0 ? p : null}>
    ${mask ? html`<span class="lp__icon lp__icon--tint" style=${`--lp-icon:url("${mask}")`} aria-hidden="true"></span>`
      : html`<${Sprite} k="hudPanel/icon_hp" class="lp__icon" fallback=${html`<${Icon} name="rook" class="lp__icon" />`} />`}
    <b class="num lp__val">${lp != null ? Math.max(0, lp) : '--'}</b>
    ${p > 0 && plate ? html`<span key=${p} class="lp__pend num" aria-label=${tr('结算时扣除 {p}', { p })}>−${p}</span>` : null}
    ${note ? html`<span class="lp__note">${note}</span>` : null}
  </span>`;
}

/** Coin glyph (three stacked gold triangles). @param {{ class?: string }} props */
export function CoinGlyph({ class: cls }) {
  return html`<svg class=${cx('coin-glyph', cls)} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3.5 16.2 10H7.8z" /><path d="M7 11.5 11.2 18H2.8z" /><path d="M17 11.5 21.2 18h-8.4z" />
  </svg>`;
}

/** Bond glyph image (white mask tinted by CSS) or first-letter fallback. @param {{ bondId: string, class?: string }} props */
export function BondGlyph({ bondId, class: cls }) {
  const b = data.lookup('bonds', bondId);
  const src = bondIconUrl(data.get('assets'), bondId);
  return html`<span class=${cx('bglyph', cls)} title=${b?.name || bondId}>
    <${Img} src=${src} onLoad=${natSizeVars /* local patch */} fallback=${html`<span class="bglyph__txt">${[...(b?.name || '?')][0]}</span>`} />
  </span>`;
}

/** Band (strategy) icon. @param {{ bandId: string | null | undefined, class?: string, size?: string }} props */
export function BandIcon({ bandId, class: cls, size = 'md' }) {
  const b = data.lookup('bands', bandId);
  return html`<span class=${cx('bandicon', `bandicon--${size}`, cls)} title=${b?.name || ''}>
    <${Img} src=${bandIconUrl(data.get('assets'), bandId)} fallback=${html`<span class="bandicon__txt">${[...(b?.name || '?')][0]}</span>`} />
  </span>`;
}

/**
 * Seat-coloured player avatar: band icon when a band is picked, else glyph/robot.
 * @param {{ player: { bandId?: string|null, name?: string, isBot?: boolean, playerId?: string, alive?: boolean, status?: string, seat?: number,
 *   connected?: boolean, [key: string]: unknown } | null | undefined, size?: 'sm'|'md', self?: boolean, class?: string }} props
 */
export function PlayerAvatar({ player, size = 'md', self = false, class: cls }) {
  const src = player?.bandId ? bandIconUrl(data.get('assets'), player.bandId) : null;
  const glyph = [...(player?.name || '').trim()][0] || '?';
  // chat faction (local patch): replaces the letter; with a strategy icon, a small badge in its bottom-right corner
  const faction = useSeatFaction(player?.isBot ? null : player?.playerId);
  // a player who left is eliminated too (alive false): the door, not the cross over it
  const left = player?.status === 'left';
  const dead = !left && (player?.alive === false || player?.status === 'dead');
  const hue = seatHue(player?.seat ?? 0);
  return html`<span class=${cx('pavatar', `pavatar--${size}`, self && 'is-self', dead && 'is-dead', left && 'is-left', player?.isBot && 'is-bot',
      player?.connected === false && !player?.isBot && 'is-offline', cls)} style=${`--seat-hue:${hue}`}>
    <span class="pavatar__img">
      <${Img} src=${src} fallback=${player?.isBot ? html`<${Icon} name="robot" class="pavatar__bot" />`
        : faction ? html`<${FactionGlyph} f=${faction} name=${player?.name} fallback=${html`<span class="pavatar__glyph">${glyph}</span>`} />`
        : html`<span class="pavatar__glyph">${glyph}</span>`} />
    </span>
    ${src && faction ? html`<span class="pavatar__fac" title=${faction.name}><${FactionIcon} f=${faction} class="pavatar__facico" /></span>` : null}
    ${dead ? html`<span class="pavatar__x" aria-label=${tr('已淘汰')}><${Icon} name="close" /></span>` : null}
    ${left ? html`<span class="pavatar__door" aria-label=${tr('已离开')}><${Icon} name="exit" /></span>` : null}
  </span>`;
}
