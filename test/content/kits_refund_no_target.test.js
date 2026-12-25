// test/content/kits_refund_no_target.test.js — a skill whose prefab has CastSkill `_recoverSpIfNoTarget` gives its cost back
// when its ability ends for want of a target before its first spell, as a forced SP modifier: the cast still running does
// not hold it (docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 SP 지급). 承曦格雷伊 S2: test/content/op_greyy2.test.js.
// A skill without that flag ends there all the same, its cost spent (「타격 때 대상 없음」); 褐果 S1: test/content/op_chnut.test.js.
// Run: node --test test/content/kits_refund_no_target.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { summonTiles } from '../../server/sim/content/kits/shared/tier1.js';

const WHY = 'the cost is back at the strike (CastSkill `_recoverSpIfNoTarget`, a forced refund — docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 SP 지급)';
const dummy = enemyRec({ key: 'dummy', hp: 1e8, speed: 0, def: 0, atk: 0 });
const battle = (units) => {
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 }, hooks: ['damaged'], units });
  h.step();
  return h;
};
const fill = (u) => u.skill.gainSp(u.skill.spCost * u.skill.maxCharges, 'init');
const CHESS = JSON.parse(fs.readFileSync(new URL('../../data/chess.json', import.meta.url), 'utf8'));
/** The piece whose skill is `sid`, with it picked. */
const unitWith = (sid) => {
  for (const c of Object.values(CHESS)) for (const [skillIndex, k] of (c.skills ?? []).entries()) if ((k.skillId ?? k.id) === sid) return { chessId: c.chessId, skillIndex };
  throw new Error(`no piece with ${sid}`);
};
const held = (u) => [u.skill.charges, u.skill.sp];
/** the time of the cast's strike and a step more, short of what the natural recovery could give back */
const toStrike = (h, u) => h.run(u.skill.cast.hit + 0.1);

test('异客 S3 and 乌尔比安 S1: the target down before the strike, nothing leaves and the cost comes back', () => {
  for (const [chessId, skillIndex, sid] of [['chess_char_6_05_a', 2, 'skchr_pasngr_3'], ['chess_char_5_05_b', 0, 'skchr_ulpia_1']]) {
    const h = battle([{ uid: 1, chessId, row: 10, col: 5, skillIndex }]);
    const u = h.unit(1), e = h.spawn('dummy', { pos: [10, 7] });
    h.step();
    assert.equal(u.skill.id, sid);
    fill(u);
    const full = held(u);
    assert.ok(u.skill.activate('test'), `${sid}: cast`);
    assert.notDeepEqual(held(u), full, `${sid}: the cast spends`);
    assert.ok(u.skill.cast.hit > 0 && u.skill.cast.hit + 0.1 < u.skill.spCost, `${sid}: a strike sooner than the recovery`);
    e.alive = false;
    const until = u.skillStateUntil;
    toStrike(h, u);
    assert.deepEqual(held(u), full, `${sid}: ${WHY}`);
    // the ability ended there (TARGET_DEAD before its first spell): its cooldown is back and the Skill state is over — 乌尔比安's
    // too, whose cast would have waited for its anchors (docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 「타격 때 대상 없음」)
    assert.ok(until > h.b.time + 0.2, `${sid}: its action would have lasted longer`);
    assert.ok(u.skillStateUntil <= h.b.time && u.skill.nextCastAt <= h.b.time && !u.linkCast, `${sid}: the Skill state and the ability's cooldown end at the strike (SkillRuntime.strikeNoTarget)`);
    h.run(3);
    assert.equal(h.hooksOf('damaged').filter((c) => c.source === u).length, 0, `${sid}: nothing hit`);
    checkInvariants(h.b);
  }
});

