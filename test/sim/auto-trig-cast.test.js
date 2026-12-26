// An AUTO CastSkill is cast by its prefab's own trigger (docs/rules/sim.md 「스킬 프리팹의 대상 트리거」 자동 스킬): the client's
// `CastSkill.OnTick` asks every tick whether the skill is available and its `_trigger` finds a target (none: at once) — no
// attack is waited for (server/sim/skills.js autoCast, from the data).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { seasonPickList } from '../helpers/seasonPicks.js';
import { EXTRA_SHOT } from '../../server/sim/content/kits/ops/op-excu2.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'));

/** The chess (and skill index) of the skills the cases below field; 塔露拉 is a 自选 pick. */
const CAST = {
  skchr_mudrok_2: ['chess_char_4_18_a', 1], skchr_excu2_1: ['chess_char_5_01_a', 0],
  skchr_blaze2_1: ['chess_char_5_03_a', 0], skchr_ulpia_1: ['chess_char_5_05_a', 0],
  skchr_cello_1: ['chess_char_6_09_a', 0], skchr_oxi_1: ['char_4247_oxi', 0],
};
/** AUTO CastSkills not cast on their tick, each with what casts it. */
const OTHER = {
  skchr_tippi_2: 'NeverTrigger: the hit she takes casts it (tippi_s_2[trigger] TriggerAutoSkill)',
  skchr_oxi_2: 'NeverTrigger: the hit she takes casts it (oxi_s_2_guard_manager)',
};
/** Units that field a skill, by skill id: a chess's own skills, its stand-in's, a 自选 pick's. */
function fielded() {
  const out = new Map();
  const add = (s, i, season, unit) => {
    if (s?.skillType === 'AUTO' && s.cast && s.cast.mode !== 'replace' && !out.has(s.skillId)) out.set(s.skillId, { skill: s, season, unit: unit(i) });
  };
  for (const [season, dir] of [[undefined, 'data'], ['act3autochess', 'data/seasons/act3autochess']]) {
    const chess = read(`${dir}/chess.json`), units = read(`${dir}/backups.json`).units;
    for (const [chessId, c] of Object.entries(chess)) {
      if (!chessId.endsWith('_a')) continue;
      (c.skills ?? []).forEach((s, i) => add(s, i, season, (skillIndex) => ({ chessId, skillIndex })));
      const b = c.backup && units[c.backup.charId];
      for (const f of b ? [b, ...Object.values(b.forms ?? {})] : []) (f.skills ?? []).forEach((s, i) => add(s, i, season, (skillIndex) => ({ chessId, standIn: { skillIndex, moduleId: 'none' } })));
    }
  }
  for (const { charId, season } of seasonPickList()) {
    const u = read('data/backups.json').units[charId];
    for (const f of u ? [u, ...Object.values(u.forms ?? {})] : []) (f.skills ?? []).forEach((s, i) => add(s, i, season, (skillIndex) => ({ diy: { slot: 6, charId, skillIndex, uniEquipId: null } })));
  }
  return out;
}

const dummy = (key, over = {}) => enemyRec({ key, hp: 1e9, atk: 0, speed: 0, blockCnt: 0, ...over });
/** `sid`'s operator at [10, 4] facing right, `enemies` as [key, row, col]. */
function field(sid, enemies = []) {
  const [chessId, skillIndex] = CAST[sid];
  const h = makeBattle({
    seed: 1, timeLimit: 60, autoFinish: false, hooks: ['damaged', 'heal', 'attack', 'skillStart'], captureNoisy: true,
    defs: { enemies: { foe: dummy('foe'), flyer: dummy('flyer', { motion: 'FLY' }) } },
    units: [{ uid: 1, ...(chessId.startsWith('char_') ? { diy: { slot: 6, charId: chessId, skillIndex, uniEquipId: null } } : { chessId, skillIndex }), row: 10, col: 4 }],
    enemies: enemies.map(([key, r, c]) => ({ key, route: { motion: key === 'flyer' ? 'FLY' : 'WALK', start: [r, c], end: [r, c], checkpoints: [] } })),
  });
  h.step();
  const u = h.unit(1);
  assert.equal(u.skill.id, sid);
  return { h, u };
}
const fill = (u) => u.skill.gainSp(1000, 'test', false, { ignoreLock: true });

