// server/match/match/intents.js — Match methods: the g.* / b.* intent router (_handle: the prep intents go to
// PlayerState, the drafts, watching, the pause and the battle reports to the match), emotes, AI 托管 (setAutoplay,
// kickBot) and g.unitStats (the stats the board's units start their next battle with: a preview battle, started, read
// and dropped).
// Installed on Match.prototype by server/match/Match.js (a method container: never instantiated; `this` is the match).

/** @import { Match } from '../Match.js' */
/** @import { PlayerState } from '../PlayerState.js' */
import { unitStatsEntry, isUiThemeId, wornUiTheme } from '../../../shared/protocol.js';
import { PHASE, ERR, EMOTES, EMOTE_COOLDOWN_MS, GEO } from '../../../shared/constants.js';
import { deriveSeed } from '../../sim/rng.js';
import { OK, fail } from './common.js';
import { onHumanEmote } from '../botEmotes.js';
import { emoteSet } from '../../../shared/emote-art.js'; // local patch: user emote pictures
import { simRuleFlags } from '../../../shared/ruleset.js';
import { seasonFeature } from '../../../shared/seasons.js';

/** g.theme (setUiTheme): the theme each seat wears, '' (absent) = the default look; m.public reads it (seatUiTheme). */
const SEAT_THEMES = /** @type {WeakMap<PlayerState, string>} */ (new WeakMap());
/** The official UI theme a seat wears in this match (g.theme), '' for the default look. @param {PlayerState} ps */
export const seatUiTheme = (ps) => SEAT_THEMES.get(ps) || '';

export class MatchIntents {
  /**
   * @param {PlayerState} ps
   * @param {any} msg an intent as shared/protocol.js C2S checked it: its fields depend on `t` (handle's own is `{ t }`) — any: one shape per `t`, each checked by C2S before it gets here
   * @this {Match}
   */
  _handle(ps, msg) {
    switch (msg.t) {
      case 'g.infoReady':
        if (this.phase !== PHASE.INFO_CHECK) return fail(ERR.WRONG_PHASE);
        if (!ps.infoReady) { ps.infoReady = true; this.markPublic(); this.maybeEndInfo(); }
        return OK;
      // the briefing's reroll vote (MatchPhases.maybeEndInfo), separate from ready (`cancel` takes it back)
      case 'g.infoReroll': return this.voteReroll(ps, msg.cancel === true);
      // 规程 solo's briefing: the core bond group that plays (MatchPhases.pickBondGroup)
      case 'g.bondGroup': return this.pickBondGroup(ps, msg.idx);
      // the in-match 重新开始 vote (MatchRestart.voteRestart): propose / yes / no / cancel
      case 'g.restart': return this.voteRestart(ps, msg.op, msg.target);
      case 'g.band': return this.pickBand(ps, msg.bandId);
      case 'g.bandSkip': return this.skipBand(ps);
      // the strategy highlighted in the draft screen (what a timed-out turn takes, timeoutBand)
      case 'g.bandFocus': return this.bandFocus(ps, msg.bandId ?? null);
      // 编队确认: the seat is done (MatchPhases.draftReady)
      case 'g.draftReady': return this.draftReady(ps);
      // 确定自选编队 (规程, match/diyChoose.js): the slots brought into the match, and 准备就绪 / 取消准备
      case 'g.diyChoose': return this.diyChoose(ps, msg.slots);
      case 'g.diyReady': return this.diyReady(ps, msg.cancel === true);
      case 'g.buy': return ps.buy(msg.slot);
      case 'g.refresh': return ps.refresh();
      case 'g.freeze': return ps.freeze();
      case 'g.levelUp': return ps.levelUp();
      case 'g.sell': return ps.sell(msg.uid);
      // dir: the deploy wheel's facing (DESIGN §3; absent ⇒ PlayerState reads to.dir, then RIGHT)
      case 'g.move': return ps.move(msg.uid, msg.to, msg.dir);
      case 'g.equip': return ps.equip(msg.itemUid, msg.targetUid, msg.replaceUid ?? null);
      case 'g.art': return ps.useArt(msg.itemUid, msg.row, msg.col, msg.dir);
      case 'g.destroy': return ps.destroy(msg.uid);
      // 规程's active 指令 (match/bandSkill.js): the target its stage asks for — uid, slot, or row + col
      case 'g.bandSkill': return this.useBandSkill(ps, msg);
      case 'g.reward': return ps.pickReward(msg.idx);
      case 'g.choice': return msg.choiceId !== undefined
        ? this.pickPersonalChoice(ps, msg.idx, msg.choiceId)
        : this.pickCard(ps, msg.idx);
      case 'g.surrender': return this.voteSurrender(ps, msg);
      case 'g.ready': return ps.setReady(!!msg.ready);
      case 'g.emote': return this.emote(ps, msg.id, msg.set); // local patch: emote set
      // playerId: the player tapped (a shared field names two) — the watch preference (item 56)
      case 'g.watch': return this.watch(ps, msg.fieldId, msg.playerId ?? null);
      case 'g.autoplay': return this.setAutoplay(ps, !!msg.on);
      case 'g.pause': return this.setPause(ps, !!msg.on);
      // the official UI theme the player's page wears (docs/rules/ui.md 「우르수스 단결단 테마 HUD」): public, display only
      case 'g.theme': return this.setUiTheme(ps, msg.theme);
      // the stats the board's units start their next battle with (the detail card in prep, user playtest #4 item 7)
      case 'g.unitStats': return this.unitStats(ps, msg.seq ?? null);
      case 'g.leave': this.onLeave(ps.playerId); return OK;
      case 'b.progress': return this._onProgress(ps, msg);
      case 'b.result': return this._onResult(ps, msg);
      default: return fail(ERR.BAD_MSG);
    }
  }

