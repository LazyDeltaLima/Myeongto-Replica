// server/match/match/views.js — Match methods: the state builders — m.public (publicView with statusOf / fieldOf, the
// fields' progress, the teammates' live pendingLp / uniteLeft, the SETTLE uniteResult), the nextEnemies preview of
// m.private and the prep scout's m.field (prepFieldMeta: board, hand and temp as units, the scouted player's effects and
// coming enemies; in a boss round's prep on the player's half of the boss field).
// Installed on Match.prototype by server/match/Match.js (a method container: never instantiated; `this` is the match).

/** @import { Match } from '../Match.js' */
/** @import { PlayerState } from '../PlayerState.js' */
/** @import { Piece } from '../player/pieces.js' */
/** @import { PublicFrame } from './messaging.js' */
/** @import { MatchField } from './common.js' */
/** @typedef {{ x: number, y: number, dir?: string, [key: string]: unknown }} PrepUnit a prep UnitInfo: its tile (x col, y row) and facing, the rest as sent */
import { PHASE, GEO } from '../../../shared/constants.js';
import { boardOrder, pieceDir } from '../board.js';
import { bondList, offBondCounts } from '../bondsMeta.js';
import { cardView } from '../choices.js';
import { bountySpawns, escortGrants, grantSpawns, previewOf } from '../waves.js';
import { timelineAt } from '../fields.js';
import { bossFieldPlacement } from '../finalAssault.js';
import { bossFieldPaths } from '../bossPath.js';
import { battleProgress, bossTopUnits, BOSS_TOP_ROWS } from '../../sim/spec.js';
import { seasonFeature } from '../../../shared/seasons.js';
import { DRAFT_CONFIRM_SECONDS, INFO_CHECK_SECONDS } from './common.js';
import { seatUiTheme } from './intents.js';

/**
 * A scouted operator's potential (below 6) and 练度 (0.2.2), like the sim's UnitInfo: PlayerState.loadoutFor's
 * `potential` / `cultivate` (null for a stand-in or a prototype 自选 pick: neither field).
 * @param {{ potential?: number | null, cultivate?: number | null } | null} lo
 * @returns {{ potential?: number, cultivate?: number }}
 */
function cultivationInfo(lo) {
  /** @type {{ potential?: number, cultivate?: number }} */
  const out = {};
  if (lo && Number.isInteger(lo.potential) && /** @type {number} */ (lo.potential) < 6) out.potential = /** @type {number} */ (lo.potential);
  if (lo && Number.isInteger(lo.cultivate)) out.cultivate = /** @type {number} */ (lo.cultivate);
  return out;
}
/** A reported capsule numerator clamped to its denominator, else null (unknown — never a fabricated 0). */
const finiteOrNull = (/** @type {unknown} */ v, cap = Infinity) => {
  if (v == null) return null;   // Number(null) === 0: an unreported value must not read as "0 resolved"
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(Number.isFinite(cap) ? cap : Infinity, Math.trunc(n)));
};

export class MatchViews {
  /** @param {PlayerState} ps @this {Match} */
  statusOf(ps) {
    if (ps.left) return 'left';
    if (!ps.alive) return 'dead';
    switch (this.phase) {
      case PHASE.INFO_CHECK: return ps.infoReady ? 'ready' : 'deciding';
      case PHASE.DIY_CHOOSE: return this.diyChooseDone(ps) ? 'ready' : 'deciding';
      case PHASE.BAND_DRAFT:
        if (this.draft && this.draft.picks[ps.playerId]) return 'ready';
        return this.draft && this.draftTurn() === ps.playerId ? 'deciding' : 'acting';
      case PHASE.SP_DRAFT:
        if (this.sp && this.sp.picks[ps.playerId] != null) return 'ready';
        return this.sp && this.spTurn() === ps.playerId ? 'deciding' : 'acting';
      case PHASE.PREP: return ps.ready ? 'ready' : 'acting';
      case PHASE.COMBAT: case PHASE.FINAL_ASSAULT: case PHASE.HIDDEN_CORE: {
        const f = this.fields.find((x) => x.players.includes(ps.playerId));
        return f && f.live ? 'combat' : 'done';
      }
      case PHASE.UNITE: return this.unitePlan && this.unitePlan.helpers.includes(ps) ? 'helping' : 'done';
      case PHASE.ROUND_START: return 'acting';
      default: return 'done';
    }
  }

  /**
   * 规程's avatar badges, sent only by a season whose table has them (config.constants, tools/build-data.mjs
   * avatarBadgeConstants): `winStreak` — the 完美连胜 count (settle.js), when ≥ 1 — and, an alive player in a boss round,
   * `bossPct`: their share of this leader's pool (SharedBossPool.byPlayer, the BOSS_HIT broadcasts' tally) in whole
   * percent, floored, so the 20 / 50 / 80 % glow steps light when the share reaches them (the leader ranking's operator
   * rows are _leaderTopView).
   * @param {PlayerState} ps
   * @returns {{ winStreak?: number, bossPct?: number }}
   * @this {Match}
   */
  _badgeView(ps) {
    const c = this.gd.config.constants || {};
    const out = {};
    if (Array.isArray(c.winStreakThresholds) && ps.winStreak > 0) out.winStreak = ps.winStreak;
    const pool = this.bossPool;
    if (Array.isArray(c.bossDamageThresholds) && pool && ps.alive && (this.phase === PHASE.FINAL_ASSAULT || this.phase === PHASE.HIDDEN_CORE)) {
      out.bossPct = pool.maxHp > 0 ? Math.max(0, Math.min(100, Math.floor(((pool.byPlayer.get(ps.playerId) || 0) / pool.maxHp) * 100))) : 0;
    }
    return out;
  }

