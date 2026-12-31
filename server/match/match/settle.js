// server/match/match/settle.js — Match methods: SETTLE (the LP loss — a leaker's 联防 survivors —, stats, bounty coins,
// the IN_BATTLE layer gains clamped by layerGainRoom, CHAR_DAMAGE tickers, eliminations, the 联防 outcome the SETTLE
// view carries) and RESULT (finish: m.result to every human still here, onEnd).
// Installed on Match.prototype by server/match/Match.js (a method container: never instantiated; `this` is the match).

/** @import { Match } from '../Match.js' */
/** @import { PlayerState } from '../PlayerState.js' */
/** @import { BattleResult, PlayerResult } from '../../sim/battle/lifecycle.js' */
/** @typedef {NonNullable<ReturnType<typeof import('../unite.js').planUnite>>} UnitePlan */
/** @typedef {ReturnType<typeof import('../results.js').buildResult>} BuiltResult */
/**
 * m.result: buildResult's, or the bare fallback `finish` sends when it throws (only these keys).
 * @typedef {Partial<Omit<BuiltResult, 't' | 'victory' | 'players'>> & { t: string, victory: boolean, players: BuiltResult['players'] }} ResultMsg
 */
import { PHASE, layerGainRoom } from '../../../shared/constants.js';
import { uniteSurvivors } from '../unite.js';
import { buildResult } from '../results.js';
import { tallyBattle } from '../unitTally.js';
import { roundRecord, roundRows } from '../roundLog.js';
import { foldRoundDamage } from '../../../shared/roundDamage.js';
import { FLOW_TICKER_PRIORITY, DELAYS } from './common.js';
import { msg } from '../../../shared/i18n.js';
import { nameParam } from '../../../shared/botNames.js';
import { onSettle, resetRoundCounters } from '../botEmotes.js';

