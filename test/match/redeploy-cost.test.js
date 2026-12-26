// test/match/redeploy-cost.test.js — what an operator's redeployment costs, in the battles a match builds: × 1.5 the first
// time, × 2 from the second (server/sim/units.js Unit.cardCost; docs/rules/sim.md 「다시 배치할 때의 배치 코스트」).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHASE } from '../../shared/constants.js';
import { unitStatsEntry } from '../../shared/protocol.js';
import { createBattleFromSpec } from '../../server/sim/spec.js';
import { DataSource } from '../../server/sim/simdata.js';
import { DOWN_STATE, FORCED_EXIT } from '../../server/sim/constants.js';
import { getData } from '../../server/data.js';
import { DATA, makeMatch, give, legalTileFor } from './harness.js';
import { battleOf, normalSpec, opsOf } from './ascension-relics-board.js';

const WHY = 'docs/rules/sim.md 「다시 배치할 때의 배치 코스트」';
const GRAVEL = 'chess_char_2_12_a', OTHER = 'chess_char_1_02_a';

/** The battle a match builds with these pieces on the board, its waves a minute late, begun; the DP stands still. */
function begun(...ids) {
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', clientCombat: true, seed: 7 }).start();
  h.toPrep(4);
  const ps = h.m.alivePlayers()[0];
  Object.assign(ps, { bounties: [], enemyCards: [] });
  for (const id of ids) give(h.m, ps, id, 'board', legalTileFor(h.m, ps, id));
  const spec = normalSpec(h.m, ps);
  const b = battleOf({ ...spec, spawns: spec.spawns.map((x) => ({ ...x, time: x.time + 60 })) });
  b.flags.dpPerSec = 0;
  assert.ok(until(b, () => b.waveT0 != null, 60));
  const p = b.getPlayer(ps.playerId), ops = opsOf(b, ps);
  assert.ok(ops.length === ids.length && ops.every((u) => u.alive && u.deployed));
  return { b, p, ops, done() { assert.deepEqual(b.errors ?? [], []); h.m.dispose(); } };
}
const until = (b, f, s) => { const end = b.time + s; while (!f() && b.time < end) { assert.ok(!b.finished, 'the battle runs on'); b.step(); } return f(); };

/** `u` lies down (its timer is cut short: not the subject here): it waits one DP short of `cost`, and pays exactly `cost`. */
function paysExactly(b, p, u, cost, what) {
  p.dp = cost - 1;
  u.respawnAt = b.time;
  assert.ok(!until(b, () => u.alive, 1), `${what}: one DP short of ${cost} — ${WHY}`);
  assert.equal(b._downState(u), DOWN_STATE.WAIT_DP, what);
  assert.equal(unitStatsEntry(u).cost, cost, `${what}: the detail card's cost`);
  p.dp = cost + 3;
  assert.ok(until(b, () => u.alive, 2), `${what}: redeployed`);
  assert.equal(p.dp, 3, `${what}: paid ${cost} — ${WHY}`);
}

test('a redeployment costs × 1.5 the first time and × 2 from the second, rounded down, knocked out or withdrawn; without the DP it waits', () => {
  const { b, p, ops: [u], done } = begun(OTHER);
  const c = DATA.chess[OTHER].stats.cost;
  assert.equal(u.base.cost, c);
  assert.deepEqual([unitStatsEntry(u).cost, unitStatsEntry(u).base.cost], [c, c]);
  b.kill(u, null);
  paysExactly(b, p, u, Math.floor(c * 1.5), 'first');
  assert.equal(unitStatsEntry(u).cost, c, 'standing: its own cost');
  b.retreat(u, { reason: 'retreat', dying: false });
  paysExactly(b, p, u, c * 2, 'second, a withdrawal');
  b.kill(u, null);
  paysExactly(b, p, u, c * 2, 'third');
  done();
});

test('the deck change of the cost (砾 快速部署 −1) is in what rises, not taken off after it', () => {
  const { b, p, ops: [u], done } = begun(GRAVEL);
  const own = u.base.cost;
  assert.ok(own < DATA.chess[GRAVEL].stats.cost, 'the case ran');
  assert.notEqual(Math.floor(own * 1.5), Math.floor(DATA.chess[GRAVEL].stats.cost * 1.5) - 1);
  b.kill(u, null);
  paysExactly(b, p, u, Math.floor(own * 1.5), 'first');
  b.kill(u, null);
  paysExactly(b, p, u, own * 2, 'second');
  done();
});