test('冻河 S1 and S2: nobody left to take the effect at the strike, the cost comes back', () => {
  for (const [skillIndex, sid] of [[0, 'skchr_tocka_1'], [1, 'skchr_tocka_2']]) {
    const h = battle([{ uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId: 'char_4244_tocka', skillIndex }, row: 10, col: 5 }]);
    const u = h.unit(1);
    assert.equal(u.skill.id, sid);
    // alone, the first cast lands on herself; holding that effect she is no target of the next
    fill(u);
    assert.ok(u.skill.activate('test'), `${sid}: the first cast`);
    h.run(u.skill.cast.dur + 0.5);
    fill(u);
    const full = held(u);
    assert.ok(u.skill.activate('test'), `${sid}: the second cast`);
    assert.notDeepEqual(held(u), full, `${sid}: the cast spends`);
    assert.ok(u.skill.cast.hit + 0.1 < u.skill.spCost, `${sid}: a strike sooner than the recovery`);
    toStrike(h, u);
    assert.deepEqual(held(u), full, `${sid}: ${WHY}`);
    checkInvariants(h.b);
  }
});

test('a skill ability without `_recoverSpIfNoTarget` and without `_allowNoTarget`: no target at its strike, it ends there with its Skill state — nothing leaves, the cost stays spent', () => {
  const MSG = 'docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 「타격 때 대상 없음」 (the kit\'s onStrike asks SkillRuntime.strikeNoTarget)';
  const W = { slot: 'chess_char_5_diy1_a', charId: 'char_113_cqbw' };
  // 空弦 S2 takes its enemy at the strike (`_selectTargetTiming` 1); W S1 (a cast that would wait for its grenade: a `bare`
  // link) and S3 took theirs as the cast started; 烛煌 S1 took an ally
  for (const [unit, sid, sel] of [[{ chessId: 'chess_char_3_21_a', skillIndex: 1 }, 'skchr_archet_2', 1], [{ diy: { ...W, skillIndex: 0 } }, 'skchr_cqbw_1', 0],
    [{ diy: { ...W, skillIndex: 2 } }, 'skchr_cqbw_3', 0], [{ chessId: 'chess_char_5_03_a', skillIndex: 0 }, 'skchr_blaze2_1', 0]]) {
    const ally = sid === 'skchr_blaze2_1';
    const h = battle([{ uid: 1, ...unit, row: 10, col: 5 }, ...(ally ? [{ uid: 2, chessId: 'chess_char_3_12_a', row: 10, col: 6, skillIndex: 0 }] : [])]);
    const u = h.unit(1), e = ally ? h.unit(2) : h.spawn('dummy', { pos: [10, 7] });
    h.step();
    assert.deepEqual([u.skill.id, u.skill.cast.mode, u.skill.cast.sel, u.skill.cast.noT, u.skill.cast.recSp], [sid, 'state', sel, false, false], `${sid}: its cast record`);
    fill(u);
    assert.ok(u.skill.activate('test'), `${sid}: cast`);
    if (ally) assert.ok(u.skill.castPick === e, `${sid}: the ally of her range with the most HP`);
    const spent = held(u), buffs = e.buffs.length, until = u.skillStateUntil;
    e.alive = false;
    toStrike(h, u);
    assert.ok(until > h.b.time + 0.1, `${sid}: its action (or the wait for its projectile) would have lasted longer`);
    assert.ok(u.skillStateUntil <= h.b.time && u.skill.nextCastAt <= h.b.time && !u.linkCast, `${sid}: the Skill state and the ability's cooldown end at the strike — ${MSG}`);
    assert.equal(u.skill._spHeld(), false, `${sid}: the SP recovers again`);
    assert.ok(u.skill.charges === spent[0] && u.skill.sp < spent[1] + 0.5, `${sid}: no cost back (no \`_recoverSpIfNoTarget\`)`);
    h.run(3);
    assert.equal(h.hooksOf('damaged').filter((c) => c.source === u).length, 0, `${sid}: nothing hit`);
    assert.equal(h.b.projectiles.list.filter((p) => p.source === u).length, 0, `${sid}: nothing thrown`);
    if (ally) assert.equal(e.buffs.length, buffs, `${sid}: no buff on the fallen ally`);
    checkInvariants(h.b);
  }
});