test('every AUTO CastSkill of an operator is cast on its tick: at once with no trigger, by its trigger else, or listed with what casts it', () => {
  const all = fielded();
  assert.ok(all.size >= 45, `only ${all.size} skills`);
  let free = 0;
  for (const [sid, { skill, season, unit }] of all) {
    const h = makeBattle({ season, seed: 1, timeLimit: 60, autoFinish: false, units: [{ uid: 1, ...unit, row: 10, col: 5 }], enemies: [] });
    h.step();
    const u = h.unit(1);
    assert.equal(u.skill.id, sid);
    assert.equal(u.skill.autoCast, !OTHER[sid], `${sid}: an AUTO CastSkill is cast on its own tick (docs/rules/sim.md 「스킬 프리팹의 대상 트리거」 자동 스킬) — `
      + 'a kit whose NeverTrigger skill something else casts says `trigger: \'NEVER\'` and has a row in OTHER');
    if (OTHER[sid]) { assert.equal(skill.cast.trig?.sel, 'never', sid); continue; }
    if (skill.cast.trig) continue;
    free++;
    fill(u);
    assert.ok(h.runUntil(() => u.skill.activations > 0, 0.1), `${sid}: no trigger — cast as its SP is full, with no enemy on the field`);
    assert.equal(h.b.errors.length, 0, h.b.errors[0]?.error?.message);
  }
  assert.ok(free >= 35, `only ${free} skills with no trigger ran`);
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

test('塑心 S1: an enemy of her range in no element burst casts it; the target picked as it starts is hit from the OnAttack frame, one gone by then gives the SP back', () => {
  const { h, u } = field('skchr_cello_1', [['foe', 10, 5], ['foe', 10, 6]]);
  const [a, b] = h.enemies();
  for (const e of [a, b]) h.b.addBuff(e, { key: 'burnBurst', duration: 5, flags: { burstLock: true } });
  fill(u);
  h.run(1);
  assert.equal(u.skill.activations, 0, 'both in a burst: it waits');
  h.b.removeBuff(b, 'burnBurst');
  assert.ok(h.runUntil(() => u.skill.activations === 1, 0.2));
  assert.ok(u.skill.castPick === b, 'the one in no burst');
  const t0 = u.skill.lastStart, t = u.skill.castTiming(), hits = () => h.hooksOf('damaged').filter((c) => c.source === u && c.dmg.isSkill && c.dmg.type === 'arts');
  assert.ok(h.runUntil(() => hits().length > 0, 3));
  assert.ok(hits()[0].target === b && hits()[0].t - t0 >= t.strike - 1e-6);
  assert.ok(h.runUntil(() => u.skill.activations === 2, 3), 'the second charge');
  assert.ok(Math.abs(u.skill.lastStart - t0 - t.action) <= 4 / 30, 'as the first cast\'s action ends');
  const sp = u.skill.spTotal;
  b.hp = 0; b.alive = false;
  h.run(t.strike + 0.1);
  assert.ok(u.skill.spTotal >= sp + u.skill.spCost - 1e-6, '`_recoverSpIfNoTarget`');
});

test('塔露拉 S1: an enemy she blocks or of 1-1 casts it; every ground enemy on that tile at the OnAttack frame is hit and feared', () => {
  const { h, u } = field('skchr_oxi_1', [['foe', 10, 5], ['foe', 10, 5], ['foe', 10, 6]]);
  fill(u);
  assert.ok(h.runUntil(() => u.skill.activations > 0, 0.2));
  const t0 = u.skill.lastStart, t = u.skill.castTiming();
  h.run(t.strike + 0.1);
  const hits = h.hooksOf('damaged').filter((c) => c.source === u && c.dmg.isSkill && c.dmg.type === 'arts');
  assert.deepEqual(hits.map((c) => c.target.x), [5, 5], 'the two on the tile, once each');
  assert.ok(Math.abs(hits[0].t - t0 - t.strike - 1 / 30) < 1e-4, 'the frame after the event');
  assert.ok(hits.every((c) => c.target.s.flags.fear), 'feared');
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
  assert.equal(u.skill.autoCast, true);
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
