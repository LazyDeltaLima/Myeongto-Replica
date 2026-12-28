// test/match/harness.js — helpers for the match-engine tests (test/match/*.test.js).
//
//   const h = makeMatch({ mode: 'coop', difficulty: 'NORMAL', humans: 1, bots: 1, seed: 7, fake: true });
//   h.start(); h.runToPhase('PREP'); const ps = h.ps('p_0'); …; h.invariants();
//
// Options: mode, difficulty, humans (count) | seats (explicit), bots, spectators (spectator seat ids, opts.spectators),
// seed, matchNo (the room's match number: part of the battleId prefix), data (default: real data/*.json),
// fake (true → test/match/fakeBattle.js as BattleClass), script (FakeBattle.script), registry, instant (virtual
// scheduler runs battles synchronously; default true), timerScale, battleContent, botRehearsal (default 0),
// botSliceMs (bot rehearsal slice budget; default: unbounded in virtual time), aiPicksLast (the room option
// AI 队友最后选择: the drafts order every human seat before every AI seat).
// Combat mode: clientCombat (default false here: the legacy server-run mode most suites were written for; production
// defaults to client-side combat, DESIGN §14). With clientCombat: true every human gets a scripted browser
// (test/match/simClient.js SimClient: h.clients) unless clients: false; pace 'instant' | 'paced', perPlayer
// { [playerId]: SimClient options } (tamper / mute / stall …), verify ('off' | 'sample' | 'all'), headlessSliceMs
// (server-run fields in wall-clock slices even in virtual time).
// Hooks: h.onSend [(playerId, msg) => void], h.onBroadcast [(msg) => void].
// Captures: h.sent [[playerId, msg]], h.bc [msg], h.ended (summary), h.logs { error: [], warn: [] }.

import assert from 'node:assert/strict';
import { Match } from '../../server/match/Match.js';
import { VirtualScheduler } from '../../server/match/scheduler.js';
import { getData } from '../../server/data.js';
import { FIELD, canPlace, legalTiles, placeClass, tileKey } from '../../server/match/board.js';
import { FakeBattle } from './fakeBattle.js';
import { collectViolations } from '../../tools/lib/invariants.js';
import { attachSimClients } from './simClient.js';
import { mergePublic } from '../../shared/protocol.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';

export const DATA = getData({ log: { warn() {}, error() {}, info() {} } });

