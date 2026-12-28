// server/match/match/platform.js — Match methods: the platform interface of the server/match/Match.js header
// (server/lobby.js ⇄ Match) — start, handle (validation, error isolation, flush; the intents themselves: intents.js
// _handle), setLoadout (INFO_CHECK only), setSkins (any phase), setDiy (INFO_CHECK / BAND_DRAFT; 规程: the 确定自选编队 lineup, also during that step until ready), onDisconnect / onReconnect and the full resync of one human, onLeave and 中途退出
// = elimination (_quit), dispose.
// Installed on Match.prototype by server/match/Match.js (a method container: never instantiated; `this` is the match).

/** @import { Match, SpectatorSeat } from '../Match.js' */
/** @import { PlayerState } from '../PlayerState.js' */
/** @import { Battle } from '../../sim/Battle.js' */
/** @import { Ok, Fail } from './common.js' */
import { C2S } from '../../../shared/protocol.js';
import { PHASE, PREP_PHASES, ERR } from '../../../shared/constants.js';
import { syntheticResult } from '../fields.js';
import { FLOW_TICKER_PRIORITY, OK, fail } from './common.js';
import { msg } from '../../../shared/i18n.js';
import { nameParam } from '../../../shared/botNames.js';

const GAME_TYPES = new Set(Object.keys(C2S).filter((t) => Object.hasOwn(C2S, t) && (t.startsWith('g.') || t.startsWith('b.'))));

export class MatchPlatform {
  /** @this {Match} */
  start() {
    if (this.disposed || this.ended || this.phase !== PHASE.LOBBY) return;
    this.guard(() => {
      if (!this.gd.visibleChess.length || this.pool.entries.size === 0) {
        this.log.error?.(`[match ${this.roomCode}] game data unusable (no chess pool) — ending the match`);
        this.phase = PHASE.INFO_CHECK;
        this.markPublic();
        this.flush(true);
        this.finish({ victory: false, reason: 'error' });
        return;
      }
      this.enterInfoCheck();
    });
  }

  /**
   * @param {string} playerId
   * @param {{ t: string }} msg validated intent
   * @returns {{ ok: true } | { error: string, detail?: string }}
   * @this {Match}
   */
  handle(playerId, msg) {
    const ps = this.players.get(playerId) || this.spectators.get(playerId);
    if (!ps || ps.isBot || ps.left) return fail(ERR.NOT_IN_ROOM);
    // a spectator seat only watches (the platform routes nothing else of it)
    if (ps.spectator && (!msg || msg.t !== 'g.watch')) return fail(ERR.SPECTATOR);
    if (this.disposed || this.ended) {
      // a battle report that crossed the match end (the last b.progress of a field) is stale: ignored, never an error
      // (DESIGN §14 — an error frame without a rid would surface as a toast in the browser)
      return this.clientCombat && msg && (msg.t === 'b.progress' || msg.t === 'b.result') ? OK : fail(ERR.WRONG_PHASE);
    }
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string' || !GAME_TYPES.has(msg.t)) return fail(ERR.BAD_MSG);
    let res;
    try {
      // (a spectator seat gets here with g.watch only, which takes either)
      res = this._handle(/** @type {PlayerState} */ (ps), msg);
    } catch (e) {
      this.reportError(`handle ${msg.t}`, e);
      res = fail(ERR.INTERNAL);
    }
    try { this.flush(); } catch (e) { this.reportError('flush', e); }
    if (res && typeof res === 'object' && res.error) return res;
    return OK;
  }

