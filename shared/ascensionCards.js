// shared/ascensionCards.js — the enemy cards of a 临界 match (feat, maintainer decisions 2026-12-12 … 2026-12-23; the
// official game has no such cards): the preps of rounds 4, 7 and 10 open with one card of every grade, and the one a player
// takes changes that player's own normal rounds until the next pick (rounds 4–6, 7–9, 10–13), never a 联防 wave. In the
// leader rounds (最终攻势, 隐秘核心) the card of the third pick plays on the escorts too (escortRule), and every card a player
// took makes the leaders' HP pool larger by its grade (leaderHpOf; maintainer decision 2026-12-26). What the round's 特训敌人
// type changes stands here too: the cards not offered over a round of a type (`notIn`) and the weaker rule an 编成 card
// plays in one (ruleInRound; maintainer decision 2026-12-25), or in the round of one 特训敌人 (`at`; maintainer decision 2027-01-01).
// One table: the server draws and plays the cards from it (server/match/match/ascension.js), the screens and the
// measurement tools read the same records. docs/rules/sim.md 「임계 세 회차의 카드」.
// Pure ESM: shared by the server and the browser.
//
// The grade (1 弱 · 2 中 · 3 强) is what the card was measured to cost in its own pick, so one effect may sit in another
// grade in another pick. It is internal: the screens show a colour, never a word (maintainer decision 2026-12-21).
// [ASSUMED·자료 없음: cards, grades and numbers are not the official game's — set on the maintainer's play model; the grants'
// values are the ones of the official enemies named below]

import { N_ } from './i18n.js';

/** The grades, weakest first: 1 弱, 2 中, 3 强 (a relic's 下 / 中 / 上 are the same numbers). */
export const ASCENSION_GRADES = Object.freeze(/** @type {const} */ ([1, 2, 3]));
/** @typedef {typeof ASCENSION_GRADES[number]} AscensionGrade */

/** The axes: 编成 (what the wave is made of), 来袭 (an enemy type joining it), 赋予 (an effect on its enemies). */
export const ENEMY_CARD_AXES = Object.freeze(/** @type {const} */ (['formation', 'raid', 'grant']));
/** @typedef {typeof ENEMY_CARD_AXES[number]} EnemyCardAxis */

/** The three picks: the round it comes before the prep of and the last normal round its card plays in. */
export const ASCENSION_PICKS = Object.freeze([
  Object.freeze({ round: 4, to: 6 }), Object.freeze({ round: 7, to: 9 }), Object.freeze({ round: 10, to: 13 }),
]);

/**
 * Seconds of the two steps of a pick in a timed match, each counted from its own start: a player's relic step starts when
 * its card is taken, whatever the others do (maintainer decision 2026-12-28).
 */
export const ASCENSION_PICK_SECONDS = Object.freeze({ enemyCard: 30, relic: 20 });

/** How often a player may draw the three relics of a pick again in one match (maintainer decision 2026-12-31). */
export const ASCENSION_RELIC_REROLLS = 1;

/** The pick (1–3) before the prep of `round`, 0 for none. @param {number} round */
export const ascensionPickOf = (round) => ASCENSION_PICKS.findIndex((p) => p.round === round) + 1;

/**
 * Is `round` one of the rounds the card of `pick` (1–3) plays in? `leaders`: it is a leader round, whose escorts the last
 * pick's card changes. @param {number} pick @param {number} round @param {boolean} [leaders]
 */
export const pickPlaysIn = (pick, round, leaders = false) => {
  if (leaders) return pick === ASCENSION_PICKS.length;
  const span = ASCENSION_PICKS[pick - 1];
  return !!span && round >= span.round && round <= span.to;
};

