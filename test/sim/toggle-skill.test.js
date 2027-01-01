// test/sim/toggle-skill.test.js — kind 'switch', the client's ToggleSkill (docs/rules/sim.md 「토글 스킬」): which skills are one is the
// prefab's (data `cast.toggle`), never a kit's word. On, it is no skill period: the SP fills again, nothing that asks whether a skill is
// affecting finds one, the automatic operations cast it once a deployment, another unit's TriggerSkill switches it off.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle } from '../helpers/battleHarness.js';
import { dummy, done, SLOT } from '../helpers/opKit.js';
import { pickField } from '../helpers/diyPickMatch.js';
import { makeMatch, clearPieces, give, specOf, battleOf } from '../match/harness.js';
import { unitTuple, unitInfo } from '../../server/sim/snapshot.js';
import { UF } from '../../shared/constants.js';

const json = (f) => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'));
const rows = json('tools/assets/local-skill-cast.json').skills;
const PICKS = { char_4088_hodrer: 1, char_4080_lin: 0, char_4138_narant: 0, char_4182_oblvns: 1 };
const PIECES = { chess_char_5_17_a: 1, chess_char_4_22_a: 1, chess_char_6_18_a: 0 };

/** One deployment in `b` for 90 s: the casts, the ticks with a full bar, whether anything counted a skill in use. */
function watch(b, u) {
  let casts = 0, full = 0, inUse = 0, starts = 0;
  b.on('skillToggle', (c) => { if (c.unit === u) casts++; });
  for (const h of ['skillCast', 'skillStart', 'skillEnd']) b.on(h, (c) => { if (c.unit === u) starts++; });
  const seq = u.deploySeq, t0 = b.time;
  while (!b.finished && b.time < t0 + 90 && u.alive && u.deploySeq === seq) {
    b.step();
    if (!casts || !u.alive) continue;
    if (u.skill.ready) full++;
    if (u.skill.inUse || u.skill.running) inUse++;
  }
  return { casts, full, inUse, starts };
}

test('data: every ToggleSkill prefab row reaches its skill records as cast.toggle, and nothing else does', () => {
  const seen = new Set();
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (typeof o.skillId === 'string' && o.cast) {
      const want = rows[o.prefabId ?? o.skillId]?.toggle;
      assert.equal(o.cast.toggle, want, `${o.skillId}: cast.toggle (tools/build-data.mjs skillCast; docs/rules/sim.md 「토글 스킬」)`);
      if (want) seen.add(o.skillId);
    }
    for (const v of Object.values(o)) walk(v);
  };
  for (const f of ['data/chess.json', 'data/backups.json', 'data/seasons/act3autochess/chess.json', 'data/seasons/act3autochess/backups.json']) walk(json(f));
  for (const id of ['skchr_f12yin_2', 'skchr_svrash_2', 'skchr_whitw2_1', 'skchr_hodrer_2', 'skchr_lin_1', 'skchr_narant_1', 'skchr_oblvns_2']) assert.ok(seen.has(id), id);
  assert.equal(rows.skchr_nothin_2.toggle, 2, '乌有 S2: an AdvancedToggleSkill');
});

test('a 自选 pick on m04 through the real match path: one cast a deployment, the bar full again, no skill in use', () => {
  for (const [charId, skillIndex] of Object.entries(PICKS)) {
    const { m, ps } = pickField({ charId, skillIndex, uniEquipId: null }, { dir: 'LEFT', round: 3 });
    const b = battleOf(m, specOf(m, ps));
    b.start();
    const u = b.allyUnits.find((x) => x.kind === 'op');
    assert.deepEqual([u.def.charId, u.skill.kind], [charId, 'switch']);
    const r = watch(b, u);
    assert.deepEqual([r.casts, r.inUse, r.starts], [1, 0, 0], charId);
    assert.ok(r.full > 30, `${charId}: full for ${r.full} ticks`);
    assert.equal(b.errors.length, 0, b.errors[0]?.error?.message);
    m.dispose?.();
  }
});

test('山 (S2 is his piece\'s skill) on a player\'s and on an AI teammate\'s field: the same', () => {
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }, { seat: 1, playerId: 'p_1', name: 'B1', isBot: true, connected: true }];
  const h = makeMatch({ mode: 'team', difficulty: 'NORMAL', seats, seed: 11 }).start();
  h.toPrep(3);
  h.setStage('act2autochess_m04');
  for (const id of ['p_0', 'p_1']) {
    const ps = h.ps(id);
    assert.equal(!!ps.isBot, id === 'p_1');
    clearPieces(ps);
    give(h.m, ps, 'chess_char_5_17_a', 'board', [9, 7]).dir = 'LEFT';
    const b = battleOf(h.m, specOf(h.m, ps));
    b.start();
    const u = b.allyUnits.find((x) => x.kind === 'op');
    assert.deepEqual([u.skill.id, u.skill.kind], ['skchr_f12yin_2', 'switch'], id);
    b.addBuff(u, { key: 'test:sturdy', flags: { undying: true }, persist: true });   // (alone on m04 he would fall before his SP is full)
    const r = watch(b, u);
    assert.deepEqual([r.casts, r.inUse, r.starts], [1, 0, 0], id);
    assert.ok(r.full > 30, `${id}: full for ${r.full} ticks`);
    assert.equal(b.errors.length, 0, b.errors[0]?.error?.message);
  }
  h.m.dispose?.();
});

