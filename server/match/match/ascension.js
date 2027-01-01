// server/match/match/ascension.js — Match methods: the three picks of a 临界 match (feat, maintainer decisions
// 2026-12-12 … 2026-12-23; docs/rules/sim.md 「임계 세 회차의 카드」). Before the preps of rounds 4, 7 and 10
// (shared/ascensionCards.js ASCENSION_PICKS), after the 机变 draft when the round has one, the phase ASCENSION_PICK runs:
// every player takes one of three enemy cards, one of every grade, then one of three relics of that grade
// (shared/ascensionRelics.js), all at the same time; the prep starts, with its whole time, once nobody has a pick open
// (maintainer decision 2026-12-28). Both steps use the personal choice slot of the Art 教鞭 (ps.personalChoice, `kind`
// 'enemyCard' / 'relic'; match/spDraft.js) and g.choice. Each step has its own time and each player its own clock
// (ASCENSION_PICK_SECONDS; solo and a single human: none); its end, or the AI playing the seat, takes the default
// (ascensionDefaultPick).
//
// Every draw is a seat's own, cards and relics alike (maintainer decision 2026-12-23): its stream is derived from the match
// seed, what is drawn and the seat, so no other draw of the match moves and nobody's pace or picks change what another seat
// is offered. The seats do not share the pool out: two players may be offered the same card or relic. A seat is not
// offered a relic it already holds. Once a match a player may draw the three relics of a pick again (rerollRelics).
// What a player holds: ps.enemyCards and ps.relics ({ id, round }, in pick order), shown by m.private and by the player's
// row of m.public (ascensionView). An eliminated player keeps them as a record.
// Installed on Match.prototype by server/match/Match.js (a method container: never instantiated; `this` is the match).

/** @import { Match } from '../Match.js' */
/** @import { PlayerState } from '../PlayerState.js' */
/** @import { Rng } from '../pool.js' */
/** @import { EnemyCard, EnemyCardAxis, AscensionGrade } from '../../../shared/ascensionCards.js' */
/** @import { AscensionRelic } from '../../../shared/ascensionRelics.js' */
import { ASCENSION_GRADES, ASCENSION_PICKS, ASCENSION_PICK_SECONDS, ASCENSION_RELIC_REROLLS, ENEMY_CARDS, ENEMY_CARD_AXES, FROST_ELITE, ascensionPickOf, cardOfRoom, enemyCard, leaderHpOf, pickPlaysIn } from '../../../shared/ascensionCards.js';
import { ASCENSION_RELICS, ascensionRelic } from '../../../shared/ascensionRelics.js';
import { ERR, PHASE } from '../../../shared/constants.js';
import { createRng, deriveSeed } from '../../sim/rng.js';
import { RANDOM_RELICS, RELIC_USELESS, battleHeld, relicNow } from '../../sim/content/relics.js';
import { DELAYS, OK, fail } from './common.js';

/** @typedef {import('../PlayerState.js').PersonalChoice} PersonalChoice */
/**
 * Whether an open personal choice is a step of a 临界 pick.
 * @param {PersonalChoice | null | undefined} choice
 * @returns {choice is Extract<PersonalChoice, { kind: 'enemyCard' | 'relic' }>}
 */
export const isAscensionPick = (choice) => choice?.kind === 'enemyCard' || choice?.kind === 'relic';

/** Relics of one offer. */
const RELIC_OFFER_SIZE = 3;
/** The grants that are a 特训敌人 type's own effect: not offered in a match that has the type (maintainer decision). */
const GRANT_TYPE = Object.freeze(/** @type {Record<string, string>} */ ({ stealth: 'INVISIBLE', refraction: 'REFLECTION', bleed: 'DOT' }));

/**
 * The cards a pick may offer in a match: the table's of its room (solo or co-op, cardOfRoom) without the grants of the match's own 特训敌人 types, without a card
 * any round it would play in is of a type of its `notIn`, and without 迟滞 when any has 寒霜 as its elite (maintainer
 * decisions 2026-12-23, 2026-12-25).
 * @param {number} pick 1–3
 * @param {{ solo: boolean, types: readonly string[], typeSlots?: readonly string[], picks?: readonly ({ elite?: string | null } | null)[] }} waves
 *   the match's three types and its schedule (waves.js setupMatchWaves: `typeSlots[r - 1]`, `picks[r]`)
 * @returns {EnemyCard[]}
 */
