// The round damage panel's numbers (shared/roundDamage.js → m.roundDmg; docs/rules/ui.md 「라운드 대미지 패널」,
// maintainer decision 2026-10-25):
//   - the real match path, client-side combat and the server-run fallback: one m.roundDmg per round to every human
//     still in the match (never a bot), at the round's settle, boss rounds included; each operator once, its damage
//     the own battle's (never the 联防 one), summing to at most the battle's damage; a reconnect gets the last again
//   - a resync during the battle phases: the own battle comes beside a watched field's (b.start aside), and in 联防 this
//     round's numbers, not the round before's
//   - the fold on its own: a summon counts for its summoner (a board summon piece and a battle-created unit), a unit no
//     operator stands behind counts for nobody, most damage first; the live reading walks ownerUnit up to a board uid

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHASE } from '../../shared/constants.js';
import { makeMatch } from './harness.js';
import { foldRoundDamage, liveUnitDamage } from '../../shared/roundDamage.js';
import { makeBattle } from '../helpers/battleHarness.js';

function runCoop({ seed, clientCombat }) {
  const h = makeMatch({ mode: 'coop', difficulty: 'NORMAL', humans: 2, bots: 2, seed, captureFrames: false, clientCombat, pace: 'instant' });
  h.autoHumans();
  const m = h.m;
  const settled = []; // [round, playerId, own battle result] at each round's damage message
  const orig = m._sendRoundDamage;
  m._sendRoundDamage = function (ps, r) {
    if (ps && !ps.isBot) settled.push({ round: this.round, pid: ps.playerId, r, chess: [...ps.board.values()].filter((p) => p.kind === 'chess').map((p) => p.uid) });
    return orig.call(this, ps, r);
  };
  m.start();
  let resynced = null;
  h.run(() => {
    // a reconnect in the prep after a settle: the last message comes again
    if (!resynced && m.phase === PHASE.PREP && m.round >= 3) {
      const ps = m.players.get('p_0');
      if (ps.alive && ps.roundDmg) {
        const before = h.sent.length;
        m.onDisconnect('p_0');
        m.onReconnect('p_0');
        const resent = h.sent.slice(before).filter(([id, x]) => id === 'p_0' && x.t === 'm.roundDmg');
        resynced = { expect: ps.roundDmg, got: resent.map(([, x]) => x), entries: new Set(resent) };
      }
    }
    return h.ended != null;
  }, { maxSteps: 5e6 });
  assert.ok(h.ended, 'the match ended');
  assert.equal(m.errorCount, 0);
  // (the reconnect's resend is checked on its own)
  const msgs = h.sent.filter((e) => e[1].t === 'm.roundDmg' && !resynced?.entries.has(e));
  const out = { m, msgs, settled, resynced, bossRound: m.gd.bossRound };
  m.dispose();
  if (h.clients) h.clients.closeAll();
  return out;
}

function check({ msgs, settled, resynced, bossRound }, label) {
  assert.ok(msgs.length > 0, `${label}: messages sent`);
  for (const [pid] of msgs) assert.ok(pid === 'p_0' || pid === 'p_1', `${label}: humans only (${pid})`);
  // one per human per settled round, in order
  for (const pid of ['p_0', 'p_1']) {
    const rounds = msgs.filter(([id]) => id === pid).map(([, x]) => x.round);
    assert.deepEqual(rounds, settled.filter((s) => s.pid === pid).map((s) => s.round), `${label} ${pid}: one per round`);
    assert.equal(new Set(rounds).size, rounds.length, `${label} ${pid}: no round twice`);
  }
  assert.ok(msgs.some(([, x]) => x.round === bossRound), `${label}: the Final Assault round sends one too`);
  let i = 0, parts = 0, heals = 0;
  for (const s of settled) {
    const x = msgs.filter(([id]) => id === s.pid)[settled.filter((o) => o.pid === s.pid).indexOf(s)][1];
    assert.equal(x.round, s.round);
    const uids = x.units.map(([uid]) => uid);
    assert.equal(new Set(uids).size, uids.length, `${label} R${s.round}: each operator once`);
    for (const [uid, dmg, heal, ...parts] of x.units) {
      assert.ok(s.chess.includes(uid), `${label} R${s.round}: ${uid} is a board operator`);
      assert.ok(Number.isInteger(dmg) && dmg >= 0);
      assert.ok(Number.isInteger(heal) && heal >= 0);
      assert.equal(parts.length, 4, `${label} R${s.round}: physical, arts, true, elemental`);
      assert.ok(parts.every((p) => Number.isInteger(p) && p >= 0));
      // per-row and per-unit rounding: up to one per type of each unit folded into the row
      assert.ok(Math.abs(parts.reduce((a, p) => a + p, 0) - dmg) <= 4 * 40, `${label} R${s.round}: the parts sum to the damage (${parts} vs ${dmg})`);
    }
    for (let k = 1; k < x.units.length; k++) assert.ok(x.units[k - 1][1] >= x.units[k][1], 'most damage first');
    // the own battle's damage, never more (bond summons count for nobody; per-row rounding)
    const sum = x.units.reduce((a, [, d]) => a + d, 0);
    assert.ok(sum <= (Number(s.r.damageDealt) || 0) + x.units.length + 1, `${label} R${s.round}: Σ ${sum} ≤ ${s.r.damageDealt}`);
    i += sum;
    parts += x.units.reduce((a, [, , , ...p]) => a + p.reduce((b, v) => b + v, 0), 0);
    heals += x.units.reduce((a, [, , h]) => a + h, 0);
  }
  assert.ok(i > 0, `${label}: some damage was dealt`);
  assert.ok(parts > 0, `${label}: the damage came with its types`);
  assert.ok(heals >= 0);
  assert.ok(resynced, `${label}: a reconnect was tried`);
  assert.deepEqual(resynced.got, [resynced.expect], `${label}: the reconnect got the last message again`);
}

