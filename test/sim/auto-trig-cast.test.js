// An AUTO CastSkill is cast by its prefab's own trigger (docs/rules/sim.md 「스킬 프리팹의 대상 트리거」 자동 스킬): the client's
// `CastSkill.OnTick` asks every tick whether the skill is available and its `_trigger` finds a target — no attack is waited
// for. The kit says so with `trigCast` (server/sim/skills.js _trigCast).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { EXTRA_SHOT } from '../../server/sim/content/kits/ops/op-excu2.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'));
const FILES = ['data/chess.json', 'data/backups.json', 'data/seasons/act3autochess/chess.json', 'data/seasons/act3autochess/backups.json'];

/** The chess (and skill index) that fields each skill cast by its trigger. */
const CAST = {
  skchr_mudrok_2: ['chess_char_4_18_a', 1], skchr_excu2_1: ['chess_char_5_01_a', 0],
  skchr_blaze2_1: ['chess_char_5_03_a', 0], skchr_ulpia_1: ['chess_char_5_05_a', 0],
};
/** AUTO skills with a trigger that are cast another way, each with its reason. */
const OTHER = {
  skchr_tippi_2: 'NeverTrigger: the hit she takes casts it (tippi_s_2[trigger] TriggerAutoSkill)',
  skchr_oxi_2: 'NeverTrigger: its kit casts it [not checked yet]',
  skchr_demkni_2: 'still cast before an attack [not checked yet]',
  skchr_cello_1: 'still cast before an attack [not checked yet]',
  skchr_tocka_1: 'still cast before an attack [not checked yet]',
  skchr_tocka_2: 'still cast before an attack [not checked yet]',
  skchr_oxi_1: 'still cast before an attack [not checked yet]',
};

const dummy = (key, over = {}) => enemyRec({ key, hp: 1e9, atk: 0, speed: 0, blockCnt: 0, ...over });
/** `sid`'s operator at [10, 4] facing right, `enemies` as [key, row, col]. */
function field(sid, enemies = []) {
  const [chessId, skillIndex] = CAST[sid];
  const h = makeBattle({
    seed: 1, timeLimit: 60, autoFinish: false, hooks: ['damaged', 'heal', 'attack', 'skillStart'], captureNoisy: true,
    defs: { enemies: { foe: dummy('foe'), flyer: dummy('flyer', { motion: 'FLY' }) } },
    units: [{ chessId, skillIndex, row: 10, col: 4 }],
    enemies: enemies.map(([key, r, c]) => ({ key, route: { motion: key === 'flyer' ? 'FLY' : 'WALK', start: [r, c], end: [r, c], checkpoints: [] } })),
  });
  h.step();
  const u = h.unit(chessId);
  assert.equal(u.skill.id, sid);
  return { h, u };
}
const fill = (u) => u.skill.gainSp(1000, 'test', false, { ignoreLock: true });

test('every AUTO skill whose prefab has a trigger is cast by it, or listed with the way it is cast', () => {
  const ids = new Set();
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (typeof o.skillId === 'string' && o.skillId.startsWith('skchr_') && o.skillType === 'AUTO' && o.cast?.trig && o.cast.mode !== 'replace') ids.add(o.skillId);
    for (const k in o) walk(o[k]);
  };
  for (const f of FILES) walk(read(f));
  assert.deepEqual([...ids].sort(), [...Object.keys(CAST), ...Object.keys(OTHER)].sort(),
    'a new AUTO CastSkill with a trigger: give its kit skill `trigCast` (docs/rules/sim.md 「스킬 프리팹의 대상 트리거」 자동 스킬) and a row in CAST');
  for (const sid of Object.keys(CAST)) assert.equal(field(sid).u.skill.spec.trigCast, true, `${sid}: the kit's trigCast`);
});

test('泥岩 S2: a ground enemy of its 3×3 casts it, in her attack range or not; heal at the clip\'s OnAttack frame, the hits one frame later, no attack meanwhile', () => {
  for (const enemies of [[], [['flyer', 11, 5]]]) {
    const { h, u } = field('skchr_mudrok_2', enemies);
    fill(u);
    h.run(1);
    assert.equal(u.skill.activations, 0, 'no ground enemy around: it waits');
  }
  const { h, u } = field('skchr_mudrok_2', [['foe', 11, 5], ['foe', 9, 3], ['foe', 10, 7]]);
  u.hp = u.s.maxHp / 2;
  fill(u);
  const t0 = h.b.time;
  assert.ok(h.runUntil(() => u.skill.activations > 0, 0.2), 'cast with nothing to attack');
  assert.ok(h.b.time - t0 <= 3 / 30 + 1e-9);
  const cast = u.skill.lastStart, t = u.skill.castTiming();
  assert.ok(Math.abs(u.skillStateUntil - cast - t.action) < 1e-9, 'the Skill state lasts the clip');
  h.run(t.action);
  const heal = h.hooksOf('heal').filter((c) => c.source === u && c.t > cast);
  const hits = h.hooksOf('damaged').filter((c) => c.source === u && c.dmg.isSkill);
  assert.equal(heal.length, 1);
  assert.deepEqual(hits.map((c) => [c.target.y, c.target.x]).sort(), [[11, 5], [9, 3]].sort(), 'the two around her, not the one 3 tiles ahead');
  assert.ok(Math.abs(heal[0].t - cast - t.strike) <= 1 / 30 + 1e-9, `the heal at the strike: ${heal[0].t - cast} ≈ ${t.strike}`);
  for (const c of hits) assert.ok(Math.abs(c.t - heal[0].t - 1 / 30) < 1e-6, 'RollAttack\'s spell: one frame after');
  assert.equal(h.hooksOf('attack').filter((c) => c.attacker === u && c.t <= u.skill.lastStart + t.action - 1e-9).length, 0);
  checkInvariants(h.b);
});