export function enemyCardPool(pick, { solo, types, typeSlots = [], picks = [] }) {
  if (typeof solo !== 'boolean') throw new Error('enemyCardPool: `solo` says which room\'s cards');
  const span = ASCENSION_PICKS[pick - 1];
  const played = typeSlots.slice(span.round - 1, span.to);
  const frost = picks.slice(span.round, span.to + 1).some((p) => p?.elite === FROST_ELITE);
  return ENEMY_CARDS.filter((c) => c.pick === pick && cardOfRoom(c, solo) && !c.notIn.some((type) => played.includes(type))
    && !(c.rule.kind === 'grant' && (types.includes(GRANT_TYPE[c.rule.grant]) || (c.rule.grant === 'delay' && frost))));
}

/**
 * Three cards of a pool, weakest first: one of every grade, no two of one axis (maintainer decision 2026-12-23). The axes
 * are dealt first — every deal whose three cells hold a card is as likely — then a card of each cell; null when no deal
 * fills. [ASSUMED·자료 없음: the weights — the maintainer set only what the three are]
 * @param {Rng} rng @param {readonly EnemyCard[]} pool
 * @returns {EnemyCard[] | null}
 */
export function drawEnemyCards(rng, pool) {
  const cell = (/** @type {AscensionGrade} */ grade, /** @type {EnemyCardAxis} */ axis) => pool.filter((c) => c.grade === grade && c.axis === axis);
  /** @type {EnemyCard[][][]} */
  const deals = [];
  for (const a of ENEMY_CARD_AXES) for (const b of ENEMY_CARD_AXES) for (const c of ENEMY_CARD_AXES) {
    if (a === b || b === c || a === c) continue;
    const cells = [a, b, c].map((axis, i) => cell(ASCENSION_GRADES[i], axis));
    if (cells.every((list) => list.length)) deals.push(cells);
  }
  return deals.length ? rng.pick(deals).map((list) => rng.pick(list)) : null;
}

export class MatchAscension {
  /** The player's own stream of one draw: `what` names the draw. @param {PlayerState} ps @param {string} what @returns {Rng} @this {Match} */
  _ascensionRng(ps, what) { return createRng(deriveSeed(this.seed, `ascension:${what}:${ps.seat}`)); }

  /** The three cards the player is offered at pick 1–3, weakest first. @param {PlayerState} ps @param {number} pick @this {Match} */
  enemyCardOffer(ps, pick) {
    const schedule = /** @type {import('../waves.js').WaveFactions} */ (this.factions).schedule;
    return drawEnemyCards(this._ascensionRng(ps, `cards:${pick}`), enemyCardPool(pick, { solo: this.isSolo, types: this.factions, ...schedule }));
  }

  /** The way into a round's prep, after ROUND_START and the 机变 draft: through the picks when the round has them. @this {Match} */
  openPrep() {
    if (this.ascension !== null && ascensionPickOf(this.round)) this.enterAscensionPick();
    else this.enterPrep();
  }

  /** @this {Match} */
  enterAscensionPick() {
    this.phase = PHASE.ASCENSION_PICK;
    this.sp = null;
    this.setDeadline(0);
    let bots = 0;
    for (const ps of this.alivePlayers()) {
      this.openAscensionPick(ps);
      this._timePick(ps);
      if (ps.botControlled) this.scheduleBotPick(ps, bots++);
    }
    this._ascensionPicksMoved();
  }

  /**
   * Start the clock of the step the player has open, in place of its last one: at its end the step takes its default, and
   * a relic step opened by that has its whole time.
   * @param {PlayerState} ps @this {Match}
   */
  _timePick(ps) {
    this.cancel(this._pickTimers.get(ps.playerId));
    this._pickTimers.delete(ps.playerId);
    const open = ps.personalChoice;
    if (!isAscensionPick(open) || this.soloUntimed) return;
    const ms = this.scaled(ASCENSION_PICK_SECONDS[open.kind] * 1000);
    open.deadline = this.sched.now() + ms;
    this._pickTimers.set(ps.playerId, this.later(ms, () => {
      if (ps.personalChoice === open) this.pickPersonalChoice(ps, this.ascensionDefaultPick(ps, open), open.id, { auto: true });
    }));
  }

  /**
   * A pick was opened or taken, or a player left: the phase's deadline is the latest moment the last player can be done —
   * a card step counts the relic step after it —, and with no pick open the prep starts.
   * @this {Match}
   */
  _ascensionPicksMoved() {
    const open = this.alivePlayers().map((ps) => ps.personalChoice).filter(isAscensionPick);
    this.deadline = Math.max(0, ...open.map((c) => (c.deadline ? c.deadline + (c.kind === 'enemyCard' ? this.scaled(ASCENSION_PICK_SECONDS.relic * 1000) : 0) : 0)));
    this.markPublic();
    if (!open.length) this.later(0, () => { if (this.phase === PHASE.ASCENSION_PICK) this.enterPrep(); });
  }