/**
 * What a card does to the wave.
 * (server/match/waves.js cardWave plays count / elite / raid; its grantSpawns marks the enemies of a grant and
 * server/sim/content/enemies/grants.js gives them the effect)
 *   count  `share` of the wave's placeholder actions below the count formula's own cap get `add` units more, up to that
 *          cap, which cardWave reads from the official table (generation.maxReplacedEnemyCount). `from`–`to`: how many units that is in a
 *          round of the card's pick — the narrowest range that holds three quarters of the rounds —, for the card's
 *          text only, which says the outcome and not the rule (an action is nothing a player sees; maintainer decision
 *          2026-12-24); `least`–`most`: the fewest and the most any round gains; test/match/ascension-cards.test.js holds them to what the waves give
 *          (test/ui/ascension-choice.test.js holds the two together)
 *   elite  that `share` of the normal (N / NF) actions spawns the round's elite instead — with the normal enemy's own
 *          count (`keep`, unless that makes the wave's HP more than KEEP_HP_CAP of what it was) or the official count
 *          formula (waves.js replacedCount); `chain`: the elite (E / EF) actions spawn the round's special enemy too; `at`:
 *          what differs in the round of a 特训敌人, by its key. A card without `chain` plays ONE_KIND_COUNT in a round whose
 *          normal and elite enemies are one
 *   raid   `add`: `count` units of `enemy` join the wave the way a bounty's do (`spots`: each [at, units] of them join the action
 *          that far through the wave's actions in time — 0.5 the middle one, 1 the last —, and walk its route); `swap`: `count` normal actions of the
 *          enemy's motion spawn it instead (the count by the formula), of the other motion in a round that has none
 *   grant  the enemies of `who` (elite: E / EF; eliteGround: E; normalElite: N / NF too; all: S / SF too) carry the effect `grant`
 *          (`inType`: another share, with its own `from`–`to`, in a round of a 特训敌人 type)
 * @typedef {{ kind: 'count', add: number, share: number, from: number, to: number, least: number, most: number,
 *   inType?: Readonly<Record<string, { share: number, from: number, to: number }>> }} CountRule
 * @typedef {{ kind: 'elite', share: number, keep: boolean, chain: boolean,
 *   at?: Readonly<Record<string, Readonly<{ share: number, chain: false }>>> }} EliteRule
 * @typedef {{ kind: 'raid', mode: 'add' | 'swap', enemy: string, count: number, spots?: readonly (readonly [at: number, units: number])[] }} RaidRule
 * @typedef {{ kind: 'grant', grant: keyof typeof GRANTS, who: 'elite' | 'eliteGround' | 'normalElite' | 'all', value?: number,
 *   radius?: number, duration?: number, hpBelow?: number, rangeOf?: string }} GrantRule
 * `notIn`: the 特训敌人 types of a round the card is not offered over — one such round in its pick is enough
 * (server/match/match/ascension.js enemyCardPool)
 * `room`: the matches a card is offered in — 'solo' or 'coop' for a card whose numbers differ in co-op (inRooms), null for both
 * @typedef {{ id: string, pick: number, grade: AscensionGrade, axis: EnemyCardAxis, name: string,
 *   rule: CountRule | EliteRule | RaidRule | GrantRule, notIn: readonly string[], room: 'solo' | 'coop' | null }} EnemyCard
 */

/** Is `card` one of a solo match (`solo`) or of a co-op one? @param {Pick<EnemyCard, 'room'>} card @param {boolean} solo */
export const cardOfRoom = ({ room }, solo) => room === null || room === (solo ? 'solo' : 'coop');

/**
 * The 频次 type, whose enemies die by hits taken: more of them, enemies that dodge or hide and slower operators cost the
 * most there.
 */
const HIT_COUNT = Object.freeze(['TIMES']);

/**
 * What an `elite` card plays instead in a round of these types, whose elites are the hardest to clear: 折射 — 精英 takes the
 * units by the count formula, 升格 changes the elite actions only; 元素 — the units by the count formula.
 * @type {Readonly<Record<string, (rule: EliteRule) => EliteRule>>}
 */
const ELITE_IN_TYPE = Object.freeze({
  REFLECTION: (rule) => (rule.chain ? { ...rule, share: 0 } : rule.keep ? { ...rule, keep: false } : rule),
  ELEMENT: (rule) => (rule.keep ? { ...rule, keep: false } : rule),
});

/**
 * The most a card that keeps the units (`keep`) may make of the wave's HP: above it the round takes them by the count formula
 * (waves.js cardWave). An elite far tougher than the normal enemy it stands for, as many as they were, cost two to three times
 * the card's other rounds (萨卡兹枪骑兵, 重装铁甲队长 …). Maintainer decision 2027-01-01, measured: docs/BALANCE.md section 4.
 */
export const KEEP_HP_CAP = 1.3;

/**
 * The rounds of a 特训敌人 in which an 编成 card changes a quarter of the normal actions and leaves the elite ones (`at`;
 * maintainer decision 2027-01-01, measured: docs/BALANCE.md section 4). 黑云: its elite is many times tougher than its normal
 * enemy. 元核孽生者 and 帝国炮火先兆者: in the elites' place they make a wave of half the units, each with two to three times the
 * HP, whatever the share of the normal actions.
 */
