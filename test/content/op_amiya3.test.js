// test/content/op_amiya3.test.js — 아미야 in her 의료 form (charId char_002_amiya, body char_1037_amiya3; a tier-5 piece of 规程
// (act3autochess); kit ops/op-amiya3.js): both forms, both skills, the kit found by her body.
// Run: node --test test/content/op_amiya3.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACT3, field, done, cast, begun, fill, realMatch } from '../helpers/seasonPieces.js';
import { KITS } from '../../server/sim/content/kits/index.js';
import { kitOf } from '../../server/sim/content/index.js';
import { normalizeChess } from '../../server/sim/simdata.js';
import { chessBody } from '../../shared/standIn.js';
import { TICK } from '../../server/sim/constants.js';
import { S2_TARGETS } from '../../server/sim/content/kits/ops/op-amiya3.js';

const A = 'chess_char_5_26_a', B = 'chess_char_5_26_b';
const FORMS = [A, B];
const S1 = 'skchr_amiya3_1', S2 = 'skchr_amiya3_2';
const YAK = 'chess_char_1_02_a';
const skillBb = (id, sk) => ACT3.chess[id].skills.find((s) => s.skillId === sk).bb;
const approx = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${m}: ${a} vs ${b}`);

test('a template chess: the operator 阿米娅 (charId), the body char_1037_amiya3 (tmplId) — her kit is the body\'s', () => {
  for (const id of FORMS) {
    const rec = ACT3.chess[id];
    assert.equal(rec.charId, 'char_002_amiya');
    assert.equal(chessBody(rec), 'char_1037_amiya3');
    assert.deepEqual(rec.skills.map((s) => s.skillId), [S1, S2]);
  }
  for (const id of FORMS) assert.equal(kitOf(normalizeChess(ACT3.chess[id]), KITS), KITS.char_1037_amiya3, `${id}: the body's kit`);
  assert.equal(KITS.char_002_amiya, undefined, 'no kit under the operator id (another form of her would be another body)');
  const { h, u } = field(A, { skill: 0 });
  assert.ok(u.findBuff(`amiya3_t_1:${u.id}`), 'her talent runs: the kit was found');
  done(h);
});

test('咒愈师: the incantationmedic profile (arts; heals an ally of her range by scale × the damage: 50 %, INC-X 60 %)', () => {
  for (const id of FORMS) {
    const { h, u } = field(id, { skill: 0 });
    assert.equal(u.profile.dmgType, 'arts', id);
    assert.equal(u.profile.healRatio, ACT3.chess[id].trait.bb.scale, id);
    done(h);
  }
});

test('T1 诚挚期许: every allied unit max HP +max_hp while she is on the field; HP regen max-HP ratio only while a skill of hers is on', () => {
  for (const id of FORMS) {
    const t = ACT3.chess[id].talents[0].bb;
    const { h, u } = field(id, { skill: 0, others: [{ uid: 2, chessId: YAK, row: 12, col: 1 }] });
    h.run(0.5);
    const ally = h.unit(2);
    approx(ally.s.maxHp, ally.base.maxHp * (1 + t.max_hp), `${id}: far away too`);
    assert.ok(!ally.findBuff(`amiya3_t_1[s]:${u.id}`), `${id}: no regen without a skill`);
    cast(u);
    h.run(0.5);
    assert.equal(ally.findBuff(`amiya3_t_1[s]:${u.id}`)?.mods.hpRegenRatio, t.hp_recovery_per_sec_by_max_hp_ratio, `${id}: regen in S1`);
    u.skill.end('duration');
    h.run(0.5);
    assert.ok(!ally.findBuff(`amiya3_t_1[s]:${u.id}`), `${id}: regen gone with the skill`);
    done(h);
  }
});