  /** The AI playing a seat takes both steps' defaults. @param {PlayerState} ps @param {number} [i] its place in the staggered start @this {Match} */
  scheduleBotPick(ps, i = 0) {
    this.later(this.scaled(DELAYS.BOT_ACTION + i * DELAYS.BOT_STAGGER), () => {
      if (this.phase === PHASE.ASCENSION_PICK && ps.botControlled) this.autoPickPersonalChoice(ps, 'bot');
    });
  }

  /**
   * A player still in opens the round's pick, when the round has one it has not made.
   * @param {PlayerState} ps @this {Match}
   */
  openAscensionPick(ps) {
    const pick = this.ascension !== null ? ascensionPickOf(this.round) : 0;
    if (!pick || !ps.alive || ps.personalChoice || ps.enemyCards.some((c) => c.round === this.round)) return;
    const cards = this.enemyCardOffer(ps, pick);
    if (!cards) { this.reportError(`ascension pick ${pick}`, new Error('no three cards of different axes')); return; }
    ps.personalChoice = { id: `${this.battlePrefix}.choice.${this.nextUid()}`, round: this.round, kind: 'enemyCard', sourceItemId: null, cards };
    ps.dirty();
  }

  /** The card is the player's until the next pick; its grade's relics follow. @param {PlayerState} ps @param {EnemyCard} card @this {Match} */
  takeEnemyCard(ps, card) {
    ps.enemyCards.push({ id: card.id, round: this.round });
    this.offerRelicChoice(ps, card.grade);
  }

  /** The relics the server has (a method, so a test can stand in for the table). @returns {readonly AscensionRelic[]} @this {Match} */
  ascensionRelics() { return ASCENSION_RELICS; }

  /**
   * Open the pick of up to three relics of `grade` the player does not hold and has a use for (RELIC_USELESS); none
   * left: no second choice.
   * @param {PlayerState} ps @param {AscensionGrade} grade
   * @param {string[]} [refused] the relics of the offer drawn again: not in the new one
   * @returns {boolean} whether a choice was opened
   * @this {Match}
   */
  offerRelicChoice(ps, grade, refused) {
    const facts = { shopLevel: ps.shop.level, maxShopLevel: this.gd.maxShopLevel, relics: ps.relics.map((h) => h.id) };
    const pool = this.ascensionRelics().filter((r) => r.grade === grade && !ps.relics.some((h) => h.id === r.id) && !refused?.includes(r.id) && !RELIC_USELESS[r.id]?.(facts));
    if (!pool.length) return false;
    const cards = this._ascensionRng(ps, `relics:${this.round}${refused ? ':reroll' : ''}`).shuffle(pool).slice(0, RELIC_OFFER_SIZE);
    ps.personalChoice = { id: `${this.battlePrefix}.choice.${this.nextUid()}`, round: this.round, kind: 'relic', sourceItemId: null, cards, ...(refused ? { refused } : {}) };
    return true;
  }

  /**
   * g.reroll { choiceId }: draw the three relics of the player's open pick again, ASCENSION_RELIC_REROLLS times a match
   * (maintainer decision 2026-12-31): of the same grade, without the three refused, which do not come back in this pick —
   * a later pick may offer them. The new choice has its whole time. Only the player asks for it: neither the end of
   * the time nor the AI playing the seat does.
   * @param {PlayerState} ps @param {string} choiceId @this {Match}
   */
  rerollRelics(ps, choiceId) {
    const open = ps.personalChoice;
    if (this.phase !== PHASE.ASCENSION_PICK) return fail(ERR.WRONG_PHASE);
    if (!ps.alive) return fail(ERR.ELIMINATED);
    if (open?.kind !== 'relic' || open.id !== choiceId || open.round !== this.round) return fail(ERR.BAD_TARGET);
    if (ps.relicRerolls >= ASCENSION_RELIC_REROLLS) return fail(ERR.ALREADY);
    if (!this.offerRelicChoice(ps, open.cards[0].grade, open.cards.map((r) => r.id))) return fail(ERR.BAD_TARGET);
    ps.relicRerolls += 1;
    ps.dirty();
    this._timePick(ps);
    this._ascensionPicksMoved();
    return OK;
  }

  /** The relic is the player's; what it does at once happens now (onRelicTake). @param {PlayerState} ps @param {AscensionRelic} relic @this {Match} */
  takeRelic(ps, relic) {
    const held = { id: relic.id, round: this.round };
    ps.relics.push(held);
    this.dispatcher.runKey(ps, `relic:${relic.id}`, 'onRelicTake', { kind: 'relic', held, relic }, {});
  }