  /**
   * 规程's leader ranking (the right-edge list of a boss round, ui/avatarBadges.js BossRank): the match's BOSS_TOP_ROWS (3)
   * operators that dealt this leader the most, any player — one may hold two rows (the official recording; maintainer
   * decision 2026-11-15) — as { pid, chess, pct }: `pct` the operator's damage over the pool's max HP in whole percent,
   * floored, at least 1 (a listed operator dealt something) [ASSUMED·화면: the official rounding]. A player's operator rows
   * come from their field's battle (spec.js bossTopUnits — the authority's b.progress `top`, a server-run field's own
   * battle) and are scaled so they never add up past what the pool credited that player (SharedBossPool.byPlayer): the
   * page's report splits the damage, it does not add any. Ties: the lower seat, then the player's own order.
   * Alive players only; null outside a boss round or in a season without the ranking's constants (config.constants
   * bossDamageRowThresholds: 规程's table, 盟约 borrowing them — tools/build-data.mjs borrowedBossListConstants).
   * A row carries what the operator fielded as, the way the settlement's rows do (unitTally.js rowOf): `diy` = a 自选
   * slot's pick (the chess id is the slot, the page draws the picked operator), `standInFor` = the replaced operator's
   * charId of a 补位 stand-in — without them the page could only draw the slot record (its glyph 「선」).
   * @returns {Array<{ pid: string, chess: string, pct: number, diy?: { charId: string, skillIndex: number, uniEquipId: string|null }, standInFor?: string }>|null}
   * @this {Match}
   */
  _leaderTopView() {
    const c = this.gd.config.constants || {};
    const pool = this.bossPool;
    if (!Array.isArray(c.bossDamageRowThresholds) || !pool || !(pool.maxHp > 0)) return null;
    if (this.phase !== PHASE.FINAL_ASSAULT && this.phase !== PHASE.HIDDEN_CORE) return null;
    /** @type {{ pid: string, chess: string, d: number, seat: number, i: number }[]} */
    const rows = [];
    this.order.forEach((ps, seat) => {
      if (!ps.alive) return;
      const f = this.fields.find((x) => x.players.includes(ps.playerId));
      const top = !f ? null : f.battle ? bossTopUnits(f.battle)?.[ps.playerId] : f.bossTop?.[ps.playerId];
      if (!top || !Array.isArray(top.r)) return;
      const cap = Math.max(0, Number(pool.byPlayer.get(ps.playerId)) || 0);
      const scale = top.s > cap ? cap / top.s : 1;
      // the battle's rows: [chess id, damage] (spec.js bossTopUnits)
      /** @type {[unknown, unknown][]} */ (top.r).forEach(([chess, dmg], i) => {
        const d = (Number(dmg) || 0) * scale;
        if (d > 0 && typeof chess === 'string') rows.push({ pid: ps.playerId, chess, d, seat, i });
      });
    });
    if (!rows.length) return null;
    rows.sort((a, b) => b.d - a.d || a.seat - b.seat || a.i - b.i);
    const byPid = new Map(this.order.map((ps) => [ps.playerId, ps]));
    return rows.slice(0, BOSS_TOP_ROWS).map((r) => {
      /** @type {{ pid: string, chess: string, pct: number, diy?: { charId: string, skillIndex: number, uniEquipId: string|null }, standInFor?: string }} */
      const out = { pid: r.pid, chess: r.chess, pct: Math.max(1, Math.min(100, Math.floor((r.d * 100) / pool.maxHp + 1e-9))) };
      const ps = byPid.get(r.pid);
      return ps && typeof ps.fieldedAs === 'function' ? Object.assign(out, ps.fieldedAs(r.chess)) : out;
    });
  }

  /**
   * The 队员信息 dialog's operator row of a player (public/js/ui/playerDetail.js, the official
   * autochess_player_detail_chess_item): the operators on the player's board as { char, avatar?, tier, golden?, equip?, slots? } —
   * the body drawn (a 补位 stand-in's, a 自选 slot's operator: PlayerState.fieldRecord, like the prep scout's units), its
   * tier and elite state, and when it carries something the field's equipment bar: `equip` one entry per item (1 = golden),
   * `slots` its equipment slots when they are not two (the bar is then left out, as on the field). Display
   * only, no rule reads it. Sorted by tier, elites first, then the board's order; [] once eliminated.
   * [ASSUMED·화면: the official row's pieces — the board only, not the 整备区 — and their order]
   * @param {PlayerState} ps
   * @returns {Array<{ char: string, avatar?: string, tier: number, golden?: true, equip?: number[], slots?: number }>}
   * @this {Match}
   */
  _lineupView(ps) {
    if (!ps.alive) return [];
    const gd = ps.gd || this.gd;
    const out = [];
    let i = 0;
    for (const { piece } of boardOrder(ps.board)) {
      if (piece.kind !== 'chess') continue;
      const chess = gd.chess(piece.id);
      const rec = chess ? ps.fieldRecord(chess) : null;
      const char = (rec && rec.charId) || piece.id;
      const avatar = rec && rec.assets && rec.assets.avatar;
      /** @type {{ char: string, avatar?: string, tier: number, golden?: true, equip?: number[], slots?: number }} */
      const v = { char, tier: rec && Number.isInteger(rec.tier) ? rec.tier : 1 };
      if (avatar && avatar !== char) v.avatar = avatar;
      if (rec && rec.isGolden) v.golden = true;
      // the field's equipment bar (render/hud-bars.js EquipBar): one pill per item, 1 = a golden item's gold pill; the
      // slots only past the usual two (an operator with more shows no bar, as on the field)
      if (Array.isArray(piece.items) && piece.items.length) {
        v.equip = piece.items.map((/** @type {Piece | null} */ it) => (gd.isGolden(it && it.id) ? 1 : 0));
        const slots = gd.equipSlotsOf(piece.id);
        if (slots !== 2) v.slots = slots;
      }
      out.push({ v, i: i++ });
    }
    out.sort((a, b) => b.v.tier - a.v.tier || (b.v.golden ? 1 : 0) - (a.v.golden ? 1 : 0) || a.i - b.i);
    return out.map((x) => x.v);
  }

