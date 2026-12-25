// test/content/late_born_shots.test.js — projectiles born late (the prefab's `_randomDelayToBorn`, the record's `born`: kits/shared/tier1.js
// bearShot): 德克萨斯 S2's and 缄默德克萨斯 S3's swords, 霍尔海雅 S3's whirlwinds, step by step. 逻各斯's shot: op_logos.test.js.
// The rule: docs/rules/sim.md 「투사체가 닿고 멈추는 때」.
// Run: node --test test/content/late_born_shots.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}.json`, import.meta.url), 'utf8'));
const CHESS = load('chess');
const WHY = 'docs/rules/sim.md 「투사체가 닿고 멈추는 때」';
const dummy = enemyRec({ key: 'dummy', hp: 1e9, speed: 0, mass: 0 });

/** A battle whose waits to be born (a `range(0, most)` draw) all come out as `draw` s; `log`: { step, what, id } of `seen`'s picks. */
function field(unit, foes, most, draw) {
  const h = makeBattle({ defs: { enemies: { dummy } }, units: [{ row: 10, col: 5, ...unit }], timeLimit: 120, autoFinish: false, flags: { dpPerSec: 0 }, hooks: ['damaged'], captureNoisy: true });
  const { range } = h.b.rng;
  let draws = 0;
  h.b.rng.range = function (a, b) { if (a === 0 && b === most) { draws++; return draw; } return range.call(this, a, b); };
  const es = foes.map((pos) => h.spawn('dummy', { pos }));
  return { h, es, draws: () => draws };
}
/** Step until `n` steps have gone; every new event and damage goes to `see(step, kind, value)`. */
function watch(h, n, see) {
  let seenDmg = h.hooksOf('damaged').length;
  for (let i = 1; i <= n; i++) {
    const at = h.events.length;
    h.step();
    for (const x of h.events.slice(at)) see(i, 'ev', x);
    const all = h.hooksOf('damaged');
    for (const c of all.slice(seenDmg)) see(i, 'dmg', c);
    seenDmg = all.length;
  }
}

test('德克萨斯 S2: a sword is born round(wait ÷ frame) frames after its volley (one at least) and hits in the 7th turn of its 0.2 s life; the second volley 23 frames (0.7667 s) after the first', () => {
  const id = 'chess_char_1_08_a', rec = CHESS[id].shot.skills.find((s) => s?.key === 'projectile_sword_rain');
  assert.deepEqual([rec.born, rec.life], [0.5, 0.2], 'the record');
  for (const [draw, wait] of [[0.001, 1], [0.11, 3], [0.13, 4], [0.4999, 15]]) {
    const { h } = field({ chessId: id, carryState: { sp: 999 } }, [[10, 6]], rec.born, draw);
    let volley = 0;
    const born = [], hit = [];
    watch(h, 120, (i, kind, x) => {
      if (kind === 'dmg' && x.dmg?.isSkill) { hit.push(i); assert.ok(x.dmg.isProjectile, 'a projectile\'s damage'); }
      if (kind === 'ev' && x[0] === 'fx' && x[1] === 'aoe' && x[4]?.skill === 'swordRain') volley ||= i;
      if (kind === 'ev' && x[0] === 'fx' && x[1] === 'swordRain') born.push(i);
    });
    assert.ok(volley > 0, 'cast');
    assert.deepEqual(born.slice(0, 2).map((i) => i - volley), [wait, 23 + wait], `a wait of ${draw} s — ${WHY}`);
    assert.deepEqual(hit.slice(0, 2).map((i, k) => i - born[k]), [7, 7], `the hit, as its life ends — ${WHY}`);
  }
});

