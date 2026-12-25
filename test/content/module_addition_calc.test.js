// test/content/module_addition_calc.test.js — a module's "攻击附带10%攻击力的法术伤害" (`*_e_002_tr`, tier1.js onCalcAddition): the
// buff is on its own unit's ON_CALCULATE_DAMAGE without a filter, so it rides every calculated damage of the unit — a bond's
// 附加伤害 and a dodged hit too — and lands before it (docs/rules/diy.md 「부가 대미지 되먹임」).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { allSeasonData } from '../helpers/seasonPicks.js';

const SEASONS = allSeasonData();
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${m}: ${a} vs ${b}`);
const has = (dmg, ...tags) => tags.every((t) => (dmg.tags ?? []).includes(t));
const isRider = (c) => has(c.dmg, 'module', 'addition');
const UNITS = [
  ['ayer', 'act2autochess', { chessId: 'chess_char_3_02_b' }],
  ['svrash', 'act2autochess', { chessId: 'chess_char_4_22_b' }],
  ['whitew', 'act2autochess', { chessId: 'chess_char_2_16_b' }],
  ['qiubai', 'act2autochess', { chessId: 'chess_char_6_15_b' }],
  ['frostl', 'act3autochess', { chessId: 'chess_char_1_13_b' }],
  ['thorns', 'act2autochess', { elite: true, diy: { slot: 'chess_char_5_diy1_a', charId: 'char_293_thorns', skillIndex: 0, uniEquipId: 'uniequip_002_thorns' } }],
];

/** The unit at (10, 4) and a dummy that never moves on `pos`; `log`: every damage and cancelled hit of the unit, in order. */
function field(season, unit, { pos = [10, 6], skill = null, enemy = {} } = {}) {
  const rec = skill == null ? null : SEASONS[season].chess[unit.chessId];
  const h = makeBattle({ season, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 },
    defs: { enemies: { e_d: enemyRec({ key: 'e_d', hp: 1e9, speed: 0, mass: 0, def: 0, res: 0, ...enemy }) }, ...(rec ? { chess: { [unit.chessId]: { ...rec, skill: rec.skills[skill] } } } : null) },
    units: [{ uid: 1, row: 10, col: 4, ...unit }] });
  h.step();
  const u = h.unit(1), e = h.spawn('e_d', { pos });
  const log = [];
  h.b.on('damaged', (c) => { if (c.source === u && c.target === e) log.push({ dmg: c.dmg, type: c.type, amount: c.amount, atk: u.s.atk }); }, { priority: 1e9 });
  h.b.on('voidHit', (c) => { if (c.source === u && c.target === e) log.push({ dmg: c.dmg, type: c.dmg.type, amount: 0, void: true, atk: u.s.atk }); }, { priority: 1e9 });
  return { h, u, e, log };
}
/** A bond's 附加伤害 on every hit of the unit's that is none itself (act3autochess_bond_eff_arcane's shape). */
function bondRider(h, u) {
  h.b.on('damaged', (c) => { if (c.source === u && !has(c.dmg, 'addition')) h.b.dealDamage(u, c.target, { amount: 10, type: 'arts', tags: ['bond:test', 'addition'] }); }, { owner: u });
}

describe('a LOR-X addition rides every calculated damage of its unit, before it lands', () => {
  for (const [name, season, unit] of UNITS) {
    test(name, () => {
      const { h, u, e, log } = field(season, unit);
      const m = u.def.traitBb?.atk_scale_m ?? 0.1;
      const deal = (dmg) => { log.length = 0; h.b.dealDamage(u, e, dmg); return log.map((c) => (isRider(c) ? 'module' : c.void ? 'void' : 'hit')); };
      assert.deepEqual(deal({ amount: 100, type: 'true', tags: ['bond:test', 'addition'] }), ['module', 'hit'], 'a bond\'s 附加伤害: once, before it');
      near(log[0].amount, u.s.atk * m, 'its amount');
      assert.deepEqual(deal({ amount: 100, type: 'arts', isSkill: true }), ['module', 'hit'], 'a skill\'s damage');
      assert.deepEqual(deal({ amount: 100, type: 'arts', noCalc: true, tags: ['dot'] }), ['hit'], 'none on a damage without the event');
      assert.deepEqual(deal({ amount: 100, type: 'true', sourceless: true }), [], 'nor on a 无来源 one (no source: not in the log)');
      h.b.addBuff(e, { key: 'test:dodge', mods: { dodgePhys: 1 } });
      assert.deepEqual(deal({ amount: 100, type: 'phys', isAttack: true }), ['module', 'void'], 'a dodged hit too');
      e.hp = 1;
      assert.deepEqual(deal({ amount: 100, type: 'true' }), ['module'], 'it may be what fells the target');
      assert.ok(!e.alive);
    });
  }
});

/** The unit's hits of its first cast, with the additions and bond hits that came with them. */
function firstCast(season, id, skill, pos) {
  const f = field(season, { chessId: id }, { skill, pos });
  bondRider(f.h, f.u);
  f.u.skill.gainSp(999);
  const own = () => f.log.findIndex((c) => c.dmg.isAttack && c.dmg.isSkill);
  assert.ok(f.h.runUntil(() => own() >= 0, 30), 'the skill struck');
  f.h.run(0.5);
  return { ...f, at: own() };
}

describe('the factor of the skill the damage comes from', () => {
  for (const [id, skillId] of [['chess_char_4_22_b', 'skchr_svrash_1'], ['chess_char_3_02_b', 'skchr_ayer_1']]) {
    test(`${skillId}: ×atk_scale on its own hit and on what a bond adds to it; no ×0.8 at range`, () => {
      const skills = SEASONS.act2autochess.chess[id].skills, i = Object.keys(skills).find((k) => (skills[k].id ?? skills[k].skillId) === skillId);
      const { log, at, u } = firstCast('act2autochess', id, i, [10, 6]);
      const k = skills[i].bb.atk_scale;
      assert.ok(k > 1);
      near(log[at].amount, log[at].atk * k, 'the hit at range');
      near(log[at - 1].amount, log[at].atk * 0.1 * k, 'its addition');
      const bond = log.slice(at - 3).filter((c) => has(c.dmg, 'bond:test'));
      assert.ok(bond.length > 0, 'the bond answered');
      const j = log.findIndex((c, n) => n >= at - 3 && has(c.dmg, 'bond:test'));
      near(log[j - 1].amount, log[at].atk * 0.1 * k, 'the addition on the bond\'s damage');
      const plain = log.find((c, n) => isRider(c) && log[n + 1]?.dmg.isAttack && !log[n + 1].dmg.isSkill);
      if (plain) near(plain.amount, plain.atk * 0.1, 'a normal attack\'s');
      assert.ok(u.alive);
    });
  }

  test('skchr_ayer_2: none on HitBlockee\'s damage nor on what a bond adds to it; the enemies she blocks herself are hit; no ×0.8 at range', () => {
    const id = 'chess_char_3_02_b', bb = SEASONS.act2autochess.chess[id].skill.bb;
    const blade = (c) => has(c.dmg, 'ayerBlade');
    const { h, u, e, log } = field('act2autochess', { chessId: id }, { pos: [10, 4], enemy: { mass: 1 } });
    bondRider(h, u);
    h.run(0.2);
    assert.ok(e.blockedBy === u, 'she blocks it');
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => log.some(blade), 30), 'her own tile is one of range x-4');
    h.run(3);
    let blades = 0;
    log.forEach((c) => {
      if (!blade(c)) return;
      blades++;
      near(c.amount, c.atk * bb.atk_scale, 'the blade');
    });
    const bonds = log.filter((c) => has(c.dmg, 'bond:test')).length, attacks = log.filter((c) => c.dmg.isAttack).length;
    assert.equal(bonds, blades + attacks, 'the bond answered both');
    assert.equal(log.filter(isRider).length, 2 * attacks, 'the module only what comes from the attacks');
    const far = field('act2autochess', { chessId: id }, { pos: [10, 6] });
    far.u.skill.gainSp(999);
    assert.ok(far.h.runUntil(() => far.log.some((c) => c.dmg.isAttack && c.dmg.isSkill), 30));
    const hit = far.log.find((c) => c.dmg.isAttack && c.dmg.isSkill);
    near(hit.amount, hit.atk * bb['attack@atk_scale'], 'the attack at range');
  });
});