  /** @param {{ playerId: string }} ps @this {Match} */
  fieldOf(ps) {
    const f = this.fields.find((x) => x.players.includes(ps.playerId));
    return f ? f.fieldId : null;
  }

  /** @this {Match} */
  publicView() {
    /** @type {PublicFrame} the fixed keys here, the phase's own ones added below */
    const v = {
      t: 'm.public',
      phase: this.phase,
      round: this.round,
      lastRound: this.gd.lastRound,
      deadline: this.deadline,
      serverNow: this.sched.now(),
      modeId: this.modeId,
      // the room size, only in an 8-player match (absent = a 4-seat co-op or solo match)
      ...(this.size > 4 ? { size: this.size } : {}),
      difficulty: this.difficulty,
      // 규칙 모드 (shared/ruleset.js): the client hides what the ruleset turns off (the briefing's battlefield card, 重新抽取)
      ruleset: this.ruleset,
      // 临界 (server/lobby.js 「临界」): the step, only in a 临界 match
      ...(this.ascension !== null ? { ascension: this.ascension } : {}),
      stageId: this.stageId,
      factions: this.factions.slice(),
      disabledBonds: [...new Set([...this.disabledBonds, ...this.staticInactiveBonds])].sort(),
      drawnDisabledBonds: this.disabledBonds.slice(),
      bannedChess: this.bannedChess.slice(),
      // 规程 solo (match/phases.js pickBondGroup): the briefing's two core bond groups and the one that plays
      ...(this.bondGroups ? { bondGroups: { groups: this.bondGroups.groups.map((g) => g.slice()), picked: this.bondGroups.picked } } : {}),
      bossId: this.bossId,
      hiddenBossId: this.hiddenBossId,
      bossRound: this.gd.bossRound,
      hiddenRound: this.gd.hiddenRound,
      spRound: this.gd.spRounds().includes(this.round),
      // DESIGN §14: 'client' = battles are simulated by the browsers (b.start specs), 'server' = legacy streaming
      combatMode: this.clientCombat ? 'client' : 'server',
      // solo pause (g.pause, DESIGN §14): the battle, its field clock and every deadline are frozen while true
      paused: !!this.paused,
      players: this.order.map((ps) => ({
        playerId: ps.playerId,
        seat: ps.seat,
        name: ps.name,
        isBot: ps.isBot,
        connected: ps.isBot || (ps.connected && !ps.left),
        alive: ps.alive,
        lp: Math.max(0, ps.lp),
        bandId: ps.bandId,
        shopLevel: ps.shop.level,
        boardCount: ps.deployCount,
        ready: this.phase === PHASE.INFO_CHECK ? ps.infoReady : this.phase === PHASE.DIY_CHOOSE ? this.diyChooseDone(ps) : ps.ready,
        // the briefing's 重新抽取 vote (phases.js maybeEndInfo), only while INFO_CHECK runs
        ...(this.phase === PHASE.INFO_CHECK && ps.infoReroll ? { reroll: true } : {}),
        // the strategy draft's 编队确认: the seat is done (phases.js draftReady)
        ...(this.phase === PHASE.BAND_DRAFT && this.draft?.confirm?.ready.has(ps.playerId) ? { confirmReady: true } : {}),
        // the strip of a teammate watching this player (DESIGN §20.15): every bond with members, layers or an active tier
        // (= the player's own m.private list without thresholds / countsHand — the client reads those from bonds.json),
        // this round's in-battle gains included once the COMBAT phase ended (PlayerState.bondsView); [] once eliminated —
        // nobody can watch an eliminated player (g.watch refuses them, they have no field) and the result screen reads
        // m.result's own bonds, so their layers would only cost every m.public bytes for the rest of the match
        // (the mode-off bonds with members included, `off: true`, as in m.private — bondsMeta.offBondCounts)
        bonds: ps.alive ? bondList(this.gd, ps.bondsView(), { off: offBondCounts(ps.gd || this.gd, ps) }) : [],
        // the 队员信息 dialog's operators (_lineupView)
        lineup: this._lineupView(ps),
        fieldId: this.fieldOf(ps),
        status: this.statusOf(ps),
        autoplay: ps.autoplay,
        // 临界 (match/ascension.js): the enemy cards and relics the player holds, and the pick it has open (`choosing`)
        ...this.ascensionView(ps),
        ...(ps.personalChoice?.kind === 'enemyCard' || ps.personalChoice?.kind === 'relic' ? { choosing: ps.personalChoice.kind } : {}),
        // the LP this round's own battle will cost at settlement so far (COMBAT / 联防 only, omitted when 0)
        ...this._pendingLpView(ps),
        // 规程's avatar badges: 完美连胜, and in a boss round the share of the leader (_badgeView)
        ...this._badgeView(ps),
        // operator skins (docs/rules/upstream.md 「오퍼레이터 스킨」): PUBLIC — how teammates see this player's outfits
        // (a seat card, a unit whose UnitInfo they re-read); omitted when empty
        ...(ps.skins && Object.keys(ps.skins).length ? { skins: ps.skins } : {}),
        // 名片干员 (PlayerState.card): PUBLIC — the operator the 协议启动！ screen draws for a human player; omitted for bots
        ...(ps.card ? { card: ps.card } : {}),
        // the official UI theme the player's page wears (g.theme, intents.js setUiTheme): PUBLIC — teammates draw that
        // player's bond discs in it (the 队员信息 dialog's rows); omitted for the default look and for bots
        ...(seatUiTheme(ps) ? { theme: seatUiTheme(ps) } : {}),
      })),
      fields: this.fields.map((f) => {
        /** @type {{ fieldId: string, kind: string, players: string[], live: boolean, battleId?: string | null, surrendering?: true, surrenderVote?: Record<string, unknown>, progress?: Record<string, unknown> }} */
        const v = { fieldId: f.fieldId, kind: f.kind, players: f.players.slice(), live: !!f.live };
        v.battleId = this.surrenderToken(f);
        if (f.surrendering) v.surrendering = true;
        if (f.surrenderVote) {
          const s = f.surrenderVote;
          v.surrenderVote = { by: s.by, yes: [...s.yes], voters: s.voters.slice(), deadline: s.deadline, ms: s.ms };
        }
        const pr = this._fieldProgress(f);
        if (pr) v.progress = pr;
        return v;
      }),
    };
    if (this.teamLp != null) v.teamLp = Math.max(0, Math.round(this.teamLp));
    // a boss round's pairs, drawn for this wave (pairPlayers): the client's boss-prep half and green team frame read them
    if (this.bossWaves) v.bossPairs = this.bossWaves.map((/** @type {{ players: string[] }} */ w) => w.players.slice());
    // a custom round plan (gamedata.js srcRound): the official round this one plays — the client reads the round's
    // config entry (timer gauges) at it; and a custom co-op prep's length (its gauge total, the config holds the official)
    if (this.gd.plan) v.srcRound = this.gd.srcRound(this.round);
    if (this.phase === PHASE.PREP && this.gd.custom && !this.isSolo) {
      const secs = this.gd.prepTime(this.round);
      if (secs != null) v.prepSeconds = secs;
    }
    // the briefing's vote ended the match: 'reroll' (a new match follows at once)
    if (this.infoOutcome) v.infoOutcome = this.infoOutcome;
    // the in-match 重新开始 vote (restart.js): the open vote — its proposer, the seats agreeing, its end (ms epoch) and
    // length (ms, the banner's bar) — and `restarted` once it passed (a new match follows at once)
    if (this.restartVote) v.restartVote = { target: this.restartVote.target, by: this.restartVote.by, yes: [...this.restartVote.yes], deadline: this.restartVote.deadline, ms: this.restartVote.ms };
    if (this.restartOutcome) { v.restarted = true; v.restartTarget = this.restartOutcome; }
    // the briefing: its length (the countdown gauge's total; 0 when untimed) and the first seat still voting 重新抽取
    // (phases.js rerollProposer) — the 「…提议重新抽取」 banner
    if (this.phase === PHASE.INFO_CHECK) {
      v.infoSeconds = this.soloUntimed ? 0 : this.scaled(INFO_CHECK_SECONDS * 1000) / 1000;
      const by = this.rerollProposer();
      if (by) v.rerollBy = by;
    }
    // 最终攻势 / 隐秘核心: when the overtime drain starts (ms epoch; `deadline` is the level's 120 s countdown), and in an
    // 8-player match its team LP per real second (gamedata.js bossOvertimeDrainReal: the head count's, not config's 1)
    if ((this.phase === PHASE.FINAL_ASSAULT || this.phase === PHASE.HIDDEN_CORE) && this.overtimeAt) {
      v.overtimeAt = this.overtimeAt;
      if (this.gd.large) v.overtimeDrain = this.gd.bossOvertimeDrainReal;
    }
    if (this.bossPool) v.bossHp = { hp: Math.max(0, Math.round(this.bossPool.hp)), max: Math.round(this.bossPool.maxHp) };
    // 规程's leader ranking, a boss round only (_leaderTopView)
    const leaderTop = this._leaderTopView();
    if (leaderTop) v.leaderTop = leaderTop;
    // 确定自选编队 (规程, diyChoose.js): the step's length (the countdown gauge's total; 0 when untimed); deadline = its end
    // (GameData.diyChoose is set in a season with the step: DIY_CHOOSE runs only there)
    if (this.phase === PHASE.DIY_CHOOSE) v.diyChoose = { seconds: this.soloUntimed ? 0 : this.scaled(/** @type {{ seconds: number }} */ (this.gd.diyChoose).seconds * 1000) / 1000 };
    if (this.phase === PHASE.BAND_DRAFT && this.draft) {
      const d = this.draft;
      // turnSeconds: the length of a turn (the countdown gauge's total; 0 when untimed) — deadline = turnDeadline
      /** @type {{ [key: string]: unknown, confirm?: { deadline: number, seconds: number } }} */
      const draft = v.draft = {
        order: d.order.slice(), turn: this.draftTurn(), picks: { ...d.picks }, skipsLeft: { ...d.skipsLeft }, turnDeadline: d.turnDeadline || 0,
        turnSeconds: d.untimed ? 0 : this.bandTurnMs() / 1000, untimed: !!d.untimed,
      };
      // 编队确认 after the last pick (phases.js enterDraftConfirm): its end (= m.public.deadline) and length
      if (d.confirm) draft.confirm = { deadline: d.confirm.deadline, seconds: this.scaled(DRAFT_CONFIRM_SECONDS * 1000) / 1000 };
    }
    if (this.phase === PHASE.SP_DRAFT && this.sp) {
      const s = this.sp;
      v.sp = {
        family: s.family, name: s.name, desc: s.desc, eventId: s.eventId,
        // an item card the shared equipment stock cannot cover any more shows 库存不足 (pool.js SharedItemPool)
        cards: s.cards.map((c) => ({ ...cardView(c), soldOut: c.kind === 'item' && !this.itemPool.canGain(c.id) })), order: s.order.slice(),
        turn: this.spTurn(), picks: { ...s.picks }, taken: { ...s.taken }, untimed: !!s.untimed,
      };
    }
    if (this.phase === PHASE.UNITE && this.unitePlan) v.unite = { helpers: this.unitePlan.helpers.map((/** @type {PlayerState} */ p) => p.playerId), leakers: this.unitePlan.leakers.map((/** @type {PlayerState} */ p) => p.playerId) };
    // SETTLE after a 联防: its outcome as data (settle.js uniteResultView; GitHub #235, PR #112) — { through, helpers,
    // leakers, losses: { playerId: the LP settlement charged this round } } — the client's result box reads the viewer's
    // own charge from it; absent when no 联防 resolved (the client then shows the round's own battle result)
    if (this.phase === PHASE.SETTLE && this.uniteResultView) {
      const ur = this.uniteResultView;
      v.uniteResult = { through: ur.through, helpers: ur.helpers.slice(), leakers: ur.leakers.slice(), losses: { ...ur.losses } };
    }
    // SETTLE: every alive player's LP charge of this round, { playerId: n } (settle.js roundLossesView) — the battle-end
    // banner and sound (ui/gameLogic/phases.js settleBattleEnd)
    if (this.phase === PHASE.SETTLE && this.roundLossesView) v.roundLosses = { ...this.roundLossesView };
    return v;
  }