test('a 【移动】 and the 突袭 jump raise nothing; a free redeployment does (its exit counts, only its own cost is 0)', () => {
  const { b, p, ops: [u], done } = begun(OTHER);
  const c = u.base.cost;
  assert.ok(b.moveRedeploy(u, u.tileR, u.tileC));
  b.retreat(u, { reason: 'raid', dying: false });
  assert.ok(b.redeploy(u, { free: true, tile: [u.homeR, u.homeC], keepSp: true }));
  assert.equal(u.cardCost, c, WHY);
  p.dp = 7;
  const off = b.on('death', () => { b.off(off); assert.ok(b.redeploy(u, { free: true })); });   // as 不屈 / 阿戈尔 / 复活
  b.kill(u, null);
  assert.ok(u.alive && p.dp === 7, 'free');
  b.kill(u, null);
  paysExactly(b, p, u, c * 2, 'the exit after the free one is the second');
  done();
});

test('card buffs until the next deployment come after the rise, and end with that deployment', () => {
  const { b, p, ops: [u], done } = begun(OTHER);
  const c = u.base.cost;
  b.kill(u, null);
  u.costDelta -= 2;
  paysExactly(b, p, u, Math.floor(c * 1.5) - 2, 'cut by 2');
  b.kill(u, null);
  paysExactly(b, p, u, c * 2, 'the cut is gone');
  done();
});

for (const [season, name, step] of /** @type {const} */ ([[undefined, '盟约', 1], ['act3autochess', '规程', 0]])) {
  test(`${name} 联防: the exits of the own combat are not carried in; one forced out as it starts pays × ${1 + 0.5 * step} (season switch uniteResetsCost)`, () => {
    const data = season ? getData({ season, log: { warn() {}, error() {}, info() {}, debug() {} } }) : DATA;
    const dead = new Set();
    const h = makeMatch({ mode: 'coop', modeId: 'mode_multi_normal', humans: 3, seed: 3702, fake: true, clientCombat: true, data, season,
      script: (b) => (b.kind === 'normal' ? { leaks: { p_0: 3 }, deadUids: [...dead] } : {}) }).start();
    const m = h.m;
    h.toPrep(1);
    // (each season has its own pieces)
    const id = Object.values(data.chess).filter((c) => c.visible && !c.isGolden && c.tier === 1 && c.position === 'MELEE' && m.pool.has(c.chessId)).map((c) => c.chessId).sort()[0];
    const put = (/** @type {string} */ pid) => give(m, h.ps(pid), id, 'board', legalTileFor(m, h.ps(pid), id)).uid;
    dead.add(put('p_1'));
    const upUid = put('p_2');
    h.drive(() => m.phase === PHASE.UNITE);
    const spec = m.fields[0].spec;
    const b = createBattleFromSpec({ ...spec, spawns: (spec.spawns ?? []).map((x) => ({ ...x, time: x.time + 60 })) }, new DataSource(data, null), { recordEvents: false, quiet: true });
    b.flags.dpPerSec = 0;
    assert.ok(until(b, () => b.waveT0 != null, 60));
    const of = (/** @type {string} */ pid, /** @type {(x: any) => boolean} */ f) => b.allyUnits.find((x) => x.ownerId === pid && x.kind === 'op' && f(x));
    const down = of('p_1', (x) => dead.has(x.uid)), up = of('p_2', (x) => x.uid === upUid);
    const costs = (/** @type {number} */ c, /** @type {number} */ n) => Math.floor(c * Math.min(2, 1 + 0.5 * n));
    assert.ok(!down.alive && down.removeReason === FORCED_EXIT, 'the case ran: it entered down');
    paysExactly(b, b.getPlayer('p_1'), down, costs(down.base.cost, step), 'forced out');
    b.kill(down, null);
    paysExactly(b, b.getPlayer('p_1'), down, costs(down.base.cost, step + 1), 'its first knock-out here');
    assert.ok(up.alive, 'the case ran: this one entered standing');
    b.kill(up, null);
    paysExactly(b, b.getPlayer('p_2'), up, costs(up.base.cost, 1), 'entered standing');
    m.dispose();
  });
}
