// An AUTO ReplacementSkill is cast by its prefab's own trigger (docs/rules/sim.md 「스킬 프리팹의 대상 트리거」 자동 다음 공격
// 스킬): the client's `NextAttackOrCombatSkill.DoTick` searches `_trigger` every 3 ticks, `OnBeforeAttack` casts it as an attack
// starts, `ReplacementSkillFixed` only there (server/sim/skills.js autoReplace, from the data).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec, checkInvariants } from '../helpers/battleHarness.js';
import { sweepCases } from '../helpers/audio-sweep.js';

const RULE = 'the engine casts an AUTO ReplacementSkill from its data (`cast.trig`, `cast.cancel`, `cast.attackOnly`), its kit does not — docs/rules/sim.md 「스킬 프리팹의 대상 트리거」 자동 다음 공격 스킬';
/** The skills of the pool whose prefab has a `_trigger`: every other one is cast as an attack starts. */
const TRIGGERED = ['bldsk_1', 'bluep_1', 'cqbw_2', 'demkni_1', 'ebnhlz_2', 'reckpr_1', 'shu_1', 'snhunt_1', 'sunbr_1', 'thorn2_1', 'tinman_1', 'vigil_1', 'vigil_2'];

test('every AUTO ReplacementSkill of an operator is cast by the engine: by its trigger, or as an attack starts', () => {
  const seen = new Map();
  for (const c of sweepCases()) for (const skillIndex of c.unit.diy ? [null] : [0, 1, 2]) {
    let h;
    try {
      h = makeBattle({ season: c.season, seed: 1, timeLimit: 5, autoFinish: false, units: [...(c.extra ?? []), { ...c.unit, ...(skillIndex == null ? {} : { skillIndex }) }], enemies: [] });
      h.step();
    } catch { continue; }   // (no such skill index)
    const sk = h.unit(1)?.skill;
    if (sk?.cast?.mode !== 'replace' || sk.manual || seen.has(sk.id)) continue;
    seen.set(sk.id, sk);
    assert.ok(sk.autoReplace, `${sk.id}: ${RULE}`);
    assert.equal(sk.spec.trigger, undefined, `${sk.id}: a kit \`trigger\` says nothing — ${RULE}`);
    // what only the kit knows: the free tile of a TileTrigger, the summon of a TokenOrHostSelector
    if (['tile', 'token'].includes(sk.cast.trig?.sel)) assert.equal(typeof sk.spec.castCheck, 'function', `${sk.id}: its '${sk.cast.trig.sel}' trigger is found by the kit's castCheck — ${RULE}`);
  }
  assert.ok(seen.size >= 80, `the sweep ran: ${seen.size}`);
  assert.deepEqual([...seen.values()].filter((s) => s.cast.trig).map((s) => s.id.replace('skchr_', '')).sort(), TRIGGERED);
  assert.deepEqual([...seen.values()].filter((s) => s.cast.attackOnly).map((s) => s.id), ['skchr_snhunt_1']);
});

/** A sniper of bat 1 whose 5 技力 skill is a 'replace' cast with `cast` over it; `enemy`: one in range. */
function field(cast, enemy) {
  const rec = chessRec({
    id: 'c_op', profession: 'SNIPER', rangeGrid: [[0, 0], [0, 1], [0, 2]], stats: { bat: 1 },
    skill: { skillType: 'AUTO', durationType: 'NONE', duration: 0, spCost: 5, initSp: 0, trigger: { rule: 'DEFAULT' }, cast: { mode: 'replace', time: 0, clip: 'Skill', dur: 1, hit: 0.4, max: 1, ...cast } },
  });
  rec.attackAnim = { base: { clip: 'Attack', dur: 1, hit: 0.5, max: 1 }, skills: [] };
  const h = makeBattle({
    seed: 3, autoFinish: false, timeLimit: 60, hooks: [],
    defs: { chess: { c_op: rec }, enemies: { e: { hp: 1e9, atk: 0, moveSpeed: 0 } } },
    kits: { c_op: () => ({ skill: { kind: 'instant', attack: { atkScale: 2 } } }) },
    units: [{ chessId: 'c_op', row: 10, col: 4 }],
    enemies: enemy ? [{ key: 'e', route: { motion: 'WALK', start: [10, 6], end: [10, 6], checkpoints: [] } }] : [],
  });
  h.step();
  return { h, u: h.unit('c_op') };
}

test('with a trigger that finds somebody it is cast on its tick, enemy or not; with none only as an attack starts, and a ReplacementSkillFixed too', () => {
  const self = { trig: { sel: 'self' } };
  for (const [name, cast, onTick] of [['a trigger', self, true], ['no trigger', {}, false], ['attackOnly', { ...self, attackOnly: 1 }, false]]) {
    const empty = field(cast, false);
    empty.u.skill.gainSp(5, 'test', false);
    empty.h.run(2);
    assert.equal(empty.u.skill.activations, onTick ? 1 : 0, `${name}, no enemy`);
    const { h, u } = field(cast, true);
    assert.ok(h.runUntil(() => u.swing, 3) && h.runUntil(() => !u.swing, 3), 'a normal attack');
    u.skill.gainSp(5, 'test');
    const cd = u.atkCd;
    assert.ok(cd > 0.3, 'its cooldown runs');
    if (onTick) assert.ok(h.runUntil(() => u.skill.pending, 0.1) && !u.swing, `${name}: cast before the next attack`);
    else {
      h.run(cd - 0.1);
      assert.equal(u.skill.activations, 0, `${name}: not cast while the attack cools down`);
      assert.ok(h.runUntil(() => u.skill.activations === 1, 0.3) && u.swing?.isSkill, `${name}: cast as the attack starts, that attack is the skill`);
    }
    checkInvariants(h.b);
  }
});

test('its trigger searches every 3 ticks, before the 技力 is looked at: a search with too little 技力 spends the period', () => {
  const { h, u } = field({ trig: { sel: 'self' } }, false);
  const waits = [];
  for (let phase = 0; phase < 3; phase++) {
    u.skill.end?.('test');
    u.skill.sp = 0;
    for (let i = 0; i < 9 + (phase ? 1 : 0); i++) { u.skill.sp = 0; h.step(); }
    const n = u.skill.activations;
    u.skill.gainSp(5, 'test', false, { ignoreLock: true });
    let k = 0;
    while (u.skill.activations === n && k < 9) { h.step(); k++; }
    waits.push(k);
    h.run(3);
  }
  assert.ok(waits.every((k) => k >= 1 && k <= 3), `within one period: ${waits}`);
  assert.ok(new Set(waits).size > 1, `the wait depends on when the last search was: ${waits}`);
});