test('real match path, client-side combat: one m.roundDmg per round to each human, own battle only, resent on a reconnect', () => {
  check(runCoop({ seed: 11, clientCombat: true }), 'client');
});

test('real match path, server-run combat: the same messages', () => {
  check(runCoop({ seed: 12, clientCombat: false }), 'server');
});

test('real match path: a resync while a teammate is watched brings the own battle too; one in 联防 brings this round\'s numbers', () => {
  // a page loaded anew holds neither: its panel showed the round before's #1 until the settlement
  const h = makeMatch({ mode: 'coop', difficulty: 'HARD', humans: 2, bots: 2, seed: 11, captureFrames: false, clientCombat: true, clients: false, instant: false });
  h.autoHumans();
  const m = h.m;
  const resync = () => {
    const before = h.sent.length;
    m.onDisconnect('p_0');
    m.onReconnect('p_0');
    return h.sent.slice(before).filter(([id]) => id === 'p_0').map(([, x]) => x);
  };
  m.start();
  let watched = null;
  let unite = null;
  for (let i = 0; i < 40000 && h.ended == null && !(watched && unite); i++) {
    h.sched.advance(100);
    if (!watched && m.phase === PHASE.COMBAT && m.round >= 2) {
      const mate = m.fields.find((f) => !f.players.includes('p_0'));
      assert.deepEqual(m.handle('p_0', { t: 'g.watch', fieldId: mate.fieldId }), { ok: true });
      watched = { mate: mate.fieldId, starts: resync().filter((x) => x.t === 'b.start') };
      // back home: one b.start, nothing aside
      m.handle('p_0', { t: 'g.watch', fieldId: 'n:p_0' });
      watched.home = resync().filter((x) => x.t === 'b.start');
    }
    if (!unite && m.phase === PHASE.UNITE && m.round >= 2 && m.lastResults.get('p_0')?.unitStats?.length) {
      const msgs = resync();
      unite = { round: m.round, dmg: msgs.filter((x) => x.t === 'm.roundDmg'), starts: msgs.filter((x) => x.t === 'b.start'),
        want: foldRoundDamage(m.players.get('p_0').board.values(), m.lastResults.get('p_0').unitStats) };
    }
  }
  m.dispose();
  assert.ok(watched && unite, 'the seed reaches a watched battle and a 联防');
  assert.deepEqual(watched.starts.map((x) => [x.fieldId, x.watch, !!x.aside]), [[watched.mate, true, false], ['n:p_0', false, true]]);
  assert.deepEqual(watched.home.map((x) => [x.fieldId, x.watch, !!x.aside]), [['n:p_0', false, false]]);
  assert.deepEqual(unite.dmg.map((x) => [x.round, x.units]), [[unite.round, unite.want]]);
  assert.deepEqual(unite.starts.map((x) => [x.kind, !!x.aside]), [['unite', false]]);
});

test('foldRoundDamage: summons count for their summoner, ownerless units for nobody, most damage first', () => {
  const board = [
    { uid: 1, kind: 'chess', id: 'a' },
    { uid: 2, kind: 'chess', id: 'b' },
    { uid: 3, kind: 'token', id: 't', ownerUid: 2 }, // a board summon piece of 2
    { uid: 4, kind: 'token', id: 'trap', ownerUid: null }, // a piece no operator stands behind
  ];
  const units = [
    { uid: 1, dmg: 100.4 },
    { uid: 2, dmg: 50 },
    { uid: 3, dmg: 70 }, // → 2
    { uid: null, ownerUid: 3, dmg: 5 }, // a unit the summon piece made → 2
    { uid: null, ownerUid: 1, dmg: 0.6 }, // a unit operator 1 made → 1
    { uid: 4, dmg: 999 }, // nobody
    { uid: null, ownerUid: null, dmg: 999 }, // a bond's summon: nobody
    { uid: 99, dmg: 5 }, // not on the board
    null,
  ];
  assert.deepEqual(foldRoundDamage(board, units), [[2, 125, 0, 0, 0, 0, 0], [1, 101, 0, 0, 0, 0, 0]]);
  assert.deepEqual(foldRoundDamage(board, []), []);
  assert.deepEqual(foldRoundDamage(null, undefined), []);
});

