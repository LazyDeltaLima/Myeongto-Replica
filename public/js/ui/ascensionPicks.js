// ui/ascensionPicks.js — how a 临界 match's enemy cards and relics are drawn wherever they show (feat, maintainer decisions
// 2026-12-21 … 2026-12-24; docs/rules/ui.md 「임계 고르기 화면」): the grade marks, the picture cell, and the texts. The records are
// shared/ascensionCards.js and shared/ascensionRelics.js, by id; a card's text is made from its rule's numbers here.
// The grade is never a word: its colour (theme.css --grade-1 … 3, set as --grade by `data-grade`) and how many of the
// three slanted bars are filled. Looks: css/screens/game-panels.css 「临界 picks」; both parts are sized by the font size /
// box of the place that shows them.
// In the match (docs/rules/ui.md 「임계 판 안 표시」): heldPicks reads what a player holds now, PickRow is its row of the
// active-effects list — the list's own row (ui/effectsList.js), also what a cell of the 队员信息 dialog opens.

import { html } from './components.js';
import { Img, GIcon } from './gameComponents.js';
import { enemyIconUrl, uiUrl } from '../assetUrls.js';
import { enemyTypeName, isSoloMatch } from './gameLogic.js';
import { data, artUrls } from '../data.js';
import { N_, t } from '../../../shared/i18n.js';
import { ASCENSION_GRADES, ASCENSION_PICKS, FROST_ELITE, KEEP_HP_CAP, LEADER_COUNT, LEADER_HP, ONE_KIND_COUNT, eliteRuleTypes, enemyCard, leaderShare, pickPlaysIn } from '../../../shared/ascensionCards.js';
import { ENEMY_RELIC_COOP_NOTE, ascensionRelic, relicDescParams } from '../../../shared/ascensionRelics.js';

/** @import { EliteRule, EnemyCard, GrantRule } from '../../../shared/ascensionCards.js' */
/** @import { AscensionRelic } from '../../../shared/ascensionRelics.js' */

/** The official enemy-effect emblem (the effect icon of the official enemy cards), white: drawn as a mask in the grade's colour. */
const EMBLEM = 'buffIcon/icon_enemy_debuff';

/** A ratio in percent, without its sign (the text says which way it goes). @param {number} v */
const pct = (v) => Math.round(Math.abs(v) * 1000) / 10;

/**
 * Who a 赋予 card's effect goes to. The cards go by the wave's three classes of actions (server/match/waves.js GRANT_SLOTS), not by
 * the 精英 mark of an enemy's own record, so no text here says 精英 (docs/rules/ui.md 「임계 고르기 화면」); where the words do not tell
 * the enemies, they name the preview's mark.
 * @type {Readonly<Record<GrantRule['who'], string>>}
 */
const WHO = Object.freeze({ elite: N_('部分敌人（预览中标为「赋予」）'), eliteGround: N_('部分地面敌人（预览中标为「赋予」）'), normalElite: N_('特训敌人以外的敌人'), all: N_('所有敌人（被替换为鸭爵等的敌人除外）') });

/** A 赋予 card's effect in words. @type {Readonly<Record<GrantRule['grant'], (r: GrantRule) => string>>} */
const GRANT_TEXT = Object.freeze({
  delay: ({ radius = 0, value = 0 }) => t('周围{radius}格内的干员攻击速度-{value}%（该敌人被沉默时解除）', { radius, value: pct(value) }),
  stealth: () => t('未被阻挡时隐匿'),
  regen: ({ value = 0 }) => t('每秒回复{value}生命值', { value }),
  defUp: ({ radius = 0, value = 0 }) => t('周围{radius}格内的其他敌人防御力+{value}（该敌人被沉默时解除）', { radius, value }),
  resUp: ({ radius = 0, value = 0 }) => t('周围{radius}格内的其他敌人法术抗性+{value}（该敌人被沉默时解除）', { radius, value }),
  dodge: ({ value = 0 }) => t('物理和法术闪避+{value}%', { value: pct(value) }),
  refraction: ({ value = 0 }) => t('法术抗性+{value}（被沉默时解除）', { value }),
  bleed: ({ value = 0, duration = 0 }) => t('攻击的目标在{duration}秒内每秒受到{value}法术伤害（闪避时同样生效，受到治疗时解除）', { value, duration }),
  revenge: ({ value = 0, hpBelow = 0 }) => t('生命值不高于{hp}%时攻击力+{value}%', { hp: pct(hpBelow), value: pct(value) }),
});

