// test/sim/blaze2-downed-skill.test.js — maintainer report 2026-10-19 「이격 블레이즈 재능은 쓰러지더라도 일정 시간 이후
// 부활할 수 있는 대신, 해당 시간 동안은 공격할 수 없어. 근데 S3가 발동되는 버그」. 烛煌 (chess_char_5_03_a) T2 绝处重燃
// "倒地期间不能攻击": her MANUAL S3 is cast by the automatic operations (Skill.autoTrigger), outside the attack loop the
// downed buff's disarm holds — so it fired while she was down. The downed state now holds every skill cast too.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { REVIVE_END } from '../../server/sim/content/kits/ops/op-blaze2.js';
import { hasGeneratedData } from '../../server/sim/simdata.js';

const skip = !hasGeneratedData();
const B = 'chess_char_5_03_a';
const dummy = () => enemyRec({ key: 'enemy_dummy', hp: 1e9, atk: 0, speed: 0 });

for (const skillIndex of [0, 1, 2]) {
  test(`烛煌 S${skillIndex + 1}: no skill cast and no attack while downed; casts again after the revive`, { skip }, () => {
    const h = makeBattle({
      seed: 3, timeLimit: 300, autoFinish: false,
      defs: { enemies: { enemy_dummy: dummy() } },
      units: [{ chessId: B, row: 9, col: 5, dir: 'RIGHT', skillIndex }],
      enemies: [{ key: 'enemy_dummy', pos: [9, 7] }],
    });
    h.step();
    const u = h.unit(B);
    const casts = [], attacks = [];
    h.b.on('skillStart', (c) => { if (c.unit === u) casts.push({ t: h.b.time, downed: !!u.mem.downed }); }, { priority: -2000 });
    h.b.on('attack', (c) => { if (c.attacker === u) attacks.push({ t: h.b.time, downed: !!u.mem.downed }); }, { priority: -2000 });
    h.b.dealDamage(null, u, { amount: 1e9, type: 'true' });
    assert.ok(u.alive && u.mem.downed && u.form === 'downed', 'downed instead of dying');
    // she stays down while regenerating 3 %/s: fill her SP the whole time — every tick she would cast if she could
    h.runUntil(() => { u.skill.sp = u.skill.spCost; u.skill.charges = Math.max(u.skill.charges, 1); return !u.mem.downed; }, 120);
    assert.ok(!u.mem.downed && u.alive, 'revived');
    assert.deepEqual(casts.filter((c) => c.downed), [], 'no skill cast while downed');
    assert.deepEqual(attacks.filter((a) => a.downed), [], 'no attack while downed');
    assert.ok(!u.s.flags.silence && !u.s.flags.disarm, 'the revive lifts both');
    h.runUntil(() => casts.length > 0, 30);
    assert.ok(casts.length > 0, 'casts again once up');
  });
}

// blaze2_switchbegin / blaze2[to_default_state] (docs/rules/sim.md 「블레이즈 디 이그나이팅 스파크 재능 2의 쓰러짐과 일어남」)
test('烛煌 绝处重燃: the fall ends her timed buffs and statuses, keeps her SP, refuses 晕眩 / 冻结 / 沉睡; she rises over her Revive_End clip', { skip }, () => {
  const h = makeBattle({
    seed: 3, timeLimit: 300, autoFinish: false,
    defs: { enemies: { enemy_dummy: dummy() } },
    units: [{ chessId: B, row: 9, col: 5, dir: 'RIGHT', skillIndex: 2 }],
    enemies: [{ key: 'enemy_dummy', pos: [9, 6] }],
  });
  h.step();
  const u = h.unit(B), [e] = h.b.enemies;
  const rejoins = [];
  h.b.on('rejoin', (c) => { if (c.unit === u) rejoins.push(h.b.time); });
  u.skill.sp = 3;
  h.b.addBuff(u, { key: 'test:timed', duration: 100, mods: { atkPct: 1 } });
  h.b.addBuff(u, { key: 'test:lasting', mods: { atkPct: 1 } });
  h.b.addBuff(u, { key: 'bond:test', duration: 100 });
  h.b.applyStatus(u, 'cold', { duration: 100 });
  const t0 = h.b.time;
  h.b.dealDamage(null, u, { amount: 1e9, type: 'true' });
  assert.ok(u.mem.downed && u.hasBuff('test:timed'), 'nothing is cleared inside the hit itself');
  h.run(0.1);
  assert.ok(!u.hasBuff('test:timed') && !u.hasBuff('cold'), 'the timed buff and the status end');
  assert.ok(u.hasBuff('test:lasting') && u.hasBuff('bond:test') && u.hasBuff('blaze2:downed'), 'lasting and global buffs stay');
  assert.ok(u.skill.sp >= 3, 'no ClearCharacterSp on blaze2_switchbegin');
  for (const s of ['stun', 'freeze', 'sleep']) { h.b.applyStatus(u, s, { duration: 5 }); assert.ok(!u.hasBuff(s), `${s} refused while down`); }
  h.run(0.5);
  assert.equal(rejoins.length, 2, 'the global buffs anew at the fall and as [inv] runs out');
  assert.ok(rejoins[0] - t0 < 0.07 && Math.abs(rejoins[1] - rejoins[0] - 0.3) < 0.07, `got ${rejoins.map((x) => x - t0)}`);
  assert.ok(!u.s.flags.invulnerable && u.s.shield > 0, 'the 0.3 s are over, the barrier holds');
  u.hp = u.s.maxHp;
  h.runUntil(() => e.s.flags.stun, 1);
  const up = h.b.time;
  h.run(REVIVE_END - 0.1);
  assert.ok(u.mem.downed && u.s.flags.invulnerable && u.s.flags.disarm && u.s.flags.silence, 'rising: 无敌, no attack, no cast');
  h.runUntil(() => !u.mem.downed, 1);
  assert.ok(Math.abs(h.b.time - up - REVIVE_END) < 0.07, `up after the clip, got ${h.b.time - up}`);
  assert.ok(!u.hasBuff('blaze2:downed') && !u.s.flags.invulnerable && !u.s.flags.disarm);
  assert.equal(rejoins.length, 3, 'the global buffs anew as she is up');
});

test('烛煌 REVIVE_END is the length of her Revive_End clip', { skip }, () => {
  const { chars } = JSON.parse(readFileSync(new URL('../../data/assets.json', import.meta.url), 'utf8'));
  assert.equal(chars.char_1040_blaze2.spine.front.animations.Revive_End, REVIVE_END, 'op-blaze2.js REVIVE_END');
});

test('real match path: 烛煌 falls, rises over the clip and fights on', { skip }, async () => {
  const { makeMatch, give, legalTileFor } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
  h.toPrep(4);
  const m = h.m, ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  give(m, ps, B, 'board', legalTileFor(m, ps, B));
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'bz', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  b.start();
  m.dispose?.();
  const u = b.allyUnits.find((x) => x.def?.charId === 'char_1040_blaze2');
  b.step();
  b.addBuff(u, { key: 'test:timed', duration: 500 });
  b.dealDamage(null, u, { amount: 1e9, type: 'true' });
  assert.ok(u.alive && u.mem.downed);
  for (let i = 0; i < 15; i++) b.step();
  assert.ok(!u.hasBuff('test:timed'), 'cleared at the fall');
  u.hp = u.s.maxHp;
  for (let i = 0; i < Math.ceil((REVIVE_END + 0.2) * 30); i++) b.step();
  assert.ok(u.alive && !u.mem.downed && !u.s.flags.disarm && !u.s.flags.invulnerable && u.form == null, 'up again');
});