  /**
   * room.loadout during the match (DESIGN §16): while the briefing or the strategy draft runs (the 干员调配 entries of
   * both screens; the same window as setDiy, maintainer decision 2026-10-14 — nothing reads the loadout before the
   * prep); the lobby already checked it against the data (PlayerState.setLoadout re-checks it). `ops` (0.2.2): the
   * per-operator 潜能 / 练度 that come with it (undefined = unchanged).
   * @param {string} playerId
   * @param {Record<string, { skill: number, module: string|null }> | null} loadout
   * @param {Record<string, { potential: number, cultivate: number }> | null} [ops]
   * @returns {{ ok: true } | { error: string, detail?: string }}
   * @this {Match}
   */
  setLoadout(playerId, loadout, ops = undefined) {
    const ps = this.players.get(playerId);
    if (!ps || ps.isBot || ps.left) return fail(ERR.NOT_IN_ROOM);
    if (this.disposed || this.ended || this.infoOutcome || (this.phase !== PHASE.INFO_CHECK && this.phase !== PHASE.BAND_DRAFT)) {
      return fail(ERR.WRONG_PHASE, 'loadout locked for this match');
    }
    /** @type {Ok | Fail} */
    let res = OK;
    this.guard(() => {
      if (!ps.setLoadout(loadout, ops)) { res = fail(ERR.BAD_TARGET, 'loadout does not match the game data'); return; }
      this.markPrivate(ps);
    });
    return res;
  }

  /**
   * room.skins during the match (docs/rules/upstream.md 「오퍼레이터 스킨」): accepted in ANY phase, unlike the loadout —
   * an outfit changes only how a piece looks, and it is public. The own view, the prep scouts and the boss partner
   * (markPrivate) and m.public get it; a running battle keeps the outfits its units started with (Unit.skin) and the
   * client may re-read the public map. PlayerState.setSkins re-checks the map and refuses a bad one without clearing
   * the stored choice.
   * @param {string} playerId
   * @param {Record<string, string> | null} skins
   * @returns {{ ok: true } | { error: string, detail?: string }}
   * @this {Match}
   */
  setSkins(playerId, skins) {
    const ps = this.players.get(playerId);
    if (!ps || ps.isBot || ps.left) return fail(ERR.NOT_IN_ROOM);
    if (this.disposed) return fail(ERR.WRONG_PHASE, 'match over');
    /** @type {Ok | Fail} */
    let res = OK;
    this.guard(() => {
      if (!ps.setSkins(skins ?? {})) { res = fail(ERR.BAD_MSG, 'bad skin selection'); return; }
      this.markPrivate(ps); // (and m.public)
    });
    return res;
  }

  /**
   * room.diy during the match (local feature, maintainer decision 2026-10-09 — 맹약별 선발 프리셋; docs/rules/diy.md): the 自选
   * picks still change THIS match while the briefing or the strategy draft runs (规程: and its 确定自选编队 until the seat
   * readies — the lineup, match/diyChoose.js setDiyLineup), as long as none of the player's 自选
   * stock has been drawn (the stock is first read by the prep's shop, rewards and effects, so re-making it draws no
   * randomness). Afterwards (or refused) the lobby keeps the picks for the next match.
   * @param {string} playerId
   * @param {Record<string, { charId: string, skillIndex?: number, uniEquipId?: string|null }>} picks checked by the lobby
   * @returns {{ ok: true } | { error: string, detail?: string }}
   * @this {Match}
   */
  setDiy(playerId, picks) {
    const ps = this.players.get(playerId);
    if (!ps || ps.isBot || ps.left) return fail(ERR.NOT_IN_ROOM);
    // 规程: 确定自选编队 takes a new lineup too while the seat is not ready (its preset box, maintainer decision 2026-11-13)
    const choosing = this.phase === PHASE.DIY_CHOOSE && !!this.gd.diyChoose && !ps.diyChooseReady;
    if (this.disposed || this.ended || this.infoOutcome || (this.phase !== PHASE.INFO_CHECK && this.phase !== PHASE.BAND_DRAFT && !choosing)) {
      return fail(ERR.WRONG_PHASE, 'DIY picks locked for this match');
    }
    if (ps.diyStock && [...ps.diyStock.entries.values()].some((e) => e.left !== e.cap)) return fail(ERR.WRONG_PHASE, 'DIY stock already drawn');
    /** @type {Ok | Fail} */
    let res = OK;
    this.guard(() => {
      // 规程: the seat's 自选编队 for the 确定自选编队 step; nothing is fielded yet (match/diyChoose.js)
      if (this.gd.diyChoose) {
        if (!this.setDiyLineup(ps, picks)) res = fail(ERR.BAD_TARGET, 'DIY picks do not match the game data');
        else this.markPrivate(ps);
        return;
      }
      if (!ps.setDiy(picks)) { res = fail(ERR.BAD_TARGET, 'DIY picks do not match the game data'); return; }
      ps.initDiyStock(new Set([...this.disabledBonds, ...this.staticInactiveBonds]));
      ps.recompute();
      this.markPrivate(ps);
    });
    return res;
  }