  /**
   * m.public.fields[].progress: { killed, resolved, total, done } (teammates' waiting UI). `resolved` is the HUD
   * capsule's numerator — the field's own scheduled enemies knocked out or leaked (Battle.resolved / the reported
   * b.progress `resolved`); it is `null` (never 0) while unknown, so the client's `resolved ?? killed` fallback holds.
   * `total` is the capsule's denominator: only the enemies the round scheduled (runtime splits / summons — boss summons
   * included — are in neither part).
   * @param {MatchField | null | undefined} f
   * @this {Match}
   */
  _fieldProgress(f) {
    if (!f) return null;
    if (!f.cc) {
      const b = f.battle;
      if (!b) return null;
      const total = Number(b.total) || 0;
      return { killed: Number(b.killed) || 0, resolved: finiteOrNull(b.resolved, total), total, done: !f.live };
    }
    if (f.done && f.result) {
      let killed = 0, total = 0, own = 0, ownKnown = true;
      for (const pp of Object.values(f.result.perPlayer || {})) {
        killed += Number(pp && pp.killed) || 0;
        total += Number(pp && pp.total) || 0;
        if (Number.isFinite(pp && pp.resolved)) own += Number(pp.resolved); else ownKnown = false;
      }
      // the FIELD's numerator (the validated client result / Battle.result(): what the capsule showed) — not the sum of the
      // players' own: an enemy that spawns on one half and leaks on the other (a 联防 lane, the boss pair's crossing routes)
      // is billed to one player's `total` and to the other's leak, so their own min(total, …) clamp it to 0
      let resolved = finiteOrNull(f.result.resolved, total);
      if (resolved == null && ownKnown) resolved = Math.min(total, own);
      if (f.result.synthetic) { killed = f.progress.killed; total = f.progress.total; resolved = finiteOrNull(f.progress.resolved, total); }
      return { killed, resolved, total, done: true };
    }
    if (f.mode === 'server' && f.timeline) {
      // a server-run / bot field: no authority ever sends a b.progress, so the capsule reads the battle's own counters —
      // the timeline sample carries `resolved` (Battle.resolved: knocked out + leaked among the field's own enemies),
      // never the report-driven `progress.leaks`, which would leave such a field at 0 forever
      const [, killed, total, resolved] = timelineAt(f.timeline, this._fieldElapsed(f));
      return { killed, resolved: finiteOrNull(resolved, total), total, done: false };
    }
    const total = f.progress.total;
    return { killed: f.progress.killed, resolved: finiteOrNull(f.progress.resolved, total), total, done: false };
  }