  /** @param {PlayerState} ps @param {string} id @param {unknown} set @this {Match} */
  emote(ps, id, set) {
    if (!EMOTES.includes(id)) return fail(ERR.BAD_MSG, 'unknown emote');
    const now = this.sched.now();
    if (now - ps.lastEmoteAt < EMOTE_COOLDOWN_MS) return fail(ERR.RATE);
    ps.lastEmoteAt = now;
    this.broadcast({ t: 'm.emote', playerId: ps.playerId, id, ...(emoteSet(set) === 'user' ? { set: 'user' } : {}) }); // local patch: user pictures
    // an AI teammate can react to a human's emote (server/match/botEmotes.js, SP_BOT_EMOTES=0 silences it), a user-set
    // picture too, by the id it was sent under
    onHumanEmote(this, ps.playerId, id);
    return OK;
  }

  /**
   * g.theme { theme }: the official UI theme this player's page wears (settings.uiTheme — ui/prefab/theme.js matchTheme), so
   * teammates draw that player's bond discs in it (m.public players[].theme; the 队员信息 dialog's rows, official — and a
   * teammate's bond strip and bond dialog). Any phase, eliminated players too; display only, no rule reads it. A theme
   * this match's season does not wear (ac_n_iron outside 规程) is kept as '' — the default look. An unknown id never
   * gets here (C2S isUiThemeId: BAD_MSG).
   * @param {PlayerState} ps @param {unknown} theme @this {Match}
   */
  setUiTheme(ps, theme) {
    if (!isUiThemeId(theme)) return fail(ERR.BAD_MSG, 'unknown theme');
    const worn = wornUiTheme(theme, this.season);
    if ((SEAT_THEMES.get(ps) || '') === worn) return OK;
    if (worn) SEAT_THEMES.set(ps, worn);
    else SEAT_THEMES.delete(ps);
    this.markPublic();
    return OK;
  }

  /** @param {PlayerState} ps @param {boolean} on @this {Match} */
  setAutoplay(ps, on) {
    if (ps.autoplay === on) return OK;
    ps.autoplay = on;
    this.markPublic();
    if (on) this.kickBot(ps);
    // a seat under AI 托管 has no say in a restart vote (restart.js restartVoters)
    if (on) this.maybeEndRestart();
    return OK;
  }

  /**
   * Let the bot act for a (newly) bot-controlled seat in the current phase.
   * @param {PlayerState} ps
   * @this {Match}
   */
  kickBot(ps) {
    if (!ps.botControlled || this.ended) return;
    if (this.phase === PHASE.INFO_CHECK && !ps.infoReady) { ps.infoReady = true; this.markPublic(); this.maybeEndInfo(); }
    else if (this.phase === PHASE.BAND_DRAFT && this.draftTurn() === ps.playerId) this.scheduleBandBot();
    else if (this.phase === PHASE.BAND_DRAFT && this.draft?.confirm) this.maybeEndDraftConfirm();
    else if (this.phase === PHASE.DIY_CHOOSE && !ps.diyChooseReady) { ps.diyChooseReady = true; this.markPublic(); this.maybeEndDiyChoose(); }
    else if (this.phase === PHASE.SP_DRAFT && this.spTurn() === ps.playerId) this.scheduleSpBot();
    else if (this.phase === PHASE.PREP && ps.alive && !ps.ready) this.scheduleBotPrep(ps, 0);
  }