  /** @param {string} playerId @this {Match} */
  onDisconnect(playerId) {
    const ps = this.players.get(playerId);
    if (!ps || ps.isBot || this.disposed) return;
    this.guard(() => {
      ps.connected = false;
      // a paused solo battle resumes (the server takes the field over; nobody is left to resume it)
      this._resume();
      if (this.clientCombat) this._authorityLost(ps, 'disconnect');
      this.markPublic();
      this.maybeEndDiyChoose();
    });
  }

  /** @param {string} playerId @this {Match} */
  onReconnect(playerId) {
    const ps = this.players.get(playerId);
    if (!ps || ps.isBot || ps.left || this.disposed) return;
    this.guard(() => {
      const was = ps.connected;
      ps.connected = true;
      this._resync(ps);
      if (!was) this.markPublic();
    });
  }

  /**
   * The full state of one human (a reconnect, a resync, a spectator seat): m.public, its m.private (players only), the
   * field it is on / watches — a spectator, like an eliminated player, the field of the player it follows (item 56),
   * else the first; in a prep phase that player's board — or the result once ended.
   * @param {PlayerState | SpectatorSeat} ps
   * @this {Match}
   */
  _resync(ps) {
    const playerId = ps.playerId;
    this.sendTo(playerId, this.publicView());
    // the next broadcast is whole: its delta would be against the previous broadcast, not this newer state
    this._publicWholeNext();
    if (!this.ended) {
      if (!ps.spectator) {
        // (a player seat: the casts say what `!ps.spectator` means — the plain configuration does not narrow on it)
        /** @type {PlayerState} */ (ps)._lastPriv = null;
        this._sendPrivate(/** @type {PlayerState} */ (ps), true);
        // the round damage panel (settle.js _sendRoundDamage): the last round's numbers; in 联防 the own battle is over and
        // its field gone, so a page loaded anew reads this round's from here before the settlement sends them
        const over = this.phase === PHASE.UNITE ? this.lastResults.get(playerId) : null;
        if (over) this._sendRoundDamage(/** @type {PlayerState} */ (ps), over);
        else if (/** @type {PlayerState} */ (ps).roundDmg) this.sendTo(playerId, /** @type {PlayerState} */ (ps).roundDmg);
      }
      if (this.clientCombat) {
        this._resendBattle(ps);
        if (!ps.spectator) this._sendOwnAside(/** @type {PlayerState} */ (ps));
      }
      else if (!this.fields.length && this._follows(ps)) this._followScout(ps, { keep: true });
      else {
        let fid = this.watchers.get(playerId);
        if (!fid && ps.spectator && this.fields.length) { fid = (this._watchTargetField(ps, this.fields) || this.fields[0]).fieldId; this.watchers.set(playerId, fid); }
        if (fid) this._sendField(playerId, fid);
      }
    } else if (this.lastResultMsg) {
      this.sendTo(playerId, { ...this.lastResultMsg, playerId });
    }
  }

  /** @param {string} playerId @this {Match} */
  onLeave(playerId) {
    const ps = this.players.get(playerId);
    if (!ps || ps.isBot || ps.left || this.disposed) return;
    this.guard(() => {
      ps.left = true;
      ps.connected = false;
      ps.autoplay = false;
      this.watchers.delete(playerId);
      if (this.ended) return;
      this._resume();
      if (this.clientCombat) this._authorityLost(ps, 'left');
      this.markPublic();
      if (!this.order.some((p) => !p.isBot && !p.left)) {
        this.finish({ victory: false, reason: 'abandoned' });
        return;
      }
      this._quit(ps);
    });
  }

