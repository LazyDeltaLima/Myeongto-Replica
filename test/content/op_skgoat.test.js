// test/content/op_skgoat.test.js — 地灵 (char_183_skgoat) of 卫戍协议：规程, S2 流沙化 (kit server/sim/content/kits/ops/op-skgoat.js;
// docs/rules/sim.md 「어스스피릿 S2와 로즈솔트 S1」). Her y-2 at (10, 4) facing RIGHT covers rows 9–11, columns 3–6.
// Run: node --test test/content/op_skgoat.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle } from '../helpers/battleHarness.js';
import { ACT3, ENEMIES, field, done, cast, bbOf, realMatch } from '../helpers/seasonPieces.js';

const A = 'chess_char_1_19_a', B = 'chess_char_1_19_b', GOAT = 'char_183_skgoat', S2 = 'skchr_skgoat_2';
const near = (a, b, msg, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
/** Record every 停顿 given on the battle: { at, e, from, dur }. */
function halts(h) {
  const out = [];
  h.b.on('statusApplied', (c) => { if (c.status === 'sluggish') out.push({ at: h.b.time, e: c.target, from: c.source, dur: c.duration }); });
  return out;
}

test('S2: 停顿 at once on every enemy in range, flying ones too, then every interval s each; no attack; it ends with the skill', () => {
  for (const id of [A, B]) {
    const { h, u } = field(id);
    assert.deepEqual([u.skill.id, u.kit.skillSource], [S2, 'skills']);
    const { interval } = bbOf(id, S2), D = u.skill.duration;
    const e = h.spawn('enemy_dummy', { pos: [10, 5] }), f = h.spawn('enemy_fly', { pos: [9, 6] }), far = h.spawn('enemy_dummy', { pos: [10, 8] });
    cast(u);
    const got = halts(h), t0 = h.b.time, hits = h.hooksOf('damaged').filter((c) => c.source === u).length;
    h.run(4);
    const late = h.spawn('enemy_dummy', { pos: [11, 5] }), t1 = h.b.time;   // (its timer is its own)
    h.run(D - 4.5);
    assert.ok(u.skill.active);
    for (const [x, from] of [[e, t0], [f, t0], [late, t1]]) {
      const at = got.filter((c) => c.e === x && c.from === u).map((c) => c.at);
      near(at[0], from, `${id}: the first at once`, 0.1);
      assert.equal(at.length, 1 + Math.floor((t0 + D - 0.5 - at[0]) / interval + 1e-6), `${id}: ${at}`);
      at.slice(1).forEach((t, i) => near(t - at[i], interval, `${id}: each interval`));
    }
    assert.ok(!got.some((c) => c.e === far), 'none outside her range');
    assert.equal(h.hooksOf('damaged').filter((c) => c.source === u).length, hits, `${id}: no attack`);
    h.run(1);
    assert.ok(!u.skill.active);
    assert.ok(!e.buffs.some((b) => b.key.startsWith('slow3_s_2')), 'the aura ends with the skill');
    done(h);
  }
});

test('S2: the 停顿 lasts the skill\'s own sluggish without the talent, trait + talent with it, module or none', () => {
  const elite = ACT3.chess[B], bare = elite.talentsBase ?? elite.talents;
  const want = [[A, null, bbOf(A, S2).sluggish], [B, null, elite.trait.bb.sluggish + elite.talents[0].bb.sluggish], [B, 'none', (elite.traitBase ?? elite.trait).bb.sluggish + bare[0].bb.sluggish]];
  assert.ok(want[1][2] > want[2][2] && want[2][2] > want[0][2], 'three lengths');
  for (const [id, moduleId, dur] of want) {
    const h = makeBattle({ season: 'act3autochess', seed: 5, autoFinish: false, timeLimit: 99, defs: { enemies: ENEMIES }, units: [{ uid: 1, chessId: id, skillIndex: 1, ...(moduleId ? { moduleId } : {}), row: 10, col: 4 }] });
    h.step();
    const u = h.unit(1), got = halts(h);
    h.spawn('enemy_dummy', { pos: [10, 5] });
    cast(u);
    h.run(1);
    near(got.at(-1).dur, dur, `${id} ${moduleId ?? 'default module'}`, 1e-6);
    done(h);
  }
});

test('S2: two 地灵 on one enemy: only one buff\'s timer runs, the other takes over as it goes', () => {
  const { h, u } = field(A, { more: [{ uid: 2, id: B, skill: 1, row: 11, col: 4 }] });
  const v = h.unit(2), e = h.spawn('enemy_dummy', { pos: [10, 5] });
  cast(u);
  cast(v);
  const got = halts(h);
  h.run(10);
  assert.ok(got.length > 3 && got.every((c) => c.from === u && c.e === e), 'the first one\'s only');
  u.skill.end?.('test');
  h.run(4);
  assert.ok(got.some((c) => c.from === v), 'then the other\'s');
  done(h);
});

test('real match path: 地灵 with S2 picked in the loadout fights with it', async () => {
  const u = await realMatch(A, GOAT, { skill: 1 });
  assert.deepEqual([u.skill.id, u.kit.skillSource], [S2, 'skills']);
  assert.ok(u.skill.activations > 0, 'cast');
});