export class MatchSettle {
  /**
   * @param {UnitePlan | null | undefined} plan the round's 联防 plan (null without one)
   * @param {BattleResult | null | undefined} uniteResult the 联防 field's result
   * @this {Match}
   */
  settle(plan, uniteResult) {
    this.phase = PHASE.SETTLE;
    this.runner = null;
    this._stopClientCombat();
    // the pending in-battle gains the views showed become persistent below (alive players) or lapse (DESIGN §20.15)
    for (const ps of this.order) if (ps.pendingLayerGains) { ps.pendingLayerGains = null; ps.dirty(); }
    // the per-round cap (10; none under the custom 「解除上限」) and the custom 「共享」 team LP (gamedata.js lpShared): every
    // player's charge is its own, as below, but it comes off the alliance's one pool (teamLp) instead of its own LP
    const cap = this.gd.lpCapPerRound;
    const shared = this.gd.lpShared && this.teamLp != null;
    let teamLoss = 0;
    // a 联防 battle that could not run at all (synthetic result) must not wipe the leakers' losses: charge their own leaks
    const uniteRan = !!(plan && uniteResult && !uniteResult.synthetic);
    const survivors = uniteRan ? uniteSurvivors(plan, uniteResult) : null;
    // The 联防's outcome as data for the SETTLE view (m.public.uniteResult, views.js; GitHub #235, PR #112 by @Convey123):
    // a client whose own battle end was not announced yet reads its charge from it (ui/gameLogic/phases.js
    // settleBattleEnd) — `through` = the leakers' enemies that still got through (uncapped), `losses` = every alive
    // player's own LP charge of this round, the same `loss` deducted below, so the box and the LP bar never disagree. A
    // leaker's own battle leaks are not its charge in a 联防 round, which is why the client cannot work the number out
    // itself. No ticker line: the official reports the outcome in the one dialog. null when no 联防 resolved.
    // (`survivors` is the 联防's whenever `uniteRan`)
    this.uniteResultView = uniteRan && plan.leakers.length ? {
      through: plan.leakers.reduce((n, lk) => n + Math.max(0, /** @type {Map<string, number>} */ (survivors).get(lk.playerId) || 0), 0),
      helpers: plan.helpers.map((p) => p.playerId),
      leakers: plan.leakers.map((p) => p.playerId),
      losses: {},
    } : null;
    // the result screen's 연합 방어 tab (PlayerState.uniteTally): what each leaker sent in — re-entered or not — and how many
    // still got through (uncapped, like `through` above)
    if (uniteRan) {
      this.uniteRoundsDone = (this.uniteRoundsDone || 0) + 1;
      for (const lk of plan.leakers) {
        lk.uniteTally.sent += plan.leaked.filter((l) => l.sourcePlayerId === lk.playerId).length + (plan.notReentered.get(lk.playerId) || 0);
        lk.uniteTally.through += Math.max(0, /** @type {Map<string, number>} */ (survivors).get(lk.playerId) || 0);
      }
    }
    const alive = this.alivePlayers();
    // every alive player's LP charge of this round (m.public.roundLosses at SETTLE, views.js): the client's battle-end
    // banner and sound read the whole round from it, as the client's AutoChessBattleUIViewModel.GetBattleResultStatus
    // reads the server's per-player hpCost list — all 0 = 完美作战, the viewer 0 but another player
    // charged = NORMAL, the viewer charged = REDUCE (docs/rules/ui.md 「전투 종료 배너」)
    this.roundLossesView = {};
    for (const ps of alive) {
      const r = this.lastResults.get(ps.playerId) || { leaked: [], perfect: true, coins: 0, layerGains: {}, killed: 0, damageDealt: 0 };
      const counted = (r.leaked || []).filter((/** @type {{ counted?: boolean } | null} */ l) => l && l.counted !== false).length;
      const loss = uniteRan && plan.leakers.includes(ps) ? Math.min(cap, /** @type {Map<string, number>} */ (survivors).get(ps.playerId) || 0) : Math.min(cap, counted);
      this.roundLossesView[ps.playerId] = loss;
      if (this.uniteResultView) this.uniteResultView.losses[ps.playerId] = loss;
      if (shared) teamLoss += loss;
      else ps.lp -= loss;
      ps.stats.lpLost += loss;
      if (loss > 0) this.relicsLpLost(ps, loss);
      ps.stats.leaks += counted;
      ps.stats.kills += Number(r.killed) || 0;
      ps.stats.dmgDealt += Number(r.damageDealt) || 0;
      ps.stats.healing += Number(r.healingDone) || 0;
      if (r.perfect !== false && counted === 0) ps.stats.perfectRounds++;
      // 完美连胜 (规程's avatar badge, views.js winStreak): perfect rounds in a row, a round with a counted leak starts over
      ps.winStreak = r.perfect !== false && counted === 0 ? ps.winStreak + 1 : 0;
      // bounty coins (own battle + unite kills) are credited to the next prep
      let coins = Math.max(0, Math.trunc(Number(r.coins) || 0));
      const up = uniteResult && uniteResult.perPlayer && uniteResult.perPlayer[ps.playerId];
      if (up) {
        coins += Math.max(0, Math.trunc(Number(up.coins) || 0));
        ps.stats.dmgDealt += Number(up.damageDealt) || 0;
        ps.stats.kills += Number(up.killed) || 0;
      }
      // the settlement's per-operator numbers (unitTally.js): the own battle, then the 联防 one
      tallyBattle(this.gd, ps, r.unitStats);
      if (up) tallyBattle(this.gd, ps, up.unitStats);
      this._sendRoundDamage(ps, r);
      // perfect-payout bounties (战术特训): own phase perfect
      for (const b of ps.bounties) if (b.card.payout === 'perfect' && counted === 0 && r.perfect !== false) coins += Number(b.card.coin);
      if (coins > 0) { ps.pendingFunds += coins; ps.stats.fundsGained += coins; }
      for (const b of ps.bounties) b.roundsLeft--;
      ps.bounties = ps.bounties.filter((b) => b.roundsLeft > 0);
      this._charDamageTickers(ps, r);
      this._battleResultLayers(ps, r, { result: r, lpLoss: loss, perfect: counted === 0 && r.perfect !== false,
        saved: uniteRan && plan.leakers.includes(ps) && loss === 0, unite: uniteResult || null });
    }
    // the balance log's rows, before an elimination clears a board (roundLog.js)
    const rows = this.onRoundFn ? roundRows(this) : [];
    if (shared) {
      // nobody falls alone: the shares are written back (_syncTeamLp); the pool at 0 takes the whole alliance out
      this.teamLp = Math.max(0, /** @type {number} */ (this.teamLp) - teamLoss);
      if (this.teamLp > 0) this._syncTeamLp();
      else {
        for (const ps of alive) {
          ps.lp = 0;
          ps.eliminate(this.round);
          this.toast(ps, 'error', '同盟的目标生命值耗尽，全员被淘汰');
        }
        this.tickerText(msg('同盟的目标生命值已耗尽'), FLOW_TICKER_PRIORITY);
      }
    }
    for (const ps of shared ? [] : alive) {
      if (ps.lp <= 0) {
        // a relic of a 临界 match may give LP back instead (“时光之末”)
        const out = { lp: 0 };
        this.dispatch(ps, 'onLpOut', out);
        ps.lp = out.lp;
        ps.dirty();
        if (ps.lp > 0) continue;
        ps.eliminate(this.round);
        this.toast(ps, 'error', '你的目标生命值耗尽，已被淘汰');
        this.tickerText(msg('{name}博士的目标生命值已耗尽', { name: nameParam(ps.name) }), FLOW_TICKER_PRIORITY, { type: 'PLAYER_OUT', playerId: ps.playerId });
      }
    }
    this.logRound(() => roundRecord(this, rows, uniteRan ? { plan, survivors: /** @type {Map<string, number>} */ (survivors) } : null));
    this.fields = [];
    this.watchers.clear();
    this.markPublic();
    onSettle(this); // one emote per alive AI per round (enabled by default; SP_BOT_EMOTES=0 silences it)
    this.setDeadline(DELAYS.SETTLE / 1000, () => this.afterSettle(), { silent: this.soloUntimed });
  }