const QUARTER_ONLY = Object.freeze({ share: 0.25, chain: /** @type {const} */ (false) });
const BLACK_CLOUD = 'enemy_9009_acfort', CORE_SPAWN = 'enemy_1439_dslntf', GUN_HERALD = 'enemy_1112_emppnt';
/** @param {string[]} keys */
const quarterAt = (...keys) => Object.freeze(Object.fromEntries(keys.map((k) => [k, QUARTER_ONLY])));

/**
 * What an `elite` card without `chain` (精英, both of them) plays in a round whose normal and elite enemies are the same one
 * — five 特训敌人 have a single companion, 2 to 9 % of a pick's rounds —, where nothing is left to replace: `share` of the
 * normal actions `add` units more, up to the count formula's cap; `from`–`to`: how many units that is in any such round, for
 * the card's text (test/match/ascension-cards.test.js holds it to the waves). Maintainer decision 2026-12-26: of what was
 * measured the closest to what the card costs in its other rounds (docs/BALANCE.md §4).
 */
export const ONE_KIND_COUNT = Object.freeze({ add: 1, share: 0.5, from: 1, to: 3 });

/**
 * The rule a card plays in a round of `pick`, its 特训敌人 (`key`) and the type of it: its own, or the weaker one.
 * @param {EnemyCard['rule']} rule @param {{ type?: string | null, key?: string | null } | null | undefined} pick
 */
export const ruleInRound = (rule, pick) => {
  const type = pick?.type, key = pick?.key;
  if (rule.kind === 'elite' && key && rule.at && Object.hasOwn(rule.at, key)) return { ...rule, ...rule.at[key] };
  if (!type) return rule;
  if (rule.kind === 'count') return rule.inType && Object.hasOwn(rule.inType, type) ? { ...rule, ...rule.inType[type] } : rule;
  return rule.kind === 'elite' && Object.hasOwn(ELITE_IN_TYPE, type) ? ELITE_IN_TYPE[type](rule) : rule;
};

/** The types whose rounds change a rule, each with what plays there (the card's text). @param {EliteRule} rule @returns {Array<{ type: string, rule: EliteRule }>} */
export const eliteRuleTypes = (rule) => Object.entries(ELITE_IN_TYPE).map(([type, lower]) => ({ type, rule: lower(rule) })).filter((x) => x.rule !== rule);

/** 寒霜: its own attack speed aura adds up with a 迟滞 card's. */
export const FROST_ELITE = 'enemy_1042_frostd';

/** @typedef {{ type?: string | null, elite?: string | null } | null | undefined} LeaderPick a leader round's 特训敌人 and elite (waves.js roundPick) */

/** Is `card` a 迟滞 that gives nothing in a leader round of `pick`: the round is of the 频次 type or its elite is 寒霜. @param {EnemyCard} card @param {LeaderPick} pick */
export const delayBarred = (card, pick) => card.rule.kind === 'grant' && card.rule.grant === 'delay' && (HIT_COUNT.includes(pick?.type ?? '') || pick?.elite === FROST_ELITE);

/**
 * How many escorts more a third-pick 增援 is in a leader round, whose few elite actions are nearly all at the count formula's
 * cap, for the card's text (test/match/ascension-leader-cards.test.js holds it to the waves).
 */
export const LEADER_COUNT = Object.freeze({ from: 1, to: 2 });

/** One elite escort more: what a card plays in a leader round that leaves it nothing to replace. @param {LeaderPick} pick @returns {RaidRule | null} */
export const oneEliteMore = (pick) => (pick?.elite ? { kind: 'raid', mode: 'add', enemy: pick.elite, count: 1 } : null);

/**
 * What the third pick's card plays on the escorts of a leader round (maintainer decision 2026-12-26), whose template has no
 * normal actions: 精英 one elite more, a swapped 来袭 one of its enemy more, any other card its own rule — 升格 without its `at`,
 * which would leave it nothing to change —; null for a 迟滞
 * that does not play there (delayBarred: leaderHpOf has what it does instead). A 增援 that finds no action to grow is
 * oneEliteMore too (waves.js escortWave).
 * @param {EnemyCard} card @param {LeaderPick} pick @returns {EnemyCard['rule'] | null}
 */