test('S1 哀恸共情: ASPD +attack_speed; each attack heals every other ally on x-1 around her by heal_scale × ATK, not herself, not outside', () => {
  for (const id of FORMS) {
    const bb = skillBb(id, S1);
    const { h, u } = field(id, { skill: 0, others: [{ uid: 2, chessId: YAK, row: 9, col: 3 }, { uid: 3, chessId: YAK, row: 7, col: 4 }] });
    assert.equal(u.skill.id, S1);
    const e = h.spawn('enemy_dummy', { pos: [10, 6] });
    const aspd0 = u.s.aspd;
    cast(u);
    h.step();
    begun(h, u);   // (the skill starts after its begin clip: skills.js _beginCast)
    assert.equal(u.s.aspd - aspd0, bb.attack_speed, `${id}: ASPD`);
    const near = h.unit(2), out = h.unit(3);
    for (const a of [near, out, u]) a.hp = a.s.maxHp * 0.3;
    const heals = [];
    h.b.on('heal', (c) => { if (c.source === u) heals.push(c); });
    const hp0 = e.hp;
    h.runUntil(() => e.hp < hp0, 5);
    h.step();
    const onNear = heals.filter((c) => c.target === near && c.opts?.tags?.includes('skill'));
    assert.equal(onNear.length, 1, `${id}: one skill heal on the ally 2 tiles away (diagonal 1+1)`);
    approx(onNear[0].amount, u.s.atk * bb.heal_scale, `${id}: heal_scale × ATK`);
    assert.ok(!heals.some((c) => c.target === out && c.opts?.tags?.includes('skill')), `${id}: 3 tiles away is out`);
    assert.ok(!heals.some((c) => c.target === u && c.opts?.tags?.includes('skill')), `${id}: not herself`);
    done(h);
  }
});

test('S2 慈悲愿景: one blast on every enemy of her range (arts, debuff), ATK +atk per hit (max 5), then true damage on 2 at once; once a battle', () => {
  for (const id of FORMS) {
    const bb = skillBb(id, S2);
    const { h, u } = field(id, { skill: 1 });
    assert.equal(u.skill.id, S2);
    const foes = [[10, 5], [10, 6], [9, 6], [11, 6], [10, 7], [9, 7], [11, 7]].map((p) => h.spawn('enemy_dummy', { pos: p }));
    h.run(0.2);
    const hp = foes.map((e) => e.hp);
    const atk0 = u.s.atk;
    cast(u);
    h.strike(u);
    h.step();
    for (const [i, e] of foes.entries()) assert.ok(e.hp <= hp[i] - atk0 * bb.atk_scale + 1e-6, `${id}: foe ${i} blasted`);
    const d = foes[0].findBuff('amiya3_s_2[debuff]');
    assert.equal(d?.mods.aspd, bb['amiya3_s_2[debuff].attack_speed'], `${id}: ASPD down`);
    approx(d.mods.moveMul, 1 + bb['amiya3_s_2[debuff].move_speed'], `${id}: move down`);
    approx(u.findBuff('amiya3_s_2[atk]').mods.atkPct, bb.atk * bb.max_stack_cnt, `${id}: 7 hit, capped at max_stack_cnt`);
    // the mode after it: true damage, two targets at once
    const trueHits = new Map();
    h.b.on('damaged', (c) => { if (c.source === u && c.dmg?.isAttack && c.dmg.type === 'true') trueHits.set(c.dmg.attackId, (trueHits.get(c.dmg.attackId) ?? 0) + 1); });
    h.run(5);
    assert.ok(trueHits.size > 0, `${id}: true damage attacks`);
    assert.ok([...trueHits.values()].every((n) => n === S2_TARGETS), `${id}: ${[...trueHits.values()]}`);
    u.skill.end('duration');
    h.step();
    assert.ok(!u.findBuff('amiya3_s_2[atk]'), `${id}: the ATK leaves with the skill`);
    fill(u);
    h.run(60);
    assert.equal(u.skill.sp, 0, `${id}: no SP after its one use`);
    assert.equal(u.skill.active, false, id);
    done(h);
  }
});