/**
 * An 编成 card's text with what it does instead in the rounds of a 特训敌人 type that weakens it (shared/ascensionCards.js
 * eliteRuleTypes) and in those of one 特训敌人 (`at`), the ones that do the same named together. A type that only lets the
 * count shrink stands in the card's own words (ruleText).
 * @param {string} text @param {EliteRule} rule @returns {string}
 */
function withTypeRounds(text, rule) {
  const types = eliteRuleTypes(rule).filter(({ rule: there }) => there.share !== rule.share).map(({ type }) => type);
  const out = types.length ? inTypeRounds(text, types, t('最低阶的敌人不变')) : text;
  // a season without the enemy has no such round
  const names = Object.keys(rule.at ?? {}).flatMap((key) => data.lookup('enemies', key)?.name ?? []);
  return names.length ? t('{text}。特训敌人为{types}时{change}', { text: out, types: names.join(t('、')), change: t('仅四分之一最低阶的敌人替换为高一阶的敌人') }) : out;
}

/** `text` with what happens instead in the rounds of the 特训敌人 types. @param {string} text @param {string[]} types @param {string} change */
function inTypeRounds(text, types, change) {
  return t('{text}。特训敌人为{types}时{change}', { text, types: typeNames(types), change });
}

/** The names of 特训敌人 types, as a list. @param {string[]} types */
const typeNames = (types) => types.map((type) => enemyTypeName(data.get('factions')?.types?.[type]?.name ?? type)).join(t('、'));

/** `text` and one sentence more. @param {string} text @param {string} more */
const andSo = (text, more) => t('{text}。{more}', { text, more });

/**
 * A card's text with what it does in the leader rounds (docs/rules/sim.md 「리더 라운드의 카드」): the third pick's to the
 * escorts (shared/ascensionCards.js escortRule), any card's to the leaders' HP (LEADER_HP).
 * @param {EnemyCard} card @param {string} text @param {boolean} solo
 */
function withLeaderRounds({ pick, grade, rule, notIn }, text, solo) {
  const hp = leaderShare({ pick, grade }, solo);
  const hpText = !hp ? '' : solo ? t('领袖生命值+{value}%', { value: pct(hp) }) : t('领袖生命值+{value}%（全队平均）', { value: pct(hp) });
  if (!pickPlaysIn(pick, 0, true)) return hpText ? andSo(text, hpText) : text;
  const escorts = escortText(rule, solo);
  const out = andSo(text, hpText ? t('首领回合：{escorts}，{hp}', { escorts, hp: hpText }) : t('首领回合：{escorts}', { escorts }));
  if (rule.kind !== 'grant' || rule.grant !== 'delay') return out;
  const at = { types: typeNames([...notIn]), enemy: data.lookup('enemies', FROST_ELITE)?.name || FROST_ELITE };
  const more = LEADER_HP.delay[grade];
  return andSo(out, more ? t('特训敌人为{types}或护卫中有{enemy}时，对护卫无效，领袖生命值+{value}%', { ...at, value: pct(hp + more) }) : t('特训敌人为{types}或护卫中有{enemy}时，对护卫无效', at));
}

/** What a card of the third pick does to the escorts of a leader round. @param {EnemyCard['rule']} rule @param {boolean} solo */
function escortText(rule, solo) {
  if (rule.kind === 'elite' && !rule.chain) return t('改为增加1名护卫');
  if (rule.kind === 'raid' && rule.mode === 'swap') return t('改为增加1名{name}', { name: data.lookup('enemies', rule.enemy)?.name || rule.enemy });
  if (rule.kind === 'count') return t('护卫增加{from}~{to}名', LEADER_COUNT);
  return solo || rule.kind === 'raid' ? t('对护卫同样适用') : t('仅适用于先经过自己半场的护卫');
}