export function escortRule(card, pick) {
  const { rule } = card;
  if (rule.kind === 'elite') return rule.chain ? { ...rule, at: undefined } : oneEliteMore(pick);
  if (rule.kind === 'raid' && rule.mode === 'swap') return { ...rule, mode: 'add', count: 1 };
  return delayBarred(card, pick) ? null : rule;
}

/**
 * What a card adds to the leaders' HP pool, by its grade (maintainer decision 2026-12-26), all measured (docs/BALANCE.md
 * section 4): `coop` weighs more than `solo` and stays so (maintainer decision 2026-12-27), `delay` is the more a third-pick
 * 迟滞 adds, alone or in co-op, in a leader round where it gives nothing (delayBarred). [ASSUMED·자료 없음: the cards are not the official game's]
 * `soloLast` / `coopLast`: the more the card of the third pick adds — the pick a finished board takes its strong card at
 * without a cost in the normal rounds; 20 % in all, alone and in co-op (maintainer decision 2026-12-29).
 * @type {Readonly<Record<'solo' | 'soloLast' | 'coop' | 'coopLast' | 'delay', Readonly<Record<AscensionGrade, number>>>>}
 */
export const LEADER_HP = Object.freeze({
  solo: Object.freeze({ 1: 0, 2: 0.025, 3: 0.1 }),
  soloLast: Object.freeze({ 1: 0, 2: 0, 3: 0.1 }),
  coop: Object.freeze({ 1: 0, 2: 0.05, 3: 0.15 }),
  coopLast: Object.freeze({ 1: 0, 2: 0, 3: 0.05 }),
  delay: Object.freeze({ 1: 0, 2: 0.05, 3: 0.15 }),
});

/** What one card adds to the leaders' HP pool. @param {{ pick: number, grade: AscensionGrade }} card @param {boolean} solo */
export const leaderShare = ({ pick, grade }, solo) => LEADER_HP[solo ? 'solo' : 'coop'][grade] + (pickPlaysIn(pick, 0, true) ? LEADER_HP[solo ? 'soloLast' : 'coopLast'][grade] : 0);

/**
 * The leaders' HP × of the cards one player took: their shares added up.
 * @param {readonly { id: string }[]} held @param {{ solo: boolean, pick: LeaderPick }} o
 */
export const leaderHpOf = (held, { solo, pick }) => held.reduce((mul, { id }) => {
  const card = enemyCard(id);
  if (!card) return mul;
  return mul + leaderShare(card, solo) + (pickPlaysIn(card.pick, 0, true) && delayBarred(card, pick) ? LEADER_HP.delay[card.grade] : 0);
}, 1);

/**
 * The effects a 赋予 card gives, each the one of an official enemy:
 *   delay       寒霜's aura: the operators within `radius` attack at × (1 + value) — the value is the card's own
 *   stealth     隐匿 with no time limit, ground elites only
 *   regen       `value` HP per second (never while the enemy dies by hits taken: the 频次 type, a husk)
 *   defUp       御4's aura: DEF +value for the other enemies within `radius`
 *   resUp       护障's aura: RES +value for them
 *   dodge       physical and Arts dodge `value`
 *   refraction  折射: RES +value until silenced
 *   bleed       逐腐兽's hit: `value` Arts damage per second for `duration` s, ended by a heal
 *   revenge     寻仇者's: ATK +value (1 = +100 %) below `hpBelow` of its HP
 * `rangeOf`: the official enemy whose range effect the holder wears (render/fxgame.js eauraFx; maintainer decision
 * 2026-12-24: the enemy's own effect, no icon). The effects of the buffs are the sim's (enemies/archetypes.js BUFF_OF).
 */
const GRANTS = Object.freeze({
  delay: Object.freeze({ name: N_('赋予：迟滞'), radius: 2.5, rangeOf: 'enemy_1042_frostd' }),
  stealth: Object.freeze({ name: N_('赋予：隐匿') }),
  regen: Object.freeze({ name: N_('赋予：再生'), value: 200 }),
  defUp: Object.freeze({ name: N_('赋予：坚固'), value: 300, radius: 2.5, rangeOf: 'enemy_1017_defdrn' }),
  resUp: Object.freeze({ name: N_('赋予：抗魔'), value: 30, radius: 2.5, rangeOf: 'enemy_1355_mrfly' }),
  dodge: Object.freeze({ name: N_('赋予：闪避'), value: 0.4 }),
  refraction: Object.freeze({ name: N_('赋予：折射'), value: 70 }),
  bleed: Object.freeze({ name: N_('赋予：流血'), value: 150, duration: 10 }),
  revenge: Object.freeze({ name: N_('赋予：复仇'), value: 1, hpBelow: 0.5 }),
});