  /**
   * LP a player's own battle of this normal round will cost at settlement so far — settle()'s min(lpCapPerRound,
   * counted leaks) — for the teammates' live LP (m.public players[].pendingLp, user playtest #3 item 2; the own client
   * counts its local battle itself). COMBAT: the recorded result once every field is done, else the field's result, else
   * the authority's b.progress leaks (a server-run field reports none before its result is released); 联防: a leaker's
   * enemies still standing on the 联防 field (_uniteLeft, uncapped in `uniteLeft`, user playtest #6 item 7), anyone
   * else's own battle count (0: they were perfect). Omitted when 0 and in every other phase (boss rounds charge the
   * merged team LP live).
   * @param {PlayerState | null | undefined} ps
   * @returns {{ pendingLp?: number, uniteLeft?: number }}
   * @this {Match}
   */
  _pendingLpView(ps) {
    if (!ps || !ps.alive || (this.phase !== PHASE.COMBAT && this.phase !== PHASE.UNITE)) return {};
    const counted = (/** @type {{ leaked?: unknown } | null | undefined} */ r) => (r && Array.isArray(r.leaked) ? r.leaked.filter((l) => l && l.counted !== false).length : 0);
    // 联防: a leaker's enemies still standing on the 联防 field (uncapped), the loss capped like settle()
    const left = this._uniteLeft(ps);
    if (left != null) {
      const loss = Math.min(this.gd.lpCapPerRound, left);
      return loss > 0 ? { uniteLeft: left, pendingLp: loss } : { uniteLeft: left };
    }
    let n = 0;
    if (this.lastResults.has(ps.playerId)) n = counted(this.lastResults.get(ps.playerId));
    else if (this.phase === PHASE.COMBAT) {
      const f = this.fields.find((x) => x && x.kind === 'normal' && Array.isArray(x.players) && x.players.includes(ps.playerId));
      if (f && f.cc) n = f.done && f.result ? counted(f.result.perPlayer && f.result.perPlayer[ps.playerId]) : Number(f.progress && f.progress.leaks) || 0;
      else if (f && f.battle) { try { n = battleProgress(f.battle).leaks; } catch { n = 0; } }
    }
    const loss = Math.min(this.gd.lpCapPerRound, Math.max(0, Math.trunc(Number(n) || 0)));
    return loss > 0 ? { pendingLp: loss } : {};
  }