test('liveUnitDamage: a battle-made unit names the nearest summoner with a board uid', () => {
  const op = { uid: 7, stats: { dmg: 10, heal: 6, byType: [4, 6, 0, 0] } };
  const mid = { uid: null, ownerUnit: op, stats: { dmg: 2, heal: 1, byType: [2, 0, 0, 0] } };
  const leaf = { uid: null, ownerUnit: mid, stats: { dmg: 3, heal: 0, byType: [0, 0, 3, 0] } };
  const lone = { uid: null, stats: { dmg: 4, heal: 9, byType: [0, 0, 0, 4] } };
  assert.deepEqual(liveUnitDamage([op, mid, leaf, lone, { uid: 8 }]), [
    { uid: 7, ownerUid: null, dmg: 10, heal: 6, byType: [4, 6, 0, 0] },
    { uid: null, ownerUid: 7, dmg: 2, heal: 1, byType: [2, 0, 0, 0] },
    { uid: null, ownerUid: 7, dmg: 3, heal: 0, byType: [0, 0, 3, 0] },
    { uid: null, ownerUid: null, dmg: 4, heal: 9, byType: [0, 0, 0, 4] },
  ]);
  assert.deepEqual(foldRoundDamage([{ uid: 7, kind: 'chess' }], liveUnitDamage([op, mid, leaf, lone])), [[7, 15, 7, 6, 6, 3, 0]]);
});

test('the sim sorts dealt damage by type: physical, arts, true, elemental; 流失 counts as true; healing is what was healed', () => {
  const h = makeBattle({ units: [{ chessId: 'chess_char_1_01_a', row: 10, col: 5 }], enemies: [{ key: 'enemy_1422_lrsldr', time: 0, route: 0 }], seed: 7 });
  h.run(0.2);
  const b = h.b;
  const a = h.allies()[0];
  const e = h.enemies()[0];
  e.s.maxHp = 1e7; e.hp = 1e7;
  const start = [...a.stats.byType];
  const hit = (type, amount) => b.dealDamage(a, e, b.makeDamage({ type, amount, canDodge: false }));
  hit('phys', 5000); hit('arts', 5000); hit('true', 30); hit('elemental', 20);
  b.loseHp(e, 10, { source: a });
  assert.equal(a.stats.byType.length, 4);
  const [p, ar, tr, el] = a.stats.byType.map((v, i) => v - start[i]);
  assert.ok(p > 0 && ar > 0 && tr >= 40 && el > 0, `${a.stats.byType}`);
  assert.ok(Math.abs(a.stats.byType.reduce((x, v) => x + v, 0) - a.stats.dmg) < 1e-6, 'the types sum to the unit\'s damage dealt');
  // a loss derived from another damage (`from`: a leader's part passing on what it took) counts as that damage's type
  const slots = { phys: 0, arts: 1, true: 2, elemental: 3, element: 3 };
  for (const [type, slot] of Object.entries(slots)) {
    const was = [...a.stats.byType];
    b.loseHp(e, 10, { source: a, from: { type }, sourceless: true });
    assert.deepEqual(a.stats.byType.map((v, i) => Math.round(v - was[i])), [0, 1, 2, 3].map((i) => (i === slot ? 10 : 0)),
      `a ${type} hit passed on counts as itself (damage.js typeSlot; docs/rules/ui.md 「결산 대미지 · 연합 방어 탭」)`);
  }
  // the part of a loss the damage dealt already holds is not added again
  const dmg0 = a.stats.dmg, byType0 = [...a.stats.byType];
  b.loseHp(e, 10, { source: a, from: { type: 'phys' }, sourceless: true, counted: 4 });
  b.loseHp(e, 10, { source: a, from: { type: 'phys' }, sourceless: true, counted: 15 });
  assert.deepEqual([a.stats.dmg - dmg0, ...a.stats.byType.map((v, i) => v - byType0[i])].map(Math.round), [6, 6, 0, 0, 0]);
  // own side: no damage dealt, so no type either
  const before = [...a.stats.byType];
  b.loseHp(a, 5, { source: a });
  assert.deepEqual(a.stats.byType, before);
});
