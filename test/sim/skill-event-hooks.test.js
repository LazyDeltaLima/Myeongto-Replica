// The three hooks of a skill's start (server/sim/skills.js _castStarts / _castSucceeds; docs/rules/sim.md 「스킬의 시작을
// 알리는 훅 셋」): 'skillCast' is the client's buff event ON_SKILL_START (the skill ability's cast starts), 'skillSucceed' its
// ON_SKILL_CAST_SUCCEED (the cast succeeded: the SP is spent), 'skillStart' the sim's own "the skill's effect has started".
// They part for a cast that goes out as the unit's next attack: a listener that stands for a buff event must take the hook
// of that event.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeBattle, chessRec, enemyRec } from '../helpers/battleHarness.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const RULE = "docs/rules/sim.md 「스킬의 시작을 알리는 훅 셋」: a listener that stands for the client's ON_SKILL_START takes 'skillCast', one for ON_SKILL_CAST_SUCCEED 'skillSucceed'";
const DUMMY = { e: enemyRec({ key: 'e', hp: 1e9, atk: 0, speed: 0, blockCnt: 0 }) };
const HOOKS = ['skillCast', 'skillSucceed', 'skillStart'];

/** One operator (interval 1 s, attack clip 1 s striking at 0.5) with an instant skill cast as `cast`; `log`: [hook | 'onStart', time]. */
function field(cast, kit = {}) {
  const rec = chessRec({
    id: 'c_op', profession: 'SNIPER', rangeGrid: [[0, 0], [0, 1], [0, 2], [0, 3]], stats: { bat: 1 },
    skill: { skillType: 'AUTO', durationType: 'NONE', duration: 0, spCost: 5, initSp: 0, trigger: { rule: 'SP_FULL' }, cast },
  });
  rec.attackAnim = { base: { clip: 'Attack', dur: 1, hit: 0.5, max: 1 }, skills: [] };
  const log = [];
  const h = makeBattle({
    seed: 3, autoFinish: false, timeLimit: 60,
    defs: { chess: { c_op: rec }, enemies: DUMMY },
    kits: { c_op: () => ({ skill: { kind: 'instant', trigger: 'SP_FULL', onStart: ({ battle }) => { log.push(['onStart', battle.time]); }, ...kit } }) },
    units: [{ chessId: 'c_op', row: 10, col: 4 }],
    enemies: [{ key: 'e', route: { motion: 'WALK', start: [10, 6], end: [10, 6], checkpoints: [] } }],
  });
  h.step();
  const u = h.unit('c_op');
  for (const ev of HOOKS) h.b.on(ev, (c) => { if (c.unit === u) log.push([ev, h.b.time]); });
  return { h, u, log };
}
/** Cast right after a strike, so the next swing is a full cooldown away; returns the time the SP was spent. */
function castAfterStrike(h, u) {
  assert.ok(h.runUntil(() => u.swing, 3));
  assert.ok(h.runUntil(() => !u.swing, 3));
  u.skill.gainSp(5, 'test');
  let t = h.b.time;   // (the tick that spends it: the handlers see this time; a cast trigger searches every 3 ticks)
  const sp0 = u.skill.sp;
  for (let i = 0; i < 3 && u.skill.sp >= sp0; i++) { t = h.b.time; h.step(); }
  return t;
}
const at = (log, name) => log.find((x) => x[0] === name)?.[1];
const names = (log) => log.map((x) => x[0]);

test("a cast that casts its skill ability at once: 'skillCast', the kit's onStart, 'skillSucceed', 'skillStart' in one tick", () => {
  const { h, u, log } = field({ mode: 'state', time: 1, clip: 'Skill', dur: 2, hit: 1, max: 1 });
  const t = castAfterStrike(h, u);
  assert.deepEqual(names(log), ['skillCast', 'onStart', 'skillSucceed', 'skillStart']);
  for (const x of log) assert.equal(x[1], t);
});

test("a 'replace' cast: 'skillSucceed' as the SP is spent, 'skillCast' as its attack starts, the effect and 'skillStart' at the strike", () => {
  const { h, u, log } = field({ mode: 'replace', time: 0, clip: 'Skill', dur: 1, hit: 0.5, max: 1, trig: { sel: 'self' } });
  const t = castAfterStrike(h, u);
  assert.equal(u.skill.sp, 0, 'the SP is spent');
  assert.deepEqual(names(log), ['skillSucceed'], RULE);
  assert.equal(at(log, 'skillSucceed'), t);
  assert.ok(h.runUntil(() => u.swing, 3), 'its attack starts');
  assert.deepEqual(names(log), ['skillSucceed', 'skillCast'], RULE);
  assert.ok(at(log, 'skillCast') > t + 0.2, 'a wait for the attack lies between the two');
  assert.ok(h.runUntil(() => log.length >= 4, 3));
  assert.deepEqual(names(log), ['skillSucceed', 'skillCast', 'onStart', 'skillStart']);
  assert.ok(at(log, 'onStart') > at(log, 'skillCast') + 0.2, 'the strike comes after the wind-up');
});