  /**
   * nextEnemies preview for m.private.
   * @param {PlayerState} ps
   * @this {Match}
   */
  nextEnemiesFor(ps) {
    if (!ps.alive) return [];
    if (this.bossWaves) {
      const g = this.bossGroupOf(ps);
      if (!g) return [];
      // the escorts as the players' 临界 cards change them (phases.js _planBossWaves), a 赋予 card's marked as the battle does
      const cards = this.escortCards(/** @type {PlayerState[]} */ (g.players.map((id) => this.players.get(id))));
      const list = previewOf(escortGrants(cards, g.wave, [...g.wave.spawns, ...bountySpawns(this.gd, this.round, g.wave, ps.bounties, ps.playerId, { solo: this.isSolo, side: g.side })]));
      // a walking leader's paths (LOCAL-PATCH.md 「보스 경로 미리보기」) on this field (server/match/bossPath.js) — only
      // when the ruleset turns the preview on (shared/ruleset.js bossRoutePreview: 休闲); classic sends no path at all
      if (!this.ruleset.options.bossRoutePreview) return list;
      const lead = list.find((e) => e.boss && Array.isArray(e.start));
      const paths = lead ? bossFieldPaths(this, g).filter((/** @type {{ enemyKey: string }} */ p) => p.enemyKey === lead.enemyKey).map((/** @type {{ pts: number[][] }} */ p) => p.pts) : [];
      // (paths only when there is a lead)
      if (paths.length) /** @type {NonNullable<typeof lead>} */ (lead).paths = paths;
      return list;
    }
    const wave = this.waveFor(ps);
    if (!wave) return [];
    const bounty = bountySpawns(this.gd, this.round, wave, ps.bounties, ps.playerId, { solo: this.isSolo });
    // a 赋予 card marks the enemies it is for, as the battle does (match/combat.js _normalOpts)
    return previewOf(grantSpawns(this.activeEnemyCard(ps, this.round), [...wave.spawns, ...bounty]));
  }

  /**
   * The outfit of a scouted piece (like the sim's UnitInfo.skin): its player's for the operator, a summon its owner's.
   * @param {PlayerState} ps @param {Piece} piece
   * @this {Match}
   */
  _skinInfo(ps, piece) {
    if (typeof ps.pieceSkin !== 'function') return undefined;
    return ps.pieceSkin(piece) || undefined;
  }

  /**
   * A 自选 piece's pick (like the sim's UnitInfo.diy): a scout's card composes the operator from it (shared/diy.js).
   * @param {PlayerState} ps @param {Piece} piece
   * @this {Match}
   */
  _diyInfo(ps, piece) {
    const p = piece.kind === 'chess' && typeof ps.diyPickOf === 'function' ? ps.diyPickOf(piece.id) : null;
    return p ? { charId: p.charId, skillIndex: p.skillIndex, uniEquipId: p.uniEquipId } : undefined;
  }

  /** The 外勤医疗 reserve medic already standing on each player's field in preparation. Touch replaces it only at
   * battleStart, so the prep view always uses the reserve medic, regardless of the current elite count. The stage's
   * normal-board slot is transformed to the correct half of a boss field by _onBossHalf / the client prep camera.
   * @param {PlayerState | null | undefined} ps
   * @returns {PrepUnit[]}
   * @this {Match}
   */
  prepMapChars(ps) {
    if (!ps?.alive || this.phase !== PHASE.PREP || !this.order.some((p) => p.alive && (p.bandId === 'band_amedic' || p.bandCommand === 'band_amedic'))) return [];
    const id = 'char_605_cmedic';
    const slot = this.stage?.mapChars?.find((/** @type {{ key?: string, pos?: unknown, alias?: unknown } | null} */ m) => m?.key === id && Array.isArray(m.pos) && m.pos[0] >= 9 && m.pos[0] <= 12
      && m.pos[1] >= 0 && m.pos[1] <= 10 && !/multi_only/.test(String(m.alias)));
    const rec = this.gd.token(id);
    if (!slot || !rec) return [];
    const dir = slot.dir || 'RIGHT';
    return [{
      id: -ps.seat - 1, uid: -ps.seat - 1, kind: 'token', side: 'ally', ownerId: ps.playerId, defId: id,
      area: 'board', name: rec.name || id, tier: 1, golden: false,
      spine: rec.assets?.spine || id, avatar: rec.assets?.avatar || id,
      x: slot.pos[1], y: slot.pos[0], dir, facing: dir === 'LEFT' ? -1 : 1, maxHp: rec.stats?.maxHp || 1,
    }];
  }

  /** UnitInfo of a player's board pieces on their (board) tiles — a prep scout's board, the boss partner's (bossMateView).
   *  `area: 'board'` (a bench unit says 'hand' / 'temp': prepFieldMeta).
   * @param {PlayerState} ps
   * @returns {PrepUnit[]}
   * @this {Match}
   */
  _prepBoardUnits(ps) {
    const units = this.prepMapChars(ps);
    // the player's own view of the data (0.2.0 自选编队: its slotted DIY slots are its operators — player/diy.js)
    const gd = ps.gd || this.gd;
    for (const { r, c, piece } of boardOrder(ps.board)) {
      const chess = piece.kind === 'token' ? null : gd.chess(piece.id);
      // 0.2.0 补位: a chess this player fields as its stand-in is deployed with the stand-in's body — name, art, max HP,
      // skill, like the sim's UnitInfo (`standInFor` = the replaced operator's charId)
      const rec = piece.kind === 'token' ? gd.token(piece.id) : ps.fieldRecord(chess);
      const assets = (rec && rec.assets) || {};
      // DESIGN §16: the skill / module THIS player's operator fights with (the scout's detail card shows it, like the
      // sim's UnitInfo in a shared field); moduleId only for an elite; 0.2.2 its potential (below 6) and 练度
      const lo = piece.kind === 'chess' && chess ? ps.loadoutFor(chess) : null;
      units.push({
        id: piece.uid, uid: piece.uid, kind: piece.kind === 'token' ? 'token' : 'op', side: 'ally', ownerId: ps.playerId, defId: piece.id,
        area: 'board',
        name: rec ? rec.name : piece.id, tier: rec && Number.isInteger(rec.tier) ? rec.tier : 1, golden: !!(rec && rec.isGolden),
        spine: assets.spine || (rec && rec.charId) || piece.id, avatar: assets.avatar || (rec && rec.charId) || piece.id,
        x: c, y: r, dir: pieceDir(piece), facing: pieceDir(piece) === 'LEFT' ? -1 : 1, maxHp: rec && rec.stats && Number.isFinite(rec.stats.maxHp) ? rec.stats.maxHp : 1,
        skillIndex: lo && Number.isInteger(lo.skillIndex) ? lo.skillIndex : undefined,
        moduleId: lo && typeof lo.moduleId === 'string' ? lo.moduleId : undefined,
        // the equipped items (like the sim's UnitInfo): a 变形同构体 wearer shows as a member of the bond it grants
        items: piece.kind === 'chess' && Array.isArray(piece.items) && piece.items.length ? piece.items.map((/** @type {Piece} */ it) => it.id) : undefined,
        standInFor: rec && rec.standInFor ? rec.standInFor : undefined,
        diy: this._diyInfo(ps, piece),
        // operator skins: THIS player's outfit for the piece (a summon wears its owner's: tokenSkin), like UnitInfo.skin
        skin: this._skinInfo(ps, piece),
        ...cultivationInfo(lo),
      });
    }
    return units;
  }