test('塞雷娅 S2, 见行者 S2, 灵知 S2, 艾丽妮 S2, 莱恩哈特 S2, 流明 S2 and 崖心 S2: all the targets taken as the cast started are gone at the strike, the ability ends there — nothing done, no cost back', () => {
  const MSG = 'docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 「타격 때 대상 없음」 (the kit\'s onStrike asks SkillRuntime.strikeNoTarget)';
  const DIY = { slot: 'chess_char_5_diy1_a', charId: 'char_4009_irene', skillIndex: 1 };
  for (const [unit, sid] of [[unitWith('skchr_demkni_2'), 'skchr_demkni_2'], [unitWith('skchr_forcer_2'), 'skchr_forcer_2'], [unitWith('skchr_gnosis_2'), 'skchr_gnosis_2'], [{ diy: DIY }, 'skchr_irene_2'],
    [unitWith('skchr_lionhd_2'), 'skchr_lionhd_2'], [unitWith('skchr_lumen_2'), 'skchr_lumen_2'], [unitWith('skchr_slchan_2'), 'skchr_slchan_2']]) {
    const heals = sid === 'skchr_demkni_2' || sid === 'skchr_lumen_2';
    const h = battle([{ uid: 1, ...unit, row: 10, col: 5 }, ...(heals ? [{ uid: 2, chessId: 'chess_char_3_12_a', row: 10, col: 6, skillIndex: 0 }] : [])]);
    const u = h.unit(1), e = heals ? h.unit(2) : h.spawn('dummy', { pos: [10, 6] });
    h.step();
    assert.deepEqual([u.skill.id, u.skill.cast.mode, u.skill.cast.sel, u.skill.cast.noT, u.skill.cast.recSp], [sid, 'state', 0, false, false], `${sid}: its cast record`);
    if (heals) e.hp = e.s.maxHp / 2;
    fill(u);
    assert.ok(u.skill.activate('test'), `${sid}: cast`);
    const spent = held(u), until = u.skillStateUntil, seen = h.hooksOf('damaged').length;
    e.alive = false;
    h.run(u.skill.castTiming().strike + 0.1);
    assert.ok(until > h.b.time + 0.1, `${sid}: its action would have lasted longer`);
    assert.ok(u.skillStateUntil <= h.b.time && u.skill.nextCastAt <= h.b.time, `${sid}: the Skill state and the ability's cooldown end at the strike — ${MSG}`);
    assert.equal(u.skill._spHeld(), false, `${sid}: the SP recovers again`);
    assert.ok(u.skill.charges === spent[0] && u.skill.sp < spent[1] + 0.5, `${sid}: no cost back`);
    assert.equal(h.hooksOf('damaged').length, seen, `${sid}: nothing hit`);
    checkInvariants(h.b);
  }
});

test('刺玫 S2: the ally taken as the cast starts is gone at the strike — no taunt, no counter, and the group goes on to its ATK buff at once (`AbilitySequenceGroup` `_alwaysNext`)', () => {
  for (const gone of [false, true]) {
    const h = battle([{ uid: 1, ...unitWith('skchr_vendla_2'), row: 10, col: 5 }, { uid: 2, chessId: 'chess_char_3_12_a', row: 10, col: 6, skillIndex: 0 }]);
    const u = h.unit(1), a = h.unit(2);
    h.b.addBuff(a, { key: 'test:hp', mods: { hpFlat: 1e4 } });
    h.step();
    assert.deepEqual([u.skill.id, u.skill.cast.sel, u.skill.cast.noT], ['skchr_vendla_2', 0, false], 'its cast record');
    fill(u);
    assert.ok(u.skill.activate('test'));
    assert.ok(u.skill.castPick === a, 'the ally with the highest max HP');
    const t0 = h.b.time, { action } = u.skill.castTiming();
    if (gone) a.alive = false;
    toStrike(h, u);
    assert.ok(t0 + action > h.b.time + 0.1, 'her clip would have lasted longer');
    assert.equal(u.skillStateUntil <= h.b.time, gone, 'the Skill state ends at the strike only without the ally');
    assert.equal(!!u.mem.protege, !gone, 'the protégé (docs/rules/sim.md 「타격 때 대상 없음」)');
    assert.ok(h.runUntil(() => !u.skill.active, 40), 'the skill ends');
    const start = gone ? u.skill.cast.hit : action;
    assert.ok(Math.abs(h.b.time - t0 - start - u.skill.duration) < 0.11, `its duration runs from ${start} s: it ended after ${h.b.time - t0}`);
  }
});

