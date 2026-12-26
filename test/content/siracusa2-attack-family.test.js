// test/content/siracusa2-attack-family.test.js — 规程 叙拉古 6 of the second direction (act3autochess_bond_eff_siracusa_power)
// rolls on what the client's FilterAbilityFamily ATTACK_OR_COMBAT lets through: the damage of a normal attack and what is
// dealt inside it, whatever its attack type; not a skill ability's own damage, not a buff's tick (damage.js byAttackOf,
// docs/rules/sim.md 「능력 계열」).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { DataSource, getDefaultSource } from '../../server/sim/simdata.js';
import { ACT3 } from '../helpers/seasonPieces.js';

const dummy = enemyRec({ key: 'e_dummy', hp: 1e9, speed: 0, def: 0, res: 0, atk: 300 });
const data = new DataSource({ ...ACT3, enemies: { ...ACT3.enemies, e_dummy: dummy } }, getDefaultSource());
const JUDGE = 'chess_char_4_16_a';
const field = (id, skill, extra = {}) => makeBattle({
  data, seed: 3, enemies: [{ key: 'e_dummy', pos: [10, 5] }, { key: 'e_dummy', pos: [11, 4] }], autoFinish: false, timeLimit: 300,
  captureNoisy: true, hooks: ['damaged', 'statusApplied'], units: [{ chessId: id, row: 10, col: 4, skillIndex: skill }], ...extra,
});

// what each 叙拉古 operator of the season deals in a minute, by its tags ('A' an attack's hit, 'S' of a skill): true = the
// attack's. A '+' key may be either (it rides on both kinds of hit)
const WANT = {
  char_140_whitew: [{ A: true }, { A: true, AS: true }],
  char_4031_liesel: [{ A: true, AS: false }, { A: true, 'AS:liesel:shot': false }],                  // next attack; own ability
  char_346_aosta: [{ A: true, 'talent,dot,periodic': false }, { A: true, AS: true, 'talent,dot,periodic': false }],
  char_4026_vulpis: [{ A: true, AS: false, 'S:skill,vulpisPunish': false, '+talent,vulpisHunt,addition': 2 }, { A: true, 'S:skill,vulpisTorture': false, '+talent,vulpisHunt,addition': 2 }, { A: true, AS: true, 'talent,vulpisHunt,addition': true }],
  char_427_vigil: [{ A: true }, { A: true }, { A: true, AS: true }],
  char_4065_judge: [{ A: true, AS: false, 'S:skill,judge:gavel': false }, { A: true, 'S:skill,judge:atonement': false }, { A: true }],
  char_291_aglina: [{ A: true }, { AS: true }, { AS: true }],
  char_358_lisa: [{ A: true }, { A: true }, { A: true }],
  char_4037_demetr: [{ A: true, AS: false }, { A: true, AS: true }, { A: true }],
  // S1 / S2: the mode's attack releases the drones; S3's are a GENERAL ability's, its pulse a buff's tick
  char_1038_whitw2: [{ A: true, AS: true, 'addition,funnel': true, 'S:skill,drone,whitw2:drone': true }, { A: true, AS: true, 'addition,funnel': true, 'S:skill,drone,whitw2:drone': true },
    { A: true, AS: true, 'addition,funnel': true, 'S:skill,drone,dot': false, droneAttack: false }],
};