  /**
   * CHAR_DAMAGE tickers: one per board unit of the battle (its highest threshold); units created in battle (summons,
   * no board uid) count once per unit type (the highest of them) — a result can never announce more units than the
   * lineup has kinds of.
   */
  /**
   * A finished battle's layers and its onBattleResult (`ev`): the result's fixed IN_BATTLE gains become persistent, its
   * 临时层数 are offered to the converting 特质 during the dispatch and lapse after it. The normal round's settle, and
   * a boss / hidden field where the season stacks layers there (shared/seasons.js bossLayerGains: 规程 — bossRounds.js
   * _finishFinal), as after a normal battle.
   * @param {PlayerState} ps @param {PlayerResult} r the player's part of the result @param {{ [key: string]: unknown }} ev
   * @this {Match}
   */
  _battleResultLayers(ps, r, ev) {
    // IN_BATTLE layer gains, at most the room left under the cap (GameData.layerCap: 999, as the battle's live copy:
    // Battle.addLayers); a bond at the cap gains nothing and dispatches nothing
    for (const [bondId, n] of Object.entries(r.layerGains || {})) {
      if (!this.gd.bond(bondId) || !(n > 0)) continue;
      const before = ps.layers[bondId] || 0;
      const add = layerGainRoom(before, Math.floor(n), this.gd.layerCap);
      if (!(add > 0)) continue;
      ps.layers[bondId] = before + add;
      this.dispatch(ps, 'onLayers', { bondId, from: before, to: ps.layers[bondId], reason: 'battle' });
    }
    // 临时层数 (规程) of the battle: they lapse here, after the onBattleResult garrisons (SERVER_BATTLE_FIN,
    // 「<进入休整期时>…转化…临时层数为固定层数」) had their turn to convert some (ctx.convertTempLayers)
    ps.tempLayers = r.tempLayerGains && typeof r.tempLayerGains === 'object' ? { ...r.tempLayerGains } : null;
    this.dispatch(ps, 'onBattleResult', ev);
    ps.tempLayers = null;
    ps.recompute();
  }

  /**
   * A normal round's field has its result (its battle is over — FieldRunner for a server-run field, _fieldDone for a
   * browser-run one; once per field): each of its players without a counted leak hears 「{0}博士完美作战！」 now, when its
   * own battle ends, not at the settle (PERFECT_BATTLE: 规程's table has it, 盟约's not — tickerFor sends nothing then;
   * 规程 shows it as the player's 完美作战 avatar bubble, every perfect round — maintainer, from the official game,
   * 2026-11-27). The same test as the settle's 完美连胜.
   * @param {{ players: string[] }} f
   * @param {{ perPlayer?: Record<string, { leaked?: ({ counted?: boolean } | null)[], perfect?: boolean } | undefined> } | null | undefined} res the field's result
   * @this {Match}
   */
  fieldEnded(f, res) {
    if (this.phase !== PHASE.COMBAT || !res || !res.perPlayer) return;
    for (const pid of f.players) {
      const pp = res.perPlayer[pid];
      const ps = this.players.get(pid);
      if (!pp || !ps || !ps.alive) continue;
      const counted = (pp.leaked || []).filter((l) => l && l.counted !== false).length;
      if (pp.perfect !== false && counted === 0) this.tickerFor('PERFECT_BATTLE', [ps.name], { playerId: pid });
    }
  }