  /**
   * 中途退出 counts as elimination (research 00-INDEX §3, 01 §9, 06 §7 / §10.3): every copy the player holds goes back
   * to the shared pool at once, and the seat has no place in later rounds, the Final Assault pairing or the boss pool
   * (bloodPoint per player alive at the fight's start, DESIGN §25.13.4). Rounds passed = the rounds the player had
   * survived when leaving.
   * @param {PlayerState} ps
   * @this {Match}
   */
  _quit(ps) {
    this.maybeEndInfo();
    this.maybeEndRestart();
    if (!ps.alive) return;
    const phase = this.phase;
    const d = this.draft;
    if (phase === PHASE.BAND_DRAFT && d && !d.picks[ps.playerId]) {
      // the departed seat passes its turn with the default band (never one a teammate holds — defaultBand)
      const turn = this.draftTurn() === ps.playerId;
      d.picks[ps.playerId] = this.defaultBand(ps.playerId);
      ps.bandId = d.picks[ps.playerId];
      if (turn) this.startDraftTurn();
    }
    // 确定自选编队 waits for nobody who has gone
    if (phase === PHASE.DIY_CHOOSE) this.maybeEndDiyChoose();
    const passedRound = phase === PHASE.SETTLE ? this.round + 1 : Math.max(1, this.round);
    // its own normal battle has nobody left to fight for
    for (const f of this.fields) {
      if (f.live && f.kind === 'normal' && f.players.length === 1 && f.players[0] === ps.playerId) {
        if (this.clientCombat && f.cc) {
          if (!f.result) f.result = syntheticResult(f.players);
          this._fieldDone(f);
          continue;
        }
        // (a field the server runs: its battle is up)
        try { /** @type {Battle} */ (f.battle).forceEnd('left'); } catch (e) { this.reportError('quit forceEnd', e); }
      }
    }
    // a custom 「共享」 match: the seat takes its part of the team LP with it — the pool × its starting LP ÷ the starting LPs
    // of the seats still in (rounded), at least 1 left for them (maintainer decision 2026-10-18; the official Final
    // Assault keeps the pool whole)
    if (this.gd.lpShared && this.teamLp != null) {
      const still = this.alivePlayers();
      const sum = still.reduce((s, p) => s + Math.max(0, p.lpStart ?? 0), 0);
      const part = sum > 0 ? Math.round((this.teamLp * Math.max(0, ps.lpStart ?? 0)) / sum) : 0;
      const others = still.some((p) => p !== ps);
      this.teamLp = Math.max(others ? Math.min(this.teamLp, 1) : 0, this.teamLp - part);
    }
    ps.lp = 0;
    ps.eliminate(passedRound);
    this.tickerText(msg('{name}博士中途退出了模拟', { name: nameParam(ps.name) }), FLOW_TICKER_PRIORITY, { type: 'PLAYER_LEFT', playerId: ps.playerId });
    if (this.bossWaves && PREP_PHASES.has(phase)) {
      // before the boss fight: pair the players left again (the prep preview shows the new partner / template); a
      // player moved to the other half re-checks its board there at once (recompute → deployMap, marks it private)
      this._planBossWaves();
      for (const p of this.alivePlayers()) p.recompute();
    }
    // whoever scouted the departed player's board follows the next player still in (item 56)
    for (const v of this._viewers()) if (this.watchers.get(v.playerId) === `n:${ps.playerId}`) this._followScout(v);
    this.markPublic();
    if (this.teamLp != null) this._syncTeamLp();
    if (!this.alivePlayers().length) {
      // only eliminated spectators are left
      this.finish({ victory: false, reason: 'eliminated' });
      return;
    }
    if (phase === PHASE.SP_DRAFT && this.sp && this.spTurn() === ps.playerId) this.startSpTurn();
    else if (phase === PHASE.ASCENSION_PICK) this._ascensionPicksMoved();
    else if (phase === PHASE.PREP) this.maybeEndPrep();
  }

  /** @this {Match} */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.runner) { try { this.runner.stop(); } catch { /* ignore */ } }
    this._stopClientCombat();
    for (const h of this._timers) { try { this.sched.clearTimeout(h); } catch { /* ignore */ } }
    this._timers.clear();
    // (through a cast: a part's own `this._pubTimer =` would declare the field again, types/README.md "Split classes")
    if (this._pubTimer) { try { this.sched.clearTimeout(/** @type {ReturnType<typeof setTimeout>} */ (this._pubTimer)); } catch { /* ignore */ } /** @type {Match} */ (this)._pubTimer = null; }
    if (this.ownsScheduler) this.sched.dispose();
  }
}