test('缄默德克萨斯 S3: a sword is born round(wait ÷ frame) frames after its rain, and hits in the 4th turn of its 0.1 s life', () => {
  const id = 'chess_char_4_16_a', rec = CHESS[id].shot.throws.find((s) => s?.key === 'projectile_chr_texas2_s3_sword_rain');
  assert.deepEqual([rec.born, rec.life], [0.3, 0.1], 'the record');
  const first = {};
  for (const [draw, wait] of [[0.001, 1], [0.11, 3], [0.2999, 9]]) {
    const { h, draws } = field({ chessId: id }, [[10, 6]], rec.born, draw);
    let rain = 0, born = 0, hit = 0;
    watch(h, 90, (i, kind, x) => {
      if (kind === 'dmg' && x.dmg?.tags?.includes('swordRain')) hit ||= i;
      if (kind === 'ev' && x[0] === 'fx' && x[1] === 'swordRain') born ||= i;
      if (draws() && !rain) rain = i;
    });
    first[wait] = born;
    assert.ok(born > 0 && hit > 0, 'a sword');
    assert.equal(hit - born, 4, `the hit, as its life ends — ${WHY}`);
  }
  assert.deepEqual([first[3] - first[1], first[9] - first[1]], [2, 8], `the waits in frames — ${WHY}`);
});

test('霍尔海雅 S3: the whirlwinds are released a frame after the attack\'s strike, each born its own wait later — also when she has left meanwhile — and strike from the turn after, before they first move', () => {
  const run = (draw, leave) => {
    const { h, es } = field({ diy: { slot: 'chess_char_6_diy1_a', charId: 'char_4027_heyak', skillIndex: 2, uniEquipId: null }, elite: true }, [], 0.3, draw);
    h.step();
    const u = h.unit(1) ?? h.b.allyUnits[0], rec = u.def.raw.shot.named.projectile_chr_heyak_s3;
    assert.equal(rec.born, 0.3, 'the record');
    u.skill.gainSp(999);
    es.push(h.spawn('dummy', { pos: [10, 5] }));   // on her own tile, where the middle lane's starts
    let strike = 0, step = 0;
    h.b.on('attack', (c) => { if (c.attacker === u && u.skill.active) strike ||= step; });
    const winds = [], hits = [];
    let atk = 0;
    for (step = 1; step <= 400 && !hits.length; step++) {
      const at = h.events.length, n = h.hooksOf('damaged').length;
      h.step();
      for (const x of h.events.slice(at)) if (x[0] === 'fx' && x[4]?.k === 'heyak:wind') winds.push(step);
      for (const c of h.hooksOf('damaged').slice(n)) if (c.dmg?.isSkill) hits.push({ step, amount: c.dmg.amount ?? c.amount, c });
      if (strike) atk ||= u.s.atk;
      if (leave && strike && step === strike + 1) h.b.retreat(u);
    }
    return { u, strike, winds, hits, atk };
  };
  for (const [draw, wait] of [[0.001, 1], [0.11, 3], [0.2999, 9]]) {
    const { strike, winds, hits } = run(draw, false);
    assert.ok(strike > 0, 'an attack');
    assert.deepEqual(winds.slice(0, 3).map((i) => i - strike), [1 + wait, 1 + wait, 1 + wait], `a wait of ${draw} s — ${WHY}`);
    // (her S3 attack waits a time, `_preDelay`: its coroutine's births come before the units of the step that shows them — docs/rules/sim.md 「전투 코루틴 차례」)
    assert.equal(hits[0].step - winds[0], 0, `it strikes in the turn after its birth — ${WHY}`);
  }
  const { strike, winds, hits, u, atk } = run(0.2, true);
  assert.ok(!u.alive || !u.deployed, 'she has left');
  assert.deepEqual(winds.slice(0, 3).map((i) => i - strike), [7, 7, 7], `released before she left: born all the same — ${WHY}`);
  // one turn old: min + (max − min) × (1/30 ÷ 4) ÷ 0.4428085, no 传承终焉 (she has left)
  const bb = u.def.raw.skills?.find?.((s) => s?.skillId === 'skchr_heyak_3')?.bb ?? u.skill.bb;
  const lo = bb['attack@min_atk_scale'], hi = bb['attack@max_atk_scale'];
  assert.ok(Math.abs(hits[0].c.amount - atk * (lo + (hi - lo) * (1 / 30 / 4) / 0.4428085)) < 1e-3 * atk, `the scale one turn in: ${hits[0].c.amount / atk}`);
});