/**
 * What an enemy card does, from its rule, and in the leader rounds, whose HP share differs in co-op; `enemy` is the official description of the enemy a 来袭 card brings (the enemy
 * record's own text), null for any other card.
 * @param {EnemyCard} card @param {{ solo: boolean }} o @returns {{ text: string, enemy: string | null }}
 */
export function enemyCardText(card, { solo }) {
  const { text, enemy } = ruleText(card);
  return { text: withLeaderRounds(card, text, solo), enemy };
}

/** What a card does in its own rounds. @param {EnemyCard} card @returns {{ text: string, enemy: string | null }} */
function ruleText({ rule }) {
  switch (rule.kind) {
    case 'count': return { text: Object.entries(rule.inType ?? {}).reduce((s, [type, there]) => inTypeRounds(s, [type], t('通常增加{from}~{to}名', { from: there.from, to: there.to })),
      t('每回合敌人通常增加{from}~{to}名（{least}~{most}名，预览中标为「追加」）', { from: rule.from, to: rule.to, least: rule.least, most: rule.most })), enemy: null };
    case 'elite': {
      if (rule.chain) {
        return { text: withTypeRounds(t('半数最低阶的敌人替换为高一阶的敌人，中间阶的敌人替换为特训敌人（数量相应调整，高一阶为同种敌人时不变）'), rule), enemy: null };
      }
      const shrinks = eliteRuleTypes(rule).filter((x) => x.rule.share === rule.share).map((x) => x.type);
      const text = withTypeRounds(rule.keep
        ? t('半数最低阶的敌人替换为高一阶的敌人（数量不减少，特训敌人为{types}或敌人总生命值超过原来的{hp}%时相应调整）', { types: typeNames(shrinks), hp: pct(KEEP_HP_CAP) })
        : t('半数最低阶的敌人替换为高一阶的敌人（数量相应调整）'), rule);
      return { text: t('{text}。没有可替换的敌人时增加{from}~{to}名', { text, from: ONE_KIND_COUNT.from, to: ONE_KIND_COUNT.to }), enemy: null };
    }
    case 'raid': {
      const rec = data.lookup('enemies', rule.enemy);
      const name = rec?.name || rule.enemy;
      return { text: rule.mode === 'add' ? t('额外出现{count}名{name}', { count: rule.count, name }) : t('部分普通敌人替换为{name}（预览中标为「换入」）', { name }), enemy: rec?.desc || null };
    }
    default: return { text: t('赋予{who}：{effect}', { who: t(WHO[rule.who]), effect: GRANT_TEXT[rule.grant](rule) }), enemy: null };
  }
}

/**
 * A 赋予 card on an enemy, for the enemy's detail card and the 敌方情报 list (docs/rules/ui.md 「임계 적 미리보기」): the
 * card's name (「赋予：迟滞」) and what the effect does, without whom it goes to; null for any other id.
 * @param {unknown} id a card id (m.private.nextEnemies `grant`, a battle unit's `grant`) @returns {{ name: string, text: string } | null}
 */
export function grantText(id) {
  const card = enemyCard(id);
  return card?.rule.kind === 'grant' ? { name: t(card.name), text: GRANT_TEXT[card.rule.grant](card.rule) } : null;
}

/**
 * The card that plays in the round, as a band at the bottom of the enemy preview (the pen camera): its picture, name,
 * grade, rounds and what it does — the words of the active-effects row (PickRow), on the list's plate. Hookless; nothing
 * for an unknown id. `solo`: a solo match (enemyCardText); `worth`: the line under it (HeldPicks `leaderHp`).
 * @param {{ id: string | null | undefined, solo?: boolean, worth?: string | null }} props
 */