  /** The player's own LP fell by `lp`: its relics that count it (onLpLost). @param {PlayerState} ps @param {number} lp @this {Match} */
  relicsLpLost(ps, lp) {
    for (const held of ps.relics) this.dispatcher.runKey(ps, `relic:${held.id}`, 'onLpLost', { kind: 'relic', held, relic: ascensionRelic(held.id) }, { lp });
  }

  /**
   * The battle spec flag `relics` (server/sim/content/relics.js): what each of `players` holds, copied; {} when none of
   * them holds a relic, so the spec of any other match is unchanged. `stats`: for the stats preview, without the relics
   * whose operator the battle draws (RANDOM_RELICS). `fought`: for 联防, whose round has a battle not settled yet.
   * @param {readonly PlayerState[]} players @param {{ stats?: boolean, fought?: boolean }} [opts]
   * @returns {{ relics?: Record<string, PlayerState['relics']> }}
   * @this {Match}
   */
  relicFlags(players, { stats = false, fought = false } = {}) {
    const held = players.map((ps) => /** @type {const} */ ([ps.playerId, ps.relics.filter((r) => !stats || !RANDOM_RELICS.includes(r.id)).map((r) => battleHeld(ps, r, fought ? this.lastResults.get(ps.playerId) : null))]))
      .filter(([, relics]) => relics.length);
    return held.length ? { relics: Object.fromEntries(held) } : {};
  }

  /**
   * The pick of a player who made none — the deadline, a lost connection, the AI playing the seat: the weakest card
   * (maintainer decision 2026-12-21), a random one of the offered relics (maintainer decision 2026-12-23).
   * @param {PlayerState} ps @param {{ kind: 'enemyCard', cards: EnemyCard[] } | { kind: 'relic', cards: AscensionRelic[] }} pending
   * @returns {number} the card's place in the offer
   * @this {Match}
   */
  ascensionDefaultPick(ps, pending) {
    if (pending.kind === 'relic') return this._ascensionRng(ps, `relicDefault:${this.round}`).int(pending.cards.length);
    return pending.cards.reduce((low, c, i) => (c.grade < pending.cards[low].grade ? i : low), 0);
  }

  /**
   * The card that plays in the player's battle of `round`, null for none; in a leader round the last pick's, on the escorts.
   * @param {PlayerState} ps @param {number} round @this {Match}
   */
  activeEnemyCard(ps, round) {
    const leaders = round === this.gd.bossRound || round === this.gd.hiddenRound;
    const held = ps.enemyCards.find((c) => pickPlaysIn(ascensionPickOf(c.round), round, leaders));
    return held ? enemyCard(held.id) : null;
  }

  /**
   * The cards that play on the escorts of a boss field (waves.js escortWave, escortGrants), each with its holder's half
   * (`side` null: the lone player's whole field).
   * @param {readonly PlayerState[]} players the field's, left first @returns {import('../waves.js').EscortCard[]}
   * @this {Match}
   */
  escortCards(players) {
    return players.flatMap((ps, j) => {
      const card = this.activeEnemyCard(ps, this.round);
      return card ? [{ card, side: players.length < 2 ? null : j === 0 ? 'L' : 'R' }] : [];
    });
  }

  /**
   * What a player holds of the picks, as m.private and the player's row of m.public show it: {} outside a 临界 match.
   * `relicNow`: what the relics that add up are worth now, by relic id (server/sim/content/relics.js relicNow); absent
   * when the player holds none of them. `leaderHp`: the leaders' HP × of the player's own cards, in the prep of a leader
   * round (leaderPrepRound), for a player still in.
   * @param {PlayerState} ps
   * @returns {{ enemyCards?: string[], relics?: string[], relicNow?: Record<string, import('../../sim/content/relics.js').RelicNow>, leaderHp?: number }} ids, in pick order
   * @this {Match}
   */
  ascensionView(ps) {
    if (this.ascension === null) return {};
    const now = ps.relics.flatMap((r) => { const v = relicNow(ps, r, this.round); return v ? [[r.id, v]] : []; });
    const lead = ps.alive ? this.leaderPrepRound() : null;
    return { enemyCards: ps.enemyCards.map((c) => c.id), relics: ps.relics.map((r) => r.id), ...(now.length ? { relicNow: Object.fromEntries(now) } : {}),
      ...(lead ? { leaderHp: leaderHpOf(ps.enemyCards, lead) } : {}) };
  }

  /**
   * The leader round whose prep runs in a 临界 match, as the leaders' HP reads it (finalAssault.js leaderCardsMul); null at
   * any other time.
   * @returns {import('../finalAssault.js').LeaderRound | null}
   * @this {Match}
   */
  leaderPrepRound() {
    return this.ascension !== null && this.phase === PHASE.PREP && this.bossWaves?.length ? { solo: this.isSolo, pick: this.bossWaves[0].wave.pick } : null;
  }
}
