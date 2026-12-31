// The client's MOVE_SPEED formula (Attributes._CalculateAttributeValue): (raw + ΣADDITION) × max(0, 1 + ΣMULTIPLIER) ×
// ΠFINAL_SCALER, a FINAL_SCALER < 0 being 1 + it (SharedUtils.ProcessFinalScaler) after × the buff's stacks.
// docs/rules/sim.md 「이동 속도의 칸」
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle } from '../helpers/battleHarness.js';

const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, `${m}: ${a} ≈ ${b}`);
const put = (h, mods) => h.spawn('e_dummy', { pos: [9, 8], route: 0, ...(mods ? { mods } : {}) });

test('percentages add up, the round\'s speed multiplier with them; final multipliers multiply', () => {
  const h = makeBattle({ autoFinish: false, timeLimit: 30, units: [] });
  h.step();
  const e = put(h, { speedMul: 1.3 });
  const raw = e.base.moveSpeed;
  near(e.s.moveSpeed, raw * 1.3, 'the round');
  h.b.addBuff(e, { key: 'a', mods: { movePct: -0.4 } });
  h.b.addBuff(e, { key: 'b', mods: { movePct: -0.3 } });
  near(e.s.moveSpeed, raw * 0.6, '1 + 0.3 − 0.4 − 0.3, not 1.3 × 0.6 × 0.7');
  h.b.addBuff(e, { key: 'c', mods: { moveMul: 0.5 } });
  h.b.addBuff(e, { key: 'd', mods: { moveFlat: 0.5 } });
  near(e.s.moveSpeed, (raw + 0.5) * 0.6 * 0.5, 'a final multiplier, an addition');
});

test('a stacked final multiplier is value × stacks once, not a power', () => {
  const h = makeBattle({ autoFinish: false, timeLimit: 30, units: [] });
  h.step();
  const e = put(h), raw = e.base.moveSpeed;
  for (let i = 1; i <= 3; i++) {
    h.b.addBuff(e, { key: 's', refresh: 'stack', stacks: 1, maxStacks: 3, duration: 9, mods: { moveScaler: -0.18 } });
    near(e.s.moveSpeed, raw * (1 - 0.18 * i), `${i} stacks`);
  }
});