test('S2 慈悲愿景: the blast takes its enemies as the cast starts — one that enters her range before the strike is not hit, one that left it is; none left alive, the skill goes on', () => {
  const WHY = 'docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 「타격 때 대상 없음」: skchr_amiya3_2\'s S2Attack has `_selectTargetTiming` 0 and `_allowNoTarget` (op-amiya3.js onStart → skill.castPick)';
  const blasts = (h, u, e) => h.hooksOf('damaged').filter((c) => c.source === u && c.target === e && c.dmg?.type === 'arts').length;
  {
    const { h, u } = field(A, { skill: 1 });
    const inside = h.spawn('enemy_dummy', { pos: [10, 5] }), leaver = h.spawn('enemy_dummy', { pos: [10, 6] }), late = h.spawn('enemy_dummy', { pos: [2, 2] });
    h.run(0.2);
    cast(u);
    assert.deepEqual([u.skill.cast.sel, u.skill.cast.noT], [0, true], 'its cast record');
    h.step();   // (S2Attack is cast as SwitchMode ends, a frame after its spell)
    late.x = 7; late.y = 10; late.tileC = 7; late.tileR = 10;
    leaver.x = 2; leaver.y = 2; leaver.tileC = 2; leaver.tileR = 2;
    h.step();
    assert.ok(h.b.enemiesInKeys(u.rangeKeys, u, { canHitFly: true }).includes(late) && !h.b.enemiesInKeys(u.rangeKeys, u, { canHitFly: true }).includes(leaver), 'set-up: one came in, one left');
    h.strike(u);
    h.step();
    assert.deepEqual([blasts(h, u, inside), blasts(h, u, leaver), blasts(h, u, late)], [1, 1, 0], WHY);
    done(h);
  }
  {
    const { h, u } = field(A, { skill: 1 });
    const e = h.spawn('enemy_dummy', { pos: [10, 5] });
    h.run(0.2);
    cast(u);
    h.step();
    e.alive = false;
    const until = u.skillStateUntil;
    h.strike(u);
    h.step();
    assert.ok(u.skill.active && u.skillStateUntil === until, `the skill and its cast go on with nobody to strike — ${WHY}`);
    assert.ok(!u.findBuff('amiya3_s_2[atk]'), 'no ATK from a blast that hit nobody');
    done(h);
  }
});

test('real match path: her piece fights in a 规程 match', async () => {
  for (const id of FORMS) assert.equal((await realMatch(id, 'char_002_amiya')).skill.id, ACT3.chess[id].skill.skillId);
});

test('S2 慈悲愿景: a stun before S2Attack is cast — two frames after the skill — leaves the blast to the end of its clip, one during it loses the blast', () => {
  const WHY = 'docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 「순차 묶음의 다음 능력」 (skills.js _tickCast freeTill)';
  const run = (stunAt) => {
    const { h, u } = field(A, { skill: 1 });
    const e = h.spawn('enemy_dummy', { pos: [10, 5] });
    h.run(0.2);
    assert.ok(u.skill.activate('test', { free: true }));
    const t0 = h.b.tickCount;
    if (stunAt >= 0) { h.step(stunAt); h.b.applyStatus(u, 'stun', { duration: 5, force: true }); }
    const hit = h.runUntil(() => h.hooksOf('damaged').some((c) => c.source === u && c.target === e && c.dmg?.type === 'arts'), 4);
    const dur = Math.round(u.skill.cast.dur / TICK), ticks = h.b.tickCount - t0;
    done(h);
    return { hit, ticks, dur };
  };
  const plain = run(-1), first = run(0), second = run(1), later = run(4);
  assert.ok(plain.hit && plain.ticks < plain.dur, 'at its OnAttack');
  for (const r of [first, second]) assert.ok(r.hit && Math.abs(r.ticks - (r.dur + 2)) <= 1, `${WHY}: ${JSON.stringify(r)}`);
  assert.equal(later.hit, false, WHY);
});