  /**
   * A boss round's prep (最终攻势 / 隐秘核心: the pairing planned, no field up yet): the other player of `ps`'s pair as
   * { mate: PlayerState, side: its half 'L' | 'R' }, else null (a lone player, any other phase).
   * @param {PlayerState | null | undefined} ps
   * @returns {{ mate: PlayerState, side: 'L'|'R' } | null}
   * @this {Match}
   */
  _bossMateOf(ps) {
    if (!ps || !this.bossWaves || this.fields.length) return null;
    const g = this.bossGroupOf(ps);
    const pid = g && g.players.length > 1 ? g.players.find((x) => x !== ps.playerId) : null;
    const mate = pid ? this.players.get(pid) : null;
    return mate ? { mate, side: /** @type {NonNullable<typeof g>} */ (g).side === 'R' ? 'L' : 'R' } : null;
  }

  /**
   * m.private `bossMate` (community report of 2026-10-06, item 51): in a boss round's prep the partner's board on its
   * half of the boss field, as the battle will place it (bossFieldPlacement: the right half mirrored, RIGHT ↔ LEFT) — the
   * own prep view draws it beside the own half, read-only, as the official prep shows both players of a pair together
   * (the official client knows every board: ChangePositionDn { boardStatus }, research 09). Null otherwise.
   * @param {PlayerState | null | undefined} ps
   * @returns {{ playerId: string, side: 'L'|'R', units: object[] } | null}
   * @this {Match}
   */
  bossMateView(ps) {
    const m = ps && ps.alive ? this._bossMateOf(ps) : null;
    if (!m) return null;
    return { playerId: m.mate.playerId, side: m.side, units: this._prepBoardUnits(m.mate).map((u) => this._onBossHalf(u, m.side)) };
  }

  /** UnitInfo list of a player's board and hand (prep scouting): board pieces on their tiles, held pieces on the
   *   hand row (row 7) — the scout renders like the own prep bench.
   * @param {PlayerState} ps
   * @this {Match}
   */
  prepFieldMeta(ps) {
    /** @type {PrepUnit[]} the board's units, then the bench's (no `dir`) */
    const units = this._prepBoardUnits(ps);
    // the hand (整备区) and the 临时整备区 scout exactly like the own prep bench renders them: pieces as units on
    // their rows (hand row 7, col = hand slot; temp row 8, cols 4..8 = temp slots; no dir — bench pieces face right),
    // items included (the client draws their floating plates). PRTS 帮助 counts the temp area with the hand (review of
    // PR #129). Part of the meta for every watcher alike — the spectator seat's copy equals a teammate's
    // (test/match/spectator.test.js). User playtest #2 item 1 (GitHub #44).
    // (a held chess the player fields as its stand-in is the stand-in there too — name, art, max HP — and carries
    // `standInFor`, like a board piece: the owner's recall of the official mode, 2026-10-06, the hand shows the stand-in)
    // Each unit says where it waits (`area` 'hand' | 'temp'; a board unit 'board'): the bond popup of a watched player
    // counts it like the player's own (ui/watchBonds.js ownerBoard — a hand operator is owned and counts for 投资人 远见
    // 奇迹, a temp one counts for nothing; GitHub #385, PR #387). The tag survives the boss-half remap (_onBossHalf), the
    // row does not.
    const benchUnit = (/** @type {Piece} */ piece, /** @type {number} */ i, /** @type {number} */ y, /** @type {string} */ area) => units.push(this._benchUnit(ps, piece, i, y, area));
    for (let i = 0; i < ps.hand.length; i++) {
      const p = ps.hand[i];
      if (p) benchUnit(p, i, GEO.HAND_ROW, 'hand');
    }
    for (let i = 0; i < Math.min(ps.temp.length, GEO.TEMP_SIZE); i++) {
      const p = ps.temp[i];
      if (p) benchUnit(p, GEO.TEMP_C0 + i, GEO.TEMP_ROW, 'temp');
    }
    // `nextEnemies`: the scouted player's coming enemies — their preview pen shows on the scouting board too (research 09
    // §2.2 "Teammates"; render/app.js enterBattle({ prep: true, nextEnemies }))
    /** @type {ReturnType<MatchViews['nextEnemiesFor']>} */
    let nextEnemies = [];
    try { nextEnemies = this.nextEnemiesFor(ps); } catch (e) { this.reportError('nextEnemies', e); }
    // the scouted player's effects column (策略 / 机变 / 悬赏 …), display-ready (user playtest #2: while scouting, the
    // right column shows the watched player's effects, not one's own)
    const meta = { t: 'm.field', fieldId: `n:${ps.playerId}`, kind: 'normal', rect: { ...GEO.NORMAL_RECT }, stageId: this.stageId, units, effects: ps.effectsView(), prep: true, nextEnemies };
    // 最终攻势 / 隐秘核心 prep: the pieces stand on the player's half of the boss field — the scout shows them there (rows
    // − 7, the right half mirrored with RIGHT ↔ LEFT: finalAssault.js bossFieldPlacement, as the own prep view), with the
    // round's leader at its spawn tile (nextEnemies `start`), framed by the boss-field prep camera of the player's side
    // (`side`). Until 0.2.0 an eliminated player or a spectator seat scouting a player then saw the normal board and no
    // leader at all (community report of 2026-10-06, item 55).
    // The pair's other player stands on the other half (item 51: both players of a pair together, as in the battle).
    const g = this.fields.length ? null : this.bossGroupOf(ps);
    if (!g) return meta;
    const mate = this.bossMateView(ps);
    const own = units.map((u) => this._onBossHalf(u, g.side));
    return { ...meta, kind: 'boss', rect: { ...GEO.BOSS_RECT }, side: g.side, units: mate ? [...own, ...mate.units] : own, ...(mate ? { mate: { playerId: mate.playerId, side: mate.side } } : {}) };
  }