test('锡人 S1 and S2: the unit is thrown at the enemy of the cast while it lives (`_alwaysIncludeTarget`), else at another of her range, else where it was', () => {
  for (const sid of ['skchr_tinman_1', 'skchr_tinman_2']) for (const [gone, other, want] of [[false, true, 'cast'], [true, true, 'other'], [true, false, 'cast']]) {
    const h = battle([{ uid: 1, ...unitWith(sid), row: 10, col: 4 }]);
    const u = h.unit(1), e = h.spawn('dummy', { pos: [10, 5] });
    h.step();
    assert.equal(u.skill.id, sid);
    fill(u);
    u.atkCd = 0; u.atkSearchAt = 0;
    if (!u.skill.active) u.skill.activate('test');
    assert.ok(h.runUntil(() => u.skill.castPick && (u.swing?.replace || u.skill._castStage), 3), `${sid}: its cast`);
    // the enemy of the cast is no longer the first of her range as the ability strikes
    const o = other ? h.spawn('dummy', { pos: [10, 6] }) : null;
    e.x = 1.5; e.y = 12;
    if (gone) e.alive = false;
    const thrown = [], add = h.b.addProjectile;
    h.b.addProjectile = function (p) { thrown.push(p); return add.call(this, p); };
    assert.ok(h.runUntil(() => u.mem.tinZoneSeq > 0, 3), `${sid}: thrown`);
    const to = want === 'other' ? o : e;
    const z = thrown.map((p) => p.target ?? p.to ?? p.at).find((p) => p && Number.isFinite(p.x));
    assert.ok(z && Math.hypot(z.x - to.x, z.y - to.y) < 0.6, `${sid} ${gone ? 'gone' : 'alive'}: thrown at ${JSON.stringify(z && [z.x, z.y])}, not ${[to.x, to.y]}`);
  }
});

test('雪猎 S2: the target taken as the cast starts, another before a shot only when it is gone (`_selectTargetTiming` 2); nobody left, the ability ends there; the second shot 0.18 s × the scale after the first', () => {
  const MSG = 'docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 「타격 때 대상 없음」';
  const start = () => {
    const h = battle([{ uid: 1, ...unitWith('skchr_snhunt_2'), row: 10, col: 4 }]);
    const u = h.unit(1), a = h.spawn('dummy', { pos: [10, 6] });
    h.step();
    assert.deepEqual([u.skill.id, u.skill.cast.sel, u.skill.cast.noT, u.skill.cast.recSp], ['skchr_snhunt_2', 2, false, false]);
    fill(u);
    assert.ok(u.skill.activate('test'));
    assert.ok(u.skill.castPick === a, 'its target as the cast starts');
    /** @type {any[]} */
    const thrown = [];
    const go = (until) => { while (h.b.time < until) { h.step(); for (const p of h.b.projectiles.list) if (p.source === u && !thrown.some((x) => x.p === p)) thrown.push({ p, t: h.b.time }); } };
    return { h, u, a, thrown, go, t0: h.b.time, T: u.skill.castTiming() };
  };
  {   // two shots at the one it took, also after it has left her range
    const { h, a, thrown, go, t0, T } = start();
    h.spawn('dummy', { pos: [10, 5] });
    a.x = 12;
    go(t0 + T.action);
    assert.equal(thrown.filter((x) => x.p.target === a).length, 2, `both at the enemy it took — ${MSG}`);
    assert.ok(Math.abs(thrown[1].t - thrown[0].t - 0.18 * T.scale) < 0.05, `the second ${thrown[1].t - thrown[0].t} s after the first`);
    checkInvariants(h.b);
  }
  {   // gone between the shots: the second at another one
    const { h, a, thrown, go, t0, T } = start();
    const other = h.spawn('dummy', { pos: [10, 5] });
    go(t0 + T.strike + 0.05);
    assert.equal(thrown.length, 1);
    a.alive = false;
    go(t0 + T.action);
    assert.ok(thrown.length === 2 && thrown[1].p.target === other, `the second at the other — ${MSG}`);
    checkInvariants(h.b);
  }
  {   // nobody left at the strike
    const { h, u, a, thrown, go, t0, T } = start();
    const spent = held(u);
    a.alive = false;
    go(t0 + T.strike + 0.1);
    assert.equal(thrown.length, 0, 'no shot');
    assert.ok(u.skillStateUntil <= h.b.time && u.skill.nextCastAt <= h.b.time && t0 + T.action > h.b.time + 0.2, `the Skill state and the ability's cooldown end at the strike — ${MSG}`);
    assert.equal(u.skill.charges, spent[0], 'no cost back');
    checkInvariants(h.b);
  }
});