/** The enemies of the 来袭 cards; the name is the enemy's own. */
const RAIDERS = Object.freeze({
  breadwinner: Object.freeze({ enemy: 'enemy_10196_ubba', name: N_('来袭：搏命养家者') }),
  sentinel: Object.freeze({ enemy: 'enemy_1073_dscout', name: N_('来袭：萨卡兹哨兵') }),
  herald: Object.freeze({ enemy: 'enemy_1080_sotidp', name: N_('来袭：游击队传令兵') }),
});

/** @typedef {{ key: string, axis: EnemyCardAxis, name: string, rule: EnemyCard['rule'], notIn?: readonly string[], room?: EnemyCard['room'] }} CardDraft */

/**
 * `share` of the actions +1 unit. @param {number} share @param {number} from @param {number} to the units most rounds of the pick gain
 * @param {number} least @param {number} most the units any of them gains
 * @param {{ share: number, from: number, to: number }} [byHits] what it does in a 频次 round; none: not offered over one
 * @returns {CardDraft}
 */
const reinforce = (share, from, to, least, most, byHits) => ({ key: 'count', axis: 'formation', name: N_('编成：增援'),
  rule: { kind: 'count', add: 1, share, from, to, least, most, ...(byHits ? { inType: Object.freeze({ TIMES: Object.freeze(byHits) }) } : {}) }, notIn: byHits ? [] : HIT_COUNT });
/**
 * Half of the normal actions, as all three 编成 cards that replace (maintainer decision 2027-01-01: few tough enemies in the
 * place of many weak ones weigh more on a player than the LP they cost): by the count formula, or with their count kept.
 * @param {{ keep: boolean, weak?: boolean }} o `weak`: a card of grade 1, lighter over 黑云 @returns {CardDraft}
 */
const elites = ({ keep, weak = !keep }) => ({ key: keep ? 'elite_half' : 'elite', axis: 'formation', name: N_('编成：精英'),
  rule: { kind: 'elite', share: 0.5, keep, chain: false, ...(weak ? { at: quarterAt(BLACK_CLOUD) } : {}) } });
/** Half of the normal actions and every elite one, one class up. @returns {CardDraft} */
const upgrade = () => ({ key: 'upgrade', axis: 'formation', name: N_('编成：升格'),
  rule: { kind: 'elite', share: 0.5, keep: false, chain: true, at: quarterAt(BLACK_CLOUD, CORE_SPAWN, GUN_HERALD) } });
/** @param {keyof typeof RAIDERS} who @param {RaidRule} rule @returns {CardDraft} */
const raidOf = (who, rule) => ({ key: `${who}_${rule.mode}`, axis: 'raid', name: RAIDERS[who].name, rule });
/** @param {keyof typeof RAIDERS} who @param {'add' | 'swap'} mode @param {number} [count] @returns {CardDraft} */
const raid = (who, mode, count = 1) => raidOf(who, { kind: 'raid', mode, enemy: RAIDERS[who].enemy, count });
/** Units added at more than one time of the wave. @param {keyof typeof RAIDERS} who @param {[at: number, units: number][]} spots @returns {CardDraft} */
const raidAt = (who, ...spots) => raidOf(who, { kind: 'raid', mode: 'add', enemy: RAIDERS[who].enemy,
  count: spots.reduce((n, [, units]) => n + units, 0), spots: Object.freeze(spots.map((s) => Object.freeze(s))) });
/**
 * @param {keyof typeof GRANTS} grant @param {{ value?: number, who?: GrantRule['who'] }} [over] @param {readonly string[]} [notIn]
 * @returns {CardDraft}
 */
const give = (grant, over = {}, notIn = []) => {
  const { name, ...values } = GRANTS[grant];
  return { key: over.who === 'normalElite' ? `${grant}_all` : over.who === 'all' ? `${grant}_every` : grant, axis: 'grant', name,
    rule: { kind: 'grant', grant, who: grant === 'stealth' ? 'eliteGround' : 'elite', ...values, ...over }, notIn };
};
/** @param {number} value */
const delay = (value) => give('delay', { value }, HIT_COUNT);
const stealth = () => give('stealth', {}, HIT_COUNT);
/** The dodge of the normal enemies too (every other grant is the elites' only, but the third pick's 复仇 of every enemy). */
/** @param {number} [value] */
const dodgeAll = (value) => give('dodge', { who: 'normalElite', ...(value ? { value } : {}) }, HIT_COUNT);

