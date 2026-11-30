// 蓄力 skills whose start buffs empty the SP as they are cast (data `cast.spClear`, the client's ClearCharacterSp in
// billro_talent_enhance_judge, gnosis_s_2_enhance_judge, lumen_s_2_enhance_judge, judge_s_1_enhance_checker): a cast spends
// every charge and the SP, so a charged cast leaves nothing for a second, free cast, and the kits read "cast with every
// charge stored" from `castCharges` (docs/rules/sim.md 「충전 스킬의 SP」).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { getDefaultSource } from '../../server/sim/simdata.js';

const ds = getDefaultSource();
const dummy = enemyRec({ key: 'enemy_dummy', hp: 1e9, speed: 0, atk: 0 });

test('the 蓄力 skills that clear the SP on cast carry cast.spClear (skill_cast.py clears_sp)', () => {
  const want = { chess_char_4_24_a: [0, 1, 2], chess_char_4_13_a: [1], chess_char_6_14_a: [1] };
  for (const [id, idx] of Object.entries(want)) {
    for (const i of idx) {
      const s = ds.getChess(id, { skillIndex: i }).skill;
      assert.ok(s.maxCharges > 1, `${id} skill ${i}: a 蓄力 skill`);
      assert.equal(s.cast?.spClear, true, `${id} ${s.id}: cast.spClear (docs/rules/sim.md 「충전 스킬의 SP」)`);
    }
  }
  assert.equal(ds.getChess('chess_char_4_13_a', { skillIndex: 0 }).skill.cast?.spClear, false, '灵知 S1 spends one charge');
});

/** Casts of `id`'s skill `si` with `late` s before its trigger appears: [{ t, before, after, charged }]. */
function casts(id, si, late, trigger) {
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy } }, units: [{ chessId: id, row: 10, col: 4, skillIndex: si }], timeLimit: 300, hooks: ['skillStart'], captureNoisy: true, seed: 3 });
  h.step();
  const u = h.unit(id), sk = u.skill;
  const out = [];
  h.b.on('skillStart', (c) => { if (c.unit === u) out.push({ t: h.b.time, before: sk.castCharges, after: sk.charges, sp: sk.sp, charged: trigger.charged(u) }); }, { owner: u });
  h.run(late);
  trigger.start(h);
  h.run(40);
  return { out, sk };
}

test('卡涅利安 S2: a charged cast spends both charges — no free cast as it ends (billro_talent_enhance_judge ClearCharacterSp)', () => {
  const { out, sk } = casts('chess_char_4_24_a', 1, 40, { start: (h) => h.spawn('enemy_dummy', { pos: [10, 5] }), charged: (u) => !!u.mem.billroCharged });
  assert.ok(out.length >= 1, 'she cast');
  assert.deepEqual([out[0].before, out[0].after, out[0].sp, out[0].charged], [2, 0, 0, true], 'charged cast from 2 charges, bar emptied');
  // the skill lasts its 25 s; 15 s on she has had no SP since its end yet, so no second cast
  assert.equal(out.length, 1, `one cast in 40 s (${out.map((c) => c.t.toFixed(1)).join(', ')}) — not a second one on the spare charge as the skill ends`);
  assert.ok(sk.charges === 0, 'no charge left');
});

test('灵知 S2: a charged cast spends both charges — no second cast 2.2 s later (gnosis_s_2_enhance_judge ClearCharacterSp)', () => {
  const { out } = casts('chess_char_4_13_a', 1, 30, { start: (h) => h.spawn('enemy_dummy', { pos: [10, 5] }), charged: (u) => !!u.skill.castPick?.charged });
  assert.deepEqual([out[0].before, out[0].after, out[0].sp, out[0].charged], [2, 0, 0, true], 'charged cast from 2 charges, bar emptied');
  const gap = out[1].t - out[0].t;
  assert.ok(gap > 5, `the next cast waits for a refilled charge (${gap.toFixed(1)} s), not the spare one`);
  assert.equal(out[1].charged, false, 'the next one is a plain cast');
});

test('流明 S2: a cast with one charge also empties the SP toward the second (lumen_s_2_enhance_judge ClearCharacterSp)', () => {
  const ally = 'chess_char_4_24_a';
  const h = makeBattle({ defs: { enemies: { enemy_dummy: dummy } }, units: [{ chessId: 'chess_char_6_14_a', row: 10, col: 4, skillIndex: 1 }, { chessId: ally, row: 10, col: 5, skillIndex: 0 }], timeLimit: 300, hooks: ['skillStart'], captureNoisy: true, seed: 3 });
  h.step();
  const u = h.unit('chess_char_6_14_a'), sk = u.skill, a = h.unit(ally);
  /** @type {{ t: number, before: number, sp: number, full: boolean }[]} */
  const out = [];
  h.b.on('skillStart', (c) => { if (c.unit === u) out.push({ t: h.b.time, before: sk.castCharges, sp: sk.sp, full: !!sk.castPick?.full }); }, { owner: u });
  h.run(30);
  assert.ok(sk.charges === 1 && sk.sp > 10, `one charge and SP toward the second before the cast (ch ${sk.charges}, sp ${sk.sp})`);
  const t0 = h.b.time;
  while (h.b.time - t0 < 25) { if (a.hp > a.s.maxHp * 0.5) a.hp = 1; h.step(); }
  assert.ok(out.length >= 2, 'she cast twice');
  assert.deepEqual([out[0].before, out[0].sp, out[0].full], [1, 0, false], 'a plain cast, the bar emptied');
  const gap = out[1].t - out[0].t;
  assert.ok(gap > sk.spCost * 0.9, `the next cast waits a whole charge (${gap.toFixed(1)} s for ${sk.spCost} SP)`);
});
