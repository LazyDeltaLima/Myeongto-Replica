// The Skill state of a cast that plays no clip (docs/rules/sim.md 「즉발 스킬의 시전」 「클립 없는 시전의 스킬 상태」): it cuts the swing
// in progress and lasts `cast.frames` frames, then the escape time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { TICK } from '../../server/sim/constants.js';

const DEFS = { enemies: { dummy: enemyRec({ key: 'dummy', hp: 1e9, atk: 0, speed: 0 }) } };
const WHY = 'docs/rules/sim.md 「즉발 스킬의 시전」 「클립 없는 시전의 스킬 상태」';

/** Casts the unit's skill while its swing runs, in the coroutine turn; → the frames until it swings again, its attack ready all along (injured: a heal mode has its target). */
function swingAfterCast(unit, { ready = true, foe = [10, 4], ...opts } = {}) {
  const h = makeBattle({ ...opts, timeLimit: 120, autoFinish: false, units: [{ uid: 1, row: 10, col: 3, ...unit }], enemies: [], defs: DEFS });
  h.step();
  const b = h.b, u = h.unit(1);
  h.spawn('dummy', { pos: foe });
  assert.ok(h.runUntil(() => u.swing, 5), 'a swing');
  const struck = [];
  b.on('attack', (c) => { if (c.attacker === u) struck.push(b.tickCount); });
  let at = 0;
  b.after(0, () => {
    assert.ok(u.swing, 'still in its swing');
    assert.ok(u.skill.activate('test', { free: true }), 'cast');
    assert.equal(u.swing, null, `the cast cuts the swing — ${WHY}`);
    at = b.tickCount + 1;   // (the count after this step)
  }, { late: true });
  h.step();
  assert.ok(at, 'cast in the turn');
  for (let i = 0; i < 400 && !u.swing; i++) { if (ready) { u.hp = u.s.maxHp / 2; u.atkCd = 0; u.atkCdAlt = 0; u.atkSearchAt = 0; } h.step(); }
  assert.deepEqual(struck, [], 'the cut swing never strikes');
  return { frames: b.tickCount - at, cast: u.skill.cast };
}

test('a buff-only cast holds the attack for two frames, one when its buff restarts the state machine', () => {
  for (const [chessId, frames] of [['chess_char_3_01_a', 2], ['chess_char_4_23_a', 1]]) {
    const r = swingAfterCast({ chessId });
    assert.equal(r.cast.frames, frames, `${chessId}: the data`);
    assert.equal(r.frames, frames + 1, `${chessId} — ${WHY}`);
  }
});

test('结城理 S1 / S3 stay in the Skill state for the escape time, past the switch to the <替身>; S2 has none', () => {
  const frames = [0, 1, 2].map((skillIndex) => swingAfterCast({ diy: { slot: 6, charId: 'char_4217_makoto', skillIndex }, elite: true }).frames);
  const hold = 2 + Math.ceil(2.11 / TICK);
  assert.deepEqual([frames[0], frames[2]], [hold + 1, hold + 1], WHY);
  assert.ok(frames[1] < hold, `S2 ${frames[1]}: the switch alone`);
});

test('a group of buff abilities holds the Skill state for its children in turn; an AttachOrDetachSkill for no frame', () => {
  // [unit, frames after the begin clip, begin frames, options]
  for (const [unit, frames, begin, opts] of [
    [{ diy: { slot: 5, charId: 'char_1050_chen3', skillIndex: 2 }, elite: true }, 3, 13],   // 赤刃明霄陈 S3: EmitProjectile 2, SwitchMode restarts at its spell
    [{ chessId: 'chess_char_1_10_a', skillIndex: 1 }, 302, 0, { foe: [10, 3] }],   // 古米 S2: `disarm` 10 s, then the heal mode's 2
    [{ chessId: 'chess_char_5_17_a', skillIndex: 2 }, 0, 5],     // 山 S3
    [{ chessId: 'chess_char_1_13_a', skillIndex: 1 }, 0, 0, { season: 'act3autochess' }],   // 霜叶 S2
  ]) {
    const r = swingAfterCast(unit, opts), who = unit.chessId ?? unit.diy.charId;
    assert.equal(r.cast.frames, frames, `${who}: the data`);
    assert.equal(r.frames, begin + frames + 1, `${who} — ${WHY}`);
  }
});