  /**
   * UnitInfo of a held piece (a hand or temp slot): the prep scout's bench (prepFieldMeta) and a battle's (battleBench).
   * @param {PlayerState} ps @param {Piece} piece @param {number} i @param {number} y @param {string} area
   * @returns {PrepUnit}
   * @this {Match}
   */
  _benchUnit(ps, piece, i, y, area) {
    const gd = ps.gd || this.gd;
    const rec = piece.kind === 'item' ? gd.item(piece.id) : piece.kind === 'token' ? gd.token(piece.id) : gd.chess(piece.id);
    const standIn = piece.kind === 'chess' && rec && ps.fieldsStandIn(rec) ? this.gd.standIn(rec.chessId) : null;
    const body = standIn || rec;
    const assets = (body && body.assets) || {};
    const lo = piece.kind === 'chess' && rec ? ps.loadoutFor(rec) : null;
    return {
      id: piece.uid, uid: piece.uid, kind: piece.kind === 'token' ? 'token' : piece.kind === 'item' ? 'item' : 'op',
      side: 'ally', ownerId: ps.playerId, defId: piece.id, area,
      name: body ? body.name : piece.id, tier: rec && Number.isInteger(rec.tier) ? rec.tier : 1, golden: !!(rec && rec.isGolden),
      spine: assets.spine || (body && body.charId) || piece.id, avatar: assets.avatar || (body && body.charId) || piece.id,
      x: i, y, maxHp: body && body.stats && Number.isFinite(body.stats.maxHp) ? body.stats.maxHp : 1,
      skillIndex: lo && Number.isInteger(lo.skillIndex) ? lo.skillIndex : undefined,
      moduleId: lo && typeof lo.moduleId === 'string' ? lo.moduleId : undefined,
      items: piece.kind === 'chess' && Array.isArray(piece.items) && piece.items.length ? piece.items.map((it) => it.id) : undefined,
      standInFor: standIn && standIn.standInFor ? standIn.standInFor : undefined,
      diy: this._diyInfo(ps, piece),
      skin: this._skinInfo(ps, piece),
      ...cultivationInfo(lo),
    };
  }

  /**
   * b.start / m.field `bench` (seasons.js `benchInBattle`, 规程): the 整备区 of every player of field `f` as it stood when
   * the battle began — operators and summon packs on the hand row (row 7, col = hand slot), on a boss field on the
   * player's half like the boss prep's scout (_onBossHalf). The official 规程 battle draws them standing still, on the
   * own field and on a watched one (maintainer's official screenshots 2026-11-12; docs/rules/render.md 「규정 전투 중
   * 정비 구역」). Public like the prep scout's bench (every watcher, spectator seats included). A piece a switch fields
   * leaves it on the client (its battle unit carries the same `uid`). The hand does not change during a battle, so the
   * list is taken once per field. Empty in a season without the switch, on a 联防 field and for items (the 装备区 is
   * the temp row). [ASSUMED·화면: the boss / 隐秘核心 field's bench and summon packs — the screenshots show a normal
   * field's operators only]
   * @param {MatchField | null | undefined} f
   * @this {Match}
   */
  battleBench(f) {
    if (!f || !seasonFeature(this.season, 'benchInBattle') || f.kind === 'unite') return [];
    if (Array.isArray(f.bench)) return f.bench;
    const boss = f.kind === 'boss' || f.kind === 'hidden';
    /** @type {PrepUnit[]} */
    const out = [];
    for (const p of (f.spec && Array.isArray(f.spec.players) ? f.spec.players : [])) {
      const ps = /** @type {PlayerState | undefined} */ (p && this.players.get(p.playerId));
      if (!ps || !Array.isArray(ps.hand)) continue;
      ps.hand.forEach((piece, i) => {
        if (!piece || piece.kind === 'item') return;
        const u = this._benchUnit(ps, piece, i, GEO.HAND_ROW, 'hand');
        out.push(boss ? this._onBossHalf(u, p.side === 'R' ? 'R' : 'L') : u);
      });
    }
    f.bench = out;
    return out;
  }

  /**
   * A prep UnitInfo (board, bench or temp row) placed on side 'L' | 'R' of the boss field (bossFieldPlacement).
   * @param {PrepUnit} u @param {'L'|'R'} side
   * @this {Match}
   */
  _onBossHalf(u, side) {
    const p = bossFieldPlacement(side, u.y, u.x, u.dir || 'RIGHT');
    /** @type {PrepUnit} */
    const v = { ...u, x: p.col, y: p.row };
    // a board piece keeps facing the same way relative to the leader (mirrored on the right half); a bench piece has no
    // stored facing (it faces right, as the own prep bench draws it)
    if (u.dir) { v.dir = p.dir; v.facing = p.dir === 'LEFT' ? -1 : 1; }
    return v;
  }
}