test('流星 S2: its DEF cut is one per 流星 (`independentCharacterSource`), × (1 + def) each (`FINAL_SCALER`)', () => {
  const h = battle([{ uid: 1, ...unitWith('skchr_shotst_2'), row: 10, col: 4 }, { uid: 2, ...unitWith('skchr_shotst_2'), row: 11, col: 4 }]);
  const e = h.spawn('dummy', { pos: [10, 6] });
  h.step();
  for (const id of [1, 2]) { fill(h.unit(id)); assert.ok(h.unit(id).skill.activate('test')); }
  const cuts = () => e.buffs.filter((b) => b.key.startsWith('skill:shotst_shred')).map((b) => b.mods.defMul);
  assert.ok(h.runUntil(() => cuts().length === 2, 3), 'one from each');
  for (const m of cuts()) assert.ok(Math.abs(m - (1 + h.unit(1).skill.def.bb.def)) < 1e-9);
  checkInvariants(h.b);
});

test('a skill ability that allows a strike without a target (`_allowNoTarget`) goes on whenever it takes its targets: strikeNoTarget is false', () => {
  // 瑕光 S2's Sleep takes its enemies at the strike (`_selectTargetTiming` 1) and allows none: the sequence goes on to its mode
  // (the client's `AbilityStandard.UpdateTargets` is true with nobody found when the ability allows it)
  const h = battle([{ uid: 1, chessId: 'chess_char_3_12_a', row: 10, col: 5, skillIndex: 1 }]);
  const u = h.unit(1);
  assert.deepEqual([u.skill.id, u.skill.cast.sel, u.skill.cast.noT], ['skchr_blemsh_2', 1, true]);
  fill(u);
  assert.ok(u.skill.activate('test'));
  const until = u.skillStateUntil;
  assert.equal(u.skill.strikeNoTarget(), false, 'docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 「타격 때 대상 없음」: `cast.noT` at any `cast.sel`');
  assert.ok(u.skillStateUntil === until && u.skill.active, 'the cast goes on');
  checkInvariants(h.b);
});

test('a cast that went out as the next attack: the charge comes back only when the prefab says so (`_recoverSpIfTargetDead`)', () => {
  // 维娜·维多利亚 S1 is the one ReplacementSkill prefab without it (its ability allows a strike with no target: a whiff); 瑕光 S1
  // has it (data `cast.recSp` / `cast.noT`, read by the extractor)
  for (const [chessId, sid, back] of [['chess_char_6_07_a', 'skchr_siege2_1', false], ['chess_char_3_12_a', 'skchr_blemsh_1', true]]) {
    const h = battle([{ uid: 1, chessId, row: 10, col: 5, skillIndex: 0 }]);
    const u = h.unit(1), e = h.spawn('dummy', { pos: [10, 6] });
    h.step();
    assert.equal(u.skill.id, sid);
    assert.equal(u.skill.cast.mode, 'replace', sid);
    assert.equal(u.skill.cast.recSp, back, `${sid}: the prefab's flag as data`);
    u.skill.gainSp(u.skill.spCost, 'init');
    for (let i = 0; i < 300 && !(u.swing && u.skill.pending); i++) h.step();
    assert.ok(u.swing && u.skill.pending, `${sid}: the swing of its cast`);
    const sp = u.skill.sp, charges = u.skill.charges;
    e.alive = false;
    for (let i = 0; i < 90 && u.skill.pending; i++) h.step();
    assert.equal(u.skill.pending, false, `${sid}: the cast ends at the strike with no target`);
    const got = u.skill.charges > charges || u.skill.sp >= sp + u.skill.spCost - 1e-6;
    assert.equal(got, back, `${sid}: ${back ? 'the charge is back' : 'no charge back'} (ai.js dropNextAttack reads cast.recSp — docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 「타격 때 대상 없음」)`);
    checkInvariants(h.b);
  }
});