test("a cast whose effect is the next attack (spec.attack): 'skillSucceed' as the SP is spent, 'skillCast' as that attack starts", () => {
  const { h, u, log } = field({ mode: 'replace', time: 0, clip: 'Skill', dur: 1, hit: 0.5, max: 1, trig: { sel: 'self' } }, { attack: { atkScale: 2 } });
  const t = castAfterStrike(h, u);
  assert.ok(u.skill.pending, 'waits for the attack');
  assert.equal(at(log, 'skillSucceed'), t, RULE);
  assert.equal(at(log, 'skillCast'), undefined, RULE);
  assert.ok(h.runUntil(() => u.swing, 3));
  assert.ok(at(log, 'skillCast') > t + 0.2, RULE);
  assert.equal(names(log).filter((n) => n === 'skillCast').length, 1);
});

test('炎国短刀 on 夕 S1 (the skill is her next attack): the stack comes as that attack starts, on the skill\'s own hit', () => {
  const h = makeBattle({
    defs: { enemies: { dummy: { hp: 1e9, atk: 0, moveSpeed: 0 } } }, units: [{ uid: 1, chessId: 'chess_char_5_12_b', row: 10, col: 5, items: ['chess_item_3_04_e_a'] }],
    flags: { dpPerSec: 0 }, timeLimit: 300, autoFinish: false,
  });
  h.step();
  h.spawn('dummy', { pos: [10, 6] });
  const b = h.b, u = h.unit(1), sk = u.skill;
  for (let i = 0; i < 3000 && !(b.time > 3 && !sk.active && !u.swing && u.atkCd > 0.3); i++) h.step();
  const base = u.s.atk;
  assert.equal(u.findBuff('item:yanDagger'), null);
  sk.setSpTotal(sk.spCost);
  sk.activate('test');
  assert.ok(sk.pending, 'the cast waits for her attack');
  assert.equal(u.findBuff('item:yanDagger'), null, `no stack as the SP is spent — ${RULE}`);
  let atStrike = null;
  b.on('attack', (c) => { if (c.attacker === u && atStrike == null) atStrike = u.s.atk; }, { priority: 1e6 });
  for (let i = 0; i < 300 && !u.swing; i++) h.step();
  assert.ok(u.swing, 'the attack starts');
  assert.ok(u.findBuff('item:yanDagger'), `the stack as the attack starts — ${RULE}`);
  for (let i = 0; i < 300 && atStrike == null; i++) h.step();
  assert.ok(atStrike > base * 1.04, `the skill's hit has the stack's ATK: ${atStrike} > ${base}`);
  assert.deepEqual(b.errors ?? [], []);
});

test("a skill cast as the operator appears (a passive with `affecting`): 'skillCast', the kit's onStart, 'skillSucceed' at the deployment", () => {
  const cast = (affecting) => {
    const log = [];
    const h = makeBattle({
      seed: 3, autoFinish: false, timeLimit: 60,
      defs: { chess: { c_op: chessRec({ id: 'c_op', profession: 'SNIPER' }) }, enemies: DUMMY },
      kits: { c_op: () => ({ skill: { kind: 'passive', ...(affecting ? { affecting: true } : {}), onStart: () => { log.push('onStart'); } } }) },
      units: [{ chessId: 'c_op', row: 10, col: 4 }],
      setup: (b) => { for (const ev of HOOKS) b.on(ev, (c) => { if (c.unit.defId === 'c_op') log.push(ev); }); },
    });
    h.step();
    assert.ok(h.unit('c_op').skill.active);
    return log;
  };
  // (the client's `AppearSkill.OnBorn` → `UseSkill` → `BasicSkill.Cast`: the ability's cast start, then `OnCastSucceed`)
  assert.deepEqual(cast(true), ['skillCast', 'onStart', 'skillSucceed'], RULE);
  // (a `PassiveSkill` is never cast)
  assert.deepEqual(cast(false), ['onStart']);
});