/**
 * A card with other numbers in co-op, where the official HP scale of rounds 7–12 is twice the solo one and more, so the same
 * card costs a player up to three times as much (maintainer decision 2026-12-30, measured: docs/BALANCE.md section 4). Two
 * records, so whatever reads a card by its id has the numbers that play: the co-op one's id ends in `_coop`. The two stand
 * side by side, which keeps the places of a pool, and with them the draw, the same in both rooms.
 * @param {CardDraft} solo @param {CardDraft} coop @returns {CardDraft[]}
 */
const inRooms = (solo, coop) => [{ ...solo, room: 'solo' }, { ...coop, key: `${solo.key}_coop`, room: 'coop' }];

/** pick → grade → its cards. @type {Record<AscensionGrade, CardDraft[]>[]} */
const TABLE = [
  { // rounds 4–6
    3: [...inRooms(raidAt('breadwinner', [0.5, 1], [1, 1]), raid('breadwinner', 'add')),
      ...inRooms(raidAt('sentinel', [0.5, 3], [1, 3]), raidAt('sentinel', [0.5, 2], [1, 3])),
      ...inRooms(delay(-0.5), delay(-0.45)), ...inRooms(dodgeAll(0.5), dodgeAll(0.45))],
    2: [elites({ keep: true }), upgrade(), ...inRooms(reinforce(0.75, 3, 4, 0, 4), reinforce(2 / 3, 2, 4, 0, 4)),
      raid('herald', 'add', 2), raid('breadwinner', 'swap'), ...inRooms(delay(-0.4), delay(-0.35))],
    1: [elites({ keep: false }), raid('herald', 'add'), raid('sentinel', 'add'),
      delay(-0.2), give('resUp'), give('defUp'), stealth(), give('revenge'), give('dodge'), give('bleed'), give('refraction')],
  },
  { // rounds 7–9
    3: [...inRooms(raid('breadwinner', 'add', 2), raidAt('breadwinner', [0.5, 1], [1, 1])),
      ...inRooms(raidAt('sentinel', [0.5, 4], [1, 4]), raidAt('sentinel', [0.5, 3], [1, 3])), ...inRooms(delay(-0.6), delay(-0.5))],
    2: [elites({ keep: true }), upgrade(), ...inRooms(raid('breadwinner', 'add'), raidAt('breadwinner', [0.5, 1])),
      ...inRooms(delay(-0.4), delay(-0.3)), ...inRooms(dodgeAll(), dodgeAll(0.3))],
    1: [elites({ keep: false }), raid('breadwinner', 'swap'), raid('sentinel', 'add'), raid('herald', 'swap'),
      stealth(), give('dodge'), give('resUp'), give('regen'), give('revenge'), give('defUp'), give('bleed'), give('refraction')],
  },
  { // rounds 10–13
    3: [reinforce(1, 8, 13, 4, 14, { share: 0.5, from: 4, to: 6 }), ...inRooms(raid('breadwinner', 'add', 4), raid('breadwinner', 'add', 3)), delay(-0.6)],
    2: [upgrade(), raid('sentinel', 'swap'), delay(-0.4), dodgeAll(), give('revenge', { who: 'all' })],
    1: [elites({ keep: true, weak: true }), raid('sentinel', 'add'), raid('herald', 'swap'),
      delay(-0.2), stealth(), give('dodge'), give('bleed'), give('defUp'), give('refraction'), give('regen')],
  },
];

/** Every card of both rooms, by pick and grade. Its id names its pick, grade and effect. @type {readonly EnemyCard[]} */
export const ENEMY_CARDS = Object.freeze(TABLE.flatMap((grades, i) => ASCENSION_GRADES.flatMap((grade) => grades[grade]
  .map(({ key, axis, name, rule, notIn = [], room = null }) => Object.freeze({ id: `asc${i + 1}_${grade}_${key}`, pick: i + 1, grade, axis, name, rule: Object.freeze(rule), notIn, room })))));

const BY_ID = new Map(ENEMY_CARDS.map((c) => [c.id, c]));
/** The card of an id, null for none. @param {unknown} id @returns {EnemyCard | null} */
export const enemyCard = (id) => BY_ID.get(/** @type {string} */ (id)) ?? null;