export function makeMatch(o = {}) {
  const mode = o.mode ?? 'coop';
  const difficulty = o.difficulty ?? 'NORMAL';
  let seats = o.seats;
  if (!seats) {
    seats = [];
    const humans = o.humans ?? 1;
    const bots = mode === 'solo' ? 0 : (o.bots ?? 0);
    for (let i = 0; i < humans; i++) seats.push({ seat: seats.length, playerId: `p_${i}`, name: `P${i}`, isBot: false, connected: true });
    for (let i = 0; i < bots; i++) seats.push({ seat: seats.length, playerId: `ai_${i}`, name: `AI${i}`, isBot: true, connected: true });
  }
  const sched = new VirtualScheduler({ instantCombat: o.instant !== false });
  const logs = { error: [], warn: [] };
  const log = { info() {}, debug() {}, warn: (...a) => logs.warn.push(a.map(String).join(' ')), error: (...a) => logs.error.push(a.map(String).join(' ')) };
  const h = { sent: [], bc: [], wirePublic: [], ended: null, endedCount: 0, logs, sched, frames: 0, badFrames: [], onSend: [], onBroadcast: [], clients: null };
  const captureFrames = o.captureFrames !== false;
  const checkFrame = (msg) => {
    // every frame must be JSON-safe: no NaN/Infinity, no undefined-only structures, serializable
    if (!o.checkFrames) return;
    const s = JSON.stringify(msg);
    if (s == null || /NaN|Infinity/.test(s.replace(/"[^"]*"/g, ''))) h.badFrames.push(msg.t);
  };
  if (o.fake) {
    FakeBattle.reset();
    if (o.script) FakeBattle.script = o.script;
  }
  h.m = new Match({
    roomCode: 'TEST', mode, difficulty, ...(o.modeId ? { modeId: o.modeId } : {}), seats, spectators: o.spectators, seed: o.seed ?? 1, matchNo: o.matchNo, data: o.data ?? DATA, season: o.season, log,
    send: (id, msg) => {
      for (const fn of h.onSend) fn(id, msg);
      if (msg.t === 'b.snap' || msg.t === 'b.ev') { h.frames++; if (!captureFrames) return true; }
      checkFrame(msg);
      h.sent.push([id, msg]);
      return true;
    },
    // m.public as the browser holds it (a broadcast is a delta: mergePublic); the frames as
    // sent in h.wirePublic
    broadcast: (raw) => {
      let msg = raw;
      if (raw.t === 'm.public') { h.wirePublic.push(raw); msg = mergePublic(h.bc.findLast((x) => x.t === 'm.public') ?? null, raw); }
      for (const fn of h.onBroadcast) fn(msg); checkFrame(msg); h.bc.push(msg);
    },
    onEnd: (s) => { h.ended = s; h.endedCount++; },
    scheduler: sched,
    registry: o.registry,
    BattleClass: o.fake ? FakeBattle : undefined,
    battleContent: o.battleContent,
    timerScale: o.timerScale,
    // bot layout rehearsal (extra simulated battles per bot prep) is off unless a test asks for it: it multiplies the
    // simulation work of full-match suites; test/match/bot.test.js covers it
    botRehearsal: o.botRehearsal ?? 0,
    botSliceMs: o.botSliceMs,
    clientCombat: o.clientCombat ?? false,
    verify: o.verify ?? 'off',
    headlessSliceMs: o.headlessSliceMs,
    aiPicksLast: o.aiPicksLast,
    ruleset: o.ruleset,
    ...(o.ascension !== undefined ? { ascension: o.ascension } : {}),
    size: o.size,
  });
  const m = h.m;
  if (m.clientCombat && o.clients !== false) {
    h.clients = attachSimClients(h, { BattleClass: o.fake ? FakeBattle : undefined, pace: o.pace, perPlayer: o.perPlayer });
  }
  h.start = () => { m.start(); return h; };
  h.ps = (id) => m.players.get(id);
  h.run = (pred, opts = {}) => sched.runUntil(pred, { maxSteps: 3e6, ...opts });
  /** run until the phase (and round) is reached */
  h.runToPhase = (phase, round = null, opts = {}) => {
    const ok = h.run(() => h.ended != null || (m.phase === phase && (round == null || m.round === round)), opts);
    assert.ok(ok && m.phase === phase && (round == null || m.round === round), `expected ${phase}${round != null ? ' R' + round : ''}, got ${m.phase} R${m.round}${h.ended ? ' (ended)' : ''}`);
    return h;
  };
  h.runToEnd = (opts = {}) => { h.run(() => h.ended != null, opts); assert.ok(h.ended, `match did not end (phase ${m.phase} R${m.round})`); return h.ended; };
  /** last message of a type sent to a player (unicast) */
  h.lastTo = (id, type) => { for (let i = h.sent.length - 1; i >= 0; i--) if (h.sent[i][0] === id && h.sent[i][1].t === type) return h.sent[i][1]; return null; };
  h.lastBc = (type) => { for (let i = h.bc.length - 1; i >= 0; i--) if (h.bc[i].t === type) return h.bc[i]; return null; };
  h.allTo = (id, type) => h.sent.filter(([pid, msg]) => pid === id && msg.t === type).map(([, msg]) => msg);
  h.flushAll = () => { sched.advance(200); m.flush(true); };
  /** give the human every draft decision automatically (humans otherwise wait for timers) */
  h.autoHumans = () => { for (const ps of m.players.values()) if (!ps.isBot) ps.autoplay = true; return h; };
  h.invariants = () => checkInvariants(m);
  /** force the stage (tests need known geometry) */
  h.setStage = (stageId) => {
    m.stageId = stageId;
    m.stage = m.gd.stage(stageId);
    m._botPath = null;
    for (const ps of m.players.values()) ps.invalidateDeployMap();
    return h;
  };
  /** drive human decisions (info, band, 机变, ready) until `pred` holds */
  h.drive = (pred, { ready = true, band = 'band_bldsk', diyChoose = true, picks = true, maxSteps = 3e6 } = {}) => {
    for (let i = 0; i < maxSteps; i++) {
      if (pred()) return true;
      if (h.ended) return !!pred();
      for (const ps of m.players.values()) {
        if (ps.isBot || ps.left) continue;
        if (m.phase === 'INFO_CHECK' && !ps.infoReady) m.handle(ps.playerId, { t: 'g.infoReady' });
        if (m.phase === 'BAND_DRAFT' && m.draftTurn() === ps.playerId) m.handle(ps.playerId, { t: 'g.band', bandId: band });
        // 确定自选编队 (规程, and 盟约 since maintainer decision 2026-11-19): a seat that chose nothing brings its lineup's
        // first slots of each tier (up to the step's per-tier limit, lineup order) unless `diyChoose: false`, then readies
        if (m.phase === 'DIY_CHOOSE' && !ps.diyChooseReady) {
          if (diyChoose && !ps.diyChosen?.length) {
            const per = m.gd.diyChoose?.perTier || {}, n = {};
            const slots = Object.keys(ps.diyLineup || {}).filter((id) => {
              const tier = m.gd.chess(id)?.tier;
              n[tier] = (n[tier] || 0) + 1;
              return n[tier] <= (per[tier] ?? 0);
            });
            if (slots.length) m.handle(ps.playerId, { t: 'g.diyChoose', slots });
          }
          m.handle(ps.playerId, { t: 'g.diyReady' });
        }
        if (m.phase === 'SP_DRAFT' && m.spTurn() === ps.playerId) {
          // a card is free when untaken and, for an item, still covered by the shared equipment stock (spCardAvailable)
          const idx = m.sp.cards.map((c) => c.idx).find((k) => m.spCardAvailable(m.sp.cards[k]));
          if (idx != null) m.handle(ps.playerId, { t: 'g.choice', idx });
        }
        // the 临界 picks (an enemy card opens the relic choice); `picks: false` leaves them open
        if (picks && m.phase === 'ASCENSION_PICK' && ps.alive) for (let n = 0; ps.personalChoice && n < 2; n++) m.handle(ps.playerId, { t: 'g.choice', idx: 0, choiceId: ps.personalChoice.id });
        if (ready && m.phase === 'PREP' && ps.alive && !ps.ready) {
          if (ps.personalChoice) m.handle(ps.playerId, { t: 'g.choice', idx: 0, choiceId: ps.personalChoice.id });
          if (!ps.tempEmpty) ps.resolveTemp();
          m.handle(ps.playerId, { t: 'g.ready', ready: true });
        }
      }
      if (pred()) return true;
      if (!sched.runNext()) return !!pred();
    }
    return !!pred();
  };
  /** reach PREP of round r (humans confirm/draft/ready automatically) */
  h.toPrep = (r = 1, opts = {}) => {
    const ok = h.drive(() => m.phase === 'PREP' && m.round === r, { ...opts, ready: true, stopAtPrep: r });
    assert.ok(ok, `could not reach PREP R${r} (phase ${m.phase} R${m.round}${h.ended ? ', ended' : ''})`);
    return h;
  };
  return h;
}

/** Engine invariants (DESIGN §11). Throws an AssertionError listing every violation (tools/lib/invariants.js). */
export function checkInvariants(m) {
  const violations = collectViolations(m);
  assert.deepEqual(violations, [], `invariants violated (${m.phase} R${m.round}):\n  ${violations.join('\n  ')}`);
}

/** Put a chess piece straight into a player's hand/board for scenario setup (takes pool copies like a buy). */
export function give(m, ps, chessId, where = 'hand', at = null) {
  const rec = m.gd.chess(chessId);
  assert.ok(rec, `unknown chess ${chessId}`);
  const base = m.gd.baseIdOf(chessId);
  const taken = m.pool.take(base, rec.isGolden ? m.gd.goldenCopies : 1);
  const piece = ps.newPiece('chess', chessId, { poolCopies: taken });
  if (where === 'board') {
    ps.board.set(tileKey(at[0], at[1]), piece);
    ps.grantTokensFor(piece);
  } else if (where === 'temp') {
    const i = at ?? ps.temp.findIndex((x) => x == null);
    ps.temp[i] = piece;
  } else {
    const i = at ?? ps.hand.findIndex((x) => x == null);
    ps.hand[i] = piece;
  }
  ps.recompute();
  return piece;
}

export function giveItem(m, ps, itemId, where = 'hand', at = null) {
  assert.ok(m.gd.item(itemId), `unknown item ${itemId}`);
  const piece = ps.newPiece('item', itemId);
  if (where === 'temp') ps.temp[at ?? ps.temp.findIndex((x) => x == null)] = piece;
  else ps.hand[at ?? ps.hand.findIndex((x) => x == null)] = piece;
  ps.recompute();
  return piece;
}

/**
 * Empty a player's field: every piece on the board (and hand, temp queue) returns its pool copies, then the slots are
 * cleared and the state recomputed. `recompute: false` leaves the state as it is (recompute() also pulls temp pieces
 * into an empty hand and grants pending bond rewards).
 */
export function clearPieces(ps, { hand = true, temp = false, recompute = true } = {}) {
  for (const p of [...ps.board.values(), ...(hand ? ps.hand : []), ...(temp ? ps.temp : [])]) if (p) ps.returnCopies(p);
  ps.board.clear();
  if (hand) ps.hand.fill(null);
  if (temp) ps.temp.fill(null);
  if (recompute) ps.recompute();
}

/**
 * The BattleSpec of a player's normal field as the match builds it (match/clientCombat.js). `over` replaces fields
 * (battleId, spawns, routes, timeLimit, data, …). Calls _normalOpts once, which dispatches onBattleStart.
 */
export function specOf(m, ps, over = {}) {
  return buildBattleSpec({ ...m._normalOpts(ps), battleId: 't', fieldId: `n:${ps.playerId}`, kind: 'normal', content: m.battleContent, season: m.season, ...over });
}

/** The battle of a spec after its wire round trip, on the match's data (not started). */
export function battleOf(m, spec, opts) {
  return createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds, opts);
}

/** Visible chess ids of a tier (sorted), optionally filtered. */
export function chessOfTier(tier, filter = () => true) {
  return Object.values(DATA.chess).filter((c) => c.visible && !c.isGolden && c.tier === tier && filter(c)).map((c) => c.chessId).sort();
}

/** First free deployable tile with no piece in front of it (facing RIGHT): where an Art that needs no target may be used. */
export function artTile(ps) {
  return legalTiles(ps.deployMap(), 'all').find(([r, c]) => !ps.board.has(tileKey(r, c)) && !ps.board.has(tileKey(r, c + 1)));
}

/** A free deployable tile next to `piece` on the board and the facing that points at it — where 画卷 copies it: [r, c, dir]. */
export function scrollTile(ps, piece) {
  const [[r, c]] = [...ps.board].filter(([, p]) => p === piece).map(([k]) => k.split(',').map(Number));
  return [[r, c - 1, 'RIGHT'], [r + 1, c, 'DOWN'], [r - 1, c, 'UP'], [r, c + 1, 'LEFT']]
    .find(([a, b]) => canPlace(ps.deployMap(), 'all', a, b) && !ps.board.has(tileKey(a, b)));
}

/** First legal board tile for a chess (reading order). */
export function legalTileFor(m, ps, chessId, skip = new Set()) {
  const pos = placeClass(ps, m.gd.chess(chessId));
  const map = ps.deployMap();
  for (let r = FIELD.r1; r >= FIELD.r0; r--) for (let c = FIELD.c0; c <= FIELD.c1; c++) {
    if (skip.has(tileKey(r, c)) || ps.board.has(tileKey(r, c))) continue;
    if (canPlace(map, pos, r, c)) return [r, c];
  }
  return null;
}
