// test/sim/attack-number-events.test.js — an attack's events carry its number: the 'atk' 12th field, the 'dmg' / 'voidHit' 11th, the
// 'heal' 8th (docs/SIM.md events; docs/rules/audio.md 「공격 소리 신호」 「나는 중인 공격」). The sounds and nothing else read it.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { strikeTurn } from '../../shared/faceTurn.js';

const DEFS = { enemies: { e_d: enemyRec({ key: 'e_d', hp: 1e9, atk: 50, speed: 0, mass: 0, def: 0, res: 0, range: 2 }) } };
function run(units, secs, each = () => {}) {
  const h = makeBattle({ defs: DEFS, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, units });
  h.step();
  for (const pos of [[10, 6], [10, 6.4]]) h.spawn('e_d', { pos });
  for (let i = 0; i < Math.round(secs / h.b.dt); i++) { each(h); h.step(); }
  return { h, ev: h.events };
}
/** The attacks of `ev`: number → { by, targets }. */
function attacks(ev) {
  const out = new Map();
  for (const e of ev) if (e[0] === 'atk' && e[11] != null) { const a = out.get(e[11]) ?? { by: e[1], targets: new Set() }; a.targets.add(e[2]); out.set(e[11], a); }
  return out;
}

describe('the number of an attack in its events', () => {
  test('a splash shot and its aftershocks name their attack; the attacks count up', () => {
    const { h, ev } = run([{ uid: 1, chessId: 'chess_char_6_12_b', row: 10, col: 4 }], 8);
    const u = h.unit(1).id, atk = attacks(ev);
    const hits = ev.filter((e) => e[0] === 'dmg' && e[5] === u && e[3] === 'phys');
    assert.ok(hits.some((e) => e[7] === 0) && hits.some((e) => e[7] > 0), 'a strike and an aftershock');
    assert.ok(hits.some((e) => !atk.get(e[10])?.targets.has(e[1])), 'a unit beside the target');
    for (const e of hits) assert.equal(atk.get(e[10])?.by, u, JSON.stringify(e));
  });

  test('an enemy\'s attack and a heal shot too', () => {
    const { h, ev } = run([{ uid: 1, chessId: 'chess_char_1_02_a', row: 10, col: 5 }, { uid: 2, chessId: 'chess_char_2_14_a', row: 10, col: 4 }], 10,
      (x) => { const a = x.unit(1); a.hp = Math.min(a.hp, a.s.maxHp * 0.5); });
    const atk = attacks(ev), foes = new Set(h.b.enemies.map((e) => e.id));
    const taken = ev.filter((e) => e[0] === 'dmg' && foes.has(e[5]));
    assert.ok(taken.length > 0);
    for (const e of taken) assert.equal(atk.get(e[10])?.by, e[5]);
    const heals = ev.filter((e) => e[0] === 'heal' && e[7] != null);
    assert.ok(heals.length > 0, 'heals of heal attacks');
    for (const e of heals) assert.ok(atk.get(e[7])?.by === e[3] && atk.get(e[7]).targets.has(e[1]), JSON.stringify(e));
  });

  test('the number names nothing of the strike: an attack with no swing still turns its unit (shared/faceTurn.js)', () => {
    const t = { x: 2, y: 0 }, turn = (...f) => strikeTurn({ x: 0, y: 0 }, ['atk', 1, 2, 'arrow', ...f], 1, () => t);
    assert.ok(turn() === t && turn(null, null, null, null, null, null, null, 5) === t);
    for (const f of [['T.1'], [null, null, null, 1], [null, null, null, null, 'k'], [null, null, null, null, null, 'S2'], [null, null, null, null, null, null, 0]]) assert.equal(turn(...f), null, JSON.stringify(f));
  });
});
