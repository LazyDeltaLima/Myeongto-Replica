// The official `RallyPoint` summons — 樱桃三号 (米缇), 流形 (缪尔赛思), 狼群 (伺夜), 指挥中心 (可露希尔) — come back from their tactical
// point through `RallyPointReborn` → `RallyPoint.RecoverHpLikeReborn` → `Character.OnRallyPointLikeReborn`, which restores
// the same character without `OnBorn`: no `BornState`, so no extra second without attacks after the return
// (docs/rules/sim.md 「오퍼레이터 키트 — 공식 클라·프리팹대로」, 「RallyPoint 소환물의 복귀엔 탄생 상태가 없다」). The kits ask
// `Battle.redeploy` for `born: false`; a new summon of the same kind that forgets it fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, checkInvariants } from '../helpers/battleHarness.js';
import { cast, field as seasonField } from '../helpers/seasonPieces.js';
import { BORN_TIME } from '../../server/sim/constants.js';
import { CAR } from '../../server/sim/content/kits/ops/op-mitm.js';
import { BASE } from '../../server/sim/content/kits/ops/op-closur.js';

const piece = (tokenId) => ({ uid: 2, kind: 'token', tokenId, ownerUid: 1, row: 10, col: 6 });
const plain = (units) => {
  const h = makeBattle({ timeLimit: 900, autoFinish: false, flags: { dpPerSec: 0, dpMax: 999 }, hooks: ['deploy'], units });
  h.step();
  return h;
};

/** Each case: the battle with the owner as uid 1 and the placed summon as uid 2. */
const CASES = {
  '樱桃三号': () => seasonField('chess_char_2_17_a', { skill: 0, others: [piece(CAR)], hooks: ['deploy'] }).h,
  '流形': () => plain([{ uid: 1, chessId: 'chess_char_6_11_a', row: 10, col: 4 }, piece('token_10030_mlyss_wtrman')]),
  '狼群': () => plain([{ uid: 1, chessId: 'chess_char_3_19_a', row: 10, col: 4 }, piece('token_10028_vigil_wolf')]),
  '指挥中心': () => plain([{ uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId: 'char_4228_closur', skillIndex: 0, uniEquipId: null }, row: 10, col: 4 },
    piece(BASE)]),
};

test('RallyPoint summons: the return from the tactical point has no born state (OnRallyPointLikeReborn, no OnBorn); a deployment still has one', () => {
  const born = [];
  for (const [name, make] of Object.entries(CASES)) {
    const h = make();
    h.b.flags.bornTime = BORN_TIME; // the real match's born state (the harness turns it off)
    const t = h.b.allyUnits.find((a) => a.kind === 'token' && a.uid === 2);
    assert.ok(t && t.alive, `${name}: placed`);
    h.run(2);
    h.b.kill(t, null);
    assert.ok(!t.alive && !t.removed, `${name}: in its tactical-point form (kept, not removed)`);
    const returns = [];
    h.b.on('deploy', (ctx) => { if (ctx.unit === t) returns.push(t.bornUntil - h.b.time); });
    assert.ok(h.runUntil(() => t.alive, 60), `${name}: back`);
    assert.equal(returns.length, 1, `${name}: one return`);
    if (returns[0] > 1e-9) born.push(`${name} (${returns[0]} s)`);
    checkInvariants(h.b);
    assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
  }
  assert.deepEqual(born, [], 'a born state on the return from the tactical point — the kit\'s Battle.redeploy needs born: false '
    + '(docs/rules/sim.md 「RallyPoint 소환물의 복귀엔 탄생 상태가 없다」)');
});

test('RallyPoint summons: the switch of the category ends their buffs, as they first stand up and as they fall (RallyPoint.SwitchCategory, all but `_retainedBuffsWhenDead`)', () => {
  const TIMED = 'probe:timed', FLY = 'band:band_qalaisa'; // a buff with a time left; the ATK 卡莱莎 gives a summon of any category
  let switched = 0;
  for (const [name, make] of Object.entries(CASES)) {
    const h = make(), t = h.b.allyUnits.find((a) => a.kind === 'token' && a.uid === 2);
    const give = () => { h.b.addBuff(t, { key: TIMED, mods: { atkPct: 1 }, duration: 100 }); h.b.addBuff(t, { key: FLY, mods: { atkPct: 0.2 }, data: { n: 1 } }); };
    const held = () => [TIMED, FLY].filter((k) => t.findBuff(k));
    give();
    const switching = !!t.s.flags.trapCategory; // (指挥中心 is of the category DEFAULT from its birth)
    h.run(0.5);
    assert.deepEqual(held(), [TIMED, FLY], `${name}: until it stands up`);
    h.run(1.5);
    assert.deepEqual(held(), switching ? [] : [TIMED, FLY], `${name}: what it was given while it switched goes as it stands up`);
    switched += switching ? 1 : 0;
    give();
    h.b.kill(t, null);
    assert.ok(!t.alive && !t.removed, `${name}: in its tactical-point form`);
    assert.deepEqual(held(), [], `${name}: its fall ends them`);
    assert.ok(h.runUntil(() => t.alive, 60), `${name}: back`);
    assert.deepEqual(held(), [], `${name}: back without them (docs/rules/sim.md 「전술 포인트를 오가면 버프가 지워진다」)`);
    checkInvariants(h.b);
    assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
  }
  assert.equal(switched, 3, 'the three summons that start in a switch');
});

test('流形: the ATK her running skill gives it stays as it stands up', () => {
  const h = CASES['流形'](), u = h.unit(1);
  cast(u);
  assert.ok(h.runUntil(() => u.skill.active, 3), 'her skill runs');
  const t = h.b.spawnToken(u, 'token_10030_mlyss_wtrman', 11, 6);
  assert.ok(t.findBuff('mlyss_wtrman_state_1') && t.findBuff('mlyss:s3'));
  h.run(1.3);
  assert.ok(!t.findBuff('mlyss_wtrman_state_1') && u.skill.active, 'it stands, her skill still runs');
  assert.ok(t.findBuff('mlyss:s3'));
});

test('Battle.redeploy `born`: a deployment has the born state, born: false none', () => {
  for (const [born, want] of [[undefined, BORN_TIME], [true, BORN_TIME], [false, 0]]) {
    const h = makeBattle({ units: [{ chessId: 'chess_char_1_02_a', uid: 1, row: 10, col: 3 }], autoFinish: false, flags: { bornTime: BORN_TIME } });
    h.step();
    const u = h.unit(1);
    h.b.kill(u, null);
    assert.ok(!u.alive, `born ${born}: off the field`);
    assert.ok(h.b.redeploy(u, born === undefined ? { free: true } : { free: true, born }), `born ${born}: redeployed`);
    assert.ok(Math.abs(u.bornUntil - h.b.time - want) < 1e-9, `born ${born}: ${u.bornUntil - h.b.time} s`);
  }
});
