// ui/ascensionPicks.js — how a 临界 match's enemy cards and relics are drawn wherever they show (feat, maintainer decisions
// 2026-12-21 … 2026-12-24; docs/rules/ui.md 「임계 고르기 화면」): the grade marks, the picture cell, and the texts. The records are
// shared/ascensionCards.js and shared/ascensionRelics.js, by id; a card's text is made from its rule's numbers here.
// The grade is never a word: its colour (theme.css --grade-1 … 3, set as --grade by `data-grade`) and how many of the
// three slanted bars are filled. Looks: css/screens/game-panels.css 「临界 picks」; both parts are sized by the font size /
// box of the place that shows them.

import { html } from './components.js';
import { Img, GIcon } from './gameComponents.js';
import { enemyIconUrl, uiUrl } from './assetUrls.js';
import { data, artUrls } from '../data.js';
import { N_, t } from '../../../shared/i18n.js';
import { ASCENSION_GRADES, ASCENSION_PICKS, enemyCard } from '../../../shared/ascensionCards.js';
import { ENEMY_RELIC_COOP_NOTE, ascensionRelic, relicDescParams } from '../../../shared/ascensionRelics.js';

/** @import { EnemyCard, GrantRule } from '../../../shared/ascensionCards.js' */
/** @import { AscensionRelic } from '../../../shared/ascensionRelics.js' */

/** The official enemy-effect emblem (the effect icon of the official enemy cards), white: drawn as a mask in the grade's colour. */
const EMBLEM = 'buffIcon/icon_enemy_debuff';

/** A ratio in percent, without its sign (the text says which way it goes). @param {number} v */
const pct = (v) => Math.round(Math.abs(v) * 1000) / 10;

/** Who a 赋予 card's effect goes to. @type {Readonly<Record<GrantRule['who'], string>>} */
const WHO = Object.freeze({ elite: N_('精英敌人'), eliteGround: N_('地面精英敌人'), normalElite: N_('普通敌人与精英敌人') });

/** A 赋予 card's effect in words. @type {Readonly<Record<GrantRule['grant'], (r: GrantRule) => string>>} */
const GRANT_TEXT = Object.freeze({
  delay: ({ radius = 0, value = 0 }) => t('周围{radius}格内的干员攻击速度-{value}%', { radius, value: pct(value) }),
  stealth: () => t('未被阻挡时隐匿'),
  regen: ({ value = 0 }) => t('每秒回复{value}生命值', { value }),
  defUp: ({ radius = 0, value = 0 }) => t('周围{radius}格内的其他敌人防御力+{value}', { radius, value }),
  resUp: ({ radius = 0, value = 0 }) => t('周围{radius}格内的其他敌人法术抗性+{value}', { radius, value }),
  dodge: ({ value = 0 }) => t('物理和法术闪避+{value}%', { value: pct(value) }),
  refraction: ({ value = 0 }) => t('法术抗性+{value}（被沉默时解除）', { value }),
  bleed: ({ value = 0, duration = 0 }) => t('攻击命中的目标在{duration}秒内每秒受到{value}法术伤害（受到治疗时解除）', { value, duration }),
  revenge: ({ value = 0, hpBelow = 0 }) => t('生命值不高于{hp}%时攻击力+{value}%', { hp: pct(hpBelow), value: pct(value) }),
});

/**
 * What an enemy card does, from its rule; `enemy` is the official description of the enemy a 来袭 card brings (the enemy
 * record's own text), null for any other card.
 * @param {EnemyCard} card @returns {{ text: string, enemy: string | null }}
 */
export function enemyCardText({ rule }) {
  switch (rule.kind) {
    case 'count': return { text: t('每组敌人额外出现{add}名（每组至多{max}名）', { add: rule.add, max: rule.max }), enemy: null };
    case 'elite': {
      const all = rule.share >= 1;
      if (rule.chain) {
        return { text: all ? t('普通敌人替换为精英敌人，精英敌人替换为特训敌人（数量按替换后的敌人调整）')
          : t('半数普通敌人替换为精英敌人，精英敌人替换为特训敌人（数量按替换后的敌人调整）'), enemy: null };
      }
      return { text: all ? t('所有普通敌人替换为精英敌人（数量按替换后的敌人调整）') : t('半数普通敌人替换为精英敌人（数量不减少）'), enemy: null };
    }
    case 'raid': {
      const rec = data.lookup('enemies', rule.enemy);
      const name = rec?.name || rule.enemy;
      return { text: rule.mode === 'add' ? t('额外出现{count}名{name}', { count: rule.count, name }) : t('一组普通敌人替换为一组{name}', { name }), enemy: rec?.desc || null };
    }
    default: return { text: t('赋予{who}：{effect}', { who: t(WHO[rule.who]), effect: GRANT_TEXT[rule.grant](rule) }), enemy: null };
  }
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
 * The picture cell of an enemy card or a relic, framed in its grade's colour: the enemy of a 来袭 card, the official
 * enemy-effect emblem of any other card, the relic's own picture (the local client's, else the copy downloaded from the
 * public mirror — data.js artUrls —, the next one when a picture fails to load; the glyph without any). The caller's
 * class gives its size. Nothing for an unknown id.
 * @param {{ kind: string, id: string | null | undefined, class?: string }} props kind: 'enemyCard' | 'relic'
 */
export function PickArt({ kind, id, class: cls = '' }) {
  const relic = kind === 'relic' ? ascensionRelic(id) : null;
  const card = kind === 'enemyCard' ? enemyCard(id) : null;
  const rec = relic || card;
  if (!rec) return null;
  const m = data.get('assets');
  const emblem = card && card.rule.kind !== 'raid' ? uiUrl(m, EMBLEM) : null;
  const srcs = relic ? artUrls('relic', relic.id) : [card?.rule.kind === 'raid' ? enemyIconUrl(m, card.rule.enemy) : null];
  const art = srcs.reduceRight((fallback, src) => html`<${Img} src=${src} fallback=${fallback} />`, html`<${GIcon} name=${relic ? 'bolt' : 'target'} />`);
  return html`<span class=${`pickart ${cls}`} data-grade=${rec.grade}>${emblem ? html`<i class="pickart__emblem" style=${`--emblem:url("${emblem}")`}></i>` : art}</span>`;
}