test('叙拉古 operators: the damage of their attacks is told from their skills\' own (the client\'s ability family)', () => {
  const members = ACT3.bonds.siracusaShip.members;
  assert.deepEqual(members.map((id) => ACT3.chess[id].charId).sort(), Object.keys(WANT).sort(), 'a new 叙拉古 operator: read its skill prefabs for WANT (docs/rules/sim.md 「능력 계열」)');
  for (const id of members) {
    const { charId, skills } = ACT3.chess[id];
    assert.equal(WANT[charId].length, skills.length, charId);
    skills.forEach((_, k) => {
      const h = field(id, k), u = h.unit(id);
      h.run(60);
      /** @type {Record<string, Set<boolean>>} */
      const got = {};
      for (const { source, dmg } of h.hooksOf('damaged')) {
        if (source !== u) continue;
        const kind = (dmg.isAttack ? 'A' : '') + (dmg.isSkill ? 'S' : ''), tags = dmg.tags.join();
        (got[kind + (kind && tags ? ':' : '') + tags] ??= new Set()).add(dmg.byAttack);
      }
      const want = WANT[charId][k], flat = Object.fromEntries(Object.entries(got).map(([key, set]) => (set.size > 1 ? [`+${key}`, set.size] : [key, [...set][0]])));
      assert.deepEqual(flat, want, `${charId} ${u.skill.id}`);
      assert.deepEqual(h.b.errors, []);
    });
  }
});

test('规程 叙拉古 6 (裁度\'s direction): attacks and what rides on them roll, 附加 and items\' too; skills\' own strikes and buffs\' ticks do not', () => {
  const h = field(JUDGE, 2, { bonds: { siracusaShip: { count: 6, active: true, tier: 2, layers: 10 } }, bandId: 'band_siracusa', enemies: [{ key: 'e_dummy', pos: [12, 9] }] });
  h.step(2);
  const u = h.unit(JUDGE), e = h.enemies()[0];
  const rng = h.b.rng;
  h.b.rng = Object.assign(() => 0, rng, { chance: () => true, int: () => 0 });
  const rolls = (d, from = u, to = e) => { h.run(0.3); const n = h.hooksOf('statusApplied').length; h.b.dealDamage(from, to, { amount: 1, ...d }); return h.hooksOf('statusApplied').slice(n).filter((c) => c.source === u).length; };
  assert.equal(rolls({ type: 'phys', isAttack: true }), 1, 'an attack');
  assert.equal(rolls({ type: 'phys', isAttack: true, isSkill: true }), 1, 'an attack during a lasting skill');
  assert.equal(rolls({ type: 'arts', isSkill: true, tags: ['skill'] }), 0, 'a skill\'s own damage');
  assert.equal(rolls({ type: 'arts', isAttack: true, isSkill: true, tags: ['skill'] }), 0, 'a skill\'s own strike');
  assert.equal(rolls({ type: 'arts', tags: ['dot'] }), 0, 'a buff\'s tick');
  assert.equal(rolls({ type: 'true', tags: ['item'] }), 0, 'an item\'s tick, no attack running');
  // a rider dealt inside a hit goes by that hit: the attack's own roll is taken out by the ≤ 1 per 0.2 s, so only the rider is let roll
  for (const [tags, isSkill, n] of [[['addition'], false, 1], [['item'], false, 1], [['bond:x', 'addition'], false, 1], [['addition'], true, 0]]) {
    let busy = false;
    const off = h.b.on('hit', (c) => {
      if (busy || c.source !== u) return;
      busy = true;
      const before = h.hooksOf('statusApplied').length;
      h.b.dealDamage(u, e, { amount: 1, type: 'arts', tags });
      assert.equal(h.hooksOf('statusApplied').length - before, n, `${tags} on a ${isSkill ? 'skill\'s strike' : 'normal attack'}`);
    });
    h.run(0.3);
    h.b.dealDamage(u, e, isSkill ? { amount: 1, type: 'phys', isSkill, tags: ['skill'] } : { amount: 1, type: 'phys', isAttack: true });
    assert.ok(busy, 'the rider ran');
    busy = true;
    if (typeof off === 'function') off();
  }
  // 斥罪's 荆棘环身 strikes back inside the enemy's attack: its ability is the one running
  assert.equal(rolls({ type: 'phys', isAttack: true }, e, u), 1, 'thorns against an attack');
  assert.equal(rolls({ type: 'phys' }, e, u), 0, 'thorns against an enemy skill');
  assert.deepEqual(h.b.errors, []);
});