  /** @param {PlayerState} ps @param {PlayerResult} r the player's part of the result @this {Match} */
  _charDamageTickers(ps, r) {
    const steps = (Array.isArray(this.gd.config.broadcasts) ? this.gd.config.broadcasts : []).filter((/** @type {{ type?: string, params?: unknown }} */ b) => b.type === 'CHAR_DAMAGE' && Array.isArray(b.params)).map((/** @type {{ params: unknown[] }} */ b) => Number(b.params[0])).filter((/** @type {number} */ n) => n > 0).sort((/** @type {number} */ a, /** @type {number} */ b) => b - a);
    if (!steps.length) return;
    const board = new Set();
    for (const p of ps.board.values()) board.add(p.uid);
    const best = new Map();
    for (const u of r.unitStats || []) {
      if (!u) continue;
      const key = Number.isInteger(u.uid) && board.has(u.uid) ? `uid:${u.uid}` : `def:${u.defId}`;
      const cur = best.get(key);
      if (!cur || (Number(u.dmg) || 0) > (Number(cur.dmg) || 0)) best.set(key, u);
    }
    for (const u of best.values()) {
      const hit = steps.find((/** @type {number} */ s) => (u.dmg || 0) >= s);
      if (hit) this.tickerFor('CHAR_DAMAGE', [ps.name, u.name || u.defId, String(hit)], { playerId: ps.playerId, param: String(hit) });
    }
  }

  /**
   * m.roundDmg { round, units: [[uid, dmg], …] } (the round damage panel, shared/roundDamage.js): what each board
   * operator dealt in the player's own battle of this round, summons in their summoner — never the 联防 battle. Kept on
   * the player (`roundDmg`) and sent again on a resync (platform.js), so a reload in the next prep still shows it.
   * @param {PlayerState | null | undefined} ps @param {PlayerResult | null | undefined} r
   * @this {Match}
   */
  _sendRoundDamage(ps, r) {
    if (!ps || ps.isBot || !r) return;
    ps.roundDmg = { t: 'm.roundDmg', round: this.round, units: foldRoundDamage(ps.board.values(), r.unitStats) };
    this.sendTo(ps.playerId, ps.roundDmg);
  }

  /** @this {Match} */
  afterSettle() {
    if (!this.alivePlayers().length) { this.finish({ victory: false, reason: 'eliminated' }); return; }
    resetRoundCounters(this); // AI bot merge-counter resets each round (server/match/botEmotes.js)
    this.startRound(this.round + 1);
  }

  /** @param {{ victory: boolean, hiddenCleared?: boolean, reason?: string }} outcome @this {Match} */
  finish({ victory, hiddenCleared = false, reason = 'defeat' }) {
    if (this.ended || this.disposed) return;
    this.ended = true;
    if (this.runner) { try { this.runner.stop(); } catch { /* ignore */ } this.runner = null; }
    this._stopClientCombat();
    this.cancel(this._phaseTimer);
    this.cancel(this._turnTimer);
    for (const h of this._timers) { try { this.sched.clearTimeout(h); } catch { /* ignore */ } }
    this._timers.clear();
    this.phase = PHASE.RESULT;
    this.deadline = 0;
    for (const f of this.fields) f.live = false;
    this.outcome = { victory: !!victory, hiddenReached: this.hiddenReached, hiddenCleared: !!hiddenCleared, reason };
    /** @type {ResultMsg} m.result: buildResult's, or the bare fallback below */
    let result;
    try {
      result = buildResult(this, /** @type {import('../results.js').MatchOutcome} */ (this.outcome));
    } catch (e) {
      this.reportError('buildResult', e);
      result = { t: 'm.result', victory: !!victory, roundsPassed: 0, reason, modeId: this.modeId, difficulty: this.difficulty, players: [] };
    }
    this.lastResultMsg = result;
    this.markPublic();
    try { this.flush(true); } catch (e) { this.reportError('flush', e); }
    // every human still here gets the settlement — the spectator seats the same public rows (none of them their own)
    for (const ps of this._viewers()) this.sendTo(ps.playerId, { ...result, playerId: ps.playerId });
    const { t, ...rest } = result;
    void t;
    const summary = { ...rest, errors: this.errorCount };
    try { this.onEndFn(summary); } catch (e) { this.reportError('onEnd', e); }
  }
}