test('a cast that went out as the next attack and picks its own tiles (黑键 S2, W S2): none free at the strike, the ability ends there — the charge and the attack\'s cooldown back; none free before the attack starts, the cast is dropped', () => {
  const MSG = 'docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 「타격 때 대상 없음」 (SkillRuntime.strikeNoTarget from the kit\'s onStart, fireReplacement, ai.js allyStrike)';
  const fill = (h, u, token) => {
    for (const [r, c] of summonTiles(h.b, u, { ranged: true })) assert.ok(h.b.spawnToken(u, token, r, c, { untargetable: true, kit: { skill: null, trait: { noAttack: true } } }), `a token on ${r},${c}`);
    assert.equal(summonTiles(h.b, u, { ranged: true }).length, 0, 'no free tile left');
  };
  for (const [charId, sid, token] of [['char_4046_ebnhlz', 'skchr_ebnhlz_2', 'token_10024_ebnhlz_rcube'], ['char_113_cqbw', 'skchr_cqbw_2', 'token_10008_cqbw_box']]) {
    const mk = () => {
      const h = battle([{ uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId, skillIndex: 1 }, row: 10, col: 5 }]);
      const u = h.unit(1);
      assert.deepEqual([u.skill.id, u.skill.cast.mode, u.skill.cast.sel, !!u.skill.cast.noT, u.skill.cast.recSp], [sid, 'replace', 1, false, true], `${sid}: its cast record`);
      return { h, u };
    };
    // at the strike
    {
      const { h, u } = mk();
      u.skill.gainSp(999, 'init');
      for (let i = 0; i < 150 && !u.swing?.replace; i++) h.step();
      assert.ok(u.swing?.replace, `${sid}: the swing of its cast`);
      const until = h.b.time + u.castLeft;
      const tokens = h.b.allyUnits.length;
      fill(h, u, token);
      const filled = h.b.allyUnits.length;
      for (let i = 0; i < 60 && u.swing; i++) h.step();
      assert.ok(!u.swing && h.b.time < until - 0.3, `${sid}: the strike, the action not over`);
      assert.ok(filled > tokens && h.b.allyUnits.length === filled, `${sid}: nothing placed`);
      assert.deepEqual([u.skill.active, u.skill.pending, u.skill.charges], [false, false, 1], `${sid}: the cast ends at the strike and its charge is back — ${MSG}`);
      assert.ok(!(u.castLeft > 0) && !(u.atkCd > 0), `${sid}: the attack's cooldown is back — ${MSG}`);
      checkInvariants(h.b);
    }
    // before its attack starts
    {
      const { h, u } = mk();
      h.b.addBuff(u, { key: 'test:disarm', flags: { disarm: true } });
      u.skill.gainSp(999, 'init');
      assert.ok(h.runUntil(() => u.skill.replacing, 0.1) && !u.swing, `${sid}: cast (its trigger searches every 3 ticks), waiting for the attack`);
      fill(h, u, token);
      h.step();
      assert.ok(u.skill.replacing, `${sid}: held from attacking, no search: the cast waits on — ${MSG}`);
      h.b.removeBuff(u, 'test:disarm');
      assert.ok(h.runUntil(() => !u.skill.replacing || u.swing, 5) && !u.swing, `${sid}: the attack ready`);
      assert.deepEqual([u.skill.active, u.skill.charges, u.skill.sp < u.skill.spCost - 1], [false, 0, true], `${sid}: the cast is dropped with its SP (the prefab's \`_cancelIfSearchTargetFailed\`: SkillRuntime.hookSearch — ${MSG})`);
      checkInvariants(h.b);
    }
  }
});