export function PenCardBand({ id, solo = false, worth = null }) {
  const card = enemyCard(id);
  if (!card) return null;
  return html`<div class="penband" data-pick=${card.id} role="note">
    <${PickArt} kind="enemyCard" id=${card.id} class="penband__art" />
    <div class="penband__text">
      <p class="penband__head"><b class="penband__name">${t(card.name)}</b><${GradeMark} grade=${card.grade} class="penband__grade" />
        <span class="penband__kind">${enemyCardRounds(card)}</span></p>
      <p class="penband__desc">${enemyCardText(card, { solo }).text}</p>
      ${worth ? html`<p class="penband__now">${worth}</p>` : null}
    </div>
  </div>`;
}

/** The rounds a card plays in (「4-6回合」). @param {EnemyCard} card */
export function enemyCardRounds(card) {
  const { round, to } = ASCENSION_PICKS[card.pick - 1];
  return t('第{from}-{to}回合', { from: round, to });
}

/**
 * What a relic does; `note` is the co-op rule of a relic that weakens the enemies (maintainer decision 2026-12-23), null alone.
 * @param {AscensionRelic} relic @param {{ solo: boolean }} o @returns {{ text: string, note: string | null }}
 */
export const relicText = (relic, { solo }) => ({ text: t(relic.desc, relicDescParams(relic)), note: relic.weakensEnemies && !solo ? t(ENEMY_RELIC_COOP_NOTE) : null });

/** The grade's three slanted bars, as many filled as the grade. One font size high. @param {{ grade: number, class?: string }} props */
export function GradeMark({ grade, class: cls = '' }) {
  return html`<span class=${`gmark ${cls}`} data-grade=${grade} aria-hidden="true">${ASCENSION_GRADES.map((g) => html`<i key=${g} class=${g <= grade ? 'is-on' : ''}></i>`)}</span>`;
}

/**
 * The first of `srcs` that loads, else the glyph.
 * @param {Array<string | null>} srcs @param {string} glyph
 */
const artOf = (srcs, glyph) => srcs.reduceRight((fallback, src) => html`<${Img} src=${src} fallback=${fallback} />`, html`<${GIcon} name=${glyph} />`);

/**
 * A relic's own picture without a frame: the local client's, else the copy downloaded from the public mirror (data.js
 * artUrls), the next one when a picture fails to load; the glyph without any.
 * @param {{ id: string }} props
 */
export const RelicArt = ({ id }) => artOf(artUrls('relic', id), 'bolt');

/**
 * The picture cell of an enemy card or a relic, framed in its grade's colour: the enemy of a 来袭 card, the official
 * enemy-effect emblem of any other card, the relic's own picture (RelicArt). The caller's class gives its size. Nothing for an unknown id.
 * @param {{ kind: string, id: string | null | undefined, class?: string }} props kind: 'enemyCard' | 'relic'
 */
export function PickArt({ kind, id, class: cls = '' }) {
  const relic = kind === 'relic' ? ascensionRelic(id) : null;
  const card = kind === 'enemyCard' ? enemyCard(id) : null;
  const rec = relic || card;
  if (!rec) return null;
  const m = data.get('assets');
  const emblem = card && card.rule.kind !== 'raid' ? uiUrl(m, EMBLEM) : null;
  const art = relic ? RelicArt({ id: relic.id }) : artOf([card?.rule.kind === 'raid' ? enemyIconUrl(m, card.rule.enemy) : null], 'target');
  return html`<span class=${`pickart ${cls}`} data-grade=${rec.grade}>${emblem ? html`<i class="pickart__emblem" style=${`--emblem:url("${emblem}")`}></i>` : art}</span>`;
}

/**
 * What a relic that adds up is worth now, in words and as the short figure of a picture's corner (null: 「已使用」 has no
 * figure); null for a relic without such a value. The number is the server's (m.private / m.public `relicNow`, server/sim/content/relics.js relicNow).
 * @typedef {{ stat?: string, value?: number, n?: number, max?: number, used?: boolean }} RelicNow
 * @param {RelicNow | null | undefined} now @returns {{ text: string, short: string | null } | null}
 */
