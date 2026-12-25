// The client's coroutine turn (docs/rules/sim.md 「전투 코루틴 차례」): an ability's wait is over after every unit of its frame has
// ticked. Waits set in a unit's tick count that step's turn, waits set in the turn the next one's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle } from '../helpers/battleHarness.js';
import { TICK } from '../../server/sim/constants.js';

const DEFS = { dummy: { stats: { maxHp: 1e6, atk: 0, def: 0, res: 0, moveSpeed: 0, attackInterval: 1 } } };
const WHY = 'docs/rules/sim.md 「전투 코루틴 차례」';

/** A battle whose steps log each unit's tick, a strike's damage and the timers. */
function field() {
  const h = makeBattle({ timeLimit: 60, units: [{ chessId: 'chess_char_6_01_a', row: 10, col: 3 }], enemies: [], defs: DEFS });
  h.step();
  return h;
}

test('a timer set in a unit\'s tick runs before the units of its step, one set in the coroutine turn after them', () => {
  const h = field(), b = h.b, log = [];
  const line = b._tickUnits.bind(b);
  let set = true;
  b._tickUnits = (dt) => {
    line(dt);
    log.push(['units', b.tickCount]);
    if (!set) return;
    set = false;
    b.after(2 * TICK, () => log.push(['fromUnit', b.tickCount]));
    b.after(0, () => {
      log.push(['turn', b.tickCount]);
      b.after(2 * TICK, () => log.push(['fromTurn', b.tickCount]));
    }, { late: true });
  };
  const t = b.tickCount;
  h.step(5);
  const at = (k) => log.findIndex((x) => x[0] === k), units = (n) => log.findIndex((x) => x[0] === 'units' && x[1] === t + n);
  assert.deepEqual([log[at('turn')][1], log[at('fromUnit')][1], log[at('fromTurn')][1]], [t, t + 2, t + 2], WHY);
  assert.ok(at('turn') > units(0) && at('fromUnit') < units(2) && at('fromTurn') > units(2), `${JSON.stringify(log)} — ${WHY}`);
});

test('an attack strikes in the coroutine turn of its OnAttack frame: after the units, whatever its place in their line, also when a stun came after its unit\'s tick', () => {
  for (const stun of [false, true]) {
    const h = field(), b = h.b, u = h.unit('chess_char_6_01_a');
    h.spawn('dummy', { pos: [10, 5] });
    const line = b._tickUnits.bind(b);
    let ticked = -1, due = -1, struck = null;
    b._tickUnits = (dt) => {
      line(dt);
      ticked = b.tickCount;
      if (u.swing?.due && due < 0) { due = b.tickCount; if (stun) b.applyStatus(u, 'stun', { duration: 1, source: null }); }
    };
    b.on('attack', (c) => { if (c.attacker === u) struck ??= { step: b.tickCount, after: ticked === b.tickCount, turn: b._inTurn }; });
    h.runUntil(() => struck, 10);
    assert.ok(due >= 0 && struck, 'a swing and its strike');
    assert.deepEqual(struck, { step: due, after: true, turn: true }, `${stun ? 'stunned after its tick' : 'plain'} — ${WHY}`);
  }
});