test('圣约送葬人 S1 and 烛煌 S1: their triggers hold himself / an ally of her range — cast as the SP is full, with no enemy on the field', () => {
  for (const sid of ['skchr_excu2_1', 'skchr_blaze2_1']) {
    const { h, u } = field(sid);
    h.run(0.5);
    assert.equal(u.skill.activations, 0, `${sid}: no SP yet`);
    fill(u);
    assert.ok(h.runUntil(() => u.skill.activations > 0, 0.2), `${sid} cast`);
    if (sid === 'skchr_blaze2_1') {
      h.run(u.skill.castTiming().strike + 0.1);
      assert.ok(u.findBuff(`blaze2:aid:${u.id}`), 'alone: the fire is hers');
    }
    checkInvariants(h.b);
  }
});

test('乌尔比安 S1: an enemy of the skill range beyond his attack range casts it', () => {
  const { h, u } = field('skchr_ulpia_1', [['foe', 10, 7]]);
  assert.equal(h.b.enemiesInKeys(u.rangeKeys, u, u.profile).length, 0, 'nothing to attack');
  fill(u);
  assert.ok(h.runUntil(() => u.skill.activations > 0, 0.2));
  assert.ok(h.runUntil(() => h.hooksOf('damaged').some((c) => c.source === u && c.dmg.isSkill), 4), 'the anchor catches it');
  checkInvariants(h.b);
});

test('圣约送葬人 受选之人: the second shot at its clip\'s second OnAttack frame; his skill waits for it (`excu2_in_multi_attack`)', () => {
  const { h, u } = field('skchr_excu2_1', [['foe', 10, 5]]);
  h.b.rng.chance = () => true;
  const shots = () => h.hooksOf('attack').filter((c) => c.attacker === u);
  assert.ok(h.runUntil(() => shots().length === 1, 4));
  assert.ok(u.findBuff('excu2_in_multi_attack'));
  fill(u);
  const a = u.skill.activations;
  assert.ok(h.runUntil(() => shots().length === 2, 1));
  assert.equal(u.skill.activations, a, 'not cast between the two shots');
  assert.ok(Math.abs(shots()[1].t - shots()[0].t - EXTRA_SHOT.base.gap) <= 1 / 30 + 1e-9);
  assert.ok(h.runUntil(() => u.skill.activations > a, 0.2), 'cast after them');
  const s = read('data/assets.json').chars.char_1032_excu2.spine.front;
  for (const r of Object.values(EXTRA_SHOT)) {
    assert.equal(s.animations[r.clip], r.dur, r.clip);
    assert.ok(Math.abs(s.hits[r.clip][1] - s.hits[r.clip][0] - r.gap) < 1e-6, `${r.clip}: its two OnAttack frames`);
  }
});

test('the real match path: 泥岩 S2 in a round is cast by its trigger, not by her attack', async () => {
  const { makeMatch } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 11 }).start();
  mh.toPrep(3);
  mh.setStage('act2autochess_m04');
  const m = mh.m, ps = mh.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const w = ps.acquireChess('chess_char_4_18_a', { source: 'buy' });
  assert.ok(w);
  assert.ok(m.handle('p_0', { t: 'g.move', uid: w.uid, to: { area: 'board', row: 10, col: 7 }, dir: 'LEFT' }).ok, 'on the board');
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(buildBattleSpec({ ...m._normalOpts(ps), battleId: 'at', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent }))), m.ds);
  b.start();
  const u = b.allyUnits.find((x) => x.kind === 'op');
  assert.equal(u.skill.id, 'skchr_mudrok_2');
  assert.equal(u.skill.spec.trigCast, true);
  u.skill.gainSp(1000, 'test');
  let near = null;
  while (!b.finished && b.time < 60 && u.skill.activations === 0) {
    b.step();
    if (near == null && u.skill._trigFound()) near = b.time;
  }
  assert.ok(u.skill.activations > 0 && near != null, 'cast in the round');
  assert.ok(Math.abs(u.skill.lastStart - near) <= 3 / 30 + 1e-9, `within a search period of the first ground enemy around her: ${near} → ${u.skill.lastStart}`);
  assert.equal(b.errors.length, 0, b.errors[0]?.error?.message);
  m.dispose?.();
});