export function relicNowText(now) {
  if (!now) return null;
  if (now.used) return { text: t('已使用'), short: null };
  const value = Number(now.value);
  const word = NOW_TEXT[/** @type {string} */ (now.stat)];
  if (!word || !Number.isFinite(value)) return null;
  const flat = now.stat === 'aspd';
  const text = t(word, { value: flat ? value : pct(value) });
  return { text: Number.isFinite(now.max) ? t('{text}（{n}/{max}次）', { text, n: now.n ?? 0, max: now.max }) : text,
    short: flat ? `+${value}` : `+${Math.round(value * 100)}%` };
}
/** `stat` of a relic's value now → its words. @type {Readonly<Record<string, string>>} */
const NOW_TEXT = Object.freeze({ aspd: N_('当前攻击速度+{value}'), atk: N_('当前攻击力+{value}%'), atkFinal: N_('当前最终攻击力+{value}%'), atkDef: N_('当前最终攻击力与防御力+{value}%') });

/**
 * What the cards make of the leaders' HP in the prep of a leader round, in words: alone the sum of the cards, in co-op the
 * mean of the players still in and the holder's own part. null when the leaders gain nothing and at any other time. The
 * numbers are the server's (`leaderHp` of m.public and of the holder, server/match/finalAssault.js leaderCardsMul).
 * @param {{ team: unknown, own: unknown, cards: number, solo: boolean, mine: boolean }} o `mine`: the viewer's own cards
 * @returns {string | null}
 */
function leaderHpText({ team, own, cards, solo, mine }) {
  if (typeof team !== 'number' || typeof own !== 'number' || !(team > 1)) return null;
  const value = pct(team - 1);
  if (solo) return t('当前领袖生命值+{value}%（{n}张卡合计）', { value, n: cards });
  const all = { value, own: pct(own - 1) };
  return mine ? t('当前领袖生命值+{value}%（存活全队平均，自己的卡+{own}%）', all) : t('当前领袖生命值+{value}%（存活全队平均，该博士的卡+{own}%）', all);
}

/**
 * What a player holds in a 临界 match now: the enemy card that plays in the round (the card of the last pick, through its
 * rounds; in a leaders' round — the Final Assault and the Hidden Core — the last pick's, on the escorts) and the relics,
 * each with its value now; `solo`: a solo match; `leaderHp`: the line of what the cards make of the leaders' HP
 * (leaderHpText), which stands under the card. null outside a 临界 match (the fields are absent) and for a player who holds nothing yet.
 * @typedef {{ card: EnemyCard | null, relics: Array<{ relic: AscensionRelic, now: RelicNow | null }>, size: number, solo: boolean, leaderHp: string | null }} HeldPicks
 * @param {Record<string, unknown> | null | undefined} holder m.private or a row of m.public players (`enemyCards`, `relics`, `relicNow`, `leaderHp`)
 * @param {{ round?: number, bossRound?: number, hiddenRound?: number, modeId?: string, leaderHp?: number } | null | undefined} pub
 * @param {{ mine?: boolean }} [o] `mine`: the holder is the viewer (false: a teammate whose board is on screen)
 * @returns {HeldPicks | null}
 */
export function heldPicks(holder, pub, { mine = true } = {}) {
  if (!holder || !Array.isArray(holder.enemyCards) || !Array.isArray(holder.relics)) return null;
  const round = Number(pub?.round);
  const leaders = round === pub?.bossRound || round === pub?.hiddenRound;
  const card = holder.enemyCards.map(enemyCard).find((c) => c && pickPlaysIn(c.pick, round, leaders)) ?? null;
  const nows = /** @type {Record<string, RelicNow>} */ (holder.relicNow && typeof holder.relicNow === 'object' ? holder.relicNow : {});
  const relics = holder.relics.map(ascensionRelic).filter((r) => !!r).map((relic) => ({ relic, now: nows[relic.id] ?? null }));
  const size = (card ? 1 : 0) + relics.length;
  const solo = isSoloMatch(pub);
  return size ? { card, relics, size, solo, leaderHp: leaderHpText({ team: pub?.leaderHp, own: holder.leaderHp, cards: holder.enemyCards.length, solo, mine }) } : null;
}

