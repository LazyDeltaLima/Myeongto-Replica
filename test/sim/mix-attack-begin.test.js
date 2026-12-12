// A swing from rest of an attack whose skin has a mix clip from the mode's Idle clip into the attack clip (chararts
// SpineAnimator `_mixSettings`, data `attackAnim.*.mix`) strikes that clip later: the client's SpineAnimator.PlayAnimation →
// TryApplyCustomMixAnimSettings plays the mix clip first and queues the attack clip after it (the skeleton's default mix is
// 0), the attack ability waits for the OnAttack event of the queued clip (`EasyToStartAbility` `_waitForAttackEvent`), and its
// scale and swing are the attack clip's alone. The next swings follow the attack clip, which no row leaves from, so they strike
// on its own frame. Sweep over every pool operator and 自选 pick with such a row — docs/rules/sim.md 「일반 공격 타이밍」 스킨 믹스 클립.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { getDefaultSource } from '../../server/sim/simdata.js';
import { LOCAL_DIY_PICKS } from '../../shared/local-diy.js';

const ds = getDefaultSource();
const dummy = enemyRec({ key: 'e_d', hp: 1e9, atk: 0, speed: 0, mass: 0, def: 0, res: 0 });

/**
 * The unit as uid 1 at (10, 5) facing right with an enemy on the tile in front of it: its first three swings ('swing' events).
 * @param {Record<string, unknown>} unit
 */
function swings(unit) {
  const h = makeBattle({ defs: { enemies: { e_d: dummy } }, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, captureNoisy: true,
    units: [{ uid: 1, row: 10, col: 5, ...unit }] });
  h.step();
  const u = h.unit(1);
  for (let i = 0; i < Math.round(2 / h.b.dt); i++) h.step();   // (past its born state: at rest)
  h.spawn('e_d', { pos: [10, 6] });
  /** @type {{ e: any[], rec: any, iv: number }[]} */
  const out = [];
  for (let i = 0; i < Math.round(15 / h.b.dt) && out.length < 3; i++) {
    h.events.splice(0);
    h.step();
    for (const e of h.events) if (e[0] === 'swing' && e[1] === u.id) out.push({ e, rec: u.def.attackAnim?.base, iv: u.s.interval });
  }
  return out;
}

const strikeOf = (/** @type {any} */ rec, /** @type {number} */ iv, /** @type {boolean} */ rest) => {
  const scale = Math.min(Math.max(iv / rec.dur, 0.1), rec.max);
  return Math.min(scale * rec.dur, ((rest ? rec.mix : 0) + rec.hit) * scale);
};

test('a swing from rest opens on the skin\'s mix clip and strikes that much later; the next swings do not (docs/rules/sim.md 「일반 공격 타이밍」)', () => {
  const seen = [];
  const check = (/** @type {Record<string, unknown>} */ unit, /** @type {string} */ tag) => {
    const r = swings(unit);
    const rec = r[0]?.rec;
    if (!(rec?.mix > 0)) return;
    assert.ok(r.length >= 2, `${tag}: it swung at the enemy in front of it`);
    const [a, b] = r;
    assert.ok(Math.abs(a.e[2] - strikeOf(rec, a.iv, true)) < 0.0015,
      `${tag}: the swing from rest strikes after the mix clip ${rec.mix} s and the attack clip's OnAttack frame (${strikeOf(rec, a.iv, true)} s, swung ${a.e[2]} s) — SpineAnimator.TryApplyCustomMixAnimSettings queues the attack clip after it; server/sim/ai.js attackTiming \`rest\`, docs/rules/sim.md 「일반 공격 타이밍」`);
    assert.equal(a.e[7], 1, `${tag}: the swing from rest is flagged as opening on its begin clip (the 'swing' event's 8th field), which render/spine.js plays`);
    assert.ok(Math.abs(b.e[2] - strikeOf(rec, b.iv, false)) < 0.0015,
      `${tag}: the next swing follows the attack clip and strikes on its own frame (${strikeOf(rec, b.iv, false)} s, swung ${b.e[2]} s)`);
    assert.ok(!b.e[7], `${tag}: the next swing is no first attack`);
    seen.push(tag);
  };
  for (const id of ds.chessIds()) if (id.endsWith('_a')) check({ chessId: id }, ds.rawChess(id)?.charId ?? id);
  for (const charId of LOCAL_DIY_PICKS) check({ diy: { slot: 'chess_char_6_diy1_a', charId, skillIndex: 0, uniEquipId: null }, elite: true }, charId);
  // (when an operator with such a row comes or goes, look at it: the rows are the skin's, tools/local-extract/attack_timing.py)
  assert.deepEqual([...new Set(seen)].sort(), ['char_1014_nearl2', 'char_377_gdglow', 'char_430_fartth'], 'the operators whose swing from rest opens on a mix clip');
});