test('琳琅诗怀雅 S2 (cast as she appears): one ON_SKILL_CAST_SUCCEED at her deployment, and her talent\'s one coin', () => {
  const log = [];
  const h = makeBattle({
    defs: { enemies: { dummy: { hp: 1e9, atk: 0, moveSpeed: 0 } } }, units: [{ uid: 1, chessId: 'chess_char_3_04_b', row: 10, col: 5 }],
    flags: { dpPerSec: 0 }, timeLimit: 300, autoFinish: false,
    setup: (b) => { for (const ev of HOOKS) b.on(ev, (c) => { log.push([ev, c.unit.uid, c.reason, b.time]); }); },
  });
  h.step();
  const u = h.unit(1);
  assert.equal(u.skill.id, 'skchr_swire2_2');
  assert.deepEqual(log, [['skillCast', 1, 'passive', 0], ['skillSucceed', 1, 'passive', 0]], RULE);
  // (the talent's swire2_t_1 listens to ON_SKILL_CAST_SUCCEED: the kit gives that coin in its deploy hook, not twice)
  assert.equal(u.mem.coins, 1);
  assert.deepEqual(h.b.errors ?? [], []);
});

// The listeners of the sim's own 'skillStart' that stay: none stands for a skill buff event of the client (each with why).
const STAYS = {
  'server/sim/professions.js': [3, 'trait state of the unit while its skill runs (the skill buff\'s own start, timed skills)'],
  'server/sim/content/tokens.js': [1, 'the generic kit\'s skill summons: the skill\'s own effect'],
  'server/sim/content/bonds/nation/laterano.js': [1, 'the bullets of an ammo skill (CastSkillWithLimitTimes._UpdateMaxAdditionCount), after the kit\'s own'],
  'server/sim/content/kits/ops/op-lin.js': [1, 'PLX-X keeps part of the trait in the skill modes (lin_trait_override: the mode, no client event)'],
  'server/sim/content/kits/ops/op-aphris.js': [1, 'her path is rebuilt as S2 / S3 starts (range bookkeeping, no client event)'],
  'server/sim/content/kits/ops/op-inside.js': [2, 'ammo added to an ammo skill as it starts (after the kit\'s onStart)'],
  'server/sim/content/kits/ops/op-lemuen.js': [1, 'ammo added to an ammo skill as it starts'],
  'server/sim/content/kits/ops/op-excu2.js': [2, 'ammo skill bookkeeping and bullets as it starts'],
  'server/sim/content/kits/ops/op-angel2.js': [1, 'reads the bullets after every bonus (priority -500)'],
  'server/sim/content/kits/ops/op-beewax.js': [1, 'a talent that is off while the skill runs (reads skill.active)'],
  'server/sim/content/kits/ops/op-gnosis.js': [1, 'the charge display'],
  'server/sim/content/kits/ops/op-titi.js': [1, 'the mode switch: her talent\'s aura attaches again'],
  'server/sim/content/kits/ops/op-lumen.js': [1, 'the charge display'],
  'server/sim/content/kits/ops/op-leizi2.js': [2, 'her own landing state and the cast\'s ring strikes (the skill\'s own effect)'],
  'server/sim/content/kits/ops/op-mlynar.js': [1, 'kit bookkeeping of a timed skill'],
  'server/sim/content/kits/ops/op-billro.js': [2, 'effects of her timed skills that read what onStart set (the charged cast)'],
};

test("every listener of the sim's own 'skillStart' is on the list of those that stand for no client skill event", () => {
  const found = {};
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.js')) {
        const src = readFileSync(p, 'utf8');
        const n = (src.match(/\bon\(\s*'skillStart'|\[[^\]\n]*'skillStart'[^\]\n]*\]\)\s*(?:battle|b|S)\.on\(/g) || []).length;
        if (n) found[relative(ROOT, p).split('\\').join('/')] = n;
      }
    }
  };
  walk(join(ROOT, 'server/sim'));
  assert.ok(found['server/sim/professions.js'] === 3, 'the sweep sees the known listeners');
  for (const [f, n] of Object.entries(found)) {
    assert.ok(STAYS[f], `${f} listens to 'skillStart' — ${RULE}; a listener that stands for neither is added to STAYS here with why`);
    assert.equal(n, STAYS[f][0], `${f}: ${n} 'skillStart' listeners, ${STAYS[f][0]} known — ${RULE}`);
  }
  for (const f of Object.keys(STAYS)) assert.ok(found[f], `${f} no longer listens to 'skillStart': drop it from STAYS`);
});