  /**
   * g.unitStats { seq? } (user playtest #4 item 7: the detail card showed fixed record stats): the stats every unit of
   * the player's board will fight with at the start of its next battle — equipment, bonds and their layers, 特质, the
   * band and 机变 effects — computed exactly by the shared sim. The player's battle input after the onBattleStart meta
   * handlers (`ev.preview: true`, no enemies — those handlers must not change the match for a preview) builds a Battle
   * of the battle's options that is started (the whole initial deployment at once + battleStart hooks, what is scheduled for
   * that moment included), read and dropped: it is never stepped and no skill starts (`flags.statsPreview`), so skills and
   * what comes later do not show. Pushed to the player as `m.unitStats { seq, round, units }`
   * (units: shared/protocol.js unitStatsEntry, board operators and summons by uid); cached per input (a build costs
   * ≈ 0.3–0.7 ms). Prep phases only (ROUND_START, 机变, PREP); a battle's live stats come from the browser's own sim.
   * @param {PlayerState} ps @param {number|null} seq echoed (the client keeps the newest answer)
   * @this {Match}
   */
  unitStats(ps, seq = null) {
    if (!ps.alive) return fail(ERR.ELIMINATED);
    if (this.phase !== PHASE.ROUND_START && this.phase !== PHASE.SP_DRAFT && this.phase !== PHASE.PREP) return fail(ERR.WRONG_PHASE);
    const units = this._unitStatsOf(ps);
    this.sendTo(ps.playerId, { t: 'm.unitStats', seq: Number.isInteger(seq) ? seq : null, round: this.round, units });
    return OK;
  }

  /**
   * The start-of-battle stats of a player's board units (see unitStats); [] when the preview battle cannot be built. A
   * unit the battle start itself knocks out (阿戈尔's devour) shows what it stood there with.
   * @param {PlayerState} ps
   * @this {Match}
   */
  _unitStatsOf(ps) {
    const input = ps.battleInput({ side: 'L', colOffset: 0 });
    const ev = { input, kind: 'normal', round: this.round, preview: true };
    this.dispatch(ps, 'onBattleStart', ev);
    const players = [ev.input && typeof ev.input === 'object' ? ev.input : input];
    const relics = this.relicFlags([ps], { stats: true });
    let key = null;
    try { key = JSON.stringify([this.round, this.stageId, this.battleContent, players, relics]); } catch { key = null; }
    if (!this._unitStatsCache) this._unitStatsCache = new WeakMap(); // PlayerState → { key, units } (the last preview)
    const cached = this._unitStatsCache.get(ps);
    if (key && cached && cached.key === key) return cached.units;
    const units = [];
    // the flags of the battle it previews: a normal round gains IN_BATTLE layers from its start (a <战斗开始时> layer gain
    // raises bond stats at t = 0 there too); the Final Assault / Hidden Core only where the season stacks them there
    // (shared/seasons.js bossLayerGains; previewed as a normal field)
    const bossRound = this.round === this.gd.bossRound || this.round === this.gd.hiddenRound;
    const b = this.newBattle({
      seed: deriveSeed(this.seed, `preview:${this.round}:${ps.seat}`), kind: 'normal', modeId: this.modeId, round: this.round,
      stageId: this.stageId, rect: { ...GEO.NORMAL_RECT }, timeLimit: 60, players, spawns: [], routes: this.wave ? this.wave.routes : [],
      sharedBoss: null, flags: { layerGainsEnabled: !bossRound || seasonFeature(this.season, 'bossLayerGains'), ...this.gd.dp, ...simRuleFlags(this.ruleset, this.ascension), ...relics,
        statsPreview: true, // no skill starts on deployment (server/sim/skills.js reset), no random ally is drawn (the kits)
        prebuiltInterval: 0 }, // every piece down and `battleStart` run within start(): nothing steps the battle to the later ones
      fieldId: `n:${ps.playerId}`, recordEvents: false,
    });
    const board = () => (Array.isArray(b.allyUnits) ? b.allyUnits : []).filter((u) => u && Number.isInteger(u.uid) && (u.kind === 'op' || u.kind === 'token'));
    // what follows a unit's state reads it now, at full HP (server/sim/content/relics.js following; maintainer decision 2026-12-25)
    const look = () => {
      b._runScheduled(); // due at this moment: the layers just gained in what reads them, the auras that search at once
      const had = board().filter((u) => u.alive).map((u) => /** @type {const} */ ([u, u.hpRatio]));
      for (const [u] of had) u.hp = u.s.maxHp;
      b.emit('statsPreview', {});
      for (const [u, ratio] of had) u.hp = u.s.maxHp * ratio; // (the ratio is what a change of the max HP keeps)
    };
    try {
      if (typeof b.start === 'function') { // (a stand-in for the battle without one has no units to show)
        /** @type {Map<unknown, ReturnType<typeof unitStatsEntry>>} */
        const deployed = new Map(); // each as the deployment is done, before anything of the battle start
        b.on('battleStart', () => { look(); for (const u of board()) deployed.set(u, unitStatsEntry(u, u.s)); }, { priority: 1e6 });
        b.start();
        look();
        for (const u of board()) units.push((u.alive ? null : deployed.get(u)) ?? unitStatsEntry(u, u.s));
      }
    } catch (e) { this.reportError('unitStats', e); }
    this._unitStatsCache.set(ps, { key, units });
    return units;
  }
}