/**
 * The relics among a player's (`ids`: m.private.relics, a teammate's m.public players[].relics) that count as members of
 * the bond — their record's `bond` (shared/ascensionRelics.js) —, for the bond popup's relic row (ui/bondStrip.js).
 * @param {unknown} ids @param {string} bondId @returns {AscensionRelic[]}
 */
export const bondRelics = (ids, bondId) => (Array.isArray(ids) ? ids : []).map(ascensionRelic).filter((r) => !!r).filter((r) => r.bond === bondId);

/**
 * What a player took in a 临界 match, as the settlement shows it (docs/rules/ui.md 「임계 결산의 카드와 유물」): one entry
 * a pick (ASCENSION_PICKS), the enemy card and the relic taken at that pick's round — null for a pick the player never
 * reached (eliminated before it) and for an id this build does not know. null outside a 临界 match (the fields are absent).
 * @typedef {{ round: number, card: EnemyCard | null, relic: AscensionRelic | null }} TakenPick
 * @param {Record<string, unknown> | null | undefined} row a row of m.result players (`enemyCards`, `relics`: [{ id, round }])
 * @returns {TakenPick[] | null}
 */
export function takenPicks(row) {
  if (!row || !Array.isArray(row.enemyCards) || !Array.isArray(row.relics)) return null;
  const at = (/** @type {unknown[]} */ list, /** @type {number} */ round) => /** @type {{ id?: unknown } | undefined} */ (list.find((x) => !!x && typeof x === 'object' && /** @type {{ round?: unknown }} */ (x).round === round))?.id;
  const { enemyCards, relics } = row;
  return ASCENSION_PICKS.map(({ round }) => ({ round, card: enemyCard(at(enemyCards, round)), relic: ascensionRelic(at(relics, round)) }));
}

/**
 * A held card or relic as a row of the active-effects list (the official autochess_hud_buff_item, ui/effectsList.js): the
 * picture cell in its grade's colour, the name, the grade's bars, what it is (a card: with its rounds), what it does, and
 * under it a relic's value now or, for a card, `worth` (HeldPicks `leaderHp`). `round`: the round a relic was taken in, said after what it is (the settlement, where
 * the match is over). `solo`: a solo match, for a card (enemyCardText). Nothing for an unknown id.
 * @param {{ kind: string, id: string | null | undefined, now?: RelicNow | null, round?: number | null, solo?: boolean, worth?: string | null }} props kind: 'enemyCard' | 'relic'
 */
export function PickRow({ kind, id, now = null, round = null, solo = false, worth = null }) {
  const card = kind === 'enemyCard' ? enemyCard(id) : null;
  const relic = kind === 'relic' ? ascensionRelic(id) : null;
  const rec = card || relic;
  if (!rec) return null;
  const line = relic ? relicNowText(now)?.text : worth;
  return html`<li class="buffs__row buffs__row--pick" data-pick=${rec.id}>
    <span class="buffs__icon buffs__icon--pick"><${PickArt} kind=${kind} id=${rec.id} class="buffs__pickart" /></span>
    <div class="buffs__text">
      <p class="buffs__head"><b class="buffs__name">${t(rec.name)}</b><${GradeMark} grade=${rec.grade} class="buffs__grade" />
        <span class="buffs__kind">${card ? `${t('敌人强化卡')} / ${enemyCardRounds(card)}` : round ? `${t('藏品')} / ${t('第{round}回合获得', { round })}` : t('藏品')}</span></p>
      <p class="buffs__desc">${card ? enemyCardText(card, { solo }).text : relicText(/** @type {AscensionRelic} */ (relic), { solo: true }).text}</p>
      ${line ? html`<p class="buffs__now">${line}</p>` : null}
    </div>
  </li>`;
}
