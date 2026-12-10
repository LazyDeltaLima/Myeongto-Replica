// test/sim/void-hit-event.test.js — the 'voidHit' event of damage.js (voidHitEvent): a hit whose damage never reaches the HP —
// dodged, cancelled by 无敌, all taken by a shield — still hits its target for the view, with the 'dmg' fields a hit is bound by
// (attacker, dot, strike) at the same places, because the official client's AbilityStandard.OnCastOnTarget runs the ability's
// hit behaviours (`_hitEffects`) after the damage without looking at the result (docs/rules/fx.md 「공식 전투 이펙트」, the
// cancelled hit line). A hit of no damage at all sends none; one that lands sends its 'dmg' only.
// Run: node --test test/sim/void-hit-event.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { hasGeneratedData } from '../../server/sim/simdata.js';

const RULE = 'docs/rules/fx.md 「공식 전투 이펙트」 (a cancelled hit still plays its hit effects: damage.js voidHitEvent)';

function arena() {
  const h = makeBattle({
    defs: { enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e6, speed: 0, mass: 0, atk: 0 }) } },
    units: [{ uid: 1, chessId: 'chess_char_1_02_a', row: 10, col: 5 }], timeLimit: 60, autoFinish: false, content: 'none',
  });
  h.step();
  const u = h.unit(1), e = h.spawn('enemy_dummy', { pos: [10, 8] });
  return { h, u, e };
}
const evs = (h, kind, id) => h.eventsOf(kind).filter((x) => x[1] === id);

test('voidHit: a dodged, a 无敌 and a wholly shielded hit each send one, naming the attacker; no \'dmg\'', () => {
  const { h, u, e } = arena();
  const cases = [
    ['dodge', () => h.b.addBuff(e, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } }), 'test:evade'],
    ['invulnerable', () => h.b.addBuff(e, { key: 'test:inv', duration: Infinity, flags: { invulnerable: true } }), 'test:inv'],
    ['shield', () => h.b.addBuff(e, { key: 'test:shield', shield: 1e5 }), 'test:shield'],
  ];
  for (const [what, put, key] of cases) {
    put();
    const v = evs(h, 'voidHit', e.id).length, d = evs(h, 'dmg', e.id).length;
    assert.equal(h.b.dealDamage(u, e, { amount: 500, type: 'phys', strike: 1 }), 0, `${what}: no HP lost`);
    assert.equal(evs(h, 'dmg', e.id).length, d, `${what}: no 'dmg'`);
    const got = evs(h, 'voidHit', e.id).slice(v);
    assert.deepEqual(got, [['voidHit', e.id, 0, 'phys', 0, u.id, 0, 1]], `${what}: its hit for the view — ${RULE}`);
    h.b.removeBuff(e, key);
  }
  checkInvariants(h.b);
});

test('voidHit: none for a hit that lands (its \'dmg\') nor a hit of no damage', () => {
  const { h, u, e } = arena();
  const v = () => evs(h, 'voidHit', e.id).length;
  assert.ok(h.b.dealDamage(u, e, { amount: 500, type: 'phys' }) > 0);
  assert.equal(v(), 0, 'a landed hit');
  assert.equal(evs(h, 'dmg', e.id).length, 1);
  h.b.addBuff(e, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } });
  h.b.dealDamage(u, e, { amount: 0, type: 'phys' });
  assert.equal(v(), 0, 'nothing to cancel');
  checkInvariants(h.b);
});

test('voidHit carries the sounds of its hit (docs/rules/audio.md 「공격 소리 신호」): its `k`, or the `voidK` of one that only a landed damage sounds', () => {
  const { h, u, e } = arena();
  h.b.addBuff(e, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } });
  const said = (d) => { h.b.dealDamage(u, e, { amount: 500, type: 'arts', isAttack: true, ...d }); return evs(h, 'voidHit', e.id).at(-1).slice(8); };
  assert.deepEqual(said({}), [], 'nothing of its own');
  assert.deepEqual(said({ k: 'x:hit' }), [null, 'x:hit'], 'a HIT');
  assert.deepEqual(said({ k: [] }), [null, []], 'a hit with no sound');
  assert.deepEqual(said({ k: 'x:after', voidK: null }), [], 'a PlayAudio after the damage');
  assert.deepEqual(said({ k: 'x:after', voidK: [] }), [null, []], 'the same, on a hit that has no HIT either');
  assert.deepEqual(said({ moment: 'x[effect]' }), [], 'no effect moment');
  checkInvariants(h.b);
});

test('voidHit on the real match path: an operator whose every hit is dodged still sends its hits (seats → BattleSpec → createBattleFromSpec)', { skip: !hasGeneratedData() }, async () => {
  const { makeMatch } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
  mh.toPrep(3);
  mh.setStage('act2autochess_m04');
  const m = mh.m, ps = mh.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const w = ps.acquireChess('chess_char_1_07_a', { source: 'buy' });
  assert.ok(w, 'the piece');
  assert.ok(m.handle('p_0', { t: 'g.move', uid: w.uid, to: { area: 'board', row: 10, col: 7 }, dir: 'RIGHT' }).ok);
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'vh', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  b.start();
  const u = b.allyUnits.find((x) => x.kind === 'op');
  assert.ok(u, 'the operator');
  const evade = (x) => { if (x.side === 'enemy' && !x.findBuff('test:evade')) b.addBuff(x, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } }); };
  const hits = [], dmg = [];
  while (!b.finished && b.time < 60 && hits.length < 3) {
    for (const x of b.units) evade(x);
    b.step();
    for (const ev of b.drainEvents()) {
      if (ev[0] === 'voidHit' && ev[5] === u.id) hits.push(ev);
      if (ev[0] === 'dmg' && ev[5] === u.id) dmg.push(ev);
    }
  }
  assert.ok(hits.length >= 3, `its dodged hits reach the view (${hits.length}) — ${RULE}`);
  assert.equal(dmg.length, 0, 'every one dodged');
  assert.equal(b.errors.length, 0, b.errors[0]?.error?.message);
  m.dispose?.();
});