const field = (unit) => {
  const h = makeBattle({ seed: 5, timeLimit: 600, autoFinish: false, captureNoisy: true, defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
    flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, row: 10, col: 5, ...unit }] });
  h.step();
  h.spawn('enemy_dummy', { pos: [10, 5] });
  const u = h.unit(1);
  return { h, u, tuple: () => unitTuple(u, h.b.time) };
};
const ALL = [
  ...Object.entries(PIECES).map(([chessId, skillIndex]) => ({ chessId, skillIndex })),
  ...Object.entries(PICKS).filter(([c]) => c !== 'char_4182_oblvns').map(([charId, skillIndex]) => ({ diy: { slot: SLOT[6], charId, skillIndex } })),
];

test('on: its mods hold, the snapshot\'s SP is the charge (UF.SKILL on, the view told it is a toggle); a redeployment starts switched off', () => {
  for (const unit of ALL) {
    const { h, u, tuple } = field(unit);
    const id = u.skill.id;
    assert.equal(u.skill.kind, 'switch', id);
    assert.equal(unitInfo(u).skillToggle, 1, `${id}: the HUD keeps the SP bar`);
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => u.skill.toggled, 10), `${id}: cast`);
    assert.ok(u.skill.active && u.skill.modsOn, id);
    h.run(2);
    const [, , , , , sp, max, flags] = tuple();
    assert.ok(sp > 0 && sp < max && flags & UF.SKILL, `${id}: SP ${sp} / ${max} while on`);
    h.run(40);
    assert.deepEqual([u.skill.activations, u.skill.ready, tuple()[5]], [1, true, max], `${id}: full, not cast again`);
    h.b.retreat(u, { reason: 'retreat' });
    h.run(1);
    assert.ok(h.b.redeploy(u), id);
    assert.deepEqual([u.skill.toggled, u.skill.active], [false, false], `${id}: a new character`);
    done(h);
  }
});

test('another unit\'s TriggerSkill (冻河 S2) switches it off for its SP; the automatic operations switch it on again', () => {
  for (const unit of ALL) {
    const { h, u } = field(unit);
    const id = u.skill.id, atk = u.s.atk;
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => u.skill.toggled, 10), id);
    assert.ok(h.runUntil(() => u.skill.ready, 40), `${id}: full again`);
    const ends = h.hooksOf('skillEnd').length;
    assert.ok(u.skill.activate('tocka'), id);
    assert.ok(h.runUntil(() => !u.skill.toggled, 3), `${id}: off once its end clip has played`);
    assert.equal(u.skill.active, false, id);
    assert.ok(u.skill.sp < u.skill.spCost / 2, `${id}: paid`);
    assert.equal(h.hooksOf('skillEnd').length, ends, `${id}: no ON_SKILL_FINISH`);
    if (id === 'skchr_lin_1' || id === 'skchr_f12yin_2') assert.ok(u.s.atk <= atk + 1e-6, `${id}: its mods are gone`);
    assert.ok(h.runUntil(() => u.skill.toggled, 40), `${id}: on again`);
    done(h);
  }
});

test('冻河\'s S2 effect on 山 does so by itself', () => {
  const h = makeBattle({ seed: 5, timeLimit: 600, autoFinish: false, captureNoisy: true, defs: { enemies: { enemy_dummy: dummy('enemy_dummy') } },
    flags: { dpPerSec: 0, dpMax: 999 },
    units: [{ uid: 1, diy: { slot: SLOT[6], charId: 'char_4244_tocka', skillIndex: 1 }, row: 10, col: 4 }, { uid: 2, chessId: 'chess_char_5_17_a', skillIndex: 1, row: 10, col: 5 }] });
  h.step();
  h.spawn('enemy_dummy', { pos: [10, 5] });
  h.run(90);
  const on = h.hooksOf('skillToggle').filter((c) => c.unit === h.unit(2)).map((c) => c.on);
  assert.ok(on.length >= 3 && on.every((v, i) => v === (i % 2 === 0)), `on / off in turn: ${on}`);
  done(h);
});

test('an AdvancedToggleSkill (乌有 S2, cast.toggle 2) is affecting while on: no SP as it comes on, held meanwhile, paid as it goes off', () => {
  const { h, u } = field({ chessId: 'chess_char_5_17_a', skillIndex: 1 });
  u.skill.cast = { ...u.skill.cast, toggle: 2 };
  u.skill.gainSp(999);
  assert.ok(h.runUntil(() => u.skill.toggled, 10));
  assert.deepEqual([u.skill.inUse, u.skill.ready, u.skill.sp], [true, true, u.skill.spCost]);
  h.run(20);
  assert.equal(u.skill.activations, 1);
  assert.ok(u.skill.activate('tocka'));
  assert.deepEqual([u.skill.toggled, u.skill.inUse, u.skill.sp], [false, false, 0]);
  done(h);
});
